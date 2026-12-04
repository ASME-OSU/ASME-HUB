import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Runs the real Hub bridge against the real Google-hosted self-test page.
// Only google.script.run is simulated; message checks, nonce and frame
// ancestry are the production code paths.
const hub = "https://asme-osu.github.io";
const hubPath = "/ASME-HUB/";
const repo = new URL("../", import.meta.url);
const google = "https://script.google.com";
const now = "2027-06-02T15:00:00.000Z";
const page_ = readFileSync(new URL("integrations/apps-script/transition-simple/EmbeddedSelfTest.html", repo), "utf8");
const type = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2" };
const checks = [
  ["preclean", "Earlier test files cleared"], ["setup", "Private test year created"],
  ["submit", "Five fictional check-ins submitted"], ["arrival", "Five check-ins arrived in the response sheet"],
  ["responseTab", "Check-ins went only to the linked response tab"], ["memberA", "Member A has 13 points"],
  ["memberB", "Member B has 8 points"], ["duplicate", "Duplicate check-in is in the review queue"],
  ["missing", "Missing profile is in the review queue"], ["sanity", "All eight pre-flight checks pass"],
  ["readiness", "Annual connections are ready"], ["choices", "Form choices match the open, scored events"],
  ["autoClose", "Auto-close closes only the past event"],
  ["budget", "Sample budget totals match (80 approved, 70 projected, 10 pending)"],
  ["cleanup", "Test files and settings cleared"]
].map(([id, label]) => ({ id, label, pass: true, detail: "Checked with fictional records." }));

async function simulateGoogle(page, theme) {
  const calls = [];
  let polls = 0, run = 0;
  const runId = () => `3b1e8bf3-30de-4ac5-9633-ceda8b08794${run}`;
  const status = () => {
    if (!run) return { running: false, finishing: false, cleanupPending: false, last: null };
    polls++;
    if (polls < 2) return { running: true, finishing: false, cleanupPending: false, last: null, progress: { runId: runId(), step: "Waiting for the check-ins and checking points", stepNumber: 3, stepCount: 7, elapsedSeconds: 190, checkCount: checks.length, done: checks.slice(0, 3) } };
    return { running: false, finishing: false, cleanupPending: false, last: { runId: runId(), testVersion: 3, at: "2027-06-02T14:58:00.000Z", elapsedSeconds: 835, pass: true, checks, exportImports: "Export imports: not checked — new copies need Allow access by hand" } };
  };
  await page.addInitScript(({ theme, now }) => {
    if (location.origin !== "https://asme-osu.github.io") return;
    sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.parse(now) + 3600000));
    localStorage.setItem("asmeHubTheme", theme);
  }, { theme, now });
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === hub && url.pathname.startsWith(hubPath)) {
      const name = url.pathname.slice(hubPath.length) || "index.html";
      const file = new URL(name, repo);
      if (!file.href.startsWith(repo.href)) return route.abort();
      try { return await route.fulfill({ body: readFileSync(file), contentType: type[name.split(".").at(-1)] || "application/octet-stream" }); }
      catch { return route.fulfill({ status: 404 }); }
    }
    if (url.origin === google && url.searchParams.get("embed") === "selftest") {
      expect(url.searchParams.get("mode")).toBe("rehearsal");
      const html = page_.replace('value="__MODE__"', 'value="rehearsal"').replace('value="__NONCE__"', `value="${url.searchParams.get("nonce")}"`);
      const stub = `<script>
        globalThis.google = {script: {get run() {
          let success, failure;
          const runner = new Proxy({}, {get: (_target, method) => {
            if (method === 'withSuccessHandler') return cb => {success = cb; return runner;};
            if (method === 'withFailureHandler') return cb => {failure = cb; return runner;};
            return (...args) => fetch(location.pathname + '?mockGoogleScriptRun=' + method, {method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(args)})
              .then(r => {if (!r.ok) throw Error('Simulated Google error'); return r.json();}).then(success, failure);
          }});
          return runner;
        }}};
      </script>`;
      return route.fulfill({ contentType: "text/html", body: html.replace("<script>", stub + "<script>") });
    }
    if (url.origin === google && url.searchParams.has("mockGoogleScriptRun")) {
      const action = url.searchParams.get("mockGoogleScriptRun");
      calls.push({ action, args: request.postDataJSON() });
      if (action === "getAnnualSetupConfig") return route.fulfill({ json: { workspaceMode: "rehearsal", rootFolderId: "practice_root", controlCenterId: "practice_center", configRevision: "practice-revision" } });
      if (action === "getPracticeSelfTestStatus") return route.fulfill({ json: status() });
      if (action === "runPracticeSelfTest") { run++; polls = 0; return route.fulfill({ json: status() }); }
    }
    return route.abort();
  });
  return { calls };
}

for (const { name, theme, width, height } of [
  { name: "light", theme: "light", width: 1440, height: 1000 },
  { name: "dark", theme: "dark", width: 1440, height: 1000 },
  { name: "mobile", theme: "light", width: 390, height: 844 },
]) {
  test(`Practice Step 3 runs the automatic check inside the Hub (${name})`, async ({ page, context }) => {
    await page.setViewportSize({ width, height });
    const mock = await simulateGoogle(page, theme);
    await page.goto(hub + hubPath + "#transition");
    await page.locator("#transition-open").click();
    await page.locator("#transition-year").fill("2027");
    await page.locator("#transition-run-mode").selectOption("rehearsal");
    await page.locator("#transition-start-continue").click();
    await page.getByRole("button", { name: /Step 3: Attendance & budget/ }).click();

    const panel = page.locator('[data-work-group="self-test"]');
    await expect(panel.getByRole("heading", { name: "Automatic Practice check" })).toBeVisible();
    await expect(panel.locator(".transition-self-test-status")).toHaveText("No automatic check has run yet.");
    const pagesBefore = context.pages().length;
    await page.clock.install();
    await panel.getByRole("button", { name: "Run the automatic check", exact: true }).click();
    await expect(panel.locator(".transition-self-test-status")).toHaveText("Step 3 of 7: Waiting for the check-ins and checking points…");
    await expect(panel.locator(".transition-self-test-summary")).toHaveText("Checks finished so far: 3 of 15");
    await expect(panel.locator(".transition-self-test-clock")).toContainText("It usually takes about 10 minutes.");
    const { violations } = await new AxeBuilder({ page }).include('[data-work-group="self-test"]').analyze();
    expect(violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id }) => id)).toEqual([]);

    await page.clock.runFor(6000);
    await expect(panel.locator(".transition-self-test-summary")).toContainText("Last automatic check: passed, 15 of 15 checks passed");
    await expect(panel.locator(".transition-self-test-checks li")).toHaveCount(15);
    await expect(panel.locator(".transition-self-test-checks li").first()).toContainText("✓ Passed: Earlier test files cleared.");
    expect(context.pages().length).toBe(pagesBefore);
    expect(mock.calls.filter(call => call.action === "runPracticeSelfTest")).toEqual([{ action: "runPracticeSelfTest", args: ["rehearsal", "practice-revision"] }]);

    // The passing run records all four covered answers.
    await expect(panel.getByRole("button", { name: "Record these results in the checklist" })).toHaveCount(0);
    await expect(panel.locator(".transition-self-test-next")).toContainText(/Recorded in the checklist\. \d+ more Step 3 questions to answer\./);
    const covered = ["V26", "V04", "V03", "V24"];
    for (const id of covered) {
      await expect(page.locator(`[data-answer="passed"][data-answer-for="${id}"]`)).toHaveAttribute("aria-pressed", "true");
    }
    await panel.getByRole("button", { name: "Go to the next question" }).click();
    const focusedFor = await page.evaluate(() => document.activeElement?.dataset?.answerFor);
    expect(focusedFor).toBeTruthy();
    expect(covered).not.toContain(focusedFor);
    await expect(page.locator(`[data-answer-for="${focusedFor}"]`).first()).toBeInViewport();
    const final = await new AxeBuilder({ page }).include('[data-work-group="self-test"]').analyze();
    expect(final.violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id }) => id)).toEqual([]);
    await panel.getByRole("button", { name: "Run the automatic check again" }).click();
    await expect(panel.locator(".transition-self-test-status")).toHaveText("Step 3 of 7: Waiting for the check-ins and checking points…");
    await page.clock.runFor(6000);
    await expect(panel.locator(".transition-self-test-summary")).toContainText("15 of 15 checks passed");
    expect(mock.calls.filter(call => call.action === "runPracticeSelfTest")).toHaveLength(2);
    const attendance = page.locator('[data-work-group="attendance"]');
    const hand = attendance.locator("details.transition-hand-check");
    await expect(hand.locator("summary")).toHaveText("Check by hand instead");
    await expect(attendance.getByText("Start on the Points Master’s README tab", { exact: false })).toBeHidden();
    if (process.env.ASME_SELF_TEST_SCREENSHOTS) {
      await attendance.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.ASME_SELF_TEST_SCREENSHOTS}/attendance-closed-${name}.png`, animations: "disabled" });
    }
    await hand.locator("summary").click();
    await expect(attendance.getByText("Start on the Points Master’s README tab", { exact: false })).toBeVisible();
    await expect(attendance.getByRole("button", { name: "Go to Step 2: file setup" })).toBeVisible();
    const opened = await new AxeBuilder({ page }).include('[data-work-group="attendance"]').analyze();
    expect(opened.violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id }) => id)).toEqual([]);
    if (process.env.ASME_SELF_TEST_SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.ASME_SELF_TEST_SCREENSHOTS}/attendance-open-${name}.png`, animations: "disabled" });
      await panel.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.ASME_SELF_TEST_SCREENSHOTS}/step3-${name}.png`, animations: "disabled" });
    }
  });
}
