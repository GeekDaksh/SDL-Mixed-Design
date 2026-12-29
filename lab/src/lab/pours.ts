import * as THREE from 'three';

// Material falling from a pail or a scoop, worked out from the frame number alone, so scrolling back un-pours it.
// sand: grains · cement: a grey powder column that puffs where it lands · stone: tumbling chunks ·
// water: a glassy rope breaking into drops · admixture: a thin white trickle · concrete: wet lumps.
export type Pour = { src: string; kind: 'cement' | 'sand' | 'stone' | 'water' | 'admix' | 'concrete'; from: number; to: number; into: string };

const FPS = 24, G = 9.81;
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

function soft() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}

type Kind = { n: number; mesh: THREE.InstancedMesh | THREE.Points; speed: number; spread: number; rate: number };

export class Pours {
  group = new THREE.Group(); private k: Record<string, Kind> = {};
  private core: THREE.Mesh; private churn: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private tmp = new THREE.Vector3();

  private pours: Pour[]; private nodes: Map<string, THREE.Object3D>;
  constructor(pours: Pour[], nodes: Map<string, THREE.Object3D>) {
    this.pours = pours; this.nodes = nodes;
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; this.group.add(m); return m; };
    const pts = (n: number, color: string, size: number, opacity: number) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: soft(), transparent: true, opacity, depthWrite: false, sizeAttenuation: true }));
      p.frustumCulled = false; this.group.add(p); return p;
    };
    this.k.sand = { n: 900, speed: 0.32, spread: 0.05, rate: 1, mesh: inst(new THREE.IcosahedronGeometry(0.008, 0), new THREE.MeshStandardMaterial({ color: '#b39468', roughness: 0.95 }), 900) };
    this.k.stone = { n: 220, speed: 0.28, spread: 0.07, rate: 1, mesh: inst(new THREE.IcosahedronGeometry(0.02, 0), new THREE.MeshStandardMaterial({ color: '#8b8580', roughness: 0.8 }), 220) };
    this.k.cement = { n: 1400, speed: 0.22, spread: 0.035, rate: 1, mesh: pts(1400, '#8c8780', 0.095, 0.8) };
    this.k.water = { n: 500, speed: 0.36, spread: 0.02, rate: 1, mesh: inst(new THREE.CapsuleGeometry(0.007, 0.04, 3, 6), new THREE.MeshStandardMaterial({ color: '#cfe6ee', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.75 }), 500) };
    this.k.admix = { n: 120, speed: 0.3, spread: 0.012, rate: 1, mesh: inst(new THREE.CapsuleGeometry(0.003, 0.02, 3, 6), new THREE.MeshStandardMaterial({ color: '#f1eee4', roughness: 0.2, transparent: true, opacity: 0.85 }), 120) };
    this.k.concrete = { n: 420, speed: 0.16, spread: 0.05, rate: 1, mesh: inst(new THREE.IcosahedronGeometry(0.017, 1), new THREE.MeshStandardMaterial({ color: '#6b665f', roughness: 0.55 }), 420) };
    // a continuous glassy core for the water pour, a dust puff for the cement
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1, 16, 6, true), new THREE.MeshStandardMaterial({ color: '#d3e9f0', roughness: 0.02, transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
    this.core.visible = false; this.group.add(this.core);
    this.k.puff = { n: 260, speed: 0, spread: 0, rate: 1, mesh: pts(260, '#b9b4aa', 0.09, 0.28) };
    // lumps riding round the pan while it turns: you can see the mix being made
    this.churn = inst(new THREE.IcosahedronGeometry(0.03, 1), new THREE.MeshStandardMaterial({ color: '#a8a092', roughness: 0.7 }), 240);
  }

  private spout(src: string) {
    const o = this.nodes.get(src); if (!o) return null;
    o.updateWorldMatrix(true, false); const M = o.matrixWorld; let best: THREE.Vector3 | null = null;
    if (src.startsWith('p_')) {   // the lowest point of the pail's rim
      const h = src === 'p_water' ? 0.25 : src === 'p_adm' ? 0.2 : 0.27, r = src === 'p_adm' ? 0.03 : src === 'p_water' ? 0.125 : 0.145;
      for (let a = 0; a < 16; a++) { const p = new THREE.Vector3(r * Math.cos(a / 16 * Math.PI * 2), h, r * Math.sin(a / 16 * Math.PI * 2)).applyMatrix4(M); if (!best || p.y < best.y) best = p; }
    } else {                      // the open end of the scoop
      best = new THREE.Vector3(0.195, -0.052, 0).applyMatrix4(M);
    }
    return best;
  }
  // Where each pour leaves its pail or scoop, frame by frame, measured once with the lab posed at that frame.
  // Every grain keeps the spout it left from, so nothing falls from a pail that has already been set upright.
  private at = new Map<Pour, { sp: THREE.Vector3; floor: number; dir: THREE.Vector3 }[]>();
  measure(pose: (f: number) => void) {
    for (const P of this.pours) {
      const row: { sp: THREE.Vector3; floor: number; dir: THREE.Vector3 }[] = [];
      for (let f = Math.floor(P.from); f <= Math.ceil(P.to); f++) {
        pose(f); const sp = this.spout(P.src); if (!sp) break;
        const tgt = this.target(P.into), o = this.nodes.get(P.src)!;
        const dir = tgt ? new THREE.Vector3(tgt.x - sp.x, 0, tgt.z - sp.z) : new THREE.Vector3(1, 0, 0).transformDirection(o.matrixWorld).setY(0);
        if (dir.length() > 0.01) dir.normalize(); else dir.set(1, 0, 0);
        if (!P.src.startsWith('p_')) dir.multiplyScalar(0.25);   // a scoop is held right over the opening
        row.push({ sp, floor: this.surface(P.into, sp), dir });
      }
      this.at.set(P, row);
    }
  }
  private surface(into: string, at: THREE.Vector3) {
    const o = this.nodes.get(into);
    if (into === 'mx_load_dry' && o) { o.getWorldPosition(this.tmp); return this.tmp.y + 0.03; }
    if (into === 'sl_conc' && o) { o.getWorldPosition(this.tmp); return this.tmp.y + 0.3 * Math.max(0.05, o.scale.y); }
    if (into === 'p_cem') return 0.42;
    return at.y - 0.25;   // the moulds: a short drop
  }
  private target(into: string) {
    if (into === 'mx_load_dry') return new THREE.Vector3(6.4, 0, -7.9);
    if (into === 'sl_conc') return new THREE.Vector3(8.0, 0, -5.6);
    return null;
  }

  update(f: number) {
    for (const K of Object.values(this.k)) { if ((K.mesh as THREE.InstancedMesh).isInstancedMesh) (K.mesh as THREE.InstancedMesh).count = 0; else K.mesh.geometry.setDrawRange(0, 0); }
    this.core.visible = false; const used: Record<string, number> = {};
    for (const P of this.pours) {
      if (f < P.from || f > P.to + 14) continue;
      const row = this.at.get(P); if (!row?.length) continue;
      const now = row[Math.min(row.length - 1, Math.max(0, Math.floor(f - P.from)))];
      const K = this.k[P.kind];
      const dur = P.to - P.from, perFrame = K.n / Math.max(1, dur + 6);
      let c = used[P.kind] ?? 0;
      if (P.kind === 'water' && f <= P.to) {   // the rope: from spout to where it lands
        const { sp, dir: horiz, floor: floorY } = now;
        const fall = Math.max(0.05, sp.y - floorY); const t = Math.sqrt(2 * fall / G);
        const end = sp.clone().addScaledVector(horiz, K.speed * t); end.y = floorY;
        const mid = sp.clone().add(end).multiplyScalar(0.5);
        this.core.position.copy(mid); this.core.scale.set(1, sp.distanceTo(end), 1);
        this.core.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sp.clone().sub(end).normalize()); this.core.visible = true;
      }
      for (let i = 0; i < K.n && c < K.n; i++) {
        const birth = P.from + i / perFrame; if (birth > Math.min(f, P.to)) break;
        const t = (f - birth) / FPS; if (t < 0) continue;
        const { sp, dir: horiz, floor: floorY } = row[Math.min(row.length - 1, Math.max(0, Math.floor(birth - P.from)))];
        const sp0 = K.spread * (rnd(i, 1) - 0.5), sp1 = K.spread * (rnd(i, 2) - 0.5), vs = K.speed * (0.75 + 0.5 * rnd(i, 3));
        const x = sp.x + horiz.x * vs * t + sp0 + horiz.z * sp1, z = sp.z + horiz.z * vs * t + sp1 - horiz.x * sp0;
        const y = sp.y - 0.5 * G * t * t - 0.02 * rnd(i, 4);
        if (y < floorY) {
          if (P.kind === 'cement') {   // the powder hits and billows
            const pk = this.k.puff, pc = used.puff ?? 0; if (pc >= pk.n) continue;
            const land = Math.sqrt(2 * Math.max(0.01, sp.y - floorY) / G), age = t - land; if (age > 0.7) continue;
            const a = rnd(i, 5) * Math.PI * 2, r = 0.05 + age * (0.18 + 0.15 * rnd(i, 6));
            const arr = (pk.mesh.geometry.attributes.position as THREE.BufferAttribute);
            arr.setXYZ(pc, x + Math.cos(a) * r, floorY + 0.02 + age * 0.12 * rnd(i, 7), z + Math.sin(a) * r); used.puff = pc + 1;
          }
          continue;
        }
        if ((K.mesh as THREE.InstancedMesh).isInstancedMesh) {
          const im = K.mesh as THREE.InstancedMesh;
          const sc = P.kind === 'stone' ? 0.7 + 0.9 * rnd(i, 8) : P.kind === 'concrete' ? 0.8 + 0.8 * rnd(i, 8) : 1;
          if (P.kind === 'water' || P.kind === 'admix') { this.v.set(horiz.x * vs, -G * t, horiz.z * vs).normalize(); this.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.v); }
          else this.q.setFromEuler(new THREE.Euler(rnd(i, 9) * 6 + t * 9, rnd(i, 10) * 6 + t * 7, 0));
          this.m.compose(this.s.set(x, y, z), this.q, new THREE.Vector3(sc, sc * (P.kind === 'water' ? 1 + t * 2 : 1), sc));
          im.setMatrixAt(c, this.m);
        } else (K.mesh.geometry.attributes.position as THREE.BufferAttribute).setXYZ(c, x, y, z);
        c++;
      }
      used[P.kind] = c;
    }
    for (const [name, K] of Object.entries(this.k)) {
      const n = used[name] ?? 0;
      if ((K.mesh as THREE.InstancedMesh).isInstancedMesh) { const im = K.mesh as THREE.InstancedMesh; im.count = n; im.instanceMatrix.needsUpdate = true; }
      else { K.mesh.geometry.setDrawRange(0, n); (K.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; }
    }
    // the load in the pan: lumps of sand and stone ride round with the paddles, dry and pale, then dark and wet
    const load = this.nodes.get('mx_load_dry'), rotor = this.nodes.get('mx_rotor');
    const first = this.pours.find(p => p.into === 'mx_load_dry');
    if (load && rotor && first && f >= first.from + 4 && f <= 560) {
      load.getWorldPosition(this.tmp); const y0 = this.tmp.y + 0.025;
      const ang = 2 * Math.acos(Math.min(1, Math.abs(rotor.quaternion.w)));
      const wet = Math.min(1, Math.max(0, (f - 454) / 50));
      (this.churn.material as THREE.MeshStandardMaterial).color.set(new THREE.Color('#a8a092').lerp(new THREE.Color('#57534d'), wet));
      (this.churn.material as THREE.MeshStandardMaterial).roughness = 0.75 - 0.45 * wet;
      const n = Math.min(240, Math.round(240 * Math.min(1, (f - first.from) / 120)));
      for (let i = 0; i < n; i++) {
        const r = 0.12 + 0.4 * Math.sqrt(rnd(i, 11)), a = rnd(i, 12) * Math.PI * 2 + ang * (0.6 + 0.5 * rnd(i, 13));
        const bob = 0.01 * Math.sin(f * 0.6 + i);
        const sc = 0.6 + 0.9 * rnd(i, 14);
        this.m.compose(this.s.set(6.4 + r * Math.cos(a), y0 + bob, -7.9 + r * Math.sin(a)), this.q.setFromEuler(new THREE.Euler(i, a * 2, 0)), new THREE.Vector3(sc, sc * 0.6, sc));
        this.churn.setMatrixAt(i, this.m);
      }
      this.churn.count = n; this.churn.instanceMatrix.needsUpdate = true;
    } else this.churn.count = 0;
  }
}
