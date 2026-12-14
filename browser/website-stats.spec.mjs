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
  await expect(packet.getByText("Resume template (Word)")).toBeHidden();
  await packet.getByText("More details (3 more charts)").click();
  await expect(packet.getByText("Resume template (Word)")).toBeVisible();
  await expect(panel.getByRole("region", { name: "Chapter website" }).locator(".website-stats-actions")).toHaveText("19 sign-up clicks ▲36%11 GroupMe join clicks No change");
  await expect(panel.getByRole("region", { name: "Chapter website" }).locator(".website-stats-tile").first()).toHaveText("People who visited412▲12%");

  // The daily chart reads out each day by keyboard, and its table view lists the same numbers.
  const chart = page.locator("#website-stats-website-daily");
  await chart.focus();
  await page.keyboard.press("End");
  const last = sample.sites[0].dailyVisitors.at(-1);
  await expect(chart.locator(".website-stats-tooltip")).toHaveText(`${last} visitorsSun, Dec 6 · last 28 days`);
  await page.keyboard.press("Home");
  await expect(chart.locator(".website-stats-tooltip")).toContainText("Mon, Oct 12 · 28 days before");
  await chart.hover({ position: { x: 10, y: 60 } });
  await expect(chart.locator(".website-stats-tooltip")).toBeVisible();
  await panel.getByRole("region", { name: "Chapter website" }).getByText("Show daily numbers").click();
  await expect(panel.getByRole("region", { name: "Chapter website" }).locator("table tbody tr")).toHaveCount(56);
  await expectAccessible(page);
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
