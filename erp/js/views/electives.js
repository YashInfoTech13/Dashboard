// Electives / CBCS course registration (add-on "electives"). The HOD or academic lead opens a basket for a class and
// semester (e.g. "Open elective I: pick 1 of 4") with seats and a teacher per course and a closing date. Students
// rank the courses by preference from their phone. On closing, one click allots seats by merit (average % in the
// exams of that class) or first-come, each student getting their highest preference that still has a seat.
// Results go to students as a pop-up; the class's subject list gets the chosen courses.
// Data: elect/{id} = { classId, sem, title, pick, mode, close, status, options:[{ code, name, fac, seats }], allot:{ sid:[codes] } },
//       epref/{id}_{sid} = { bid, sid, uid, name, roll, prefs:[codes], at }.
import { getDocs, getDoc, setDoc, addDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, isHod, isApprover, isLead, activeStaff, isTeacher, byUid } from '../core.js?v=202612261313';
import { tabs, pill, empty, csv, printDoc, rr, confirm2 } from '../money.js?v=202612261313';
import { className, classById, studentsOf, examsOf } from '../academics.js?v=202612261313';
import { postNews } from '../tpnews.js?v=202612261313';

const lead = () => S.isSuper || isApprover(S.me) || isHod(S.me) || isLead(S.me) || (S.me.roles || []).includes('iqac');
const ST = { open: ['Open for choices', 'wip'], closed: ['Closed', ''], allotted: ['Allotted', 'tl'] };
let B = null, P = {}, key = '', busy = false, cur = '', form = false;
async function reload() {
  if (busy) return; busy = true;
  try {
    B = (await getDocs(S.me.student ? query(C('elect'), where('classId', '==', S.me.classId)) : C('elect'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
    if (S.me.student) { P = {}; await Promise.all(B.map(async b => { const d = await getDoc(D('epref', `${b.id}_${S.me.sid}`)); if (d.exists()) P[b.id] = d.data(); })); }
  } catch (x) { B = B || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetElectives = () => { B = null; key = ''; cur = ''; };
const mine = () => B.filter(b => S.isSuper || isApprover(S.me) || !isHod(S.me) || (classById(b.classId) || {}).dept === S.me.dept);
const isOpen = b => b.status === 'open' && (!b.close || b.close >= today());

// The allotment itself: merit (or first-come) order, each student gets their best preferences that still have seats.
export function allot(b, prefs, merit) {
  const seats = Object.fromEntries(b.options.map(o => [o.code, +o.seats || 0])), out = {}, pick = Math.max(1, +b.pick || 1);
  const order = [...prefs].sort((x, y) => b.mode === 'merit' ? ((merit[y.sid] || 0) - (merit[x.sid] || 0)) || (x.at - y.at) : x.at - y.at);
  for (const p of order) { out[p.sid] = []; for (const c of p.prefs) { if (out[p.sid].length >= pick) break; if (seats[c] > 0) { seats[c]--; out[p.sid].push(c); } } }
  return out;
}
function stuView() {
  return `<div class="vhead"><div><h1>Electives</h1><p class="mut">Choose your elective courses in order of preference.</p></div></div>
    ${B.length ? B.map(b => { const p = P[b.id], got = (b.allot || {})[S.me.sid];
      return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(b.title)}</h2>${pill(ST[b.status][0], ST[b.status][1])}</div>
        <p class="sm mut">Semester ${esc(b.sem)} · choose ${b.pick} · ${b.mode === 'merit' ? 'seats by merit' : 'seats by first come'}${b.close ? ' · closes ' + fmt(b.close, { day: 'numeric', month: 'short' }) : ''}</p>
        ${b.status === 'allotted' ? (got && got.length ? `<p class="ok">You got: <b>${got.map(c => esc((b.options.find(o => o.code === c) || {}).name || c)).join(', ')}</b></p>` : `<p class="warn">${p ? 'No seat was left in your choices. See your HOD.' : 'You did not give your choices.'}</p>`)
        : isOpen(b) ? `<form class="elform" data-b="${b.id}"><p class="sm">Number every course from 1 (most wanted). ${p ? `Saved ${new Date(p.at).toLocaleString('en-IN')}; you can change it until it closes.` : ''}</p><ul class="elopts">${b.options.map(o => `<li><select name="r_${esc(o.code)}" aria-label="Preference for ${esc(o.name)}"><option value="">–</option>${b.options.map((_, i) => `<option${p && p.prefs.indexOf(o.code) === i ? ' selected' : ''}>${i + 1}</option>`).join('')}</select><div><b>${esc(o.name)}</b> <span class="sm mut">${esc(o.code)}${o.fac ? ' · ' + esc(byUid(o.fac).name || '') : ''} · ${o.seats} seats</span></div></li>`).join('')}</ul><div class="save"><button class="pri">Save my choices</button></div></form>`
        : `<p class="mut">${p ? 'Your choices: ' + p.prefs.map((c, i) => `${i + 1}. ${esc(c)}`).join(', ') + '. Waiting for allotment.' : 'Closed.'}</p>`}</div>`; }).join('') : empty('No electives are open for your class.')}`;
}
function detail(b) {
  const L = P[b.id];
  if (!L) { P[b.id] = null; getDocs(query(C('epref'), where('bid', '==', b.id))).then(sn => { P[b.id] = sn.docs.map(d => d.data()); rr(); }).catch(x => { P[b.id] = []; toast(errMsg(x), true); }); return '<p class="mut">Loading…</p>'; }
  const al = b.allot || {}, cnt = c => Object.values(al).filter(x => x.includes(c)).length, first = c => L.filter(p => p.prefs[0] === c).length;
  return `<p><button class="link" data-el="back">← All baskets</button></p><div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(b.title)}</h2>${pill(ST[b.status][0], ST[b.status][1])}</div>
    <p class="sm mut">${esc(className(classById(b.classId)))} · semester ${esc(b.sem)} · choose ${b.pick} · ${b.mode === 'merit' ? 'merit' : 'first come'}${b.close ? ' · closes ' + esc(b.close) : ''} · ${L.length} students have chosen</p>
    <div class="scroll"><table class="staff"><thead><tr><th>Course</th><th>Teacher</th><th>Seats</th><th>First choice of</th>${b.status === 'allotted' ? '<th>Allotted</th>' : ''}</tr></thead><tbody>${b.options.map(o => `<tr><td><b>${esc(o.name)}</b> <span class="sm mut">${esc(o.code)}</span></td><td>${esc(byUid(o.fac).name || '')}</td><td>${o.seats}</td><td>${first(o.code)}</td>${b.status === 'allotted' ? `<td><b>${cnt(o.code)}</b></td>` : ''}</tr>`).join('')}</tbody></table></div>
    <div class="row">${b.status === 'open' ? '<button data-el="close">Close choices</button>' : ''}${b.status !== 'allotted' ? `<button class="pri" data-el="allot">Allot seats now</button>` : '<button data-el="list">Print course lists</button><button data-el="csv">Export</button><button data-el="reopen">Undo allotment</button>'}</div></div>
    ${b.status === 'allotted' ? `<div class="scroll"><table class="staff"><thead><tr><th>Roll</th><th>Student</th><th>Choices</th><th>Got</th></tr></thead><tbody>${L.sort((x, y) => String(x.roll).localeCompare(String(y.roll), undefined, { numeric: true })).map(p => `<tr><td>${esc(p.roll)}</td><td>${esc(p.name)}</td><td class="sm">${p.prefs.map(esc).join(' › ')}</td><td>${(al[p.sid] || []).map(esc).join(', ') || '<span class="tag cl">None</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}
function staffView() {
  const b = B.find(x => x.id === cur); if (b) return detail(b);
  const teachers = activeStaff().filter(isTeacher);
  return `<div class="vhead"><div><h1>Electives &amp; CBCS</h1><p class="mut">Open a basket of elective courses; students rank them; seats are allotted by merit or first come.</p></div><div class="acts">${lead() ? '<button class="pri" data-el="new">+ New basket</button>' : ''}</div></div>
    ${form ? `<form class="card" id="elF"><div class="fgrid"><div class="wide"><label>Title *</label><input name="title" required maxlength="80" placeholder="Open elective I"></div>
      <div><label>Class *</label><select name="cls" required>${(S.classes || []).filter(c => !isHod(S.me) || isApprover(S.me) || S.isSuper || c.dept === S.me.dept).map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div><div><label>Semester</label><input name="sem" type="number" min="1" max="12" value="1"></div>
      <div><label>Each student picks</label><input name="pick" type="number" min="1" max="5" value="1"></div><div><label>Seats by</label><select name="mode"><option value="merit">Merit (exam %)</option><option value="first">First come</option></select></div><div><label>Choices close on</label><input name="close" type="date" min="${today()}"></div>
      <div class="wide"><label>Courses, one per line: code | name | seats | teacher’s name (optional) *</label><textarea name="opts" rows="5" required placeholder="OE101 | Data analytics | 40 | Priya Kulkarni&#10;OE102 | Digital marketing | 40"></textarea><span class="sm mut">Teachers: ${teachers.slice(0, 8).map(t => esc(t.name)).join(', ')}${teachers.length > 8 ? '…' : ''}</span></div></div>
      <div class="save"><button class="pri">Open basket</button><button type="button" data-el="cancel">Close</button></div></form>` : ''}
    ${mine().length ? `<div class="scroll"><table class="staff"><thead><tr><th>Basket</th><th>Class</th><th>Courses</th><th>Closes</th><th>Status</th></tr></thead><tbody>${mine().map(b => `<tr class="click" data-el="open:${b.id}"><td><b>${esc(b.title)}</b></td><td>${esc(className(classById(b.classId)))} · S${esc(b.sem)}</td><td>${b.options.length}</td><td>${esc(b.close || '—')}</td><td>${pill(ST[b.status][0], ST[b.status][1])}</td></tr>`).join('')}</tbody></table></div>` : empty('No elective baskets yet.')}`;
}
export default {
  render(el) {
    if (!B || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    el.innerHTML = S.me.student ? stuView() : staffView();
  }
};
async function meritOf(b) {
  const docs = await examsOf([b.classId]), m = {};
  for (const d of docs) for (const [type, subs] of Object.entries(d.m || {})) for (const [sub, marks] of Object.entries(subs)) { const mx = +(((d.max || {})[type] || {})[sub]) || 0; if (!mx) continue; for (const [sid, v] of Object.entries(marks)) { m[sid] = m[sid] || [0, 0]; m[sid][0] += v === 'AB' ? 0 : +v || 0; m[sid][1] += mx; } }
  return Object.fromEntries(Object.entries(m).map(([k, [a, t]]) => [k, t ? a / t * 100 : 0]));
}
document.addEventListener('click', async e => {
  if (!['electives', 'myelect'].includes(S.view)) return;
  const b0 = e.target.closest('[data-el]'); if (!b0) return; const [a, id] = b0.dataset.el.split(':'), b = B.find(x => x.id === cur);
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'cancel') { form = false; rr(); }
    if (a === 'open') { cur = id; rr(); }
    if (a === 'back') { cur = ''; rr(); }
    if (!b) return;
    if (a === 'close') { await updateDoc(D('elect', b.id), { status: 'closed' }); b.status = 'closed'; rr(); }
    if (a === 'allot') {
      const L = P[b.id] || []; if (!L.length) { toast('No student has given choices yet.', true); return; }
      const res = allot(b, L, b.mode === 'merit' ? await meritOf(b) : {});
      await updateDoc(D('elect', b.id), { status: 'allotted', allot: res, allottedAt: Date.now() }); Object.assign(b, { status: 'allotted', allot: res });
      await postNews({ kind: 'notice', title: `Elective allotment: ${b.title}`, text: 'See your elective in the Electives page.', link: '#myelect', aud: ['cls:' + b.classId] }).catch(() => {});
      toast(`Allotted: ${Object.values(res).filter(x => x.length).length} of ${L.length} students got a seat.`); rr();
    }
    if (a === 'reopen') { if (!confirm2(b0)) return; await updateDoc(D('elect', b.id), { status: 'closed', allot: {} }); Object.assign(b, { status: 'closed', allot: {} }); rr(); }
    if (a === 'list' || a === 'csv') {
      const L = P[b.id] || [], al = b.allot || {};
      if (a === 'csv') csv(`${b.title}.csv`, [['Roll', 'Name', 'Choices', 'Allotted'], ...L.map(p => [p.roll, p.name, p.prefs.join(' > '), (al[p.sid] || []).join(', ')])]);
      else printDoc(b.title, b.options.map(o => `<h2>${esc(o.code)} · ${esc(o.name)}</h2><p>${esc(className(classById(b.classId)))} · ${esc(byUid(o.fac).name || '')}</p><table><thead><tr><th>Roll</th><th>Name</th></tr></thead><tbody>${L.filter(p => (al[p.sid] || []).includes(o.code)).map(p => `<tr><td>${esc(p.roll)}</td><td>${esc(p.name)}</td></tr>`).join('')}</tbody></table>`).join('<div style="page-break-after:always"></div>'));
    }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (S.view === 'electives' && f.id === 'elF') {
    e.preventDefault(); const T = activeStaff().filter(isTeacher);
    const options = f.opts.value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[0] && x[1]).map(([code, name, seats, fac]) => ({ code: code.slice(0, 15), name: name.slice(0, 80), seats: Math.max(1, Math.min(500, +seats || 60)), fac: fac ? ((T.find(t => t.name.toLowerCase() === fac.toLowerCase()) || {}).id || '') : '' }));
    if (options.length < 2) { toast('Add at least two courses.', true); return; }
    if (new Set(options.map(o => o.code)).size !== options.length) { toast('Two courses have the same code.', true); return; }
    const rec = { title: f.title.value.trim(), classId: f.cls.value, sem: +f.sem.value || 1, pick: Math.min(+f.pick.value || 1, options.length - 1), mode: f.mode.value, close: f.close.value, options, status: 'open', allot: {}, by: S.uid, at: Date.now() };
    try { const r = await addDoc(C('elect'), rec); B.unshift({ id: r.id, ...rec }); form = false; await postNews({ kind: 'notice', title: `Choose your electives: ${rec.title}`, text: rec.close ? 'Before ' + rec.close : '', link: '#myelect', aud: ['cls:' + rec.classId] }).catch(() => {}); toast('Basket opened. Students have been told.'); rr(); } catch (x) { toast(errMsg(x), true); }
  }
  if (S.view === 'myelect' && f.classList.contains('elform')) {
    e.preventDefault(); const b = B.find(x => x.id === f.dataset.b); if (!b || !isOpen(b)) return;
    const ranks = b.options.map(o => [o.code, +f[`r_${o.code}`].value || 0]).filter(x => x[1]);
    if (ranks.length < b.pick) { toast(`Number at least ${b.pick} course${b.pick > 1 ? 's' : ''}.`, true); return; }
    if (new Set(ranks.map(x => x[1])).size !== ranks.length) { toast('Each number can be used once.', true); return; }
    const rec = { bid: b.id, sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, prefs: ranks.sort((x, y) => x[1] - y[1]).map(x => x[0]), at: (P[b.id] || {}).at || Date.now(), upd: Date.now() };
    try { await setDoc(D('epref', `${b.id}_${S.me.sid}`), rec); P[b.id] = rec; toast('Choices saved.'); rr(); } catch (x) { toast(errMsg(x), true); }
  }
});
