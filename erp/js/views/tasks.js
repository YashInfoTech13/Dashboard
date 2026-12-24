// Tasks — assign work to anyone (or yourself), with a due date and priority; track it through Pending → In progress →
// Completed, with overdue flagged, notes on each task, and an email to the person it is assigned to.
import { getDocs, addDoc, updateDoc, query, where, arrayUnion, doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, fmt, activeStaff, isApprover, isHod, av, virtual } from '../core.js?v=202612241619';
import { tabs, pill, empty, csv, rr } from '../money.js?v=202612241619';

export const STATUS = [['todo', 'Pending'], ['doing', 'In progress'], ['done', 'Completed']];
const PRI = [['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
// Task categories line up with the sections of the performance appraisal, so finished work lands there by itself.
export const TCAT = [['teaching', 'Teaching & academics'], ['exam', 'Examination work'], ['research', 'Research & development'], ['accred', 'Accreditation · NAAC / NBA / NIRF'], ['mentoring', 'Student mentoring & support'], ['event', 'Events & activities'], ['committee', 'Committees & meetings'], ['admin', 'Administration'], ['other', 'Other']];
const GUESS = [['accred', /naac|nba|nirf|aqar|\bsar\b|iqac|accredit|criteri|ssr|aishe/i], ['exam', /exam|invigil|paper|moderat|question|answer sheet|assess|valuation|result/i], ['research', /research|publi|journal|patent|grant|conference|phd|scopus|consult/i],
  ['event', /event|fest|seminar|webinar|workshop|celebrat|competition|hackathon|sports|cultural/i], ['committee', /committee|meeting|minutes|agenda|board/i], ['mentoring', /mentor|counsel|student support|scholarship|placement|parent/i],
  ['teaching', /lecture|syllabus|teach|notes|lab|class|course|subject|unit|assignment|timetable|lesson|curriculum/i], ['admin', /report|file|record|admission|office|data|form|letter|circular|budget|purchase/i]];
export const guessCat = t => (GUESS.find(([, re]) => re.test(t || '')) || ['other'])[0];
export const catOf = t => (t && TCAT.some(c => c[0] === t.cat) ? t.cat : guessCat(`${(t || {}).title || ''} ${(t || {}).detail || ''}`));
export const catName = k => (TCAT.find(c => c[0] === k) || TCAT[TCAT.length - 1])[1];
let catTouched = false;
let T = null, tab = 'mine', form = false, open = '', F = { q: '', who: '', cat: '' };
const seesAll = () => isApprover(S.me) || virtual();
async function load() {
  try {
    const m = new Map(), put = sn => sn.docs.forEach(d => m.set(d.id, { id: d.id, ...d.data() }));
    if (seesAll()) put(await getDocs(C('tasks')));
    else { put(await getDocs(query(C('tasks'), where('to', '==', S.uid)))); put(await getDocs(query(C('tasks'), where('by', '==', S.uid)))); if (isHod(S.me) && S.me.dept) put(await getDocs(query(C('tasks'), where('dept', '==', S.me.dept)))); }
    T = [...m.values()].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  } catch (x) { T = T || []; toast(errMsg(x), true); }
  rr();
}
export const overdue = t => t.status !== 'done' && t.due && t.due < today();
export async function myOpenTasks() { if (T === null) { T = []; await load(); } return T.filter(t => t.to === S.uid && t.status !== 'done'); }
export function loadTasks() { if (T === null) { T = []; load(); } }
export const openCount = () => (T || []).filter(t => t.to === S.uid && t.status !== 'done').length;

export default {
  render(el) {
    if (T === null) { T = []; load(); }
    const tabsList = [['mine', 'My tasks'], ['given', 'Assigned by me']]; if (seesAll() || isHod(S.me)) tabsList.push(['all', isHod(S.me) && !seesAll() ? 'My department' : 'Everyone']);
    if (virtual() && tab !== 'all') tab = 'all';
    const base = tab === 'mine' ? T.filter(t => t.to === S.uid) : tab === 'given' ? T.filter(t => t.by === S.uid) : T;
    const list = base.filter(t => (!F.q || [t.title, t.detail, t.toName, t.byName].join(' ').toLowerCase().includes(F.q.toLowerCase())) && (!F.who || t.to === F.who) && (!F.cat || catOf(t) === F.cat));
    const n = k => list.filter(t => k === 'over' ? overdue(t) : t.status === k).length;
    el.innerHTML = `<div class="vhead"><div><h1>Tasks</h1><p class="mut">Assign, track and close work. Overdue tasks are flagged; everyone sees where their tasks stand.</p></div><button class="pri" data-tk="new">+ Assign a task</button></div>
      ${form ? newForm() : ''}${tabs(virtual() ? tabsList.filter(t => t[0] === 'all') : tabsList, tab, 'data-tkt')}
      <div class="kpis k4"><div><span class="mut sm">Pending</span><b>${n('todo')}</b></div><div><span class="mut sm">In progress</span><b>${n('doing')}</b></div><div><span class="mut sm">Completed</span><b>${n('done')}</b></div><div><span class="mut sm">Overdue</span><b class="${n('over') ? 'bad' : ''}">${n('over')}</b></div></div>
      <div class="ctl card"><div><label for="tkQ">Search</label><input id="tkQ" type="search" value="${esc(F.q)}" placeholder="Task, person…"></div>${tab !== 'mine' ? `<div><label for="tkWho">Assigned to</label><select id="tkWho"><option value="">Anyone</option>${activeStaff().map(s => `<option value="${s.id}"${F.who === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}<div><label for="tkCat">Category</label><select id="tkCat"><option value="">Every category</option>${TCAT.map(([k, l]) => `<option value="${k}"${F.cat === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div><div style="flex:0 0 auto;align-self:end"><button data-tk="csv">Export (CSV)</button></div></div>
      ${list.length ? `<div class="kanban tk">${STATUS.map(([k, l]) => { const c = list.filter(t => t.status === k).sort((a, b) => (overdue(b) - overdue(a)) || (a.pri === 'high' ? -1 : 0) - (b.pri === 'high' ? -1 : 0)); return `<div class="col"><h3>${l} <span class="mut">${c.length}</span></h3>${c.map(card).join('') || '<p class="sm mut">—</p>'}</div>`; }).join('')}</div>` : empty(tab === 'mine' ? 'No tasks for you. Nice and clear.' : 'No tasks here yet.')}`;
  }
};
const card = t => `<div class="kcard tkc${overdue(t) ? ' over' : ''}${t.pri === 'high' ? ' hi' : ''}"><button class="link" data-tk="open:${t.id}"><b>${esc(t.title)}</b></button>
  <span class="tag tkcat">${esc(catName(catOf(t)))}</span><span class="sm">${av(t.to, t.toName, 20)} ${esc(t.toName)}${t.by !== t.to ? ` <i class="mut">from ${esc(t.byName)}</i>` : ''}</span>
  <span class="sm ${overdue(t) ? 'bad' : 'mut'}">${t.due ? (overdue(t) ? 'Overdue · ' : 'Due ') + fmt(t.due, { day: 'numeric', month: 'short' }) : 'No due date'}${t.pri === 'high' ? ' · high priority' : ''}</span>
  ${open === t.id ? detail(t) : ''}
  ${t.to === S.uid || t.by === S.uid || seesAll() ? `<div class="acts">${t.status !== 'doing' && t.status !== 'done' ? `<button data-tk="st:${t.id}:doing">Start</button>` : ''}${t.status !== 'done' ? `<button class="pri" data-tk="st:${t.id}:done">Mark done</button>` : `<button data-tk="st:${t.id}:todo">Reopen</button>`}</div>` : ''}</div>`;
const detail = t => `<div class="tkd">${t.detail ? `<p>${esc(t.detail)}</p>` : ''}<ol class="trail">${(t.notes || []).map(n => `<li><b>${esc(n.byName)}</b>: ${esc(n.t)} <span class="mut">${new Date(n.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></li>`).join('')}</ol>
  <form class="row" data-tknote="${t.id}"><input name="t" maxlength="300" placeholder="Add a note or update" style="flex:1"><button>Add</button></form></div>`;
function newForm() {
  const me = S.me, ppl = activeStaff();
  return `<form id="tkForm" class="card fgrid"><div class="wide"><label>Task</label><input name="title" required maxlength="120" placeholder="e.g. Submit NAAC criterion 2 data"></div>
    <div class="wide"><label>Details</label><textarea name="detail" rows="2" maxlength="1000"></textarea></div>
    <div><label>Assign to</label><select name="to" required>${virtual() ? '' : `<option value="${S.uid}">Myself</option>`}${ppl.filter(s => s.id !== S.uid).map(s => `<option value="${s.id}">${esc(s.name)} · ${esc(s.dept || '')}</option>`).join('')}</select></div>
    <div><label>Category <span class="sm mut">(goes into the appraisal)</span></label><select name="cat">${TCAT.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
    <div><label>Due date</label><input name="due" type="date" min="${today()}"></div><div><label>Priority</label><select name="pri">${PRI.map(([k, l]) => `<option value="${k}"${k === 'normal' ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="wide"><button class="pri">Assign</button> <button type="button" data-tk="new">Cancel</button></div></form>`;
}
document.addEventListener('input', e => { if (S.view === 'tasks' && e.target.form && e.target.form.id === 'tkForm' && ['title', 'detail'].includes(e.target.name) && !catTouched) { const f = e.target.form; f.cat.value = guessCat(f.title.value + ' ' + f.detail.value); } });
document.addEventListener('input', e => { if (S.view === 'tasks' && e.target.id === 'tkQ') { F.q = e.target.value; clearTimeout(window.__tkT); window.__tkT = setTimeout(rr, 250); } });
document.addEventListener('change', e => { if (S.view !== 'tasks') return; if (e.target.id === 'tkWho') { F.who = e.target.value; rr(); } if (e.target.id === 'tkCat') { F.cat = e.target.value; rr(); } if (e.target.name === 'cat' && e.target.form && e.target.form.id === 'tkForm') catTouched = true; });
document.addEventListener('click', async e => {
  if (S.view !== 'tasks') return;
  const tb = e.target.closest('[data-tkt]'); if (tb) { tab = tb.dataset.tkt; rr(); return; }
  const b = e.target.closest('[data-tk]'); if (!b) return; const [a, id, st] = b.dataset.tk.split(':'), t = T.find(x => x.id === id);
  try {
    if (a === 'new') { form = !form; catTouched = false; rr(); }
    if (a === 'open') { open = open === id ? '' : id; rr(); }
    if (a === 'st') { const upd = { status: st, updatedAt: Date.now(), ...(st === 'done' ? { doneAt: Date.now() } : {}), notes: arrayUnion({ by: S.uid, byName: S.me.name, at: Date.now(), t: 'Moved to ' + STATUS.find(x => x[0] === st)[1] }) };
      const bt = writeBatch(db); bt.update(D('tasks', id), upd);
      if (st === 'done' && t.by !== S.uid && t.by) bt.set(doc(collection(db, 'outbox')), { kind: 'task', toUid: t.by, cid: S.cid, data: { title: t.title, action: 'done', name: S.me.name }, at: Date.now() });
      await bt.commit(); t.status = st; toast(st === 'done' ? 'Done. ✓' : 'Updated.'); load(); }
    if (a === 'csv') csv('tasks.csv', [['Task', 'Category', 'Assigned to', 'By', 'Due', 'Priority', 'Status', 'Overdue', 'Completed on'], ...T.map(t => [t.title, catName(catOf(t)), t.toName, t.byName, t.due || '', t.pri, STATUS.find(x => x[0] === t.status)[1], overdue(t) ? 'Yes' : '', t.doneAt ? new Date(t.doneAt).toLocaleDateString('en-IN') : ''])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'tasks') return; const f = e.target;
  try {
    if (f.id === 'tkForm') {
      e.preventDefault(); const to = activeStaff().find(s => s.id === f.to.value) || (f.to.value === S.uid ? S.me : null); if (!to) return;
      const t = { title: f.title.value.trim(), detail: f.detail.value.trim(), to: to.id, toName: to.name, dept: to.dept || '', by: S.uid, byName: S.me.name, due: f.due.value, pri: f.pri.value, cat: f.cat.value, status: 'todo', notes: [], at: Date.now() };
      const bt = writeBatch(db); bt.set(doc(C('tasks')), t);
      if (to.id !== S.uid) bt.set(doc(collection(db, 'outbox')), { kind: 'task', toUid: to.id, cid: S.cid, data: { title: t.title, due: t.due, pri: t.pri, action: 'new', name: S.me.name }, at: Date.now() });
      await bt.commit(); form = false; tab = to.id === S.uid ? 'mine' : 'given'; toast(to.id === S.uid ? 'Added to your tasks.' : `Assigned to ${to.name}. They have been emailed.`); load();
    }
    if (f.dataset.tknote) { e.preventDefault(); const v = f.t.value.trim(); if (!v) return; await updateDoc(D('tasks', f.dataset.tknote), { notes: arrayUnion({ by: S.uid, byName: S.me.name, at: Date.now(), t: v.slice(0, 300) }) }); f.reset(); load(); }
  } catch (x) { toast(errMsg(x), true); }
});
