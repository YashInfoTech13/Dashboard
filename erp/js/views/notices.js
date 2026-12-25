// Notices — circulars from the Principal, admins and HODs.
import { audPicker, readAud, postNews } from '../tpnews.js?v=202612251127';
import { collection, doc, addDoc, deleteDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, fmt, lvlOf, isApprover, isHod, isManager, canNotice, av, toast, errMsg, byUid } from '../core.js?v=202612251127';

const AUD = a => a === 'all' ? 'Everyone' : a === 'students' ? 'All students' : a === 'campus' ? 'Staff and students' : a === 'teaching' ? 'Teaching staff' : a === 'nonteaching' ? 'Non-teaching staff' : 'Department: ' + String(a).slice(5);
export function visibleNotices() {
  const me = S.me, L = lvlOf(me), T = today();
  return S.notices.filter(n => (!n.expires || n.expires >= T) && (n.audience === 'all' || n.audience === 'campus' || isApprover(me) || n.by === S.uid
    || (n.audience === 'teaching' && ['faculty', 'hod', 'principal'].includes(L)) || (n.audience === 'nonteaching' && L === 'staff')
    || (String(n.audience).startsWith('dept:') && n.audience.slice(5) === me.dept)))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0));
}
export const noticeHtml = n => `<article class="card notice${n.pinned ? ' pin' : ''}"><div class="row" style="justify-content:space-between">${n.pinned ? '<span class="tag wip">📌 Pinned</span>' : '<span></span>'}<span class="sm mut">${esc(AUD(n.audience))}</span></div>
  <h3>${esc(n.title)}</h3><p class="body">${esc(n.body)}</p><div class="ph sm">${av(n.by, n.byName, 28)}<span class="mut">${esc(n.byName)} · ${new Date(n.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}${n.expires ? ' · until ' + fmt(n.expires) : ''}</span>
  ${n.by === S.uid || isManager(S.me) ? `<span style="margin-left:auto" class="row"><button class="sm" data-pin="${n.id}">${n.pinned ? 'Unpin' : 'Pin'}</button><button class="sm" data-delnote="${n.id}">Delete</button></span>` : ''}</div></article>`;

const canSpot = me => !!me && !me.student && ((me.perms || []).some(p => ['tp', 'hr', 'exams'].includes(p)) || S.isSuper);
export default {
  render(el) {
    const me = S.me, list = visibleNotices(), hodOnly = isHod(me) && !isApprover(me);
    el.innerHTML = `<div class="vhead"><div><h1>Notices</h1><p class="mut">Circulars and announcements for staff.</p></div></div>
    ${canNotice(me) ? `<details class="card compose"${list.length ? '' : ' open'}><summary><b>+ Post a notice</b></summary>
      <form id="ntForm" class="fgrid" style="margin-top:12px"><div class="wide"><label for="ntTitle">Title</label><input id="ntTitle" required maxlength="120"></div>
      <div class="wide"><label for="ntBody">Message</label><textarea id="ntBody" rows="4" required maxlength="2000"></textarea></div>
      <div><label for="ntAud">Who should see it</label><select id="ntAud">${hodOnly ? `<option value="dept:${esc(me.dept || '')}">My department (${esc(me.dept || '')})</option>` : `<option value="all">All staff</option><option value="campus">Staff and students</option><option value="students">All students</option><option value="teaching">Teaching staff</option><option value="nonteaching">Non-teaching staff</option>${[...new Set(S.staff.map(s => s.dept).filter(Boolean))].map(d => `<option value="dept:${esc(d)}">Department: ${esc(d)}</option>`).join('')}`}</select></div>
      <div><label for="ntExp">Show until (optional)</label><input id="ntExp" type="date" min="${today()}"></div>
      <div><label class="chk"><input type="checkbox" id="ntPin"> Pin to top</label></div>
      <div class="wide"><label class="chk"><input type="checkbox" id="ntPop"> Also pop it up and show it in the Home spotlight</label><div id="ntAudBox" hidden>${audPicker(['all'])}</div></div>
      <div class="save wide"><button class="pri">Post notice</button></div></form></details>` : canSpot(me) ? `<details class="card compose"><summary><b>+ Post to the spotlight</b></summary>
      <form id="spForm" class="fgrid" style="margin-top:12px"><div class="wide"><label for="spTitle">Headline</label><input id="spTitle" required maxlength="100"></div>
      <div class="wide"><label for="spText">Details</label><textarea id="spText" rows="3" maxlength="300"></textarea></div>
      <div><label for="spKind">Type</label><select id="spKind"><option value="notice">Announcement</option><option value="event">Event</option><option value="hackathon">Hackathon / competition</option><option value="training">Training</option></select></div>
      <div><label for="spUntil">Show until</label><input id="spUntil" type="date" min="${today()}"></div>
      <div class="wide">${audPicker(['all'])}</div><div class="save wide"><button class="pri">Post</button></div></form></details>` : ''}
    ${list.length ? list.map(noticeHtml).join('') : '<p class="card mut">No notices right now.</p>'}`;
  }
};
document.addEventListener('change', e => { if (e.target.id === 'ntPop') document.getElementById('ntAudBox').hidden = !e.target.checked; });
document.addEventListener('submit', async e => {
  if (e.target.id === 'spForm') { e.preventDefault(); const g = id => document.getElementById(id), aud = readAud(e.target); if (!aud.length) { toast('Tick who should get it.', true); return; }
    const ok = await postNews({ kind: g('spKind').value, title: g('spTitle').value.trim(), text: g('spText').value.trim(), aud, until: g('spUntil').value || '' }); if (ok) { e.target.reset(); toast('Posted. It pops up for the people you chose.'); } else toast('Could not post. Check your role allows it.', true); return; }
  if (e.target.id !== 'ntForm') return; e.preventDefault();
  const g = id => document.getElementById(id), v = { title: g('ntTitle').value.trim(), body: g('ntBody').value.trim(), aud: g('ntAud').value, exp: g('ntExp').value || '', pin: g('ntPin').checked, pop: g('ntPop').checked, who: readAud(e.target) };
  if (v.pop && !v.who.length) { toast('Tick who should get the pop-up.', true); return; }
  try {
    // Read everything first: the list redraws as soon as the notice is saved.
    await addDoc(C('notices'), { title: v.title.slice(0, 120), body: v.body.slice(0, 2000), audience: v.aud, expires: v.exp, pinned: v.pin, by: S.uid, byName: S.me.name, at: Date.now() });
    const pop = v.pop ? await postNews({ kind: 'notice', title: v.title.slice(0, 100), text: v.body.slice(0, 300), aud: v.who, until: v.exp }) : false;
    const f = g('ntForm'); if (f) { f.reset(); g('ntAudBox').hidden = true; }
    toast(pop ? 'Notice posted and popped up for the people you chose.' : v.pop ? 'Notice posted, but the pop-up could not be sent.' : 'Notice posted.');
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-pin],[data-delnote]'); if (!b || !e.target.closest('#view')) return;
  try {
    if (b.dataset.pin) { const n = S.notices.find(x => x.id === b.dataset.pin); await updateDoc(D('notices', n.id), { pinned: !n.pinned }); }
    else { if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Tap to confirm'; setTimeout(() => { b.dataset.ok = ''; b.textContent = 'Delete'; }, 3500); return; } await deleteDoc(D('notices', b.dataset.delnote)); toast('Notice deleted.'); }
  } catch (x) { toast(errMsg(x), true); }
});
