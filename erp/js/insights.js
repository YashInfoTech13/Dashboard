// Smart helpers on Home: the college setup checklist and the at-risk students early warning.
import { getCountFromServer } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S, esc, setting, today, addD, isManager, isTeacher, isLead } from './core.js?v=202612111026';
import { className, myClasses, studentsOf, attendanceOf, sessions, pct, bar } from './academics.js?v=202612111026';
import { okLogo } from './logo.js?v=202612111026';

let studentCount = null, scKey = '';
async function countStudents() { if (scKey === S.cid) return; scKey = S.cid; try { studentCount = (await getCountFromServer(C('students'))).data().count; } catch (_) { studentCount = 0; } window.__erpRender && window.__erpRender(); }

export function setupChecklist() {
  if (!isManager(S.me) || !S.cid) return '';
  countStudents();
  const steps = [
    ['College logo and website', okLogo(S.college && S.college.logo) && !!(S.college && S.college.website), '#settings'],
    ['Departments, holidays and exams reviewed', !!(S.settings && S.settings.updatedAt), '#settings'],
    ['At least 3 staff accounts', S.staff.filter(s => s.active).length >= 3, '#people'],
    ['First class with subjects', S.classes.some(c => (c.subjects || []).length), '#classes'],
    ['Students added', (studentCount || 0) > 0, '#students'],
    ['First daily activity filed', Object.keys(S.days).some(d => Object.keys(S.days[d] || {}).length), '#daily']
  ];
  const done = steps.filter(s => s[1]).length, p = Math.round(done / steps.length * 100);
  try { if (p === 100 && localStorage.getItem('snbp-setup-hide-' + S.cid)) return ''; } catch (_) {}
  return `<section class="card setup"><div class="row" style="justify-content:space-between"><div><p class="kick">Getting started</p><h2>${p === 100 ? 'Your college is fully set up 🎉' : `Set up ${esc(S.college?.short || 'your college')} — ${done} of ${steps.length} done`}</h2></div>
    <div class="ringS" style="--p:${p}"><b>${p}%</b></div></div>
    <ol class="checks2">${steps.map(([t, ok, href]) => `<li class="${ok ? 'ok' : ''}"><a href="${href}"><i>${ok ? '✓' : ''}</i><span>${t}</span>${ok ? '' : '<b>Do it →</b>'}</a></li>`).join('')}</ol>
    ${p === 100 ? '<button class="link" data-hidesetup="1">Hide this</button>' : ''}</section>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-hidesetup]')) { try { localStorage.setItem('snbp-setup-hide-' + S.cid, '1'); } catch (_) {} window.__erpRender && window.__erpRender(); } });

// Students whose attendance over the last 30 days is below the college's target, across the classes this person teaches.
let risk = null, riskKey = '', loading = false;
async function loadRisk() {
  const cls = myClasses(), key = S.cid + cls.map(c => c.id).join(','); if (riskKey === key || loading) return; riskKey = key; loading = true;
  try {
    const lo = addD(today(), -30), [att, ...rolls] = await Promise.all([attendanceOf(cls.slice(0, 20).map(c => c.id)), ...cls.slice(0, 20).map(c => studentsOf(c.id))]);
    const ses = sessions(att).filter(s => s.date >= lo), target = +setting('attendanceTarget') || 75, out = [];
    cls.slice(0, 20).forEach((c, i) => {
      const cs = ses.filter(s => s.classId === c.id); if (!cs.length) return;
      for (const st of rolls[i]) { const n = cs.length, a = cs.filter(s => s.absent.has(st.id)).length, p = pct(n - a, n); if (p < target) out.push({ st, c, p, a, n }); }
    });
    risk = out.sort((a, b) => a.p - b.p);
  } catch (_) { risk = []; }
  loading = false; window.__erpRender && window.__erpRender();
}
export function atRisk() {
  if (!S.cid || !isTeacher(S.me) || !myClasses().length) return '';
  loadRisk();
  if (risk === null) return `<section class="card risk"><p class="kick">Early warning</p><h2>Checking attendance…</h2></section>`;
  const t = +setting('attendanceTarget') || 75;
  return `<section class="card risk"><div class="row" style="justify-content:space-between"><div><p class="kick">Early warning · last 30 days</p><h2>${risk.length ? `${risk.length} student${risk.length === 1 ? '' : 's'} below ${t}% attendance` : `Every student is above ${t}% attendance`}</h2></div><a href="#attendance">Attendance →</a></div>
   ${risk.length ? `<div class="risklist">${risk.slice(0, 6).map(r => `<a class="riskrow" href="#reports" data-riskst="${r.st.id}" data-riskcls="${r.c.id}"><span><b>${esc(r.st.name)}</b><small>${esc(className(r.c))} · roll ${esc(r.st.roll)} · absent ${r.a} of ${r.n}</small></span>${bar(r.p, true)}<b class="rp">${r.p}%</b></a>`).join('')}</div>
   <p class="sm mut">Tap a student to make their report for the parents. ${r0(risk.length)}</p>` : ''}</section>`;
}
const r0 = n => n > 6 ? `Showing the 6 lowest of ${n}.` : '';
document.addEventListener('click', e => { const a = e.target.closest('[data-riskst]'); if (a) sessionStorage.setItem('snbp-report-student', JSON.stringify({ id: a.dataset.riskst, classId: a.dataset.riskcls })); });
export function resetInsights() { risk = null; riskKey = ''; scKey = ''; }

/* ---------- Money at a glance (accounts team, Principal, admins) ---------- */
import { getDocs as _gd, query as _q, where as _w } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C as _C, S as _S, today as _today } from './core.js?v=202612111026';
import { rs, fyOf, seesMoney } from './money.js?v=202612111026';
let mg = null, mgAt = 0;
export function moneyGlance() {
  if (!seesMoney()) return '';
  if (!mg || Date.now() - mgAt > 300000) { mgAt = Date.now(); _gd(_q(_C('vouchers'), _w('fy', '==', fyOf()))).then(sn => { mg = sn.docs.map(d => d.data()); window.__erpRender && window.__erpRender(); }).catch(() => { mg = []; }); }
  if (!mg) return '';
  const ok = mg.filter(v => v.status === 'approved'), m = _today().slice(0, 7);
  const sum = (arr, t) => arr.filter(v => v.type === t).reduce((a, v) => a + v.amount, 0);
  const td = ok.filter(v => v.date === _today()), mo = ok.filter(v => (v.date || '').startsWith(m)), pend = mg.filter(v => v.status === 'pending').length;
  return `<section class="card money"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Money at a glance</h2><a class="btn sm" href="#finance">Open finance</a></div>
    <div class="kpis k4" style="margin:12px 0 0"><div><b>${rs(sum(td, 'income'))}</b><span>Received today</span></div><div><b>${rs(sum(mo, 'income'))}</b><span>In this month</span></div><div><b>${rs(sum(mo, 'expense'))}</b><span>Out this month</span></div><div><b class="${pend ? 'bad' : ''}">${pend}</b><span>Expenses to approve</span></div></div></section>`;
}
export const resetMoney = () => { mg = null; };
