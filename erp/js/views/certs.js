// Certificates & letters — students ask for a bonafide, character or fee certificate; staff for an experience,
// salary or no-objection letter. The office issues it in one click: numbered, signed block, and a QR that anyone
// (a bank, an embassy, an employer) can scan to confirm it is genuine.
import { doc, getDocs, addDoc, setDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, isManager, today, fmt, virtual, showId } from '../core.js?v=202612251127';
import { has, nextNo, tabs, pill, empty, printDoc, rr, fyOf } from '../money.js?v=202612251127';
import { newToken, qrSvg, cardBase } from '../cardkit.js?v=202612251127';
import { className, classById } from '../academics.js?v=202612251127';

export const KINDS = { bonafide: ['Bonafide certificate', 'student'], character: ['Character certificate', 'student'], feepaid: ['Fee payment certificate', 'student'], tc: ['Transfer / leaving certificate', 'student'], migration: ['Migration certificate', 'student'],
  experience: ['Experience letter', 'staff'], salary: ['Salary certificate', 'staff'], noc: ['No-objection certificate', 'staff'] };
const kname = k => (KINDS[k] || [k])[0];
export const canIssue = who => isManager(S.me) || S.isSuper || (who === 'student' ? has('admissions') : has('hr'));
let tab = '', mine = null, all = null, form = false;
async function load() {
  try {
    mine = virtual() ? [] : (await getDocs(query(C('certreq'), where('uid', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at);
    all = canIssue('student') || canIssue('staff') ? (await getDocs(C('certreq'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(r => canIssue(r.who)).sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || b.at - a.at) : [];
  } catch (x) { mine = mine || []; all = all || []; toast(errMsg(x), true); }
  rr();
}
export const verifyUrl = code => cardBase() + 'card.html?v=' + encodeURIComponent(code);

export default {
  render(el) {
    if (mine === null) { mine = []; all = []; load(); }
    const T = []; if (!virtual()) T.push(['mine', 'My requests']); if (canIssue('student') || canIssue('staff')) T.push(['office', `To issue${all.filter(r => r.status === 'pending').length ? ' · ' + all.filter(r => r.status === 'pending').length : ''}`]);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    el.innerHTML = `<div class="vhead"><div><h1>Certificates & letters</h1><p class="mut">Ask for a certificate; the office issues it with a number and a QR anyone can scan to confirm it is genuine.</p></div>${tab === 'mine' ? '<button class="pri" data-ce="new">+ Ask for a certificate</button>' : ''}</div>${tabs(T, tab, 'data-cet')}
      ${form ? reqForm(S.me.student ? 'student' : 'staff') : ''}${tab === 'mine' ? listHtml(mine, false) : officeView()}`;
  }
};
export function reqForm(who) {
  return `<form id="ceForm" class="card fgrid"><div><label>Certificate</label><select name="kind">${Object.entries(KINDS).filter(([, v]) => v[1] === who).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>
    <div class="wide"><label>Purpose</label><input name="purpose" required maxlength="120" placeholder="e.g. bank education loan, passport, scholarship, visa"></div><div class="wide"><button class="pri">Send request</button> <button type="button" data-ce="new">Cancel</button></div></form>`;
}
export function listHtml(list, office) {
  return list.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Certificate</th>${office ? '<th>For</th>' : ''}<th>Purpose</th><th>Status</th><th></th></tr></thead><tbody>${list.map(r => `<tr><td><b>${esc(kname(r.kind))}</b><span class="sm mut" style="display:block">${r.no ? esc(r.no) : new Date(r.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></td>
    ${office ? `<td>${esc(r.name)}<span class="sm mut" style="display:block">${r.who === 'student' ? esc(r.className || 'Student') : 'Staff · ' + esc(r.idNo || '')}</span></td>` : ''}<td>${esc(r.purpose)}</td>
    <td>${r.status === 'issued' ? pill('Issued', 'tl') : r.status === 'rejected' ? pill('Not issued', 'cl') + (r.note ? `<span class="sm mut" style="display:block">${esc(r.note)}</span>` : '') : pill('Waiting', 'wip')}</td>
    <td><div class="acts">${r.status === 'issued' ? `<button data-ce="print:${r.id}">Print</button>` : ''}${office && r.status === 'pending' ? `<button class="pri" data-ce="issue:${r.id}">Issue</button><button data-ce="rej:${r.id}">Decline</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : empty(office ? 'No requests.' : 'No requests yet.');
}
function officeView() { return listHtml(all, true); }

// The certificate text, written for each kind.
function body(r) {
  const col = S.college || {}, n = `<b>${esc(r.name)}</b>`, on = fmt(r.issuedOn || today(), { day: 'numeric', month: 'long', year: 'numeric' });
  const t = {
    bonafide: `This is to certify that ${n}${r.idNo ? ` (ID ${esc(r.idNo)})` : ''} is a bonafide student of this college, studying in <b>${esc(r.className || '')}</b> during the academic year ${esc(r.ay || '')}.`,
    character: `This is to certify that ${n}${r.idNo ? ` (ID ${esc(r.idNo)})` : ''}, a student of <b>${esc(r.className || '')}</b>, bears a good moral character and, to the best of our knowledge, has not taken part in any activity against discipline.`,
    feepaid: `This is to certify that ${n}${r.idNo ? ` (ID ${esc(r.idNo)})` : ''}, a student of <b>${esc(r.className || '')}</b>, has paid the college fees as per our records for the academic year ${esc(r.ay || '')}.`,
    tc: `This is to certify that ${n}${r.idNo ? ` (ID ${esc(r.idNo)})` : ''} was a student of this college in <b>${esc(r.className || '')}</b>${r.ay ? ` (academic year ${esc(r.ay)})` : ''} and left the college on <b>${fmt(r.leftOn || r.issuedOn || today(), { day: 'numeric', month: 'long', year: 'numeric' })}</b>. All dues to the college have been cleared. Conduct and character: <b>${esc(r.conduct || 'Good')}</b>. Reason for leaving: ${esc(r.purpose || '')}.`,
    migration: `This is to certify that ${n}${r.idNo ? ` (ID ${esc(r.idNo)})` : ''}, a student of <b>${esc(r.className || '')}</b>${r.ay ? ` in the academic year ${esc(r.ay)}` : ''}, has been permitted to migrate to another college or university. ${esc(col.name || 'This college')} has no objection to the migration.`,
    experience: `This is to certify that ${n} (Employee ID ${esc(r.idNo || '')}) is working with ${esc(col.name || 'the college')} as <b>${esc(r.role || '')}</b> in the ${esc(r.dept || '')} department${r.doj ? ` since ${fmt(r.doj, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}. During this period their work and conduct have been satisfactory.`,
    salary: `This is to certify that ${n} (Employee ID ${esc(r.idNo || '')}) is employed with ${esc(col.name || 'the college')} as <b>${esc(r.role || '')}</b>. Salary details are as per the college payroll records and are available on request from the accounts office.`,
    noc: `This is to certify that ${esc(col.name || 'the college')} has no objection to ${n} (Employee ID ${esc(r.idNo || '')}), <b>${esc(r.role || '')}</b>, applying for the purpose stated below.`
  }[r.kind] || '';
  return `<p class="muted" style="display:flex;justify-content:space-between"><span>No. ${esc(r.no)}</span><span>Date: ${on}</span></p><h2 style="text-align:center;margin:18px 0">${esc(kname(r.kind)).toUpperCase()}</h2>
    <p style="font-size:16px;line-height:1.8">${t}</p><p style="font-size:16px">This certificate is issued on request for the purpose of <b>${esc(r.purpose)}</b>.</p>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:50px"><div style="text-align:center">${qrSvg(verifyUrl(r.code), 110)}<div class="muted" style="font-size:11px">Scan to verify</div></div><div class="sig" style="margin:0"><div>Principal / Director<br><span class="muted">${esc(col.name || '')}</span></div></div></div>`;
}
export function printCert(r) { printDoc(kname(r.kind) + ' · ' + r.name, body(r)); }
export async function askFor(f, who) {
  const me = S.me, k = f.kind.value, c = who === 'student' ? classById(me.classId) : null;
  const r = { kind: k, who, uid: S.uid, name: me.name, purpose: f.purpose.value.trim(), status: 'pending', at: Date.now(),
    ...(who === 'student' ? { sid: me.sid, idNo: me.idNo || '', classId: me.classId, className: c ? className(c) : (me.className || ''), ay: c?.academicYear || '' } : { idNo: showId(me), role: me.role || '', dept: me.dept || '', doj: (S.profile || {}).doj || '' }) };
  await addDoc(C('certreq'), r);
}
async function issue(r) {
  if (['tc', 'migration'].includes(r.kind) && !r.leftOn) { const d = prompt('Date of leaving (YYYY-MM-DD):', today()); if (d === null) throw new Error('Not issued.'); r.leftOn = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today(); r.conduct = ((prompt('Conduct and character:', 'Good') || 'Good').trim()).slice(0, 40); }
  const code = newToken().slice(0, 16), no = await nextNo('cert', 'CERT', fyOf()), issuedOn = today();
  await setDoc(doc(db, 'certs', code), { cid: S.cid, kind: r.kind, title: kname(r.kind), name: r.name, no, issuedOn, ...(r.leftOn ? { leftOn: r.leftOn, conduct: r.conduct } : {}), college: S.college?.name || '', purpose: r.purpose, by: S.uid, at: Date.now() });
  await updateDoc(D('certreq', r.id), { status: 'issued', no, code, issuedOn, issuedBy: S.uid, issuedByName: S.me.name, ...(r.leftOn ? { leftOn: r.leftOn, conduct: r.conduct } : {}) });
  Object.assign(r, { status: 'issued', no, code, issuedOn });
}

document.addEventListener('click', async e => {
  if (!['certs', 'mycerts'].includes(S.view)) return;
  const tb = e.target.closest('[data-cet]'); if (tb) { tab = tb.dataset.cet; rr(); return; }
  const b = e.target.closest('[data-ce]'); if (!b) return; const [a, x] = b.dataset.ce.split(':'), r = [...(mine || []), ...(all || [])].find(z => z.id === x);
  try {
    if (a === 'new') { form = !form; rr(); }
    if (a === 'print') printCert(r);
    if (a === 'issue') { b.disabled = true; await issue(r); toast(`Issued ${r.no}. Printing now.`); printCert(r); load(); }
    if (a === 'rej') { const note = (prompt('Why can’t it be issued? (They will see this.)') || '').trim(); if (!note) return; await updateDoc(D('certreq', x), { status: 'rejected', note: note.slice(0, 200) }); load(); }
  } catch (x2) { toast(errMsg(x2), true); b.disabled = false; }
});
document.addEventListener('submit', async e => {
  if (!['certs', 'mycerts'].includes(S.view) || e.target.id !== 'ceForm') return; e.preventDefault();
  try { await askFor(e.target, S.me.student ? 'student' : 'staff'); form = false; toast('Request sent to the office.'); load(); } catch (x) { toast(errMsg(x), true); }
});
export const resetCerts = () => { mine = null; all = null; };
