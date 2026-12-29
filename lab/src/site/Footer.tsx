import { useEffect, useRef } from 'react';
import { createPile, type Sprite } from './pile';
import SPRITES from './sprites.json';

export default function Footer({ gh, pf }: { gh: string; pf: string }) {
  const wrap = useRef<HTMLDivElement>(null), word = useRef<HTMLParagraphElement>(null), cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => createPile(wrap.current!, word.current!, cv.current!, SPRITES as Sprite[]), []);
  useEffect(() => {   // the header steps aside while the footer fills the screen
    const io = new IntersectionObserver(([e]) => document.body.classList.toggle('in-foot', e.isIntersecting), { rootMargin: '0px 0px -85% 0px' });
    io.observe(wrap.current!.closest('footer')!); return () => io.disconnect();
  }, []);
  return (
    <footer className="foot" aria-label="Footer">
      <div className="fmain">
        <p className="fhead">Proof before the pour.</p>
        <div className="badge" aria-hidden="true">
          <svg viewBox="0 0 150 150"><defs><path id="bp" d="M75 75 m-60 0 a60 60 0 1 1 120 0 a60 60 0 1 1 -120 0" /></defs><text><textPath href="#bp" textLength="368">Design · Screen · Trial · Learn · </textPath></text></svg>
          <img src="pile/cube.png" alt="" />
        </div>
        <div className="fcols">
          <div><h3>The project</h3><p>A self-driving lab for M-sand concrete. It designs IS-code mixes, says how sure it is, and picks the next trial.</p></div>
          <div><h3>The people</h3><p>Built by Daksh Patil, with Aruja Tiwary and Lubhana Mutha. Guided by Dr Vaishali Kulkarni, NMIMS MPSTME.</p></div>
          <div><h3>Links</h3><p><a href={gh}>Code on GitHub</a><a href={pf}>Back to portfolio</a><a href="#design">Design a mix</a></p></div>
        </div>
      </div>
      <div className="pile" ref={wrap}>
        <p className="word" ref={word} aria-label="Pramāṇa">{[...'PRAMĀṆA'].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}</p>
        <canvas ref={cv} className="pilecv" aria-hidden="true" />
      </div>
      <p className="fine"><span>© 2026 Daksh Patil. Paper submitted to The Indian Concrete Journal.</span><span>Lab modelled in Blender from photos of a real concrete lab. Textures and light: Poly Haven (CC0).</span></p>
    </footer>
  );
}
