// Online tests inside the ERP — question bank (tagged by unit, Bloom level and CO), tests that give every student a
// different random paper, a timer and a tab-switch guard, automatic marking, and marks straight into the result sheet.
// Answers never reach students: the key lives in testkeys/, readable only by teachers.
import { getDocs, getDoc, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, isTeacher, today, fmt } from '../core.js?v=202612112342';
import { has, tabs, pill, empty, csv, rr, confirm2 } from '../money.js?v=202612112342';
import { className, classById, myClasses, mySubjects, studentsOf, examTypes, examName } from '../academics.js?v=202612112342';

export const BLOOM = ['Remember', 'Understand', 'Apply', 'Analyse', 'Evaluate', 'Create'];
let tab = 'tests', bank = null, tests = null, F = { cls: '', sub: '' }, qForm = false, tForm = false, open = '', att = null;
const subsOf = c => (has('exams') ? (c?.subjects || []) : mySubjects(c));
async function load() {
  try {
    const [b, t] = await Promise.all([getDocs(C('qbank')), getDocs(C('tests'))]);
    bank = b.docs.map(d => ({ id: d.id, ...d.data() })); tests = t.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => (y.start || 0) - (x.start || 0));
  } catch (x) { bank = bank || []; tests = tests || []; toast(errMsg(x), true); }
  rr();
}
const when = ms => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const stateOf = t => t.status !== 'live' ? 'Draft' : Date.now() < t.start ? 'Scheduled' : Date.now() <= t.end ? 'Open now' : 'Closed';

export default {
  render(el) {
    if (bank === null) { bank = []; tests = []; load(); }
    const mine = myClasses(); if (!F.cls || !mine.some(c => c.id === F.cls)) F.cls = (mine[0] || {}).id || '';
    const c = classById(F.cls), subs = subsOf(c); if (!subs.some(s => s.code === F.sub)) F.sub = (subs[0] || {}).code || '';
    const t = tests.find(x => x.id === open);
    el.innerHTML = `<div class="vhead"><div><h1>Online tests</h1><p class="mut">Question bank, a different paper for every student, timer, tab-switch guard and automatic marking.</p></div>${tabs([['tests', 'Tests'], ['bank', 'Question bank']], tab, 'data-ott')}</div>
      ${!mine.length ? empty('You have no classes yet.') : `<div class="ctl card"><div><label for="otCls">Class</label><select id="otCls">${mine.map(x => `<option value="${x.id}"${x.id === F.cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
      <div><label for="otSub">Subject</label><select id="otSub">${subs.map(s => `<option value="${esc(s.code)}"${s.code === F.sub ? ' selected' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('')}</select></div></div>
      ${t ? results(t) : tab === 'bank' ? bankView() : testsView()}`}`;
  }
};
function bankView() {
  const qs = bank.filter(q => q.classId === F.cls && q.sub === F.sub);
  return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><p class="mut">${qs.length} questions · ${BLOOM.map(b => `${b} ${qs.filter(q => q.level === b).length}`).filter(x => !/ 0$/.test(x)).join(' · ') || 'none yet'}</p>
    <div class="row"><button data-ot="csvtpl">CSV template</button><label class="btn">Upload CSV<input type="file" accept=".csv" data-otcsv hidden></label><button class="pri" data-ot="q">+ Add question</button></div></div>
    ${qForm ? `<form id="qForm" class="card fgrid"><div class="wide"><label>Question</label><textarea name="q" rows="2" required maxlength="600"></textarea></div>
      ${[0, 1, 2, 3].map(i => `<div><label><input type="radio" name="ans" value="${i}"${i === 0 ? ' checked' : ''}> Option ${'ABCD'[i]} (tick the right one)</label><input name="o${i}" ${i < 2 ? 'required' : ''} maxlength="200"></div>`).join('')}
      <div><label>Marks</label><input name="m" inputmode="numeric" value="1"></div><div><label>Unit</label><input name="unit" maxlength="20"></div><div><label>Bloom level</label><select name="level">${BLOOM.map(b => `<option>${b}</option>`).join('')}</select></div><div><label>CO</label><input name="co" maxlength="10" placeholder="CO1"></div>
      <div class="wide"><button class="pri">Save question</button> <button type="button" data-ot="q">Close</button></div></form>` : ''}
    ${qs.length ? `<ol class="qlist">${qs.map(q => `<li><b>${esc(q.q)}</b><ol type="A">${q.opts.map((o, i) => `<li${i === q.ans ? ' class="ok"' : ''}>${esc(o)}</li>`).join('')}</ol><span class="sm mut">${q.m} mark${q.m > 1 ? 's' : ''}${q.unit ? ' · unit ' + esc(q.unit) : ''} · ${esc(q.level || '')}${q.co ? ' · ' + esc(q.co) : ''}</span> <button class="sm" data-ot="qdel:${q.id}">Remove</button></li>`).join('')}</ol>` : empty('No questions yet for this subject. Add them one by one or upload a CSV.')}`;
}
function testsView() {
  const ts = tests.filter(t => t.classId === F.cls && t.sub === F.sub), pool = bank.filter(q => q.classId === F.cls && q.sub === F.sub);
  const now = new Date(Date.now() + 36e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><p class="mut">${ts.length} tests · ${pool.length} questions in the bank</p><button class="pri" data-ot="t">+ New test</button></div>
    ${tForm ? `<form id="tForm" class="card fgrid"><div class="wide"><label>Title</label><input name="title" required maxlength="80" placeholder="e.g. Unit 2 quiz"></div>
      <div><label>Opens</label><input name="start" type="datetime-local" required value="${now}"></div><div><label>Closes</label><input name="end" type="datetime-local" required></div>
      <div><label>Time allowed (minutes)</label><input name="dur" inputmode="numeric" value="20"></div><div><label>Questions per student</label><input name="n" inputmode="numeric" value="${Math.min(10, pool.length) || 10}"><span class="sm mut">From ${pool.length} in the bank; each student gets a different random set.</span></div>
      <div><label>Unit (optional)</label><input name="unit" maxlength="20" placeholder="All units"></div><div><label>Marks go to</label><select name="exam"><option value="">Don’t copy to marks</option>${examTypes().map(t => `<option value="${esc(t.code)}">${esc(t.name)}</option>`).join('')}</select></div>
      <div class="wide"><label class="chk"><input type="checkbox" name="show" checked> Show students their score as soon as they submit</label></div><div class="wide"><button class="pri">Create and open on time</button> <button type="button" data-ot="t">Close</button></div></form>` : ''}
    ${ts.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Test</th><th>When</th><th>Paper</th><th>Status</th><th></th></tr></thead><tbody>${ts.map(t => `<tr><td><b>${esc(t.title)}</b>${t.exam ? `<span class="sm mut" style="display:block">→ ${esc(examName(t.exam))}</span>` : ''}</td><td>${when(t.start)} – ${when(t.end)}</td><td>${t.n} of ${t.qs.length} questions · ${t.dur} min</td><td>${pill(stateOf(t), stateOf(t) === 'Open now' ? 'tl' : stateOf(t) === 'Closed' ? '' : 'wip')}</td>
      <td><div class="acts"><button data-ot="open:${t.id}">Results</button>${stateOf(t) === 'Draft' ? `<button data-ot="live:${t.id}">Publish</button>` : ''}<button data-ot="del:${t.id}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>` : empty('No tests yet.')}`;
}
function results(t) {
  if (att === null) { att = []; getDocs(query(C('attempts'), where('test', '==', t.id))).then(async sn => { att = sn.docs.map(d => ({ id: d.id, ...d.data() })); await grade(t); rr(); }).catch(x => toast(errMsg(x), true)); }
  const sub = att.filter(a => a.submittedAt), avg = sub.length ? Math.round(sub.reduce((s, a) => s + (a.score || 0), 0) / sub.length * 10) / 10 : 0;
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><button class="link" data-ot="open:">← All tests</button><h2 style="margin:4px 0">${esc(t.title)}</h2><p class="sm mut">${when(t.start)} – ${when(t.end)} · ${t.n} questions · ${t.dur} min · ${pill(stateOf(t))}</p></div>
    <div class="row"><button data-ot="rcsv:${t.id}">Results (CSV)</button>${t.exam ? `<button class="pri" data-ot="tomarks:${t.id}">Copy to ${esc(examName(t.exam))}</button>` : ''}</div></div>
    <div class="kpis k4"><div><span class="mut sm">Submitted</span><b>${sub.length}</b></div><div><span class="mut sm">Still writing</span><b>${att.length - sub.length}</b></div><div><span class="mut sm">Average</span><b>${avg} / ${t.max || '—'}</b></div><div><span class="mut sm">Left the tab</span><b>${att.filter(a => (a.switches || 0) > 2).length} students 3+ times</b></div></div>
    <table class="mini"><thead><tr><th>Roll</th><th>Name</th><th>Status</th><th class="r">Score</th><th class="r">Tab switches</th></tr></thead><tbody>${att.sort((a, b) => String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true })).map(a => `<tr><td>${esc(a.roll)}</td><td>${esc(a.name)}</td><td>${a.submittedAt ? 'Submitted ' + when(a.submittedAt) : 'Writing'}</td><td class="r">${a.graded ? a.score + ' / ' + a.max : '—'}</td><td class="r">${(a.switches || 0) > 2 ? `<b class="bad">${a.switches}</b>` : a.switches || 0}</td></tr>`).join('') || '<tr><td colspan="5">Nobody has started yet.</td></tr>'}</tbody></table></div>`;
}
// Mark every submitted, unmarked attempt with the key.
async function grade(t) {
  const k = await getDoc(D('testkeys', t.id)); if (!k.exists()) return; const key = k.data().ans || [];
  for (const a of att.filter(a => a.submittedAt && !a.graded)) {
    let s = 0, m = 0; for (const i of a.pick || []) { m += t.qs[i].m || 1; if ((a.ans || {})[i] === key[i]) s += t.qs[i].m || 1; }
    try { await updateDoc(D('attempts', a.id), { score: s, max: m, graded: true }); Object.assign(a, { score: s, max: m, graded: true }); } catch (_) {}
  }
}

document.addEventListener('change', async e => {
  if (S.view !== 'tests') return;
  if (e.target.id === 'otCls') { F.cls = e.target.value; open = ''; rr(); } if (e.target.id === 'otSub') { F.sub = e.target.value; open = ''; rr(); }
  const f = e.target.closest('input[data-otcsv]');
  if (f && f.files[0]) {
    try {
      const lines = (await f.files[0].text()).split(/\r?\n/).filter(Boolean).slice(1), bt = writeBatch(db); let n = 0;
      for (const l of lines) { const c = []; let q = false, v = ''; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { c.push(v); v = ''; } else v += ch; } c.push(v);
        const [qq, a, b, cc, d, ans, m, unit, level, co] = c.map(x => x.trim()); if (!qq || !a || !b) continue; const opts = [a, b, cc, d].filter(Boolean), ai = 'ABCD'.indexOf((ans || 'A').toUpperCase()[0]);
        bt.set(D('qbank', 'q' + Date.now().toString(36) + n), { classId: F.cls, sub: F.sub, q: qq, opts, ans: Math.max(0, Math.min(opts.length - 1, ai)), m: Math.max(1, parseFloat(m) || 1), unit: unit || '', level: BLOOM.includes(level) ? level : 'Remember', co: co || '', by: S.uid, at: Date.now() }); n++; }
      await bt.commit(); toast(`${n} questions added.`); load();
    } catch (x) { toast(errMsg(x), true); }
  }
});
document.addEventListener('click', async e => {
  if (S.view !== 'tests') return;
  const tb = e.target.closest('[data-ott]'); if (tb) { tab = tb.dataset.ott; open = ''; rr(); return; }
  const b = e.target.closest('button[data-ot]'); if (!b) return; const [a, x] = b.dataset.ot.split(':'), t = tests.find(z => z.id === x);
  try {
    if (a === 'q') { qForm = !qForm; rr(); } if (a === 't') { tForm = !tForm; rr(); }
    if (a === 'open') { open = x || ''; att = null; rr(); }
    if (a === 'qdel') { if (!confirm2(b, 'Tap again')) return; await deleteDoc(D('qbank', x)); load(); }
    if (a === 'del') { if (!confirm2(b, 'Tap again to delete')) return; await deleteDoc(D('tests', x)); await deleteDoc(D('testkeys', x)); load(); }
    if (a === 'live') { await updateDoc(D('tests', x), { status: 'live' }); toast('Published. Students see it when it opens.'); load(); }
    if (a === 'csvtpl') csv('question-bank-template.csv', [['question', 'option A', 'option B', 'option C', 'option D', 'answer (A-D)', 'marks', 'unit', 'Bloom level', 'CO'], ['What is the accounting equation?', 'Assets = Liabilities + Capital', 'Assets = Capital − Liabilities', 'Capital = Assets + Liabilities', 'None', 'A', '1', '1', 'Remember', 'CO1']]);
    if (a === 'rcsv') csv(`test-${t.title}.csv`, [['Roll', 'Name', 'Score', 'Out of', 'Tab switches', 'Submitted'], ...att.map(a => [a.roll, a.name, a.score ?? '', a.max ?? '', a.switches || 0, a.submittedAt ? new Date(a.submittedAt).toLocaleString('en-IN') : 'No'])]);
    if (a === 'tomarks') {
      const c = classById(t.classId), id = `${t.classId}_s${c?.sem || 0}`, sn = await getDoc(D('exams', id)), E = sn.exists() ? sn.data() : { classId: t.classId, sem: c?.sem || 0, m: {}, max: {} };
      const m = { ...(E.m || {}) }; m[t.exam] = { ...(m[t.exam] || {}), [t.sub]: { ...((m[t.exam] || {})[t.sub] || {}) } }; let n = 0, mx = 0;
      for (const a2 of att.filter(z => z.graded)) { m[t.exam][t.sub][a2.sid] = a2.score; mx = Math.max(mx, a2.max); n++; }
      const max = { ...(E.max || {}) }; max[t.exam] = { ...(max[t.exam] || {}), [t.sub]: mx || t.max || 10 };
      await setDoc(D('exams', id), { ...E, m, max }); toast(`${n} scores copied to ${examName(t.exam)}.`);
    }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'tests') return; const f = e.target;
  try {
    if (f.id === 'qForm') { e.preventDefault(); const opts = [0, 1, 2, 3].map(i => f['o' + i].value.trim()), ans = +f.querySelector('[name=ans]:checked').value; if (!opts[ans]) { toast('The ticked option is empty.', true); return; }
      const keep = opts.map((o, i) => [o, i]).filter(([o]) => o); await addDoc(C('qbank'), { classId: F.cls, sub: F.sub, q: f.q.value.trim(), opts: keep.map(x => x[0]), ans: keep.findIndex(x => x[1] === ans), m: Math.max(1, parseFloat(f.m.value) || 1), unit: f.unit.value.trim(), level: f.level.value, co: f.co.value.trim(), by: S.uid, at: Date.now() });
      f.reset(); toast('Question saved.'); load(); }
    if (f.id === 'tForm') {
      e.preventDefault(); const pool = bank.filter(q => q.classId === F.cls && q.sub === F.sub && (!f.unit.value.trim() || q.unit === f.unit.value.trim()));
      const n = Math.min(pool.length, Math.max(1, parseInt(f.n.value) || 10)), start = new Date(f.start.value).getTime(), end = new Date(f.end.value).getTime();
      if (!pool.length) { toast('No questions in the bank for this subject' + (f.unit.value ? ' and unit' : '') + '.', true); return; }
      if (!(end > start)) { toast('Closing time must be after opening time.', true); return; }
      const qs = pool.map(q => ({ q: q.q, opts: q.opts, m: q.m || 1 })), max = Math.round(qs.reduce((s, q) => s + q.m, 0) / qs.length * n);
      const r = await addDoc(C('tests'), { title: f.title.value.trim(), classId: F.cls, sub: F.sub, start, end, dur: Math.max(1, parseInt(f.dur.value) || 20), n, qs, max, exam: f.exam.value, show: f.show.checked, status: 'live', by: S.uid, at: Date.now() });
      await setDoc(D('testkeys', r.id), { ans: pool.map(q => q.ans) }); tForm = false; toast('Test created. Students in the class see it when it opens.'); load();
    }
  } catch (x) { toast(errMsg(x), true); }
});

/* ---------- the student side (used by the student portal) ---------- */
let sAttempt = null, sTest = null, timerT = 0;
const rnd = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const seedOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h || 1; };
export async function studentTests() {
  const sn = await getDocs(query(C('tests'), where('classId', '==', S.me.classId), where('status', '==', 'live')));
  const ts = sn.docs.map(d => ({ id: d.id, ...d.data() })), mine = {};
  for (const t of ts) { try { const a = await getDoc(D('attempts', t.id + '_' + S.uid)); if (a.exists()) mine[t.id] = a.data(); } catch (_) {} }
  return { ts: ts.sort((a, b) => b.start - a.start), mine };
}
export function testsListHtml({ ts, mine }) {
  if (!ts.length) return empty('No online tests for your class right now.');
  return `<div class="scroll"><table class="staff stack"><thead><tr><th>Test</th><th>Subject</th><th>When</th><th>Status</th><th></th></tr></thead><tbody>${ts.map(t => { const a = mine[t.id], st = stateOf(t);
    return `<tr><td><b>${esc(t.title)}</b><span class="sm mut" style="display:block">${t.n} questions · ${t.dur} min</span></td><td>${esc(t.sub)}</td><td>${when(t.start)} – ${when(t.end)}</td><td>${a && a.submittedAt ? (a.graded && t.show ? `<b>${a.score} / ${a.max}</b>` : pill('Submitted', 'tl')) : pill(st)}</td>
      <td>${!a?.submittedAt && st === 'Open now' ? `<button class="pri" data-st="start:${t.id}">${a ? 'Continue' : 'Start'}</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
}
export async function startTest(t) {
  const ref = D('attempts', t.id + '_' + S.uid); let a = null;
  try { const s = await getDoc(ref); a = s.exists() ? s.data() : null; } catch (_) {}
  if (!a) {
    const r = rnd(seedOf(S.uid + t.id)), idx = t.qs.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    a = { test: t.id, uid: S.uid, sid: S.me.sid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, pick: idx.slice(0, t.n), ans: {}, startedAt: Date.now(), submittedAt: 0, switches: 0 };
    await setDoc(ref, a);
  }
  sAttempt = a; sTest = t; return a;
}
export function paperHtml() {
  const t = sTest, a = sAttempt, endAt = Math.min(t.end, a.startedAt + t.dur * 60000);
  clearInterval(timerT); timerT = setInterval(() => { const el = document.getElementById('tLeft'); if (!el) { clearInterval(timerT); return; } const s = Math.max(0, Math.round((endAt - Date.now()) / 1000)); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('bad', s < 60); if (!s) { clearInterval(timerT); submitTest(true); } }, 1000);
  return `<form id="paper" class="card paper"><div class="row ptop" style="justify-content:space-between"><div><h2 style="margin:0">${esc(t.title)}</h2><p class="sm mut">${esc(t.sub)} · ${a.pick.length} questions · answers save as you go</p></div><b id="tLeft" class="tleft">—</b></div>
    <p class="sm warnline">Stay on this page. Leaving it is counted and your teacher sees it${a.switches ? ` (so far: ${a.switches})` : ''}.</p>
    <ol class="pq">${a.pick.map(i => { const q = t.qs[i]; return `<li><b>${esc(q.q)}</b> <span class="sm mut">(${q.m} mark${q.m > 1 ? 's' : ''})</span>${q.opts.map((o, j) => `<label class="popt"><input type="radio" name="q${i}" value="${j}"${a.ans[i] === j ? ' checked' : ''}> ${esc(o)}</label>`).join('')}</li>`; }).join('')}</ol>
    <div class="save"><button class="pri">Submit test</button><span class="sm mut">${Object.keys(a.ans).length} of ${a.pick.length} answered</span></div></form>`;
}
export async function saveAnswer(i, j) { if (!sAttempt || sAttempt.submittedAt) return; sAttempt.ans[i] = j; try { await updateDoc(D('attempts', sTest.id + '_' + S.uid), { ans: sAttempt.ans }); } catch (_) {} }
export async function tabLeft() { if (!sAttempt || sAttempt.submittedAt) return; if (Date.now() - (window.__tl || 0) < 2000) return; window.__tl = Date.now(); sAttempt.switches = (sAttempt.switches || 0) + 1; try { await updateDoc(D('attempts', sTest.id + '_' + S.uid), { switches: sAttempt.switches }); } catch (_) {} toast(`You left the test page (${sAttempt.switches}). Your teacher can see this.`, true); }
export async function submitTest(auto) {
  if (!sAttempt || sAttempt.submittedAt) return; clearInterval(timerT);
  sAttempt.submittedAt = Date.now(); await updateDoc(D('attempts', sTest.id + '_' + S.uid), { ans: sAttempt.ans, submittedAt: sAttempt.submittedAt });
  toast(auto ? 'Time is up. Your answers were submitted.' : 'Submitted. Well done!'); const done = sTest; sAttempt = null; sTest = null; return done;
}
export const inTest = () => !!sAttempt;
