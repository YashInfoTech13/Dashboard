// Mentor–mentee: assign mentors class by class, log meetings with concerns and follow-ups, flag at-risk mentees, coverage for HODs, NAAC export.
import { getDocs, query, where, addDoc, updateDoc, writeBatch, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, addD, toast, errMsg, av, fmt, isLead, isTeacher, activeStaff, setting } from '../core.js?v=202612120947';
import { className, classById, studentsOf, attendanceOf, sessions, pct } from '../academics.js?v=202612120947';
import { tabs, pill, empty, csv, rr, confirm2 } from '../money.js?v=202612120947';

let tab = 'mine', M = null, MT = null, att = {}, logFor = '', aCls = '', aStuds = [], loading = false;
const TOPICS = ['Academics', 'Attendance', 'Career', 'Personal', 'Health', 'Financial', 'Discipline'];
const KINDS = ['One-to-one', 'Group', 'With parent', 'Phone / online'];
async function load() {
  loading = true; rr();
  try {
    const lead = isLead(S.me);
    M = (await getDocs(lead ? C('mentees') : query(C('mentees'), where('mentor', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() }));
    MT = (await getDocs(lead ? C('meetings') : query(C('meetings'), where('mentor', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
    const mine = M.filter(m => m.mentor === S.uid), cls = [...new Set(mine.map(m => m.classId))];
    if (cls.length) { const ss = sessions(await attendanceOf(cls)).filter(s => s.date >= addD(today(), -60)); att = {}; for (const m of mine) { const own = ss.filter(s => s.classId === m.classId); att[m.sid] = own.length ? pct(own.filter(s => !s.absent.has(m.sid)).length, own.length) : null; } }
  } catch (x) { M = M || []; MT = MT || []; toast(errMsg(x), true); }
  loading = false; rr();
}
const lastMet = sid => (MT || []).find(m => (m.sids || []).includes(sid));
const openFollow = sid => (MT || []).filter(m => (m.sids || []).includes(sid) && m.followUp && !m.closed);
export const followUpsDue = () => (MT || []).filter(m => m.mentor === S.uid && m.followUp && !m.closed && m.followUp <= today()).length;

export default {
  keep: () => !!document.querySelector('#mtForm[data-dirty]'),
  render(el) {
    if (!isTeacher(S.me)) { el.innerHTML = empty('Mentoring is for teaching staff.'); return; }
    if (M === null) { M = []; MT = []; load(); }
    const lead = isLead(S.me), T = [['mine', 'My mentees'], ['log', 'Meetings'], ...(lead ? [['assign', 'Assign mentors'], ['overview', 'Coverage']] : [])];
    el.innerHTML = `<div class="vhead"><div><h1>Mentor–mentee</h1><p class="mut">Every student has a faculty mentor. Meet, note concerns, follow up, and catch problems early.</p></div>${lead ? '<button data-mm="naac">NAAC evidence (CSV)</button>' : ''}</div>
      ${tabs(T, tab)}${logFor ? meetForm() : ''}${loading ? '<p class="mut">Loading…</p>' : tab === 'mine' ? mine() : tab === 'log' ? meetings() : tab === 'assign' ? assign() : overview()}`;
  }
};
function mine() {
  const list = (M || []).filter(m => m.mentor === S.uid).sort((a, b) => (att[a.sid] ?? 101) - (att[b.sid] ?? 101));
  if (!list.length) return empty('No mentees assigned to you yet. Your HOD assigns mentors in this page.');
  const tgt = +setting('attendanceTarget') || 75, risk = list.filter(m => att[m.sid] != null && att[m.sid] < tgt).length, due = followUpsDue();
  return `<div class="kpis k4"><div><b>${list.length}</b><span>Mentees</span></div><div><b class="${risk ? 'bad' : ''}">${risk}</b><span>Below ${tgt}% attendance</span></div><div><b>${list.filter(m => { const l = lastMet(m.sid); return l && l.date >= addD(today(), -30); }).length}</b><span>Met in the last 30 days</span></div><div><b class="${due ? 'bad' : ''}">${due}</b><span>Follow-ups due</span></div></div>
    <div class="cards3">${list.map(m => { const a = att[m.sid], l = lastMet(m.sid), f = openFollow(m.sid); return `<div class="card mentee${a != null && a < tgt ? ' risk' : ''}"><div class="ph">${av(m.sid, m.name, 38)}<span><b>${esc(m.name)}</b><span class="sm mut" style="display:block">Roll ${esc(m.roll || '')} · ${esc(className(classById(m.classId)) || '')}</span></span></div>
      <p class="sm">${a == null ? '<span class="mut">No attendance yet</span>' : `Attendance <b class="${a < tgt ? 'bad' : ''}">${a}%</b> (last 60 days)`}<br>${l ? `Last met ${fmt(l.date, { day: 'numeric', month: 'short' })} · ${esc((l.topics || []).join(', '))}` : '<span class="bad">Not met yet</span>'}${f.length ? `<br><b>Follow up by ${fmt(f[0].followUp, { day: 'numeric', month: 'short' })}:</b> ${esc(f[0].actions || '')}` : ''}</p>
      <div class="row"><button class="pri sm" data-mm="log:${m.sid}">Log a meeting</button><a class="btn sm" href="#reports" data-report="${m.sid}" data-cls="${m.classId}">Report</a></div></div>`; }).join('')}</div>`;
}
function meetForm() {
  const ids = logFor === 'group' ? [] : [logFor], m = (M || []).find(x => x.sid === logFor);
  return `<form id="mtForm" class="card" data-sid="${esc(logFor)}"><div class="row" style="justify-content:space-between"><h2>Meeting${m ? ' with ' + esc(m.name) : ' (group)'}</h2><button type="button" data-mm="log:">Close</button></div>
    ${logFor === 'group' ? `<div class="chips">${(M || []).filter(x => x.mentor === S.uid).map(x => `<label class="chk"><input type="checkbox" name="who" value="${x.sid}"> ${esc(x.name)}</label>`).join('')}</div>` : ''}
    <div class="fgrid"><div><label>Date</label><input name="date" type="date" value="${today()}" max="${today()}"></div><div><label>Kind</label><select name="kind">${KINDS.map(k => `<option>${k}</option>`).join('')}</select></div></div>
    <p class="sm" style="margin:10px 0 4px"><b>Topics</b></p><div class="chips">${TOPICS.map(t => `<label class="chk"><input type="checkbox" name="topic" value="${t}"> ${t}</label>`).join('')}</div>
    <div class="fgrid"><div class="wide"><label>What came up (private to mentor, HOD and Principal)</label><textarea name="notes" rows="3" maxlength="1500"></textarea></div>
      <div class="wide"><label>Action agreed</label><input name="actions" maxlength="200" placeholder="e.g. Attend remedial class on Saturdays"></div><div><label>Follow up by</label><input name="follow" type="date" min="${today()}"></div>
      <label class="chk"><input type="checkbox" name="parent"> Parent was informed</label></div><div class="save"><button class="pri">Save meeting</button></div></form>`;
}
function meetings() {
  const list = (MT || []).filter(m => isLead(S.me) || m.mentor === S.uid);
  return `<div class="row" style="justify-content:space-between;margin:6px 0 10px"><p class="mut">${list.length} meetings recorded.</p><button data-mm="log:group">+ Group meeting</button></div>
    ${list.length ? list.slice(0, 200).map(m => `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc((m.names || []).join(', '))}</b><span class="sm mut">${fmt(m.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${esc(m.kind)}</span></div>
      <p class="sm">${(m.topics || []).map(t => pill(t)).join(' ')} ${m.parent ? pill('Parent informed', 'tl') : ''}</p>${m.notes ? `<p>${esc(m.notes)}</p>` : ''}${m.actions ? `<p class="sm"><b>Action:</b> ${esc(m.actions)}${m.followUp ? ` · follow up by ${fmt(m.followUp, { day: 'numeric', month: 'short' })}` : ''}</p>` : ''}
      <p class="sm mut">Mentor ${esc(m.mentorName)}${m.followUp ? (m.closed ? ' · follow-up done' : ` · <button class="link" data-mm="close:${m.id}">Mark follow-up done</button>`) : ''}</p></div>`).join('') : empty('No meetings logged yet.')}`;
}
function assign() {
  if (!aCls && S.classes[0]) { aCls = S.classes[0].id; loadA(); }
  const teachers = activeStaff().filter(isTeacher), map = Object.fromEntries((M || []).map(m => [m.sid, m.mentor]));
  return `<div class="ctl card"><div><label for="mmCls">Class</label><select id="mmCls">${S.classes.map(c => `<option value="${c.id}"${c.id === aCls ? ' selected' : ''}>${esc(className(c))}</option>`).join('')}</select></div>
    <div><label for="mmSplit">Share the class between</label><select id="mmSplit" multiple size="3">${teachers.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div><div class="row" style="flex:0 0 auto"><button data-mm="split">Split evenly</button></div></div>
    ${aStuds.length ? `<form id="asForm"><div class="scroll"><table class="staff stack"><thead><tr><th>Roll</th><th>Student</th><th>Mentor</th></tr></thead><tbody>${aStuds.map(s => `<tr><td>${esc(s.roll)}</td><td>${esc(s.name)}</td><td><select name="m_${s.id}" aria-label="Mentor for ${esc(s.name)}"><option value="">— none —</option>${teachers.map(t => `<option value="${t.id}"${map[s.id] === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
      <div class="save"><button class="pri">Save mentors for this class</button></div></form>` : empty('No students in this class.')}`;
}
async function loadA() { try { aStuds = await studentsOf(aCls, true); } catch (x) { aStuds = []; } rr(); }
function overview() {
  const by = {}; for (const m of M || []) { by[m.mentor] = by[m.mentor] || { name: m.mentorName, n: 0, met: 0, meets: 0 }; by[m.mentor].n++; const l = lastMet(m.sid); if (l && l.date >= addD(today(), -30)) by[m.mentor].met++; }
  for (const x of MT || []) if (x.date >= addD(today(), -30) && by[x.mentor]) by[x.mentor].meets++;
  const n = (M || []).length, met = Object.values(by).reduce((a, x) => a + x.met, 0), ments = Object.keys(by).length;
  return `<div class="kpis k4"><div><b>${n}</b><span>Students with a mentor</span></div><div><b>${ments}</b><span>Mentors</span></div><div><b>${ments ? '1 : ' + Math.round(n / ments) : '—'}</b><span>Mentor : mentee ratio</span></div><div><b>${n ? Math.round(met / n * 100) : 0}%</b><span>Met in the last 30 days</span></div></div>
    ${ments ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Mentor</th><th class="r">Mentees</th><th class="r">Met (30 days)</th><th class="r">Meetings (30 days)</th><th style="width:30%">Coverage</th></tr></thead><tbody>${Object.values(by).sort((a, b) => a.met / a.n - b.met / b.n).map(x => `<tr><td><b>${esc(x.name)}</b></td><td class="r">${x.n}</td><td class="r">${x.met}</td><td class="r">${x.meets}</td><td><span class="mbar${x.met / x.n < .5 ? ' warn' : ''}"><i style="width:${x.met / x.n * 100}%"></i></span></td></tr>`).join('')}</tbody></table></div>` : empty('Assign mentors to start.')}`;
}

document.addEventListener('change', e => { if (S.view === 'mentoring' && e.target.id === 'mmCls') { aCls = e.target.value; aStuds = []; loadA(); } });
document.addEventListener('input', e => { if (e.target.closest('#mtForm')) e.target.closest('#mtForm').dataset.dirty = '1'; });
document.addEventListener('click', async e => {
  if (S.view !== 'mentoring') return;
  const rp = e.target.closest('[data-report]'); if (rp) { sessionStorage.setItem('snbp-report-student', JSON.stringify({ id: rp.dataset.report, classId: rp.dataset.cls })); return; }
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-mm]'); if (!b) return; const [a, x] = b.dataset.mm.split(':');
  try {
    if (a === 'log') { logFor = x || ''; rr(); window.scrollTo(0, 0); }
    else if (a === 'close') { await updateDoc(D('meetings', x), { closed: true }); (MT.find(m => m.id === x) || {}).closed = true; toast('Follow-up marked done.'); rr(); }
    else if (a === 'split') {
      const ids = [...document.getElementById('mmSplit').selectedOptions].map(o => o.value); if (!ids.length) { toast('Pick one or more mentors in the list.', true); return; }
      aStuds.forEach((s, i) => { const sel = document.querySelector(`[name="m_${s.id}"]`); if (sel) sel.value = ids[Math.floor(i * ids.length / aStuds.length)]; }); toast('Split. Check and save.');
    }
    else if (a === 'naac') csv('naac-mentoring.csv', [['Student', 'Roll', 'Class', 'Mentor', 'Meetings', 'Last met', 'Topics'], ...(M || []).map(m => { const ms = (MT || []).filter(x => (x.sids || []).includes(m.sid)); return [m.name, m.roll, className(classById(m.classId)), m.mentorName, ms.length, ms[0]?.date || '', [...new Set(ms.flatMap(x => x.topics || []))].join('; ')]; })]);
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'mentoring') return; const f = e.target;
  if (f.id === 'mtForm') {
    e.preventDefault();
    const sids = f.dataset.sid === 'group' ? [...f.querySelectorAll('[name=who]:checked')].map(i => i.value) : [f.dataset.sid];
    if (!sids.length) { toast('Pick at least one student.', true); return; }
    const ms = sids.map(id => (M || []).find(m => m.sid === id) || {});
    try {
      await addDoc(C('meetings'), { mentor: S.uid, mentorName: S.me.name, sids, names: ms.map(m => m.name), classId: ms[0].classId || '', date: f.date.value || today(), kind: f.kind.value, topics: [...f.querySelectorAll('[name=topic]:checked')].map(i => i.value), notes: f.notes.value.trim(), actions: f.actions.value.trim(), followUp: f.follow.value, parent: f.parent.checked, closed: false, at: Date.now() });
      logFor = ''; toast('Meeting saved.'); load();
    } catch (x) { toast(errMsg(x), true); }
  }
  if (f.id === 'asForm') {
    e.preventDefault();
    try {
      const bt = writeBatch(db); let n = 0;
      for (const s of aStuds) { const v = f.elements['m_' + s.id].value; const t = S.staff.find(z => z.id === v);
        if (v) { bt.set(D('mentees', s.id), { sid: s.id, name: s.name, roll: s.roll || '', classId: aCls, mentor: v, mentorName: t ? t.name : '', at: Date.now() }); n++; } else bt.delete(D('mentees', s.id)); }
      await bt.commit(); toast(`${n} students have a mentor.`); load();
    } catch (x) { toast(errMsg(x), true); }
  }
});
