/* Removes one finished Practice run: its event-update trigger, settings row,
 * private Drive folder (to Trash) and saved setup records. Runs only from the
 * Hub's Google-hosted frame. Real handoff runs are always refused. Every check
 * passes before the first change, and an interrupted removal can be repeated. */
function asmePracticeRemovalItem_(id, folder) {
  try {
    var item = folder ? DriveApp.getFolderById(id) : DriveApp.getFileById(id);
    return {item: item, active: !item.isTrashed()};
  } catch (error) {
    // Google reports this once a trashed item has been permanently deleted.
    // Anything else, such as a service error, must stop the removal.
    if (/No item with the given ID could be found/i.test(String(error && error.message || error))) return {item: null, active: false};
    throw error;
  }
}
// Items are matched by saved ID, so a renamed file is still recognized. An
// item setup did not create, or one moved elsewhere, stops the removal.
function asmePracticeRemovalFiles_(state) {
  var plan = asmeAnnualArtifactPlan_(state.year), found = {}, expected = {};
  plan.forEach(function(spec) {
    found[spec[0]] = asmePracticeRemovalItem_(state.ids[spec[0]], spec[3]);
    expected[state.ids[spec[0]]] = spec;
  });
  var annual = found.annualFolder;
  plan.forEach(function(spec) {
    var entry = found[spec[0]];
    if (!entry.active) return;
    asmeAnnualOwnedResource_(entry.item);
    asmeAnnualParent_(entry.item, spec[2] ? state.ids[spec[2]] : state.plan.rootFolderId);
  });
  if (!annual.active) return found;
  plan.filter(function(spec) { return spec[3] && found[spec[0]].active; }).forEach(function(spec) {
    [found[spec[0]].item.getFolders(), found[spec[0]].item.getFiles()].forEach(function(children, index) {
      while (children.hasNext()) {
        var child = children.next();
        if (child.isTrashed()) continue;
        var match = expected[child.getId()];
        if (!match || match[2] !== spec[0] || match[3] !== (index === 0)) {
          throw new Error('“' + child.getName() + '” in this practice folder was not created by Annual Setup. Move it somewhere else in Google Drive, then try again. Nothing was removed.');
        }
      }
    });
  });
  return found;
}
function asmePracticeRemovalRow_(state) {
  asmeAnnualOwnedResource_(DriveApp.getFileById(state.plan.controlCenterId));
  var settings = SpreadsheetApp.openById(state.plan.controlCenterId).getSheetByName('Hub_Settings_Public');
  if (!settings || settings.getLastRow() > 1000 || JSON.stringify(settings.getRange(1, 1, 1, 20).getValues()[0]) !== JSON.stringify(ASME_ANNUAL_HEADERS)) {
    throw new Error('The Practice settings sheet must keep its twenty-column headers. Nothing was removed.');
  }
  var values = settings.getLastRow() > 1 ? settings.getRange(2, 1, settings.getLastRow() - 1, 20).getValues() : [], rows = [];
  values.forEach(function(row, index) { if (row[0] === state.year) rows.push({row: row, index: index + 2}); });
  if (!rows.length) return {settings: settings, index: 0};
  var expected = asmeAnnualDraftRow_(state.year, state.plan.engagementGoal, state.links, state.plan.calendarIcalUrl, state.draftTimestamp);
  var width = Math.max(20, settings.getLastColumn()), whole = settings.getRange(rows[0].index, 1, 1, width);
  if (rows.length > 1 || [0, 3, 6, 7, 15, 16, 17].some(function(i) { return rows[0].row[i] !== expected[i]; }) ||
      whole.getFormulas()[0].some(Boolean) || whole.getValues()[0].slice(20).some(function(value) { return value !== ''; })) {
    throw new Error('The ' + state.year + ' row in the Practice settings sheet does not match this practice run. Review that row in Google Sheets. Nothing was removed.');
  }
  return {settings: settings, index: rows[0].index};
}
function asmePracticeRemovalContext_(input) {
  asmeProvisionerActor_();
  if (!input || input.mode !== 'rehearsal') throw new Error('Only a Practice run can be removed.');
  if (input.confirmRemove !== true) throw new Error('Confirm removing this practice run before continuing.');
  var year = String(input.year || ''), properties = PropertiesService.getScriptProperties();
  asmeAnnualYear_(year, 'Fall ' + year.slice(0, 4));
  asmeRejectSelfTestYear_(year);
  var cfg = asmeAnnualWorkspaceConfig_(properties, 'rehearsal');
  if (cfg.workspaceMode !== 'rehearsal' || !cfg.rootFolderId || !cfg.controlCenterId || input.expectedConfigRevision !== asmeAnnualConfigRevision_(cfg)) throw new Error('The saved Practice workspace changed. Reopen this year in the Hub, then try again. Nothing was removed.');
  var runKey = asmeAnnualRunKey_(year, cfg.rootFolderId, cfg.controlCenterId);
  if (input.expectedRunKey !== runKey) throw new Error('This request does not match the saved practice run. Reopen the selected year. Nothing was removed.');
  var state = JSON.parse(properties.getProperty(runKey) || 'null');
  if (!state) throw new Error('Google has no saved practice run for this year. It may already be removed.');
  if (state.phase !== 'draft_ready' || state.year !== year || state.runKey !== runKey || state.workspaceMode !== 'rehearsal' || state.selfTest || !state.plan || !state.ids || !state.links ||
      state.plan.rootFolderId !== cfg.rootFolderId || state.plan.controlCenterId !== cfg.controlCenterId) throw new Error('Only a completed Practice setup can be removed. Nothing was removed.');
  asmeCheckWorkspacePurpose_(properties, cfg);
  asmeAnnualTargetIds_(state);
  // An early release saved runs by year only. Setup would restore this run from
  // that copy, so it goes too, but only when it describes these same files.
  var ownKeys = [runKey], legacyKey = 'ASME_SIMPLE_ANNUAL_' + year;
  var legacy = JSON.parse(properties.getProperty(legacyKey) || 'null');
  if (legacy && JSON.stringify(legacy.plan) === JSON.stringify(state.plan) && JSON.stringify(legacy.ids) === JSON.stringify(state.ids)) ownKeys.push(legacyKey);
  var protectedIds = asmePracticeProtectedIds_(properties, ownKeys);
  if ([cfg.rootFolderId, cfg.controlCenterId].concat(Object.keys(state.ids).map(function(key) { return state.ids[key]; })).some(function(id) { return protectedIds.indexOf(id) >= 0; })) {
    throw new Error('A file in this practice run is also used by the chapter or another year. Nothing was removed.');
  }
  return {properties: properties, runKey: runKey, ownKeys: ownKeys, state: state, files: asmePracticeRemovalFiles_(state), row: asmePracticeRemovalRow_(state)};
}
function removePracticeRun(input) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Google is busy with annual setup or the automatic check. Try again when it finishes. Nothing was removed.');
  try {
    var ctx = asmePracticeRemovalContext_(input), state = ctx.state, annual = ctx.files.annualFolder;
    var masterId = state.ids.pointsMaster;
    if (ctx.files.attendanceForm.active && annual.active) {
      var form = FormApp.openById(state.ids.attendanceForm);
      if (form.isAcceptingResponses()) form.setAcceptingResponses(false);
    }
    asmeAnnualManagedTriggers_(masterId).forEach(function(trigger) {
      // Clear its note first: once the trigger is gone, a repeated removal
      // could no longer tell which note belonged to this run.
      ctx.properties.deleteProperty(ASME_ANNUAL_PENDING_PREFIX + String(trigger.getUniqueId()));
      ScriptApp.deleteTrigger(trigger);
    });
    if (asmeAnnualManagedTriggers_(masterId).length) throw new Error('Google has not confirmed that event updates stopped. Try removing this practice run again.');
    if (ctx.row.index) {
      ctx.row.settings.deleteRow(ctx.row.index);
      SpreadsheetApp.flush();
      if (asmePracticeRemovalRow_(state).index) throw new Error('Google has not confirmed that the settings row was removed. Try removing this practice run again.');
    }
    if (annual.active) {
      annual.item.setTrashed(true);
      if (!annual.item.isTrashed()) throw new Error('Google has not confirmed the folder is in Trash. Try removing this practice run again.');
    }
    // The run record goes last, so an interrupted removal can be repeated.
    [asmeAnnualUpdatesKey_(ctx.runKey), asmeNightlyResultKey_(ctx.runKey)].concat(ctx.ownKeys.slice().reverse()).forEach(function(key) {
      ctx.properties.deleteProperty(key);
      if (ctx.properties.getProperty(key) !== null) throw new Error('A saved practice record remains. Try removing this practice run again.');
    });
    return {version: 1, year: state.year, runKey: ctx.runKey, removed: true, folder: annual.active ? 'trashed' : annual.item ? 'already_trashed' : 'missing'};
  } finally { lock.releaseLock(); }
}
