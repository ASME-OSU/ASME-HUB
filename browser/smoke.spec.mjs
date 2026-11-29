import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as baseTest } from "@playwright/test";

const demoDashboard = JSON.parse(readFileSync(new URL("../data/demo-dashboard.json", import.meta.url), "utf8"));
const calendar = JSON.parse(readFileSync(new URL("./fixtures/calendar.json", import.meta.url), "utf8"));
const calendarTitle = calendar.calendars[calendar.currentAcademicYear].occurrences[0].title;
const calendarFeedUrl = calendar.calendars[calendar.currentAcademicYear].feedUrl;
const fixtureTime = new Date("2026-10-22T14:00:00Z");

const test = baseTest.extend({
  cspViolations: [async ({ page }, use) => {
    const violations = [];
    await page.exposeFunction("recordHubCspViolation", (violation) => violations.push(violation));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", ({ effectiveDirective, blockedURI, disposition }) => {
        void globalThis.recordHubCspViolation({ effectiveDirective, blockedURI, disposition });
      });
    });
    await use(violations);
  }, { auto: true }],
});

function sheetTable(headers, rows = []) {
  return {
    cols: headers.map((label) => ({ label })),
    rows: rows.map((row) => ({ c: row.map((v) => ({ v })) })),
  };
}

async function stubFeeds(context, baseURL) {
  const dashboardUrl = new URL("/data/demo-dashboard.json", baseURL).href;
  const settings = sheetTable(
    [
      "academic_year", "label", "engagement_goal", "attendance_sheet_url",
      "attendance_sheet_tab", "dashboard_url", "attendance_form_url", "points_master_url",
      "calendar_url", "calendar_ical_url", "is_active", "is_current",
    ],
    [[
      calendar.currentAcademicYear, demoDashboard.meta.academicYear, demoDashboard.kpis.engagementGoal,
      "", "", dashboardUrl, "", "", "https://example.com/events", calendarFeedUrl, true, true,
    ]],
  );
  const resources = sheetTable([
    "resource_id", "label", "url", "category", "roles", "sort_order", "enabled", "academic_year",
  ]);

  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) {
      if (url.pathname === "/data/calendar.json") return route.fulfill({ json: calendar });
      if (url.pathname === "/data/social-automation.json") {
        const workflow = (label, conclusion) => ({
          label, available: true, maxAgeHours: 6,
          latest: { status: "completed", startedAt: calendar.generatedAt },
          completed: { conclusion },
        });
        return route.fulfill({ json: {
          schemaVersion: 1,
          generatedAt: calendar.generatedAt,
          workflows: [workflow("Posting dispatcher", "failure"), workflow("Calendar import", "success"), workflow("Deployment", "success")],
        } });
      }
      if (url.href === dashboardUrl) {
        return route.fulfill({
          json: { ...demoDashboard, meta: { ...demoDashboard.meta, systemStatus: "LIVE" } },
        });
      }
      return route.continue();
    }
    if (url.origin === "https://docs.google.com" && url.pathname.endsWith("/gviz/tq")) {
      const table = {
        Hub_Settings_Public: settings,
        Shared_Resources_Public: resources,
      }[url.searchParams.get("sheet")];
      const callback = url.searchParams.get("tqx")?.match(/responseHandler:(\w+)$/)?.[1];
      if (table && callback) {
        return route.fulfill({
          contentType: "application/javascript",
          body: `globalThis[${JSON.stringify(callback)}](${JSON.stringify({ status: "ok", table })});`,
        });
      }
    }
    if (url.origin === "https://asme-osu.github.io" && url.pathname === "/ASME-Social-Hub/data/posting-health.json") {
      return route.fulfill({
        headers: { "access-control-allow-origin": baseURL },
        json: {
          schemaVersion: 1,
          generatedAt: calendar.generatedAt,
          activeYear: "2026-27",
          calendar: { generatedAt: calendar.generatedAt, feedUrl: calendarFeedUrl, candidates: [] },
          campaigns: [],
        },
      });
    }
    throw new Error(`Unexpected external request in browser smoke test: ${url.origin}${url.pathname}`);
  });
}

test.beforeEach(async ({ page, context, baseURL }) => {
  await stubFeeds(context, baseURL);
  await page.clock.setFixedTime(fixtureTime);
});

async function unlockTab(page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.now() + 60 * 60 * 1000));
  });
}

test.afterEach(async ({ page, cspViolations }) => {
  expect.soft(cspViolations, "Browser Content Security Policy violations").toEqual([]);
  const consoleErrors = (await page.consoleMessages())
    .filter((message) => message.type() === "error")
    .map((message) => `${message.text()} (${message.location().url})`);
  const uncaughtErrors = (await page.pageErrors()).map((error) => error.message);
  expect([...consoleErrors, ...uncaughtErrors], "Browser console and uncaught errors").toEqual([]);
});

async function expectNoSeriousAccessibilityViolations(page, theme) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const failures = violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }));
  expect.soft(failures, `Serious or critical axe violations in ${theme} theme`).toEqual([]);
}

for (const [width, height] of [[1440, 900], [768, 1024], [375, 812]]) {
  test(`renders dashboard KPIs and passes axe in both themes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await unlockTab(page);
    // Sample each theme after its colors settle, including immediately after toggling.
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

    for (const [id, value] of Object.entries({
      "kpi-unique-attendees": demoDashboard.kpis.uniqueAttendees,
      "kpi-total-checkins": demoDashboard.kpis.totalCheckIns,
      "kpi-events-held": demoDashboard.kpis.eventsHeld,
      "kpi-average-turnout": demoDashboard.kpis.averageTurnout,
      "kpi-repeat-rate": `${demoDashboard.kpis.repeatAttendanceRate}%`,
    })) {
      await expect(page.locator(`#${id}`)).toHaveText(String(value));
    }
    const calendarCard = page.locator("#upcoming-events").getByText(calendarTitle);
    if (width === 375) await expect(calendarCard).toBeAttached();
    else await expect(calendarCard).toBeVisible();

    const body = page.locator("body");
    const menu = page.locator("#mobile-menu-button");
    const themeToggle = page.locator(width === 375 ? "#sidebar-theme-toggle" : "#theme-toggle");
    await expect(body).toHaveAttribute("data-theme", "light");
    await expectNoSeriousAccessibilityViolations(page, "light");

    if (width === 375) await menu.click();
    await expect(themeToggle).toHaveAccessibleName("Switch to dark theme");
    await themeToggle.click();
    await expect(body).toHaveAttribute("data-theme", "dark");
    await expect(themeToggle).toHaveAccessibleName("Switch to light theme");
    if (width === 375) await page.keyboard.press("Escape");
    await expectNoSeriousAccessibilityViolations(page, "dark");

    await page.reload();
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    await expect(body).toHaveAttribute("data-theme", "dark");
  });
}

test("opens and dismisses the navigation drawer at 375 pixels", async ({ page }) => {
  await unlockTab(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const menu = page.locator("#mobile-menu-button");
  const drawer = page.locator("#sidebar");
  const close = drawer.getByRole("button", { name: "Close navigation" });
  await expect(menu).toHaveAccessibleName("Open navigation");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(drawer).not.toBeInViewport();

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(drawer).toBeInViewport();
  await expect(close).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(drawer).not.toBeInViewport();
  await expect(menu).toBeFocused();

  await menu.click();
  await drawer.getByRole("link", { name: "Events" }).click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/#events$/);
  await expect(drawer).not.toBeInViewport();
});

test("keeps a fresh tab locked and delays attempts after five incorrect phrases", async ({ page }) => {
  await page.goto("/");
  const gate = page.locator("#access-gate");
  const dashboard = page.locator("#app-shell");
  const password = gate.locator("#hub-password");
  const submit = gate.getByRole("button", { name: "Open dashboard" });
  const error = gate.getByRole("alert");

  await expect(gate).toBeVisible();
  await expect(dashboard).toBeHidden();

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await password.fill(`obviously fake browser test phrase ${attempt}`);
    await submit.click();
    await expect(error).toHaveText("That password does not match. Check capitalization and try again.");
  }
  await password.fill("obviously fake browser test phrase 5");
  await submit.click();
  await expect(error).toContainText("Wait 1 second before trying again.");

  await password.fill("another obviously fake browser test phrase");
  await submit.click();
  await expect(error).toHaveText("Too many incorrect attempts. Wait 1 second before trying again.");
  await expect(gate).toBeVisible();
  await expect(dashboard).toBeHidden();
});

test("the agenda links to actions, and mobile System health jumps to the only detailed priority list", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const agenda = page.getByRole("list", { name: "Top action items" });
  await expect(agenda.getByRole("link")).toHaveCount(3);
  await expect(agenda.getByRole("link", { name: "Social posting needs attention" }))
    .toHaveAttribute("href", "https://asme-osu.github.io/ASME-Social-Hub/");
  await expect(page.locator("#briefing-role-card")).toBeHidden();

  await page.goto("/#operations");
  const health = page.locator("#health-attention-grid .health-item").filter({ hasText: "Social posting" });
  await expect(health.getByText("ACTION", { exact: true })).toBeVisible();
  await expect(health.getByText(/Scheduled social posts/)).toHaveCount(0);
  await health.getByRole("link", { name: "See priorities" }).click();
  await expect(page).toHaveURL(/#role-priorities$/);

  const priority = page.locator("#role-priorities .briefing-priority").filter({ hasText: "Social posting needs attention" });
  await expect(priority.getByText(/Scheduled social posts aren’t going out/)).toBeVisible();
  await expect(priority.getByText(/Posting dispatcher/)).toBeHidden();
  await priority.getByText("Technical details", { exact: true }).click();
  await expect(priority.getByText(/Posting dispatcher/)).toBeVisible();
  await expect(page.locator("#role-priorities .briefing-priority").filter({ hasText: "Social posting" })).toHaveCount(1);
  await expect(priority.locator("details")).toHaveCount(1);
  const open = await page.locator("#nav-alert-count").textContent();
  await expect(page.locator("#operations-count")).toHaveText(new RegExp(`^${open} open items?$`));
  await expect(page.locator("#briefing-priority-count")).toHaveText(new RegExp(`^${open} open`));
});

test("a role switch reveals its own metric and the links status keeps diagnostics collapsed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  const snapshot = page.locator("#briefing-role-card");
  await expect(snapshot).toBeHidden();
  await page.locator("#officer-role").selectOption("treasurer");
  await expect(snapshot).toBeHidden();
  await page.locator("#officer-role").selectOption("webmaster");
  await expect(snapshot.getByText("Systems to check", { exact: true })).toBeVisible();
  await expect(snapshot.getByText("Participants", { exact: true })).toHaveCount(0);
  await expect(page.locator("#shared-resources-status")).toHaveText(/^Links updated /);
  await expect(page.locator("#shared-resources-technical")).toBeHidden();
  await expect(page.locator("#transition-launch-progress")).toBeVisible();
  await expect(page.locator("#transition-launch-summary")).toHaveText(/Real handoff for \d{4}–\d{2} · \d+ of \d+ tasks done/);
});
