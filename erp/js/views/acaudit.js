// Internal academic audit (add-on "audit", run by IQAC). Each term has a course-file index and a deadline. Every
// subject a teacher takes gets a course file by itself (made from Classes & subjects, so new subjects join as they are
// added). Teachers tick each item, attach the file or a link, and submit; items the ERP already holds (CO–PO mapping,
// class list, attendance, notes, assignments, teaching plan, timetable) are found and ticked for them. The HOD or IQAC
// approves each item or asks for changes, and the summary shows on time · late · not submitted by department.
// Data: aterm/{id}, cfile/{term}__{class}__{subject}, afiles/{cfile}__{item}.
import { getDocs, getDoc, setDoc, updateDoc, addDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, safeUrl, isTeacher, isHod, isApprover, isManager, activeStaff, setting } from '../core.js?v=202612251127';
import { tabs, empty, csv, pill, printDoc, confirm2, rr, has } from '../money.js?v=202612251127';
import { className, classById, attendanceOf } from '../academics.js?v=202612251127';
import { prepare, openData } from '../files.js?v=202612251127';
import { addonsOf } from '../modpick.js?v=202612251127';

export const ITEMS = [['Vision, mission, PEOs, POs and PSOs', ''], ['Academic calendar', ''], ['Syllabus of the subject', ''], ['Course outcomes and CO–PO–PSO mapping', 'obe'],
  ['Last year CO–PO–PSO attainment for the subject', ''], ['Gap identification from CO–PO–PSO mapping and plan to fill it', ''], ['Individual and class timetable', 'tt'], ['Teaching / lesson plan with dates', 'plan'],
  ['Reference books and e-resources', ''], ['Student database of the class', 'stu'], ['Last three years’ result analysis and target for this semester', ''], ['Unit-wise notes and PPTs', 'notes'],
  ['Attendance record (ERP)', 'att'], ['Assignments and tutorials with solutions', 'asg'], ['Question papers (internal and university) with solutions', ''], ['Internal assessment marks and analysis', ''],
  ['Slow and advanced learners: identification and actions', ''], ['Content beyond syllabus and innovative teaching methods', ''], ['Student feedback and action taken', '']];
const AUTO = { obe: 'CO–PO mapping saved in My courses', tt: 'Class timetable in the ERP', plan: 'Teaching plan in the ERP', stu: 'Class list in the ERP', notes: 'Notes shared in the ERP', att: 'Attendance marked in the ERP', asg: 'Assignments set in the ERP' };
export const seesAA = () => S.isSuper || has('iqac') || isApprover(S.me);
const reviewer = () => seesAA() || isHod(S.me);
const on = k => addonsOf(S.college).includes(k);
const cfId = (t, c, s) => `${t}__${c}__${String(s).replace(/[^A-Za-z0-9_-]/g, '-')}`;
const endOf = d => (d ? new Date(d + 'T23:59:59').getTime() : Infinity);
const D0 = d => (d ? fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not set');
let T = null, F = null, key = '', busy = false, term = '', tab = '', dept = '', stF = '', open = '', setup = false, file = {}, found = {};

const stage = f => !f ? 'none' : f.status === 'reviewed' ? 'rev' : f.status === 'submitted' ? 'wait' : Object.values(f.items || {}).some(x => x && x.done) ? 'up' : 'none';
const STG = { none: ['Not started', ''], up: ['Uploading, not submitted', 'wip'], wait: ['Waiting for review', 'wip'], rev: ['Reviewed', 'tl'] };
const timing = f => !f || !f.firstAt ? 'not' : f.late ? 'late' : 'ontime';
async function reload() {
  if (busy) return; busy = true;
  try {
    T = (await getDocs(C('aterm'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
    if (!term || !T.some(t => t.id === term)) term = (T.find(t => t.active) || T[0] || {}).id || '';
    F = term ? (await getDocs(query(C('cfile'), where('term', '==', term)))).docs.map(d => ({ id: d.id, ...d.data() })) : [];
    key = S.cid + term; await sync();
  } catch (x) { T = T || []; F = F || []; toast(errMsg(x), true); }
  busy = false; rr();
}
// Course files follow Classes & subjects: anything missing is created (by IQAC for all, by a teacher for their own).
async function sync() {
  const t = T.find(x => x.id === term); if (!t) return;
  const have = new Set(F.map(f => f.id)), add = [];
  for (const c of S.classes || []) for (const s of c.subjects || []) {
    if (!s.code || !s.faculty) continue; if (!seesAA() && s.faculty !== S.uid) continue;
    const id = cfId(term, c.id, s.code); if (have.has(id)) continue;
    const fac = (S.staff || []).find(x => x.id === s.faculty) || {};
    add.push({ id, term, classId: c.id, cls: className(c), sub: s.code, subName: s.name || '', faculty: s.faculty, facName: fac.name || '', dept: c.dept || fac.dept || '', items: {}, rev: {}, status: 'open', at: Date.now() });
  }
  for (const r of add.slice(0, 300)) { const { id, ...rec } = r; try { await setDoc(D('cfile', id), rec); F.push(r); } catch (_) {} }
}
// Items the ERP already holds for this subject.
async function detect(f) {
  if (found[f.id]) return; found[f.id] = {};
  const g = async (fn, k) => { try { if (await fn()) found[f.id][k] = true; } catch (_) {} };
  await Promise.all([
    g(async () => (await getDoc(D('obe', `${f.classId}_${f.sub}`))).exists(), 'obe'),
    g(async () => (await getDoc(D('timetables', f.classId))).exists(), 'tt'),
    g(async () => on('curriculum') && (await getDoc(D('cplan', `${f.classId}_${f.sub}`))).exists(), 'plan'),
    g(async () => !(await getDocs(query(C('students'), where('classId', '==', f.classId)))).empty, 'stu'),
    g(async () => (await attendanceOf([f.classId])).some(d => Object.keys(d.s || {}).some(k => k.split('|')[1] === f.sub)), 'att'),
    g(async () => on('learning') && (await getDocs(query(C('material'), where('classId', '==', f.classId)))).docs.some(d => d.data().sub === f.sub), 'notes'),
    g(async () => on('learning') && (await getDocs(query(C('assign'), where('classId', '==', f.classId)))).docs.some(d => d.data().sub === f.sub), 'asg')]);
  rr();
}
const items = () => ((T || []).find(t => t.id === term) || {}).items || ITEMS.map(([t, a]) => ({ t, auto: a }));
const isDone = (f, i) => !!((f.items || {})[i] || {}).done || (!!items()[i].auto && !!(found[f.id] || {})[items()[i].auto]);

function setupForm(t) {
  return `<form class="card" id="aaTerm"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${t ? 'Term settings' : 'Start an audit term'}</h2><button type="button" data-aa="close">Close</button></div>
    <div class="fgrid"><div><label>Term *</label><input name="name" required maxlength="60" value="${esc(t ? t.name : `Odd term ${setting('academicYear') || ''}`)}"></div><div><label>Deadline for course files</label><input name="deadline" type="date" value="${esc(t ? t.deadline || '' : '')}"></div>
    <div class="wide"><label>Course-file index (one item per line; items marked [ERP] are ticked from ERP data)</label><textarea name="items" rows="12" maxlength="6000">${esc((t ? t.items : ITEMS.map(([x, a]) => ({ t: x, auto: a }))).map(x => x.t + (x.auto ? ' [ERP:' + x.auto + ']' : '')).join('\n'))}</textarea></div></div>
    <div class="save"><button class="pri">${t ? 'Save' : 'Start term'}</button><span class="sm mut">Every teacher gets a course file for each subject they take, straight away.</span></div></form>`;
}
function fileView(f) {
  const I = items(), mine = f.faculty === S.uid, canEd = (mine || seesAA()) && f.status === 'open', canRev = reviewer() && (seesAA() || f.dept === S.me.dept) && f.status !== 'open' && !mine;
  detect(f);
  const done = I.filter((_, i) => isDone(f, i)).length, ok = Object.values(f.rev || {}).filter(r => r && r.ok).length;
  return `<button class="link" data-aa="back">← Back</button><div class="card aaf"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h2 style="margin:0">${esc(f.sub)} · ${esc(f.subName)}</h2><p class="sm mut" style="margin:2px 0 0">${esc(f.cls)} · ${esc(f.facName)} · ${esc(f.dept)}</p></div>
    <div class="row">${pill(STG[stage(f)][0], STG[stage(f)][1])}${f.firstAt ? pill(f.late ? 'Submitted late' : 'Submitted on time', f.late ? 'cl' : 'tl') : ''}</div></div>
    <div class="aabar"><i style="width:${Math.round(done / I.length * 100)}%"></i></div><p class="sm mut">${done} of ${I.length} items ready · ${ok} approved${f.returned ? ' · <b>returned for changes</b>' : ''}${f.remark ? ` · Reviewer: “${esc(f.remark)}”` : ''}</p>
    <form id="aaItems" data-id="${esc(f.id)}"><ol class="aaitems">${I.map((it, i) => { const x = (f.items || {})[i] || {}, r = (f.rev || {})[i] || {}, auto = it.auto && (found[f.id] || {})[it.auto];
      return `<li class="${r.ok === true ? 'ok' : r.ok === false ? 'no' : isDone(f, i) ? 'done' : ''}"><label class="chk"><input type="checkbox" name="d_${i}"${isDone(f, i) ? ' checked' : ''}${canEd && !auto ? '' : ' disabled'}> <b>${esc(it.t)}</b></label>
        ${auto ? `<span class="tag tl sm">✓ ${esc(AUTO[it.auto] || 'Found in the ERP')}</span>` : ''}
        <div class="aax">${x.link ? `<a class="sm" href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener">Link ↗</a>` : ''}${x.file ? `<button type="button" class="link sm" data-aaf="${esc(f.id)}__${i}">${esc(x.file)}</button>` : ''}
        ${canEd ? `<input name="l_${i}" type="url" maxlength="400" placeholder="Link (Drive, website)" value="${esc(x.link || '')}"><label class="btn up sm">${x.file || file[i] ? 'Replace file' : 'File'}<input type="file" data-aafile="${i}" accept=".pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx" hidden></label>${file[i] ? `<span class="sm mut">${esc(file[i].name)}</span>` : ''}` : ''}
        ${canRev ? `<span class="segs"><button type="button" class="seg ontime${r.ok === true ? ' on' : ''}" data-aar="${i}:1">Approve</button><button type="button" class="seg absent${r.ok === false ? ' on' : ''}" data-aar="${i}:0">Needs change</button></span><input data-aarem="${i}" maxlength="200" placeholder="Remark" value="${esc(r.rem || '')}">` : r.rem ? `<span class="sm rdnote">${esc(r.rem)}</span>` : ''}</div></li>`; }).join('')}</ol>
    ${canEd ? `<div class="save sticky"><button class="pri" name="go" value="submit">Submit for review</button><button name="go" value="save">Save</button><span class="sm mut">Deadline ${D0(((T || []).find(t => t.id === term) || {}).deadline)}. After submitting, items lock until a reviewer returns the file.</span></div>` : ''}</form>
    ${canRev ? `<form id="aaRev" data-id="${esc(f.id)}" class="card inset"><label>Overall remark</label><textarea name="remark" rows="2" maxlength="600">${esc(f.remark || '')}</textarea><div class="save"><button class="pri" name="go" value="rev">Mark reviewed</button><button name="go" value="back">Return for changes</button></div></form>` : ''}</div>`;
}
function listTable(L, showFac = true) {
  if (!L.length) return '<p class="mut">No course files here.</p>';
  const n = items().length;
  return `<div class="scroll"><table class="staff"><thead><tr><th>Subject</th><th>Class</th>${showFac ? '<th>Faculty</th>' : ''}<th>Items</th><th>Stage</th><th>Deadline</th><th></th></tr></thead><tbody>${L.map(f => { const d = Object.keys(f.items || {}).filter(i => f.items[i] && f.items[i].done).length, tm = timing(f);
    return `<tr><td><b>${esc(f.sub)}</b> ${esc(f.subName)}</td><td>${esc(f.cls)}</td>${showFac ? `<td>${esc(f.facName)}</td>` : ''}<td>${d}/${n}</td><td>${pill(STG[stage(f)][0], STG[stage(f)][1])}</td><td>${tm === 'not' ? '<span class="mut">Not submitted</span>' : pill(tm === 'late' ? 'Late' : 'On time', tm === 'late' ? 'cl' : 'tl')}</td><td><button class="link" data-aao="${esc(f.id)}">Open</button></td></tr>`; }).join('')}</tbody></table></div>`;
}
function summary(L0) {
  const t = (T || []).find(x => x.id === term) || {}, L = L0.filter(f => (!dept || f.dept === dept) && (!stF || timing(f) === stF)), n = L0.length;
  const c = k => L0.filter(f => timing(f) === k).length, pc = k => (n ? Math.round(c(k) / n * 100) : 0) + '%';
  const depts = [...new Set(L0.map(f => f.dept || '—'))].sort(), I = items();
  const miss = I.map((it, i) => [it.t, L0.filter(f => stage(f) !== 'none' && !isDone(f, i)).length, L0.filter(f => stage(f) !== 'none').length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const sg = Object.keys(STG).map(k => [k, L0.filter(f => stage(f) === k).length]);
  return `<div class="kpis k4"><div><span class="mut sm">Deadline</span><b style="font-size:18px">${D0(t.deadline)}</b>${t.deadline && t.deadline < today() ? '<small>passed</small>' : ''}</div><div><span class="mut sm">On time</span><b>${c('ontime')}</b><small>${pc('ontime')}</small></div><div><span class="mut sm">Late</span><b class="${c('late') ? 'warn' : ''}">${c('late')}</b><small>${pc('late')}</small></div><div><span class="mut sm">Not submitted</span><b>${c('not')}</b><small>of ${n} course files</small></div></div>
    <div class="ctl card"><div><label for="aaDept">Department</label><select id="aaDept"><option value="">Every department</option>${depts.map(d => `<option${d === dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
      <div><label for="aaSt">Show</label><select id="aaSt">${[['', 'All'], ['ontime', 'Submitted on time'], ['late', 'Submitted late'], ['not', 'Not submitted']].map(([k, l]) => `<option value="${k}"${stF === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div style="flex:0 0 auto;align-self:end" class="row"><button data-aa="csv">Export</button><button data-aa="print">Report / PDF</button></div></div>
    <div class="aagrid"><div class="card"><h3 style="margin-top:0">By department</h3><div class="scroll"><table class="staff"><thead><tr><th>Department</th><th class="n">Faculty</th><th class="n">Course files</th><th class="n">On time</th><th class="n">Late</th><th class="n">Not submitted</th><th class="n">Reviewed</th><th class="n">Items approved</th><th class="n">Remarks</th></tr></thead><tbody>
      ${depts.map(d => { const X = L0.filter(f => (f.dept || '—') === d), a = X.reduce((s, f) => s + Object.values(f.rev || {}).filter(r => r && r.ok).length, 0), all = X.filter(f => f.firstAt).length * I.length;
        return `<tr><td><button class="link" data-aad="${esc(d)}">${esc(d)}</button></td><td class="n">${new Set(X.map(f => f.faculty)).size}</td><td class="n">${X.length}</td><td class="n">${X.filter(f => timing(f) === 'ontime').length}</td><td class="n">${X.filter(f => timing(f) === 'late').length}</td><td class="n">${X.filter(f => timing(f) === 'not').length} <span class="mut">${X.length ? Math.round(X.filter(f => timing(f) === 'not').length / X.length * 100) : 0}%</span></td><td class="n">${X.filter(f => f.status === 'reviewed').length}</td><td class="n">${a}/${all}</td><td class="n">${X.filter(f => f.remark).length}</td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="card"><h3 style="margin-top:0">Where course files stand</h3>${sg.map(([k, v]) => `<div class="aarow"><span>${STG[k][0]}</span><div class="aabar"><i style="width:${n ? Math.round(v / n * 100) : 0}%"></i></div><b>${v}</b></div>`).join('')}
        <h3>Items most often missing</h3>${miss.length ? `<ol class="sm aamiss">${miss.map(([t2, a, b]) => `<li>${esc(t2)} <b>${a}/${b}</b></li>`).join('')}</ol>` : '<p class="sm mut">Nothing missing in started files.</p>'}</div></div>
    ${dept || stF ? `<div class="card"><h3 style="margin-top:0">${esc(dept || 'All departments')} · ${L.length} course files</h3>${listTable(L)}</div>` : '<p class="sm mut">Pick a department to see each faculty member’s course files.</p>'}`;
}
export default {
  render(el) {
    if (!T || key !== S.cid + term) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const t = T.find(x => x.id === term), mine = (F || []).filter(f => f.faculty === S.uid), rv = (F || []).filter(f => reviewer() && (seesAA() || f.dept === S.me.dept));
    const TT = []; if (mine.length) TT.push(['mine', `My course files · ${mine.length}`]); if (reviewer()) TT.push(['review', `To review · ${rv.filter(f => f.status === 'submitted').length}`], ['sum', 'Summary']);
    if (!TT.some(x => x[0] === tab)) tab = (TT[0] || [''])[0];
    const f = open && (F || []).find(x => x.id === open);
    el.innerHTML = `<div class="vhead"><div><h1>Academic audit</h1><p class="mut">${t ? `${esc(t.name)} · course file index · as of ${fmt(today(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}` : 'Internal academic audit of every course file, run by IQAC.'}</p></div>
      <div class="acts">${T.length > 1 ? `<select id="aaTermSel" aria-label="Term">${T.map(x => `<option value="${x.id}"${x.id === term ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}${seesAA() ? `<button data-aa="setup">${t ? 'Term settings' : '+ Start an audit term'}</button>${t ? '<button data-aa="newterm">New term</button>' : ''}` : ''}</div></div>
      ${setup ? setupForm(setup === 'edit' ? t : null) : ''}
      ${!t ? empty(seesAA() ? 'Start a term: set the deadline and the course-file index. Course files appear for every teacher by themselves.' : 'IQAC has not started an academic audit yet.') :
        f ? fileView(f) : `${tabs(TT, tab, 'data-aat')}${tab === 'mine' ? listTable(mine, false) : tab === 'review' ? listTable(rv.filter(x => x.status === 'submitted').concat(rv.filter(x => x.status !== 'submitted' && x.status !== 'open'))) : tab === 'sum' ? summary(rv) : empty('No course files for you this term. They come from the subjects assigned to you in Classes & subjects.')}`}`;
  }
};
document.addEventListener('click', async e => {
  if (S.view !== 'acaudit') return;
  const t = e.target.closest('[data-aat]'); if (t) { tab = t.dataset.aat; open = ''; rr(); return; }
  const o = e.target.closest('[data-aao]'); if (o) { open = o.dataset.aao; file = {}; rr(); window.scrollTo({ top: 0 }); return; }
  const dd = e.target.closest('[data-aad]'); if (dd) { dept = dd.dataset.aad; rr(); return; }
  const ff = e.target.closest('[data-aaf]'); if (ff) { try { const d = await getDoc(D('afiles', ff.dataset.aaf)); if (d.exists()) openData(d.data().data, d.data().name); } catch (x) { toast(errMsg(x), true); } return; }
  const rv = e.target.closest('[data-aar]'); if (rv) { const f = F.find(x => x.id === open), [i, v] = rv.dataset.aar.split(':'), rev = { ...(f.rev || {}) }; rev[i] = { ...(rev[i] || {}), ok: v === '1' }; try { await updateDoc(D('cfile', f.id), { rev }); f.rev = rev; rr(); } catch (x) { toast(errMsg(x), true); } return; }
  const b = e.target.closest('[data-aa]'); if (!b) return; const a = b.dataset.aa;
  if (a === 'setup') { setup = T.some(x => x.id === term) ? 'edit' : 'new'; rr(); }
  if (a === 'newterm') { setup = 'new'; rr(); }
  if (a === 'close') { setup = false; rr(); }
  if (a === 'back') { open = ''; rr(); }
  const t0 = T.find(x => x.id === term), I = items(), L = (F || []).filter(f => (!dept || f.dept === dept));
  if (a === 'csv') csv(`academic audit ${t0.name}.csv`, [['Department', 'Faculty', 'Class', 'Subject', 'Items ready', 'Stage', 'Submitted', 'On time / late', 'Items approved', 'Remark'], ...L.map(f => [f.dept, f.facName, f.cls, `${f.sub} ${f.subName}`, `${I.filter((_, i) => isDone(f, i)).length}/${I.length}`, STG[stage(f)][0], f.firstAt ? new Date(f.firstAt).toLocaleDateString('en-IN') : '', timing(f) === 'not' ? 'Not submitted' : timing(f) === 'late' ? 'Late' : 'On time', Object.values(f.rev || {}).filter(r => r && r.ok).length, f.remark || ''])]);
  if (a === 'print') printDoc('Academic audit report', `<h2>Academic audit · ${esc(t0.name)}</h2><p>Deadline ${D0(t0.deadline)} · ${(F || []).length} course files · on time ${(F || []).filter(f => timing(f) === 'ontime').length} · late ${(F || []).filter(f => timing(f) === 'late').length} · not submitted ${(F || []).filter(f => timing(f) === 'not').length}</p>
    <table><thead><tr><th>Department</th><th>Faculty</th><th>Class</th><th>Subject</th><th>Items</th><th>Stage</th><th>Deadline</th><th>Remark</th></tr></thead><tbody>${L.sort((x, y) => (x.dept + x.facName).localeCompare(y.dept + y.facName)).map(f => `<tr><td>${esc(f.dept)}</td><td>${esc(f.facName)}</td><td>${esc(f.cls)}</td><td>${esc(f.sub)} ${esc(f.subName)}</td><td>${I.filter((_, i) => isDone(f, i)).length}/${I.length}</td><td>${STG[stage(f)][0]}</td><td>${timing(f) === 'not' ? 'Not submitted' : timing(f) === 'late' ? 'Late' : 'On time'}</td><td>${esc(f.remark || '')}</td></tr>`).join('')}</tbody></table><div class="sig"><div>IQAC coordinator</div><div>Principal</div></div>`);
});
document.addEventListener('change', async e => {
  if (S.view !== 'acaudit') return;
  if (e.target.id === 'aaTermSel') { term = e.target.value; open = ''; key = ''; rr(); return; }
  if (e.target.id === 'aaDept') { dept = e.target.value; rr(); return; }
  if (e.target.id === 'aaSt') { stF = e.target.value; rr(); return; }
  if (e.target.dataset.aarem !== undefined) { const f = F.find(x => x.id === open), i = e.target.dataset.aarem, rev = { ...(f.rev || {}) }; rev[i] = { ...(rev[i] || {}), rem: e.target.value.trim().slice(0, 200) }; try { await updateDoc(D('cfile', f.id), { rev }); f.rev = rev; } catch (x) { toast(errMsg(x), true); } return; }
  if (e.target.dataset.aafile !== undefined && e.target.files[0]) { try { file[e.target.dataset.aafile] = await prepare(e.target.files[0]); rr(); } catch (x) { toast(x.message, true); } }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'acaudit') return; const f = e.target; if (!['aaTerm', 'aaItems', 'aaRev'].includes(f.id)) return; e.preventDefault();
  const go = (e.submitter || {}).value, btn = e.submitter; if (btn) btn.disabled = true;
  try {
    if (f.id === 'aaTerm') {
      const its = f.items.value.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 40).map(l => { const m = l.match(/\s*\[ERP:([a-z]+)\]\s*$/); return { t: l.replace(/\s*\[ERP:[a-z]+\]\s*$/, '').slice(0, 160), auto: m && AUTO[m[1]] ? m[1] : '' }; });
      const rec = { name: f.name.value.trim(), deadline: f.deadline.value, items: its, active: true, by: S.uid, at: Date.now() };
      if (setup === 'edit') { await updateDoc(D('aterm', term), { name: rec.name, deadline: rec.deadline, items: its }); }
      else { for (const x of T.filter(y => y.active)) await updateDoc(D('aterm', x.id), { active: false }).catch(() => {}); const r = await addDoc(C('aterm'), rec); term = r.id; }
      setup = false; key = ''; toast('Saved. Course files are ready for every teacher.'); rr();
    }
    if (f.id === 'aaItems') {
      const cf = F.find(x => x.id === f.dataset.id), I = items(), its = { ...(cf.items || {}) };
      for (let i = 0; i < I.length; i++) { const d = f['d_' + i], l = f['l_' + i]; const link = l ? l.value.trim() : ''; if (link && safeUrl(link) === '#') { toast('Links must start with https://', true); if (btn) btn.disabled = false; return; }
        const auto = I[i].auto && (found[cf.id] || {})[I[i].auto];
        its[i] = { ...(its[i] || {}), done: !!(auto || (d && d.checked) || link || file[i] || (its[i] || {}).file), link, ...(auto ? { auto: true } : {}), at: Date.now() };
        if (file[i]) { await setDoc(D('afiles', `${cf.id}__${i}`), { ...file[i], cf: cf.id, by: S.uid, at: Date.now() }); its[i].file = file[i].name; } }
      const upd = { items: its, updatedAt: Date.now() };
      if (go === 'submit') { const t0 = T.find(x => x.id === term), now = Date.now(), first = cf.firstAt || now; Object.assign(upd, { status: 'submitted', submittedAt: now, firstAt: first, late: first > endOf(t0.deadline), returned: false }); }
      await updateDoc(D('cfile', cf.id), upd); Object.assign(cf, upd); file = {};
      toast(go === 'submit' ? (upd.late ? 'Submitted (after the deadline). Your HOD and IQAC can review it now.' : 'Submitted on time. Your HOD and IQAC can review it now.') : 'Saved.'); rr();
    }
    if (f.id === 'aaRev') {
      const cf = F.find(x => x.id === f.dataset.id), upd = go === 'rev' ? { status: 'reviewed', reviewedAt: Date.now(), reviewedBy: S.uid, revName: S.me.name, remark: f.remark.value.trim() } : { status: 'open', returned: true, remark: f.remark.value.trim(), reviewedBy: S.uid, revName: S.me.name };
      await updateDoc(D('cfile', cf.id), upd); Object.assign(cf, upd); open = ''; toast(go === 'rev' ? 'Marked reviewed.' : 'Returned to the teacher with your remark.'); rr();
    }
  } catch (x) { toast(errMsg(x), true); }
  if (btn) btn.disabled = false;
});
