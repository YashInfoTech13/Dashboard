// SNBP ERP — shared core: Firebase, state, roles, helpers.
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
// © Yash Infotech. All rights reserved. Proprietary software, licensed only for use at Yash Infotech's own address.
// Copying, hosting elsewhere or reusing this code without written permission from Yash Infotech is not allowed.
const HOSTS = ['yashinfotech13.github.io', 'localhost', '127.0.0.1'];
if (!HOSTS.includes(location.hostname)) { document.body.innerHTML = '<p style="font:16px system-ui;margin:40px">This copy of Yash ERP is not licensed. Contact Yash Infotech.</p>'; throw new Error('Unlicensed copy'); }

export const CFG = window.SNBP_CONFIG || {};
export const configured = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId);
export const app = configured ? initializeApp(CFG.firebase) : null;
export const auth = configured ? getAuth(app) : null;
export const db = configured ? getFirestore(app) : null;
export const DOMAIN = (CFG.loginDomain || 'snbp.staff').toLowerCase();

/* ---------- state shared by all modules ---------- */
export const S = {
  uid: null, me: null, profile: null, staff: [], days: {}, settings: null, notices: [], leaves: [], classes: [],
  view: 'home', mineLoaded: false, unsub: [], cid: null, college: null, colleges: [], isSuper: false
};
// Every college's data lives under colleges/{cid}/…
export const C = (...p) => collection(db, 'colleges', S.cid, ...p);
export const D = (...p) => doc(db, 'colleges', S.cid, ...p);
export const loginKey = (cid, emp) => `${cid}~${emp}`;
export const slug = s => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const virtual = () => !!(S.me && S.me.virtual);
export const isStudent = () => !!(S.me && S.me.student);

/* ---------- hierarchy ---------- */
export const LEVELS = [
  { k: 'admin', n: 'Admin', short: 'Admin' },
  { k: 'subadmin', n: 'Sub-admin', short: 'Sub-admin' },
  { k: 'principal', n: 'Principal / Director', short: 'Principal' },
  { k: 'hod', n: 'HOD / Program Lead', short: 'HOD' },
  { k: 'faculty', n: 'Faculty (Teaching)', short: 'Faculty' },
  { k: 'staff', n: 'Non-teaching staff', short: 'Non-teaching' }
];
export const lvlOf = s => (s && (s.level || (s.admin ? 'admin' : 'faculty'))) || 'faculty';
export const lvlName = s => (LEVELS.find(l => l.k === lvlOf(s)) || {}).n || '';
export const lvlShort = s => (LEVELS.find(l => l.k === lvlOf(s)) || {}).short || '';
export const isManager = s => ['admin', 'subadmin'].includes(lvlOf(s));
export const isTeacher = s => ['admin', 'subadmin', 'principal', 'hod', 'faculty'].includes(lvlOf(s));
export const isLead = s => ['admin', 'subadmin', 'principal', 'hod'].includes(lvlOf(s));
export const isApprover = s => ['admin', 'subadmin', 'principal'].includes(lvlOf(s));
export const isHod = s => lvlOf(s) === 'hod';
export const canNotice = s => isApprover(s) || isHod(s);
export const canApprove = s => isApprover(s) || isHod(s);
export const seesAll = s => isApprover(s);

/* ---------- defaults for settings/main ---------- */
export const DEFAULT_SETTINGS = {
  orgName: CFG.orgName || 'Yash ERP',
  departments: ['Administration', 'Admissions', 'Academics', 'Accounts', 'Examination', 'Library', 'IT', 'Housekeeping'],
  leaveTypes: [
    { code: 'CL', name: 'Casual leave', quota: 8 },
    { code: 'SL', name: 'Sick leave', quota: 10 },
    { code: 'EL', name: 'Earned leave', quota: 15 },
    { code: 'OD', name: 'On duty', quota: 0 },
    { code: 'LWP', name: 'Leave without pay', quota: 0 }
  ],
  closeHour: CFG.closeHour ?? 21,
  reminderHour: 19,
  holidays: [],
  appUrl: '',
  examTypes: [
    { code: 'IA1', name: 'Internal test 1', max: 20 }, { code: 'IA2', name: 'Internal test 2', max: 20 },
    { code: 'MID', name: 'Mid-semester', max: 30 }, { code: 'END', name: 'End-semester', max: 70 }, { code: 'PR', name: 'Practical / oral', max: 50 }
  ],
  programs: ['BBA', 'BCA', 'B.Com', 'MBA', 'MCA'],
  academicYear: (() => { const d = new Date(), y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; })(),
  attendanceTarget: 75,
  // Documents every new staff member uploads (also kept ready for NAAC / AICTE / university visits).
  docList: [
    { k: 'photo', n: 'Photograph', sec: 'Personal', req: 1 }, { k: 'idproof', n: 'ID proof (Aadhaar)', sec: 'Personal', req: 1 }, { k: 'pan', n: 'PAN card', sec: 'Personal', req: 1 },
    { k: 'addr', n: 'Address proof', sec: 'Personal', req: 1 }, { k: 'bank', n: 'Bank details (cancelled cheque or passbook)', sec: 'Personal', req: 1 },
    { k: 'ssc', n: '10th certificate', sec: 'Academic', req: 1 }, { k: 'hsc', n: '12th certificate', sec: 'Academic', req: 1 }, { k: 'grad', n: 'Graduation', sec: 'Academic', req: 1 },
    { k: 'pg', n: 'Post graduation', sec: 'Academic' }, { k: 'phd', n: 'Ph.D. (if any)', sec: 'Academic' }, { k: 'netset', n: 'NET / SET / GATE', sec: 'Academic' },
    { k: 'explet', n: 'Experience letters', sec: 'Professional' }, { k: 'relieve', n: 'Relieving letter', sec: 'Professional' }, { k: 'appoint', n: 'Appointment letter', sec: 'Professional' },
    { k: 'slip', n: 'Last salary slip', sec: 'Professional' }, { k: 'medical', n: 'Medical certificate', sec: 'Other', req: 1 }, { k: 'sign', n: 'Signature', sec: 'Other', req: 1 }, { k: 'other', n: 'Other documents', sec: 'Other' }
  ]
};
export const setting = k => (S.settings && S.settings[k] !== undefined ? S.settings[k] : DEFAULT_SETTINGS[k]);

/* ---------- profile fields: [key, label, type or options, required] ---------- */
export const PROFILE = [
  { sec: 'Personal', f: [['phone', 'Mobile number', 'tel', 1], ['altPhone', 'Alternate number', 'tel'], ['personalEmail', 'Personal email', 'email'], ['dob', 'Date of birth', 'date', 1], ['gender', 'Gender', ['Female', 'Male', 'Other', 'Prefer not to say'], 1], ['blood', 'Blood group', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']], ['marital', 'Marital status', ['Single', 'Married', 'Other']], ['address', 'Current address', 'textarea', 1], ['city', 'City', 'text', 1], ['pin', 'PIN code', 'text']] },
  { sec: 'Employment', f: [['doj', 'Date of joining', 'date', 1], ['empType', 'Employment type', ['Permanent', 'Contract', 'Visiting', 'Probation', 'Ad-hoc'], 1], ['experience', 'Total experience (years)', 'number', 1], ['prevOrg', 'Previous organisation', 'text']] },
  { sec: 'Qualification', f: [['qualification', 'Highest qualification', 'text', 1], ['specialization', 'Specialisation', 'text'], ['university', 'University / Board', 'text'], ['passYear', 'Year of passing', 'number'], ['phd', 'PhD status', ['Not applicable', 'Pursuing', 'Awarded']], ['net', 'NET / SET / GATE', 'text']] },
  { sec: 'Identity & bank', f: [['pan', 'PAN', 'text'], ['aadhaar', 'Aadhaar number', 'text'], ['bank', 'Bank name', 'text'], ['acct', 'Account number', 'text'], ['ifsc', 'IFSC', 'text']] },
  { sec: 'Emergency contact', f: [['emName', 'Contact name', 'text', 1], ['emRel', 'Relationship', 'text', 1], ['emPhone', 'Contact phone', 'tel', 1], ['medical', 'Allergies or medical condition (shown on your ID card for emergencies)', 'text']] }
];
export const ALL_FIELDS = PROFILE.flatMap(s => s.f);
export const REQUIRED = ALL_FIELDS.filter(f => f[3]);
export const filled = (p, k) => p && p[k] !== undefined && String(p[k]).trim() !== '';
export const profilePct = p => Math.round(ALL_FIELDS.filter(f => filled(p, f[0])).length / ALL_FIELDS.length * 100);
export const missingRequired = p => REQUIRED.filter(f => !filled(p, f[0]));

/* ---------- helpers ---------- */
export const $ = s => document.querySelector(s);
// Only web links (http/https) can become clickable: anything else (javascript:, data:) is dropped.
export const safeUrl = u => { const v = String(u || '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(v) ? v : '#'; };
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString(undefined, o);
export const today = () => ymd(new Date());
export const isHoliday = d => parse(d).getDay() === 0 || (setting('holidays') || []).includes(d);
export const workdaysBack = (n, from = today()) => { const o = []; let d = from; while (o.length < n) { if (!isHoliday(d)) o.push(d); d = addD(d, -1); } return o; };
export const days = (a, b) => { const o = []; for (let d = a; d <= b; d = addD(d, 1)) o.push(d); return o; };
export const hrs = e => (e.tasks || []).reduce((a, t) => a + (+t.h || 0), 0);
export const hasBlock = e => !!(e.block && e.block.trim()) || (e.tasks || []).some(t => t.s === 'Blocked');
export const entry = (emp, d) => (S.days[d] || {})[emp];
export const activeStaff = () => S.staff.filter(s => s.active).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
export const byEmp = emp => S.staff.find(s => s.emp === emp && s.active) || S.staff.find(s => s.emp === emp) || {};
export const byUid = uid => S.staff.find(s => s.id === uid) || {};
export const nameOf = emp => byEmp(emp).name || emp;
const COLS = ['#0d7680', '#990f3d', '#5b4a8a', '#b5651d', '#2f6b3a', '#1a5f9e', '#8a3a6b', '#6b5d58'];
export const colOf = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLS[h % COLS.length]; };
export const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
export const av = (key, name, size) => `<span class="av" style="background:${colOf(key)}${size ? `;width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px` : ''}">${esc(initials(name))}</span>`;
export const showId = s => s ? (s.empId || s.emp) : '';
// The next free employee ID in the college's own series (e.g. SNBPU03 → SNBPU04), from the staff already on the roster.
export const nextEmpId = list => {
  const by = {}; for (const x of list || []) { const m = String(showId(x) || '').match(/^([A-Za-z]+)(\d+)$/); if (m) { const k = m[1].toUpperCase(); by[k] = by[k] || { n: 0, w: m[2].length, max: 0 }; by[k].n++; by[k].max = Math.max(by[k].max, +m[2]); } }
  const best = Object.entries(by).sort((a, b) => b[1].n - a[1].n || b[1].max - a[1].max)[0];
  return best ? best[0] + String(best[1].max + 1).padStart(best[1].w, '0') : '';
};
export const toEmp = id => { id = String(id || '').trim().toLowerCase(); return id.includes('@') ? id : id.replace(/[^a-z0-9._-]/g, ''); };
export const pseudoEmail = emp => `${emp}@${DOMAIN}`;
export const realEmail = s => s && s.email && !String(s.email).endsWith('@' + DOMAIN) ? s.email : '';
export const genPw = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint32Array(10)); return Array.from(r, x => a[x % a.length]).join(''); };
export const baseUrl = () => new URL('./', location.href).href.replace(/[?#].*$/, '');
export const appUrl = (cid = S.cid) => (setting('appUrl') || baseUrl()).replace(/[?#].*$/, '') + (cid ? '?c=' + encodeURIComponent(cid) : '');

export const errMsg = e => ({
  'auth/invalid-credential': 'Wrong login or password.', 'auth/wrong-password': 'Wrong password.', 'auth/user-not-found': 'No account with that login.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/password-does-not-meet-requirements': 'Your password is shorter than the new 8-character rule. Press “Forgot ID or password” below: a link comes to your email to set a new one.', 'auth/email-already-in-use': 'That email already has a login.',
  'auth/weak-password': 'Password must be at least 8 characters.', 'auth/invalid-email': 'That email address is not valid.',
  'auth/network-request-failed': 'No internet connection.', 'permission-denied': 'You do not have permission to do that.',
  'auth/operation-not-allowed': 'Email/Password sign-in is not turned on in Firebase.', 'auth/requires-recent-login': 'Please sign in again, then retry.'
}[e?.code] || (e?.message || 'Something went wrong.'));

let toastT;
export function toast(msg, bad) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, 3200);
}

// A second Firebase app creates new logins, so the admin stays signed in.
export async function createLogin(email, pw) {
  const tmp = initializeApp(CFG.firebase, 'creator-' + Date.now());
  try { const c = await createUserWithEmailAndPassword(getAuth(tmp), email, pw); await signOut(getAuth(tmp)); return c.user.uid; }
  finally { deleteApp(tmp).catch(() => {}); }
}

// A login for this email: a new one with a one-time password, or, when the email already has a Yash ERP login
// (another college, or a main admin), that same person, who keeps their own password. One person, several colleges.
export async function loginFor(email, pw) {
  try { return { uid: await createLogin(email, pw), existing: false }; }
  catch (x) {
    if (x?.code !== 'auth/email-already-in-use') throw x;
    const l = await getDoc(doc(db, 'logins', email));
    if (l.exists() && l.data().uid) return { uid: l.data().uid, existing: true };
    throw x;
  }
}

// Who a page shows as "me". Inside a college, a Yash main admin is shown as that college's own admin
// (records they create still carry their real name).
export function shownAs() {
  const me = S.me; if (!me) return { name: '', role: '', key: '' };
  if (me.parent) return { name: me.name, role: 'Parent of ' + (me.child || '') + (me.className ? ' · ' + me.className : ''), key: me.sid || me.id };
  if (me.student) return { name: me.name, role: 'Student' + (me.className ? ' · ' + me.className : ''), key: me.sid || me.id };
  if (me.ext) return { name: me.name, role: 'External paper setter' + (me.inst ? ' · ' + me.inst : ''), key: me.id };
  if (me.virtual && S.cid) {
    const a = S.staff.filter(s => s.active && lvlOf(s) === 'admin').sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0))[0];
    const n = a ? a.name : (S.college && S.college.contactName) || 'College admin';
    return { name: n, role: 'College admin', key: a ? (a.emp || a.id) : S.cid };
  }
  return { name: me.name, role: me.virtual ? 'Main admin' : lvlName(me) + (me.dept ? ' · ' + me.dept : ''), key: me.emp || me.id };
}

// Re-render hook set by main.js
export const bus = { render: () => {} };
let rT; export const soon = () => { clearTimeout(rT); rT = setTimeout(() => bus.render(), 50); };
