// Student logins: one per student, signed in with their Student ID (PRN, or an ID the ERP gives them) from the
// college link or by scanning their ID card. A one-time password is emailed (if they have an email) and printed on a slip.
import { doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, db, esc, DOMAIN, toEmp, genPw, loginFor, loginKey, appUrl, setting, toast, errMsg } from './core.js?v=202612261426';
import { nextNo, printDoc } from './money.js?v=202612261426';
import { className, classById } from './academics.js?v=202612261426';

export const canStudentLogins = () => { const me = S.me; return !!me && (S.isSuper || ['admin', 'subadmin', 'principal', 'hod'].includes(me.level) || (me.perms || []).some(p => p === 'admissions' || p === 'exams')); };
export function loginsPanel(c, list) {
  const has = list.filter(s => s.loginUid), none = list.filter(s => !s.loginUid);
  return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2>Student logins · ${esc(className(c))}</h2><button type="button" data-st="">Close</button></div>
    <p class="sm">Each student signs in with their <b>Student ID</b> (their PRN; if there is none, the ERP gives one) and a one-time password, then sets their own. They see their ID card, timetable, online tests, exams and hall ticket, results, attendance and fees, and nothing else.</p>
    <p>${has.length} of ${list.length} have a login.${none.length ? '' : ' Everyone is set up.'}</p>
    <div class="row">${none.length ? `<button class="pri" data-sl="make">Create ${none.length} login${none.length > 1 ? 's' : ''} and print slips</button>` : ''}${has.length ? '<button data-sl="ids">Print ID list (no passwords)</button>' : ''}${S.college && (S.college.addons || []).includes('parents') && has.some(s => !s.parentUid) ? `<button data-sl="pmake">Create ${has.filter(s => !s.parentUid).length} parent login${has.filter(s => !s.parentUid).length > 1 ? 's' : ''}</button>` : ''}${S.college && (S.college.addons || []).includes('parents') ? `<span class="sm mut">${list.filter(s => s.parentUid).length} of ${list.length} parents have a login.</span>` : ''}</div><p class="sm" id="slMsg"></p></div>`;
}
const realMail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || '');
// New students get their login straight away when their email is known: the login ID and one-time password go to that email.
export async function autoLogins(c, list) {
  if (!canStudentLogins()) return 0;
  const todo = list.filter(s => !s.loginUid && realMail(s.email)); if (!todo.length) return 0;
  return makeLogins(c, todo, null, { quiet: true });
}
export async function makeLogins(c, list, btn, opts = {}) {
  const m = opts.quiet ? null : document.getElementById('slMsg'), todo = list.filter(s => !s.loginUid), slips = []; let n = 0;
  if (btn) btn.disabled = true;
  for (const s of todo) {
    try {
      const idNo = (s.prn && toEmp(s.prn)) ? String(s.prn).trim() : (s.loginId || (await nextNo('stu', 'S', 'all')).replace('/', '')), key = toEmp(idNo), pw = genPw();
      const real = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email || '') ? s.email.trim().toLowerCase() : '';
      let email = real || `${S.cid}.${key}.stu@${DOMAIN}`, r;
      try { r = await loginFor(email, pw); if (r.existing) throw Object.assign(new Error('in use'), { code: 'auth/email-already-in-use' }); }
      catch (x) { if (!real) throw x; email = `${S.cid}.${key}.stu@${DOMAIN}`; r = await loginFor(email, pw); if (r.existing) throw new Error(`${s.name}: that ID already has a login.`); }
      const uid = r.uid, bt = writeBatch(db);
      bt.set(D('slogins', uid), { sid: s.id, classId: s.classId, name: s.name, roll: s.roll || '', idNo, active: true, mustChange: true, at: Date.now(), by: S.uid });
      bt.update(D('students', s.id), { loginUid: uid, loginId: idNo });
      bt.set(doc(db, 'users', uid), { cid: S.cid, student: true, sid: s.id });
      bt.set(doc(db, 'logins', loginKey(S.cid, key)), { email, uid, cid: S.cid, student: true });
      if (real && email === real) { bt.set(doc(db, 'logins', email), { email, uid, cid: S.cid, student: true }); bt.set(doc(collection(db, 'outbox')), { kind: 'swelcome', toUid: uid, cid: S.cid, data: { tempPw: pw, name: s.name, idNo, loginUrl: appUrl(), college: setting('orgName') }, at: Date.now() }); }
      await bt.commit(); s.loginUid = uid; s.loginId = idNo; slips.push({ s, idNo, pw, mailed: !!(real && email === real) }); n++;
      if (m) m.textContent = `Created ${n} of ${todo.length}…`;
    } catch (x) { toast(`${s.name}: ${errMsg(x)}`, true); }
  }
  if (btn) btn.disabled = false; if (m) m.textContent = `${n} logins created.`;
  if (slips.length && !opts.quiet) printSlips(c, slips);
  return n;
}
function printSlips(c, slips) {
  printDoc('Student login slips', `<h2>Login slips · ${esc(className(c))}</h2><p class="muted">Cut along the lines and hand each student their own slip. The one-time password works once; they choose their own at first sign-in.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${slips.map(({ s, idNo, pw, mailed }) => `<div style="border:1px dashed #8A96B8;border-radius:8px;padding:10px"><b>${esc(s.name)}</b> · Roll ${esc(s.roll || '')}<br>Login: ${esc(appUrl())}<br>Student ID: <b>${esc(idNo)}</b><br>One-time password: <b style="font-family:monospace;font-size:15px">${esc(pw)}</b>${mailed ? '<br><span class="muted">Also emailed.</span>' : ''}<br><span class="muted">Or scan your ID card and sign in under it.</span></div>`).join('')}</div>`);
}
export function printIds(c, list) {
  printDoc('Student IDs', `<h2>Student IDs · ${esc(className(c))}</h2><table><thead><tr><th>Roll</th><th>Name</th><th>Student ID</th></tr></thead><tbody>${list.filter(s => s.loginId).map(s => `<tr><td>${esc(s.roll)}</td><td>${esc(s.name)}</td><td>${esc(s.loginId)}</td></tr>`).join('')}</tbody></table><p class="muted">Forgotten passwords: “Forgot ID or password” on the login page (if the student has an email), or the college office can issue a new slip.</p>`);
}
