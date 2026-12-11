// Documents & experience — each staff member keeps their own file (certificates, IDs, experience) ready for
// joining checks and academic visits (NAAC, AICTE, university LIC). HR and Head HR verify; everyone sees the status.
import { getDoc, getDocs, setDoc, addDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, setting, toast, errMsg, isApprover, isManager, activeStaff, lvlName, av, showId, fmt, today } from '../core.js?v=202612111625';
import { has, tabs, pill, empty, csv, printDoc, rr, confirm2 } from '../money.js?v=202612111625';
import { prepare, thumb, openData } from '../files.js?v=202612111625';

export const canCheck = () => has('hr') || has('hrhead') || isApprover(S.me);
export const docList = () => setting('docList') || [];
export const SECS = ['Personal', 'Academic', 'Professional', 'Other'];
export const KIND_EXP = ['Teaching', 'Industry', 'Research', 'Administration'];
// Status of one item: missing, submitted (waiting for a check), verified, back (sent back with a note).
export function stOf(d, k) {
  const it = d && d.items && d.items[k], v = d && d.ver && d.ver[k];
  if (!it) return 'missing'; if (v && (v.at || 0) >= (it.at || 0)) return v.ok ? 'verified' : 'back'; return 'submitted';
}
export function docSummary(d) {
  const L = docList(), req = L.filter(x => x.req), st = k => stOf(d, k);
  const upReq = req.filter(x => st(x.k) !== 'missing').length, ver = L.filter(x => st(x.k) === 'verified').length, back = L.filter(x => st(x.k) === 'back').length;
  return { req: req.length, upReq, missing: req.filter(x => st(x.k) === 'missing'), ver, back, up: L.filter(x => st(x.k) !== 'missing').length, total: L.length, pct: req.length ? Math.round(upReq / req.length * 100) : 100, ready: req.every(x => st(x.k) === 'verified') };
}
const months = (a, b) => { if (!a) return 0; const [y1, m1] = a.split('-').map(Number), e = b || today().slice(0, 7), [y2, m2] = e.split('-').map(Number); return Math.max(0, (y2 - y1) * 12 + (m2 - m1)); };
export const expYears = (list, kind) => Math.round((list || []).filter(x => !kind || x.kind === kind).reduce((s, x) => s + months(x.from, x.current ? '' : x.to), 0) / 12 * 10) / 10;

let tab = 'mine', mine = null, all = null, who = '', other = null, expForm = false;
async function loadMine() { try { const s = await getDoc(D('sdocs', S.uid)); mine = s.exists() ? s.data() : {}; } catch (x) { mine = {}; toast(errMsg(x), true); } rr(); }
async function loadAll() { try { const s = await getDocs(C('sdocs')); all = {}; s.docs.forEach(d => { all[d.id] = d.data(); }); } catch (x) { all = {}; toast(errMsg(x), true); } rr(); }
async function loadOther(uid) { try { const s = await getDoc(D('sdocs', uid)); other = s.exists() ? s.data() : {}; } catch (x) { other = {}; toast(errMsg(x), true); } rr(); }
export async function myDocs() { if (mine === null) { try { const s = await getDoc(D('sdocs', S.uid)); mine = s.exists() ? s.data() : {}; } catch (_) { mine = {}; } } return mine; }

const ICON = { missing: ['○', 'Not uploaded', ''], submitted: ['◔', 'Waiting for check', 'wip'], verified: ['✓', 'Verified', 'tl'], back: ['✗', 'Sent back', 'cl'] };
const ring = (p, label) => `<div class="ring" style="--p:${p}"><b>${p}%</b><span>${label}</span></div>`;

export default {
  render(el) {
    const T = [['mine', 'My documents'], ['exp', 'My experience']];
    if (canCheck()) T.push(['all', 'All staff files']);
    if (isManager(S.me)) T.push(['list', 'Checklist']);
    if (S.me.virtual && tab !== 'all' && tab !== 'list') tab = 'all';
    if (!T.some(t => t[0] === tab)) tab = 'mine';
    if (mine === null && !S.me.virtual) { mine = {}; loadMine(); }
    if (tab === 'all' && all === null) { all = {}; loadAll(); }
    el.innerHTML = `<div class="vhead"><div><h1>Documents & experience</h1><p class="mut">Keep certificates, IDs and experience in one place, verified once and ready for any academic visit.</p></div>${tabs(S.me.virtual ? T.filter(t => !['mine', 'exp'].includes(t[0])) : T, tab, 'data-dt')}</div>
      ${tab === 'mine' ? checklist(mine, true) : tab === 'exp' ? expView(mine, true) : tab === 'all' ? (who ? one() : allView()) : listForm()}`;
  }
};

function checklist(d, self, uid) {
  const sm = docSummary(d), check = !self && canCheck();
  return `<div class="card docsum"><div class="row" style="gap:22px;align-items:center">${ring(sm.pct, 'required')}<div><h2 style="margin:0">${sm.ready ? 'Visit-ready: every required document is verified' : sm.missing.length ? `${sm.missing.length} required document${sm.missing.length > 1 ? 's' : ''} still to upload` : 'All required documents uploaded'}</h2>
    <p class="sm mut">${sm.up} of ${sm.total} uploaded · ${sm.ver} verified${sm.back ? ` · <b class="bad">${sm.back} sent back</b>` : ''}. Photos are shrunk automatically; PDFs up to 700 KB, or paste a Drive link.</p></div></div></div>
    <div class="docgrid">${SECS.map(sec => { const items = docList().filter(x => (x.sec || 'Other') === sec); if (!items.length) return ''; return `<div class="card dsec"><h3>${sec}</h3><ul>${items.map(x => { const s = stOf(d, x.k), [ic, lab, cls] = ICON[s], it = (d.items || {})[x.k], v = (d.ver || {})[x.k];
      return `<li class="ds-${s}"><span class="dic ${cls}" title="${lab}">${ic}</span><div><b>${esc(x.n)}${x.req ? ' <i class="req">required</i>' : ''}</b>
        <span class="sm mut">${it ? (it.link ? 'Link' : esc(it.name || '')) + ' · ' + new Date(it.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Not uploaded'}${s === 'verified' && v ? ' · verified by ' + esc(v.byName || '') : ''}</span>
        ${s === 'back' && v && v.note ? `<span class="sm bad">“${esc(v.note)}”</span>` : ''}
        <div class="acts">${it ? `<button data-dv="${uid || S.uid}:${x.k}">View</button>` : ''}${self || has('hr') ? `<label class="btn up">${it ? 'Replace' : 'Upload'}<input type="file" accept="image/*,application/pdf" data-up="${uid || S.uid}:${x.k}" hidden></label><button data-dl="${uid || S.uid}:${x.k}" title="Paste a Google Drive or other link">Link</button>` : ''}
        ${check && it && s !== 'verified' ? `<button class="pri" data-ver="${x.k}:1">Verify</button><button data-ver="${x.k}:0">Send back</button>` : ''}</div></div></li>`; }).join('')}</ul></div>`; }).join('')}</div>`;
}
function expView(d, self) {
  const list = d.exp || [];
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">Experience</h2><p class="sm mut">Total ${expYears(list)} years · ${KIND_EXP.map(k => `${k.toLowerCase()} ${expYears(list, k)}`).join(' · ')}</p></div>${self ? '<button class="pri" data-ex="add">+ Add experience</button>' : ''}</div>
    ${self && expForm ? `<form id="exForm" class="fgrid card inset"><div><label>Organisation</label><input name="org" required maxlength="100"></div><div><label>Designation</label><input name="role" required maxlength="80"></div>
      <div><label>Nature</label><select name="kind">${KIND_EXP.map(k => `<option>${k}</option>`).join('')}</select></div><div><label>From</label><input name="from" type="month" required max="${today().slice(0, 7)}"></div>
      <div><label>To</label><input name="to" type="month" max="${today().slice(0, 7)}"></div><div><label class="chk"><input type="checkbox" name="current"> I work here now</label></div>
      <div class="wide"><label>Main work (subjects taught, responsibilities)</label><input name="note" maxlength="200"></div><div class="wide"><button class="pri">Save</button> <button type="button" data-ex="add">Cancel</button></div></form>` : ''}
    ${list.length ? `<table class="mini"><thead><tr><th>Organisation</th><th>Designation</th><th>Nature</th><th>Period</th><th class="r">Years</th>${self ? '<th></th>' : ''}</tr></thead><tbody>${list.map((x, i) => `<tr><td>${esc(x.org)}${x.note ? `<span class="sm mut" style="display:block">${esc(x.note)}</span>` : ''}</td><td>${esc(x.role)}</td><td>${esc(x.kind)}</td><td>${esc(x.from)} – ${x.current ? 'now' : esc(x.to || '')}</td><td class="r">${Math.round(months(x.from, x.current ? '' : x.to) / 12 * 10) / 10}</td>${self ? `<td><button data-ex="del:${i}">Remove</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="mut">No experience added yet.' + (self ? ' Add every previous job, including this college.' : '') + '</p>'}</div>`;
}
function allView() {
  const st = activeStaff();
  const rows = st.map(s => ({ s, d: all[s.id] || {}, sm: docSummary(all[s.id] || {}) }));
  const ready = rows.filter(r => r.sm.ready).length, waiting = rows.reduce((a, r) => a + docList().filter(x => stOf(r.d, x.k) === 'submitted').length, 0);
  return `<div class="kpis k4"><div><span class="mut sm">Visit-ready staff</span><b>${ready} / ${rows.length}</b></div><div><span class="mut sm">Documents waiting for a check</span><b>${waiting}</b></div>
    <div><span class="mut sm">Required uploads missing</span><b>${rows.reduce((a, r) => a + r.sm.missing.length, 0)}</b></div><div><span class="mut sm">Average teaching experience</span><b>${rows.length ? Math.round(rows.reduce((a, r) => a + expYears(r.d.exp, 'Teaching'), 0) / rows.length * 10) / 10 : 0} yrs</b></div></div>
    <div class="row" style="margin:10px 0"><button data-dx="csv">Faculty profile for NAAC (CSV)</button><button data-dx="status">Document status (CSV)</button></div>
    <div class="scroll"><table class="staff stack"><thead><tr><th>Name</th><th>Designation</th><th>Required</th><th>Verified</th><th>Waiting</th><th>Experience</th><th></th></tr></thead><tbody>
    ${rows.map(({ s, d, sm }) => `<tr><td><span class="ph">${av(s.emp, s.name, 30)}<span><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(showId(s))}</span></span></span></td><td>${esc(s.role || lvlName(s))}<span class="sm mut" style="display:block">${esc(s.dept || '')}</span></td>
      <td>${sm.upReq}/${sm.req} <span class="mbar${sm.pct < 100 ? ' warn' : ''}"><i style="width:${sm.pct}%"></i></span></td><td>${sm.ver}${sm.ready ? ' ' + pill('Visit-ready', 'tl') : ''}</td><td>${docList().filter(x => stOf(d, x.k) === 'submitted').length || '—'}${sm.back ? ' · ' + pill(sm.back + ' sent back', 'cl') : ''}</td>
      <td>${expYears(d.exp)} yrs</td><td><button data-who="${s.id}">Open file</button></td></tr>`).join('')}</tbody></table></div>`;
}
function one() {
  const s = S.staff.find(x => x.id === who) || {}, d = other || {};
  if (other === null) { other = {}; loadOther(who); }
  return `<div class="row" style="justify-content:space-between;margin-bottom:12px"><div><button class="link" data-who="">← All staff files</button><h2 style="margin:4px 0">${esc(s.name || '')} <span class="sm mut">${esc(s.role || '')} · ${esc(s.dept || '')}</span></h2></div><button data-dx="print">Print staff file</button></div>
    ${checklist(d, false, who)}${expView(d, false)}`;
}
function listForm() {
  return `<form id="dlForm" class="card"><h2>Document checklist</h2><p class="sm mut">One document per line: <b>Section | Document name | required</b>. Sections: ${SECS.join(', ')}. Leave out “required” for optional documents.</p>
    <textarea name="t" rows="18" style="width:100%;font-family:ui-monospace,Menlo,monospace">${esc(docList().map(x => `${x.sec || 'Other'} | ${x.n}${x.req ? ' | required' : ''}`).join('\n'))}</textarea><div class="save"><button class="pri">Save checklist</button></div></form>`;
}
function dossier(s, d) {
  const sm = docSummary(d), p = all && all[s.id] ? all[s.id] : d;
  printDoc('Staff file · ' + s.name, `<h2>Staff file</h2><div class="grid"><div><b>${esc(s.name)}</b></div><div>Employee ID: ${esc(showId(s))}</div><div>${esc(s.role || '')}</div><div>${esc(s.dept || '')}</div><div>Experience: ${expYears(p.exp)} years (teaching ${expYears(p.exp, 'Teaching')})</div><div>Documents verified: ${sm.ver} of ${sm.total}</div></div>
    <h3>Documents</h3><table><thead><tr><th>Section</th><th>Document</th><th>Status</th><th>Checked by</th></tr></thead><tbody>${docList().map(x => { const st = stOf(d, x.k), v = (d.ver || {})[x.k]; return `<tr><td>${esc(x.sec)}</td><td>${esc(x.n)}${x.req ? ' *' : ''}</td><td>${ICON[st][1]}</td><td>${st === 'verified' && v ? esc(v.byName || '') + ', ' + new Date(v.at).toLocaleDateString('en-IN') : ''}</td></tr>`; }).join('')}</tbody></table>
    <h3>Experience</h3><table><thead><tr><th>Organisation</th><th>Designation</th><th>Nature</th><th>Period</th><th class="r">Years</th></tr></thead><tbody>${(p.exp || []).map(x => `<tr><td>${esc(x.org)}</td><td>${esc(x.role)}</td><td>${esc(x.kind)}</td><td>${esc(x.from)} – ${x.current ? 'now' : esc(x.to || '')}</td><td class="r">${Math.round(months(x.from, x.current ? '' : x.to) / 12 * 10) / 10}</td></tr>`).join('') || '<tr><td colspan="5">None recorded</td></tr>'}</tbody></table>
    <div class="sig"><div>Head HR</div><div>Principal / Director</div></div>`);
}

async function saveItem(uid, k, item, file) {
  const ref = D('sdocs', uid), cur = uid === S.uid ? (mine || {}) : (other || {}), old = (cur.items || {})[k];
  let fileId = '';
  if (file) { const r = await addDoc(C('sfiles'), { uid, k, name: file.name, type: file.type, size: file.size, data: file.data, at: Date.now(), by: S.uid }); fileId = r.id; }
  const it = { ...item, at: Date.now(), ...(fileId ? { fileId } : {}) }, upd = { uid, items: { [k]: it }, updatedAt: Date.now() };
  if (uid === S.uid) upd.name = S.me.name;
  if (k === 'photo' && file && file.photo) upd.photo = file.photo;
  await setDoc(ref, upd, { merge: true });
  if (old && old.fileId) deleteDoc(D('sfiles', old.fileId)).catch(() => {});
  const tgt = uid === S.uid ? (mine = mine || {}) : (other = other || {}); tgt.items = { ...(tgt.items || {}), [k]: it }; if (upd.photo) tgt.photo = upd.photo;
}

document.addEventListener('change', async e => {
  if (S.view !== 'documents') return; const i = e.target.closest('input[data-up]'); if (!i || !i.files[0]) return;
  const [uid, k] = i.dataset.up.split(':'), f = i.files[0], lab = i.closest('label');
  try {
    lab.classList.add('busy'); const p = await prepare(f);
    if (k === 'photo' && /^image\//.test(f.type)) p.photo = await thumb(f);
    await saveItem(uid, k, { name: p.name, type: p.type, size: p.size }, p); toast('Uploaded. HR will check it.'); rr();
  } catch (x) { toast(x.message || errMsg(x), true); }
  lab.classList.remove('busy');
});
document.addEventListener('click', async e => {
  if (S.view !== 'documents') return;
  const t = e.target.closest('[data-dt]'); if (t) { tab = t.dataset.dt; who = ''; if (tab === 'all') all = null; rr(); return; }
  const w = e.target.closest('[data-who]'); if (w) { who = w.dataset.who; other = null; rr(); window.scrollTo(0, 0); return; }
  const b = e.target.closest('button[data-dv],button[data-dl],button[data-ver],button[data-ex],button[data-dx]'); if (!b) return;
  try {
    if (b.dataset.dv) {
      const [uid, k] = b.dataset.dv.split(':'), d = uid === S.uid ? mine : other, it = (d.items || {})[k];
      if (it.link) { window.open(it.link, '_blank', 'noopener'); return; }
      const f = await getDoc(D('sfiles', it.fileId)); if (f.exists()) openData(f.data().data, it.name); else toast('That file is no longer stored. Upload it again.', true);
    }
    if (b.dataset.dl) {
      const [uid, k] = b.dataset.dl.split(':'), u = (prompt('Paste the link to this document (Google Drive, OneDrive…). Make sure HR can open it.') || '').trim();
      if (!u) return; if (!/^https:\/\//.test(u)) { toast('Use a link that starts with https://', true); return; }
      await saveItem(uid, k, { link: u.slice(0, 500), name: 'Link' }); toast('Link saved.'); rr();
    }
    if (b.dataset.ver) {
      const [k, ok] = b.dataset.ver.split(':'); let note = '';
      if (ok === '0') { note = (prompt('What needs fixing? (They will see this note.)') || '').trim(); if (!note) return; }
      const v = { ok: ok === '1', note: note.slice(0, 200), at: Date.now(), by: S.uid, byName: S.me.name };
      await setDoc(D('sdocs', who), { ver: { [k]: v }, updatedAt: Date.now() }, { merge: true });
      other.ver = { ...(other.ver || {}), [k]: v }; if (all && all[who]) all[who].ver = other.ver; toast(ok === '1' ? 'Verified.' : 'Sent back with your note.'); rr();
    }
    if (b.dataset.ex === 'add') { expForm = !expForm; rr(); }
    else if (b.dataset.ex && b.dataset.ex.startsWith('del:')) { if (!confirm2(b, 'Tap again to remove')) return; const list = (mine.exp || []).slice(); list.splice(+b.dataset.ex.slice(4), 1); await setDoc(D('sdocs', S.uid), { uid: S.uid, name: S.me.name, exp: list, updatedAt: Date.now() }, { merge: true }); mine.exp = list; rr(); }
    if (b.dataset.dx === 'print') dossier(S.staff.find(x => x.id === who) || {}, other || {});
    if (b.dataset.dx === 'csv') csv('faculty-profile.csv', [['Name', 'Employee ID', 'Designation', 'Department', 'Total experience (yrs)', 'Teaching', 'Industry', 'Research', 'Required documents verified', 'Visit-ready'], ...activeStaff().map(s => { const d = all[s.id] || {}, sm = docSummary(d); return [s.name, showId(s), s.role, s.dept, expYears(d.exp), expYears(d.exp, 'Teaching'), expYears(d.exp, 'Industry'), expYears(d.exp, 'Research'), `${docList().filter(x => x.req && stOf(d, x.k) === 'verified').length}/${sm.req}`, sm.ready ? 'Yes' : 'No']; })]);
    if (b.dataset.dx === 'status') csv('document-status.csv', [['Name', 'Employee ID', ...docList().map(x => x.n)], ...activeStaff().map(s => [s.name, showId(s), ...docList().map(x => ICON[stOf(all[s.id] || {}, x.k)][1])])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'documents') return; const f = e.target;
  try {
    if (f.id === 'exForm') {
      e.preventDefault(); const x = { org: f.org.value.trim(), role: f.role.value.trim(), kind: f.kind.value, from: f.from.value, to: f.current.checked ? '' : f.to.value, current: f.current.checked, note: f.note.value.trim() };
      if (!x.current && !x.to) { toast('Add the end month, or tick “I work here now”.', true); return; }
      if (x.to && x.to < x.from) { toast('The end month is before the start month.', true); return; }
      const list = [...(mine.exp || []), x].sort((a, b) => b.from.localeCompare(a.from));
      await setDoc(D('sdocs', S.uid), { uid: S.uid, name: S.me.name, exp: list, updatedAt: Date.now() }, { merge: true }); mine.exp = list; expForm = false; toast('Experience saved.'); rr();
    }
    if (f.id === 'dlForm') {
      e.preventDefault(); const used = new Set(), list = [];
      for (const line of f.t.value.split('\n')) {
        const [a, b, c] = line.split('|').map(x => (x || '').trim()); if (!a || !b) continue;
        const sec = SECS.find(x => x.toLowerCase() === a.toLowerCase()) || 'Other', old = docList().find(x => x.n.toLowerCase() === b.toLowerCase());
        let k = old ? old.k : b.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'doc'; while (used.has(k)) k += 'x'; used.add(k);
        list.push({ k, n: b.slice(0, 80), sec, ...(/^req/i.test(c || '') ? { req: 1 } : {}) });
      }
      if (!list.length) { toast('Add at least one document.', true); return; }
      await setDoc(D('settings', 'main'), { docList: list }, { merge: true }); toast('Checklist saved.');
    }
  } catch (x) { toast(errMsg(x), true); }
});
