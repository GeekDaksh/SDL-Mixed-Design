import { runFilm, type FilmIn } from './film';
// The film on its own thread, so it keeps moving while the main thread builds the lab.
let film: ReturnType<typeof runFilm> | null = null; const wait: FilmIn[] = [];
self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'start') { film = runFilm(m.canvas as OffscreenCanvas, m.base, m.fonts, m.still, (w, h) => new OffscreenCanvas(w, h), (self as unknown as { fonts: FontFaceSet }).fonts, msg => self.postMessage(msg)); wait.forEach(w => film!(w)); }
  else if (film) film(m); else wait.push(m);
};
self.postMessage('hi');
