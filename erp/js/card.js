// Public card page: what a phone shows after scanning an ID card's QR — the card, its benefits and a sign-in box under it.
// ?scan=1&c=<college> turns the page into a scan station (camera or USB/Bluetooth QR scanner).
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { signInWithEmailAndPassword, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { db, auth, esc, toEmp, loginKey, pseudoEmail, errMsg } from './core.js?v=202612111526';
import { cardFront, cardBack, cardStyles, loadOffers, KINDS } from './cardkit.js?v=202612111526';

const P = new URLSearchParams(location.search), app = document.getElementById('app');
const kinds = k => k === 'student' ? 'student' : 'staff';
async function college(cid) { try { const s = await getDoc(doc(db, 'colleges', cid)); return s.exists() ? s.data() : {}; } catch (_) { return {}; } }
async function card(token) { try { const s = await getDoc(doc(db, 'cards', token)); return s.exists() ? s.data() : null; } catch (_) { return null; } }
const offersHtml = (list, kc) => list.length ? `<div class="panel" style="--kc:${kc}"><h2>Card benefits</h2><ul class="offl">${list.map(o => `<li><b>${esc(o.partner || '')}</b> · ${esc(o.title || '')}${o.code ? ` <code>${esc(o.code)}</code>` : ''}${o.detail || o.till ? `<small>${esc(o.detail || '')}${o.till ? (o.detail ? ' · ' : '') + 'Valid till ' + esc(o.till) : ''}</small>` : ''}${o.link ? ` <a href="${esc(o.link)}" target="_blank" rel="noopener">Details</a>` : ''}</li>`).join('')}</ul></div>` : '';
const top = col => `<div class="top">${col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : ''}<div><b>${esc(col.name || 'College')}</b><div>Smart ID card · Yash ERP</div></div></div>`;
cardStyles();

async function showCard(token) {
  const c = await card(token);
  if (!c) { app.innerHTML = `<div class="panel"><div class="state bad"><i>✕</i>This card could not be found.</div><p class="mut">Check that you scanned the QR on a college ID card.</p></div>`; return; }
  const col = await college(c.cid), offs = await loadOffers(c.cid, kinds(c.kind)), kc = (KINDS[c.kind] || KINDS.staff).c;
  document.title = `${c.name} · ${col.short || col.name || 'ID card'}`;
  app.innerHTML = `${top(col)}${c.active === false ? '<div class="state bad"><i>✕</i>This card has been replaced and is no longer valid.</div>' : ''}
    <div class="flip">${cardFront({ ...c, token }, col)}</div>
    ${offersHtml(offs, kc)}
    <form id="li" class="panel"><h2>Sign in to ${esc(col.short || col.name || 'your ERP')}</h2>
      <label for="id">${c.kind === 'student' ? 'Student ID' : 'Employee ID'} or email</label><input id="id" autocomplete="username" required value="${esc(c.idNo || '')}">
      <label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required>
      <button class="wide">Sign in</button><p class="err" id="err" role="alert"></p>
      <p class="mut">First time? Use the one-time password from your email or slip. Forgot it? <a href="./?c=${encodeURIComponent(c.cid)}">Use the login page</a>.</p></form>
    <div id="open"></div><p class="foot">${esc(c.no || '')} · powered by Yash Infotech</p>`;
  onAuthStateChanged(auth, u => { const o = document.getElementById('open'); if (o) o.innerHTML = u ? `<a class="btn ghost wide" href="./?c=${encodeURIComponent(c.cid)}">You are signed in · open the ERP</a>` : ''; });
  document.getElementById('li').addEventListener('submit', async e => {
    e.preventDefault(); const err = document.getElementById('err'), b = e.target.querySelector('button'); err.textContent = ''; b.disabled = true;
    try {
      const id = document.getElementById('id').value.trim(), key = toEmp(id); let email = key;
      if (!key.includes('@')) { const s = await getDoc(doc(db, 'logins', loginKey(c.cid, key))); email = s.exists() ? s.data().email : pseudoEmail(key); }
      await signInWithEmailAndPassword(auth, email, document.getElementById('pw').value);
      location.href = './?c=' + encodeURIComponent(c.cid);
    } catch (x) { err.textContent = errMsg(x); b.disabled = false; }
  });
}

// Scan station: camera (BarcodeDetector, or jsQR where that is missing) plus a text box for USB/Bluetooth scanners.
async function station(cid) {
  const col = await college(cid);
  app.innerHTML = `${top(col)}<div class="panel scan"><h2>Scan station</h2><video id="v" playsinline muted></video>
    <div class="row"><input id="w" placeholder="Or scan with a USB / Bluetooth scanner here" autocomplete="off"><button id="go">Check</button></div><p class="mut" id="camMsg">Starting the camera…</p></div>
    <div id="res"></div><div class="panel"><h2>Recent scans</h2><ul class="hist" id="hist"><li class="mut">None yet.</li></ul></div>`;
  const hist = [], res = document.getElementById('res');
  let last = '', lastAt = 0;
  async function check(text) {
    const m = String(text || '').match(/[?&]k=([A-Za-z0-9]+)/); const now = Date.now();
    if (text === last && now - lastAt < 4000) return; last = text; lastAt = now;
    if (!m) { res.innerHTML = '<div class="panel"><div class="state bad"><i>✕</i>Not a college ID card QR.</div></div>'; return; }
    const c = await card(m[1]), ok = c && c.active !== false && c.cid === cid;
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
    const offs = c ? await loadOffers(c.cid, kinds(c.kind)) : [];
    res.innerHTML = `<div class="panel"><div class="state ${ok ? 'ok' : 'bad'}"><i>${ok ? '✓' : '✕'}</i>${ok ? 'Valid card' : !c ? 'Unknown card' : c.cid !== cid ? 'Card from another college' : 'Card replaced: not valid'}</div>${c ? cardFront({ ...c, token: m[1] }, col) : ''}</div>${c ? offersHtml(offs, (KINDS[c.kind] || KINDS.staff).c) : ''}`;
    hist.unshift(`${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })} · ${c ? esc(c.name) + ' · ' + esc(c.idNo || '') : 'unknown'} · ${ok ? 'valid' : 'not valid'}`);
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

if (P.get('k')) showCard(P.get('k'));
else if (P.get('scan') && P.get('c')) station(P.get('c'));
else app.innerHTML = '<div class="panel"><h2>Scan an ID card</h2><p class="mut">Point your phone camera at the QR on a college ID card to open it here.</p></div>';
