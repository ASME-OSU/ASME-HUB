import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as baseTest } from "@playwright/test";

const demoSource = JSON.parse(readFileSync(new URL("../data/demo-dashboard.json", import.meta.url), "utf8"));
const reviewEvents = [
  ["Welcome meeting", "General Body", "2026-08-27", 52],
  ["Fall social", "Social", "2026-09-03", 64],
  ["Info session", "Company Info Sessions", "2026-09-08", 11],
  ["Employer Q&A", "Company Info Sessions", "2026-09-12", 7],
  ["CAD workshop", "Technical Workshops", "2026-09-15", 16],
  ["Resume workshop", "Technical Workshops", "2026-09-19", 9],
  ["Build night", "Build Nights / Projects", "2026-09-24", 17],
  ["Trivia night", "Social", "2026-09-26", 17],
  ["Outreach planning", "Volunteering / Outreach", "2026-10-02", 8],
  ["Committee check-in", "Committee Work", "2026-10-09", 1],
  ["Prototype review", "Build Nights / Projects", "2026-10-12", 12],
].map(([name, type, date, attendance]) => ({ name, type, date, attendance }));
const demoDashboard = {
  ...demoSource,
  meta: { ...demoSource.meta, lastUpdated: "2026-10-22T13:45:00Z", systemStatus: "LIVE" },
  kpis: {
    uniqueAttendees: 131, totalCheckIns: 214, eventsHeld: 17, averageTurnout: 12.6,
    repeatAttendanceRate: 31, repeatAttendees: 41, highlyEngagedAttendees: 10, engagementGoal: 65,
  },
  attendanceTrend: reviewEvents.slice(-8).map(({ name, type, date, attendance }) => ({ label: name, type, date, attendance })),
  allEvents: reviewEvents,
  eventTypes: reviewEvents.reduce((groups, event) => {
    const group = groups.find(({ name }) => name === event.type);
    if (group) {
      group.count += event.attendance;
      group.events += 1;
    } else {
      groups.push({ name: event.type, count: event.attendance, events: 1 });
    }
    return groups;
  }, []),
  semesterMetrics: [{ semesterKey: "fall", label: "Fall 2026", start: "2026-08-01T04:00:00Z", uniqueAttendees: 131, totalCheckIns: 214, averageTurnout: 12.6 }],
};
const calendar = JSON.parse(readFileSync(new URL("./fixtures/calendar.json", import.meta.url), "utf8"));
const calendarTitle = calendar.calendars[calendar.currentAcademicYear].occurrences.find((event) => !event.allDay).title;
const calendarFeedUrl = calendar.calendars[calendar.currentAcademicYear].feedUrl;
const fixtureTime = new Date("2026-10-22T14:00:00Z");
const websiteStats = JSON.parse(readFileSync(new URL("../data/website-stats-sample.json", import.meta.url), "utf8"));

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
      "calendar_url", "calendar_ical_url", "is_active", "is_current", "updated_at",
      "settings_status", "event_metrics_sheet_tab", "budget_tracker_url",
      "budget_export_sheet_url", "budget_export_sheet_tab",
    ],
    [[
      calendar.currentAcademicYear, demoDashboard.meta.academicYear, demoDashboard.kpis.engagementGoal,
      "", "", dashboardUrl, "", "", "https://example.com/events", calendarFeedUrl, true, true, "", "", "", "",
      "fixture-budget-123456789", "Budget_Public",
    ]],
  );
  const resources = sheetTable([
    "resource_id", "label", "url", "category", "roles", "sort_order", "enabled", "academic_year",
  ]);

  const budget = sheetTable([], [
    ["academic_year", "Academic year", "2026-2027"],
    ["approved_income", "Approved income", 1000],
    ["approved_expenses", "Approved expenses", 340],
    ["planned_budget", "Planned budget", 1000],
    ["remaining_budget", "Left to spend", 660],
    ["pending_approval", "Awaiting budget approval", 75],
    ["budget_used_rate", "Budget used", 0.34, "percent"],
    ["source_updated_at", "Source updated", calendar.generatedAt],
    ["funding_model_status", "Funding model", "Confirmed"],
    ...[["social", "Social events", 150, 400], ["meetings", "General meetings", 100, 100],
      ["outreach", "Outreach", 90, 80], ["other", "Other", 0, 100]]
      .flatMap(([key, label, actual, planned]) => [
        [`category_actual_${key}`, label, actual], [`category_planned_${key}`, label, planned],
      ]),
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
          json: demoDashboard,
        });
      }
      return route.continue();
    }
    if (url.origin === "https://docs.google.com" && url.pathname.endsWith("/gviz/tq")) {
      const table = {
        Hub_Settings_Public: settings,
        Shared_Resources_Public: resources,
        Budget_Public: budget,
      }[url.searchParams.get("sheet")];
      const callback = url.searchParams.get("tqx")?.match(/responseHandler:(\w+)$/)?.[1];
      if (table && callback) {
        return route.fulfill({
          contentType: "application/javascript",
          body: `globalThis[${JSON.stringify(callback)}](${JSON.stringify({ status: "ok", table })});`,
        });
      }
    }
    if (url.origin === "https://script.google.com" && /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname)) {
      return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { ...websiteStats, sample: false, generatedAt: calendar.generatedAt } });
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

test.use({ timezoneId: "America/New_York" });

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
  // Theme switches fade colors; sampling mid-fade reports the outgoing theme's
  // colors against the incoming background, which made this check flaky.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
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
    if (width === 375) {
      await page.goto("/#events");
      await expect(page.locator("#attendance-chart")).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "light events");
      await page.goto("/#finances");
      await expect(page.locator("#budget-pace-key")).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "light finances");
      await page.goto("/#resources");
      await expect(page.locator(".resource-group").first()).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "light resources");
      await page.goto("/#overview");
    }

    if (width === 375) await menu.click();
    await expect(themeToggle).toHaveAccessibleName("Switch to dark theme");
    await themeToggle.click();
    await expect(body).toHaveAttribute("data-theme", "dark");
    await expect(themeToggle).toHaveAccessibleName("Switch to light theme");
    if (width === 375) await page.keyboard.press("Escape");
    await expectNoSeriousAccessibilityViolations(page, "dark");
    if (width === 375) {
      await page.goto("/#events");
      await expect(page.locator("#attendance-chart")).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "dark events");
      await page.goto("/#finances");
      await expect(page.locator("#budget-pace-key")).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "dark finances");
      await page.goto("/#resources");
      await expect(page.locator(".resource-group").first()).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page, "dark resources");
      await page.goto("/#overview");
    }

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
  await expect(page.locator("#topbar-section-title")).toHaveText("Events and members");
  // On phones the section tabs show location, so the header title stays hidden.
  await expect(page.locator("#topbar-section-title")).toBeHidden();
  await expect(page.locator(".mobile-section-link.is-active")).toHaveText("Events");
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
  await page.locator("#officer-role").selectOption("president");
  await expect(snapshot.getByText("Awaiting budget approval", { exact: true })).toBeVisible();
  await expect(snapshot.getByText("$75", { exact: true })).toBeVisible();
  await page.locator("#officer-role").selectOption("secretary");
  await expect(snapshot).toBeHidden();
  await page.locator("#officer-role").selectOption("webmaster");
  await expect(snapshot.getByText("Systems to check", { exact: true })).toBeVisible();
  await expect(snapshot.getByText("Participants", { exact: true })).toHaveCount(0);
  await expect(page.locator("#shared-resources-status")).toHaveText(/^Links updated /);
  await expect(page.locator("#shared-resources-technical")).toBeHidden();
  await expect(page.locator("#transition-launch-progress")).toBeVisible();
  await expect(page.locator("#transition-launch-summary")).toHaveText(/^\d{4}–\d{2} · Not started yet$/);
});

test("charts show the whole-period average, real goal progress, and same-type comparisons", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#attendance-chart-legend")).toContainText("Average turnout · 12.6");
  await expect(page.locator(".chart-average-line")).toHaveCSS("stroke-dasharray", "5px, 4px");
  await expect(page.locator("#attendance-chart .chart-axis-label").filter({ hasText: "Sep" }).first()).toBeVisible();
  await page.locator("#attendance-event-picker").selectOption("0");
  await expect(page.locator("#attendance-event-name")).toHaveText("Employer Q&A");
  await expect(page.locator("#goal-percent")).toHaveText("201%");
  await expect(page.locator("#goal-ring")).toHaveClass(/is-over-goal/);
  await expect(page.locator("#goal-ring")).toHaveAccessibleName(/201% of goal/);
  await expect(page.locator("#goal-early-prompt")).toBeVisible();
  await expect(page.locator("#funnel-returned-share")).toHaveText("31%");
  await expect(page.locator("#funnel-engaged-share")).toHaveText("8%");
  await expect(page.locator("#event-type-list .type-name").first()).toHaveText("Social");

  const rows = page.locator("#event-performance-body tr:visible");
  await expect(rows).toHaveCount(8);
  await expect(rows.filter({ has: page.getByText("Prototype review", { exact: true }) }).locator('[data-label="Date"]')).toHaveText("Oct 12");
  await expect(rows.filter({ has: page.getByText("Info session", { exact: true }) })).toContainText("Above type average");
  const expand = page.getByRole("button", { name: "Show all 11" });
  await expand.click();
  await expect(rows).toHaveCount(11);
  await expect(rows.filter({ has: page.getByText("Employer Q&A", { exact: true }) })).toContainText("Below type average");
  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(rows).toHaveCount(8);
  await expand.click();
  await page.locator("#period-filter").selectOption("fall");
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(rows).toHaveCount(8);
});

test("the mobile briefing, review filter, calendar and pacing fit the phone view", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#hero-next-event")).toContainText(calendarTitle);
  await expect(page.locator("#hero-next-event")).toContainText(/Sat, Oct 24.*6:00 PM.*Workshop room.*in 2 days/);
  await expect(page.locator("#briefing-upcoming-events")).toContainText(/Also: Finals Oct 22.*24/);
  const filter = page.getByRole("combobox", { name: "Review period" });
  await expect(filter.locator("option:checked")).toHaveText("Year to date");
  const label = await page.locator('label[for="period-filter"]').boundingBox();
  const select = await filter.boundingBox();
  expect(select.y).toBeGreaterThan(label.y + label.height);
  expect(select.width).toBeGreaterThan(200);
  await expect(page.getByText("Total check‑ins", { exact: true })).toBeVisible();

  await page.goto("/#events");
  await expect(page.locator("#attendance-event-picker option:checked")).toHaveText("8. Prototype review · Oct 12");
  await expect(page.locator("#upcoming-events .upcoming-item")).toHaveCount(1);
  await expect(page.locator("#upcoming-events")).toContainText(/Also: Finals Oct 22.*24/);

  await page.goto("/#finances");
  await expect(page.locator("#budget-pace-key")).toContainText("22% through the budget year");
  const category = (name) => page.locator(".budget-category-row").filter({ hasText: name });
  await expect(category("Social events")).not.toHaveClass(/is-over|is-near/);
  await expect(category("General meetings")).toHaveClass(/is-near/);
  await expect(category("Outreach")).toHaveClass(/is-over/);
  await expect(page.locator(".budget-year-marker")).toHaveCount(4);
});

test("resources stay grouped and searchable with whole-row links and a separate private marker", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await unlockTab(page);
  await page.goto("/#resources");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const resources = page.locator("#resources");
  const groups = resources.locator(".resource-group");
  await expect(groups.getByRole("heading")).toHaveText(["Operations", "Attendance", "Finance", "Communications", "Members", "Technology"]);
  await expect(resources.locator("#frequent-resource-grid a").first()).toBeVisible();
  const sharePoint = resources.locator("a.resource-row").filter({ hasText: "Executive Board SharePoint" });
  await expect(sharePoint).toHaveCount(1);
  await expect(sharePoint).toHaveAttribute("href", /^https:\/\/buckeyemailosu\.sharepoint\.com\//);
  await expect(sharePoint).toHaveAttribute("rel", "noopener");
  await expect(sharePoint.locator(".resource-access")).toHaveText("Private");
  await expect(sharePoint.locator(".resource-row-destination use")).toHaveAttribute("href", "#icon-external");
  await expect(sharePoint.getByRole("link")).toHaveCount(0);

  await resources.getByLabel("Filter resources").selectOption("Finance");
  await expect(groups.getByRole("heading")).toHaveText(["Finance"]);
  await expect(resources.locator("#frequent-resources")).toBeHidden();
  const search = resources.locator("#resource-search");
  await search.fill("fundraising");
  await expect(resources.locator(".resource-row")).toHaveCount(1);
  await expect(resources.locator(".resource-row")).toContainText(/fundraising/i);
  await search.fill("no matching tool phrase");
  await expect(resources.getByRole("heading", { name: "No matching resources" })).toBeVisible();
  await search.clear();
  await resources.getByLabel("Filter resources").selectOption("all");
  await expect(groups).toHaveCount(6);
  await expect(resources.locator("#frequent-resources")).toBeVisible();
});

test("the rail has distinct icons, keyboard tooltips, and a direct priorities badge", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const rail = page.getByRole("navigation", { name: "Dashboard navigation" });
  const icons = await rail.locator(".nav-link use").evaluateAll(uses => uses.map(use => use.getAttribute("href")));
  expect(new Set(icons).size).toBe(icons.length);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator("body")).toHaveClass(/sidebar-collapsed/);
  const finances = rail.getByRole("link", { name: "Finances" });
  await rail.getByRole("link", { name: "Members" }).focus();
  await page.keyboard.press("Tab");
  await expect(finances).toBeFocused();
  await expect.poll(() => finances.evaluate(link => getComputedStyle(link, "::after").content)).toBe('"Finances"');
  const operations = rail.getByRole("link", { name: "Operations" });
  await operations.hover();
  await expect.poll(() => operations.evaluate(link => getComputedStyle(link, "::after").content)).toBe('"Operations"');
  await operations.click();
  await expect(page.locator("#topbar-section-title")).toHaveText("System health");
  const badge = rail.getByRole("link", { name: /open items?\. Go to Role priorities/ });
  await expect(badge).toHaveAttribute("href", "#role-priorities");
  await badge.click();
  await expect(page).toHaveURL(/#role-priorities$/);
  await expect(page.locator("#role-priorities")).toBeInViewport();
  await expect(page.locator("#topbar-section-title")).toHaveText("Chapter pulse");

  await page.locator("#finances").evaluate(section => section.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(page.locator("#topbar-section-title")).toHaveText("Finances");
  await expect(finances).toHaveAttribute("aria-current", "location");
});

test("every drop-down shares one arrow, and meeting view tiles evenly, fills the goal card and shows website stats", async ({ page }) => {
  await unlockTab(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.locator("#goal-percent")).not.toHaveText("—");
  const arrows = await page.evaluate(() => [...document.querySelectorAll("select")].map((select) => {
    const style = getComputedStyle(select);
    return { id: select.id, appearance: style.appearance, padding: style.paddingRight, position: style.backgroundPositionX, image: /select-chevron(-light)?\.svg/.test(style.backgroundImage) };
  }));
  expect(arrows.length).toBeGreaterThan(10);
  for (const arrow of arrows) {
    expect(arrow, arrow.id).toMatchObject({ appearance: "none", padding: "38px", position: "calc(100% - 14px)", image: true });
  }

  await page.locator("#meeting-mode-button").click();
  const goal = await page.evaluate(() => {
    const panel = document.querySelector(".goal-panel").getBoundingClientRect();
    const ring = document.querySelector("#goal-ring").getBoundingClientRect();
    return { panel: panel.height, ring: ring.width };
  });
  expect(goal.ring).toBeGreaterThanOrEqual(170);
  expect(goal.ring / goal.panel).toBeGreaterThan(0.4);

  // Priorities, System health and Upcoming share the first row; funnel and event types share a later one.
  const rows = await page.evaluate(() => Object.fromEntries(
    ["command-card-priorities", "health-panel", "upcoming-panel", "funnel-panel", "event-types-panel"]
      .map((name) => [name, Math.round(document.querySelector(`.${name}`).getBoundingClientRect().top)]),
  ));
  expect(rows["health-panel"]).toBe(rows["command-card-priorities"]);
  expect(rows["upcoming-panel"]).toBe(rows["command-card-priorities"]);
  expect(rows["event-types-panel"]).toBe(rows["funnel-panel"]);
  const kpiShades = await page.locator(".kpi-card").evaluateAll((cards) => cards.map((card) => getComputedStyle(card).backgroundImage + getComputedStyle(card).backgroundColor));
  expect(new Set(kpiShades).size, "every KPI card has the same background").toBe(1);

  const stats = page.locator("#website-stats");
  await expect(stats).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Meeting dashboard sections" }).getByRole("link", { name: "Website" })).toHaveAttribute("href", "#website-stats-title");
  await expect(stats.locator(".website-stats-tile").first()).toBeVisible();
  await expect(stats.locator(".website-stats-daily").first()).toBeVisible();
  await expect(stats.locator(".website-stats-bars").first()).toBeHidden();
  await expect(stats.locator(".website-stats-calendar").first()).toBeHidden();
  await expect(stats.locator(".website-stats-gearly")).toBeHidden();
  const order = await page.evaluate(() => ["performance-panel", "website-stats-panel", "budget-panel"]
    .map((name) => document.querySelector(`.${name}`).getBoundingClientRect().top));
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
});

test("coming back to an old tab refreshes in place, and an expired session asks for the password", async ({ page }) => {
  await unlockTab(page);
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.locator("#period-filter").selectOption("fall");
  let reads = 0;
  page.on("request", (request) => { if (request.url().includes("/data/demo-dashboard.json")) reads += 1; });
  const comeBack = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));

  await comeBack();
  expect(reads, "A recent load is not repeated").toBe(0);

  await page.clock.setFixedTime(new Date(fixtureTime.getTime() + 40 * 60 * 1000));
  await comeBack();
  await expect.poll(() => reads).toBe(1);
  await expect(page.locator("#period-filter")).toHaveValue("fall");
  await expect(page.locator("#kpi-unique-attendees")).toHaveText("131");

  // An open dialog may hold unsaved work, so the session ends only after it closes.
  await page.clock.setFixedTime(new Date(fixtureTime.getTime() + 2 * 60 * 60 * 1000));
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("#hub-search-dialog")).toBeVisible();
  await comeBack();
  await expect(page.locator("#access-gate")).toBeHidden();
  await page.keyboard.press("Escape");
  await comeBack();
  await expect(page.locator("#access-gate")).toBeVisible();
  await expect(page.locator("#main-content")).toBeHidden();
});

test("the dark login box rings the whole field, with no clipped bar inside it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const input = page.locator("#hub-password");
  await input.click();
  await expect(input).toHaveCSS("outline-style", "none");
  await expect(page.locator(".password-field")).toHaveCSS("outline-style", "solid");
});

test("the transition guide waits for a purpose, then walks through switching on the year", async ({ page }) => {
  await page.route("https://accounts.google.com/gsi/client", route => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/");
  const defs = await import("../assets/js/transition-steps.js");
  await page.evaluate(() => sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.now() + 3600000)));
  await page.goto("/#transition");
  await page.reload();
  await page.locator("#transition-open").click();
  await expect(page.locator("#transition-run-mode")).toHaveValue("");
  await page.locator(".transition-stepper-button").nth(2).click();
  await expect(page.locator("#transition-status")).toHaveText("Choose Practice or Real handoff first.");
  await expect(page.locator("#transition-run-mode")).toBeFocused();

  const checks = Object.fromEntries(defs.TRANSITION_CHECKS.filter(check => check.modes.includes("production")).map(check => [check.id, "passed"]));
  await page.evaluate(checks => localStorage.setItem("asmeHubTransitionProgressV2:2027-2028:switch-test", JSON.stringify({
    version: 2, guideVersion: "officer-transition-guide-15", year: "2027-2028", run: { id: "switch-test", name: "Real handoff test", mode: "production" },
    savedAt: "2027-05-01T12:00:00.000Z", steps: { T01: "complete", T02: "complete", T03: "complete", T04: "complete" }, checks, reasons: {}, notes: {}
  })), checks);
  await page.reload();
  await page.locator("#transition-open").click();
  const finish = page.getByRole("button", { name: "Finish handoff" });
  await expect(finish).toBeDisabled();
  for (const { id } of defs.TRANSITION_SWITCH_STEPS) await page.locator(`[data-switch-step="${id}"]`).check();
  await finish.click();
  await expect(page.getByRole("button", { name: "Handoff recorded" })).toBeDisabled();
  await expect(page.locator("[data-switch-step]").first()).toBeDisabled();
});

test("typing a year and immediately changing purpose starts the displayed checklist", async ({ page }) => {
  await unlockTab(page);
  await page.route("https://accounts.google.com/gsi/client", route => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/#transition");
  await page.locator("#transition-open").click();
  const year = page.locator("#transition-year");
  const purpose = page.locator("#transition-run-mode");
  await year.fill("2032");
  await purpose.selectOption("rehearsal");
  await expect(page.locator("#transition-start-continue")).toHaveText("Check access for 2032–2033 · Practice");
  await year.clear();
  await year.pressSequentially("2027");
  await expect(year).toBeFocused();
  await expect(page.locator("#transition-guide-year")).toHaveText("2027–2028");
  await purpose.selectOption("production");
  await expect(year).toHaveValue("2027");
  await page.getByRole("button", { name: "Check access for 2027–2028 · Real handoff" }).click();
  await expect(page.locator("#transition-ready-context")).toHaveText("2027–2028 · Real handoff");
  const saved = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("asmeHubTransitionProgressV2:")));
  expect(saved).toHaveLength(1);
  expect(saved[0]).toContain(":2027-2028:");
});

test("hiding or discarding the selected preview restores a filterable previous year", async ({ page, baseURL }) => {
  await unlockTab(page);
  await page.route(new URL("/data/demo-dashboard.json", baseURL).href, route => route.fulfill({ json: {
    ...demoDashboard, monthlyMetrics: [{ monthKey: "2026-10", label: "October 2026", start: "2026-10-01T04:00:00Z",
      uniqueAttendees: 10, totalCheckIns: 11, eventsHeld: 4, averageTurnout: 2.75 }],
  } }));
  await page.goto("/");
  const year = page.locator("#academic-year");
  const total = page.locator("#kpi-total-checkins");
  const period = page.locator("#period-filter");
  const preview = page.getByRole("button", { name: "Preview and refresh" });
  await expect(total).toHaveText("214");
  const next = new URL("/next.json", baseURL);
  await page.route(next.href, route => route.fulfill({ json: {
    ...demoDashboard, meta: { ...demoDashboard.meta, academicYear: "2027–2028" },
    kpis: { ...demoDashboard.kpis, totalCheckIns: 310 }, semesterMetrics: [],
  } }));
  for (const discard of [false, true]) {
    await period.selectOption("fall");
    await page.locator("#sidebar-settings").click();
    await page.locator("#settings-new-year").click();
    await page.locator("#settings-is-active").check();
    await page.locator("#settings-dashboard-url").fill(next.href);
    await preview.click();
    await expect(year).toHaveValue("2027-2028");
    await expect(total).toHaveText("310");
    await year.selectOption("2026-2027");
    await period.selectOption("2026-10");
    await expect(total).toHaveText("11");
    await year.selectOption("2027-2028");
    await expect(period).toHaveValue("ytd");
    await expect(total).toHaveText("310");
    await page.locator("#sidebar-settings").click();
    if (discard) await page.locator("#settings-discard-preview").click();
    else {
      await page.locator("#settings-is-active").uncheck();
      await preview.click();
    }
    await expect(year).toHaveValue("2026-2027");
    await expect(period).toHaveValue("ytd");
    await expect(total).toHaveText("214");
    await period.selectOption("fall");
    await expect(page.locator("#kpi-unique-attendees")).toHaveText("131");
  }
});
