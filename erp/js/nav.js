import { safeUrl } from './core.js?v=202612261426';
// Switchboard menu: Home and Approvals pinned; every other section is one group row that opens a panel of its pages
// on hover (mouse), click or keyboard. On phones the groups sit in the bottom bar and open as a sheet.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const GROUPS = {
  'Every day': { i: '✎', c: '#6E9BFF', short: 'Daily' }, Academics: { i: '◎', c: '#2FC4B2', short: 'Academics' }, Campus: { i: '⊕', c: '#B98CFF', short: 'Campus' },
  Finance: { i: '₹', c: '#F59A55', short: 'Finance' }, 'Student life': { i: '★', c: '#FF7EB6', short: 'Students' }, Quality: { i: '✪', c: '#A78BFA', short: 'Quality' }, Careers: { i: '⚑', c: '#5EEAD4', short: 'Careers' }, People: { i: '★', c: '#F2B705', short: 'People' }, Administration: { i: '⚙', c: '#9FB0DA', short: 'Admin' },
  'Yash main console': { i: '◈', c: '#F2B705', short: 'Console' }, More: { i: '⋯', c: '#9FB0DA', short: 'More' }
};
export const DESC = {
  wellbeing: 'Mentees who need a talk', mywell: 'Weekly check-in, help', pmsgs: 'Replies to parents', safety: 'SOS alerts, ICC complaints', mysafety: 'SOS and safe reporting', connect: 'Alumni, jobs, recruiters, reach', myconnect: 'Alumni, jobs, ask T&P', mypassport: 'Profile to share with recruiters',
  pchild: 'Attendance, marks, fees, bus', pmsg: 'Talk to the class teacher', psafety: 'SOS and safe reporting',
  acal: 'Term dates, holidays, exams', mycal: 'Holidays, exams and events', sleave: 'Approve leave and OD', myleave: 'Ask for leave or on-duty', adjust: 'Substitutes for teachers on leave',
  hostel: 'Rooms, outpasses, roll call', myhostel: 'Your room and outpasses', canteen: 'Menu, orders, mess menu', mycanteen: 'Order ahead, collect with a token', transport: 'Routes, stops, boarding lists', mybus: 'Your bus, stop and pickup time',
  electives: 'Baskets, choices, allotment', myelect: 'Rank your elective courses', examforms: 'Eligibility, approve, revaluation', myexamform: 'Fill the form, ask for revaluation', gate: 'Visitors and gate passes',
  papers: 'External setters, sealed sets, draw', projects: 'Teams, milestones, judging', myprojects: 'Your team and milestones', acaudit: 'Course files, IQAC review', raudit: 'Research against target',
  home: 'Your day at a glance', approvals: 'Everything waiting on you', daily: 'Log today in two minutes', team: 'Who did what, by date', leave: 'Apply, approve, balances',
  notices: 'Circulars and announcements', directory: 'Everyone, by department', students: 'Records, parents, CSV import', classes: 'Programs, semesters, faculty',
  attendance: 'Lecture-wise, in seconds', marks: 'Internal and semester exams', timetable: 'Week grid, clash checks', mentoring: 'Meetings and follow-ups',
  experts: 'Guest lectures, workshops', reports: 'Parent report cards', admissions: 'Enquiry to enrolment', library: 'Issue, return, fines', recruitment: 'Openings, interviews, offers',
  fees: 'Receipts, dues, reminders', finance: 'Vouchers, budget, day book', payroll: 'Salaries, PF, PT, payslips', purchase: 'Request to payment', payslips: 'Your salary slips',
  appraisal: 'Self → HOD → Principal', profile: 'Your personal details', people: 'Accounts and access', settings: 'Holidays, exams, college profile', platform: 'Every college on the network',
  tasks: 'Pending, in progress, completed', onboarding: 'Nine steps to full access', documents: 'Certificates and experience', idcards: 'QR cards, scanner, offers', examcell: 'Schedule, seating, hall tickets', tests: 'Question bank, auto-marking', roles: 'Designations and access',
  helpdesk: 'Tickets and grievances', feedback: 'Anonymous, by teacher', certs: 'Bonafide, experience, QR verified', mynotices: 'From your college', myfeedback: 'Rate your teaching', mycerts: 'Bonafide and more', myhelp: 'Raise a ticket', placement: 'Drives, rounds, offers, reports', accred: 'NBA SAR and NIRF, print-ready', obe: 'Outcomes, mapping, attainment', hrreports: 'Filter, columns, print', research: 'Papers, patents, projects, grants', naac: 'Criteria, metrics, proof, AQAR', learn: 'Share notes, set and grade assignments', surveys: 'Exit, alumni, employer feedback', returns: 'AISHE, AICTE, UGC figures', curriculum: 'Units, lecture plan, coverage', vac: 'Certificate courses', activities: 'Competitions, sports, awards', support: 'Scholarships, coaching, progression', alumni: 'Records, meets, contributions', infra: 'Rooms, labs, maintenance', green: 'Environment, energy, SDG', fdp: 'FDPs, workshops, courses', committees: 'Members, minutes, action taken', myplace: 'Jobs, internships, hackathons',
  my: 'Your day', mycard: 'Card and benefits', mytests: 'Tests from your teachers', myexams: 'Timetable, seat, ticket', myresults: 'Marks and attendance', myfees: 'Paid and due'
};
const PINNED = ['home', 'approvals'];

// groups: [{ name, items: [{ k, t, i, badge }] }], view: current page key
// ext: links to outside systems (e.g. Admission CRM) for this person, shown right after Home; they open in a new tab.
const extA = (x, cls) => `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer" class="${cls} ext" title="Opens in a new tab"><i aria-hidden="true">↗</i><span>${esc(x.title)}</span></a>`;
export function navHtml(groups, view, ext = []) {
  const pins = groups.flatMap(g => g.items).filter(x => PINNED.includes(x.k));
  const link = (x, cls = '') => `<a href="#${x.k}" data-v="${x.k}" class="${cls}${view === x.k ? ' on' : ''}" role="menuitem"><i aria-hidden="true">${x.i}</i><span><b>${esc(x.t)}</b><small>${esc(DESC[x.k] || '')}</small></span>${x.badge || ''}</a>`;
  let html = pins.map(x => `<a href="#${x.k}" data-v="${x.k}" class="pin${view === x.k ? ' on' : ''}"><i aria-hidden="true">${x.i}</i><span>${esc(x.t)}</span>${x.badge || ''}</a>` + (x.k === 'home' ? ext.map(e => extA(e, 'pin')).join('') : '')).join('');
  if (!pins.some(x => x.k === 'home')) html = ext.map(e => extA(e, 'pin')).join('') + html;
  for (const g of groups) {
    const items = g.items.filter(x => !PINNED.includes(x.k)); if (!items.length) continue;
    if (items.length === 1) { const x = items[0]; html += `<a href="#${x.k}" data-v="${x.k}" class="pin${view === x.k ? ' on' : ''}"><i aria-hidden="true">${x.i}</i><span>${esc(x.t)}</span>${x.badge || ''}</a>`; continue; }
    const meta = GROUPS[g.name] || { i: '•', c: '#9FB0DA', short: g.name }, here = items.find(x => x.k === view), id = 'fly-' + g.name.toLowerCase().replace(/\W+/g, '-');
    const dot = items.some(x => x.badge) ? '<b class="nb dot" aria-label="Something needs attention"></b>' : '';
    html += `<div class="grp${here ? ' here' : ''}" style="--gc:${meta.c}">
      <button type="button" class="gbtn" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}"><i aria-hidden="true">${meta.i}</i><span><b>${esc(g.name)}</b><small>${here ? esc(here.t) : items.length + ' pages'}</small></span>${dot}<em aria-hidden="true">›</em><span class="gshort" aria-hidden="true">${esc(meta.short)}</span></button>
      <div class="fly" id="${id}" role="menu" aria-label="${esc(g.name)}"><p class="fh">${esc(g.name)}</p>${items.map(x => link(x)).join('')}</div></div>`;
  }
  // Phones: a few quick links and a Menu button. The menu opens as a sheet attached to the page (not inside the
  // scrolling bar), because iPhone Safari hides panels that sit inside a scrolling bar.
  const all = groups.flatMap(g => g.items);
  for (const k of ['daily', 'tasks']) { const x = all.find(y => y.k === k); if (x && !pins.includes(x)) html += `<a href="#${x.k}" data-v="${x.k}" class="pin mq${view === x.k ? ' on' : ''}"><i aria-hidden="true">${x.i}</i><span>${esc(x.k === 'daily' ? 'Daily log' : x.t)}</span>${x.badge || ''}</a>`; }
  const dotAll = groups.some(g => g.items.length > 1 && g.items.some(x => x.badge && !PINNED.includes(x.k))) ? '<b class="nb dot" aria-hidden="true"></b>' : '';
  html += `<button type="button" class="mmenu" aria-haspopup="dialog" aria-controls="msheet"><i aria-hidden="true">☰</i><span>Menu</span>${dotAll}</button>`;
  last = { groups, view, ext };
  return html;
}
let last = { groups: [], view: '', ext: [] };

/* ---------- phone menu sheet ---------- */
function sheet() {
  let el = document.getElementById('msheet');
  if (!el) { el = document.createElement('div'); el.id = 'msheet'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Menu'); document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('.msclose') || e.target.closest('a')) closeSheet(); });
    addEventListener('hashchange', closeSheet); addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) closeSheet(); }); }
  return el;
}
export function openSheet(focusGroup) {
  const el = sheet(), { view } = last;
  // Sections with a single page are gathered into the first section, so the sheet stays compact.
  const groups = []; let solo = null;
  for (const g of last.groups) { if (!g.items.length) continue; if (g.items.length === 1) { if (!solo) { solo = { name: g.name, items: [] }; groups.push(solo); } solo.items.push(...g.items); } else groups.push(g); }
  el.innerHTML = `<div class="mspanel"><div class="mshead"><b>All pages</b><button type="button" class="msclose" aria-label="Close menu">✕</button></div>
    ${(last.ext || []).length ? `<section style="--gc:#2D6BFF"><h3>Your links</h3><div class="msgrid">${last.ext.map(e => extA(e, '')).join('')}</div></section>` : ''}
    ${groups.filter(g => g.items.length).map(g => { const meta = GROUPS[g.name] || { c: '#9FB0DA' }; return `<section style="--gc:${meta.c}"><h3>${esc(g.name)}</h3><div class="msgrid">${g.items.map(x => `<a href="#${x.k}" class="${view === x.k ? 'on' : ''}"><i aria-hidden="true">${x.i}</i><span>${esc(x.t)}</span>${x.badge || ''}</a>`).join('')}</div></section>`; }).join('')}</div>`;
  el.hidden = false; document.documentElement.classList.add('msopen');
  const b = document.querySelector('#nav .mmenu'); if (b) b.setAttribute('aria-expanded', 'true');
  el.querySelector('.msclose').focus();
  if (focusGroup) { const sec = [...el.querySelectorAll('section')].find(x => x.querySelector('h3')?.textContent === focusGroup); if (sec) sec.scrollIntoView({ block: 'start' }); }
}
export function closeSheet() {
  const el = document.getElementById('msheet'); if (!el || el.hidden) return;
  el.hidden = true; document.documentElement.classList.remove('msopen');
  const b = document.querySelector('#nav .mmenu'); if (b) b.setAttribute('aria-expanded', 'false');
}

/* ---------- behaviour (bound once) ---------- */
let openG = null, hideT = 0;
const desk = () => matchMedia('(min-width:901px) and (hover:hover)').matches;
function place(g) {
  const f = g.querySelector('.fly'); if (!desk()) { f.style.top = f.style.left = ''; return; }
  const b = g.querySelector('.gbtn').getBoundingClientRect(), side = document.querySelector('.side').getBoundingClientRect();
  f.style.left = (side.right + 8) + 'px';
  const h = f.offsetHeight || 300; f.style.top = Math.max(12, Math.min(b.top - 8, innerHeight - h - 12)) + 'px';
}
export function openGroup(g, focus) {
  if (openG && openG !== g) closeGroup();
  openG = g; g.classList.add('open'); g.querySelector('.gbtn').setAttribute('aria-expanded', 'true'); place(g);
  if (focus) g.querySelector('.fly a')?.focus();
}
export function closeGroup() { if (!openG) return; openG.classList.remove('open'); openG.querySelector('.gbtn')?.setAttribute('aria-expanded', 'false'); openG = null; }
export function bindNav(nav) {
  if (nav.dataset.bound) return; nav.dataset.bound = '1';
  nav.addEventListener('mouseover', e => { if (!desk()) return; const g = e.target.closest('.grp'); if (!g) return; clearTimeout(hideT); if (openG !== g) openGroup(g); });
  nav.addEventListener('mouseout', e => { if (!desk() || !openG) return; if (e.relatedTarget && openG.contains(e.relatedTarget)) return; clearTimeout(hideT); hideT = setTimeout(closeGroup, 220); });
  nav.addEventListener('click', e => {
    if (e.target.closest('.mmenu')) { openSheet(); return; }
    const b = e.target.closest('.gbtn');
    // Touch screens wider than a phone (tablets): the sidebar panels can be clipped by Safari, so open the menu sheet at that section.
    if (b && !desk() && innerWidth > 900) { openSheet(b.querySelector('b')?.textContent || ''); return; }
    if (b) { const g = b.closest('.grp'); openG === g ? closeGroup() : openGroup(g, e.detail === 0); return; }
    if (e.target.closest('.fly a')) closeGroup();
  });
  nav.addEventListener('keydown', e => {
    if (!openG) { if ((e.key === 'ArrowRight' || e.key === 'ArrowDown') && e.target.closest('.gbtn')) { e.preventDefault(); openGroup(e.target.closest('.grp'), true); } return; }
    const links = [...openG.querySelectorAll('.fly a')], i = links.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'ArrowLeft') { e.preventDefault(); const b = openG.querySelector('.gbtn'); closeGroup(); b.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); links[(i + 1) % links.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); links[(i - 1 + links.length) % links.length]?.focus(); }
  });
  document.addEventListener('click', e => { if (openG && !e.target.closest('#nav')) closeGroup(); });
  addEventListener('resize', () => openG && place(openG));
  addEventListener('hashchange', closeGroup);
}
