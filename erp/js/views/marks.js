// Marks & exams — enter marks per exam and subject; see the class result sheet with grades.
import { setDoc, getDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, esc, toast, errMsg, setting } from '../core.js?v=202612261426';
import { db as DB2 } from '../core.js?v=202612261426';
import { psumMarks } from './parents.js?v=202612261426';
import { printDoc } from '../money.js?v=202612261426';
import { className, classById, myClasses, mySubjects, studentsOf, examTypes, examName, pct, grade, bar } from '../academics.js?v=202612261426';

const F = { cls: '', exam: '', sub: '', tab: 'enter', ms: '*' };
let roll = [], ex = null, loaded = '', dirty = false, draft = {};
const docId = () => { const c = classById(F.cls); return `${F.cls}_s${c ? c.sem : 0}`; };
async function load() {
  if (!F.cls) return;
  try { roll = await studentsOf(F.cls); const sn = await getDoc(D('exams', docId())); ex = sn.exists() ? sn.data() : null; } catch (x) { toast(errMsg(x), true); }
  loaded = F.cls; draft = {}; dirty = false; window.__erpRender && window.__erpRender();
}
const maxOf = (e, s) => (ex && ex.max && ex.max[e] && ex.max[e][s]) || (examTypes().find(x => x.code === e) || {}).max || 100;
const scoreOf = (e, s, sid) => ex && ex.m && ex.m[e] && ex.m[e][s] ? ex.m[e][s][sid] : undefined;
export default {
  keep: () => dirty,
  render(el) {
    const mine = myClasses();
    if (!F.cls || !mine.some(c => c.id === F.cls)) F.cls = (mine[0] || {}).id || '';
    const c = classById(F.cls), subs = mySubjects(c), types = examTypes();
    if (!subs.some(s => s.code === F.sub)) F.sub = (subs[0] || {}).code || '';
    if (!types.some(t => t.code === F.exam)) F.exam = (types[0] || {}).code || '';
    if (F.cls && loaded !== F.cls) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    const mx = maxOf(F.exam, F.sub);
    el.innerHTML = `<div class="vhead"><div><h1>Marks & exams</h1><p class="mut">${c ? esc(className(c)) + ' · Semester ' + c.sem : ''}</p></div>
      <div class="tabs">${[['enter', 'Enter marks'], ['result', 'Result sheet'], ['sheet', 'Marksheets']].map(([k, t]) => `<button data-mtab="${k}" aria-selected="${F.tab === k}">${t}</button>`).join('')}</div></div>
    ${!mine.length ? '<p class="card">You have no classes yet.</p>' : `
    <div class="ctl card"><div><label for="mkCls">Class</label><select id="mkCls">${mine.map(x => `<option value="${x.id}"${x.id === F.cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
      ${F.tab === 'enter' ? `<div><label for="mkExam">Exam</label><select id="mkExam">${types.map(t => `<option value="${esc(t.code)}"${t.code === F.exam ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
      <div><label for="mkSub">Subject</label><select id="mkSub">${subs.map(s => `<option value="${esc(s.code)}"${s.code === F.sub ? ' selected' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('')}</select></div>
      <div style="flex:0 1 130px"><label for="mkMax">Out of</label><input id="mkMax" type="number" min="1" max="500" value="${mx}"></div>` : ''}</div>
    ${!roll.length ? '<p class="card mut">No students in this class yet.</p>' : F.tab === 'enter' ? enter(mx) : F.tab === 'sheet' ? sheets(c) : result(c)}`}`;
  }
};
function enter(mx) {
  if (!F.sub) return '<p class="card mut">No subjects assigned to you in this class.</p>';
  const vals = roll.map(s => { const v = draft[s.id] !== undefined ? draft[s.id] : scoreOf(F.exam, F.sub, s.id); return { s, v: v === undefined ? '' : v }; });
  const nums = vals.map(x => +x.v).filter((v, i) => vals[i].v !== '' && vals[i].v !== 'AB' && !isNaN(v));
  const avg = nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length * 10) / 10 : 0;
  return `<div class="dgrid"><div class="card"><div class="row" style="justify-content:space-between"><h2>${esc(examName(F.exam))} · ${esc(F.sub)}</h2><span class="sm mut">Type a mark, or AB for absent. Use Tab / Enter to move down.</span></div>
    <div class="mgrid">${vals.map(({ s, v }, i) => `<label class="mrow"><span><b>${esc(s.roll)}</b> ${esc(s.name)}</span><input data-mk="${s.id}" data-i="${i}" value="${esc(v)}" inputmode="decimal" maxlength="5" aria-label="Marks for ${esc(s.name)}" class="${v !== '' && v !== 'AB' && (+v > mx || +v < 0 || isNaN(+v)) ? 'bad' : ''}"><small>/ ${mx}</small></label>`).join('')}</div>
    <div class="save"><button class="pri big" id="mkSave">Save marks</button><span class="sm" id="mkMsg">${dirty ? 'Unsaved changes' : ''}</span></div></div>
    <aside class="stk"><div class="card"><span class="sm mut">Class average</span><div class="big">${avg}<small> / ${mx}</small></div><p class="sm">${nums.length} of ${roll.length} entered · highest ${nums.length ? Math.max(...nums) : '—'} · lowest ${nums.length ? Math.min(...nums) : '—'}</p></div>
    <div class="card tip"><b>Tip</b><p class="sm">Marks save for the whole class at once. Reports for parents pick them up straight away.</p></div></aside></div>`;
}
function result(c) {
  const types = examTypes(), subs = c.subjects || [];
  const rows = roll.map(s => { let got = 0, max = 0; const per = subs.map(sub => { let g = 0, m = 0; for (const t of types) { const v = scoreOf(t.code, sub.code, s.id); if (v !== undefined && v !== '') { m += +maxOf(t.code, sub.code); g += v === 'AB' ? 0 : +v || 0; } } got += g; max += m; return m ? pct(g, m) : null; }); const p = pct(got, max); return { s, per, p, has: max > 0 }; });
  const ranked = rows.filter(r => r.has).sort((a, b) => b.p - a.p);
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>Result sheet · Semester ${c.sem}</h2><button id="mkPrint">Print</button></div>
  <p class="sm mut">Percentage across all exams entered so far. Grades: ${['O 90+', 'A+ 80+', 'A 70+', 'B+ 60+', 'B 50+', 'C 40+', 'F below 40'].join(' · ')}</p>
  <div class="scroll"><table class="res"><thead><tr><th>Rank</th><th>Roll</th><th>Name</th>${subs.map(s => `<th class="n">${esc(s.code)}</th>`).join('')}<th class="n">Overall</th><th>Grade</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${r.has ? ranked.indexOf(r) + 1 : '—'}</td><td>${esc(r.s.roll)}</td><td>${esc(r.s.name)}</td>${r.per.map(p => `<td class="n${p !== null && p < 40 ? ' low' : ''}">${p === null ? '—' : p + '%'}</td>`).join('')}<td class="n"><b>${r.has ? r.p + '%' : '—'}</b></td><td>${r.has ? `<span class="tag ${grade(r.p)[1] === 'F' ? 'cl' : grade(r.p)[0] >= 70 ? 'tl' : ''}">${grade(r.p)[1]}</span>` : ''}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}
// Marksheets: one statement of marks per student, for one exam or the whole semester.
function sheetData(c) {
  const types = F.ms === '*' ? examTypes() : examTypes().filter(t => t.code === F.ms), subs = c.subjects || [];
  const rows = roll.map(s => {
    let got = 0, max = 0, fails = 0, any = false;
    const per = subs.map(sub => { let g = 0, m = 0, ab = false, has = false; for (const t of types) { const v = scoreOf(t.code, sub.code, s.id); if (v !== undefined && v !== '') { has = true; m += +maxOf(t.code, sub.code); if (v === 'AB') ab = true; else g += +v || 0; } }
      if (has) { any = true; got += g; max += m; } const p = m ? pct(g, m) : null; if (p !== null && p < 40) fails++; return { sub, g, m, p, ab, has }; });
    return { s, per, got, max, p: pct(got, max), fails, any };
  });
  const ranked = rows.filter(r => r.any).sort((a, b) => b.p - a.p); rows.forEach(r => { r.rank = r.any ? ranked.indexOf(r) + 1 : 0; });
  return { rows, types };
}
function sheetHtml(c, r, types) {
  const org = setting('orgName') || '', ex = F.ms === '*' ? `Semester ${c.sem} · all exams` : (types[0] || {}).name || F.ms, code = (r.s.id.slice(-4) + (c.sem || '') + r.got).toUpperCase();
  return `<div style="font-family:Georgia,'Times New Roman',serif;color:#000;border:3px double #12205A;padding:26px 30px;min-height:960px;box-sizing:border-box;break-after:page;position:relative">
    <div style="text-align:center;border-bottom:2px solid #12205A;padding-bottom:10px">${S.college && S.college.logo ? `<img src="${esc(S.college.logo)}" alt="" style="height:56px">` : ''}<div style="font-size:22px;font-weight:700;color:#12205A">${esc(org)}</div><div style="font-size:15px;letter-spacing:.06em;margin-top:4px">STATEMENT OF MARKS</div><div style="font-size:14px;margin-top:2px">${esc(ex)} · Academic year ${esc(c.ay || setting('academicYear') || '')}</div></div>
    <table style="width:100%;margin:14px 0;font-size:14px"><tr><td><b>Name:</b> ${esc(r.s.name)}</td><td><b>Roll no.:</b> ${esc(r.s.roll || '')}</td></tr><tr><td><b>Class:</b> ${esc(className(c))}</td><td><b>PRN / ID:</b> ${esc(r.s.prn || r.s.loginId || '')}</td></tr></table>
    <table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#EEF2FB">${['Code', 'Subject', 'Max.', 'Obtained', '%', 'Grade', 'Result'].map(h => `<th style="border:1px solid #12205A;padding:7px;text-align:left">${h}</th>`).join('')}</tr></thead><tbody>
    ${r.per.map(x => `<tr><td style="border:1px solid #12205A;padding:7px">${esc(x.sub.code)}</td><td style="border:1px solid #12205A;padding:7px">${esc(x.sub.name || '')}</td><td style="border:1px solid #12205A;padding:7px">${x.has ? x.m : '—'}</td><td style="border:1px solid #12205A;padding:7px"><b>${x.has ? (x.ab && !x.g ? 'AB' : x.g) : '—'}</b></td><td style="border:1px solid #12205A;padding:7px">${x.p === null ? '—' : x.p}</td><td style="border:1px solid #12205A;padding:7px">${x.p === null ? '—' : grade(x.p)[1]}</td><td style="border:1px solid #12205A;padding:7px">${x.p === null ? '—' : x.p >= 40 ? 'Pass' : 'Fail'}</td></tr>`).join('')}
    <tr style="background:#EEF2FB;font-weight:700"><td colspan="2" style="border:1px solid #12205A;padding:7px">Total</td><td style="border:1px solid #12205A;padding:7px">${r.max}</td><td style="border:1px solid #12205A;padding:7px">${r.got}</td><td style="border:1px solid #12205A;padding:7px">${r.p}</td><td style="border:1px solid #12205A;padding:7px">${r.any ? grade(r.p)[1] : '—'}</td><td style="border:1px solid #12205A;padding:7px">${!r.any ? '—' : r.fails ? 'Fail (' + r.fails + ')' : 'Pass'}</td></tr></tbody></table>
    <table style="width:100%;margin-top:14px;font-size:14px"><tr><td><b>Result:</b> ${!r.any ? 'Not declared' : r.fails ? `Fail in ${r.fails} subject${r.fails > 1 ? 's' : ''}` : `Pass · ${grade(r.p)[2]}`}</td><td><b>Class rank:</b> ${r.rank || '—'} of ${roll.length}</td><td><b>Date:</b> ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td></tr></table>
    <p style="font-size:11px;color:#444;margin-top:10px">Grades: O 90+ · A+ 80+ · A 70+ · B+ 60+ · B 50+ · C 40+ · F below 40. Pass mark 40% in each subject. Verification code ${esc(code)}.</p>
    <div style="position:absolute;left:30px;right:30px;bottom:30px;display:flex;justify-content:space-between;font-size:13px;text-align:center">${['Class teacher', 'Controller of Examinations', 'Principal'].map(x => `<div style="border-top:1px solid #000;padding-top:6px;width:30%">${x}</div>`).join('')}</div></div>`;
}
function sheets(c) {
  const { rows, types } = sheetData(c), ok = rows.filter(r => r.any);
  return `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">Marksheets · ${esc(className(c))}</h2><div class="row"><select id="mkMs" aria-label="Which exam">${[['*', 'Whole semester (all exams)'], ...examTypes().map(t => [t.code, t.name])].map(([k, l]) => `<option value="${esc(k)}"${F.ms === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="pri" id="mkSheets"${ok.length ? '' : ' disabled'}>Print all ${ok.length} marksheets</button></div></div>
    <p class="sm mut">One statement of marks per student with subject-wise marks, grade, pass or fail, class rank, a verification code and signature lines. Marks from the exam cell’s question-wise evaluation are included automatically.</p>
    <div class="scroll"><table class="res"><thead><tr><th>Roll</th><th>Name</th><th class="n">Total</th><th class="n">%</th><th>Grade</th><th>Result</th><th>Rank</th><th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td>${esc(r.s.roll || '')}</td><td>${esc(r.s.name)}</td><td class="n">${r.any ? r.got + ' / ' + r.max : '—'}</td><td class="n">${r.any ? r.p : '—'}</td><td>${r.any ? grade(r.p)[1] : '—'}</td><td>${!r.any ? '<span class="mut">No marks</span>' : r.fails ? `<span class="tag cl">Fail (${r.fails})</span>` : '<span class="tag tl">Pass</span>'}</td><td>${r.rank || '—'}</td><td>${r.any ? `<button class="link" data-mks="${i}">Print</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
}
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('change', e => {
  if (S.view !== 'marks') return;
  if (e.target.id === 'mkCls') { F.cls = e.target.value; loaded = ''; rr(); }
  if (e.target.id === 'mkExam') { F.exam = e.target.value; draft = {}; dirty = false; rr(); }
  if (e.target.id === 'mkSub') { F.sub = e.target.value; draft = {}; dirty = false; rr(); }
  if (e.target.id === 'mkMax') { dirty = true; }
  if (e.target.id === 'mkMs') { F.ms = e.target.value; rr(); }
});
document.addEventListener('input', e => { if (S.view === 'marks' && e.target.dataset.mk) { const v = e.target.value.trim().toUpperCase(); draft[e.target.dataset.mk] = v; dirty = true; const mx = +document.getElementById('mkMax').value || 100; e.target.classList.toggle('bad', v !== '' && v !== 'AB' && (isNaN(+v) || +v < 0 || +v > mx)); const m = document.getElementById('mkMsg'); if (m) m.textContent = 'Unsaved changes'; } });
document.addEventListener('keydown', e => { if (S.view === 'marks' && e.target.dataset.mk && e.key === 'Enter') { e.preventDefault(); const n = document.querySelector(`[data-mk][data-i="${+e.target.dataset.i + 1}"]`); n ? n.focus() : document.getElementById('mkSave').focus(); } });
document.addEventListener('click', async e => {
  if (S.view !== 'marks') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mtab) { F.tab = b.dataset.mtab; rr(); return; }
  if (b.id === 'mkPrint') { window.print(); return; }
  if (b.id === 'mkSheets' || b.dataset.mks !== undefined) { const c = classById(F.cls), { rows, types } = sheetData(c), L = b.id === 'mkSheets' ? rows.filter(r => r.any) : [rows[+b.dataset.mks]]; printDoc(`Marksheets · ${className(c)}`, L.map(r => sheetHtml(c, r, types)).join('')); return; }
  if (b.id === 'mkSave') {
    const mx = +document.getElementById('mkMax').value || 100, scores = {};
    for (const s of roll) { const v = draft[s.id] !== undefined ? draft[s.id] : scoreOf(F.exam, F.sub, s.id); if (v === undefined || v === '') continue; if (v === 'AB') { scores[s.id] = 'AB'; continue; } const n = +v; if (isNaN(n) || n < 0 || n > mx) { toast(`Check ${s.name}'s mark (${v}): it must be 0–${mx} or AB.`, true); return; } scores[s.id] = n; }
    const c = classById(F.cls); b.disabled = true;
    try {
      await setDoc(D('exams', docId()), { classId: F.cls, sem: c.sem, max: { [F.exam]: { [F.sub]: mx } }, m: { [F.exam]: { [F.sub]: scores } }, updatedAt: Date.now() }, { merge: true });
      try { const pb = writeBatch(DB2); psumMarks(pb, c.sem, F.exam, F.sub, scores, mx); await pb.commit(); } catch (_) {}
      ex = ex || { m: {}, max: {} }; ex.m = ex.m || {}; ex.m[F.exam] = { ...(ex.m[F.exam] || {}), [F.sub]: scores }; ex.max = ex.max || {}; ex.max[F.exam] = { ...(ex.max[F.exam] || {}), [F.sub]: mx };
      draft = {}; dirty = false; toast(`Saved ${Object.keys(scores).length} marks.`); rr();
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  }
});
