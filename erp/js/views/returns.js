// Government returns: the figures AISHE, AICTE and UGC forms ask for every year, worked out from the ERP's own records
// (students, staff, profiles, finance, infrastructure, scholarships, placements) so they are typed in once, not counted
// by hand. Each sheet downloads as CSV; all of them print together.
import { S, esc, toast, errMsg, isManager, isApprover } from '../core.js?v=202612261313';
import { has, empty, csv, printDoc, rs, rr } from '../money.js?v=202612261313';
import { loadAcc, CAY, fyNow, capOrOp } from '../accdata.js?v=202612261313';
import { regOf } from '../reg.js?v=202612261313';
import { classById } from '../academics.js?v=202612261313';

export const seesReturns = () => S.isSuper || isManager(S.me) || isApprover(S.me) || has('iqac') || has('accounts');
let A = null, X = {}, key = '', busy = false;
const reload = async () => { if (busy) return; busy = true; try { const [a, infra, sup] = await Promise.all([loadAcc(), regOf('infra'), regOf('support')]); A = a; X = { infra, sup }; key = S.cid; } catch (x) { toast(errMsg(x), true); } busy = false; rr(); };
const CATS = ['General', 'OBC', 'SC', 'ST', 'NT / VJ', 'EWS', 'Other'];
const catOf = s => { const c = String(s.category || '').toUpperCase(); return c === 'OBC' ? 'OBC' : c === 'SC' ? 'SC' : c === 'ST' ? 'ST' : /^(NT|VJ)/.test(c) ? 'NT / VJ' : c === 'EWS' ? 'EWS' : !c || /GEN|OPEN/.test(c) ? 'General' : 'Other'; };
function sheets() {
  const studs = A.students.filter(s => s.status !== 'left').map(s => ({ ...s, prog: (classById(s.classId) || {}).program || '—', year: (classById(s.classId) || {}).year || '' }));
  const progs = [...new Set(studs.map(s => s.prog))].sort(), g = (L, x) => L.filter(s => (s.gender || '') === x).length;
  const staff = (S.staff || []).filter(s => s.active !== false), pf = s => A.profiles[s.id] || {};
  const teach = staff.filter(s => ['faculty', 'hod', 'principal'].includes(s.level)), non = staff.filter(s => !teach.includes(s) && !['admin', 'subadmin'].includes(s.level));
  const desig = [...new Set(teach.map(s => s.role || '—'))].sort();
  const qual = s => /award/i.test(pf(s).phd || '') || /ph\.?d/i.test(pf(s).qualification || '') ? 'PhD' : /m\.?phil/i.test(pf(s).qualification || '') ? 'M.Phil' : /net|set/i.test(pf(s).net || '') ? 'PG with NET/SET' : 'PG';
  const fy = fyNow(), V = A.vouchers.filter(v => v.fy === fy && v.status === 'approved'), heads = t => [...new Set(V.filter(v => v.type === t).map(v => v.head))].sort();
  const sch = X.sup.filter(r => r.type === 'schol' && r.ay === CAY()), offers = A.tpapps.filter(a => a.offer && (a.kind || 'job') === 'job');
  return [
    ['students', `Students enrolled (${CAY()})`, ['Programme', 'Year', 'Male', 'Female', 'Other', 'Total'], progs.flatMap(p => { const L = studs.filter(s => s.prog === p), yrs = [...new Set(L.map(s => s.year))].sort(); return yrs.map(y => { const Y = L.filter(s => s.year === y); return [p, y || '—', g(Y, 'Male'), g(Y, 'Female'), Y.length - g(Y, 'Male') - g(Y, 'Female'), Y.length]; }); }).concat([['Total', '', g(studs, 'Male'), g(studs, 'Female'), studs.length - g(studs, 'Male') - g(studs, 'Female'), studs.length]])],
    ['category', 'Students by social category', ['Programme', ...CATS, 'Total'], progs.map(p => { const L = studs.filter(s => s.prog === p); return [p, ...CATS.map(c => L.filter(s => catOf(s) === c).length), L.length]; })],
    ['teachers', 'Teaching staff by designation', ['Designation', 'Male', 'Female', 'Total', 'PhD', 'Regular', 'Contract / visiting'], desig.map(d => { const L = teach.filter(s => (s.role || '—') === d); return [d, L.filter(s => pf(s).gender === 'Male').length, L.filter(s => pf(s).gender === 'Female').length, L.length, L.filter(s => qual(s) === 'PhD').length, L.filter(s => !/contract|visiting|ad-hoc/i.test(pf(s).empType || '')).length, L.filter(s => /contract|visiting|ad-hoc/i.test(pf(s).empType || '')).length]; })],
    ['qual', 'Teaching staff by highest qualification', ['Qualification', 'Male', 'Female', 'Total'], ['PhD', 'M.Phil', 'PG with NET/SET', 'PG'].map(q => { const L = teach.filter(s => qual(s) === q); return [q, L.filter(s => pf(s).gender === 'Male').length, L.filter(s => pf(s).gender === 'Female').length, L.length]; })],
    ['nonteach', 'Non-teaching staff', ['Group', 'Male', 'Female', 'Total'], [['Non-teaching', non.filter(s => pf(s).gender === 'Male').length, non.filter(s => pf(s).gender === 'Female').length, non.length]]],
    ['infra', 'Infrastructure', ['Item', 'Count'], [['Classrooms and halls', X.infra.filter(r => r.type === 'room').length], ['ICT-enabled rooms', X.infra.filter(r => r.type === 'room' && r.ict && r.ict !== 'None').length], ['Laboratories', X.infra.filter(r => r.type === 'lab').length], ['Library titles', A.books.length], ['Library volumes', A.books.reduce((t, b) => t + (+b.copies || 0), 0)]]],
    ['schol', `Scholarships (${CAY()})`, ['Given by', 'Students', 'Amount (₹)'], [...new Set(sch.map(r => r.agency || 'Not stated'))].map(a => { const L = sch.filter(r => (r.agency || 'Not stated') === a); return [a, new Set(L.map(r => r.sid)).size, L.reduce((t, r) => t + (+r.amount || 0), 0)]; })],
    ['place', 'Placements', ['Item', 'Value'], [['Students with job offers', new Set(offers.map(a => a.sid)).size], ['Offers in all', offers.length], ['Companies that recruited', new Set(A.tpdrives.filter(d => offers.some(a => a.driveId === d.id)).map(d => d.company)).size]]],
    ['finance', `Income and expenditure (${fy})`, ['Type', 'Head', 'Amount (₹)'], [...heads('income').map(h => ['Income', h, V.filter(v => v.type === 'income' && v.head === h).reduce((t, v) => t + v.amount, 0)]), ...heads('expense').map(h => [capOrOp(h) === 'cap' ? 'Capital' : 'Recurring', h, V.filter(v => v.type === 'expense' && v.head === h).reduce((t, v) => t + v.amount, 0)])]]
  ];
}
const cell = v => typeof v === 'number' && v > 999 ? v.toLocaleString('en-IN') : v;
export default {
  render(el) {
    if (!seesReturns()) { el.innerHTML = empty('Government returns are for the college admin, the principal, the IQAC and accounts.'); return; }
    if (!A || key !== S.cid) { el.innerHTML = '<p class="mut">Counting from every module…</p>'; reload(); return; }
    const T = sheets();
    el.innerHTML = `<div class="vhead"><div><h1>Government returns</h1><p class="mut">The figures for AISHE, AICTE and UGC forms, counted from the ERP. Each portal's form changes a little every year: use these numbers to fill it.</p></div>
      <div class="acts"><button data-rt="reload">Refresh</button><button class="pri" data-rt="print">Print all sheets</button></div></div>
      ${T.map(([id, t, h, rows]) => `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t)}</h3><button class="link sm" data-rt="csv:${id}">Download CSV</button></div>
        <div class="scroll"><table class="staff acc"><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map(v => `<td>${esc(String(cell(v)))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${h.length}" class="mut">No records yet.</td></tr>`}</tbody></table></div></div>`).join('')}`;
  }
};
document.addEventListener('click', e => {
  if (S.view !== 'returns') return; const b = e.target.closest('[data-rt]'); if (!b) return; const [a, id] = b.dataset.rt.split(':');
  if (a === 'reload') { A = null; rr(); }
  if (a === 'csv') { const t = sheets().find(x => x[0] === id); if (t) csv(`${id}-${CAY()}.csv`, [t[2], ...t[3]]); }
  if (a === 'print') printDoc('Government returns', `<h2>Figures for government returns · ${esc(CAY())}</h2>${sheets().map(([, t, h, rows]) => `<h3>${esc(t)}</h3><table><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td>${esc(String(cell(v)))}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}<div class="sig"><div>Prepared by</div><div>Principal / Director</div></div>`);
});
