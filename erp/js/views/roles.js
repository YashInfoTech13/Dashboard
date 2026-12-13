// Roles & access — the college admin gives each person a designation, a level and the roles they work in.
// A role switches on its modules (HR gets recruitment, joining, logins and documents end to end).
import { writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, db, esc, LEVELS, lvlOf, isManager, activeStaff, av, showId, toast, errMsg } from '../core.js?v=202612132213';
import { PERMS, PRESETS, pill, rr } from '../money.js?v=202612132213';
import { pubOf } from '../data.js?v=202612132213';

const DO = { hr: 'Recruitment, New staff joining, logins, documents', hrhead: 'Checks documents, approves joining step', dean: 'Approves new staff, assigns program lead', it: 'Thumb registration step', idcard: 'ID cards for staff and students, scanner',
  exams: 'Exam cell: schedule, seating, hall tickets, online tests, results', accounts: 'Fees, finance', payroll: 'Payroll', purchase: 'Purchase, vendors, assets', admissions: 'Admissions, student logins', library: 'Library, ID cards', tp: 'Training & Placement: drives, eligibility, rounds, offers, joining, reports' };
let q = '', open = '';
export default {
  keep: () => !!document.querySelector('#roleForm[data-dirty]'),
  render(el) {
    if (!isManager(S.me)) { el.innerHTML = '<p>Only the college admin can change roles.</p>'; return; }
    const st = activeStaff().filter(s => !q || [s.name, s.role, s.dept, showId(s)].join(' ').toLowerCase().includes(q.toLowerCase()));
    const holders = k => activeStaff().filter(s => (s.perms || []).includes(k));
    el.innerHTML = `<div class="vhead"><div><h1>Roles & access</h1><p class="mut">Give each person their designation and the roles they work in. Each role opens its modules; admins already have everything.</p></div></div>
      <div class="rolegrid">${PERMS.map(([k, n]) => { const h = holders(k); return `<div class="card rcell${h.length ? '' : ' none'}"><b>${n}</b><span class="sm mut">${esc(DO[k] || '')}</span><span class="sm">${h.length ? h.map(s => esc(s.name)).join(', ') : '<i>Nobody yet: admins cover it</i>'}</span></div>`; }).join('')}</div>
      <div class="ctl card"><div><label for="rlQ">Find a person</label><input id="rlQ" type="search" value="${esc(q)}" placeholder="Name, designation, department…"></div></div>
      <div class="scroll"><table class="staff stack"><thead><tr><th>Name</th><th>Designation · level</th><th>Roles</th><th></th></tr></thead><tbody>
      ${st.map(s => open === s.id ? `<tr><td colspan="4">${form(s)}</td></tr>` : `<tr><td><span class="ph">${av(s.emp, s.name, 30)}<span><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(showId(s))} · ${esc(s.dept || '')}</span></span></span></td>
        <td>${esc(s.role || '—')}<span class="sm mut" style="display:block">${esc((LEVELS.find(l => l.k === lvlOf(s)) || {}).n || '')}${s.limited ? ' · joining (limited access)' : ''}</span></td>
        <td>${['admin', 'subadmin'].includes(lvlOf(s)) ? pill('Everything', 'tl') : (s.perms || []).map(p => pill((PERMS.find(x => x[0] === p) || [p, p])[1])).join(' ') || '<span class="sm mut">Own work only</span>'}</td>
        <td>${lvlOf(s) === 'admin' && lvlOf(S.me) !== 'admin' ? '' : `<button data-rl="${s.id}">Change</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  }
};
function form(s) {
  return `<form id="roleForm" data-id="${s.id}" class="rform"><h3 style="margin:0 0 8px">${esc(s.name)}</h3><div class="fgrid">
    <div><label>Designation</label><input name="role" maxlength="80" value="${esc(s.role || '')}" list="rlDes"><datalist id="rlDes">${PRESETS.map(([n]) => `<option>${esc(n)}</option>`).join('')}<option>Assistant Professor</option><option>Associate Professor</option><option>Professor</option><option>HOD</option><option>Principal</option><option>Office assistant</option></datalist></div>
    <div><label>Level</label><select name="level"${s.id === S.uid ? ' disabled' : ''}>${LEVELS.filter(l => lvlOf(S.me) === 'admin' || l.k !== 'admin').map(l => `<option value="${l.k}"${l.k === lvlOf(s) ? ' selected' : ''}>${l.n}</option>`).join('')}</select></div></div>
    <p class="sm mut" style="margin:10px 0 4px">Quick pick by designation</p><div class="row" style="flex-wrap:wrap">${PRESETS.map(([n, p]) => `<button type="button" class="chip" data-rpre="${esc(n)}|${p.join(',')}">${esc(n)}</button>`).join('')}</div>
    <fieldset class="perms">${PERMS.map(([k, n, d]) => `<label class="chk"><input type="checkbox" name="perm" value="${k}"${(s.perms || []).includes(k) ? ' checked' : ''}> <b>${n}</b> <span class="sm mut">${esc(DO[k] || d)}</span></label>`).join('')}</fieldset>
    ${s.limited ? '<label class="chk"><input type="checkbox" name="full"> Give full access now (skips the rest of the joining steps)</label>' : ''}
    <div class="save"><button class="pri">Save roles</button><button type="button" data-rl="">Cancel</button></div></form>`;
}
document.addEventListener('input', e => { if (S.view !== 'roles') return; if (e.target.id === 'rlQ') { q = e.target.value; clearTimeout(window.__rlT); window.__rlT = setTimeout(rr, 250); } const f = e.target.closest('#roleForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('click', e => {
  if (S.view !== 'roles') return;
  const b = e.target.closest('[data-rl]'); if (b) { open = b.dataset.rl; rr(); return; }
  const p = e.target.closest('[data-rpre]'); if (p) { const [n, ks] = p.dataset.rpre.split('|'), f = p.closest('form'); f.role.value = n; const want = ks.split(','); for (const i of f.querySelectorAll('[name=perm]')) i.checked = want.includes(i.value); f.dataset.dirty = '1'; }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'roles' || e.target.id !== 'roleForm') return; e.preventDefault();
  const f = e.target, id = f.dataset.id, s = S.staff.find(x => x.id === id);
  const upd = { role: f.role.value.trim().slice(0, 80), perms: [...f.querySelectorAll('[name=perm]:checked')].map(i => i.value) };
  if (id !== S.uid) upd.level = f.level.value;
  if (f.full && f.full.checked) upd.limited = false;
  try { const bt = writeBatch(db); bt.update(D('staff', id), upd); bt.set(D('roster', id), pubOf({ ...s, ...upd })); await bt.commit(); open = ''; toast(`Roles saved for ${s.name}.`); rr(); } catch (x) { toast(errMsg(x), true); }
});
