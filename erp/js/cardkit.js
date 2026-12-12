// Smart ID cards in the ERP: the card face (from cardface.js) plus offers read with the Firebase SDK.
import { getDocs, getDoc, doc, collection, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './core.js?v=202612121038';
export * from './cardface.js?v=202612121038';
const ymdNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Offers on cards: from Yash Infotech (all colleges or chosen ones) and from the college itself.
export async function loadOffers(cid, kind) {
  const out = [];
  try { const sn = await getDocs(query(collection(db, 'offers'), where('cids', 'array-contains-any', [cid, 'all']))); sn.docs.forEach(d => out.push({ id: d.id, ...d.data() })); } catch (_) {}
  try { const sn = await getDocs(collection(db, 'colleges', cid, 'offers')); sn.docs.forEach(d => out.push({ id: d.id, ...d.data(), own: true })); } catch (_) {}
  const T = ymdNow();
  return out.filter(o => o.active !== false && (!o.till || o.till >= T) && (!kind || !o.aud || o.aud === 'all' || o.aud === kind)).sort((a, b) => (b.at || 0) - (a.at || 0));
}


// Network-wide ID-card defaults (set by Yash Infotech); every college follows them unless it sets its own.
export let NET = null;
export async function loadNet(force) { if (NET && !force) return NET; try { const s = await getDoc(doc(db, 'meta', 'cards')); const d = s.exists() ? s.data() : {}; NET = { power: d.power || '', valid: d.valid, examBase: d.examBase || '' }; } catch (_) { NET = NET || { power: '', valid: undefined }; } return NET; }
export const setNet = n => { NET = n; };
export const withNet = col => ({ ...(col || {}), netPower: NET ? NET.power : '', netValid: NET ? NET.valid : undefined });
