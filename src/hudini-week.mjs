// Out of, say, the 16% of the week already used, how many points belong to each chat.
// The server only gives a percentage, never total tokens, so:  chat points = chat weight x points per unit of weight.
// "Points per unit" is not fixed. It is derived from the real meter, so it follows plan, limits and promotions.
// The same plan may be used on other computers, whose tokens cannot be seen from here. Therefore:
//   1) at first the Ultra plan uses the published weights as they are (1 unit = 1 point); other plans start from
//      server percentage / weight of the local chats, which is an upper bound;
//   2) after 5 observed points of growth the real meter is used: the 80th percentile of local weight per point over
//      the last 20 steps, i.e. the moments when this computer was working almost alone.
// Launched in the background by hudini.mjs. Usage: node hudini-week.mjs <week start> <percentage> <1 if chat is active> <plan>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";

const start = Number(process.argv[2]);
if (!Number.isFinite(start)) process.exit(1);
const pctIn = process.argv[3] ? Number(process.argv[3]) : NaN;
const active = process.argv[4] === "1", plan = process.argv[5] || "";
const CACHE = path.join(os.tmpdir(), process.platform === "win32" ? "hudini" : `hudini-${process.getuid()}`);
const STATE = path.join(CACHE, "week-state.json"), OUT = path.join(CACHE, "week.json"), SCALE = path.join(CACHE, "week-scale.json");
const ROOT = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");

// Relative token weights: output, input, cache read, cache write (the higher the number, the less a token weighs).
// Only the ratios matter, not the plan size. Third-party, unofficial measurement by Atlas ADE (MIT):
// atlas-ade.dev/docs/plan-usage-burn-data (2026-12-05). Haiku is not measured: Opus divided by 40, as in list prices.
const PER_POINT = [
  [/fable|mythos/, 3e5, 1.3e6, 43e6, 1.1e6],
  [/opus/, 1.1e6, 4.7e6, 150e6, 4.1e6],
  [/sonnet/, 1.5e6, 6.8e6, 220e6, 5.9e6],
  [/haiku/, 44e6, 188e6, 6e9, 164e6],
];
// holiday promotion: usage counts half (support.claude.com/en/articles/19096155)
const PROMO = [Date.parse("2026-12-21T11:00:00-08:00"), Date.parse("2027-01-03T16:00:00-08:00")];
function weight(model, u, when) {
  const p = PER_POINT.find(([re]) => re.test(model));
  if (!p) return 0;
  const n = (v) => Number(v) || 0;
  const c = n(u.output_tokens) / p[1] + n(u.input_tokens) / p[2] + n(u.cache_read_input_tokens) / p[3] + n(u.cache_creation_input_tokens) / p[4];
  return c * (u.speed === "fast" ? 2 : 1) * (when >= PROMO[0] && when < PROMO[1] ? 0.5 : 1);
}
const write = (f, d) => { const t = `${f}.${process.pid}`; fs.writeFileSync(t, JSON.stringify(d)); fs.renameSync(t, f); };

let st = null;
try { st = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch {}
if (st?.start !== start || st.v !== 4) st = { v: 4, start, since: start * 1000, pct: null, files: {}, msgs: {} };

for (const rel of fs.readdirSync(ROOT, { recursive: true })) {
  if (!rel.endsWith(".jsonl")) continue;
  const f = path.join(ROOT, rel);
  let s;
  try { s = fs.statSync(f); } catch { continue; }
  if (s.mtimeMs < start * 1000) continue;
  const key = createHash("sha256").update(rel).digest("hex").slice(0, 16); // paths contain project names: never store them
  let off = st.files[key] || 0;
  if (off > s.size) off = 0;
  if (off === s.size) continue;
  const buf = Buffer.alloc(s.size - off);
  const fd = fs.openSync(f, "r");
  try { fs.readSync(fd, buf, 0, buf.length, off); } finally { fs.closeSync(fd); }
  const end = buf.lastIndexOf(0x0a);
  if (end < 0) continue;
  for (const line of buf.subarray(0, end).toString("utf8").split("\n")) {
    if (!line.includes('"usage"')) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    const m = o.message;
    if (o.type !== "assistant" || !m?.usage || !m.id || !(Date.parse(o.timestamp) >= start * 1000)) continue;
    // one reply spans several lines with the same id: the last one counts; copies in forked chats are not counted twice
    const sid = st.msgs[m.id]?.[0] || o.sessionId;
    st.msgs[m.id] = [sid, weight(String(m.model), m.usage, Date.parse(o.timestamp)), Date.parse(o.timestamp)];
  }
  st.files[key] = off + end + 1;
}
// weight of each chat since the bar last started from zero
function sum() {
  const by = {};
  let total = 0;
  for (const [sid, w, t] of Object.values(st.msgs)) if (t >= st.since) { by[sid] = (by[sid] || 0) + w; total += w; }
  return { by, total };
}
let { by, total } = sum();

// calibration: at every step of the meter, note how much local weight one point took
let sc = null;
try { sc = JSON.parse(fs.readFileSync(SCALE, "utf8")); } catch {}
if (!sc || sc.plan !== plan) sc = { plan, steps: [] }; // plan changed: start over
if (Number.isFinite(pctIn) && (active || st.pct == null)) {
  if (st.pct == null) { st.pct = pctIn; st.mark = null; }
  else if (pctIn > st.pct) {
    // the first stretch starts in the middle of a point, so it only serves as a starting mark
    if (st.mark != null) sc.steps = [...sc.steps, [(total - st.mark) / (pctIn - st.pct), pctIn - st.pct]].slice(-20);
    st.mark = total; st.pct = pctIn; st.low = 0;
  } else if (pctIn <= 2 && st.pct >= 5) {
    // bar reset mid-week (courtesy reset): require two readings in a row, a long-idle chat may report stale data
    st.low = (st.low || 0) + 1;
    if (st.low >= 2) { st.since = Date.now() - 120e3; st.pct = pctIn; st.mark = null; st.low = 0; ({ by, total } = sum()); }
  } else st.low = 0;
}
const seen = sc.steps.reduce((a, [, d]) => a + d, 0);
const sorted = sc.steps.map(([w]) => w).sort((a, b) => a - b);
const perPoint = seen >= 5 ? sorted[Math.floor((sorted.length - 1) * 0.8)] : plan === "Ultra" ? 1 : 0;
const all = total > 0 && st.pct != null ? st.pct / total : 0;
const k = perPoint > 0 ? Math.min(all, 1 / perPoint) : all; // local chats cannot exceed the server total
for (const sid of Object.keys(by)) by[sid] *= k;
fs.mkdirSync(CACHE, { recursive: true });
write(STATE, st);
write(SCALE, sc);
write(OUT, { v: 4, at: Date.now(), start, pct: st.pct, local: total * k, calibrated: seen >= 5, seen, by });
