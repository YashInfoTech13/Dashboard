// Student wellbeing (add-on "wellbeing"). No cameras: each student chooses to do a 10-second weekly check-in (mood,
// what is on their mind, "I'd like to talk"). The mentor sees their mentees' check-ins next to signals the ERP already
// has: falling attendance and medical leave. When low mood lasts two weeks or more, a student asks to talk, or several
// signals come together, the mentee is flagged and the mentor plans a one-to-one talk (a task that counts under
// "Student mentoring" in the appraisal). Counsellors and the Principal see the whole picture.
// Data: wb/{sid}_{week} = { sid, uid, name, classId, week, mood 1–5, tags, talk, note, at }, wbtalk/{sid} = { by, byName, at, note }.
import { getDocs, getDoc, setDoc, addDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today } from '../core.js?v=202612251127';
import { tabs, pill, empty, rr, has } from '../money.js?v=202612251127';
import { className, classById, attendanceOf, sessions } from '../academics.js?v=202612251127';

export const MOODS = [[1, '😞', 'Very low'], [2, '😕', 'Low'], [3, '😐', 'Okay'], [4, '🙂', 'Good'], [5, '😄', 'Great']];
export const TAGS = ['Exams & studies', 'Sleep', 'Health', 'Family', 'Friends', 'Money', 'Hostel', 'Future & career', 'Feeling lonely'];
export const weekOf = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0')}`; };
const wide = () => S.isSuper || ['admin', 'subadmin', 'principal'].includes(S.me.level) || has('counsel');

// Who needs a talk: low mood for 2 of the last 3 check-ins, a request to talk, attendance under 75% in 30 days, 2+ medical leaves.
export function flags(checks, att, med, talked) {
  const F = [], last = [...checks].sort((a, b) => b.week.localeCompare(a.week)).slice(0, 3);
  if (last.filter(c => c.mood <= 2).length >= 2) F.push('Low mood for 2+ weeks');
  if (last[0] && last[0].talk) F.push('Asked to talk');
  if (att != null && att < 75) F.push(`Attendance ${att}% (30 days)`);
  if (med >= 2) F.push(`${med} medical leaves`);
  const recentTalk = talked && Date.now() - talked.at < 14 * 864e5;
  return { F, level: recentTalk ? 0 : F.includes('Asked to talk') || F.length >= 2 ? 2 : F.length ? 1 : 0, recentTalk };
}

let W = null, M = null, X = {}, key = '', busy = false, tab = 'need';
async function loadStu() {
  if (busy) return; busy = true;
  try { W = (await getDocs(query(C('wb'), where('sid', '==', S.me.sid)))).docs.map(d => d.data()).sort((a, b) => b.week.localeCompare(a.week)); } catch (x) { W = []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
async function loadStaff() {
  if (busy) return; busy = true;
  try {
    M = (await getDocs(wide() ? C('mentees') : query(C('mentees'), where('mentor', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() }));
    const sids = M.map(m => m.sid), cls = [...new Set(M.map(m => m.classId))], since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const all = wide() ? (await getDocs(C('wb'))).docs.map(d => d.data()) : (await Promise.all(chunks(sids, 30).map(c => getDocs(query(C('wb'), where('sid', 'in', c)))))).flatMap(sn => sn.docs.map(d => d.data()));
    const talks = wide() ? (await getDocs(C('wbtalk'))).docs.map(d => ({ id: d.id, ...d.data() })) : (await Promise.all(sids.map(async s => { try { const d = await getDoc(D('wbtalk', s)); return d.exists() ? { id: s, ...d.data() } : null; } catch (_) { return null; } }))).filter(Boolean);
    let att = {}; try { const ss = sessions(await attendanceOf(cls)).filter(x => x.date >= since); for (const m of M) { const mine = ss.filter(x => x.classId === m.classId); att[m.sid] = mine.length ? Math.round((mine.length - mine.filter(x => x.absent.has(m.sid)).length) / mine.length * 100) : null; } } catch (_) {}
    let med = {}; try { (await getDocs(query(C('sleave'), where('status', '==', 'approved')))).docs.forEach(d => { const r = d.data(); if (r.kind === 'medical' && r.from >= since) med[r.sid] = (med[r.sid] || 0) + 1; }); } catch (_) {}
    X = {}; for (const m of M) { const ch = all.filter(c => c.sid === m.sid), t = talks.find(x => x.id === m.sid); X[m.sid] = { ch, att: att[m.sid] ?? null, med: med[m.sid] || 0, talk: t, ...flags(ch, att[m.sid] ?? null, med[m.sid] || 0, t) }; }
  } catch (x) { M = M || []; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
const chunks = (a, n) => a.length ? Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n)) : [];
export const resetWellbeing = () => { W = null; M = null; key = ''; };
function stuView() {
  const wk = weekOf(), cur = W.find(c => c.week === wk);
  return `<div class="vhead"><div><h1>How are you this week?</h1><p class="mut">Ten seconds, once a week. Only your mentor, the counsellor and the Principal can see it, and only to help you.</p></div></div>
    <form class="card" id="wbF"><p style="margin-top:0"><b>My mood this week</b></p><div class="moods">${MOODS.map(([v, e, t]) => `<label><input type="radio" name="mood" value="${v}"${cur && cur.mood === v ? ' checked' : ''} required><span>${e}</span><small>${t}</small></label>`).join('')}</div>
      <p><b>On my mind</b> <span class="mut sm">(optional)</span></p><div class="row chips">${TAGS.map(t => `<label class="chk"><input type="checkbox" name="tag" value="${t}"${cur && (cur.tags || []).includes(t) ? ' checked' : ''}> ${t}</label>`).join('')}</div>
      <label style="margin-top:12px">Anything you want your mentor to know <span class="mut sm">(optional)</span></label><textarea name="note" rows="2" maxlength="500">${esc(cur ? cur.note || '' : '')}</textarea>
      <label class="chk" style="margin-top:12px"><input type="checkbox" name="talk"${cur && cur.talk ? ' checked' : ''}> I’d like to talk to my mentor or a counsellor</label>
      <div class="save"><button class="pri">${cur ? 'Update this week' : 'Save my check-in'}</button></div></form>
    ${W.length ? `<div class="card"><h3 style="margin-top:0">My last weeks</h3><div class="row" style="gap:10px;flex-wrap:wrap">${W.slice(0, 8).reverse().map(c => `<div style="text-align:center"><div style="font-size:30px">${MOODS[c.mood - 1][1]}</div><span class="sm mut">${esc(c.week.slice(5))}</span></div>`).join('')}</div></div>` : ''}
    <div class="card"><h3 style="margin-top:0">Need to talk right now?</h3><p>Tele-MANAS, the free national mental health helpline, is open 24×7: <a href="tel:14416"><b>14416</b></a>. In an emergency call <a href="tel:112"><b>112</b></a>.</p></div>`;
}
function staffView() {
  const L = M.map(m => ({ m, x: X[m.sid] || { F: [], level: 0, ch: [] } })).sort((a, b) => b.x.level - a.x.level || a.m.name.localeCompare(b.m.name));
  const need = L.filter(r => r.x.level > 0), wk = weekOf(), done = L.filter(r => r.x.ch.some(c => c.week === wk)).length;
  const row = ({ m, x }) => { const last = [...x.ch].sort((a, b) => b.week.localeCompare(a.week)).slice(0, 4).reverse();
    return `<tr><td><b>${esc(m.name)}</b><br><span class="sm mut">${esc(className(classById(m.classId)))}${wide() && m.mentorName ? ' · mentor ' + esc(m.mentorName) : ''}</span></td><td style="font-size:24px;white-space:nowrap">${last.map(c => `<span title="${esc(c.week)}">${MOODS[c.mood - 1][1]}</span>`).join(' ') || '<span class="sm mut">No check-in</span>'}</td>
    <td class="sm">${x.F.map(f => `<span class="tag ${x.level === 2 ? 'cl' : 'wip'}">${esc(f)}</span>`).join(' ') || (x.recentTalk ? `<span class="mut">Talked ${new Date(x.talk.at).toLocaleDateString('en-IN')}</span>` : '<span class="mut">—</span>')}${(() => { const n = last[last.length - 1]; return n && (n.note || (n.tags || []).length) ? `<br><span class="mut">${esc((n.tags || []).join(', '))}${n.note ? ' · “' + esc(n.note) + '”' : ''}</span>` : ''; })()}</td>
    <td>${x.level > 0 ? `<button class="pri sm" data-wb="plan:${m.sid}">Plan a 1:1 talk</button> <button class="sm" data-wb="done:${m.sid}">Talked</button>` : ''}</td></tr>`; };
  return `<div class="vhead"><div><h1>Student wellbeing</h1><p class="mut">Weekly check-ins from ${wide() ? 'all students' : 'your mentees'}, with attendance and medical leave. Flagged students need a one-to-one talk.</p></div></div>
    <div class="kpis k3"><div><span class="mut sm">Need a talk</span><b class="${need.length ? 'warn' : ''}">${need.length}</b></div><div><span class="mut sm">Checked in this week</span><b>${done} / ${L.length}</b></div><div><span class="mut sm">Asked to talk</span><b>${L.filter(r => r.x.F.includes('Asked to talk')).length}</b></div></div>
    ${tabs([['need', `Need a talk · ${need.length}`], ['all', 'All']], tab, 'data-wbt')}
    ${(tab === 'need' ? need : L).length ? `<div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Last 4 weeks</th><th>Signals</th><th></th></tr></thead><tbody>${(tab === 'need' ? need : L).map(row).join('')}</tbody></table></div>` : empty(tab === 'need' ? 'Nobody needs a talk right now.' : 'No mentees assigned yet. Your HOD assigns them in Mentor–mentee.')}
    <p class="sm mut">Never shared with classmates or parents. A flag is a reason to check in kindly, not a diagnosis. For urgent concerns contact the counsellor or Tele-MANAS 14416.</p>`;
}
export default {
  render(el) {
    if ((S.me.student ? !W : !M) || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; (S.me.student ? loadStu : loadStaff)(); return; }
    el.innerHTML = S.me.student ? stuView() : staffView();
  }
};
document.addEventListener('click', async e => {
  if (S.view !== 'wellbeing') return;
  const t = e.target.closest('[data-wbt]'); if (t) { tab = t.dataset.wbt; rr(); return; }
  const b = e.target.closest('[data-wb]'); if (!b) return; const [a, sid] = b.dataset.wb.split(':'), m = M.find(x => x.sid === sid);
  try {
    if (a === 'plan' && m) { const due = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
      await addDoc(C('tasks'), { title: `One-to-one wellbeing talk with ${m.name}`.slice(0, 140), detail: (X[sid].F || []).join(', '), to: S.uid, toName: S.me.name, dept: S.me.dept || '', by: S.uid, byName: S.me.name, due, pri: 'high', cat: 'mentoring', status: 'todo', notes: [], at: Date.now() });
      toast(`Added to your tasks, due ${due}.`); }
    if (a === 'done' && m) { const note = (prompt('A short private note (optional):') || '').slice(0, 300), rec = { by: S.uid, byName: S.me.name, at: Date.now(), note };
      await setDoc(D('wbtalk', sid), rec); X[sid] = { ...X[sid], talk: rec, ...flags(X[sid].ch, X[sid].att, X[sid].med, rec) }; toast('Noted. The flag clears for two weeks.'); rr(); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'mywell' || e.target.id !== 'wbF') return; e.preventDefault(); const f = e.target, wk = weekOf();
  const rec = { sid: S.me.sid, uid: S.uid, name: S.me.name, classId: S.me.classId, week: wk, mood: +f.mood.value, tags: [...f.querySelectorAll('[name=tag]:checked')].map(i => i.value), talk: f.talk.checked, note: f.note.value.trim(), at: Date.now() };
  try { await setDoc(D('wb', `${S.me.sid}_${wk}`), rec); W = [rec, ...W.filter(c => c.week !== wk)]; toast(rec.talk ? 'Saved. Your mentor will reach out soon.' : 'Saved. Thank you!'); rr(); } catch (x) { toast(errMsg(x), true); }
});
