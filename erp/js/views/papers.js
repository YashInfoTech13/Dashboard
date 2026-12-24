// Paper setting (add-on "papers", inside the exam cell). From zero to the marksheet:
// 1 the exam cell assigns a subject's paper to an external paper setter (outside the college): pattern, sets, due date,
//   honorarium. A login is made for them and emailed with the template.
// 2 the setter accepts (confidentiality declaration), writes 3–5 sets in the ERP or uploads each as a file, and submits.
//   Each set is checked against the pattern (complete, marks, COs, Bloom mix, repeats). Sets are sealed.
// 3 the exam cell unseals to moderate (logged), approves or sends back, and on exam day draws a set at random.
//   The drawn paper prints with a trace code, or goes as a softcopy to chosen staff, visible only from a set time.
// 4 marks are entered question by question; the best answers per section count; totals flow into Marks & exams,
//   CO attainment is worked out, and marksheets print from Marks & exams.
import { getDocs, getDoc, setDoc, updateDoc, addDoc, query, where, writeBatch, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, fmt, genPw, appUrl, loginFor, setting, activeStaff, isApprover } from '../core.js?v=202612241619';
import { tabs, empty, csv, pill, printDoc, confirm2, rr, has } from '../money.js?v=202612241619';
import { className, classById, studentsOf, examTypes } from '../academics.js?v=202612241619';
import { prepare, openData } from '../files.js?v=202612241619';
import { auditIn } from '../audit.js?v=202612241619';
const log = (...a) => { try { auditIn(null, ...a); } catch (_) {} };
import { BLOOM, SETN, ST, PRESETS, secTotal, patTotal, slots, qKey, check, overlap, repeatsFrom, traceCode, paperHtml, templateHtml, scoreSheet } from '../qp.js?v=202612241619';

export const canQP = () => S.isSuper || has('exams') || isApprover(S.me);
const D0 = d => (d ? fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const late = r => r.due && !r.submittedAt && r.due < today();
const startMin = s => { const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : 600; };
const examAt = r => (r.date ? new Date(`${r.date}T${String(Math.floor(startMin(r.session) / 60)).padStart(2, '0')}:${String(startMin(r.session) % 60).padStart(2, '0')}:00`).getTime() : 0);
const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;

let R = null, X = [], key = '', busy = false, open = '', sub = 'sets', form = false, SETS = {}, roll = {}, QM = {}, F = { st: '' };
async function reload() {
  if (busy) return; busy = true;
  try {
    R = (await getDocs(C('qpreq'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
    X = (await getDocs(C('xlogins'))).docs.map(d => ({ id: d.id, ...d.data() }));
    key = S.cid;
  } catch (x) { R = R || []; toast(errMsg(x), true); }
  busy = false; rr();
}
// Sets can be read only once unsealed or drawn; before that the exam cell sees the setter's checks.
async function loadSets(r) {
  SETS[r.id] = {};
  for (let n = 0; n < r.sets; n++) {
    try { const d = await getDoc(D('qpset', `${r.id}_${n}`)); if (d.exists()) SETS[r.id][n] = d.data(); } catch (_) { /* sealed */ }
  }
  rr();
}

function newForm() {
  const ex = []; const cls = S.classes || [];
  return `<form class="card" id="qpNew"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Assign a question paper</h2><button type="button" data-qp="close">Close</button></div>
    <div class="fgrid">
      <div><label>Exam *</label><input name="examName" required maxlength="80" placeholder="e.g. End-semester exam, Dec 2026"></div>
      <div><label>Marks go into</label><select name="type">${examTypes().map(t => `<option value="${esc(t.code)}">${esc(t.name)}</option>`).join('')}</select></div>
      <div><label>Class *</label><select name="cls" required>${cls.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div>
      <div><label>Subject *</label><select name="sub" required>${((cls[0] || {}).subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name || '')}</option>`).join('')}</select></div>
      <div><label>Exam date</label><input name="date" type="date"></div>
      <div><label>Session</label><select name="session">${(setting('examSessions') && setting('examSessions').length ? setting('examSessions') : ['Morning 10:00–13:00', 'Afternoon 14:00–17:00']).map(s => `<option>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Paper pattern</label><select name="preset">${Object.keys(PRESETS).map(k => `<option>${esc(k)}</option>`).join('')}<option value="">My own</option></select></div>
      <div><label>Sets needed</label><select name="sets"><option>3</option><option selected>4</option><option>5</option></select></div>
      <div class="wide"><label>Sections (title | questions | student attempts | marks each), one per line</label><textarea name="secs" rows="4" maxlength="800">${PRESETS['End-semester (60 marks)'].secs.map(s => `${s.t} | ${s.n} | ${s.a} | ${s.m}`).join('\n')}</textarea><p class="sm mut" id="qpTot"></p></div>
      <div><label>Max. marks</label><input name="max" type="number" min="5" max="200" value="60"></div>
      <div><label>Duration (minutes)</label><input name="mins" type="number" min="15" max="300" value="150"></div>
      <div><label>Paper due from setter</label><input name="due" type="date" required></div>
      <div><label>Honorarium (₹)</label><input name="honor" type="number" min="0" max="100000" value="1500"></div>
      <div class="wide"><label>Course outcomes to cover (comma separated)</label><input name="cos" maxlength="200" placeholder="CO1, CO2, CO3, CO4, CO5"></div>
      <div class="wide"><label>Syllabus / units</label><input name="syll" maxlength="400" placeholder="Units 1 to 5 as per the 2024 syllabus"></div>
      <div class="wide"><label>Instructions printed on the paper</label><input name="instr" maxlength="400" value="All questions are compulsory unless stated. Figures to the right indicate full marks. Use of a non-programmable calculator is allowed."></div>
    </div>
    <h3>External paper setter</h3>
    <div class="fgrid">${X.length ? `<div class="wide"><label>Earlier setter</label><select name="prev"><option value="">— A new person —</option>${X.map(x => `<option value="${x.id}">${esc(x.name)} · ${esc(x.inst || '')}</option>`).join('')}</select></div>` : ''}
      <div><label>Name *</label><input name="xname" maxlength="80"></div><div><label>Email * (login is sent here)</label><input name="xemail" type="email" maxlength="120"></div>
      <div><label>Mobile</label><input name="xphone" type="tel" maxlength="15"></div><div><label>Institution</label><input name="xinst" maxlength="120"></div>
      <div><label>Designation</label><input name="xdesig" maxlength="80" placeholder="Professor"></div></div>
    <div class="save"><button class="pri">Assign and email the setter</button><span class="sm mut">They get a login, the template and the due date. Nobody else in the college can see their paper.</span></div></form>`;
}
const parseSecs = t => String(t || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0] && r.length >= 4).map(([t, n, a, m]) => ({ t: t.slice(0, 60), n: Math.max(1, Math.min(30, +n || 1)), a: Math.max(1, Math.min(30, +a || 1)), m: Math.max(0.5, Math.min(50, +m || 1)) })).slice(0, 8);

function listView() {
  const L = R.filter(r => !F.st || (F.st === 'late' ? late(r) : r.status === F.st));
  const c = k => R.filter(r => r.status === k).length;
  return `<div class="kpis k5"><div><span class="mut sm">Papers</span><b>${R.length}</b></div><div><span class="mut sm">With setters</span><b>${c('assigned') + c('accepted') + c('returned')}</b></div><div><span class="mut sm">Overdue</span><b class="${R.filter(late).length ? 'bad' : ''}">${R.filter(late).length}</b></div><div><span class="mut sm">Sealed & ready</span><b>${c('submitted') + c('approved')}</b></div><div><span class="mut sm">Drawn / evaluated</span><b>${c('drawn') + c('done')}</b></div></div>
    <div class="row chips" style="margin-bottom:10px">${[['', 'All'], ['assigned', 'Assigned'], ['accepted', 'Writing'], ['late', 'Overdue'], ['submitted', 'Submitted'], ['approved', 'Approved'], ['drawn', 'Drawn'], ['done', 'Evaluated']].map(([k, l]) => `<button class="chip${F.st === k ? ' on' : ''}" data-qpf="${k}">${l}</button>`).join('')}</div>
    ${L.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Subject</th><th>Exam</th><th>Paper setter</th><th>Due</th><th>Sets</th><th>Checks</th><th>Status</th><th></th></tr></thead><tbody>${L.map(r => { const chk = r.chk || {}, good = Object.values(chk).filter(x => x && x.ok).length, nsub = Object.keys(chk).length;
      return `<tr><td><b>${esc(r.sub)}</b> ${esc(r.subName || '')}<br><span class="sm mut">${esc(r.cls)}</span></td><td>${esc(r.examName)}<br><span class="sm mut">${D0(r.date)}${r.session ? ' · ' + esc(r.session) : ''}</span></td><td>${esc(r.setter.name)}<br><span class="sm mut">${esc(r.setter.inst || r.setter.email)}</span></td><td class="${late(r) ? 'bad' : ''}">${D0(r.due)}${late(r) ? '<br><span class="sm">overdue</span>' : ''}</td><td>${nsub}/${r.sets}</td><td>${nsub ? `${good}/${nsub} pass` : '—'}</td><td>${pill(ST[r.status][0], ST[r.status][1])}</td><td><button class="link" data-qpo="${r.id}">Open</button></td></tr>`; }).join('')}</tbody></table></div>`
    : empty('No papers assigned yet. Press “Assign a question paper”: the external setter gets a login and the template by email.')}`;
}

function setsView(r) {
  const chk = r.chk || {}, S0 = SETS[r.id] || {}, unsealed = !!r.unsealed, drawn = r.drawn;
  const cards = Array.from({ length: r.sets }, (_, n) => { const c = chk[n]; const set = S0[n];
    return `<div class="card inset qpset"><div class="row" style="justify-content:space-between"><b>Set ${SETN[n]}</b>${c ? pill(c.ok ? 'Checks passed' : 'Needs attention', c.ok ? 'tl' : 'wip') : pill('Not handed in')}</div>
      ${c ? `<p class="sm" style="margin:6px 0">${c.file ? 'Uploaded as a file' : `${c.filled}/${c.slots} questions · ${c.hi}% Apply or above · COs ${esc((c.cos || []).join(', ') || '—')}`}</p>${(c.notes || []).length ? `<ul class="raflags sm">${c.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : '<p class="sm mut">Waiting for the setter.</p>'}
      ${set ? `<button class="link sm" data-qpview="${n}">${(open + ':' + n) === viewing ? 'Hide' : 'Read the set'}</button>${set.file ? ` · <button class="link sm" data-qpfile="${n}">Open file ${esc(set.file.name)}</button>` : ''}` : unsealed || (drawn && drawn.n === n) ? '' : c ? '<p class="sm mut">🔒 Sealed</p>' : ''}
      ${(drawn && drawn.n === n) ? '<p class="sm"><b>Drawn for the exam</b></p>' : (r.used || []).includes(n) ? '<p class="sm mut">Used earlier</p>' : ''}</div>`; }).join('');
  const sets = Object.entries(S0).filter(([, s]) => s && !s.file), ov = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) ov.push(`Set ${SETN[sets[i][0]]} vs ${SETN[sets[j][0]]}: ${overlap(sets[i][1], sets[j][1])}% alike`);
  const viewSet = viewing && viewing.startsWith(open + ':') ? S0[+viewing.split(':')[1]] : null;
  return `<div class="qpsets">${cards}</div>
    ${unsealed && ov.length ? `<p class="sm mut">${ov.map(esc).join(' · ')}${past.length ? ` · ${pastHits(S0)} repeats from earlier papers of ${esc(r.sub)}` : ''}</p>` : ''}
    ${viewSet ? `<div class="card" style="background:#fff">${viewSet.file ? `<p>Uploaded file: <b>${esc(viewSet.file.name)}</b></p>` : paperHtml(r, viewSet)}</div>` : ''}
    <div class="card"><h3 style="margin-top:0">Seal and moderation</h3>
      ${!Object.keys(chk).length ? '<p class="mut">Nothing handed in yet.</p>' : !unsealed ? `<p class="sm">Sets are sealed: nobody can read them yet. Unseal to moderate (logged with your name and time), or draw a paper on exam day without opening the others.</p><button data-qp="unseal">Unseal for moderation</button>`
        : `<p class="sm">Unsealed by ${esc(r.unsealedName || '')} on ${new Date(r.unsealedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</p>
        ${r.status === 'submitted' || r.status === 'approved' ? `<form id="qpMod" class="fgrid"><div class="wide"><label>Remarks to the setter (if sending back)</label><input name="rem" maxlength="400" value="${esc(r.modRem || '')}"></div><div class="wide row"><button class="pri" name="go" value="ok">Approve all sets</button><button name="go" value="back">Send back for changes</button></div></form>` : ''}`}</div>`;
}
let viewing = '', past = [];
function pastHits(S0) { let n = 0; for (const s of Object.values(S0)) if (s && !s.file) n += repeatsFrom(s, past).length; return n; }

function drawView(r) {
  const avail = Array.from({ length: r.sets }, (_, n) => n).filter(n => (r.chk || {})[n] && !(r.used || []).includes(n));
  const d = r.drawn, set = d ? (SETS[r.id] || {})[d.n] : null, staff = activeStaff();
  const days = r.date ? Math.round((new Date(r.date) - new Date(today())) / 864e5) : null;
  return `<div class="card"><h3 style="margin-top:0">Draw the paper</h3>
    ${!d ? `<p class="sm">${avail.length} set${avail.length === 1 ? '' : 's'} ready. The ERP picks one at random (cryptographically), records who drew it and when, and only that set is opened.${days !== null && days > 1 ? ` <b>The exam is ${days} days away</b>: drawing early is allowed but logged.` : ''}</p>
      <button class="pri" data-qp="draw"${avail.length ? '' : ' disabled'}>Draw a set at random</button>`
      : `<p>Set <b>${SETN[d.n]}</b> drawn by ${esc(d.byName)} on ${new Date(d.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · paper code <b>${esc(d.code)}</b>${r.prints ? ` · printed ${r.prints} time${r.prints > 1 ? 's' : ''}` : ''}</p>
      <div class="row"><button class="pri" data-qp="print">Print the paper</button><button data-qp="key">Print answer-key sheet</button>${avail.length ? '<button data-qp="redraw">Draw another set (re-exam)</button>' : ''}</div>`}</div>
    ${d ? `<form class="card" id="qpRel"><h3 style="margin-top:0">Softcopy to the exam hall</h3><p class="sm">Chosen staff see the drawn paper in their login (Exam cell → My exam duties) only from the time you set, to print at the centre.</p>
      <div class="fgrid"><div class="wide"><label>Staff</label><select name="to" multiple size="5">${staff.map(s => `<option value="${s.id}"${(r.relTo || []).includes(s.id) ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
      <div><label>Visible from</label><input name="at" type="datetime-local" value="${esc(toLocal(r.relAt || (examAt(r) ? examAt(r) - 30 * 60000 : Date.now())))}"></div></div>
      <div class="save"><button class="pri">Release softcopy</button>${(r.relTo || []).length ? `<span class="sm mut">Released to ${(r.relTo || []).length} from ${new Date(r.relAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>` : ''}</div></form>` : ''}
    ${set ? `<div class="card" style="background:#fff">${set.file ? `<p>The drawn set is a file: <button class="link" data-qpfile="${d.n}">${esc(set.file.name)}</button></p>` : paperHtml(r, set, { code: d.code })}</div>` : ''}`;
}
const toLocal = ms => { const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

function evalView(r) {
  const L = roll[r.classId]; if (!L) { studentsOf(r.classId).then(x => { roll[r.classId] = x; rr(); }); return '<p class="mut">Loading students…</p>'; }
  if (!QM[r.id]) { getDoc(D('qpmarks', r.id)).then(d => { QM[r.id] = d.exists() ? d.data().m || {} : {}; rr(); }).catch(() => { QM[r.id] = {}; rr(); }); return '<p class="mut">Loading…</p>'; }
  const sl = slots(r.secs), M = QM[r.id], set = r.drawn ? (SETS[r.id] || {})[r.drawn.n] : null;
  const co = {}; if (set && set.qs) for (const s of sl) { const q = set.qs[qKey(s.si, s.no)]; if (q && q.co) { const k = q.co; co[k] = co[k] || { got: 0, max: 0 }; for (const st of L) { const v = (M[st.id] || {})[qKey(s.si, s.no)]; if (v !== undefined && v !== '') { co[k].got += +v || 0; co[k].max += s.m; } } } }
  const totals = L.map(st => scoreSheet(r, M[st.id]).tot), entered = L.filter(st => Object.keys(M[st.id] || {}).length);
  const avg = entered.length ? Math.round(entered.reduce((a, st) => a + scoreSheet(r, M[st.id]).tot, 0) / entered.length * 10) / 10 : 0;
  return `<div class="kpis k4"><div><span class="mut sm">Students</span><b>${L.length}</b></div><div><span class="mut sm">Marked</span><b>${entered.length}</b></div><div><span class="mut sm">Class average</span><b>${avg}</b><small>/ ${r.max}</small></div><div><span class="mut sm">Pass (40%)</span><b>${entered.filter(st => scoreSheet(r, M[st.id]).tot >= r.max * 0.4).length}</b></div></div>
    ${Object.keys(co).length ? `<div class="card"><h3 style="margin-top:0">CO attainment from this paper</h3><div class="row" style="flex-wrap:wrap;gap:8px">${Object.entries(co).sort().map(([k, v]) => { const p = v.max ? Math.round(v.got / v.max * 100) : 0; return `<span class="tag ${p >= 60 ? 'tl' : p >= 40 ? 'wip' : 'cl'}">${esc(k)} · ${p}%</span>`; }).join('')}</div></div>` : ''}
    <form id="qpEval" class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><h3 style="margin:0">Question-wise marks</h3><span class="sm mut">Type marks per question; leave blank if not attempted. The best ${r.secs.map(s => s.a).join(' / ')} answers per section count. AB = absent.</span></div>
      <div class="scroll"><table class="staff qpeval"><thead><tr><th>Roll</th><th>Name</th>${sl.map(s => `<th class="n">${s.sec}${s.no}<br><span class="sm mut">/${s.m}</span></th>`).join('')}<th class="n">Total<br><span class="sm mut">/${r.max}</span></th></tr></thead><tbody>
      ${L.map((st, i) => { const m = M[st.id] || {}; return `<tr><td>${esc(st.roll || '')}</td><td>${esc(st.name)}</td>${sl.map(s => `<td class="n"><input name="m_${st.id}_${qKey(s.si, s.no)}" value="${esc(m[qKey(s.si, s.no)] ?? '')}" inputmode="decimal" maxlength="4" aria-label="${esc(st.name)} ${s.sec}${s.no}"></td>`).join('')}<td class="n"><b>${m.AB ? 'AB' : Object.keys(m).length ? totals[i] : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>
      <div class="save"><button class="pri">Save marks</button><button type="button" data-qp="evcsv">Download</button><span class="sm mut">Totals go to Marks &amp; exams (${esc((examTypes().find(t => t.code === r.type) || {}).name || r.type)}), and on to the result sheet and marksheets.</span></div></form>`;
}

function lettersView(r) {
  return `<div class="card"><h3 style="margin-top:0">Letters and access</h3><div class="row" style="flex-wrap:wrap"><button data-qp="appoint">Print appointment letter</button><button data-qp="honor"${r.submittedAt ? '' : ' disabled'}>Print honorarium bill</button><button data-qp="tpl">Print the template</button><button data-qp="remind"${['assigned', 'accepted', 'returned'].includes(r.status) ? '' : ' disabled'}>Email a reminder</button>
    <button data-qp="access">${(X.find(x => x.id === r.setter.uid) || {}).active === false ? 'Give the setter access again' : 'Close the setter’s access'}</button></div>
    <p class="sm mut">The setter’s login opens only their own paper. Close it once the paper is drawn; the honorarium bill is ready after they submit.</p></div>`;
}

export default {
  render(el) {
    if (S.view === 'xpaper') return xRender(el);
    if (!R || key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const r = R.find(x => x.id === open);
    if (r) {
      if (!SETS[r.id]) { SETS[r.id] = {}; loadSets(r); }
      el.innerHTML = `<button class="link" data-qp="back">← All papers</button><div class="vhead"><div><h1>${esc(r.sub)} · ${esc(r.subName || '')}</h1><p class="mut">${esc(r.examName)} · ${esc(r.cls)} · ${D0(r.date)}${r.session ? ' · ' + esc(r.session) : ''} · ${r.max} marks · ${r.mins} min · setter ${esc(r.setter.name)}${r.setter.inst ? ', ' + esc(r.setter.inst) : ''}</p></div><div class="acts">${pill(ST[r.status][0], ST[r.status][1])}</div></div>
        <div class="qpflow">${[['Assigned', r.at], ['Accepted', r.acceptedAt], ['Submitted', r.submittedAt], ['Approved', r.approvedAt], ['Drawn', r.drawn && r.drawn.at], ['Evaluated', r.evalAt]].map(([l, t]) => `<div class="${t ? 'on' : ''}"><i></i><b>${l}</b><span>${t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}</span></div>`).join('')}</div>
        ${tabs([['sets', 'Sets & moderation'], ['draw', 'Draw & print'], ['eval', 'Marks'], ['letters', 'Letters & access']], sub, 'data-qpt')}
        ${sub === 'sets' ? setsView(r) : sub === 'draw' ? drawView(r) : sub === 'eval' ? evalView(r) : lettersView(r)}`;
      return;
    }
    el.innerHTML = `<div class="vhead"><div><h1>Paper setting</h1><p class="mut">External paper setters, sealed sets, a random draw on exam day, question-wise marks.</p></div><div class="acts"><button class="pri" data-qp="new">+ Assign a question paper</button></div></div>
      ${form ? newForm() : ''}${listView()}`;
  }
};

document.addEventListener('change', e => {
  if (S.view !== 'papers') return; const f = e.target.form;
  if (f && f.id === 'qpNew') {
    if (e.target.name === 'cls') { const c = classById(e.target.value); f.sub.innerHTML = ((c || {}).subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name || '')}</option>`).join(''); }
    if (e.target.name === 'preset' && PRESETS[e.target.value]) { const p = PRESETS[e.target.value]; f.secs.value = p.secs.map(s => `${s.t} | ${s.n} | ${s.a} | ${s.m}`).join('\n'); f.max.value = p.max; f.mins.value = p.mins; }
    if (e.target.name === 'prev') { const x = X.find(y => y.id === e.target.value); if (x) { f.xname.value = x.name; f.xemail.value = x.email; f.xphone.value = x.phone || ''; f.xinst.value = x.inst || ''; f.xdesig.value = x.desig || ''; } }
    const t = patTotal(parseSecs(f.secs.value)), m = document.getElementById('qpTot'); if (m) { m.textContent = `Pattern adds up to ${t} marks${t !== +f.max.value ? ` — max. marks is ${f.max.value}` : ' ✓'}`; m.className = 'sm ' + (t !== +f.max.value ? 'bad' : 'mut'); }
  }
});
document.addEventListener('input', e => { if (S.view === 'papers' && e.target.form && e.target.form.id === 'qpNew' && ['secs', 'max'].includes(e.target.name)) e.target.dispatchEvent(new Event('change', { bubbles: true })); });

document.addEventListener('click', async e => {
  if (S.view !== 'papers') return;
  const fb = e.target.closest('[data-qpf]'); if (fb) { F.st = fb.dataset.qpf; rr(); return; }
  const o = e.target.closest('[data-qpo]'); if (o) { open = o.dataset.qpo; sub = 'sets'; viewing = ''; rr(); window.scrollTo({ top: 0 }); return; }
  const t = e.target.closest('[data-qpt]'); if (t) { sub = t.dataset.qpt; rr(); return; }
  const v = e.target.closest('[data-qpview]'); if (v) { const k = open + ':' + v.dataset.qpview; viewing = viewing === k ? '' : k; rr(); return; }
  const fl = e.target.closest('[data-qpfile]'); if (fl) { try { const d = await getDoc(D('qpfile', `${open}_${fl.dataset.qpfile}`)); if (d.exists()) openData(d.data().data, d.data().name); else toast('File not found.', true); } catch (x) { toast(errMsg(x), true); } return; }
  const b = e.target.closest('[data-qp]'); if (!b) return; const a = b.dataset.qp, r = (R || []).find(x => x.id === open);
  try {
    if (a === 'new') { form = !form; rr(); return; }
    if (a === 'close') { form = false; rr(); return; }
    if (a === 'back') { open = ''; rr(); return; }
    if (!r) return;
    if (a === 'unseal') { if (!confirm2(b)) return; const upd = { unsealed: true, unsealedAt: Date.now(), unsealedBy: S.uid, unsealedName: S.me.name }; await updateDoc(D('qpreq', r.id), upd); Object.assign(r, upd); log('paper unsealed', `${r.sub} ${r.examName}`, 'for moderation');
      past = []; for (const o2 of R.filter(x => x.id !== r.id && x.sub === r.sub && x.drawn)) { try { const d = await getDoc(D('qpset', `${o2.id}_${o2.drawn.n}`)); if (d.exists()) Object.values(d.data().qs || {}).forEach(q => q && q.text && past.push({ text: q.text, from: o2.examName })); } catch (_) {} }
      await loadSets(r); toast('Unsealed. This is logged.'); }
    if (a === 'draw' || a === 'redraw') {
      const avail = Array.from({ length: r.sets }, (_, n) => n).filter(n => (r.chk || {})[n] && !(r.used || []).includes(n)); if (!avail.length) return; if (a === 'redraw' && !confirm2(b)) return;
      const n = avail[rnd(avail.length)], at = Date.now(), drawn = { n, at, by: S.uid, byName: S.me.name, code: traceCode(r.id, n, at) }, used = [...new Set([...(r.used || []), n])];
      await updateDoc(D('qpreq', r.id), { drawn, used, status: 'drawn', prints: 0 }); Object.assign(r, { drawn, used, status: 'drawn', prints: 0 });
      log('paper drawn', `${r.sub} ${r.examName}`, `Set ${SETN[n]} · code ${drawn.code}`);
      await loadSets(r); toast(`Set ${SETN[n]} drawn at random. Logged.`);
    }
    if (a === 'print' || a === 'key') { const set = (SETS[r.id] || {})[r.drawn.n]; if (!set) { toast('Could not open the drawn set.', true); return; }
      if (a === 'print') { printDoc(`${r.sub} question paper`, set.file ? `<p>The drawn set is the uploaded file ${esc(set.file.name)}. Open it from the Draw tab and print.</p>` : paperHtml(r, set, { code: r.drawn.code })); await updateDoc(D('qpreq', r.id), { prints: (r.prints || 0) + 1 }); r.prints = (r.prints || 0) + 1; log('paper printed', `${r.sub} ${r.examName}`, `copy ${r.prints}`); rr(); }
      else printDoc(`${r.sub} marking scheme`, `<h2>Marking sheet · ${esc(r.sub)} · ${esc(r.examName)}</h2><p>Paper code ${esc(r.drawn.code)} · Max ${r.max}</p><table><thead><tr><th>Q</th><th>Marks</th><th>CO</th><th>Bloom</th><th>Expected points</th></tr></thead><tbody>${slots(r.secs).map(s => { const q = (set.qs || {})[qKey(s.si, s.no)] || {}; return `<tr><td>${s.sec}${s.no}</td><td>${s.m}</td><td>${esc(q.co || '')}</td><td>${esc(q.bloom || '')}</td><td>${esc(q.key || '')}</td></tr>`; }).join('')}</tbody></table>`); }
    if (a === 'tpl') printDoc('Question paper template', templateHtml(r));
    if (a === 'appoint') printDoc('Appointment letter', letter(r, 'appoint'));
    if (a === 'honor') printDoc('Honorarium bill', letter(r, 'honor'));
    if (a === 'remind') { await addDoc(collection(db, 'outbox'), { kind: 'qpremind', toUid: r.setter.uid, cid: S.cid, data: { name: r.setter.name, sub: r.sub, subName: r.subName, examName: r.examName, due: r.due, sets: r.sets, loginUrl: appUrl() }, at: Date.now() }); toast('Reminder emailed.'); }
    if (a === 'access') { const x = X.find(y => y.id === r.setter.uid) || { id: r.setter.uid }; const act = x.active === false; await updateDoc(D('xlogins', x.id), { active: act }); x.active = act; toast(act ? 'Access given again.' : 'Access closed.'); rr(); }
    if (a === 'evcsv') { const L = roll[r.classId] || [], sl = slots(r.secs), M = QM[r.id] || {}; csv(`${r.sub} question-wise marks.csv`, [['Roll', 'Name', ...sl.map(s => `${s.sec}${s.no} (/${s.m})`), `Total (/${r.max})`], ...L.map(st => [st.roll || '', st.name, ...sl.map(s => (M[st.id] || {})[qKey(s.si, s.no)] ?? ''), (M[st.id] || {}).AB ? 'AB' : scoreSheet(r, M[st.id]).tot])]); }
  } catch (x) { toast(errMsg(x), true); }
  rr();
});
function letter(r, kind) {
  const org = setting('orgName') || '', d = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const head = `<div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:16px"><b style="font-size:20px">${esc(org)}</b><br>Office of the Controller of Examinations</div><p style="text-align:right">Date: ${d}</p><p><b>${esc(r.setter.name)}</b><br>${esc(r.setter.desig || '')}${r.setter.inst ? ', ' + esc(r.setter.inst) : ''}<br>${esc(r.setter.email)}</p>`;
  if (kind === 'appoint') return head + `<p><b>Subject: Appointment as external paper setter (confidential)</b></p><p>Dear ${esc(r.setter.name.split(' ')[0])},</p><p style="text-align:justify">You are appointed as the external paper setter for <b>${esc(r.sub)} · ${esc(r.subName || '')}</b> (${esc(r.cls)}) for the <b>${esc(r.examName)}</b>. Please set <b>${r.sets} different sets</b> of ${r.max} marks each, ${r.mins} minutes, following the attached template and pattern, and submit them through the ERP by <b>${D0(r.due)}</b>.</p><p style="text-align:justify">Your login has been emailed to you. The papers remain sealed and are opened only by the Controller of Examinations. Please keep this assignment confidential and do not share the papers with anyone. An honorarium of <b>₹${r.honor || 0}</b> is payable on submission.</p><p>Yours sincerely,</p><p style="margin-top:40px">Controller of Examinations</p><div style="break-before:page"></div>${templateHtml(r)}`;
  return head + `<p><b>Honorarium bill · external paper setting</b></p><table><tr><th>Subject</th><td>${esc(r.sub)} · ${esc(r.subName || '')}</td></tr><tr><th>Exam</th><td>${esc(r.examName)}</td></tr><tr><th>Sets submitted</th><td>${Object.keys(r.chk || {}).length} of ${r.sets}</td></tr><tr><th>Submitted on</th><td>${r.submittedAt ? new Date(r.submittedAt).toLocaleDateString('en-IN') : ''}${r.late ? ' (after the due date)' : ''}</td></tr><tr><th>Amount</th><td><b>₹${r.honor || 0}</b></td></tr></table><p style="margin-top:20px">Received the above amount.</p><div class="sig"><div>Paper setter</div><div>Controller of Examinations</div><div>Accounts</div></div>`;
}

document.addEventListener('submit', async e => {
  if (!['papers', 'xpaper'].includes(S.view)) return; const f = e.target;
  if (!['qpNew', 'qpMod', 'qpRel', 'qpEval', 'xpAccept', 'xpSet'].includes(f.id)) return; e.preventDefault();
  const btn = e.submitter || f.querySelector('.pri'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'qpNew') {
      const secs = parseSecs(f.secs.value), max = +f.max.value; if (!secs.length) throw new Error('Add the sections of the paper.');
      if (patTotal(secs) !== max) throw new Error(`The sections add up to ${patTotal(secs)} marks, not ${max}.`);
      const email = f.xemail.value.trim().toLowerCase(), name = f.xname.value.trim(); if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Give the setter’s name and a real email.');
      const c = classById(f.cls.value), s = ((c || {}).subjects || []).find(x => x.code === f.sub.value) || {};
      let uid = (X.find(x => x.email === email) || {}).id, pw = '', existing = !!uid;
      if (!uid) { pw = genPw(); const r0 = await loginFor(email, pw); uid = r0.uid; existing = r0.existing; if (existing) pw = ''; }
      const xrec = { name, email, phone: f.xphone.value.trim(), inst: f.xinst.value.trim(), desig: f.xdesig.value.trim(), active: true, at: Date.now(), by: S.uid };
      const bt = writeBatch(db);
      bt.set(D('xlogins', uid), { ...xrec, ...(existing ? {} : { mustChange: true }) }, { merge: true });
      if (!existing) bt.set(doc(db, 'users', uid), { cid: S.cid, ext: true });
      if (!existing) bt.set(doc(db, 'logins', email), { email, uid, cid: S.cid, ext: true });
      const ref = doc(C('qpreq'));
      const rec = { examName: f.examName.value.trim(), type: f.type.value, classId: c.id, cls: className(c), sem: c.sem || 0, sub: s.code || f.sub.value, subName: s.name || '', dept: c.dept || '', date: f.date.value, session: f.session.value, secs, max, mins: +f.mins.value || 60, sets: +f.sets.value || 4, due: f.due.value, honor: +f.honor.value || 0,
        cos: f.cos.value.split(',').map(x => x.trim().toUpperCase()).filter(Boolean).slice(0, 12), syll: f.syll.value.trim(), instr: f.instr.value.trim(), setter: { uid, ...xrec }, setterUid: uid, status: 'assigned', chk: {}, used: [], relTo: [], at: Date.now(), by: S.uid, byName: S.me.name };
      bt.set(ref, rec);
      bt.set(doc(collection(db, 'outbox')), { kind: 'qpassign', toUid: uid, cid: S.cid, data: { name, email, tempPw: pw, existing, loginUrl: appUrl(), sub: rec.sub, subName: rec.subName, cls: rec.cls, examName: rec.examName, due: rec.due, sets: rec.sets, max, mins: rec.mins, honor: rec.honor, college: setting('orgName') }, at: Date.now() });
      await bt.commit(); log('paper assigned', `${rec.sub} ${rec.examName}`, `to ${name} (${email})`);
      R.unshift({ id: ref.id, ...rec }); if (!X.some(x => x.id === uid)) X.push({ id: uid, ...xrec }); form = false; open = ref.id; sub = 'letters';
      toast(existing ? 'Assigned. They already have a Yash ERP login and were emailed.' : 'Assigned. Login, template and due date emailed to the setter.');
    }
    if (f.id === 'qpMod') {
      const r = R.find(x => x.id === open), ok = (e.submitter || {}).value === 'ok';
      const upd = ok ? { status: 'approved', approvedAt: Date.now(), approvedBy: S.uid, modRem: f.rem.value.trim() } : { status: 'returned', modRem: f.rem.value.trim(), returnedAt: Date.now() };
      await updateDoc(D('qpreq', r.id), upd); Object.assign(r, upd);
      if (!ok) await addDoc(collection(db, 'outbox'), { kind: 'qpback', toUid: r.setter.uid, cid: S.cid, data: { name: r.setter.name, sub: r.sub, examName: r.examName, rem: upd.modRem, loginUrl: appUrl() }, at: Date.now() });
      toast(ok ? 'Approved. Sets stay sealed until the draw.' : 'Sent back to the setter with your remarks.');
    }
    if (f.id === 'qpRel') {
      const r = R.find(x => x.id === open), to = [...f.to.selectedOptions].map(o => o.value).slice(0, 20), at = new Date(f.at.value).getTime() || Date.now();
      await updateDoc(D('qpreq', r.id), { relTo: to, relAt: at }); Object.assign(r, { relTo: to, relAt: at }); log('paper softcopy released', `${r.sub} ${r.examName}`, `${to.length} staff from ${new Date(at).toLocaleString('en-IN')}`);
      toast(`Released to ${to.length} staff from ${new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`);
    }
    if (f.id === 'qpEval') {
      const r = R.find(x => x.id === open), L = roll[r.classId] || [], sl = slots(r.secs), M = {};
      for (const st of L) { const m = {}; for (const s of sl) { const k = qKey(s.si, s.no), raw = f[`m_${st.id}_${k}`].value.trim(); if (raw.toUpperCase() === 'AB') { m.AB = 1; continue; } if (raw === '') continue; const v = +raw; if (isNaN(v) || v < 0 || v > s.m) throw new Error(`${st.name} ${s.sec}${s.no}: marks must be 0 to ${s.m}.`); m[k] = v; } if (Object.keys(m).length) M[st.id] = m; }
      await setDoc(D('qpmarks', r.id), { m: M, req: r.id, at: Date.now(), by: S.uid });
      const exId = `${r.classId}_s${r.sem || ((classById(r.classId) || {}).sem || 0)}`, tot = {};
      for (const st of L) if (M[st.id]) tot[st.id] = M[st.id].AB ? 'AB' : scoreSheet(r, M[st.id]).tot;
      await setDoc(D('exams', exId), { classId: r.classId, sem: r.sem || ((classById(r.classId) || {}).sem || 0), m: { [r.type]: { [r.sub]: tot } }, max: { [r.type]: { [r.sub]: r.max } }, updatedAt: Date.now() }, { merge: true });
      await updateDoc(D('qpreq', r.id), { status: 'done', evalAt: Date.now() }); Object.assign(r, { status: 'done', evalAt: Date.now() }); QM[r.id] = M;
      toast(`Marks saved for ${Object.keys(M).length} students and sent to Marks & exams.`);
    }
    if (f.id === 'xpAccept') { const r = XR.find(x => x.id === f.dataset.id); if (!f.decl.checked) throw new Error('Tick the declaration to accept.'); const upd = { status: 'accepted', acceptedAt: Date.now() }; await updateDoc(D('qpreq', r.id), upd); Object.assign(r, upd); toast('Accepted. You can start writing the sets.'); }
    if (f.id === 'xpSet') await xSave(f, (e.submitter || {}).value);
  } catch (x) { toast(x.message && !x.code ? x.message : errMsg(x), true); }
  if (btn) btn.disabled = false; rr();
});

// ---------------- The external paper setter's own portal ----------------
let XR = null, xkey = '', xopen = '', xset = 0, XS = {}, xfile = null;
async function xLoad() {
  try {
    XR = (await getDocs(query(C('qpreq'), where('setterUid', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.due || '').localeCompare(b.due || ''));
    for (const r of XR) for (let n = 0; n < r.sets; n++) { try { const d = await getDoc(D('qpset', `${r.id}_${n}`)); if (d.exists()) XS[`${r.id}_${n}`] = d.data(); } catch (_) {} }
  } catch (x) { XR = XR || []; toast(errMsg(x), true); }
  xkey = S.cid + S.uid; rr();
}
export const resetPapers = () => { R = null; XR = null; key = xkey = ''; SETS = {}; XS = {}; QM = {}; };
function xRender(el) {
  if (!XR || xkey !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; if (!XR) { XR = []; xLoad(); } else xLoad(); return; }
  const r = XR.find(x => x.id === xopen);
  if (!r) {
    el.innerHTML = `<div class="vhead"><div><h1>Paper setting</h1><p class="mut">${esc(setting('orgName') || '')} has asked you to set the question papers below. Only the Controller of Examinations can open them.</p></div></div>
      ${XR.length ? XR.map(x => { const n = Object.keys(XS).filter(k => k.startsWith(x.id + '_')).length; return `<button class="card xpcard" data-xpo="${x.id}"><span class="row" style="justify-content:space-between"><b>${esc(x.sub)} · ${esc(x.subName || '')}</b>${pill(ST[x.status][0], ST[x.status][1])}</span><span class="sm">${esc(x.examName)} · ${esc(x.cls)}</span><span class="sm mut">${x.sets} sets · ${x.max} marks · ${x.mins} min · due ${D0(x.due)} · ${n}/${x.sets} sets saved</span></button>`; }).join('') : empty('No papers assigned to you right now.')}`;
    return;
  }
  const editable = ['assigned', 'accepted', 'returned'].includes(r.status);
  if (r.status === 'assigned') {
    el.innerHTML = `<button class="link" data-xp="back">← My papers</button><div class="card"><h1 style="margin-top:0">${esc(r.sub)} · ${esc(r.subName || '')}</h1><p>${esc(r.examName)} · ${esc(r.cls)} · ${r.sets} sets of ${r.max} marks · ${r.mins} minutes · due <b>${D0(r.due)}</b>${r.honor ? ` · honorarium ₹${r.honor}` : ''}</p>
      <button class="link" data-xp="tpl">Download the sample template</button>
      <form id="xpAccept" data-id="${r.id}" style="margin-top:14px"><label class="chk"><input type="checkbox" name="decl"> I will keep this paper confidential, I have no close relative appearing for this exam, and the questions are my own original work.</label><div class="save"><button class="pri">Accept and start</button></div></form></div>`;
    return;
  }
  const k = `${r.id}_${xset}`, set = XS[k] || { qs: {} }, sl = slots(r.secs), c = check(r, set), done = Array.from({ length: r.sets }, (_, n) => !!XS[`${r.id}_${n}`]);
  el.innerHTML = `<button class="link" data-xp="back">← My papers</button><div class="vhead"><div><h1>${esc(r.sub)} · ${esc(r.subName || '')}</h1><p class="mut">${esc(r.examName)} · ${r.max} marks · ${r.mins} min · due ${D0(r.due)}${r.cos && r.cos.length ? ' · cover ' + esc(r.cos.join(', ')) : ''}</p></div><div class="acts"><button data-xp="tpl">Template</button>${editable ? `<button class="pri" data-xp="submit"${done.every(Boolean) ? '' : ' disabled'}>Submit all ${r.sets} sets</button>` : pill(ST[r.status][0], ST[r.status][1])}</div></div>
    ${r.status === 'returned' && r.modRem ? `<p class="card rdback"><b>From the exam cell:</b> ${esc(r.modRem)}</p>` : ''}
    <div class="tabs">${Array.from({ length: r.sets }, (_, n) => `<button data-xps="${n}" aria-selected="${n === xset}">Set ${SETN[n]} ${done[n] ? '✓' : ''}</button>`).join('')}</div>
    <form id="xpSet" class="card" data-k="${k}">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><div class="sm">${c.file ? 'Uploaded as a file' : `${c.filled}/${c.slots} questions written · ${c.hi}% at Apply level or above`}</div>${(c.notes || []).length ? `<div class="sm" style="color:#B86E00">${c.notes.map(esc).join(' · ')}</div>` : '<div class="sm" style="color:#0E9F8E">✓ Matches the pattern</div>'}</div>
      ${r.secs.map((s, si) => `<h3>Section ${String.fromCharCode(65 + si)} · ${esc(s.t)} <span class="sm mut">(${s.n} questions × ${s.m} marks, student attempts ${s.a})</span></h3>
        ${Array.from({ length: s.n }, (_, i) => { const q = (set.qs || {})[qKey(si, i + 1)] || {}; return `<div class="xpq"><b>${String.fromCharCode(65 + si)}${i + 1}</b><textarea name="t_${qKey(si, i + 1)}" rows="2" maxlength="1500" placeholder="Question ${i + 1} (${s.m} marks)"${editable ? '' : ' disabled'}>${esc(q.text || '')}</textarea>
          <select name="c_${qKey(si, i + 1)}" aria-label="CO"${editable ? '' : ' disabled'}><option value="">CO</option>${(r.cos && r.cos.length ? r.cos : ['CO1', 'CO2', 'CO3', 'CO4', 'CO5', 'CO6']).map(x => `<option${q.co === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>
          <select name="b_${qKey(si, i + 1)}" aria-label="Bloom level"${editable ? '' : ' disabled'}><option value="">Bloom</option>${BLOOM.map(([x, l]) => `<option value="${x}"${q.bloom === x ? ' selected' : ''}>${x} ${l}</option>`).join('')}</select>
          <input name="k_${qKey(si, i + 1)}" maxlength="300" placeholder="Answer key / expected points (for the examiner)" value="${esc(q.key || '')}"${editable ? '' : ' disabled'}></div>`; }).join('')}`).join('')}
      ${editable ? `<div class="row" style="margin-top:10px;flex-wrap:wrap"><label class="btn up">Or upload this set as a file<input type="file" data-xpfile accept=".pdf,.doc,.docx" hidden></label>${xfile ? `<span class="sm">${esc(xfile.name)}</span>` : set.file ? `<span class="sm">Uploaded: ${esc(set.file.name)}</span>` : ''}</div>
      <div class="save"><button class="pri" name="go" value="save">Save Set ${SETN[xset]}</button>${xset < r.sets - 1 ? `<button name="go" value="next">Save and go to Set ${SETN[xset + 1]}</button>` : ''}</div>` : ''}</form>`;
}
async function xSave(f, go) {
  const [rid, nS] = f.dataset.k.split('_'), n = +nS, r = XR.find(x => x.id === rid), qs = {};
  for (const s of slots(r.secs)) { const k = qKey(s.si, s.no), t = f[`t_${k}`].value.trim(); if (t || f[`c_${k}`].value || f[`k_${k}`].value) qs[k] = { text: t, co: f[`c_${k}`].value, bloom: f[`b_${k}`].value, key: f[`k_${k}`].value.trim(), m: s.m }; }
  const rec = { req: rid, n, setter: S.uid, qs, at: Date.now() };
  if (xfile) { await setDoc(D('qpfile', `${rid}_${n}`), { req: rid, n, setter: S.uid, name: xfile.name, data: xfile.data, type: xfile.type || '', at: Date.now() }); rec.file = { name: xfile.name, size: xfile.size || 0 }; }
  else if ((XS[f.dataset.k] || {}).file) rec.file = XS[f.dataset.k].file;
  await setDoc(D('qpset', f.dataset.k), rec); XS[f.dataset.k] = rec; xfile = null;
  if (r.status === 'returned') { await updateDoc(D('qpreq', rid), { status: 'accepted' }); r.status = 'accepted'; }
  toast(`Set ${SETN[n]} saved.`); if (go === 'next') xset = Math.min(r.sets - 1, xset + 1);
}
document.addEventListener('click', async e => {
  if (S.view !== 'xpaper') return;
  const o = e.target.closest('[data-xpo]'); if (o) { xopen = o.dataset.xpo; xset = 0; rr(); return; }
  const s = e.target.closest('[data-xps]'); if (s) { xset = +s.dataset.xps; xfile = null; rr(); return; }
  const b = e.target.closest('[data-xp]'); if (!b) return; const r = (XR || []).find(x => x.id === xopen);
  if (b.dataset.xp === 'back') { xopen = ''; rr(); }
  if (b.dataset.xp === 'tpl' && r) printDoc('Question paper template', templateHtml(r));
  if (b.dataset.xp === 'submit' && r) {
    const chk = {}; for (let n = 0; n < r.sets; n++) { const c = check(r, XS[`${r.id}_${n}`] || {}); chk[n] = { ok: c.ok, notes: c.notes.slice(0, 6), filled: c.filled, slots: c.slots, hi: c.hi, cos: c.cos, file: !!c.file }; }
    const bad = Object.values(chk).filter(c => !c.ok && !c.file).length;
    if (bad && !confirm(`${bad} set${bad > 1 ? 's' : ''} do not fully match the pattern yet. Submit anyway?`)) return;
    const now = Date.now(), upd = { status: 'submitted', submittedAt: now, chk, late: !!(r.due && today() > r.due) };
    try { await updateDoc(D('qpreq', r.id), upd); Object.assign(r, upd); await addDoc(collection(db, 'outbox'), { kind: 'qpsubmitted', toUid: r.by, cid: S.cid, data: { setter: S.me.name, sub: r.sub, subName: r.subName, examName: r.examName, sets: r.sets }, at: now }); toast('Submitted and sealed. Thank you — the exam cell has been told.'); }
    catch (x) { toast(errMsg(x), true); }
    rr();
  }
});
document.addEventListener('change', async e => { if (S.view === 'xpaper' && e.target.dataset.xpfile !== undefined && e.target.files[0]) { try { xfile = await prepare(e.target.files[0]); rr(); } catch (x) { toast(x.message, true); } } });

// For Exam cell → My exam duties: papers released to me as softcopy.
export async function releasedToMe() {
  try { return (await getDocs(query(C('qpreq'), where('relTo', 'array-contains', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; }
}
export async function openReleased(r) {
  if (Date.now() < (r.relAt || 0)) { toast(`Opens at ${new Date(r.relAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`, true); return; }
  try { const d = await getDoc(D('qpset', `${r.id}_${r.drawn.n}`)); if (!d.exists()) throw new Error('Not available.'); const set = d.data();
    if (set.file) { const f = await getDoc(D('qpfile', `${r.id}_${r.drawn.n}`)); if (f.exists()) openData(f.data().data, f.data().name); return; }
    printDoc(`${r.sub} question paper`, paperHtml(r, set, { code: r.drawn.code })); log('paper softcopy opened', `${r.sub} ${r.examName}`, S.me.name);
  } catch (x) { toast(errMsg(x), true); }
}
