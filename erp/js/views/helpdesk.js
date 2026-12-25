// Helpdesk & grievances — staff and students raise a ticket; it lands with the team that handles it (IT, accounts,
// exams, library, HR, facilities, academics). Grievances go to the Principal / committee only, with the name hidden.
// Days open are counted, overdue tickets flagged, and the NAAC grievance report is one click.
import { getDocs, addDoc, updateDoc, query, where, arrayUnion, doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, isApprover, isLead, isManager, activeStaff, virtual } from '../core.js?v=202612251253';
import { has, nextNo, tabs, pill, empty, csv, rr } from '../money.js?v=202612251253';

export const CATS = [['it', 'IT, Wi-Fi & ERP', 'it'], ['fac', 'Facilities & maintenance', 'purchase'], ['fees', 'Fees & accounts', 'accounts'], ['exam', 'Exams & results', 'exams'],
  ['lib', 'Library', 'library'], ['hr', 'HR & salary', 'hr'], ['acad', 'Classes & academics', 'lead'], ['griev', 'Grievance (confidential)', 'approver'], ['other', 'Something else', 'manager']];
export const ST = [['open', 'Open'], ['progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']];
const catName = k => (CATS.find(c => c[0] === k) || [k, k])[1];
const stName = k => (ST.find(c => c[0] === k) || [k, k])[1];
const handles = (k, s = S.me) => { const w = (CATS.find(c => c[0] === k) || [])[2]; return w === 'approver' ? isApprover(s) || S.isSuper : w === 'lead' ? isLead(s) : w === 'manager' ? isManager(s) : has(w, s); };
export const myCats = () => CATS.filter(c => handles(c[0])).map(c => c[0]);
const coll = cat => cat === 'griev' ? 'griev' : 'tickets';
const age = t => Math.floor(((t.resolvedAt || Date.now()) - t.at) / 864e5);
const late = t => ['open', 'progress'].includes(t.status) && age(t) >= 3;

let tab = 'mine', mine = null, queue = null, form = false, open = '';
async function load() {
  try {
    const own = async c => (await getDocs(query(C(c), where('by', '==', S.uid)))).docs.map(d => ({ id: d.id, col: c, ...d.data() }));
    mine = S.me.virtual ? [] : [...await own('tickets'), ...await own('griev')].sort((a, b) => b.at - a.at);
    const cats = myCats().filter(c => c !== 'griev'); queue = [];
    if (isApprover(S.me) || S.me.virtual) queue = (await getDocs(C('tickets'))).docs.map(d => ({ id: d.id, col: 'tickets', ...d.data() }));
    else if (cats.length) queue = (await getDocs(query(C('tickets'), where('cat', 'in', cats.slice(0, 10))))).docs.map(d => ({ id: d.id, col: 'tickets', ...d.data() }));
    if (handles('griev')) queue.push(...(await getDocs(C('griev'))).docs.map(d => ({ id: d.id, col: 'griev', ...d.data() })));
    queue.sort((a, b) => ((b.escalated ? 2 : 0) + late(b) - (a.escalated ? 2 : 0) - late(a)) || b.at - a.at);
  } catch (x) { mine = mine || []; queue = queue || []; toast(errMsg(x), true); }
  rr();
}
export const queueOpen = () => (queue || []).filter(t => ['open', 'progress'].includes(t.status)).length;
export function loadHelp() { if (mine === null) { mine = []; queue = []; load(); } }

export default {
  render(el) {
    loadHelp();
    const T = []; if (!virtual()) T.push(['mine', 'My tickets']); if (myCats().length) T.push(['queue', `To handle${queueOpen() ? ' · ' + queueOpen() : ''}`]); if (isApprover(S.me) || virtual()) T.push(['report', 'Report']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    const list = tab === 'mine' ? mine : queue;
    el.innerHTML = `<div class="vhead"><div><h1>Helpdesk</h1><p class="mut">Raise anything (Wi-Fi, a broken fan, a salary query, an exam issue) and see who is on it. Grievances go only to the Principal and committee.</p></div>${virtual() ? '' : '<button class="pri" data-hd="new">+ Raise a ticket</button>'}</div>
      ${form ? ticketForm(!!S.me.student) : ''}${tabs(T, tab, 'data-hdt')}
      ${tab === 'report' ? report() : list.length ? list.map(t => ticket(t, tab === 'queue')).join('') : empty(tab === 'mine' ? 'No tickets yet. Raise one whenever something needs fixing.' : 'Nothing in your queue.')}`;
  }
};
export function ticketForm(student) {
  const cats = student ? CATS.filter(c => c[0] !== 'hr') : CATS;
  return `<form id="hdForm" class="card fgrid"><div><label>About</label><select name="cat">${cats.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
    <div class="wide"><label>Subject</label><input name="title" required maxlength="120" placeholder="${student ? 'e.g. Internal marks not updated' : 'e.g. Projector in Room 204 not working'}"></div>
    <div class="wide"><label>Details</label><textarea name="detail" rows="3" required maxlength="2000"></textarea></div>
    <p class="sm mut wide">A grievance goes only to the Principal and the grievance committee, and your name is not shown to them.</p>
    <div class="wide"><button class="pri">Submit</button> <button type="button" data-hd="new">Cancel</button></div></form>`;
}
export function ticket(t, handler) {
  const isOpen = open === t.id, conf = t.cat === 'griev';
  return `<div class="card tkt${late(t) ? ' over' : ''}"><button class="link tkh" data-hd="open:${t.id}"><b>${esc(t.title)}</b><span class="sm mut">${esc(t.no || '')} · ${esc(catName(t.cat))} · ${handler ? (conf ? 'Name hidden' : esc(t.byName) + (t.kind === 'student' ? ' (student)' : '')) + ' · ' : ''}${age(t)} day${age(t) === 1 ? '' : 's'}${late(t) ? ' · overdue' : ''}${t.escalated ? ' · <b style="color:#B42318">escalated to the Principal</b>' : ''}</span></button>
    ${pill(stName(t.status), t.status === 'resolved' || t.status === 'closed' ? 'tl' : t.status === 'progress' ? 'wip' : '')}
    ${isOpen ? `<div class="tkd"><p>${esc(t.detail)}</p><ol class="trail">${(t.replies || []).map(r => `<li><b>${esc(r.staff && conf && !handler ? 'Committee' : r.byName)}</b>: ${esc(r.t)} <span class="mut">${new Date(r.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></li>`).join('')}</ol>
      ${t.status !== 'closed' ? `<form class="row" data-hdr="${t.col}:${t.id}"><input name="t" maxlength="600" placeholder="${handler ? 'Reply or update' : 'Add a comment'}" style="flex:1"><button>Send</button></form>` : ''}
      <div class="acts">${handler && t.status === 'open' ? `<button data-hd="st:${t.col}:${t.id}:progress">I’m on it</button>` : ''}${handler && ['open', 'progress'].includes(t.status) ? `<button class="pri" data-hd="st:${t.col}:${t.id}:resolved">Mark resolved</button>` : ''}
        ${!handler && late(t) && !t.escalated && t.cat !== 'griev' ? `<button data-hd="esc:${t.col}:${t.id}">No reply in 3 days: escalate to the Principal</button>` : ''}
        ${!handler && t.status === 'resolved' ? `<button class="pri" data-hd="st:${t.col}:${t.id}:closed">Yes, it’s fixed</button><button data-hd="st:${t.col}:${t.id}:open">Not fixed: reopen</button>` : ''}</div></div>` : ''}</div>`;
}
function report() {
  const all = queue, by = k => all.filter(t => t.cat === k), done = all.filter(t => t.resolvedAt), avg = done.length ? Math.round(done.reduce((s, t) => s + (t.resolvedAt - t.at), 0) / done.length / 864e5 * 10) / 10 : 0;
  return `<div class="kpis k4"><div><span class="mut sm">Tickets</span><b>${all.length}</b></div><div><span class="mut sm">Open</span><b>${all.filter(t => ['open', 'progress'].includes(t.status)).length}</b></div><div><span class="mut sm">Overdue (3+ days)</span><b>${all.filter(late).length}</b></div><div><span class="mut sm">Average days to resolve</span><b>${avg || '—'}</b></div></div>
    <table class="mini"><thead><tr><th>Category</th><th class="r">Raised</th><th class="r">Resolved</th><th class="r">Open</th></tr></thead><tbody>${CATS.map(([k, n]) => `<tr><td>${n}</td><td class="r">${by(k).length}</td><td class="r">${by(k).filter(t => t.resolvedAt).length}</td><td class="r">${by(k).filter(t => !t.resolvedAt).length}</td></tr>`).join('')}</tbody></table>
    <p><button data-hd="csv">Grievance & helpdesk register (CSV, for NAAC)</button></p>`;
}
export async function raise(f, student) {
  const cat = f.cat.value, no = await nextNo('tkt', 'TKT');
  const t = { no, cat, title: f.title.value.trim(), detail: f.detail.value.trim(), by: S.uid, byName: S.me.name, kind: student ? 'student' : 'staff', ...(student ? { sid: S.me.sid, classId: S.me.classId } : { dept: S.me.dept || '' }), status: 'open', replies: [], at: Date.now(), updatedAt: Date.now() };
  await addDoc(C(coll(cat)), t); return t;
}
async function reply(col, id, text, handler) {
  const bt = writeBatch(db), t = [...(mine || []), ...(queue || [])].find(x => x.id === id);
  bt.update(D(col, id), { replies: arrayUnion({ by: S.uid, byName: S.me.name, at: Date.now(), t: text.slice(0, 600), staff: handler }), updatedAt: Date.now() });
  if (handler && t && t.kind !== 'student' && t.by !== S.uid) bt.set(doc(collection(db, 'outbox')), { kind: 'ticket', toUid: t.by, cid: S.cid, data: { no: t.no, title: t.title, action: 'reply', note: text.slice(0, 300) }, at: Date.now() });
  await bt.commit();
}
export async function setStatus(col, id, st) {
  const t = [...(mine || []), ...(queue || [])].find(x => x.id === id), bt = writeBatch(db), upd = { status: st, updatedAt: Date.now(), ...(st === 'resolved' ? { resolvedAt: Date.now() } : st === 'open' ? { resolvedAt: null } : {}), replies: arrayUnion({ by: S.uid, byName: S.me.name, at: Date.now(), t: 'Marked ' + stName(st).toLowerCase(), staff: st !== 'closed' && st !== 'open' }) };
  bt.update(D(col, id), upd);
  if (st === 'resolved' && t && t.kind !== 'student' && t.by !== S.uid) bt.set(doc(collection(db, 'outbox')), { kind: 'ticket', toUid: t.by, cid: S.cid, data: { no: t.no, title: t.title, action: 'resolved' }, at: Date.now() });
  await bt.commit();
}
export const resetHelp = () => { mine = null; queue = null; };
export const helpState = { get open() { return open; }, set open(v) { open = v; } };

document.addEventListener('click', async e => {
  if (!['helpdesk', 'myhelp'].includes(S.view)) return;
  const tb = e.target.closest('[data-hdt]'); if (tb) { tab = tb.dataset.hdt; rr(); return; }
  const b = e.target.closest('[data-hd]'); if (!b) return; const [a, x, y, z] = b.dataset.hd.split(':');
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'open') { open = open === x ? '' : x; rr(); }
    if (a === 'st') { await setStatus(x, y, z); toast('Updated.'); load(); }
    if (a === 'esc') { await updateDoc(D(x, y), { escalated: true, escAt: Date.now(), updatedAt: Date.now() }); toast('Escalated. The Principal can see it marked in red.'); load(); }
    if (a === 'csv') csv('grievance-helpdesk-register.csv', [['No', 'Category', 'Subject', 'Raised by', 'Type', 'Raised on', 'Status', 'Resolved on', 'Days'], ...queue.map(t => [t.no, catName(t.cat), t.title, t.cat === 'griev' ? 'Confidential' : t.byName, t.kind, new Date(t.at).toLocaleDateString('en-IN'), stName(t.status), t.resolvedAt ? new Date(t.resolvedAt).toLocaleDateString('en-IN') : '', age(t)])]);
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (!['helpdesk', 'myhelp'].includes(S.view)) return; const f = e.target;
  try {
    if (f.id === 'hdForm') { e.preventDefault(); const b = f.querySelector('.pri'); b.disabled = true; const t = await raise(f, !!S.me.student); form = false; tab = 'mine'; toast(`Ticket ${t.no} raised. ${t.cat === 'griev' ? 'Only the committee sees it.' : 'The team has it.'}`); load(); }
    if (f.dataset.hdr) { e.preventDefault(); const [col, id] = f.dataset.hdr.split(':'), v = f.t.value.trim(); if (!v) return; const handler = (queue || []).some(t => t.id === id) && !(mine || []).some(t => t.id === id); await reply(col, id, v, handler); toast('Sent.'); load(); }
  } catch (x) { toast(errMsg(x), true); }
});
