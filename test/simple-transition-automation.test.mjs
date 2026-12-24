import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
const scripts=['AnnualProvisioner','AnnualReadiness','EventSync','SanityCheck','ProvisionerWeb','TestCleanup','TransitionBackups','NightlyTidyUp','PracticeSelfTest','PracticeRemoval'].map(n=>fs.readFileSync(new URL(`../integrations/apps-script/transition-simple/${n}.gs`,import.meta.url),'utf8')).join('\n');
const clone=x=>JSON.parse(JSON.stringify(x));
const workspaceKey = mode => `ANNUAL_PROVISIONER_CONFIG_${mode}`;
function harness(){
  const files=new Map(),books=new Map(),forms=new Map(),props=new Map(),triggers=[],writes=[];
  let observationDelay=0;let seq=0,failCopy=false,failAppend=false,actor='asmeohiostate@gmail.com',activeActor='asmeohiostate@gmail.com',locked=false;
  const iter=a=>{let i=0;return {hasNext:()=>i<a.length,next:()=>a[i++]};};
  class Sheet{
    constructor(name,values=[],formulas=[],maxRows=1000){this.name=name;this.values=clone(values);this.formulas=clone(formulas);this.maxRows=maxRows;this.protected=true;this.formUrl=null;}
    getName(){return this.name;} getLastRow(){return Math.max(1,...[this.values,this.formulas].flatMap(grid=>grid.map((r,i)=>r?.some(v=>v!==''&&v!==undefined)?i+1:0)));} getMaxRows(){return this.maxRows;} getMaxColumns(){return 20;} getFormUrl(){return this.formUrl;} getSheetId(){return this.sheetId??=(Sheet.nextId=(Sheet.nextId||0)+1);}
    insertRowsAfter(_,n){writes.push('resize');this.maxRows+=n;}
    deleteRow(row){writes.push(`delete row:${this.name}:${row}`);this.values.splice(row-1,1);this.formulas.splice(row-1,1);this.maxRows--;}
    getProtections(){return this.protected?[{isWarningOnly:()=>this.protected==='warning'}]:[];}
    getDataRange(){return this.getRange(1,1,Math.max(this.values.length,this.formulas.length,1),20);}
    getRange(r,c,n=1,m=1){
      if(typeof r==='string'){const v=/^([A-Z]+)(\d+)$/.exec(r);c=[...v[1]].reduce((a,x)=>a*26+x.charCodeAt(0)-64,0);r=+v[2];}
      const read=grid=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>grid[r+i-1]?.[c+j-1]??''));
      const put=a=>{writes.push(`${this.name}!${r}:${c}`);a.forEach((row,i)=>row.forEach((v,j)=>{(this.values[r+i-1]??=[])[c+j-1]=v;}));if(this.name==='Hub_Settings_Public'&&r>1&&failAppend){failAppend=false;throw Error('append acknowledgement lost');}return range;};
      const range={getValues:()=>read(this.values),getValue:()=>read(this.values)[0][0],getFormulas:()=>read(this.formulas),getFormula:()=>read(this.formulas)[0][0],setValues:put,setValue:v=>put([[v]]),clearContent:()=>put(Array.from({length:n},()=>Array(m).fill('')))};return range;
    }
  }
  class File{
    constructor(id,name,parent,folder=false,mime='sheet'){this.id=id;this.name=name;this.parent=parent;this.folder=folder;this.mime=mime;this.access='private';this.owner='asmeohiostate@gmail.com';this.trashed=false;files.set(id,this);}
    getId(){return this.id;} getName(){return this.name;} getMimeType(){return this.mime;} getOwner(){return {getEmail:()=>this.owner};}getSharingAccess(){return this.access;}isTrashed(){return this.trashed;}
    getEditors(){return this.editors||[];}getViewers(){return this.viewers||[];}getParents(){return iter(this.parent?[files.get(this.parent)]:[]);}getUrl(){return `https://drive.google.com/drive/folders/${this.id}`;}
    getSize(){return Buffer.byteLength(this.content);}
    getBlob(){return {getDataAsString:()=>this.content};}
    getFiles(){return iter([...files.values()].filter(f=>f.parent===this.id&&!f.folder&&!f.trashed));}
    setContent(content){writes.push('change backup');this.content=content;return this;}
    createFile(name,content,mime){
      writes.push('create backup');
      const file=new File('backup'+ ++seq,name,this.id,false,mime);
      file.content=content;
      return file;
    }
    getFoldersByName(name){return iter([...files.values()].filter(f=>f.parent===this.id&&f.folder&&f.name===name));}
    getFilesByName(name){return iter([...files.values()].filter(f=>f.parent===this.id&&!f.folder&&f.name===name));}
    createFolder(name){writes.push('create folder');return new File('folder'+ ++seq,name,this.id,true);}
    makeCopy(name,parent){writes.push('copy');const f=new File('copy'+ ++seq,name,parent.id,false,this.mime);
      if(books.has(this.id)){const original=books.get(this.id);books.set(f.id,book(f.id,[...original.sheets.values()].map(s=>{const c=new Sheet(s.name,s.values,s.formulas,s.maxRows);c.protected=s.protected;return c;})));}
      if(forms.has(this.id))forms.set(f.id,form(f.id));
      if(failCopy){failCopy=false;throw Error('copy acknowledgement lost');}return f;
    }
  }
  function book(id,sheets){const b={id,sheets:new Map(sheets.map(s=>[s.name,s])),getId:()=>id,getSheetByName:n=>b.sheets.get(n),getSheets:()=>{const list=[...b.sheets.values()];if(observationDelay>0&&list.some(s=>s.formUrl)){observationDelay--;return list.filter(s=>!s.formUrl);}return list;},insertSheet:name=>{writes.push('archive');const s=new Sheet(name);b.sheets.set(name,s);return s;},getSpreadsheetTimeZone:()=> 'America/New_York',toast:()=>{}};books.set(id,b);return b;}
  function form(id){const f={id,destination:null,accepting:false,responses:[],choices:[],choiceWrites:0,title:'template',getId:()=>id,getResponses:()=>f.responses,deleteAllResponses:()=>{throw Error('Bulk deletion must not be used');},deleteResponse:responseId=>{writes.push('delete form responses');f.responses=f.responses.filter(r=>r.getId()!==responseId);},isAcceptingResponses:()=>f.accepting,setAcceptingResponses:v=>{writes.push('intake');f.accepting=v;},setTitle:v=>{writes.push('title');f.title=v;},getDestinationId:()=>{if(!f.destination)throw Error('Exception: The form currently has no response destination.');return f.destination;},setDestination:(_,dest)=>{writes.push('destination');f.destination=dest;const s=new Sheet('Observed response 8',[clone(ctx.ASME_RESPONSE_HEADERS)]);s.formUrl='form:'+id;books.get(dest).sheets.set(s.name,s);},getPublishedUrl:()=>`https://docs.google.com/forms/d/e/${id}/viewform`,getEditUrl:()=>`https://docs.google.com/forms/d/${id}/edit`,getItems:()=>[{getTitle:()=> 'Event ID',asListItem:()=>({getChoices:()=>f.choices.map(c=>({getValue:()=>c})),setChoiceValues:a=>{f.choiceWrites++;writes.push('choices');f.choices=clone(a);}})}]};forms.set(id,f);return f;}
  const ctx=vm.createContext({console,Date,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)||null,getProperties:()=>Object.fromEntries(props),setProperty:(k,v)=>{props.set(k,v);}})},Session:{getEffectiveUser:()=>({getEmail:()=>actor}),getActiveUser:()=>({getEmail:()=>activeActor})},LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock:()=>{locked=false;}})},DriveApp:{Access:{PRIVATE:'private'},getFolderById:id=>{const f=files.get(id);if(!f?.folder)throw Error('folder missing');return f;},getFileById:id=>{const f=files.get(id);if(!f||f.folder)throw Error('file missing');return f;}},SpreadsheetApp:{ProtectionType:{SHEET:'sheet'},openById:id=>{if(!books.has(id))throw Error('book missing');return books.get(id);},getActiveSpreadsheet:()=>books.get('annual-master'),flush:()=>{}},FormApp:{DestinationType:{SPREADSHEET:'spreadsheet'},ItemType:{LIST:'list'},openById:id=>{if(!forms.has(id))throw Error('form missing');return forms.get(id);},openByUrl:url=>forms.get(url.slice(5))},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(algorithm,text)=>[...createHash(algorithm).update(text).digest()],base64Encode:bytes=>Buffer.from(bytes).toString('base64'),sleep:()=>{},parseDate:(date,tz,pattern)=>{assert.equal(tz,'America/New_York');assert.equal(pattern,'yyyy-MM-dd');return date;}},ScriptApp:{EventType:{ON_EDIT:'onEdit'},getProjectTriggers:()=>triggers,newTrigger:handler=>{let id;const b={forSpreadsheet:ss=>{id=ss.getId();return b;},onEdit:()=>b,create:()=>{writes.push('trigger');const t={getHandlerFunction:()=>handler,getTriggerSourceId:()=>id,getEventType:()=> 'onEdit'};triggers.push(t);return t;}};return b;}}});
  ctx.Utilities.getUuid = randomUUID;
  const folders = id => [...files.values()].filter(f => f.parent === id && f.folder && !f.trashed);
  File.prototype.getFolders = function() { return iter(folders(this.id)); };
  File.prototype.setTrashed = function(value) { writes.push('trash:' + this.id); this.trashed = value; };
  Sheet.prototype.getLastColumn = function() { return Math.max(1, ...this.values.map(row => row?.length || 0), ...this.formulas.map(row => row?.length || 0)); };
  Sheet.prototype.getRangeList = function(addresses) { return {setValue: value => addresses.forEach(a => this.getRange(a).setValue(value))}; };
  const oldGetRange = Sheet.prototype.getRange;
  Sheet.prototype.getRange = function(r, c, n = 1, m = 1) {
    const range = oldGetRange.call(this, r, c, n, m);
    range.getDisplayValues = () => range.getValues().map(row => row.map(value => String(value)));
    range.getA1Notation = () => typeof r === 'string' ? r : String.fromCharCode(64 + c) + r;
    return range;
  };
  const propsFacade = ctx.PropertiesService.getScriptProperties;
  ctx.PropertiesService.getScriptProperties = () => ({...propsFacade(), deleteProperty: key => { props.delete(key); }});
  const triggerBuilder = ctx.ScriptApp.newTrigger;
  ctx.ScriptApp.EventType.CLOCK = 'clock';
  ctx.ScriptApp.deleteTrigger = trigger => { const i = triggers.indexOf(trigger); if (i >= 0) triggers.splice(i, 1); };
  ctx.ScriptApp.newTrigger = handler => {
    const b = triggerBuilder(handler), create = b.create;
    let delay = null;
    b.timeBased = () => b;
    b.after = milliseconds => { delay = milliseconds; return b; };
    b.create = () => {
      const t = create();
      const uid = randomUUID();
      t.getUniqueId = () => uid;
      if (delay !== null) {
        t.getEventType = () => 'clock';
        t.getTriggerSourceId = () => null;
        t.delay = delay;
      }
      return t;
    };
    return b;
  };
  ctx.Utilities.formatDate = date => date.toISOString().slice(0, 10);

  ctx.Utilities.newBlob = text => ({getBytes: () => Buffer.from(text, 'utf8')});
  vm.runInContext(scripts,ctx);
  new File('root','chapter root',null,true);new File('center','Control Center');
  const settings=new Sheet('Hub_Settings_Public',[clone(ctx.ASME_ANNUAL_HEADERS)]);book('center',[settings]);
  const cfg=new Sheet('Config');[['B2','Fall 2027'],['B3','2027-28'],['B5','TESTING'],['B7','Form Responses 1'],['B17','Event ID']].forEach(([a,v])=>cfg.getRange(a).setValue(v));
  const eventHeaders=['event_id','event_name','event_date','term','academic_year','event_type','points','scoring_active','form_open'];
  const events=new Sheet('Events',[eventHeaders,['20270826-001','Welcome',45000,'Fall 2027','2027-28','General Body Meeting',5,true,true],['closed','Closed',45000,'Fall 2027','2027-28','General Body Meeting',5,true,false]]);
  const templateReadme=new Sheet('README', [['Canonical Points Master'],['Start Config and manually install FormEventUpdater; contact maintainer']]);
  templateReadme.getRange('B106').setValue('Restore handleEventsEdit in copied script editor');
  const sourceSheets=[cfg,templateReadme,new Sheet('_Raw_Ingest',[],[[ctx.ASME_RAW_INGEST_FORMULA]]),events,new Sheet('Roster',[],[["=INDEX('_Raw_Ingest'!C:C,ROW())"]]),new Sheet('Point Log',[],[['=INDEX(_Raw_Ingest!K:K,ROW())']]),new Sheet('Website Staging')];
  for(const [k,id]of Object.entries(ctx.ASME_ANNUAL_TEMPLATES)){new File(id,k,null,false,k==='attendanceForm'?'form':'sheet');if(k==='pointsMaster')book(id,sourceSheets);else if(k==='attendanceForm')form(id);else if(k==='budgetTracker')book(id,[new Sheet('Setup & Lists'),new Sheet('Start Here',[['ASME Budget Tracker — TEMPLATE — MAKE A COPY']]),new Sheet('Dashboard',[['ASME Budget Tracker — TEMPLATE — COPY BEFORE SETUP']])]);else book(id,[new Sheet('Config')]);}
  props.set('ANNUAL_PROVISIONER_CONFIG',JSON.stringify({rootFolderId:'root',controlCenterId:'center',engagementGoal:25,workspaceMode:'rehearsal',calendarIcalUrl:'https://example.org/calendar.ics'}));writes.length=0;
  // Model the UI's one-time fresh-execution resume, never generic retries.
  function resumeOnce(call){try{return call();}catch(error){if(error.message!=='Google response tab not uniquely observed yet; retry this same run. No name was guessed.')throw error;return call();}}
  return {setLocked:value=>{locked=value;},delayObservation:n=>{observationDelay=n;},ctx,files,books,forms,props,triggers,writes,settings,Sheet,File,book,form,events,eventHeaders,setActor:v=>{actor=v;},setActiveActor:v=>{activeActor=v;},loseCopy:()=>{failCopy=true;},loseAppend:()=>{failAppend=true;},runOnce:()=>ctx.provisionAnnualYear('2027-2028','Fall 2027'),run:()=>resumeOnce(()=>ctx.provisionAnnualYear('2027-2028','Fall 2027')),runSetup:(...args)=>resumeOnce(()=>ctx.runAnnualSetup(...args)),runKey:()=>{const cfg=JSON.parse(props.get('ANNUAL_PROVISIONER_CONFIG'));return ctx.asmeAnnualRunKey_('2027-2028',cfg.rootFolderId,cfg.controlCenterId);},state:()=>{const cfg=JSON.parse(props.get('ANNUAL_PROVISIONER_CONFIG'));return JSON.parse(props.get(ctx.asmeAnnualRunKey_('2027-2028',cfg.rootFolderId,cfg.controlCenterId)));}};
}
test('actual provisioner creates five private copies, observed pointer, six dates and exact inactive row',()=>{
  const h=harness(),r=h.run(),s=r.receipt;
  assert.equal(r.success,true);assert.equal(h.writes.filter(x=>x==='copy').length,5);assert.equal(h.writes.filter(x=>x==='create folder').length,6);
  assert.match(r.readableReceipt,/Hub_Settings_Public!A2:T2/);assert.match(r.readableReceipt,/Actual response tab: Observed response 8/);
  const master=h.books.get(s.ids.pointsMaster),form=h.forms.get(s.ids.attendanceForm);
  assert.equal(form.accepting,false);assert.equal(master.getSheetByName('Config').getRange('B7').getValue(),'Observed response 8');assert.equal(master.getSheetByName('Config').getRange('B16').getValue(),form.id);
  assert.equal(h.books.get(s.ids.pointsExport).getSheetByName('Config').getRange('B1').getValue(),master.id);assert.equal(h.books.get(s.ids.budgetExport).getSheetByName('Config').getRange('B1').getValue(),s.ids.budgetTracker);
  const budget=h.books.get(s.ids.budgetTracker);
  assert.equal(budget.getSheetByName('Start Here').getRange('A1').getValue(),'ASME Budget Tracker 2027-2028 | Private annual copy');
  assert.equal(budget.getSheetByName('Dashboard').getRange('A1').getValue(),'ASME Budget Tracker 2027-2028 | Private annual copy');
  assert.match(master.getSheetByName('Config').getRange('B8').getValue(),/2027-2028.*TESTING.*review required/);
  assert.equal(h.books.get(h.ctx.ASME_ANNUAL_TEMPLATES.budgetTracker).getSheetByName('Start Here').getRange('A1').getValue(),'ASME Budget Tracker — TEMPLATE — MAKE A COPY');
  const annualReadme=master.getSheetByName('README'),canonicalReadme=h.books.get(h.ctx.ASME_ANNUAL_TEMPLATES.pointsMaster).getSheetByName('README');
  assert.equal(annualReadme.getRange('A1').getValue(),'ASME Points Master 2027-2028 | Private annual copy');
  assert.match(annualReadme.getRange('A2').getValue(),/Hub Transition.*Open event update controls.*Connect automatic event updates.*Check connections/);
  assert.match(annualReadme.getRange('B106').getValue(),/Reopen the saved year.*reconnect/);
  assert.doesNotMatch(annualReadme.getRange('B106').getValue(),/handleEventsEdit|FormEventUpdater|maintainer/);
  assert.equal(canonicalReadme.getRange('A1').getValue(),'Canonical Points Master');assert.match(canonicalReadme.getRange('A2').getValue(),/manually install FormEventUpdater/);assert.match(canonicalReadme.getRange('B106').getValue(),/handleEventsEdit/);
  const setup=h.books.get(s.ids.budgetTracker).getSheetByName('Setup & Lists');assert.deepEqual(['B4','B5','B11','B12','B13','B14'].map(a=>setup.getRange(a).getValue()),['2027-08-01','2028-07-31','2027-08-01','2027-12-31','2028-01-01','2028-05-31']);
  assert.equal(h.settings.values[1].length,20);assert.equal(h.settings.values[1][10],false);assert.equal(h.settings.values[1][11],false);assert.equal(h.triggers.length,0);assert.equal(form.choices[0],'20270826-001 - Welcome');
  const before=h.writes.length,stamp=h.settings.values[1][12],retry=h.run();assert.equal(h.writes.length,before);assert.equal(h.settings.values[1][12],stamp);assert.equal(h.settings.values.length,2);assert.equal(retry.readableReceipt,r.readableReceipt);
});
test('committed copy with lost acknowledgement resumes without duplicate copies',()=>{const h=harness();h.loseCopy();assert.throws(h.run,/acknowledgement/);assert.equal(h.state().pending.key,'pointsMaster');h.run();assert.equal(h.writes.filter(x=>x==='copy').length,5);assert.equal(h.settings.values.length,2);});
test('committed append with lost acknowledgement reconciles exact draft without duplicate row',()=>{const h=harness();h.loseAppend();assert.throws(h.run,/acknowledgement/);const stamp=h.settings.values[1][12];h.run();assert.equal(h.settings.values.length,2);assert.equal(h.settings.values[1][12],stamp);assert.equal(h.triggers.length,0);});
test('unrelated same-name folder cannot be silently adopted',()=>{const h=harness();new h.File('intruder','ASME 2027-2028','root',true);assert.throws(h.run,/not owned by this run/);assert.equal(h.writes.length,0);});
test('configuration changes and changed inactive draft reject before file mutations',()=>{for(const kind of ['goal','row','active']){const h=harness();h.run();h.writes.length=0;if(kind==='goal'){const cfg=JSON.parse(h.props.get(workspaceKey('rehearsal')));cfg.engagementGoal=30;h.props.set(workspaceKey('rehearsal'),JSON.stringify(cfg));}else h.settings.values[1][kind==='row'?6:10]=kind==='row'?'https://wrong.example':'TRUE';assert.throws(h.run,/configuration changed|no longer matches|active\/current/);assert.equal(h.writes.length,0);}});
test('separately saved Practice and Real workspaces keep independent same-year runs and settings',()=>{
  const h=harness(),year='2027-2028',practice=h.run().receipt,practiceKey=h.runKey();
  new h.File('production-root','production root',null,true);new h.File('production-center','production center');
  h.book('production-center',[new h.Sheet('Hub_Settings_Public',[clone(h.ctx.ASME_ANNUAL_HEADERS)])]);
  const config=JSON.parse(h.props.get(workspaceKey('rehearsal')));
  h.ctx.saveAnnualSetupConfig({...config,rootFolderId:'production-root',controlCenterId:'production-center',engagementGoal:45,workspaceMode:'production'});
  const realConfig=h.ctx.getAnnualSetupConfig(year,'production'),practiceConfig=h.ctx.getAnnualSetupConfig(year,'rehearsal');
  assert.equal(realConfig.engagementGoal,45);assert.equal(practiceConfig.engagementGoal,25);
  const production=h.runSetup(year,{...realConfig,mode:'production'});
  assert.notEqual(production.runKey,practiceKey);assert.notEqual(production.fileIds.pointsMaster,practice.ids.pointsMaster);
  assert.equal(h.settings.values.length,2);assert.equal(h.books.get('production-center').getSheetByName('Hub_Settings_Public').values.length,2);
  const before=h.writes.length;
  for(const [mode,key,id] of [['rehearsal',practiceKey,practice.ids.pointsMaster],['production',production.runKey,production.fileIds.pointsMaster]]){
    const view=h.ctx.getAnnualSetupConfig(year,mode);
    assert.equal(view.runKey,key);assert.equal(view.fileIds.pointsMaster,id);
    assert.equal(h.runSetup(year,{...view,mode}).runKey,key);
  }
  assert.equal(h.writes.length,before);
  assert.throws(()=>h.ctx.getAnnualSetupConfig(year),/Choose Real handoff or Practice/);
  assert.throws(h.run,/Choose Real handoff or Practice/);
  assert.equal(h.ctx.provisionReviewedAnnualYear(year,'production').receipt.runKey,production.runKey);
});

test('a classified legacy setting migrates to its matching slot and preserves the old run key',()=>{
  for(const mode of ['production','rehearsal']){
    const h=harness(),year='2027-2028',key=workspaceKey(mode),legacyKey='ANNUAL_PROVISIONER_CONFIG';
    const cfg=JSON.parse(h.props.get(legacyKey));cfg.workspaceMode=mode;h.props.set(legacyKey,JSON.stringify(cfg));
    const receipt=h.run().receipt,saved=h.props.get(receipt.runKey);h.props.delete(key);h.writes.length=0;
    const otherMode=mode==='production'?'rehearsal':'production',empty=h.ctx.getAnnualSetupConfig(year,otherMode);
    assert.equal(empty.workspaceMode,'');assert.equal(empty.rootFolderId,'');assert.equal(empty.runKey,'');assert.equal(empty.fileIds,undefined);
    assert.equal(h.props.get(key),h.props.get(legacyKey));assert.equal(h.props.has(workspaceKey(otherMode)),false);
    const view=h.ctx.getAnnualSetupConfig(year,mode);
    assert.equal(view.runKey,receipt.runKey);assert.equal(view.fileIds.pointsMaster,receipt.ids.pointsMaster);
    assert.equal(h.props.get(receipt.runKey),saved);assert.equal(h.writes.length,0);
  }
});

test('changing one workspace preserves the other and guards stale changes in the same workspace',()=>{
  const h=harness(),year='2027-2028';
  new h.File('newroot','New root',null,true);new h.File('newcenter','New center');
  h.book('newcenter',[new h.Sheet('Hub_Settings_Public',[clone(h.ctx.ASME_ANNUAL_HEADERS)])]);
  const real=h.ctx.getAnnualSetupConfig(year,'production'),practice=h.ctx.getAnnualSetupConfig(year,'rehearsal');
  const save={...real,expectedConfigRevision:real.configRevision,workspaceMode:'production',rootFolderId:'newroot',controlCenterId:'newcenter',engagementGoal:44};
  h.ctx.saveAnnualSetupConfig(save);h.ctx.saveAnnualSetupConfig(save);
  assert.throws(()=>h.ctx.saveAnnualSetupConfig({...save,engagementGoal:50}),/Someone changed this workspace/);
  assert.equal(h.ctx.getAnnualSetupConfig(year,'production').defaultEngagementGoal,44);
  h.ctx.saveAnnualSetupConfig({...practice,expectedConfigRevision:practice.configRevision,engagementGoal:27});
  assert.equal(h.ctx.getAnnualSetupConfig(year,'rehearsal').defaultEngagementGoal,27);
  assert.equal(h.ctx.getAnnualSetupConfig(year,'production').defaultEngagementGoal,44);
  assert.equal(h.writes.length,0);
});
test('legacy year-only state migrates only when its full plan matches the chosen workspace',()=>{
  for(const matching of [true,false]){
    const h=harness(),receipt=h.run().receipt,key=h.runKey();
    h.props.delete(key);const legacy=clone(receipt);delete legacy.runKey;
    if(!matching)legacy.plan.rootFolderId='other-root';
    h.props.set('ASME_SIMPLE_ANNUAL_2027-2028',JSON.stringify(legacy));h.writes.length=0;
    if(matching){assert.equal(h.run().receipt.ids.pointsMaster,receipt.ids.pointsMaster);assert.equal(h.state().runKey,key);}
    else assert.throws(h.run,/outside this resumable run/);
    assert.equal(h.writes.length,0);assert.equal(h.props.get('ASME_SIMPLE_ANNUAL_2027-2028'),JSON.stringify(legacy));
  }
});
test('completed retries refuse changed wiring, dates or live/intake state without file writes',()=>{
  for(const kind of ['live','term','year','response','formId','intake','destination','responseLink','headers','proxy','pointsExport','budgetExport','budgetDate']){
    const h=harness(),state=h.run().receipt,master=h.books.get(state.ids.pointsMaster),form=h.forms.get(state.ids.attendanceForm),config=master.getSheetByName('Config');
    const changed={live:['B5','LIVE'],term:['B2','Fall 2028'],year:['B3','2028-29'],response:['B7','Wrong tab'],formId:['B16','wrong-form']}[kind];
    if(changed)config.getRange(changed[0]).setValue(changed[1]);
    if(kind==='intake')form.accepting=true;
    if(kind==='destination')form.destination='another-workbook';
    if(kind==='responseLink')master.getSheetByName(state.responseTab).formUrl=null;
    if(kind==='headers')master.getSheetByName(state.responseTab).values[0][0]='Wrong timestamp';
    if(kind==='proxy')master.getSheetByName('_Raw_Ingest').formulas[0][0]='=1';
    if(kind==='pointsExport'||kind==='budgetExport')h.books.get(state.ids[kind]).getSheetByName('Config').getRange('B1').setValue('wrong-source');
    if(kind==='budgetDate')h.books.get(state.ids.budgetTracker).getSheetByName('Setup & Lists').getRange('B4').setValue('2028-08-01');
    h.writes.length=0;assert.throws(h.run,/Completed annual/,kind);assert.equal(h.writes.length,0,kind);
    if(kind==='live')assert.equal(config.getRange('B5').getValue(),'LIVE');
    if(kind==='intake')assert.equal(form.accepting,true);
  }
});
test('a deleted completed settings row cannot reset a live copy or recreate its draft',()=>{
  const h=harness(),state=h.run().receipt,config=h.books.get(state.ids.pointsMaster).getSheetByName('Config');
  h.settings.values.length=1;config.getRange('B5').setValue('LIVE');h.writes.length=0;
  assert.throws(h.run,/Completed annual draft row is missing/);assert.equal(h.writes.length,0);
  assert.equal(config.getRange('B5').getValue(),'LIVE');assert.equal(h.settings.values.length,1);
});
test('completed retry compares native budget Date values without rewriting dates',()=>{
  const h=harness();h.ctx.Utilities.parseDate=date=>new Date(date+'T04:00:00Z');
  const state=h.run().receipt,budget=h.books.get(state.ids.budgetTracker),before=h.writes.length;
  assert.equal(h.run().success,true);assert.equal(h.writes.length,before);
  budget.getSheetByName('Setup & Lists').getRange('B4').setValue(new Date('2027-08-02T04:00:00Z'));h.writes.length=0;
  assert.throws(h.run,/budget dates changed/);assert.equal(h.writes.length,0);
});
test('saved copy identity cannot point at a canonical source or moved copy',()=>{for(const kind of ['source','parent']){const h=harness();h.loseCopy();assert.throws(h.run);const s=h.state();if(kind==='source')s.ids.pointsMaster=h.ctx.ASME_ANNUAL_TEMPLATES.pointsMaster;else{const copied=[...h.files.values()].find(f=>f.name==='2027-2028 Points Master');s.ids.pointsMaster=copied.id;copied.parent='root';}h.props.set(h.runKey(),JSON.stringify(s));h.writes.length=0;assert.throws(h.run,/source or control|identity changed/);assert.equal(h.writes.length,0);}});
test('chapter account binding and strict annual year/goal validation',()=>{const h=harness();h.setActor('personal@example.com');assert.throws(h.run,/chapter/);assert.equal(h.writes.length,0);assert.equal(h.ctx.asmeAnnualYear_('2100-2101','Fall 2100').short,'2100-01');assert.equal(h.ctx.asmeAnnualYear_('2199-2200','Fall 2199').end,2200);for(const [y,t]of [['2027-2029','Fall 2027'],['2027-2028','Fall 2028'],['2200-2201','Fall 2200']])assert.throws(()=>h.ctx.asmeAnnualYear_(y,t));assert.throws(()=>h.ctx.asmeAnnualDraftRow_('2027-2028',0,{},'', 'stamp'),/positive/);});
test('events exact headers, eligibility, duplicate IDs and empty placeholders',()=>{const h=harness();assert.deepEqual(clone(h.ctx.asmeEventChoices_(h.events.values)),['20270826-001 - Welcome']);const duplicate=clone(h.events.values);duplicate.push(duplicate[1]);assert.throws(()=>h.ctx.asmeEventChoices_(duplicate),/Duplicate/);const bad=clone(h.events.values);bad[0][0]='wrong';assert.throws(()=>h.ctx.asmeEventChoices_(bad),/headers/);h.run();const master=h.books.get(h.state().ids.pointsMaster),form=h.forms.get(h.state().ids.attendanceForm);master.getSheetByName('Events').values=[h.eventHeaders];h.ctx.asmeSyncEvents_(master);assert.deepEqual(form.choices,['No events currently open for attendance']);const before=form.choiceWrites;h.ctx.asmeSyncEvents_(master);assert.equal(form.choiceWrites,before);assert.equal(form.accepting,false);});
test('event sync refuses mismatched destinations, duplicate questions and source templates',()=>{const h=harness();h.run();const master=h.books.get(h.state().ids.pointsMaster),form=h.forms.get(h.state().ids.attendanceForm),before=form.choiceWrites;form.destination='other';assert.throws(()=>h.ctx.asmeSyncEvents_(master),/destination/);assert.equal(form.choiceWrites,before);form.destination=master.id;const original=form.getItems;form.getItems=()=>[...original(),...original()];assert.throws(()=>h.ctx.asmeSyncEvents_(master),/Exactly one/);assert.throws(()=>h.ctx.asmeSyncEvents_(h.books.get(h.ctx.ASME_ANNUAL_TEMPLATES.pointsMaster)),/canonical/);});
test('edit handler ignores unrelated changes and trigger validation rejects wrong types',()=>{const h=harness();h.run();const master=h.books.get(h.state().ids.pointsMaster);h.ctx.asmeEnsureEventTrigger_(master);h.writes.length=0;h.ctx.asmeEventsEdited({source:master,range:{getSheet:()=>master.getSheetByName('Config'),getRow:()=>2,getNumRows:()=>1,getColumn:()=>1}});assert.equal(h.writes.length,0);h.triggers[0].getEventType=()=> 'onChange';assert.throws(()=>h.ctx.asmeEnsureEventTrigger_(master),/Unexpected/);h.triggers[0].getEventType=()=> 'onEdit';h.ctx.asmeEnsureEventTrigger_(master);assert.equal(h.triggers.length,1);});
test('preflight accepts native quoted/unquoted proxy refs but leaves actual scoring manual',()=>{const h=harness();h.run();const master=h.books.get(h.state().ids.pointsMaster),before=h.writes.length,report=clone(h.ctx.asmeSanityReport_(master));assert.equal(report.filter(r=>!r.manual).every(r=>r.pass),true,JSON.stringify(report));assert.equal(report.at(-1).manual,true);assert.equal(report.at(-1).pass,false);assert.equal(h.writes.length,before);});
test('preflight detects warning-only protection, renamed response refs, public output and open intake',()=>{const h=harness();h.run();const master=h.books.get(h.state().ids.pointsMaster),form=h.forms.get(h.state().ids.attendanceForm);master.getSheetByName('_Raw_Ingest').protected='warning';master.getSheetByName('Roster').formulas[0].push("=INDEX('Observed response 8'!C:C,2)");master.getSheetByName('Website Staging').values=[[],['Private person']];form.accepting=true;const failures=clone(h.ctx.asmeSanityReport_(master)).filter(r=>!r.pass).map(r=>r.test);for(const label of ['Protected raw proxy uses exact Config pointer','Roster and Point Log use only stable proxy references','Public member output suppressed','Form intake closed for pre-flight'])assert.ok(failures.includes(label));});

test('private access cannot hide explicitly shared external viewers',()=>{const h=harness();h.files.get('root').viewers=[{getEmail:()=> 'external@example.com'}];assert.throws(h.run,/private chapter-owned/);assert.equal(h.writes.length,0);});
test('a trashed Control Center gives restore guidance and resumes the same files after restoration',()=>{
  const h=harness(),first=h.run().receipt,saved=h.props.get(h.runKey()),center=h.files.get('center');
  h.writes.length=0;center.trashed=true;
  assert.throws(h.run,/Control Center is in Google Drive Trash.*Restore that same Control Center.*same year/s);
  assert.equal(h.writes.length,0);
  const rejected=h.state();assert.match(rejected.lastError,/Google Drive Trash/);delete rejected.lastError;
  assert.deepEqual(rejected,JSON.parse(saved));
  center.trashed=false;
  assert.deepEqual(clone(h.run().receipt.ids),clone(first.ids));assert.equal(h.writes.length,0);
});
test('a Control Center owned by another account still rejects without writes',()=>{
  const h=harness();h.files.get('center').owner='personal@example.com';
  assert.throws(h.run,/Control Center must be chapter-owned/);assert.equal(h.writes.length,0);
});
test('trashed annual root and copied files name the resource to restore without making replacements',()=>{
  for(const resource of ['root','pointsMaster']){
    const h=harness(),first=h.run().receipt,file=h.files.get(resource==='root'?'root':first.ids[resource]);
    h.writes.length=0;file.trashed=true;
    assert.throws(h.run,error=>error.message.includes('Google Drive Trash: '+file.getName())&&/Restore that same file\/folder.*same year/s.test(error.message));
    assert.equal(h.writes.length,0);
    file.trashed=false;
    assert.deepEqual(clone(h.run().receipt.ids),clone(first.ids));assert.equal(h.writes.length,0);
  }
});
test('copied response schema failure prevents Config updates and settings append',()=>{const h=harness();h.loseCopy();assert.throws(h.run);// Alter the copied Form link result before setup can update Config.
  const source=h.files.get(h.ctx.ASME_ANNUAL_TEMPLATES.attendanceForm),copy=source.makeCopy.bind(source);source.makeCopy=(...args)=>{const f=copy(...args),form=h.forms.get(f.id),link=form.setDestination;form.setDestination=(...a)=>{link(...a);const sheet=h.books.get(a[1]).getSheetByName('Observed response 8');sheet.values[0][0]='Wrong';};return f;};
  assert.throws(h.run,/exact twelve headers/);const state=h.state(),config=h.books.get(state.ids.pointsMaster).getSheetByName('Config');assert.equal(config.getRange('B7').getValue(),'Form Responses 1');assert.equal(h.settings.values.length,1);});
test('preflight cannot certify an unrelated lookalike response tab',()=>{const h=harness();h.run();const master=h.books.get(h.state().ids.pointsMaster);master.getSheetByName('Observed response 8').formUrl=null;const result=clone(h.ctx.asmeSanityReport_(master)).find(r=>r.test==='Response tab and exact twelve headers');assert.equal(result.pass,false);});
test('failed event sync releases manual lock and leaves trigger uninstalled',()=>{const h=harness();const master=h.book('annual-master',[new h.Sheet('Config'),h.events]);master.getSheetByName('Config').getRange('B16').setValue('wrong');master.getSheetByName('Config').getRange('B17').setValue('Event ID');assert.throws(()=>h.ctx.installEventSyncTrigger(),/form missing/);assert.equal(h.triggers.length,0);const f=h.form('wrong');f.destination='annual-master';assert.equal(h.ctx.installEventSyncTrigger().events,1);assert.equal(h.triggers.length,1);h.ctx.installEventSyncTrigger();assert.equal(h.triggers.length,1);});

test('malformed saved receipt rejects without creating copies',()=>{const h=harness();h.loseCopy();assert.throws(h.run);const s=h.state();s.ids='corrupt';h.props.set(h.runKey(),JSON.stringify(s));h.writes.length=0;assert.throws(h.run,/saved receipt is invalid/);assert.equal(h.writes.length,0);});

test('closed-row duplicate IDs and string checkbox values cannot silently corrupt dropdown eligibility',()=>{const h=harness(),rows=clone(h.events.values);rows.push([...rows[1].slice(0,7),false,false]);assert.throws(()=>h.ctx.asmeEventChoices_(rows),/Duplicate event ID/);const invalid=clone(h.events.values);invalid[1][7]='TRUE';assert.throws(()=>h.ctx.asmeEventChoices_(invalid),/boolean checkboxes/);});

test('one-argument UI route and fixed editor entry require no per-year target property',()=>{const h=harness();assert.equal(h.props.has('ANNUAL_PROVISIONER_TARGET'),false);assert.throws(()=>h.ctx.provision2027_2028(),error=>error.message==='Google response tab not uniquely observed yet; retry this same run. No name was guessed.');assert.equal(h.ctx.provision2027_2028().success,true);assert.equal(h.ctx.provisionReviewedAnnualYear('2027-2028').success,true);assert.throws(()=>h.ctx.provisionReviewedAnnualYear('2027-2029'),/consecutive/);assert.equal(h.settings.values.length,2);});

test('execute-as-owner invocation still refuses another active account or unknown active identity',()=>{for(const account of ['personal@example.com','']){const h=harness();h.setActiveActor(account);assert.throws(()=>h.ctx.provisionReviewedAnnualYear('2027-2028'),/chapter/);assert.equal(h.writes.length,0);}});

test('setup screen saves validated chapter links without editing properties manually',()=>{
  const h=harness();
  const cfg=h.ctx.saveAnnualSetupConfig({rootFolderId:'https://drive.google.com/drive/folders/root?usp=sharing',controlCenterId:'https://docs.google.com/spreadsheets/d/center/edit',engagementGoal:'25',workspaceMode:'rehearsal',calendarIcalUrl:'https://example.org/calendar.ics'});
  assert.equal(cfg.rootFolderId,'root');assert.equal(cfg.controlCenterId,'center');assert.equal(cfg.engagementGoal,25);
  assert.equal(h.ctx.getAnnualSetupConfig().rootFolderId,'root');
  const r=h.runSetup('2027-2028',{engagementGoal:25,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'});assert.equal(r.success,true);assert.equal(Object.keys(r.links).length,5);assert.match(r.readableReceipt,/inactive|FALSE/);
  const before=h.writes.length;h.runSetup('2027-2028',{engagementGoal:25,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'});assert.equal(h.writes.length,before);
});
test('setup screen rejects wrong account, invalid goal, resource links and headers before saving',()=>{
  const h=harness(),valid={rootFolderId:'root',controlCenterId:'center',engagementGoal:25,workspaceMode:'rehearsal'},before=h.props.get('ANNUAL_PROVISIONER_CONFIG');
  for(const delta of [{engagementGoal:0},{engagementGoal:1.5},{rootFolderId:'https://evil.example/root'},{calendarIcalUrl:'http://example.org/feed'},{rootFolderId:h.ctx.ASME_ANNUAL_TEMPLATES.pointsMaster}])assert.throws(()=>h.ctx.saveAnnualSetupConfig({...valid,...delta}));
  h.settings.values[0][0]='wrong';assert.throws(()=>h.ctx.saveAnnualSetupConfig(valid),/headers/);
  h.setActiveActor('someone@example.com');assert.throws(()=>h.ctx.getAnnualSetupConfig(),/chapter/);assert.throws(()=>h.runSetup('2027-2028',{engagementGoal:25,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'}),/chapter/);
  assert.equal(h.props.get('ANNUAL_PROVISIONER_CONFIG'),before);assert.equal(h.writes.length,0);
});
function cleanupFixture(){
  const h=harness();h.run();const ids=h.state().ids,master=h.books.get(ids.pointsMaster),form=h.forms.get(ids.attendanceForm),raw=master.getSheetByName('Observed response 8');
  master.getSheetByName('Events').values=[h.eventHeaders,['MOCK-FALL','MOCK welcome',45000,'Fall 2027','2027-28','General Body Meeting',5,true,false]];
  raw.values.push(['timestamp','fictional@example.com','test.9001','Yes','Test','Student','1','Engineering','Initials','', 'MOCK-FALL - MOCK welcome','']);
  form.responses=[{getId:()=> 'response1',getTimestamp:()=>new Date('2027-08-26T12:00:00Z'),getRespondentEmail:()=> 'fictional@example.com',getItemResponses:()=>[{getItem:()=>({getId:()=>11,getTitle:()=> 'Event ID'}),getResponse:()=> 'MOCK-FALL - MOCK welcome'}]}];
  function preview(){const p=h.ctx.asmeTestCleanupPlan_(master);return JSON.stringify({formId:p.formId,responseName:p.responseName,raw:p.raw,formRecords:p.formRecords});}
  h.writes.length=0;return {...h,master,form,raw,preview};
}
test('Clear Test Data archives and verifies both stores, preserves formulas and is repeatable',()=>{
  const h=cleanupFixture(),roster=clone(h.master.getSheetByName('Roster').formulas),result=h.ctx.asmeClearTestData_(h.master,h.preview());
  assert.equal(result.rows,1);assert.equal(result.responses,1);assert.equal(h.form.responses.length,0);assert.equal(h.raw.getLastRow(),1);assert.deepEqual(h.raw.values[0],clone(h.ctx.ASME_RESPONSE_HEADERS));
  assert.deepEqual(h.master.getSheetByName('Roster').formulas,roster);assert.equal(h.master.getSheetByName('Config').getRange('B5').getValue(),'TESTING');assert.equal(h.form.accepting,false);
  const archive=h.master.getSheetByName(result.archive);assert.ok(archive.values.some(r=>r[0]==='form_response'&&JSON.parse(r[1]).id==='response1'));assert.ok(archive.values.some(r=>r[0]==='sheet_row'&&JSON.parse(r[1]).values[2]==='test.9001'));
  assert.ok(h.writes.indexOf('archive')<h.writes.indexOf('delete form responses'));
  h.writes.length=0;const again=h.ctx.asmeClearTestData_(h.master,h.preview());assert.equal(again.archive,null);assert.equal(h.writes.length,0);
});
test('cleanup refuses LIVE, open intake/events, unmarked attendance, formulas and stale preview',()=>{
  for(const kind of ['live','intake','event','raw','form','formula','changed']){
    const h=cleanupFixture(),preview=h.preview();
    if(kind==='live')h.master.getSheetByName('Config').values[4][1]='LIVE';
    if(kind==='intake')h.form.accepting=true;
    if(kind==='event')h.master.getSheetByName('Events').values[1][8]=true;
    if(kind==='raw')h.raw.values[1][10]='Real meeting';
    if(kind==='form')h.form.responses[0].getItemResponses=()=>[{getItem:()=>({getId:()=>11,getTitle:()=> 'Event ID'}),getResponse:()=> 'Real meeting'}];
    if(kind==='formula')h.raw.formulas[1]=['=1'];
    if(kind==='changed')h.raw.values[1][11]='changed after preview';
    assert.throws(()=>h.ctx.asmeClearTestData_(h.master,preview));assert.equal(h.form.responses.length,1);assert.equal(h.raw.getLastRow(),2);assert.equal(h.writes.length,0);
  }
});
test('cleanup preserves originals if backup readback fails',()=>{
  const h=cleanupFixture(),insert=h.master.insertSheet;h.master.insertSheet=name=>{const sheet=insert(name),range=sheet.getRange.bind(sheet);sheet.getRange=(...args)=>{const r=range(...args);r.getValues=()=>[['corrupt backup']];return r;};return sheet;};
  assert.throws(()=>h.ctx.asmeClearTestData_(h.master,h.preview()),/Backup verification failed/);assert.equal(h.form.responses.length,1);assert.equal(h.raw.getLastRow(),2);assert.ok(!h.writes.includes('delete form responses'));
});
test('cleanup preserves an unseen Form response committed during reviewed ID deletion',()=>{
  const h=cleanupFixture(),preview=h.preview(),original=h.form.responses[0],remove=h.form.deleteResponse,deleted=[];
  h.form.deleteResponse=id=>{deleted.push(id);remove(id);h.form.responses.push({...original,getId:()=> 'late-response'});};
  assert.throws(()=>h.ctx.asmeClearTestData_(h.master,preview),/Attendance changed during Form cleanup/);
  assert.deepEqual(deleted,['response1']);assert.equal(h.form.responses[0].getId(),'late-response');
  assert.equal(h.raw.getLastRow(),2);assert.equal(h.raw.values[1][2],'test.9001');
});
test('cleanup rechecks raw rows and safe bindings after Form deletion before clearing the sheet',()=>{
  for(const kind of ['row','live','intake','destination']){
    const h=cleanupFixture(),preview=h.preview(),remove=h.form.deleteResponse;
    h.form.deleteResponse=id=>{remove(id);
      if(kind==='row')h.raw.values[1][11]='changed during deletion';
      if(kind==='live')h.master.getSheetByName('Config').getRange('B5').setValue('LIVE');
      if(kind==='intake')h.form.accepting=true;
      if(kind==='destination')h.form.destination='other-workbook';
    };
    assert.throws(()=>h.ctx.asmeClearTestData_(h.master,preview));
    assert.equal(h.raw.getLastRow(),2,kind);assert.equal(h.raw.values[1][2],'test.9001',kind);
    assert.ok([...h.master.sheets.keys()].some(name=>name.startsWith('_Test_Backup_')),kind);
  }
});
test('canceling cleanup confirmation changes neither store',()=>{
  const h=cleanupFixture();h.ctx.SpreadsheetApp.getActiveSpreadsheet=()=>h.master;h.ctx.SpreadsheetApp.getUi=()=>({Button:{YES:'yes'},ButtonSet:{YES_NO:'yesno'},alert:()=> 'no'});
  assert.equal(h.ctx.clearTestData().cleared,false);assert.equal(h.writes.length,0);assert.equal(h.form.responses.length,1);
});

test('empty cleanup reports both zero counts without confirmation, archives or writes',()=>{
  const h=cleanupFixture();h.raw.values.length=1;h.form.responses=[];
  const notices=[];h.master.toast=(...args)=>notices.push(args);
  h.ctx.SpreadsheetApp.getActiveSpreadsheet=()=>h.master;
  h.ctx.SpreadsheetApp.getUi=()=>{throw Error('Empty cleanup must not request confirmation');};
  const before=clone([...h.master.sheets.keys()]);
  const result=h.ctx.clearTestData();
  assert.deepEqual(clone(result),{cleared:true,rows:0,responses:0,archive:null});
  assert.equal(notices.length,1);assert.match(notices[0][0],/0 response-sheet rows and 0 Form responses/);
  assert.match(notices[0][0],/No backup was created or data changed/);
  assert.deepEqual([...h.master.sheets.keys()],before);assert.equal(h.writes.length,0);
});

test('empty cleanup still refuses unsafe mode, intake, events, binding and account before reporting success',()=>{
  for(const kind of ['live','intake','event','destination','responseLink','account']){
    const h=cleanupFixture();h.raw.values.length=1;h.form.responses=[];
    h.ctx.SpreadsheetApp.getActiveSpreadsheet=()=>h.master;
    h.ctx.SpreadsheetApp.getUi=()=>{throw Error('No confirmation expected');};
    h.master.toast=()=>assert.fail('Unsafe cleanup must not report no data');
    if(kind==='live')h.master.getSheetByName('Config').values[4][1]='LIVE';
    if(kind==='intake')h.form.accepting=true;
    if(kind==='event')h.master.getSheetByName('Events').values[1][8]=true;
    if(kind==='destination')h.form.destination='another-workbook';
    if(kind==='responseLink')h.raw.formUrl=null;
    if(kind==='account')h.setActor('someone@example.com');
    assert.throws(()=>h.ctx.clearTestData(),/TESTING|Close Form|form_open|annual copy|chapter/,kind);
    assert.equal(h.writes.length,0,kind);
  }
});

test('cleanup with data in either store still requires confirmation and changes nothing when canceled',()=>{
  for(const kind of ['sheet','form','both']){
    const h=cleanupFixture();if(kind==='sheet')h.form.responses=[];if(kind==='form')h.raw.values.length=1;
    const previews=[];h.ctx.SpreadsheetApp.getActiveSpreadsheet=()=>h.master;
    h.ctx.SpreadsheetApp.getUi=()=>({Button:{YES:'yes'},ButtonSet:{YES_NO:'yesno'},alert:(...args)=>{previews.push(args);return 'no';}});
    assert.equal(h.ctx.clearTestData().cleared,false);assert.equal(previews.length,1);
    assert.match(previews[0][1],new RegExp('Archive and remove '+(kind==='form'?0:1)+' response-sheet rows and '+(kind==='sheet'?0:1)+' Form responses'));
    assert.equal(h.writes.length,0);assert.equal(h.raw.getLastRow(),kind==='form'?1:2);assert.equal(h.form.responses.length,kind==='sheet'?0:1);
  }
});

test('confirmed nonempty menu cleanup still archives both stores and reports the backup',()=>{
  const h=cleanupFixture(),notices=[];h.master.toast=(...args)=>notices.push(args);
  h.ctx.SpreadsheetApp.getActiveSpreadsheet=()=>h.master;
  h.ctx.SpreadsheetApp.getUi=()=>({Button:{YES:'yes'},ButtonSet:{YES_NO:'yesno'},alert:()=> 'yes'});
  const result=h.ctx.clearTestData();
  assert.equal(result.rows,1);assert.equal(result.responses,1);assert.ok(h.master.getSheetByName(result.archive));
  assert.equal(h.form.responses.length,0);assert.equal(h.raw.getLastRow(),1);
  assert.equal(notices.length,1);assert.equal(notices[0][0],'Test attendance cleared. Backup: '+result.archive);
});

test('annual questions use a per-year goal, preserve saved chapter defaults and resume with saved goal',()=>{
 const h=harness(),before=h.props.get('ANNUAL_PROVISIONER_CONFIG');
 const r=h.runSetup('2027-2028',{engagementGoal:'50',mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'});
 assert.equal(r.receipt,undefined);assert.equal(JSON.parse(r.hubHandoff).year,'2027-2028');assert.equal(Object.keys(JSON.parse(r.hubHandoff).links).length,7);
 assert.match(JSON.parse(r.hubHandoff).mock.controlCenterUrl,/center/);
 assert.equal(h.state().plan.engagementGoal,50);assert.equal(h.props.get('ANNUAL_PROVISIONER_CONFIG'),before);
 assert.equal(h.ctx.getAnnualSetupConfig('2027-2028').engagementGoal,50);assert.equal(h.ctx.getAnnualSetupConfig('2027-2028').existing,true);
 const writes=h.writes.length;h.runSetup('2027-2028',{engagementGoal:50,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'});assert.equal(h.writes.length,writes);
 assert.throws(()=>h.runSetup('2027-2028',{engagementGoal:51,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'}),/configuration changed/);assert.equal(h.writes.length,writes);
});

test('goal suggestion reads last year without copying old annual destinations or approving the goal',()=>{
 const h=harness();const previous=Array(20).fill('');previous[0]='2026-2027';previous[2]=65;previous[3]='old-export';h.settings.values.push(previous);
 const before=h.props.get('ANNUAL_PROVISIONER_CONFIG'),view=h.ctx.getAnnualSetupConfig('2027-2028');
 assert.equal(view.engagementGoal,65);assert.equal(view.defaultEngagementGoal,25);assert.match(view.goalSource,/2026-2027/);assert.equal(view.existing,false);assert.equal(h.writes.length,0);assert.equal(h.props.get('ANNUAL_PROVISIONER_CONFIG'),before);
 const result=h.runSetup('2027-2028',{engagementGoal:70,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'});assert.notEqual(result.links.pointsExport,'old-export');assert.equal(h.state().plan.engagementGoal,70);
});

test('real handoff cannot silently reuse Practice or unconfirmed workspace; invalid goal writes nothing',()=>{
 for(const answers of [{engagementGoal:25,mode:'production',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'},{engagementGoal:0,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'},{engagementGoal:1.5,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'}]){
  const h=harness();assert.throws(()=>h.runSetup('2027-2028',answers));assert.equal(h.writes.length,0);
 }
 const h=harness();const cfg=JSON.parse(h.props.get('ANNUAL_PROVISIONER_CONFIG'));delete cfg.workspaceMode;h.props.set('ANNUAL_PROVISIONER_CONFIG',JSON.stringify(cfg));
 assert.throws(()=>h.runSetup('2027-2028',{engagementGoal:25,mode:'rehearsal',rootFolderId:'root',controlCenterId:'center',configRevision:'["root","center","rehearsal","https://example.org/calendar.ics",25]'}),/confirm/);assert.equal(h.writes.length,0);
});

test('workspace purpose is immutable and stored on created runs',()=>{
 const h=harness(),cfg=h.ctx.getAnnualSetupConfig();h.runSetup('2027-2028',{...cfg,mode:'rehearsal'});
 assert.equal(h.state().workspaceMode,'rehearsal');const writes=h.writes.length;
 assert.throws(()=>h.ctx.saveAnnualSetupConfig({...cfg,workspaceMode:'production'}),/separate folder and settings sheet/);assert.equal(h.writes.length,writes);
 // Even external property changes cannot reclassify the previously created files.
 h.props.set(workspaceKey('production'),JSON.stringify({...JSON.parse(h.props.get(workspaceKey('rehearsal'))),workspaceMode:'production'}));
 const changed=h.ctx.getAnnualSetupConfig('2027-2028','production');assert.throws(()=>h.runSetup('2027-2028',{...changed,mode:'production'}),/Existing files/);assert.equal(h.writes.length,writes);
});

test('stale page refuses changed workspace or calendar before writing files',()=>{
 for(const change of [{rootFolderId:'other-root'},{calendarIcalUrl:'https://example.org/new.ics'}]) {
  const h=harness(),shown=h.ctx.getAnnualSetupConfig();h.props.set(workspaceKey('rehearsal'),JSON.stringify({...JSON.parse(h.props.get(workspaceKey('rehearsal'))),...change}));
  assert.throws(()=>h.runSetup('2027-2028',{...shown,mode:'rehearsal'}),/confirm/);assert.equal(h.writes.length,0);
 }
});

test('old workspace with existing unclassified files cannot be relabeled real',()=>{
 const h=harness(),year='2027-2028';h.run();const cfg=JSON.parse(h.props.get('ANNUAL_PROVISIONER_CONFIG')),saved=h.state();
 delete cfg.workspaceMode;delete saved.workspaceMode;h.props.set('ANNUAL_PROVISIONER_CONFIG',JSON.stringify(cfg));h.props.set(h.runKey(),JSON.stringify(saved));h.props.delete(workspaceKey('rehearsal'));
 for(const mode of ['production','rehearsal'])assert.equal(h.ctx.getAnnualSetupConfig(year,mode).rootFolderId,'');
 assert.throws(()=>h.ctx.saveAnnualSetupConfig({...cfg,workspaceMode:'production'}),/unconfirmed workspace/);
 h.ctx.saveAnnualSetupConfig({...cfg,workspaceMode:'rehearsal'});assert.equal(h.ctx.getAnnualSetupConfig(year,'rehearsal').runKey,saved.runKey);
});

test('Real and Practice cannot share either root or settings sheet even after changing current config',()=>{
 const h=harness();h.runSetup('2027-2028',{...h.ctx.getAnnualSetupConfig(),mode:'rehearsal'});
 new h.File('newroot','New root',null,true);new h.File('newcenter','New center',null);h.book('newcenter',[new h.Sheet('Hub_Settings_Public',[h.ctx.ASME_ANNUAL_HEADERS])]);
 const cfg=JSON.parse(h.props.get('ANNUAL_PROVISIONER_CONFIG')),before=h.props.get('ANNUAL_PROVISIONER_CONFIG');
 for(const change of [{rootFolderId:'newroot'},{controlCenterId:'newcenter'}]) assert.throws(()=>h.ctx.saveAnnualSetupConfig({...cfg,...change,workspaceMode:'production'}),/separate folder and settings sheet/);
 assert.equal(h.props.get('ANNUAL_PROVISIONER_CONFIG'),before);
 h.ctx.saveAnnualSetupConfig({...cfg,rootFolderId:'newroot',controlCenterId:'newcenter',workspaceMode:'production'});
 for(const change of [{rootFolderId:'root'},{controlCenterId:'center'}]) assert.throws(()=>h.ctx.saveAnnualSetupConfig({...cfg,rootFolderId:'newroot',controlCenterId:'newcenter',...change,workspaceMode:'production'}),/separate folder and settings sheet/);
});

test('delayed Google response binding completes initial setup once and retry reuses the same five files',()=>{const h=harness();h.delayObservation(12);const first=h.run();assert.equal(first.success,true);assert.equal(h.writes.filter(x=>x==='copy').length,5);assert.equal(h.settings.values.length,2);assert.equal(h.books.get(first.receipt.ids.pointsMaster).getSheetByName('Config').getRange('B7').getValue(),'Observed response 8');const writes=h.writes.length;assert.equal(h.run().receipt.ids.pointsMaster,first.receipt.ids.pointsMaster);assert.equal(h.writes.length,writes);});


test('annual setup observes a fresh spreadsheet handle when the original sheet list stays stale',()=>{
  const h=harness(),open=h.ctx.SpreadsheetApp.openById;
  let masterOpens=0,staleReads=0;
  h.ctx.SpreadsheetApp.openById=id=>{
    const book=open(id);
    if(id!==JSON.parse(h.props.get(h.runKey())||'{}').ids?.pointsMaster)return book;
    masterOpens++;
    // The first handle was acquired before Google attached the response tab.
    // It never refreshes; later opens return current metadata for the same ID.
    if(masterOpens===1)return {...book,getSheets(){staleReads++;return [];}};
    return book;
  };
  const result=h.run();
  assert.equal(result.success,true);
  assert.ok(masterOpens>=2,'binding observation must reopen the same master');
  assert.equal(staleReads,0,'the stale initial sheet list must never be polled');
  assert.equal(h.writes.filter(x=>x==='copy').length,5);
  assert.equal(h.writes.filter(x=>x==='destination').length,1);
  assert.equal(h.settings.values.length,2);
  assert.equal(h.books.get(result.receipt.ids.pointsMaster).getSheetByName('Config').getRange('B7').getValue(),'Observed response 8');
  const writes=h.writes.length;
  assert.equal(h.run().receipt.ids.pointsMaster,result.receipt.ids.pointsMaster);
  assert.equal(h.writes.length,writes);
});


test('new destination returns pending before configuration and fresh execution resumes same artifacts',()=>{
 const h=harness();
 assert.throws(()=>h.runOnce(),error=>error.message==='Google response tab not uniquely observed yet; retry this same run. No name was guessed.');
 const pending=h.state(),master=h.books.get(pending.ids.pointsMaster),form=h.forms.get(pending.ids.attendanceForm);
 assert.equal(pending.phase,'new');assert.equal(form.destination,master.getId());assert.equal(form.accepting,false);
 assert.equal(master.getSheetByName('Config').getRange('B7').getValue(),'Form Responses 1');assert.equal(h.settings.values.length,1);
 assert.equal(h.writes.filter(x=>x==='copy').length,5);assert.equal(h.writes.filter(x=>x==='destination').length,1);
 const result=h.runOnce();
 assert.equal(result.success,true);assert.equal(result.receipt.ids.pointsMaster,pending.ids.pointsMaster);
 assert.equal(master.getSheetByName('Config').getRange('B7').getValue(),'Observed response 8');
 assert.equal(h.writes.filter(x=>x==='copy').length,5);assert.equal(h.writes.filter(x=>x==='destination').length,1);assert.equal(h.settings.values.length,2);
 assert.equal(form.accepting,false);assert.equal(h.settings.values[1][10],false);assert.equal(h.settings.values[1][11],false);
 const before=h.writes.length;h.runOnce();assert.equal(h.writes.length,before);
});

test('every annual README instruction cell refuses formulas before any label writes and preserves annual inputs',()=>{
  const h=harness(),s=h.run().receipt,master=h.books.get(s.ids.pointsMaster),budget=h.books.get(s.ids.budgetTracker),readme=master.getSheetByName('README');
  const block=scripts.match(/var instructions=\{([\s\S]*?)\n  \};/)[1],cells=[...block.matchAll(/^\s*([AB]\d+):/gm)].map(m=>m[1]);assert.ok(cells.includes('B46')&&cells.includes('B48')&&cells.includes('B49')&&cells.includes('B93'));
  const events=JSON.stringify(master.getSheetByName('Events').values),before=JSON.stringify(readme.values);
  for(const cell of cells){const match=/([AB])(\d+)/.exec(cell),r=+match[2]-1,c=match[1]==='A'?0:1;readme.formulas[r]??=[];readme.formulas[r][c]='=1+1';h.writes.length=0;
    assert.throws(()=>h.ctx.asmeAnnualCopyLabels_(master,budget,'2027-2028'),new RegExp('README '+cell+' contains a formula'));assert.equal(h.writes.length,0);assert.equal(JSON.stringify(readme.values),before);assert.equal(JSON.stringify(master.getSheetByName('Events').values),events);readme.formulas[r][c]='';
  }
});

const backupYear = '2027-2028';
const backupMode = 'rehearsal';
const backupPayload = (id, fields = {}) => JSON.stringify({
  version: 2, guideVersion: 'officer-transition-guide-14', year: backupYear,
  run: {id, name: 'President’s practice', mode: backupMode},
  savedAt: '2026-12-01T15:12:00.000Z', steps: {T01: 'complete'},
  checks: {V01: 'passed'}, reasons: {}, notes: {V01: 'Fictional note'}, ...fields
});

test('checklist backups use a private Drive path and preserve independent attempts and revisions', () => {
  const {ctx, files, writes, settings} = harness();
  const firstId = 'practice-first';
  const secondId = 'practice-fresh';
  const save = (id, fields, rev = null) => clone(ctx.saveTransitionBackup(backupYear, backupMode, id, backupPayload(id, fields), rev));

  assert.deepEqual(clone(ctx.listTransitionBackups(backupYear, backupMode)), {year: backupYear, mode: backupMode, attempts: []});
  assert.deepEqual(writes, []);
  const first = save(firstId, {privateLinks: {private: 'discard-extra-field'}});
  const second = save(secondId, {steps: {}, checks: {}, notes: {}});
  assert.equal(first.status, 'saved');
  assert.equal(first.attempt.stepsDone, 1);
  assert.equal(second.attempt.stepsDone, 0);
  assert.notEqual(first.attempt.revision, second.attempt.revision);
  const file = [...files.values()].find(value => value.getName() === firstId + '.json');
  const mode = files.get(file.parent), year = files.get(mode.parent), parent = files.get(year.parent);
  assert.equal(mode.getName(), backupMode);
  assert.equal(year.getName(), backupYear);
  assert.equal(parent.getName(), 'Hub checklist backups');
  assert.equal(parent.parent, 'root');
  assert.equal(file.getMimeType(), 'application/json');
  assert.equal(file.getSharingAccess(), 'private');
  assert.equal(settings.values.length, 1);
  assert.doesNotMatch(file.content, /discard-extra-field/);
  assert.equal(clone(ctx.getTransitionBackup(backupYear, backupMode, firstId)).progressJson, backupPayload(firstId));
  const retry = save(firstId, {}, first.attempt.revision);
  assert.equal(retry.attempt.revision, first.attempt.revision);
  const changed = save(firstId, {notes: {V01: 'New answer'}}, first.attempt.revision);
  assert.notEqual(changed.attempt.revision, first.attempt.revision);
  const conflict = save(firstId, {notes: {V01: 'Old tab'}}, first.attempt.revision);
  assert.equal(conflict.status, 'conflict');
  assert.deepEqual(conflict.attempt, changed.attempt);
  assert.equal(clone(ctx.getTransitionBackup(backupYear, backupMode, firstId)).progressJson, backupPayload(firstId, {notes: {V01: 'New answer'}}));
  assert.equal(clone(ctx.getTransitionBackup(backupYear, backupMode, secondId)).attempt.revision, second.attempt.revision);
  assert.equal(writes.filter(write => write === 'create backup').length, 2);
  assert.equal(writes.filter(write => write === 'change backup').length, 1);
});

test('deletion requires the named current backup and a retry cannot resurrect a deleted copy', () => {
  const {ctx, files} = harness();
  const id = 'earlier', other = 'current', open = backupPayload(id);
  const old = ctx.saveTransitionBackup(backupYear, backupMode, id, open, null).attempt;
  ctx.saveTransitionBackup(backupYear, backupMode, other, backupPayload(other), null);
  const current = ctx.saveTransitionBackup(backupYear, backupMode, id, backupPayload(id, {notes: {V01: 'New Google version'}}), old.revision).attempt;
  const confirm = {attemptId: id, name: current.name, revision: current.revision};
  assert.throws(() => ctx.deleteTransitionBackup(backupYear, backupMode, id, true), /Confirm the named/);
  assert.equal(ctx.deleteTransitionBackup(backupYear, backupMode, id, {...confirm, name: 'Wrong name'}).status, 'conflict');
  assert.equal(ctx.deleteTransitionBackup(backupYear, backupMode, id, {...confirm, revision: old.revision}).status, 'conflict');
  assert.equal(ctx.deleteTransitionBackup(backupYear, backupMode, id, confirm).status, 'deleted');
  assert.equal(ctx.deleteTransitionBackup(backupYear, backupMode, id, confirm).status, 'deleted');
  const file = [...files.values()].find(value => value.getName() === id + '.json');
  assert.doesNotMatch(file.content, /New Google version|President/);
  assert.equal(ctx.getTransitionBackup(backupYear, backupMode, id).attempt, null);
  assert.equal(ctx.saveTransitionBackup(backupYear, backupMode, id, open, null).status, 'conflict');
  assert.deepEqual(clone(ctx.listTransitionBackups(backupYear, backupMode)).attempts.map(attempt => attempt.attemptId), [other]);
});

test('backup validates chapter account, mode, identity, byte size and private Drive access', () => {
  const {ctx, files, writes, setActor, setActiveActor} = harness();
  const save = (payload = backupPayload('attempt')) => ctx.saveTransitionBackup(backupYear, backupMode, 'attempt', payload, null);
  setActor('different@example.org');
  assert.throws(save, /chapter Google account/);
  setActor('asmeohiostate@gmail.com');
  setActiveActor('different@example.org');
  assert.throws(save, /chapter Google account/);
  setActiveActor('asmeohiostate@gmail.com');
  assert.throws(() => ctx.listTransitionBackups('2027-2029', backupMode), /consecutive academic years/);
  assert.throws(() => ctx.listTransitionBackups(backupYear, 'test'), /Choose Real handoff or Practice/);
  assert.throws(() => ctx.listTransitionBackups(backupYear, 'production'), /President.*Real handoff workspace/);
  assert.throws(() => ctx.getTransitionBackup(backupYear, backupMode, '../attempt'), /valid checklist attempt/);
  assert.throws(() => save(backupPayload('different')), /does not match/);
  assert.throws(() => save(backupPayload('attempt', {unused: 'é'.repeat(500001)})), /at most 1 MB/);
  files.get('root').access = 'public';
  assert.throws(save, /private chapter-owned/);
  files.get('root').access = 'private';
  assert.equal(writes.length, 0);
  save();
  const file = [...files.values()].find(value => value.getName() === 'attempt.json');
  file.viewers = [{getEmail: () => 'different@example.org'}];
  assert.throws(() => ctx.getTransitionBackup(backupYear, backupMode, 'attempt'), /private chapter-owned/);
  file.viewers = [];
  files.get(file.parent).access = 'public';
  assert.throws(() => ctx.listTransitionBackups(backupYear, backupMode), /private chapter-owned/);
  assert.throws(() => ctx.deleteTransitionBackup(backupYear, backupMode, 'attempt', {}), /Confirm the named/);
});

function practiceSelfTestHarness({badPoints = false, throwOnSubmit = false, importBlocked = false, swapLastTwo = false} = {}) {
  const h = harness();
  const ctx = h.ctx;
  const mode = 'rehearsal';
  const revision = () => ctx.asmeAnnualConfigRevision_(JSON.parse(h.props.get(workspaceKey(mode)) || h.props.get('ANNUAL_PROVISIONER_CONFIG') || '{}'));
  const jobKey = ctx.ASME_PRACTICE_TEST_JOB;
  const getJob = () => JSON.parse(h.props.get(jobKey) || 'null');
  const state = () => JSON.parse(h.props.get(getJob()?.runKey) || 'null');
  const result = () => ctx.getPracticeSelfTestStatus(mode).last;
  const advance = () => ctx.asmeContinuePracticeSelfTest_({triggerUid: getJob()?.triggerUid});
  const start = () => ctx.runPracticeSelfTest(mode, revision());
  const driveOperations = [];
  const readinessReports = [];
  const readReadiness = ctx.asmeAnnualReadinessReport_;
  ctx.asmeAnnualReadinessReport_ = context => {
    const report = readReadiness(context);
    readinessReports.push(report);
    return report;
  };
  const protectedIds = new Set(['real-root', 'real-center', 'real-points', 'real-form']);
  const settings = h.settings;

  for (const [service, method] of [[ctx.DriveApp, 'getFolderById'], [ctx.DriveApp, 'getFileById'],
    [ctx.SpreadsheetApp, 'openById'], [ctx.FormApp, 'openById'], [ctx.FormApp, 'openByUrl']]) {
    const original = service[method];
    service[method] = target => {
      driveOperations.push(target);
      assert.ok(![...protectedIds].some(id => String(target).includes(id)), 'A Real handoff file was opened');
      return original(target);
    };
  }
  const oldTrash = h.File.prototype.setTrashed;
  h.File.prototype.setTrashed = function(value) {
    assert.ok(!protectedIds.has(this.id), 'A Real handoff file was trashed');
    return oldTrash.call(this, value);
  };
  const oldParseDate = ctx.Utilities.parseDate;
  ctx.Utilities.parseDate = (date, ...args) => args.length
    ? new Date(oldParseDate(date,...args) + 'T00:00:00Z') : new Date(date);

  const template = h.books.get(ctx.ASME_ANNUAL_TEMPLATES.pointsMaster);
  const makeSheet = (name, headers) => {
    const sheet = new h.Sheet(name, [headers]);
    template.sheets.set(name, sheet);
    return sheet;
  };
  h.events.values = [h.eventHeaders];
  h.events.formulas = [[], ['', '', '', '', '', '', '=MOCK_POINT_VALUES(F2)']];
  ctx.SpreadsheetApp.flush = () => {
    for (const master of h.books.values()) {
      const events = master.getSheetByName('Events');
      if (!events) continue;
      for (const row of events.values.slice(1)) {
        if (!String(row[0]).startsWith('MOCK-SELF-')) continue;
        assert.ok(events.formulas[1][6], 'The points formula was lost');
        row[6] = {'General Body Meeting': 5, 'Technical Workshop': 8}[row[5]];
      }
    }
  };
  makeSheet('Member Totals', ['name_number', 'annual_points']);
  makeSheet('Review Queue', ['name_number', 'event_id', 'reason', 'queue_status']);
  const trackerTemplate = h.books.get(ctx.ASME_ANNUAL_TEMPLATES.budgetTracker);
  const ledgerHeaders = ['Date', 'Semester', 'Transaction Type', 'Account / From Account', 'Transfer To Account',
    'Category', 'Event / Project', 'Description', 'Vendor / Sponsor', 'Amount ($)', 'Status',
    'Approved By', 'Paid Personally By (Optional)', 'Reimbursement Status (Optional)', 'Notes', 'Signed Cash Flow ($)'];
  const transactionCalculations = [[], ...Array.from({length: 3}, (_, index) => {
    const row = index + 2, formulas = Array(16).fill('');
    formulas[1] = `=SEMESTER(A${row})`;
    formulas[15] = `=SIGNED_CASH_FLOW(A${row}:K${row})`;
    return formulas;
  })];
  trackerTemplate.sheets.set('Transactions', new h.Sheet('Transactions', [ledgerHeaders], transactionCalculations, 501));
  trackerTemplate.sheets.set('Funding Setup', new h.Sheet('Funding Setup'));
  trackerTemplate.sheets.set('Category Budgets', new h.Sheet('Category Budgets'));
  for (const [name, cells] of [
    ['Dashboard', [[5, 5], [5, 7], [5, 9]]],
    ['Funding Setup', [[12, 2], [14, 2], [15, 2]]],
    ['Category Budgets', [[23, 2], [23, 3]]]
  ]) {
    const sheet = trackerTemplate.getSheetByName(name);
    for (const [row, col] of cells) (sheet.formulas[row - 1] ??= [])[col - 1] = '=TEST_FORMULA()';
  }
  const flushPoints = ctx.SpreadsheetApp.flush;
  ctx.SpreadsheetApp.flush = () => {
    flushPoints();
    for (const tracker of h.books.values()) {
      const ledger = tracker.getSheetByName('Transactions');
      if (!ledger || tracker === trackerTemplate) continue;
      const category = tracker.getSheetByName('Category Budgets'), funding = tracker.getSheetByName('Funding Setup');
      const setup = tracker.getSheetByName('Setup & Lists'), dashboard = tracker.getSheetByName('Dashboard');
      const plan = [0, 1].map(col => category.values.slice(4, 18).reduce((sum, row) => sum + (row?.[col + 1] || 0), 0));
      const available = funding.values.slice(4, 6).map(row => row?.[1] - row?.[2] - row?.[3]);
      const unallocated = plan.map((amount, col) => available[col] - amount);
      category.values[22] = ['', ...unallocated];
      const reviewed = funding.values[9]?.[1] === true && Boolean(funding.values[7]?.[1]) &&
        unallocated.every(value => value === 0);
      const from = setup.values[3]?.[1], to = setup.values[4]?.[1];
      const valid = ledger.values.slice(1).filter(row => row[0] >= from && row[0] <= to && row[3] === 'OSU Bank Account');
      const sum = (type, status) => valid.filter(row => row[2] === type && row[10] === status).reduce((total, row) => total + row[9], 0);
      const approved = sum('Income', 'Approved') - sum('Expense', 'Approved') +
        setup.values[5]?.[1] + setup.values[6]?.[1];
      const pending = sum('Expense', 'Pending Approval');
      dashboard.values[4] = ['', '', '', '', approved, '', approved + sum('Income', 'Pending Approval') - pending, '', pending];
      funding.values[11] = ['', reviewed ? 'Confirmed' : 'Needs confirmation'];
      funding.values[13] = ['', reviewed ? plan[0] + plan[1] : ''];
      funding.values[14] = ['', reviewed ? plan[0] + plan[1] - sum('Expense', 'Approved') : ''];
    }
  };
  const fakeExports = [
    ['pointsExport', ['Leaderboard_Public', 'Point_Values_Public', 'System_Status', 'Event_Metrics_Public', 'Monthly_Metrics_Public', 'Semester_Metrics_Public'], ['A1']],
    ['budgetExport', ['Budget_Public'], ['C2', 'C3', 'C4', 'C5', 'C6', ...Array.from({length: 28}, (_, i) => 'C' + (i + 10)), 'C38', 'F2']]
  ];
  for (const [key, sheetNames, cells] of fakeExports) {
    const templateExport = h.books.get(ctx.ASME_ANNUAL_TEMPLATES[key]);
    for (const name of sheetNames) {
      const sheet = new h.Sheet(name, [['Header']]);
      templateExport.sheets.set(name, sheet);
      for (const cell of cells) {
        const [, letters, row] = cell.match(/^([A-Z]+)(\d+)$/);
        const col = letters.charCodeAt(0) - 65;
        (sheet.formulas[Number(row) - 1] ??= [])[col] = '=IMPORTRANGE(Config!B1,"Source!A1")';
        if (importBlocked) (sheet.values[Number(row) - 1] ??= [])[col] = '#REF!';
      }
    }
  }
  const formTemplate = h.files.get(ctx.ASME_ANNUAL_TEMPLATES.attendanceForm);
  const makeCopy = formTemplate.makeCopy;
  const formHeaders = [...ctx.ASME_RESPONSE_HEADERS].slice(2);
  const oldByUrl = ctx.FormApp.openByUrl;
  ctx.FormApp.openByUrl = url => {
    const id = url.match(/\/forms\/d\/([^/]+)\/edit$/)?.[1];
    if (id) { assert.ok(!protectedIds.has(id)); return h.forms.get(id); }
    return oldByUrl(url);
  };
  formTemplate.makeCopy = function(...args) {
    const file = makeCopy.apply(this, args), form = h.forms.get(file.id);
    const originalDestination = form.setDestination, originals = form.getItems();
    const destinationTab = () => h.books.get(form.destination).sheets.get('Observed response 8');
    form.setDestination = (...args) => { originalDestination(...args); destinationTab().formUrl = form.getEditUrl(); };
    const titles = formHeaders;
    const types = ctx.FormApp.ItemType;
    types.TEXT = 'text'; types.PARAGRAPH_TEXT = 'paragraph'; types.MULTIPLE_CHOICE = 'multiple';
    // Mirrors the real Attendance Form template's choices (checked against the live template on 2026-12-03).
    const dropdowns = {1: ['Yes - first submission', 'No - returning member'], 4: ['First', 'Second', 'Third', 'Fourth', 'Fifth+', 'Graduate', 'Other'], 5: ['Mechanical Engineering', 'Aerospace Engineering', 'Other'], 6: ['Full name', 'First name + last initial']};
    form.getItems = type => titles.map((name, i) => {
      const itemType = i === 8 ? types.LIST : dropdowns[i] ? types.MULTIPLE_CHOICE : types.TEXT;
      const typed = i === 8 ? originals[0].asListItem() : dropdowns[i] ? {getChoices:() => dropdowns[i].map(value => ({getValue: () => value}))} : {};
      typed.createResponse = value => {
        if (typed.getChoices) assert.ok(typed.getChoices().some(choice => choice.getValue() === value));
        return {index: i, value};
      };
      return {getTitle: () => name, getType: () => itemType, asListItem: () => typed,
        asMultipleChoiceItem: () => typed, asTextItem: () => typed};
    }).filter(item => !type || item.getType() === type);
    form.supportsAdvancedResponderPermissions = () => true;
    let published = false;
    form.isPublished = () => published;
    form.setPublished = value => { published = value; };
    form.getPublishedReaders = () => [];

    function calculate(master, rawRows) {
      const registered = new Set(), eventsSeen = new Set(), totals = new Map(), issues = [];
      for (const row of rawRows) {
        const member = row[2], first = /^Yes\b/.test(String(row[3])), event = row[10].split(' - ')[0], key = member + '/' + event;
        if (first) registered.add(member);
        if (!registered.has(member)) issues.push([member, event, 'MEMBER_NOT_FOUND; ', 'OPEN']);
        else if (eventsSeen.has(key)) issues.push([member, event, 'DUPLICATE_SUBMISSION; ', 'OPEN']);
        else {
          const eventRow = master.getSheetByName('Events').values.find(row => row[0] === event);
          totals.set(member, (totals.get(member) || 0) + eventRow[6]);
        }
        eventsSeen.add(key);
      }
      master.getSheetByName('Member Totals').values = [['name_number', 'annual_points'],
        ...[...totals].map(([member, points]) => [member, badPoints ? points - 1 : points])];
      master.getSheetByName('Review Queue').values = [['name_number', 'event_id', 'reason', 'queue_status'], ...issues];
    }
    form.createResponse = () => {
      const answers = Array(titles.length).fill('');
      return {
        withItemResponse: response => { answers[response.index] = response.value; },
        submit: () => {
          assert.ok(form.accepting && published);
          if (throwOnSubmit && form.responses.length === 2) throw Error('submission rejected');
          const raw = destinationTab();
          form.responses.push({getId: randomUUID});
          // Google can write near-simultaneous responses out of order.
          if (swapLastTwo && form.responses.length === 5) raw.values.splice(raw.values.length - 1, 0, [new Date(), '', ...answers]);
          else raw.values.push([new Date(), '', ...answers]);
          calculate(h.books.get(form.destination), raw.values.slice(1));
        }
      };
    };
    return file;
  };
  const originalClock = {getHandlerFunction: () => 'asmeNightlyTidyUp', getEventType: () => 'clock', getTriggerSourceId: () => null, getUniqueId: () => 'practice-clock'};
  h.triggers.push(originalClock);
  const nightSetting = JSON.stringify({uid: 'practice-clock', modes: ['rehearsal']});
  h.props.set(ctx.ASME_NIGHTLY_TIDY_UP_KEY, nightSetting);
  h.props.set(workspaceKey('production'), JSON.stringify({rootFolderId: 'real-root', controlCenterId: 'real-center', workspaceMode:'production',engagementGoal: 25}));
  h.writes.length = 0;

  function finish() {
    for (let i = 0; getJob() && i < 15; i++) advance();
    return result();
  }
  function assertClean() {
    assert.equal(getJob(), null);
    assert.deepEqual(h.triggers, [originalClock]);
    assert.equal(h.props.get(ctx.ASME_NIGHTLY_TIDY_UP_KEY), nightSetting);
    assert.ok(![...h.props.keys()].some(key => key.includes('2098-2099')));
    assert.ok(!settings.values.some(row => row[0] === '2098-2099'));
    const roots = [...h.files.values()].filter(file => file.name.startsWith('ASME 2098-2099 (self-test)'));
    assert.ok(roots.length > 0 && roots.every(file => file.isTrashed()));
    assert.deepEqual(h.writes.filter(write => write.startsWith('trash:')), roots.map(root => 'trash:' + root.id));
  }
  return {...h, start, advance, finish, state, result, getJob, assertClean, driveOperations, protectedIds, jobKey, readinessReports};
}

test('Practice self-test exercises provisioning, delivery, scoring, auto-close and exact cleanup', () => {
  const h = practiceSelfTestHarness();
  assert.equal(h.start().running, true);
  h.advance();
  h.advance();
  assert.equal(h.settings.getRange('A2').getValue(), '2098-2099');
  h.settings.getRange('A3').setValue('2030-2031');
  const out = h.finish();
  assert.equal(out.pass, true, JSON.stringify([out.checks.filter(check => !check.pass), h.readinessReports.at(-1)?.checks.filter(check => check.status !== 'passed')]));
  assert.equal(out.checks.length, 15);
  assert.deepEqual(h.writes.filter(write => write.startsWith('delete row:')), ['delete row:Hub_Settings_Public:2']);
  assert.equal(h.settings.getRange('A2').getValue(), '2030-2031');
  h.assertClean();
});
function reachPracticeBudget(h) {
  h.start();
  for (let i = 0; h.getJob()?.phase !== 'budget' && i < 8; i++) h.advance();
  assert.equal(h.getJob()?.phase, 'budget');
  return h.books.get(h.state().ids.budgetTracker);
}

test('Practice budget resumes a partially written ledger and verifies formulas before its own cleanup execution', () => {
  const h = practiceSelfTestHarness();
  const tracker = reachPracticeBudget(h), ledger = tracker.getSheetByName('Transactions');
  const originalRange = ledger.getRange, savedFormulas = clone(ledger.formulas);
  const template = h.books.get(h.ctx.ASME_ANNUAL_TEMPLATES.budgetTracker);
  const templateState = clone([...template.sheets]);
  let interrupted = false;
  ledger.getRange = function(row, col, height, width) {
    const range = originalRange.call(this, row, col, height, width);
    if (row === 2 && col === 1 && height === 3 && width === 1) {
      const write = range.setValues;
      range.setValues = values => {
        write(values);
        if (!interrupted) {
          interrupted = true;
          throw new Error('Service unavailable after the write.');
        }
      };
    }
    return range;
  };
  h.advance();
  assert.equal(interrupted, true);
  assert.equal(h.getJob().retry.count, 1);
  assert.equal(h.getJob().budgetReadback, undefined);
  assert.equal(ledger.getRange(2, 8).getValue(), 'MOCK self-test budget income');
  assert.equal(ledger.getRange(2, 3).getValue(), '');
  assert.equal(ledger.getRange(2, 1).getValue().toISOString().slice(0, 10), '2098-09-01');
  h.advance();
  assert.equal(h.getJob().budgetReadback, true);
  assert.equal(h.getJob().checks.budget, undefined, 'totals wait for another execution');
  assert.equal(h.writes.filter(write => write === 'Transactions!2:1').length, 1, 'committed dates were reused');
  assert.equal(h.writes.filter(write => write === 'Transactions!2:8').length, 1, 'committed markers were reused');
  assert.deepEqual(ledger.values.slice(1).map(row => [row[2], row[3], row[9], row[10]]), [
    ['Income', 'OSU Bank Account', 100, 'Approved'],
    ['Expense', 'OSU Bank Account', 20, 'Approved'],
    ['Expense', 'OSU Bank Account', 10, 'Pending Approval']
  ]);
  assert.equal(ledger.getLastRow(), 4);
  assert.deepEqual(ledger.formulas, savedFormulas);
  assert.deepEqual(clone([...template.sheets]), templateState);
  h.advance();
  assert.equal(h.getJob().checks.budget.pass, true);
  assert.equal(h.getJob().phase, 'cleanup');
  assert.ok(!h.writes.some(write => write.startsWith('trash:')));
  h.advance();
  assert.equal(h.result().pass, true);
  h.assertClean();
});

test('Practice budget fails on unexpected transaction inputs, a pending mismatch or a funding mismatch', () => {
  for (const scenario of ['foreign input', 'input formula', 'pending mismatch', 'funding mismatch']) {
    const h = practiceSelfTestHarness();
    const tracker = reachPracticeBudget(h), ledger = tracker.getSheetByName('Transactions');
    if (scenario === 'foreign input') ledger.getRange(501, 8).setValue('Unexpected input');
    if (scenario === 'input formula') ledger.formulas[1][0] = '=IF(TRUE,"","")';
    h.advance();
    if (scenario === 'pending mismatch') tracker.getSheetByName('Dashboard').values[4][8] = 0;
    if (scenario === 'funding mismatch') tracker.getSheetByName('Funding Setup').values[13][1] = 99;
    if (scenario.endsWith('input') || scenario === 'input formula') {
      assert.equal(ledger.getRange(2, 8).getValue(), '', 'unexpected cells are detected before any fixture write');
    }
    const result = h.finish();
    assert.equal(result.checks.find(check => check.id === 'budget').pass, false, scenario);
    assert.equal(result.pass, false, scenario);
    assert.equal(result.checks.at(-1).pass, true, scenario);
    h.assertClean();
  }
});

test('Practice budget refuses a Tracker that moved outside the marked test folder', () => {
  const h = practiceSelfTestHarness();
  reachPracticeBudget(h);
  const id = h.state().ids.budgetTracker;
  h.files.get(id).parent = 'root';
  const reads = h.driveOperations.filter(target => target === id).length;
  h.advance();
  h.advance();
  assert.equal(h.result().checks.find(check => check.id === 'budget').pass, false);
  assert.equal(h.result().checks.at(-1).pass, false);
  assert.equal(h.driveOperations.filter(target => target === id).length, reads, 'the moved workbook was never opened');
  assert.ok(!h.writes.some(write => write.startsWith('Transactions!') || write.startsWith('trash:')));
});

test('Practice self-test passes readiness with fresh blocked imports and reports the skip outside the pass count', () => {
  const h = practiceSelfTestHarness({importBlocked: true});
  h.start();
  const out = h.finish();
  assert.equal(out.pass, true);
  assert.equal(out.checks.find(check => /connections/.test(check.label)).pass, true);
  assert.equal(out.exportImports, 'Export imports: not checked — new copies need Allow access by hand');
  assert.equal(out.checks.length, 15);
  const checks = h.readinessReports.at(-1).checks;
  assert.deepEqual(Array.from(checks.filter(check => /Export_/.test(check.id)), check => [check.id, check.status]),
    [['pointsExport_pointer', 'passed'], ['budgetExport_pointer', 'passed']]);
  h.assertClean();
});
test('Practice self-test still fails readiness when a non-import check fails', () => {
  const h = practiceSelfTestHarness({importBlocked: true});
  h.ctx.asmeAnnualUpdatesStatus_ = () => ({status:'error', detail:'The event-update connection failed.'});
  h.start();
  const out = h.finish();
  assert.equal(out.pass, false);
  assert.equal(out.checks.find(check => /connections/.test(check.label)).pass, false);
  assert.equal(out.checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice readiness confirms a delayed event trigger in a fresh execution without creating it twice', () => {
  const h = practiceSelfTestHarness();
  let execution = 0, installedOn = 0, installations = 0;
  const observedOn = {};
  for (const [step, method] of [
    ['scoring', 'asmePracticeTestObserve_'],
    ['readiness', 'asmeAnnualReadinessReport_'],
    ['autoClose', 'asmeNightlyWorkbook_']
  ]) {
    const original = h.ctx[method];
    h.ctx[method] = (...args) => { observedOn[step] = execution; return original(...args); };
  }
  const script = h.ctx.ScriptApp;
  const create = script.newTrigger;
  script.newTrigger = handler => {
    const builder = create(handler);
    if (handler !== 'asmeAnnualEventsEdited') return builder;
    const saveTrigger = builder.create;
    builder.create = () => {
      installedOn = execution;
      installations++;
      return saveTrigger();
    };
    return builder;
  };
  const list = script.getProjectTriggers;
  script.getProjectTriggers = () => list().filter(trigger =>
    trigger.getHandlerFunction() !== 'asmeAnnualEventsEdited' || execution > installedOn);
  h.start();
  for (let i = 0; h.getJob() && i < 15; i++) {
    execution++;
    h.advance();
  }
  assert.equal(h.result().pass, true, JSON.stringify(h.result().checks.filter(check => !check.pass)));
  assert.equal(installations, 1);
  assert.ok(observedOn.scoring < installedOn && installedOn < observedOn.readiness && observedOn.readiness < observedOn.autoClose);
  h.assertClean();
});
test('Practice readiness omits raw errors and still checks auto-close and cleanup', () => {
  const h = practiceSelfTestHarness();
  const message = 'The test trigger service refused the request. ' + 'x'.repeat(210);
  h.ctx.asmeAnnualReadinessReport_ = () => { throw new Error(message); };
  h.start();
  const out = h.finish();
  const readiness = out.checks.find(check => /connections/.test(check.label));
  assert.equal(readiness.pass, false);
  assert.match(readiness.detail, /^Google could not complete the connection check: .+\. Run the automatic check again\.$/);
  assert.equal(out.checks.find(check => /Auto-close/.test(check.label)).pass, true);
  assert.equal(out.checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice gives up on an absent trigger after two readbacks and never installs a second one', () => {
  const h = practiceSelfTestHarness();
  const script = h.ctx.ScriptApp;
  const create = script.newTrigger;
  let installs = 0;
  script.newTrigger = handler => {
    const builder = create(handler);
    if (handler === 'asmeAnnualEventsEdited') {
      const createTrigger = builder.create;
      builder.create = () => {
        installs++;
        const trigger = createTrigger();
        script.deleteTrigger(trigger);
        return trigger;
      };
    }
    return builder;
  };
  let retries = 0;
  const install = h.ctx.asmeInstallAnnualEventUpdates_;
  h.ctx.asmeInstallAnnualEventUpdates_ = (context, expectedTriggerUid) => {
    if (expectedTriggerUid) retries++;
    return install(context, expectedTriggerUid);
  };
  h.start();
  const out = h.finish();
  assert.equal(installs, 1);
  assert.equal(retries, 2);
  const readiness = out.checks.find(check => /connections/.test(check.label));
  assert.equal(readiness.pass, false);
  assert.match(readiness.detail, /Google could not complete the connection check/);
  assert.equal(out.checks.find(check => /Auto-close/.test(check.label)).pass, true);
  h.assertClean();
});
test('Practice retries a step after Google\'s temporary server error and still passes', () => {
  const h = practiceSelfTestHarness();
  const workspace = h.ctx.asmePracticeTestWorkspace_;
  let failures = 0;
  h.ctx.asmePracticeTestWorkspace_ = (properties, job) => {
    if (job && job.phase === 'readiness' && failures < 1) {
      failures++;
      throw new Error('We\'re sorry, a server error occurred. Please wait a bit and try again.');
    }
    return workspace(properties, job);
  };
  h.start();
  for (let i = 0; h.getJob() && h.getJob().phase !== 'readiness' && i < 15; i++) h.advance();
  h.advance();
  const waiting = h.ctx.getPracticeSelfTestStatus('rehearsal');
  assert.equal(waiting.running, true);
  assert.match(waiting.progress.retry, /temporary error.*retry 1 of 2/);
  const out = h.finish();
  assert.equal(failures, 1);
  assert.equal(out.pass, true, JSON.stringify(out.checks.filter(check => !check.pass)));
  h.assertClean();
});
test('Practice retries a temporary connection-check error twice, then reports it and still checks auto-close', () => {
  for (const [errors, pass] of [[2, true], [3, false]]) {
    const h = practiceSelfTestHarness();
    const report = h.ctx.asmeAnnualReadinessReport_;
    let calls = 0;
    h.ctx.asmeAnnualReadinessReport_ = context => {
      if (++calls <= errors) throw new Error('Service unavailable. Try again later.');
      return report(context);
    };
    h.start();
    const out = h.finish();
    const readiness = out.checks.find(check => /connections/.test(check.label));
    assert.equal(readiness.pass, pass, readiness.detail);
    if (!pass) assert.match(readiness.detail, /could not complete the connection check/);
    assert.equal(calls, 3);
    assert.equal(out.checks.find(check => /Auto-close/.test(check.label)).pass, true);
    h.assertClean();
  }
});
test('Practice never repeats submitting check-ins after a temporary error mid-step', () => {
  const h = practiceSelfTestHarness();
  const workspace = h.ctx.asmePracticeTestWorkspace_;
  let submitRuns = 0;
  const advance = h.ctx.asmePracticeTestAdvance_;
  h.ctx.asmePracticeTestAdvance_ = (properties, job, space) => {
    if (job.phase === 'submit') { submitRuns++; throw new Error('We\'re sorry, a server error occurred. Please wait a bit and try again.'); }
    return advance(properties, job, space);
  };
  h.ctx.asmePracticeTestWorkspace_ = workspace;
  h.start();
  const out = h.finish();
  assert.equal(submitRuns, 1);
  assert.match(out.checks.find(check => check.id === "submit").detail, /^Google could not finish this step: .+\. Run the automatic check again\.$/);
  assert.equal(out.checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice self-test proves check-ins reached only the linked response tab and fails when another tab changes', () => {
  // An older, hidden-or-unlinked response tab exists before the check-ins.
  function withLegacyTab(h) {
    const provision = h.ctx.asmeProvisionAnnualYear_;
    h.ctx.asmeProvisionAnnualYear_ = (...args) => {
      const result = provision(...args);
      const state = h.state();
      const master = h.books.get(state.ids.pointsMaster);
      const legacy = master.insertSheet('Form Responses 2');
      legacy.getRange('A1').setValue('Timestamp');
      legacy.getRange('A2').setValue('older fictional record');
      return result;
    };
    return h;
  }
  const ok = withLegacyTab(practiceSelfTestHarness());
  ok.start();
  const passed = ok.finish();
  const tab = passed.checks.find(check => check.id === 'responseTab');
  assert.equal(tab.label, 'Check-ins went only to the linked response tab');
  assert.equal(tab.pass, true, tab.detail);
  assert.match(tab.detail, /^Only the linked tab \(.+\) received the five records; 1 other response tabs stayed exactly the same\.$/);
  assert.ok(passed.checks.every(check => typeof check.id === 'string' && check.id), 'every saved check carries its id');
  assert.match(passed.runId, /^[a-f0-9-]{36}$/i);
  assert.equal(passed.testVersion, 3);
  ok.assertClean();
  for (const change of ['new tab', 'same-size edit']) {
    const h = withLegacyTab(practiceSelfTestHarness());
    const submit = h.ctx.asmePracticeTestSubmit_;
    h.ctx.asmePracticeTestSubmit_ = context => {
      submit(context);
      if (change === 'new tab') context.master.insertSheet('Form Responses 9').getRange('A2').setValue('stray fictional record');
      else context.master.getSheetByName('Form Responses 2').getRange('A2').setValue('edited fictional record');
    };
    h.start();
    const failed = h.finish();
    const result = failed.checks.find(check => check.id === 'responseTab');
    assert.equal(result.pass, false, change);
    assert.match(result.detail, /Another response tab changed/);
    assert.equal(failed.pass, false);
  }
});
test('Practice self-test reports incorrect points and still cleans up', () => {
  const h = practiceSelfTestHarness({badPoints: true});
  h.start();
  const out = h.finish();
  assert.equal(out.pass, false);
  for (const label of [/Member A/, /Member B/]) assert.equal(out.checks.find(check => label.test(check.label)).pass, false);
  assert.equal(out.checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice self-test spaces out check-ins and flags records that arrive out of order', () => {
  const h = practiceSelfTestHarness({swapLastTwo: true});
  const sleeps = [];
  h.ctx.Utilities.sleep = ms => sleeps.push(ms);
  h.start();
  const out = h.finish();
  assert.ok(sleeps.filter(ms => ms >= 3000).length >= 4, JSON.stringify(sleeps));
  assert.equal(out.pass, false);
  const arrival = out.checks.find(check => /arrived/.test(check.label));
  assert.equal(arrival.pass, false);
  assert.match(arrival.detail, /out of order/);
  assert.equal(out.checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice cleanup preserves a reserved-year row that contains unrelated data', () => {
  const h = practiceSelfTestHarness();
  h.start();
  h.advance();
  h.advance();
  h.settings.getRange('U2').setValue('A separate Practice note');
  const out = h.finish();
  assert.equal(out.checks.at(-1).pass, false);
  assert.equal(h.settings.getRange('U2').getValue(), 'A separate Practice note');
  assert.ok(!h.writes.some(write => write.startsWith('delete row:')));
  const status = h.ctx.getPracticeSelfTestStatus('rehearsal');
  assert.equal(status.finishing, false, 'A failed cleanup must not look like cleanup in progress');
  assert.equal(status.cleanupPending, true);
  assert.equal(status.progress, undefined);
});
test('Practice self-test status reports each step, finished checks and time while it runs', () => {
  const h = practiceSelfTestHarness();
  const status = () => h.ctx.getPracticeSelfTestStatus('rehearsal');
  const realNow = Date.now;
  let now = realNow();
  h.ctx.Date.now = () => now;
  try {
    const started = h.start();
    assert.equal(started.progress.stepNumber, 1);
    assert.equal(started.progress.stepCount, 7);
    assert.match(started.progress.runId, /^[a-f0-9-]{36}$/);
    assert.equal(started.progress.step, 'Creating the private test year');
    assert.equal(started.progress.checkCount, 15);
    assert.deepEqual(Array.from(started.progress.done, check => check.label), ['Earlier test files cleared']);
    const steps = [];
    while (h.getJob() && steps.length < 15) {
      const current = status();
      if (current.running) steps.push(current.progress.step);
      now += 60000;
      h.advance();
    }
    assert.deepEqual([...new Set(steps)], ['Creating the private test year', 'Submitting five fictional check-ins',
      'Waiting for the check-ins and checking points', 'Checking annual connections', 'Testing auto-close',
      'Checking the sample budget', 'Cleaning up the test files']);
    assert.equal(h.result().runId, started.progress.runId);
    assert.equal(h.result().testVersion, 3);
    const job = {token: 'x', phase: 'autoClose', started: now - 600000, expires: now + 60000,
      needsCleanup: true, cleanupStarted: now - 1000, checks: {setup: {pass: true, detail: 'ok'}}};
    h.props.set(h.jobKey, JSON.stringify(job));
    const finishing = status();
    assert.equal(finishing.running, false);
    assert.equal(finishing.finishing, true);
    assert.equal(finishing.cleanupPending, false);
    assert.equal(finishing.progress.step, 'Cleaning up the test files');
    assert.equal(finishing.progress.stepNumber, 7);
    assert.equal(finishing.progress.elapsedSeconds, 600);
    now += 4 * 60000;
    const stuck = status();
    assert.equal(stuck.finishing, false);
    assert.equal(stuck.cleanupPending, true);
    assert.equal(stuck.progress, undefined);
  } finally { h.ctx.Date.now = realNow; }
  h.props.delete(h.jobKey);
});
test('Practice self-test closes the test Form and cleans up after a submission throws', () => {
  const h = practiceSelfTestHarness({throwOnSubmit: true});
  h.start();
  const out = h.finish();
  assert.equal(out.pass, false);
  assert.equal(out.checks.find(check => /submitted/.test(check.label)).pass, false);
  assert.equal(out.checks.at(-1).pass, true);
  assert.ok([...h.forms.values()].every(form => !form.isAcceptingResponses()));
  h.assertClean();
});
test('a new Practice self-test pre-cleans an expired interrupted run before making any replacements', () => {
  const h = practiceSelfTestHarness();
  h.start();
  h.advance();
  const old = h.state();
  const oldJob = h.getJob();
  h.props.set(h.jobKey, JSON.stringify({...oldJob, expires: 0}));
  assert.equal(h.start().running, true);
  assert.equal(h.files.get(old.ids.annualFolder).isTrashed(), true);
  assert.match(h.getJob().checks.preclean.detail, /interrupted/);
  assert.equal(h.finish().pass, true);
  h.assertClean();
});
test('the watchdog clears a timed-out phase and ignores an old trigger', () => {
  const h = practiceSelfTestHarness();
  h.start();
  const first = h.getJob().triggerUid;
  h.advance();
  const job = h.getJob();
  h.props.set(h.jobKey, JSON.stringify({...job, inFlight: true}));
  h.ctx.asmeContinuePracticeSelfTest_({triggerUid:first});
  assert.equal(h.getJob().triggerUid, job.triggerUid);
  h.advance();
  assert.equal(h.result().pass, false);
  assert.equal(h.result().checks.at(-1).pass, true);
  h.assertClean();
});
test('Practice self-test refuses missing, shared or cross-matched Practice workspaces before reading Drive', () => {
  for (const cfg of [null, {rootFolderId:'real-root', controlCenterId: 'center'}, {rootFolderId:'root', controlCenterId:'real-center'},
    {rootFolderId:'real-center', controlCenterId:'center'}]) {
    const h = practiceSelfTestHarness();
    if (cfg) h.props.set(workspaceKey('rehearsal'), JSON.stringify({...cfg, workspaceMode:'rehearsal',engagementGoal:25}));
    else h.props.delete('ANNUAL_PROVISIONER_CONFIG');
    assert.throws(h.start, /save the separate Practice|separate folders/i);
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.driveOperations, []);
  }
});
test('a busy Practice self-test launcher uses the prescribed message and changes nothing', () => {
  const h = practiceSelfTestHarness();
  const before = [...h.props];
  h.setLocked(true);
  assert.throws(h.start, /^Error: Annual setup is busy, try again in a minute$/);
  assert.deepEqual([...h.props], before);
  assert.deepEqual(h.writes, []);
  assert.deepEqual(h.driveOperations, []);
});
test('Practice self-test quarantines a changed artifact receipt without opening or trashing a Real handoff file', () => {
  const h = practiceSelfTestHarness();
  h.start();
  h.advance();
  h.advance();
  const job = h.getJob(), saved = h.state();
  h.props.set(job.runKey, JSON.stringify({...saved, ids: {...saved.ids, attendanceForm:'real-form'}}));
  h.advance();
  h.advance();
  assert.equal(h.result().pass, false);
  assert.equal(h.result().checks.at(-1).pass, false);
  assert.ok(!h.driveOperations.some(id => h.protectedIds.has(id)));
  assert.ok(!h.writes.some(write => write.startsWith('trash:')));
  assert.ok(h.getJob()?.needsCleanup);
});
test('the reserved year cannot be opened as an ordinary annual run or checklist backup', () => {
  const h = practiceSelfTestHarness();
  assert.deepEqual(clone(h.ctx.asmeAnnualYear_('2098-2099','Fall 2098')), {start:2098,end:2099,short:'2098-99'});
  assert.throws(() => h.ctx.provisionReviewedAnnualYear('2098-2099','rehearsal'), /reserved/i);
  assert.throws(() => h.ctx.getAnnualSetupConfig('2098-2099','production'), /reserved/i);
  assert.throws(() => h.ctx.listTransitionBackups('2098-2099','rehearsal'), /reserved/i);
  assert.deepEqual(h.writes, []);
});

// Remove this practice run
const REMOVE_YEAR='2027-2028';
function practiceRunHarness({connect=true}={}){
  const h=harness(),state=h.run().receipt,config=h.ctx.getAnnualSetupConfig(REMOVE_YEAR,'rehearsal');
  const input={year:REMOVE_YEAR,mode:'rehearsal',expectedRunKey:config.runKey,expectedConfigRevision:config.configRevision,confirmRemove:true};
  const updatesKey='ASME_ANNUAL_EVENT_UPDATES_'+config.runKey,nightlyKey='ASME_NIGHTLY_TIDY_UP_RESULT_'+config.runKey;
  if(connect){
    h.ctx.asmeInstallAnnualEventUpdates_({properties:h.ctx.PropertiesService.getScriptProperties(),runKey:config.runKey,state:h.state(),master:h.books.get(state.ids.pointsMaster),registryKey:updatesKey});
    h.props.set(nightlyKey,JSON.stringify({status:'ran'}));
    h.props.set('ASME_ANNUAL_EVENT_PENDING_'+h.triggers[0].getUniqueId(),'now');
  }
  h.props.set('UNRELATED','keep');
  h.writes.length=0;
  // Trashing a folder trashes what is inside it.
  h.trashFolder=()=>{for(const id of Object.values(state.ids))h.files.get(id).trashed=true;};
  h.deleteFiles=()=>{
    for(const id of Object.values(state.ids))h.files.delete(id);
    for(const name of ['getFolderById','getFileById']){const open=h.ctx.DriveApp[name];h.ctx.DriveApp[name]=id=>{if(!h.files.has(id))throw Error('Exception: No item with the given ID could be found. Possibly because you have not edited this item or you do not have permission to access it.');return open(id);};}
  };
  const snapshot=()=>JSON.stringify([[...h.props],h.settings.values,h.triggers.map(t=>t.getUniqueId()),[...h.files.values()].map(f=>[f.id,f.trashed])]);
  const refuses=(message,patch={})=>{const before=snapshot();h.writes.length=0;assert.throws(()=>h.ctx.removePracticeRun({...input,...patch}),message);assert.equal(snapshot(),before);assert.deepEqual(h.writes,[]);};
  const gone=()=>{
    assert.equal(h.settings.values.filter(row=>row[0]===REMOVE_YEAR).length,0);assert.equal(h.triggers.length,0);
    for(const key of [config.runKey,updatesKey,nightlyKey])assert.equal(h.props.has(key),false);
    assert.equal([...h.props.keys()].some(key=>key.startsWith('ASME_ANNUAL_EVENT_PENDING_')),false);
    assert.equal(h.props.get('UNRELATED'),'keep');
  };
  return Object.assign(h,{saved:state,input,refuses,gone,remove:()=>clone(h.ctx.removePracticeRun(input))});
}
test('removing a practice run clears its trigger, row, folder and records, and the year can be set up again',()=>{
  const h=practiceRunHarness(),form=h.forms.get(h.saved.ids.attendanceForm);form.accepting=true;
  assert.equal(h.triggers.length,1);
  assert.deepEqual(h.remove(),{version:1,year:REMOVE_YEAR,runKey:h.input.expectedRunKey,removed:true,folder:'trashed'});
  h.gone();assert.equal(form.accepting,false);
  assert.deepEqual(h.writes.filter(write=>write.startsWith('trash:')),['trash:'+h.saved.ids.annualFolder]);
  assert.throws(h.remove,/may already be removed/);
  // The trashed folder keeps its name, and Drive can still return it by name.
  const again=h.run().receipt;assert.notEqual(again.ids.pointsMaster,h.saved.ids.pointsMaster);assert.equal(h.settings.values.length,2);
});
test('a hand-trashed or permanently deleted practice folder can still be cleared',()=>{
  for(const [prepare,folder] of [['trashFolder','already_trashed'],['deleteFiles','missing']]){
    const h=practiceRunHarness();h[prepare]();
    if(prepare==='trashFolder')assert.throws(h.run,/Google Drive Trash.*Remove this practice run/s);
    assert.equal(h.remove().folder,folder);h.gone();assert.equal(h.writes.some(write=>write.startsWith('trash:')),false);
  }
});
test('an interrupted removal can be repeated',()=>{
  const h=practiceRunHarness(),folder=h.files.get(h.saved.ids.annualFolder),setTrashed=folder.setTrashed;
  folder.setTrashed=()=>{throw Error('Service error: Drive');};
  assert.throws(h.remove,/Service error/);assert.ok(h.props.has(h.input.expectedRunKey));
  folder.setTrashed=setTrashed;assert.equal(h.remove().folder,'trashed');h.gone();
});
test('removal refuses Real handoff, unconfirmed, stale and other-account requests without changes',()=>{
  const h=practiceRunHarness();
  h.refuses(/Only a Practice run/,{mode:'production'});h.refuses(/Confirm/,{confirmRemove:'true'});
  h.refuses(/workspace changed/,{expectedConfigRevision:'old'});h.refuses(/does not match/,{expectedRunKey:'other'});
  h.refuses(/reserved/,{year:'2098-2099'});h.refuses(/no saved|does not match/,{year:'2028-2029'});
  h.setActiveActor('officer@example.test');h.refuses(/chapter Google account/);h.setActiveActor('asmeohiostate@gmail.com');
  h.setLocked(true);h.refuses(/busy/);h.setLocked(false);
  h.props.set(h.input.expectedRunKey,JSON.stringify({...h.state(),workspaceMode:'production'}));h.refuses(/completed Practice setup/);
});
test('removal stops on unexpected, moved, foreign-owned or unreadable files and changed rows',()=>{
  const cases={
    extra:[h=>new h.File('mine','My real notes',h.saved.ids.notesFolder),/My real notes.*not created/],
    extraFolder:[h=>new h.File('mine','Photos',h.saved.ids.annualFolder,true),/Photos.*not created/],
    moved:[h=>{h.files.get(h.saved.ids.budgetTracker).parent='root';},/moved outside/],
    movedFromTrash:[h=>{h.trashFolder();const file=h.files.get(h.saved.ids.budgetTracker);file.trashed=false;file.parent='root';},/moved outside/],
    owner:[h=>{h.files.get(h.saved.ids.pointsMaster).owner='someone@example.test';},/chapter-owned/],
    service:[h=>{h.ctx.DriveApp.getFileById=()=>{throw Error('We are sorry, a server error occurred.');};},/server error/],
    row:[h=>{h.settings.values[1][7]='https://other.example';},/does not match this practice run/],
    duplicate:[h=>{h.settings.values.push([...h.settings.values[1]]);},/does not match this practice run/],
    note:[h=>{h.settings.values[1][21]='my note';},/does not match this practice run/],
  };
  for(const [name,[change,message]] of Object.entries(cases)){const h=practiceRunHarness();change(h);assert.doesNotThrow(()=>h.refuses(message),name);}
});
test('removal protects live chapter files, templates and other saved years, and a year-only legacy copy goes too',()=>{
  const live='156HoZkWmqjUghT3dXHRhepi7QahsqDvDgcQVs705oRM';
  for(const value of [live,'other-year-master']){
    const h=practiceRunHarness();
    h.props.set('ASME_SIMPLE_ANNUAL_["2030-2031","x","y"]',JSON.stringify({year:'2030-2031',workspaceMode:'rehearsal',ids:{pointsMaster:'other-year-master'}}));
    h.props.set(h.input.expectedRunKey,JSON.stringify({...h.state(),ids:{...h.state().ids,pointsMaster:value}}));
    h.refuses(/also used by the chapter or another year/);
  }
  const h=practiceRunHarness(),legacy='ASME_SIMPLE_ANNUAL_'+REMOVE_YEAR;h.props.set(legacy,h.props.get(h.input.expectedRunKey));
  h.remove();h.gone();assert.equal(h.props.has(legacy),false);
});
