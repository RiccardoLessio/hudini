#!/usr/bin/env node
// Hudini: HUD (status line) for Claude Code. Reads the session JSON from stdin, prints a 9-line panel (4-5 lines in a narrow or short window).
// WGL4 glyphs only (they show in Consolas and Lucida Console), 24-bit colours. No network access.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LANGS, pickLang } from "./i18n.mjs";

const HOME = os.homedir();
const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, ".claude");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(os.tmpdir(), process.platform === "win32" ? "hudini" : `hudini-${process.getuid()}`);
// optional settings: config.json next to this file, e.g. { "lang": "fr", "showName": false }
const CONFIG = readJson(path.join(HERE, "config.json"), {}) || {};
const T = LANGS[pickLang(process.env.HUDINI_LANG || CONFIG.lang)];

// ── neon palette ────────────────────────────────────────────────────────────
const rgb = (r, g, b) => (s) => `\x1b[38;2;${r};${g};${b}m${s}\x1b[0m`;
const C = {
  cyan: rgb(0, 229, 255), violet: rgb(170, 130, 255), pink: rgb(255, 95, 205),
  green: rgb(80, 250, 160), amber: rgb(255, 200, 60), red: rgb(255, 80, 95), orange: rgb(255, 145, 60),
  text: rgb(225, 230, 245), dim: rgb(105, 112, 140), faint: rgb(60, 64, 84),
  soft: rgb(150, 158, 188), track: rgb(70, 76, 104), line: rgb(75, 95, 150),
};
const bold = (s) => `\x1b[1m${s}\x1b[22m`;
const SEP = C.faint(" │ ");

// colour along the green → amber → red scale (t from 0 to 1)
function heat(t) {
  t = Math.max(0, Math.min(1, t));
  const [a, b, k] = t < 0.5 ? [[80, 250, 160], [255, 200, 60], t / 0.5] : [[255, 200, 60], [255, 80, 95], (t - 0.5) / 0.5];
  return rgb(...a.map((v, i) => Math.round(v + (b[i] - v) * k)));
}
const levelColor = (pct) => (pct >= 85 ? C.red : pct >= 60 ? C.amber : C.green);

// ── helpers ──────────────────────────────────────────────────────────────────
const visible = (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length;
const pctStr = (p) => `${Math.max(0, Math.round(p))}%`;
const num = (v) => { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const safeId = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
function kTok(n) {
  if (n == null) return "?";
  if (n >= 1e6) return `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}
function dur(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}h${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}
function untilReset(epochSec) {
  if (!epochSec) return "";
  const ms = epochSec * 1000 - Date.now();
  if (ms <= 0) return T.now;
  if (ms < 24 * 3600e3) return dur(ms);
  const d = new Date(epochSec * 1000);
  const g = T.days[d.getDay()];
  return `${g} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file, data) {
  try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); } catch {}
}

// ── local data ──────────────────────────────────────────────────────────────
// account: ~/.claude.json is large, so it is read again only when it changes. The first name is kept only with "showName": true
function account() {
  const src = path.join(process.env.CLAUDE_CONFIG_DIR || HOME, ".claude.json");
  const cacheFile = path.join(CACHE, "account.json");
  let mtime = 0;
  try { mtime = fs.statSync(src).mtimeMs; } catch { return null; }
  const cached = readJson(cacheFile);
  if (cached && cached.mtime === mtime && cached.showName === !!CONFIG.showName) return cached;
  const a = readJson(src, {})?.oauthAccount || {};
  const out = { mtime, showName: !!CONFIG.showName, name: CONFIG.showName ? (a.displayName || a.fullName || "").split(" ")[0] : "", plan: a.planDisplayName || "" };
  writeJson(cacheFile, out);
  return out;
}

// skills, agents and tools used: the transcript is read only from where the last run stopped
function sessionActivity(sessionId, transcript) {
  const empty = { skills: {}, agents: 0, tools: 0 };
  if (!sessionId || !transcript) return empty;
  const cacheFile = path.join(CACHE, `act-${safeId(sessionId)}.json`);
  let st = readJson(cacheFile, null);
  let size = 0;
  try { size = fs.statSync(transcript).size; } catch { return st || empty; }
  if (!st || st.offset > size) st = { offset: 0, ...empty };
  if (size > st.offset) {
    const fd = fs.openSync(transcript, "r");
    try {
      const buf = Buffer.alloc(size - st.offset);
      fs.readSync(fd, buf, 0, buf.length, st.offset);
      const end = buf.lastIndexOf(0x0a); // offset in real bytes, even with non-UTF-8 bytes
      if (end >= 0) {
        for (const line of buf.subarray(0, end).toString("utf8").split("\n")) {
          if (!line.includes('"tool_use"')) continue;
          let msg;
          try { msg = JSON.parse(line).message; } catch { continue; }
          for (const b of Array.isArray(msg?.content) ? msg.content : []) {
            if (b?.type !== "tool_use") continue;
            st.tools++;
            if (b.name === "Skill" && b.input?.skill) {
              const k = String(b.input.skill).split(":").pop();
              st.skills[k] = (st.skills[k] || 0) + 1;
            } else if (b.name === "Agent" || b.name === "Task") st.agents++;
          }
        }
        st.offset += end + 1;
      }
    } finally { fs.closeSync(fd); }
    writeJson(cacheFile, st);
  }
  return st;
}

// other open chats (from ~/.claude/sessions), skipping dead processes and this session
function parallelChats(ownSessionId) {
  const dir = path.join(CLAUDE, "sessions");
  let busy = 0, idle = 0;
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return null; }
  for (const f of files) {
    const s = readJson(path.join(dir, f));
    if (!s || s.kind !== "interactive" || s.sessionId === ownSessionId) continue;
    try { process.kill(s.pid, 0); } catch { continue; }
    s.status === "busy" ? busy++ : idle++;
  }
  return { busy, idle };
}

// git branch read from .git/HEAD, without running git
function gitBranch(dir) {
  for (let d = dir, i = 0; d && i < 25; i++) {
    const g = path.join(d, ".git");
    try {
      let gitDir = g;
      if (fs.statSync(g).isFile()) gitDir = path.resolve(d, fs.readFileSync(g, "utf8").replace(/^gitdir:\s*/, "").trim());
      const head = fs.readFileSync(path.join(gitDir, "HEAD"), "utf8").trim();
      return head.startsWith("ref:") ? head.replace(/^ref:\s*refs\/heads\//, "") : head.slice(0, 7);
    } catch {}
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

function shortPath(p) {
  if (!p) return "";
  const sep = process.platform === "win32" ? "\\" : "/";
  p = String(p).replace(/[\\/]/g, sep);
  let s = p.toLowerCase().startsWith(HOME.toLowerCase()) ? "~" + p.slice(HOME.length) : p;
  const parts = s.split(/[\\/]/).filter(Boolean);
  return parts.length > 3 ? "…" + sep + parts.slice(-2).join(sep) : (s.startsWith("/") ? "/" : "") + parts.join(sep) || s;
}

// ── text face: 11x6 dots, the expression follows how close compaction is ──
const HEAD = ["..#######..", ".#########.", "###########", "###########", ".#########.", "..#######.."];
const MOODS = [ // up to %, colour, small version, empty dots [x, y]
  [25, C.green, "(^_^)", [[3, 1], [2, 2], [4, 2], [7, 1], [6, 2], [8, 2], [3, 3], [7, 3], [4, 4], [5, 4], [6, 4]]], // happy
  [50, C.cyan, "(•_•)", [[3, 1], [3, 2], [7, 1], [7, 2], [4, 4], [5, 4], [6, 4]]], // calm
  [70, C.amber, "(•_•)", [[3, 1], [3, 2], [7, 1], [7, 2], [5, 4]]], // alert
  [85, C.orange, "(°o°)", [[2, 1], [3, 1], [2, 2], [3, 2], [7, 1], [8, 1], [7, 2], [8, 2], [4, 4], [5, 4], [6, 4], [5, 5]]], // worried
  [Infinity, C.red, "(×_×)", [[2, 1], [4, 1], [3, 2], [6, 1], [8, 1], [7, 2], [4, 4], [5, 4], [6, 4], [3, 5], [7, 5]]], // at the limit
];
const mood = (pct) => MOODS.find((m) => (pct || 0) < m[0]);
function bigFace(pct) {
  const [, color, , holes] = mood(pct);
  const px = (x, y) => HEAD[y][x] === "#" && !holes.some(([a, b]) => a === x && b === y);
  return [0, 2, 4].map((y) => color([...HEAD[0]].map((_, x) => (px(x, y) ? (px(x, y + 1) ? "█" : "▀") : px(x, y + 1) ? "▄" : " ")).join("")));
}

// animated mascot (shows what Claude is doing): mascot/mascot.exe draws it over the 12x6 slot left empty here, which it finds through two black-on-black
// marks at the corners. If the program is missing, does not start or cannot be shown in this terminal, the slot gets the text face.
const FACE_W = 12, FACE_H = 6;
function claudePid(sessionId) {
  const dir = path.join(CLAUDE, "sessions");
  try { return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson(path.join(dir, f))).find((s) => s?.sessionId === sessionId)?.pid; } catch { return null; }
}
// CPU and RAM. The mascot measures the computer and this chat every 2 seconds (mascot/Resources.cs); without it, only the totals of the computer.
// On macOS "free memory" does not count what the system can release, so without the mascot nothing is shown there
function resources(sessionId) {
  const pid = sessionId && claudePid(sessionId), r = pid && readJson(path.join(CACHE, `resources-${pid}.json`));
  if (r && Date.now() - r.at < 15e3) return r;
  if (!sessionId || process.platform === "darwin") return null;
  const file = path.join(CACHE, `cpu-${safeId(sessionId)}.json`), old = readJson(file), at = Date.now();
  let idle = 0, total = 0;
  for (const c of os.cpus()) for (const [k, v] of Object.entries(c.times)) { total += v; if (k === "idle") idle += v; }
  const fresh = old && at - old.at < 2e3; // too close to the last reading: keep the last result
  const cpu = fresh ? old.cpu : old && total > old.total ? Math.max(0, Math.min(100, 100 * (1 - (idle - old.idle) / (total - old.total)))) : null;
  if (!fresh) writeJson(file, { at, idle, total, cpu });
  return { cpu, ram: 100 * (1 - os.freemem() / os.totalmem()) };
}

// near the plan limits: asks once per chat and per limit period whether to save the project (hudini-handoff.mjs opens a window). Nothing is saved without a yes
function offerHandoff(sessionId, transcript, cwd, week, five) {
  if (CONFIG.handoff === false || !sessionId || !transcript) return false;
  const over = [["five", five, num(CONFIG.handoffFive) ?? 90], ["week", week, num(CONFIG.handoffWeek) ?? 97]].filter(([, l, at]) => l?.reset && l.reset * 1000 > Date.now() && l.pct >= at);
  if (!over.length) return false;
  try { if (Date.now() - fs.statSync(transcript).mtimeMs > 10 * 60e3) return true; } catch { return true; } // chat not in use: it will ask when it is
  const fresh = over.filter(([kind, l]) => {
    const mark = `asked-${safeId(sessionId)}-${kind}-`; // the reset time can shift by a few seconds: within 30 minutes it is the same period
    try { if (fs.readdirSync(CACHE).some((f) => f.startsWith(mark) && Math.abs(Number(f.slice(mark.length)) - l.reset) < 1800)) return false; } catch {}
    try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, mark + Math.round(l.reset)), "", { flag: "wx" }); return true; } catch { return false; }
  });
  if (fresh.length) try {
    spawn(process.execPath, [path.join(HERE, "hudini-handoff.mjs"), "ask", sessionId, transcript, cwd, fresh[0][0], String(Math.round(fresh[0][1].pct))],
      { detached: true, stdio: "ignore", windowsHide: true }).on("error", () => {}).unref();
  } catch {}
  return true;
}

function animatedFace(sessionId, risk) {
  const exe = path.join(HERE, "mascot", "mascot.exe");
  if (CONFIG.mascot === false || process.platform !== "win32" || process.env.WT_SESSION || process.env.TERM_PROGRAM || !sessionId || !fs.existsSync(exe)) return false;
  writeJson(path.join(CACHE, `mood-${safeId(sessionId)}.json`), { risk: Math.round(risk) });
  const pid = claudePid(sessionId);
  if (!pid) return false;
  const now = Date.now();
  const state = readJson(path.join(CACHE, `mascot-${pid}.json`));
  if (state?.usable === false && now - state.at < 12 * 3600e3) return false; // this terminal has no classic console window
  if (now - (state?.at || 0) < 5e3) return true;
  const tryFile = path.join(CACHE, `mascot-start-${pid}.json`), tried = readJson(tryFile);
  if (tried && now - tried.at < 6e4) return now - tried.at < 5e3; // at most one start per minute
  writeJson(tryFile, { at: now });
  try { spawn(exe, [String(pid)], { detached: true, stdio: "ignore", windowsHide: true }).on("error", () => {}).unref(); } catch { return false; }
  return true;
}
function faceRows(sessionId, risk) {
  const blank = " ".repeat(FACE_W);
  if (animatedFace(sessionId, risk)) {
    const mark = rgb(0, 0, 0)("◊"), rest = " ".repeat(FACE_W - 1);
    return Array.from({ length: FACE_H }, (_, i) => (i === 0 ? mark + rest : i === FACE_H - 1 ? rest + mark : blank));
  }
  return [blank, ...bigFace(risk).map((r) => r + " "), blank, blank];
}

// % points of the week used by this chat and by this whole computer, e.g. 1 and 6 of the 16 already used (estimate); counted in the background, at most once a minute
function chatPoints(sessionId, start, pct, transcript, plan) {
  const out = readJson(path.join(CACHE, "week.json"));
  const lock = path.join(CACHE, "week-run.json");
  const now = Date.now();
  if ((out?.v !== 4 || out.start !== start || now - out.at > 60e3) && now - (readJson(lock)?.at || 0) > 60e3) {
    writeJson(lock, { at: now });
    let active = false; // only a chat that is working has an up-to-date percentage
    try { active = now - fs.statSync(transcript).mtimeMs < 90e3; } catch {}
    try {
      spawn(process.execPath, [path.join(HERE, "hudini-week.mjs"), String(start), String(pct), active ? "1" : "0", plan],
        { detached: true, stdio: "ignore", windowsHide: true }).on("error", () => {}).unref();
    } catch {}
  }
  return out?.v === 4 && out.start === start ? { chat: out.by[sessionId] || 0, pc: out.local || 0 } : null;
}

// ── panel graphics ──────────────────────────────────────────────────────────
// big 3x5 digits drawn with half blocks: 3 lines of text
const FONT = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001001001001", 8: "111101111101111", 9: "111101111001111", "-": "000000111000000",
};
function bigNumber(text, color) {
  const px = (ch, x, y) => y < 5 && FONT[ch]?.[y * 3 + x] === "1";
  return [0, 2, 4].map((y) => {
    const row = [...text].map((ch) => [0, 1, 2].map((x) => {
      const a = px(ch, x, y), b = px(ch, x, y + 1);
      return a && b ? "█" : a ? "▀" : b ? "▄" : " ";
    }).join("")).join(" ");
    return color(row);
  });
}

// solid bar with half-cell precision. mark (0-100) = tick (compaction threshold, or end-of-week estimate).
// tails = coloured pieces at the end of the filled part, last one first: [[points, colour], ...]
function gauge(pct, width, mark = null, tails = [], scale = heat) {
  const v = (Math.max(0, Math.min(100, pct ?? 0)) / 100) * width;
  const m = mark == null ? -1 : Math.min(width - 1, Math.floor((mark / 100) * width));
  let end = v;
  const parts = tails.filter(([p]) => p > 0).map(([p, color]) => {
    const from = Math.max(0, end - Math.max(0.5, (p / 100) * width)); // at least half a cell visible
    const part = { from, color };
    end = from;
    return part;
  });
  const colorAt = (x) => parts.find((q) => x >= q.from)?.color || scale(x / width);
  let s = "";
  for (let i = 0; i < width; i++) {
    if (i === m) s += C.text("│");
    else if (v - i >= 0.75) s += colorAt(i + 0.5)("█");
    else if (v - i >= 0.25) s += colorAt(i + 0.25)("▌");
    else s += C.track("░");
  }
  return s;
}

// only one-cell-wide characters may enter the boxes, otherwise the right border shifts
const plain = (s) => String(s).replace(/[^\x20-\x7e\u00a0-\u024f‘’“”–—…€]/g, "").replace(/\s+/g, " ").trim();
const cut = (s, n) => (s.length > n ? s.slice(0, Math.max(0, n - 1)) + "…" : s);
const pad = (s, w) => s + " ".repeat(Math.max(0, w - visible(s)));

// joins segments while there is room (the first ones win)
function fit(segments, max, sep = SEP) {
  const out = [];
  let len = 0;
  for (const seg of segments.filter(Boolean)) {
    const add = (out.length ? visible(sep) : 0) + visible(seg);
    if (len + add > max) continue;
    out.push(seg);
    len += add;
  }
  return out.join(sep);
}

// horizontal border with one label on the left and one on the right
function edge(l, r, left, right, W) {
  const a = left ? " " + left + " " : "", b = right ? " " + right + " " : "";
  const fill = Math.max(0, W - 4 - visible(a) - visible(b));
  return C.line(l + "─") + a + C.line("─".repeat(fill)) + b + C.line("─" + r);
}

// ── main ────────────────────────────────────────────────────────────────────
async function main() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  let j = {};
  try { j = raw.trim() ? JSON.parse(raw) : {}; } catch {}
  if (!j || typeof j !== "object" || Array.isArray(j)) j = {};
  const W = Math.min(130, Math.max(24, (Number(process.env.COLUMNS) || 102) - 4));
  const tall = (Number(process.env.LINES) || 50) >= 28;
  const now = Date.now();

  // data
  const model = plain(j.model?.display_name || j.model?.id || "Claude").replace(/^Claude\s+/, "");
  const cw = j.context_window || {};
  const ctxSize = num(cw.context_window_size), ctxUsed = num(cw.total_input_tokens);
  // used_percentage is measured against the auto-compaction threshold (since 2.1.336), not the whole window:
  // the big number is tokens / real window, the other one drives face, colour and warning
  const native = num(cw.used_percentage);
  const ctxPct = ctxSize && ctxUsed != null ? (ctxUsed / ctxSize) * 100 : native;
  const risk = Math.max(native ?? 0, ctxPct ?? 0);
  const limitRaw = native >= 5 && ctxUsed ? ctxUsed / (native / 100) : null;
  const compactAt = limitRaw && ctxSize && limitRaw < ctxSize * 0.9 ? Math.round(limitRaw / 5e4) * 5e4 : null;
  const lim = (r) => { const p = num(r?.used_percentage); return p == null ? null : { pct: p, reset: num(r.resets_at) }; };
  // some plans have no 5-hour window (the server sends null): the bar shows only when the data is there
  const five = lim(j.rate_limits?.five_hour), week = lim(j.rate_limits?.seven_day);
  // pace: how much of the week has passed and where it ends at this rate
  const passed = week?.reset ? Math.max(0, Math.min(100, 100 - ((week.reset * 1000 - now) / (7 * 864e5)) * 100)) : null;
  const forecast = passed >= 10 ? Math.round((week.pct / passed) * 100) : null;
  const used = week?.reset ? chatPoints(j.session_id, week.reset - 7 * 86400, week.pct, j.transcript_path, account()?.plan || "") : null;
  const mine = used && Math.min(week.pct, used.chat), myPc = used && Math.min(week.pct, used.pc);
  const act = sessionActivity(j.session_id, j.transcript_path);
  const cwd = j.workspace?.current_dir || j.cwd || process.cwd();
  const br = gitBranch(cwd);
  const par = parallelChats(j.session_id);
  const acc = account();
  const cacheMs = num(j.prompt_cache?.expires_at) ? j.prompt_cache.expires_at * 1000 - now : null;
  const added = num(j.cost?.total_lines_added) || 0, removed = num(j.cost?.total_lines_removed) || 0;

  // pieces
  const who = C.cyan(bold(model)) + (j.effort?.level ? C.dim(" ∙ ") + C.violet(plain(j.effort.level)) : "") + (j.fast_mode ? C.dim(" ∙ ") + C.pink("fast") : "");
  const time = C.text(dur(num(j.cost?.total_duration_ms) || 0));
  const skills = Object.entries(act.skills).sort((a, b) => b[1] - a[1]);
  const skillSeg = skills.length
    ? C.pink("≡ ") + skills.slice(0, 2).map(([k, n]) => C.text(cut(plain(k), 22)) + (n > 1 ? C.dim("×" + n) : "")).join(C.dim(" ∙ ")) + (skills.length > 2 ? C.dim(` +${skills.length - 2}`) : "")
    : null;
  const work = C.soft(T.tools + " ") + C.text(String(act.tools)) + (act.agents ? C.soft("  " + T.agents + " ") + C.text(String(act.agents)) : "");
  const diff = added || removed ? C.soft(T.lines + " ") + C.green("+" + added) + " " + C.red("-" + removed) : null;
  const where = C.cyan("⌂ ") + C.text(cut(plain(shortPath(cwd)), 44)) + (br ? C.dim(" ‹") + C.violet(cut(plain(br), 24)) + C.dim("›") : "");
  // other chats: gear = working, square = idle
  const chats = par ? (par.busy ? C.amber("☼ " + bold(par.busy)) : C.dim("☼ 0")) + "   " + (par.idle ? C.red("■ " + bold(par.idle)) : C.dim("■ 0")) : "";
  const cache = cacheMs == null ? null : C.soft("cache ") + (cacheMs > 0 ? C.text(dur(cacheMs)) : C.amber(T.expired));
  const plan = acc?.name || acc?.plan ? C.violet("♦ ") + [acc.name && C.text(plain(acc.name)), acc.plan && C.cyan(plain(acc.plan))].filter(Boolean).join(C.dim(" ∙ ")) : "";
  const paceSeg = forecast == null ? null : C.soft(T.forecast + " ~") + levelColor(forecast)(forecast > 100 ? ">100%" : `${forecast}%`);
  const handoff = offerHandoff(j.session_id, j.transcript_path, cwd, week, five);
  let tip = "";
  if (handoff) tip = C.red("► " + T.tipHandoff);
  else if (five?.pct >= 85) tip = C.red("► " + T.tipFive);
  else if (risk >= 80) tip = C.amber("► " + T.tipCompact);
  else if (week?.pct >= 85) tip = C.red("► " + T.tipWeek);

  // CPU and RAM: bar = whole computer (green → amber, never red), its red end = this chat
  const res = resources(j.session_id);
  const pcGauge = (all, chat, n) => gauge(all, n, null, [[chat || 0, C.red]], (t) => heat(t / 2));
  const chatPct = (chat) => C.red("chat " + bold(chat > 0 && chat < 1 ? "<1%" : pctStr(chat)));
  const meter = (label, all, chat) => all == null ? null : C.soft(label + " ") + pcGauge(all, chat, 8) + " " + C.text(pctStr(all)) + (chat == null ? "" : " " + chatPct(chat));

  const lines = [];
  const dec = (n) => n.toFixed(n < 1 ? 2 : 1).replace(".", T.decimal);
  const usedSegs = mine == null ? [C.soft(T.counting)] : [C.pink("chat " + bold(dec(mine) + "%")), C.cyan(T.thisPc + " " + bold(dec(myPc) + "%"))];
  if (W >= 84 && tall) {
    // panel: face, context and week side by side; activity below
    const F = FACE_W + 2, L = Math.floor((W - 4 - F) / 2), R = W - 4 - F - L;
    const block = (w, pct, color, label, detail, bar, foot) => {
      const text = pct == null ? "--" : String(Math.min(999, Math.max(0, Math.round(pct)))).padStart(2);
      const big = bigNumber(text, color), inner = w - (text.length * 4 - 1) - 5; // margins + % sign
      const gap = inner - label.length - visible(detail);
      return [big[0] + "   " + C.text(bold(label)) + (gap > 0 ? " ".repeat(gap) + detail : ""), big[1] + "   " + bar(inner),
        big[2] + color(pct == null ? " " : "%") + "  " + fit(foot, inner, "  ")].map((s) => pad(" " + s, w));
    };
    const wait = C.soft(T.noData);
    const f = faceRows(j.session_id, risk);
    const a = block(L, ctxPct, ctxPct == null ? C.dim : levelColor(risk), T.context, C.soft(`${kTok(ctxUsed)} / ${kTok(ctxSize)}`),
      (n) => gauge(ctxPct, n, compactAt ? (compactAt / ctxSize) * 100 : null),
      ctxPct == null ? [wait] : [compactAt ? C.soft(T.compactsAt + " ") + C.text("~" + kTok(compactAt)) : C.soft(T.free + " ") + C.text(kTok(Math.max(0, ctxSize - ctxUsed))), cache]);
    const b = block(R, week?.pct, week ? levelColor(week.pct) : C.dim, T.week, week ? C.soft("reset ") + C.text(untilReset(week.reset)) : "",
      (n) => gauge(week?.pct, n, forecast == null ? null : Math.min(100, forecast), [[mine || 0, C.pink], [Math.max(0, (myPc || 0) - (mine || 0)), C.cyan]]), week ? usedSegs : [wait]);
    const V = C.line("│"), D = L + 1 + R; // full-height face on the left, data on the right
    const right = [0, 1, 2].map((i) => V + a[i] + V + b[i] + V);
    right.push(C.line("├" + "─".repeat(L) + "┴" + "─".repeat(R) + "┤"));
    // activity on one line: when room is short the last items go
    right.push(V + pad(" " + fit([where, paceSeg, work, skillSeg, diff], D - 2), D) + V);
    if (res) { // CPU and RAM at the bottom, under the two columns
      const cell = (w, label, all, chat) => pad(" " + C.text(bold(label)) + " " + pcGauge(all, chat, w - 22)
        + (all == null ? C.dim("   --") : C.text(pctStr(all).padStart(5)) + (chat == null ? "" : "  " + chatPct(chat))), w);
      right.push(C.line("├" + "─".repeat(L) + "┬" + "─".repeat(R) + "┤"));
      right.push(V + cell(L, "CPU", res.cpu, res.cpuChat) + V + cell(R, "RAM", res.ram, res.ramChat) + V);
    }
    const last = Math.max(FACE_H, right.length - 1);
    while (right.length <= last) right.push(V + " ".repeat(D) + V);
    f[last] = pad(" ".repeat(Math.max(0, Math.floor((FACE_W - visible(chats)) / 2))) + chats, FACE_W); // under the mascot
    lines.push(edge("┌", "┐", who, time, W));
    right.forEach((r, i) => lines.push(V + " " + (f[i] ?? " ".repeat(FACE_W)) + " " + r));
    // 5 hours: always in the same place on the border, even when the plan has no such limit
    const fiveSeg = five ? C.soft("5h ") + gauge(five.pct, 8) + " " + levelColor(five.pct)(pctStr(five.pct)) + C.soft(" reset ") + C.text(untilReset(five.reset))
      : C.soft("5h ") + C.dim(week ? T.noLimit : T.pending);
    const ends = [fiveSeg + (plan ? C.line(" ── ") + plan : ""), fiveSeg, ""];
    lines.push(edge("└", "┘", tip, ends.find((e) => visible(tip) + visible(e) <= W - 9), W));
  } else {
    // narrow or short window: plain lines
    const lab = T.weekShort.length + 1, g = Math.max(8, Math.min(20, W - 40));
    const line = (label, r, extra) => fit([C.soft(label) + gauge(r?.pct, g) + " " + (r ? levelColor(r.pct)(pctStr(r.pct)) : C.dim("--")), extra], W, "  ");
    lines.push(fit([mood(risk)[1](mood(risk)[2]) + " " + who, time], W));
    lines.push(line("ctx".padEnd(lab), ctxPct == null ? null : { pct: ctxPct }, ctxUsed != null ? C.soft(`${kTok(ctxUsed)}/${kTok(ctxSize)}`) : null));
    lines.push(line(T.weekShort.padEnd(lab), week, week ? C.soft("reset ") + C.text(untilReset(week.reset)) : null));
    if (five) lines.push(line("5h".padEnd(lab), five, C.soft("reset ") + C.text(untilReset(five.reset))));
    if (res) lines.push(fit([meter("CPU", res.cpu, res.cpuChat), meter("RAM", res.ram, res.ramChat)], W, "  "));
    lines.push(fit([tip, week && usedSegs.join("  "), paceSeg, !five && week && C.dim("5h " + T.noLimit), where, chats, work], W));
  }
  process.stdout.write(lines.join("\n") + "\n");
}

main().catch((e) => {
  // never an empty line: on error, at least show that the HUD is there
  process.stdout.write(C.red("(×_×) HUD: ") + C.dim(String(e?.message || e).slice(0, 80)) + "\n");
});
