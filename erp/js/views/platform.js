// All colleges — Yash Infotech's console: open a college in one form, watch each college's pulse, jump into any of them.
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, writeBatch, getCountFromServer, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, esc, slug, toEmp, genPw, loginFor, toast, errMsg, today, baseUrl, fmt, av } from '../core.js?v=202612112336';
import { createCollegeDocs } from '../main.js?v=202612112336';
import { readLogo, logoImg } from '../logo.js?v=202612112336';
import { offerForm, readOffer } from './idcards.js?v=202612112336';
import { DD_DEFAULT } from './examcell.js?v=202612112336';
let offs = null, offOpen = false;
async function loadOffs() { try { offs = (await getDocs(collection(db, 'offers'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (_) { offs = []; } window.__erpRender && window.__erpRender(); }
function offersSection() {
  if (offs === null) { offs = []; loadOffs(); }
  const cname = id => id === 'all' ? 'All colleges' : (S.colleges.find(c => c.id === id) || {}).short || id;
  return `<section class="card supers"><div class="row" style="justify-content:space-between"><div><h2>Offers on ID cards</h2><p class="sm mut">Tie-ups and vendor offers. They appear under every chosen college’s ID cards, on the scan page and in each person’s ERP.</p></div><button class="pri" data-off="new">+ Add offer</button></div>
    ${offOpen ? offerForm('pOffForm', `<div class="wide"><label>Show at</label><select name="cids" multiple size="4" required><option value="all" selected>All colleges</option>${S.colleges.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>`) : ''}
    ${offs.length ? `<ul class="offl">${offs.map(o => `<li><b>${esc(o.partner)}</b> · ${esc(o.title)}${o.code ? ' · code <code>' + esc(o.code) + '</code>' : ''} <span class="sm mut">${(o.cids || []).map(cname).map(esc).join(', ')} · ${o.aud === 'staff' ? 'staff' : o.aud === 'student' ? 'students' : 'staff and students'}${o.till ? ' · till ' + esc(new Date(o.till + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })) : ''}${o.active === false ? ' · paused' : ''}</span>
      <button class="sm" data-off="tog:${o.id}">${o.active === false ? 'Resume' : 'Pause'}</button> <button class="sm" data-off="del:${o.id}">Remove</button></li>`).join('')}</ul>` : '<p class="mut">No offers yet.</p>'}</section>
    <section class="card supers"><h2>Exam DivyaDrishti</h2><p class="sm mut">Online proctored exams and Mulyankan paper checking. Each college sets its own links under Exam cell.</p>
      <div class="row"><a class="btn" href="${DD_DEFAULT.site}" target="_blank" rel="noopener">Product website ↗</a><a class="btn" href="https://proctorx-demo.onrender.com/control" target="_blank" rel="noopener">Owner portal ↗</a><a class="btn" href="${DD_DEFAULT.exam}" target="_blank" rel="noopener">Demo exams ↗</a></div></section>`;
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
      ${c.contactName || c.email ? `<p class="sm mut">Contact: ${esc(c.contactName || '')}${c.contactPhone ? ' · ' + esc(c.contactPhone) : ''}${c.email ? ' · ' + esc(c.email) : ''}</p>` : ''}
      <div class="clink"><label class="sm mut" for="mf_${esc(c.id)}">Emails sent from</label><div class="row"><input id="mf_${esc(c.id)}" class="mfIn" data-cid="${esc(c.id)}" type="email" value="${esc(c.mailFrom || '')}" placeholder="yashinfotech13@gmail.com (default)" aria-label="Gmail that sends this college's emails"></div><p class="sm mut" style="margin:6px 0 0">That Gmail must run the Yash ERP mailer. Leave empty to send from Yash Infotech.</p></div>
      <div class="clink"><span class="sm mut">College login link</span><div class="row"><code>${esc(collegeUrl(c.id).replace(/^https?:\/\//, ''))}</code><button type="button" class="sm" data-copytxt="${esc(collegeUrl(c.id))}">Copy</button><a class="btn sm" href="${esc(collegeUrl(c.id))}" target="_blank" rel="noopener">Open ↗</a></div></div>
      <div class="row"><button class="pri" data-open="${esc(c.id)}">Open college ↗</button><button data-qr="${esc(c.id)}" title="Login link and QR code">Login link / QR</button><button data-mailadmin="${esc(c.id)}" title="Sends the college admin a fresh one-time password">Email admin login</button><button data-toggle="${esc(c.id)}">${c.active === false ? 'Reactivate' : 'Pause'}</button></div></article>`; }).join('') || '<p class="card mut">No colleges yet. Open the first one.</p>'}</div>
    ${offersSection()}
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
   <div class="wsteps"><span>1 · College</span><span>2 · Contact</span><span>3 · Admin login</span></div>
   <fieldset><legend>College</legend><div class="fgrid">
    <div class="logoup"><label>Logo</label><label class="drop" for="cgLogo"><span id="cgLogoPrev">${logoData ? `<img src="${logoData}" alt="">` : '<b>+</b><small>Upload logo</small>'}</span></label><input id="cgLogo" type="file" accept="image/*" hidden></div>
    <div><label for="cgName">College name *</label><input id="cgName" required maxlength="100" placeholder="e.g. SNBP College of Commerce"></div>
    <div><label for="cgShort">Short name *</label><input id="cgShort" required maxlength="30" placeholder="e.g. SNBP Commerce"></div>
    <div><label for="cgCode">College code (in links) *</label><input id="cgCode" required maxlength="40" placeholder="snbp-commerce"></div>
    <div><label for="cgType">Type</label><select id="cgType"><option>College</option><option>Institute</option><option>School</option><option>University</option></select></div>
    <div><label for="cgCity">City</label><input id="cgCity" maxlength="40" placeholder="Pune"></div>
    <div class="wide"><label for="cgWeb">Website</label><input id="cgWeb" type="url" maxlength="200" placeholder="https://www.college.edu.in"></div>
    <div class="wide"><label for="cgAddr">Address</label><input id="cgAddr" maxlength="200"></div></div></fieldset>
   <fieldset><legend>Contact person</legend><div class="fgrid">
    <div><label for="ccName">Name</label><input id="ccName" maxlength="80" placeholder="e.g. Director / Registrar"></div>
    <div><label for="ccPhone">Mobile</label><input id="ccPhone" type="tel" maxlength="20"></div>
    <div><label for="cgPhone">College phone</label><input id="cgPhone" type="tel" maxlength="20"></div></div></fieldset>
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
    try { await deleteDoc(doc(db, 'supers', b.dataset.supdel)); supers = null; toast('Removed from main admins. Their college account, if any, is unchanged.'); rr(); } catch (x) { toast(errMsg(x), true); }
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
  if (b.dataset.toggle) { const c = S.colleges.find(x => x.id === b.dataset.toggle); try { await updateDoc(doc(db, 'colleges', c.id), { active: c.active === false }); toast(c.active === false ? 'College reactivated.' : 'College paused: it disappears from the login list.'); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'cgForm') return; e.preventDefault();
  const vals = Object.fromEntries(['cgName', 'cgShort', 'cgCode', 'cgType', 'cgCity', 'cgWeb', 'cgAddr', 'cgPhone', 'ccName', 'ccPhone', 'caName', 'caEmail', 'caId', 'caPw'].map(id => [id, document.getElementById(id).value.trim()]));
  const g = id => vals[id], m = document.getElementById('cgMsg'), btn = e.target.querySelector('.pri');
  const cid = slug(g('cgCode')), empId = g('caId'), emp = toEmp(empId), email = g('caEmail').toLowerCase(), pw = g('caPw');
  if (!cid) { m.textContent = 'Enter a college code.'; return; }
  if (S.colleges.some(c => c.id === cid)) { m.textContent = 'That college code is already used.'; return; }
  if (!emp || emp.includes('@')) { m.textContent = 'Employee ID: letters and numbers only.'; return; }
  btn.disabled = true; m.textContent = 'Creating…';
  try {
    const { uid, existing } = await loginFor(email, pw);
    await createCollegeDocs({ cid, name: g('cgName'), short: g('cgShort'), city: g('cgCity'), type: g('cgType'), logo: logoData, website: g('cgWeb'), address: g('cgAddr'), phone: g('cgPhone'), contactName: g('ccName'), contactPhone: g('ccPhone'), email },
      { uid, existing, name: g('caName'), emp, empId, email, role: 'College admin', dept: 'Administration', mustChange: !existing });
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
    bt.set(doc(db, 'supers', uid), { name, email, mustChange: !existing, at: Date.now(), by: S.uid });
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
