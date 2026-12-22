// Links to outside systems (for example the admission CRM) that only chosen staff see. Never shown to students.
// settings.extLinks = [{ id, title, url, note }]; staff.extLinks = [ids]. College admins see every link.
import { S, esc, setting, isManager, safeUrl } from './core.js?v=202612221951';

export const allLinks = () => (setting('extLinks') || []).filter(l => l && l.id && /^https:\/\//.test(l.url || ''));
export const myLinks = () => { const me = S.me; if (!me || me.student) return []; const all = allLinks(); return S.isSuper || isManager(me) ? all : all.filter(l => (me.extLinks || []).includes(l.id)); };
export const linkBtn = l => `<a class="btn extl" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer"><b>${esc(l.title)}</b> <span aria-hidden="true">↗</span></a>`;
// Home: the links this person has.
export function linksCard() {
  const L = myLinks(); if (!L.length) return '';
  return `<div class="card extcard"><h2 style="margin:0 0 8px">Your links</h2><div class="row" style="flex-wrap:wrap">${L.map(linkBtn).join('')}</div></div>`;
}
// Checkboxes for HR / the admin: which links this person gets.
export function linksPicker(sel = []) {
  const L = allLinks(); if (!L.length) return '';
  const on = new Set(sel);
  return `<fieldset class="tabpick"><legend>Links to give</legend><div class="chks">${L.map(l => `<label class="chk"><input type="checkbox" name="xlink" value="${esc(l.id)}"${on.has(l.id) ? ' checked' : ''}> ${esc(l.title)}</label>`).join('')}</div><p class="sm mut">Only ticked staff see these links. Students never do.</p></fieldset>`;
}
export const readLinks = f => [...f.querySelectorAll('[name=xlink]:checked')].map(i => i.value);
