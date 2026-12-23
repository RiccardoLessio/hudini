// CPU and RAM of the computer and of this chat (claude + every program it started). One call to Windows per round.
// CPU = average of about the last 10 seconds; RAM of the chat = private memory, as in Task Manager.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

class Resources {
  [StructLayout(LayoutKind.Sequential)] struct MEM { public uint Len, Load; public ulong Tot, Free, a, b, c, d, e; }
  [DllImport("ntdll")] static extern int NtQuerySystemInformation(int cls, IntPtr buf, int len, out int need);
  [DllImport("kernel32")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
  [DllImport("kernel32")] static extern bool GlobalMemoryStatusEx(ref MEM m);
  class P { public long Id, Parent, Born, Cpu, Ram; }

  const int ROUNDS = 5;
  readonly long root, self = Process.GetCurrentProcess().Id;
  Dictionary<long, P> before; long idle0, total0;
  Dictionary<long, long> mine = new Dictionary<long, long>(); // pid -> birth: it stays with the chat even when the program that started it is gone
  readonly Queue<long[]> window = new Queue<long[]>(); // total time, busy, used by the chat
  public double Cpu, CpuChat, Ram, RamChat; public int Count; public bool Ready;
  public Resources(int pid) { root = pid; }

  static Dictionary<long, P> Processes() {
    int len = 1 << 20, need;
    while (true) {
      IntPtr buf = Marshal.AllocHGlobal(len);
      try {
        int st = NtQuerySystemInformation(5, buf, len, out need);
        if (st == unchecked((int)0xC0000004)) { len = Math.Max(len * 2, need + 65536); continue; }
        if (st != 0) return null;
        var all = new Dictionary<long, P>();
        for (long at = buf.ToInt64(); ; ) { // 64-bit SYSTEM_PROCESS_INFORMATION
          var q = (IntPtr)at; var p = new P();
          p.Ram = Marshal.ReadInt64(q, 8); p.Born = Marshal.ReadInt64(q, 32); p.Cpu = Marshal.ReadInt64(q, 40) + Marshal.ReadInt64(q, 48);
          p.Id = Marshal.ReadInt64(q, 80); p.Parent = Marshal.ReadInt64(q, 88); all[p.Id] = p;
          int next = Marshal.ReadInt32(q); if (next == 0) return all; at += next;
        }
      } finally { Marshal.FreeHGlobal(buf); }
    }
  }

  public void Sample() {
    var all = Processes(); long idle, kernel, user; var mem = new MEM(); mem.Len = 64;
    if (all == null || !GetSystemTimes(out idle, out kernel, out user) || !GlobalMemoryStatusEx(ref mem)) return;
    long total = kernel + user; // kernel time includes idle time

    var kids = all.Values.ToLookup(p => p.Parent); var now = new Dictionary<long, long>(); var todo = new Stack<P>(); P x;
    foreach (long id in new[] { root, self }) if (all.TryGetValue(id, out x)) todo.Push(x);
    foreach (var k in mine) if (all.TryGetValue(k.Key, out x) && x.Born == k.Value) todo.Push(x);
    while (todo.Count > 0) {
      var p = todo.Pop(); if (now.ContainsKey(p.Id)) continue;
      now[p.Id] = p.Born;
      foreach (var c in kids[p.Id]) if (c.Born >= p.Born) todo.Push(c); // older than its parent = recycled process id
    }
    mine = now; Count = now.Count;
    long ram = 0, cpu = 0;
    foreach (long id in now.Keys) {
      var p = all[id]; ram += p.Ram; if (before == null) continue;
      cpu += before.TryGetValue(id, out x) && x.Born == p.Born ? Math.Max(0, p.Cpu - x.Cpu) : p.Cpu;
    }
    Ram = 100.0 * (mem.Tot - mem.Free) / mem.Tot; RamChat = Math.Min(Ram, 100.0 * ram / mem.Tot);
    if (before != null && total > total0) {
      window.Enqueue(new[] { total - total0, total - total0 - (idle - idle0), cpu }); if (window.Count > ROUNDS) window.Dequeue();
      double t = window.Sum(v => v[0]);
      Cpu = Math.Max(0, Math.Min(100, 100 * window.Sum(v => v[1]) / t)); CpuChat = Math.Min(Cpu, 100 * window.Sum(v => v[2]) / t); Ready = true;
    }
    before = all; idle0 = idle; total0 = total;
  }

  public string Json() {
    return string.Format(CultureInfo.InvariantCulture, "{{\"at\":{0},\"cpu\":{1:0.0},\"cpuChat\":{2:0.0},\"ram\":{3:0.0},\"ramChat\":{4:0.0},\"processes\":{5}}}",
      (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds, Cpu, CpuChat, Ram, RamChat, Count);
  }
}
