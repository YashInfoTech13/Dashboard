// Training & Placement (T&P cell). Placement drives, internships, hackathons and training; who is eligible and why not;
// matching students ranked first to last; sharing a clean list with the company (with flags); round-by-round results;
// offers, documents and joining; T&P assessments with marks; and reports by company, round and student.
// Students see the same module as "Placements": their readiness, matching openings, applications, offers and documents.
import { addDoc, setDoc, updateDoc, deleteDoc, getDoc, writeBatch, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, today, fmt, isLead, isTeacher, safeUrl } from '../core.js?v=202612261426';
import { has, tabs, pill, empty, printDoc, csv, rr, confirm2 } from '../money.js?v=202612261426';
import { className } from '../academics.js?v=202612261426';
import { prepare, openData } from '../files.js?v=202612261426';
import { audPicker, readAud, postNews } from '../tpnews.js?v=202612261426';
import { TYPES, ROUNDS, RES, PRIZES, TASK_KINDS, DEF_DOCS, JOIN, tpCfg, isPlacedOffer, skillsOf, check, match, stage, roundCounts, loadAll, loadMine, ctcTxt, PROF_ITEMS, profileScore } from '../tpdata.js?v=202612261426';

export const canTP = () => has('tp') || S.isSuper;
export const seesTP = () => canTP() || isLead(S.me);
let T = null, busy = false, tab = 'dash', open = '', dtab = 'match', form = '', sel = new Set(), F = { type: 'all', q: '', cls: 'all', show: 'all' }, task = '', share = { flagged: false };
let M = null, mtab = 'home', mform = '';
const key = () => S.cid + '|' + S.uid;
const reload = async () => { if (busy) return; busy = true; try { if (S.me && S.me.student) { M = await loadMine(); M.key = key(); } else { T = await loadAll(); T.key = key(); } } catch (x) { toast(errMsg(x), true); } busy = false; rr(); };
export const tpReset = () => { T = null; M = null; };
const byId = id => T.drives.find(d => d.id === id);
const appsOf = id => T.apps.filter(a => a.driveId === id);
const stu = id => T.roster.find(s => s.id === id) || { id, name: '(left)' };
const ring = (v, label, size = 74) => `<div class="tpring" style="--p:${v || 0};--s:${size}px"><b>${v === null || v === undefined ? '—' : v}</b><span>${label}</span></div>`;
const pc = v => v === null || v === undefined ? '—' : v + '%';
const dt = d => d ? fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const typeTag = t => pill((TYPES[t] || [t])[0], t === 'job' ? 'tl' : t === 'internship' ? 'wip' : '');

export default {
  render(el) {
    if (T && T.key !== key()) T = null; if (M && M.key !== key()) M = null;
    if (S.me && S.me.student) return studentView(el);
    if (!seesTP()) { el.innerHTML = empty('Training & Placement is open to the T&P cell and academic leads. Ask the college admin to give you the T&P switch in Roles & access.'); return; }
    if (!T) { el.innerHTML = '<p class="mut">Loading placement data…</p>'; reload(); return; }
    const d = open && byId(open);
    if (d) return driveView(el, d);
    const TB = [['dash', 'Dashboard'], ['drives', 'Drives & openings'], ['students', 'Students'], ['assess', 'Assessments'], ['offers', 'Offers & joining'], ['reports', 'Reports']];
    if (canTP()) TB.push(['cfg', 'Settings']);
    el.innerHTML = `<div class="vhead"><div><h1>Training & Placement</h1><p class="mut">Placements, internships and hackathons, connected to results, attendance and student records.</p></div>
      <div class="acts">${canTP() && tab === 'drives' ? '<button class="pri" data-tp="newdrive">+ New drive / opening</button>' : ''}${canTP() && tab === 'assess' ? '<button class="pri" data-tp="newtask">+ New assessment</button>' : ''}<button data-tp="reload" title="Fetch the latest results, attendance and applications">Refresh</button></div></div>
      ${tabs(TB, tab, 'data-tpt')}
      ${tab === 'dash' ? dash() : tab === 'drives' ? drivesList() : tab === 'students' ? studentsTab() : tab === 'assess' ? assessTab() : tab === 'offers' ? offersTab() : tab === 'reports' ? reportsTab() : cfgTab()}`;
  }
};

/* ---------------- Dashboard ---------------- */
function dash() {
  const jobs = T.apps.filter(a => (a.kind || 'job') === 'job'), offers = jobs.filter(isPlacedOffer), placedSids = new Set(offers.map(a => a.sid));
  const pool = T.roster.filter(s => !s.optOut), ctcs = offers.map(a => +a.offer.ctc || 0).filter(Boolean).sort((a, b) => a - b);
  const avg = ctcs.length ? Math.round(ctcs.reduce((a, b) => a + b, 0) / ctcs.length * 10) / 10 : 0, med = ctcs.length ? ctcs[Math.floor(ctcs.length / 2)] : 0;
  const openD = T.drives.filter(d => d.status === 'open'), soon = today(), in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const joins = T.apps.filter(a => isPlacedOffer(a) && a.joining && a.joining.date && (a.joining.status || 'awaited') === 'awaited').sort((a, b) => a.joining.date.localeCompare(b.joining.date));
  const overdue = joins.filter(a => a.joining.date < soon), upcoming = joins.filter(a => a.joining.date >= soon && a.joining.date <= in30);
  const docsToCheck = T.apps.reduce((n, a) => n + Object.values(a.docs || {}).filter(x => x.ok === undefined || x.ok === null).length, 0);
  const updates = T.apps.filter(a => a.studentAt && (!a.seenAt || a.studentAt > a.seenAt)).sort((a, b) => b.studentAt - a.studentAt).slice(0, 8);
  const funnel = [['Applied', T.apps.filter(a => a.status !== 'withdrawn').length], ['Shared with companies', T.apps.filter(a => a.shared).length], ['Cleared round 1', T.apps.filter(a => (a.r || {})[0] === 'pass').length], ['Offers', T.apps.filter(isPlacedOffer).length], ['Joined', T.apps.filter(a => (a.joining || {}).status === 'joined').length]];
  const fmax = Math.max(1, ...funnel.map(f => f[1]));
  const progs = {}; for (const s of pool) { const k = s.program || 'Other'; progs[k] = progs[k] || [0, 0]; progs[k][0]++; if (placedSids.has(s.id)) progs[k][1]++; }
  return `<div class="tpk">${[[pool.length, 'Students in the pool'], [placedSids.size, `Placed · ${pool.length ? Math.round(placedSids.size / pool.length * 100) : 0}%`], [offers.length, 'Job offers'], [ctcs.length ? ctcs[ctcs.length - 1] + ' LPA' : '—', 'Highest CTC'], [avg ? avg + ' LPA' : '—', `Average · median ${med || '—'}`], [openD.length, 'Open drives']].map(([v, t]) => `<div class="card"><b>${v}</b><span>${t}</span></div>`).join('')}</div>
  <div class="cards2"><div class="card"><h2>Placement funnel</h2>${funnel.map(([t, n]) => `<div class="tpf"><span>${t}</span><i style="width:${n ? Math.max(3, n / fmax * 100) : 0}%"></i><b>${n}</b></div>`).join('')}</div>
    <div class="card"><h2>Needs attention</h2><ul class="tpal">${attention(overdue, upcoming, docsToCheck, openD, soon) || '<li class="mut">Nothing waiting. Good.</li>'}</ul></div></div>
  <div class="cards2"><div class="card"><h2>Placement by program</h2>${Object.keys(progs).length ? `<table class="staff"><thead><tr><th>Program</th><th class="n">Students</th><th class="n">Placed</th><th class="n">%</th></tr></thead><tbody>${Object.entries(progs).map(([k, [n, p]]) => `<tr><td>${esc(k)}</td><td class="n">${n}</td><td class="n">${p}</td><td class="n">${n ? Math.round(p / n * 100) : 0}%</td></tr>`).join('')}</tbody></table>` : '<p class="mut">No students yet.</p>'}</div>
    <div class="card"><h2>Latest from students</h2>${updates.length ? `<ul class="tpal">${updates.map(a => `<li><b>${esc(stu(a.sid).name)}</b> updated ${esc(byId(a.driveId)?.company || '')}: ${esc(a.studentNote || 'documents / joining')} <span class="sm mut">${new Date(a.studentAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span> <button class="link" data-tp="open:${a.driveId}" data-dt="offer">Open</button></li>`).join('')}</ul>` : '<p class="mut">Offer documents and joining updates from students show here.</p>'}</div></div>
  <div class="card"><h2>Open drives</h2>${openD.length ? driveCards(openD) : '<p class="mut">No open drives. Add one under Drives & openings.</p>'}</div>`;
}

function attention(overdue, upcoming, docsToCheck, openD, soon) {
  return `${overdue.length ? `<li class="bad"><b>${overdue.length}</b> joining date${overdue.length > 1 ? 's have' : ' has'} passed without an update <button class="link" data-tpt="offers">Open</button></li>` : ''}
      ${upcoming.length ? `<li><b>${upcoming.length}</b> student${upcoming.length > 1 ? 's join' : ' joins'} in the next 30 days <button class="link" data-tpt="offers">See dates</button></li>` : ''}
      ${docsToCheck ? `<li><b>${docsToCheck}</b> uploaded document${docsToCheck > 1 ? 's' : ''} to verify <button class="link" data-tpt="offers">Verify</button></li>` : ''}
      ${openD.filter(d => d.deadline && d.deadline >= soon && d.deadline <= new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)).map(d => `<li>Applications for <b>${esc(d.company)}</b> close ${dt(d.deadline)} <button class="link" data-tp="open:${d.id}">Open</button></li>`).join('')}
      ${T.roster.filter(s => !s.optOut && s.ready !== null && s.ready < 50).length ? `<li><b>${T.roster.filter(s => !s.optOut && s.ready !== null && s.ready < 50).length}</b> students have readiness below 50 <button class="link" data-tpt="students">See who</button></li>` : ''}`.trim();
}

/* ---------------- Drives ---------------- */
function driveCards(list) {
  return `<div class="tpdr">${list.map(d => { const A = appsOf(d.id).filter(a => a.status !== 'withdrawn'); return `<button class="card tpd" data-tp="open:${d.id}"><span class="row" style="justify-content:space-between">${typeTag(d.type)}${pill(d.status === 'open' ? 'Open' : d.status === 'draft' ? 'Draft' : d.status === 'closed' ? 'Applications closed' : 'Completed', d.status === 'open' ? 'tl' : '')}</span>
    <b>${esc(d.company)}</b><span>${esc(d.title || '')}</span><span class="sm mut">${esc(ctcTxt(d))}${d.location ? ' · ' + esc(d.location) : ''}</span>
    <span class="sm">${A.length} applied · ${A.filter(isPlacedOffer).length} ${d.type === 'hackathon' ? 'result' : 'offer'}${A.filter(isPlacedOffer).length === 1 ? '' : 's'}${d.deadline ? ` · closes ${dt(d.deadline)}` : ''}</span></button>`; }).join('')}</div>`;
}
function drivesList() {
  const list = T.drives.filter(d => (F.type === 'all' || d.type === F.type) && (!F.q || [d.company, d.title, d.location].join(' ').toLowerCase().includes(F.q.toLowerCase())));
  return `${form === 'drive' ? driveForm() : ''}<div class="ctl card"><div><label for="tpType">Type</label><select id="tpType"><option value="all">All</option>${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${F.type === k ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></div>
    <div><label for="tpQ">Search</label><input id="tpQ" value="${esc(F.q)}" placeholder="Company, role or place"></div></div>
    ${list.length ? driveCards(list) : empty(canTP() ? 'No drives yet. Add the first placement drive, internship or hackathon.' : 'No drives yet.', canTP() ? '<button class="pri" data-tp="newdrive">+ New drive / opening</button>' : '')}`;
}
function driveForm(d = {}) {
  const e = d.elig || {}, progs = [...new Set(S.classes.map(c => c.program).filter(Boolean))], years = [...new Set(S.classes.map(c => c.year).filter(Boolean))].sort();
  const t = d.type || 'job', chk = (name, v, on) => `<label class="chk"><input type="checkbox" name="${name}" value="${esc(v)}"${on ? ' checked' : ''}> ${esc(v)}</label>`;
  return `<form id="tpDrive" class="card fgrid" data-id="${d.id || ''}"><h2 class="wide">${d.id ? 'Edit' : 'New'} drive / opening</h2>
    <div><label>Type</label><select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${t === k ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></div>
    <div><label>Company / organiser</label><input name="company" required maxlength="80" value="${esc(d.company || '')}"></div>
    <div><label>Role / title</label><input name="title" maxlength="80" value="${esc(d.title || '')}" placeholder="e.g. Graduate Engineer Trainee"></div>
    <div><label>CTC (lakh per year)</label><input name="ctc" type="number" min="0" step="0.01" value="${esc(d.ctc ?? '')}" placeholder="Jobs"></div>
    <div><label>Stipend (₹ per month)</label><input name="stipend" type="number" min="0" value="${esc(d.stipend ?? '')}" placeholder="Internships"></div>
    <div><label>Prizes</label><input name="prize" maxlength="80" value="${esc(d.prize || '')}" placeholder="Hackathons, e.g. ₹1 lakh pool"></div>
    <div><label>Location</label><input name="location" maxlength="80" value="${esc(d.location || '')}"></div>
    <div><label>Mode</label><select name="mode">${['On campus', 'Off campus', 'Virtual', 'Pool campus'].map(m => `<option${d.mode === m ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
    <div><label>Apply by</label><input name="deadline" type="date" value="${esc(d.deadline || '')}"></div>
    <div><label>Drive date</label><input name="date" type="date" value="${esc(d.date || '')}"></div>
    <div class="wide"><label>About the role</label><textarea name="desc" rows="3" maxlength="2000">${esc(d.desc || '')}</textarea></div>
    <div class="wide"><label>Skills wanted (comma separated)</label><input name="skills" maxlength="300" value="${esc(skillsOf(d.skills).join(', '))}" placeholder="e.g. Excel, SQL, Communication"><span class="sm mut">Used to rank matching students first to last and to show each student their skill gap.</span></div>
    <div class="wide"><label>Rounds, in order (one per line)</label><textarea name="rounds" rows="4">${esc((d.rounds || ROUNDS[t]).join('\n'))}</textarea></div>
    <h3 class="wide">Eligibility <span class="sm mut">(students outside it are flagged with the reason)</span></h3>
    <div class="wide"><label>Programs</label><div class="chks">${progs.length ? progs.map(p => chk('programs', p, (e.programs || []).includes(p))).join('') : '<span class="sm mut">Add classes with a program first.</span>'}</div><span class="sm mut">None ticked means every program.</span></div>
    <div class="wide"><label>Year</label><div class="chks">${years.map(y => chk('years', String(y), (e.years || []).map(String).includes(String(y)))).join('')}</div></div>
    <div><label>Minimum overall %</label><input name="minPct" type="number" min="0" max="100" step="0.1" value="${esc(e.minPct ?? '')}"></div>
    <div><label>Maximum backlogs</label><input name="maxBacklogs" type="number" min="0" max="30" value="${esc(e.maxBacklogs ?? '')}"></div>
    <div><label>Minimum attendance %</label><input name="minAtt" type="number" min="0" max="100" value="${esc(e.minAtt ?? '')}"></div>
    <div><label>Minimum 10th %</label><input name="minTenth" type="number" min="0" max="100" step="0.1" value="${esc(e.minTenth ?? '')}"></div>
    <div><label>Minimum 12th / diploma %</label><input name="minTwelfth" type="number" min="0" max="100" step="0.1" value="${esc(e.minTwelfth ?? '')}"></div>
    <div class="wide chks"><label class="chk"><input type="checkbox" name="needResume"${e.needResume ? ' checked' : ''}> Resume required</label><label class="chk"><input type="checkbox" name="allowPlaced"${e.allowPlaced ? ' checked' : ''}> Open to already-placed students</label></div>
    <div><label>Status</label><select name="status">${[['open', 'Open: students can apply'], ['draft', 'Draft: hidden from students'], ['closed', 'Applications closed'], ['done', 'Completed']].map(([k, v]) => `<option value="${k}"${(d.status || 'open') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label>Company contact</label><input name="contact" maxlength="120" value="${esc(d.contact || '')}" placeholder="Name, email or phone"></div>
    ${d.id ? '' : `<div class="wide"><label class="chk"><input type="checkbox" name="announce" checked> Announce it with a pop-up and in the Home spotlight</label>${audPicker(['students', 'staff'])}</div>`}
    <div class="wide"><button class="pri">${d.id ? 'Save changes' : 'Create'}</button> <button type="button" data-tp="cancel">Cancel</button></div></form>`;
}

/* ---------------- One drive ---------------- */
function rows(d) {
  const A = appsOf(d.id), aBy = Object.fromEntries(A.map(a => [a.sid, a]));
  return T.roster.map(s => { const flags = check(s, d, T.apps), m = match(s, d); return { s, a: aBy[s.id], flags, m }; })
    .sort((x, y) => (x.flags.length > 0) - (y.flags.length > 0) || y.m.score - x.m.score);
}
function driveView(el, d) {
  const A = appsOf(d.id).filter(a => a.status !== 'withdrawn'), R = d.rounds || [];
  const DT = [['match', 'Matching students'], ['pipe', `Rounds · ${A.length}`], ['offer', d.type === 'hackathon' ? 'Results' : 'Offers & joining'], ['share', 'Share with company']];
  el.innerHTML = `<div class="vhead"><div><button class="link" data-tp="back">← All drives</button><h1>${esc(d.company)} ${typeTag(d.type)}</h1>
    <p class="mut">${esc(d.title || '')}${d.title ? ' · ' : ''}${esc(ctcTxt(d))}${d.location ? ' · ' + esc(d.location) : ''}${d.date ? ' · drive ' + dt(d.date) : ''}${d.deadline ? ' · apply by ' + dt(d.deadline) : ''}</p></div>
    <div class="acts">${canTP() ? `<button data-tp="editdrive">Edit</button><select data-tp-status aria-label="Status">${[['open', 'Open'], ['draft', 'Draft'], ['closed', 'Applications closed'], ['done', 'Completed']].map(([k, v]) => `<option value="${k}"${d.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select>` : ''}</div></div>
    ${form === 'drive' ? driveForm(d) : ''}
    <div class="tprounds">${R.map((r, i) => { const c = roundCounts(A, d, i); return `<div class="card"><span class="sm mut">Round ${i + 1}</span><b>${esc(r)}</b><span>${c.reached} reached · ${c.appeared} appeared</span><span><em class="ok">${c.qualified} qualified</em> · <em class="no">${c.failed + c.absent} not</em> · ${c.pending} pending</span></div>`; }).join('')}</div>
    ${tabs(DT, dtab, 'data-tpd')}${dtab === 'match' ? matchTab(d) : dtab === 'pipe' ? pipeTab(d) : dtab === 'offer' ? offerTab(d) : shareTab(d)}`;
}
const allBox = ids => `<input type="checkbox" data-tp-all aria-label="Tick all"${ids.length && ids.every(id => sel.has(id)) ? ' checked' : ''}>`;
const selBar = (n, acts) => `<div class="tpsel card"><b>${n} ticked</b>${acts}<button data-tp="selnone">Clear</button></div>`;
function matchTab(d) {
  const L = rows(d).filter(x => (F.cls === 'all' || x.s.classId === F.cls) && (F.show === 'all' || (F.show === 'ok' ? !x.flags.length : x.flags.length))), elig = L.filter(x => !x.flags.length).length;
  return `<div class="ctl card"><div><label for="tpCls">Class</label><select id="tpCls"><option value="all">All classes</option>${S.classes.map(c => `<option value="${c.id}"${F.cls === c.id ? ' selected' : ''}>${esc(className(c))}</option>`).join('')}</select></div>
    <div><label for="tpShow">Show</label><select id="tpShow">${[['all', 'Everyone'], ['ok', 'Eligible only'], ['flag', 'Flagged only']].map(([k, v]) => `<option value="${k}"${F.show === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    <p class="sm mut" style="align-self:end">${elig} eligible of ${L.length}. Ranked first to last by match: readiness, skills wanted and marks.</p></div>
    ${sel.size && canTP() ? selBar(sel.size, `<button class="pri" data-tp="nominate">Add to this drive</button><button data-tp="report">Student report</button>`) : sel.size ? selBar(sel.size, '<button data-tp="report">Student report</button>') : ''}
    <div class="scroll"><table class="staff tpt"><thead><tr><th>${allBox(L.map(x => x.s.id))}</th><th>#</th><th>Student</th><th class="n">Match</th><th class="n">Readiness</th><th class="n">Overall</th><th class="n">Backlogs</th><th class="n">Attend.</th><th>Skill gap</th><th>Eligibility</th><th>Applied</th></tr></thead><tbody>
    ${L.map((x, i) => `<tr class="${x.flags.length ? 'flag' : ''}"><td><input type="checkbox" data-tp-sel="${x.s.id}"${sel.has(x.s.id) ? ' checked' : ''} aria-label="Tick ${esc(x.s.name)}"></td><td>${i + 1}</td>
      <td><button class="link" data-tp="stud:${x.s.id}"><b>${esc(x.s.name)}</b></button><span class="sm mut" style="display:block">${esc(x.s.cls)}${x.s.roll ? ' · ' + esc(x.s.roll) : ''}</span></td>
      <td class="n"><b>${x.flags.length ? '—' : x.m.score}</b></td><td class="n">${x.s.ready ?? '—'}</td><td class="n">${pc(x.s.pct)}${x.s.src === 'marks' ? '<sup title="From marks entered; results not yet published">*</sup>' : ''}</td><td class="n">${x.s.backlogs || 0}</td><td class="n">${pc(x.s.att)}</td>
      <td class="sm">${x.m.need ? (x.m.missing.length ? esc(x.m.missing.join(', ')) : '<span class="ok">None</span>') : '—'}</td>
      <td>${x.flags.length ? `<span class="tpflag" title="${esc(x.flags.join('; '))}">⚑ ${esc(x.flags[0])}${x.flags.length > 1 ? ` +${x.flags.length - 1}` : ''}</span>` : pill('Eligible', 'tl')}</td>
      <td>${x.a && x.a.status !== 'withdrawn' ? pill(x.a.by === 'tp' ? 'Added by T&P' : 'Applied', 'wip') : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="sm mut">* Marks entered by teachers but results not yet published by the exam cell.</p>`;
}
function pipeTab(d) {
  const R = d.rounds || [], A = appsOf(d.id).filter(a => a.status !== 'withdrawn').map(a => ({ a, s: stu(a.sid), st: stage(a, d), fl: check(stu(a.sid), d, T.apps) }));
  if (!A.length) return empty('No one in this drive yet. Students apply from their Placements page, or tick students under Matching students and add them.');
  return `${sel.size && canTP() ? selBar(sel.size, `<label class="sm">Set</label><select data-tp-bulkr>${R.map((r, i) => `<option value="${i}">${esc(r)}</option>`).join('')}</select><select data-tp-bulkv><option value="pass">Qualified</option><option value="fail">Not qualified</option><option value="absent">Absent</option><option value="hold">On hold</option><option value="">Clear</option></select><button class="pri" data-tp="bulkset">Apply to ticked</button><button data-tp="report">Student report</button>`) : ''}
  <div class="scroll"><table class="staff tpt"><thead><tr><th>${allBox(A.map(x => x.s.id))}</th><th>Student</th>${R.map((r, i) => `<th>${i + 1}. ${esc(r)}</th>`).join('')}<th>Where they are</th>${d.type === 'hackathon' ? '<th>Team</th>' : ''}</tr></thead><tbody>
  ${A.map(({ a, s, st, fl }) => `<tr class="${fl.length ? 'flag' : ''}"><td><input type="checkbox" data-tp-sel="${s.id}"${sel.has(s.id) ? ' checked' : ''} aria-label="Tick ${esc(s.name)}"></td><td><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(s.cls || '')}</span>${fl.length ? `<span class="tpflag" title="${esc(fl.join('; '))}">⚑ ${esc(fl[0])}</span>` : ''}</td>
    ${R.map((r, i) => { const v = (a.r || {})[i] || '', reach = [...Array(i).keys()].every(j => (a.r || {})[j] === 'pass'); return `<td>${canTP() && reach ? `<select data-tp-r="${a.id}|${i}" aria-label="${esc(r)} for ${esc(s.name)}"><option value="">${reach ? 'Pending' : '—'}</option>${Object.entries(RES).map(([k, [t]]) => `<option value="${k}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>` : v ? pill(RES[v][0], RES[v][1]) : `<span class="sm mut">${reach ? 'Pending' : '—'}</span>`}${(a.sc || {})[i] !== undefined ? `<span class="sm mut"> ${esc(a.sc[i])}</span>` : ''}</td>`; }).join('')}
    <td>${pill(st.t, st.cls)}</td>${d.type === 'hackathon' ? `<td class="sm">${esc(a.team || '')}${a.members ? `<span class="mut" style="display:block">${esc(a.members)}</span>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>
  <p class="sm mut">A student moves to the next round only after being marked Qualified. Ticking several students lets you mark a whole round at once.</p>`;
}
function offerTab(d) {
  const A = appsOf(d.id).filter(a => a.status !== 'withdrawn'), ready = A.filter(a => stage(a, d).k === 'cleared' || isPlacedOffer(a));
  const docs = tpCfg().docs?.[d.type] || DEF_DOCS[d.type] || [];
  if (!ready.length) return empty(d.type === 'hackathon' ? 'Results can be recorded once teams clear every round.' : 'Students who clear every round appear here to record the offer.');
  return `<div class="scroll"><table class="staff tpt"><thead><tr><th>Student</th><th>${d.type === 'hackathon' ? 'Result' : 'Offer'}</th><th>${d.type === 'internship' ? 'Start date' : 'Joining'}</th><th>Documents (${docs.length})</th><th></th></tr></thead><tbody>
  ${ready.map(a => { const s = stu(a.sid), o = a.offer || {}, j = a.joining || {}, dd = a.docs || {}; return `<tr><td><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(s.cls || '')}</span></td>
    <td>${isPlacedOffer(a) ? `<b>${d.type === 'hackathon' ? esc(o.role || '') : d.type === 'internship' ? (o.ctc ? '₹' + esc(o.ctc) + '/month' : 'Internship') : esc(o.ctc) + ' LPA'}</b>${d.type !== 'hackathon' && o.role ? `<span class="sm mut" style="display:block">${esc(o.role)}</span>` : ''}${o.on ? `<span class="sm mut" style="display:block">${dt(o.on)}</span>` : ''}` : '<span class="sm mut">Not recorded</span>'}</td>
    <td>${d.type === 'hackathon' ? '—' : j.date ? `${dt(j.date)} ${pill((JOIN[j.status || 'awaited'] || JOIN.awaited)[0], (JOIN[j.status || 'awaited'] || JOIN.awaited)[1])}${j.by === 'student' ? '<span class="sm mut" style="display:block">updated by student</span>' : ''}` : '<span class="sm mut">Not set</span>'}</td>
    <td>${docs.map(n => { const x = dd[n]; return x ? `<span class="tpdoc ${x.ok === true ? 'ok' : x.ok === false ? 'no' : ''}"><button class="link" data-tp="file:${x.fid}">${esc(n)}</button>${canTP() && x.ok !== true ? ` <button class="link" data-tp="dok:${a.id}|${esc(n)}">✓</button>` : ''}${canTP() && x.ok !== false ? ` <button class="link" data-tp="dno:${a.id}|${esc(n)}">✕</button>` : ''}</span>` : `<span class="tpdoc miss">${esc(n)}</span>`; }).join('')}</td>
    <td>${canTP() ? `<button data-tp="offerform:${a.id}">${isPlacedOffer(a) ? 'Edit' : d.type === 'hackathon' ? 'Record result' : 'Record offer'}</button>` : ''}</td></tr>
    ${form === 'offer:' + a.id ? `<tr><td colspan="5">${offerForm(a, d)}</td></tr>` : ''}`; }).join('')}</tbody></table></div>
  <p class="sm mut">Students upload these documents from their Placements page after the offer. Tick ✓ when checked, ✕ to ask for it again.</p>`;
}
function offerForm(a, d) {
  const o = a.offer || {}, j = a.joining || {};
  return `<form class="fgrid" data-tp-offer="${a.id}">${d.type === 'hackathon' ? `<div><label>Result</label><select name="role">${PRIZES.map(p => `<option${o.role === p ? ' selected' : ''}>${p}</option>`).join('')}</select></div><div><label>Prize amount (₹)</label><input name="ctc" type="number" min="0" value="${esc(o.ctc ?? 0)}"></div>`
    : `<div><label>${d.type === 'internship' ? 'Stipend (₹ / month)' : 'CTC (LPA)'}</label><input name="ctc" type="number" min="0" step="0.01" required value="${esc(o.ctc ?? (d.type === 'internship' ? d.stipend : d.ctc) ?? '')}"></div><div><label>Role</label><input name="role" maxlength="80" value="${esc(o.role || d.title || '')}"></div>`}
    <div><label>Offer date</label><input name="on" type="date" value="${esc(o.on || today())}"></div>
    ${d.type === 'hackathon' ? '' : `<div><label>${d.type === 'internship' ? 'Start date' : 'Joining date'}</label><input name="jdate" type="date" value="${esc(j.date || '')}"></div><div><label>Joining status</label><select name="jstatus">${Object.entries(JOIN).map(([k, [t]]) => `<option value="${k}"${(j.status || 'awaited') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`}
    ${isPlacedOffer(a) ? '' : `<div class="wide"><label class="chk"><input type="checkbox" name="announce" checked> Celebrate it in everyone's Home spotlight</label></div>`}
    <div class="wide"><button class="pri">Save</button> <button type="button" data-tp="cancel">Cancel</button>${isPlacedOffer(a) ? ` <button type="button" data-tp="nooffer:${a.id}">Remove ${d.type === 'hackathon' ? 'result' : 'offer'}</button>` : ''}</div></form>`;
}
function shareTab(d) {
  const L = rows(d).filter(x => x.a && x.a.status !== 'withdrawn'), flagged = L.filter(x => x.flags.length), out = share.flagged ? L : L.filter(x => !x.flags.length);
  return `<div class="card"><h2>List for ${esc(d.company)}</h2><p class="mut">${L.length} in this drive: ${L.length - flagged.length} eligible, ${flagged.length} flagged. Flagged students are left out unless you include them; the reason goes with each one.</p>
    <label class="chk"><input type="checkbox" data-tp-shflag${share.flagged ? ' checked' : ''}> Include flagged students (marked ⚑ with the reason)</label>
    <div class="acts" style="margin-top:10px"><button class="pri" data-tp="shcsv">Download CSV for the company</button><button data-tp="shprint">Print / PDF</button>${canTP() ? '<button data-tp="shmark">Mark these as shared</button>' : ''}</div></div>
    <div class="scroll"><table class="staff tpt"><thead><tr><th>#</th><th>Student</th><th>Class</th><th class="n">Overall</th><th class="n">Backlogs</th><th class="n">10th</th><th class="n">12th</th><th>Skills</th><th>Flag</th></tr></thead><tbody>
    ${out.map((x, i) => `<tr class="${x.flags.length ? 'flag' : ''}"><td>${i + 1}</td><td><b>${esc(x.s.name)}</b><span class="sm mut" style="display:block">${esc(x.s.prof.email || x.s.email || '')}</span></td><td>${esc(x.s.cls)}</td><td class="n">${pc(x.s.pct)}</td><td class="n">${x.s.backlogs || 0}</td><td class="n">${esc(x.s.prof.tenth ?? '—')}</td><td class="n">${esc(x.s.prof.twelfth ?? '—')}</td><td class="sm">${esc(skillsOf(x.s.prof.skills).join(', '))}</td><td>${x.flags.length ? `<span class="tpflag">⚑ ${esc(x.flags.join('; '))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
const shareRows = d => { const L = rows(d).filter(x => x.a && x.a.status !== 'withdrawn' && (share.flagged || !x.flags.length)); return L; };

/* ---------------- Students ---------------- */
function studentsTab() {
  const L = T.roster.filter(s => (F.cls === 'all' || s.classId === F.cls) && (!F.q || [s.name, s.roll, s.prn].join(' ').toLowerCase().includes(F.q.toLowerCase()))).sort((a, b) => (b.ready ?? -1) - (a.ready ?? -1));
  if (task && task.startsWith('stud:')) return studentCard(stu(task.slice(5)));
  return `<div class="ctl card"><div><label for="tpCls">Class</label><select id="tpCls"><option value="all">All classes</option>${S.classes.map(c => `<option value="${c.id}"${F.cls === c.id ? ' selected' : ''}>${esc(className(c))}</option>`).join('')}</select></div><div><label for="tpQ">Search</label><input id="tpQ" value="${esc(F.q)}" placeholder="Name or roll"></div></div>
  ${sel.size ? selBar(sel.size, '<button class="pri" data-tp="report">Student report</button><button data-tp="repcsv">Download CSV</button>') : ''}
  <div class="scroll"><table class="staff tpt"><thead><tr><th>${allBox(L.map(x => x.id))}</th><th>Student</th><th class="n">Readiness</th><th class="n">Overall</th><th class="n">Backlogs</th><th class="n">Attend.</th><th class="n">Assessments</th><th class="n">Profile</th><th>Applications</th><th>Status</th></tr></thead><tbody>
  ${L.map(s => { const A = T.apps.filter(a => a.sid === s.id && a.status !== 'withdrawn'); return `<tr><td><input type="checkbox" data-tp-sel="${s.id}"${sel.has(s.id) ? ' checked' : ''} aria-label="Tick ${esc(s.name)}"></td><td><button class="link" data-tp="stud:${s.id}"><b>${esc(s.name)}</b></button><span class="sm mut" style="display:block">${esc(s.cls)}${s.roll ? ' · ' + esc(s.roll) : ''}</span></td>
    <td class="n">${s.ready === null ? '—' : `<b class="${s.ready >= 70 ? 'ok' : s.ready < 50 ? 'no' : ''}">${s.ready}</b>`}</td><td class="n">${pc(s.pct)}</td><td class="n">${s.backlogs || 0}</td><td class="n">${pc(s.att)}</td><td class="n">${s.assess === null ? '—' : s.assess + '% · ' + s.assessN}</td><td class="n">${s.profile}%</td>
    <td>${A.length}</td><td>${s.optOut ? pill('Opted out') : s.placed ? pill(`Placed · ${s.bestCtc} LPA`, 'tl') : s.offers ? pill('Internship / prize', 'wip') : ''}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="sm mut">Readiness = academics 35 + T&P assessments 30 + attendance 15 + profile 20, counting only the parts that exist.</p>`;
}
function studentCard(s) {
  const A = T.apps.filter(a => a.sid === s.id), tasks = Object.entries((s.marks || {}).tasks || {});
  return `<div class="card"><button class="link" data-tp="studback">← All students</button><div class="tphero">${ring(s.ready, 'Readiness')}<div><h2>${esc(s.name)}</h2><p class="mut">${esc(s.cls)}${s.roll ? ' · Roll ' + esc(s.roll) : ''}${s.prof.email || s.email ? ' · ' + esc(s.prof.email || s.email) : ''}</p>
    <p>${s.readyParts.map(([n, v, w]) => `<span class="tag">${n} ${v}${n === 'Profile' ? '%' : n === 'Assessments' || n === 'Academics' || n === 'Attendance' ? '%' : ''} · weight ${w}</span>`).join(' ')}</p>
    ${s.weak.length ? `<p class="sm no">Weak subjects: ${esc(s.weak.join(', '))}</p>` : ''}${s.profMissing.length ? `<p class="sm mut">Profile missing: ${esc(s.profMissing.join(', '))}</p>` : ''}</div></div>
    <div class="cards2"><div><h3>Profile</h3><dl class="tpdl"><dt>Skills</dt><dd>${esc(skillsOf(s.prof.skills).join(', ') || '—')}</dd><dt>10th / 12th</dt><dd>${esc(s.prof.tenth ?? '—')}% / ${esc(s.prof.twelfth ?? '—')}%</dd><dt>Links</dt><dd>${[s.prof.linkedin, s.prof.github, s.prof.portfolio].filter(Boolean).map(u => `<a href="${esc(/^https?:/.test(u) ? u : 'https://' + u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, '').slice(0, 40))}</a>`).join('<br>') || '—'}</dd>
      <dt>Resume</dt><dd>${s.prof.resume ? `<button class="link" data-tp="file:${s.prof.resume}">Open resume</button>` : s.prof.resumeLink ? `<a href="${esc(safeUrl(s.prof.resumeLink))}" target="_blank" rel="noopener">Open link</a>` : '—'}</dd>${s.optOut ? `<dt>Opted out</dt><dd>${esc(s.optOut)}</dd>` : ''}</dl></div>
      <div><h3>Assessments</h3>${tasks.length ? `<table class="staff"><tbody>${tasks.sort((a, b) => String(b[1].date).localeCompare(String(a[1].date))).map(([, t]) => `<tr><td>${esc(t.title)}<span class="sm mut" style="display:block">${esc(t.kind || '')} · ${dt(t.date)}</span></td><td class="n">${esc(t.score)} / ${esc(t.max)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">No assessment marks yet.</p>'}</div></div>
    <h3>Applications</h3>${A.length ? `<table class="staff"><tbody>${A.map(a => { const d = byId(a.driveId) || {}, st = stage(a, d); return `<tr><td><button class="link" data-tp="open:${a.driveId}">${esc(d.company || '—')}</button><span class="sm mut" style="display:block">${esc(d.title || '')} · ${esc((TYPES[d.type] || [''])[0])}</span></td><td>${pill(st.t, st.cls)}</td></tr>`; }).join('')}</tbody></table>` : '<p class="mut">None yet.</p>'}
    <div class="acts"><button data-tp="report1:${s.id}">Print student report</button></div></div>`;
}

/* ---------------- Assessments ---------------- */
function assessTab() {
  const t = task && !task.startsWith('stud:') && T.tasks.find(x => x.id === task);
  if (t) return taskSheet(t);
  return `${form === 'task' ? taskForm() : ''}${T.tasks.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Assessment</th><th>Type</th><th>Date</th><th>Classes</th><th class="n">Marked</th><th class="n">Average</th><th></th></tr></thead><tbody>
    ${T.tasks.map(t => { const v = Object.values(t.marks || {}).filter(x => x !== '' && x !== 'AB'), avg = v.length ? Math.round(v.reduce((a, b) => a + +b, 0) / v.length / t.max * 100) : null; return `<tr><td><b>${esc(t.title)}</b>${t.driveId && byId(t.driveId) ? `<span class="sm mut" style="display:block">For ${esc(byId(t.driveId).company)}</span>` : ''}</td><td>${esc(t.kind)}</td><td>${dt(t.date)}</td><td class="sm">${esc((t.classIds || []).map(id => className(S.classes.find(c => c.id === id))).join(', '))}</td><td class="n">${v.length}</td><td class="n">${avg === null ? '—' : avg + '%'}</td><td><button data-tp="task:${t.id}">${canTP() || isTeacher(S.me) ? 'Enter marks' : 'Open'}</button></td></tr>`; }).join('')}</tbody></table></div>`
    : empty('No assessments yet. Add aptitude tests, coding rounds, group discussions or mock interviews, and give marks to each student.', canTP() ? '<button class="pri" data-tp="newtask">+ New assessment</button>' : '')}`;
}
function taskForm() {
  return `<form id="tpTask" class="card fgrid"><h2 class="wide">New assessment</h2><div><label>Title</label><input name="title" required maxlength="80" placeholder="e.g. Aptitude mock test 1"></div>
    <div><label>Type</label><select name="kind">${TASK_KINDS.map(k => `<option>${k}</option>`).join('')}</select></div><div><label>Out of</label><input name="max" type="number" min="1" max="1000" value="100" required></div><div><label>Date</label><input name="date" type="date" value="${today()}" required></div>
    <div><label>Linked drive (optional)</label><select name="driveId"><option value="">—</option>${T.drives.map(d => `<option value="${d.id}">${esc(d.company)} · ${esc(d.title || '')}</option>`).join('')}</select></div>
    <div class="wide"><label>Classes</label><div class="chks">${S.classes.map(c => `<label class="chk"><input type="checkbox" name="cls" value="${c.id}"> ${esc(className(c))}</label>`).join('')}</div></div>
    <div class="wide"><button class="pri">Create and enter marks</button> <button type="button" data-tp="cancel">Cancel</button></div></form>`;
}
function taskSheet(t) {
  const L = T.roster.filter(s => (t.classIds || []).includes(s.classId)).sort((a, b) => a.cls.localeCompare(b.cls) || String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true }));
  const edit = canTP() || isTeacher(S.me);
  return `<div class="card"><button class="link" data-tp="taskback">← All assessments</button><h2>${esc(t.title)}</h2><p class="mut">${esc(t.kind)} · out of ${t.max} · ${dt(t.date)}. Marks go to each student's readiness and their own Placements page.</p>
    <form data-tp-marks="${t.id}"><div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Class</th><th class="n">Marks</th><th>Remark</th></tr></thead><tbody>
    ${L.map(s => `<tr><td><b>${esc(s.name)}</b>${s.roll ? `<span class="sm mut"> · ${esc(s.roll)}</span>` : ''}</td><td class="sm">${esc(s.cls)}</td><td class="n"><input name="m_${s.id}" value="${esc((t.marks || {})[s.id] ?? '')}" inputmode="decimal" style="width:80px" aria-label="Marks for ${esc(s.name)}" ${edit ? '' : 'disabled'} placeholder="AB = absent"></td><td><input name="r_${s.id}" value="${esc((t.rem || {})[s.id] || '')}" maxlength="120" ${edit ? '' : 'disabled'} aria-label="Remark for ${esc(s.name)}"></td></tr>`).join('')}</tbody></table></div>
    ${edit ? '<div class="acts" style="margin-top:10px"><button class="pri">Save marks</button></div>' : ''}</form></div>`;
}

/* ---------------- Offers & joining (all drives) ---------------- */
function offersTab() {
  const L = T.apps.filter(isPlacedOffer).map(a => ({ a, d: byId(a.driveId) || {}, s: stu(a.sid) })).filter(x => x.d.type !== 'hackathon')
    .sort((x, y) => String((x.a.joining || {}).date || '9999').localeCompare(String((y.a.joining || {}).date || '9999')));
  if (!L.length) return empty('No offers yet. Offers recorded in any drive show here by joining date.');
  const t0 = today();
  return `<div class="scroll"><table class="staff tpt"><thead><tr><th>Joining date</th><th>Student</th><th>Company</th><th>Offer</th><th>Status</th><th>Documents</th><th></th></tr></thead><tbody>
  ${L.map(({ a, d, s }) => { const j = a.joining || {}, docs = tpCfg().docs?.[d.type] || DEF_DOCS[d.type] || [], up = docs.filter(n => (a.docs || {})[n]).length, ok = docs.filter(n => ((a.docs || {})[n] || {}).ok === true).length, late = j.date && j.date < t0 && (j.status || 'awaited') === 'awaited';
    return `<tr class="${late ? 'flag' : ''}"><td><b>${j.date ? dt(j.date) : '—'}</b>${late ? '<span class="sm no" style="display:block">Date passed, no update</span>' : ''}</td><td>${esc(s.name)}<span class="sm mut" style="display:block">${esc(s.cls || '')}</span></td><td>${esc(d.company)}<span class="sm mut" style="display:block">${esc((TYPES[d.type] || [''])[0])}</span></td>
    <td>${d.type === 'internship' ? '₹' + esc(a.offer.ctc) + '/mo' : esc(a.offer.ctc) + ' LPA'}</td><td>${pill((JOIN[j.status || 'awaited'] || JOIN.awaited)[0], (JOIN[j.status || 'awaited'] || JOIN.awaited)[1])}${j.by === 'student' ? '<span class="sm mut" style="display:block">by student</span>' : ''}</td>
    <td>${up}/${docs.length} uploaded · ${ok} verified</td><td><button data-tp="open:${d.id}" data-dt="offer">Open</button></td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------------- Reports ---------------- */
function companyRows() {
  const by = {}; for (const d of T.drives) (by[d.company] = by[d.company] || []).push(d);
  return Object.entries(by).map(([co, ds]) => {
    const A = T.apps.filter(a => ds.some(d => d.id === a.driveId) && a.status !== 'withdrawn'), off = A.filter(isPlacedOffer), ctc = off.map(a => +a.offer.ctc || 0).filter(Boolean);
    const flagged = A.filter(a => check(stu(a.sid), ds.find(d => d.id === a.driveId), T.apps).length).length;
    const rr0 = ds.map(d => (d.rounds || []).map((r, i) => { const c = roundCounts(A.filter(a => a.driveId === d.id), d, i); return `${r}: ${c.appeared} appeared, ${c.qualified} qualified, ${c.pending} pending`; }).join('; ')).join(' | ');
    return { co, n: ds.length, types: [...new Set(ds.map(d => (TYPES[d.type] || [''])[0]))].join(', '), applied: A.length, eligible: A.length - flagged, flagged, shared: A.filter(a => a.shared).length, offers: off.length, joined: A.filter(a => (a.joining || {}).status === 'joined').length, hi: ctc.length ? Math.max(...ctc) : '', avg: ctc.length ? Math.round(ctc.reduce((a, b) => a + b, 0) / ctc.length * 10) / 10 : '', rounds: rr0 };
  }).sort((a, b) => b.applied - a.applied);
}
function reportsTab() {
  const R = companyRows();
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>Company-wise</h2><div class="acts"><button data-tp="rcsv:co">CSV</button><button data-tp="rprint:co">Print</button></div></div>
    <div class="scroll"><table class="staff"><thead><tr><th>Company</th><th>Openings</th><th class="n">Applied</th><th class="n">Eligible</th><th class="n">Flagged</th><th class="n">Shared</th><th class="n">Offers</th><th class="n">Joined</th><th class="n">Highest</th><th class="n">Average</th></tr></thead><tbody>
    ${R.map(r => `<tr><td><b>${esc(r.co)}</b><span class="sm mut" style="display:block">${esc(r.types)}</span></td><td>${r.n}</td><td class="n">${r.applied}</td><td class="n">${r.eligible}</td><td class="n">${r.flagged}</td><td class="n">${r.shared}</td><td class="n">${r.offers}</td><td class="n">${r.joined}</td><td class="n">${r.hi}</td><td class="n">${r.avg}</td></tr>`).join('') || '<tr><td colspan="10" class="mut">No drives yet.</td></tr>'}</tbody></table></div></div>
  <div class="card"><div class="row" style="justify-content:space-between"><h2>Round-wise, by company</h2><div class="acts"><button data-tp="rcsv:round">CSV</button><button data-tp="rprint:round">Print</button></div></div>
    ${T.drives.map(d => { const A = appsOf(d.id).filter(a => a.status !== 'withdrawn'); return `<h3>${esc(d.company)} <span class="sm mut">${esc(d.title || '')}</span></h3><div class="scroll"><table class="staff"><thead><tr><th>Round</th><th class="n">Reached</th><th class="n">Appeared</th><th class="n">Qualified</th><th class="n">Not qualified</th><th class="n">Absent</th><th class="n">On hold</th><th class="n">Pending</th></tr></thead><tbody>${(d.rounds || []).map((r, i) => { const c = roundCounts(A, d, i); return `<tr><td>${i + 1}. ${esc(r)}</td><td class="n">${c.reached}</td><td class="n">${c.appeared}</td><td class="n">${c.qualified}</td><td class="n">${c.failed}</td><td class="n">${c.absent}</td><td class="n">${c.hold}</td><td class="n">${c.pending}</td></tr>`; }).join('')}</tbody></table></div>`; }).join('') || '<p class="mut">No drives yet.</p>'}</div>
  <div class="card"><div class="row" style="justify-content:space-between"><h2>Student-wise</h2><div class="acts"><button data-tp="rcsv:stu">CSV</button><button data-tp="rprint:stu">Print</button></div></div><p class="sm mut">Tick students on the Students tab for a detailed report on each.</p>
    <div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Class</th><th class="n">Readiness</th><th class="n">Overall</th><th class="n">Applied</th><th class="n">Rounds cleared</th><th class="n">Offers</th><th class="n">Best CTC</th><th>Status</th></tr></thead><tbody>
    ${stuRows().map(r => `<tr><td>${esc(r[0])}</td><td class="sm">${esc(r[1])}</td><td class="n">${r[2]}</td><td class="n">${r[3]}</td><td class="n">${r[4]}</td><td class="n">${r[5]}</td><td class="n">${r[6]}</td><td class="n">${r[7]}</td><td>${esc(r[8])}</td></tr>`).join('')}</tbody></table></div></div>`;
}
const stuRows = () => T.roster.map(s => { const A = T.apps.filter(a => a.sid === s.id && a.status !== 'withdrawn'); const cleared = A.reduce((n, a) => n + Object.values(a.r || {}).filter(v => v === 'pass').length, 0);
  return [s.name, s.cls, s.ready ?? '—', pc(s.pct), A.length, cleared, s.offers, s.bestCtc || '', s.optOut ? 'Opted out' : s.placed ? 'Placed' : 'Not placed yet']; });
function reportFor(kind) {
  if (kind === 'co') return [['Company', 'Openings', 'Types', 'Applied', 'Eligible', 'Flagged', 'Shared', 'Offers', 'Joined', 'Highest CTC', 'Average CTC', 'Rounds'], ...companyRows().map(r => [r.co, r.n, r.types, r.applied, r.eligible, r.flagged, r.shared, r.offers, r.joined, r.hi, r.avg, r.rounds])];
  if (kind === 'round') return [['Company', 'Opening', 'Round', 'Reached', 'Appeared', 'Qualified', 'Not qualified', 'Absent', 'On hold', 'Pending'], ...T.drives.flatMap(d => (d.rounds || []).map((r, i) => { const c = roundCounts(appsOf(d.id).filter(a => a.status !== 'withdrawn'), d, i); return [d.company, d.title || '', `${i + 1}. ${r}`, c.reached, c.appeared, c.qualified, c.failed, c.absent, c.hold, c.pending]; }))];
  return [['Student', 'Class', 'Readiness', 'Overall', 'Applied', 'Rounds cleared', 'Offers', 'Best CTC (LPA)', 'Status'], ...stuRows()];
}
const tableHtml = rows => `<table><thead><tr>${rows[0].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function studentReport(ids) {
  const html = ids.map(stu).map(s => { const A = T.apps.filter(a => a.sid === s.id), tk = Object.values((s.marks || {}).tasks || {});
    return `<section style="page-break-after:always"><h2>${esc(s.name)}</h2><div class="grid"><div>Class: <b>${esc(s.cls)}</b></div><div>Roll / PRN: <b>${esc(s.roll || '')} ${esc(s.prn || '')}</b></div><div>Readiness: <b>${s.ready ?? '—'}</b> / 100</div><div>Overall: <b>${pc(s.pct)}</b> · backlogs <b>${s.backlogs || 0}</b></div><div>Attendance: <b>${pc(s.att)}</b></div><div>Assessments: <b>${s.assess === null ? '—' : s.assess + '%'}</b> (${s.assessN})</div><div>10th / 12th: <b>${esc(s.prof.tenth ?? '—')}% / ${esc(s.prof.twelfth ?? '—')}%</b></div><div>Skills: <b>${esc(skillsOf(s.prof.skills).join(', ') || '—')}</b></div></div>
    <h3>Assessments</h3>${tk.length ? tableHtml([['Assessment', 'Type', 'Date', 'Marks'], ...tk.map(t => [t.title, t.kind, t.date, `${t.score} / ${t.max}`])]) : '<p class="muted">None.</p>'}
    <h3>Applications and rounds</h3>${A.length ? tableHtml([['Company', 'Opening', 'Rounds', 'Status', 'Offer'], ...A.map(a => { const d = byId(a.driveId) || {}; return [d.company, d.title || '', (d.rounds || []).map((r, i) => `${r}: ${(RES[(a.r || {})[i]] || ['—'])[0]}`).join('; '), stage(a, d).t, isPlacedOffer(a) ? (d.type === 'internship' ? '₹' + a.offer.ctc + '/month' : d.type === 'hackathon' ? a.offer.role : a.offer.ctc + ' LPA') + ((a.joining || {}).date ? ', joining ' + a.joining.date : '') : '']; })]) : '<p class="muted">None.</p>'}</section>`; }).join('');
  printDoc('Student placement report', html);
}

/* ---------------- Settings ---------------- */
function cfgTab() {
  const c = tpCfg();
  return `<form id="tpCfg" class="card fgrid"><h2 class="wide">Placement policy</h2>
    <div class="wide"><label class="chk"><input type="checkbox" name="oneOffer"${c.oneOffer ? ' checked' : ''}> One job offer per student: flag students who are already placed</label></div>
    <div><label>Dream offer: allow when CTC is at least … × the current offer</label><input name="dream" type="number" min="1" max="5" step="0.1" value="${esc(c.dream)}"></div>
    ${Object.keys(TYPES).map(t => `<div class="wide"><label>Documents after an offer · ${TYPES[t][1]} (one per line)</label><textarea name="docs_${t}" rows="3">${esc((c.docs?.[t] || DEF_DOCS[t]).join('\n'))}</textarea></div>`).join('')}
    <div class="wide"><button class="pri">Save</button></div></form>`;
}

/* ---------------- Student: Placements ---------------- */
function studentView(el) {
  if (!M) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
  const me = M.me, A = Object.fromEntries(M.apps.map(a => [a.driveId, a]));
  const opn = M.drives.filter(d => d.status === 'open' && !(A[d.id] && A[d.id].status !== 'withdrawn')).map(d => ({ d, f: check(me, d, M.apps), m: match(me, d) })).sort((x, y) => (x.f.length > 0) - (y.f.length > 0) || y.m.score - x.m.score);
  const ST = [['home', 'Overview'], ['open', `Opportunities${opn.filter(x => !x.f.length).length ? ' · ' + opn.filter(x => !x.f.length).length : ''}`], ['apps', 'My applications'], ['prof', 'My placement profile'], ['marks', 'Assessments']];
  el.innerHTML = `<div class="vhead"><div><h1>Placements</h1><p class="mut">Jobs, internships and hackathons from your T&P cell.</p></div></div>${tabs(ST, mtab, 'data-mpt')}
    ${mtab === 'home' ? myHome(me, opn) : mtab === 'open' ? myOpen(me, opn) : mtab === 'apps' ? myApps(me) : mtab === 'prof' ? myProf(me) : myMarks(me)}`;
}
function myHome(me, opn) {
  const next = [...me.profMissing.map(m => `Add to your profile: ${m}`), ...(me.weak.length ? [`Improve: ${me.weak.slice(0, 3).join(', ')}`] : []), ...(me.att !== null && me.att < 75 ? [`Attendance is ${me.att}%; most companies ask for 75%`] : [])];
  return `<div class="card tphero">${ring(me.ready, 'Readiness', 96)}<div><h2>${me.ready === null ? 'Let us get you ready' : me.ready >= 75 ? 'You are placement ready' : me.ready >= 50 ? 'Getting there' : 'Needs work'}</h2>
    <p>${me.readyParts.map(([n, v]) => `<span class="tag">${n} ${v}%</span>`).join(' ')}</p>${me.placed ? `<p class="ok"><b>Placed: ${me.bestCtc} LPA.</b> Congratulations!</p>` : ''}</div></div>
    <div class="cards2"><div class="card"><h3>Next steps</h3>${next.length ? `<ul>${next.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p class="ok">Your profile is complete.</p>'}<button data-mpt="prof">Update my profile</button></div>
    <div class="card"><h3>Open for you</h3>${opn.filter(x => !x.f.length).slice(0, 4).map(x => `<p><b>${esc(x.d.company)}</b> · ${esc(x.d.title || '')} <span class="tag tl">${x.m.score}% match</span></p>`).join('') || '<p class="mut">Nothing open that you qualify for right now.</p>'}<button data-mpt="open">See all opportunities</button></div></div>`;
}
function myOpen(me, opn) {
  if (!opn.length) return empty('No open drives right now. New ones appear here as soon as the T&P cell posts them.');
  return `<div class="tpdr">${opn.map(({ d, f, m }) => `<div class="card tpd ${f.length ? 'flag' : ''}"><span class="row" style="justify-content:space-between">${typeTag(d.type)}${f.length ? pill('Not eligible', 'cl') : pill(m.score + '% match', 'tl')}</span>
    <b>${esc(d.company)}</b><span>${esc(d.title || '')}</span><span class="sm mut">${esc(ctcTxt(d))}${d.location ? ' · ' + esc(d.location) : ''}${d.deadline ? ' · apply by ' + dt(d.deadline) : ''}</span>
    ${d.desc ? `<p class="sm">${esc(d.desc.slice(0, 260))}${d.desc.length > 260 ? '…' : ''}</p>` : ''}${(d.rounds || []).length ? `<p class="sm mut">Rounds: ${esc(d.rounds.join(' → '))}</p>` : ''}
    ${f.length ? `<p class="sm no">Why not: ${esc(f.join('; '))}</p>` : m.missing.length ? `<p class="sm">Skills to add: ${esc(m.missing.join(', '))}</p>` : ''}
    ${!f.length ? (mform === 'apply:' + d.id ? applyForm(d) : `<button class="pri" data-mp="apply:${d.id}">${d.type === 'hackathon' ? 'Register' : 'Apply'}</button>`) : ''}</div>`).join('')}</div>`;
}
function applyForm(d) {
  return `<form data-mp-apply="${d.id}" class="fgrid">${d.type === 'hackathon' ? '<div><label>Team name</label><input name="team" maxlength="60" required></div><div class="wide"><label>Team members (names, classes)</label><input name="members" maxlength="300"></div>' : ''}
    <div class="wide"><label class="chk"><input type="checkbox" required> My profile and documents are correct, and I will attend every round.</label></div><div class="wide"><button class="pri">Confirm</button> <button type="button" data-mp="cancel">Cancel</button></div></form>`;
}
function myApps(me) {
  const L = M.apps.filter(a => a.status !== 'withdrawn');
  if (!L.length) return empty('You have not applied anywhere yet.', '<button class="pri" data-mpt="open">See opportunities</button>');
  return L.map(a => { const d = M.drives.find(x => x.id === a.driveId) || { company: '(closed)', rounds: [] }, st = stage(a, d), R = d.rounds || [], docs = tpCfg().docs?.[d.type] || DEF_DOCS[d.type] || [], j = a.joining || {};
    return `<div class="card"><div class="row" style="justify-content:space-between"><div><b>${esc(d.company)}</b> ${typeTag(d.type)}<span class="sm mut" style="display:block">${esc([d.title, ctcTxt(d)].filter(Boolean).join(' · '))}</span></div>${pill(st.t, st.cls)}</div>
      <ol class="tptrack">${R.map((r, i) => { const v = (a.r || {})[i]; return `<li class="${v === 'pass' ? 'ok' : v === 'fail' || v === 'absent' ? 'no' : st.at === i ? 'now' : ''}"><span>${esc(r)}</span><small>${v ? RES[v][0] : st.at === i ? 'Next' : ''}</small></li>`; }).join('')}<li class="${isPlacedOffer(a) ? 'ok' : ''}"><span>${d.type === 'hackathon' ? 'Result' : 'Offer'}</span><small>${isPlacedOffer(a) ? (d.type === 'hackathon' ? esc(a.offer.role) : d.type === 'internship' ? '₹' + esc(a.offer.ctc) + '/mo' : esc(a.offer.ctc) + ' LPA') : ''}</small></li></ol>
      ${a.team ? `<p class="sm">Team: <b>${esc(a.team)}</b> ${esc(a.members || '')}</p>` : ''}
      ${isPlacedOffer(a) ? `${d.type === 'hackathon' ? '' : `<form class="fgrid" data-mp-join="${a.id}"><div><label>${d.type === 'internship' ? 'Start date' : 'Joining date'}</label><input name="date" type="date" value="${esc(j.date || '')}"></div><div><label>Status</label><select name="status">${Object.entries(JOIN).map(([k, [t]]) => `<option value="${k}"${(j.status || 'awaited') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div><div style="align-self:end"><button>Update T&P cell</button></div></form>`}
        <h4>Documents</h4><ul class="tpup">${docs.map(n => { const x = (a.docs || {})[n]; return `<li><span>${esc(n)}</span>${x ? `${x.ok === true ? pill('Verified', 'tl') : x.ok === false ? pill('Upload again', 'cl') : pill('Uploaded', 'wip')} <button class="link" data-mp="file:${x.fid}">View</button>` : ''}${!x || x.ok === false ? `<label class="btn up">Upload<input type="file" accept="image/*,application/pdf" data-mp-doc="${a.id}|${esc(n)}" hidden></label>` : ''}</li>`; }).join('')}</ul>` : ''}
      ${st.k === 'in' && !Object.keys(a.r || {}).length && !a.shared ? `<button data-mp="withdraw:${a.id}">Withdraw</button>` : ''}</div>`; }).join('');
}
function myProf(me) {
  const p = me.prof || {}, sc = profileScore({ ...p, phone: p.phone || me.phone });
  return `<form id="mpProf" class="card fgrid"><h2 class="wide">My placement profile <span class="tag ${sc.pct === 100 ? 'tl' : 'wip'}">${sc.pct}% complete</span></h2>
    <div class="wide"><label>Skills (comma separated)</label><input name="skills" maxlength="400" value="${esc(skillsOf(p.skills).join(', '))}" placeholder="e.g. Excel, Python, Communication, Tally"></div>
    <div><label>10th %</label><input name="tenth" type="number" min="0" max="100" step="0.01" value="${esc(p.tenth ?? '')}"></div><div><label>12th / diploma %</label><input name="twelfth" type="number" min="0" max="100" step="0.01" value="${esc(p.twelfth ?? '')}"></div>
    <div><label>Phone</label><input name="phone" type="tel" maxlength="15" value="${esc(p.phone || me.phone || '')}"></div><div><label>Email for companies</label><input name="email" type="email" maxlength="80" value="${esc(p.email || me.email || '')}"></div>
    <div><label>LinkedIn</label><input name="linkedin" maxlength="120" value="${esc(p.linkedin || '')}"></div><div><label>GitHub / portfolio</label><input name="github" maxlength="120" value="${esc(p.github || '')}"></div>
    <div><label>Preferred locations</label><input name="locs" maxlength="120" value="${esc(p.locs || '')}"></div><div><label>Roles I want</label><input name="roles" maxlength="120" value="${esc(p.roles || '')}"></div>
    <div class="wide"><label>Resume</label><div class="row">${p.resume ? `<button type="button" class="link" data-mp="file:${p.resume}">Open my resume</button>` : '<span class="sm mut">Not uploaded</span>'}<label class="btn up">${p.resume ? 'Replace' : 'Upload'} (PDF or photo)<input type="file" accept="application/pdf,image/*" id="mpResume" hidden></label></div></div>
    <div class="wide"><label>Not looking for a job?</label><select name="optOut"><option value="">I want placement support</option>${['Higher studies', 'Own business', 'Family business', 'Government exams', 'Other'].map(o => `<option${p.optOut === o ? ' selected' : ''}>${o}</option>`).join('')}</select></div>
    <div class="wide"><button class="pri">Save profile</button></div></form>`;
}
function myMarks(me) {
  const t = Object.values((me.marks || {}).tasks || {}).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return t.length ? `<div class="card"><h2>My T&P assessments</h2><table class="staff"><thead><tr><th>Assessment</th><th>Type</th><th>Date</th><th class="n">Marks</th><th>Remark</th></tr></thead><tbody>${t.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.kind)}</td><td>${dt(x.date)}</td><td class="n"><b>${esc(x.score)}</b> / ${esc(x.max)}</td><td class="sm">${esc(x.rem || '')}</td></tr>`).join('')}</tbody></table>
    ${Object.keys(me.byKind).length ? `<p>${Object.entries(me.byKind).map(([k, v]) => `<span class="tag">${esc(k)} ${v}%</span>`).join(' ')}</p>` : ''}</div>` : empty('No assessment marks yet. Aptitude tests, mock interviews and group discussions from the T&P cell show here.');
}

/* ---------------- Events ---------------- */
async function saveFile(file, sid, label) {
  const f = await prepare(file); const r = await addDoc(C('tpfiles'), { sid, label, name: f.name, type: f.type, size: f.size, data: f.data, by: S.uid, at: Date.now() }); return r.id;
}
async function openFile(id) { try { const s = await getDoc(D('tpfiles', id)); if (s.exists()) openData(s.data().data, s.data().name); else toast('That file is no longer there.', true); } catch (x) { toast(errMsg(x), true); } }
const nums = (f, k) => f[k] && f[k].value !== '' ? +f[k].value : '';

document.addEventListener('click', async e => {
  if (S.view !== 'placement' && S.view !== 'myplace') return;
  const t = e.target.closest('[data-tpt]'); if (t) { tab = t.dataset.tpt; open = ''; form = ''; task = ''; sel.clear(); rr(); return; }
  const td = e.target.closest('[data-tpd]'); if (td) { dtab = td.dataset.tpd; form = ''; sel.clear(); rr(); return; }
  const mt = e.target.closest('[data-mpt]'); if (mt) { mtab = mt.dataset.mpt; mform = ''; rr(); return; }
  const mb = e.target.closest('[data-mp]');
  if (mb) {
    const [a, id] = mb.dataset.mp.split(/:(.*)/s);
    if (a === 'apply') { mform = 'apply:' + id; rr(); }
    if (a === 'cancel') { mform = ''; rr(); }
    if (a === 'file') openFile(id);
    if (a === 'withdraw' && confirm2(mb, 'Tap again to withdraw')) { try { await deleteDoc(D('tpapps', id)); M.apps = M.apps.filter(x => x.id !== id); toast('Withdrawn.'); rr(); } catch (x) { toast(errMsg(x), true); } }
    return;
  }
  const b = e.target.closest('[data-tp]'); if (!b) return;
  const [a, arg] = b.dataset.tp.split(/:(.*)/s);
  try {
    if (a === 'reload') { T = null; rr(); }
    if (a === 'newdrive') { form = 'drive'; tab = 'drives'; rr(); }
    if (a === 'newtask') { form = 'task'; rr(); }
    if (a === 'cancel') { form = ''; rr(); }
    if (a === 'open') { open = arg; dtab = b.dataset.dt || 'match'; form = ''; sel.clear(); rr(); window.scrollTo(0, 0); }
    if (a === 'back') { open = ''; form = ''; sel.clear(); rr(); }
    if (a === 'editdrive') { form = form === 'drive' ? '' : 'drive'; rr(); }
    if (a === 'selnone') { sel.clear(); rr(); }
    if (a === 'stud') { open = ''; tab = 'students'; task = 'stud:' + arg; rr(); window.scrollTo(0, 0); }
    if (a === 'studback') { task = ''; rr(); }
    if (a === 'task') { task = arg; rr(); }
    if (a === 'taskback') { task = ''; rr(); }
    if (a === 'file') openFile(arg);
    if (a === 'report') studentReport([...sel]);
    if (a === 'report1') studentReport([arg]);
    if (a === 'repcsv') csv('students-placement.csv', [reportFor('stu')[0], ...reportFor('stu').slice(1).filter((r, i) => sel.has(T.roster[i].id))]);
    if (a === 'rcsv') csv(`placement-${arg === 'co' ? 'company' : arg === 'round' ? 'round' : 'student'}-wise.csv`, reportFor(arg));
    if (a === 'rprint') printDoc(arg === 'co' ? 'Company-wise placement report' : arg === 'round' ? 'Round-wise placement report' : 'Student-wise placement report', `<h2>${arg === 'co' ? 'Company-wise' : arg === 'round' ? 'Round-wise' : 'Student-wise'} placement report</h2><p class="muted">As on ${today()}</p>${tableHtml(reportFor(arg))}`);
    const d = open && byId(open);
    if (a === 'nominate' && d) {
      const bt = writeBatch(db); let n = 0;
      for (const sid of sel) { const id = `${d.id}_${sid}`; if (T.apps.some(x => x.id === id && x.status !== 'withdrawn')) continue; const rec = { driveId: d.id, sid, kind: d.type, status: 'applied', by: 'tp', at: Date.now(), r: {} }; bt.set(D('tpapps', id), rec); T.apps = T.apps.filter(x => x.id !== id).concat({ id, ...rec }); n++; }
      await bt.commit(); sel.clear(); toast(`${n} added to ${d.company}.`); rr();
    }
    if (a === 'bulkset' && d) {
      const i = +document.querySelector('[data-tp-bulkr]').value, v = document.querySelector('[data-tp-bulkv]').value, bt = writeBatch(db); let n = 0;
      for (const sid of sel) { const ap = T.apps.find(x => x.driveId === d.id && x.sid === sid); if (!ap) continue; if (![...Array(i).keys()].every(j => (ap.r || {})[j] === 'pass')) continue;
        ap.r = { ...(ap.r || {}) }; if (v) ap.r[i] = v; else delete ap.r[i]; for (let k = i + 1; k < (d.rounds || []).length && v !== 'pass'; k++) delete ap.r[k];
        bt.update(D('tpapps', ap.id), { r: ap.r, updatedAt: Date.now() }); n++; }
      await bt.commit(); toast(`${n} updated. Students who had not reached that round were skipped.`); rr();
    }
    if (a === 'offerform') { form = form === 'offer:' + arg ? '' : 'offer:' + arg; rr(); }
    if (a === 'nooffer' && confirm2(b, 'Tap again to remove')) { await updateDoc(D('tpapps', arg), { offer: deleteField(), joining: deleteField() }); const ap = T.apps.find(x => x.id === arg); delete ap.offer; delete ap.joining; form = ''; rr(); }
    if (a === 'dok' || a === 'dno') { const [id, n] = arg.split('|'); const ap = T.apps.find(x => x.id === id); ap.docs[n] = { ...ap.docs[n], ok: a === 'dok' }; await updateDoc(D('tpapps', id), { docs: ap.docs, seenAt: Date.now() }); ap.seenAt = Date.now(); rr(); }
    if ((a === 'shcsv' || a === 'shprint' || a === 'shmark') && d) {
      const L = shareRows(d), head = ['#', 'Name', 'Class', 'Roll', 'Email', 'Phone', 'Overall %', 'Backlogs', '10th %', '12th %', 'Skills', 'Resume', 'Flag'];
      const body = L.map((x, i) => [i + 1, x.s.name, x.s.cls, x.s.roll || '', x.s.prof.email || x.s.email || '', x.s.prof.phone || x.s.phone || '', x.s.pct ?? '', x.s.backlogs || 0, x.s.prof.tenth ?? '', x.s.prof.twelfth ?? '', skillsOf(x.s.prof.skills).join(', '), x.s.prof.resume || x.s.prof.resumeLink ? 'Yes' : 'No', x.flags.join('; ')]);
      if (a === 'shcsv') csv(`${d.company.replace(/[^A-Za-z0-9]+/g, '-')}-students.csv`, [head, ...body]);
      if (a === 'shprint') printDoc(`Students for ${d.company}`, `<h2>Students for ${esc(d.company)}${d.title ? ' · ' + esc(d.title) : ''}</h2><p class="muted">${L.length} students · as on ${today()}${share.flagged ? ' · flagged students marked with the reason' : ''}</p>${tableHtml([head, ...body])}`);
      if (a === 'shmark') { const bt = writeBatch(db), at = Date.now(); for (const x of L) { bt.update(D('tpapps', x.a.id), { shared: at }); x.a.shared = at; } await bt.commit(); toast(`${L.length} marked as shared with ${d.company}.`); rr(); }
    }
  } catch (x) { toast(x.message || errMsg(x), true); }
});
document.addEventListener('change', async e => {
  if (S.view !== 'placement' && S.view !== 'myplace') return;
  const t = e.target;
  if (t.id === 'tpType') { F.type = t.value; rr(); }
  if (t.id === 'tpCls') { F.cls = t.value; rr(); }
  if (t.id === 'tpShow') { F.show = t.value; rr(); }
  if (t.matches('[data-tp-shflag]')) { share.flagged = t.checked; rr(); }
  if (t.matches('[data-tp-sel]')) { if (t.checked) sel.add(t.dataset.tpSel); else sel.delete(t.dataset.tpSel); rr(); }
  if (t.matches('[data-tp-all]')) { document.querySelectorAll('[data-tp-sel]').forEach(c => { if (t.checked) sel.add(c.dataset.tpSel); else sel.delete(c.dataset.tpSel); }); rr(); }
  if (t.matches('[data-tp-status]')) { try { await updateDoc(D('tpdrives', open), { status: t.value }); byId(open).status = t.value; toast('Status saved.'); rr(); } catch (x) { toast(errMsg(x), true); } }
  if (t.matches('[data-tp-r]')) {
    const [id, i] = t.dataset.tpR.split('|'), ap = T.apps.find(x => x.id === id), d = byId(ap.driveId);
    ap.r = { ...(ap.r || {}) }; if (t.value) ap.r[i] = t.value; else delete ap.r[i];
    if (t.value !== 'pass') for (let k = +i + 1; k < (d.rounds || []).length; k++) delete ap.r[k];
    try { await updateDoc(D('tpapps', id), { r: ap.r, updatedAt: Date.now() }); rr(); } catch (x) { toast(errMsg(x), true); }
  }
  if (t.id === 'mpResume' && t.files[0]) { try { const fid = await saveFile(t.files[0], S.me.sid, 'Resume'); await setDoc(D('tpprof', S.me.sid), { resume: fid, at: Date.now() }, { merge: true }); M = null; toast('Resume uploaded.'); rr(); } catch (x) { toast(x.message || errMsg(x), true); } }
  if (t.matches('[data-mp-doc]') && t.files[0]) {
    const [id, n] = t.dataset.mpDoc.split('|'), ap = M.apps.find(x => x.id === id);
    try { const fid = await saveFile(t.files[0], S.me.sid, n); const docs = { ...(ap.docs || {}), [n]: { fid, name: t.files[0].name, at: Date.now(), ok: null } }; await updateDoc(D('tpapps', id), { docs, studentAt: Date.now(), studentNote: 'uploaded ' + n }); ap.docs = docs; toast(n + ' uploaded. The T&P cell will verify it.'); rr(); } catch (x) { toast(x.message || errMsg(x), true); }
  }
});
document.addEventListener('input', e => { if ((S.view === 'placement') && e.target.id === 'tpQ') { F.q = e.target.value; clearTimeout(window.__tpQ); window.__tpQ = setTimeout(() => { rr(); const q = document.getElementById('tpQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); } });
document.addEventListener('submit', async e => {
  if (S.view !== 'placement' && S.view !== 'myplace') return;
  const f = e.target, g = k => (f[k] ? String(f[k].value || '').trim() : '');
  try {
    if (f.id === 'tpDrive') {
      e.preventDefault(); const type = f.type.value, picks = n => [...f.querySelectorAll(`[name=${n}]:checked`)].map(i => i.value);
      const rec = { type, company: g('company'), title: g('title'), ctc: nums(f, 'ctc'), stipend: nums(f, 'stipend'), prize: g('prize'), location: g('location'), mode: f.mode.value, deadline: g('deadline'), date: g('date'), desc: g('desc'), skills: skillsOf(g('skills')),
        rounds: g('rounds').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 12), status: f.status.value, contact: g('contact'),
        elig: { programs: picks('programs'), years: picks('years'), minPct: nums(f, 'minPct'), maxBacklogs: nums(f, 'maxBacklogs'), minAtt: nums(f, 'minAtt'), minTenth: nums(f, 'minTenth'), minTwelfth: nums(f, 'minTwelfth'), needResume: f.needResume.checked, allowPlaced: f.allowPlaced.checked }, updatedAt: Date.now() };
      if (!rec.rounds.length) rec.rounds = ROUNDS[type];
      if (f.dataset.id) { await updateDoc(D('tpdrives', f.dataset.id), rec); Object.assign(byId(f.dataset.id), rec); toast('Saved.'); }
      else {
        const r = await addDoc(C('tpdrives'), { ...rec, at: Date.now(), by: S.uid }); T.drives.unshift({ id: r.id, ...rec, at: Date.now() }); open = r.id; dtab = 'match';
        let told = false; if (f.announce && f.announce.checked && rec.status === 'open') told = await postNews({ kind: type === 'job' ? 'drive' : type, company: rec.company, title: `${rec.company}${rec.title ? ': ' + rec.title : ''}`, text: [ctcTxt(rec), rec.location, rec.deadline ? 'Apply by ' + dt(rec.deadline) : ''].filter(Boolean).join(' · '), aud: readAud(f), until: rec.deadline || '', driveId: r.id });
        toast(rec.status === 'open' ? `Created. Eligible students can apply from their Placements page now${told ? ', and it pops up for the people you chose' : ''}.` : 'Created as ' + rec.status + '.');
      }
      form = ''; rr();
    }
    if (f.dataset.tpOffer) {
      e.preventDefault(); const id = f.dataset.tpOffer, ap = T.apps.find(x => x.id === id), d = byId(ap.driveId);
      const offer = { ctc: nums(f, 'ctc') === '' ? 0 : nums(f, 'ctc'), role: g('role'), on: g('on') }, upd = { offer, kind: d.type, updatedAt: Date.now() };
      if (f.jdate) upd.joining = { date: g('jdate'), status: f.jstatus.value, by: 'tp', at: Date.now() };
      const first = !isPlacedOffer(ap); await updateDoc(D('tpapps', id), upd); Object.assign(ap, upd); form = '';
      if (first && f.announce && f.announce.checked) { const s = stu(ap.sid); await postNews({ kind: d.type === 'hackathon' ? 'result' : 'offer', company: d.company, title: d.type === 'hackathon' ? `${s.name}: ${offer.role} at ${d.company}` : `${s.name} placed at ${d.company}`, text: d.type === 'hackathon' ? d.title || '' : [offer.role, d.type === 'internship' ? (offer.ctc ? '₹' + offer.ctc + '/month internship' : 'Internship') : offer.ctc ? offer.ctc + ' LPA' : ''].filter(Boolean).join(' · '), aud: ['all'], until: new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10) }); }
      toast('Saved.'); rr();
    }
    if (f.id === 'tpTask') {
      e.preventDefault(); const cls = [...f.querySelectorAll('[name=cls]:checked')].map(i => i.value); if (!cls.length) { toast('Tick at least one class.', true); return; }
      const rec = { title: g('title'), kind: f.kind.value, max: +f.max.value, date: g('date'), classIds: cls, driveId: f.driveId.value, marks: {}, rem: {}, at: Date.now(), by: S.uid };
      const r = await addDoc(C('tptasks'), rec); T.tasks.unshift({ id: r.id, ...rec }); task = r.id; form = ''; rr();
    }
    if (f.dataset.tpMarks) {
      e.preventDefault(); const t = T.tasks.find(x => x.id === f.dataset.tpMarks), marks = {}, rem = {};
      for (const el of f.querySelectorAll('input[name^=m_]')) { const sid = el.name.slice(2), v = el.value.trim().toUpperCase(); if (v === '') continue; if (v !== 'AB' && (isNaN(+v) || +v < 0 || +v > t.max)) { toast(`Marks must be 0–${t.max} or AB.`, true); el.focus(); return; } marks[sid] = v === 'AB' ? 'AB' : +v; }
      for (const el of f.querySelectorAll('input[name^=r_]')) if (el.value.trim()) rem[el.name.slice(2)] = el.value.trim().slice(0, 120);
      const bt = writeBatch(db); bt.update(D('tptasks', t.id), { marks, rem, updatedAt: Date.now() });
      const touched = new Set([...Object.keys(marks), ...Object.keys(t.marks || {})]);
      for (const sid of touched) bt.set(D('tpmarks', sid), { tasks: { [t.id]: sid in marks ? { title: t.title, kind: t.kind, max: t.max, date: t.date, score: marks[sid], rem: rem[sid] || '' } : deleteField() }, at: Date.now() }, { merge: true });
      await bt.commit(); t.marks = marks; t.rem = rem; for (const s of T.roster) if (touched.has(s.id)) { s.marks = { ...(s.marks || {}), tasks: { ...((s.marks || {}).tasks || {}) } }; if (s.id in marks) s.marks.tasks[t.id] = { title: t.title, kind: t.kind, max: t.max, date: t.date, score: marks[s.id] }; else delete s.marks.tasks[t.id]; }
      T = null; toast(`Marks saved for ${Object.keys(marks).length} students. Readiness updated.`); rr();
    }
    if (f.id === 'tpCfg') {
      e.preventDefault(); const docs = Object.fromEntries(Object.keys(TYPES).map(t => [t, g('docs_' + t).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 12)]));
      const c = { oneOffer: f.oneOffer.checked, dream: Math.max(1, +f.dream.value || 1.5), docs, at: Date.now() }; await setDoc(D('tpcfg', 'main'), c); S.tpcfg = c; toast('Saved.'); rr();
    }
    // Student side
    if (f.dataset.mpApply) {
      e.preventDefault(); const d = M.drives.find(x => x.id === f.dataset.mpApply), id = `${d.id}_${S.me.sid}`;
      const rec = { driveId: d.id, sid: S.me.sid, kind: d.type, status: 'applied', by: 'student', at: Date.now(), r: {}, ...(f.team ? { team: g('team'), members: g('members') } : {}) };
      await setDoc(D('tpapps', id), rec); M.apps = M.apps.filter(x => x.id !== id).concat({ id, ...rec }); mform = ''; mtab = 'apps'; toast(`Applied to ${d.company}. Track every round here.`); rr();
    }
    if (f.dataset.mpJoin) {
      e.preventDefault(); const ap = M.apps.find(x => x.id === f.dataset.mpJoin), j = { date: g('date'), status: f.status.value, by: 'student', at: Date.now() };
      await updateDoc(D('tpapps', ap.id), { joining: j, studentAt: Date.now(), studentNote: `joining ${JOIN[j.status][0].toLowerCase()}${j.date ? ' on ' + j.date : ''}` }); ap.joining = j; toast('The T&P cell can see your update.'); rr();
    }
    if (f.id === 'mpProf') {
      e.preventDefault(); const p = { skills: skillsOf(g('skills')), tenth: nums(f, 'tenth'), twelfth: nums(f, 'twelfth'), phone: g('phone'), email: g('email'), linkedin: g('linkedin'), github: g('github'), locs: g('locs'), roles: g('roles'), optOut: f.optOut.value, at: Date.now() };
      await setDoc(D('tpprof', S.me.sid), p, { merge: true }); M = null; toast('Profile saved.'); rr();
    }
  } catch (x) { toast(x.message || errMsg(x), true); }
});
