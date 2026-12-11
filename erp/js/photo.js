// "Add your photo for your ID card" — staff and students add (or change) their own photo from their login.
// It is saved to their documents (staff) or student record, and put straight onto their ID card: same card, same QR.
import { doc, getDoc, setDoc, updateDoc, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg } from './core.js?v=202612112336';
import { thumb, prepare } from './files.js?v=202612112336';

let state = null; // { has: bool } once known
export async function hasPhoto() {
  if (state) return state.has;
  try {
    if (S.me.student) { const s = await getDoc(D('students', S.me.sid)); state = { has: !!(s.exists() && s.data().photo) }; }
    else { const s = await getDoc(D('sdocs', S.uid)); state = { has: !!(s.exists() && s.data().photo) }; }
  } catch (_) { state = { has: true }; } // if unsure, don't nag
  return state.has;
}
export const photoKnown = () => state;
// The prompt card on Home.
export function photoPrompt() {
  if (!S.me || S.me.virtual || !state || state.has) return '';
  return `<div class="card photoask"><div class="pa-ic" aria-hidden="true">📷</div><div style="flex:1"><h2 style="margin:0">Add your photo for your ID card</h2>
    <p class="mut" style="margin:4px 0 10px">A clear face photo, like a passport photo: plain background, no cap or sunglasses. It goes straight onto your ID card.</p>
    <label class="btn pri up">Take or choose a photo<input type="file" accept="image/*" capture="user" data-myphoto hidden></label></div></div>`;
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
  state = { has: true };
  document.dispatchEvent(new CustomEvent('erp-photo'));
}
document.addEventListener('change', async e => {
  const i = e.target.closest('input[data-myphoto]'); if (!i || !i.files[0]) return;
  const lab = i.closest('label'); lab.classList.add('busy');
  try { await savePhoto(i.files[0]); toast('Photo saved. It is on your ID card now.'); window.__erpRender && window.__erpRender(); }
  catch (x) { toast(x.message || errMsg(x), true); }
  lab.classList.remove('busy');
});
