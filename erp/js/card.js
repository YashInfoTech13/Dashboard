// Public card page: what a phone shows after scanning an ID card's QR — the card, its benefits and a sign-in box under it.
// ?scan=1&c=<college> turns the page into a scan station (camera or USB/Bluetooth QR scanner).
import { doc, getDoc, addDoc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { signInWithEmailAndPassword, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { db, auth, esc, toEmp, loginKey, pseudoEmail, errMsg } from './core.js?v=202612111625';
import { cardFront, cardBack, cardStyles, loadOffers, KINDS } from './cardkit.js?v=202612111625';

const P = new URLSearchParams(location.search), app = document.getElementById('app');
const kinds = k => k === 'student' ? 'student' : 'staff';
async function college(cid) { try { const s = await getDoc(doc(db, 'colleges', cid)); return s.exists() ? s.data() : {}; } catch (_) { return {}; } }
async function card(token) { try { const s = await getDoc(doc(db, 'cards', token)); return s.exists() ? s.data() : null; } catch (_) { return null; } }
const offersHtml = (list, kc) => list.length ? `<div class="panel" style="--kc:${kc}"><h2>Card benefits</h2><ul class="offl">${list.map(o => `<li><b>${esc(o.partner || '')}</b> · ${esc(o.title || '')}${o.code ? ` <code>${esc(o.code)}</code>` : ''}${o.detail || o.till ? `<small>${esc(o.detail || '')}${o.till ? (o.detail ? ' · ' : '') + 'Valid till ' + esc(o.till) : ''}</small>` : ''}${o.link ? ` <a href="${esc(o.link)}" target="_blank" rel="noopener">Details</a>` : ''}</li>`).join('')}</ul></div>` : '';
const emHtml = c => { const em = c.em || {}; if (!c.blood && !em.phone && !c.med) return '';
  return `<div class="panel emp"><h2>In an emergency</h2><div class="emrow"><div class="embl"><small>Blood group</small><b>${esc(c.blood || '—')}</b></div><div><small>Contact</small><b>${esc(em.name || '—')}</b>${em.rel ? `<span>${esc(em.rel)}</span>` : ''}</div></div>
    ${c.med ? `<p class="emmed"><small>Allergies / medical</small>${esc(c.med)}</p>` : ''}${em.phone ? `<a class="btn call wide" href="tel:${esc(String(em.phone).replace(/[^0-9+]/g, ''))}">Call ${esc((em.name || 'contact').split(' ')[0])} · ${esc(em.phone)}</a>` : ''}</div>`; };
const top = col => `<div class="top">${col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : ''}<div><b>${esc(col.name || 'College')}</b><div>Smart ID card · Yash ERP</div></div></div>`;
cardStyles();

async function showCard(token) {
  const c = await card(token);
  if (!c) { app.innerHTML = `<div class="panel"><div class="state bad"><i>✕</i>This card could not be found.</div><p class="mut">Check that you scanned the QR on a college ID card.</p></div>`; return; }
  const col = await college(c.cid), offs = await loadOffers(c.cid, kinds(c.kind)), kc = (KINDS[c.kind] || KINDS.staff).c;
  document.title = `${c.name} · ${col.short || col.name || 'ID card'}`;
  app.innerHTML = `${top(col)}${c.active === false ? '<div class="state bad"><i>✕</i>This card has been replaced and is no longer valid.</div>' : ''}
    <div class="flip">${cardFront({ ...c, token }, col)}</div>
    ${emHtml(c)}${offersHtml(offs, kc)}
    <div class="panel"><h2>${c.kind === 'student' ? 'Student' : 'Staff'} ERP</h2><p class="mut">Sign in to ${esc(col.short || col.name || 'your college')} ERP with your ${c.kind === 'student' ? 'Student' : 'Employee'} ID <b>${esc(c.idNo || '')}</b> and your password.</p>
      <a class="btn wide" id="goLogin" href="./?c=${encodeURIComponent(c.cid)}">Sign in to ${esc(col.short || col.name || 'the ERP')}</a>
      <p class="mut" style="margin-top:10px">First time? Use the one-time password from your email or slip. Forgot it? Use “Forgot ID or password” on the next page.</p></div>
    <div id="open"></div><p class="foot">${esc(c.no || '')} · powered by Yash Infotech</p>`;
  onAuthStateChanged(auth, u => { const o = document.getElementById('open'); if (o) o.innerHTML = u ? `<a class="btn ghost wide" href="./?c=${encodeURIComponent(c.cid)}">Already signed in on this phone · open the ERP</a>` : ''; });
  document.getElementById('goLogin').addEventListener('click', () => { try { sessionStorage.setItem('li-prefill', JSON.stringify({ id: c.idNo, name: c.name })); } catch (_) {} });
}

// Scan station: camera (BarcodeDetector, or jsQR where that is missing) plus a text box for USB/Bluetooth scanners.
async function station(cid) {
  const col = await college(cid);
  app.innerHTML = `${top(col)}<div class="panel scan"><h2>Scan station</h2><video id="v" playsinline muted></video>
    <div class="row"><input id="w" placeholder="Or scan with a USB / Bluetooth scanner here" autocomplete="off"><button id="go">Check</button></div><p class="mut" id="camMsg">Starting the camera…</p></div>
    <div class="panel"><div class="seg" role="group" aria-label="Direction"><button type="button" data-dir="in" aria-pressed="true">Entry</button><button type="button" data-dir="out" aria-pressed="false">Exit</button></div><p class="mut" id="recMsg">Checking who is signed in…</p></div>
    <div id="res"></div><div class="panel"><h2>Recent scans</h2><ul class="hist" id="hist"><li class="mut">None yet.</li></ul></div>`;
  const hist = [], res = document.getElementById('res'); let dir = 'in', rec = false;
  document.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => { dir = b.dataset.dir; document.querySelectorAll('[data-dir]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
  onAuthStateChanged(auth, u => { rec = !!u; document.getElementById('recMsg').textContent = u ? `Recording every valid scan in the ${col.short || col.name || 'college'} gate log (signed in as ${u.email}).` : 'View only. To keep a gate and attendance log, sign in to the ERP on this device with an ID-card, IT or admin account, then reopen this page.'; });
  let last = '', lastAt = 0;
  async function check(text) {
    const m = String(text || '').match(/[?&]k=([A-Za-z0-9]+)/); const now = Date.now();
    if (text === last && now - lastAt < 4000) return; last = text; lastAt = now;
    if (!m) { res.innerHTML = '<div class="panel"><div class="state bad"><i>✕</i>Not a college ID card QR.</div></div>'; return; }
    const c = await card(m[1]), ok = c && c.active !== false && c.cid === cid;
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
    const offs = c ? await loadOffers(c.cid, kinds(c.kind)) : [];
    res.innerHTML = `<div class="panel"><div class="state ${ok ? 'ok' : 'bad'}"><i>${ok ? '✓' : '✕'}</i>${ok ? 'Valid card' : !c ? 'Unknown card' : c.cid !== cid ? 'Card from another college' : 'Card replaced: not valid'}</div>${c ? cardFront({ ...c, token: m[1] }, col) : ''}</div>${c ? emHtml(c) + offersHtml(offs, (KINDS[c.kind] || KINDS.staff).c) : ''}`;
    let logged = '';
    if (ok && rec) { try { const d = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); await addDoc(collection(db, 'colleges', cid, 'gatelog'), { ref: c.ref || '', kind: c.kind, name: c.name, idNo: c.idNo || '', no: c.no || '', dir, day: d, at: Date.now(), by: auth.currentUser.uid }); logged = dir === 'in' ? ' · entry logged' : ' · exit logged'; } catch (_) { rec = false; document.getElementById('recMsg').textContent = 'This account cannot record the gate log. Scans are shown only.'; } }
    hist.unshift(`${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })} · ${c ? esc(c.name) + ' · ' + esc(c.idNo || '') : 'unknown'} · ${ok ? 'valid' : 'not valid'}${logged}`);
    document.getElementById('hist').innerHTML = hist.slice(0, 15).map(h => `<li>${h}</li>`).join('');
  }
  const w = document.getElementById('w');
  w.addEventListener('keydown', e => { if (e.key === 'Enter') { check(w.value); w.value = ''; } });
  document.getElementById('go').addEventListener('click', () => { check(w.value); w.value = ''; });
  const msg = document.getElementById('camMsg'), v = document.getElementById('v');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.srcObject = stream; await v.play(); msg.textContent = 'Hold the card’s QR in front of the camera.';
    let detect;
    if ('BarcodeDetector' in window) { const bd = new window.BarcodeDetector({ formats: ['qr_code'] }); detect = async () => (await bd.detect(v))[0]?.rawValue; }
    else {
      await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      detect = async () => { if (!v.videoWidth) return; cv.width = 480; cv.height = Math.round(480 * v.videoHeight / v.videoWidth); g.drawImage(v, 0, 0, cv.width, cv.height); const r = window.jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); return r && r.data; };
    }
    const loop = async () => { try { const t = await detect(); if (t) await check(t); } catch (_) {} setTimeout(loop, 350); }; loop();
  } catch (_) { msg.textContent = 'Camera not available here. Use a USB / Bluetooth QR scanner in the box above, or open this page on a phone.'; v.hidden = true; w.focus(); }
}

async function showCert(code) {
  let r = null; try { const s = await getDoc(doc(db, 'certs', code)); r = s.exists() ? s.data() : null; } catch (_) {}
  const col = r ? await college(r.cid) : {};
  app.innerHTML = `${top(col)}<div class="panel">${r ? `<div class="state ok"><i>✓</i>Genuine certificate</div><h2>${esc(r.title)}</h2><p><b>${esc(r.name)}</b></p><p class="mut">No. ${esc(r.no)} · issued ${esc(new Date(r.issuedOn + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))} by ${esc(r.college || col.name || '')}${r.purpose ? ' · for ' + esc(r.purpose) : ''}</p><p class="mut">Check that these details match the paper in front of you.</p>`
    : '<div class="state bad"><i>✕</i>No certificate matches this code.</div><p class="mut">It may be forged or mistyped. Contact the college office.</p>'}</div><p class="foot">Verified by Yash ERP</p>`;
}

if (P.get('k')) showCard(P.get('k'));
else if (P.get('v')) showCert(P.get('v'));
else if (P.get('scan') && P.get('c')) station(P.get('c'));
else app.innerHTML = '<div class="panel"><h2>Scan an ID card</h2><p class="mut">Point your phone camera at the QR on a college ID card to open it here.</p></div>';
