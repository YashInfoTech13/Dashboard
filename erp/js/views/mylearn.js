// Student pages: notes and material, assignments (submit and see marks), class timetable, library books, mentor.
import { getDocs, getDoc, setDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, safeUrl } from '../core.js?v=202612261620';
import { empty, pill, rr } from '../money.js?v=202612261620';
import { prepare, openData } from '../files.js?v=202612261620';
import { classById } from '../academics.js?v=202612261620';
import { DAYS, unpack } from './timetable.js?v=202612261620';

const C1 = {}; // cache per page
const once = (k, f) => { if (!(k in C1)) { C1[k] = undefined; f().then(v => { C1[k] = v; rr(); }).catch(x => { C1[k] = null; console.warn(x); rr(); }); } return C1[k]; };
export const resetMyLearn = () => { for (const k in C1) delete C1[k]; };
const loading = '<p class="mut">Loading…</p>';
let subF = '', open = '', file = null;
const D0 = d => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
const DEF_PERIODS = [['09:00', '09:55'], ['10:00', '10:55'], ['11:00', '11:55'], ['12:30', '13:25'], ['13:30', '14:25'], ['14:30', '15:25']];
const subName = code => ((classById(S.me.classId) || {}).subjects || []).find(s => s.code === code)?.name || '';
const facName = id => ((S.roster || S.staff || []).find(s => s.id === id) || {}).name || '';
export default {
  render(el) {
    const v = S.view, me = S.me;
    if (v === 'mynotes') {
      const L = once('notes', async () => (await getDocs(query(C('material'), where('classId', '==', me.classId)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at));
      if (L === undefined) { el.innerHTML = loading; return; }
      const subs = [...new Set((L || []).map(m => m.sub))], F = (L || []).filter(m => !subF || m.sub === subF);
      el.innerHTML = `<div class="vhead"><div><h1>Notes &amp; material</h1><p class="mut">Notes, slides, question banks and links your teachers share for your class.</p></div></div>
        ${subs.length > 1 ? `<div class="row chips" style="margin-bottom:10px"><button class="chip${!subF ? ' on' : ''}" data-msub="">All</button>${subs.map(s => `<button class="chip${subF === s ? ' on' : ''}" data-msub="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
        ${F.length ? `<div class="mlist">${F.map(m => `<div class="card mitem"><div><span class="tag">${esc(m.sub)}</span> <span class="sm mut">${esc(m.kind || '')}${m.unit ? ' · ' + esc(m.unit) : ''}</span><h3>${esc(m.title)}</h3>${m.desc ? `<p class="sm">${esc(m.desc)}</p>` : ''}<p class="sm mut">${esc(m.facName || '')} · ${D0(new Date(m.at).toISOString().slice(0, 10))}</p></div>
          <div class="row">${m.fileName ? `<button class="pri" data-mfile="${m.id}">Open ${esc(m.fileName.split('.').pop().toUpperCase())}</button>` : ''}${m.link ? `<a class="btn" href="${esc(safeUrl(m.link))}" target="_blank" rel="noopener">Open link ↗</a>` : ''}</div></div>`).join('')}</div>` : empty('Nothing shared yet. Your teachers’ notes appear here, and you get a pop-up when something new is shared.')}`;
      return;
    }
    if (v === 'myassign') {
      const L = once('asg', async () => { const [a, s] = await Promise.all([getDocs(query(C('assign'), where('classId', '==', me.classId))), getDocs(query(C('subs'), where('sid', '==', me.sid)))]); const mine = Object.fromEntries(s.docs.map(d => [d.data().aid, d.data()])); return a.docs.map(d => ({ id: d.id, ...d.data(), my: mine[d.id] })).sort((x, y) => x.due.localeCompare(y.due)); });
      if (L === undefined) { el.innerHTML = loading; return; }
      const todo = (L || []).filter(a => !a.my), done = (L || []).filter(a => a.my);
      const card = a => { const g = a.my && a.my.marks !== undefined && a.my.marks !== '', late = !a.my && a.due < today();
        return `<div class="card mitem${a.id === open ? ' on' : ''}"><div><span class="tag">${esc(a.sub)}</span> ${a.my ? (g ? pill(`Marks ${a.my.marks}${a.max ? ' / ' + a.max : ''}`, 'tl') : pill('Submitted', 'tl')) : late ? pill('Past due', 'cl') : pill('Due ' + fmt(a.due, { day: 'numeric', month: 'short' }), 'wip')}
          <h3>${esc(a.title)}</h3>${a.inst ? `<p class="sm" style="white-space:pre-wrap">${esc(a.inst)}</p>` : ''}<p class="sm mut">${esc(a.facName || '')} · due ${D0(a.due)}${a.max ? ' · out of ' + a.max : ''}</p>
          ${a.fileName ? `<button class="link sm" data-afile="${a.id}">Attachment: ${esc(a.fileName)}</button>` : ''}${g && a.my.fb ? `<p class="rdback" style="margin-top:8px"><b>Feedback:</b> ${esc(a.my.fb)}</p>` : ''}</div>
          ${g ? '' : `<div><button class="${a.my ? '' : 'pri'}" data-aopen="${a.id}">${a.my ? 'Change my work' : 'Submit work'}</button></div>`}
          ${a.id === open && !g ? `<form class="fgrid" id="asgSub" data-aid="${a.id}" style="width:100%;margin-top:10px"><div class="wide"><label>Your answer or a note to your teacher</label><textarea name="text" rows="4" maxlength="5000">${esc((a.my || {}).text || '')}</textarea></div>
            <div class="wide"><label>File (PDF, photo or document, under 700 KB)</label><div class="row"><label class="btn up">Choose file<input type="file" id="asgFile" accept=".pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" hidden></label><span class="sm mut" id="asgFileName">${file ? esc(file.name) : (a.my || {}).file || 'No file'}</span></div></div>
            <div class="save wide"><button class="pri">Hand in</button>${a.due < today() ? '<span class="sm">It is past the due date: it will be marked late.</span>' : ''}</div></form>` : ''}</div>`; };
      el.innerHTML = `<div class="vhead"><div><h1>Assignments</h1><p class="mut">Hand in your work here and see your marks and feedback.</p></div></div>
        <div class="tpk"><div class="card"><b>${todo.filter(a => a.due >= today()).length}</b><span>To do</span></div><div class="card"><b>${todo.filter(a => a.due < today()).length}</b><span>Past due</span></div><div class="card"><b>${done.length}</b><span>Handed in</span></div><div class="card"><b>${done.filter(a => a.my.marks !== undefined && a.my.marks !== '').length}</b><span>Graded</span></div></div>
        ${(L || []).length ? `<h2>To do</h2>${todo.length ? `<div class="mlist">${todo.map(card).join('')}</div>` : '<p class="mut">Nothing to do. Well done!</p>'}<h2>Handed in</h2>${done.length ? `<div class="mlist">${done.slice().reverse().map(card).join('')}</div>` : '<p class="mut">Nothing yet.</p>'}` : empty('No assignments yet.')}`;
      return;
    }
    if (v === 'mytt') {
      const t = once('tt', async () => { const d = await getDoc(D('timetables', me.classId)); return d.exists() ? d.data() : null; });
      if (t === undefined) { el.innerHTML = loading; return; }
      if (!t) { el.innerHTML = `<div class="vhead"><div><h1>Timetable</h1></div></div>${empty('Your class timetable has not been published yet.')}`; return; }
      const P = unpack(t).periods || DEF_PERIODS, td = DAYS[(new Date().getDay() + 6) % 7];
      el.innerHTML = `<div class="vhead"><div><h1>Timetable</h1><p class="mut">Your class’s week. Today is highlighted.</p></div></div>
        <div class="scroll"><table class="staff ttgrid"><thead><tr><th>Day</th>${P.map(p => `<th>${esc(p[0])}–${esc(p[1])}</th>`).join('')}</tr></thead><tbody>
        ${DAYS.map(d => `<tr class="${d === td ? 'sel' : ''}"><td><b>${d}</b></td>${P.map((_, i) => { const c = (t.grid || {})[`${d}|${i}`]; return `<td>${c ? `<b>${esc(c.sub)}</b><br><span class="sm">${esc(subName(c.sub))}</span>${c.room ? `<br><span class="sm mut">Room ${esc(c.room)}</span>` : ''}` : '<span class="mut">—</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
      return;
    }
    if (v === 'mylib') {
      const L = once('lib', async () => (await getDocs(query(C('loans'), where('whoId', '==', me.sid)))).docs.map(d => d.data()).sort((a, b) => String(b.issued).localeCompare(String(a.issued))));
      if (L === undefined) { el.innerHTML = loading; return; }
      const out = (L || []).filter(l => !l.returned), od = out.filter(l => l.due < today());
      el.innerHTML = `<div class="vhead"><div><h1>Library</h1><p class="mut">Books issued to you and their due dates.</p></div></div>
        <div class="tpk"><div class="card"><b>${out.length}</b><span>With you now</span></div><div class="card"><b>${od.length}</b><span>Overdue</span></div><div class="card"><b>${(L || []).length}</b><span>Borrowed in all</span></div></div>
        ${(L || []).length ? `<div class="scroll"><table class="staff"><thead><tr><th>Book</th><th>Issued</th><th>Due</th><th>Status</th></tr></thead><tbody>${L.map(l => `<tr><td><b>${esc(l.title)}</b>${l.acc ? ` <span class="sm mut">${esc(l.acc)}</span>` : ''}</td><td>${D0(l.issued)}</td><td>${D0(l.due)}</td><td>${l.returned ? pill('Returned ' + D0(l.returned)) : l.due < today() ? pill('Overdue', 'cl') : pill('With you', 'wip')}</td></tr>`).join('')}</tbody></table></div>` : empty('No books borrowed yet.')}`;
      return;
    }
    if (v === 'mymentor') {
      const m = once('mentor', async () => { const d = await getDoc(D('mentees', me.sid)); return d.exists() ? d.data() : null; });
      if (m === undefined) { el.innerHTML = loading; return; }
      el.innerHTML = `<div class="vhead"><div><h1>My mentor</h1><p class="mut">Your mentor guides you through college: studies, attendance, career and anything that worries you.</p></div></div>
        ${m && m.mentor ? `<div class="card mentorc"><div class="av">${esc((m.mentorName || facName(m.mentor) || '?').split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div><h2 style="margin:0">${esc(m.mentorName || facName(m.mentor))}</h2><p class="mut" style="margin:4px 0 0">Your mentor. Meet them for help with studies, attendance, career plans, or anything else. You can also raise a concern in Helpdesk.</p></div></div>` : empty('A mentor has not been assigned to you yet. Your college assigns one soon.')}`;
    }
  }
};
document.addEventListener('click', async e => {
  if (!S.me || !S.me.student) return;
  const b = e.target.closest('[data-msub]'); if (b) { subF = b.dataset.msub; rr(); return; }
  const f = e.target.closest('[data-mfile]'); if (f) { try { const d = await getDoc(D('matfiles', f.dataset.mfile)); if (d.exists()) openData(d.data().data, d.data().name); else toast('The file is not there any more.', true); } catch (x) { toast(errMsg(x), true); } return; }
  const af = e.target.closest('[data-afile]'); if (af) { try { const d = await getDoc(D('matfiles', 'a_' + af.dataset.afile)); if (d.exists()) openData(d.data().data, d.data().name); } catch (x) { toast(errMsg(x), true); } return; }
  const o = e.target.closest('[data-aopen]'); if (o) { open = open === o.dataset.aopen ? '' : o.dataset.aopen; file = null; rr(); }
});
document.addEventListener('change', async e => { if (!S.me || !S.me.student || e.target.id !== 'asgFile' || !e.target.files[0]) return; try { file = await prepare(e.target.files[0]); document.getElementById('asgFileName').textContent = file.name; } catch (x) { toast(x.message, true); e.target.value = ''; } });
document.addEventListener('submit', async e => {
  if (!S.me || !S.me.student || e.target.id !== 'asgSub') return; e.preventDefault(); const f = e.target, aid = f.dataset.aid, a = (C1.asg || []).find(x => x.id === aid); if (!a) return;
  const text = f.text.value.trim(); if (!text && !file && !(a.my || {}).file) { toast('Write something or attach your file.', true); return; }
  const btn = f.querySelector('.pri'), id = `${aid}_${S.me.sid}`; btn.disabled = true;
  try {
    const rec = { aid, sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, text, file: file ? file.name : (a.my || {}).file || '', at: Date.now(), late: a.due < today() };
    if (file) await setDoc(D('subfiles', id), { ...file, sid: S.me.sid, classId: S.me.classId, uid: S.uid, at: Date.now() });
    await setDoc(D('subs', id), rec); a.my = rec; open = ''; file = null; toast(rec.late ? 'Handed in (late).' : 'Handed in. Your teacher will grade it.'); rr();
  } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
});
