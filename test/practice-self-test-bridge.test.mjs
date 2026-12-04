import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openPracticeSelfTest, validatePracticeSelfTestStatus, practiceSelfTestUrl} from '../assets/js/annual-controls-bridge.js';

const setupUrl = 'https://script.google.com/macros/s/SETUP_DEPLOYMENT_123456789012345/exec';
const googleOrigin = 'https://n-abc-script.googleusercontent.com';
const idle = {running: false, finishing: false, cleanupPending: false, last: null};
const last = {at: '2026-12-04T00:40:29.764Z', elapsedSeconds: 835, pass: true, checks: [{label: 'Member A has 13 points', pass: true, detail: 'The annual total was 13.'}], exportImports: 'Export imports: not checked'};
const running = {running: true, finishing: false, cleanupPending: false, last, progress: {step: 'Checking annual connections', stepNumber: 4, stepCount: 6, elapsedSeconds: 400, checkCount: 13, done: last.checks}};

function harness({origin = 'https://asme-osu.github.io', url = setupUrl} = {}) {
  const listeners = new Map(), timers = new Map(), sent = [];
  let seq = 0, removed = 0;
  const outer = {}; outer.parent = outer;
  const inner = {parent: outer, postMessage: (data, target) => sent.push({data: JSON.parse(JSON.stringify(data)), target})};
  const frame = {contentWindow: outer, setAttribute(key, value) { this[key] = value; }, remove() { removed++; }};
  const window = {location: {origin}, addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: key => listeners.delete(key)};
  const document = {createElement: () => frame, body: {append() {}}};
  const channel = openPracticeSelfTest({url}, {window, document, crypto: webcrypto, setTimeout: (fn, delay) => { timers.set(++seq, {fn, delay}); return seq; }, clearTimeout: key => timers.delete(key)});
  const nonce = () => new URL(frame.src).searchParams.get('nonce');
  const emit = (type, changes = {}, event = {}) => listeners.get('message')?.({origin: googleOrigin, source: inner, data: {channel: 'asme-practice-self-test-v1', nonce: nonce(), mode: 'rehearsal', type, ...changes}, ...event});
  return {channel, emit, frame, inner, outer, sent, timers, listeners, removed: () => removed};
}

test('the frame loads the Practice-only self-test page and sends nothing until asked', async () => {
  const h = harness();
  const url = new URL(h.frame.src);
  assert.equal(url.origin + url.pathname, setupUrl);
  assert.equal(url.searchParams.get('embed'), 'selftest');
  assert.equal(url.searchParams.get('mode'), 'rehearsal');
  assert.match(url.searchParams.get('nonce'), /^[a-f0-9]{64}$/);
  assert.equal(h.frame.hidden, true);
  assert.doesNotMatch(h.frame.sandbox, /allow-popups|allow-top-navigation/);
  h.emit('ready', {workspaceSaved: true, status: idle});
  assert.deepEqual(await h.channel.ready, {workspaceSaved: true, status: {...idle}});
  assert.equal(h.sent.length, 0);
});

test('requests are bound to their reply; status and run results are validated', async () => {
  const h = harness();
  h.emit('ready', {workspaceSaved: true, status: idle});
  await h.channel.ready;
  const started = h.channel.request('run');
  assert.equal(h.sent.length, 1);
  const {data, target} = h.sent[0];
  assert.equal(target, googleOrigin);
  assert.equal(data.type, 'run');
  assert.match(data.requestId, /^[a-f0-9]{16}$/);
  h.emit('status', {requestId: 'ffffffffffffffff', status: idle});
  h.emit('status', {requestId: data.requestId, status: running});
  assert.deepEqual(await started, running);
  const polled = h.channel.request('status');
  h.emit('status', {requestId: h.sent[1].data.requestId, status: {...idle, last: {...last, checks: 'not a list'}}});
  await assert.rejects(polled, /unexpected self-test status/);
  const refused = h.channel.request('run');
  h.emit('error', {requestId: h.sent[2].data.requestId, message: 'Annual setup is busy, try again in a minute'});
  await assert.rejects(refused, /busy/);
  await assert.rejects(h.channel.request('save'), /Unsupported/);
});

test('foreign origins, unrelated windows, wrong nonces and production mode are ignored', async () => {
  const h = harness();
  for (const event of [{origin: 'https://evil.test'}, {origin: 'https://n-abc-script.googleusercontent.com.evil.test'}, {source: {parent: null}}]) h.emit('ready', {workspaceSaved: true, status: idle}, event);
  for (const changes of [{nonce: 'wrong'}, {mode: 'production'}, {channel: 'asme-annual-controls-v1'}]) h.emit('ready', {workspaceSaved: true, status: idle, ...changes});
  let settled = false; h.channel.ready.then(() => { settled = true; }, () => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  h.emit('ready', {workspaceSaved: true, status: idle});
  assert.equal((await h.channel.ready).workspaceSaved, true);
  const answer = h.channel.request('status');
  h.emit('status', {requestId: h.sent[0].data.requestId, status: running}, {source: {parent: h.outer}});
  h.emit('status', {requestId: h.sent[0].data.requestId, status: idle});
  assert.deepEqual(await answer, idle);
});

test('a frame that never answers times out, cleans up and explains the profile requirement', async () => {
  const h = harness();
  const [timer] = h.timers.values();
  assert.equal(timer.delay, 30000);
  timer.fn();
  await assert.rejects(h.channel.ready, /ASME profile/);
  assert.equal(h.listeners.size, 0);
  assert.equal(h.removed(), 1);
  await assert.rejects(h.channel.request('status'), /closed/);
});

test('closing rejects pending requests; a local preview never opens a frame', async () => {
  const h = harness();
  h.emit('ready', {workspaceSaved: true, status: idle});
  await h.channel.ready;
  const pending = h.channel.request('status');
  h.channel.close();
  await assert.rejects(pending, /closed/);
  assert.equal(h.removed(), 1);
  const local = harness({origin: 'http://localhost:8080'});
  await assert.rejects(local.channel.ready, /live Officer Hub/);
  assert.equal(local.frame.src, undefined);
  const unsafe = harness({url: 'https://evil.example/macros/s/SETUP_DEPLOYMENT_123456789012345/exec'});
  await assert.rejects(unsafe.channel.ready, /not configured/);
  assert.throws(() => practiceSelfTestUrl(setupUrl, 'short'), /not configured/);
});

test('status validation keeps only the expected bounded fields', () => {
  const copy = validatePracticeSelfTestStatus({...running, extra: 'ignored'});
  assert.equal(copy.extra, undefined);
  assert.equal(copy.progress.step, 'Checking annual connections');
  const runId = '3b1e8bf3-30de-4ac5-9633-ceda8b08794b';
  const tagged = {...last, runId, testVersion: 3, checks: [{...last.checks[0], id: 'memberA'}]};
  assert.deepEqual(validatePracticeSelfTestStatus({...idle, last: tagged}).last, tagged);
  assert.throws(() => validatePracticeSelfTestStatus({...idle, last: {...tagged, checks: [{...tagged.checks[0], pass: false}]}}), /unexpected self-test status/);
  for (const bad of [null, [], {...idle, running: 'yes'}, {...idle, last: {...last, at: 'never'}}, {...idle, last: {...last, checks: Array(21).fill(last.checks[0])}}, {...running, progress: {...running.progress, done: [{label: 'x'.repeat(201), pass: true, detail: ''}]}}]) {
    assert.throws(() => validatePracticeSelfTestStatus(bad), /unexpected self-test status/);
  }
});

// The Google-hosted page: only a trusted, nonce-bound Hub request starts a run.
const dir = new URL('../integrations/apps-script/transition-simple/', import.meta.url);
const html = readFileSync(new URL('EmbeddedSelfTest.html', dir), 'utf8');
const server = readFileSync(new URL('ProvisionerWeb.gs', dir), 'utf8');
function page({config = {workspaceMode: 'rehearsal', rootFolderId: 'root', controlCenterId: 'center', configRevision: 'rev-1'}, overrides = {}, deferStart = false} = {}) {
  const calls = [], messages = [], listeners = {}, starts = [];
  const nonce = 'ab'.repeat(32), origin = 'https://asme-osu.github.io';
  const elements = {mode: {value: 'rehearsal'}, nonce: {value: nonce}, status: {textContent: ''}};
  const top = {postMessage: (data, target) => messages.push({data: JSON.parse(JSON.stringify(data)), target})};
  const window = {top, addEventListener: (name, fn) => { listeners[name] = fn; }};
  const defaults = {getAnnualSetupConfig: () => config, getPracticeSelfTestStatus: () => idle, runPracticeSelfTest: () => running};
  const makeRunner = () => { const runner = {}; const proxy = new Proxy({}, {get: (_, key) => {
    if (key === 'withSuccessHandler') return fn => { runner.success = fn; return proxy; };
    if (key === 'withFailureHandler') return fn => { runner.failure = fn; return proxy; };
    return (...args) => {
      calls.push({name: key, args});
      const respond = () => {
        try { runner.success?.((overrides[key] || defaults[key])(...args)); }
        catch (error) { runner.failure?.(error); }
      };
      if (key === 'runPracticeSelfTest' && deferStart) starts.push(respond);
      else respond();
    };
  }}); return proxy; };
  const google = {script: {}}; Object.defineProperty(google.script, 'run', {get: makeRunner});
  vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {window, document: {getElementById: id => elements[id]}, google});
  const send = (patch = {}, event = {}) => listeners.message({source: top, origin, data: {channel: 'asme-practice-self-test-v1', nonce, mode: 'rehearsal', type: 'status', requestId: '0123456789abcdef', ...patch}, ...event});
  return {calls, messages, send, finishStart: () => starts.shift()()};
}

test('the Google page reads status on load and starts a run only on a trusted Hub request', () => {
  const p = page({deferStart: true});
  assert.deepEqual(p.calls.map(call => call.name), ['getAnnualSetupConfig', 'getPracticeSelfTestStatus']);
  assert.deepEqual(p.calls[0].args, ['', 'rehearsal']);
  assert.equal(p.messages[0].data.type, 'ready');
  assert.equal(p.messages[0].data.workspaceSaved, true);
  assert.equal(p.messages[0].target, 'https://asme-osu.github.io');
  for (const [patch, event] of [[{nonce: 'wrong'}, {}], [{mode: 'production'}, {}], [{requestId: 'nope'}, {}], [{type: 'run'}, {origin: 'https://evil.example'}], [{type: 'run'}, {source: {}}], [{type: 'save'}, {}]]) p.send(patch, event);
  assert.equal(p.calls.length, 2);
  p.send({type: 'run'});
  assert.deepEqual(p.calls[2], {name: 'runPracticeSelfTest', args: ['rehearsal', 'rev-1']});
  p.send({type: 'run', requestId: 'fedcba9876543210'});
  assert.equal(p.calls.filter(call => call.name === 'runPracticeSelfTest').length, 1, 'one start while a reply is pending');
  p.finishStart();
  assert.deepEqual(p.messages.at(-1).data.status, running);
  p.send({type: 'run', requestId: '1234567890abcdef'});
  assert.equal(p.calls.filter(call => call.name === 'runPracticeSelfTest').length, 2, 'a successful reply permits a new start');
  p.finishStart();
  assert.equal(p.messages.at(-1).data.requestId, '1234567890abcdef');
  p.send({type: 'status', requestId: 'fedcba9876543210'});
  assert.equal(p.messages.at(-1).data.requestId, 'fedcba9876543210');
  assert.doesNotMatch(html, /<form|<button|saveAnnualSetupConfig|runAnnualSetup/);
});

test('the Google page reports an unsaved workspace and lets a refused start be retried', () => {
  assert.equal(page({config: {workspaceMode: 'production', rootFolderId: 'r', controlCenterId: 'c', configRevision: 'x'}}).messages[0].data.workspaceSaved, false);
  let busy = true;
  const p = page({overrides: {runPracticeSelfTest: () => { if (busy) throw new Error('Annual setup is busy, try again in a minute'); return running; }}});
  p.send({type: 'run'});
  assert.equal(p.messages.at(-1).data.type, 'error');
  assert.match(p.messages.at(-1).data.message, /busy/);
  busy = false;
  p.send({type: 'run'});
  assert.equal(p.messages.at(-1).data.type, 'status');
});

test('doGet serves the self-test page only for Practice with a nonce and no year binding', () => {
  assert.match(server, /input\.embed==='selftest'/);
  assert.match(server, /input\.mode!=='rehearsal'\|\|year\|\|expectedRunKey/);
  assert.match(server, /createHtmlOutputFromFile\('EmbeddedSelfTest'\)/);
  assert.ok(server.indexOf("input.embed==='selftest'") < server.indexOf("if(input.embed){"), 'the self-test branch runs before the year-bound embed check');
});
