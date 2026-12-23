#!/usr/bin/env node
// Handoff: saves the project of a chat so that another Claude Code session (another computer, another person) can carry on.
// Everything is done by this script, without spending tokens; the short summary is optional and comes last, when the files are already safe.
//   node hudini-handoff.mjs ask  <session id> <transcript> <folder> <week|five> <percent>   asks first (started by the HUD), then saves
//   node hudini-handoff.mjs save <session id> [--summary]                                   saves now, prints the folder (used by /handoff)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { HANDOFF, pickLang } from "./i18n.mjs";

const HOME = os.homedir(), WIN = process.platform === "win32", MAC = process.platform === "darwin";
const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, ".claude");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = (() => { try { return JSON.parse(fs.readFileSync(path.join(HERE, "config.json"), "utf8")); } catch { return {}; } })();
const LANG = pickLang(process.env.HUDINI_LANG || CONFIG.lang), T = HANDOFF[LANG];
const MAX_FILE = 20e6, MAX_TOTAL = 200e6, MAX_FILES = 500, MAX_SCAN = 20000;

// ── what must never leave the computer ──────────────────────────────────────
// quantifiers are bounded and tokens must start a word: no slow matching on huge files
const TOKENS = /-----BEGIN [A-Z ]{0,30}PRIVATE KEY|(?<![\w-])(?:sk-(?=[\w-]{0,80}\d)[\w-]{16,}|[sr]k_(?:live|test)_\w{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abeprs]-[\w-]{10,}|A[KS]IA[0-9A-Z]{16}|AIza[\w-]{35}|npm_\w{30,}|hf_\w{30,}|\d{8,10}:[\w-]{35}(?![\w-])|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/;
const WORD = "(?:password|passwd|passphrase|passwort|contrase\\u00f1a|pwd|pass|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?)";
// inside files: a quoted value given to a password-like name, the same without quotes in configuration files, user:password@ in an address.
// The name must end there (not token_type, tokenizer, compass) and the value must not be a common constant, an address or a small number
const NAME = `(?<![a-z])(?:[\\w.-]{0,40}(?:[_.-]|(?<=[a-z0-9])))?${WORD.replace("|pass|", "|(?<![a-z])pass|")}(?:[_-]?(?:value|string|key|\\d{1,3}))?`;
const HARMLESS = `(?:string|include|same-origin|omit|bearer|basic|text|number|boolean|optional|required|null|true|false|none|undefined|https?://[^\\s"'\`@]*|\\d{1,5})`;
const QUOTED = new RegExp(`${NAME}["']?\\]?\\s{0,5}(?::|=>|=)\\s{0,5}["'\`](?!${HARMLESS}["'\`])(?![^"'\`\\n]{0,80}(?:passw|secret|token|your|example|change|xxx|\\$\\{|\\{\\{))[^"'\`\\s<>]{4,200}["'\`]`, "i");
const BARE = new RegExp(`^[+\\- ]?[ \\t]{0,20}(?:export )?${NAME}[ \\t]{0,5}[:=][ \\t]{0,5}(?!["'$<{\\s]|${HARMLESS}\\s*$)\\S{4,}`, "im");
const LOGIN = /:\/\/[^\s/:@"'<>]{1,100}:(?!pass(?:word)?@|\$|\{|<)[^\s/@"'<>]{3,200}@/i;
const CONFIG_FILE = /\.(env|ini|conf|cfg|cnf|properties|ya?ml|toml|txt)$|^[^.]+$/i;
const SECRET_NAME = /^(\.env(\..+)?|.+\.env|\.netrc|_netrc|\.npmrc|\.pypirc|\.pgpass|\.htpasswd|\.git-credentials|id_(rsa|dsa|ecdsa|ed25519).*|.*credentials?(\.(json|ya?ml|toml|ini|txt|csv|xml))?|.*secrets?\.(json|ya?ml|toml|ini|txt|csv)|.*passwords?\.(txt|csv|xlsx?|docx?|md|json|ya?ml)|.*\.(pem|key|pfx|p12|kdbx?|ppk|jks|keystore|session))$/i;
const SAMPLE = /\.(example|sample|template)$/i;
const SKIP_DIR = new Set(["node_modules", ".git", ".venv", "venv", "__pycache__", "dist", "build", "target", ".next", ".cache", ".pytest_cache", "$RECYCLE.BIN"]);
const secretName = (f) => SECRET_NAME.test(path.basename(f)) && !SAMPLE.test(f);
const secretText = (f, s) => TOKENS.test(s) || LOGIN.test(s) || QUOTED.test(s) || (CONFIG_FILE.test(path.basename(f)) && BARE.test(s));
const clean = (s) => String(s)
  .replace(/-----BEGIN [A-Z ]{0,30}PRIVATE KEY[\s\S]*?(-----END [A-Z ]{0,30}PRIVATE KEY[A-Z ]{0,10}-----|$)/g, `[${T.removed}]`)
  .replace(new RegExp(TOKENS.source, "g"), `[${T.removed}]`)
  .replace(/(:\/\/)[^\s/"'<>]{1,300}@/g, `$1[${T.removed}]@`)
  .replace(/(bearer\s{1,5})[\w.~+/=-]{12,}/gi, `$1[${T.removed}]`)
  .replace(new RegExp(`(${WORD}["'\`]?(?:\\s{0,5}[:=]\\s{0,5}|\\s{1,5}(?:is|\u00e8|es|est)\\s{1,5}))("[^"\\n]{4,200}"|'[^'\\n]{4,200}'|\`[^\`\\n]{4,200}\`|[^\\s"',;]{4,200})`, "gi"), `$1[${T.removed}]`);

// ── reading the chat ────────────────────────────────────────────────────────
function findTranscript(id) {
  const root = path.join(CLAUDE, "projects");
  if (!/^[\w-]+$/.test(id || "")) return null;
  try { return fs.readdirSync(root).map((d) => path.join(root, d, `${id}.jsonl`)).find((f) => fs.existsSync(f)) || null; } catch { return null; }
}

// paths written inside commands: C:\a\b.py, C:/a/b.py, /c/a/b.py, ~/a/b.py, src/b.py
function pathsIn(text, cwd) {
  const out = [];
  for (const m of String(text).slice(0, 200e3).matchAll(/"([^"\n]{3,300})"|'([^'\n]{3,300})'|([^\s"'`|<>;()=,]{3,300})/g)) out.push(toPath(m[1] || m[2] || m[3], cwd));
  return out.filter(Boolean);
}
function toPath(raw, cwd) {
  let p = String(raw).trim();
  if (!/\.\w{1,8}$/.test(p) || /[*?$\n]|:\/\//.test(p)) return null;
  if (/^~[\\/]/.test(p)) p = HOME + p.slice(1);
  if (WIN) p = p.replace(/^\/([a-z])\//i, "$1:/");
  if (/^[\\/]{2}/.test(p)) return null; // network paths can hang
  try { return path.resolve(cwd, p); } catch { return null; }
}

async function readChat(file) {
  const c = { cwd: null, start: null, talk: [], edited: new Set(), read: new Set(), named: new Set(), skills: new Set(), servers: new Set() };
  const say = (who, text) => { text = clean(text).trim(); if (text) c.talk.push({ who, text }); };
  for await (const line of readline.createInterface({ input: fs.createReadStream(file, "utf8"), crlfDelay: Infinity })) {
    let l; try { l = JSON.parse(line); } catch { continue; }
    if (!l || typeof l !== "object") continue;
    if (typeof l.cwd === "string" && l.cwd) { c.cwd = l.cwd; c.first ??= l.cwd; }
    if (l.timestamp) c.start ??= Date.parse(l.timestamp) || null;
    if (l.isMeta) continue;
    if (l.type === "attachment" && l.attachment?.type === "queued_command") { // messages typed while Claude was working
      const p = l.attachment.prompt, t = typeof p === "string" ? p : Array.isArray(p) ? p.filter((b) => b?.type === "text" && b.text).map((b) => b.text).join("\n") : "";
      if (!t.trimStart().startsWith("<")) say("user", t);
    }
    if (l.type !== "user" && l.type !== "assistant") continue;
    const content = typeof l.message?.content === "string" ? [{ type: "text", text: l.message.content }] : l.message?.content;
    for (const b of Array.isArray(content) ? content : []) {
      if (b?.type === "text" && typeof b.text === "string" && !l.isSidechain && !(l.type === "user" && b.text.trimStart().startsWith("<"))) say(l.type, b.text);
      if (b?.type !== "tool_use" || !b.input) continue;
      const cwd = c.cwd || HOME, i = b.input, f = [i.file_path, i.notebook_path].find((x) => typeof x === "string" && x);
      if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name) && f) c.edited.add(path.resolve(cwd, f));
      else if (b.name === "Read" && f) c.read.add(path.resolve(cwd, f));
      else if (typeof i.command === "string") for (const p of pathsIn(i.command, cwd)) c.named.add(p);
      if (b.name === "Skill" && i.skill) c.skills.add(String(i.skill));
      const mcp = /^mcp__(.+?)__/.exec(b.name || ""); if (mcp) c.servers.add(mcp[1]);
    }
  }
  return c;
}

// ── choosing the files ──────────────────────────────────────────────────────
const inside = (dir, f) => { const r = path.relative(dir, f); return r !== "" && !r.startsWith("..") && !path.isAbsolute(r); };
const git = (cwd, ...a) => { const r = spawnSync("git", ["-C", cwd, ...a], { encoding: "utf8", windowsHide: true, timeout: 15e3, maxBuffer: 50e6 }); return r.status === 0 ? r.stdout.trimEnd() : null; };

// too wide to be a project: the home folder, its parents, a whole drive, Documents, Desktop and the like
const same = (a, b) => path.relative(a, b) === "";
const COMMON = /^(documents?|documenti|documentos|desktop|scrivania|bureau|escritorio|downloads?|scaricati|t\u00e9l\u00e9chargements|descargas|pictures|onedrive.*|dropbox|icloud.*|google drive|library|appdata)$/i;
const wide = (dir) => same(HOME, dir) || inside(dir, HOME) || path.dirname(dir) === dir || same(documents(), dir)
  || (COMMON.test(path.basename(dir)) && (same(HOME, path.dirname(dir)) || /^onedrive/i.test(path.basename(path.dirname(dir)))));

// the project is the Git repository, or the folder where the chat began, even when the chat has since moved into a subfolder
function projectFolder(c, folder) {
  const now = path.resolve(folder || c.cwd || HOME), top = git(now, "rev-parse", "--show-toplevel");
  if (top && !wide(path.resolve(top))) return path.resolve(top);
  return c.first && inside(c.first, now) && !wide(c.first) ? path.resolve(c.first) : now;
}

// every file of a folder with its date, nearest levels first
function scan(dir) {
  const files = [], todo = [dir]; let seen = 0;
  if (wide(dir)) return { files, partial: false };
  for (let i = 0; i < todo.length; i++) {
    let entries = [];
    try { entries = fs.readdirSync(todo[i], { withFileTypes: true }); } catch {}
    for (const e of entries) {
      if (++seen > MAX_SCAN) return { files, partial: true };
      const f = path.join(todo[i], e.name);
      if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) todo.push(f); }
      else if (e.isFile()) try { files.push([f, fs.statSync(f).mtimeMs]); } catch {}
    }
  }
  return { files, partial: false };
}

function reject(f, st) {
  if (secretName(f)) return T.secret;
  if (st.size > MAX_FILE) return T.tooBig;
  return secretText(f, fs.readFileSync(f, "latin1").replaceAll("\0", "")) ? T.secret : null; // without zeros UTF-16 reads like plain text
}

function collect(c, cwd) {
  // internal files of Claude Code (chats, memory, settings, command output) stay out
  const internal = (f) => inside(CLAUDE, f) && /^(projects|sessions|history|settings|\.|file-history|shell-snapshots|todos)/.test(path.relative(CLAUDE, f))
    || path.relative(path.join(HOME, ".claude.json"), f) === "" || /[\\/]claude[\\/].+[\\/]tasks[\\/][^\\/]+\.output$/.test(f);
  const repo = git(cwd, "rev-parse", "--show-toplevel") !== null, remote = repo && git(cwd, "remote", "get-url", "origin");
  const unpushed = remote ? Number(git(cwd, "rev-list", "--count", "HEAD", "--not", "--remotes") || 0) : 0;
  const elsewhere = remote && !unpushed; // everything committed can be cloned
  const tracked = new Set(elsewhere ? (git(cwd, "ls-files", "-z") || "").split("\0").filter(Boolean).map((f) => path.resolve(cwd, f)) : []);
  const want = new Map(); // changed files first, then the others: if the limits are reached, the least useful stay out
  const add = (f, why) => { if (!want.has(f) && !internal(f)) want.set(f, why); };
  const { files, partial } = scan(cwd);
  for (const f of c.edited) add(f, "changed");
  for (const f of c.named) if (!/[\\/](node_modules|\.git)[\\/]/.test(f)) try { if (fs.statSync(f).mtimeMs >= c.start) add(f, "changed"); } catch {}
  for (const [f, at] of files) if (at >= c.start) add(f, "changed");
  const names = (...a) => (repo && git(cwd, ...a) || "").split("\0").filter(Boolean).map((f) => path.resolve(cwd, f));
  for (const f of names("diff", "HEAD", "--name-only", "-z", "--no-ext-diff", "--relative", "--", ".")) add(f, "changed"); // also what was changed before this chat
  for (const f of names("ls-files", "--others", "--exclude-standard", "-z")) add(f, "read");
  for (const f of ["CLAUDE.md", "README.md", "AGENTS.md"].map((n) => path.join(cwd, n))) add(f, "read");
  for (const f of c.read) if (!tracked.has(f) && !inside(CLAUDE, f) && !inside(os.tmpdir(), f)) add(f, "read");
  if (!elsewhere) for (const [f] of files) add(f, "read"); // nowhere else to get the project from: take all of it, within the limits
  return { want, repo, remote, unpushed, partial };
}

// uncommitted changes, byte for byte, without the parts about files with secrets. Returns [patch, number of parts left out], or null if Git could not write it
function patchOf(cwd) {
  const r = spawnSync("git", ["-C", cwd, "-c", "core.quotepath=off", "diff", "HEAD", "--binary", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/", "--relative", "--", "."], { windowsHide: true, timeout: 15e3, maxBuffer: 50e6 });
  if (r.status !== 0) return null;
  const parts = r.stdout.toString("latin1").split(/^(?=diff --git )/m).filter(Boolean);
  const good = parts.filter((p) => {
    const n = Buffer.from(p.slice(0, p.indexOf("\n")), "latin1").toString("utf8").replace(/"$/, "").split(" b/").pop();
    let no = null; try { const f = path.join(cwd, n); no = reject(f, fs.statSync(f)); } catch {} // the same rule as for the files: binary parts cannot be read here
    return !no && !secretName(n) && !secretText(n, p);
  });
  return [good.join(""), parts.length - good.length];
}

// ── writing the package ─────────────────────────────────────────────────────
function documents() {
  if (process.env.HUDINI_DOCUMENTS) return process.env.HUDINI_DOCUMENTS;
  let d = null;
  if (WIN) {
    const r = spawnSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "Personal"], { encoding: "utf8", windowsHide: true });
    d = /REG_\w+\s+(.+)/.exec(r.stdout || "")?.[1].trim().replace(/%(\w+)%/g, (m, k) => process.env[k] ?? m);
  } else if (!MAC) d = spawnSync("xdg-user-dir", ["DOCUMENTS"], { encoding: "utf8" }).stdout?.trim();
  return d && path.isAbsolute(d) && fs.existsSync(d) ? d : path.join(HOME, "Documents");
}

const list = (a) => (a.length ? a.map((x) => `- ${x}`).join("\n") : `- ${T.none}`);
const short = (s, n) => (s.length > n ? s.slice(0, n) + " [...]" : s);

export async function save(id, transcript, folder) {
  transcript = transcript && fs.existsSync(transcript) ? transcript : findTranscript(id);
  if (!transcript) throw new Error(T.noChat);
  const c = await readChat(transcript);
  if (!c.talk.length) throw new Error(T.noChat);
  c.start ??= fs.statSync(transcript).birthtimeMs;
  const cwd = projectFolder(c, folder), d = new Date(), two = (n) => String(n).padStart(2, "0");
  const name = clean(path.basename(cwd)).replace(/[^\p{L}\p{N}._-]+/gu, "-") || "project";
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const out = path.join(documents(), "Claude-Handoff", `${stamp}_${name}_${String(id).replace(/[^\w-]/g, "_").slice(0, 8)}`);
  fs.mkdirSync(path.join(out, "files"), { recursive: true });

  // the conversation first: it is the part that cannot be rebuilt
  fs.writeFileSync(path.join(out, "CONVERSATION.md"), `# ${T.conversation}\n\n` + c.talk.map((m) => `## ${m.who === "user" ? T.user : "Claude"}\n\n${m.text}\n`).join("\n"));

  const { want, repo, remote, unpushed, partial } = collect(c, cwd), copied = [], left = []; let total = 0;
  for (const [f, why] of want) {
    let st; try { st = fs.lstatSync(f); } catch { continue; }
    if (!st.isFile() || inside(path.dirname(out), f)) continue;
    let no; try { no = copied.length >= MAX_FILES || total + st.size > MAX_TOTAL ? T.overLimit : reject(f, st); } catch (e) { no = e.code || "error"; }
    if (!no) try {
      const own = inside(cwd, f), rel = own ? path.join("files", path.relative(cwd, f)) : path.join("other-files", f.replace(/^([a-z]):/i, "$1").replace(/^[\\/]+/, "")), to = path.join(out, rel);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(f, to);
      total += st.size; copied.push(clean(`\`${rel.replace(/\\/g, "/")}\` (${why === "changed" ? T.changed : T.readOnly})${own ? "" : ` ← \`${f}\``}`));
    } catch (e) { no = e.code || "error"; }
    if (no) left.push(`${clean(`\`${f}\``)}: ${no}`);
  }
  if (partial) left.unshift(`**${T.partial}**`);
  let gitText = "";
  if (repo) {
    const result = patchOf(cwd), [patch, out2] = result || ["", 0];
    if (patch) fs.writeFileSync(path.join(out, "changes.patch"), patch, "latin1");
    gitText = `\n## Git\n\n- ${T.remote}: ${remote ? clean(remote) : T.none}\n- branch: ${git(cwd, "branch", "--show-current") || "-"}, commit: ${git(cwd, "rev-parse", "HEAD") || "-"}\n${unpushed ? `- **${T.unpushed}: ${unpushed}**\n` : ""}- ${T.patch}: ${patch ? "`changes.patch`" : result ? T.none : T.noPatch}${out2 ? ` (${out2} ${T.leftOut}: ${T.secret})` : ""}\n`;
  }
  const asked = c.talk.filter((m) => m.who === "user").map((m) => short(m.text.slice(0, 5000).split("\n").map((x) => x.trim()).filter(Boolean).join(" "), 600));
  const last = c.talk.filter((m) => m.who === "assistant").slice(-5).map((m) => short(m.text, 2000));
  fs.writeFileSync(path.join(out, "HANDOFF.md"), `# ${T.title}: ${name}

${d.toLocaleString(LANG)} · ${T.folder}: \`${cwd}\` · ${os.type()}

> ${T.private}

## ${T.howTitle}

1. ${T.how1}
2. ${T.how2} **"${T.resume}"**

${T.forClaude}

## ${T.requests}

${list(asked.length > 13 ? [...asked.slice(0, 3), "[...]", ...asked.slice(-10)] : asked)}

## ${T.lastReplies}

${last.slice(-2).map((x) => x.replace(/^/gm, "> ")).join("\n\n---\n\n") || T.none}

## ${T.files}

${list(copied)}

## ${T.notIncluded}

${list(left.slice(0, 60))}${left.length > 60 ? `\n- [...] +${left.length - 60}` : ""}
${gitText}
## ${T.needs}

- skill: ${[...c.skills].join(", ") || T.none}
- MCP: ${[...c.servers].join(", ") || T.none}
`);
  return { out, asked, last, copied, left };
}

// optional: one small call to the cheapest model, with a few thousand tokens and no tools
function summary(r) {
  const prompt = `${T.requests}:\n${list(r.asked.slice(-12))}\n\n${T.lastReplies}:\n${r.last.join("\n---\n")}\n\n${T.files}:\n${list(r.copied.slice(0, 40))}`.slice(0, 14000);
  const args = ["-p", "--model", "haiku", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", T.summaryPrompt];
  const exe = process.env.HUDINI_CLAUDE || (WIN ? spawnSync("where", ["claude.exe"], { encoding: "utf8", windowsHide: true }).stdout?.split(/\r?\n/)[0] : "claude");
  if (!exe) return false;
  const a = spawnSync(exe, args, { input: prompt, encoding: "utf8", timeout: 90e3, windowsHide: true, cwd: r.out });
  if (a.status !== 0 || !a.stdout?.trim()) return false;
  fs.writeFileSync(path.join(r.out, "SUMMARY.md"), clean(a.stdout.trim()) + "\n");
  return true;
}

// ── the question ────────────────────────────────────────────────────────────
// native window, so it costs no tokens and works even when the limit is already reached. Returns "summary", "files", "no" or null (no window available)
function dialog(text, buttons = [T.yesSummary, T.yesFiles, T.no]) {
  if (process.env.HUDINI_ANSWER) return process.env.HUDINI_ANSWER; // tests: no window
  const title = "Hudini", ids = buttons.length === 1 ? ["no"] : ["summary", "files", "no"];
  let r;
  if (WIN) {
    r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(HERE, "ask.ps1")],
      { encoding: "utf8", windowsHide: true, env: { ...process.env, HUDINI_TITLE: title, HUDINI_TEXT: text, HUDINI_BUTTONS: buttons.join("|") } });
    return ids[Number.parseInt(r.stdout, 10)] ?? (r.status === 0 ? "no" : null);
  }
  if (MAC) {
    const q = (s) => `"${s.replace(/[\\"]/g, "\\$&")}"`;
    r = spawnSync("osascript", ["-e", `display dialog ${q(text)} with title ${q(title)} buttons {${[...buttons].reverse().map(q).join(", ")}}`], { encoding: "utf8" });
    return r.error ? null : ids[buttons.findIndex((b) => r.stdout?.includes(b))] ?? "no";
  }
  r = spawnSync("zenity", buttons.length === 1 ? ["--info", "--no-markup", "--title", title, "--text", text]
    : ["--question", "--no-markup", "--title", title, "--text", text, "--ok-label", buttons[0], "--cancel-label", buttons[2], "--extra-button", buttons[1]], { encoding: "utf8" });
  return r.error ? null : r.stdout?.includes(buttons[1]) ? "files" : r.status === 0 ? "summary" : "no";
}
const show = (dir) => { if (!process.env.HUDINI_ANSWER) try { spawn(WIN ? "explorer" : MAC ? "open" : "xdg-open", [dir], { detached: true, stdio: "ignore" }).on("error", () => {}).unref(); } catch {} };

async function main([mode, id, ...rest]) {
  if (mode === "save") {
    const r = await save(id);
    console.log(`${r.out}\n${T.files}: ${r.copied.length}\n${T.notIncluded}: ${r.left.length}`);
    if (rest.includes("--summary")) console.log(`SUMMARY.md: ${summary(r) ? "ok" : T.none}`);
  } else if (mode === "ask") {
    const [transcript, folder, kind, pct] = rest;
    const limit = kind === "five" ? T.fiveHours : T.weekly;
    const answer = dialog(T.question.replace(/\{(limit|pct|project)\}/g, (m, k) => ({ limit, pct, project: path.basename(folder || "") || "-" })[k]));
    if (answer !== "summary" && answer !== "files") return;
    try {
      const r = await save(id, transcript, folder);
      show(r.out);
      if (answer === "summary" && !summary(r)) dialog(T.noSummary, ["OK"]); // the files are already saved
    } catch (e) { dialog(`${T.failed}: ${e.message}`, ["OK"]); }
  } else { console.error("usage: hudini-handoff.mjs save <session id> [--summary]"); process.exitCode = 2; }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
