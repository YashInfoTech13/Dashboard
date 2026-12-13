// Accreditation data (NBA SAR and NIRF). Every number is worked out live from the modules that hold it:
// students, classes, published results, staff and their profiles, finance vouchers and budgets, library, visiting
// experts, mentoring, student feedback, training & placement. What the ERP cannot know (intake approved by the
// university, vision and mission, PO attainment, research papers) is kept in the accreditation setup.
// Any figure can be corrected by the coordinator; corrections are stored separately and marked as such.
import { getDocs, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, today } from './core.js?v=202612140051';
import { classById } from './academics.js?v=202612140051';

export const ayOf = (d = today()) => { const [y, m] = String(d).split('-').map(Number); const s = m >= 7 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
export const ayStart = ay => +String(ay).slice(0, 4);
export const ayAdd = (ay, n) => { const s = ayStart(ay) + n; return `${s}-${String(s + 1).slice(2)}`; };
export const fyAdd = ayAdd; // financial years have the same 2026-27 shape (April–March)
export const fyNow = () => { const [y, m] = today().split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
export const fyOfD = d => { const [y, m] = String(d).split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
export const CAY = () => ayOf();
export const ayLabel = (ay, base = CAY()) => { const k = ayStart(base) - ayStart(ay); return k === 0 ? 'CAY' : `CAYm${k}`; };
export const fyLabel = (fy, base = fyNow()) => { const k = ayStart(base) - ayStart(fy); return k === 0 ? 'CFY' : `CFYm${k}`; };
export const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh'];
export const durationOf = (prog, cfg) => +((cfg.dur || {})[prog]) || (/b\.?tech|\bbe\b|engineering|pharm/i.test(prog) ? 4 : /mba|mca|m\.?com|m\.?sc|pgdm|\bma\b/i.test(prog) ? 2 : 3);
const CAP = ['Library', 'Purchases']; // capital items in the finance heads; the rest is operational
export const capOrOp = head => CAP.includes(head) ? 'cap' : 'op';

export async function loadAcc() {
  const get = async col => { try { return (await getDocs(C(col))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (_) { return []; } };
  const [students, results, profiles, vouchers, budgets, books, engagements, experts, meetings, mentees, fbsum, tpapps, tpdrives, tpprof, fees, pubs, classes, research] = await Promise.all(
    ['students', 'results', 'profiles', 'vouchers', 'budgets', 'books', 'engagements', 'experts', 'meetings', 'mentees', 'fbsum', 'tpapps', 'tpdrives', 'tpprof', 'fees', 'accpubs', 'classes', 'research'].map(get));
  let cfg = {}; try { const s = await getDoc(D('accred', 'main')); cfg = s.exists() ? s.data() : {}; } catch (_) {}
  if (!S.classes || !S.classes.length) S.classes = classes;
  return { students, results, profiles: Object.fromEntries(profiles.map(p => [p.id, p])), vouchers, budgets: Object.fromEntries(budgets.map(b => [b.id, b])), books, engagements, experts, meetings, mentees, fbsum, tpapps, tpdrives, tpprof: Object.fromEntries(tpprof.map(p => [p.id, p])), fees, pubs, research: research.map(r => ({ ...r, ay: r.date ? ayOf(r.date) : '', fy: r.date ? fyOfD(r.date) : '' })), cfg };
}

// A student's program, cohort (academic year of admission) and whether they are from outside the home state.
export function stuInfo(s, cfg) {
  const c = classById(s.classId) || {}, prog = c.program || s.program || 'Other';
  let cohort = s.admYear ? `${+s.admYear}-${String(+s.admYear + 1).slice(2)}` : '';
  if (!cohort && c.year) cohort = ayAdd(CAY(), -(+c.year - 1));
  const home = (cfg.homeState || 'Maharashtra').toLowerCase(), addr = String(s.address || '').toLowerCase();
  const other = STATES.find(st => st.toLowerCase() !== home && addr.includes(st.toLowerCase()));
  return { prog, cohort, year: +c.year || 0, outside: !!other || /\b(nepal|bhutan|bangladesh|sri lanka|uae|dubai|usa|uk)\b/.test(addr), foreign: /\b(nepal|bhutan|bangladesh|sri lanka|uae|dubai|usa|uk)\b/.test(addr) };
}
// Published results for a student: overall %, backlogs, semesters on record.
export function resultOf(sid, results) {
  const mine = results.filter(r => r.sid === sid); let g = 0, m = 0, back = 0; const per = {};
  for (const r of mine) for (const x of r.rows || []) { const k = r.sem + '|' + x.sub; per[k] = per[k] || [0, 0]; per[k][0] += x.score === 'AB' ? 0 : +x.score || 0; per[k][1] += +x.max || 0; }
  for (const [a, b] of Object.values(per)) { g += a; m += b; if (b && a / b < .4) back++; }
  return { pct: m ? Math.round(g / m * 1000) / 10 : null, backlogs: back, sems: new Set(mine.map(r => r.sem)).size, any: mine.length > 0 };
}
export const median = a => { const x = a.filter(v => v > 0).sort((p, q) => p - q); if (!x.length) return 0; const k = Math.floor(x.length / 2); return x.length % 2 ? x[k] : (x[k - 1] + x[k]) / 2; };
export const isTeaching = s => ['faculty', 'hod', 'principal'].includes(s.level) && s.active !== false && !/visiting|guest|adjunct/i.test(s.empType || '');
export const cadreOf = role => /assoc/i.test(role) ? 'Associate Professor' : /assist/i.test(role) ? 'Assistant Professor' : /prof|dean|director|principal/i.test(role) ? 'Professor' : /lecturer/i.test(role) ? 'Assistant Professor' : 'Assistant Professor';
