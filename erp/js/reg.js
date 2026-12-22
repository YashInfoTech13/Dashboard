// Register engine for the add-on modules (Alumni, Activities, Committees, Infrastructure, Student support, Green campus,
// Staff development). Each module is a list of typed entries with proof, checked by the people responsible, filtered,
// counted, printed and downloaded. Data: colleges/{cid}/reg/{id} = { mod, type, …fields, uid, state }, proof in regfiles/{id}.
import { getDocs, addDoc, updateDoc, deleteDoc, setDoc, getDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, activeStaff, isManager } from './core.js?v=202612221951';
import { has, tabs, pill, empty, csv, printDoc, confirm2, rs, rr } from './money.js?v=202612221951';
import { prepare, openData } from './files.js?v=202612221951';
import { ayOf, CAY, ayAdd } from './accdata.js?v=202612221951';
import { className } from './academics.js?v=202612221951';

// Common fields: [label, kind, options]
export const FD = {
  title: ['Title', 'text'], date: ['Date', 'date'], to: ['Till', 'date'], level: ['Level', 'sel', ['International', 'National', 'State', 'University', 'District', 'Institute']],
  place: ['Place', 'text'], org: ['Organised by', 'text'], pos: ['Result', 'sel', ['Winner', 'Runner-up', 'Third', 'Participated', 'Special mention']],
  stu: ['Student', 'stu'], team: ['Other students in the team', 'text'], staff: ['Staff member', 'staff'], n: ['Participants', 'num'], amount: ['Amount (₹)', 'num'],
  hours: ['Hours', 'num'], mode: ['Mode', 'sel', ['Offline', 'Online', 'Hybrid']], notes: ['Notes', 'area'], link: ['Link (if any)', 'text'], agency: ['Agency', 'text']
};
const STATE = { pending: ['Awaiting check', 'wip'], ok: ['Verified', 'tl'], back: ['Returned', 'cl'] };
const ST = {}; // per module view state
let STU = null;
const loadStu = async () => { if (STU) return STU; try { STU = (await getDocs(C('students'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left').sort((a, b) => (a.name || '').localeCompare(b.name || '')); } catch (_) { STU = []; } return STU; };
const dt = d => (d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function makeRegister(M) {
  const st = ST[M.key] = { R: null, key: '', busy: false, tab: '', form: null, file: null, ret: '', F: { q: '', type: '', ay: '', state: '' } };
  const editor = () => S.isSuper || isManager(S.me) || (M.perms || []).some(p => has(p));
  const T = t => M.types[t] || ['Entry', 'Entry', ['title', 'date'], {}, '•'];
  const fdef = f => (M.fields || {})[f] || FD[f] || [f, 'text'];
  const lab = (t, f) => (T(t)[3] || {})[f] || fdef(f)[0];
  const who = r => r.name || ((S.staff || []).find(x => x.id === r.uid) || {}).name || '—';
  const val = (r, f) => { const k = fdef(f)[1]; return k === 'stu' ? (r.sname || '') : k === 'staff' ? (r.staffName || '') : k === 'date' ? (r[f] ? dt(r[f]) : '') : f === 'amount' && r.amount ? rs(r.amount) : (r[f] ?? ''); };
  const reload = async () => {
    if (st.busy) return; st.busy = true;
    try { st.R = (await getDocs(query(C('reg'), where('mod', '==', M.key)))).docs.map(d => { const r = { id: d.id, ...d.data() }; r.ay = r.date ? ayOf(r.date) : ''; return r; }); st.key = S.cid; if (Object.values(M.types).some(t => t[2].some(f => fdef(f)[1] === 'stu'))) await loadStu(); }
    catch (x) { st.R = []; toast(errMsg(x), true); }
    st.busy = false; rr();
  };
  const filt = L => { const q = st.F.q.toLowerCase(); return L.filter(r => (!q || JSON.stringify([r.title, r.sname, r.staffName, r.name, r.org, r.place, r.agency]).toLowerCase().includes(q)) && (!st.F.type || r.type === st.F.type) && (!st.F.ay || r.ay === st.F.ay) && (!st.F.state || (r.state || 'pending') === st.F.state)); };
  function table(L, mine) {
    if (!L.length) return `<p class="mut">${mine ? 'Nothing added yet.' : 'No entries match.'}</p>`;
    const ed = editor();
    return `<div class="scroll"><table class="staff rdtab"><thead><tr><th>Type</th><th>Details</th><th>Date</th>${M.verify ? '<th>Status</th>' : ''}<th></th></tr></thead><tbody>
      ${L.map(r => { const t = T(r.type), det = t[2].filter(f => !['title', 'date', 'notes'].includes(f) && val(r, f) !== '').map(f => `${lab(r.type, f)}: ${val(r, f)}`).join(' · ');
        const can = ed || (r.uid === S.uid && r.state !== 'ok');
        return `<tr class="${r.state === 'back' ? 'rdret' : ''}"><td>${esc(t[1])}</td><td><b>${esc(r.title || r.sname || '')}</b>${det ? `<br><span class="sm mut">${esc(det)}</span>` : ''}${!mine && M.selfAdd ? `<br><span class="sm mut">Added by ${esc(who(r))}</span>` : ''}${r.state === 'back' && r.note ? `<br><span class="sm rdnote">Returned: ${esc(r.note)}</span>` : ''}</td>
          <td>${dt(r.date)}</td>${M.verify ? `<td>${pill(STATE[r.state || 'pending'][0], STATE[r.state || 'pending'][1])}</td>` : ''}
          <td class="rdacts">${r.file ? `<button class="link sm" data-rgf="${r.id}">Proof</button>` : ''}${can ? `<button class="link sm" data-rge="${r.id}">Edit</button>` : ''}
          ${ed && M.verify && r.state !== 'ok' ? `<button class="link sm" data-rgv="${r.id}">Verify</button>` : ''}${ed && M.verify && r.state !== 'back' ? `<button class="link sm" data-rgr="${r.id}">Return</button>` : ''}
          ${can ? `<button class="link sm" data-rgd="${r.id}">Delete</button>` : ''}${st.ret === r.id ? `<form class="rdretf" data-rgret="${r.id}"><input name="note" required maxlength="300" placeholder="What needs fixing?"><button class="pri sm">Send back</button></form>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function chooser() {
    const ks = Object.keys(M.types);
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">What are you adding?</h2><button data-rg="close">Close</button></div>
      <div class="rdtypes">${ks.filter(k => !M.types[k][5] || editor()).map(k => `<button class="rdtype" data-rgt="${k}"><span aria-hidden="true">${M.types[k][4]}</span><b>${esc(M.types[k][0])}</b><small>${esc(M.types[k][6] || '')}</small></button>`).join('')}</div></div>`;
  }
  function form() {
    const r = st.form.r || {}, t = T(st.form.type);
    const inp = f => { const [, kind, opts] = fdef(f), v = r[f] ?? '', l = lab(st.form.type, f), req = f === 'title' || f === 'date' || (t[7] || []).includes(f) ? ' required' : '';
      if (kind === 'sel') return `<div><label>${esc(l)}</label><select name="${f}"><option value="">—</option>${opts.map(o => `<option${v === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
      if (kind === 'stu') return `<div class="wide"><label>${esc(l)}${req ? ' *' : ''}</label><select name="${f}"${req}><option value="">—</option>${(STU || []).map(s => `<option value="${esc(s.id)}"${r.sid === s.id ? ' selected' : ''}>${esc(s.name)} · ${esc(className((S.classes || []).find(c => c.id === s.classId)) || '')}</option>`).join('')}</select></div>`;
      if (kind === 'staff') return `<div><label>${esc(l)}</label><select name="${f}"><option value="">—</option>${activeStaff().map(s => `<option value="${esc(s.id)}"${(r.staffId || (!r.id && s.id === S.uid ? s.id : '')) === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>`;
      if (kind === 'area') return `<div class="wide"><label>${esc(l)}</label><textarea name="${f}" rows="3" maxlength="1500">${esc(v)}</textarea></div>`;
      return `<div class="${f === 'title' ? 'wide' : ''}"><label>${esc(l)}${req ? ' *' : ''}</label><input name="${f}" type="${kind === 'num' ? 'number' : kind === 'date' ? 'date' : 'text'}"${kind === 'num' ? ' min="0" step="any"' : ''} maxlength="300" value="${esc(v)}"${req}></div>`; };
    return `<form class="card" id="rgForm"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${r.id ? 'Edit' : 'Add'} · ${esc(t[0])}</h2><button type="button" data-rg="close">Close</button></div>
      ${r.state === 'back' && r.note ? `<p class="rdback"><b>Returned:</b> ${esc(r.note)}</p>` : ''}<div class="fgrid">${t[2].map(inp).join('')}
      ${M.proof === false ? '' : `<div class="wide"><label>Proof (photo or PDF under 700 KB)</label><div class="row"><label class="btn up">${r.file || st.file ? 'Replace file' : 'Upload file'}<input type="file" id="rgFile" accept="image/*,application/pdf" hidden></label><span class="sm mut" id="rgFileName">${esc(st.file ? st.file.name : r.file || 'No file yet')}</span></div></div>`}</div>
      ${M.verify && !editor() ? '<p class="sm mut">It is checked by the person responsible; if anything needs fixing it comes back to you with a note.</p>' : ''}
      <div class="save"><button class="pri">${r.id ? 'Save changes' : 'Add'}</button></div></form>`;
  }
  const view = {
    render(el) {
      if (!st.R || st.key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
      const ed = editor();
      if (!ed && !M.selfAdd) { el.innerHTML = empty(`${esc(M.title)} is kept by ${esc(M.keeper || 'the college admin')}.`); return; }
      const mine = st.R.filter(r => r.uid === S.uid), pend = st.R.filter(r => (r.state || 'pending') === 'pending');
      const TB = ed ? [['dash', 'Overview'], ...(M.verify ? [['verify', `To verify${pend.length ? ' · ' + pend.length : ''}`]] : []), ['all', 'All records'], ...(M.selfAdd ? [['mine', 'Added by me']] : [])] : [];
      if (!st.tab || (!ed && st.tab !== 'mine')) st.tab = ed ? 'dash' : 'mine';
      const ays = [...new Set([CAY(), ...st.R.map(r => r.ay).filter(Boolean)])].sort().reverse(), A = st.F.ay || CAY();
      const sel = (k, opts, l) => `<div><label>${l}</label><select data-rgq="${k}"><option value="">All</option>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${st.F[k] === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
      const ctl = `<div class="ctl card hrf"><div><label>Search</label><input data-rgs value="${esc(st.F.q)}" placeholder="Search…"></div>${Object.keys(M.types).length > 1 ? sel('type', Object.entries(M.types).map(([k, t]) => [k, t[0]]), 'Type') : ''}${sel('ay', ays, 'Academic year')}${M.verify ? sel('state', [['pending', 'Awaiting check'], ['ok', 'Verified'], ['back', 'Returned']], 'Status') : ''}</div>`;
      const yearL = st.R.filter(r => r.state !== 'back' && (!st.F.ay ? r.ay === CAY() : r.ay === st.F.ay));
      el.innerHTML = `<div class="vhead"><div><h1>${esc(M.title)}</h1><p class="mut">${esc(M.intro)}</p></div>
        <div class="acts">${ed ? '<button data-rg="csv">Download CSV</button><button data-rg="print">Print report</button>' : ''}<button class="pri" data-rg="add">${esc(M.addLabel || 'Add')}</button></div></div>
        ${st.form ? (st.form.type ? form() : chooser()) : ''}${TB.length ? tabs(TB, st.tab, 'data-rgtab') : ''}
        ${st.tab === 'mine' ? `${mine.some(r => r.state === 'back') ? '<div class="card rdbackc"><b>Some entries were returned to you.</b> Fix them and save.</div>' : ''}${table(mine, true)}`
          : st.tab === 'dash' ? `<div class="row" style="margin-bottom:10px"><div><label>Academic year</label><select data-rgq="ay">${ays.map(y => `<option value="${y}"${y === A ? ' selected' : ''}>${y}${y === CAY() ? ' (current)' : ''}</option>`).join('')}</select></div></div>
              <div class="tpk">${M.kpis(yearL, st.R).map(([v, t]) => `<div class="card"><b>${v}</b><span>${esc(t)}</span></div>`).join('')}</div>${M.extra ? M.extra(yearL, st.R) : ''}
              <div class="card"><h3>By type · ${esc(A)}</h3><div class="scroll"><table class="staff"><thead><tr><th>Type</th>${[0, 1, 2].map(k => `<th>${ayAdd(A, -k)}</th>`).join('')}</tr></thead><tbody>${Object.entries(M.types).map(([k, t]) => `<tr><td>${esc(t[0])}</td>${[0, 1, 2].map(j => `<td>${st.R.filter(r => r.type === k && r.ay === ayAdd(A, -j) && r.state !== 'back').length || '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`
          : st.tab === 'verify' ? table(pend) : `${ctl}<p class="sm mut">${filt(st.R).length} entries</p>${table(filt(st.R).sort((a, b) => String(b.date).localeCompare(String(a.date))))}`}`;
    }
  };
  function report() {
    const A = st.F.ay || CAY(), L = st.R.filter(r => r.ay === A && r.state !== 'back');
    printDoc(`${M.title} ${A}`, `<h2>${esc(M.title)} · Academic year ${esc(A)}</h2><table><tbody>${M.kpis(L, st.R).map(([v, t]) => `<tr><td>${esc(t)}</td><td class="r"><b>${esc(String(v).replace(/<[^>]+>/g, ''))}</b></td></tr>`).join('')}</tbody></table>
      ${Object.entries(M.types).map(([k, t]) => { const R = L.filter(r => r.type === k).sort((a, b) => String(a.date).localeCompare(String(b.date))); if (!R.length) return ''; const fs = t[2].filter(f => f !== 'notes');
        return `<h3>${esc(t[0])} (${R.length})</h3><table><thead><tr><th>#</th>${fs.map(f => `<th>${esc(lab(k, f))}</th>`).join('')}${M.verify ? '<th>Status</th>' : ''}</tr></thead><tbody>${R.map((r, i) => `<tr><td>${i + 1}</td>${fs.map(f => `<td>${esc(val(r, f))}</td>`).join('')}${M.verify ? `<td>${STATE[r.state || 'pending'][0]}</td>` : ''}</tr>`).join('')}</tbody></table>`; }).join('') || '<p>No entries for this year.</p>'}
      <div class="sig"><div>Prepared by</div><div>IQAC coordinator</div><div>Principal / Director</div></div>`);
  }
  async function save(f) {
    const t = T(st.form.type), r = st.form.r || {}, rec = { mod: M.key, type: st.form.type };
    for (const k of t[2]) { const el = f[k]; if (!el) continue; const kind = fdef(k)[1], v = el.value.trim();
      if (kind === 'stu') { const s = (STU || []).find(x => x.id === v); rec.sid = v; rec.sname = s ? s.name : ''; rec.classId = s ? s.classId || '' : ''; }
      else if (kind === 'staff') { const s = activeStaff().find(x => x.id === v); rec.staffId = v; rec.staffName = s ? s.name : ''; }
      else rec[k] = kind === 'num' ? (v === '' ? '' : Math.max(0, +v)) : v.slice(0, kind === 'area' ? 1500 : 300); }
    if (!rec.title && !rec.sid) { toast('Fill in the title.', true); return; }
    if (!rec.date) { toast('Fill in the date.', true); return; }
    const owner = r.uid || S.uid; Object.assign(rec, { uid: owner, name: r.name || (S.me || {}).name || '', dept: r.dept || (S.me || {}).dept || '', updatedAt: Date.now() });
    if (st.file) rec.file = st.file.name;
    if (M.verify) { if (!editor()) { rec.state = 'pending'; rec.note = ''; } else if (!r.id) rec.state = 'ok'; } else rec.state = 'ok';
    const btn = f.querySelector('.pri'); btn.disabled = true;
    try {
      let id = r.id;
      if (id) await updateDoc(D('reg', id), rec); else { rec.at = Date.now(); rec.by = S.uid; id = (await addDoc(C('reg'), rec)).id; }
      if (st.file) await setDoc(D('regfiles', id), { ...st.file, uid: owner, mod: M.key, at: Date.now() });
      const i = st.R.findIndex(x => x.id === id), full = { ...(i >= 0 ? st.R[i] : {}), ...rec, id, ay: rec.date ? ayOf(rec.date) : '' }; if (i >= 0) st.R[i] = full; else st.R.push(full);
      st.form = null; st.file = null; toast(r.id ? 'Saved.' : 'Added.'); rr();
    } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
  }
  document.addEventListener('click', async e => {
    if (S.view !== M.key) return; const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.rge || b.dataset.rgv || b.dataset.rgr || b.dataset.rgd || b.dataset.rgf, r = id && st.R.find(x => x.id === id);
    try {
      if (b.dataset.rgtab) { st.tab = b.dataset.rgtab; rr(); return; }
      if (b.dataset.rgt) { st.form = { type: b.dataset.rgt }; st.file = null; rr(); return; }
      const a = b.dataset.rg;
      if (a === 'add') { const ks = Object.keys(M.types).filter(k => !M.types[k][5] || editor()); st.form = ks.length === 1 ? { type: ks[0] } : {}; st.file = null; rr(); scrollTo(0, 0); return; }
      if (a === 'close') { st.form = null; rr(); return; }
      if (a === 'print') { report(); return; }
      if (a === 'csv') { const L = filt(st.R), fs = [...new Set(Object.values(M.types).flatMap(t => t[2]))]; csv(`${M.key}.csv`, [['Type', 'Academic year', ...fs.map(f => fdef(f)[0]), 'Added by', 'Status'], ...L.map(r => [T(r.type)[0], r.ay, ...fs.map(f => fdef(f)[1] === 'date' ? r[f] || '' : String(val(r, f)).replace(/₹/g, '')), who(r), STATE[r.state || 'pending'][0]])]); return; }
      if (b.dataset.rge && r) { st.form = { type: r.type, r }; st.file = null; rr(); scrollTo(0, 0); return; }
      if (b.dataset.rgf && r) { const s = await getDoc(D('regfiles', r.id)); if (s.exists()) openData(s.data().data, s.data().name); else toast('The file is not there any more.', true); return; }
      if (b.dataset.rgv && r) { await updateDoc(D('reg', r.id), { state: 'ok', note: '', vBy: S.uid, vAt: Date.now() }); Object.assign(r, { state: 'ok', note: '' }); toast('Verified.'); rr(); return; }
      if (b.dataset.rgr && r) { st.ret = st.ret === r.id ? '' : r.id; rr(); return; }
      if (b.dataset.rgd && r) { if (!confirm2(b)) return; await deleteDoc(D('reg', r.id)); if (r.file) { try { await deleteDoc(D('regfiles', r.id)); } catch (_) {} } st.R = st.R.filter(x => x.id !== r.id); toast('Deleted.'); rr(); }
    } catch (x) { toast(errMsg(x), true); }
  });
  document.addEventListener('submit', async e => {
    if (S.view !== M.key) return; const f = e.target;
    if (f.id === 'rgForm') { e.preventDefault(); save(f); return; }
    if (f.dataset.rgret) { e.preventDefault(); const r = st.R.find(x => x.id === f.dataset.rgret), note = f.note.value.trim(); if (!r || !note) return;
      try { await updateDoc(D('reg', r.id), { state: 'back', note, vBy: S.uid, vAt: Date.now() }); Object.assign(r, { state: 'back', note }); st.ret = ''; toast('Returned with your note.'); rr(); } catch (x) { toast(errMsg(x), true); } }
  });
  document.addEventListener('change', async e => {
    if (S.view !== M.key) return; const t = e.target;
    if (t.dataset.rgq) { st.F[t.dataset.rgq] = t.value; rr(); return; }
    if (t.id === 'rgFile' && t.files[0]) { try { st.file = await prepare(t.files[0]); document.getElementById('rgFileName').textContent = st.file.name; } catch (x) { toast(x.message, true); t.value = ''; } }
  });
  document.addEventListener('input', e => { if (S.view === M.key && e.target.hasAttribute('data-rgs')) { st.F.q = e.target.value; clearTimeout(window.__rgT); window.__rgT = setTimeout(() => { rr(); const i = document.querySelector('[data-rgs]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
  view.editor = editor;
  return view;
}
// Read every entry of one module (for Accreditation, NAAC and returns).
export async function regOf(mod) { try { return (await getDocs(query(C('reg'), where('mod', '==', mod)))).docs.map(d => { const r = { id: d.id, ...d.data() }; r.ay = r.date ? ayOf(r.date) : ''; return r; }).filter(r => r.state !== 'back'); } catch (_) { return []; } }
