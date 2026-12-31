// Ner's Living Orb: a suspended sphere woven from light filaments, drawn in 3D on a 2D canvas
// (each filament is a tilted loop around the sphere, projected with depth). It listens to real audio
// levels: the microphone while listening, Ner's voice while speaking. Pauses when hidden; calmer in reduced motion.

const P = {
  idle:      { cols: [[201,157,252],[120,140,255],[255,255,255]], speed: .22, amp: .05, glow: .55, conv: 1,   twist: .4 },
  listening: { cols: [[110,170,255],[170,210,255],[235,245,255]], speed: .3,  amp: .07, glow: .7,  conv: 1.04, twist: .5 },
  thinking:  { cols: [[201,157,252],[150,120,240],[255,240,255]], speed: .55, amp: .03, glow: .6,  conv: .72, twist: 1.6 },
  speaking:  { cols: [[201,157,252],[255,255,255],[140,170,255]], speed: .32, amp: .06, glow: .8,  conv: 1,   twist: .5 },
  praying:   { cols: [[243,199,122],[255,232,190],[255,180,110]], speed: .1,  amp: .03, glow: .75, conv: .96, twist: .2 },
  rescue:    { cols: [[94,120,243],[201,157,252],[220,230,255]], speed: .16, amp: .03, glow: .6,  conv: 1,   twist: .3 },
  lost:      { cols: [[110,110,125],[150,150,165],[200,200,210]], speed: .05, amp: .01, glow: .25, conv: .92, twist: .1 },
  complete:  { cols: [[201,157,252],[143,227,196],[255,255,255]], speed: .2,  amp: .04, glow: .9,  conv: .8,  twist: .4 }
};
const lerp = (a, b, k) => a + (b - a) * k;
const reduced = () => document.documentElement.classList.contains("rm") || matchMedia("(prefers-reduced-motion: reduce)").matches;

export class NerOrb {
  constructor(canvas, { state = "idle", scale = .3, quality } = {}) {
    this.c = canvas; this.x = canvas.getContext("2d");
    this.state = state; this.scale = scale;
    const s = P[state]; this.p = { ...s, cols: s.cols.map(c => c.slice()) };
    this.level = 0; this.target = 0; this.bands = null;   // audio, 0..1
    this.breath = 1; this.breathTarget = 1; this.progress = null; this.wave = 0; this.contract = 0;
    this.t = Math.random() * 40; this.last = performance.now(); this.run = true; this.visible = true;
    const low = (navigator.hardwareConcurrency || 4) <= 4 || quality === "low";
    this.F = low ? 16 : 24;                // filaments
    this.S = low ? 64 : 96;                // points per filament
    // Each filament: a loop on the sphere, defined by a tilt and a phase. A golden-angle spread looks woven, not striped.
    this.fil = Array.from({ length: this.F }, (_, i) => ({ tilt: Math.acos(1 - 2 * (i + .5) / this.F), spin: i * 2.39996, ph: Math.random() * 6.28, w: i % 5 === 0 ? 1.7 : 1 }));
    this.motes = Array.from({ length: low ? 14 : 26 }, () => ({ a: Math.random() * 6.28, b: Math.random() * 6.28, r: 1.15 + Math.random() * .5, s: .1 + Math.random() * .3, z: Math.random() }));
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    this.io = new IntersectionObserver(e => { this.visible = e[0].isIntersecting; }); this.io.observe(canvas);
    this.resize(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  resize() { const d = Math.min(2, devicePixelRatio || 1); this.d = d; this.w = this.c.clientWidth; this.h = this.c.clientHeight; this.c.width = Math.max(1, this.w * d); this.c.height = Math.max(1, this.h * d); this.draw(); }
  set(state) { if (!P[state] || state === this.state) return; if (state === "complete") { this.contract = 1; setTimeout(() => (this.wave = 1), 450); } this.state = state; }
  /** Audio level 0..1 (RMS-ish). Optional frequency bands (array of 0..1) shape the speaking waveform. */
  setLevel(v, bands) { this.target = Math.max(0, Math.min(1, v || 0)); if (bands) this.bands = bands; }
  setBreath(v) { this.breathTarget = v; }
  pulse() { this.wave = 1; }
  destroy() { this.run = false; this.ro.disconnect(); this.io.disconnect(); }
  loop(now) {
    if (!this.run) return;
    requestAnimationFrame(this.loop);
    const dt = Math.min(.05, (now - this.last) / 1000);
    const rm = reduced();
    if (rm && now - (this.lastDraw || 0) < 200) return;   // reduced motion: a slow, gentle redraw
    this.last = now; this.lastDraw = now;
    if (!this.visible || document.hidden) return;
    const s = P[this.state], k = 1 - Math.exp(-dt * 2.4), p = this.p;
    for (const key of ["speed", "amp", "glow", "conv", "twist"]) p[key] = lerp(p[key], s[key], k);
    p.cols.forEach((c, i) => c.forEach((v, j) => (c[j] = lerp(v, s.cols[i][j], k))));
    this.level = lerp(this.level, this.target, 1 - Math.exp(-dt * (this.target > this.level ? 18 : 6)));
    this.t += dt * p.speed * (rm ? .25 : 1);
    this.breath = lerp(this.breath, this.breathTarget, 1 - Math.exp(-dt * 1.6));
    this.wave = Math.max(0, this.wave - dt * .6); this.contract = Math.max(0, this.contract - dt * 1.4);
    this.draw();
  }
  col(i, a) { const c = this.p.cols[i % 3]; return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
  draw() {
    const x = this.x, d = this.d, W = this.w * d, H = this.h * d; if (!W || !H) return;
    const p = this.p, t = this.t, cx = W / 2, cy = H / 2, L = this.level, st = this.state;
    const R = Math.min(W, H) * this.scale * this.breath * p.conv * (1 + (st === "listening" ? L * .12 : 0) - Math.sin(this.contract * Math.PI) * .12);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, W, H);

    // atmosphere
    let g = x.createRadialGradient(cx, cy, R * .2, cx, cy, R * 2.3);
    g.addColorStop(0, this.col(0, .2 * p.glow)); g.addColorStop(.45, this.col(1, .07 * p.glow)); g.addColorStop(1, this.col(1, 0));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // inner glass
    g = x.createRadialGradient(cx - R * .25, cy - R * .3, R * .05, cx, cy, R * 1.05);
    g.addColorStop(0, "rgba(40,40,70,.35)"); g.addColorStop(.7, "rgba(8,8,14,.55)"); g.addColorStop(1, "rgba(8,8,14,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.02, 0, 6.283); x.fill();

    x.globalCompositeOperation = "lighter";
    const rotY = t * .9, rotX = .35 + Math.sin(t * .3) * .08, cyR = Math.cos(rotY), syR = Math.sin(rotY), cxR = Math.cos(rotX), sxR = Math.sin(rotX);
    const bands = this.bands, speak = st === "speaking";
    for (let f = 0; f < this.F; f++) {
      const F = this.fil[f], ct = Math.cos(F.tilt), stt = Math.sin(F.tilt), sp = F.spin + t * p.twist * .3, cs = Math.cos(sp), ss = Math.sin(sp);
      x.beginPath();
      let front = 0;
      for (let i = 0; i <= this.S; i++) {
        const u = i / this.S * 6.283;
        // breathing organic distortion + audio: listening ripples everywhere, speaking forms a waveform near the equator
        let r = 1 + Math.sin(u * 3 + t * 2 + F.ph) * p.amp + Math.sin(u * 5 - t * 1.4 + f) * p.amp * .5;
        let px = Math.cos(u), py = Math.sin(u) * ct, pz = Math.sin(u) * stt;
        const rx = px * cs - pz * ss, rz = px * ss + pz * cs; px = rx; pz = rz;
        if (st === "listening") r += L * .14 * Math.sin(u * 6 + t * 9 + f);
        if (speak) { const eq = Math.exp(-py * py * 6), bi = bands ? bands[(i + f * 3) % bands.length] : L; r += eq * (bi * .32 + L * .12) * (.6 + .4 * Math.sin(u * 8 + t * 14)); }
        r += this.wave * .25 * Math.sin(u * 2 + f);
        // rotate the whole sphere
        let X = (px * cyR + pz * syR) * r, Z = (-px * syR + pz * cyR) * r, Y = py * r;
        const Y2 = Y * cxR - Z * sxR, Z2 = Y * sxR + Z * cxR;
        const persp = 1 / (1.9 - Z2 * .55), sx = cx + X * R * persp * 1.25, sy = cy + Y2 * R * persp * 1.25;
        front += Z2;
        i ? x.lineTo(sx, sy) : x.moveTo(sx, sy);
      }
      const depth = (front / this.S + 1) / 2;   // 0 back … 1 front
      x.strokeStyle = this.col(f, (.08 + .22 * depth) * (.6 + p.glow * .5) * (1 + L * .6));
      x.lineWidth = F.w * d * (.7 + depth * .6);
      x.stroke();
    }
    // bloom ring
    x.strokeStyle = this.col(2, .12 * p.glow); x.lineWidth = 10 * d; x.beginPath(); x.arc(cx, cy, R * .98, 0, 6.283); x.stroke();
    // core light (thinking gathers it)
    const core = st === "thinking" ? .55 + .25 * Math.sin(t * 8) : st === "praying" ? .5 : .32 + L * .4;
    g = x.createRadialGradient(cx, cy, 0, cx, cy, R * .55);
    g.addColorStop(0, this.col(2, core)); g.addColorStop(.4, this.col(0, core * .35)); g.addColorStop(1, this.col(0, 0));
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * .55, 0, 6.283); x.fill();
    // motes
    if (st !== "lost") this.motes.forEach((m, i) => {
      const a = m.a + t * m.s, b = m.b + t * m.s * .6, rr = R * m.r * (st === "thinking" ? .85 : 1);
      const X = Math.cos(a) * Math.cos(b) * rr, Y = Math.sin(b) * rr * .8, Z = Math.sin(a) * Math.cos(b);
      x.fillStyle = this.col(i, .25 + .45 * (Z + 1) / 2); x.beginPath(); x.arc(cx + X, cy + Y, (i % 5 ? .8 : 1.6) * d, 0, 6.283); x.fill();
    });
    x.globalCompositeOperation = "source-over";
    // countdown (Rescue)
    if (this.progress != null) {
      const rr = Math.min(W, H) * this.scale * 1.45, a0 = -Math.PI / 2, a1 = a0 + 6.283 * this.progress;
      x.lineCap = "round"; x.strokeStyle = "rgba(255,255,255,.07)"; x.lineWidth = 2 * d; x.beginPath(); x.arc(cx, cy, rr, 0, 6.283); x.stroke();
      x.strokeStyle = "rgba(201,157,252,.9)"; x.lineWidth = 2.2 * d; x.beginPath(); x.arc(cx, cy, rr, a0, a1); x.stroke();
      x.fillStyle = "#fff"; x.beginPath(); x.arc(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr, 2.6 * d, 0, 6.283); x.fill();
    }
  }
}
