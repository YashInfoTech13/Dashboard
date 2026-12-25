// Safety, ICC & anti-ragging (add-on "safety"). For students, parents and staff: a one-tap SOS that alerts security,
// the warden and the safety committee with the phone's location, and a confidential complaint (sexual harassment to the
// Internal Complaints Committee under the POSH Act, ragging to the anti-ragging committee, or any safety issue). A
// complaint can be anonymous: the person keeps a tracking code. Only committee members can read complaints.
// Data: sos/{id} = { uid, name, role, where, lat, lng, acc, status: open|ack|closed, ackName, at },
//       icc/{id} = { kind, text, when, place, anon, uid?, name?, status, notes: [{ t, at }], at }.
import { getDocs, getDoc, addDoc, updateDoc, query, where, arrayUnion, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, isApprover, isManager } from '../core.js?v=202612251253';
import { tabs, pill, empty, rr, has } from '../money.js?v=202612251253';
import { addonsOf } from '../modpick.js?v=202612251253';

export const KINDS = { harass: ['Sexual harassment (ICC)', 'Goes only to the Internal Complaints Committee.'], ragging: ['Ragging', 'Goes to the anti-ragging committee and squad.'], safety: ['Safety on campus', 'Lighting, unsafe place, stalking, theft, bus or hostel safety.'], other: ['Something else', 'Any other issue you do not want to raise in public.'] };
const ST = { received: ['Received', 'wip'], inquiry: ['Under inquiry', 'wip'], action: ['Action taken', 'tl'], closed: ['Closed', ''] };
export const committee = () => S.isSuper || isApprover(S.me) || has('icc');
export const responder = () => committee() || isManager(S.me) || has('gate') || has('hostel');
const role = () => S.me.parent ? 'Parent' : S.me.student ? 'Student' : 'Staff';
const tm = ms => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const codesKey = () => 'icc:' + S.cid + ':' + S.uid;
const myCodes = () => { try { return JSON.parse(localStorage.getItem(codesKey()) || '[]'); } catch (_) { return []; } };
const addCode = c => { try { localStorage.setItem(codesKey(), JSON.stringify([...new Set([c, ...myCodes()])].slice(0, 20))); } catch (_) {} };

let MY = null, CM = null, SOS = null, key = '', busy = false, tab = 'sos', form = '', sending = false, lastSos = null;
async function load() {
  if (busy) return; busy = true;
  try {
    const own = (await getDocs(query(C('icc'), where('uid', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() }));
    const anon = (await Promise.all(myCodes().filter(c => !own.some(o => o.id === c)).map(async c => { try { const d = await getDoc(D('icc', c)); return d.exists() ? { id: d.id, ...d.data() } : null; } catch (_) { return null; } }))).filter(Boolean);
    MY = [...own, ...anon].sort((a, b) => b.at - a.at);
    if (!S.me.student && !S.me.parent && committee()) CM = (await getDocs(C('icc'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || b.at - a.at);
    if (!S.me.student && !S.me.parent && responder()) SOS = (await getDocs(C('sos'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at).slice(0, 50);
  } catch (x) { MY = MY || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetSafety = () => { MY = null; CM = null; SOS = null; key = ''; };
const helplines = `<div class="card"><h2 style="margin-top:0">Helplines (free, 24×7)</h2><ul class="inbox">
  <li><div style="flex:1"><b>Emergency</b> · police, ambulance, fire</div><a class="pri btn" href="tel:112">Call 112</a></li>
  <li><div style="flex:1"><b>Women helpline</b></div><a class="btn" href="tel:181">Call 181</a></li>
  <li><div style="flex:1"><b>National anti-ragging helpline</b></div><a class="btn" href="tel:18001805522">1800-180-5522</a></li></ul></div>`;
function mine() {
  return `<div class="sosbox"><button class="sosbtn" data-sf="sos"${sending ? ' disabled' : ''}>${sending ? 'Sending…' : 'SOS'}</button>
    <div><h2 style="margin:0">Need help now?</h2><p class="mut" style="margin:6px 0 0">Press SOS: security, the warden and the safety committee get an alert with your location at once. For danger to life, also call 112.</p>
    <input id="sfWhere" maxlength="80" placeholder="Where are you? (e.g. Girls Hostel B, 2nd floor)" style="margin-top:10px;width:100%">${lastSos ? `<p class="ok sm" style="margin-top:8px">Alert sent at ${tm(lastSos.at)}. ${lastSos.status === 'ack' ? `<b>${esc(lastSos.ackName || 'Security')} is responding.</b>` : 'Waiting for someone to respond…'}</p>` : ''}</div></div>
    <div class="row" style="justify-content:space-between;margin-top:18px"><h2 style="margin:0">Confidential complaint</h2><button class="pri" data-sf="new">+ Raise a complaint</button></div>
    ${form === 'c' ? `<form class="card" id="sfC"><div class="fgrid"><div class="wide"><label>What is it about?</label><select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select><span class="sm mut" id="sfKh">${KINDS.harass[1]}</span></div>
      <div><label>When did it happen?</label><input name="when" type="date"></div><div><label>Where?</label><input name="place" maxlength="80"></div>
      <div class="wide"><label>What happened *</label><textarea name="text" rows="5" required maxlength="3000" placeholder="Write as much as you are comfortable with: who, what, when. Names of witnesses help."></textarea></div>
      <div class="wide"><label class="chk"><input type="checkbox" name="anon"> Keep my name hidden (anonymous). I will get a tracking code to follow it.</label></div></div>
      <div class="save"><button class="pri">Send to the committee</button><button type="button" data-sf="close">Close</button></div></form>` : ''}
    ${MY.length ? `<div class="card"><h3 style="margin-top:0">My complaints</h3><ul class="inbox">${MY.map(c => `<li><div style="flex:1"><b>${esc(KINDS[c.kind][0])}</b> · ${tm(c.at)}${c.anon ? ` · code <b style="font-family:monospace">${esc(c.id)}</b>` : ''}${(c.notes || []).length ? `<br><span class="sm">Committee: ${esc(c.notes[c.notes.length - 1].t)}</span>` : ''}</div>${pill(ST[c.status][0], ST[c.status][1])}</li>`).join('')}</ul></div>` : ''}
    <form class="row" id="sfCode" style="margin:6px 0 16px"><input name="code" maxlength="30" placeholder="Have a tracking code? Paste it here" style="flex:1"><button>Track</button></form>
    ${helplines}`;
}
function committeeView() {
  const open = (CM || []).filter(c => c.status !== 'closed'), live = (SOS || []).filter(s => s.status !== 'closed');
  const T = [['sos', `SOS alerts${live.length ? ' · ' + live.length : ''}`]]; if (committee()) T.push(['cases', `Complaints${open.length ? ' · ' + open.length : ''}`]); T.push(['me', 'Raise / SOS']);
  if (!T.some(t => t[0] === tab)) tab = T[0][0];
  return `<div class="vhead"><div><h1>Safety, ICC &amp; anti-ragging</h1><p class="mut">SOS alerts with location, and confidential complaints seen only by the committee.</p></div></div>
    <div class="kpis k3"><div><span class="mut sm">Live SOS</span><b class="${live.length ? 'warn' : ''}">${live.length}</b></div><div><span class="mut sm">Open complaints</span><b>${committee() ? open.length : '—'}</b></div><div><span class="mut sm">Closed this year</span><b>${committee() ? (CM || []).filter(c => c.status === 'closed').length : '—'}</b></div></div>
    ${tabs(T, tab, 'data-sft')}
    ${tab === 'sos' ? ((SOS || []).length ? `<div class="scroll"><table class="staff"><thead><tr><th>When</th><th>Who</th><th>Where</th><th>Status</th></tr></thead><tbody>${SOS.map(s => `<tr><td>${tm(s.at)}</td><td><b>${esc(s.name)}</b><br><span class="sm mut">${esc(s.role)}${s.phone ? ' · ' + esc(s.phone) : ''}</span></td><td>${esc(s.where || '')}${s.lat ? `<br><a class="sm" target="_blank" rel="noopener" href="https://maps.google.com/?q=${+s.lat},${+s.lng}">Open map ↗</a> <span class="sm mut">±${Math.round(s.acc || 0)} m</span>` : '<br><span class="sm mut">No location shared</span>'}</td>
      <td>${s.status === 'open' ? `<button class="pri sm" data-sf="ack:${s.id}">I'm responding</button>` : s.status === 'ack' ? `${pill('Responding: ' + (s.ackName || ''), 'wip')} <button class="sm" data-sf="done:${s.id}">Resolved</button>` : pill('Resolved', '')}</td></tr>`).join('')}</tbody></table></div>` : empty('No SOS alerts.'))
    : tab === 'cases' ? ((CM || []).length ? (CM || []).map(c => `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(KINDS[c.kind][0])}</b><span>${pill(ST[c.status][0], ST[c.status][1])}</span></div>
      <p class="sm mut">${tm(c.at)} · ${c.anon ? 'Anonymous' : esc(c.name || '') + ' · ' + esc(c.role || '')}${c.when ? ' · happened ' + esc(c.when) : ''}${c.place ? ' · ' + esc(c.place) : ''}</p><p style="white-space:pre-wrap">${esc(c.text)}</p>
      ${(c.notes || []).map(n => `<div class="reply"><span class="sm mut">${tm(n.at)}</span> ${esc(n.t)}</div>`).join('')}
      <form class="sfN row" data-id="${c.id}" style="margin-top:10px"><select name="st">${Object.entries(ST).map(([k, v]) => `<option value="${k}"${c.status === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select><input name="t" maxlength="500" placeholder="Update for the complainant (they see this)" style="flex:1"><button>Save</button></form></div>`).join('') : empty('No complaints.'))
    : mine()}`;
}
export default {
  render(el) {
    if (!MY || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    el.innerHTML = (S.me.student || S.me.parent || !responder()) ? `<div class="vhead"><div><h1>Safety &amp; SOS</h1><p class="mut">Help in one tap, and a safe way to report harassment, ragging or anything unsafe.</p></div></div>${mine()}` : committeeView();
  }
};
// A banner on every page for security, wardens and the committee while an SOS is live.
let unsubSos = null, sosKey = '';
export function watchSOS() {
  const want = S.cid && S.me && !S.me.student && !S.me.parent && addonsOf(S.college).includes('safety') && responder(), k = want ? S.cid + S.uid : '';
  if (k === sosKey) return; sosKey = k;
  if (unsubSos) { unsubSos(); unsubSos = null; }
  document.getElementById('sosBanner')?.remove();
  if (!want) return;
  unsubSos = onSnapshot(query(C('sos'), where('status', '==', 'open')), sn => {
    let b = document.getElementById('sosBanner'); const L = sn.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!L.length) { b?.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'sosBanner'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    const s = L.sort((x, y) => y.at - x.at)[0];
    b.innerHTML = `<b>SOS</b> ${esc(s.name)} (${esc(s.role)}) · ${esc(s.where || 'location below')} · ${tm(s.at)}${L.length > 1 ? ` · +${L.length - 1} more` : ''}${s.lat ? ` <a target="_blank" rel="noopener" href="https://maps.google.com/?q=${+s.lat},${+s.lng}">Map ↗</a>` : ''} <a href="#safety">Respond</a>`;
  }, () => {});
}
export async function sendSOS(where) {
  const c = await getLoc();
  const rec = { uid: S.uid, name: S.me.name, role: role(), phone: S.me.phone || '', where: String(where || '').trim().slice(0, 80), lat: c ? +c.latitude.toFixed(6) : null, lng: c ? +c.longitude.toFixed(6) : null, acc: c ? Math.round(c.accuracy) : null, status: 'open', at: Date.now() };
  const r = await addDoc(C('sos'), rec); lastSos = { id: r.id, ...rec };
  onSnapshot(D('sos', r.id), sn => { if (sn.exists() && lastSos && lastSos.id === r.id) { lastSos = { id: r.id, ...sn.data() }; rr(); fabStatus(); } }, () => {});
  return { located: !!c };
}
// A red SOS button on every screen, for everyone in a college that has the Safety add-on.
export function mountSOSFab() {
  const want = S.cid && S.me && !S.me.virtual && !S.me.ext && addonsOf(S.college).includes('safety');
  let f = document.getElementById('sosFab');
  if (!want) { f?.remove(); document.getElementById('sosSheet')?.remove(); return; }
  if (f) return;
  f = document.createElement('button'); f.id = 'sosFab'; f.type = 'button'; f.textContent = 'SOS'; f.setAttribute('aria-label', 'Emergency SOS: alert security and the warden');
  f.onclick = openSheet; document.body.appendChild(f);
}
function openSheet() {
  let d = document.getElementById('sosSheet');
  if (!d) {
    d = document.createElement('div'); d.id = 'sosSheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'sosT');
    d.innerHTML = `<div class="sosin"><h2 id="sosT">Send an emergency alert?</h2><p>Security, the warden and the safety committee get it at once, with your location.</p>
      <input id="sosWhere2" maxlength="80" placeholder="Where are you? (optional)"><p class="sm" id="sosSt" role="status"></p>
      <div class="row"><button type="button" class="sosgo" id="sosGo">Send SOS now</button><button type="button" id="sosNo">Cancel</button></div>
      <p class="sm">Danger to life? Also call <a href="tel:112"><b>112</b></a> · Women helpline <a href="tel:181"><b>181</b></a></p></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.id === 'sosNo') d.hidden = true; });
    d.querySelector('#sosGo').onclick = async () => {
      const b = d.querySelector('#sosGo'), st = d.querySelector('#sosSt'); b.disabled = true; st.textContent = 'Sending…';
      try { const r = await sendSOS(d.querySelector('#sosWhere2').value); st.textContent = r.located ? 'Alert sent with your location. Help is on the way.' : 'Alert sent. Location was not shared; security will call you.'; b.textContent = 'Sent'; fabStatus(); }
      catch (x) { st.textContent = errMsg(x); b.disabled = false; }
    };
  }
  d.hidden = false; d.querySelector('#sosWhere2').focus();
}
function fabStatus() {
  const st = document.getElementById('sosSt'), f = document.getElementById('sosFab'); if (!lastSos) return;
  if (st && lastSos.status === 'ack') st.innerHTML = `<b>${esc(lastSos.ackName || 'Security')} is responding.</b>`;
  if (f) f.classList.toggle('sent', lastSos.status !== 'closed');
}
const getLoc = () => new Promise(res => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition(p => res(p.coords), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#sfC') && e.target.name === 'kind') { const h = document.getElementById('sfKh'); if (h) h.textContent = KINDS[e.target.value][1]; } });
document.addEventListener('click', async e => {
  if (!['safety', 'mysafety', 'psafety'].includes(S.view)) return;
  const t = e.target.closest('[data-sft]'); if (t) { tab = t.dataset.sft; rr(); return; }
  const b = e.target.closest('[data-sf]'); if (!b) return; const [a, id] = b.dataset.sf.split(':');
  try {
    if (a === 'new') { form = form === 'c' ? '' : 'c'; rr(); } if (a === 'close') { form = ''; rr(); }
    if (a === 'sos' && !sending) {
      const where = (document.getElementById('sfWhere') || {}).value || ''; sending = true; rr();
      const r = await sendSOS(where); sending = false;
      toast(r.located ? 'SOS sent with your location.' : 'SOS sent. Location was not shared; type where you are.'); rr();
    }
    const s = (SOS || []).find(x => x.id === id);
    if (s && a === 'ack') { const u = { status: 'ack', ackBy: S.uid, ackName: S.me.name, ackAt: Date.now() }; await updateDoc(D('sos', id), u); Object.assign(s, u); rr(); }
    if (s && a === 'done') { await updateDoc(D('sos', id), { status: 'closed', closedAt: Date.now() }); s.status = 'closed'; rr(); }
  } catch (x) { sending = false; toast(errMsg(x), true); rr(); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!['safety', 'mysafety', 'psafety'].includes(S.view)) return;
  try {
    if (f.id === 'sfC') { e.preventDefault(); const anon = f.anon.checked;
      const rec = { kind: f.kind.value, text: f.text.value.trim(), when: f.when.value, place: f.place.value.trim(), anon, status: 'received', notes: [], at: Date.now(), ...(anon ? {} : { uid: S.uid, name: S.me.name, role: role() }) };
      const r = await addDoc(C('icc'), rec); addCode(r.id); MY.unshift({ id: r.id, ...rec }); form = '';
      toast(anon ? `Sent anonymously. Your tracking code is ${r.id} (saved on this phone; note it down).` : 'Sent to the committee. Only committee members can read it.'); rr(); }
    if (f.id === 'sfCode') { e.preventDefault(); const c = f.code.value.trim(); if (!c) return;
      let d = null; try { d = await getDoc(D('icc', c)); } catch (_) {}
      if (!d || !d.exists()) { toast('No complaint with that code. Paste the full code.', true); return; }
      addCode(c); if (!MY.some(x => x.id === c)) MY.unshift({ id: c, ...d.data() }); rr(); }
    if (f.classList.contains('sfN')) { e.preventDefault(); const id = f.dataset.id, c = CM.find(x => x.id === id), t = f.t.value.trim(), st = f.st.value;
      const upd = { status: st, updatedAt: Date.now() }; if (t) upd.notes = arrayUnion({ t, at: Date.now() });
      await updateDoc(D('icc', id), upd); c.status = st; if (t) (c.notes = c.notes || []).push({ t, at: Date.now() }); toast('Saved. The complainant sees the update.'); rr(); }
  } catch (x) { toast(errMsg(x), true); }
});
