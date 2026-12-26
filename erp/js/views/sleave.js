// Student leave & on-duty (add-on "sleave"). A student asks from their phone: leave, medical leave, or on-duty (OD)
// for a college event, competition, sports or placement drive. The class teacher, mentor or HOD approves; the student
// gets a pop-up, and the attendance screen shows "OD" or "Leave" beside the name on those days, so nobody marks an
// approved OD absent by mistake. Data: sleave/{id} = { sid, uid, name, roll, classId, cls, kind, from, to, reason,
// event, link, status, byName, remark }.
import { getDocs, addDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, safeUrl, isHod, isLead, isApprover } from '../core.js?v=202612261620';
import { tabs, pill, empty, csv, printDoc, rr } from '../money.js?v=202612261620';
import { className, classById } from '../academics.js?v=202612261620';
import { postNews } from '../tpnews.js?v=202612261620';

export const KIND = { leave: ['Leave', ''], medical: ['Medical leave', 'wip'], od: ['On duty (OD)', 'tl'] };
const STS = { pending: ['Waiting', 'wip'], approved: ['Approved', 'tl'], rejected: ['Not approved', 'cl'], cancelled: ['Cancelled', ''] };
const days = r => Math.round((new Date(r.to) - new Date(r.from)) / 864e5) + 1;
const D0 = d => fmt(d, { day: 'numeric', month: 'short' });
// Classes whose requests I decide: class teacher, any lead (HOD of the department, Principal, admin).
const myCls = () => (S.classes || []).filter(c => S.isSuper || isApprover(S.me) || isLead(S.me) && (!isHod(S.me) || c.dept === S.me.dept) || c.classTeacher === S.uid || (c.mentors || []).includes(S.uid)).map(c => c.id);

let L = null, key = '', busy = false, tab = 'todo', F = { cls: '', from: '', to: '' }, form = false;
async function reload() {
  if (busy) return; busy = true;
  try {
    const q = S.me.student ? query(C('sleave'), where('sid', '==', S.me.sid)) : C('sleave');
    L = (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
  } catch (x) { L = L || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetSleave = () => { L = null; key = ''; };
// For the attendance screen: approved OD / leave for a class on a date → { sid: 'OD' | 'Leave' }.
let ATT = {}, attKey = '';
export function onDutyMap(classId, date) {
  const k = classId + '|' + date; if (attKey === k) return ATT;
  attKey = k; ATT = {};
  getDocs(query(C('sleave'), where('classId', '==', classId), where('status', '==', 'approved'))).then(sn => { const m = {}; sn.docs.forEach(d => { const r = d.data(); if (r.from <= date && r.to >= date) m[r.sid] = r.kind === 'od' ? 'OD' : 'Leave'; }); ATT = m; if (Object.keys(m).length) rr(); }).catch(() => {});
  return ATT;
}

function stuView() {
  const mine = L || [];
  const od = mine.filter(r => r.kind === 'od' && r.status === 'approved').reduce((a, r) => a + days(r), 0), lv = mine.filter(r => r.kind !== 'od' && r.status === 'approved').reduce((a, r) => a + days(r), 0);
  return `<div class="vhead"><div><h1>Leave &amp; on-duty</h1><p class="mut">Ask your class teacher for leave, medical leave or on-duty for a college event.</p></div><div class="acts"><button class="pri" data-sl="new">+ New request</button></div></div>
    ${form ? `<form class="card" id="slF"><div class="fgrid"><div><label>Type</label><select name="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>
      <div><label>From *</label><input name="from" type="date" required min="${today()}"></div><div><label>To *</label><input name="to" type="date" required min="${today()}"></div>
      <div class="wide"><label>Reason *</label><input name="reason" required maxlength="300" placeholder="e.g. Inter-college coding contest at COEP"></div>
      <div class="wide"><label>Event / organiser (for OD)</label><input name="event" maxlength="150"></div>
      <div class="wide"><label>Proof link (invitation, medical note) if any</label><input name="link" type="url" maxlength="400" placeholder="https://"></div></div>
      <div class="save"><button class="pri">Send to class teacher</button><button type="button" data-sl="close">Close</button></div></form>` : ''}
    <div class="kpis k3"><div><span class="mut sm">On-duty days</span><b>${od}</b></div><div><span class="mut sm">Leave days</span><b>${lv}</b></div><div><span class="mut sm">Waiting</span><b>${mine.filter(r => r.status === 'pending').length}</b></div></div>
    ${mine.length ? `<div class="card"><ul class="inbox">${mine.map(r => `<li><div style="flex:1"><b>${esc(KIND[r.kind][0])}</b> · ${D0(r.from)}${r.to !== r.from ? ' – ' + D0(r.to) : ''} (${days(r)} day${days(r) > 1 ? 's' : ''})<br><span class="sm mut">${esc(r.reason)}${r.remark ? ' · ' + esc(r.byName || '') + ': ' + esc(r.remark) : ''}</span></div>${pill(STS[r.status][0], STS[r.status][1])}${r.status === 'pending' ? `<button class="link sm" data-sl="cancel:${r.id}">Cancel</button>` : ''}</li>`).join('')}</ul></div>` : empty('No requests yet.')}`;
}
function staffView() {
  const mc = myCls(), all = L.filter(r => mc.includes(r.classId)), todo = all.filter(r => r.status === 'pending');
  const X = all.filter(r => (!F.cls || r.classId === F.cls) && (!F.from || r.to >= F.from) && (!F.to || r.from <= F.to));
  const row = r => `<tr><td>${esc(r.roll || '')}</td><td>${esc(r.name)}</td><td>${esc(r.cls)}</td><td>${pill(KIND[r.kind][0], KIND[r.kind][1])}</td><td>${D0(r.from)}${r.to !== r.from ? ' – ' + D0(r.to) : ''}<br><span class="sm mut">${days(r)} day${days(r) > 1 ? 's' : ''}</span></td><td class="sm">${esc(r.reason)}${r.event ? `<br><span class="mut">${esc(r.event)}</span>` : ''}${r.link ? ` <a href="${esc(safeUrl(r.link))}" target="_blank" rel="noopener">proof ↗</a>` : ''}</td>
    <td>${r.status === 'pending' ? `<div class="row" style="gap:6px"><button class="pri sm" data-sl="ok:${r.id}">Approve</button><button class="sm" data-sl="no:${r.id}">Decline</button></div>` : pill(STS[r.status][0], STS[r.status][1]) + (r.byName ? `<br><span class="sm mut">${esc(r.byName)}</span>` : '')}</td></tr>`;
  return `<div class="vhead"><div><h1>Student leave &amp; on-duty</h1><p class="mut">Requests from students of your classes. Approved OD shows as “OD” on the attendance screen.</p></div></div>
    <div class="kpis k4"><div><span class="mut sm">To decide</span><b>${todo.length}</b></div><div><span class="mut sm">OD this month</span><b>${all.filter(r => r.kind === 'od' && r.status === 'approved' && r.from.slice(0, 7) === today().slice(0, 7)).length}</b></div><div><span class="mut sm">On leave today</span><b>${all.filter(r => r.status === 'approved' && r.from <= today() && r.to >= today()).length}</b></div><div><span class="mut sm">Total requests</span><b>${all.length}</b></div></div>
    ${tabs([['todo', `To decide · ${todo.length}`], ['all', 'All requests'], ['reg', 'OD register']], tab, 'data-slt')}
    ${tab === 'todo' ? (todo.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Roll</th><th>Name</th><th>Class</th><th>Type</th><th>Dates</th><th>Reason</th><th></th></tr></thead><tbody>${todo.map(row).join('')}</tbody></table></div>` : empty('Nothing to decide.'))
    : `<div class="ctl card"><div><label for="slCls">Class</label><select id="slCls"><option value="">All my classes</option>${mc.map(id => `<option value="${id}"${F.cls === id ? ' selected' : ''}>${esc(className(classById(id)))}</option>`).join('')}</select></div><div><label for="slFrom">From</label><input id="slFrom" type="date" value="${F.from}"></div><div><label for="slTo">To</label><input id="slTo" type="date" value="${F.to}"></div><div style="flex:0 0 auto;align-self:end" class="row"><button data-sl="csv">Export</button>${tab === 'reg' ? '<button data-sl="print">Print OD register</button>' : ''}</div></div>
      ${(tab === 'reg' ? X.filter(r => r.kind === 'od' && r.status === 'approved') : X).length ? `<div class="scroll"><table class="staff"><thead><tr><th>Roll</th><th>Name</th><th>Class</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th></tr></thead><tbody>${(tab === 'reg' ? X.filter(r => r.kind === 'od' && r.status === 'approved') : X).map(row).join('')}</tbody></table></div>` : empty('Nothing in this range.')}`}`;
}
export default {
  render(el) {
    if (!L || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    el.innerHTML = S.me.student ? stuView() : staffView();
  }
};
document.addEventListener('change', e => { if (S.view !== 'sleave') return; if (e.target.id === 'slCls') F.cls = e.target.value; if (e.target.id === 'slFrom') F.from = e.target.value; if (e.target.id === 'slTo') F.to = e.target.value; if (['slCls', 'slFrom', 'slTo'].includes(e.target.id)) rr(); });
document.addEventListener('click', async e => {
  if (!['sleave', 'myleave'].includes(S.view)) return;
  const t = e.target.closest('[data-slt]'); if (t) { tab = t.dataset.slt; rr(); return; }
  const b = e.target.closest('[data-sl]'); if (!b) return; const [a, id] = b.dataset.sl.split(':'), r = (L || []).find(x => x.id === id);
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'close') { form = false; rr(); }
    if (a === 'cancel' && r) { await updateDoc(D('sleave', id), { status: 'cancelled' }); r.status = 'cancelled'; toast('Cancelled.'); rr(); }
    if ((a === 'ok' || a === 'no') && r) {
      let remark = ''; if (a === 'no') { remark = (prompt('Reason for not approving (the student sees this):') || '').slice(0, 200); }
      const upd = { status: a === 'ok' ? 'approved' : 'rejected', by: S.uid, byName: S.me.name, decidedAt: Date.now(), remark };
      await updateDoc(D('sleave', id), upd); Object.assign(r, upd);
      await postNews({ kind: 'notice', title: `${KIND[r.kind][0]} ${a === 'ok' ? 'approved' : 'not approved'}: ${D0(r.from)}${r.to !== r.from ? ' – ' + D0(r.to) : ''}`, text: remark || (a === 'ok' ? 'Approved by ' + S.me.name : ''), link: '#myleave', aud: ['uid:' + r.uid] }).catch(() => {});
      toast(a === 'ok' ? 'Approved. The student has been told.' : 'Declined. The student has been told.'); rr();
    }
    if (a === 'csv' || a === 'print') {
      const mc = myCls(), X = L.filter(x => mc.includes(x.classId) && (!F.cls || x.classId === F.cls) && (!F.from || x.to >= F.from) && (!F.to || x.from <= F.to)).filter(x => a === 'csv' || (x.kind === 'od' && x.status === 'approved'));
      const H = ['Roll', 'Name', 'Class', 'Type', 'From', 'To', 'Days', 'Reason', 'Event', 'Status', 'Decided by'], row = x => [x.roll || '', x.name, x.cls, KIND[x.kind][0], x.from, x.to, days(x), x.reason, x.event || '', STS[x.status][0], x.byName || ''];
      if (a === 'csv') csv('student leave and OD.csv', [H, ...X.map(row)]); else printDoc('OD register', `<h2>On-duty register${F.from ? ' · ' + esc(F.from) + ' to ' + esc(F.to || '') : ''}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${X.map(x => `<tr>${row(x).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sig"><div>Class teacher</div><div>HOD</div></div>`);
    }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'myleave' || e.target.id !== 'slF') return; e.preventDefault(); const f = e.target;
  if (f.to.value < f.from.value) { toast('“To” is before “From”.', true); return; }
  if (f.link.value && safeUrl(f.link.value) === '#') { toast('The link must start with https://', true); return; }
  const c = classById(S.me.classId) || {};
  const rec = { sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, cls: S.me.className || className(c), kind: f.kind.value, from: f.from.value, to: f.to.value, reason: f.reason.value.trim(), event: f.event.value.trim(), link: f.link.value.trim(), status: 'pending', at: Date.now() };
  try { const r = await addDoc(C('sleave'), rec); L.unshift({ id: r.id, ...rec }); form = false; toast('Sent to your class teacher.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
