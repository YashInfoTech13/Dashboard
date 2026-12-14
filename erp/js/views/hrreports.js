// HR reports: every person's record (staff file, profile, documents, joining, ID card) in one table that HR and the
// admin filter, choose columns for, and download or print. Ready-made views cover the usual asks (NBA faculty list,
// PhD holders, joined this year, incomplete profiles, contract staff, documents pending).
import { getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S, esc, toast, errMsg, isApprover, isManager, LEVELS, lvlOf, lvlName, showId, profilePct, today } from '../core.js?v=202612141013';
import { has, empty, csv, printDoc, rr } from '../money.js?v=202612141013';
import { docSummary, expYears } from './documents.js?v=202612141013';

export const seesHR = () => S.isSuper || isApprover(S.me) || has('hr') || has('hrhead');
let D0 = null, busy = false, key = '', F = { q: '', dept: '', level: '', type: '', status: 'active', gender: '', phd: '', expMin: '', expMax: '', from: '', to: '', docs: '', card: '', prof: '' };
const COLS = [['empId', 'Employee ID'], ['name', 'Name'], ['role', 'Designation'], ['level', 'Level'], ['dept', 'Department'], ['type', 'Employment type'], ['doj', 'Date of joining'], ['exp', 'Experience (yrs)'],
  ['qual', 'Qualification'], ['spec', 'Specialisation'], ['phd', 'PhD'], ['net', 'NET / SET'], ['gender', 'Gender'], ['dob', 'Date of birth'], ['phone', 'Mobile'], ['email', 'Email'], ['blood', 'Blood group'],
  ['docs', 'Documents'], ['card', 'ID card'], ['prof', 'Profile %'], ['status', 'Status'], ['perms', 'Roles'], ['city', 'City']];
let cols = ['empId', 'name', 'role', 'dept', 'type', 'doj', 'exp', 'qual', 'phd', 'docs', 'status'];
const PRESETS = [['all', 'Everyone', {}, null], ['nba', 'Faculty list for NBA (Table 6.a)', { level: 'teaching' }, ['empId', 'name', 'role', 'qual', 'phd', 'spec', 'doj', 'exp', 'type']], ['phd', 'PhD holders', { phd: 'Awarded' }, null],
  ['new', 'Joined this academic year', { from: `${new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1}-07-01` }, null], ['prof', 'Profiles incomplete', { prof: 'incomplete' }, ['empId', 'name', 'dept', 'prof', 'phone', 'email']],
  ['docs', 'Documents pending', { docs: 'pending' }, ['empId', 'name', 'dept', 'docs', 'email']], ['contract', 'Contract and visiting staff', { type: 'contract' }, null], ['card', 'No ID card yet', { card: 'none' }, ['empId', 'name', 'dept', 'card']]];
const reload = async () => {
  if (busy) return; busy = true;
  const get = async col => { try { return (await getDocs(C(col))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; } };
  try { const [pr, sd, ic] = await Promise.all(['profiles', 'sdocs', 'idcards'].map(get)); D0 = { pr: Object.fromEntries(pr.map(x => [x.id, x])), sd: Object.fromEntries(sd.map(x => [x.id, x])), ic: Object.fromEntries(ic.filter(x => x.kind === 'staff').map(x => [x.uid || x.id.slice(2), x])) }; key = S.cid; } catch (x) { toast(errMsg(x), true); }
  busy = false; rr();
};
function rowsAll() {
  return (S.staff || []).map(s => {
    const p = D0.pr[s.id] || {}, d = D0.sd[s.id], ds = d ? docSummary(d) : null, ic = D0.ic[s.id], ex = +p.experience || (d ? expYears(d.exp) : 0) || 0;
    return { s, p, v: { empId: showId(s), name: s.name, role: s.role || '', level: lvlName(s), dept: s.dept || '', type: p.empType || '', doj: p.doj || '', exp: ex || '', qual: p.qualification || '', spec: p.specialization || '', phd: p.phd || '', net: p.net || '', gender: p.gender || '',
      dob: p.dob || '', phone: p.phone || s.phone || '', email: s.email || '', blood: p.blood || '', docs: ds ? `${ds.upReq}/${ds.req} required · ${ds.ver} verified` : 'Not started', card: ic ? ic.no || 'Issued' : 'None', prof: profilePct(p) + '%', status: s.active === false ? 'Left' : s.limited ? 'Joining' : 'Active', perms: (s.perms || []).join(', '), city: p.city || '' },
      expN: ex, docsOk: ds ? ds.ready : false, profN: profilePct(p) };
  });
}
function filtered() {
  const q = F.q.toLowerCase();
  return rowsAll().filter(({ s, p, v, expN, docsOk, profN }) => (!q || Object.values(v).join(' ').toLowerCase().includes(q)) && (!F.dept || s.dept === F.dept)
    && (!F.level || (F.level === 'teaching' ? ['faculty', 'hod', 'principal'].includes(lvlOf(s)) : lvlOf(s) === F.level)) && (!F.type || (F.type === 'contract' ? /contract|visiting|ad-hoc|probation/i.test(p.empType || '') : p.empType === F.type))
    && (!F.status || (F.status === 'active' ? s.active !== false : F.status === 'left' ? s.active === false : s.limited)) && (!F.gender || p.gender === F.gender) && (!F.phd || p.phd === F.phd || (F.phd === 'Awarded' && /ph\.?d/i.test(p.qualification || '')))
    && (F.expMin === '' || expN >= +F.expMin) && (F.expMax === '' || expN <= +F.expMax) && (!F.from || (p.doj || '') >= F.from) && (!F.to || (p.doj || '9999') <= F.to)
    && (!F.docs || (F.docs === 'pending' ? !docsOk : docsOk)) && (!F.card || (F.card === 'none' ? v.card === 'None' : v.card !== 'None')) && (!F.prof || (F.prof === 'incomplete' ? profN < 100 : profN === 100)));
}
export default {
  render(el) {
    if (!seesHR()) { el.innerHTML = empty('HR reports are for HR and the college admin.'); return; }
    if (!D0 || key !== S.cid) { el.innerHTML = '<p class="mut">Gathering staff records…</p>'; reload(); return; }
    const L = filtered(), depts = [...new Set((S.staff || []).map(s => s.dept).filter(Boolean))].sort(), sel = (k, opts, lab) => `<div><label for="hr_${k}">${lab}</label><select id="hr_${k}" data-hrf="${k}"><option value="">All</option>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${F[k] === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
    const by = (f) => { const m = {}; for (const r of L) { const k = f(r) || '—'; m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    el.innerHTML = `<div class="vhead"><div><h1>HR reports</h1><p class="mut">Every staff record in one place: filter, pick columns, download or print.</p></div><div class="acts"><button data-hr="csv">Download CSV</button><button class="pri" data-hr="print">Print</button></div></div>
      <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px">${PRESETS.map(([k, t]) => `<button class="chip" data-hrp="${k}">${esc(t)}</button>`).join('')}</div>
      <div class="ctl card hrf"><div><label for="hrQ">Search</label><input id="hrQ" value="${esc(F.q)}" placeholder="Name, ID, designation…"></div>
        ${sel('dept', depts, 'Department')}${sel('level', [['teaching', 'All teaching'], ...LEVELS.map(l => [l.k, l.n])], 'Level')}${sel('type', [['contract', 'Contract / visiting / probation'], 'Permanent', 'Contract', 'Visiting', 'Probation', 'Ad-hoc'], 'Employment')}
        ${sel('status', [['active', 'Active'], ['joining', 'Joining'], ['left', 'Left']], 'Status')}${sel('gender', ['Female', 'Male', 'Other'], 'Gender')}${sel('phd', ['Awarded', 'Pursuing', 'Not applicable'], 'PhD')}
        <div><label>Experience (years)</label><div class="row"><input type="number" min="0" data-hrf="expMin" value="${esc(F.expMin)}" placeholder="from" style="width:80px"><input type="number" min="0" data-hrf="expMax" value="${esc(F.expMax)}" placeholder="to" style="width:80px"></div></div>
        <div><label>Joined between</label><div class="row"><input type="date" data-hrf="from" value="${esc(F.from)}"><input type="date" data-hrf="to" value="${esc(F.to)}"></div></div>
        ${sel('docs', [['pending', 'Pending'], ['done', 'Complete']], 'Documents')}${sel('card', [['none', 'Not issued'], ['yes', 'Issued']], 'ID card')}${sel('prof', [['incomplete', 'Incomplete'], ['done', 'Complete']], 'Profile')}
        <div style="align-self:end"><button data-hr="clear">Clear filters</button></div></div>
      <div class="tpk">${[[L.length, 'People'], [L.filter(r => ['faculty', 'hod', 'principal'].includes(lvlOf(r.s))).length, 'Teaching'], [L.filter(r => /award/i.test(r.v.phd) || /ph\.?d/i.test(r.v.qual)).length, 'PhD'], [L.filter(r => r.v.gender === 'Female').length, 'Women'], [L.length ? Math.round(L.reduce((a, r) => a + (+r.expN || 0), 0) / L.length * 10) / 10 : 0, 'Average experience (yrs)'], [L.filter(r => !r.docsOk).length, 'Documents pending']].map(([v, t]) => `<div class="card"><b>${v}</b><span>${t}</span></div>`).join('')}</div>
      <details class="card"><summary><b>Columns</b> <span class="sm mut">${cols.length} shown</span></summary><div class="chks" style="margin-top:8px">${COLS.map(([k, t]) => `<label class="chk"><input type="checkbox" data-hrc="${k}"${cols.includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div></details>
      <div class="scroll"><table class="staff"><thead><tr><th>#</th>${cols.map(k => `<th>${esc((COLS.find(c => c[0] === k) || [k, k])[1])}</th>`).join('')}</tr></thead><tbody>
      ${L.map((r, i) => `<tr><td>${i + 1}</td>${cols.map(k => `<td>${esc(r.v[k])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="mut">Nobody matches these filters.</td></tr>`}</tbody></table></div>
      <div class="cards2"><div class="card"><h3>By department</h3>${by(r => r.v.dept).map(([k, n]) => `<p class="row" style="justify-content:space-between"><span>${esc(k)}</span><b>${n}</b></p>`).join('')}</div><div class="card"><h3>By designation</h3>${by(r => r.v.role).slice(0, 10).map(([k, n]) => `<p class="row" style="justify-content:space-between"><span>${esc(k)}</span><b>${n}</b></p>`).join('')}</div></div>`;
  }
};
const label = () => { const on = Object.entries(F).filter(([, v]) => v !== '' && v !== undefined); return on.length ? on.map(([k, v]) => `${k}: ${v}`).join(' · ') : 'All staff'; };
document.addEventListener('change', e => {
  if (S.view !== 'hrreports') return; const t = e.target;
  if (t.dataset.hrf) { F[t.dataset.hrf] = t.value; rr(); }
  if (t.dataset.hrc) { cols = t.checked ? COLS.map(c => c[0]).filter(k => cols.includes(k) || k === t.dataset.hrc) : cols.filter(k => k !== t.dataset.hrc); rr(); }
});
document.addEventListener('input', e => { if (S.view === 'hrreports' && e.target.id === 'hrQ') { F.q = e.target.value; clearTimeout(window.__hrQ); window.__hrQ = setTimeout(() => { rr(); const q = document.getElementById('hrQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); } });
document.addEventListener('click', e => {
  if (S.view !== 'hrreports') return;
  const p = e.target.closest('[data-hrp]'); if (p) { const [, , f, c] = PRESETS.find(x => x[0] === p.dataset.hrp); F = { q: '', dept: '', level: '', type: '', status: 'active', gender: '', phd: '', expMin: '', expMax: '', from: '', to: '', docs: '', card: '', prof: '', ...f }; if (c) cols = c; rr(); return; }
  const b = e.target.closest('[data-hr]'); if (!b) return; const a = b.dataset.hr, L = filtered(), head = cols.map(k => (COLS.find(c => c[0] === k) || [k, k])[1]);
  if (a === 'clear') { F = { q: '', dept: '', level: '', type: '', status: 'active', gender: '', phd: '', expMin: '', expMax: '', from: '', to: '', docs: '', card: '', prof: '' }; rr(); }
  if (a === 'csv') csv(`staff-report-${today()}.csv`, [head, ...L.map(r => cols.map(k => r.v[k]))]);
  if (a === 'print') printDoc('Staff report', `<h2>Staff report</h2><p class="muted">${esc(label())} · ${L.length} people · ${today()}</p><table><thead><tr><th>#</th>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${L.map((r, i) => `<tr><td>${i + 1}</td>${cols.map(k => `<td>${esc(r.v[k])}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sig"><div>Prepared by (HR)</div><div>Head of the institution</div></div>`);
});
