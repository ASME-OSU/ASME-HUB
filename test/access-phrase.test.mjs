import test from "node:test";
import assert from "node:assert/strict";
import { createHash, pbkdf2Sync, webcrypto } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createAccessConfig } from "../scripts/hash-access-phrase.mjs";

const app = readFileSync(new URL("../assets/js/app.js", import.meta.url), "utf8");
const phrase = "fictional violet meadow bicycle";
const passwordSha256 = createHash("sha256").update(phrase).digest("hex");

function accessForm(access) {
  let now = 1000000;
  let unlocks = 0;
  const store = new Map();
  const button = { disabled: false, firstChild: { textContent: "" } };
  const error = { textContent: "" };
  const password = { value: "", select() {} };
  let submit;
  const context = vm.createContext({
    window: { crypto: webcrypto },
    config: { access },
    TextEncoder,
    atob,
    Date: { now: () => now },
    accessAttemptsKey: "asmeHubAccessAttempts",
    sessionStorage: {
      getItem: (key) => store.get(key),
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
    elements: {
      accessForm: { addEventListener(_name, listener) { submit = listener; }, querySelector: () => button },
      accessError: error,
      password,
    },
    unlockDashboard: async () => { unlocks += 1; },
  });
  const verifier = app.slice(app.indexOf("  async function verifyAccessPhrase"), app.indexOf("  function cloneConfiguredSources"));
  const form = app.slice(app.indexOf('  elements.accessForm.addEventListener("submit"'), app.indexOf("  elements.passwordToggle.addEventListener"));
  vm.runInContext(verifier + form, context);
  return {
    async attempt(value) {
      password.value = value;
      await submit({ preventDefault() {} });
      return error.textContent;
    },
    advance(ms) { now += ms; },
    get unlocks() { return unlocks; },
    store,
  };
}

test("the generator produces salted PBKDF2 configuration the access form accepts", async () => {
  const first = createAccessConfig(phrase);
  const second = createAccessConfig(phrase);
  assert.equal(first.kdf, "PBKDF2-SHA256");
  assert.equal(first.iterations, 600000);
  assert.equal(Buffer.from(first.salt, "base64").length, 16);
  assert.equal(Buffer.from(first.hash, "base64").length, 32);
  assert.equal(first.sessionHours, 12);
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);

  const form = accessForm(first);
  assert.match(await form.attempt(phrase.toUpperCase()), /does not match/);
  assert.equal(form.unlocks, 0);
  assert.equal(await form.attempt(`  ${phrase}  `), "");
  assert.equal(form.unlocks, 1);
});

test("legacy digests work and invalid KDF settings cannot fall back to them", async () => {
  const legacy = accessForm({ passwordSha256 });
  assert.match(await legacy.attempt("wrong"), /does not match/);
  assert.equal(await legacy.attempt(phrase), "");
  assert.equal(legacy.unlocks, 1);

  for (const access of [
    { kdf: "unsupported", passwordSha256 },
    { kdf: "PBKDF2-SHA256", salt: "invalid", hash: "", iterations: 600000, passwordSha256 },
  ]) {
    const invalid = accessForm(access);
    assert.match(await invalid.attempt(phrase), /configuration is invalid/);
    assert.equal(invalid.unlocks, 0);
  }
});

test("an upgraded digest accepts the same phrase, and the digest itself does not unlock", async () => {
  const salt = Buffer.alloc(16, 7);
  const access = {
    kdf: "PBKDF2-SHA256", prehash: "SHA-256", salt: salt.toString("base64"), iterations: 1000,
    hash: pbkdf2Sync(Buffer.from(passwordSha256, "hex"), salt, 1000, 32, "sha256").toString("base64"),
  };
  const form = accessForm(access);
  assert.match(await form.attempt("wrong"), /does not match/);
  assert.match(await form.attempt(passwordSha256), /does not match/);
  assert.equal(await form.attempt(phrase), "");
  assert.equal(form.unlocks, 1);
  assert.match(await accessForm({ ...access, prehash: "MD5" }).attempt(phrase), /configuration is invalid/);
});

test("the deployed configuration uses salted PBKDF2 and carries no fast digest", () => {
  const context = { window: {} };
  vm.runInNewContext(readFileSync(new URL("../assets/js/config.js", import.meta.url), "utf8"), context);
  const { access } = context.window.ASME_HUB_CONFIG;
  assert.equal(access.kdf, "PBKDF2-SHA256");
  assert.ok(access.iterations >= 600000);
  assert.equal(access.passwordSha256, undefined);
});

test("the fifth failure starts a per-tab cooldown that increases and clears after success", async () => {
  const form = accessForm({ passwordSha256 });
  for (let attempt = 0; attempt < 4; attempt++) {
    assert.doesNotMatch(await form.attempt("wrong"), /Wait/);
  }
  assert.match(await form.attempt("wrong"), /Wait 1 second/);
  assert.match(await form.attempt(phrase), /Too many incorrect attempts/);
  assert.equal(form.unlocks, 0);
  assert.equal(JSON.parse(form.store.get("asmeHubAccessAttempts")).failures, 5);
  form.advance(1000);
  assert.match(await form.attempt("wrong"), /Wait 2 seconds/);
  form.advance(2000);
  assert.equal(await form.attempt(phrase), "");
  assert.equal(form.unlocks, 1);
  assert.equal(form.store.has("asmeHubAccessAttempts"), false);
  assert.doesNotMatch(await form.attempt("wrong"), /Wait/);
});

test("the generator refuses noninteractive input and arguments", () => {
  const script = fileURLToPath(new URL("../scripts/hash-access-phrase.mjs", import.meta.url));
  for (const args of [[], ["fictional-argument"]]) {
    const run = spawnSync(process.execPath, [script, ...args], { input: phrase, encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /without arguments.*hidden prompt/);
    assert.doesNotMatch(run.stderr, /fictional/);
  }
});
