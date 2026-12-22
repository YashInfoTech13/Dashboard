// Public card page: what a phone shows after scanning an ID card's QR — the card, emergency details, offers,
// and a button to that college's ERP sign-in. It reads with plain web requests (no Firebase library), so it opens
// quickly on any phone browser. ?scan=1&c=<college> is the scan station; ?v=<code> checks a certificate.
import { cardFront, cardStyles, KINDS, esc, cardName, showValid, maskPhone } from './cardface.js?v=202612221951';
import { safeUrl } from './core.js?v=202612221951';
try { sessionStorage.removeItem('erpHeal'); } catch (_) {}

const P = new URLSearchParams(location.search), app = document.getElementById('app');
const F = (window.SNBP_CONFIG || {}).firebase || {}, BASE = `https://firestore.googleapis.com/v1/projects/${F.projectId}/databases/(default)/documents`;
// Firestore REST values → plain values.
const val = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'nullValue' in v ? null : 'mapValue' in v ? obj(v.mapValue.fields || {}) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'timestampValue' in v ? v.timestampValue : null;
const obj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));
async function get(path) { try { const r = await fetch(`${BASE}/${path}?key=${F.apiKey}`); if (!r.ok) return null; return obj((await r.json()).fields); } catch (_) { return null; } }
async function list(path) { try { const r = await fetch(`${BASE}/${path}?pageSize=50&key=${F.apiKey}`); if (!r.ok) return []; return ((await r.json()).documents || []).map(d => obj(d.fields)); } catch (_) { return []; } }
async function offersFor(cid, kind) {
  const out = [];
  try {
    const r = await fetch(`${BASE}:runQuery?key=${F.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'offers' }], where: { fieldFilter: { field: { fieldPath: 'cids' }, op: 'ARRAY_CONTAINS_ANY', value: { arrayValue: { values: [{ stringValue: cid }, { stringValue: 'all' }] } } } } } }) });
    if (r.ok) for (const x of await r.json()) if (x.document) out.push(obj(x.document.fields));
  } catch (_) {}
  out.push(...await list(`colleges/${encodeURIComponent(cid)}/offers`));
  const d = new Date(), T = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return out.filter(o => o.active !== false && (!o.till || o.till >= T) && (!o.aud || o.aud === 'all' || o.aud === kind)).sort((a, b) => (b.at || 0) - (a.at || 0));
}
const nice = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return d; } };
const kinds = k => k === 'student' ? 'student' : 'staff';
// Offers stay off the card: one button on the scan page opens them.
const offersHtml = (list, kc) => list.length ? `<div class="panel offp" style="--kc:${kc}"><button type="button" class="btn wide offbtn" aria-expanded="false" data-offtog>Offers on card <b>${list.length}</b></button>
  <ul class="offl" hidden>${list.map(o => `<li><b>${esc(o.partner || '')}</b> · ${esc(o.title || '')}${o.code ? ` <code>${esc(o.code)}</code>` : ''}${o.detail || o.till ? `<small>${esc(o.detail || '')}${o.till ? (o.detail ? ' · ' : '') + 'Valid till ' + esc(nice(o.till)) : ''}</small>` : ''}${o.link ? ` <a href="${esc(safeUrl(o.link))}" target="_blank" rel="noopener">Details</a>` : ''}</li>`).join('')}</ul></div>` : '';
const emHtml = c => { const em = c.em || {}; if (!c.blood && !em.phone && !c.med) return '';
  return `<div class="panel emp"><h2>In an emergency</h2><div class="emrow"><div class="embl"><small>Blood group</small><b>${esc(c.blood || '—')}</b></div><div><small>Contact</small><b>${esc(em.name || '—')}</b>${em.rel ? `<span>${esc(em.rel)}</span>` : ''}</div></div>
    ${c.med ? `<p class="emmed"><small>Allergies / medical</small>${esc(c.med)}</p>` : ''}${em.phone ? `<a class="btn call wide" href="tel:${esc(String(em.phone).replace(/[^0-9+]/g, ''))}">Call ${esc((em.name || 'contact').split(' ')[0])} · ${esc(maskPhone(em.phone))}</a>` : ''}</div>`; };
const top = col => `<div class="top">${col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : ''}<div><b>${esc(cardName(col) || 'College')}</b><div>Smart ID card · Yash ERP</div></div></div>`;
const loginLink = cid => './?c=' + encodeURIComponent(cid);
cardStyles();

async function showCard(token) {
  const c = await get('cards/' + encodeURIComponent(token));
  if (!c) { app.innerHTML = `<div class="panel"><div class="state bad"><i>✕</i>This card could not be found.</div><p class="mut">Check that you scanned the QR on a college ID card.</p></div>`; return; }
  const [col0, offs, net] = await Promise.all([get('colleges/' + encodeURIComponent(c.cid)).then(x => x || {}), offersFor(c.cid, kinds(c.kind)), get('meta/cards').then(x => x || {})]);
  const col = { ...col0, netPower: net.power || '', netValid: net.valid };
  const kc = (KINDS[c.kind] || KINDS.staff).c, who = c.kind === 'student' ? 'Student' : 'Employee';
  document.title = `${c.name} · ${col.short || col.name || 'ID card'}`;
  app.innerHTML = `${top(col)}${c.active === false ? '<div class="state bad"><i>✕</i>This card has been replaced and is no longer valid.</div>' : ''}
    <div class="flip">${cardFront({ ...c, token }, col)}</div>
    <div class="panel who"><dl><div><dt>Name</dt><dd>${esc(c.name)}</dd></div><div><dt>${c.kind === 'student' ? 'Class' : 'Designation'}</dt><dd>${esc(c.role || '—')}</dd></div><div><dt>${c.kind === 'student' ? 'Roll · year' : 'Department'}</dt><dd>${esc(c.dept || '—')}</dd></div><div><dt>${who} ID</dt><dd>${esc(c.idNo || '—')}</dd></div><div><dt>Card</dt><dd>${esc(c.no || '')}${c.valid && showValid(col) ? ' · valid ' + esc(c.valid) : ''}</dd></div></dl></div>
    ${emHtml(c)}${offersHtml(offs, kc)}
    <div class="panel"><h2>${esc(col.short || col.name || 'College')} ERP</h2><p class="mut">Sign in with your ${who} ID <b>${esc(c.idNo || '')}</b> and your password.</p>
      <a class="btn wide" id="goLogin" href="${loginLink(c.cid)}">Sign in to ${esc(col.short || col.name || 'the ERP')}</a>
      <p class="mut" style="margin-top:10px">First time? Use the one-time password from your email or slip. Forgot it? Use “Forgot ID or password” on the next page.</p></div>
    <p class="foot">${esc(c.no || '')} · powered by Yash Infotech</p>`;
  document.getElementById('goLogin').addEventListener('click', () => { try { sessionStorage.setItem('li-prefill', JSON.stringify({ id: c.idNo, name: c.name })); } catch (_) {} });
}

// Scan station: camera (BarcodeDetector, or jsQR where that is missing) plus a text box for USB/Bluetooth scanners.
// Signed in on this device with an ID-card / IT / admin account, it also keeps the gate log.
async function station(cid) {
  const [col0, net] = await Promise.all([get('colleges/' + encodeURIComponent(cid)).then(x => x || {}), get('meta/cards').then(x => x || {})]);
  const col = { ...col0, netPower: net.power || '', netValid: net.valid };
  app.innerHTML = `${top(col)}<div class="panel scan"><h2>Scan station</h2><video id="v" playsinline muted></video>
    <div class="row"><input id="w" placeholder="Or scan with a USB / Bluetooth scanner here" autocomplete="off"><button id="go">Check</button></div><p class="mut" id="camMsg">Starting the camera…</p></div>
    <div class="panel"><div class="seg" role="group" aria-label="Direction"><button type="button" data-dir="in" aria-pressed="true">Entry</button><button type="button" data-dir="out" aria-pressed="false">Exit</button></div><p class="mut" id="recMsg">Checking who is signed in…</p></div>
    <div id="res"></div><div class="panel"><h2>Recent scans</h2><ul class="hist" id="hist"><li class="mut">None yet.</li></ul></div>`;
  const hist = [], res = document.getElementById('res'); let dir = 'in', rec = null;
  document.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => { dir = b.dataset.dir; document.querySelectorAll('[data-dir]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
  // The gate log needs a signed-in account, so the Firebase library loads here only.
  import('./core.js?v=202612221951').then(async core => {
    const { onAuthStateChanged } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'), fs = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    onAuthStateChanged(core.auth, u => {
      rec = u ? (x => fs.addDoc(fs.collection(core.db, 'colleges', cid, 'gatelog'), { ...x, by: u.uid })) : null;
      document.getElementById('recMsg').textContent = u ? `Recording every valid scan in the ${col.short || col.name || 'college'} gate log (signed in as ${u.email}).` : 'View only. To keep a gate and attendance log, sign in to the ERP on this device with an ID-card, IT or admin account, then reopen this page.';
    });
  }).catch(() => { document.getElementById('recMsg').textContent = 'View only: the gate log could not start on this device.'; });
  let last = '', lastAt = 0;
  async function check(text) {
    const m = String(text || '').match(/[?&]k=([A-Za-z0-9]+)/); const now = Date.now();
    if (text === last && now - lastAt < 4000) return; last = text; lastAt = now;
    if (!m) { res.innerHTML = '<div class="panel"><div class="state bad"><i>✕</i>Not a college ID card QR.</div></div>'; return; }
    const c = await get('cards/' + m[1]), ok = c && c.active !== false && c.cid === cid;
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
    const offs = c ? await offersFor(c.cid, kinds(c.kind)) : [];
    res.innerHTML = `<div class="panel"><div class="state ${ok ? 'ok' : 'bad'}"><i>${ok ? '✓' : '✕'}</i>${ok ? 'Valid card' : !c ? 'Unknown card' : c.cid !== cid ? 'Card from another college' : 'Card replaced: not valid'}</div>${c ? `<div class="flip">${cardFront({ ...c, token: m[1] }, col)}</div>` : ''}</div>${c ? emHtml(c) + offersHtml(offs, (KINDS[c.kind] || KINDS.staff).c) : ''}`;
    let logged = '';
    if (ok && rec) { try { const d = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); await rec({ ref: c.ref || '', kind: c.kind, name: c.name, idNo: c.idNo || '', no: c.no || '', dir, day: d, at: Date.now() }); logged = dir === 'in' ? ' · entry logged' : ' · exit logged'; } catch (_) { rec = null; document.getElementById('recMsg').textContent = 'This account cannot record the gate log. Scans are shown only.'; } }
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

// Certificate check: ?v=<code> from the QR on a printed certificate.
async function showCert(code) {
  const r = await get('certs/' + encodeURIComponent(code)), col = r ? (await get('colleges/' + encodeURIComponent(r.cid))) || {} : {};
  app.innerHTML = `${top(col)}<div class="panel">${r ? `<div class="state ok"><i>✓</i>Genuine certificate</div><h2>${esc(r.title)}</h2><p><b>${esc(r.name)}</b></p><p class="mut">No. ${esc(r.no)} · issued ${esc(new Date(r.issuedOn + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))} by ${esc(r.college || col.name || '')}${r.purpose ? ' · for ' + esc(r.purpose) : ''}</p><p class="mut">Check that these details match the paper in front of you.</p>`
    : '<div class="state bad"><i>✕</i>No certificate matches this code.</div><p class="mut">It may be forged or mistyped. Contact the college office.</p>'}</div><p class="foot">Verified by Yash ERP</p>`;
}

if (P.get('k')) showCard(P.get('k'));
else if (P.get('v')) showCert(P.get('v'));
else if (P.get('scan') && P.get('c')) station(P.get('c'));
else app.innerHTML = '<div class="panel"><h2>Scan an ID card</h2><p class="mut">Point your phone camera at the QR on a college ID card to open it here.</p></div>';

// Offers toggle (no inline handlers: the page's security policy blocks them).
document.addEventListener('click', e => { const b = e.target.closest('[data-offtog]'); if (!b) return; const l = b.nextElementSibling, o = l.hidden; l.hidden = !o; b.setAttribute('aria-expanded', String(o)); b.firstChild.textContent = o ? 'Hide offers ' : 'Offers on card '; });
