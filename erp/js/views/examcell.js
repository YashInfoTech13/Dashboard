// Exam cell — offline exams run here (schedule, seating, hall tickets, invigilation, results to students);
// online exams and paper checking run on Exam DivyaDrishti (Yash Infotech), linked per college, with marks coming back in.
import { getDocs, addDoc, setDoc, updateDoc, getDoc, writeBatch, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, setting, toast, errMsg, isApprover, isTeacher, isLead, activeStaff, fmt, today, isManager } from '../core.js?v=202612121038';
import { has, tabs, pill, empty, csv, printDoc, rr, confirm2 } from '../money.js?v=202612121038';
import { className, classById, studentsOf, examTypes, examName, myClasses, forget } from '../academics.js?v=202612121038';
import { qrSvg, cardBase, NET, loadNet } from '../cardkit.js?v=202612121038';

export const canExam = () => has('exams') || isApprover(S.me);
// Exam DivyaDrishti links follow each college: <exam server>/<college's exam code>. The server is set once for the network
// (Yash console), the code per college (defaults to its college ID). A college can still save its own links.
export const DD_DEFAULT = { base: 'https://proctorx-demo.onrender.com', site: 'https://yashinfotech13.github.io/AI-Proctoring-/' };
export const examCode = c => String((c && (c.examCode || c.id)) || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
export const ddFor = (c, net) => { const base = ((net && net.examBase) || DD_DEFAULT.base).replace(/\/+$/, ''), code = examCode(c); return { site: DD_DEFAULT.site, base, code, exam: `${base}/${code}`, evaluate: `${base}/${code}/evaluate` }; };
export const dd = () => { if (!NET) loadNet().then(() => rr()); const own = setting('divya') || {}; return { ...ddFor({ id: S.cid, ...(S.college || {}) }, NET), ...(own.exam ? own : {}) }; };
const sessions = () => setting('examSessions') || ['Morning 10:00–13:00', 'Afternoon 14:00–17:00'];
let tab = '', list = null, cur = '', form = false, students = {}, imp = null;
async function load() { try { const sn = await getDocs(C('examsched')); list = sn.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); if (!cur && list[0]) cur = list[0].id; } catch (x) { list = list || []; toast(errMsg(x), true); } rr(); }
async function roll(ids) { for (const id of ids) if (!students[id]) students[id] = await studentsOf(id); }
const ex = () => (list || []).find(x => x.id === cur);
const pKey = p => `${p.date}|${p.session}`;

export default {
  render(el) {
    const T = [];
    if (canExam()) T.push(['sched', 'Schedule'], ['seat', 'Seating'], ['hall', 'Hall tickets'], ['duty', 'Invigilation']);
    T.push(['online', 'Online exams · DivyaDrishti'], ['import', 'Import marks']);
    if (canExam()) T.push(['publish', 'Results to students']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    if (list === null) { list = []; load(); }
    const e = ex();
    const pick = ['sched', 'seat', 'hall', 'duty'].includes(tab) ? `<div class="ctl card"><div><label for="exPick">Exam</label><select id="exPick">${list.map(x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x.name)}${x.status === 'published' ? ' · published' : ' · draft'}</option>`).join('') || '<option value="">No exams yet</option>'}</select></div>${canExam() ? '<div style="flex:0 0 auto;align-self:end"><button class="pri" data-ex="new">+ New exam</button></div>' : ''}</div>` : '';
    el.innerHTML = `<div class="vhead"><div><h1>Exam cell</h1><p class="mut">Offline exams end to end, online exams and paper checking on Exam DivyaDrishti, and results back to every student.</p></div></div>${tabs(T, tab, 'data-ext')}
      ${form ? newForm() : ''}${pick}
      ${tab === 'online' ? online() : tab === 'import' ? importView() : tab === 'publish' ? publishView() : !e ? empty('No exam set up yet. Create one: choose the exam and the classes, then set the date of each paper.') : tab === 'sched' ? sched(e) : tab === 'seat' ? seating(e) : tab === 'hall' ? hall(e) : duty(e)}`;
  }
};
function newForm() {
  return `<form id="exNew" class="card"><div class="row" style="justify-content:space-between"><h2>New exam</h2><button type="button" data-ex="new">Close</button></div><div class="fgrid">
    <div class="wide"><label>Name</label><input name="name" required maxlength="80" placeholder="e.g. End-semester exam, December ${new Date().getFullYear()}"></div>
    <div><label>Exam</label><select name="type">${examTypes().map(t => `<option value="${esc(t.code)}">${esc(t.name)}</option>`).join('')}</select></div>
    <div class="wide"><label>Classes</label><select name="cls" multiple size="5" required>${S.classes.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div>
    <div class="wide"><button class="pri">Create and set paper dates</button></div></div></form>`;
}
function sched(e) {
  const clash = {}; for (const p of e.papers || []) if (p.date) { const k = p.classId + '|' + pKey(p); clash[k] = (clash[k] || 0) + 1; }
  const bad = Object.values(clash).some(n => n > 1);
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">${esc(e.name)}</h2><p class="sm mut">${esc(examName(e.type))} · ${(e.classIds || []).map(id => esc(className(classById(id)))).join(', ')}</p></div>
    <div class="row">${e.status === 'published' ? pill('Students can see it', 'tl') : ''}<button data-ex="tt">Print exam timetable</button>${canExam() ? `<button class="pri" data-ex="pub">${e.status === 'published' ? 'Unpublish' : 'Publish to students'}</button>` : ''}</div></div>
    ${bad ? '<p class="bad">Two papers of the same class are on the same date and session. Move one.</p>' : ''}
    <form id="exPapers"><table class="mini"><thead><tr><th>Class</th><th>Subject</th><th>Date</th><th>Session</th></tr></thead><tbody>
    ${(e.papers || []).map((p, i) => `<tr${p.date && clash[p.classId + '|' + pKey(p)] > 1 ? ' class="warnrow"' : ''}><td>${esc(className(classById(p.classId)))}</td><td><b>${esc(p.sub)}</b> ${esc(p.subName || '')}</td><td><input type="date" name="d${i}" value="${esc(p.date || '')}"></td><td><select name="s${i}">${sessions().map(s => `<option${s === p.session ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
    ${canExam() ? '<div class="save"><button class="pri">Save dates</button></div>' : ''}</form></div>`;
}
function seating(e) {
  const rooms = e.rooms || [], n = Object.keys(e.seats || {}).length;
  return `<div class="card"><h2 style="margin-top:0">Rooms and seating</h2><p class="sm mut">One room per line: <b>Room name | seats</b>. Auto-arrange mixes classes in every room (alternate seats), so neighbours never sit the same paper.</p>
    <form id="exRooms"><textarea name="t" rows="5" style="width:100%">${esc(rooms.map(r => `${r.n} | ${r.cap}`).join('\n'))}</textarea><div class="save"><button class="pri">Save rooms and auto-arrange</button></div></form>
    ${n ? `<p>${n} students seated in ${rooms.length} rooms. <button data-ex="seatprint">Print room charts</button> <button data-ex="seatlist">Print class-wise seat list</button></p>
    <div class="rooms">${rooms.map(r => { const ss = Object.entries(e.seats).filter(([, v]) => v.r === r.n).sort((a, b) => a[1].s - b[1].s); return `<div class="card room"><b>${esc(r.n)}</b><span class="sm mut">${ss.length}/${r.cap}</span><div class="seats">${ss.map(([sid, v]) => `<i title="${esc(v.name || '')}" style="--h:${(e.classIds || []).indexOf(v.c) * 67 % 360}">${v.s}</i>`).join('')}</div></div>`; }).join('')}</div>` : ''}</div>`;
}
function hall(e) {
  return `<div class="card"><h2 style="margin-top:0">Hall tickets</h2><p class="sm mut">Each ticket carries the student’s photo, papers, dates, seat and a QR that proves it is genuine. Students also see and print their own from their login once the exam is published.</p>
    ${(e.classIds || []).map(id => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0"><span>${esc(className(classById(id)))}</span><button data-ex="ht:${id}">Print hall tickets</button></div>`).join('')}</div>`;
}
function duty(e) {
  const slots = [...new Set((e.papers || []).filter(p => p.date).map(pKey))].sort(), rooms = e.rooms || [], d = e.duty || {}, t = activeStaff().filter(s => isTeacher(s));
  if (!slots.length || !rooms.length) return empty('Set paper dates and rooms first.');
  return `<form id="exDuty" class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Invigilation</h2><div class="row"><button type="button" data-ex="autoduty">Auto-assign fairly</button><button type="button" data-ex="dutyprint">Print duty chart</button></div></div>
    <div class="scroll"><table class="mini"><thead><tr><th>Date · session</th>${rooms.map(r => `<th>${esc(r.n)}</th>`).join('')}</tr></thead><tbody>${slots.map(sl => { const [dt, ss] = sl.split('|'); return `<tr><td><b>${fmt(dt, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span class="sm mut" style="display:block">${esc(ss)}</span></td>${rooms.map(r => `<td><select name="${esc(sl + '|' + r.n)}"><option value="">—</option>${t.map(s => `<option value="${s.id}"${d[sl + '|' + r.n] === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
    <div class="save"><button class="pri">Save duties</button></div></form>`;
}
function online() {
  const L = dd(), mgr = isManager(S.me);
  return `<div class="card ddcard"><div><h2 style="margin-top:0">Exam DivyaDrishti</h2><p>Online exams with live AI proctoring, a different random paper for every student from the question bank, and Mulyankan paper checking for written exams, with marksheets anyone can verify.</p>
    <div class="ddlinks"><a class="btn pri" href="${esc(L.exam)}" target="_blank" rel="noopener">Online exams ↗</a><a class="btn" href="${esc(L.evaluate)}" target="_blank" rel="noopener">Paper checking (Mulyankan) ↗</a><a class="btn" href="${esc(L.evaluate)}" target="_blank" rel="noopener">Verify a marksheet ↗</a></div>
    <ol class="sm"><li>Admin and examiners sign in on <b>Online exams</b> with their DivyaDrishti username; students sign in the same way from their ERP login (<b>Online exams</b> in their menu).</li><li>Set papers from the question bank there; run the exam with proctoring.</li><li>Download the Excel marksheet and bring it in under <b>Import marks</b>: the marks land in the ERP result sheet and parent report cards.</li></ol>
    ${canExam() ? '<p><button data-ex="ddstud">Student list for DivyaDrishti (CSV)</button> <span class="sm mut">Username = the student’s ERP login ID, so both match.</span></p>' : ''}</div>
    ${mgr ? `<form id="ddForm" class="card inset fgrid"><h3 class="wide">Your college’s DivyaDrishti links</h3><div class="wide"><label>Online exams link</label><input name="exam" type="url" value="${esc(L.exam)}"></div><div class="wide"><label>Paper checking link</label><input name="evaluate" type="url" value="${esc(L.evaluate)}"></div><div class="wide"><button class="pri">Save links</button>${(setting('divya') || {}).exam ? ' <button type="button" data-ex="ddreset">Use the standard links</button>' : ''}</div><p class="wide sm mut">Standard for this college: ${esc(ddFor({ id: S.cid, ...(S.college || {}) }, NET).exam)}. Change the links only if your college runs on a different exam server.</p></form>` : ''}</div>`;
}
function importView() {
  const mine = myClasses();
  return `<form id="exImp" class="card"><h2 style="margin-top:0">Import marks</h2><p class="sm mut">Bring in a DivyaDrishti marksheet (Excel) or any CSV with a roll number or username column and a marks column. The marks go into <b>Marks & exams</b> for the class, exam and subject you choose.</p>
    <div class="fgrid"><div><label>Class</label><select name="cls">${mine.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div><div><label>Exam</label><select name="exam">${examTypes().map(t => `<option value="${esc(t.code)}">${esc(t.name)}</option>`).join('')}</select></div>
    <div><label>Subject</label><select name="sub">${(classById((mine[0] || {}).id)?.subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name)}</option>`).join('')}</select></div><div><label>Out of</label><input name="max" inputmode="numeric" value="100"></div>
    <div class="wide"><label>Marksheet file (.xlsx or .csv)</label><input name="f" type="file" accept=".xlsx,.xls,.csv" required></div><div class="wide"><button class="pri">Read the file</button></div></div></form>
    ${imp ? impPreview() : ''}`;
}
function impPreview() {
  const ok = imp.rows.filter(r => r.s), miss = imp.rows.filter(r => !r.s);
  return `<div class="card"><h3 style="margin-top:0">${ok.length} matched, ${miss.length} not matched</h3><p class="sm mut">Matched on column “${esc(imp.idCol)}”, marks from “${esc(imp.mkCol)}”.</p>
    <table class="mini"><thead><tr><th>From the file</th><th>Student</th><th class="r">Marks</th></tr></thead><tbody>${imp.rows.slice(0, 200).map(r => `<tr${r.s ? '' : ' class="warnrow"'}><td>${esc(r.id)}</td><td>${r.s ? esc(r.s.roll + ' · ' + r.s.name) : 'No match'}</td><td class="r">${esc(r.m)}</td></tr>`).join('')}</tbody></table>
    <div class="save"><button class="pri" data-ex="impsave">Save ${ok.length} marks</button><button data-ex="impcancel">Cancel</button></div></div>`;
}
function publishView() {
  return `<form id="exPub" class="card"><h2 style="margin-top:0">Results to students</h2><p class="sm mut">Sends each student their own marks (and only theirs) to their ERP login. Choose the exams that are final.</p>
    <div class="fgrid"><div class="wide"><label>Class</label><select name="cls">${S.classes.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div>
    <fieldset class="wide perms"><legend>Exams to publish</legend>${examTypes().map(t => `<label class="chk"><input type="checkbox" name="ex" value="${esc(t.code)}"> ${esc(t.name)}</label>`).join('')}</fieldset><div class="wide"><button class="pri">Publish results</button></div></div></form>`;
}

// Seat everyone: rooms filled in turn; within a room classes alternate seat by seat.
function arrange(e, rooms) {
  const queues = (e.classIds || []).map(id => (students[id] || []).map(s => ({ s, c: id })));
  const order = []; let more = true; while (more) { more = false; for (const q of queues) if (q.length) { order.push(q.shift()); more = true; } }
  const seats = {}; let i = 0;
  for (const r of rooms) for (let k = 1; k <= r.cap && i < order.length; k++, i++) { const x = order[i]; seats[x.s.id] = { r: r.n, s: k, c: x.c, name: x.s.name, roll: x.s.roll }; }
  return { seats, left: order.length - i };
}
async function hallTickets(e, classId) {
  await roll([classId]); const c = classById(classId), papers = (e.papers || []).filter(p => p.classId === classId).sort((a, b) => (a.date || '').localeCompare(b.date || '')), list = students[classId] || [];
  printDoc('Hall tickets · ' + className(c), list.map(s => ticket(e, c, s, papers)).join('<div style="break-after:page"></div>'));
}
export function ticket(e, c, s, papers) {
  const seat = (e.seats || {})[s.id], code = `HT|${S.cid}|${e.id}|${s.id}`;
  return `<div style="border:2px solid #0F1E4A;border-radius:10px;padding:14px;margin-bottom:16px"><div style="display:flex;gap:14px;align-items:flex-start"><div style="flex:1"><h2 style="margin:0 0 4px">Hall ticket · ${esc(e.name)}</h2>
    <div class="grid"><div>Name: <b>${esc(s.name)}</b></div><div>Roll no: <b>${esc(s.roll || '')}</b></div><div>PRN / ID: ${esc(s.loginId || s.prn || '')}</div><div>Class: ${esc(className(c))}</div><div>Seat: <b>${seat ? esc(seat.r + ' · ' + seat.s) : 'Announced at the venue'}</b></div></div></div>
    ${s.photo ? `<img src="${s.photo}" style="width:84px;height:105px;object-fit:cover;border-radius:6px;border:1px solid #D7DEEF">` : ''}<div style="width:96px">${qrSvg(code, 96)}</div></div>
    <table><thead><tr><th>Date</th><th>Session</th><th>Subject</th><th>Invigilator’s sign</th></tr></thead><tbody>${papers.map(p => `<tr><td>${p.date ? fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'To be announced'}</td><td>${esc(p.session || '')}</td><td>${esc(p.sub)} · ${esc(p.subName || '')}</td><td></td></tr>`).join('')}</tbody></table>
    <p class="muted" style="font-size:12px">Bring this ticket and your college ID card to every paper. Mobile phones and smart watches are not allowed in the hall.</p><div class="sig"><div>Student</div><div>Controller of Examinations</div></div></div>`;
}
async function readSheet(file) {
  if (/\.csv$/i.test(file.name)) { const t = await file.text(); return t.split(/\r?\n/).filter(Boolean).map(l => { const o = []; let q = false, v = ''; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(v); v = ''; } else v += ch; } o.push(v); return o.map(x => x.trim()); }); }
  if (!window.XLSX) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => bad(new Error('Could not load the Excel reader. Save the sheet as CSV and try again.')); document.head.appendChild(s); });
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' }); return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }).map(r => r.map(x => String(x ?? '').trim()));
}

document.addEventListener('change', e => {
  if (S.view !== 'examcell') return;
  if (e.target.id === 'exPick') { cur = e.target.value; rr(); }
  if (e.target.form && e.target.form.id === 'exImp' && e.target.name === 'cls') { const sub = e.target.form.sub, c = classById(e.target.value); sub.innerHTML = (c?.subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name)}</option>`).join(''); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'examcell') return;
  const t = e.target.closest('[data-ext]'); if (t) { tab = t.dataset.ext; rr(); return; }
  const b = e.target.closest('button[data-ex]'); if (!b) return; const [a, x] = b.dataset.ex.split(':'), ev = ex();
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'pub') { const st = ev.status === 'published' ? 'draft' : 'published'; await updateDoc(D('examsched', ev.id), { status: st }); ev.status = st; toast(st === 'published' ? 'Published: students see the timetable, seat and hall ticket.' : 'Hidden from students.'); rr(); }
    if (a === 'tt') printDoc('Exam timetable', `<h2>${esc(ev.name)}</h2>${(ev.classIds || []).map(id => `<h3>${esc(className(classById(id)))}</h3><table><thead><tr><th>Date</th><th>Session</th><th>Subject</th></tr></thead><tbody>${(ev.papers || []).filter(p => p.classId === id).sort((p, q) => (p.date || '').localeCompare(q.date || '')).map(p => `<tr><td>${p.date ? fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</td><td>${esc(p.session)}</td><td>${esc(p.sub)} · ${esc(p.subName || '')}</td></tr>`).join('')}</tbody></table>`).join('')}`);
    if (a === 'ht') await hallTickets(ev, x);
    if (a === 'seatprint') printDoc('Room charts', (ev.rooms || []).map(r => { const ss = Object.values(ev.seats).filter(v => v.r === r.n).sort((p, q) => p.s - q.s); return `<h2>${esc(ev.name)} · ${esc(r.n)}</h2><table><thead><tr><th>Seat</th><th>Roll</th><th>Name</th><th>Class</th><th>Sign</th></tr></thead><tbody>${ss.map(v => `<tr><td>${v.s}</td><td>${esc(v.roll)}</td><td>${esc(v.name)}</td><td>${esc(className(classById(v.c)))}</td><td></td></tr>`).join('')}</tbody></table><div style="break-after:page"></div>`; }).join(''));
    if (a === 'seatlist') printDoc('Seat list', (ev.classIds || []).map(id => `<h2>${esc(className(classById(id)))}</h2><table><thead><tr><th>Roll</th><th>Name</th><th>Room</th><th>Seat</th></tr></thead><tbody>${Object.values(ev.seats).filter(v => v.c === id).sort((p, q) => String(p.roll).localeCompare(String(q.roll), undefined, { numeric: true })).map(v => `<tr><td>${esc(v.roll)}</td><td>${esc(v.name)}</td><td>${esc(v.r)}</td><td>${v.s}</td></tr>`).join('')}</tbody></table>`).join(''));
    if (a === 'autoduty') {
      const f = document.getElementById('exDuty'), t = activeStaff().filter(s => isTeacher(s)), load = {}; t.forEach(s => { load[s.id] = 0; });
      const slots = [...new Set((ev.papers || []).filter(p => p.date).map(pKey))].sort();
      for (const sl of slots) { const used = new Set(); for (const r of ev.rooms || []) { const pick = t.filter(s => !used.has(s.id)).sort((p, q) => load[p.id] - load[q.id] || Math.random() - .5)[0]; if (!pick) break; used.add(pick.id); load[pick.id]++; const sel = f.querySelector(`select[name="${CSS.escape(sl + '|' + r.n)}"]`); if (sel) sel.value = pick.id; } }
      toast('Filled in fairly: nobody twice in one session. Check, then save.');
    }
    if (a === 'dutyprint') { const name = id => (S.staff.find(s => s.id === id) || {}).name || ''; const slots = [...new Set((ev.papers || []).filter(p => p.date).map(pKey))].sort(); printDoc('Invigilation duty', `<h2>${esc(ev.name)} · invigilation</h2><table><thead><tr><th>Date · session</th>${(ev.rooms || []).map(r => `<th>${esc(r.n)}</th>`).join('')}</tr></thead><tbody>${slots.map(sl => `<tr><td>${esc(sl.replace('|', ' · '))}</td>${(ev.rooms || []).map(r => `<td>${esc(name((ev.duty || {})[sl + '|' + r.n]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`); }
    if (a === 'ddreset') { await setDoc(D('settings', 'main'), { divya: { exam: '', evaluate: '' } }, { merge: true }); toast('Back to the standard links for this college.'); rr(); return; }
    if (a === 'ddstud') { const rows = [['username', 'name', 'roll', 'class', 'email']]; for (const c of S.classes) { await roll([c.id]); for (const s of students[c.id]) rows.push([s.loginId || s.prn || '', s.name, s.roll, className(c), s.email || '']); } csv('divyadrishti-students.csv', rows); }
    if (a === 'impcancel') { imp = null; rr(); }
    if (a === 'impsave') {
      const id = `${imp.cls}_s${classById(imp.cls)?.sem || 0}`, sn = await getDoc(D('exams', id)), cur2 = sn.exists() ? sn.data() : { classId: imp.cls, sem: classById(imp.cls)?.sem || 0, m: {}, max: {} };
      const m = { ...(cur2.m || {}) }; m[imp.exam] = { ...(m[imp.exam] || {}), [imp.sub]: { ...((m[imp.exam] || {})[imp.sub] || {}) } };
      for (const r of imp.rows) if (r.s) m[imp.exam][imp.sub][r.s.id] = /^ab/i.test(r.m) ? 'AB' : Math.max(0, Math.min(imp.max, parseFloat(r.m) || 0));
      const max = { ...(cur2.max || {}) }; max[imp.exam] = { ...(max[imp.exam] || {}), [imp.sub]: imp.max };
      await setDoc(D('exams', id), { ...cur2, classId: imp.cls, m, max }); toast(`${imp.rows.filter(r => r.s).length} marks saved to ${examName(imp.exam)} · ${imp.sub}.`); imp = null; rr();
    }
  } catch (x2) { toast(x2.message || errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'examcell') return; const f = e.target; e.preventDefault();
  try {
    if (f.id === 'exNew') {
      const ids = [...f.cls.selectedOptions].map(o => o.value), papers = [];
      for (const id of ids) for (const s of classById(id)?.subjects || []) papers.push({ classId: id, sub: s.code, subName: s.name, date: '', session: sessions()[0] });
      const r = await addDoc(C('examsched'), { name: f.name.value.trim(), type: f.type.value, classIds: ids, papers, rooms: [], seats: {}, duty: {}, status: 'draft', at: Date.now(), by: S.uid });
      cur = r.id; form = false; tab = 'sched'; toast('Exam created. Set the date of each paper.'); load();
    }
    if (f.id === 'exPapers') { const ev = ex(), papers = ev.papers.map((p, i) => ({ ...p, date: f['d' + i].value, session: f['s' + i].value })); await updateDoc(D('examsched', ev.id), { papers }); ev.papers = papers; toast('Dates saved.'); rr(); }
    if (f.id === 'exRooms') {
      const ev = ex(), rooms = f.t.value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0]).map(([n, c]) => ({ n: n.slice(0, 30), cap: Math.max(1, parseInt(c) || 30) }));
      await roll(ev.classIds || []); const { seats, left } = arrange(ev, rooms);
      await updateDoc(D('examsched', ev.id), { rooms, seats }); Object.assign(ev, { rooms, seats });
      toast(left ? `${left} students could not be seated: add rooms or seats.` : `Everyone seated (${Object.keys(seats).length}).`, !!left); rr();
    }
    if (f.id === 'exDuty') { const ev = ex(), duty = {}; for (const s of f.querySelectorAll('select')) if (s.value) duty[s.name] = s.value; await updateDoc(D('examsched', ev.id), { duty }); ev.duty = duty; toast('Duties saved.'); }
    if (f.id === 'ddForm') { const L = { exam: f.exam.value.trim(), evaluate: f.evaluate.value.trim() }; if (![L.exam, L.evaluate].every(u => /^https:\/\//.test(u))) { toast('Links must start with https://', true); return; } await setDoc(D('settings', 'main'), { divya: L }, { merge: true }); toast('Links saved. Staff and students now open these.'); }
    if (f.id === 'exImp') {
      const rows = await readSheet(f.f.files[0]); if (rows.length < 2) { toast('The file has no rows.', true); return; }
      const head = rows[0].map(h => h.toLowerCase()), find = re => head.findIndex(h => re.test(h));
      let ic = find(/user|roll|prn|enrol|seat|id/), mc = find(/total|obtained|marks|score/);
      if (ic < 0 || mc < 0) { toast('Could not find a roll/username column and a marks column in the first row.', true); return; }
      await roll([f.cls.value]); const st = students[f.cls.value] || [], norm = v => String(v || '').toLowerCase().replace(/\s+/g, '');
      imp = { cls: f.cls.value, exam: f.exam.value, sub: f.sub.value, max: Math.max(1, parseFloat(f.max.value) || 100), idCol: rows[0][ic], mkCol: rows[0][mc],
        rows: rows.slice(1).filter(r => r[ic]).map(r => ({ id: r[ic], m: r[mc] || '', s: st.find(s => [s.loginId, s.prn, s.roll].some(v => v && norm(v) === norm(r[ic]))) })) };
      rr();
    }
    if (f.id === 'exPub') {
      const cls = f.cls.value, c = classById(cls), exs = [...f.querySelectorAll('[name=ex]:checked')].map(i => i.value); if (!exs.length) { toast('Tick at least one exam.', true); return; }
      const sn = await getDoc(D('exams', `${cls}_s${c?.sem || 0}`)); if (!sn.exists()) { toast('No marks entered for this class yet.', true); return; }
      const E = sn.data(); await roll([cls]); const bt = writeBatch(db); let n = 0;
      for (const s of students[cls]) {
        const rows = []; for (const x of exs) for (const sub of c.subjects || []) { const v = E.m?.[x]?.[sub.code]?.[s.id]; if (v !== undefined) rows.push({ exam: x, examName: examName(x), sub: sub.code, subName: sub.name, score: v, max: E.max?.[x]?.[sub.code] || (examTypes().find(t => t.code === x) || {}).max || 100 }); }
        bt.set(D('results', `${s.id}_s${c.sem}`), { sid: s.id, classId: cls, sem: c.sem, rows, at: Date.now(), by: S.uid }); n++;
      }
      await bt.commit(); toast(`Results sent to ${n} students.`);
    }
  } catch (x) { toast(x.message || errMsg(x), true); }
});
