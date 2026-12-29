import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LabScene } from './LabScene';
import { drawBoard, drawPhoneBoard, makeBoard, makeHungBoard } from './boards';
import { BOARDS, STATIONS } from './text';
import { report } from '../loader/state';
import { MIXES, type Mix } from '../content';

// Scroll walks the lab. The page is tall; the canvas stays pinned; the scroll position is a frame of the film.
const PX_PER_FRAME = 7;   // scroll distance per animation frame (24 fps)
// the busy parts (pours, slump test, casting, crushing) get more scroll, so each action can be followed
const SLOW: [number, number, number][] = [[300, 444, 1.9], [552, 672, 2.2], [708, 816, 1.6], [900, 972, 1.6]];
const weight = (f: number) => { for (const [a, b, w] of SLOW) if (f >= a && f < b) return w; return 1; };
function cumul(end: number) { const c = [0]; for (let f = 1; f < end; f++) c.push(c[f - 1] + weight(f)); return c; }
const CUM = cumul(1032), TOTAL = CUM[CUM.length - 1];
const frameAt = (p: number) => { const t = p * TOTAL; let lo = 0, hi = CUM.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] <= t) lo = m; else hi = m; } return 1 + lo + (t - CUM[lo]) / Math.max(1e-6, CUM[hi] - CUM[lo]); };
const progressAt = (f: number) => { const i = Math.max(0, Math.min(CUM.length - 1, Math.floor(f - 1))); return CUM[i] / TOTAL; };

export default function Lab3D({ mix, setMix }: { mix: Mix; setMix: (m: Mix) => void }) {
  const sec = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), lab = useRef<LabScene | null>(null);
  const [, setEnd] = useState(1032), [frame, setFrame] = useState(1), [err, setErr] = useState('');
  const [list, setList] = useState(false);
  const mixRef = useRef(mix); mixRef.current = mix;
  const boardsRef = useRef<{ tex: THREE.CanvasTexture; cv: HTMLCanvasElement; i: number }[]>([]);

  const hungRef = useRef<{ tex: THREE.CanvasTexture; cv: HTMLCanvasElement; g: THREE.Group; h: number }[]>([]);

  const station = (() => { let s = 0; STATIONS.forEach((st, i) => { if (frame >= st.from) s = i; }); return s; })();

  useEffect(() => {
    const c = cv.current!, L = new LabScene(c); lab.current = L;
    (window as unknown as { __lab: LabScene; __progressAt: (f: number) => number }).__lab = L;   // used by the page checks
    (window as unknown as { __progressAt: (f: number) => number }).__progressAt = progressAt;
    L.onFrame = f => setFrame(Math.round(f));
    let alive = true;
    const onScroll = () => {
      const el = sec.current; if (!el || !L.ready) return;
      const r = el.getBoundingClientRect(), p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      const f = frameAt(p);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) L.jump(f); else L.setTarget(f);
    };
    (async () => {
      try {
        await Promise.all([document.fonts.load('800 60px "Big Shoulders Display"'), document.fonts.load('500 40px "Open Sans Variable"')]);
        await L.load('lab', 'm15', p => { if (alive) report({ progress: p }); });
        if (!alive) return;
        setEnd(L.data.end);
        // a whiteboard at each station, standing on the floor in the left part of that station's view
        STATIONS.forEach((st, i) => {
          const camAt = L.data.camera[Math.min(L.data.camera.length - 1, st.hold - 1)];
          const q = new THREE.Quaternion(camAt[3], camAt[4], camAt[5], camAt[6]);
          const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q); fwd.y = 0; fwd.normalize();
          // a whiteboard on wheels, standing on the floor in the left third of the view, in front of anything
          // that ray would hit, and sized so its face sits on the line of sight
          const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camAt[7]) / 2) * 16 / 9);
          const f3 = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
          const pitch = f3.y / Math.max(0.2, Math.hypot(f3.x, f3.z));
          const k = 1.38 * 2 * (st.board.share ?? 0.23) * Math.tan(hf) / 1.32;
          const want = Math.min(4.5, camAt[1] / Math.max(0.05, k - pitch));
          const rc = new THREE.Raycaster(); rc.near = 0.2; rc.far = 30;
          const turn = (v: THREE.Vector3, a: number) => new THREE.Vector3(v.x * Math.cos(a) + v.z * Math.sin(a), 0, -v.x * Math.sin(a) + v.z * Math.cos(a)).normalize();
          // a spot is good when the floor under the board and its feet is clear and nothing hides the board from the camera
          const down = new THREE.Vector3(0, -1, 0), eye = new THREE.Vector3(camAt[0], camAt[1], camAt[2]);
          const floorClear = (x: number, z: number) => { rc.set(new THREE.Vector3(x, 2.6, z), down); const h = rc.intersectObject(L.root, true).find(o => (o.object as THREE.Mesh).isMesh); return !h || h.point.y < 0.05; };
          const spotOk = (dir: THREE.Vector3, d: number, w: number, fy: number) => {
            const cx = camAt[0] + dir.x * d, cz = camAt[2] + dir.z * d, sx = -dir.z, sz = dir.x;
            for (const s of [-0.55, 0, 0.55]) for (const fz of [-0.28, 0, 0.28]) if (!floorClear(cx + sx * w * s + dir.x * fz, cz + sz * w * s + dir.z * fz)) return false;
            const c = new THREE.Vector3(cx, fy, cz); rc.set(eye, c.clone().sub(eye).normalize());
            const h = rc.intersectObject(L.root, true).find(o => (o.object as THREE.Mesh).isMesh);
            return !h || h.distance > eye.distanceTo(c) - 0.2;
          };
          const share = st.board.share ?? 0.23;
          let pick: [THREE.Vector3, number] | null = null;
          for (const f of [st.board.angle ?? 0.7, 0.8, 0.62, 0.9]) {
            const dir = turn(fwd, hf * f);
            for (let d = want; d >= 1.2; d -= 0.15) {
              const w = Math.min(1.6, Math.max(0.55, 2 * share * d * Math.tan(hf)));
              const fy = Math.min(1.9, Math.max(1.05, camAt[1] + pitch * d + 0.05));
              if (spotOk(dir, d, w, fy)) { pick = [dir, d]; break; }
            }
            if (pick) break;
          }
          const dir = pick ? pick[0] : turn(fwd, hf * 0.5); const d = pick ? pick[1] : Math.max(1.2, want * 0.6); const clamped = true;
          const sShare = 2 * share * d * Math.tan(hf) / 1.32;
          // face width from the share of the view; face height on the line of sight, as a tall stand would hold it
          const wFace = Math.min(1.6, Math.max(0.55, 1.26 * (clamped ? sShare : (camAt[1] + pitch * d) / 1.38)));
          const faceY = Math.min(1.9, Math.max(1.05, camAt[1] + pitch * d + 0.05));
          const bcv = drawBoard(BOARDS(mixRef.current)[i]), at = st.board.at;   // at: a hand-picked spot [x, z, face width, face height]
          const { group, texture } = makeBoard(bcv, false, at ? at[2] : wFace, at ? at[3] : faceY);
          group.position.set(at ? at[0] : camAt[0] + dir.x * d, 0, at ? at[1] : camAt[2] + dir.z * d);
          group.rotation.y = Math.atan2(camAt[0] - group.position.x, camAt[2] - group.position.z) + 0.12;
          group.visible = i === 0;
          L.boards.add(group); boardsRef.current.push({ tex: texture, cv: bcv, i });
        });
        // upright phones: a floor board is cut off at the side, so each station's board hangs from the ceiling at the
        // top of the view instead. It is let down as you arrive and drawn up as you leave.
        const hung = new THREE.Group(); hung.name = 'hung'; L.scene.add(hung);
        STATIONS.forEach((_, i) => { const bcv = drawPhoneBoard(BOARDS(mixRef.current)[i]); const { group, texture, h } = makeHungBoard(bcv, 1); hung.add(group); hungRef.current.push({ tex: texture, cv: bcv, g: group, h }); });
        const v = new THREE.Vector3(), D = 0.7;   // metres in front of the camera
        L.onCamera = () => {
          const W = c.clientWidth, H = c.clientHeight, up = H >= W, f = L.frame, cam = L.camera; 
          let s = 0; STATIONS.forEach((st, i) => { if (Math.round(f) >= st.from) s = i; });
          // wide screens keep the floor boards, except where there is no room for one to stand in full view
          const hang = up || !!STATIONS[s].board.hang; hung.visible = hang; L.boards.visible = !hang; if (!hang) return;
          const at = (px: number, py: number) => { v.set(px / W * 2 - 1, 1 - py / H * 2, 0.5).applyMatrix4(cam.projectionMatrixInverse); return v.multiplyScalar(-D / v.z).clone(); };
          const wpx = up ? Math.min(W * 0.93, 560) : Math.min(480, Math.max(330, W * 0.33)), mid = up ? W / 2 : W * 0.025 + wpx / 2, scale = at(wpx, 0).x - at(0, 0).x;
          const till = STATIONS[s + 1]?.from ?? 1e9, k = Math.min(s ? (f - STATIONS[s].from + 0.5) / 12 : 1, (till - f) / 10, 1), e = 1 - Math.pow(1 - Math.max(0, k), 3);
          hungRef.current.forEach((b, i) => {
            b.g.visible = i === s; if (i !== s) return;
            const hpx = b.h * wpx, p = at(mid, (up ? 72 : 84) + hpx / 2 - (1 - e) * (hpx + 90));
            b.g.position.copy(p.applyQuaternion(cam.quaternion).add(cam.position)); b.g.quaternion.copy(cam.quaternion); b.g.scale.setScalar(scale);
          });
        };
        L.resize(); L.apply(L.frame); onScroll();
        // draw one frame behind the loading film first, so the lab is already there when the mould opens
        L.renderer.render(L.scene, L.camera); setTimeout(() => alive && report({ ready: true }), 60);
      } catch (e) { setErr(String(e)); report({ error: true }); }
    })();
    const onResize = () => { L.resize(); if (L.ready) { L.apply(L.frame); L.dirty = true; L.kick(); } };
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onResize);
    return () => { alive = false; removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); L.dispose(); };
  }, []);

  // M15 / M30: redraw the boards and change the slump and the dial
  useEffect(() => {
    const L = lab.current; if (!L?.ready) return;
    for (const b of boardsRef.current) { drawBoard(BOARDS(mix)[b.i], b.cv); b.tex.needsUpdate = true; }
    hungRef.current.forEach((b, i) => { drawPhoneBoard(BOARDS(mix)[i], b.cv, true); b.tex.needsUpdate = true; });
    L.variant = mix; L.apply(L.frame); L.dirty = true; L.kick();
  }, [mix]);

  // only the board of the station you are at stands in the lab; the others are wheeled out of the way
  useEffect(() => { const L = lab.current; if (!L) return; L.boards.children.forEach((b, i) => { b.visible = i === station; }); L.dirty = true; L.kick(); }, [station]);

  const go = (i: number) => {
    const el = sec.current!; const st = STATIONS[Math.max(0, Math.min(STATIONS.length - 1, i))];
    const top = el.getBoundingClientRect().top + scrollY, span = el.offsetHeight - innerHeight;
    scrollTo({ top: top + progressAt(st.hold) * span, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const S = STATIONS[station], M = MIXES[mix];
  const readout = S.readout?.(frame, mix);
  const ring = progressAt(frame);

  return (
    <section ref={sec} className="lab3d" style={{ height: `${TOTAL * PX_PER_FRAME + 1000}px` }} aria-label="Walk through the concrete lab">
      <a className="skip" href="#design">Skip the lab walk</a>
      <div className="lab-stage">
        <canvas ref={cv} className="labcv" role="img" aria-label={`Live 3D concrete lab. Now: ${S.name}. ${S.alt}`} />
        {err && <div className="loading" role="alert"><span>The 3D lab could not load on this device. The notes are in the list view.</span></div>}
        <div className="lab-ui">
          <div className="where">
            <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" className="track" /><circle cx="20" cy="20" r="16" className="fill" style={{ strokeDasharray: `${ring * 100.5} 100.5` }} /></svg>
            <span className="count">{String(station + 1).padStart(2, '0')} / {String(STATIONS.length).padStart(2, '0')}</span>
            <span className="sname">{S.name}</span>
          </div>
          <div className="mid">
            {S.variant && (
              <div className="mixswitch" role="radiogroup" aria-label="Which tested mix">
                {(['m15', 'm30'] as Mix[]).map(m => <button key={m} role="radio" aria-checked={mix === m} className={mix === m ? 'on' : ''} onClick={() => setMix(m)}>{MIXES[m].grade}</button>)}
              </div>
            )}
            {readout && <span className="read" aria-live="polite">{readout}</span>}
          </div>
          <div className="acts">
            <button className="btn" onClick={() => setList(true)}>List view</button>
            <button className="btn solid" onClick={() => go(station + 1 >= STATIONS.length ? 0 : station + 1)}>{station + 1 >= STATIONS.length ? 'Back to start' : 'Next station →'}</button>
          </div>
        </div>
        <p className="render-note">Live 3D lab, built in Blender · {M.grade} shown</p>
      </div>
      {list && (
        <div className="listview" role="dialog" aria-modal="true" aria-label="All stations as text">
          <div className="lv-inner">
            <button className="btn lv-close" onClick={() => setList(false)} autoFocus>Close</button>
            <ol>{BOARDS(mix).map((b, i) => (
              <li key={i}><button className="lv-go" onClick={() => { setList(false); go(i); }}>{String(i + 1).padStart(2, '0')} · {STATIONS[i].name}</button>
                <h3>{b.title}</h3>{b.lines.map((l, k) => <p key={k}>{l}</p>)}
                {b.facts && <dl className="facts">{b.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
                {b.verdict && <p className={'verdict-line ' + (b.verdict.good ? 'pass' : 'fail')}>{b.verdict.text}</p>}
              </li>))}</ol>
          </div>
        </div>
      )}
      <div className="sr-only">{BOARDS(mix).map((b, i) => <div key={i}><h3>{b.title}</h3>{b.lines.map((l, k) => <p key={k}>{l}</p>)}</div>)}</div>
    </section>
  );
}
