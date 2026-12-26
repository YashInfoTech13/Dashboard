// Canteen (add-on "canteen"). The canteen manager keeps the menu (price, veg / non-veg, in stock today) and the
// hostel mess's weekly menu. Students and staff pre-order from their phone and get a pickup token; the counter sees a
// live queue (placed → preparing → ready → collected) and the student gets a pop-up when the order is ready.
// Payment is cash or UPI at the counter (the ERP takes no money). Day-wise sales and best sellers for the manager.
// Data: canteen/menu = { items:[{ id, n, cat, p, veg, on }], mess:{ Mon:{ b, l, s, d } }, open, close }, corders/{id}.
import { getDocs, getDoc, setDoc, addDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isManager } from '../core.js?v=202612261620';
import { tabs, pill, empty, csv, printDoc, rr, has } from '../money.js?v=202612261620';
import { postNews } from '../tpnews.js?v=202612261620';

const boss = () => S.isSuper || isManager(S.me) || has('canteen');
const CATS = ['Breakfast', 'Meals', 'Snacks', 'Beverages', 'Desserts'], WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], MEALS = [['b', 'Breakfast'], ['l', 'Lunch'], ['s', 'Snacks'], ['d', 'Dinner']];
const OST = { placed: ['New', 'wip'], preparing: ['Preparing', 'wip'], ready: ['Ready to collect', 'tl'], collected: ['Collected', ''], cancelled: ['Cancelled', 'cl'] };
const rs = n => '₹' + (Math.round(n * 100) / 100).toLocaleString('en-IN');
const token = id => id.slice(0, 4).toUpperCase();
let M = null, O = null, key = '', busy = false, tab = '', cart = {}, cat = '', day = today(), form = false;
async function reload() {
  if (busy) return; busy = true;
  try {
    const m = await getDoc(D('canteen', 'menu')); M = m.exists() ? m.data() : { items: [], mess: {}, open: '08:00', close: '18:00' };
    const q = boss() ? query(C('corders'), where('date', '==', day)) : query(C('corders'), where('uid', '==', S.uid));
    O = (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
  } catch (x) { M = M || { items: [], mess: {} }; O = O || []; toast(errMsg(x), true); }
  key = S.cid + S.uid + day; busy = false; rr();
}
export const resetCanteen = () => { M = null; key = ''; cart = {}; };
const items = () => (M.items || []);
// The counter charges from the current menu: an order whose prices don't match it is flagged.
const menuTotal = o => o.items.reduce((t, i) => t + i.q * (((M.items || []).find(x => x.id === i.id) || i).p), 0);
const priceOff = o => Math.abs(menuTotal(o) - o.total) > 0.01;
const total = () => Object.entries(cart).reduce((t, [id, q]) => t + q * ((items().find(i => i.id === id) || {}).p || 0), 0);
const saveMenu = async () => { await setDoc(D('canteen', 'menu'), { ...M, at: Date.now(), by: S.uid }); };
const vegDot = v => `<i class="veg ${v ? 'v' : 'nv'}" title="${v ? 'Veg' : 'Non-veg'}"></i>`;

function orderView() {
  const L = items().filter(i => i.on && (!cat || i.cat === cat)), n = Object.values(cart).reduce((a, b) => a + b, 0), mine = boss() ? [] : O.filter(o => o.date === today() && !['collected', 'cancelled'].includes(o.status));
  return `${mine.map(o => `<div class="cntok ${o.status}"><div><span class="sm">Your token</span><b>${token(o.id)}</b></div><div style="flex:1">${o.items.map(i => `${i.q} × ${esc(i.n)}`).join(', ')}<br><span class="sm">${rs(o.total)} · pay at the counter</span></div>${pill(OST[o.status][0], OST[o.status][1])}${o.status === 'placed' ? `<button class="link sm" data-cn="cancel:${o.id}">Cancel</button>` : ''}</div>`).join('')}
    <div class="row chips" style="margin:6px 0 12px"><button class="chip${!cat ? ' on' : ''}" data-cncat="">All</button>${CATS.filter(c => items().some(i => i.on && i.cat === c)).map(c => `<button class="chip${cat === c ? ' on' : ''}" data-cncat="${c}">${c}</button>`).join('')}</div>
    ${L.length ? `<div class="cngrid">${L.map(i => `<div class="cnitem">${vegDot(i.veg)}<b>${esc(i.n)}</b><span class="mut sm">${esc(i.cat)}</span><div class="row" style="justify-content:space-between;margin-top:auto"><b>${rs(i.p)}</b>${cart[i.id] ? `<div class="qty"><button data-cn="minus:${i.id}" aria-label="One less">−</button><span>${cart[i.id]}</span><button data-cn="plus:${i.id}" aria-label="One more">+</button></div>` : `<button class="sm" data-cn="plus:${i.id}">Add</button>`}</div></div>`).join('')}</div>` : empty('Nothing on the menu right now.')}
    ${n ? `<div class="cncart"><span><b>${n}</b> item${n > 1 ? 's' : ''} · <b>${rs(total())}</b></span><button class="pri" data-cn="place">Place order</button><button class="link" data-cn="clear">Clear</button></div>` : ''}`;
}
function queueView() {
  const live = O.filter(o => ['placed', 'preparing', 'ready'].includes(o.status)).reverse();
  const col = (st, label, next, btn) => `<div class="cnq"><h3>${label} · ${live.filter(o => o.status === st).length}</h3>${live.filter(o => o.status === st).map(o => `<div class="cnord"><div class="row" style="justify-content:space-between"><b class="tk">${token(o.id)}</b><span class="sm mut">${new Date(o.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></div><div class="sm">${esc(o.name)}</div><ul>${o.items.map(i => `<li>${i.q} × ${esc(i.n)}</li>`).join('')}</ul>${priceOff(o) ? `<p class="sm warn">Prices differ from the menu: charge ${rs(menuTotal(o))}</p>` : ''}<div class="row" style="justify-content:space-between"><b>${rs(o.total)}</b><button class="pri sm" data-cn="${next}:${o.id}">${btn}</button></div></div>`).join('') || '<p class="mut sm">None</p>'}</div>`;
  return `<div class="ctl card"><div><label for="cnDay">Day</label><input id="cnDay" type="date" value="${day}"></div><div style="flex:0 0 auto;align-self:end"><button data-cn="refresh">Refresh</button></div></div>
    <div class="cnqs">${col('placed', 'New', 'preparing', 'Start')}${col('preparing', 'Preparing', 'ready', 'Ready')}${col('ready', 'Ready to collect', 'collected', 'Collected · paid')}</div>`;
}
function menuView() {
  return `<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button data-cn="additem">+ Add item</button></div>
    ${form ? `<form class="card" id="cnItem"><div class="fgrid"><div><label>Item *</label><input name="n" required maxlength="60"></div><div><label>Category</label><select name="cat">${CATS.map(c => `<option>${c}</option>`).join('')}</select></div><div><label>Price (₹) *</label><input name="p" type="number" min="0" step="0.5" required></div><div><label>Type</label><select name="veg"><option value="1">Veg</option><option value="0">Non-veg</option></select></div></div><div class="save"><button class="pri">Add</button><button type="button" data-cn="close">Close</button></div></form>` : ''}
    ${items().length ? `<div class="scroll"><table class="staff"><thead><tr><th></th><th>Item</th><th>Category</th><th>Price</th><th>In stock today</th><th></th></tr></thead><tbody>${items().map(i => `<tr><td>${vegDot(i.veg)}</td><td>${esc(i.n)}</td><td>${esc(i.cat)}</td><td><input type="number" min="0" step="0.5" value="${i.p}" data-cnp="${i.id}" style="width:90px" aria-label="Price of ${esc(i.n)}"></td><td><label class="chk"><input type="checkbox" data-cnon="${i.id}"${i.on ? ' checked' : ''}> ${i.on ? 'Yes' : 'Sold out'}</label></td><td><button class="link sm" data-cn="del:${i.id}">Remove</button></td></tr>`).join('')}</tbody></table></div>` : empty('Add the canteen’s items with prices.')}`;
}
function messView(edit) {
  const ms = M.mess || {}, td = WEEK[(new Date().getDay() + 6) % 7];
  return `<p class="mut sm">${edit ? 'Type the hostel mess menu for each day; students see it in their canteen page.' : 'This week’s hostel mess menu.'}</p>
    <form id="cnMess"><div class="scroll"><table class="staff mess"><thead><tr><th>Day</th>${MEALS.map(m => `<th>${m[1]}</th>`).join('')}</tr></thead><tbody>${WEEK.map(d => `<tr${d === td ? ' class="today"' : ''}><td><b>${d}</b></td>${MEALS.map(([k]) => `<td>${edit ? `<input name="${d}_${k}" maxlength="120" value="${esc((ms[d] || {})[k] || '')}">` : esc((ms[d] || {})[k] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${edit ? '<div class="save"><button class="pri">Save mess menu</button><button type="button" data-cn="printmess">Print</button></div>' : ''}</form>`;
}
function salesView() {
  const done = O.filter(o => o.status === 'collected'), byItem = {};
  done.forEach(o => o.items.forEach(i => { byItem[i.n] = byItem[i.n] || { q: 0, amt: 0 }; byItem[i.n].q += i.q; byItem[i.n].amt += i.q * i.p; }));
  const top = Object.entries(byItem).sort((a, b) => b[1].amt - a[1].amt);
  return `<div class="ctl card"><div><label for="cnDay">Day</label><input id="cnDay" type="date" value="${day}"></div><div style="flex:0 0 auto;align-self:end"><button data-cn="salescsv">Export</button></div></div>
    <div class="kpis k4"><div><span class="mut sm">Orders collected</span><b>${done.length}</b></div><div><span class="mut sm">Sales</span><b>${rs(done.reduce((t, o) => t + o.total, 0))}</b></div><div><span class="mut sm">Cancelled</span><b>${O.filter(o => o.status === 'cancelled').length}</b></div><div><span class="mut sm">Average order</span><b>${rs(done.length ? done.reduce((t, o) => t + o.total, 0) / done.length : 0)}</b></div></div>
    ${top.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Item</th><th>Sold</th><th>Amount</th></tr></thead><tbody>${top.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${v.q}</td><td>${rs(v.amt)}</td></tr>`).join('')}</tbody></table></div>` : empty('No sales on this day.')}`;
}
export default {
  render(el) {
    if (!M || key !== S.cid + S.uid + day) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const T = boss() ? [['queue', `Order queue · ${O.filter(o => ['placed', 'preparing', 'ready'].includes(o.status)).length}`], ['menu', 'Menu & prices'], ['mess', 'Mess menu'], ['sales', 'Sales']] : [['order', 'Order'], ['mess', 'Mess menu'], ['hist', 'My orders']];
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    el.innerHTML = `<div class="vhead"><div><h1>Canteen</h1><p class="mut">${boss() ? 'Live orders, menu, mess menu and sales.' : `Order ahead and collect with your token. Pay at the counter.${M.open ? ` Open ${esc(M.open)}–${esc(M.close || '')}.` : ''}`}</p></div></div>
      ${tabs(T, tab, 'data-cnt')}
      ${tab === 'order' ? orderView() : tab === 'queue' ? queueView() : tab === 'menu' ? menuView() : tab === 'mess' ? messView(boss()) : tab === 'sales' ? salesView()
      : (O.length ? `<div class="card"><ul class="inbox">${O.slice(0, 40).map(o => `<li><div style="flex:1"><b>${token(o.id)}</b> · ${esc(o.date)}<br><span class="sm mut">${o.items.map(i => `${i.q} × ${esc(i.n)}`).join(', ')}</span></div><b>${rs(o.total)}</b>${pill(OST[o.status][0], OST[o.status][1])}</li>`).join('')}</ul></div>` : empty('No orders yet.'))}`;
  }
};
document.addEventListener('change', async e => {
  if (!['canteen', 'mycanteen'].includes(S.view)) return; const t = e.target;
  if (t.id === 'cnDay') { day = t.value || today(); rr(); return; }
  try {
    if (t.dataset.cnon) { const i = items().find(x => x.id === t.dataset.cnon); i.on = t.checked; await saveMenu(); rr(); }
    if (t.dataset.cnp) { const i = items().find(x => x.id === t.dataset.cnp), p = +t.value; if (!(p >= 0)) return; i.p = p; await saveMenu(); toast('Price saved.'); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('click', async e => {
  if (!['canteen', 'mycanteen'].includes(S.view)) return;
  const t = e.target.closest('[data-cnt]'); if (t) { tab = t.dataset.cnt; rr(); return; }
  const c = e.target.closest('[data-cncat]'); if (c) { cat = c.dataset.cncat; rr(); return; }
  const b = e.target.closest('[data-cn]'); if (!b) return; const [a, id] = b.dataset.cn.split(':');
  try {
    if (a === 'plus') { cart[id] = Math.min(20, (cart[id] || 0) + 1); rr(); }
    if (a === 'minus') { cart[id] = (cart[id] || 0) - 1; if (cart[id] <= 0) delete cart[id]; rr(); }
    if (a === 'clear') { cart = {}; rr(); }
    if (a === 'additem') { form = !form; rr(); }
    if (a === 'close') { form = false; rr(); }
    if (a === 'refresh') { key = ''; rr(); }
    if (a === 'place') {
      const its = Object.entries(cart).map(([iid, q]) => { const i = items().find(x => x.id === iid); return i && i.on ? { id: iid, n: i.n, p: i.p, q } : null; }).filter(Boolean);
      if (!its.length) { toast('Those items are sold out.', true); cart = {}; rr(); return; }
      const rec = { uid: S.uid, name: S.me.name, who: S.me.student ? 'student' : 'staff', items: its, total: its.reduce((t, i) => t + i.p * i.q, 0), status: 'placed', date: today(), at: Date.now() };
      const r = await addDoc(C('corders'), rec); O.unshift({ id: r.id, ...rec }); cart = {}; toast(`Order placed. Your token is ${token(r.id)}.`); rr();
    }
    const o = (O || []).find(x => x.id === id);
    if (o && ['preparing', 'ready', 'collected', 'cancel'].includes(a)) {
      const st = a === 'cancel' ? 'cancelled' : a; await updateDoc(D('corders', id), { status: st, [st + 'At']: Date.now() }); o.status = st;
      if (st === 'ready') await postNews({ kind: 'notice', title: `Canteen: token ${token(o.id)} is ready`, text: o.items.map(i => `${i.q} × ${i.n}`).join(', '), link: o.who === 'student' ? '#mycanteen' : '#canteen', aud: ['uid:' + o.uid] }).catch(() => {});
      rr();
    }
    if (a === 'del') { M.items = items().filter(i => i.id !== id); await saveMenu(); rr(); }
    if (a === 'printmess') { const ms = M.mess || {}; printDoc('Mess menu', `<h2>Hostel mess menu</h2><table><thead><tr><th>Day</th>${MEALS.map(m => `<th>${m[1]}</th>`).join('')}</tr></thead><tbody>${WEEK.map(d => `<tr><td>${d}</td>${MEALS.map(([k]) => `<td>${esc((ms[d] || {})[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`); }
    if (a === 'salescsv') csv(`canteen sales ${day}.csv`, [['Token', 'Name', 'Items', 'Total', 'Status'], ...O.map(x => [token(x.id), x.name, x.items.map(i => `${i.q} x ${i.n}`).join('; '), x.total, OST[x.status][0]])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (!['canteen', 'mycanteen'].includes(S.view) || !['cnItem', 'cnMess'].includes(e.target.id)) return; e.preventDefault(); const f = e.target;
  try {
    if (f.id === 'cnItem') { M.items = [...items(), { id: 'i' + Date.now().toString(36), n: f.n.value.trim(), cat: f.cat.value, p: +f.p.value, veg: f.veg.value === '1', on: true }]; await saveMenu(); form = false; toast('Added.'); }
    if (f.id === 'cnMess') { const ms = {}; WEEK.forEach(d => { ms[d] = {}; MEALS.forEach(([k]) => { ms[d][k] = f[`${d}_${k}`].value.trim(); }); }); M.mess = ms; await saveMenu(); toast('Mess menu saved.'); }
    rr();
  } catch (x) { toast(errMsg(x), true); }
});
