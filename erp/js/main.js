// SNBP ERP — boot, sign-in (per college), first-login steps, main-admin platform, navigation.
import { signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { doc, getDoc, getDocs, addDoc, collection, onSnapshot, writeBatch, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, CFG, configured, auth, db, S, $, esc, toEmp, pseudoEmail, realEmail, loginKey, slug, errMsg, toast, bus, setting, lvlName, lvlOf, isManager, isApprover, isHod, isTeacher, isLead, missingRequired, REQUIRED, profilePct, today, entry, av, DEFAULT_SETTINGS, virtual } from './core.js?v=202612261620';
import { shownAs } from './core.js?v=202612261620';
import { startData, pubOf } from './data.js?v=202612261620';
import { okLogo } from './logo.js?v=202612261620';
import './cmdk.js?v=202612261620';
import { resetInsights } from './insights.js?v=202612261620';
import { fieldsHtml, readFields } from './views/profile.js?v=202612261620';
import home from './views/home.js?v=202612261620';
import daily, { bindRerender } from './views/daily.js?v=202612261620';
import team from './views/team.js?v=202612261620';
import profile from './views/profile.js?v=202612261620';
import leave from './views/leave.js?v=202612261620';
import notices from './views/notices.js?v=202612261620';
import directory from './views/directory.js?v=202612261620';
import people from './views/people.js?v=202612261620';
import settings from './views/settings.js?v=202612261620';
import { navHtml, bindNav } from './nav.js?v=202612261620';
import { flapRow, flapDate, flapTime } from './flap.js?v=202612261620';
import platform from './views/platform.js?v=202612261620';
import students from './views/students.js?v=202612261620';
import classes from './views/classes.js?v=202612261620';
import attendance from './views/attendance.js?v=202612261620';
import marks from './views/marks.js?v=202612261620';
import reports from './views/reports.js?v=202612261620';
import appraisal from './views/appraisal.js?v=202612261620';
import fees from './views/fees.js?v=202612261620';
import finance from './views/finance.js?v=202612261620';
import payroll, { payslips } from './views/payroll.js?v=202612261620';
import purchase from './views/purchase.js?v=202612261620';
import mentoring from './views/mentoring.js?v=202612261620';
import experts from './views/experts.js?v=202612261620';
import approvals from './views/approvals.js?v=202612261620';
import timetable from './views/timetable.js?v=202612261620';
import admissions from './views/admissions.js?v=202612261620';
import library from './views/library.js?v=202612261620';
import recruitment from './views/recruitment.js?v=202612261620';
import { canFin, canPay, seesMoney, has } from './money.js?v=202612261620';
import onboarding, { canSeeAll as obSees } from './views/onboarding.js?v=202612261620';
import documents from './views/documents.js?v=202612261620';
import idcards from './views/idcards.js?v=202612261620';
import roles from './views/roles.js?v=202612261620';
import examcell from './views/examcell.js?v=202612261620';
import tests from './views/tests.js?v=202612261620';
import tasks from './views/tasks.js?v=202612261620';
import helpdesk from './views/helpdesk.js?v=202612261620';
import feedback from './views/feedback.js?v=202612261620';
import certs from './views/certs.js?v=202612261620';
import placement, { seesTP } from './views/placement.js?v=202612261620';
import accred, { seesAcc } from './views/accred.js?v=202612261620';
import obe from './views/obe.js?v=202612261620';
import hrreports, { seesHR } from './views/hrreports.js?v=202612261620';
import research from './views/research.js?v=202612261620';
import naac from './views/naac.js?v=202612261620';
import learn from './views/learn.js?v=202612261620';
import mylearn, { resetMyLearn } from './views/mylearn.js?v=202612261620';
import { mountAssistant, hideAssistant } from './assistant.js?v=202612261620';
import curriculum from './views/curriculum.js?v=202612261620';
import projects from './views/projects.js?v=202612261620';
import papers, { canQP, resetPapers } from './views/papers.js?v=202612261620';
import acal, { resetCal } from './views/acal.js?v=202612261620';
import sleave, { resetSleave } from './views/sleave.js?v=202612261620';
import adjust, { resetAdjust } from './views/adjust.js?v=202612261620';
import hostel, { resetHostel } from './views/hostel.js?v=202612261620';
import canteen, { resetCanteen } from './views/canteen.js?v=202612261620';
import transport, { resetTransport } from './views/transport.js?v=202612261620';
import electives, { resetElectives } from './views/electives.js?v=202612261620';
import examforms, { resetExamforms } from './views/examforms.js?v=202612261620';
import gatereg, { resetGate } from './views/gate.js?v=202612261620';
import { parentView, pmsgsView, resetParents, resetPmsgs, PVIEWS, PANAV } from './views/parents.js?v=202612261620';
import wellbeing, { resetWellbeing } from './views/wellbeing.js?v=202612261620';
import safety, { resetSafety, watchSOS, mountSOSFab } from './views/safety.js?v=202612261620';
import connect, { resetConnect } from './views/connect.js?v=202612261620';
import passport, { resetPassport } from './views/passport.js?v=202612261620';
import acaudit, { seesAA } from './views/acaudit.js?v=202612261620';
import raudit, { seesRA } from './views/raudit.js?v=202612261620';
import surveys from './views/surveys.js?v=202612261620';
import returns, { seesReturns } from './views/returns.js?v=202612261620';
import { VIEWS as ADDV } from './addons.js?v=202612261620';
import { ALWAYS } from './tabpick.js?v=202612261620';
import { modOk, isSoon, soonPage, ADDONS, addonOf } from './modpick.js?v=202612261620';
import { myLinks } from './extlinks.js?v=202612261620';
import portal, { SNAV, SVIEWS, resetPortal } from './views/portal.js?v=202612261620';
try { sessionStorage.removeItem('erpHeal'); } catch (_) {}

const VIEWS = { home, daily, team, leave, notices, directory, profile, people, settings, platform, students, classes, attendance, marks, reports, appraisal, fees, finance, payroll, payslips, purchase, mentoring, experts, approvals, timetable, admissions, library, recruitment, onboarding, documents, idcards, roles, examcell, tests, tasks, my: portal, mycard: portal, mytests: portal, myexams: portal, myresults: portal, myfees: portal, mynotices: portal, myfeedback: portal, myhelp: helpdesk, mycerts: certs, helpdesk, feedback, certs, placement, myplace: placement, accred, obe, hrreports, research, naac, curriculum, surveys, returns, ...ADDV, learn, projects, myprojects: projects, papers, xpaper: papers, acaudit, raudit, mynotes: mylearn, myassign: mylearn, mytt: mylearn, mylib: mylearn, mymentor: mylearn, acal, mycal: acal, sleave, myleave: sleave, adjust, hostel, myhostel: hostel, canteen, mycanteen: canteen, transport, mybus: transport, electives, myelect: electives, examforms, myexamform: examforms, gate: gatereg, pchild: parentView, pmsg: parentView, pmsgs: pmsgsView, wellbeing, mywell: wellbeing, safety, mysafety: safety, psafety: safety, connect, myconnect: connect, mypassport: passport };
// [key, label, icon, who]
const NAV = [
  ['Every day'], ['home', 'Home', '⌂'], ['acal', 'Academic calendar', '▦'], ['approvals', 'Approvals', '✔', 'lead'], ['daily', 'Daily activity', '✎', 'self'], ['tasks', 'Tasks', '☑'], ['helpdesk', 'Helpdesk', '?'], ['team', 'Team activity', '▦'], ['leave', 'Leave', '◷', 'lv'], ['notices', 'Notices', '✉'], ['directory', 'Directory', '☰'],
  ['Academics'], ['students', 'Students', '◎'], ['classes', 'Classes & subjects', '▤'], ['attendance', 'Attendance', '✓', 'teacher'], ['marks', 'Marks & exams', '✚', 'teacher'], ['obe', 'My courses · CO–PO', '◇', 'teacher'], ['learn', 'Notes & assignments', '❐', 'teacher'], ['projects', 'Projects & hackathons', '⚙', 'teacher'], ['curriculum', 'Curriculum & teaching plan', '▦', 'teacher'], ['vac', 'Value-added courses', '✚', 'ed:vac'], ['examcell', 'Exam cell', '✍', 'exam'], ['papers', 'Paper setting', '✎', 'qp'], ['examforms', 'Exam forms & revaluation', '✎', 'exam'], ['electives', 'Electives & CBCS', '☷', 'teacher'], ['adjust', 'Lecture adjustment', '⇄', 'teacher'], ['sleave', 'Student leave & OD', '◷', 'teacher'], ['wellbeing', 'Student wellbeing', '♡', 'teacher'], ['pmsgs', 'Parent messages', '✉', 'teacher'], ['tests', 'Online tests', '⌨', 'teacher'], ['feedback', 'Student feedback', '☆', 'teacher'], ['timetable', 'Timetable', '▥'], ['mentoring', 'Mentor–mentee', '☍', 'teacher'], ['experts', 'Visiting experts', '✦'], ['reports', 'Reports', '❏'],
  ['Careers'], ['placement', 'Training & Placement', '⚑', 'tp'],
  ['Student life'], ['activities', 'Student activities', '★'], ['hostel', 'Hostel', '⌂', 'hostelw'], ['transport', 'Transport', '⛟'], ['canteen', 'Canteen', '☕'], ['connect', 'Connect hub', '⇆'], ['safety', 'Safety & ICC', '⛨'], ['support', 'Scholarships & support', '₹', 'ed:support'], ['alumni', 'Alumni', '◉', 'ed:alumni'],
  ['Quality'], ['accred', 'Accreditation · NBA & NIRF', '✪', 'acc'], ['acaudit', 'Academic audit', '☑', 'aud'], ['research', 'Research & development', '✧'], ['raudit', 'Research audit', '✓', 'aud'], ['naac', 'NAAC & AQAR', '✪', 'acc'], ['surveys', 'Stakeholder surveys', '☷', 'acc'], ['returns', 'Government returns', '▤', 'ret'],
  ['Campus'], ['admissions', 'Admissions', '⊕', 'adm'], ['library', 'Library', '❒'], ['gate', 'Visitor & gate register', '⛨'], ['idcards', 'ID cards', '▭'], ['recruitment', 'Recruitment', '⚲', 'hr'], ['infra', 'Infrastructure & labs', '▭', 'ed:infra'], ['green', 'Green campus & SDG', '❀'],
  ['Finance'], ['fees', 'Fees & accounts', '₹', 'fin'], ['finance', 'Finance', '◫', 'money'], ['payroll', 'Payroll', '▣', 'pay'], ['purchase', 'Purchase', '⛁'], ['payslips', 'My payslips', '✉', 'self'],
  ['People'], ['onboarding', 'New staff joining', '➜', 'join'], ['documents', 'Documents & experience', '❐'], ['hrreports', 'HR reports', '▤', 'hrr'], ['fdp', 'Staff development', '✎'], ['certs', 'Certificates & letters', '❏'], ['appraisal', 'Performance appraisal', '★'], ['profile', 'My profile', '◉', 'self'],
  ['Administration'], ['people', 'People & accounts', '⚙', 'manager'], ['roles', 'Roles & access', '⚿', 'manager'], ['settings', 'College settings', '⚑', 'manager'], ['committees', 'Committees & meetings', '☰', 'ed:committees'],
  ['Yash main console'], ['platform', 'All colleges', '◈', 'super']
];
const allowed = (who) => !who || (who === 'self' && !virtual()) || (who === 'lv' && (!virtual() || isApprover(S.me))) || (who === 'teacher' && isTeacher(S.me)) || (who === 'manager' && isManager(S.me)) || (who === 'super' && S.isSuper)
  || (who === 'lead' && (isApprover(S.me) || isHod(S.me))) || (who === 'fin' && canFin()) || (who === 'money' && seesMoney()) || (who === 'pay' && canPay()) || (who === 'adm' && has('admissions')) || (who === 'hr' && (has('hr') || isTeacher(S.me))) || (who === 'exam' && (has('exams') || isTeacher(S.me))) || (who === 'join' && (obSees() || !!(S.me && S.me.limited))) || (who === 'tp' && seesTP()) || (who === 'acc' && seesAcc()) || (who === 'hrr' && seesHR()) || (who === 'ret' && seesReturns()) || (who === 'qp' && canQP()) || (who === 'hostelw' && (S.isSuper || isManager(S.me) || isApprover(S.me) || has('hostel'))) || (who === 'aud' && (isTeacher(S.me) || seesAA() || seesRA())) || (typeof who === 'string' && who.startsWith('ed:') && !!ADDV[who.slice(3)] && ADDV[who.slice(3)].editor());
const XNAV = [['Paper setting'], ['xpaper', 'Paper setting', '✎']];
const PNAV = () => (S.me && S.me.parent ? PANAV : S.me && S.me.student ? SNAV : S.me && S.me.ext ? XNAV : NAV);
S.navList = NAV; S.modOk = k => !S.cid || modOk(k);
// New joiners see only these until the admin switches on full access.
const LIMITED = ['home', 'documents', 'profile', 'idcards', 'onboarding', 'notices', 'directory', 'tasks', 'helpdesk'];
// Staff with a page list chosen by HR (staff.tabs) see only those pages; admins always see everything.
// Add-on pages are switched on later by Yash Infotech, after HR chose the list, so they show for everyone they are meant for.
const tabOk = k => !S.me || S.isSuper || isManager(S.me) || !Array.isArray(S.me.tabs) || ALWAYS.includes(k) || S.me.tabs.includes(k) || !!ADDONS[addonOf(k)];
const okKey = k => S.me && S.me.parent ? PVIEWS.includes(k) && (!S.cid || modOk(k)) : S.me && S.me.ext ? k === 'xpaper' : S.me && S.me.student ? okStu(k) : !SVIEWS.includes(k) && (!S.me || !S.me.limited || LIMITED.includes(k)) && tabOk(k) && (!S.cid || modOk(k));
const okStu = k => SVIEWS.includes(k) && modOk(k);
// For the help assistant: the pages this person can open, with their labels.
S.canOpen = k => { const n = PNAV().find(x => x[0] === k); return !!n && n.length > 1 && allowed(n[3]) && okKey(k); };
S.allPages = () => PNAV().filter(n => n.length > 1).map(n => [n[0], n[1]]);
S.pageList = () => { const seen = new Set(); return PNAV().filter(n => n.length > 1 && !seen.has(n[0]) && seen.add(n[0]) && S.canOpen(n[0])).map(n => [n[0], n[1]]); };
const SOON = ['Recruitment', 'Admissions', 'Timetable', 'Fees', 'Library', 'Payroll'];

/* ---------- gates ---------- */
const GATES = ['config', 'setup', 'login', 'closed', 'upgrade', 'password', 'wizard'];
function gate(id) { for (const g of GATES) $('#g-' + g).hidden = g !== id; $('#shell').hidden = !!id; }
const brandName = () => (S.college && (S.college.short || S.college.name)) || (S.cid ? setting('orgName') : 'Yash');
function brand() {
  for (const el of document.querySelectorAll('.orgName')) el.textContent = brandName();
  document.title = `${brandName()} ERP · Yash Infotech`;
  const logo = S.college && okLogo(S.college.logo) ? S.college.logo : '';
  for (const el of document.querySelectorAll('.side .logo')) { el.classList.toggle('college', !!logo); el.style.backgroundImage = logo ? `url("${logo}")` : ''; }
}

const unsubUser = [], unsubCollege = [];
const off = arr => { for (const f of arr.splice(0)) { try { f(); } catch (_) {} } };

if (!configured) gate('config');
else onAuthStateChanged(auth, onUser);

/* ---------- login page ---------- */
// /erp/            → Yash Infotech main admin login (no college shown)
// /erp/?c=<code>   → that college's own login page (its logo and name only)
const urlCid = () => (new URLSearchParams(location.search).get('c') || '').trim();
// Installed app: the home-screen icon opens the plain address, so it returns to the college last used on this device.
try {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (urlCid()) localStorage.setItem('yerp:cid', urlCid());
  else if (standalone) { const c = localStorage.getItem('yerp:cid'); if (c && /^[a-z0-9-]{2,60}$/.test(c)) history.replaceState(null, '', '?c=' + encodeURIComponent(c) + location.hash); }
} catch (_) {}
// "Install app" in the menu: Android / desktop Chrome get the real install prompt; iPhone gets the Share → Add to Home Screen tip.
// Any table that is not already in a scrolling box gets one, so a wide table scrolls inside its card instead of stretching the page.
try {
  const wrapTables = root => root.querySelectorAll('table').forEach(t => { if (t.closest('.scroll,.tscroll,.tablewrap,.calgrid,.idc,dialog form') || t.parentElement.childElementCount === 1 && getComputedStyle(t.parentElement).overflowX !== 'visible') return; const w = document.createElement('div'); w.className = 'tscroll'; t.replaceWith(w); w.appendChild(t); });
  const v = document.getElementById('view'); if (v) new MutationObserver(() => wrapTables(v)).observe(v, { childList: true, subtree: true });
} catch (_) {}
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; document.querySelectorAll('.installBtn').forEach(b => { b.hidden = false; }); });
// iPhone and iPad never offer the prompt: show the button there so it can explain Add to Home Screen.
try { if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone) document.querySelectorAll('.installBtn').forEach(b => { b.hidden = false; }); } catch (_) {}
addEventListener('appinstalled', () => { installEvt = null; document.querySelectorAll('.installBtn').forEach(b => { b.hidden = true; }); });
document.addEventListener('click', async e => {
  const b = e.target.closest('.installBtn'); if (!b) return;
  if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (_) {} installEvt = null; b.hidden = true; return; }
  toast('On iPhone: tap Share, then “Add to Home Screen”. On Android: browser menu ⋮ → “Install app”.');
});
let loginCid = '';
let clockT = 0;
async function loadCollegesPublic() {
  loginCid = urlCid();
  const lg = $('#liLogo'), bl = $('#boardLink2');
  // Live status console: lines appear one after another, like a system coming online.
  const pulse = (items, again) => { const el = $('#liPulse'); if (!el) return; el.classList.toggle('again', !!again);
    el.innerHTML = `<li class="ph" aria-hidden="true"><i></i><i></i><i></i><span>campus.status</span></li>` + items.map(([k, v], n) => `<li style="--n:${n}"><span class="pr" aria-hidden="true">›</span><span class="k">${esc(k)}</span><b>${esc(v)}</b><em aria-hidden="true">✓</em></li>`).join('') + `<li class="cur" style="--n:${items.length}" aria-hidden="true"><span class="pr">›</span><span class="caret"></span></li>`; };
  const clock = () => flapRow($('#fl4'), new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }), 5);
  const today = () => new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  clearInterval(clockT); clock(); clockT = setInterval(clock, 15000);
  const main = () => {
    loginCid = '';
    document.body.classList.add('mainlogin');
    $('#liTitle').textContent = 'Main admin';
    $('#liSub').textContent = 'Open colleges, watch the network, run every campus.';
    $('#liKick').textContent = 'Yash Infotech control centre';
    $('#liHead').innerHTML = 'One network.<br>Every campus, live.';
    $('#liBoardNote').textContent = 'Each college runs on its own line with its own login link: staff, students, exams, fees and cards, in one system.';
    $('#liNote').hidden = false;
    lg.hidden = false; lg.src = '../img/ylogo.jpg';
    if (bl) bl.hidden = true;
    pulse([['Yash network', 'online'], ['Modules running', '30+'], ['Today', today()], ['Sign-in', 'ID card or password']]);
  };
  if (!loginCid) { main(); return; }
  document.body.classList.remove('mainlogin');
  $('#liNote').hidden = true;
  try {
    const sn = await getDoc(doc(db, 'colleges', loginCid));
    const c = sn.exists() ? { id: sn.id, ...sn.data() } : null;
    if (!c || c.active === false) { main(); $('#liErr').textContent = c ? 'This college is paused. Contact Yash Infotech.' : 'This college link is not valid. Check the link you were sent.'; return; }
    $('#liTitle').textContent = c.short || c.name;
    $('#liSub').textContent = 'Staff and students: sign in with your ID, or scan your ID card.';
    $('#liKick').textContent = (c.city ? c.city + ' · ' : '') + 'Campus sign-in';
    $('#liHead').textContent = c.name;
    $('#liBoardNote').textContent = 'Attendance, exams, fees, tasks, ID cards and every approval: one sign-in.';
    lg.hidden = !okLogo(c.logo); if (!lg.hidden) lg.src = c.logo;
    if (bl) { bl.hidden = false; bl.href = 'board.html?c=' + encodeURIComponent(c.id); }
    document.title = c.name + ' · Sign in';
    pulse([['Connecting', (c.short || c.name) + ' · secure'], ['Modules online', '30+'], ['Today', today()], ['Sign-in', 'ID card or password']]);
    try {
      const [ro, td] = await Promise.all([getDocs(collection(db, 'colleges', c.id, 'roster')), getDoc(doc(db, 'colleges', c.id, 'days', ymdIST()))]);
      const act = ro.docs.map(d => d.data()).filter(r => r.active !== false), fd = td.exists() ? td.data() : {};
      const n = act.filter(r => fd[r.emp]).length;
      pulse([['Connecting', (c.short || c.name) + ' · secure'], ['Modules online', '30+'], ['Staff log today', `${n} / ${act.length} filed`], ['Sign-in', 'ID card or password']], true);
    } catch (_) {}
  } catch (_) { main(); }
}
const ymdIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

let started = false, profileLoaded = false;
async function onUser(u) {
  clearInterval(clockT);
  off(unsubUser); off(unsubCollege); off(S.unsub);
  Object.assign(S, { me: null, profile: null, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: false, isSuper: false, cid: null, college: null, settings: null });
  profileLoaded = false; started = false;
  if (!u) {
    let platformDone = false, setupDone = false;
    try { platformDone = (await getDoc(doc(db, 'meta', 'platform'))).exists(); setupDone = (await getDoc(doc(db, 'meta', 'setup'))).exists(); } catch (_) { platformDone = true; }
    if (!platformDone && !setupDone) { gate('setup'); return; }
    gate('login'); loadCollegesPublic(); return;
  }
  S.uid = u.uid;
  let sup = false, usr = null;
  try { sup = (await getDoc(doc(db, 'supers', u.uid))).exists(); } catch (_) {}
  try { const s = await getDoc(doc(db, 'users', u.uid)); usr = s.exists() ? s.data() : null; } catch (_) {}
  if (!sup && !usr) {
    // An account from the original single-college version?
    let legacy = null; try { const s = await getDoc(doc(db, 'staff', u.uid)); legacy = s.exists() ? s.data() : null; } catch (_) {}
    let platformDone = true; try { platformDone = (await getDoc(doc(db, 'meta', 'platform'))).exists(); } catch (_) {}
    if (legacy && !platformDone && (legacy.level === 'admin' || legacy.admin)) { gate('upgrade'); $('#upName').value = 'SNBP Wakad Campus'; $('#upShort').value = 'SNBP Wakad'; $('#upCode').value = 'snbp-wakad'; return; }
    gate('closed'); $('#closedWho').textContent = u.email || '';
    $('#closedWhy').textContent = legacy && !platformDone ? 'Your college is moving to the new ERP. Please try again after your admin has signed in once.' : 'This login has no active account. Ask your college admin to open or reactivate it.';
    return;
  }
  if (!sup && usr && usr.parent && usr.cid) { enterParent(usr.cid); return; }
  if (!sup && usr && usr.student && usr.cid) { enterStudent(usr.cid); return; }
  if (!sup && usr && usr.ext && usr.cid) { enterExternal(usr.cid); return; }
  S.isSuper = sup;
  if (sup) unsubUser.push(onSnapshot(collection(db, 'colleges'), sn => { S.colleges = sn.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')); shellIfOpen(); bus.render(); }, () => {}));
  let cid = usr && usr.cid;
  // Someone in several colleges: the college link they used decides, when they have an account there.
  const uc = urlCid();
  if (!sup && uc && uc !== cid) { try { const st = await getDoc(doc(db, 'colleges', uc, 'staff', u.uid)); if (st.exists() && st.data().active) cid = uc; } catch (_) {} }
  // A main admin on the main link gets the Yash main console; on a college's own link, that college.
  if (sup) cid = urlCid() || null;
  if (sup && cid) { try { if (!(await getDoc(doc(db, 'colleges', cid))).exists()) cid = null; } catch (_) { cid = null; } }
  if (!cid) {
    let sd = {}; try { const x = await getDoc(doc(db, 'supers', u.uid)); sd = x.exists() ? x.data() : {}; } catch (_) {}
    S.me = { id: u.uid, name: sd.name || 'Main admin', level: 'admin', emp: '', email: sd.email || '', active: true, virtual: true, superOnly: true };
    S.mineLoaded = true;
    if (sd.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    gate(null); S.view = 'platform'; brand(); shell(); render(true); return;
  }
  enterCollege(cid);
}

export function enterCollege(cid) {
  off(unsubCollege); off(S.unsub);
  Object.assign(S, { cid, college: null, settings: null, me: null, profile: null, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: false });
  profileLoaded = false; started = false;
  try { sessionStorage.setItem('yerp-cid', cid); } catch (_) {}
  if (urlCid() !== cid) { try { history.replaceState(null, '', '?c=' + encodeURIComponent(cid) + location.hash); } catch (_) {} }
  resetInsights();
  unsubCollege.push(onSnapshot(doc(db, 'colleges', cid), sn => { S.college = sn.exists() ? { id: sn.id, ...sn.data() } : null; brand(); shellIfOpen(); }, () => {}));
  unsubCollege.push(onSnapshot(D('settings', 'main'), sn => { S.settings = { ...DEFAULT_SETTINGS, orgName: S.college?.short || DEFAULT_SETTINGS.orgName, ...(sn.exists() ? sn.data() : {}) }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; }));
  unsubCollege.push(onSnapshot(D('staff', S.uid), sn => {
    let me = sn.exists() ? { id: sn.id, ...sn.data() } : null;
    if (!me && S.isSuper) { me = { id: S.uid, name: 'Main admin', level: 'admin', emp: '', active: true, virtual: true }; getDoc(doc(db, 'supers', S.uid)).then(x => { if (x.exists() && x.data().name && S.me && S.me.virtual) { S.me.name = x.data().name; shell(); render(true); } }).catch(() => {}); }
    if (!me || !me.active) { S.me = null; gate('closed'); $('#closedWho').textContent = auth.currentUser?.email || ''; $('#closedWhy').textContent = 'This login has no active account in this college.'; return; }
    S.me = me; if (me.virtual) { S.profile = {}; profileLoaded = true; } decide();
  }, () => gate('closed')));
  unsubCollege.push(onSnapshot(D('profiles', S.uid), sn => { S.profile = sn.exists() ? sn.data() : {}; profileLoaded = true; decide(); }, () => { S.profile = S.profile || {}; profileLoaded = true; decide(); }));
}

// Students: their own small portal (card, tests, exams, results, fees), nothing from the staff side.
function enterStudent(cid) {
  off(unsubCollege); off(S.unsub); resetPortal(); resetMyLearn(); hideAssistant();
  Object.assign(S, { cid, college: null, settings: null, me: null, profile: {}, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: true });
  if (urlCid() !== cid) { try { history.replaceState(null, '', '?c=' + encodeURIComponent(cid) + location.hash); } catch (_) {} }
  unsubCollege.push(onSnapshot(doc(db, 'colleges', cid), sn => { S.college = sn.exists() ? { id: sn.id, ...sn.data() } : null; brand(); shellIfOpen(); }, () => {}));
  unsubCollege.push(onSnapshot(D('settings', 'main'), sn => { S.settings = { ...DEFAULT_SETTINGS, ...(sn.exists() ? sn.data() : {}) }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; }));
  unsubCollege.push(onSnapshot(D('slogins', S.uid), async sn => {
    const l = sn.exists() ? sn.data() : null;
    if (!l || l.active === false) { S.me = null; gate('closed'); $('#closedWho').textContent = auth.currentUser?.email || ''; $('#closedWhy').textContent = 'This student login is not active. Ask your college office.'; return; }
    try { const c = await getDoc(D('classes', l.classId)); S.classes = c.exists() ? [{ id: c.id, ...c.data() }] : []; } catch (_) { S.classes = []; }
    const cl = S.classes[0];
    S.me = { id: S.uid, student: true, level: 'student', active: true, emp: '', name: l.name, sid: l.sid, classId: l.classId, roll: l.roll || '', idNo: l.idNo || '', mustChange: !!l.mustChange, className: cl ? (cl.name || [cl.program, cl.year ? 'Year ' + cl.year : ''].filter(Boolean).join(' ')) : '' };
    if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    gate(null); if (!SVIEWS.includes(S.view)) S.view = 'my'; shell(); route(); tick();
  }, () => gate('closed')));
}

// Parents: their own login, opening only their child's overview, messages to the class teacher and safety.
function enterParent(cid) {
  off(unsubCollege); off(S.unsub); resetParents(); resetSafety(); hideAssistant();
  Object.assign(S, { cid, college: null, settings: null, me: null, profile: {}, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: true });
  if (urlCid() !== cid) { try { history.replaceState(null, '', '?c=' + encodeURIComponent(cid) + location.hash); } catch (_) {} }
  unsubCollege.push(onSnapshot(doc(db, 'colleges', cid), sn => { S.college = sn.exists() ? { id: sn.id, ...sn.data() } : null; brand(); shellIfOpen(); }, () => {}));
  unsubCollege.push(onSnapshot(D('settings', 'main'), sn => { S.settings = { ...DEFAULT_SETTINGS, ...(sn.exists() ? sn.data() : {}) }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; }));
  unsubCollege.push(onSnapshot(D('plogins', S.uid), async sn => {
    const l = sn.exists() ? sn.data() : null;
    if (!l || l.active === false) { S.me = null; gate('closed'); $('#closedWho').textContent = auth.currentUser?.email || ''; $('#closedWhy').textContent = 'This parent login is not active. Ask the college office.'; return; }
    try { const c = await getDoc(D('classes', l.classId)); S.classes = c.exists() ? [{ id: c.id, ...c.data() }] : []; } catch (_) { S.classes = []; }
    const cl = S.classes[0];
    S.me = { id: S.uid, parent: true, level: 'parent', active: true, emp: '', name: l.name, child: l.child, sid: l.sid, classId: l.classId, idNo: l.idNo || '', mustChange: !!l.mustChange, className: cl ? (cl.name || [cl.program, cl.year ? 'Year ' + cl.year : ''].filter(Boolean).join(' ')) : '' };
    if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    gate(null); if (!PVIEWS.includes(S.view)) S.view = 'pchild'; shell(); route(); tick();
  }, () => gate('closed')));
}

// External paper setters: a login from outside the college that opens only their own question papers.
function enterExternal(cid) {
  off(unsubCollege); off(S.unsub); resetPapers(); resetCal(); resetSleave(); resetAdjust(); resetHostel(); resetCanteen(); resetTransport(); resetElectives(); resetExamforms(); resetGate(); resetParents(); resetPmsgs(); resetWellbeing(); resetSafety(); resetConnect(); resetPassport(); hideAssistant();
  Object.assign(S, { cid, college: null, settings: null, me: null, profile: {}, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: true });
  if (urlCid() !== cid) { try { history.replaceState(null, '', '?c=' + encodeURIComponent(cid) + location.hash); } catch (_) {} }
  unsubCollege.push(onSnapshot(doc(db, 'colleges', cid), sn => { S.college = sn.exists() ? { id: sn.id, ...sn.data() } : null; brand(); shellIfOpen(); }, () => {}));
  unsubCollege.push(onSnapshot(D('settings', 'main'), sn => { S.settings = { ...DEFAULT_SETTINGS, ...(sn.exists() ? sn.data() : {}) }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; }));
  unsubCollege.push(onSnapshot(D('xlogins', S.uid), sn => {
    const l = sn.exists() ? sn.data() : null;
    if (!l || l.active === false) { S.me = null; gate('closed'); $('#closedWho').textContent = auth.currentUser?.email || ''; $('#closedWhy').textContent = 'This paper-setter login is closed. Contact the exam cell of the college.'; return; }
    S.me = { id: S.uid, ext: true, level: 'external', active: true, emp: '', name: l.name, inst: l.inst || '', mustChange: !!l.mustChange, role: 'External paper setter' };
    if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    gate(null); S.view = 'xpaper'; shell(); route();
  }, () => gate('closed')));
}

function decide() {
  if (!S.me || !profileLoaded) return;
  if (!virtual()) {
    if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    if (missingRequired(S.profile).length) { showWizard(); return; }
  }
  gate(null);
  if (!started) { started = true; startData(); }
  if (S.view === 'platform' && (!S.isSuper || S.cid)) S.view = 'home';
  shell(); route();
}

/* ---------- brand-new install: first main admin and first college ---------- */
$('#setupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#suErr'), btn = e.target.querySelector('button'); err.textContent = '';
  const g = id => $(id).value.trim();
  const empId = g('#suId'), emp = toEmp(empId), email = g('#suEmail').toLowerCase(), name = g('#suName'), cname = g('#suCollege'), cid = slug(g('#suCode') || cname);
  if (!emp || emp.includes('@')) { err.textContent = 'Employee ID: letters and numbers only.'; return; }
  if (!cid) { err.textContent = 'Enter a college code.'; return; }
  btn.disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, $('#suPw').value), uid = cred.user.uid;
    S.uid = uid;
    const b1 = writeBatch(db); b1.set(doc(db, 'supers', uid), { at: Date.now(), name }); b1.set(doc(db, 'meta', 'platform'), { at: Date.now(), by: uid }); await b1.commit();
    await createCollegeDocs({ cid, name: cname, short: g('#suShort') || cname, city: g('#suCity') }, { uid, name, emp, empId, email, role: 'Administrator', dept: 'Administration' });
    location.reload();
  } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
});
export async function createCollegeDocs(c, admin) {
  const b = writeBatch(db), at = Date.now();
  const extra = Object.fromEntries(['logo', 'website', 'phone', 'address', 'contactName', 'contactPhone', 'email', 'cardName', 'cardPowerOff', 'crmUrl'].filter(k => c[k]).map(k => [k, c[k]]));
  b.set(doc(db, 'colleges', c.cid), { name: c.name, short: c.short || c.name, city: c.city || '', type: c.type || 'College', active: true, ...extra, ...(Array.isArray(c.mods) ? { mods: c.mods } : {}), ...(Array.isArray(c.addons) && c.addons.length ? { addons: c.addons } : {}), createdAt: at, createdBy: S.uid || (admin && admin.uid) || '' });
  b.set(doc(db, 'colleges', c.cid, 'settings', 'main'), { ...DEFAULT_SETTINGS, orgName: c.short || c.name, appUrl: '', ...(c.crmUrl ? { extLinks: [{ id: 'admission-crm', title: 'Admission CRM', url: c.crmUrl }] } : {}) });
  if (admin) {
    const rec = { name: admin.name, emp: admin.emp, empId: admin.empId, email: admin.email, authEmail: admin.email, level: 'admin', role: admin.role || 'College admin', dept: admin.dept || 'Administration', active: true, mustChange: !!admin.mustChange, createdAt: at };
    b.set(doc(db, 'colleges', c.cid, 'staff', admin.uid), rec);
    b.set(doc(db, 'colleges', c.cid, 'roster', admin.uid), pubOf(rec));
    if (!admin.existing) b.set(doc(db, 'users', admin.uid), { cid: c.cid });
    b.set(doc(db, 'logins', loginKey(c.cid, admin.emp)), { email: admin.email, uid: admin.uid, cid: c.cid });
    if (!admin.existing) b.set(doc(db, 'logins', admin.email), { email: admin.email, uid: admin.uid, cid: c.cid });
  }
  await b.commit();
}

/* ---------- one-time move of the original single-college data into the first college ---------- */
$('#upForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#upMsg'), btn = e.target.querySelector('button'); btn.disabled = true;
  const cid = slug($('#upCode').value), name = $('#upName').value.trim(), short = $('#upShort').value.trim() || name;
  const step = t => { m.textContent = t; };
  try {
    step('Making you the main admin…');
    const b1 = writeBatch(db); b1.set(doc(db, 'supers', S.uid), { at: Date.now() }); b1.set(doc(db, 'meta', 'platform'), { at: Date.now(), by: S.uid }); await b1.commit();
    S.isSuper = true;
    step('Creating ' + name + '…');
    await createCollegeDocs({ cid, name, short, city: $('#upCity').value.trim() }, null);
    const read = async col => (await getDocs(collection(db, col))).docs.map(d => ({ id: d.id, data: d.data() }));
    const ops = [], put = (path, data) => ops.push([path, data]);
    const old = {}; for (const col of ['staff', 'profiles', 'roster', 'days', 'leaves', 'notices']) { step('Reading ' + col + '…'); try { old[col] = await read(col); } catch (_) { old[col] = []; } }
    let st = null; try { const s = await getDoc(doc(db, 'settings', 'main')); st = s.exists() ? s.data() : null; } catch (_) {}
    if (st) put(['colleges', cid, 'settings', 'main'], { ...DEFAULT_SETTINGS, ...st, orgName: short, appUrl: '' });
    for (const s of old.staff) {
      const d = { ...s.data, level: s.data.level || (s.data.admin ? 'admin' : 'faculty') }; delete d.admin;
      put(['colleges', cid, 'staff', s.id], d); put(['users', s.id], { cid });
      const authEmail = d.authEmail || pseudoEmail(d.emp);
      if (d.emp) put(['logins', loginKey(cid, d.emp)], { email: authEmail, uid: s.id, cid });
      if (realEmail(d)) put(['logins', d.email.toLowerCase()], { email: authEmail, uid: s.id, cid });
      put(['colleges', cid, 'roster', s.id], pubOf(d));
    }
    for (const col of ['profiles', 'days', 'leaves', 'notices']) for (const x of old[col]) put(['colleges', cid, col, x.id], x.data);
    step(`Saving ${ops.length} records…`);
    for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); for (const [p, d] of ops.slice(i, i + 400)) b.set(doc(db, ...p), d); await b.commit(); }
    try { sessionStorage.setItem('yerp-cid', cid); } catch (_) {}
    step('Done! Opening your ERP…'); setTimeout(() => location.reload(), 800);
  } catch (x) { m.textContent = errMsg(x); btn.disabled = false; }
});

/* ---------- sign in ---------- */
async function loginEmail(id) {
  const key = toEmp(id), cid = loginCid;
  const look = async k => { try { const s = await getDoc(doc(db, 'logins', k)); return s.exists() && s.data().email ? s.data().email : null; } catch (_) { return null; } };
  if (key.includes('@')) return (await look(key)) || key;
  return (cid && await look(loginKey(cid, key))) || (await look(key)) || pseudoEmail(key);
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#liErr'), btn = e.target.querySelector('button'); err.textContent = ''; btn.disabled = true;
  const pw = $('#liPw').value;
  try { await signInWithEmailAndPassword(auth, await loginEmail($('#liId').value), pw); S.lastPw = pw; $('#liPw').value = ''; }
  catch (x) { err.textContent = errMsg(x); }
  btn.disabled = false;
});
$('#forgot').addEventListener('click', () => {
  const f = $('#fgForm'); f.hidden = !f.hidden;
  if (!f.hidden) { $('#fgId').value = $('#liId').value.trim(); $('#fgMsg').textContent = ''; $('#fgId').focus(); }
});
// Forgot ID or password: the mailer looks the person up and emails a one-time password to the address on file.
$('#fgForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = $('#fgId').value.trim(), m = $('#fgMsg'), btn = e.target.querySelector('button');
  if (!id.includes('@') && !loginCid) { m.textContent = 'Use your email here, or open your college’s own login link to use your Employee ID.'; return; }
  btn.disabled = true;
  try {
    await addDoc(collection(db, 'outbox'), { kind: 'forgot', cid: loginCid || '', id: id.slice(0, 100), at: Date.now() });
    m.textContent = 'Done. If this matches an account, a link to choose a new password is on its way to its email within 5 minutes. Check spam too. Your current password still works.';
    e.target.querySelector('input').value = '';
  } catch (x) { m.textContent = errMsg(x); }
  setTimeout(() => { btn.disabled = false; }, 30000);
});

/* ---------- first login: password, then profile ---------- */
$('#pwFirst').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#pfErr'), n1 = $('#pfNew').value, n2 = $('#pfNew2').value; m.textContent = '';
  if (n1.length < 8) { m.textContent = 'Use at least 8 characters.'; return; }
  if (n1 !== n2) { m.textContent = 'The two passwords do not match.'; return; }
  const cur = S.lastPw || $('#pfCur').value;
  if (n1 === cur) { m.textContent = 'Choose a password different from the one-time password.'; return; }
  try {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, cur));
    await updatePassword(u, n1);
    if (S.me && S.me.superOnly) { await updateDoc(doc(db, 'supers', S.uid), { mustChange: false }); S.lastPw = n1; toast('Password changed.'); onUser(u); return; }
    await updateDoc(D(S.me && S.me.ext ? 'xlogins' : S.me && S.me.parent ? 'plogins' : S.me && S.me.student ? 'slogins' : 'staff', S.uid), { mustChange: false });
    S.lastPw = n1; toast('Password changed.');
  } catch (x) { m.textContent = x?.code === 'auth/invalid-credential' ? 'The one-time password is wrong.' : errMsg(x); }
});
function showWizard() {
  gate('wizard');
  $('#wzHello').textContent = `Welcome, ${(S.me.name || '').split(' ')[0]}`;
  if (!$('#wzFields').dataset.ready) { $('#wzFields').innerHTML = fieldsHtml(REQUIRED, S.profile || {}); $('#wzFields').dataset.ready = '1'; }
}
$('#wzForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#wzErr'), data = { ...(S.profile || {}), ...readFields($('#wzFields'), REQUIRED) }, miss = missingRequired(data);
  if (miss.length) { m.textContent = 'Please fill: ' + miss.map(f => f[1]).join(', '); return; }
  try {
    await setDoc(D('profiles', S.uid), { ...data, updatedAt: Date.now() }, { merge: true });
    await updateDoc(D('staff', S.uid), { profilePct: profilePct(data), phone: data.phone || '', profileAt: Date.now() });
    toast('Profile saved. Welcome aboard!');
  } catch (x) { m.textContent = errMsg(x); }
});
for (const b of document.querySelectorAll('.outBtn')) b.addEventListener('click', () => signOut(auth));
// Signed in but idle for 30 minutes (no tap, click, key or scroll): sign out, so an unattended screen can't be used.
{ const IDLE = 30 * 60000; let last = Date.now(), t = 0;
  const seen = () => { const n = Date.now(); if (n - t > 5000) { t = n; last = n; try { localStorage.setItem('erpSeen', String(n)); } catch (_) {} } };
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove']) addEventListener(ev, seen, { passive: true, capture: true });
  setInterval(() => { if (!S.me || !auth || !auth.currentUser) return; let other = 0; try { other = +localStorage.getItem('erpSeen') || 0; } catch (_) {}
    if (Date.now() - Math.max(last, other) > IDLE) { try { sessionStorage.setItem('erpIdleOut', '1'); } catch (_) {} signOut(auth).then(() => { const e = document.getElementById('liErr'); if (e) e.textContent = 'You were signed out after 30 minutes without activity. Sign in again.'; }); } }, 60000); }
{ let w = ''; try { w = sessionStorage.getItem('erpIdleOut'); sessionStorage.removeItem('erpIdleOut'); } catch (_) {}
  if (w) { const e = document.getElementById('liErr'); if (e) e.textContent = 'You were signed out after 30 minutes without activity. Sign in again.'; } }

/* ---------- shell ---------- */
function shellIfOpen() { if (!$('#shell').hidden) shell(); }
function shell() {
  try { if (!(S.me && (S.me.ext || S.me.parent))) mountAssistant(); else hideAssistant(); } catch (_) {}
  const me = S.me; if (!me) return;
  try { watchSOS(); mountSOSFab(); } catch (_) {}
  brand();
  const who = shownAs();
  $('#meName').textContent = who.name; $('#meRole').textContent = who.role;
  $('#meAv').innerHTML = av(who.key, who.name, 40);
  const sw = $('#collegeSw');
  sw.hidden = true; // each college lives on its own link; the main console is separate
  const pend = me.student || me.parent ? 0 : S.leaves.filter(l => l.uid !== S.uid && ((isManager(me) && l.status.startsWith('pending')) || (lvlOf(me) === 'principal' && ['pending_hod', 'pending_principal'].includes(l.status)) || (isHod(me) && l.status === 'pending_hod' && l.dept === me.dept))).length;
  const notFiled = S.cid && !virtual() && !me.parent && !me.student && !entry(me.emp, today());
  // Build the groups, then let nav.js draw the switchboard menu.
  const groups = []; let cur = null;
  for (const n of PNAV()) {
    if (n.length === 1) { cur = { name: n[0], items: [] }; groups.push(cur); continue; }
    const [k, t, i, who] = n;
    if (!me.student && !me.parent && !allowed(who)) continue;
    if (!okKey(k)) continue;
    if (!S.cid && k !== 'platform') continue;
    if (S.cid && k === 'platform') continue; // the main console never appears inside a college
    const badge = S.cid && isSoon(k) ? '<b class="nb soon">Soon</b>' : k === 'leave' && pend ? `<b class="nb">${pend}</b>` : k === 'daily' && notFiled ? '<b class="nb dot" title="Today not filed"></b>' : '';
    cur.items.push({ k, t, i, badge });
  }
  const nav = $('#nav'); nav.innerHTML = navHtml(groups, S.view, me.student || me.parent || me.ext ? [] : myLinks()); bindNav(nav);
  $('#soon').innerHTML = SOON.map(s => `<li>${esc(s)}</li>`).join('');
  $('#boardLink').href = 'board.html' + (S.cid ? '?c=' + encodeURIComponent(S.cid) : '');
}
$('#collegeSw').addEventListener('change', e => { const v = e.target.value; if (!v) { try { sessionStorage.removeItem('yerp-cid'); } catch (_) {} location.href = './#platform'; location.reload(); return; } openCollege(v); });
// From the main console, a college opens on its own link in a new tab; the console stays where it is.
export function openCollege(cid) { window.open(new URL('./', location.href).href.replace(/[?#].*$/, '') + '?c=' + encodeURIComponent(cid) + '#home', '_blank', 'noopener'); }
function route() {
  if (!S.me) return;
  let v = (location.hash || '').slice(1);
  const home = S.me.ext ? 'xpaper' : S.me.parent ? 'pchild' : S.me.student ? 'my' : S.cid ? 'home' : 'platform';
  if (!VIEWS[v]) v = home;
  const n = NAV.find(x => x[0] === v);
  if ((!S.me.student && !S.me.parent && !S.me.ext && n && !allowed(n[3])) || !okKey(v) || (!S.cid && v !== 'platform') || (S.cid && v === 'platform')) v = home;
  if (S.view !== v) { S.view = v; window.scrollTo(0, 0); }
  shell(); render(true);
}
addEventListener('hashchange', route);

// Re-draw the open module when data changes — but never while someone is typing in it.
let pending = false;
function render(force) {
  if (S.me && S.me.virtual && S.cid) { const w = shownAs(); const n = $('#meName'); if (n && n.textContent !== w.name) { n.textContent = w.name; $('#meRole').textContent = w.role; $('#meAv').innerHTML = av(w.key, w.name, 40); } }
  if (!S.me || $('#shell').hidden) return;
  const v = VIEWS[S.view], el = $('#view');
  const typing = el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!force && (typing || (v.keep && v.keep()))) { pending = true; return; }
  pending = false; shell();
  if (S.cid && isSoon(S.view)) { const n = [...NAV, ...SNAV].find(x => x[0] === S.view); soonPage(el, S.view, n ? n[1] : ''); return; }
  v.render(el);
}
bus.render = () => render(false);
window.__erpRender = () => render(true);
window.__erpOpenCollege = openCollege;
bindRerender(() => render(true));
$('#view').addEventListener('focusout', () => setTimeout(() => { if (pending) render(false); }, 150));

/* ---------- evening clock ---------- */
function tick() {
  if (S.me && (S.me.student || S.me.parent)) { $('#clk').textContent = ''; return; }
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), close = (+setting('closeHour') || 21) * 60;
  const h12 = h => `${(h % 12) || 12} ${h < 12 ? 'AM' : 'PM'}`;
  $('#clk').textContent = m < 17 * 60 ? `Daily log opens at 5 PM · closes ${h12(close / 60)}` : m < close ? `Daily log closes at ${h12(close / 60)} · ${Math.floor((close - m) / 60)}h ${(close - m) % 60}m left` : 'Daily log closed · late entries welcome';
}
tick(); setInterval(tick, 30000);
