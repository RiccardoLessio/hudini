// Mascot of the Claude Code HUD: drawing and animation.
// ActivityLog.cs works out what Claude is doing, Overlay.cs puts the mascot over the terminal. Build with build.cmd.
// Pose sheet: mascot.exe --atlas <folder>  -> atlas.png, one row per pose, 90 frames at 30 fps.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

enum Act { Idle, Think, Write, Read, Command, Search, Agents, Waiting, Server, Test, GitHub, Mail, Browser, Data, Calendar, Error, Slow }
enum Bg { Script, Agent, Web }
class Orbit { public string Id; public Bg Kind; public double Size, Pop = -1; }

// a value that reaches its target like a spring
class Spring {
  public double V, T, S; readonly double k, d;
  public Spring(double v, double freq, double damp) { V = T = v; k = freq * freq; d = 2 * damp * freq; }
  public void Step(double dt) { S += ((T - V) * k - S * d) * dt; V += S * dt; }
}

class Mascot {
  readonly List<Spring> all = new List<Spring>();
  Spring N(double v, double f, double d) { var s = new Spring(v, f, d); all.Add(s); return s; }
  readonly Spring hr, hg, hb, smile, open, wide, brow, blush, sweat, dizzy, sleep, gx, gy, tilt, jump, squash, scale, shift, lx, ly, rx, ry;
  readonly Spring[] prop = new Spring[17];
  readonly Random rnd;
  double trouble, t, blinkAt = 1.5, blink = 1, lookAt = 1, party = 9, still; Act was = Act.Idle;
  public Act Now; public double Risk; public bool Trouble; public readonly List<Orbit> Orbits = new List<Orbit>(); public bool HasMouse; public double MouseX, MouseY;

  static readonly Color Skin = Color.FromArgb(222, 124, 88), Ink = Color.FromArgb(48, 26, 22);

  public Mascot(int seed) {
    rnd = new Random(seed);
    hr = N(60, 4, 1); hg = N(220, 4, 1); hb = N(130, 4, 1);
    smile = N(.8, 9, .7); open = N(0, 11, .75); wide = N(0, 10, .6); brow = N(0, 9, .7); blush = N(.6, 4, 1); sweat = N(0, 5, 1); dizzy = N(0, 7, 1); sleep = N(0, 3, 1);
    gx = N(0, 11, .8); gy = N(0, 11, .8); tilt = N(0, 7, .55); jump = N(0, 13, .33); squash = N(0, 15, .3); scale = N(1, 9, .7); shift = N(0, 9, .7);
    lx = N(-35, 14, .6); ly = N(8, 14, .6); rx = N(35, 14, .6); ry = N(8, 14, .6);
    for (int i = 0; i < prop.Length; i++) prop[i] = N(0, 12, .6);
  }
  static double Cl(double v, double a, double z) { return v < a ? a : v > z ? z : v; }
  void Hands(double a, double b, double c, double d) { lx.T = a; ly.T = b; rx.T = c; ry.T = d; }

  public void Step(double dt) {
    t += dt; still += dt; party += dt; trouble += ((Trouble ? 1 : 0) - trouble) * Math.Min(1, dt * 8);
    if (Now != was) {
      if (Now == Act.Idle) { party = 0; jump.S = 105; squash.S = -3; }
      else { squash.S = 1.2; if (Now == Act.Waiting) jump.S = 70; }
      was = Now; still = 0;
    }
    foreach (var o in Orbits) { if (o.Pop < 0) o.Size = Math.Min(1, o.Size + dt * 4); else o.Pop += dt; }
    Orbits.RemoveAll(o => o.Pop > .7);
    bool ko = Risk >= 85, night = Now == Act.Idle && still > 240 && !ko, glad = party < 1.7 && !ko;
    // halo = context usage
    Color h = Risk < 50 ? Color.FromArgb(50, 215, 130) : Risk < 70 ? Color.FromArgb(240, 205, 60) : Risk < 85 ? Color.FromArgb(255, 140, 40) : Color.FromArgb(255, 60, 60);
    if (Now == Act.Waiting && Math.Sin(t * 5) > 0) h = Color.White; // blinking: your turn
    if (Now == Act.Error) h = Color.FromArgb(255, 60, 60);
    hr.T = h.R; hg.T = h.G; hb.T = h.B;
    smile.T = Risk < 50 ? .85 : Risk < 70 ? .25 : ko ? -.35 : -.7;
    open.T = ko ? .5 : 0; wide.T = Risk >= 70 && !ko ? .9 : 0; brow.T = Risk >= 70 && !ko ? 1 : 0;
    blush.T = Risk < 50 ? .8 : .2; sweat.T = Risk >= 70 && !ko ? 1 : 0; dizzy.T = ko ? 1 : 0; sleep.T = night ? 1 : 0;
    double lean = 0;
    // free gaze
    if (HasMouse && !night && (Now == Act.Idle || Now == Act.Waiting)) { gx.T = MouseX; gy.T = MouseY; lookAt = t + .8; }
    else if (t > lookAt) {
      if (rnd.NextDouble() < .5) { gx.T = 0; gy.T = 0; } else { gx.T = rnd.NextDouble() * 1.6 - .8; gy.T = rnd.NextDouble() * .8 - .4; }
      lookAt = t + 1.2 + rnd.NextDouble() * 2; if (rnd.NextDouble() < .35) blinkAt = t;
    }
    for (int i = 0; i < prop.Length; i++) prop[i].T = i == (int)Now ? 1 : 0;
    scale.T = Now == Act.Agents ? .8 : Now == Act.Server ? .84 : 1; shift.T = Now == Act.Server ? -11 : 0;
    switch (Now) {
      case Act.Idle:
        if (glad) { Hands(-37, -27 + Math.Sin(t * 22) * 3, 37, -27 - Math.Sin(t * 22) * 3); smile.T = 1; open.T = 1; blush.T = 1; }
        else if (night) Hands(-33, 14, 33, 14);
        else Hands(-36, 8 + Math.Sin(t * 2.1) * 1.2, 36, 8 + Math.Sin(t * 2.1) * 1.2);
        break;
      case Act.Think: // hand on chin, eyes up
        Hands(-35, 10, 13, 17 + Math.Sin(t * 3) * 1); gx.T = Math.Sin(t * .9) > 0 ? .7 : -.7; gy.T = -.8; lean = 4; if (!ko && Risk < 70) smile.T = .15; break;
      case Act.Write: // hands typing in turn
        double k = t * 13; Hands(-14 + Math.Sin(t * 2.3) * 4, 25 - Math.Max(0, Math.Sin(k)) * 7, 14 + Math.Sin(t * 1.9 + 1) * 4, 25 - Math.Max(0, -Math.Sin(k)) * 7);
        gx.T = Math.Sin(t * 1.7) * .5; gy.T = .75; if (Risk < 70) smile.T = .45; break;
      case Act.Read: // eyes scan the lines
        Hands(-20, 23, 20, 23); double q = (t * .9) % 1; gx.T = -.8 + 1.6 * Math.Min(1, q * 1.25); gy.T = .55 + .25 * ((t * .3) % 1); if (Risk < 70) smile.T = .3; break;
      case Act.Command:
        Hands(-23, 23, 23, 23); gx.T = Math.Sin(t * 1.3) * .3; gy.T = .7; if (Risk < 70) smile.T = .4; break;
      case Act.Search: // magnifying glass over one eye
        Hands(-35, 9, 27 + Math.Sin(t * 1.6) * 2.5, 15 + Math.Cos(t * 1.6) * 1.5); gx.T = Math.Sin(t * 1.6) * .8; gy.T = Math.Cos(t * 1.1) * .3; lean = Math.Sin(t * 1.6) * 4; if (Risk < 70) smile.T = .3; break;
      case Act.Agents: // conducts the little ones
        Hands(-34, -12 + Math.Sin(t * 5) * 9, 34, -12 - Math.Sin(t * 5) * 9); gx.T = Math.Sin(t * 2.5) * .8; gy.T = .3; break;
      case Act.Waiting: // waves
        Hands(-35, 10, 39 + Math.Sin(t * 9) * 5, -25 + Math.Abs(Math.Cos(t * 9)) * 2); lean = -3 + Math.Sin(t * 4.5) * 2; if (Risk < 70) { smile.T = 1; open.T = .75; } break;
    }
    double calm = Risk < 70 ? 1 : 0;
    switch (Now) {
      case Act.Server: Hands(-35, 10, 31 + Math.Sin(t * 3) * 3, 6); gx.T = .9; gy.T = Math.Sin(t * 1.4) * .5; if (calm > 0) smile.T = .4; break;
      case Act.Test: Hands(-34, 12, 17 + Math.Sin(t * 5) * 2.5, 17); gx.T = .7; gy.T = .6; lean = Math.Sin(t * 2.5) * 2; if (calm > 0) smile.T = .5; break;
      case Act.GitHub: Hands(-21, 20, 21, 20); gx.T = 0; gy.T = -.5 + .5 * Math.Sin(t * 3); if (calm > 0) smile.T = .8; break;
      case Act.Mail: Hands(-22, 24, 22, 24); gx.T = 0; gy.T = .8; if (calm > 0) smile.T = .7; break;
      case Act.Browser: Hands(-26, 22, 26, 22); gx.T = Math.Sin(t * 1.5) * .8; gy.T = .7; if (calm > 0) smile.T = .4; break;
      case Act.Data: Hands(-20, 19, 20, 19); gx.T = 0; gy.T = .3 + .5 * ((t * .8) % 1); if (calm > 0) smile.T = .35; break;
      case Act.Calendar: Hands(-20, 23, 20, 23); gx.T = Math.Sin(t * 2) * .3; gy.T = .75; if (calm > 0) smile.T = .5; break;
      case Act.Error: Hands(-35, 12, 25 + Math.Sin(t * 14) * 2.5, -22); gx.T = -.4; gy.T = -.3; smile.T = -.55; brow.T = 1; lean = -5; break;
      case Act.Slow: Hands(-35, 10, 35, 10); gx.T = -.8; gy.T = -.8; smile.T = -.15; brow.T = .5; break;
    }
    if (ko && Now == Act.Idle) { Hands(-36, 17, 36, 17); lean = Math.Sin(t * 2) * 6; }
    if (night) { gx.T = 0; gy.T = .4; smile.T = .15; open.T = .22; lean = 4; }
    tilt.T = lean + gx.T * 1.5;
    double e = t - blinkAt;
    blink = e < 0 ? 1 : e < .07 ? 1 - e / .07 : e < .11 ? 0 : e < .25 ? (e - .11) / .14 : 1;
    if (e > .25) blinkAt = t + (rnd.NextDouble() < .18 ? .12 : 2.2 + rnd.NextDouble() * 3.2);
    if (jump.V < 0 && jump.S < 0) { squash.S += Math.Min(2.4, -jump.S * .03); jump.V = 0; jump.S = 0; }
    jump.T = 0;
    foreach (var s in all) s.Step(dt);
  }

  // ---- drawing helpers
  static Color Mix(Color a, Color z, double k) { k = Cl(k, 0, 1); return Color.FromArgb(a.A, (int)(a.R + (z.R - a.R) * k), (int)(a.G + (z.G - a.G) * k), (int)(a.B + (z.B - a.B) * k)); }
  static Color Al(double a, Color c) { return Color.FromArgb((int)Cl(a * 255, 0, 255), c); }
  static PointF P(double x, double y) { return new PointF((float)x, (float)y); }
  static RectangleF Bx(double x, double y, double a, double b) { return new RectangleF((float)(x - a), (float)(y - b), (float)(2 * a), (float)(2 * b)); }
  static void Oval(Graphics q, Color c, double x, double y, double a, double b) { if (a > .05 && b > .05 && c.A > 0) using (var br = new SolidBrush(c)) q.FillEllipse(br, Bx(x, y, a, b)); }
  static Pen Line(Color c, double w) { var p = new Pen(c, (float)w); p.StartCap = p.EndCap = LineCap.Round; p.LineJoin = LineJoin.Round; return p; }
  static void Seg(Graphics q, Color c, double w, double x1, double y1, double x2, double y2) { using (var p = Line(c, w)) q.DrawLine(p, P(x1, y1), P(x2, y2)); }
  static GraphicsPath Round(double x, double y, double a, double b, double r) { // centre, half axes, radius
    r = Math.Min(r, Math.Min(a, b)); var g = new GraphicsPath(); float d = (float)(2 * r), l = (float)(x - a), o = (float)(y - b), w = (float)(2 * a), h = (float)(2 * b);
    g.AddArc(l, o, d, d, 180, 90); g.AddArc(l + w - d, o, d, d, 270, 90); g.AddArc(l + w - d, o + h - d, d, d, 0, 90); g.AddArc(l, o + h - d, d, d, 90, 90); g.CloseFigure(); return g;
  }
  static void Slab(Graphics q, Color c, double x, double y, double a, double b, double r) { using (var g = Round(x, y, a, b, r)) using (var br = new SolidBrush(c)) q.FillPath(br, g); }
  static void Glow(Graphics q, double x, double y, double a, double b, Color c) {
    using (var g = new GraphicsPath()) { g.AddEllipse(Bx(x, y, a, b)); using (var pg = new PathGradientBrush(g)) { pg.CenterPoint = P(x, y); pg.CenterColor = c; pg.SurroundColors = new[] { Color.FromArgb(0, c) }; q.FillPath(pg, g); } }
  }
  static void Star(Graphics q, double x, double y, double z, double rot, Color c) {
    if (z < .2) return; var p = new PointF[8];
    for (int i = 0; i < 8; i++) { double a = rot * .4 + i * Math.PI / 4, r = i % 2 == 0 ? z : z * .36; p[i] = P(x + Math.Cos(a) * r, y + Math.Sin(a) * r); }
    using (var br = new SolidBrush(c)) q.FillPolygon(br, p);
  }
  static void Hand(Graphics q, double x, double y) { Oval(q, Mix(Skin, Color.Black, .38), x, y + .5, 6, 5.7); Oval(q, Mix(Skin, Color.White, .1), x, y, 5.2, 4.9); Oval(q, Al(.45, Color.White), x - 1.6, y - 1.9, 1.9, 1.3); }

  // soft body: legs, volume, light. Also used for the mini clones
  static void Body(Graphics q, double step, double lookX) {
    Color dark = Mix(Skin, Color.FromArgb(90, 20, 10), .5), mid = Mix(Skin, dark, .35);
    for (int i = 0; i < 4; i++) { double x = -19.5 + i * 13, up = Math.Max(0, Math.Sin(step + i * Math.PI)) * 2.5; Slab(q, i % 3 == 0 ? mid : dark, x, 27 - up, 4.3, 7, 3.4); }
    Slab(q, dark, 0, 0, 30, 26, 17);
    using (var g = Round(0, -.4, 29.2, 25.2, 16.4)) {
      using (var pg = new PathGradientBrush(g)) {
        pg.CenterPoint = P(-9 + lookX * 2, -12);
        var cb = new ColorBlend(5); cb.Colors = new[] { mid, Mix(Skin, mid, .4), Skin, Mix(Skin, Color.White, .13), Mix(Skin, Color.White, .36) }; cb.Positions = new[] { 0f, .14f, .42f, .74f, 1f };
        pg.InterpolationColors = cb; q.FillPath(pg, g);
      }
      var st = q.Save(); q.SetClip(g, CombineMode.Intersect); Glow(q, 5, 25, 25, 9, Color.FromArgb(70, 255, 210, 160)); q.Restore(st);
    }
    var s2 = q.Save(); q.TranslateTransform(-14, -19); q.RotateTransform(-14); Glow(q, 0, 0, 12, 4.2, Color.FromArgb(170, 255, 255, 255)); q.Restore(s2);
  }

  void Eye(Graphics q, double x, double y, double w, double h, double k) { // capsule-shaped eye
    double white = Cl(wide.V * 1.4, 0, 1), px = gx.V * 1.7 * white, py = gy.V * 1.7 * white;
    if (white > .02) { Oval(q, Al(k * .4, Ink), x, y + .5, w + 3.4, h + 1); Oval(q, Al(k * white, Color.White), x, y, w + 2.5, h + .2); }
    double pw = w * (1 - white * .3), ph = h * (1 - white * .45);
    if (ph > .3) { Slab(q, Al(k, Ink), x + px, y + py, pw, ph, pw); double g = Math.Min(1, ph / 4); Oval(q, Al(k, Color.White), x + px - pw * .25 + gx.V * .5, y + py - ph * .45, pw * .46, 1.9 * g * (1 - white * .3)); Oval(q, Al(k * .65, Color.White), x + px + pw * .35, y + py + ph * .45, pw * .22, .9 * g); }
  }

  // a square of 100 units
  public void Draw(Graphics q, float size, float ox, float oy) {
    q.SmoothingMode = SmoothingMode.AntiAlias; q.PixelOffsetMode = PixelOffsetMode.HighQuality; q.Clear(Color.Transparent);
    q.TranslateTransform(ox, oy); q.ScaleTransform(size / 100f, size / 100f);
    Color halo = Color.FromArgb((int)Cl(hr.V, 0, 255), (int)Cl(hg.V, 0, 255), (int)Cl(hb.V, 0, 255));
    double beat = Risk >= 70 ? .5 + .5 * Math.Sin(t * (Risk >= 85 ? 6 : 3.5)) : .5 + .5 * Math.Sin(t * 1.4);
    Glow(q, 50, 52, 50, 48, Al(.62 + .22 * beat, halo));
    double lift = Cl(jump.V, 0, 12), breath = Math.Sin(t * (sleep.V > .5 ? 1.5 : 2.3)), sq = Cl(squash.V, -.15, .15) + breath * (.01 + sleep.V * .014), sc = scale.V;
    Oval(q, Al(.6 - lift * .03, Color.Black), 50 + shift.V, 94, 29 * sc - lift, 3);
    Satellites(q, false);
    var st = q.Save();
    q.TranslateTransform((float)(50 + shift.V), (float)(94 - lift)); q.ScaleTransform((float)(sc * (1 + sq)), (float)(sc * (1 - sq))); q.RotateTransform((float)tilt.V); q.TranslateTransform(0, -34);
    // arms go behind the body when they are at the sides
    Color arm = Mix(Skin, Color.FromArgb(90, 20, 10), .28);
    foreach (int s in new[] { -1, 1 }) { double x = s < 0 ? lx.V : rx.V, y = s < 0 ? ly.V : ry.V; if (Math.Abs(x) > 28) { Seg(q, arm, 9, s * 25, 5, x, y); Hand(q, x, y); } }
    Body(q, Now == Act.Agents || party < 1.7 ? t * 12 : Now == Act.Slow ? t * 9 : 0, gx.V);

    double fx = gx.V * 4.5, fy = gy.V * 3 - 6, turn = gx.V * .1, vis = 1 - Cl(dizzy.V, 0, 1), o = Cl(blink, 0, 1) * (1 - Cl(sleep.V, 0, 1));
    bool joy = party < 1.7 && Now == Act.Idle && Risk < 85;
    foreach (int s in new[] { -1, 1 }) {
      double ex = fx + s * 12.5 * (1 - s * turn), ey = fy;
      Glow(q, fx + s * 21 * (1 - s * turn), fy + 10.5, 6.5, 4.4, Al(.6 * blush.V, Color.FromArgb(255, 70, 90)));
      if (vis > .02) {
        if (o < .16 || joy) { double u = joy ? -5.6 : 4; using (var p = Line(Al(vis, Ink), 3)) q.DrawBezier(p, P(ex - 5.2, ey + (joy ? 2 : 0)), P(ex - 2.5, ey + u), P(ex + 2.5, ey + u), P(ex + 5.2, ey + (joy ? 2 : 0))); }
        else Eye(q, ex, ey, 3.9, 8 * o, vis);
        if (brow.V > .05) Seg(q, Al(brow.V * vis, Ink), 2.4, ex - 5, ey - 11.5 + s * -2.2 * -1 * -1, ex + 5, ey - 11.5 + s * 2.2);
      }
      if (dizzy.V > .02) { var pts = new PointF[24]; for (int i = 0; i < 24; i++) { double a = i * .54 + t * 4.5 * s, r = .4 + i * .29; pts[i] = P(ex + Math.Cos(a) * r, ey + Math.Sin(a) * r); } using (var p = Line(Al(dizzy.V, Ink), 1.9)) q.DrawCurve(p, pts); }
    }
    // mouth
    double mo = Cl(open.V, 0, 1.1), sm = Cl(smile.V, -1, 1.1), mx = fx * 1.05, my = fy + 12.5, half = 6.8;
    if (mo < .12) using (var p = Line(Ink, 2.5)) q.DrawBezier(p, P(mx - half, my - sm * 1.6), P(mx - 3, my + sm * 4.2), P(mx + 3, my + sm * 4.2), P(mx + half, my - sm * 1.6));
    else using (var g = new GraphicsPath()) {
      if (sm > .3) { double b = my + 1 + 10 * mo; g.AddBezier(P(mx - half - 1, my - 2), P(mx - 3, my - .8), P(mx + 3, my - .8), P(mx + half + 1, my - 2)); g.AddBezier(P(mx + half + 1, my - 2), P(mx + half, b), P(mx - half, b), P(mx - half - 1, my - 2)); }
      else g.AddEllipse(Bx(mx, my + 1, 4, 1.2 + 5 * mo + breath * .5));
      g.CloseFigure(); using (var br = new SolidBrush(Color.FromArgb(96, 18, 26))) q.FillPath(br, g);
      var cs = q.Save(); q.SetClip(g, CombineMode.Intersect); Oval(q, Color.FromArgb(246, 100, 116), mx, my + 2 + 5.5 * mo, 4.6, 3.6); q.Restore(cs);
    }
    // sweat drop
    if (sweat.V > .02) { double c = (t * .5) % 1, y = -20 + c * c * 22, a = sweat.V * Cl((1 - c) * 5, 0, 1), z = 4 * Cl(c * 6, 0, 1); if (z > .3) using (var g = new GraphicsPath()) { g.AddBezier(P(26, y - z * 2), P(26 + z * 1.6, y + z * .6), P(26 + z, y + z * 1.3), P(26, y + z * 1.3)); g.AddBezier(P(26, y + z * 1.3), P(26 - z, y + z * 1.3), P(26 - z * 1.6, y + z * .6), P(26, y - z * 2)); using (var br = new SolidBrush(Al(a, Color.FromArgb(95, 200, 255)))) q.FillPath(br, g); Oval(q, Al(a * .9, Color.White), 25, y + .3, .9, 1.4); } }

    Props(q);
    foreach (int s in new[] { -1, 1 }) { double x = s < 0 ? lx.V : rx.V, y = s < 0 ? ly.V : ry.V; if (Math.Abs(x) <= 28) { Seg(q, arm, 8.5, s * 27, 9, x + s * 3, y); Hand(q, x, y); } }
    q.Restore(st);

    // around the body
    Satellites(q, true); Around(q);
    double w = prop[(int)Act.Think].V;
    if (w > .03) for (int i = 0; i < 3; i++) { double pop = Cl(((t * .9) % 1.6 - i * .3) * 5, 0, 1); Oval(q, Al(w * pop, Color.FromArgb(200, 240, 255)), 71 + i * 8.5, 25 - i * 7, (2 + i * 1.3) * pop, (2 + i * 1.3) * pop); }
    w = prop[(int)Act.Waiting].V;
    if (w > .03) { // speech bubble with a question mark
      var b = q.Save(); q.TranslateTransform(22, (float)(17 + Math.Sin(t * 4) * 1.5)); q.ScaleTransform((float)w, (float)w);
      using (var g = new GraphicsPath()) { g.AddPolygon(new[] { P(1, 9), P(11, 17), P(9, 5) }); using (var br = new SolidBrush(Color.White)) q.FillPath(br, g); }
      Slab(q, Color.White, 0, 0, 15, 12.5, 8);
      using (var p = Line(Color.FromArgb(225, 80, 40), 3.4)) q.DrawCurve(p, new[] { P(-4.2, -4), P(0, -7.6), P(4.2, -4), P(1.2, -.3), P(0, 2.6) }); Oval(q, Color.FromArgb(225, 80, 40), 0, 7.4, 2, 2); q.Restore(b);
    }
    w = prop[(int)Act.Agents].V;
    if (w > .03) foreach (int s in new[] { -1, 1 }) { // mini clones hopping in turn
      double hop = Math.Abs(Math.Sin(t * 5 + (s > 0 ? Math.PI / 2 : 0))) * 6; var b = q.Save(); Oval(q, Al(.5 * w, Color.Black), 50 + s * 35, 95, 10, 2);
      q.TranslateTransform(50 + s * 35, (float)(95 - hop)); q.ScaleTransform((float)(.36 * w), (float)(.36 * w)); q.TranslateTransform(0, -34); Body(q, t * 14, 0);
      foreach (int z in new[] { -1, 1 }) Slab(q, Ink, z * 12 - s * 3, -5, 4.6, 9 * Math.Max(.15, blink), 4.6); q.Restore(b);
    }
    if (party < 1.6 && Risk < 85 && Now == Act.Idle) for (int i = 0; i < 9; i++) {
      double a = i * 2 * Math.PI / 9 + .3, k = 1 - Math.Pow(1 - Cl(party / 1.1, 0, 1), 3), z = 5 * Math.Sin(Math.PI * Cl(party / 1.6, 0, 1)) * (i % 2 == 0 ? 1 : .65);
      Star(q, 50 + Math.Cos(a) * (28 + 17 * k), 50 + Math.Sin(a) * (26 + 18 * k), z, t * 2 + i, i % 3 == 0 ? Color.FromArgb(255, 95, 205) : i % 3 == 1 ? Color.FromArgb(0, 229, 255) : Color.FromArgb(255, 240, 150));
    }
    if (dizzy.V > .02) for (int i = 0; i < 4; i++) { double a = t * 2.4 + i * Math.PI / 2, zf = Math.Sin(a); Star(q, 50 + Math.Cos(a) * 32, 27 + zf * 5, (3.8 + zf * 1.2) * dizzy.V, a, Mix(Color.FromArgb(255, 225, 90), Color.FromArgb(160, 100, 20), .5 - zf * .5)); }
    if (sleep.V > .05) for (int i = 0; i < 3; i++) { double k = (t * .28 + i / 3.0) % 1, z = 4 + k * 5, x = 74 + k * 15 + Math.Sin(k * 7) * 2, y = 31 - k * 24; using (var p = Line(Al(sleep.V * Math.Sin(Math.PI * k), Color.FromArgb(215, 200, 255)), 1.6 + k)) q.DrawLines(p, new[] { P(x - z / 2, y - z / 2), P(x + z / 2, y - z / 2), P(x - z / 2, y + z / 2), P(x + z / 2, y + z / 2) }); }
    q.ResetTransform();
  }

  // background jobs: one icon each, orbiting over the head; the icon pops when the job ends
  void Satellites(Graphics q, bool front) {
    int n = Orbits.Count;
    for (int i = 0; i < n && i < 6; i++) {
      double a = t * .9 + i * 2 * Math.PI / Math.Min(6, n), zf = Math.Sin(a); if ((zf >= 0) != front) continue;
      var o = Orbits[i]; double x = 50 + Math.Cos(a) * 40, y = 16 + zf * 7, k = o.Size * (.85 + .15 * zf);
      if (o.Pop >= 0) { double e = o.Pop / .7; for (int j = 0; j < 6; j++) Star(q, x + Math.Cos(j * 1.05) * 13 * e, y + Math.Sin(j * 1.05) * 13 * e, 4.5 * (1 - e), j, j % 2 == 0 ? Color.FromArgb(255, 240, 150) : Color.FromArgb(0, 229, 255)); continue; }
      var b = q.Save(); q.TranslateTransform((float)x, (float)y); q.ScaleTransform((float)k, (float)k); Oval(q, Al(.75, Color.Black), 0, 0, 9, 9);
      if (o.Kind == Bg.Agent) { q.ScaleTransform(.25f, .25f); Body(q, t * 10, 0); foreach (int z in new[] { -1, 1 }) Slab(q, Ink, z * 12, -5, 5, 9 * Math.Max(.15, blink), 5); }
      else if (o.Kind == Bg.Web) { Oval(q, Color.FromArgb(40, 140, 255), 0, 0, 7.4, 7.4); using (var p = new Pen(Color.FromArgb(215, 240, 255), 1.3f)) { q.DrawEllipse(p, Bx(0, 0, 7.4, 7.4)); q.DrawEllipse(p, Bx(0, 0, Math.Max(.3, 7 * Math.Abs(Math.Cos(t * 1.6))), 7.2)); q.DrawLine(p, P(-7, 0), P(7, 0)); } }
      else { q.RotateTransform((float)(t * 90 % 360)); Color g = Color.FromArgb(205, 215, 232); for (int j = 0; j < 8; j++) { double c = j * Math.PI / 4; Seg(q, g, 3, Math.Cos(c) * 4, Math.Sin(c) * 4, Math.Cos(c) * 6.8, Math.Sin(c) * 6.8); } Oval(q, g, 0, 0, 5.6, 5.6); Oval(q, Color.FromArgb(30, 36, 50), 0, 0, 2.4, 2.4); }
      q.Restore(b);
    }
  }
  void Around(Graphics q) {
    double w = prop[(int)Act.Server].V;
    if (w > .03) { // server rack with blinking lights
      var b = q.Save(); q.TranslateTransform(83, (float)(66 + (1 - w) * 20)); q.ScaleTransform((float)w, (float)w);
      Slab(q, Color.FromArgb(120, 135, 165), 0, 0, 14, 29, 3); Slab(q, Color.FromArgb(28, 36, 54), 0, 0, 12.4, 27.4, 2);
      for (int r = 0; r < 4; r++) { double y = -20 + r * 13.2; Slab(q, Color.FromArgb(62, 76, 106), 0, y, 10.6, 5.2, 1.4); for (int i = 0; i < 3; i++) { bool on = Math.Sin(t * (7 + i * 2 + r) + r * 2.1 + i) > -.1; Oval(q, on ? (i == 2 ? Color.FromArgb(255, 190, 60) : Color.FromArgb(70, 255, 150)) : Color.FromArgb(35, 48, 60), -6.6 + i * 5, y, 1.8, 1.8); } }
      q.Restore(b);
    }
    w = Math.Max(prop[(int)Act.Error].V, trouble);
    if (w > .03) { var b = q.Save(); q.TranslateTransform(18, (float)(19 + Math.Sin(t * 6))); q.ScaleTransform((float)w, (float)w); Oval(q, Color.White, 0, 0, 13.5, 13.5); Oval(q, Color.FromArgb(228, 36, 44), 0, 0, 12, 12); Seg(q, Color.White, 4, 0, -6, 0, 1); Oval(q, Color.White, 0, 6.6, 2.2, 2.2); q.Restore(b); }
    w = prop[(int)Act.Slow].V;
    if (w > .03) { var b = q.Save(); q.TranslateTransform(20, 20); q.ScaleTransform((float)w, (float)w); Oval(q, Color.FromArgb(255, 190, 60), 0, 0, 16, 16); Oval(q, Color.White, 0, 0, 13, 13); for (int i = 0; i < 4; i++) { double a = i * Math.PI / 2; Oval(q, Color.FromArgb(120, 130, 150), Math.Cos(a) * 10.6, Math.Sin(a) * 10.6, 1.1, 1.1); } double m = t * 3; Seg(q, Ink, 2.6, 0, 0, Math.Sin(m / 8) * 6, -Math.Cos(m / 8) * 6); Seg(q, Color.FromArgb(228, 60, 44), 2, 0, 0, Math.Sin(m) * 9.4, -Math.Cos(m) * 9.4); q.Restore(b); }
  }
  static readonly Font Num = new Font("Segoe UI", 13, FontStyle.Bold, GraphicsUnit.Pixel);
  void Props(Graphics q) {
    Props2(q);
    double w = prop[(int)Act.Write].V;
    if (w > .03) { // keyboard
      var b = q.Save(); q.TranslateTransform(0, (float)(29 + (1 - w) * 12)); q.ScaleTransform((float)w, (float)w);
      Slab(q, Color.FromArgb(20, 24, 34), 0, 1.5, 30, 6.8, 3); Slab(q, Color.FromArgb(72, 82, 104), 0, 0, 30, 6.6, 3);
      int hot = (int)(t * 8) * 7 % 14;
      for (int r = 0; r < 2; r++) for (int i = 0; i < 7; i++) { bool on = r * 7 + i == hot; Slab(q, on ? Color.FromArgb(0, 229, 255) : Color.FromArgb(214, 222, 236), -23.4 + i * 7.8, -2.7 + r * 5.4 + (on ? .5 : 0), 2.9, 1.8, 1); }
      q.Restore(b);
    }
    w = prop[(int)Act.Read].V;
    if (w > .03) { // page being turned
      var b = q.Save(); q.TranslateTransform(0, (float)(22 + (1 - w) * 14)); q.ScaleTransform((float)w, (float)w);
      double f = (t * .3) % 1, flip = f > .82 ? Math.Cos((f - .82) / .18 * Math.PI) : 1;
      Slab(q, Color.FromArgb(196, 204, 218), 1, 1, 19, 12, 2); Page(q, 19); if (flip < 1 && flip > 0) { q.TranslateTransform(-19, 0); q.ScaleTransform((float)Math.Max(.03, flip), 1); q.TranslateTransform(19, 0); Page(q, 19); }
      q.Restore(b);
    }
    w = prop[(int)Act.Command].V;
    if (w > .03) { // small terminal
      var b = q.Save(); q.TranslateTransform(0, (float)(21 + (1 - w) * 14)); q.ScaleTransform((float)w, (float)w);
      Slab(q, Color.FromArgb(150, 162, 186), 0, 0, 23, 13, 3.5); Slab(q, Color.FromArgb(12, 18, 26), 0, 0, 21.4, 11.4, 2.4);
      Color g = Color.FromArgb(70, 240, 140); using (var p = Line(g, 2.4)) q.DrawLines(p, new[] { P(-16, -6.5), P(-12, -3), P(-16, .5) });
      double run = (t * .8) % 1; Seg(q, g, 2.4, -8, -3, -8 + 21 * Math.Min(1, run * 1.4), -3); Seg(q, Color.FromArgb(110, 130, 155), 2, -8, 5, -8 + 14 * Cl(run * 2 - .8, 0, 1), 5);
      q.Restore(b);
    }
    w = prop[(int)Act.Search].V;
    if (w > .03) { // magnifying glass: the eye behind it looks huge
      double x = 12.5 + gx.V * 5, y = -6 + gy.V * 3; Seg(q, Color.FromArgb(70, 40, 30), 5.5, x + 9, y + 10, rx.V + 1, ry.V + 1);
      Oval(q, Color.FromArgb(235, 246, 255), x, y, 13 * w, 13 * w); Slab(q, Ink, x + gx.V * 3, y + gy.V * 3, 5.6 * w, 9.4 * w * Math.Max(.12, blink), 5.6); Oval(q, Color.White, x + gx.V * 3 - 1.6, y + gy.V * 3 - 4 * blink, 2.6 * w, 2.8 * w * blink);
      using (var p = new Pen(Color.FromArgb(255, 205, 80), 3.2f)) q.DrawEllipse(p, Bx(x, y, 13 * w, 13 * w)); using (var p = Line(Color.FromArgb(200, 255, 255, 255), 2)) q.DrawArc(p, Bx(x, y, 9.6 * w, 9.6 * w), 195, 55);
    }
  }
  delegate void Art();
  void Held(Graphics q, Act a, double y, Art art) { double w = prop[(int)a].V; if (w < .03) return; var b = q.Save(); q.TranslateTransform(0, (float)(y + (1 - w) * 14)); q.ScaleTransform((float)w, (float)w); art(); q.Restore(b); }
  void Props2(Graphics q) {
    double w = prop[(int)Act.Server].V;
    if (w > .03) using (var p = Line(Al(w, Color.FromArgb(0, 200, 255)), 3)) q.DrawBezier(p, P(rx.V, ry.V), P(rx.V + 4, ry.V + 16), P(rx.V + 2, 24), P(47, 18));
    w = prop[(int)Act.Test].V;
    if (w > .03) { // lab goggles
      double x = gx.V * 4.5, y = gy.V * 3 - 6; foreach (int s in new[] { -1, 1 }) { Oval(q, Al(.22 * w, Color.FromArgb(120, 230, 255)), x + s * 12.5, y, 10.5, 10.5); using (var p = new Pen(Al(w, Color.FromArgb(225, 250, 255)), 2.4f)) q.DrawEllipse(p, Bx(x + s * 12.5, y, 10.5, 10.5)); }
    }
    w = prop[(int)Act.Test].V;
    if (w > .03) { // bubbling flask
      var b = q.Save(); q.TranslateTransform((float)(rx.V - 3), (float)(ry.V + 1)); q.RotateTransform((float)(Math.Sin(t * 5) * 9)); q.ScaleTransform((float)w, (float)w);
      using (var g = new GraphicsPath()) { g.AddPolygon(new[] { P(-3.6, -13), P(3.6, -13), P(3.6, -4), P(13, 13), P(-13, 13), P(-3.6, -4) }); using (var br = new SolidBrush(Color.FromArgb(225, 226, 244, 255))) q.FillPath(br, g);
        var c = q.Save(); q.SetClip(g, CombineMode.Intersect); Slab(q, Color.FromArgb(176, 70, 255), 0, 10 + Math.Sin(t * 6) * .6, 16, 7, 1); for (int i = 0; i < 4; i++) { double k = (t * 1.1 + i * .27) % 1; Oval(q, Color.FromArgb(232, 190, 255), -6 + i * 4, 12 - k * 9, 1.6, 1.6); } q.Restore(c);
        using (var p = Line(Color.White, 1.6)) q.DrawPath(p, g); }
      for (int i = 0; i < 3; i++) { double k = (t * .8 + i / 3.0) % 1; Oval(q, Al(1 - k, Color.FromArgb(205, 120, 255)), Math.Sin(k * 6 + i) * 3, -15 - k * 15, 1.4 + k * 2, 1.4 + k * 2); } q.Restore(b);
    }
    Held(q, Act.GitHub, 21, () => { // parcel being shipped
      double k = (t * .8) % 1; Color up = Color.FromArgb(70, 240, 140); double y = -14 - k * 13; using (var p = Line(Al(Math.Sin(k * Math.PI), up), 3.6)) { q.DrawLine(p, P(0, y + 8), P(0, y - 4)); q.DrawLines(p, new[] { P(-5.5, y + 1), P(0, y - 5), P(5.5, y + 1) }); }
      Slab(q, Color.FromArgb(120, 78, 40), 0, .8, 19, 13, 2); Slab(q, Color.FromArgb(208, 152, 92), 0, 0, 19, 12.4, 2); Slab(q, Color.FromArgb(232, 184, 126), 0, -9.4, 19, 3, 1.4); Slab(q, Color.FromArgb(250, 226, 170), 0, 0, 3.4, 12.4, .5); Slab(q, Color.White, 11, 5, 5, 3.4, .8); });
    Held(q, Act.Mail, 23, () => { // envelope opening, the letter slides out
      double k = .5 - .5 * Math.Cos(t * 2.6); Color y1 = Color.FromArgb(255, 205, 84), y2 = Color.FromArgb(232, 164, 40);
      using (var br = new SolidBrush(y2)) q.FillPolygon(br, new[] { P(-21, -9), P(21, -9), P(0, -9 - 13 * k) });
      Slab(q, Color.White, 0, -5 - 9 * k, 16, 9, 1.4); for (int i = 0; i < 2; i++) Slab(q, Color.FromArgb(150, 160, 178), 0, -10 - 9 * k + i * 4, 11, 1, 1);
      Slab(q, y1, 0, 2, 21, 11, 2); using (var p = Line(y2, 2)) q.DrawLines(p, new[] { P(-20, -7.5), P(0, 5), P(20, -7.5) }); Oval(q, Color.FromArgb(228, 60, 50), 0, 5, 3.4, 3.4); });
    Held(q, Act.Browser, 20, () => { // browser window with a clicking cursor
      Slab(q, Color.FromArgb(38, 98, 214), 0, 0, 26, 15.5, 3.5); Slab(q, Color.FromArgb(246, 249, 255), 0, 3.6, 24.4, 10.6, 1.6);
      Color[] d = { Color.FromArgb(255, 96, 88), Color.FromArgb(255, 200, 60), Color.FromArgb(70, 214, 110) }; for (int i = 0; i < 3; i++) Oval(q, d[i], -21.5 + i * 5, -11, 1.8, 1.8); Slab(q, Color.White, 7, -11, 15, 2, 2);
      Slab(q, Color.FromArgb(160, 196, 250), -13, 3, 8, 6.6, 1.4); double c = (t * .7) % 1, x = -10 + 20 * Cl(c * 2, 0, 1), y = 7 - 6 * Cl(c * 2, 0, 1); bool hit = c > .55 && c < .8;
      Slab(q, hit ? Color.FromArgb(255, 130, 60) : Color.FromArgb(70, 200, 130), 10, 1, 9, 3, 1.6); Slab(q, Color.FromArgb(190, 198, 212), 9, 8.6, 10, 1.1, 1);
      if (hit) using (var p = new Pen(Al(1 - (c - .55) * 4, Color.FromArgb(255, 100, 40)), 1.8f)) q.DrawEllipse(p, Bx(x, y, 3 + (c - .55) * 40, 3 + (c - .55) * 40));
      var cur = new[] { P(x, y), P(x, y + 12), P(x + 3, y + 9), P(x + 8.4, y + 8.8) }; using (var br = new SolidBrush(Ink)) q.FillPolygon(br, cur); using (var p = Line(Color.White, 1.3)) q.DrawPolygon(p, cur); });
    Held(q, Act.Data, 20, () => { // database cylinder with a light moving down
      double k = (t * .8) % 1; for (int i = 2; i >= 0; i--) { double y = -8 + i * 8.6; bool on = (int)(k * 3) == i; Color c = on ? Color.FromArgb(255, 196, 70) : Color.FromArgb(214, 52, 48); Oval(q, Mix(c, Color.Black, .4), 0, y + 5, 17, 5); using (var br = new SolidBrush(Mix(c, Color.Black, .16))) q.FillRectangle(br, -17, (float)y, 34, 5); Oval(q, Mix(c, Color.Black, .16), 0, y + 4.4, 17, 4.6); Oval(q, Mix(c, Color.White, .28), 0, y, 17, 4.6); Oval(q, Color.White, 12, y + 6, 1.2, 1.2); } });
    Held(q, Act.Calendar, 21, () => { // calendar pages flipping
      double k = (t * .9) % 1; int day = 1 + (int)(t * .9) % 28; Slab(q, Color.FromArgb(176, 186, 204), 1, 1.4, 18.5, 15, 2.5); Day(q, day + 1); if (k > .55) { q.TranslateTransform(0, -9); q.ScaleTransform(1, (float)Math.Max(.03, 1 - (k - .55) / .45)); q.TranslateTransform(0, 9); } Day(q, day);
    });
  }
  static void Day(Graphics q, int n) {
    Slab(q, Color.FromArgb(252, 252, 250), 0, 0, 18.5, 14.6, 2.5); Slab(q, Color.FromArgb(226, 52, 52), 0, -11.4, 18.5, 4.2, 2.5); foreach (int s in new[] { -1, 1 }) Seg(q, Color.White, 2, s * 9, -15.4, s * 9, -11.5);
    using (var g = new GraphicsPath()) using (var f = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center }) { g.AddString(n.ToString(), Num.FontFamily, 1, 19, P(0, 4), f); using (var br = new SolidBrush(Ink)) q.FillPath(br, g); }
  }
  static void Page(Graphics q, double a) {
    Slab(q, Color.FromArgb(250, 250, 246), 0, 0, a, 12, 2); Slab(q, Color.FromArgb(222, 124, 88), -6, -7.4, 8, 1.4, 1);
    for (int i = 0; i < 3; i++) Slab(q, Color.FromArgb(150, 160, 178), i == 2 ? -4 : 0, -2.8 + i * 4.4, i == 2 ? 9.5 : 13.5, 1, 1);
  }
}

static class PoseSheet {
  static object[] R(string name, Act a, int risk, params Bg[] bg) { return new object[] { name, a, risk, bg }; }
  public static void Atlas(string dir) {
    object[][] rows = { R("idle", Act.Idle, 20), R("think", Act.Think, 20), R("write", Act.Write, 20), R("read", Act.Read, 20), R("command", Act.Command, 20),
      R("search", Act.Search, 20), R("browser", Act.Browser, 20), R("server", Act.Server, 20), R("test", Act.Test, 20), R("github", Act.GitHub, 20), R("mail", Act.Mail, 20),
      R("data", Act.Data, 20), R("calendar", Act.Calendar, 20), R("agents", Act.Agents, 20), R("background", Act.Think, 20, Bg.Script, Bg.Agent, Bg.Web),
      R("background-done", Act.Write, 20, Bg.Script, Bg.Agent), R("waiting", Act.Waiting, 20), R("error", Act.Error, 20), R("slow", Act.Slow, 20),
      R("done", Act.Idle, 20), R("sleep", Act.Idle, 20), R("context-60", Act.Write, 60), R("context-78", Act.Write, 78), R("context-95", Act.Idle, 95) };
    int z = 128, n = 90; var names = new List<string>();
    using (var sheet = new Bitmap(n * z, rows.Length * z, PixelFormat.Format32bppPArgb)) using (var sg = Graphics.FromImage(sheet)) {
      for (int k = 0; k < rows.Length; k++) {
        string name = (string)rows[k][0]; names.Add(name); var m = new Mascot(k + 3); m.Risk = (int)rows[k][2]; m.Now = name == "done" ? Act.Write : (Act)rows[k][1];
        foreach (Bg b in (Bg[])rows[k][3]) m.Orbits.Add(new Orbit { Kind = b });
        double warm = name == "sleep" ? 262 : 4; for (double s = 0; s < warm; s += .01) m.Step(.01);
        for (int i = 0; i < n; i++) using (var b = new Bitmap(z, z, PixelFormat.Format32bppPArgb)) using (var q = Graphics.FromImage(b)) {
          if (name == "done" && i == 12) m.Now = Act.Idle;
          if (name == "background-done" && i == 30) m.Orbits[0].Pop = 0;
          for (int s = 0; s < 4; s++) m.Step(1 / 120.0); m.Draw(q, z, 0, 0); sg.DrawImageUnscaled(b, i * z, k * z);
        }
      }
      sheet.Save(Path.Combine(dir, "atlas.png"), ImageFormat.Png); File.WriteAllLines(Path.Combine(dir, "atlas.txt"), names.ToArray());
    }
  }
}
