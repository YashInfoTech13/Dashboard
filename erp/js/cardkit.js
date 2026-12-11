// Smart ID cards in the ERP: the card face (from cardface.js) plus offers read with the Firebase SDK.
import { getDocs, collection, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db } from './core.js?v=202612112342';
export * from './cardface.js?v=202612112342';
const ymdNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Offers on cards: from Yash Infotech (all colleges or chosen ones) and from the college itself.
export async function loadOffers(cid, kind) {
  const out = [];
  try { const sn = await getDocs(query(collection(db, 'offers'), where('cids', 'array-contains-any', [cid, 'all']))); sn.docs.forEach(d => out.push({ id: d.id, ...d.data() })); } catch (_) {}
  try { const sn = await getDocs(collection(db, 'colleges', cid, 'offers')); sn.docs.forEach(d => out.push({ id: d.id, ...d.data(), own: true })); } catch (_) {}
  const T = ymdNow();
  return out.filter(o => o.active !== false && (!o.till || o.till >= T) && (!kind || !o.aud || o.aud === 'all' || o.aud === kind)).sort((a, b) => (b.at || 0) - (a.at || 0));
}

