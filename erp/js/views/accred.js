// Accreditation: NBA Self Assessment Report (SAR) and NIRF data, assembled from the whole ERP, checked on screen,
// corrected where needed, and printed as a clean A4 copy. For the college admin, the principal and staff given the
// Accreditation switch.
import { setDoc, addDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isApprover, isManager } from '../core.js?v=202612251149';
import { has, tabs, pill, empty, csv, rr } from '../money.js?v=202612251149';
import { className } from '../academics.js?v=202612251149';
import { loadObe, programCalc, courseCalc, outcomes, status as obeStatus, NBA_POS_MGMT, cfgOf } from '../obe.js?v=202612251149';
import { examName } from '../academics.js?v=202612251149';
import { askBox, askToggle } from '../askupdate.js?v=202612251149';
import { regOf } from '../reg.js?v=202612251149';
import { addonsOf } from '../modpick.js?v=202612251149';
import { TYPES as RT, counts as rCounts } from '../rnd.js?v=202612251149';
import { loadAcc, stuInfo, resultOf, median, isTeaching, cadreOf, durationOf, capOrOp, CAY, ayAdd, ayLabel, fyNow, fyAdd, fyLabel, ayOf } from '../accdata.js?v=202612251149';

export const seesAcc = () => S.isSuper || isApprover(S.me) || has('iqac');
const canEdit = () => S.isSuper || isManager(S.me) || has('iqac');
let O = null, A = null, busy = false, tab = 'home', prog = 'all', edit = '', open = new Set(['c5']), key = '';
const ADD = ['activities', 'fdp', 'infra', 'alumni', 'committees'];
const reload = async () => { if (busy) return; busy = true; try { const on = addonsOf(S.college); let regs; [A, O, ...regs] = await Promise.all([loadAcc(), loadObe(), ...ADD.map(m => on.includes(m) ? regOf(m) : Promise.resolve(null))]); A.add = Object.fromEntries(ADD.map((m, i) => [m, regs[i]])); key = S.cid; } catch (x) { toast(errMsg(x), true); } busy = false; rr(); };
const cfg = () => (A && A.cfg) || {};
const save = async patch => { await setDoc(D('accred', 'main'), { ...patch, at: Date.now(), by: S.uid }, { merge: true }); Object.assign(A.cfg, patch); };
const progs = () => [...new Set((S.classes || []).map(c => c.program).filter(Boolean))].sort();
const n0 = v => (v === null || v === undefined || v === '' ? '—' : v);
const pc = (a, b) => (b ? Math.round(a / b * 1000) / 10 + '%' : '—');
const lpa = v => (v ? Math.round(v * 100) / 100 + ' LPA' : '—');
const rs = v => (v ? '₹' + Math.round(v).toLocaleString('en-IN') : '—');
const Y = n => ayAdd(CAY(), -n);

/* ---------- the data each table needs ---------- */
function ctx() {
  const c = cfg(), P = prog;
  const studs = A.students.filter(s => s.status !== 'left').map(s => ({ ...s, ...stuInfo(s, c) })).filter(s => P === 'all' || s.prog === P);
  const allStuds = A.students.map(s => ({ ...s, ...stuInfo(s, c) })).filter(s => P === 'all' || s.prog === P);
  const staff = (S.staff || []).map(s => ({ ...s, pf: A.profiles[s.id] || {} }));
  const fac = staff.filter(isTeaching);
  const offers = A.tpapps.filter(a => a.offer && a.offer.ctc !== undefined && (a.joining || {}).status !== 'declined');
  return { c, studs, allStuds, staff, fac, offers };
}
const intakeOf = (c, ay) => { const I = c.intake || {}; return prog === 'all' ? Object.values(I).reduce((t, p) => t + (+(p || {})[ay] || 0), 0) : +((I[prog] || {})[ay] || 0); };
const durOf = c => prog === 'all' ? Math.max(3, ...progs().map(p => durationOf(p, c))) : durationOf(prog, c);

// NBA criterion → tables. Each table: { id, no, title, head, rows, note }
function nba(x) {
  const { c, studs, allStuds, fac, staff, offers } = x, dur = durOf(c), T = {};
  const RS = (A.research || []).filter(rCounts), pendN = RS.filter(r => r.state !== 'ok').length;
  // ---- Criterion 3: CO–PO (from the faculty's mapping, marks, results and feedback)
  const PC = programCalc(S.classes || [], O, prog), outs = PC.outs, oc = O.cfg, f2 = v => v === null || v === undefined ? '—' : (+v).toFixed(2);
  T['3.1'] = { no: '3.1', title: 'Programme outcomes (POs) and programme specific outcomes (PSOs)', head: ['Code', 'Outcome'], rows: outs.map(o => [o.k, o.t]), note: 'Set in Accreditation → OBE settings.' };
  T['3.1.2'] = { no: '3.1.2', title: 'CO–PO/PSO mapping of each course (3 strong, 2 medium, 1 slight)', head: ['Course', 'CO', 'Outcome statement', ...outs.map(o => o.k)],
    rows: PC.list.filter(r => r.cos.length).flatMap(r => r.cos.map((t, i) => [i ? '' : `${r.sub.code} ${r.sub.name || ''}`, `CO${i + 1}`, t, ...outs.map(o => (r.doc.map || {})[`${i}|${o.k}`] || '–')])), note: 'Entered by each subject’s faculty in My courses · CO–PO.' };
  T['3.2'] = { no: '3.2', title: 'CO attainment of each course', head: ['Course', 'CO', 'Internal %', 'External %', 'Direct %', 'Direct level', 'Indirect (exit survey)', 'CO attainment'],
    rows: PC.list.filter(r => r.cos.length).flatMap(r => r.co.map((x, i) => [i ? '' : `${r.sub.code} ${r.sub.name || ''}`, x.k, n0(x.ia), n0(x.ea), n0(x.pct), n0(x.dl), n0(x.il), f2(x.fin)])),
    note: `Students reaching ${oc.target}% marks; level 3 at ${oc.l3}%, 2 at ${oc.l2}%, 1 at ${oc.l1}% of students. Internal ${oc.int}% + external ${oc.ext}%; direct ${oc.direct}% + indirect ${oc.indirect}%. Marks from Marks & exams, results from the Exam cell, exit survey from Student feedback.` };
  T['3.3.1'] = { no: '3.3.1', title: 'PO/PSO attainment from each course (direct)', head: ['Course', ...outs.map(o => o.k)], rows: [...PC.list.filter(r => r.cos.length).map(r => [`${r.sub.code} (${className(r.cls)})`, ...outs.map(o => f2(r.po[o.k]))]), ['Average (direct)', ...outs.map(o => f2(PC.direct[o.k]))]] };
  T['3.3.2'] = { no: '3.3.2', title: 'PO/PSO attainment: direct, indirect and final', head: ['Assessment', ...outs.map(o => o.k)],
    rows: [[`Direct (${oc.direct}%)`, ...outs.map(o => f2(PC.direct[o.k]))], [`Indirect (${oc.indirect}%)`, ...outs.map(o => f2(PC.indirect[o.k]))], ['Final attainment', ...outs.map(o => f2(PC.final[o.k]))], ['Final (%)', ...outs.map(o => PC.final[o.k] === null ? '—' : Math.round(PC.final[o.k] / 3 * 10000) / 100 + '%')], ['Status', ...outs.map(o => obeStatus(PC.final[o.k], oc))]],
    note: `Indirect from the surveys in OBE settings (weighted, scaled to 3). Status: ${oc.bands[0]}–3 almost attained, ${oc.bands[1]}–${(oc.bands[0] - .01).toFixed(2)} partially, below ${oc.bands[1]} low.` };
  // ---- Criterion 5: students
  T['5A'] = { no: '5.A', title: 'Sanctioned intake and students admitted', head: ['Item', ...[0, 1, 2, 3, 4].map(k => `${ayLabel(Y(k))} (${Y(k)})`)],
    rows: [['Sanctioned intake (N)', ...[0, 1, 2, 3, 4].map(k => n0(intakeOf(c, Y(k)) || ''))], ['Students admitted in first year (N1)', ...[0, 1, 2, 3, 4].map(k => allStuds.filter(s => s.cohort === Y(k)).length)],
      ['Enrolment ratio (N1/N)', ...[0, 1, 2, 3, 4].map(k => pc(allStuds.filter(s => s.cohort === Y(k)).length, intakeOf(c, Y(k))))]],
    note: 'Admitted = students on the rolls with that admission year (Students module). Intake is entered in Setup.' };
  const ers = [0, 1, 2].map(k => { const i = intakeOf(c, Y(k)); return i ? allStuds.filter(s => s.cohort === Y(k)).length / i * 100 : null; }).filter(v => v !== null);
  T['5.1'] = { no: '5.1', title: 'Enrolment ratio (average of CAY, CAYm1, CAYm2)', head: ['Average enrolment ratio', 'Band', 'Marks (of 20)'],
    rows: [[ers.length ? Math.round(ers.reduce((a, b) => a + b, 0) / ers.length * 10) / 10 + '%' : '—', ...(() => { const e = ers.length ? ers.reduce((a, b) => a + b, 0) / ers.length : null; return e === null ? ['—', '—'] : e >= 90 ? ['≥ 90%', 20] : e >= 80 ? ['≥ 80%', 16] : e >= 70 ? ['≥ 70%', 12] : e >= 60 ? ['≥ 60%', 8] : ['< 60%', 0]; })()]] };
  const batches = [dur, dur + 1, dur + 2].map(k => Y(k)); // entry years whose batch has graduated: LYG, LYGm1, LYGm2
  T['5.2'] = { no: '5.2', title: 'Success rate in the stipulated period', head: ['Year of entry', 'Batch', 'Admitted', 'Graduated without backlog in stipulated time', 'Success index (SI)'],
    rows: batches.map((ay, i) => { const b = allStuds.filter(s => s.cohort === ay), ok = b.filter(s => { const r = resultOf(s.id, A.results); return r.any && r.backlogs === 0; }).length; return [ay, ['LYG', 'LYGm1', 'LYGm2'][i], b.length, ok, b.length ? (Math.round(ok / b.length * 100) / 100).toFixed(2) : '—']; }),
    note: 'Graduated = published results with no backlog (Exam cell). Correct the figure if results of a passed-out batch were not entered in the ERP.' };
  const fy = studs.filter(s => s.year === dur);
  const fyr = fy.map(s => resultOf(s.id, A.results)).filter(r => r.any);
  T['5.3'] = { no: '5.3', title: 'Academic performance of final-year students', head: ['Academic year', 'Students appeared', 'Successful (no backlog)', 'Mean percentage', 'API (mean × success)'],
    rows: [[CAY(), fyr.length, fyr.filter(r => r.backlogs === 0).length, fyr.length ? Math.round(fyr.reduce((a, r) => a + (r.pct || 0), 0) / fyr.length * 10) / 10 + '%' : '—', fyr.length ? (Math.round(fyr.reduce((a, r) => a + (r.pct || 0), 0) / fyr.length * fyr.filter(r => r.backlogs === 0).length / fyr.length) / 10).toFixed(2) : '—'], [Y(1), '', '', '', ''], [Y(2), '', '', '', '']],
    note: 'Current year from the Exam cell. Earlier years: enter from the university result sheets.' };
  const gradY = [0, 1, 2].map(k => Y(k));
  const byYear = ay => { const o = offers.filter(a => ayOf(a.offer.on || '') === ay && (a.kind || 'job') === 'job'), sids = new Set(o.map(a => a.sid)), N = studs.filter(s => s.year === dur).length;
    const hs = Object.entries(A.tpprof).filter(([sid, p]) => /higher/i.test(p.optOut || '') && (prog === 'all' || studs.some(s => s.id === sid))).length, en = Object.entries(A.tpprof).filter(([sid, p]) => /business/i.test(p.optOut || '') && (prog === 'all' || studs.some(s => s.id === sid))).length;
    const ctc = [...sids].map(sid => Math.max(...o.filter(a => a.sid === sid).map(a => +a.offer.ctc || 0)));
    return { ay, N, P: sids.size, H: ay === CAY() ? hs : '', E: ay === CAY() ? en : '', med: median(ctc), hi: ctc.length ? Math.max(...ctc) : 0, list: o }; };
  const PY = gradY.map(byYear);
  T['5.4.1'] = { no: '5.4.1', title: 'Placement, higher studies and entrepreneurship', head: ['Item', ...PY.map(p => `${p.ay}`)],
    rows: [['Final-year students (N)', ...PY.map(p => p.ay === CAY() ? p.N : '')], ['Placed (P)', ...PY.map(p => p.P)], ['Higher studies (H)', ...PY.map(p => n0(p.H))], ['Entrepreneurs (E)', ...PY.map(p => n0(p.E))],
      ['Assessment index (P + H + 1.5E) / N', ...PY.map(p => p.N && p.ay === CAY() ? (Math.round((p.P + (+p.H || 0) + 1.5 * (+p.E || 0)) / p.N * 100) / 100).toFixed(2) : '—')]],
    note: 'From Training & Placement: job offers by offer date; higher studies and own business from students’ placement profiles.' };
  T['5.4.2'] = { no: '5.4.2', title: 'Quality of placement', head: ['Academic year', 'Students placed', 'Median salary', 'Highest salary'], rows: PY.map(p => [p.ay, p.P, lpa(p.med), lpa(p.hi)]) };
  const placed = PY[0].list.length ? PY[0].list : offers.filter(a => (a.kind || 'job') === 'job');
  T['5.4.a'] = { no: '5.4.a', title: 'Students placed (appointment letters on record)', head: ['#', 'Student', 'Enrolment no.', 'Employer', 'Role', 'Salary', 'Offer date', 'Letter'],
    rows: placed.map((a, i) => { const s = A.students.find(z => z.id === a.sid) || {}, d = A.tpdrives.find(z => z.id === a.driveId) || {}; return [i + 1, s.name || '—', s.prn || s.loginId || '', d.company || '', a.offer.role || d.title || '', lpa(+a.offer.ctc), a.offer.on || '', Object.keys(a.docs || {}).some(k => /offer/i.test(k)) ? 'On file' : 'Pending']; }) };
  const nowIn = allStuds.filter(s => s.cohort === CAY());
  const cnt = (L, f) => L.filter(f).length;
  T['5.5'] = { no: '5.5', title: 'Student diversity (first year, current year)', head: ['Item', 'Count', 'Share'],
    rows: [['Admitted', nowIn.length, ''], ['Female', cnt(nowIn, s => s.gender === 'Female'), pc(cnt(nowIn, s => s.gender === 'Female'), nowIn.length)], ['Male', cnt(nowIn, s => s.gender === 'Male'), pc(cnt(nowIn, s => s.gender === 'Male'), nowIn.length)],
      ['Within the state', cnt(nowIn, s => !s.outside), pc(cnt(nowIn, s => !s.outside), nowIn.length)], ['Outside the state', cnt(nowIn, s => s.outside && !s.foreign), pc(cnt(nowIn, s => s.outside && !s.foreign), nowIn.length)], ['Outside India', cnt(nowIn, s => s.foreign), pc(cnt(nowIn, s => s.foreign), nowIn.length)]],
    note: 'Gender from student records; state worked out from the address.' };
  const hk = A.tpapps.filter(a => (a.kind || '') === 'hackathon');
  T['5.6'] = { no: '5.6', title: 'Professional activities: competitions and hackathons', head: ['Event', 'Organiser', 'Teams / students', 'Result'],
    rows: A.tpdrives.filter(d => d.type === 'hackathon').map(d => { const L = hk.filter(a => a.driveId === d.id); return [d.title || d.company, d.company, L.length, L.filter(a => a.offer).map(a => `${(A.students.find(s => s.id === a.sid) || {}).name || ''}: ${a.offer.role}`).join('; ') || '—']; }) };
  // ---- Criterion 6: faculty
  T['6.a'] = { no: '6.a', title: 'Faculty details', head: ['#', 'Name', 'Designation', 'Qualification', 'PhD', 'Specialisation', 'Date of joining', 'Experience (yrs)', 'Type'],
    rows: fac.map((s, i) => [i + 1, s.name, s.role || '', s.pf.qualification || '', s.pf.phd || '', s.pf.specialization || '', s.pf.doj || '', s.pf.experience || '', s.pf.empType || (s.limited ? 'Joining' : 'Regular')]), note: 'From staff records and each person’s profile.' };
  const S0 = studs.length, F = fac.length;
  T['6.1'] = { no: '6.1', title: 'Student–faculty ratio (SFR)', head: ['Academic year', 'Students (S)', 'Faculty (F)', 'SFR (S:F)', 'Marks (of 10)'],
    rows: [[CAY(), S0, F, F ? `${Math.round(S0 / F * 10) / 10}:1` : '—', F ? (S0 / F <= 15 ? 10 : S0 / F <= 25 ? Math.round((25 - S0 / F) * 10) / 10 : 0) : '—'], [Y(1), '', '', '', ''], [Y(2), '', '', '', '']] };
  const reg = fac.filter(s => !/contract|ad-hoc|probation/i.test(s.pf.empType || '')).length;
  T['6.1.1'] = { no: '6.1.1', title: 'Regular and contractual faculty', head: ['Academic year', 'Regular', 'Contractual', 'Total'], rows: [[CAY(), reg, F - reg, F]] };
  const cad = k => fac.filter(s => cadreOf(s.role || '') === k).length, need = Math.ceil(S0 / 15);
  T['6.2'] = { no: '6.2', title: 'Faculty cadre (required 1 : 2 : 6)', head: ['Cadre', 'Required', 'Available'],
    rows: [['Professor', Math.ceil(need / 9), cad('Professor')], ['Associate Professor', Math.ceil(need * 2 / 9), cad('Associate Professor')], ['Assistant Professor', Math.ceil(need * 6 / 9), cad('Assistant Professor')]], note: `Required faculty F = students ÷ 15 = ${need}. Cadre read from each designation.` };
  const phd = fac.filter(s => /award/i.test(s.pf.phd || '') || /ph\.?d/i.test(s.pf.qualification || '')).length;
  T['6.3'] = { no: '6.3', title: 'Faculty qualification', head: ['Academic year', 'PhD', 'Postgraduate (no PhD)', 'Faculty', 'PhD share'], rows: [[CAY(), phd, F - phd, F, pc(phd, F)]] };
  const old = staff.filter(s => isTeaching({ ...s, active: true }) && (s.pf.doj || '9999') <= `${ayAdd(CAY(), -2).slice(0, 4)}-07-01`), stay = old.filter(s => s.active !== false).length;
  T['6.4'] = { no: '6.4', title: 'Faculty retention', head: ['Faculty on roll in CAYm2', 'Still on roll', 'Retention'], rows: [[old.length, stay, pc(stay, old.length)]], note: 'Joining dates from staff profiles; staff marked inactive count as left.' };
  T['6.8'] = { no: '6.8', title: 'Visiting and adjunct faculty, guest sessions', head: ['Date', 'Expert', 'Type', 'Topic', 'Hours'],
    rows: A.engagements.filter(e => e.status !== 'cancelled' && e.status !== 'rejected').sort((a, b) => String(b.date).localeCompare(String(a.date))).map(e => [e.date || '', e.expertName || '', e.kind || '', e.title || '', e.hours || '']), note: 'From Visiting experts.' };
  T['6.9'] = { no: '6.9', title: 'Research publications', head: ['#', 'Faculty', 'Title', 'Journal / conference', 'Year', 'Indexed in', 'ISSN / ISBN'],
    rows: [...A.pubs.map(p => [p.faculty, p.title, p.venue, p.year, p.index || '', p.issn || '']), ...RS.filter(r => ['jour', 'conf', 'book', 'chap'].includes(r.type)).map(r => [r.name, r.title, r.venue || r.vol || '', r.ay, r.index || RT[r.type][1], r.issn || r.isbn || ''])].sort((a, b) => String(b[3]).localeCompare(String(a[3]))).map((r, i) => [i + 1, ...r]), note: `From Research & development (each faculty member's own entries)${A.pubs.length ? ' and the older register in Setup' : ''}.${pendN ? ` ${pendN} entries still await the research head's check.` : ''}` };
  const amt = v => (+v ? (+v).toLocaleString('en-IN') : '');
  T['6.10'] = { no: '6.10', title: 'Sponsored research projects', head: ['#', 'Academic year', 'Title', 'Investigator', 'Role', 'Funding agency', 'Amount (₹)', 'Status'], rows: RS.filter(r => r.type === 'proj').map((r, i) => [i + 1, r.ay, r.title, r.name, r.role || '', r.agency || '', amt(r.amount), r.jstat || '']), note: 'From Research & development.' };
  T['6.11'] = { no: '6.11', title: 'Consultancy', head: ['#', 'Academic year', 'Work', 'Faculty', 'Client', 'Amount (₹)'], rows: RS.filter(r => r.type === 'cons').map((r, i) => [i + 1, r.ay, r.title, r.name, r.agency || '', amt(r.amount)]), note: 'From Research & development.' };
  T['6.12'] = { no: '6.12', title: 'Patents, IPR, PhD guidance and awards', head: ['#', 'Type', 'Title', 'Faculty', 'Status / level', 'Date'], rows: RS.filter(r => ['pat', 'ipr', 'phd', 'award'].includes(r.type)).map((r, i) => [i + 1, RT[r.type][1], r.title, r.name, r.pstat || r.hstat || r.nat || '', r.date || '']), note: 'From Research & development.' };
  // ---- Criterion 2: finance
  const fys = [0, 1, 2, 3].map(k => fyAdd(fyNow(), -k));
  const inc = (fy, re) => A.vouchers.filter(v => v.fy === fy && v.type === 'income' && v.status !== 'void' && re.test(v.head || '')).reduce((t, v) => t + (+v.amount || 0), 0);
  T['2.2.1'] = { no: '2.2.1', title: 'Income', head: ['Source', ...fys.map(f => `${fyLabel(f)} (${f})`)],
    rows: [['Fees', ...fys.map(f => rs(inc(f, /fee/i)))], ['Government grants', ...fys.map(f => rs(inc(f, /grant/i)))], ['Other sources', ...fys.map(f => rs(inc(f, /^(?!.*(fee|grant)).*/i)))], ['Total', ...fys.map(f => rs(inc(f, /.*/)))]], note: 'From Finance: income vouchers by financial year.' };
  const spent = (fy, h) => A.vouchers.filter(v => v.fy === fy && v.type !== 'income' && v.status !== 'void' && (h ? h(v.head || '') : true)).reduce((t, v) => t + (+v.amount || 0), 0);
  const bud = (fy, h) => Object.entries((A.budgets[fy] || {}).heads || {}).filter(([k]) => h(k)).reduce((t, [, v]) => t + (+v || 0), 0);
  const LINES = [['Library', k => k === 'Library'], ['IT, equipment and other capital', k => k === 'Purchases'], ['Salaries', k => k === 'Salaries'], ['Capacity building (honorarium, events, travel)', k => /honorarium|events|travel/i.test(k)], ['Maintenance and utilities', k => /repairs|electricity|rent|internet/i.test(k)], ['Other operational', k => capOrOp(k) === 'op' && !/salaries|honorarium|events|travel|repairs|electricity|rent|internet/i.test(k)]];
  T['2.2.1b'] = { no: '2.2.1b', title: `Budget and actual expenditure (${fyNow()} and ${fyAdd(fyNow(), -1)})`, head: ['Item', `Budget ${fyNow()}`, `Actual ${fyNow()}`, `Budget ${fyAdd(fyNow(), -1)}`, `Actual ${fyAdd(fyNow(), -1)}`],
    rows: [...LINES.map(([n, h]) => [n, rs(bud(fyNow(), h)), rs(spent(fyNow(), h)), rs(bud(fyAdd(fyNow(), -1), h)), rs(spent(fyAdd(fyNow(), -1), h))]), ['Total', rs(bud(fyNow(), () => true)), rs(spent(fyNow())), rs(bud(fyAdd(fyNow(), -1), () => true)), rs(spent(fyAdd(fyNow(), -1)))]], note: 'From Finance: budgets and expense vouchers.' };
  // ---- Criterion 7, 8, 9, 10 and student support
  const kinds = {}; for (const e of A.engagements) kinds[e.kind || 'Other'] = (kinds[e.kind || 'Other'] || 0) + 1;
  T['7.1'] = { no: '7.1', title: 'Industry interaction', head: ['Activity', 'Count', 'Details'],
    rows: [...Object.entries(kinds).map(([k, v]) => [k, v, 'Visiting experts']), ['Placement drives', A.tpdrives.filter(d => d.type === 'job').length, [...new Set(A.tpdrives.filter(d => d.type === 'job').map(d => d.company))].slice(0, 12).join(', ')], ['Internships offered', A.tpapps.filter(a => a.kind === 'internship' && a.offer).length, [...new Set(A.tpdrives.filter(d => d.type === 'internship').map(d => d.company))].slice(0, 12).join(', ')]] };
  const vols = A.books.reduce((t, b) => t + (+b.copies || 0), 0);
  T['8.2'] = { no: '8.2', title: 'Library', head: ['Item', 'Value'], rows: [['Titles', A.books.length], ['Volumes', vols], ['Journals and e-resources', A.books.filter(b => /journal|e-?resource|magazine|database/i.test(b.type || b.cat || '')).length], [`Library spend ${fyNow()}`, rs(spent(fyNow(), k => k === 'Library'))], [`Library spend ${fyAdd(fyNow(), -1)}`, rs(spent(fyAdd(fyNow(), -1), k => k === 'Library'))]], note: 'From Library and Finance.' };
  T['SS'] = { no: '—', title: 'Student support: mentoring and feedback', head: ['Item', 'Value'],
    rows: [['Students with a mentor', A.mentees.length], ['Mentoring meetings recorded', A.meetings.length], ['Students covered in meetings', new Set(A.meetings.flatMap(m => m.sids || [])).size], ['Feedback forms run', new Set(A.fbsum.map(f => f.formId || f.id)).size], ['Average feedback rating', (() => { const r = A.fbsum.map(f => +f.avg).filter(Boolean); return r.length ? (Math.round(r.reduce((a, b) => a + b, 0) / r.length * 100) / 100) + ' / 5' : '—'; })()]], note: 'From Mentor–mentee and Student feedback.' };
  // ---- Criterion 4: courses, feedback (from Classes & subjects, CO–PO, Student feedback)
  const clsL = (S.classes || []).filter(k => prog === 'all' || k.program === prog);
  T['4.a'] = { no: '4.a', title: 'Courses taught this year', head: ['#', 'Class', 'Code', 'Course', 'Faculty', 'COs written', 'CO–PO mapped'], rows: clsL.flatMap(k => (k.subjects || []).map(sb => { const r = courseCalc(k, sb, O); return [className(k), sb.code, sb.name || '', ((S.staff || []).find(x => x.id === sb.faculty) || {}).name || '—', r.cos.length || '—', r.ready ? 'Yes' : 'Not yet']; })).map((r, i) => [i + 1, ...r]), note: 'From Classes & subjects and each faculty member\'s CO–PO page.' };
  T['4.b'] = { no: '4.b', title: 'Student feedback on teaching', head: ['Class', 'Course', 'Faculty', 'Responses', 'Average (out of 5)'], rows: A.fbsum.filter(f => prog === 'all' || ((S.classes || []).find(k => k.id === f.classId) || {}).program === prog).flatMap(f => (f.rows || []).map(r => [f.className || '', `${r.code || ''} ${r.name || ''}`.trim(), r.facName || '', r.n || '', r.all ? (+r.all).toFixed(2) : '—'])), note: 'From Student feedback (shared summaries).' };
  // ---- Criterion 2: budget lines with expected, approved and spent (from Finance → Budget)
  { const fy = fyNow(), b = A.budgets[fy] || {}, lim = b.heads || {}, ex = b.exp || {}, sp = {}; A.vouchers.filter(v => v.fy === fy && v.type === 'expense' && v.status === 'approved').forEach(v => { sp[v.head] = (sp[v.head] || 0) + (+v.amount || 0); });
    const hs = [...new Set([...Object.keys(lim), ...Object.keys(ex)])];
    T['2.3'] = { no: '2.3', title: `Budget lines, utilisation and control (${fy})`, head: ['Budget line', 'Expected', 'Approved', 'Spent', 'Utilised', 'In-charge'], rows: hs.map(h => [h, rs(ex[h]), rs(lim[h]), rs(sp[h] || 0), lim[h] ? Math.round((sp[h] || 0) / lim[h] * 100) + '%' : '—', ((S.staff || []).find(x => x.id === (b.owner || {})[h]) || {}).name || '—']), note: `From Finance → Budget. Lines past ${b.warn || 80}% or over the limit raise automatic alerts to the in-charge, accounts and admin.` }; }
  // ---- Criterion 7: collaborations and outreach (from Research & development)
  T['7.2'] = { no: '7.2', title: 'Collaborations and MoUs', head: ['#', 'Partner', 'Purpose', 'Since', 'Duration', 'Faculty'], rows: RS.filter(r => r.type === 'mou').map((r, i) => [i + 1, r.agency || '', r.title, r.date || '', r.dur || '', r.name]), note: 'From Research & development (MoUs).' };
  T['7.3'] = { no: '7.3', title: 'Invited talks, seminars, FDPs and workshops', head: ['#', 'Type', 'Topic', 'Faculty', 'Where / level', 'Date'], rows: RS.filter(r => ['talk', 'event'].includes(r.type)).map((r, i) => [i + 1, RT[r.type][1], r.title, r.name, [r.venue, r.nat].filter(Boolean).join(' · '), r.date || '']), note: 'From Research & development.' };
  // ---- Add-on modules (only when switched on for the college)
  const AD = A.add || {}, inA = L => L.filter(r => r.ay === CAY());
  if (AD.committees) T['2.4'] = { no: '2.4', title: 'Committees and meetings', head: ['Committee', 'Type', 'Convenor', `Meetings ${CAY()}`, 'With action taken'], rows: AD.committees.filter(r => r.type === 'comm').map(c => { const M = inA(AD.committees.filter(r => r.type === 'meet' && (r.title || '').toLowerCase() === (c.title || '').toLowerCase())); return [c.title, c.cat || '', c.staffName || '', M.length, M.filter(r => r.atr).length]; }), note: 'From Committees & meetings.' };
  if (AD.activities) T['5.7'] = { no: '5.7', title: 'Student achievements (competitions, sports, cultural, awards)', head: ['#', 'Student', 'Event', 'Type', 'Level', 'Result', 'Date'], rows: AD.activities.filter(r => ['comp', 'sport', 'cult', 'award'].includes(r.type) && (prog === 'all' || ((S.classes || []).find(k => k.id === r.classId) || {}).program === prog)).sort((a, b) => String(b.date).localeCompare(String(a.date))).map((r, i) => [i + 1, r.sname || '', r.title, { comp: 'Competition', sport: 'Sports', cult: 'Cultural', award: 'Award' }[r.type], r.level || '', r.pos || (r.type === 'award' ? 'Award' : ''), r.date || '']), note: 'From Student activities & achievements (verified and awaiting check; returned entries left out).' };
  if (AD.fdp) { T['6.5'] = { no: '6.5', title: 'Faculty development: programmes attended', head: ['#', 'Faculty', 'Programme', 'Kind', 'Organised by', 'Hours', 'From'], rows: AD.fdp.filter(r => r.type === 'att').sort((a, b) => String(b.date).localeCompare(String(a.date))).map((r, i) => [i + 1, r.name, r.title, r.kind || '', r.org || '', r.hours || '', r.date || '']), note: 'From Staff development.' };
    T['6.6'] = { no: '6.6', title: 'Faculty development: programmes organised', head: ['#', 'Programme', 'Kind', 'Participants', 'Sponsor', 'From'], rows: AD.fdp.filter(r => r.type === 'org').map((r, i) => [i + 1, r.title, r.kind || '', r.n || '', r.agency || '', r.date || '']), note: 'From Staff development.' }; }
  if (AD.infra) T['8.1'] = { no: '8.1', title: 'Classrooms, halls and laboratories', head: ['Room / lab', 'Type', 'Seats', 'Area (sq m)', 'ICT / equipment'], rows: AD.infra.filter(r => ['room', 'lab'].includes(r.type)).map(r => [r.title, r.type === 'lab' ? 'Laboratory' : 'Classroom / hall', r.cap || '', r.area || '', r.type === 'lab' ? (r.equip || '').slice(0, 80) : r.ict || '']), note: 'From Infrastructure & labs.' };
  if (AD.alumni) { const R = AD.alumni.filter(r => r.type === 'rec'), st = ['Employed', 'Higher studies', 'Entrepreneur', 'Preparing for exams', 'Other'];
    T['9.a'] = { no: '9.a', title: 'Alumni: where they are now', head: ['Passing year', 'Alumni', ...st], rows: [...new Set(R.map(r => r.batch))].sort().reverse().map(b => { const L = R.filter(r => r.batch === b); return [b || '—', L.length, ...st.map(x => L.filter(r => r.status === x).length)]; }), note: 'From Alumni.' };
    T['9.b'] = { no: '9.b', title: 'Alumni engagement', head: ['Date', 'Activity', 'Details'], rows: AD.alumni.filter(r => r.type !== 'rec').sort((a, b) => String(b.date).localeCompare(String(a.date))).map(r => [r.date || '', r.type === 'meet' ? 'Meet / talk' : 'Contribution', r.type === 'meet' ? `${r.title}${r.n ? ' · ' + r.n + ' alumni' : ''}` : `${r.title}${r.aname ? ' by ' + r.aname : ''}${r.amount ? ' · ₹' + (+r.amount).toLocaleString('en-IN') : ''}`]), note: 'From Alumni.' }; }
  T['10.3'] = { no: '10.3', title: 'Trend in placement', head: ['Academic year', 'Placed', 'Median', 'Highest'], rows: [...PY].reverse().map(p => [p.ay, p.P, lpa(p.med), lpa(p.hi)]) };
  return T;
}
function nirf(x) {
  const { c, studs, fac, offers } = x, T = {}, all = studs, dur = durOf(c);
  const RS = (A.research || []).filter(rCounts);
  T['N-SS'] = { no: 'SS', title: 'Sanctioned (approved) intake', head: ['Program', ...[0, 1, 2, 3, 4, 5].map(k => Y(k))], rows: (prog === 'all' ? progs() : [prog]).map(p => [p, ...[0, 1, 2, 3, 4, 5].map(k => n0(((c.intake || {})[p] || {})[Y(k)] || ''))]) };
  const sc = s => /^(SC|ST|OBC|NT)$/i.test(s.category || ''), econ = new Set(A.fees.filter(f => +f.concession > 0).map(f => f.sid));
  T['N-TS'] = { no: 'SS', title: 'Total actual student strength (all years)', head: ['Program', 'Male', 'Female', 'Total', 'Within state', 'Outside state', 'Outside country', 'Economically backward', 'Socially challenged (SC/ST/OBC)'],
    rows: (prog === 'all' ? progs() : [prog]).map(p => { const L = all.filter(s => s.prog === p); return [p, L.filter(s => s.gender === 'Male').length, L.filter(s => s.gender === 'Female').length, L.length, L.filter(s => !s.outside).length, L.filter(s => s.outside && !s.foreign).length, L.filter(s => s.foreign).length, L.filter(s => econ.has(s.id)).length, L.filter(sc).length]; }), note: 'Economically backward = students with a fee concession (Fees). Socially challenged from the category in student records.' };
  const gy = [0, 1, 2].map(k => Y(k));
  T['N-GO'] = { no: 'GO', title: `Placement and higher studies (${dur}-year programs)`, head: ['Academic year of graduation', 'First-year intake', 'Admitted', 'Graduating in minimum time', 'Placed', 'Median salary (₹ p.a.)', 'Higher studies'],
    rows: gy.map(ay => { const entry = ayAdd(ay, -(dur - 1)), coh = A.students.map(s => ({ ...s, ...stuInfo(s, c) })).filter(s => s.cohort === entry && (prog === 'all' || s.prog === prog)); const o = offers.filter(a => ayOf(a.offer.on || '') === ay && (a.kind || 'job') === 'job'), sids = [...new Set(o.map(a => a.sid))];
      return [ay, n0(intakeOf(c, entry) || ''), coh.length, coh.filter(s => { const r = resultOf(s.id, A.results); return r.any && r.backlogs === 0; }).length, sids.length, sids.length ? Math.round(median(sids.map(sid => Math.max(...o.filter(a => a.sid === sid).map(a => +a.offer.ctc || 0)))) * 100000).toLocaleString('en-IN') : '—', ay === CAY() ? Object.values(A.tpprof).filter(p => /higher/i.test(p.optOut || '')).length : '']; }) };
  const exp = s => +s.pf.experience || 0;
  T['N-FQE'] = { no: 'FSR / FQE', title: 'Faculty', head: ['Item', 'Value'], rows: [['Students (all years)', all.length], ['Regular faculty', fac.length], ['Student–faculty ratio', fac.length ? `${Math.round(all.length / fac.length * 10) / 10}:1` : '—'], ['Faculty with PhD', `${fac.filter(s => /award/i.test(s.pf.phd || '') || /ph\.?d/i.test(s.pf.qualification || '')).length} (${pc(fac.filter(s => /award/i.test(s.pf.phd || '') || /ph\.?d/i.test(s.pf.qualification || '')).length, fac.length)})`], ['Experience up to 8 years', fac.filter(s => exp(s) <= 8).length], ['Experience 8–15 years', fac.filter(s => exp(s) > 8 && exp(s) <= 15).length], ['Experience above 15 years', fac.filter(s => exp(s) > 15).length], ['Women faculty', fac.filter(s => /female/i.test(s.pf.gender || '')).length]] };
  const fys = [0, 1, 2].map(k => fyAdd(fyNow(), -k)), sp = (fy, h) => A.vouchers.filter(v => v.fy === fy && v.type !== 'income' && v.status !== 'void' && h(v.head || '')).reduce((t, v) => t + (+v.amount || 0), 0);
  T['N-FRU'] = { no: 'FRU', title: 'Financial resources: capital and operational expenditure', head: ['Item', ...fys], rows: [['Library (books, journals, e-resources)', ...fys.map(f => rs(sp(f, k => k === 'Library')))], ['New equipment and software', ...fys.map(f => rs(sp(f, k => k === 'Purchases')))], ['Annual capital expenditure', ...fys.map(f => rs(sp(f, k => capOrOp(k) === 'cap')))], ['Salaries', ...fys.map(f => rs(sp(f, k => k === 'Salaries')))], ['Maintenance of academic infrastructure, consumables', ...fys.map(f => rs(sp(f, k => /repairs|lab|electricity|internet/i.test(k))))], ['Seminars, conferences, workshops', ...fys.map(f => rs(sp(f, k => /events|honorarium|travel/i.test(k))))], ['Annual operational expenditure', ...fys.map(f => rs(sp(f, k => capOrOp(k) === 'op')))]], note: 'From Finance (expense vouchers by financial year, April–March).' };
  const rp = (fy, k) => RS.filter(r => r.fy === fy && r.type === k);
  T['N-RP'] = { no: 'RP', title: 'Research and professional practice', head: ['Item', ...fys], rows: [['Publications (journal, conference, book, chapter)', ...fys.map(f => RS.filter(r => r.fy === f && ['jour', 'conf', 'book', 'chap'].includes(r.type)).length)], ['In Scopus / Web of Science', ...fys.map(f => RS.filter(r => r.fy === f && ['jour', 'conf'].includes(r.type) && /scopus|web of science/i.test(r.index || '')).length)],
    ['Sponsored research: projects', ...fys.map(f => rp(f, 'proj').length)], ['Sponsored research: funding agencies', ...fys.map(f => new Set(rp(f, 'proj').map(r => r.agency).filter(Boolean)).size)], ['Sponsored research: amount received', ...fys.map(f => rs(rp(f, 'proj').reduce((t, r) => t + (+r.amount || 0), 0)))],
    ['Consultancy: projects', ...fys.map(f => rp(f, 'cons').length)], ['Consultancy: client organisations', ...fys.map(f => new Set(rp(f, 'cons').map(r => r.agency).filter(Boolean)).size)], ['Consultancy: amount received', ...fys.map(f => rs(rp(f, 'cons').reduce((t, r) => t + (+r.amount || 0), 0)))],
    ['Patents published', ...fys.map(f => rp(f, 'pat').filter(r => r.pstat === 'Published').length)], ['Patents granted', ...fys.map(f => rp(f, 'pat').filter(r => r.pstat === 'Granted').length)], ['Executive development / FDP programmes organised', ...fys.map(f => rp(f, 'event').length)]], note: 'From Research & development, by financial year (April–March).' };
  const pcs = c.pcs || {};
  T['N-OI'] = { no: 'OI', title: 'Outreach and inclusivity', head: ['Item', 'Value'], rows: [['Students from other states / countries (RD)', pc(all.filter(s => s.outside).length, all.length)], ['Women students (WD)', pc(all.filter(s => s.gender === 'Female').length, all.length)], ['Economically and socially challenged (ESCS)', pc(all.filter(s => econ.has(s.id) || sc(s)).length, all.length)],
    ['Lifts / ramps in buildings', pcs.ramps || '—'], ['Walking aids / wheelchairs', pcs.aids || '—'], ['Special toilets for differently abled', pcs.toilets || '—']] };
  return T;
}

/* ---------- table with corrections ---------- */
function applyOv(id, t) { const ov = (cfg().ov || {})[id] || {}; return t.rows.map((r, i) => r.map((v, j) => (`${i}_${j}` in ov ? { v: ov[`${i}_${j}`], ed: true } : { v }))); }
function tableHtml(id, t, editing) {
  const rows = applyOv(id, t);
  return `<div class="acctab"><div class="row" style="justify-content:space-between;align-items:baseline"><h4><span class="accno">Table ${esc(t.no)}</span> ${esc(t.title)}</h4>
    ${canEdit() ? `<button class="link sm" data-ac="${editing ? 'done' : 'edit'}:${id}">${editing ? 'Done' : 'Correct figures'}</button>` : ''}</div>
    <div class="scroll"><table class="staff acc"><thead><tr>${t.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
    ${rows.length ? rows.map((r, i) => `<tr>${r.map((c, j) => `<td${editing && j > 0 ? ` contenteditable="true" data-cell="${id}|${i}_${j}"` : ''} class="${c.ed ? 'ed' : ''}">${esc(editing && j > 0 ? (c.v === '—' ? '' : c.v ?? '') : n0(c.v))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${t.head.length}" class="mut">No records yet.</td></tr>`}</tbody></table></div>
    ${t.note ? `<p class="sm mut">${esc(t.note)}${Object.keys((cfg().ov || {})[id] || {}).length ? ' Cells with a dot were corrected by hand.' : ''}</p>` : ''}</div>`;
}
const CRIT = [
  ['c1', '1', 'Vision, Mission and Programme Educational Objectives', 50, []], ['c2', '2', 'Governance, Leadership and Financial Resources', 100, ['2.2.1', '2.2.1b', '2.3', '2.4']],
  ['c3', '3', 'Programme Outcomes and Course Outcomes', 100, ['3.1', '3.1.2', '3.2', '3.3.1', '3.3.2']], ['c4', '4', 'Curriculum and Learning Process', 125, ['4.a', '4.b']],
  ['c5', '5', 'Student Quality and Performance', 100, ['5A', '5.1', '5.2', '5.3', '5.4.1', '5.4.2', '5.4.a', '5.5', '5.6', '5.7']], ['c6', '6', 'Faculty Attributes and Contributions', 250, ['6.a', '6.1', '6.1.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.8', '6.9', '6.10', '6.11', '6.12']],
  ['c7', '7', 'Industry and International Connect', 100, ['7.1', '7.2', '7.3']], ['c8', '8', 'Infrastructure', 75, ['8.1', '8.2']], ['c9', '9', 'Alumni Performance and Connect', 50, ['9.a', '9.b']], ['c10', '10', 'Continuous Improvement', 50, ['10.3', 'SS']]];
const NARR = { c1: [['vision', 'Vision'], ['mission', 'Mission (one statement per line: M1, M2 …)'], ['peos', 'Programme Educational Objectives (one per line: PEO1, PEO2 …)'], ['diss', '1.3 How the vision, mission and PEOs are shared with stakeholders'], ['proc', '1.4 Process for defining them']],
  c2: [['gov', '2.1 Governance structure, service rules, policies, grievance redressal']], c3: [['coatt', '3.2–3.3 Assessment processes and tools (add anything beyond the automatic method below)']],
  c4: [['curr', '4.1 Curriculum structure and components'], ['learn', '4.2 Learning processes: methods, assisting weak and encouraging bright students']], c7: [['intl', '7.2 International connect']], c8: [['rooms', '8.1 Classrooms and learning facilities'], ['it', '8.3 IT infrastructure and LMS']],
  c9: [['alumni', '9.1–9.3 Alumni association, involvement and connect']], c10: [['ci', '10.1–10.2 Actions taken on outcomes; academic audit'], ['adm', '10.4 Quality of admitted students']] };

/* ---------- screens ---------- */
export default {
  render(el) {
    if (!seesAcc()) { el.innerHTML = empty('Accreditation reports are for the college admin, the principal and staff given the Accreditation switch in Roles & access.'); return; }
    if (!A || key !== S.cid) { el.innerHTML = '<p class="mut">Gathering data from every module…</p>'; reload(); return; }
    const x = ctx(), TB = [['home', 'Readiness'], ['nba', 'NBA SAR'], ['obe', 'CO–PO attainment'], ['nirf', 'NIRF data'], ['setup', 'Setup & registers']];
    el.innerHTML = `<div class="vhead"><div><h1>Accreditation · NBA &amp; NIRF</h1><p class="mut">Built from students, results, staff, finance, library, experts, mentoring, feedback and placement. Check, correct, print.</p></div>
      <div class="acts"><select id="acProg" aria-label="Program"><option value="all">All programs</option>${progs().map(p => `<option${prog === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select><button data-ac="reload">Refresh data</button><button class="pri" data-ac="print:${tab === 'nirf' ? 'nirf' : 'nba'}">Print ${tab === 'nirf' ? 'NIRF' : 'NBA SAR'}</button></div></div>
      ${tabs(TB, tab, 'data-act')}${tab === 'home' ? readiness(x) : tab === 'nba' ? nbaView(x) : tab === 'obe' ? obeView(x) : tab === 'nirf' ? nirfView(x) : setupView(x)}`;
  }
};
function readiness(x) {
  const { c, studs, fac } = x, f = (n, d) => (d ? Math.round(n / d * 100) : 0);
  const items = [
    ['Admission year of students', f(studs.filter(s => s.admYear).length, studs.length), 'students', 'Students → Edit'], ['Gender of students', f(studs.filter(s => s.gender).length, studs.length), 'students', 'Students'],
    ['Category of students', f(studs.filter(s => s.category).length, studs.length), 'students', 'Students'], ['Address (for state)', f(studs.filter(s => s.address).length, studs.length), 'students', 'Students'],
    ['Results published', f(studs.filter(s => resultOf(s.id, A.results).any).length, studs.length), 'examcell', 'Exam cell'], ['Faculty qualification in profile', f(fac.filter(s => s.pf.qualification).length, fac.length), 'people', 'Each faculty: My profile'],
    ['Faculty joining date and experience', f(fac.filter(s => s.pf.doj && s.pf.experience).length, fac.length), 'people', 'My profile'], ['Sanctioned intake entered', progs().length ? f(progs().filter(p => Object.keys((c.intake || {})[p] || {}).length).length, progs().length) : 0, 'setup', 'Setup'],
    ['Vision, mission, PEOs', ['vision', 'mission', 'peos'].filter(k => (c.narr || {})[k]).length * 33 + (((c.narr || {}).peos && (c.narr || {}).mission && (c.narr || {}).vision) ? 1 : 0), 'setup', 'NBA SAR → Criterion 1'],
    ['Programme outcomes set', outcomes(O.cfg).length ? 100 : 0, 'setup', 'Setup → OBE settings'], ['Courses with COs and mapping', (() => { const L = programCalc(S.classes || [], O, prog).list; return L.length ? Math.round(L.filter(r => r.ready).length / L.length * 100) : 0; })(), 'obe', 'Each faculty: My courses · CO–PO'], ['Finance vouchers this year', A.vouchers.some(v => v.fy === fyNow()) ? 100 : 0, 'finance', 'Finance'], ['Placement offers recorded', A.tpapps.some(a => a.offer) ? 100 : 0, 'placement', 'Training & Placement'],
    ['Research entries (R&D)', (A.pubs.length || (A.research || []).length) ? 100 : 0, 'research', 'Research & development'], ['Library catalogue', A.books.length ? 100 : 0, 'library', 'Library']];
  const avg = Math.round(items.reduce((a, i) => a + Math.min(100, i[1]), 0) / items.length);
  return `<div class="card tphero"><div class="tpring" style="--p:${avg};--s:96px"><b>${avg}</b><span>Ready</span></div><div><h2 style="margin:0">How complete the data is</h2><p class="mut">Each line shows how much of what NBA and NIRF ask for is already in the ERP. Fill the gaps in the module named, and the reports update by themselves.</p></div></div>
    <div class="card"><table class="staff"><thead><tr><th>Data</th><th>Complete</th><th>Where to fill it</th></tr></thead><tbody>${items.map(([t, v, , w]) => `<tr><td>${esc(t)}</td><td><span class="accbar"><i style="width:${Math.min(100, v)}%" class="${v >= 90 ? 'ok' : v >= 50 ? 'mid' : 'low'}"></i></span> ${Math.min(100, v)}%</td><td class="sm">${esc(w)}</td></tr>`).join('')}</tbody></table></div>`;
}
// Where each criterion's figures come from, so "Ask for an update" suggests the right people and opens the right page.
const ASKFROM = {
  c1: { what: 'vision, mission and PEO inputs', page: 'Accreditation', link: '#accred', perms: ['iqac', 'dean'] },
  c2: { what: 'income, expenditure and budget entries', page: 'Finance', link: '#finance', perms: ['accounts'] },
  c3: { what: 'course outcomes, CO–PO mapping and marks', page: 'My courses · CO–PO', link: '#obe', how: 'Fill your COs and mapping for each subject and enter all internal and end-semester marks.' },
  c4: { what: 'timetables, teaching plans and guest sessions', page: 'Timetable', link: '#timetable', perms: ['dean'] },
  c5: { what: 'results, placements and higher-studies records', page: 'Training & Placement', link: '#placement', perms: ['exams', 'tp', 'admissions'] },
  c6: { what: 'qualifications, experience and research entries', page: 'Research & development', link: '#research', perms: ['hr', 'hrhead', 'rnd'], how: 'Complete your profile (qualification, PhD, experience, joining date) and add every publication, project, consultancy and patent in Research & development.' },
  c7: { what: 'facilities, purchases and library records', page: 'Purchase', link: '#purchase', perms: ['purchase', 'library'] },
  c8: { what: 'first-year results and attainment records', page: 'Marks & exams', link: '#marks', perms: ['exams'] },
  c9: { what: 'mentoring, feedback and student support records', page: 'Mentor–mentee', link: '#mentoring', perms: ['dean'] },
  c10: { what: 'programme-specific records', page: 'Accreditation', link: '#accred', perms: ['iqac'] }
};
function nbaView(x) {
  const T = nba(x), c = cfg(), N = c.narr || {};
  return `<p class="sm mut">Format: NBA Self Assessment Report for management programmes (criteria and marks as published by NBA, 2024). Years: CAY = ${CAY()}, CAYm1 = ${Y(1)}, CAYm2 = ${Y(2)}.</p>
    ${CRIT.map(([id, no, name, marks, tids]) => `<details class="card acccrit" data-acc-c="${id}"${open.has(id) ? ' open' : ''}><summary><b>Criterion ${no}</b> ${esc(name)} <span class="tag">${marks} marks</span>${tids.length ? ` <span class="sm mut">${tids.length} table${tids.length > 1 ? 's' : ''} filled from the ERP</span>` : ''}</summary>
      ${(NARR[id] || []).map(([k, t]) => `<div class="accnarr"><label for="an_${k}">${esc(t)}</label>${canEdit() ? `<textarea id="an_${k}" data-narr="${k}" rows="${['vision'].includes(k) ? 2 : 4}">${esc(N[k] || '')}</textarea>` : `<p>${esc(N[k] || '—')}</p>`}</div>`).join('')}
      ${id === 'c1' ? peoMatrix(N) : ''}${tids.filter(t => T[t]).map(t => tableHtml(t, T[t], edit === t)).join('')}
      <div class="acts">${canEdit() && (NARR[id] || []).length ? '<button class="pri" data-ac="savenarr">Save text</button>' : ''}<button data-ac="pcrit:${id}">Print this criterion</button>${canEdit() ? `<button data-ac="ask:${id}">Ask for an update</button>` : ''}${tids.length ? `<button data-ac="ccsv:${id}">Download sheet (CSV)</button>` : ''}</div>${askBox('acc-' + id)}</details>`).join('')}`;
}
function peoMatrix(N) {
  const peos = String(N.peos || '').split('\n').filter(Boolean), ms = String(N.mission || '').split('\n').filter(Boolean); if (!peos.length || !ms.length) return '<p class="sm mut">Write the mission and PEOs (one per line) to get Table 1.5.1.</p>';
  const m = cfg().peoMap || {};
  return `<div class="acctab"><h4><span class="accno">Table 1.5.1</span> Mapping of PEOs with mission elements (3 high, 2 medium, 1 low, – none)</h4><div class="scroll"><table class="staff acc"><thead><tr><th>PEO</th>${ms.map((_, j) => `<th>M${j + 1}</th>`).join('')}</tr></thead><tbody>
    ${peos.map((_, i) => `<tr><td>PEO${i + 1}</td>${ms.map((_, j) => `<td>${canEdit() ? `<select data-peo="${i}_${j}" aria-label="PEO${i + 1} M${j + 1}">${['–', '1', '2', '3'].map(v => `<option${(m[`${i}_${j}`] || '–') === v ? ' selected' : ''}>${v}</option>`).join('')}</select>` : esc(m[`${i}_${j}`] || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
function obeView(x) {
  const T = nba(x), PC = programCalc(S.classes || [], O, prog);
  return `<div class="card"><h2>Courses</h2><p class="sm mut">Each faculty member fills COs and mapping for their subjects in My courses · CO–PO. Everything else is calculated.</p>
    <div class="scroll"><table class="staff"><thead><tr><th>Course</th><th>Class</th><th>Faculty</th><th>COs</th><th>Mapped</th><th>Marks found</th></tr></thead><tbody>
    ${PC.list.map(r => `<tr><td><b>${esc(r.sub.code)}</b> ${esc(r.sub.name || '')}</td><td class="sm">${esc(className(r.cls))}</td><td class="sm">${esc(((S.staff || []).find(s => s.id === r.sub.faculty) || {}).name || '—')}</td><td>${r.cos.length}</td><td>${r.ready ? pill('Yes', 'tl') : pill('Not yet', 'wip')}</td><td class="sm">${r.comps.filter(k => r.A[k]).map(k => esc(examName(k))).join(', ') || '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">No subjects in Classes & subjects yet.</td></tr>'}</tbody></table></div>
    ${canEdit() ? '<div class="acts"><button data-ac="nudge">Remind faculty who have not mapped</button></div>' : ''}</div>
    ${['3.3.2', '3.3.1', '3.2', '3.1.2'].map(id => `<div class="card">${tableHtml(id, T[id], edit === id)}</div>`).join('')}`;
}
function nirfView(x) {
  const T = nirf(x);
  return `<p class="sm mut">NIRF data capturing format (colleges): Teaching, Learning &amp; Resources (SS, FSR, FQE, FRU), Graduation Outcomes (GPH, GUE, GMS), Outreach &amp; Inclusivity (RD, WD, ESCS, PCS). Perception is surveyed by NIRF.</p>
    ${Object.entries(T).map(([id, t]) => `<div class="card">${tableHtml(id, t, edit === id)}</div>`).join('')}`;
}
function setupView(x) {
  const c = cfg(), P = progs(), yrs = [0, 1, 2, 3, 4, 5].map(Y), ce = canEdit() ? '' : ' disabled';
  const oc = O.cfg, types = Object.keys(oc.comps), outs = outcomes(oc);
  const obeForm = `<form id="acObe" class="card fgrid"><h2 class="wide">OBE settings (CO–PO attainment)</h2>
    <div class="wide"><label>Programme outcomes (one per line)</label><textarea name="pos" rows="6"${ce}>${esc((oc.pos.length ? oc.pos : []).join('\n'))}</textarea>${!oc.pos.length && canEdit() ? '<button type="button" class="link sm" data-ac="pos-mgmt">Fill NBA management POs</button>' : ''}</div>
    <div class="wide"><label>Programme specific outcomes (one per line)</label><textarea name="psos" rows="3"${ce}>${esc(oc.psos.join('\n'))}</textarea></div>
    <div class="wide"><label>Exams: internal or external</label><div class="chks">${types.map(k => `<label>${esc(examName(k))} <select name="comp_${esc(k)}"${ce}>${[['int', 'Internal'], ['ext', 'External'], ['off', 'Not used']].map(([v, t]) => `<option value="${v}"${oc.comps[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div></div>
    <div><label>Internal weightage %</label><input name="int" type="number" min="0" max="100" value="${oc.int}"${ce}></div><div><label>External weightage %</label><input name="ext" type="number" min="0" max="100" value="${oc.ext}"${ce}></div>
    <div><label>Target marks %</label><input name="target" type="number" min="1" max="100" value="${oc.target}"${ce}></div>
    <div><label>Level 3 if at least … % of students reach it</label><input name="l3" type="number" min="1" max="100" value="${oc.l3}"${ce}></div><div><label>Level 2 at … %</label><input name="l2" type="number" min="1" max="100" value="${oc.l2}"${ce}></div><div><label>Level 1 at … %</label><input name="l1" type="number" min="1" max="100" value="${oc.l1}"${ce}></div>
    <div><label>Direct %</label><input name="direct" type="number" min="0" max="100" value="${oc.direct}"${ce}></div><div><label>Indirect %</label><input name="indirect" type="number" min="0" max="100" value="${oc.indirect}"${ce}></div>
    <div><label>“Almost attained” from</label><input name="b0" type="number" min="0" max="3" step="0.01" value="${oc.bands[0]}"${ce}></div><div><label>“Partially attained” from</label><input name="b1" type="number" min="0" max="3" step="0.01" value="${oc.bands[1]}"${ce}></div>
    <div class="wide"><label>Surveys for indirect attainment (% satisfied for each outcome, and weight)</label><div class="scroll"><table class="staff"><thead><tr><th>Survey</th><th>Weight</th>${outs.map(o => `<th>${o.k}</th>`).join('')}</tr></thead><tbody>
      ${[...(oc.surveys.length ? oc.surveys : [{ n: 'Programme exit survey', w: .5 }, { n: 'Alumni survey', w: 1 }, { n: 'Employer survey', w: 1 }, { n: 'Parent survey', w: .5 }])].map((sv, i) => `<tr><td><input name="sv_n_${i}" value="${esc(sv.n || '')}"${ce}></td><td><input name="sv_w_${i}" type="number" step="0.1" min="0" max="5" value="${esc(sv.w ?? 1)}" style="width:70px"${ce}></td>${outs.map(o => `<td><input name="sv_${i}_${o.k}" type="number" min="0" max="100" value="${esc((sv.po || {})[o.k] ?? '')}" style="width:64px"${ce}></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="sm mut">Course exit surveys come from Student feedback automatically; these are the programme-level surveys.</p>${addonsOf(S.college).includes('surveys') ? `<label class="chk"><input type="checkbox" name="autoSv"${O.raw.autoSurveys ? ' checked' : ''}${ce}> Take these figures from the Stakeholder surveys tab automatically (exit, alumni, employer and parent surveys with questions linked to outcomes)</label>` : ''}</div>
    ${canEdit() ? '<div class="wide"><button class="pri">Save OBE settings</button></div>' : ''}</form>`;
  return obeForm + `<form id="acSetup" class="card fgrid"><h2 class="wide">Institution and programmes</h2>
    <div><label>Home state (for students from outside the state)</label><input name="homeState" value="${esc(c.homeState || 'Maharashtra')}"${ce}></div>
    <div><label>NBA / NIRF coordinator</label><input name="coord" value="${esc(c.coord || '')}" placeholder="Name, designation, mobile, email"${ce}></div>
    <div class="wide"><label>Sanctioned (approved) intake per year</label><div class="scroll"><table class="staff"><thead><tr><th>Program</th><th>Years</th>${yrs.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>
      ${P.map(p => `<tr><td><b>${esc(p)}</b></td><td><input type="number" min="1" max="6" name="dur_${esc(p)}" value="${durationOf(p, c)}" style="width:64px"${ce}></td>${yrs.map(y => `<td><input type="number" min="0" name="in_${esc(p)}|${y}" value="${esc(((c.intake || {})[p] || {})[y] ?? '')}" style="width:84px"${ce}></td>`).join('')}</tr>`).join('') || '<tr><td colspan="8" class="mut">Add classes with a program first.</td></tr>'}</tbody></table></div></div>
    <h3 class="wide">Facilities for differently abled students (NIRF PCS)</h3>
    ${[['ramps', 'Lifts / ramps in buildings'], ['aids', 'Walking aids / wheelchairs'], ['toilets', 'Special toilets']].map(([k, t]) => `<div><label>${t}</label><select name="pcs_${k}"${ce}>${['', 'Yes, in all buildings', 'Yes, in more than 80% of buildings', 'Yes, in more than 40% of buildings', 'Not available'].map(o => `<option${((c.pcs || {})[k] || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select></div>`).join('')}
    ${canEdit() ? '<div class="wide"><button class="pri">Save setup</button></div>' : ''}</form>
    <div class="card"><h2>Research register (NBA 6.9)</h2>
      ${canEdit() ? `<form id="acPub" class="fgrid"><div><label>Faculty</label><select name="faculty">${x.fac.map(s => `<option>${esc(s.name)}</option>`).join('')}</select></div><div class="wide"><label>Title</label><input name="title" required maxlength="200"></div><div><label>Journal / conference</label><input name="venue" required maxlength="150"></div><div><label>Year</label><input name="year" type="number" min="1990" max="2100" value="${today().slice(0, 4)}"></div><div><label>Indexed in</label><select name="index">${['UGC-CARE', 'Scopus', 'Web of Science', 'Peer reviewed', 'Conference proceedings', 'Book / chapter', 'Other'].map(o => `<option>${o}</option>`).join('')}</select></div><div><label>ISSN / ISBN</label><input name="issn" maxlength="30"></div><div style="align-self:end"><button class="pri">Add</button></div></form>` : ''}
      <table class="staff"><thead><tr><th>Faculty</th><th>Title</th><th>Journal</th><th>Year</th><th>Indexed</th><th></th></tr></thead><tbody>${A.pubs.map(p => `<tr><td>${esc(p.faculty)}</td><td>${esc(p.title)}</td><td>${esc(p.venue)}</td><td>${esc(p.year)}</td><td>${esc(p.index || '')}</td><td>${canEdit() ? `<button class="link sm" data-ac="delpub:${p.id}">Remove</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">No publications yet.</td></tr>'}</tbody></table>
      <div class="acts"><button data-ac="pubcsv">Download CSV</button></div></div>`;
}

/* ---------- print: an A4 copy laid out like the NBA / NIRF formats ---------- */
function printReport(kind, only) {
  const x = ctx(), c = cfg(), col = S.college || {}, N = c.narr || {}, T = kind === 'nirf' ? nirf(x) : nba(x), head = (S.staff || []).find(s => s.level === 'principal') || (S.staff || []).find(s => s.level === 'admin') || {};
  const logo = col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="" class="lg">` : '';
  const tbl = (id, t) => { const rows = applyOv(id, t); return `<table><caption>Table ${esc(t.no)}: ${esc(t.title)}</caption><thead><tr>${t.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map(v => `<td>${esc(n0(v.v))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${t.head.length}">No records</td></tr>`}</tbody></table>${t.note ? `<p class="src">Source: ${esc(t.note)}</p>` : ''}`; };
  const para = k => N[k] ? `<div class="para">${esc(N[k]).replace(/\n/g, '<br>')}</div>` : '<p class="todo">To be written.</p>';
  const progName = prog === 'all' ? progs().join(', ') : prog;
  let body = `<section class="cover">${logo}<h1>${esc(col.name || '')}</h1><p>${esc([col.address, col.city].filter(Boolean).join(', '))}</p>
    <h2>${kind === 'nirf' ? 'NIRF Data Capturing Report' : 'Self Assessment Report (SAR)'}</h2><p class="big">${kind === 'nirf' ? 'National Institutional Ranking Framework' : 'National Board of Accreditation'}</p>
    <p>Programme(s): <b>${esc(progName || '—')}</b></p><p>Current academic year (CAY): <b>${CAY()}</b> · Prepared on ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p></section>`;
  if (kind === 'nirf') body += `<section><h2>Part A: Institutional information</h2><table><tbody><tr><th>Name of the institution</th><td>${esc(col.name || '')}</td></tr><tr><th>Address</th><td>${esc([col.address, col.city].filter(Boolean).join(', '))}</td></tr><tr><th>Head of the institution</th><td>${esc(head.name || '')}</td></tr><tr><th>Coordinator</th><td>${esc(c.coord || '')}</td></tr></tbody></table></section>
    <section><h2>Part B: Parameters</h2>${Object.entries(T).map(([id, t]) => tbl(id, t)).join('')}<p class="src">Perception (PR) is collected by NIRF directly from employers and academic peers.</p></section>`;
  else {
    if (!only) body += `<section><h2>Part A: Institutional information</h2><table><tbody><tr><th>Name and address of the institution</th><td>${esc(col.name || '')}, ${esc([col.address, col.city].filter(Boolean).join(', '))}</td></tr><tr><th>Type</th><td>${esc(col.type || '')}</td></tr><tr><th>Programmes</th><td>${esc(progs().join(', '))}</td></tr><tr><th>Head of the institution</th><td>${esc(head.name || '')} · ${esc(head.role || '')}</td></tr><tr><th>NBA coordinator</th><td>${esc(c.coord || '')}</td></tr><tr><th>Contact</th><td>${esc([col.phone, col.email, col.website].filter(Boolean).join(' · '))}</td></tr></tbody></table>
      <h3>Criteria summary</h3><table><thead><tr><th>Criterion</th><th>Title</th><th>Marks</th></tr></thead><tbody>${CRIT.map(([, no, n, m]) => `<tr><td>${no}</td><td>${esc(n)}</td><td>${m}</td></tr>`).join('')}<tr><th></th><th>Total</th><th>1000</th></tr></tbody></table></section>`;
    for (const [id, no, name, marks, tids] of CRIT.filter(c => !only || c[0] === only)) body += `<section><h2>Criterion ${no}: ${esc(name)} <small>(${marks})</small></h2>${(NARR[id] || []).map(([k, t]) => `<h3>${esc(t.replace(/ \(one.*\)$/, ''))}</h3>${para(k)}`).join('')}${id === 'c1' ? (() => { const peos = String(N.peos || '').split('\n').filter(Boolean), ms = String(N.mission || '').split('\n').filter(Boolean), m = c.peoMap || {}; return peos.length && ms.length ? `<table><caption>Table 1.5.1: Mapping of PEOs with mission elements</caption><thead><tr><th>PEO</th>${ms.map((_, j) => `<th>M${j + 1}</th>`).join('')}</tr></thead><tbody>${peos.map((_, i) => `<tr><td>PEO${i + 1}</td>${ms.map((_, j) => `<td>${esc(m[`${i}_${j}`] || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''; })() : ''}${tids.filter(t => T[t]).map(t => tbl(t, T[t])).join('')}</section>`;
    if (!only) body += `<section class="decl"><h2>Declaration</h2><p>The head of the institution confirms that the information in this report is true to the best of their knowledge, and that the institution will make the supporting records available to the visiting team.</p><div class="sig"><div>NBA coordinator</div><div>Head of the institution<br>${esc(head.name || '')}</div></div></section>`;
  }
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups for this site to print.', true); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(kind === 'nirf' ? 'NIRF data' : 'NBA SAR')} · ${esc(col.short || col.name || '')}</title><style>
    @page{size:A4;margin:16mm 14mm 18mm}@page{@bottom-center{content:"Page " counter(page);font:10px system-ui;color:#555}}
    body{font:11.5pt/1.5 "Times New Roman",Georgia,serif;color:#111;margin:0}h1,h2,h3,caption,th{font-family:Arial,Helvetica,sans-serif}
    section{page-break-before:always}section.cover{page-break-before:auto;text-align:center;padding-top:40mm}.cover .lg{height:90px}.cover h1{font-size:22pt;margin:14px 0 4px}.cover h2{font-size:20pt;margin:40px 0 6px;color:#0F1E4A}.cover .big{font-size:14pt;margin:0 0 30px}
    h2{font-size:14pt;color:#0F1E4A;border-bottom:2px solid #0F1E4A;padding-bottom:4px;margin:0 0 10px}h2 small{font-weight:400;color:#555}h3{font-size:11.5pt;margin:14px 0 4px}
    table{width:100%;border-collapse:collapse;margin:8px 0 4px;font-size:10pt;page-break-inside:auto}tr{page-break-inside:avoid}th,td{border:1px solid #333;padding:4px 6px;text-align:left;vertical-align:top}th{background:#E8ECF5}
    caption{text-align:left;font-weight:700;font-size:10.5pt;padding:6px 0 4px}.src{font-size:9pt;color:#444;margin:0 0 10px}.para{text-align:justify}.todo{color:#999;font-style:italic}
    .sig{display:flex;justify-content:space-between;margin-top:60px}.sig div{border-top:1px solid #111;padding-top:6px;min-width:200px;text-align:center}
    @media screen{body{max-width:190mm;margin:20px auto;background:#fff}section{border-top:1px dashed #bbb;padding-top:16px;margin-top:24px}}</style></head><body>${body}</body></html>`);
  w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 400);
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  if (S.view !== 'accred') return;
  const t = e.target.closest('[data-act]'); if (t) { tab = t.dataset.act; edit = ''; rr(); return; }
  const b = e.target.closest('[data-ac]'); if (!b) return; const [a, id] = b.dataset.ac.split(/:(.*)/s);
  try {
    if (a === 'reload') { A = null; rr(); }
    if (a === 'print') printReport(id);
    if (a === 'pcrit') printReport('nba', id);
    if (a === 'ask') { const cr = CRIT.find(c => c[0] === id), src = ASKFROM[id] || {}, pre = (S.staff || []).filter(s => s.active && s.id !== S.uid && ((s.perms || []).some(p => (src.perms || []).includes(p)))).map(s => s.id);
      askToggle('acc-' + id, { title: `NBA Criterion ${cr[1]}: please update ${src.what || 'your records'}`, page: src.page || 'the ERP', link: src.link || '', src: 'accred', msg: `For the NBA Self Assessment Report, Criterion ${cr[1]} (${cr[2]}) needs ${src.what || 'up-to-date records'}. ${src.how || 'Please update them in the ERP; the report fills itself from there.'}`, pre }); rr(); }
    if (a === 'ccsv') { const cr = CRIT.find(c => c[0] === id), T = nba(ctx()), out = []; for (const t of cr[4].filter(t => T[t])) { const tb = T[t], rows = applyOv(t, tb); out.push([`Table ${tb.no}: ${tb.title}`], tb.head, ...rows.map(r => r.map(v => n0(v.v))), []); } csv(`NBA-criterion-${cr[1]}.csv`, out); }
    if (a === 'edit') { edit = id; rr(); }
    if (a === 'done') { edit = ''; rr(); }
    if (a === 'savenarr') { const narr = { ...(cfg().narr || {}) }; for (const el of document.querySelectorAll('[data-narr]')) narr[el.dataset.narr] = el.value.trim().slice(0, 6000); await save({ narr }); toast('Saved.'); rr(); }
    if (a === 'pos-mgmt') { const t = document.querySelector('#acObe [name=pos]'); if (t) t.value = NBA_POS_MGMT.join('\n'); }
    if (a === 'nudge') { const L = programCalc(S.classes || [], O, prog).list.filter(r => !r.ready && r.sub.faculty), who = [...new Set(L.map(r => r.sub.faculty))];
      if (!who.length) { toast('Every course with a faculty is mapped.'); return; }
      const { postNews } = await import('../tpnews.js?v=202612251149'); await postNews({ kind: 'notice', title: 'Please set COs and CO–PO mapping for your subjects', text: 'Open My courses · CO–PO from the Academics menu. It takes a few minutes per subject.', aud: who.map(u => 'uid:' + u), link: '#obe', until: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) }); toast(`Reminder sent to ${who.length} faculty.`); }
    if (a === 'delpub') { await deleteDoc(D('accpubs', id)); A.pubs = A.pubs.filter(p => p.id !== id); rr(); }
    if (a === 'pubcsv') csv('research-publications.csv', [['Faculty', 'Title', 'Journal / conference', 'Year', 'Indexed in', 'ISSN / ISBN'], ...A.pubs.map(p => [p.faculty, p.title, p.venue, p.year, p.index, p.issn])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('toggle', e => { const d = e.target; if (S.view === 'accred' && d.dataset && d.dataset.accC) { if (d.open) open.add(d.dataset.accC); else open.delete(d.dataset.accC); } }, true);
document.addEventListener('change', async e => {
  if (S.view !== 'accred') return;
  if (e.target.id === 'acProg') { prog = e.target.value; rr(); }
  if (e.target.dataset.peo) { try { await save({ peoMap: { ...(cfg().peoMap || {}), [e.target.dataset.peo]: e.target.value } }); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('focusout', async e => {
  const c = e.target.closest && e.target.closest('[data-cell]'); if (!c || S.view !== 'accred') return;
  const [tid, k] = c.dataset.cell.split('|'), v = c.textContent.trim().replace(/^—\s*/, '').slice(0, 200), ov = { ...(cfg().ov || {}) }; ov[tid] = { ...(ov[tid] || {}), [k]: v };
  try { await save({ ov }); c.classList.add('ed'); } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'accred') return; const f = e.target;
  try {
    if (f.id === 'acSetup') {
      e.preventDefault(); const intake = {}, dur = {}, pcs = {};
      for (const i of f.querySelectorAll('[name^=in_]')) { if (i.value === '') continue; const [p, y] = i.name.slice(3).split('|'); (intake[p] = intake[p] || {})[y] = +i.value; }
      for (const i of f.querySelectorAll('[name^=dur_]')) dur[i.name.slice(4)] = +i.value || 3;
      for (const i of f.querySelectorAll('[name^=pcs_]')) pcs[i.name.slice(4)] = i.value;
      await save({ homeState: f.homeState.value.trim() || 'Maharashtra', coord: f.coord.value.trim().slice(0, 200), intake, dur, pcs }); toast('Setup saved. The reports use it now.'); rr();
    }
    if (f.id === 'acObe') {
      e.preventDefault(); const num = k => +f[k].value || 0, lines = k => f[k].value.split('\n').map(t => t.trim()).filter(Boolean).slice(0, 20);
      const comps = {}; for (const i of f.querySelectorAll('[name^=comp_]')) comps[i.name.slice(5)] = i.value;
      const pos = lines('pos'), psos = lines('psos'), outs = [...pos.map((_, i) => 'PO' + (i + 1)), ...psos.map((_, i) => 'PSO' + (i + 1))], surveys = [];
      for (let i = 0; f['sv_n_' + i]; i++) { const n = f['sv_n_' + i].value.trim(); if (!n) continue; const po = {}; for (const k of outs) { const el = f[`sv_${i}_${k}`]; if (el && el.value !== '') po[k] = +el.value; } surveys.push({ n, w: +f['sv_w_' + i].value || 0, po }); }
      if (num('int') + num('ext') !== 100 || num('direct') + num('indirect') !== 100) { toast('Internal + external, and direct + indirect, must each add up to 100.', true); return; }
      const autoSurveys = !!(f.autoSv && f.autoSv.checked);
      const rec = { autoSurveys, pos, psos, comps, int: num('int'), ext: num('ext'), target: num('target'), l3: num('l3'), l2: num('l2'), l1: num('l1'), direct: num('direct'), indirect: num('indirect'), bands: [+f.b0.value || 2.81, +f.b1.value || 2.41], surveys, at: Date.now(), by: S.uid };
      await setDoc(D('accred', 'obe'), rec); O.cfg = cfgOf(rec); O.raw = rec; toast('OBE settings saved. Every course recalculates now.'); rr();
    }
    if (f.id === 'acPub') {
      e.preventDefault(); const p = { faculty: f.faculty.value, title: f.title.value.trim(), venue: f.venue.value.trim(), year: f.year.value, index: f.index.value, issn: f.issn.value.trim(), at: Date.now(), by: S.uid };
      const r = await addDoc(C('accpubs'), p); A.pubs.push({ id: r.id, ...p }); f.reset(); toast('Added.'); rr();
    }
  } catch (x) { toast(errMsg(x), true); }
});
