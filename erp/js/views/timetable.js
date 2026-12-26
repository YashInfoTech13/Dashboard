// Timetable: weekly grid per class (days × periods), clash checks for faculty and rooms, my week, faculty load, room use, today's classes.
import { getDocs, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, isLead, isTeacher, byUid, activeStaff, setting, today, parse } from '../core.js?v=202612261426';
import { className, classById } from '../academics.js?v=202612261426';
import { tabs, empty, csv, printDoc, rr } from '../money.js?v=202612261426';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEF_PERIODS = [['09:00', '09:55'], ['10:00', '10:55'], ['11:00', '11:55'], ['12:30', '13:25'], ['13:30', '14:25'], ['14:30', '15:25']];
let TT = null, tab = 'class', cls = '', cell = '', busy = false;
// Firestore cannot hold an array inside an array, so period timings are stored as [{s,e}] and read back as [[s,e]].
export const unpack = t => ({ ...t, periods: Array.isArray(t && t.periods) ? t.periods.map(x => Array.isArray(x) ? x : [x.s || '', x.e || '']) : undefined });
const pack = P => P.map(([s, e]) => ({ s, e }));
export async function loadTT() { if (busy) return; busy = true; try { TT = {}; (await getDocs(C('timetables'))).docs.forEach(d => { TT[d.id] = unpack(d.data()); }); } catch (x) { TT = TT || {}; } busy = false; rr(); }
const periods = c => (TT[c] && TT[c].periods) || DEF_PERIODS;
export const ttAll = () => TT;
export const periodsOf = c => ((TT || {})[c] && TT[c].periods) || DEF_PERIODS;
const g = (c, k) => ((TT[c] || {}).grid || {})[k];
// Everything a person teaches across all classes: [{day, p, classId, sub, room, start, end}]
export function weekOf(uid) {
  const out = []; if (!TT) return out;
  for (const [c, t] of Object.entries(TT)) for (const [k, v] of Object.entries(t.grid || {})) if (v.fac === uid) { const [d, p] = k.split('|'); const pr = periods(c)[+p] || []; out.push({ day: d, p: +p, classId: c, sub: v.sub, room: v.room, start: pr[0], end: pr[1] }); }
  return out.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.start || '').localeCompare(b.start || ''));
}
export function todaysClasses() {
  if (!isTeacher(S.me)) return '';
  if (TT === null) { TT = {}; loadTT(); return ''; }
  const d = DAYS[(parse(today()).getDay() + 6) % 7], list = weekOf(S.uid).filter(x => x.day === d);
  if (!list.length) return '';
  return `<section class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Today’s classes</h2><a class="btn sm" href="#timetable" data-go-tab="mine">My week</a></div>
    <ul class="inbox">${list.map(x => `<li><b>${esc(x.start || '')}–${esc(x.end || '')}</b> · ${esc(subName(x.classId, x.sub))} · ${esc(className(classById(x.classId)) || '')}${x.room ? ' · room ' + esc(x.room) : ''} <a class="link" href="#attendance">Mark attendance</a></li>`).join('')}</ul></section>`;
}
const subName = (c, code) => ((classById(c) || {}).subjects || []).find(s => s.code === code)?.name || code;
function clash(c, k, fac, room) {
  for (const [o, t] of Object.entries(TT)) { if (o === c) continue; const v = (t.grid || {})[k]; if (!v) continue;
    if (fac && v.fac === fac) return `${byUid(fac).name || 'This teacher'} already teaches ${className(classById(o))} then.`;
    if (room && v.room && v.room.toLowerCase() === room.toLowerCase()) return `Room ${room} is taken by ${className(classById(o))} then.`; }
  return '';
}

export default {
  render(el) {
    { const w = sessionStorage.getItem('erp-tab'); if (w) { sessionStorage.removeItem('erp-tab'); tab = w; } }
    if (TT === null) { TT = {}; loadTT(); }
    if (!cls && S.classes[0]) cls = S.classes[0].id;
    const lead = isLead(S.me), T = [['class', 'Class timetable'], ...(isTeacher(S.me) ? [['mine', 'My week']] : []), ...(lead ? [['load', 'Faculty load'], ['rooms', 'Rooms']] : [])];
    el.innerHTML = `<div class="vhead"><div><h1>Timetable</h1><p class="mut">${lead ? 'Tap a slot to set the subject, teacher and room. Clashes are caught as you go.' : 'Your classes for the week.'}</p></div></div>
      ${tabs(T, tab)}${!S.classes.length ? empty('Create classes and subjects first.', '<a class="btn" href="#classes">Go to classes</a>') : tab === 'class' ? classTab(lead) : tab === 'mine' ? mineTab() : tab === 'load' ? loadTab() : roomsTab()}`;
  }
};
function classTab(lead) {
  const c = classById(cls), P = periods(cls), subs = (c && c.subjects) || [];
  return `<div class="ctl card"><div><label for="ttCls">Class</label><select id="ttCls">${S.classes.map(x => `<option value="${x.id}"${x.id === cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
    <div class="row" style="flex:0 0 auto"><button data-tt="print">Print</button>${lead ? '<button data-tt="periods">Period timings</button>' : ''}</div></div>
    ${cell === 'periods' ? `<form id="ttPer" class="card"><h3>Period timings for ${esc(className(c))}</h3><div class="fgrid">${P.map((p, i) => `<div><label>Period ${i + 1}</label><div class="row"><input type="time" name="s${i}" value="${p[0]}"><input type="time" name="e${i}" value="${p[1]}"></div></div>`).join('')}</div><div class="save"><button class="pri">Save timings</button> <button type="button" data-tt="cell:">Cancel</button></div></form>` : ''}
    ${cell && cell !== 'periods' ? cellForm(c, subs, P) : ''}
    <div class="scroll"><table class="tt"><thead><tr><th></th>${P.map((p, i) => `<th>P${i + 1}<span>${p[0]}–${p[1]}</span></th>`).join('')}</tr></thead><tbody>
    ${DAYS.map(d => `<tr><th>${d}</th>${P.map((_, i) => { const k = `${d}|${i}`, v = g(cls, k); return `<td>${lead ? `<button class="slot${v ? ' on' : ''}${cell === k ? ' sel' : ''}" data-tt="cell:${k}">` : '<div class="slot' + (v ? ' on' : '') + '">'}${v ? `<b>${esc(v.sub)}</b><span>${esc((byUid(v.fac).name || '').split(' ')[0])}</span>${v.room ? `<em>${esc(v.room)}</em>` : ''}` : lead ? '<span class="add">+</span>' : ''}${lead ? '</button>' : '</div>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    ${subs.length ? `<p class="sm mut">${subs.map(s => `<b>${esc(s.code)}</b> ${esc(s.name)} (${esc(byUid(s.faculty).name || '—')}) · ${countSub(cls, s.code)} a week`).join(' &nbsp;·&nbsp; ')}</p>` : '<p class="sm mut">This class has no subjects yet. Add them in Classes & subjects.</p>'}`;
}
const countSub = (c, code) => Object.values((TT[c] || {}).grid || {}).filter(v => v.sub === code).length;
function cellForm(c, subs, P) {
  const [d, i] = cell.split('|'), v = g(cls, cell) || {};
  return `<form id="ttCell" class="card inset"><h3>${d} · period ${+i + 1} (${P[+i][0]}–${P[+i][1]})</h3><div class="fgrid">
    <div><label>Subject</label><select name="sub"><option value="">— free —</option>${subs.map(s => `<option value="${esc(s.code)}" data-fac="${s.faculty || ''}"${s.code === v.sub ? ' selected' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('')}<option value="Library"${v.sub === 'Library' ? ' selected' : ''}>Library</option><option value="Sports"${v.sub === 'Sports' ? ' selected' : ''}>Sports</option><option value="Mentoring"${v.sub === 'Mentoring' ? ' selected' : ''}>Mentoring</option></select></div>
    <div><label>Teacher</label><select name="fac"><option value="">—</option>${activeStaff().filter(isTeacher).map(t => `<option value="${t.id}"${t.id === v.fac ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
    <div><label>Room</label><input name="room" maxlength="20" value="${esc(v.room || '')}" placeholder="e.g. 204, Lab 2"></div></div>
    <p class="sm bad" id="ttWarn"></p><div class="save"><button class="pri">Save slot</button> <button type="button" data-tt="cell:">Close</button></div></form>`;
}
function mineTab() {
  const w = weekOf(S.uid); if (!w.length) return empty('No classes on your timetable yet.');
  const hrs = w.length;
  return `<p class="mut">${hrs} periods a week across ${new Set(w.map(x => x.classId)).size} classes.</p><div class="week">${DAYS.map(d => `<div class="card"><h3>${d}</h3>${w.filter(x => x.day === d).map(x => `<p><b>${esc(x.start)}–${esc(x.end)}</b><br>${esc(subName(x.classId, x.sub))}<span class="sm mut" style="display:block">${esc(className(classById(x.classId)) || '')}${x.room ? ' · ' + esc(x.room) : ''}</span></p>`).join('') || '<p class="sm mut">Free</p>'}</div>`).join('')}</div>`;
}
function loadTab() {
  const rows = activeStaff().filter(isTeacher).map(t => ({ t, n: weekOf(t.id).length })).sort((a, b) => b.n - a.n), top = Math.max(1, ...rows.map(r => r.n));
  return `<div class="card"><table class="mini"><thead><tr><th>Teacher</th><th>Department</th><th class="r">Periods / week</th><th style="width:40%"></th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.t.name)}</b></td><td>${esc(r.t.dept || '')}</td><td class="r">${r.n}</td><td><span class="mbar${r.n > 24 ? ' warn' : ''}"><i style="width:${r.n / top * 100}%"></i></span></td></tr>`).join('')}</tbody></table>
    <button data-tt="loadcsv">Download workload (CSV)</button></div>`;
}
function roomsTab() {
  const R = {}; for (const [c, t] of Object.entries(TT)) for (const [k, v] of Object.entries(t.grid || {})) if (v.room) (R[v.room] = R[v.room] || []).push({ k, c, v });
  const slots = DAYS.length * DEF_PERIODS.length;
  return Object.keys(R).length ? `<div class="cards3">${Object.entries(R).sort().map(([r, l]) => `<div class="card"><h3>Room ${esc(r)}</h3><p class="big">${Math.round(l.length / slots * 100)}%</p><p class="sm mut">${l.length} of ${slots} periods in use</p></div>`).join('')}</div>` : empty('Rooms appear here once slots have a room.');
}

document.addEventListener('change', e => {
  if (S.view !== 'timetable') return;
  if (e.target.id === 'ttCls') { cls = e.target.value; cell = ''; rr(); }
  const f = e.target.closest('#ttCell');
  if (f) { if (e.target.name === 'sub') { const o = e.target.selectedOptions[0]; if (o && o.dataset.fac) f.fac.value = o.dataset.fac; } document.getElementById('ttWarn').textContent = clash(cls, cell, f.fac.value, f.room.value.trim()); }
});
document.addEventListener('click', e => {
  if (S.view !== 'timetable') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-tt]'); if (!b) return; const [a, ...r] = b.dataset.tt.split(':'); const x = r.join(':');
  if (a === 'cell') { cell = cell === x ? '' : x; rr(); }
  else if (a === 'periods') { cell = 'periods'; rr(); }
  else if (a === 'print') { const c = classById(cls), P = periods(cls); printDoc('Timetable', `<h2>Timetable · ${esc(className(c))}</h2><table><tr><th></th>${P.map((p, i) => `<th>P${i + 1}<br><span class="muted">${p[0]}–${p[1]}</span></th>`).join('')}</tr>${DAYS.map(d => `<tr><th>${d}</th>${P.map((_, i) => { const v = g(cls, `${d}|${i}`); return `<td>${v ? `<b>${esc(v.sub)}</b><br><span class="muted">${esc(byUid(v.fac).name || '')}${v.room ? ' · ' + esc(v.room) : ''}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}</table>`); }
  else if (a === 'loadcsv') csv('faculty-workload.csv', [['Teacher', 'Department', 'Periods per week'], ...activeStaff().filter(isTeacher).map(t => [t.name, t.dept, weekOf(t.id).length])]);
});
document.addEventListener('submit', async e => {
  if (S.view !== 'timetable') return; const f = e.target;
  try {
    if (f.id === 'ttCell') {
      e.preventDefault(); const w = clash(cls, cell, f.fac.value, f.room.value.trim()); if (w) { document.getElementById('ttWarn').textContent = w + ' Pick another slot, teacher or room.'; return; }
      const grid = { ...((TT[cls] || {}).grid || {}) };
      if (f.sub.value) grid[cell] = { sub: f.sub.value, fac: f.fac.value, room: f.room.value.trim() }; else delete grid[cell];
      const rec = { classId: cls, periods: periods(cls), grid, at: Date.now(), by: S.uid }; await setDoc(D('timetables', cls), { ...rec, periods: pack(rec.periods) }); TT[cls] = rec; cell = ''; toast('Slot saved.'); rr();
    }
    if (f.id === 'ttPer') {
      e.preventDefault(); const P = periods(cls).map((_, i) => [f.elements['s' + i].value, f.elements['e' + i].value]);
      const rec = { classId: cls, periods: P, grid: (TT[cls] || {}).grid || {}, at: Date.now(), by: S.uid }; await setDoc(D('timetables', cls), { ...rec, periods: pack(P) }); TT[cls] = rec; cell = ''; toast('Timings saved.'); rr();
    }
  } catch (x) { toast(errMsg(x), true); }
});
