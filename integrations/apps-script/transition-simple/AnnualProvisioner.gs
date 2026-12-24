/* Standalone chapter admin project. Run provision2027_2028() in editor, or
 * call provisionReviewedAnnualYear(year, mode) from the editor.
 * Chapter workspace settings are saved separately for Practice and Real handoff.
 * Does not publish files, grant access, open intake, or activate a year.
 * Include EventSync.gs, SanityCheck.gs and AnnualReadiness.gs in this standalone project as well.
 */
var ASME_ANNUAL_HEADERS=['academic_year','display_label','engagement_goal','attendance_sheet_url','leaderboard_tab','dashboard_json_url','attendance_form_url','points_master_url','calendar_page_url','calendar_ical_url','is_active','is_current','last_updated','status_note','event_metrics_tab','budget_tracker_url','budget_export_sheet_url','budget_export_sheet_tab','banking_url','fundraising_url'];
var ASME_ANNUAL_TEMPLATES={pointsMaster:'1UXprLAnzUjlzaojb7BDYTN9Om25xPFRYGQZIyHQRG2M',attendanceForm:'1ofRiLS_WtQpH_poxU4blyKn7pZVriUWL8dsvfCJLLYA',pointsExport:'1CESQs6sY_WC9u0wonYq_CFraFFymtTJkh9SSv2DTXuY',budgetTracker:'1KMIkxLjNMRFilpicXIqePvy6XvZxgmJrRO3VT7DiCW8',budgetExport:'1vDHoouuaWX3NvdrflUiulesHU9z1JZ383_Tnu3Wqz-s'};
var ASME_PRACTICE_SELF_TEST_YEAR='2098-2099';
var ASME_ANNUAL_WORKSPACE_MODES = ['production', 'rehearsal'];
var ASME_ANNUAL_WORKSPACE_PROPERTY = 'ANNUAL_PROVISIONER_CONFIG';
function asmeAnnualWorkspaceConfig_(properties, mode) {
  if (ASME_ANNUAL_WORKSPACE_MODES.indexOf(mode) < 0) throw new Error('Choose Real handoff or Practice.');
  var raw = properties.getProperty(ASME_ANNUAL_WORKSPACE_PROPERTY + '_' + mode);
  if (raw !== null) {
    var config = JSON.parse(raw);
    if (!config || config.workspaceMode !== mode) throw new Error('Ask the President to review the saved workspace for this checklist.');
    return config;
  }
  var legacy = JSON.parse(properties.getProperty(ASME_ANNUAL_WORKSPACE_PROPERTY) || '{}');
  return legacy.workspaceMode === mode ? legacy : {};
}
// Call only while holding the script lock. Keep the original setting for older
// deployments while they are being updated. A saved slot always takes priority.
function asmeMigrateAnnualWorkspace_(properties) {
  var raw = properties.getProperty(ASME_ANNUAL_WORKSPACE_PROPERTY);
  var mode = JSON.parse(raw || '{}').workspaceMode;
  if (ASME_ANNUAL_WORKSPACE_MODES.indexOf(mode) < 0) return;
  var key = ASME_ANNUAL_WORKSPACE_PROPERTY + '_' + mode;
  if (properties.getProperty(key) === null) properties.setProperty(key, raw);
}
function asmeDefaultAnnualWorkspaceMode_(properties) {
  var configured = ASME_ANNUAL_WORKSPACE_MODES.filter(function(mode) {
    return asmeAnnualWorkspaceConfig_(properties, mode).workspaceMode === mode;
  });
  if (configured.length === 1) return configured[0];
  throw new Error('Choose Real handoff or Practice on the Annual Setup page.');
}
function asmeAnnualConfigRevision_(cfg) {
  return JSON.stringify([cfg.rootFolderId || '', cfg.controlCenterId || '', cfg.workspaceMode || '', cfg.calendarIcalUrl || '', cfg.engagementGoal || '']);
}
function asmeCheckWorkspacePurpose_(properties, cfg) {
  var saved = properties.getProperties();
  Object.keys(saved).forEach(function(key) {
    if (key.indexOf('ASME_SIMPLE_ANNUAL_') !== 0) return;
    var value; try { value = JSON.parse(saved[key]); } catch (ignored) { throw new Error('Saved workspace history needs review. Reopen the original workspace and compare its saved annual links.'); }
    if (!value.plan || (value.plan.rootFolderId !== cfg.rootFolderId && value.plan.controlCenterId !== cfg.controlCenterId)) return;
    if ((value.workspaceMode && value.workspaceMode !== cfg.workspaceMode) || (!value.workspaceMode && cfg.workspaceMode === 'production')) throw new Error('Existing files in this unconfirmed workspace or Practice workspace need review. Use a separate folder and settings sheet for Real handoff.');
  });
}
function asmeAnnualYear_(year,term){
  var match=/^(20\d{2}|21\d{2})-(20\d{2}|21\d{2}|2200)$/.exec(String(year));
  if(!match||+match[2]!==+match[1]+1||+match[1]>2199||term!=='Fall '+match[1])throw new Error('Use consecutive academic years and exact fall term, e.g. 2027-2028 / Fall 2027.');
  return {start:+match[1],end:+match[2],short:match[1]+'-'+match[2].slice(-2)};
}
function asmeRejectSelfTestYear_(year){
  if(year===ASME_PRACTICE_SELF_TEST_YEAR)throw new Error('2098–2099 is reserved for the Practice self-test.');
}
function asmeAnnualArtifactPlan_(year,selfTest){
  return [
    ['annualFolder','ASME '+year+(selfTest?' (self-test) '+selfTest.slice(0,12):''),null,true],
    ['attendanceFolder','Attendance','annualFolder',true],
    ['pointsFolder','Points','annualFolder',true],
    ['financeFolder','Finance','annualFolder',true],
    ['communicationsFolder','Communications','annualFolder',true],
    ['notesFolder','Transition Notes','annualFolder',true],
    ['pointsMaster',year+' Points Master','pointsFolder',false],
    ['attendanceForm',year+' Attendance Check-In','attendanceFolder',false],
    ['pointsExport',year+' Points Export','pointsFolder',false],
    ['budgetTracker',year+' Budget Tracker','financeFolder',false],
    ['budgetExport',year+' Budget Export','financeFolder',false]
  ];
}
function asmeAnnualFormUrlMatches_(url,form,selfTest){
  if(!url)return false;
  if(!selfTest)return FormApp.openByUrl(url).getId()===form.getId();
  // A copied workbook can still contain an old Google URL. Never open that URL
  // to find out which Form it points to during an unattended self-test.
  var match=/^https:\/\/docs\.google\.com\/forms\/d\/(?:u\/\d+\/)?([\w-]+)(?:\/|[?#]|$)/.exec(url);
  return !!match&&match[1]===form.getId()||url===form.getPublishedUrl();
}
function asmeAnnualDraftRow_(year,goal,links,ical,stamp){
  if(!Number.isInteger(goal)||goal<=0)throw new Error('Approved positive engagement goal required.');
  return [year,'ASME '+year,goal,links.pointsExport,'Leaderboard_Public','',links.formRespondent,links.pointsMaster,'https://org.osu.edu/asme/calendar/',ical||'',false,false,stamp,'Inactive draft initialized via AnnualProvisioner','Event_Metrics_Public',links.budgetTracker,links.budgetExport,'Budget_Public','',''];
}
// Pure, copyable private handoff text. This formats the saved run and does not
// create a Google Doc, grant access, authorize imports or install a trigger.
function asmeReadableAnnualReceipt_(state,settingsRowNumber){
  if(!state||state.phase!=='draft_ready'||!state.plan||!state.ids||!state.links||!state.responseTab||!state.formEditUrl||!state.folderUrl||!Number.isInteger(settingsRowNumber)||settingsRowNumber<2)throw new Error('A complete draft-ready receipt and settings row are required.');
  var y=asmeAnnualYear_(state.year,state.plan.fallTerm),p=state.plan,l=state.links;
  var required=['pointsMaster','pointsExport','budgetTracker','budgetExport','formRespondent'];
  if(required.some(function(k){return !l[k];})||!state.ids.attendanceForm||!state.ids.pointsMaster||!state.ids.budgetTracker||!p.controlCenterId)throw new Error('Saved annual links or Form/Control Center identity are incomplete.');
  var lines=[
    '# Private ASME annual setup summary — '+state.year,
    '',
    'Provisioner run key: '+(state.runKey||'ASME_SIMPLE_ANNUAL_'+state.year),
    'Hub run name: [coordinator records the matching private Hub run]',
    'Chapter setup owner/contact: [coordinator records the officer responsible and private contact route]',
    'Files created: '+(state.completedAt||'[not recorded]'),
    'Provisioner copy/draft verification: '+(state.checkedAt||'[not recorded]')+' (officer Google UI comparison remains open)',
    '',
    '## Seven annual links (private)',
    '1. Annual folder: '+state.folderUrl,
    '2. Points Master: '+l.pointsMaster,
    '3. Check-in Form editor: '+state.formEditUrl,
    '4. Check-in Form respondent: '+l.formRespondent,
    '5. Budget Tracker: '+l.budgetTracker,
    '6. Points Export: '+l.pointsExport,
    '7. Budget Export: '+l.budgetExport,
    '',
    '## Compare in Google UI',
    'Form ID: '+state.ids.attendanceForm,
    'Form response destination: Points Master '+state.ids.pointsMaster,
    'Actual response tab: '+state.responseTab,
    'Points Master → Config!B2 fall term: '+p.fallTerm,
    'Points Master → Config!B3 short year: '+y.short,
    'Points Master → Config!B5 mode: TESTING',
    'Points Master → Config!B7 response tab: '+state.responseTab,
    'Points Master → Config!B16 Form ID: '+state.ids.attendanceForm,
    'Points Export → Config!B1 source ID: '+state.ids.pointsMaster,
    'Budget Export → Config!B1 source ID: '+state.ids.budgetTracker,
    'Control Center: https://docs.google.com/spreadsheets/d/'+p.controlCenterId+'/edit',
    'Control Center → Hub_Settings_Public!A'+settingsRowNumber+':T'+settingsRowNumber+' (academic_year A'+settingsRowNumber+' = '+state.year+')',
    'Control Center engagement_goal C'+settingsRowNumber+': '+p.engagementGoal,
    'Control Center calendar_ical_url J'+settingsRowNumber+': '+(p.calendarIcalUrl||'[blank; no annual feed configured]'),
    'Control Center is_active K'+settingsRowNumber+': FALSE; is_current L'+settingsRowNumber+': FALSE',
    'Calendar decision/owner: [coordinator records approved source or explicit no-feed decision; provisioner configuration alone is not approval]',
    '',
    '## Expected August–July dates — compare the copied Budget Tracker',
    'Setup & Lists!B4 year start: '+y.start+'-08-01',
    'Setup & Lists!B5 year end: '+y.end+'-07-31',
    'Setup & Lists!B11 Fall start: '+y.start+'-08-01',
    'Setup & Lists!B12 Fall end: '+y.start+'-12-31',
    'Setup & Lists!B13 Spring start: '+y.end+'-01-01',
    'Setup & Lists!B14 Spring end: '+y.end+'-05-31',
    'These dates are in the Budget Tracker; they are not columns in the 20-column settings row.',
    '',
    '## Separate human confirmations — UNVERIFIED until recorded with owner, time and evidence',
    '- Source content and reviewed scoring checks: UNVERIFIED. Run Check connections; structural checks and officer approvals are separate.',
    '- Incoming officers’ access using the chapter Google login and approved OSU sign-ins where required: UNVERIFIED.',
    '- Points Export private import authorization and resolved output: UNVERIFIED.',
    '- Budget Export private import authorization and resolved output: UNVERIFIED.',
    '- Initial Form event-sync result: provisioner invoked sync; officer observation UNVERIFIED.',
    '- Automatic event updates: use Connect automatic event updates, then make an approved Events edit and Check connections to observe delivery.',
    '- Real engagement goal/calendar approval, funding approval, bank reconciliation, public-field approval and launch approval: UNVERIFIED.',
    '- Incoming officer acceptance: UNVERIFIED.',
    '',
    'Keep this summary with your checklist. Copy setup results into Step 2 of the Hub; downloads are optional backups. Intake remains closed and this row is inactive/noncurrent.'
  ];
  return lines.join('\n');
}
// Annual-copy labels are scoped to the copies after identity checks. Source
// masters retain their make-a-copy instructions. Labels do not approve LIVE.
function asmeAnnualCopyLabels_(master,budget,targetYear){
  var readme=master.getSheetByName('README'),config=master.getSheetByName('Config'),start=budget.getSheetByName('Start Here'),dash=budget.getSheetByName('Dashboard');
  if(!readme||!config||!start||!dash)throw new Error('Annual copy is missing Points README, Budget Start Here or Dashboard. Review its template structure.');
  var route='Hub Transition → Open event update controls → Connect automatic event updates; return to Hub → Check connections';
  var instructions={
    A1:'ASME Points Master '+targetYear+' | Private annual copy',
    A2:'These annual files are already connected by chapter setup. Use '+route+'. Enter approved event names, dates and types in Events columns B, C and F; preserve calculated columns. Keep intake closed until launch approval.',
    B6:'Public sharing and launch need chapter approval. '+route+' checks connections; it does not publish files, approve public fields or open intake.',
    B7:'Close attendance separately in the Form: turn Accepting responses off. Review Events form_open checkboxes as appropriate. Connecting updates never opens intake. Use '+route+' for connection checks.',
    B20:'Use '+route+' to review annual connections. Form publication, approved export publication and opening intake remain separate officer actions after the applicable approvals.',
    B35:'To close attendance, turn Accepting responses off in the Form and review the event’s form_open checkbox. Automatic choice updates do not close or open Form intake. Use '+route+' for connection checks.',
    B46:'Event choice needs correction? Update the approved event inputs or eligibility checkboxes in Events, then use '+route+' and verify the resulting choice in the Form editor. Do not manually remove or re-add dropdown choices.',
    B47:'Event missing? Review its approved name, date and type in Events B/C/F and its scoring_active/form_open checkboxes. Use '+route+', then open the Form editor and verify its Event ID choice after a normal Events edit.',
    B48:'Duplicate Form choice? Check for duplicate or conflicting Events rows and correct the approved source inputs. Use '+route+', then verify the Form choice list. Keep attendance intake closed while resolving setup errors.',
    B49:'Mode and intake are separate controls. Review the approved operating mode; close attendance by turning Accepting responses off in the Form. Use '+route+' to check event-choice connections; connecting never opens intake.',
    B59:'Form choices did not update? Use '+route+' for the saved annual files. Read the displayed binding or Events error, correct the identified input, make a normal Events edit and verify the choice in the Form editor. Keep intake closed while resolving setup errors.',
    B60:'Automatic updates run as the chapter Google account in the chapter setup script. Use '+route+' to verify the recorded annual connection. New managed runs do not need another copied-menu Enable action.',
    B65:'Events B/C/F supply approved name/date/type inputs; preserve calculated columns. The chapter setup script reads eligible Events rows and updates this year’s bound Form choices. Open the Form editor to verify a choice after a normal Events edit. Intake is controlled separately. Use '+route+' to check this connection.',
    B91:'Automatic event choices are connected through '+route+'. Make a normal approved Events edit and verify the result in the Form editor. Do not open a copied script editor or install a second trigger for a new managed run.',
    B93:'After a Practice test, close Form intake and review the Practice event’s form_open checkbox. Use '+route+' and verify its choices in the Form editor; do not manually delete dropdown choices. Keep actual production records unchanged.',
    B106:'Restore automatic updates through '+route+'. Reopen the saved year, check the reported Form binding and reconnect if the managed connection is missing. Make a normal Events edit, check again and verify the Form choice. Keep intake controls separate.'
  };
  // These are observed instruction cells only. Refuse formulas before any label
  // write; never clear input ranges or rewrite a completed run on reopen.
  Object.keys(instructions).forEach(function(a){if(readme.getRange(a).getFormula())throw new Error('Points README '+a+' contains a formula. No annual instruction labels were changed. Review that copy’s instruction layout.');});
  [[config,'B8'],[start,'A1'],[start,'A3'],[dash,'A1'],[dash,'A3']].forEach(function(pair){if(pair[0].getRange(pair[1]).getFormula())throw new Error('An annual instruction label contains a formula. No instruction labels were changed. Review the copy’s instruction layout.');});
  Object.keys(instructions).forEach(function(a){readme.getRange(a).setValue(instructions[a]);});
  master.getSheetByName('Config').getRange('B8').setValue(targetYear+' private annual copy. TESTING; review required before LIVE.');
  var label='ASME Budget Tracker '+targetYear+' | Private annual copy';
  start.getRange('A1').setValue(label);
  start.getRange('A3').setValue('Annual copy already created. Review year settings, opening balances and funding. Only enter approved inputs; retain practice evidence until review.');
  dash.getRange('A1').setValue(label);
  dash.getRange('A3').setValue('Private annual copy. Review funding and transactions. Practice Confirmed status is fictional only until actual Treasurer review; bank reconciliation remains separate.');
}
function provisionReviewedAnnualYear(year, mode){
  var match=/^(20\d{2}|21\d{2})-(20\d{2}|21\d{2}|2200)$/.exec(String(year));
  if(!match)throw new Error('Use a consecutive academic year such as 2027-2028.');
  return provisionAnnualYear(String(year),'Fall '+match[1],null,mode);
}
function provision2027_2028(){return provisionReviewedAnnualYear('2027-2028');}
function annualProvisionerConfiguredTarget(){
  // Editor execution has no spreadsheet Ui; use the function arguments or private
  // project setting ANNUAL_PROVISIONER_TARGET for a simple editor run.
  var target=JSON.parse(PropertiesService.getScriptProperties().getProperty('ANNUAL_PROVISIONER_TARGET')||'{}');
  if(!target.year)throw new Error('Optional compatibility route: set ANNUAL_PROVISIONER_TARGET to {"year":"2027-2028","fallTerm":"Fall 2027"}, then run once.');
  return provisionAnnualYear(target.year,target.fallTerm,null,target.mode);
}
// Compatibility alias for previously named editor entry point; no prompt UI.
function annualProvisionerPrompt(){return annualProvisionerConfiguredTarget();}
function asmeAnnualRunKey_(year,rootFolderId,controlCenterId){
  return 'ASME_SIMPLE_ANNUAL_'+JSON.stringify([year,rootFolderId,controlCenterId]);
}
// A completed receipt may be retrieved without rewriting working files. Drift
// must fail read-only, including when somebody has already opened/live-enabled intake.
function asmeVerifyCompletedAnnual_(state,master,form,year){
  var config=master.getSheetByName('Config'),response=master.getSheetByName(state.responseTab),proxy=master.getSheetByName('_Raw_Ingest');
  if(!config||[['B2',state.plan.fallTerm],['B3',year.short],['B5','TESTING'],['B7',state.responseTab],['B16',state.ids.attendanceForm]].some(function(pair){return config.getRange(pair[0]).getValue()!==pair[1];}))throw new Error('Completed annual Config changed; review it without rerunning setup.');
  if(form.isAcceptingResponses()||form.getDestinationId()!==master.getId()||!response||!response.getFormUrl()||!asmeAnnualFormUrlMatches_(response.getFormUrl(),form,state.selfTest)||JSON.stringify(response.getRange(1,1,1,12).getValues()[0])!==JSON.stringify(ASME_RESPONSE_HEADERS))throw new Error('Completed annual Form binding or closed-intake state changed; no files were changed.');
  if(!proxy||proxy.getRange('A1').getFormula()!==ASME_RAW_INGEST_FORMULA)throw new Error('Completed annual raw proxy changed; no files were changed.');
  [['pointsExport','pointsMaster'],['budgetExport','budgetTracker']].forEach(function(pair){var exportConfig=SpreadsheetApp.openById(state.ids[pair[0]]).getSheetByName('Config');if(!exportConfig||exportConfig.getRange('B1').getValue()!==state.ids[pair[1]])throw new Error('Completed annual export pointer changed; no files were changed.');});
  var budget=SpreadsheetApp.openById(state.ids.budgetTracker),setup=budget.getSheetByName('Setup & Lists'),dates=[year.start+'-08-01',year.end+'-07-31',year.start+'-08-01',year.start+'-12-31',year.end+'-01-01',year.end+'-05-31'];
  if(!setup||['B4','B5','B11','B12','B13','B14'].some(function(a,i){var actual=setup.getRange(a).getValue(),expected=Utilities.parseDate(dates[i],budget.getSpreadsheetTimeZone(),'yyyy-MM-dd');return actual instanceof Date&&expected instanceof Date?actual.getTime()!==expected.getTime():actual!==expected;}))throw new Error('Completed annual budget dates changed; no files were changed.');
}
// Google may create the destination tab after setDestination returns. Poll only
// the binding; do not replay provisioning or infer a tab from its display name.
function asmeObserveResponseBinding_(master,form,selfTest){
  var attempts=selfTest?1:30;
  for(var attempt=0;attempt<attempts;attempt++){
    // Reopen the same workbook so each observation reads current sheet metadata.
    var linked=SpreadsheetApp.openById(master.getId()).getSheets().filter(function(s){var url=s.getFormUrl();return asmeAnnualFormUrlMatches_(url,form,selfTest);});
    if(linked.length===1)return linked;
    if(linked.length>1)throw new Error('More than one response tab is linked to this Form. Review the Form response destination in Google; no tab was guessed.');
    if(attempt<attempts-1)Utilities.sleep(2000);
  }
  throw new Error('Google response tab not uniquely observed yet; retry this same run. No name was guessed.');
}
function provisionAnnualYear(targetYear,fallTerm,annualAnswers,workspaceMode){
  asmeRejectSelfTestYear_(targetYear);
  return asmeProvisionAnnualYear_(targetYear,fallTerm,annualAnswers,workspaceMode);
}
// A self-test caller owns the script lock for this phase. Ordinary callers
// still acquire their own lock and use the chapter's active Google account.
function asmeProvisionAnnualYear_(targetYear,fallTerm,annualAnswers,workspaceMode,selfTest){
  var year=asmeAnnualYear_(targetYear,fallTerm),owner='asmeohiostate@gmail.com';
  if(Session.getEffectiveUser().getEmail().toLowerCase()!==owner||(!selfTest&&Session.getActiveUser().getEmail().toLowerCase()!==owner))throw new Error('Run as the chapter Google account.');
  var properties = PropertiesService.getScriptProperties();
  var mode = annualAnswers ? annualAnswers.mode : workspaceMode;
  if (!annualAnswers && mode === undefined) mode = asmeDefaultAnnualWorkspaceMode_(properties);
  var cfg = asmeAnnualWorkspaceConfig_(properties, mode), configRevision = asmeAnnualConfigRevision_(cfg);
  if (annualAnswers) {
    if (typeof annualAnswers !== 'object' || cfg.workspaceMode !== mode || cfg.rootFolderId !== annualAnswers.rootFolderId || cfg.controlCenterId !== annualAnswers.controlCenterId || configRevision !== annualAnswers.configRevision) throw new Error('Ask the President to confirm the saved workspace for this checklist, then reload the setup page before creating files.');
    var goal = Number(annualAnswers.engagementGoal);
    if (!Number.isInteger(goal) || goal <= 0) throw new Error('Enter a positive whole number for this year’s member goal.');
    cfg.engagementGoal = goal;
  }
  if(!cfg.rootFolderId||!cfg.controlCenterId||cfg.rootFolderId===cfg.controlCenterId||cfg.rootFolderId==='125_HEyqM4T0lrSSuBfSzPT_o0B8kScHK'||Object.keys(ASME_ANNUAL_TEMPLATES).some(function(k){return [cfg.rootFolderId,cfg.controlCenterId].indexOf(ASME_ANNUAL_TEMPLATES[k])>=0;})||!Number.isInteger(cfg.engagementGoal)||cfg.engagementGoal<=0)throw new Error('Save the chapter workspace folder, Control Center and approved positive goal in Annual Setup first.');
  if(cfg.calendarIcalUrl && !/^https:\/\/[^\s]+$/.test(cfg.calendarIcalUrl))throw new Error('Calendar feed must be an HTTPS URL.');
  var lock=selfTest?null:LockService.getScriptLock();if(lock&&!lock.tryLock(30000))throw new Error('Annual setup is already running.');
  var key=asmeAnnualRunKey_(targetYear,cfg.rootFolderId,cfg.controlCenterId),state;
  try{
    if(!selfTest)asmeMigrateAnnualWorkspace_(properties);
    if (asmeAnnualConfigRevision_(asmeAnnualWorkspaceConfig_(properties, mode)) !== configRevision) throw new Error('Chapter setup changed while waiting. Reload the setup page before continuing.');
    asmeCheckWorkspacePurpose_(properties, cfg);
    var center=SpreadsheetApp.openById(cfg.controlCenterId),settings=center.getSheetByName('Hub_Settings_Public');
    if(!settings||JSON.stringify(settings.getRange(1,1,1,20).getValues()[0])!==JSON.stringify(ASME_ANNUAL_HEADERS)||settings.getRange(1,1,1,20).getFormulas()[0].some(Boolean)||settings.getLastRow()>1000)throw new Error('Control Center A:T must match exact 20-column schema.');
    var savedState=JSON.parse(properties.getProperty(key)||'{}');
    if(selfTest&&(targetYear!==ASME_PRACTICE_SELF_TEST_YEAR||mode!=='rehearsal'||key!==selfTest.runKey||(Object.keys(savedState).length&&savedState.selfTest!==selfTest.token)))throw new Error('This reserved year does not belong to this Practice self-test.');
    state=savedState;
    var plan={year:targetYear,fallTerm:fallTerm,rootFolderId:cfg.rootFolderId,controlCenterId:cfg.controlCenterId,engagementGoal:cfg.engagementGoal,calendarIcalUrl:cfg.calendarIcalUrl||''};
    // Reuse an older year-only record only for its exact saved configuration.
    // A different practice/production workspace keeps its own independent state.
    var migrateLegacy=false;
    if(!selfTest&&!Object.keys(state).length){var legacy=JSON.parse(properties.getProperty('ASME_SIMPLE_ANNUAL_'+targetYear)||'{}');if(JSON.stringify(legacy.plan)===JSON.stringify(plan)){state=legacy;migrateLegacy=true;}}
    if(Object.keys(state).length && (JSON.stringify(state.plan)!==JSON.stringify(plan)||!state.ids||typeof state.ids!=='object'||Array.isArray(state.ids)||['new','draft_ready'].indexOf(state.phase)<0||typeof state.draftTimestamp!=='string'||isNaN(Date.parse(state.draftTimestamp))||new Date(state.draftTimestamp).toISOString()!==state.draftTimestamp))throw new Error('Existing run configuration changed or its saved receipt is invalid; reopen its original workspace and review the saved links before continuing.');
    if(!Object.keys(state).length)state={year:targetYear,rootFolderId:cfg.rootFolderId,plan:plan,ids:{},phase:'new',draftTimestamp:new Date().toISOString()};
    if (annualAnswers && Object.keys(state.ids || {}).length && ((!state.workspaceMode && annualAnswers.mode === 'production') || (state.workspaceMode && state.workspaceMode !== annualAnswers.mode))) throw new Error('These existing files are Practice or have an unconfirmed purpose. Use a separate reviewed Real handoff workspace.');
    if (!Object.keys(state.ids || {}).length) state.workspaceMode = cfg.workspaceMode || '';
    state.runKey=key;
    if(selfTest)state.selfTest=selfTest.token;
    function save(){properties.setProperty(key,JSON.stringify(state));}
    function privateOwned(file){
      if(file.isTrashed())throw new Error('File/folder is in Google Drive Trash: '+file.getName()+'. Restore that same file/folder, then reopen the same year to resume.'+(cfg.workspaceMode==='rehearsal'&&!selfTest&&Object.keys(state.ids).some(function(k){return state.ids[k]===file.getId();})?' Or, to start this practice year over, open Finish practice in the Hub and choose Remove this practice run.':''));
      if(file.getOwner().getEmail().toLowerCase()!==owner||file.getSharingAccess()!==DriveApp.Access.PRIVATE||file.getEditors().concat(file.getViewers()).some(function(user){return user.getEmail().toLowerCase()!==owner;}))throw new Error('Expected private chapter-owned file/folder: '+file.getName());
    }
    var centerFile=DriveApp.getFileById(cfg.controlCenterId);
    if(centerFile.isTrashed())throw new Error('The configured Control Center is in Google Drive Trash. Restore that same Control Center, then reopen the same year to resume.');
    if(centerFile.getOwner().getEmail().toLowerCase()!==owner)throw new Error('Control Center must be chapter-owned.');
    var root=DriveApp.getFolderById(cfg.rootFolderId);privateOwned(root);
    Object.keys(ASME_ANNUAL_TEMPLATES).forEach(function(k){privateOwned(DriveApp.getFileById(ASME_ANNUAL_TEMPLATES[k]));});
    var rows=settings.getLastRow()>1?settings.getRange(2,1,settings.getLastRow()-1,20).getValues():[];
    var existing=rows.filter(function(r){return r[0]===targetYear;});
    if(existing.length>1||existing.length&&!state.ids.pointsMaster)throw new Error('Year already exists outside this resumable run: the Control Center’s Hub_Settings_Public tab already has a '+targetYear+' row from another setup. Nothing was changed. Ask the President to check that row. If it is a leftover test, delete the row, then try again.');
    if(existing.some(function(r){return r[10]!==false||r[11]!==false;}))throw new Error('Target year is active/current. Provisioner will not modify it.');
    if(state.phase==='draft_ready'&&existing.length!==1)throw new Error('Completed annual draft row is missing; review it without rerunning setup.');
    if(existing.length){
      if(!state.links||JSON.stringify(existing[0])!==JSON.stringify(asmeAnnualDraftRow_(targetYear,cfg.engagementGoal,state.links,cfg.calendarIcalUrl,state.draftTimestamp))||settings.getRange(rows.findIndex(function(r){return r[0]===targetYear;})+2,1,1,20).getFormulas()[0].some(Boolean))throw new Error('Existing draft no longer matches this run; no files were changed.');
    }
    // Save intent before a Drive operation. Only a matching interrupted intent may
    // reconcile a committed copy/folder whose acknowledgement was lost.
    function artifact(k,name,parent,isFolder){
      var source=isFolder?null:DriveApp.getFileById(ASME_ANNUAL_TEMPLATES[k]);
      var intent={key:k,name:name,parent:parent.getId(),source:isFolder?'folder':source.getId()};
      function validate(f){
        if(selfTest&&selfTest.protectedIds.indexOf(f.getId())>=0)throw new Error('The self-test artifact matches a protected file.');
        privateOwned(f);
        if(Object.keys(ASME_ANNUAL_TEMPLATES).some(function(t){return f.getId()===ASME_ANNUAL_TEMPLATES[t];})||[cfg.rootFolderId,cfg.controlCenterId].indexOf(f.getId())>=0)throw new Error('Saved artifact points at a source or control file.');
        var parents=f.getParents(),found=false;while(parents.hasNext())if(parents.next().getId()===parent.getId())found=true;
        if(!found||f.getName()!==name||(!isFolder&&f.getMimeType()!==source.getMimeType()))throw new Error('Saved artifact identity changed: '+name);
        return f;
      }
      if(selfTest&&state.ids[k]&&selfTest.protectedIds.indexOf(state.ids[k])>=0)throw new Error('The self-test artifact matches a protected file.');
      if(state.ids[k])return validate(isFolder?DriveApp.getFolderById(state.ids[k]):DriveApp.getFileById(state.ids[k]));
      var matches=isFolder?parent.getFoldersByName(name):parent.getFilesByName(name),found=[];
      var pending=JSON.stringify(state.pending)===JSON.stringify(intent);
      // Drive can return trashed items by name. A removed practice run's folder
      // must not block a new one; an interrupted copy still reports its Trash.
      while(matches.hasNext()){var match=matches.next();if(pending||!match.isTrashed())found.push(match);}
      if(found.length>1||found.length&&!pending)throw new Error('Existing artifact is not owned by this run: '+name);
      state.pending=intent;save();
      var f=validate(found[0]||(isFolder?parent.createFolder(name):source.makeCopy(name,parent)));
      state.ids[k]=f.getId();delete state.pending;save();return f;
    }
    var artifacts={};
    asmeAnnualArtifactPlan_(targetYear,selfTest&&selfTest.token).forEach(function(spec){
      artifacts[spec[0]]=artifact(spec[0],spec[1],spec[2]?artifacts[spec[2]]:root,spec[3]);
    });
    var annual=artifacts.annualFolder;
    var master=SpreadsheetApp.openById(state.ids.pointsMaster),form=FormApp.openById(state.ids.attendanceForm),config=master.getSheetByName('Config');
    if(existing.length && state.phase==='draft_ready'){
      var verifiedLinks={pointsMaster:'https://docs.google.com/spreadsheets/d/'+master.getId()+'/edit',pointsExport:'https://docs.google.com/spreadsheets/d/'+state.ids.pointsExport+'/edit',budgetTracker:'https://docs.google.com/spreadsheets/d/'+state.ids.budgetTracker+'/edit',budgetExport:'https://docs.google.com/spreadsheets/d/'+state.ids.budgetExport+'/edit',formRespondent:form.getPublishedUrl()};
      if(JSON.stringify(state.links)!==JSON.stringify(verifiedLinks))throw new Error('Saved links do not match the copied files.');
      asmeVerifyCompletedAnnual_(state,master,form,year);
      if(migrateLegacy)save();
      var existingRowNumber=rows.findIndex(function(r){return r[0]===targetYear;})+2;
      return {success:true,targetYear:targetYear,receipt:state,readableReceipt:asmeReadableAnnualReceipt_(state,existingRowNumber),next:'Existing draft and copies verified. This retry changed no files.'};
    }
    // A resumed run with responses is never reset by this setup function.
    if(!config||!master.getSheetByName('_Raw_Ingest')||master.getSheetByName('_Raw_Ingest').getRange('A1').getFormula()!==ASME_RAW_INGEST_FORMULA)throw new Error('Canonical raw proxy architecture is missing.');
    if(form.isAcceptingResponses())throw new Error('Copied Form is accepting responses; close and review it before retrying setup.');
    if(form.getResponses().length)throw new Error('Annual Form has responses; inspect the existing setup instead of reconfiguring.');
    form.setAcceptingResponses(false);form.setTitle('ASME OSU Attendance '+targetYear+(selfTest?' (self-test)':''));
    var destination=null;try{destination=form.getDestinationId();}catch(e){if(!/^(?:Exception: )?The form currently has no response destination\.$/.test(String(e.message)))throw e;}
    if(destination&&destination!==master.getId())throw new Error('Copied Form points at another workbook.');
    if(!destination){
      form.setDestination(FormApp.DestinationType.SPREADSHEET,master.getId());
      // Binding metadata becomes visible in a fresh execution. Saved artifact
      // identities and the destination are retained for the one-time UI resume.
      throw new Error("Google response tab not uniquely observed yet; retry this same run. No name was guessed.");
    }
    var linked=asmeObserveResponseBinding_(master,form,selfTest);
    if(JSON.stringify(linked[0].getRange(1,1,1,12).getValues()[0])!==JSON.stringify(ASME_RESPONSE_HEADERS)||linked[0].getLastRow()>1)throw new Error('Observed response tab must have the exact twelve headers and no data.');
    config.getRange('B2').setValue(fallTerm);config.getRange('B3').setValue(year.short);config.getRange('B5').setValue('TESTING');config.getRange('B7').setValue(linked[0].getName());config.getRange('B16').setValue(form.getId());
    var proxy=master.getSheetByName('_Raw_Ingest');if(!proxy||proxy.getRange('A1').getFormula()!==ASME_RAW_INGEST_FORMULA)throw new Error('Canonical raw proxy architecture is missing.');
    if(proxy.getMaxRows()<linked[0].getMaxRows())proxy.insertRowsAfter(proxy.getMaxRows(),linked[0].getMaxRows()-proxy.getMaxRows());
    SpreadsheetApp.openById(state.ids.pointsExport).getSheetByName('Config').getRange('B1').setValue(master.getId());
    var budget=SpreadsheetApp.openById(state.ids.budgetTracker);SpreadsheetApp.openById(state.ids.budgetExport).getSheetByName('Config').getRange('B1').setValue(budget.getId());
    var setup=budget.getSheetByName('Setup & Lists');['B4','B5','B11','B12','B13','B14'].forEach(function(a,i){var dates=[year.start+'-08-01',year.end+'-07-31',year.start+'-08-01',year.start+'-12-31',year.end+'-01-01',year.end+'-05-31'];setup.getRange(a).setValue(Utilities.parseDate(dates[i],budget.getSpreadsheetTimeZone(),'yyyy-MM-dd'));});
    asmeAnnualCopyLabels_(master,budget,targetYear);
    SpreadsheetApp.flush();asmeSyncEvents_(master,selfTest?form:null);
    var url=function(id){return 'https://docs.google.com/spreadsheets/d/'+id+'/edit';};
    var links={pointsMaster:url(master.getId()),pointsExport:url(state.ids.pointsExport),budgetTracker:url(budget.getId()),budgetExport:url(state.ids.budgetExport),formRespondent:form.getPublishedUrl()};
    state.links=links;save();
    var row=asmeAnnualDraftRow_(targetYear,cfg.engagementGoal,links,cfg.calendarIcalUrl,state.draftTimestamp);
    var rowNumber=existing.length?rows.findIndex(function(r){return r[0]===targetYear;})+2:settings.getLastRow()+1;
    if(existing.length){if(JSON.stringify(existing[0])!==JSON.stringify(row)||settings.getRange(rowNumber,1,1,20).getFormulas()[0].some(Boolean))throw new Error('Existing draft no longer matches this run; no row was changed.');}
    else settings.getRange(rowNumber,1,1,20).setValues([row]);
    SpreadsheetApp.flush();if(JSON.stringify(settings.getRange(rowNumber,1,1,20).getValues()[0])!==JSON.stringify(row))throw new Error('Draft readback failed; retry the same run to reconcile.');
    state.phase='draft_ready';state.responseTab=linked[0].getName();state.links=links;state.formEditUrl=form.getEditUrl();state.folderUrl=annual.getUrl();state.completedAt=state.completedAt||new Date().toISOString();state.checkedAt=new Date().toISOString();delete state.lastError;save();
    return {success:true,targetYear:targetYear,receipt:state,readableReceipt:asmeReadableAnnualReceipt_(state,rowNumber),next:'Connect automatic event updates and Check connections here, then open both exports and choose Allow access. Review real inputs; use Practice files for fictional scoring tests. Intake remains closed, TESTING, inactive and noncurrent.'};
  }catch(e){if(state){state.lastError=String(e.message||e);try{properties.setProperty(key,JSON.stringify(state));}catch(ignore){/* Preserve the original failure; pending intent was saved first. */}}throw e;}finally{if(lock){try{asmeApplyPendingEventEdits_(properties);}finally{lock.releaseLock();}}}
}
