// Research & development. Every staff member keeps their own research record here (papers, patents, projects,
// consultancy, PhD guidance, awards, talks, MoUs) with proof. The research head checks each entry, returns it with a
// note when something is wrong, sees the whole college at a glance, asks people for missing entries, and prints a
// report. Accreditation reads the same register for NBA Criterion 6 and NIRF Research (RP), so nothing is typed twice.
import { addDoc, updateDoc, deleteDoc, setDoc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, activeStaff, isTeacher } from '../core.js?v=202612141013';
import { tabs, pill, empty, csv, printDoc, confirm2, rs, rr } from '../money.js?v=202612141013';
import { prepare, openData } from '../files.js?v=202612141013';
import { CAY, ayAdd, ayLabel } from '../accdata.js?v=202612141013';
import { postNews } from '../tpnews.js?v=202612141013';
import { askBox, askToggle } from '../askupdate.js?v=202612141013';
import { seesRnd, FIELDS, TYPES, label, points, isPub, counts, withYears, loadRnd, STATE } from '../rnd.js?v=202612141013';
export { seesRnd };

let R = null, busy = false, key = '', tab = '', form = null, ret = '', ay = '', proof = null;
let F = { q: '', type: '', dept: '', ay: '', state: '', who: '' };
const reload = async () => { if (busy) return; busy = true; try { R = await loadRnd(); key = S.cid; } catch (x) { R = []; toast(errMsg(x), true); } busy = false; rr(); };
const teach = () => activeStaff().filter(s => isTeacher(s));
const nm = r => r.name || ((S.staff || []).find(s => s.id === r.uid) || {}).name || '—';
const dt = d => (d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const val = (r, f) => f === 'amount' ? (r.amount ? rs(r.amount) : '') : f === 'date' ? dt(r.date) : (r[f] ?? '');
const sum = (L, f) => L.reduce((t, r) => t + (+r[f] || 0), 0);
const tp = t => TYPES[t] || ['Other', 'Other', ['title', 'date'], {}, '•'];

function tiles(L, all = true) {
  const pub = L.filter(isPub), top = pub.filter(r => /scopus|web of science/i.test(r.index || '')), pat = L.filter(r => r.type === 'pat');
  const items = [[pub.length, 'Publications'], [top.length, 'Scopus / Web of Science'], [`${pat.length}${pat.filter(r => r.pstat === 'Granted').length ? ' · ' + pat.filter(r => r.pstat === 'Granted').length + ' granted' : ''}`, 'Patents'],
    [rs(sum(L.filter(r => r.type === 'proj'), 'amount')), `Research grants (${L.filter(r => r.type === 'proj').length} projects)`], [rs(sum(L.filter(r => r.type === 'cons'), 'amount')), 'Consultancy earned'], [L.filter(r => r.type === 'phd').length, 'PhD scholars guided']];
  if (all) items.push([`${new Set(L.map(r => r.uid)).size} / ${teach().length}`, 'Faculty who reported']);
  return `<div class="tpk">${items.map(([v, t]) => `<div class="card"><b>${v}</b><span>${esc(t)}</span></div>`).join('')}</div>`;
}
function typeChooser() {
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">What are you adding?</h2><button data-rd="close">Close</button></div>
    <div class="rdtypes">${Object.entries(TYPES).map(([k, t]) => `<button class="rdtype" data-rdt="${k}"><span aria-hidden="true">${t[4]}</span><b>${esc(t[0])}</b><small>${points({ type: k, index: 'Scopus', pstat: 'Granted', hstat: 'Awarded' })} points at best</small></button>`).join('')}</div></div>`;
}
function entryForm() {
  const r = form.r || {}, t = tp(form.type), head = seesRnd();
  const inp = f => { const [, kind, opts] = FIELDS[f], v = r[f] ?? '', lab = label(form.type, f), req = f === 'title' || f === 'date' ? ' required' : '';
    if (kind === 'sel') return `<div><label>${esc(lab)}</label><select name="${f}"><option value="">—</option>${opts.map(o => `<option${v === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    return `<div class="${f === 'title' || f === 'coauth' ? 'wide' : ''}"><label>${esc(lab)}${req ? ' *' : ''}</label><input name="${f}" type="${kind === 'num' ? 'number' : kind}"${kind === 'num' ? ' min="0" step="1"' : ''}${kind === 'date' ? ` max="${today()}"` : ''} maxlength="300" value="${esc(v)}"${req}></div>`; };
  return `<form class="card" id="rdForm"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${r.id ? 'Edit' : 'Add'} · ${esc(t[0])}</h2><button type="button" data-rd="close">Close</button></div>
    ${r.state === 'back' && r.note ? `<p class="rdback"><b>Returned by the research head:</b> ${esc(r.note)}</p>` : ''}
    <div class="fgrid">${head && !r.id ? `<div class="wide"><label>For</label><select name="uid">${activeStaff().map(s => `<option value="${esc(s.id)}"${s.id === S.uid ? ' selected' : ''}>${esc(s.name)}${s.dept ? ' · ' + esc(s.dept) : ''}</option>`).join('')}</select></div>` : ''}
    ${t[2].map(inp).join('')}
    <div class="wide"><label>Proof (first page, acceptance letter, certificate, sanction letter) — photo or PDF under 700 KB</label><div class="row"><label class="btn up">${r.file || proof ? 'Replace file' : 'Upload file'}<input type="file" id="rdFile" accept="image/*,application/pdf" hidden></label><span class="sm mut" id="rdFileName">${esc(proof ? proof.name : r.file || 'No file yet')}</span></div></div></div>
    <p class="sm mut">Worth ${points({ ...r, type: form.type })} research points as entered. ${head ? '' : 'The research head checks it; if anything needs fixing it comes back to you with a note.'}</p>
    <div class="save"><button class="pri">${r.id ? 'Save changes' : 'Add to my research'}</button></div></form>`;
}
function table(L, mode) {
  if (!L.length) return `<p class="mut">${mode === 'mine' ? 'Nothing yet. Add your first paper, project or award with “Add research”.' : 'No entries match.'}</p>`;
  const head = seesRnd();
  return `<div class="scroll"><table class="staff rdtab"><thead><tr>${mode === 'mine' ? '' : '<th>Faculty</th>'}<th>Type</th><th>Title and details</th><th>Date</th><th>Points</th><th>Status</th><th></th></tr></thead><tbody>
    ${L.map(r => { const t = tp(r.type), det = t[2].filter(f => !['title', 'date', 'coauth'].includes(f) && r[f]).map(f => `${label(r.type, f)}: ${val(r, f)}`).join(' · ');
      const mine = r.uid === S.uid, canEd = head || (mine && r.state !== 'ok');
      return `<tr class="${r.state === 'back' ? 'rdret' : ''}">${mode === 'mine' ? '' : `<td><b>${esc(nm(r))}</b><br><span class="sm mut">${esc(r.dept || '')}</span></td>`}<td>${esc(t[1])}</td>
      <td><b>${esc(r.title)}</b>${det ? `<br><span class="sm mut">${esc(det)}</span>` : ''}${r.coauth ? `<br><span class="sm mut">With: ${esc(r.coauth)}</span>` : ''}${r.state === 'back' && r.note ? `<br><span class="sm rdnote">Returned: ${esc(r.note)}</span>` : ''}</td>
      <td>${dt(r.date)}</td><td>${points(r)}</td><td>${pill(STATE[r.state || 'pending'][0], STATE[r.state || 'pending'][1])}</td>
      <td class="rdacts">${r.file ? `<button class="link sm" data-rdf="${r.id}">Proof</button>` : ''}${canEd ? `<button class="link sm" data-rde="${r.id}">Edit</button>` : ''}
        ${head && mode !== 'mine' && r.state !== 'ok' ? `<button class="link sm" data-rdv="${r.id}">Verify</button>` : ''}${head && mode !== 'mine' && r.state !== 'back' ? `<button class="link sm" data-rdr="${r.id}">Return</button>` : ''}
        ${canEd ? `<button class="link sm" data-rdd="${r.id}">Delete</button>` : ''}
        ${ret === r.id ? `<form class="rdretf" data-rdret="${r.id}"><input name="note" required maxlength="300" placeholder="What needs fixing?"><button class="pri sm">Send back</button></form>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const filt = L => { const q = F.q.toLowerCase(); return L.filter(r => (!q || [r.title, nm(r), r.venue, r.agency, r.coauth].join(' ').toLowerCase().includes(q)) && (!F.type || r.type === F.type) && (!F.dept || r.dept === F.dept) && (!F.ay || r.ay === F.ay) && (!F.state || (r.state || 'pending') === F.state) && (!F.who || r.uid === F.who)); };
function overview() {
  const A = ay || CAY(), L = R.filter(r => counts(r) && r.ay === A), years = [0, 1, 2].map(k => ayAdd(A, -k)), T = teach();
  const byP = {}; for (const r of L) byP[r.uid] = (byP[r.uid] || 0) + points(r);
  const topL = Object.entries(byP).sort((a, b) => b[1] - a[1]).slice(0, 10), mx = topL.length ? topL[0][1] : 1;
  const depts = {}; for (const r of L) { const d = r.dept || '—'; depts[d] = (depts[d] || 0) + points(r); } const dmx = Math.max(1, ...Object.values(depts));
  const quiet = T.filter(s => !byP[s.id]), idx = T.length ? Math.round(Object.values(byP).reduce((a, b) => a + b, 0) / T.length * 10) / 10 : 0;
  const ays = [...new Set([CAY(), ...R.map(r => r.ay).filter(Boolean)])].sort().reverse();
  return `<div class="row" style="justify-content:space-between;align-items:end;flex-wrap:wrap;margin-bottom:10px"><div><label for="rdAy">Academic year</label><select id="rdAy">${ays.map(y => `<option value="${y}"${y === A ? ' selected' : ''}>${esc(y)}${y === CAY() ? " (current)" : ""}</option>`).join('')}</select></div>
    <div class="rdindex"><b>${idx}</b><span>Research index<br><small>points per teaching staff member</small></span></div></div>
    ${tiles(L)}
    <div class="cards2"><div class="card"><h3>Top contributors · ${esc(A)}</h3>${topL.length ? topL.map(([u, p]) => { const s = (S.staff || []).find(x => x.id === u) || {}; return `<div class="rdbar"><span>${esc(s.name || '—')}<small>${esc(s.dept || '')}</small></span><i style="--w:${Math.round(p / mx * 100)}%"></i><b>${p}</b></div>`; }).join('') : '<p class="mut">No entries this year yet.</p>'}</div>
      <div class="card"><h3>By department (points)</h3>${Object.entries(depts).sort((a, b) => b[1] - a[1]).map(([d, p]) => `<div class="rdbar"><span>${esc(d)}</span><i style="--w:${Math.round(p / dmx * 100)}%"></i><b>${p}</b></div>`).join('') || '<p class="mut">—</p>'}</div></div>
    <div class="card"><h3>Three-year view</h3><div class="scroll"><table class="staff"><thead><tr><th>Activity</th>${years.map(y => `<th>${esc(y)}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(TYPES).map(([k, t]) => `<tr><td>${esc(t[0])}</td>${years.map(y => { const M = R.filter(r => counts(r) && r.ay === y && r.type === k); return `<td>${M.length || '—'}${['proj', 'cons'].includes(k) && M.length ? ` <span class="sm mut">${rs(sum(M, 'amount'))}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Not reported in ${esc(A)} (${quiet.length})</h3>${quiet.length ? `<button data-rd="askquiet">Ask them to update</button>` : ''}</div>
      <p class="sm">${quiet.length ? quiet.map(s => esc(s.name)).join(', ') : 'Every teaching staff member has reported something this year.'}</p></div>`;
}
function records() {
  const depts = [...new Set(R.map(r => r.dept).filter(Boolean))].sort(), ays = [...new Set(R.map(r => r.ay).filter(Boolean))].sort().reverse(), L = filt(R).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const sel = (k, opts, lab) => `<div><label>${lab}</label><select data-rdq="${k}"><option value="">All</option>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${F[k] === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
  return `<div class="ctl card hrf"><div><label>Search</label><input id="rdQ" value="${esc(F.q)}" placeholder="Title, name, journal…"></div>${sel('type', Object.entries(TYPES).map(([k, t]) => [k, t[0]]), 'Type')}${sel('dept', depts, 'Department')}${sel('ay', ays, 'Academic year')}
    ${sel('state', [['pending', 'Awaiting check'], ['ok', 'Verified'], ['back', 'Returned']], 'Status')}${sel('who', activeStaff().map(s => [s.id, s.name]), 'Person')}<div style="align-self:end"><button data-rd="clear">Clear</button></div></div>
    <p class="sm mut">${L.length} entries · ${L.reduce((t, r) => t + points(r), 0)} points</p>${table(L, 'all')}`;
}
export default {
  render(el) {
    if (!R || key !== S.cid) { el.innerHTML = '<p class="mut">Loading research…</p>'; reload(); return; }
    const head = seesRnd(), mine = R.filter(r => r.uid === S.uid).sort((a, b) => String(b.date).localeCompare(String(a.date))), pend = R.filter(r => (r.state || 'pending') === 'pending');
    if (!tab || (!head && tab !== 'mine')) tab = head ? 'dash' : 'mine';
    const TB = head ? [['dash', 'Overview'], ['verify', `To verify${pend.length ? ' · ' + pend.length : ''}`], ['all', 'All records'], ['mine', 'My research']] : [];
    const back = mine.filter(r => r.state === 'back'), A = CAY(), myAy = mine.filter(r => counts(r) && r.ay === A);
    el.innerHTML = `<div class="vhead"><div><h1>Research &amp; development</h1><p class="mut">${head ? 'Every research activity of the college, checked and ready for NBA, NIRF and NAAC.' : 'Keep your research record here once; it goes into the college’s accreditation reports automatically.'}</p></div>
      <div class="acts">${head ? '<button data-rd="ask">Ask for an update</button><button data-rd="csv">Download CSV</button><button data-rd="print">Print report</button>' : ''}<button class="pri" data-rd="add">Add research</button></div></div>
      ${form ? (form.type ? entryForm() : typeChooser()) : ''}${askBox('rnd')}
      ${TB.length ? tabs(TB, tab, 'data-rdtab') : ''}
      ${tab === 'mine' ? `${back.length ? `<div class="card rdbackc"><b>${back.length} ${back.length === 1 ? 'entry was' : 'entries were'} returned to you.</b> Fix them and save; they go back for checking.</div>` : ''}
        <div class="tpk"><div class="card"><b>${myAy.reduce((t, r) => t + points(r), 0)}</b><span>My research points · ${esc(A)}</span></div><div class="card"><b>${mine.length}</b><span>Entries in total</span></div><div class="card"><b>${mine.filter(r => r.state === 'ok').length}</b><span>Verified</span></div><div class="card"><b>${mine.filter(r => (r.state || 'pending') === 'pending').length}</b><span>Awaiting check</span></div></div>
        ${table(mine, 'mine')}`
        : tab === 'dash' ? overview() : tab === 'verify' ? `<p class="sm mut">Check each entry against its proof. Verify it, or return it with a note; the person is told at once.</p>${table(pend, 'all')}` : records()}`;
  }
};
async function save(f) {
  const t = tp(form.type), r = form.r || {}, rec = { type: form.type };
  for (const k of t[2]) { const el = f[k]; if (!el) continue; const v = el.value.trim(); rec[k] = FIELDS[k][1] === 'num' ? (v === '' ? '' : Math.max(0, +v)) : v; }
  if (!rec.title || !rec.date) { toast('Add the title and the date.', true); return; }
  const owner = r.uid || (f.uid ? f.uid.value : S.uid), s = (S.staff || []).find(x => x.id === owner) || S.me;
  Object.assign(rec, { uid: owner, name: s.name || '', dept: s.dept || '', updatedAt: Date.now() });
  if (proof) rec.file = proof.name;
  // The owner's edit goes back for checking; the research head's edit keeps its status.
  if (!seesRnd() || !r.id) { rec.state = seesRnd() ? 'ok' : 'pending'; rec.note = ''; }
  if (seesRnd() && !r.id) Object.assign(rec, { vBy: S.uid, vAt: Date.now() });
  const btn = f.querySelector('.pri'); btn.disabled = true;
  try {
    let id = r.id;
    if (id) await updateDoc(D('research', id), rec); else { rec.at = Date.now(); rec.by = S.uid; id = (await addDoc(C('research'), rec)).id; }
    if (proof) await setDoc(D('rfiles', id), { ...proof, uid: owner, at: Date.now() });
    const i = R.findIndex(x => x.id === id), full = withYears({ ...(i >= 0 ? R[i] : {}), ...rec, id }); if (i >= 0) R[i] = full; else R.push(full);
    form = null; proof = null; toast(r.id ? 'Saved.' : seesRnd() ? 'Added and verified.' : 'Added. The research head will check it.'); rr();
  } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
}
function report() {
  const A = F.ay || ay || CAY(), L = R.filter(r => counts(r) && r.ay === A), col = S.college || {};
  const sec = Object.entries(TYPES).map(([k, t]) => { const M = L.filter(r => r.type === k).sort((a, b) => String(a.date).localeCompare(String(b.date))); if (!M.length) return '';
    const fs = t[2].filter(f => f !== 'title');
    return `<h3>${esc(t[0])} (${M.length})</h3><table><thead><tr><th>#</th><th>Faculty</th><th>${esc(label(k, 'title'))}</th>${fs.map(f => `<th>${esc(label(k, f))}</th>`).join('')}</tr></thead><tbody>${M.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(nm(r))}</td><td>${esc(r.title)}</td>${fs.map(f => `<td>${esc(val(r, f))}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }).join('');
  const pub = L.filter(isPub), sumT = [['Publications (journal, conference, book, chapter)', pub.length], ['In Scopus / Web of Science', pub.filter(r => /scopus|web of science/i.test(r.index || '')).length], ['Patents filed / published / granted', ['Filed', 'Published', 'Granted'].map(s => L.filter(r => r.type === 'pat' && r.pstat === s).length).join(' / ')],
    ['Funded projects (amount)', `${L.filter(r => r.type === 'proj').length} (${rs(sum(L.filter(r => r.type === 'proj'), 'amount'))})`], ['Consultancy (amount)', `${L.filter(r => r.type === 'cons').length} (${rs(sum(L.filter(r => r.type === 'cons'), 'amount'))})`], ['PhD scholars guided', L.filter(r => r.type === 'phd').length],
    ['Faculty who reported', `${new Set(L.map(r => r.uid)).size} of ${teach().length}`], ['Entries verified', `${L.filter(r => r.state === 'ok').length} of ${L.length}`]];
  printDoc(`Research report ${A}`, `<h2>Research &amp; development report · Academic year ${esc(A)}</h2><p class="muted">${esc(col.name || '')} · generated ${dt(today())}. Returned entries are left out; entries not yet verified are included and marked in the register.</p>
    <table><tbody>${sumT.map(([a, b]) => `<tr><td>${esc(a)}</td><td class="r"><b>${esc(b)}</b></td></tr>`).join('')}</tbody></table>${sec || '<p>No entries for this year.</p>'}
    <div class="sig"><div>Research head</div><div>IQAC / NBA coordinator</div><div>Principal / Director</div></div>`);
}
document.addEventListener('click', async e => {
  if (S.view !== 'research') return; const b = e.target.closest('button,[data-rdtab]'); if (!b) return;
  const id = b.dataset.rde || b.dataset.rdv || b.dataset.rdr || b.dataset.rdd || b.dataset.rdf, r = id && R.find(x => x.id === id);
  try {
    if (b.dataset.rdtab) { tab = b.dataset.rdtab; rr(); return; }
    if (b.dataset.rdt) { form = { type: b.dataset.rdt }; proof = null; rr(); return; }
    const a = b.dataset.rd;
    if (a === 'add') { form = {}; proof = null; rr(); scrollTo(0, 0); return; }
    if (a === 'close') { form = null; proof = null; rr(); return; }
    if (a === 'clear') { F = { q: '', type: '', dept: '', ay: '', state: '', who: '' }; rr(); return; }
    if (a === 'csv') { const L = filt(R), fs = [...new Set(Object.values(TYPES).flatMap(t => t[2]))]; csv('research-register.csv', [['Faculty', 'Department', 'Type', 'Academic year', 'Financial year', ...fs.map(f => FIELDS[f][0]), 'Points', 'Status'], ...L.map(r => [nm(r), r.dept || '', tp(r.type)[0], r.ay, r.fy, ...fs.map(f => f === 'date' ? r.date || '' : r[f] ?? ''), points(r), STATE[r.state || 'pending'][0]])]); return; }
    if (a === 'print') { report(); return; }
    if (a === 'ask' || a === 'askquiet') { const A = ay || CAY(), have = new Set(R.filter(x => x.ay === A).map(x => x.uid)); askToggle('rnd', { title: `Update your research record for ${A}`, page: 'Research & development', link: '#research', src: 'research', msg: 'Please add your publications, patents, projects, consultancy, PhD guidance, awards and talks for this academic year, with proof, in Research & development → Add research.', pre: a === 'askquiet' ? teach().filter(s => !have.has(s.id)).map(s => s.id) : [] }); rr(); return; }
    if (b.dataset.rde && r) { form = { type: r.type, r }; proof = null; rr(); scrollTo(0, 0); return; }
    if (b.dataset.rdf && r) { const s = await getDoc(D('rfiles', r.id)); if (s.exists()) openData(s.data().data, s.data().name); else toast('The file is not there any more.', true); return; }
    if (b.dataset.rdv && r) { await updateDoc(D('research', r.id), { state: 'ok', note: '', vBy: S.uid, vAt: Date.now() }); Object.assign(r, { state: 'ok', note: '' }); toast('Verified.'); rr(); return; }
    if (b.dataset.rdr && r) { ret = ret === r.id ? '' : r.id; rr(); setTimeout(() => document.querySelector(`[data-rdret="${r.id}"] input`)?.focus(), 30); return; }
    if (b.dataset.rdd && r) { if (!confirm2(b)) return; await deleteDoc(D('research', r.id)); if (r.file) { try { await deleteDoc(D('rfiles', r.id)); } catch (_) {} } R = R.filter(x => x.id !== r.id); toast('Deleted.'); rr(); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'research') return; const f = e.target;
  if (f.id === 'rdForm') { e.preventDefault(); save(f); return; }
  if (f.dataset.rdret) { e.preventDefault(); const r = R.find(x => x.id === f.dataset.rdret), note = f.note.value.trim(); if (!r || !note) return;
    try { await updateDoc(D('research', r.id), { state: 'back', note, vBy: S.uid, vAt: Date.now() }); Object.assign(r, { state: 'back', note }); ret = '';
      await postNews({ kind: 'research', title: 'Research entry returned: ' + r.title.slice(0, 60), text: note, link: '#research', aud: ['uid:' + r.uid] }); toast('Returned. They will see your note when they log in.'); rr(); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('change', async e => {
  if (S.view !== 'research') return; const t = e.target;
  if (t.id === 'rdAy') { ay = t.value; rr(); return; }
  if (t.dataset.rdq) { F[t.dataset.rdq] = t.value; rr(); return; }
  if (t.id === 'rdFile' && t.files[0]) { try { proof = await prepare(t.files[0]); document.getElementById('rdFileName').textContent = proof.name; } catch (x) { toast(x.message, true); t.value = ''; } }
});
document.addEventListener('input', e => { if (S.view === 'research' && e.target.id === 'rdQ') { F.q = e.target.value; clearTimeout(window.__rdT); window.__rdT = setTimeout(() => { rr(); const i = document.getElementById('rdQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
