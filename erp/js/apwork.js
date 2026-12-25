// Work record for the performance appraisal: everything assigned to a person in the ERP during the academic year,
// grouped by the appraisal's own sections. Read live each time (tasks by category, exam duties, course-file audit,
// student projects mentored, research verified), so the form is never typed twice and always up to date.
import { getDocs, getDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, isHod, isApprover, byUid } from './core.js?v=202612251127';
import { catOf, catName, TCAT } from './views/tasks.js?v=202612251127';
import { loadExams, dutyStats } from './examduty.js?v=202612251127';
import { loadRnd, points, isPub } from './rnd.js?v=202612251127';
import { addonsOf } from './modpick.js?v=202612251127';

// Appraisal section → task categories that belong to it.
export const SECT = [['Teaching', ['teaching']], ['Examination & duties', ['exam']], ['Research & development', ['research']], ['Institutional contribution', ['accred', 'mentoring', 'event', 'committee', 'admin', 'other']]];
const ayRange = ay => { const y = +String(ay).slice(0, 4); return [`${y}-06-01`, `${y + 1}-05-31`]; };
const inAy = (d, lo, hi) => !!d && d >= lo && d <= hi;
const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const on = k => addonsOf(S.college).includes(k);
const cache = {};
export const resetWork = () => { for (const k in cache) delete cache[k]; };

export async function loadWork(uid, ay, force) {
  const k = S.cid + uid + ay; if (cache[k] && !force) return cache[k];
  const [lo, hi] = ayRange(ay), person = byUid(uid) || {}, out = { at: Date.now(), ay, cats: {}, duty: null, research: null, audit: null, projects: null };
  const safe = p => p.catch(() => null);
  const taskQ = uid === S.uid || isApprover(S.me) || S.isSuper ? query(C('tasks'), where('to', '==', uid)) : query(C('tasks'), where('to', '==', uid), where('dept', '==', (S.me || {}).dept || ''));
  const [tk, ex, rd, cf, pj] = await Promise.all([safe(getDocs(taskQ)), safe(loadExams()), safe(loadRnd()),
    on('audit') ? safe(getDocs(query(C('cfile'), where('faculty', '==', uid)))) : null,
    on('projects') ? safe(getDocs(query(C('projects'), where('mentors', 'array-contains', uid)))) : null]);
  // Tasks, by category
  for (const d of tk ? tk.docs : []) {
    const t = d.data(), when = t.due || (t.at ? dayOf(t.at) : ''); if (!inAy(when, lo, hi)) continue;
    const c = catOf(t), x = out.cats[c] || (out.cats[c] = { n: 0, done: 0, ontime: 0, late: 0, overdue: 0, open: 0, titles: [] });
    x.n++; if (x.titles.length < 6) x.titles.push(t.title);
    if (t.status === 'done') { x.done++; if (!t.due || (t.doneAt && dayOf(t.doneAt) <= t.due)) x.ontime++; else x.late++; }
    else if (t.due && t.due < today()) x.overdue++; else x.open++;
  }
  if (ex) { const s = dutyStats(uid, ex, lo, hi); if (s.allotted || s.covered) out.duty = s; }
  if (rd) { const L = rd.filter(r => r.uid === uid && inAy(r.date, lo, hi)); if (L.length) out.research = { n: L.length, ok: L.filter(r => r.state === 'ok').length, pubs: L.filter(r => isPub(r) && r.state !== 'back').length, pts: L.filter(r => r.state === 'ok').reduce((a, r) => a + points(r), 0), pending: L.filter(r => r.state !== 'ok').length }; }
  if (cf) { const L = cf.docs.map(d => d.data()); if (L.length) out.audit = { files: L.length, sub: L.filter(f => f.firstAt).length, late: L.filter(f => f.late).length, rev: L.filter(f => f.status === 'reviewed').length,
    items: L.reduce((a, f) => a + Object.values(f.rev || {}).filter(r => r && r.ok).length, 0), all: L.reduce((a, f) => a + Object.keys(f.items || {}).length, 0) }; }
  if (pj) { const L = pj.docs.map(d => d.data()).filter(p => inAy(p.start || p.end || (p.at ? dayOf(p.at) : ''), lo, hi)); if (L.length) out.projects = { n: L.length, teams: L.reduce((a, p) => a + (p.teams || []).filter(t => t.mentor === uid).length, 0), hack: L.filter(p => p.kind === 'Hackathon').length, titles: L.slice(0, 5).map(p => p.title) }; }
  out.score = workScore(out); cache[k] = out; return out;
}
// One 1–5 figure from the work record: tasks done on time, duties kept, course files on time, research verified.
export function workScore(w) {
  const parts = [];
  const T = Object.values(w.cats || {}).reduce((a, x) => ({ n: a.n + x.n, ontime: a.ontime + x.ontime, late: a.late + x.late, overdue: a.overdue + x.overdue }), { n: 0, ontime: 0, late: 0, overdue: 0 });
  const due = T.ontime + T.late + T.overdue; if (due) parts.push([(T.ontime + T.late * 0.5) / due, 3]);
  if (w.duty) { const b = w.duty.ontime + w.duty.late + w.duty.absent; if (b) parts.push([(w.duty.ontime + w.duty.late * 0.5) / b, 2]); }
  if (w.audit && w.audit.files) parts.push([(w.audit.sub - w.audit.late * 0.5) / w.audit.files, 2]);
  if (w.research) parts.push([Math.min(1, w.research.pts / 15), 1]);
  if (w.projects) parts.push([Math.min(1, w.projects.teams / 3), 1]);
  if (!parts.length) return 0;
  const v = parts.reduce((a, [x, wt]) => a + Math.max(0, x) * wt, 0) / parts.reduce((a, [, wt]) => a + wt, 0);
  return Math.round((1 + v * 4) * 10) / 10;
}
const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
// The card shown on the appraisal form (own and reviewer's view).
export function workHtml(w) {
  if (!w) return '<p class="sm mut">Collecting assigned work from the ERP…</p>';
  const rows = SECT.map(([sec, cats]) => {
    const lines = cats.filter(c => w.cats[c]).map(c => { const x = w.cats[c]; return `<tr><td>${esc(catName(c))}</td><td class="n">${x.n}</td><td class="n">${x.done}</td><td class="n">${x.ontime}</td><td class="n">${x.late}</td><td class="n${x.overdue ? ' bad' : ''}">${x.overdue}</td><td class="n">${x.open}</td><td class="sm mut">${x.titles.map(esc).join(' · ')}</td></tr>`; });
    if (sec === 'Examination & duties' && w.duty) lines.push(`<tr><td>Exam invigilation duties</td><td class="n">${w.duty.allotted + w.duty.covered}</td><td class="n">${w.duty.ontime + w.duty.late}</td><td class="n">${w.duty.ontime}</td><td class="n">${w.duty.late}</td><td class="n${w.duty.absent ? ' bad' : ''}">${w.duty.absent} absent</td><td class="n">${w.duty.open}</td><td class="sm mut">${w.duty.covered ? w.duty.covered + ' covered for others' : ''}${w.duty.replaced ? ' · ' + w.duty.replaced + ' given to a replacement' : ''}</td></tr>`);
    if (sec === 'Teaching' && w.audit) lines.push(`<tr><td>Course files (academic audit)</td><td class="n">${w.audit.files}</td><td class="n">${w.audit.sub}</td><td class="n">${w.audit.sub - w.audit.late}</td><td class="n">${w.audit.late}</td><td class="n">${w.audit.files - w.audit.sub}</td><td class="n">—</td><td class="sm mut">${w.audit.rev} reviewed · ${w.audit.items}/${w.audit.all} items approved</td></tr>`);
    if (sec === 'Teaching' && w.projects) lines.push(`<tr><td>Student projects & hackathons mentored</td><td class="n">${w.projects.n}</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="sm mut">${w.projects.teams} teams${w.projects.hack ? ' · ' + w.projects.hack + ' hackathon' + (w.projects.hack > 1 ? 's' : '') : ''} · ${w.projects.titles.map(esc).join(' · ')}</td></tr>`);
    if (sec === 'Research & development' && w.research) lines.push(`<tr><td>Research register</td><td class="n">${w.research.n}</td><td class="n">${w.research.ok}</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">${w.research.pending}</td><td class="sm mut">${w.research.pubs} publications · ${w.research.pts} verified research points</td></tr>`);
    return lines.length ? `<tr class="apsec"><th colspan="8">${esc(sec)}</th></tr>${lines.join('')}` : '';
  }).join('');
  if (!rows) return '<p class="sm mut">Nothing assigned to this person in the ERP for this year yet. Tasks, exam duties, course files, projects and research appear here by themselves.</p>';
  return `<div class="scroll"><table class="staff apwork"><thead><tr><th>Assigned work</th><th class="n">Given</th><th class="n">Done</th><th class="n">On time</th><th class="n">Late</th><th class="n">Overdue</th><th class="n">Open</th><th>Details</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sm" style="margin:8px 0 0">Work record score <b>${w.score || '—'}${w.score ? '/5' : ''}</b> <span class="mut">from tasks done on time, exam duties kept, course files on time, verified research and projects mentored. Refreshed live from the ERP.</span></p>`;
}
export { TCAT };
