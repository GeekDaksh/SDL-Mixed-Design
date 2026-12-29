// The loading film: a wheelbarrow rolls in, tips, and casts PRAMĀṆA in a yellow formwork panel as the lab loads.
// Then the formwork opens on the lab and the cast letters become the logo.
// Units: the height of a capital letter is 1; y points up from the baseline. Pure 2D canvas, so it can run in a worker.
export type Art = Record<'body' | 'load' | 'wheel' | 'loose' | 'plank' | 'concrete', ImageBitmap>;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Cv = HTMLCanvasElement | OffscreenCanvas;
export type Box = { x: number; y: number; w: number; h: number };
export const ART = ['body', 'load', 'wheel', 'loose', 'plank', 'concrete'] as const;

const INK = '#1F1B16', YELLOW = '#F2C12E', WORD = [...'PRAMĀṆA'];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const inOut = (k: number) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const out = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
// the barrow picture: 2.1 m wide, 0.95 m high, axle at (0, 0.2) m; its left edge is at -1.75 m, its top at 0.925 m
const M = 0.62, AX = 0.2, TIP = 0.70, NOSE: [number, number] = [0.2, 0.5], DECK = 1.34, FONT = (px: number) => `800 ${px}px "Big Shoulders Display"`;
const HOLD = 1.0, OPEN = 1.1, FLY = 1.45, END = 2.25;   // seconds after the last letter is full

type Letter = { x: number; w: number; empty: Cv; wet: Cv; dry: Cv; lo: number; hi: number; open: [number, number][][]; doneAt: number };

export class Pour {
  W = 1; H = 1; dpr = 1; goal = 0; v = 0; t = 0; still = false; logo: Box | null = null;
  onOpen?: () => void; onDone?: () => void;
  private letters: Letter[] = []; private wordW = 4; private pad = 0.12;
  private bx = -2.6; private vx = 0; private rate = 0; private vl = 0; private dt = 1 / 60; private ground: Cv | null = null; private land = 0; private tilt = 0; private endAt = -1; private opened = false; private done = false; private started = false;
  private c: Ctx; private art: Art; private make: (w: number, h: number) => Cv;
  constructor(c: Ctx, art: Art, make: (w: number, h: number) => Cv) { this.c = c; this.art = art; this.make = make; }

  size(W: number, H: number, dpr: number) { const same = W === this.W && H === this.H && dpr === this.dpr; this.W = W; this.H = H; this.dpr = dpr; if (!same || !this.letters.length) this.build(); }
  private get near() { return Math.min(this.H * 0.34, this.W * 0.64); }
  private get far() { return Math.min(this.W * 0.84 / this.wordW, this.H * 0.34); }

  /** Every letter three ways (empty mould, wet, dry), plus where concrete can land in it at each height. */
  private build() {
    const probe = this.make(8, 8).getContext('2d') as Ctx; probe.font = FONT(200); const cap = probe.measureText('H').actualBoundingBoxAscent / 200;
    const px = Math.max(24, Math.min(620, Math.max(this.near, this.far) * this.dpr)), fs = px / cap, pad = this.pad;
    const old = this.letters; let x = 0; this.letters = WORD.map((ch, i) => {
      probe.font = FONT(fs); const adv = probe.measureText(ch).width / px, w = Math.ceil((adv + 2 * pad) * px), up = 1.36, dn = 0.36, h = Math.ceil((up + dn) * px), bx = pad * px, by = up * px;
      const cut = (paint: (g: Ctx) => void) => { const cv = this.make(w, h), g = cv.getContext('2d') as Ctx; g.font = FONT(fs); g.fillStyle = '#000'; g.fillText(ch, bx, by); g.globalCompositeOperation = 'source-atop'; paint(g); return cv; };
      const inv = this.make(w, h), ig = inv.getContext('2d') as Ctx; ig.fillStyle = '#3a2500'; ig.fillRect(0, 0, w, h); ig.globalCompositeOperation = 'destination-out'; ig.font = FONT(fs); ig.fillText(ch, bx, by);
      const inner = (g: Ctx, col: string, blur: number, dx: number, dy: number) => { g.save(); g.shadowColor = col; g.shadowBlur = blur * px; g.shadowOffsetX = dx * px; g.shadowOffsetY = dy * px; g.drawImage(inv as CanvasImageSource, 0, 0); g.restore(); };
      const stone = (g: Ctx, tint: string) => { const p = g.createPattern(this.art.concrete, 'repeat')!, k = Math.max(0.35, px / 420); p.setTransform?.(new DOMMatrix([k, 0, 0, k, -x * px, 0])); g.fillStyle = p; g.fillRect(0, 0, w, h); if (tint) { g.fillStyle = tint; g.fillRect(0, 0, w, h); } };
      const empty = cut(g => { g.fillStyle = '#C08E16'; g.fillRect(0, 0, w, h); inner(g, 'rgba(60,34,0,.75)', 0.07, 0.022, 0.034); inner(g, 'rgba(60,34,0,.55)', 0.015, 0.006, 0.01); });
      const wet = cut(g => { stone(g, 'rgba(58,50,40,.42)'); inner(g, 'rgba(30,20,8,.6)', 0.035, 0.01, 0.018); });
      const dry = cut(g => { stone(g, ''); inner(g, 'rgba(40,28,12,.5)', 0.022, -0.008, -0.012); inner(g, 'rgba(255,252,240,.85)', 0.012, 0.006, 0.009); });
      // landing spots: the middle of the widest opening on each row
      const n = 96, s = this.make(Math.ceil(w * n / h), n), sg = s.getContext('2d', { willReadFrequently: true }) as Ctx; sg.drawImage(wet as CanvasImageSource, 0, 0, s.width, n); const d = sg.getImageData(0, 0, s.width, n).data;
      const open: [number, number][][] = []; let lo = 9, hi = -9; const X = (q: number) => x - pad + q / s.width * (w / px);
      for (let r = 0; r < n; r++) { const row: [number, number][] = []; let from = -1; for (let q = 0; q <= s.width; q++) { const on = q < s.width && d[(r * s.width + q) * 4 + 3] > 128; if (on && from < 0) from = q; if (!on && from >= 0) { row.push([X(from), X(q)]); from = -1; } } open.push(row); if (row.length) { const y = up - (r + 0.5) / n * (up + dn); lo = Math.min(lo, y - 0.01); hi = Math.max(hi, y + 0.01); } }
      for (let r = n - 2; r >= 0; r--) if (!open[r].length) open[r] = open[r + 1]; for (let r = 1; r < n; r++) if (!open[r].length) open[r] = open[r - 1];
      const L: Letter = { x, w: w / px, empty, wet, dry, lo, hi, open, doneAt: old[i]?.doneAt ?? -1 }; x += adv + 0.012; return L;
    });
    this.wordW = x; this.ground = null; if (this.v === 0) this.land = this.landing(0, 0, this.sweep(0));
  }
  /** Which letter is being filled, and how far (2.4 = the third letter, 40% full). Wide letters take longer, so the pour keeps step with the barrow. */
  private pos(v: number) {
    const n = WORD.length, X = v * this.wordW; if (v >= 1 || !this.letters.length) return v >= 1 ? n : 0;
    let k = 0; while (k < n - 1 && X >= this.letters[k + 1].x) k++; const a = this.letters[k].x, b = k < n - 1 ? this.letters[k + 1].x : this.wordW; return k + (X - a) / (b - a);
  }
  /** The barrow's own path: one steady sweep along the word, depending only on how much has been poured. */
  private sweep(v: number) { return mix(0.10, this.wordW - 0.10, v); }
  /** Where the concrete lands: the point inside the mould, at this height, that is nearest to the sweep. */
  private landing(i: number, y: number, x: number) {
    const r = clamp(Math.round((1.36 - y) / 1.72 * 96 - 0.5), 0, 95); let best = x, far = 9;
    for (const [a, b] of this.letters[i].open[r]) { const m = Math.min(0.055, (b - a) / 2), t = clamp(x, a + m, b - m), d = Math.abs(t - x); if (d < far) { far = d; best = t; } } return best;
  }

  step(dt: number) {
    dt = this.dt += (Math.min(dt, 0.1) - this.dt) * 0.25; this.t += dt;   // evened out, so one late frame doesn't show as a jolt
    const n = WORD.length;
    if (this.still) { this.v = Math.min(this.goal, this.v + dt * 1.5); }
    else if (this.t > 1.15) { this.started = true; const want = this.goal >= 1 ? 0.34 : clamp((this.goal - this.v) * 2.5, 0, 0.34); this.rate += (want - this.rate) * (1 - Math.exp(-dt * 5)); this.v = Math.min(1, this.v + this.rate * dt); }
    const p = this.pos(this.v), k = Math.min(n - 1, Math.floor(p)), L = this.letters[k], q = Math.min(1, p - k), y = mix(L.lo, L.hi, q);
    for (let i = 0; i < n; i++) if (p >= i + 1 - 1e-6 && this.letters[i].doneAt < 0) this.letters[i].doneAt = this.t;
    if (this.v >= 0.9999 && this.endAt < 0) { this.v = 1; this.endAt = this.t; }
    const at = this.sweep(this.v); { const a = (this.landing(k, y, at + 0.05) - this.land) * 240 - this.vl * 31; this.vl += a * dt; this.land += this.vl * dt; }   // follows softly, no snapping
    const e = this.endAt < 0 ? -1 : this.t - this.endAt, tip = this.t > 0.75 && e < 0 ? 1 : 0; this.tilt += (tip - this.tilt) * (1 - Math.exp(-dt * (tip ? 8 : 10)));
    const nose = (NOSE[0] * Math.cos(TIP) + NOSE[1] * Math.sin(TIP)) * M, spot = at - nose - 0.24;
    if (e > 0.12) { this.vx -= dt * 14; this.bx += this.vx * dt; }
    else this.bx = spot - 2.3 * Math.pow(1 - clamp(this.t / 1.05), 3);   // rolls in and eases to a stop, then keeps pace with the pour
    if (e >= OPEN && !this.opened) { this.opened = true; this.onOpen?.(); }
    if (e >= END && !this.done) { this.done = true; this.onDone?.(); }
  }

  draw() {
    const { c, W, H } = this, e = this.endAt < 0 ? -1 : this.t - this.endAt, still = this.still;
    // camera: close behind the barrow while pouring, then back to the whole word, then the word flies to the logo
    const z = still ? 1 : inOut((e - 0.1) / (HOLD - 0.1)), s = mix(this.near, this.far, z);
    const fx = mix(this.sweep(this.v) - (W < H ? 0.20 : 0.13) * W / this.near, this.wordW / 2, z), ox = W / 2 - fx * s, oy = mix(H * 0.845, H * 0.5 + s * 0.5, z);
    const g = e < 0 ? 0 : inOut((e - OPEN) / 0.95), fly = e < 0 ? 0 : inOut((e - FLY) / (END - FLY - 0.08));
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, W, H); if (this.done) return;
    if (still) c.globalAlpha = 1 - clamp((e - 0.3) / 0.6);
    // the formwork: two yellow panels that part in the middle
    for (const side of g > 0 && !still ? [-1, 1] : [0]) {
      c.save(); if (side) { c.translate(side * g * (W / 2 + 40), 0); c.beginPath(); c.rect(side < 0 ? -9 : W / 2, 0, W / 2 + 9, H); c.shadowColor = 'rgba(30,18,0,.5)'; c.shadowBlur = 40; c.fillStyle = YELLOW; c.fill(); c.shadowColor = 'transparent'; c.clip(); }
      this.panel(ox, oy, s); c.globalAlpha *= 1 - clamp(g / 0.22); this.letters.forEach(l => c.drawImage(l.empty as CanvasImageSource, ox + (l.x - this.pad) * s, oy - 1.36 * s, l.w * s, 1.72 * s)); c.globalAlpha = still ? 1 - clamp((e - 0.3) / 0.6) : 1; this.count(e);
      if (side) { c.fillStyle = '#8A6510'; c.fillRect(side < 0 ? W / 2 - 7 : W / 2, 0, 7, H); }
      c.restore();
    }
    // the cast letters
    c.save(); let a = 1;
    if (fly > 0 && !still) { const b = this.logo ?? { x: 24, y: 18, w: 110, h: 34 }, k = mix(s, b.w / this.wordW, fly), x = mix(ox, b.x, fly), y = mix(oy, b.y + b.h * 0.5 + b.w / this.wordW * 0.5, fly); a = 1 - clamp((fly - 0.06) / 0.34); this.word(x, y, k, a); }
    else this.word(ox, oy, s, 1);
    c.restore();
    if (!still && g < 0.02) this.barrow(ox, oy, s, e);
    c.globalAlpha = 1;
  }

  private panel(ox: number, oy: number, s: number) {
    const { c, W, H } = this; c.fillStyle = YELLOW; c.fillRect(-9, 0, W + 18, H);
    if (!this.ground) { this.ground = this.make(Math.ceil(W / 2), Math.ceil(H / 2)); const q = this.ground.getContext('2d') as Ctx; q.scale(0.5, 0.5); const g = q.createRadialGradient(W * 0.32, H * 0.1, 0, W * 0.32, H * 0.1, Math.hypot(W, H) * 0.9); g.addColorStop(0, 'rgba(255,240,180,.55)'); g.addColorStop(0.5, 'rgba(255,225,130,0)'); g.addColorStop(1, 'rgba(150,95,0,.20)'); q.fillStyle = g; q.fillRect(0, 0, W, H); }
    c.drawImage(this.ground as CanvasImageSource, 0, 0, W, H);
    // panel joints and tie-bolt holes, as on real formwork; they move with the camera
    const pw = 2.3, x0 = Math.floor((-ox / s) / pw) * pw - 0.28;
    for (let x = x0; ox + x * s < W + s; x += pw) {
      const X = ox + x * s; c.fillStyle = 'rgba(110,70,0,.38)'; c.fillRect(X, 0, 1.5, H); c.fillStyle = 'rgba(255,245,200,.6)'; c.fillRect(X + 1.5, 0, 1.2, H);
      for (const y of [1.72]) for (const d of [0.16, pw - 0.16]) { const r = 0.026 * s, cx = X + d * s, cy = oy - y * s; c.beginPath(); c.arc(cx, cy + r * 0.12, r, 0, 7); c.fillStyle = 'rgba(255,245,200,.8)'; c.fill(); c.beginPath(); c.arc(cx, cy, r * 0.94, 0, 7); c.fillStyle = '#7A5508'; c.fill(); }
    }
  }
  private count(e: number) {
    const { c, W, H } = this, m = Math.max(18, W * 0.035), f = clamp(Math.min(W * 0.13, H * 0.105), 44, 110), y = H - Math.max(16, H * 0.028); c.fillStyle = INK; c.textBaseline = 'alphabetic';
    c.font = FONT(f); const t = `${Math.round(this.v * 100)}`; c.fillText(t, m, y); const w = c.measureText('100').width;
    c.font = `600 ${clamp(W * 0.013, 15, 19)}px "Open Sans Variable", "Open Sans", system-ui, sans-serif`; c.fillText(e < 0 ? (this.started ? 'Pouring the lab' : 'Bringing in the concrete') : 'Set. Opening the mould', m + w + 14, y - 2);
  }

  private word(ox: number, oy: number, s: number, a: number) {
    const { c } = this, p = this.pos(this.v);
    this.letters.forEach((l, i) => {
      if (p <= i) return; const x = ox + (l.x - this.pad) * s, y = oy - 1.36 * s, w = l.w * s, h = 1.72 * s, q = p - i;
      if (q < 1) {
        const lv = oy - mix(l.lo, l.hi, q) * s, lx = ox + this.land * s, N = 22; c.save(); c.beginPath(); c.moveTo(x, y + h);
        const top = (X: number) => lv - 0.05 * s * Math.exp(-(((X - lx) / (0.13 * s)) ** 2)) * (this.started ? 1 : 0) + Math.sin(X / s * 17 + this.t * 1.6) * 0.005 * s + Math.sin(X / s * 9 - this.t * 1.1) * 0.005 * s;
        for (let k = 0; k <= N; k++) { const X = x + w * k / N; c.lineTo(X, top(X)); } c.lineTo(x + w, y + h); c.closePath(); c.clip(); c.globalAlpha = a; c.drawImage(l.wet as CanvasImageSource, x, y, w, h); c.restore();
      } else {
        const d = this.still ? 1 : clamp((this.t - l.doneAt) / 1.6, 0, 1); c.globalAlpha = a; if (d < 1) c.drawImage(l.wet as CanvasImageSource, x, y, w, h); if (d > 0) { c.globalAlpha = a * d; c.drawImage(l.dry as CanvasImageSource, x, y, w, h); }
      }
    });
  }

  private barrow(ox: number, oy: number, s: number, e: number) {
    const { c, art } = this, m = M * s, gx = ox + this.bx * s, deck = oy - DECK * s, ay = deck - AX * m;
    // scaffold board pushed along under the wheel
    const pe = gx + 0.16 * m, th = 0.05 * s, pl = Math.max(th * art.plank.width / art.plank.height, 1); c.save(); c.shadowColor = 'rgba(70,40,0,.45)'; c.shadowBlur = 0.05 * s; c.shadowOffsetY = 0.045 * s * this.dpr; c.shadowOffsetX = 0.02 * s * this.dpr;
    for (let x = pe; x > -pl; x -= pl) c.drawImage(art.plank, x - pl, deck, pl + 0.5, th); c.restore();
    const tilt = this.tilt * TIP, ca = Math.cos(tilt), sa = Math.sin(tilt), nx = gx + (NOSE[0] * ca + NOSE[1] * sa) * m, ny = ay - (-NOSE[0] * sa + NOSE[1] * ca) * m;
    const pouring = this.started && this.tilt > 0.8 && e < 0.25;
    if (pouring) this.stream(nx, ny, Math.max(nx + 0.03 * s, ox + this.land * s), oy - (this.level() + 0.03) * s, s, e);
    c.save(); c.translate(gx, ay); c.shadowColor = 'rgba(70,40,0,.30)'; c.shadowBlur = 0.09 * s; c.shadowOffsetX = 0.05 * s * this.dpr; c.shadowOffsetY = 0.05 * s * this.dpr;
    c.save(); c.rotate(this.bx / (AX * M)); const d = 0.42 * m; c.drawImage(art.wheel, -d / 2, -d / 2, d, d); c.restore();
    c.rotate(tilt); const w = 2.1 * m, h = w * art.body.height / art.body.width, L = -1.75 * m, T = -(0.925 - AX) * m, left = 1 - 0.86 * this.v, rim = (0.925 - 0.695) / 0.95;
    c.save(); c.shadowColor = 'transparent'; c.drawImage(art.load, 0, 0, art.load.width, art.load.height * rim, L, T + h * rim * (1 - left), w, h * rim * left); c.restore();
    c.drawImage(art.body, L, T, w, h); c.restore();
  }
  private level() { const p = this.pos(this.v), k = Math.min(WORD.length - 1, Math.floor(p)), l = this.letters[k]; return mix(l.lo, l.hi, Math.min(1, p - k)); }

  /** Concrete sliding off the nose: a thick wet ribbon that breaks up as it falls, with stones in it. */
  private stream(x0: number, y0: number, x1: number, y1: number, s: number, e: number) {
    const { c, art, t } = this, H = Math.max(4, y1 - y0), N = 26, cut = e < 0 ? 0 : clamp(e / 0.25), at = (u: number): [number, number] => [mix(x0 - 0.05 * s, x1, 1 - Math.pow(1 - u, 2.1)), y0 - 0.02 * s + H * u * u];
    // the edge pattern slides down with the concrete instead of shaking in place
    const wob = (u: number, k: number) => (Math.sin(u * 8 - t * 8 + k) * 0.8 + Math.sin(u * 17 - t * 15 + k * 2.3) * 0.45) * 0.009 * s * (0.25 + u);
    const path = () => { c.beginPath(); for (let i = 0; i <= N; i++) { const u = cut + (1 - cut) * i / N, [x, y] = at(u), w = mix(0.085, 0.052, out(u * 1.6)) * s; if (i) c.lineTo(x - w + wob(u, 0), y); else c.moveTo(x - w, y); } for (let i = N; i >= 0; i--) { const u = cut + (1 - cut) * i / N, [x, y] = at(u), w = mix(0.05, 0.052, u) * s; c.lineTo(x + w + wob(u, 5), y); } c.closePath(); };
    c.save(); path(); c.shadowColor = 'rgba(70,40,0,.4)'; c.shadowBlur = 0.05 * s; c.shadowOffsetX = 0.045 * s * this.dpr; c.shadowOffsetY = 0.02 * s * this.dpr; const pt = c.createPattern(art.concrete, 'repeat')!, k = Math.max(0.25, s / 900); pt.setTransform?.(new DOMMatrix([k, 0, 0, k * 1.7, x0, (t * 2.6 * s) % (512 * k * 1.7)])); c.fillStyle = pt; c.fill(); c.shadowColor = 'transparent';
    path(); c.clip(); const xs = (x0 + x1) / 2, gr = c.createLinearGradient(xs - 0.12 * s, 0, xs + 0.13 * s, 0); gr.addColorStop(0, 'rgba(255,250,235,.30)'); gr.addColorStop(0.45, 'rgba(60,50,38,.22)'); gr.addColorStop(1, 'rgba(35,26,16,.50)'); c.fillStyle = gr; c.fillRect(x0 - s, y0 - s, 3 * s, H + 2 * s); c.restore();
    const cell = art.loose.width / 6, rnd = (i: number) => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 9; i++) {   // stones riding in the ribbon
      const u = (t * (1.7 + rnd(i) * 0.4) + rnd(i + 50)) % 1; if (u < cut) continue; const [x, y] = at(u), r = (0.03 + rnd(i + 9) * 0.045) * s;
      c.save(); c.translate(x + (rnd(i + 3) - 0.5) * 0.13 * s * (0.5 + u), y); c.rotate(rnd(i) * 6 + t * (rnd(i + 7) - 0.5) * 5); c.drawImage(art.loose, (i % 6) * cell, 0, cell, art.loose.height, -r / 2, -r / 2, r, r); c.restore();
    }
    if (e < 0) for (let i = 0; i < 12; i++) {   // splashes where it lands
      const u = (t * 2.4 + rnd(i + 20)) % 1, dx = (rnd(i + 31) - 0.5) * 0.34 * u, dy = (0.10 + rnd(i + 41) * 0.12) * 4 * u * (1 - u); c.globalAlpha = 1 - u; c.fillStyle = i % 2 ? '#8d867a' : '#6f685d'; c.beginPath(); c.arc(x1 + dx * s, y1 - dy * s, (0.006 + rnd(i) * 0.009) * s, 0, 7); c.fill(); c.globalAlpha = 1;
    }
  }
}
