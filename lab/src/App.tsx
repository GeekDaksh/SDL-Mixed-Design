import { useEffect, useRef, useState } from 'react';
import Lab3D from './lab/Lab3D';
import Dust from './Dust';
import Footer from './site/Footer';
import { ScrollBarrow } from './site/Barrow';
import { type Mix } from './content';
import { initPipeline } from './pipeline';
import { pixelReveal } from './pixel';

const GH = 'https://github.com/GeekDaksh/SDL-Mixed-Design', PF = 'https://portfolio-1tu9.onrender.com';

function Reveal({ children, id, className = '' }: { children: React.ReactNode; id?: string; className?: string }) {
  const r = useRef<HTMLElement>(null);
  useEffect(() => { if (r.current) pixelReveal(r.current, '#FFF8EA'); }, []);
  return <section ref={r} id={id} className={'block ' + className}>{children}</section>;
}

export default function App() {
  const [mix, setMix] = useState<Mix>('m15');
  useEffect(() => { initPipeline(); }, []);
  return (
    <>
      <header className="top">
        <a className="brand" href="#">Pramāṇa</a>
        <nav aria-label="Main">
          <a href="#design">Design a mix</a><a href="#results">Results</a><a href={GH}>GitHub</a><a href={PF}>Portfolio</a>
        </nav>
      </header>
      <main>
        <Lab3D mix={mix} setMix={setMix} />

        <Reveal id="design" className="paper">
          <Dust />
          <h2>Design your order</h2>
          <p className="lede">This runs the project's own pipeline on the server: the unchanged IS rule layer, IS 10262 design engine, legal screen, the trained strength and slump models, and the lab-package step from notebook 12. Nothing on this page calculates a result. It shows what the pipeline returns.</p>
          <div className="designer">
            <form id="order" className="orderform">
              <div className="f"><label htmlFor="o-fam">Plant materials</label>
                <select id="o-fam" disabled><option>Loading…</option></select>
                <span className="tiny" id="o-famnote"></span></div>
              <div className="f"><label htmlFor="o-grade">Grade</label>
                <select id="o-grade" defaultValue="M30">{['M15', 'M20', 'M25', 'M30', 'M35', 'M40', 'M45', 'M50'].map(g => <option key={g}>{g}</option>)}</select>
                <p className="tmean" id="o-tmean">Target strength is not an input. The IS rule layer derives it from the grade.</p></div>
              <div className="f"><label htmlFor="o-slump">Target slump <output id="o-slumpv">120 mm</output></label>
                <input id="o-slump" type="range" min="25" max="200" step="5" defaultValue="120" /></div>
              <fieldset className="f"><legend>Exposure</legend><div className="seg" id="o-exp">
                {[['MILD', 'Mild'], ['MODERATE', 'Moderate'], ['SEVERE', 'Severe'], ['VERY_SEVERE', 'Very severe'], ['EXTREME', 'Extreme']].map(([v, l]) =>
                  <label key={v}><input type="radio" name="exp" value={v} defaultChecked={v === 'SEVERE'} />{l}</label>)}
              </div></fieldset>
              <div className="two">
                <fieldset className="f"><legend>Use</legend><div className="seg">
                  <label><input type="radio" name="use" value="RCC" defaultChecked />RCC</label>
                  <label><input type="radio" name="use" value="PCC" />PCC</label></div></fieldset>
                <fieldset className="f"><legend>Placing</legend><div className="seg">
                  <label><input type="radio" name="pump" value="1" defaultChecked />Pumped</label>
                  <label><input type="radio" name="pump" value="0" />Not pumped</label></div></fieldset>
              </div>
              <div className="btns">
                <button className="btn" type="button" id="o-own">Use this plant's own order</button>
                <button className="btn solid" id="o-run" type="submit" disabled>Connecting to the pipeline…</button>
              </div>
              <p className="tiny" id="o-status">The server runs on a free plan. The first request can take up to a minute while it wakes.</p>
            </form>
            <div className="result" id="result" aria-live="polite">
              <div className="empty">
                <svg className="emptyart" viewBox="0 0 520 170" aria-hidden="true">
                  <use href="#i-sandheap" x="250" y="60" width="240" height="110" />
                  <use href="#i-barrow-sand" x="40" y="40" width="200" height="130" />
                  <use href="#i-bag" x="420" y="70" width="80" height="100" />
                </svg>
                <p>Choose an order and press <b>Run the pipeline</b>.</p>
              </div>
            </div>
          </div>
          <p className="note">Declared inputs, as in the notebooks: fly ash specific gravity 2.20 (assumed; not in the dataset) and a superplasticiser dose range of 0.621% to 1.476% of binder (the range the plant actually dosed). A design is supplied only if the pipeline gives it at least a 90% chance of reaching the target mean strength and an 80% chance of holding the slump band. Cost and carbon use the project's placeholder rates.</p>
        </Reveal>

        <Reveal id="promise" className="sand">
          <div className="split">
            <div>
              <h2>Can it promise the window?</h2>
              <p className="lede">The order asks for 120 mm slump, give or take 25 mm. The model can hit 120 mm on average. The real question is whether it can promise every batch lands inside the window. Move the sliders.</p>
              <div className="ctrl">
                <div><label htmlFor="tol">Allowed tolerance <output id="tolv">±25 mm</output></label><input id="tol" type="range" min="10" max="50" step="1" defaultValue="25" /></div>
                <div><label htmlFor="conf">How sure we must be <output id="confv">90%</output></label><input id="conf" type="range" min="70" max="99" step="1" defaultValue="90" /></div>
              </div>
            </div>
            <div>
              <div className="verdict" id="verdict">Checking…</div>
              <p className="explain" id="explain">Waiting for the pipeline server…</p>
              <svg id="band" viewBox="0 0 640 230" width="100%" role="img" aria-label="Predicted slump range against the allowed window"></svg>
            </div>
          </div>
          <p className="note">At the order's own settings (±25 mm, 90%) the system answers "not achievable", and it says so before anyone casts a cube. The spread comes from testing on a mix family the model never saw: 19.4 mm standard deviation, with a further 10.6 mm shift in the centre.</p>
        </Reveal>

        <Reveal id="results" className="paper">
          <h2>Tested on recipes it never saw</h2>
          <p className="lede">401 mix records from ten ready-mix plants and labs in Maharashtra, grouped into recipes so a plant's repeated design can't leak between training and testing. Grouped 10-fold cross-validation, repeated three times.</p>
          <div className="scores">
            <div><b>0.922</b><span>Strength R², 82 recipes. Error 4.73 MPa, under the 5.0 MPa IS 10262 assumes.</span></div>
            <div><b>0.791</b><span>Slump R², 40 recipes. Error 28.1 mm, still over the ±25 mm a plant must hold.</span></div>
            <div><b>91.5%</b><span>Strength recipes inside their 90% range.</span></div>
            <div><b>92.5%</b><span>Slump recipes inside their 90% range.</span></div>
          </div>
          <div className="two-col">
            <div>
              <h3>Are the odds honest? <small>71 strength recipes</small></h3>
              <table className="tbl"><thead><tr><th>Odds from</th><th className="n">Skill</th><th className="n">Ranges hold</th></tr></thead><tbody>
                <tr><td>Model alone</td><td className="n">+0.15</td><td className="n"><Bar v={92} />92%</td></tr>
                <tr className="used"><td>Model + plant spread (used)</td><td className="n">+0.13</td><td className="n"><Bar v={97} />97%</td></tr>
                <tr><td>Plant-level conformal</td><td className="n">+0.11</td><td className="n"><Bar v={87} />87%</td></tr>
              </tbody></table>
              <p className="small">The odds beat a no-skill guess, though the 95% interval still touches zero. Target: 90% of 90% ranges hold.</p>
            </div>
            <div>
              <h3>Which trial next? <small>12 past orders replayed</small></h3>
              <table className="tbl"><thead><tr><th>Strategy</th><th className="n">Trade-off by trial 4</th><th className="n">Failed trials</th></tr></thead><tbody>
                {([['Safe-first (used)', 85, 0.7, 1], ['Old cut-off rule', 85, 0.7], ['Pure constrained EHVI', 68, 2.4], ['Independent draws', 66, 2.6], ['Greedy cheapest', 72, 0.1], ['Random (300 runs)', 61, 1.4]] as [string, number, number, number?][]).map(([s, a, f, u]) =>
                  <tr key={s} className={u ? 'used' : ''}><td>{s}</td><td className="n"><Bar v={a} />{a}%</td><td className="n">{f}</td></tr>)}
              </tbody></table>
              <p className="small">Safe-first gives up some trade-off early to cut failed trials from about 2.4 to 0.7.</p>
            </div>
          </div>
          <p className="small plant">At a new plant (trained on four, tested on the one left out): strength predictions travel well between plants. Slump predictions don't: the spread is about four times larger.</p>
        </Reveal>

        <Reveal className="sand" id="checks">
          <h2>What passed, what didn't</h2>
          <p className="lede">Every stage has a check with a number on it. Two of them fail, and they stay in the report.</p>
          <ul className="checks">
            <li className="ok"><b>63 / 63</b><span>IS code rules reproduce their test cases, each with its clause.</span></li>
            <li className="ok"><b>8 / 8</b><span>Worked examples from IS 10262 Annexes A and C rebuilt exactly.</span></li>
            <li className="ok"><b>+0.85</b><span>Strength model skill on mix families it never saw.</span></li>
            <li className="ok"><b>Same in, same out</b><span>The same order run twice gives identical designs.</span></li>
            <li className="no"><b>−0.92</b><span>Slump model skill on unseen families. Worse than guessing the average.</span></li>
            <li className="no"><b>75%</b><span>Worst-family slump coverage, below the 80% bar.</span></li>
          </ul>
          <h3>The lab loop</h3>
          <ol className="loop">
            <li><b>Design</b><span>Build the IS 10262 mix for the order, with every value tied to its clause.</span></li>
            <li><b>Screen</b><span>Try every legal combination and drop any mix that breaks IS 456 or sits outside the data.</span></li>
            <li><b>Trial</b><span>Send 5 ranked designs and 3 IS trial mixes to the lab, with batch weights and an Excel pack.</span></li>
            <li><b>Learn</b><span>Log the cube and slump results, refit both models, and plan the next round.</span></li>
          </ol>
        </Reveal>

      </main>
      <Footer gh={GH} pf={PF} />
      <ScrollBarrow />
    </>
  );
}

function Bar({ v }: { v: number }) { return <i className="bar" style={{ width: `${v * 0.6}px` }} aria-hidden="true" />; }
