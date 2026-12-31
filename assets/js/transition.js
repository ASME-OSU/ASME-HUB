import { TRANSITION_OFFICER_COPY, TRANSITION_OFFICER_QUESTIONS, TRANSITION_HOW_TO_CHECK, TRANSITION_CHECKS, TRANSITION_CHECK_OWNERS, TRANSITION_ACCOUNTS, TRANSITION_SWITCH_STEPS, TRANSITION_SWITCH_UNDO, TRANSITION_STEPS, TRANSITION_TEST_CASES, TRANSITION_TEST_IDENTITIES } from "./transition-steps.js?v=20261230handoff";
import { RESERVED_TRANSITION_START_YEAR, MAX_TRANSITION_PROGRESS_BYTES, checkApplies, createTransitionRun, progressSummary, launchEligibility, parseProgress, TRANSITION_LEGACY_STORAGE_PREFIX, emptyProgress, exportProgress, importProgress, migrateProgress, reconcileProgress, storageKey, transitionYear, transitionYearChoices, TRANSITION_STORAGE_PREFIX, TRANSITION_PREVIOUS_GUIDE_VERSIONS, validTransitionYear, TRANSITION_CHECK_STATUSES, TRANSITION_STATUSES } from "./transition-state.js?v=20261224share";
import { ANNUAL_HANDOFF_TYPE, PRIVATE_RECORD_FIELDS, ANNUAL_LINK_FIELDS, MOCK_ANNUAL_FIELDS, annualLinkStorageKey, importAnnualLinkDraft, validateAnnualLinkDraft, reopenAnnualChecks, reviewAnnualLinkImport } from "./annual-link-draft.js?v=20261224share";

import { AnnualWorkspaceMismatch, validateAnnualWorkspaceFiles, validateAnnualReadiness, validAnnualRunKey, annualEventControlsUrl } from "./annual-readiness.js?v=20261230handoff";

import { runEmbeddedAnnualAction, openPracticeSelfTest, validatePracticeRemoval } from "./annual-controls-bridge.js?v=20261230handoff";

import { createAnnualSetupClient } from "./annual-setup-api.js?v=20261224share";

import { validateBackupContext, validateBackupSummary, readBackupReceipt, withBackupReceipt } from "./transition-backups.js?v=20261201p2a";

const section = document.getElementById("transition");
if (section) {
  const $ = (id) => document.getElementById(id);
  const dialog = $("transition-dialog");
  const list = $("transition-steps");
  const yearInput = $("transition-year");
  const yearSetup = $("transition-year-setup");
  const setupOptions = $("transition-checklist-options");
  const moreOptions = $("transition-more-options");
  const setupHome = $("transition-setup-home");
  // Step 1 owns setup; the header links back to it from later steps.
  const yearOptions = $("transition-year-options");
  const selectedYearKey = "asmeHubTransitionSelectedYearV2";
  let selectedYear = "";
  try {
    const savedYear = localStorage.getItem(selectedYearKey);
    if (validTransitionYear(savedYear)) selectedYear = savedYear;
    else if (savedYear === null) {
      // Older releases did not remember the viewed year. Restore the latest
      // validated saved checklist rather than showing a different year at zero.
      let latest = -Infinity;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(TRANSITION_STORAGE_PREFIX)) continue;
        const suffix = key.slice(TRANSITION_STORAGE_PREFIX.length), parts = suffix.split(":");
        if (parts.length !== 2 || !validTransitionYear(parts[0])) continue;
        try {
          const original = JSON.parse(localStorage.getItem(key));
          if (original.run?.id !== parts[1]) continue;
          const saved = migrateProgress(original, parts[0], TRANSITION_STEPS, TRANSITION_CHECKS);
          const stamp = Date.parse(saved.savedAt);
          if (stamp > latest) { latest = stamp; selectedYear = saved.year; }
        } catch { /* Preserve malformed records; they cannot select a year. */ }
      }
    }
  } catch { /* Use the next year when storage is unavailable. */ }
  let selectedRunId = "";
  const statusLine = $("transition-status");
  const byId = new Map(TRANSITION_STEPS.map((step) => [step.id, step]));
  const statusLabels = { not_started: "Not started", in_progress: "In progress", blocked: "Blocked", failed: "Failed", skipped: "Skipped — reason recorded", complete: "Complete — officer marked" };
  const checkLabels = { not_checked: "Not yet", checking: "Checking now", passed: "Yes — checked", failed: "Needs fixing", unable: "Need help", needs_recheck: "Check again", skipped: "Does not apply — add a reason" };
  const roleLabels = { president: "President", vice_president: "Vice President", treasurer: "Treasurer", secretary: "Secretary / points", social_chair: "Social Chair", webmaster: "Webmaster", ecouncil: "E-Council Representative", advisor: "Advisor" };
  let pendingSkipId = null;
  // False until someone picks Practice or Real handoff, or saved progress shows it.
  let purposeChosen = false;
  const evidenceDrafts = new Map();
  const evidenceKey = id => JSON.stringify([selectedYear, selectedRunId, id]);
  let previousGuideRaw = null;
  let unreadableProgress = false;
  let observedProgressRaw = null;
  let observedLegacyRaw = null;
  const migrationNotice = "The guide changed since this checklist was last used. Look over your earlier answers, and redo any marked Check again. Your original answers and notes are kept.";
  function populateTransitionYears(preferred = selectedYear) {
    const saved = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const prefix = [TRANSITION_STORAGE_PREFIX, TRANSITION_LEGACY_STORAGE_PREFIX].find(candidate => key?.startsWith(candidate));
        if (prefix) {
          const year = key.slice(prefix.length).split(":")[0];
          if (validTransitionYear(year)) saved.push(year);
        }
      }
    } catch { /* The guide remains usable when browser storage is unavailable. */ }
    const config = window.ASME_HUB_CONFIG || {};
    const current = config.currentAcademicYear || "2026-2027";
    const configured = [...Object.keys(config.dataSources || {}), ...(config.registeredTransitionYears || [])];
    const choices = transitionYearChoices(configured, [...saved, preferred], current);
    const nextStart = Math.min(Number(current.slice(0, 4)) + 1, 2199);
    const selected = validTransitionYear(preferred) ? preferred : transitionYear(nextStart === RESERVED_TRANSITION_START_YEAR ? nextStart + 1 : nextStart);
    yearOptions.replaceChildren(...choices.map((year) => new Option(year.replace("-", "–"), year.slice(0, 4))));
    selectedYear = selected;
    try { localStorage.setItem(selectedYearKey, selected); } catch { /* The current view remains usable. */ }
    yearInput.value = selected.slice(0, 4);
  }
  populateTransitionYears();
  let progress = emptyProgress(selectedYear);
  const runSelectionKey = year => `asmeHubTransitionSelectedRunV2:${year}`;
  const annualRunKey = () => `${annualLinkStorageKey(selectedYear)}:${selectedRunId}`;
  let annualSetupClient = null;
  let annualSetupPending = false;
  let annualSetupStage = null;
  const annualSetupSessions = new Map();
  let currentIndex = 0;
  let opener = null;
  let activeSetupRunId = "";
  const workLinkRefreshers = [];
  let guideResourceSnapshot = window.ASME_TRANSITION_RESOURCE_SNAPSHOT || null;
  let guideResources = window.ASME_TRANSITION_RESOURCES || [];
  const guideResourceIds = { T01: ["officer-handoff", "handoff-checklist"], T04: ["newsletter-builder", "events-calendar", "calendar-editor", "website-editor"] };
  const recordInputs = new Map();
  const recordLabels = new Map();
  const runModeLabel = mode => mode === "production" ? "Real handoff" : mode === "rehearsal" ? "Practice" : "Needs review";
  function privateRecordApplies(key) {
    return progress.run.mode !== "rehearsal" || !["communicationsUrl", "approvalUrl"].includes(key);
  }
  function privateRecordTitle(key, title) {
    if (key === "checklistUrl") return "Officer checklist document";
    if (progress.run.mode === "production" && key === "cleanupUrl") return "Prior-year records and data review link";
    if (progress.run.mode === "rehearsal") {
      if (key === "acceptanceUrl") return "Practice results record link";
      if (key === "rollbackUrl") return "Recovery notes document link";
    }
    return title;
  }
  function privateRecordDescription(key) {
    if (progress.run.mode === "production" && key === "cleanupUrl") return "Ask the President for the record of prior-year archive, inherited test-data decisions and approved access changes.";
    if (progress.run.mode === "rehearsal" && key === "acceptanceUrl") return "Record your practice result, date and limits. A separate reviewer is not required.";
    if (progress.run.mode === "rehearsal" && key === "rollbackUrl") return "Record your practice recovery notes. Example: which test files were removed, which backups were restored, and what still needs attention.";
    return PRIVATE_RECORD_FIELDS.find(([id]) => id === key)?.[3] || "Keep this private record with the chapter’s handoff files.";
  }
  const annualInputs = new Map();
  const annualLabels = new Map();
  const mockInputs = new Map();
  const mockLabels = new Map();
  const stepLinks = { T02: ["annualFolder", "pointsMaster", "attendanceFormEditor", "attendanceFormRespondent", "pointsExport", "budgetTracker", "budgetExport"] };
  const setupGuide = ["maintainers/annual-points-setup.md", "Open response wiring and event setup instructions"];
  const budgetPracticeGuide = ["student-walkthrough.md#practice-budget-check", "Practice budget check — inputs and comparison"];
  const financeGuide = ["maintainers/finance-settings-launch.md", "Open finance, settings and launch examples"];
  const communicationsGuide = ["maintainers/communications-rollover.md", "Open calendar, newsletter and public-page instructions"];
  const studentGuide = (anchor) => [`student-walkthrough.md#${anchor}`, "Student walkthrough — current steps and examples"];
  const stepGuides = { T01: [studentGuide("1-choose-your-year"), ["president-quick-start.md", "President’s quick start — the five steps on one page"]], T02: [studentGuide("2-prepare-this-years-files"), setupGuide, financeGuide], T03: [studentGuide("3-check-attendance-and-finances"), setupGuide, financeGuide], T04: [communicationsGuide], T05: [financeGuide] };
  function resourceRow(url, title, description, kind = "document") {
    const row = node("div", `transition-resource transition-resource-${kind}`);
    const tile = node("span", "transition-resource-icon");
    tile.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#icon-${kind === "sheet" ? "chart" : kind === "guide" ? "check-square" : "link"}`);
    svg.append(use);
    tile.append(svg);
    const copy = node("div", "transition-resource-copy");
    copy.append(node("strong", "", title), node("small", "", description));
    const link = node("a", "secondary-button", kind === "guide" ? "View guide ↗" : "Open link ↗");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", title);
    row.append(tile, copy, link);
    return row;
  }
  function appendGuideLinks(card, step, rows = false) {
    for (const [filename, title] of stepGuides[step.id] || []) {
      const url = `https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/${filename}`;
      if (rows) card.append(resourceRow(url, title.replace(/^Open (?:the )?/, "").replace(/^./, (letter) => letter.toUpperCase()), "Read the detailed procedure and worked examples.", "guide"));
      else {
        const link = node("a", "secondary-button", title);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        card.append(link);
      }
    }
  }
  let unreadableAnnualLinks = false;
  let observedAnnualRaw = null;
  let observedLegacyAnnualRaw = null;
  let corruptAnnualRaw = null;
  let savedAnnualLinks = {};
  const workspaceLinkFields = ["pointsMaster", "attendanceFormEditor", "pointsExport", "budgetTracker", "budgetExport", "controlCenterUrl"];
  const annualDrafts = new Map();
  let observedAnnualFields = "";
  const annualTools = node("details", "transition-tools");
  const annualSummary = node("summary", "", "Saved links");
  annualTools.append(annualSummary);
  annualTools.append(node("p", "", "Review this checklist's copied-tool and record links here. Paste full HTTPS document or folder links supplied by the President, not names or email addresses."));
  annualTools.append(node("p", "", "Step 2 saves all seven links from connected Annual Setup automatically. Its manual fallback also lets you paste setup results. You can enter links here or import a saved backup. The setup summary explains the files and their settings. Saving links does not complete your checks."));
  annualTools.append(node("p", "", "Use a private officer browser profile: anyone using it can see saved links. Progress exports and printing exclude these links; download the private links backup separately. Only approved public values belong in the current Hub Control Center."));
  const annualForm = node("form", "settings-grid");
  annualForm.id = "transition-annual-links-form";
  for (const [key, title, description] of ANNUAL_LINK_FIELDS) {
    const label = node("label", "transition-check-control", title);
    const input = node("input");
    input.type = "text";
    input.inputMode = "url";
    input.autocomplete = "off";
    input.placeholder = "Paste the copied Google link";
    input.setAttribute("form", annualForm.id);
    input.setAttribute("aria-label", title);
    label.append(input, node("small", "", description));
    annualInputs.set(key, input);
    annualLabels.set(key, label);
    annualForm.append(label);
  }
  for (const [key, title, description] of MOCK_ANNUAL_FIELDS) {
    const label = node("label", "transition-check-control", title);
    const input = node("input");
    input.type = "text"; input.inputMode = "url"; input.autocomplete = "off";
    input.setAttribute("form", annualForm.id); input.setAttribute("aria-label", title);
    label.append(input, node("small", "", description));
    mockInputs.set(key, input); mockLabels.set(key, label); annualForm.append(label);
  }
  for (const [key, title] of PRIVATE_RECORD_FIELDS) {
    const label = node("label", "transition-check-control");
    const heading = node("span", "", privateRecordTitle(key, title));
    const input = node("input"); input.type = "url"; input.autocomplete = "off";
    input.placeholder = "Paste the private document or folder HTTPS link";
    input.setAttribute("form", annualForm.id); input.setAttribute("aria-label", privateRecordTitle(key, title));
    const help = node("small", "", privateRecordDescription(key));
    label.append(heading, input, help);
    recordInputs.set(key, input); recordLabels.set(key, { label, heading, help }); annualForm.append(label);
  }
  const annualActions = node("div", "transition-toolbar");
  const annualSave = node("button", "secondary-button", "Save private link list on this device");
  annualSave.type = "submit";
  annualSave.setAttribute("form", annualForm.id);
  const annualImportLabel = node("label", "secondary-button file-button", "Import private links backup");
  const annualImport = node("input");
  annualImport.type = "file";
  annualImport.accept = "application/json,.json";
  annualImportLabel.append(annualImport);
  const annualSettings = node("button", "secondary-button", "Compare saved links with setup summary");
  annualSettings.type = "button";
  const annualClear = node("button", "secondary-button", "Clear saved links for this run");
  annualClear.type = "button";
  const annualExport = node("button", "secondary-button", "Download private links backup");
  annualExport.type = "button";
  annualExport.addEventListener("click", () => {
    try {
      assertAnnualDraftUnchanged();
      if (setupFieldsSnapshot() !== observedAnnualFields) throw new Error("Save or discard your link edits before downloading a private links backup.");
      if (unreadableAnnualLinks || !observedAnnualRaw) throw new Error("Save and review this run’s link list first.");
      const draft = importAnnualLinkDraft(observedAnnualRaw, selectedYear, window.ASME_HUB_CONFIG);
      const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
      const link = node("a"); link.href = url; link.download = `asme-private-links-${selectedYear}-${selectedRunId}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      annualSay(progress.run.mode === "production" ? "Private links backup download requested. Keep the file with the Hub progress and newsletter backups. Restore the files in a separate profile and compare them with the originals." : "Private links backup download requested. Open the JSON text backup and compare year and all seven links with Saved links; restore it into an isolated rehearsal to verify recovery. This click is not recovery evidence.");
    } catch (error) { annualSay(error.message, true); }
  });
  annualActions.append(annualSave, annualImportLabel, annualExport, annualSettings, annualClear);
  const annualMessage = node("p", "transition-status");
  let stepAnnualMessage = null;
  annualMessage.setAttribute("role", "status");
  annualMessage.setAttribute("aria-live", "polite");
  const annualDraftHint = node("p", "transition-draft-hint");
  annualDraftHint.setAttribute("role", "status");
  const annualDiscard = node("button", "text-button", "Discard link edits"); annualDiscard.type = "button"; annualDiscard.hidden = true;
  annualDiscard.addEventListener("click", () => { annualDrafts.delete(annualRunKey()); readAnnualLinks(); render(); });
  for (const input of [...annualInputs.values(), ...mockInputs.values(), ...recordInputs.values()]) input.addEventListener("input", rememberAnnualDraft);
  annualTools.append(annualForm, annualActions, annualDraftHint, annualDiscard, annualMessage);
  $("transition-progress-tools").before(annualTools);
  const currentTools = node("details", "transition-tools");
  const currentSummary = node("summary", "", "Current Hub reference");
  const currentSettings = node("button", "secondary-button", "View current Hub settings");
  currentSettings.type = "button";
  currentSettings.addEventListener("click", () => document.dispatchEvent(new CustomEvent("transition:current-settings")));
  currentTools.append(currentSummary, node("p", "", "This reference opens the chapter's current shared settings. For this checklist's copied tools, use Saved links above."), currentSettings, $("transition-control-center"));
  $("transition-saved-tools").append(currentTools);
  function annualSay(message, error = false) {
    annualMessage.textContent = message;
    annualMessage.classList.toggle("is-error", error);
    if (stepAnnualMessage) {
      stepAnnualMessage.textContent = message;
      stepAnnualMessage.classList.toggle("is-error", error);
    }
  }
  function annualDraft() {
    return validateAnnualLinkDraft({ schema: 1, type: ANNUAL_HANDOFF_TYPE, year: selectedYear,
      links: Object.fromEntries([...annualInputs].map(([key, input]) => [key, input.value])),
      records: Object.fromEntries([...recordInputs].map(([key, input]) => [key, input.value])),
      mock: Object.fromEntries([...mockInputs].map(([key, input]) => [key, input.value])) }, selectedYear, window.ASME_HUB_CONFIG);
  }
  const draftReferences = draft => ({ ...draft.links, ...draft.mock, ...draft.records });
  function fillAnnualLinks(draft) {
    for (const [key, input] of recordInputs) input.value = draft?.records?.[key] || "";
    for (const [key, input] of annualInputs) input.value = draft?.links[key] || "";
    for (const [key, input] of mockInputs) input.value = draft?.mock?.[key] || "";
  }
  function updateAnnualDraftHint() {
    const dirty = annualDrafts.has(annualRunKey());
    annualDraftHint.textContent = dirty ? "Unsaved link edits stay in this tab when you switch checklists. Save the link list to keep them after closing or reloading." : "";
    annualDiscard.hidden = !dirty;
  }
  function rememberAnnualDraft() {
    const fields = setupFieldsSnapshot(), key = annualRunKey();
    if (fields === observedAnnualFields) annualDrafts.delete(key);
    else {
      const previous = annualDrafts.get(key);
      annualDrafts.set(key, { fields, raw: previous ? previous.raw : observedAnnualRaw, legacyRaw: previous ? previous.legacyRaw : observedLegacyAnnualRaw, readable: !unreadableAnnualLinks });
    }
    updateAnnualDraftHint();
  }
  function readAnnualLinks() {
    fillAnnualLinks(null);
    unreadableAnnualLinks = false;
    savedAnnualLinks = {};
    observedAnnualRaw = null;
    observedLegacyAnnualRaw = null;
    corruptAnnualRaw = null;
    try {
      observedAnnualRaw = localStorage.getItem(annualRunKey());
      observedLegacyAnnualRaw = selectedRunId === "legacy" && observedAnnualRaw === null ? localStorage.getItem(annualLinkStorageKey(selectedYear)) : null;
      const text = observedAnnualRaw ?? observedLegacyAnnualRaw;
      if (text !== null) fillAnnualLinks(importAnnualLinkDraft(text, selectedYear, window.ASME_HUB_CONFIG));
      savedAnnualLinks = draftReferences(annualDraft());
      annualSay(text !== null ? "Annual link draft loaded from this device. Confirm the actual files and checks before use." : "No saved annual links for this year.");
    } catch (error) { unreadableAnnualLinks = true; corruptAnnualRaw = observedAnnualRaw ?? observedLegacyAnnualRaw; annualSay(`Saved links could not be read: ${error.message} Existing saved data is preserved. Import a valid handoff or explicitly remove saved links before saving.`, true); }
    observedAnnualFields = setupFieldsSnapshot();
    const pending = annualDrafts.get(annualRunKey());
    if (pending) {
      const values = new Map(JSON.parse(pending.fields));
      for (const [key, input] of [...annualInputs, ...mockInputs, ...recordInputs]) input.value = values.get(key) || "";
      if (pending.readable) unreadableAnnualLinks = false;
      annualSay("Restored unsaved link edits for this checklist. Save them or choose Discard link edits to reload its saved list.");
    }
    updateAnnualDraftHint();
  }
  function assertAnnualDraftUnchanged() {
    const pending = annualDrafts.get(annualRunKey());
    if (pending && (pending.raw !== observedAnnualRaw || pending.legacyRaw !== observedLegacyAnnualRaw)) throw new Error("Saved links changed while these edits were pending. Copy your edits, then Discard link edits to load the newer saved list.");
    if (localStorage.getItem(annualRunKey()) !== observedAnnualRaw || (observedLegacyAnnualRaw !== null && localStorage.getItem(annualLinkStorageKey(selectedYear)) !== observedLegacyAnnualRaw)) throw new Error("Annual links changed in another tab. Reload saved run and review the newer draft before changing it.");
  }
  function annualReviewBaseline() {
    // Corrupt saved data may have contained any reference. Treat recovery as a
    // replacement of every reference so old confirmations cannot survive it.
    return corruptAnnualRaw !== null
      ? Object.fromEntries([...ANNUAL_LINK_FIELDS, ...MOCK_ANNUAL_FIELDS, ...PRIVATE_RECORD_FIELDS].map(([key]) => [key, true]))
      : savedAnnualLinks;
  }
  function saveAnnualLinks() {
    assertAnnualDraftUnchanged();
    if (unreadableAnnualLinks) throw new Error("Existing saved links are unreadable. Import a valid handoff or remove saved links before saving.");
    const draft = annualDraft();
    const references = draftReferences(draft);
    const previousReferences = annualReviewBaseline();
    const changedKeys = [...ANNUAL_LINK_FIELDS, ...MOCK_ANNUAL_FIELDS, ...PRIVATE_RECORD_FIELDS].map(([key]) => key).filter((key) => (references[key] || "") !== (previousReferences[key] || ""));
    const candidate = reconcileProgress(reopenAnnualChecks(progress, changedKeys, previousReferences), TRANSITION_STEPS, TRANSITION_CHECKS, progress);
    const reopened = Object.entries(progress.steps).some(([id, state]) => state === "complete" && candidate.steps[id] === "in_progress") ||
      Object.entries(progress.checks).some(([id, state]) => state === "passed" && candidate.checks[id] === "needs_recheck");
    if (changedKeys.length && !save(candidate)) throw new Error("Could not save the required manual recheck status. Annual links were not saved.");
    if (corruptAnnualRaw !== null) localStorage.setItem(`${annualRunKey()}:corrupt-backup-${Date.now()}`, corruptAnnualRaw);
    const savedRaw = JSON.stringify(draft);
    localStorage.setItem(annualRunKey(), savedRaw);
    if (changedKeys.some(key => workspaceLinkFields.includes(key))) setAnnualWorkspaceIssue(annualWorkspaceScope(), "");
    observedAnnualRaw = savedRaw;
    observedLegacyAnnualRaw = null;
    corruptAnnualRaw = null;
    savedAnnualLinks = references;
    fillAnnualLinks(draft);
    observedAnnualFields = setupFieldsSnapshot();
    annualDrafts.delete(annualRunKey());
    updateAnnualDraftHint();
    annualSay(`${Object.values(references).some(Boolean) ? "Link format checked and draft saved on this device." : "Empty link list saved on this device. No links, access or readiness were verified."}${reopened ? " Affected completed steps and checks need review." : ""} Check Google access and connections in Google Drive and Forms.`);
    return draft;
  }
  annualForm.addEventListener("submit", (event) => {
    event.preventDefault();
    try { saveAnnualLinks(); render(); } catch (error) { annualSay(`Links were not saved: ${error.message}`, true); }
  });
  annualImport.addEventListener("change", async () => {
    const file = annualImport.files?.[0];
    annualImport.value = "";
    if (!file) return;
    const importedYear = selectedYear;
    const importedRunId = selectedRunId;
    const importedFields = setupFieldsSnapshot();
    const importedRaw = observedAnnualRaw;
    const importedLegacyRaw = observedLegacyAnnualRaw;
    try {
      if (file.size > 100_000) throw new Error("Annual link files must be under 100 KB.");
      const draft = reviewAnnualLinkImport(importAnnualLinkDraft(await file.text(), importedYear, window.ASME_HUB_CONFIG));
      if (selectedYear !== importedYear || selectedRunId !== importedRunId) throw new Error("The selected year or run changed while reading this file. Import again for the intended run.");
      if (importedFields !== setupFieldsSnapshot() || importedRaw !== observedAnnualRaw || importedLegacyRaw !== observedLegacyAnnualRaw) throw new Error("The links changed while reading this file. Review your current edits and import again if needed.");
      assertAnnualDraftUnchanged();
      fillAnnualLinks(draft);
      unreadableAnnualLinks = false;
      rememberAnnualDraft();
      annualSay("Imported draft replaces the displayed tool and record fields, including the private handoff folder. Review every replacement before saving; the JSON file is the importable link files, and the handoff folder is the folder containing your private records. Choose Save private link list on this device to retain it on this device. Creation results do not certify ownership, privacy or readiness; Form respondent links must come from the actual Form.");
    } catch (error) { annualSay(`Import failed: ${error.message} Existing fields and saved links were not changed.`, true); }
  });
  function prepareAnnualSettings() {
    try {
      const preview = annualDraft();
      if (Object.keys(preview.links).length !== ANNUAL_LINK_FIELDS.length) throw new Error("Enter all seven supplied annual links from this checklist’s setup summary first.");
      if (progress.run.mode === "rehearsal" && !preview.mock?.controlCenterUrl) throw new Error("Enter the private copied Control Center from this Practice summary first.");
      if (progress.run.mode !== "rehearsal" && preview.mock) throw new Error("Private mock references belong to Practice. Real handoff cannot use the mock context.");
      saveAnnualLinks();
      annualSay("Links saved on this device. Compare the actual inactive/noncurrent year row in the supplied Control Center with the setup summary: copied links, goal, calendar and dates. Reopen the Google sheet and compare its values before recording the settings review. This review only saves links in this browser.");
      render();
    } catch (error) { annualSay(`Cannot review saved links: ${error.message}`, true); }
  }
  annualSettings.addEventListener("click", prepareAnnualSettings);
  function clearAnnualLinks() {
    if (corruptAnnualRaw !== null) localStorage.setItem(`${annualRunKey()}:corrupt-backup-${Date.now()}`, corruptAnnualRaw);
    if (selectedRunId === "legacy") {
      const clearedRaw = JSON.stringify({ schema: 1, type: ANNUAL_HANDOFF_TYPE, year: selectedYear, links: {} });
      localStorage.setItem(annualRunKey(), clearedRaw);
      observedAnnualRaw = clearedRaw;
    } else { localStorage.removeItem(annualRunKey()); observedAnnualRaw = null; }
    setAnnualWorkspaceIssue(annualWorkspaceScope(), "");
    observedLegacyAnnualRaw = null;
    corruptAnnualRaw = null;
    fillAnnualLinks(null);
    savedAnnualLinks = {};
    unreadableAnnualLinks = false;
    observedAnnualFields = setupFieldsSnapshot();
    annualDrafts.delete(annualRunKey());
    updateAnnualDraftHint();
  }
  annualClear.addEventListener("click", () => {
    try {
      assertAnnualDraftUnchanged();
      const previousReferences = annualReviewBaseline();
      const removedKeys = Object.keys(previousReferences).filter((key) => previousReferences[key]);
      if (removedKeys.length && !save(reconcileProgress(reopenAnnualChecks(progress, removedKeys, previousReferences), TRANSITION_STEPS, TRANSITION_CHECKS, progress))) throw new Error("Could not save required recheck status.");
      clearAnnualLinks();
      render();
      annualSay("Annual links cleared for this run. Any legacy original draft was preserved. Google files and settings were not changed.");
    } catch (error) { annualSay(`Could not remove local links: ${error.message}. Check browser storage, then retry or reload the saved checklist.`, true); }
  });

  const disclosureState = new Map();
  function disclosure(label, className, key, defaultOpen = false) {
    const item = node("details", className);
    const context = `${selectedYear}:${selectedRunId}:${TRANSITION_STEPS[currentIndex].id}:${key}`;
    item.open = disclosureState.has(context) ? disclosureState.get(context) : defaultOpen;
    item.append(node("summary", "", label));
    item.addEventListener("toggle", () => disclosureState.set(context, item.open));
    return item;
  }
  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }
  const backupPanel = $("transition-backups");
  const backupToggle = $("transition-backups-toggle");
  const backupJobs = new Map();
  const backupScopes = new Map();
  const backupError = "Backup failed — your answers are still saved on this laptop";
  const backupRetrying = "Google is busy — the backup will try again shortly. Your answers are saved on this laptop.";
  // Automatic retries after a failed backup (e.g. Google busy with a connection check).
  // Tests may shorten these through window.ASME_BACKUP_RETRY_DELAYS.
  const backupRetryDelays = () => Array.isArray(window.ASME_BACKUP_RETRY_DELAYS) ? window.ASME_BACKUP_RETRY_DELAYS : [15000, 45000, 120000];
  let backupSignInPending = false;

  function googleClient() {
    const api = window.ASME_HUB_CONFIG?.annualProvisioner?.api;
    if (!annualSetupClient && api) annualSetupClient = createAnnualSetupClient(api);
    return annualSetupClient;
  }
  function backupScope(year = selectedYear, mode = progress.run.mode) {
    const key = `${year}:${mode}`;
    if (!backupScopes.has(key)) backupScopes.set(key, {year, mode, attempts: [], changes: 0, loading: false, loaded: false, choice: null, deletion: null, resetId: null, busy: false, message: ""});
    return backupScopes.get(key);
  }
  function backupJob(value = progress) {
    const {year, run: {id, mode}} = value;
    const key = storageKey(year, id);
    if (!backupJobs.has(key)) backupJobs.set(key, {key, year, mode, id});
    return backupJobs.get(key);
  }
  function parseBackupProgress(raw, year, mode, attemptId) {
    if (typeof raw !== "string" || raw.length > MAX_TRANSITION_PROGRESS_BYTES || new TextEncoder().encode(raw).length > MAX_TRANSITION_PROGRESS_BYTES) throw new Error("Checklist backups must be at most 1 MB.");
    const candidate = migrateProgress(JSON.parse(raw), year, TRANSITION_STEPS, TRANSITION_CHECKS);
    if (candidate.run.mode !== mode || candidate.run.id !== attemptId) throw new Error("Google returned a backup for a different checklist.");
    if (candidate.savedAt !== null) candidate.savedAt = new Date(candidate.savedAt).toISOString();
    return candidate;
  }
  async function readGoogleBackup(year, mode, attemptId) {
    const result = validateBackupContext(await googleClient().call("getTransitionBackup", [year, mode, attemptId]), year, mode);
    if (result.attempt === null && result.progressJson === null) return null;
    const attempt = validateBackupSummary(result.attempt, attemptId);
    const copy = parseBackupProgress(result.progressJson, year, mode, attemptId);
    if (copy.run.name !== attempt.name || copy.savedAt !== attempt.savedAt) throw new Error("Google returned a backup with different checklist details.");
    return {attempt, copy};
  }
  function updateBackupList(scope, summary, id = summary?.attemptId) {
    scope.changes++;
    scope.attempts = scope.attempts.filter(attempt => attempt.attemptId !== id);
    if (summary) scope.attempts.push(summary);
    scope.attempts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.attemptId.localeCompare(b.attemptId));
  }
  function openBackups() {
    backupPanel.hidden = false;
    backupToggle.setAttribute("aria-expanded", "true");
    dialog.querySelector(".transition-dialog-body").scrollTop = 0;
  }
  function recordBackupReceipt(job, raw, summary, synced) {
    if (localStorage.getItem(job.key) !== raw) return false;
    const updated = withBackupReceipt(JSON.parse(raw), summary, synced);
    localStorage.setItem(job.key, updated);
    if (job.raw === raw) job.raw = updated;
    if (job.year === selectedYear && job.id === selectedRunId && observedProgressRaw === raw) observedProgressRaw = updated;
    return true;
  }
  async function resolveBackupConflict(job, raw, local, remote) {
    const scope = backupScope(job.year, job.mode);
    let google = null;
    if (remote) google = await readGoogleBackup(job.year, job.mode, job.id);
    if (localStorage.getItem(job.key) !== raw) return;
    updateBackupList(scope, google?.attempt, job.id);
    if (google && JSON.stringify(google.copy) === JSON.stringify(local)) {
      // The last save may have reached Google before the laptop lost its reply.
      recordBackupReceipt(job, raw, google.attempt, true);
      job.choice = null;
      return;
    }
    job.choice = {job, raw, google};
    if (scope === backupScope() && job.id === selectedRunId) openBackups();
  }
  async function flushBackup(job, expected) {
    if (job.running || (job.choice && expected === undefined)) return;
    const raw = job.raw;
    if (!raw || localStorage.getItem(job.key) !== raw) return;
    if (!annualSetupClient?.signedIn?.()) { job.failed = true; renderBackups(); return; }
    job.running = true;
    job.failed = false;
    job.choice = null;
    renderBackups();
    try {
      const local = parseBackupProgress(raw, job.year, job.mode, job.id);
      const receipt = readBackupReceipt(raw);
      const revision = expected === undefined ? receipt?.revision ?? null : expected;
      const result = validateBackupContext(await googleClient().call("saveTransitionBackup", [job.year, job.mode, job.id, JSON.stringify(local), revision]), job.year, job.mode);
      if (result.status === "conflict") {
        const remote = result.attempt === null ? null : validateBackupSummary(result.attempt, job.id);
        // Compare against the latest answers from this tab if editing continued
        // during the request. A different tab's save will fail the local guard.
        const latest = job.raw;
        await resolveBackupConflict(job, latest, parseBackupProgress(latest, job.year, job.mode, job.id), remote);
      } else {
        if (result.status !== "saved") throw new Error("Google did not confirm the save.");
        const summary = validateBackupSummary(result.attempt, job.id);
        if (summary.name !== local.run.name || summary.savedAt !== local.savedAt) throw new Error("Google confirmed a different copy.");
        updateBackupList(backupScope(job.year, job.mode), summary);
        recordBackupReceipt(job, job.raw, summary, job.raw === raw);
        job.retries = 0;
      }
    } catch {
      job.failed = true;
    } finally {
      job.running = false;
      const newer = job.raw !== raw && !readBackupReceipt(job.raw)?.synced;
      if (newer && !job.choice && !job.failed && !job.timer) scheduleBackup(job);
      if (job.failed) scheduleBackupRetry(job);
      renderBackups();
    }
  }
  function scheduleBackupRetry(job) {
    const delays = backupRetryDelays();
    job.retries = job.retries || 0;
    if (job.retryTimer || job.retries >= delays.length || !annualSetupClient?.signedIn?.()) return;
    const delay = delays[job.retries++];
    job.retryTimer = setTimeout(() => {
      job.retryTimer = null;
      if (!job.failed || job.running) return;
      flushBackup(job);
    }, delay);
  }
  function scheduleBackup(job, delay = 650) {
    clearTimeout(job.timer);
    job.timer = setTimeout(() => {
      job.timer = null;
      // Google runs one chapter action at a time; wait for a running setup or
      // connection check to finish instead of failing the backup.
      if (annualSetupPending) return scheduleBackup(job, 3000);
      return flushBackup(job);
    }, delay);
  }
  function queueBackup(value, raw) {
    if (!raw || readBackupReceipt(raw)?.synced || !annualSetupClient?.signedIn?.()) return;
    const job = backupJob(value);
    if (job.ignoreMissing) return;
    job.raw = raw;
    if (job.choice) job.choice.raw = raw;
    else scheduleBackup(job);
    renderBackups();
  }
  async function refreshBackups() {
    if (!purposeChosen) { renderBackups(); return; }
    if (!annualSetupClient?.signedIn?.()) { renderBackups(); return; }
    const scope = backupScope();
    if (scope.loading) return;
    scope.loading = true;
    scope.message = "";
    const start = {id: selectedRunId, raw: observedProgressRaw, changes: scope.changes};
    renderBackups();
    try {
      const {attempts} = validateBackupContext(await googleClient().call("listTransitionBackups", [scope.year, scope.mode]), scope.year, scope.mode);
      if (!Array.isArray(attempts)) throw new Error("Google returned an unreadable backup list.");
      const summaries = attempts.map(attempt => validateBackupSummary(attempt));
      if (new Set(summaries.map(attempt => attempt.attemptId)).size !== summaries.length) throw new Error("Google returned repeated backups.");
      if (scope.changes === start.changes) scope.attempts = summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.attemptId.localeCompare(b.attemptId));
      scope.loaded = true;
      if (scope !== backupScope() || start.id !== selectedRunId || start.raw !== observedProgressRaw || !observedProgressRaw || unreadableProgress) return;
      const job = backupJob();
      if (job.running || job.timer || job.choice || job.ignoreMissing) return;
      const raw = observedProgressRaw;
      const receipt = readBackupReceipt(raw);
      const remote = scope.attempts.find(attempt => attempt.attemptId === job.id);
      if (remote?.revision !== (receipt?.revision ?? undefined)) {
        await resolveBackupConflict(job, raw, parseBackupProgress(raw, job.year, job.mode, job.id), remote);
      } else if (!receipt?.synced) queueBackup(progress, raw);
      job.failed = false;
    } catch (error) {
      scope.loaded = false;
      scope.attempts = [];
      const setupMissing = error.message.startsWith("Ask the President to open Google Annual Setup");
      scope.message = setupMissing ? error.message : "Google backups could not be loaded. Try again, or sign in again if Google disconnected.";
      if (scope === backupScope() && observedProgressRaw) backupJob().failed = true;
    } finally {
      scope.loading = false;
      renderBackups();
      if (scope === backupScope() && selectedRunId !== start.id) void refreshBackups();
    }
  }
  function useGoogleCopy(job, raw, google) {
    if (annualSetupPending || hasCurrentEvidenceDrafts()) throw new Error("Finish the current Google request and save or discard any draft notes before restoring a checklist.");
    if (localStorage.getItem(job.key) !== raw) throw new Error("This checklist changed on this laptop. Reload it and compare the backups again.");
    // Keep the old laptop copy in case the restore is interrupted or the
    // officer needs to recover answers they just replaced.
    if (raw !== null) localStorage.setItem(`${job.key}:before-google-restore-${Date.now()}-backup`, raw);
    localStorage.setItem(job.key, withBackupReceipt(google.copy, google.attempt, true));
    try {
      localStorage.setItem(runSelectionKey(job.year), job.id);
      localStorage.setItem(`${runSelectionKey(job.year)}:${job.mode}`, job.id);
    } catch { /* The restored checklist remains selectable. */ }
    clearTimeout(job.timer);
    job.timer = null;
    job.raw = null;
    job.choice = null;
    job.failed = false;
    job.ignoreMissing = false;
    annualSetupSessions.delete(`${job.year}:${job.id}:${job.mode}`);
    readYear(job.id);
    activeSetupRunId = job.id;
    go(ANNUAL_LINK_FIELDS.every(([key]) => savedAnnualLinks[key]) || statusOf("T01") !== "complete" ? firstIncomplete() : 1);
    say("Restored your checklist from Google. Open this laptop’s saved links or reopen this year’s files in Step 2 if you need them.");
  }
  async function restoreBackup(scope, attempt) {
    if (scope.busy || scope !== backupScope()) return;
    scope.busy = true;
    scope.message = "";
    renderBackups();
    try {
      const google = await readGoogleBackup(scope.year, scope.mode, attempt.attemptId);
      if (scope !== backupScope()) return;
      if (!google || google.attempt.revision !== attempt.revision) throw new Error("This Google backup changed. Check Google again before restoring it.");
      const job = backupJob(google.copy);
      if (job.running) throw new Error("Wait for this checklist to finish backing up, then check Google again.");
      const raw = localStorage.getItem(job.key);
      const receipt = readBackupReceipt(raw);
      if (raw !== null && (receipt?.revision !== attempt.revision || !receipt?.synced)) {
        parseBackupProgress(raw, job.year, job.mode, job.id);
        scope.choice = {job, raw, google};
      } else useGoogleCopy(job, raw, google);
    } catch (error) {
      scope.message = error.message;
    } finally {
      scope.busy = false;
      renderBackups();
    }
  }
  async function deleteEarlierBackup(scope, attempt) {
    if (scope.busy || scope !== backupScope() || attempt.attemptId === selectedRunId) return;
    scope.busy = true;
    scope.message = "";
    renderBackups();
    try {
      const {year, mode} = scope;
      const {attemptId, name, revision} = attempt;
      const result = validateBackupContext(await googleClient().call("deleteTransitionBackup", [year, mode, attemptId, {attemptId, name, revision}]), year, mode);
      if (result.status !== "deleted" || result.attemptId !== attemptId) throw new Error("This backup changed in Google. Check Google again and confirm the current copy before deleting.");
      updateBackupList(scope, null, attemptId);
      scope.deletion = null;
      scope.message = `Deleted the Google backup for “${name}”.`;
    } catch (error) {
      scope.message = error.message;
    } finally {
      scope.busy = false;
      renderBackups();
    }
  }
  function backupWhen(timestamp) {
    return timestamp ? new Date(timestamp).toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"}) : "No saved answers yet";
  }
  // Today's backups show only the time; older ones need the date too.
  function backupTime(timestamp) {
    const when = new Date(timestamp), time = {hour: "numeric", minute: "2-digit"};
    if (when.toDateString() === new Date().toDateString()) return when.toLocaleTimeString(undefined, time);
    return when.toLocaleString(undefined, {month: "short", day: "numeric", ...(when.getFullYear() === new Date().getFullYear() ? {} : {year: "numeric"}), ...time});
  }
  function backupDescription(attempt) {
    return `${backupWhen(attempt.updatedAt)} · ${attempt.stepsDone} of 5 steps done`;
  }
  function renderBackups() {
    const scope = backupScope(), job = backupJob();
    const receipt = readBackupReceipt(observedProgressRaw);
    const saved = Boolean(observedProgressRaw || observedLegacyRaw);
    const signedIn = Boolean(annualSetupClient?.signedIn?.());
    const backupStatus = $("transition-backup-status");
    const status = job.choice ? "Choose which copy to keep" : job.failed ? (job.retryTimer ? backupRetrying : backupError) : job.running || job.timer ? "Saved on this laptop · backing up to Google…" :
      receipt?.synced && !job.ignoreMissing ? `Backed up to Google ${backupTime(receipt.updatedAt)}` : "Not backed up yet";
    if (backupStatus.textContent !== status) backupStatus.textContent = status;
    backupToggle.textContent = !saved && !signedIn && backupPanel.hidden ? "Restore from Google" : "Google backups";
    if (backupPanel.hidden) return;
    const focusedAction = document.activeElement?.dataset?.backupAction;
    const heading = node("h3", "", "Google checklist backups");
    heading.setAttribute("tabindex", "-1");
    const button = (label, handler, key = label) => {
      const element = node("button", "secondary-button", label);
      element.type = "button";
      element.disabled = scope.busy || backupSignInPending || annualSetupPending;
      element.dataset.backupAction = key;
      element.addEventListener("click", handler);
      return element;
    };
    if (!purposeChosen) {
      backupPanel.replaceChildren(heading, node("p", "transition-control-help", "First choose Practice or Real handoff in Step 1. Each has its own backups."));
      return;
    }
    const actions = node("div", "transition-backups-actions");
    const message = node("p", "transition-control-help", backupSignInPending ? "Finish signing in with Google." : scope.loading ? "Checking Google for backups…" : scope.message);
    message.setAttribute("role", "status");
    backupPanel.replaceChildren(heading, node("p", "transition-control-help", `${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}`), message, actions);
    if (!googleClient()?.ready) {
      backupPanel.append(node("p", "", "Google backups need to be set up by the President. Your answers save on this laptop."));
      return;
    }
    if (!signedIn) {
      actions.append(button("Sign in with chapter Google account", async () => {
        if (backupSignInPending || annualSetupPending) return;
        backupSignInPending = true;
        renderBackups();
        try { await googleClient().connect(); await refreshBackups(); }
        catch { scope.message = "Could not sign in. Choose the chapter Google account and try again."; }
        finally { backupSignInPending = false; renderBackups(); }
      }));
    } else {
      actions.append(button(job.failed ? "Try backup again" : "Check Google again", refreshBackups, "refresh"));
      const choice = job.choice || scope.choice;
      if (choice) {
        const {job: target, google, raw} = choice;
        const compare = node("section", "transition-banner");
        compare.append(node("h4", "", google ? "Choose which copy to keep" : "This checklist backup is missing in Google"));
        if (google) {
          const local = parseBackupProgress(raw, target.year, target.mode, target.id);
          const localSteps = progressSummary(local, TRANSITION_STEPS, TRANSITION_CHECKS).completedSteps;
          compare.append(node("p", "", google.attempt.name), node("p", "", `On this laptop: ${backupWhen(local.savedAt)} · ${localSteps} of 5 steps done`), node("p", "", `In Google: ${backupDescription(google.attempt)}`));
          const choices = node("div", "transition-backups-actions");
          choices.append(button("Keep laptop copy", async () => {
            if (localStorage.getItem(target.key) !== raw) { scope.message = "This checklist changed on this laptop. Reload it and compare the backups again."; renderBackups(); return; }
            scope.choice = null;
            target.raw = raw;
            await flushBackup(target, google.attempt.revision);
          }), button("Use Google copy", () => {
            if (target.running) return;
            try { useGoogleCopy(target, raw, google); scope.choice = null; }
            catch (error) { scope.message = error.message; }
            renderBackups();
          }));
          compare.append(choices);
        } else {
          compare.append(node("p", "", "Your answers are on this laptop. To keep using Google backups, start a separate attempt."));
          compare.append(button("Keep using this laptop", () => { target.choice = null; target.ignoreMissing = true; backupPanel.hidden = true; backupToggle.setAttribute("aria-expanded", "false"); renderBackups(); backupToggle.focus(); }));
        }
        backupPanel.append(compare);
      }
      const latest = !saved ? scope.attempts[0] : null;
      if (latest) {
        const restore = node("section", "transition-banner");
        restore.append(node("h4", "", "Latest Google backup"), node("p", "", latest.name), node("p", "", backupDescription(latest)), button("Restore from Google", () => restoreBackup(scope, latest), `restore-${latest.attemptId}`));
        backupPanel.append(restore);
      }
      const earlier = scope.attempts.filter(attempt => attempt !== latest && attempt.attemptId !== selectedRunId);
      if (earlier.length) {
        const history = node("section");
        history.append(node("h4", "", "Earlier attempts"));
        const attempts = node("ul", "transition-backups-list");
        for (const attempt of earlier) {
          const item = node("li");
          const confirmation = scope.deletion?.attemptId === attempt.attemptId;
          item.append(node("strong", "", attempt.name), node("p", "transition-control-help", backupDescription(attempt)));
          const row = node("div", "transition-backups-actions");
          if (confirmation) {
            item.append(node("p", "", `Delete the Google backup for “${scope.deletion.name}”?`));
            row.append(button("Cancel", () => { scope.deletion = null; renderBackups(); }, `delete-${attempt.attemptId}`),
              button("Delete this Google backup", () => deleteEarlierBackup(scope, scope.deletion), `confirm-${attempt.attemptId}`));
          } else {
            row.append(button("Restore", () => restoreBackup(scope, attempt), `restore-${attempt.attemptId}`),
              button("Delete backup…", () => { scope.deletion = attempt; renderBackups(); }, `delete-${attempt.attemptId}`));
            row.children[0].setAttribute("aria-label", `Restore ${attempt.name}`);
            row.children[1].setAttribute("aria-label", `Delete backup for ${attempt.name}`);
          }
          item.append(row);
          attempts.append(item);
        }
        history.append(attempts);
        backupPanel.append(history);
      }
      if (scope.loaded && !scope.attempts.length && !choice) backupPanel.append(node("p", "", "No Google backups for this year and purpose yet."));
    }
    if (saved && !unreadableProgress && !unreadableAnnualLinks) {
      if (scope.resetId === selectedRunId) {
        const confirm = node("section", "transition-banner");
        const controls = node("div", "transition-backups-actions");
        controls.append(button("Cancel", () => { scope.resetId = null; renderBackups(); }, "reset"),
          button("Start fresh checklist", () => { scope.resetId = null; startFreshChecklist(); renderBackups(); }, "confirm-reset"));
        confirm.append(node("p", "", freshChecklistDescription()), controls);
        backupPanel.append(confirm);
      } else actions.append(button("Start fresh checklist", () => { scope.resetId = selectedRunId; renderBackups(); }, "reset"));
    }
    if (focusedAction) (backupPanel.querySelector(`[data-backup-action="${focusedAction}"]`) || heading).focus();
  }
  function statusOf(id) { return progress.steps[id] || "not_started"; }
  function checkOf(id) { return progress.checks[id] || "not_checked"; }
  function titleFor(check) { return progress.run.mode === "rehearsal" ? check.rehearsalTitle || check.title : check.productionTitle || check.title; }
  function ownerFor(check) { return progress.run.mode === "production" ? roleLabels[TRANSITION_CHECK_OWNERS[check.id]] || "" : ""; }
  // Switch-on ticks stay on this laptop. Google backups accept only checklist
  // answers, and the finished handoff itself is one of those.
  const switchKey = () => `${storageKey(selectedYear, selectedRunId)}:switch-on`;
  function switchTicks() {
    try {
      const saved = JSON.parse(localStorage.getItem(switchKey()) || "[]");
      return new Set(TRANSITION_SWITCH_STEPS.map(item => item.id).filter(id => Array.isArray(saved) && saved.includes(id)));
    } catch { return new Set(); }
  }
  const switchRemaining = () => TRANSITION_SWITCH_STEPS.length - switchTicks().size;
  function switchText(text) {
    const start = Number(selectedYear.slice(0, 4));
    return text.replaceAll("{year}", `${start}–${start + 1}`).replaceAll("{previous}", `${start - 1}–${start}`);
  }
  function appendSwitchOn(card) {
    const complete = statusOf("T05") === "complete";
    const issue = annualWorkspaceIssue();
    const ready = complete || (!issue && launchEligibility(progress, TRANSITION_STEPS, TRANSITION_CHECKS).eligible);
    const ticks = switchTicks();
    const section = node("section", "transition-switch-on");
    section.append(node("h4", "", "Switch on the new year"), node("p", "", complete ? "The handoff was recorded." : issue ? "Return to Step 2 to resolve the workspace mismatch before switching on the year." : ready ? "Do these in order at the time you agreed. You can close the guide and come back; your ticks stay on this laptop." : "Read ahead if you like. You can tick these once every question in all five steps is done."));
    const steps = node("ol", "transition-switch-steps");
    for (const item of TRANSITION_SWITCH_STEPS) {
      const row = node("li");
      const label = node("label", "transition-start-confirmation", switchText(item.text));
      const box = node("input"); box.type = "checkbox"; box.checked = ticks.has(item.id); box.disabled = complete || !ready;
      box.dataset.switchStep = item.id;
      box.addEventListener("change", () => {
        const next = switchTicks();
        if (box.checked) next.add(item.id); else next.delete(item.id);
        try { localStorage.setItem(switchKey(), JSON.stringify([...next])); }
        catch { render(); say("Could not save that tick on this laptop. Free some browser storage and try again.", true); return; }
        render();
        list.querySelector(`[data-switch-step="${item.id}"]`)?.focus();
      });
      label.prepend(box); row.append(label);
      const url = item.link && (savedAnnualLinks[item.link] || (item.link === "controlCenterUrl" ? $("transition-control-center")?.href : ""));
      if (url) { const link = node("a", "secondary-button", `${item.label} ↗`); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; row.append(link); }
      steps.append(row);
    }
    section.append(steps);
    if (complete && ticks.size < TRANSITION_SWITCH_STEPS.length) {
      section.append(node("p", "transition-control-help", "This handoff was recorded. Unchecked items have no separate record on this device. Earlier checklists may have had fewer steps."));
    }
    const undo = disclosure("If something looks wrong", "transition-tools", "switch-undo");
    undo.append(node("p", "", switchText(TRANSITION_SWITCH_UNDO)));
    section.append(undo);
    card.append(section);
  }
  function questionFor(check) {
    const text = TRANSITION_OFFICER_QUESTIONS[check.id];
    return typeof text === "string" ? text : text?.[progress.run.mode] || titleFor(check);
  }
  function stepTitle(step) { return progress.run.mode === "production" ? step.productionTitle || step.title : step.title; }
  function yearText(text) {
    const start = Number(selectedYear.slice(0, 4));
    return text.replaceAll("{fallEventDate}", `${start}-09-15`).replaceAll("{springEventDate}", `${start + 1}-01-15`);
  }
  function instructionsFor(step) {
    const actions = progress.run.mode === "production" ? step.productionInstructions || step.instructions : step.instructions;
    return (actions || [step.action]).map(yearText);
  }
  function checksFor(step) { return TRANSITION_CHECKS.filter((check) => check.step === step.id); }
  function unmet(step) { return step.needs.filter((id) => statusOf(id) !== "complete"); }
  function unchecked(step) { return checksFor(step).filter((check) => checkApplies(check, progress.run.mode) && checkOf(check.id) !== "passed"); }
  function firstIncomplete() {
    const index = TRANSITION_STEPS.findIndex((step) => !["complete", "skipped", "failed", "blocked"].includes(statusOf(step.id)));
    return index < 0 ? TRANSITION_STEPS.length - 1 : index;
  }
  // Readable time for connection reports, e.g. "Jun 1, 11:00 AM".
  function reportTime(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-US", {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}).format(date) : String(value || "");
  }
  function say(message, error = false) {
    statusLine.textContent = message;
    statusLine.classList.toggle("is-error", error);
    dedupeHeaderStatus();
  }
  // Show each message once: when the same text is already shown beside the
  // button that produced it, hide the copy in the header.
  function dedupeHeaderStatus() {
    const text = String(statusLine.textContent || "").trim();
    const others = list?.querySelectorAll ? [...list.querySelectorAll(".transition-status")] : [];
    statusLine.classList.toggle("is-shown-below", Boolean(text) && others.some(other => other !== statusLine && String(other.textContent || "").trim() === text));
  }
  function blockingReason(step) {
    const missing = unmet(step);
    return missing.length ? `Finish ${missing.map(id => stepTitle(byId.get(id))).join(", ")} before completing the handoff. You can still read ahead.` : "";
  }
  function savedRuns() {
    const runs = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(`${TRANSITION_STORAGE_PREFIX}${selectedYear}:`) || key.endsWith("-backup")) continue;
      const id = key.slice(`${TRANSITION_STORAGE_PREFIX}${selectedYear}:`.length);
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) continue;
      try { const value = JSON.parse(localStorage.getItem(key)); runs.push({ id, name: value.run?.name || `Unreadable run ${id}`, mode: value.run?.mode || "unknown" }); }
      catch { runs.push({ id, name: `Unreadable run ${id} — preserved`, mode: "unknown" }); }
    }
    return runs;
  }
  function matchingRun(mode) {
    let runs;
    try {
      runs = savedRuns().filter(run => {
        if (run.mode !== mode) return false;
        try {
          const value = JSON.parse(localStorage.getItem(storageKey(selectedYear, run.id)));
          if (value?.run?.id !== run.id) return false;
          const valid = migrateProgress(value, selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS);
          run.savedAt = Date.parse(valid.savedAt) || 0;
          return true;
        } catch { return false; }
      });
      const preferred = [selectedRunId, localStorage.getItem(`${runSelectionKey(selectedYear)}:${mode}`), localStorage.getItem(runSelectionKey(selectedYear))];
      for (const id of preferred) {
        const match = runs.find(run => run.id === id);
        if (match) return match;
      }
    } catch { return null; }
    return runs.sort((a, b) => b.savedAt - a.savedAt || a.id.localeCompare(b.id))[0] || null;
  }
  function populateRuns() {
    let runs = []; try { runs = savedRuns(); } catch { /* Saved records remain untouched. */ }
    if (observedLegacyRaw && !runs.some(run => run.id === selectedRunId)) runs.push(progress.run);
    $("transition-run").replaceChildren(...runs.map(run => new Option(`${run.name} · ${runModeLabel(run.mode)}`, run.id)));
    $("transition-run").value = runs.some(run => run.id === selectedRunId) ? selectedRunId : "";
    $("transition-other-progress").hidden = !runs.some(run => run.id !== selectedRunId);
  }
  function choosePurpose(mode) {
    const match = matchingRun(mode);
    readYear(match?.id || "", mode, true);
  }
  function readYear(preferredRunId = "", requestedMode = "", choosing = false) {
    pendingSkipId = null;
    observedProgressRaw = null;
    observedLegacyRaw = null;
    previousGuideRaw = null;
    unreadableProgress = false;
    yearInput.value = selectedYear.slice(0, 4);
    try {
      selectedRunId = preferredRunId || (requestedMode ? matchingRun(requestedMode)?.id : localStorage.getItem(runSelectionKey(selectedYear)) || matchingRun("production")?.id || matchingRun("rehearsal")?.id) || "";
      if (!selectedRunId) {
        const legacy = localStorage.getItem(`${TRANSITION_LEGACY_STORAGE_PREFIX}${selectedYear}`);
        if (legacy && (!requestedMode || migrateProgress(JSON.parse(legacy), selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS).run.mode === requestedMode)) {
          observedLegacyRaw = legacy;
          previousGuideRaw = legacy;
          progress = migrateProgress(JSON.parse(legacy), selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS);
          selectedRunId = progress.run.id;
          say(migrationNotice + " Original legacy data remains preserved.");
        } else {
          progress = emptyProgress(selectedYear, createTransitionRun(`Preparation ${selectedYear}`, requestedMode || "production"));
          selectedRunId = progress.run.id;
          say("Choose your year in Step 1 to start or continue.");
        }
      } else {
        const raw = localStorage.getItem(storageKey(selectedYear, selectedRunId));
        observedProgressRaw = raw;
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || parsed.run?.id !== selectedRunId) throw new Error("The saved run identity does not match its storage location.");
        previousGuideRaw = TRANSITION_PREVIOUS_GUIDE_VERSIONS.includes(parsed.guideVersion) ? raw : null;
        progress = migrateProgress(parsed, selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS);
        say(previousGuideRaw ? migrationNotice : "Your progress is saved on this device.");
      }
    } catch (error) {
      unreadableProgress = true;
      progress = emptyProgress(selectedYear, createTransitionRun("Unreadable run — original preserved", requestedMode || "rehearsal", /^[A-Za-z0-9_-]{1,100}$/.test(selectedRunId) ? selectedRunId : "legacy"));
      selectedRunId = progress.run.id;
      say(`Local progress could not be loaded: ${error.message} Existing saved data was not changed. Create an isolated run to continue.`, true);
    }
    purposeChosen = Boolean(requestedMode || observedProgressRaw || observedLegacyRaw || unreadableProgress);
    currentIndex = choosing ? 0 : firstIncomplete();
    readAnnualLinks();
    render();
    void refreshBackups();
  }
  function practiceCloseoutReason(reason) {
    return reason?.trim() || "Practice only — no launch.";
  }
  function includeEvidenceDrafts(next) {
    const candidate = { ...next, notes: { ...next.notes }, reasons: { ...next.reasons } };
    for (const draft of evidenceDrafts.values()) {
      if (draft.year !== selectedYear || draft.runId !== selectedRunId) continue;
      if ((progress.notes[draft.id] || "") !== draft.baseNote || (progress.reasons[draft.id] || "") !== draft.baseReason) throw new Error("A saved note changed while you were editing. Copy your draft, then Discard draft to load the saved note.");
      candidate.notes[draft.id] = draft.note.trim();
      if (draft.reason !== draft.baseReason) candidate.reasons[draft.id] = draft.reason.trim();
    }
    if (next.run.mode === "rehearsal" && next.steps.T05 === "skipped") candidate.reasons.T05 = practiceCloseoutReason(candidate.reasons.T05);
    return candidate;
  }
  function save(next, focusControl, saveDrafts = false) {
    if (unreadableProgress) {
      say("Saved progress could not be read and will not be overwritten. Import a valid progress file or choose another year.", true);
      render();
      return false;
    }
    try {
      const candidate = parseProgress({ ...(saveDrafts ? includeEvidenceDrafts(next) : next), savedAt: new Date().toISOString() }, selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS);
      const key = storageKey(candidate.year, candidate.run.id);
      if (localStorage.getItem(key) !== observedProgressRaw || (observedLegacyRaw !== null && localStorage.getItem(`${TRANSITION_LEGACY_STORAGE_PREFIX}${candidate.year}`) !== observedLegacyRaw)) {
        say("This saved run changed in another browser tab. Your newer saved evidence was preserved. Choose Reload saved run before recording more results.", true);
        return false;
      }
      if (previousGuideRaw) localStorage.setItem(`${storageKey(candidate.year, candidate.run.id)}:${JSON.parse(previousGuideRaw).guideVersion}-backup`, previousGuideRaw);
      const savedRaw = withBackupReceipt(candidate, readBackupReceipt(observedProgressRaw), false);
      localStorage.setItem(key, savedRaw);
      observedProgressRaw = savedRaw;
      observedLegacyRaw = null;
      // The run's data is already saved; a selection-pointer failure must not claim otherwise.
      try { localStorage.setItem(runSelectionKey(candidate.year), candidate.run.id); } catch { /* Saved run remains discoverable. */ }
      previousGuideRaw = null;
      progress = candidate;
      queueBackup(candidate, savedRaw);
      for (const [key, draft] of evidenceDrafts) if (draft.year === selectedYear && draft.runId === selectedRunId && (saveDrafts || (draft.note.trim() === (candidate.notes[draft.id] || "") && draft.reason.trim() === (candidate.reasons[draft.id] || "")))) evidenceDrafts.delete(key);
      say("Saved on this device. Your answers record what you checked in the real files.");
      render();
      list.querySelector(`[data-transition-control="${focusControl}"]`)?.focus();
      return true;
    } catch (error) {
      say(`Could not save on this device: ${error.message}. Your last saved progress is unchanged. Check browser storage before leaving.`, true);
      render();
      list.querySelector(`[data-transition-control="${focusControl}"]`)?.focus();
      return false;
    }
  }
  function appendEvidence(parent, id, explanation = "", summaryLabel = "", reviewControl = null) {
    const key = evidenceKey(id);
    let draft = evidenceDrafts.get(key);
    if (draft && draft.note.trim() === (progress.notes[id] || "") && draft.reason.trim() === (progress.reasons[id] || "")) { evidenceDrafts.delete(key); draft = null; }
    const skipped = pendingSkipId === id || progress.steps[id] === "skipped" || progress.checks[id] === "skipped";
    const details = node("details", "transition-evidence-details");
    details.open = skipped || Boolean(draft);
    details.append(node("summary", "", skipped ? "Explain why this is skipped" : summaryLabel || (explanation ? "Details or add a note" : "Add a note or evidence")));
    if (explanation) details.append(node("p", "", explanation));
    if (reviewControl) details.append(reviewControl);
    const form = node("form", "transition-evidence");
    form.dataset.evidenceId = id;
    const reasonLabel = node("label", "transition-check-control", "Why are you skipping this?");
    reasonLabel.hidden = !skipped && !progress.reasons[id] && !draft?.reason;
    const reason = node("textarea"); reason.maxLength = 2000; reason.value = draft?.reason ?? progress.reasons[id] ?? "";
    reasonLabel.append(reason);
    const noteLabel = node("label", "transition-check-control", "What did you check? (optional)");
    const note = node("textarea"); note.maxLength = 2000; note.value = draft?.note ?? progress.notes[id] ?? "";
    noteLabel.append(note);
    const button = node("button", "secondary-button", skipped ? "Save skip reason" : "Save note"); button.type = "submit";
    const hint = node("small", "transition-draft-hint", draft ? "Unsaved draft. Save note or finish this step to keep it." : ""); hint.setAttribute("role", "status");
    const discard = node("button", "text-button", "Discard draft"); discard.type = "button"; discard.hidden = !draft;
    const remember = () => {
      const previous = evidenceDrafts.get(key);
      if (note.value === (progress.notes[id] || "") && reason.value === (progress.reasons[id] || "")) evidenceDrafts.delete(key);
      else evidenceDrafts.set(key, { year: selectedYear, runId: selectedRunId, id, note: note.value, reason: reason.value, baseNote: previous?.baseNote ?? progress.notes[id] ?? "", baseReason: previous?.baseReason ?? progress.reasons[id] ?? "" });
      hint.textContent = evidenceDrafts.has(key) ? "Unsaved draft. Save note or finish this step to keep it." : ""; discard.hidden = !evidenceDrafts.has(key);
    };
    note.addEventListener("input", remember); reason.addEventListener("input", remember);
    discard.addEventListener("click", () => { evidenceDrafts.delete(key); render(); });
    form.append(reasonLabel, noteLabel, hint, discard, node("small", "", "A sentence is enough for a simple check: “I opened the folder but could not edit Points Master. The President will arrange access.” Add a screenshot or private checklist link for totals, errors or an approval. Exports and printing include notes; keep passwords and member or transaction details out."), button);
    form.addEventListener("submit", event => {
      event.preventDefault();
      remember();
      const editing = evidenceDrafts.get(key);
      if (editing && ((progress.notes[id] || "") !== editing.baseNote || (progress.reasons[id] || "") !== editing.baseReason)) { say("A saved note changed while you were editing. Copy your draft, then Discard draft to load the saved note.", true); return; }
      const reasons = { ...progress.reasons, [id]: reason.value.trim() };
      const notes = { ...progress.notes, [id]: note.value.trim() };
      if (skipped && !reasons[id]) { say("Add a short reason for skipping this item.", true); return; }
      const next = { ...progress, reasons, notes, steps: { ...progress.steps }, checks: { ...progress.checks } };
      if (pendingSkipId === id) (byId.has(id) ? next.steps : next.checks)[id] = "skipped";
      if (save(reconcileProgress(next, TRANSITION_STEPS, TRANSITION_CHECKS, progress), id)) pendingSkipId = null;
    });
    details.append(form);
    parent.append(details);
  }
  function appendGlossary(card, step) {
    const words = node("section", "transition-glossary");
    words.append(node("h4", "", "Words used here"), node("p", "", "Connection report: dated structural observations of this year’s files. It does not approve funding, public sharing or launch."));
    if (["T01", "T02"].includes(step.id)) words.append(node("p", "", "Control Center: the settings spreadsheet used by chapter tools. Export: a separate workbook of approved results; it is not automatically public or approved for sharing."));
    if (step.id === "T03") words.append(node("p", "", "Ledger: the current approved cash balance. Suppression: hiding member rows from the public leaderboard."));
    if (step.id === "T04") words.append(node("p", "", "Preheader: the preview line shown beside the subject in an email inbox."));
    const more = node("details");
    more.append(node("summary", "", "More meanings"));
    const definitions = node("dl");
    for (const [term, meaning] of [["Inactive", "Not enabled for use by chapter tools."], ["Current", "The year selected by chapter tools."], ["Consumer", "A tool reading the year’s settings or results: the Hub, website, Form or newsletter."], ["Suppression", "Hiding member rows; approved aggregate or status tabs can still contain data."], ["Export", "A separate workbook of approved results. Approval and permissions must be checked before sharing."], ["Ledger", "The current approved cash balance, before pending expenses."], ["Preheader", "The email inbox preview line, edited in Newsletter Settings."]]) definitions.append(node("dt", "", term), node("dd", "", meaning));
    more.append(definitions); words.append(more); card.append(words);
  }
  function appendSetupComparison(card) {
    const start = Number(selectedYear.slice(0, 4)), end = start + 1;
    const aid = node("section", "transition-setup-comparison");
    aid.append(node("h4", "", "Compare before recording the four reviews"), node("p", "", "Annual Setup → Optional backup and detailed settings shows expected values. Use its actual row number and file identities, then open and reload the actual files. A copied summary is not a fresh Google read."));
    const table = node("table", "transition-review-map");
    table.append(node("caption", "", "Step 2 review comparison"));
    const head = node("thead"), heading = node("tr");
    for (const label of ["Review", "Where to check", "Expected result", "Who checks it"]) { const cell = node("th", "", label); cell.setAttribute("scope", "col"); heading.append(cell); }
    head.append(heading); table.append(head);
    const body = node("tbody");
    const rows = [
      ["V01", "Hub Check connections; copied input areas and exports", "Matching annual connections and structure. Inspect copied inputs for unexplained old/test records. No blanket clean-source, scoring, access or approval certificate.", "Officer reviews the report and actual inputs."],
      ["V02", "Form editor → Responses → View in Sheets; Points Master → Config B7 and B16", "Opens this year’s actual Points Master and tab; B7 matches that tab and B16 the Form ID. Fresh copy: zero responses, intake closed. Resumed copy: inventory preserved records; do not clear them.", "Officer compares; record any destination mismatch."],
      ["V07", `${progress.run.mode === "rehearsal" ? "Copied " : ""}Control Center → Hub_Settings_Public; selected-year row A:T`, "Reload actual Google row. Year A and row A:T match summary; goal C, calendar J; is_active K = FALSE and is_current L = FALSE before launch.", "Officer compares; settings editor resolves approved input mismatches."],
      ["V21", "Annual Setup detailed summary; Points Config B2/B3/B5; both export Config B1; Budget Setup & Lists", `Seven links identify the actual copies. Points B2 = Fall ${start}; B3 = ${start}-${String(end).slice(-2)}; B5 = TESTING. Export B1 IDs match their working copies. Budget B4/B5 = ${start}-08-01 / ${end}-07-31; B11/B12 = ${start}-08-01 / ${start}-12-31; B13/B14 = ${end}-01-01 / ${end}-05-31.`, "Officer compares actual readable values and records mismatches."]
    ];
    for (const [id, ...cells] of rows) {
      const check = TRANSITION_CHECKS.find(entry => entry.id === id);
      const row = node("tr"); row.dataset.review = id;
      const name = node("th", "", titleFor(check)); name.setAttribute("scope", "row"); row.append(name);
      cells.forEach((value, index) => { const cell = node("td", "", value); cell.dataset.label = ["Where to check", "Expected result", "Who checks it"][index]; row.append(cell); });
      body.append(row);
    }
    table.append(body); aid.append(table, node("p", "transition-warning", "Missing or conflicting evidence: leave the affected review unpassed, set Step result to Blocked and record the issue. Use Check connections and record actual errors; the settings editor resolves approved input mismatches."));
    card.append(aid);
  }
  function appendBackupExamples(parent) {
    const examples = node("section", "transition-backup-examples");
    examples.append(node("h5", "", "Compare expected and observed backup values"), node("p", "", "JSON is a text backup. Open each file with TextEdit without changing it. These are illustrative excerpts using fictional values, not complete import files. Compare your actual values with your working screens."));
    const year = selectedYear;
    for (const [name, expected, excerpt] of [
      ["Progress", "Expected: selected year, checklist name and one saved note. Observed: find year, run.name and notes.T01 in your downloaded file.", { year, run: { name: `Practice ${year} example` }, notes: { T01: "Chapter sign-in opened the Practice folder." } }],
      ["Private links", "Expected: the same year, all seven saved links and one full matching tool URL. Observed: compare every links entry with Saved links; this excerpt shows just one.", { year, links: { pointsMaster: "https://docs.google.com/spreadsheets/d/FICTIONAL_PRACTICE_MASTER/edit" } }],
      ["Newsletter draft", "Expected: Settings subject, preheader (inbox preview line) and one content item. Observed: compare state.fields and state.events with the editable draft.", { state: { fields: { "s-subject": "MOCK practice newsletter", "s-preheader": "Private practice preview" }, events: [{ title: "MOCK workshop" }] } }]
    ]) { examples.append(node("strong", "", name), node("p", "", expected), node("pre", "", JSON.stringify(excerpt, null, 2))); }
    examples.append(node("p", "", "If something differs, preserve the backup unchanged and record the error; do not edit its fields to force an import. A matching text excerpt alone is not restoration evidence."));
    parent.append(examples);
  }
  function appendRecovery(card, step, printed = false) {
    if (step.id !== "T04") return;
    const recovery = node(printed ? "section" : "details", "transition-tools");
    recovery.append(node(printed ? "h4" : "summary", "", "Restore and compare the three backup files"));
    const tasks = node("ol", "transition-procedure");
    for (const text of ["At the bottom of the Hub, open Saved links and backup tools. Under Progress backup and print, choose Export progress. Under Saved links, choose Download private links backup. In Newsletter Builder, choose gear icon → Saved & layouts → Export Draft .json. Keep all three downloads.", "Open each JSON text backup and compare the expected and observed values below with your working screens.", "Chrome profile menu → Add → Continue without an account → name it ASME recovery practice. Open the same Hub and builder there; use your authorized dashboard password. Keep the original profile open.", "In the new profile select the same year, open Step 4 from the progress bar, then choose Open backup tools and Import progress. This makes a separate Practice checklist. Choose the restored year and Practice, then Continue. Use More options → Other saved progress if several attempts exist. Under Saved links and backup tools → Saved links, choose Import private links backup, then Save private link list on this device. Check the returned year, notes and seven links. Changed links reopen checks; confirm only what you rechecked.", "In the new builder use gear icon → Saved & layouts → Import Draft .json. Compare subject, preheader, content and Desktop/Mobile previews. Return to the original profile and confirm its checklist and issue are intact. Record what matched; do not send the practice issue."]) tasks.append(node("li", "", text));
    recovery.append(tasks); appendBackupExamples(recovery); card.append(recovery);
  }
  function saveSetupResults(text) {
    assertAnnualDraftUnchanged();
    if (unreadableAnnualLinks) throw new Error("Reload and resolve the unreadable saved links first.");
    if (typeof text !== "string" || text.length > 100000) throw new Error("Setup results must be a text result under 100 KB.");
    const draft = importAnnualLinkDraft(text, selectedYear, window.ASME_HUB_CONFIG);
    const savedDraft = observedAnnualRaw ?? observedLegacyAnnualRaw;
    if (!draft.records && savedDraft) draft.records = importAnnualLinkDraft(savedDraft, selectedYear, window.ASME_HUB_CONFIG).records;
    if (Object.keys(draft.links).length !== ANNUAL_LINK_FIELDS.length) throw new Error("The setup result must contain all seven annual links.");
    if (progress.run.mode === "production" && draft.mock) throw new Error("These are Practice files. Return to Step 1 and choose Practice, or use the real year’s setup results.");
    if (progress.run.mode === "rehearsal" && !draft.mock) throw new Error("Practice requires results from a separate Practice workspace.");
    const before = [...annualInputs, ...mockInputs, ...recordInputs].map(([key, input]) => [key, input.value]);
    try { fillAnnualLinks(draft); saveAnnualLinks(); }
    catch (error) {
      const values = new Map(before);
      for (const [key, input] of [...annualInputs, ...mockInputs, ...recordInputs]) input.value = values.get(key);
      throw error;
    }
    render();
    say("All seven links are saved on this device. Choose Check connections to verify the year and file destinations before recording your review.");
  }
  function setupFieldsSnapshot() {
    return JSON.stringify([...annualInputs, ...mockInputs, ...recordInputs].map(([key, input]) => [key, input.value]));
  }
  function captureSetupContext() {
    assertAnnualDraftUnchanged();
    if (unreadableAnnualLinks || unreadableProgress) throw new Error("Reload and resolve unreadable saved checklist data before setup.");
    return { year: selectedYear, runId: selectedRunId, mode: progress.run.mode, raw: observedAnnualRaw, legacyRaw: observedLegacyAnnualRaw, fields: setupFieldsSnapshot() };
  }
  function assertSetupContext(context) {
    if (context.year !== selectedYear || context.runId !== selectedRunId || context.mode !== progress.run.mode) throw new Error("The selected year or checklist changed. No returned links were saved here. Return to the original checklist and reopen the same year’s setup.");
    if (context.raw !== observedAnnualRaw || context.legacyRaw !== observedLegacyAnnualRaw || context.fields !== setupFieldsSnapshot()) throw new Error("This checklist’s links changed during setup. No returned links were saved. Review the newer links before retrying the same year.");
    assertAnnualDraftUnchanged();
  }
  function clearAnnualSetupStage() {
    if (annualSetupStage) clearTimeout(annualSetupStage.timer);
    annualSetupStage = null;
  }
  // Connection reports rebuild in place. Preserve the officer's current view,
  // including a later scroll made while Google was working, rather than letting
  // detaching the old card or browser scroll anchoring move the dialog.
  function renderAnnualConnections() {
    const body = dialog.querySelector(".transition-dialog-body");
    const scrollTop = body.scrollTop;
    const viewport = body.getBoundingClientRect?.();
    const anchors = [];
    if (viewport) for (const [attribute, key] of [["data-connection", "connection"], ["data-connection-actions", "connectionActions"], ["data-review-confirmation", "reviewConfirmation"]]) {
      for (const element of body.querySelectorAll(`[${attribute}]`)) {
        const rect = element.getBoundingClientRect();
        if (rect.bottom > viewport.top && rect.top < viewport.bottom) anchors.push({selector: `[${attribute}="${element.dataset[key]}"]`, top: rect.top, distance: Math.abs(rect.top - viewport.top)});
      }
    }
    anchors.sort((a, b) => a.distance - b.distance);
    render();
    const anchor = anchors.find(item => body.querySelector(item.selector));
    if (anchor) body.scrollTop += body.querySelector(anchor.selector).getBoundingClientRect().top - anchor.top;
    else body.scrollTop = scrollTop;
    dedupeHeaderStatus();
  }
  function showAnnualSetupStage(session, context, message, slowMessage = "", panelSelector = ".transition-connected-setup") {
    clearAnnualSetupStage();
    const stage = {panelSelector};
    annualSetupStage = stage;
    session.message = message;
    if (slowMessage) stage.timer = setTimeout(() => {
      if (annualSetupStage !== stage || !annualSetupPending || context.year !== selectedYear || context.runId !== selectedRunId || context.mode !== progress.run.mode) return;
      session.message = slowMessage;
      const status = list.querySelector(panelSelector)?.querySelector(".transition-status");
      if (status) status.textContent = slowMessage;
    }, 30000);
    if (panelSelector === ".transition-annual-readiness") renderAnnualConnections(); else render();
  }
  function annualSetupPageUrl(year, mode) {
    try {
      const url = new URL(window.ASME_HUB_CONFIG?.annualProvisioner?.url || "");
      if (url.protocol !== "https:" || url.host !== "script.google.com" || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname) || url.username || url.password) return "";
      url.search = "";
      url.searchParams.set("year", year);
      url.searchParams.set("mode", mode);
      return url.href;
    } catch { return ""; }
  }
  function workspaceSetupInstructions(mode) {
    const purpose = runModeLabel(mode);
    const files = mode === "rehearsal" ? "a separate private Drive folder and a copy of the settings sheet" : "the approved private Drive folder and chapter settings sheet";
    return `The President needs to set up the ${purpose} workspace once. Open Annual Setup in Chrome’s ASME profile and choose ${purpose}. Enter ${files}. Fill in the member goal, then choose Save workspace. Return here and choose Sign in again.`;
  }
  function appendConnectedSetup(card) {
    const client = googleClient();
    const key = `${selectedYear}:${selectedRunId}:${progress.run.mode}`;
    if (!annualSetupSessions.has(key)) annualSetupSessions.set(key, { config: null, message: "", error: false, receipt: "" });
    const session = annualSetupSessions.get(key);
    const panel = node("section", "transition-connected-setup");
    panel.dataset.annualSetup = "connected";
    panel.append(node("h4", "", "Connect your Google account"), node("p", "", `${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}`));
    if (!session.config || session.error) panel.append(node("p", "transition-control-help", "Use Chrome’s ASME profile with only asmeohiostate@gmail.com signed in. Other profiles have separate saved progress."));
    const connect = node("button", "secondary-button", session.error ? "Sign in again" : "Sign in with chapter Google account"); connect.type = "button";
    connect.disabled = annualSetupPending || !client?.ready;
    const goalLabel = node("label", "transition-check-control", "Member goal for this year");
    const goal = node("input"); goal.type = "number"; goal.min = "1"; goal.step = "1"; goal.required = true;
    goal.setAttribute("aria-label", "Annual member goal");
    goal.value = session.goal ?? session.config?.engagementGoal ?? "";
    goal.readOnly = Boolean(session.config?.existing);
    goal.disabled = annualSetupPending || !session.config;
    goal.addEventListener("input", () => { session.goal = goal.value; });
    goalLabel.append(goal, node("small", "", session.config?.existing ? "Saved goal. Ask the President if it needs changing." : "Each person counts once. Use the President’s approved goal."));
    panel.append(connect, goalLabel);
    const config = session.config;
    goalLabel.hidden = !config;
    connect.hidden = Boolean(config) && !session.error;
    if (!connect.hidden) panel.append(node("p", "transition-control-help", "The first time, Google may say it hasn’t verified this app. That’s expected for the chapter’s own setup tool: check the account is asmeohiostate@gmail.com and choose Continue. The permission boxes start empty, so choose Select all, then Continue."));
    if (config) {
      const workspace = node("details", "transition-tools");
      workspace.append(node("summary", "", "Workspace settings"));
      workspace.append(node("p", "", `Goal source: ${config.goalSource || "Saved chapter setup"}. Workspace: ${runModeLabel(config.workspaceMode)}. Calendar: ${config.calendarIcalUrl ? "saved chapter feed" : "no feed saved"}.`));
      if (/^[\w-]+$/.test(config.rootFolderId || "")) workspace.append(resourceRow(`https://drive.google.com/drive/folders/${config.rootFolderId}`, "Approved annual workspace folder", "Check this is the approved folder for this checklist’s purpose."));
      if (/^[\w-]+$/.test(config.controlCenterId || "")) workspace.append(resourceRow(`https://docs.google.com/spreadsheets/d/${config.controlCenterId}/edit`, "Approved Control Center", "Practice must use its own copied settings spreadsheet.", "sheet"));
      panel.append(workspace);
    }
    const create = node("button", "primary-button", "Create or reopen this year’s files"); create.type = "button";
    create.hidden = !config;
    create.disabled = annualSetupPending || !client?.ready || !config || config.workspaceMode !== progress.run.mode;
    const status = node("p", "transition-status", !client?.ready ? "Connected setup is not configured yet. Use the manual fallback and record the unavailable connection." : session.message);
    status.dataset.working = String(annualSetupPending);
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite"); status.classList.toggle("is-error", session.error);
    panel.append(create, status);
    if (session.workspaceNeedsSetup) {
      const href = annualSetupPageUrl(selectedYear, progress.run.mode);
      if (href) panel.append(resourceRow(href, "Open Annual Setup", "Sign in with asmeohiostate@gmail.com in Chrome’s ASME profile."));
    }
    if (session.receipt) {
      const receipt = node("details", "transition-tools transition-backup-examples");
      const download = node("button", "secondary-button", "Download setup summary"); download.type = "button";
      download.addEventListener("click", () => {
        const url = URL.createObjectURL(new Blob([session.receipt], {type: "text/plain;charset=utf-8"}));
        const link = node("a"); link.href = url; link.download = `ASME-${selectedYear}-setup-receipt.txt`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      receipt.append(node("summary", "", "Optional backup and detailed settings"), download, node("p", "", "Compare this setup summary with the actual files below. It does not certify permissions, clean sources or completed reviews."), node("pre", "", session.receipt));
      panel.append(receipt);
    }
    const finish = () => { clearAnnualSetupStage(); annualSetupPending = false; render(); };
    connect.addEventListener("click", async () => {
      if (annualSetupPending || !client?.ready) return;
      try {
        const context = captureSetupContext();
        if (session.error && statusLine.textContent === session.message) say("");
        session.config = null; session.receipt = ""; session.goal = undefined; session.workspaceNeedsSetup = false;
        annualSetupPending = true; session.error = false;
        showAnnualSetupStage(session, context, "Complete Google sign-in in the popup. Choose the chapter account and review the permissions.");
        await client.connect();
        assertSetupContext(context);
        void refreshBackups();
        showAnnualSetupStage(session, context, "Google sign-in complete. Loading the approved workspace…", `Still loading the approved workspace for ${context.year.replace("-", "–")}. Google can take a few minutes. Keep the Hub open and wait; keep this year and workspace if you need to retry after the request finishes.`);
        const loaded = await client.call("getAnnualSetupConfig", [context.year, context.mode]);
        assertSetupContext(context);
        if (!loaded || typeof loaded !== "object" || Array.isArray(loaded)) throw new Error("Google returned an unreadable workspace. Preserve the current files and retry the same year.");
        if (loaded.workspaceMode === "" && loaded.rootFolderId === "" && loaded.controlCenterId === "") {
          session.workspaceNeedsSetup = true;
          throw new Error(workspaceSetupInstructions(context.mode));
        }
        if (loaded.workspaceMode !== context.mode) throw new Error(`Google did not return the ${runModeLabel(context.mode)} workspace. Ask the President to install the latest Annual Setup update and check that this workspace is saved.`);
        if (!/^[\w-]+$/.test(loaded.rootFolderId || "") || !/^[\w-]+$/.test(loaded.controlCenterId || "") || typeof loaded.configRevision !== "string" || !loaded.configRevision) throw new Error("The saved workspace is incomplete. Confirm the correct folder and settings sheet before retrying.");
        session.config = loaded; session.goal = loaded.engagementGoal; session.receipt = "";
        session.message = loaded.existing ? "This year already has files. Reopen them using the saved member goal." : "Workspace loaded. Check the approved member goal, then create this year’s files.";
      } catch (error) { session.error = true; session.message = error.message || "Could not connect. Choose Sign in again to reload the workspace."; say(session.message, true); }
      finally { finish(); }
    });
    create.addEventListener("click", async () => {
      if (annualSetupPending || !client?.ready || !session.config) return;
      try {
        const context = captureSetupContext(), approved = session.config;
        if (approved.workspaceMode !== context.mode) throw new Error("The workspace changed. Load this checklist’s workspace again before continuing.");
        const approvedGoal = Number(approved.existing ? approved.engagementGoal : goal.value);
        if (!Number.isInteger(approvedGoal) || approvedGoal <= 0) throw new Error("Enter a positive whole-number member goal approved by the President.");
        const answers = { engagementGoal: approvedGoal, mode: context.mode, rootFolderId: approved.rootFolderId, controlCenterId: approved.controlCenterId, configRevision: approved.configRevision };
        annualSetupPending = true; session.error = false; session.receipt = "";
        const slowSetupMessage = `Still waiting for Google to confirm the ${context.year.replace("-", "–")} files. This can take a few minutes. Keep the Hub open and wait. If this request fails, reopen this year in the same workspace.`;
        showAnnualSetupStage(session, context, "Creating or reopening annual files. Keep the Hub open while Google connects them.", slowSetupMessage);
        let result;
        try { result = await client.call("runAnnualSetup", [context.year, answers]); }
        catch (error) {
          const bindingPending = "Google response tab not uniquely observed yet; retry this same run. No name was guessed.";
          if (error?.message !== bindingPending && error?.message !== `Error: ${bindingPending}`) throw error;
          assertSetupContext(context);
          showAnnualSetupStage(session, context, "Google is finishing the response connection. Reopening the same annual files…", slowSetupMessage);
          result = await client.call("runAnnualSetup", [context.year, answers]);
        }
        assertSetupContext(context);
        if (!result || result.success !== true || result.targetYear !== context.year) throw new Error("Google did not confirm setup for the selected year. Reconnect and reopen the same year before retrying.");
        saveSetupResults(result.hubHandoff);
        session.receipt = typeof result.readableReceipt === "string" ? result.readableReceipt : "";
        session.report = null;
        session.config = { ...approved, runKey: result.runKey || "", fileIds: result.fileIds, existing: true, engagementGoal: approvedGoal, goalSource: "This year’s saved setup" }; session.goal = approvedGoal;
        session.message = "All seven links are saved on this device. Choose Check connections to verify the year and file destinations.";
        if (context.mode === "rehearsal") session.message += " These private copies stay inactive. The main dashboard still shows the chapter’s active year.";
        say(session.message);
      } catch (error) { session.error = true; const deleted = progress.run.mode === "rehearsal" && /No item with the given ID could be found/i.test(error.message || "");
        session.message = deleted ? "Some of this year’s earlier practice files were permanently deleted. To start this practice year over, open Finish practice and choose Remove this practice run. Then set up the files again." : `${error.message || "Setup could not finish."} Setup may have created files: keep the same year and workspace when retrying. Sign in again if Google authorization expired.`; say(session.message, true); }
      finally { finish(); }
    });
    card.append(panel);
  }
  function annualWorkspaceScope() {
    return {
      sessionKey: `${selectedYear}:${selectedRunId}:${progress.run.mode}`,
      storageKey: `${annualRunKey()}:workspace-issue:${progress.run.mode}`,
      bundle: JSON.stringify(workspaceLinkFields.map(key => savedAnnualLinks[key] || ""))
    };
  }
  function annualWorkspaceIssue(scope = annualWorkspaceScope()) {
    const cached = annualSetupSessions.get(scope.sessionKey)?.workspaceIssue;
    if (cached?.bundle === scope.bundle) return cached.message;
    try {
      const saved = JSON.parse(localStorage.getItem(scope.storageKey));
      if (saved?.bundle === scope.bundle && typeof saved.message === "string" && saved.message.length <= 3500) return saved.message;
    } catch { /* Connection checks remain usable when browser storage is unavailable. */ }
    return "";
  }
  function setAnnualWorkspaceIssue(scope, message) {
    const session = annualSetupSessions.get(scope.sessionKey);
    const issue = {bundle: scope.bundle, message: message.slice(0, 3500)};
    try {
      if (message) localStorage.setItem(scope.storageKey, JSON.stringify(issue));
      else localStorage.removeItem(scope.storageKey);
      if (session) delete session.workspaceIssue;
    } catch { if (session) session.workspaceIssue = issue; }
  }
  function appendAnnualReadiness(card, step) {
    const client = googleClient(), scope = annualWorkspaceScope(), key = scope.sessionKey;
    if (!annualSetupSessions.has(key)) annualSetupSessions.set(key, {config: null, message: "", error: false, receipt: ""});
    const session = annualSetupSessions.get(key);
    if (step.id === "T02" && !savedAnnualLinks.pointsMaster) return;
    const panel = node("section", "transition-connected-setup transition-annual-readiness");
    panel.dataset.annualReadiness = "connections";
    let visibleReport = null, staleReport = "";
    if (session.report && session.reportContext) {
      try { assertSetupContext(session.reportContext); visibleReport = validateAnnualReadiness(session.report, {...readinessContext(session.config), ...(session.report.readScope === "retirement" ? {action: "stop"} : {})}); }
      catch {
        staleReport = "Check connections again to verify the current saved files.";
        if (statusLine.textContent === session.message) statusLine.textContent = "";
      }
    }
    const retired = visibleReport?.readScope === "retirement";
    const current = visibleReport?.readScope === "current";
    const nightly = visibleReport?.nightlyTidyUp;
    const nightlyControls = ["T02", "T03"].includes(step.id);
    const year = selectedYear.replace("-", "–"), purpose = runModeLabel(progress.run.mode);
    const heading = retired ? "Review this closed year" : current ? "Current-year event connections" : "Verify saved files";
    panel.append(node("h4", "", `${heading} · ${year} · ${purpose}`));
    const signedIn = client?.signedIn?.() ?? Boolean(session.config);
    const signIn = node("button", "primary-button", session.error && !signedIn ? "Sign in again" : "Sign in with chapter Google account"); signIn.type = "button";
    signIn.disabled = annualSetupPending || !client?.ready;
    signIn.hidden = signedIn && Boolean(session.config?.runKey) && !session.error;
    panel.append(node("p", "transition-control-help", signIn.hidden ? "Chapter Google account connected." : "Use Chrome’s ASME profile and sign in with asmeohiostate@gmail.com. Saved progress can differ by browser profile."));
    const importHelp = node("div", "transition-import-help");
    importHelp.append(node("strong", "", "Review each export"), node("p", "", "Check connections first. Confirm each export points to the correct source. Click a cell showing #REF! or another import error, then click Allow access if offered. Wait for the totals and check again. If the error remains, record Google’s message and ask the President for help."));
    const connectionCards = node("div", "transition-connection-cards");
    function result(card, passed, message) {
      const result = node("p", "transition-connection-result", annualSetupPending ? "Checking…" : message);
      result.dataset.state = annualSetupPending ? "pending" : passed ? "passed" : "unchecked";
      if (passed && !annualSetupPending) { const icon = node("span", "", "✓ "); icon.setAttribute("aria-hidden", "true"); result.prepend(icon); }
      card.append(result);
    }
    for (const [label, field] of [["Open Points Export", "pointsExport"], ["Open Budget Export", "budgetExport"]]) if (!retired && !current && savedAnnualLinks[field]) {
      const item = node("section", "transition-connection-card"); item.dataset.connection = field;
      item.append(resourceRow(savedAnnualLinks[field], label, visibleReport ? "Review the matching source and its output in Google Sheets." : "Saved link. Check the file destination before approving imports.", "sheet"));
      const checks = ["pointer", "output"].map(part => visibleReport?.checks.find(check => check.id === `${field}_${part}`));
      const passed = checks.every(check => check?.status === "passed");
      result(item, passed, passed ? "Connected — source and import output checked." : checks.some(check => check && check.status !== "passed") ? "Needs attention — open this export and review the cell’s error message." : "Not checked yet.");
      connectionCards.append(item);
    }
    const check = node("button", signIn.hidden ? "primary-button" : "secondary-button", "Check connections");
    check.type = "button";
    check.disabled = annualSetupPending || !client?.ready || !signedIn || !session.config?.runKey;
    const actionsRow = node("div", "transition-work-actions"); actionsRow.dataset.connectionActions = "true"; actionsRow.append(signIn, check); panel.append(actionsRow);
    const status = node("p", "transition-status", !client?.ready ? "Connected checks are unavailable. Use the manual setup fallback and compare the exact year and file destinations in Google before recording results." : staleReport || session.message);
    status.dataset.working = String(annualSetupPending);
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite"); status.classList.toggle("is-error", session.error); panel.append(status);
    const workspaceIssue = annualWorkspaceIssue(scope);
    if (!annualSetupPending && workspaceIssue && status.textContent !== workspaceIssue) panel.append(node("p", "transition-warning", workspaceIssue));
    if (visibleReport && !retired && !current && !annualSetupPending) panel.append(node("p", "", `Google found ${year} in the ${purpose} workspace and matched its saved file destinations.`));
    panel.append(connectionCards);
    if (!retired && !current) panel.append(importHelp);
    const eventCard = node("section", "transition-connection-card"); eventCard.dataset.connection = "eventUpdates";
    eventCard.append(node("h5", "", "Automatic event updates"), node("p", "", retired ? "Review the recorded connection for this closed year." : current ? "Keeps the attendance Form’s event choices up to date when Events changes." : "Required once for each new year. Keeps the attendance Form’s event choices up to date when Events changes."));
    const eventPassed = retired ? visibleReport.eventUpdates.status === "not_connected" && !visibleReport.eventUpdates.triggerUid && !visibleReport.eventUpdates.stopPending && visibleReport.checks.find(check => check.id === "event_updates")?.status === "passed" : ["installed", "observed"].includes(visibleReport?.eventUpdates.status);
    result(eventCard, eventPassed, eventPassed ? retired ? "Stopped for this retired year." : "Connected" : retired ? "Retirement needs attention — open controls to finish stopping updates." : visibleReport?.eventUpdates.status === "error" ? "Needs attention — review the Google event controls." : visibleReport ? "Not connected yet." : "Not checked yet.");
    // Keeps the button with its own status, above the auto-close section.
    const connectSlot = node("div"); eventCard.append(connectSlot);
    if (!visibleReport || annualSetupPending || annualDrafts.has(annualRunKey())) {
      const pendingControls = node("button", "secondary-button", retired ? "Stop automatic event updates" : "Connect automatic event updates");
      pendingControls.type = "button"; pendingControls.disabled = true; eventCard.append(pendingControls);
      eventCard.append(node("p", "transition-control-help", annualSetupPending ? "Wait for the current check to finish." : annualDrafts.has(annualRunKey()) ? "Save or discard unsaved link edits, then check connections." : "Verify this year’s saved files with Check connections to enable event updates."));
    }
    const practice = progress.run.mode === "rehearsal", nightlyMode = practice ? "Practice" : "Real handoff";
    const nightlyHelp = `Every night around 2 AM Eastern, Google closes check-in for any event whose date has passed and refreshes the check-in form’s event list (${practice ? "saved Practice drafts" : "saved Real handoff drafts and the chapter’s current year"}). It never changes points or opens new events. Turn it on once for ${nightlyMode}.`;
    if (nightlyControls) {
      eventCard.append(node("p", "", nightlyHelp));
      const nightlyResult = node("p", "transition-connection-result", `Auto-close past events: ${annualSetupPending ? "Checking…" : describeNightlyTidyUp(nightly)}`);
      nightlyResult.dataset.state = !annualSetupPending && nightly?.status === "ran" ? "passed" : "unchecked";
      eventCard.append(nightlyResult);
      if (!visibleReport || annualSetupPending || annualDrafts.has(annualRunKey())) {
        const setUpNightly = node("button", "secondary-button", "Turn on auto-close past events"); setUpNightly.type = "button"; setUpNightly.disabled = true;
        eventCard.append(setUpNightly);
      }
    }
    panel.append(eventCard);
    if (visibleReport && !annualSetupPending) {
      panel.append(node("h5", visibleReport.ready && !annualSetupPending ? "transition-connection-summary is-passed" : "transition-connection-summary", visibleReport.readScope === "retirement" ? "Retired-year connection status" : current ? "Current-year connection status" : visibleReport.ready ? "✓ Connections checked" : "Connections need attention"), node("p", "", `Checked ${reportTime(visibleReport.checkedAt)}. This does not approve launch or pass checklist reviews.`));
      const updates = visibleReport.eventUpdates;
      panel.append(node("p", "", updates.stopPending === true ? `${updates.detail || "Google removed the trigger; finish recording the stopped status."} Confirm the retired year here and choose Stop automatic event updates to finish its saved record.` : updates.status === "observed" ? `Automatic event edit delivered: ${reportTime(updates.lastObservedAt)}. Compare the Form choices after each approved event change.` : updates.status === "installed" ? "Automatic updates connected. Make a normal approved Events edit in Google Sheets, compare the Form choices, then check again to observe delivery." : updates.status === "error" ? `Automatic updates need attention: ${updates.detail || "Review the event list and retry."}` : visibleReport.readScope === "retirement" ? "Automatic event updates are stopped for this retired year." : "Automatic event updates are not connected yet."));
      panel.append(node("p", "", `Auto-close past events: ${describeNightlyTidyUp(nightly)}`));
      const observations = node("ul");
      for (const item of visibleReport.checks) {
        const row = node("li", "", `${item.label}: ${item.status === "passed" ? "Checked" : item.status === "action_needed" ? "Action needed" : "Needs fixing"}. ${item.detail}`);
        if (item.url) row.append(resourceRow(item.url, "Open this file", "Review the reported location."));
        observations.append(row);
      }
      const actions = node("ul");
      for (const item of visibleReport.checks.filter(item => item.status !== "passed")) {
        const row = node("li", "", `${item.label}: ${item.detail}`);
        if (item.url) row.append(resourceRow(item.url, "Open the reported file", "Follow the Google action, then check connections again."));
        actions.append(row);
      }
      if (actions.childElementCount) panel.append(actions);
      const limits = node("details", "transition-tools"); limits.append(node("summary", "", "Technical details and limits"), node("p", "", visibleReport.readyScope), node("p", "", updates.scope), observations);
      for (const limit of visibleReport.limits) limits.append(node("p", "", limit));
      panel.append(limits);
    }
    if (visibleReport && !annualSetupPending && !annualDrafts.has(annualRunKey())) {
      try {
        const controlsContext = {...readinessContext(session.config), configRevision: session.config.configRevision};
        const href = annualEventControlsUrl(window.ASME_HUB_CONFIG?.annualProvisioner?.url, controlsContext);
        const controls = node("div", "transition-event-controls");
        if (!retired && !current && !eventPassed) {
          const connectUpdates = node("button", "secondary-button", "Connect automatic event updates"); connectUpdates.type = "button";
          connectUpdates.addEventListener("click", () => changeUpdates("connect"));
          connectSlot.append(connectUpdates);
        }
        if (retired && visibleReport.eventUpdates.triggerUid) {
          const label = node("label", "transition-review-confirmation"), confirmation = node("input"); confirmation.type = "checkbox";
          label.append(confirmation, node("span", "", "I confirm stopping automatic event updates for this closed, noncurrent year."));
          const stopUpdates = node("button", "secondary-button", "Stop automatic event updates"); stopUpdates.type = "button"; stopUpdates.disabled = true;
          confirmation.addEventListener("change", () => { stopUpdates.disabled = !confirmation.checked; });
          stopUpdates.addEventListener("click", () => { if (confirmation.checked) return changeUpdates("stop", true); });
          controls.append(label, stopUpdates);
        }
        if (nightlyControls && nightly?.status === "not_set_up") {
          const enableNightly = node("button", "secondary-button", "Turn on auto-close past events"); enableNightly.type = "button";
          enableNightly.addEventListener("click", () => changeUpdates("nightly_enable")); controls.append(enableNightly);
        }
        if (nightlyControls && ["scheduled", "ran", "failed", "stop_pending"].includes(nightly?.status)) {
          const label = node("label", "transition-review-confirmation"), confirmation = node("input"); confirmation.type = "checkbox";
          label.append(confirmation, node("span", "", `I confirm turning off auto-close past events for all ${nightlyMode} workbooks.`));
          const stopNightly = node("button", "secondary-button", "Turn off auto-close past events"); stopNightly.type = "button"; stopNightly.disabled = true;
          confirmation.addEventListener("change", () => { stopNightly.disabled = !confirmation.checked; });
          stopNightly.addEventListener("click", () => { if (confirmation.checked) return changeUpdates("nightly_stop", true); });
          controls.append(label, stopNightly);
        }
        const fallback = node("details", "transition-tools"); fallback.append(node("summary", "", "Google sign-in or connection help"));
        const controlsLink = node("a", "text-button", "Open event update controls ↗");
        controlsLink.href = href; controlsLink.target = "_blank"; controlsLink.rel = "noopener noreferrer";
        controlsLink.setAttribute("aria-label", "Open event update controls"); controlsLink.dataset.eventControls = "true";
        controlsLink.addEventListener("click", event => {
          try {
            assertSetupContext(session.reportContext);
            if (!retired && annualWorkspaceIssue(scope)) throw Error("Check connections again before opening event controls.");
            validateAnnualReadiness(session.report, {...readinessContext(session.config), ...(retired ? {action: "stop"} : {})});
            if (annualDrafts.has(annualRunKey())) throw Error("Save or discard your link edits first.");
          }
          catch (error) { event.preventDefault(); say(error.message, true); session.report = null; render(); }
        });
        fallback.append(node("p", "", "If Google blocks embedded sign-in, open the fallback in Chrome’s ASME profile with only asmeohiostate@gmail.com signed in. Required Google permissions and import approvals remain in Google."), controlsLink);
        controls.append(fallback);
        eventCard.append(controls);
      } catch (error) { eventCard.append(node("p", "transition-warning", error.message)); }
    }
    if (step.id === "T05") {
      const retire = node("details", "transition-tools"); retire.append(node("summary", "", "Check a retired year’s event connection"), node("p", "", "For a closed, noncurrent year, check retirement status here, then explicitly confirm stopping its automatic updates. The Hub preserves annual records and launch settings."));
      const checkRetired = node("button", "secondary-button", "Check retired-year connection"); checkRetired.type = "button";
      checkRetired.disabled = check.disabled;
      checkRetired.addEventListener("click", () => operate(true));
      retire.append(checkRetired); panel.append(retire);
    }
    function describeNightlyTidyUp(record) {
      if (!record) return visibleReport ? "Ask the President to update the chapter’s Google setup." : "Not checked yet.";
      if (record.status === "not_set_up") return "Not set up.";
      if (record.status === "scheduled") return "Set up. Waiting for this workbook’s first run.";
      if (record.status === "stop_pending") return "Finish turning off the nightly schedule.";
      if (record.status === "error") return "The nightly schedule needs the President’s attention.";
      const time = new Intl.DateTimeFormat("en-US", {timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}).format(new Date(record.lastRunAt));
      const count = `closed ${record.closedEvents} past event${record.closedEvents === 1 ? "" : "s"}`;
      return record.status === "ran" ? `ran ${time} Eastern, ${count}.` : `ran ${time} Eastern, ${count}. Google could not finish. Ask the President to review the Points Master and Form.`;
    }
    function readinessContext(config) {
      return {year: selectedYear, mode: progress.run.mode, workspaceMode: config?.workspaceMode, runKey: config?.runKey, controlCenterId: config?.controlCenterId, rootFolderId: config?.rootFolderId, links: savedAnnualLinks};
    }
    function connectionFailure(error, retirement = false) {
      const reason = error.message || "Google could not verify the saved connections.";
      const missingRun = reason === "Google has no matching saved run for this workspace." || /Complete or reopen this year’s setup in the matching workspace first/.test(reason);
      // Ordinary reads on a retired Real handoff can require a different scope.
      const changedDraft = (step.id === "T02" || practice) && /Readiness setup requires this run’s unchanged inactive, noncurrent annual row|Completed annual (Config|Form binding|export pointer|budget dates) changed/.test(reason);
      const workspaceMismatch = !retirement && (error instanceof AnnualWorkspaceMismatch || missingRun || changedDraft);
      session.message = reason;
      if (workspaceMismatch) {
        const issue = missingRun ? `We couldn’t find a completed ${year} run in this ${purpose} workspace.` : `We couldn’t verify ${year} and its saved files in this ${purpose} workspace. ${reason}`;
        session.message = `${issue} Ask the President to confirm the workspace, then use Help and recovery → Reopen setup in Step 2 to reopen the correct year. Check connections again before continuing. Your answers stay in this checklist.`;
        setAnnualWorkspaceIssue(scope, session.message);
      }
      session.error = true;
      session.report = null;
      say(session.message, true);
    }
    const finish = () => { clearAnnualSetupStage(); annualSetupPending = false; renderAnnualConnections(); };
    signIn.addEventListener("click", async () => {
      if (annualSetupPending || !client?.ready) return;
      try {
        const context = captureSetupContext(); session.config = null; session.report = null; session.error = false; annualSetupPending = true;
        showAnnualSetupStage(session, context, "Complete Google sign-in in the popup, then wait for this year’s saved workspace.", "", ".transition-annual-readiness");
        await client.connect(); assertSetupContext(context);
        void refreshBackups();
        const config = await client.call("getAnnualSetupConfig", [context.year, context.mode]); assertSetupContext(context);
        if (config?.workspaceMode === "" && config.rootFolderId === "" && config.controlCenterId === "") throw Error(`The President needs to set up the ${runModeLabel(context.mode)} workspace once. Return to Step 2 and open Annual Setup.`);
        if (["production", "rehearsal"].includes(config?.workspaceMode) && config.workspaceMode !== context.mode) throw new AnnualWorkspaceMismatch("Google loaded a workspace for a different checklist purpose.");
        if (!config || config.workspaceMode !== context.mode || !/^[A-Za-z0-9_-]{20,200}$/.test(config.rootFolderId || "") || !/^[A-Za-z0-9_-]{20,200}$/.test(config.controlCenterId || "") || typeof config.configRevision !== "string" || !config.configRevision) throw Error(`Google did not load the approved ${purpose} workspace. Ask the President to confirm its settings, then sign in again.`);
        if (!validAnnualRunKey(config.runKey, context.year, config.controlCenterId, config.rootFolderId)) throw new AnnualWorkspaceMismatch("Google has no matching saved run for this workspace.");
        session.config = config;
        validateAnnualWorkspaceFiles(config.fileIds, readinessContext(config));
        session.message = "Choose Check connections to verify the year and saved file destinations in Google.";
      } catch (error) { connectionFailure(error); }
      finally { finish(); }
    });
    async function operate(retirement = false) {
      if (annualSetupPending || !client?.ready || !session.config?.runKey) return;
      try {
        if (annualDrafts.has(annualRunKey())) throw Error("Save or discard your unsaved link edits before checking connections. Your draft is preserved.");
        const context = captureSetupContext(), approved = {...session.config}, expected = {...readinessContext(approved), ...(retirement ? {action: "stop"} : {})};
        annualSetupPending = true; session.error = false; session.report = null;
        validateAnnualWorkspaceFiles(approved.fileIds, expected);
        const input = {year: context.year, mode: context.mode, expectedConfigRevision: approved.configRevision, expectedRunKey: approved.runKey, ...(retirement ? {action: "stop"} : {})};
        showAnnualSetupStage(session, context, "Checking the saved annual files and connections…", "Still checking these annual connections. Keep this checklist open and wait for the current request to finish.", ".transition-annual-readiness");
        const result = await client.call("checkAnnualReadiness", [input]); assertSetupContext(context);
        const report = validateAnnualReadiness(result, expected);
        session.report = report; session.reportContext = context;
        if (!retirement) setAnnualWorkspaceIssue(scope, "");
        session.message = report.readScope === "current" ? "Current-year event connections checked." : report.ready ? "Connections checked. Record your observations in the file review." : "Some connections need attention. Follow the reported Google action, then check again.";
        say(session.message);
      } catch (error) { connectionFailure(error, retirement); }
      finally { finish(); }
    }
    async function changeUpdates(action, confirmed = false) {
      if (annualSetupPending || !visibleReport || !session.config?.runKey) return;
      try {
        const context = captureSetupContext(), config = {...session.config};
        const expected = {...readinessContext(config), action};
        const assertCurrent = () => {
          assertSetupContext(context);
          if (annualDrafts.has(annualRunKey())) throw Error("Save or discard your unsaved link edits before changing the connection.");
          if (session.config !== config && (session.config?.configRevision !== config.configRevision || session.config?.runKey !== config.runKey)) throw Error("The workspace changed. Check connections again.");
        };
        const assertFreshReport = () => {
          assertCurrent();
          if (action !== "stop" && annualWorkspaceIssue(scope)) throw Error("Check connections again before changing event updates.");
          validateAnnualReadiness(visibleReport, expected);
        };
        assertFreshReport();
        annualSetupPending = true; session.error = false;
        const messages = {stop: "Stopping this closed year’s automatic event updates…", connect: "Connecting automatic event updates…", nightly_enable: "Turning on auto-close past events…", nightly_stop: "Turning off auto-close past events…"};
        showAnnualSetupStage(session, context, messages[action], "Google is still working. Keep this checklist open; check connections before retrying if the request stops.", ".transition-annual-readiness");
        const result = await runEmbeddedAnnualAction({url: window.ASME_HUB_CONFIG?.annualProvisioner?.url, context: {...expected, configRevision: config.configRevision}, action, confirmStop: confirmed, assertContext: assertCurrent, assertBeforeSend: assertFreshReport});
        assertCurrent(); const report = validateAnnualReadiness(result, expected);
        session.report = report; session.reportContext = context;
        const stopped = report.eventUpdates.status === "not_connected" && !report.eventUpdates.triggerUid && !report.eventUpdates.stopPending && report.checks.find(item => item.id === "event_updates")?.status === "passed";
        const nightlyStatus = report.nightlyTidyUp?.status;
        session.message = action === "nightly_enable" && ["scheduled", "ran", "failed"].includes(nightlyStatus) ? "Auto-close past events is on. Check connections after the next overnight run." : action === "nightly_stop" && nightlyStatus === "not_set_up" ? `Auto-close past events is off for ${nightlyMode}.` : action === "stop" && stopped ? "Automatic updates stopped for this closed year. Annual records were preserved." : action === "connect" && ["installed", "observed"].includes(report.eventUpdates.status) ? "Automatic event updates connected. Check delivery after your next approved Events edit." : "Google returned a result that still needs attention. Review the connection report.";
        say(session.message);
      } catch (error) { connectionFailure(error, action === "stop"); }
      finally { finish(); }
    }
    check.addEventListener("click", () => operate());
    if (step.id === "T02") card.append(panel);
    else {
      const connections = disclosure("Annual connections and event updates", "transition-tools", "annual-connections");
      connections.append(panel);
      card.append(connections);
    }
  }
  // Practice only: one confirmed action undoes a practice run in Google. The
  // checklist and its answers stay as the record of the practice.
  const practiceRemovals = new Map();
  function appendPracticeRemoval(card) {
    const client = googleClient(), key = annualRunKey(), year = selectedYear.replace("-", "–");
    if (!practiceRemovals.has(key)) practiceRemovals.set(key, { message: "", error: false, working: false });
    const removal = practiceRemovals.get(key);
    const section = disclosure("Remove this practice run", "transition-tools transition-practice-removal", "remove-practice");
    section.append(node("p", "", `When you no longer need the ${year} practice files, remove them here. Trashing the folder by hand leaves saved records behind, and a new ${year} practice run would then stop with an error. You can also use this if the folder is already in Trash.`));
    const effects = node("ul");
    for (const effect of [
      "Moves the practice folder and its files to Google Drive’s Trash, where Google keeps them for about 30 days.",
      "Turns off this run’s automatic event updates and closes its check-in form.",
      "Deletes its row from the Practice settings sheet and its saved setup records. Restoring the folder does not bring these back.",
      "Clears this checklist’s saved links. Your answers and notes stay.",
    ]) effects.append(node("li", "", effect));
    section.append(effects, node("p", "", "Real handoff files, other practice years and the live Hub are not changed."));
    const label = node("label", "transition-review-confirmation"), confirmation = node("input"); confirmation.type = "checkbox"; confirmation.disabled = annualSetupPending;
    label.append(confirmation, node("span", "", `I confirm removing the ${year} practice run and its files.`));
    const remove = node("button", "secondary-button", "Remove this practice run"); remove.type = "button"; remove.disabled = true;
    confirmation.addEventListener("change", () => { remove.disabled = !confirmation.checked || annualSetupPending || !client?.ready; });
    remove.addEventListener("click", () => { if (confirmation.checked) return removePractice(); });
    const status = node("p", "transition-status", client?.ready ? removal.message : "Google sign-in is not available here. Reload the Hub and try again.");
    status.dataset.working = String(removal.working);
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite"); status.classList.toggle("is-error", removal.error);
    section.append(label, remove, status);
    card.append(section);
    function show(message, working = false, error = false) {
      Object.assign(removal, { message, working, error });
      renderRemoval();
    }
    // The page is rebuilt for each update, so keep the latest message in view.
    function renderRemoval() {
      renderAnnualConnections();
      list.querySelector(".transition-practice-removal .transition-status")?.scrollIntoView?.({ block: "center" });
    }
    async function removePractice() {
      if (annualSetupPending || !client?.ready || progress.run.mode !== "rehearsal") return;
      let removed = false;
      try {
        if (annualDrafts.has(annualRunKey())) throw Error("Save or discard your unsaved link edits before removing this practice run.");
        const context = captureSetupContext(), links = { ...savedAnnualLinks }, assertCurrent = () => assertSetupContext(context);
        annualSetupPending = true;
        if (!client.signedIn()) {
          show("Complete Google sign-in in the popup with asmeohiostate@gmail.com.", true);
          await client.connect(); assertCurrent();
        }
        show("Finding this practice run in Google…", true);
        const config = await client.call("getAnnualSetupConfig", [context.year, context.mode]); assertCurrent();
        if (!config || config.workspaceMode !== "rehearsal") throw Error("Google did not return the Practice workspace. Nothing was removed.");
        if (!config.runKey) throw Error(`Google has no saved ${year} practice run. It may already be removed.`);
        if (!validAnnualRunKey(config.runKey, context.year, config.controlCenterId, config.rootFolderId) || !config.fileIds) throw Error("Google returned an incomplete practice run. Nothing was removed.");
        // An older checklist for this year must not remove a newer practice run.
        if (links.pointsMaster && !links.pointsMaster.includes(`/spreadsheets/d/${config.fileIds.pointsMaster}/`)) throw Error(`This checklist’s links belong to different ${year} practice files. Open the checklist for the run you want to remove. Nothing was removed.`);
        show("Removing this practice run. Keep the Hub open; this can take a minute.", true);
        const binding = { year: context.year, mode: context.mode, runKey: config.runKey, configRevision: config.configRevision, controlCenterId: config.controlCenterId, rootFolderId: config.rootFolderId };
        const result = validatePracticeRemoval(await runEmbeddedAnnualAction({ url: window.ASME_HUB_CONFIG?.annualProvisioner?.url, context: binding, action: "remove", confirmRemove: true, assertContext: assertCurrent, assertBeforeSend: assertCurrent }), binding);
        removed = true;
        annualSetupSessions.delete(`${context.year}:${context.runId}:${context.mode}`);
        clearAnnualLinks();
        const files = { trashed: "Its folder is in Google Drive’s Trash.", already_trashed: "Its folder was already in Trash.", missing: "Its folder was already permanently deleted." }[result.folder];
        Object.assign(removal, { error: false, message: `Practice run removed. ${files} To practice ${year} again, choose Start fresh checklist under Checklist options.` });
      } catch (error) {
        const reason = error.message || "Google could not confirm the removal.";
        Object.assign(removal, { error: true, message: removed ? `The practice run was removed in Google, but this checklist’s saved links could not be cleared: ${reason}` : reason });
      } finally {
        annualSetupPending = false; removal.working = false;
        say(removal.message, removal.error);
        renderRemoval();
      }
    }
  }
  // Practice Step 3: run the one-click self-test inside the Hub through a
  // hidden, message-gated Google frame. Polling updates only this panel, so
  // answer cards and note drafts elsewhere in the step are never rebuilt.
  const SELF_TEST_MINUTES = 20;
  const SELF_TEST_BUSY_TRIES = 5, SELF_TEST_BUSY_WAIT = 20000;
  // Checklist question → the self-test checks that must all pass to answer it.
  const SELF_TEST_COVERS = { V26: ["submit", "arrival"], V04: ["memberA", "memberB", "duplicate", "missing"], V03: ["responseTab"], V24: ["budget"] };
  // Results saved before checks carried ids are matched by their fixed labels.
  const SELF_TEST_LABEL_IDS = { "Five fictional check-ins submitted": "submit", "Five check-ins arrived in the response sheet": "arrival", "Member A has 13 points": "memberA", "Member B has 8 points": "memberB", "Duplicate check-in is in the review queue": "duplicate", "Missing profile is in the review queue": "missing", "Check-ins went only to the linked response tab": "responseTab" };
  function selfTestAnswers(last) {
    if (!last?.pass) return [];
    const passed = new Set(last.checks.filter(check => check.pass).map(check => check.id || SELF_TEST_LABEL_IDS[check.label]));
    return Object.keys(SELF_TEST_COVERS).filter(id => SELF_TEST_COVERS[id].every(check => passed.has(check)));
  }
  const selfTest = { channel: null, opening: false, ready: false, workspaceSaved: false, status: null, error: "", starting: false, pollTimer: null, retryTimer: null, busyTries: 0, clockTimer: null, seconds: 0, secondsAt: 0, panel: null };
  // First answer button per check, rebuilt on each render, so the panel can jump to a question.
  const answerFocus = new Map();
  function selfTestTime(seconds) {
    const minutes = Math.floor(seconds / 60), rest = seconds % 60;
    return minutes ? `${minutes} min ${String(rest).padStart(2, "0")} s` : `${rest} s`;
  }
  function closeSelfTest() {
    clearTimeout(selfTest.pollTimer); clearTimeout(selfTest.retryTimer); clearInterval(selfTest.clockTimer);
    selfTest.pollTimer = selfTest.retryTimer = selfTest.clockTimer = null; selfTest.busyTries = 0;
    selfTest.channel?.close();
    Object.assign(selfTest, { channel: null, opening: false, ready: false, starting: false });
  }
  function selfTestActive() { return Boolean(selfTest.status?.running || selfTest.status?.finishing); }
  function setSelfTestStatus(status) {
    selfTest.status = status; selfTest.error = "";
    // Credit only the run this checklist attempt started, once, after it fully
    // passed and cleaned up. A run started elsewhere is shown but not recorded.
    const last = status.last, mine = selfTestRunFor();
    if (last?.runId && last.runId === mine?.runId && !mine.recorded && !selfTestActive() && !status.cleanupPending &&
        selfTestRecordable(last) && recordSelfTestAnswers(last, mine.recheck)) {
      saveSelfTestRunFor({ ...mine, recorded: true });
    }
    clearTimeout(selfTest.pollTimer); selfTest.pollTimer = null;
    if (selfTestActive()) {
      selfTest.seconds = status.progress?.elapsedSeconds || 0; selfTest.secondsAt = Date.now();
      selfTest.pollTimer = setTimeout(pollSelfTest, 5000);
    }
    renderSelfTest();
  }
  function pollSelfTest() {
    const channel = selfTest.channel;
    if (!channel) return;
    channel.request("status").then(status => { if (selfTest.channel === channel) setSelfTestStatus(status); }).catch(error => {
      if (selfTest.channel !== channel) return;
      selfTest.error = error.message; renderSelfTest();
      selfTest.pollTimer = setTimeout(pollSelfTest, 10000);
    });
  }
  function openSelfTest() {
    if (selfTest.channel || selfTest.opening) return;
    selfTest.opening = true; selfTest.error = "";
    let channel;
    try { channel = openPracticeSelfTest({ url: window.ASME_HUB_CONFIG?.annualProvisioner?.url }); }
    catch (error) { selfTest.opening = false; selfTest.error = error.message; return; }
    selfTest.channel = channel;
    channel.ready.then(({ workspaceSaved, status }) => {
      if (selfTest.channel !== channel) return;
      Object.assign(selfTest, { opening: false, ready: true, workspaceSaved });
      setSelfTestStatus(status);
    }).catch(error => {
      if (selfTest.channel !== channel) return;
      closeSelfTest(); selfTest.error = error.message; renderSelfTest();
    });
  }
  function startSelfTest() {
    const channel = selfTest.channel;
    if (!channel || !selfTest.ready || selfTest.starting || selfTestActive()) return;
    clearTimeout(selfTest.retryTimer); selfTest.retryTimer = null;
    selfTest.starting = true; selfTest.error = ""; renderSelfTest();
    const attempt = selfTestRunKey();
    // Questions that already say "Check again" when the run starts are what
    // this run re-checks, so it may answer them. Later changes stay as they are.
    const recheck = Object.keys(SELF_TEST_COVERS).filter(id => checkOf(id) === "needs_recheck");
    channel.request("run").then(status => {
      if (status.progress?.runId) saveSelfTestRunFor({ runId: status.progress.runId, recorded: false, recheck }, attempt);
      if (selfTest.channel === channel) { selfTest.starting = false; selfTest.busyTries = 0; setSelfTestStatus(status); }
    }).catch(error => {
      if (selfTest.channel !== channel) return;
      selfTest.starting = false;
      // A checklist backup can hold Google for a few seconds. Nothing has
      // started yet when Google says it is busy, so trying again is safe.
      if (/setup is busy/i.test(error.message) && (selfTest.busyTries || 0) < SELF_TEST_BUSY_TRIES) {
        selfTest.busyTries = (selfTest.busyTries || 0) + 1;
        selfTest.retryTimer = setTimeout(() => { selfTest.retryTimer = null; if (selfTest.channel === channel) startSelfTest(); }, SELF_TEST_BUSY_WAIT);
        renderSelfTest(); return;
      }
      selfTest.busyTries = 0; selfTest.error = error.message; renderSelfTest();
    });
  }
  function selfTestRunKey() { return `asmeHubSelfTestRunV1:${selectedYear}:${selectedRunId}`; }
  function selfTestRunFor(key = selfTestRunKey()) {
    try { const saved = JSON.parse(localStorage.getItem(key) || "null"); return saved && typeof saved.runId === "string" ? saved : null; } catch { return null; }
  }
  function saveSelfTestRunFor(value, key = selfTestRunKey()) {
    const recheck = Array.isArray(value.recheck) ? value.recheck.filter(id => Object.hasOwn(SELF_TEST_COVERS, id)) : [];
    try { localStorage.setItem(key, JSON.stringify({ runId: value.runId, recorded: value.recorded === true, recheck })); } catch { /* Recording then needs a fresh run. */ }
  }
  function selfTestRecordable(last) {
    return last.pass && last.checks.length > 0 && last.checks.every(check => check.pass) && last.checks.some(check => (check.id || "") === "cleanup" && check.pass);
  }
  function recordSelfTestAnswers(last, recheck = []) {
    const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(last.at));
    const passed = last.checks.filter(check => check.pass).length;
    const checks = { ...progress.checks }, notes = { ...progress.notes };
    // Fill unanswered questions, and ones that said "Check again" when this
    // run started. A person's own answer is never replaced.
    const ids = selfTestAnswers(last).filter(id => checkOf(id) === "not_checked" || (checkOf(id) === "needs_recheck" && recheck.includes(id)));
    if (!ids.length) return true;
    for (const id of ids) {
      checks[id] = "passed";
      if (!notes[id]) notes[id] = `Automatic Practice check passed ${passed} of ${last.checks.length} on ${when}.`;
    }
    const saved = save(reconcileProgress({ ...progress, checks, notes }, TRANSITION_STEPS, TRANSITION_CHECKS, progress), undefined);
    if (saved) say("Recorded the automatic check in this checklist.");
    return saved;
  }
  function goToQuestion(id) {
    const target = answerFocus.get(id);
    if (!target) return;
    for (let parent = target.parentElement; parent; parent = parent.parentElement) if (parent.tagName === "DETAILS") parent.open = true;
    target.scrollIntoView?.({ behavior: "smooth", block: "center" });
    target.focus?.();
  }
  function renderSelfTest() {
    const panel = selfTest.panel;
    if (!panel?.isConnected) { clearInterval(selfTest.clockTimer); selfTest.clockTimer = null; return; }
    const body = panel.querySelector(".transition-self-test-body");
    body.replaceChildren();
    const status = node("p", "transition-self-test-status"); status.setAttribute("role", "status");
    const actions = node("div", "transition-work-actions");
    const run = node("button", "primary-button", selfTest.status?.last ? "Run the automatic check again" : "Run the automatic check"); run.type = "button";
    run.addEventListener("click", startSelfTest);
    const active = selfTestActive(), progressInfo = active ? selfTest.status.progress : null;
    run.disabled = !selfTest.ready || !selfTest.workspaceSaved || selfTest.starting || Boolean(selfTest.retryTimer) || active;
    actions.append(run);
    body.append(status);
    clearInterval(selfTest.clockTimer); selfTest.clockTimer = null;
    if (selfTest.error) {
      status.textContent = selfTest.error; status.dataset.error = "true";
      if (!selfTest.channel) {
        const retry = node("button", "secondary-button", "Try again"); retry.type = "button";
        retry.addEventListener("click", () => { selfTest.error = ""; openSelfTest(); renderSelfTest(); });
        actions.append(retry);
        const fallback = annualSetupPageUrl(selectedYear, "rehearsal");
        if (fallback) { const link = node("a", "text-button", "Open Annual Setup instead ↗"); link.href = fallback; link.target = "_blank"; link.rel = "noopener noreferrer"; actions.append(link); }
      }
    } else if (selfTest.opening) status.textContent = "Connecting to the chapter’s Google account…";
    else if (selfTest.retryTimer) status.textContent = "Google is finishing another chapter task. The check will start by itself in a moment.";
    else if (selfTest.starting) status.textContent = "Starting the automatic check…";
    else if (progressInfo) status.textContent = `Step ${progressInfo.stepNumber} of ${progressInfo.stepCount}: ${progressInfo.step}…${progressInfo.retry ? ` ${progressInfo.retry}` : ""}`;
    else if (active) status.textContent = "The automatic check is running.";
    else if (selfTest.ready && !selfTest.workspaceSaved) status.textContent = "Save the Practice workspace in Annual Setup first. Step 2 shows how.";
    else if (selfTest.status?.cleanupPending) status.textContent = "An earlier check needs cleanup. Run it again to retry the cleanup.";
    else if (selfTest.ready && !selfTest.status?.last) status.textContent = "No automatic check has run yet.";
    const recheck = Object.keys(SELF_TEST_COVERS).filter(id => checkOf(id) === "needs_recheck");
    if (recheck.length && !active && !selfTest.starting) {
      body.append(node("p", "transition-self-test-recheck", `${recheck.length === 1 ? "One answer this check covers says" : `${recheck.length} answers this check covers say`} Check again, usually because this checklist’s file links changed. Run the automatic check again to record ${recheck.length === 1 ? "it" : "them"}.`));
    }
    body.append(actions);
    if (progressInfo) {
      const clock = node("p", "transition-self-test-clock");
      const tick = () => {
        const seconds = selfTest.seconds + Math.max(0, Math.floor((Date.now() - selfTest.secondsAt) / 1000));
        clock.textContent = `Running for ${selfTestTime(seconds)}. ${seconds < SELF_TEST_MINUTES * 60 ? `It usually takes about ${SELF_TEST_MINUTES} minutes.` : "This is taking longer than usual. It will still finish and clean up."}`;
      };
      tick(); selfTest.clockTimer = setInterval(tick, 1000);
      body.append(clock, node("p", "transition-self-test-summary", `Checks finished so far: ${progressInfo.done.length} of ${progressInfo.checkCount}`), selfTestList(progressInfo.done));
      return;
    }
    const last = active ? null : selfTest.status?.last;
    if (!last) return;
    const passed = last.checks.filter(check => check.pass).length;
    const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(last.at));
    const summary = node("p", "transition-self-test-summary", `Last automatic check: ${last.pass ? "passed" : "failed"}, ${passed} of ${last.checks.length} checks passed · ${when} · took ${selfTestTime(last.elapsedSeconds)}`);
    summary.dataset.result = last.pass ? "passed" : "failed";
    body.append(summary);
    const scope = node("div", "transition-self-test-scope");
    scope.append(node("strong", "", "This test used temporary files."),
      node("p", "", `It didn’t verify the ${selectedYear.replace("-", "–")} exports. Open your Points and Budget exports in Step 2. If Sheets shows #REF!, confirm the source and choose Allow access, then check the totals.`));
    if (!ANNUAL_LINK_FIELDS.every(([key]) => savedAnnualLinks[key])) {
      const setup = node("button", "secondary-button", "Find this year’s files in Step 2");
      setup.type = "button";
      setup.addEventListener("click", () => go(1));
      scope.append(setup);
    }
    body.append(scope);
    const mine = selfTestRunFor(), ours = Boolean(mine && last.runId && mine.runId === last.runId);
    if (ours && mine.recorded && selfTestRecordable(last)) {
      const left = unchecked(TRANSITION_STEPS[currentIndex]);
      const next = node("div", "transition-self-test-next");
      next.append(node("p", "", `Recorded in the checklist. ${left.length ? `${left.length} more Step 3 ${left.length === 1 ? "question" : "questions"} to answer.` : "All Step 3 questions are answered. Confirm the exports before continuing."}`));
      if (left.length) {
        const go = node("button", "secondary-button", "Go to the next question"); go.type = "button";
        go.addEventListener("click", () => { const ids = new Set(left.map(check => check.id)); goToQuestion([...answerFocus.keys()].find(id => ids.has(id)) || left[0].id); });
        next.append(go);
      }
      body.append(next);
    } else if (last.pass && !ours) {
      body.append(node("p", "transition-control-help", "This result came from a run started outside this checklist, so it isn’t recorded here. Run the check from this checklist to record it."));
    }
    body.append(selfTestList(last.checks));
  }
  function selfTestList(checks) {
    const list = node("ul", "transition-self-test-checks");
    for (const check of checks) {
      const item = node("li", "");
      item.dataset.result = check.pass ? "passed" : "failed";
      const label = check.id === "readiness" ? "Temporary file connections" : check.label;
      item.append(node("strong", "", `${check.pass ? "✓ Passed" : "✗ Failed"}: ${label}.`), node("span", "", ` ${check.detail}`));
      list.append(item);
    }
    return list;
  }
  function selfTestPanel() {
    const panel = node("section", "transition-work-group transition-self-test"); panel.dataset.workGroup = "self-test";
    panel.append(
      node("h4", "", "Automatic Practice check"),
      node("p", "", `Google runs these checks on temporary Practice files and puts them in Trash afterward. It takes about ${SELF_TEST_MINUTES} minutes and keeps going if you close the Hub. Use your own Practice files for the access, event update and export checks below. If you edit events while it runs, the check-in form can take a few extra minutes to catch up.`),
      node("div", "transition-self-test-body")
    );
    selfTest.panel = panel;
    if (!selfTest.channel && !selfTest.opening && !selfTest.error) openSelfTest();
    Promise.resolve().then(renderSelfTest);
    return panel;
  }
  function resolvedGuideResources() {
    return guideResourceSnapshot && window.ASME_SHARED_RESOURCES?.resolve
      ? window.ASME_SHARED_RESOURCES.resolve(guideResourceSnapshot.defaults, guideResourceSnapshot.records, selectedYear, window.ASME_HUB_CONFIG?.dataSources?.[selectedYear] || {})
      : guideResources;
  }
  function appendWorkGroups(card, step) {
    const practice = progress.run.mode === "rehearsal";
    const urlFor = id => resolvedGuideResources().find(item => item.id === id)?.url;
    if (step.id === "T03") card.append(node("p", "transition-control-help", `${practice ? "Practice copies" : "Annual files"} · ${selectedYear.replace("-", "–")}. These buttons open this checklist’s files. Exports supply dashboard totals. ${practice ? "Practice does not change the active dashboard." : "The dashboard changes only after the real handoff is approved."}`));
    if (step.id === "T03" && practice) {
      card.append(selfTestPanel());
    }
    const groups = step.id === "T03" ? [
      { key: "attendance", title: "Attendance", ...(practice ? { lead: "The automatic check above covers check-in arrival, the response tab and points. Open Check by hand instead to use this checklist’s own Practice copies.", handCheck: true } : {}), text: practice ? "Start on the Points Master’s README tab. Try five sample check-ins in these private copies, then compare the Points Export. Use the form editor to check events and close intake." : "Start on the Points Master’s README tab. Add this year’s events, check the form editor’s event list, and compare the Points Export.", links: [["Open Points Master", savedAnnualLinks.pointsMaster], ["Open attendance form editor", savedAnnualLinks.attendanceFormEditor], ...(practice ? [["Open check-in form", savedAnnualLinks.attendanceFormRespondent]] : []), ["Open Points Export", savedAnnualLinks.pointsExport]], checks: ["V03", "V04", "V05", "V19", "V23", "V26"] },
      { key: "budget", title: "Budget", text: practice ? "The automatic check covers the sample totals in the Budget Tracker. In your own Practice Budget Export, check Budget_Public for the approved totals after following the Practice budget check in the walkthrough." : "Begin on the Budget Tracker’s Start Here tab. Confirm balances and the spending plan with the Treasurer, then compare the Budget Export.", links: [["Open Budget Tracker", savedAnnualLinks.budgetTracker], ["Open Budget Export", savedAnnualLinks.budgetExport]], checks: ["V06", "V12", "V13", "V24"] }
    ] : step.id === "T04" ? [
      { key: "events", title: "Check events", text: practice ? "Try the fictional preview, then return to Upcoming. Compare live event titles and descriptions with the public calendar before importing." : "Compare event titles, dates, times and locations across the Hub, website and newsletter. Check descriptions before importing.", links: [["Open calendar", () => urlFor("events-calendar") || "https://org.osu.edu/asme/calendar/"], ["Open Newsletter Builder", () => urlFor("newsletter-builder")]], hub: true, checks: ["V08", "V25"] },
      { key: "newsletter", title: "Preview newsletter", text: practice ? "Preview an unsent MOCK draft on a phone and computer." : "Update the draft and approved website changes. Preview on a phone and computer; get approval before sharing.", links: [["Open Newsletter Builder", () => urlFor("newsletter-builder")], ...(practice ? [] : [["Open website editor", () => urlFor("website-editor")]])], checks: ["V09", "V11", "V15"] },
      { key: "backups", title: "Save backups", text: practice ? "Restore and compare progress, private links and the newsletter draft." : "Save progress, private links and the editable newsletter draft. Restore in a separate profile and compare the original values.", links: [], checks: ["V22"], backup: true }
    ] : [];
    const targets = new Map();
    for (const group of groups) {
      const section = node("section", "transition-work-group"); section.dataset.workGroup = group.key;
      // Practice attendance: the automatic check is the default, so the manual
      // steps and file links sit in a remembered, closed-by-default drop-down.
      const hand = group.handCheck ? disclosure("Check by hand instead", "transition-tools transition-hand-check", `hand-${group.key}`) : null;
      if (hand) { section.append(node("h4", "", group.title), node("p", "", group.lead)); hand.append(node("p", "", group.text)); }
      else section.append(node("h4", "", group.title), node("p", "", group.text));
      const holder = hand || section;
      const actions = node("div", "transition-work-actions");
      const updates = [];
      for (const [label, source] of group.links) {
        const link = node("a", "secondary-button", label); link.target = "_blank"; link.rel = "noopener noreferrer";
        updates.push(() => {
          link.hidden = true;
          try {
            const url = new URL(typeof source === "function" ? source() : source);
            if (url.protocol !== "https:" || url.username || url.password) return;
            link.href = url.href; link.hidden = false;
          } catch { /* Missing links stay unavailable until supplied. */ }
        }); actions.append(link);
      }
      if (group.hub) {
        const hub = node("button", "secondary-button", "Open Hub events"); hub.type = "button";
        hub.addEventListener("click", () => { dialog.close(); window.location.hash = "events"; }); actions.prepend(hub);
      }
      if (group.backup) {
        const tools = node("button", "secondary-button", "Open backup tools"); tools.type = "button";
        tools.addEventListener("click", () => {
          $("transition-saved-tools").open = true; $("transition-progress-tools").open = true; annualTools.open = true;
          $("transition-saved-tools").scrollIntoView?.({ behavior: "smooth", block: "start" }); $("transition-export").focus();
        }); actions.append(tools);
      }
      holder.append(actions);
      const missing = node("p", "transition-control-help", step.id === "T03" ? "Your links are missing or incomplete. Finish setup in Step 2 or ask the President for help." : "Ask the President for the chapter’s links.");
      holder.append(missing);
      const returnToSetup = step.id === "T03" ? node("button", "secondary-button", "Go to Step 2: file setup") : null;
      if (returnToSetup) {
        returnToSetup.type = "button";
        returnToSetup.addEventListener("click", () => go(TRANSITION_STEPS.findIndex(entry => entry.id === "T02")));
        holder.append(returnToSetup);
      }
      if (hand) section.append(hand);
      const refresh = () => {
        updates.forEach(update => update());
        missing.hidden = Boolean(group.backup) || (step.id === "T03" ? [...actions.children].every(link => !link.hidden) : [...actions.children].some(link => !link.hidden));
        if (returnToSetup) returnToSetup.hidden = missing.hidden;
      };
      refresh(); workLinkRefreshers.push(refresh);
      const team = disclosure("", "transition-tools transition-team-checks", `team-${group.key}`, true);
      const entry = { section, team, checks: group.checks };
      for (const id of group.checks) targets.set(id, entry);
      card.append(section);
    }
    return targets;
  }
  function appendStepResources(resources, step) {
    resources.replaceChildren();
    const references = resolvedGuideResources();
    for (const id of guideResourceIds[step.id] || []) {
      if (step.id === "T01" && savedAnnualLinks[id === "handoff-checklist" ? "checklistUrl" : "handoffUrl"]) continue;
      const reference = references.find(item => item.id === id);
      if (!reference || typeof reference.url !== "string") continue;
      try {
        const url = new URL(reference.url);
        if (url.protocol === "https:" && !url.username && !url.password) resources.append(resourceRow(url.href, id === "handoff-checklist" ? "Handoff instructions" : reference.title || id, step.id === "T01" ? "Ask the President for your year’s filled checklist here." : "Open the normal chapter editor with your authorized account."));
      } catch { /* Malformed references never become guide links. */ }
    }
    const help = node("details", "transition-maintainer-resources");
    help.append(node("summary", "", "More help for this step"));
    appendGuideLinks(help, step, true);
    if (step.id === "T03" && progress.run.mode === "rehearsal") {
      const [filename, title] = budgetPracticeGuide;
      help.append(resourceRow(`https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/${filename}`, title, "Follow the Practice-only plan, transaction and comparison procedure.", "guide"));
    }
    if (step.id === "T01") help.append(resourceRow("https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/maintainers/private-run-checklist-template.md", "Current five-step checklist template", "The President copies and fills this for your chosen year. An empty template does not supply copied tools or approvals.", "guide"));
    if (step.id === "T04") {
      resources.append(resourceRow("https://org.osu.edu/asme/calendar/", "Public Events Calendar", "Use the generated event list’s Upcoming dates button. The embedded Google calendar below it is a separate live view."));
      if (progress.run.mode === "rehearsal") help.append(resourceRow("https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/maintainers/recovery-practice.md", "Backup and restore practice — exact steps", "Download and restore Hub progress, separate private links and editable newsletter draft in a separate browser profile.", "guide"));
    }
    if (step.id === "T02") {
      const setupUrl = annualSetupPageUrl(selectedYear, progress.run.mode);
      if (setupUrl) help.append(resourceRow(setupUrl, "Open Annual Setup — manual fallback", "First choose Chrome’s ASME profile and confirm asmeohiostate@gmail.com is the only Google account signed in. Select this checklist’s year, then answer its questions and copy the setup results."));
      help.append(resourceRow("https://github.com/ASME-OSU/ASME-HUB/blob/main/integrations/apps-script/transition-simple/README.md", "Annual setup screen installation", "Install the setup screen once, then create each year from its form.", "guide"));
    }
    // Officers use the provisioner's annual copies rather than copying working files.
    if (step.id === "T02" && progress.run.mode === "rehearsal") {
      // Only saved, validated references appear as actions. They never alter Google permissions.
      if (savedAnnualLinks.controlCenterUrl) resources.append(resourceRow(savedAnnualLinks.controlCenterUrl, "Open copied Control Center", "Compare this run’s provisioner-created inactive row with its private summary.", "sheet"));
      if (savedAnnualLinks.scriptProjectUrl) resources.append(resourceRow(savedAnnualLinks.scriptProjectUrl, "Open Annual Provisioner project", "Editor option: run provisionReviewedAnnualYear with the chosen year, or use the installed setup screen."));
    }
    const missingLinks = [];
    for (const [key, title, stepId] of PRIVATE_RECORD_FIELDS.filter(([key, , id]) => id === step.id && privateRecordApplies(key))) {
      if (savedAnnualLinks[key]) resources.append(resourceRow(savedAnnualLinks[key], privateRecordTitle(key, title), "Check that this is the right year and you can open it."));
      else if (key !== "receiptUrl" && !(progress.run.mode === "rehearsal" && key === "acceptanceUrl")) missingLinks.push(privateRecordTitle(key, title));
    }
    const annualResources = step.id === "T02" ? ANNUAL_LINK_FIELDS.map(([key,title]) => [key,title]) : step.id === "T03" ? [["pointsMaster", "Copied Points Master → README"], ["attendanceFormEditor", "Copied Form editor"], ["attendanceFormRespondent", progress.run.mode === "production" ? "Attendance check-in link" : "Respondent test link"], ["pointsExport", "Copied Points Export"], ["budgetTracker", "Copied Budget Tracker → Start Here"], ["budgetExport", "Copied Budget Export"]] : [];
    for (const [key, title] of annualResources) {
      if (savedAnnualLinks[key]) resources.append(resourceRow(savedAnnualLinks[key], title, "Your saved copy for this year.", "sheet"));
      else missingLinks.push(title);
    }
    if (missingLinks.length) {
      resources.append(node("p", "transition-warning", step.id === "T03" ? "Some files are missing. Finish setup in Step 2, or ask the President for help." : "Some links are missing. Ask the President for help; see More help below."));
      help.append(node("p", "transition-warning", `Missing for this checklist: ${missingLinks.join("; ")}. Ask the President for these links and records. Leave affected reviews Blocked until supplied.`));
    }
    const seen = new Set();
    for (const parent of [resources, help]) for (const row of [...parent.children]) {
      const link = row.querySelector?.("a");
      if (!link?.href) continue;
      if (seen.has(link.href)) row.remove(); else seen.add(link.href);
    }
    if (help.childElementCount > 1) resources.append(help);
    if (resources.childElementCount) resources.prepend(node("h4", "", "Links and resources"));
    resources.hidden = !resources.childElementCount;
  }
  function render() {
    answerFocus.clear();
    workLinkRefreshers.length = 0;
    stepAnnualMessage = null;
    renderBackups();
    $("transition-export").disabled = unreadableProgress;
    $("transition-reset").disabled = unreadableProgress || unreadableAnnualLinks;
    $("transition-reset-confirmation").hidden = true;
    const step = TRANSITION_STEPS[currentIndex];
    const summary = progressSummary(progress, TRANSITION_STEPS, TRANSITION_CHECKS);
    const completed = summary.completedSteps;
    populateRuns();
    $("transition-run-context").textContent = `Your progress: ${progress.run.name} · ${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}.`;
    $("transition-saved-tools-context").textContent = `These tools belong to ${progress.run.name} · ${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}. They use the same checklist selected above.`;
    $("transition-run-id").textContent = `Checklist identifier: ${progress.run.id}`;
    $("transition-run-mode").value = purposeChosen ? progress.run.mode : "";
    const started = activeSetupRunId === selectedRunId;
    $("transition-setup-fields").hidden = started;
    $("transition-setup-ready").hidden = !started;
    $("transition-ready-context").textContent = `${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}`;
    const resume = matchingRun(progress.run.mode) || (observedLegacyRaw ? progress.run : null);
    const choice = `${selectedYear.replace("-", "–")} · ${runModeLabel(progress.run.mode)}`;
    const action = resume && statusOf("T01") === "complete" ? "Resume saved progress" : "Check access";
    $("transition-start-continue").textContent = purposeChosen ? `${action} for ${choice}` : "Check access";
    $("transition-start-context").textContent = resume ? `Saved in this Chrome profile for ${choice}.` : "Progress will be saved in this browser profile.";
    $("transition-readiness").textContent = annualWorkspaceIssue() || (progress.run.mode === "rehearsal" ? summary.rehearsal.reason : summary.launch.eligible ? "The required handoff reviews are recorded. Obtain the President’s launch approval before switching the year." : `Officer handoff: ${summary.launch.missing.length} setup steps and ${summary.launch.unchecked.length} reviews remain. Follow the steps below; record any access problem or error and ask the President for help.`);
    $("transition-step-picker").replaceChildren(...TRANSITION_STEPS.map(entry => new Option(`${entry.id} · ${stepTitle(entry)} · ${statusLabels[statusOf(entry.id)]}`, entry.id)));
    $("transition-step-picker").value = step.id;
    const current = window.ASME_HUB_CONFIG?.currentAcademicYear || "2026-2027";
    currentSummary.textContent = `Current Hub reference · ${current.replace("-", "–")}`;
    annualSummary.textContent = `Saved links · ${selectedYear.replace("-", "–")}`;
    annualSettings.textContent = "Compare saved links with setup summary";
    $("transition-active-year").textContent = current.replace("-", "–");
    $("transition-guide-year").textContent = selectedYear.replace("-", "–");
    const modeBadge = $("transition-guide-mode");
    if (modeBadge) { modeBadge.hidden = !purposeChosen; modeBadge.textContent = runModeLabel(progress.run?.mode); modeBadge.dataset.mode = progress.run?.mode || ""; }
    $("transition-change-year").hidden = currentIndex === 0;
    $("transition-saved-at").textContent = progress.savedAt ? new Date(progress.savedAt).toLocaleString() : "Never";
    $("transition-position").textContent = `Step ${currentIndex + 1} of ${TRANSITION_STEPS.length} · ${stepTitle(TRANSITION_STEPS[currentIndex])}`;
    $("transition-completion").textContent = `${completed} of ${TRANSITION_STEPS.length} steps done`;
    const meter = $("transition-progress");
    meter.max = summary.totalItems;
    meter.value = summary.completedItems;
    meter.setAttribute("aria-label", `Checklist progress: ${summary.completedItems} of ${summary.totalItems} tasks complete`);
    meter.setAttribute("aria-valuetext", `${summary.checkCounts.passed} of ${summary.totalChecks} reviews passed; ${summary.completedSteps} of ${TRANSITION_STEPS.length} steps complete`);
    $("transition-progress-help").textContent = "Saved automatically on this device.";
    // Labelled step tracker: done / current / blocked / upcoming, each one opens its step.
    const stepper = $("transition-stepper");
    if (stepper) {
      const shortTitles = { T01: "Choose year", T02: "Set up files", T03: "Attendance & budget", T04: "Calendar & messages", T05: progress.run.mode === "rehearsal" ? "Finish practice" : "Approve & start" };
      stepper.replaceChildren(...TRANSITION_STEPS.map((entry, index) => {
        const status = statusOf(entry.id);
        const done = status === "complete" || (entry.launch && progress.run.mode === "rehearsal" && summary.rehearsal.eligible);
        const state = index === currentIndex ? "current" : done ? "done" : ["blocked", "failed"].includes(status) ? "blocked" : "upcoming";
        const item = node("li", "transition-stepper-item"); item.dataset.state = state; item.dataset.done = String(done);
        const jump = node("button", "transition-stepper-button"); jump.type = "button";
        jump.setAttribute("aria-label", `Step ${index + 1}: ${shortTitles[entry.id]} — ${done ? "done" : state === "blocked" ? "needs attention" : state === "current" ? "current step" : "not done yet"}`);
        if (index === currentIndex) jump.setAttribute("aria-current", "step");
        const marker = node("span", "transition-stepper-marker", done ? "✓" : state === "blocked" ? "!" : String(index + 1)); marker.setAttribute("aria-hidden", "true");
        jump.append(marker, node("span", "transition-stepper-label", shortTitles[entry.id]));
        jump.addEventListener("click", () => { if (index !== currentIndex && !annualSetupPending) go(index); });
        item.append(jump);
        return item;
      }));
    }
    $("transition-summary").hidden = true;
    $("transition-readiness").hidden = true;
    $("transition-summary").textContent = `${progress.run.mode === "rehearsal" ? "Private rehearsal" : "Officer handoff"}: ${completed} of ${TRANSITION_STEPS.length} steps ${progress.run.mode === "rehearsal" ? "finished (including the activation skip when practice is complete)" : "complete"}. ${progress.run.mode === "rehearsal" ? "Cleanup" : "Records and access review"}: ${checkLabels[checkOf("V16")]}. ${progress.run.mode === "rehearsal" ? "Practice results" : "Incoming acceptance"}: ${checkLabels[checkOf("V17")]}. ${summary.stepCounts.blocked || summary.stepCounts.failed ? "Open the unfinished steps to resolve their blockers." : "Results are saved on this device."}`;
    const launchMeter = $("transition-launch-progress");
    launchMeter.max = summary.totalItems;
    launchMeter.value = summary.completedItems;
    const shortYear = selectedYear.replace(/-(\d{2})(\d{2})$/, "–$2");
    const runLabel = progress.run.mode === "rehearsal" ? "Practice run" : "Real handoff";
    $("transition-launch-summary").textContent = !purposeChosen ? `${shortYear} · Not started yet` : `${runLabel} for ${shortYear} · ${summary.completedItems} of ${summary.totalItems} tasks done`;
    // One link editor stays at the bottom for the currently selected checklist.
    for (const label of annualLabels.values()) annualForm.append(label);
    for (const label of mockLabels.values()) { label.hidden = progress.run.mode !== "rehearsal"; annualForm.append(label); }
    for (const [key, title] of PRIVATE_RECORD_FIELDS) {
      const { label, heading, help } = recordLabels.get(key);
      label.hidden = !privateRecordApplies(key);
      heading.textContent = privateRecordTitle(key, title);
      help.textContent = privateRecordDescription(key);
      recordInputs.get(key).setAttribute("aria-label", privateRecordTitle(key, title));
    }
    annualTools.append(annualMessage);
    annualActions.prepend(annualSave);
    annualSettings.hidden = step.id === "T02";
    yearSetup.hidden = false;
    setupHome.append(setupOptions);
    setupOptions.append(moreOptions);
    // Rescue persistent forms before replacing a step that contains their help drawer.
    dialog.querySelector(".transition-dialog-body").append($("transition-saved-tools"));
    list.replaceChildren();
    const card = node("article", "transition-step");
    card.id = `transition-${step.id}`;
    const step2Help = step.id === "T02" ? disclosure("Help and recovery", "transition-tools transition-step2-help", "step2-help") : null;
    const heading = node("div", "transition-step-heading");
    const identity = node("div", "transition-step-identity");
    const badge = node("span", "transition-step-badge");
    badge.setAttribute("aria-hidden", "true");
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const iconUse = document.createElementNS("http://www.w3.org/2000/svg", "use");
    iconUse.setAttribute("href", `#icon-${["calendar", "download", "chart", "mail", "handoff"][currentIndex]}`);
    icon.append(iconUse); badge.append(icon); identity.append(badge);
    const title = node("div", "transition-step-title");
    title.append(node("h3", "", stepTitle(step)));
    identity.append(title);
    // A step is only marked complete when saved, but show that work has started.
    const workStarted = statusOf(step.id) === "not_started" && (
      checksFor(step).some(check => checkApplies(check, progress.run.mode) && checkOf(check.id) !== "not_checked") ||
      (step.id === "T02" && ANNUAL_LINK_FIELDS.every(([key]) => savedAnnualLinks[key])));
    const pillState = workStarted ? "in_progress" : statusOf(step.id);
    const pill = node("span", "transition-step-state", step.launch && progress.run.mode === "rehearsal" && summary.rehearsal.eligible ? "Practice complete" : statusLabels[pillState]);
    pill.dataset.state = pillState;
    heading.append(identity, pill);
    card.append(heading);
    if (step.id === "T01" && activeSetupRunId !== selectedRunId) {
      const start = node("section", "transition-start-here");
      start.append(node("h4", "", "Start here"), node("p", "", "This guide walks the President through setting up next year’s files and handing over the chapter, one step at a time."));
      const guide = node("a", "", "Read the 1-page guide");
      guide.href = "https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/president-quick-start.md";
      guide.target = "_blank";
      guide.rel = "noopener";
      const guideLine = node("p");
      guideLine.append(guide);
      start.append(guideLine);
      const points = node("ul");
      for (const text of [
        "Use Chrome’s ASME profile on a laptop. Sign in only as asmeohiostate@gmail.com.",
        "New to this? Choose Practice first. It uses separate test copies.",
        "Progress saves in this browser profile. In a different profile, choose the same year and purpose and restore your Google backup.",
        "Each question tells you how to check it. If you’re stuck, choose Need help and add a note.",
      ]) points.append(node("li", "", text));
      start.append(points);
      const choices = node("div", "transition-setup-choices");
      choices.append(start, setupOptions);
      card.append(choices);
    } else if (step.id === "T01") card.append(setupOptions);
    const preparing = step.id === "T01" && activeSetupRunId !== selectedRunId;
    $("transition-navigation").hidden = step.id === "T01";
    $("transition-saved-tools").hidden = step.id === "T01";
    const hasAnnualFiles = ANNUAL_LINK_FIELDS.every(([key]) => savedAnnualLinks[key]);
    const officerCopy = TRANSITION_OFFICER_COPY[step.id];
    const intro = node("p", "transition-step-intro", progress.run.mode === "rehearsal" ? officerCopy.practiceIntro || officerCopy.intro : officerCopy.intro); intro.hidden = preparing || (step.id === "T02" && hasAnnualFiles); card.append(intro);

    const shortActions = progress.run.mode === "rehearsal" ? officerCopy.practice || officerCopy.actions : officerCopy.actions;
    if (shortActions.length && !["T03", "T04"].includes(step.id)) {
      const actions = node("ol", "transition-short-actions"); actions.hidden = preparing;
      for (const action of shortActions) actions.append(node("li", "", action));
      card.append(actions);
    }
    const detail = disclosure(step.id === "T01" ? "Help, notes and saved progress" : step.id === "T03" && progress.run.mode === "rehearsal" ? "Practice instructions" : "Detailed instructions & troubleshooting", "transition-tools transition-detailed-help", "instructions");
    if (step.id === "T01" && !preparing) detail.append(moreOptions);
    detail.append(node("p", "transition-owner", `Team: ${step.roles.map(role => roleLabels[role] || role).join(", ")}.`));
    detail.append(node("p", "", `Before this step: ${step.needs.length ? step.needs.map(id => stepTitle(byId.get(id))).join("; ") : "Nothing else needed"}.`));
    appendGlossary(detail, step);
    detail.append(node("h4", "", "Full instructions"));
    const procedure = node("ol", "transition-procedure");
    for (const action of instructionsFor(step)) procedure.append(node("li", "", action));
    detail.append(procedure);
    if (step.id === "T05") {
      const remainingSteps = TRANSITION_STEPS.filter(entry => !entry.launch && statusOf(entry.id) !== "complete");
      const remainingChecks = TRANSITION_CHECKS.filter(check => checkApplies(check, progress.run.mode) && checkOf(check.id) !== "passed");
      const remainingGroups = [];
      if (remainingSteps.length) remainingGroups.push(`${remainingSteps.length} earlier ${remainingSteps.length === 1 ? "step" : "steps"}`);
      if (remainingChecks.length) remainingGroups.push(`${remainingChecks.length} ${remainingChecks.length === 1 ? "check" : "checks"}`);
      const remainingMessage = `${remainingGroups.join(" and ")} ${remainingSteps.length + remainingChecks.length === 1 ? "remains" : "remain"}.`;
      const ready = node("section", "transition-final-summary");
      const blocked = !summary.finished && progress.run.mode === "production" && annualWorkspaceIssue();
      ready.append(node("h4", "", blocked ? "Verify the saved files before launch" : summary.finished ? (progress.run.mode === "rehearsal" ? "Practice complete" : "Handoff recorded") : remainingSteps.length || remainingChecks.length ? "Finish remaining items" : progress.run.mode === "rehearsal" ? "Ready for final confirmation" : "Ready to switch on the new year"));
      ready.append(node("p", "", blocked || (summary.finished ? "Your results are saved on this device." : remainingGroups.length ? remainingMessage : progress.run.mode === "rehearsal" ? "Finish practice below. No real year will be started." : "When the time you agreed comes, follow “Switch on the new year” below.")));
      if (remainingSteps.length) {
        const next = node("button", "secondary-button", "Go to next unfinished step"); next.type = "button";
        next.addEventListener("click", () => go(TRANSITION_STEPS.indexOf(remainingSteps[0]))); ready.append(next);
      }
      card.append(ready);
      const outstanding = disclosure("See remaining items", "transition-pending-reviews transition-tools", "remaining");
      outstanding.append(node("h4", "", "Reviews still needed"));
      for (const entry of TRANSITION_STEPS) {
        const pending = TRANSITION_CHECKS.filter(check => check.step === entry.id && checkApplies(check, progress.run.mode) && checkOf(check.id) !== "passed");
        if (!pending.length && (entry.launch || statusOf(entry.id) === "complete")) continue;
        const group = node("section", "transition-pending-group");
        group.dataset.step = entry.id;
        group.append(node("h5", "", stepTitle(entry)));
        const reviews = node("ul");
        for (const review of pending) reviews.append(node("li", "", `${questionFor(review)}${ownerFor(review) ? ` (${ownerFor(review)})` : ""}`));
        if (reviews.childElementCount) group.append(reviews);
        if (!entry.launch && statusOf(entry.id) !== "complete") group.append(node("p", "", "Record the step result after its tasks and reviews."));
        const jump = node("button", "secondary-button", `Review ${stepTitle(entry)}`);
        jump.type = "button";
        jump.addEventListener("click", () => go(TRANSITION_STEPS.indexOf(entry)));
        group.append(jump);
        outstanding.append(group);
      }
      if (remainingSteps.length || remainingChecks.length) card.append(outstanding);
    }
    if (step.id === "T02") {
      if (hasAnnualFiles && annualSetupStage?.panelSelector !== ".transition-connected-setup") {
        const again = disclosure("Reopen setup", "transition-tools", "reopen-setup");
        appendConnectedSetup(again); step2Help.append(again);
      } else appendConnectedSetup(card);
      const fallback = node("details", "transition-tools");
      fallback.append(node("summary", "", "Manual fallback: open Annual Setup and paste results"));
      const transfer = node("form", "transition-setup-transfer");
      transfer.append(node("h4", "", "Bring your new links into the Hub"), node("p", "", "If connected setup is unavailable, open Annual Setup under More help for this step. Choose Copy setup results, paste here and save. This saves links, not completed checks."));
      const paste = node("textarea"); paste.setAttribute("aria-label", "Paste setup results"); paste.placeholder = "Paste the results copied from Annual Setup";
      const submit = node("button", "secondary-button", "Save setup results"); submit.type = "submit"; submit.disabled = annualSetupPending;
      transfer.append(paste, submit);
      transfer.addEventListener("submit", event => {
        event.preventDefault();
        if (annualSetupPending) { say("Wait for the current setup request before importing results.", true); return; }
        try { saveSetupResults(paste.value); }
        catch (error) { say(`Could not save setup results: ${error.message}`, true); }
      });
      fallback.append(transfer); detail.append(fallback);
    }
    if (["T02", "T03", "T05"].includes(step.id)) appendAnnualReadiness(card, step);
    appendRecovery(detail, step);
    appendTestCases(detail, step);
    const resources = node("section", "transition-resources");
    resources.id = "transition-step-resources";
    const workTargets = appendWorkGroups(card, step);
    appendStepResources(resources, step);
    if (preparing) resources.hidden = true;
    if (step.id === "T02") {
      const files = node("section", "transition-step2-files"); files.hidden = !hasAnnualFiles;
      files.append(node("h4", "", "Open files for review"));
      const fileLinks = node("div", "transition-review-files");
      const [start, end] = selectedYear.split("-");
      const destinations = [
        ["pointsMaster", "Points Master", `Config → B3 should show ${start}-${end.slice(-2)}. B7 names the response tab.`],
        ["attendanceFormEditor", "Attendance Form", `Responses → View in Sheets should open the ${start}–${end} Points Master.`],
        ["budgetTracker", "Budget Tracker", `Setup & Lists → B4 and B5 should show August 1, ${start} and July 31, ${end}.`],
        ["controlCenterUrl", "Control Center", `Hub_Settings_Public → find ${selectedYear} in column A. Check the goal and file links on that row.`],
      ];
      for (const [key, title, instruction] of destinations) {
        const href = savedAnnualLinks[key] || (key === "controlCenterUrl" && progress.run.mode === "production" && $("transition-control-center")?.href);
        if (!href) continue;
        const row = node("div");
        const link = node("a", "secondary-button", `${title} ↗`);
        link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
        row.append(link, node("p", "transition-control-help", instruction));
        fileLinks.append(row);
      }
      files.append(fileLinks); card.append(files);
      const allFiles = disclosure("All saved files and reference links", "transition-tools transition-files", "files");
      allFiles.append(resources); step2Help.append(allFiles);
    } else if (["T03", "T04", "T05"].includes(step.id)) {
      if (step.id === "T05" && progress.run.mode === "rehearsal") appendPracticeRemoval(card);
      const extra = disclosure(step.id === "T05" ? "Supporting records and help" : "More links and help", "transition-tools", "extra-links"); extra.append(resources); card.append(extra);
    } else if (step.id === "T01") detail.append(resources);
    else card.append(resources);
    if (stepLinks[step.id] || step.id === "T02") {
      const panel = node("details", "transition-inline-links");
      panel.append(node("summary", "", "Optional: edit or restore links manually"));
      panel.append(node("p", "", "Use this only to correct a saved link or restore a links backup. Connected setup above saves the seven tool links automatically. Saving links does not complete a review."));
      const editLinks = node("button", "secondary-button", "Edit saved links");
      editLinks.type = "button";
      editLinks.addEventListener("click", () => {
        $("transition-saved-tools").open = true;
        annualTools.open = true;
        annualTools.scrollIntoView?.({ behavior: "smooth", block: "start" });
        annualInputs.get("pointsMaster").focus();
      });
      panel.append(editLinks);
      const action = node("button", "secondary-button", step.id === "T02" ? "Compare saved links with setup summary" : "Save private link list on this device");
      if (step.id === "T02") {
        action.type = "button";
        action.addEventListener("click", prepareAnnualSettings);
        panel.append(node("p", "", progress.run.mode === "rehearsal" ? "Open this checklist’s private copied Control Center from Saved links. Compare its inactive row with the setup summary, then record the settings review from the actual Google values." : "Open the Control Center linked in your setup summary. Compare your year’s actual row with the summary before recording the settings review. This action saves the supplied links on this device and does not change Google."));
      } else { action.type = "submit"; action.setAttribute("form", annualForm.id); }

      stepAnnualMessage = node("p", "transition-status", annualMessage.textContent);
      stepAnnualMessage.setAttribute("role", "status");
      stepAnnualMessage.setAttribute("aria-live", "polite");
      panel.append(action, stepAnnualMessage);
      detail.append(panel);
    }
    if (step.id === "T02") appendSetupComparison(detail);
    const confirmation = node("section", "transition-confirmation");
    confirmation.hidden = preparing || (step.id === "T02" && !hasAnnualFiles);
    card.append(confirmation);
    confirmation.append(node("h4", "", step.id === "T01" ? "Confirm access before setting up files" : step.id === "T02" ? "Confirm your file review" : checksFor(step).some(check => checkApplies(check, progress.run.mode) && !workTargets.has(check.id)) ? "Did this work?" : "Finish this step"));
    const fileReviewBlocked = step.id === "T02" && Boolean(annualWorkspaceIssue());
    if (fileReviewBlocked) confirmation.append(node("p", "transition-warning", "Reopen the correct year in the approved workspace and check connections again before confirming this file review."));
    const teamChecks = step.id === "T02" ? node("div", "transition-team-checks transition-step2-checks") : disclosure("", "transition-tools transition-team-checks", "team", true);
    if (step.id === "T02") { const counter = node("span"); counter.hidden = true; teamChecks.append(counter); }
    const teamIds = new Set(["V01", "V02", "V03", "V05", "V07", "V11", "V12", "V13", "V15", "V19", "V22", "V23"]);
    const applicableTeam = checksFor(step).filter(check => teamIds.has(check.id) && checkApplies(check, progress.run.mode));
    teamChecks.children[0].textContent = `Record your checks (${applicableTeam.filter(check => checkOf(check.id) !== "passed").length} remaining)`;
    if (applicableTeam.some(check => pendingSkipId === check.id)) teamChecks.open = true;
    if (step.id !== "T02") teamChecks.append(node("p", "", "Check the actual files and record what you observed. Keep financial, public-field and launch approvals separate."));
    const productionChecks = node("details", "transition-production-checks");
    productionChecks.append(node("summary", "", "Production checks — not part of this rehearsal"));
    let hasProductionChecks = false;
    if (step.launch && progress.run.mode === "rehearsal") confirmation.append(node("p", "transition-control-help", "Finish practice records that no real year is launched. Complete cleanup and recorded practice results first."));
    for (const check of checksFor(step)) {
      if (!checkApplies(check, progress.run.mode)) {
        if (progress.run.mode === "production") continue;
        productionChecks.append(node("p", "transition-manual-check", `${check.title} — Not applicable to this rehearsal.`));
        hasProductionChecks = true;
        continue;
      }
      const work = workTargets.get(check.id);
      const checkTarget = step.id === "T01" ? detail : work ? (teamIds.has(check.id) ? work.team : work.section) : teamIds.has(check.id) ? teamChecks : confirmation;
      const label = node("label", "transition-check-control", questionFor(check));
      const select = node("select");
      select.dataset.transitionControl = check.id;
      select.setAttribute("aria-label", `Manual check: ${questionFor(check)}`);
      TRANSITION_CHECK_STATUSES.forEach((value) => select.add(new Option(checkLabels[value], value)));
      select.value = checkOf(check.id);
      const recordCheck = () => {
        const value = select.value;
        if (value === "passed" && step.id === "T02" && annualWorkspaceIssue()) {
          select.value = checkOf(check.id);
          say(annualWorkspaceIssue(), true);
          return;
        }
        if (value !== "skipped" && pendingSkipId === check.id) pendingSkipId = null;
        const missing = unmet(step);
        if (value === "passed" && missing.length) {
          say(`Independent observation recorded with incomplete prerequisites: ${missing.join(", ")}. It does not establish launch readiness.`);
        }
        const reasons = { ...progress.reasons };
        if (value === "skipped" && !reasons[check.id]) { pendingSkipId = check.id; render(); say("Add a short reason to save this skip."); return; }
        const checks = { ...progress.checks };
        if (value === "not_checked") delete checks[check.id]; else checks[check.id] = value;
        save(reconcileProgress({ ...progress, checks, reasons }, TRANSITION_STEPS, TRANSITION_CHECKS, progress), check.id);
      };
      select.addEventListener("change", recordCheck);
      label.append(select);
      // Steps 3–5: only three answers. Other saved states (Check again, Needs fixing) show as a short note.
      let answerCard = null;
      if (!step2Help && step.id !== "T01") {
        answerCard = node("div", "transition-answer-card");
        const question = node("p", "transition-answer-question", questionFor(check));
        const howTo = TRANSITION_HOW_TO_CHECK?.[check.id];
        const hint = typeof howTo === "string" ? howTo : howTo?.[progress.run.mode];
        answerCard.append(question);
        if (ownerFor(check)) { const who = node("p", "transition-how-to transition-answer-owner"); who.append(node("strong", "", "Who checks: "), node("span", "", ownerFor(check))); answerCard.append(who); }
        if (hint) { const how = node("p", "transition-how-to"); how.append(node("strong", "", "How to check: "), node("span", "", hint)); answerCard.append(how); }
        if (check.id === "V14") { const accounts = node("ul", "transition-account-list"); for (const account of TRANSITION_ACCOUNTS) accounts.append(node("li", "", account)); answerCard.append(accounts); }
        const choices = node("div", "transition-answer-buttons"); choices.setAttribute("role", "group"); choices.setAttribute("aria-label", questionFor(check));
        for (const [value, text] of [["passed", "✓ Done"], ["unable", "Need help"], ["skipped", "Doesn’t apply"]]) {
          const answer = node("button", "transition-answer-button", text); answer.type = "button"; answer.dataset.answer = value; answer.dataset.answerFor = check.id;
          if (!answerFocus.has(check.id)) answerFocus.set(check.id, answer);
          answer.setAttribute("aria-pressed", String(checkOf(check.id) === value));
          answer.addEventListener("click", () => { select.value = checkOf(check.id) === value ? "not_checked" : value; recordCheck(); });
          choices.append(answer);
        }
        answerCard.append(choices);
        const stateNotes = {
          needs_recheck: "Check again: something changed after you answered. Look again, then choose an answer.",
          failed: "Marked earlier as needing a fix. Once it’s fixed choose ✓ Done, or choose Need help.",
          checking: "Marked earlier as being checked. Choose an answer when you’re done."
        };
        if (stateNotes[checkOf(check.id)]) answerCard.append(node("p", "transition-answer-state", stateNotes[checkOf(check.id)]));
        // The full results control stays in the page (hidden) so saved answers and tests keep working.
        label.hidden = true; answerCard.append(label);
        answerCard.dataset.state = checkOf(check.id);
      }
      if (step2Help) label.hidden = !hasAnnualFiles;
      if (step2Help) {
        const review = node("label", "transition-review-confirmation", questionFor(check));
        const checked = node("input"); checked.type = "checkbox"; checked.checked = checkOf(check.id) === "passed";
        checked.disabled = fileReviewBlocked && !checked.checked;
        checked.dataset.reviewConfirmation = check.id; checked.setAttribute("aria-label", questionFor(check));
        checked.addEventListener("change", () => { select.value = checked.checked ? "passed" : "not_checked"; recordCheck(); checked.checked = checkOf(check.id) === "passed"; list.querySelector(`[data-review-confirmation="${check.id}"]`)?.focus(); });
        review.prepend(checked);
        if (!["passed", "not_checked"].includes(checkOf(check.id))) {
          const result = node("small", "transition-control-help", `Current result: ${checkLabels[checkOf(check.id)]}. See Help and recovery for notes or another result.`);
          result.id = `transition-review-state-${check.id}`; checked.setAttribute("aria-describedby", result.id); review.append(result);
        }
        checkTarget.append(review);
        const howTo = TRANSITION_HOW_TO_CHECK?.[check.id], hint = typeof howTo === "string" ? howTo : howTo?.[progress.run.mode];
        if (hint) { const how = node("p", "transition-how-to"); how.append(node("strong", "", "How to check: "), node("span", "", hint)); checkTarget.append(how); }
      } else checkTarget.append(answerCard || label);
      appendEvidence(step2Help || checkTarget, check.id, titleFor(check), step2Help ? `Review result and notes: ${questionFor(check)}` : "", step2Help ? label : null);
      if (step2Help && (pendingSkipId === check.id || evidenceDrafts.has(evidenceKey(check.id)))) step2Help.open = true;
      if (step.id === "T01" && check.id === "V20") {
        const ready = node("label", "transition-start-confirmation", progress.run.mode === "rehearsal" ? "I have the chapter account and separate private Practice folder." : "I have the chapter account, officer folder and handoff responsibilities.");
        const checkbox = node("input"); checkbox.type = "checkbox"; checkbox.checked = checkOf(check.id) === "passed";
        checkbox.setAttribute("aria-label", ready.textContent);
        checkbox.addEventListener("change", () => { select.value = checkbox.checked ? "passed" : "not_checked"; recordCheck(); checkbox.checked = checkOf(check.id) === "passed"; });
        ready.prepend(checkbox); confirmation.append(ready);
        confirmation.append(node("p", "transition-control-help transition-folder-hint", progress.run.mode === "rehearsal" ? "In Google Drive, sign in with the chapter account and search for “Practice workspace”. Open that folder (not the real chapter folder) and check it opens." : "Open the chapter’s officer folder in Google Drive and check you can see this year’s files."));
      }
    }
    for (const work of new Set(workTargets.values())) {
      const required = applicableTeam.filter(check => work.checks.includes(check.id));
      work.team.children[0].textContent = `Also check (${required.filter(check => checkOf(check.id) !== "passed").length} left)`;
      if (required.some(check => pendingSkipId === check.id)) work.team.open = true;
      if (required.length) work.section.append(work.team);
    }
    const otherTeam = applicableTeam.filter(check => !workTargets.has(check.id));
    teamChecks.children[0].textContent = step.id === "T02" ? `${otherTeam.filter(check => checkOf(check.id) !== "passed").length} confirmations remaining` : `Record your checks (${otherTeam.filter(check => checkOf(check.id) !== "passed").length} remaining)`;
    if (otherTeam.length) confirmation.append(teamChecks);
    if (hasProductionChecks) detail.append(productionChecks);
    detail.hidden = preparing; (step2Help || card).append(detail);
    // Explain "Doesn't apply" once, on the first answer card shown in this step.
    const firstAnswer = card.querySelector(".transition-answer-card");
    if (firstAnswer) {
      const skipNote = node("p", "transition-skip-note", "“Doesn’t apply” asks for a short reason. It isn’t saved until you add one.");
      const buttons = firstAnswer.querySelector(".transition-answer-buttons");
      if (buttons?.after) buttons.after(skipNote); else firstAnswer.append(skipNote);
    }
    const control = node("label", "transition-status-control", "Step result");
    const select = node("select");
    select.dataset.transitionControl = step.id;
    select.setAttribute("aria-label", `${step.id} officer progress`);
    TRANSITION_STATUSES.forEach((value) => select.add(new Option(statusLabels[value], value)));
    select.value = statusOf(step.id);
    const recordStepResult = () => {
      const value = select.value;
      if (value !== "skipped" && pendingSkipId === step.id) pendingSkipId = null;
      if (value === "complete") {
        if ((step.id === "T02" || step.launch) && annualWorkspaceIssue()) {
          select.value = statusOf(step.id);
          say(annualWorkspaceIssue(), true);
          return false;
        }
        const missing = unmet(step);
        const pending = unchecked(step);
        if (pending.length || (step.launch && !launchEligibility(progress, TRANSITION_STEPS, TRANSITION_CHECKS).eligible)) {
          say(step.launch ? launchEligibility(progress, TRANSITION_STEPS, TRANSITION_CHECKS).reason : `Confirm the remaining items before finishing this step.`, true);
          select.value = statusOf(step.id);
          return false;
        }
        if (step.launch && statusOf(step.id) !== "complete" && switchRemaining()) {
          say("Finish “Switch on the new year” before recording the handoff.", true);
          select.value = statusOf(step.id);
          return false;
        }
      }
      if (value === "skipped" && !progress.reasons[step.id]) { pendingSkipId = step.id; render(); say("Add a short reason to save this skip."); return; }
      const steps = { ...progress.steps };
      if (value === "not_started") delete steps[step.id]; else steps[step.id] = value;
      return save(reconcileProgress({ ...progress, steps }, TRANSITION_STEPS, TRANSITION_CHECKS, progress), step.id, value === "complete");
    };
    select.addEventListener("change", recordStepResult);
    const practiceEnd = step.launch && progress.run.mode === "rehearsal";
    const finish = node("button", "primary-button transition-finish-step", step.id === "T01" ? "Continue to file setup" : practiceEnd ? summary.rehearsal.eligible ? "Practice finished" : "Finish practice" : step.launch ? statusOf(step.id) === "complete" ? "Handoff recorded" : "Finish handoff" : statusOf(step.id) === "complete" ? "Continue" : "Save and continue");
    finish.type = "button";
    finish.disabled = practiceEnd ? summary.rehearsal.eligible || summary.rehearsal.missing.length > 0 || summary.rehearsal.unchecked.length > 0 : unchecked(step).length > 0 || Boolean(step.launch && (statusOf(step.id) === "complete" || !launchEligibility(progress, TRANSITION_STEPS, TRANSITION_CHECKS).eligible || switchRemaining() > 0));
    if (fileReviewBlocked || (step.launch && !practiceEnd && annualWorkspaceIssue())) finish.disabled = true;
    if (step.launch && !practiceEnd) appendSwitchOn(confirmation);
    finish.addEventListener("click", () => {
      if (step.id === "T02" && annualWorkspaceIssue()) { say(annualWorkspaceIssue(), true); return; }
      if (practiceEnd) {
        const current = progressSummary(progress, TRANSITION_STEPS, TRANSITION_CHECKS).rehearsal;
        if (current.missing.length || current.unchecked.length) { say("Finish the practice steps and checks before finishing.", true); return; }
        const next = reconcileProgress({ ...progress, steps: { ...progress.steps, T05: "skipped" }, reasons: { ...progress.reasons, T05: practiceCloseoutReason(progress.reasons.T05) } }, TRANSITION_STEPS, TRANSITION_CHECKS, progress);
        if (save(next, "T05", true)) say("Practice finished. No real year was started.");
      } else if (statusOf(step.id) === "complete" && !step.launch) go(currentIndex + 1);
      else {
        select.value = "complete";
        if (recordStepResult() && !step.launch) go(currentIndex + 1);
      }
    });
    const practiceReady = practiceEnd && !summary.rehearsal.eligible && !summary.rehearsal.missing.length && !summary.rehearsal.unchecked.length;
    confirmation.append(finish, node("p", "transition-control-help", step.id === "T01" ? "Next: sign in with the chapter Google account and prepare this year’s files. No tool links need to be pasted here." : practiceEnd ? summary.rehearsal.eligible ? "Your practice results are saved." : practiceReady ? "Ready. Finish practice records the result; no real year will be started." : "Finish all practice steps, cleanup and recorded practice results first." : unchecked(step).length ? `${unchecked(step).length} ${unchecked(step).length === 1 ? "confirmation" : "confirmations"} left:` : step.launch ? statusOf(step.id) !== "complete" && switchRemaining() ? `${switchRemaining()} switch-on ${switchRemaining() === 1 ? "step" : "steps"} left.` : "Keep the President’s approval and launch plan with your handoff records." : "Your answers will be saved before the next step opens."));
    // Name each unanswered question and jump to it, opening any collapsed section it sits in.
    if (step.id !== "T01" && !practiceEnd && unchecked(step).length) {
      const remaining = node("ul", "transition-remaining-list");
      for (const check of unchecked(step)) {
        const jump = node("button", "transition-remaining-link", questionFor(check)); jump.type = "button";
        jump.addEventListener("click", () => {
          const control = card.querySelector?.(`[data-transition-control="${check.id}"]`);
          if (!control) return;
          for (let parent = control.parentElement; parent && parent !== card; parent = parent.parentElement) if (parent.tagName === "DETAILS") parent.open = true;
          control.scrollIntoView?.({block: "center"}); control.focus?.();
        });
        const item = node("li"); item.append(jump);
        if (ownerFor(check)) item.append(node("span", "transition-remaining-owner", ownerFor(check)));
        remaining.append(item);
      }
      confirmation.append(remaining);
    }
    control.append(select);
    const otherResult = disclosure("Need help, skip, or add a note", "transition-tools", "step-result");
    otherResult.open = otherResult.open || pendingSkipId === step.id || (["blocked", "failed"].includes(statusOf(step.id)) || (statusOf(step.id) === "skipped" && !practiceEnd));
    otherResult.append(control);
    appendEvidence(otherResult, step.id);
    if (step.id === "T01") detail.append(otherResult);
    else if (step2Help) { step2Help.append(otherResult); if (pendingSkipId === step.id || ["blocked", "failed"].includes(statusOf(step.id)) || (statusOf(step.id) === "skipped" && !practiceEnd) || evidenceDrafts.has(evidenceKey(step.id))) step2Help.open = true; }
    else confirmation.append(otherResult);
    if (step2Help) {
      if (annualDrafts.has(annualRunKey()) || unreadableAnnualLinks || unreadableProgress) step2Help.open = true;
      step2Help.append($("transition-saved-tools"));
      card.append(step2Help);
    }
    const reason = blockingReason(step);
    list.append(card);
    $("transition-back").disabled = currentIndex === 0;
    $("transition-next").textContent = "Preview next step";
    const mockMode = progress.run.mode === "rehearsal";
    dialog.dataset.mockMode = String(mockMode);
    $("transition-next").hidden = step.id === "T01" || step.launch;
    $("transition-next").disabled = step.id === "T01";
    $("transition-next").setAttribute("aria-disabled", String(step.id === "T01"));
    $("transition-next-reason").hidden = !reason || step.launch;
    $("transition-next-reason").textContent = reason || (currentIndex === TRANSITION_STEPS.length - 1 ? mockMode ? "Record cleanup and your practice results here. Rehearsal activation stays skipped." : "Record incoming acceptance and the President’s separate launch decision. Finish review shows anything still needed." : "You may read the next step and record its own result.");
    dedupeHeaderStatus();
  }
  function askPurpose() {
    say("Choose Practice or Real handoff first.", true);
    $("transition-run-mode").focus();
  }
  function go(index) {
    if (!purposeChosen && index > 0) { currentIndex = 0; render(); askPurpose(); return; }
    currentIndex = index;
    render();
    dialog.querySelector(".transition-dialog-body").scrollTop = 0;
    list.querySelector("h3")?.setAttribute("tabindex", "-1");
    list.querySelector("h3")?.focus();
  }
  function open() {
    opener = document.activeElement;
    currentIndex = firstIncomplete();
    activeSetupRunId = currentIndex > 0 ? selectedRunId : "";
    render();
    dialog.showModal();
    $("transition-close").focus();
    void refreshBackups();
  }
  backupToggle.addEventListener("click", () => {
    if (backupPanel.hidden) {
      openBackups();
      renderBackups();
      backupPanel.querySelector("h3")?.focus();
      void refreshBackups();
    } else {
      backupPanel.hidden = true;
      backupToggle.setAttribute("aria-expanded", "false");
      renderBackups();
    }
  });
  $("transition-open").addEventListener("click", open);
  $("transition-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { closeSelfTest(); selfTest.error = ""; if (opener?.isConnected) opener.focus(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  $("transition-back").addEventListener("click", () => { if (currentIndex > 0) go(currentIndex - 1); });
  function editSetup() { activeSetupRunId = ""; go(0); yearInput.focus(); }
  $("transition-change-year").addEventListener("click", editSetup);
  $("transition-edit-setup").addEventListener("click", editSetup);
  // Read both fields before rendering. Changing purpose used to replace a typed
  // year with the previous checklist's year if the year field hadn't blurred.
  function syncSetupChoice(event) {
    const mode = $("transition-run-mode").value;
    const editingYear = event.target === yearInput;
    yearInput.setCustomValidity("");
    let year;
    try { year = transitionYear(yearInput.value); }
    catch (error) {
      yearInput.setCustomValidity(error.message);
      $("transition-guide-year").textContent = "Choose a year";
      $("transition-start-context").textContent = error.message;
      $("transition-start-continue").textContent = "Check access";
      if (!editingYear || event.type === "change") say(error.message, true);
      return;
    }
    if (editingYear && event.type === "change" && year === selectedYear &&
        mode === (purposeChosen ? progress.run.mode : "")) return;
    const focused = document.activeElement === event.target;
    if (year !== selectedYear) populateTransitionYears(year);
    activeSetupRunId = "";
    choosePurpose(mode);
    // The setup form is reattached to the new checklist during render.
    if (focused) event.target.focus({ preventScroll: true });
  }
  $("transition-run-mode").addEventListener("change", syncSetupChoice);
  $("transition-step-picker").addEventListener("change", event => go(TRANSITION_STEPS.findIndex(step => step.id === event.target.value)));
  $("transition-run-reload").addEventListener("click", () => readYear(selectedRunId));
  function freshChecklistDescription() {
    return `Start ${progress.run.name} (${selectedYear.replace("-", "–")}, ${runModeLabel(progress.run.mode)}) again with no results or notes? Its saved links carry over. Find the previous checklist under More options or, if backed up, in Earlier attempts. Save any draft notes you want to keep first.`;
  }
  $("transition-reset").addEventListener("click", () => {
    $("transition-reset-context").textContent = freshChecklistDescription();
    $("transition-reset-confirmation").hidden = false;
    $("transition-reset-cancel").focus();
  });
  $("transition-reset-cancel").addEventListener("click", () => { $("transition-reset-confirmation").hidden = true; $("transition-reset").focus(); });
  function startFreshChecklist() {
    try {
      if (annualSetupPending) throw new Error("Wait for the current Google request before starting again.");
      if (unreadableProgress || unreadableAnnualLinks) throw new Error("Reload and resolve the unreadable saved checklist or links first.");
      if (localStorage.getItem(storageKey(selectedYear, selectedRunId)) !== observedProgressRaw || (observedLegacyRaw !== null && localStorage.getItem(`${TRANSITION_LEGACY_STORAGE_PREFIX}${selectedYear}`) !== observedLegacyRaw)) throw new Error("This checklist changed in another tab. Reload saved checklist before resetting.");
      assertAnnualDraftUnchanged();
      // Older year-only records may exist only in memory after migration. Save
      // them (and the historical backup) so the original remains selectable.
      if (observedProgressRaw === null && !save(progress)) throw new Error("Could not preserve the previous checklist before restarting.");
      // A previously unbacked attempt can safely create its own copy. An
      // existing backup keeps its independent pending save or revision.
      if (!readBackupReceipt(observedProgressRaw)) queueBackup(progress, observedProgressRaw);
      const candidate = emptyProgress(selectedYear, createTransitionRun(`${progress.run.name.slice(0, 100)} (restart)`, progress.run.mode));
      candidate.savedAt = new Date().toISOString();
      const linksRaw = observedAnnualRaw ?? observedLegacyAnnualRaw;
      // Copy only saved references; preserve the original checklist and its links.
      if (linksRaw !== null) localStorage.setItem(`${annualLinkStorageKey(selectedYear)}:${candidate.run.id}`, linksRaw);
      const raw = JSON.stringify(candidate);
      localStorage.setItem(storageKey(selectedYear, candidate.run.id), raw);
      queueBackup(candidate, raw);
      try { localStorage.setItem(runSelectionKey(selectedYear), candidate.run.id); } catch { /* New checklist is already saved and discoverable. */ }
      pendingSkipId = null;
      readYear(candidate.run.id);
      go(0);
      say("Started a fresh checklist with your saved links. Check connections before confirming its file review. Find previous results and notes under More options or in Earlier attempts if backed up.");
    } catch (error) { say(`Could not reset progress: ${error.message} Your previous checklist is preserved.`, true); }
  }
  $("transition-reset-confirm").addEventListener("click", startFreshChecklist);
  $("transition-run-continue").addEventListener("click", () => {
    try {
      const year = transitionYear(yearInput.value);
      if (year !== selectedYear) { populateTransitionYears(year); readYear(); }
    } catch (error) { yearInput.setCustomValidity(error.message); yearInput.reportValidity(); say(error.message, true); return; }
    // Continue also honors the typed year when change has not fired yet.
    $("transition-checklist-options").open = false;
    activeSetupRunId = selectedRunId;
    go(firstIncomplete());
  });
  $("transition-run").addEventListener("change", event => {
    const requestedRun = event.target.value;
    readYear(requestedRun);
    activeSetupRunId = "";
    render();
    try {
      localStorage.setItem(runSelectionKey(selectedYear), selectedRunId);
      localStorage.setItem(`${runSelectionKey(selectedYear)}:${progress.run.mode}`, selectedRunId);
    } catch {
      if (!unreadableProgress) say("Opened the selected checklist, but this selection could not be remembered. Your saved progress is unchanged; choose the checklist again after reloading.", true);
    }
  });
  function startOrContinue(forceNew = false) {
    try {
      const mode = $("transition-run-mode").value;
      if (!mode) { askPurpose(); return; }
      const requestedYear = transitionYear(yearInput.value);
      if (requestedYear !== selectedYear) { populateTransitionYears(requestedYear); choosePurpose(mode); }
      if (!forceNew && observedLegacyRaw && progress.year === selectedYear && progress.run.mode === mode) {
        if (!save(progress)) return;
        activeSetupRunId = selectedRunId;
        go(firstIncomplete());
        return;
      }
      const match = !forceNew && matchingRun(mode);
      if (match) {
        readYear(match.id);
        try { localStorage.setItem(runSelectionKey(selectedYear), match.id); localStorage.setItem(`${runSelectionKey(selectedYear)}:${mode}`, match.id); } catch { /* The progress itself is already saved. */ }
        activeSetupRunId = selectedRunId;
        go(firstIncomplete());
        return;
      }
      const name = $("transition-run-name").value.trim() || `${runModeLabel(mode)} ${selectedYear} · ${new Date().toLocaleDateString()}`;
      const candidate = emptyProgress(selectedYear, createTransitionRun(name, mode));
      candidate.savedAt = new Date().toISOString();
      const raw = JSON.stringify(candidate);
      localStorage.setItem(storageKey(selectedYear, candidate.run.id), raw);
      queueBackup(candidate, raw);
      try { localStorage.setItem(runSelectionKey(selectedYear), candidate.run.id); localStorage.setItem(`${runSelectionKey(selectedYear)}:${mode}`, candidate.run.id); } catch { /* The saved attempt remains discoverable. */ }
      $("transition-run-name").value = "";
      readYear(candidate.run.id);
      activeSetupRunId = selectedRunId;
      $("transition-more-options").open = false;
      $("transition-checklist-options").open = false;
      go(0);
      say(`Started ${selectedYear.replace("-", "–")} · ${runModeLabel(mode)}. Progress saves on this device.`);
    } catch (error) { say(`Could not open your progress: ${error.message}`, true); }
  }
  $("transition-run-form").addEventListener("submit", event => { event.preventDefault(); startOrContinue(); });
  $("transition-run-new").addEventListener("click", () => startOrContinue(true));
  $("transition-next").addEventListener("click", () => {
    if (currentIndex < TRANSITION_STEPS.length - 1) go(currentIndex + 1);
    else {
      const summary = progressSummary(progress, TRANSITION_STEPS, TRANSITION_CHECKS);
      const practice = summary.rehearsal;
      if (annualWorkspaceIssue()) { say(annualWorkspaceIssue(), true); return; }
      say(progress.run.mode === "rehearsal" && !practice.eligible ? `Practice incomplete: ${practice.missing.length} prerequisite steps and ${practice.unchecked.length} reviews remain. Use Reviews still needed below.${practice.closed ? "" : " Record activation as skipped with a reason after practice reviews pass."} Practice never authorizes production launch.` : progress.run.mode === "rehearsal" ? practice.reason : summary.launch.reason);
    }
  });
  $("transition-next-reason").tabIndex = -1;
  yearInput.addEventListener("input", syncSetupChoice);
  yearInput.addEventListener("change", syncSetupChoice);
  const hasCurrentEvidenceDrafts = () => [...evidenceDrafts.values()].some(draft => draft.year === selectedYear && draft.runId === selectedRunId);
  $("transition-export").addEventListener("click", () => {
    if (hasCurrentEvidenceDrafts()) { say("Save or discard your notes before exporting progress. The backup includes saved results and notes.", true); return; }
    const url = URL.createObjectURL(new Blob([exportProgress(progress, TRANSITION_STEPS, TRANSITION_CHECKS)], { type: "application/json" }));
    const link = node("a");
    link.href = url;
    link.download = `asme-transition-progress-${progress.year}-${progress.run.id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say("Progress text backup download requested. Compare year, run.name and a notes entry with the working checklist. Keep it with the separate private links and editable newsletter backups. Downloading does not verify recovery.");
  });
  const sharedSettingsUrl = window.ASME_HUB_CONFIG?.sharedSettings?.editUrl;
  if (sharedSettingsUrl) $("transition-control-center").href = sharedSettingsUrl;
  $("transition-import").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > MAX_TRANSITION_PROGRESS_BYTES) throw new Error("Progress files must be at most 1 MB.");
      const intendedYear = selectedYear;
      const intendedRunId = selectedRunId;
      const text = await file.text();
      if (selectedYear !== intendedYear || selectedRunId !== intendedRunId) throw new Error("Selected year or checklist changed while reading. Import again.");
      const imported = importProgress(text, selectedYear, TRANSITION_STEPS, TRANSITION_CHECKS);
      const migrated = TRANSITION_PREVIOUS_GUIDE_VERSIONS.includes(JSON.parse(text).guideVersion);
      const candidate = { ...imported, run: createTransitionRun(`${imported.run.name.slice(0, 100)} (import)`, imported.run.mode), savedAt: new Date().toISOString() };
      if (migrated) localStorage.setItem(`${storageKey(candidate.year, candidate.run.id)}:${JSON.parse(text).guideVersion}-import-backup`, text);
      localStorage.setItem(storageKey(candidate.year, candidate.run.id), JSON.stringify(candidate));
      try { localStorage.setItem(runSelectionKey(candidate.year), candidate.run.id); } catch { /* The imported run is already safely saved. */ }
      previousGuideRaw = null;
      unreadableProgress = false;
      progress = candidate;
      observedProgressRaw = JSON.stringify(candidate);
      queueBackup(candidate, observedProgressRaw);
      observedLegacyRaw = null;
      selectedRunId = candidate.run.id;
      pendingSkipId = null;
      readAnnualLinks();
      currentIndex = firstIncomplete();
      render();
      say(migrated ? migrationNotice + " The imported original was backed up on this device." : "Restored as a separate checklist. Your other checklists weren’t changed. For a real handoff, check the restored answers again before launch.");
    } catch (error) {
      say(`Import failed: ${error.message} Existing progress was not changed.`, true);
    }
  });
  function appendTestCases(card, step) {
    if (step.id !== "T03" || progress.run.mode !== "rehearsal") return;
    card.append(node("p", "transition-manual-check", TRANSITION_TEST_IDENTITIES));
    const table = node("table", "transition-test-cases");
    table.append(node("caption", "", "Five fictional check-in submissions — private rehearsal"));
    const head = node("thead"), row = node("tr");
    for (const label of ["Submission", "Identity and profile choice", "Event", "Expected score"]) { const cell = node("th", "", label); cell.setAttribute("scope", "col"); row.append(cell); }
    head.append(row); table.append(head);
    const body = node("tbody");
    for (const cells of TRANSITION_TEST_CASES) { const row = node("tr"); for (const value of cells) row.append(node("td", "", value)); body.append(row); }
    table.append(body); card.append(table);
  }
  function buildPrintSheet() {
    const sheet = $("transition-print-sheet");
    sheet.replaceChildren(node("h1", "", `Officer transition checklist · ${selectedYear.replace("-", "–")} · ${progress.run.name} · ${progress.run.mode}`));
    const summary = progressSummary(progress, TRANSITION_STEPS, TRANSITION_CHECKS);
    sheet.append(node("p", "", annualWorkspaceIssue() || (progress.run.mode === "rehearsal" ? summary.rehearsal.reason : summary.launch.reason)), node("p", "", `Activation: ${statusLabels[statusOf("T05")]}; cleanup: ${checkLabels[checkOf("V16")]}; incoming acceptance: ${checkLabels[checkOf("V17")]}. Private links backup is separate from this record.`));
    for (const step of TRANSITION_STEPS) {
      const card = node("article", "transition-print-step");
      card.append(node("h2", "", `${step.id} · ${stepTitle(step)} — ${statusLabels[statusOf(step.id)]}`));
      card.append(node("p", "", `President leads; officer responsibilities: ${step.roles.map((role) => roleLabels[role] || role).join(", ")}`));
      card.append(node("p", "", `Prerequisites: ${step.needs.join(", ") || "None"}`));
      appendGlossary(card, step);
      if (step.id === "T02") appendSetupComparison(card);
      const quickStart = progress.run.mode === "production" ? step.productionQuickStart || step.quickStart : step.quickStart;
      if (quickStart) card.append(node("p", "", yearText(quickStart)));
      for (const instruction of instructionsFor(step)) card.append(node("p", "", instruction));
      if (step.id === "T02") card.append(node("p", "transition-manual-check", "Annual Setup creates or reopens the attendance and budget files for your year. Connected setup saves all seven links here automatically; its detailed summary is optional. Keep last year’s files as records."));
    if (step.id === "T03" && progress.run.mode === "rehearsal") card.append(node("p", "transition-manual-check", "Why two response checks? You check that all five submissions arrived in the named tab. Inspect the other response tabs yourself, including View → Hidden sheets. Record both the five arrivals and the absence of those submissions in other response tabs."));
    appendRecovery(card, step, true);
    appendTestCases(card, step);
      card.append(node("p", "", `Manual check: ${progress.run.mode === "production" ? step.productionCheck : step.check}`));
      appendGuideLinks(card, step);
      checksFor(step).filter(check => progress.run.mode === "rehearsal" || checkApplies(check, "production")).forEach((check) => card.append(node("p", "", `${titleFor(check)}: ${checkApplies(check, progress.run.mode) ? checkLabels[checkOf(check.id)] : "Production only; not required for this rehearsal"}${ownerFor(check) ? ` (who checks: ${ownerFor(check)})` : ""}`)));
      if (step.launch && progress.run.mode === "production") {
        for (const account of TRANSITION_ACCOUNTS) card.append(node("p", "", `Account: ${account}`));
        const ticks = switchTicks();
        TRANSITION_SWITCH_STEPS.forEach((item, index) => card.append(node("p", "", `Switch on ${index + 1}: ${switchText(item.text)} ${ticks.has(item.id) ? "Done" : statusOf("T05") === "complete" ? "No separate record on this device" : "Not done"}`)));
        card.append(node("p", "", switchText(TRANSITION_SWITCH_UNDO)));
      }
      for (const id of [step.id, ...checksFor(step).map(check => check.id)]) {
        if (progress.reasons[id]) card.append(node("p", "", `${id} reason: ${progress.reasons[id]}`));
        if (progress.notes[id]) card.append(node("p", "", `${id} evidence note: ${progress.notes[id]}`));
      }
      sheet.append(card);
    }
  }
  $("transition-print").addEventListener("click", () => {
    if (hasCurrentEvidenceDrafts()) { say("Save or discard your notes before printing. The checklist includes saved results and notes.", true); return; }
    buildPrintSheet();
    document.body.classList.add("transition-print");
    $("transition-print-sheet").hidden = false;
    window.print();
  });
  window.addEventListener("beforeunload", event => {
    if (!annualSetupPending && !evidenceDrafts.size && !annualDrafts.size) return;
    event.preventDefault(); event.returnValue = "";
  });
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("transition-print");
    $("transition-print-sheet").hidden = true;
  });
  document.addEventListener("transition:year-updated", () => {
    populateTransitionYears();
    render();
  });
  document.addEventListener("transition:resources-updated", event => {
    if (!Array.isArray(event.detail?.resources)) return;
    guideResources = event.detail.resources;
    if (Array.isArray(event.detail.defaults) && Array.isArray(event.detail.records)) guideResourceSnapshot = event.detail;
    const resources = list.querySelector(".transition-resources");
    if (resources) appendStepResources(resources, TRANSITION_STEPS[currentIndex]);
    workLinkRefreshers.forEach(refresh => refresh());
  });
  readYear();
}
