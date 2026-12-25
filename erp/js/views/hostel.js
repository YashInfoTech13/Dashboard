// Hostel (add-on "hostel"). Blocks and rooms with beds, room allotment, outpasses with warden approval and gate
// out / in times, a night roll call that excuses students on an approved outpass, and occupancy and fee lists.
// A student sees their room and asks for an outpass from their phone.
// Data: hostel/config = { blocks:[{ id, name, gender, rooms:[{ no, beds }] }], fee, mess }, hallot/{sid}, outpass/{id}, hroll/{date}_{block}.
import { getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isManager, isApprover } from '../core.js?v=202612251127';
import { tabs, pill, empty, csv, printDoc, rr, has, confirm2 } from '../money.js?v=202612251127';
import { className, classById } from '../academics.js?v=202612251127';
import { postNews } from '../tpnews.js?v=202612251127';

const warden = () => S.isSuper || isManager(S.me) || isApprover(S.me) || has('hostel');
const OPS = { pending: ['Waiting', 'wip'], approved: ['Approved', 'tl'], out: ['Out now', 'wip'], back: ['Returned', ''], rejected: ['Not approved', 'cl'], cancelled: ['Cancelled', ''] };
const tm = ms => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
let CFG = null, AL = null, OP = null, STU = null, key = '', busy = false, tab = 'rooms', blk = '', q = '', ROLL = {}, form = false;
async function reload() {
  if (busy) return; busy = true;
  try {
    if (S.me.student) {
      const a = await getDoc(D('hallot', S.me.sid)); AL = a.exists() ? { [S.me.sid]: a.data() } : {};
      OP = (await getDocs(query(C('outpass'), where('sid', '==', S.me.sid)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => (y.at || 0) - (x.at || 0));
      try { const c = await getDoc(D('hostel', 'config')); CFG = c.exists() ? c.data() : { blocks: [] }; } catch (_) { CFG = { blocks: [] }; }
    } else {
      const c = await getDoc(D('hostel', 'config')); CFG = c.exists() ? c.data() : { blocks: [], fee: 0, mess: 0 };
      AL = {}; (await getDocs(C('hallot'))).docs.forEach(d => { AL[d.id] = d.data(); });
      OP = (await getDocs(C('outpass'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => (y.at || 0) - (x.at || 0));
      STU = (await getDocs(C('students'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left');
    }
  } catch (x) { CFG = CFG || { blocks: [] }; AL = AL || {}; OP = OP || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetHostel = () => { CFG = null; key = ''; };
const occ = (b, r) => Object.values(AL).filter(a => a.block === b && a.room === r);
const beds = () => (CFG.blocks || []).reduce((t, b) => t + b.rooms.reduce((x, r) => x + (+r.beds || 0), 0), 0);
const saveCfg = async () => { await setDoc(D('hostel', 'config'), { ...CFG, at: Date.now(), by: S.uid }); };

function roomsView() {
  const B = (CFG.blocks || []).find(b => b.id === blk) || (CFG.blocks || [])[0];
  return `<div class="row" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:10px"><div class="row chips">${(CFG.blocks || []).map(b => `<button class="chip${B && B.id === b.id ? ' on' : ''}" data-hb="${b.id}">${esc(b.name)} · ${b.gender}</button>`).join('')}</div><button data-ho="addblk">+ Add a block</button></div>
    ${form ? `<form class="card" id="hoBlk"><div class="fgrid"><div><label>Block name *</label><input name="name" required maxlength="40" placeholder="e.g. Girls Hostel A"></div><div><label>For</label><select name="gender"><option>Girls</option><option>Boys</option><option>Staff</option></select></div>
      <div class="wide"><label>Rooms (ranges and beds, e.g. “101-120 x3, 201-220 x2”) *</label><input name="rooms" required maxlength="300"></div></div><div class="save"><button class="pri">Add block</button><button type="button" data-ho="close">Close</button></div></form>` : ''}
    ${B ? `<div class="hogrid">${B.rooms.map(r => { const o = occ(B.id, r.no); return `<div class="horoom${o.length >= r.beds ? ' full' : o.length ? ' part' : ''}"><b>${esc(r.no)}</b><span>${o.length}/${r.beds}</span><small>${o.map(a => esc(a.name.split(' ')[0])).join(', ')}</small></div>`; }).join('')}</div><p class="sm mut">Green = free beds · amber = part filled · grey = full.</p>` : empty('No blocks yet. Add one with its rooms and beds.')}`;
}
function allotView() {
  const L = (STU || []).filter(s => !q || (s.name + ' ' + (s.roll || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  const freeRooms = (CFG.blocks || []).flatMap(b => b.rooms.filter(r => occ(b.id, r.no).length < r.beds).map(r => ({ b, r })));
  return `<div class="ctl card"><div style="flex:1"><label for="hoQ">Find a student</label><input id="hoQ" value="${esc(q)}" placeholder="Name or roll number"></div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Class</th><th>Room now</th><th>Allot / move</th></tr></thead><tbody>${L.map(s => { const a = AL[s.id];
      return `<tr><td>${esc(s.name)}<br><span class="sm mut">${esc(s.roll || '')} · ${esc(s.gender || '')}</span></td><td>${esc(className(classById(s.classId)))}</td><td>${a ? `<b>${esc(((CFG.blocks || []).find(b => b.id === a.block) || {}).name || '')} · ${esc(a.room)}</b>` : '<span class="mut">—</span>'}</td>
      <td><div class="row" style="gap:6px"><select data-hosel="${s.id}" aria-label="Room"><option value="">Pick a room with a free bed</option>${freeRooms.filter(x => !s.gender || x.b.gender === 'Staff' || x.b.gender.startsWith(s.gender === 'Female' ? 'Girl' : 'Boy')).map(x => `<option value="${x.b.id}|${esc(x.r.no)}">${esc(x.b.name)} · ${esc(x.r.no)} (${occ(x.b.id, x.r.no).length}/${x.r.beds})</option>`).join('')}</select><button class="pri sm" data-ho="allot:${s.id}">Allot</button>${a ? `<button class="sm" data-ho="vacate:${s.id}">Vacate</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>`;
}
function passView() {
  const todo = OP.filter(o => o.status === 'pending'), out = OP.filter(o => o.status === 'out' || (o.status === 'approved' && o.from <= Date.now() + 864e5));
  const row = o => `<tr><td>${esc(o.name)}<br><span class="sm mut">${esc(o.room || '')}</span></td><td>${esc(o.kind === 'home' ? 'Home visit' : 'Day outpass')}</td><td class="sm">${tm(o.from)}<br>to ${tm(o.to)}</td><td class="sm">${esc(o.place)} · ${esc(o.reason)}${o.parent ? `<br><span class="mut">Parent: ${esc(o.parent)}</span>` : ''}</td>
    <td>${o.status === 'pending' ? `<div class="row" style="gap:6px"><button class="pri sm" data-ho="pok:${o.id}">Approve</button><button class="sm" data-ho="pno:${o.id}">Decline</button></div>` : o.status === 'approved' ? `<button class="sm" data-ho="pout:${o.id}">Mark out at gate</button>` : o.status === 'out' ? `<span class="sm">Out ${tm(o.outAt)}</span> <button class="sm" data-ho="pin:${o.id}">Mark back</button>${Date.now() > o.to ? ' <span class="tag cl">Late</span>' : ''}` : pill(OPS[o.status][0], OPS[o.status][1]) + (o.inAt ? `<br><span class="sm mut">back ${tm(o.inAt)}</span>` : '')}</td></tr>`;
  return `${todo.length ? `<h3>To decide · ${todo.length}</h3><div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Type</th><th>When</th><th>Where · why</th><th></th></tr></thead><tbody>${todo.map(row).join('')}</tbody></table></div>` : ''}
    <h3>Out now and leaving soon</h3>${out.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Type</th><th>When</th><th>Where · why</th><th>Gate</th></tr></thead><tbody>${out.map(row).join('')}</tbody></table></div>` : '<p class="mut">Nobody is out.</p>'}
    <h3>History</h3>${OP.filter(o => ['back', 'rejected', 'cancelled'].includes(o.status)).slice(0, 30).length ? `<div class="scroll"><table class="staff"><tbody>${OP.filter(o => ['back', 'rejected', 'cancelled'].includes(o.status)).slice(0, 30).map(row).join('')}</tbody></table></div>` : '<p class="mut">None yet.</p>'}`;
}
function rollView() {
  const B = (CFG.blocks || []).find(b => b.id === blk) || (CFG.blocks || [])[0]; if (!B) return empty('Add a block first.');
  const k = `${today()}_${B.id}`, R = ROLL[k], L = Object.entries(AL).filter(([, a]) => a.block === B.id).sort((x, y) => (x[1].room + x[1].name).localeCompare(y[1].room + y[1].name));
  if (R === undefined) { ROLL[k] = null; getDoc(D('hroll', k)).then(d => { ROLL[k] = d.exists() ? d.data() : { absent: [] }; rr(); }).catch(() => { ROLL[k] = { absent: [] }; rr(); }); return '<p class="mut">Loading…</p>'; }
  if (R === null) return '<p class="mut">Loading…</p>';
  const outNow = new Set(OP.filter(o => o.status === 'out' || (o.status === 'approved' && o.from <= Date.now() && o.to >= Date.now())).map(o => o.sid)), ab = new Set(R.absent || []);
  return `<div class="row chips" style="margin-bottom:10px">${(CFG.blocks || []).map(b => `<button class="chip${B.id === b.id ? ' on' : ''}" data-hb="${b.id}">${esc(b.name)}</button>`).join('')}</div>
    <form id="hoRoll" data-k="${k}" class="card"><p class="sm">Tonight’s roll call for ${esc(B.name)}: everyone starts present; tap anyone missing. Students on an approved outpass are excused.${R.at ? ` Last saved ${tm(R.at)} by ${esc(R.byName || '')}.` : ''}</p>
    <div class="roll">${L.map(([sid, a]) => `<label class="rs${ab.has(sid) ? ' ab' : ''}${outNow.has(sid) ? ' od' : ''}"><input type="checkbox" name="ab" value="${sid}"${ab.has(sid) ? ' checked' : ''}${outNow.has(sid) ? ' disabled' : ''} hidden><b>${esc(a.room)}</b><span>${esc(a.name)}</span><i>${outNow.has(sid) ? 'On outpass' : ab.has(sid) ? 'Missing' : 'Present'}</i></label>`).join('') || '<p class="mut">No students in this block.</p>'}</div>
    <div class="save"><button class="pri">Save roll call</button></div></form>`;
}
function stuView() {
  const a = AL[S.me.sid], B = a && (CFG.blocks || []).find(b => b.id === a.block);
  return `<div class="vhead"><div><h1>Hostel</h1><p class="mut">Your room and outpasses.</p></div>${a ? '<div class="acts"><button class="pri" data-ho="newpass">+ Ask for an outpass</button></div>' : ''}</div>
    ${a ? `<div class="kpis k3"><div><span class="mut sm">Block</span><b style="font-size:20px">${esc(B ? B.name : a.block)}</b></div><div><span class="mut sm">Room</span><b>${esc(a.room)}</b></div><div><span class="mut sm">Since</span><b style="font-size:18px">${esc(a.from || '')}</b></div></div>` : empty('You have no hostel room. The warden allots rooms.')}
    ${form ? `<form class="card" id="hoPass"><div class="fgrid"><div><label>Type</label><select name="kind"><option value="day">Day outpass</option><option value="home">Home visit (overnight)</option></select></div>
      <div><label>Leaving *</label><input name="from" type="datetime-local" required></div><div><label>Back by *</label><input name="to" type="datetime-local" required></div>
      <div><label>Going to *</label><input name="place" required maxlength="80"></div><div class="wide"><label>Reason *</label><input name="reason" required maxlength="200"></div><div><label>Parent’s mobile</label><input name="parent" type="tel" maxlength="15"></div></div>
      <div class="save"><button class="pri">Send to warden</button><button type="button" data-ho="close">Close</button></div></form>` : ''}
    ${(OP || []).length ? `<div class="card"><h2 style="margin-top:0">My outpasses</h2><ul class="inbox">${OP.map(o => `<li><div style="flex:1"><b>${o.kind === 'home' ? 'Home visit' : 'Day outpass'}</b> · ${esc(o.place)}<br><span class="sm mut">${tm(o.from)} to ${tm(o.to)} · ${esc(o.reason)}</span></div>${pill(OPS[o.status][0], OPS[o.status][1])}${o.status === 'pending' ? `<button class="link sm" data-ho="pcancel:${o.id}">Cancel</button>` : ''}</li>`).join('')}</ul></div>` : ''}`;
}
export default {
  render(el) {
    if (!CFG || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    if (S.me.student) { el.innerHTML = stuView(); return; }
    const used = Object.keys(AL).length, tot = beds(), pend = OP.filter(o => o.status === 'pending').length;
    el.innerHTML = `<div class="vhead"><div><h1>Hostel</h1><p class="mut">Rooms, allotment, outpasses and the night roll call.</p></div><div class="acts"><button data-ho="csv">Export residents</button><button data-ho="print">Print room list</button></div></div>
      <div class="kpis k4"><div><span class="mut sm">Beds</span><b>${tot}</b></div><div><span class="mut sm">Residents</span><b>${used}</b><small>${tot ? Math.round(used / tot * 100) : 0}% full</small></div><div><span class="mut sm">Outpasses to decide</span><b class="${pend ? 'warn' : ''}">${pend}</b></div><div><span class="mut sm">Out now</span><b>${OP.filter(o => o.status === 'out').length}</b></div></div>
      ${tabs([['rooms', 'Rooms'], ['allot', 'Allot rooms'], ['pass', `Outpasses${pend ? ' · ' + pend : ''}`], ['roll', 'Night roll call']], tab, 'data-hot')}
      ${!warden() ? '<p class="mut">Only the warden and admins can change the hostel.</p>' : tab === 'rooms' ? roomsView() : tab === 'allot' ? allotView() : tab === 'pass' ? passView() : rollView()}`;
  }
};
const parseRooms = t => String(t).split(',').flatMap(part => { const m = part.trim().match(/^([A-Za-z]*)(\d+)\s*(?:-\s*(\d+))?\s*(?:x\s*(\d+))?$/i); if (!m) return []; const a = +m[2], b = m[3] ? +m[3] : a, n = Math.max(1, Math.min(12, +m[4] || 2)); return Array.from({ length: Math.min(300, b - a + 1) }, (_, i) => ({ no: m[1] + (a + i), beds: n })); });
document.addEventListener('input', e => { if (S.view === 'hostel' && e.target.id === 'hoQ') { q = e.target.value; clearTimeout(window.__hoT); window.__hoT = setTimeout(() => { rr(); const i = document.getElementById('hoQ'); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } }, 250); } });
document.addEventListener('click', async e => {
  if (!['hostel', 'myhostel'].includes(S.view)) return;
  const t = e.target.closest('[data-hot]'); if (t) { tab = t.dataset.hot; rr(); return; }
  const hb = e.target.closest('[data-hb]'); if (hb) { blk = hb.dataset.hb; rr(); return; }
  const rs = e.target.closest('#hoRoll label.rs'); if (rs) { const i = rs.querySelector('input'); if (i.disabled) return; e.preventDefault(); i.checked = !i.checked; rs.classList.toggle('ab', i.checked); rs.querySelector('i').textContent = i.checked ? 'Missing' : 'Present'; return; }
  const b = e.target.closest('[data-ho]'); if (!b) return; const [a, id] = b.dataset.ho.split(':');
  try {
    if (a === 'addblk' || a === 'newpass') { form = !form; rr(); }
    if (a === 'close') { form = false; rr(); }
    if (a === 'allot') { const v = (document.querySelector(`[data-hosel="${id}"]`) || {}).value; if (!v) { toast('Pick a room.', true); return; } const [bk, room] = v.split('|'), s = STU.find(x => x.id === id);
      const rec = { sid: id, uid: s.uid || '', name: s.name, roll: s.roll || '', classId: s.classId, block: bk, room, from: today(), by: S.uid, at: Date.now() }; await setDoc(D('hallot', id), rec); AL[id] = rec; toast(`${s.name} → room ${room}.`); rr(); }
    if (a === 'vacate') { if (!confirm2(b)) return; await deleteDoc(D('hallot', id)); delete AL[id]; toast('Room vacated.'); rr(); }
    const o = (OP || []).find(x => x.id === id);
    if (o && ['pok', 'pno', 'pout', 'pin', 'pcancel'].includes(a)) {
      const upd = a === 'pok' ? { status: 'approved', byName: S.me.name, by: S.uid } : a === 'pno' ? { status: 'rejected', byName: S.me.name, by: S.uid } : a === 'pout' ? { status: 'out', outAt: Date.now() } : a === 'pin' ? { status: 'back', inAt: Date.now(), late: Date.now() > o.to } : { status: 'cancelled' };
      await updateDoc(D('outpass', id), upd); Object.assign(o, upd);
      if (['pok', 'pno'].includes(a) && o.uid) await postNews({ kind: 'notice', title: `Outpass ${a === 'pok' ? 'approved' : 'not approved'}: ${o.place}`, text: `${tm(o.from)} to ${tm(o.to)}`, link: '#myhostel', aud: ['uid:' + o.uid] }).catch(() => {});
      toast({ pok: 'Approved. The student has been told.', pno: 'Declined.', pout: 'Marked out.', pin: 'Marked back.', pcancel: 'Cancelled.' }[a]); rr();
    }
    if (a === 'csv' || a === 'print') {
      const L = Object.values(AL).sort((x, y) => (x.block + x.room + x.name).localeCompare(y.block + y.room + y.name)), bn = id2 => ((CFG.blocks || []).find(z => z.id === id2) || {}).name || id2;
      if (a === 'csv') csv('hostel residents.csv', [['Block', 'Room', 'Name', 'Roll', 'Class', 'Since'], ...L.map(x => [bn(x.block), x.room, x.name, x.roll, className(classById(x.classId)), x.from])]);
      else printDoc('Hostel room list', `<h2>Hostel residents</h2><table><thead><tr><th>Block</th><th>Room</th><th>Name</th><th>Roll</th><th>Class</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(bn(x.block))}</td><td>${esc(x.room)}</td><td>${esc(x.name)}</td><td>${esc(x.roll)}</td><td>${esc(className(classById(x.classId)))}</td></tr>`).join('')}</tbody></table>`);
    }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!['hoBlk', 'hoPass', 'hoRoll'].includes(f.id)) return; e.preventDefault();
  try {
    if (f.id === 'hoBlk') { const rooms = parseRooms(f.rooms.value); if (!rooms.length) throw new Error('Write rooms like “101-120 x3”.'); const b = { id: 'b' + Date.now().toString(36), name: f.name.value.trim(), gender: f.gender.value, rooms }; CFG.blocks = [...(CFG.blocks || []), b]; await saveCfg(); blk = b.id; form = false; toast(`${b.name}: ${rooms.length} rooms added.`); }
    if (f.id === 'hoPass') { const fr = new Date(f.from.value).getTime(), to = new Date(f.to.value).getTime(); if (!(to > fr)) throw new Error('“Back by” must be after “Leaving”.'); const a = AL[S.me.sid];
      const rec = { sid: S.me.sid, uid: S.uid, name: S.me.name, roll: S.me.roll || '', block: a.block, room: a.room, kind: f.kind.value, from: fr, to, place: f.place.value.trim(), reason: f.reason.value.trim(), parent: f.parent.value.trim(), status: 'pending', at: Date.now() };
      const r = await addDoc(C('outpass'), rec); OP.unshift({ id: r.id, ...rec }); form = false; toast('Sent to the warden.'); }
    if (f.id === 'hoRoll') { const ab = [...f.querySelectorAll('input[name=ab]:checked')].map(i => i.value), rec = { absent: ab, at: Date.now(), by: S.uid, byName: S.me.name }; await setDoc(D('hroll', f.dataset.k), rec); ROLL[f.dataset.k] = rec; toast(ab.length ? `Saved: ${ab.length} missing.` : 'Saved: everyone present.'); }
    rr();
  } catch (x) { toast(x.message && !x.code ? x.message : errMsg(x), true); }
});
