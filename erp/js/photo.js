// "Add your photo for your ID card" — staff and students add (or change) their own photo from their login.
// It is saved to their documents (staff) or student record, and put straight onto their ID card: same card, same QR.
import { doc, getDoc, setDoc, updateDoc, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg } from './core.js?v=202612132256';
import { thumb, prepare } from './files.js?v=202612132256';

let state = null; // { has: bool } once known
export async function hasPhoto() {
  if (state) return state.has;
  try {
    const s = S.me.student ? await getDoc(D('students', S.me.sid)) : await getDoc(D('sdocs', S.uid));
    state = { has: !!(s.exists() && s.data().photo), sign: !!(s.exists() && s.data().sign) };
  } catch (_) { state = { has: true, sign: true }; } // if unsure, don't nag
  return state.has;
}
export const photoKnown = () => state;
// The prompt card on Home.
export function photoPrompt() {
  if (!S.me || S.me.virtual || !state || (state.has && state.sign)) return '';
  return `<div class="card photoask"><div class="pa-ic" aria-hidden="true">📷</div><div style="flex:1"><h2 style="margin:0">Complete your ID card</h2>
    <p class="mut" style="margin:4px 0 10px">Two things go on your card: a clear face photo (plain background, no cap or sunglasses) and your signature (sign in dark ink on white paper and take a photo, or upload a scan).</p>
    <div class="row">${state.has ? '<span class="tag tl">✓ Photo added</span>' : '<label class="btn pri up">Take or choose a photo<input type="file" accept="image/*" capture="user" data-myphoto hidden></label>'}
    ${state.sign ? '<span class="tag tl">✓ Signature added</span>' : `<label class="btn ${state.has ? 'pri ' : ''}up">Upload your signature<input type="file" accept="image/*" data-mysign hidden></label>`}</div></div></div>`;
}
// A signature photo becomes a clean, cropped, high-contrast strip (paper turns white, ink stays dark).
export function signData(file) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type)) return rej(new Error('Please choose a photo or scan of your signature.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h), px = d.data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let i = 0; i < px.length; i += 4) { const l = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2], ink = l < 140; const v = ink ? Math.max(0, l * .6 - 20) : 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
        if (ink) { const p = i / 4, x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 <= x0 || y1 <= y0) return rej(new Error('No signature found in that photo. Sign in dark ink on plain white paper.'));
      g.putImageData(d, 0, 0); const pad = Math.round(Math.max(x1 - x0, y1 - y0) * .04), cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(w, x1 + pad) - cx, ch = Math.min(h, y1 + pad) - cy;
      const o = document.createElement('canvas'), s2 = Math.min(1, 600 / cw, 200 / ch); o.width = Math.round(cw * s2); o.height = Math.round(ch * s2);
      const og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, o.height); og.imageSmoothingQuality = 'high'; og.drawImage(c, cx, cy, cw, ch, 0, 0, o.width, o.height);
      res(o.toDataURL('image/png').length < 90000 ? o.toDataURL('image/png') : o.toDataURL('image/jpeg', .9));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That image could not be read.')); };
    img.src = url;
  });
}
export async function saveSign(file) {
  const sign = await signData(file), when = Date.now();
  if (S.me.student) await updateDoc(D('students', S.me.sid), { sign });
  else await setDoc(D('sdocs', S.uid), { uid: S.uid, name: S.me.name, sign, updatedAt: when }, { merge: true });
  const ref = S.me.student ? 'st_' + S.me.sid : 's_' + S.uid;
  try { const c = await getDoc(D('idcards', ref)); if (c.exists()) { await updateDoc(D('idcards', ref), { sign, at: when }); if (c.data().token) await updateDoc(doc(db, 'cards', c.data().token), { sign, at: when }); } } catch (_) {}
  state = { ...(state || {}), sign: true };
}
export async function savePhoto(file) {
  const small = await thumb(file), when = Date.now();
  if (S.me.student) await updateDoc(D('students', S.me.sid), { photo: small });
  else {
    const full = await prepare(file);
    const r = await addDoc(C('sfiles'), { uid: S.uid, k: 'photo', name: full.name, type: full.type, size: full.size, data: full.data, at: when, by: S.uid });
    await setDoc(D('sdocs', S.uid), { uid: S.uid, name: S.me.name, photo: small, items: { photo: { name: full.name, type: full.type, size: full.size, at: when, fileId: r.id } }, updatedAt: when }, { merge: true });
  }
  // Put it on the card, if one has been issued.
  const ref = S.me.student ? 'st_' + S.me.sid : 's_' + S.uid;
  try { const c = await getDoc(D('idcards', ref)); if (c.exists()) { await updateDoc(D('idcards', ref), { photo: small, at: when }); if (c.data().token) await updateDoc(doc(db, 'cards', c.data().token), { photo: small, at: when }); } } catch (_) {}
  state = { ...(state || {}), has: true };
  document.dispatchEvent(new CustomEvent('erp-photo'));
}
document.addEventListener('change', async e => {
  const sg = e.target.closest('input[data-mysign]');
  if (sg && sg.files[0]) { const lab = sg.closest('label'); lab.classList.add('busy'); try { await saveSign(sg.files[0]); toast('Signature saved. It is on your ID card now.'); window.__erpRender && window.__erpRender(); } catch (x) { toast(x.message || errMsg(x), true); } lab.classList.remove('busy'); return; }
  const i = e.target.closest('input[data-myphoto]'); if (!i || !i.files[0]) return;
  const lab = i.closest('label'); lab.classList.add('busy');
  try { await savePhoto(i.files[0]); toast('Photo saved. It is on your ID card now.'); window.__erpRender && window.__erpRender(); }
  catch (x) { toast(x.message || errMsg(x), true); }
  lab.classList.remove('busy');
});
