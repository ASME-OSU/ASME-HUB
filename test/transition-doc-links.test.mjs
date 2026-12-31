import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// Every doc the transition guide links to must exist at that path (not a "moved" stub),
// and any #section it names must exist in that file.
const source = readFileSync(new URL("../assets/js/transition.js", import.meta.url), "utf8");
const docs = new URL("../docs/officer-transition/", import.meta.url);
const slug = heading => heading.trim().toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\w\- ]/gu, "").replace(/ /g, "-");

test("transition guide help links point at existing, non-stub docs and sections", () => {
  const targets = new Set([
    ...[...source.matchAll(/docs\/officer-transition\/([\w./-]+\.md(?:#[\w-]+)?)/g)].map(m => m[1]),
    ...[...source.matchAll(/\[\s*"([\w./-]+\.md(?:#[\w-]+)?)"/g)].map(m => m[1]),
  ]);
  for (const anchor of [...source.matchAll(/studentGuide\("([\w-]+)"\)/g)].map(m => m[1])) targets.add(`student-walkthrough.md#${anchor}`);
  assert.ok(targets.size >= 6, "found the guide's doc links");
  for (const target of targets) {
    const [file, section] = target.split("#");
    const url = new URL(file, docs);
    assert.ok(existsSync(url), `${file} exists`);
    const text = readFileSync(url, "utf8");
    assert.doesNotMatch(text.slice(0, 400), /This guide moved to/, `${file} is the real document, not a moved stub`);
    if (section) {
      const anchors = new Set([...text.matchAll(/^#{1,6}\s+(.*)$/gm)].map(m => slug(m[1])));
      for (const m of text.matchAll(/<a name="([^"]+)"/g)) anchors.add(m[1]);
      assert.ok(anchors.has(section), `${file}#${section} exists`);
    }
  }
});

test("Hub wording matches the President's quick start", () => {
  const source = readFileSync(new URL("../assets/js/transition.js", import.meta.url), "utf8");
  assert.match(source, /"Preview next step"/);
  assert.doesNotMatch(source, /"Read ahead"|Open Google setup/);
  assert.match(source, /"Open event update controls ↗"/);
  assert.match(source, /isn’t saved until you add one/);
  assert.match(source, /search for “Practice workspace”/);
  // The Newsletter Builder’s menus changed; these names no longer exist there.
  const steps = readFileSync(new URL("../assets/js/transition-steps.js", import.meta.url), "utf8");
  assert.doesNotMatch(source + steps, /Templates → |Announce → |Builder → Settings|Open event update controls\. Choose/);
});

test("answer cards offer only the three main answers", () => {
  const source = readFileSync(new URL("../assets/js/transition.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /"Other answers"/);
  assert.match(source, /\["passed", "✓ Done"\], \["unable", "Need help"\], \["skipped", "Doesn’t apply"\]/);
  assert.match(source, /needs_recheck: "Check again: something changed after you answered/);
});
