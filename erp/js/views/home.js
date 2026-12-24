// Home — one screen that tells each person exactly what needs doing.
import { pendingCourses } from './obe.js?v=202612240736';
import { newsBanner, mountNews } from '../tpnews.js?v=202612240736';
import { shownAs } from '../core.js?v=202612240736';
import { isSoon } from '../modpick.js?v=202612240736';
import { S, esc, virtual, isTeacher, today, fmt, hrs, entry, activeStaff, lvlName, lvlOf, isApprover, isHod, isManager, profilePct, ALL_FIELDS, filled, setting, av } from '../core.js?v=202612240736';
import { missingDays } from './daily.js?v=202612240736';
import { setupChecklist, atRisk, moneyGlance } from '../insights.js?v=202612240736';
import { loadInbox, inboxCount } from './approvals.js?v=202612240736';
import { todaysClasses } from './timetable.js?v=202612240736';
import { pendingForMe } from './leave.js?v=202612240736';
import { visibleNotices, noticeHtml } from './notices.js?v=202612240736';
import { myOnboard, selfView, obTodo, loadOnboard, canSeeAll, obCached } from './onboarding.js?v=202612240736';
import { loadTasks, openCount } from './tasks.js?v=202612240736';
import { dutyCard } from '../examduty.js?v=202612240736';
import { loadHelp, queueOpen, myCats } from './helpdesk.js?v=202612240736';
import { hasPhoto, photoPrompt, photoKnown } from '../photo.js?v=202612240736';
import { rr } from '../money.js?v=202612240736';

const MODULES = [
  ['daily', 'Daily activity', 'Log the day in two minutes', 1], ['team', 'Team activity', 'Who did what, by date and department', 1], ['leave', 'Leave', 'Apply, approve, balances', 1],
  ['notices', 'Notices', 'Circulars and announcements', 1], ['directory', 'Directory', 'Everyone, by department', 1], ['profile', 'My profile', 'Personal and service details', 1],
  ['students', 'Students', 'Records, parents, CSV import, promotion', 1], ['classes', 'Classes & subjects', 'Programs, semesters, faculty', 1], ['attendance', 'Attendance', 'Lecture-wise, in seconds', 1],
  ['marks', 'Marks & exams', 'Internal, mid and end-semester, result sheet', 1], ['reports', 'Reports', 'Parent report cards, staff reports', 1], ['appraisal', 'Performance appraisal', 'Self → HOD → Principal', 1],
  ['recruitment', 'Recruitment', 'Openings → interviews → hiring', 1], ['admissions', 'Admissions', 'Enquiries to enrolment', 1], ['timetable', 'Timetable', 'Classes, rooms, faculty load', 1],
  ['fees', 'Fees & accounts', 'Fee plans, receipts, dues, reminders', 1], ['finance', 'Finance', 'Vouchers, budget, approvals, day book', 1], ['payroll', 'Payroll', 'Salary, PF, PT, TDS, payslips', 1],
  ['purchase', 'Purchase', 'Request → approve → PO → received → paid', 1], ['mentoring', 'Mentor–mentee', 'Meetings, concerns, follow-ups', 1], ['experts', 'Visiting experts', 'Guest lectures, workshops, honorarium', 1],
  ['library', 'Library', 'Catalogue, issue and return', 1], ['approvals', 'Approvals', 'Everything waiting on you, in one place', 1],
  ['tasks', 'Tasks', 'Assign, track, close; overdue flagged', 1], ['onboarding', 'New staff joining', 'Nine steps from HR entry to full access', 1], ['documents', 'Documents & experience', 'Verified files, ready for any visit', 1],
  ['idcards', 'Smart ID cards', 'QR cards, scan station, offers', 1], ['examcell', 'Exam cell', 'Schedule, seating, hall tickets, DivyaDrishti', 1], ['tests', 'Online tests', 'Question bank, random papers, auto-marking', 1], ['roles', 'Roles & access', 'Designations and the modules each role opens', 1]
];
// Today's brief: a few plain sentences about what needs attention, built from data already on screen.
function brief() {
  const me = S.me, T = today(), out = [], virt = virtual();
  const close = +setting('closeHour') || 21, h = new Date().getHours();
  if (!virt && !entry(me.emp, T)) out.push(h >= 17 ? `Your log for today is open until ${close > 12 ? close - 12 : close} PM.` : 'Your log for today opens at 5 PM.');
  const lead = isApprover(me) || isHod(me) || virt;
  if (lead) {
    const scope = activeStaff().filter(s => virt || isApprover(me) || s.dept === me.dept), left = scope.filter(s => !entry(s.emp, T));
    if (scope.length) out.push(left.length ? `${scope.length - left.length} of ${scope.length} ${isHod(me) && !isApprover(me) ? 'in your department' : 'staff'} have filed today${left.length <= 3 ? `; still to file: ${left.map(s => esc((s.name || '').split(' ')[0])).join(', ')}` : ''}.` : `Everyone ${isHod(me) && !isApprover(me) ? 'in your department ' : ''}has filed today.`);
    const todo = pendingForMe().length; if (todo) out.push(`<a href="#leave">${todo} leave request${todo > 1 ? 's need' : ' needs'} your decision.</a>`);
    loadInbox(); const more = inboxCount() - todo; if (more > 0) out.push(`<a href="#approvals">${more} more approval${more > 1 ? 's' : ''} waiting (purchases, expenses, expert sessions).</a>`);
  }
  if (canSeeAll()) { loadOnboard(); const ob = obTodo().length; if (ob) out.push(`<a href="#onboarding">${ob} new-staff joining step${ob > 1 ? 's' : ''} waiting for you.</a>`); }
  if (myCats().length) { loadHelp(); const hq = queueOpen(); if (hq) out.push(`<a href="#helpdesk">${hq} helpdesk ticket${hq > 1 ? 's' : ''} open in your queue.</a>`); }
  loadTasks(); const tk = openCount(); if (tk && !virt) out.push(`<a href="#tasks">${tk} open task${tk > 1 ? 's' : ''} assigned to you.</a>`);
  const ns = visibleNotices().filter(n => (n.at || 0) > Date.now() - 864e5).length; if (ns) out.push(`<a href="#notices">${ns} new notice${ns > 1 ? 's' : ''} today.</a>`);
  return out.length ? `<p class="brief">${out.join(' ')}</p>` : '';
}

// Faculty: subjects whose course outcomes and CO–PO mapping are not filled yet.
let obePend = null;
const obeAsk = () => obePend && obePend.length ? `<div class="card photoask"><div class="pa-ic" aria-hidden="true">◇</div><div style="flex:1"><h2 style="margin:0">Set course outcomes for ${obePend.length} subject${obePend.length > 1 ? 's' : ''}</h2><p class="mut" style="margin:4px 0 10px">${obePend.slice(0, 4).map(x => esc(x.s.code + ' ' + (x.s.name || ''))).join(', ')}. Write the COs and map them to the programme outcomes; attainment for NBA is then worked out from your marks.</p><a class="btn pri" href="#obe">Open My courses · CO–PO</a></div></div>` : '';
export default {
  render(el) {
    const me = S.me, T = today(), mine = entry(me.emp, T), miss = missingDays(), pct = profilePct(S.profile || {}), emptyF = ALL_FIELDS.filter(f => !filled(S.profile, f[0])).length;
    if (!virtual() && !photoKnown()) hasPhoto().then(h => { if (!h || !(photoKnown() || {}).sign) rr(); });
    if (!virtual()) mountNews(rr);
    if (!virtual() && isTeacher(S.me) && obePend === null) { obePend = []; pendingCourses().then(L => { obePend = L; if (L.length) rr(); }).catch(() => {}); }
    if (obCached() === null && !virtual()) myOnboard().then(o => { if (o) rr(); });
    const obMine = obCached() && obCached().stage !== 'ready' ? obCached() : null;
    const todo = pendingForMe(), myPend = S.leaves.filter(l => l.uid === S.uid && l.status.startsWith('pending')).length;
    const h = new Date().getHours(), hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const scope = activeStaff().filter(s => isApprover(me) || (isHod(me) && s.dept === me.dept));
    const filed = scope.filter(s => entry(s.emp, T)).length;
    const ns = visibleNotices().slice(0, 3);
    const virt = virtual(), myCls = S.classes.filter(c => c.classTeacher === S.uid || (c.subjects || []).some(x => x.faculty === S.uid));
    el.innerHTML = `
    <section class="hero card">
      <div><p class="kick">${fmt(T, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hello}, ${esc((shownAs().name || '').split(' ')[0])}</h1>
        <p class="mut">${esc(virt ? 'College admin' : lvlName(me))}${me.dept ? ' · ' + esc(me.dept) : ''} · ${esc(setting('orgName'))}</p>${brief()}</div>
      ${virt ? `<a class="todaybtn done" href="#approvals"><b>✔ Approvals</b><span>Everything waiting at this college</span></a>` : `<a class="todaybtn ${mine ? 'done' : ''}" href="#daily">${mine ? `<b>✓ Today filed</b><span>${+hrs(mine).toFixed(1)} h · ${(mine.tasks || []).length} tasks · tap to edit</span>` : `<b>File today's activity →</b><span>Takes two minutes</span>`}</a>`}
    </section>
    <div class="acts4">${virt ? '' : `
      <a class="card act ${miss.length ? 'warn' : 'good'}" href="#daily"><span class="sm mut">This week's log</span><b>${miss.length ? miss.length + ' day' + (miss.length > 1 ? 's' : '') + ' missing' : 'All filed ✓'}</b><span class="sm">${miss.length ? miss.slice(0, 3).map(d => fmt(d)).join(', ') + (miss.length > 3 ? '…' : '') : 'Last 7 working days complete'}</span></a>
      <a class="card act ${pct < 100 ? 'warn' : 'good'}" href="#profile"><span class="sm mut">My profile</span><b>${pct}% complete</b><div class="bar"><i style="width:${pct}%"></i></div><span class="sm">${emptyF ? emptyF + ' details to add' : 'All details filled'}</span></a>
      <a class="card act" href="#leave"><span class="sm mut">Leave</span><b>${myPend ? myPend + ' request' + (myPend > 1 ? 's' : '') + ' pending' : 'Apply for leave'}</b><span class="sm">${(setting('leaveTypes') || []).filter(t => +t.quota).slice(0, 2).map(t => t.code).join(' · ')} balances inside</span></a>
      ${isApprover(me) || isHod(me) ? `<a class="card act ${todo.length ? 'warn' : ''}" href="#leave"><span class="sm mut">Approvals</span><b>${todo.length ? todo.length + ' waiting for you' : 'Nothing waiting'}</b><span class="sm">Leave requests from your ${isApprover(me) ? 'institute' : 'department'}</span></a>`
        : `<a class="card act" href="#notices"><span class="sm mut">Notices</span><b>${visibleNotices().length} active</b><span class="sm">Circulars for you</span></a>`}`}
      ${isTeacher(S.me) && !virt ? `<a class="card act" href="#attendance"><span class="sm mut">My classes</span><b>${myCls.length} class${myCls.length === 1 ? '' : 'es'}</b><span class="sm">Mark attendance · enter marks</span></a>` : ''}
      ${virt ? `<a class="card act" href="#people"><span class="sm mut">Staff</span><b>${S.staff.filter(s => s.active).length} accounts</b><span class="sm">Manage people</span></a><a class="card act" href="#classes"><span class="sm mut">Academics</span><b>${S.classes.length} classes</b><span class="sm">Classes, students, reports</span></a>` : ''}
    </div>
    ${newsBanner()}${virtual() ? '' : dutyCard(rr)}${photoPrompt()}${isSoon('obe') ? '' : obeAsk()}${obMine ? selfView(obMine, true) : ''}${setupChecklist()}${moneyGlance()}${todaysClasses()}${atRisk()}
    ${scope.length ? `<section class="card teamtoday"><div class="row" style="justify-content:space-between"><h2>${isApprover(me) ? 'Institute' : esc(me.dept || 'Department')} today</h2><a href="#team">Open team dashboard →</a></div>
      <div class="ttrow"><div class="ringS" style="--p:${Math.round(filed / scope.length * 100)}"><b>${filed}/${scope.length}</b></div>
      <div class="faces">${scope.slice(0, 40).map(s => `<span class="face ${entry(s.emp, T) ? 'on' : ''}" title="${esc(s.name)} · ${entry(s.emp, T) ? 'filed' : 'not filed yet'}">${av(s.emp, s.name, 36)}</span>`).join('')}</div></div></section>` : ''}
    <section><div class="row" style="justify-content:space-between;margin-top:26px"><h2>Latest notices</h2><a href="#notices">All notices →</a></div>${ns.length ? ns.map(noticeHtml).join('') : '<p class="card mut">No notices right now.</p>'}</section>
    <section style="margin-top:28px"><h2>${esc(setting('orgName'))} ERP modules</h2><p class="mut sm">Every module opens with one tap.</p>
      <div class="mods">${MODULES.map(([k, t, d, live]) => live ? `<a class="mod" href="#${k}"><b>${t}</b><span>${d}</span></a>` : `<div class="mod soon"><b>${t}</b><span>${d}</span><i>Coming soon</i></div>`).join('')}</div></section>`;
  }
};
