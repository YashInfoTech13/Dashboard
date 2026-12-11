// Smart ID cards: card face (screen and print), QR codes and card offers. Shared by the ERP and the public card page.
import qrcode from './vendor/qrcode.mjs';
import { getDocs, collection, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, esc } from './core.js?v=202612111526';

const ymdNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const newToken = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint32Array(22)), x => a[x % a.length]).join(''); };
export const cardBase = () => new URL('./', location.href).href.replace(/[?#].*$/, '');
export const cardUrl = token => cardBase() + 'card.html?k=' + encodeURIComponent(token);
export const KINDS = { staff: { n: 'Staff', c: '#F2B705' }, student: { n: 'Student', c: '#2FC4B2' } };

// QR as crisp inline SVG (prints sharp at any size, no network needed).
export function qrSvg(text, px = 96, dark = '#0F1E4A') {
  try {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg class="qr" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="${dark}"/></svg>`;
  } catch (_) { return ''; }
}

// Offers on cards: from Yash Infotech (all colleges or chosen ones) and from the college itself.
export async function loadOffers(cid, kind) {
  const out = [];
  try { const sn = await getDocs(query(collection(db, 'offers'), where('cids', 'array-contains-any', [cid, 'all']))); sn.docs.forEach(d => out.push({ id: d.id, ...d.data() })); } catch (_) {}
  try { const sn = await getDocs(collection(db, 'colleges', cid, 'offers')); sn.docs.forEach(d => out.push({ id: d.id, ...d.data(), own: true })); } catch (_) {}
  const T = ymdNow();
  return out.filter(o => o.active !== false && (!o.till || o.till >= T) && (!kind || !o.aud || o.aud === 'all' || o.aud === kind)).sort((a, b) => (b.at || 0) - (a.at || 0));
}

const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const okImg = u => typeof u === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(u);

// c: { kind, no, name, role, dept, idNo, blood, photo, valid, token }   col: college { name, short, city, logo, phone, address }
export function cardFront(c, col = {}) {
  const k = KINDS[c.kind] || KINDS.staff;
  return `<div class="idc idc-f" style="--kc:${k.c}"><div class="idc-in">
    <div class="idc-top">${okImg(col.logo) ? `<img src="${col.logo}" alt="">` : `<span class="idc-mono">${esc(initials(col.short || col.name))}</span>`}<div><b>${esc(col.name || '')}</b><span>${esc(col.city || '')}</span></div></div>
    <div class="idc-mid"><div class="idc-ph">${okImg(c.photo) ? `<img src="${c.photo}" alt="">` : `<span>${esc(initials(c.name))}</span>`}</div>
      <div class="idc-tx"><b class="idc-nm">${esc(c.name || '')}</b><span>${esc(c.role || '')}</span><span>${esc(c.dept || '')}</span>
        <span class="idc-kv"><i>ID</i><b>${esc(c.idNo || '')}</b>${c.blood ? `<i>Blood</i><b>${esc(c.blood)}</b>` : ''}</span></div>
      <div class="idc-qr">${c.token ? qrSvg(cardUrl(c.token), 120) : ''}</div></div>
    <div class="idc-foot"><span class="idc-kind">${k.n}</span><span>${esc(c.no || '')}</span><span>${c.valid ? 'Valid till ' + esc(c.valid) : ''}</span></div></div></div>`;
}
export function cardBack(c, col = {}, offers = []) {
  const k = KINDS[c.kind] || KINDS.staff, list = offers.slice(0, 3);
  return `<div class="idc idc-b" style="--kc:${k.c}"><div class="idc-in">
    <b class="idc-bh">Card benefits</b>
    ${list.length ? `<ul class="idc-off">${list.map(o => `<li><b>${esc(o.partner || '')}</b> ${esc(o.title || '')}${o.code ? ` <i>Code ${esc(o.code)}</i>` : ''}</li>`).join('')}</ul>` : '<p class="idc-none">Scan the QR on the front to see the latest offers and tie-ups for you.</p>'}
    <p class="idc-ret">If found, please return to <b>${esc(col.name || '')}</b>${col.address ? ', ' + esc(col.address) : col.city ? ', ' + esc(col.city) : ''}${col.phone ? ' · ' + esc(col.phone) : ''}.</p>
    <div class="idc-sig"><span>Holder</span><span>Issuing authority</span></div></div></div>`;
}

export const CARD_CSS = `
.idc{container-type:inline-size;width:100%;max-width:430px;aspect-ratio:85.6/54;border-radius:3.6cqw;background:#fff;color:#14203F;box-shadow:0 1px 0 #D7DEEF,0 10px 28px -14px rgba(15,30,74,.45);overflow:hidden;position:relative;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.idc-in{position:absolute;inset:0;display:flex;flex-direction:column;padding:3.4cqw 4cqw 0 7.4cqw}
.idc:before{content:"";position:absolute;left:3.2cqw;top:0;bottom:0;width:1.4cqw;background:var(--kc)}
.idc-f:after{content:"";position:absolute;left:2.1cqw;top:43%;width:3.6cqw;height:3.6cqw;border-radius:50%;background:#fff;border:1cqw solid #0F1E4A}
.idc-top{display:flex;align-items:center;gap:2.4cqw;padding-bottom:2.2cqw;border-bottom:.35cqw solid #E3E8F4}
.idc-top img,.idc-mono{width:8.4cqw;height:8.4cqw;object-fit:contain;border-radius:1.6cqw;flex:none}
.idc-mono{display:grid;place-items:center;background:#0F1E4A;color:#fff;font-weight:800;font-size:3.2cqw}
.idc-top b{display:block;font-size:4.1cqw;line-height:1.1;letter-spacing:-.01em;color:#0F1E4A}.idc-top span{font-size:2.6cqw;color:#5A6688}
.idc-mid{flex:1;display:flex;gap:3cqw;align-items:center;min-height:0}
.idc-ph{width:20cqw;height:24cqw;border-radius:2cqw;overflow:hidden;flex:none;background:#E9EEF9;display:grid;place-items:center;border:.4cqw solid #fff;box-shadow:0 0 0 .35cqw #D7DEEF}
.idc-ph img{width:100%;height:100%;object-fit:cover}.idc-ph span{font-size:7cqw;font-weight:800;color:#0F1E4A}
.idc-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:.5cqw}
.idc-tx span{font-size:2.9cqw;color:#4A5578;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idc-nm{font-size:5.1cqw;line-height:1.05;color:#0F1E4A;letter-spacing:-.015em}
.idc-kv{display:grid!important;grid-template-columns:auto 1fr;gap:.2cqw 1.6cqw;margin-top:1cqw;align-items:baseline}
.idc-kv i{font-style:normal;font-size:2.3cqw;color:#7A86A8}.idc-kv b{font:700 3.3cqw/1.1 ui-monospace,Menlo,Consolas,monospace;color:#14203F;letter-spacing:.03em}
.idc-qr{width:22cqw;flex:none}.idc-qr svg{width:100%;height:auto;display:block}
.idc-foot{display:flex;justify-content:space-between;align-items:center;gap:2cqw;margin:0 -4cqw 0 -7.4cqw;padding:1.6cqw 4cqw 1.6cqw 7.4cqw;background:#0F1E4A;color:#C9D4F2;font-size:2.5cqw}
.idc-kind{background:var(--kc);color:#0F1E4A;font-weight:800;border-radius:1cqw;padding:.4cqw 1.6cqw;font-size:2.6cqw;letter-spacing:.02em}
.idc-b .idc-in{padding-top:4cqw;gap:1.6cqw}
.idc-bh{font-size:3.8cqw;color:#0F1E4A}
.idc-off{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:1.2cqw}
.idc-off li{font-size:2.8cqw;line-height:1.25;padding:1.2cqw 1.8cqw;border-radius:1.6cqw;background:#F4F6FB;border-left:.8cqw solid var(--kc)}
.idc-off i{font-style:normal;font-weight:700;color:#0F1E4A;white-space:nowrap}
.idc-none{font-size:2.9cqw;color:#4A5578;margin:0}
.idc-ret{font-size:2.5cqw;color:#5A6688;margin:auto 0 0}
.idc-sig{display:flex;justify-content:space-between;font-size:2.3cqw;color:#7A86A8;padding:5cqw 0 3cqw}.idc-sig span{border-top:.3cqw solid #B9C6E8;padding-top:.6cqw;min-width:26cqw;text-align:center}
`;
// Inject the card styles once into any page that shows cards.
export function cardStyles() { if (typeof document === 'undefined' || document.getElementById('idcCss')) return; const s = document.createElement('style'); s.id = 'idcCss'; s.textContent = CARD_CSS; document.head.appendChild(s); }

// Print a sheet: each card's front and back side by side, at the real size (85.6 × 54 mm), four per A4 page.
export function printCards(list, col, offersFor) {
  const w = window.open('', '_blank', 'width=1000,height=1100'); if (!w) return;
  const rows = list.map(c => `<div class="pr"><div class="pc">${cardFront(c, col)}</div><div class="pc">${cardBack(c, col, offersFor ? offersFor(c.kind) : [])}</div></div>`);
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ID cards · ${esc(col.short || col.name || '')}</title><style>${CARD_CSS}
    body{margin:10mm;font-family:system-ui,sans-serif}.pr{display:flex;gap:8mm;margin-bottom:7mm;break-inside:avoid}.pr:nth-child(4n){break-after:page}
    .pc{width:85.6mm;height:54mm}.pc .idc{max-width:none;width:85.6mm;height:54mm;box-shadow:0 0 0 .2mm #C9D2E6;border-radius:3mm}
    .note{font-size:12px;color:#4A5578;margin:0 0 6mm}@media print{.note{display:none}}</style></head><body>
    <p class="note">${list.length} card${list.length === 1 ? '' : 's'} · front and back at real size (85.6 × 54 mm). Print on A4 at 100% scale, cut, and laminate or use a PVC card printer.</p>
    ${rows.join('')}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}
