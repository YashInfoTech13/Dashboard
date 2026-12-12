// Payroll: salary structure per person, a monthly pay run (draft → locked), payslips, bank sheet. Staff see their own payslips.
import { getDocs, getDoc, query, where, setDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, toast, errMsg, av, activeStaff, showId, lvlName, parse, ymd } from '../core.js?v=202612121038';
import { rs, num, words, monthName, postVoucher, tabs, pill, empty, csv, printDoc, confirm2, canPay, rr } from '../money.js?v=202612121038';

let tab = 'run', sal = null, ym = '', run = null, runFor = '', edit = '', rows = null;
const DEF = { basic: 0, daPct: 0, hraPct: 10, ta: 0, special: 0, other: 0, pf: true, esi: false, pt: true, gender: '', tds: 0, adv: 0, bank: '', acct: '', ifsc: '', pan: '', uan: '' };
const curMonth = () => today().slice(0, 7);
async function loadSal() { try { sal = {}; (await getDocs(C('salary'))).docs.forEach(d => { sal[d.id] = { ...DEF, ...d.data() }; }); } catch (x) { sal = {}; toast(errMsg(x), true); } rr(); }
async function loadRun() { runFor = ym; run = null; rows = null; rr(); try { const d = await getDoc(D('payruns', ym)); run = d.exists() ? d.data() : null; } catch (x) { toast(errMsg(x), true); } rr(); }

/* ---------- the arithmetic (Indian statutory defaults; Maharashtra professional tax) ---------- */
export function profTax(gross, gender, month) {
  const feb = month.endsWith('-02');
  if (gender === 'Female') return gross <= 25000 ? 0 : feb ? 300 : 200;
  return gross <= 7500 ? 0 : gross <= 10000 ? 175 : feb ? 300 : 200;
}
export function compute(st, s, month, lop) {
  const dim = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(), paid = Math.max(0, dim - (lop || 0)), f = paid / dim;
  const basic = num(st.basic), da = basic * num(st.daPct) / 100, hra = basic * num(st.hraPct) / 100;
  const earn = { Basic: basic * f, DA: da * f, HRA: hra * f, TA: num(st.ta) * f, Special: num(st.special) * f, Other: num(st.other) * f };
  const gross = Object.values(earn).reduce((a, x) => a + x, 0);
  const pfWage = Math.min(15000, (basic + da) * f);
  const ded = { PF: st.pf ? Math.round(pfWage * 0.12) : 0, ESI: st.esi && gross <= 21000 ? Math.ceil(gross * 0.0075) : 0, 'Professional tax': st.pt ? profTax(gross, st.gender, month) : 0, TDS: num(st.tds), 'Advance / loan': num(st.adv) };
  const dTot = Object.values(ded).reduce((a, x) => a + x, 0);
  const R = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  return { uid: s.id, name: s.name, empId: showId(s), role: s.role || '', dept: s.dept || '', days: dim, lop: lop || 0, paidDays: paid, earn: R(earn), ded: R(ded), gross: Math.round(gross), deductions: Math.round(dTot), net: Math.round(gross - dTot), employerPf: st.pf ? Math.round(pfWage * 0.12) : 0, bank: st.bank, acct: st.acct, ifsc: st.ifsc, pan: st.pan, uan: st.uan };
}
// Leave without pay inside the month, from approved leave the payroll user can see.
function lopOf(uid, month) {
  let n = 0;
  for (const l of S.leaves || []) {
    if (l.uid !== uid || l.status !== 'approved' || l.type !== 'LWP') continue;
    for (let d = parse(l.from); ymd(d) <= l.to; d.setDate(d.getDate() + 1)) if (ymd(d).startsWith(month)) n += l.half ? 0.5 : 1;
  }
  return n;
}

export default {
  keep: () => !!document.querySelector('#salForm[data-dirty]'),
  render(el) {
    if (!canPay()) { el.innerHTML = empty('Payroll is handled by the payroll team. Your own payslips are in <a href="#payslips">My payslips</a>.'); return; }
    if (sal === null) { sal = {}; loadSal(); }
    if (!ym) ym = curMonth(); if (runFor !== ym) loadRun();
    el.innerHTML = `<div class="vhead"><div><h1>Payroll</h1><p class="mut">Set each person’s salary once. Every month: check, lock, pay, and payslips appear for staff.</p></div></div>
      ${tabs([['run', 'Monthly pay run'], ['structure', 'Salary structures']], tab)}${tab === 'run' ? runTab() : structTab()}`;
  }
};
function structTab() {
  const list = activeStaff(), s = edit && list.find(x => x.id === edit), st = s ? { ...DEF, ...(sal[s.id] || {}) } : null;
  const nb = list.filter(x => !num((sal[x.id] || {}).basic)).length;
  return `${st ? `<form id="salForm" class="card" data-id="${s.id}"><div class="row" style="justify-content:space-between"><h2>Salary · ${esc(s.name)}</h2><button type="button" data-pr="edit:">Close</button></div>
      <h3>Earnings (per month)</h3><div class="fgrid">${[['basic', 'Basic pay ₹'], ['daPct', 'DA % of basic'], ['hraPct', 'HRA % of basic'], ['ta', 'Transport allowance ₹'], ['special', 'Special allowance ₹'], ['other', 'Other allowance ₹']].map(([k, l]) => `<div><label>${l}</label><input name="${k}" inputmode="decimal" value="${st[k] || ''}"></div>`).join('')}</div>
      <h3>Deductions</h3><div class="fgrid"><label class="chk"><input type="checkbox" name="pf"${st.pf ? ' checked' : ''}> PF (12% of basic + DA, wage capped at ₹15,000)</label><label class="chk"><input type="checkbox" name="esi"${st.esi ? ' checked' : ''}> ESI (0.75% when gross ≤ ₹21,000)</label>
        <label class="chk"><input type="checkbox" name="pt"${st.pt ? ' checked' : ''}> Professional tax (Maharashtra)</label><div><label>Gender (for professional tax)</label><select name="gender"><option value="">—</option>${['Female', 'Male', 'Other'].map(g => `<option${g === st.gender ? ' selected' : ''}>${g}</option>`).join('')}</select></div>
        <div><label>TDS per month ₹</label><input name="tds" inputmode="decimal" value="${st.tds || ''}"></div><div><label>Advance / loan recovery ₹</label><input name="adv" inputmode="decimal" value="${st.adv || ''}"></div></div>
      <h3>Bank and IDs</h3><div class="fgrid">${[['bank', 'Bank'], ['acct', 'Account no.'], ['ifsc', 'IFSC'], ['pan', 'PAN'], ['uan', 'UAN (PF)']].map(([k, l]) => `<div><label>${l}</label><input name="${k}" maxlength="40" value="${esc(st[k] || '')}"></div>`).join('')}</div>
      <p class="sm mut" id="salPrev">${prevLine(st, s)}</p><div class="save"><button class="pri">Save salary</button></div></form>` : ''}
    ${nb ? `<p class="card note-warn">${nb} of ${list.length} people have no salary set yet. They are left out of the pay run.</p>` : ''}
    <div class="scroll"><table class="staff stack"><thead><tr><th>Person</th><th>Level</th><th class="r">Basic</th><th class="r">Gross / month</th><th class="r">Net / month</th><th></th></tr></thead><tbody>
    ${list.map(x => { const t = sal[x.id], c = t && num(t.basic) ? compute(t, x, curMonth(), 0) : null; return `<tr><td><span class="ph">${av(x.id, x.name, 30)}<span>${esc(x.name)}<span class="sm mut" style="display:block">${esc(showId(x))} · ${esc(x.dept || '')}</span></span></span></td><td>${esc(lvlName(x))}</td>
      <td class="r">${c ? rs(t.basic) : '<span class="mut">Not set</span>'}</td><td class="r">${c ? rs(c.gross) : ''}</td><td class="r">${c ? '<b>' + rs(c.net) + '</b>' : ''}</td><td><button data-pr="edit:${x.id}">${c ? 'Edit' : 'Set salary'}</button></td></tr>`; }).join('')}</tbody></table></div>`;
}
const prevLine = (st, s) => { const c = compute(st, s, curMonth(), 0); return `This month: gross ${rs(c.gross)}, deductions ${rs(c.deductions)}, net ${rs(c.net)}.`; };
function runTab() {
  const list = activeStaff().filter(s => num((sal[s.id] || {}).basic));
  if (!rows) rows = run ? run.rows : list.map(s => compute(sal[s.id], s, ym, lopOf(s.id, ym)));
  const locked = run && run.status === 'locked', T = rows.reduce((a, r) => ({ g: a.g + r.gross, d: a.d + r.deductions, n: a.n + r.net, pf: a.pf + r.ded.PF + r.employerPf }), { g: 0, d: 0, n: 0, pf: 0 });
  return `<div class="ctl card"><div><label for="prM">Month</label><input id="prM" type="month" value="${ym}" max="${curMonth()}"></div>
      <div class="row" style="flex:0 0 auto">${locked ? pill('Locked and paid', 'tl') : run ? pill('Draft saved', 'wip') : pill('Not run yet')}</div></div>
    <div class="kpis k4"><div><b>${rows.length}</b><span>People paid</span></div><div><b>${rs(T.g)}</b><span>Gross</span></div><div><b>${rs(T.d)}</b><span>Deductions</span></div><div><b>${rs(T.n)}</b><span>Net to bank</span></div></div>
    ${!rows.length ? empty('Set salaries first in Salary structures.', '<button data-mt="structure">Set salaries</button>') : `<div class="scroll"><table class="staff stack"><thead><tr><th>Person</th><th class="r">Days</th><th class="r">Loss of pay</th><th class="r">Gross</th><th class="r">PF</th><th class="r">PT</th><th class="r">TDS + other</th><th class="r">Net</th><th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td><b>${esc(r.name)}</b><span class="sm mut" style="display:block">${esc(r.empId)}</span></td><td class="r">${r.paidDays}/${r.days}</td>
      <td class="r">${locked ? r.lop : `<input class="lop" data-i="${i}" inputmode="decimal" value="${r.lop}" style="max-width:70px;text-align:right" aria-label="Loss of pay days for ${esc(r.name)}">`}</td>
      <td class="r">${rs(r.gross)}</td><td class="r">${rs(r.ded.PF)}</td><td class="r">${rs(r.ded['Professional tax'])}</td><td class="r">${rs(r.ded.TDS + r.ded.ESI + r.ded['Advance / loan'])}</td><td class="r"><b>${rs(r.net)}</b></td>
      <td><button class="sm" data-pr="slip:${i}">Payslip</button></td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:12px">${locked ? `<button data-pr="bank">Bank transfer sheet (CSV)</button><button data-pr="regcsv">Salary register (CSV)</button><span class="sm mut">Locked by ${esc(run.byName || '')} on ${new Date(run.lockedAt).toLocaleDateString('en-IN')}. PF to deposit (employee + employer): ${rs(T.pf)}.</span>`
      : `<button data-pr="save">Save draft</button><button class="pri" data-pr="lock">Lock ${monthName(ym)} and publish payslips</button><span class="sm mut">Locking posts ${rs(T.g)} to Finance as Salaries and shows each person their payslip.</span>`}</div>`}`;
}
export function slipHtml(r, month) {
  const er = Object.entries(r.earn).filter(([, v]) => v), dd = Object.entries(r.ded).filter(([, v]) => v);
  const n = Math.max(er.length, dd.length);
  return `<h2>Payslip · ${monthName(month)}</h2><div class="grid"><div><b>Name</b> ${esc(r.name)}</div><div><b>Employee ID</b> ${esc(r.empId)}</div><div><b>Designation</b> ${esc(r.role || '')}</div><div><b>Department</b> ${esc(r.dept || '')}</div>
    <div><b>Paid days</b> ${r.paidDays} of ${r.days}${r.lop ? ` (loss of pay ${r.lop})` : ''}</div><div><b>Bank</b> ${esc(r.bank || '')} ${r.acct ? '· ****' + esc(String(r.acct).slice(-4)) : ''}</div><div><b>PAN</b> ${esc(r.pan || '')}</div><div><b>UAN</b> ${esc(r.uan || '')}</div></div>
    <table><tr><th>Earnings</th><th class="r">₹</th><th>Deductions</th><th class="r">₹</th></tr>${Array.from({ length: n }, (_, i) => `<tr><td>${esc((er[i] || [])[0] || '')}</td><td class="r">${er[i] ? rs(er[i][1]) : ''}</td><td>${esc((dd[i] || [])[0] || '')}</td><td class="r">${dd[i] ? rs(dd[i][1]) : ''}</td></tr>`).join('')}
    <tr class="tot"><td>Gross</td><td class="r">${rs(r.gross)}</td><td>Total deductions</td><td class="r">${rs(r.deductions)}</td></tr></table>
    <p style="font-size:17px"><b>Net pay: ${rs(r.net)}</b></p><p class="muted">${words(r.net)}</p><div class="sig"><div>Payroll</div><div>Principal / Director</div></div>`;
}

document.addEventListener('change', e => { if (S.view === 'payroll' && e.target.id === 'prM') { ym = e.target.value || curMonth(); rr(); } });
document.addEventListener('input', e => {
  if (S.view !== 'payroll') return;
  const f = e.target.closest('#salForm'); if (f) { f.dataset.dirty = '1'; const st = readSal(f), s = S.staff.find(x => x.id === f.dataset.id); document.getElementById('salPrev').textContent = prevLine(st, s); }
  if (e.target.classList.contains('lop')) { const i = +e.target.dataset.i, r = rows[i], s = S.staff.find(x => x.id === r.uid); rows[i] = compute(sal[r.uid], s, ym, num(e.target.value)); clearTimeout(window.__prT); window.__prT = setTimeout(rr, 600); }
});
const readSal = f => { const o = { ...DEF }; for (const k of Object.keys(DEF)) { const i = f.elements[k]; if (!i) continue; o[k] = i.type === 'checkbox' ? i.checked : typeof DEF[k] === 'number' ? num(i.value) : i.value.trim(); } return o; };
document.addEventListener('click', async e => {
  if (S.view !== 'payroll') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-pr]'); if (!b) return; const [a, x] = b.dataset.pr.split(':');
  try {
    if (a === 'edit') { edit = x || ''; rr(); }
    else if (a === 'slip') printDoc('Payslip', slipHtml(rows[+x], ym));
    else if (a === 'save') { await setDoc(D('payruns', ym), { month: ym, status: 'draft', rows, by: S.uid, byName: S.me.name, at: Date.now() }); run = { status: 'draft', rows }; toast('Draft saved.'); rr(); }
    else if (a === 'lock') {
      if (!confirm2(b, 'Tap again: lock and publish')) return; b.disabled = true;
      const g = rows.reduce((s, r) => s + r.gross, 0), n = rows.reduce((s, r) => s + r.net, 0);
      const bt = writeBatch(db);
      bt.set(D('payruns', ym), { month: ym, status: 'locked', rows, by: S.uid, byName: S.me.name, at: Date.now(), lockedAt: Date.now(), gross: g, net: n });
      for (const r of rows) bt.set(D('payslips', `${ym}_${r.uid}`), { ...r, month: ym, at: Date.now() });
      await bt.commit();
      await postVoucher({ type: 'expense', head: 'Salaries', amount: g, party: `${rows.length} staff`, mode: 'Bank transfer', date: today(), note: `Salaries ${monthName(ym)} · net ${rs(n)}`, source: { kind: 'payroll', id: ym } });
      run = { status: 'locked', rows, byName: S.me.name, lockedAt: Date.now() }; toast(`${monthName(ym)} locked. Payslips are live for staff.`); rr();
    }
    else if (a === 'bank') csv(`bank-transfer-${ym}.csv`, [['Name', 'Employee ID', 'Bank', 'Account no.', 'IFSC', 'Net pay'], ...rows.map(r => [r.name, r.empId, r.bank, r.acct, r.ifsc, r.net])]);
    else if (a === 'regcsv') csv(`salary-register-${ym}.csv`, [['Name', 'Employee ID', 'Paid days', 'LOP', ...Object.keys(rows[0].earn), 'Gross', ...Object.keys(rows[0].ded), 'Deductions', 'Net', 'Employer PF'], ...rows.map(r => [r.name, r.empId, r.paidDays, r.lop, ...Object.values(r.earn), r.gross, ...Object.values(r.ded), r.deductions, r.net, r.employerPf])]);
  } catch (x2) { toast(errMsg(x2), true); b.disabled = false; }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'salForm') return; e.preventDefault();
  const f = e.target, st = readSal(f);
  try { await setDoc(D('salary', f.dataset.id), { ...st, at: Date.now(), by: S.uid }); sal[f.dataset.id] = st; edit = ''; rows = run ? run.rows : null; toast('Salary saved.'); rr(); } catch (x) { toast(errMsg(x), true); }
});

/* ---------- My payslips (everyone) ---------- */
let mine = null;
export const payslips = {
  render(el) {
    if (mine === null) { mine = []; getDocs(query(C('payslips'), where('uid', '==', S.uid))).then(sn => { mine = sn.docs.map(d => d.data()).sort((a, b) => b.month.localeCompare(a.month)); rr(); }).catch(x => toast(errMsg(x), true)); }
    el.innerHTML = `<div class="vhead"><div><h1>My payslips</h1><p class="mut">Every locked month appears here. Print or save as PDF.</p></div></div>
      ${mine.length ? `<div class="cards3">${mine.map((p, i) => `<div class="card"><h3>${monthName(p.month)}</h3><p class="big">${rs(p.net)}</p><p class="sm mut">Gross ${rs(p.gross)} · deductions ${rs(p.deductions)} · ${p.paidDays}/${p.days} days</p><button data-ps="${i}">View and print</button></div>`).join('')}</div>` : empty('No payslips yet. They appear once payroll locks a month.')}`;
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-ps]'); if (b && S.view === 'payslips') printDoc('Payslip', slipHtml(mine[+b.dataset.ps], mine[+b.dataset.ps].month)); });
