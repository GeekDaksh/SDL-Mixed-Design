import { MIXES, type Mix } from '../content';
import type { BoardText } from './boards';

// Frames come from the Blender timeline (anim2.py, 24 fps). Every number on a board is from the project's verified page.
const clamp = (v: number) => Math.min(1, Math.max(0, v));
type Station = { name: string; from: number; hold: number; alt: string; variant?: boolean;
  board: { angle?: number; share?: number; free?: boolean; at?: [number, number, number, number] }; readout?: (f: number, m: Mix) => string | null };

export const STATIONS: Station[] = [
  { name: 'The lab', from: 1, hold: 30, alt: 'The whole hall: store, pan mixer, slump table, vibrating table, curing tank, compression machine.', board: {} },
  { name: 'Weigh', from: 108, hold: 160, alt: 'Cement scooped from an open bag into a pail on the scale.', board: { angle: 0.97, share: 0.15 },
    readout: f => f < 112 ? null : f <= 204 ? `Scoop ${Math.min(3, 1 + Math.floor((f - 114) / 28))} of 3 into the pail` : null },
  { name: 'Batch', from: 228, hold: 300, alt: 'The dolly wheels the pails to the pan mixer; cement, sand, stone, water and admixture go in one by one.', board: {},
    readout: f => {
      if (f < 300) return 'Wheeling the batch to the mixer';
      const k = Math.min(4, Math.floor((f - 300) / 28.8));
      return `Adding ${['cement', 'M-sand', '20 mm stone', 'water', 'superplasticiser'][k]} · ${k + 1} of 5`;
    } },
  { name: 'Mix', from: 444, hold: 480, alt: 'The paddles turn the dry load into wet concrete.', board: {},
    readout: f => f < 516 ? (f < 470 ? 'Mixing: still dry' : 'Mixing: water through, colour even') : null },
  { name: 'Slump', from: 552, hold: 650, alt: 'The cone is filled in four layers and tamped, then lifted; the rule measures the drop.', variant: true, board: {},
    readout: (f, m) => {
      if (f < 624) return `Layer ${Math.min(4, 1 + Math.floor((f - 552) / 18))} of 4 · 25 tamps (IS 1199)`;
      const k = clamp((f - 634) / 10); const mm = MIXES[m].measured;
      return k <= 0 ? 'Lifting the cone' : k < 1 ? `Slump ${Math.round(mm * k)} mm` : `Slump ${mm} mm measured`;
    } },
  { name: 'Cast', from: 708, hold: 760, alt: 'Six 150 mm cube moulds filled in three layers on the vibrating table, then opened the next day.', board: { angle: 0.97, share: 0.15 },
    readout: f => f < 760 ? `Layer ${Math.min(3, 1 + Math.floor((f - 708) / 17))} of 3` : f < 780 ? 'Vibrating to compact' : 'Next day: moulds opened' },
  { name: 'Cure', from: 852, hold: 864, alt: 'Cubes cure under water in the galvanised tank.', board: { at: [11.05, -1.05, 1.5, 1.12] },
    readout: () => 'Under water until test day' },
  { name: 'Crush', from: 900, hold: 960, alt: 'A cube between the platens; the dial climbs to the failure load and the cube cracks.', variant: true, board: {},
    readout: (f, m) => {
      const M = MIXES[m];
      if (f < 926) return 'Platens closing on the cube';
      const k = clamp((f - 926) / 24);
      return k < 1 ? `Load ${Math.round(M.load * k)} kN` : `Failed at ≈${M.load} kN · ${M.meas7} MPa`;
    } },
  { name: 'Proof', from: 996, hold: 1030, alt: 'Back to the whole lab.', board: {} },
];

export const BOARDS = (mix: Mix): BoardText[] => {
  const M = MIXES[mix];
  return [
    { title: '3,267 mixes. 74 pass the code.', lines: ['Pramāṇa (प्रमाण): proof, measure, standard. An AI lab assistant for M-Sand concrete, trained on 401 mix records from ten Maharashtra plants.', 'Scroll to run the test.'] },
    { kicker: '1 · Weigh', title: 'One order', lines: ['M30, 120 mm slump, severe exposure.', 'Cement, often with fly ash, is the binder. It glues everything else together.'] },
    { kicker: '2 · Batch', title: 'Sand, stone, water', lines: ['M-sand fills the gaps between the stones. Crushed stone gives the body.', 'Superplasticiser goes in before the water, so the mix flows without extra water.'] },
    { kicker: '3 · Mix', title: 'Every combination', lines: ['Binder from 320 kg in 10 kg steps, fly ash 0 to 35%, nine admixture doses.', 'Any mix that breaks an IS 456 or IS 10262 rule is thrown out.'], facts: [['Candidates', '3,267'], ['Pass the code', '74']] },
    { kicker: `4 · Slump · ${M.grade}`, title: 'Can it hold the slump?', lines: ['Both measured slumps fell inside their logged ranges.'],
      facts: [['Ordered', `${M.ordered} mm`], ['Predicted', M.predicted.split(' (')[0]], ['Measured', `${M.measured} mm`]] },
    { kicker: '5 · Cast', title: 'Are the odds honest?', lines: ['150 mm moulds, three layers, tamped 35 times each (IS 516).', 'On 71 unseen strength recipes, 97% of the 90% ranges held the real result.'] },
    { kicker: '6 · Cure', title: 'Which trial next?', lines: ['Lab trials cost days. Over 12 replayed orders, safe-first found 85% of the best cost-and-carbon trade-off in 4 trials.'], facts: [['Failed trials', '0.7'], ['Pure EHVI', '2.4']] },
    { kicker: `7 · Crush at 7 days · ${M.grade}`, title: 'Crushed', lines: [`${M.meas7} MPa on a 150 mm cube is about ${M.load} kN on the dial.`],
      facts: [['Pass mark', `${M.mark} MPa`], ['Predicted', `${M.pred7} MPa`], ['Measured', `${M.meas7} MPa`]], verdict: { text: M.verdict, good: mix === 'm15' } },
    { title: 'Proof before the pour.', lines: ['Strength R² 0.922 on 82 recipes it never saw. Slump R² 0.791: honest about what it cannot promise.', 'Design your own order below.'] },
  ];
};
