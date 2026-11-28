import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import vm from "node:vm";
import { isDeepStrictEqual } from "node:util";
import { normalizeCalendar } from "./lib/calendar-normalize.mjs";

const root = resolve(import.meta.dirname, "..");
const outputFlag = process.argv.indexOf("--output");
const outputPath = resolve(
  root,
  outputFlag >= 0 && process.argv[outputFlag + 1]
    ? process.argv[outputFlag + 1]
    : "data/calendar.json",
);

function normalizeYearKey(value) {
  return String(value || "")
    .trim()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, "");
}

function spreadsheetIdFrom(value) {
  const clean = String(value || "").trim();
  const urlMatch = clean.match(/\/spreadsheets\/d\/([\w-]+)/i);
  if (urlMatch) return urlMatch[1];
  return /^[\w-]{20,}$/.test(clean) ? clean : "";
}

function sheetCell(row, index) {
  const cell = row?.c?.[index];
  return cell?.v ?? "";
}

function sheetBoolean(value, fallback = false) {
  if (value === true || value === false) return value;
  const clean = String(value ?? "").trim().toLowerCase();
  if (!clean) return fallback;
  return ["true", "yes", "1"].includes(clean);
}

async function fetchWithTimeout(url, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { "user-agent": "ASME-Officer-Hub-Calendar-Sync/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`.trim());
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function readConfig() {
  const source = await readFile(resolve(root, "assets/js/config.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: "assets/js/config.js" });
  const config = sandbox.window.ASME_HUB_CONFIG;
  if (!config || typeof config !== "object") {
    throw new Error("assets/js/config.js did not provide ASME_HUB_CONFIG.");
  }
  return config;
}

async function readSharedCalendarSettings(config) {
  const settings = config.sharedSettings || {};
  const spreadsheetId = spreadsheetIdFrom(settings.spreadsheetUrl);
  if (!spreadsheetId || !settings.sheetTab) return null;

  const params = new URLSearchParams({
    sheet: settings.sheetTab,
    headers: "1",
    tqx: "out:json",
    tq: "select A,B,J,K,L where A is not null",
  });
  const response = await fetchWithTimeout(
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?${params}`,
  );
  const text = await response.text();
  const match = text.match(/google\.visualization\.Query\.setResponse\((\{[\s\S]*\})\);?\s*$/);
  if (!match) throw new Error("The shared settings sheet returned unexpected data.");

  const payload = JSON.parse(match[1]);
  if (payload.status === "error" || !payload.table) {
    throw new Error("The shared settings sheet query failed.");
  }
  return payload.table;
}

function mergeCalendarSources(config, table) {
  const calendars = Object.fromEntries(
    Object.entries(config.dataSources || {}).map(([year, source]) => [
      normalizeYearKey(year),
      { ...source, isActive: true },
    ]),
  );
  let currentAcademicYear = normalizeYearKey(config.currentAcademicYear);

  (table?.rows || []).forEach((row) => {
    const year = normalizeYearKey(sheetCell(row, 0));
    if (!/^\d{4}-\d{4}$/.test(year)) return;
    const isActive = sheetBoolean(sheetCell(row, 3), true);
    const isCurrent = sheetBoolean(sheetCell(row, 4), false);
    if (!isActive) {
      delete calendars[year];
      return;
    }
    calendars[year] = {
      ...(calendars[year] || {}),
      label: String(sheetCell(row, 1) || calendars[year]?.label || year),
      calendarIcalUrl: String(
        sheetCell(row, 2) || calendars[year]?.calendarIcalUrl || "",
      ).trim(),
      isActive: true,
    };
    if (isCurrent) currentAcademicYear = year;
  });

  return { calendars, currentAcademicYear };
}

async function fetchCalendar(year, source, generatedAt) {
  const feedUrl = String(source.calendarIcalUrl || "").trim();
  if (!feedUrl) return null;
  const parsedUrl = new URL(feedUrl);
  if (parsedUrl.protocol !== "https:") {
    throw new Error(`${year}: calendar feed must use HTTPS.`);
  }

  const response = await fetchWithTimeout(feedUrl);
  const ical = await response.text();
  if (!/BEGIN:VCALENDAR/i.test(ical) || !/END:VCALENDAR/i.test(ical)) {
    throw new Error(`${year}: calendar feed did not return valid iCal data.`);
  }

  return {
    generatedAt,
    label: String(source.label || year),
    feedUrl,
    ical,
    ...normalizeCalendar(ical, { now: new Date(generatedAt) }),
  };
}

async function readPublishedSnapshot(config) {
  const response = await fetchWithTimeout(config.calendarSnapshotUrl);
  const snapshot = await response.json();
  if (
    snapshot?.schemaVersion !== 1 ||
    typeof snapshot.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(snapshot.generatedAt)) ||
    snapshot.calendars?.[snapshot.currentAcademicYear]?.occurrenceSchemaVersion !== 1 ||
    !Array.isArray(snapshot.calendars[snapshot.currentAcademicYear].occurrences)
  ) {
    throw new Error("The published calendar snapshot is missing or invalid.");
  }
  return snapshot;
}

function calendarContents(snapshot) {
  const { generatedAt, checkedAt, calendars, ...metadata } = snapshot;
  return {
    ...metadata,
    calendars: Object.fromEntries(Object.entries(calendars).map(([year, entry]) => {
      const { generatedAt, windowStart, windowEnd, ical, ...contents } = entry;
      // Keep event dates and other iCal content in the comparison. Providers
      // can update these bookkeeping timestamps without changing any events.
      const stableIcal = typeof ical === "string" ? ical.replace(/^(?:DTSTAMP|CREATED|LAST-MODIFIED)(?:;[^:\r\n]*)?:[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*\r?\n/gmi, "") : ical;
      return [year, { ...contents, ical: stableIcal }];
    })),
  };
}

function warning(message) {
  console.warn(`::warning::${message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
}

const config = await readConfig();
let sharedSettings = null;
try {
  sharedSettings = await readSharedCalendarSettings(config);
} catch (error) {
  warning(`Shared calendar settings were unavailable. Using deployed defaults. ${error.message}`);
}

const { calendars: sources, currentAcademicYear } = mergeCalendarSources(
  config,
  sharedSettings,
);
const checkedAt = new Date().toISOString();
let publishedSnapshot;
let snapshot;
try {
  const entries = await Promise.all(
    Object.entries(sources).map(async ([year, source]) => {
      try {
        return [year, await fetchCalendar(year, source, checkedAt)];
      } catch (error) {
        if (year === currentAcademicYear) throw error;
        warning(`Skipping calendar ${year}. ${error.message}`);
        return [year, null];
      }
    }),
  );
  const calendars = Object.fromEntries(entries.filter(([, entry]) => entry));
  if (!calendars[currentAcademicYear]) {
    throw new Error("No current-year calendar feed is configured.");
  }
  snapshot = { schemaVersion: 1, generatedAt: checkedAt, checkedAt, currentAcademicYear, calendars };
} catch (error) {
  const note = `Current-year calendar sync failed for ${currentAcademicYear || "unknown"}.`;
  try {
    publishedSnapshot = await readPublishedSnapshot(config);
  } catch (fallbackError) {
    throw new Error(`${note} ${error.message} No usable published snapshot. ${fallbackError.message}`);
  }
  warning(`${note} ${error.message} Using the last published snapshot from ${publishedSnapshot.generatedAt}.`);
  snapshot = { ...publishedSnapshot, checkedAt, stale: true, error: note };
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
const count = Object.keys(snapshot.calendars).length;
console.log(`Wrote ${count} calendar snapshot${count === 1 ? "" : "s"} at ${outputPath}.`);

if (process.argv.includes("--compare-live")) {
  if (!publishedSnapshot) {
    try {
      publishedSnapshot = await readPublishedSnapshot(config);
    } catch (error) {
      warning(`Could not compare against the published calendar. Deploying a fresh snapshot. ${error.message}`);
    }
  }
  const changed = !publishedSnapshot || !isDeepStrictEqual(
    calendarContents(snapshot),
    calendarContents(publishedSnapshot),
  );
  const lastCheck = Date.parse(publishedSnapshot?.checkedAt);
  const liveCheckedAt = Number.isFinite(lastCheck) ? lastCheck : Date.parse(publishedSnapshot?.generatedAt);
  const heartbeatDue = Date.parse(checkedAt) - liveCheckedAt > 4 * 60 * 60 * 1000;
  if (changed) console.log("The published calendar needs updating.");
  else if (heartbeatDue) console.log("The calendar is unchanged. Publishing a fresh sync heartbeat.");
  else console.log("The published calendar is unchanged and its sync heartbeat is current.");
  if (process.env.GITHUB_OUTPUT) {
    await writeFile(process.env.GITHUB_OUTPUT, `changed=${changed || heartbeatDue}\n`, { flag: "a" });
  }
}
