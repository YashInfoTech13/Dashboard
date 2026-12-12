// Procurement: purchase request → HOD → Principal → (Admin above a limit) → quotes → purchase order → goods received → invoice paid. Vendors and an asset register.
import { getDocs, addDoc, updateDoc, arrayUnion, writeBatch, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, toast, errMsg, isApprover, isManager, isHod, lvlOf, fmt, setting } from '../core.js?v=202612121008';
import { rs, num, words, nextNo, postVoucher, stamp, MODES, tabs, pill, empty, csv, printDoc, confirm2, canBuy, rr, fyOf } from '../money.js?v=202612121008';

let tab = 'mine', P = null, V = null, A = null, open = '', newOpen = false, vEdit = '';
const adminAbove = () => +setting('purchaseAdminAbove') || 50000;
const ST = { pending_hod: ['Waiting for HOD', 'wip'], pending_principal: ['Waiting for Principal', 'wip'], pending_admin: ['Waiting for Admin', 'wip'], approved: ['Approved · to order', 'tl'], ordered: ['Ordered', 'tl'], received: ['Received · to pay', 'tl'], paid: ['Paid', 'tl'], rejected: ['Rejected', 'cl'], cancelled: ['Cancelled', ''] };
const tag = p => pill((ST[p.status] || [p.status])[0], (ST[p.status] || [])[1]);
async function load() { try { P = (await getDocs(C('purchases'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (x) { P = []; toast(errMsg(x), true); } rr(); }
async function loadV() { try { V = (await getDocs(C('vendors'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name)); } catch (x) { V = []; } rr(); }
async function loadA() { try { A = (await getDocs(C('assets'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (x) { A = []; } rr(); }

// Who acts on a request at its current step.
export const canAct = p => {
  const me = S.me;
  if (p.status === 'pending_hod') return (isHod(me) && me.dept === p.dept) || isApprover(me);
  if (p.status === 'pending_principal') return isApprover(me);
  if (p.status === 'pending_admin') return isManager(me);
  return false;
};
const firstStep = total => { const L = lvlOf(S.me); if (isManager(S.me)) return 'approved'; if (L === 'principal') return total > adminAbove() ? 'pending_admin' : 'approved'; if (L === 'hod') return 'pending_principal'; return S.staff.some(s => s.active && s.level === 'hod' && s.dept === S.me.dept) ? 'pending_hod' : 'pending_principal'; };
const nextStep = p => p.status === 'pending_hod' ? 'pending_principal' : p.status === 'pending_principal' ? (p.total > adminAbove() ? 'pending_admin' : 'approved') : 'approved';
export const purchaseTodo = () => (P || []).filter(canAct);
export const loadPurchases = () => { if (P === null) { P = []; load(); } };

export default {
  keep: () => !!document.querySelector('#prqForm[data-dirty]'),
  render(el) {
    { const w = sessionStorage.getItem('erp-tab'); if (w) { sessionStorage.removeItem('erp-tab'); tab = w; } }
    if (P === null) { P = []; load(); }
    const todo = purchaseTodo(), buy = canBuy(), work = (P || []).filter(p => ['approved', 'ordered', 'received'].includes(p.status));
    const T = [['mine', 'My requests'], ['approve', `Approvals${todo.length ? ` <b class="nb">${todo.length}</b>` : ''}`], ...(buy ? [['orders', `Orders${work.length ? ` <b class="nb">${work.length}</b>` : ''}`], ['vendors', 'Vendors'], ['assets', 'Assets']] : []), ['all', 'All requests']];
    if (!T.some(t => t[0] === tab)) tab = 'mine';
    el.innerHTML = `<div class="vhead"><div><h1>Purchase</h1><p class="mut">Ask for what you need. It goes to your HOD and the Principal, then purchase orders and pays.</p></div><button class="pri" data-pu="new">+ New purchase request</button></div>
      ${newOpen ? reqForm() : ''}${tabs(T, tab)}
      ${tab === 'mine' ? list((P || []).filter(p => p.by === S.uid), 'You haven’t asked for anything yet.') : tab === 'approve' ? list(todo, 'Nothing waiting for you.') : tab === 'orders' ? list(work, 'No approved requests to order.') : tab === 'vendors' ? vendors() : tab === 'assets' ? assets() : list(P || [], 'No purchase requests yet.')}`;
  }
};
function reqForm() {
  return `<form id="prqForm" class="card"><div class="row" style="justify-content:space-between"><h2>New purchase request</h2><button type="button" data-pu="new">Close</button></div>
    <div class="fgrid"><div class="wide"><label for="prqWhy">What is it for?</label><input id="prqWhy" required maxlength="140" placeholder="e.g. Projector for room 204"></div><div><label for="prqNeed">Needed by</label><input id="prqNeed" type="date" min="${today()}"></div></div>
    <h3 style="margin-top:12px">Items</h3><div id="prqItems">${itemRow()}</div><button type="button" class="sm" data-pu="item+">+ Add item</button>
    <p class="sm mut" id="prqTot">Estimated total ₹0</p><div class="save"><button class="pri">Send for approval</button></div></form>`;
}
const itemRow = () => `<div class="row irow"><input class="in" required maxlength="80" placeholder="Item" aria-label="Item" style="flex:2"><input class="iq" inputmode="decimal" placeholder="Qty" aria-label="Quantity" style="max-width:80px"><input class="iu" maxlength="12" placeholder="Unit" aria-label="Unit" style="max-width:90px"><input class="ip" inputmode="decimal" placeholder="Est. ₹ each" aria-label="Estimated price each" style="max-width:130px"><button type="button" class="sm" data-pu="item-">Remove</button></div>`;
function list(arr, none) {
  if (!arr.length) return empty(none);
  return arr.map(p => `<div class="card pcard${open === p.id ? ' on' : ''}"><div class="row" style="justify-content:space-between"><span><b>${esc(p.no)}</b> · ${esc(p.why)}</span><span class="row">${tag(p)}<b>${rs(p.po ? p.po.amount : p.total)}</b></span></div>
    <p class="sm mut">${esc(p.byName)} · ${esc(p.dept || '')} · ${fmt(p.date, { day: 'numeric', month: 'short' })}${p.need ? ' · needed by ' + fmt(p.need, { day: 'numeric', month: 'short' }) : ''} · ${p.items.length} item${p.items.length > 1 ? 's' : ''}</p>
    <div class="row"><button class="sm" data-pu="open:${p.id}">${open === p.id ? 'Hide details' : 'Details'}</button>${canAct(p) ? `<button class="sm pri" data-pu="ok:${p.id}">Approve</button><button class="sm" data-pu="no:${p.id}">Reject</button>` : ''}
      ${p.by === S.uid && p.status.startsWith('pending') ? `<button class="sm" data-pu="cancel:${p.id}">Withdraw</button>` : ''}${p.po ? `<button class="sm" data-pu="po:${p.id}">Print PO</button>` : ''}</div>
    ${open === p.id ? detail(p) : ''}</div>`).join('');
}
function detail(p) {
  const buy = canBuy();
  return `<div class="pdet"><table class="mini"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Est. each</th><th class="r">Est. total</th></tr></thead><tbody>${p.items.map(i => `<tr><td>${esc(i.n)}</td><td class="r">${i.q} ${esc(i.u || '')}</td><td class="r">${rs(i.p)}</td><td class="r">${rs(i.q * i.p)}</td></tr>`).join('')}</tbody></table>
    <ol class="trail">${(p.log || []).map(l => `<li><b>${esc(l.what)}</b> · ${esc(l.byName)} · ${new Date(l.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${l.note ? ' · ' + esc(l.note) : ''}</li>`).join('')}</ol>
    ${buy && p.status === 'approved' ? `<form class="fgrid card inset" data-quote="${p.id}"><h3 class="wide">Quotes and purchase order</h3>
      ${[0, 1, 2].map(i => `<div><label>Quote ${i + 1}: vendor</label><select name="v${i}"><option value="">—</option>${(V || []).map(v => `<option value="${v.id}"${(p.quotes || [])[i]?.v === v.id ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div><div><label>Amount ₹ (incl. GST)</label><input name="a${i}" inputmode="decimal" value="${(p.quotes || [])[i]?.a || ''}"></div>`).join('')}
      <div class="wide row"><button>Save quotes</button><button class="pri" name="po" value="1">Issue PO to the lowest quote</button>${V === null || !(V || []).length ? '<span class="sm mut">Add vendors in the Vendors tab first.</span>' : ''}</div></form>` : ''}
    ${buy && p.status === 'ordered' ? `<form class="fgrid card inset" data-grn="${p.id}"><h3 class="wide">Goods received</h3><div><label>Received on</label><input name="d" type="date" value="${today()}" max="${today()}"></div><div><label>Note (condition, shortfall)</label><input name="n" maxlength="140"></div>
      <label class="chk wide"><input type="checkbox" name="asset" checked> Add these items to the asset register</label><div class="wide"><button class="pri">Mark received</button></div></form>` : ''}
    ${buy && p.status === 'received' ? `<form class="fgrid card inset" data-pay="${p.id}"><h3 class="wide">Invoice and payment</h3><div><label>Invoice no.</label><input name="inv" required maxlength="40"></div><div><label>Invoice amount ₹</label><input name="amt" inputmode="decimal" required value="${p.po ? p.po.amount : p.total}"></div>
      <div><label>Mode</label><select name="mode">${MODES.map(m => `<option${m === 'Bank transfer' ? ' selected' : ''}>${m}</option>`).join('')}</select></div><div><label>UTR / cheque no.</label><input name="ref" maxlength="40"></div><div class="wide"><button class="pri">Record payment</button></div></form>` : ''}</div>`;
}
function vendors() {
  if (V === null) { V = []; loadV(); }
  const v = vEdit ? (vEdit === 'new' ? {} : V.find(x => x.id === vEdit)) : null;
  return `${v ? `<form id="vnForm" class="card" data-id="${vEdit}"><div class="fgrid">${[['name', 'Vendor name', 1], ['person', 'Contact person'], ['phone', 'Phone'], ['email', 'Email'], ['gstin', 'GSTIN'], ['cat', 'Supplies (e.g. IT, furniture)'], ['address', 'Address']].map(([k, l, r]) => `<div${k === 'address' ? ' class="wide"' : ''}><label>${l}</label><input name="${k}" maxlength="120"${r ? ' required' : ''} value="${esc(v[k] || '')}"></div>`).join('')}
      <div class="save wide"><button class="pri">Save vendor</button> <button type="button" data-pu="vend:">Cancel</button></div></div></form>` : '<button data-pu="vend:new">+ Add vendor</button>'}
    ${V.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Vendor</th><th>Contact</th><th>GSTIN</th><th>Supplies</th><th></th></tr></thead><tbody>${V.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.person || '')} ${esc(x.phone || '')}<span class="sm mut" style="display:block">${esc(x.email || '')}</span></td><td>${esc(x.gstin || '')}</td><td>${esc(x.cat || '')}</td><td><button class="sm" data-pu="vend:${x.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : empty('No vendors yet.')}`;
}
function assets() {
  if (A === null) { A = []; loadA(); }
  const tot = A.reduce((a, x) => a + (x.cost || 0), 0);
  return `<div class="row" style="justify-content:space-between;margin:6px 0 10px"><p class="mut">${A.length} assets worth ${rs(tot)}. Items are added when goods are received.</p><button data-pu="acsv">Download register (CSV)</button></div>
    ${A.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Tag</th><th>Item</th><th>Department</th><th>Received</th><th class="r">Cost</th><th>Status</th></tr></thead><tbody>${A.map(x => `<tr><td>${esc(x.tag)}</td><td><b>${esc(x.name)}</b><span class="sm mut" style="display:block">${esc(x.vendor || '')} · ${esc(x.po || '')}</span></td><td>${esc(x.dept || '')}</td><td>${esc(x.date || '')}</td><td class="r">${rs(x.cost)}</td>
      <td><select class="astSt" data-id="${x.id}" aria-label="Status">${['In use', 'In store', 'Under repair', 'Scrapped', 'Lost'].map(s => `<option${s === x.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : empty('No assets yet.')}`;
}
function poPrint(p) {
  const v = (V || []).find(x => x.id === p.po.vendor) || { name: p.po.vendorName };
  printDoc(p.po.no, `<h2>Purchase order</h2><div class="grid"><div><b>PO no.</b> ${esc(p.po.no)}</div><div><b>Date</b> ${fmt(p.po.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div><div><b>To</b> ${esc(v.name)}${v.gstin ? ' · GSTIN ' + esc(v.gstin) : ''}</div><div><b>Request</b> ${esc(p.no)} · ${esc(p.dept || '')}</div><div class="wide"><b>Address</b> ${esc(v.address || '')}</div></div>
    <table><tr><th>#</th><th>Item</th><th class="r">Qty</th><th>Unit</th></tr>${p.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.n)}</td><td class="r">${i.q}</td><td>${esc(i.u || '')}</td></tr>`).join('')}</table>
    <p><b>Order value (incl. GST): ${rs(p.po.amount)}</b><br><span class="muted">${words(p.po.amount)}</span></p><p class="muted">Please quote the PO number on the invoice. Deliver to the college office during working hours.</p><div class="sig"><div>Purchase officer</div><div>Principal / Director</div></div>`);
}

/* ---------- actions ---------- */
const recalc = () => { const t = [...document.querySelectorAll('#prqItems .irow')].reduce((a, r) => a + num(r.querySelector('.iq').value) * num(r.querySelector('.ip').value), 0); const el = document.getElementById('prqTot'); if (el) el.textContent = 'Estimated total ' + rs(t); };
document.addEventListener('input', e => { if (e.target.closest('#prqForm')) { e.target.closest('#prqForm').dataset.dirty = '1'; recalc(); } });
document.addEventListener('change', async e => { if (e.target.classList.contains('astSt') && S.view === 'purchase') { try { await updateDoc(D('assets', e.target.dataset.id), { status: e.target.value }); toast('Status saved.'); } catch (x) { toast(errMsg(x), true); } } });
document.addEventListener('click', async e => {
  if (S.view !== 'purchase') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; if (['orders', 'vendors'].includes(tab) && V === null) { V = []; loadV(); } rr(); return; }
  const b = e.target.closest('[data-pu]'); if (!b) return; const [a, x] = b.dataset.pu.split(':'); const p = (P || []).find(z => z.id === x);
  try {
    if (a === 'new') { newOpen = !newOpen; rr(); }
    else if (a === 'item+') document.getElementById('prqItems').insertAdjacentHTML('beforeend', itemRow());
    else if (a === 'item-') { b.closest('.irow').remove(); recalc(); }
    else if (a === 'open') { open = open === x ? '' : x; if (open && V === null) { V = []; loadV(); } rr(); }
    else if (a === 'ok' || a === 'no') {
      const st = a === 'ok' ? nextStep(p) : 'rejected';
      await updateDoc(D('purchases', x), { status: st, log: arrayUnion(stamp(a === 'ok' ? 'Approved' : 'Rejected')) }); toast(a === 'ok' ? 'Approved.' : 'Rejected.'); load();
    }
    else if (a === 'cancel') { if (!confirm2(b)) return; await updateDoc(D('purchases', x), { status: 'cancelled', log: arrayUnion(stamp('Withdrawn')) }); load(); }
    else if (a === 'po') poPrint(p);
    else if (a === 'vend') { vEdit = x || ''; rr(); }
    else if (a === 'acsv') csv('asset-register.csv', [['Tag', 'Item', 'Department', 'Vendor', 'PO', 'Received', 'Cost', 'Status'], ...A.map(z => [z.tag, z.name, z.dept, z.vendor, z.po, z.date, z.cost, z.status])]);
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'purchase') return; const f = e.target;
  try {
    if (f.id === 'prqForm') {
      e.preventDefault();
      const items = [...f.querySelectorAll('.irow')].map(r => ({ n: r.querySelector('.in').value.trim(), q: num(r.querySelector('.iq').value) || 1, u: r.querySelector('.iu').value.trim(), p: num(r.querySelector('.ip').value) })).filter(i => i.n);
      if (!items.length) { toast('Add at least one item.', true); return; }
      const total = items.reduce((a, i) => a + i.q * i.p, 0), no = await nextNo('pr', 'PR');
      await addDoc(C('purchases'), { no, why: f.querySelector('#prqWhy').value.trim(), need: f.querySelector('#prqNeed').value, items, total, status: firstStep(total), by: S.uid, byName: S.me.name, dept: S.me.dept || '', date: today(), at: Date.now(), log: [stamp('Requested')] });
      newOpen = false; tab = 'mine'; toast(`Request ${no} sent for approval.`); load();
    }
    else if (f.dataset.quote) {
      e.preventDefault(); const id = f.dataset.quote, p = P.find(z => z.id === id);
      const quotes = [0, 1, 2].map(i => ({ v: f.elements['v' + i].value, a: num(f.elements['a' + i].value) })).filter(q => q.v && q.a);
      if (e.submitter && e.submitter.name === 'po') {
        if (!quotes.length) { toast('Add at least one quote.', true); return; }
        const best = quotes.reduce((m, q) => q.a < m.a ? q : m), v = V.find(z => z.id === best.v), no = await nextNo('po', 'PO');
        await updateDoc(D('purchases', id), { quotes, status: 'ordered', po: { no, vendor: best.v, vendorName: v.name, amount: best.a, date: today() }, log: arrayUnion(stamp('Purchase order issued', { note: `${no} to ${v.name} for ${rs(best.a)}` })) });
        toast(`PO ${no} issued to ${v.name}.`); await load(); poPrint(P.find(z => z.id === id));
      } else { await updateDoc(D('purchases', id), { quotes }); toast('Quotes saved.'); load(); }
    }
    else if (f.dataset.grn) {
      e.preventDefault(); const id = f.dataset.grn, p = P.find(z => z.id === id), d = f.elements.d.value || today();
      await updateDoc(D('purchases', id), { status: 'received', grn: { date: d, note: f.elements.n.value.trim(), by: S.uid }, log: arrayUnion(stamp('Goods received', { note: f.elements.n.value.trim() })) });
      if (f.elements.asset.checked) {
        const share = p.po.amount / Math.max(1, p.items.reduce((a, i) => a + i.q * i.p, 0) || p.items.length), bt = writeBatch(db);
        for (const i of p.items) for (let k = 0; k < Math.min(50, Math.round(i.q) || 1); k++) { const tg = await nextNo('ast', 'AST', fyOf(d)); bt.set(doc(C('assets')), { tag: tg, name: i.n, dept: p.dept, vendor: p.po.vendorName, po: p.po.no, date: d, cost: Math.round((i.p * share) || p.po.amount / p.items.length), status: 'In use', at: Date.now() }); }
        await bt.commit(); A = null;
      }
      toast('Marked received.'); load();
    }
    else if (f.dataset.pay) {
      e.preventDefault(); const id = f.dataset.pay, p = P.find(z => z.id === id), amt = num(f.elements.amt.value);
      const v = await postVoucher({ type: 'expense', head: 'Purchases', amount: amt, party: p.po.vendorName, mode: f.elements.mode.value, ref: f.elements.ref.value.trim(), note: `${p.po.no} · invoice ${f.elements.inv.value.trim()}`, source: { kind: 'purchase', id } });
      await updateDoc(D('purchases', id), { status: 'paid', invoice: { no: f.elements.inv.value.trim(), amount: amt, date: today() }, voucher: v.id, log: arrayUnion(stamp('Paid', { note: rs(amt) })) });
      toast('Payment recorded in Finance.'); load();
    }
    else if (f.id === 'vnForm') {
      e.preventDefault(); const o = {}; for (const k of ['name', 'person', 'phone', 'email', 'gstin', 'cat', 'address']) o[k] = f.elements[k].value.trim();
      if (f.dataset.id === 'new') await addDoc(C('vendors'), { ...o, at: Date.now() }); else await updateDoc(D('vendors', f.dataset.id), o);
      vEdit = ''; toast('Vendor saved.'); loadV();
    }
  } catch (x) { toast(errMsg(x), true); }
});
