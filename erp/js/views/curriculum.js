// Curriculum & teaching plan. Each teacher writes the units of their subjects and plans the lectures; ticking a lecture
// as taught keeps syllabus coverage up to date. HODs, deans and the IQAC see coverage and teaching methods across the
// college (NBA Criterion 4, NAAC Criterion 1–2). Data: colleges/{cid}/cplan/{classId}_{sub}.
import { getDocs, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isApprover, isHod, isManager } from '../core.js?v=202612141014';
import { has, tabs, empty, csv, printDoc, rr } from '../money.js?v=202612141014';
import { className } from '../academics.js?v=202612141014';

const METHODS = ['Lecture', 'Case study', 'Group discussion', 'Presentation', 'Flipped class', 'Project work', 'Field visit', 'Video / ICT', 'Role play', 'Quiz / game', 'Guest session', 'Lab / practical'];
const lead = () => S.isSuper || isManager(S.me) || isApprover(S.me) || isHod(S.me) || has('iqac') || has('dean');
let P = null, key = '', busy = false, sel = '', tab = '';
const cid = (c, s) => `${c}_${s}`;
const mine = () => (S.classes || []).flatMap(c => (c.subjects || []).filter(s => s.code && (s.faculty === S.uid)).map(s => ({ c, s, id: cid(c.id, s.code) })));
const allC = () => (S.classes || []).flatMap(c => (c.subjects || []).filter(s => s.code).map(s => ({ c, s, id: cid(c.id, s.code) })));
const reload = async () => { if (busy) return; busy = true; try { P = Object.fromEntries((await getDocs(C('cplan'))).docs.map(d => [d.id, d.data()])); key = S.cid; } catch (x) { P = {}; toast(errMsg(x), true); } busy = false; rr(); };
export const coverage = p => { const L = (p && p.plan) || []; const d = L.filter(x => x.done).length; return { planned: L.length, done: d, pct: L.length ? Math.round(d / L.length * 100) : 0, hrs: L.filter(x => x.done).length, methods: new Set(L.filter(x => x.done).map(x => x.m).filter(Boolean)) }; };
function editor(x) {
  const p = P[x.id] || {}, units = p.units && p.units.length ? p.units : ['', '', '', '', ''], plan = p.plan || [], cv = coverage(p);
  return `<form class="card" id="cpForm" data-id="${esc(x.id)}"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(x.s.code)} · ${esc(x.s.name || '')}</h2><span class="sm mut">${esc(className(x.c))}</span></div>
    <h3>1. Units of the syllabus</h3><div id="cpUnits">${units.map((u, i) => `<div class="obeco"><b>U${i + 1}</b><input name="unit" value="${esc(u)}" maxlength="200" placeholder="Unit ${i + 1} title"></div>`).join('')}</div>
    <button type="button" class="link sm" data-cp="unit">+ Add a unit</button>
    <h3>2. Lecture plan <span class="sm mut">${cv.done} of ${cv.planned} taught · ${cv.pct}% covered</span></h3>
    <div class="scroll"><table class="staff cpt"><thead><tr><th>#</th><th>Planned on</th><th>Unit</th><th>Topic</th><th>Method</th><th>Taught on</th></tr></thead><tbody id="cpRows">${plan.map((r, i) => row(r, i, units)).join('')}</tbody></table></div>
    <div class="row"><button type="button" data-cp="row">+ Add a lecture</button><button type="button" data-cp="rows10">+ Add 10 lectures</button></div>
    <div class="save"><button class="pri">Save plan</button><span class="sm mut">Tick “Taught on” the day you take the class: coverage updates for your HOD and the IQAC.</span></div></form>`;
}
const row = (r, i, units) => `<tr><td>${i + 1}</td><td><input type="date" name="pd" value="${esc(r.d || '')}"></td><td><select name="pu">${units.map((u, j) => `<option value="${j}"${+r.u === j ? ' selected' : ''}>U${j + 1}</option>`).join('')}</select></td>
  <td><input name="pt" value="${esc(r.t || '')}" maxlength="200" placeholder="Topic"></td><td><select name="pm">${METHODS.map(m => `<option${(r.m || 'Lecture') === m ? ' selected' : ''}>${m}</option>`).join('')}</select></td><td><input type="date" name="pdone" value="${esc(r.done || '')}" max="${today()}"></td></tr>`;
function overview() {
  const L = allC().map(x => ({ x, cv: coverage(P[x.id]) }));
  const avg = L.length ? Math.round(L.reduce((t, r) => t + r.cv.pct, 0) / L.length) : 0, meth = new Set(L.flatMap(r => [...r.cv.methods]));
  return `<div class="tpk"><div class="card"><b>${avg}%</b><span>Average syllabus coverage</span></div><div class="card"><b>${L.filter(r => r.cv.planned).length} / ${L.length}</b><span>Subjects with a lecture plan</span></div><div class="card"><b>${L.filter(r => r.cv.pct >= 100).length}</b><span>Subjects fully covered</span></div><div class="card"><b>${meth.size}</b><span>Teaching methods in use</span></div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Class</th><th>Subject</th><th>Faculty</th><th>Units</th><th>Lectures planned</th><th>Taught</th><th>Coverage</th><th>Methods beyond lecture</th></tr></thead><tbody>
    ${L.map(({ x, cv }) => `<tr><td>${esc(className(x.c))}</td><td>${esc(x.s.code)} ${esc(x.s.name || '')}</td><td>${esc(((S.staff || []).find(s => s.id === x.s.faculty) || {}).name || '—')}</td><td>${((P[x.id] || {}).units || []).filter(Boolean).length || '—'}</td><td>${cv.planned || '—'}</td><td>${cv.done}</td>
      <td><span class="accbar"><i style="width:${cv.pct}%" class="${cv.pct >= 90 ? 'ok' : cv.pct >= 50 ? 'mid' : 'low'}"></i></span> ${cv.pct}%</td><td class="sm">${esc([...cv.methods].filter(m => m !== 'Lecture').join(', ') || '—')}</td></tr>`).join('')}</tbody></table></div>`;
}
export default {
  render(el) {
    if (!P || key !== S.cid) { el.innerHTML = '<p class="mut">Loading plans…</p>'; reload(); return; }
    const M = mine(), L = lead();
    if (!M.length && !L) { el.innerHTML = empty('No subjects are assigned to you yet.'); return; }
    if (!tab) tab = M.length ? 'mine' : 'all';
    if (M.length && (!sel || !M.some(x => x.id === sel))) sel = M[0].id;
    el.innerHTML = `<div class="vhead"><div><h1>Curriculum &amp; teaching plan</h1><p class="mut">Units, lecture plan and coverage for each subject. Value-added courses are on their own page.</p></div>
      <div class="acts">${L ? '<button data-cp="csv">Download CSV</button><button data-cp="print">Print coverage</button>' : ''}</div></div>
      ${L && M.length ? tabs([['mine', 'My subjects'], ['all', 'All subjects']], tab, 'data-cptab') : ''}
      ${tab === 'all' && L ? overview() : `<div class="obecards">${M.map(x => { const cv = coverage(P[x.id]); return `<button class="card obec${x.id === sel ? ' on' : ''}" data-cps="${esc(x.id)}"><b>${esc(x.s.code)} · ${esc(x.s.name || '')}</b><span class="sm mut">${esc(className(x.c))}</span><span class="sm">${cv.planned ? cv.pct + '% covered' : 'No plan yet'}</span></button>`; }).join('')}</div>${M.length ? editor(M.find(x => x.id === sel)) : ''}`}`;
  }
};
document.addEventListener('click', e => {
  if (S.view !== 'curriculum') return; const t = e.target.closest('[data-cptab]'); if (t) { tab = t.dataset.cptab; rr(); return; }
  const s = e.target.closest('[data-cps]'); if (s) { sel = s.dataset.cps; rr(); return; }
  const b = e.target.closest('[data-cp]'); if (!b) return; const a = b.dataset.cp, f = document.getElementById('cpForm');
  if (a === 'unit' && f) { const n = f.querySelectorAll('[name=unit]').length; f.querySelector('#cpUnits').insertAdjacentHTML('beforeend', `<div class="obeco"><b>U${n + 1}</b><input name="unit" maxlength="200" placeholder="Unit ${n + 1} title"></div>`); }
  if ((a === 'row' || a === 'rows10') && f) { const units = [...f.querySelectorAll('[name=unit]')].map(i => i.value), tb = f.querySelector('#cpRows'); for (let k = 0; k < (a === 'row' ? 1 : 10); k++) tb.insertAdjacentHTML('beforeend', row({}, tb.children.length, units)); }
  if (a === 'csv') csv('syllabus-coverage.csv', [['Class', 'Subject', 'Faculty', 'Lectures planned', 'Taught', 'Coverage %', 'Methods'], ...allC().map(x => { const cv = coverage(P[x.id]); return [className(x.c), `${x.s.code} ${x.s.name || ''}`, ((S.staff || []).find(s => s.id === x.s.faculty) || {}).name || '', cv.planned, cv.done, cv.pct, [...cv.methods].join('; ')]; })]);
  if (a === 'print') printDoc('Syllabus coverage', `<h2>Syllabus coverage and teaching methods</h2><table><thead><tr><th>Class</th><th>Subject</th><th>Faculty</th><th>Planned</th><th>Taught</th><th>Coverage</th><th>Methods</th></tr></thead><tbody>${allC().map(x => { const cv = coverage(P[x.id]); return `<tr><td>${esc(className(x.c))}</td><td>${esc(x.s.code)} ${esc(x.s.name || '')}</td><td>${esc(((S.staff || []).find(s => s.id === x.s.faculty) || {}).name || '')}</td><td>${cv.planned}</td><td>${cv.done}</td><td>${cv.pct}%</td><td>${esc([...cv.methods].join(', '))}</td></tr>`; }).join('')}</tbody></table><div class="sig"><div>HOD</div><div>IQAC coordinator</div><div>Principal</div></div>`);
});
document.addEventListener('submit', async e => {
  if (S.view !== 'curriculum' || e.target.id !== 'cpForm') return; e.preventDefault(); const f = e.target, id = f.dataset.id, x = mine().find(m => m.id === id); if (!x) return;
  const units = [...f.querySelectorAll('[name=unit]')].map(i => i.value.trim().slice(0, 200));
  while (units.length && !units[units.length - 1]) units.pop();
  const plan = [...f.querySelectorAll('#cpRows tr')].map(tr => ({ d: tr.querySelector('[name=pd]').value, u: +tr.querySelector('[name=pu]').value, t: tr.querySelector('[name=pt]').value.trim().slice(0, 200), m: tr.querySelector('[name=pm]').value, done: tr.querySelector('[name=pdone]').value })).filter(r => r.t || r.d).slice(0, 200);
  const rec = { classId: x.c.id, sub: x.s.code, name: x.s.name || '', faculty: S.uid, units, plan, at: Date.now() };
  try { await setDoc(D('cplan', id), rec); P[id] = rec; toast(`Saved. ${coverage(rec).pct}% of the plan is taught.`); rr(); } catch (x2) { toast(errMsg(x2), true); }
});
