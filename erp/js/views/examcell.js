// Exam cell — offline exams run here (schedule, seating, hall tickets, invigilation, results to students);
// online exams and paper checking run on Exam DivyaDrishti (Yash Infotech), linked per college, with marks coming back in.
import { getDocs, addDoc, setDoc, updateDoc, getDoc, writeBatch, query, where, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { postNews } from '../tpnews.js?v=202612240736';
import { releasedToMe, openReleased } from './papers.js?v=202612240736';
let RELP = null, relKey = '';
import { C, D, S, db, esc, setting, toast, errMsg, isApprover, isTeacher, isLead, activeStaff, fmt, today, isManager } from '../core.js?v=202612240736';
import { has, tabs, pill, empty, csv, printDoc, rr, confirm2 } from '../money.js?v=202612240736';
import { className, classById, studentsOf, examTypes, examName, myClasses, forget } from '../academics.js?v=202612240736';
import { qrSvg, cardBase, NET, loadNet } from '../cardkit.js?v=202612240736';
import { REL, ST, roomName, dutyRows, doneBy, loadIns, checkedIn, suggest, myDuties, dutyLine, loadExams, loadMyIns, dutyStats, startOf, hm, reportMins, resetDuty } from '../examduty.js?v=202612240736';

export const canExam = () => has('exams') || isApprover(S.me);
// Exam DivyaDrishti links follow each college: <exam server>/<college's exam code>. The server is set once for the network
// (Yash console), the code per college (defaults to its college ID). A college can still save its own links.
export const DD_DEFAULT = { base: 'https://proctorx-demo.onrender.com', site: 'https://yashinfotech13.github.io/AI-Proctoring-/' };
export const examCode = c => String((c && (c.examCode || c.id)) || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
export const ddFor = (c, net) => { const base = ((net && net.examBase) || DD_DEFAULT.base).replace(/\/+$/, ''), code = examCode(c); return { site: DD_DEFAULT.site, base, code, exam: `${base}/${code}`, evaluate: `${base}/${code}/evaluate` }; };
export const dd = () => { if (!NET) loadNet().then(() => rr()); const own = setting('divya') || {}; return { ...ddFor({ id: S.cid, ...(S.college || {}) }, NET), ...(own.exam ? own : {}) }; };
const sessions = () => ((setting('examSessions') || []).length ? setting('examSessions') : ['Morning 10:00–13:00', 'Afternoon 14:00–17:00']);
let tab = '', list = null, cur = '', form = false, students = {}, imp = null;
async function load() { try { resetDuty(); list = (await loadExams(true)).slice().sort((a, b) => (b.at || 0) - (a.at || 0)); if (!cur && list[0]) cur = list[0].id; await (canExam() ? loadIns() : loadMyIns()); } catch (x) { list = list || []; toast(errMsg(x), true); } rr(); }
let chart = { date: '', st: '' }, fscope = 'all';
window.addEventListener('click', e => { const a = e.target.closest('[data-exgo]'); if (a) tab = a.dataset.exgo; }, true);
async function roll(ids) { for (const id of ids) if (!students[id]) students[id] = await studentsOf(id); }
const ex = () => (list || []).find(x => x.id === cur);
const pKey = p => `${p.date}|${p.session}`;

export default {
  render(el) {
    const T = [];
    if (canExam()) T.push(['sched', 'Schedule'], ['seat', 'Seating'], ['hall', 'Hall tickets'], ['duty', 'Duty allocation'], ['chart', 'Duty chart'], ['fac', 'Faculty duties']);
    const md = myDuties(), up = md.filter(r => r.date >= today()).length;
    T.push(['mine', `My exam duties${up ? ` <b class="nb">${up}</b>` : ''}`], ['online', 'Online exams · DivyaDrishti'], ['import', 'Import marks']);
    if (canExam()) T.push(['publish', 'Results to students']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    if (list === null) { list = []; load(); }
    const e = ex();
    const pick = ['sched', 'seat', 'hall', 'duty', 'chart'].includes(tab) ? `<div class="ctl card"><div><label for="exPick">Exam</label><select id="exPick">${list.map(x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x.name)}${x.status === 'published' ? ' · published' : ' · draft'}</option>`).join('') || '<option value="">No exams yet</option>'}</select></div>${canExam() ? '<div style="flex:0 0 auto;align-self:end"><button class="pri" data-ex="new">+ New exam</button></div>' : ''}</div>` : '';
    el.innerHTML = `<div class="vhead"><div><h1>Exam cell</h1><p class="mut">Offline exams end to end, online exams and paper checking on Exam DivyaDrishti, and results back to every student.</p></div></div>${tabs(T, tab, 'data-ext')}
      ${form ? newForm() : ''}${pick}
      ${tab === 'mine' ? mineView(md) : tab === 'fac' ? facView() : tab === 'online' ? online() : tab === 'import' ? importView() : tab === 'publish' ? publishView() : !e ? empty('No exam set up yet. Create one: choose the exam and the classes, then set the date of each paper.') : tab === 'sched' ? sched(e) : tab === 'seat' ? seating(e) : tab === 'hall' ? hall(e) : tab === 'chart' ? chartView(e) : duty(e)}`;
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
const onLeave = (uid, date) => (S.leaves || []).some(l => l.uid === uid && l.status === 'approved' && l.from <= date && l.to >= date);
const dutyStaff = () => { const all = activeStaff(); return [...all.filter(s => isTeacher(s)), ...all.filter(s => !isTeacher(s))]; };
function duty(e) {
  const slots = [...new Set((e.papers || []).filter(p => p.date).map(pKey))].sort(), rooms = [...(e.rooms || []).map(r => r.n), REL], d = e.duty || {}, t = dutyStaff();
  if (!slots.length || !(e.rooms || []).length) return empty('Set paper dates and rooms first.');
  const opt = (sl, sel) => { const date = sl.split('|')[0]; return `<option value="">—</option><optgroup label="Teaching">${t.filter(s => isTeacher(s)).map(s => `<option value="${s.id}"${sel === s.id ? ' selected' : ''}>${esc(s.name)}${onLeave(s.id, date) ? ' (on leave)' : ''}</option>`).join('')}</optgroup><optgroup label="Non-teaching">${t.filter(s => !isTeacher(s)).map(s => `<option value="${s.id}"${sel === s.id ? ' selected' : ''}>${esc(s.name)}${onLeave(s.id, date) ? ' (on leave)' : ''}</option>`).join('')}</optgroup>`; };
  const n = Object.values(d).filter(Boolean).length, need = slots.length * (e.rooms || []).length;
  return `<form id="exDuty" class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h2 style="margin:0">Duty allocation</h2><p class="sm mut" style="margin:2px 0 0">${n - Object.keys(d).filter(k => k.endsWith('|' + REL) && d[k]).length} of ${need} rooms covered. Saving tells each person: it appears in their login under <b>My exam duties</b> and on their Home, with a pop-up and an email.</p></div><div class="row"><button type="button" data-ex="autoduty">Auto-assign fairly</button><button type="button" data-ex="dutyprint">Print duty chart</button></div></div>
    <div class="scroll"><table class="mini"><thead><tr><th>Date · session</th>${rooms.map(r => `<th>${esc(roomName(r))}</th>`).join('')}</tr></thead><tbody>${slots.map(sl => { const [dt, ss] = sl.split('|'); return `<tr><td><b>${fmt(dt, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span class="sm mut" style="display:block">${esc(ss)}</span></td>${rooms.map(r => `<td><select name="${esc(sl + '|' + r)}">${opt(sl, d[sl + '|' + r])}</select></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
    <p class="sm mut">Auto-assign skips anyone on approved leave that day, never gives one person two rooms in a session, and evens out duties across every exam this year.</p>
    <div class="save"><button class="pri">Save and notify staff</button></div></form>`;
}
// Duty chart: the exam in-charge marks each invigilator as they report.
function chartView(e) {
  const rows = dutyRows(e), dates = [...new Set(rows.map(r => r.date))].sort();
  if (!rows.length) return empty('No duties allotted yet. Allot them under Duty allocation.');
  if (!chart.date || (chart.date !== '*' && !dates.includes(chart.date))) chart.date = dates.includes(today()) ? today() : dates.find(d => d >= today()) || dates[dates.length - 1];
  const R = rows.filter(r => (chart.date === '*' || r.date === chart.date) && (!chart.st || (chart.st === 'open' ? !(r.att && r.att.st) : r.att && r.att.st === chart.st)))
    .sort((a, b) => (a.date + hm(startOf(a.session))).localeCompare(b.date + hm(startOf(b.session))) || a.room.localeCompare(b.room));
  const all = rows.filter(r => chart.date === '*' || r.date === chart.date), c = k => all.filter(r => k === 'open' ? !(r.att && r.att.st) : r.att && r.att.st === k).length, pc = k => all.length ? Math.round(c(k) / all.length * 100) + '%' : '';
  const sug = all.filter(r => !(r.att && r.att.st) && checkedIn(e.id, r.key, doneBy(r))).length;
  return `<div class="kpis k5"><div><span class="mut sm">Duties</span><b>${all.length}</b></div><div><span class="mut sm">Not marked</span><b>${c('open')}</b></div><div><span class="mut sm">On time</span><b>${c('ontime')}</b><small>${pc('ontime')}</small></div><div><span class="mut sm">Late</span><b class="${c('late') ? 'warn' : ''}">${c('late')}</b><small>${pc('late')}</small></div><div><span class="mut sm">Absent</span><b class="${c('absent') ? 'bad' : ''}">${c('absent')}</b><small>${pc('absent')}</small></div></div>
    <div class="ctl card"><div><label for="chDate">Day</label><select id="chDate"><option value="*"${chart.date === '*' ? ' selected' : ''}>Every day</option>${dates.map(d => `<option value="${d}"${chart.date === d ? ' selected' : ''}>${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}${d === today() ? ' · today' : ''}</option>`).join('')}</select></div>
      <div><label for="chSt">Status</label><select id="chSt">${[['', 'Every status'], ['open', 'Not marked'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<option value="${k}"${chart.st === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div style="flex:0 0 auto;align-self:end" class="row">${sug ? `<button class="pri" data-ex="fromin">Mark ${sug} from check-ins</button>` : ''}<button data-ex="chcsv">Export</button><button data-ex="chprint">Print</button></div></div>
    <p class="sm mut">Report by ${reportMins()} minutes before the paper counts as on time. Staff tap “I have reported” in their own login; their time shows here and you confirm with one click. Send a replacement and the duty counts for the person who did it.</p>
    <div class="scroll"><table class="staff dutyt"><thead><tr><th>Date · session</th><th>Room</th><th>Allotted to</th><th>Reported</th><th>Status</th><th>Replacement</th></tr></thead><tbody>
    ${R.map(r => { const who = doneBy(r), at = checkedIn(e.id, r.key, who), sg = suggest(r.key, at), st = r.att && r.att.st;
      return `<tr><td><b>${fmt(r.date, { day: 'numeric', month: 'short' })}</b> <span class="sm mut">${esc(r.session)}</span></td><td>${esc(roomName(r.room))}</td><td>${esc(nameOf(r.uid))}</td>
      <td class="sm">${at ? new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + (sg && !st ? ` <span class="mut">→ ${ST[sg][0].toLowerCase()}</span>` : '') : '<span class="mut">—</span>'}</td>
      <td><div class="segs" role="group" aria-label="Status">${Object.entries(ST).map(([k, [l]]) => `<button type="button" class="seg ${k}${st === k ? ' on' : ''}" data-dst="${esc(r.key)}|${k}" aria-pressed="${st === k}">${l}</button>`).join('')}</div></td>
      <td><select data-dsub="${esc(r.key)}" aria-label="Replacement"><option value="">—</option>${dutyStaff().filter(s => s.id !== r.uid).map(s => `<option value="${s.id}"${r.att && r.att.sub === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></td></tr>`; }).join('') || '<tr><td colspan="6" class="mut">Nothing matches.</td></tr>'}</tbody></table></div>`;
}
const nameOf = id => (S.staff.find(s => s.id === id) || {}).name || '—';
function facRows() {
  const exams = fscope === 'all' ? (list || []) : (list || []).filter(x => x.id === cur);
  return dutyStaff().map(s => ({ s, ...dutyStats(s.id, exams) })).filter(x => x.allotted || x.covered);
}
function facView() {
  const R = facRows().sort((a, b) => b.allotted + b.covered - a.allotted - a.covered);
  return `<div class="ctl card"><div><label for="fcScope">Exams</label><select id="fcScope"><option value="all"${fscope === 'all' ? ' selected' : ''}>Every exam</option>${(list || []).map(x => `<option value="${x.id}"${fscope !== 'all' && cur === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div style="flex:0 0 auto;align-self:end" class="row"><button data-ex="fccsv">Export</button><button data-ex="fcprint">Print report</button></div></div>
    ${R.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Name</th><th>Department</th><th class="n">Allotted</th><th class="n">Covered for others</th><th class="n">On time</th><th class="n">Late</th><th class="n">Absent</th><th class="n">Not marked</th><th class="n">Replaced</th><th class="n">Reliability</th></tr></thead><tbody>
    ${R.map(x => { const done = x.ontime + x.late, base = done + x.absent; return `<tr><td>${esc(x.s.name)}</td><td>${esc(x.s.dept || '')}</td><td class="n">${x.allotted}</td><td class="n">${x.covered}</td><td class="n">${x.ontime}</td><td class="n">${x.late}</td><td class="n${x.absent ? ' bad' : ''}">${x.absent}</td><td class="n">${x.open}</td><td class="n">${x.replaced}</td><td class="n"><b>${base ? Math.round((x.ontime + x.late * 0.5) / base * 100) + '%' : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>
    <p class="sm mut">Reliability = on time counts full, late half, absent none. These figures go into each person’s performance appraisal automatically.</p>` : empty('No duties allotted yet.')}`;
}
function mineView(md) {
  if (relKey !== S.cid + S.uid) { relKey = S.cid + S.uid; releasedToMe().then(x => { RELP = x; if (x.length) rr(); }); }
  const up = md.filter(r => r.date >= today()), past = md.filter(r => r.date < today()).reverse(), s = dutyStats(S.uid);
  return `<div class="kpis k4"><div><span class="mut sm">Upcoming</span><b>${up.length}</b></div><div><span class="mut sm">Done on time</span><b>${s.ontime}</b></div><div><span class="mut sm">Late</span><b>${s.late}</b></div><div><span class="mut sm">Absent</span><b class="${s.absent ? 'bad' : ''}">${s.absent}</b></div></div>
    <div class="card"><h2 style="margin-top:0">Coming up</h2>${up.length ? `<ul class="dutyl">${up.map(r => dutyLine(r)).join('')}</ul>` : '<p class="mut">No exam duties allotted to you.</p>'}<p class="sm mut">On the day, tap <b>I have reported</b> when you reach the room (opens two hours before the paper). Report ${reportMins()} minutes early to be marked on time.</p></div>
    ${(RELP || []).length ? `<div class="card"><h2 style="margin-top:0">Question papers released to you</h2><ul class="dutyl">${RELP.map(r => `<li class="dutyli"><div class="dx"><b>${esc(r.sub)} · ${esc(r.subName || '')}</b><span class="sm mut">${esc(r.examName)} · opens ${new Date(r.relAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div><div class="dy"><button class="${Date.now() >= r.relAt ? 'pri ' : ''}sm" data-relopen="${r.id}">${Date.now() >= r.relAt ? 'Open and print' : 'Locked until then'}</button></div></li>`).join('')}</ul></div>` : ''}
    ${past.length ? `<div class="card"><h2 style="margin-top:0">Done</h2><ul class="dutyl">${past.slice(0, 40).map(r => dutyLine(r, false)).join('')}</ul></div>` : ''}`;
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
  if (e.target.id === 'exPick') { cur = e.target.value; chart.date = ''; rr(); }
  if (e.target.id === 'chDate') { chart.date = e.target.value; rr(); }
  if (e.target.id === 'chSt') { chart.st = e.target.value; rr(); }
  if (e.target.id === 'fcScope') { if (e.target.value === 'all') fscope = 'all'; else { fscope = 'one'; cur = e.target.value; } rr(); }
  if (e.target.dataset.dsub !== undefined) { const ev = ex(), k = e.target.dataset.dsub, att = { ...(ev.att || {}) }; att[k] = { ...(att[k] || {}), sub: e.target.value, at: Date.now(), by: S.uid }; if (!e.target.value) delete att[k].sub; updateDoc(D('examsched', ev.id), { att }).then(() => { ev.att = att; toast(e.target.value ? 'Replacement saved. The duty counts for them.' : 'Replacement removed.'); rr(); }).catch(x => toast(errMsg(x), true)); }
  if (e.target.form && e.target.form.id === 'exImp' && e.target.name === 'cls') { const sub = e.target.form.sub, c = classById(e.target.value); sub.innerHTML = (c?.subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name)}</option>`).join(''); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'examcell') return;
  const t = e.target.closest('[data-ext]'); if (t) { tab = t.dataset.ext; rr(); return; }
  const ro = e.target.closest('[data-relopen]'); if (ro) { const r = (RELP || []).find(x => x.id === ro.dataset.relopen); if (r) openReleased(r); return; }
  const sb = e.target.closest('[data-dst]');
  if (sb) { const ev = ex(), v = sb.dataset.dst, i = v.lastIndexOf('|'), k = v.slice(0, i), st = v.slice(i + 1), att = { ...(ev.att || {}) }, cur0 = att[k] || {};
    att[k] = cur0.st === st ? { ...cur0, st: '' } : { ...cur0, st, at: Date.now(), by: S.uid }; if (!att[k].st) delete att[k].st;
    try { await updateDoc(D('examsched', ev.id), { att }); ev.att = att; rr(); } catch (x) { toast(errMsg(x), true); } return; }
  const b = e.target.closest('button[data-ex]'); if (!b) return; const [a, x] = b.dataset.ex.split(':'), ev = ex();
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'pub') { const st = ev.status === 'published' ? 'draft' : 'published'; await updateDoc(D('examsched', ev.id), { status: st }); ev.status = st; toast(st === 'published' ? 'Published: students see the timetable, seat and hall ticket.' : 'Hidden from students.'); rr(); }
    if (a === 'tt') printDoc('Exam timetable', `<h2>${esc(ev.name)}</h2>${(ev.classIds || []).map(id => `<h3>${esc(className(classById(id)))}</h3><table><thead><tr><th>Date</th><th>Session</th><th>Subject</th></tr></thead><tbody>${(ev.papers || []).filter(p => p.classId === id).sort((p, q) => (p.date || '').localeCompare(q.date || '')).map(p => `<tr><td>${p.date ? fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</td><td>${esc(p.session)}</td><td>${esc(p.sub)} · ${esc(p.subName || '')}</td></tr>`).join('')}</tbody></table>`).join('')}`);
    if (a === 'ht') await hallTickets(ev, x);
    if (a === 'seatprint') printDoc('Room charts', (ev.rooms || []).map(r => { const ss = Object.values(ev.seats).filter(v => v.r === r.n).sort((p, q) => p.s - q.s); return `<h2>${esc(ev.name)} · ${esc(r.n)}</h2><table><thead><tr><th>Seat</th><th>Roll</th><th>Name</th><th>Class</th><th>Sign</th></tr></thead><tbody>${ss.map(v => `<tr><td>${v.s}</td><td>${esc(v.roll)}</td><td>${esc(v.name)}</td><td>${esc(className(classById(v.c)))}</td><td></td></tr>`).join('')}</tbody></table><div style="break-after:page"></div>`; }).join(''));
    if (a === 'seatlist') printDoc('Seat list', (ev.classIds || []).map(id => `<h2>${esc(className(classById(id)))}</h2><table><thead><tr><th>Roll</th><th>Name</th><th>Room</th><th>Seat</th></tr></thead><tbody>${Object.values(ev.seats).filter(v => v.c === id).sort((p, q) => String(p.roll).localeCompare(String(q.roll), undefined, { numeric: true })).map(v => `<tr><td>${esc(v.roll)}</td><td>${esc(v.name)}</td><td>${esc(v.r)}</td><td>${v.s}</td></tr>`).join('')}</tbody></table>`).join(''));
    if (a === 'autoduty') {
      const f = document.getElementById('exDuty'), t = dutyStaff().filter(s => isTeacher(s)), load = {}; t.forEach(s => { load[s.id] = 0; });
      for (const o of list || []) if (o.id !== ev.id) for (const r of dutyRows(o)) if (load[r.uid] !== undefined) load[r.uid]++;
      const slots = [...new Set((ev.papers || []).filter(p => p.date).map(pKey))].sort(); let short = 0;
      for (const sl of slots) { const used = new Set(), date = sl.split('|')[0]; for (const r of [...(ev.rooms || []).map(x => x.n), REL]) { const pick = t.filter(s => !used.has(s.id) && !onLeave(s.id, date)).sort((p, q) => load[p.id] - load[q.id] || Math.random() - .5)[0]; const sel = f.querySelector(`select[name="${CSS.escape(sl + '|' + r)}"]`); if (!pick) { if (r !== REL) short++; if (sel) sel.value = ''; continue; } used.add(pick.id); load[pick.id]++; if (sel) sel.value = pick.id; } }
      toast(short ? `Filled what was possible: ${short} room${short > 1 ? 's' : ''} short of free teachers. Pick non-teaching staff for those.` : 'Filled in fairly: nobody on leave, nobody twice in a session. Check, then save.', !!short);
    }
    if (a === 'fromin') { const att = { ...(ev.att || {}) }; let n = 0; for (const r of dutyRows(ev)) { if (chart.date !== '*' && r.date !== chart.date) continue; if (att[r.key] && att[r.key].st) continue; const at = checkedIn(ev.id, r.key, doneBy(r)), sg = suggest(r.key, at); if (sg) { att[r.key] = { ...(att[r.key] || {}), st: sg, at: Date.now(), by: S.uid, in: at }; n++; } } await updateDoc(D('examsched', ev.id), { att }); ev.att = att; toast(`${n} marked from check-ins.`); rr(); }
    if (a === 'chcsv' || a === 'chprint') { const rows = dutyRows(ev).filter(r => chart.date === '*' || r.date === chart.date).sort((p, q) => (p.date + p.session + p.room).localeCompare(q.date + q.session + q.room)); const line = r => { const at = checkedIn(ev.id, r.key, doneBy(r)); return [r.date, r.session, roomName(r.room), nameOf(r.uid), r.att && r.att.sub ? nameOf(r.att.sub) : '', at ? new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '', r.att && r.att.st ? ST[r.att.st][0] : 'Not marked']; };
      const H = ['Date', 'Session', 'Room', 'Allotted to', 'Replacement', 'Reported at', 'Status'];
      if (a === 'chcsv') csv(`${ev.name} duty chart.csv`, [H, ...rows.map(line)]); else printDoc('Duty chart', `<h2>${esc(ev.name)} · duty attendance${chart.date !== '*' ? ' · ' + esc(chart.date) : ''}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}<th>Sign</th></tr></thead><tbody>${rows.map(r => `<tr>${line(r).map(v => `<td>${esc(v)}</td>`).join('')}<td></td></tr>`).join('')}</tbody></table><div class="sig"><div>Exam in-charge</div><div>Controller of Examinations</div></div>`); }
    if (a === 'fccsv' || a === 'fcprint') { const R = facRows(), H = ['Name', 'Department', 'Allotted', 'Covered for others', 'On time', 'Late', 'Absent', 'Not marked', 'Replaced'], line = x => [x.s.name, x.s.dept || '', x.allotted, x.covered, x.ontime, x.late, x.absent, x.open, x.replaced];
      if (a === 'fccsv') csv('faculty exam duties.csv', [H, ...R.map(line)]); else printDoc('Faculty exam duties', `<h2>Faculty exam duties · ${fscope === 'all' ? 'every exam' : esc(ev ? ev.name : '')}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map(x => `<tr>${line(x).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); }
    if (a === 'dutyprint') { const name = id => (S.staff.find(s => s.id === id) || {}).name || ''; const slots = [...new Set((ev.papers || []).filter(p => p.date).map(pKey))].sort(); printDoc('Invigilation duty', `<h2>${esc(ev.name)} · invigilation</h2><table><thead><tr><th>Date · session</th>${[...(ev.rooms || []).map(r => r.n), REL].map(r => `<th>${esc(roomName(r))}</th>`).join('')}</tr></thead><tbody>${slots.map(sl => `<tr><td>${esc(sl.replace('|', ' · '))}</td>${[...(ev.rooms || []).map(r => r.n), REL].map(r => `<td>${esc(name((ev.duty || {})[sl + '|' + r]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`); }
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
    if (f.id === 'exDuty') {
      const ev = ex(), duty = {}, old = ev.duty || {}; for (const s of f.querySelectorAll('select')) if (s.value) duty[s.name] = s.value;
      const fresh = {}; for (const [k, u] of Object.entries(duty)) if (old[k] !== u) (fresh[u] = fresh[u] || []).push(k);
      await updateDoc(D('examsched', ev.id), { duty }); ev.duty = duty;
      const who = Object.keys(fresh);
      if (who.length) {
        const bt = writeBatch(db);
        for (const u of who) { const L = fresh[u].sort().map(k => { const [d, ss, ...r] = k.split('|'); return { date: d, session: ss, room: roomName(r.join('|')) }; }); bt.set(doc(collection(db, 'outbox')), { kind: 'examduty', toUid: u, cid: S.cid, data: { exam: ev.name, list: L.slice(0, 20), report: reportMins() }, at: Date.now() }); }
        await bt.commit().catch(() => {});
        for (let i = 0; i < who.length; i += 30) await postNews({ kind: 'notice', title: `Exam duty allotted: ${ev.name}`.slice(0, 120), text: 'Your dates, sessions and rooms are under My exam duties. Tap “I have reported” on the day.', link: '#examcell', aud: who.slice(i, i + 30).map(u => 'uid:' + u) });
      }
      toast(who.length ? `Duties saved. ${who.length} staff told by pop-up and email.` : 'Duties saved.'); rr();
    }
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
