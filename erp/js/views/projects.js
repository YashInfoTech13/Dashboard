// Projects & hackathons (add-on "projects"). Teachers set a project, mini/major project, capstone or hackathon for one
// or more classes: problem statements, milestones with due dates and a marking rubric. Teams are made in one click
// (balanced by roll order or shuffled) and each gets a problem and a mentor. Students see their team, hand in each
// milestone (link + note), get the mentor's feedback, marks and, for hackathons, the leaderboard.
// Data: projects/{id} (teams, teamOf, scores, results inside), psubs/{pid}_{team}_{milestone}.
import { getDocs, addDoc, updateDoc, deleteDoc, setDoc, query, where, writeBatch, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, fmt, safeUrl, isTeacher, isHod, isApprover, isManager, activeStaff } from '../core.js?v=202612241422';
import { tabs, empty, csv, confirm2, pill, printDoc, rr } from '../money.js?v=202612241422';
import { className, classById } from '../academics.js?v=202612241422';
import { postNews } from '../tpnews.js?v=202612241422';

export const KINDS = ['Mini project', 'Major project', 'Capstone project', 'Hackathon', 'Internship project', 'Research project', 'Group assignment'];
const RUBRIC = { Hackathon: [['innov', 'Innovation & idea', 25], ['tech', 'Technical build', 30], ['impact', 'Impact & usefulness', 20], ['demo', 'Demo & pitch', 15], ['team', 'Teamwork', 10]],
  _: [['prob', 'Problem understanding', 15], ['design', 'Design & approach', 20], ['exec', 'Execution & quality', 30], ['doc', 'Report & documentation', 15], ['viva', 'Presentation & viva', 20]] };
const MS = { Hackathon: [['Idea submission', 2], ['Prototype', 5], ['Final demo & pitch', 7]], _: [['Synopsis & problem statement', 7], ['Design / literature review', 21], ['Mid-term review', 45], ['Final report & demo', 75]] };
// Firestore can't hold arrays inside arrays, so the rubric is stored as objects.
const rub = p => (p.rubric || []).map(r => (Array.isArray(r) ? r : [r.k, r.l, +r.max || 0]));
const lead = () => S.isSuper || isManager(S.me) || isApprover(S.me) || isHod(S.me);
const myCls = () => (S.classes || []).filter(c => lead() || c.classTeacher === S.uid || (c.subjects || []).some(s => s.faculty === S.uid));
const addD = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const D0 = d => (d ? fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const total = (p, sc) => rub(p).reduce((a, [k]) => a + (+((sc || {}).r || {})[k] || 0), 0);
const maxOf = p => rub(p).reduce((a, r) => a + (+r[2] || 0), 0);
const ranked = p => (p.teams || []).map(t => ({ t, v: total(p, (p.scores || {})[t.id]), has: !!(p.scores || {})[t.id] })).filter(x => x.has).sort((a, b) => b.v - a.v);
const medal = i => ['🥇', '🥈', '🥉'][i] || '';

let P = null, key = '', busy = false, open = '', sub = 'teams', form = false, SUBS = {}, STU = {}, kindF = '';
const reload = async () => { if (busy) return; busy = true; try { P = (await getDocs(C('projects'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); key = S.cid; } catch (x) { P = P || []; toast(errMsg(x), true); } busy = false; rr(); };
const PEND = {};
const stuOf = cid => STU[cid] ? Promise.resolve(STU[cid]) : (PEND[cid] = PEND[cid] || (async () => { STU[cid] = (await getDocs(query(C('students'), where('classId', '==', cid)))).docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left').sort((a, b) => (+a.roll || 0) - (+b.roll || 0) || (a.name || '').localeCompare(b.name || '')); return STU[cid]; })());
const loadSubs = async p => { SUBS[p.id] = Object.fromEntries((await getDocs(query(C('psubs'), where('pid', '==', p.id)))).docs.map(d => [d.id, d.data()])); rr(); };
const canEdit = p => S.isSuper || lead() || p.by === S.uid || (p.mentors || []).includes(S.uid);

function newForm() {
  const C1 = myCls(), st = today();
  return `<form class="card" id="pjNew"><div class="row" style="justify-content:space-between"><h2 style="margin:0">New project or hackathon</h2><button type="button" data-pj="close">Close</button></div>
    <div class="fgrid"><div class="wide"><label>Title *</label><input name="title" required maxlength="140" placeholder="e.g. Smart campus hackathon 2026 · Final-year major project"></div>
    <div><label>Kind</label><select name="kind">${KINDS.map(k => `<option>${k}</option>`).join('')}</select></div><div><label>Team size</label><input name="size" type="number" min="1" max="10" value="4"></div>
    <div><label>Starts</label><input name="start" type="date" value="${st}"></div><div><label>Ends</label><input name="end" type="date" value="${addD(st, 75)}"></div>
    <div class="wide"><label>Classes *</label><select name="cls" multiple size="4" required>${C1.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div>
    <div class="wide"><label>Brief for students</label><textarea name="desc" rows="3" maxlength="3000" placeholder="What to build, rules, tools allowed, how it is judged."></textarea></div>
    <div class="wide"><label>Problem statements (one per line; teams get one each)</label><textarea name="probs" rows="4" maxlength="4000" placeholder="Attendance by face recognition&#10;Canteen pre-order app&#10;Library seat finder"></textarea></div>
    <div class="wide"><label>Milestones (one per line: Title | due date) <button type="button" class="link sm" data-pj="msfill">Fill a standard plan</button></label><textarea name="ms" rows="4" maxlength="2000"></textarea></div></div>
    <p class="sm mut">The marking rubric is set from the kind (you can change marks per team later). Nothing reaches students until you press <b>Publish to students</b>.</p>
    <div class="save"><button class="pri">Create</button></div></form>`;
}
function cardHtml(p) {
  const subs = SUBS[p.id], n = (p.teams || []).length, ms = (p.milestones || []).length, due = (p.milestones || []).filter(m => m.due <= today()).length;
  return `<button class="card pjcard${p.kind === 'Hackathon' ? ' hack' : ''}" data-pjo="${p.id}"><span class="row" style="gap:6px">${pill(p.kind)}${p.status === 'live' ? pill('Live', 'tl') : pill('Draft')}${p.resultsOut ? pill('Results out', 'tl') : ''}</span>
    <b>${esc(p.title)}</b><span class="sm mut">${(p.classIds || []).map(id => esc(className(classById(id)))).join(', ')}</span><span class="sm">${D0(p.start)} – ${D0(p.end)} · ${n} team${n === 1 ? '' : 's'} · ${due}/${ms} milestones due</span>${subs ? '' : ''}</button>`;
}
function teamsView(p) {
  const L = (p.classIds || []).flatMap(id => STU[id] || []), byId = Object.fromEntries(L.map(s => [s.id, s])), placed = new Set(Object.keys(p.teamOf || {}));
  const left = L.filter(s => !placed.has(s.id)), ment = activeStaff().filter(s => isTeacher(s));
  return `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h3 style="margin:0">Teams · ${(p.teams || []).length}</h3><p class="sm mut" style="margin:2px 0 0">${L.length} students · ${left.length} not in a team</p></div>
    ${canEdit(p) ? `<div class="row"><button data-pj="auto:roll">Make teams by roll no.</button><button data-pj="auto:mix">Make mixed teams</button>${left.length && (p.teams || []).length ? `<button data-pj="fill">Place the ${left.length} left over</button>` : ''}</div>` : ''}</div>
    ${(p.teams || []).length ? `<form id="pjTeams"><div class="pjteams">${p.teams.map((t, i) => `<div class="card inset pjteam"><div class="row" style="justify-content:space-between"><input name="n_${i}" value="${esc(t.name)}" maxlength="40" aria-label="Team name" style="font-weight:600;max-width:200px"><span class="sm mut">${t.members.length} members</span></div>
      <ul class="sm">${t.members.map(sid => `<li>${esc((byId[sid] || {}).roll || '')} ${esc((byId[sid] || {}).name || (t.names || {})[sid] || sid)} ${canEdit(p) ? `<button type="button" class="link sm" data-pj="out:${i}:${sid}" aria-label="Remove">✕</button>` : ''}</li>`).join('')}</ul>
      <label class="sm">Problem</label><select name="p_${i}"><option value="">—</option>${(p.problems || []).map(x => `<option${x === t.problem ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <label class="sm">Mentor</label><select name="m_${i}"><option value="">—</option>${ment.map(s => `<option value="${s.id}"${s.id === t.mentor ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      ${left.length && canEdit(p) ? `<select data-pjadd="${i}" class="sm" aria-label="Add a student"><option value="">+ Add a student</option>${left.map(s => `<option value="${s.id}">${esc(s.roll || '')} ${esc(s.name)}</option>`).join('')}</select>` : ''}</div>`).join('')}</div>
      ${canEdit(p) ? `<div class="save"><button class="pri">Save teams, problems and mentors</button><button type="button" data-pj="probauto">Give problems in turn</button><span class="sm mut">New mentors are told by email.</span></div>` : ''}</form>` : '<p class="mut">No teams yet. Make them in one click above; you can move students afterwards.</p>'}</div>`;
}
function progView(p) {
  const S0 = SUBS[p.id]; if (!S0) return '<p class="mut">Loading submissions…</p>';
  const M = p.milestones || [];
  return `<div class="card"><h3 style="margin-top:0">Milestones</h3><div class="scroll"><table class="staff pjprog"><thead><tr><th>Team</th>${M.map(m => `<th>${esc(m.t)}<br><span class="sm mut">${fmt(m.due, { day: 'numeric', month: 'short' })}</span></th>`).join('')}</tr></thead><tbody>
    ${(p.teams || []).map(t => `<tr><td><b>${esc(t.name)}</b><br><span class="sm mut">${esc(t.problem || 'No problem yet')}</span></td>${M.map((m, i) => { const x = S0[`${p.id}_${t.id}_${i}`]; return `<td>${x ? `<button class="link sm" data-pjv="${p.id}_${t.id}_${i}">${x.ok === true ? '✓ Approved' : x.ok === false ? '↺ Changes asked' : x.late ? 'Submitted late' : 'Submitted'}</button>` : m.due < today() ? '<span class="bad sm">Missing</span>' : '<span class="mut sm">—</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    ${open && openSub ? subReview(S0[openSub], p) : ''}</div>`;
}
let openSub = '';
function subReview(x, p) {
  if (!x) return '';
  const t = (p.teams || []).find(y => y.id === x.team) || {}, m = (p.milestones || [])[x.mi] || {};
  return `<form class="card inset" id="pjRev" data-id="${esc(openSub)}"><h3 style="margin-top:0">${esc(t.name)} · ${esc(m.t)}</h3><p class="sm mut">By ${esc(x.name)} · ${new Date(x.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${x.late ? ' · late' : ''}</p>
    ${x.link ? `<p><a href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener">${esc(x.link.slice(0, 80))} ↗</a></p>` : ''}${x.note ? `<p style="white-space:pre-wrap">${esc(x.note)}</p>` : ''}
    <label>Feedback to the team</label><textarea name="fb" rows="2" maxlength="600">${esc(x.fb || '')}</textarea>
    <div class="save"><button class="pri" name="ok" value="1">Approve</button><button name="ok" value="0">Ask for changes</button><button type="button" data-pj="subclose">Close</button></div></form>`;
}
function marksView(p) {
  const R = rub(p), rk = ranked(p);
  return `<form class="card" id="pjMarks"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><h3 style="margin:0">Marks · out of ${maxOf(p)}</h3><div class="row"><button type="button" data-pj="mcsv">Download</button><button type="button" data-pj="cert">Print certificates</button>${canEdit(p) ? `<button type="button" class="pri" data-pj="results">${p.resultsOut ? 'Hide results' : 'Publish results to students'}</button>` : ''}</div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Team</th>${R.map(([, l, mx]) => `<th class="n">${esc(l)}<br><span class="sm mut">/${mx}</span></th>`).join('')}<th class="n">Total</th><th>Feedback</th><th>Rank</th></tr></thead><tbody>
    ${(p.teams || []).map((t, i) => { const sc = (p.scores || {})[t.id] || {}, pos = rk.findIndex(x => x.t.id === t.id); return `<tr><td><b>${esc(t.name)}</b></td>${R.map(([k, , mx]) => `<td class="n"><input name="s_${i}_${k}" type="number" min="0" max="${mx}" step="0.5" value="${esc((sc.r || {})[k] ?? '')}" style="max-width:70px"${canEdit(p) ? '' : ' disabled'}></td>`).join('')}<td class="n"><b>${sc.r ? total(p, sc) : '—'}</b></td><td><input name="f_${i}" maxlength="300" value="${esc(sc.fb || '')}"${canEdit(p) ? '' : ' disabled'}></td><td>${pos >= 0 ? `${medal(pos)} ${pos + 1}` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    ${canEdit(p) ? '<div class="save"><button class="pri">Save marks</button><span class="sm mut">Totals and ranks update by themselves. Students see marks once results are published.</span></div>' : ''}</form>`;
}
function overView(p) {
  return `<div class="card"><p style="white-space:pre-wrap">${esc(p.desc || 'No brief yet.')}</p><div class="fgrid"><div><h3>Problem statements</h3><ol class="sm">${(p.problems || []).map(x => `<li>${esc(x)}</li>`).join('') || '<li class="mut">None — teams choose their own.</li>'}</ol></div>
    <div><h3>Milestones</h3><ol class="sm">${(p.milestones || []).map(m => `<li>${esc(m.t)} · ${D0(m.due)}</li>`).join('')}</ol></div><div><h3>Rubric</h3><ul class="sm">${rub(p).map(r => `<li>${esc(r[1])} · ${r[2]}</li>`).join('')}</ul></div></div></div>`;
}
export default {
  render(el) {
    const v = S.view;
    if (v === 'myprojects') return stuView(el);
    if (!P || key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    const p = P.find(x => x.id === open);
    if (p) {
      for (const id of p.classIds || []) if (!STU[id]) { stuOf(id).then(rr); }
      if (sub === 'prog' && !SUBS[p.id]) loadSubs(p);
      el.innerHTML = `<button class="link" data-pj="back">← All projects</button><div class="vhead"><div><h1>${esc(p.title)}</h1><p class="mut">${esc(p.kind)} · ${(p.classIds || []).map(id => esc(className(classById(id)))).join(', ')} · ${D0(p.start)} – ${D0(p.end)} · set by ${esc(p.byName || '')}</p></div>
        ${canEdit(p) ? `<div class="acts"><button class="${p.status === 'live' ? '' : 'pri'}" data-pj="live">${p.status === 'live' ? 'Hide from students' : 'Publish to students'}</button><button data-pj="del">Delete</button></div>` : ''}</div>
        ${tabs([['teams', 'Teams'], ['prog', 'Milestones & submissions'], ['marks', p.kind === 'Hackathon' ? 'Judging & leaderboard' : 'Marks'], ['over', 'Brief']], sub, 'data-pjt')}
        ${sub === 'teams' ? teamsView(p) : sub === 'prog' ? progView(p) : sub === 'marks' ? marksView(p) : overView(p)}`;
      return;
    }
    const L = P.filter(x => !kindF || x.kind === kindF), mine = L.filter(x => x.by === S.uid || (x.mentors || []).includes(S.uid)), rest = L.filter(x => !mine.includes(x));
    const live = P.filter(x => x.status === 'live').length, teams = P.reduce((a, x) => a + (x.teams || []).length, 0), hack = P.filter(x => x.kind === 'Hackathon').length;
    el.innerHTML = `<div class="vhead"><div><h1>Projects &amp; hackathons</h1><p class="mut">Give students project work in teams: problem statements, milestones, mentors, marks and a leaderboard.</p></div>${isTeacher(S.me) || lead() ? '<div class="acts"><button class="pri" data-pj="new">+ New project</button></div>' : ''}</div>
      ${form ? newForm() : ''}
      <div class="kpis k4"><div><span class="mut sm">Projects</span><b>${P.length}</b></div><div><span class="mut sm">Live now</span><b>${live}</b></div><div><span class="mut sm">Teams</span><b>${teams}</b></div><div><span class="mut sm">Hackathons</span><b>${hack}</b></div></div>
      <div class="row chips" style="margin-bottom:10px"><button class="chip${!kindF ? ' on' : ''}" data-pjk="">All</button>${KINDS.map(k => `<button class="chip${kindF === k ? ' on' : ''}" data-pjk="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      ${mine.length ? `<h2>Yours</h2><div class="pjgrid">${mine.map(cardHtml).join('')}</div>` : ''}${rest.length ? `<h2>${mine.length ? 'Others in the college' : 'All projects'}</h2><div class="pjgrid">${rest.map(cardHtml).join('')}</div>` : ''}
      ${!L.length ? empty('No projects yet. Create one, make teams in a click and publish it: students get a pop-up.') : ''}`;
  }
};
function makeTeams(p, L, mode) {
  const size = Math.max(1, +p.teamSize || 4), arr = mode === 'mix' ? [...L].sort(() => Math.random() - .5) : L, n = Math.max(1, Math.round(arr.length / size)), teams = [];
  for (let i = 0; i < n; i++) teams.push({ id: 't' + (i + 1), name: 'Team ' + (i + 1), members: [], names: {}, problem: (p.problems || [])[i % Math.max(1, (p.problems || []).length)] || '', mentor: p.by, mentorName: p.byName });
  arr.forEach((s, i) => { const t = mode === 'mix' ? teams[i % n] : teams[Math.min(n - 1, Math.floor(i / size))]; t.members.push(s.id); t.names[s.id] = s.name; });
  return teams;
}
const teamOf = teams => Object.fromEntries(teams.flatMap(t => t.members.map(s => [s, t.id])));
const mentorsOf = (p, teams) => [...new Set([p.by, ...teams.map(t => t.mentor).filter(Boolean)])];
async function save(p, upd, msg) { await updateDoc(D('projects', p.id), upd); Object.assign(p, upd); if (msg) toast(msg); rr(); }

document.addEventListener('click', async e => {
  if (!['projects', 'myprojects'].includes(S.view)) return;
  const kb = e.target.closest('[data-pjk]'); if (kb) { kindF = kb.dataset.pjk; rr(); return; }
  const o = e.target.closest('[data-pjo]'); if (o) { open = o.dataset.pjo; sub = 'teams'; openSub = ''; rr(); window.scrollTo({ top: 0 }); return; }
  const t = e.target.closest('[data-pjt]'); if (t) { sub = t.dataset.pjt; openSub = ''; rr(); return; }
  const v = e.target.closest('[data-pjv]'); if (v) { openSub = v.dataset.pjv; rr(); return; }
  const b = e.target.closest('[data-pj]'); if (!b) return; const [a, x, y] = b.dataset.pj.split(':'), p = (P || []).find(q => q.id === open);
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'close') { form = false; rr(); }
    if (a === 'back') { open = ''; rr(); }
    if (a === 'subclose') { openSub = ''; rr(); }
    if (a === 'msfill') { const f = document.getElementById('pjNew'), plan = MS[f.kind.value] || MS._, st = f.start.value || today(), end = f.end.value, span = end && end > st ? (new Date(end) - new Date(st)) / 864e5 : (f.kind.value === 'Hackathon' ? 7 : 75), last = plan[plan.length - 1][1];
      f.ms.value = plan.map(([n, d]) => `${n} | ${addD(st, Math.round(d / last * span))}`).join('\n'); }
    if (!p) return;
    if (a === 'auto') { const L = (p.classIds || []).flatMap(id => STU[id] || []); if (!L.length) { toast('No students in these classes yet.', true); return; } if ((p.teams || []).length && !confirm2(b)) return; const teams = makeTeams(p, L, x); await save(p, { teams, teamOf: teamOf(teams), mentors: mentorsOf(p, teams) }, `${teams.length} teams made. Move students, set problems and mentors, then save.`); }
    if (a === 'fill') { const placed = new Set(Object.keys(p.teamOf || {})), left = (p.classIds || []).flatMap(id => STU[id] || []).filter(s => !placed.has(s.id)), teams = JSON.parse(JSON.stringify(p.teams));
      for (const s of left) { const t = teams.sort((q, r) => q.members.length - r.members.length)[0]; t.members.push(s.id); (t.names = t.names || {})[s.id] = s.name; } teams.sort((q, r) => q.id.localeCompare(r.id, undefined, { numeric: true }));
      await save(p, { teams, teamOf: teamOf(teams) }, `${left.length} placed in the smallest teams.`); }
    if (a === 'out') { const teams = JSON.parse(JSON.stringify(p.teams)); teams[+x].members = teams[+x].members.filter(s => s !== y); await save(p, { teams, teamOf: teamOf(teams) }); }
    if (a === 'probauto') { const f = document.getElementById('pjTeams'); (p.teams || []).forEach((_, i) => { const s = f['p_' + i]; if (s && (p.problems || []).length) s.value = p.problems[i % p.problems.length]; }); toast('Problems given in turn. Save to keep them.'); }
    if (a === 'live') { const st = p.status === 'live' ? 'draft' : 'live'; await save(p, { status: st }, st === 'live' ? 'Published. Students of these classes get a pop-up.' : 'Hidden from students.');
      if (st === 'live') for (const id of p.classIds || []) await postNews({ kind: p.kind === 'Hackathon' ? 'hackathon' : 'class', title: `${p.kind}: ${p.title}`.slice(0, 120), text: `Teams, problems and milestones are in your login. Ends ${D0(p.end)}.`, link: '#myprojects', aud: ['cls:' + id] }); }
    if (a === 'results') { await save(p, { resultsOut: !p.resultsOut }, p.resultsOut ? 'Results hidden.' : 'Results published to students.');
      if (p.resultsOut && p.kind === 'Hackathon') { const w = ranked(p)[0]; if (w) for (const id of p.classIds || []) await postNews({ kind: 'result', title: `Winner: ${w.t.name} · ${p.title}`.slice(0, 120), text: `${Object.values(w.t.names || {}).join(', ')}`.slice(0, 200), link: '#myprojects', aud: ['cls:' + id] }); } }
    if (a === 'del') { if (!confirm2(b)) return; await deleteDoc(D('projects', p.id)); P = P.filter(q => q.id !== p.id); open = ''; toast('Deleted.'); rr(); }
    if (a === 'mcsv') csv(`${p.title} marks.csv`, [['Team', 'Members', 'Problem', ...rub(p).map(r => `${r[1]} (/${r[2]})`), 'Total', 'Rank', 'Feedback'], ...(p.teams || []).map(t => { const sc = (p.scores || {})[t.id] || {}, pos = ranked(p).findIndex(z => z.t.id === t.id); return [t.name, Object.values(t.names || {}).join('; '), t.problem || '', ...rub(p).map(([k]) => (sc.r || {})[k] ?? ''), sc.r ? total(p, sc) : '', pos >= 0 ? pos + 1 : '', sc.fb || '']; })]);
    if (a === 'cert') { const rk = ranked(p); printDoc('Certificates', (p.teams || []).flatMap(t => (t.members || []).map(sid => { const pos = rk.findIndex(z => z.t.id === t.id); return `<div style="border:6px double #0F1E4A;padding:40px;text-align:center;margin-bottom:20px;break-after:page"><h1 style="margin:0">Certificate of ${pos >= 0 && pos < 3 && p.kind === 'Hackathon' ? ['Winning', 'Excellence (1st runner-up)', 'Merit (2nd runner-up)'][pos] : 'Participation'}</h1><p style="font-size:18px">This is to certify that <b>${esc((t.names || {})[sid] || '')}</b> of ${esc(t.name)} took part in <b>${esc(p.title)}</b> (${esc(p.kind)})${t.problem ? `, working on “${esc(t.problem)}”` : ''}, ${D0(p.start)} – ${D0(p.end)}.</p><div class="sig"><div>Mentor</div><div>Head of Institution</div></div></div>`; })).join('')); }
  } catch (x2) { toast(errMsg(x2), true); }
});
document.addEventListener('change', async e => {
  if (S.view !== 'projects') return; const s = e.target.closest('[data-pjadd]'); if (!s || !s.value) return; const p = P.find(q => q.id === open), i = +s.dataset.pjadd, st = (p.classIds || []).flatMap(id => STU[id] || []).find(z => z.id === s.value);
  const teams = JSON.parse(JSON.stringify(p.teams)); teams[i].members.push(st.id); (teams[i].names = teams[i].names || {})[st.id] = st.name; try { await save(p, { teams, teamOf: teamOf(teams) }); } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (!['projects', 'myprojects'].includes(S.view)) return; const f = e.target;
  if (!['pjNew', 'pjTeams', 'pjMarks', 'pjRev', 'pjSub'].includes(f.id)) return; e.preventDefault();
  const btn = e.submitter || f.querySelector('.pri'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'pjNew') {
      const kind = f.kind.value, cls = [...f.cls.selectedOptions].map(o => o.value), ms = f.ms.value.split('\n').map(l => l.split('|').map(z => z.trim())).filter(r => r[0]).map(([t, d]) => ({ t: t.slice(0, 80), due: /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : f.end.value || today() }));
      const plan = ms.length ? ms : (MS[kind] || MS._).map(([n, d]) => ({ t: n, due: addD(f.start.value || today(), d) }));
      const rec = { title: f.title.value.trim(), kind, classIds: cls, teamSize: Math.max(1, +f.size.value || 4), start: f.start.value, end: f.end.value, desc: f.desc.value.trim(), problems: f.probs.value.split('\n').map(z => z.trim()).filter(Boolean).slice(0, 60), milestones: plan.slice(0, 12), rubric: (RUBRIC[kind] || RUBRIC._).map(([k, l, max]) => ({ k, l, max })), teams: [], teamOf: {}, scores: {}, mentors: [S.uid], status: 'draft', resultsOut: false, by: S.uid, byName: S.me.name, at: Date.now() };
      const r = await addDoc(C('projects'), rec); P.unshift({ id: r.id, ...rec }); open = r.id; sub = 'teams'; form = false; toast('Created. Make the teams, then publish.'); rr();
    }
    if (f.id === 'pjTeams') {
      const p = P.find(q => q.id === open), teams = JSON.parse(JSON.stringify(p.teams)), was = Object.fromEntries(p.teams.map(t => [t.id, t.mentor]));
      teams.forEach((t, i) => { t.name = (f['n_' + i].value.trim() || t.name).slice(0, 40); t.problem = f['p_' + i].value; t.mentor = f['m_' + i].value; t.mentorName = ((S.staff || []).find(s => s.id === t.mentor) || {}).name || ''; });
      await save(p, { teams, teamOf: teamOf(teams), mentors: mentorsOf(p, teams) }, 'Teams saved.');
      const bt = writeBatch(db); let n = 0; for (const t of teams) if (t.mentor && t.mentor !== was[t.id] && t.mentor !== S.uid) { bt.set(doc(collection(db, 'outbox')), { kind: 'project', toUid: t.mentor, cid: S.cid, data: { title: p.title, team: t.name, by: S.me.name }, at: Date.now() }); n++; } if (n) await bt.commit().catch(() => {});
    }
    if (f.id === 'pjMarks') {
      const p = P.find(q => q.id === open), scores = { ...(p.scores || {}) };
      (p.teams || []).forEach((t, i) => { const r = {}; let any = false; for (const [k, , mx] of rub(p)) { const v = f[`s_${i}_${k}`].value; if (v !== '') { r[k] = Math.max(0, Math.min(+mx, +v)); any = true; } } const fb = f['f_' + i].value.trim(); if (any || fb) scores[t.id] = { r, fb, by: S.uid, at: Date.now() }; });
      await save(p, { scores }, 'Marks saved.');
    }
    if (f.id === 'pjRev') { const id = f.dataset.id, ok = (e.submitter || {}).value === '1', p = P.find(q => q.id === open), upd = { ok, fb: f.fb.value.trim(), by: S.uid, revAt: Date.now() }; await updateDoc(D('psubs', id), upd); Object.assign(SUBS[p.id][id], upd); openSub = ''; toast(ok ? 'Approved. The team sees it.' : 'Sent back with your feedback.'); rr(); }
    if (f.id === 'pjSub') {
      const [pid, team, mi] = f.dataset.k.split('|'), link = f.link.value.trim(), p = (SP || []).find(q => q.id === pid), m = p.milestones[+mi];
      if (link && safeUrl(link) === '#') { toast('The link must start with https://', true); if (btn) btn.disabled = false; return; }
      if (!link && !f.note.value.trim()) { toast('Add a link or a note.', true); if (btn) btn.disabled = false; return; }
      const t = (p.teams || []).find(z => z.id === team), rec = { pid, team, mi: +mi, members: t.members.slice(0, 10), uid: S.uid, sid: S.me.sid, name: S.me.name, link, note: f.note.value.trim().slice(0, 2000), at: Date.now(), late: m.due < today(), ok: null };
      await setDoc(D('psubs', `${pid}_${team}_${mi}`), rec, { merge: true }); SSUBS[`${pid}_${team}_${mi}`] = { ...(SSUBS[`${pid}_${team}_${mi}`] || {}), ...rec }; sopen = ''; toast('Handed in. Your mentor sees it now.'); rr();
    }
  } catch (x) { toast(errMsg(x), true); }
  if (btn) btn.disabled = false;
});

// ---------- Student side ----------
let SP = null, SSUBS = {}, skey = '', sopen = '';
async function sload() {
  try {
    SP = (await getDocs(query(C('projects'), where('classIds', 'array-contains', S.me.classId), where('status', '==', 'live')))).docs.map(d => ({ id: d.id, ...d.data() }));
    const s = await getDocs(query(C('psubs'), where('members', 'array-contains', S.me.sid))); SSUBS = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
  } catch (x) { SP = SP || []; console.warn(x); }
  skey = S.cid + S.uid; rr();
}
export const resetProjects = () => { SP = null; P = null; skey = key = ''; };
function stuView(el) {
  if (!SP || skey !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; if (!SP) { SP = []; sload(); } else sload(); return; }
  const me = S.me.sid;
  el.innerHTML = `<div class="vhead"><div><h1>Projects &amp; hackathons</h1><p class="mut">Your team, problem, mentor and milestones. Hand in each milestone here.</p></div></div>
    ${SP.length ? SP.map(p => { const tid = (p.teamOf || {})[me], t = (p.teams || []).find(z => z.id === tid), sc = t && p.resultsOut ? (p.scores || {})[t.id] : null, rk = p.resultsOut ? ranked(p) : [];
      return `<div class="card pjstu${p.kind === 'Hackathon' ? ' hack' : ''}"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div>${pill(p.kind)} <span class="sm mut">${D0(p.start)} – ${D0(p.end)}</span><h2 style="margin:4px 0">${esc(p.title)}</h2></div>${sc ? `<div class="pjscore"><b>${total(p, sc)}</b><span>/ ${maxOf(p)}</span></div>` : ''}</div>
      ${p.desc ? `<p class="sm" style="white-space:pre-wrap">${esc(p.desc)}</p>` : ''}
      ${t ? `<div class="pjmy"><div><span class="sm mut">Your team</span><b>${esc(t.name)}</b><span class="sm">${Object.values(t.names || {}).map(esc).join(', ')}</span></div><div><span class="sm mut">Problem</span><b>${esc(t.problem || 'Not set yet')}</b></div><div><span class="sm mut">Mentor</span><b>${esc(t.mentorName || p.byName || '')}</b></div></div>
        <h3>Milestones</h3><ul class="pjms">${(p.milestones || []).map((m, i) => { const k = `${p.id}_${t.id}_${i}`, x = SSUBS[k], open1 = sopen === k && !(x && x.ok === true);
          return `<li class="${x ? (x.ok === true ? 'ok' : x.ok === false ? 'back' : 'in') : m.due < today() ? 'late' : ''}"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><b>${esc(m.t)}</b> <span class="sm mut">due ${D0(m.due)}</span>${x ? `<br><span class="sm">${x.ok === true ? '✓ Approved by your mentor' : x.ok === false ? '↺ Your mentor asked for changes' : 'Handed in by ' + esc(x.name)}${x.late ? ' · late' : ''}</span>` : ''}${x && x.fb ? `<p class="rdback sm" style="margin:6px 0 0"><b>Mentor:</b> ${esc(x.fb)}</p>` : ''}</div>
            ${x && x.ok === true ? '' : `<button class="${x ? '' : 'pri'} sm" data-pjs="${k}">${x ? 'Change' : 'Hand in'}</button>`}</div>
            ${open1 ? `<form class="fgrid" id="pjSub" data-k="${p.id}|${t.id}|${i}" style="margin-top:8px"><div class="wide"><label>Link (GitHub, Drive, video, prototype)</label><input name="link" type="url" maxlength="400" placeholder="https://" value="${esc((x || {}).link || '')}"></div><div class="wide"><label>Note for your mentor</label><textarea name="note" rows="3" maxlength="2000">${esc((x || {}).note || '')}</textarea></div><div class="wide"><button class="pri">Hand in for the team</button></div></form>` : ''}</li>`; }).join('')}</ul>
        ${sc && sc.fb ? `<p class="rdback"><b>Feedback:</b> ${esc(sc.fb)}</p>` : ''}
        ${rk.length && p.kind === 'Hackathon' ? `<h3>Leaderboard</h3><ol class="pjlb">${rk.slice(0, 10).map((z, i) => `<li class="${z.t.id === t.id ? 'me' : ''}"><span>${medal(i) || i + 1}</span><b>${esc(z.t.name)}</b><em>${z.v}</em></li>`).join('')}</ol>` : ''}`
      : '<p class="mut">Your teacher is forming the teams. You will see your team, problem and mentor here.</p>'}</div>`; }).join('') : empty('No projects for your class right now. When your teacher publishes a project or hackathon, you get a pop-up and it appears here.')}`;
}
document.addEventListener('click', e => { if (S.view !== 'myprojects') return; const b = e.target.closest('[data-pjs]'); if (b) { sopen = sopen === b.dataset.pjs ? '' : b.dataset.pjs; rr(); } });
