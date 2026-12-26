// Shared helpers for the money modules: rupees, financial year, access, numbering, vouchers, CSV, print.
import { doc, runTransaction, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, isManager, isApprover, isHod, isTeacher, lvlOf, today } from './core.js?v=202612261620';

/* ---------- rupees ---------- */
const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const rs = n => { const v = Math.round(+n || 0); return (v < 0 ? '−₹' : '₹') + INR.format(Math.abs(v)); };
export const rs2 = n => '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(+n || 0);
export const num = v => { const x = parseFloat(String(v ?? '').replace(/[₹,\s]/g, '')); return isFinite(x) ? x : 0; };
// Indian words for cheques and receipts: 1,23,450 -> "One lakh twenty-three thousand four hundred fifty"
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const two = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
const three = n => (n >= 100 ? ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '');
export function words(n) {
  n = Math.round(+n || 0); if (!n) return 'Zero rupees only';
  const parts = []; const cr = Math.floor(n / 1e7), lk = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1e3) % 100, rest = n % 1000;
  if (cr) parts.push(three(cr) + ' crore'); if (lk) parts.push(two(lk) + ' lakh'); if (th) parts.push(two(th) + ' thousand'); if (rest) parts.push(three(rest));
  const s = parts.join(' ').trim(); return s[0].toUpperCase() + s.slice(1) + ' rupees only';
}

/* ---------- financial year: April to March ---------- */
export const fyOf = (d = today()) => { const [y, m] = d.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
export const fyRange = fy => { const s = +fy.slice(0, 4); return [`${s}-04-01`, `${s + 1}-03-31`]; };
export const monthName = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/* ---------- who can do what (admins always can; others by the switches in People & accounts) ---------- */
export const PERMS = [['accounts', 'Accounts & finance', 'Fees, receipts, vouchers, budget'], ['payroll', 'Payroll', 'Salaries, payslips, bank sheet'], ['purchase', 'Purchase', 'Vendors, orders, goods received, assets'],
  ['admissions', 'Admissions', 'Enquiries, applications, admitting students'], ['library', 'Library', 'Catalogue, issue and return'], ['hr', 'HR · recruitment & joining', 'Openings, interviews, new staff entry, logins, documents'],
  ['hrhead', 'Head HR', 'Cross-checks new staff details and documents'], ['dean', 'Dean / School head', 'Approves new staff and assigns a program lead'], ['it', 'IT & biometric', 'Thumb registration, devices'],
  ['idcard', 'ID cards', 'Prints and hands over staff and student ID cards'], ['exams', 'Exam cell', 'Exam schedule, seating, hall tickets, online tests, results'], ['tp', 'Training & Placement', 'Drives, eligibility, rounds, offers, joining, reports'], ['iqac', 'Accreditation (NBA, NIRF)', 'NBA SAR and NIRF reports, intake, research register'], ['rnd', 'Research & development head', 'Checks and returns research entries, research reports, asks staff to update'], ['sa', 'Student affairs', 'Student activities, scholarships and student support (add-ons)'], ['estate', 'Estate & green campus', 'Rooms, labs, maintenance, green campus (add-ons)'], ['comm', 'Committees', 'Committees, meetings, minutes (add-on)'], ['hostel', 'Hostel warden', 'Rooms, allotment, outpasses, roll call (add-on)'], ['transport', 'Transport', 'Routes, stops, bus allotment (add-on)'], ['canteen', 'Canteen', 'Menu, order queue, mess menu, sales (add-on)'], ['gate', 'Security / gate', 'Visitor register and gate passes (add-on)'], ['icc', 'ICC & anti-ragging committee', 'Reads confidential complaints, responds to SOS (add-on)'], ['counsel', 'Student counsellor', 'Sees every student’s wellbeing check-ins (add-on)']];
// Designation → the access it usually needs. The college admin can still switch each one on or off.
export const PRESETS = [['HR executive', ['hr']], ['HR head', ['hr', 'hrhead']], ['Dean / School head', ['dean']], ['IT administrator', ['it']], ['Librarian', ['library', 'idcard']],
  ['Accountant', ['accounts']], ['Payroll officer', ['payroll']], ['Purchase officer', ['purchase']], ['Admission officer', ['admissions']], ['Exam controller', ['exams']], ['Registrar', ['hr', 'hrhead', 'exams', 'idcard']], ['Placement officer', ['tp']], ['T&P coordinator', ['tp']], ['Training & placement head', ['tp']], ['IQAC / NBA coordinator', ['iqac']], ['Research / R&D head', ['rnd']], ['Dean research', ['rnd', 'iqac']], ['Student welfare officer', ['sa']], ['Estate officer', ['estate']], ['Committee coordinator', ['comm']]];
export const has = (k, s = S.me) => !!s && (isManager(s) || S.isSuper || (s.perms || []).includes(k));
export const canFin = () => has('accounts');
export const canPay = () => has('payroll');
export const canBuy = () => has('purchase');
export const seesMoney = () => canFin() || isApprover(S.me);          // principal can view finance
export const isMentor = () => isTeacher(S.me);

/* ---------- running numbers: RCP/2026-27/0001 ---------- */
export async function nextNo(kind, prefix, fy = fyOf()) {
  const ref = D('counters', `${kind}_${fy}`);
  const n = await runTransaction(db, async t => { const x = await t.get(ref); const v = (x.exists() ? x.data().n : 0) + 1; t.set(ref, { n: v, kind, fy }); return v; });
  return fy === 'all' ? `${prefix}/${String(n).padStart(5, '0')}` : `${prefix}/${fy}/${String(n).padStart(4, '0')}`;
}

/* ---------- vouchers: every rupee in or out of the college ---------- */
export const INCOME_HEADS = ['Tuition fees', 'Exam fees', 'Other fees', 'Grants', 'Donations', 'Interest', 'Other income'];
export const EXPENSE_HEADS = ['Salaries', 'Purchases', 'Honorarium', 'Electricity & water', 'Rent', 'Repairs & maintenance', 'Events', 'Travel', 'Printing & stationery', 'Internet & phone', 'Library', 'Lab consumables', 'Other expense'];
export const MODES = ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'Card', 'DD'];
export const stamp = (what, extra = {}) => ({ what, by: S.uid, byName: S.me?.name || '', at: Date.now(), ...extra });
export async function postVoucher(v) {
  const fy = fyOf(v.date || today());
  const no = await nextNo(v.type === 'income' ? 'vin' : 'vex', v.type === 'income' ? 'IN' : 'EX', fy);
  const r = await addDoc(C('vouchers'), { status: 'approved', ...v, no, fy, date: v.date || today(), amount: Math.round(num(v.amount) * 100) / 100, by: S.uid, byName: S.me?.name || '', at: Date.now(), log: [stamp(v.type === 'income' ? 'Received' : 'Paid')] });
  // Every approved expense is checked against its budget line; crossing the alert level or the limit alerts the right people.
  if (v.type === 'expense' && (v.status || 'approved') === 'approved') import('./budgetwatch.js?v=202612261620').then(m => m.budgetWatch(fy)).catch(() => {});
  return r;
}

/* ---------- small UI helpers ---------- */
export const tabs = (list, now, attr = 'data-mt') => `<div class="tabs" role="tablist">${list.map(([k, t]) => `<button role="tab" ${attr}="${k}" aria-selected="${now === k}">${t}</button>`).join('')}</div>`;
export const pill = (t, kind = '') => `<span class="tag ${kind}">${esc(t)}</span>`;
export const empty = (t, act = '') => `<div class="card emptyc"><p>${t}</p>${act}</div>`;
export function csv(name, rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Prints one block (receipt, payslip, PO, letter) on a clean page with the college header.
export function printDoc(title, inner) {
  const col = S.college || {}, logo = col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : '';
  const w = window.open('', '_blank', 'width=900,height=1000'); if (!w) return;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14203F;margin:32px}
    .hd{display:flex;gap:16px;align-items:center;border-bottom:2px solid #0F1E4A;padding-bottom:12px;margin-bottom:18px}.hd img{height:58px}
    .hd b{font-size:20px;display:block}.hd span{color:#4A5578;font-size:13px}h2{margin:0 0 12px;font-size:18px;letter-spacing:.02em}
    table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #D7DEEF;padding:7px 9px;text-align:left}th{background:#F4F6FB}
    .r{text-align:right}.tot td{font-weight:700}.muted{color:#4A5578}.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin:8px 0 14px}
    .sig{display:flex;justify-content:space-between;margin-top:56px}.sig div{border-top:1px solid #14203F;padding-top:6px;min-width:180px;text-align:center}
    .foot{margin-top:28px;font-size:12px;color:#4A5578;border-top:1px dashed #D7DEEF;padding-top:8px}@media print{body{margin:14mm}}</style></head><body>
    <div class="hd">${logo}<div><b>${esc(col.name || 'College')}</b><span>${esc([col.address, col.city].filter(Boolean).join(', '))}${col.phone ? ' · ' + esc(col.phone) : ''}${col.website ? ' · ' + esc(col.website) : ''}</span></div></div>
    ${inner}<p class="foot">Computer-generated by ${esc(col.short || col.name || '')} ERP · powered by Yash Infotech</p>
    </body></html>`);
  w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 300);
}
// Tap-twice confirm for buttons that change money or records.
export function confirm2(b, label = 'Tap again to confirm') {
  if (b.dataset.ok === '1') return true;
  const t = b.textContent; b.dataset.ok = '1'; b.textContent = label;
  setTimeout(() => { b.dataset.ok = ''; b.textContent = t; }, 4000); return false;
}
export const rr = () => window.__erpRender && window.__erpRender();
export { isHod, lvlOf };
