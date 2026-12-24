// Training & Placement: the shared data layer. Everything about a student that placement needs is worked out here,
// live, from the modules that already hold it: student records, classes, published results (or marks entered),
// attendance and T&P assessments. Nothing academic is copied, so a corrected mark or attendance shows up here at once.
import { getDocs, getDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, setting } from './core.js?v=202612241422';
import { className, classById, sessions, examTypes } from './academics.js?v=202612241422';

export const TYPES = { job: ['Job', 'Placement drive'], internship: ['Internship', 'Internship'], hackathon: ['Hackathon', 'Hackathon / competition'], training: ['Training', 'Training programme'] };
export const ROUNDS = { job: ['Resume shortlist', 'Aptitude test', 'Technical interview', 'HR interview'], internship: ['Resume shortlist', 'Interview'], hackathon: ['Registration', 'Idea submission', 'Prototype round', 'Grand finale'], training: ['Enrolled', 'Completed'] };
export const RES = { pass: ['Qualified', 'tl'], fail: ['Not qualified', 'cl'], absent: ['Absent', 'cl'], hold: ['On hold', 'wip'] };
export const PRIZES = ['Winner', '1st runner-up', '2nd runner-up', 'Finalist', 'Special mention', 'Participant'];
export const TASK_KINDS = ['Aptitude', 'Technical', 'Coding', 'Group discussion', 'Mock interview', 'Communication', 'Assignment', 'Project'];
export const DEF_DOCS = { job: ['Offer letter', 'Signed acceptance', 'Joining letter', 'Updated resume'], internship: ['Internship letter', 'Completion certificate'], hackathon: ['Certificate'], training: ['Certificate'] };
export const JOIN = { awaited: ['Joining awaited', 'wip'], joined: ['Joined', 'tl'], deferred: ['Joining deferred', 'wip'], declined: ['Offer declined', 'cl'] };

export const tpCfg = () => ({ oneOffer: true, dream: 1.5, ...(S.tpcfg || {}) });
export const isPlacedOffer = a => !!(a && a.offer && a.offer.ctc !== undefined && (a.joining || {}).status !== 'declined');
export const skillsOf = v => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).map(x => String(x).trim()).filter(Boolean).slice(0, 40);
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9+#.]/g, '');

// Academic record from published results (every semester), else from marks entered but not yet published.
// results/{sid}_s{sem} = { sid, sem, rows: [{ exam, sub, subName, score, max }] }
export function academics(sid, results, examDocs, student) {
  const mine = results.filter(r => r.sid === sid);
  let got = 0, max = 0, backlogs = 0, source = 'results', sems = new Set(), subs = [];
  const fold = rows => { const per = {}; for (const r of rows) { const k = (r.sem || '') + '|' + r.sub; per[k] = per[k] || { sub: r.sub, name: r.subName || r.sub, g: 0, m: 0 }; per[k].g += r.score === 'AB' ? 0 : +r.score || 0; per[k].m += +r.max || 0; } return Object.values(per); };
  if (mine.length) { for (const r of mine) sems.add(r.sem); subs = fold(mine.flatMap(r => (r.rows || []).map(x => ({ ...x, sem: r.sem })))); }
  else if (student) {
    source = 'marks'; const rows = [];
    for (const e of examDocs.filter(x => x.classId === student.classId)) for (const [ex, bySub] of Object.entries(e.m || {})) for (const [sub, bySid] of Object.entries(bySub || {})) {
      const v = bySid ? bySid[sid] : undefined; if (v === undefined || v === '') continue;
      rows.push({ sem: e.sem, sub, score: v, max: (e.max && e.max[ex] && e.max[ex][sub]) || (examTypes().find(t => t.code === ex) || {}).max || 100 });
      sems.add(e.sem);
    }
    subs = fold(rows);
  }
  for (const s of subs) { got += s.g; max += s.m; if (s.m && s.g / s.m * 100 < 40) backlogs++; }
  return { pct: max ? Math.round(got / max * 1000) / 10 : null, backlogs, source: max ? source : '', sems: [...sems].sort(), weak: subs.filter(s => s.m && s.g / s.m * 100 < 40).map(s => s.name) };
}
// Attendance % for one student from the class sessions.
export function attendance(sid, sess) { const mine = sess; if (!mine.length) return null; const a = mine.filter(x => x.absent.has(sid)).length; return Math.round((mine.length - a) / mine.length * 1000) / 10; }

// Profile completeness (what a recruiter needs to see).
export const PROF_ITEMS = [['resume', 'Resume uploaded'], ['skills', 'At least 3 skills'], ['tenth', '10th percentage'], ['twelfth', '12th / diploma percentage'], ['linkedin', 'LinkedIn or portfolio link'], ['phone', 'Phone number']];
export function profileScore(p = {}) {
  const ok = { resume: !!(p.resume || p.resumeLink), skills: skillsOf(p.skills).length >= 3, tenth: p.tenth !== undefined && p.tenth !== '', twelfth: p.twelfth !== undefined && p.twelfth !== '', linkedin: !!(p.linkedin || p.github || p.portfolio), phone: !!p.phone };
  return { ok, pct: Math.round(Object.values(ok).filter(Boolean).length / PROF_ITEMS.length * 100), missing: PROF_ITEMS.filter(([k]) => !ok[k]).map(([, t]) => t) };
}
// Assessment average from tpmarks/{sid}.tasks = { taskId: { title, kind, score, max, date } }
export function assessAvg(m) {
  const t = Object.values((m && m.tasks) || {}).filter(x => x.score !== '' && x.score !== undefined && x.score !== 'AB' && +x.max);
  if (!t.length) return { pct: null, n: 0, byKind: {} };
  const byKind = {}; for (const x of t) { const k = x.kind || 'Other'; byKind[k] = byKind[k] || [0, 0]; byKind[k][0] += +x.score || 0; byKind[k][1] += +x.max; }
  const g = t.reduce((a, x) => a + (+x.score || 0), 0), mx = t.reduce((a, x) => a + +x.max, 0);
  return { pct: Math.round(g / mx * 1000) / 10, n: t.length, byKind: Object.fromEntries(Object.entries(byKind).map(([k, [a, b]]) => [k, Math.round(a / b * 100)])) };
}
// Readiness: one number a student and the T&P cell can both act on. Missing parts are left out, not counted as zero.
export function readiness(x) {
  const parts = [[x.pct, 35, 'Academics'], [x.assess, 30, 'Assessments'], [x.att, 15, 'Attendance'], [x.profile, 20, 'Profile']].filter(p => p[0] !== null && p[0] !== undefined);
  if (!parts.length || (x.pct === null && x.assess === null)) return { score: null, parts: parts.map(p => [p[2], Math.round(p[0]), p[1]]) };
  const w = parts.reduce((a, p) => a + p[1], 0);
  return { score: Math.round(parts.reduce((a, p) => a + Math.min(100, p[0]) * p[1], 0) / w), parts: parts.map(p => [p[2], Math.round(p[0]), p[1]]) };
}

// Eligibility of one student for one drive, with the reason for every flag.
export function check(st, d, apps) {
  const e = d.elig || {}, f = [], c = classById(st.classId) || {};
  if (st.optOut) f.push('Opted out of placements' + (st.optOut !== true ? ` (${st.optOut})` : ''));
  if ((e.programs || []).length && !(e.programs || []).includes(c.program || st.program)) f.push(`Program ${c.program || st.program || '—'} not in the list`);
  if ((e.years || []).length && !(e.years || []).map(String).includes(String(c.year || ''))) f.push(`Year ${c.year || '—'} not in the list`);
  if (e.minPct && (st.pct === null || st.pct < +e.minPct)) f.push(st.pct === null ? 'No marks yet' : `${st.pct}% is below ${e.minPct}%`);
  if (e.maxBacklogs !== undefined && e.maxBacklogs !== '' && st.backlogs > +e.maxBacklogs) f.push(`${st.backlogs} backlog${st.backlogs > 1 ? 's' : ''} (max ${e.maxBacklogs})`);
  if (e.minAtt && (st.att === null || st.att < +e.minAtt)) f.push(st.att === null ? 'No attendance yet' : `Attendance ${st.att}% below ${e.minAtt}%`);
  const p = st.prof || {};
  if (e.minTenth && !(+p.tenth >= +e.minTenth)) f.push(p.tenth ? `10th ${p.tenth}% below ${e.minTenth}%` : '10th % not given');
  if (e.minTwelfth && !(+p.twelfth >= +e.minTwelfth)) f.push(p.twelfth ? `12th ${p.twelfth}% below ${e.minTwelfth}%` : '12th % not given');
  if (d.type === 'job' && tpCfg().oneOffer && !e.allowPlaced) {
    const best = apps.filter(a => a.sid === st.id && a.driveId !== d.id && isPlacedOffer(a) && (a.kind || 'job') === 'job').reduce((m, a) => Math.max(m, +a.offer.ctc || 0), -1);
    if (best >= 0 && !(+d.ctc >= best * tpCfg().dream)) f.push(`Already placed (${best} LPA)` + (+d.ctc ? `; this offer is not ${tpCfg().dream}× higher` : ''));
  }
  if (e.needResume && !(p.resume || p.resumeLink)) f.push('No resume');
  return f;
}
// Match: how well an eligible student fits this opening, 0–100 (skills, readiness, academics).
export function match(st, d) {
  const need = skillsOf(d.skills).map(norm), have = new Set(skillsOf((st.prof || {}).skills).map(norm));
  const hit = need.filter(s => have.has(s)), skill = need.length ? hit.length / need.length * 100 : null;
  const parts = [[st.ready, .5], [skill, .35], [st.pct, .15]].filter(p => p[0] !== null && p[0] !== undefined);
  const w = parts.reduce((a, p) => a + p[1], 0);
  return { score: w ? Math.round(parts.reduce((a, p) => a + p[0] * p[1], 0) / w) : 0, missing: skillsOf(d.skills).filter(s => !have.has(norm(s))), hit: hit.length, need: need.length };
}

// Where an application stands.
export function stage(a, d) {
  const R = (d && d.rounds) || [], r = a.r || {};
  if (a.status === 'withdrawn') return { k: 'withdrawn', t: 'Withdrawn', cls: '' };
  if (isPlacedOffer(a)) return { k: 'offer', t: d && d.type === 'hackathon' ? (a.offer.role || 'Result declared') : 'Offer received', cls: 'tl' };
  for (let i = 0; i < R.length; i++) {
    const v = r[i];
    if (v === 'fail' || v === 'absent') return { k: 'out', at: i, t: `${RES[v][0]} · ${R[i]}`, cls: 'cl' };
    if (v !== 'pass') return { k: 'in', at: i, t: v === 'hold' ? `On hold · ${R[i]}` : (i === 0 && !a.shared ? 'Applied' : `In process · ${R[i]}`), cls: 'wip' };
  }
  return { k: 'cleared', at: R.length, t: R.length ? 'Cleared all rounds' : 'Applied', cls: 'tl' };
}
// Counts for one round: reached, appeared, qualified, not qualified, absent, on hold, pending.
export function roundCounts(apps, d, i) {
  const reached = apps.filter(a => a.status !== 'withdrawn' && [...Array(i).keys()].every(j => (a.r || {})[j] === 'pass'));
  const v = a => (a.r || {})[i];
  return { reached: reached.length, appeared: reached.filter(a => ['pass', 'fail', 'hold'].includes(v(a))).length, qualified: reached.filter(a => v(a) === 'pass').length,
    failed: reached.filter(a => v(a) === 'fail').length, absent: reached.filter(a => v(a) === 'absent').length, hold: reached.filter(a => v(a) === 'hold').length, pending: reached.filter(a => !v(a)).length };
}

// Load everything the T&P cell needs. Students: every active student; classes are already in S.classes.
export async function loadAll() {
  const get = async (col, q) => { try { return (await getDocs(q || C(col))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; } };
  const [drives, apps, tasks, profs, marks, students, results, exams, att] = await Promise.all([
    get('tpdrives'), get('tpapps'), get('tptasks'), get('tpprof'), get('tpmarks'),
    get('students'), get('results'), get('exams'), get('attendance')]);
  try { const c = await getDoc(D('tpcfg', 'main')); S.tpcfg = c.exists() ? c.data() : {}; } catch (_) { S.tpcfg = {}; }
  if (!S.classes || !S.classes.length) S.classes = (await get('classes')).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const sessByClass = {}; for (const s of sessions(att)) (sessByClass[s.classId] = sessByClass[s.classId] || []).push(s);
  const P = Object.fromEntries(profs.map(p => [p.id, p])), M = Object.fromEntries(marks.map(m => [m.id, m]));
  const roster = students.filter(s => s.status !== 'left').map(s => enrich(s, P[s.id], M[s.id], results, exams, sessByClass[s.classId] || [], apps));
  return { drives: drives.sort((a, b) => (b.at || 0) - (a.at || 0)), apps, tasks: tasks.sort((a, b) => String(b.date).localeCompare(String(a.date))), roster };
}
export function enrich(s, prof, marks, results, exams, sess, apps) {
  const ac = academics(s.id, results, exams, s), at = attendance(s.id, sess), as = assessAvg(marks), pr = profileScore({ ...(prof || {}), phone: (prof || {}).phone || s.phone });
  const c = classById(s.classId) || {};
  const x = { ...s, prof: prof || {}, optOut: (prof || {}).optOut || '', pct: ac.pct, backlogs: ac.backlogs, weak: ac.weak, src: ac.source, att: at, assess: as.pct, assessN: as.n, byKind: as.byKind, profile: pr.pct, profMissing: pr.missing,
    cls: className(c), program: c.program || s.program || '', year: c.year || '', marks: marks || {} };
  const r = readiness(x); x.ready = r.score; x.readyParts = r.parts;
  const offers = apps.filter(a => a.sid === s.id && isPlacedOffer(a));
  x.offers = offers.length; x.bestCtc = offers.filter(a => (a.kind || 'job') === 'job').reduce((m, a) => Math.max(m, +a.offer.ctc || 0), 0);
  x.placed = offers.some(a => (a.kind || 'job') === 'job');
  return x;
}
// A student's own view: their record, published results, class attendance, open drives and their applications.
export async function loadMine() {
  const sid = S.me.sid, get = async q => { try { return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; } };
  const one = async (...p) => { try { const s = await getDoc(D(...p)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch (_) { return null; } };
  const [st, prof, marks, results, att, drives, apps] = await Promise.all([one('students', sid), one('tpprof', sid), one('tpmarks', sid),
    get(query(C('results'), where('sid', '==', sid))), get(query(C('attendance'), where('classId', '==', S.me.classId))),
    get(query(C('tpdrives'), where('status', 'in', ['open', 'closed', 'done']))), get(query(C('tpapps'), where('sid', '==', sid)))]);
  try { const c = await getDoc(D('tpcfg', 'main')); S.tpcfg = c.exists() ? c.data() : {}; } catch (_) { S.tpcfg = {}; }
  const me = enrich({ id: sid, ...(st || { name: S.me.name, classId: S.me.classId }) }, prof, marks, results, [], sessions(att), apps);
  return { me, drives: drives.sort((a, b) => (b.at || 0) - (a.at || 0)), apps };
}
export const ctcTxt = (d, a) => d.type === 'internship' ? (d.stipend ? `₹${(+d.stipend).toLocaleString('en-IN')}/month` : 'Stipend not stated') : d.type === 'job' ? (d.ctc ? `${d.ctc} LPA` : 'CTC not stated') : d.type === 'hackathon' ? (d.prize ? `Prizes: ${d.prize}` : '') : '';
export const company = d => d.company || '—';
export const setting2 = setting;
