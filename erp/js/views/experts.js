// Visiting professionals: expert directory, engagements (guest lectures, workshops, industry visits…), approval, feedback, honorarium with TDS, thank-you letter, NAAC export.
import { getDocs, addDoc, updateDoc, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, toast, errMsg, fmt, isApprover, isHod, isTeacher, setting } from '../core.js?v=202612111145';
import { className } from '../academics.js?v=202612111145';
import { rs, num, nextNo, postVoucher, stamp, MODES, tabs, pill, empty, csv, printDoc, confirm2, canFin, rr } from '../money.js?v=202612111145';

let tab = 'upcoming', X = null, E = null, form = '', xEdit = '', open = '';
const KINDS = ['Guest lecture', 'Workshop', 'Seminar / webinar', 'Industry visit', 'Jury / examiner', 'Adjunct course', 'Placement talk', 'Board of studies'];
const ST = { proposed: ['Waiting for approval', 'wip'], approved: ['Approved', 'tl'], done: ['Held · to pay', 'tl'], paid: ['Paid', 'tl'], rejected: ['Rejected', 'cl'], cancelled: ['Cancelled', ''] };
async function load() { try { const [a, b] = await Promise.all([getDocs(C('experts')), getDocs(C('engagements'))]); X = a.docs.map(d => ({ id: d.id, ...d.data() })).sort((p, q) => p.name.localeCompare(q.name)); E = b.docs.map(d => ({ id: d.id, ...d.data() })).sort((p, q) => (q.date || '').localeCompare(p.date || '')); } catch (x) { X = X || []; E = E || []; toast(errMsg(x), true); } rr(); }
const canOk = e => e.status === 'proposed' && (isApprover(S.me) || (isHod(S.me) && S.me.dept === e.dept));
export const expertTodo = () => (E || []).filter(canOk);
const tds = e => e.noTds ? 0 : Math.round(num(e.fee) * 0.10);

export default {
  keep: () => !!document.querySelector('#egForm[data-dirty],#xpForm[data-dirty]'),
  render(el) {
    { const w = sessionStorage.getItem('erp-tab'); if (w) { sessionStorage.removeItem('erp-tab'); tab = w; } }
    if (X === null) { X = []; E = []; load(); }
    const up = (E || []).filter(e => e.date >= today() && ['proposed', 'approved'].includes(e.status)).sort((a, b) => a.date.localeCompare(b.date));
    const past = (E || []).filter(e => e.date < today() || ['done', 'paid'].includes(e.status)), todo = expertTodo(), pay = (E || []).filter(e => e.status === 'done');
    const held = (E || []).filter(e => ['done', 'paid'].includes(e.status)), reach = held.reduce((a, e) => a + (+e.count || 0), 0), avg = held.filter(e => e.rating).reduce((a, e, _, arr) => a + e.rating / arr.length, 0);
    const T = [['upcoming', `Upcoming (${up.length})`], ['past', 'Held'], ['approve', `Approvals${todo.length ? ` <b class="nb">${todo.length}</b>` : ''}`], ...(canFin() ? [['pay', `Honorarium${pay.length ? ` <b class="nb">${pay.length}</b>` : ''}`]] : []), ['experts', `Experts (${(X || []).length})`]];
    el.innerHTML = `<div class="vhead"><div><h1>Visiting professionals</h1><p class="mut">Guest lectures, workshops, industry visits and adjunct faculty: plan, approve, hold, thank and pay.</p></div>
      <div class="row">${isTeacher(S.me) ? '<button class="pri" data-ex="form:new">+ Plan an engagement</button>' : ''}<button data-ex="naac">NAAC evidence (CSV)</button></div></div>
      <div class="kpis k4"><div><b>${held.length}</b><span>Sessions held</span></div><div><b>${reach}</b><span>Students reached</span></div><div><b>${avg ? avg.toFixed(1) + ' / 5' : '—'}</b><span>Average feedback</span></div><div><b>${rs(held.reduce((a, e) => a + num(e.fee), 0))}</b><span>Honorarium</span></div></div>
      ${form ? egForm() : ''}${tabs(T, tab)}
      ${tab === 'upcoming' ? list(up, 'Nothing planned. Plan a guest lecture or an industry visit.') : tab === 'past' ? list(past, 'No sessions held yet.') : tab === 'approve' ? list(todo, 'Nothing waiting for you.') : tab === 'pay' ? list(pay, 'No honorarium to pay.') : experts()}`;
  }
};
function egForm() {
  const e = form === 'new' ? { kind: KINDS[0], date: today(), hours: 1, dept: S.me.dept || '' } : E.find(x => x.id === form);
  return `<form id="egForm" class="card" data-id="${form}"><div class="row" style="justify-content:space-between"><h2>${form === 'new' ? 'Plan an engagement' : 'Edit ' + esc(e.title)}</h2><button type="button" data-ex="form:">Close</button></div>
    <div class="fgrid"><div><label>Expert</label><select name="expert" required><option value="">Choose…</option>${X.map(x => `<option value="${x.id}"${x.id === e.expert ? ' selected' : ''}>${esc(x.name)}${x.org ? ' · ' + esc(x.org) : ''}</option>`).join('')}</select><button type="button" class="link sm" data-ex="xp:new">+ Add a new expert</button></div>
      <div><label>Kind</label><select name="kind">${KINDS.map(k => `<option${k === e.kind ? ' selected' : ''}>${k}</option>`).join('')}</select></div>
      <div class="wide"><label>Topic / title</label><input name="title" required maxlength="140" value="${esc(e.title || '')}"></div>
      <div><label>Date</label><input name="date" type="date" required value="${esc(e.date)}"></div><div><label>Time</label><input name="time" type="time" value="${esc(e.time || '')}"></div><div><label>Hours</label><input name="hours" inputmode="decimal" value="${esc(e.hours || '')}"></div>
      <div><label>Department</label><select name="dept">${(setting('departments') || []).map(d => `<option${d === e.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
      <div class="wide"><label>For classes</label><div class="chips">${S.classes.map(c => `<label class="chk"><input type="checkbox" name="cls" value="${c.id}"${(e.classIds || []).includes(c.id) ? ' checked' : ''}> ${esc(className(c))}</label>`).join('') || '<span class="sm mut">No classes yet</span>'}</div></div>
      <div><label>Honorarium ₹</label><input name="fee" inputmode="decimal" value="${esc(e.fee || '')}"></div><div><label>Travel / stay ₹</label><input name="travel" inputmode="decimal" value="${esc(e.travel || '')}"></div>
      <label class="chk"><input type="checkbox" name="noTds"${e.noTds ? ' checked' : ''}> No TDS (e.g. below the ₹30,000 yearly limit)</label>
      <div class="save wide"><button class="pri">${form === 'new' ? 'Send for approval' : 'Save'}</button></div></div></form>`;
}
function list(arr, none) {
  if (!arr.length) return empty(none);
  return arr.map(e => { const x = (X || []).find(z => z.id === e.expert) || {}; return `<div class="card"><div class="row" style="justify-content:space-between"><span><b>${esc(e.title)}</b> · ${esc(e.kind)}</span>${pill((ST[e.status] || [e.status])[0], (ST[e.status] || [])[1])}</div>
    <p class="sm">${esc(x.name || e.expertName || '')}${x.designation ? ', ' + esc(x.designation) : ''}${x.org ? ', ' + esc(x.org) : ''}</p>
    <p class="sm mut">${fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}${e.time ? ' · ' + esc(e.time) : ''} · ${esc(e.hours || '')} h · ${esc(e.dept || '')} · coordinated by ${esc(e.byName)}${e.fee ? ' · honorarium ' + rs(e.fee) : ''}</p>
    ${e.count || e.rating ? `<p class="sm">${e.count ? `<b>${e.count}</b> attended` : ''}${e.rating ? ` · feedback <b>${e.rating}/5</b>` : ''}${e.feedback ? ` · “${esc(e.feedback)}”` : ''}</p>` : ''}
    <div class="row">${canOk(e) ? `<button class="sm pri" data-ex="ok:${e.id}">Approve</button><button class="sm" data-ex="no:${e.id}">Reject</button>` : ''}
      ${e.status === 'approved' && (e.by === S.uid || isApprover(S.me)) ? `<button class="sm pri" data-ex="open:${e.id}">${open === e.id ? 'Close' : 'Record as held'}</button>` : ''}
      ${['done', 'paid'].includes(e.status) ? `<button class="sm" data-ex="thanks:${e.id}">Thank-you letter</button>` : ''}${canFin() && e.status === 'done' ? `<button class="sm pri" data-ex="open:${e.id}">${open === e.id ? 'Close' : 'Pay honorarium'}</button>` : ''}
      ${e.by === S.uid && ['proposed', 'approved'].includes(e.status) ? `<button class="sm" data-ex="form:${e.id}">Edit</button><button class="sm" data-ex="cancel:${e.id}">Cancel</button>` : ''}</div>
    ${open === e.id && e.status === 'approved' ? `<form class="fgrid card inset" data-held="${e.id}"><div><label>Students / staff who attended</label><input name="count" inputmode="numeric" required></div><div><label>Average feedback (1 to 5)</label><select name="rating">${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join('')}</select></div><div class="wide"><label>What participants said</label><input name="fb" maxlength="200"></div><div class="wide"><button class="pri">Save</button></div></form>` : ''}
    ${open === e.id && e.status === 'done' ? `<form class="fgrid card inset" data-pay="${e.id}"><p class="wide">Honorarium ${rs(e.fee)} + travel ${rs(e.travel)} − TDS 10% ${rs(tds(e))} = <b>${rs(num(e.fee) + num(e.travel) - tds(e))}</b> to pay</p><div><label>Mode</label><select name="mode">${MODES.map(m => `<option${m === 'Bank transfer' ? ' selected' : ''}>${m}</option>`).join('')}</select></div><div><label>UTR / cheque no.</label><input name="ref" maxlength="40"></div><div class="wide"><button class="pri">Record payment</button></div></form>` : ''}</div>`; }).join('');
}
function experts() {
  const x = xEdit ? (xEdit === 'new' ? {} : X.find(z => z.id === xEdit)) : null;
  return `${x ? xpForm(x) : '<button data-ex="xp:new">+ Add expert</button>'}
    ${X.length ? `<div class="cards3" style="margin-top:12px">${X.map(z => { const n = (E || []).filter(e => e.expert === z.id && ['done', 'paid'].includes(e.status)).length; return `<div class="card"><b>${esc(z.name)}</b><p class="sm">${esc(z.designation || '')}${z.org ? ', ' + esc(z.org) : ''}</p><p class="sm mut">${esc(z.expertise || '')}</p><p class="sm">${esc(z.phone || '')} ${esc(z.email || '')}</p><p class="sm mut">${n} session${n === 1 ? '' : 's'} held</p><button class="sm" data-ex="xp:${z.id}">Edit</button></div>`; }).join('')}</div>` : empty('No experts yet. Add people from industry, research and other colleges.')}`;
}
const xpForm = x => `<form id="xpForm" class="card" data-id="${xEdit}"><h2>${xEdit === 'new' ? 'Add an expert' : 'Edit ' + esc(x.name)}</h2><div class="fgrid">${[['name', 'Full name', 1], ['designation', 'Designation'], ['org', 'Organisation'], ['expertise', 'Expertise'], ['phone', 'Phone'], ['email', 'Email'], ['city', 'City'], ['pan', 'PAN (for TDS)'], ['bank', 'Bank'], ['acct', 'Account no.'], ['ifsc', 'IFSC'], ['link', 'LinkedIn / website']].map(([k, l, r]) => `<div><label>${l}</label><input name="${k}" maxlength="120"${r ? ' required' : ''} value="${esc(x[k] || '')}"></div>`).join('')}
  <div class="save wide"><button class="pri">Save expert</button> <button type="button" data-ex="xp:">Cancel</button></div></div></form>`;
function thanks(e) {
  const x = X.find(z => z.id === e.expert) || {};
  printDoc('Thank you', `<p class="muted">${fmt(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</p><p>To<br><b>${esc(x.name || '')}</b><br>${esc(x.designation || '')}${x.org ? '<br>' + esc(x.org) : ''}</p>
    <h2>Letter of appreciation</h2><p>Dear ${esc((x.name || '').split(' ')[0] || 'Sir / Madam')},</p>
    <p>On behalf of ${esc(S.college?.name || 'the college')}, thank you for the ${esc(e.kind.toLowerCase())} on <b>“${esc(e.title)}”</b> on ${fmt(e.date, { day: 'numeric', month: 'long', year: 'numeric' })}${e.count ? `, attended by ${e.count} participants` : ''}.</p>
    <p>Your time and experience gave our students a view of the field that a classroom alone cannot. We look forward to welcoming you again.</p><p>With regards,</p><div class="sig"><div>Coordinator · ${esc(e.byName)}</div><div>Principal / Director</div></div>`);
}

document.addEventListener('input', e => { const f = e.target.closest('#egForm,#xpForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('click', async e => {
  if (S.view !== 'experts') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-ex]'); if (!b) return; const [a, x] = b.dataset.ex.split(':'); const g = (E || []).find(z => z.id === x);
  try {
    if (a === 'form') { form = x || ''; rr(); window.scrollTo(0, 0); }
    else if (a === 'xp') { xEdit = x || ''; if (x) tab = 'experts'; rr(); }
    else if (a === 'open') { open = open === x ? '' : x; rr(); }
    else if (a === 'ok' || a === 'no') { await updateDoc(D('engagements', x), { status: a === 'ok' ? 'approved' : 'rejected', log: arrayUnion(stamp(a === 'ok' ? 'Approved' : 'Rejected')) }); toast(a === 'ok' ? 'Approved.' : 'Rejected.'); load(); }
    else if (a === 'cancel') { if (!confirm2(b)) return; await updateDoc(D('engagements', x), { status: 'cancelled', log: arrayUnion(stamp('Cancelled')) }); load(); }
    else if (a === 'thanks') thanks(g);
    else if (a === 'naac') csv('naac-expert-sessions.csv', [['Date', 'Title', 'Kind', 'Expert', 'Designation', 'Organisation', 'Department', 'Classes', 'Hours', 'Participants', 'Feedback /5'], ...(E || []).filter(e => ['done', 'paid'].includes(e.status)).map(e => { const z = X.find(q => q.id === e.expert) || {}; return [e.date, e.title, e.kind, z.name, z.designation, z.org, e.dept, (e.classIds || []).map(id => className(S.classes.find(c => c.id === id))).join('; '), e.hours, e.count, e.rating]; })]);
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'experts') return; const f = e.target;
  try {
    if (f.id === 'egForm') {
      e.preventDefault(); const x = X.find(z => z.id === f.expert.value);
      const rec = { expert: f.expert.value, expertName: x ? x.name : '', kind: f.kind.value, title: f.title.value.trim(), date: f.date.value, time: f.time.value, hours: num(f.hours.value), dept: f.dept.value, classIds: [...f.querySelectorAll('[name=cls]:checked')].map(i => i.value), fee: num(f.fee.value), travel: num(f.travel.value), noTds: f.noTds.checked };
      if (f.dataset.id === 'new') { const no = await nextNo('vp', 'VP'); await addDoc(C('engagements'), { ...rec, no, status: isApprover(S.me) ? 'approved' : 'proposed', by: S.uid, byName: S.me.name, at: Date.now(), log: [stamp('Planned')] }); toast('Sent for approval.'); }
      else { await updateDoc(D('engagements', f.dataset.id), rec); toast('Saved.'); }
      form = ''; load();
    }
    else if (f.id === 'xpForm') {
      e.preventDefault(); const o = {}; for (const k of ['name', 'designation', 'org', 'expertise', 'phone', 'email', 'city', 'pan', 'bank', 'acct', 'ifsc', 'link']) o[k] = f.elements[k].value.trim();
      if (f.dataset.id === 'new') await addDoc(C('experts'), { ...o, at: Date.now(), by: S.uid }); else await updateDoc(D('experts', f.dataset.id), o);
      xEdit = ''; toast('Expert saved.'); load();
    }
    else if (f.dataset.held) {
      e.preventDefault(); await updateDoc(D('engagements', f.dataset.held), { status: 'done', count: +f.count.value || 0, rating: +f.rating.value, feedback: f.fb.value.trim(), log: arrayUnion(stamp('Held')) }); open = ''; toast('Recorded. Accounts can now pay the honorarium.'); load();
    }
    else if (f.dataset.pay) {
      e.preventDefault(); const g = E.find(z => z.id === f.dataset.pay), net = num(g.fee) + num(g.travel) - tds(g);
      const v = await postVoucher({ type: 'expense', head: 'Honorarium', amount: net, party: g.expertName, mode: f.mode.value, ref: f.ref.value.trim(), note: `${g.no} · ${g.title}${tds(g) ? ` · TDS ${rs(tds(g))} deducted (194J)` : ''}`, source: { kind: 'expert', id: g.id } });
      await updateDoc(D('engagements', g.id), { status: 'paid', paid: { amount: net, tds: tds(g), voucher: v.id, date: today() }, log: arrayUnion(stamp('Paid', { note: rs(net) })) }); open = ''; toast('Honorarium recorded in Finance.'); load();
    }
  } catch (x) { toast(errMsg(x), true); }
});
