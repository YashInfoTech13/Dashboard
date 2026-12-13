// Which modules a college has. The Yash main admin picks them when opening the college (and can change them later).
// colleges/{cid}.mods = [view keys] → only those (plus CORE); no mods → every module (how older colleges such as SNBP stay).
import { S, esc } from './core.js?v=202612132339';
import { ALWAYS } from './tabpick.js?v=202612132339';

export const CORE = [...ALWAYS, 'directory', 'people', 'roles', 'settings', 'platform'];
// Student pages follow the staff module they come from.
const STU = { mytests: 'tests', myexams: 'examcell', myresults: 'marks', myfees: 'fees', myfeedback: 'feedback', mycerts: 'certs', myplace: 'placement', mycard: 'idcards', myhelp: 'helpdesk', mynotices: 'notices', my: 'home' };
export const modsOf = c => (c && Array.isArray(c.mods) ? c.mods : null);
export function modOk(k, c = S.college) {
  const m = modsOf(c); if (!m) return true;
  const base = STU[k] || k;
  return CORE.includes(base) || m.includes(base);
}
const groups = () => { const out = []; let cur = null; for (const n of S.navList || []) { if (n.length === 1) { cur = { name: n[0], items: [] }; out.push(cur); continue; } if (cur && !CORE.includes(n[0])) cur.items.push(n); } return out.filter(g => g.items.length && g.name !== 'Yash main console'); };
export const allMods = () => groups().flatMap(g => g.items.map(n => n[0]));

// The picker, for the new-college form and the edit form. crm = the college's Admission CRM link, if any.
export function modsField(mods, crm = '', id = 'mp') {
  const all = !Array.isArray(mods), on = new Set(all ? allMods() : mods);
  return `<fieldset class="modpick" data-modpick><legend>Modules for this college</legend>
    <label class="chk"><input type="radio" name="${id}Mode" value="all"${all ? ' checked' : ''}> All modules, including new ones as they are added</label>
    <label class="chk"><input type="radio" name="${id}Mode" value="pick"${all ? '' : ' checked'}> Only the modules ticked below</label>
    <div class="tabgrid modgrid"${all ? ' hidden' : ''}>${groups().map(g => `<div><label class="chk"><input type="checkbox" data-modgrp${g.items.every(n => on.has(n[0])) ? ' checked' : ''}> <b>${esc(g.name)}</b></label>${g.items.map(([k, t]) => `<label class="chk"><input type="checkbox" name="${id}" value="${k}"${on.has(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>`).join('')}
      <p class="sm mut wide">Always on: Home, profile, notices, helpdesk, ID cards, documents, directory, People & accounts, Roles & access and College settings. Student pages follow their module (Placements with Training & Placement, Fees with Fees & accounts…).</p>
      <div class="wide row"><button type="button" data-modall="1">Tick all</button><button type="button" data-modall="0">Clear</button></div></div>
    <div class="fgrid" style="margin-top:10px"><div class="wide"><label class="chk"><input type="checkbox" name="${id}Crm"${crm ? ' checked' : ''}> Admission CRM link for this college</label>
      <input name="${id}CrmUrl" type="url" maxlength="300" placeholder="https://…/admin/login" value="${esc(crm)}"${crm ? '' : ' hidden'}><span class="sm mut">Shows after Home for the college admin, and for staff HR gives it to. Never for students.</span></div></div></fieldset>`;
}
// null = all modules; else the ticked list.
export const readMods = (f, id = 'mp') => { const m = f.querySelector(`[name=${id}Mode]:checked`); if (!m || m.value !== 'pick') return null; return [...f.querySelectorAll(`[name=${id}]:checked`)].map(i => i.value); };
export const readCrm = (f, id = 'mp') => { const on = f.querySelector(`[name=${id}Crm]`); const u = (f.querySelector(`[name=${id}CrmUrl]`) || {}).value || ''; return on && on.checked && /^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : ''; };
export const crmLink = url => ({ id: 'admission-crm', title: 'Admission CRM', url });

document.addEventListener('change', e => {
  const box = e.target.closest('[data-modpick]'); if (!box) return;
  if (/Mode$/.test(e.target.name)) box.querySelector('.modgrid').hidden = e.target.value !== 'pick';
  if (/Crm$/.test(e.target.name)) { const u = box.querySelector('[name$=CrmUrl]'); u.hidden = !e.target.checked; if (e.target.checked) u.focus(); }
  if (e.target.hasAttribute('data-modgrp')) e.target.closest('div').querySelectorAll('input[type=checkbox]:not([data-modgrp])').forEach(i => { i.checked = e.target.checked; });
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-modall]'); if (!b) return;
  b.closest('[data-modpick]').querySelectorAll('.modgrid input[type=checkbox]').forEach(i => { i.checked = b.dataset.modall === '1'; });
});
