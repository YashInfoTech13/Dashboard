// Stakeholder surveys: programme exit, alumni, employer, parent and curriculum feedback. Each survey has a private link
// (and QR) that anyone can answer without a login; results are worked out per question and per programme outcome, the
// IQAC records the action taken, and the outcome-linked results feed CO–PO indirect attainment automatically.
// Data: colleges/{cid}/surveys/{id}, answers in colleges/{cid}/svresp/{id}.
import { getDocs, getDoc, addDoc, updateDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, isApprover, isManager } from '../core.js?v=202612251127';
import { has, tabs, empty, csv, printDoc, confirm2, pill, rr } from '../money.js?v=202612251127';
import { qrSvg } from '../cardface.js?v=202612251127';

export const KINDS = { exit: 'Programme exit (final-year students)', alumni: 'Alumni', employer: 'Employers', parent: 'Parents', cur_stu: 'Curriculum feedback · students', cur_tea: 'Curriculum feedback · teachers', cur_emp: 'Curriculum feedback · employers', cur_alu: 'Curriculum feedback · alumni', course: 'Course-end survey (students)' };
export const OBE_KINDS = ['exit', 'alumni', 'employer', 'parent'];
export const seesSurveys = () => S.isSuper || isManager(S.me) || isApprover(S.me) || has('iqac');
let L = null, key = '', busy = false, sel = '', mk = false, POS = [], RES = {};
const reload = async () => {
  if (busy) return; busy = true;
  try { L = (await getDocs(C('surveys'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); const o = await getDoc(D('accred', 'obe')).catch(() => null); const c = o && o.exists() ? o.data() : {}; POS = [...(c.pos || []).map((t, i) => ['PO' + (i + 1), t]), ...(c.psos || []).map((t, i) => ['PSO' + (i + 1), t])]; key = S.cid; }
  catch (x) { L = []; toast(errMsg(x), true); }
  busy = false; rr();
};
export const linkOf = s => new URL('survey.html', location.href).href.replace(/[?#].*$/, '') + `?c=${encodeURIComponent(S.cid)}&s=${encodeURIComponent(s.id)}`;
// Results: average of each question (out of 5), and per outcome the average of its questions as a percentage.
export function summarise(s, answers) {
  const q = s.qs.map((_, i) => { const v = answers.map(a => +(a.ans || [])[i]).filter(x => x >= 1 && x <= 5); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : null; });
  const po = {}; s.qs.forEach((x, i) => { if (x.po && q[i] !== null) (po[x.po] = po[x.po] || []).push(q[i]); });
  for (const k in po) po[k] = Math.round(po[k].reduce((a, b) => a + b, 0) / po[k].length / 5 * 1000) / 10;
  return { n: answers.length, q, po, at: Date.now() };
}
function builder() {
  return `<form class="card" id="svNew"><div class="row" style="justify-content:space-between"><h2 style="margin:0">New survey</h2><button type="button" data-sv="close">Close</button></div>
    <div class="fgrid"><div class="wide"><label>Title</label><input name="title" required maxlength="120" placeholder="e.g. BBA programme exit survey 2026-27"></div>
    <div><label>Who answers it</label><select name="kind">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select></div>
    <div><label>Programme (optional)</label><input name="prog" maxlength="40" placeholder="BBA, BCA…"></div></div>
    <h3>Questions <span class="sm mut">answered on a 1–5 scale; link a question to an outcome to count it in CO–PO attainment</span></h3>
    <div id="svQs">${(POS.length ? POS : [['', '']]).map(([k, t]) => qrow(k ? `How well did the programme develop this: ${t}` : '', k)).join('')}</div>
    <div class="row"><button type="button" data-sv="q">+ Add a question</button>${POS.length ? '' : '<span class="sm mut">Add programme outcomes in Accreditation → Setup to get questions written for you.</span>'}</div>
    <div class="save"><button class="pri">Create survey</button></div></form>`;
}
const qrow = (q = '', po = '') => `<div class="obeco"><input name="q" value="${esc(q)}" maxlength="300" placeholder="Question"><select name="po"><option value="">No outcome</option>${POS.map(([k]) => `<option${k === po ? ' selected' : ''}>${k}</option>`).join('')}</select></div>`;
function detail(s) {
  const r = RES[s.id], sm = r ? summarise(s, r) : s.sum, link = linkOf(s);
  return `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div><h2 style="margin:0">${esc(s.title)}</h2><p class="sm mut" style="margin:2px 0 0">${esc(KINDS[s.kind] || s.kind)}${s.prog ? ' · ' + esc(s.prog) : ''} · ${s.open ? pill('Open', 'tl') : pill('Closed')}</p></div>
      <div class="row"><button data-sv="toggle:${s.id}">${s.open ? 'Close survey' : 'Open survey'}</button><button data-sv="refresh:${s.id}">Refresh results</button><button data-sv="print:${s.id}">Print</button><button data-sv="del:${s.id}">Delete</button></div></div>
    <div class="cards2" style="margin-top:12px"><div><label>Share this link</label><div class="row"><input readonly value="${esc(link)}" style="flex:1"><button data-copytxt="${esc(link)}" data-sv="copy">Copy</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(s.title + ': ' + link)}">WhatsApp</a></div>
      <p class="sm mut">Anyone with the link can answer once per device, without a login. Close the survey when you have enough answers.</p></div><div class="svqr">${qrSvg(link, 132)}</div></div>
    <h3>Results · ${sm ? sm.n : 0} answers</h3>${sm && sm.n ? `<div class="scroll"><table class="staff"><thead><tr><th>#</th><th>Question</th><th>Outcome</th><th>Average (of 5)</th></tr></thead><tbody>${s.qs.map((q, i) => `<tr><td>${i + 1}</td><td>${esc(q.q)}</td><td>${esc(q.po || '—')}</td><td>${sm.q[i] ?? '—'}</td></tr>`).join('')}</tbody></table></div>
      ${Object.keys(sm.po).length ? `<p class="sm"><b>Per outcome:</b> ${Object.entries(sm.po).map(([k, v]) => `${esc(k)} ${v}%`).join(' · ')}${OBE_KINDS.includes(s.kind) ? ' — used in CO–PO attainment when Accreditation → Setup says so.' : ''}</p>` : ''}
      ${r && r.some(a => a.comment) ? `<details><summary>Comments (${r.filter(a => a.comment).length})</summary><ul>${r.filter(a => a.comment).map(a => `<li>${esc(a.comment)}${a.who ? ` <span class="sm mut">— ${esc(a.who)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}` : '<p class="mut">No answers yet. Press Refresh results after people answer.</p>'}
    <h3>Action taken on this feedback</h3><textarea id="svAtr" rows="3" maxlength="3000" placeholder="What the college changed because of these answers (asked for by NAAC 1.4 and NBA)">${esc(s.atr || '')}</textarea>
    <div class="save"><button class="pri" data-sv="atr:${s.id}">Save action taken</button></div></div>`;
}
export default {
  render(el) {
    if (!seesSurveys()) { el.innerHTML = empty('Surveys are run by the IQAC, the principal and the college admin.'); return; }
    if (!L || key !== S.cid) { el.innerHTML = '<p class="mut">Loading surveys…</p>'; reload(); return; }
    const s = L.find(x => x.id === sel);
    el.innerHTML = `<div class="vhead"><div><h1>Stakeholder surveys</h1><p class="mut">Exit, alumni, employer, parent and curriculum feedback, by link or QR, with results per outcome and the action taken.</p></div>
      <div class="acts"><button data-sv="csv">Download CSV</button><button class="pri" data-sv="new">New survey</button></div></div>
      ${mk ? builder() : ''}
      <div class="tpk"><div class="card"><b>${L.length}</b><span>Surveys</span></div><div class="card"><b>${L.filter(x => x.open).length}</b><span>Open now</span></div><div class="card"><b>${L.reduce((t, x) => t + ((x.sum || {}).n || 0), 0)}</b><span>Answers received</span></div><div class="card"><b>${L.filter(x => x.atr).length}</b><span>With action taken</span></div></div>
      <div class="scroll"><table class="staff"><thead><tr><th>Survey</th><th>Who answers</th><th>Answers</th><th>Status</th><th></th></tr></thead><tbody>${L.map(x => `<tr${x.id === sel ? ' class="sel"' : ''}><td><b>${esc(x.title)}</b>${x.prog ? `<br><span class="sm mut">${esc(x.prog)}</span>` : ''}</td><td>${esc(KINDS[x.kind] || x.kind)}</td><td>${(x.sum || {}).n || 0}</td><td>${x.open ? pill('Open', 'tl') : pill('Closed')}</td><td><button class="link" data-sv="open:${x.id}">Open</button></td></tr>`).join('') || '<tr><td colspan="5" class="mut">No surveys yet. Start with a programme exit survey.</td></tr>'}</tbody></table></div>
      ${s ? detail(s) : ''}`;
  }
};
async function refresh(s) { const a = (await getDocs(query(C('svresp'), where('sid', '==', s.id)))).docs.map(d => d.data()); RES[s.id] = a; const sum = summarise(s, a); await updateDoc(D('surveys', s.id), { sum }); s.sum = sum; }
document.addEventListener('click', async e => {
  if (S.view !== 'surveys') return; const b = e.target.closest('[data-sv]'); if (!b) return; const [a, id] = b.dataset.sv.split(':'), s = id && L.find(x => x.id === id);
  try {
    if (a === 'new') { mk = true; rr(); scrollTo(0, 0); }
    if (a === 'close') { mk = false; rr(); }
    if (a === 'q') document.getElementById('svQs').insertAdjacentHTML('beforeend', qrow());
    if (a === 'copy') { try { await navigator.clipboard.writeText(b.dataset.copytxt); toast('Link copied.'); } catch (_) { toast(b.dataset.copytxt); } }
    if (a === 'open') { sel = id; if (!RES[id]) { await refresh(s); } rr(); }
    if (a === 'toggle' && s) { await updateDoc(D('surveys', s.id), { open: !s.open }); s.open = !s.open; toast(s.open ? 'Survey open: the link works.' : 'Survey closed: the link no longer takes answers.'); rr(); }
    if (a === 'refresh' && s) { await refresh(s); toast('Results updated.'); rr(); }
    if (a === 'atr' && s) { const v = document.getElementById('svAtr').value.trim(); await updateDoc(D('surveys', s.id), { atr: v }); s.atr = v; toast('Saved.'); rr(); }
    if (a === 'del' && s) { if (!confirm2(b)) return; await deleteDoc(D('surveys', s.id)); L = L.filter(x => x.id !== s.id); sel = ''; toast('Survey deleted. Its answers stay in the records.'); rr(); }
    if (a === 'csv') csv('surveys.csv', [['Survey', 'Who answers', 'Programme', 'Answers', 'Per outcome', 'Action taken'], ...L.map(x => [x.title, KINDS[x.kind] || x.kind, x.prog || '', (x.sum || {}).n || 0, Object.entries((x.sum || {}).po || {}).map(([k, v]) => `${k} ${v}%`).join('; '), x.atr || ''])]);
    if (a === 'print' && s) { const sm = s.sum || { n: 0, q: [], po: {} }; printDoc(s.title, `<h2>${esc(s.title)}</h2><p class="muted">${esc(KINDS[s.kind] || '')}${s.prog ? ' · ' + esc(s.prog) : ''} · ${sm.n} answers</p><table><thead><tr><th>#</th><th>Question</th><th>Outcome</th><th>Average (of 5)</th></tr></thead><tbody>${s.qs.map((q, i) => `<tr><td>${i + 1}</td><td>${esc(q.q)}</td><td>${esc(q.po || '—')}</td><td>${sm.q[i] ?? '—'}</td></tr>`).join('')}</tbody></table>${Object.keys(sm.po).length ? `<p><b>Per outcome:</b> ${Object.entries(sm.po).map(([k, v]) => `${esc(k)} ${v}%`).join(' · ')}</p>` : ''}<h3>Action taken</h3><p>${esc(s.atr || '—').replace(/\n/g, '<br>')}</p><div class="sig"><div>IQAC coordinator</div><div>Principal</div></div>`); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'surveys' || e.target.id !== 'svNew') return; e.preventDefault(); const f = e.target;
  const qs = [...f.querySelectorAll('#svQs .obeco')].map(r => ({ q: r.querySelector('[name=q]').value.trim().slice(0, 300), po: r.querySelector('[name=po]').value })).filter(x => x.q).slice(0, 40);
  if (!qs.length) { toast('Add at least one question.', true); return; }
  try { const rec = { title: f.title.value.trim(), kind: f.kind.value, prog: f.prog.value.trim(), qs, open: true, at: Date.now(), by: S.uid, sum: { n: 0, q: [], po: {} } }; const r = await addDoc(C('surveys'), rec); L.unshift({ id: r.id, ...rec }); sel = r.id; mk = false; toast('Survey created and open. Share its link or QR.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
