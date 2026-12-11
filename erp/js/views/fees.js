// Fees & accounts: fee plans per class, a ledger per student, collection with numbered receipts, concessions, dues and reminders.
import { getDocs, query, where, doc, setDoc, updateDoc, writeBatch, runTransaction, addDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, setting, today, toast, errMsg, av, fmt } from '../core.js?v=202612111642';
import { className, classById, studentsOf } from '../academics.js?v=202612111642';
import { rs, num, words, nextNo, postVoucher, MODES, tabs, pill, empty, csv, printDoc, confirm2, canFin, rr, fyOf } from '../money.js?v=202612111642';

let tab = 'collect', ay = '', cls = '', studs = [], ledgers = {}, plans = null, open = '', q = '', loading = false, allDue = null, planEdit = '';
const key = (sid, y = ay) => `${sid}_${y}`;
const due = l => Math.max(0, (l.total || 0) - (l.concession || 0) - (l.paid || 0));
const planOf = c => (plans || []).find(p => (p.classIds || []).includes(c) && p.ay === ay);

async function loadPlans() { try { plans = (await getDocs(query(C('feeplans'), where('ay', '==', ay)))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (x) { plans = []; toast(errMsg(x), true); } rr(); }
async function loadClass() {
  if (!cls) return; loading = true; rr();
  try {
    studs = await studentsOf(cls, true);
    const sn = await getDocs(query(C('fees'), where('classId', '==', cls), where('ay', '==', ay)));
    ledgers = {}; sn.docs.forEach(d => { ledgers[d.data().sid] = { id: d.id, ...d.data() }; });
  } catch (x) { toast(errMsg(x), true); }
  loading = false; rr();
}
let duesBusy = false;
async function loadDues() { if (duesBusy) return; duesBusy = true; try { allDue = (await getDocs(query(C('fees'), where('ay', '==', ay)))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (x) { allDue = []; toast(errMsg(x), true); } duesBusy = false; rr(); }

export default {
  keep: () => !!document.querySelector('#fpForm[data-dirty]'),
  render(el) {
    if (!canFin()) { el.innerHTML = empty('Fees are handled by the accounts team. Ask your admin to give you <b>Accounts</b> access in People & accounts.'); return; }
    if (!ay) ay = setting('academicYear');
    if (plans === null) { plans = []; loadPlans(); }
    if (!cls && S.classes[0]) { cls = S.classes[0].id; loadClass(); }
    const c = classById(cls), plan = planOf(cls);
    const billed = studs.filter(s => ledgers[s.id]), tot = billed.reduce((a, s) => a + (ledgers[s.id].total || 0) - (ledgers[s.id].concession || 0), 0), got = billed.reduce((a, s) => a + (ledgers[s.id].paid || 0), 0);
    el.innerHTML = `<div class="vhead"><div><h1>Fees &amp; accounts</h1><p class="mut">Academic year ${esc(ay)}. Collect fees, print receipts and follow up dues.</p></div>
      <div class="row"><label class="sm mut" for="feAy">Academic year</label><select id="feAy">${[ay, prevAy(ay), nextAy(ay)].sort().reverse().map(y => `<option${y === ay ? ' selected' : ''}>${y}</option>`).join('')}</select></div></div>
    ${tabs([['collect', 'Collect'], ['dues', 'Dues'], ['plans', 'Fee plans'], ['day', 'Today’s collection']], tab)}
    ${tab === 'collect' ? collectTab(c, plan, tot, got) : tab === 'plans' ? plansTab() : tab === 'dues' ? duesTab() : dayTab()}`;
  }
};
const prevAy = y => `${+y.slice(0, 4) - 1}-${y.slice(2, 4)}`;
const nextAy = y => `${+y.slice(0, 4) + 1}-${String(+y.slice(0, 4) + 2).slice(2)}`;

function collectTab(c, plan, tot, got) {
  if (!S.classes.length) return empty('Create classes and add students first, then set up a fee plan.', '<a class="btn" href="#classes">Go to classes</a>');
  const shown = studs.filter(s => !q || [s.name, s.roll, s.prn, s.guardian].join(' ').toLowerCase().includes(q.toLowerCase()));
  const unbilled = studs.filter(s => !ledgers[s.id]).length;
  return `<div class="ctl card"><div><label for="feCls">Class</label><select id="feCls">${S.classes.map(x => `<option value="${x.id}"${x.id === cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
      <div><label for="feQ">Find a student</label><input id="feQ" type="search" value="${esc(q)}" placeholder="Name, roll, PRN, parent"></div></div>
    ${!plan ? `<div class="card note-warn"><b>No fee plan for this class in ${esc(ay)}.</b> <span class="mut">Make one in <button class="link" data-mt="plans">Fee plans</button> and tick this class.</span></div>`
      : `<div class="kpis k4"><div><b>${rs(plan.total)}</b><span>Fee per student (${esc(plan.name)})</span></div><div><b>${rs(tot)}</b><span>Billed to ${Object.keys(ledgers).length} students</span></div><div><b>${rs(got)}</b><span>Collected</span></div><div><b>${rs(Math.max(0, tot - got))}</b><span>Still due</span></div></div>
      ${unbilled ? `<div class="card row" style="justify-content:space-between"><span><b>${unbilled} student${unbilled > 1 ? 's' : ''}</b> not billed yet for ${esc(ay)}.</span><button class="pri" data-fe="bill">Bill ${unbilled} student${unbilled > 1 ? 's' : ''} ${rs(plan.total)} each</button></div>` : ''}`}
    ${loading ? '<p class="mut">Loading…</p>' : shown.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Roll</th><th>Student</th><th class="r">Fee</th><th class="r">Paid</th><th class="r">Due</th><th></th></tr></thead><tbody>
      ${shown.map(s => { const l = ledgers[s.id]; return `<tr${open === s.id ? ' class="sel"' : ''}><td><b>${esc(s.roll)}</b></td><td><span class="ph">${av(s.id, s.name, 30)}<span>${esc(s.name)}<span class="sm mut" style="display:block">${esc(s.guardian || '')}</span></span></span></td>
        <td class="r">${l ? rs((l.total || 0) - (l.concession || 0)) : '<span class="mut">Not billed</span>'}</td><td class="r">${l ? rs(l.paid) : ''}</td><td class="r">${l ? (due(l) ? `<b class="bad">${rs(due(l))}</b>` : pill('Paid', 'tl')) : ''}</td>
        <td><div class="acts">${l ? `<button data-fe="open:${s.id}">${open === s.id ? 'Close' : 'Collect / ledger'}</button>` : ''}</div></td></tr>
        ${open === s.id && l ? `<tr class="drawer"><td colspan="6">${ledgerHtml(s, l)}</td></tr>` : ''}`; }).join('')}</tbody></table></div>` : empty('No students in this class yet.', '<a class="btn" href="#students">Add students</a>')}`;
}
function ledgerHtml(s, l) {
  return `<div class="ledger"><div class="two"><div>
      <h3>Collect a payment</h3><form class="fgrid" data-collect="${s.id}">
      <div><label>Amount (₹)</label><input name="amt" inputmode="decimal" required value="${due(l) || ''}"></div>
      <div><label>Mode</label><select name="mode">${MODES.map(m => `<option>${m}</option>`).join('')}</select></div>
      <div><label>UTR / cheque / ref no.</label><input name="ref" maxlength="40"></div>
      <div><label>Date</label><input name="date" type="date" value="${today()}" max="${today()}"></div>
      <div class="wide"><button class="pri">Save and print receipt</button></div></form>
      <details style="margin-top:12px"><summary class="sm"><b>Concession or scholarship</b></summary><form class="fgrid" data-conc="${s.id}" style="margin-top:8px">
        <div><label>Amount off (₹)</label><input name="amt" inputmode="decimal" value="${l.concession || ''}"></div><div><label>Reason</label><input name="why" maxlength="80" value="${esc(l.concNote || '')}" placeholder="e.g. EBC scholarship, sibling"></div>
        <div class="wide"><button>Save concession</button></div></form></details></div>
    <div><h3>Ledger</h3><table class="mini"><tbody>${(l.heads || []).map(h => `<tr><td>${esc(h.n)}</td><td class="r">${rs(h.a)}</td></tr>`).join('')}
      ${l.concession ? `<tr><td>Concession${l.concNote ? ' · ' + esc(l.concNote) : ''}</td><td class="r">− ${rs(l.concession)}</td></tr>` : ''}<tr class="tot"><td>Payable</td><td class="r">${rs((l.total || 0) - (l.concession || 0))}</td></tr></tbody></table>
      ${(l.payments || []).length ? `<table class="mini"><thead><tr><th>Receipt</th><th>Date</th><th>Mode</th><th class="r">Amount</th><th></th></tr></thead><tbody>${l.payments.map((p, i) => `<tr><td>${esc(p.no)}</td><td>${fmt(p.date, { day: 'numeric', month: 'short' })}</td><td>${esc(p.mode)}</td><td class="r">${rs(p.amount)}</td><td><button class="sm" data-fe="rcpt:${s.id}:${i}">Print</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut sm">No payments yet.</p>'}
      <div class="row" style="margin-top:8px"><b>Due now: ${rs(due(l))}</b>${due(l) && (s.gPhone || s.phone) ? `<a class="btn wa" target="_blank" rel="noopener" href="${waLink(s, l)}">Remind parent on WhatsApp</a>` : ''}</div></div></div></div>`;
}
const waLink = (s, l) => `https://wa.me/${String(s.gPhone || s.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(`Dear parent, the fee due for ${s.name} (${className(classById(l.classId))}) for ${l.ay} is ${rs(due(l))}. Please pay at the college office or by UPI. Thank you. ${S.college?.name || ''}`)}`;

function plansTab() {
  const edit = planEdit ? (planEdit === 'new' ? { name: '', heads: [{ n: 'Tuition fee', a: '' }, { n: 'Exam fee', a: '' }, { n: 'Library & lab', a: '' }], classIds: [], due: '' } : plans.find(p => p.id === planEdit)) : null;
  return `${edit ? `<form id="fpForm" class="card" data-id="${planEdit}"><div class="row" style="justify-content:space-between"><h2>${planEdit === 'new' ? 'New fee plan' : 'Edit ' + esc(edit.name)}</h2><button type="button" data-fe="plan:">Close</button></div>
      <div class="fgrid"><div><label for="fpName">Plan name</label><input id="fpName" required maxlength="60" value="${esc(edit.name)}" placeholder="e.g. BBA Year 1 regular"></div><div><label for="fpDue">Last date to pay</label><input id="fpDue" type="date" value="${esc(edit.due || '')}"></div></div>
      <h3 style="margin-top:14px">Fee heads</h3><div id="fpHeads">${edit.heads.map(h => headRow(h)).join('')}</div><button type="button" class="sm" data-fe="head+">+ Add a head</button>
      <h3 style="margin-top:14px">Classes on this plan (${esc(ay)})</h3><div class="chips">${S.classes.map(c => `<label class="chk"><input type="checkbox" name="fpCls" value="${c.id}"${(edit.classIds || []).includes(c.id) ? ' checked' : ''}> ${esc(className(c))}</label>`).join('')}</div>
      <div class="save"><button class="pri">Save plan</button>${planEdit !== 'new' ? ` <button type="button" data-fe="pdel:${planEdit}">Delete plan</button>` : ''}</div></form>` : ''}
    <div class="row" style="justify-content:space-between;margin:6px 0 12px"><p class="mut">A plan sets the fee heads for one or more classes. Billing a class copies the plan into each student’s ledger.</p>${edit ? '' : '<button class="pri" data-fe="plan:new">+ New fee plan</button>'}</div>
    ${(plans || []).length ? `<div class="cards3">${plans.map(p => `<div class="card"><h3>${esc(p.name)}</h3><p class="big">${rs(p.total)}</p><p class="sm mut">${(p.heads || []).map(h => esc(h.n) + ' ' + rs(h.a)).join(' · ')}</p>
      <p class="sm">${(p.classIds || []).map(id => esc(className(classById(id)) || '')).filter(Boolean).join(', ') || '<span class="mut">No classes ticked</span>'}</p>${p.due ? `<p class="sm mut">Pay by ${fmt(p.due, { day: 'numeric', month: 'short', year: 'numeric' })}</p>` : ''}
      <button data-fe="plan:${p.id}">Edit</button></div>`).join('')}</div>` : edit ? '' : empty(`No fee plans for ${esc(ay)} yet.`)}`;
}
const headRow = h => `<div class="row hrow"><input class="hn" maxlength="50" value="${esc(h.n)}" placeholder="Head, e.g. Tuition fee" aria-label="Fee head"><input class="ha" inputmode="decimal" value="${h.a === '' ? '' : esc(h.a)}" placeholder="₹" aria-label="Amount" style="max-width:140px"><button type="button" class="sm" data-fe="head-">Remove</button></div>`;

function duesTab() {
  if (allDue === null) { loadDues(); return '<p class="mut">Loading dues…</p>'; }
  const rows = allDue.filter(l => due(l) > 0).sort((a, b) => due(b) - due(a));
  const byCls = {}; for (const l of allDue) { const k = l.classId; byCls[k] = byCls[k] || { b: 0, p: 0, n: 0, d: 0 }; byCls[k].b += (l.total || 0) - (l.concession || 0); byCls[k].p += l.paid || 0; byCls[k].n++; if (due(l)) byCls[k].d++; }
  const T = Object.values(byCls).reduce((a, x) => ({ b: a.b + x.b, p: a.p + x.p }), { b: 0, p: 0 });
  return `<div class="kpis k4"><div><b>${rs(T.b)}</b><span>Billed in ${esc(ay)}</span></div><div><b>${rs(T.p)}</b><span>Collected</span></div><div><b>${rs(T.b - T.p)}</b><span>Outstanding</span></div><div><b>${T.b ? Math.round(T.p / T.b * 100) : 0}%</b><span>Collection rate</span></div></div>
    <div class="card"><h3>By class</h3><table class="mini"><thead><tr><th>Class</th><th class="r">Students</th><th class="r">Billed</th><th class="r">Collected</th><th class="r">Due</th><th class="r">With dues</th></tr></thead><tbody>
      ${Object.entries(byCls).map(([k, x]) => `<tr><td>${esc(className(classById(k)) || k)}</td><td class="r">${x.n}</td><td class="r">${rs(x.b)}</td><td class="r">${rs(x.p)}</td><td class="r">${rs(x.b - x.p)}</td><td class="r">${x.d}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="justify-content:space-between;margin:16px 0 8px"><h3 style="margin:0">${rows.length} student${rows.length === 1 ? '' : 's'} with dues</h3><button data-fe="duecsv">Download list (CSV)</button></div>
    ${rows.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Student</th><th>Class</th><th class="r">Due</th><th>Parent</th><th></th></tr></thead><tbody>${rows.slice(0, 300).map(l => `<tr><td><b>${esc(l.name)}</b> <span class="sm mut">Roll ${esc(l.roll || '')}</span></td><td>${esc(className(classById(l.classId)) || '')}</td><td class="r"><b class="bad">${rs(due(l))}</b></td><td>${esc(l.guardian || '')} ${esc(l.phone || '')}</td>
      <td>${l.phone ? `<a class="btn wa sm" target="_blank" rel="noopener" href="${waLink({ name: l.name, gPhone: l.phone }, l)}">WhatsApp reminder</a>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('No dues. Every billed student has paid in full.')}`;
}
let dayData = null, dayOf = '';
function dayTab() {
  if (dayOf !== today()) { dayOf = today(); dayData = null; getDocs(query(C('vouchers'), where('date', '==', today()))).then(sn => { dayData = sn.docs.map(d => d.data()).filter(v => v.type === 'income' && v.status !== 'void'); rr(); }).catch(x => { dayData = []; toast(errMsg(x), true); }); }
  if (!dayData) return '<p class="mut">Loading…</p>';
  const by = {}; for (const v of dayData) by[v.mode || 'Other'] = (by[v.mode || 'Other'] || 0) + v.amount;
  const tot = dayData.reduce((a, v) => a + v.amount, 0);
  return `<div class="kpis k4"><div><b>${rs(tot)}</b><span>Received today</span></div>${Object.entries(by).slice(0, 3).map(([m, a]) => `<div><b>${rs(a)}</b><span>${esc(m)}</span></div>`).join('')}</div>
    ${dayData.length ? `<div class="card"><table class="mini"><thead><tr><th>Voucher</th><th>From</th><th>Head</th><th>Mode</th><th class="r">Amount</th></tr></thead><tbody>${dayData.map(v => `<tr><td>${esc(v.no)}</td><td>${esc(v.party || '')}</td><td>${esc(v.head)}</td><td>${esc(v.mode || '')}</td><td class="r">${rs(v.amount)}</td></tr>`).join('')}</tbody></table>
      <button data-fe="dayprint">Print day closing</button></div>` : empty('Nothing received yet today.')}`;
}

/* ---------- actions ---------- */
document.addEventListener('change', e => {
  if (e.target.id === 'feCls') { cls = e.target.value; open = ''; loadClass(); }
  if (e.target.id === 'feAy') { ay = e.target.value; plans = null; allDue = null; ledgers = {}; loadClass(); rr(); }
});
document.addEventListener('input', e => { if (e.target.id === 'feQ') { q = e.target.value; clearTimeout(window.__feQ); window.__feQ = setTimeout(rr, 250); } if (e.target.closest('#fpForm')) e.target.closest('#fpForm').dataset.dirty = '1'; });
document.addEventListener('click', async e => {
  if (S.view !== 'fees') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; planEdit = ''; rr(); return; }
  const b = e.target.closest('[data-fe]'); if (!b) return; const [a, x, y] = b.dataset.fe.split(':');
  try {
    if (a === 'open') { open = open === x ? '' : x; rr(); }
    else if (a === 'plan') { planEdit = x || ''; rr(); }
    else if (a === 'head+') { document.getElementById('fpHeads').insertAdjacentHTML('beforeend', headRow({ n: '', a: '' })); }
    else if (a === 'head-') { b.closest('.hrow').remove(); }
    else if (a === 'pdel') { if (!confirm2(b)) return; await deleteDoc(D('feeplans', x)); planEdit = ''; await loadPlans(); toast('Plan deleted.'); }
    else if (a === 'bill') {
      if (!confirm2(b, 'Tap again to bill')) return;
      const plan = planOf(cls), bt = writeBatch(db); let n = 0;
      for (const s of studs.filter(s => !ledgers[s.id])) { bt.set(D('fees', key(s.id)), { sid: s.id, name: s.name, roll: s.roll || '', classId: cls, ay, planId: plan.id, heads: plan.heads, total: plan.total, concession: 0, paid: 0, payments: [], guardian: s.guardian || '', phone: s.gPhone || s.phone || '', at: Date.now(), by: S.uid }); n++; }
      await bt.commit(); toast(`${n} students billed.`); loadClass();
    }
    else if (a === 'rcpt') { const s = studs.find(z => z.id === x), l = ledgers[x]; receipt(s, l, l.payments[+y]); }
    else if (a === 'duecsv') csv(`dues-${ay}.csv`, [['Name', 'Roll', 'Class', 'Payable', 'Paid', 'Due', 'Parent', 'Phone'], ...allDue.filter(l => due(l)).map(l => [l.name, l.roll, className(classById(l.classId)), (l.total || 0) - (l.concession || 0), l.paid || 0, due(l), l.guardian, l.phone])]);
    else if (a === 'dayprint') { const tot = dayData.reduce((s, v) => s + v.amount, 0); printDoc('Day closing ' + today(), `<h2>Day closing · ${fmt(today(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2><table><tr><th>Voucher</th><th>From</th><th>Head</th><th>Mode</th><th class="r">Amount</th></tr>${dayData.map(v => `<tr><td>${esc(v.no)}</td><td>${esc(v.party || '')}</td><td>${esc(v.head)}</td><td>${esc(v.mode || '')}</td><td class="r">${rs(v.amount)}</td></tr>`).join('')}<tr class="tot"><td colspan="4">Total</td><td class="r">${rs(tot)}</td></tr></table><div class="sig"><div>Cashier</div><div>Accounts officer</div></div>`); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.dataset.collect) {
    e.preventDefault(); const sid = f.dataset.collect, s = studs.find(z => z.id === sid), amt = num(f.amt.value), btn = f.querySelector('button');
    if (amt <= 0) { toast('Enter the amount received.', true); return; }
    btn.disabled = true;
    try {
      const no = await nextNo('rcp', 'RCP', fyOf(f.date.value));
      const p = { no, date: f.date.value || today(), amount: amt, mode: f.mode.value, ref: f.ref.value.trim(), by: S.uid, byName: S.me.name, at: Date.now() };
      await runTransaction(db, async t => { const ref = D('fees', key(sid)); const cur = (await t.get(ref)).data(); t.update(ref, { paid: (cur.paid || 0) + amt, payments: [...(cur.payments || []), p] }); });
      await postVoucher({ type: 'income', head: 'Tuition fees', amount: amt, mode: p.mode, ref: p.ref, party: s.name, date: p.date, note: `Fee receipt ${no}`, source: { kind: 'fee', id: key(sid), receipt: no } });
      const l = ledgers[sid]; l.paid = (l.paid || 0) + amt; l.payments = [...(l.payments || []), p];
      toast(`Receipt ${no} saved.`); receipt(s, l, p); rr();
    } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
  }
  if (f.dataset.conc) {
    e.preventDefault(); const sid = f.dataset.conc;
    try { const c = num(f.amt.value); await updateDoc(D('fees', key(sid)), { concession: c, concNote: f.why.value.trim().slice(0, 80) }); Object.assign(ledgers[sid], { concession: c, concNote: f.why.value.trim() }); toast('Concession saved.'); rr(); } catch (x) { toast(errMsg(x), true); }
  }
  if (f.id === 'fpForm') {
    e.preventDefault();
    const heads = [...f.querySelectorAll('.hrow')].map(r => ({ n: r.querySelector('.hn').value.trim(), a: num(r.querySelector('.ha').value) })).filter(h => h.n && h.a > 0);
    if (!heads.length) { toast('Add at least one fee head with an amount.', true); return; }
    const rec = { name: f.querySelector('#fpName').value.trim(), due: f.querySelector('#fpDue').value, heads, total: heads.reduce((a, h) => a + h.a, 0), classIds: [...f.querySelectorAll('[name=fpCls]:checked')].map(i => i.value), ay, at: Date.now(), by: S.uid };
    try { if (f.dataset.id === 'new') await addDoc(C('feeplans'), rec); else await setDoc(D('feeplans', f.dataset.id), rec); planEdit = ''; await loadPlans(); toast('Fee plan saved.'); } catch (x) { toast(errMsg(x), true); }
  }
});
function receipt(s, l, p) {
  printDoc('Receipt ' + p.no, `<h2>Fee receipt</h2><div class="grid"><div><b>Receipt no.</b> ${esc(p.no)}</div><div><b>Date</b> ${fmt(p.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div><b>Student</b> ${esc(s.name)}</div><div><b>Roll / PRN</b> ${esc(s.roll || '')}${s.prn ? ' / ' + esc(s.prn) : ''}</div><div><b>Class</b> ${esc(className(classById(l.classId)))}</div><div><b>Academic year</b> ${esc(l.ay)}</div></div>
    <table><tr><th>Particulars</th><th class="r">Amount</th></tr><tr><td>Fees received${p.ref ? ` (${esc(p.mode)} · ${esc(p.ref)})` : ` (${esc(p.mode)})`}</td><td class="r">${rs(p.amount)}</td></tr><tr class="tot"><td>Total</td><td class="r">${rs(p.amount)}</td></tr></table>
    <p><b>In words:</b> ${words(p.amount)}</p><p class="muted">Payable ${rs((l.total || 0) - (l.concession || 0))} · Paid to date ${rs(l.paid)} · Balance ${rs(due(l))}</p>
    <div class="sig"><div>Received by ${esc(p.byName || '')}</div><div>Accounts officer</div></div>`);
}
