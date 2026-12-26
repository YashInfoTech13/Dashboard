// Academic calendar (add-on "calendar"). One calendar for everyone: holidays from settings, exam papers from the
// exam cell, project milestones and audit deadlines appear by themselves; the office adds events, PTMs, vacations and
// deadlines. Staff see all; a student sees their own class's exams and the events meant for students.
// Data: acal/{id} = { title, type, from, to, aud: all|staff|students, classIds?, note, by }.
import { getDocs, addDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, setting, isApprover, parse } from '../core.js?v=202612261501';
import { empty, printDoc, rr, has, confirm2 } from '../money.js?v=202612261501';
import { className, classById } from '../academics.js?v=202612261501';
import { addonsOf } from '../modpick.js?v=202612261501';

export const TYPES = { holiday: ['Holiday', '#D14343'], exam: ['Exam', '#B45309'], event: ['Event', '#2D6BFF'], ptm: ['Parent meeting', '#0B6E70'], deadline: ['Deadline', '#8A4DFF'], vacation: ['Vacation', '#475569'], term: ['Term begins / ends', '#12205A'] };
const canEdit = () => S.isSuper || isApprover(S.me) || has('iqac') || has('exams');
const stu = () => !!(S.me && S.me.student);
const on = k => addonsOf(S.college).includes(k);
let E = null, key = '', busy = false, ym = today().slice(0, 7), form = false, typeF = '';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addM = (s, n) => { const d = new Date(s + '-01T00:00'); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); };
async function reload() {
  if (busy) return; busy = true;
  const out = [];
  try {
    const q = stu() ? query(C('acal'), where('aud', 'in', ['all', 'students'])) : C('acal');
    (await getDocs(q)).docs.forEach(d => { const x = { id: d.id, ...d.data() }; if (stu() && (x.classIds || []).length && !x.classIds.includes(S.me.classId)) return; out.push(x); });
  } catch (_) {}
  for (const h of setting('holidays') || []) if (/^\d{4}-\d{2}-\d{2}$/.test(h)) out.push({ id: 'h' + h, title: (setting('holidayNames') || {})[h] || 'Holiday', type: 'holiday', from: h, to: h, auto: 'Settings' });
  try {
    const q = stu() ? query(C('examsched'), where('classIds', 'array-contains', S.me.classId), where('status', '==', 'published')) : C('examsched');
    for (const d of (await getDocs(q)).docs) { const e = d.data(); for (const p of e.papers || []) { if (!p.date) continue; if (stu() && p.classId !== S.me.classId) continue; out.push({ id: 'x' + d.id + p.sub + p.classId, title: `${e.name}: ${p.sub}${stu() ? ' · ' + (p.subName || '') : ' · ' + (className(classById(p.classId)) || '')}`, type: 'exam', from: p.date, to: p.date, auto: 'Exam cell', note: p.session || '' }); } }
  } catch (_) {}
  if (!stu() && on('audit')) { try { (await getDocs(C('aterm'))).docs.forEach(d => { const t = d.data(); if (t.deadline) out.push({ id: 'a' + d.id, title: `Course files due · ${t.name}`, type: 'deadline', from: t.deadline, to: t.deadline, auto: 'Academic audit' }); }); } catch (_) {} }
  E = out; key = S.cid + (stu() ? S.uid : ''); busy = false; rr();
}
export const resetCal = () => { E = null; key = ''; };
const inDay = (e, d) => e.from <= d && (e.to || e.from) >= d;
const chip = e => `<span class="calchip" style="--c:${TYPES[e.type] ? TYPES[e.type][1] : '#475569'}" title="${esc(e.title)}">${esc(e.title)}</span>`;
function month(L) {
  const first = new Date(ym + '-01T00:00'), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = []; for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(d); }
  const t = today();
  return `<div class="calgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="calh">${x}</div>`).join('')}
    ${cells.map(d => { const s = ymd(d), ev = L.filter(e => inDay(e, s)); return `<div class="calc${s.slice(0, 7) !== ym ? ' out' : ''}${s === t ? ' now' : ''}${d.getDay() === 0 || ev.some(e => e.type === 'holiday') ? ' off' : ''}"><b>${d.getDate()}</b>${ev.slice(0, 3).map(chip).join('')}${ev.length > 3 ? `<span class="sm mut">+${ev.length - 3} more</span>` : ''}</div>`; }).join('')}</div>`;
}
function upcoming(L) {
  const t = today(), U = L.filter(e => (e.to || e.from) >= t).sort((a, b) => a.from.localeCompare(b.from)).slice(0, 25);
  return U.length ? `<ul class="calup">${U.map(e => `<li><span class="dot" style="background:${(TYPES[e.type] || [0, '#475569'])[1]}"></span><div><b>${esc(e.title)}</b><span class="sm mut">${fmtR(e)} · ${esc((TYPES[e.type] || ['Other'])[0])}${e.auto ? ' · from ' + esc(e.auto) : ''}${e.note ? ' · ' + esc(e.note) : ''}</span></div>${canEdit() && !e.auto ? `<button class="link sm" data-cal="del:${e.id}" aria-label="Delete">✕</button>` : ''}</li>`).join('')}</ul>` : '<p class="mut">Nothing coming up.</p>';
}
const fmtD = s => parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const fmtR = e => (e.to && e.to !== e.from ? `${fmtD(e.from)} – ${fmtD(e.to)}` : parse(e.from).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }));
export default {
  render(el) {
    if (!E || key !== S.cid + (stu() ? S.uid : '')) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const L = E.filter(e => !typeF || e.type === typeF), mLabel = new Date(ym + '-01T00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const cnt = k => E.filter(e => e.type === k && e.from.slice(0, 7) === ym).length;
    el.innerHTML = `<div class="vhead"><div><h1>Academic calendar</h1><p class="mut">Holidays, exams, events and deadlines${stu() ? ' for your class' : ' for the whole college'}. Exam dates and holidays appear by themselves.</p></div>
      <div class="acts">${canEdit() ? '<button class="pri" data-cal="new">+ Add to calendar</button>' : ''}<button data-cal="print">Print year planner</button></div></div>
      ${form ? `<form class="card" id="calF"><div class="fgrid"><div class="wide"><label>What *</label><input name="title" required maxlength="100" placeholder="e.g. Annual sports day"></div>
        <div><label>Type</label><select name="type">${Object.entries(TYPES).filter(([k]) => k !== 'exam').map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>
        <div><label>From *</label><input name="from" type="date" required></div><div><label>To</label><input name="to" type="date"></div>
        <div><label>Who sees it</label><select name="aud"><option value="all">Everyone</option><option value="staff">Staff only</option><option value="students">Students only</option></select></div>
        <div class="wide"><label>Only for classes (leave empty for all)</label><select name="cls" multiple size="3">${(S.classes || []).map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div>
        <div class="wide"><label>Note</label><input name="note" maxlength="200"></div></div><div class="save"><button class="pri">Add</button><button type="button" data-cal="close">Close</button></div></form>` : ''}
      <div class="calwrap"><div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div class="row"><button data-cal="m:-1" aria-label="Previous month">‹</button><h2 style="margin:0;min-width:180px;text-align:center">${esc(mLabel)}</h2><button data-cal="m:1" aria-label="Next month">›</button><button class="sm" data-cal="m:0">Today</button></div>
        <div class="row chips">${[['', 'All'], ...Object.entries(TYPES).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<button class="chip${typeF === k ? ' on' : ''}" data-calt="${k}">${l}${k && cnt(k) ? ` ${cnt(k)}` : ''}</button>`).join('')}</div></div>${month(L)}</div>
      <div class="card"><h2 style="margin-top:0">Coming up</h2>${upcoming(L)}</div></div>`;
  }
};
document.addEventListener('click', async e => {
  if (!['acal', 'mycal'].includes(S.view)) return;
  const t = e.target.closest('[data-calt]'); if (t) { typeF = t.dataset.calt; rr(); return; }
  const b = e.target.closest('[data-cal]'); if (!b) return; const [a, x] = b.dataset.cal.split(':');
  if (a === 'm') { ym = +x === 0 ? today().slice(0, 7) : addM(ym, +x); rr(); }
  if (a === 'new') { form = !form; rr(); }
  if (a === 'close') { form = false; rr(); }
  if (a === 'del') { if (!confirm2(b)) return; try { await deleteDoc(D('acal', x)); E = E.filter(y => y.id !== x); toast('Removed.'); rr(); } catch (y) { toast(errMsg(y), true); } }
  if (a === 'print') {
    const y0 = ym.slice(0, 4), months = Array.from({ length: 12 }, (_, i) => addM(`${+ym.slice(5, 7) >= 6 ? y0 : +y0 - 1}-06`, i));
    printDoc('Academic calendar', `<h2>Academic calendar ${months[0].slice(0, 4)}–${months[11].slice(0, 4)} · ${esc(setting('orgName') || '')}</h2>${months.map(m => { const L = E.filter(e => e.from.slice(0, 7) <= m && (e.to || e.from).slice(0, 7) >= m).sort((a, b) => a.from.localeCompare(b.from)); return L.length ? `<h3>${new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3><table><tbody>${L.map(e => `<tr><td style="width:130px">${fmtR(e)}</td><td>${esc(e.title)}</td><td style="width:120px">${esc((TYPES[e.type] || ['Other'])[0])}</td></tr>`).join('')}</tbody></table>` : ''; }).join('')}`);
  }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'acal' || e.target.id !== 'calF') return; e.preventDefault(); const f = e.target;
  const rec = { title: f.title.value.trim(), type: f.type.value, from: f.from.value, to: f.to.value && f.to.value >= f.from.value ? f.to.value : f.from.value, aud: f.aud.value, classIds: [...f.cls.selectedOptions].map(o => o.value), note: f.note.value.trim(), by: S.uid, at: Date.now() };
  try { const r = await addDoc(C('acal'), rec); E.push({ id: r.id, ...rec }); form = false; ym = rec.from.slice(0, 7); toast('Added to the calendar.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
