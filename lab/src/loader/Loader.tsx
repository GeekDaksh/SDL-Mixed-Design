import { useEffect, useRef, useState } from 'react';
import { watch } from './state';
import { runFilm, type FilmIn, type FilmOut } from './film';
import latin from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-800-normal.woff2?url';
import latinExt from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-ext-800-normal.woff2?url';
import body from '@fontsource-variable/open-sans/files/open-sans-latin-wght-normal.woff2?url';

/** First view: PRAMĀṆA is cast in concrete as the lab loads, then the mould opens on the lab. */
export default function Loader() {
  const box = useRef<HTMLDivElement>(null), [phase, setPhase] = useState<'on' | 'open' | 'gone'>('on');
  useEffect(() => {
    const el = box.current!, root = document.documentElement, abs = (u: string) => new URL(u, document.baseURI).href;
    const fonts: [string, string, string][] = [['Big Shoulders Display', abs(latin), '800'], ['Big Shoulders Display', abs(latinExt), '800'], ['Open Sans Variable', abs(body), '300 800']];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, base = new URL('./', document.baseURI).href, t0 = performance.now();
    let send: ((m: FilmIn) => void) | null = null, worker: Worker | null = null, alive = true, started = false, ready = false, progress = 0, goal = 0;
    root.classList.add('is-loading');
    const open = () => { root.classList.remove('is-loading'); setPhase(p => p === 'on' ? 'open' : p); }, end = () => { open(); setPhase('gone'); };
    const size = () => send?.({ type: 'size', W: el.clientWidth, H: el.clientHeight, dpr: Math.min(2, devicePixelRatio || 1, Math.max(1, Math.sqrt(3.2e6 / Math.max(1, el.clientWidth * el.clientHeight)))) });
    const logo = () => { const b = document.querySelector('.brand')?.getBoundingClientRect(); if (b) send?.({ type: 'logo', logo: { x: b.left + 12, y: b.top, w: b.width - 24, h: b.height } }); };
    const onMsg = (m: FilmOut) => { if (!alive) return; if (m === 'started') { started = true; } else if (m === 'open') open(); else if (m === 'done') end(); else { started = false; plain = true; if (ready) end(); } };
    let plain = false;
    const canvas = () => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); el.appendChild(c); return c; };
    const here = () => { if (!alive || send) return; send = runFilm(canvas(), base, fonts, still, (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, document.fonts, onMsg); size(); };
    // on its own thread where the browser allows it; otherwise on the page
    const c0 = document.createElement('canvas');
    if ('transferControlToOffscreen' in c0 && typeof Worker !== 'undefined') {
      try {
        const w = worker = new Worker(new URL('./film.worker.ts', import.meta.url), { type: 'module' });
        const giveUp = setTimeout(() => { if (!send) { w.terminate(); here(); } }, 1500); w.onerror = () => { clearTimeout(giveUp); if (!send) here(); };
        w.onmessage = e => {
          if (e.data !== 'hi') { onMsg(e.data); return; } if (send || !alive) return; clearTimeout(giveUp);
          const off = canvas().transferControlToOffscreen(); w.postMessage({ type: 'start', canvas: off, base, fonts, still }, [off]); send = m => w.postMessage(m); size();
        };
      } catch { here(); }
    } else here();
    // the count follows the real download to 92; the rest is the lab being set up, and only "ready" finishes it
    const push = () => { const g = ready ? 1 : Math.min(0.92, Math.max(progress * 0.92, 0.6 * (1 - Math.exp(-(performance.now() - t0) / 9000)))); if (g !== goal) { goal = g; send?.({ type: 'goal', goal: g }); el.setAttribute('aria-valuenow', String(Math.round(g * 100))); } };
    const off = watch(s => { progress = s.progress; if (s.error) { end(); return; } if (s.ready && !ready) { ready = true; logo(); goal = -1; push(); if (plain) end(); } });
    const iv = setInterval(() => { goal = -1; push(); if (ready && !started && performance.now() - t0 > 12000) end(); }, 150); addEventListener('resize', size);
    return () => { alive = false; off(); clearInterval(iv); removeEventListener('resize', size); worker?.terminate(); root.classList.remove('is-loading'); el.querySelectorAll('canvas').forEach(c => c.remove()); };
  }, []);
  if (phase === 'gone') return null;
  return <div ref={box} className={'loader ' + phase} role="progressbar" aria-label="Loading the lab" aria-valuemin={0} aria-valuemax={100} />;
}
