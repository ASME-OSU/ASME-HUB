import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const year = "2026-2027";
const script = fileURLToPath(new URL("../scripts/sync-calendar.mjs", import.meta.url));
const ical = `BEGIN:VCALENDAR
BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:STANDARD
DTSTART:19701101T020000
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:fixture-event
DTSTAMP:20261101T120000Z
DTSTART:20261204T180000Z
SUMMARY:Fixture workshop
END:VEVENT
END:VCALENDAR
`;

const mockRequests = () => {
  const { feed, published, now } = JSON.parse(process.env.ASME_CALENDAR_FIXTURE);
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return RealDate.parse(now); }
  };
  globalThis.fetch = async (value) => {
    const url = new URL(value);
    if (url.hostname === "docs.google.com") {
      return new Response('google.visualization.Query.setResponse({"table":{"rows":[]}});');
    }
    if (url.pathname.endsWith("/basic.ics")) {
      return feed ? new Response(feed) : new Response("", { status: 503, statusText: "Service Unavailable" });
    }
    if (url.href === "https://asme-osu.github.io/ASME-HUB/data/calendar.json") {
      return published ? Response.json(published) : new Response("", { status: 404 });
    }
    throw new Error(`Unexpected request: ${url.hostname}${url.pathname}`);
  };
};

function sync(t, { feed = ical, published, compare = false, now = "2026-11-27T17:00:00Z" } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "hub-calendar-sync-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, "calendar.json");
  const actionsOutput = join(directory, "output");
  const preload = `data:text/javascript,${encodeURIComponent(`(${mockRequests})();`)}`;
  const args = ["--import", preload, script, "--output", output];
  if (compare) args.push("--compare-live");
  const run = spawnSync(process.execPath, args, {
    encoding: "utf8",
    env: {
      ...process.env,
      ASME_CALENDAR_FIXTURE: JSON.stringify({ feed, published, now }),
      GITHUB_OUTPUT: actionsOutput,
    },
  });
  return {
    ...run,
    snapshot: existsSync(output) ? JSON.parse(readFileSync(output, "utf8")) : null,
    actionsOutput: existsSync(actionsOutput) ? readFileSync(actionsOutput, "utf8") : "",
  };
}

test("current feed failure keeps the previous generation time and records a fresh heartbeat", (t) => {
  const original = sync(t);
  assert.equal(original.status, 0, original.stderr);
  const failed = sync(t, { feed: null, published: original.snapshot, compare: true, now: "2026-11-27T18:00:00Z" });
  assert.equal(failed.status, 0, failed.stderr);
  assert.match(failed.stderr, /::warning::.*503.*Using the last published snapshot/);
  assert.deepEqual(failed.snapshot, {
    ...original.snapshot,
    checkedAt: "2026-11-27T18:00:00.000Z",
    stale: true,
    error: `Current-year calendar sync failed for ${year}.`,
  });
  assert.equal(failed.actionsOutput, "changed=true\n");

  const stillFailed = sync(t, { feed: null, published: failed.snapshot, compare: true, now: "2026-11-27T19:00:00Z" });
  assert.equal(stillFailed.status, 0, stillFailed.stderr);
  assert.equal(stillFailed.actionsOutput, "changed=false\n");

  const staleHeartbeat = sync(t, { feed: null, published: failed.snapshot, compare: true, now: "2026-11-27T23:00:00Z" });
  assert.equal(staleHeartbeat.status, 0, staleHeartbeat.stderr);
  assert.equal(staleHeartbeat.snapshot.generatedAt, original.snapshot.generatedAt);
  assert.equal(staleHeartbeat.snapshot.checkedAt, "2026-11-27T23:00:00.000Z");
  assert.equal(staleHeartbeat.snapshot.stale, true);
  assert.equal(staleHeartbeat.actionsOutput, "changed=true\n");

  const recovered = sync(t, { published: staleHeartbeat.snapshot, compare: true, now: "2026-11-28T00:00:00Z" });
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.equal(recovered.snapshot.stale, undefined);
  assert.equal(recovered.actionsOutput, "changed=true\n");
});

test("a missing or empty published snapshot cannot mask a current calendar failure", (t) => {
  for (const published of [undefined, { schemaVersion: 1, generatedAt: null, calendars: {} }]) {
    const failed = sync(t, { feed: null, published });
    assert.equal(failed.status, 1);
    assert.equal(failed.snapshot, null);
    assert.match(failed.stderr, /No usable published snapshot/);
  }
});

test("unchanged calendar contents with a recent checkedAt skip the scheduled deploy", (t) => {
  const original = sync(t);
  const feed = ical.replace("20261101T120000Z", "20261126T120000Z");
  const published = { ...original.snapshot, checkedAt: "2026-11-28T16:00:00Z" };
  const same = sync(t, { feed, published, compare: true, now: "2026-11-28T17:00:00Z" });
  assert.equal(same.status, 0, same.stderr);
  assert.notEqual(same.snapshot.generatedAt, original.snapshot.generatedAt);
  assert.equal(same.snapshot.checkedAt, "2026-11-28T17:00:00.000Z");
  assert.notEqual(same.snapshot.calendars[year].windowEnd, original.snapshot.calendars[year].windowEnd);
  assert.equal(same.actionsOutput, "changed=false\n");

  const moved = sync(t, { feed: feed.replace("20261204T180000Z", "20261204T200000Z"), published: original.snapshot, compare: true });
  assert.equal(moved.status, 0, moved.stderr);
  assert.equal(moved.actionsOutput, "changed=true\n");
});

test("an unchanged calendar publishes a heartbeat when the live check is over four hours old", (t) => {
  const original = sync(t);
  assert.equal(original.status, 0, original.stderr);
  const { checkedAt, ...legacy } = original.snapshot;
  for (const published of [original.snapshot, legacy]) {
    const boundary = sync(t, { published, compare: true, now: "2026-11-27T21:00:00Z" });
    assert.equal(boundary.status, 0, boundary.stderr);
    assert.equal(boundary.actionsOutput, "changed=false\n");

    const due = sync(t, { published, compare: true, now: "2026-11-27T21:01:00Z" });
    assert.equal(due.status, 0, due.stderr);
    assert.match(due.stdout, /Publishing a fresh sync heartbeat/);
    assert.equal(due.actionsOutput, "changed=true\n");
  }
});

test("without a live copy, a successful scheduled sync requests an initial deployment", (t) => {
  const first = sync(t, { compare: true });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.actionsOutput, "changed=true\n");
  assert.equal(first.snapshot.calendars[year].occurrences[0].title, "Fixture workshop");
});
