/* Chapter-only, disposable test. A saved job owns one reserved annual run.
 * Only the launcher and status are callable from the Annual Setup page. */
var ASME_PRACTICE_TEST_JOB = 'ASME_PRACTICE_SELF_TEST_JOB';
var ASME_PRACTICE_TEST_RESULT = 'ASME_PRACTICE_SELF_TEST_LAST_RESULT';
var ASME_PRACTICE_TEST_HANDLER = 'asmeContinuePracticeSelfTest_';
var ASME_PRACTICE_TEST_BUSY = 'Annual setup is busy, try again in a minute';
var ASME_PRACTICE_TEST_CHECKS = {
  preclean: 'Earlier test files cleared',
  setup: 'Private test year created',
  submit: 'Five fictional check-ins submitted',
  arrival: 'Five check-ins arrived in the response sheet',
  responseTab: 'Check-ins went only to the linked response tab',
  memberA: 'Member A has 13 points',
  memberB: 'Member B has 8 points',
  duplicate: 'Duplicate check-in is in the review queue',
  missing: 'Missing profile is in the review queue',
  sanity: 'All eight pre-flight checks pass',
  readiness: 'Annual connections are ready',
  choices: 'Form choices match the open, scored events',
  autoClose: 'Auto-close closes only the past event',
  budget: 'Sample budget totals match (80 approved, 70 projected, 10 pending)',
  cleanup: 'Test files and settings cleared'
};
// Bumped when the set or meaning of checks changes, so the Hub can tell results apart.
var ASME_PRACTICE_TEST_VERSION = 3;
var ASME_PRACTICE_TEST_MEMBERS = ['mockselftesta.999', 'mockselftestb.999'];

function asmePracticeTestRead_(properties, key) {
  return JSON.parse(properties.getProperty(key) || 'null');
}
function asmePracticeTestSave_(properties, job) {
  properties.setProperty(ASME_PRACTICE_TEST_JOB, JSON.stringify(job));
}
function asmePracticeTestRecord_(job, id, pass, detail) {
  job.checks[id] = {pass: Boolean(pass), detail: detail};
}
// Plain-language steps shown while a run is in progress, in run order.
var ASME_PRACTICE_TEST_STEPS = {
  provision: 'Creating the private test year',
  submit: 'Submitting five fictional check-ins',
  verify: 'Waiting for the check-ins and checking points',
  readiness: 'Checking annual connections',
  autoClose: 'Testing auto-close',
  budget: 'Checking the sample budget',
  cleanup: 'Cleaning up the test files'
};
var ASME_PRACTICE_TEST_CLEANUP_WINDOW = 3 * 60 * 1000;
var ASME_PRACTICE_TEST_WATCHDOG = 7 * 60 * 1000;
function asmePracticeTestStatus_(properties) {
  var job = asmePracticeTestRead_(properties, ASME_PRACTICE_TEST_JOB), now = Date.now();
  var running = !!job && !job.needsCleanup && now < job.expires;
  // Cleanup that started moments ago is still in progress, not stuck.
  var finishing = !!job && !!job.needsCleanup && !!job.cleanupStarted && now - job.cleanupStarted < ASME_PRACTICE_TEST_CLEANUP_WINDOW;
  var status = {
    running: running,
    finishing: finishing,
    cleanupPending: !!job && !finishing && (job.needsCleanup || now >= job.expires),
    last: asmePracticeTestRead_(properties, ASME_PRACTICE_TEST_RESULT)
  };
  if (running || finishing) {
    var phase = finishing ? 'cleanup' : job.phase, steps = Object.keys(ASME_PRACTICE_TEST_STEPS);
    status.progress = {
      runId: job.runId || '',
      step: ASME_PRACTICE_TEST_STEPS[phase] || 'Working',
      stepNumber: steps.indexOf(phase) + 1,
      stepCount: steps.length,
      elapsedSeconds: Math.max(0, Math.round((now - job.started) / 1000)),
      retry: !finishing && job.retry && job.retry.phase === job.phase ?
        'Google had a temporary error, so this step will try again in a minute (retry ' + job.retry.count + ' of ' + ASME_PRACTICE_TEST_RETRIES + ').' : '',
      checkCount: Object.keys(ASME_PRACTICE_TEST_CHECKS).length,
      done: Object.keys(ASME_PRACTICE_TEST_CHECKS).filter(function(id) { return job.checks[id]; }).map(function(id) {
        return {id: id, label: ASME_PRACTICE_TEST_CHECKS[id], pass: job.checks[id].pass, detail: job.checks[id].detail};
      })
    };
  }
  return status;
}
function getPracticeSelfTestStatus(mode) {
  asmeProvisionerActor_();
  if (mode !== 'rehearsal') throw new Error('Choose Practice to view the self-test.');
  return asmePracticeTestStatus_(PropertiesService.getScriptProperties());
}
// Files a Practice cleanup must never touch: the chapter's live files, the
// templates, the Real handoff workspace and every other saved annual run.
function asmePracticeProtectedIds_(properties, ownKeys) {
  var real = asmeAnnualWorkspaceConfig_(properties, 'production');
  // Keep the Hub's shared Control Center and 2026–27 Drive resources from
  // assets/js/config.js protected even without a saved Real handoff workspace.
  var protectedIds = [real.rootFolderId, real.controlCenterId,
    '156HoZkWmqjUghT3dXHRhepi7QahsqDvDgcQVs705oRM',
    '125_HEyqM4T0lrSSuBfSzPT_o0B8kScHK',
    '14TiHKfV1T4M4QnrBmoALBwYhlrsY6ydcqmueF-U3pqo',
    '1cDoumWy2ZN5BJ5I4UfvdkuWM6NXCivlMggDswdgJsrM',
    '1cPIevIbm1AUu-oFy9-Y6zRSq9doHiPes3drFazNhs4E',
    '1ke0wGEBOt_G2mMPA-qK66iXml-b7Vi9lzFxEM1PvhbE',
    '1otAJV_pDkj6xWCVBHbhXPq99sT9L33ZFOdQU59uKXLg'
  ];
  Object.keys(ASME_ANNUAL_TEMPLATES).forEach(function(key) { protectedIds.push(ASME_ANNUAL_TEMPLATES[key]); });
  var saved = properties.getProperties();
  Object.keys(saved).filter(function(key) { return key.indexOf('ASME_SIMPLE_ANNUAL_') === 0 && ownKeys.indexOf(key) < 0; }).forEach(function(key) {
    var run = JSON.parse(saved[key]);
    if (run.plan && run.workspaceMode !== 'rehearsal') protectedIds.push(run.plan.rootFolderId, run.plan.controlCenterId);
    Object.keys(run.ids || {}).forEach(function(name) { protectedIds.push(run.ids[name]); });
  });
  return protectedIds;
}
function asmePracticeTestWorkspace_(properties, job) {
  var cfg = asmeAnnualWorkspaceConfig_(properties, 'rehearsal');
  if (cfg.workspaceMode !== 'rehearsal' || !cfg.rootFolderId || !cfg.controlCenterId ||
      !Number.isInteger(cfg.engagementGoal) || cfg.engagementGoal <= 0) {
    throw new Error('Save the separate Practice workspace before running the self-test.');
  }
  var saved = properties.getProperties();
  Object.keys(saved).filter(function(key) { return key.indexOf('ASME_SIMPLE_ANNUAL_') === 0; }).forEach(function(key) {
    if (job && key === job.runKey) return;
    if (JSON.parse(saved[key]).year === ASME_PRACTICE_SELF_TEST_YEAR || key === 'ASME_SIMPLE_ANNUAL_' + ASME_PRACTICE_SELF_TEST_YEAR) {
      throw new Error('The reserved self-test year already has an unverified saved run.');
    }
  });
  var protectedIds = asmePracticeProtectedIds_(properties, job ? [job.runKey] : []);
  if (cfg.rootFolderId === cfg.controlCenterId || [cfg.rootFolderId, cfg.controlCenterId].some(function(id) {
    return protectedIds.indexOf(id) >= 0;
  })) throw new Error('Practice and Real handoff must have separate folders and settings sheets.');
  if (job && (job.rootId !== cfg.rootFolderId || job.centerId !== cfg.controlCenterId ||
      job.runKey !== asmeAnnualRunKey_(ASME_PRACTICE_SELF_TEST_YEAR, cfg.rootFolderId, cfg.controlCenterId))) {
    throw new Error('The Practice workspace changed. Re-select the original Practice workspace to finish cleanup.');
  }
  var root = DriveApp.getFolderById(cfg.rootFolderId);
  asmeAnnualPrivateResource_(root);
  var parents = root.getParents();
  // A child of a protected folder is not an independent Practice workspace.
  while (parents.hasNext()) {
    var parent = parents.next();
    if (protectedIds.indexOf(parent.getId()) >= 0) throw new Error('Use a Practice folder outside the Real handoff folder.');
    parents = parent.getParents();
  }
  asmeAnnualPrivateResource_(DriveApp.getFileById(cfg.controlCenterId));
  var settings = SpreadsheetApp.openById(cfg.controlCenterId).getSheetByName('Hub_Settings_Public');
  if (!settings || settings.getLastRow() > 1000 ||
      JSON.stringify(settings.getRange(1, 1, 1, 20).getValues()[0]) !== JSON.stringify(ASME_ANNUAL_HEADERS) ||
      settings.getRange(1, 1, 1, 20).getFormulas()[0].some(Boolean)) {
    throw new Error('The Practice settings sheet must keep its reviewed columns.');
  }
  return {cfg: cfg, root: root, settings: settings, protectedIds: protectedIds.concat(cfg.rootFolderId, cfg.controlCenterId)};
}
function asmePracticeTestRows_(settings) {
  var rows = settings.getLastRow() > 1 ? settings.getRange(2, 1, settings.getLastRow() - 1, 20).getValues() : [];
  return rows.map(function(row, i) { return {row: row, index: i + 2}; }).filter(function(entry) {
    return entry.row[0] === ASME_PRACTICE_SELF_TEST_YEAR;
  });
}
function asmePracticeTestTriggers_() {
  return ScriptApp.getProjectTriggers().filter(function(trigger) {
    return trigger.getHandlerFunction() === ASME_PRACTICE_TEST_HANDLER && trigger.getEventType() === ScriptApp.EventType.CLOCK;
  });
}
function asmePracticeTestSchedule_(properties, job, delay) {
  // Save the replacement before removing the old alarm. A quota error or
  // interrupted execution leaves the old cleanup alarm in place.
  var next = ScriptApp.newTrigger(ASME_PRACTICE_TEST_HANDLER).timeBased().after(delay).create();
  job.triggerUid = String(next.getUniqueId());
  asmePracticeTestSave_(properties, job);
  asmePracticeTestTriggers_().forEach(function(trigger) {
    if (String(trigger.getUniqueId()) !== job.triggerUid) ScriptApp.deleteTrigger(trigger);
  });
}
function runPracticeSelfTest(mode, revision) {
  asmeProvisionerActor_();
  if (mode !== 'rehearsal') throw new Error('Choose Practice to run the self-test.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1)) throw new Error(ASME_PRACTICE_TEST_BUSY);
  try {
    var properties = PropertiesService.getScriptProperties();
    var old = asmePracticeTestRead_(properties, ASME_PRACTICE_TEST_JOB);
    if (old && !old.needsCleanup && Date.now() < old.expires) throw new Error('A Practice self-test is already running.');
    var workspace = asmePracticeTestWorkspace_(properties, old);
    if (revision !== asmeAnnualConfigRevision_(workspace.cfg)) throw new Error('Reload the saved Practice workspace before running the self-test.');
    if (old && !asmePracticeTestFinish_(properties, old)) {
      throw new Error('An earlier self-test still needs cleanup. Open the saved result for details.');
    }
    if (asmePracticeTestRows_(workspace.settings).length) throw new Error('The Practice settings sheet already contains the reserved self-test year.');
    if (ScriptApp.getProjectTriggers().length > 17) throw new Error('Google has too few free trigger slots to run the self-test and guarantee cleanup.');
    var now = Date.now(), cfg = workspace.cfg;
    // runId is shown to the Hub so it can credit only the run it started; token stays private.
    var job = {token: Utilities.getUuid(), runId: Utilities.getUuid(), rootId: cfg.rootFolderId, centerId: cfg.controlCenterId,
      revision: revision, runKey: asmeAnnualRunKey_(ASME_PRACTICE_SELF_TEST_YEAR, cfg.rootFolderId, cfg.controlCenterId),
      phase: 'provision', attempts: 0, expires: now + 9 * 60 * 1000, started: now, checks: {}};
    asmePracticeTestRecord_(job, 'preclean', true, old ? 'Cleaned up the interrupted test.' : 'No earlier test needed cleanup.');
    asmePracticeTestSave_(properties, job);
    try { asmePracticeTestSchedule_(properties, job, 1000); }
    catch (error) {
      asmePracticeTestFinish_(properties, job);
      throw new Error('Google could not schedule the self-test. Try again later.');
    }
    return asmePracticeTestStatus_(properties);
  } finally { lock.releaseLock(); }
}
function asmeContinuePracticeSelfTest_(event) {
  asmeChapterActor_();
  if (!event || !event.triggerUid) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return; // A subsequent launch can recover the expired job.
  try {
    var properties = PropertiesService.getScriptProperties();
    var job = asmePracticeTestRead_(properties, ASME_PRACTICE_TEST_JOB);
    if (!job || String(event.triggerUid) !== job.triggerUid) return;
    if (job.inFlight || job.needsCleanup || Date.now() >= job.expires) {
      asmePracticeTestFinish_(properties, job);
      return;
    }
    if (job.phase === 'cleanup') {
      job.inFlight = true;
      try { asmePracticeTestSchedule_(properties, job, ASME_PRACTICE_TEST_WATCHDOG); }
      catch (error) { /* Still attempt cleanup even if Google cannot schedule the watchdog. */ }
      asmePracticeTestFinish_(properties, job);
      return;
    }
    var continueLater = false, working = false;
    try {
      // This alarm cleans up if Google terminates the current phase at its
      // six-minute limit. The lock is released before each scheduled wait.
      job.inFlight = true;
      asmePracticeTestSchedule_(properties, job, ASME_PRACTICE_TEST_WATCHDOG);
      var workspace = asmePracticeTestWorkspace_(properties, job);
      if (asmeAnnualConfigRevision_(workspace.cfg) !== job.revision) throw new Error('Practice settings changed during the test.');
      working = true;
      var phase = job.phase;
      continueLater = asmePracticeTestAdvance_(properties, job, workspace);
      if (job.phase !== phase) delete job.retry;
      if (continueLater) {
        job.inFlight = false;
        job.expires = Date.now() + 9 * 60 * 1000;
        asmePracticeTestSchedule_(properties, job, 1000);
      }
    } catch (error) {
      continueLater = asmePracticeTestRetryLater_(properties, job, error, working);
      if (!continueLater) {
        var check = {provision: 'setup', submit: 'submit', verify: 'arrival', readiness: 'readiness',
          autoClose: 'autoClose', budget: 'budget'}[job.phase];
        if (check && !job.checks[check]) asmePracticeTestRecord_(job, check, false,
          (check === 'budget' ? 'Google could not prepare or read the temporary Budget Tracker: ' : 'Google could not finish this step: ') +
            asmePracticeTestErrorText_(error) + '. Run the automatic check again.');
        job.phase = 'cleanup';
        job.inFlight = false;
        job.expires = Date.now() + 9 * 60 * 1000;
        try {
          asmePracticeTestSchedule_(properties, job, 1000);
          continueLater = true;
        } catch (scheduleError) { /* Use the existing cleanup fallback if no new execution can be scheduled. */ }
      }
    } finally {
      if (!continueLater) asmePracticeTestFinish_(properties, job);
    }
  } finally {
    // Officers can edit Events in their own workbook while this check runs.
    try { asmeApplyPendingEventEdits_(PropertiesService.getScriptProperties()); }
    finally { lock.releaseLock(); }
  }
}
// Google sometimes fails a request with a temporary error. Retry the same
// step after a minute, up to ASME_PRACTICE_TEST_RETRIES times, when that is
// safe: before the step's work began, or in steps that only read or that
// check their own earlier progress. Submitting check-ins is never repeated.
var ASME_PRACTICE_TEST_RETRIES = 2;
var ASME_PRACTICE_TEST_RETRY_DELAY = 60 * 1000;
var ASME_PRACTICE_TEST_REPEATABLE = {verify: true, readiness: true, autoClose: true, budget: true};
// Google's own error text, bounded and with long file IDs masked. It shows in
// the self-test result only, never in checklist notes.
function asmePracticeTestErrorText_(error) {
  return String(error && error.message || error).replace(/^Exception:\s*/, '').replace(/[A-Za-z0-9_-]{25,}/g, '[file]').slice(0, 160);
}
function asmePracticeTestTransient_(error) {
  return /server error occurred|try again|service unavailable|temporarily unavailable|backend error|internal error|timed out|rate limit|too many/i
    .test(String(error && error.message || error));
}
function asmePracticeTestRetryLater_(properties, job, error, working) {
  if (!asmePracticeTestTransient_(error) || working && !ASME_PRACTICE_TEST_REPEATABLE[job.phase]) return false;
  var retry = job.retry && job.retry.phase === job.phase ? job.retry : {phase: job.phase, count: 0};
  if (retry.count >= ASME_PRACTICE_TEST_RETRIES) return false;
  retry.count++;
  job.retry = retry;
  job.inFlight = false;
  job.expires = Date.now() + 9 * 60 * 1000 + ASME_PRACTICE_TEST_RETRY_DELAY;
  try { asmePracticeTestSchedule_(properties, job, ASME_PRACTICE_TEST_RETRY_DELAY); }
  catch (scheduleError) { return false; }
  return true;
}
function asmePracticeTestAdvance_(properties, job, workspace) {
  if (job.phase === 'provision') {
    asmePracticeTestArtifacts_(workspace, job, asmePracticeTestState_(properties, job));
    try {
      asmeProvisionAnnualYear_(ASME_PRACTICE_SELF_TEST_YEAR, 'Fall 2098', null, 'rehearsal', {
        runKey: job.runKey, token: job.token, protectedIds: workspace.protectedIds
      });
    } catch (error) {
      if (error.message === 'Google response tab not uniquely observed yet; retry this same run. No name was guessed.' && ++job.attempts < 4) return true;
      throw error;
    }
    asmePracticeTestRecord_(job, 'setup', true, 'Used Annual Setup to create the reserved, inactive Practice year.');
    job.phase = 'submit'; job.attempts = 0;
    return true;
  }
  var state = asmePracticeTestState_(properties, job);
  if (!state || state.phase !== 'draft_ready') throw new Error('The test files are incomplete.');
  var proof = asmePracticeTestArtifacts_(workspace, job, state);
  if (job.phase === 'budget') {
    if (!proof.budgetTracker || proof.budgetTracker.getId() !== state.ids.budgetTracker) throw new Error('The test Tracker has moved.');
    return asmePracticeTestBudget_(job, SpreadsheetApp.openById(state.ids.budgetTracker));
  }
  if (!proof.pointsMaster || !proof.attendanceForm) throw new Error('The test workbook or Form has moved.');
  var ctx = asmeAnnualReadinessContext_({
    year: ASME_PRACTICE_SELF_TEST_YEAR, mode: 'rehearsal', expectedRunKey: job.runKey, expectedConfigRevision: job.revision
  }, false, false, {runKey: job.runKey, token: job.token, protectedIds: workspace.protectedIds});
  if (job.phase === 'submit') {
    // Fingerprint every other response tab first, so verify can prove the
    // check-ins landed only in the linked tab (checklist question V03).
    job.responseBaseline = asmePracticeTestResponseTabs_(ctx.master, ctx.state.responseTab);
    asmePracticeTestSubmit_(ctx);
    asmePracticeTestRecord_(job, 'submit', true, 'Submitted five fictional records and closed check-in.');
    job.phase = 'verify';
    return true;
  }
  // Scoring, readiness and auto-close each get a fresh execution budget.
  if (job.phase === 'verify') {
    var observed = asmePracticeTestObserve_(ctx);
    if ((!observed.delivery || !observed.ordered || !observed.a || !observed.b || !observed.duplicate || !observed.missing) && ++job.attempts < 3) return true;
    asmePracticeTestVerify_(job, ctx, observed);
    asmePracticeTestResponseTabCheck_(job, ctx, observed);
    job.phase = 'readiness'; job.attempts = 0;
    return true;
  }
  if (job.phase === 'readiness') return asmePracticeTestReadiness_(job, ctx);
  if (job.phase === 'autoClose') {
    asmePracticeTestAutoClose_(job, ctx);
    job.phase = 'budget'; job.attempts = 0;
    return true;
  }
  throw new Error('Unknown self-test step.');
}
function asmePracticeTestState_(properties, job) {
  if (!/^[a-f0-9-]{36}$/i.test(job.token)) throw new Error('The saved self-test identity needs review.');
  var state = asmePracticeTestRead_(properties, job.runKey);
  if (state && (state.selfTest !== job.token || state.year !== ASME_PRACTICE_SELF_TEST_YEAR ||
      state.workspaceMode !== 'rehearsal' || state.runKey !== job.runKey || !state.plan || !state.ids ||
      state.plan.rootFolderId !== job.rootId || state.plan.controlCenterId !== job.centerId)) {
    throw new Error('Only the files marked for this exact Practice self-test can be cleaned up.');
  }
  return state;
}
// Prove each artifact by walking the saved tree from its verified Practice
// parent. Never open a file ID from an untrusted receipt to check its parent.
function asmePracticeTestArtifacts_(workspace, job, state) {
  var plan = asmeAnnualArtifactPlan_(ASME_PRACTICE_SELF_TEST_YEAR, job.token), found = {};
  var rootList = workspace.root.getFoldersByName(plan[0][1]);
  var roots = [];
  while (rootList.hasNext()) {
    var root = rootList.next();
    if (!root.isTrashed()) roots.push(root);
  }
  if (roots.length > 1) throw new Error('More than one folder has the self-test marker.');
  if (!roots.length && job.trashId) {
    if (workspace.protectedIds.indexOf(job.trashId) >= 0 ||
        (state && state.ids.annualFolder && state.ids.annualFolder !== job.trashId)) throw new Error('The saved Trash identity is protected.');
    var trashed = DriveApp.getFolderById(job.trashId);
    if (!trashed.isTrashed() || trashed.getName() !== plan[0][1]) throw new Error('Could not verify the saved test folder in Trash.');
    return found;
  }
  function visit(file, spec, parentId) {
    var key = spec[0], fileId = file.getId();
    var recorded = state && state.ids[key];
    var pending = state && state.pending;
    if (file.getName() !== spec[1] || workspace.protectedIds.indexOf(fileId) >= 0 ||
        (recorded ? recorded !== fileId : !pending || pending.key !== key || pending.name !== spec[1] || pending.parent !== parentId ||
        pending.source !== (spec[3] ? 'folder' : ASME_ANNUAL_TEMPLATES[key]))) {
      throw new Error('An item in the test folder does not match the saved self-test.');
    }
    asmeAnnualPrivateResource_(file);
    asmeAnnualParent_(file, parentId);
    found[key] = file;
    if (!spec[3]) return;
    function children(iterator, folders) {
      while (iterator.hasNext()) {
        var child = iterator.next();
        if (child.isTrashed()) continue;
        var childSpec = plan.find(function(item) { return item[2] === key && item[1] === child.getName() && item[3] === folders; });
        if (!childSpec || found[childSpec[0]]) throw new Error('The test folder contains an unexpected or duplicate item.');
        visit(child, childSpec, fileId);
      }
    }
    children(file.getFolders(), true);
    children(file.getFiles(), false);
  }
  if (roots.length) visit(roots[0], plan[0], workspace.root.getId());
  if (state && Object.keys(state.ids).some(function(key) { return !found[key]; })) throw new Error('A marked test item moved outside the test folder.');
  return found;
}
function asmePracticeTestCleanup_(properties, job) {
  var workspace = asmePracticeTestWorkspace_(properties, job);
  var state = asmePracticeTestState_(properties, job);
  var artifacts = asmePracticeTestArtifacts_(workspace, job, state);
  var rows = asmePracticeTestRows_(workspace.settings);
  if (rows.length > 1 || (rows.length && (!state || !state.links ||
      JSON.stringify(rows[0].row) !== JSON.stringify(asmeAnnualDraftRow_(state.year, state.plan.engagementGoal,
        state.links, state.plan.calendarIcalUrl, state.draftTimestamp)) ||
      workspace.settings.getRange(rows[0].index, 1, 1, 20).getFormulas()[0].some(Boolean)))) {
    throw new Error('The reserved settings entry does not belong to this test.');
  }
  var lastColumn = workspace.settings.getLastColumn();
  if (rows.length && lastColumn > 20) {
    var extra = workspace.settings.getRange(rows[0].index, 21, 1, lastColumn - 20);
    if (extra.getValues()[0].some(function(value) { return value !== ''; }) || extra.getFormulas()[0].some(Boolean)) {
      throw new Error('The reserved settings row contains data outside the test columns.');
    }
  }
  var masterId = artifacts.pointsMaster && artifacts.pointsMaster.getId() || (job.trashId && job.trashMasterId);
  if (masterId && workspace.protectedIds.indexOf(masterId) >= 0) throw new Error('The saved trigger target is protected.');
  if (artifacts.attendanceForm) {
    var form = FormApp.openById(artifacts.attendanceForm.getId());
    if (form.isAcceptingResponses()) form.setAcceptingResponses(false);
  }
  function matchingTriggers() {
    return masterId ? ScriptApp.getProjectTriggers().filter(function(trigger) { return trigger.getTriggerSourceId() === masterId; }) : [];
  }
  matchingTriggers().forEach(function(trigger) { ScriptApp.deleteTrigger(trigger); });
  if (rows.length) workspace.settings.deleteRow(rows[0].index);
  if (artifacts.annualFolder) {
    job.trashId = artifacts.annualFolder.getId();
    job.trashMasterId = masterId || '';
    asmePracticeTestSave_(properties, job);
    artifacts.annualFolder.setTrashed(true);
    if (!artifacts.annualFolder.isTrashed()) throw new Error('Google has not confirmed the test folder is in Trash.');
  }
  SpreadsheetApp.flush();
  if (matchingTriggers().length || asmePracticeTestRows_(workspace.settings).length ||
      Object.keys(asmePracticeTestArtifacts_(workspace, job, state)).length) throw new Error('Some test artifacts remain.');
  [asmeAnnualUpdatesKey_(job.runKey), asmeNightlyResultKey_(job.runKey), job.runKey].forEach(function(key) {
    properties.deleteProperty(key);
    if (properties.getProperty(key) !== null) throw new Error('A saved test record remains.');
  });
}
function asmePracticeTestFinish_(properties, job) {
  job.needsCleanup = true;
  job.cleanupStarted = Date.now();
  asmePracticeTestSave_(properties, job);
  var clean = false;
  try {
    asmePracticeTestCleanup_(properties, job);
    asmePracticeTestTriggers_().forEach(function(trigger) { ScriptApp.deleteTrigger(trigger); });
    if (asmePracticeTestTriggers_().length) throw new Error('A self-test continuation remains scheduled.');
    clean = true;
  } catch (error) { /* Preserve the exact saved identity for the next pre-clean. */ }
  asmePracticeTestRecord_(job, 'cleanup', clean, clean ?
    (job.trashId ? 'Verified the marked folder is in Drive Trash and removed the saved test settings and triggers.' : 'Verified there were no test files or settings to remove.') :
    'Some test items could not be verified or cleared. Run again to retry cleanup in the same Practice workspace.');
  var checks = Object.keys(ASME_PRACTICE_TEST_CHECKS).map(function(id) {
    var result = job.checks[id];
    return {id: id, label: ASME_PRACTICE_TEST_CHECKS[id], pass: !!result && result.pass, detail: result ? result.detail : 'An earlier step stopped before this check.'};
  });
  var completed = Date.now();
  properties.setProperty(ASME_PRACTICE_TEST_RESULT, JSON.stringify({
    runId: job.runId || '', testVersion: ASME_PRACTICE_TEST_VERSION,
    at: new Date(completed).toISOString(), elapsedSeconds: Math.round((completed - job.started) / 1000),
    pass: checks.every(function(check) { return check.pass; }), checks: checks,
    exportImports: 'Export imports: not checked — new copies need Allow access by hand'
  }));
  if (clean) properties.deleteProperty(ASME_PRACTICE_TEST_JOB);
  else {
    // Show "needs cleanup" straight away instead of "cleaning up".
    delete job.cleanupStarted;
    asmePracticeTestSave_(properties, job);
  }
  return clean;
}

function asmePracticeTestEvents_(master) {
  var zone = master.getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd');
  var noon = new Date(today + 'T12:00:00Z').getTime();
  function date(offset) {
    var iso = new Date(noon + offset * 86400000).toISOString().slice(0, 10);
    return Utilities.parseDate(iso, zone, 'yyyy-MM-dd');
  }
  // Scoring uses the fictional annual term labels. Auto-close uses calendar
  // dates relative to the actual run, so it exercises both sides of today.
  return [
    ['MOCK-SELF-PAST', 'MOCK Fall', date(-1), 'Fall 2098', '2098-99', 'General Body Meeting'],
    ['MOCK-SELF-FUTURE', 'MOCK Spring', date(1), 'Spring 2099', '2098-99', 'Technical Workshop']
  ];
}
function asmePracticeTestCases_() {
  var a = ASME_PRACTICE_TEST_MEMBERS[0], b = ASME_PRACTICE_TEST_MEMBERS[1];
  return [[a, true, 0], [a, false, 0], [a, false, 1], [b, false, 0], [b, true, 1]];
}
function asmePracticeTestItem_(form, title) {
  var matches = form.getItems().filter(function(item) { return item.getTitle() === title; });
  if (matches.length !== 1) throw new Error('A Practice Form question has changed.');
  return matches[0];
}
function asmePracticeTestAnswer_(item, preferred, choicePattern) {
  var type = item.getType(), types = FormApp.ItemType;
  if (type === types.TEXT) return item.asTextItem().createResponse(preferred);
  if (type === types.PARAGRAPH_TEXT) return item.asParagraphTextItem().createResponse(preferred);
  var field = type === types.LIST ? item.asListItem() : type === types.MULTIPLE_CHOICE ? item.asMultipleChoiceItem() : null;
  if (!field) throw new Error('A Practice Form question type has changed.');
  var choices = field.getChoices().map(function(choice) { return choice.getValue(); });
  var value = choices.indexOf(preferred) >= 0 ? preferred :
    choicePattern && choices.find(function(choice) { return choicePattern.test(choice); });
  if (!value) throw new Error('A Practice Form choice has changed.');
  return field.createResponse(value);
}
function asmePracticeTestSubmit_(ctx) {
  var master = ctx.master, form = ctx.form, sheet = master.getSheetByName('Events');
  var original = asmeEventRows_(sheet);
  if (original.slice(1).some(function(row) { return row[0] || row[1] || row[2]; }) || form.getResponses().length) {
    throw new Error('The self-test copies are not empty.');
  }
  var events = asmePracticeTestEvents_(master);
  // Override only the copied ID and term inputs for these two cases. Keep
  // the chapter's points formulas so this run checks actual scoring rules.
  events.forEach(function(event, i) {
    var row = i + 2;
    sheet.getRange(row, 1).setValue(event[0]);
    sheet.getRange(row, 2, 1, 5).setValues([event.slice(1)]);
  });
  sheet.getRange(2, 8, 2, 2).setValues([[true, true], [true, true]]);
  SpreadsheetApp.flush();
  asmeSyncEvents_(master, form);
  var question = ASME_RESPONSE_HEADERS.slice(2).map(function(title) { return asmePracticeTestItem_(form, title); });
  var responses = asmePracticeTestCases_().map(function(sample, i) {
    var event = events[sample[2]];
    var answers = [
      [0, sample[0]], [1, sample[1] ? 'Yes' : 'No', sample[1] ? /^yes\b/i : /^no\b/i],
      [8, event[0] + ' - ' + event[1]], [9, 'MOCK self-test ' + (i + 1)]
    ];
    if (sample[1]) answers.push([2, 'Mock'], [3, sample[0] === ASME_PRACTICE_TEST_MEMBERS[0] ? 'Testalpha' : 'Testbravo'],
      [4, 'First', /^(?:first|1(?:st)?|freshman)\b/i],
      [5, 'Mechanical Engineering', /mechanical engineering|^engineering$/i],
      [6, 'First name + last initial', /last initial/i]);
    var response = form.createResponse();
    answers.forEach(function(answer) {
      response.withItemResponse(asmePracticeTestAnswer_(question[answer[0]], answer[1], answer[2]));
    });
    return response;
  });
  var formFile = DriveApp.getFileById(ctx.state.ids.attendanceForm);
  asmeAnnualPrivateResource_(formFile);
  var advanced = form.supportsAdvancedResponderPermissions(), publish = advanced && !form.isPublished();
  function assertPrivate() {
    asmeAnnualPrivateResource_(formFile);
    if (advanced && form.getPublishedReaders().some(function(reader) {
      return reader.getEmail().toLowerCase() !== Session.getEffectiveUser().getEmail().toLowerCase();
    })) throw new Error('The test Form has unexpected responders.');
  }
  assertPrivate();
  try {
    if (publish) form.setPublished(true);
    assertPrivate();
    form.setAcceptingResponses(true);
    // Space the submissions out. Google can write near-simultaneous responses to
    // the sheet out of order, and scoring depends on row order (profile first).
    responses.forEach(function(response, i) {
      if (i) Utilities.sleep(3000);
      response.submit();
    });
  } finally {
    try { if (publish) form.setPublished(false); }
    finally { if (form.isAcceptingResponses()) form.setAcceptingResponses(false); }
  }
}
function asmePracticeTestTable_(master, name, headers) {
  var sheet = master.getSheetByName(name);
  if (!sheet || sheet.getLastRow() > 5000 || sheet.getLastColumn() > 50) return null;
  var rows = sheet.getDataRange().getValues();
  var indices = headers.map(function(header) { return rows[0].indexOf(header); });
  if (indices.some(function(index, i) { return index < 0 || rows[0].lastIndexOf(headers[i]) !== index; })) return null;
  return rows.slice(1).map(function(row) { return indices.map(function(index) { return row[index]; }); });
}
function asmePracticeTestObserve_(ctx) {
  SpreadsheetApp.flush();
  var cases = asmePracticeTestCases_();
  // Read only the fictional member/event cells and notes from the official
  // destination. Match the five unique markers, not a row count alone.
  var response = ctx.master.getSheetByName(ctx.state.responseTab);
  var deliveries = response.getLastRow() === cases.length + 1 ?
    response.getRange(2, 3, cases.length, 10).getValues() : [];
  var delivery = cases.every(function(sample, index) {
    var choice = sample[2] ? 'MOCK-SELF-FUTURE - MOCK Spring' : 'MOCK-SELF-PAST - MOCK Fall';
    return deliveries.filter(function(row) {
      return row[0] === sample[0] && row[8] === choice && row[9] === 'MOCK self-test ' + (index + 1);
    }).length === 1;
  });
  // Scoring reads rows in order, so the five records must land in the order sent.
  var ordered = delivery && cases.every(function(sample, index) {
    return deliveries[index][0] === sample[0] && deliveries[index][9] === 'MOCK self-test ' + (index + 1);
  });
  var totals = asmePracticeTestTable_(ctx.master, 'Member Totals', ['name_number', 'annual_points']);
  function member(id, points) {
    var rows = totals && totals.filter(function(row) { return row[0] === id; });
    return !!rows && rows.length === 1 && rows[0][1] === points;
  }
  var review = asmePracticeTestTable_(ctx.master, 'Review Queue', ['name_number', 'event_id', 'reason', 'queue_status']);
  function exception(id, code) {
    return !!review && review.some(function(row) {
      return row[0] === id && row[1] === 'MOCK-SELF-PAST' && row[3] === 'OPEN' &&
        String(row[2]).split(';').some(function(reason) { return reason.trim() === code; });
    });
  }
  return {delivery: delivery, ordered: ordered, a: member(ASME_PRACTICE_TEST_MEMBERS[0], 13),
    b: member(ASME_PRACTICE_TEST_MEMBERS[1], 8),
    duplicate: exception(ASME_PRACTICE_TEST_MEMBERS[0], 'DUPLICATE_SUBMISSION'),
    missing: exception(ASME_PRACTICE_TEST_MEMBERS[1], 'MEMBER_NOT_FOUND')};
}
// Raw response tabs other than the linked one, keyed by sheet ID (so a
// rename can't hide a change): Google's "Form Responses N" names or any tab
// linked to a Form, hidden ones included. _Raw_Ingest mirrors the linked tab
// by design, so it's skipped. Each tab is fingerprinted by its full contents.
function asmePracticeTestResponseTabs_(master, linked) {
  var tabs = {};
  master.getSheets().forEach(function(sheet) {
    var name = sheet.getName(), formUrl = null;
    if (name === linked || name === '_Raw_Ingest') return;
    try { formUrl = sheet.getFormUrl(); } catch (error) { formUrl = null; }
    if (!/^Form Responses(?: \d+)?$/i.test(name) && !formUrl) return;
    var text = JSON.stringify(sheet.getDataRange().getValues());
    tabs[String(sheet.getSheetId())] = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
  });
  return tabs;
}
function asmePracticeTestResponseTabCheck_(job, ctx, observed) {
  var before = job.responseBaseline, linked = ctx.state.responseTab;
  asmePracticeTestCheck_(job, 'responseTab', function() {
    if (!before || !observed.delivery || !observed.ordered) return false;
    var after = asmePracticeTestResponseTabs_(ctx.master, linked);
    var ids = Object.keys(before);
    return Object.keys(after).length === ids.length && ids.every(function(id) { return after[id] === before[id]; });
  }, 'Only the linked tab (' + linked + ') received the five records; ' + Object.keys(before || {}).length + ' other response tabs stayed exactly the same.',
    'Another response tab changed, or the five records did not arrive in order in the linked tab (' + linked + ').');
}
function asmePracticeTestChoices_(ctx, rows) {
  var target = asmeEventSyncTarget_(ctx.master, ctx.form);
  if (target.id !== ctx.form.getId()) throw new Error('The test Form identity changed.');
  return JSON.stringify(target.item.getChoices().map(function(choice) { return choice.getValue(); })) ===
    JSON.stringify(asmeEventChoices_(rows));
}
function asmePracticeTestCheck_(job, id, runCheck, good, bad) {
  var passed;
  try { passed = runCheck(); }
  catch (error) { passed = false; }
  asmePracticeTestRecord_(job, id, passed, passed ? good : bad);
}
function asmePracticeTestVerify_(job, ctx, observation) {
  function record(id, pass, good, bad) { asmePracticeTestRecord_(job, id, pass, pass ? good : bad); }
  record('arrival', observation.delivery && observation.ordered, 'Found all five exact fictional records, in order, in the linked response sheet.',
    observation.delivery ? 'All five records arrived, but Google wrote them out of order, so the points checks below can’t be trusted. Run the self-test again.' : 'The linked sheet did not show all five expected records.');
  record('memberA', observation.a, 'The annual total was 13.', 'The expected total of 13 was missing or different.');
  record('memberB', observation.b, 'The annual total was 8.', 'The expected total of 8 was missing or different.');
  record('duplicate', observation.duplicate, 'The duplicate was flagged and open.', 'The expected open duplicate was missing.');
  record('missing', observation.missing, 'The missing profile was flagged and open.', 'The expected open missing-profile entry was missing.');
  asmePracticeTestCheck_(job, 'sanity', function() {
    var results = asmeSanityReport_(ctx.master, ctx.form).filter(function(result) { return !result.manual; });
    return results.length === 8 && results.every(function(result) { return result.pass; });
  }, 'The eight structural checks passed.', 'At least one structural check failed.');
  asmePracticeTestCheck_(job, 'choices', function() {
    var rows = asmeEventRows_(ctx.master.getSheetByName('Events'));
    return asmeEventChoices_(rows).length === 2 && asmePracticeTestChoices_(ctx, rows);
  }, 'Both open, scored fictional events were listed in the Form.', 'The Form choices differed from the open, scored Events rows.');
}
function asmePracticeTestReadiness_(job, ctx) {
  var pending = job.readinessReadback;
  try {
    if (asmeInstallAnnualEventUpdates_(ctx, pending && pending.uid) === false) {
      if (++job.attempts < 2) return true;
      throw new Error('The saved event update trigger could not be verified.');
    }
    var report = asmeAnnualReadinessReport_(ctx);
    asmePracticeTestRecord_(job, 'readiness', report.ready, report.ready ?
      'The annual connections checked by the self-test passed.' : 'Annual Readiness found an unresolved connection.');
  } catch (error) {
    var retry = job.retry && job.retry.phase === 'readiness' ? job.retry.count : 0;
    if (asmePracticeTestTransient_(error) && retry < ASME_PRACTICE_TEST_RETRIES) throw error;
    if (!pending && error && error.pendingTriggerUid) {
      // Google acknowledged creation. Check the pending receipt in a fresh
      // execution without trying to create another trigger.
      job.readinessReadback = {uid: error.pendingTriggerUid};
      return true;
    }
    asmePracticeTestRecord_(job, 'readiness', false, 'Google could not complete the connection check: ' + asmePracticeTestErrorText_(error) + '. Run the automatic check again.');
  }
  delete job.readinessReadback;
  job.phase = 'autoClose';
  return true;
}
function asmePracticeTestAutoClose_(job, ctx) {
  asmePracticeTestCheck_(job, 'autoClose', function() {
    var eventsSheet = ctx.master.getSheetByName('Events');
    var before = asmeEventRows_(eventsSheet), result = {};
    if (before[1][0] !== 'MOCK-SELF-PAST' || before[2][0] !== 'MOCK-SELF-FUTURE' ||
        before[1][8] !== true || before[2][8] !== true) return false;
    var day = Utilities.formatDate(new Date(), ASME_NIGHTLY_TIDY_UP_ZONE, 'yyyy-MM-dd');
    if (!asmeNightlyWorkbook_(ctx.properties, ctx.runKey, ctx.state, day, result, [ctx.state])) return false;
    var after = asmeEventRows_(eventsSheet);
    before[1][8] = false;
    return result.closedEvents === 1 && JSON.stringify(after) === JSON.stringify(before) &&
      asmeEventChoices_(after).length === 1 && asmePracticeTestChoices_(ctx, after);
  }, 'The past event closed. The future event, scores and points stayed the same, and the Form refreshed.',
  'The past-event switch, Form choices or scoring inputs did not match the expectation.');
}

// Tracker inputs and formulas reviewed against the private workbook. Keep the
// Budget Export out of this phase: copied imports require a person to grant access.
function asmePracticeTestBudget_(job, tracker) {
  var funding = tracker.getSheetByName('Funding Setup');
  var categories = tracker.getSheetByName('Category Budgets');
  var dashboard = tracker.getSheetByName('Dashboard');
  if (!funding || !categories || !dashboard) throw new Error('The Tracker tabs changed.');
  var dashboardTotals = dashboard.getRange(5, 5, 1, 5); // E5, G5, I5
  var planTotals = funding.getRange(12, 2, 4, 1); // B12, B14, B15
  var formulas = dashboardTotals.getFormulas()[0], planFormulas = planTotals.getFormulas();
  if (![formulas[0], formulas[2], formulas[4], planFormulas[0][0], planFormulas[2][0], planFormulas[3][0]].every(Boolean)) {
    throw new Error('The Tracker result formulas changed.');
  }
  var unallocated = categories.getRange(23, 2, 1, 2);
  if (!unallocated.getFormulas()[0].every(Boolean)) throw new Error('The category balance formulas changed.');

  if (!job.budgetReadback) {
    var setup = tracker.getSheetByName('Setup & Lists');
    var transactions = tracker.getSheetByName('Transactions');
    if (!setup || !transactions) throw new Error('The Tracker input tabs changed.');
    var allocations = Array.from({length: 14}, function(_, i) { return [i === 0 ? 100 : 0, 0]; });
    var inputs = [
      [setup.getRange(6, 2, 2, 1), [[0], [0]]],
      [funding.getRange(5, 2, 2, 3), [[100, 0, 0], [0, 0, 0]]],
      [funding.getRange('B8'), [['None — MOCK rehearsal only']]],
      [categories.getRange(5, 2, 14, 2), allocations],
      [funding.getRange('B10'), [[true]]]
    ];
    if (inputs.some(function(input) { return input[0].getFormulas().some(function(row) { return row.some(Boolean); }); })) {
      throw new Error('A Tracker input cell contains a formula.');
    }
    asmePracticeTestBudgetTransactions_(transactions, tracker.getSpreadsheetTimeZone());
    inputs.slice(0, -1).forEach(function(input) {
      if (JSON.stringify(input[0].getValues()) !== JSON.stringify(input[1])) input[0].setValues(input[1]);
    });
    SpreadsheetApp.flush();
    if (unallocated.getValues()[0].some(function(value) { return value !== 0; })) {
      throw new Error('The sample category allocations did not balance.');
    }
    if (funding.getRange('B10').getValue() !== true) funding.getRange('B10').setValue(true);
    SpreadsheetApp.flush();
    job.budgetReadback = true;
    return true;
  }

  var cash = dashboardTotals.getValues()[0], plan = planTotals.getValues();
  var cashMatches = cash[0] === 80 && cash[2] === 70 && cash[4] === 10;
  var planMatches = plan[0][0] === 'Confirmed' && plan[2][0] === 100 && plan[3][0] === 80 &&
    unallocated.getValues()[0].every(function(value) { return value === 0; });
  if ((!cashMatches || !planMatches) && ++job.attempts < 3) return true;
  asmePracticeTestRecord_(job, 'budget', cashMatches && planMatches, cashMatches && planMatches ?
    'The private Tracker showed 80 approved cash, 70 projected and 10 pending. Funding Setup was Confirmed, with 100 planned and 80 remaining.' :
    'The private Tracker did not match the expected ' + (!cashMatches && !planMatches ? 'ledger and funding plan totals.' :
      !cashMatches ? 'approved, projected and pending ledger totals.' : 'confirmed funding plan and remaining amount.'));
  job.phase = 'cleanup';
  return true;
}

function asmePracticeTestBudgetTransactions_(sheet, zone) {
  var columns = {0: 'Date', 1: 'Semester', 2: 'Transaction Type', 3: 'Account / From Account', 5: 'Category',
    7: 'Description', 9: 'Amount ($)', 10: 'Status', 15: 'Signed Cash Flow ($)'};
  var headers = sheet.getRange(1, 1, 1, 16).getValues()[0];
  if (Object.keys(columns).some(function(index) { return headers[index] !== columns[index]; })) {
    throw new Error('The Tracker transaction columns changed.');
  }
  var startYear = ASME_PRACTICE_SELF_TEST_YEAR.slice(0, 4);
  var samples = [
    ['Income', 'OSU Funding', 'MOCK self-test budget income', 100, 'Approved'],
    ['Expense', 'General Meetings', 'MOCK self-test budget approved expense', 20, 'Approved'],
    ['Expense', 'General Meetings', 'MOCK self-test budget pending expense', 10, 'Pending Approval']
  ].map(function(sample, i) {
    var date = Utilities.parseDate(startYear + '-09-0' + (i + 1), zone, 'yyyy-MM-dd');
    return [date, '', sample[0], 'OSU Bank Account', '', sample[1], '', sample[2], '', sample[3], sample[4]];
  });
  // The Tracker formulas cover rows 2–501 and pre-fill B and P. Read that
  // whole input area before writing so a misplaced or duplicate MOCK row fails.
  var rows = sheet.getRange(2, 1, 500, 16).getValues();
  var formulas = sheet.getRange(2, 1, samples.length, 16).getFormulas();
  function same(value, expected) {
    return value instanceof Date && expected instanceof Date ? value.getTime() === expected.getTime() : value === expected;
  }
  if (rows.some(function(row, i) {
    var expected = samples[i], marked = expected && row[7] === expected[7];
    return row.some(function(value, col) {
      if (col === 1 || col === 15 || value === '') return false;
      return !marked || !same(value, expected[col]);
    });
  }) || formulas.some(function(row) {
    return !row[1] || !row[15] || [0, 2, 3, 5, 7, 9, 10].some(function(index) { return row[index]; });
  })) throw new Error('The Tracker transaction area has unexpected inputs or formulas.');

  // Commit the markers before the inputs. If Google loses a reply after a
  // write, the next execution can recognize those rows and fill missing inputs.
  if (samples.some(function(_, i) { return rows[i][7] === ''; })) {
    sheet.getRange(2, 8, samples.length, 1).setValues(samples.map(function(row) { return [row[7]]; }));
    SpreadsheetApp.flush();
  }
  [[0, 1], [2, 2], [5, 1], [9, 2]].forEach(function(group) {
    var start = group[0], end = start + group[1];
    if (samples.some(function(_, i) { return rows[i].slice(start, end).some(function(value) { return value === ''; }); })) {
      sheet.getRange(2, start + 1, samples.length, group[1]).setValues(samples.map(function(row) { return row.slice(start, end); }));
    }
  });
}
