// Notes & assignments (add-on "learning"). Teachers share notes, slides and links for each subject they teach and set
// assignments with a due date; students of that class get a pop-up, download the material, submit their work, and see
// marks and feedback. Data: material/{id} (+ matfiles/{id}), assign/{id} (+ matfiles/a_{id}), subs/{aid}_{sid} (+ subfiles/…).
import { getDocs, addDoc, updateDoc, deleteDoc, setDoc, getDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, fmt, safeUrl, isTeacher, isHod, isApprover, isManager } from '../core.js?v=202612221951';
import { tabs, empty, csv, confirm2, pill, rr } from '../money.js?v=202612221951';
import { prepare, openData } from '../files.js?v=202612221951';
import { className } from '../academics.js?v=202612221951';
import { postNews } from '../tpnews.js?v=202612221951';

const lead = () => S.isSuper || isManager(S.me) || isApprover(S.me) || isHod(S.me);
const mySubs = () => (S.classes || []).flatMap(c => (c.subjects || []).filter(s => s.code && (s.faculty === S.uid || lead())).map(s => ({ c, s, k: `${c.id}|${s.code}` })));
let tab = 'notes', sel = '', M = null, A = null, SUBS = {}, STU = {}, key = '', busy = false, form = false, file = null, openA = '';
const reload = async () => {
  if (busy) return; busy = true;
  try { const [m, a] = await Promise.all([getDocs(C('material')), getDocs(C('assign'))]); M = m.docs.map(d => ({ id: d.id, ...d.data() })); A = a.docs.map(d => ({ id: d.id, ...d.data() })); key = S.cid; }
  catch (x) { M = M || []; A = A || []; toast(errMsg(x), true); }
  busy = false; rr();
};
const stuOf = async cid => { if (STU[cid]) return STU[cid]; STU[cid] = (await getDocs(query(C('students'), where('classId', '==', cid)))).docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left').sort((a, b) => (+a.roll || 0) - (+b.roll || 0) || (a.name || '').localeCompare(b.name || '')); return STU[cid]; };
const kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB';
function noteForm(x) {
  return `<form class="card" id="lnNote"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Share notes · ${esc(x.s.code)} ${esc(x.s.name || '')}</h3><button type="button" data-ln="close">Close</button></div>
    <div class="fgrid"><div class="wide"><label>Title *</label><input name="title" required maxlength="140" placeholder="e.g. Unit 2 notes: Final accounts"></div>
    <div><label>Unit / topic</label><input name="unit" maxlength="60" placeholder="Unit 2"></div><div><label>Kind</label><select name="kind"><option>Notes</option><option>Slides</option><option>Question bank</option><option>Previous papers</option><option>Reference</option><option>Video</option></select></div>
    <div class="wide"><label>Short description</label><textarea name="desc" rows="2" maxlength="600"></textarea></div>
    <div class="wide"><label>File (PDF, image or document, under 700 KB)</label><div class="row"><label class="btn up">Choose file<input type="file" id="lnFile" accept=".pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" hidden></label><span class="sm mut" id="lnFileName">${file ? esc(file.name) : 'No file'}</span></div></div>
    <div class="wide"><label>…or a link (Google Drive, YouTube, website)</label><input name="link" type="url" maxlength="400" placeholder="https://"></div></div>
    <div class="save"><button class="pri">Share with ${esc(className(x.c))}</button><span class="sm mut">Students of this class get a pop-up and find it under Notes &amp; material.</span></div></form>`;
}
function asgForm(x) {
  const d = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  return `<form class="card" id="lnAsg"><div class="row" style="justify-content:space-between"><h3 style="margin:0">New assignment · ${esc(x.s.code)} ${esc(x.s.name || '')}</h3><button type="button" data-ln="close">Close</button></div>
    <div class="fgrid"><div class="wide"><label>Title *</label><input name="title" required maxlength="140"></div>
    <div class="wide"><label>Instructions</label><textarea name="inst" rows="4" maxlength="3000"></textarea></div>
    <div><label>Due date *</label><input name="due" type="date" required min="${today()}" value="${d}"></div><div><label>Maximum marks</label><input name="max" type="number" min="0" max="1000" value="10"></div>
    <div class="wide"><label>Attachment (optional, under 700 KB)</label><div class="row"><label class="btn up">Choose file<input type="file" id="lnFile" accept=".pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt" hidden></label><span class="sm mut" id="lnFileName">${file ? esc(file.name) : 'No file'}</span></div></div></div>
    <div class="save"><button class="pri">Give to ${esc(className(x.c))}</button></div></form>`;
}
function asgDetail(a) {
  const L = STU[a.classId], sub = SUBS[a.id];
  if (!L || !sub) return '<div class="card"><p class="mut">Loading submissions…</p></div>';
  const got = L.filter(s => sub[s.id]), late = got.filter(s => sub[s.id].late), graded = got.filter(s => sub[s.id].marks !== undefined && sub[s.id].marks !== '');
  return `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h3 style="margin:0">${esc(a.title)}</h3><p class="sm mut" style="margin:2px 0 0">Due ${fmt(a.due, { day: 'numeric', month: 'short', year: 'numeric' })} · out of ${a.max || '—'} · ${got.length} of ${L.length} submitted${late.length ? ` (${late.length} late)` : ''} · ${graded.length} graded</p></div>
    <div class="row"><button data-ln="acsv:${a.id}">Download marks</button><button data-ln="adel:${a.id}">Delete</button></div></div>
    <form id="lnGrade" data-aid="${a.id}"><div class="scroll"><table class="staff"><thead><tr><th>Roll</th><th>Student</th><th>Submitted</th><th>Work</th><th>Marks</th><th>Feedback</th></tr></thead><tbody>
    ${L.map(s => { const x = sub[s.id]; return `<tr><td>${esc(s.roll || '')}</td><td>${esc(s.name)}</td><td>${x ? `${fmt(new Date(x.at).toISOString().slice(0, 10), { day: 'numeric', month: 'short' })}${x.late ? ' ' + pill('Late', 'wip') : ''}` : '<span class="mut">Not yet</span>'}</td>
      <td class="sm">${x ? `${x.text ? esc(x.text.slice(0, 140)) + (x.text.length > 140 ? '…' : '') : ''}${x.file ? ` <button type="button" class="link sm" data-subf="${a.id}_${s.id}">${esc(x.file)}</button>` : ''}` : ''}</td>
      <td>${x ? `<input name="m_${s.id}" type="number" min="0" max="${a.max || 1000}" step="0.5" value="${esc(x.marks ?? '')}" style="max-width:80px">` : ''}</td><td>${x ? `<input name="f_${s.id}" maxlength="300" value="${esc(x.fb || '')}">` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    ${got.length ? '<div class="save"><button class="pri">Save marks and feedback</button><span class="sm mut">Students see their marks and feedback straight away.</span></div>' : ''}</form></div>`;
}
export default {
  render(el) {
    if (!isTeacher(S.me) && !lead()) { el.innerHTML = empty('Notes & assignments is for teachers.'); return; }
    if (!M || key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const X = mySubs(); if (!X.length) { el.innerHTML = `<div class="vhead"><div><h1>Notes &amp; assignments</h1></div></div>${empty('No subjects are assigned to you yet. Your HOD assigns them in Classes & subjects.')}`; return; }
    if (!sel || !X.some(x => x.k === sel)) sel = X[0].k; const x = X.find(y => y.k === sel), [cid, code] = sel.split('|');
    const notes = M.filter(m => m.classId === cid && m.sub === code).sort((a, b) => b.at - a.at), asg = A.filter(a => a.classId === cid && a.sub === code).sort((a, b) => b.at - a.at);
    el.innerHTML = `<div class="vhead"><div><h1>Notes &amp; assignments</h1><p class="mut">Share notes and set assignments for each subject you teach. Students get a pop-up and find them in their login.</p></div>
      <div class="acts"><button class="pri" data-ln="add">${tab === 'notes' ? 'Share notes' : 'New assignment'}</button></div></div>
      <div class="obecards">${X.map(y => `<button class="card obec${y.k === sel ? ' on' : ''}" data-lns="${esc(y.k)}"><b>${esc(y.s.code)} · ${esc(y.s.name || '')}</b><span class="sm mut">${esc(className(y.c))}</span><span class="sm">${M.filter(m => m.classId === y.c.id && m.sub === y.s.code).length} notes · ${A.filter(a => a.classId === y.c.id && a.sub === y.s.code).length} assignments</span></button>`).join('')}</div>
      ${tabs([['notes', `Notes & material · ${notes.length}`], ['asg', `Assignments · ${asg.length}`]], tab, 'data-lntab')}
      ${form ? (tab === 'notes' ? noteForm(x) : asgForm(x)) : ''}
      ${tab === 'notes' ? (notes.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Title</th><th>Unit</th><th>Kind</th><th>Shared</th><th></th></tr></thead><tbody>${notes.map(m => `<tr><td><b>${esc(m.title)}</b>${m.desc ? `<br><span class="sm mut">${esc(m.desc)}</span>` : ''}</td><td>${esc(m.unit || '')}</td><td>${esc(m.kind || '')}</td><td class="sm">${fmt(new Date(m.at).toISOString().slice(0, 10), { day: 'numeric', month: 'short' })}</td>
          <td class="rdacts">${m.fileName ? `<button class="link sm" data-lnf="${m.id}">${esc(m.fileName.slice(0, 26))}</button>` : ''}${m.link ? `<a class="sm" href="${esc(safeUrl(m.link))}" target="_blank" rel="noopener">Open link ↗</a>` : ''} <button class="link sm" data-ln="ndel:${m.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Nothing shared for this subject yet.</p>')
        : (asg.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Assignment</th><th>Due</th><th>Out of</th><th></th></tr></thead><tbody>${asg.map(a => `<tr${a.id === openA ? ' class="sel"' : ''}><td><b>${esc(a.title)}</b></td><td>${fmt(a.due, { day: 'numeric', month: 'short' })}${a.due < today() ? ' ' + pill('Closed') : ' ' + pill('Open', 'tl')}</td><td>${a.max || '—'}</td><td><button class="link" data-ln="aopen:${a.id}">Submissions</button></td></tr>`).join('')}</tbody></table></div>${openA && asg.some(a => a.id === openA) ? asgDetail(asg.find(a => a.id === openA)) : ''}` : '<p class="mut">No assignments for this subject yet.</p>')}`;
  }
};
document.addEventListener('click', async e => {
  if (S.view !== 'learn') return; const t = e.target.closest('[data-lntab]'); if (t) { tab = t.dataset.lntab; form = false; file = null; rr(); return; }
  const s = e.target.closest('[data-lns]'); if (s) { sel = s.dataset.lns; form = false; openA = ''; rr(); return; }
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.lnf) { const d = await getDoc(D('matfiles', b.dataset.lnf)); if (d.exists()) openData(d.data().data, d.data().name); return; }
    if (b.dataset.subf) { const d = await getDoc(D('subfiles', b.dataset.subf)); if (d.exists()) openData(d.data().data, d.data().name); return; }
    const [a, id] = (b.dataset.ln || '').split(':');
    if (a === 'add') { form = true; file = null; rr(); }
    if (a === 'close') { form = false; file = null; rr(); }
    if (a === 'ndel') { if (!confirm2(b)) return; await deleteDoc(D('material', id)); try { await deleteDoc(D('matfiles', id)); } catch (_) {} M = M.filter(m => m.id !== id); toast('Removed.'); rr(); }
    if (a === 'adel') { if (!confirm2(b)) return; await deleteDoc(D('assign', id)); A = A.filter(x => x.id !== id); openA = ''; toast('Assignment deleted. Submitted work stays in the records.'); rr(); }
    if (a === 'aopen') { openA = openA === id ? '' : id; rr(); const as = A.find(x => x.id === id); if (openA && as) { await stuOf(as.classId); SUBS[id] = Object.fromEntries((await getDocs(query(C('subs'), where('aid', '==', id)))).docs.map(d => [d.data().sid, d.data()])); rr(); } }
    if (a === 'acsv') { const as = A.find(x => x.id === id), L = STU[as.classId] || [], sub = SUBS[id] || {}; csv(`${as.title}.csv`, [['Roll', 'Student', 'Submitted', 'Late', `Marks (out of ${as.max || ''})`, 'Feedback'], ...L.map(st => { const x = sub[st.id]; return [st.roll || '', st.name, x ? new Date(x.at).toISOString().slice(0, 10) : '', x && x.late ? 'Yes' : '', x ? x.marks ?? '' : '', x ? x.fb || '' : '']; })]); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('change', async e => { if (S.view !== 'learn' || e.target.id !== 'lnFile' || !e.target.files[0]) return; try { file = await prepare(e.target.files[0]); document.getElementById('lnFileName').textContent = file.name + ' · ' + kb(file.data.length * 0.75); } catch (x) { toast(x.message, true); e.target.value = ''; } });
document.addEventListener('submit', async e => {
  if (S.view !== 'learn') return; const f = e.target; if (!['lnNote', 'lnAsg', 'lnGrade'].includes(f.id)) return; e.preventDefault();
  const [cid, code] = sel.split('|'), x = mySubs().find(y => y.k === sel), btn = f.querySelector('.pri'); btn.disabled = true;
  try {
    if (f.id === 'lnNote') {
      const link = f.link.value.trim(); if (!file && !link) { toast('Add a file or a link.', true); btn.disabled = false; return; }
      if (link && safeUrl(link) === '#') { toast('The link must start with https://', true); btn.disabled = false; return; }
      const rec = { classId: cid, sub: code, subName: x.s.name || '', title: f.title.value.trim(), unit: f.unit.value.trim(), kind: f.kind.value, desc: f.desc.value.trim(), link, fileName: file ? file.name : '', faculty: S.uid, facName: S.me.name, at: Date.now() };
      const r = await addDoc(C('material'), rec); if (file) await setDoc(D('matfiles', r.id), { ...file, classId: cid, by: S.uid, at: Date.now() });
      M.push({ id: r.id, ...rec }); postNews({ kind: 'class', title: `New ${rec.kind.toLowerCase()}: ${code} ${rec.title}`.slice(0, 120), text: `${S.me.name} shared it for ${x.s.name || code}.`, link: '#mynotes', aud: ['cls:' + cid] });
      form = false; file = null; toast('Shared. Students of the class get a pop-up.'); rr();
    } else if (f.id === 'lnAsg') {
      const rec = { classId: cid, sub: code, subName: x.s.name || '', title: f.title.value.trim(), inst: f.inst.value.trim(), due: f.due.value, max: +f.max.value || 0, fileName: file ? file.name : '', faculty: S.uid, facName: S.me.name, at: Date.now() };
      const r = await addDoc(C('assign'), rec); if (file) await setDoc(D('matfiles', 'a_' + r.id), { ...file, classId: cid, by: S.uid, at: Date.now() });
      A.push({ id: r.id, ...rec }); postNews({ kind: 'class', title: `Assignment: ${code} ${rec.title}`.slice(0, 120), text: `Due ${fmt(rec.due, { day: 'numeric', month: 'short' })}.`, link: '#myassign', aud: ['cls:' + cid] });
      form = false; file = null; toast('Assignment given. Students get a pop-up.'); rr();
    } else {
      const aid = f.dataset.aid, sub = SUBS[aid] || {}; let n = 0;
      for (const sid of Object.keys(sub)) { const m = f['m_' + sid], fb = f['f_' + sid]; if (!m) continue; const mv = m.value === '' ? '' : +m.value, fv = fb.value.trim();
        if (mv !== (sub[sid].marks ?? '') || fv !== (sub[sid].fb || '')) { await updateDoc(D('subs', `${aid}_${sid}`), { marks: mv, fb: fv, gradedAt: Date.now(), gradedBy: S.uid }); Object.assign(sub[sid], { marks: mv, fb: fv }); n++; } }
      toast(n ? `Saved ${n}.` : 'Nothing changed.'); btn.disabled = false; rr();
    }
  } catch (x2) { toast(errMsg(x2), true); btn.disabled = false; }
});
