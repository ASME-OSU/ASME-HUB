import test from 'node:test';
import assert from 'node:assert/strict';
import '../assets/js/shared-resources.js';
const api = globalThis.ASME_SHARED_RESOURCES;
const record = (patch = {}) => ({resource_id:'event-operations',label:'Events renamed',url:'https://example.test/events',category:'Operations',roles:'vice_president,all',sort_order:5,enabled:true,academic_year:'',...patch});
const defaults = [{id:'event-operations',title:'Event Operations',url:'https://example.test/old',category:'Operations'}, {id:'attendance-check-in',title:'Attendance',url:'https://example.test/old-form',settingKey:'attendanceFormUrl'}];
const resolve = records => api.resolve(defaults,api.validate(records),'2026-2027',{label:'2026–2027',attendanceFormUrl:'https://example.test/year-form'});
test('override, stable ID, order and role metadata; missing IDs retain default',()=>{const rows=resolve([record()]);assert.equal(rows[0].title,'Events renamed');assert.equal(rows[0].id,'event-operations');assert.deepEqual(rows[0].roles,['vice_president','all']);assert.equal(rows.length,2)});
test('year scopes retain history and global tombstones take precedence',()=>{assert.equal(resolve([record({enabled:false}),record({academic_year:'2026-2027'})]).length,1);assert.equal(resolve([record({academic_year:'2027-2028'})])[0].title,'Event Operations');assert.equal(resolve([record(),record({academic_year:'2026-2027',enabled:false})]).length,1)});
test('year override and deliberate deletion semantics',()=>{assert.equal(resolve([record(),record({academic_year:'2026-2027',label:'Year events'})])[0].title,'Year events');assert.equal(resolve([])[0].url,'https://example.test/old')});
test('annual setting remains URL authority including blank; disabled annual action stays hidden',()=>{const rows=resolve([record({resource_id:'attendance-check-in',url:''})]);assert.equal(rows.find(r=>r.id==='attendance-check-in').url,'https://example.test/year-form');assert.equal(api.resolve(defaults,[],'2026-2027',{attendanceFormUrl:''})[1].url,'');assert.equal(resolve([record({resource_id:'attendance-check-in',enabled:false,url:''})]).length,1);assert.throws(()=>api.validate([record({resource_id:'attendance-check-in'})]))});
test('exact headers, blank physical rows, empty feed valid',()=>{const cols=api.headers.map(label=>({label}));assert.deepEqual(api.parse({cols,rows:[]}),[]);assert.deepEqual(api.parse({cols,rows:[{c:[]}]}),[]);assert.throws(()=>api.parse({cols:cols.slice(1),rows:[]}));assert.throws(()=>api.parse({cols,rows:null}))});
test('strict URL schemes, credentials, duplicates, flags, order, roles, years and fields',()=>{for(const patch of [{url:'javascript:alert(1)'},{url:'data:text/html,test'},{url:'file:///tmp/a'},{url:'//example.test'},{url:'https://user:pass@example.test'},{url:''},{roles:'unknown'},{roles:'all,all'},{roles:''},{enabled:''},{enabled:'yes'},{sort_order:''},{sort_order:-1},{sort_order:1.5},{academic_year:'2026-2028'},{resource_id:'Bad ID'},{label:'=formula'},{category:''},{unexpected:1}]) assert.throws(()=>api.validate([record(patch)]),JSON.stringify(patch));assert.throws(()=>api.validate([record(),record()]));assert.equal(api.validate([record({enabled:false,url:''})])[0].enabled,false)});
test('cache preserves tombstones; malformed, different source and future cache rejected',()=>{const cache={version:1,sourceKey:'a:tab',checkedAt:Date.now()-3600000,records:api.validate([record({enabled:false})])};assert.equal(api.readCache(JSON.stringify(cache),'a:tab').records[0].enabled,false);assert.equal(api.readCache(JSON.stringify(cache),'b:tab'),null);assert.equal(api.readCache('bad','a:tab'),null);assert.equal(api.readCache(JSON.stringify({...cache,checkedAt:Date.now()+10000}),'a:tab'),null);assert.equal(api.readCache(JSON.stringify({...cache,records:[record({url:'javascript:x'})]}),'a:tab'),null)});
test('a sheet-only link uses its bundled description, and unknown ones a plain fallback',()=>{const rows=api.resolve([],api.validate([record({resource_id:'website-editor'}),record({resource_id:'new-link'})]),'2026-2027',{}, {'website-editor':'Edit pages.'});assert.deepEqual(rows.map(r=>r.description).sort(),['Edit pages.','Shared chapter resource'])});

test('the general handoff page is distinct from a year-specific checklist', () => {
  const general = record({ resource_id: 'handoff-checklist', label: 'Current handoff checklist' });
  const lookup = row => resolve([row]).find(item => item.id === general.resource_id);
  assert.equal(lookup(general).title, 'Handoff instructions');
  assert.equal(lookup(general).url, general.url);
  assert.equal(lookup({...general, academic_year:'2026-2027'}).title, general.label);
  assert.equal(lookup({...general, label:'Officer guide'}).title, 'Officer guide');
});
