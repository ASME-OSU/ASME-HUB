import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
const gisStyleHash = "'sha256-88QphsXJQwxKP9xXR175ZSMzpaq6Swzj9u3QQ+G2Wig='";
const directives = new Map(meta?.[1].split(";").map(line => line.trim().split(/\s+/)).filter(([name]) => name).map(([name, ...sources]) => [name, sources]));

test("Hub CSP precedes shell resources and blocks inline scripts, plugins, and injected bases", () => {
  assert.ok(meta, "CSP meta tag exists");
  assert.ok(meta.index < html.search(/<(?:link|script)\b/i), "CSP comes before the first subresource");
  assert.deepEqual(directives.get("default-src"), ["'self'"]);
  assert.deepEqual(directives.get("base-uri"), ["'none'"]);
  assert.deepEqual(directives.get("object-src"), ["'none'"]);
  assert.deepEqual(directives.get("form-action"), ["'self'"]);
  assert.deepEqual(directives.get("worker-src"), ["'self'"]);
  assert.doesNotMatch(html, /<script\b(?![^>]*\bsrc=)|<[^>]+\son[a-z]+\s*=/i);
  for (const directive of ["script-src", "style-src", "connect-src", "frame-src"]) {
    for (const source of directives.get(directive)) {
      const isGisStyleHash = directive === "style-src" && source === gisStyleHash;
      assert.ok(isGisStyleHash || source === "'self'" || /^https:\/\/[^*]+$/.test(source), `${directive} has unexpected source ${source}`);
    }
  }
});

test("Hub CSP permits Sheets, Google OAuth, annual setup, and chapter feed requests", () => {
  assert.deepEqual(directives.get("script-src"), [
    "'self'", "https://docs.google.com/spreadsheets/d/", "https://accounts.google.com/gsi/client",
  ]);
  assert.deepEqual(directives.get("style-src"), ["'self'", "https://accounts.google.com/gsi/style", gisStyleHash]);
  assert.deepEqual(directives.get("connect-src"), [
    "'self'", "https://asme-osu.github.io", "https://accounts.google.com/gsi/", "https://script.googleapis.com/v1/scripts/",
    "https://script.google.com/macros/s/", "https://script.googleusercontent.com/macros/echo",
  ]);
  assert.deepEqual(directives.get("frame-src"), [
    "https://accounts.google.com/gsi/", "https://script.google.com/macros/s/", "https://script.googleusercontent.com",
  ]);
});
