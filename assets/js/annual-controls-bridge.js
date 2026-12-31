import {annualEventControlsUrl} from './annual-readiness.js?v=20261230handoff';

const CHANNEL = 'asme-annual-controls-v1';
const HUB_ORIGIN = 'https://asme-osu.github.io';
const googleOrigin = value => /^https:\/\/(?:script\.google\.com|script\.googleusercontent\.com|[a-z0-9-]+-script\.googleusercontent\.com)$/.test(value);
const fields = ['year', 'mode', 'runKey', 'configRevision'];

// HTML Service nests its sandbox inside Google's outer frame. Check ancestry,
// rather than accepting an unrelated Google window with the same message shape.
export function annualControlsSourceMatches(source, frameWindow) {
  if (!source || !frameWindow) return false;
  try {
    for (let depth = 0; source && depth < 8; depth++) {
      if (source === frameWindow) return true;
      const parent = source.parent;
      if (parent === source) return false;
      source = parent;
    }
  } catch { /* An inaccessible/unrelated window never authorizes an action. */ }
  return false;
}

export function runEmbeddedAnnualAction(options, environment = {}) {
  const win = environment.window || window, doc = environment.document || document;
  const random = environment.crypto || globalThis.crypto;
  const schedule = environment.setTimeout || setTimeout, cancel = environment.clearTimeout || clearTimeout;
  return new Promise((resolve, reject) => {
    let frame, timer, target, started = false, settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true; cancel(timer); win.removeEventListener('message', receive); frame?.remove();
      if (error) reject(error); else resolve(value);
    };
    const expired = () => finish(Error(started && removal ? 'Google has not confirmed the removal. Wait a few minutes, then choose Remove this practice run again.' : started ? 'Google has not confirmed the action. Check connections before retrying; keep the same year and files.' : 'Google could not open the in-Hub controls. Use Chrome’s ASME profile with only the chapter account, or choose Open event update controls under Google sign-in or connection help. No connection action was sent.'));
    const nightly = ['nightly_enable', 'nightly_stop'].includes(options.action);
    const removal = options.action === 'remove';
    const context = Object.fromEntries(fields.map(key => [key, options.context?.[key]]));
    function receive(event) {
      const data = event.data;
      if (settled || !googleOrigin(event.origin) || !annualControlsSourceMatches(event.source, frame?.contentWindow) || !data || data.channel !== CHANNEL || data.nonce !== nonce || !fields.every(key => data[key] === context[key])) return;
      if (target && target !== event.source) return;
      try {
        options.assertContext();
        if (data.type === 'ready' && !started) {
          if (nightly && data.nightlyAvailable !== true) throw Error('Ask the President to update the chapter’s Google setup before changing auto-close past events.');
          if (removal && data.removalAvailable !== true) throw Error('Ask the President to update the chapter’s Google setup before removing a practice run. Nothing was removed.');
          options.assertBeforeSend?.();
          target = event.source; started = true; cancel(timer); timer = schedule(expired, 390000);
          target.postMessage({channel: CHANNEL, nonce, ...context, type: 'run', action: options.action, ...(['stop', 'nightly_stop'].includes(options.action) ? {confirmStop: true} : {}), ...(removal ? {confirmRemove: true} : {})}, event.origin);
        } else if (started && data.type === 'result') finish(null, data.report);
        else if (data.type === 'error') finish(Error(typeof data.message === 'string' ? data.message.slice(0, 2000) : 'Google could not complete this action. Check connections before retrying.'));
      } catch (error) { finish(error); }
    }
    let nonce;
    try {
      if (win.location.origin !== HUB_ORIGIN) throw Error('In-Hub Google controls are available on the live Officer Hub. Use the manual fallback for a local preview.');
      if (!['connect', 'stop', 'nightly_enable', 'nightly_stop', 'remove'].includes(options.action) || (removal && (options.confirmRemove !== true || options.context?.mode !== 'rehearsal')) || (['stop', 'nightly_stop'].includes(options.action) && options.confirmStop !== true)) throw Error('Confirm the selected action before continuing.');
      options.assertContext();
      nonce = Array.from(random.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      const url = new URL(annualEventControlsUrl(options.url, options.context));
      url.searchParams.set('embed', 'hub'); url.searchParams.set('nonce', nonce);
      if (nightly) url.searchParams.set('nightly', '1');
      frame = doc.createElement('iframe'); frame.hidden = true; frame.title = 'Google annual connection'; frame.referrerPolicy = 'no-referrer';
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
      frame.src = url.href;
      win.addEventListener('message', receive); timer = schedule(expired, 30000); doc.body.append(frame);
    } catch (error) { finish(error); }
  });
}

export function validatePracticeRemoval(value, context) {
  const folders = ['trashed', 'already_trashed', 'missing'];
  if (!plainObject(value) || value.version !== 1 || value.removed !== true || value.year !== context.year || value.runKey !== context.runKey || !folders.includes(value.folder)) throw Error('Google did not confirm the removal. Try removing this practice run again.');
  return {folder: value.folder};
}

// Practice self-test: a hidden, message-gated Google frame that reads status
// and, only on an explicit Hub request, starts one run. It never receives a
// token and only answers the live Hub window that created it.
const SELF_TEST_CHANNEL = 'asme-practice-self-test-v1';
const plainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const boundedText = (value, max) => typeof value === 'string' && value.length <= max;
const count = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
function validChecks(list, max) {
  return Array.isArray(list) && list.length <= max && list.every(check => plainObject(check) && (check.id === undefined || (boundedText(check.id, 40) && /^[A-Za-z]+$/.test(check.id))) && boundedText(check.label, 200) && typeof check.pass === 'boolean' && boundedText(check.detail, 600));
}
export function validatePracticeSelfTestStatus(value) {
  const invalid = () => Error('Google returned an unexpected self-test status. Try again in a minute.');
  if (!plainObject(value) || typeof value.running !== 'boolean' || typeof value.cleanupPending !== 'boolean' || (value.finishing !== undefined && typeof value.finishing !== 'boolean')) throw invalid();
  const last = value.last;
  const runId = value => value === undefined || value === '' || (typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value));
  if (last !== null && last !== undefined && (!plainObject(last) || !boundedText(last.at, 40) || Number.isNaN(Date.parse(last.at)) || !count(last.elapsedSeconds, 86400) || typeof last.pass !== 'boolean' || !validChecks(last.checks, 20) || (last.exportImports !== undefined && !boundedText(last.exportImports, 300)) || !runId(last.runId) || (last.testVersion !== undefined && !count(last.testVersion, 1000)))) throw invalid();
  // A result may only claim a pass when every listed check passed.
  if (last && last.pass && !last.checks.every(check => check.pass)) throw invalid();
  const progress = value.progress;
  if (progress !== undefined && (!plainObject(progress) || !runId(progress.runId) || !boundedText(progress.step, 120) || !count(progress.stepNumber, 20) || !count(progress.stepCount, 20) || !count(progress.elapsedSeconds, 86400) || !count(progress.checkCount, 20) || !validChecks(progress.done, 20) || (progress.retry !== undefined && !boundedText(progress.retry, 300)))) throw invalid();
  return JSON.parse(JSON.stringify({running: value.running, finishing: value.finishing === true, cleanupPending: value.cleanupPending, last: last || null, ...(progress ? {progress} : {})}));
}
export function practiceSelfTestUrl(base, nonce) {
  let url; try { url = new URL(base); } catch { throw Error('The chapter’s Annual Setup link is not configured.'); }
  if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || url.username || url.password || url.port || !/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(url.pathname) || !/^[a-f0-9]{64}$/.test(nonce)) throw Error('The chapter’s Annual Setup link is not configured.');
  url.search = ''; url.hash = '';
  url.searchParams.set('embed', 'selftest'); url.searchParams.set('mode', 'rehearsal'); url.searchParams.set('nonce', nonce);
  return url.href;
}
export function openPracticeSelfTest(options, environment = {}) {
  const win = environment.window || window, doc = environment.document || document;
  const random = environment.crypto || globalThis.crypto;
  const schedule = environment.setTimeout || setTimeout, cancel = environment.clearTimeout || clearTimeout;
  const hex = bytes => Array.from(random.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
  const pending = new Map();
  let frame, target, targetOrigin, closed = false, readyTimer, resolveReady, rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  ready.catch(() => {});
  const nonce = hex(32);
  function close(error = Error('The automatic check was closed.')) {
    if (closed) return;
    closed = true; cancel(readyTimer); win.removeEventListener('message', receive); frame?.remove();
    rejectReady(error);
    for (const {reject, timer} of pending.values()) { cancel(timer); reject(error); }
    pending.clear();
  }
  function receive(event) {
    const data = event.data;
    if (closed || !googleOrigin(event.origin) || !annualControlsSourceMatches(event.source, frame?.contentWindow) || !plainObject(data) || data.channel !== SELF_TEST_CHANNEL || data.nonce !== nonce || data.mode !== 'rehearsal') return;
    if (target && target !== event.source) return;
    const message = typeof data.message === 'string' ? data.message.slice(0, 500) : 'Google could not complete the automatic check. Try again in a minute.';
    if (data.type === 'ready' && !target) {
      try {
        const status = validatePracticeSelfTestStatus(data.status);
        target = event.source; targetOrigin = event.origin; cancel(readyTimer);
        resolveReady({workspaceSaved: data.workspaceSaved === true, status});
      } catch (error) { close(error); }
      return;
    }
    if (data.type === 'error' && !data.requestId && !target) { close(Error(message)); return; }
    const request = pending.get(data.requestId);
    if (!request) return;
    pending.delete(data.requestId); cancel(request.timer);
    if (data.type === 'status') {
      try { request.resolve(validatePracticeSelfTestStatus(data.status)); } catch (error) { request.reject(error); }
    } else request.reject(Error(message));
  }
  function request(type) {
    if (closed) return Promise.reject(Error('The automatic check was closed.'));
    if (!target) return Promise.reject(Error('Google is still connecting. Try again in a moment.'));
    if (!['status', 'run'].includes(type)) return Promise.reject(Error('Unsupported self-test request.'));
    return new Promise((resolve, reject) => {
      const requestId = hex(8);
      const timer = schedule(() => { pending.delete(requestId); reject(Error(type === 'run' ? 'Google has not confirmed the start. Wait a minute, then check the status before trying again.' : 'Google did not answer. Checking again shortly.')); }, type === 'run' ? 90000 : 60000);
      pending.set(requestId, {resolve, reject, timer});
      target.postMessage({channel: SELF_TEST_CHANNEL, nonce, mode: 'rehearsal', type, requestId}, targetOrigin);
    });
  }
  try {
    if (win.location.origin !== HUB_ORIGIN) throw Error('The automatic check runs on the live Officer Hub.');
    const url = practiceSelfTestUrl(options.url, nonce);
    frame = doc.createElement('iframe'); frame.hidden = true; frame.title = 'Google Practice self-test'; frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
    frame.src = url;
    win.addEventListener('message', receive);
    readyTimer = schedule(() => close(Error('Google could not open the automatic check here. Use Chrome’s ASME profile with only the chapter account signed in, then try again.')), 30000);
    doc.body.append(frame);
  } catch (error) { close(error); }
  return {ready, request, close: () => close()};
}
