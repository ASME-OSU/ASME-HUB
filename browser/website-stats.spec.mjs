import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const sample = JSON.parse(readFileSync(new URL("../data/website-stats-sample.json", import.meta.url), "utf8"));
const serviceUrl = "https://script.google.com/macros/s/AKfycbFictionalWebsiteStats123/exec";

test.use({ timezoneId: "America/New_York" });

// Points config.js at another web app address ("" = not connected).
async function useServiceUrl(context, url) {
  await context.route("**/assets/js/config.js*", async route => {
    const body = (await (await route.fetch()).text()).replace(/(websiteStats: \{\s*url: )"[^"]*"/, `$1${JSON.stringify(url)}`);
    await route.fulfill({ contentType: "application/javascript", body });
  });
}

test.beforeEach(async ({ page, context, baseURL }) => {
  await context.route("**/*", route => (new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort()));
  await page.clock.setFixedTime(new Date("2026-12-08T15:00:00Z"));
  await page.addInitScript(() => sessionStorage.setItem("asmeHubUnlockedUntil", String(Date.now() + 3600000)));
});

async function expectAccessible(page) {
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => { document.body.dataset.theme = value; }, theme);
    const { violations } = await new AxeBuilder({ page }).include("#website-stats").analyze();
    expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id }) => `${theme}: ${id}`)).toEqual([]);
  }
}

test("the Hub is connected to the chapter's deployed web app", async ({ page }) => {
  const config = await (await page.request.get("/assets/js/config.js")).text();
  expect(config).toMatch(/websiteStats: \{\s*url: "https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec"/);
});

test("without a web app address the panel says so and can preview the sample", async ({ page, context }) => {
  await useServiceUrl(context, "");
  await page.goto("/#operations");
  const panel = page.locator("#website-stats");
  await expect(panel).toContainText("Website stats aren’t connected yet");
  await expect(panel.getByRole("link", { name: "Open the full Looker Studio report" })).toHaveAttribute("href", sample.reportUrl);
  await panel.getByRole("button", { name: "Preview with sample numbers" }).click();
  await expect(panel).toContainText("Sample numbers, not real data");
  await expect(panel).toContainText("412 people visited the chapter website in the last 28 days — up 12% from the 28 days before.");
  await expect(panel.getByRole("region", { name: "Career Packet" })).toContainText("284 chapters opened");
  const packet = panel.getByRole("region", { name: "Career Packet" });
  // Gearly's charts lengthen the website card, so the Career Packet shows three charts and tucks one away.
  await expect(packet.getByText("Resume template (Word)")).toBeVisible();
  await expect(packet.getByText("Most-viewed pages")).toBeHidden();
  await packet.getByText("More details (1 more chart)").click();
  await expect(packet.getByText("Most-viewed pages")).toBeVisible();
  await expect(panel.getByRole("region", { name: "Chapter website" }).locator(".website-stats-actions").first()).toHaveText("19 sign-up clicks ▲36%11 GroupMe join clicks No change");
  await expect(panel.getByRole("region", { name: "Chapter website" }).locator(".website-stats-tile").first()).toHaveText("People who visited412▲12%");

  // The daily chart reads out each day by keyboard, and the calendar puts the same numbers on their dates.
  const chart = page.locator("#website-stats-website-daily");
  await chart.focus();
  await page.keyboard.press("End");
  const last = sample.sites[0].dailyVisitors.at(-1);
  await expect(chart.locator(".website-stats-tooltip")).toHaveText(`${last} visitorsSun, Dec 6 · last 28 days`);
  await page.keyboard.press("Home");
  await expect(chart.locator(".website-stats-tooltip")).toContainText("Mon, Oct 12 · 28 days before");
  await chart.hover({ position: { x: 10, y: 60 } });
  await expect(chart.locator(".website-stats-tooltip")).toBeVisible();
  await expect(panel.getByText("Show daily numbers")).toHaveCount(0);
  for (const [index, name] of ["Chapter website", "Career Packet"].entries()) {
    const region = panel.getByRole("region", { name });
    const calendar = region.getByRole("group", { name: "Visitors by date" });
    // The calendar is a drop-down that starts closed.
    await expect(region.locator(".website-stats-calendar > summary")).toBeVisible();
    await expect(calendar).toBeHidden();
    await region.getByText("Visitors by date", { exact: true }).click();
    const count = sample.sites[index].dailyVisitors.at(-1);
    await expect(calendar.getByRole("table", { name: "Visitors by date December 2026" })).toBeVisible();
    await expect(calendar.getByRole("cell", { name: `December 6: ${count} visitor${count === 1 ? "" : "s"}` })).toBeVisible();
    await expect(calendar.getByRole("cell", { name: "December 7: no number" })).toHaveText("7December 7: no number");
  }
  await expectAccessible(page);
});

test("the calendar moves between the covered months by keyboard, keeps its height and tells 0 from no number", async ({ page, context }) => {
  // January 2027 needs six rows and February five; day 3 had no visitors and day 4 was never counted.
  const dailyVisitors = Array.from({ length: 56 }, (_, index) => index + 1);
  dailyVisitors[2] = 0;
  dailyVisitors[3] = null;
  dailyVisitors[4] = 1234;
  const summary = {
    ...sample,
    sample: false,
    window: { days: 28, previous: { startDate: "2027-01-01", endDate: "2027-01-28" }, current: { startDate: "2027-01-29", endDate: "2027-02-25" } },
    sites: sample.sites.map(site => ({ ...site, dailyVisitors })),
  };
  await useServiceUrl(context, serviceUrl);
  await context.route(serviceUrl, route => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: summary }));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#operations");
  const website = page.locator("#website-stats").getByRole("region", { name: "Chapter website" });
  await website.getByText("Show charts").click();
  const dropdown = website.locator(".website-stats-calendar > summary");
  const calendar = website.getByRole("group", { name: "Visitors by date" });
  await expect(calendar).toBeHidden();
  await dropdown.focus();
  await page.keyboard.press("Enter");
  await expect(calendar).toBeVisible();
  const previous = calendar.getByRole("button", { name: "Previous month" });
  const next = calendar.getByRole("button", { name: "Next month" });
  const height = async () => (await calendar.boundingBox()).height;

  await expect(calendar.getByRole("table")).toHaveAccessibleName("Visitors by date February 2027");
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await expect(calendar.getByRole("cell", { name: "February 25: 56 visitors" })).toBeVisible();
  await expect(calendar.getByRole("cell", { name: "February 26: no number" })).toBeVisible();
  const before = await height();
  // The back arrow keeps clear of the drop-down above it.
  // Read both positions in one frame while the page scrolls to the focused control.
  const gap = await previous.evaluate(button => {
    const summary = button.closest("details").querySelector("summary");
    return button.getBoundingClientRect().top - summary.getBoundingClientRect().bottom;
  });
  expect(gap).toBeGreaterThanOrEqual(16);

  await previous.focus();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("table")).toHaveAccessibleName("Visitors by date January 2027");
  await expect(previous).toBeFocused();
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("table")).toHaveAccessibleName("Visitors by date January 2027");
  expect(await height()).toBe(before);

  const zero = calendar.getByRole("cell", { name: "January 3: 0 visitors" });
  const missing = calendar.getByRole("cell", { name: "January 4: no number" });
  await expect(zero.locator("strong")).toHaveText("0");
  await expect(missing.locator("strong")).toHaveCount(0);
  const background = cell => cell.evaluate(node => getComputedStyle(node).backgroundColor);
  expect(await background(zero)).not.toBe(await background(missing));

  // Nothing spills out sideways on a phone, even a four-digit day.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const spill = await calendar.locator(".website-stats-calendar-day strong").evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.closest("td").clientWidth).map(node => node.textContent));
  expect(spill).toEqual([]);
  await expectAccessible(page);

  // The drop-down closes again, and the Career Packet's calendar has its own month.
  await dropdown.click();
  await expect(calendar).toBeHidden();
  const packet = page.locator("#website-stats").getByRole("region", { name: "Career Packet" });
  await packet.getByText("Show charts").click();
  await packet.getByText("Visitors by date", { exact: true }).click();
  await expect(page.locator("#website-stats-careerPacket-calendar").getByRole("table")).toHaveAccessibleName("Visitors by date February 2027");
});

test("Gearly's answer rate and topics sit under the chapter website, and older or partial summaries still work", async ({ page, context }) => {
  let site = {};
  await useServiceUrl(context, serviceUrl);
  await context.route(serviceUrl, route => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { ...sample, sample: false, sites: [{ ...sample.sites[0], ...site }, sample.sites[1]] } }));
  await page.goto("/#operations");
  const panel = page.locator("#website-stats");
  const website = panel.getByRole("region", { name: "Chapter website" });
  const packet = panel.getByRole("region", { name: "Career Packet" });
  const gearly = website.getByRole("group", { name: "Gearly, the chat guide" });
  await expect(gearly).toContainText("Gearly answered 46 of 58 questions (79%) in the last 28 days.");
  await expect(gearly.locator(".website-stats-actions")).toHaveText("46 answered5 offered choices7 not answered");
  await expect(gearly.getByRole("figure", { name: "What people ask Gearly about" }).getByRole("listitem").nth(1)).toContainText("Joining");
  await expect(gearly.getByRole("figure", { name: "Closest topic when Gearly had no answer" }).getByRole("listitem").first()).toContainText("No matching topic");
  await expect(packet.getByText("Gearly")).toHaveCount(0);
  // The paper report leaves Gearly out and keeps one Career Packet chart, so it stays the same length.
  await page.emulateMedia({ media: "print" });
  await expect(website.locator(".website-stats-gearly")).toBeHidden();
  await expect(packet.locator(".website-stats-expand > .website-stats-bars:visible")).toHaveCount(1);
  await page.emulateMedia({ media: null });
  await expectAccessible(page);

  site = { gearlyTopics: null, unavailable: ["gearlyTopics"] };
  await page.reload();
  await expect(gearly).toContainText("(79%)");
  await expect(gearly.getByRole("figure")).toHaveCount(0);
  await expect(website).toContainText("Not available right now: Gearly topics.");

  site = { gearly: { answered: 0, unsure: 0, missed: 0 }, gearlyTopics: { asked: [], missed: [] } };
  await page.reload();
  await expect(gearly).toContainText("No one has asked Gearly a question in the last 28 days.");
  await expect(gearly).not.toContainText("%");

  // The live script's summary from before this change has neither field.
  site = { gearly: undefined, gearlyTopics: undefined };
  await page.reload();
  await expect(website).toContainText("412 people visited the chapter website");
  await expect(gearly).toHaveCount(0);
  await expect(website).not.toContainText("Not available right now");
  await expect(packet.getByText("More details (3 more charts)")).toBeVisible();
});

test("on a phone each card shows the highlights and opens its charts with one tap", async ({ page, context }) => {
  await useServiceUrl(context, "");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#operations");
  const panel = page.locator("#website-stats");
  await panel.getByRole("button", { name: "Preview with sample numbers" }).click();
  const website = panel.getByRole("region", { name: "Chapter website" });
  await expect(website.locator(".website-stats-tile")).toHaveCount(3);
  await expect(website.getByText("Daily visitors")).toBeHidden();
  await expect(website.getByText("Calendar page")).toBeHidden();
  await website.getByText("Show charts").click();
  await expect(website.getByText("Daily visitors")).toBeVisible();
  await expect(website.getByText("Calendar page")).toBeVisible();
  await expect(website.getByText("Hide charts")).toBeVisible();
  await expect(website.getByRole("group", { name: "Gearly, the chat guide" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
});

test("a connected web app summary renders, and an old one is flagged", async ({ page, context }) => {
  let summary = { ...sample, sample: false };
  await useServiceUrl(context, serviceUrl);
  await context.route(serviceUrl, route => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: summary }));
  await page.goto("/#operations");
  const panel = page.locator("#website-stats");
  await expect(panel).toContainText("Updated Dec 7, 2026");
  await expect(panel).toContainText("Visits from China and Singapore are left out");
  await expect(panel).not.toContainText("more than three days old");
  await expectAccessible(page);

  summary = { ...summary, generatedAt: "2026-11-20T11:00:00.000Z" };
  await page.reload();
  await expect(panel).toContainText("These numbers are more than three days old");
});

test("an unreachable web app shows a plain error and keeps the report link", async ({ page, context }) => {
  await useServiceUrl(context, serviceUrl);
  await context.route(serviceUrl, route => route.fulfill({ status: 500, body: "" }));
  await page.goto("/#operations");
  const panel = page.locator("#website-stats");
  await expect(panel).toContainText("Website stats couldn’t be loaded right now");
  await expect(panel.getByRole("link", { name: "Open the full Looker Studio report" })).toBeVisible();
});
