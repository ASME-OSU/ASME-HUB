// Validate remote observations before showing them or using their identities in a write.
const ID = /^[A-Za-z0-9_-]{20,200}$/;
export class AnnualWorkspaceMismatch extends Error {}
export function validAnnualRunKey(value, year, controlCenterId, rootFolderId) {
  const prefix = 'ASME_SIMPLE_ANNUAL_';
  if (typeof value !== 'string' || value.length > 700 || !value.startsWith(prefix)) return false;
  try {
    const parts = JSON.parse(value.slice(prefix.length));
    return Array.isArray(parts) && parts.length === 3 && parts[0] === year && /^\d{4}-\d{4}$/.test(year) && ID.test(parts[1]) && ID.test(parts[2]) && parts[2] === controlCenterId && (!rootFolderId || parts[1] === rootFolderId) && prefix + JSON.stringify(parts) === value;
  } catch { return false; }
}
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
function text(value, max, optional = false) {
  if (optional && value === undefined) return;
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw Error('Google returned an invalid connection report. Check connections again before retrying a change.');
}
function keys(value, allowed) {
  if (!plain(value) || Object.keys(value).some(key => !allowed.includes(key))) throw Error('Google returned an unsupported connection report. Check connections again before retrying a change.');
}
function stamp(value, now) {
  text(value, 40);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(Date.parse(value)).toISOString() !== value) throw Error('Google returned an invalid connection time. Check again.');
  // A Google time ahead of this computer usually means the computer's clock is behind.
  // Allow a few minutes of drift, then say plainly how to fix it.
  const ahead = Date.parse(value) - now;
  if (ahead > 300000) throw Error(`Your computer’s clock looks about ${Math.round(ahead / 60000)} minutes behind Google’s. Turn on “Set time automatically” in your computer’s date and time settings, then check again.`);
}
export function annualFileId(value, kind = 'spreadsheets') {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || url.search || url.port || url.username || url.password) return '';
    const match = url.pathname.match(new RegExp(`^/${kind}/d/([A-Za-z0-9_-]{20,200})/edit/?$`));
    return match?.[1] || '';
  } catch { return ''; }
}
export function validateAnnualWorkspaceFiles(fileIds, context) {
  const controlCenter = context.mode === 'rehearsal' || context.links?.controlCenterUrl
    ? annualFileId(context.links?.controlCenterUrl) : context.controlCenterId;
  if (controlCenter !== context.controlCenterId) throw new AnnualWorkspaceMismatch('The saved Control Center link points to a different workspace or is missing.');
  if (fileIds === undefined) return;
  keys(fileIds, ['pointsMaster','attendanceForm','pointsExport','budgetTracker','budgetExport','controlCenter']);
  const expected = Object.fromEntries(['pointsMaster','pointsExport','budgetTracker','budgetExport'].map(key => [key, annualFileId(context.links?.[key])]));
  expected.attendanceForm = annualFileId(context.links?.attendanceFormEditor, 'forms');
  expected.controlCenter = controlCenter;
  if (Object.keys(expected).some(key => typeof fileIds[key] !== 'string' || !ID.test(fileIds[key]))) throw Error('Google did not confirm all annual file identities. Check connections again.');
  if (new Set(Object.values(expected)).size !== 6 || Object.entries(expected).some(([key, id]) => fileIds[key] !== id)) throw new AnnualWorkspaceMismatch('The workbook or Form destinations in Google do not match this checklist’s saved files.');
}
export function validateAnnualReadiness(value, context) {
  keys(value, ['version','year','runKey','readScope','checkedAt','checks','eventUpdates','nightlyTidyUp','ready','readyScope','limits','fileIds']);
  if (JSON.stringify(value).length > 100000 || value.version !== 1) throw Error('Google returned an unsupported connection report. Check again.');
  if (value.year !== context.year || value.runKey !== context.runKey || !validAnnualRunKey(value.runKey, context.year, context.controlCenterId, context.rootFolderId) || !['production','rehearsal'].includes(context.mode) || context.mode !== context.workspaceMode) throw new AnnualWorkspaceMismatch('Google’s connection report belongs to a different year or workspace.');
  const scopes = context.action === 'stop' ? ['retirement'] : context.action === 'connect' ? ['staging'] : ['staging','current'];
  if (!scopes.includes(value.readScope)) throw Error('The connection report has the wrong action scope. Check again before continuing.');
  const now = context.now ?? Date.now();
  stamp(value.checkedAt, now);
  if (now - Date.parse(value.checkedAt) > 600000) throw Error('The connection report is old. Check connections again. If this happens right after checking, your computer’s clock may be ahead: turn on “Set time automatically” in its date and time settings.');
  if (value.fileIds === undefined) throw Error('Google did not confirm the annual file identities. Check connections again.');
  validateAnnualWorkspaceFiles(value.fileIds, context);
  if (typeof value.ready !== 'boolean' || !Array.isArray(value.checks) || !value.checks.length || value.checks.length > 40 || !Array.isArray(value.limits) || value.limits.length > 20) throw Error('Google returned an incomplete connection report. Check again.');
  text(value.readyScope, 2000);
  const seen = new Set();
  for (const check of value.checks) {
    keys(check, ['id','label','status','detail','url','required']);
    text(check.id, 100); text(check.label, 300); text(check.detail, 3000);
    if (!/^[A-Za-z0-9_-]+$/.test(check.id) || seen.has(check.id) || !['passed','action_needed','failed'].includes(check.status) || (check.required !== undefined && typeof check.required !== 'boolean')) throw Error('Google returned invalid connection checks. Check again.');
    seen.add(check.id);
    if (check.url !== undefined) {
      text(check.url, 2000);
      if (!annualFileId(check.url) || !Object.values(value.fileIds).includes(annualFileId(check.url))) throw Error('Google returned an unexpected file link. Check connections again before retrying a change.');
    }
  }
  const annualIdentity = value.checks.find(check => check.id === 'annual_identity');
  if (!annualIdentity) throw Error('Google did not confirm the selected year in this workspace. Check connections again.');
  if (annualIdentity.status !== 'passed') throw new AnnualWorkspaceMismatch('Google did not confirm the selected year and matching file destinations in this workspace.');
  if (value.ready && value.checks.some(check => check.required !== false && check.status !== 'passed')) throw Error('Google returned conflicting connection results. Check again.');
  keys(value.eventUpdates, ['status','triggerUid','installedAt','lastObservedAt','scope','detail','stopPending']);
  const updates = value.eventUpdates;
  if (!['not_connected','installed','observed','error'].includes(updates.status)) throw Error('Google returned an invalid event update status.');
  if (updates.stopPending !== undefined && typeof updates.stopPending !== 'boolean') throw Error('Google returned an invalid pending-stop state.');
  if (updates.stopPending === true && (value.readScope !== 'retirement' || updates.status !== 'not_connected' || !updates.triggerUid)) throw Error('Pending stop does not match a recorded retired-year connection.');
  text(updates.scope, 2000); text(updates.detail, 3000, true);
  if (updates.triggerUid !== undefined) { text(updates.triggerUid, 200); if (!/^[A-Za-z0-9_-]{1,200}$/.test(updates.triggerUid)) throw Error('Google returned an invalid recorded trigger identity.'); }
  for (const key of ['installedAt','lastObservedAt']) if (updates[key]) stamp(updates[key], now); else if (updates[key] !== undefined && updates[key] !== '') throw Error('Google returned an invalid event update time.');
  if (['installed','observed'].includes(updates.status) && (!updates.triggerUid || !updates.installedAt || (updates.status === 'observed' && !updates.lastObservedAt))) throw Error('Google returned an incomplete event update record.');
  // Older Google deployments can still return ordinary connection checks.
  if (value.nightlyTidyUp !== undefined) {
    const nightly = value.nightlyTidyUp;
    keys(nightly, ['status','lastRunAt','closedEvents']);
    const ran = ['ran','failed'].includes(nightly.status);
    if (!ran && (!['not_set_up','scheduled','stop_pending','error'].includes(nightly.status) || nightly.lastRunAt !== undefined || nightly.closedEvents !== undefined)) throw Error('Google returned an invalid auto-close past events status.');
    if (ran) {
      stamp(nightly.lastRunAt, now);
      if (Date.parse(nightly.lastRunAt) > Date.parse(value.checkedAt) || !Number.isInteger(nightly.closedEvents) || nightly.closedEvents < 0 || nightly.closedEvents > 999) throw Error('Google returned an invalid auto-close past events result.');
    }
  }
  if (value.readScope === 'current' && (value.ready || context.mode !== 'production')) throw Error('Google returned conflicting current-year connection results.');
  value.limits.forEach(limit => text(limit, 3000));
  // Copy only bounded JSON primitives so caller state cannot be mutated afterwards.
  return JSON.parse(JSON.stringify(value));
}

// Trigger installation/removal must run from the Google-hosted UI, never scripts.run.
export function annualEventControlsUrl(base, context) {
  let url; try { url = new URL(base); } catch { throw Error('The Google-hosted event controls are not configured.'); }
  if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || url.username || url.password || url.port || !/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(url.pathname) || !['production','rehearsal'].includes(context.mode) || !validAnnualRunKey(context.runKey, context.year, context.controlCenterId, context.rootFolderId) || typeof context.configRevision !== 'string' || !context.configRevision || context.configRevision.length > 2000) throw Error('The Google-hosted event controls do not match the selected setup.');
  url.search = ''; url.hash = '';
  for (const [key, value] of Object.entries({year: context.year, mode: context.mode, expectedRunKey: context.runKey, expectedConfigRevision: context.configRevision})) url.searchParams.set(key, value);
  return url.href;
}
