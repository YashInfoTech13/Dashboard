// Spotlight: announcements that pop up and rotate on Home, only for the people they are meant for.
// Posted from Notices (admin, principal, HOD, HR, exam cell, placement cell) and automatically by Training & Placement
// for every new drive, internship or hackathon and every offer. Each post carries audience tags (aud):
// all · staff · students · lvl:<level> · dept:<department> · cls:<classId> · prog:<program> · year:<year>.
// The security rules let a person read a post only when one of their own tags is on it.
import { getDocs, query, where, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S, esc } from './core.js?v=202612261426';
import { classById } from './academics.js?v=202612261426';

let news = null, key = '', idx = 0, timer = null, shown = '';
const kinds = { notice: ['Announcement', '#0F1E4A'], event: ['Event', '#D98A00'], drive: ['New opening', '#2D6BFF'], internship: ['Internship', '#0E9F8E'], hackathon: ['Hackathon', '#8A4DFF'], training: ['Training', '#D98A00'], offer: ['Placed', '#E0457B'], result: ['Winner', '#E0457B'], ask: ['Action needed', '#C2410C'], research: ['Research', '#6D28D9'], budget: ['Budget alert', '#B91C1C'], class: ['Class update', '#0B6E70'] };
// The tags that describe the signed-in person (must match the rules).
export function myTags() {
  const me = S.me || {};
  if (me.parent) return ['parents', 'pcls:' + me.classId, 'uid:' + S.uid];
  if (me.student) { const c = classById(me.classId) || {}; return ['all', 'students', 'uid:' + S.uid, 'cls:' + me.classId, ...(c.program ? ['prog:' + c.program] : []), ...(c.year ? ['year:' + c.year] : [])]; }
  return ['all', 'staff', 'lvl:' + (me.level || 'faculty'), 'uid:' + S.uid, ...(me.dept ? ['dept:' + me.dept] : [])];
}
export async function postNews(item) { try { await addDoc(C('spot'), { ...item, aud: item.aud && item.aud.length ? item.aud : ['all'], at: Date.now(), by: S.uid, byName: (S.me || {}).name || '' }); news = null; return true; } catch (x) { console.error('Spotlight post failed', x); return false; } }
export async function loadNews() {
  const k = S.cid + '|' + S.uid; if (news && key === k) return news;
  key = k; const t = new Date().toISOString().slice(0, 10);
  try { news = (await getDocs(query(C('spot'), where('aud', 'array-contains-any', myTags())))).docs.map(d => ({ id: d.id, ...d.data() })).filter(n => !n.until || n.until >= t).sort((a, b) => b.at - a.at).slice(0, 12); } catch (_) { news = []; }
  return news;
}
export const resetNews = () => { news = null; };
// Audience picker used by Notices and Training & Placement.
export function audPicker(pre = ['all']) {
  const on = new Set(pre), cb = (v, t) => `<label class="chk"><input type="checkbox" name="aud" value="${esc(v)}"${on.has(v) ? ' checked' : ''}> ${esc(t)}</label>`;
  const depts = [...new Set((S.staff || []).map(s => s.dept).filter(Boolean))].sort(), progs = [...new Set((S.classes || []).map(c => c.program).filter(Boolean))].sort(), years = [...new Set((S.classes || []).map(c => c.year).filter(Boolean))].sort();
  return `<fieldset class="audpick"><legend>Pop up for</legend><div class="chks">${cb('all', 'Everyone')}${cb('staff', 'All staff')}${cb('students', 'All students')}${cb('lvl:faculty', 'Teaching staff')}${cb('lvl:hod', 'HODs')}${cb('lvl:principal', 'Principal')}${cb('lvl:staff', 'Non-teaching staff')}</div>
    ${depts.length ? `<details><summary>Departments</summary><div class="chks">${depts.map(d => cb('dept:' + d, d)).join('')}</div></details>` : ''}
    ${progs.length ? `<details><summary>Programs (students)</summary><div class="chks">${progs.map(p => cb('prog:' + p, p)).join('')}</div></details>` : ''}
    ${years.length ? `<details><summary>Year (students)</summary><div class="chks">${years.map(y => cb('year:' + y, 'Year ' + y)).join('')}</div></details>` : ''}
    ${(S.classes || []).length ? `<details><summary>Classes</summary><div class="chks">${S.classes.map(c => cb('cls:' + c.id, c.name || c.id)).join('')}</div></details>` : ''}</fieldset>`;
}
export const readAud = f => [...f.querySelectorAll('[name=aud]:checked')].map(i => i.value).slice(0, 30);
const ini = (t) => esc(String(t || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase());
const go = n => n.link || (['notice', 'event'].includes(n.kind) ? (S.me && S.me.student ? '#mynotices' : '#notices') : S.me && S.me.student ? '#myplace' : '#placement');
function slide(n, i, all) {
  const [label, col] = kinds[n.kind] || kinds.drive;
  return `<div class="tpn-slide${i === idx ? ' on' : ''}" style="--c:${col}" aria-hidden="${i !== idx}"><span class="tpn-logo">${ini(n.company || n.byName || n.title)}</span>
    <div class="tpn-txt"><span class="tpn-k">${label}${n.company && n.kind !== 'notice' ? ' · ' + esc(n.company) : n.byName ? ' · ' + esc(n.byName) : ''}</span><b>${esc(n.title)}</b><span>${esc(n.text || '')}</span></div>
    <a class="btn tpn-go" href="${go(n)}">${S.me && S.me.student && ['drive', 'internship', 'hackathon', 'training'].includes(n.kind) ? 'Apply now' : 'Open'}</a></div>`;
}
// The rotating banner for Home (staff and students).
export function newsBanner() {
  if (!news || !news.length) return '';
  if (idx >= news.length) idx = 0;
  return `<section class="tpn" aria-label="Placement news" aria-live="polite"><div class="tpn-head"><span class="tpn-pulse" aria-hidden="true"></span><b>Spotlight</b><span class="tpn-dots">${news.map((_, i) => `<button class="${i === idx ? 'on' : ''}" data-tpn="${i}" aria-label="News ${i + 1}"></button>`).join('')}</span></div>
    <div class="tpn-stage">${news.map((n, i) => slide(n, i, news)).join('')}</div></section>`;
}
function rotate() { clearInterval(timer); if (!news || news.length < 2) return; timer = setInterval(() => { const el = document.querySelector('.tpn'); if (!el || document.hidden) return; if (el.matches(':hover')) return; show(idx + 1); }, 5000); }
function show(i) { idx = (i + news.length) % news.length; for (const el of document.querySelectorAll('.tpn')) { el.querySelectorAll('.tpn-slide').forEach((s, j) => { s.classList.toggle('on', j === idx); s.setAttribute('aria-hidden', j !== idx); }); el.querySelectorAll('.tpn-dots button').forEach((b, j) => b.classList.toggle('on', j === idx)); } }
// Call after Home renders: loads news (once), redraws the banner, and pops up anything new since last visit.
export async function mountNews(redraw) {
  const had = news; await loadNews(); if (!had && news.length) redraw();
  rotate();
  if (!news.length || shown === key) return; shown = key;
  const seenKey = 'tpnews:' + key; let seen = 0; try { seen = +localStorage.getItem(seenKey) || 0; } catch (_) {}
  const fresh = news.filter(n => n.at > seen); if (!fresh.length) return;
  try { localStorage.setItem(seenKey, String(news[0].at)); } catch (_) {}
  const d = document.createElement('dialog'); d.className = 'tpn-pop';
  d.innerHTML = `<div class="tpn-pophead"><span class="tpn-pulse" aria-hidden="true"></span><b>New for you</b><button class="link" data-tpnclose aria-label="Close">✕</button></div>
    <ul>${fresh.slice(0, 4).map(n => { const [label, col] = kinds[n.kind] || kinds.drive; return `<li style="--c:${col}"><span class="tpn-logo">${ini(n.company || n.byName || n.title)}</span><div><span class="tpn-k">${label}</span><b>${esc(n.title)}</b><span>${esc(n.text || '')}</span></div></li>`; }).join('')}</ul>
    <div class="tpn-popfoot"><a class="btn pri" href="${go(fresh[0])}" data-tpnclose>Open</a><button data-tpnclose>Later</button></div>`;
  document.body.appendChild(d); d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-tpnclose]')) d.close(); });
  try { d.showModal(); } catch (_) { d.setAttribute('open', ''); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tpn]'); if (b && news) { show(+b.dataset.tpn); rotate(); } });
