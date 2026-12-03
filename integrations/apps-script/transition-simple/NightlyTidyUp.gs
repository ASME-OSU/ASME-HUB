/* Runs in the standalone project under the chapter account. */
var ASME_NIGHTLY_TIDY_UP_KEY='ASME_NIGHTLY_TIDY_UP';
var ASME_NIGHTLY_TIDY_UP_ZONE='America/New_York';

function asmeNightlySchedule_(properties){
  var record=JSON.parse(properties.getProperty(ASME_NIGHTLY_TIDY_UP_KEY)||'null');
  if(record&&(!Array.isArray(record.modes)||new Set(record.modes).size!==record.modes.length||record.modes.some(function(mode){return !['production','rehearsal'].includes(mode);})||
      (record.pending?(record.modes.length!==0||record.stopping):(!record.modes.length||typeof record.uid!=='string'||!/^[\w-]{1,200}$/.test(record.uid)))||
      (record.stopping&&record.modes.length!==1)))throw new Error('The saved nightly schedule needs the President’s review.');
  var triggers=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='asmeNightlyTidyUp';});
  if(triggers.length>1||triggers.some(function(t){return t.getEventType()!==ScriptApp.EventType.CLOCK;})||
      (triggers.length&&(!record||(!record.pending&&record.uid!==String(triggers[0].getUniqueId())))))throw new Error('Google shows a conflicting nightly schedule. Ask the President to review the chapter setup in Google.');
  return {record:record,trigger:triggers[0]};
}
function asmeNightlyResultKey_(runKey){return ASME_NIGHTLY_TIDY_UP_KEY+'_RESULT_'+runKey;}
function asmeNightlyTidyUpStatus_(ctx){
  try{
    var schedule=asmeNightlySchedule_(ctx.properties),record=schedule.record;
    if(!record||!record.modes.includes(ctx.state.workspaceMode))return {status:'not_set_up'};
    if(record.stopping)return {status:'stop_pending'};
    if(!schedule.trigger)return {status:'not_set_up'};
    var last=JSON.parse(ctx.properties.getProperty(asmeNightlyResultKey_(ctx.runKey))||'null');
    if(last&&last.uid===record.uid){
      if(!['ran','failed'].includes(last.status)||typeof last.lastRunAt!=='string'||!isFinite(Date.parse(last.lastRunAt))||new Date(last.lastRunAt).toISOString()!==last.lastRunAt||!Number.isInteger(last.closedEvents)||last.closedEvents<0||last.closedEvents>999)return {status:'error'};
      return {status:last.status,lastRunAt:last.lastRunAt,closedEvents:last.closedEvents};
    }
    return {status:'scheduled'};
  }catch(error){return {status:'error'};}
}
// Only the Google-hosted frame receives a short-lived, single-use key.
function asmeNightlyControlBinding_(input){
  return JSON.stringify([input.year,input.mode,input.expectedRunKey,input.expectedConfigRevision]);
}
function asmeIssueNightlyControlKey_(input){
  var key=Utilities.getUuid().replace(/-/g,'').toLowerCase();
  CacheService.getUserCache().put('nightly-control-'+key,asmeNightlyControlBinding_(input),600);
  return key;
}
function asmeUseNightlyControlKey_(input){
  if(typeof input.controlKey!=='string'||!/^[a-f0-9]{32}$/.test(input.controlKey))throw new Error('Open auto-close past events from the Hub’s Google controls.');
  var cache=CacheService.getUserCache(),key='nightly-control-'+input.controlKey;
  if(cache.get(key)!==asmeNightlyControlBinding_(input))throw new Error('The nightly controls expired or the selected files changed. Check connections before trying again.');
  cache.remove(key);
}
function setAnnualNightlyTidyUp(input){
  if(!input||typeof input.enabled!=='boolean'||(!input.enabled&&input.confirmStop!==true))throw new Error('Confirm turning off auto-close past events for this kind of checklist before continuing.');
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Annual setup or event updates are busy. Try again shortly.');
  try{
    var ctx=asmeAnnualReadinessContext_(input,false,true),key=ASME_NIGHTLY_TIDY_UP_KEY;
    asmeUseNightlyControlKey_(input);
    var schedule=asmeNightlySchedule_(ctx.properties),record=schedule.record,mode=ctx.state.workspaceMode,modes=record?record.modes:[];
    if(input.enabled){
      if(record&&record.stopping&&schedule.trigger)throw new Error('The President needs to finish turning off the old nightly schedule before setting it up again.');
      if(!schedule.trigger){
        if(ScriptApp.getProjectTriggers().length>=20)throw new Error('There is no room for another Google schedule. Ask the President to review the existing automatic updates.');
        // If the clock stopped outside the Hub, restart only the selected mode.
        modes=[];
        ctx.properties.setProperty(key,JSON.stringify({pending:true,modes:modes}));
        ScriptApp.newTrigger('asmeNightlyTidyUp').timeBased().atHour(2).nearMinute(0).everyDays(1).inTimezone(ASME_NIGHTLY_TIDY_UP_ZONE).create();
        schedule=asmeNightlySchedule_(ctx.properties);
        if(!schedule.trigger)throw new Error('Google has not confirmed the nightly schedule yet. Try setting it up again.');
      }
      if(!modes.includes(mode))ctx.properties.setProperty(key,JSON.stringify({uid:String(schedule.trigger.getUniqueId()),modes:modes.concat(mode)}));
    }else if(modes.includes(mode)){
      var remaining=modes.filter(function(savedMode){return savedMode!==mode;});
      if(remaining.length){
        ctx.properties.setProperty(key,JSON.stringify({uid:record.uid,modes:remaining}));
      }else{
        if(schedule.trigger){
          ctx.properties.setProperty(key,JSON.stringify({uid:record.uid,modes:modes,stopping:true}));
          ScriptApp.deleteTrigger(schedule.trigger);
          if(asmeNightlySchedule_(ctx.properties).trigger)throw new Error('Google has not confirmed that the nightly schedule stopped. Try turning it off again.');
        }
        ctx.properties.deleteProperty(key);
      }
    }
    return asmeAnnualReadinessReport_(ctx);
  }finally{lock.releaseLock();}
}

function asmeEventCalendarDate_(value,zone){
  if(value instanceof Date&&isFinite(value.getTime()))return Utilities.formatDate(value,zone,'yyyy-MM-dd');
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return '';
  var date=new Date(value+'T00:00:00.000Z');
  return isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:'';
}
function asmeClosePastEventChoices_(master,today,result,verifiedForm){
  var target=asmeEventSyncTarget_(master,verifiedForm),events=target.events,rows=asmeEventRows_(events),zone=master.getSpreadsheetTimeZone();
  var close=[],formulas=events.getRange(1,9,rows.length,1).getFormulas(),needsDateReview=false;
  for(var i=1;i<rows.length;i++){
    if(rows[i][8]!==true)continue;
    var date=asmeEventCalendarDate_(rows[i][2],zone);
    if(!date){needsDateReview=true;continue;}
    if(date>=today)continue;
    if(formulas[i][0]){needsDateReview=true;continue;}
    close.push('I'+(i+1));
    rows[i][8]=false;
  }
  var choices=asmeEventChoices_(rows);
  if(close.length){
    events.getRangeList(close).setValue(false);
    SpreadsheetApp.flush();
    result.closedEvents=close.length;
    choices=asmeEventChoices_(asmeEventRows_(events));
  }
  asmeWriteEventChoices_(target,choices);
  if(needsDateReview)throw new Error('An open event needs a valid date or a regular checkbox.');
}
function asmeNightlyWorkbook_(properties,key,state,today,result,workspaces){
  if(!state||!state.plan||!state.ids||!state.ids.pointsMaster||!['production','rehearsal'].includes(state.workspaceMode)||
      state.runKey!==key||asmeAnnualRunKey_(state.year,state.plan.rootFolderId,state.plan.controlCenterId)!==key)return false;
  var parts=asmeAnnualYear_(state.year,state.plan.fallTerm);
  if(state.phase!=='draft_ready'){
    if(state.workspaceMode!=='production')return false;
    var liveWorkspace=asmeAnnualWorkspaceConfig_(properties,'production');
    if(liveWorkspace.rootFolderId!==state.plan.rootFolderId||liveWorkspace.controlCenterId!==state.plan.controlCenterId)return false;
    asmeAnnualOwnedResource_(DriveApp.getFileById(state.plan.controlCenterId));
    var settings=SpreadsheetApp.openById(state.plan.controlCenterId).getSheetByName('Hub_Settings_Public');
    if(!settings||settings.getLastRow()>1000||JSON.stringify(settings.getRange(1,1,1,20).getValues()[0])!==JSON.stringify(ASME_ANNUAL_HEADERS)||settings.getRange(1,1,1,20).getFormulas()[0].some(Boolean))throw new Error('The saved settings sheet needs review.');
    var rows=settings.getLastRow()>1?settings.getRange(2,1,settings.getLastRow()-1,20).getValues():[];
    if(!asmeAnnualCurrentRow_(settings,rows,state))return false;
  }
  if(workspaces.some(function(other){
    return other!==state&&(
      other.ids&&other.ids.pointsMaster===state.ids.pointsMaster||
      other.workspaceMode!==state.workspaceMode&&other.plan&&
        (other.plan.rootFolderId===state.plan.rootFolderId||other.plan.controlCenterId===state.plan.controlCenterId));
  }))throw new Error('Saved annual workspaces and Points Masters must remain separate.');
  asmeAnnualTargetIds_(state);
  var root=state.plan.rootFolderId,center=state.plan.controlCenterId;
  if(!root||!center||root===center||root==='125_HEyqM4T0lrSSuBfSzPT_o0B8kScHK'||Object.keys(ASME_ANNUAL_TEMPLATES).some(function(k){return [root,center].includes(ASME_ANNUAL_TEMPLATES[k]);}))throw new Error('Use saved annual workspace copies.');
  asmeAnnualPrivateResource_(DriveApp.getFolderById(root));
  var parents={annualFolder:root,attendanceFolder:state.ids.annualFolder,pointsFolder:state.ids.annualFolder,pointsMaster:state.ids.pointsFolder,attendanceForm:state.ids.attendanceFolder};
  Object.keys(parents).forEach(function(k){
    var file=k.endsWith('Folder')?DriveApp.getFolderById(state.ids[k]):DriveApp.getFileById(state.ids[k]);
    asmeAnnualPrivateResource_(file);
    asmeAnnualParent_(file,parents[k]);
  });
  var master=SpreadsheetApp.openById(state.ids.pointsMaster),form=FormApp.openById(state.ids.attendanceForm);
  var config=asmeAnnualEventBinding_(state,master,form);
  if(config.getRange('B2').getValue()!==state.plan.fallTerm||config.getRange('B3').getValue()!==parts.short)throw new Error('The Points Master year changed.');
  asmeClosePastEventChoices_(master,today,result,state.selfTest?form:null);
  return true;
}
function asmeNightlyTidyUp(e){
  asmeChapterActor_();
  if(!e||!e.triggerUid)return;
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(30000))throw new Error('Auto-close past events is busy. Google will try again at the next scheduled run.');
  try{
    var properties=PropertiesService.getScriptProperties(),schedule=asmeNightlySchedule_(properties),record=schedule.record;
    if(!record||record.pending||record.stopping||!schedule.trigger||record.uid!==String(e.triggerUid))return;
    var saved=properties.getProperties(),now=new Date(),today=Utilities.formatDate(now,ASME_NIGHTLY_TIDY_UP_ZONE,'yyyy-MM-dd');
    // Failures are local to one saved workbook, including a failed status write.
    var runs=Object.keys(saved).filter(function(key){return key.indexOf('ASME_SIMPLE_ANNUAL_[')===0;}).map(function(key){
      var state;try{state=JSON.parse(saved[key]);}catch(error){state=null;}
      return {key:key,state:state};
    });
    var workspaces=runs.map(function(run){return run.state;}).filter(Boolean);
    runs.forEach(function(run){
      if(!run.state||run.state.selfTest||!record.modes.includes(run.state.workspaceMode))return;
      var key=run.key;
      var result={uid:record.uid,lastRunAt:now.toISOString(),closedEvents:0,status:'ran'};
      try{
        if(!asmeNightlyWorkbook_(properties,key,run.state,today,result,workspaces))return;
      }catch(error){result.status='failed';}
      try{properties.setProperty(asmeNightlyResultKey_(key),JSON.stringify(result));}
      catch(error){console.warn('Auto-close past events could not save a workbook result.');}
    });
  }finally{lock.releaseLock();}
}
