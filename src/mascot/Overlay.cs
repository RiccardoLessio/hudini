// Transparent little window for the mascot, pinned to the empty slot the HUD leaves in the terminal.
// It finds the slot through two invisible marks at its corners and lets clicks through. Usage: mascot.exe <claude pid>
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class W {
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; public PT(int x, int y) { X = x; Y = y; } }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct CO { public short X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct SR { public short L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct CSBI { public CO Size, Cursor; public short Attr; public SR Win; public CO Max; }
  [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct BLEND { public byte Op, Flags, Alpha, Format; }
  [StructLayout(LayoutKind.Sequential)] public struct BMI { public int Size, W, H; public short Planes, Bits; public int Comp, Img, Xp, Yp, Used, Imp; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct WC { public uint style; public IntPtr proc; public int a, b; public IntPtr inst, icon, cur, br; public string menu, name; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr h; public uint m; public IntPtr w, l; public uint t; public PT p; }
  public delegate IntPtr Proc(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("kernel32", SetLastError = true)] public static extern bool AttachConsole(uint pid);
  [DllImport("kernel32")] public static extern bool FreeConsole();
  [DllImport("kernel32")] public static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32")] public static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] public static extern IntPtr CreateFileW(string n, uint acc, uint share, IntPtr s, uint disp, uint fl, IntPtr t);
  [DllImport("kernel32")] public static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] public static extern bool GetConsoleScreenBufferInfo(IntPtr h, out CSBI i);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] public static extern bool ReadConsoleOutputCharacterW(IntPtr h, [Out] char[] b, uint n, CO at, out uint read);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandleW(string n);
  [DllImport("user32")] public static extern bool SetProcessDPIAware();
  [DllImport("user32")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32")] public static extern bool ClientToScreen(IntPtr h, ref PT p);
  [DllImport("user32")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] public static extern bool GetCursorPos(out PT p);
  [DllImport("user32")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern ushort RegisterClassW(ref WC c);
  [DllImport("user32", CharSet = CharSet.Unicode, SetLastError = true)] public static extern IntPtr CreateWindowExW(uint ex, string c, string t, uint st, int x, int y, int w, int h, IntPtr owner, IntPtr menu, IntPtr inst, IntPtr p);
  [DllImport("user32")] public static extern bool DestroyWindow(IntPtr h);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern IntPtr DefWindowProcW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32")] public static extern bool PeekMessageW(out MSG m, IntPtr h, uint a, uint b, uint r);
  [DllImport("user32")] public static extern IntPtr DispatchMessageW(ref MSG m);
  [DllImport("user32")] public static extern bool UpdateLayeredWindow(IntPtr h, IntPtr dst, ref PT pos, ref W.PT size, IntPtr src, ref PT sp, int key, ref BLEND b, int fl);
  [DllImport("gdi32")] public static extern IntPtr CreateCompatibleDC(IntPtr h);
  [DllImport("gdi32")] public static extern bool DeleteDC(IntPtr h);
  [DllImport("gdi32")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32")] public static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32")] public static extern IntPtr CreateDIBSection(IntPtr dc, ref BMI b, uint u, out IntPtr bits, IntPtr s, uint o);
}

static class Program {
  const char MARK = '\u25CA'; const int COLS = 12, ROWS = 6; // slot left empty by the HUD
  static W.Proc proc = (h, m, w, l) => m == 0x84 ? (IntPtr)(-1) : W.DefWindowProcW(h, m, w, l);
  static IntPtr term; static int slotX, slotY, cellW, cellH; static bool found;

  // attaches to the console just long enough to read it: staying attached would keep the window open
  static bool Look(uint pid) {
    found = false;
    if (!W.AttachConsole(pid)) return false;
    try {
      W.SetConsoleCtrlHandler(IntPtr.Zero, true);
      term = W.GetConsoleWindow();
      IntPtr h = W.CreateFileW("CONOUT$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
      try {
        W.CSBI i; W.RECT rc;
        if (term == IntPtr.Zero || !W.GetConsoleScreenBufferInfo(h, out i) || !W.GetClientRect(term, out rc)) return true;
        int cols = i.Win.R - i.Win.L + 1, rows = i.Win.B - i.Win.T + 1, from = Math.Max(0, rows - 24);
        cellW = rc.R / cols; cellH = rc.B / rows;
        int w = Math.Min(cols, 24); var buf = new char[w]; int top = -1, left = -1;
        for (int y = from; y < rows; y++) {
          uint n; var at = new W.CO(); at.X = i.Win.L; at.Y = (short)(i.Win.T + y);
          if (!W.ReadConsoleOutputCharacterW(h, buf, (uint)w, at, out n)) continue;
          int k = Array.IndexOf(buf, MARK, 0, (int)n);
          if (k < 0) continue;
          if (top >= 0 && y == top + ROWS - 1 && k == left + COLS - 1) { slotX = left; slotY = top; found = true; }
          top = y; left = k;
        }
      } finally { W.CloseHandle(h); }
    } finally { W.FreeConsole(); }
    return true;
  }
  static string ReadAll(string f) {
    try { using (var s = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) using (var rd = new StreamReader(s, Encoding.UTF8)) return rd.ReadToEnd(); } catch { return ""; }
  }
  static string Field(string json, string k) { var m = Regex.Match(json, "\"" + k + "\"\\s*:\\s*\"?([^\",}]*)"); return m.Success ? m.Groups[1].Value : ""; }

  static int Main(string[] a) {
    if (a.Length == 2 && a[0] == "--atlas") { PoseSheet.Atlas(a[1]); return 0; }
    if (a.Length == 2 && a[0] == "--replay") { ActivityLog.Replay(a[1]); return 0; }
    int pid; if (a.Length < 1 || !int.TryParse(a[0], out pid)) return 2;
    bool first; var mutex = new Mutex(true, "hudini-mascot-" + pid, out first); if (!first) return 0;
    Process owner; try { owner = Process.GetProcessById(pid); } catch { return 0; }
    W.SetProcessDPIAware();
    string home = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR"); if (string.IsNullOrEmpty(home)) home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude");
    string cache = Path.Combine(Path.GetTempPath(), "hudini");
    string session = Path.Combine(home, "sessions", pid + ".json"), alive = Path.Combine(cache, "mascot-" + pid + ".json");
    IntPtr inst = W.GetModuleHandleW(null);
    var wc = new W.WC(); wc.name = "HudiniMascot"; wc.inst = inst; wc.proc = Marshal.GetFunctionPointerForDelegate(proc); W.RegisterClassW(ref wc);

    var face = new Mascot(pid); ActivityLog log = null; string logSid = ""; IntPtr win = IntPtr.Zero, ownerWin = IntPtr.Zero, dc = W.CreateCompatibleDC(IntPtr.Zero), bmp = IntPtr.Zero, old = IntPtr.Zero;
    Bitmap img = null; Graphics gr = null; int bw = 0, bh = 0; bool shown = false;
    var res = new Resources(pid); string resFile = Path.Combine(cache, "resources-" + pid + ".json"); double nextRes = 0;
    var clock = Stopwatch.StartNew(); double last = 0, nextLook = 0, nextRead = 0, mouseUntil = 0; var lastMouse = new W.PT(); int bad = 0, hidden = 0;
    while (true) {
      double now = clock.Elapsed.TotalSeconds;
      if (now >= nextLook) {
        nextLook = now + .25;
        try { if (owner.HasExited) break; } catch { break; }
        if (!Look((uint)pid)) { if (++bad > 40) break; } else bad = 0;
      }
      if (now >= nextRead) {
        nextRead = now + .3;
        bool usable = term != IntPtr.Zero && W.IsWindowVisible(term); // false in Windows Terminal, VS Code...: there is no classic console window to sit on
        hidden = usable ? 0 : hidden + 1;
        if (hidden > 10) { try { File.WriteAllText(alive, "{\"usable\":false,\"at\":" + (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds + "}"); } catch { } GC.KeepAlive(mutex); return 0; }
        string s = ReadAll(session), sid = Field(s, "sessionId");
        if (sid != "" && sid != logSid) { log = new ActivityLog(home, sid, owner.StartTime.ToUniversalTime()); logSid = sid; }
        if (s != "" && log != null) { // what Claude is doing right now
          log.Read(Field(s, "status") == "busy"); face.Now = log.Now; face.Trouble = log.Errors >= 3;
          foreach (var o in face.Orbits) if (o.Pop < 0 && !log.Background.ContainsKey(o.Id)) o.Pop = 0;
          foreach (var b in log.Background) { var o = face.Orbits.Find(x => x.Id == b.Key && x.Pop < 0); if (o == null) face.Orbits.Add(o = new Orbit { Id = b.Key }); o.Kind = b.Value.Kind; }
        }
        double v; if (sid != "" && double.TryParse(Field(ReadAll(Path.Combine(cache, "mood-" + Regex.Replace(sid, "[^A-Za-z0-9_-]", "_") + ".json")), "risk"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out v)) face.Risk = v;
        try { File.WriteAllText(alive, "{\"at\":" + (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds + "}"); } catch { }
      }
      if (now >= nextRes) { // CPU and RAM for the HUD
        nextRes = now + 2;
        try { res.Sample(); if (res.Ready) File.WriteAllText(resFile, res.Json()); } catch { }
      }
      W.MSG m; while (W.PeekMessageW(out m, IntPtr.Zero, 0, 0, 1)) W.DispatchMessageW(ref m);
      bool see = found && term != IntPtr.Zero && !W.IsIconic(term) && W.IsWindowVisible(term);
      if (!see) { if (shown) { W.ShowWindow(win, 0); shown = false; } last = now; Thread.Sleep(120); continue; }
      if (win == IntPtr.Zero || ownerWin != term) { // the terminal owns the window, so the mascot always sits right above it
        if (win != IntPtr.Zero) W.DestroyWindow(win);
        win = W.CreateWindowExW(0x80000 | 0x20 | 0x80 | 0x8000000, "HudiniMascot", "", 0x80000000, 0, 0, 10, 10, term, IntPtr.Zero, inst, IntPtr.Zero);
        ownerWin = term; shown = false; if (win == IntPtr.Zero) return 3;
      }
      int w = COLS * cellW, h = ROWS * cellH;
      if (w != bw || h != bh) {
        if (gr != null) { gr.Dispose(); img.Dispose(); W.SelectObject(dc, old); W.DeleteObject(bmp); }
        var bi = new W.BMI(); bi.Size = 40; bi.W = w; bi.H = -h; bi.Planes = 1; bi.Bits = 32; IntPtr bits;
        bmp = W.CreateDIBSection(dc, ref bi, 0, out bits, IntPtr.Zero, 0); old = W.SelectObject(dc, bmp);
        img = new Bitmap(w, h, w * 4, PixelFormat.Format32bppPArgb, bits); gr = Graphics.FromImage(img); bw = w; bh = h;
      }
      var org = new W.PT(); W.ClientToScreen(term, ref org);
      var pos = new W.PT(org.X + slotX * cellW, org.Y + slotY * cellH);
      W.PT mp; W.GetCursorPos(out mp);
      bool front = W.GetForegroundWindow() == term;
      if (mp.X != lastMouse.X || mp.Y != lastMouse.Y) { mouseUntil = now + 1.2; lastMouse = mp; }
      double dx = mp.X - (pos.X + w / 2), dy = mp.Y - (pos.Y + h / 2), len = Math.Max(1, Math.Sqrt(dx * dx + dy * dy)), pull = Math.Min(1, len / 160);
      face.HasMouse = front && now < mouseUntil && len < 900; face.MouseX = dx / len * pull; face.MouseY = dy / len * pull;
      double dt = Math.Min(.1, now - last); last = now;
      for (int i = 0; i < 4; i++) face.Step(dt / 4);
      float size = Math.Min(w, h); face.Draw(gr, size, (w - size) / 2, (h - size) / 2); gr.Flush(FlushIntention.Sync);
      var sz = new W.PT(w, h); var zero = new W.PT(); var bl = new W.BLEND(); bl.Alpha = 255; bl.Format = 1;
      W.UpdateLayeredWindow(win, IntPtr.Zero, ref pos, ref sz, dc, ref zero, 0, ref bl, 2);
      if (!shown) { W.ShowWindow(win, 8); shown = true; }
      // 30 fps while the terminal is the active window, 10 otherwise
      double left = (front ? .033 : .1) - (clock.Elapsed.TotalSeconds - now); Thread.Sleep((int)Math.Max(1, left * 1000));
    }
    try { File.Delete(alive); File.Delete(resFile); } catch { }
    GC.KeepAlive(mutex); return 0;
  }

}
