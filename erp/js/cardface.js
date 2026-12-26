// Smart ID cards: the card face (screen and print) and QR codes. Shared by the ERP and the public card page.
import qrcode from './vendor/qrcode.js?v=202612261620';
// No Firebase here: the public card page loads this alone, so it opens fast on any phone.
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const okImg = u => typeof u === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(u);
// Per-college card settings (kept on the college record): name on the card, whether to print validity/dates, and a powered-by logo.
// A college without its own setting follows the network defaults (col.netPower / col.netValid, from meta/cards).
export const cardName = col => col.cardName || col.name || '';
// A phone number as a tel: link (10-digit Indian mobiles get +91), so the emergency QR dials it when scanned.
const telUri = ph => { let d = String(ph || '').replace(/[^\d+]/g, ''); if (d.replace(/\D/g, '').length < 6 || /x/i.test(ph)) return ''; if (/^\d{10}$/.test(d)) d = '+91' + d; return 'tel:' + d; };
// Printed numbers are masked (98XXXXXX21): the full number is only in the scan-to-call code.
export const maskPhone = ph => { const d = String(ph || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); return d.length < 6 ? String(ph || '') : d.slice(0, 2) + 'X'.repeat(d.length - 4) + d.slice(-2); };
// The front shows the department only when it adds something: not "Admissions" under "Admission Manager",
// and not the college's own name again (the department stays on the back).
const stem = w => w.toLowerCase().replace(/[^a-z]/g, '').replace(/(ments|ment|ions|ion|ies|es|s)$/, '');
const showDept = (c, col) => {
  const d = String(c.dept || '').trim(); if (!d) return false;
  const role = String(c.role || '').toLowerCase(), college = [col.short, col.name, cardName(col)].filter(Boolean).map(x => x.toLowerCase());
  if (role === d.toLowerCase() || college.some(x => x === d.toLowerCase() || x.split(/\s+/)[0] === d.toLowerCase())) return false;
  const roleStems = role.split(/[^a-z]+/).filter(Boolean).map(stem);
  const same = w => { const t = stem(w).replace(/y$/, ''); return roleStems.some(r => r === t || (t.length >= 5 && r.startsWith(t))); };
  return !d.split(/[^A-Za-z]+/).filter(w => w.length > 2 && !/^(of|and|the|dept|department)$/i.test(w)).every(same);
};
const collegePhone = col => col.phone || col.contactPhone || '';
const fullName = col => [cardName(col), (col.cardSub || '').trim()].filter(Boolean).join(', ');
export const showValid = col => (col.cardValid ?? col.netValid ?? true) !== false;
// The name block: either one name with the city under it, or (when the college sets a second line, e.g. "Wakad Campus, Pune")
// a large first line with the second line spread to exactly the same width under it.
const spread = t => [...String(t)].map(ch => ch === ' ' ? '<i class="sp"></i>' : `<i>${esc(ch)}</i>`).join('');
function orgBlock(col) {
  const n = cardName(col), sub = (col.cardSub || '').trim();
  if (sub) return `<div class="idc-org two"><div class="idc-lock"><b>${esc(n)}</b><span class="idc-sub" aria-label="${esc(sub)}">${spread(sub)}</span></div></div>`;
  return `<div class="idc-org${n.length > 70 ? ' xl xxl' : n.length > 44 ? ' xl' : n.length > 30 ? ' lg' : ''}"><b>${esc(n)}</b>${col.city ? `<span>${esc(col.city)}</span>` : ''}</div>`;
}
export const powerOf = col => col.cardPowerOff ? '' : (col.cardPower || col.netPower || '');

// c: { kind, no, name, role, dept, idNo, blood, photo, valid, token, em: { name, rel, phone }, med }   col: college { name, short, city, logo, phone, address }
// Portrait card (54 × 85.6 mm), the way it hangs on a lanyard.
export function cardFront(c, col = {}) {
  const k = KINDS[c.kind] || KINDS.staff;
  return `<div class="idc idc-f" style="--kc:${k.c}"><div class="idc-in">
    <span class="idc-slot" aria-hidden="true"></span>
    <div class="idc-top"><span class="idc-tile">${okImg(col.logo) ? `<img src="${col.logo}" alt="">` : `<span class="idc-mono">${esc(initials(col.short || col.name))}</span>`}</span>${orgBlock(col)}${okImg(powerOf(col)) ? `<span class="idc-tile idc-pow"><i>Powered by</i><img src="${powerOf(col)}" alt="Powered by"></span>` : '<span class="idc-tile idc-void" aria-hidden="true"></span>'}</div>
    <div class="idc-ph">${okImg(c.photo) ? `<img src="${c.photo}" alt="">` : `<span>${esc(initials(c.name))}</span>`}</div>
    <div class="idc-tx"><b class="idc-nm">${esc(c.name || '')}</b><span>${esc(c.role || '')}</span>${showDept(c, col) ? `<span>${esc(c.dept)}</span>` : ''}</div>
    <div class="idc-row"><div class="idc-ids"><span class="idc-kv"><i>ID</i><b>${esc(c.idNo || '')}</b></span>${c.valid && showValid(col) ? `<span class="idc-val"><i>Valid till</i><b>${esc(c.valid)}</b></span>` : ''}</div><div class="idc-qr">${c.token ? qrSvg(cardUrl(c.token), 120) : ''}</div></div>
    <div class="idc-foot"><span class="idc-kind">${k.n}</span><span class="idc-no">${esc(c.no || '')}</span></div></div></div>`;
}
export function cardBack(c, col = {}) {
  const k = KINDS[c.kind] || KINDS.staff, em = c.em || {}; // offers are not printed on the card; they open from the scan page
  const digits = x => String(x || '').replace(/\D/g, ''), sameAsPhone = em.name && digits(em.name).length >= 6 && digits(em.name) === digits(em.phone);
  const who = sameAsPhone ? '' : em.name || '', rel = em.rel && !/^(own|self)$/i.test(em.rel) ? em.rel : '';
  const issued = c.at ? new Date(c.at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '';
  const row = (t, v) => v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '';
  return `<div class="idc idc-b" style="--kc:${k.c}"><div class="idc-in">
    <span class="idc-slot" aria-hidden="true"></span>
    <section class="idc-em"><b class="idc-bh">In an emergency</b>
      <div class="idc-emg"><span class="idc-bl${c.blood ? '' : ' none'}"><i>Blood group</i><b>${esc(c.blood || 'Not given')}</b></span>
        <span><i>Call</i>${who ? `<b>${esc(who)}</b>` : ''}${rel ? `<small>${esc(rel)}</small>` : ''}<b class="idc-ph2${em.phone ? '' : ' none'}">${esc(em.phone ? maskPhone(em.phone) : 'Not given')}</b></span>${telUri(em.phone) ? `<span class="idc-callqr">${qrSvg(telUri(em.phone), 80, '#8E1F26')}<i>Scan to call</i></span>` : ''}</div>
      ${c.med ? `<p class="idc-med"><i>Medical</i> ${esc(c.med)}</p>` : ''}</section>
    <section class="idc-hold"><b class="idc-bh sm">Card holder</b><dl>
      ${row(c.kind === 'student' ? 'Student ID' : 'Employee ID', c.idNo)}${row(c.kind === 'student' ? 'Class' : 'Department', c.kind === 'student' ? c.role : c.dept)}
      ${row('Card number', c.no)}${showValid(col) ? row('Issued', issued) + row('Valid till', c.valid) : ''}</dl></section>
    <section class="idc-foot2"><ul class="idc-rules"><li>This card is the property of ${esc(fullName(col) || col.short || 'the college')} and is not transferable.</li><li>Wear it visibly on campus and show it when asked.</li><li>Report a lost card to the office at once; the old QR stops working when a new card is issued.</li></ul>
      <p class="idc-ret">If found, please return to <b>${esc(fullName(col))}</b>${col.address ? ', ' + esc(col.address) : col.city && !(col.cardSub || '').includes(col.city) ? ', ' + esc(col.city) : ''}.${collegePhone(col) ? `<br>Mobile: <b>${esc(collegePhone(col))}</b>` : ''}</p></section>
    <div class="idc-sig"><span>${okImg(c.sign) ? `<img src="${c.sign}" alt="Signature">` : ''}Holder</span><span>${okImg(col.authSign) ? `<img src="${col.authSign}" alt="Signature">` : ''}Issuing authority</span></div></div></div>`;
}

export const CARD_CSS = `
.idc{container-type:inline-size;width:100%;max-width:300px;aspect-ratio:54/85.6;border-radius:5.5%/3.5%;background:#fff;color:#14203F;box-shadow:0 1px 0 #D7DEEF,0 14px 34px -16px rgba(15,30,74,.5);overflow:hidden;position:relative;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.idc-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;padding:12cqw 7cqw 0;text-align:center}.idc-f .idc-in{padding-bottom:12cqw}
.idc:before{content:"";position:absolute;left:0;right:0;top:0;height:31%;background:#0F1E4A}
.idc:after{content:"";position:absolute;left:0;right:0;top:31%;height:1.6cqw;background:var(--kc)}
.idc-b:before{height:9cqw}.idc-b:after{top:9cqw}
.idc-slot{position:absolute;top:3.4cqw;left:50%;width:20cqw;height:3.6cqw;margin-left:-10cqw;border-radius:9cqw;background:#fff;opacity:.92;z-index:2}
.idc-top{position:static;width:100%;color:#fff;text-align:center}
.idc-org{position:relative;z-index:1;min-width:0;min-height:18cqw;display:flex;flex-direction:column;justify-content:center}.idc-org b{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:5.6cqw;line-height:1.12;letter-spacing:-.01em;text-wrap:balance}.idc-org span{display:block;margin-top:1cqw;font-size:3.4cqw;color:#B9C6E8;letter-spacing:.04em}
.idc-org.lg b{font-size:4.6cqw}.idc-org.xl b{font-size:3.8cqw}.idc-org.xxl b{font-size:3.2cqw;-webkit-line-clamp:4}
.idc-org.two{min-height:18cqw;align-items:center}.idc-lock{display:inline-flex;flex-direction:column;align-items:stretch;max-width:100%}
.idc-lock b{font-size:7.4cqw;line-height:1.05;letter-spacing:-.01em;white-space:nowrap;-webkit-line-clamp:unset;display:block}
.idc-org .idc-sub{display:flex;justify-content:space-between;margin-top:1.8cqw;font-size:3.9cqw;font-weight:800;color:#fff;line-height:1;text-transform:uppercase}.idc-sub i{font-style:normal}.idc-sub .sp{width:2.4cqw;flex:none}
/* College logo and "Powered by" logo: square tiles resting on the coloured line, either side of the photo */
.idc-tile{position:absolute;top:29cqw;z-index:2;width:19cqw;height:19cqw;border-radius:3.2cqw;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;box-shadow:0 1.4cqw 3cqw -1cqw rgba(0,0,0,.45)}
.idc-top>.idc-tile:first-child{left:5.5cqw}.idc-top>.idc-tile:last-child{right:5.5cqw}
.idc-tile>img{width:100%;height:100%;object-fit:contain;display:block}
.idc-mono{display:grid;place-items:center;color:#0F1E4A;font-weight:800;font-size:6cqw;width:100%;height:100%}
.idc-pow{justify-content:center;gap:1cqw;padding:2cqw 1cqw 1.6cqw;box-sizing:border-box}.idc-pow i{font-style:normal;font-weight:700;font-size:1.75cqw;line-height:1;color:#0F1E4A;letter-spacing:.1em;text-transform:uppercase;opacity:.75}.idc-pow img{width:100%;height:auto;max-height:12cqw;object-fit:contain;flex:1;min-height:0}
.idc-void{visibility:hidden}
.idc-ph{position:relative;z-index:1;width:40cqw;height:48cqw;border-radius:4cqw;overflow:hidden;flex:none;background:#E9EEF9;display:grid;place-items:center;border:1.2cqw solid #fff;box-shadow:0 2cqw 5cqw -2cqw rgba(15,30,74,.45);margin-top:5cqw}
.idc-ph img{width:100%;height:100%;object-fit:cover}.idc-ph span{font-size:13cqw;font-weight:800;color:#0F1E4A}
.idc-tx{display:flex;flex-direction:column;gap:.6cqw;margin-top:3.4cqw;width:100%}
.idc-tx span{font-size:4.6cqw;color:#4A5578;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idc-nm{font-size:8cqw;line-height:1.05;color:#0F1E4A;letter-spacing:-.02em}
.idc-row{display:flex;align-items:flex-end;gap:3cqw;width:100%;margin-top:auto;padding-bottom:3.4cqw;text-align:left}.idc-ids{flex:1;min-width:0;display:grid;grid-template-columns:auto auto;gap:1.6cqw 4cqw;align-content:end}.idc-val{grid-column:1/-1;display:flex;flex-direction:column}.idc-val i{font-style:normal;font-size:3.4cqw;color:#7A86A8}.idc-val b{font-size:4.2cqw;color:#14203F}
.idc-kv,.idc-blood{display:flex;flex-direction:column}.idc-kv i,.idc-blood i,.idc-emg i,.idc-med i{font-style:normal;font-size:3.4cqw;color:#7A86A8}
.idc-kv b{font:700 4.8cqw/1.1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.01em;overflow-wrap:anywhere}
.idc-blood b{font-size:6.4cqw;color:#C2333B;line-height:1.1}
.idc-qr{width:27cqw;margin-left:auto;flex:none}.idc-qr svg{width:100%;height:auto;display:block}
.idc-foot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:center;gap:2cqw;padding:2.8cqw 7cqw 3.4cqw;background:#0F1E4A;color:#C9D4F2;font-size:3.6cqw;white-space:nowrap}.idc-foot span{flex:none}.idc-no{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em}
.idc-kind{background:var(--kc);color:#0F1E4A;font-weight:800;border-radius:1.4cqw;padding:.6cqw 2.4cqw;font-size:3.8cqw}
.idc-b .idc-in{padding-top:13.5cqw;gap:2.2cqw;align-items:stretch;text-align:left;justify-content:space-between}
.idc-bh{font-size:4.8cqw;color:#0F1E4A}.idc-bh.sm{font-size:4.4cqw;margin-top:1cqw}
.idc-em{border:.6cqw solid #F3C7CB;background:#FFF5F5;border-radius:3cqw;padding:2.4cqw 3cqw}
.idc-emg{display:grid;grid-template-columns:auto 1fr auto;gap:3.5cqw;margin-top:1.4cqw;align-items:start}.idc-emg span{display:flex;flex-direction:column;min-width:0}
.idc-bl b{font-size:9.5cqw;line-height:1;color:#C2333B;font-weight:800}.idc-bl.none b{font-size:4.4cqw;color:#7A86A8;font-weight:600;line-height:1.3}
.idc-emg b{font-size:4.8cqw;line-height:1.2;overflow:hidden;text-overflow:ellipsis}.idc-emg small{font-size:3.6cqw;color:#7A86A8}.idc-emg .idc-ph2{font:700 5.2cqw/1.2 ui-monospace,Menlo,monospace;color:#0F1E4A}.idc-emg .idc-ph2.none{font:600 4.4cqw/1.3 inherit;font-family:inherit;color:#7A86A8}
.idc-emg .idc-callqr{align-items:center;gap:.6cqw}.idc-callqr svg{width:17cqw;height:auto;display:block}.idc-emg .idc-callqr i{font-size:2.6cqw;color:#8E1F26;font-weight:700;white-space:nowrap}
.idc-med{margin:1.4cqw 0 0;font-size:3.5cqw;line-height:1.3}
.idc-off{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:1.6cqw}
.idc-off li{font-size:3.8cqw;line-height:1.25;padding:1.8cqw 2.4cqw;border-radius:2cqw;background:#F4F6FB;border-left:1.2cqw solid var(--kc)}
.idc-off i{font-style:normal;font-weight:700;color:#0F1E4A}
.idc-none{font-size:3.8cqw;color:#4A5578;margin:0}
.idc-hold dl{display:grid;grid-template-columns:auto 1fr;gap:.8cqw 4cqw;margin:1.4cqw 0 0;font-size:3.5cqw}.idc-hold dl div{display:contents}.idc-hold dt{color:#7A86A8}.idc-hold dd{margin:0;font-weight:700;color:#14203F;text-align:right;overflow-wrap:anywhere}.idc-hold{border-top:.4cqw solid #E3E8F4;border-bottom:.4cqw solid #E3E8F4;padding:2cqw 0 2.2cqw}.idc-foot2{display:flex;flex-direction:column;gap:1.4cqw}.idc-rules{margin:0;padding-left:4cqw;font-size:3.15cqw;line-height:1.35;color:#4A5578;display:flex;flex-direction:column;gap:.5cqw;text-align:justify;hyphens:auto}.idc-ret{font-size:3.15cqw;color:#5A6688;margin:0;line-height:1.35;text-align:left}
.idc-sig{display:flex;justify-content:space-between;font-size:3.1cqw;color:#7A86A8;padding:3cqw 0 5cqw;flex:none}.idc-sig span{border-top:.4cqw solid #B9C6E8;padding-top:.8cqw;min-width:36cqw;text-align:center;position:relative}.idc-sig img{position:absolute;left:50%;bottom:calc(100% + .6cqw);transform:translateX(-50%);max-width:34cqw;max-height:9cqw;object-fit:contain;mix-blend-mode:multiply}
`;
// Inject the card styles once into any page that shows cards.
export function cardStyles() { if (typeof document === 'undefined' || document.getElementById('idcCss')) return; const s = document.createElement('style'); s.id = 'idcCss'; s.textContent = CARD_CSS; document.head.appendChild(s); }

// Print a sheet: each card's front and back side by side, at the real size (54 × 85.6 mm), three pairs per A4 page.
export function printCards(list, col, offersFor) {
  const w = window.open('', '_blank', 'width=1000,height=1100'); if (!w) return;
  const rows = list.map(c => `<div class="pr"><div class="pc">${cardFront(c, col)}</div><div class="pc">${cardBack(c, col, offersFor ? offersFor(c.kind) : [])}</div></div>`);
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ID cards · ${esc(col.short || col.name || '')}</title><style>${CARD_CSS}
    body{margin:10mm;font-family:system-ui,sans-serif}main{display:grid;gap:6mm}.pr{display:flex;gap:6mm;break-inside:avoid}.pr:nth-child(3n){break-after:page}
    .pc{width:54mm;height:85.6mm}.pc .idc{max-width:none;width:54mm;height:85.6mm;box-shadow:0 0 0 .2mm #C9D2E6;border-radius:3mm}
    .note{font-size:12px;color:#4A5578;margin:0 0 6mm}@media print{.note{display:none}}</style></head><body>
    <p class="note">${list.length} card${list.length === 1 ? '' : 's'} · front and back at real size (54 × 85.6 mm, portrait). Print on A4 at 100% scale, cut, and laminate or use a PVC card printer.</p>
    <main>${rows.join('')}</main></body></html>`);
  w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 400);
}
