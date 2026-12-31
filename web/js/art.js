// Original illustration system: emotion characters, Ner, scenes, icons, brand mark.

function wobbly(n, r, amp, cx = 100, cy = 110, seed = 1) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, rr = r + (i % 2 ? -amp : amp) * (0.7 + 0.3 * Math.sin(i * seed));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  // smooth closed curve through points
  let d = "";
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    if (!i) d += `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

const SHAPES = {
  pebble: c => `<ellipse cx="100" cy="116" rx="80" ry="66" fill="${c}"/>`,
  roundsq: c => `<rect x="30" y="42" width="140" height="134" rx="50" fill="${c}"/>`,
  sun: c => `${Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return `<circle cx="${(100 + Math.cos(a) * 64).toFixed(1)}" cy="${(112 + Math.sin(a) * 64).toFixed(1)}" r="24" fill="${c}"/>`; }).join("")}<circle cx="100" cy="112" r="66" fill="${c}"/>`,
  sprout: c => `<path d="M100 18C138 66 166 98 166 132a66 66 0 0 1-132 0C34 98 62 66 100 18Z" fill="${c}"/>`,
  pill: c => `<rect x="18" y="86" width="164" height="76" rx="38" fill="${c}" transform="rotate(-4 100 124)"/>`,
  small: c => `<circle cx="100" cy="128" r="48" fill="${c}"/>`,
  drop: c => `<path d="M100 44c40 0 70 36 70 82 0 34-26 56-70 56s-70-22-70-56c0-46 30-82 70-82Z" fill="${c}"/>`,
  jagged: c => `<path d="${wobbly(18, 70, 9, 100, 114, 3)}" fill="${c}"/>`,
  pinch: c => `<path d="M38 62c0-14 10-22 24-22h76c14 0 24 8 24 22 0 18-16 30-16 52s16 34 16 52c0 14-10 22-24 22H62c-14 0-24-8-24-22 0-18 16-30 16-52S38 80 38 62Z" fill="${c}"/>`,
  tri: c => `<polygon points="100,46 168,168 32,168" fill="${c}" stroke="${c}" stroke-width="30" stroke-linejoin="round"/>`,
  cloud: c => `<circle cx="70" cy="120" r="44" fill="${c}"/><circle cx="128" cy="112" r="52" fill="${c}"/><circle cx="100" cy="82" r="42" fill="${c}"/><circle cx="100" cy="140" r="44" fill="${c}"/>`,
  melt: c => `<path d="M34 112c0-40 30-66 66-66s66 26 66 66v38c0 10-8 14-12 6-4-8-12-6-12 4v10c0 10-12 10-12 0v-6c0-8-10-8-12 0-2 12-16 12-18 0-2-8-12-6-12 2 0 10-14 10-14-2v-16c0-6-8-8-10 0-2 6-10 4-10-4Z" fill="${c}"/>`,
  flame: c => `<path d="M100 16c18 40 62 62 62 112a62 62 0 0 1-124 0c0-30 18-44 30-66 10 20 14 30 26 34-2-28-6-52 6-80Z" fill="${c}"/>`
};

function face(type, ink, cx = 100, cy = 120) {
  const e = (x, y, r = 6) => `<circle cx="${cx + x}" cy="${cy + y}" r="${r}" fill="${ink}"/>`;
  const p = (d, w = 4) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const L = cx - 22, Rr = cx + 22;
  switch (type) {
    case "smile": return e(-22, -8) + e(22, -8) + p(`M${cx - 18} ${cy + 12}Q${cx} ${cy + 32} ${cx + 18} ${cy + 12}`) + `<circle cx="${cx - 40}" cy="${cy + 8}" r="8" fill="#fff" opacity=".35"/><circle cx="${cx + 40}" cy="${cy + 8}" r="8" fill="#fff" opacity=".35"/>`;
    case "closed": return p(`M${L - 9} ${cy - 6}Q${L} ${cy + 2} ${L + 9} ${cy - 6}`) + p(`M${Rr - 9} ${cy - 6}Q${Rr} ${cy + 2} ${Rr + 9} ${cy - 6}`) + p(`M${cx - 10} ${cy + 16}Q${cx} ${cy + 23} ${cx + 10} ${cy + 16}`);
    case "soft": return e(-22, -6, 5.5) + e(22, -6, 5.5) + p(`M${cx - 12} ${cy + 14}Q${cx} ${cy + 22} ${cx + 12} ${cy + 14}`);
    case "up": return e(-20, -14, 7) + e(20, -14, 7) + `<circle cx="${cx - 18}" cy="${cy - 17}" r="2.4" fill="#fff"/><circle cx="${cx + 22}" cy="${cy - 17}" r="2.4" fill="#fff"/>` + p(`M${cx - 9} ${cy + 10}Q${cx} ${cy + 18} ${cx + 9} ${cy + 10}`);
    case "flat": return p(`M${L - 9} ${cy - 8}H${L + 9}`) + p(`M${Rr - 9} ${cy - 8}H${Rr + 9}`) + e(-22, -3, 4) + e(22, -3, 4) + p(`M${cx - 12} ${cy + 16}H${cx + 12}`);
    case "small": return e(-14, 4, 4.5) + e(14, 4, 4.5) + p(`M${cx - 7} ${cy + 22}Q${cx} ${cy + 18} ${cx + 7} ${cy + 22}`, 3.5);
    case "sad": return p(`M${L - 10} ${cy - 18}L${L + 8} ${cy - 24}`) + p(`M${Rr + 10} ${cy - 18}L${Rr - 8} ${cy - 24}`) + e(-22, -4) + e(22, -4) + p(`M${cx - 14} ${cy + 24}Q${cx} ${cy + 12} ${cx + 14} ${cy + 24}`);
    case "worried": return p(`M${L - 10} ${cy - 22}L${L + 8} ${cy - 16}`) + p(`M${Rr + 10} ${cy - 22}L${Rr - 8} ${cy - 16}`) + e(-22, -4, 7) + e(22, -4, 7) + p(`M${cx - 16} ${cy + 20}q5-6 10 0t10 0 10 0`);
    case "tense": return p(`M${L - 9} ${cy - 6}L${L + 9} ${cy - 2}`) + p(`M${Rr + 9} ${cy - 6}L${Rr - 9} ${cy - 2}`) + `<rect x="${cx - 16}" y="${cy + 10}" width="32" height="12" rx="4" fill="none" stroke="${ink}" stroke-width="4"/>` + p(`M${cx} ${cy + 10}V${cy + 22}`, 3);
    case "frown": return p(`M${L - 10} ${cy - 24}L${L + 10} ${cy - 16}`) + p(`M${Rr + 10} ${cy - 24}L${Rr - 10} ${cy - 16}`) + e(-20, -4) + e(20, -4) + p(`M${cx - 14} ${cy + 22}Q${cx} ${cy + 14} ${cx + 14} ${cy + 22}`);
    case "wide": return e(-22, -8, 10) + e(22, -8, 10) + `<circle cx="${cx - 19}" cy="${cy - 11}" r="3" fill="#fff" opacity=".9"/><circle cx="${cx + 25}" cy="${cy - 11}" r="3" fill="#fff" opacity=".9"/>` + `<ellipse cx="${cx}" cy="${cy + 20}" rx="7" ry="9" fill="${ink}"/>`;
    case "sleepy": return p(`M${L - 10} ${cy - 4}Q${L} ${cy + 4} ${L + 10} ${cy - 4}`) + p(`M${Rr - 10} ${cy - 4}Q${Rr} ${cy + 4} ${Rr + 10} ${cy - 4}`) + `<ellipse cx="${cx}" cy="${cy + 20}" rx="6" ry="5" fill="${ink}"/>`;
    case "side": return `<circle cx="${L}" cy="${cy - 6}" r="9" fill="#fff"/><circle cx="${Rr}" cy="${cy - 6}" r="9" fill="#fff"/>` + e(-17, -6, 5) + e(27, -6, 5) + p(`M${cx - 12} ${cy + 16}Q${cx + 4} ${cy + 24} ${cx + 14} ${cy + 12}`);
  }
  return "";
}

const FACE_Y = { pebble: 116, roundsq: 108, sun: 112, sprout: 132, pill: 124, small: 126, drop: 124, jagged: 114, pinch: 112, tri: 132, cloud: 116, melt: 108, flame: 128 };

export function character(e, cls = "") {
  const ink = e.faceInk || "#14121a";
  return `<svg class="char a-${e.anim} ${cls}" viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="100" cy="192" rx="56" ry="6" fill="#000" opacity=".12"/>
    <g class="cb">${SHAPES[e.shape](e.body)}
    <ellipse cx="78" cy="70" rx="22" ry="12" fill="#fff" opacity=".14" transform="rotate(-24 78 70)"/>
    ${face(e.face, ink, 100, FACE_Y[e.shape])}</g></svg>`;
}

// Ner — a small lamp-light companion. Poses change eyes, mouth and props.
export function ner(pose = "welcome", size = 64) {
  const eyes = {
    welcome: `<circle cx="42" cy="58" r="3.6"/><circle cx="58" cy="58" r="3.6"/>`,
    listen: `<circle cx="43" cy="59" r="3.6"/><circle cx="59" cy="57" r="3.6"/>`,
    encourage: `<path d="M37 58q5-5 10 0M53 58q5-5 10 0" fill="none" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>`,
    reflect: `<path d="M37 59h9M54 59h9" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>`,
    read: `<circle cx="44" cy="62" r="3"/><circle cx="56" cy="62" r="3"/>`,
    pray: `<path d="M37 58q5 4 10 0M53 58q5 4 10 0" fill="none" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>`,
    celebrate: `<path d="M37 59q5-6 10 0M53 59q5-6 10 0" fill="none" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>`,
    rest: `<path d="M37 60q5 3 10 0M53 60q5 3 10 0" fill="none" stroke="#2a1b10" stroke-width="2.4" stroke-linecap="round"/>`,
    think: `<circle cx="45" cy="55" r="3.4"/><circle cx="61" cy="55" r="3.4"/>`
  }[pose] || "";
  const mouth = { celebrate: `<path d="M44 68q6 7 12 0" fill="none" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>`, welcome: `<path d="M45 68q5 4 10 0" fill="none" stroke="#2a1b10" stroke-width="2.4" stroke-linecap="round"/>`, encourage: `<path d="M45 67q5 5 10 0" fill="none" stroke="#2a1b10" stroke-width="2.4" stroke-linecap="round"/>`, think: `<circle cx="52" cy="69" r="2"/>` }[pose] || `<path d="M46 68h8" stroke="#2a1b10" stroke-width="2.2" stroke-linecap="round"/>`;
  const prop = {
    read: `<path d="M30 78l20 5 20-5v12l-20 5-20-5Z" fill="#C99DFC"/><path d="M50 83v12" stroke="#7a5fb0" stroke-width="1.5"/>`,
    pray: `<path d="M46 84q4-10 4-14q0 4 4 14" fill="#FFE4B8" stroke="#E9B46A" stroke-width="1.5"/>`,
    celebrate: `<g fill="#FFE8C2"><circle cx="18" cy="30" r="2.5"/><circle cx="84" cy="24" r="2"/><circle cx="88" cy="52" r="2.5"/><circle cx="14" cy="58" r="2"/></g>`,
    think: `<g fill="#B1B1BA"><circle cx="80" cy="30" r="3"/><circle cx="88" cy="20" r="4"/></g>`,
    rest: `<text x="72" y="30" font-size="12" fill="#B1B1BA" font-family="serif">z</text><text x="80" y="20" font-size="9" fill="#B1B1BA" font-family="serif">z</text>`
  }[pose] || "";
  const id = "n" + Math.random().toString(36).slice(2, 7);
  return `<svg class="ner p-${pose}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
   <defs><radialGradient id="${id}g" cx="50%" cy="60%" r="50%"><stop offset="0" stop-color="#FFE9C9" stop-opacity=".55"/><stop offset="1" stop-color="#FF9670" stop-opacity="0"/></radialGradient>
   <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4E0"/><stop offset=".6" stop-color="#FFD39A"/><stop offset="1" stop-color="#FFAA7A"/></linearGradient></defs>
   <circle cx="50" cy="60" r="46" fill="url(#${id}g)"/>
   <g class="nb"><path d="M50 14c8 14 26 26 26 48a26 26 0 0 1-52 0c0-22 18-34 26-48Z" fill="url(#${id}b)"/>
   <path d="M50 30c4 9 12 16 12 28" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>
   <g fill="#2a1b10">${eyes}${mouth}</g>${prop}</g></svg>`;
}

// Layered atmospheric scenes with mountains. kind: dawn | day | dusk | night | void | glow | storm | bloom | moon
export function scene(kind, cls = "") {
  const P = {
    dawn: { sky: ["#3a2547", "#ff9b6a"], sun: "#FFD8A8", sunY: 118, m: ["#7a4a63", "#57334f", "#3a2440", "#1d1424"] },
    day: { sky: ["#24355f", "#8fb0e6"], sun: "#fff3d6", sunY: 54, m: ["#5a6f9c", "#3e5180", "#2a3860", "#151c33"] },
    dusk: { sky: ["#1e1938", "#c36f8a"], sun: "#ffb48c", sunY: 108, m: ["#6b4a78", "#4a3460", "#2d2045", "#140f24"] },
    night: { sky: ["#05060f", "#232a63"], moon: "#e8ecff", sunY: 48, m: ["#262d5c", "#1b2148", "#121634", "#090b1c"] },
    moon: { sky: ["#07070d", "#1d1a3c"], moon: "#f4efe4", sunY: 60, m: ["#22203f", "#17162e", "#0f0e20", "#070711"] },
    glow: { sky: ["#140d08", "#5a3a1c"], sun: "#FFE2A8", sunY: 84, m: [] },
    storm: { sky: ["#0d0f1a", "#3c3a5c"], m: ["#2e2d48", "#222138", "#16162a", "#0c0c18"] },
    bloom: { sky: ["#1d1020", "#c9739a"], sun: "#ffd6e2", sunY: 96, m: ["#7a3f63", "#5a2d4c", "#3a1c34", "#1c0e1a"] },
    void: { sky: ["#050506", "#111114"], m: [] }
  }[kind] || {};
  const id = "s" + Math.random().toString(36).slice(2, 7);
  const ridge = (y, amp, seed) => {
    let d = `M0 160L0 ${y}`;
    for (let i = 0; i <= 8; i++) { const x = i * 50, yy = y - amp * (0.5 + 0.5 * Math.sin(i * 1.7 + seed)) ; d += `Q${x - 25} ${yy - amp * .5} ${x} ${yy}`; }
    return d + "L400 160Z";
  };
  const mts = (P.m || []).map((c, i) => `<path d="${ridge(88 + i * 16, 26 - i * 3, i * 2.3 + 1)}" fill="${c}"/>`).join("");
  const sun = P.sun ? `<circle cx="300" cy="${P.sunY}" r="60" fill="url(#${id}h)"/><circle cx="300" cy="${P.sunY}" r="18" fill="${P.sun}"/>` : "";
  const moon = P.moon ? `<circle cx="300" cy="${P.sunY}" r="40" fill="url(#${id}h)"/><circle cx="300" cy="${P.sunY}" r="13" fill="${P.moon}"/><circle cx="306" cy="${P.sunY - 4}" r="11" fill="${P.sky[0]}" opacity=".9"/>` +
    Array.from({ length: 24 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 90 + 6}" r="${i % 5 ? .7 : 1.2}" fill="#fff" opacity="${.3 + (i % 4) * .15}"/>`).join("") : "";
  const halo = (P.sun || P.moon) || "#fff";
  return `<svg class="scene ${cls}" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
   <defs><linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="1" stop-color="${P.sky[1]}"/></linearGradient>
   <radialGradient id="${id}h"><stop offset="0" stop-color="${halo}" stop-opacity=".55"/><stop offset="1" stop-color="${halo}" stop-opacity="0"/></radialGradient></defs>
   <rect width="400" height="160" fill="url(#${id}k)"/>${sun}${moon}${mts}</svg>`;
}

// Custom line icons, 24px grid, 1.5 stroke
const I = {
  home: `<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1Z"/>`,
  journal: `<path d="M6 4h10a2 2 0 0 1 2 2v14H8a2 2 0 0 1-2-2Z"/><path d="M6 18a2 2 0 0 1 2-2h10M10 8h5"/>`,
  map: `<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 8 8"/><circle cx="18.2" cy="7.6" r="1.4" fill="currentColor"/>`,
  word: `<path d="M12 7c-2-1.5-5-2-8-1.5v12c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-12c-3-.5-6 0-8 1.5Z"/><path d="M12 7v12"/>`,
  you: `<circle cx="12" cy="9" r="3.5"/><path d="M5 19.5c1.2-3.2 4-4.8 7-4.8s5.8 1.6 7 4.8"/>`,
  close: `<path d="M6 6l12 12M18 6 6 18"/>`,
  back: `<path d="M15 5l-7 7 7 7"/>`,
  next: `<path d="M9 5l7 7-7 7"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  search: `<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>`,
  bookmark: `<path d="M7 4h10v16l-5-4-5 4Z"/>`,
  bookmarkOn: `<path d="M7 4h10v16l-5-4-5 4Z" fill="currentColor"/>`,
  play: `<path d="M8 5.5v13l10-6.5Z"/>`,
  stop: `<rect x="7" y="7" width="10" height="10" rx="1.5"/>`,
  edit: `<path d="M5 19h3l10-10-3-3L5 16Z"/><path d="m13.5 7.5 3 3"/>`,
  trash: `<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>`,
  chat: `<path d="M5 6h14v10H10l-4 3v-3H5Z"/>`,
  breath: `<path d="M4 9c3 0 3-3 6-3s3 3 6 3 3-3 4-3M4 15c3 0 3-3 6-3s3 3 6 3 3-3 4-3"/>`,
  pray: `<path d="M12 4c-1 3-4 6-4 10a4 4 0 0 0 8 0c0-4-3-7-4-10Z"/>`,
  quiet: `<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5Z"/>`,
  plan: `<path d="M8 6h11M8 12h11M8 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>`,
  shield: `<path d="M12 4 5 7v5c0 4 3 7 7 8 4-1 7-4 7-8V7Z"/>`,
  lock: `<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  listen: `<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>`,
  bell: `<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/>`,
  moon: `<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5Z"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>`,
  person: `<circle cx="9" cy="9" r="3"/><path d="M3.5 18c.8-2.6 3-4 5.5-4s4.7 1.4 5.5 4"/><path d="M16 7.5a2.5 2.5 0 1 1 0 5M18 14.5c1.3.6 2.2 1.8 2.5 3.5"/>`,
  sparkle: `<path d="M12 4c.6 4 2 5.4 6 6-4 .6-5.4 2-6 6-.6-4-2-5.4-6-6 4-.6 5.4-2 6-6Z"/>`,
  calendar: `<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16M8 4v4M16 4v4"/>`,
  list: `<path d="M5 7h14M5 12h14M5 17h10"/>`,
  copy: `<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V5a1 1 0 0 1 1-1h9"/>`,
  phone: `<path d="M7 4h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 5 6a2 2 0 0 1 2-2Z"/>`,
  timer: `<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2M10 3h4"/>`,
  leaf: `<path d="M6 18c0-8 5-12 13-12 0 8-4 13-12 13"/><path d="M6 18 13 11"/>`,
  textsize: `<path d="M4 18 8.5 6 13 18M5.7 14h5.6M15 18l2.5-7 2.5 7M15.8 16h3.4"/>`,
  dot: `<circle cx="12" cy="12" r="3" fill="currentColor"/>`,
  check: `<path d="m5 12.5 4.5 4.5L19 7.5"/>`,
  help: `<circle cx="12" cy="12" r="8"/><path d="M9.8 9.6a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 2-2.2 3.4M12 16.6v.1"/>`
};
export const icon = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ""}</svg>`;

// Brand mark: an open ring with a single point of light resting in the gap — a held breath.
export const mark = (size = 40, cls = "") => `<svg class="mark ${cls}" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
 <defs><linearGradient id="mk${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C99DFC"/><stop offset=".55" stop-color="#5E78F3"/><stop offset="1" stop-color="#FF9670"/></linearGradient></defs>
 <path d="M28.6 6.6A18 18 0 1 1 19.4 6.6" fill="none" stroke="url(#mk${size})" stroke-width="2.2" stroke-linecap="round"/>
 <circle cx="24" cy="5.8" r="2.4" fill="#fff"/></svg>`;

// Evolving day symbol: a point of light that gathers rings as days add up.
export function daySymbol(days) {
  const rings = days >= 90 ? 4 : days >= 30 ? 3 : days >= 7 ? 2 : days >= 1 ? 1 : 0;
  let s = `<svg class="daysym" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="2.6" fill="#FFD9A8"/>`;
  for (let i = 0; i < rings; i++) s += `<circle cx="11" cy="11" r="${5 + i * 2}" fill="none" stroke="${["#FF9670", "#C99DFC", "#5E78F3", "#F3C77A"][i]}" stroke-width=".9" opacity="${.9 - i * .15}"/>`;
  return s + `</svg>`;
}
