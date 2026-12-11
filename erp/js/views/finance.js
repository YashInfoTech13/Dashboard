// Finance: the college's money in and out for a financial year (April–March), budget vs actual, expense approval, day book.
import { getDocs, getDoc, query, where, setDoc, updateDoc, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, toast, errMsg, isApprover, fmt, setting } from '../core.js?v=202612111651';
import { rs, num, fyOf, fyRange, monthName, INCOME_HEADS, EXPENSE_HEADS, MODES, postVoucher, nextNo, stamp, tabs, pill, empty, csv, printDoc, confirm2, canFin, seesMoney, rr } from '../money.js?v=202612111651';

let tab = 'overview', fy = '', V = null, budget = null, adding = '', fType = '', fHead = '', fMonth = '', loadingFy = '';
export const approveAbove = () => +setting('expenseApproveAbove') || 25000;
async function load() {
  if (loadingFy === fy) return; loadingFy = fy; V = null; budget = null; rr();
  try {
    const [sn, b] = await Promise.all([getDocs(query(C('vouchers'), where('fy', '==', fy))), getDoc(D('budgets', fy))]);
    V = sn.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
    budget = b.exists() ? b.data() : { heads: {} };
  } catch (x) { V = []; budget = { heads: {} }; toast(errMsg(x), true); }
  rr();
}
const live = () => (V || []).filter(v => v.status !== 'void' && v.status !== 'rejected');
const done = () => live().filter(v => v.status === 'approved');

export default {
  render(el) {
    { const w = sessionStorage.getItem('erp-tab'); if (w) { sessionStorage.removeItem('erp-tab'); tab = w; } }
    if (!seesMoney()) { el.innerHTML = empty('Finance is open to the accounts team, the Principal and admins.'); return; }
    if (!fy) fy = fyOf();
    if (loadingFy !== fy) load();
    const pend = (V || []).filter(v => v.status === 'pending');
    el.innerHTML = `<div class="vhead"><div><h1>Finance</h1><p class="mut">Financial year ${esc(fy)} (1 April to 31 March). Every receipt, salary, purchase and honorarium lands here.</p></div>
      <div class="row"><label class="sm mut" for="fiFy">Year</label><select id="fiFy">${[0, 1, 2].map(i => { const y = +fyOf().slice(0, 4) - i; const f = `${y}-${String(y + 1).slice(2)}`; return `<option${f === fy ? ' selected' : ''}>${f}</option>`; }).join('')}</select>
      ${canFin() ? '<button class="pri" data-fi="add:expense">+ Expense</button><button data-fi="add:income">+ Income</button>' : ''}</div></div>
    ${tabs([['overview', 'Overview'], ['vouchers', 'Vouchers'], ['budget', 'Budget'], ['approve', `Approvals${pend.length ? ` <b class="nb">${pend.length}</b>` : ''}`]], tab)}
    ${adding ? form() : ''}
    ${V === null ? '<p class="mut">Loading the books…</p>' : tab === 'overview' ? overview() : tab === 'vouchers' ? vouchers() : tab === 'budget' ? budgetTab() : approveTab(pend)}`;
  }
};
function overview() {
  const d = done(), inc = d.filter(v => v.type === 'income').reduce((a, v) => a + v.amount, 0), exp = d.filter(v => v.type === 'expense').reduce((a, v) => a + v.amount, 0);
  const bTot = Object.values(budget.heads || {}).reduce((a, x) => a + num(x), 0);
  const [s] = fyRange(fy), months = Array.from({ length: 12 }, (_, i) => { const dt = new Date(+s.slice(0, 4), 3 + i, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; });
  const m = months.map(k => ({ k, i: d.filter(v => v.type === 'income' && v.date.startsWith(k)).reduce((a, v) => a + v.amount, 0), e: d.filter(v => v.type === 'expense' && v.date.startsWith(k)).reduce((a, v) => a + v.amount, 0) }));
  const top = Math.max(1, ...m.map(x => Math.max(x.i, x.e)));
  const heads = {}; d.filter(v => v.type === 'expense').forEach(v => { heads[v.head] = (heads[v.head] || 0) + v.amount; });
  return `<div class="kpis k4"><div><b>${rs(inc)}</b><span>Income</span></div><div><b>${rs(exp)}</b><span>Expense</span></div><div><b class="${inc - exp < 0 ? 'bad' : ''}">${rs(inc - exp)}</b><span>${inc - exp < 0 ? 'Deficit' : 'Surplus'}</span></div><div><b>${bTot ? Math.round(exp / bTot * 100) + '%' : '—'}</b><span>${bTot ? 'of the ' + rs(bTot) + ' budget spent' : 'No budget set'}</span></div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Month by month</h3><span class="sm"><i class="key in"></i> Income <i class="key ex"></i> Expense</span></div>
      <div class="mbars">${m.map(x => `<div title="${monthName(x.k)}: in ${rs(x.i)}, out ${rs(x.e)}"><span class="in" style="height:${x.i / top * 100}%"></span><span class="ex" style="height:${x.e / top * 100}%"></span><em>${new Date(x.k + '-01').toLocaleDateString('en-IN', { month: 'short' })}</em></div>`).join('')}</div></div>
    <div class="two"><div class="card"><h3>Where the money went</h3>${Object.keys(heads).length ? `<table class="mini"><tbody>${Object.entries(heads).sort((a, b) => b[1] - a[1]).map(([h, a]) => `<tr><td>${esc(h)}</td><td class="r">${rs(a)}</td><td style="width:40%"><span class="mbar"><i style="width:${a / exp * 100}%"></i></span></td></tr>`).join('')}</tbody></table>` : '<p class="mut">No expenses yet.</p>'}</div>
      <div class="card"><h3>Latest entries</h3>${d.slice(0, 8).map(vrow).join('') || '<p class="mut">Nothing recorded yet.</p>'}</div></div>`;
}
const vrow = v => `<div class="vrow"><span class="${v.type === 'income' ? 'in' : 'ex'}">${v.type === 'income' ? '+' : '−'}${rs(v.amount)}</span><span><b>${esc(v.head)}</b> <span class="sm mut">${esc(v.party || '')}</span></span><span class="sm mut">${fmt(v.date, { day: 'numeric', month: 'short' })}</span></div>`;
function vouchers() {
  const list = (V || []).filter(v => (!fType || v.type === fType) && (!fHead || v.head === fHead) && (!fMonth || (v.date || '').startsWith(fMonth)));
  const heads = [...new Set((V || []).map(v => v.head))].sort();
  const tot = list.filter(v => v.status === 'approved').reduce((a, v) => a + (v.type === 'income' ? v.amount : -v.amount), 0);
  return `<div class="ctl card"><div><label for="fiT">Type</label><select id="fiT"><option value="">All</option><option value="income"${fType === 'income' ? ' selected' : ''}>Income</option><option value="expense"${fType === 'expense' ? ' selected' : ''}>Expense</option></select></div>
    <div><label for="fiH">Head</label><select id="fiH"><option value="">All heads</option>${heads.map(h => `<option${h === fHead ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></div>
    <div><label for="fiM">Month</label><input id="fiM" type="month" value="${fMonth}"></div><div class="row" style="flex:0 0 auto"><button data-fi="csv">Download (CSV)</button><button data-fi="daybook">Print day book</button></div></div>
    <p class="sm mut">${list.length} entries · net ${rs(tot)}</p>
    ${list.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>No.</th><th>Date</th><th>Head</th><th>Party</th><th>Mode</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.slice(0, 400).map(v => `<tr${v.status === 'void' ? ' class="void"' : ''}><td>${esc(v.no || '')}</td><td>${fmt(v.date, { day: 'numeric', month: 'short' })}</td><td>${esc(v.head)}<span class="sm mut" style="display:block">${esc(v.note || '')}</span></td><td>${esc(v.party || '')}</td><td>${esc(v.mode || '')}${v.ref ? `<span class="sm mut" style="display:block">${esc(v.ref)}</span>` : ''}</td>
      <td class="r"><b class="${v.type === 'income' ? 'good' : ''}">${v.type === 'income' ? '+' : '−'}${rs(v.amount)}</b></td><td>${status(v)}</td><td><div class="acts"><button class="sm" data-fi="print:${v.id}">Print</button>${canFin() && v.status !== 'void' && !v.source ? `<button class="sm" data-fi="void:${v.id}">Cancel</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : empty('No entries match.')}`;
}
const status = v => v.status === 'approved' ? pill('Done', 'tl') : v.status === 'pending' ? pill('Waiting for approval', 'wip') : v.status === 'void' ? pill('Cancelled') : pill('Rejected', 'cl');
function budgetTab() {
  const spent = {}; done().filter(v => v.type === 'expense').forEach(v => { spent[v.head] = (spent[v.head] || 0) + v.amount; });
  const heads = [...new Set([...EXPENSE_HEADS, ...Object.keys(budget.heads || {}), ...Object.keys(spent)])];
  return `<form id="bdForm" class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Budget for ${esc(fy)}</h3>${canFin() ? '<button class="pri">Save budget</button>' : ''}</div>
    <table class="mini"><thead><tr><th>Head</th><th class="r">Budget</th><th class="r">Spent</th><th style="width:30%">Used</th></tr></thead><tbody>
    ${heads.map(h => { const b = num((budget.heads || {})[h]), sp = spent[h] || 0, p = b ? sp / b * 100 : 0; return `<tr><td>${esc(h)}</td><td class="r">${canFin() ? `<input class="bdIn" data-h="${esc(h)}" inputmode="decimal" value="${b || ''}" style="max-width:130px;text-align:right" aria-label="Budget for ${esc(h)}">` : rs(b)}</td><td class="r">${rs(sp)}</td><td>${b ? `<span class="mbar${p > 100 ? ' warn' : ''}"><i style="width:${Math.min(100, p)}%"></i></span> <span class="sm${p > 100 ? ' bad' : ''}">${Math.round(p)}%</span>` : '<span class="sm mut">—</span>'}</td></tr>`; }).join('')}
    </tbody></table></form>`;
}
function approveTab(pend) {
  if (!isApprover(S.me)) return empty('Expenses above ' + rs(approveAbove()) + ' wait here for the Principal or an admin.');
  return pend.length ? pend.map(v => `<div class="card"><div class="row" style="justify-content:space-between"><b>${rs(v.amount)} · ${esc(v.head)}</b>${pill('Waiting for approval', 'wip')}</div>
    <p>${esc(v.party || '')} ${v.note ? '· ' + esc(v.note) : ''}</p><p class="sm mut">Entered by ${esc(v.byName || '')} on ${fmt(v.date, { day: 'numeric', month: 'short' })}${v.ref ? ' · ref ' + esc(v.ref) : ''}</p>
    <div class="row"><button class="pri" data-fi="ok:${v.id}">Approve</button><button data-fi="no:${v.id}">Reject</button></div></div>`).join('') : empty('Nothing waiting. Expenses above ' + rs(approveAbove()) + ' come here before they count.');
}
function form() {
  const inc = adding === 'income';
  return `<form id="vcForm" class="card" data-type="${adding}"><div class="row" style="justify-content:space-between"><h2>${inc ? 'Record income' : 'Record an expense'}</h2><button type="button" data-fi="add:">Close</button></div>
    <div class="fgrid"><div><label for="vcHead">Head</label><select id="vcHead">${(inc ? INCOME_HEADS : EXPENSE_HEADS).map(h => `<option>${h}</option>`).join('')}</select></div>
    <div><label for="vcAmt">Amount (₹)</label><input id="vcAmt" inputmode="decimal" required></div><div><label for="vcDate">Date</label><input id="vcDate" type="date" value="${today()}" max="${today()}"></div>
    <div><label for="vcParty">${inc ? 'Received from' : 'Paid to'}</label><input id="vcParty" maxlength="80" required></div><div><label for="vcMode">Mode</label><select id="vcMode">${MODES.map(m => `<option>${m}</option>`).join('')}</select></div>
    <div><label for="vcRef">Bill / UTR / cheque no.</label><input id="vcRef" maxlength="40"></div><div class="wide"><label for="vcNote">Note</label><input id="vcNote" maxlength="140"></div>
    <div class="save wide"><button class="pri">Save</button>${inc ? '' : ` <span class="sm mut">Above ${rs(approveAbove())} it waits for the Principal or an admin.</span>`}</div></div></form>`;
}
function voucherPrint(v) {
  printDoc(v.no, `<h2>${v.type === 'income' ? 'Receipt voucher' : 'Payment voucher'}</h2><div class="grid"><div><b>Voucher no.</b> ${esc(v.no)}</div><div><b>Date</b> ${fmt(v.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div><b>${v.type === 'income' ? 'Received from' : 'Paid to'}</b> ${esc(v.party || '')}</div><div><b>Mode</b> ${esc(v.mode || '')} ${esc(v.ref || '')}</div><div><b>Head</b> ${esc(v.head)}</div><div><b>Status</b> ${esc(v.status)}</div></div>
    <table><tr><th>Particulars</th><th class="r">Amount</th></tr><tr><td>${esc(v.note || v.head)}</td><td class="r">${rs(v.amount)}</td></tr></table>
    <p class="muted">${(v.log || []).map(l => `${esc(l.what)} by ${esc(l.byName)} on ${new Date(l.at).toLocaleString('en-IN')}`).join('<br>')}</p><div class="sig"><div>Prepared by</div><div>Approved by</div><div>Receiver</div></div>`);
}

document.addEventListener('change', e => {
  if (S.view !== 'finance') return;
  if (e.target.id === 'fiFy') { fy = e.target.value; loadingFy = ''; rr(); }
  if (e.target.id === 'fiT') { fType = e.target.value; rr(); } if (e.target.id === 'fiH') { fHead = e.target.value; rr(); } if (e.target.id === 'fiM') { fMonth = e.target.value; rr(); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'finance') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-fi]'); if (!b) return; const [a, x] = b.dataset.fi.split(':'); const v = (V || []).find(z => z.id === x);
  try {
    if (a === 'add') { adding = x || ''; rr(); }
    else if (a === 'print') voucherPrint(v);
    else if (a === 'void') { if (!confirm2(b, 'Tap again to cancel')) return; await updateDoc(D('vouchers', x), { status: 'void', log: arrayUnion(stamp('Cancelled')) }); v.status = 'void'; toast('Entry cancelled. It stays in the books, marked cancelled.'); rr(); }
    else if (a === 'ok' || a === 'no') { await updateDoc(D('vouchers', x), { status: a === 'ok' ? 'approved' : 'rejected', log: arrayUnion(stamp(a === 'ok' ? 'Approved' : 'Rejected')) }); v.status = a === 'ok' ? 'approved' : 'rejected'; toast(a === 'ok' ? 'Approved.' : 'Rejected.'); rr(); }
    else if (a === 'csv') csv(`vouchers-${fy}.csv`, [['No', 'Date', 'Type', 'Head', 'Party', 'Mode', 'Ref', 'Amount', 'Status', 'Note'], ...(V || []).map(v => [v.no, v.date, v.type, v.head, v.party, v.mode, v.ref, v.amount, v.status, v.note])]);
    else if (a === 'daybook') { const d = fMonth || today().slice(0, 7), L = done().filter(v => v.date.startsWith(d)).sort((p, q) => p.date.localeCompare(q.date)); let bal = 0;
      printDoc('Day book ' + d, `<h2>Day book · ${monthName(d)}</h2><table><tr><th>Date</th><th>No.</th><th>Particulars</th><th class="r">Receipts</th><th class="r">Payments</th><th class="r">Balance</th></tr>${L.map(v => { bal += v.type === 'income' ? v.amount : -v.amount; return `<tr><td>${esc(v.date)}</td><td>${esc(v.no)}</td><td>${esc(v.head)} · ${esc(v.party || '')}</td><td class="r">${v.type === 'income' ? rs(v.amount) : ''}</td><td class="r">${v.type === 'expense' ? rs(v.amount) : ''}</td><td class="r">${rs(bal)}</td></tr>`; }).join('')}</table>`); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'vcForm') {
    e.preventDefault(); const f = e.target, g = id => f.querySelector('#' + id), type = f.dataset.type, amt = num(g('vcAmt').value), btn = f.querySelector('.pri');
    if (amt <= 0) { toast('Enter an amount.', true); return; }
    btn.disabled = true;
    try {
      const needs = type === 'expense' && amt > approveAbove() && !isApprover(S.me);
      await postVoucher({ type, head: g('vcHead').value, amount: amt, date: g('vcDate').value, party: g('vcParty').value.trim(), mode: g('vcMode').value, ref: g('vcRef').value.trim(), note: g('vcNote').value.trim(), status: needs ? 'pending' : 'approved' });
      adding = ''; loadingFy = ''; toast(needs ? 'Saved. It waits for approval before it counts.' : 'Saved.'); rr();
    } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
  }
  if (e.target.id === 'bdForm') {
    e.preventDefault(); const heads = {}; e.target.querySelectorAll('.bdIn').forEach(i => { const n = num(i.value); if (n) heads[i.dataset.h] = n; });
    try { await setDoc(D('budgets', fy), { fy, heads, at: Date.now(), by: S.uid }); budget = { heads }; toast('Budget saved.'); rr(); } catch (x) { toast(errMsg(x), true); }
  }
});
export { nextNo };
