// Recruitment: openings → applicants → shortlist → interview (panel scores) → offer → joined (opens a staff account form, prefilled).
import { getDocs, addDoc, updateDoc, arrayUnion, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, toast, errMsg, fmt, setting, LEVELS, activeStaff, isApprover, safeUrl } from '../core.js?v=202612251127';
import { has, rs, num, nextNo, stamp, tabs, pill, empty, csv, printDoc, rr } from '../money.js?v=202612251127';

let O = null, A = null, sel = '', form = '', aForm = false, open = '';
export const STAGES = [['applied', 'Applied'], ['shortlisted', 'Shortlisted'], ['interview', 'Interview'], ['offered', 'Offered'], ['joined', 'Joined'], ['rejected', 'Not selected']];
const canHr = () => has('hr') || isApprover(S.me);
async function load() { try { const [o, a] = await Promise.all([getDocs(C('openings')), getDocs(canHr() ? C('applicants') : query(C('applicants'), where('panel', 'array-contains', S.uid)))]); O = o.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => (y.at || 0) - (x.at || 0)); A = a.docs.map(d => ({ id: d.id, ...d.data() })); } catch (x) { O = O || []; A = A || []; toast(errMsg(x), true); } rr(); }
const stName = k => (STAGES.find(s => s[0] === k) || [k, k])[1];
const avg = a => (a.scores || []).length ? (a.scores.reduce((s, x) => s + x.score, 0) / a.scores.length) : 0;
// Panel members see the interviews they sit on, even without recruitment access.
export const myPanels = () => (A || []).filter(a => (a.panel || []).includes(S.uid) && a.stage === 'interview' && !(a.scores || []).some(s => s.by === S.uid));

export default {
  keep: () => !!document.querySelector('#opForm[data-dirty],#apForm[data-dirty]'),
  render(el) {
    if (O === null) { O = []; A = []; load(); }
    if (!canHr()) {
      const mine = (A || []).filter(a => (a.panel || []).includes(S.uid) && a.stage === 'interview');
      el.innerHTML = `<div class="vhead"><div><h1>Interviews</h1><p class="mut">Candidates you are on the panel for.</p></div></div>${mine.length ? mine.map(a => applicant(a, true)).join('') : empty('You are not on any interview panel right now.')}`; return;
    }
    const op = O.find(o => o.id === sel);
    el.innerHTML = `<div class="vhead"><div><h1>Recruitment</h1><p class="mut">Open a position, collect applicants, interview with a panel, make an offer, and onboard.</p></div><button class="pri" data-rc="op:new">+ New opening</button></div>
      ${form ? opForm() : ''}
      ${op ? openingView(op) : O.length ? `<div class="cards3">${O.map(o => { const n = A.filter(a => a.opening === o.id); return `<button class="card kcard big" data-rc="sel:${o.id}"><b>${esc(o.title)}</b><span>${esc(o.dept || '')} · ${o.positions || 1} post${(o.positions || 1) > 1 ? 's' : ''} · ${o.status === 'closed' ? 'Closed' : 'Open till ' + (o.last ? fmt(o.last, { day: 'numeric', month: 'short' }) : '—')}</span>
        <span class="pipe">${STAGES.slice(0, 5).map(([k, l]) => `<i title="${l}">${n.filter(a => a.stage === k).length}</i>`).join('')}</span><span class="sm mut">${n.length} applicants</span></button>`; }).join('')}</div>` : empty('No openings yet. Start with the first position you need to fill.')}`;
  }
};
function opForm() {
  const o = form === 'new' ? { positions: 1, level: 'faculty' } : O.find(x => x.id === form);
  return `<form id="opForm" class="card" data-id="${form}"><div class="row" style="justify-content:space-between"><h2>${form === 'new' ? 'New opening' : 'Edit ' + esc(o.title)}</h2><button type="button" data-rc="op:">Close</button></div><div class="fgrid">
    <div class="wide"><label>Position</label><input name="title" required maxlength="80" value="${esc(o.title || '')}" placeholder="e.g. Assistant Professor, Commerce"></div>
    <div><label>Department</label><select name="dept">${(setting('departments') || []).map(d => `<option${d === o.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
    <div><label>Level</label><select name="level">${LEVELS.map(l => `<option value="${l.k}"${l.k === o.level ? ' selected' : ''}>${l.n}</option>`).join('')}</select></div>
    <div><label>Posts</label><input name="positions" inputmode="numeric" value="${esc(o.positions)}"></div><div><label>Apply by</label><input name="last" type="date" value="${esc(o.last || '')}"></div>
    <div><label>Qualification</label><input name="qual" maxlength="120" value="${esc(o.qual || '')}" placeholder="e.g. M.Com, NET/SET"></div><div><label>Experience</label><input name="exp" maxlength="60" value="${esc(o.exp || '')}"></div><div><label>Pay range</label><input name="pay" maxlength="60" value="${esc(o.pay || '')}"></div>
    <div class="wide"><label>About the role</label><textarea name="about" rows="3" maxlength="1500">${esc(o.about || '')}</textarea></div><div class="save wide"><button class="pri">Save opening</button></div></div></form>`;
}
function openingView(o) {
  const list = A.filter(a => a.opening === o.id);
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><button class="link" data-rc="sel:">← All openings</button><h2 style="margin:4px 0">${esc(o.title)}</h2><p class="sm mut">${esc(o.dept || '')} · ${o.positions} post(s) · ${esc(o.qual || '')} ${o.exp ? '· ' + esc(o.exp) : ''} ${o.pay ? '· ' + esc(o.pay) : ''}</p></div>
    <div class="row"><button data-rc="op:${o.id}">Edit</button><button data-rc="close:${o.id}">${o.status === 'closed' ? 'Reopen' : 'Close opening'}</button><button data-rc="csv:${o.id}">Applicants (CSV)</button><button class="pri" data-rc="ap">+ Add applicant</button></div></div></div>
    ${aForm ? apForm() : ''}
    <div class="kanban">${STAGES.map(([k, n]) => { const c = list.filter(a => a.stage === k).sort((x, y) => avg(y) - avg(x)); return `<div class="col"><h3>${n} <span class="mut">${c.length}</span></h3>${c.map(a => `<button class="kcard${open === a.id ? ' on' : ''}" data-rc="open:${a.id}"><b>${esc(a.name)}</b><span>${esc(a.qual || '')} · ${esc(a.exp || '0')} yrs</span>${avg(a) ? `<em>${avg(a).toFixed(1)} / 10</em>` : ''}</button>`).join('') || '<p class="sm mut">—</p>'}</div>`; }).join('')}</div>
    ${open ? applicant(A.find(a => a.id === open), false) : ''}`;
}
const apForm = () => `<form id="apForm" class="card"><h2>Add applicant</h2><div class="fgrid">${[['name', 'Full name', 1], ['email', 'Email', 1], ['phone', 'Mobile', 1], ['qual', 'Qualification'], ['exp', 'Experience (years)'], ['current', 'Current organisation'], ['ctc', 'Expected pay / month'], ['source', 'Source (referral, portal…)'], ['cv', 'CV link (Drive, etc.)']].map(([k, l, r]) => `<div><label>${l}</label><input name="${k}" maxlength="160"${r ? ' required' : ''}></div>`).join('')}
  <div class="save wide"><button class="pri">Add</button> <button type="button" data-rc="ap">Cancel</button></div></div></form>`;
function applicant(a, panelOnly) {
  if (!a) return ''; const o = O.find(x => x.id === a.opening) || {};
  const mineDone = (a.scores || []).some(s => s.by === S.uid), onPanel = (a.panel || []).includes(S.uid);
  return `<div class="card adet"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(a.name)} <span class="sm mut">${esc(a.no || '')} · ${esc(o.title || '')}</span></h2>${pill(stName(a.stage), a.stage === 'rejected' ? 'cl' : 'tl')}</div>
    <p>${esc(a.email || '')} · ${esc(a.phone || '')} · ${esc(a.qual || '')} · ${esc(a.exp || '0')} years${a.current ? ' · now at ' + esc(a.current) : ''}${a.ctc ? ' · expects ' + esc(a.ctc) : ''}</p>${a.cv ? `<p><a href="${esc(safeUrl(a.cv))}" target="_blank" rel="noopener">Open CV</a></p>` : ''}
    ${a.interview ? `<p class="sm"><b>Interview:</b> ${fmt(a.interview.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${esc(a.interview.time || '')} · ${esc(a.interview.mode || '')} · panel ${(a.panel || []).map(u => esc((S.staff.find(s => s.id === u) || {}).name || '')).join(', ')}</p>` : ''}
    ${(a.scores || []).length ? `<table class="mini"><thead><tr><th>Panel member</th><th class="r">Score / 10</th><th>Note</th></tr></thead><tbody>${a.scores.map(s => `<tr><td>${esc(s.byName)}</td><td class="r">${s.score}</td><td>${esc(s.note || '')}</td></tr>`).join('')}<tr class="tot"><td>Average</td><td class="r">${avg(a).toFixed(1)}</td><td></td></tr></tbody></table>` : ''}
    ${onPanel && a.stage === 'interview' && !mineDone ? `<form class="fgrid card inset" data-score="${a.id}"><div><label>Your score (out of 10)</label><input name="s" inputmode="decimal" required></div><div class="wide"><label>Note</label><input name="n" maxlength="200" placeholder="Subject knowledge, teaching demo, communication"></div><div class="wide"><button class="pri">Submit score</button></div></form>` : ''}
    ${panelOnly ? '' : `<div class="row" style="margin-top:8px"><label class="sm" for="rcSt">Move to</label><select id="rcSt" data-id="${a.id}">${STAGES.map(([k, n]) => `<option value="${k}"${k === a.stage ? ' selected' : ''}>${n}</option>`).join('')}</select>
      ${['offered', 'joined'].includes(a.stage) ? `<button data-rc="offer:${a.id}">Offer letter</button>` : ''}${a.stage === 'joined' ? `<a class="btn pri" href="#people" data-rc="onboard:${a.id}">Create staff account</a>` : ''}</div>
      ${['shortlisted', 'interview'].includes(a.stage) ? `<form class="fgrid card inset" data-iv="${a.id}"><h3 class="wide">Schedule interview</h3><div><label>Date</label><input name="d" type="date" required value="${esc(a.interview?.date || '')}" min="${today()}"></div><div><label>Time</label><input name="t" type="time" value="${esc(a.interview?.time || '')}"></div><div><label>Mode</label><select name="m">${['In person', 'Online', 'Teaching demo'].map(m => `<option${m === a.interview?.mode ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="wide"><label>Panel</label><select name="p" multiple size="4">${activeStaff().map(s => `<option value="${s.id}"${(a.panel || []).includes(s.id) ? ' selected' : ''}>${esc(s.name)} · ${esc(s.dept || '')}</option>`).join('')}</select></div><div class="wide"><button class="pri">Save interview</button></div></form>` : ''}`}
    <ol class="trail">${(a.log || []).map(l => `<li><b>${esc(l.what)}</b> · ${esc(l.byName)} · ${new Date(l.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</li>`).join('')}</ol></div>`;
}

document.addEventListener('input', e => { const f = e.target.closest('#opForm,#apForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('change', async e => {
  if (S.view !== 'recruitment' || e.target.id !== 'rcSt') return;
  try { const id = e.target.dataset.id, v = e.target.value; await updateDoc(D('applicants', id), { stage: v, log: arrayUnion(stamp('Moved to ' + stName(v))) }); toast('Moved to ' + stName(v) + '.'); load(); } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'recruitment') return;
  const b = e.target.closest('[data-rc]'); if (!b) return; const [a, x] = b.dataset.rc.split(':'); const ap = (A || []).find(z => z.id === x);
  try {
    if (a === 'op') { form = x || ''; rr(); window.scrollTo(0, 0); }
    else if (a === 'sel') { sel = x || ''; open = ''; aForm = false; rr(); }
    else if (a === 'ap') { aForm = !aForm; rr(); }
    else if (a === 'open') { open = open === x ? '' : x; rr(); }
    else if (a === 'close') { const o = O.find(z => z.id === x); await updateDoc(D('openings', x), { status: o.status === 'closed' ? 'open' : 'closed' }); load(); }
    else if (a === 'csv') csv('applicants.csv', [['No', 'Name', 'Email', 'Phone', 'Qualification', 'Experience', 'Current', 'Expected', 'Source', 'Stage', 'Average score'], ...A.filter(z => z.opening === x).map(z => [z.no, z.name, z.email, z.phone, z.qual, z.exp, z.current, z.ctc, z.source, stName(z.stage), avg(z).toFixed(1)])]);
    else if (a === 'offer') { const o = O.find(z => z.id === ap.opening) || {}; printDoc('Offer letter', `<p class="muted">${fmt(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</p><p>To<br><b>${esc(ap.name)}</b><br>${esc(ap.email)}</p><h2>Offer of appointment</h2><p>Dear ${esc(ap.name.split(' ')[0])},</p>
      <p>We are pleased to offer you the position of <b>${esc(o.title || '')}</b> in the ${esc(o.dept || '')} department of ${esc(S.college?.name || 'the college')}${o.pay ? `, at ${esc(o.pay)}` : ''}.</p><p>Please confirm your acceptance and your joining date by replying to this letter, and bring your original certificates on the day you join.</p><p>We look forward to having you with us.</p><div class="sig"><div>Principal / Director</div><div>Accepted by</div></div>`); }
    else if (a === 'onboard') { const o = O.find(z => z.id === ap.opening) || {}; sessionStorage.setItem('erp-prefill', JSON.stringify({ name: ap.name, email: ap.email, dept: o.dept, level: o.level, role: o.title })); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'recruitment') return; const f = e.target;
  try {
    if (f.id === 'opForm') {
      e.preventDefault(); const o = {}; for (const k of ['title', 'dept', 'level', 'last', 'qual', 'exp', 'pay', 'about']) o[k] = f.elements[k].value.trim(); o.positions = Math.max(1, parseInt(f.elements.positions.value) || 1);
      if (f.dataset.id === 'new') { const r = await addDoc(C('openings'), { ...o, status: 'open', by: S.uid, at: Date.now() }); sel = r.id; toast('Opening created.'); } else { await updateDoc(D('openings', f.dataset.id), o); toast('Saved.'); }
      form = ''; load();
    }
    if (f.id === 'apForm') {
      e.preventDefault(); const o = {}; for (const k of ['name', 'email', 'phone', 'qual', 'exp', 'current', 'ctc', 'source', 'cv']) o[k] = f.elements[k].value.trim();
      const no = await nextNo('app', 'APP'); await addDoc(C('applicants'), { ...o, no, opening: sel, stage: 'applied', panel: [], scores: [], at: Date.now(), log: [stamp('Applied')] }); aForm = false; toast(`${o.name} added.`); load();
    }
    if (f.dataset.iv) {
      e.preventDefault(); const panel = [...f.elements.p.selectedOptions].map(o => o.value);
      await updateDoc(D('applicants', f.dataset.iv), { stage: 'interview', interview: { date: f.elements.d.value, time: f.elements.t.value, mode: f.elements.m.value }, panel, log: arrayUnion(stamp('Interview scheduled', { note: f.elements.d.value })) }); toast('Interview scheduled. Panel members see it under Recruitment.'); load();
    }
    if (f.dataset.score) {
      e.preventDefault(); const sc = Math.max(0, Math.min(10, num(f.elements.s.value)));
      await updateDoc(D('applicants', f.dataset.score), { scores: arrayUnion({ by: S.uid, byName: S.me.name, score: sc, note: f.elements.n.value.trim(), at: Date.now() }) }); toast('Score submitted.'); load();
    }
  } catch (x) { toast(errMsg(x), true); }
});
