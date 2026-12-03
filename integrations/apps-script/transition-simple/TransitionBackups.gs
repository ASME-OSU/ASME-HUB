/* Chapter-only checklist progress. Only the private Drive workspace is used. */
var ASME_TRANSITION_BACKUP_MAX_BYTES = 1000000;
var ASME_TRANSITION_ATTEMPT_ID = /^[A-Za-z0-9_-]{1,100}$/;
var ASME_TRANSITION_BACKUP_REVISION = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
var ASME_TRANSITION_BACKUP_MIME = 'application/json';

function asmeChecklistBackupContext_(year, mode, work) {
  asmeProvisionerActor_();
  if (typeof year !== 'string') throw new Error('Choose a valid checklist year.');
  asmeRejectSelfTestYear_(year);
  asmeAnnualYear_(year, 'Fall ' + year.slice(0, 4));
  if (['production', 'rehearsal'].indexOf(mode) < 0) throw new Error('Choose Real handoff or Practice.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Google is saving another checklist. Wait a moment and try again.');
  try {
    var properties = PropertiesService.getScriptProperties();
    var config = typeof asmeAnnualWorkspaceConfig_ === 'function'
      ? asmeAnnualWorkspaceConfig_(properties, mode)
      : JSON.parse(properties.getProperty('ANNUAL_PROVISIONER_CONFIG') || '{}');
    if (!config.rootFolderId || config.workspaceMode !== mode) throw new Error('Ask the President to open Google Annual Setup and save the private ' + (mode === 'rehearsal' ? 'Practice' : 'Real handoff') + ' workspace before backing up this checklist.');
    asmeCheckWorkspacePurpose_(properties, config);
    var root = DriveApp.getFolderById(config.rootFolderId);
    asmeAnnualPrivateResource_(root);
    return work(root);
  } finally {
    lock.releaseLock();
  }
}

function asmeChecklistBackupItem_(items, name) {
  if (!items.hasNext()) return null;
  var item = items.next();
  if (items.hasNext()) throw new Error('Google has more than one ' + name + '. Ask the President to check the backup folder before trying again.');
  asmeAnnualPrivateResource_(item);
  return item;
}

function asmeChecklistBackupFolder_(root, year, mode, create) {
  var folder = root;
  for (var part of ['Hub checklist backups', year, mode]) {
    var child = asmeChecklistBackupItem_(folder.getFoldersByName(part), 'backup folder with the same name');
    if (!child && create) child = folder.createFolder(part);
    if (!child) return null;
    asmeAnnualPrivateResource_(child);
    asmeAnnualParent_(child, folder.getId());
    folder = child;
  }
  return folder;
}

function asmeChecklistBackupId_(attemptId) {
  if (typeof attemptId !== 'string' || !ASME_TRANSITION_ATTEMPT_ID.test(attemptId)) throw new Error('Choose a valid checklist attempt.');
}

function asmeChecklistBackupDate_(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && !isNaN(Date.parse(value));
}

function asmeChecklistBackupProgress_(value, year, mode, attemptId) {
  var record = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
  if (!record(value) || value.year !== year || value.version !== 2 || typeof value.guideVersion !== 'string' || !/^officer-transition-guide-\d{1,3}$/.test(value.guideVersion) ||
      !record(value.run) || value.run.id !== attemptId || value.run.mode !== mode || typeof value.run.name !== 'string' ||
      !value.run.name.trim() || value.run.name.trim() !== value.run.name || value.run.name.length > 120 ||
      !(value.savedAt === null || asmeChecklistBackupDate_(value.savedAt))) throw new Error('The checklist backup does not match this year, purpose or attempt.');
  var stepStatuses = ['not_started', 'in_progress', 'blocked', 'failed', 'skipped', 'complete'];
  var checkStatuses = ['not_checked', 'checking', 'passed', 'failed', 'unable', 'skipped', 'needs_recheck'];
  for (var field of ['steps', 'checks', 'notes', 'reasons']) {
    if (!record(value[field])) throw new Error('The checklist backup contains unreadable answers.');
    for (var id of Object.keys(value[field])) {
      var answer = value[field][id];
      var valid = field === 'steps' ? /^T0[1-5]$/.test(id) && stepStatuses.indexOf(answer) >= 0
        : field === 'checks' ? /^V(?:0[1-9]|1\d|2[0-6])$/.test(id) && checkStatuses.indexOf(answer) >= 0
        : /^(?:T0[1-5]|V(?:0[1-9]|1\d|2[0-6]))$/.test(id) && typeof answer === 'string' && answer.length <= 2000;
      if (!valid) throw new Error('The checklist backup contains unreadable answers.');
    }
  }
  // Retain only checklist fields even if an API caller submits other data.
  return {version: value.version, guideVersion: value.guideVersion, year: year,
    run: {id: attemptId, name: value.run.name, mode: mode}, savedAt: value.savedAt,
    steps: value.steps, checks: value.checks, reasons: value.reasons, notes: value.notes};
}

function asmeChecklistBackupRead_(file, parent, year, mode, attemptId) {
  var stored;
  asmeAnnualPrivateResource_(file);
  asmeAnnualParent_(file, parent.getId());
  if (file.getMimeType() !== ASME_TRANSITION_BACKUP_MIME || file.getSize() > ASME_TRANSITION_BACKUP_MAX_BYTES + 512) throw new Error('Google has an unreadable checklist backup. Ask the President to check the backup folder.');
  try { stored = JSON.parse(file.getBlob().getDataAsString()); }
  catch (ignored) { throw new Error('Google has an unreadable checklist backup. Ask the President to check the backup folder.'); }
  if (!stored || stored.schema !== 1 || stored.attemptId !== attemptId || typeof stored.revision !== 'string' || !ASME_TRANSITION_BACKUP_REVISION.test(stored.revision)) throw new Error('Google has a checklist backup with an unexpected identity.');
  if (stored.deleted === true) return stored;
  if (!asmeChecklistBackupDate_(stored.updatedAt)) throw new Error('Google has a checklist backup with an unreadable date.');
  stored.progress = asmeChecklistBackupProgress_(stored.progress, year, mode, attemptId);
  return stored;
}

function asmeChecklistBackupSummary_(stored) {
  if (!stored || stored.deleted === true) return null;
  var progress = stored.progress;
  var stepsDone = Object.values(progress.steps).filter(function (status) { return status === 'complete'; }).length;
  if (progress.run.mode === 'rehearsal' && stepsDone === 4 && progress.steps.T05 === 'skipped') stepsDone++;
  return {attemptId: stored.attemptId, name: progress.run.name, revision: stored.revision, updatedAt: stored.updatedAt, savedAt: progress.savedAt, stepsDone: stepsDone};
}

function listTransitionBackups(year, mode) {
  return asmeChecklistBackupContext_(year, mode, function (root) {
    var folder = asmeChecklistBackupFolder_(root, year, mode, false);
    var attempts = [], seen = new Set();
    if (folder) {
      var files = folder.getFiles();
      while (files.hasNext()) {
        var file = files.next(), id = /^([A-Za-z0-9_-]{1,100})\.json$/.exec(file.getName());
        if (!id) continue;
        if (seen.has(id[1])) throw new Error('Google has more than one backup for this checklist. Ask the President to check the backup folder.');
        seen.add(id[1]);
        var summary = asmeChecklistBackupSummary_(asmeChecklistBackupRead_(file, folder, year, mode, id[1]));
        if (summary) attempts.push(summary);
      }
    }
    attempts.sort(function (a, b) { return b.updatedAt.localeCompare(a.updatedAt) || a.attemptId.localeCompare(b.attemptId); });
    return {year: year, mode: mode, attempts: attempts};
  });
}

function getTransitionBackup(year, mode, attemptId) {
  return asmeChecklistBackupContext_(year, mode, function (root) {
    asmeChecklistBackupId_(attemptId);
    var folder = asmeChecklistBackupFolder_(root, year, mode, false);
    var file = folder && asmeChecklistBackupItem_(folder.getFilesByName(attemptId + '.json'), 'backup for this checklist');
    var stored = file && asmeChecklistBackupRead_(file, folder, year, mode, attemptId);
    var attempt = asmeChecklistBackupSummary_(stored);
    return {year: year, mode: mode, attempt: attempt, progressJson: attempt ? JSON.stringify(stored.progress) : null};
  });
}

function saveTransitionBackup(year, mode, attemptId, progressJson, expectedRevision) {
  return asmeChecklistBackupContext_(year, mode, function (root) {
    asmeChecklistBackupId_(attemptId);
    if (expectedRevision !== null && (typeof expectedRevision !== 'string' || !ASME_TRANSITION_BACKUP_REVISION.test(expectedRevision))) throw new Error('Check the current Google backup before trying to save again.');
    if (typeof progressJson !== 'string' || progressJson.length > ASME_TRANSITION_BACKUP_MAX_BYTES ||
        Utilities.newBlob(progressJson).getBytes().length > ASME_TRANSITION_BACKUP_MAX_BYTES) throw new Error('Checklist backups must be at most 1 MB.');
    var value;
    try { value = JSON.parse(progressJson); } catch (ignored) { throw new Error('The checklist backup is unreadable.'); }
    var progress = asmeChecklistBackupProgress_(value, year, mode, attemptId);
    var folder = asmeChecklistBackupFolder_(root, year, mode, false);
    var file = folder && asmeChecklistBackupItem_(folder.getFilesByName(attemptId + '.json'), 'backup for this checklist');
    var stored = file && asmeChecklistBackupRead_(file, folder, year, mode, attemptId);
    if (stored?.deleted === true || (stored ? stored.revision : null) !== expectedRevision) {
      return {status: 'conflict', year: year, mode: mode, attempt: asmeChecklistBackupSummary_(stored)};
    }
    if (!stored || JSON.stringify(stored.progress) !== JSON.stringify(progress)) {
      stored = {schema: 1, attemptId: attemptId, revision: Utilities.getUuid(), updatedAt: new Date().toISOString(), progress: progress};
      var contents = JSON.stringify(stored);
      if (file) file.setContent(contents);
      else {
        folder = folder || asmeChecklistBackupFolder_(root, year, mode, true);
        asmeAnnualPrivateResource_(folder.createFile(attemptId + '.json', contents, ASME_TRANSITION_BACKUP_MIME));
      }
    }
    return {status: 'saved', year: year, mode: mode, attempt: asmeChecklistBackupSummary_(stored)};
  });
}

function deleteTransitionBackup(year, mode, attemptId, confirm) {
  return asmeChecklistBackupContext_(year, mode, function (root) {
    asmeChecklistBackupId_(attemptId);
    if (!confirm || confirm.attemptId !== attemptId || typeof confirm.name !== 'string' || !confirm.name || typeof confirm.revision !== 'string' || !ASME_TRANSITION_BACKUP_REVISION.test(confirm.revision)) {
      throw new Error('Confirm the named backup you want to delete.');
    }
    var folder = asmeChecklistBackupFolder_(root, year, mode, false);
    var file = folder && asmeChecklistBackupItem_(folder.getFilesByName(attemptId + '.json'), 'backup for this checklist');
    var stored = file && asmeChecklistBackupRead_(file, folder, year, mode, attemptId);
    if (!stored || stored.revision !== confirm.revision || (!stored.deleted && stored.progress.run.name !== confirm.name)) {
      return {status: 'conflict', year: year, mode: mode, attemptId: attemptId};
    }
    // An empty marker prevents a laptop with a stale copy from recreating a
    // deleted backup and lets Google acknowledge an already-completed retry.
    if (!stored.deleted) file.setContent(JSON.stringify({schema: 1, attemptId: attemptId, revision: stored.revision, deleted: true}));
    return {status: 'deleted', year: year, mode: mode, attemptId: attemptId};
  });
}
