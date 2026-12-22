// Works out what Claude is doing by reading the chat transcript (~/.claude/projects/<folder>/<session>.jsonl).
// "call-started" is written the moment an action starts, "tool_result" when it ends, "<task-notification>"
// when a background job ends. It only reads, and nothing leaves the computer.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

class Job { public Act Act; public Bg Kind; public DateTime Start; public string Name; public long Seen; }

class ActivityLog {
  const double SLOW = 60;   // seconds after which an action counts as "slow"
  const double HOLD = 1.2;  // quick actions stay visible at least this long
  readonly string file; readonly DateTime born; long pos; readonly MemoryStream part = new MemoryStream();
  readonly JavaScriptSerializer js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 };
  readonly Dictionary<string, Job> running = new Dictionary<string, Job>(), known = new Dictionary<string, Job>();
  public readonly Dictionary<string, Job> Background = new Dictionary<string, Job>();
  Act last = Act.Think; DateTime lastEnd; bool first = true;
  public Act Now = Act.Idle; public int Errors;

  public ActivityLog(string home, string sid, DateTime processStart) {
    born = processStart;
    if (home != null) try { foreach (var d in Directory.GetDirectories(Path.Combine(home, "projects"))) { var f = Path.Combine(d, sid + ".jsonl"); if (File.Exists(f)) { file = f; break; } } } catch { }
    else file = sid;
  }

  // ---- which pose for which tool
  static bool Is(string s, string rx) { return Regex.IsMatch(s, rx, RegexOptions.IgnoreCase); }
  const string CMD = @"(^|[;&|(\n]\s*|\bdo\s+|\bthen\s+)";
  public static Act Shell(string c) {
    string all = c; c = Regex.Replace(c, @"<<-?\s*['""]?(\w+)['""]?[^\n]*\n.*?(\n\1\b|$)", "\n", RegexOptions.Singleline); // heredoc text does not count
    if (Is(c, CMD + @"(\w+=\S+\s+)*(ssh|scp|rsync|sftp|plink|pscp)(\.exe)?\s")) return Act.Server;
    if (Is(c, CMD + @"(gh\s|git\s+(-C\s+\S+\s+)?(push|pull|clone|commit|fetch)\b)")) return Act.GitHub;
    if (Is(c, @"\bpytest\b|\b(npm|pnpm|yarn)\s+(run\s+)?test|node\s+--(test|check)|(^|[\s/\\""'])(test|tests|verify|check)[\w-]*\.(py|mjs|js|ts|ps1|sh)\b|\btsc\b")) return Act.Test;
    if (Is(all, @"playwright|selenium|puppeteer")) return Act.Browser;
    if (Is(all, @"oracledb|cx_Oracle|sqlplus|sqlite3|psql\b|\bmysql\b|\bmongosh\b|\bduckdb\b")) return Act.Data;
    if (Is(c, CMD + @"(curl|wget|yt-dlp)(\.exe)?\s") || Is(all, @"Invoke-WebRequest|Invoke-RestMethod|requests\.(get|post)|urllib\.request|httpx\.")) return Act.Search;
    return Act.Command;
  }
  public static Act Tool(string n, IDictionary<string, object> i) {
    if (n == "Bash" || n == "PowerShell") return Shell(Str(i, "command"));
    if (n == "AskUserQuestion" || n == "ExitPlanMode") return Act.Waiting;
    if (n == "Read" || n == "Grep" || n == "Glob" || n == "Skill" || n == "ToolSearch") return Act.Read;
    if (n == "Write" || n == "Edit" || n == "NotebookEdit") return Act.Write;
    if (n == "WebSearch" || n == "WebFetch") return Act.Search;
    if (n == "Agent" || n == "Task" || n == "Workflow" || n == "SendMessage") return Act.Agents;
    if (n.StartsWith("mcp__")) {
      if (Is(n, "playwright|puppeteer|selenium|chrome|browser")) return Is(n, "brave") ? Act.Search : Act.Browser;
      if (Is(n, "gmail|slack|telegram|whatsapp|mail")) return Act.Mail;
      if (Is(n, "gcal|calendar")) return Act.Calendar;
      if (Is(n, "oracle|postgres|mysql|sqlite|mongo|bigquery|snowflake|database")) return Act.Data;
      if (Is(n, "brave|search|context7|docs")) return Act.Search;
      if (Is(n, "write|edit|create|update|append")) return Act.Write;
      if (Is(n, "read|get|list")) return Act.Read;
    }
    return Act.Command;
  }
  static Bg Kind(string n, Act a) { return n == "Agent" || n == "Task" || n == "Workflow" ? Bg.Agent : a == Act.Search || a == Act.Browser ? Bg.Web : Bg.Script; }

  // ---- reading
  static string Str(IDictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) && v is string ? (string)v : ""; }
  static IDictionary<string, object> Obj(IDictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v as IDictionary<string, object> : null; }
  static DateTime Time(IDictionary<string, object> d) { DateTime t; return DateTime.TryParse(Str(d, "timestamp"), CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out t) ? t : DateTime.UtcNow; }

  void Start(string id, string name, IDictionary<string, object> input, DateTime at) {
    if (id == "" || known.ContainsKey(id)) return;
    var j = new Job { Name = name, Act = Tool(name, input), Start = at }; j.Kind = Kind(name, j.Act); known[id] = j; running[id] = j;
    if (name == "TaskStop") Background.Remove(Str(input, "task_id"));
  }
  void Ended(string text) { foreach (Match m in Regex.Matches(text, @"<task-id>(.*?)</task-id>")) Background.Remove(m.Groups[1].Value); }

  void Line(string l) {
    bool call = l.StartsWith("{\"type\":\"call-started\""), queue = l.StartsWith("{\"type\":\"queue-operation\"");
    if (!call && !queue && !(l.StartsWith("{\"parentUuid\"") && (l.Contains("\"tool_use\"") || l.Contains("\"tool_result\"") || l.Contains("<task-notification>")))) return;
    if (l.IndexOf("\"type\":\"prompt_snapshot\"", 0, Math.Min(400, l.Length)) >= 0) return;
    IDictionary<string, object> d; try { d = js.DeserializeObject(l) as IDictionary<string, object>; } catch { return; }
    if (d == null) return; object side; if (d.TryGetValue("isSidechain", out side) && side is bool && (bool)side) return;
    if (call) { Start(Str(d, "toolUseId"), Str(d, "name"), Obj(d, "input"), Time(d)); return; }
    if (queue) { var q = Str(d, "content"); if (q.StartsWith("<task-notification>")) Ended(q); return; }
    var att = Obj(d, "attachment"); if (att != null) { var q = Str(att, "prompt"); if (q.StartsWith("<task-notification>")) Ended(q); return; }
    var msg = Obj(d, "message"); object c; if (msg == null || !msg.TryGetValue("content", out c)) return;
    if (c is string) { if (((string)c).StartsWith("<task-notification>")) Ended((string)c); return; }
    var list = c as IEnumerable; if (list == null) return;
    foreach (var x in list) {
      var b = x as IDictionary<string, object>; string type = Str(b, "type");
      if (type == "text" && Str(b, "text").StartsWith("<task-notification>")) Ended(Str(b, "text"));
      if (type == "tool_use") Start(Str(b, "id"), Str(b, "name"), Obj(b, "input"), Time(d));
      if (type != "tool_result") continue;
      string id = Str(b, "tool_use_id"); Job j; known.TryGetValue(id, out j); running.Remove(id);
      if (j != null) { last = j.Act; lastEnd = Time(d); }
      object bad; string body = l.Contains("\"is_error\":true") ? js.Serialize(b.ContainsKey("content") ? b["content"] : "") : "";
      if (b.TryGetValue("is_error", out bad) && bad is bool && (bool)bad) { if (!Is(body, "doesn't want to|interrupted by user|denied")) Errors++; } else Errors = 0;
      // started in the background?
      var r = Obj(d, "toolUseResult"); string bg = Str(r, "backgroundTaskId"); if (bg == "" && Str(r, "status") == "async_launched") bg = Str(r, "agentId");
      if (bg == "" && j != null && j.Kind == Bg.Agent) { var m = Regex.Match(l, @"Async agent launched.*?agentId: ?(\w+)"); if (m.Success) bg = m.Groups[1].Value; }
      if (bg != "" && j != null && Time(d) >= born) Background[bg] = new Job { Name = j.Name, Kind = j.Kind, Act = j.Act, Start = j.Start };
    }
  }

  void Pull() {
    using (var s = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
      if (s.Length < pos) { pos = 0; part.SetLength(0); }
      s.Position = pos; var buf = new byte[1 << 16]; int n;
      while ((n = s.Read(buf, 0, buf.Length)) > 0) {
        pos += n; int from = 0;
        for (int i = 0; i < n; i++) if (buf[i] == 10) { part.Write(buf, from, i - from); Line(Encoding.UTF8.GetString(part.GetBuffer(), 0, (int)part.Length)); part.SetLength(0); from = i + 1; }
        part.Write(buf, from, n - from);
      }
      if (part.Capacity > 1 << 20 && part.Length == 0) part.Capacity = 0;
    }
  }

  // a background agent that is browsing becomes a globe
  void Agents() {
    foreach (var b in Background) if (b.Value.Name == "Agent" || b.Value.Name == "Task") try {
      using (var s = new FileStream(Path.Combine(Path.ChangeExtension(file, null), "subagents", "agent-" + b.Key + ".jsonl"), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
        if (s.Length == b.Value.Seen) continue; b.Value.Seen = s.Length; s.Position = Math.Max(0, s.Length - 200000); var buf = new byte[200000]; int n = s.Read(buf, 0, buf.Length);
        var m = Regex.Matches(Encoding.UTF8.GetString(buf, 0, n), "\"type\":\"tool_use\",\"id\":\"[^\"]*\",\"name\":\"([^\"]+)\""); if (m.Count == 0) continue;
        var a = Tool(m[m.Count - 1].Groups[1].Value, null); b.Value.Kind = a == Act.Search || a == Act.Browser ? Bg.Web : Bg.Agent;
      }
    } catch { }
  }

  public void Read(bool busy) {
    if (file != null) try { Pull(); Agents(); } catch { }
    var now = DateTime.UtcNow;
    if (first) { first = false; foreach (var k in running.Where(x => x.Value.Start < born || (now - x.Value.Start).TotalMinutes > 15).Select(x => x.Key).ToList()) running.Remove(k); }
    if (!busy) foreach (var k in running.Where(x => x.Value.Act != Act.Waiting).Select(x => x.Key).ToList()) running.Remove(k);
    if (running.Values.Any(x => x.Act == Act.Waiting)) { Now = Act.Waiting; return; }
    if (!busy) { Now = Act.Idle; Errors = 0; return; }
    var cur = running.Values.OrderBy(x => x.Start).LastOrDefault();
    if (cur != null) Now = cur.Act != Act.Agents && (now - cur.Start).TotalSeconds > SLOW ? Act.Slow : cur.Act;
    else if (Errors >= 3) Now = Act.Error;
    else Now = (now - lastEnd).TotalSeconds < HOLD && last != Act.Waiting ? last : Act.Think;
  }

  // debug: replays a whole transcript and prints how it was classified
  public static void Replay(string f) {
    var r = new ActivityLog(null, f, DateTime.MinValue); r.Pull();
    Console.WriteLine(string.Join("  ", r.known.Values.GroupBy(x => x.Act).OrderByDescending(g => g.Count()).Select(g => g.Key + " " + g.Count()).ToArray()) + " | running " + r.running.Count + " | open background jobs " + r.Background.Count);
  }
}
