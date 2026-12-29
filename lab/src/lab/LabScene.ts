import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { Pours, type Pour } from './pours';
import { makeCrack, makeFlat, makeGrime, makePbr, onTexture, tex, texturesReady, type Spec } from './materials';

// The live lab. Scroll sets a target frame; the scene eases toward it, so the camera walks and every action plays
// forward or backward with the scroll. Tracks, visibility and the camera path come from the Blender export.
type Track = number[][]; // [frame, tx,ty,tz, qx,qy,qz,qw, sx,sy,sz]
export type LabData = {
  end: number; camera: number[][]; visibility: Record<string, [number, boolean][]>; tracks: Record<string, Track>;
  morph: Record<string, number[]>; pours?: Pour[]; cards: [number, number][]; materials: Record<string, Spec>; T: Record<string, [number, number]>;
};
const sanitize = (n: string) => n.replace(/\s/g, '_').replace(/[[\].:/]/g, '');

export class LabScene {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, 0.05, 80);
  data!: LabData; nodes = new Map<string, THREE.Object3D>(); vis: [THREE.Object3D, [number, boolean][]][] = [];
  morphMesh: THREE.Mesh[] = []; frame = 1; target = 1; raf = 0; dirty = true; onFrame?: (f: number) => void;
  boards: THREE.Group = new THREE.Group(); ready = false; variant = 'm15'; root: THREE.Object3D = new THREE.Group();

  canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.AgXToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color('#d9cbb4');
    this.scene.fog = new THREE.Fog('#d8c8ae', 9, 26);
    this.scene.add(this.boards);
  }

  async load(base: string, variant: string, onProgress?: (p: number) => void) {
    const [data, gltf] = await Promise.all([
      fetch(`${base}/lab_${variant}.json`).then(r => r.json()) as Promise<LabData>,
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}/lab_${variant}.glb`, e => e.total && onProgress?.(0.4 * e.loaded / e.total)),
    ]);
    this.data = data;
    const root = gltf.scene; this.scene.add(root); this.root = root;
    // light: the workshop HDRI for soft fill, warm sun through the east windows, the ceiling panels
    const hdr = await new RGBELoader().loadAsync(`${base}/env.hdr`);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
    this.scene.environmentIntensity = 0.55;
    const sun = new THREE.DirectionalLight('#ffd9a8', 2.2); sun.position.set(18, 7, -4.5); sun.target.position.set(7, 0, -4.5);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -9; sc.right = 9; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 30; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    const top = new THREE.DirectionalLight('#ffe7c8', 1.2); top.position.set(7, 12, -4.5); top.target.position.set(7, 0, -4.5); this.scene.add(top, top.target);
    this.scene.add(new THREE.HemisphereLight('#fff4e2', '#9c8a70', 0.55));

    const grime = makeGrime(), lifted = new Set<THREE.Object3D>(); const mats = new Map<string, THREE.Material>();
    const lmTex: Record<string, THREE.Texture> = {};
    const lmScale: Record<string, number> = await fetch(`${base}/lm_scale.json`).then(r => r.json()).catch(() => ({}));
    for (const k of ['floor', 'walls', 'ceiling']) { const t = tex(`${base}/lm_${k}.webp`, true); t.channel = 1; t.flipY = false; lmTex[k] = t; }
    let spill = 0;
    root.traverse(o => {
      this.nodes.set(o.name, o);
      if (o.name.startsWith('Circle')) o.position.y += 0.004 + 0.0004 * spill++;   // cement spills lie just above the stains
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const shell = o.name.startsWith('shell_') ? o.name.slice(6) : (o.parent?.name.startsWith('shell_') ? o.parent.name.slice(6) : null);
      const fix = (m: THREE.Material) => {
        const n = m.name.replace(/\.\d+$/, ''); const s = data.materials[m.name] ?? data.materials[n];
        if (n === 'grime') { if (!lifted.has(o)) { lifted.add(o); o.position.y += 0.0003 * lifted.size; } return grime; }   // stains overlap: a hair apart, so they don't flicker
        if (n === 'crackedcube') return (mats.get('crack') ?? (mats.set('crack', makeCrack()), mats.get('crack')))!;
        if (!s) { (m as THREE.MeshStandardMaterial).envMapIntensity = 0.6; return m; } // printed signs, dial face: keep the exported material
        const key = m.name + (shell ? ':' + shell : '');
        let out = mats.get(key);
        if (!out) {
          if (s.kind === 'pbr') out = makePbr(s, !!shell); else out = makeFlat(s, n);
          if (shell && lmTex[shell]) { (out as THREE.MeshBasicMaterial).lightMap = lmTex[shell]; (out as THREE.MeshBasicMaterial).lightMapIntensity = Math.PI * (lmScale[shell] ?? 2.2) * 1.0; }
          mats.set(key, out);
        }
        return out;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fix) : fix(mesh.material);
      mesh.receiveShadow = !shell;
      if (mesh.morphTargetInfluences?.length) this.morphMesh.push(mesh);
    });
    // only the things that move cast live shadows; everything still has its shadow baked into the floor
    const moving = new Set(Object.keys(data.tracks).map(sanitize));
    root.traverse(o => { let p: THREE.Object3D | null = o; while (p) { if (moving.has(p.name)) { o.castShadow = true; break; } p = p.parent; } });
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.ShadowMaterial({ opacity: 0.32 }));
    catcher.rotation.x = -Math.PI / 2; catcher.position.set(7, 0.002, -4.5); catcher.receiveShadow = true; this.scene.add(catcher);
    for (const [n, ev] of Object.entries(data.visibility)) { const o = this.nodes.get(sanitize(n)); if (o) this.vis.push([o, ev]); }
    this.trackNodes = Object.entries(data.tracks).map(([n, t]) => [this.nodes.get(sanitize(n))!, t] as [THREE.Object3D, Track]).filter(x => x[0]);
    // mesh compression folds a dequantise transform into some nodes: keep it as a fixed correction under the animation
    for (const [o, t] of this.trackNodes) {
      const a = t[0]; const m0 = new THREE.Matrix4().compose(new THREE.Vector3(a[1], a[2], a[3]), new THREE.Quaternion(a[4], a[5], a[6], a[7]), new THREE.Vector3(a[8], a[9], a[10]));
      o.updateMatrix(); const C = m0.invert().multiply(o.matrix.clone());
      const id = C.elements.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-5);
      if (!id) o.userData.corr = C;
    }
    // the exported pour columns are replaced by particle pours
    root.traverse(o => { if (o.name.startsWith('stream_')) o.visible = false; });
    this.vis = this.vis.filter(([o]) => !o.name.startsWith('stream_'));
    if (data.pours) { this.pours = new Pours(data.pours, this.nodes); this.scene.add(this.pours.group); this.pours.measure(f => { this.apply(f); this.scene.updateMatrixWorld(true); }); }
    await texturesReady(p => onProgress?.(0.4 + 0.6 * p));
    onTexture(() => { this.dirty = true; this.kick(); });
    this.ready = true; this.apply(1); this.dirty = true;
  }
  trackNodes: [THREE.Object3D, Track][] = []; pours?: Pours;

  setTarget(f: number) { this.target = Math.max(1, Math.min(this.data?.end ?? 1, f)); this.kick(); }
  jump(f: number) { this.target = this.frame = f; this.apply(f); this.dirty = true; this.kick(); }

  private m = new THREE.Matrix4(); private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  apply(f: number) {
    const D = this.data;
    for (const [o, t] of this.trackNodes) {
      let lo = 0, hi = t.length - 1;
      if (f <= t[0][0]) hi = 0; else if (f >= t[hi][0]) lo = hi;
      else { while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid][0] <= f) lo = mid; else hi = mid; } }
      const a = t[lo], b = t[hi], k = hi === lo ? 0 : (f - a[0]) / (b[0] - a[0]);
      o.position.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
      this.q1.set(a[4], a[5], a[6], a[7]); this.q2.set(b[4], b[5], b[6], b[7]); o.quaternion.slerpQuaternions(this.q1, this.q2, k);
      o.scale.set(a[8] + (b[8] - a[8]) * k, a[9] + (b[9] - a[9]) * k, a[10] + (b[10] - a[10]) * k);
      if (o.userData.corr) { this.m.compose(o.position, o.quaternion, o.scale).multiply(o.userData.corr); this.m.decompose(o.position, o.quaternion, o.scale); }
    }
    for (const [o, ev] of this.vis) { let h = false; for (const [fr, v] of ev) { if (fr <= f) h = v; else break; } o.visible = !h; }
    const m = D.morph.sl_conc;
    if (m && this.morphMesh.length) { const i = (f - 1) / 2, i0 = Math.floor(i), w = m[Math.min(m.length - 1, i0)] + ((m[Math.min(m.length - 1, i0 + 1)] ?? 0) - m[Math.min(m.length - 1, i0)]) * (i - i0);
      const v = this.variant === 'm30' ? 70 / 110 : 1;   // the film is cut for M15 (110 mm); M30 dropped 70 mm
      for (const mm of this.morphMesh) if (mm.name.startsWith('sl_conc')) mm.morphTargetInfluences![0] = w * v; }
    { const r = this.nodes.get('sl_rule'); if (r && this.variant !== 'm30' && r.userData.y0 !== undefined) { r.scale.y = 1; r.position.y = r.userData.y0; } }
    if (this.variant === 'm30') {
      // the dial: same motion, scaled to the M30 failure load (23.0 MPa, about 518 kN instead of 419 kN)
      for (const n of ['ctm_needle', 'ctm_follow']) {
        const o = this.nodes.get(n); if (!o) continue;
        const ax = new THREE.Vector3(); const ang = 2 * Math.acos(Math.min(1, Math.abs(o.quaternion.w))) * Math.sign(o.quaternion.w || 1);
        ax.set(o.quaternion.x, o.quaternion.y, o.quaternion.z); if (ax.lengthSq() < 1e-9) continue; ax.normalize();
        const deg = THREE.MathUtils.radToDeg(ang) * (ax.dot(new THREE.Vector3(0, 0, -1)) >= 0 ? 1 : -1);  // blender +Y = three -Z
        const kN = (deg + 135) / 270 * 1000 * (517.5 / 418.5);
        o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, -1), THREE.MathUtils.degToRad(-135 + 270 * kN / 1000));
      }
      const r = this.nodes.get('sl_rule'); if (r) { r.userData.y0 ??= r.position.y; r.scale.y = 70 / 110; r.position.y = r.userData.y0 + 0.02; }
    }
    // camera
    const C = D.camera, i = Math.min(C.length - 2, Math.max(0, Math.floor(f - 1))), k = Math.min(1, Math.max(0, f - 1 - i));
    const a = C[i], b = C[i + 1];
    this.camera.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    this.q1.set(a[3], a[4], a[5], a[6]); this.q2.set(b[3], b[4], b[5], b[6]); this.camera.quaternion.slerpQuaternions(this.q1, this.q2, k);
    const vfov = a[7] + (b[7] - a[7]) * k; this.fitFov(vfov); this.onCamera?.();
    this.pours?.update(f);
    this.onFrame?.(f);
  }
  /** Called after the camera is placed for a frame (the phone boards use it). */
  onCamera?: () => void;
  private baseFov = 40;
  fitFov(vfov: number) {
    this.baseFov = vfov; const asp = this.camera.aspect, W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    if (W && H >= W) {   // upright screens: the picture sits a little lower, under the hung board; at the tank it moves over to show every cube
      const f = this.frame, tank = Math.max(0, Math.min(1, (f - 836) / 16, (892 - f) / 16)), e = tank * tank * (3 - 2 * tank);
      this.camera.setViewOffset(W, H, 0.12 * W * e, -0.05 * H, W, H);
    }
    // keep the horizontal view of a 16:9 frame on wide screens; on tall phones widen a little but crop the sides
    const h169 = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vfov) / 2) * 16 / 9);
    const want = asp >= 16 / 9 ? h169 : h169 * Math.max(0.62, asp / (16 / 9) + 0.25);
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(want / 2) / asp)); this.camera.updateProjectionMatrix();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    // desktop: frame the station right of centre (Blender shift_x -0.1); phones: centred
    if (w > h) this.camera.setViewOffset(w, h, -0.1 * w, 0, w, h); 
    this.fitFov(this.baseFov); this.dirty = true; this.kick();
  }
  kick() { if (!this.raf) this.raf = requestAnimationFrame(this.tick); }
  tick = () => {
    this.raf = 0; if (!this.ready) return;
    const d = this.target - this.frame;
    if (Math.abs(d) > 0.02) { this.frame += d * 0.14 + Math.sign(d) * Math.min(Math.abs(d), 0.05); this.apply(this.frame); this.dirty = true; }
    else if (this.frame !== this.target) { this.frame = this.target; this.apply(this.frame); this.dirty = true; }
    if (this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
    if (Math.abs(this.target - this.frame) > 0.001) this.kick();
  };
  snapshot(f: number) { this.jump(f); cancelAnimationFrame(this.raf); this.raf = 0; this.renderer.render(this.scene, this.camera); return this.canvas.toDataURL('image/jpeg', 0.85); }
  dispose() { cancelAnimationFrame(this.raf); this.renderer.dispose(); }
}
