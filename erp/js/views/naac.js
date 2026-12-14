// NAAC & AQAR (IQAC). The seven NAAC criteria with their key metrics. Each metric is filled from the ERP where the data
// exists (students, staff, results, finance, library, research and the add-on registers), can be corrected by hand,
// carries its own proof files, and prints criterion by criterion as an AQAR / SSR-ready report.
// NAAC is moving to Binary and Maturity-Based Graded Levels accreditation: the metric list is editable, so the IQAC can
// add the metrics of the framework that applies to the college.
import { setDoc, getDoc, deleteDoc, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, isManager } from '../core.js?v=202612141025';
import { has, tabs, empty, csv, printDoc, rs, rr } from '../money.js?v=202612141025';
import { prepare, openData } from '../files.js?v=202612141025';
import { loadAcc, resultOf, CAY, fyNow, capOrOp, ayOf } from '../accdata.js?v=202612141025';
import { regOf } from '../reg.js?v=202612141025';
import { seesAcc } from './accred.js?v=202612141025';
import { KINDS } from './surveys.js?v=202612141025';

const canEdit = () => S.isSuper || isManager(S.me) || has('iqac');
let SV = [], A = null, R = {}, N = null, busy = false, key = '', tab = 'home', open = new Set(['1']), file = null, upFor = '';
const CRIT = [['1', 'Curricular aspects'], ['2', 'Teaching-learning and evaluation'], ['3', 'Research, innovations and extension'], ['4', 'Infrastructure and learning resources'], ['5', 'Student support and progression'], ['6', 'Governance, leadership and management'], ['7', 'Institutional values and best practices']];
const pc = (a, b) => (b ? Math.round(a / b * 1000) / 10 + '%' : '—');
const uniq = (L, k) => new Set(L.map(r => r[k]).filter(Boolean)).size;
const sum = (L, k) => L.reduce((t, r) => t + (+r[k] || 0), 0);
const inAy = (L, ay = CAY()) => L.filter(r => r.ay === ay);
const reload = async () => {
  if (busy) return; busy = true;
  try {
    const mods = ['activities', 'support', 'fdp', 'alumni', 'committees', 'infra', 'green', 'vac'];
    const [acc, nd, ...regs] = await Promise.all([loadAcc(), getDoc(D('naac', 'main')).catch(() => null), ...mods.map(regOf)]);
    try { SV = (await getDocs(C('surveys'))).docs.map(d => d.data()); } catch (_) { SV = []; }
    A = acc; N = nd && nd.exists() ? nd.data() : {}; R = Object.fromEntries(mods.map((m, i) => [m, regs[i]])); key = S.cid;
  } catch (x) { toast(errMsg(x), true); A = A || null; }
  busy = false; rr();
};
// metric: [id, criterion, title, compute() → [value, how it was worked out]]
function metrics() {
  const studs = A.students.filter(s => s.status !== 'left'), staff = (S.staff || []).filter(s => s.active !== false), pf = s => A.profiles[s.id] || {};
  const fac = staff.filter(s => ['faculty', 'hod', 'principal'].includes(s.level));
  const phd = fac.filter(s => /award/i.test(pf(s).phd || '') || /ph\.?d/i.test(pf(s).qualification || ''));
  const res = studs.map(s => resultOf(s.id, A.results)).filter(r => r.any), pass = res.filter(r => r.backlogs === 0).length;
  const intake = Object.values((A.cfg.intake || {})).reduce((t, p) => t + (+(p || {})[CAY()] || 0), 0);
  const firstYear = studs.filter(s => s.admYear === CAY() || ayOf(s.admDate || '') === CAY()).length;
  const pubs = (A.research || []).filter(r => r.state !== 'back'), jour = inAy(pubs.filter(r => r.type === 'jour'));
  const exp = A.vouchers.filter(v => v.type === 'expense' && v.status === 'approved' && v.fy === fyNow()), capx = exp.filter(v => capOrOp(v.head) === 'cap');
  const offers = A.tpapps.filter(a => a.offer), act = inAy(R.activities), sup = inAy(R.support), fdp = inAy(R.fdp), gr = inAy(R.green);
  const fb = A.fbsum.flatMap(f => f.rows || []).map(r => +r.all).filter(Boolean);
  const room = R.infra.filter(r => r.type === 'room'), lab = R.infra.filter(r => r.type === 'lab');
  const avgExp = fac.length ? Math.round(fac.reduce((t, s) => t + (+pf(s).experience || 0), 0) / fac.length * 10) / 10 : 0;
  return [
    ['1.2.1', '1', 'Value-added and certificate courses offered', () => [inAy(R.vac).length, 'Value-added courses this year (Curriculum add-on)']],
    ['1.2.2', '1', 'Students enrolled in value-added courses', () => [sum(inAy(R.vac), 'n'), 'Sum of students enrolled']],
    ['1.3.2', '1', 'Students doing internships or field projects', () => [uniq(act.filter(r => r.type === 'intern'), 'sid'), 'Student activities: internships this year']],
    ['1.4.1', '1', 'Feedback on the syllabus from stakeholders', () => { const L = SV.filter(x => /^cur_|exit|alumni|employer|parent/.test(x.kind) && ayOf(new Date(x.at || 0).toISOString().slice(0, 10)) === CAY()); return [L.length ? [...new Set(L.map(x => (KINDS[x.kind] || x.kind).replace('Curriculum feedback · ', '')))].join(', ') : '—', `${L.length} surveys this year, ${L.filter(x => x.atr).length} with action taken (Stakeholder surveys)`]; }],
    ['2.1.1', '2', 'Enrolment against sanctioned intake', () => [intake ? pc(firstYear, intake) : '—', `${firstYear} admitted this year of ${intake || '—'} sanctioned (Accreditation → Setup)`]],
    ['2.2.1', '2', 'Student–teacher ratio', () => [fac.length ? `${Math.round(studs.length / fac.length * 10) / 10} : 1` : '—', `${studs.length} students, ${fac.length} full-time teachers`]],
    ['2.4.1', '2', 'Full-time teachers', () => [fac.length, 'Active teaching staff']],
    ['2.4.2', '2', 'Teachers with a PhD', () => [`${phd.length} (${pc(phd.length, fac.length)})`, 'From staff profiles']],
    ['2.4.3', '2', 'Average teaching experience (years)', () => [avgExp || '—', 'From staff profiles']],
    ['2.6.3', '2', 'Pass percentage', () => [pc(pass, res.length), `${pass} of ${res.length} students with results passed without backlog`]],
    ['2.7.1', '2', 'Student satisfaction (feedback)', () => [fb.length ? (fb.reduce((a, b) => a + b, 0) / fb.length).toFixed(2) + ' / 5' : '—', 'Average of shared Student feedback']],
    ['3.1.1', '3', 'Research grants received', () => [rs(sum(inAy(pubs.filter(r => r.type === 'proj')), 'amount')), 'Research & development: funded projects this year']],
    ['3.3.1', '3', 'Research papers per teacher', () => [fac.length ? `${jour.length} (${(jour.length / fac.length).toFixed(2)} per teacher)` : jour.length, 'Journal papers this year']],
    ['3.3.2', '3', 'Books and chapters', () => [inAy(pubs.filter(r => ['book', 'chap'].includes(r.type))).length, 'Research & development']],
    ['3.4.3', '3', 'Extension and outreach programmes', () => [act.filter(r => r.type === 'nss').length + gr.filter(r => r.type === 'act').length, 'NSS / NCC / outreach and green drives this year']],
    ['3.5.1', '3', 'Collaborations and MoUs', () => [pubs.filter(r => r.type === 'mou').length, 'Research & development: MoUs']],
    ['4.1.1', '4', 'Classrooms and labs with ICT', () => [`${room.filter(r => r.ict && r.ict !== 'None').length} of ${room.length} rooms · ${lab.length} labs`, 'Infrastructure & labs']],
    ['4.1.2', '4', 'Spending on infrastructure (excluding salary)', () => { const t = exp.filter(v => v.head !== 'Salaries'); return [pc(sum(capx, 'amount'), sum(t, 'amount')), `${rs(sum(capx, 'amount'))} capital of ${rs(sum(t, 'amount'))} (Finance, ${fyNow()})`]; }],
    ['4.2.1', '4', 'Library holdings and spending', () => [`${A.books.length} titles · ${rs(sum(exp.filter(v => v.head === 'Library'), 'amount'))}`, 'Library and Finance']],
    ['4.4.1', '4', 'Maintenance spending', () => [rs(sum(inAy(R.infra.filter(r => r.type === 'maint')), 'amount')), 'Infrastructure & labs: maintenance this year']],
    ['5.1.1', '5', 'Students with scholarships or freeships', () => { const n = uniq(sup.filter(r => r.type === 'schol'), 'sid'); return [`${n} (${pc(n, studs.length)})`, 'Scholarships & student support']; }],
    ['5.1.2', '5', 'Capacity development and skills programmes', () => [sup.filter(r => r.type === 'prog').length, 'Support programmes this year']],
    ['5.1.3', '5', 'Competitive exam guidance and counselling', () => [sup.filter(r => r.type === 'prog' && /competitive|career/i.test(r.kind || '')).length, 'Coaching and counselling programmes']],
    ['5.2.1', '5', 'Placement of outgoing students', () => [uniq(offers.filter(a => (a.kind || 'job') === 'job'), 'sid'), 'Training & Placement: students with job offers']],
    ['5.2.2', '5', 'Progression to higher education', () => [sup.filter(r => r.type === 'higher').length, 'Scholarships & student support']],
    ['5.2.3', '5', 'Students qualifying in competitive exams', () => [sup.filter(r => r.type === 'exam' && r.result === 'Qualified').length, 'Scholarships & student support']],
    ['5.3.1', '5', 'Awards in sports and cultural activities', () => [act.filter(r => ['sport', 'cult', 'comp', 'award'].includes(r.type) && (['Winner', 'Runner-up', 'Third'].includes(r.pos) || r.type === 'award')).length, 'Student activities & achievements']],
    ['5.3.3', '5', 'Sports and cultural participation', () => [act.filter(r => ['sport', 'cult'].includes(r.type)).length, 'Student activities & achievements']],
    ['5.4.1', '5', 'Alumni contribution', () => [rs(sum(inAy(R.alumni.filter(r => r.type === 'give')), 'amount')), 'Alumni: contributions this year']],
    ['6.3.3', '6', 'Development programmes organised for staff', () => [fdp.filter(r => r.type === 'org').length, 'Staff development']],
    ['6.3.4', '6', 'Teachers attending development programmes', () => { const n = new Set(fdp.filter(r => r.type === 'att').map(r => r.uid)).size; return [`${n} (${pc(n, fac.length)})`, 'Staff development']; }],
    ['6.5.1', '6', 'IQAC meetings held', () => [inAy(R.committees.filter(r => r.type === 'meet' && /iqac/i.test(r.title || ''))).length, 'Committees & meetings']],
    ['7.1.1', '7', 'Gender equity programmes', () => [gr.filter(r => r.type === 'gender').length, 'Green campus & SDG']],
    ['7.1.2', '7', 'Energy, water and waste measures', () => [gr.filter(r => r.type === 'energy').length, 'Green campus & SDG']],
    ['7.1.6', '7', 'Green, energy and environment audits', () => [R.green.filter(r => r.type === 'audit').length, 'Green campus & SDG']],
    ...((N.custom || []).map(c => [c.id, c.c, c.t, () => ['—', 'Added by the IQAC']]))
  ];
}
const NARR = { 1: 'How the curriculum is planned, delivered and reviewed', 2: 'Teaching methods, mentoring, evaluation reforms', 3: 'Research culture, innovation ecosystem, extension work', 4: 'Facilities, ICT, library, upkeep', 5: 'Student support, placements, student council, alumni', 6: 'Vision, strategy, e-governance, IQAC initiatives', 7: 'Best practices (two) and institutional distinctiveness' };
const valOf = (m, v) => { const o = (N.ov || {})[m[0]]; return o !== undefined && o !== '' ? o : v; };
export default {
  render(el) {
    if (!seesAcc()) { el.innerHTML = empty('NAAC & AQAR is for the college admin, the principal and the IQAC coordinator.'); return; }
    if (!A || key !== S.cid) { el.innerHTML = '<p class="mut">Gathering data from every module…</p>'; reload(); return; }
    const M = metrics().map(m => { let v = '—', how = ''; try { [v, how] = m[3](); } catch (_) {} return { id: m[0], c: m[1], t: m[2], v: valOf(m, v), auto: v, how, ov: (N.ov || {})[m[0]] !== undefined && (N.ov || {})[m[0]] !== '', ev: (N.ev || {})[m[0]] || [] }; });
    const done = c => { const L = M.filter(m => m.c === c); return L.length ? Math.round(L.filter(m => (m.v !== '—' && m.v !== 0 && m.v !== '0') || m.ev.length).length / L.length * 100) : 0; };
    const all = Math.round(CRIT.reduce((t, [c]) => t + done(c), 0) / CRIT.length), ce = canEdit();
    el.innerHTML = `<div class="vhead"><div><h1>NAAC &amp; AQAR</h1><p class="mut">The seven NAAC criteria, filled from the ERP. Correct any figure, attach proof to each metric, and print the AQAR.</p></div>
      <div class="acts"><button data-nc="reload">Refresh data</button><button data-nc="csv">Download CSV</button><button class="pri" data-nc="print">Print AQAR</button></div></div>
      ${tabs([['home', 'Overview'], ['crit', 'Criteria and metrics'], ['setup', 'Settings']], tab, 'data-ntab')}
      ${tab === 'home' ? `<div class="card tphero"><div class="tpring" style="--p:${all};--s:96px"><b>${all}</b><span>Ready</span></div><div><h2 style="margin:0">How complete the NAAC data is</h2><p class="mut">A metric counts as ready when it has a figure from the ERP, a corrected figure, or proof attached. NAAC is moving to Binary and Maturity-Based Graded Levels accreditation; add any metric your framework needs under Settings.</p></div></div>
          <div class="card"><table class="staff"><thead><tr><th>Criterion</th><th>Metrics</th><th>Ready</th></tr></thead><tbody>${CRIT.map(([c, n]) => `<tr><td><b>${c}.</b> ${esc(n)}</td><td>${M.filter(m => m.c === c).length}</td><td><span class="accbar"><i style="width:${done(c)}%" class="${done(c) >= 90 ? 'ok' : done(c) >= 50 ? 'mid' : 'low'}"></i></span> ${done(c)}%</td></tr>`).join('')}</tbody></table></div>`
      : tab === 'crit' ? CRIT.map(([c, n]) => `<details class="card acccrit" data-nc-c="${c}"${open.has(c) ? ' open' : ''}><summary><b>Criterion ${c}</b> ${esc(n)} <span class="sm mut">${done(c)}% ready</span></summary>
          <div class="scroll"><table class="staff acc"><thead><tr><th>Metric</th><th>Figure</th><th>Worked out from</th><th>Proof</th></tr></thead><tbody>${M.filter(m => m.c === c).map(m => `<tr><td><b>${esc(m.id)}</b> ${esc(m.t)}</td>
            <td>${ce ? `<input class="ncov" data-m="${esc(m.id)}" value="${esc(m.ov ? m.v : '')}" placeholder="${esc(String(m.auto))}" style="max-width:170px">${m.ov ? ' <span class="sm" title="Corrected by hand">●</span>' : ''}` : esc(String(m.v))}</td>
            <td class="sm mut">${esc(m.how)}</td><td>${m.ev.map((f, i) => `<button class="link sm" data-nev="${esc(m.id)}|${i}">${esc(f.name.slice(0, 24))}</button>${ce ? `<button class="link sm" data-ndel="${esc(m.id)}|${i}" aria-label="Remove">×</button>` : ''}`).join('<br>')}${ce ? `<br><label class="link sm up">+ Proof<input type="file" class="ncfile" data-m="${esc(m.id)}" accept="image/*,application/pdf" hidden></label>` : ''}</td></tr>`).join('')}</tbody></table></div>
          <div class="accnarr"><label>${esc(NARR[c])}</label>${ce ? `<textarea data-nnarr="${c}" rows="4">${esc((N.narr || {})[c] || '')}</textarea>` : `<p>${esc((N.narr || {})[c] || '—')}</p>`}</div>
          ${ce ? '<div class="acts"><button class="pri" data-nc="save">Save figures and text</button></div>' : ''}</details>`).join('')
      : `<div class="card"><h3>Metrics you add</h3><p class="sm mut">For any metric the current NAAC framework asks for that is not listed. Fill its figure and proof under Criteria.</p>
          <table class="staff"><tbody>${(N.custom || []).map((m, i) => `<tr><td><b>${esc(m.id)}</b></td><td>Criterion ${esc(m.c)}</td><td>${esc(m.t)}</td><td>${ce ? `<button class="link sm" data-nc="delc:${i}">Remove</button>` : ''}</td></tr>`).join('') || '<tr><td class="mut">None yet.</td></tr>'}</tbody></table>
          ${ce ? `<form id="ncAdd" class="row" style="flex-wrap:wrap;margin-top:10px"><input name="id" required maxlength="12" placeholder="Metric no., e.g. 3.6.1" style="max-width:170px"><select name="c">${CRIT.map(([c, n]) => `<option value="${c}">${c}. ${esc(n)}</option>`).join('')}</select><input name="t" required maxlength="160" placeholder="What it measures" style="flex:1;min-width:220px"><button class="pri">Add metric</button></form>` : ''}</div>`}`;
  }
};
const saveN = async patch => { await setDoc(D('naac', 'main'), { ...patch, at: Date.now(), by: S.uid }, { merge: true }); Object.assign(N, patch); };
function report() {
  const M = metrics().map(m => { let v = '—', how = ''; try { [v, how] = m[3](); } catch (_) {} return { id: m[0], c: m[1], t: m[2], v: valOf(m, v), how, ev: (N.ev || {})[m[0]] || [] }; }), col = S.college || {};
  printDoc(`NAAC AQAR ${CAY()}`, `<h2>Annual Quality Assurance Report · ${esc(CAY())}</h2><p class="muted">${esc(col.name || '')} · prepared from the ERP by the IQAC. Figures marked • were corrected by hand.</p>
    ${CRIT.map(([c, n]) => `<h3>Criterion ${c}: ${esc(n)}</h3><table><thead><tr><th>Metric</th><th>Figure</th><th>Source</th><th>Proof attached</th></tr></thead><tbody>${M.filter(m => m.c === c).map(m => `<tr><td><b>${esc(m.id)}</b> ${esc(m.t)}</td><td>${esc(String(m.v))}${(N.ov || {})[m.id] ? ' •' : ''}</td><td class="muted">${esc(m.how)}</td><td>${m.ev.length ? esc(m.ev.map(f => f.name).join(', ')) : '—'}</td></tr>`).join('')}</tbody></table>
      ${(N.narr || {})[c] ? `<p><b>${esc(NARR[c])}</b></p><p>${esc(N.narr[c]).replace(/\n/g, '<br>')}</p>` : ''}`).join('')}
    <div class="sig"><div>IQAC coordinator</div><div>Principal / Director</div></div>`);
}
document.addEventListener('click', async e => {
  if (S.view !== 'naac') return; const t = e.target.closest('[data-ntab]'); if (t) { tab = t.dataset.ntab; rr(); return; }
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.nev) { const [m, i] = b.dataset.nev.split('|'), f = ((N.ev || {})[m] || [])[+i]; if (!f) return; const s = await getDoc(D('regfiles', f.id)); if (s.exists()) openData(s.data().data, s.data().name); return; }
    if (b.dataset.ndel) { const [m, i] = b.dataset.ndel.split('|'), L = [...((N.ev || {})[m] || [])], f = L.splice(+i, 1)[0]; await saveN({ ev: { ...(N.ev || {}), [m]: L } }); try { await deleteDoc(D('regfiles', f.id)); } catch (_) {} rr(); return; }
    const [a, x] = (b.dataset.nc || '').split(':');
    if (a === 'reload') { A = null; rr(); }
    if (a === 'print') report();
    if (a === 'csv') { const M = metrics(); csv(`NAAC-metrics-${CAY()}.csv`, [['Criterion', 'Metric', 'Title', 'Figure', 'Source', 'Proof files'], ...M.map(m => { let v = '—', how = ''; try { [v, how] = m[3](); } catch (_) {} return [m[1], m[0], m[2], valOf(m, v), how, ((N.ev || {})[m[0]] || []).map(f => f.name).join('; ')]; })]); }
    if (a === 'save') { const ov = { ...(N.ov || {}) }, narr = { ...(N.narr || {}) }; document.querySelectorAll('.ncov').forEach(i => { ov[i.dataset.m] = i.value.trim().slice(0, 120); }); document.querySelectorAll('[data-nnarr]').forEach(t => { narr[t.dataset.nnarr] = t.value.slice(0, 6000); }); await saveN({ ov, narr }); toast('Saved.'); rr(); }
    if (a === 'delc') { const L = [...(N.custom || [])]; L.splice(+x, 1); await saveN({ custom: L }); rr(); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('[data-nc-c]'); if (d && S.view === 'naac') { if (d.open) open.add(d.dataset.ncC); else open.delete(d.dataset.ncC); } }, true);
document.addEventListener('change', async e => {
  if (S.view !== 'naac' || !e.target.classList.contains('ncfile') || !e.target.files[0]) return;
  const m = e.target.dataset.m;
  try { const f = await prepare(e.target.files[0]), id = 'naac_' + m.replace(/[^0-9a-z]/gi, '') + '_' + Date.now().toString(36);
    await setDoc(D('regfiles', id), { ...f, uid: S.uid, mod: 'naac', at: Date.now() });
    await saveN({ ev: { ...(N.ev || {}), [m]: [...((N.ev || {})[m] || []), { id, name: f.name }] } }); toast('Proof attached.'); rr();
  } catch (x) { toast(x.message || errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'naac' || e.target.id !== 'ncAdd') return; e.preventDefault(); const f = e.target;
  try { await saveN({ custom: [...(N.custom || []), { id: f.id.value.trim(), c: f.c.value, t: f.t.value.trim() }] }); toast('Metric added. Fill it under Criteria.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
