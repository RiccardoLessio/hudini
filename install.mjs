#!/usr/bin/env node
// Installs Hudini in ~/.claude/hud and turns it on in ~/.claude/settings.json.
// Usage: node install.mjs [--lang en|fr|es|it] [--show-name] [--force] [--no-mascot]
// It never overwrites an existing status line unless you pass --force, and it backs up settings.json first.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LANGS, pickLang } from "./src/i18n.mjs";

const args = process.argv.slice(2), has = (a) => args.includes(a);
const stop = (m) => { console.error(m); process.exit(1); };
const wanted = has("--lang") ? args[args.indexOf("--lang") + 1] : undefined;
if (has("--lang") && !Object.hasOwn(LANGS, wanted || "")) stop(`Unknown language. Available: ${Object.keys(LANGS).join(", ")}`);
const claude = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "src"), dest = path.join(claude, "hud"), file = path.join(claude, "settings.json");

let text = "", settings = {};
if (fs.existsSync(file)) {
  text = fs.readFileSync(file, "utf8");
  try { settings = JSON.parse(text.replace(/^\uFEFF/, "") || "{}"); } catch { stop(`${file} is not valid JSON: fix it first, nothing was changed.`); }
}
const command = `node "${path.join(dest, "hudini.mjs").replace(/\\/g, "/")}"`;
if (settings.statusLine && settings.statusLine.command !== command && !has("--force")) stop(`You already have a status line:\n  ${settings.statusLine.command}\nRun again with --force to replace it. Nothing was changed.`);
if (fs.existsSync(path.join(dest, "hudini.mjs")) && settings.statusLine?.command !== command && !has("--force")) stop(`${dest} already contains a hudini.mjs. Run again with --force to replace it. Nothing was changed.`);

fs.mkdirSync(path.join(dest, "mascot"), { recursive: true });
for (const f of ["hudini.mjs", "hudini-week.mjs", "i18n.mjs"]) fs.copyFileSync(path.join(src, f), path.join(dest, f));
const conf = path.join(dest, "config.json");
let old = {};
try { old = JSON.parse(fs.readFileSync(conf, "utf8")); } catch {}
const config = { lang: wanted || old.lang || pickLang(), showName: has("--show-name") || old.showName === true, mascot: !has("--no-mascot") };
fs.writeFileSync(conf, JSON.stringify(config, null, 2) + "\n");

let mascot = has("--no-mascot") ? "text face" : "text face (the animated mascot needs Windows)";
if (process.platform === "win32" && !has("--no-mascot")) {
  for (const f of ["Mascot.cs", "ActivityLog.cs", "Overlay.cs", "build.cmd"]) fs.copyFileSync(path.join(src, "mascot", f), path.join(dest, "mascot", f));
  const csc = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"), at = (f) => path.join(dest, "mascot", f);
  const r = spawnSync(csc, ["/nologo", "/target:winexe", "/optimize+", "/platform:x64", "/r:System.Web.Extensions.dll", `/out:${at("mascot.exe")}`, at("Mascot.cs"), at("ActivityLog.cs"), at("Overlay.cs")], { encoding: "utf8" });
  mascot = r.status === 0 ? "animated, built from source" : `not built, text face instead (close all Claude Code windows if you are updating)\n${r.stdout || r.error?.message || ""}`;
}

if (text) fs.writeFileSync(`${file}.backup-${new Date().toISOString().replace(/[:.]/g, "-")}`, text);
settings.statusLine = { type: "command", command, padding: 0, refreshInterval: 30 };
fs.writeFileSync(file, JSON.stringify(settings, null, 2) + "\n");
console.log(`Hudini installed in ${dest}\nLanguage: ${config.lang}\nMascot: ${mascot}\nOpen a new Claude Code chat to see it.`);
