import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkAssetReferences } from "../scripts/lib/asset-references.mjs";

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "hub-assets-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const put = (name, value = "") => {
    const target = join(directory, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, value);
  };
  const cache = (...entries) => put("sw.js", `const SHELL_ASSETS = ${JSON.stringify(entries)};`);
  put("index.html", '<script src="assets/js/main.js?v=2"></script>');
  put("manifest.webmanifest", JSON.stringify({ icons: [{ src: "assets/icon.png?v=1" }] }));
  put("assets/icon.png");
  put("assets/js/main.js", `import './test.js?v=1';
import {
  helper
} from "./nested/helper.js?v=2";
const later = import(
  "./nested/later.js?v=3"
);`);
  put("assets/js/test.js");
  put("assets/js/nested/helper.js");
  put("assets/js/nested/later.js");
  return { directory, put, cache, check: () => checkAssetReferences(directory) };
}

const matchingAssets = [
  "./assets/js/main.js?v=2",
  "./assets/icon.png?v=1",
  "./assets/js/test.js?v=1",
  "./assets/js/nested/helper.js?v=2",
  "./assets/js/nested/later.js?v=3",
];

test("the shell matches HTML, manifest icons and static or dynamic module queries", (t) => {
  const { cache, check } = fixture(t);
  cache(...matchingAssets);
  assert.deepEqual(check(), { errors: [], warnings: [] });
});

test("asset validation names missing and mismatched versions in both directions", (t) => {
  const { put, cache, check } = fixture(t);
  put("assets/cache-only.png");
  cache(
    "./assets/js/main.js?v=1",
    ...matchingAssets.slice(1, 4),
    "./assets/cache-only.png?v=1",
  );
  const { errors } = check();
  assert.equal(errors.length, 3);
  assert.match(errors[0], /assets\/js\/main\.js:.*v=2.*v=1/);
  assert.match(errors[1], /assets\/js\/nested\/later\.js:.*no version/);
  assert.match(errors[2], /assets\/cache-only\.png:.*no version.*v=1/);
});

test("an unreferenced asset only warns and CSS references and font licenses are retained", (t) => {
  const { put, cache, check } = fixture(t);
  cache(...matchingAssets, "./assets/css/style.css");
  put("assets/css/style.css", ".logo { background-image: url(../images/logo.png); }");
  put("assets/images/logo.png");
  put("assets/images/logo.png.old");
  put("assets/fonts/FONT-OFL.txt");
  assert.deepEqual(check(), {
    errors: [],
    warnings: ["Unreferenced asset: assets/images/logo.png.old"],
  });
});


test("multiple versions of a file fail even when all copies are in the cache", (t) => {
  const { put, cache, check } = fixture(t);
  put("assets/js/other.js", 'import("./main.js?v=1");');
  cache(...matchingAssets, "./assets/js/main.js?v=1", "./assets/js/other.js");
  assert.match(check().errors[0], /assets\/js\/main\.js: expected one matching version/);
});
