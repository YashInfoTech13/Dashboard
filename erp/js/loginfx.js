// Login page: the ERP's modules orbit the sign-in card and send pulses into it (the card is the key to all of them),
// the card tilts toward the pointer, and the "Scan ID card" tab reads the card's QR to fill in the ID.
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './core.js?v=202612121008';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const gateOn = () => { const g = $('#g-login'); return g && !g.hidden; };

/* ---------- the orbit ---------- */
const MODS = ['Attendance', 'Exams', 'Fees', 'Payroll', 'Library', 'ID cards', 'Timetable', 'Admissions', 'Tasks', 'Leave', 'Results', 'Joining', 'Purchase', 'Helpdesk', 'Feedback', 'Certificates', 'Online tests', 'Notices'];
const cv = $('#liNet'), g = cv && cv.getContext('2d');
let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, heroR = 0, heroB = 0, rx = 0, ry = 0, t0 = performance.now(), pulses = [], running = false;
const nodes = MODS.map((n, i) => ({ n, a: (i / MODS.length) * Math.PI * 2, ring: i % 3, gold: i % 4 === 0 }));
function size() {
  if (!cv) return; const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
  W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = $('#idCard'), cr = c ? c.getBoundingClientRect() : { left: W * .65, top: H * .3, width: 400, height: 500 };
  const hr = $('.hero2')?.getBoundingClientRect(); heroR = hr ? hr.right - r.left : 0; heroB = hr ? hr.bottom - r.top : 0;
  cx = cr.left - r.left + cr.width / 2; cy = cr.top - r.top + cr.height / 2;
  const narrow = W < 860; rx = narrow ? W * .62 : Math.min(W * .42, 640); ry = narrow ? Math.max(200, H * .32) : Math.min(H * .46, 380);
}
function pos(nd, t) {
  const k = [1, 1.28, 1.56][nd.ring], sp = [.018, -.012, .008][nd.ring];
  const a = nd.a + t * sp; return [cx + Math.cos(a) * rx * k * .78, cy + Math.sin(a) * ry * k * .78, a];
}
function frame(now) {
  if (!gateOn()) { running = false; return; }
  const t = (now - t0) / 1000;
  g.clearRect(0, 0, W, H);
  // faint rings
  g.lineWidth = 1;
  for (const k of [1, 1.28, 1.56]) { g.strokeStyle = 'rgba(160,185,255,.07)'; g.beginPath(); g.ellipse(cx, cy, rx * k * .78, ry * k * .78, 0, 0, Math.PI * 2); g.stroke(); }
  const P = nodes.map(nd => pos(nd, t));
  // spokes into the card
  for (const [x, y] of P) { const gr = g.createLinearGradient(x, y, cx, cy); gr.addColorStop(0, 'rgba(92,225,230,.16)'); gr.addColorStop(1, 'rgba(92,225,230,0)'); g.strokeStyle = gr; g.beginPath(); g.moveTo(x, y); g.lineTo(cx, cy); g.stroke(); }
  // new pulses
  if (!still && Math.random() < .06 && pulses.length < 14) { const i = Math.floor(Math.random() * nodes.length); pulses.push({ i, s: 0, v: .35 + Math.random() * .35, gold: nodes[i].gold }); }
  pulses = pulses.filter(p => p.s < 1);
  for (const p of pulses) {
    p.s += p.v / 60; const [x, y] = P[p.i], e = p.s * p.s, px = x + (cx - x) * e, py = y + (cy - y) * e;
    g.fillStyle = p.gold ? 'rgba(242,183,5,.95)' : 'rgba(92,225,230,.95)'; g.shadowColor = g.fillStyle; g.shadowBlur = 12;
    g.beginPath(); g.arc(px, py, 2.6, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
  }
  // stations
  g.font = '500 12px "DM Mono", ui-monospace, monospace'; g.textBaseline = 'middle';
  nodes.forEach((nd, i) => {
    const [x, y] = P[i]; if (x < -60 || x > W + 60 || y < -20 || y > H + 20) return;
    // fade stations that pass behind the headline so it stays readable
    const behind = W >= 860 && x < heroR + 40 ? Math.max(.12, (x - heroR + 160) / 200) : W < 860 && y < heroB + 20 ? .15 : 1; g.globalAlpha = Math.min(1, behind);
    g.fillStyle = '#0A1430'; g.strokeStyle = nd.gold ? '#F2B705' : '#5CE1E6'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = 'rgba(214,224,255,.62)'; g.textAlign = x < cx ? 'right' : 'left'; g.fillText(nd.n, x + (x < cx ? -11 : 11), y); g.globalAlpha = 1;
  });
  if (!still) requestAnimationFrame(frame); else running = false;
}
function start() { if (!cv || running || !gateOn()) return; running = true; size(); requestAnimationFrame(frame); }
if (cv) {
  addEventListener('resize', () => { size(); if (still) start(); });
  new MutationObserver(start).observe($('#g-login'), { attributes: true, attributeFilter: ['hidden'] });
  start();
}

/* ---------- card tilt ---------- */
const card = $('#idCard');
if (card && !still && matchMedia('(hover: hover)').matches) {
  $('#g-login').addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / innerWidth, y = (e.clientY - r.top - r.height / 2) / innerHeight;
    card.style.transform = `rotateY(${(x * 10).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg)`;
    card.style.setProperty('--hx', (50 + x * 120).toFixed(1) + '%'); card.style.setProperty('--hy', (50 + y * 120).toFixed(1) + '%');
  });
  $('#g-login').addEventListener('pointerleave', () => { card.style.transform = ''; });
}
/* ---------- pointer spotlight over the dot grid ---------- */
const gl = $('#g-login');
if (gl && !still && matchMedia('(hover: hover)').matches) {
  let raf = 0;
  gl.addEventListener('pointermove', e => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; gl.style.setProperty('--mx', e.clientX + 'px'); gl.style.setProperty('--my', e.clientY + 'px'); gl.classList.add('lit'); }); });
  gl.addEventListener('pointerleave', () => gl.classList.remove('lit'));
}

/* ---------- Password / Scan ID card ---------- */
let stream = null, loopT = 0;
function stopCam() { clearTimeout(loopT); if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
function tab(k) {
  for (const b of document.querySelectorAll('[data-lt]')) b.setAttribute('aria-selected', String(b.dataset.lt === k));
  $('#loginForm').hidden = k !== 'pw'; $('#liScan').hidden = k !== 'scan';
  if (k === 'scan') startScan(); else stopCam();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-lt]'); if (b) tab(b.dataset.lt); });
async function startScan() {
  const msg = $('#liScanMsg'), v = $('#liVid');
  msg.textContent = 'Starting the camera…';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.srcObject = stream; await v.play();
    msg.textContent = 'Hold your ID card’s QR in front of the camera.';
    let detect;
    if ('BarcodeDetector' in window) { const bd = new window.BarcodeDetector({ formats: ['qr_code'] }); detect = async () => (await bd.detect(v))[0]?.rawValue; }
    else {
      if (!window.jsQR) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      detect = async () => { if (!v.videoWidth) return; c.width = 480; c.height = Math.round(480 * v.videoHeight / v.videoWidth); x.drawImage(v, 0, 0, c.width, c.height); const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); return r && r.data; };
    }
    const loop = async () => { if (!stream) return; try { const t = await detect(); if (t && await useCode(t)) return; } catch (_) {} loopT = setTimeout(loop, 300); }; loop();
  } catch (_) { msg.textContent = 'No camera here. Type your ID instead, or scan your card with your phone camera: it opens your card with a sign-in box under it.'; }
}
// A card QR fills in the ID; a card from another college opens that college's sign-in.
async function useCode(text) {
  const m = String(text).match(/[?&]k=([A-Za-z0-9]+)/); if (!m) { $('#liScanMsg').textContent = 'That QR is not a college ID card.'; return false; }
  let c = null; try { const s = await getDoc(doc(db, 'cards', m[1])); c = s.exists() ? s.data() : null; } catch (_) {}
  if (!c || c.active === false) { $('#liScanMsg').textContent = c ? 'This card has been replaced. Use your new card.' : 'Card not found.'; return false; }
  stopCam(); if (navigator.vibrate) navigator.vibrate(60);
  const here = new URLSearchParams(location.search).get('c') || '';
  if (here !== c.cid) { sessionStorage.setItem('li-prefill', JSON.stringify({ id: c.idNo, name: c.name })); location.href = './?c=' + encodeURIComponent(c.cid); return true; }
  prefill(c.idNo, c.name); return true;
}
function prefill(id, name) {
  tab('pw'); $('#liId').value = id || ''; const hi = $('#liHi');
  hi.hidden = false; hi.textContent = `Hi ${String(name || '').split(' ')[0]}, your card is recognised. Enter your password.`;
  $('#liPw').focus();
}
try { const p = JSON.parse(sessionStorage.getItem('li-prefill') || 'null'); if (p) { sessionStorage.removeItem('li-prefill'); setTimeout(() => prefill(p.id, p.name), 300); } } catch (_) {}
window.__liUseCode = useCode; // for the scan station and tests
