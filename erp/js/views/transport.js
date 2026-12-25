// Transport (add-on "transport"). Bus routes with stops and pickup times, bus number, driver and phone, seats and the
// yearly fee per route. Students and staff are given a route and stop; they see their bus, pickup time and driver's
// number on their phone. The manager sees seats filled per route, prints the route-wise boarding list and exports fees.
// Data: transport/config = { routes:[{ id, name, bus, driver, phone, seats, fee, stops:[{ n, t }] }] }, tallot/{sid or uid}.
import { getDocs, getDoc, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isManager, activeStaff } from '../core.js?v=202612251149';
import { tabs, empty, csv, printDoc, rr, has, confirm2 } from '../money.js?v=202612251149';
import { className, classById } from '../academics.js?v=202612251149';

const boss = () => S.isSuper || isManager(S.me) || has('transport');
let CFG = null, AL = null, STU = null, key = '', busy = false, tab = 'routes', q = '', form = false, edit = '';
async function reload() {
  if (busy) return; busy = true;
  try {
    const c = await getDoc(D('transport', 'config')); CFG = c.exists() ? c.data() : { routes: [] };
    if (boss()) { AL = {}; (await getDocs(C('tallot'))).docs.forEach(d => { AL[d.id] = d.data(); }); STU = (await getDocs(C('students'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left'); }
    else { const me = S.me.student ? S.me.sid : S.uid, a = await getDoc(D('tallot', me)); AL = a.exists() ? { [me]: a.data() } : {}; }
  } catch (x) { CFG = CFG || { routes: [] }; AL = AL || {}; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetTransport = () => { CFG = null; key = ''; };
const R = () => CFG.routes || [], route = id => R().find(r => r.id === id);
const on = id => Object.values(AL).filter(a => a.route === id);
const saveCfg = async () => { await setDoc(D('transport', 'config'), { ...CFG, at: Date.now(), by: S.uid }); };
const rs = n => '₹' + (+n || 0).toLocaleString('en-IN');

function routesView() {
  const E = route(edit);
  return `<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button data-tr="add">+ Add a route</button></div>
    ${form ? `<form class="card" id="trF" data-id="${E ? E.id : ''}"><div class="fgrid"><div><label>Route name *</label><input name="name" required maxlength="50" value="${esc(E ? E.name : '')}" placeholder="e.g. Route 3 · Hinjewadi"></div><div><label>Bus number</label><input name="bus" maxlength="20" value="${esc(E ? E.bus : '')}" placeholder="MH 14 AB 1234"></div>
      <div><label>Driver</label><input name="driver" maxlength="40" value="${esc(E ? E.driver : '')}"></div><div><label>Driver’s phone</label><input name="phone" type="tel" maxlength="15" value="${esc(E ? E.phone : '')}"></div><div><label>Seats</label><input name="seats" type="number" min="1" max="120" value="${E ? E.seats : 50}"></div><div><label>Fee per year (₹)</label><input name="fee" type="number" min="0" value="${E ? E.fee : 0}"></div>
      <div class="wide"><label>Stops, one per line with the morning pickup time (e.g. “Wakad Chowk 07:20”) *</label><textarea name="stops" rows="5" required>${E ? esc(E.stops.map(s => `${s.n} ${s.t}`).join('\n')) : ''}</textarea></div></div>
      <div class="save"><button class="pri">${E ? 'Save route' : 'Add route'}</button><button type="button" data-tr="close">Close</button></div></form>` : ''}
    ${R().length ? `<div class="trgrid">${R().map(r => { const n = on(r.id).length; return `<div class="card trcard"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(r.name)}</h3><span class="tag${n >= r.seats ? ' cl' : ''}">${n}/${r.seats} seats</span></div>
      <p class="sm mut">${esc(r.bus || '')}${r.driver ? ' · ' + esc(r.driver) : ''}${r.phone ? ' · ' + esc(r.phone) : ''} · ${rs(r.fee)}/year</p>
      <ol class="trstops">${r.stops.map(s => `<li><span>${esc(s.n)}</span><b>${esc(s.t)}</b><small>${on(r.id).filter(a => a.stop === s.n).length || ''}</small></li>`).join('')}</ol>
      <div class="row"><button class="sm" data-tr="edit:${r.id}">Edit</button><button class="sm" data-tr="list:${r.id}">Boarding list</button><button class="link sm" data-tr="del:${r.id}">Remove</button></div></div>`; }).join('')}</div>` : empty('Add the college’s bus routes with their stops.')}`;
}
function allotView() {
  const P = [...(STU || []).map(s => ({ id: s.id, name: s.name, sub: `${s.roll || ''} · ${className(classById(s.classId))}`, kind: 'student', uid: s.uid || '', classId: s.classId })), ...activeStaff().map(s => ({ id: s.id, name: s.name, sub: `Staff · ${s.dept || ''}`, kind: 'staff', uid: s.id }))]
    .filter(p => !q || (p.name + ' ' + p.sub).toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  return `<div class="ctl card"><div style="flex:1"><label for="trQ">Find a student or staff member</label><input id="trQ" value="${esc(q)}" placeholder="Name, roll number or department"></div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Name</th><th>Now</th><th>Route and stop</th></tr></thead><tbody>${P.map(p => { const a = AL[p.id], r = a && route(a.route);
      return `<tr><td>${esc(p.name)}<br><span class="sm mut">${esc(p.sub)}</span></td><td>${r ? `<b>${esc(r.name)}</b><br><span class="sm">${esc(a.stop)}</span>` : '<span class="mut">—</span>'}</td>
      <td><div class="row" style="gap:6px"><select data-trsel="${p.id}" aria-label="Route and stop"><option value="">Pick a stop</option>${R().map(r => `<optgroup label="${esc(r.name)} (${on(r.id).length}/${r.seats})">${r.stops.map(s => `<option value="${r.id}|${esc(s.n)}"${a && a.route === r.id && a.stop === s.n ? ' selected' : ''}>${esc(s.n)} · ${esc(s.t)}</option>`).join('')}</optgroup>`).join('')}</select><button class="pri sm" data-tr="allot:${p.id}|${p.kind}|${p.uid}|${p.classId || ''}">Save</button>${a ? `<button class="sm" data-tr="drop:${p.id}">Remove</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>`;
}
function mineView() {
  const a = Object.values(AL)[0], r = a && route(a.route);
  if (!r) return `<div class="vhead"><div><h1>My bus</h1></div></div>${empty('You have not been given a bus route. Ask the transport office.')}`;
  return `<div class="vhead"><div><h1>My bus</h1><p class="mut">${esc(r.name)}</p></div></div>
    <div class="kpis k3"><div><span class="mut sm">Your stop</span><b style="font-size:20px">${esc(a.stop)}</b></div><div><span class="mut sm">Pickup</span><b>${esc((r.stops.find(s => s.n === a.stop) || {}).t || '')}</b></div><div><span class="mut sm">Bus</span><b style="font-size:20px">${esc(r.bus || '—')}</b></div></div>
    <div class="card">${r.driver ? `<p>Driver: <b>${esc(r.driver)}</b>${r.phone ? ` · <a href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}">${esc(r.phone)}</a>` : ''}</p>` : ''}<ol class="trstops">${r.stops.map(s => `<li class="${s.n === a.stop ? 'mystop' : ''}"><span>${esc(s.n)}</span><b>${esc(s.t)}</b></li>`).join('')}</ol><p class="sm mut">Fee: ${rs(r.fee)} per year.</p></div>`;
}
export default {
  render(el) {
    if (!CFG || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    if (!boss()) { el.innerHTML = mineView(); return; }
    const seats = R().reduce((t, r) => t + (+r.seats || 0), 0), used = Object.keys(AL).length;
    el.innerHTML = `<div class="vhead"><div><h1>Transport</h1><p class="mut">Bus routes, stops, boarding lists and transport fees.</p></div><div class="acts"><button data-tr="csv">Export fee list</button></div></div>
      <div class="kpis k4"><div><span class="mut sm">Routes</span><b>${R().length}</b></div><div><span class="mut sm">Seats</span><b>${seats}</b></div><div><span class="mut sm">Using the bus</span><b>${used}</b><small>${seats ? Math.round(used / seats * 100) : 0}% full</small></div><div><span class="mut sm">Fees per year</span><b style="font-size:20px">${rs(Object.values(AL).reduce((t, a) => t + (+(route(a.route) || {}).fee || 0), 0))}</b></div></div>
      ${tabs([['routes', 'Routes & stops'], ['allot', 'Give a route']], tab, 'data-trt')}${tab === 'routes' ? routesView() : allotView()}`;
  }
};
document.addEventListener('input', e => { if (S.view === 'transport' && e.target.id === 'trQ') { q = e.target.value; clearTimeout(window.__trT); window.__trT = setTimeout(() => { rr(); const i = document.getElementById('trQ'); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } }, 250); } });
document.addEventListener('click', async e => {
  if (S.view !== 'transport') return;
  const t = e.target.closest('[data-trt]'); if (t) { tab = t.dataset.trt; rr(); return; }
  const b = e.target.closest('[data-tr]'); if (!b) return; const [a, id] = b.dataset.tr.split(/:(.+)/);
  try {
    if (a === 'add') { form = !form || !!edit; edit = ''; rr(); }
    if (a === 'edit') { form = true; edit = id; rr(); scrollTo(0, 0); }
    if (a === 'close') { form = false; edit = ''; rr(); }
    if (a === 'del') { if (on(id).length) { toast('Move its riders to another route first.', true); return; } if (!confirm2(b)) return; CFG.routes = R().filter(r => r.id !== id); await saveCfg(); rr(); }
    if (a === 'allot') { const [pid, kind, uid, cls] = id.split('|'), v = (document.querySelector(`[data-trsel="${pid}"]`) || {}).value; if (!v) { toast('Pick a stop.', true); return; } const [rid, stop] = v.split('|'), r = route(rid);
      if (on(rid).length >= r.seats && !(AL[pid] && AL[pid].route === rid)) { toast(`${r.name} is full.`, true); return; }
      const p = kind === 'student' ? STU.find(s => s.id === pid) : activeStaff().find(s => s.id === pid);
      const rec = { kind, uid, name: p.name, roll: p.roll || '', classId: cls, route: rid, stop, from: today(), by: S.uid, at: Date.now() }; await setDoc(D('tallot', pid), rec); AL[pid] = rec; toast(`${p.name}: ${r.name}, ${stop}.`); rr(); }
    if (a === 'drop') { await deleteDoc(D('tallot', id)); delete AL[id]; toast('Removed from the route.'); rr(); }
    if (a === 'list') { const r = route(id), L = on(id); printDoc('Boarding list', `<h2>${esc(r.name)} · boarding list</h2><p>${esc(r.bus || '')} · ${esc(r.driver || '')} ${esc(r.phone || '')}</p>${r.stops.map(s => { const X = L.filter(x => x.stop === s.n); return X.length ? `<h3>${esc(s.n)} · ${esc(s.t)}</h3><table><tbody>${X.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.roll || x.kind)}</td><td>${esc(x.classId ? className(classById(x.classId)) : 'Staff')}</td><td style="width:80px"></td></tr>`).join('')}</tbody></table>` : ''; }).join('')}`); }
    if (a === 'csv') csv('transport fees.csv', [['Name', 'Roll', 'Class', 'Route', 'Stop', 'Fee per year'], ...Object.values(AL).map(x => [x.name, x.roll, x.classId ? className(classById(x.classId)) : 'Staff', (route(x.route) || {}).name || '', x.stop, (route(x.route) || {}).fee || 0])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'transport' || e.target.id !== 'trF') return; e.preventDefault(); const f = e.target;
  const stops = f.stops.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)[\s,–-]+(\d{1,2}[:.]\d{2})\s*(am|pm)?$/i); return m ? { n: m[1].trim().slice(0, 60), t: m[2].replace('.', ':') + (m[3] ? ' ' + m[3].toLowerCase() : '') } : { n: l.slice(0, 60), t: '' }; });
  if (!stops.length) { toast('Add at least one stop.', true); return; }
  const r = { id: f.dataset.id || 'r' + Date.now().toString(36), name: f.name.value.trim(), bus: f.bus.value.trim(), driver: f.driver.value.trim(), phone: f.phone.value.trim(), seats: +f.seats.value || 50, fee: +f.fee.value || 0, stops };
  // Riders keep their stop only if it still exists on the edited route.
  CFG.routes = f.dataset.id ? R().map(x => (x.id === r.id ? r : x)) : [...R(), r];
  try { await saveCfg(); form = false; edit = ''; toast('Route saved.'); } catch (x) { toast(errMsg(x), true); }
  rr();
});
