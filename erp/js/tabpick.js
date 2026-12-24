// Which pages a staff member sees. HR picks them at joining (suggested from the designation, level and roles),
// the college admin can change them later in Roles & access. Admins always see everything.
// staff.tabs = [view keys] → only those (plus the few every person needs); no staff.tabs → whatever their level and roles allow.
import { S, esc } from './core.js?v=202612241619';

export const ALWAYS = ['home', 'profile', 'notices', 'helpdesk', 'idcards', 'documents'];
const BASIC = [...ALWAYS, 'daily', 'tasks', 'leave', 'directory', 'payslips', 'certs', 'appraisal'];
const TEACH = ['students', 'classes', 'attendance', 'marks', 'obe', 'tests', 'feedback', 'timetable', 'mentoring', 'experts', 'research', 'learn', 'projects', 'acaudit', 'curriculum', 'activities', 'fdp', 'green'];
const LEAD = ['approvals', 'team', 'reports'];
const BYPERM = { accounts: ['fees', 'finance'], payroll: ['payroll', 'finance'], purchase: ['purchase'], admissions: ['admissions', 'students'], library: ['library'],
  hr: ['people', 'recruitment', 'onboarding', 'hrreports', 'fdp'], hrhead: ['onboarding', 'recruitment', 'hrreports'], dean: ['onboarding'], it: ['onboarding'], idcard: ['idcards'], exams: ['examcell', 'papers', 'examforms', 'tests', 'marks', 'students'], tp: ['placement', 'students', 'alumni', 'activities'], iqac: ['accred', 'acaudit', 'raudit', 'obe', 'research', 'naac', 'surveys', 'returns', 'vac', 'activities', 'committees', 'fdp'], rnd: ['research', 'raudit'], sa: ['activities', 'support'], estate: ['infra', 'green'], comm: ['committees'] };
const HIDE = ['platform', 'settings', 'roles'];
export function suggestTabs(level, perms, role = '') {
  const t = new Set(BASIC);
  const teaching = ['faculty', 'hod', 'principal'].includes(level) || /prof|lecturer|teacher|faculty|instructor/i.test(role);
  if (teaching) TEACH.forEach(k => t.add(k));
  if (['hod', 'principal'].includes(level)) LEAD.forEach(k => t.add(k));
  for (const p of perms || []) (BYPERM[p] || []).forEach(k => t.add(k));
  return [...t];
}
const groups = () => { const out = []; let cur = null; for (const n of S.navList || []) { if (n.length === 1) { cur = { name: n[0], items: [] }; out.push(cur); continue; } if (!HIDE.includes(n[0]) && cur && (!S.modOk || S.modOk(n[0]))) cur.items.push(n); } return out.filter(g => g.items.length); };

// The picker. mode 'custom' shows the ticked pages; 'auto' means level and roles decide.
export function tabsField(tabs, level, perms, role, mode) {
  const custom = mode ? mode === 'custom' : Array.isArray(tabs);
  const on = new Set(Array.isArray(tabs) ? tabs : suggestTabs(level, perms, role));
  return `<fieldset class="tabpick" data-tabpick><legend>Pages this person sees</legend>
    <label class="chk"><input type="radio" name="tabMode" value="custom"${custom ? ' checked' : ''}> Only the pages ticked below</label>
    <label class="chk"><input type="radio" name="tabMode" value="auto"${custom ? '' : ' checked'}> Everything their level and roles allow</label>
    <div class="tabgrid"${custom ? '' : ' hidden'}>${groups().map(g => `<div><b>${esc(g.name)}</b>${g.items.map(([k, t]) => `<label class="chk"><input type="checkbox" name="tab" value="${k}"${on.has(k) || ALWAYS.includes(k) ? ' checked' : ''}${ALWAYS.includes(k) ? ' disabled' : ''}> ${esc(t)}</label>`).join('')}</div>`).join('')}
      <p class="sm mut wide">Home, profile, notices, helpdesk, ID card and documents are always on. A page that needs a role (Fees, Payroll, Exam cell…) also needs that role switched on.</p>
      <button type="button" data-tabsuggest>Suggest pages for this designation</button></div></fieldset>`;
}
// What to save: a list, or null for "level and roles decide".
export const readTabs = f => { const m = f.querySelector('[name=tabMode]:checked'); if (!m || m.value !== 'custom') return null; return [...new Set([...ALWAYS, ...[...f.querySelectorAll('[name=tab]:checked')].map(i => i.value)])]; };

document.addEventListener('change', e => {
  const box = e.target.closest('[data-tabpick]'); if (!box || e.target.name !== 'tabMode') return;
  box.querySelector('.tabgrid').hidden = e.target.value !== 'custom';
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tabsuggest]'); if (!b) return;
  const f = b.closest('form'), lvl = (f.querySelector('[name=level],#obLevel') || {}).value || 'faculty', role = (f.querySelector('[name=role],#obRole') || {}).value || '';
  const perms = [...f.querySelectorAll('[name=perm]:checked')].map(i => i.value), want = new Set(suggestTabs(lvl, perms, role));
  for (const i of f.querySelectorAll('[name=tab]')) if (!i.disabled) i.checked = want.has(i.value);
});
