// Ctrl K / ⌘K command search — jump to any module, person, class or action from anywhere.
import { S, esc, lvlName, isTeacher, isManager, isLead, virtual, av } from './core.js?v=202612111653';
import { className } from './academics.js?v=202612111653';

const ACTIONS = [
  ['daily', "File today's activity", 'self'], ['leave', 'Apply for leave', 'self'], ['attendance', 'Mark attendance', 'teacher'], ['marks', 'Enter marks', 'teacher'],
  ['reports', 'Make a parent report card'], ['reports', 'Make a staff report'], ['appraisal', 'Performance appraisal'], ['notices', 'Read notices'],
  ['students', 'Find a student'], ['classes', 'Classes & subjects'], ['team', 'Team activity dashboard'], ['directory', 'Staff directory'], ['profile', 'My profile', 'self'],
  ['people', 'Add a staff account', 'manager'], ['settings', 'College settings, holidays, exams', 'manager'], ['platform', 'All colleges', 'super'], ['tasks', 'Assign a task'], ['tasks', 'My tasks'], ['onboarding', 'New staff joining'], ['documents', 'My documents'], ['idcards', 'My ID card'], ['examcell', 'Exam cell, hall tickets'], ['tests', 'Online tests'], ['roles', 'Roles & access', 'manager']
];
const ok = w => !w || (w === 'self' && !virtual()) || (w === 'teacher' && isTeacher(S.me)) || (w === 'manager' && isManager(S.me)) || (w === 'super' && S.isSuper && !S.cid);
let dlg, sel = 0, items = [];
function build(q) {
  q = q.trim().toLowerCase();
  const m = s => !q || s.toLowerCase().includes(q);
  const out = [];
  if (S.me && S.me.student) return [['my', 'Home'], ['mycard', 'My ID card'], ['mytests', 'Online tests'], ['myexams', 'Exams and hall ticket'], ['myresults', 'Results and attendance'], ['myfees', 'Fees']].filter(([, t]) => m(t)).map(([k, t]) => ({ t, sub: 'Go to', go: () => { location.hash = '#' + k; } }));
  for (const [k, t, w] of ACTIONS) if (ok(w) && (S.cid || k === 'platform') && m(t)) out.push({ t, sub: 'Go to', go: () => { location.hash = '#' + k; } });
  if (S.cid) {
    for (const s of S.staff.filter(x => x.active && m([x.name, x.role, x.dept, x.empId].join(' '))).slice(0, 8)) out.push({ t: s.name, sub: [s.role, s.dept, lvlName(s)].filter(Boolean).join(' · '), av: av(s.emp, s.name, 28), go: () => { location.hash = '#directory'; } });
    for (const c of S.classes.filter(x => m(className(x) + ' ' + (x.academicYear || ''))).slice(0, 6)) out.push({ t: className(c), sub: 'Class · ' + (c.academicYear || ''), go: () => { sessionStorage.setItem('snbp-class', c.id); location.hash = '#students'; window.__erpRender && window.__erpRender(); } });
  }
  if (S.isSuper && !S.cid) for (const c of S.colleges.filter(x => m(x.name + ' ' + (x.short || ''))).slice(0, 6)) out.push({ t: c.name, sub: 'College · open', go: () => window.__erpOpenCollege(c.id) });
  return out.slice(0, 14);
}
function draw() {
  const list = dlg.querySelector('.cmdlist');
  list.innerHTML = items.length ? items.map((x, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}">${x.av || '<span class="cmdi">→</span>'}<span><b>${esc(x.t)}</b><small>${esc(x.sub)}</small></span></li>`).join('') : '<li class="mut">Nothing found.</li>';
  list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function go(i) { const x = items[i]; if (!x) return; dlg.close(); x.go(); }
export function openCmd() {
  if (!S.me) return;
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'cmdk';
    dlg.innerHTML = `<input class="cmdin" placeholder="Search people, classes, actions…" aria-label="Search"><ul class="cmdlist" role="listbox"></ul><p class="cmdhint"><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> open · <kbd>Esc</kbd> close</p>`;
    document.body.appendChild(dlg);
    const inp = dlg.querySelector('input');
    inp.addEventListener('input', () => { sel = 0; items = build(inp.value); draw(); });
    inp.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } if (e.key === 'Enter') { go(sel); e.preventDefault(); } });
    dlg.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) go(+li.dataset.i); else if (e.target === dlg) dlg.close(); });
  }
  const inp = dlg.querySelector('input'); inp.value = ''; sel = 0; items = build(''); draw(); dlg.showModal(); inp.focus();
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmd(); } });
document.addEventListener('click', e => { if (e.target.closest('#cmdBtn')) openCmd(); });
