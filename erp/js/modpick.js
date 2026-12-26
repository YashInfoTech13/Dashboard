// Which modules a college has. The Yash main admin picks them when opening the college (and can change them later).
// colleges/{cid}.mods = [view keys] → only those (plus CORE); no mods → every module (how older colleges such as SNBP stay).
import { S, esc } from './core.js?v=202612261316';
import { ALWAYS } from './tabpick.js?v=202612261316';

export const CORE = [...ALWAYS, 'directory', 'people', 'roles', 'settings', 'platform'];
// Student pages follow the staff module they come from.
const STU = { mywell: 'wellbeing', mysafety: 'safety', psafety: 'safety', myconnect: 'connect', mypassport: 'passport', pchild: 'parents', pmsg: 'parents', pmsgs: 'parents', mycal: 'acal', myleave: 'sleave', myhostel: 'hostel', mybus: 'transport', mycanteen: 'canteen', myelect: 'electives', myexamform: 'examforms', myprojects: 'projects', mytests: 'tests', myexams: 'examcell', myresults: 'marks', myfees: 'fees', myfeedback: 'feedback', mycerts: 'certs', myplace: 'placement', mycard: 'idcards', myhelp: 'helpdesk', mynotices: 'notices', my: 'home', mytt: 'timetable', mylib: 'library', mymentor: 'mentoring' };
// Add-on modules: off for every college until the Yash main admin switches them on (colleges/{cid}.addons).
export const ADDONS = {
  naac: ['NAAC & AQAR', 'Seven criteria, metrics with proof, AQAR print'], surveys: ['Stakeholder surveys', 'Exit, alumni, employer, parent feedback by link; feeds CO–PO'],
  curriculum: ['Curriculum & teaching plan', 'Units, lecture plans, coverage, value-added courses'], activities: ['Student activities & achievements', 'Competitions, sports, awards, NSS, internships'],
  alumni: ['Alumni', 'Records, meets, contributions'], support: ['Scholarships & student support', 'Scholarships, skill programmes, exams, higher studies'],
  fdp: ['Staff development', 'FDPs and workshops attended and organised'], committees: ['Committees & meetings', 'Members, minutes, action taken'],
  infra: ['Infrastructure & labs', 'Rooms, labs, ICT, maintenance'], green: ['Green campus & SDG', 'Environment, energy, gender equity, audits'],
  returns: ['Government returns', 'AISHE / AICTE / UGC figures from the ERP'],
  papers: ['Paper setting', 'External paper setters, sealed sets, random draw on exam day, question-wise marks'],
  projects: ['Projects & hackathons', 'Teams, problem statements, milestones, mentors, marks and a leaderboard for student projects'],
  audit: ['Internal academic audit', 'IQAC course-file audit: index, deadline, on time / late, item-wise review'],
  raudit: ['Research audit', 'Each teacher’s research against target, proof, verification and sign-off'],
  parents: ['Parent app', 'Parents sign in from home: attendance, marks, fees, leave, hostel, bus; message the class teacher'],
  wellbeing: ['Student wellbeing', 'Weekly mood check-in by the student plus attendance signals; mentor plans a one-to-one talk'],
  safety: ['Safety, ICC & anti-ragging', 'One-tap SOS with location; confidential complaints to ICC (POSH) and anti-ragging committee'],
  connect: ['Connect hub', 'Alumni Connect, jobs and referrals, mentoring, recruiter directory, Ask T&P, join links and reach'],
  passport: ['Skill passport', 'A verified one-page profile and QR link each student shares with recruiters'],
  calendar: ['Academic calendar', 'Term dates, holidays, exams, events and deadlines for staff and students, with a year planner'],
  sleave: ['Student leave & on-duty', 'Students ask for leave or OD; class teacher approves; OD shows on the attendance screen'],
  adjust: ['Lecture adjustment', 'Lectures of teachers on leave get a free substitute; counts in their appraisal'],
  hostel: ['Hostel', 'Blocks, rooms and beds, allotment, outpasses with gate times, night roll call'],
  canteen: ['Canteen', 'Menu and prices, order ahead with a token, live counter queue, mess menu, sales'],
  transport: ['Transport', 'Bus routes, stops and times, driver, seats, boarding lists, transport fees'],
  electives: ['Electives & CBCS', 'Elective baskets, student preferences, seats by merit or first come'],
  examforms: ['Exam forms & revaluation', 'Exam forms with attendance eligibility, approve or detain, revaluation updates marks'],
  gate: ['Visitor & gate register', 'Visitors in and out with a pop-up to the person visited, material gate passes'],
  learning: ['Notes & assignments', 'Teachers share notes and set assignments; students download, hand in and see marks']
};
export const addonOf = k => (k === 'vac' ? 'curriculum' : k === 'acal' ? 'calendar' : k === 'acaudit' ? 'audit' : k === 'xpaper' ? 'papers' : ['learn', 'mynotes', 'myassign'].includes(k) ? 'learning' : k);
export const addonsOf = c => (c && Array.isArray(c.addons) ? c.addons : []);
export const modsOf = c => (c && Array.isArray(c.mods) ? c.mods : null);
export function modOk(k, c = S.college) {
  const base0 = STU[k] || k;
  if (ADDONS[addonOf(base0)]) return addonsOf(c).includes(addonOf(base0));
  const m = modsOf(c); if (!m) return true;
  const base = base0;
  if (base === 'leave' && addonsOf(c).includes('adjust')) return true; // lecture adjustment runs on staff leave, so it brings the Leave page with it
  return CORE.includes(base) || m.includes(base);
}
const groups = () => { const out = []; let cur = null; for (const n of S.navList || []) { if (n.length === 1) { cur = { name: n[0], items: [] }; out.push(cur); continue; } if (cur && !CORE.includes(n[0]) && !ADDONS[addonOf(n[0])]) cur.items.push(n); } return out.filter(g => g.items.length && g.name !== 'Yash main console'); };
export const allMods = () => groups().flatMap(g => g.items.map(n => n[0]));

// The picker, for the new-college form and the edit form. crm = the college's Admission CRM link, if any.
export function modsField(mods, crm = '', id = 'mp') {
  const all = !Array.isArray(mods), on = new Set(all ? allMods() : mods);
  return `<fieldset class="modpick" data-modpick><legend>Modules for this college</legend>
    <label class="chk"><input type="radio" name="${id}Mode" value="all"${all ? ' checked' : ''}> All modules, including new ones as they are added</label>
    <label class="chk"><input type="radio" name="${id}Mode" value="pick"${all ? '' : ' checked'}> Only the modules ticked below</label>
    <div class="tabgrid modgrid"${all ? ' hidden' : ''}>${groups().map(g => `<div><label class="chk"><input type="checkbox" data-modgrp${g.items.every(n => on.has(n[0])) ? ' checked' : ''}> <b>${esc(g.name)}</b></label>${g.items.map(([k, t]) => `<label class="chk"><input type="checkbox" name="${id}" value="${k}"${on.has(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>`).join('')}
      <p class="sm mut wide">Always on: Home, profile, notices, helpdesk, ID cards, documents, directory, People & accounts, Roles & access and College settings. Student pages follow their module (Placements with Training & Placement, Fees with Fees & accounts…).</p>
      <div class="wide row"><button type="button" data-modall="1">Tick all</button><button type="button" data-modall="0">Clear</button></div></div>
    <div class="fgrid" style="margin-top:10px"><div class="wide"><label class="chk"><input type="checkbox" name="${id}Crm"${crm ? ' checked' : ''}> Admission CRM link for this college</label>
      <input name="${id}CrmUrl" type="url" maxlength="300" placeholder="https://…/admin/login" value="${esc(crm)}"${crm ? '' : ' hidden'}><span class="sm mut">Shows after Home for the college admin, and for staff HR gives it to. Never for students.</span></div></div></fieldset>`;
}
// null = all modules; else the ticked list.
export const readMods = (f, id = 'mp') => { const m = f.querySelector(`[name=${id}Mode]:checked`); if (!m || m.value !== 'pick') return null; return [...f.querySelectorAll(`[name=${id}]:checked`)].map(i => i.value); };
export const readCrm = (f, id = 'mp') => { const on = f.querySelector(`[name=${id}Crm]`); const u = (f.querySelector(`[name=${id}CrmUrl]`) || {}).value || ''; return on && on.checked && /^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : ''; };
export const crmLink = url => ({ id: 'admission-crm', title: 'Admission CRM', url });

document.addEventListener('change', e => {
  const box = e.target.closest('[data-modpick]'); if (!box) return;
  if (/Mode$/.test(e.target.name)) box.querySelector('.modgrid').hidden = e.target.value !== 'pick';
  if (/Crm$/.test(e.target.name)) { const u = box.querySelector('[name$=CrmUrl]'); u.hidden = !e.target.checked; if (e.target.checked) u.focus(); }
  if (e.target.hasAttribute('data-modgrp')) e.target.closest('div').querySelectorAll('input[type=checkbox]:not([data-modgrp])').forEach(i => { i.checked = e.target.checked; });
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-modall]'); if (!b) return;
  b.closest('[data-modpick]').querySelectorAll('.modgrid input[type=checkbox]').forEach(i => { i.checked = b.dataset.modall === '1'; });
});

// "Under work": modules the Yash main admin marks as shown-but-locked until a set time (colleges/{cid}.soon = { keys, until }).
// Past that time they open by themselves; nothing has to be switched back.
export const soonOf = (c = S.college) => { const s = c && c.soon; return s && Array.isArray(s.keys) && +s.until > Date.now() ? s : null; };
export const isSoon = (k, c = S.college) => { const s = soonOf(c); return !!s && s.keys.includes(STU[k] || k); };
const when = t => new Date(t).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const left = t => { const m = Math.max(0, Math.round((t - Date.now()) / 60000)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
let tick = null;
export function soonPage(el, k, title) {
  const s = soonOf();
  el.innerHTML = `<div class="soonpg"><div class="soonbadge" aria-hidden="true">⚙</div><p class="kick">Under work</p><h1>${esc(title || 'This module')}</h1>
    <p class="mut">We are finishing and checking this module for your college. It opens here by itself on <b>${esc(when(s.until))}</b>.</p>
    <div class="sooncount"><b data-soonleft>${left(s.until)}</b><span>to go</span></div>
    ${S.isSuper ? '<p class="sm mut">Main admin: change or remove this in the Yash console → Edit college → Under work.</p>' : ''}<a class="btn" href="#home">Back to Home</a></div>`;
  clearInterval(tick);
  tick = setInterval(() => { const b = document.querySelector('[data-soonleft]'); if (!b) { clearInterval(tick); return; } if (+s.until <= Date.now()) { clearInterval(tick); window.__erpRender && window.__erpRender(); return; } b.textContent = left(s.until); }, 30000);
}
// Console picker: which modules are under work, and until when.
const pad = n => String(n).padStart(2, '0');
const local = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function soonField(c) {
  const s = soonOf(c), on = new Set(s ? s.keys : []);
  return `<fieldset class="modpick"><legend>Under work (shown with “Soon”, locked until a time)</legend>
    <div class="chks">${groups().flatMap(g => g.items).map(([k, t]) => `<label class="chk"><input type="checkbox" name="soonK" value="${k}"${on.has(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
    <div class="row" style="margin-top:8px;flex-wrap:wrap"><label class="sm" for="soonU_${esc(c.id)}">Opens by itself on</label><input id="soonU_${esc(c.id)}" name="soonU" type="datetime-local" value="${s ? local(s.until) : local(Date.now() + 864e5)}" style="max-width:230px"><span class="sm mut">Untick everything to open them now.</span></div></fieldset>`;
}
export const readSoon = f => { const keys = [...f.querySelectorAll('[name=soonK]:checked')].map(i => i.value), u = f.soonU && f.soonU.value ? new Date(f.soonU.value).getTime() : 0; return keys.length && u > Date.now() ? { keys, until: u } : null; };

// Console picker for add-ons (main admin only; a college admin can't switch these on).
export function addonField(c) {
  const on = new Set(addonsOf(c));
  return `<fieldset class="modpick"><legend>Add-on modules (switched on by Yash Infotech only)</legend>
    <div class="chks addgrid">${Object.entries(ADDONS).map(([k, [t, d]]) => `<label class="chk"><input type="checkbox" name="addon" value="${k}"${on.has(k) ? ' checked' : ''}> <b>${esc(t)}</b> <span class="sm mut">${esc(d)}</span></label>`).join('')}</div>
    <div class="row" style="margin-top:6px"><button type="button" class="link sm" data-addall="1">Tick all</button><button type="button" class="link sm" data-addall="0">Clear</button></div></fieldset>`;
}
export const readAddons = f => [...f.querySelectorAll('[name=addon]:checked')].map(i => i.value);
document.addEventListener('click', e => { const b = e.target.closest('[data-addall]'); if (!b) return; b.closest('fieldset').querySelectorAll('[name=addon]').forEach(i => { i.checked = b.dataset.addall === '1'; }); });
