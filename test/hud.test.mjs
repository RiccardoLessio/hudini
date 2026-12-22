import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LANGS, pickLang } from "../src/i18n.mjs";
import { demo } from "../tools/demo.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const rows = (s) => s.replace(/\x1b\[[0-9;]*m/g, "").trimEnd().split("\n");

test("all languages have the same keys", () => {
  for (const [code, t] of Object.entries(LANGS)) {
    assert.deepEqual(Object.keys(t).sort(), Object.keys(LANGS.en).sort(), code);
    assert.equal(t.days.length, 7, code);
    for (const v of Object.values(t).flat()) assert.match(v, /^[\x20-\x7e\u00a0-\u024f]+$/, `${code}: ${v}`);
  }
});

test("every text used by the HUD exists", () => {
  const used = [...fs.readFileSync(path.join(ROOT, "src/hudini.mjs"), "utf8").matchAll(/\bT\.(\w+)/g)].map((m) => m[1]);
  for (const k of used) assert.ok(k in LANGS.en, k);
});

test("language choice", () => {
  assert.equal(pickLang("fr-CA"), "fr");
  assert.equal(pickLang("de"), "en");
  assert.equal(pickLang("constructor"), "en");
  assert.ok(pickLang() in LANGS);
});

for (const lang of Object.keys(LANGS)) test(`panel in ${lang}`, () => {
  for (const ctx of [0, 23, 60, 78, 95, 100]) for (const columns of [88, 102, 134]) {
    const r = rows(demo({ lang, ctx, columns }));
    assert.equal(new Set(r.map((x) => x.length)).size, 1, `crooked border: ${lang} ${ctx}% ${columns}\n${r.join("\n")}`);
    assert.ok(r.join("\n").includes(LANGS[lang].context) && r.join("\n").includes(LANGS[lang].week));
    assert.doesNotMatch(r.join("\n"), /undefined|NaN|null|HUD:/);
    assert.ok(!r.join("\n").includes("Alex"), "the name must not show by default");
  }
  const small = rows(demo({ lang, columns: 60 }));
  assert.ok(small.every((x) => x.length <= 60) && small[1].startsWith("ctx"));
});

test("missing or broken input still prints something", () => {
  for (const input of ["", "{", "[]", "null", "{\"context_window\":{\"used_percentage\":\"x\"}}"]) {
    const out = demo({ input });
    assert.ok(out.trim().length > 0);
    assert.doesNotMatch(out, /undefined|NaN|HUD:/);
  }
  assert.ok(demo({ week: false }).includes(LANGS.en.noData));
});
