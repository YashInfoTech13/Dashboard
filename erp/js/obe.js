// Outcome-based education (NBA Criterion 3): course outcomes (COs), CO–PO/PSO mapping and attainment, computed
// automatically from the marks teachers enter (Marks & exams), published results (Exam cell) and the student feedback
// on each subject (course exit survey). Each college sets its own rules once (accred/obe):
//   comps: which exam types are internal and which external, with their weightage (e.g. internal 20%, external 80%)
//   target: marks % a student must reach (e.g. 60%); levels: % of students reaching it for level 3 / 2 / 1
//   direct / indirect split (e.g. 80 / 20); program-level surveys (alumni, employer, parent, exit) with weights per PO
// Each faculty member writes the COs of their own subjects and maps them to POs/PSOs (obe/{classId}_{subject}).
import { getDocs, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, setting } from './core.js?v=202612221951';

export const DEF = { int: 20, ext: 80, target: 60, l3: 55, l2: 50, l1: 40, direct: 80, indirect: 20, bands: [2.81, 2.41], pos: [], psos: [], comps: {}, surveys: [] };
export const NBA_POS_MGMT = ['Apply knowledge of management theories and practices to solve business problems', 'Foster analytical and critical thinking abilities for data-based decision making', 'Ability to develop value-based leadership', 'Ability to understand, analyse and communicate global, economic, legal and ethical aspects of business', 'Ability to lead themselves and others in the achievement of organisational goals, contributing effectively to a team environment'];
export const cfgOf = o => { const c = { ...DEF, ...(o || {}) }; const types = setting('examTypes') || []; for (const t of types) if (!c.comps[t.code]) c.comps[t.code] = /end|univ|final|ese|see/i.test(t.code + ' ' + t.name) ? 'ext' : 'int'; return c; };
export const outcomes = c => [...(c.pos || []).map((t, i) => ({ k: 'PO' + (i + 1), t })), ...(c.psos || []).map((t, i) => ({ k: 'PSO' + (i + 1), t }))];
export const courseId = (classId, sub) => `${classId}_${sub}`;
export const levelOf = (pct, c) => pct === null ? null : pct >= c.l3 ? 3 : pct >= c.l2 ? 2 : pct >= c.l1 ? 1 : 0;
export const status = (v, c) => v === null || v === undefined ? '—' : v >= c.bands[0] ? 'Almost attained' : v >= c.bands[1] ? 'Partially attained' : 'Low attained';
const r2 = v => v === null || v === undefined || isNaN(v) ? null : Math.round(v * 100) / 100;

export async function loadObe() {
  const get = async col => { try { return (await getDocs(C(col))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; } };
  const [courses, exams, results, fbsum] = await Promise.all(['obe', 'exams', 'results', 'fbsum'].map(get));
  let cfg = {}; try { const s = await getDoc(D('accred', 'obe')); cfg = s.exists() ? s.data() : {}; } catch (_) {}
  // Results of outcome-linked stakeholder surveys (Surveys add-on), used when the coordinator chooses "take them from Surveys".
  let svAuto = [];
  if (cfg.autoSurveys) { const W = { exit: 0.5, alumni: 1, employer: 1, parent: 0.5 }; svAuto = (await get('surveys')).filter(x => W[x.kind] && x.sum && x.sum.n && Object.keys(x.sum.po || {}).length).map(x => ({ n: x.title, w: (cfg.svW || {})[x.kind] ?? W[x.kind], po: x.sum.po, prog: x.prog || '' })); }
  const out = cfgOf(cfg); if (cfg.autoSurveys && svAuto.length) out.surveys = svAuto;
  return { cfg: out, raw: cfg, svAuto, courses: Object.fromEntries(courses.map(x => [x.id, x])), exams, results, fbsum };
}

// For one exam type in one subject of one class: % of students who scored at least the target.
export function compAttain(classId, sub, comp, O) {
  const sc = [];
  for (const e of O.exams.filter(x => x.classId === classId)) {
    const m = ((e.m || {})[comp] || {})[sub]; if (!m) continue; const mx = +(((e.max || {})[comp] || {})[sub]) || +((setting('examTypes') || []).find(t => t.code === comp) || {}).max || 100;
    for (const v of Object.values(m)) if (v !== '' && v !== undefined) sc.push(v === 'AB' ? 0 : +v / mx * 100);
  }
  if (!sc.length) for (const r of O.results.filter(x => x.classId === classId)) for (const row of r.rows || []) if (row.sub === sub && row.exam === comp && +row.max) sc.push(row.score === 'AB' ? 0 : +row.score / +row.max * 100);
  if (!sc.length) return null;
  return { pct: Math.round(sc.filter(v => v >= O.cfg.target).length / sc.length * 1000) / 10, n: sc.length };
}
// Course exit survey for this subject from Student feedback (average rating out of 5 → %).
export function exitSurvey(classId, sub, O) {
  const r = O.fbsum.filter(f => f.classId === classId).flatMap(f => (f.rows || []).filter(x => x.code === sub)).map(x => +x.all).filter(Boolean);
  return r.length ? Math.round(r.reduce((a, b) => a + b, 0) / r.length / 5 * 1000) / 10 : null;
}
// Everything about one course: per-component attainment, per-CO attainment and level, and the course's PO values.
export function courseCalc(cls, sub, O) {
  const c = O.cfg, id = courseId(cls.id, sub.code), doc = O.courses[id] || {}, cos = (doc.cos || []).filter(Boolean);
  const comps = Object.keys(c.comps).filter(k => c.comps[k] !== 'off'), A = {}; for (const k of comps) A[k] = compAttain(cls.id, sub.code, k, O);
  const exit = exitSurvey(cls.id, sub.code, O);
  const co = cos.map((t, i) => {
    const cov = k => (doc.cover || {})[`${i}|${k}`] !== false, ints = comps.filter(k => c.comps[k] === 'int' && cov(k) && A[k]), exts = comps.filter(k => c.comps[k] === 'ext' && cov(k) && A[k]);
    const avg = L => L.length ? L.reduce((a, k) => a + A[k].pct, 0) / L.length : null, ia = avg(ints), ea = avg(exts);
    const pct = ia !== null && ea !== null ? ia * c.int / 100 + ea * c.ext / 100 : ia !== null ? ia : ea;
    const dl = levelOf(pct === null ? null : pct, c), il = exit === null ? null : exit * 3 / 100;
    const fin = dl === null ? null : il === null ? dl : dl * c.direct / 100 + il * c.indirect / 100;
    return { k: `CO${i + 1}`, t, ia: r2(ia), ea: r2(ea), pct: r2(pct), dl, il: r2(il), fin: r2(fin) };
  });
  const po = {}; for (const o of outcomes(c)) { let s = 0, w = 0; co.forEach((x, i) => { const m = +((doc.map || {})[`${i}|${o.k}`] || 0); if (m && x.fin !== null) { s += m * x.fin; w += m; } }); po[o.k] = w ? r2(s / w) : null; }
  const mapped = cos.length && Object.values(doc.map || {}).some(v => +v > 0);
  return { id, cls, sub, doc, cos, A, exit, co, po, ready: cos.length > 0 && mapped, comps };
}
// All courses of a program (or all) → direct PO attainment (average of courses), indirect from surveys, final.
export function programCalc(classes, O, prog = 'all') {
  const c = O.cfg, list = [];
  for (const cls of classes.filter(x => prog === 'all' || x.program === prog)) for (const sub of cls.subjects || []) if (sub.code) list.push(courseCalc(cls, sub, O));
  const outs = outcomes(c), direct = {}, indirect = {}, final = {};
  for (const o of outs) {
    const v = list.map(x => x.po[o.k]).filter(x => x !== null); direct[o.k] = v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length) : null;
    let s = 0, w = 0; for (const sv of c.surveys || []) { const p = +((sv.po || {})[o.k]); const wt = +sv.w || 0; if (p && wt) { s += p * wt; w += wt; } }
    indirect[o.k] = w ? r2(s / w * 3 / 100) : null;
    final[o.k] = direct[o.k] === null ? null : indirect[o.k] === null ? direct[o.k] : r2(direct[o.k] * c.direct / 100 + indirect[o.k] * c.indirect / 100);
  }
  return { list, outs, direct, indirect, final };
}
