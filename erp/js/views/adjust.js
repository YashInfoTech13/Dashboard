// Lecture adjustment (add-on "adjust"). When a teacher's leave is applied or approved, every lecture they would have
// taken in the next two weeks shows up here. The HOD picks a substitute from the teachers who are free that period
// (not teaching, not on leave; same department and fewest adjustments first). The substitute gets a pop-up, the
// lecture appears in their Tasks (counted in their appraisal under Teaching) and here under "My arranged lectures".
// Data: adjust/{date}_{class}_{period} = { date, day, p, start, end, classId, sub, absent, absentName, by: substitute uid, subName, taskId }.
import { getDocs, setDoc, deleteDoc, addDoc, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, parse, isTeacher, isHod, isLead, isApprover, activeStaff, byUid } from '../core.js?v=202612251149';
import { tabs, pill, empty, csv, printDoc, rr } from '../money.js?v=202612251149';
import { className, classById } from '../academics.js?v=202612251149';
import { loadTT, ttAll, periodsOf, DAYS } from './timetable.js?v=202612251149';
import { postNews } from '../tpnews.js?v=202612251149';

const decides = () => S.isSuper || isApprover(S.me) || isHod(S.me) || isLead(S.me);
const dayOf = d => DAYS[(parse(d).getDay() + 6) % 7];
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const next = n => { const out = [], d = parse(today()); for (let i = 0; i < n; i++) { out.push(ymd(d)); d.setDate(d.getDate() + 1); } return out; };
const subName = (c, code) => (((classById(c) || {}).subjects || []).find(s => s.code === code) || {}).name || code;
const onLeave = (uid, date) => (S.leaves || []).some(l => l.uid === uid && ['approved', 'pending', 'pending_hod', 'pending_principal'].some(x => String(l.status).startsWith(x)) && l.from <= date && l.to >= date);

let A = null, key = '', busy = false, tab = 'need', TTasked = false;
async function reload() {
  if (busy) return; busy = true;
  try { A = {}; (await getDocs(C('adjust'))).docs.forEach(d => { A[d.id] = { id: d.id, ...d.data() }; }); } catch (x) { A = A || {}; toast(errMsg(x), true); }
  key = S.cid; busy = false; rr();
}
export const resetAdjust = () => { A = null; key = ''; TTasked = false; };
// Every lecture (date, class, period) a teacher on leave would take in the next 14 days.
function needs() {
  const TT = ttAll() || {}, out = [];
  for (const date of next(14)) {
    const day = dayOf(date); if (!DAYS.includes(day)) continue;
    for (const [c, t] of Object.entries(TT)) for (const [k, v] of Object.entries(t.grid || {})) {
      const [d, p] = k.split('|'); if (d !== day || !v.fac || !onLeave(v.fac, date)) continue;
      if (isHod(S.me) && !isApprover(S.me) && !S.isSuper && (classById(c) || {}).dept && (classById(c) || {}).dept !== S.me.dept) continue;
      const pr = periodsOf(c)[+p] || [], id = `${date}_${c}_${p}`;
      out.push({ id, date, day, p: +p, start: pr[0] || '', end: pr[1] || '', classId: c, sub: v.sub, room: v.room || '', absent: v.fac, done: A[id] });
    }
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}
// Free teachers for a slot, best first.
function free(n) {
  const TT = ttAll() || {}, busyNow = new Set(), k = `${n.day}|${n.p}`;
  for (const [c, t] of Object.entries(TT)) { const v = (t.grid || {})[k]; if (v && v.fac) busyNow.add(v.fac); }
  for (const a of Object.values(A)) if (a.date === n.date && a.p === n.p && a.by) busyNow.add(a.by);
  const month = n.date.slice(0, 7), load = {}; for (const a of Object.values(A)) if (a.date.slice(0, 7) === month) load[a.by] = (load[a.by] || 0) + 1;
  const dept = (classById(n.classId) || {}).dept || byUid(n.absent).dept;
  return activeStaff().filter(s => isTeacher(s) && s.id !== n.absent && !busyNow.has(s.id) && !onLeave(s.id, n.date))
    .map(s => ({ s, same: s.dept === dept, teaches: ((classById(n.classId) || {}).subjects || []).some(x => x.faculty === s.id), load: load[s.id] || 0 }))
    .sort((a, b) => (b.teaches - a.teaches) || (b.same - a.same) || (a.load - b.load) || a.s.name.localeCompare(b.s.name));
}
const when = n => `${parse(n.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} · ${n.start}${n.end ? '–' + n.end : ''}`;
export default {
  render(el) {
    if (!A || key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    if (!ttAll() && !TTasked) { TTasked = true; loadTT(); }
    const N = decides() ? needs() : [], open = N.filter(n => !n.done), mine = Object.values(A).filter(a => a.by === S.uid && a.date >= today()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const T = []; if (decides()) T.push(['need', `Needs a substitute · ${open.length}`], ['done', 'Arranged']); T.push(['mine', `My arranged lectures · ${mine.length}`]);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    const arranged = Object.values(A).filter(a => a.date >= today()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    el.innerHTML = `<div class="vhead"><div><h1>Lecture adjustment</h1><p class="mut">Lectures of teachers on leave in the next 14 days, with free teachers suggested. Arranged lectures count in the substitute’s appraisal.</p></div></div>
      ${decides() ? `<div class="kpis k3"><div><span class="mut sm">Need a substitute</span><b class="${open.length ? 'warn' : ''}">${open.length}</b></div><div><span class="mut sm">Arranged (next 14 days)</span><b>${N.filter(n => n.done).length}</b></div><div><span class="mut sm">Teachers on leave</span><b>${new Set(N.map(n => n.absent)).size}</b></div></div>` : ''}
      ${tabs(T, tab, 'data-adt')}
      ${tab === 'need' ? (open.length ? `<div class="scroll"><table class="staff"><thead><tr><th>When</th><th>Class · subject</th><th>Teacher on leave</th><th>Substitute</th></tr></thead><tbody>${open.map(n => { const F = free(n);
          return `<tr><td><b>${esc(when(n))}</b></td><td>${esc(className(classById(n.classId)))}<br><span class="sm mut">${esc(n.sub)} · ${esc(subName(n.classId, n.sub))}${n.room ? ' · room ' + esc(n.room) : ''}</span></td><td>${esc(byUid(n.absent).name || '')}</td>
          <td><div class="row" style="gap:6px"><select data-adsel="${n.id}" aria-label="Substitute"><option value="">${F.length ? 'Pick a free teacher' : 'Nobody free this period'}</option>${F.map(x => `<option value="${x.s.id}">${esc(x.s.name)}${x.teaches ? ' · teaches this class' : x.same ? ' · same dept' : ''}${x.load ? ` · ${x.load} this month` : ''}</option>`).join('')}</select>${F[0] ? `<button class="pri sm" data-ad="go:${n.id}">Arrange</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>` : empty('No lectures need a substitute in the next 14 days.'))
      : tab === 'done' ? (arranged.length ? `<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button data-ad="print">Print today’s adjustments</button><button data-ad="csv">Export</button></div><div class="scroll"><table class="staff"><thead><tr><th>When</th><th>Class · subject</th><th>On leave</th><th>Substitute</th><th></th></tr></thead><tbody>${arranged.map(a => `<tr><td>${esc(when(a))}</td><td>${esc(className(classById(a.classId)))} · ${esc(a.sub)}</td><td>${esc(a.absentName || '')}</td><td><b>${esc(a.subName || '')}</b></td><td>${decides() ? `<button class="link sm" data-ad="undo:${a.id}">Cancel</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing arranged yet.'))
      : (mine.length ? `<div class="card"><ul class="dutyl">${mine.map(a => `<li class="dutyli${a.date === today() ? ' now' : ''}"><div class="dd"><b>${parse(a.date).getDate()}</b><span>${parse(a.date).toLocaleDateString('en-IN', { month: 'short' })}</span></div><div class="dx"><b>${esc(className(classById(a.classId)))} · ${esc(a.sub)}</b><span class="sm mut">${esc(a.start)}–${esc(a.end)}${a.room ? ' · room ' + esc(a.room) : ''} · for ${esc(a.absentName || '')}</span></div></li>`).join('')}</ul></div>` : empty('No lectures arranged for you.'))}`;
  }
};
document.addEventListener('click', async e => {
  if (S.view !== 'adjust') return;
  const t = e.target.closest('[data-adt]'); if (t) { tab = t.dataset.adt; rr(); return; }
  const b = e.target.closest('[data-ad]'); if (!b) return; const [a, id] = b.dataset.ad.split(/:(.+)/);
  try {
    if (a === 'go') {
      const n = needs().find(x => x.id === id), sel = document.querySelector(`[data-adsel="${CSS.escape(id)}"]`), sub = sel && sel.value; if (!n) return;
      if (!sub) { toast('Pick a substitute first.', true); return; }
      const st = byUid(sub), ab = byUid(n.absent), title = `Arranged lecture: ${className(classById(n.classId))} · ${n.sub}, ${when(n)}`.slice(0, 140);
      const tk = await addDoc(C('tasks'), { title, detail: `In place of ${ab.name || ''}${n.room ? ' · room ' + n.room : ''}`, to: sub, toName: st.name || '', dept: st.dept || '', by: S.uid, byName: S.me.name, due: n.date, pri: 'high', cat: 'teaching', status: 'todo', notes: [], at: Date.now() });
      const rec = { date: n.date, day: n.day, p: n.p, start: n.start, end: n.end, room: n.room, classId: n.classId, sub: n.sub, absent: n.absent, absentName: ab.name || '', by: sub, subName: st.name || '', taskId: tk.id, arrangedBy: S.uid, at: Date.now() };
      await setDoc(D('adjust', id), rec); A[id] = { id, ...rec };
      await postNews({ kind: 'notice', title: `Arranged lecture: ${when(n)}`, text: `${className(classById(n.classId))} · ${n.sub} in place of ${ab.name || ''}`, link: '#adjust', aud: ['uid:' + sub] }).catch(() => {});
      toast(`${st.name} will take it. They have been told.`); rr();
    }
    if (a === 'undo') { const x = A[id]; await deleteDoc(D('adjust', id)); delete A[id]; if (x && x.taskId) await setDoc(D('tasks', x.taskId), { status: 'done', doneAt: Date.now(), notes: [{ by: S.uid, t: 'Adjustment cancelled', at: Date.now() }] }, { merge: true }).catch(() => {}); toast('Cancelled.'); rr(); }
    if (a === 'print' || a === 'csv') {
      const L = Object.values(A).filter(x => a === 'csv' ? x.date >= today() : x.date === today()).sort((p, q) => (p.date + p.start).localeCompare(q.date + q.start));
      const H = ['Date', 'Time', 'Class', 'Subject', 'Room', 'On leave', 'Substitute'], row = x => [x.date, `${x.start}–${x.end}`, className(classById(x.classId)), x.sub, x.room || '', x.absentName, x.subName];
      if (a === 'csv') csv('lecture adjustments.csv', [H, ...L.map(row)]); else printDoc('Lecture adjustments', `<h2>Lecture adjustments · ${parse(today()).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}<th>Sign</th></tr></thead><tbody>${L.map(x => `<tr>${row(x).map(v => `<td>${esc(v)}</td>`).join('')}<td></td></tr>`).join('') || '<tr><td colspan="8">No adjustments today.</td></tr>'}</tbody></table><div class="sig"><div>HOD</div><div>Principal</div></div>`);
    }
  } catch (x) { toast(errMsg(x), true); }
});
