import * as THREE from 'three';

// Rebuild the Blender materials in the browser. "pbr" materials were box-projected Poly Haven sets in Blender;
// here they get the same box (triplanar) projection in object space, the same tint, gain and dust layer.
export type Spec =
  | { kind: 'pbr'; tex: string; scale: number; tint: number[] | null; rough_mul: number; dust: number; metal: number; bump: number; gain: number }
  | { kind: 'flat'; rgb: number[]; rough: number; metal: number; emit: number; trans: number; clear: number };

const manager = new THREE.LoadingManager(), loader = new THREE.TextureLoader(manager);
let done = 0, total = 0;
manager.itemStart = (f => (u: string) => { total++; f(u); })(manager.itemStart); manager.itemEnd = (f => (u: string) => { done++; f(u); })(manager.itemEnd);
/** Waits until every texture asked for so far has arrived (or failed), at most `limit` ms. */
export async function texturesReady(onProgress?: (p: number) => void, limit = 25000) {
  const t0 = performance.now(); while (done < total && performance.now() - t0 < limit) { onProgress?.(done / total); await new Promise(r => setTimeout(r, 60)); } onProgress?.(1);
}
/** Anything that arrives after that still needs one more picture. */
export const onTexture = (f: () => void) => { manager.onProgress = f; };
const cache = new Map<string, THREE.Texture>();
export function tex(path: string, color = false) {
  const k = path + color;
  let t = cache.get(k);
  if (!t) {
    t = loader.load(path); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; cache.set(k, t);
  }
  return t;
}

const NOISE = /* glsl */ `
float h3(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p *= 2.03; a *= .5; } return s / .97; }
vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.yz) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
`;

export function makePbr(s: Extract<Spec, { kind: 'pbr' }>, basic = false): THREE.Material {
  const base = `lab/tex/${s.tex}`;
  const U = {
    tDiff: { value: tex(`${base}_diff.webp`, true) }, tRough: { value: tex(`${base}_rough.webp`) }, tNor: { value: tex(`${base}_nor_gl.webp`) },
    tDust: { value: tex('lab/tex/dirty_concrete_diff.webp', true) },
    uScale: { value: s.scale }, uTint: { value: new THREE.Color().setRGB(...((s.tint ?? [1, 1, 1]) as [number, number, number])) },
    uUseTint: { value: s.tint ? 1 : 0 }, uGain: { value: s.gain }, uDust: { value: s.dust }, uRoughMul: { value: s.rough_mul }, uBump: { value: s.bump },
  };
  const m = basic ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ metalness: s.metal, roughness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying mat3 vNM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal; vNM = normalMatrix;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tDiff, tRough, tNor, tDust; uniform vec3 uTint; uniform float uScale, uUseTint, uGain, uDust, uRoughMul, uBump;
varying vec3 vOP; varying vec3 vON; varying mat3 vNM;
${NOISE}
float dustK(){ float n = fbm(vOP * 3.0); return smoothstep(0.52 - uDust * 0.25, 0.62, n) * step(0.001, uDust); }`)
      .replace('#include <map_fragment>', `
vec3 P = vOP * uScale; vec3 Wt = triW(normalize(vON));
vec3 col = tri(tDiff, P, Wt).rgb;
if (uUseTint > 0.5) { float l = dot(col, vec3(0.2126, 0.7152, 0.0722)) * uGain; col = l * uTint; }
float dk = dustK(); col = mix(col, tri(tDust, P, Wt).rgb, dk);
diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(tri(tRough, P, Wt).g * uRoughMul, 0.95, dk);`)
      .replace('#include <normal_fragment_maps>', `
{ vec3 n0 = normalize(vON);
  vec3 tx = tri(tNor, P, Wt).xyz * 2.0 - 1.0;       // a cheap triplanar bump: tilt the surface normal by the map
  vec3 bent = normalize(n0 + uBump * 0.35 * vec3(tx.x * (Wt.y + Wt.z), tx.y * (Wt.x + Wt.z), tx.x * Wt.x + tx.y * Wt.y) * 0.5);
  normal = normalize(vNM * bent); }`);
  };
  m.customProgramCacheKey = () => (basic ? 'pbrB' : 'pbrS');
  return m;
}

export function makeFlat(s: Extract<Spec, { kind: 'flat' }>, name: string): THREE.Material {
  const c = new THREE.Color().setRGB(s.rgb[0], s.rgb[1], s.rgb[2]);
  if (s.trans > 0) {
    const water = name.startsWith('water');
    return new THREE.MeshPhysicalMaterial({ color: c, roughness: s.rough, metalness: 0, transmission: water ? 0 : 0.95,
      transparent: true, opacity: water ? 0.34 : 0.25, ior: water ? 1.33 : 1.5, thickness: 0.05 });
  }
  const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: s.rough, metalness: s.metal, clearcoat: s.clear });
  if (s.emit) { m.emissive = c.clone(); m.emissiveIntensity = Math.min(s.emit, 6) * 0.6; }
  return m;
}

// soft dark patch under everything that stands on the floor (Blender: spherical gradient x noise, alpha-blended)
export function makeGrime() {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.11, 0.095, 0.08), transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP;\n${NOISE}`)
      .replace('#include <alphamap_fragment>', `{ vec2 q = vec2(vOP.x, vOP.z); float g = max(1.0 - length(q), 0.0); diffuseColor.a *= clamp(g * fbm(vOP * 6.0) * 1.1, 0.0, 1.0); }`);
  };
  m.polygonOffset = true; m.polygonOffsetFactor = -2;
  return m;
}

// the failed cube: pale concrete with dark cracks and spalls (Blender: crack mask, box-projected)
export function makeCrack() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.82, 0.8, 0.76), roughness: 0.85 });
  const U = { tCrack: { value: tex('lab/tex/_crack.png') } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tCrack; varying vec3 vOP; varying vec3 vON;\n${NOISE}`)
      .replace('#include <map_fragment>', `{ vec3 P = vOP * 6.6; vec3 Wt = triW(normalize(vON)); float c = tri(tCrack, P, Wt).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.11, 0.1), c); }`);
  };
  return m;
}
