import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import * as state from "../assets/js/transition-state.js";
import * as definitions from "../assets/js/transition-steps.js";
import * as links from "../assets/js/annual-link-draft.js";
import * as backups from "../assets/js/transition-backups.js";
import * as readiness from "../assets/js/annual-readiness.js";
import "../assets/js/shared-resources.js";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const source = readFileSync(new URL("../assets/js/transition.js", import.meta.url), "utf8").replace(/^import .*;\n/gm, "");

class Element {
  constructor(tag = "div") { this.tagName = tag; this.children = []; this.listeners = {}; this.dataset = {}; this.attrs = {}; this.value = ""; this._text = ""; this.className = ""; this.classList = { toggle() {}, add() {}, remove() {} }; this.isConnected = true; }
  get childElementCount() { return this.children.length; }
  set textContent(value) { this._text = String(value); }
  get textContent() { return this._text + this.children.map(child => child.textContent || "").join(" "); }
  append(...children) { for (const child of children) { child.remove?.(); child.parent = this; this.children.push(child); } }
  prepend(child) { child.remove?.(); child.parent = this; this.children.unshift(child); }
  before(child) { const parent = this.parent; if (!parent) return; child.remove?.(); child.parent = parent; parent.children.splice(parent.children.indexOf(this), 0, child); }
  replaceChildren(...children) { this.children.forEach(child => child.parent = null); this.children = []; this._text = ""; this.append(...children); }
  remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  add(option) { this.append(option); if (!this.value) this.value = option.value; }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  async emit(name, options = {}) { for (const callback of this.listeners[name] || []) await callback({ target: this, preventDefault() {}, ...options }); }
  click() { return this.emit("click"); }
  setCustomValidity() {} reportValidity() {} focus() { this.focused = true; } showModal() { this.open = true; } close() { this.open = false; }
  querySelector(selector) { return this.find(element => selector.startsWith(".") ? element.className.split(" ").includes(selector.slice(1)) : selector.startsWith("[data-transition-control=") ? element.dataset.transitionControl === selector.match(/"([^"]+)"/)[1] : selector.startsWith("[data-review-confirmation=") ? element.dataset.reviewConfirmation === selector.match(/"([^"]+)"/)[1] : element.tagName === selector); }
  find(predicate) { for (const child of this.children) { if (predicate(child)) return child; const found = child.find?.(predicate); if (found) return found; } return null; }
}
function browser(existing = new Map(), resourceSnapshot = [], failSelection = false, setupClient = null, faults = {}) {
  const ids = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match => [match[1], new Element()]));
  const $ = id => {
   assert.ok(ids.has(id), `Production HTML must provide ${id}`);
   const element=ids.get(id);
   // Browser lookups cannot find static controls while their step card is detached.
   for (let parent=element.parent;parent;parent=parent.parent) if(parent.className==="transition-step"&&!parent.parent) return null;
   return element;
  };
  const dialog = $("transition-dialog");
  $("transition-checklist-options").append($("transition-reset-options"));
  $("transition-reset-options").append($("transition-reset"));
  const body = new Element(); body.className = "transition-dialog-body";
  const tools = $("transition-progress-tools"); tools.className = "transition-tools";
  $("transition-backups").hidden = true;
  dialog.append(body); body.append($("transition-backups"), $("transition-steps"), $("transition-saved-tools")); $("transition-saved-tools").append(tools);
  $("transition-run-mode").value = "production";
  const localStorage = { get length() { return existing.size; }, key: index => [...existing.keys()][index], getItem: key => existing.get(key) ?? null, setItem: (key, value) => { if (faults.failAnnual && key.startsWith("asmeHubAnnualLinksV1:")) throw new Error("Annual link storage quota exceeded"); if (faults.failProgress && key.startsWith(state.TRANSITION_STORAGE_PREFIX)) throw new Error("Audit storage quota exceeded"); if (failSelection && key.startsWith("asmeHubTransitionSelectedRunV2:")) throw new Error("Selection storage unavailable"); existing.set(key, value); }, removeItem: key => existing.delete(key) };
  const documentListeners = new Map();
  const windowListeners = new Map();
  const dispatched = [];
  const document = { getElementById: $, createElement: tag => new Element(tag), createElementNS: (_ns, tag) => new Element(tag), activeElement: null, body: new Element(), addEventListener(name, callback) { documentListeners.set(name, callback); }, dispatchEvent(event) { dispatched.push(event); documentListeners.get(event.type)?.(event); } };
  const window = { ASME_SHARED_RESOURCES: globalThis.ASME_SHARED_RESOURCES, ASME_TRANSITION_RESOURCE_SNAPSHOT: !Array.isArray(resourceSnapshot) ? resourceSnapshot : null, location: {hash:""}, ASME_TRANSITION_RESOURCES: Array.isArray(resourceSnapshot) ? resourceSnapshot : resourceSnapshot.resources, ASME_HUB_CONFIG: { currentAcademicYear: "2026-2027" }, addEventListener(name, callback) { windowListeners.set(name, callback); }, print() {} };
  if (setupClient) window.ASME_HUB_CONFIG.annualProvisioner = { api: { clientId: "fixture", deploymentId: "fixture", scopes: [] } };
  const context = { ...state, ...definitions, ...links, ...backups, TextEncoder, ...readiness, runEmbeddedAnnualAction: options => faults.runEmbeddedAnnualAction ? faults.runEmbeddedAnnualAction(options) : Promise.reject(Error("Embedded bridge was not stubbed")), openPracticeSelfTest: options => faults.openPracticeSelfTest ? faults.openPracticeSelfTest(options) : (() => { throw Error("The automatic check runs on the live Officer Hub."); })(), createAnnualSetupClient: () => setupClient, document, window, localStorage, Option: function(text, value) { const node = new Element("option"); node.textContent = text; node.value = value; return node; }, Date, URL, Blob, setTimeout: faults.setTimeout || (() => {}), clearTimeout: faults.clearTimeout || (() => {}), setInterval: faults.setInterval || (() => 0), clearInterval: faults.clearInterval || (() => {}), CustomEvent: function(type, options) { this.type=type; this.detail=options?.detail; } };
  vm.runInNewContext(source, context, { filename: "transition.js" });
  const control = id => $("transition-steps").querySelector(`[data-transition-control="${id}"]`);
  const go = async id => { $("transition-step-picker").value = id; await $("transition-step-picker").emit("change"); };
  const choose = async (id, value) => { const element = control(id); assert.ok(element, `Rendered control ${id}`); element.value = value; await element.emit("change"); };
  const reason = async (id, text) => {
    const form = $("transition-steps").find(node => node.className === "transition-evidence" && node.dataset.evidenceId === id);
    assert.ok(form, `Evidence form ${id}`); form.find(node => node.tagName === "textarea").value = text; await form.emit("submit");
  };
  const saved = () => { const id = $("transition-run").value; return JSON.parse(existing.get(state.storageKey("2027-2028", id))); };
  // A new guide starts with no purpose. Most tests need one, so choose Real
  // handoff for them; tests of the empty choice pass chooseFirst: false.
  if (!$("transition-run-mode").value && faults.chooseFirst !== false) { $("transition-run-mode").value = "production"; void $("transition-run-mode").emit("change"); }
  return { $, go, choose, reason, saved, existing, document, window, windowListeners, dispatched };
}

async function startRun(ui) {
 if (ui.$("transition-run-name").value.trim()) await ui.$("transition-run-new").click();
 else await ui.$("transition-run-form").emit("submit");
}

const mockHandoff = () => ({schema:1,type:links.ANNUAL_HANDOFF_TYPE,year:"2027-2028",links:{pointsMaster:"annual_points_1234567890123456",pointsExport:"annual_export_1234567890123456",budgetTracker:"annual_budget_1234567890123456",budgetExport:"budget_export_1234567890123456",annualFolder:"https://drive.google.com/drive/folders/annual_folder_1234567890123456",attendanceFormEditor:"https://docs.google.com/forms/d/annual_form_123456789012345678/edit",attendanceFormRespondent:"https://docs.google.com/forms/d/e/annual_respondent_1234567890123456/viewform"},mock:{controlCenterUrl:"https://docs.google.com/spreadsheets/d/private_mock_center_1234567890/edit",scriptProjectUrl:"https://script.google.com/home/projects/private_mock_script_1234567890/edit"}});

test('annual setup step exposes installed chapter screen and concise five-step route',async()=>{
 const ui=browser();ui.window.ASME_HUB_CONFIG.annualProvisioner={url:'https://script.google.com/macros/s/chapter_setup/exec'};await ui.go('T02');
 assert.ok(ui.$('transition-steps').find(node=>node.href==='https://script.google.com/macros/s/chapter_setup/exec?year=2027-2028&mode=production'));
 assert.match(ui.$('transition-steps').textContent,/Prepare this year’s files/);assert.match(ui.$('transition-steps').textContent,/Copy setup results/);assert.match(ui.$('transition-steps').textContent,/asmeohiostate@gmail.com must be the only Google account signed in/);assert.ok(ui.$('transition-steps').find(n=>n.tagName==='summary'&&n.textContent.startsWith('Manual fallback:')));
 await ui.go('T05');assert.match(ui.$('transition-steps').textContent,/Config!B5 to LIVE/);
 ui.window.ASME_HUB_CONFIG.annualProvisioner.url='https://evil.example/macros/s/chapter_setup/exec';await ui.go('T02');
 assert.equal(ui.$('transition-steps').find(node=>node.href==='https://evil.example/macros/s/chapter_setup/exec'),null);
});
async function importMock(ui, value=mockHandoff()) {
 await ui.go("T02"); const input=ui.$("transition-dialog").find(node=>node.tagName==="input"&&node.type==="file");
 const text=JSON.stringify(value);input.files=[{size:text.length,text:async()=>text}];await input.emit("change");
}
const reviewMock=ui=>ui.$("transition-steps").find(node=>node.tagName==="button"&&node.textContent==="Compare saved links with setup summary").click();

test("start and continue checklist keep internal modes and identities while simplifying visible setup", async () => {
 const ui = browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);
 assert.ok(html.indexOf('id="transition-year-setup"') < html.indexOf('id="transition-run-form"'));
 assert.match(html, /<option value="" disabled selected>Choose Practice or Real handoff<\/option><option value="rehearsal">Practice<\/option><option value="production">Real handoff<\/option>/);
 assert.match(html, /<details class="transition-run-advanced"><summary>Progress details<\/summary>[\s\S]*?id="transition-run-id"/);
 await startRun(ui);
 const practice = ui.saved();
 assert.equal(practice.run.mode, "rehearsal");
 assert.match(practice.run.name, /^Practice 2027-2028/);
 assert.doesNotMatch(ui.$("transition-run-context").textContent, new RegExp(practice.run.id));
 assert.match(ui.$("transition-run-id").textContent, new RegExp(practice.run.id));
 await ui.go("T04");
 assert.equal(ui.$("transition-year-setup").hidden, false);
 await ui.$("transition-run-continue").click();
 assert.equal(ui.$("transition-step-picker").value, "T01");
 ui.$("transition-run-mode").value = "production";
 await startRun(ui);
 assert.equal(ui.saved().run.mode, "production");
 assert.notEqual(ui.saved().run.id, practice.run.id);
 assert.match(ui.$("transition-run-context").textContent, /Real handoff/);
 ui.$("transition-run").value = practice.run.id;
 await ui.$("transition-run").emit("change");
 assert.equal(ui.saved().run.id, practice.run.id);
 assert.equal(ui.$("transition-run-mode").value, "rehearsal");
});

test("private record URL controls hide production records in practice and retain saved private data", async () => {
 const ui = browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);
 await startRun(ui);
 const field = (label) => ui.$("transition-dialog").find(node => node.tagName === "label" && node.textContent.startsWith(label));
 assert.equal(field("Approved communications record link").hidden, true);
 assert.equal(field("Coordinator launch approval record link").hidden, true);
 assert.equal(field("Practice results record link").hidden, false);
 assert.equal(field("Recovery notes document link").hidden, false);
 const access = field("Access contact record link");
 assert.equal(access.find(node => node.tagName === "input").type, "url");
 assert.match(access.textContent, /President[\s\S]*Paste its link, not a name or email/);
 assert.match(ui.$("transition-dialog").textContent, /Step 2 saves all seven links/);
 const handoff = mockHandoff();
 handoff.records = { acceptanceUrl: "https://example.org/private-review", rollbackUrl: "https://example.org/private-recovery", approvalUrl: "https://example.org/private-production-approval" };
 await importMock(ui, handoff);
 const form = ui.$("transition-dialog").find(node => node.id === "transition-annual-links-form");
 await form.emit("submit");
 const draftRunId=ui.saved().run.id;
 const draft = JSON.parse(ui.existing.get(`${links.annualLinkStorageKey("2027-2028")}:${draftRunId}`));
 assert.equal(draft.records.approvalUrl, handoff.records.approvalUrl);
 ui.$("transition-run-mode").value = "production";
 await startRun(ui);
 assert.equal(field("Approved communications record link").hidden, false);
 assert.equal(field("Coordinator launch approval record link").hidden, false);
 assert.equal(field("Incoming officer acceptance record link").hidden, false);
 assert.equal(field("Rollback record link").hidden, false);
 assert.match(field("Rollback record link").textContent,/previous year and settings.*restore operator.*restore actions.*stop criteria/);
 const practiceEntry=[...ui.existing.entries()].find(([key,value])=>key.startsWith(state.TRANSITION_STORAGE_PREFIX)&&JSON.parse(value).run?.mode==="rehearsal"&&JSON.parse(value).run.id===draftRunId);
 ui.$("transition-run").value=JSON.parse(practiceEntry[1]).run.id;await ui.$("transition-run").emit("change");
 const reload=browser(ui.existing);const recovery=reload.$("transition-dialog").find(node=>node.tagName==="label"&&node.textContent.startsWith("Recovery notes document link"));
 assert.equal(recovery.find(node=>node.tagName==="input").value,handoff.records.rollbackUrl);
 assert.doesNotMatch(recovery.textContent,/launch rollback plan/);
});

test("rehearsal review opens only its private provisioner-owned source and never transfers to legacy save",async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);ui.$("transition-run-name").value="Private fixture";await startRun(ui);await importMock(ui);await reviewMock(ui);
 const key=links.annualLinkStorageKey("2027-2028")+":"+ui.saved().run.id;
 const draft=JSON.parse(ui.existing.get(key));assert.equal(draft.mock.controlCenterUrl,mockHandoff().mock.controlCenterUrl);
 assert.equal(ui.dispatched.filter(event=>event.type==="transition:annual-settings-draft").length,0);
 assert.equal(ui.$("transition-steps").find(node=>node.href===draft.mock.controlCenterUrl)?.target,"_blank");
 assert.match(ui.$("transition-steps").textContent,/only saves links in this browser/);
 const exported=state.exportProgress(ui.saved(),definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS);
 assert.doesNotMatch(exported,/private_mock_center|private_mock_script|annual_points/);
 await ui.$("transition-print").click();assert.doesNotMatch(ui.$("transition-print-sheet").textContent,/private_mock_center|private_mock_script|annual_points/);
 const reload=browser(ui.existing);await reload.go("T02");assert.ok(reload.$("transition-steps").find(node=>node.href===draft.mock.controlCenterUrl));
 reload.$("transition-run-name").value="Other fixture";await startRun(reload);await reload.go("T02");
 assert.equal(reload.$("transition-steps").find(node=>node.href===draft.mock.controlCenterUrl),null);
 assert.equal(JSON.parse(ui.existing.get(key)).mock.controlCenterUrl,draft.mock.controlCenterUrl);
});

test("mock review requires seven links and a separate center; stale context cannot overwrite newer run evidence",async()=>{
 const a=browser();a.$("transition-run-mode").value="rehearsal";a.$("transition-run-name").value="Mock context";await startRun(a);await a.go("T02");await reviewMock(a);assert.match(a.$("transition-steps").textContent,/Enter all seven/);
 await importMock(a);await reviewMock(a);const b=browser(a.existing);await b.go("T02");
 const centerInput=ui=>ui.$("transition-saved-tools").find(node=>node.tagName==="label"&&node.textContent.startsWith("Private mock Control Center")).find(node=>node.tagName==="input");
 centerInput(a).value="https://docs.google.com/spreadsheets/d/new_private_mock_center_1234567890/edit";await reviewMock(a);
 const key=links.annualLinkStorageKey("2027-2028")+":"+a.saved().run.id,newer=a.existing.get(key);await reviewMock(b);
 assert.equal(a.existing.get(key),newer);assert.match(b.$("transition-steps").textContent,/changed in another tab/);
});

test("real handoff compares supplied receipt locally and rejects private mock context",async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);ui.$("transition-run-name").value="Production review";ui.$("transition-run-mode").value="production";await startRun(ui);
 await importMock(ui);const action=()=>ui.$("transition-steps").find(node=>node.tagName==="button"&&node.textContent==="Compare saved links with setup summary");await action().click();
 assert.match(ui.$("transition-steps").textContent,/Real handoff cannot use the mock context/);assert.equal(ui.dispatched.filter(e=>e.type==="transition:annual-settings-draft").length,0);
 const value=mockHandoff();delete value.mock;await importMock(ui,value);await action().click();
 assert.equal(ui.dispatched.filter(e=>e.type==="transition:annual-settings-draft").length,0);
 assert.match(ui.$("transition-steps").textContent,/Links saved on this device/);
 assert.equal(Object.keys(JSON.parse(ui.existing.get(links.annualLinkStorageKey("2027-2028")+":"+ui.saved().run.id)).links).length,7);
});

test("five-step mock UI permits skips and later checks but denies activation", async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);ui.$("transition-run-name").value="Five-step rehearsal";await startRun(ui);
 await ui.go("T02");await ui.choose("T02","skipped");assert.equal(ui.saved().steps.T02,undefined);
 await ui.reason("T02","Mock setup skipped");await ui.choose("T02","skipped");assert.equal(ui.$("transition-next").disabled,false);assert.equal(ui.$("transition-dialog").dataset.mockMode,"true");
 await ui.$("transition-next").click();assert.equal(ui.$("transition-step-picker").value,"T03");
 await ui.go("T04");for (const check of definitions.TRANSITION_CHECKS.filter(c => c.step === "T04" && state.checkApplies(c, "rehearsal"))) await ui.choose(check.id,"passed");await ui.choose("T04","complete");
 await ui.go("T05");await ui.choose("T05","complete");assert.equal(ui.saved().steps.T05,undefined);assert.match(ui.$("transition-status").textContent,/NO-GO/);
 await ui.reason("T05","NO-GO; cleanup recorded privately");await ui.choose("T05","skipped");
 const reload=browser(ui.existing);assert.equal(reload.saved().steps.T02,"skipped");assert.equal(reload.saved().steps.T04,"complete");
});

test("UI imports into a new run, preserves corrupt originals, and rejects malformed import without writes", async () => {
  const key = state.storageKey("2027-2028", "damaged");
  const existing = new Map([[key, "{broken"], ["asmeHubTransitionSelectedRunV2:2027-2028", "damaged"]]);
  const ui = browser(existing);
  assert.match(ui.$("transition-status").textContent, /Existing saved data was not changed/);
  const before = [...existing.entries()];
  await ui.go("T01"); await ui.choose("T01", "complete");
  assert.deepEqual([...existing.entries()], before);
  const input = ui.$("transition-import");
  input.files = [{ size: 7, text: async () => "garbage" }]; await input.emit("change");
  assert.deepEqual([...existing.entries()], before);
  const exported = state.exportProgress(state.emptyProgress("2027-2028", state.createTransitionRun("Imported rehearsal", "rehearsal", "incoming")), definitions.TRANSITION_STEPS, definitions.TRANSITION_CHECKS);
  input.files = [{ size: exported.length, text: async () => exported }]; await input.emit("change");
  assert.equal(existing.get(key), "{broken");
  assert.notEqual(ui.saved().run.id, "incoming");
  assert.notEqual(ui.saved().run.id, "damaged");
  assert.equal(ui.saved().run.name, "Imported rehearsal (import)");
});

test("legacy UI migration preserves the original and saves a separate recheck run", async () => {
  const old = JSON.stringify({ version: 1, guideVersion: "officer-transition-guide-5", year: "2027-2028", savedAt: null, steps: { T01: "complete" }, checks: {} });
  const key = `${state.TRANSITION_LEGACY_STORAGE_PREFIX}2027-2028`;
  const existing = new Map([[key, old]]);
  const ui = browser(existing);
  assert.match(ui.$("transition-status").textContent, /The guide changed since this checklist was last used/);
  await ui.go("T01"); await ui.choose("V20", "passed"); await ui.choose("T01", "complete");
  assert.equal(existing.get(key), old);
  assert.equal(ui.saved().run.mode, "rehearsal");
  assert.equal(ui.saved().run.id, "legacy");
});


test("guide uses reviewed shared-resource references and updates ordinary editor links without a second fetch", async () => {
  const ui = browser(new Map(), [{ id: "officer-handoff", title: "Private officer handoff", url: "https://drive.google.com/drive/folders/reviewed" }, { id: "handoff-checklist", title: "Private checklist", url: "javascript:invalid" }]);
  await ui.go("T01");
  assert.match(ui.$("transition-steps").textContent, /Private officer handoff/);
  assert.doesNotMatch(ui.$("transition-steps").textContent, /Private checklist/);
  ui.document.dispatchEvent({ type: "transition:resources-updated", detail: { resources: [{ id: "website-editor", title: "WordPress normal editor", url: "https://org.osu.edu/asme/wp-admin/" }] } });
  await ui.go("T04");
  assert.match(ui.$("transition-steps").textContent, /WordPress normal editor/);
  assert.equal(ui.$("transition-steps").find(node => node.href === "https://org.osu.edu/asme/wp-admin/")?.target, "_blank");
});

test("annual-link drafts stay isolated between same-year runs", async () => {
  const ui = browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);
  ui.$("transition-run-name").value = "Copy set A"; await startRun(ui);
  const a = ui.saved().run.id;
  await ui.go("T02");
  const label = ui.$("transition-saved-tools").find(node => node.tagName === "label" && node.textContent.startsWith("Points Master (officer edit link)"));
  const help = ui.$("transition-steps").find(node => node.className.includes("transition-step2-help"));
  assert.equal(help.find(node => node === label), label);
  assert.equal(help.open, false);
  const editor = label.parent;
  const details = editor.parent;
  assert.equal(editor.id, "transition-annual-links-form");
  assert.equal(details.parent, ui.$("transition-saved-tools"));
  const edit = ui.$("transition-steps").find(node => node.tagName === "button" && node.textContent === "Edit saved links");
  await edit.click();
  assert.equal(details.open, true);
  assert.match(ui.$("transition-saved-tools-context").textContent, /Copy set A.*2027–2028.*Practice/);
  label.find(node => node.tagName === "input").value = "https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz123456789/edit";
  const form = ui.$("transition-dialog").find(node => node.id === "transition-annual-links-form");
  await form.emit("submit");
  const key = `${links.annualLinkStorageKey("2027-2028")}:${a}`;
  assert.match(ui.existing.get(key), /abcdefghijklmnopqrstuvwxyz/);
  await ui.go("T04");
  assert.equal(label.parent, editor);
  assert.equal(details.parent, ui.$("transition-saved-tools"));
  assert.ok(ui.$("transition-steps").find(n => n.tagName === "ol" && n.className === "transition-procedure"));
  assert.ok(ui.$("transition-steps").find(n => n.className === "transition-confirmation"));
  ui.$("transition-run-name").value = "Copy set B"; await startRun(ui);
  await ui.go("T02");
  const bLabel = ui.$("transition-saved-tools").find(node => node.tagName === "label" && node.textContent.startsWith("Points Master (officer edit link)"));
  assert.equal(bLabel.find(node => node.tagName === "input").value, "");
  assert.equal(bLabel, label);
  assert.match(ui.$("transition-saved-tools-context").textContent, /Copy set B.*2027–2028.*Practice/);
  assert.match(ui.existing.get(key), /abcdefghijklmnopqrstuvwxyz/);
});


test("two tabs of one run preserve newer evidence and require explicit reload before another save", async () => {
 const a=browser();a.$("transition-run-name").value="Concurrent run";await startRun(a);
 const b=browser(a.existing);
 await a.go("T01");await a.reason("T01","Saved by first tab");
 await b.go("T01");await b.reason("T01","Stale second-tab overwrite");
 assert.equal(a.saved().reasons.T01,"Saved by first tab");
 assert.match(b.$("transition-status").textContent,/changed in another browser tab/);
 await b.$("transition-run-reload").click();
 assert.equal(b.saved().reasons.T01,"Saved by first tab");
 await b.reason("T01","Reconciled after reload");
 assert.equal(a.saved().reasons.T01,"Saved by first tab");
 assert.match(b.$("transition-status").textContent,/saved note changed/);
 await b.$("transition-steps").find(n=>n.className==="transition-evidence"&&n.dataset.evidenceId==="T01").find(n=>n.tagName==="button"&&n.textContent==="Discard draft").click();
 await b.reason("T01","Reconciled after reload");
 assert.equal(a.saved().reasons.T01,"Reconciled after reload");
});

test("shared reference refresh preserves unsaved reason and observation controls", async () => {
 const ui=browser();await ui.go("T01");
 const form=ui.$("transition-steps").find(node=>node.className==="transition-evidence");
 const input=form.find(node=>node.tagName==="textarea");input.value="Unsubmitted reason";
 ui.document.dispatchEvent({type:"transition:resources-updated",detail:{resources:[{id:"officer-handoff",title:"Refreshed handoff",url:"https://example.org/handoff"}]}});
 assert.equal(ui.$("transition-steps").find(node=>node.className==="transition-evidence"),form);
 assert.equal(input.value,"Unsubmitted reason");
 assert.match(ui.$("transition-steps").textContent,/Refreshed handoff/);
});

test("guide resolves shared handoff references for its target year independently of dashboard selection", async () => {
 const reference=(year,url)=>({resource_id:"officer-handoff",label:`Handoff ${year}`,url,category:"Operations",roles:"all",sort_order:1,enabled:true,academic_year:year});
 const ui=browser(new Map(),{resources:[{id:"officer-handoff",title:"Dashboard old handoff",url:"https://example.org/old"}],defaults:[],records:[reference("2026-2027","https://example.org/old"),reference("2027-2028","https://example.org/target")]});
 await ui.go("T01");
 assert.equal(ui.$("transition-steps").find(node=>node.href==="https://example.org/target")?.target,"_blank");
 assert.equal(ui.$("transition-steps").find(node=>node.href==="https://example.org/old"),null);
});


test("a stale same-run annual link form cannot replace a newer draft even when its own fields were unchanged", async () => {
 const a=browser();a.$("transition-run-name").value="Concurrent links";await startRun(a);
 const b=browser(a.existing);await a.go("T02");await b.go("T02");
 const findInput=ui=>ui.$("transition-saved-tools").find(node=>node.tagName==="label"&&node.textContent.startsWith("Points Master (officer edit link)")).find(node=>node.tagName==="input");
 const submit=ui=>ui.$("transition-dialog").find(node=>node.id==="transition-annual-links-form").emit("submit");
 findInput(a).value="https://docs.google.com/spreadsheets/d/newestAnnualPointsMaster1234567890/edit";await submit(a);
 const key=`${links.annualLinkStorageKey("2027-2028")}:${a.saved().run.id}`,newest=a.existing.get(key);
 await submit(b); // stale empty fields matched b's old in-memory baseline, but not current storage
 assert.equal(a.existing.get(key),newest);
 assert.match(b.$("transition-steps").textContent,/Annual links changed in another tab/);
});

test("clearing a legacy annual draft masks it for the migrated run and preserves the old original", async () => {
 const year="2027-2028";
 const legacyProgress=JSON.stringify({version:1,guideVersion:"officer-transition-guide-5",year,savedAt:null,steps:{},checks:{}});
 const original=JSON.stringify({schema:1,type:links.ANNUAL_HANDOFF_TYPE,year,links:{pointsMaster:"https://docs.google.com/spreadsheets/d/legacyAnnualPointsMaster1234567890/edit"}});
 const existing=new Map([[`${state.TRANSITION_LEGACY_STORAGE_PREFIX}${year}`,legacyProgress],[links.annualLinkStorageKey(year),original]]);
 const ui=browser(existing);await ui.go("T02");
 const clear=ui.$("transition-dialog").find(node=>node.tagName==="button"&&node.textContent==="Clear saved links for this run");await clear.click();
 assert.equal(existing.get(links.annualLinkStorageKey(year)),original);
 const reload=browser(existing);await reload.go("T02");
 const label=reload.$("transition-saved-tools").find(node=>node.tagName==="label"&&node.textContent.startsWith("Points Master (officer edit link)"));
 assert.equal(label.find(node=>node.tagName==="input").value,"");
});


test('named sixteen-step production migration preserves raw original and cannot authorize launch', async()=>{
 const old={version:2,guideVersion:'officer-transition-guide-6',year:'2027-2028',run:state.createTransitionRun('Historical production','production','older'),savedAt:null,steps:Object.fromEntries(Array.from({length:16},(_,i)=>['T'+String(i+1).padStart(2,'0'),'complete'])),checks:Object.fromEntries(definitions.TRANSITION_CHECKS.filter(c=>Number(c.id.slice(1))<=10).map(c=>[c.id,'passed'])),reasons:{},notes:{T16:'Historical cleanup receipt'}};
 const raw=JSON.stringify(old),key=state.storageKey(old.year,'older');
 const existing=new Map([[key,raw]]),ui=browser(existing);
 assert.equal(existing.get(key),raw);await ui.go('T05');await ui.choose('T05','complete');assert.equal(existing.get(key),raw);
 await ui.go('T01');await ui.choose('V20','passed');
 assert.equal(existing.get(key+':officer-transition-guide-6-backup'),raw);
 assert.equal(ui.saved().steps.T05,'in_progress');assert.equal(ui.saved().checks.V01,'needs_recheck');
 assert.match(ui.saved().notes.T05,/Historical cleanup receipt/);
});

test('saved imports and new runs remain usable when only selection storage fails',async()=>{
 const ui=browser(new Map(),[],true);ui.$('transition-run-name').value='Discoverable run';await startRun(ui);assert.equal(ui.saved().run.name,'Discoverable run');
 const originalKey=state.storageKey('2027-2028',ui.saved().run.id),original=ui.existing.get(originalKey);
 const production={...state.emptyProgress('2027-2028',state.createTransitionRun('Ready record','production','incoming')),steps:Object.fromEntries(definitions.TRANSITION_STEPS.map(s=>[s.id,'complete'])),checks:Object.fromEntries(definitions.TRANSITION_CHECKS.map(c=>[c.id,'passed']))};
 const text=state.exportProgress(production,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS),input=ui.$('transition-import');input.files=[{size:text.length,text:async()=>text}];await input.emit('change');
 assert.equal(ui.existing.get(originalKey),original);assert.equal(ui.saved().run.name,'Ready record (import)');assert.equal(ui.saved().steps.T05,'in_progress');assert.equal(ui.saved().checks.V10,'needs_recheck');assert.doesNotMatch(ui.$('transition-status').textContent,/Import failed/);
});

test('empty-string annual corruption is protected and backed up by explicit clear',async()=>{
 const progress=state.emptyProgress('2027-2028',state.createTransitionRun('Damaged annual draft','rehearsal','draft')),key=links.annualLinkStorageKey(progress.year)+':draft';
 const existing=new Map([[state.storageKey(progress.year,'draft'),JSON.stringify(progress)],[key,'']]),ui=browser(existing);await ui.go('T02');
 const form=ui.$('transition-dialog').find(node=>node.id==='transition-annual-links-form');await form.emit('submit');assert.equal(existing.get(key),'');assert.match(ui.$('transition-steps').textContent,/unreadable/);
 const clear=ui.$('transition-dialog').find(node=>node.tagName==='button'&&node.textContent==='Clear saved links for this run');await clear.click();
 assert.ok([...existing].some(([k,v])=>k.startsWith(key+':corrupt-backup-')&&v===''));
 assert.equal(existing.has(key),false);
});

test('new instructions render the five-case table in guide and print without cross-run links', async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui); ui.$('transition-run-name').value='MOCK copy review'; await startRun(ui);
 await importMock(ui); await reviewMock(ui); await ui.go('T03');
 const table=ui.$('transition-steps').find(node=>node.tagName==='table'); assert.ok(table);
 assert.match(table.textContent,/missing-profile exception OPEN/);
 assert.ok(ui.$('transition-steps').find(node=>node.href?.includes('annual_points_1234567890123456')));
 await ui.$('transition-print').click(); assert.match(ui.$('transition-print-sheet').textContent,/Five fictional check-in submissions/);
 assert.match(ui.$('transition-print-sheet').textContent,/cleanup: Not yet/);
 ui.$('transition-run-name').value='Other MOCK'; await startRun(ui); await ui.go('T03');
 assert.equal(ui.$('transition-steps').find(node=>node.href?.includes('annual_points_1234567890123456')),null);
});

test('private checklist and receipt links survive reload but stay out of progress and print',async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui); ui.$('transition-run-name').value='Private records'; await startRun(ui);
 const bundle=mockHandoff();bundle.records={checklistUrl:'https://docs.google.com/document/d/private_checklist/edit',receiptUrl:'https://docs.google.com/document/d/private_receipt/edit'};
 await importMock(ui,bundle);await reviewMock(ui);await ui.go('T01');
 assert.ok(ui.$('transition-steps').find(node=>node.href===bundle.records.checklistUrl));
 const reload=browser(ui.existing);await reload.go('T02');assert.ok(reload.$('transition-steps').find(node=>node.href===bundle.records.receiptUrl));
 assert.doesNotMatch(state.exportProgress(reload.saved(),definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS),/private_receipt|private_checklist/);
 await reload.$('transition-print').click();assert.doesNotMatch(reload.$('transition-print-sheet').textContent,/private_receipt|private_checklist/);
});

test('disposed blockers and skipped activation visibly retain missing rehearsal closeout',async()=>{
 const ui=browser(); ui.$("transition-run-mode").value = "rehearsal"; await startRun(ui);ui.$('transition-run-name').value='Blocked MOCK';await startRun(ui);
 for(const step of definitions.TRANSITION_STEPS){await ui.go(step.id);if(step.id==='T05'){await ui.reason('T05','Rehearsal only');await ui.choose('T05','skipped');}else await ui.choose(step.id,'blocked');}
 assert.match(ui.$('transition-summary').textContent,/Open the unfinished steps to resolve their blockers/);
 assert.equal(ui.saved().steps.T05,'skipped');
 assert.match(ui.$('transition-summary').textContent,/Cleanup: Not yet. Practice results: Not yet/);
 assert.match(ui.$('transition-readiness').textContent,/Private rehearsal not complete/);
});

test('rehearsal UI shows scoped GO without production approvals and keeps optional notes collapsed',async()=>{
 const p={...state.emptyProgress('2027-2028',state.createTransitionRun('Completed MOCK','rehearsal','finished')),steps:Object.fromEntries(definitions.TRANSITION_STEPS.map(s=>[s.id,s.launch?'skipped':'complete'])),checks:Object.fromEntries(definitions.TRANSITION_CHECKS.filter(c=>state.checkApplies(c,'rehearsal')).map(c=>[c.id,'passed'])),reasons:{T05:'Rehearsal only'}};
 const existing=new Map([[state.storageKey(p.year,p.run.id),JSON.stringify(p)],['asmeHubTransitionSelectedRunV2:2027-2028',p.run.id]]);
 const ui=browser(existing);assert.match(ui.$('transition-readiness').textContent,/GO — private rehearsal complete/);assert.match(ui.$('transition-launch-summary').textContent,/Practice run for 2027–28 · 21 of 21 tasks done/);assert.equal(ui.$('transition-launch-progress').value,21);assert.equal(ui.$('transition-launch-progress').max,21);
 await ui.go('T03');assert.equal(ui.$('transition-steps').find(n=>n.dataset.transitionControl==='V12'),null);
 assert.match(ui.$('transition-steps').textContent,/Production checks — not part of this rehearsal/);
 assert.doesNotMatch(ui.$('transition-steps').textContent,/V20 disposition|disposition reason/);
 const optional=ui.$('transition-steps').find(n=>n.className==='transition-evidence-details');assert.equal(optional.open,false);
 await ui.$('transition-print').click();assert.match(ui.$('transition-print-sheet').textContent,/GO — private rehearsal complete/);assert.match(ui.$('transition-print-sheet').textContent,/not required for this rehearsal/);
 assert.equal(ui.saved().checks.V12,undefined);
});

test('choosing skip opens one plain-language reason and saving it records the skip',async()=>{
 const ui=browser();ui.$('transition-run-name').value='Skip flow MOCK';await startRun(ui);await ui.go('T02');await ui.choose('T02','skipped');assert.notEqual(ui.saved().steps.T02,'skipped');
 const opened=ui.$('transition-steps').find(n=>n.className==='transition-evidence-details'&&n.open);assert.ok(opened);assert.match(opened.textContent,/Why are you skipping this/);
 await ui.reason('T02','Retained prepared bundle');assert.equal(ui.saved().steps.T02,'skipped');assert.equal(ui.saved().reasons.T02,'Retained prepared bundle');
});

test("new officer checklists default to real handoff without fictional exercise gates", async () => {
  const ui = browser();
  assert.equal(ui.$("transition-run-mode").value, "production");
  await startRun(ui);
  assert.equal(ui.saved().run.mode, "production");
  assert.equal(ui.$("transition-checklist-options").open, false);
  await ui.go("T03");
  assert.equal(ui.$("transition-steps").find(node => node.className === "transition-test-cases"), null);
  for (const id of ["V03", "V04", "V23", "V24", "V25", "V26"]) {
    assert.equal(state.checkApplies(definitions.TRANSITION_CHECKS.find(check => check.id === id), "production"), false);
  }
  assert.doesNotMatch(ui.$("transition-readiness").textContent, /NO-GO|V\d\d/);
});

test("Guide 9 migration keeps practice mode and evidence while reopening changed real handoff reviews", () => {
  for (const mode of ["production", "rehearsal"]) {
    const old = state.emptyProgress("2027-2028", state.createTransitionRun("Existing checklist", mode, "saved-run"));
    old.guideVersion = "officer-transition-guide-9";
    for (const check of definitions.TRANSITION_CHECKS) old.checks[check.id] = "passed";
    for (const step of definitions.TRANSITION_STEPS) old.steps[step.id] = "complete";
    if (mode === "rehearsal") { old.steps.T05 = "skipped"; old.reasons.T05 = "Rehearsal only"; }
    old.notes.T01 = "Existing access evidence";
    const upgraded = state.migrateProgress(old, old.year, definitions.TRANSITION_STEPS, definitions.TRANSITION_CHECKS);
    assert.equal(upgraded.run.mode, mode);
    assert.equal(upgraded.notes.T01, old.notes.T01);
    assert.equal(upgraded.checks.V16, mode === "production" ? "needs_recheck" : "passed");
    assert.equal(upgraded.steps.T05, "in_progress");
    assert.equal(old.guideVersion, "officer-transition-guide-9");
    assert.equal(old.checks.V16, "passed");
  }
});

 test("empty real-handoff receipt action cannot dispatch or imply verified links", async()=>{
 const ui=browser();await ui.go("T02");await reviewMock(ui);
 assert.match(ui.$("transition-steps").textContent,/Enter all seven supplied annual links/);
 assert.equal(ui.dispatched.filter(e=>e.type==="transition:annual-settings-draft").length,0);
 const form=ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form");await form.emit("submit");
 assert.match(ui.$("transition-dialog").textContent,/Empty link list saved on this device. No links, access or readiness were verified/);
 });

test("officer action links stay direct while technical help collapses and missing links consolidate",async()=>{
 const ui=browser();await ui.go("T02");
 const step=ui.$("transition-steps");
 const help=step.find(n=>n.tagName==="details"&&n.children.some(c=>c.tagName==="summary"&&c.textContent==="More help for this step"));
 assert.ok(help);assert.equal(Boolean(help.open),false);
 assert.ok(help.find(n=>n.tagName==="a"&&n.href.endsWith("annual-points-setup.md")));
 const warnings=[];function walk(n){if(n.className==="transition-warning"&&n.textContent.startsWith("Missing for this checklist:"))warnings.push(n);for(const c of n.children)walk(c);}walk(step);
 assert.equal(warnings.length,1);assert.match(warnings[0].textContent,/President/);
});

test("final review names pending reviews by step and jumps to the selected work",async()=>{
 const ui=browser();await ui.go("T05");
 const section=ui.$("transition-steps").find(n=>n.className.includes("transition-pending-reviews"));
 assert.ok(section);assert.match(section.textContent,/Reviews still needed/);
 const first=definitions.TRANSITION_STEPS[0];
 const jump=section.find(n=>n.tagName==="button"&&n.textContent.includes(first.productionTitle||first.title));
 assert.ok(jump);await jump.click();assert.equal(ui.$("transition-step-picker").value,"T01");
});

// A mode-specific route must not hide the cleanup safeguards supplied by the guide.
test('Real handoff activation is explicit in the screen and printout',async()=>{
 const ui=browser();await ui.go('T05');
 const screen=ui.$('transition-steps').textContent;
 assert.match(screen,/Config!B5 to LIVE/);assert.doesNotMatch(screen,/skip activation with the reason Rehearsal only/);
 await ui.$('transition-print').click();
 for(const text of [screen,ui.$('transition-print-sheet').textContent]) {
  assert.match(text,/is_active=TRUE and is_current=TRUE/);
  assert.match(text,/previous year’s is_current to FALSE/);
  assert.match(text,/approved Form intake state/);
  assert.match(text,/rollback plan/);
 }
});

test('Practice cleanup screen includes the closed-intake and formula-preservation procedure',async()=>{
 const ui=browser();ui.$('transition-run-mode').value='rehearsal';await startRun(ui);await ui.go('T05');
 const text=ui.$('transition-steps').textContent;assert.match(text,/previews and backs up MOCK attendance/);assert.match(text,/every Events form_open checkbox FALSE/);assert.match(text,/Never clear formula tabs/);await ui.$('transition-print').click();assert.match(ui.$('transition-print-sheet').textContent,/previews and backs up MOCK attendance/);
});

test('progress advances on passed reviews, ignores blockers, and falls when a review needs recheck', async () => {
 const ui=browser(); await ui.go('T01');
 const total=definitions.TRANSITION_STEPS.length+definitions.TRANSITION_CHECKS.filter(c=>state.checkApplies(c,'production')).length;
 assert.equal(ui.$('transition-progress').max,total);
 assert.equal(ui.$('transition-progress').value,0);
 await ui.choose('V20','passed');
 assert.equal(ui.$('transition-progress').value,1);
 assert.match(ui.$('transition-completion').textContent,/0 of 5 steps done/);
 await ui.choose('T01','blocked'); assert.equal(ui.$('transition-progress').value,1);
 await ui.choose('V20','needs_recheck'); assert.equal(ui.$('transition-progress').value,0);
 assert.match(ui.$('transition-progress-help').textContent,/Saved automatically on this device/);
});

test('reset starts at zero, preserves the old checklist and copies saved links; cancel changes nothing', async () => {
 const ui=browser(); await startRun(ui);
 await ui.choose('V20','passed'); await ui.reason('T01','Original evidence');
 await importMock(ui); await ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form').emit('submit');
 const original=ui.saved(),key=state.storageKey('2027-2028',original.run.id),raw=ui.existing.get(key);
 const linksKey=`${links.annualLinkStorageKey('2027-2028')}:${original.run.id}`,linkRaw=ui.existing.get(linksKey);
 await ui.$('transition-reset').click(); await ui.$('transition-reset-cancel').click();
 assert.equal(ui.saved().run.id,original.run.id); assert.equal(ui.existing.get(key),raw);
 await ui.$('transition-reset').click(); await ui.$('transition-reset-confirm').click();
 const fresh=ui.saved(); assert.notEqual(fresh.run.id,original.run.id); assert.equal(fresh.run.mode,original.run.mode);
 assert.deepEqual(fresh.steps,{});assert.deepEqual(fresh.checks,{});assert.deepEqual(fresh.notes,{});assert.deepEqual(fresh.reasons,{});
 assert.equal(ui.$('transition-progress').value,0);assert.equal(ui.$('transition-step-picker').value,'T01');
 assert.equal(ui.existing.get(key),raw); assert.equal(ui.existing.get(linksKey),linkRaw);
 assert.equal(ui.existing.get(`${links.annualLinkStorageKey('2027-2028')}:${fresh.run.id}`),linkRaw);
 ui.$('transition-run').value=original.run.id; await ui.$('transition-run').emit('change'); assert.deepEqual(ui.saved(),original);
});

test('reset refuses stale evidence and stale annual links from another tab',async()=>{
 for(const changed of ['progress','links']) {
  const ui=browser(); await startRun(ui);const before=ui.saved();
  await ui.$('transition-reset').click();
  const key=changed==='progress'?state.storageKey('2027-2028',before.run.id):`${links.annualLinkStorageKey('2027-2028')}:${before.run.id}`;
  ui.existing.set(key,changed==='progress'?JSON.stringify({...before,notes:{T01:'Newer evidence'}}):JSON.stringify(mockHandoff()));
  const newest=ui.existing.get(key);await ui.$('transition-reset-confirm').click();
  assert.equal(ui.$('transition-run').value,before.run.id);assert.equal(ui.existing.get(key),newest);
  assert.match(ui.$('transition-status').textContent,/changed in another tab/);
 }
});

test('reset preserves a year-only legacy checklist in the selector with its historical bytes',async()=>{
 const year='2027-2028',raw=JSON.stringify({version:1,guideVersion:'officer-transition-guide-5',year,savedAt:null,steps:{T01:'complete'},checks:{},notes:{T01:'Historical observation'}});
 const oldKey=`${state.TRANSITION_LEGACY_STORAGE_PREFIX}${year}`,ui=browser(new Map([[oldKey,raw]]));
 const oldId=ui.$('transition-run').value;
 await ui.$('transition-reset').click();await ui.$('transition-reset-confirm').click();
 assert.notEqual(ui.saved().run.id,oldId);
 assert.ok(ui.$('transition-run').children.some(n=>n.value===oldId));
 assert.equal(ui.existing.get(oldKey),raw);
 assert.equal(ui.existing.get(state.storageKey(year,oldId)+':officer-transition-guide-5-backup'),raw);
 ui.$('transition-run').value=oldId;await ui.$('transition-run').emit('change');
 assert.match(ui.saved().notes.T01,/Historical observation/);
});

test('Step 1 owns setup controls and Start uses typed year without a separate Use year click',async()=>{
 const ui=browser();await ui.go('T01');assert.ok(ui.$('transition-steps').find(n=>n===ui.$('transition-checklist-options')));
 ui.$('transition-year').value='2028';await startRun(ui);
 const runId=ui.$('transition-run').value;assert.equal(JSON.parse(ui.existing.get(state.storageKey('2028-2029',runId))).year,'2028-2029');
 await ui.go('T02');assert.equal(ui.$('transition-steps').find(n=>n===ui.$('transition-checklist-options')),null);
 assert.equal(ui.$('transition-checklist-options').parent,ui.$('transition-setup-home'));
});

test('setup result paste saves seven links with existing private records; rejects wrong year and Practice in real handoff',async()=>{
 const ui=browser();ui.$('transition-run-mode').value='rehearsal';await startRun(ui);await importMock(ui,{...mockHandoff(),records:{checklistUrl:'https://example.org/checklist'}});
 await ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form').emit('submit');
 const key=`${links.annualLinkStorageKey('2027-2028')}:${ui.saved().run.id}`;
 const paste=async value=>{await ui.go('T02');const form=ui.$('transition-steps').find(n=>n.className==='transition-setup-transfer');form.find(n=>n.tagName==='textarea').value=JSON.stringify(value);await form.emit('submit');};
 await paste(mockHandoff());assert.equal(Object.keys(JSON.parse(ui.existing.get(key)).links).length,7);assert.equal(JSON.parse(ui.existing.get(key)).records.checklistUrl,'https://example.org/checklist');
 const before=ui.existing.get(key);await paste({...mockHandoff(),year:'2028-2029'});assert.equal(ui.existing.get(key),before);assert.match(ui.$('transition-status').textContent,/selected transition year/);
 ui.$('transition-run-mode').value='production';await startRun(ui);await paste(mockHandoff());assert.match(ui.$('transition-status').textContent,/Practice files/);
});

test('changing typed year lists its saved checklists and Continue loads them without creating another run',async()=>{
 const make=year=>state.emptyProgress(year,state.createTransitionRun('Saved '+year,'production',year));
 const a=make('2027-2028'),b=make('2028-2029');const existing=new Map([[state.storageKey(a.year,a.run.id),JSON.stringify(a)],[state.storageKey(b.year,b.run.id),JSON.stringify(b)]]);
 const ui=browser(existing);await ui.go('T01');const count=existing.size;
 ui.$('transition-year').value='2028';await ui.$('transition-year').emit('change');assert.equal(ui.$('transition-run').value,b.run.id);assert.equal(existing.size,count);
 ui.$('transition-year').value='2027';await ui.$('transition-run-continue').click();assert.equal(ui.$('transition-run').value,a.run.id);assert.equal(existing.size,count);
});

test("typing a year then changing purpose never restores a different year",async()=>{
 const ui=browser();await ui.go("T01");
 const year=ui.$("transition-year"),mode=ui.$("transition-run-mode");
 year.value="2032";await year.emit("input");
 assert.equal(ui.$("transition-guide-year").textContent,"2032–2033");
 mode.value="rehearsal";await mode.emit("change");
 year.value="2027";mode.value="production";await mode.emit("change");
 assert.equal(year.value,"2027");
 assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Real handoff");
 year.value="2098";await year.emit("input");await mode.emit("change");
 assert.equal(year.value,"2098");
 assert.match(ui.$("transition-start-context").textContent,/reserved/);
 assert.equal(ui.$("transition-run").value,"");
});

test('choose Practice before changing the year preserves the intended new-checklist purpose',async()=>{
 const ui=browser();await ui.go('T01');ui.$('transition-run-mode').value='rehearsal';ui.$('transition-year').value='2028';await ui.$('transition-year').emit('change');
 assert.equal(ui.$('transition-run-mode').value,'rehearsal');await startRun(ui);
 const result=JSON.parse(ui.existing.get(state.storageKey('2028-2029',ui.$('transition-run').value)));assert.equal(result.run.mode,'rehearsal');
});

 test('completion button records the step only after its reviews and navigation does not advance progress',async()=>{
 const ui=browser();await startRun(ui);
 const finish=()=>ui.$('transition-steps').find(n=>n.tagName==='button'&&n.textContent==='Continue to file setup');
 assert.equal(finish().disabled,true);const before=ui.$('transition-progress').value;
 await ui.$('transition-next').emit('click');assert.equal(ui.$('transition-progress').value,before);await ui.go('T01');
 await ui.choose('V20','passed');assert.equal(finish().disabled,false);const reviews=ui.$('transition-progress').value;
 await finish().click();assert.equal(ui.saved().steps.T01,'complete');assert.equal(ui.$('transition-progress').value,reviews+1);assert.equal(ui.$('transition-step-picker').value,'T02');
 });

test('reload keeps the selected non-default year and its saved progress',async()=>{
 const ui=browser();ui.$('transition-year').value='2040';ui.$('transition-run-mode').value='rehearsal';await startRun(ui);await ui.choose('V20','passed');
 const again=browser(ui.existing);assert.equal(again.$('transition-guide-year').textContent,'2040–2041');assert.equal(again.$('transition-progress').value,1);assert.equal(again.$('transition-run-mode').value,'rehearsal');
});

test('first upgraded load restores latest valid saved year without a year pointer',async()=>{
 const ui=browser();ui.$('transition-year').value='2040';ui.$('transition-run-mode').value='rehearsal';await startRun(ui);await ui.choose('V20','passed');
 ui.existing.delete('asmeHubTransitionSelectedYearV2');ui.existing.set(state.storageKey('2042-2043','bad'),JSON.stringify({year:'2042-2043',savedAt:'2099-01-01'}));
 const again=browser(ui.existing);assert.equal(again.$('transition-guide-year').textContent,'2040–2041');assert.equal(again.$('transition-progress').value,1);
});


test("student walkthrough is the first help destination for initial steps", async () => {
 const ui=browser();
 for (const [id,anchor] of [["T01","1-choose-your-year"],["T02","2-prepare-this-years-files"],["T03","3-check-attendance-and-finances"]]) {
  await ui.go(id);
  const help=ui.$("transition-steps").find(n=>n.className==="transition-maintainer-resources");
  const first=help.find(n=>n.tagName==="a");assert.ok(first.href.endsWith(`student-walkthrough.md#${anchor}`));
  const glossary=ui.$("transition-steps").find(n=>n.className==="transition-glossary");
  assert.ok(glossary.find(n=>n.tagName==="details"&&n.find(c=>c.tagName==="summary")));
 }
});

test("each Step 2 manual review has a comparison row in both modes without saving a pass", async () => {
 for (const mode of ["production","rehearsal"]) {
  const ui=browser();ui.$("transition-run-mode").value=mode;await startRun(ui);await ui.go("T02");
  const map=ui.$("transition-steps").find(n=>n.className==="transition-review-map");
  const rows=map.find(n=>n.tagName==="tbody").children;
  const ids=definitions.TRANSITION_CHECKS.filter(c=>c.step==="T02"&&state.checkApplies(c,mode)).map(c=>c.id);
  assert.deepEqual(rows.map(n=>n.dataset.review).sort(),ids.sort());
  for (const row of rows) {assert.equal(row.children.length,4);assert.ok(row.children.every(n=>n.textContent.length));assert.equal(row.children[0].attrs.scope,"row");}
  assert.deepEqual(ui.saved().checks,{});
  assert.match(rows.find(n=>n.dataset.review==="V07").textContent,/A:T/);
  assert.match(rows.find(n=>n.dataset.review==="V21").textContent,/2027-08-01.*2028-07-31/);
  await ui.$("transition-print").click();assert.ok(ui.$("transition-print-sheet").find(n=>n.className==="transition-review-map"));
 }
});

test("selected-year Practice dates and explicit communications tasks match screen and print", async () => {
 for (const year of ["2027-2028","2035-2036"]) {
  const ui=browser();ui.$("transition-year").value=year.slice(0,4);ui.$("transition-run-mode").value="rehearsal";await startRun(ui);
  await ui.go("T03");await ui.$("transition-print").click();
  const start=Number(year.slice(0,4));
  for (const text of [ui.$("transition-steps").textContent,ui.$("transition-print-sheet").textContent]) {
   assert.ok(text.includes(`${start}-09-15`));assert.ok(text.includes(`${start+1}-01-15`));assert.doesNotMatch(text,/\{(?:fall|spring)EventDate\}/);
  }
  await ui.go("T04");const procedure=ui.$("transition-steps").find(n=>n.className==="transition-procedure");
  assert.deepEqual(procedure.children.map(n=>n.textContent),definitions.TRANSITION_STEPS.find(s=>s.id==="T04").instructions);
  assert.match(procedure.textContent,/Newsletter Builder.*Load fictional Fall\/Spring/s);
  assert.match(procedure.textContent,/Public Events Calendar.*live chapter display/s);
  assert.doesNotMatch(procedure.textContent,/Upcoming dates|repeat its local fictional preview/);
  assert.match(ui.$("transition-steps").textContent,/Newsletter fictional preview.*live public calendar/s);
  await ui.$("transition-print").click();assert.match(ui.$("transition-print-sheet").textContent,/Public Events Calendar.*live chapter display/s);
  const title=definitions.TRANSITION_STEPS.find(s=>s.id==="T05").title;
  await ui.go("T05");assert.equal(ui.$("transition-steps").find(n=>n.tagName==="h3").textContent,title);
  assert.ok(ui.$("transition-step-picker").children.find(n=>n.value==="T05").textContent.includes(title));
  await ui.$("transition-print").click();assert.ok(ui.$("transition-print-sheet").find(n=>n.tagName==="h2"&&n.textContent.includes(title)));
 }
});

test("recovery aid uses current import control and parseable schema excerpts in screen and print", async () => {
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await ui.go("T04");
 const label=ui.$("transition-dialog").find(n=>n.tagName==="label"&&n.textContent.startsWith("Import private links backup"));assert.equal(label.find(n=>n.tagName==="input").type,"file");
 const screen=ui.$("transition-steps").find(n=>n.className==="transition-backup-examples");
 const excerpts=screen.children.filter(n=>n.tagName==="pre").map(n=>JSON.parse(n.textContent));
 assert.equal(excerpts.length,3);assert.equal(excerpts[0].year,"2027-2028");assert.ok(excerpts[0].run.name);assert.ok(excerpts[0].notes.T01);
 assert.ok(new URL(excerpts[1].links.pointsMaster));assert.ok(excerpts[2].state.fields["s-subject"]);assert.ok(excerpts[2].state.fields["s-preheader"]);assert.ok(excerpts[2].state.events[0].title);
 await ui.$("transition-print").click();const print=ui.$("transition-print-sheet").find(n=>n.className==="transition-backup-examples");assert.equal(print.textContent,screen.textContent);
 await importMock(ui);await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");assert.equal(Object.keys(JSON.parse(ui.existing.get(`${links.annualLinkStorageKey("2027-2028")}:${ui.saved().run.id}`)).links).length,7);
});

test("remaining-work action announces counts repeatedly and groups only applicable reviews", async () => {
 for (const [mode,count] of [["production",20],["rehearsal",16]]) {
  const ui=browser();ui.$("transition-run-mode").value=mode;await startRun(ui);await ui.go("T05");
  const groups=ui.$("transition-steps").find(n=>n.className.includes("transition-pending-reviews"));
  assert.equal(groups.children.filter(n=>n.className==="transition-pending-group").flatMap(n=>n.find(c=>c.tagName==="ul")?.children||[]).length,count);
  for(let repeat=0;repeat<2;repeat++) {await ui.$("transition-next").click();assert.ok(ui.$("transition-status").textContent.includes(`${count} reviews remain`));assert.ok(ui.$("transition-status").textContent.length<320);}
  const group=groups.children.find(n=>n.dataset.step==="T03");await group.find(n=>n.tagName==="button").click();assert.equal(ui.$("transition-step-picker").value,"T03");
 }
});


function connectedFixture(options = {}) {
 const config = { rootFolderId: "fixture_folder", controlCenterId: "fixture_center", configRevision: "revision-1", engagementGoal: 120, goalSource: "Saved chapter setup", workspaceMode: "production", existing: false, ...options.config };
 const handoff=mockHandoff();delete handoff.mock;
 const result={success:true,targetYear:"2027-2028",hubHandoff:JSON.stringify(handoff),readableReceipt:"Fixture setup summary"};
 const calls=[];
 const client={ready:true,connect:async()=>{},call:async(name,parameters)=>{calls.push({name,parameters});return name==="getAnnualSetupConfig"?config:options.run?options.run():result;}};
 return {client,config,result,calls};
}
const connectedPanel=ui=>ui.$("transition-steps").find(n=>n.dataset.annualSetup==="connected");
const setupButton=(ui,label)=>connectedPanel(ui).find(n=>n.tagName==="button"&&n.textContent===label);
const connectSetup=ui=>(setupButton(ui,"Sign in again")||setupButton(ui,"Sign in with chapter Google account")).click();
const runSetup=ui=>setupButton(ui,"Create or reopen this year’s files").click();
function deferredSetup() { let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve}; }
function setupTimers() {
 const pending=new Map();let next=0;
 return {
  pending,
  setTimeout(callback,delay){const id=++next;pending.set(id,{callback,delay});return id;},
  clearTimeout(id){pending.delete(id);},
  fire(){assert.equal(pending.size,1);const [id,timer]=[...pending][0];assert.equal(timer.delay,30000);pending.delete(id);timer.callback();return timer.callback;}
 };
}
async function settleSetupStage(){for(let i=0;i<10;i++)await Promise.resolve();}

function leaveWarning(ui){
 let warned=false;const event={preventDefault(){warned=true;}};
 ui.windowListeners.get('beforeunload')(event);
 return {warned,returnValue:event.returnValue};
}

for(const stage of ['sign-in','workspace','annual files'])for(const outcome of ['success','failure'])test(`leaving during pending ${stage} warns until ${outcome} settles the request`,async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise});
 if(stage==='sign-in')fixture.client.connect=()=>pending.promise;
 if(stage==='workspace'){
  const call=fixture.client.call;fixture.client.call=(name,parameters)=>name==='getAnnualSetupConfig'?pending.promise:call(name,parameters);
 }
 const ui=browser(new Map(),[],false,fixture.client);await startRun(ui);await ui.go('T02');
 assert.equal(leaveWarning(ui).warned,false);
 let operation;
 if(stage==='annual files'){await connectSetup(ui);assert.equal(leaveWarning(ui).warned,false);operation=runSetup(ui);}
 else operation=connectSetup(ui);
 await settleSetupStage();assert.deepEqual(leaveWarning(ui),{warned:true,returnValue:''});
 if(outcome==='failure')pending.resolve(Promise.reject(new Error('Fixture request stopped')));
 else pending.resolve(stage==='workspace'?fixture.config:stage==='annual files'?fixture.result:undefined);
 await operation;
 assert.equal(leaveWarning(ui).warned,false);
});

test('settling Annual Setup does not remove the leave warning for an unsaved officer note',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise}),ui=browser(new Map(),[],false,fixture.client);
 await startRun(ui);await ui.go('T02');await connectSetup(ui);const operation=runSetup(ui);
 const note=observation(ui,'V01');note.value='Officer still needs to save this observation';await note.emit('input');
 assert.equal(leaveWarning(ui).warned,true);
 pending.resolve(fixture.result);await operation;
 assert.equal(leaveWarning(ui).warned,true);assert.equal(observation(ui,'V01').value,'Officer still needs to save this observation');
 await evidenceForm(ui,'V01').find(n=>n.tagName==='button'&&n.textContent==='Discard draft').click();
 assert.equal(leaveWarning(ui).warned,false);
});

test('connected setup separates popup sign-in from workspace loading and gives a bounded slow notice',async()=>{
 const auth=deferredSetup(),workspace=deferredSetup(),fixture=connectedFixture(),timers=setupTimers();
 fixture.client.connect=()=>auth.promise;
 fixture.client.call=async(name,parameters)=>{fixture.calls.push({name,parameters});return workspace.promise;};
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');const connecting=connectSetup(ui);
 assert.match(connectedPanel(ui).textContent,/Complete Google sign-in in the popup/);assert.equal(timers.pending.size,0);assert.equal(fixture.calls.length,0);
 auth.resolve();await settleSetupStage();
 assert.match(connectedPanel(ui).textContent,/Google sign-in complete. Loading the approved workspace/);
 const stale=timers.fire();
 assert.match(connectedPanel(ui).textContent,/Still loading.*2027–2028.*Google can take a few minutes.*wait.*this year and workspace/s);
 assert.equal(setupButton(ui,'Sign in with chapter Google account').disabled,true);
 await connectSetup(ui);assert.equal(fixture.calls.length,1);
 workspace.resolve(fixture.config);await connecting;
 assert.equal(timers.pending.size,0);assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,false);
 const completed=connectedPanel(ui).textContent;stale();assert.equal(connectedPanel(ui).textContent,completed);
});

test('slow create notice keeps controls locked until success without retrying or passing reviews',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);
 assert.equal(timers.pending.size,0);const running=runSetup(ui),stale=timers.fire();
 assert.match(connectedPanel(ui).textContent,/Still waiting for Google to confirm the 2027–2028 files.*few minutes.*wait.*reopen this year in the same workspace/s);
 assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,true);
 await runSetup(ui);assert.equal(fixture.calls.filter(c=>c.name==='runAnnualSetup').length,1);
 pending.resolve(fixture.result);await running;
 assert.equal(timers.pending.size,0);assert.match(connectedPanel(ui).textContent,/links are saved on this device/);assert.deepEqual(ui.saved().checks,{});
 const completed=connectedPanel(ui).textContent;stale();assert.equal(connectedPanel(ui).textContent,completed);
});

test('slow notice updates only status and preserves the current panel, goal and officer note elements',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);const running=runSetup(ui);
 const panel=connectedPanel(ui),goal=panel.find(n=>n.tagName==='input'),status=panel.querySelector('.transition-status'),note=observation(ui,'V01');
 note.value='Officer is still writing this observation';await note.emit('input');note.selectionStart=11;note.selectionEnd=16;ui.document.activeElement=note;
 timers.fire();
 assert.equal(connectedPanel(ui),panel);assert.equal(connectedPanel(ui).find(n=>n.tagName==='input'),goal);
 assert.equal(panel.querySelector('.transition-status'),status);assert.match(status.textContent,/Still waiting for Google to confirm/);
 assert.equal(observation(ui,'V01'),note);assert.equal(ui.document.activeElement,note);
 assert.equal(note.value,'Officer is still writing this observation');assert.equal(note.selectionStart,11);assert.equal(note.selectionEnd,16);
 pending.resolve(fixture.result);await running;
 assert.equal(observation(ui,'V01').value,'Officer is still writing this observation');
});

test('slow request failure clears its notice timer and stale callbacks cannot overwrite a retry',async()=>{
 let pending=deferredSetup();const fixture=connectedFixture({run:()=>pending.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);
 const first=runSetup(ui),stale=[...timers.pending.values()][0].callback;
 pending.resolve(Promise.reject(new Error('Connection failed')));await first;
 assert.equal(timers.pending.size,0);assert.match(connectedPanel(ui).textContent,/Connection failed.*same year and workspace/s);
 pending=deferredSetup();const retry=runSetup(ui),before=connectedPanel(ui).textContent;
 stale();assert.equal(connectedPanel(ui).textContent,before);assert.equal(timers.pending.size,1);
 pending.resolve(fixture.result);await retry;assert.equal(timers.pending.size,0);
 const calls=fixture.calls.filter(c=>c.name==='runAnnualSetup');assert.equal(calls.length,2);assert.deepEqual(calls[0].parameters,calls[1].parameters);
});

test('workspace failure clears the loading notice and stale timer cannot change the error',async()=>{
 const workspace=deferredSetup(),fixture=connectedFixture(),timers=setupTimers();
 fixture.client.call=()=>workspace.promise;
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');const connecting=connectSetup(ui);await settleSetupStage();
 const stale=timers.fire();workspace.resolve(Promise.reject(new Error('Workspace unavailable')));await connecting;
 assert.equal(timers.pending.size,0);assert.equal(setupButton(ui,'Sign in again').disabled,false);
 const failed=connectedPanel(ui).textContent;assert.equal(connectedPanel(ui).querySelector('.transition-status').textContent,'Workspace unavailable');stale();assert.equal(connectedPanel(ui).textContent,failed);
});

test('binding resume replaces its stage timer and ignores callbacks from the first request',async()=>{
 const first=deferredSetup(),second=deferredSetup();let count=0;
 const fixture=connectedFixture({run:()=>++count===1?first.promise:second.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);const running=runSetup(ui);
 const stale=[...timers.pending.values()][0].callback;
 first.resolve(Promise.reject(new Error('Google response tab not uniquely observed yet; retry this same run. No name was guessed.')));await settleSetupStage();
 assert.equal(timers.pending.size,1);const resumed=connectedPanel(ui).textContent;assert.match(resumed,/finishing the response connection/);
 stale();assert.equal(connectedPanel(ui).textContent,resumed);
 second.resolve(fixture.result);await running;assert.equal(timers.pending.size,0);
 const calls=fixture.calls.filter(c=>c.name==='runAnnualSetup');assert.equal(calls.length,2);assert.deepEqual(calls[0].parameters,calls[1].parameters);
});

test('slow notice cannot overwrite a different checklist while a request is pending',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);const running=runSetup(ui);
 ui.$('transition-run-name').value='Another checklist';await startRun(ui);await ui.go('T02');
 const current=connectedPanel(ui).textContent;timers.fire();assert.equal(connectedPanel(ui).textContent,current);
 pending.resolve(fixture.result);await running;assert.equal(timers.pending.size,0);
 assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey('2027-2028'))).length,0);
});

test("connected Annual Setup saves seven links and preserves manual review gating", async()=>{
 const fixture=connectedFixture();const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");
 assert.equal(ui.$("transition-steps").find(n=>n.className==="transition-confirmation").hidden,true);
 await connectSetup(ui);
 const goal=connectedPanel(ui).find(n=>n.tagName==="input");assert.equal(goal.value,120);assert.equal(goal.readOnly,false);
 goal.value="135";await goal.emit("input");
 await runSetup(ui);
 assert.deepEqual(fixture.calls.map(c=>c.name),["getAnnualSetupConfig","runAnnualSetup"]);
 assert.equal(fixture.calls[1].parameters[0],"2027-2028");
 assert.deepEqual(JSON.parse(JSON.stringify(fixture.calls[1].parameters[1])),{engagementGoal:135,mode:"production",rootFolderId:"fixture_folder",controlCenterId:"fixture_center",configRevision:"revision-1"});
 const saved=JSON.parse(ui.existing.get(`${links.annualLinkStorageKey("2027-2028")}:${ui.saved().run.id}`));assert.equal(Object.keys(saved.links).length,7);assert.deepEqual(ui.saved().checks,{});
 assert.equal(ui.$("transition-steps").find(n=>n.className==="transition-confirmation").hidden,false);
 assert.equal(connectedPanel(ui).find(n=>n.tagName==="input").readOnly,true);
 assert.ok(connectedPanel(ui).find(n=>n.tagName==="pre"&&n.textContent===fixture.result.readableReceipt));
});

test("connected setup rejects a changed checklist while retaining any native result for same-year retry", async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise});const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");await connectSetup(ui);
 const original=ui.$("transition-run").value;const running=runSetup(ui);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,true);
 ui.$("transition-run-name").value="Other checklist";await startRun(ui);
 pending.resolve(fixture.result);await running;
 assert.notEqual(ui.saved().run.id,original);
 assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey("2027-2028"))).length,0);
 assert.match(ui.$("transition-status").textContent,/selected year or checklist changed/);
});

test("connected setup preserves concurrent saved links and unsaved field edits", async()=>{
 for (const savedElsewhere of [true,false]) {
  const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise});const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");await connectSetup(ui);
  const running=runSetup(ui),key=`${links.annualLinkStorageKey("2027-2028")}:${ui.$("transition-run").value}`;
  const newer=JSON.stringify({schema:1,type:links.ANNUAL_HANDOFF_TYPE,year:"2027-2028",links:{}});
  const input=ui.$("transition-dialog").find(n=>n.tagName==="input"&&n.attrs["aria-label"]==="Points Master (officer edit link)");
  if (savedElsewhere) ui.existing.set(key,newer);else input.value="https://docs.google.com/spreadsheets/d/unsaved_private_edit/edit";
  pending.resolve(fixture.result);await running;
  if(savedElsewhere) assert.equal(ui.existing.get(key),newer);else {assert.equal(ui.existing.get(key),undefined);assert.ok(input.value.includes("unsaved_private_edit"));}
 }
});

test("connected setup blocks mismatched workspace and keeps existing annual goals readonly", async()=>{
 const mismatch=connectedFixture({config:{workspaceMode:"rehearsal"}});const ui=browser(new Map(),[],false,mismatch.client);await ui.go("T02");await connectSetup(ui);
 assert.match(connectedPanel(ui).textContent,/Google did not return the Real handoff workspace.*install the latest Annual Setup update/s);
 assert.equal(connectedPanel(ui).find(n=>n.href?.includes('fixture_folder')),null);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,true);await runSetup(ui);assert.equal(mismatch.calls.filter(c=>c.name==="runAnnualSetup").length,0);
 assert.match(connectedPanel(ui).textContent,/Google did not return the Real handoff workspace/);
 const existing=connectedFixture({config:{existing:true,engagementGoal:88}});const resumed=browser(new Map(),[],false,existing.client);await resumed.go("T02");await connectSetup(resumed);
 const goal=connectedPanel(resumed).find(n=>n.tagName==="input");assert.equal(goal.readOnly,true);goal.value="999";await runSetup(resumed);assert.equal(existing.calls[1].parameters[1].engagementGoal,88);
});

test("Hub loads the workspace for the selected checklist and offers setup only when that workspace is missing", async()=>{
 const fixture=connectedFixture(),ui=browser(new Map(),[],false,fixture.client);
 ui.window.ASME_HUB_CONFIG.annualProvisioner.url="https://script.google.com/macros/s/fictional_setup/exec";
 const real={...fixture.config,rootFolderId:"real-folder",controlCenterId:"real-settings"};
 const practice={...real,workspaceMode:"rehearsal",rootFolderId:"practice-folder",controlCenterId:"practice-settings",engagementGoal:45};
 let practiceSaved=false;
 fixture.client.call=async(name,parameters)=>{fixture.calls.push({name,parameters});return parameters[1]==="production"?real:practiceSaved?practice:{workspaceMode:"",rootFolderId:"",controlCenterId:""};};
 await ui.go("T02");await connectSetup(ui);
 assert.ok(connectedPanel(ui).find(n=>n.href?.endsWith('/real-folder')));
 ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await ui.go("T02");await connectSetup(ui);
 assert.match(connectedPanel(ui).textContent,/The President needs to set up the Practice workspace once.*separate private Drive folder and a copy of the settings sheet.*Save workspace/s);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,true);
 const link=connectedPanel(ui).find(n=>n.href?.includes("fictional_setup"));assert.equal(link.href,"https://script.google.com/macros/s/fictional_setup/exec?year=2027-2028&mode=rehearsal");
 practiceSaved=true;await connectSetup(ui);
 assert.ok(connectedPanel(ui).find(n=>n.href?.endsWith('/practice-folder')));
 assert.equal(connectedPanel(ui).find(n=>n.href?.endsWith('/real-folder')),null);
 assert.equal(connectedPanel(ui).find(n=>n.href?.includes('fictional_setup')),null);
 assert.deepEqual(fixture.calls.map(c=>Array.from(c.parameters)),[["2027-2028","production"],["2027-2028","rehearsal"],["2027-2028","rehearsal"]]);
});

test("connected setup failure restores controls and retry uses the same annual identities", async()=>{
 let attempts=0;const fixture=connectedFixture({run:()=>{if(++attempts===1)throw new Error("Authorization expired");return fixture.result;}});
 const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");await connectSetup(ui);await runSetup(ui);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,false);assert.match(connectedPanel(ui).textContent,/same year and workspace/);
 await runSetup(ui);const calls=fixture.calls.filter(c=>c.name==="runAnnualSetup");assert.equal(calls.length,2);assert.deepEqual(calls[0].parameters,calls[1].parameters);
});


test("connected setup rejects results with a different year or Practice tool context", async()=>{
 for (const wrongYear of [true,false]) {
  const fixture=connectedFixture();if(wrongYear)fixture.result.targetYear="2028-2029";else fixture.result.hubHandoff=JSON.stringify(mockHandoff());
  const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");await connectSetup(ui);await runSetup(ui);
  assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey("2027-2028"))).length,0);
  assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,false);
 }
});

test('short officer view keeps technical procedures collapsed and every required review available', async () => {
 const ui=browser(); await ui.go('T02');
 const card=ui.$('transition-steps');
 const control=id=>card.find(n=>n.dataset.transitionControl===id);
 const detail=card.find(n=>n.className.includes('transition-detailed-help'));
 assert.equal(Boolean(detail.open),false);
 assert.ok(detail.textContent.includes('Config B7 and B16'));
 assert.ok(detail.find(n=>n.className==='transition-review-map'));
 const team=card.find(n=>n.className.includes('transition-team-checks'));
 assert.equal(team.tagName,"div");
 assert.ok(ui.$('transition-steps').find(n=>n.dataset.reviewConfirmation==='V21'));
 for(const id of ['V01','V02','V07']) assert.ok(team.find(n=>n.dataset.reviewConfirmation===id));
 assert.match(control('V21').attrs['aria-label'],/Do the new files and dates match this year/);
 assert.doesNotMatch(control('V21').attrs['aria-label'],/V\d\d|Config/);
 await ui.choose('V21','passed');
 assert.equal(card.find(n=>n.className.includes('transition-finish-step')).disabled,true);
 assert.notEqual(ui.saved().steps.T02,'complete');
});

test('inline file review remains visible across answers and exposes required skip reasons', async () => {
 const ui=browser(); await ui.go('T02');
 const team=ui.$('transition-steps').find(n=>n.className.includes('transition-team-checks'));
 assert.equal(team.tagName,'div');
 await ui.choose('V01','passed');
 assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-team-checks')).tagName,'div');
 await ui.choose('V02','skipped');
 assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-team-checks')).tagName,'div');
 assert.ok(ui.$('transition-steps').find(n=>n.className==='transition-evidence-details'&&n.open));
 assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-step2-help')).open,true);
 assert.notEqual(ui.saved().checks.V02,'skipped');
});

test('short action copy supports every mode without replacing detailed instructions or changing review counts', () => {
 for(const step of definitions.TRANSITION_STEPS){
  const copy=definitions.TRANSITION_OFFICER_COPY[step.id];
  assert.ok(copy.intro.length<130);
  assert.ok(copy.actions.length<=3);
  assert.ok((copy.practice||copy.actions).length<=3);
  assert.ok(step.instructions.length);
 }
 assert.equal(definitions.TRANSITION_CHECKS.filter(c=>state.checkApplies(c,'production')).length,20);
 assert.equal(definitions.TRANSITION_CHECKS.filter(c=>state.checkApplies(c,'rehearsal')).length,16);
});


test("Step 1 starts with only setup choices and reveals access after Start", async () => {
 const ui=browser();await ui.go("T01");
 assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Real handoff");
 assert.equal(ui.$("transition-run").children.length,0);
 assert.equal(ui.$("transition-other-progress").hidden,true);
 assert.equal(ui.$("transition-setup-fields").hidden,false);
 assert.equal(ui.$("transition-steps").find(n=>n.className==="transition-confirmation").hidden,true);
 assert.equal(ui.$("transition-saved-tools").hidden,true);
 await ui.$("transition-run-form").emit("submit");
 assert.equal(ui.$("transition-setup-fields").hidden,true);
 assert.equal(ui.$("transition-setup-ready").hidden,false);
 assert.equal(ui.$("transition-steps").find(n=>n.className==="transition-confirmation").hidden,false);
 assert.deepEqual(ui.saved().checks,{});
});

test("first-step access checkbox is explicit and keeps navigation and link editing out of the main path",async()=>{
 const ui=browser();await startRun(ui);
 const ready=()=>ui.$("transition-steps").find(n=>n.className==="transition-start-confirmation").find(n=>n.tagName==="input");
 const finish=()=>ui.$("transition-steps").find(n=>n.className.includes("transition-finish-step"));
 assert.equal(ready().checked,false);assert.equal(finish().disabled,true);
 assert.equal(ui.$("transition-navigation").hidden,true);assert.equal(ui.$("transition-saved-tools").hidden,true);
 const help=ui.$("transition-steps").find(n=>n.className.includes("transition-detailed-help"));
 assert.ok(help.find(n=>n===ui.$("transition-more-options")));
 assert.ok(help.find(n=>n.dataset.transitionControl==="V20"));
 ready().checked=true;await ready().emit("change");assert.equal(ui.saved().checks.V20,"passed");assert.equal(finish().disabled,false);
 ready().checked=false;await ready().emit("change");assert.equal(ui.saved().checks.V20,undefined);assert.equal(finish().disabled,true);
 ready().checked=true;await ready().emit("change");await finish().click();
 assert.equal(ui.saved().steps.T01,"complete");assert.equal(ui.$("transition-step-picker").value,"T02");
 assert.equal(ui.$("transition-navigation").hidden,false);
});

test("failed access-confirmation save leaves its checkbox unconfirmed",async()=>{
 const faults={},ui=browser(new Map(),[],false,null,faults);await startRun(ui);faults.failProgress=true;
 const ready=ui.$("transition-steps").find(n=>n.className==="transition-start-confirmation").find(n=>n.tagName==="input");
 ready.checked=true;await ready.emit("change");assert.equal(ready.checked,false);assert.equal(ui.saved().checks.V20,undefined);
 assert.equal(ui.$("transition-steps").find(n=>n.className.includes("transition-finish-step")).disabled,true);
});

test("primary Continue resumes the same attempt with notes and private links without duplicates", async () => {
 const ui=browser();await ui.$("transition-run-form").emit("submit");
 await ui.choose("V20","checking");await ui.reason("V20","Account request pending");
 const before=ui.saved(),raw=ui.existing.get(state.storageKey(before.year,before.run.id));
 const privateKey=links.annualLinkStorageKey(before.year)+":"+before.run.id;
 ui.existing.set(privateKey,JSON.stringify({...mockHandoff(),mock:undefined}));
 await ui.$("transition-edit-setup").click();
 assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Real handoff");
 await ui.$("transition-run-form").emit("submit");
 assert.equal(ui.saved().run.id,before.run.id);assert.equal(ui.saved().notes.V20,before.notes.V20);
 assert.equal(ui.existing.get(state.storageKey(before.year,before.run.id)),raw);
 assert.ok(ui.existing.has(privateKey));
 assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(state.TRANSITION_STORAGE_PREFIX)).length,1);
});

test("year and purpose select matching progress and never relabel another attempt", async () => {
 const ui=browser();await ui.$("transition-run-form").emit("submit");const real=ui.saved();
 ui.$("transition-run-mode").value="rehearsal";await ui.$("transition-run-mode").emit("change");
 assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Practice");
 await ui.$("transition-run-form").emit("submit");const practice=ui.saved();assert.notEqual(practice.run.id,real.run.id);
 ui.$("transition-run-mode").value="production";await ui.$("transition-run-mode").emit("change");
 assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Real handoff");
 await ui.$("transition-run-form").emit("submit");assert.equal(ui.saved().run.id,real.run.id);
 assert.equal(JSON.parse(ui.existing.get(state.storageKey(practice.year,practice.run.id))).run.mode,"rehearsal");
});

test("separate attempts require the explicit action and last selected matching attempt resumes", async () => {
 const ui=browser();await ui.$("transition-run-form").emit("submit");const first=ui.saved();
 await ui.$("transition-run-new").click();const second=ui.saved();assert.notEqual(first.run.id,second.run.id);
 ui.$("transition-run").value=first.run.id;await ui.$("transition-run").emit("change");
 ui.$("transition-run-mode").value="rehearsal";await ui.$("transition-run-mode").emit("change");
 ui.$("transition-run-mode").value="production";await ui.$("transition-run-mode").emit("change");
 await ui.$("transition-run-form").emit("submit");assert.equal(ui.saved().run.id,first.run.id);
});

test("automatic matching ignores unreadable progress and preserves its bytes", async () => {
 const key=state.storageKey("2027-2028","broken"),raw='{broken';
 const ui=browser(new Map([[key,raw]]));assert.equal(ui.$("transition-start-continue").textContent,"Check access for 2027–2028 · Real handoff");
 await ui.$("transition-run-form").emit("submit");assert.equal(ui.existing.get(key),raw);assert.notEqual(ui.saved().run.id,"broken");
});

test("legacy Continue preserves original evidence rather than silently starting over", async () => {
 const year="2027-2028",key=state.TRANSITION_LEGACY_STORAGE_PREFIX+year;
 const raw=JSON.stringify({version:1,guideVersion:"officer-transition-guide-5",year,savedAt:null,steps:{T01:"complete"},checks:{},notes:{T01:"Original evidence"}});
 const ui=browser(new Map([[key,raw]]));const id=ui.$("transition-run").value;
 await ui.$("transition-run-form").emit("submit");
 assert.equal(ui.saved().run.id,id);assert.match(ui.saved().notes.T01,/Original evidence/);assert.equal(ui.existing.get(key),raw);
});


test("corrupt legacy progress does not force a new Real handoff into Practice", async () => {
 const key=state.TRANSITION_LEGACY_STORAGE_PREFIX+"2027-2028",raw="{broken";
 const ui=browser(new Map([[key,raw]]));
 ui.$("transition-run-mode").value="production";await ui.$("transition-run-mode").emit("change");
 assert.equal(ui.$("transition-run-mode").value,"production");
 await ui.$("transition-run-new").click();
 assert.equal(ui.saved().run.mode,"production");assert.equal(ui.existing.get(key),raw);
});


test("submitting a typed year resumes legacy progress even before its change event", async () => {
 const year="2028-2029",key=state.TRANSITION_LEGACY_STORAGE_PREFIX+year;
 const raw=JSON.stringify({version:1,guideVersion:"officer-transition-guide-5",year,savedAt:null,steps:{T01:"complete"},checks:{},notes:{T01:"Destination evidence"}});
 const ui=browser(new Map([[key,raw],["asmeHubTransitionSelectedYearV2","2027-2028"]]));
 ui.$("transition-year").value="2028";ui.$("transition-run-mode").value="rehearsal";
 await ui.$("transition-run-form").emit("submit");
 const result=JSON.parse(ui.existing.get(state.storageKey(year,ui.$("transition-run").value)));
 assert.match(result.notes.T01,/Destination evidence/);assert.equal(ui.existing.get(key),raw);
});


function completedReviews(mode) {
 const value=state.emptyProgress("2027-2028",state.createTransitionRun("Ready fixture",mode,"ready-"+mode));
 for(const step of definitions.TRANSITION_STEPS.filter(step=>!step.launch)) value.steps[step.id]="complete";
 for(const check of definitions.TRANSITION_CHECKS.filter(check=>state.checkApplies(check,mode))) value.checks[check.id]="passed";
 return value;
}
const readyBrowser=value=>browser(new Map([[state.storageKey(value.year,value.run.id),JSON.stringify(value)]]));
const finishAction=ui=>ui.$("transition-steps").find(n=>n.className.includes("transition-finish-step"));

test("task groups use the selected annual files and keep every applicable check once",async()=>{
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await importMock(ui);await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");await ui.go("T03");
 const attendance=ui.$("transition-steps").find(n=>n.dataset.workGroup==="attendance"),budget=ui.$("transition-steps").find(n=>n.dataset.workGroup==="budget");
 assert.match(attendance.find(n=>n.tagName==="a"&&n.textContent==="Open Points Master").href,/annual_points/);
 assert.match(attendance.find(n=>n.tagName==="a"&&n.textContent==="Open attendance form editor").href,/forms\/d\/annual_form.*\/edit/);
 assert.match(attendance.find(n=>n.tagName==="a"&&n.textContent==="Open check-in form").href,/forms\/d\/e\/annual_respondent/);
 assert.match(attendance.find(n=>n.tagName==="a"&&n.textContent==="Open Points Export").href,/annual_export/);
 assert.match(budget.find(n=>n.tagName==="a"&&n.textContent==="Open Budget Tracker").href,/annual_budget/);
 assert.match(budget.find(n=>n.tagName==="a"&&n.textContent==="Open Budget Export").href,/budget_export/);
 assert.match(ui.$("transition-steps").textContent,/Practice copies · 2027–2028/);
 assert.ok(attendance.find(n=>n.dataset.transitionControl==="V26"));assert.ok(budget.find(n=>n.dataset.transitionControl==="V24"));
 const counts=new Map();function walk(n){if(n.dataset.transitionControl)counts.set(n.dataset.transitionControl,(counts.get(n.dataset.transitionControl)||0)+1);for(const child of n.children)walk(child);}walk(ui.$("transition-steps"));
 for(const check of definitions.TRANSITION_CHECKS.filter(check=>check.step==="T03"&&state.checkApplies(check,"rehearsal")))assert.equal(counts.get(check.id),1,check.id);
});

test("partially saved annual links keep the missing-file guidance visible",async()=>{
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);
 const handoff=mockHandoff();delete handoff.links.pointsExport;delete handoff.links.budgetExport;
 await importMock(ui,handoff);await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");await ui.go("T03");
 for(const name of ["attendance","budget"]){
  const group=ui.$("transition-steps").find(n=>n.dataset.workGroup===name);
  const help=group.find(n=>n.tagName==="p"&&n.textContent.startsWith("Your links are missing"));assert.equal(help.hidden,false);
 }
});

test("connected Practice setup explains its copies do not change the active dashboard",async()=>{
 const fixture=connectedFixture({config:{workspaceMode:"rehearsal"}}),ui=browser(new Map(),[],false,fixture.client);
 fixture.result.hubHandoff=JSON.stringify(mockHandoff());
 ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await ui.go("T02");await connectSetup(ui);await runSetup(ui);
 assert.match(connectedPanel(ui).textContent,/These private copies stay inactive/);
 assert.match(ui.$("transition-status").textContent,/main dashboard still shows the chapter’s active year/);
 assert.doesNotMatch(connectedPanel(ui).textContent,/inactive until approved/);
});

test("communications groups update chapter buttons without discarding entered notes",async()=>{
 const ui=browser(new Map(),[{id:"newsletter-builder",url:"https://chapter.example/old"}]);await ui.go("T04");
 const group=ui.$("transition-steps").find(n=>n.dataset.workGroup==="newsletter"),link=group.find(n=>n.tagName==="a"&&n.textContent==="Open Newsletter Builder");assert.equal(link.href,"https://chapter.example/old");
 const form=ui.$("transition-steps").find(n=>n.className==="transition-evidence"&&n.dataset.evidenceId==="V09"),note=form.find(n=>n.tagName==="textarea");note.value="Unsaved observation";
 ui.document.dispatchEvent({type:"transition:resources-updated",detail:{resources:[{id:"newsletter-builder",url:"https://chapter.example/new"}]}});
 assert.equal(link.href,"https://chapter.example/new");assert.equal(note.value,"Unsaved observation");
 ui.document.dispatchEvent({type:"transition:resources-updated",detail:{resources:[{id:"newsletter-builder",url:"javascript:alert(1)"}]}});assert.equal(link.hidden,true);
});

test("backup action opens both progress and private-link backup sections",async()=>{
 const ui=browser();await ui.go("T04");await ui.$("transition-steps").find(n=>n.tagName==="button"&&n.textContent==="Open backup tools").click();
 assert.equal(ui.$("transition-saved-tools").open,true);assert.equal(ui.$("transition-progress-tools").open,true);
 assert.equal(ui.$("transition-dialog").find(n=>n.tagName==="details"&&n.children.some(child=>child.tagName==="summary"&&child.textContent.startsWith("Saved links"))).open,true);
});

test("final review starts compact and sends officers to the next unfinished step",async()=>{
 const ui=browser();await ui.go("T05");const pending=ui.$("transition-steps").find(n=>n.className.includes("transition-pending-reviews"));assert.equal(pending.open,false);
 assert.match(ui.$("transition-steps").find(n=>n.className==="transition-final-summary").textContent,/4 earlier steps and 20 checks remain/);
 await ui.$("transition-steps").find(n=>n.tagName==="button"&&n.textContent==="Go to next unfinished step").click();assert.equal(ui.$("transition-step-picker").value,"T01");
});

for(const [steps,checks,expected] of [
 [[],['V17'],'1 check remains.'],
 [['T04'],[],'1 earlier step remains.'],
 [['T04'],['V17'],'1 earlier step and 1 check remain.'],
 [[],['V16','V17'],'2 checks remain.'],
 [['T03','T04'],[],'2 earlier steps remain.'],
])test(`final review counts pending work as “${expected}” without zero-count groups`,async()=>{
 const value=completedReviews('rehearsal');for(const id of steps)value.steps[id]='in_progress';for(const id of checks)value.checks[id]='checking';
 const ui=readyBrowser(value);await ui.go('T05');const summary=ui.$('transition-steps').find(n=>n.className==='transition-final-summary');
 assert.equal(summary.find(n=>n.tagName==='p').textContent,expected);assert.doesNotMatch(summary.textContent,/0 earlier|0 checks/);
 assert.equal(finishAction(ui).disabled,true);
});

for(const mode of ['rehearsal','production'])test(`final review with no pending ${mode} work shows confirmation instead of zero counts`,async()=>{
 const ui=readyBrowser(completedReviews(mode));await ui.go('T05');const summary=ui.$('transition-steps').find(n=>n.className==='transition-final-summary');
 assert.match(summary.textContent,mode==='rehearsal'?/Ready for final confirmation/:/Ready to switch on the new year/);assert.doesNotMatch(summary.textContent,/0 earlier|0 checks|remain/);
 assert.equal(finishAction(ui).disabled,mode==='production');
});

test("Finish practice requires all checks, records no-launch and preserves prior evidence",async()=>{
 const value=completedReviews("rehearsal");value.notes.T05="Reviewer evidence";value.reasons.T05="Earlier recovery note";
 const ui=readyBrowser(value);await ui.go("T05");assert.equal(finishAction(ui).textContent,"Finish practice");assert.equal(finishAction(ui).disabled,false);assert.match(ui.$("transition-steps").find(n=>n.className==="transition-step-intro").textContent,/finish your practice/);
 await finishAction(ui).click();const saved=ui.saved();assert.equal(saved.steps.T05,"skipped");assert.equal(saved.reasons.T05,"Earlier recovery note");assert.equal(saved.notes.T05,"Reviewer evidence");assert.equal(state.progressSummary(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).rehearsal.eligible,true);assert.equal(state.launchEligibility(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).eligible,false);assert.deepEqual(saved.checks,value.checks);assert.equal(finishAction(ui).textContent,"Practice finished");assert.match(ui.$('transition-status').textContent,/No real year was started/);
 const blocked=completedReviews("rehearsal");blocked.checks.V17="checking";const other=readyBrowser(blocked);await other.go("T05");assert.equal(finishAction(other).disabled,true);await finishAction(other).click();assert.notEqual(other.saved().steps.T05,"skipped");
});

const skipReason=(ui,id='T05')=>evidenceForm(ui,id).children.find(n=>n.tagName==='label'&&n.textContent==='Why are you skipping this?').find(n=>n.tagName==='textarea');
for(const length of [1999,2000])for(const pending of [false,true])test(`Finish practice preserves ${pending?'pending':'saved'} ${length}-character reasons and notes without appending text`,async()=>{
 const reason='R'.repeat(length),note='N'.repeat(2000),value=completedReviews('rehearsal');
 value.reasons.T05=pending?'Earlier reason':reason;value.notes.T05=pending?'Earlier note':note;
 const ui=readyBrowser(value);await ui.go('T05');
 if(pending){skipReason(ui).value=reason;await skipReason(ui).emit('input');observation(ui,'T05').value=note;await observation(ui,'T05').emit('input');}
 await finishAction(ui).click();const saved=ui.saved();
 assert.equal(saved.reasons.T05,reason);assert.equal(saved.notes.T05,note);assert.equal(saved.steps.T05,'skipped');assert.equal(saved.run.mode,'rehearsal');
 assert.equal(state.progressSummary(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).rehearsal.eligible,true);
 assert.equal(state.launchEligibility(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).eligible,false);
 assert.match(ui.$('transition-status').textContent,/No real year was started/);
 const backup=state.exportProgress(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS);
 const restored=state.importProgress(backup,saved.year,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS);
 assert.equal(restored.reasons.T05,reason);assert.equal(restored.notes.T05,note);assert.equal(restored.run.mode,'rehearsal');
 const reload=browser(ui.existing);await reload.go('T05');assert.equal(skipReason(reload).value,reason);assert.equal(observation(reload,'T05').value,note);
 await reload.choose('T05','in_progress');await finishAction(reload).click();assert.equal(reload.saved().reasons.T05,reason);
});

for(const blankDraft of [false,true])test(`Finish practice supplies a no-launch default for ${blankDraft?'a cleared pending':'an absent'} reason`,async()=>{
 const value=completedReviews('rehearsal');if(blankDraft)value.reasons.T05='Earlier reason';
 const ui=readyBrowser(value);await ui.go('T05');
 if(blankDraft){skipReason(ui).value='';await skipReason(ui).emit('input');}
 await finishAction(ui).click();assert.equal(ui.saved().reasons.T05,'Practice only — no launch.');assert.equal(ui.saved().steps.T05,'skipped');
 assert.equal(state.launchEligibility(ui.saved(),definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).eligible,false);
});

test('existing marker-bearing Practice backups remain unchanged and can be edited at the original reason limit',async()=>{
 const suffix='\nPractice only — no launch.',reason='R'.repeat(2000-suffix.length)+suffix,value=completedReviews('rehearsal');
 value.reasons.T05=reason;value.steps.T05='skipped';
 const restored=state.importProgress(state.exportProgress(value,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS),value.year,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS);
 const ui=readyBrowser(restored);await ui.go('T05');assert.equal(skipReason(ui).value,reason);assert.equal(skipReason(ui).maxLength,2000);
 await ui.choose('T05','blocked');const edited='E'.repeat(2000);skipReason(ui).value=edited;await skipReason(ui).emit('input');
 await finishAction(ui).click();assert.equal(ui.saved().reasons.T05,edited);assert.equal(ui.saved().steps.T05,'skipped');
});

test('Finish practice preserves the existing rejection of over-limit pending reasons without truncating the draft',async()=>{
 const value=completedReviews('rehearsal');value.reasons.T05='Earlier reason';const ui=readyBrowser(value);await ui.go('T05');
 const oversized='R'.repeat(2001);skipReason(ui).value=oversized;await skipReason(ui).emit('input');await finishAction(ui).click();
 assert.equal(ui.saved().reasons.T05,'Earlier reason');assert.notEqual(ui.saved().steps.T05,'skipped');assert.equal(skipReason(ui).value,oversized);
 assert.match(ui.$('transition-status').textContent,/invalid reasons/);
});

test('finishing with a full-length pending reason cannot overwrite newer evidence from another tab',async()=>{
 const value=completedReviews('rehearsal');value.reasons.T05='Earlier reason';const ui=readyBrowser(value);await ui.go('T05');
 const reason='R'.repeat(2000);skipReason(ui).value=reason;await skipReason(ui).emit('input');
 const key=state.storageKey(value.year,value.run.id),newer=JSON.stringify({...value,reasons:{T05:'Newer reviewer evidence'}});ui.existing.set(key,newer);
 await finishAction(ui).click();assert.equal(ui.existing.get(key),newer);assert.equal(skipReason(ui).value,reason);
 assert.match(ui.$('transition-status').textContent,/changed in another browser tab/);
});

const switchBox=(ui,id)=>ui.$("transition-steps").find(n=>n.dataset.switchStep===id);
async function tickSwitchOn(ui){for(const {id} of definitions.TRANSITION_SWITCH_STEPS){const box=switchBox(ui,id);box.checked=true;await box.emit("change");}}

test("switch-on steps follow the launch order, wait for every answer and survive reopening",async()=>{
 assert.deepEqual(definitions.TRANSITION_SWITCH_STEPS.map(item=>item.id),["new-year","old-year","share-points","share-budget","hub","points","check","history","check-in"]);
 const pending=completedReviews("production");delete pending.checks.V14;const early=readyBrowser(pending);await early.go("T05");
 assert.equal(switchBox(early,"new-year").disabled,true);
 const ui=readyBrowser(completedReviews("production"));await ui.go("T05");
 const text=ui.$("transition-steps").textContent;assert.match(text,/set is_current to FALSE on the 2026–2027 row/);assert.match(text,/find the 2027–2028 row/);
 assert.match(text,/Share the 2027–2028 Points Export[^]*Anyone with the link and Viewer/);assert.match(text,/exports back to Restricted/);
 assert.match(text,/choose 2026–2027 under Academic year/);
 assert.match(text,/Review period[^]*Switch back to 2027–2028/);
 const box=switchBox(ui,"new-year");assert.equal(box.disabled,false);box.checked=true;await box.emit("change");
 assert.match(ui.$("transition-steps").textContent,/8 switch-on steps left/);
 const again=browser(ui.existing);await again.go("T05");assert.equal(switchBox(again,"new-year").checked,true);assert.equal(switchBox(again,"points").checked,false);
 await again.choose("T05","complete");assert.notEqual(again.saved().steps.T05,"complete");
 assert.equal([...ui.existing.keys()].filter(key=>key.endsWith(":switch-on")).length,1);
 const practice=readyBrowser(completedReviews("rehearsal"));await practice.go("T05");assert.equal(switchBox(practice,"new-year"),null);
});

test("old switch-on ticks cannot stand in for checking history",async()=>{
 const value=completedReviews("production");
 const key=state.storageKey(value.year,value.run.id);
 const ticks=definitions.TRANSITION_SWITCH_STEPS.map(item=>item.id).filter(id=>id!=="history");
 const saved=new Map([[key,JSON.stringify(value)],[key+":switch-on",JSON.stringify(ticks)]]);
 const ui=browser(saved);await ui.go("T05");
 assert.equal(finishAction(ui).disabled,true);
 assert.match(ui.$("transition-steps").textContent,/1 switch-on step left/);
 value.steps.T05="complete";saved.set(key,JSON.stringify(value));
 const restored=browser(saved);await restored.go("T05");
 assert.equal(restored.saved().steps.T05,"complete");
 assert.equal(switchBox(restored,"history").checked,false);
 assert.match(restored.$("transition-steps").textContent,/no separate record on this device/);
});

test("a new guide asks for Practice or Real handoff before anything is started",async()=>{
 const ui=browser(new Map(),[],false,null,{chooseFirst:false});
 assert.equal(ui.$("transition-run-mode").value,"");assert.match(ui.$("transition-launch-summary").textContent,/Not started yet/);
 await startRun(ui);assert.deepEqual([...ui.existing.keys()],["asmeHubTransitionSelectedYearV2"],"only the viewed year is remembered");assert.match(ui.$("transition-status").textContent,/Choose Practice or Real handoff first/);
 await ui.go("T03");assert.equal(ui.$("transition-step-picker").value,"T01");
 ui.$("transition-run-mode").value="rehearsal";await ui.$("transition-run-mode").emit("change");await startRun(ui);assert.equal(ui.saved().run.mode,"rehearsal");
 const again=browser(ui.existing,[],false,null,{chooseFirst:false});assert.equal(again.$("transition-run-mode").value,"rehearsal");
});

test("Real handoff questions name who to ask and list every account to hand over",async()=>{
 for(const check of definitions.TRANSITION_CHECKS.filter(c=>["T03","T04","T05"].includes(c.step)&&state.checkApplies(c,"production")))assert.ok(definitions.TRANSITION_CHECK_OWNERS[check.id],check.id);
 // The installed Google backup script accepts V01–V26 only.
 for(const check of definitions.TRANSITION_CHECKS)assert.match(check.id,/^V(?:0[1-9]|1\d|2[0-6])$/);
 const ui=readyBrowser(completedReviews("production"));await ui.go("T03");assert.match(ui.$("transition-steps").textContent,/Who checks:\s+Treasurer/);
 await ui.go("T05");assert.match(ui.$("transition-steps").textContent,/recovery phone[\s\S]*GitHub[\s\S]*WordPress[\s\S]*Brevo/);
 const practice=readyBrowser(completedReviews("rehearsal"));await practice.go("T03");assert.doesNotMatch(practice.$("transition-steps").textContent,/Who checks/);
});

test("Finish handoff retains production approval gates",async()=>{
 const value=completedReviews("production"),ui=readyBrowser(value);await ui.go("T05");assert.equal(finishAction(ui).textContent,"Finish handoff");
 await finishAction(ui).click();assert.notEqual(ui.saved().steps.T05,"complete","the switch-on steps come first");
 await tickSwitchOn(ui);assert.equal(finishAction(ui).disabled,false);await finishAction(ui).click();assert.equal(ui.saved().steps.T05,"complete");
 const blocked=completedReviews("production");blocked.checks.V18="unable";const other=readyBrowser(blocked);await other.go("T05");assert.equal(finishAction(other).disabled,true);await finishAction(other).click();assert.notEqual(other.saved().steps.T05,"complete");
});

test("Save and continue stays on the step when another tab changed its saved progress",async()=>{
 const ui=browser();await startRun(ui);await ui.choose("V20","passed");const before=ui.saved(),key=state.storageKey(before.year,before.run.id),newer=JSON.stringify({...before,notes:{V20:"Newer tab evidence"}});ui.existing.set(key,newer);
 await finishAction(ui).click();assert.equal(ui.$("transition-step-picker").value,"T01");assert.equal(ui.existing.get(key),newer);assert.match(ui.$("transition-status").textContent,/another browser tab/);
});


test("Real handoff opens the Form editor so officers can inspect events while intake is closed",async()=>{
 const ui=browser();await startRun(ui);const handoff=mockHandoff();delete handoff.mock;await importMock(ui,handoff);await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");await ui.go("T03");
 const group=ui.$("transition-steps").find(n=>n.dataset.workGroup==="attendance");
 const link=group.find(n=>n.tagName==="a"&&n.textContent==="Open attendance form editor");assert.match(link.href,/forms\/d\/annual_form.*\/edit/);assert.equal(link.hidden,false);assert.equal(group.find(n=>n.tagName==="a"&&n.textContent==="Open check-in form"),null);
});


test("event actions open the Hub preview and retain the public calendar fallback",async()=>{
 const ui=browser();await ui.go("T04");const group=ui.$("transition-steps").find(n=>n.dataset.workGroup==="events");
 assert.equal(group.find(n=>n.tagName==="a"&&n.textContent==="Open calendar").href,"https://org.osu.edu/asme/calendar/");
 await group.find(n=>n.tagName==="button"&&n.textContent==="Open Hub events").click();assert.equal(ui.window.location.hash,"events");assert.equal(ui.$("transition-dialog").open,false);
 const practice=browser();practice.$("transition-run-mode").value="rehearsal";await startRun(practice);await practice.go("T04");const news=practice.$("transition-steps").find(n=>n.dataset.workGroup==="newsletter");assert.equal(news.find(n=>n.tagName==="a"&&n.textContent==="Open website editor"),null);
});


function evidenceForm(ui,id) { return ui.$("transition-steps").find(n=>n.className==="transition-evidence"&&n.dataset.evidenceId===id); }
function observation(ui,id) { return evidenceForm(ui,id).children.find(n=>n.tagName==="label"&&n.textContent.startsWith("What did you check?")).find(n=>n.tagName==="textarea"); }

test("unsaved notes survive review changes and step navigation",async()=>{
 const ui=browser();await startRun(ui);const input=observation(ui,"V20");input.value="Draft observation";await input.emit("input");
 await ui.choose("V20","checking");assert.equal(observation(ui,"V20").value,"Draft observation");
 await ui.go("T02");await ui.go("T01");assert.equal(observation(ui,"V20").value,"Draft observation");
 assert.equal(evidenceForm(ui,"V20").parent.open,true);assert.equal(ui.saved().notes.V20,undefined);
});

test("Save and continue persists current-run note drafts before advancing",async()=>{
 const ui=browser();await startRun(ui);const input=observation(ui,"V20");input.value="Audit observation";await input.emit("input");await ui.choose("V20","passed");
 await finishAction(ui).click();assert.equal(ui.$("transition-step-picker").value,"T02");assert.equal(ui.saved().notes.V20,"Audit observation");
 let warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,false);
});

test("note drafts stay isolated across attempts and survive failed saves",async()=>{
 const ui=browser();await startRun(ui);const original=ui.saved();let input=observation(ui,"V20");input.value="Original draft";await input.emit("input");
 ui.$("transition-run-name").value="Different audit attempt";await startRun(ui);assert.equal(observation(ui,"V20").value,"");
 ui.$("transition-run").value=original.run.id;await ui.$("transition-run").emit("change");assert.equal(observation(ui,"V20").value,"Original draft");
 const key=state.storageKey(original.year,original.run.id);ui.existing.set(key,JSON.stringify({...original,notes:{V20:"Newer saved note"}}));
 await evidenceForm(ui,"V20").emit("submit");assert.equal(observation(ui,"V20").value,"Original draft");assert.match(ui.$("transition-status").textContent,/another browser tab/);
});

test("note drafts warn before reload and discard leaves saved evidence intact",async()=>{
 const ui=browser();await startRun(ui);const input=observation(ui,"V20");input.value="Unsaved audit draft";await input.emit("input");
 let warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,true);
 await evidenceForm(ui,"V20").find(n=>n.tagName==="button"&&n.textContent==="Discard draft").click();assert.equal(observation(ui,"V20").value,"");assert.equal(ui.saved().notes.V20,undefined);
 warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,false);
});

test("Finish practice saves final evidence drafts and retains the no-launch reason",async()=>{
 const ui=readyBrowser(completedReviews("rehearsal"));await ui.go("T05");const input=observation(ui,"V17");input.value="Synthetic reviewer evidence";await input.emit("input");
 await finishAction(ui).click();assert.equal(ui.saved().notes.V17,"Synthetic reviewer evidence");assert.match(ui.saved().reasons.T05,/Practice only — no launch/);
});


test("storage write failures retain note drafts and never advance completion",async()=>{
 const faults={},ui=browser(new Map(),[],false,null,faults);await startRun(ui);await ui.choose("V20","passed");const input=observation(ui,"V20");input.value="Recoverable note draft";await input.emit("input");
 faults.failProgress=true;await finishAction(ui).click();assert.equal(ui.$("transition-step-picker").value,"T01");assert.equal(observation(ui,"V20").value,"Recoverable note draft");assert.notEqual(ui.saved().steps.T01,"complete");assert.equal(ui.saved().notes.V20,undefined);assert.match(ui.$("transition-status").textContent,/quota exceeded/);
 faults.failProgress=false;await finishAction(ui).click();assert.equal(ui.saved().notes.V20,"Recoverable note draft");assert.equal(ui.$("transition-step-picker").value,"T02");
});


test("failed reconnect clears the previously approved workspace before creating files", async()=>{
 const fixture=connectedFixture();let connections=0;
 fixture.client.connect=async()=>{if(++connections===2)throw new Error("Google sign-in expired");};
 const ui=browser(new Map(),[],false,fixture.client);await ui.go("T02");await connectSetup(ui);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,false);
 await connectSetup(ui);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,true);
 assert.equal(setupButton(ui,"Create or reopen this year’s files").hidden,true);
 assert.equal(connectedPanel(ui).find(n=>n.tagName==="input").disabled,true);
 assert.equal(connectedPanel(ui).querySelector('.transition-status').textContent,'Google sign-in expired');
 assert.equal(setupButton(ui,'Sign in again').disabled,false);
 await runSetup(ui);assert.equal(fixture.calls.filter(c=>c.name==="runAnnualSetup").length,0);
 await connectSetup(ui);assert.equal(setupButton(ui,"Create or reopen this year’s files").disabled,false);
 await runSetup(ui);assert.equal(fixture.calls.filter(c=>c.name==="runAnnualSetup").length,1);
});

test('sign-in timeout keeps one recovery instruction, matches its retry button and clears after a successful retry',async()=>{
 const message='Google sign-in did not finish within two minutes. Close any old sign-in popup, allow popups, then choose Sign in again.';
 const retry=deferredSetup(),fixture=connectedFixture();let attempts=0;
 fixture.client.connect=()=>++attempts===1?Promise.reject(new Error(message)):retry.promise;
 const ui=browser(new Map(),[],false,fixture.client);await startRun(ui);await ui.go('T02');await connectSetup(ui);
 const status=connectedPanel(ui).querySelector('.transition-status');
 assert.equal(status.textContent,message);assert.equal((status.textContent.match(/Sign in again/g)||[]).length,1);
 assert.equal(setupButton(ui,'Sign in again').disabled,false);assert.equal(ui.$('transition-status').textContent,message);
 assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,true);assert.equal(fixture.calls.length,0);
 const connecting=connectSetup(ui);
 assert.equal(ui.$('transition-status').textContent,'');assert.match(connectedPanel(ui).textContent,/Complete Google sign-in in the popup/);
 assert.equal(setupButton(ui,'Sign in again'),null);assert.equal(setupButton(ui,'Sign in with chapter Google account').disabled,true);
 retry.resolve();await connecting;
 assert.equal(setupButton(ui,'Sign in again'),null);assert.equal(setupButton(ui,'Sign in with chapter Google account').hidden,true);
 assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,false);
 assert.doesNotMatch(connectedPanel(ui).textContent,/did not finish within two minutes/);
 assert.deepEqual(ui.saved().checks,{});assert.deepEqual(fixture.calls.map(c=>c.name),['getAnnualSetupConfig']);
});

test('workspace errors preserve full detail above collapsed Reopen setup and after navigation',async()=>{
 const message='The approved Control Center is in Trash. Restore the same file, then reopen this year; do not create replacement files.';
 const fixture=connectedFixture(),ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);await runSetup(ui);
 fixture.client.call=async()=>{throw new Error(message);};
 await connectSetup(ui);
 assert.equal(connectedPanel(ui).querySelector('.transition-status').textContent,message);
 assert.equal(ui.$('transition-status').textContent,message);
 assert.equal(connectedPanel(ui).parent.children[0].textContent,'Reopen setup');assert.equal(connectedPanel(ui).parent.open,false);
 await ui.go('T03');assert.equal(ui.$('transition-status').textContent,message);
 await ui.go('T02');assert.equal(connectedPanel(ui).querySelector('.transition-status').textContent,message);
 assert.equal(setupButton(ui,'Sign in again').disabled,false);
});

test('retrying sign-in preserves an unrelated top-level status message',async()=>{
 const fixture=connectedFixture();let attempts=0;
 fixture.client.connect=async()=>{if(++attempts===1)throw new Error('Google sign-in closed. Allow popups and try again.');};
 const ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);
 ui.$('transition-status').textContent='A separate officer observation remains unsaved.';
 await connectSetup(ui);
 assert.equal(ui.$('transition-status').textContent,'A separate officer observation remains unsaved.');
 assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,false);
});


const bindingPending = 'Google response tab not uniquely observed yet; retry this same run. No name was guessed.';
for(const message of [bindingPending,`Error: ${bindingPending}`]) test(`connected setup resumes binding-pending ${message.startsWith('Error:')?'with Apps Script prefix':'without prefix'} once with identical captured arguments`,async()=>{
 let count=0;const fixture=connectedFixture({run:()=>{if(++count===1)throw new Error(message);return fixture.result;}});
 const ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);await runSetup(ui);
 const calls=fixture.calls.filter(c=>c.name==='runAnnualSetup');assert.equal(calls.length,2);assert.deepEqual(calls[0].parameters,calls[1].parameters);
 assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey('2027-2028'))).length,1);
});
test('connected setup does not retry other errors and stops after one pending resume',async()=>{
 for(const [message,expected] of [['Authorization expired',1],['Network failed',1],['More than one response tab is linked to this Form.',1],[`Error: ${bindingPending} Additional details`,1],[bindingPending,2],[`Error: ${bindingPending}`,2]]){
 const fixture=connectedFixture({run:()=>{throw new Error(message);}});const ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);await runSetup(ui);
 assert.equal(fixture.calls.filter(c=>c.name==='runAnnualSetup').length,expected);assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,false);
 }
});
test('connected setup refuses binding resume when checklist changed during first request',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise});const ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);const running=runSetup(ui);
 ui.$('transition-run-name').value='Changed checklist';await startRun(ui);pending.resolve(Promise.reject(new Error(`Error: ${bindingPending}`)));await running;
 assert.equal(fixture.calls.filter(c=>c.name==='runAnnualSetup').length,1);assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey('2027-2028'))).length,0);
});
test('connected setup rejects changed context after successful binding resume',async()=>{
 let count=0;const pending=deferredSetup(),fixture=connectedFixture({run:()=>{if(++count===1)throw new Error(bindingPending);return pending.promise;}});const ui=browser(new Map(),[],false,fixture.client);await ui.go('T02');await connectSetup(ui);const running=runSetup(ui);
 for(let i=0;i<10;i++)await Promise.resolve();ui.$('transition-run-name').value='Changed after resume';await startRun(ui);pending.resolve(fixture.result);await running;
 assert.equal(fixture.calls.filter(c=>c.name==='runAnnualSetup').length,2);assert.equal([...ui.existing.keys()].filter(k=>k.startsWith(links.annualLinkStorageKey('2027-2028'))).length,0);
});


test("clearing saved links immediately removes copied-file actions", async () => {
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await importMock(ui);await reviewMock(ui);await ui.go("T03");
 const master=JSON.parse(ui.existing.get(links.annualLinkStorageKey("2027-2028")+":"+ui.saved().run.id)).links.pointsMaster;
 assert.ok(ui.$("transition-steps").find(n=>n.href===master));
 await ui.$("transition-dialog").find(n=>n.tagName==="button"&&n.textContent==="Clear saved links for this run").click();
 assert.equal(ui.$("transition-steps").find(n=>n.href===master),null);
 assert.match(ui.$("transition-steps").textContent,/Your links are missing/);
});

for (const action of ["clear", "replace"]) test(`${action} of corrupt saved links reopens prior confirmations`, async () => {
 const value=completedReviews("production"),key=links.annualLinkStorageKey(value.year)+":"+value.run.id;
 value.steps.T05="complete";
 const ui=browser(new Map([[state.storageKey(value.year,value.run.id),JSON.stringify(value)],[key,"broken JSON"]]));
 await ui.go("T02");
 if(action==="clear") await ui.$("transition-dialog").find(n=>n.tagName==="button"&&n.textContent==="Clear saved links for this run").click();
 else {
  await importMock(ui,{schema:1,type:links.ANNUAL_HANDOFF_TYPE,year:value.year,links:{}});
  await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");
 }
 const saved=ui.saved();
 assert.equal(saved.checks.V20,"needs_recheck");
 assert.equal(saved.checks.V21,"needs_recheck");
 assert.equal(saved.steps.T01,"in_progress");
 assert.equal(saved.steps.T05,"in_progress");
 assert.equal(state.launchEligibility(saved,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS).eligible,false);
 assert.ok([...ui.existing].some(([k,v])=>k.startsWith(key+":corrupt-backup-")&&v==="broken JSON"));
});

test("progress file picker accepts a full-size evidence backup", async () => {
 const value=completedReviews("rehearsal");
 for(const {id} of [...definitions.TRANSITION_STEPS,...definitions.TRANSITION_CHECKS]) {value.notes[id]="Detailed evidence. ".repeat(100);value.reasons[id]="Detailed reason. ".repeat(100);}
 const text=state.exportProgress(value,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS);
 assert.ok(Buffer.byteLength(text)>100_000);
 const ui=browser(),input=ui.$("transition-import");input.files=[{size:Buffer.byteLength(text),text:async()=>text}];await input.emit("change");
 assert.equal(ui.saved().notes.T01,value.notes.T01.trim());
 assert.doesNotMatch(ui.$("transition-status").textContent,/Import failed/);
});

test("a pending skip cannot follow the officer into another checklist",async()=>{
 const ui=browser();await startRun(ui);await ui.choose("V20","skipped");
 ui.$("transition-run-name").value="Separate review";await startRun(ui);
 await ui.reason("V20","Reviewed the folder access in this separate checklist.");
 assert.notEqual(ui.saved().checks.V20,"skipped");
});

test("a delayed private-links import cannot erase edits made while reading",async()=>{
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);await ui.go("T02");
 const input=ui.$("transition-dialog").find(n=>n.tagName==="input"&&n.type==="file");
 let resolveText;const text=JSON.stringify(mockHandoff());input.files=[{size:text.length,text:()=>new Promise(resolve=>{resolveText=resolve;})}];
 const reading=input.emit("change");
 const field=ui.$("transition-dialog").find(n=>n.tagName==="input"&&n.attrs["aria-label"]==="Points Master (officer edit link)");
 field.value="https://docs.google.com/spreadsheets/d/newer_manual_points_1234567890123456/edit";
 resolveText(text);await reading;
 assert.match(field.value,/newer_manual_points/);
 assert.match(ui.$("transition-steps").textContent,/changed while reading/);
});

test("a delayed progress import cannot switch away from a newly selected checklist",async()=>{
 const ui=browser();await startRun(ui);
 const value=state.emptyProgress("2027-2028",state.createTransitionRun("Delayed backup","rehearsal","incoming"));
 const text=state.exportProgress(value,definitions.TRANSITION_STEPS,definitions.TRANSITION_CHECKS),input=ui.$("transition-import");
 let resolveText;input.files=[{size:text.length,text:()=>new Promise(resolve=>{resolveText=resolve;})}];const reading=input.emit("change");
 ui.$("transition-run-name").value="Newly selected review";await startRun(ui);const current=ui.saved();
 resolveText(text);await reading;
 assert.equal(ui.saved().run.id,current.run.id);
 assert.match(ui.$("transition-status").textContent,/changed while reading/);
});

test("changing a pending skip to passed does not skip it again when a note is saved",async()=>{
 const ui=browser();await startRun(ui);await ui.choose("V20","skipped");await ui.choose("V20","passed");
 await ui.reason("V20","Old skip explanation retained as a note on the review.");
 assert.equal(ui.saved().checks.V20,"passed");
});

const annualField=(ui,name="Points Master (officer edit link)")=>ui.$("transition-dialog").find(n=>n.tagName==="input"&&n.attrs["aria-label"]===name);
const annualButton=(ui,name)=>ui.$("transition-dialog").find(n=>n.tagName==="button"&&n.textContent===name);

test("private link drafts survive checklist switches and warn before leaving",async()=>{
 const ui=browser();await startRun(ui);const first=ui.saved();
 const input=annualField(ui);input.value="https://docs.google.com/spreadsheets/d/unsaved_points_1234567890123456/edit";await input.emit("input");
 let warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,true);
 ui.$("transition-run-name").value="Other private-link draft";await startRun(ui);assert.equal(annualField(ui).value,"");
 ui.$("transition-run").value=first.run.id;await ui.$("transition-run").emit("change");assert.match(annualField(ui).value,/unsaved_points/);
 await annualButton(ui,"Discard link edits").click();assert.equal(annualField(ui).value,"");
 warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,false);
});

test("restored link drafts cannot overwrite a newer save from another tab",async()=>{
 const a=browser();await startRun(a);const original=a.saved();const b=browser(a.existing);
 annualField(a).value="https://docs.google.com/spreadsheets/d/older_draft_points_1234567890123456/edit";await annualField(a).emit("input");
 annualField(b).value="https://docs.google.com/spreadsheets/d/newer_saved_points_1234567890123456/edit";
 await b.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");
 a.$("transition-run-name").value="Temporary checklist";await startRun(a);a.$("transition-run").value=original.run.id;await a.$("transition-run").emit("change");
 await a.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");
 const key=links.annualLinkStorageKey(original.year)+":"+original.run.id;
 assert.match(a.existing.get(key),/newer_saved_points/);assert.match(annualField(a).value,/older_draft_points/);
 await annualButton(a,"Discard link edits").click();assert.match(annualField(a).value,/newer_saved_points/);
});

test("backups and print explain unsaved edits instead of silently omitting them",async()=>{
 const ui=browser();await startRun(ui);const note=observation(ui,"V20");note.value="Draft not yet saved";await note.emit("input");
 await ui.$("transition-export").click();assert.match(ui.$("transition-status").textContent,/Save.*notes.*before/i);
 await ui.$("transition-print").click();assert.match(ui.$("transition-status").textContent,/Save.*notes.*before/i);
 assert.equal(ui.$("transition-print-sheet").children.length,0);
 await evidenceForm(ui,"V20").emit("submit");
 annualField(ui).value="https://docs.google.com/spreadsheets/d/saved_points_1234567890123456/edit";await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");
 annualField(ui).value="https://docs.google.com/spreadsheets/d/unsaved_replacement_1234567890123456/edit";await annualField(ui).emit("input");
 await annualButton(ui,"Download private links backup").click();assert.match(ui.$("transition-saved-tools").textContent,/Save or discard.*before downloading/i);
});

test("imported link drafts survive switches and saving clears the unload warning",async()=>{
 const ui=browser();ui.$("transition-run-mode").value="rehearsal";await startRun(ui);const original=ui.saved();await importMock(ui);
 ui.$("transition-run-name").value="Import isolation";await startRun(ui);assert.equal(annualField(ui).value,"");
 ui.$("transition-run").value=original.run.id;await ui.$("transition-run").emit("change");assert.match(annualField(ui).value,/annual_points/);
 await ui.$("transition-dialog").find(n=>n.id==="transition-annual-links-form").emit("submit");
 assert.equal(annualButton(ui,"Discard link edits").hidden,true);
 let warned=false;ui.windowListeners.get("beforeunload")({preventDefault(){warned=true;}});assert.equal(warned,false);
 const key=links.annualLinkStorageKey(original.year)+":"+original.run.id;assert.match(ui.existing.get(key),/annual_points/);
});

test("a selection-preference warning does not block opening readable saved progress",async()=>{
 const a=state.emptyProgress("2027-2028",state.createTransitionRun("Checklist A","production","a"));
 const b=state.emptyProgress("2027-2028",state.createTransitionRun("Checklist B","production","b"));b.notes.T01="B evidence";
 const existing=new Map([[state.storageKey(a.year,"a"),JSON.stringify(a)],[state.storageKey(b.year,"b"),JSON.stringify(b)]]);
 const ui=browser(existing,[],true);ui.$("transition-run").value="b";await ui.$("transition-run").emit("change");
 assert.match(ui.$("transition-run-context").textContent,/Checklist B/);
 assert.equal(observation(ui,"T01").value,"B evidence");
 assert.match(ui.$("transition-status").textContent,/selection.*remembered/i);
});

test("legacy clear can be retried after its storage write fails",async()=>{
 const year="2027-2028",legacy=JSON.stringify({version:1,guideVersion:"officer-transition-guide-5",year,savedAt:null,steps:{},checks:{}});
 const original=JSON.stringify({schema:1,type:links.ANNUAL_HANDOFF_TYPE,year,links:{pointsMaster:"https://docs.google.com/spreadsheets/d/legacyAnnualPointsMaster1234567890/edit"}});
 const existing=new Map([[`${state.TRANSITION_LEGACY_STORAGE_PREFIX}${year}`,legacy],[links.annualLinkStorageKey(year),original]]),faults={};
 const ui=browser(existing,[],false,null,faults);await ui.go("T02");
 faults.failAnnual=true;await annualButton(ui,"Clear saved links for this run").click();
 assert.equal(existing.get(links.annualLinkStorageKey(year)),original);
 assert.match(ui.$("transition-saved-tools").textContent,/Annual link storage quota exceeded/);
 faults.failAnnual=false;await annualButton(ui,"Clear saved links for this run").click();
 assert.equal(annualField(ui).value,"");assert.match(ui.$("transition-saved-tools").textContent,/Annual links cleared/);
});

function managedFixture() {
 const fixture=connectedFixture({config:{rootFolderId:'fixture_root_12345678901234567',controlCenterId:'fixture_center_1234567890123456',runKey:'ASME_SIMPLE_ANNUAL_'+JSON.stringify(['2027-2028','fixture_root_12345678901234567','fixture_center_1234567890123456'])}});fixture.result.runKey=fixture.config.runKey;
 const handoff=JSON.parse(fixture.result.hubHandoff);
 const id=value=>value.startsWith('https:')?value.match(/\/d\/([^/]+)\/edit/)[1]:value;
 const fileIds={...Object.fromEntries(['pointsMaster','pointsExport','budgetTracker','budgetExport'].map(key=>[key,id(handoff.links[key])])),attendanceForm:id(handoff.links.attendanceFormEditor),controlCenter:fixture.config.controlCenterId};
 fixture.report=(status='installed')=>({version:1,readScope:'staging',year:'2027-2028',runKey:fixture.config.runKey,checkedAt:new Date().toISOString(),ready:status!=='not_connected',readyScope:'Connections and structure only; not launch approval.',fileIds:{...fileIds},checks:[{id:'annual_identity',label:'Annual files',status:'passed',detail:'Matched saved annual run.'}],eventUpdates:status==='not_connected'?{status,scope:'This standalone project only.'}:{status,scope:'This standalone project only.',triggerUid:'trigger-1',installedAt:new Date().toISOString(),...(status==='observed'?{lastObservedAt:new Date().toISOString()}:{})},limits:['Not scoring, bank reconciliation or public-field approval.']});
 const original=fixture.client.call;fixture.client.call=async(name,input)=>{
  if(['getAnnualSetupConfig','runAnnualSetup'].includes(name))return original(name,input);
  fixture.calls.push({name,parameters:input});if(fixture.action)return fixture.action(name,input);const report=fixture.report('not_connected');if(input[0]?.action==='stop')report.readScope='retirement';return report;
 };
 return fixture;
}
const readinessPanel=ui=>ui.$('transition-steps').find(n=>n.dataset.annualReadiness==='connections');
const readinessButton=(ui,label)=>readinessPanel(ui).find(n=>n.tagName==='button'&&n.textContent===label);
async function readyManaged(ui){ui.window.ASME_HUB_CONFIG.annualProvisioner.url='https://script.google.com/macros/s/MOCK_WEB_DEPLOYMENT_123456789012345/exec';await ui.go('T02');await connectSetup(ui);await runSetup(ui);}


for(const mode of ['production','rehearsal']) test('Guide 13 '+mode+' view preserves raw progress and note save writes exact historical backup',async()=>{
 const year='2027-2028',old=state.emptyProgress(year,state.createTransitionRun('Existing handoff',mode,'guide13-retained'));
 old.guideVersion='officer-transition-guide-13';old.steps=Object.fromEntries(definitions.TRANSITION_STEPS.map(s=>[s.id,s.launch&&mode==='rehearsal'?'skipped':'complete']));old.checks=Object.fromEntries(definitions.TRANSITION_CHECKS.filter(c=>state.checkApplies(c,mode)).map(c=>[c.id,'passed']));old.checks.V10='unable';old.notes={T04:'Original communications evidence',V10:'Old expert access gate',T01:'Original access note'};if(mode==='rehearsal')old.reasons.T05='Practice only — no launch';
 const raw=JSON.stringify(old),key=state.storageKey(year,old.run.id),existing=new Map([[key,raw],['asmeHubTransitionSelectedRunV2:'+year,old.run.id]]),ui=browser(existing);
 await ui.go('T03');assert.equal(ui.$('transition-steps').find(n=>n.dataset.transitionControl==='V10').value,'needs_recheck');assert.equal(existing.get(key),raw);assert.equal(existing.has(key+':officer-transition-guide-13-backup'),false);
 await ui.go('T01');await ui.reason('T01','Current account and folder opened');
 assert.equal(existing.get(key+':officer-transition-guide-13-backup'),raw);const saved=ui.saved();assert.equal(saved.guideVersion,state.TRANSITION_GUIDE_VERSION);assert.equal(saved.run.id,old.run.id);assert.equal(saved.run.mode,mode);assert.equal(saved.notes.T04,old.notes.T04);assert.equal(saved.notes.V10,old.notes.V10);assert.equal(saved.checks.V10,'needs_recheck');assert.equal(saved.checks.V02,'passed');assert.equal(saved.checks.V17,mode==='rehearsal'?'needs_recheck':'passed');
});


const eventLink=ui=>readinessPanel(ui).find(n=>n.tagName==='a'&&n.dataset.eventControls==='true');
test("a known workspace mismatch blocks launch even when earlier reviews are saved",async()=>{
 const fixture=managedFixture(),first=browser(new Map(),[],false,fixture.client);
 await readyManaged(first);
 const value={...completedReviews("production"),run:first.saved().run};
 first.existing.set(state.storageKey(value.year,value.run.id),JSON.stringify(value));
 const ui=browser(first.existing,[],false,fixture.client);
 await ui.go("T02");
 await readinessButton(ui,"Sign in with chapter Google account").click();
 fixture.action=()=>({...fixture.report(),year:"2036-2037"});
 await readinessButton(ui,"Check connections").click();
 await ui.go("T05");
 assert.equal(ui.saved().steps.T02,"complete");
 assert.match(ui.$("transition-steps").textContent,/Verify the saved files before launch/);
 assert.equal(switchBox(ui,"history").disabled,true);
 assert.equal(finishAction(ui).disabled,true);
 await ui.go("T02");fixture.action=()=>fixture.report();
 await readinessButton(ui,"Check connections").click();
 await ui.go("T05");assert.equal(switchBox(ui,"history").disabled,false);
});

test('Hub exposes an in-place connection button only after a verified bound report',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);assert.equal(eventLink(ui),null);
 await readinessButton(ui,'Check connections').click();const url=new URL(eventLink(ui).href);
 assert.equal(url.hostname,'script.google.com');assert.equal(url.searchParams.get('year'),'2027-2028');assert.equal(url.searchParams.get('mode'),'production');assert.equal(url.searchParams.get('expectedRunKey'),fixture.config.runKey);assert.equal(url.searchParams.get('expectedConfigRevision'),'revision-1');
 assert.notEqual(readinessButton(ui,'Connect automatic event updates').disabled,true);assert.equal(readinessButton(ui,'Stop automatic event updates'),null);assert.deepEqual(ui.saved().checks,{});assert.deepEqual(fixture.calls.map(c=>c.name),['getAnnualSetupConfig','runAnnualSetup','checkAnnualReadiness']);
});
for(const mismatch of ['files','year','run','unsafe'])test('invalid '+mismatch+' report cannot expose hosted event controls',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);fixture.action=()=>{const value=fixture.report();if(mismatch==='files')value.fileIds.pointsMaster=value.fileIds.pointsExport;if(mismatch==='year')value.year='2028-2029';if(mismatch==='run')value.runKey='different';if(mismatch==='unsafe')value.checks[0].url='https://evil.test';return value;};await readinessButton(ui,'Check connections').click();assert.equal(eventLink(ui),null);assert.deepEqual(ui.saved().checks,{});
});
test('an unsafe configured web app cannot become an event controls link',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);ui.window.ASME_HUB_CONFIG.annualProvisioner.url='https://evil.test/macros/s/APP_DEPLOYMENT_123456789012345/exec';await readinessButton(ui,'Check connections').click();assert.equal(eventLink(ui),null);assert.match(readinessPanel(ui).textContent,/do not match the selected setup/);
});
test('readonly pending lifecycle preserves drafts and refuses a stale context',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),timers=setupTimers(),ui=browser(new Map(),[],false,fixture.client,timers);await readyManaged(ui);fixture.action=()=>pending.promise;
 const note=observation(ui,'V01');note.value='MOCK in-progress officer note';await note.emit('input');const running=readinessButton(ui,'Check connections').click();await readinessButton(ui,'Check connections').click();assert.equal(fixture.calls.filter(c=>c.name==='checkAnnualReadiness').length,1);
 let warning=false;ui.windowListeners.get('beforeunload')({preventDefault(){warning=true;}});assert.equal(warning,true);const input=annualField(ui);input.value='https://docs.google.com/spreadsheets/d/new_saved_draft_123456789012345/edit';await input.emit('input');pending.resolve(fixture.report());await running;
 assert.equal(eventLink(ui),null);assert.equal(observation(ui,'V01').value,'MOCK in-progress officer note');assert.equal(input.value,'https://docs.google.com/spreadsheets/d/new_saved_draft_123456789012345/edit');assert.equal(timers.pending.size,0);
});
test('freshness is rechecked when opening a previously rendered Google link',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);await readinessButton(ui,'Check connections').click();const link=eventLink(ui),now=Date.now;let prevented=false;
 try{Date.now=()=>now()+700000;await link.emit('click',{preventDefault(){prevented=true;}});}finally{Date.now=now;}
 assert.equal(prevented,true);assert.equal(eventLink(ui),null);assert.match(ui.$('transition-status').textContent,/report is old/);
});
test('retirement pending-stop exposes an explicit in-Hub confirmation without sending an action',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);await ui.go('T05');fixture.action=(name,input)=>{assert.equal(name,'checkAnnualReadiness');assert.equal(input[0].action,'stop');const value=fixture.report('not_connected');value.readScope='retirement';value.eventUpdates={status:'not_connected',scope:'This project.',triggerUid:'saved-uid',stopPending:true,detail:'Google removed the trigger; finish recording stopped status.'};return value;};await readinessButton(ui,'Check retired-year connection').click();
 assert.ok(eventLink(ui));assert.match(readinessPanel(ui).textContent,/Retirement needs attention/);assert.doesNotMatch(connectionCard(ui,'eventUpdates').textContent,/Not connected yet/);assert.equal(connectionCard(ui,'pointsExport'),null);assert.match(readinessPanel(ui).textContent,/Stop automatic event updates to finish its saved record/s);assert.ok(connectionCard(ui,'eventUpdates').find(n=>n.tagName==='input'&&n.type==='checkbox'));assert.equal(readinessButton(ui,'Stop automatic event updates').disabled,true);assert.deepEqual(ui.saved().checks,{});
});
test('in-Hub connect uses the bound embedded channel, shows pending and never auto-passes officer checks',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),bridgeCalls=[],timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,{...timers,runEmbeddedAnnualAction:options=>{bridgeCalls.push(options);return pending.promise;}});
 await readyManaged(ui);await readinessButton(ui,'Check connections').click();
 const button=readinessButton(ui,'Connect automatic event updates'),running=button.click();
 assert.equal(bridgeCalls.length,1);const request=bridgeCalls[0];
 assert.equal(request.action,'connect');assert.equal(request.confirmStop,false);assert.equal(request.context.year,'2027-2028');assert.equal(request.context.mode,'production');assert.equal(request.context.runKey,fixture.config.runKey);assert.equal(request.context.configRevision,fixture.config.configRevision);
 assert.equal(connectionState(ui,'eventUpdates'),'pending');assert.equal(readinessPanel(ui).querySelector('.transition-status').dataset.working,'true');
 await button.click();await readinessButton(ui,'Check connections').click();assert.equal(bridgeCalls.length,1);assert.equal(fixture.calls.filter(c=>c.name==='checkAnnualReadiness').length,1);
 request.assertContext();pending.resolve(fixture.report('installed'));await running;
 assert.equal(connectionState(ui,'eventUpdates'),'passed');assert.match(readinessPanel(ui).textContent,/Automatic event updates connected/);assert.equal(readinessButton(ui,'Connect automatic event updates'),null);assert.deepEqual(ui.saved().checks,{});assert.deepEqual(ui.saved().steps,{});assert.equal(timers.pending.size,0);
 assert.ok(fixture.calls.every(c=>['getAnnualSetupConfig','runAnnualSetup','checkAnnualReadiness'].includes(c.name)));
});
for(const mismatch of ['files','year','run','scope'])test('in-Hub connect rejects a returned '+mismatch+' mismatch without recording success',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:async()=>{const value=fixture.report('installed');if(mismatch==='files')value.fileIds.pointsMaster=value.fileIds.pointsExport;if(mismatch==='year')value.year='2028-2029';if(mismatch==='run')value.runKey='other';if(mismatch==='scope')value.readScope='retirement';return value;}});
 await readyManaged(ui);await readinessButton(ui,'Check connections').click();await readinessButton(ui,'Connect automatic event updates').click();
 assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.equal(eventLink(ui),null);assert.doesNotMatch(readinessPanel(ui).textContent,/Automatic event updates connected/);assert.deepEqual(ui.saved().checks,{});
});
test('in-Hub connect revalidates report freshness before sending an embedded action',async()=>{
 const fixture=managedFixture(),calls=[],ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:async options=>{calls.push(options);return fixture.report('installed');}});await readyManaged(ui);await readinessButton(ui,'Check connections').click();
 const button=readinessButton(ui,'Connect automatic event updates'),now=Date.now;
 try{Date.now=()=>now()+700000;await button.click();}finally{Date.now=now;}
 assert.equal(calls.length,0);assert.match(ui.$('transition-status').textContent,/report is old/);assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.deepEqual(ui.saved().checks,{});
});
test('a fresh embedded success is accepted when the old preflight expires after dispatch',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),calls=[],ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:options=>{calls.push(options);return pending.promise;}}),now=Date.now;
 await readyManaged(ui);fixture.action=()=>{const value=fixture.report('not_connected');value.checkedAt=new Date(now()-590000).toISOString();return value;};await readinessButton(ui,'Check connections').click();
 const running=readinessButton(ui,'Connect automatic event updates').click();assert.equal(calls.length,1);calls[0].assertBeforeSend();
 try{
  Date.now=()=>now()+20000;
  assert.doesNotThrow(()=>calls[0].assertContext());assert.throws(()=>calls[0].assertBeforeSend(),/report is old/);
  const fresh=fixture.report('installed');fresh.checkedAt=new Date(Date.now()).toISOString();pending.resolve(fresh);await running;
  assert.equal(connectionState(ui,'eventUpdates'),'passed');assert.match(ui.$('transition-status').textContent,/Automatic event updates connected/);assert.deepEqual(ui.saved().checks,{});
 }finally{Date.now=now;}
});
test('a preflight expiring while Google loads blocks dispatch through assertBeforeSend',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),calls=[],ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:options=>{calls.push(options);return pending.promise;}}),now=Date.now;
 await readyManaged(ui);fixture.action=()=>{const value=fixture.report('not_connected');value.checkedAt=new Date(now()-590000).toISOString();return value;};await readinessButton(ui,'Check connections').click();
 const running=readinessButton(ui,'Connect automatic event updates').click();assert.equal(calls.length,1);let sent=false;
 try{
  Date.now=()=>now()+20000;assert.doesNotThrow(()=>calls[0].assertContext());
  let dispatchError;try{calls[0].assertBeforeSend();sent=true;}catch(error){dispatchError=error;}
  assert.equal(sent,false);assert.match(dispatchError.message,/report is old/);pending.resolve(Promise.reject(dispatchError));await running;
  assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.match(ui.$('transition-status').textContent,/report is old/);assert.deepEqual(ui.saved().checks,{});
 }finally{Date.now=now;}
});
test('an embedded failure preserves unsaved notes and annual link edits and leaves connection unconfirmed',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:()=>pending.promise});await readyManaged(ui);await readinessButton(ui,'Check connections').click();
 const note=observation(ui,'V01');note.value='MOCK officer draft kept through connection failure';await note.emit('input');
 const running=readinessButton(ui,'Connect automatic event updates').click();const input=annualField(ui);input.value='https://docs.google.com/spreadsheets/d/draft_only_12345678901234567890/edit';await input.emit('input');
 pending.resolve(Promise.reject(Error('Google could not confirm this action. Check connections before retrying.')));await running;
 assert.equal(observation(ui,'V01').value,'MOCK officer draft kept through connection failure');assert.equal(annualField(ui).value,input.value);assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.deepEqual(ui.saved().checks,{});assert.match(ui.$('transition-status').textContent,/could not confirm/);
});
test('a link edit during an embedded action prevents its late report becoming current evidence',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),calls=[],ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:options=>{calls.push(options);return pending.promise;}});await readyManaged(ui);await readinessButton(ui,'Check connections').click();
 const running=readinessButton(ui,'Connect automatic event updates').click(),input=annualField(ui);input.value='https://docs.google.com/spreadsheets/d/changed_context_1234567890123456/edit';await input.emit('input');
 assert.throws(()=>calls[0].assertContext(),/unsaved|changed/i);pending.resolve(fixture.report('installed'));await running;
 assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.equal(eventLink(ui),null);assert.equal(annualField(ui).value,input.value);assert.deepEqual(ui.saved().checks,{});
});
test('retired-year stop needs the explicit checkbox and keeps mutations out of scripts.run',async()=>{
 const fixture=managedFixture(),calls=[],ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:async options=>{calls.push(options);const stopped=fixture.report('not_connected');stopped.readScope='retirement';stopped.checks.push({id:'event_updates',label:'Retired automatic updates',status:'passed',detail:'No managed updater remains.'});return stopped;}});
 await readyManaged(ui);await ui.go('T05');fixture.action=(name,input)=>{assert.equal(name,'checkAnnualReadiness');assert.equal(input[0].action,'stop');const value=fixture.report('installed');value.readScope='retirement';return value;};await readinessButton(ui,'Check retired-year connection').click();
 const box=connectionCard(ui,'eventUpdates').find(n=>n.tagName==='input'&&n.type==='checkbox'),button=readinessButton(ui,'Stop automatic event updates');assert.equal(button.disabled,true);await button.click();assert.equal(calls.length,0);
 box.checked=true;await box.emit('change');assert.equal(button.disabled,false);await button.click();
 assert.equal(calls.length,1);assert.equal(calls[0].action,'stop');assert.equal(calls[0].confirmStop,true);assert.equal(calls[0].context.action,'stop');assert.equal(calls[0].context.runKey,fixture.config.runKey);assert.equal(connectionState(ui,'eventUpdates'),'passed');assert.match(readinessPanel(ui).textContent,/Automatic updates stopped for this closed year/);assert.deepEqual(ui.saved().checks,{});assert.equal(readinessButton(ui,'Stop automatic event updates'),null);assert.ok(fixture.calls.every(c=>['getAnnualSetupConfig','runAnnualSetup','checkAnnualReadiness'].includes(c.name)));
});

for(const remaining of ['installed','pending_record'])test('retired-year stop does not claim success while '+remaining+' remains',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:async()=>{const value=fixture.report(remaining==='installed'?'installed':'not_connected');value.readScope='retirement';value.ready=false;if(remaining==='pending_record')value.eventUpdates={status:'not_connected',scope:'This project.',triggerUid:'saved-uid',stopPending:true,detail:'Trigger deletion needs its stopped record finalized.'};value.checks.push({id:'event_updates',label:'Retired automatic updates',status:'action_needed',detail:'The stop has not been confirmed complete.'});return value;}});
 await readyManaged(ui);await ui.go('T05');fixture.action=()=>{const value=fixture.report('installed');value.readScope='retirement';return value;};await readinessButton(ui,'Check retired-year connection').click();
 const box=connectionCard(ui,'eventUpdates').find(n=>n.tagName==='input'&&n.type==='checkbox');box.checked=true;await box.emit('change');await readinessButton(ui,'Stop automatic event updates').click();
 assert.match(ui.$('transition-status').textContent,/still needs attention/);assert.doesNotMatch(ui.$('transition-status').textContent,/Automatic updates stopped/);assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.ok(readinessButton(ui,'Stop automatic event updates'));assert.deepEqual(ui.saved().checks,{});
});

for(const status of ['installed','pending_record'])test('a contradictory retired passed check cannot turn '+status+' into a green stopped badge',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);await ui.go('T05');
 fixture.action=()=>{const value=fixture.report(status==='installed'?'installed':'not_connected');value.readScope='retirement';if(status==='pending_record')value.eventUpdates={status:'not_connected',scope:'This project.',triggerUid:'saved-uid',stopPending:true,detail:'Finish the stopped record.'};value.checks.push({id:'event_updates',label:'Retired automatic updates',status:'passed',detail:'Contradictory MOCK passed detail.'});return value;};
 await readinessButton(ui,'Check retired-year connection').click();assert.equal(connectionState(ui,'eventUpdates'),'unchecked');assert.doesNotMatch(connectionCard(ui,'eventUpdates').textContent,/Stopped for this retired year/);assert.ok(readinessButton(ui,'Stop automatic event updates'));assert.deepEqual(ui.saved().checks,{});
});

test('reloaded Step3 signs in for readonly checks without recreating annual files',async()=>{
 const fixture=managedFixture(),first=browser(new Map(),[],false,fixture.client);await readyManaged(first);const ui=browser(new Map(first.existing),[],false,fixture.client);ui.window.ASME_HUB_CONFIG.annualProvisioner.url=first.window.ASME_HUB_CONFIG.annualProvisioner.url;await ui.go('T03');await readinessButton(ui,'Sign in with chapter Google account').click();await readinessButton(ui,'Check connections').click();assert.ok(eventLink(ui));assert.equal(fixture.calls.filter(c=>c.name==='runAnnualSetup').length,1);
});


test('setup working indicator spans slow stages and clears on settlement',async()=>{
 const pending=deferredSetup(),fixture=connectedFixture({run:()=>pending.promise}),timers=setupTimers();
 const ui=browser(new Map(),[],false,fixture.client,timers);await ui.go('T02');await connectSetup(ui);
 assert.equal(connectedPanel(ui).querySelector('.transition-status').dataset.working,'false');
 const running=runSetup(ui);assert.equal(connectedPanel(ui).querySelector('.transition-status').dataset.working,'true');
 timers.fire();assert.equal(connectedPanel(ui).querySelector('.transition-status').dataset.working,'true');
 pending.resolve(Promise.reject(Error('MOCK interrupted request')));await running;
 assert.equal(connectedPanel(ui).querySelector('.transition-status').dataset.working,'false');
 assert.equal(setupButton(ui,'Create or reopen this year’s files').disabled,false);
});
const connectionCard=(ui,key)=>readinessPanel(ui).find(n=>n.dataset.connection===key);
const connectionState=(ui,key)=>connectionCard(ui,key).find(n=>n.className==='transition-connection-result').dataset.state;
test('three connection actions are visible before checks without claiming a reloaded connection is absent',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);
 for(const key of ['pointsExport','budgetExport','eventUpdates'])assert.equal(connectionState(ui,key),'unchecked');
 assert.match(connectionCard(ui,'eventUpdates').textContent,/Required once for each new year.*Not checked yet.*Check connections/s);
 assert.equal(eventLink(ui),null);assert.equal(readinessButton(ui,'Connect automatic event updates').disabled,true);assert.match(readinessPanel(ui).textContent,/click a cell showing #REF!.*click Allow access/is);
});
test('connection badges reflect matching outputs, suppress old green summaries while pending and clear after error',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);
 const report=()=>{const value=fixture.report('installed');for(const key of ['pointsExport','budgetExport'])for(const part of ['pointer','output'])value.checks.push({id:key+'_'+part,label:key+' '+part,status:key==='budgetExport'&&part==='output'?'action_needed':'passed',detail:'MOCK check'});value.ready=false;return value;};
 fixture.action=()=>report();await readinessButton(ui,'Check connections').click();
 assert.equal(connectionState(ui,'pointsExport'),'passed');assert.equal(connectionState(ui,'budgetExport'),'unchecked');assert.equal(connectionState(ui,'eventUpdates'),'passed');
 const pending=deferredSetup();fixture.action=()=>pending.promise;const running=readinessButton(ui,'Check connections').click();
 for(const key of ['pointsExport','budgetExport','eventUpdates'])assert.equal(connectionState(ui,key),'pending');
 assert.equal(readinessPanel(ui).find(n=>n.className.includes('transition-connection-summary')),null);
 assert.equal(readinessPanel(ui).querySelector('.transition-status').dataset.working,'true');
 pending.resolve(Promise.reject(Error('MOCK read failed')));await running;
 for(const key of ['pointsExport','budgetExport','eventUpdates'])assert.equal(connectionState(ui,key),'unchecked');
 assert.equal(eventLink(ui),null);assert.equal(readinessPanel(ui).querySelector('.transition-status').dataset.working,'false');assert.deepEqual(ui.saved().checks,{});
});


test('Step2 keeps all required reviews outside help and persistent tools survive repeated step switches',async()=>{
 const ui=browser();await importMock(ui);await ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form').emit('submit');const tools=ui.$('transition-saved-tools'),editor=ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form');
 for(let i=0;i<3;i++){
  await ui.go('T02');const help=ui.$('transition-steps').find(n=>n.className.includes('transition-step2-help'));
  assert.equal(tools.parent,help);assert.equal(help.open,false);assert.equal(ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form'),editor);
  for(const id of ['V01','V02','V07','V21']){const c=ui.$('transition-steps').find(n=>n.dataset.transitionControl===id);assert.ok(c);assert.equal(help.find(n=>n===c),c);const box=ui.$('transition-steps').find(n=>n.dataset.reviewConfirmation===id);assert.ok(box);assert.equal(help.find(n=>n===box),null);}
  assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-team-checks')).tagName,'div');
  await ui.go('T03');assert.equal(tools.parent.className,'transition-dialog-body');assert.equal(ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form'),editor);
 }
});
test('Step2 reveals a link draft started on another step without losing the persistent editor',async()=>{
 const ui=browser();await importMock(ui);await ui.go('T03');const editor=ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form'),input=annualField(ui);input.value='https://docs.google.com/spreadsheets/d/unsaved_review_link_12345678901234/edit';await input.emit('input');
 await ui.go('T02');const help=ui.$('transition-steps').find(n=>n.className.includes('transition-step2-help'));
 assert.equal(help.open,true);assert.equal(ui.$('transition-dialog').find(n=>n.id==='transition-annual-links-form'),editor);assert.equal(annualField(ui),input);assert.match(input.value,/unsaved_review_link/);
});


test('Step2 checkbox confirmations preserve existing results and require every review before continuing',async()=>{
 const ui=browser();await importMock(ui);await ui.choose('V21','passed');
 const checkbox=id=>ui.$('transition-steps').find(n=>n.dataset.reviewConfirmation===id);
 assert.equal(checkbox('V21').checked,true);assert.equal(checkbox('V01').checked,false);
 for(const id of ['V01','V02','V07']){checkbox(id).checked=true;await checkbox(id).emit('change');assert.equal(checkbox(id).focused,true);}
 assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-finish-step')).disabled,false);
 checkbox('V02').checked=false;await checkbox('V02').emit('change');
 assert.equal(ui.saved().checks.V02,undefined);assert.equal(ui.$('transition-steps').find(n=>n.className.includes('transition-finish-step')).disabled,true);
});

// Model the scroll clamp browsers can apply while the old step is detached.
function detachScrollModel(ui) {
 const body=ui.$('transition-dialog').querySelector('.transition-dialog-body'),list=ui.$('transition-steps'),replace=list.replaceChildren.bind(list);
 body.scrollTop=0;list.replaceChildren=(...children)=>{replace(...children);body.scrollTop=0;};return body;
}
for(const outcome of ['success','failure'])test('connection check preserves the current reading position through start, slow status and '+outcome,async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),timers=setupTimers(),ui=browser(new Map(),[],false,fixture.client,timers);await readyManaged(ui);
 const body=detachScrollModel(ui);body.scrollTop=640;fixture.action=()=>pending.promise;
 const running=readinessButton(ui,'Check connections').click();assert.equal(body.scrollTop,640);assert.equal(ui.$('transition-steps').find(n=>n.focused),null);
 body.scrollTop=810;timers.fire();assert.equal(body.scrollTop,810);
 if(outcome==='success')pending.resolve(fixture.report('not_connected'));else pending.resolve(Promise.reject(Error('MOCK network failure')));
 await running;assert.equal(body.scrollTop,810);assert.equal(ui.$('transition-steps').find(n=>n.focused),null);assert.deepEqual(ui.saved().checks,{});
 await ui.go('T03');assert.equal(body.scrollTop,0);assert.ok(ui.$('transition-steps').find(n=>n.tagName==='h3'&&n.focused));
});
test('connect completion preserves a later user scroll rather than the original button position',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),ui=browser(new Map(),[],false,fixture.client,{runEmbeddedAnnualAction:()=>pending.promise});await readyManaged(ui);await readinessButton(ui,'Check connections').click();
 const body=detachScrollModel(ui);body.scrollTop=500;
 const running=readinessButton(ui,'Connect automatic event updates').click();assert.equal(body.scrollTop,500);
 body.scrollTop=760;pending.resolve(fixture.report('installed'));await running;assert.equal(body.scrollTop,760);assert.equal(connectionState(ui,'eventUpdates'),'passed');assert.deepEqual(ui.saved().checks,{});
});
test('connection results keep a visible stable anchor when content above it changes height',async()=>{
 const fixture=managedFixture(),pending=deferredSetup(),ui=browser(new Map(),[],false,fixture.client);await readyManaged(ui);
 const body=detachScrollModel(ui);let layoutShift=0;
 const all=()=>{const nodes=[];const visit=n=>{for(const c of n.children||[]){nodes.push(c);visit(c);}};visit(body);return nodes;};
 const keyFor=attribute=>attribute.slice(5).replace(/-([a-z])/g,(_m,c)=>c.toUpperCase());
 const decorate=node=>{if(!node)return node;if(!node.getBoundingClientRect){const shift=layoutShift;node.getBoundingClientRect=()=>{const base=node.dataset.connection==='eventUpdates'?620:node.dataset.connectionActions?800:node.dataset.reviewConfirmation?1000:node.dataset.connection==='budgetExport'?460:300;return {top:100+base+shift-body.scrollTop,bottom:200+base+shift-body.scrollTop};};}return node;};
 const create=ui.document.createElement;ui.document.createElement=tag=>decorate(create(tag));
 const original=body.querySelector.bind(body);
 body.getBoundingClientRect=()=>({top:100,bottom:600});
 body.querySelectorAll=selector=>{const key=keyFor(selector.slice(1,-1));return all().filter(n=>n.dataset[key]!==undefined).map(decorate);};
 body.querySelector=selector=>{const match=selector.match(/^\[(data-[\w-]+)="([^"]+)"\]$/);return match?decorate(all().find(n=>n.dataset[keyFor(match[1])]===match[2])):original(selector);};
 body.scrollTop=650;fixture.action=()=>pending.promise;const running=readinessButton(ui,'Check connections').click();assert.equal(body.scrollTop,650);
 body.scrollTop=780;layoutShift=120;pending.resolve(fixture.report('installed'));await running;
 assert.equal(body.scrollTop,900,'maintains the visible action row offset after the report changes its document position');
 assert.equal(body.querySelector('[data-connection-actions="true"]').getBoundingClientRect().top,120);
});

test("unanswered reviews are named with jump links and answered work shows In progress", async () => {
  const ui = browser(); await ui.go("T03");
  const card = ui.$("transition-steps");
  const links = card.find(n => n.className === "transition-remaining-list");
  assert.ok(links, "remaining questions are listed");
  const buttons = links.children.map(item => item.children[0]);
  assert.ok(buttons.length > 0);
  assert.ok(buttons.every(button => button.tagName === "button" && button.textContent.trim().length > 0));
  const pill = () => ui.$("transition-steps").find(n => n.className === "transition-step-state");
  assert.equal(pill().dataset.state, "not_started");
  const first = ui.$("transition-steps").find(n => n.tagName === "select" && n.dataset.transitionControl);
  await ui.choose(first.dataset.transitionControl, "passed");
  assert.equal(pill().dataset.state, "in_progress");
  assert.equal(pill().textContent, "In progress");
});

test("the step tracker names all five steps and marks the current one", async () => {
  const ui = browser(); await ui.go("T03");
  const items = ui.$("transition-stepper").children;
  assert.equal(items.length, 5);
  assert.deepEqual(items.map(item => item.children[0].children[1].textContent), ["Choose year", "Set up files", "Attendance & budget", "Calendar & messages", "Approve & start"]);
  assert.equal(items[2].dataset.state, "current");
  assert.equal(items[2].children[0].attrs["aria-current"], "step");
  assert.match(ui.$("transition-position").textContent, /^Step 3 of 5 · /);
});

test("Steps 3–5 answer with Done / Need help / Doesn’t apply and show how to check", async () => {
  const ui = browser(); await ui.go("T03");
  const card = ui.$("transition-steps");
  const answers = card.find(n => n.className === "transition-answer-card");
  assert.ok(answers, "question shown as an answer card");
  assert.ok(answers.find(n => n.className === "transition-how-to"), "how-to-check hint shown");
  const id = answers.find(n => n.tagName === "select").dataset.transitionControl;
  const button = value => ui.$("transition-steps").find(n => n.dataset?.answerFor === id && n.dataset.answer === value);
  assert.deepEqual(["passed", "unable", "skipped"].map(v => button(v).textContent), ["✓ Done", "Need help", "Doesn’t apply"]);
  await button("passed").click();
  assert.equal(ui.saved().checks[id], "passed");
  assert.equal(button("passed").attrs["aria-pressed"], "true");
  await button("passed").click();
  assert.equal(ui.saved().checks[id], undefined, "clicking Done again undoes it");
  for (const group of ui.$("transition-steps").findAll?.(n => n.className?.includes("transition-team-checks")) || []) assert.equal(group.open, true);
});

test("Step 1 explains the guide before a checklist starts", async () => {
  const ui = browser(); await ui.go("T01");
  const start = ui.$("transition-steps").find(n => n.className === "transition-start-here");
  assert.ok(start);
  assert.match(start.textContent, /Practice first/);
  assert.match(start.textContent, /asmeohiostate@gmail\.com/);
});

test("Step 1 opens the President’s quick start in a new tab without an opener", async () => {
  const ui = browser();
  await ui.go("T01");
  const start = ui.$("transition-steps").find(node => node.className === "transition-start-here");
  const guide = start.find(node => node.tagName === "a" && node.textContent === "Read the 1-page guide");
  assert.ok(guide);
  assert.equal(guide.href, "https://github.com/ASME-OSU/ASME-HUB/blob/main/docs/officer-transition/president-quick-start.md");
  assert.equal(guide.target, "_blank");
  assert.equal(guide.rel, "noopener");
});

test("the local backup receipt stays out of progress exports", () => {
 const year = "2027-2028";
 const candidate = state.emptyProgress(year, state.createTransitionRun("Practice fixture", "rehearsal", "verified"));
 const summary = {revision: "36b6b5ce-dfc3-4fff-80ef-32ce0e07f11b", updatedAt: "2026-12-01T20:12:00.000Z"};
 const local = backups.withBackupReceipt(candidate, summary, true);
 assert.equal(backups.readBackupReceipt(local).revision, summary.revision);
 const exported = JSON.parse(state.exportProgress(JSON.parse(local), definitions.TRANSITION_STEPS, definitions.TRANSITION_CHECKS));
 assert.equal(exported.googleBackup, undefined);
 assert.equal(exported.run.id, candidate.run.id);
});

test('auto-close past events is optional and reports failed work without marking a checklist as passed',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);
 await readyManaged(ui);
 fixture.action=()=>({...fixture.report(),nightlyTidyUp:{status:'failed',lastRunAt:new Date(Date.now()-60000).toISOString(),closedEvents:1}});
 await readinessButton(ui,'Check connections').click();
 assert.match(connectionCard(ui,'eventUpdates').textContent,/closed 1 past event\. Google could not finish/);
 assert.equal(readinessButton(ui,'Turn off auto-close past events').disabled,true);
 assert.equal(readinessButton(ui,'Turn on auto-close past events'),null);
 assert.deepEqual(ui.saved().checks,{});
});

test('a malformed nightly report cannot authorize either schedule change',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);
 await readyManaged(ui);
 fixture.action=()=>({...fixture.report(),nightlyTidyUp:{status:'ran',lastRunAt:new Date().toISOString(),closedEvents:-2}});
 await readinessButton(ui,'Check connections').click();
 assert.match(ui.$('transition-status').textContent,/invalid auto-close past events result/);
 assert.equal(eventLink(ui),null);
 assert.equal(readinessButton(ui,'Turn on auto-close past events').disabled,true);
});

test('the current-year connection report shows auto-close past events without staging or launch claims',async()=>{
 const fixture=managedFixture(),ui=browser(new Map(),[],false,fixture.client);
 await readyManaged(ui);
 fixture.action=()=>({...fixture.report('not_connected'),readScope:'current',ready:false,nightlyTidyUp:{status:'scheduled'}});
 await readinessButton(ui,'Check connections').click();
 assert.match(readinessPanel(ui).textContent,/Current-year connection status/);
 assert.match(connectionCard(ui,'eventUpdates').textContent,/Waiting for this workbook’s first run/);
 assert.equal(connectionCard(ui,'pointsExport'),null);
 assert.equal(readinessButton(ui,'Connect automatic event updates'),null);
 assert.deepEqual(ui.saved().checks,{});
});

test("connection report shows delivery time in plain words, not raw ISO", async () => {
  const fixture = managedFixture(), ui = browser(new Map(), [], false, fixture.client); await readyManaged(ui);
  fixture.action = () => Promise.resolve({ ...fixture.report("observed"), eventUpdates: { ...fixture.report("observed").eventUpdates, lastObservedAt: new Date(Date.now() - 60000).toISOString() } });
  await readinessButton(ui, "Check connections").click();
  const text = ui.$("transition-steps").textContent;
  assert.doesNotMatch(text, /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/);
});

test("Practice Step 3 leads with the automatic check; a local preview explains it needs the live Hub; Real handoff has none",async()=>{
 const practice=browser();practice.window.ASME_HUB_CONFIG.annualProvisioner={url:"https://script.google.com/macros/s/chapter_setup/exec"};practice.$("transition-run-mode").value="rehearsal";await startRun(practice);await practice.go("T03");
 await new Promise(resolve=>setImmediate(resolve));
 const steps=practice.$("transition-steps");const panel=steps.find(n=>n.dataset.workGroup==="self-test");
 assert.ok(panel,"automatic check panel is shown in Practice");
 assert.equal(panel.find(n=>n.tagName==="h4").textContent,"Automatic Practice check");
 assert.equal(panel.find(n=>n.tagName==="p").textContent,"Google runs these checks on temporary Practice files and puts them in Trash afterward. It takes about 20 minutes and keeps going if you close the Hub. Use your own Practice files for the access, event update and export checks below. If you edit events while it runs, the check-in form can take a few extra minutes to catch up.");
 const groups=steps.filter?steps.filter(n=>n.dataset.workGroup):null;
 const run=panel.find(n=>n.tagName==="button"&&/Run the automatic check/.test(n.textContent));assert.ok(run);assert.equal(run.disabled,true);
 const status=panel.querySelector(".transition-self-test-status");assert.match(status.textContent,/live Officer Hub/);
 assert.ok(panel.find(n=>n.tagName==="button"&&n.textContent==="Try again"));
 const fallback=panel.find(n=>n.tagName==="a");const url=new URL(fallback.href);assert.equal(url.searchParams.get("mode"),"rehearsal");assert.equal(fallback.textContent,"Open Annual Setup instead ↗");
 const attendance=steps.find(n=>n.dataset.workGroup==="attendance");assert.match(attendance.find(n=>n.tagName==="p").textContent,/^The automatic check above covers check-in arrival, the response tab and points/);
 const hand=attendance.find(n=>n.tagName==="details"&&n.className.includes("transition-hand-check"));assert.ok(hand,"hand-check steps sit in a drop-down");assert.equal(hand.open,false);
 assert.equal(hand.find(n=>n.tagName==="summary").textContent,"Check by hand instead");
 assert.match(hand.find(n=>n.tagName==="p").textContent,/^Start on the Points Master’s README tab/);
 for(const label of ["Open Points Master","Open check-in form","Open Points Export"])assert.ok(hand.find(n=>n.tagName==="a"&&n.textContent===label),label+" is inside the drop-down");
 assert.ok(hand.find(n=>n.tagName==="button"&&n.textContent==="Go to Step 2: file setup"),"setup help moves with the links");
 const real=browser();await startRun(real);await real.go("T03");assert.equal(real.$("transition-steps").find(n=>n.dataset.workGroup==="self-test"),null);
 const realAttendance=real.$("transition-steps").find(n=>n.dataset.workGroup==="attendance");assert.equal(realAttendance.find(n=>n.tagName==="details"&&n.className.includes("transition-hand-check")),null);assert.match(realAttendance.find(n=>n.tagName==="p").textContent,/^Start on the Points Master’s README tab/);
});


// The self-test's saved checks, in order, as the Google side reports them.
const SELF_TEST_CHECKS = [
 ["preclean", "Earlier test files cleared"], ["setup", "Private test year created"],
 ["submit", "Five fictional check-ins submitted"], ["arrival", "Five check-ins arrived in the response sheet"],
 ["responseTab", "Check-ins went only to the linked response tab"], ["memberA", "Member A has 13 points"],
 ["memberB", "Member B has 8 points"], ["duplicate", "Duplicate check-in is in the review queue"],
 ["missing", "Missing profile is in the review queue"], ["sanity", "All eight pre-flight checks pass"],
 ["readiness", "Annual connections are ready"], ["choices", "Form choices match the open, scored events"],
 ["autoClose", "Auto-close closes only the past event"], ["budget", "Sample budget totals match"],
 ["cleanup", "Test files and settings cleared"]
];
const AUTO_ANSWERS = ["V26", "V04", "V03", "V24"];
const SELF_TEST_RUN = "3b1e8bf3-30de-4ac5-9633-ceda8b08794b";
const OTHER_SELF_TEST_RUN = "092f6e4d-2a3d-4ccd-bd9e-ac12b3422988";
const tickSelfTest = () => new Promise(resolve => setImmediate(resolve));
const finishedSelfTest = (runId, failedCheck) => ({
 running: false, finishing: false, cleanupPending: false,
 last: {
   at: "2026-12-04T00:40:29.764Z", elapsedSeconds: 835, pass: !failedCheck, runId, testVersion: 3,
   checks: SELF_TEST_CHECKS.map(([id, label]) => ({
     id, label, pass: id !== failedCheck, detail: id === "memberA" ? "The annual total was 13." : "Checked."
   }))
 }
});
function selfTestUI(existing = new Map()) {
 const requests = [], connections = [], timers = [], replies = [];
 const faults = {
   setTimeout: (fn, delay) => timers.push({fn, delay}), clearTimeout() {},
   openPracticeSelfTest: options => ({
     ready: new Promise(resolve => connections.push({resolve, options})),
     request: type => new Promise(resolve => { requests.push(type); replies.push(resolve); }),
     close() {}
   })
 };
 const ui = browser(existing, [], false, null, faults);
 ui.window.ASME_HUB_CONFIG.annualProvisioner = {url: "https://script.google.com/macros/s/chapter_setup/exec"};
 const panel = () => ui.$("transition-steps").find(node => node.dataset.workGroup === "self-test");
 const run = () => panel().find(node => node.tagName === "button" && /Run the automatic check/.test(node.textContent));
 const status = () => panel().querySelector(".transition-self-test-status").textContent;
 const receiptKey = () => `asmeHubSelfTestRunV1:2027-2028:${ui.saved().run.id}`;
 const receipt = () => JSON.parse(existing.get(receiptKey()) || "null");
 const open = async () => {
   if (!ui.$("transition-run").value) {
     ui.$("transition-run-mode").value = "rehearsal";
     await startRun(ui);
   }
   await ui.go("T03");
   await tickSelfTest();
 };
 const ready = async (status = {running: false, finishing: false, cleanupPending: false, last: null}) => {
   connections.shift().resolve({workspaceSaved: true, status}); await tickSelfTest();
 };
 const reply = async status => { replies.shift()(status); await tickSelfTest(); };
 const start = async (runId = SELF_TEST_RUN) => {
   await run().click();
   assert.match(status(), /Starting/);
   assert.equal(run().disabled, true);
   const {last} = finishedSelfTest(runId);
   await reply({running: true, finishing: false, cleanupPending: false, last: null, progress: {
     runId, step: "Checking annual connections", stepNumber: 4, stepCount: 7,
     elapsedSeconds: 252, checkCount: 15, done: last.checks.slice(0, 2)
   }});
 };
 const finish = async result => {
   const poll = timers.filter(timer => timer.delay === 5000).at(-1);
   assert.ok(poll, "polls while running");
   poll.fn();
   assert.equal(requests.at(-1), "status");
   await reply(result);
 };
 return {...ui, panel, run, status, open, ready, start, finish, reply, timers, receipt, receiptKey, connections, requests};
}

test("the automatic check waits and starts itself when Google is saving a backup, then gives up with the reason", async () => {
 const ui = selfTestUI(); await ui.open(); await ui.ready();
 const busy = () => ui.reply(Promise.reject(Error("Annual setup is busy, try again in a minute")));
 const waits = () => ui.timers.filter(timer => timer.delay === 20000);
 await ui.run().click(); await busy(); await tickSelfTest();
 assert.match(ui.status(), /start by itself in a moment/); assert.equal(ui.run().disabled, true);
 for (let tries = 1; tries <= 5; tries++) {
   assert.equal(waits().length, tries); waits().at(-1).fn(); assert.equal(ui.requests.length, tries + 1);
   await busy(); await tickSelfTest();
 }
 assert.equal(waits().length, 5); assert.match(ui.status(), /busy, try again in a minute/); assert.equal(ui.run().disabled, false);
 await ui.start(); assert.match(ui.status(), /Step 4 of 7/);
});

test("Practice Step 3 records only its watched run, shows all checks and starts again in the same panel", async () => {
 const ui = selfTestUI();
 await ui.open();
 assert.equal(ui.connections[0].options.url, ui.window.ASME_HUB_CONFIG.annualProvisioner.url);
 assert.match(ui.status(), /Connecting/);
 await ui.ready();
 assert.equal(ui.status(), "No automatic check has run yet.");
 assert.equal(ui.run().disabled, false);
 await ui.start();
 assert.deepEqual(ui.requests, ["run"]);
 assert.deepEqual(ui.receipt(), {runId: SELF_TEST_RUN, recorded: false, recheck: []});
 assert.equal(ui.status(), "Step 4 of 7: Checking annual connections…");
 assert.match(ui.panel().querySelector(".transition-self-test-clock").textContent, /^Running for 4 min 1\d s\. It usually takes about 20 minutes\.$/);
 assert.equal(ui.panel().querySelector(".transition-self-test-summary").textContent, "Checks finished so far: 2 of 15");
 await ui.finish(finishedSelfTest(SELF_TEST_RUN));

 const summary = ui.panel().querySelector(".transition-self-test-summary");
 assert.match(summary.textContent, /^Last automatic check: passed, 15 of 15 checks passed · .* · took 13 min 55 s$/);
 const panelText = ui.panel().textContent;
 assert.match(panelText, /temporary files[^]*didn’t verify the 2027–2028 exports/);
 assert.ok(panelText.indexOf("Allow access") < panelText.indexOf("✓ Passed"));
 assert.match(panelText, /Find this year’s files in Step 2/);
 assert.match(panelText, /Temporary file connections/);
 assert.doesNotMatch(panelText, /Annual connections are ready/);
 assert.ok(panelText.indexOf("Recorded in the checklist.") < panelText.indexOf("✓ Passed"));
 const results = ui.panel().querySelector("ul").children;
 assert.equal(results.length, 15);
 assert.ok(results.every(item => item.dataset.result === "passed"));
 assert.match(results[5].textContent, /✓ Passed: Member A has 13 points\.\s+The annual total was 13\./);
 for (const id of AUTO_ANSWERS) {
   assert.equal(ui.saved().checks[id], "passed", id);
   assert.match(ui.saved().notes[id], /^Automatic Practice check passed 15 of 15 on /);
 }
 assert.equal(ui.saved().checks.V19, undefined);
 assert.deepEqual(ui.receipt(), {runId: SELF_TEST_RUN, recorded: true, recheck: []});
 const next = ui.panel().querySelector(".transition-self-test-next");
 assert.match(next.textContent, /Recorded in the checklist\. \d+ more Step 3 questions to answer\./);
 assert.equal(ui.panel().find(node => node.tagName === "button" && /Record these results/.test(node.textContent)), null);
 const go = next.find(node => node.tagName === "button");
 let focused;
 ui.$("transition-steps").find(node => {
   if (node.tagName === "button" && node.dataset.answerFor) node.focus = () => { focused = node.dataset.answerFor; };
   return false;
 });
 await go.click();
 assert.ok(focused && !AUTO_ANSWERS.includes(focused));
 assert.equal(ui.saved().checks[focused], undefined);

 assert.match(ui.run().textContent, /again/);
 assert.equal(ui.run().disabled, false);
 await ui.start(OTHER_SELF_TEST_RUN);
 assert.deepEqual(ui.requests, ["run", "status", "run"]);
 assert.deepEqual(ui.receipt(), {runId: OTHER_SELF_TEST_RUN, recorded: false, recheck: []});
 await ui.finish(finishedSelfTest(OTHER_SELF_TEST_RUN));
 assert.equal(ui.receipt().recorded, true);
});

test("a passing result without a matching run and attempt is shown without recording", async () => {
 for (const scenario of ["another attempt", "another run", "no run ID"]) {
   const ui = selfTestUI();
   await ui.open();
   if (scenario !== "another attempt") {
     ui.existing.set(ui.receiptKey(), JSON.stringify({runId: SELF_TEST_RUN, recorded: false}));
   } else {
     ui.existing.set("asmeHubSelfTestRunV1:2027-2028:other-attempt", JSON.stringify({runId: OTHER_SELF_TEST_RUN, recorded: false}));
   }
   await ui.ready(finishedSelfTest(scenario === "no run ID" ? undefined : OTHER_SELF_TEST_RUN));
   assert.match(ui.panel().textContent, /Last automatic check: passed/);
   assert.match(ui.panel().textContent, /This result came from a run started outside this checklist/);
   assert.equal(ui.panel().querySelector(".transition-self-test-next"), null);
   for (const id of AUTO_ANSWERS) assert.equal(ui.saved().checks[id], undefined, `${scenario}: ${id}`);
 }
});

test("reopening mid-run records once, re-answers Check again set before the run, and preserves unable and skipped answers", async () => {
 const ui = selfTestUI();
 await ui.open();
 await ui.ready();
 await ui.choose("V04", "needs_recheck");
 await ui.choose("V03", "unable");
 await ui.choose("V24", "skipped");
 await ui.reason("V24", "Already reviewed separately");
 await ui.start();
 await ui.$("transition-dialog").emit("close");

 const reopened = selfTestUI(ui.existing);
 await reopened.open();
 await reopened.ready(finishedSelfTest(SELF_TEST_RUN));
 assert.equal(reopened.saved().checks.V26, "passed");
 assert.equal(reopened.saved().checks.V04, "passed", "Check again set before the run is what the run re-checks");
 assert.equal(reopened.saved().checks.V03, "unable");
 assert.equal(reopened.saved().checks.V24, "skipped");
 assert.equal(reopened.receipt().recorded, true);
 await reopened.choose("V26", "not_checked");

 const reopenedAgain = selfTestUI(ui.existing);
 await reopenedAgain.open();
 await reopenedAgain.ready(finishedSelfTest(SELF_TEST_RUN));
 assert.equal(reopenedAgain.saved().checks.V26, undefined, "the previous run does not fill the question again");
});

test("a failed check or failed cleanup records nothing even for the matching attempt", async () => {
 for (const failedCheck of ["memberB", "cleanup"]) {
   const ui = selfTestUI();
   await ui.open();
   await ui.ready();
   await ui.start();
   await ui.finish(finishedSelfTest(SELF_TEST_RUN, failedCheck));
   assert.match(ui.panel().textContent, /Last automatic check: failed, 14 of 15 checks passed/);
   assert.match(ui.panel().find(node => node.dataset.result === "failed" && node.tagName === "li").textContent, /✗ Failed/);
   assert.equal(ui.panel().querySelector(".transition-self-test-next"), null);
   for (const id of AUTO_ANSWERS) assert.equal(ui.saved().checks[id], undefined, id);
 }
});

test("Check again is explained in the panel, and only questions marked before the run are re-answered", async () => {
 const ui = selfTestUI();
 await ui.open();
 await ui.ready();
 await ui.choose("V26", "needs_recheck");
 assert.match(ui.panel().querySelector(".transition-self-test-recheck").textContent, /^One answer this check covers says Check again, usually because this checklist’s file links changed\. Run the automatic check again to record it\.$/);
 await ui.start();
 assert.equal(ui.panel().querySelector(".transition-self-test-recheck"), null, "hidden while the run is going");
 await ui.choose("V04", "needs_recheck");
 await ui.$("transition-dialog").emit("close");
 const reopened = selfTestUI(ui.existing);
 await reopened.open();
 await reopened.ready(finishedSelfTest(SELF_TEST_RUN));
 assert.equal(reopened.saved().checks.V26, "passed");
 assert.equal(reopened.saved().checks.V04, "needs_recheck", "marked after the run started, so it stays");
 assert.equal(reopened.saved().checks.V03, "passed");
});

test('a saved Practice checklist with a stale Control Center cannot confirm files or enable event updates', async () => {
 const fixture = managedFixture();
 fixture.config.workspaceMode = 'rehearsal';
 fixture.result.hubHandoff = JSON.stringify(mockHandoff());
 const ui = browser(new Map(), [], false, fixture.client);
 ui.$('transition-run-mode').value = 'rehearsal'; await startRun(ui);
 await readyManaged(ui);
 await ui.choose('V21', 'passed');
 await ui.reason('V21', 'Earlier check was recorded in the chapter profile.');
 const before = ui.saved();
 await readinessButton(ui, 'Check connections').click();
 assert.match(readinessPanel(ui).textContent, /different workspace.*Reopen setup/s);
 assert.equal(fixture.calls.some(call => call.name === 'checkAnnualReadiness'), false);
 assert.equal(readinessButton(ui, 'Connect automatic event updates').disabled, true);
 assert.equal(eventLink(ui), null);
 const reloaded = browser(new Map(ui.existing), [], false, fixture.client); await reloaded.go('T02');
 assert.match(readinessPanel(reloaded).textContent, /different workspace.*Reopen setup/s);
 assert.equal(reloaded.$('transition-steps').find(node => node.dataset.reviewConfirmation === 'V01').disabled, true);
 await reloaded.choose('V01', 'passed');
 assert.deepEqual(reloaded.saved(), before);
 await reloaded.$('transition-reset').click(); await reloaded.$('transition-reset-confirm').click();
 await reloaded.go('T02');
 assert.notEqual(reloaded.saved().run.id, before.run.id);
 assert.doesNotMatch(readinessPanel(reloaded).textContent, /different workspace.*Reopen setup/s);
});

test('a missing annual registry blocks the file review until a matching Google report is received', async () => {
 const fixture = managedFixture(), first = browser(new Map(), [], false, fixture.client);
 await readyManaged(first);
 for (const id of ['V01', 'V02', 'V07', 'V21']) await first.choose(id, 'passed');
 const runKey = fixture.config.runKey;
 fixture.config.runKey = '';
 const ui = browser(new Map(first.existing), [], false, fixture.client); await ui.go('T02');
 const finish = () => ui.$('transition-steps').find(node => node.className.includes('transition-finish-step'));
 const signIn = readinessButton(ui, 'Sign in with chapter Google account');
 const panel = readinessPanel(ui);
 const descendants = element => element.children.flatMap(child => [child, ...descendants(child)]);
 const order = descendants(panel);
 assert.ok(order.indexOf(signIn) < order.indexOf(panel.querySelector('.transition-import-help')));
 assert.ok(order.indexOf(readinessButton(ui, 'Check connections')) < order.indexOf(connectionCard(ui, 'eventUpdates')));
 await signIn.click();
 assert.match(readinessPanel(ui).textContent, /couldn’t find a completed 2027–2028 run/);
 assert.equal(finish().disabled, true);
 await ui.choose('T02', 'complete');
 assert.deepEqual(ui.saved(), first.saved());
 fixture.config.runKey = runKey;
 await readinessButton(ui, 'Sign in again').click();
 assert.equal(finish().disabled, true);
 await readinessButton(ui, 'Check connections').click();
 assert.match(readinessPanel(ui).textContent, /Google found 2027–2028.*matched its saved file destinations/);
 assert.equal(finish().disabled, false);
});

test('the connected check rejects a missing Practice row even when the reported registry and workbook IDs match', async () => {
 const fixture = managedFixture();
 fixture.config.workspaceMode = 'rehearsal';
 fixture.config.fileIds = fixture.report().fileIds;
 const handoff = mockHandoff();
 handoff.mock.controlCenterUrl = `https://docs.google.com/spreadsheets/d/${fixture.config.controlCenterId}/edit`;
 fixture.result.hubHandoff = JSON.stringify(handoff);
 fixture.result.fileIds = fixture.config.fileIds;
 fixture.action = () => { throw Error('Readiness setup requires this run’s unchanged inactive, noncurrent annual row. Review the settings sheet; no flags were changed.'); };
 const ui = browser(new Map(), [], false, fixture.client);
 ui.$('transition-run-mode').value = 'rehearsal'; await startRun(ui); await readyManaged(ui);
 await readinessButton(ui, 'Check connections').click();
 assert.match(readinessPanel(ui).textContent, /couldn’t verify 2027–2028 and its saved files/);
 assert.equal(eventLink(ui), null);
 assert.equal(readinessButton(ui, 'Connect automatic event updates').disabled, true);
 assert.equal(ui.$('transition-steps').find(node => node.dataset.reviewConfirmation === 'V01').disabled, true);
});

test('an unavailable connection check leaves the manual file review open without enabling event controls', async () => {
 const fixture = managedFixture(), ui = browser(new Map(), [], false, fixture.client);
 fixture.action = () => { throw Error('Annual Setup could not be reached.'); };
 await readyManaged(ui);
 await readinessButton(ui, 'Check connections').click();
 assert.match(readinessPanel(ui).textContent, /Annual Setup could not be reached/);
 assert.doesNotMatch(readinessPanel(ui).textContent, /Google found/);
 assert.equal(eventLink(ui), null);
 assert.equal(readinessButton(ui, 'Connect automatic event updates').disabled, true);
 await ui.choose('V01', 'passed');
 assert.equal(ui.saved().checks.V01, 'passed');
});
