// Library: catalogue with accession numbers, issue to students or staff, returns with late fine, overdue list, my books.
import { getDocs, query, where, addDoc, updateDoc, runTransaction, increment } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, addD, toast, errMsg, fmt, setting, activeStaff, parse } from '../core.js?v=202612111642';
import { className, studentsOf } from '../academics.js?v=202612111642';
import { has, rs, nextNo, postVoucher, tabs, pill, empty, csv, rr } from '../money.js?v=202612111642';

let B = null, Lo = null, tab = 'loans', q = '', edit = '', who = 'student', wCls = '', wList = [], mine = null;
const canLib = () => has('library');
const finePerDay = () => +setting('libraryFinePerDay') || 2;
const loanDays = () => +setting('libraryLoanDays') || 14;
const late = l => !l.returned && l.due < today();
const daysLate = (l, on = today()) => Math.max(0, Math.round((parse(on) - parse(l.due)) / 864e5));
async function load() { try { const [b, l] = await Promise.all([getDocs(C('books')), getDocs(query(C('loans'), where('returned', '==', '')))]); B = b.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => (x.title || '').localeCompare(y.title || '')); Lo = l.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => x.due.localeCompare(y.due)); } catch (x) { B = B || []; Lo = Lo || []; toast(errMsg(x), true); } rr(); }

export default {
  keep: () => !!document.querySelector('#bkForm[data-dirty]'),
  render(el) {
    if (!canLib()) { if (mine === null) { mine = []; getDocs(query(C('loans'), where('whoId', '==', S.uid))).then(sn => { mine = sn.docs.map(d => d.data()).filter(l => !l.returned); rr(); }).catch(() => {}); }
      el.innerHTML = `<div class="vhead"><div><h1>Library</h1><p class="mut">Books you have borrowed.</p></div></div>${mine.length ? mine.map(l => `<div class="card row" style="justify-content:space-between"><span><b>${esc(l.title)}</b> <span class="sm mut">${esc(l.acc)}</span></span><span>${late(l) ? pill(`Overdue · fine ${rs(daysLate(l) * finePerDay())}`, 'cl') : pill('Due ' + fmt(l.due, { day: 'numeric', month: 'short' }), 'tl')}</span></div>`).join('') : empty('No books with you right now.')}`; return; }
    if (B === null) { B = []; Lo = []; load(); }
    const over = Lo.filter(late), copies = B.reduce((a, b) => a + (+b.copies || 0), 0);
    el.innerHTML = `<div class="vhead"><div><h1>Library</h1><p class="mut">Loan period ${loanDays()} days · late fine ${rs(finePerDay())} a day.</p></div><div class="row"><button class="pri" data-lb="tab:issue">Issue a book</button><button data-lb="edit:new">+ Add book</button></div></div>
      <div class="kpis k4"><div><b>${B.length}</b><span>Titles</span></div><div><b>${copies}</b><span>Copies</span></div><div><b>${Lo.length}</b><span>On loan</span></div><div><b class="${over.length ? 'bad' : ''}">${over.length}</b><span>Overdue</span></div></div>
      ${edit ? bookForm() : ''}${tabs([['loans', 'On loan'], ['issue', 'Issue'], ['books', 'Catalogue']], tab)}
      ${tab === 'loans' ? loans() : tab === 'issue' ? issue() : catalogue()}`;
  }
};
function bookForm() {
  const b = edit === 'new' ? { copies: 1 } : B.find(x => x.id === edit);
  return `<form id="bkForm" class="card" data-id="${edit}"><div class="row" style="justify-content:space-between"><h2>${edit === 'new' ? 'Add a book' : 'Edit ' + esc(b.title)}</h2><button type="button" data-lb="edit:">Close</button></div><div class="fgrid">
    ${[['title', 'Title', 1], ['author', 'Author', 1], ['publisher', 'Publisher'], ['edition', 'Edition / year'], ['isbn', 'ISBN'], ['subject', 'Subject'], ['shelf', 'Shelf / rack'], ['copies', 'Copies']].map(([k, l, r]) => `<div><label>${l}</label><input name="${k}" maxlength="120"${r ? ' required' : ''}${k === 'copies' ? ' inputmode="numeric"' : ''} value="${esc(b[k] ?? '')}"></div>`).join('')}
    <div class="save wide"><button class="pri">Save book</button></div></div></form>`;
}
function loans() {
  return Lo.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Book</th><th>Borrower</th><th>Issued</th><th>Due</th><th></th></tr></thead><tbody>${Lo.map(l => `<tr><td><b>${esc(l.title)}</b><span class="sm mut" style="display:block">${esc(l.acc)}</span></td><td>${esc(l.whoName)}<span class="sm mut" style="display:block">${esc(l.who === 'staff' ? 'Staff' : l.className || 'Student')}</span></td><td>${fmt(l.issued, { day: 'numeric', month: 'short' })}</td>
    <td>${late(l) ? `<b class="bad">${fmt(l.due, { day: 'numeric', month: 'short' })} · ${daysLate(l)} days late</b>` : fmt(l.due, { day: 'numeric', month: 'short' })}</td><td><div class="acts"><button class="pri" data-lb="ret:${l.id}">Return${late(l) ? ' · fine ' + rs(daysLate(l) * finePerDay()) : ''}</button><button data-lb="renew:${l.id}">Renew</button></div></td></tr>`).join('')}</tbody></table></div>
    <button data-lb="overcsv">Overdue list (CSV)</button>` : empty('No books out right now.');
}
function issue() {
  const free = B.filter(b => (b.available ?? b.copies) > 0 && (!q || [b.title, b.author, b.acc, b.isbn].join(' ').toLowerCase().includes(q.toLowerCase())));
  return `<form id="isForm" class="card"><div class="fgrid">
    <div><label>Borrower</label><div class="seg"><button type="button" aria-pressed="${who === 'student'}" data-lb="who:student">Student</button><button type="button" aria-pressed="${who === 'staff'}" data-lb="who:staff">Staff</button></div></div>
    ${who === 'student' ? `<div><label for="lbCls">Class</label><select id="lbCls"><option value="">Choose…</option>${S.classes.map(c => `<option value="${c.id}"${c.id === wCls ? ' selected' : ''}>${esc(className(c))}</option>`).join('')}</select></div>
      <div><label>Student</label><select name="whoId" required>${wList.map(s => `<option value="${s.id}">${esc(s.roll)} · ${esc(s.name)}</option>`).join('')}</select></div>`
      : `<div class="wide"><label>Staff member</label><select name="whoId" required>${activeStaff().map(s => `<option value="${s.id}">${esc(s.name)} · ${esc(s.dept || '')}</option>`).join('')}</select></div>`}
    <div class="wide"><label for="lbQ">Book</label><input id="lbQ" type="search" value="${esc(q)}" placeholder="Search title, author, accession no."></div>
    <div class="wide"><select name="book" required size="${Math.min(6, Math.max(2, free.length))}">${free.slice(0, 60).map(b => `<option value="${b.id}">${esc(b.title)} · ${esc(b.author || '')} · ${b.available ?? b.copies} free</option>`).join('')}</select></div>
    <div><label>Due back</label><input name="due" type="date" value="${addD(today(), loanDays())}" min="${today()}"></div><div class="save wide"><button class="pri">Issue book</button></div></div></form>`;
}
function catalogue() {
  const list = B.filter(b => !q || [b.title, b.author, b.acc, b.isbn, b.subject].join(' ').toLowerCase().includes(q.toLowerCase()));
  return `<div class="ctl card"><div><label for="lbQ">Search</label><input id="lbQ" type="search" value="${esc(q)}" placeholder="Title, author, subject, ISBN"></div><div class="row" style="flex:0 0 auto"><button data-lb="bookcsv">Download catalogue (CSV)</button></div></div>
    ${list.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Acc. no.</th><th>Title</th><th>Author</th><th>Subject</th><th>Shelf</th><th class="r">Free / copies</th><th></th></tr></thead><tbody>${list.slice(0, 400).map(b => `<tr><td>${esc(b.acc)}</td><td><b>${esc(b.title)}</b><span class="sm mut" style="display:block">${esc(b.publisher || '')} ${esc(b.edition || '')}</span></td><td>${esc(b.author || '')}</td><td>${esc(b.subject || '')}</td><td>${esc(b.shelf || '')}</td><td class="r">${b.available ?? b.copies} / ${b.copies}</td><td><button class="sm" data-lb="edit:${b.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : empty('No books yet. Add the first title.')}`;
}

document.addEventListener('input', e => { if (S.view !== 'library') return; if (e.target.id === 'lbQ') { q = e.target.value; clearTimeout(window.__lbQ); window.__lbQ = setTimeout(() => { rr(); const i = document.getElementById('lbQ'); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } }, 300); } const f = e.target.closest('#bkForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('change', async e => { if (S.view === 'library' && e.target.id === 'lbCls') { wCls = e.target.value; wList = wCls ? await studentsOf(wCls) : []; rr(); } });
document.addEventListener('click', async e => {
  if (S.view !== 'library') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; q = ''; rr(); return; }
  const b = e.target.closest('[data-lb]'); if (!b) return; const [a, x] = b.dataset.lb.split(':'); const l = (Lo || []).find(z => z.id === x);
  try {
    if (a === 'tab') { tab = x; rr(); }
    else if (a === 'edit') { edit = x || ''; rr(); window.scrollTo(0, 0); }
    else if (a === 'who') { who = x; rr(); }
    else if (a === 'ret') {
      const fine = daysLate(l) * finePerDay();
      await runTransaction(db, async t => { t.update(D('loans', x), { returned: today(), fine }); t.update(D('books', l.bookId), { available: increment(1) }); });
      if (fine) await postVoucher({ type: 'income', head: 'Other fees', amount: fine, party: l.whoName, mode: 'Cash', note: `Library fine · ${l.title} · ${daysLate(l)} days late`, source: { kind: 'library', id: x } });
      toast(fine ? `Returned. Fine ${rs(fine)} recorded in Finance.` : 'Returned.'); load();
    }
    else if (a === 'renew') { await updateDoc(D('loans', x), { due: addD(today(), loanDays()) }); toast('Renewed till ' + fmt(addD(today(), loanDays()), { day: 'numeric', month: 'short' }) + '.'); load(); }
    else if (a === 'overcsv') csv('library-overdue.csv', [['Book', 'Acc no', 'Borrower', 'Class', 'Issued', 'Due', 'Days late', 'Fine'], ...Lo.filter(late).map(l => [l.title, l.acc, l.whoName, l.className, l.issued, l.due, daysLate(l), daysLate(l) * finePerDay()])]);
    else if (a === 'bookcsv') csv('library-catalogue.csv', [['Acc no', 'Title', 'Author', 'Publisher', 'Edition', 'ISBN', 'Subject', 'Shelf', 'Copies', 'Available'], ...B.map(b => [b.acc, b.title, b.author, b.publisher, b.edition, b.isbn, b.subject, b.shelf, b.copies, b.available ?? b.copies])]);
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'library') return; const f = e.target;
  try {
    if (f.id === 'bkForm') {
      e.preventDefault(); const o = {}; for (const k of ['title', 'author', 'publisher', 'edition', 'isbn', 'subject', 'shelf']) o[k] = f.elements[k].value.trim(); o.copies = Math.max(1, parseInt(f.elements.copies.value) || 1);
      if (f.dataset.id === 'new') { const acc = await nextNo('lib', 'LIB', 'all'); await addDoc(C('books'), { ...o, acc, available: o.copies, at: Date.now() }); toast(`Added as ${acc}.`); }
      else { const old = B.find(x => x.id === f.dataset.id); await updateDoc(D('books', f.dataset.id), { ...o, available: Math.max(0, (old.available ?? old.copies) + o.copies - old.copies) }); toast('Saved.'); }
      edit = ''; load();
    }
    if (f.id === 'isForm') {
      e.preventDefault(); const bk = B.find(x => x.id === f.book.value), id = f.whoId.value; if (!bk || !id) { toast('Choose a borrower and a book.', true); return; }
      const p = who === 'staff' ? S.staff.find(s => s.id === id) : wList.find(s => s.id === id);
      await runTransaction(db, async t => { const r = await t.get(D('books', bk.id)); const av = r.data().available ?? r.data().copies; if (av < 1) throw new Error('No copy of this book is free.'); t.update(D('books', bk.id), { available: av - 1 }); });
      await addDoc(C('loans'), { bookId: bk.id, title: bk.title, acc: bk.acc, who, whoId: id, whoName: p.name, className: who === 'student' ? className(S.classes.find(c => c.id === wCls)) : '', issued: today(), due: f.due.value, returned: '', fine: 0, by: S.uid, at: Date.now() });
      toast(`Issued to ${p.name}. Due ${fmt(f.due.value, { day: 'numeric', month: 'short' })}.`); tab = 'loans'; load();
    }
  } catch (x) { toast(errMsg(x), true); }
});
