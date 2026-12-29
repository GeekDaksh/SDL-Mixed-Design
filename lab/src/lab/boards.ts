import * as THREE from 'three';

// Each station has a mobile whiteboard standing on the floor beside it, like the ones in a real lab.
// The notes are written on it; the board stands in the left part of the camera's view at that station.
export type BoardText = { kicker?: string; title: string; lines: string[]; facts?: [string, string][]; verdict?: { text: string; good: boolean } };

const W = 1400, H = 1000;
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
export function drawBoard(b: BoardText, cv = document.createElement('canvas')) {
  cv.width = W; cv.height = H; const c = cv.getContext('2d')!;
  c.fillStyle = '#FBF8F1'; c.fillRect(0, 0, W, H);
  // faint ghosting of old marker, as on any used whiteboard
  c.globalAlpha = 0.05; c.fillStyle = '#3b3328';
  for (let i = 0; i < 14; i++) c.fillRect(80 + ((i * 397) % 1100), 120 + ((i * 251) % 720), 120 + ((i * 53) % 220), 6);
  c.globalAlpha = 1;
  let y = 96; const x = 84, maxW = W - 168;
  if (b.kicker) { c.fillStyle = '#6b5a42'; c.font = '700 40px "Open Sans Variable", "Open Sans", sans-serif'; c.fillText(b.kicker, x, y); y += 30; }
  c.fillStyle = '#1F1B16'; c.font = '800 118px "Big Shoulders Display", sans-serif';
  for (const l of wrap(c, b.title, maxW)) { y += 112; c.fillText(l, x, y); }
  y += 28; c.fillStyle = '#F2C12E'; c.fillRect(x, y, 180, 14); y += 34;
  c.font = '500 46px "Open Sans Variable", "Open Sans", sans-serif'; c.fillStyle = '#2A241C';
  for (const p of b.lines) { for (const l of wrap(c, p, maxW)) { y += 60; c.fillText(l, x, y); } y += 16; }
  if (b.facts) {
    y += 20; const cw = (maxW - 2 * 24) / b.facts.length;
    b.facts.forEach(([k, v], i) => {
      const fx = x + i * (cw + 24); c.fillStyle = '#F3E9D3'; c.fillRect(fx, y, cw, 150);
      c.fillStyle = '#6b5a42'; c.font = '600 34px "Open Sans Variable", "Open Sans", sans-serif'; c.fillText(k, fx + 22, y + 50);
      c.fillStyle = '#1F1B16'; c.font = '800 64px "Big Shoulders Display", sans-serif'; c.fillText(v, fx + 22, y + 122);
    });
    y += 150;
  }
  if (b.verdict) { y += 96; c.fillStyle = b.verdict.good ? '#1F7A3A' : '#B3261E'; c.font = '800 92px "Big Shoulders Display", sans-serif'; c.fillText((b.verdict.good ? '✓ ' : '✕ ') + b.verdict.text, x, y); }
  return cv;
}

/** The same notes for an upright phone: a wide, short board with bigger writing, only as tall as the notes need. */
export function drawPhoneBoard(b: BoardText, cv = document.createElement('canvas'), keep = false) {
  const PW = 1100, x = 44, maxW = PW - 2 * x, body = '500 43px "Open Sans Variable", "Open Sans", sans-serif', small = '700 33px "Open Sans Variable", "Open Sans", sans-serif';
  const c = cv.getContext('2d')!;
  const run = (paint: boolean) => {
    let y = 26; const say = (t: string, col: string, font: string, lh: number) => { c.font = font; c.fillStyle = col; for (const l of wrap(c, t, maxW)) { y += lh; if (paint) c.fillText(l, x, y); } };
    if (b.kicker) { say(b.kicker, '#6b5a42', small, 34); y += 2; }
    say(b.title, '#1F1B16', '800 86px "Big Shoulders Display", sans-serif', 82);
    y += 20; if (paint) { c.fillStyle = '#F2C12E'; c.fillRect(x, y, 130, 10); } y += 14;
    for (const l of b.lines) { say(l, '#2A241C', body, 54); y += 8; }
    if (b.facts) {
      y += 16; const cw = (maxW - (b.facts.length - 1) * 18) / b.facts.length;
      if (paint) b.facts.forEach(([k, v], i) => { const fx = x + i * (cw + 18); c.fillStyle = '#F3E9D3'; c.fillRect(fx, y, cw, 118);
        c.fillStyle = '#6b5a42'; c.font = small; c.fillText(k, fx + 18, y + 42); c.fillStyle = '#1F1B16'; c.font = '800 56px "Big Shoulders Display", sans-serif'; c.fillText(v, fx + 18, y + 98); });
      y += 118;
    }
    if (b.verdict) { y += 4; say((b.verdict.good ? '✓ ' : '✕ ') + b.verdict.text, b.verdict.good ? '#1F7A3A' : '#B3261E', '800 66px "Big Shoulders Display", sans-serif', 68); }
    return y + 34;
  };
  const h = run(false); if (!keep) { cv.width = PW; cv.height = Math.ceil(h); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#FBF8F1'; c.fillRect(0, 0, cv.width, cv.height);
  if (h > cv.height) c.scale(1, cv.height / h);
  run(true); return cv;
}

/** A board hung from the ceiling on two rods, for upright phones. `rod` is how far up the rods go. */
export function makeHungBoard(cv: HTMLCanvasElement, w: number) {
  const g = new THREE.Group(), h = w * cv.height / cv.width, e = w * 0.012;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })));
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bcbf', roughness: 0.35, metalness: 0.9 });
  for (const [bw, bh, x, y] of [[w + 2 * e, e, 0, h / 2 + e / 2], [w + 2 * e, e, 0, -h / 2 - e / 2], [e, h, -w / 2 - e / 2, 0], [e, h, w / 2 + e / 2, 0]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, e * 1.4), steel); m.position.set(x, y, 0); g.add(m);
  }
  for (const x of [-w * 0.36, w * 0.36]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(e * 0.4, e * 0.4, 4, 8), steel); r.name = 'rod'; r.position.set(x, h / 2 + 2, 0); g.add(r); }
  return { group: g, texture: t, h };
}

export function makeBoard(cv: HTMLCanvasElement, wall = false, w = 1.26, faceY = 1.38) {
  const g = new THREE.Group(); const h = w * 0.714, Y = wall ? 0 : faceY;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0, envMapIntensity: 0.4 }));
  face.position.set(0, Y, wall ? 0.022 : 0); g.add(face);
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bcbf', roughness: 0.35, metalness: 0.9 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.02), new THREE.MeshStandardMaterial({ color: '#d8d6d0', roughness: 0.6 }));
  back.position.set(0, Y, wall ? 0.008 : -0.012); g.add(back);
  for (const [bw, bh, x, y] of [[w + 0.06, 0.025, 0, Y + h / 2 + 0.015], [w + 0.06, 0.025, 0, Y - h / 2 - 0.015], [0.025, h + 0.06, -w / 2 - 0.015, Y], [0.025, h + 0.06, w / 2 + 0.015, Y]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.03), steel); m.position.set(x, y, wall ? 0.02 : 0); g.add(m);
  }
  const tray = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.02, 0.07), steel); tray.position.set(0, Y - h / 2 - 0.03, 0.035); g.add(tray);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.13, 10), new THREE.MeshStandardMaterial({ color: '#1d4fb8', roughness: 0.5 }));
  pen.rotation.z = Math.PI / 2; pen.position.set(w * 0.22, Y - h / 2 - 0.012, 0.04); g.add(pen);
  if (!wall) {   // a mobile stand: two posts to the floor, splayed feet, castors
    const top = Y + h / 2 + 0.06;
    for (const sx of [-w / 2 - 0.05, w / 2 + 0.05]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, top - 0.06, 12), steel); leg.position.set(sx, (top + 0.06) / 2, 0); g.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.56), steel); foot.position.set(sx, 0.08, 0); g.add(foot);
      for (const sz of [-0.25, 0.25]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16), new THREE.MeshStandardMaterial({ color: '#2a2724', roughness: 0.7 }));
        wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.04, sz); g.add(wh);
      }
    }
  }
  g.traverse(o => { (o as THREE.Mesh).castShadow = !wall; (o as THREE.Mesh).receiveShadow = true; });
  return { group: g, texture: t };
}
