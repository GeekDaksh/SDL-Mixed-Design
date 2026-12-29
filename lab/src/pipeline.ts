// @ts-nocheck
/* Ported unchanged from docs/index.html: the page computes nothing, it sends the order to the pipeline API and shows the answer. */
export function initPipeline() {

const API = (window.PRAMANA_API || document.documentElement.dataset.api || '').replace(/\/$/, '');
if (!document.getElementById('order')) return;
const $ = id => document.getElementById(id);
const runBtn = $('o-run'), status = $('o-status'), out = $('result'), famSel = $('o-fam');
const slump = $('o-slump'), slumpv = $('o-slumpv');
slump.addEventListener('input', () => slumpv.textContent = slump.value + ' mm');
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]);
const f1 = (v, d = 1) => v == null ? '–' : Number(v).toFixed(d);
const pct = v => v == null ? '–' : Math.round(v * 100) + '%';
let FAMS = [], connecting = null;

async function call(path, body) {
  const r = await fetch(API + path, body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {});
  const j = await r.json(); if (!r.ok) throw new Error(j.reason || r.status); return j;
}
const setOrder = f => {
  $('o-grade').value = f.grade; showTarget(); slump.value = f.target_slump_mm; slumpv.textContent = f.target_slump_mm + ' mm';
  document.querySelector(`input[name=exp][value=${f.exposure}]`).checked = true;
  document.querySelector(`input[name=use][value=${f.use}]`).checked = true;
  document.querySelector(`input[name=pump][value="${f.pumped ? 1 : 0}"]`).checked = true;
};
const famNote = f => $('o-famnote').textContent =
  `${f.cement_type} cement with ${f.scms.join(', ') || 'no SCM'}, ${f.msa_mm} mm aggregate, sand ${f.sand_passing_600um}% passing 600 µm. ${f.n_batches} plant batches. Own order: ${f.grade}, ${f.target_slump_mm} mm, ${f.exposure.toLowerCase().replace('_', ' ')}, ${f.use}.`;

function connect() {
  if (connecting) return connecting;
  connecting = (async () => {
    if (!API) { status.textContent = 'This copy of the page has no pipeline server configured.'; runBtn.textContent = 'Pipeline unavailable'; return; }
    try {
      FAMS = await call('/api/families');
      famSel.innerHTML = FAMS.map((f, i) => `<option value="${i}">${f.family} (${f.grade}, ${f.n_batches} batches)</option>`).join('');
      const m30 = Math.max(0, FAMS.findIndex(f => f.grade === 'M30')); famSel.value = m30; famNote(FAMS[m30]);
      famSel.disabled = false; runBtn.disabled = false; runBtn.textContent = 'Run the pipeline';
      status.textContent = 'Connected. All 16 IS code sources were hash-verified when the server started.';
      showTarget();
    } catch (e) {
      connecting = null;
      status.textContent = 'Could not reach the pipeline server. Try again in a minute.'; runBtn.textContent = 'Retry'; runBtn.disabled = false; runBtn.dataset.retry = '1';
    }
  })();
  return connecting;
}
new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { connect(); o.disconnect(); } }, {rootMargin: '1500px'}).observe($('design'));
famSel.addEventListener('change', () => famNote(FAMS[+famSel.value]));
/* target mean strength: asked from is_rules.target_mean_strength on the server, never computed here */
async function showTarget() {
  const g = $('o-grade').value, el = $('o-tmean');
  try {
    const t = await call('/api/target?grade=' + encodeURIComponent(g));
    if ($('o-grade').value !== g) return;
    el.innerHTML = `Target mean strength <b>${f1(t.target_mean, 2)} MPa</b><br>Derived from ${esc(g)} by IS 10262 cl 4.2: the larger of f<sub>ck</sub> + 1.65 S = ${f1(t.fck_plus_1_65S, 2)} and f<sub>ck</sub> + X = ${f1(t.fck_plus_X, 2)}, with S = ${f1(t.S, 1)} MPa (${esc(t.S_basis)}).`;
  } catch (e) { el.textContent = 'Target strength is derived from the grade by the IS rule layer (IS 10262 cl 4.2).'; }
}
$('o-grade').addEventListener('change', showTarget);
$('o-own').addEventListener('click', () => { const f = FAMS[+famSel.value]; if (f) setOrder(f); });

const val = n => document.querySelector(`input[name="${n}"]:checked`).value;
$('order').addEventListener('submit', async e => {
  e.preventDefault();
  if (runBtn.dataset.retry) { delete runBtn.dataset.retry; runBtn.disabled = true; runBtn.textContent = 'Connecting…'; return connect(); }
  const f = FAMS[+famSel.value]; if (!f) return;
  const body = {family: f.family, grade: $('o-grade').value, slump: +slump.value, exposure: val('exp'), use: val('use'), pumped: val('pump') === '1'};
  runBtn.disabled = true; runBtn.textContent = 'Running the pipeline…'; status.textContent = 'Screening every legal mix and scoring it with the trained models.';
  const stop = running();
  try { const P = await call('/api/design', body); stop(); render(P, body); status.textContent = `Pipeline finished in ${P.seconds ?? '?'} s.`; }
  catch (err) { stop(); out.innerHTML = `<div class="rhead"><div class="big none">Pipeline error<small>${esc(err.message)}</small></div></div>`; status.textContent = 'The pipeline returned an error.'; }
  runBtn.disabled = false; runBtn.textContent = 'Run the pipeline';
});

/* While the request is out: a turning drum and the pipeline's stages in order.
   Purely a waiting display. The stage marks advance on a timer, not on server progress, and no number is shown. */
const STAGES = ['IS rule layer: limits for grade, exposure and use', 'IS 10262 design engine: candidate mixes',
  'Legal screen: drop every mix that breaks a clause', 'Trained models: strength and slump for each survivor',
  'Lab package: rank, pick trials, write batch weights'];
function running() {
  out.innerHTML = `<div class="running" role="status">
    <svg viewBox="0 0 220 140" aria-hidden="true">
      <rect x="20" y="120" width="180" height="4" rx="2" fill="#CBBFA9"/>
      <path d="M60 118 L76 92 M160 118 L144 92" stroke="#8A7A62" stroke-width="5" stroke-linecap="round"/>
      <g class="drum"><ellipse cx="110" cy="70" rx="58" ry="44" fill="#EFE6D6"/>
        <path d="M70 46 Q110 70 150 46 M62 74 Q110 98 158 74 M74 100 Q110 116 146 100" stroke="#8A7A62" stroke-width="5" fill="none"/>
        <circle cx="110" cy="70" r="9" fill="#F2C12E"/></g>
      <circle class="wheel" cx="44" cy="120" r="10" fill="#FFF8EA" stroke="#8A7A62" stroke-width="3"/>
      <circle class="wheel" cx="176" cy="120" r="10" fill="#FFF8EA" stroke="#8A7A62" stroke-width="3"/>
    </svg>
    <ol>${STAGES.map(t => `<li>${t}</li>`).join('')}</ol>
    <span class="elapsed">0 s</span></div>`;
  const li = [...out.querySelectorAll('.running li')], el = out.querySelector('.elapsed'), t0 = Date.now();
  let i = 0; li[0].classList.add('on');
  const step = setInterval(() => { if (i < li.length - 1) { li[i].classList.replace('on', 'done'); li[++i].classList.add('on'); } }, 2600);
  const tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); el.textContent = s > 20 ? `${s} s. The free server may be waking up.` : `${s} s`; }, 1000);
  if (window.innerWidth < 980) out.scrollIntoView({behavior: 'smooth', block: 'start'});
  return () => { clearInterval(step); clearInterval(tick); };
}

/* ---------- show the pipeline's output ---------- */
const ICON = {cement_kg_m3: ['i-bag', 'Cement', 50, 'bags of 50 kg'], flyash_kg_m3: ['i-ash', 'Fly ash', 50, 'bags of 50 kg'],
  fine_agg_kg_m3: ['i-barrow-sand', 'Crushed sand', null, ''], coarse_agg_kg_m3: ['i-barrow-agg', '20 mm aggregate', null, ''],
  water_kg_m3: ['i-bucket', 'Water', null, ''], admixture_kg_m3: ['i-can', 'Superplasticiser (PCE)', null, '']};
function siteList(d) {
  return Object.entries(ICON).map(([k, [id, name, per, unit]]) => {
    const kg = d[k]; if (!kg) return '';
    const bags = per ? ` <i>= ${(kg / per).toFixed(1)} ${unit}</i>` : '';
    const n = per ? kg / per : 1, w = id.startsWith('i-barrow') ? 64 : 34;
    let ic = ''; for (let i = 0; i < Math.min(Math.ceil(n), 12); i++) ic += `<svg width="${w}" height="42"${i >= Math.floor(n) ? ' class="part"' : ''}><use href="#${id}"/></svg>`;
    return `<div class="item"><div class="what"><b>${f1(kg, k === 'admixture_kg_m3' ? 2 : 1)} <small>kg</small></b><span>${name} per m³${bags}</span></div><div class="icons">${ic}</div></div>`;
  }).join('');
}
const table = (rows, cols) => `<div class="tscroll"><table class="batch"><thead><tr>${cols.map(c => `<th${c[2] ? ' style="text-align:right"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>
  ${rows.map(r => `<tr>${cols.map(c => `<td${c[2] ? ' class="n"' : ''}>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function predCards(d) {
  return `<div class="preds">
    <div class="pcard ${d.P_strength >= 0.9 ? 'ok' : 'no'}"><span class="lbl">Predicted 28-day strength</span><b>${f1(d.fc_pred)} <small>MPa</small></b>
      <span class="sub">Target mean ${f1(d.target_mean, 2)} MPa. Model sd ${f1(d.fc_sd, 2)} MPa.</span>
      <span class="prob">Chance of reaching the target mean <b>${pct(d.P_strength)}</b> <i>needs 90%</i></span></div>
    <div class="pcard ${d.P_slump >= 0.8 ? 'ok' : 'no'}"><span class="lbl">Predicted slump</span><b>${f1(d.slump_pred, 0)} <small>mm</small></b>
      <span class="sub">90% range ${f1(d.slump_lo90, 0)} to ${f1(d.slump_hi90, 0)} mm. Model sd ${f1(d.slump_sd, 1)} mm.</span>
      <span class="prob">Chance of holding the slump band <b>${pct(d.P_slump)}</b> <i>needs 80%</i></span></div>
  </div>`;
}
function render(P, body) {
  if (P.status === 'REFUSED AT LAYER 0' || P.status === 'ERROR') {
    out.innerHTML = `<div class="rhead"><div class="big none">${esc(P.status)}<small>${esc(P.reason)}</small></div></div>`; return;
  }
  const D = P.designs || [], T = P.trials || [], B = P.batches || [], E = P.explore || [], ach = (P.serve_meta || {}).achievability || {};
  const supplied = D.length > 0, top = supplied ? D[0] : T[0];
  out.innerHTML = `
    <div class="rhead"><div class="big ${supplied ? '' : 'none'}">${esc(P.status)}<small>${body.grade}, ${body.slump} mm, ${body.exposure.toLowerCase().replace('_', ' ')}, ${body.use}${P.used_plant_order ? ' (the plant’s own order)' : ''}. ${supplied ? `${D.length} supply designs.` : 'No supply design: the pipeline returns IS 10262 learning trials instead.'}</small></div></div>
    <div class="pnotes">${(P.notes || []).map(n => `<p>${esc(n)}</p>`).join('')}${ach.message ? `<p><b>Slump band check:</b> ${esc(ach.message)}</p>` : ''}</div>
    ${top ? `<h3 class="subh">${supplied ? 'Design 1' : 'Trial 1'}: predicted results</h3>${predCards(top)}
    <h3 class="subh">${supplied ? 'Design 1' : 'Trial 1'}, per m³</h3><div class="sitelist">${siteList(top)}</div>` : ''}
    ${supplied ? `<h3 class="subh">Supply designs</h3>${table(D, [
      ['#', r => r.design_rank], ['Cement', r => f1(r.cement_kg_m3)], ['Fly ash', r => f1(r.flyash_kg_m3)], ['Water', r => f1(r.water_kg_m3)],
      ['PCE %', r => f1(r.sp_pct_binder, 3)], ['w/c', r => f1(r.wc_counted, 3)], ['Strength', r => f1(r.fc_pred)], ['P strength', r => pct(r.P_strength)],
      ['Slump', r => f1(r.slump_pred, 0)], ['P slump', r => pct(r.P_slump)], ['Pareto', r => r.on_pareto_front ? 'yes' : ''],
      ['₹/m³', r => Math.round(r.cost_inr_m3).toLocaleString('en-IN'), 1], ['kg CO₂e', r => f1(r.carbon_kg_m3), 1]])}` : ''}
    ${T.length ? `<h3 class="subh">IS 10262 cl 5.8 trial mixes</h3>${table(T, [
      ['Trial', r => r.trial_no], ['Cement', r => f1(r.cement_kg_m3)], ['Fly ash', r => f1(r.flyash_kg_m3)], ['Water', r => f1(r.water_kg_m3)],
      ['PCE', r => f1(r.admixture_kg_m3, 2)], ['w/b', r => f1(r.wb_ratio, 3)], ['Strength', r => f1(r.fc_pred)], ['Slump', r => f1(r.slump_pred, 0)], ['Note', r => esc(r.trial_note)]])}` : ''}
    ${B.length ? `<h3 class="subh">Lab batch sheet, ${f1(B[0].batch_m3, 3)} m³ per trial</h3>${table(B, [
      ['Trial', r => r.trial_no], ['Material', r => esc(r.material)], ['Design kg/m³', r => f1(r.design_ssd_kg_m3, 2), 1], ['Weigh out, kg', r => f1(r.batch_kg, 3), 1]])}
      <p class="note">Weigh-out amounts are corrected for the plant's sand moisture (${f1(B[0].sand_moisture_pct_used, 2)}%) and coarse aggregate moisture (${f1(B[0].ca_moisture_pct_used, 2)}%).</p>` : ''}
    ${E.length ? `<h3 class="subh">Optional exploration proposals</h3>${table(E, [
      ['Binder', r => f1(r.dv_binder_kg_m3, 0)], ['Fly ash share', r => pct(r.dv_flyash_frac)], ['PCE %', r => f1(r.dv_sp_pct_binder, 3)],
      ['Water', r => f1(r.water_kg_m3)], ['Slump', r => f1(r.slump_pred, 0)], ['Strength', r => f1(r.fc_pred)], ['Inside training data', r => r.inside_training_range ? 'yes' : 'no'], ['Note', r => esc(r.note)]])}
      <p class="note">Exploration proposals sit where the models know least. They need an engineer's review before anyone casts them.</p>` : ''}
    <p class="note">Every row is computationally compliant and nothing more. None of these mixes has been cast.</p>`;
  out.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
}

/* ---------- "Can it hold the slump?": the pipeline's own screen() at the chosen tolerance and confidence ---------- */
const tol = $('tol'), conf = $('conf'), svg = $('band');
let pending = null;
async function achievability() {
  $('tolv').textContent = `±${tol.value} mm`; $('confv').textContent = `${conf.value}%`;
  if (!API || !FAMS.length) { $('explain').textContent = 'Waiting for the pipeline server…'; return; }
  const req = {tolerance_mm: +tol.value, confidence: +conf.value / 100}; pending = req;
  $('explain').textContent = 'Asking the pipeline…';
  try {
    const a = await call('/api/achievability', req); if (pending !== req) return;
    const v = $('verdict'); v.textContent = a.achievable ? 'Can promise it' : "Can't promise it"; v.className = 'verdict ' + (a.achievable ? 'yes' : 'no');
    $('explain').textContent = a.message;
    drawBand(a);
  } catch (e) { $('explain').textContent = 'Could not reach the pipeline server.'; }
}
function drawBand(a) {
  const T = a.tolerance_mm, hw = a.half_width_mm, bias = a.out_of_group_bias_mm, mid = a.best_predicted_mm ?? a.target_slump_mm, t = a.target_slump_mm;
  const x = mm => 30 + (mm - 50) / (190 - 50) * 580;
  svg.innerHTML = `
    <rect x="${x(t - T)}" y="40" width="${x(t + T) - x(t - T)}" height="120" fill="none" stroke="#B8860B" stroke-width="2" stroke-dasharray="6 5"/>
    <text x="${x(t - T)}" y="30">allowed window ±${T} mm</text>
    <rect x="${x(mid - hw)}" y="70" width="${x(mid + hw) - x(mid - hw)}" height="34" fill="${a.achievable ? '#E8B21C' : '#D9482F'}" opacity=".9"/>
    <text x="${x(mid - hw)}" y="122">closest design, ±${hw.toFixed(1)} mm at ${Math.round(a.confidence * 100)}%</text>
    <text x="${x(mid - hw)}" y="180">an unseen mix family can shift it a further ${bias.toFixed(1)} mm</text>
    <line x1="${x(t)}" x2="${x(t)}" y1="36" y2="150" stroke="#1F1B16" stroke-width="2"/>
    <line x1="30" x2="610" y1="192" y2="192" stroke="#8A7A62"/>
    ${[60, 80, 100, 120, 140, 160, 180].map(m => `<text x="${x(m)}" y="212" text-anchor="middle">${m}</text>`).join('')}
    <text x="610" y="228" text-anchor="end">slump, mm</text>`;
}
tol.addEventListener('input', () => $('tolv').textContent = `±${tol.value} mm`);
conf.addEventListener('input', () => $('confv').textContent = `${conf.value}%`);
tol.addEventListener('change', achievability); conf.addEventListener('change', achievability);
new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { const go = () => FAMS.length ? achievability() : setTimeout(go, 1500); connect().then(go); o.disconnect(); } }, {rootMargin: '600px'}).observe($('promise'));

}
