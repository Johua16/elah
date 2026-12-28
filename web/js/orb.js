// The Living Orb: light filaments drawn on canvas with additive blending.
// States blend smoothly into one another; rendering pauses when hidden.

// Each state: motion params + colour stops that travel around the ring (conic).
const STATES = {
  idle:      { amp: .55, speed: .3, glow: .6, spread: .045, cols: [[201,157,252],[255,255,255],[255,150,112],[255,200,150],[94,120,243],[201,157,252]] },
  urge:      { amp: .9, speed: .5, glow: .75, spread: .06, cols: [[255,150,112],[255,214,170],[255,120,96],[201,157,252],[255,180,120],[255,150,112]] },
  rescue:    { amp: .4, speed: .22, glow: .55, spread: .04, cols: [[94,120,243],[201,157,252],[255,255,255],[169,196,255],[94,120,243],[94,120,243]] },
  prayer:    { amp: .3, speed: .15, glow: .85, spread: .04, cols: [[243,199,122],[255,240,214],[255,176,120],[255,224,170],[243,199,122],[243,199,122]] },
  reflect:   { amp: .5, speed: .18, glow: .55, spread: .05, cols: [[70,84,224],[201,157,252],[169,196,255],[120,98,230],[94,120,243],[70,84,224]] },
  complete:  { amp: .4, speed: .26, glow: .9, spread: .05, cols: [[201,157,252],[143,227,196],[255,255,255],[169,196,255],[201,157,252],[201,157,252]] },
  milestone: { amp: .7, speed: .28, glow: 1, spread: .035, cols: [[255,150,112],[255,206,150],[201,157,252],[94,120,243],[201,157,252],[255,150,112]], eclipse: 1 },
  dawn:      { amp: .5, speed: .2, glow: .65, spread: .05, cols: [[255,196,140],[255,240,220],[255,150,112],[201,157,252],[255,180,130],[255,196,140]] }
};

const reduced = () => document.documentElement.classList.contains("rm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a, b, k) => a + (b - a) * k;

export class Orb {
  constructor(canvas, opts = {}) {
    this.c = canvas;
    this.x = canvas.getContext("2d");
    this.state = opts.state || "idle";
    const s = STATES[this.state];
    this.p = { amp: s.amp, speed: s.speed, glow: s.glow, spread: s.spread, eclipse: s.eclipse || 0, cols: s.cols.map(c => c.slice()) };
    this.t = Math.random() * 50;
    this.scale = opts.scale || .34;
    this.form = opts.form ?? 1;
    this.breath = 1; this.breathTarget = 1;
    this.press = 0; this.ripples = []; this.wave = 0;
    this.progress = null;
    this.count = opts.filaments || 22;
    this.run = true; this.visible = true;
    this.last = performance.now();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(e => { this.visible = e[0].isIntersecting; });
    this.io.observe(canvas);
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }
  resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    this.d = d; this.w = this.c.clientWidth; this.h = this.c.clientHeight;
    this.c.width = Math.max(1, this.w * d); this.c.height = Math.max(1, this.h * d);
    this.draw();
  }
  set(state) { if (STATES[state]) this.state = state; }
  tap() { this.press = 1; if (!reduced()) this.ripples.push({ r: 0, a: 1 }); }
  release() { this.wave = 1; }
  setBreath(v) { this.breathTarget = v; }
  destroy() { this.run = false; this.ro.disconnect(); this.io.disconnect(); }
  loop(now) {
    if (!this.run) return;
    requestAnimationFrame(this.loop);
    const dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    if (!this.visible || document.hidden) return;
    const rm = reduced();
    const s = STATES[this.state], k = 1 - Math.exp(-dt * 2.2), p = this.p;
    p.amp = lerp(p.amp, s.amp, k); p.speed = lerp(p.speed, s.speed, k); p.glow = lerp(p.glow, s.glow, k);
    p.spread = lerp(p.spread, s.spread, k); p.eclipse = lerp(p.eclipse, s.eclipse || 0, k);
    p.cols.forEach((c, i) => c.forEach((v, j) => c[j] = lerp(v, s.cols[i][j], k)));
    this.t += dt * p.speed * (rm ? .2 : 1);
    this.breath = lerp(this.breath, this.breathTarget, 1 - Math.exp(-dt * (rm ? 6 : 1.6)));
    this.press = Math.max(0, this.press - dt * 3);
    this.ripples.forEach(r => { r.r += dt * .9; r.a -= dt * .9; });
    this.ripples = this.ripples.filter(r => r.a > 0);
    this.wave = Math.max(0, this.wave - dt * .5);
    this.draw();
  }
  col(f, a) {
    const cs = this.p.cols, n = cs.length, v = ((f % 1) + 1) % 1 * n, i = Math.floor(v), m = v - i;
    const A = cs[i % n], B = cs[(i + 1) % n];
    return `rgba(${A[0] + (B[0] - A[0]) * m | 0},${A[1] + (B[1] - A[1]) * m | 0},${A[2] + (B[2] - A[2]) * m | 0},${a})`;
  }
  grad(x, cx, cy, a) {
    const cs = this.p.cols;
    if (!x.createConicGradient) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, 400); g.addColorStop(0, this.col(0, a)); g.addColorStop(1, this.col(.5, a)); return g; }
    const g = x.createConicGradient(this.t * .35 - Math.PI / 2, cx, cy);
    cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`));
    return g;
  }
  ring(x, cx, cy, R, f, fr, form) {
    const p = this.p, t = this.t, P = 140;
    const reveal = Math.min(1, Math.max(0, form * 1.5 - fr * .5));
    if (reveal <= 0) return false;
    const end = Math.PI * 2 * reveal, steps = Math.max(10, Math.round(P * reveal));
    x.beginPath();
    for (let i = 0; i <= steps; i++) {
      const th = -Math.PI / 2 + end * i / steps;
      const n = Math.sin(3 * th + t * 2.1 + f * .5) * .035 + Math.sin(5 * th - t * 1.5 + f * 1.3) * .018
        + Math.sin(2 * th + t * 1.1 + f * .25) * .028 + Math.sin(9 * th + t * 3 - f) * .005;
      const r = R * (1 + (fr - .5) * p.spread + n * p.amp + this.wave * .22 * Math.sin(th * 2 + f) * (1 - fr * .5));
      const px = cx + Math.cos(th) * r, py = cy + Math.sin(th) * r;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    return true;
  }
  draw() {
    const x = this.x, d = this.d, W = this.w * d, H = this.h * d;
    if (!W || !H) return;
    const p = this.p, t = this.t, cx = W / 2, cy = H / 2;
    const press = Math.sin(Math.min(1, this.press) * Math.PI) * .05;
    const R = Math.min(W, H) * this.scale * this.breath * (1 - press);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "source-over";
    x.clearRect(0, 0, W, H);
    const form = this.form;

    // Atmosphere halo
    let g = x.createRadialGradient(cx, cy, R * .8, cx, cy, R * 2);
    g.addColorStop(0, this.col(.15 + t * .03, .16 * p.glow * form));
    g.addColorStop(.5, this.col(.5 + t * .03, .05 * p.glow * form));
    g.addColorStop(1, this.col(.5, 0));
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // Dark glass interior
    g = x.createRadialGradient(cx - R * .15, cy - R * .2, R * .05, cx, cy, R);
    g.addColorStop(0, "rgba(28,32,58,.55)"); g.addColorStop(.6, "rgba(8,9,14,.9)"); g.addColorStop(1, "rgba(16,16,24,.6)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * .97, 0, Math.PI * 2); x.fill();

    // Slight tilt gives the ring physical presence
    x.translate(cx, cy); x.rotate(-.22); x.scale(1, .955); x.rotate(.22); x.translate(-cx, -cy);
    x.globalCompositeOperation = "lighter";
    const N = this.count;
    // Bloom pass: a few wide, faint strokes
    for (let f = 0; f < 4; f++) {
      if (!this.ring(x, cx, cy, R, f * 5, f / 3, form)) continue;
      x.strokeStyle = this.grad(x, cx, cy, .07 * p.glow); x.lineWidth = (14 - f * 3) * d; x.stroke();
    }
    // Filaments
    for (let f = 0; f < N; f++) {
      const fr = f / (N - 1);
      if (!this.ring(x, cx, cy, R, f, fr, form)) continue;
      const a = (.16 + .14 * (.5 + .5 * Math.sin(f * 1.7 + t * 2))) * (form < 1 ? form * .8 + .2 : 1);
      x.strokeStyle = this.grad(x, cx, cy, a); x.lineWidth = (f % 6 === 0 ? 1.8 : 1) * d; x.stroke();
    }
    // White-hot core thread
    if (this.ring(x, cx, cy, R, 0, .5, form)) { x.strokeStyle = `rgba(255,255,255,${.55 * Math.min(1, form)})`; x.lineWidth = 1.3 * d; x.stroke(); }

    // Motes
    for (let k = 0; k < 10 && form >= 1; k++) {
      const a = t * (.35 + (k % 3) * .12) + k * 2.4, rr = R * (1.02 + .06 * Math.sin(t * 1.3 + k));
      x.fillStyle = this.col(k / 10 + t * .05, .6);
      x.beginPath(); x.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, (k % 4 ? .9 : 1.6) * d, 0, Math.PI * 2); x.fill();
    }
    this.ripples.forEach(rp => {
      x.strokeStyle = this.grad(x, cx, cy, rp.a * .5); x.lineWidth = 1.4 * d;
      x.beginPath(); x.arc(cx, cy, R * (1 + rp.r * .7), 0, Math.PI * 2); x.stroke();
    });
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "source-over";

    // Eclipse: a dark disc rises in front of the light
    if (p.eclipse > .01) {
      const er = R * .93 * p.eclipse;
      g = x.createRadialGradient(cx, cy, er * .75, cx, cy, er);
      g.addColorStop(0, "#060607"); g.addColorStop(.94, "#09090c"); g.addColorStop(1, "rgba(6,6,7,0)");
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, er, 0, Math.PI * 2); x.fill();
    }

    // Countdown ring
    if (this.progress != null) {
      const rr = Math.min(W, H) * this.scale * 1.3, a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * this.progress;
      x.lineCap = "round";
      x.strokeStyle = "rgba(255,255,255,.07)"; x.lineWidth = 2 * d;
      x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = "rgba(201,157,252,.9)"; x.lineWidth = 2.2 * d;
      x.beginPath(); x.arc(cx, cy, rr, a0, a1); x.stroke();
      const ex = cx + Math.cos(a1) * rr, ey = cy + Math.sin(a1) * rr;
      g = x.createRadialGradient(ex, ey, 0, ex, ey, 11 * d);
      g.addColorStop(0, "rgba(255,255,255,.85)"); g.addColorStop(1, "rgba(201,157,252,0)");
      x.fillStyle = g; x.beginPath(); x.arc(ex, ey, 11 * d, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fff"; x.beginPath(); x.arc(ex, ey, 2.6 * d, 0, Math.PI * 2); x.fill();
    }
  }
}
