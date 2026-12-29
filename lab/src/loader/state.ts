// How far the lab has got. The lab writes it, the loading film reads it; they live in separate bundles so the film can start first.
type S = { progress: number; ready: boolean; error: boolean };
const s: S = { progress: 0, ready: false, error: false }, subs = new Set<(s: S) => void>();
export const report = (p: Partial<S>) => { Object.assign(s, p); subs.forEach(f => f(s)); };
export const watch = (f: (s: S) => void) => { subs.add(f); f(s); return () => { subs.delete(f); }; };
