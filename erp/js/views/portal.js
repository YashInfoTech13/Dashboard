// Student portal — what a student sees after scanning their card and signing in:
// their ID card and benefits, timetable, online tests, exams and hall ticket, results and attendance, fees.
import { newsBanner, mountNews } from '../tpnews.js?v=202612261313';
import { getDoc, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, setting, toast, errMsg, fmt, today } from '../core.js?v=202612261313';
import { empty, pill, rs, rr, printDoc } from '../money.js?v=202612261313';
import { className, classById, pct, bar, sessions } from '../academics.js?v=202612261313';
import { myCard, myCardHtml } from './idcards.js?v=202612261313';
import { hasPhoto, photoPrompt, photoKnown } from '../photo.js?v=202612261313';
import { loadOffers } from '../cardkit.js?v=202612261313';
import { studentTests, testsListHtml, startTest, paperHtml, saveAnswer, tabLeft, submitTest, inTest } from './tests.js?v=202612261313';
import { ticket, dd } from './examcell.js?v=202612261313';
import { studentForms, studentFormHtml, submitStudent } from './feedback.js?v=202612261313';

const cache = {};
const once = (k, fn) => { if (!(k in cache)) { cache[k] = undefined; fn().then(v => { cache[k] = v; rr(); }).catch(x => { cache[k] = null; toast(errMsg(x), true); rr(); }); } return cache[k]; };
const loading = '<p class="mut">Loading…</p>';
export const SVIEWS = ['my', 'mycard', 'mytests', 'myexams', 'myresults', 'myfees', 'mynotices', 'myhelp', 'myfeedback', 'mycerts', 'myplace', 'mynotes', 'myassign', 'mytt', 'mylib', 'mymentor', 'myprojects', 'mycal', 'myleave', 'mywell', 'mysafety', 'myconnect', 'mypassport', 'myhostel', 'mybus', 'mycanteen', 'myelect', 'myexamform'];
export const SNAV = [['My college'], ['my', 'Home', '⌂'], ['mytt', 'Timetable', '▦'], ['mycal', 'Academic calendar', '▦'], ['myleave', 'Leave & on-duty', '◷'], ['mywell', 'How am I doing', '♡'], ['mysafety', 'Safety & SOS', '⛨'], ['Learning'], ['mynotes', 'Notes & material', '❐'], ['myassign', 'Assignments', '✎'], ['myprojects', 'Projects & hackathons', '⚙'], ['Tests'], ['mytests', 'Tests', '✎'], ['Exams'], ['myexams', 'Exams', '✚'], ['myexamform', 'Exam form & revaluation', '✎'], ['myelect', 'Electives', '☷'], ['Results'], ['myresults', 'Results', '◎'], ['Careers'], ['myconnect', 'Alumni & careers', '⇆'], ['mypassport', 'My skill passport', '★'], ['myplace', 'Placements', '⚑'], ['More'], ['mycard', 'ID card', '▭'], ['myhostel', 'Hostel', '⌂'], ['mybus', 'My bus', '⛟'], ['mycanteen', 'Canteen', '☕'], ['myfees', 'Fees', '₹'], ['mynotices', 'Notices', '✉'], ['myfeedback', 'Feedback', '☆'], ['mycerts', 'Certificates', '❏'], ['mylib', 'Library', '❒'], ['mymentor', 'My mentor', '◉'], ['myhelp', 'Helpdesk', '?']];
const cls = () => classById(S.me.classId);

export default {
  render(el) {
    const v = S.view, me = S.me;
    if (v === 'my') {
      if (!photoKnown()) hasPhoto().then(h => { if (!h || !(photoKnown() || {}).sign) rr(); });
    mountNews(rr);
      const card = once('card', myCard), offs = once('offers', () => loadOffers(S.cid, 'student')), t = once('tests', studentTests), ex = once('exams', loadExams);
      const open = t ? t.ts.filter(x => Date.now() >= x.start && Date.now() <= x.end && !(t.mine[x.id] || {}).submittedAt) : [];
      const next = ex ? ex.flatMap(e => (e.papers || []).filter(p => p.classId === me.classId && p.date >= today()).map(p => ({ ...p, e: e.name }))).sort((a, b) => a.date.localeCompare(b.date))[0] : null;
      el.innerHTML = `<div class="vhead"><div><h1>Hello, ${esc(me.name.split(' ')[0])}</h1><p class="mut">${esc(className(cls()))}${me.roll ? ' · Roll ' + esc(me.roll) : ''}</p></div></div>
        ${newsBanner()}${photoPrompt()}${open.length ? `<div class="card hl"><b>${open.length} online test${open.length > 1 ? 's are' : ' is'} open now.</b> <a class="btn pri" href="#mytests">Take ${open.length > 1 ? 'them' : 'it'}</a></div>` : ''}
        ${next ? `<div class="card"><b>Next exam:</b> ${esc(next.sub)} ${esc(next.subName || '')} on ${fmt(next.date, { weekday: 'long', day: 'numeric', month: 'short' })}, ${esc(next.session)} <a href="#myexams">Hall ticket</a></div>` : ''}
        <div class="cards2"><div>${card === undefined ? loading : myCardHtml(card, (offs || []))}</div><div class="card"><h3 style="margin-top:0">Quick links</h3><ul class="qlinks"><li><a href="#myplace">Placements, internships and hackathons</a></li><li><a href="#mytests">Online tests in the ERP</a></li><li><a href="${esc(dd().exam)}" target="_blank" rel="noopener">Proctored exams on Exam DivyaDrishti ↗</a></li><li><a href="#myresults">Results and attendance</a></li><li><a href="#myfees">Fees</a></li><li><a href="#mycerts">Ask for a bonafide or other certificate</a></li><li><a href="#myhelp">Helpdesk and grievances</a></li></ul></div></div>`;
      return;
    }
    if (v === 'mycard') { const card = once('card', myCard), offs = once('offers', () => loadOffers(S.cid, 'student')); el.innerHTML = `<div class="vhead"><div><h1>My ID card</h1><p class="mut">Show this, or the printed card, at the gate, library and exam hall.</p></div></div>${card === undefined ? loading : myCardHtml(card, offs || [])}`; return; }
    if (v === 'mytests') {
      if (inTest()) { el.innerHTML = paperHtml(); return; }
      const t = once('tests', studentTests);
      el.innerHTML = `<div class="vhead"><div><h1>Online tests</h1><p class="mut">Tests your teachers set in the ERP. Proctored exams run on Exam DivyaDrishti.</p></div><a class="btn" href="${esc(dd().exam)}" target="_blank" rel="noopener">Exam DivyaDrishti ↗</a></div>${t === undefined ? loading : testsListHtml(t || { ts: [], mine: {} })}`;
      return;
    }
    if (v === 'myexams') {
      const ex = once('exams', loadExams), stu = once('stu', loadMe);
      el.innerHTML = `<div class="vhead"><div><h1>Exams & hall ticket</h1><p class="mut">Your exam timetable, seat and hall ticket.</p></div></div>${ex === undefined ? loading : (ex || []).length ? ex.map(e => { const ps = (e.papers || []).filter(p => p.classId === me.classId).sort((a, b) => (a.date || '').localeCompare(b.date || '')), seat = (e.seats || {})[me.sid];
        return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(e.name)}</h2><button class="pri" data-pt="ht:${e.id}">Print hall ticket</button></div><p class="sm">Seat: <b>${seat ? esc(seat.r + ' · ' + seat.s) : 'announced soon'}</b></p>
          <table class="mini"><thead><tr><th>Date</th><th>Session</th><th>Subject</th></tr></thead><tbody>${ps.map(p => `<tr><td>${p.date ? fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'To be announced'}</td><td>${esc(p.session)}</td><td>${esc(p.sub)} · ${esc(p.subName || '')}</td></tr>`).join('')}</tbody></table></div>`; }).join('') : empty('No exams published for your class yet.')}`;
      void stu; return;
    }
    if (v === 'myresults') {
      const r = once('results', async () => { const sn = await getDocs(query(C('results'), where('sid', '==', me.sid))); return sn.docs.map(d => d.data()).sort((a, b) => b.sem - a.sem); }), a = once('att', loadAtt);
      el.innerHTML = `<div class="vhead"><div><h1>Results & attendance</h1></div></div>
        <div class="card"><h2 style="margin-top:0">Attendance</h2>${a === undefined ? loading : a && a.total ? `<p><b class="big">${a.p}%</b> present · ${a.present} of ${a.total} lectures ${a.p < (+setting('attendanceTarget') || 75) ? `<span class="bad">· below the ${setting('attendanceTarget') || 75}% needed</span>` : ''}</p>${Object.entries(a.bySub).map(([s, x]) => `<div class="row sm"><span style="width:90px">${esc(s)}</span>${bar(pct(x.p, x.n), pct(x.p, x.n) < 75)}<span>${pct(x.p, x.n)}%</span></div>`).join('')}` : '<p class="mut">No attendance yet.</p>'}</div>
        ${r === undefined ? loading : (r || []).length ? r.map(x => `<div class="card"><h2 style="margin-top:0">Semester ${x.sem} results</h2><table class="mini"><thead><tr><th>Exam</th><th>Subject</th><th class="r">Marks</th></tr></thead><tbody>${x.rows.map(y => `<tr><td>${esc(y.examName)}</td><td>${esc(y.sub)} · ${esc(y.subName)}</td><td class="r">${y.score === 'AB' ? 'Absent' : `${y.score} / ${y.max}`}</td></tr>`).join('')}</tbody></table></div>`).join('') : empty('Results will appear here once the exam cell publishes them.')}`;
      return;
    }
    if (v === 'mynotices') {
      const n = once('notices', async () => { const sn = await getDocs(query(C('notices'), where('audience', 'in', ['students', 'campus']))); return sn.docs.map(d => d.data()).filter(x => !x.expires || x.expires >= today()).sort((a, b) => (b.pinned - a.pinned) || b.at - a.at); });
      el.innerHTML = `<div class="vhead"><div><h1>Notices</h1><p class="mut">From your college.</p></div></div>${n === undefined ? loading : (n || []).length ? n.map(x => `<article class="card notice${x.pinned ? ' pin' : ''}"><h3 style="margin-top:0">${esc(x.title)}</h3><p style="white-space:pre-wrap">${esc(x.body)}</p><p class="sm mut">${esc(x.byName || '')} · ${new Date(x.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p></article>`).join('') : empty('No notices right now.')}`;
      return;
    }
    if (v === 'myfeedback') {
      const fs = once('fb', studentForms);
      el.innerHTML = `<div class="vhead"><div><h1>Feedback on teaching</h1><p class="mut">Tell your college how each subject is taught. Anonymous: your name is never shown.</p></div></div>${fs === undefined ? loading : (fs || []).length ? fs.map(studentFormHtml).join('') : empty('No feedback form is open for your class right now.')}`;
      return;
    }
    if (v === 'myfees') {
      const f = once('fees', async () => { const sn = await getDocs(query(C('fees'), where('sid', '==', me.sid))); return sn.docs.map(d => d.data()); });
      el.innerHTML = `<div class="vhead"><div><h1>Fees</h1></div></div>${f === undefined ? loading : (f || []).length ? f.map(l => { const due = (l.total || 0) - (l.concession || 0) - (l.paid || 0); return `<div class="card"><h2 style="margin-top:0">${esc(l.ay)}</h2><div class="kpis k4"><div><span class="mut sm">Total</span><b>${rs(l.total)}</b></div><div><span class="mut sm">Paid</span><b>${rs(l.paid)}</b></div><div><span class="mut sm">Concession</span><b>${rs(l.concession)}</b></div><div><span class="mut sm">Due</span><b class="${due > 0 ? 'bad' : ''}">${rs(due)}</b></div></div>
        ${(l.payments || []).length ? `<table class="mini"><thead><tr><th>Receipt</th><th>Date</th><th>Mode</th><th class="r">Amount</th></tr></thead><tbody>${l.payments.map(p => `<tr><td>${esc(p.no || '')}</td><td>${esc(p.date || '')}</td><td>${esc(p.mode || '')}</td><td class="r">${rs(p.amount)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`; }).join('') : empty('No fee details yet.')}`;
    }
  }
};
async function loadExams() { const sn = await getDocs(query(C('examsched'), where('classIds', 'array-contains', S.me.classId), where('status', '==', 'published'))); return sn.docs.map(d => ({ id: d.id, ...d.data() })); }
async function loadMe() { const s = await getDoc(D('students', S.me.sid)); return s.exists() ? { id: s.id, ...s.data() } : {}; }
async function loadAtt() {
  const sn = await getDocs(query(C('attendance'), where('classId', '==', S.me.classId))), ss = sessions(sn.docs.map(d => d.data())), bySub = {};
  let present = 0; for (const s of ss) { const p = !s.absent.has(S.me.sid); present += p; bySub[s.sub] = bySub[s.sub] || { p: 0, n: 0 }; bySub[s.sub].n++; bySub[s.sub].p += p; }
  return { total: ss.length, present, p: pct(present, ss.length), bySub };
}
document.addEventListener('erp-photo', () => { delete cache.card; delete cache.stu; });
export const resetPortal = () => { for (const k in cache) delete cache[k]; };

document.addEventListener('click', async e => {
  if (!S.me || !S.me.student) return;
  const b = e.target.closest('[data-st],[data-pt]'); if (!b) return;
  try {
    if (b.dataset.st && b.dataset.st.startsWith('start:')) { const t = cache.tests.ts.find(x => x.id === b.dataset.st.slice(6)); b.disabled = true; await startTest(t); rr(); window.scrollTo(0, 0); }
    if (b.dataset.pt && b.dataset.pt.startsWith('ht:')) { const e2 = cache.exams.find(x => x.id === b.dataset.pt.slice(3)), me = cache.stu || await loadMe(); printDoc('Hall ticket', ticket(e2, cls(), { ...me, id: S.me.sid }, (e2.papers || []).filter(p => p.classId === S.me.classId))); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('change', e => { if (S.me && S.me.student && e.target.closest('#paper') && e.target.type === 'radio') { saveAnswer(+e.target.name.slice(1), +e.target.value); const n = document.querySelectorAll('#paper .pq > li').length, a = new Set([...document.querySelectorAll('#paper input:checked')].map(i => i.name)).size; const m = document.querySelector('#paper .save .mut'); if (m) m.textContent = `${a} of ${n} answered`; } });
document.addEventListener('submit', async e => {
  if (!e.target.dataset.fbs || !S.me || !S.me.student) return; e.preventDefault(); const f = (cache.fb || []).find(x => x.id === e.target.dataset.fbs), b = e.target.querySelector('.pri'); b.disabled = true;
  try { await submitStudent(f, e.target); f.done = true; toast('Thank you. Your feedback is in.'); rr(); } catch (x) { toast(errMsg(x), true); b.disabled = false; }
});
document.addEventListener('submit', async e => { if (e.target.id !== 'paper') return; e.preventDefault(); const b = e.target.querySelector('.pri'); b.disabled = true; try { await submitTest(false); delete cache.tests; rr(); } catch (x) { toast(errMsg(x), true); b.disabled = false; } });
document.addEventListener('visibilitychange', () => { if (document.hidden && inTest()) tabLeft(); });
window.addEventListener('blur', () => { if (inTest() && !document.hidden) tabLeft(); });
