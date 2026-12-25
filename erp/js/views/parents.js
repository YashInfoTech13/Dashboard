// Parent app (add-on "parents"). A parent signs in with their own Parent ID (P + the child's Student ID) and sees, from
// home: attendance (overall, this month, the latest absences), marks, fees due, leave and on-duty, hostel and outpasses,
// the bus, and can message the class teacher. Class teachers answer in "Parent messages".
// Data: plogins/{uid} = { sid, classId, child, name, idNo, active, mustChange }, users/{uid} = { cid, parent: true, sid },
//       psum/{sid} = { att: { 'date|sub|lec': 1 present / 0 absent }, mk: { 'sem|type|sub': [marks, max] } } kept by attendance and marks,
//       pmsg/{id} = { sid, classId, child, puid, pname, text, replies: [{ by, name, t, at }], status, at }.
import { getDocs, getDoc, addDoc, updateDoc, query, where, arrayUnion, doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, fmt, DOMAIN, toEmp, genPw, loginFor, loginKey, appUrl, isApprover, isLead } from '../core.js?v=202612251119';
import { tabs, pill, empty, rr, printDoc, rs } from '../money.js?v=202612251119';
import { className, classById, examName } from '../academics.js?v=202612251119';
import { addonsOf } from '../modpick.js?v=202612251119';

export const PVIEWS = ['pchild', 'pmsg', 'psafety', 'pnotices'];
export const PANAV = [['My child'], ['pchild', 'Overview', '⌂'], ['pmsg', 'Message the teacher', '✉'], ['psafety', 'Safety & SOS', '⛨']];
const on = () => addonsOf(S.college).includes('parents');

// ---------- kept up to date by attendance and marks (staff side) ----------
export function psumAttendance(batch, roll, absentSet, key) {
  if (!on()) return;
  for (const s of roll) batch.set(D('psum', s.id), { att: { [key]: absentSet.has(s.id) ? 0 : 1 }, at: Date.now() }, { merge: true });
}
export function psumMarks(batch, sem, type, sub, scores, max) {
  if (!on()) return;
  for (const [sid, v] of Object.entries(scores)) batch.set(D('psum', sid), { mk: { [`${sem}|${type}|${sub}`]: [v, max] }, at: Date.now() }, { merge: true });
}

// ---------- parent logins, made from Students → Student logins ----------
export async function makeParentLogins(c, list, btn) {
  const todo = list.filter(s => s.loginId && !s.parentUid), slips = []; let n = 0;
  if (btn) btn.disabled = true;
  for (const s of todo) {
    try {
      const idNo = 'P' + s.loginId, key = toEmp(idNo), pw = genPw(), email = `${S.cid}.${key}.par@${DOMAIN}`;
      const r = await loginFor(email, pw); if (r.existing) throw new Error('that Parent ID already has a login.');
      const bt = writeBatch(db), pname = s.guardian || ('Parent of ' + s.name);
      bt.set(D('plogins', r.uid), { sid: s.id, classId: s.classId, child: s.name, name: pname, idNo, active: true, mustChange: true, at: Date.now(), by: S.uid });
      bt.update(D('students', s.id), { parentUid: r.uid, parentId: idNo });
      bt.set(doc(db, 'users', r.uid), { cid: S.cid, parent: true, sid: s.id });
      bt.set(doc(db, 'logins', loginKey(S.cid, key)), { email, uid: r.uid, cid: S.cid, parent: true });
      await bt.commit(); s.parentUid = r.uid; s.parentId = idNo; slips.push({ s, idNo, pw, pname }); n++;
    } catch (x) { toast(`${s.name}: ${errMsg(x)}`, true); }
  }
  if (btn) btn.disabled = false;
  if (slips.length) printDoc('Parent login slips', `<h2>Parent login slips · ${esc(className(c))}</h2><p class="muted">Send each slip home with the student, or share it with the parent. The one-time password works once; the parent chooses their own at first sign-in.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${slips.map(({ s, idNo, pw, pname }) => `<div style="border:1px dashed #8A96B8;border-radius:8px;padding:10px"><b>${esc(pname)}</b><br>Child: ${esc(s.name)} · Roll ${esc(s.roll || '')}<br>Open: ${esc(appUrl())}<br>Parent ID: <b>${esc(idNo)}</b><br>One-time password: <b style="font-family:monospace">${esc(pw)}</b></div>`).join('')}</div>`);
  return n;
}

// ---------- parent side ----------
let P = null, key = '', busy = false, form = false;
async function load() {
  if (busy) return; busy = true;
  const sid = S.me.sid, safe = async f => { try { return await f(); } catch (_) { return null; } };
  const [st, sum, fees, lv, op, ha, ta, msgs] = await Promise.all([
    safe(async () => { const d = await getDoc(D('students', sid)); return d.exists() ? d.data() : {}; }),
    safe(async () => { const d = await getDoc(D('psum', sid)); return d.exists() ? d.data() : {}; }),
    safe(async () => (await getDocs(query(C('fees'), where('sid', '==', sid)))).docs.map(d => d.data())),
    safe(async () => (await getDocs(query(C('sleave'), where('sid', '==', sid)))).docs.map(d => d.data())),
    safe(async () => (await getDocs(query(C('outpass'), where('sid', '==', sid)))).docs.map(d => d.data())),
    safe(async () => { const d = await getDoc(D('hallot', sid)); return d.exists() ? d.data() : null; }),
    safe(async () => { const d = await getDoc(D('tallot', sid)); return d.exists() ? d.data() : null; }),
    safe(async () => (await getDocs(query(C('pmsg'), where('puid', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })))]);
  let bus = null, hostel = null;
  if (ta) bus = await safe(async () => { const c = await getDoc(D('transport', 'config')); return ((c.exists() ? c.data().routes : []) || []).find(r => r.id === ta.route) || null; });
  if (ha) hostel = await safe(async () => { const c = await getDoc(D('hostel', 'config')); return ((c.exists() ? c.data().blocks : []) || []).find(b => b.id === ha.block) || null; });
  P = { st: st || {}, sum: sum || {}, fees: fees || [], lv: (lv || []).sort((a, b) => (b.at || 0) - (a.at || 0)), op: (op || []).sort((a, b) => (b.at || 0) - (a.at || 0)), ha, ta, bus, hostel, msgs: (msgs || []).sort((a, b) => (b.at || 0) - (a.at || 0)) };
  key = S.cid + S.uid; busy = false; rr();
}
export const resetParents = () => { P = null; key = ''; };
const D0 = d => fmt(d, { day: 'numeric', month: 'short' });
function attStats(att) {
  const E = Object.entries(att || {}), m = today().slice(0, 7), mon = E.filter(([k]) => k.startsWith(m));
  const pc = L => L.length ? Math.round(L.filter(([, v]) => v).length / L.length * 100) : null;
  const abs = E.filter(([, v]) => !v).map(([k]) => k.split('|')).sort((a, b) => b[0].localeCompare(a[0]));
  return { all: pc(E), month: pc(mon), n: E.length, abs, today: abs.filter(a => a[0] === today()) };
}
function overview() {
  const { st, sum, fees, lv, op, ha, bus, hostel } = P, A = attStats(sum.att), cls = classById(S.me.classId) || {};
  const due = fees.reduce((t, l) => t + (l.total || 0) - (l.concession || 0) - (l.paid || 0), 0);
  const mk = Object.entries(sum.mk || {}).map(([k, [v, mx]]) => { const [sem, type, sub] = k.split('|'); return { sem, type, sub, v, mx }; }).sort((a, b) => (a.sem + a.type + a.sub).localeCompare(b.sem + b.type + b.sub));
  const tone = p => p == null ? '' : p < 75 ? 'warn' : 'ok';
  return `<div class="vhead"><div><h1>${esc(st.name || S.me.child)}</h1><p class="mut">${esc(S.me.className || className(cls))}${st.roll ? ' · Roll ' + esc(st.roll) : ''}</p></div></div>
    ${A.today.length ? `<div class="card" style="border-left:5px solid #C2410C"><b>Absent today</b> in ${A.today.length} lecture${A.today.length > 1 ? 's' : ''}: ${A.today.map(a => esc(a[1])).join(', ')}. If this is a surprise, message the class teacher.</div>` : ''}
    <div class="kpis k4"><div><span class="mut sm">Attendance overall</span><b class="${tone(A.all)}">${A.all == null ? '—' : A.all + '%'}</b><small>${A.n} lectures</small></div><div><span class="mut sm">This month</span><b class="${tone(A.month)}">${A.month == null ? '—' : A.month + '%'}</b></div><div><span class="mut sm">Fees due</span><b class="${due > 0 ? 'warn' : ''}">${rs(Math.max(0, due))}</b></div><div><span class="mut sm">Leave / OD requests</span><b>${lv.length}</b></div></div>
    <div class="cards2">
      <div class="card"><h2 style="margin-top:0">Latest absences</h2>${A.abs.length ? `<ul class="inbox">${A.abs.slice(0, 6).map(a => `<li><div style="flex:1"><b>${D0(a[0])}</b> · ${esc(a[1])}</div><span class="sm mut">Lecture ${+a[2] + 1 || ''}</span></li>`).join('')}</ul>` : '<p class="mut">No absences recorded.</p>'}</div>
      <div class="card"><h2 style="margin-top:0">Marks</h2>${mk.length ? `<table class="mini"><thead><tr><th>Exam</th><th>Subject</th><th class="r">Marks</th></tr></thead><tbody>${mk.map(r => `<tr><td>${esc(examName(r.type))}</td><td>${esc(r.sub)}</td><td class="r">${r.v === 'AB' ? 'Absent' : esc(r.v)} / ${esc(r.mx)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">No marks yet.</p>'}</div>
      <div class="card"><h2 style="margin-top:0">Leave &amp; on-duty</h2>${lv.length ? `<ul class="inbox">${lv.slice(0, 5).map(l => `<li><div style="flex:1"><b>${l.kind === 'od' ? 'On duty' : l.kind === 'medical' ? 'Medical leave' : 'Leave'}</b> · ${D0(l.from)}${l.to !== l.from ? ' – ' + D0(l.to) : ''}<br><span class="sm mut">${esc(l.reason)}</span></div>${pill({ pending: 'Waiting', approved: 'Approved', rejected: 'Not approved', cancelled: 'Cancelled' }[l.status] || l.status, l.status === 'approved' ? 'tl' : l.status === 'pending' ? 'wip' : '')}</li>`).join('')}</ul>` : '<p class="mut">None.</p>'}</div>
      <div class="card"><h2 style="margin-top:0">Hostel &amp; bus</h2>${ha ? `<p><b>${esc(hostel ? hostel.name : '')} · Room ${esc(ha.room)}</b></p>${op.length ? `<ul class="inbox">${op.slice(0, 3).map(o => `<li><div style="flex:1">Outpass · ${esc(o.place)}<br><span class="sm mut">${new Date(o.from).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>${pill({ pending: 'Waiting', approved: 'Approved', out: 'Out now', back: 'Returned', rejected: 'Not approved', cancelled: 'Cancelled' }[o.status] || o.status, o.status === 'out' ? 'wip' : '')}</li>`).join('')}</ul>` : ''}` : '<p class="mut">Not in the hostel.</p>'}
        ${bus ? `<p style="margin-top:12px"><b>${esc(bus.name)}</b> · stop ${esc(P.ta.stop)} at ${esc((bus.stops.find(s => s.n === P.ta.stop) || {}).t || '')}${bus.phone ? ` · driver <a href="tel:${esc(bus.phone.replace(/[^\d+]/g, ''))}">${esc(bus.phone)}</a>` : ''}</p>` : '<p class="mut" style="margin-top:12px">No college bus.</p>'}</div>
    </div>
    ${fees.length ? `<div class="card"><h2 style="margin-top:0">Fees</h2>${fees.map(l => `<p><b>${esc(l.ay || '')}</b>: total ${rs(l.total)}, paid ${rs(l.paid)}, due <b>${rs(Math.max(0, (l.total || 0) - (l.concession || 0) - (l.paid || 0)))}</b></p>`).join('')}</div>` : ''}`;
}
function messages() {
  return `<div class="vhead"><div><h1>Message the class teacher</h1><p class="mut">Ask about attendance, marks, fees or anything about your child. The class teacher replies here.</p></div><div class="acts"><button class="pri" data-pm="new">+ New message</button></div></div>
    ${form ? `<form class="card" id="pmF"><label>Your message *</label><textarea name="text" rows="4" required maxlength="1000" placeholder="e.g. My son was unwell on Monday; please mark it as medical leave."></textarea><div class="save"><button class="pri">Send</button><button type="button" data-pm="close">Close</button></div></form>` : ''}
    ${P.msgs.length ? P.msgs.map(m => thread(m, true)).join('') : empty('No messages yet.')}`;
}
function thread(m, mine) {
  return `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(mine ? 'You' : m.pname)}${mine ? '' : ` · parent of ${esc(m.child)}`}</b><span class="sm mut">${new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
    <p style="white-space:pre-wrap">${esc(m.text)}</p>${(m.replies || []).map(r => `<div class="reply"><b>${esc(r.by === S.uid ? 'You' : r.name)}</b> <span class="sm mut">${new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><p style="white-space:pre-wrap;margin:4px 0 0">${esc(r.t)}</p></div>`).join('')}
    <form class="pmR row" data-id="${m.id}" style="margin-top:10px"><input name="t" maxlength="800" placeholder="Write a reply" style="flex:1" required><button>Reply</button>${!mine && m.status !== 'closed' ? `<button type="button" data-pm="close:${m.id}">Mark done</button>` : ''}</form></div>`;
}
export const parentView = {
  render(el) {
    if (!P || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    el.innerHTML = S.view === 'pmsg' ? messages() : overview();
  }
};
// ---------- teacher side: messages from parents of my classes ----------
let T = null, tkey = '', tbusy = false;
async function loadT() {
  if (tbusy) return; tbusy = true;
  try { T = (await getDocs(C('pmsg'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || b.at - a.at); } catch (x) { T = []; toast(errMsg(x), true); }
  tkey = S.cid + S.uid; tbusy = false; rr();
}
export const resetPmsgs = () => { T = null; tkey = ''; };
export const pmsgsView = {
  render(el) {
    if (!T || tkey !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; loadT(); return; }
    const mine = new Set((S.classes || []).filter(c => S.isSuper || isApprover(S.me) || c.classTeacher === S.uid || (c.mentors || []).includes(S.uid) || (isLead(S.me) && c.dept === S.me.dept)).map(c => c.id));
    const L = T.filter(m => mine.has(m.classId)), open = L.filter(m => m.status !== 'closed');
    el.innerHTML = `<div class="vhead"><div><h1>Parent messages</h1><p class="mut">Messages from parents of the classes you look after. Reply here; the parent sees it on their phone.</p></div></div>
      <div class="kpis k3"><div><span class="mut sm">Waiting for a reply</span><b class="${open.length ? 'warn' : ''}">${open.filter(m => !(m.replies || []).some(r => r.staff)).length}</b></div><div><span class="mut sm">Open</span><b>${open.length}</b></div><div><span class="mut sm">All</span><b>${L.length}</b></div></div>
      ${L.length ? L.map(m => thread(m, false)).join('') : empty('No messages from parents.')}`;
  }
};
document.addEventListener('click', async e => {
  if (!['pmsg', 'pmsgs'].includes(S.view)) return;
  const b = e.target.closest('[data-pm]'); if (!b) return; const [a, id] = b.dataset.pm.split(':');
  if (a === 'new') { form = !form; rr(); } if (a === 'close' && !id) { form = false; rr(); }
  if (a === 'close' && id) { try { await updateDoc(D('pmsg', id), { status: 'closed' }); const m = (T || []).find(x => x.id === id); if (m) m.status = 'closed'; rr(); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!['pmsg', 'pmsgs'].includes(S.view)) return;
  if (f.id === 'pmF') { e.preventDefault(); const rec = { sid: S.me.sid, classId: S.me.classId, child: S.me.child, puid: S.uid, pname: S.me.name, text: f.text.value.trim(), replies: [], status: 'open', at: Date.now() };
    try { const r = await addDoc(C('pmsg'), rec); P.msgs.unshift({ id: r.id, ...rec }); form = false; toast('Sent to the class teacher.'); rr(); } catch (x) { toast(errMsg(x), true); } }
  if (f.classList.contains('pmR')) { e.preventDefault(); const id = f.dataset.id, t = f.t.value.trim(); if (!t) return;
    const r = { by: S.uid, name: S.me.name, t, at: Date.now(), staff: !S.me.parent };
    try { await updateDoc(D('pmsg', id), { replies: arrayUnion(r), status: 'open', updatedAt: Date.now() }); const m = [...(T || []), ...((P && P.msgs) || [])].find(x => x.id === id); if (m) (m.replies = m.replies || []).push(r); rr(); } catch (x) { toast(errMsg(x), true); } }
});
