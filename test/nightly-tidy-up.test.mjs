import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const dir = new URL('../integrations/apps-script/transition-simple/', import.meta.url);
const sources = ['AnnualProvisioner.gs','AnnualReadiness.gs','EventSync.gs','NightlyTidyUp.gs'].map(name => readFileSync(new URL(name, dir), 'utf8'));
const fixedTime = '2027-11-08T07:03:00.000Z';
const headings = ['event_id','event_name','event_date','term','academic_year','event_type','points','scoring_active','form_open'];
function dateInZone(date, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(item => [item.type,item.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function fixture() {
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedTime])); }
  }
  const cache = new Map(), values = new Map(), triggers = [], resources = new Map(), books = new Map(), forms = new Map();
  const properties = {getProperty:key=>values.get(key),setProperty:(key,value)=>values.set(key,value),deleteProperty:key=>values.delete(key),getProperties:()=>Object.fromEntries(values)};
  let keys = 0, actor = 'asmeohiostate@gmail.com', locked = false, blocked = false, loseCreate = false, loseStop = false, created = 0;
  const schedule = {}, removed = [];
  function makeTrigger(handler, id, eventType = 'CLOCK') {
    return {getUniqueId:()=>id,getHandlerFunction:()=>handler,getEventType:()=>eventType};
  }
  const context = vm.createContext({console,Date:FixedDate,
    Session:{getActiveUser:()=>({getEmail:()=>actor}),getEffectiveUser:()=>({getEmail:()=>actor})},
    Utilities:{formatDate:dateInZone,getUuid:()=>(++keys).toString(16).padStart(32,'0')},
    CacheService:{getUserCache:()=>({put:(key,value)=>cache.set(key,value),get:key=>cache.get(key),remove:key=>cache.delete(key)})},PropertiesService:{getScriptProperties:()=>properties},
    LockService:{getScriptLock:()=>({
      tryLock:()=>{if(blocked)return false;assert.equal(locked,false);locked=true;return true;},
      releaseLock:()=>{assert.equal(locked,true);locked=false;},
    })},
    ScriptApp:{EventType:{CLOCK:'CLOCK'},getProjectTriggers:()=>triggers.slice(),
      newTrigger:handler=>({
        timeBased:()=>({
          atHour(hour){schedule.hour=hour;return this;},nearMinute(minute){schedule.minute=minute;return this;},
          everyDays(days){schedule.days=days;return this;},inTimezone(zone){schedule.zone=zone;return this;},
          create(){const trigger=makeTrigger(handler,'clock-'+ ++created);triggers.push(trigger);if(loseCreate){loseCreate=false;throw Error('Lost create acknowledgement');}return trigger;},
        }),
      }),
      deleteTrigger(trigger){removed.push(trigger.getUniqueId());triggers.splice(triggers.indexOf(trigger),1);if(loseStop){loseStop=false;throw Error('Lost stop acknowledgement');}},
    },
    DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:id=>resources.get(id),getFileById:id=>resources.get(id)},
    SpreadsheetApp:{openById:id=>books.get(id),flush:()=>{}},
    FormApp:{ItemType:{LIST:'LIST'},openById:id=>forms.get(id),openByUrl:id=>forms.get(id)},
    asmeProvisionerActor_:()=>{if(actor!=='asmeohiostate@gmail.com')throw Error('Chapter account required');},
  });
  for(const source of sources)vm.runInContext(source,context);
  function addBook(label, options={}) {
    const year = options.year || '2027-2028', workspaceMode = options.mode || 'production', phase = options.phase || 'draft_ready';
    const root = options.root || label+'-root', center = options.center || label+'-center', parts = context.asmeAnnualYear_(year,'Fall '+year.slice(0,4));
    const key = context.asmeAnnualRunKey_(year,root,center);
    const ids = Object.fromEntries(['annualFolder','attendanceFolder','pointsFolder','financeFolder','communicationsFolder','notesFolder','pointsMaster','attendanceForm','pointsExport','budgetTracker','budgetExport'].map(name => [name,label+'-'+name]));
    if(options.canonical)ids.pointsMaster=context.ASME_ANNUAL_TEMPLATES.pointsMaster;
    function rememberResource(id,parent) {
      const access={owner:'asmeohiostate@gmail.com',sharing:'PRIVATE',parent};
      resources.set(id,{
        isTrashed:()=>false,getOwner:()=>({getEmail:()=>access.owner}),getEditors:()=>[],getViewers:()=>[],getSharingAccess:()=>access.sharing,
        getParents:()=>{let available=Boolean(access.parent);return {hasNext:()=>available,next:()=>{available=false;return {getId:()=>access.parent};}};},
      });
      return access;
    }
    rememberResource(root,'');rememberResource(center,'');
    rememberResource(ids.annualFolder,root);
    for(const name of ['attendanceFolder','pointsFolder','financeFolder','communicationsFolder','notesFolder'])rememberResource(ids[name],ids.annualFolder);
    const pointAccess=rememberResource(ids.pointsMaster,ids.pointsFolder);
    rememberResource(ids.attendanceForm,ids.attendanceFolder);
    rememberResource(ids.pointsExport,ids.pointsFolder);
    rememberResource(ids.budgetTracker,ids.financeFolder);
    rememberResource(ids.budgetExport,ids.financeFolder);
    const plan={year,fallTerm:'Fall '+parts.start,rootFolderId:root,controlCenterId:center,engagementGoal:20,calendarIcalUrl:''};
    const state={year,workspaceMode,phase,runKey:key,plan,ids,responseTab:'Responses',draftTimestamp:fixedTime,
      links:{pointsExport:'export',formRespondent:'form',pointsMaster:'master',budgetTracker:'tracker',budgetExport:'budget'}};
    const settingsRow = context.asmeAnnualDraftRow_(year,20,state.links,'',fixedTime);
    if(options.current){settingsRow[10]=true;settingsRow[11]=true;}
    const settings = {
      getLastRow:()=>2,
      getRange:(row,col)=>({getValues:()=>[row===1?context.ASME_ANNUAL_HEADERS:settingsRow],getFormulas:()=>[Array(20).fill('')]}),
    };
    books.set(center,{getSheetByName:()=>settings});
    if(options.current&&workspaceMode==='production'&&!options.oldWorkspace)properties.setProperty('ANNUAL_PROVISIONER_CONFIG_production',JSON.stringify({workspaceMode,rootFolderId:root,controlCenterId:center}));
    properties.setProperty(key,JSON.stringify(state));
    const cfg = {B2:plan.fallTerm,B3:parts.short,B5:options.current?'LIVE':'TESTING',B7:'Responses',B16:ids.attendanceForm,B17:'Event ID'};
    const rows = [
      [...headings],
      ['OLD','Past scored event',new FixedDate('2027-11-07T15:00:00Z'),'Fall',year,'Meeting',3,true,true],
      ['OLD2','Past unscored event','2027-11-07','Fall',year,'Meeting',3,false,true],
      ['TODAY','Today’s event',new FixedDate('2027-11-08T15:00:00Z'),'Fall',year,'Meeting',3,true,true],
      ['LATER','Later event','2027-11-09','Fall',year,'Meeting',3,true,true],
      ['CLOSED','Already closed','2027-11-07','Fall',year,'Meeting',3,true,false],
    ];
    const updates = [], written = [], formulas = rows.map(()=>['']);
    const events = {
      getLastRow:()=>rows.length,
      getRange:(row,col,n)=>({getValues:()=>rows.slice(row-1,row-1+n).map(cells=>cells.slice()),getFormulas:()=>formulas.slice(row-1,row-1+n)}),
      getRangeList:cells=>({setValue:v=>{for(const cell of cells){assert.match(cell,/^I\d+$/);rows[Number(cell.slice(1))-1][8]=v;written.push(cell);}}}),
    };
    const config = {getRange:k=>({getValue:()=>cfg[k],setValue:v=>{cfg[k]=v;}})};
    const sheet = {getId:()=>ids.pointsMaster,getSpreadsheetTimeZone:()=> 'Pacific/Honolulu',
      getSheetByName:name=>({Config:config,Events:events,Responses:{getFormUrl:()=>ids.attendanceForm}}[name])};
    books.set(ids.pointsMaster,sheet);
    let choices = ['Stale choice'], destination = ids.pointsMaster, failSync = false, accepting = Boolean(options.current);
    const item = {getChoices:()=>choices.map(choice=>({getValue:()=>choice})),
      setChoiceValues:next=>{if(failSync)throw Error('Form write failed');choices=Array.from(next);updates.push(choices);}};
    const form = {getId:()=>ids.attendanceForm,getDestinationId:()=>destination,isAcceptingResponses:()=>accepting,
      getItems:()=>[{getTitle:()=>cfg.B17,asListItem:()=>item}]};
    forms.set(ids.attendanceForm,form);
    return {key,state,sheet,form,pointAccess,cfg,rows,formulas,written,updates,settingsRow,
      status:()=>context.asmeNightlyTidyUpStatus_({properties,runKey:key,state}),
      destination:value=>{destination=value;},failSync:value=>{failSync=value;},
    };
  }
  // The earlier workspace update provides this helper in the standalone project.
  context.asmeAnnualWorkspaceConfig_=(properties,mode)=>JSON.parse(properties.getProperty('ANNUAL_PROVISIONER_CONFIG_'+mode)||'{}');
  context.asmeAnnualReadinessContext_=input=>{context.asmeProvisionerActor_();assert.equal(input.expectedRunKey,'saved-run');return {properties,runKey:'saved-run',state:{workspaceMode:input.mode}};};
  context.asmeAnnualReadinessReport_=ctx=>({nightlyTidyUp:context.asmeNightlyTidyUpStatus_(ctx)});
  const change=(enabled,confirmStop=false,mode='production')=>{
    const input={year:'2027-2028',mode,expectedRunKey:'saved-run',expectedConfigRevision:'revision',enabled,confirmStop};
    return context.setAnnualNightlyTidyUp({...input,controlKey:context.asmeIssueNightlyControlKey_(input)}).nightlyTidyUp;
  };
  const run=(id=triggers.find(trigger=>trigger.getHandlerFunction()==='asmeNightlyTidyUp')?.getUniqueId())=>context.asmeNightlyTidyUp({triggerUid:id});
  return {context,values,triggers,change,run,addBook,makeTrigger,schedule,removed,created:()=>created,
    lock:value=>{blocked=value;},loseCreate:()=>{loseCreate=true;},loseStop:()=>{loseStop=true;},actor:value=>{actor=value;}};
}

test('Google schedules one 2 AM Eastern job and retries lost install and removal replies safely',()=>{
  const f=fixture(),unrelated=f.makeTrigger('other','keep','ON_EDIT');
  f.triggers.push(unrelated);
  f.loseCreate();
  assert.throws(()=>f.change(true),/Lost create/);
  assert.equal(f.change(true).status,'scheduled');
  assert.equal(f.change(true).status,'scheduled');
  assert.deepEqual(f.schedule,{hour:2,minute:0,days:1,zone:'America/New_York'});
  assert.equal(f.created(),1);
  assert.throws(()=>f.change(false),/Confirm/);
  f.loseStop();
  assert.throws(()=>f.change(false,true),/Lost stop/);
  assert.equal(f.change(false,true).status,'not_set_up');
  assert.equal(f.change(false,true).status,'not_set_up');
  assert.deepEqual(f.removed,['clock-1']);
  assert.deepEqual(f.triggers,[unrelated]);
});

test('auto-close past events closes only past open checkboxes and refreshes stale Forms in both workspaces and the current year',()=>{
  const f=fixture(),real=f.addBook('draft'),practice=f.addBook('practice',{mode:'rehearsal'}),current=f.addBook('live',{year:'2026-2027',phase:'active',current:true}),other=f.addBook('incomplete',{year:'2028-2029',phase:'new'}),historical=f.addBook('old-workspace',{year:'2025-2026',phase:'active',current:true,oldWorkspace:true});
  const scoring=real.rows.map(row=>row[7]),activeRow=Array.from(current.settingsRow);
  f.change(true);
  f.change(true,false,'rehearsal');
  f.run('foreign-clock');
  assert.deepEqual(real.written,[]);
  f.run();
  for(const book of [real,practice,current]){
    assert.deepEqual(book.written,['I2','I3']);
    assert.deepEqual(book.rows.map(row=>row[8]).slice(1),[false,false,true,true,false]);
    assert.deepEqual(book.rows.map(row=>row[7]),scoring);
    assert.deepEqual(book.updates,[['TODAY - Today’s event','LATER - Later event']]);
    assert.deepEqual(JSON.parse(JSON.stringify(book.status())),{status:'ran',lastRunAt:fixedTime,closedEvents:2});
  }
  assert.equal(real.form.isAcceptingResponses(),false);
  assert.equal(current.form.isAcceptingResponses(),true);
  assert.deepEqual(Array.from(current.settingsRow),activeRow);
  assert.deepEqual(other.written,[]);
  assert.equal(other.status().status,'scheduled');
  assert.deepEqual(historical.written,[]);
  f.run();
  assert.equal(real.status().closedEvents,0);
  assert.equal(real.updates.length,1);
});

test('workbook failures are recorded independently and tomorrow can recover a missed Form write',()=>{
  const f=fixture(),bad=f.addBook('bad'),good=f.addBook('good');
  bad.failSync(true);
  f.change(true);
  f.lock(true);
  assert.throws(()=>f.run(),/busy/);
  assert.deepEqual(bad.written,[]);
  f.lock(false);
  f.run();
  assert.equal(bad.status().status,'failed');
  assert.equal(bad.status().closedEvents,2);
  assert.equal(good.status().status,'ran');
  bad.failSync(false);
  f.run();
  assert.equal(bad.status().status,'ran');
  assert.equal(bad.status().closedEvents,0);
  assert.deepEqual(bad.updates,[['TODAY - Today’s event','LATER - Later event']]);
});

test('canonical templates, wrong bindings, foreign owners, and LIVE Practice are never changed',()=>{
  const f=fixture(),canonical=f.addBook('template',{canonical:true}),moved=f.addBook('moved'),binding=f.addBook('binding'),foreign=f.addBook('foreign'),practice=f.addBook('practice',{mode:'rehearsal'});
  moved.pointAccess.parent='different';foreign.pointAccess.owner='other@example.test';binding.destination('other');practice.cfg.B5='LIVE';
  f.change(true);f.change(true,false,'rehearsal');f.run();
  for(const book of [canonical,moved,binding,foreign,practice]){
    assert.equal(book.status().status,'failed');assert.deepEqual(book.written,[]);assert.deepEqual(book.updates,[]);
  }
  f.actor('other@example.test');
  assert.throws(()=>f.run(),/chapter Google/);
  assert.throws(()=>f.change(false,true),/Chapter account/);
  assert.deepEqual(f.removed,[]);
});

test('dates use the sheet’s calendar and invalid dates and formula checkboxes remain for review',()=>{
  const f=fixture(),book=f.addBook('dates');
  book.rows[1][2]=new f.context.Date('2027-11-08T09:59:00Z'); // Nov 7 in the workbook, Nov 8 in Eastern
  book.rows[2][2]='2027-02-30';
  book.rows[3][2]='2027-11-07';
  book.formulas[3]=['=TRUE'];
  f.change(true);f.run();
  assert.deepEqual(book.written,['I2']);
  assert.equal(book.rows[2][8],true);assert.equal(book.rows[3][8],true);
  assert.equal(book.status().status,'failed');
  assert.equal(book.status().closedEvents,1);
});

test('same-name unrecorded clock and shared Practice and Real folders require review',()=>{
  const f=fixture(),real=f.addBook('real',{root:'shared'}),practice=f.addBook('practice',{mode:'rehearsal',root:'shared'}),unrelated=f.makeTrigger('asmeNightlyTidyUp','unrecorded');
  f.triggers.push(unrelated);
  assert.throws(()=>f.change(true),/conflicting/);
  assert.throws(()=>f.change(false,true),/conflicting/);
  f.triggers.pop();
  f.change(true);f.change(true,false,'rehearsal');f.run();
  for(const book of [real,practice]){assert.equal(book.status().status,'failed');assert.deepEqual(book.written,[]);}
});

test('nightly schedule changes require a one-time Google frame key for the checked workbook',()=>{
  const f=fixture(),input={year:'2027-2028',mode:'production',expectedRunKey:'saved-run',expectedConfigRevision:'revision',enabled:true};
  assert.throws(()=>f.context.setAnnualNightlyTidyUp(input),/from the Hub/);
  const controlKey=f.context.asmeIssueNightlyControlKey_(input);
  assert.throws(()=>f.context.setAnnualNightlyTidyUp({...input,controlKey,expectedConfigRevision:'old'}),/changed/);
  assert.equal(f.context.setAnnualNightlyTidyUp({...input,controlKey}).nightlyTidyUp.status,'scheduled');
  assert.throws(()=>f.context.setAnnualNightlyTidyUp({...input,controlKey,enabled:false,confirmStop:true}),/expired/);
  assert.equal(f.created(),1);
  assert.deepEqual(f.removed,[]);
});

test('Practice can be enabled or stopped independently without ever changing Real workbooks',()=>{
  const f=fixture(),real=f.addBook('real'),practice=f.addBook('practice',{mode:'rehearsal'});
  assert.equal(f.change(true,false,'rehearsal').status,'scheduled');
  assert.equal(real.status().status,'not_set_up');
  f.run();
  assert.deepEqual(real.written,[]);
  assert.equal(practice.status().status,'ran');
  assert.equal(f.change(true).status,'scheduled');
  assert.equal(f.created(),1);
  assert.equal(f.change(false,true,'rehearsal').status,'not_set_up');
  assert.deepEqual(f.removed,[]);
  f.run();
  assert.equal(real.status().status,'ran');
  assert.deepEqual(practice.written,['I2','I3']);
  assert.equal(f.change(false,true).status,'not_set_up');
  assert.deepEqual(f.removed,['clock-1']);
});
