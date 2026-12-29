import { ART, Pour, type Art, type Box } from './pour';
export type FilmIn = { type: 'size'; W: number; H: number; dpr: number } | { type: 'goal'; goal: number } | { type: 'logo'; logo: Box | null };
export type FilmOut = 'started' | 'open' | 'done' | 'failed';
type Cv = HTMLCanvasElement | OffscreenCanvas;
/** Runs the film on a canvas, in a worker or on the page. Returns the function that takes its messages. */
export function runFilm(canvas: Cv, base: string, fonts: [string, string, string][], still: boolean, make: (w: number, h: number) => Cv, set: FontFaceSet, tell: (m: FilmOut) => void) {
  let W = 0, H = 0, dpr = 1, goal = 0, logo: Box | null = null, film: Pour | null = null, fitNow: (() => void) | null = null;
  (async () => {
    try {
      const art = {} as Art;
      await Promise.all([
        ...ART.map(async n => { const r = await fetch(`${base}loader/${n}.webp`); if (!r.ok) throw new Error(n); art[n] = await createImageBitmap(await r.blob()); }),
        ...fonts.map(async ([name, url, weight]) => { const f = new FontFace(name, `url(${url})`, { weight }); try { set.add(await f.load()); } catch { /* the fallback face still works */ } })]);
      const c = canvas.getContext('2d') as CanvasRenderingContext2D; film = new Pour(c, art, make); film.still = still; film.logo = logo; film.goal = goal;
      film.onOpen = () => tell('open'); let over = false; film.onDone = () => { over = true; };
      const fit = () => { if (W && H) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); film!.size(W, H, dpr); } }; fitNow = fit; fit(); tell('started');
      let last = performance.now(); const next = (f: (t: number) => void) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16));
      const tick = (now: number) => { film!.step(Math.max(0, now - last) / 1000); last = now; film!.draw(); if (over) tell('done'); else next(tick); }; next(tick);
    } catch { tell('failed'); }
  })();
  return (m: FilmIn) => {
    if (m.type === 'size') { W = m.W; H = m.H; dpr = m.dpr; fitNow?.(); }
    else if (m.type === 'goal') { goal = m.goal; if (film) film.goal = goal; }
    else { logo = m.logo; if (film) film.logo = logo; }
  };
}
