import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { checkAssetReferences } from "./lib/asset-references.mjs";

const root = resolve(import.meta.dirname, "..");
const errors = [];
const read = (path) => readFileSync(resolve(root, path), "utf8");

const stylelint = spawnSync(
  process.execPath,
  [
    resolve(root, "node_modules/stylelint/bin/stylelint.mjs"),
    "assets/css/**/*.css",
  ],
  {
    cwd: root,
    encoding: "utf8",
  },
);
if (stylelint.status !== 0) {
  errors.push(
    `CSS lint failed:\n${(stylelint.stdout || stylelint.stderr).trim()}`,
  );
}

for (const path of [
  "assets/js/config.js",
  "assets/js/app.js",
  "assets/js/social-health.js",
  "assets/js/website-stats.js",
  "assets/js/settings-readback.js",
  "assets/js/pwa.js",
  "assets/js/transition.js",
  "assets/js/transition-state.js",
  "assets/js/transition-backups.js",
  "assets/js/transition-steps.js",
  "assets/js/annual-link-draft.js",
  "assets/js/annual-setup-api.js",
  "assets/js/annual-readiness.js",
  "assets/js/annual-controls-bridge.js",
  "assets/js/annual-settings-input.js",
  "scripts/sync-calendar.mjs",
  "scripts/sync-social-automation.mjs",
  "scripts/lib/social-automation.mjs",
  "sw.js",
]) {
  const result = spawnSync(process.execPath, ["--check", resolve(root, path)], {
    encoding: "utf8",
  });
  if (result.status !== 0) errors.push(`${path}: ${result.stderr.trim()}`);
}

for (const path of [
  "integrations/apps-script/transition-simple/AnnualProvisioner.gs",
  "integrations/apps-script/transition-simple/TransitionBackups.gs",
  "integrations/apps-script/transition-simple/AnnualReadiness.gs",
  "integrations/apps-script/transition-simple/EventSync.gs",
  "integrations/apps-script/transition-simple/NightlyTidyUp.gs",
  "integrations/apps-script/transition-simple/SanityCheck.gs",
  "integrations/apps-script/transition-simple/TestCleanup.gs",
  "integrations/apps-script/transition-simple/ProvisionerWeb.gs",
  "integrations/apps-script/transition-simple/PracticeSelfTest.gs",
  "integrations/apps-script/transition-simple/PracticeRemoval.gs",
  "integrations/apps-script/Code.gs.example",
  "integrations/apps-script/AnalyticsSummary.gs.example",
  "integrations/apps-script/SettingsWriter.gs.example",
  "integrations/apps-script/FormDestinationValidator.gs.example",
  "integrations/apps-script/AnnualSetupEngine.gs.example",
  "integrations/apps-script/AnnualCopyEngine.gs.example",
  "integrations/apps-script/AnnualSetupRunner.gs.example",
  "integrations/apps-script/AnnualSettingsDraftEngine.gs.example",
  "integrations/apps-script/AnnualSettingsDraftRunner.gs.example",
  "integrations/apps-script/AnnualSettingsWebApp.gs.example",
  "integrations/apps-script/ManualAnnualVerificationEngine.gs.example",
  "integrations/apps-script/ManualAnnualVerificationRunner.gs.example",
]) {
  const result = spawnSync(process.execPath, ["--check", "-"], {
    input: read(path),
    encoding: "utf8",
  });
  if (result.status !== 0) errors.push(`${path}: ${result.stderr.trim()}`);
}

const provisionerPage = read("integrations/apps-script/transition-simple/ProvisionerPage.html");
const provisionerPageScript = provisionerPage.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!provisionerPageScript) errors.push("Simple annual provisioner page script is missing.");
else {
  const result = spawnSync(process.execPath, ["--check", "-"], { input: provisionerPageScript, encoding: "utf8" });
  if (result.status !== 0) errors.push(`Simple provisioner page: ${result.stderr.trim()}`);
}
const simpleManifest = JSON.parse(read("integrations/apps-script/transition-simple/appsscript.json.example"));
if (simpleManifest.webapp?.executeAs !== "USER_ACCESSING" || simpleManifest.webapp?.access !== "MYSELF") errors.push("Simple provisioner must use chapter-self access and the accessing user's authority.");

if (simpleManifest.executionApi?.access !== "MYSELF") errors.push("The connected annual setup API must remain chapter-self only.");

const annualPage = read("integrations/apps-script/AnnualSettingsPage.html.example");
const annualPageScript = annualPage.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!annualPageScript) errors.push("Annual settings Google page script is missing.");
else {
  const result = spawnSync(process.execPath, ["--check", "-"], { input: annualPageScript, encoding: "utf8" });
  if (result.status !== 0) errors.push(`Annual settings Google page: ${result.stderr.trim()}`);
}
const annualWebManifest = JSON.parse(read("integrations/apps-script/AnnualSettingsWebApp.appsscript.json.example"));
if (annualWebManifest.webapp?.executeAs !== "USER_ACCESSING" || annualWebManifest.webapp?.access !== "MYSELF") {
  errors.push("Annual save example must require chapter-self access and the accessing user's authority.");
}

const statsManifest = JSON.parse(read("integrations/apps-script/AnalyticsSummary.appsscript.json.example"));
if (statsManifest.webapp?.executeAs !== "USER_DEPLOYING" || statsManifest.webapp?.access !== "ANYONE_ANONYMOUS" ||
    JSON.stringify(statsManifest.oauthScopes) !== JSON.stringify(["https://www.googleapis.com/auth/analytics.readonly", "https://www.googleapis.com/auth/script.scriptapp"])) {
  errors.push("The website stats script must stay read-only and serve only its saved summary.");
}
try {
  const sample = JSON.parse(read("data/website-stats-sample.json"));
  if (sample.schemaVersion !== 1 || sample.sample !== true || !Array.isArray(sample.sites)) errors.push("The website stats sample is invalid.");
} catch {
  errors.push("The website stats sample is not valid JSON.");
}

const html = read("index.html");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
if (duplicateIds.length) errors.push(`Duplicate HTML ids: ${duplicateIds.join(", ")}`);

const anchors = [...html.matchAll(/\bhref="#([^"]+)"/g)].map((match) => match[1]);
const missingAnchors = [...new Set(anchors.filter((id) => !ids.includes(id)))];
if (missingAnchors.length) errors.push(`Missing hash targets: ${missingAnchors.join(", ")}`);

const localReferences = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1].split("?")[0])
  .filter((value) => value && !/^(?:https?:|#|mailto:|tel:)/.test(value));
for (const path of new Set(localReferences)) {
  if (!existsSync(resolve(root, path))) errors.push(`Missing local asset: ${path}`);
}

const assetReferences = checkAssetReferences(root);
errors.push(...assetReferences.errors);
for (const warning of assetReferences.warnings) console.warn(`Warning: ${warning}`);

const config = read("assets/js/config.js");
const app = read("assets/js/app.js");
const styles = read("assets/css/styles.css");
if (app.includes("requestSettingsWrite") || app.includes("publishSettings") || /\bwriteUrl\b/.test(config)) {
  errors.push("Unverified client settings writes must stay disabled.");
}
if (!html.includes('id="settings-verify"') || !app.includes("verifySharedSettings") ||
    !existsSync(resolve(root, "assets/js/settings-readback.js"))) {
  errors.push("The direct-edit settings readback flow is incomplete.");
}
if (!app.includes('"select E,G,H,I,J,K,L,M,N where B is not null"')) {
  errors.push("Leaderboard query must exclude the member-name column from its response.");
}
if (!existsSync(resolve(root, ".github/workflows/pages.yml"))) {
  errors.push("The hourly Pages deployment workflow is missing.");
}
if (!existsSync(resolve(root, "data/calendar.json"))) {
  errors.push("The generated calendar snapshot placeholder is missing.");
} else {
  try {
    const calendar = JSON.parse(read("data/calendar.json"));
    if (calendar.schemaVersion !== 1 || !calendar.calendars) {
      errors.push("The generated calendar snapshot placeholder is invalid.");
    }
  } catch {
    errors.push("The generated calendar snapshot placeholder is not valid JSON.");
  }
}
for (const path of [
  "assets/fonts/dm-serif-display-latin.woff2",
  "assets/fonts/inter-latin.woff2",
]) {
  if (!existsSync(resolve(root, path))) {
    errors.push(`Missing self-hosted font asset: ${path}`);
  }
}
if (html.includes("fonts.googleapis.com") || html.includes("fonts.gstatic.com")) {
  errors.push("The Hub must use its self-hosted fonts without Google Fonts requests.");
}
if (
  app.includes("api.allorigins.win") ||
  app.includes("corsproxy.io") ||
  app.includes("api.codetabs.com")
) {
  errors.push("Calendar loading must not depend on public CORS proxies.");
}

for (const id of [
  "mobile-section-tabs",
  "attendance-empty-guide",
  "healthy-systems",
  "resource-search",
  "frequent-resource-grid",
  "budget-used-context",
  "print-hub-button",
  "print-report-title",
  "print-report-meta",
]) {
  const selector = id === "mobile-section-tabs" ? 'class="mobile-section-tabs"' : `id="${id}"`;
  if (!html.includes(selector)) errors.push(`The visual dashboard control ${id} is missing.`);
}
if (!html.includes('<use href="#icon-settings"></use>') || html.includes("⚙")) {
  errors.push("Settings controls must use the shared SVG gear icon.");
}
if (!app.includes("renderFrequentResources") || !app.includes("renderAttendanceEmptyState")) {
  errors.push("The resource launcher or attendance empty-state flow is incomplete.");
}
if (
  !app.includes("prepareHubPrint") ||
  !styles.includes('data-print-mode="full"')
) {
  errors.push("The complete-hub print flow is incomplete.");
}
if (
  !styles.includes("main > .resources-section") ||
  !styles.includes("main a")
) {
  errors.push("The print report must exclude resource links and action links.");
}
if (
  !styles.includes(".goal-panel .panel-heading") ||
  !styles.includes("overflow-wrap: anywhere")
) {
  errors.push("The print engagement-goal card must contain long status and note text.");
}
if (
  !styles.includes(".upcoming-item .date-tile") ||
  !styles.includes("grid-template-columns: 32px minmax(0, 1fr) auto")
) {
  errors.push("The print upcoming-events list must stay compact enough for a two-page report.");
}
if (
  !styles.includes(".hero-panel + .dashboard-band") ||
  !styles.includes("margin-top: 24px") ||
  !styles.includes('body[data-theme="dark"] .healthy-systems summary strong') ||
  !styles.includes("color: #ffffff") ||
  !styles.includes('body[data-theme="dark"] .metric-empty-guide h3')
) {
  errors.push("Dashboard section spacing and dark-mode system-health contrast must remain legible.");
}
if (
  styles.includes(".attendance-data-empty .trend-panel") ||
  styles.includes(".attendance-data-empty .performance-panel")
) {
  errors.push("Attendance metric panels must remain visible when a period has no check-ins.");
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exit(1);
}

console.log("ASME Hub checks passed.");
