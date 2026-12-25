// "My courses · CO–PO": each faculty member writes the course outcomes (COs) of the subjects assigned to them,
// maps every CO to the programme outcomes, and ticks which exams test which CO. Attainment is calculated on its own
// from the marks they enter, the published results and the students' feedback on the subject.
import { setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, esc, toast, errMsg, isManager } from '../core.js?v=202612251127';
import { has, empty, rr } from '../money.js?v=202612251127';
import { className, examName } from '../academics.js?v=202612251127';
import { loadObe, courseCalc, outcomes, courseId, status } from '../obe.js?v=202612251127';

let O = null, busy = false, sel = '', key = '';
const all = () => S.isSuper || isManager(S.me) || has('iqac');
const reload = async () => { if (busy) return; busy = true; try { O = await loadObe(); key = S.cid; } catch (x) { toast(errMsg(x), true); } busy = false; rr(); };
export const obeReset = () => { O = null; };
// The subjects this person teaches (or every subject, for the admin and the NBA coordinator).
export const myCourses = () => (S.classes || []).flatMap(c => (c.subjects || []).filter(s => s.code && (all() || s.faculty === S.uid)).map(s => ({ c, s, id: courseId(c.id, s.code) })));
export async function pendingCourses() { if (!O || key !== S.cid) { try { O = await loadObe(); key = S.cid; } catch (_) { return []; } } return myCourses().filter(x => x.s.faculty === S.uid && !courseCalc(x.c, x.s, O).ready); }
const lv = v => v === null || v === undefined ? '—' : v;

export default {
  render(el) {
    if (!O || key !== S.cid) { el.innerHTML = '<p class="mut">Loading your courses…</p>'; reload(); return; }
    const L = myCourses(), outs = outcomes(O.cfg);
    if (!L.length) { el.innerHTML = `<div class="vhead"><div><h1>My courses · CO–PO</h1></div></div>${empty('No subjects are assigned to you yet. The admin assigns subjects in Classes & subjects.')}`; return; }
    if (!sel || !L.some(x => x.id === sel)) sel = L[0].id;
    const cur = L.find(x => x.id === sel), R = courseCalc(cur.c, cur.s, O), cos = R.cos.length ? R.cos : ['', '', '', '', ''];
    el.innerHTML = `<div class="vhead"><div><h1>My courses · CO–PO</h1><p class="mut">Write the outcomes of each subject once and map them to the programme outcomes. Attainment is worked out from your marks, the results and student feedback.</p></div></div>
      ${!outs.length ? `<div class="card hl"><b>The programme outcomes are not set yet.</b> The NBA coordinator adds them in Accreditation → OBE settings; mapping opens then.</div>` : ''}
      <div class="obecards">${L.map(x => { const r = courseCalc(x.c, x.s, O); return `<button class="card obec${x.id === sel ? ' on' : ''}" data-ob2="${x.id}"><b>${esc(x.s.code)} · ${esc(x.s.name || '')}</b><span class="sm mut">${esc(className(x.c))}</span>${r.ready ? '<span class="tag tl">Mapped</span>' : '<span class="tag wip">To do</span>'}</button>`; }).join('')}</div>
      <form id="obeForm" class="card" data-id="${cur.id}"><h2>${esc(cur.s.code)} · ${esc(cur.s.name || '')} <span class="sm mut">${esc(className(cur.c))}</span></h2>
        <h3>1. Course outcomes</h3><p class="sm mut">One outcome per line, starting with an action verb (“Apply …”, “Analyse …”). Four to six is usual.</p>
        <div id="obeCos">${cos.map((t, i) => `<div class="obeco"><span class="tag">CO${i + 1}</span><input name="co" value="${esc(t)}" maxlength="300" placeholder="Students will be able to …"></div>`).join('')}</div>
        <button type="button" data-ob2add>+ Add an outcome</button>
        ${outs.length ? `<h3>2. Mapping with programme outcomes <span class="sm mut">(3 strong, 2 medium, 1 slight, – none)</span></h3>
        <div class="scroll"><table class="staff obem"><thead><tr><th>CO</th>${outs.map(o => `<th title="${esc(o.t)}">${o.k}</th>`).join('')}</tr></thead><tbody>
          ${cos.map((_, i) => `<tr><td>CO${i + 1}</td>${outs.map(o => { const v = String((R.doc.map || {})[`${i}|${o.k}`] || ''); return `<td><select name="map" data-k="${i}|${o.k}" aria-label="CO${i + 1} ${o.k}">${['', '1', '2', '3'].map(x => `<option value="${x}"${v === x ? ' selected' : ''}>${x || '–'}</option>`).join('')}</select></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
        <h3>3. Which exams test which outcome</h3><p class="sm mut">Ticked by default. Untick an exam that does not test that outcome.</p>
        <div class="scroll"><table class="staff obem"><thead><tr><th>CO</th>${R.comps.map(k => `<th>${esc(examName(k))}<span class="sm mut" style="display:block">${O.cfg.comps[k] === 'ext' ? 'External' : 'Internal'}</span></th>`).join('')}</tr></thead><tbody>
          ${cos.map((_, i) => `<tr><td>CO${i + 1}</td>${R.comps.map(k => `<td><input type="checkbox" name="cov" data-k="${i}|${k}"${(R.doc.cover || {})[`${i}|${k}`] === false ? '' : ' checked'} aria-label="CO${i + 1} tested in ${esc(examName(k))}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="save"><button class="pri">Save</button></div></form>
      ${R.cos.length ? attainCard(R) : ''}`;
  }
};
function attainCard(R) {
  const c = O.cfg, outs = outcomes(c);
  return `<div class="card"><h2>Attainment (calculated)</h2><p class="sm mut">Target: ${c.target}% marks. Level 3 if ${c.l3}% of students reach it, 2 if ${c.l2}%, 1 if ${c.l1}%. Internal ${c.int}% + external ${c.ext}%; direct ${c.direct}% + course exit survey ${c.indirect}%.</p>
    <div class="scroll"><table class="staff"><thead><tr><th>Exam</th>${R.comps.map(k => `<th>${esc(examName(k))}</th>`).join('')}<th>Course exit survey</th></tr></thead><tbody><tr><td>% students at target</td>${R.comps.map(k => `<td>${R.A[k] ? R.A[k].pct + '%' : '—'}</td>`).join('')}<td>${R.exit === null ? '—' : R.exit + '%'}</td></tr></tbody></table></div>
    <div class="scroll"><table class="staff"><thead><tr><th>CO</th><th>Internal %</th><th>External %</th><th>Direct %</th><th>Direct level</th><th>Indirect level</th><th>CO attainment</th></tr></thead><tbody>${R.co.map(x => `<tr><td title="${esc(x.t)}"><b>${x.k}</b></td><td>${lv(x.ia)}</td><td>${lv(x.ea)}</td><td>${lv(x.pct)}</td><td>${lv(x.dl)}</td><td>${lv(x.il)}</td><td><b>${lv(x.fin)}</b></td></tr>`).join('')}</tbody></table></div>
    ${outs.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Course</th>${outs.map(o => `<th>${o.k}</th>`).join('')}</tr></thead><tbody><tr><td>${esc(R.sub.code)}</td>${outs.map(o => `<td>${lv(R.po[o.k])}</td>`).join('')}</tr><tr><td class="sm mut">Status</td>${outs.map(o => `<td class="sm">${R.po[o.k] === null ? '—' : status(R.po[o.k], c).replace(' attained', '')}</td>`).join('')}</tr></tbody></table></div>` : ''}
    ${R.comps.every(k => !R.A[k]) ? '<p class="sm mut">No marks yet: enter marks in Marks & exams and the attainment appears here.</p>' : ''}</div>`;
}
document.addEventListener('click', e => {
  if (S.view !== 'obe') return;
  const b = e.target.closest('[data-ob2]'); if (b) { sel = b.dataset.ob2; rr(); return; }
  if (e.target.closest('[data-ob2add]')) { const box = document.getElementById('obeCos'), n = box.children.length + 1; box.insertAdjacentHTML('beforeend', `<div class="obeco"><span class="tag">CO${n}</span><input name="co" maxlength="300" placeholder="Students will be able to …"></div>`); box.lastElementChild.querySelector('input').focus(); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'obe' || e.target.id !== 'obeForm') return; e.preventDefault();
  const f = e.target, id = f.dataset.id, cur = myCourses().find(x => x.id === id); if (!cur) return;
  const cos = [...f.querySelectorAll('[name=co]')].map(i => i.value.trim()), last = cos.map(Boolean).lastIndexOf(true), keep = cos.slice(0, last + 1);
  const map = {}, cover = {};
  for (const s of f.querySelectorAll('[name=map]')) { const [i] = s.dataset.k.split('|'); if (+i < keep.length && s.value) map[s.dataset.k] = +s.value; }
  for (const c of f.querySelectorAll('[name=cov]')) { const [i] = c.dataset.k.split('|'); if (+i < keep.length && !c.checked) cover[c.dataset.k] = false; }
  const rec = { classId: cur.c.id, sub: cur.s.code, name: cur.s.name || '', faculty: cur.s.faculty || S.uid, cos: keep, map, cover, at: Date.now(), by: S.uid };
  try { await setDoc(D('obe', id), rec); O.courses[id] = rec; toast('Saved. Attainment updated.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
