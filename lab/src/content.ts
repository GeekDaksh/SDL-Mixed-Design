// Every line here comes from the project's verified page (docs/index.html) and paper. Nothing is invented.
export type Mix = 'm15' | 'm30';

export const SCENES = [
  { id: 'wide', alt: 'The concrete lab: cement store, pan mixer, slump table, curing tank and compression machine.' },
  { id: 'weigh', alt: 'Cement scooped from an open bag onto the weighing scale.' },
  { id: 'pour', alt: 'A bucket of sand and stone tipped into the blue pan mixer.' },
  { id: 'mix', alt: 'The mixer paddles turning the dry load into wet concrete.' },
  { id: 'slump', alt: 'The slump cone lifted, the concrete sinking, the rod and rule measuring the drop.' },
  { id: 'cast', alt: 'Six 150 mm cube moulds filling on the vibrating table.' },
  { id: 'cure', alt: 'Cubes curing under water in the galvanised tank.' },
  { id: 'crush', alt: 'A cube crushed between the platens, the dial showing the failure load.' },
] as const;

export const MIXES = {
  m15: { grade: 'M15', verdict: 'Pass', ordered: 130, predicted: '82 mm (37–183)', measured: 110,
    mark: 14.5, pred7: 22.0, meas7: 18.6, load: 419 },
  m30: { grade: 'M30', verdict: 'Fail, as predicted', ordered: 150, predicted: '78 mm (40–150)', measured: 70,
    mark: 26.8, pred7: 23.7, meas7: 23.0, load: 518 },
} as const;
