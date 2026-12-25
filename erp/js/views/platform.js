// All colleges — Yash Infotech's console: open a college in one form, watch each college's pulse, jump into any of them.
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, writeBatch, getCountFromServer, query, where, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { auditIn, audit, loadAudit, auditCard, auditReady } from '../audit.js?v=202612251253';
import { backupCollege, download, restoreMissing, backupAge } from '../backup.js?v=202612251253';
import { db, S, esc, slug, toEmp, genPw, loginFor, toast, errMsg, today, baseUrl, fmt, av } from '../core.js?v=202612251253';
import { createCollegeDocs } from '../main.js?v=202612251253';
import { readLogo, logoImg, fitImage } from '../logo.js?v=202612251253';
import { offerForm, readOffer } from './idcards.js?v=202612251253';
import { DD_DEFAULT, ddFor, examCode } from './examcell.js?v=202612251253';
import { modsField, readMods, readCrm, crmLink, allMods, soonField, readSoon, addonField, readAddons } from '../modpick.js?v=202612251253';
let offs = null, offOpen = false, editing = '', edLogo = null, edPow = null, ndPow = null, net = null;
async function loadNetDefaults() { try { const s = await getDoc(doc(db, 'meta', 'cards')); net = s.exists() ? s.data() : {}; } catch (_) { net = {}; } window.__erpRender && window.__erpRender(); }
function netSection() {
  if (net === null) { net = {}; loadNetDefaults(); }
  const pw = ndPow ?? net.power ?? '';
  return `<section class="card supers"><div><h2>Defaults for every college</h2><p class="sm mut">ID cards and exam links in every college follow these unless the college chooses otherwise (Edit details, or its own Card design tab). New colleges pick them up automatically.</p></div>
    <form id="ndForm" class="fgrid"><div class="wide"><label>“Powered by” logo (optional)</label><div class="row">${pw ? `<img src="${pw}" alt="" style="height:44px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:4px">` : '<span class="sm mut">None: cards show no “Powered by”</span>'}<label class="btn up">${pw ? 'Change' : 'Upload'}<input type="file" accept="image/*" id="ndPow" hidden></label>${pw ? '<button type="button" data-ndrm="1">Remove</button>' : ''}</div></div>
    <div class="wide"><label class="chk"><input type="checkbox" id="ndValid"${net.valid !== false ? ' checked' : ''}> Show validity and issue date on cards</label></div>
    <div class="wide"><label for="ndExam">Exam DivyaDrishti server</label><input id="ndExam" type="url" value="${esc(net.examBase || DD_DEFAULT.base)}"><span class="sm mut">Each college’s exam link is this address followed by its exam code.</span></div>
    <div class="wide"><button class="pri">Save defaults</button></div></form></section>`;
}
// Main admins edit any college's details: name, contacts, logo and its ID-card settings.
function editForm(c) {
  const v = k => esc(c[k] || ''), types = ['College', 'Institute', 'School', 'University'];
  return `<form class="edform fgrid" data-edcid="${esc(c.id)}"><h3 class="wide" style="margin:0">Edit ${esc(c.short || c.name)}</h3>
    <div class="wide"><label>College name</label><input name="name" required maxlength="100" value="${v('name')}"></div>
    <div><label>Short name</label><input name="short" required maxlength="30" value="${v('short')}"></div>
    <div><label>Type</label><select name="type">${types.map(t => `<option${(c.type || 'College') === t ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>City</label><input name="city" maxlength="40" value="${v('city')}"></div>
    <div><label>Website</label><input name="website" maxlength="120" value="${v('website')}"></div>
    <div class="wide"><label>Address</label><input name="address" maxlength="200" value="${v('address')}"></div>
    <div><label>College phone</label><input name="phone" type="tel" maxlength="20" value="${v('phone')}"></div>
    <div><label>College email</label><input name="email" type="email" maxlength="120" value="${v('email')}"></div>
    <div><label>Contact person</label><input name="contactName" maxlength="60" value="${v('contactName')}"></div>
    <div><label>Contact phone</label><input name="contactPhone" type="tel" maxlength="20" value="${v('contactPhone')}"></div>
    <div class="wide"><label>Logo</label><div class="row"><span class="edLogoPrev">${c.logo ? `<img src="${c.logo}" alt="" style="height:44px;border-radius:8px;background:#fff">` : '<span class="sm mut">None</span>'}</span><label class="btn up">Change<input type="file" accept="image/*" class="edLogo" hidden></label></div></div>
    <h4 class="wide" style="margin:6px 0 0">ID card</h4>
    <div class="wide"><label>Name on ID cards (large first line)</label><input name="cardName" maxlength="70" value="${v('cardName')}" placeholder="${v('name')}"></div>
    <div class="wide"><label>Second line on ID cards (optional)</label><input name="cardSub" maxlength="40" value="${v('cardSub')}" placeholder="e.g. Wakad Campus, Pune"><span class="sm mut">Printed in bold under the name, spread to the same width.</span></div>
    <div><label>Exam code (DivyaDrishti)</label><input name="examCode" maxlength="40" value="${esc(examCode(c))}" pattern="[a-z0-9]+(-[a-z0-9]+)*"><span class="sm mut">Exam link: ${esc(ddFor(c, net).exam)}</span></div>
    <div class="wide"><label>Validity and issue date on cards</label><select name="cardValid"><option value="default"${c.cardValid === undefined ? ' selected' : ''}>Network default</option><option value="show"${c.cardValid === true ? ' selected' : ''}>Show</option><option value="hide"${c.cardValid === false ? ' selected' : ''}>Hide</option></select></div>
    <div class="wide"><label>“Powered by” on cards</label><select name="powMode"><option value="default"${!c.cardPowerOff && !c.cardPower ? ' selected' : ''}>Network default</option><option value="own"${!c.cardPowerOff && c.cardPower ? ' selected' : ''}>College’s own logo</option><option value="none"${c.cardPowerOff ? ' selected' : ''}>None</option></select>
      <div class="row" style="margin-top:8px"><span class="edPowPrev">${c.cardPower ? `<img src="${c.cardPower}" alt="" style="height:40px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:3px">` : '<span class="sm mut">No own logo</span>'}</span><label class="btn up">Upload own logo<input type="file" accept="image/*" class="edPow" hidden></label></div></div>
    <div class="wide">${modsField(c.mods, c.crmUrl || '', 'em')}</div>
    <div class="wide">${addonField(c)}</div>
    <div class="wide">${soonField(c)}</div>
    <div class="wide save"><button class="pri">Save changes</button><button type="button" data-edit="${esc(c.id)}">Cancel</button></div></form>`;
}
const powData = file => fitImage(file, 900, 145000);
document.addEventListener('click', e => {
  if (S.view !== 'platform') return;
  const b = e.target.closest('[data-edit]'); if (b) { editing = editing === b.dataset.edit ? '' : b.dataset.edit; edLogo = null; edPow = null; window.__erpRender(); return; }
});
document.addEventListener('change', async e => {
  if (S.view !== 'platform') return;
  try {
    // Update the preview in place, so nothing already typed in the form is lost.
    if (e.target.classList.contains('edLogo') && e.target.files[0]) { edLogo = await readLogo(e.target.files[0]); e.target.closest('form').querySelector('.edLogoPrev').innerHTML = `<img src="${edLogo}" alt="" style="height:44px;border-radius:8px;background:#fff">`; }
    if (e.target.classList.contains('edPow') && e.target.files[0]) { edPow = await powData(e.target.files[0]); const f = e.target.closest('form'); f.querySelector('.edPowPrev').innerHTML = `<img src="${edPow}" alt="" style="height:40px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:3px">`; f.powMode.value = 'own'; }
    if (e.target.id === 'ndPow' && e.target.files[0]) { ndPow = await powData(e.target.files[0]); window.__erpRender(); }
  } catch (x) { toast(x.message || errMsg(x), true); }
});
document.addEventListener('click', e => { if (S.view === 'platform' && e.target.closest('[data-ndrm]')) { ndPow = ''; window.__erpRender(); } });
document.addEventListener('submit', async e => {
  if (S.view !== 'platform' || e.target.id !== 'ndForm') return; e.preventDefault();
  const eb = document.getElementById('ndExam').value.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[^\s/]+/.test(eb)) { toast('The exam server must start with https://', true); return; }
  const d = { power: ndPow ?? net.power ?? '', valid: document.getElementById('ndValid').checked, examBase: eb, at: Date.now(), by: S.uid };
  try { await setDoc(doc(db, 'meta', 'cards'), d); net = d; ndPow = null; toast('Defaults saved. Every college that follows them shows the change now.'); window.__erpRender(); } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (S.view !== 'platform' || !f.dataset.edcid) return; e.preventDefault();
  const cid = f.dataset.edcid, g = n => (f[n].value || '').trim();
  const upd = { name: g('name'), short: g('short'), type: f.type.value, city: g('city'), website: g('website'), address: g('address'), phone: g('phone'), email: g('email'), contactName: g('contactName'), contactPhone: g('contactPhone'), cardName: g('cardName'), cardSub: g('cardSub').slice(0, 40), examCode: examCode({ examCode: g('examCode'), id: cid }), updatedAt: Date.now() };
  const cv = f.cardValid.value; upd.cardValid = cv === 'default' ? deleteField() : cv === 'show';
  const pm = f.powMode.value, cur = S.colleges.find(x => x.id === cid) || {};
  if (pm === 'own' && !(edPow || cur.cardPower)) { toast('Upload the college’s own logo, or choose Network default or None.', true); return; }
  upd.cardPowerOff = pm === 'none'; upd.cardPower = pm === 'own' ? (edPow || cur.cardPower) : '';
  if (edLogo) upd.logo = edLogo;
  const mods = readMods(f, 'em'), crm = readCrm(f, 'em');
  if (mods && !mods.length) { toast('Tick at least one module, or choose All modules.', true); return; }
  if (f.emCrm.checked && !crm) { toast('Enter the full Admission CRM link (starting https://), or untick it.', true); return; }
  upd.mods = mods || deleteField(); upd.crmUrl = crm || deleteField();
  const soon = readSoon(f); upd.soon = soon || deleteField(); upd.addons = readAddons(f);
  const btn = f.querySelector('.pri'); btn.disabled = true;
  try {
    const c = S.colleges.find(x => x.id === cid), renamed = c && (c.short !== upd.short || c.name !== upd.name);
    await updateDoc(doc(db, 'colleges', cid), upd); audit('College edited', upd.short || upd.name, `modules ${mods ? mods.length + ' chosen' : 'all'} · add-ons ${upd.addons.join(', ') || 'none'}${soon ? ' · under work: ' + soon.keys.join(', ') : ''}`, cid);
    // The college name in emails follows only an actual rename.
    if (renamed) { try { await setDoc(doc(db, 'colleges', cid, 'settings', 'main'), { orgName: upd.short || upd.name }, { merge: true }); } catch (_) {} }
    // The CRM link lives with the college's other staff links; only its own entry changes.
    if (crm !== ((c && c.crmUrl) || '')) { try { const sr = await getDoc(doc(db, 'colleges', cid, 'settings', 'main')); const L = ((sr.exists() && sr.data().extLinks) || []).filter(l => l.id !== 'admission-crm'); await setDoc(doc(db, 'colleges', cid, 'settings', 'main'), { extLinks: crm ? [crmLink(crm), ...L] : L }, { merge: true }); } catch (x) { toast(errMsg(x), true); } }
    if (c) { Object.assign(c, upd); if (cv === 'default') delete c.cardValid; if (!mods) delete c.mods; else c.mods = mods; if (soon) c.soon = soon; else delete c.soon; c.addons = upd.addons; if (crm) c.crmUrl = crm; else delete c.crmUrl; }
    editing = ''; edLogo = null; edPow = null; toast(`${upd.short || upd.name} updated.`); window.__erpRender();
  } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
});
async function loadOffs() { try { offs = (await getDocs(collection(db, 'offers'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (_) { offs = []; } window.__erpRender && window.__erpRender(); }
function offersSection() {
  if (offs === null) { offs = []; loadOffs(); }
  const cname = id => id === 'all' ? 'All colleges' : (S.colleges.find(c => c.id === id) || {}).short || id;
  return `<section class="card supers"><div class="row" style="justify-content:space-between"><div><h2>Offers on ID cards</h2><p class="sm mut">Tie-ups and vendor offers. They appear under every chosen college’s ID cards, on the scan page and in each person’s ERP.</p></div><button class="pri" data-off="new">+ Add offer</button></div>
    ${offOpen ? offerForm('pOffForm', `<div class="wide"><label>Show at</label><select name="cids" multiple size="4" required><option value="all" selected>All colleges</option>${S.colleges.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>`) : ''}
    ${offs.length ? `<ul class="offl">${offs.map(o => `<li><b>${esc(o.partner)}</b> · ${esc(o.title)}${o.code ? ' · code <code>' + esc(o.code) + '</code>' : ''} <span class="sm mut">${(o.cids || []).map(cname).map(esc).join(', ')} · ${o.aud === 'staff' ? 'staff' : o.aud === 'student' ? 'students' : 'staff and students'}${o.till ? ' · till ' + esc(new Date(o.till + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })) : ''}${o.active === false ? ' · paused' : ''}</span>
      <button class="sm" data-off="tog:${o.id}">${o.active === false ? 'Resume' : 'Pause'}</button> <button class="sm" data-off="del:${o.id}">Remove</button></li>`).join('')}</ul>` : '<p class="mut">No offers yet.</p>'}</section>
    <section class="card supers"><h2>Exam DivyaDrishti</h2><p class="sm mut">Online proctored exams and Mulyankan paper checking. Each college’s links are made from the exam server and its exam code, so a new college gets its own links at once. Add the same code as a college on the owner portal.</p>
      <ul class="ddl">${S.colleges.map(c => { const L = ddFor(c, net); return `<li><b>${esc(c.short || c.name)}</b> <span class="sm mut">code</span> <code>${esc(L.code)}</code> <a href="${esc(L.exam)}" target="_blank" rel="noopener">Exams ↗</a> <a href="${esc(L.evaluate)}" target="_blank" rel="noopener">Paper checking ↗</a></li>`; }).join('')}</ul>
      <div class="row"><a class="btn" href="${DD_DEFAULT.site}" target="_blank" rel="noopener">Product website ↗</a><a class="btn" href="${esc(ddFor({}, net).base)}/control" target="_blank" rel="noopener">Owner portal ↗</a></div></section>`;
}
document.addEventListener('click', async e => {
  if (S.view !== 'platform') return; const b = e.target.closest('[data-off]'); if (!b) return; const [a, id] = b.dataset.off.split(':');
  try {
    if (a === 'new') { offOpen = !offOpen; window.__erpRender(); }
    if (a === 'del') { if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Tap again'; return; } await deleteDoc(doc(db, 'offers', id)); loadOffs(); }
    if (a === 'tog') { const o = offs.find(x => x.id === id); await updateDoc(doc(db, 'offers', id), { active: o.active === false }); loadOffs(); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'platform' || e.target.id !== 'pOffForm') return; e.preventDefault();
  const f = e.target, cids = [...f.cids.selectedOptions].map(o => o.value);
  try { await setDoc(doc(collection(db, 'offers')), { ...readOffer(f), cids: cids.includes('all') ? ['all'] : cids }); offOpen = false; toast('Offer added. It now shows on the chosen colleges’ cards.'); loadOffs(); } catch (x) { toast(errMsg(x), true); }
});

let supers = null, supOpen = false, supMsg = '';
async function loadSupers() { if (supers) return; supers = []; try { supers = (await getDocs(collection(db, 'supers'))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) {} window.__erpRender && window.__erpRender(); }
const stats = {}; let open = false, creds = '', logoData = '', q = '';
async function loadStats(cid) {
  if (stats[cid]) return; stats[cid] = { staff: '…', filed: '…', students: '…', classes: '…' };
  const cnt = async ref => { try { return (await getCountFromServer(ref)).data().count; } catch (_) { return 0; } };
  try {
    const [st, td, stu, cl] = await Promise.all([cnt(query(collection(db, 'colleges', cid, 'roster'), where('active', '==', true))), getDoc(doc(db, 'colleges', cid, 'days', today())).catch(() => null), cnt(collection(db, 'colleges', cid, 'students')), cnt(collection(db, 'colleges', cid, 'classes'))]);
    stats[cid] = { staff: st, filed: td && td.exists() ? Object.keys(td.data()).length : 0, students: stu, classes: cl };
  } catch (_) { stats[cid] = { staff: 0, filed: 0, students: 0, classes: 0 }; }
  window.__erpRender && window.__erpRender();
}
// How far a college has come in setting itself up (0–100).
const readiness = (c, s) => { const steps = [!!c.logo, s.staff >= 3, s.classes > 0, s.students > 0, s.filed > 0]; return Math.round(steps.filter(Boolean).length / steps.length * 100); };
const loginUrl = cid => baseUrl() + '?c=' + encodeURIComponent(cid);

export default {
  keep: () => !!document.querySelector('#cgForm[data-dirty]'),
  render(el) {
    if (!S.isSuper) { el.innerHTML = '<p>Only the main admin can see this.</p>'; return; }
    S.colleges.forEach(c => loadStats(c.id));
    const tot = k => S.colleges.reduce((a, c) => a + (+((stats[c.id] || {})[k]) || 0), 0);
    const list = S.colleges.filter(c => !q || [c.name, c.short, c.city, c.id].join(' ').toLowerCase().includes(q.toLowerCase()));
    const n = (c, k) => +((stats[c.id] || {})[k]) || 0;
    const share = c => n(c, 'staff') ? Math.round(n(c, 'filed') / n(c, 'staff') * 100) : 0;
    const hour = +new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
    const status = c => c.active === false ? ['paused', 'Paused'] : !n(c, 'staff') ? ['idle', 'Setting up'] : share(c) >= 70 ? ['ok', 'On time'] : hour < 17 ? ['wait', 'Log opens 5 PM'] : ['late', 'Running late'];
    const mark = c => logoImg(c, 'smark img') || `<span class="smark" style="--h:${[...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360}">${esc((c.short || c.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}</span>`;
    if (!auditReady()) loadAudit().then(rr);
    el.innerHTML = `<section class="netmap">
      <div class="nmhead"><div><h1>Yash network</h1>
        <p>${S.colleges.length} college${S.colleges.length === 1 ? '' : 's'} on the line, ${tot('staff')} staff, ${tot('students')} students. ${tot('filed')} daily logs filed today.</p></div>
        <button class="pri big" data-new="1">Open a new college</button></div>
      <div class="line" role="list">${S.colleges.map(c => { const [k, t] = status(c); return `<button class="stn ${k}" role="listitem" data-open="${esc(c.id)}" title="Manage ${esc(c.name)}">
          <span class="ring" style="--p:${share(c)}">${mark(c)}</span><b>${esc(c.short || c.name)}</b><span>${n(c, 'filed')} of ${n(c, 'staff')} filed</span></button>`; }).join('')}
        <button class="stn term" data-new="1"><span class="ring"><span class="smark plus">+</span></span><b>Next stop</b><span>Open a college</span></button></div>
      <div class="deps"><div class="dephead"><h2>Departures today</h2><span class="sm">Updates as staff file their day</span></div>
        <table class="dep"><thead><tr><th>College</th><th>City</th><th class="r">Staff</th><th class="r">Students</th><th class="r">Filed</th><th>Status</th></tr></thead><tbody>
        ${S.colleges.map(c => { const [k, t] = status(c); return `<tr data-open="${esc(c.id)}"><td><b>${esc(c.name)}</b></td><td>${esc(c.city || '')}</td><td class="r">${n(c, 'staff')}</td><td class="r">${n(c, 'students')}</td><td class="r">${share(c)}%</td><td><span class="st ${k}">${t}</span></td></tr>`; }).join('') || '<tr><td colspan="6">No colleges yet. Open the first one.</td></tr>'}
        </tbody></table></div></section>
    ${open ? form() : ''}${creds ? `<div class="card" style="margin-top:16px">${creds}<button type="button" data-done="1" style="margin-top:10px">Done</button></div>` : ''}
    <div class="row" style="justify-content:space-between;margin-top:22px"><h2>Colleges on the network</h2><input id="plQ" type="search" placeholder="Search colleges…" value="${esc(q)}" style="max-width:280px"></div>
    <div class="colleges">${list.map(c => { const s = stats[c.id] || {}, rd = typeof s.staff === 'number' ? readiness(c, s) : 0; return `<article class="college card${c.active === false ? ' off' : ''}">
      <div class="ctop">${logoImg(c, 'cmark img') || `<span class="cmark" style="--h:${[...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360}">${esc((c.short || c.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}</span>`}
        <div><h3>${esc(c.name)}</h3><p class="sm mut">${esc([c.type, c.city].filter(Boolean).join(' · '))} · <span class="mono">${esc(c.id)}</span></p>
        ${c.website ? `<a class="sm" href="${esc(/^https?:\/\//.test(c.website) ? c.website : 'https://' + c.website)}" target="_blank" rel="noopener">${esc(c.website.replace(/^https?:\/\//, ''))} ↗</a>` : ''}</div></div>
      <div class="cstats"><div><b>${s.staff ?? '…'}</b><span>staff</span></div><div><b>${s.students ?? '…'}</b><span>students</span></div><div><b>${s.filed ?? '…'}</b><span>filed today</span></div></div>
      <div class="ready"><span class="sm">Setup ${rd}%</span><span class="mbar"><i style="width:${rd}%"></i></span></div>
      ${editing === c.id ? editForm(c) : ''}
      ${c.contactName || c.email ? `<p class="sm mut">Contact: ${esc(c.contactName || '')}${c.contactPhone ? ' · ' + esc(c.contactPhone) : ''}${c.email ? ' · ' + esc(c.email) : ''}</p>` : ''}
      <div class="clink"><label class="sm mut" for="mf_${esc(c.id)}">Emails sent from</label><div class="row"><input id="mf_${esc(c.id)}" class="mfIn" data-cid="${esc(c.id)}" type="email" value="${esc(c.mailFrom || '')}" placeholder="yashinfotech13@gmail.com (default)" aria-label="Gmail that sends this college's emails"></div><p class="sm mut" style="margin:6px 0 0">That Gmail must run the Yash ERP mailer. Leave empty to send from Yash Infotech.</p></div>
      <div class="clink"><span class="sm mut">College login link</span><div class="row"><code>${esc(collegeUrl(c.id).replace(/^https?:\/\//, ''))}</code><button type="button" class="sm" data-copytxt="${esc(collegeUrl(c.id))}">Copy</button><a class="btn sm" href="${esc(collegeUrl(c.id))}" target="_blank" rel="noopener">Open ↗</a></div></div>
      <div class="row"><button class="pri" data-open="${esc(c.id)}">Open college ↗</button><button data-edit="${esc(c.id)}">${editing === c.id ? 'Close editing' : 'Edit details'}</button><button data-qr="${esc(c.id)}" title="Login link and QR code">Login link / QR</button><button data-backup="${esc(c.id)}" title="Download every record of this college">Download backup</button><button data-mailadmin="${esc(c.id)}" title="Sends the college admin a fresh one-time password">Email admin login</button><button data-toggle="${esc(c.id)}">${c.active === false ? 'Reactivate' : 'Pause'}</button></div></article>`; }).join('') || '<p class="card mut">No colleges yet. Open the first one.</p>'}</div>
    <section class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h2>Backups</h2><p class="sm mut">Data is stored permanently and replicated by Google. A backup file is your own extra copy: download one every week and keep it in Google Drive. Restoring only puts back missing records; it never deletes or overwrites.</p></div>
      <div class="row"><button class="pri" data-backupall="1">Back up all colleges</button><label class="btn" style="cursor:pointer">Restore missing records<input type="file" accept=".json,application/json" id="bkRestore" hidden></label></div></div>
      <ul class="inbox">${(S.colleges || []).map(c => { const a = backupAge(c); return `<li><div style="flex:1"><b>${esc(c.short || c.name)}</b></div><span class="tag ${a == null || a > 7 ? 'cl' : 'tl'}">${a == null ? 'Never backed up' : a === 0 ? 'Backed up today' : `Last backup ${a} day${a > 1 ? 's' : ''} ago`}</span></li>`; }).join('')}</ul><p class="sm mut" id="bkMsg" role="status"></p></section>
    ${netSection()}${offersSection()}${auditCard(Object.fromEntries((S.colleges || []).map(c => [c.id, c.short || c.name])))}
    <section class="card supers"><div class="row" style="justify-content:space-between"><div><h2>Main admins</h2><p class="sm mut">They see every college and can open new ones. Yash Infotech's own team.</p></div>
      <button type="button" data-supnew="1">${supOpen ? 'Cancel' : 'Add a main admin'}</button></div>
      ${supOpen ? `<form id="supForm" class="fgrid" style="margin-top:12px"><div><label for="spName">Full name</label><input id="spName" required maxlength="80" placeholder="e.g. Yash Infotech"></div>
        <div><label for="spEmail">Email</label><input id="spEmail" type="email" required maxlength="120" placeholder="name@gmail.com"></div>
        <div style="grid-column:1/-1"><button class="pri">Create login and email it</button> <span class="sm" id="spMsg"></span></div></form>` : ''}
      ${supMsg ? `<p class="okmsg">${supMsg}</p>` : ''}
      <ul class="suplist">${(supers || []).map(x => `<li><span class="ph">${av(x.id, x.name || 'Main admin')}<span><b>${esc(x.name || (x.id === S.uid ? S.me.name : 'Main admin'))}</b><span class="sm mut" style="display:block">${esc(x.email || 'Signs in with an Employee ID')}${x.id === S.uid ? ' · you' : ''}</span></span></span>
        <span class="row">${x.email && x.id !== S.uid ? `<button type="button" data-supmail="${esc(x.id)}">Email login details</button>` : ''}${x.id !== S.uid ? `<button type="button" data-supdel="${esc(x.id)}" title="They keep any college account they have; they just stop seeing the main console">Remove main admin</button>` : ''}</span></li>`).join('') || '<li class="mut">Loading…</li>'}</ul></section>
    <dialog id="qrDlg" class="qrdlg"><div id="qrBody"></div></dialog>`;
    loadSupers();
  }
};
function form() {
  return `<form id="cgForm" class="card wizard" style="margin-top:16px"><div class="row" style="justify-content:space-between"><div><p class="kick">New college</p><h2>Open a college in one go</h2></div><button type="button" data-new="0">Close</button></div>
   <div class="wsteps"><span>1 · College</span><span>2 · Contact</span><span>3 · Modules</span><span>4 · Admin login</span></div>
   <fieldset><legend>College</legend><div class="fgrid">
    <div class="logoup"><label>Logo</label><label class="drop" for="cgLogo"><span id="cgLogoPrev">${logoData ? `<img src="${logoData}" alt="">` : '<b>+</b><small>Upload logo</small>'}</span></label><input id="cgLogo" type="file" accept="image/*" hidden></div>
    <div><label for="cgName">College name *</label><input id="cgName" required maxlength="100" placeholder="e.g. ABC College of Commerce"></div>
    <div><label for="cgShort">Short name *</label><input id="cgShort" required maxlength="30" placeholder="e.g. ABC Commerce"></div>
    <div><label for="cgCode">College code (in links) *</label><input id="cgCode" required maxlength="40" placeholder="abc-commerce"></div>
    <div><label for="cgType">Type</label><select id="cgType"><option>College</option><option>Institute</option><option>School</option><option>University</option></select></div>
    <div><label for="cgCity">City</label><input id="cgCity" maxlength="40" placeholder="Pune"></div>
    <div class="wide"><label for="cgWeb">Website</label><input id="cgWeb" type="url" maxlength="200" placeholder="https://www.college.edu.in"></div>
    <div class="wide"><label for="cgAddr">Address</label><input id="cgAddr" maxlength="200"></div></div></fieldset>
   <fieldset><legend>Contact person</legend><div class="fgrid">
    <div><label for="ccName">Name</label><input id="ccName" maxlength="80" placeholder="e.g. Director / Registrar"></div>
    <div><label for="ccPhone">Mobile</label><input id="ccPhone" type="tel" maxlength="20"></div>
    <div><label for="cgPhone">College phone</label><input id="cgPhone" type="tel" maxlength="20"></div>
    <div class="wide"><label for="cgCard">Name on ID cards</label><input id="cgCard" maxlength="70" placeholder="Same as the college name"></div>
    <div><label for="cgPow">“Powered by” on ID cards</label><select id="cgPow"><option value="default">Network default</option><option value="none">None</option></select></div></div></fieldset>
   ${modsField(null, '', 'mp')}
   ${addonField(null)}
   <fieldset><legend>College admin login — sent by email</legend><div class="fgrid">
    <div><label for="caName">Admin name *</label><input id="caName" required maxlength="80"></div>
    <div><label for="caEmail">Admin login email *</label><input id="caEmail" type="email" required maxlength="120" placeholder="admin@college.edu.in"></div>
    <div><label for="caId">Admin Employee ID *</label><input id="caId" required maxlength="40" value="ADMIN01"></div>
    <div><label for="caPw">One-time password</label><input id="caPw" value="${genPw()}" minlength="8" required></div></div>
    <p class="sm mut">The admin receives an email with this login and one-time password. At first sign-in they set their own password; then they add departments, staff, classes and students themselves.</p></fieldset>
   <div class="save"><button class="pri big">Create college and email the admin</button><span class="sm" id="cgMsg"></span></div></form>`;
}
function qr(cid) {
  const c = S.colleges.find(x => x.id === cid), url = loginUrl(cid), board = baseUrl() + 'board.html?c=' + encodeURIComponent(cid);
  const dlg = document.getElementById('qrDlg');
  dlg.querySelector('#qrBody').innerHTML = `<div class="row" style="justify-content:space-between"><h2>${esc(c.short || c.name)}</h2><button data-closeqr="1" class="x" aria-label="Close">✕</button></div>
   <p class="sm mut">Staff scan this to open their college's login page.</p><div id="qrBox" class="qrbox"></div>
   <label>Login link</label><div class="row"><input readonly value="${esc(url)}" style="flex:1"><button data-copytxt="${esc(url)}">Copy</button></div>
   <label style="margin-top:10px">Public team board</label><div class="row"><input readonly value="${esc(board)}" style="flex:1"><button data-copytxt="${esc(board)}">Copy</button></div>`;
  dlg.showModal();
  try { new window.QRCode(document.getElementById('qrBox'), { text: url, width: 200, height: 200, colorDark: '#0F1E4A', colorLight: '#ffffff' }); }
  catch (_) { document.getElementById('qrBox').innerHTML = '<p class="sm mut">QR code could not load. Use the link instead.</p>'; }
}
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('input', e => {
  if (e.target.id === 'plQ') { q = e.target.value; clearTimeout(rr.t); rr.t = setTimeout(() => { rr(); const i = document.getElementById('plQ'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 200); return; }
  const f = e.target.closest('#cgForm'); if (!f) return; f.dataset.dirty = '1';
  if (e.target.id === 'cgShort' || e.target.id === 'cgName') { const code = document.getElementById('cgCode'); if (!code.dataset.touched) code.value = slug(document.getElementById('cgShort').value || document.getElementById('cgName').value); }
  if (e.target.id === 'cgCode') e.target.dataset.touched = '1';
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'cgLogo') return;
  try { logoData = await readLogo(e.target.files[0]); document.getElementById('cgLogoPrev').innerHTML = `<img src="${logoData}" alt="">`; document.getElementById('cgForm').dataset.dirty = '1'; }
  catch (x) { toast(x.message, true); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'platform') return; const b = e.target.closest('button,tr[data-open]'); if (!b) return;
  if (b.dataset.new !== undefined) { open = b.dataset.new === '1'; creds = ''; logoData = ''; rr(); if (open) setTimeout(() => document.getElementById('cgForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); return; }
  if (b.dataset.done) { creds = ''; rr(); return; }
  if (b.dataset.open) { window.__erpOpenCollege(b.dataset.open); return; }
  if (b.dataset.supdel) {
    if (b.dataset.ok !== '1') { b.dataset.ok = '1'; const t = b.textContent; b.textContent = 'Tap again to remove'; setTimeout(() => { b.dataset.ok = ''; b.textContent = t; }, 4000); return; }
    try { await deleteDoc(doc(db, 'supers', b.dataset.supdel)); audit('Main admin removed', b.dataset.supdel, '', ''); supers = null; toast('Removed from main admins. Their college account, if any, is unchanged.'); rr(); } catch (x) { toast(errMsg(x), true); }
    return;
  }
  if (b.dataset.supnew) { supOpen = !supOpen; supMsg = ''; rr(); return; }
  if (b.dataset.supmail) {
    if (b.dataset.ok !== '1') { b.dataset.ok = '1'; const t = b.textContent; b.textContent = 'Tap again to send'; setTimeout(() => { b.dataset.ok = ''; b.textContent = t; }, 4000); return; }
    b.disabled = true;
    try { await setDoc(doc(collection(db, 'outbox')), { kind: 'reset', toUid: b.dataset.supmail, cid: '', at: Date.now() }); b.textContent = 'Sent ✓'; toast('Login details are on their way.'); } catch (x) { toast(errMsg(x), true); b.disabled = false; }
    return;
  }
  if (b.dataset.qr) { qr(b.dataset.qr); return; }
  if (b.dataset.backup || b.dataset.backupall) {
    const ids = b.dataset.backup ? [b.dataset.backup] : (S.colleges || []).map(c => c.id), m = document.getElementById('bkMsg'); b.disabled = true;
    try { for (const id of ids) { const bk = await backupCollege(id, (n, k) => { if (m) m.textContent = `${id}: ${n} · ${k} records…`; }); download(bk, `yash-erp-backup-${id}-${today()}.json`); toast(`${id}: ${bk.count} records saved${bk.skipped.length ? ` (${bk.skipped.length} private lists not readable by main admin)` : ''}.`); } if (m) m.textContent = 'Backup downloaded. Keep the file safe (Google Drive or a pen drive).'; }
    catch (x) { toast(errMsg(x), true); } b.disabled = false; return;
  }
  if (b.dataset.mailadmin) {
    if (b.dataset.ok !== '1') { b.dataset.ok = '1'; const t = b.textContent; b.textContent = 'Tap again to send'; setTimeout(() => { b.dataset.ok = ''; b.textContent = t; }, 4000); return; }
    b.disabled = true;
    try {
      const cid = b.dataset.mailadmin, sn = await getDocs(query(collection(db, 'colleges', cid, 'staff'), where('level', '==', 'admin')));
      const admins = sn.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.active && s.email && !String(s.email).endsWith('.staff'));
      if (!admins.length) { toast('This college has no active admin with an email.', true); b.disabled = false; return; }
      const bt = writeBatch(db); admins.forEach(s => bt.set(doc(collection(db, 'outbox')), { kind: 'reset', toUid: s.id, cid, at: Date.now() })); await bt.commit();
      b.textContent = 'Sent ✓'; toast('Login details are on their way to ' + admins.map(s => s.email).join(', ') + '.');
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
    return;
  }
  if (b.dataset.closeqr) { document.getElementById('qrDlg').close(); return; }
  if (b.dataset.copytxt) { try { await navigator.clipboard.writeText(b.dataset.copytxt); toast('Copied.'); } catch (_) { toast(b.dataset.copytxt); } return; }
  if (b.dataset.toggle) { const c = S.colleges.find(x => x.id === b.dataset.toggle); try { await updateDoc(doc(db, 'colleges', c.id), { active: c.active === false }); audit(c.active === false ? 'College reactivated' : 'College paused', c.short || c.name, '', c.id); toast(c.active === false ? 'College reactivated.' : 'College paused: it disappears from the login list.'); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'cgForm') return; e.preventDefault();
  const vals = Object.fromEntries(['cgName', 'cgShort', 'cgCode', 'cgType', 'cgCity', 'cgWeb', 'cgAddr', 'cgPhone', 'ccName', 'ccPhone', 'caName', 'caEmail', 'caId', 'caPw'].map(id => [id, document.getElementById(id).value.trim()]));
  const g = id => vals[id], m = document.getElementById('cgMsg'), btn = e.target.querySelector('.pri');
  const cid = slug(g('cgCode')), empId = g('caId'), emp = toEmp(empId), email = g('caEmail').toLowerCase(), pw = g('caPw');
  if (!cid) { m.textContent = 'Enter a college code.'; return; }
  if (S.colleges.some(c => c.id === cid)) { m.textContent = 'That college code is already used.'; return; }
  if (!emp || emp.includes('@')) { m.textContent = 'Employee ID: letters and numbers only.'; return; }
  const mods = readMods(e.target, 'mp'), crm = readCrm(e.target, 'mp');
  if (mods && !mods.length) { m.textContent = 'Tick at least one module, or choose All modules.'; return; }
  if (e.target.mpCrm.checked && !crm) { m.textContent = 'Enter the full Admission CRM link (starting https://), or untick it.'; return; }
  btn.disabled = true; m.textContent = 'Creating…';
  try {
    const { uid, existing } = await loginFor(email, pw);
    await createCollegeDocs({ cid, name: g('cgName'), short: g('cgShort'), city: g('cgCity'), type: g('cgType'), logo: logoData, website: g('cgWeb'), address: g('cgAddr'), phone: g('cgPhone'), contactName: g('ccName'), contactPhone: g('ccPhone'), cardName: (document.getElementById('cgCard').value || '').trim(), cardPowerOff: document.getElementById('cgPow').value === 'none', email, mods, crmUrl: crm, addons: readAddons(e.target) },
      { uid, existing, name: g('caName'), emp, empId, email, role: 'College admin', dept: 'Administration', mustChange: !existing });
    audit('College opened', g('cgName'), `admin ${email} · modules ${mods ? mods.join(', ') : 'all'}`, cid);
    const url = loginUrl(cid);
    const b = writeBatch(db); b.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid, data: { tempPw: existing ? '' : pw, existing, loginUrl: url, empId, email, name: g('caName'), college: g('cgName'), role: 'College admin' }, at: Date.now() }); await b.commit();
    const text = `Hi ${g('caName')},\n\n"${g('cgName')}" is now live on Yash ERP and you are its admin.\nLogin: ${url}\nEmployee ID: ${empId}  (or use ${email})\n${existing ? 'Password: your existing Yash ERP password' : 'One-time password: ' + pw}\n\n${existing ? 'You already have a Yash ERP login, so the same password works here.' : "At first login you'll set your own password."} Then add your departments, staff, classes and students.\n\n— Yash Infotech`;
    creds = `<div class="creds"><b>${esc(g('cgName'))} is live.</b> A welcome email with the login is on its way to ${esc(email)}. You can also send this yourself:<pre>${esc(text)}</pre><div class="row"><button type="button" data-copytxt="${esc(text)}">Copy message</button>${g('ccPhone') ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(g('ccPhone').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1'))}?text=${encodeURIComponent(text)}">Send on WhatsApp</a>` : ''}</div></div>`;
    open = false; logoData = ''; delete e.target.dataset.dirty; rr();
  } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'That email already has a login. Use a different email for this college admin.' : errMsg(x); btn.disabled = false; }
});
// Each college's own staff login page.
function collegeUrl(cid) { return new URL('./', location.href).href.replace(/[?#].*$/, '') + '?c=' + encodeURIComponent(cid); }
// Add a main admin: a login with a one-time password, emailed by the mailer; they set their own password at first sign-in.
document.addEventListener('submit', async e => {
  if (e.target.id !== 'supForm') return; e.preventDefault();
  const name = document.getElementById('spName').value.trim(), email = document.getElementById('spEmail').value.trim().toLowerCase(), m = document.getElementById('spMsg'), btn = e.target.querySelector('button');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { m.textContent = 'Enter a valid email.'; return; }
  btn.disabled = true; m.textContent = 'Creating…';
  try {
    const pw = genPw(), { uid, existing } = await loginFor(email, pw);
    const bt = writeBatch(db);
    bt.set(doc(db, 'supers', uid), { name, email, mustChange: !existing, at: Date.now(), by: S.uid }); auditIn(bt, 'Main admin added', name + ' <' + email + '>', '', '');
    if (!existing) bt.set(doc(db, 'logins', email), { email, uid, cid: '' });
    bt.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid: '', data: { tempPw: existing ? '' : pw, existing, name, email, empId: '', role: 'Main admin', college: 'the Yash ERP network' }, at: Date.now() });
    await bt.commit();
    supers = null; supOpen = false; supMsg = existing ? `${esc(name)} is now a main admin too. They sign in with the password they already have; a note is on its way to ${esc(email)}.` : `${esc(name)} is now a main admin. A one-time password is on its way to ${esc(email)}; it arrives within 5 minutes.`; rr();
  } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'This email already has a login. Use "Email login details" on it instead.' : errMsg(x); btn.disabled = false; }
});
// Which Gmail sends a college's emails (its own mailer must run under that Gmail).
document.addEventListener('change', async e => {
  if (!e.target.classList.contains('mfIn') || S.view !== 'platform') return;
  const v = e.target.value.trim().toLowerCase();
  if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { toast('Enter a full email address, or leave it empty.', true); return; }
  try { await updateDoc(doc(db, 'colleges', e.target.dataset.cid), { mailFrom: v }); toast(v ? `${e.target.dataset.cid} emails will go from ${v}.` : 'Back to the default sender (Yash Infotech).'); } catch (x) { toast(errMsg(x), true); }
});

document.addEventListener('change', async e => {
  if (e.target.id !== 'bkRestore' || !e.target.files[0]) return; const f = e.target.files[0], m = document.getElementById('bkMsg');
  if (!confirm('Put back records that are missing from the college in this backup? Existing records will not be changed.')) { e.target.value = ''; return; }
  try { const r = await restoreMissing(f, (n, k) => { if (m) m.textContent = `Restoring ${n}… ${k} put back`; }); const t = `${r.cid}: ${r.back} missing records put back, ${r.kept} already there${r.failed ? `, ${r.failed} could not be written` : ''}.`; if (m) m.textContent = t; toast(t); }
  catch (x) { toast(x.message || errMsg(x), true); } e.target.value = '';
});
