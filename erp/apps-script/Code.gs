/**
 * Yash ERP — free mailer (Google Apps Script, runs on the Gmail account that owns the Firebase project).
 *
 * What it does
 *   • Every 5 minutes: sends queued emails from Firestore "outbox" (welcome with one-time password,
 *     leave requests to approvers, leave decisions to staff), then deletes each sent item.
 *   • Once a day at the reminder hour (Institute settings, default 7 PM India time, skipping Sundays
 *     and holidays): emails each active staff member who hasn't filed today, listing missing days in
 *     the last 7 working days and missing required profile details.
 *
 *   • Login details: on request from an admin, or from "Forgot ID or password" on the login page, sets a fresh
 *     one-time password on the account (Firebase Auth, as the project owner) and emails it with the login link.
 *
 * Sender per college: a college with mailFrom set is handled only by the mailer running under that Gmail; the rest by DEFAULT_SENDER.
 *
 * Setup (once): paste this file and appsscript.json into a new Apps Script project, set PROJECT_ID,
 * then run "setup" and allow the permissions. Consumer Gmail can send about 100 emails a day.
 */
const PROJECT_ID = 'snbp-daily-task';
const LOGIN_DOMAIN = 'snbp.staff';
const TZ = 'Asia/Kolkata';
const BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
const REQUIRED = [['phone', 'Mobile number'], ['dob', 'Date of birth'], ['gender', 'Gender'], ['address', 'Current address'], ['city', 'City'], ['doj', 'Date of joining'], ['empType', 'Employment type'], ['experience', 'Total experience'], ['qualification', 'Highest qualification'], ['emName', 'Emergency contact name'], ['emRel', 'Emergency contact relationship'], ['emPhone', 'Emergency contact phone']];

/* ---------- run once ---------- */
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  const cs = list_('colleges'), s = settings_(cs.length ? cs[0]._id : '');
  Logger.log('Connected to Firestore. ' + cs.length + ' college(s). First: ' + s.orgName + '. Mailer runs every 5 minutes; reminders at ' + s.reminderHour + ':00.');
}
function sendTestEmail() { MailApp.sendEmail(Session.getActiveUser().getEmail(), 'Yash ERP mailer is working', 'This is a test from the Yash ERP mailer.'); }
function sendRemindersNow() { reminders_(true); }
// Health check: confirms the mailer can reach the database and the login system. Changes nothing, emails no one.
function checkSetup() {
  const cs = list_('colleges');
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT_ID + '/accounts:lookup', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ localId: ['health-check'] }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT_ID }, muteHttpExceptions: true });
  Logger.log('Running as ' + me_() + '; sends for: ' + (cs.filter(c => String(c.mailFrom || DEFAULT_SENDER).toLowerCase() === me_()).map(c => c._id).join(', ') || 'main admins only') + '. Database: OK, ' + cs.length + ' college(s). Login system: ' + (r.getResponseCode() < 300 ? 'OK' : 'NOT OK ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200)) + '. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

/* ---------- every 5 minutes ---------- */
function tick() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try { outbox_(); firstLogins_(); reminders_(false); } finally { lock.releaseLock(); }
}

/* ---------- Firestore REST ---------- */
function api_(method, path, payload) {
  const r = UrlFetchApp.fetch(BASE + path, { method: method, contentType: 'application/json', payload: payload ? JSON.stringify(payload) : null, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  const code = r.getResponseCode();
  if (code === 404) return null;
  if (code >= 300) throw new Error('Firestore ' + code + ': ' + r.getContentText().slice(0, 300));
  const t = r.getContentText(); return t ? JSON.parse(t) : {};
}
function val_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return obj_(v.mapValue.fields || {}); if ('arrayValue' in v) return (v.arrayValue.values || []).map(val_); return null;
}
function obj_(f) { const o = {}; for (const k in f) o[k] = val_(f[k]); return o; }
function list_(col) { const out = []; let tok = ''; do { const r = api_('get', '/' + col + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); ((r && r.documents) || []).forEach(d => { const o = obj_(d.fields || {}); o._id = d.name.split('/').pop(); out.push(o); }); tok = r && r.nextPageToken; } while (tok); return out; }
function get_(path) { const r = api_('get', '/' + path); return r ? obj_(r.fields || {}) : null; }
function del_(path) { api_('delete', '/' + path); }
const APP_URL = 'https://yashinfotech13.github.io/Dashboard/erp/';
// Each college can send from its own Gmail (colleges/{cid}.mailFrom). Every other email goes from the default sender.
// The same code runs in each sender's Apps Script project; each one only handles its own college's emails.
const DEFAULT_SENDER = 'yashinfotech13@gmail.com';
let ME_ = null; const me_ = () => ME_ || (ME_ = String(Session.getEffectiveUser().getEmail() || '').toLowerCase());
const senderCache_ = {};
function senderOf_(cid) {
  if (!cid) return DEFAULT_SENDER;
  if (!(cid in senderCache_)) { const c = get_('colleges/' + cid) || {}; senderCache_[cid] = String(c.mailFrom || DEFAULT_SENDER).toLowerCase().trim(); }
  return senderCache_[cid];
}
const mine_ = cid => senderOf_(cid) === me_();
// Settings of one college (multi-college) — or of the original single-college layout when cid is empty.
function settings_(cid) {
  if (!cid) return { cid: '', orgName: 'Yash', collegeName: 'the Yash ERP network', appUrl: APP_URL, reminderHour: 19, holidays: [], leaveTypes: [], active: true };
  const s = get_(cid ? 'colleges/' + cid + '/settings/main' : 'settings/main') || {}, c = cid ? (get_('colleges/' + cid) || {}) : {};
  return { cid: cid || '', orgName: s.orgName || c.short || c.name || 'Your college', collegeName: c.name || s.orgName || 'Your college', appUrl: (s.appUrl || APP_URL).split('?')[0] + (cid ? '?c=' + encodeURIComponent(cid) : ''), reminderHour: Number(s.reminderHour || 19), holidays: s.holidays || [], leaveTypes: s.leaveTypes || [], active: c.active !== false };
}
const base_ = cid => cid ? 'colleges/' + cid + '/' : '';
// A person's account: college staff, or (with no college) a main admin.
function account_(cid, uid) {
  if (cid) {
    const st = get_(base_(cid) + 'staff/' + uid); if (st) return st;
    // A student login: name and email come from the student record.
    const x = get_(base_(cid) + 'xlogins/' + uid); if (x) return { name: x.name || '', email: x.email || '', active: x.active !== false, empId: '', ext: true };
    const l = get_(base_(cid) + 'slogins/' + uid); if (!l) return null;
    const r = get_(base_(cid) + 'students/' + l.sid) || {};
    return { name: l.name || r.name || '', email: r.email || '', active: l.active !== false, empId: l.idNo || '', student: true };
  }
  const s = get_('supers/' + uid); return s ? { name: s.name || 'Main admin', email: s.email || '', active: true, empId: '' } : null;
}
const accountPath_ = (cid, uid, st) => !cid ? 'supers/' + uid : st && st.student ? base_(cid) + 'slogins/' + uid : base_(cid) + 'staff/' + uid;

/* ---------- passwords (Firebase Auth, as the project owner) ---------- */
// A fresh one-time password: made here, set on the account, emailed, never stored.
function genPw_() { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); let o = ''; for (let i = 0; i < 10; i++) o += a[parseInt(hex.substr(i * 3, 3), 16) % a.length]; return o; }
function setPassword_(uid, pw) {
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT_ID + '/accounts:update', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ localId: uid, password: pw }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT_ID }, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Auth ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
}
function patch_(path, o) {
  const f = {}; for (const k in o) f[k] = typeof o[k] === 'boolean' ? { booleanValue: o[k] } : typeof o[k] === 'number' ? { integerValue: String(o[k]) } : { stringValue: String(o[k]) };
  api_('patch', '/' + path + '?' + Object.keys(o).map(k => 'updateMask.fieldPaths=' + k).join('&'), { fields: f });
}
// Sets a new one-time password on one account and emails the login details. why: 'admin' (sent by an admin) or 'self' (forgot).
// A secure "set a new password" link for one account. The password itself is not touched until the owner uses the link,
// so nobody can lock a person out (or change a main admin's password) by pressing "Forgot password" on their ID.
function resetLink_(uid) {
  const h = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT_ID };
  const lk = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT_ID + '/accounts:lookup', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ localId: [uid] }), headers: h, muteHttpExceptions: true });
  const u = ((JSON.parse(lk.getContentText() || '{}').users) || [])[0]; if (!u || !u.email) throw new Error('No sign-in email for ' + uid);
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT_ID + '/accounts:sendOobCode', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ requestType: 'PASSWORD_RESET', email: u.email, returnOobLink: true }), headers: h, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Reset link ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).oobLink;
}
function selfReset_(cid, uid, S) {
  const st = account_(cid, uid), to = realEmail_(st);
  if (!st || !st.active || !to) { Logger.log('reset ' + uid + ': no active account with an email'); return; }
  const props = PropertiesService.getScriptProperties(), k = 'rs_' + uid, last = Number(props.getProperty(k) || 0);
  if (Date.now() - last < 15 * 60000) { Logger.log('reset ' + uid + ': sent moments ago, skipped'); return; }
  const link = resetLink_(uid); props.setProperty(k, String(Date.now()));
  const first = (st.name || '').split(' ')[0];
  send_(to, 'Reset your ' + S.orgName + ' password', shell_(S, 'Reset your password, ' + first,
    '<p style="margin:0 0 14px">Someone asked to reset the password for your account. If it was you, press the button below and choose a new password. The link works once and expires in one hour.</p>'
    + '<p style="margin:0 0 18px"><a href="' + esc_(link) + '" style="background:#0F1E4A;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">Choose a new password</a></p>'
    + '<p style="margin:0;color:#4A5578;font-size:13px">If you did not ask for this, ignore this email: your password has not changed and nobody else can use this link.</p>'
    + (st.empId || st.emp ? '<p style="margin:14px 0 0;font-size:13px">Your ' + (st.student ? 'Student' : 'Employee') + ' ID: <b>' + esc_(st.empId || String(st.emp || '').toUpperCase()) + '</b></p>' : '')), S);
}
function access_(cid, uid, S, why) {
  if (why === 'self') return selfReset_(cid, uid, S);
  const st = account_(cid, uid), to = realEmail_(st);
  if (!st || !st.active || !to) { Logger.log('access ' + uid + ': no active account with an email'); return; }
  const props = PropertiesService.getScriptProperties(), k = 'pw_' + uid, last = Number(props.getProperty(k) || 0);
  if (Date.now() - last < 2 * 60000) { Logger.log('access ' + uid + ': sent moments ago, skipped'); return; }
  const pw = genPw_();
  setPassword_(uid, pw);
  patch_(accountPath_(cid, uid, st), cid && !st.student ? { mustChange: true, welcomedAt: Date.now() } : { mustChange: true });
  props.setProperty(k, String(Date.now()));
  const first = (st.name || '').split(' ')[0];
  send_(to, why === 'self' ? 'Your ' + S.orgName + ' one-time password' : 'Your ' + S.orgName + ' login details', shell_(S, why === 'self' ? 'Here is your one-time password, ' + first : why === 'first' ? 'Welcome, ' + first : 'Your login details, ' + first,
    (why === 'self' ? '<p style="margin:0 0 14px">Someone asked to reset the password for your account. If that was you, sign in with the details below. If it wasn’t, sign in anyway and choose a new password; your account stays yours.</p>'
                    : why === 'first' ? '<p style="margin:0 0 14px">Your account at <b>' + esc_(S.collegeName) + '</b> is ready. Here are your login details.</p>'
                    : '<p style="margin:0 0 14px">' + (cid ? 'Your college admin' : 'Yash Infotech') + ' sent you a fresh login for <b>' + esc_(S.collegeName) + '</b>. Your old password no longer works.</p>')
    + loginBox_(st.empId || String(st.emp || '').toUpperCase(), to, pw, st.student) + steps_()), S);
}
// "Forgot ID or password" from the login page: id is an email or an Employee ID (with the college from the link).
// Which college a "forgot" request belongs to (so the right sender answers it).
function forgotCid_(m) {
  const id = String(m.id || '').trim().toLowerCase().slice(0, 100), cid = String(m.cid || '').slice(0, 60);
  const key = id.indexOf('@') > 0 ? id : (cid ? cid + '~' + id.replace(/[^a-z0-9._-]/g, '') : '');
  const lg = key ? get_('logins/' + encodeURIComponent(key)) : null;
  return lg && typeof lg.cid === 'string' ? lg.cid : cid;
}
function forgot_(m) {
  const props = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), dk = 'forgot_' + day, n = Number(props.getProperty(dk) || 0);
  if (n >= 40) { Logger.log('forgot: daily limit reached'); return; }
  props.setProperty(dk, String(n + 1));
  const id = String(m.id || '').trim().toLowerCase().slice(0, 100), cid = String(m.cid || '').slice(0, 60);
  const key = id.indexOf('@') > 0 ? id : (cid ? cid + '~' + id.replace(/[^a-z0-9._-]/g, '') : '');
  const lg = key ? get_('logins/' + encodeURIComponent(key)) : null;
  if (!lg || !lg.uid) { Logger.log('forgot: no account for that id'); return; }
  const c = typeof lg.cid === 'string' ? lg.cid : cid; // main admins have cid ''
  access_(c, lg.uid, settings_(c), 'self');
}

/* ---------- emails ---------- */
function loginBox_(empId, email, pw, student) {
  const row = (k, v, big) => '<tr><td style="padding:8px 14px;color:#4A5578;font-size:13px;white-space:nowrap">' + k + '</td><td style="padding:8px 14px;' + (big ? 'font-family:Consolas,Menlo,monospace;font-size:20px;letter-spacing:2px;color:#0F1E4A;font-weight:700' : 'font-size:15px') + '">' + v + '</td></tr>';
  return '<table style="border-collapse:collapse;background:#F4F6FB;border:1px dashed #B9C6E8;border-radius:10px;width:100%">'
    + (empId ? row(student ? 'Student ID' : 'Employee ID', '<b>' + esc_(empId) + '</b>') : '') + row('Email', esc_(email)) + (pw ? row('One-time password', esc_(pw), true) : row('Password', 'The Yash ERP password you already use')) + '</table>';
}
function steps_(existing) {
  if (existing) return '<ol style="padding-left:20px;margin:18px 0 0;line-height:1.7"><li>Open your login page with the button below.</li><li>Sign in with your Employee ID or email and the password you already use.</li><li>Forgot it? Use <b>Forgot ID or password</b> on the login page.</li></ol>';
  return '<ol style="padding-left:20px;margin:18px 0 0;line-height:1.7"><li>Open your login page with the button below.</li><li>Sign in with your Employee ID or email and the one-time password.</li><li>Choose your own password. The one-time password stops working after that.</li><li>On <b>Home</b>, add your photo and your signature for your ID card.</li></ol>';
}
function realEmail_(st) { const e = (st && (st.email || st.authEmail)) || ''; return e && e.indexOf('@' + LOGIN_DOMAIN) < 0 ? e : ''; }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function shell_(S, title, inner) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#14203F">'
    + '<div style="background:#0F1E4A;color:#ffffff;padding:16px 22px;border-radius:12px 12px 0 0;font-weight:800;font-size:18px">' + esc_(S.orgName) + ' ERP</div>'
    + '<div style="background:#ffffff;border:1px solid #D7DEEF;border-top:0;padding:22px;border-radius:0 0 12px 12px"><h2 style="margin:0 0 12px;font-size:20px">' + esc_(title) + '</h2>' + inner
    + '<p style="margin:22px 0 0"><a href="' + esc_(S.appUrl) + '" style="background:#2F6FED;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">Sign in to ' + esc_(S.orgName) + '</a></p>'
    + '<p style="color:#6b5d58;font-size:12px;margin-top:22px">This is an automatic message from the ' + esc_(S.orgName) + ' ERP · powered by Yash Infotech.</p></div></div>';
}
function send_(to, subject, html, S) { MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, name: S.orgName + ' ERP · Yash Infotech' }); }
function fmtD_(d) { return Utilities.formatDate(new Date(d + 'T12:00:00+05:30'), TZ, 'EEE d MMM'); }
function typeName_(S, code) { const t = S.leaveTypes.filter(x => x.code === code)[0]; return t ? t.name : code; }

function outbox_() {
  const items = list_('outbox'); if (!items.length) return;
  const cache = {};
  items.slice(0, 40).forEach(m => {
    try {
      if (!mine_(m.kind === 'forgot' ? forgotCid_(m) : (m.cid || ''))) return; // another college's mailer sends this one
      if (m.kind === 'forgot') { forgot_(m); del_('outbox/' + m._id); return; }
      const S = cache[m.cid || ''] || (cache[m.cid || ''] = settings_(m.cid || ''));
      if (m.kind === 'reset') { access_(m.cid, m.toUid, S, 'admin'); del_('outbox/' + m._id); return; }
      const st = account_(m.cid, m.toUid), to = realEmail_(st), d = m.data || {};
      if (to && MailApp.getRemainingDailyQuota() > 0) {
        if (m.kind === 'welcome') { send_(to, 'Your ' + S.orgName + ' login is ready', shell_(S, 'Welcome, ' + (d.name || st.name).split(' ')[0],
          '<p style="margin:0 0 14px">Your ' + (d.role ? '<b>' + esc_(d.role) + '</b> ' : '') + 'account at <b>' + esc_(d.college || S.collegeName) + '</b> is ready.</p>'
          + loginBox_(d.empId, to, d.tempPw) + steps_(!d.tempPw)), S);
          if (m.cid) patch_(base_(m.cid) + 'staff/' + m.toUid, { welcomedAt: Date.now() }); }
        else if (m.kind === 'swelcome') send_(to, 'Your ' + S.orgName + ' student login', shell_(S, 'Welcome, ' + (d.name || st.name).split(' ')[0],
          '<p style="margin:0 0 14px">Your student login at <b>' + esc_(d.college || S.collegeName) + '</b> is ready. You will see your ID card, timetable, online tests, exams and hall ticket, results, attendance and fees.</p>'
          + loginBox_(d.idNo, to, d.tempPw, true) + '<p style="margin:14px 0 0">You can also scan the QR on your ID card and sign in under it. At first sign-in you choose your own password.</p>'), S);
        else if (m.kind === 'onboard') onboardMail_(to, d, S);
        else if (m.kind === 'photo') send_(to, 'Add your photo and signature for your ' + S.orgName + ' ID card', shell_(S, 'Your ID card needs your photo and signature',
          '<p>Hi ' + esc_(String(st.name || '').split(' ')[0]) + ', your new smart ID card is ready except for your photo and signature.</p>'
          + '<ol style="padding-left:20px;line-height:1.7"><li>Sign in with the button below (on your phone is easiest).</li><li>On <b>Home</b>, tap <b>Take or choose a photo</b>: a clear face photo, like a passport photo (plain background, no cap or sunglasses).</li><li>Then tap <b>Upload your signature</b>: sign in dark ink on plain white paper and take a photo of it.</li></ol>'
          + '<p>Both go straight onto your ID card. Your card’s QR stays the same.</p>'), S);
        else if (m.kind === 'ticket') send_(to, (d.action === 'resolved' ? 'Resolved: ' : 'Reply on ') + (d.no || 'your ticket') + ' · ' + d.title, shell_(S, d.action === 'resolved' ? 'Your ticket is resolved' : 'New reply on your ticket',
          '<p><b>' + esc_(d.title) + '</b> (' + esc_(d.no || '') + ')</p>' + (d.note ? '<p style="background:#F4F6FB;padding:10px 12px;border-radius:8px">“' + esc_(d.note) + '”</p>' : '') + '<p>Open <b>Helpdesk</b> in the ERP' + (d.action === 'resolved' ? ' to confirm it is fixed, or reopen it.' : ' to reply.') + '</p>'), S);
        else if (m.kind === 'task') send_(to, d.action === 'done' ? 'Task completed: ' + d.title : 'New task for you: ' + d.title, shell_(S, d.action === 'done' ? 'Task completed ✓' : 'A task has been assigned to you',
          d.action === 'done' ? '<p><b>' + esc_(d.name) + '</b> marked <b>' + esc_(d.title) + '</b> as completed.</p>'
            : '<p><b>' + esc_(d.name) + '</b> assigned you: <b>' + esc_(d.title) + '</b>' + (d.due ? ', due <b>' + fmtD_(d.due) + '</b>' : '') + (d.pri === 'high' ? ' (high priority)' : '') + '.</p><p>Open <b>Tasks</b> in the ERP to start it or mark it done.</p>'), S);
        else if (m.kind === 'examduty') send_(to, 'Exam duty: ' + d.exam, shell_(S, 'You have exam duty',
          '<p>The exam cell has allotted you invigilation for <b>' + esc_(d.exam) + '</b>:</p><table style="border-collapse:collapse;width:100%">' + (d.list || []).map(function (x) { return '<tr><td style="padding:6px 8px;border-bottom:1px solid #E3E8F2"><b>' + fmtD_(x.date) + '</b></td><td style="padding:6px 8px;border-bottom:1px solid #E3E8F2">' + esc_(x.session) + '</td><td style="padding:6px 8px;border-bottom:1px solid #E3E8F2">' + esc_(x.room) + '</td></tr>'; }).join('') + '</table>'
          + '<p>Please report ' + (d.report || 30) + ' minutes before each paper. On the day, open <b>Exam cell → My exam duties</b> (or your Home) and tap <b>I have reported</b> when you reach the room.</p>'), S);
        else if (m.kind === 'project') send_(to, 'Project mentoring: ' + d.title, shell_(S, 'You are mentoring a student project',
          '<p><b>' + esc_(d.by) + '</b> made you the mentor for <b>' + esc_(d.title) + '</b>' + (d.team ? ' (team ' + esc_(d.team) + ')' : '') + '.</p><p>Open <b>Projects & hackathons</b> in the ERP to follow the team’s milestones and give marks.</p>'), S);
        else if (m.kind === 'qpassign') send_(to, 'Confidential: question paper setting for ' + (d.college || S.orgName), shell_(S, 'Dear ' + esc_((d.name || '').split(' ')[0]) + ',',
          '<p>' + esc_(d.college || S.orgName) + ' invites you to set the question paper for <b>' + esc_(d.sub) + ' · ' + esc_(d.subName || '') + '</b> (' + esc_(d.cls || '') + '), <b>' + esc_(d.examName) + '</b>.</p>'
          + '<table style="border-collapse:collapse;width:100%;margin:10px 0">' + [['Sets needed', d.sets], ['Marks', d.max], ['Duration', d.mins + ' minutes'], ['Due by', fmtD_(d.due)], ['Honorarium', d.honor ? '₹' + d.honor : '']].filter(function (r) { return r[1]; }).map(function (r) { return '<tr><td style="padding:6px 8px;border-bottom:1px solid #E3E8F2;color:#4A5578">' + r[0] + '</td><td style="padding:6px 8px;border-bottom:1px solid #E3E8F2"><b>' + esc_(String(r[1])) + '</b></td></tr>'; }).join('') + '</table>'
          + loginBox_('', d.email || to, d.tempPw)
          + '<ol style="padding-left:20px;line-height:1.7"><li>Sign in with the button below' + (d.tempPw ? ' and choose your own password' : '') + '.</li><li>Open the paper, accept the confidentiality note and download the sample template.</li><li>Write each set in the ERP (or upload it as a PDF or Word file) and press <b>Submit</b>.</li></ol>'
          + '<p style="color:#6b5d58;font-size:12px">The papers are sealed: only the Controller of Examinations can open them.</p>'), S);
        else if (m.kind === 'qpremind') send_(to, 'Reminder: question paper for ' + d.sub + ' due ' + fmtD_(d.due), shell_(S, 'A gentle reminder',
          '<p>The ' + d.sets + ' sets for <b>' + esc_(d.sub) + ' · ' + esc_(d.subName || '') + '</b> (' + esc_(d.examName) + ') are due by <b>' + fmtD_(d.due) + '</b>. Sign in to finish and submit them.</p>'), S);
        else if (m.kind === 'qpback') send_(to, 'Changes requested: ' + d.sub + ' question paper', shell_(S, 'The exam cell sent your paper back',
          '<p>For <b>' + esc_(d.sub) + '</b> (' + esc_(d.examName) + '):</p><p style="background:#FFF7E8;border-left:4px solid #F5A524;padding:10px 12px">' + esc_(d.rem || 'Please review the sets.') + '</p><p>Sign in, make the changes and submit again.</p>'), S);
        else if (m.kind === 'qpsubmitted') send_(to, 'Question paper submitted: ' + d.sub, shell_(S, 'Sealed sets received',
          '<p><b>' + esc_(d.setter) + '</b> has submitted ' + d.sets + ' sets for <b>' + esc_(d.sub) + ' · ' + esc_(d.subName || '') + '</b> (' + esc_(d.examName) + '). They stay sealed until you unseal or draw a paper in Exam cell → Paper setting.</p>'), S);
        else if (m.kind === 'leave_request') send_(to, 'Leave request: ' + d.name + ' (' + d.days + ' day' + (d.days == 1 ? '' : 's') + ')', shell_(S, 'Leave request waiting for you',
          '<p><b>' + esc_(d.name) + '</b> applied for <b>' + esc_(typeName_(S, d.type)) + '</b>: ' + fmtD_(d.from) + (d.to !== d.from ? ' – ' + fmtD_(d.to) : '') + ' (' + d.days + ' day' + (d.days == 1 ? '' : 's') + ').</p>'
          + (d.via ? '<p>Recommended by ' + esc_(d.via) + '.</p>' : '') + '<p style="color:#6b5d58">Reason: ' + esc_(d.reason) + '</p><p>Open <b>Leave → Approvals</b> to approve or reject.</p>'), S);
        else if (m.kind === 'appraisal') send_(to, d.final ? 'Your appraisal for ' + d.ay + ' is final' : 'Appraisal to review: ' + d.name, shell_(S, d.final ? 'Your appraisal is finalised' : 'An appraisal is waiting for your review',
          d.final ? '<p>Your performance appraisal for <b>' + esc_(d.ay) + '</b> has been finalised: <b>' + esc_(d.score) + '/5 · ' + esc_(d.grade) + '</b>.</p><p>Open <b>Performance appraisal</b> to read the remarks.</p>'
                  : '<p><b>' + esc_(d.name) + '</b> submitted their self-appraisal for <b>' + esc_(d.ay) + '</b>.</p><p>Open <b>Performance appraisal → To review</b> to rate it.</p>'), S);
        else if (m.kind === 'leave_decision') send_(to, 'Your leave request: ' + ({ approved: 'approved', rejected: 'not approved', pending_principal: 'recommended by HOD' }[d.status] || d.status), shell_(S,
          d.status === 'approved' ? 'Leave approved ✓' : d.status === 'rejected' ? 'Leave not approved' : 'Leave recommended — now with the Principal',
          '<p>Your <b>' + esc_(typeName_(S, d.type)) + '</b> for ' + fmtD_(d.from) + (d.to !== d.from ? ' – ' + fmtD_(d.to) : '') + ' was ' + ({ approved: 'approved', rejected: 'not approved', pending_principal: 'recommended and sent to the Principal' }[d.status] || d.status) + ' by ' + esc_(d.by) + '.</p>'
          + (d.note ? '<p style="color:#6b5d58">Note: “' + esc_(d.note) + '”</p>' : '')), S);
      }
      del_('outbox/' + m._id);
    } catch (e) { Logger.log('outbox ' + m._id + ': ' + e); }
  });
}

/* ---------- new staff joining ---------- */
const OB_ = { details: 'fill in their details and upload documents', hrhead: 'cross-check their details and documents', dean: 'approve them and assign a program lead', it: 'register their thumb (biometric)', idcard: 'print and hand over their ID card', access: 'switch on full ERP access', ready: 'start using the ERP' };
const OBN_ = { details: 'Details & documents', hrhead: 'Head HR check', dean: 'Dean approval', it: 'IT · thumb registration', idcard: 'ID card', access: 'Full ERP access', ready: 'Ready' };
function onboardMail_(to, d, S) {
  const k = d.stage || '', who = esc_(d.name || '');
  if (d.action === 'todo' || d.action === 'follow') send_(to, (d.action === 'follow' ? 'Reminder: ' : '') + 'New staff joining: ' + d.name + ' needs you', shell_(S, d.action === 'follow' ? 'A joining step is still waiting for you' : 'A joining step is waiting for you',
    k === 'details' ? '<p>Please finish your joining: ' + OB_.details + ', then press <b>Submit for verification</b>.</p>' : '<p><b>' + who + '</b> is joining. Please ' + esc_(OB_[k] || 'take the next step') + '.</p><p>Open <b>New staff joining</b> in the ERP.</p>'), S);
  else if (d.action === 'back') send_(to, 'Please update your joining details', shell_(S, 'A change is needed', '<p>' + esc_(d.by || 'HR') + ' sent your joining details back:</p><p style="background:#FFF4E5;padding:10px 12px;border-radius:8px">“' + esc_(d.note) + '”</p><p>Open <b>My documents</b> or <b>My profile</b>, fix it, then submit again.</p>'), S);
  else if (d.action === 'done') send_(to, k === 'ready' ? 'Welcome aboard: your ERP is fully open' : 'Your joining: next step is ' + (OBN_[k] || k), shell_(S, k === 'ready' ? 'You are all set' : 'Your joining moved forward',
    k === 'ready' ? '<p>Your joining is complete and every module you need is switched on.</p>' : '<p>One more step is done. Now with: <b>' + esc_(OBN_[k] || k) + '</b>.</p>' + (k === 'idcard' ? '<p>Your ID card is ready in the ERP under <b>ID cards</b>; the printed card follows.</p>' : '')), S);
}

/* ---------- first-time login details ----------
   Anyone who has an account but never received their login details and has not set up their account yet
   (still on a one-time password, or profile never filled) gets one email with the link, their ID and a
   one-time password. People already using the ERP with their own password are left alone. */
function firstLogins_() {
  let n = 0;
  const cids = list_('colleges').filter(c => c.active !== false && String(c.mailFrom || DEFAULT_SENDER).toLowerCase().trim() === me_()).map(c => c._id);
  for (const cid of cids) {
    const S = settings_(cid), B = base_(cid);
    for (const s of list_(B + 'staff')) {
      if (n >= 15 || MailApp.getRemainingDailyQuota() < 10) return;
      if (!s.active || s.welcomedAt || !realEmail_(s)) continue;
      const prof = get_(B + 'profiles/' + s._id) || {}, setUp = !s.mustChange && REQUIRED.every(f => prof[f[0]] && String(prof[f[0]]).trim() !== '');
      if (setUp) { patch_(B + 'staff/' + s._id, { welcomedAt: Date.now() }); continue; } // already using the ERP
      try { access_(cid, s._id, S, 'first'); n++; } catch (e) { Logger.log('first login ' + s._id + ': ' + e); }
    }
  }
}

/* ---------- evening reminders ---------- */
function reminders_(force) {
  let cids = [];
  try { cids = list_('colleges').filter(c => c.active !== false && String(c.mailFrom || DEFAULT_SENDER).toLowerCase().trim() === me_()).map(c => c._id); } catch (e) {}
  cids.forEach(cid => { try { remindCollege_(cid, force); } catch (e) { Logger.log('reminders ' + cid + ': ' + e); } });
}
function remindCollege_(cid, force) {
  const S = settings_(cid), now = new Date(), B = base_(cid);
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), hour = Number(Utilities.formatDate(now, TZ, 'H'));
  const props = PropertiesService.getScriptProperties();
  const pk = 'remindedOn_' + (cid || 'main');
  if (!force && (hour < S.reminderHour || props.getProperty(pk) === today)) return;
  if (!force) props.setProperty(pk, today);
  const isOff = d => new Date(d + 'T12:00:00+05:30').getDay() === 0 || S.holidays.indexOf(d) >= 0;
  if (isOff(today) && !force) return;
  // last 7 working days including today
  const work = []; let t = new Date(today + 'T12:00:00+05:30');
  while (work.length < 7) { const d = Utilities.formatDate(t, TZ, 'yyyy-MM-dd'); if (!isOff(d)) work.push(d); t = new Date(t.getTime() - 864e5); }
  const days = {}; work.forEach(d => { days[d] = get_(B + 'days/' + d) || {}; });
  const staff = list_(B + 'staff').filter(s => s.active && realEmail_(s) && s.welcomedAt);
  let sent = 0;
  staff.forEach(s => {
    if (MailApp.getRemainingDailyQuota() < 5) return;
    const created = s.createdAt ? Utilities.formatDate(new Date(Number(s.createdAt)), TZ, 'yyyy-MM-dd') : '';
    const missing = work.filter(d => !days[d][s.emp] && (!created || d >= created));
    const prof = get_(B + 'profiles/' + s._id) || {}, missProf = REQUIRED.filter(f => !prof[f[0]] || String(prof[f[0]]).trim() === '').map(f => f[1]);
    if (missing.indexOf(today) < 0 && !(missProf.length && new Date().getDay() === 1)) return; // filed today: only a Monday nudge for profile gaps
    if (!missing.length && !missProf.length) return;
    const first = (s.name || '').split(' ')[0];
    let inner = '';
    if (missing.length) inner += '<p>' + (missing.indexOf(today) >= 0 ? 'You haven\'t filed <b>today\'s activity</b> yet.' : 'Some days are still missing.') + '</p>'
      + '<p style="margin:0 0 6px"><b>Missing days (last 7 working days):</b></p><ul style="margin:0 0 12px">' + missing.map(d => '<li>' + fmtD_(d) + '</li>').join('') + '</ul>';
    if (missProf.length) inner += '<p style="margin:0 0 6px"><b>Profile details still empty:</b></p><ul style="margin:0">' + missProf.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul>';
    send_(realEmail_(s), missing.indexOf(today) >= 0 ? 'Reminder: file today\'s activity' : 'Reminder: a few details are missing', shell_(S, 'Hi ' + first + ', a quick reminder', inner + '<p>It takes two minutes in the ERP.</p>'), S);
    sent++;
  });
  Logger.log((cid || 'main') + ': reminders sent ' + sent);
}
