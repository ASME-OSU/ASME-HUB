import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const year = "2027-2028";
const mode = "rehearsal";
const localPrefix = "asmeHubTransitionProgressV2:";
const checklist = (id, name, savedAt, complete = false) => ({
  version: 2, guideVersion: "officer-transition-guide-14", year, run: {id, name, mode},
  savedAt, steps: complete ? {T01: "complete"} : {}, checks: complete ? {V20: "passed"} : {},
  notes: complete ? {V20: "Fictional review of chapter access."} : {}, reasons: {}
});

async function mockGoogle(context, baseURL) {
  const backups = new Map(), calls = [];
  let saveFails = false, corruptRead = false;
  function put(progress, updatedAt = "2026-12-01T20:12:00.000Z") {
    const attempt = {attemptId: progress.run.id, name: progress.run.name, revision: randomUUID(), updatedAt, savedAt: progress.savedAt, stepsDone: Object.values(progress.steps).filter(status => status === "complete").length};
    backups.set(`${progress.year}:${progress.run.mode}:${progress.run.id}`, {attempt, progressJson: JSON.stringify(progress)});
    return attempt;
  }

  await context.route("**/*", async route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    return route.abort();
  });
  await context.route(/^https:\/\/script\.googleapis\.com\/.*:run$/, async route => {
    const request = route.request();
    const headers = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type"};
    if (request.method() === "OPTIONS") return route.fulfill({status: 204, headers});
    expect(request.headers().authorization).toBe("Bearer fictional-chapter-token");
    const {function: operation, parameters: [year, mode, id, input, revision]} = request.postDataJSON();
    calls.push({operation, year, mode, id, input, revision});
    const key = `${year}:${mode}:${id}`;
    const existing = backups.get(key), active = existing && !existing.deleted ? existing : null;
    const identity = {year, mode};
    let result;
    switch (operation) {
      case "getAnnualSetupConfig":
        // A slow Google setup call, so a backup queued meanwhile has to wait for it.
        await new Promise(done => setTimeout(done, 2500));
        calls.push({operation: "getAnnualSetupConfig:done"});
        return route.fulfill({headers, json: {done: true, error: {message: "Simulated workspace not configured"}}});
      case "listTransitionBackups":
        result = {...identity, attempts: [...backups.entries()].filter(([key, value]) => key.startsWith(`${year}:${mode}:`) && !value.deleted).map(([, value]) => value.attempt)};
        break;
      case "saveTransitionBackup":
        if (saveFails) return route.fulfill({headers, json: {done: true, error: {message: "Simulated backup outage"}}});
        result = existing?.deleted || (active?.attempt.revision ?? null) !== revision
          ? {...identity, status: "conflict", attempt: active?.attempt ?? null}
          : {...identity, status: "saved", attempt: put(JSON.parse(input))};
        break;
      case "getTransitionBackup":
        result = {...identity, ...(active ?? {attempt: null, progressJson: null})};
        if (corruptRead && active) result.progressJson = JSON.stringify({...JSON.parse(active.progressJson), year: "2030-2031"});
        break;
      case "deleteTransitionBackup":
        if (active?.attempt.revision !== input.revision || active?.attempt.name !== input.name || id !== input.attemptId) {
          result = {...identity, status: "conflict", attemptId: id};
        } else {
          existing.deleted = true;
          result = {...identity, status: "deleted", attemptId: id};
        }
        break;
      default:
        throw new Error(`Unexpected simulated Google action ${operation}`);
    }
    return route.fulfill({headers, json: {done: true, response: {result}}});
  });
  return {put, calls, backups, failSaves: fails => { saveFails = fails; }, corruptReads: corrupt => { corruptRead = corrupt; }};
}

async function openGuide(page, {theme = "light", local, receipt} = {}) {
  await page.clock.setFixedTime(new Date("2026-12-01T20:14:00.000Z"));
  await page.addInitScript(({theme, local, receipt, localPrefix}) => {
    sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.now() + 60 * 60 * 1000));
    localStorage.setItem("asmeHubTheme", theme);
    if (local) {
      localStorage.setItem(`${localPrefix}${local.year}:${local.run.id}`, JSON.stringify(receipt ? {...local, googleBackup: receipt} : local));
      localStorage.setItem(`asmeHubTransitionSelectedRunV2:${local.year}`, local.run.id);
    }
    globalThis.google = {accounts: {oauth2: {
      initTokenClient: ({callback}) => ({requestAccessToken: () => callback({access_token: "fictional-chapter-token", expires_in: 3600})}),
      hasGrantedAllScopes: () => true
    }}};
  }, {theme, local, receipt, localPrefix});
  await page.goto("/#transition");
  await page.locator("#transition-open").click();
  await expect(page.locator("#transition-dialog")).toBeVisible();
}

const status = page => page.locator("#transition-backup-status");
const panel = page => page.locator("#transition-backups");
const toggle = page => page.locator("#transition-backups-toggle");
const signIn = page => panel(page).getByRole("button", {name: "Sign in with chapter Google account"}).click();

test.use({ timezoneId: "America/Chicago", locale: "en-US" });

test("saves a debounced copy, keeps earlier attempts after reset and requires named deletion", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  await openGuide(page);
  await expect(status(page)).toHaveText("Not backed up yet");
  await page.locator("#transition-run-mode").selectOption(mode);
  await page.locator("#transition-start-continue").click();
  await toggle(page).click();
  await signIn(page);
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");

  const saveCalls = () => google.calls.filter(call => call.operation === "saveTransitionBackup");
  const first = saveCalls()[0].id;
  const originalName = JSON.parse(saveCalls()[0].input).run.name;
  google.failSaves(true);
  await page.getByRole("checkbox", {name: "I have the chapter account and separate private Practice folder."}).check();
  await page.getByRole("button", {name: "Continue to file setup"}).click();
  await expect(status(page)).toHaveText("Google is busy — the backup will try again shortly. Your answers are saved on this laptop.");
  expect(saveCalls()).toHaveLength(2);
  expect(JSON.parse(saveCalls()[1].input)).not.toHaveProperty("googleBackup");
  expect(JSON.parse(saveCalls()[1].input)).not.toHaveProperty("links");
  const local = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), `${localPrefix}${year}:${first}`);
  expect(local.steps.T01).toBe("complete");
  google.failSaves(false);
  await panel(page).getByRole("button", {name: "Try backup again"}).click();
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  expect(saveCalls()).toHaveLength(3);
  const beforeReset = google.backups.get(`${year}:${mode}:${first}`).attempt.revision;
  await panel(page).getByRole("button", {name: "Start fresh checklist", exact: true}).click();
  await expect(panel(page).getByText(/again with no results or notes/)).toBeVisible();
  await panel(page).getByRole("button", {name: "Start fresh checklist", exact: true}).click();
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  expect(saveCalls()).toHaveLength(4);
  const fresh = saveCalls()[3].id;
  expect(fresh).not.toBe(first);
  expect(saveCalls()[3].revision).toBe(null);
  expect(JSON.parse(saveCalls()[3].input).steps).toEqual({});
  expect(google.backups.get(`${year}:${mode}:${first}`).attempt.revision).toBe(beforeReset);
  await expect(panel(page).getByRole("heading", {name: "Earlier attempts"})).toBeVisible();
  await expect(panel(page).getByText("1 of 5 steps done", {exact: false})).toBeVisible();
  await expect(panel(page).getByRole("button", {name: /Delete backup for.*restart/})).toHaveCount(0);
  const deletion = panel(page).getByRole("button", {name: `Delete backup for ${originalName}`, exact: true});
  await deletion.click();
  await expect(panel(page).getByText(`Delete the Google backup for “${originalName}”?`, {exact: true})).toBeVisible();
  await panel(page).getByRole("button", {name: "Cancel", exact: true}).click();
  expect(google.calls.filter(call => call.operation === "deleteTransitionBackup")).toHaveLength(0);
  await deletion.click();
  await panel(page).getByRole("button", {name: "Delete this Google backup", exact: true}).click();
  await expect(panel(page).getByText(`Deleted the Google backup for “${originalName}”.`, {exact: true})).toBeVisible();
  expect(google.backups.get(`${year}:${mode}:${fresh}`).deleted).toBeUndefined();
  expect(await page.pageErrors()).toEqual([]);
});

test("restores the latest Practice backup on a laptop without saved answers", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  google.put(checklist("earlier", "First practice", "2026-11-28T19:00:00.000Z"), "2026-11-28T19:01:00.000Z");
  const latest = checklist("latest", "December practice", "2026-12-01T20:03:00.000Z", true);
  const remote = google.put(latest);
  await openGuide(page);
  await page.locator("#transition-run-mode").selectOption(mode);
  await expect(toggle(page)).toHaveText("Restore from Google");
  await toggle(page).click();
  await signIn(page);
  await expect(panel(page).getByRole("heading", {name: "Latest Google backup"})).toBeVisible();
  await expect(panel(page).getByText("December practice", {exact: true})).toBeVisible();
  await expect(panel(page).getByText("Dec 1, 2026, 2:12 PM · 1 of 5 steps done")).toBeVisible();
  await panel(page).getByRole("button", {name: "Restore from Google", exact: true}).click();
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), `${localPrefix}${year}:latest`);
  expect(restored.notes).toEqual(latest.notes);
  expect(restored.googleBackup.revision).toBe(remote.revision);
  expect(google.calls.filter(call => call.operation === "saveTransitionBackup")).toHaveLength(0);
  await panel(page).getByRole("button", {name: "Restore First practice", exact: true}).click();
  await expect(page.locator("#transition-T01")).toBeVisible();
  await expect(panel(page).getByRole("button", {name: "Restore December practice", exact: true})).toBeVisible();
  await page.locator("#transition-edit-setup").click();
  await page.locator("#transition-run-mode").selectOption("production");
  await expect(panel(page).getByText("No Google backups for this year and purpose yet.")).toBeVisible();
  await expect(panel(page).getByText("December practice", {exact: true})).toHaveCount(0);
  expect(await page.pageErrors()).toEqual([]);
});

test("rejects a mismatched Google backup before replacing anything on the laptop", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  google.put(checklist("bad-restore", "Wrong year fixture", "2026-12-01T20:11:00.000Z", true));
  google.corruptReads(true);
  await openGuide(page);
  await page.locator("#transition-run-mode").selectOption(mode);
  await toggle(page).click();
  await signIn(page);
  await panel(page).getByRole("button", {name: "Restore from Google", exact: true}).click();
  await expect(panel(page).getByRole("status")).toHaveText("This file belongs to a different transition year.");
  await expect(status(page)).toHaveText("Not backed up yet");
  expect(await page.evaluate(key => localStorage.getItem(key), `${localPrefix}${year}:bad-restore`)).toBeNull();
  expect(await page.pageErrors()).toEqual([]);
});

for (const action of ["Keep laptop copy", "Use Google copy"]) {
  test(`asks which copy to keep before ${action.toLowerCase()}`, async ({page, context, baseURL}) => {
    const google = await mockGoogle(context, baseURL);
    const laptop = checklist("compare", "Checklist comparison", "2026-12-01T19:30:00.000Z");
    const original = google.put(laptop, "2026-12-01T19:31:00.000Z");
    const next = checklist(laptop.run.id, laptop.run.name, "2026-12-01T20:11:00.000Z", true);
    const newer = google.put(next);
    await openGuide(page, {local: laptop, receipt: {...original, synced: true}});
    await toggle(page).click();
    await signIn(page);
    await expect(panel(page).getByRole("heading", {name: "Choose which copy to keep"})).toBeVisible();
    const key = `${localPrefix}${year}:${laptop.run.id}`;
    const currentCopy = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    expect((await currentCopy()).steps).toEqual({});
    expect(google.calls.filter(call => call.operation === "saveTransitionBackup")).toHaveLength(0);
    await panel(page).getByRole("button", {name: action, exact: true}).click();
    await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
    if (action === "Use Google copy") {
      expect((await currentCopy()).notes).toEqual(next.notes);
      expect(google.calls.filter(call => call.operation === "saveTransitionBackup")).toHaveLength(0);
    } else {
      expect((await currentCopy()).notes).toEqual(laptop.notes);
      expect(google.calls.find(call => call.operation === "saveTransitionBackup").revision).toBe(newer.revision);
    }
    expect(await page.pageErrors()).toEqual([]);
  });
}

for (const [name, theme, width] of [["light", "light", 1440], ["dark", "dark", 1440], ["390px", "light", 390]]) {
  test(`shows the restore options in ${name}`, async ({page, context, baseURL}) => {
    const google = await mockGoogle(context, baseURL);
    google.put(checklist("sample-first", "First practice", "2026-11-26T16:00:00.000Z"), "2026-11-26T16:05:00.000Z");
    google.put(checklist("sample-second", "December practice", "2026-12-01T20:11:00.000Z", true));
    await page.setViewportSize({width, height: width === 390 ? 900 : 1000});
    await openGuide(page, {theme});
    await page.locator("#transition-run-mode").selectOption(mode);
    await toggle(page).click();
    await signIn(page);
    await expect(panel(page).getByRole("heading", {name: "Earlier attempts"})).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
    expect(await page.locator("#transition-dialog").evaluate(dialog => dialog.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.ASME_BACKUP_SCREENSHOTS) {
      await page.locator("#transition-dialog").screenshot({path: join(process.env.ASME_BACKUP_SCREENSHOTS, `google-backups-${name}.png`), animations: "disabled"});
    }
    expect(await page.pageErrors()).toEqual([]);
  });
}

test("a failed backup retries by itself and recovers without a click", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  await page.addInitScript(() => { window.ASME_BACKUP_RETRY_DELAYS = [400, 400]; });
  await openGuide(page);
  await page.locator("#transition-run-mode").selectOption(mode);
  await page.locator("#transition-start-continue").click();
  await toggle(page).click();
  await signIn(page);
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  const saves = () => google.calls.filter(call => call.operation === "saveTransitionBackup").length;
  google.failSaves(true);
  await page.getByRole("checkbox", {name: "I have the chapter account and separate private Practice folder."}).check();
  await expect(status(page)).toHaveText(/Google is busy — the backup will try again shortly/);
  google.failSaves(false);
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  expect(saves()).toBeGreaterThanOrEqual(3);
});

test("after every automatic retry fails, the backup says so and offers Try backup again", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  await page.addInitScript(() => { window.ASME_BACKUP_RETRY_DELAYS = [200, 200]; });
  await openGuide(page);
  await page.locator("#transition-run-mode").selectOption(mode);
  await page.locator("#transition-start-continue").click();
  await toggle(page).click();
  await signIn(page);
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  google.failSaves(true);
  await page.getByRole("checkbox", {name: "I have the chapter account and separate private Practice folder."}).check();
  await expect(status(page)).toHaveText("Backup failed — your answers are still saved on this laptop");
  const saves = google.calls.filter(call => call.operation === "saveTransitionBackup").length;
  expect(saves).toBe(4); // first save, the failed save, then two automatic retries
  await expect(panel(page).getByRole("button", {name: "Try backup again"})).toBeVisible();
});

test("a backup waits while Google is busy with setup instead of failing", async ({page, context, baseURL}) => {
  const google = await mockGoogle(context, baseURL);
  await openGuide(page);
  await page.locator("#transition-run-mode").selectOption(mode);
  await page.locator("#transition-start-continue").click();
  await toggle(page).click();
  await signIn(page);
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM");
  const before = google.calls.length;
  // Saving Step 1 queues a backup; starting Step 2 sign-in right away keeps Google busy.
  await page.getByRole("checkbox", {name: "I have the chapter account and separate private Practice folder."}).check();
  await page.getByRole("button", {name: "Continue to file setup"}).click();
  await page.locator(".transition-connected-setup").getByRole("button", {name: "Sign in with chapter Google account"}).click();
  await expect(status(page)).toHaveText("Backed up to Google 2:12 PM", {timeout: 15000});
  const order = google.calls.slice(before).map(call => call.operation).filter(op => op !== "listTransitionBackups");
  const setupDone = order.indexOf("getAnnualSetupConfig:done"), lastSave = order.lastIndexOf("saveTransitionBackup");
  expect(setupDone).toBeGreaterThanOrEqual(0);
  expect(lastSave).toBeGreaterThan(setupDone);
  await expect(status(page)).not.toHaveText(/Backup failed|Google is busy/);
});
