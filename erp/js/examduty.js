// Exam duties: who invigilates which room in which session, the reporting record kept by the exam in-charge
// (on time · late · absent · not needed, with a replacement), and each staff member's own duties with a one-tap
// "I have reported" check-in. Data: examsched/{id}.duty[key] = uid, .att[key] = { st, at, by, sub, note },
// dutyin/{exam}_{uid}_{hash} = { ev, key, uid, name, at } (written by the staff member, never changed).
// key = "<date>|<session>|<room>"; the room "~R" is the session's reliever / squad.
import { getDocs, setDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, fmt, toast, errMsg, setting } from './core.js?v=202612240951';

export const REL = '~R';
export const ST = { ontime: ['On time', 'tl'], late: ['Late', 'wip'], absent: ['Absent', 'cl'], na: ['Not needed', ''] };
export const roomName = r => (r === REL ? 'Reliever / squad' : r);
export const splitKey = k => { const p = k.split('|'); return { date: p[0], session: p[1], room: p.slice(2).join('|') }; };
export const reportMins = () => +setting('examReportMins') || 30;
// Session start in minutes after midnight, read from its label ("Morning 10:00–13:00" → 600).
export const startOf = s => { const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/); if (!m) return 600; let h = +m[1]; if (/pm|afternoon|evening/i.test(s) && h < 12 && h !== 0 && !/am/i.test(s)) h += (h < 8 ? 12 : 0); return h * 60 + +m[2]; };
export const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const hash = s => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
export const inId = (ev, uid, key) => `${ev}_${uid}_${hash(key)}`;
// What a check-in time says about the duty: by the reporting time → on time, otherwise late.
export function suggest(key, at) {
  if (!at) return '';
  const { date, session } = splitKey(key), d = new Date(at), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (day !== date) return day < date ? 'ontime' : 'late';
  return d.getHours() * 60 + d.getMinutes() <= startOf(session) - reportMins() ? 'ontime' : 'late';
}
// Every duty in one exam, as rows (allocated ones only).
export const dutyRows = ev => Object.entries(ev.duty || {}).filter(([, u]) => u).map(([key, uid]) => ({ key, uid, ev, ...splitKey(key), att: (ev.att || {})[key] || null }));
// The person actually counted for a duty: the replacement if one was sent, else the one allotted.
export const doneBy = r => (r.att && r.att.sub) || r.uid;

let EX = null, exKey = '', INS = null, insKey = '';
export const resetDuty = () => { EX = null; INS = null; exKey = insKey = ''; };
export async function loadExams(force) {
  if (EX && exKey === S.cid && !force) return EX;
  try { EX = (await getDocs(C('examsched'))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { EX = []; }
  exKey = S.cid; return EX;
}
export const examsCached = () => EX;
export async function loadIns(evIds) {
  const k = S.cid + (evIds || []).join(','); if (INS && insKey === k) return INS;
  INS = {};
  try { const sn = await getDocs(C('dutyin')); sn.docs.forEach(d => { const x = d.data(); if (!evIds || evIds.includes(x.ev)) INS[x.ev + '|' + x.key + '|' + x.uid] = x.at; }); } catch (_) {}
  insKey = k; return INS;
}
export async function loadMyIns() {
  const k = S.cid + '|mine|' + S.uid; if (INS && insKey === k) return INS;
  INS = {};
  try { const sn = await getDocs(query(C('dutyin'), where('uid', '==', S.uid))); sn.docs.forEach(d => { const x = d.data(); INS[x.ev + '|' + x.key + '|' + x.uid] = x.at; }); } catch (_) {}
  insKey = k; return INS;
}
export const checkedIn = (ev, key, uid) => (INS || {})[ev + '|' + key + '|' + uid] || 0;

// The signed-in person's duties across every exam: allotted to them, or sent as a replacement.
export function myDuties(uid = S.uid) {
  const out = [];
  for (const ev of EX || []) for (const r of dutyRows(ev)) if (r.uid === uid || (r.att && r.att.sub === uid)) out.push({ ...r, mine: r.uid === uid, asSub: r.att && r.att.sub === uid && r.uid !== uid });
  return out.sort((a, b) => (a.date + startOf(a.session)).localeCompare(b.date + startOf(b.session)) || a.date.localeCompare(b.date));
}
// Duty figures for a person, for HR reports and the appraisal.
export function dutyStats(uid, exams = EX || [], from = '', to = '9999') {
  const s = { allotted: 0, ontime: 0, late: 0, absent: 0, na: 0, open: 0, replaced: 0, covered: 0 };
  for (const ev of exams) for (const r of dutyRows(ev)) {
    if (r.date < from || r.date > to) continue;
    if (r.uid === uid) { s.allotted++; const st = r.att && r.att.st; if (r.att && r.att.sub && r.att.sub !== uid) s.replaced++; else if (st) s[st]++; else if (r.date <= today()) s.open++; }
    else if (r.att && r.att.sub === uid) { s.covered++; const st = r.att.st; if (st && st !== 'absent') s[st]++; }
  }
  return s;
}
// Check-in window: two hours before the session until three hours after it starts, on the day.
export function canCheckIn(r) {
  if (r.date !== today()) return false;
  const n = new Date(), now = n.getHours() * 60 + n.getMinutes(), st = startOf(r.session);
  return now >= st - 120 && now <= st + 180;
}
export async function checkIn(r) {
  const at = Date.now();
  try { await setDoc(D('dutyin', inId(r.ev.id, S.uid, r.key)), { ev: r.ev.id, key: r.key, uid: S.uid, name: S.me.name, at }); }
  catch (x) { toast(errMsg(x), true); return false; }
  INS = INS || {}; INS[r.ev.id + '|' + r.key + '|' + S.uid] = at;
  toast(`Reported at ${new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}. The exam in-charge sees it on the duty chart.`); return true;
}
// One line for each duty, used on Home and in the exam cell.
export function dutyLine(r, withBtn = true) {
  const at = checkedIn(r.ev.id, r.key, S.uid), st = r.att && r.att.st && !r.asSub && r.att.sub && r.att.sub !== S.uid ? null : r.att && r.att.st;
  const rep = hm(startOf(r.session) - reportMins());
  return `<li class="dutyli${r.date === today() ? ' now' : ''}"><div class="dd"><b>${fmt(r.date, { day: 'numeric' })}</b><span>${fmt(r.date, { month: 'short' })}</span></div>
    <div class="dx"><b>${esc(roomName(r.room))}</b> · ${esc(r.session)}<span class="sm mut">${esc(r.ev.name)} · report by ${rep}${r.asSub ? ' · as a replacement' : ''}${r.mine && r.att && r.att.sub && r.att.sub !== S.uid ? ' · replaced' : ''}</span></div>
    <div class="dy">${st ? `<span class="tag ${ST[st][1]}">${ST[st][0]}</span>` : at ? `<span class="tag tl">Reported ${new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>` : withBtn && canCheckIn(r) ? `<button class="pri sm" data-dutyin="${esc(r.ev.id)}|${esc(r.key)}">I have reported</button>` : r.date < today() ? '<span class="tag">Not marked</span>' : '<span class="tag wip">Upcoming</span>'}</div></li>`;
}
let homeAsked = false;
// Home card: today's and the next duties.
export function dutyCard(rerender) {
  if (!homeAsked) { homeAsked = true; Promise.all([loadExams(), loadMyIns()]).then(() => { if (myDuties().some(r => r.date >= today())) rerender(); }); }
  if (!EX) return '';
  const L = myDuties().filter(r => r.date >= today()).slice(0, 4); if (!L.length) return '';
  const t = L.filter(r => r.date === today()).length;
  return `<section class="card dutycard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Your exam duties</h2><a href="#examcell" data-exgo="mine" class="sm">All my duties</a></div>
    <p class="sm mut" style="margin:4px 0 8px">${t ? `${t} duty${t > 1 ? 'ies' : ''} today. Tap “I have reported” when you reach the room.` : 'Allotted by the exam cell. Report ' + reportMins() + ' minutes before the paper.'}</p><ul class="dutyl">${L.map(r => dutyLine(r)).join('')}</ul></section>`;
}
export const resetHomeDuty = () => { homeAsked = false; };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-dutyin]'); if (!b) return;
  const [evId, ...rest] = b.dataset.dutyin.split('|'), key = rest.join('|'), r = myDuties().find(x => x.ev.id === evId && x.key === key); if (!r) return;
  b.disabled = true; if (await checkIn(r)) window.__erpRender && window.__erpRender(); else b.disabled = false;
});
