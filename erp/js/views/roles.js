// Roles & access — the college admin gives each person a designation, a level and the roles they work in.
// A role switches on its modules (HR gets recruitment, joining, logins and documents end to end).
import { allLinks, linksPicker, readLinks } from '../extlinks.js?v=202612261316';
import { auditIn, audit, loadAudit, auditCard, auditReady } from '../audit.js?v=202612261316';
import { setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { tabsField, readTabs } from '../tabpick.js?v=202612261316';
import { writeBatch, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, db, esc, LEVELS, lvlOf, isManager, activeStaff, av, showId, toast, errMsg } from '../core.js?v=202612261316';
import { PERMS, PRESETS, pill, rr } from '../money.js?v=202612261316';
import { pubOf } from '../data.js?v=202612261316';

const DO = { hr: 'Recruitment, New staff joining, logins, documents', hrhead: 'Checks documents, approves joining step', dean: 'Approves new staff, assigns program lead', it: 'Thumb registration step', idcard: 'ID cards for staff and students, scanner',
  exams: 'Exam cell: schedule, seating, hall tickets, online tests, results', accounts: 'Fees, finance', payroll: 'Payroll', purchase: 'Purchase, vendors, assets', admissions: 'Admissions, student logins', library: 'Library, ID cards', tp: 'Training & Placement: drives, eligibility, rounds, offers, joining, reports', iqac: 'Accreditation: NBA SAR and NIRF reports from every module, print-ready' };
let q = '', open = '';
export default {
  keep: () => !!document.querySelector('#roleForm[data-dirty]'),
  render(el) {
    if (!isManager(S.me)) { el.innerHTML = '<p>Only the college admin can change roles.</p>'; return; }
    if (!auditReady()) loadAudit().then(rr);
    const st = activeStaff().filter(s => !q || [s.name, s.role, s.dept, showId(s)].join(' ').toLowerCase().includes(q.toLowerCase()));
    const holders = k => activeStaff().filter(s => (s.perms || []).includes(k));
    el.innerHTML = `<div class="vhead"><div><h1>Roles & access</h1><p class="mut">Give each person their designation and the roles they work in. Each role opens its modules; admins already have everything.</p></div></div>
      <div class="rolegrid">${PERMS.map(([k, n]) => { const h = holders(k); return `<div class="card rcell${h.length ? '' : ' none'}"><b>${n}</b><span class="sm mut">${esc(DO[k] || '')}</span><span class="sm">${h.length ? h.map(s => esc(s.name)).join(', ') : '<i>Nobody yet: admins cover it</i>'}</span></div>`; }).join('')}</div>
      ${linksAdmin()}${auditCard()}
      <div class="ctl card"><div><label for="rlQ">Find a person</label><input id="rlQ" type="search" value="${esc(q)}" placeholder="Name, designation, department…"></div></div>
      <div class="scroll"><table class="staff stack"><thead><tr><th>Name</th><th>Designation · level</th><th>Roles</th><th></th></tr></thead><tbody>
      ${st.map(s => open === s.id ? `<tr><td colspan="4">${form(s)}</td></tr>` : `<tr><td><span class="ph">${av(s.emp, s.name, 30)}<span><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(showId(s))} · ${esc(s.dept || '')}</span></span></span></td>
        <td>${esc(s.role || '—')}<span class="sm mut" style="display:block">${esc((LEVELS.find(l => l.k === lvlOf(s)) || {}).n || '')}${s.limited ? ' · joining (limited access)' : ''}</span></td>
        <td>${['admin', 'subadmin'].includes(lvlOf(s)) ? pill('Everything', 'tl') : (s.perms || []).map(p => pill((PERMS.find(x => x[0] === p) || [p, p])[1])).join(' ') || '<span class="sm mut">Own work only</span>'}</td>
        <td>${lvlOf(s) === 'admin' && lvlOf(S.me) !== 'admin' ? '' : `<button data-rl="${s.id}">Change</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  }
};
// Links to outside systems (e.g. the admission CRM): the admin lists them here and ticks who gets each one.
function linksAdmin() {
  const L = allLinks();
  return `<details class="card"${L.length ? '' : ''}><summary><b>Links for staff</b> <span class="sm mut">${L.length ? L.map(l => esc(l.title)).join(', ') : 'none yet'} · shown only to the staff you tick, never to students</span></summary>
    ${L.length ? `<ul class="tpup" style="margin-top:10px">${L.map(l => `<li><span><b>${esc(l.title)}</b> <span class="sm mut">${esc(l.url)}</span> · ${S.staff.filter(s => (s.extLinks || []).includes(l.id)).length} staff</span><button type="button" data-xl="del:${esc(l.id)}">Remove</button></li>`).join('')}</ul>` : ''}
    <form id="xlForm" class="fgrid" style="margin-top:10px"><div><label>Title</label><input name="t" required maxlength="40" placeholder="e.g. Admission CRM"></div><div><label>Link (https://…)</label><input name="u" type="url" required maxlength="300" pattern="https://.*"></div><div style="align-self:end"><button class="pri">Add link</button></div></form></details>`;
}
function form(s) {
  return `<form id="roleForm" data-id="${s.id}" class="rform"><h3 style="margin:0 0 8px">${esc(s.name)}</h3><div class="fgrid">
    <div><label>Designation</label><input name="role" maxlength="80" value="${esc(s.role || '')}" list="rlDes"><datalist id="rlDes">${PRESETS.map(([n]) => `<option>${esc(n)}</option>`).join('')}<option>Assistant Professor</option><option>Associate Professor</option><option>Professor</option><option>HOD</option><option>Principal</option><option>Office assistant</option></datalist></div>
    <div><label>Level</label><select name="level"${s.id === S.uid ? ' disabled' : ''}>${LEVELS.filter(l => lvlOf(S.me) === 'admin' || l.k !== 'admin').map(l => `<option value="${l.k}"${l.k === lvlOf(s) ? ' selected' : ''}>${l.n}</option>`).join('')}</select></div></div>
    <p class="sm mut" style="margin:10px 0 4px">Quick pick by designation</p><div class="row" style="flex-wrap:wrap">${PRESETS.map(([n, p]) => `<button type="button" class="chip" data-rpre="${esc(n)}|${p.join(',')}">${esc(n)}</button>`).join('')}</div>
    <fieldset class="perms">${PERMS.map(([k, n, d]) => `<label class="chk"><input type="checkbox" name="perm" value="${k}"${(s.perms || []).includes(k) ? ' checked' : ''}> <b>${n}</b> <span class="sm mut">${esc(DO[k] || d)}</span></label>`).join('')}</fieldset>
    ${['admin', 'subadmin'].includes(lvlOf(s)) ? '' : tabsField(s.tabs, lvlOf(s), s.perms || [], s.role) + linksPicker(s.extLinks || [])}
    ${s.limited ? '<label class="chk"><input type="checkbox" name="full"> Give full access now (skips the rest of the joining steps)</label>' : ''}
    <div class="save"><button class="pri">Save roles</button><button type="button" data-rl="">Cancel</button></div></form>`;
}
document.addEventListener('input', e => { if (S.view !== 'roles') return; if (e.target.id === 'rlQ') { q = e.target.value; clearTimeout(window.__rlT); window.__rlT = setTimeout(rr, 250); } const f = e.target.closest('#roleForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('click', e => {
  if (S.view !== 'roles') return;
  const x = e.target.closest('[data-xl]'); if (x) { const id = x.dataset.xl.slice(4); setDoc(D('settings', 'main'), { extLinks: allLinks().filter(l => l.id !== id) }, { merge: true }).then(() => { toast('Link removed.'); rr(); }).catch(y => toast(errMsg(y), true)); return; }
  const b = e.target.closest('[data-rl]'); if (b) { open = b.dataset.rl; rr(); return; }
  const p = e.target.closest('[data-rpre]'); if (p) { const [n, ks] = p.dataset.rpre.split('|'), f = p.closest('form'); f.role.value = n; const want = ks.split(','); for (const i of f.querySelectorAll('[name=perm]')) i.checked = want.includes(i.value); f.dataset.dirty = '1'; }
});
document.addEventListener('submit', async e => {
  if (S.view === 'roles' && e.target.id === 'xlForm') { e.preventDefault(); const t = e.target.t.value.trim(), u = e.target.u.value.trim(); const L = allLinks(), id = (t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'link') + (L.some(l => l.id === t.toLowerCase()) ? '-' + Date.now().toString(36) : '');
    try { await setDoc(D('settings', 'main'), { extLinks: [...L.filter(l => l.id !== id), { id, title: t.slice(0, 40), url: u.slice(0, 300) }] }, { merge: true }); toast(`“${t}” added. Tick it for each person who should see it.`); rr(); } catch (x) { toast(errMsg(x), true); } return; }
  if (S.view !== 'roles' || e.target.id !== 'roleForm') return; e.preventDefault();
  const f = e.target, id = f.dataset.id, s = S.staff.find(x => x.id === id);
  const upd = { role: f.role.value.trim().slice(0, 80), perms: [...f.querySelectorAll('[name=perm]:checked')].map(i => i.value) };
  if (id !== S.uid) upd.level = f.level.value;
  if (f.full && f.full.checked) upd.limited = false;
  if (f.querySelector('[data-tabpick]')) upd.tabs = readTabs(f) || deleteField();
  if (f.querySelector('[name=xlink]')) upd.extLinks = readLinks(f);
  try { const bt = writeBatch(db); bt.update(D('staff', id), upd); bt.set(D('roster', id), pubOf({ ...s, ...upd })); auditIn(bt, 'Roles changed', s.name, `level ${upd.level || s.level || ''} · roles ${(upd.perms || []).join(', ') || 'none'}${upd.limited === false ? ' · full access' : ''}`); await bt.commit(); open = ''; toast(`Roles saved for ${s.name}.`); rr(); } catch (x) { toast(errMsg(x), true); }
});
