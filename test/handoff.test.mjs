import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { HANDOFF } from "../src/i18n.mjs";
import { demo } from "../tools/demo.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "hudini-handoff.mjs");
const KEY = "sk-" + "a1B2".repeat(8);
const line = (type, content, more) => JSON.stringify({ type, message: { content }, ...more });
const tool = (name, input) => ({ type: "tool_use", name, input });

// a home folder with one project and one chat; returns the package
function run({ mode = ["save"], answer, chat = [], files = {}, git = false, first } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "hudini-handoff-"))), app = path.join(root, "my app"), docs = path.join(root, "docs");
  const put = (f, d) => { f = path.resolve(app, f); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); return f; };
  fs.mkdirSync(app); fs.mkdirSync(docs);
  put("old.txt", "old"); fs.utimesSync(path.join(app, "old.txt"), 1, 1);
  if (git) for (const a of [["init", "-q"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]]) spawnSync("git", ["-C", app, ...a]);
  for (const [f, d] of Object.entries(files)) put(f, d);
  const at = { cwd: app, timestamp: new Date(Date.now() - 60e3).toISOString() };
  const talk = [line("user", "Fix the report", first ? { ...at, cwd: path.join(root, first) } : at), ...chat.map((c) => (typeof c === "function" ? c(root, app, at) : c)), line("assistant", [{ type: "text", text: "Half done" }], first ? {} : at)];
  const transcript = put(path.join(root, ".claude/projects/x/abc-1.jsonl"), talk.join("\n") + "\n{broken\n");
  const env = { ...process.env, HOME: root, USERPROFILE: root, CLAUDE_CONFIG_DIR: "", HUDINI_DOCUMENTS: docs, HUDINI_LANG: "en", HUDINI_CLAUDE: path.join(root, "missing"), HUDINI_ANSWER: answer || "no" };
  const args = mode[0] === "ask" ? ["ask", "abc-1", transcript, app, "week", "97"] : ["save", mode[1] || "abc-1"];
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: "utf8" });
  const base = path.join(docs, "Claude-Handoff"), dir = fs.existsSync(base) ? path.join(base, fs.readdirSync(base)[0]) : null;
  const all = dir ? fs.readdirSync(dir, { recursive: true }).map((f) => f.replace(/\\/g, "/")).filter((f) => fs.statSync(path.join(dir, f)).isFile()) : [];
  const text = Object.fromEntries(all.map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));
  fs.rmSync(root, { recursive: true, force: true });
  return { r, dir, all, text };
}

test("handoff texts: same keys in every language, one-cell characters", () => {
  for (const [code, t] of Object.entries(HANDOFF)) {
    assert.deepEqual(Object.keys(t).sort(), Object.keys(HANDOFF.en).sort(), code);
    for (const v of Object.values(t)) assert.match(v, /^[\n\x20-\x7e\u00a0-\u024f]+$/, `${code}: ${v}`);
    for (const k of ["{pct}", "{limit}", "{project}"]) assert.ok(t.question.includes(k), code);
  }
});

test("saves changed files, conversation and instructions", () => {
  const { r, all, text } = run({
    files: { "src/a.py": "print(1)", "CLAUDE.md": "rules", "node_modules/x/i.js": "x", "../elsewhere/b.txt": "b" },
    chat: [(root, app, at) => line("assistant", [tool("Edit", { file_path: path.join(root, "elsewhere", "b.txt") }), tool("mcp__db__query", {}), tool("Skill", { skill: "pdf" })], at),
      JSON.stringify({ type: "attachment", attachment: { type: "queued_command", prompt: "and the totals too" } }), line("user", "<task-notification>noise</task-notification>")],
  });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(["HANDOFF.md", "CONVERSATION.md", "files/src/a.py", "files/CLAUDE.md"].every((f) => all.includes(f)), all.join());
  assert.ok(all.some((f) => f.startsWith("other-files/") && f.endsWith("elsewhere/b.txt")), all.join());
  assert.ok(!all.some((f) => /node_modules|jsonl/.test(f)), all.join());
  for (const s of ["Fix the report", "and the totals too", "Half done", "pdf", "db", HANDOFF.en.resume]) assert.ok(text["HANDOFF.md"].includes(s), s);
  assert.ok(!text["CONVERSATION.md"].includes("noise"));
});

test("passwords and keys never enter the package", () => {
  const { all, text } = run({
    files: { ".env": "A=1", "id_rsa": "x", "conf.py": `k = "${KEY}"`, "tg.session": "x", "ok.txt": "fine", ".env.example": "A=" },
    chat: [line("user", `use ${KEY} and password: hunter2222 on https://bob:topsecret@host.it/x`)],
  });
  const joined = Object.values(text).join("\n");
  for (const s of [KEY, "hunter2222", "topsecret"]) assert.ok(!joined.includes(s), s);
  for (const f of [".env", "id_rsa", "conf.py", "tg.session"]) assert.ok(!all.includes(`files/${f}`) && text["HANDOFF.md"].includes(f), f);
  assert.ok(all.includes("files/ok.txt") && all.includes("files/.env.example"));
});

test("files never touched are included only when the project is nowhere else", () => {
  assert.ok(run().all.includes("files/old.txt"));
  const remote = run({ git: true, chat: [(root, app) => { spawnSync("git", ["-C", app, "remote", "add", "origin", "https://x:pw12345@host.it/a.git"]); return ""; }] });
  assert.ok(remote.all.includes("files/old.txt") && remote.text["HANDOFF.md"].includes(HANDOFF.en.unpushed), "commits not pushed: the files are needed");
  assert.ok(remote.text["HANDOFF.md"].includes("host.it/a.git") && !remote.text["HANDOFF.md"].includes("pw12345"));
});

test("git: uncommitted changes as a patch, dropped when it holds a key", () => {
  assert.match(run({ git: true, files: { "old.txt": "new" } }).text["changes.patch"], /\+new/);
  const bad = run({ git: true, files: { "old.txt": KEY } });
  assert.ok(!bad.all.includes("changes.patch") && !Object.values(bad.text).join().includes(KEY));
});

test("the answer decides", () => {
  assert.equal(run({ mode: ["ask"], answer: "no" }).dir, null);
  assert.ok(run({ mode: ["ask"], answer: "files" }).all.includes("HANDOFF.md"));
  assert.ok(run({ mode: ["ask"], answer: "summary" }).all.includes("HANDOFF.md"), "files are safe even when the summary fails");
});

test("wrong chat id: clear error, nothing written", () => {
  for (const id of ["nope", "../../x"]) { const x = run({ mode: ["save", id] }); assert.equal(x.r.status, 1); assert.equal(x.dir, null); assert.match(x.r.stderr, /no conversation/); }
});

test("secrets: more shapes, in files, in the patch and in the conversation", () => {
  const files = { "settings.py": "PASSWORD = 'Xk9mmQ2z'", "prod.env": "A=1", ".pgpass": "x", "passwords.txt": "x", "credentials.yml": "x", "app.ini": "db_password=Xk9mmQ2z",
    "u16.txt": Buffer.from(KEY, "utf16le"), "big.log": KEY + "x".repeat(6e6), "gpg.asc": "-----BEGIN PGP PRIVATE KEY BLOCK-----\nabc", "dsn.js": "db('postgres://bob:Xk9mmQ2z@h/d')" };
  const ok = { "form.html": '<input type="password">', "ui.js": 'const t = { password: "Your password", token: getToken() };', "note.md": "The token count is 5000",
    "api.js": `fetch(u, { credentials: "include" }); const s = { password: "string", token_type: "Bearer", compass: "north" }; const TOKEN_URL = "https://a.it/t";`, "m.yml": "tokenizer: cl100k_base\ntoken_limit: 4096\nbypass: always\n" };
  const said = ["redis://:Xk9mmQ2z@h", "Authorization: Bearer Xk9mmQ2zXk9mmQ2z", "DB_PASS=Xk9mmQ2z", 'password: "Xk9mmQ2z with spaces"', "https://bob:p@Xk9mmQ2z@h/x", "la password \u00e8 Xk9mmQ2z", "sk_live_Xk9mmQ2zXk9", "123456789:" + "Xk9mmQ2".repeat(5)];
  const x = run({ files: { ...files, ...ok }, chat: said.map((s) => line("user", s)) });
  assert.deepEqual(Object.keys(files).filter((f) => x.all.includes(`files/${f}`)), []);
  assert.deepEqual(Object.keys(ok).filter((f) => !x.all.includes(`files/${f}`)), []);
  assert.doesNotMatch(Object.values(x.text).join("\n"), /Xk9mmQ2z/);
  const p = run({ chat: [(root, app) => { const g = (...a) => spawnSync("git", ["-C", app, ...a]); g("init", "-q"); fs.writeFileSync(path.join(app, ".env"), "A=1"); fs.writeFileSync(path.join(app, "a.txt"), "1\n"); g("add", "-f", "."); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"); fs.writeFileSync(path.join(app, ".env"), "NEW=Xk9mmQ2z"); fs.writeFileSync(path.join(app, "a.txt"), "2\n"); return ""; }] });
  assert.match(p.text["changes.patch"], /\+2/); assert.doesNotMatch(p.text["changes.patch"], /Xk9mmQ2z|\.env/);
});

test("folders too wide are never copied whole", () => {
  const x = run({ chat: [(root, app, at) => { const d = path.join(root, "Documents"); fs.mkdirSync(path.join(d, "proj"), { recursive: true }); fs.writeFileSync(path.join(d, "private.txt"), "x"); fs.writeFileSync(path.join(d, "proj", "a.py"), "1");
    return line("user", "go", { ...at, cwd: path.join(d, "proj") }); }], first: "Documents" });
  assert.ok(!x.all.some((f) => f.includes("private.txt")) && x.all.includes("files/a.py"), x.all.join());
  const home = run({ chat: [(root, app, at) => { const g = (...a) => spawnSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...a]); g("init", "-q"); fs.writeFileSync(path.join(root, "diary.txt"), "old"); g("add", "diary.txt", "my app"); g("commit", "-qm", "x"); fs.writeFileSync(path.join(root, "diary.txt"), "PRIVATE"); fs.writeFileSync(path.join(app, "old.txt"), "new"); return ""; }] });
  assert.match(home.text["changes.patch"], /\+new/); assert.doesNotMatch(Object.values(home.text).join(), /PRIVATE/);
});

test("Git: UTF-16 secrets stay out of the patch, old untracked files are included", () => {
  const x = run({ chat: [(root, app) => { const g = (...a) => spawnSync("git", ["-C", app, "-c", "user.name=t", "-c", "user.email=t@t", ...a]), up = path.join(root, "up.git"); spawnSync("git", ["init", "-q", "--bare", up]);
    g("init", "-q"); fs.writeFileSync(path.join(app, "c.txt"), Buffer.from("ciao", "utf16le")); g("add", "."); g("commit", "-qm", "x"); g("remote", "add", "origin", up); g("push", "-q", "origin", "HEAD");
    fs.writeFileSync(path.join(app, "c.txt"), Buffer.from(KEY, "utf16le")); fs.writeFileSync(path.join(app, "wip.py"), "1"); fs.utimesSync(path.join(app, "wip.py"), 1, 1); return ""; }] });
  assert.ok(!x.all.includes("changes.patch") && !x.all.includes("files/c.txt") && x.all.includes("files/wip.py") && !x.all.includes("files/old.txt"), x.all.join());
});

test("the patch applies, byte for byte", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hudini-patch-")), g = (...a) => spawnSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { encoding: "utf8" });
  try {
    const old = { "a.txt": Buffer.from("one\ntwo\n\n"), "l1.txt": Buffer.from([0xe8, 10, 0xe0, 10]), "b.bin": Buffer.from([0, 1, 2, 255]) }, now = { "a.txt": Buffer.from("ONE\ntwo\n\n"), "l1.txt": Buffer.from([0xe8, 10, 0xf9, 10]), "b.bin": Buffer.from([0, 9, 9, 9, 254]) };
    const w = (o) => { for (const [f, d] of Object.entries(o)) fs.writeFileSync(path.join(root, f), d); };
    g("init", "-q"); for (const [k, v] of [["core.autocrlf", "false"], ["color.ui", "always"], ["diff.noprefix", "true"]]) g("config", k, v);
    w(old); g("add", "."); g("commit", "-qm", "x"); w(now);
    fs.mkdirSync(path.join(root, "docs")); fs.mkdirSync(path.join(root, "p")); fs.writeFileSync(path.join(root, "p", "t.jsonl"), line("user", "hi", { cwd: root }));
    const env = { ...process.env, HUDINI_DOCUMENTS: path.join(root, "docs"), HUDINI_ANSWER: "files" };
    spawnSync(process.execPath, [SCRIPT, "ask", "../../../evil", path.join(root, "p", "t.jsonl"), root, "week", "97"], { env });
    const base = path.join(root, "docs", "Claude-Handoff"), patch = path.join(base, fs.readdirSync(base)[0], "changes.patch");
    w(old); const r = g("apply", patch); assert.equal(r.status, 0, r.stderr);
    for (const [f, d] of Object.entries(now)) assert.deepEqual(fs.readFileSync(path.join(root, f)), d, f);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("odd chats: subfolder, build folder, strange lines, huge blanks", () => {
  const started = Date.now();
  const x = run({ files: { "root.py": "1", "src/deep/b.py": "2", "build/out.js": "3" }, chat: ["null", "7", (root, app, at) => line("assistant", [tool("Edit", { file_path: 5 }), tool("Edit", { file_path: path.join(app, "build", "out.js") })], { ...at, cwd: path.join(app, "src") }),
    line("user", "a" + " ".repeat(3e5) + "b"), line("user", "-eyJabcdefghijk".repeat(2e4))] });
  assert.equal(x.r.status, 0, x.r.stderr);
  for (const f of ["root.py", "src/deep/b.py", "build/out.js"]) assert.ok(x.all.includes(`files/${f}`), f + x.all.join());
  assert.ok(Date.now() - started < 8000, "slow");
});

// the HUD asks at the limits, once per period
const cacheName = process.platform === "win32" ? "hudini" : `hudini-${process.getuid?.()}`;
function asked(used, config) {
  let marks = [], tip = "";
  tip = demo({ used, env: { HUDINI_ANSWER: "no" }, keep: (root) => { marks = fs.readdirSync(path.join(root, "tmp", cacheName)).filter((f) => f.startsWith("asked-")).map((f) => f.split("-")[2]); } });
  return { marks, tip: tip.includes("/handoff") };
}
test("thresholds: 97% of the week, 90% of the 5 hours", () => {
  assert.deepEqual(asked({ week: 96.9, five: 89.9 }), { marks: [], tip: false });
  assert.deepEqual(asked({ week: 97, five: 10 }), { marks: ["week"], tip: true });
  assert.deepEqual(asked({ week: 10, five: 90 }), { marks: ["five"], tip: true });
  assert.deepEqual(asked({ week: 100, five: 100 }).marks.sort(), ["five", "week"]);
});
