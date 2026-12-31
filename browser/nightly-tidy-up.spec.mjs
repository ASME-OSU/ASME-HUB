import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const hub = "https://asme-osu.github.io";
const hubPath = "/ASME-HUB/";
const repo = new URL("../", import.meta.url);
const google = "https://script.google.com";
const year = "2027-2028";
const mode = "rehearsal";
const now = "2027-06-02T15:00:00.000Z";
const lastRunAt = "2027-06-02T06:03:00.000Z";
const rootFolderId = "practice_workspace_fixture_123456";
const fileIds = Object.fromEntries(["pointsMaster","pointsExport","budgetTracker","budgetExport","attendanceForm","controlCenter"].map(key => [key, `practice_fixture_${key}_123456`]));
const configRevision = "practice-fixture-revision";
const runKey = "ASME_SIMPLE_ANNUAL_" + JSON.stringify([year, rootFolderId, fileIds.controlCenter]);
const config = {rootFolderId, controlCenterId: fileIds.controlCenter, workspaceMode: mode, configRevision, runKey, engagementGoal: 20, existing: true, fileIds};
const sheetUrl = key => `https://docs.google.com/spreadsheets/d/${fileIds[key]}/edit`;
const handoff = {
  schema: 1, type: "asme-annual-link-handoff", year,
  links: {
    annualFolder: "https://drive.google.com/drive/folders/practice_annual_folder_123456",
    pointsMaster: sheetUrl("pointsMaster"), pointsExport: sheetUrl("pointsExport"), budgetTracker: sheetUrl("budgetTracker"), budgetExport: sheetUrl("budgetExport"),
    attendanceFormEditor: `https://docs.google.com/forms/d/${fileIds.attendanceForm}/edit`,
    attendanceFormRespondent: "https://docs.google.com/forms/d/e/practice_fixture_form_123456/viewform",
  },
  mock: {controlCenterUrl: sheetUrl("controlCenter")},
};
const embedded = readFileSync(new URL("integrations/apps-script/transition-simple/EmbeddedAnnualControls.html", repo), "utf8");
const type = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2" };

async function simulateGoogle(page, theme) {
  let nightlyTidyUp = {status: "not_set_up"};
  let backup = null;
  let removed = false;
  const apiCalls = [], hostedChanges = [], removals = [];
  const report = () => ({
    version: 1, year, runKey, readScope: "staging", fileIds, checkedAt: now, ready: true,
    readyScope: "Annual file connections and structural checks only.",
    eventUpdates: {status: "observed", scope: "Chapter setup", triggerUid: "fixture-edit",
      installedAt: "2027-06-01T10:00:00.000Z", lastObservedAt: "2027-06-01T15:00:00.000Z"},
    checks: [
      {id: "annual_identity", label: "Annual files", status: "passed", detail: "Saved files and settings match this year."},
      ...["pointsExport","budgetExport"].flatMap(key => [
        {id: `${key}_pointer`, label: "Source workbook", status: "passed", detail: "Points to the matching annual file."},
        {id: `${key}_output`, label: "Export connection", status: "passed", detail: "The export shows its expected values."},
      ]),
    ],
    limits: [], nightlyTidyUp,
  });
  await page.addInitScript(({ theme, now }) => {
    if (location.origin !== "https://asme-osu.github.io") return;
    sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.parse(now) + 3600000));
    localStorage.setItem("asmeHubTheme", theme);
    globalThis.google = {accounts: {oauth2: {
      initTokenClient: ({ callback }) => ({requestAccessToken: () => callback({access_token: "simulated-google-session", expires_in: 3600})}),
      hasGrantedAllScopes: () => true,
    }}};
  }, {theme, now});
  await page.clock.setFixedTime(new Date(now));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === hub && url.pathname.startsWith(hubPath)) {
      const name = url.pathname.slice(hubPath.length) || "index.html";
      const file = new URL(name, repo);
      if (!file.href.startsWith(repo.href)) return route.abort();
      try {
        return await route.fulfill({body: readFileSync(file), contentType: type[name.split(".").at(-1)] || "application/octet-stream"});
      } catch {
        return route.fulfill({status: 404});
      }
    }
    if (url.hostname === "script.googleapis.com" && url.pathname.endsWith(":run")) {
      const headers = {"access-control-allow-origin": hub, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "authorization, content-type"};
      if (request.method() === "OPTIONS") return route.fulfill({status: 204, headers});
      const {function: name, parameters} = request.postDataJSON();
      apiCalls.push(name);
      let result;
      if (name === "getAnnualSetupConfig") result = removed ? {...config, runKey: "", existing: false, fileIds: undefined} : config;
      else if (name === "runAnnualSetup") result = {success: true, targetYear: year, runKey, hubHandoff: JSON.stringify(handoff)};
      else if (name === "checkAnnualReadiness") result = report();
      else if (name === "listTransitionBackups") result = {year, mode, attempts: backup ? [backup] : []};
      else if (name === "saveTransitionBackup") {
        const progress = JSON.parse(parameters[3]);
        backup = {attemptId: parameters[2], revision: "23a74311-7001-449b-ba32-de8151115112", name: progress.run.name, savedAt: progress.savedAt, updatedAt: now, stepsDone: 0};
        result = {year, mode, status: "saved", attempt: backup};
      }
      else return route.fulfill({status: 400, headers});
      return route.fulfill({headers, json: {done: true, response: {result}}});
    }
    if (url.origin === google && url.searchParams.get("embed") === "hub") {
      const fields = {YEAR: year, MODE: mode, EXPECTED_RUN_KEY: runKey, EXPECTED_CONFIG_REVISION: configRevision, NONCE: url.searchParams.get("nonce"), NIGHTLY_CONTROL_KEY: url.searchParams.get("nightly") === "1" ? "a1".repeat(16) : ""};
      const html = Object.entries(fields).reduce((html, [key,value]) => html.replace(`value="__${key}__"`, `value="${value.replaceAll('"','&quot;')}"`), embedded);
      const stub = `<script>
        globalThis.google = {script: {get run() {
          let success, failure;
          const runner = new Proxy({}, {get: (_target, method) => {
            if (method === 'withSuccessHandler') return cb => {success = cb; return runner;};
            if (method === 'withFailureHandler') return cb => {failure = cb; return runner;};
            return (...args) => fetch(location.pathname + '?mockGoogleScriptRun=' + method, {
              method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(args)
            }).then(r => {if (!r.ok) throw Error('Simulated Google error'); return r.json();}).then(success, failure);
          }});
          return runner;
        }}};
      </script>`;
      return route.fulfill({contentType: "text/html", body: html.replace("<script>", stub + "<script>")});
    }
    if (url.origin === google && url.searchParams.has("mockGoogleScriptRun")) {
      const action = url.searchParams.get("mockGoogleScriptRun");
      if (action === "getAnnualSetupConfig") return route.fulfill({json: config});
      if (action === "checkAnnualReadiness") return route.fulfill({json: report()});
      if (action === "removePracticeRun") {
        removals.push(request.postDataJSON()[0]);
        removed = true;
        return route.fulfill({json: {version: 1, year, runKey, removed: true, folder: "trashed"}});
      }
      if (action === "setAnnualNightlyTidyUp") {
        const [input] = request.postDataJSON();
        hostedChanges.push(input);
        nightlyTidyUp = {status: input.enabled ? "scheduled" : "not_set_up"};
        return route.fulfill({json: report()});
      }
    }
    return route.abort();
  });
  return {apiCalls, hostedChanges, removals, finishNightly: () => { nightlyTidyUp = {status: "ran", lastRunAt, closedEvents: 2}; }};
}

test.use({timezoneId: "America/Los_Angeles"});

test("saved file verification fits a short laptop screen before and after sign-in", async ({page}) => {
  await page.setViewportSize({width: 1440, height: 722});
  const mock = await simulateGoogle(page, "light");
  await page.goto(hub + hubPath + "#transition");
  await page.locator("#transition-open").click();
  await page.locator("#transition-year").fill("2027");
  await page.locator("#transition-run-mode").selectOption("rehearsal");
  const start = page.locator("#transition-start-continue");
  await expect(start).toBeInViewport({ratio: 1});
  await start.click();
  const files = page.getByRole("button", {name: /Step 2: Set up files/});
  await files.click();
  await page.getByRole("button", {name: "Sign in with chapter Google account", exact: true}).click();
  await page.getByRole("button", {name: "Create or reopen this year’s files", exact: true}).click();
  const panel = page.locator(".transition-annual-readiness");
  await expect(panel).toBeVisible();
  await page.reload();
  await page.locator("#transition-open").click();
  await files.click();
  const signIn = panel.getByRole("button", {name: "Sign in with chapter Google account"});
  const check = panel.getByRole("button", {name: "Check connections", exact: true});
  await expect(signIn).toBeInViewport({ratio: 1});
  await expect(check).toBeDisabled();
  await signIn.click();
  await expect(check).toBeEnabled();
  await expect(check).toBeInViewport({ratio: 1});
  for (const key of ["pointsExport", "budgetExport"]) {
    const link = panel.locator(`[data-connection="${key}"] a`);
    await expect(link).toHaveAttribute("href", sheetUrl(key));
    await expect(link).toBeInViewport({ratio: 1});
  }
  await check.click();
  await expect(panel).toContainText("Google found 2027–2028 in the Practice workspace");
  expect(mock.apiCalls.filter(name => name === "runAnnualSetup")).toHaveLength(1);
});

for (const {name, theme, width, height} of [
  {name: "light", theme: "light", width: 1440, height: 1000},
  {name: "dark", theme: "dark", width: 1440, height: 1000},
  {name: "mobile", theme: "light", width: 390, height: 844},
]) {
  test(`Practice auto-close past events in ${name}`, async ({page}) => {
    await page.setViewportSize({width, height});
    const mock = await simulateGoogle(page, theme);
    await page.goto(hub + hubPath + "#transition");
    await page.locator("#transition-open").click();
    await page.locator("#transition-year").fill("2027");
    await page.locator("#transition-run-mode").selectOption("rehearsal");
    await page.locator("#transition-start-continue").click();
    await page.getByRole("button", {name: /Step 2: Set up files/}).click();

    await page.getByRole("button", {name: "Sign in with chapter Google account", exact: true}).click();
    await page.getByRole("button", {name: "Create or reopen this year’s files", exact: true}).click();
    const connections = page.locator(".transition-annual-readiness");
    const eventCard = connections.locator('[data-connection="eventUpdates"]');
    await connections.getByRole("button", {name: "Check connections", exact: true}).click();
    await expect(eventCard).toContainText("Auto-close past events: Not set up.");
    await eventCard.getByRole("button", {name: "Turn on auto-close past events", exact: true}).click();
    await expect(eventCard).toContainText("Waiting for this workbook’s first run.");
    expect(mock.hostedChanges).toEqual([{year, mode, expectedRunKey: runKey, expectedConfigRevision: configRevision, controlKey: "a1".repeat(16), enabled: true}]);

    mock.finishNightly();
    await connections.getByRole("button", {name: "Check connections", exact: true}).click();
    await expect(eventCard).toContainText(/Auto-close past events: ran Jun 2, 2:03 AM Eastern, closed 2 past events/);
    if (process.env.ASME_TIDY_UP_SCREENSHOTS) {
      await expect(page.locator("#transition-backup-status")).toContainText("Backed up to Google");
      await eventCard.scrollIntoViewIfNeeded();
      await page.screenshot({path: fileURLToPath(new URL(`docs/officer-transition/nightly-tidy-up/${name}.png`, repo)), animations: "disabled"});
    }

    await page.getByRole("button", {name: /Step 3: Attendance & budget/}).click();
    await page.getByText("Annual connections and event updates", {exact: true}).click();
    await expect(eventCard).toContainText("closed 2 past events");
    const stop = eventCard.getByRole("button", {name: "Turn off auto-close past events", exact: true});
    await expect(stop).toBeDisabled();
    await eventCard.getByRole("checkbox", {name: "I confirm turning off auto-close past events for all Practice workbooks."}).check();
    await stop.click();
    await expect(eventCard).toContainText("Auto-close past events: Not set up.");
    expect(mock.hostedChanges[1]).toMatchObject({enabled: false, confirmStop: true});
    expect(mock.apiCalls).toContain("checkAnnualReadiness");
    expect(mock.apiCalls).not.toContain("setAnnualNightlyTidyUp");
  });
}

for (const {name, theme, width, height} of [
  {name: "light", theme: "light", width: 1440, height: 1000},
  {name: "dark mobile", theme: "dark", width: 390, height: 844},
]) {
  test(`Remove a practice run in ${name}`, async ({page}) => {
    await page.setViewportSize({width, height});
    const mock = await simulateGoogle(page, theme);
    await page.goto(hub + hubPath + "#transition");
    await page.locator("#transition-open").click();
    await page.locator("#transition-year").fill("2027");
    await page.locator("#transition-run-mode").selectOption("rehearsal");
    await page.locator("#transition-start-continue").click();
    await page.getByRole("button", {name: /Step 2: Set up files/}).click();
    await page.getByRole("button", {name: "Sign in with chapter Google account", exact: true}).click();
    await page.getByRole("button", {name: "Create or reopen this year’s files", exact: true}).click();
    await expect(page.locator(".transition-step2-files")).toBeVisible();

    await page.getByRole("button", {name: /Step 5: /}).click();
    const section = page.locator(".transition-practice-removal");
    await section.locator("summary").click();
    const remove = section.getByRole("button", {name: "Remove this practice run", exact: true});
    await expect(remove).toBeDisabled();
    await section.getByRole("checkbox").check();
    if (process.env.ASME_REMOVAL_SCREENSHOTS) {
      await section.scrollIntoViewIfNeeded();
      await page.screenshot({path: `${process.env.ASME_REMOVAL_SCREENSHOTS}/removal-${name.replace(" ", "-")}.png`, animations: "disabled"});
    }
    await remove.click();
    await expect(section).toContainText("Practice run removed. Its folder is in Google Drive’s Trash.");
    const [message, body] = await Promise.all([section.getByRole("status").boundingBox(), page.locator(".transition-dialog-body").boundingBox()]);
    expect(message.y).toBeGreaterThanOrEqual(body.y);
    expect(message.y + message.height).toBeLessThanOrEqual(body.y + body.height);
    expect(mock.removals).toEqual([{year, mode, expectedRunKey: runKey, expectedConfigRevision: configRevision, confirmRemove: true}]);
    expect(mock.apiCalls).not.toContain("removePracticeRun");
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => localStorage.getItem(key).includes("asme-annual-link-handoff")))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    // A second try finds nothing saved and sends no action.
    await section.getByRole("checkbox").check();
    await remove.click();
    await expect(section).toContainText("Google has no saved 2027–2028 practice run.");
    expect(mock.removals).toHaveLength(1);
  });
}
