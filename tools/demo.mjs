// Prints the HUD with invented data, without touching your Claude Code folder.
// Usage: node tools/demo.mjs [en|fr|es|it] [context % 0-100] [columns] [--slot]
// --slot leaves the mascot slot empty (used to build the pictures in docs/img).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HUD = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "hudini.mjs");

export function demo({ lang = "en", ctx = 23, columns = 102, lines = 50, slot = false, week = true, input, used = {}, keep, env: extra = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hudini-demo-"));
  const cache = process.platform === "win32" ? "tmp/hudini" : `tmp/hudini-${process.getuid()}`;
  try {
    const put = (rel, data) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data)); return f; };
    const now = Date.now(), reset = Math.floor(now / 1000) + 3 * 86400, start = reset - 7 * 86400;
    put(".claude.json", { oauthAccount: { displayName: "Alex Doe", planDisplayName: "Max" } });
    put(".claude/sessions/1.json", { pid: process.pid, sessionId: "demo", kind: "interactive", status: "busy" });
    put(".claude/sessions/2.json", { pid: process.pid, sessionId: "other", kind: "interactive", status: "busy" });
    put(`${cache}/week.json`, { v: 4, at: now, start, local: 9.4, by: { demo: 1.2 } });
    put(`${cache}/week-run.json`, { at: now });
    if (slot) put(`${cache}/mascot-${process.pid}.json`, { at: now + 60e3 });
    put(`${cache}/resources-${process.pid}.json`, { at: now + 60e3, cpu: 46, cpuChat: 14, ram: 71, ramChat: 9 });
    put("my-app/.git/HEAD", "ref: refs/heads/feature/login\n");
    const tool = (name, input) => JSON.stringify({ message: { content: [{ type: "tool_use", name, input }] } });
    const transcript = put("chat.jsonl", [...Array(12).fill(tool("Read", {})), tool("Skill", { skill: "code-review" }), tool("Agent", {}), tool("Agent", {})].join("\n") + "\n");
    const size = 1e6, tokens = size * ctx / 100;
    const data = input ?? JSON.stringify({
      session_id: "demo", transcript_path: transcript, model: { display_name: "Claude Opus 5.6" }, effort: { level: "high" },
      workspace: { current_dir: path.join(root, "my-app") },
      context_window: { context_window_size: size, total_input_tokens: tokens, used_percentage: ctx },
      rate_limits: week ? { five_hour: { used_percentage: used.five ?? 34, resets_at: Math.floor(now / 1000) + 7500 }, seven_day: { used_percentage: used.week ?? 16, resets_at: reset } } : undefined,
      cost: { total_duration_ms: 47 * 60e3, total_lines_added: 182, total_lines_removed: 37 }, prompt_cache: { expires_at: Math.floor(now / 1000) + 2500 },
    });
    const env = { ...process.env, HOME: root, USERPROFILE: root, TMPDIR: path.join(root, "tmp"), TEMP: path.join(root, "tmp"), TMP: path.join(root, "tmp"), HUDINI_LANG: lang, CLAUDE_CONFIG_DIR: "", COLUMNS: String(columns), LINES: String(lines), ...extra };
    // the mascot program is started only when its slot is not already taken: the demo never starts it
    if (slot) { delete env.WT_SESSION; delete env.TERM_PROGRAM; } else env.TERM_PROGRAM = "demo";
    const r = spawnSync(process.execPath, [HUD], { input: data, env, encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr);
    keep?.(root);
    return r.stdout;
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2).filter((x) => x !== "--slot");
  process.stdout.write(demo({ lang: a[0], ctx: Number(a[1] || 23), columns: Number(a[2] || 102), slot: process.argv.includes("--slot") }));
}
