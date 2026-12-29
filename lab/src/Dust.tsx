import { useEffect, useRef } from 'react';

// Live background: cement dust drifting through window light, as in the lab hall. Runs only while on screen.
export default function Dust() {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = r.current!; const ctx = c.getContext('2d')!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let W = 0, H = 0, raf = 0, on = false;
    const P = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, s: Math.random() * 6.28 }));
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = c.width = c.clientWidth * d; H = c.height = c.clientHeight * d; };
    const tick = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      // a soft shaft of window light from the top right
      const g = ctx.createLinearGradient(W, 0, W * 0.45, H);
      g.addColorStop(0, 'rgba(255,214,140,0.22)'); g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W, 0); ctx.lineTo(W * 0.78, H); ctx.lineTo(W * 0.38, H); ctx.fill();
      for (const p of P) {
        p.y -= 0.00006 * p.z; p.x += Math.sin(t / 3000 + p.s) * 0.00008; if (p.y < -0.02) p.y = 1.02;
        const x = p.x * W, y = p.y * H, inBeam = x > W * (0.38 + 0.24 * (1 - y / H)) && x < W * (0.78 + 0.22 * (1 - y / H));
        ctx.fillStyle = `rgba(150,120,80,${(inBeam ? 0.5 : 0.18) * p.z})`;
        ctx.beginPath(); ctx.arc(x, y, (inBeam ? 2.2 : 1.4) * p.z * (W / c.clientWidth), 0, 6.28); ctx.fill();
      }
      if (on) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(es => { on = es[0].isIntersecting; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(tick); });
    size(); io.observe(c); addEventListener('resize', size);
    return () => { io.disconnect(); cancelAnimationFrame(raf); removeEventListener('resize', size); };
  }, []);
  return <canvas ref={r} className="dust" aria-hidden="true" />;
}
