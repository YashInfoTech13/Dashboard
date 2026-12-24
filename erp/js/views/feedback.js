// Student feedback on teaching — the HOD / Principal opens a short form for a class; students rate each subject's
// teacher from their own login (names are never shown); results show per teacher and question, and teachers see
// their own summary once it is shared. Ready for NAAC (student satisfaction, criterion 2).
import { getDocs, getDoc, addDoc, setDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, isLead, setting, virtual } from '../core.js?v=202612240736';
import { tabs, pill, empty, csv, rr } from '../money.js?v=202612240736';
import { className, classById, studentsOf } from '../academics.js?v=202612240736';

export const QS = ['Explains concepts clearly', 'Completes the syllabus on time', 'Encourages questions and discussion', 'Uses examples, ICT and real cases', 'Is fair in internal assessment', 'Is available for help outside class'];
let tab = '', forms = null, sel = '', resp = {}, sums = null, mk = false;
async function load() {
  try {
    if (isLead(S.me) || virtual()) forms = (await getDocs(C('fbforms'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at); else forms = [];
    sums = (await getDocs(C('fbsum'))).docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (x) { forms = forms || []; sums = sums || []; toast(errMsg(x), true); }
  rr();
}
const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length * 100) / 100 : 0;
// rows: [{ code, name, fac, facName, q: [avg per question], all, n }]
function summarise(f, list) {
  return (f.subs || []).map(s => { const rs = list.map(r => (r.r || {})[s.code]).filter(Boolean); const q = QS.map((_, i) => avg(rs.map(x => +x[i]).filter(Boolean))); return { ...s, q, all: avg(q.filter(Boolean)), n: rs.length }; });
}
const bar5 = v => `<span class="mbar${v && v < 3 ? ' warn' : ''}" style="width:90px;display:inline-block;vertical-align:middle"><i style="width:${v / 5 * 100}%"></i></span> <b>${v ? v.toFixed(2) : '—'}</b>`;

export default {
  render(el) {
    if (forms === null) { forms = []; sums = []; load(); }
    const T = []; if (isLead(S.me) || virtual()) T.push(['forms', 'Feedback forms']); if (!virtual()) T.push(['mine', 'My feedback']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    const f = forms.find(x => x.id === sel);
    el.innerHTML = `<div class="vhead"><div><h1>Student feedback</h1><p class="mut">Students rate each teacher anonymously from their own login. Results by teacher and question, ready for NAAC.</p></div>${tab === 'forms' ? '<button class="pri" data-fb="new">+ New feedback form</button>' : ''}</div>${tabs(T, tab, 'data-fbt')}
      ${mk ? newForm() : ''}${tab === 'mine' ? mineView() : f ? results(f) : formsList()}`;
  }
};
function newForm() {
  return `<form id="fbNew" class="card fgrid"><div class="wide"><label>Title</label><input name="title" required maxlength="80" value="Teaching feedback · ${esc(setting('academicYear'))}"></div>
    <div class="wide"><label>Classes</label><select name="cls" multiple size="5" required>${S.classes.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select><span class="sm mut">One form per class; each subject’s teacher is rated on ${QS.length} short questions (1–5) plus an optional comment.</span></div>
    <div class="wide"><button class="pri">Open for students</button> <button type="button" data-fb="new">Cancel</button></div></form>`;
}
function formsList() {
  return forms.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Form</th><th>Class</th><th>Status</th><th></th></tr></thead><tbody>${forms.map(f => `<tr><td><b>${esc(f.title)}</b></td><td>${esc(className(classById(f.classId)))}</td><td>${f.open ? pill('Open to students', 'tl') : pill('Closed')}${f.shared ? ' ' + pill('Shared with teachers') : ''}</td>
    <td><div class="acts"><button data-fb="open:${f.id}">Results</button><button data-fb="tog:${f.id}">${f.open ? 'Close' : 'Reopen'}</button></div></td></tr>`).join('')}</tbody></table></div>` : empty('No feedback forms yet. Open one for a class and students see it in their login.');
}
function results(f) {
  if (!resp[f.id]) { resp[f.id] = 'loading'; Promise.all([getDocs(query(C('fbresp'), where('form', '==', f.id))), studentsOf(f.classId)]).then(([sn, st]) => { resp[f.id] = { list: sn.docs.map(d => d.data()), total: st.length }; rr(); }).catch(x => { resp[f.id] = { list: [], total: 0 }; toast(errMsg(x), true); rr(); }); }
  const R = resp[f.id]; if (R === 'loading') return '<p class="mut">Loading…</p>';
  const rows = summarise(f, R.list), comments = R.list.map(r => r.comment).filter(Boolean);
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><button class="link" data-fb="open:">← All forms</button><h2 style="margin:4px 0">${esc(f.title)}</h2><p class="sm mut">${esc(className(classById(f.classId)))} · ${R.list.length} of ${R.total} students responded (${R.total ? Math.round(R.list.length / R.total * 100) : 0}%)</p></div>
    <div class="row"><button data-fb="csv:${f.id}">Results (CSV)</button><button class="pri" data-fb="share:${f.id}">${f.shared ? 'Update teachers’ summaries' : 'Share with teachers'}</button></div></div>
    <div class="scroll"><table class="mini"><thead><tr><th>Subject · teacher</th>${QS.map((q, i) => `<th title="${esc(q)}">Q${i + 1}</th>`).join('')}<th>Overall</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.code)}</b> ${esc(r.facName || '')}<span class="sm mut" style="display:block">${r.n} responses</span></td>${(r.q || QS.map(() => 0)).map(v => `<td>${v ? v.toFixed(1) : '—'}</td>`).join('')}<td>${bar5(r.all)}</td></tr>`).join('')}</tbody></table></div>
    <ol class="sm mut">${QS.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
    ${comments.length ? `<h3>Comments</h3><ul class="fbc">${comments.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}</div>`;
}
function mineView() {
  const my = (sums || []).flatMap(s => (s.rows || []).filter(r => r.fac === S.uid).map(r => ({ ...r, title: s.title, cls: s.className })));
  return my.length ? my.map(r => `<div class="card"><h3 style="margin-top:0">${esc(r.code)} · ${esc(r.cls)} <span class="sm mut">${esc(r.title)} · ${r.n} responses</span></h3>${QS.map((q, i) => `<div class="row sm" style="gap:10px"><span style="flex:1">${esc(q)}</span>${bar5((r.q || [])[i])}</div>`).join('')}<p><b>Overall ${(+r.all || 0).toFixed(2)} / 5</b></p></div>`).join('') : empty('No feedback shared with you yet. Your HOD shares it once the form closes.');
}

/* ---------- student side ---------- */
export async function studentForms() {
  const sn = await getDocs(query(C('fbforms'), where('classId', '==', S.me.classId), where('open', '==', true))), out = [];
  for (const d of sn.docs) { let done = false; try { done = (await getDoc(D('fbresp', d.id + '_' + S.uid))).exists(); } catch (_) {} out.push({ id: d.id, ...d.data(), done }); }
  return out;
}
export function studentFormHtml(f) {
  if (f.done) return `<div class="card"><h3 style="margin:0">${esc(f.title)}</h3><p class="mut">Thank you. Your feedback is in.</p></div>`;
  return `<form class="card fbform" data-fbs="${f.id}"><h2 style="margin-top:0">${esc(f.title)}</h2><p class="sm mut">1 = poor, 5 = excellent. Your name is never shown to anyone.</p>
    ${(f.subs || []).map(s => `<fieldset><legend><b>${esc(s.code)} · ${esc(s.name)}</b> <span class="mut">${esc(s.facName || '')}</span></legend>${QS.map((q, i) => `<div class="fbq"><span>${esc(q)}</span><span class="stars">${[1, 2, 3, 4, 5].map(v => `<label><input type="radio" name="${esc(s.code)}_${i}" value="${v}" required><i>${v}</i></label>`).join('')}</span></div>`).join('')}</fieldset>`).join('')}
    <label>Anything else? (optional)</label><textarea name="comment" rows="2" maxlength="500"></textarea><div class="save"><button class="pri">Submit feedback</button></div></form>`;
}
export async function submitStudent(f, form) {
  const r = {}; for (const s of f.subs || []) r[s.code] = QS.map((_, i) => +((form.querySelector(`[name="${CSS.escape(s.code + '_' + i)}"]:checked`) || {}).value || 0));
  await setDoc(D('fbresp', f.id + '_' + S.uid), { form: f.id, classId: S.me.classId, r, comment: (form.comment.value || '').trim().slice(0, 500), at: Date.now() });
}

document.addEventListener('click', async e => {
  if (S.view !== 'feedback') return;
  const tb = e.target.closest('[data-fbt]'); if (tb) { tab = tb.dataset.fbt; rr(); return; }
  const b = e.target.closest('[data-fb]'); if (!b) return; const [a, x] = b.dataset.fb.split(':'), f = forms.find(z => z.id === x);
  try {
    if (a === 'new') { mk = !mk; rr(); }
    if (a === 'open') { sel = x || ''; if (x) delete resp[x]; rr(); }
    if (a === 'tog') { await updateDoc(D('fbforms', x), { open: !f.open }); load(); }
    if (a === 'share') { const rows = summarise(f, resp[x].list).map(r => ({ code: r.code, name: r.name, fac: r.fac || '', facName: r.facName || '', q: r.q, all: r.all, n: r.n })); await setDoc(D('fbsum', x), { title: f.title, classId: f.classId, className: className(classById(f.classId)), rows, at: Date.now() }); await updateDoc(D('fbforms', x), { shared: true }); toast('Each teacher now sees their own summary under “My feedback”.'); load(); }
    if (a === 'csv') { const rows = summarise(f, resp[x].list); csv('teaching-feedback.csv', [['Class', 'Subject', 'Teacher', 'Responses', ...QS, 'Overall'], ...rows.map(r => [className(classById(f.classId)), r.code + ' ' + r.name, r.facName, r.n, ...r.q, r.all])]); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'feedback' || e.target.id !== 'fbNew') return; e.preventDefault(); const f = e.target;
  try {
    for (const o of f.cls.selectedOptions) { const c = classById(o.value); await addDoc(C('fbforms'), { title: f.title.value.trim(), classId: c.id, subs: (c.subjects || []).map(s => ({ code: s.code, name: s.name, fac: s.faculty || '', facName: (S.staff.find(x => x.id === s.faculty) || {}).name || '' })), open: true, shared: false, at: Date.now(), by: S.uid }); }
    mk = false; toast('Open. Students see it in their login now.'); load();
  } catch (x) { toast(errMsg(x), true); }
});
