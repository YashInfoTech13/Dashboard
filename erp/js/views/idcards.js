// Smart ID cards — made automatically when a new staff member joins (or in bulk), printed at real size,
// and scannable: the QR opens the person's card page with a sign-in box under it. Offers show on every card.
import { doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, query, where, writeBatch, collection, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, setting, toast, errMsg, isManager, isLead, activeStaff, av, showId, today, lvlName, realEmail, appUrl, safeUrl } from '../core.js?v=202612251127';
import { has, nextNo, tabs, pill, empty, rr, confirm2, csv } from '../money.js?v=202612251127';
import { className, classById, studentsOf, forget } from '../academics.js?v=202612251127';
import { cardFront, cardBack, cardStyles, printCards, loadOffers, newToken, cardUrl, cardBase, qrSvg, cardName, powerOf, loadNet, withNet, NET } from '../cardkit.js?v=202612251127';
import { thumb } from '../files.js?v=202612251127';
import { fitImage } from '../logo.js?v=202612251127';
import { signData } from '../photo.js?v=202612251127';

export const canCards = () => has('idcard') || has('library') || has('hr') || has('it') || isManager(S.me);
let photos = null, gday = today(), glog = null, tab = '', cards = null, offers = null, cls = '', studs = [], sel = new Set(), oForm = false;
const col = () => withNet({ ...(S.college || {}), name: S.college?.name || setting('orgName') });
async function loadCards() { try { const sn = await getDocs(C('idcards')); cards = {}; sn.docs.forEach(d => { cards[d.id] = d.data(); }); } catch (x) { cards = cards || {}; toast(errMsg(x), true); } rr(); }
async function loadOff() { offers = await loadOffers(S.cid); rr(); }
const validStaff = () => { const d = new Date(); return d.toLocaleDateString('en-IN', { month: 'short' }) + ' ' + (d.getFullYear() + 3); };
const validStudent = () => { const ay = String(setting('academicYear') || ''), y = +ay.slice(0, 4); return y ? 'May ' + (y + 1) : ''; };

// Issue (or reissue) a card. The public part lives at cards/{token}; the old QR stops working on reissue.
export async function issueCard(ref, data, keep) {
  let old = null; try { const s = await getDoc(D('idcards', ref)); old = s.exists() ? s.data() : null; } catch (_) {}
  // Refresh: same card and QR, details brought up to date (new photo, emergency contact, designation…).
  if (keep && old && old.token) { const upd = { ...data, at: Date.now() }; await updateDoc(doc(db, 'cards', old.token), upd); await updateDoc(D('idcards', ref), upd); const rec = { ...old, ...upd }; if (cards) cards[ref] = rec; return rec; }
  if (old && old.token) await updateDoc(doc(db, 'cards', old.token), { active: false }).catch(() => {});
  const token = newToken(), no = (old && old.no) || await nextNo('idc', 'IDC', 'all');
  const pub = { cid: S.cid, ref, no, active: true, at: Date.now(), ...data };
  await setDoc(doc(db, 'cards', token), pub);
  const rec = { ...pub, token, by: S.uid, byName: S.me?.name || '', delivered: false };
  await setDoc(D('idcards', ref), rec);
  if (cards) cards[ref] = rec;
  return rec;
}
export async function issueStaffCard(uid, keep) {
  const s = S.staff.find(x => x.id === uid) || (await getDoc(D('staff', uid))).data() || {};
  let blood = '', photo = '', sign = '', em = {}, med = '';
  try { const p = await getDoc(D('profiles', uid)); const q = p.exists() ? p.data() : {}; blood = q.blood || ''; em = { name: q.emName || '', rel: q.emRel || '', phone: q.emPhone || '' }; med = q.medical || ''; } catch (_) {}
  try { const d = await getDoc(D('sdocs', uid)); photo = d.exists() ? d.data().photo || '' : ''; sign = d.exists() ? d.data().sign || '' : ''; } catch (_) {}
  return issueCard('s_' + uid, { kind: 'staff', uid, name: s.name || '', role: s.role || lvlName(s), dept: s.dept || '', idNo: showId(s), blood, photo, sign, em, med, valid: validStaff() }, keep);
}
async function issueStudentCard(st, keep) {
  const c = classById(st.classId);
  return issueCard('st_' + st.id, { kind: 'student', sid: st.id, name: st.name || '', role: c ? className(c) : 'Student', dept: [st.roll ? 'Roll ' + st.roll : '', c?.academicYear || ''].filter(Boolean).join(' · '), idNo: st.loginId || st.prn || st.roll || '', blood: st.blood || '', photo: st.photo || '', sign: st.sign || '', em: { name: st.guardian || '', rel: st.relation || 'Parent', phone: st.gPhone || '' }, med: st.medical || '', valid: validStudent() }, keep);
}
// My own card (staff or student): read my idcards record.
export async function myCard() { try { const s = await getDoc(D('idcards', (S.me.student ? 'st_' + S.me.sid : 's_' + S.uid))); return s.exists() ? s.data() : null; } catch (_) { return null; } }

let mine = undefined;
export function myCardHtml(c, offs) {
  cardStyles();
  if (!c) return empty('Your ID card has not been issued yet. It is made automatically once your joining steps are done.');
  return `<div class="idwrap"><div>${cardFront(c, col())}</div><div>${cardBack(c, col(), offs || [])}</div></div>
    <p class="sm mut" style="margin-top:10px">Scan the QR with any phone camera: it opens your card page with emergency details, an Offers on card button and your login. Keep your emergency contact up to date in My profile. Card ${esc(c.no || '')}${c.delivered ? ' · handed over' : ''}.</p>
    ${(offs || []).length ? `<details class="card offd"><summary class="btn">Offers on card <b>${offs.length}</b></summary><ul class="offl">${offs.map(o => offerLi(o)).join('')}</ul></details>` : ''}`;
}
const nice = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return d; } };
const offerLi = o => `<li><b>${esc(o.partner || '')}</b> · ${esc(o.title || '')}${o.code ? ` · code <code>${esc(o.code)}</code>` : ''}${o.till ? ` <span class="sm mut">till ${esc(nice(o.till))}</span>` : ''}${o.detail ? `<span class="sm mut" style="display:block">${esc(o.detail)}</span>` : ''}${o.link ? ` <a href="${esc(safeUrl(o.link))}" target="_blank" rel="noopener">Details</a>` : ''}${o.own ? ' ' + pill('College') : ' ' + pill('Yash network', 'tl')}</li>`;

export default {
  render(el) {
    cardStyles(); if (!NET) loadNet().then(() => rr());
    const T = S.me.virtual ? [] : [['mine', 'My ID card']];
    if (canCards()) T.push(['staff', 'Staff cards'], ['students', 'Student cards']);
    if (isManager(S.me)) T.push(['offers', 'Offers on cards'], ['design', 'Card design']);
    if (canCards()) T.push(['scan', 'Scanner'], ['gate', 'Gate log']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    if (offers === null) { offers = []; loadOff(); }
    if (canCards() && cards === null) { cards = {}; loadCards(); }
    el.innerHTML = `<div class="vhead"><div><h1>ID cards</h1><p class="mut">Smart cards with a QR that opens the holder’s card page and sign-in. Offers and tie-ups show on every card.</p></div>${tabs(T, tab, 'data-ict')}</div>
      ${tab === 'mine' ? mineView() : tab === 'design' ? designView() : tab === 'gate' ? gateView() : tab === 'staff' ? staffView() : tab === 'students' ? studView() : tab === 'offers' ? offersView() : scanView()}`;
  }
};
function mineView() {
  if (mine === undefined) { mine = null; myCard().then(c => { mine = c || false; rr(); }); return '<p class="mut">Loading your card…</p>'; }
  return myCardHtml(mine || null, offers.filter(o => !o.aud || o.aud === 'all' || o.aud === 'staff'));
}
function staffView() {
  const st = activeStaff(), none = st.filter(s => !cards['s_' + s.id]);
  if (photos === null) { photos = {}; getDocs(C('sdocs')).then(sn => { sn.docs.forEach(d => { if (d.data().photo) photos[d.id] = 1; }); rr(); }).catch(() => {}); }
  const noPhoto = st.filter(s => !photos[s.id] && !(cards['s_' + s.id] || {}).photo && realEmail(s));
  return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><p class="mut">${st.length - none.length} of ${st.length} staff have a card${none.length ? ` · ${none.length} without one` : ''}.</p>
    <div class="row">${noPhoto.length ? `<button data-ic="askphoto:s" title="Emails each of them a link to add their photo from their own login">Email ${noPhoto.length} without a photo</button>` : ''}${st.length - none.length ? '<button data-ic="refresh:s" title="Same cards and QR codes; brings photo, designation, blood group and emergency contact up to date">Update details on all cards</button>' : ''}${none.length ? `<button data-ic="bulk">Make cards for ${none.length} without one</button>` : ''}<button class="pri" data-ic="print:s">Print ${sel.size ? sel.size + ' selected' : 'all cards'}</button></div></div>
    <div class="scroll"><table class="staff stack"><thead><tr><th><input type="checkbox" data-ic="all:s" aria-label="Select all"></th><th>Name</th><th>Card</th><th>Photo</th><th>Status</th><th></th></tr></thead><tbody>
    ${st.map(s => { const c = cards['s_' + s.id]; return `<tr><td>${c ? `<input type="checkbox" data-sel="s_${s.id}"${sel.has('s_' + s.id) ? ' checked' : ''}>` : ''}</td><td><span class="ph">${av(s.emp, s.name, 30)}<span><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(s.role || '')} · ${esc(s.dept || '')}</span></span></span></td>
      <td>${c ? esc(c.no) : '—'}</td><td>${c ? (c.photo ? '✓' : '<span class="sm mut">No photo</span>') : ''}</td><td>${c ? (c.delivered ? pill('Handed over', 'tl') : pill('Printed? Hand over', 'wip')) : pill('No card')}</td>
      <td><div class="acts">${c ? `<button data-ic="view:s_${s.id}">View</button>${c.delivered ? '' : `<button data-ic="given:s_${s.id}">Mark handed over</button>`}` : ''}<button data-ic="issue:${s.id}">${c ? 'Reissue' : 'Make card'}</button></div></td></tr>`; }).join('')}</tbody></table></div>
    <div id="icPrev"></div>`;
}
function studView() {
  const all = S.classes; if (!cls && all[0]) { cls = all[0].id; studs = []; studentsOf(cls).then(l => { studs = l; rr(); }); }
  const none = studs.filter(s => !cards['st_' + s.id]);
  return `<div class="ctl card"><div><label for="icCls">Class</label><select id="icCls">${all.map(x => `<option value="${x.id}"${x.id === cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div></div>
    ${!all.length ? empty('No classes yet.') : `<div class="row" style="justify-content:space-between;margin:10px 0"><p class="mut">${studs.length - none.length} of ${studs.length} students have a card. Add a photo first (camera or file), then make the card.</p>
    <div class="row">${studs.filter(s => !s.photo && s.loginUid && s.email).length ? `<button data-ic="askphoto:st">Email ${studs.filter(s => !s.photo && s.loginUid && s.email).length} without a photo</button>` : ''}${studs.length - none.length ? '<button data-ic="refresh:st">Update details on all cards</button>' : ''}${none.length ? `<button data-ic="sbulk">Make cards for ${none.length}</button>` : ''}<button class="pri" data-ic="print:st">Print ${sel.size ? sel.size + ' selected' : 'class cards'}</button></div></div>
    <div class="scroll"><table class="staff stack"><thead><tr><th></th><th>Roll</th><th>Name</th><th>Photo</th><th>Card</th><th></th></tr></thead><tbody>
    ${studs.map(s => { const c = cards['st_' + s.id]; return `<tr><td>${c ? `<input type="checkbox" data-sel="st_${s.id}"${sel.has('st_' + s.id) ? ' checked' : ''}>` : ''}</td><td><b>${esc(s.roll)}</b></td><td>${esc(s.name)}<span class="sm mut" style="display:block">${esc(s.loginId || s.prn || '')}</span></td>
      <td>${s.photo ? `<img class="sthumb" src="${s.photo}" alt="">` : ''}<label class="btn up">${s.photo ? 'Change' : 'Add photo'}<input type="file" accept="image/*" capture="user" data-sph="${s.id}" hidden></label></td>
      <td>${c ? esc(c.no) + (c.delivered ? ' ' + pill('Handed over', 'tl') : '') : '—'}</td><td><div class="acts">${c ? `<button data-ic="view:st_${s.id}">View</button>${c.delivered ? '' : `<button data-ic="given:st_${s.id}">Handed over</button>`}` : ''}<button data-ic="sissue:${s.id}">${c ? 'Reissue' : 'Make card'}</button></div></td></tr>`; }).join('')}</tbody></table></div><div id="icPrev"></div>`}`;
}
function offersView() {
  const own = offers.filter(o => o.own), net = offers.filter(o => !o.own);
  return `<div class="card"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">Offers and tie-ups</h2><p class="sm mut">Your college’s own offers (a bank tie-up, a canteen deal, a bookshop discount) show on every card here. Offers from Yash Infotech partners appear automatically.</p></div><button class="pri" data-ic="onew">+ Add offer</button></div>
    ${oForm ? offerForm() : ''}
    ${own.length ? `<ul class="offl">${own.map(o => offerLi(o) + `<button data-ic="odel:${o.id}" class="sm">Remove</button>`).join('')}</ul>` : '<p class="mut">No college offers yet.</p>'}</div>
    <div class="card"><h3>From the Yash network</h3>${net.length ? `<ul class="offl">${net.map(offerLi).join('')}</ul>` : '<p class="mut">None right now.</p>'}</div>`;
}
export const offerForm = (id = 'offForm', extra = '') => `<form id="${id}" class="fgrid card inset"><div><label>Partner or vendor</label><input name="partner" required maxlength="60" placeholder="e.g. HDFC Bank"></div><div class="wide"><label>Offer</label><input name="title" required maxlength="90" placeholder="e.g. Zero-balance salary account with free debit card"></div>
  <div><label>Code (optional)</label><input name="code" maxlength="30"></div><div><label>Valid till</label><input name="till" type="date" min="${today()}"></div><div><label>For</label><select name="aud"><option value="all">Staff and students</option><option value="staff">Staff only</option><option value="student">Students only</option></select></div>
  <div class="wide"><label>Details (optional)</label><input name="detail" maxlength="200"></div><div class="wide"><label>Link (optional)</label><input name="link" type="url" maxlength="300" placeholder="https://"></div>${extra}<div class="wide"><button class="pri">Save offer</button></div></form>`;
export const readOffer = f => ({ partner: f.partner.value.trim(), title: f.title.value.trim(), code: f.code.value.trim(), till: f.till.value, aud: f.aud.value, detail: f.detail.value.trim(), link: /^https:\/\//.test(f.link.value.trim()) ? f.link.value.trim() : '', active: true, at: Date.now(), by: S.uid, byName: S.me?.name || '' });
function designView() {
  const c = S.college || {}, sample = { kind: 'staff', no: 'IDC/00001', name: S.me.virtual ? 'Sample Name' : S.me.name, role: 'Designation', dept: 'Department', idNo: 'EMP001', blood: 'B+', valid: validStaff(), token: 'sample', at: Date.now(), em: { name: 'Contact name', rel: 'Relation', phone: '98xxxxxx00' } };
  const prev = { ...col(), ...design };
  return `<div class="cards2"><form id="cdForm" class="card fgrid"><h2 class="wide" style="margin:0">Card design</h2>
    <div class="wide"><label for="cdName">College name on the card</label><input id="cdName" maxlength="70" value="${esc(design.cardName ?? c.cardName ?? c.name ?? '')}" placeholder="${esc(c.name || '')}"><span class="sm mut">Printed on the blue strip, the back and the scan page.</span></div>
    <div class="wide"><label for="cdSub">Second line (optional)</label><input id="cdSub" maxlength="40" value="${esc(design.cardSub ?? c.cardSub ?? '')}" placeholder="e.g. Wakad Campus, Pune"><span class="sm mut">Bold, under the name, spread to the same width.</span></div>
    <div class="wide"><label for="cdValid">Validity and issue date on cards</label><select id="cdValid">${[['default', `Network default (${NET && NET.valid === false ? 'hidden' : 'shown'})`], ['show', 'Show'], ['hide', 'Hide']].map(([v, t]) => `<option value="${v}"${vmode(prev) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="wide"><label>Issuing authority signature (optional)</label><div class="row">${(design.authSign ?? c.authSign) ? `<img src="${design.authSign ?? c.authSign}" alt="" style="height:40px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:3px">` : '<span class="sm mut">None</span>'}<label class="btn up">${(design.authSign ?? c.authSign) ? 'Change' : 'Upload'}<input type="file" accept="image/*" id="cdAuth" hidden></label>${(design.authSign ?? c.authSign) ? '<button type="button" data-ic="cdnoauth">Remove</button>' : ''}</div><span class="sm mut">The principal or registrar signs on white paper; a photo of it is cleaned and printed on the back of every card.</span></div>
    <div class="wide"><label for="cdMode">“Powered by” on cards</label><select id="cdMode"><option value="default"${mode(prev) === 'default' ? ' selected' : ''}>Network default${NET && NET.power ? '' : ' (none set)'}</option><option value="own"${mode(prev) === 'own' ? ' selected' : ''}>Our own logo</option><option value="none"${mode(prev) === 'none' ? ' selected' : ''}>None</option></select>
      ${mode(prev) === 'own' ? `<div class="row" style="margin-top:8px">${prev.cardPower ? `<img src="${prev.cardPower}" alt="" style="height:44px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:4px">` : '<span class="sm mut">No logo yet</span>'}<label class="btn up">${prev.cardPower ? 'Change' : 'Upload'}<input type="file" accept="image/*" id="cdPow" hidden></label></div>` : ''}
      <span class="sm mut">Shown on the blue strip beside the photo. Optional: choose None to leave it out.</span></div>
    <div class="wide save"><button class="pri">Save card design</button><span class="sm mut">Every card shows the new design at once. Printed cards need reprinting to show it.</span></div></form>
    <div><p class="sm mut" style="margin:0 0 8px">Preview</p><div class="idwrap">${cardFront(sample, prev)}${cardBack(sample, prev)}</div></div></div>`;
}
let design = {};
const vmode = c => c.cardValid === true ? 'show' : c.cardValid === false ? 'hide' : 'default';
const mode = c => c.cardPowerOff ? 'none' : c.cardPower ? 'own' : 'default';
const logoData = file => fitImage(file, 900, 145000);
function gateView() {
  if (glog === null) { glog = []; getDocs(query(C('gatelog'), where('day', '==', gday))).then(sn => { glog = sn.docs.map(d => d.data()).sort((a, b) => a.at - b.at); rr(); }).catch(x => { toast(errMsg(x), true); }); }
  const by = {}; for (const g of glog) { const k = g.ref || g.idNo; (by[k] = by[k] || { ...g, ins: [], outs: [] })[g.dir === 'out' ? 'outs' : 'ins'].push(g.at); }
  const rows = Object.values(by).sort((a, b) => (a.ins[0] || a.outs[0]) - (b.ins[0] || b.outs[0])), tm = ms => ms ? new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—';
  const staffIn = rows.filter(r => r.kind === 'staff' && r.ins.length).length, studIn = rows.filter(r => r.kind === 'student' && r.ins.length).length;
  return `<div class="ctl card"><div><label for="gDay">Date</label><input id="gDay" type="date" value="${gday}" max="${today()}"></div><div style="flex:0 0 auto;align-self:end"><button data-ic="gcsv">Download (CSV)</button></div></div>
    <div class="kpis k4"><div><span class="mut sm">Scans</span><b>${glog.length}</b></div><div><span class="mut sm">Staff in</span><b>${staffIn} / ${activeStaff().length}</b></div><div><span class="mut sm">Students in</span><b>${studIn}</b></div><div><span class="mut sm">Still inside</span><b>${rows.filter(r => r.ins.length && (!r.outs.length || Math.max(...r.outs) < Math.max(...r.ins))).length}</b></div></div>
    ${rows.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Name</th><th>ID</th><th>First in</th><th>Last out</th><th>Scans</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b><span class="sm mut" style="display:block">${r.kind === 'student' ? 'Student' : 'Staff'}</span></td><td>${esc(r.idNo)}</td><td>${tm(r.ins[0])}</td><td>${tm(r.outs.length ? Math.max(...r.outs) : 0)}</td><td>${r.ins.length + r.outs.length}</td></tr>`).join('')}</tbody></table></div>`
      : empty('No scans on this day. Open the scan station (Scanner tab) on a gate phone signed in with an ID-card or admin account; every scan lands here.')}`;
}
function scanView() {
  const url = cardBase() + 'card.html?scan=1&c=' + encodeURIComponent(S.cid);
  return `<div class="card scanc"><div>${qrSvg(url, 150)}</div><div><h2 style="margin-top:0">Scan station</h2><p>Open this on the gate, library or exam-hall phone or tablet. It reads ID cards with the camera, or with a USB / Bluetooth QR scanner, and shows the holder’s photo and whether the card is valid.</p>
    <p><a class="btn pri" href="${esc(url)}" target="_blank" rel="noopener">Open scan station</a> <button data-ic="copy">Copy link</button></p>
    <p class="sm mut">Anyone scanning a card with their own phone camera sees that card’s page with a sign-in box under it. A reissued card’s old QR stops working.</p></div></div>`;
}
function preview(ref) {
  const c = cards[ref], box = document.getElementById('icPrev'); if (!c || !box) return;
  box.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(c.name)} · ${esc(c.no)}</h3><button data-ic="close">Close</button></div><div class="idwrap">${cardFront(c, col())}${cardBack(c, col(), offers.filter(o => !o.aud || o.aud === 'all' || o.aud === c.kind))}</div><p class="sm mut">Card page: <a href="${esc(cardUrl(c.token))}" target="_blank" rel="noopener">open</a></p></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.addEventListener('change', async e => {
  if (S.view !== 'idcards') return;
  if (e.target.id === 'cdAuth' && e.target.files[0]) { try { design.authSign = await signData(e.target.files[0]); rr(); } catch (x) { toast(x.message, true); } return; }
  if (e.target.id === 'cdPow' && e.target.files[0]) { try { design.cardPower = await logoData(e.target.files[0]); rr(); } catch (x) { toast(x.message, true); } return; }
  if (e.target.id === 'gDay') { gday = e.target.value || today(); glog = null; rr(); return; }
  if (e.target.id === 'icCls') { cls = e.target.value; studs = []; sel.clear(); studs = await studentsOf(cls); rr(); return; }
  if (e.target.dataset.sel) { e.target.checked ? sel.add(e.target.dataset.sel) : sel.delete(e.target.dataset.sel); rr(); return; }
  if (e.target.dataset.ic === 'all:s') { activeStaff().forEach(s => { if (cards['s_' + s.id]) e.target.checked ? sel.add('s_' + s.id) : sel.delete('s_' + s.id); }); rr(); return; }
  const ph = e.target.closest('input[data-sph]');
  if (ph && ph.files[0]) { try { const p = await thumb(ph.files[0]); await updateDoc(D('students', ph.dataset.sph), { photo: p }); const s = studs.find(x => x.id === ph.dataset.sph); if (s) s.photo = p; forget('students', cls); toast('Photo saved. Make or reissue the card to put it on.'); rr(); } catch (x) { toast(x.message || errMsg(x), true); } }
});
document.addEventListener('click', async e => {
  if (S.view !== 'idcards') return;
  const t = e.target.closest('[data-ict]'); if (t) { tab = t.dataset.ict; sel.clear(); glog = null; rr(); return; }
  const b = e.target.closest('button[data-ic]'); if (!b) return; const [a, x] = b.dataset.ic.split(':');
  if (a === 'cdnoauth') { design.authSign = ''; rr(); return; }
  try {
    if (a === 'issue') { b.disabled = true; await issueStaffCard(x); toast('Card ready.'); rr(); }
    if (a === 'sissue') { b.disabled = true; await issueStudentCard(studs.find(s => s.id === x)); toast('Card ready.'); rr(); }
    if (a === 'bulk' || a === 'sbulk') { if (!confirm2(b, 'Tap again to make them')) return; b.disabled = true; const list = a === 'bulk' ? activeStaff().filter(s => !cards['s_' + s.id]) : studs.filter(s => !cards['st_' + s.id]); let n = 0; for (const s of list) { a === 'bulk' ? await issueStaffCard(s.id) : await issueStudentCard(s); n++; b.textContent = `Making… ${n}/${list.length}`; } toast(`${n} cards made.`); rr(); }
    if (a === 'askphoto') {
      if (!confirm2(b, 'Tap again to send')) return;
      const who = x === 's' ? activeStaff().filter(s => !photos[s.id] && !(cards['s_' + s.id] || {}).photo && realEmail(s)).map(s => s.id) : studs.filter(s => !s.photo && s.loginUid && s.email).map(s => s.loginUid);
      for (let i = 0; i < who.length; i += 400) { const bt = writeBatch(db); for (const u of who.slice(i, i + 400)) bt.set(doc(collection(db, 'outbox')), { kind: 'photo', toUid: u, cid: S.cid, data: { loginUrl: appUrl() }, at: Date.now() }); await bt.commit(); }
      b.textContent = 'Sent ✓'; b.disabled = true; toast(`Emailed ${who.length} ${who.length === 1 ? 'person' : 'people'}. They add their photo from Home in their login; it goes onto their card by itself.`);
    }
    if (a === 'gcsv') csv(`gate-log-${gday}.csv`, [['Time', 'Direction', 'Name', 'Type', 'ID', 'Card'], ...glog.map(g => [new Date(g.at).toLocaleTimeString('en-IN'), g.dir === 'out' ? 'Exit' : 'Entry', g.name, g.kind, g.idNo, g.no])]);
    if (a === 'refresh') { b.disabled = true; let n = 0; if (x === 's') { for (const s of activeStaff().filter(s => cards['s_' + s.id])) { await issueStaffCard(s.id, true); n++; b.textContent = `Updating… ${n}`; } } else { for (const s of studs.filter(s => cards['st_' + s.id])) { await issueStudentCard(s, true); n++; b.textContent = `Updating… ${n}`; } } toast(`${n} cards updated. Their QR codes stay the same, so printed cards keep working.`); rr(); }
    if (a === 'given') { await updateDoc(D('idcards', x), { delivered: true, deliveredAt: Date.now(), deliveredBy: S.me.name }); cards[x].delivered = true; toast('Marked as handed over.'); rr(); }
    if (a === 'view') preview(x);
    if (a === 'close') document.getElementById('icPrev').innerHTML = '';
    if (a === 'print') { const pre = x === 's' ? 's_' : 'st_', refs = sel.size ? [...sel] : Object.keys(cards).filter(r => r.startsWith(pre) && (pre === 's_' || studs.some(s => 'st_' + s.id === r)) && cards[r].active !== false); const list = refs.filter(r => r.startsWith(pre)).map(r => cards[r]).filter(Boolean); if (!list.length) { toast('No cards to print yet. Make them first.', true); return; } printCards(list, col(), k => offers.filter(o => !o.aud || o.aud === 'all' || o.aud === k)); }
    if (a === 'onew') { oForm = !oForm; rr(); }
    if (a === 'odel') { if (!confirm2(b, 'Tap again to remove')) return; await deleteDoc(D('offers', x)); toast('Offer removed.'); loadOff(); }
    if (a === 'copy') { const u = cardBase() + 'card.html?scan=1&c=' + encodeURIComponent(S.cid); try { await navigator.clipboard.writeText(u); toast('Link copied.'); } catch (_) { prompt('Copy this link:', u); } }
  } catch (x2) { toast(errMsg(x2), true); b.disabled = false; }
});
document.addEventListener('input', e => { if (S.view === 'idcards' && (e.target.id === 'cdName' || e.target.id === 'cdSub')) { design[e.target.id === 'cdName' ? 'cardName' : 'cardSub'] = e.target.value; clearTimeout(window.__cdT); window.__cdT = setTimeout(() => { const f = document.activeElement; rr(); const n = document.getElementById('cdName'); if (n && f && f.id === 'cdName') { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 500); } });
document.addEventListener('change', e => {
  if (S.view !== 'idcards') return;
  if (e.target.id === 'cdValid') { const v = e.target.value; design.cardValid = v === 'default' ? undefined : v === 'show'; rr(); }
  if (e.target.id === 'cdMode') { const m = e.target.value; design.cardPowerOff = m === 'none'; if (m !== 'own') design.cardPower = ''; else if (!('cardPower' in design)) design.cardPower = (S.college || {}).cardPower || ''; rr(); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'idcards' || e.target.id !== 'cdForm') return; e.preventDefault();
  const upd = { cardName: document.getElementById('cdName').value.trim().slice(0, 70), cardSub: document.getElementById('cdSub').value.trim().slice(0, 40), cardValid: { default: deleteField(), show: true, hide: false }[document.getElementById('cdValid').value], updatedAt: Date.now() };
  if ('cardPower' in design) upd.cardPower = design.cardPower || '';
  if ('cardPowerOff' in design) upd.cardPowerOff = !!design.cardPowerOff;
  if ('authSign' in design) upd.authSign = design.authSign || '';
  if (document.getElementById('cdMode').value === 'own' && !(design.cardPower ?? (S.college || {}).cardPower)) { toast('Upload your logo, or choose Network default or None.', true); return; }
  try { await updateDoc(doc(db, 'colleges', S.cid), upd); if (S.college) { Object.assign(S.college, upd); if (document.getElementById('cdValid').value === 'default') delete S.college.cardValid; } design = {}; toast('Card design saved. Every card shows it now.'); rr(); } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'idcards' || e.target.id !== 'offForm') return; e.preventDefault();
  try { await addDoc(C('offers'), readOffer(e.target)); oForm = false; toast('Offer added. It shows on every card now.'); loadOff(); } catch (x) { toast(errMsg(x), true); }
});
