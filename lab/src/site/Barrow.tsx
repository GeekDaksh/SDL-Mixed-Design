import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// The wheelbarrow from the first Pramāṇa page, turned so its wheel leads the way it rolls.
// `fill` 0..1 is how much sand is in the tray; the wheel turns with the distance travelled.
export function BarrowSvg({ fill = 1, id }: { fill?: number; id: string }) {
  const h = 8 + 40 * fill;
  return (
    <svg viewBox="0 0 200 130" className="barrow-svg" aria-hidden="true">
      <g transform="translate(200 0) scale(-1 1)">
        <path className="sand-load" d={`M32 48 Q90 ${48 - 2 * h * 0.92} 146 48 Z`} fill="#C9A66B" stroke="#1F1B16" strokeWidth="3" strokeLinejoin="round" />
        <path d="M128 88 L186 50" stroke="#1F1B16" strokeWidth="7" strokeLinecap="round" />
        <path d="M58 86 L44 112 M118 86 L134 122 M126 122 H142" stroke="#1F1B16" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M28 46 H150 L128 88 H50 Z" fill="#D2452B" stroke="#1F1B16" strokeWidth="4" strokeLinejoin="round" />
        <path d="M36 54 H142" stroke="#F0806A" strokeWidth="3" strokeLinecap="round" />
        <g id={id}><circle cx="44" cy="111" r="15" fill="#1F1B16" /><circle cx="44" cy="111" r="9" fill="#F2C12E" /><path d="M44 102 V120 M35 111 H53" stroke="#1F1B16" strokeWidth="3" /></g>
      </g>
    </svg>
  );
}
const turn = (el: Element | null, x: number, size: number) => el?.setAttribute('transform', `rotate(${-((x / (15 * size / 200)) * 57.3) % 360} 44 111)`);

/** Rolls along the foot of the window as the page is scrolled. */
export function ScrollBarrow() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!, car = el.querySelector<HTMLElement>('.rcar')!, done = el.querySelector<HTMLElement>('.rdone')!, wheel = el.querySelector('#r-wheel');
    let raf = 0;
    const move = () => {
      raf = 0; const max = document.documentElement.scrollHeight - innerHeight, f = max > 0 ? Math.min(1, scrollY / max) : 0;
      const size = car.offsetWidth, x = f * (innerWidth - size);
      car.style.transform = `translateX(${x}px)`; done.style.transform = `scaleX(${(x + size * 0.2) / innerWidth})`; turn(wheel, x, size);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(move); };
    move(); addEventListener('scroll', on, { passive: true }); addEventListener('resize', on);
    const ro = new ResizeObserver(on); ro.observe(document.body);
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  return <div className="roll" ref={box} aria-hidden="true"><div className="rtrack" /><div className="rdone" /><div className="rcar"><BarrowSvg id="r-wheel" /></div></div>;
}

/** First view: the barrow is wheeled across, filling with sand as the lab loads, then the sheet lifts. */
export function Loader({ progress, ready, error }: { progress: number; ready: boolean; error: boolean }) {
  const [p, setP] = useState(0), [gone, setGone] = useState(false), box = useRef<HTMLDivElement>(null);
  const real = useRef({ progress, ready }); real.current = { progress, ready };
  useEffect(() => {
    let raf = 0, v = 0, last = performance.now(); const t0 = last;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      // follows the real download to 92%; the last part is the lab being set up, and only "ready" finishes it
      const waiting = Math.min(0.92, Math.max(real.current.progress * 0.92, 1 - Math.exp(-(now - t0) / 9000)));
      const goal = real.current.ready ? 1 : waiting; v += Math.max(0, Math.min(goal - v, dt * 1.1)); setP(v);
      const car = box.current?.querySelector<HTMLElement>('.lcar');
      if (car) { const run = (car.parentElement!.offsetWidth - car.offsetWidth) * v; car.style.transform = `translateX(${run}px)`; turn(car.querySelector('#l-wheel'), run, car.offsetWidth); }
      if (v < 0.999) raf = requestAnimationFrame(tick); else setTimeout(() => setGone(true), 250);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, []);
  const [removed, setRemoved] = useState(false);
  const out = gone || error;
  useEffect(() => { if (out) { const t = setTimeout(() => setRemoved(true), 1000); return () => clearTimeout(t); } }, [out]);
  if (removed) return null;
  return createPortal(
    <div ref={box} className={'loader' + (out ? ' done' : '')} role="status" aria-label="Opening the lab">
      <div className="lcount" aria-hidden="true">{Math.round(p * 100)}</div>
      <p className="lwhat">Wheeling the sand in. The lab opens when the barrow gets across.</p>
      <div className="lroad"><div className="lcar"><BarrowSvg id="l-wheel" fill={p} /></div></div>
    </div>, document.body);
}
