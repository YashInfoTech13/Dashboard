// Exam forms & revaluation (add-on "examforms"). The exam cell opens an exam form for a class and semester with a
// fee, last date and minimum attendance. Students fill it from their phone (regular subjects ticked, backlog subjects
// added); the ERP shows each student's attendance % so the cell can approve or detain in one pass, and approved
// forms unlock the hall ticket. After results, students ask for revaluation or a photocopy of a paper; the cell enters
// the new marks and the exams record (and so marksheets) is updated, with the old mark kept in the log.
// Data: eform/{id} = { title, classId, sem, fee, revalFee, last, minAtt, status }, eapp/{form}_{sid}, reval/{id}.
import { getDocs, getDoc, setDoc, addDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, isApprover } from '../core.js?v=202612251149';
import { tabs, pill, empty, csv, printDoc, rr, has } from '../money.js?v=202612251149';
import { className, classById, studentsOf, attendanceOf, sessions, pct, examTypes, examName } from '../academics.js?v=202612251149';
import { postNews } from '../tpnews.js?v=202612251149';
import { addonsOf } from '../modpick.js?v=202612251149';

const cell = () => S.isSuper || isApprover(S.me) || has('exams');
const AST = { submitted: ['Submitted', 'wip'], approved: ['Approved', 'tl'], detained: ['Detained', 'cl'] };
const RST = { applied: ['Applied', 'wip'], changed: ['Marks changed', 'tl'], nochange: ['No change', ''], copy: ['Photocopy given', ''] };
let F = null, A = {}, RV = null, ATT = {}, key = '', busy = false, tab = 'forms', cur = '', form = false, rform = false;
async function reload() {
  if (busy) return; busy = true;
  try {
    if (S.me.student) {
      F = (await getDocs(query(C('eform'), where('classId', '==', S.me.classId)))).docs.map(d => ({ id: d.id, ...d.data() }));
      A = {}; await Promise.all(F.map(async f => { const d = await getDoc(D('eapp', `${f.id}_${S.me.sid}`)); if (d.exists()) A[f.id] = d.data(); }));
      RV = (await getDocs(query(C('reval'), where('sid', '==', S.me.sid)))).docs.map(d => ({ id: d.id, ...d.data() }));
    } else {
      F = (await getDocs(C('eform'))).docs.map(d => ({ id: d.id, ...d.data() }));
      RV = (await getDocs(C('reval'))).docs.map(d => ({ id: d.id, ...d.data() }));
    }
    F.sort((a, b) => (b.at || 0) - (a.at || 0)); RV.sort((a, b) => (b.at || 0) - (a.at || 0));
  } catch (x) { F = F || []; RV = RV || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetExamforms = () => { F = null; key = ''; cur = ''; A = {}; ATT = {}; };
// Attendance % of every student of a class, from the attendance registers.
async function attOf(classId) {
  if (ATT[classId]) return ATT[classId];
  const ss = sessions(await attendanceOf([classId])), out = {};
  const roll = S.me.student ? [{ id: S.me.sid }] : await studentsOf(classId);
  for (const s of roll) { const tot = ss.length, ab = ss.filter(x => x.absent.has(s.id)).length; out[s.id] = tot ? pct(tot - ab, tot) : null; }
  return (ATT[classId] = out);
}
function stuView() {
  const c = classById(S.me.classId) || {}, att = ATT[S.me.classId] && ATT[S.me.classId][S.me.sid];
  if (!ATT[S.me.classId]) attOf(S.me.classId).then(rr).catch(() => { ATT[S.me.classId] = {}; });
  return `<div class="vhead"><div><h1>Exam form &amp; revaluation</h1><p class="mut">Fill your exam form before the last date. Ask for revaluation after results.</p></div></div>
    ${F.length ? F.map(f => { const a = A[f.id], open = f.status === 'open' && f.last >= today();
      return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(f.title)}</h2>${a ? pill(AST[a.status][0], AST[a.status][1]) : open ? pill('Open', 'wip') : pill('Closed', '')}</div>
        <p class="sm mut">Semester ${esc(f.sem)} · last date ${fmt(f.last, { day: 'numeric', month: 'short' })} · fee ₹${(+f.fee || 0).toLocaleString('en-IN')} · minimum attendance ${f.minAtt}%${att != null ? ` · yours <b class="${att < f.minAtt ? 'warn' : 'ok'}">${att}%</b>` : ''}</p>
        ${a ? `<p>Subjects: ${a.subs.map(esc).join(', ')}${a.backlog.length ? ` · backlog: ${a.backlog.map(esc).join(', ')}` : ''}</p>${a.status === 'detained' ? `<p class="warn">${esc(a.remark || 'Detained. See the exam cell.')}</p>` : a.status === 'approved' ? '<p class="ok">Approved. Your hall ticket is in Exams.</p>' : '<p class="mut">The exam cell is checking your form.</p>'}`
        : open ? `<form class="efform" data-f="${f.id}"><p class="sm">Regular subjects</p><div class="row chips">${(c.subjects || []).map(s => `<label class="chk"><input type="checkbox" name="sub" value="${esc(s.code)}" checked> ${esc(s.code)} ${esc(s.name)}</label>`).join('')}</div>
          <label>Backlog subjects from earlier semesters (codes, comma separated)</label><input name="backlog" maxlength="200" placeholder="e.g. CS201, MA102">
          <label class="chk"><input type="checkbox" name="ok" required> I confirm these details are correct and I will pay ₹${(+f.fee || 0).toLocaleString('en-IN')} at the accounts office.</label><div class="save"><button class="pri">Submit exam form</button></div></form>` : '<p class="mut">This form is closed.</p>'}</div>`; }).join('') : empty('No exam form is open for your class.')}
    <div class="row" style="justify-content:space-between;margin-top:18px"><h2>Revaluation &amp; photocopy</h2><button data-ef="rnew">+ Apply</button></div>
    ${rform ? `<form class="card" id="rvF"><div class="fgrid"><div><label>Exam</label><select name="type">${examTypes().map(t => `<option value="${esc(t.code)}">${esc(t.name)}</option>`).join('')}</select></div><div><label>Subject</label><select name="sub">${(c.subjects || []).map(s => `<option value="${esc(s.code)}">${esc(s.code)} ${esc(s.name)}</option>`).join('')}</select></div><div><label>Asking for</label><select name="kind"><option value="reval">Revaluation</option><option value="copy">Photocopy of answer book</option></select></div><div><label>Semester</label><input name="sem" type="number" min="1" max="12" value="${esc(c.sem || 1)}"></div><div class="wide"><label>Reason</label><input name="reason" maxlength="200"></div></div><div class="save"><button class="pri">Apply</button><button type="button" data-ef="rclose">Close</button></div></form>` : ''}
    ${RV.length ? `<div class="card"><ul class="inbox">${RV.map(r => `<li><div style="flex:1"><b>${esc(r.sub)}</b> · ${esc(examName(r.type))} · ${r.kind === 'copy' ? 'Photocopy' : 'Revaluation'}${r.status === 'changed' ? `<br><span class="sm ok">${esc(r.old)} → <b>${esc(r.new)}</b></span>` : r.status === 'nochange' ? `<br><span class="sm mut">Marks stay ${esc(r.old)}</span>` : ''}</div>${pill(RST[r.status][0], RST[r.status][1])}</li>`).join('')}</ul></div>` : ''}`;
}
function formDetail(f) {
  const roll = A['roll_' + f.id], apps = A['apps_' + f.id], att = ATT[f.classId];
  if (!apps) { A['apps_' + f.id] = []; Promise.all([getDocs(query(C('eapp'), where('form', '==', f.id))), studentsOf(f.classId), attOf(f.classId)]).then(([sn, st]) => { A['apps_' + f.id] = sn.docs.map(d => d.data()); A['roll_' + f.id] = st; rr(); }).catch(x => toast(errMsg(x), true)); return '<p class="mut">Loading…</p>'; }
  const R = (roll || []).map(s => ({ s, a: apps.find(x => x.sid === s.id), p: att ? att[s.id] : null }));
  const low = R.filter(x => x.a && x.a.status === 'submitted' && x.p != null && x.p < f.minAtt);
  return `<p><button class="link" data-ef="back">← All exam forms</button></p><div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(f.title)}</h2>${pill(f.status === 'open' ? 'Open' : 'Closed', f.status === 'open' ? 'wip' : '')}</div>
    <p class="sm mut">${esc(className(classById(f.classId)))} · semester ${esc(f.sem)} · last date ${esc(f.last)} · minimum attendance ${f.minAtt}%</p>
    <div class="kpis k4"><div><span class="mut sm">Students</span><b>${R.length}</b></div><div><span class="mut sm">Forms in</span><b>${apps.length}</b></div><div><span class="mut sm">Below ${f.minAtt}%</span><b class="${low.length ? 'warn' : ''}">${R.filter(x => x.p != null && x.p < f.minAtt).length}</b></div><div><span class="mut sm">Approved</span><b>${apps.filter(a => a.status === 'approved').length}</b></div></div>
    <div class="row"><button class="pri" data-ef="okall">Approve all with ${f.minAtt}%+ attendance</button>${f.minAtt && R.some(x => x.a && x.p == null) ? '<span class="sm mut">Students with no attendance record are left for you to decide.</span>' : ''}${f.status === 'open' ? '<button data-ef="fclose">Close form</button>' : '<button data-ef="fopen">Reopen</button>'}<button data-ef="fcsv">Export</button><button data-ef="fprint">Print eligibility list</button></div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Roll</th><th>Student</th><th>Attendance</th><th>Form</th><th>Subjects</th><th></th></tr></thead><tbody>${R.map(({ s, a, p }) => `<tr><td>${esc(s.roll || '')}</td><td>${esc(s.name)}</td><td class="${p != null && p < f.minAtt ? 'warn' : ''}">${p == null ? '—' : p + '%'}</td><td>${a ? pill(AST[a.status][0], AST[a.status][1]) : '<span class="mut sm">Not filled</span>'}</td><td class="sm">${a ? a.subs.length + (a.backlog.length ? ` + ${a.backlog.length} backlog` : '') : ''}</td>
      <td>${a ? `<div class="row" style="gap:6px">${a.status !== 'approved' ? `<button class="sm" data-ef="ok:${s.id}">Approve</button>` : ''}${a.status !== 'detained' ? `<button class="sm" data-ef="det:${s.id}">Detain</button>` : ''}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function staffView() {
  if (cur) { const f = F.find(x => x.id === cur); if (f) return formDetail(f); }
  const open = RV.filter(r => r.status === 'applied');
  return `<div class="vhead"><div><h1>Exam forms &amp; revaluation</h1><p class="mut">Exam forms with attendance-based eligibility, and revaluation that updates marks.</p></div><div class="acts">${cell() ? '<button class="pri" data-ef="new">+ Open an exam form</button>' : ''}</div></div>
    ${tabs([['forms', 'Exam forms'], ['reval', `Revaluation${open.length ? ' · ' + open.length : ''}`]], tab, 'data-eft')}
    ${tab === 'forms' ? `${form ? `<form class="card" id="efF"><div class="fgrid"><div class="wide"><label>Title *</label><input name="title" required maxlength="80" placeholder="End-semester exam form · Nov 2026"></div><div><label>Class *</label><select name="cls">${(S.classes || []).map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div><div><label>Semester</label><input name="sem" type="number" min="1" max="12" value="1"></div>
        <div><label>Exam fee (₹)</label><input name="fee" type="number" min="0" value="0"></div><div><label>Revaluation fee per paper (₹)</label><input name="rfee" type="number" min="0" value="0"></div><div><label>Last date *</label><input name="last" type="date" required min="${today()}"></div><div><label>Minimum attendance %</label><input name="min" type="number" min="0" max="100" value="75"></div></div>
        <div class="save"><button class="pri">Open form</button><button type="button" data-ef="cancel">Close</button></div></form>` : ''}
      ${F.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Form</th><th>Class</th><th>Last date</th><th>Min. attendance</th><th>Status</th></tr></thead><tbody>${F.map(f => `<tr class="click" data-ef="open:${f.id}"><td><b>${esc(f.title)}</b></td><td>${esc(className(classById(f.classId)))}</td><td>${esc(f.last)}</td><td>${f.minAtt}%</td><td>${pill(f.status === 'open' ? 'Open' : 'Closed', f.status === 'open' ? 'wip' : '')}</td></tr>`).join('')}</tbody></table></div>` : empty('No exam forms yet.')}`
    : (RV.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Class</th><th>Exam · subject</th><th>Asked for</th><th>Marks now</th><th></th></tr></thead><tbody>${RV.map(r => `<tr><td>${esc(r.name)}<br><span class="sm mut">${esc(r.roll || '')}</span></td><td>${esc(className(classById(r.classId)))}</td><td>${esc(examName(r.type))} · ${esc(r.sub)}</td><td>${r.kind === 'copy' ? 'Photocopy' : 'Revaluation'}${r.reason ? `<br><span class="sm mut">${esc(r.reason)}</span>` : ''}</td><td>${r.old ?? '—'}${r.status === 'changed' ? ` → <b>${esc(r.new)}</b>` : ''}</td>
        <td>${r.status === 'applied' && cell() ? (r.kind === 'copy' ? `<button class="sm" data-ef="copy:${r.id}">Mark given</button>` : `<div class="row" style="gap:6px"><input type="number" min="0" step="0.5" data-rvn="${r.id}" placeholder="New marks" style="width:100px" aria-label="New marks"><button class="pri sm" data-ef="rv:${r.id}">Save</button></div>`) : pill(RST[r.status][0], RST[r.status][1])}</td></tr>`).join('')}</tbody></table></div>` : empty('No revaluation requests.'))}`;
}
export default {
  render(el) {
    if (!F || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    el.innerHTML = S.me.student ? stuView() : staffView();
  }
};
async function setApp(f, sid, status, remark = '') { const id = `${f.id}_${sid}`, a = A['apps_' + f.id].find(x => x.sid === sid); await updateDoc(D('eapp', id), { status, remark, by: S.uid, decidedAt: Date.now() }); Object.assign(a, { status, remark }); if (a.uid) postNews({ kind: 'notice', title: `Exam form ${status === 'approved' ? 'approved' : 'held: detained'}: ${f.title}`, text: remark, link: '#myexamform', aud: ['uid:' + a.uid] }).catch(() => {}); }
document.addEventListener('click', async e => {
  if (!['examforms', 'myexamform'].includes(S.view)) return;
  const t = e.target.closest('[data-eft]'); if (t) { tab = t.dataset.eft; rr(); return; }
  const b = e.target.closest('[data-ef]'); if (!b) return; const [a, id] = b.dataset.ef.split(':'), f = F.find(x => x.id === cur);
  try {
    if (a === 'new') { form = !form; rr(); } if (a === 'cancel') { form = false; rr(); }
    if (a === 'rnew') { rform = !rform; rr(); } if (a === 'rclose') { rform = false; rr(); }
    if (a === 'open') { cur = id; rr(); } if (a === 'back') { cur = ''; rr(); }
    if (f && a === 'ok') { await setApp(f, id, 'approved'); rr(); }
    if (f && a === 'det') { const why = (prompt('Reason (the student sees this):', 'Attendance below ' + f.minAtt + '%') || '').slice(0, 200); await setApp(f, id, 'detained', why); rr(); }
    if (f && a === 'okall') { const att = ATT[f.classId] || {}, L = A['apps_' + f.id].filter(x => x.status === 'submitted' && (!f.minAtt || (att[x.sid] != null && att[x.sid] >= f.minAtt))); for (const x of L) await setApp(f, x.sid, 'approved'); toast(`${L.length} approved.`); rr(); }
    if (f && (a === 'fclose' || a === 'fopen')) { const st = a === 'fclose' ? 'closed' : 'open'; await updateDoc(D('eform', f.id), { status: st }); f.status = st; rr(); }
    if (f && (a === 'fcsv' || a === 'fprint')) {
      const att = ATT[f.classId] || {}, R = (A['roll_' + f.id] || []).map(s => { const x = A['apps_' + f.id].find(y => y.sid === s.id); return [s.roll || '', s.name, att[s.id] == null ? '' : att[s.id] + '%', x ? AST[x.status][0] : 'Not filled', x ? x.subs.join(' ') : '', x ? x.backlog.join(' ') : '']; }), H = ['Roll', 'Name', 'Attendance', 'Form', 'Subjects', 'Backlog'];
      if (a === 'fcsv') csv(`${f.title}.csv`, [H, ...R]); else printDoc(f.title, `<h2>${esc(f.title)} · eligibility list</h2><p>${esc(className(classById(f.classId)))} · minimum attendance ${f.minAtt}%</p><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sig"><div>Exam in-charge</div><div>Principal</div></div>`);
    }
    const r = RV.find(x => x.id === id);
    if (r && a === 'copy') { await updateDoc(D('reval', id), { status: 'copy', by: S.uid, doneAt: Date.now() }); r.status = 'copy'; rr(); }
    if (r && a === 'rv') {
      const inp = document.querySelector(`[data-rvn="${id}"]`), n = inp && inp.value !== '' ? +inp.value : NaN; if (!(n >= 0)) { toast('Type the new marks.', true); return; }
      const ex = await getDoc(D('exams', `${r.classId}_s${r.sem}`)), doc = ex.exists() ? ex.data() : null, mx = doc && ((doc.max || {})[r.type] || {})[r.sub];
      if (mx && n > +mx) { toast(`Marks can’t be more than ${mx}.`, true); return; }
      const changed = String(n) !== String(r.old);
      if (changed) { if (!doc) { toast('That exam has no marks entered yet.', true); return; } await setDoc(D('exams', `${r.classId}_s${r.sem}`), { m: { [r.type]: { [r.sub]: { [r.sid]: n } } }, log: { ['reval_' + id]: { sid: r.sid, type: r.type, sub: r.sub, old: r.old ?? null, new: n, by: S.uid, at: Date.now() } } }, { merge: true }); if (addonsOf(S.college).includes('parents') && mx) await setDoc(D('psum', r.sid), { mk: { [`${r.sem}|${r.type}|${r.sub}`]: [n, +mx] } }, { merge: true }).catch(() => {}); }
      const upd = { status: changed ? 'changed' : 'nochange', new: n, by: S.uid, doneAt: Date.now() }; await updateDoc(D('reval', id), upd); Object.assign(r, upd);
      if (r.uid) postNews({ kind: 'notice', title: `Revaluation result: ${r.sub}`, text: changed ? `${r.old ?? '—'} → ${n}` : 'No change in marks', link: '#myexamform', aud: ['uid:' + r.uid] }).catch(() => {});
      toast(changed ? 'Marks updated in the exam record.' : 'Saved: no change.'); rr();
    }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  try {
    if (S.view === 'examforms' && f.id === 'efF') { e.preventDefault(); const rec = { title: f.title.value.trim(), classId: f.cls.value, sem: +f.sem.value || 1, fee: +f.fee.value || 0, revalFee: +f.rfee.value || 0, last: f.last.value, minAtt: Math.max(0, Math.min(100, +f.min.value || 0)), status: 'open', by: S.uid, at: Date.now() };
      const r = await addDoc(C('eform'), rec); F.unshift({ id: r.id, ...rec }); form = false; await postNews({ kind: 'notice', title: `Fill your exam form: ${rec.title}`, text: 'Last date ' + rec.last, link: '#myexamform', aud: ['cls:' + rec.classId] }).catch(() => {}); toast('Exam form opened. Students have been told.'); rr(); }
    if (S.view === 'myexamform' && f.classList.contains('efform')) { e.preventDefault(); const fm = F.find(x => x.id === f.dataset.f);
      const subs = [...f.querySelectorAll('[name=sub]:checked')].map(i => i.value), backlog = f.backlog.value.split(',').map(x => x.trim().toUpperCase()).filter(Boolean).slice(0, 10);
      if (!subs.length && !backlog.length) { toast('Tick at least one subject.', true); return; }
      const rec = { form: fm.id, sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, subs, backlog, status: 'submitted', at: Date.now() };
      await setDoc(D('eapp', `${fm.id}_${S.me.sid}`), rec); A[fm.id] = rec; toast('Exam form submitted.'); rr(); }
    if (S.view === 'myexamform' && f.id === 'rvF') { e.preventDefault(); const rec = { sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', classId: S.me.classId, sem: +f.sem.value || 1, type: f.type.value, sub: f.sub.value, kind: f.kind.value, reason: f.reason.value.trim(), status: 'applied', at: Date.now() };
      const r = await addDoc(C('reval'), rec); RV.unshift({ id: r.id, ...rec }); rform = false; toast('Applied. Pay the fee at the accounts office.'); rr(); }
  } catch (x) { toast(errMsg(x), true); }
});
// The exam cell fills in the current marks when it opens the revaluation tab.
export async function fillOld() { for (const r of (RV || []).filter(x => x.old === undefined && x.status === 'applied')) { try { const d = await getDoc(D('exams', `${r.classId}_s${r.sem}`)); r.old = d.exists() ? ((((d.data().m || {})[r.type] || {})[r.sub] || {})[r.sid] ?? null) : null; } catch (_) { r.old = null; } } }
document.addEventListener('click', e => { if (S.view === 'examforms' && e.target.closest('[data-eft="reval"]') && cell()) fillOld().then(rr); });
