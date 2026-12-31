import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const year = "2027-2028";
const emptyWorkspace = { workspaceMode: "", rootFolderId: "", controlCenterId: "" };
function workspace(mode, goal) {
  const rootFolderId = `fictional_${mode}_folder`, controlCenterId = `fictional_${mode}_settings`;
  return { workspaceMode: mode, rootFolderId, controlCenterId, engagementGoal: goal, configRevision: `fixture-${mode}`, existing: false };
}

async function preview(page, context, baseURL, mode, theme, { missing = false, width = 1440 } = {}) {
  const calls = [];
  const configs = { production: workspace("production", 80), rehearsal: missing ? emptyWorkspace : workspace("rehearsal", 35) };
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.addInitScript((theme) => {
    sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.now() + 3600000));
    localStorage.setItem("asmeHubTheme", theme);
    globalThis.google = { accounts: { oauth2: {
      initTokenClient: options => ({ requestAccessToken: () => options.callback({ access_token: "fictional-token", expires_in: 3600 }) }),
      hasGrantedAllScopes: () => true,
    } } };
  }, theme);
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.hostname === "script.googleapis.com" && url.pathname.endsWith(":run")) {
      const request = route.request().postDataJSON();
      calls.push(request);
      const [requestedYear, selected] = request.parameters;
      if (request.function === "getAnnualSetupConfig") return route.fulfill({ json: { done: true, response: { result: configs[selected] } } });
      if (request.function === "listTransitionBackups") return route.fulfill({ json: { done: true, response: { result: { year: requestedYear, mode: selected, attempts: [] } } } });
      return route.fulfill({ json: { done: true, error: { message: "This test simulates setup lookups only." } } });
    }
    if (url.hostname === "docs.google.com" && url.pathname.endsWith("/gviz/tq")) {
      const callback = url.searchParams.get("tqx")?.match(/responseHandler:(\w+)$/)?.[1];
      if (callback) return route.fulfill({ contentType: "application/javascript", body: `${callback}({status:'ok',table:{cols:[],rows:[]}});` });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/");
  await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
  if (width === 390) await page.getByRole("link", { name: "Transition", exact: true }).click();
  await page.getByRole("button", { name: "Open transition guide" }).click();
  await selectMode(page, mode);
  return calls;
}

async function selectMode(page, mode) {
  await page.locator("#transition-year").fill("2027");
  await page.locator("#transition-run-mode").selectOption(mode);
  await page.getByRole("button", { name: /^Check access for 2027–2028/ }).click();
  await page.getByRole("button", { name: /^Step 2: Set up files/ }).click();
  await page.locator('[data-annual-setup="connected"]').getByRole("button", { name: "Sign in with chapter Google account" }).click();
}

async function expectWorkspace(page, mode, goal, screenshot) {
  const panel = page.locator('[data-annual-setup="connected"]');
  await expect(panel.getByRole("button", { name: "Create or reopen this year’s files" })).toBeEnabled();
  await expect(panel.getByRole("spinbutton", { name: "Annual member goal" })).toHaveValue(String(goal));
  await panel.getByText("Workspace settings", { exact: true }).click();
  await expect(panel.getByRole("link", { name: /Approved annual workspace folder/ })).toHaveAttribute("href", `https://drive.google.com/drive/folders/fictional_${mode}_folder`);
  await expect(panel.getByRole("link", { name: /Approved Control Center/ })).toHaveAttribute("href", `https://docs.google.com/spreadsheets/d/fictional_${mode}_settings/edit`);
  await capture(page, panel, screenshot);
}

async function capture(page, panel, name) {
  const target = process.env.ASME_WORKSPACE_SCREENSHOTS;
  if (!target || !name) return;
  await panel.evaluate(element => {
    const body = element.closest(".transition-dialog-body");
    body.scrollTop += element.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
  });
  await page.screenshot({ path: join(target, `${name}.png`), animations: "disabled" });
}

test("changing the checklist purpose loads its separately saved workspace for the same year", async ({ page, context, baseURL }) => {
  const calls = await preview(page, context, baseURL, "production", "light");
  await expectWorkspace(page, "production", 80, "separate-workspaces-light");
  await page.getByRole("button", { name: "Change year", exact: true }).click();
  await selectMode(page, "rehearsal");
  await expectWorkspace(page, "rehearsal", 35);
  expect(calls.filter(call => call.function === "getAnnualSetupConfig").map(call => call.parameters)).toEqual([[year, "production"], [year, "rehearsal"]]);
});

test("a saved Practice workspace is available in a dark-theme checklist", async ({ page, context, baseURL }) => {
  const calls = await preview(page, context, baseURL, "rehearsal", "dark");
  await expectWorkspace(page, "rehearsal", 35, "separate-workspaces-dark");
  expect(calls.some(call => call.function === "getAnnualSetupConfig" && call.parameters[1] === "rehearsal")).toBe(true);
});

test("a missing workspace offers the President the correct setup link at 390px", async ({ page, context, baseURL }) => {
  const calls = await preview(page, context, baseURL, "rehearsal", "light", { missing: true, width: 390 });
  const panel = page.locator('[data-annual-setup="connected"]');
  await expect(panel.getByRole("status")).toContainText("The President needs to set up the Practice workspace once.");
  await expect(panel.getByRole("link", { name: /Open Annual Setup/ })).toHaveAttribute("href", /\?year=2027-2028&mode=rehearsal$/);
  await expect(panel.getByRole("button", { name: "Create or reopen this year’s files" })).toBeHidden();
  expect(calls.filter(call => call.function === "getAnnualSetupConfig").map(call => call.parameters)).toEqual([[year, "rehearsal"]]);
  await capture(page, panel, "separate-workspaces-mobile");
});


test("the President can save the missing Practice workspace without changing the Real folder", async ({ page, context, baseURL }) => {
  const template = readFileSync(new URL("../integrations/apps-script/transition-simple/ProvisionerPage.html", import.meta.url), "utf8");
  await context.addInitScript(({ real, empty }) => {
    if (location.hostname !== "script.google.com") return;
    const configs = { production: real, rehearsal: empty };
    function run(success) {
      return {
        withSuccessHandler: run,
        withFailureHandler() { return this; },
        getAnnualSetupConfig(_year, mode) { success(configs[mode]); },
        saveAnnualSetupConfig(input) { configs[input.workspaceMode] = { ...input, configRevision: "new" }; success(); },
        getPracticeSelfTestStatus() { success({ running: false, last: null }); },
        runPracticeSelfTest(mode, revision) {
          if (mode !== "rehearsal" || revision !== configs.rehearsal.configRevision) throw new Error("Wrong Practice workspace");
          success({ running: false, last: { pass: true, at: "2026-12-03T21:10:00Z", elapsedSeconds: 72,
            exportImports: "Export imports: not checked — new copies need Allow access by hand",
            checks: [{ label: "Test files and settings cleared", pass: true, detail: "Verified the marked folder is in Drive Trash." }] } });
        },
      };
    }
    globalThis.google = { script: { run: run() } };
  }, { real: workspace("production", 80), empty: { ...emptyWorkspace, configRevision: "empty" } });
  await preview(page, context, baseURL, "rehearsal", "light", { missing: true });
  await context.route("https://script.google.com/macros/s/**/exec?**", route => {
    const url = new URL(route.request().url());
    const body = template.replace("__YEAR__", url.searchParams.get("year"))
      .replace("__MODE__", url.searchParams.get("mode"))
      .replace("__EXPECTED_RUN_KEY__", "").replace("__EXPECTED_CONFIG_REVISION__", "");
    return route.fulfill({ contentType: "text/html;charset=utf-8", body });
  });
  const link = page.locator('[data-annual-setup="connected"]').getByRole("link", { name: /Open Annual Setup/ });
  const [setup] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  const purpose = setup.getByLabel("Which workspace are you using?");
  const selfTest = setup.getByRole("button", { name: "Run practice self-test" });
  await expect(purpose).toHaveValue("rehearsal");
  await expect(selfTest).toBeDisabled();
  await setup.getByLabel(/Where should the new files be stored/).fill("fictional_rehearsal_folder");
  await setup.getByLabel(/Which settings sheet should the chapter use/).fill("fictional_rehearsal_settings");
  await setup.getByLabel("Default member goal").fill("35");
  await setup.getByRole("button", { name: "Save workspace" }).click();
  await expect(setup.locator("#status")).toHaveText("Ready. Check the year and member goal.");
  await selfTest.click();
  await expect(setup.getByText("Last self-test: passed 1 of 1, Dec 3, 4:10 PM Eastern (took 1 min 12 s)")).toBeVisible();
  await expect(setup.getByText(/Passed: Test files and settings cleared/)).toBeVisible();
  await expect(setup.getByText("Export imports: not checked — new copies need Allow access by hand")).toBeVisible();
  await purpose.selectOption("production");
  await expect(selfTest).toBeHidden();
  await setup.getByText("Change saved workspace — President").click();
  await expect(setup.getByLabel(/Where should the new files be stored/)).toHaveValue("fictional_production_folder");
  await expect(setup.getByLabel("Default member goal")).toHaveValue("80");
  await purpose.selectOption("rehearsal");
  await setup.getByText("Change saved workspace — President").click();
  await expect(setup.getByLabel(/Where should the new files be stored/)).toHaveValue("fictional_rehearsal_folder");
});
