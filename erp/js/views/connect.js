// Connect hub (add-on "connect"): Alumni Connect, T&P Connect and Reach in one place.
//  · Alumni join through a public link (no login) or are added by T&P; approved alumni appear in a directory students can
//    browse (no phone or email shown to students). Alumni can offer to mentor; students ask for mentoring and T&P connects them.
//  · Jobs, internships and alumni referrals for students. Recruiters register through a public link; T&P keeps the
//    recruiter directory. Students ask T&P questions; answered questions are visible to every student.
//  · Reach: one message to students, parents, alumni or recruiters, by notice, WhatsApp or email, with the join links and QR codes.
// Data: alum/{id}, jobs/{id}, mreq/{id}, recr/{id}, tpqa/{id}, pubreg/{id} (public sign-ups waiting for approval).
import { getDocs, addDoc, updateDoc, deleteDoc, setDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, safeUrl, isApprover, appUrl } from '../core.js?v=202612261313';
import { tabs, pill, empty, rr, has, csv, confirm2 } from '../money.js?v=202612261313';
import { className } from '../academics.js?v=202612261313';
import { postNews } from '../tpnews.js?v=202612261313';
import { qrSvg } from '../cardface.js?v=202612261313';

export const canManage = () => S.isSuper || isApprover(S.me) || has('tp') || has('iqac');
const joinLink = f => appUrl().replace(/\/erp\/?(\?.*)?$/, '/erp/') + `connect.html?c=${encodeURIComponent(S.cid)}&f=${f}`;

let A = null, J = [], MR = [], R = [], Q = [], PR = [], key = '', busy = false, tab = '', form = '', q = '';
async function load() {
  if (busy) return; busy = true; const m = canManage(), safe = async f => { try { return await f(); } catch (_) { return []; } };
  const all = sn => sn.docs.map(d => ({ id: d.id, ...d.data() }));
  [A, J, MR, R, Q, PR] = await Promise.all([
    safe(async () => all(await getDocs(m || !S.me.student ? C('alum') : query(C('alum'), where('show', '==', true))))),
    safe(async () => all(await getDocs(C('jobs')))),
    safe(async () => all(await getDocs(m ? C('mreq') : query(C('mreq'), where('uid', '==', S.uid))))),
    m ? safe(async () => all(await getDocs(C('recr')))) : [],
    safe(async () => m ? all(await getDocs(C('tpqa'))) : [...all(await getDocs(query(C('tpqa'), where('answered', '==', true)))), ...all(await getDocs(query(C('tpqa'), where('uid', '==', S.uid))))]),
    m ? safe(async () => all(await getDocs(C('pubreg')))) : []]);
  const seen = new Set(); Q = Q.filter(x => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => b.at - a.at);
  J.sort((a, b) => b.at - a.at); A.sort((a, b) => (b.batch || 0) - (a.batch || 0) || a.name.localeCompare(b.name));
  key = S.cid + S.uid; busy = false; rr();
}
export const resetConnect = () => { A = null; key = ''; };
const fld = (n, l, t = 'text', req = '', ph = '') => `<div><label>${l}${req ? ' *' : ''}</label><input name="${n}" type="${t}" maxlength="${t === 'url' ? 300 : 90}" ${req} placeholder="${ph}"></div>`;
function alumniView(m) {
  const L = A.filter(a => (m || a.show) && (!q || [a.name, a.org, a.role, a.city, a.prog, a.batch].join(' ').toLowerCase().includes(q.toLowerCase())));
  const pend = PR.filter(p => p.type === 'alumni');
  return `${m ? `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span class="sm mut">${A.filter(a => a.show).length} in the directory · ${pend.length} waiting</span><span class="row"><button data-cx="addal">+ Add alumnus</button><button data-cx="csval">Export</button></span></div>` : ''}
    ${form === 'al' ? `<form class="card" id="cxAl"><div class="fgrid">${fld('name', 'Name', 'text', 'required')}${fld('batch', 'Passing year', 'number', 'required')}${fld('prog', 'Programme')}${fld('org', 'Company / university')}${fld('role', 'Designation')}${fld('city', 'City')}${fld('email', 'Email', 'email')}${fld('phone', 'Mobile', 'tel')}${fld('linkedin', 'LinkedIn', 'url', '', 'https://')}<div><label class="chk" style="margin-top:28px"><input type="checkbox" name="mentor"> Happy to mentor students</label></div></div><div class="save"><button class="pri">Add to directory</button><button type="button" data-cx="close">Close</button></div></form>` : ''}
    ${m && pend.length ? `<div class="card"><h3 style="margin-top:0">Joined through the link · waiting for approval</h3><ul class="inbox">${pend.map(p => `<li><div style="flex:1"><b>${esc(p.name)}</b> · ${esc(p.batch || '')} ${esc(p.prog || '')}<br><span class="sm mut">${esc([p.role, p.org, p.city].filter(Boolean).join(', '))} · ${esc(p.email || '')} ${esc(p.phone || '')}${p.mentor ? ' · will mentor' : ''}</span></div><button class="pri sm" data-cx="okal:${p.id}">Approve</button><button class="sm" data-cx="nopr:${p.id}">Remove</button></li>`).join('')}</ul></div>` : ''}
    <div class="ctl card"><div style="flex:1"><label for="cxQ">Search alumni</label><input id="cxQ" value="${esc(q)}" placeholder="Company, city, batch, programme"></div></div>
    ${L.length ? `<div class="algrid">${L.map(a => `<div class="alcard"><div class="av">${esc((a.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase())}</div><div style="flex:1;min-width:0"><b>${esc(a.name)}</b>${a.mentor ? ' <span class="tag tl">Mentor</span>' : ''}<br><span class="sm">${esc([a.role, a.org].filter(Boolean).join(' · '))}</span><br><span class="sm mut">${esc([a.prog, a.batch ? 'Batch ' + a.batch : '', a.city].filter(Boolean).join(' · '))}</span>
      <div class="row" style="gap:6px;margin-top:8px">${a.linkedin && safeUrl(a.linkedin) !== '#' ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(safeUrl(a.linkedin))}">LinkedIn ↗</a>` : ''}${!m && S.me.student && a.mentor ? `<button class="sm" data-cx="ask:${a.id}">Ask for mentoring</button>` : ''}${m ? `<span class="sm mut">${esc(a.email || '')} ${esc(a.phone || '')}</span><button class="link sm" data-cx="hide:${a.id}">${a.show ? 'Hide' : 'Show'}</button>` : ''}</div></div></div>`).join('')}</div>` : empty('No alumni yet. Share the alumni join link from Reach.')}`;
}
function jobsView(m) {
  const L = J.filter(j => !j.last || j.last >= today() || m);
  return `${m ? '<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button class="pri" data-cx="addjob">+ Post a job or referral</button></div>' : ''}
    ${form === 'job' ? `<form class="card" id="cxJob"><div class="fgrid">${fld('title', 'Role', 'text', 'required', 'e.g. Junior data analyst')}${fld('company', 'Company', 'text', 'required')}<div><label>Type</label><select name="kind"><option value="job">Job</option><option value="intern">Internship</option><option value="ref">Alumni referral</option></select></div>${fld('by', 'Referred by (alumnus)')}${fld('apply', 'Apply link or email', 'text', 'required')}${fld('last', 'Last date', 'date')}<div class="wide"><label>Details</label><textarea name="desc" rows="3" maxlength="800"></textarea></div></div><div class="save"><button class="pri">Post for students</button><button type="button" data-cx="close">Close</button></div></form>` : ''}
    ${L.length ? L.map(j => `<div class="card"><div class="row" style="justify-content:space-between"><div><b style="font-size:17px">${esc(j.title)}</b> · ${esc(j.company)} ${pill({ job: 'Job', intern: 'Internship', ref: 'Referral' }[j.kind] || 'Job', j.kind === 'ref' ? 'tl' : '')}</div><span class="sm mut">${j.last ? 'Apply by ' + esc(j.last) : ''}</span></div>${j.by ? `<p class="sm">Referred by <b>${esc(j.by)}</b></p>` : ''}${j.desc ? `<p style="white-space:pre-wrap">${esc(j.desc)}</p>` : ''}
      <div class="row">${/^https?:\/\//i.test(j.apply) ? `<a class="btn pri sm" target="_blank" rel="noopener" href="${esc(safeUrl(j.apply))}">Apply ↗</a>` : /@/.test(j.apply) ? `<a class="btn pri sm" href="mailto:${esc(j.apply)}?subject=${encodeURIComponent('Application: ' + j.title)}">Apply by email</a>` : `<span class="sm">${esc(j.apply)}</span>`}${m ? `<button class="link sm" data-cx="deljob:${j.id}">Remove</button>` : ''}</div></div>`).join('') : empty('No openings right now.')}`;
}
function mentorView(m) {
  const L = MR.sort((a, b) => b.at - a.at), al = id => A.find(a => a.id === id) || {};
  return L.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Student</th><th>Alumnus</th><th>About</th><th>Status</th></tr></thead><tbody>${L.map(r => `<tr><td>${esc(r.name)}<br><span class="sm mut">${esc(r.cls || '')}</span></td><td><b>${esc(r.alName)}</b>${m ? `<br><span class="sm mut">${esc(al(r.alId).email || '')} ${esc(al(r.alId).phone || '')}</span>` : ''}</td><td class="sm">${esc(r.topic)}</td><td>${r.status === 'asked' && m ? `<button class="pri sm" data-cx="conn:${r.id}">Mark connected</button>` : pill(r.status === 'asked' ? 'Asked' : 'Connected', r.status === 'asked' ? 'wip' : 'tl')}</td></tr>`).join('')}</tbody></table></div>` : empty(m ? 'No mentoring requests yet.' : 'Ask an alumnus marked “Mentor” in the directory.');
}
function recrView() {
  const pend = PR.filter(p => p.type === 'recruiter');
  return `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span class="sm mut">${R.length} recruiters · ${pend.length} new sign-ups</span><span class="row"><button data-cx="addre">+ Add recruiter</button><button data-cx="csvre">Export</button></span></div>
    ${form === 're' ? `<form class="card" id="cxRe"><div class="fgrid">${fld('company', 'Company', 'text', 'required')}${fld('hr', 'HR / contact person', 'text', 'required')}${fld('email', 'Email', 'email')}${fld('phone', 'Mobile', 'tel')}${fld('sector', 'Sector')}${fld('roles', 'Roles they hire for')}${fld('last', 'Last visit', 'date')}${fld('offers', 'Offers made (total)', 'number')}</div><div class="save"><button class="pri">Save</button><button type="button" data-cx="close">Close</button></div></form>` : ''}
    ${pend.length ? `<div class="card"><h3 style="margin-top:0">Registered through the link</h3><ul class="inbox">${pend.map(p => `<li><div style="flex:1"><b>${esc(p.company)}</b> · ${esc(p.hr)}<br><span class="sm mut">${esc(p.email || '')} ${esc(p.phone || '')} · ${esc(p.sector || '')} · ${esc(p.roles || '')}${p.note ? ' · “' + esc(p.note) + '”' : ''}</span></div><button class="pri sm" data-cx="okre:${p.id}">Add</button><button class="sm" data-cx="nopr:${p.id}">Remove</button></li>`).join('')}</ul></div>` : ''}
    ${R.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Company</th><th>Contact</th><th>Sector · roles</th><th>Last visit</th><th>Offers</th></tr></thead><tbody>${R.sort((a, b) => (b.last || '').localeCompare(a.last || '')).map(r => `<tr><td><b>${esc(r.company)}</b></td><td>${esc(r.hr)}<br><span class="sm">${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ''} ${esc(r.phone || '')}</span></td><td class="sm">${esc(r.sector || '')}<br>${esc(r.roles || '')}</td><td>${esc(r.last || '—')}</td><td>${esc(r.offers || 0)}</td></tr>`).join('')}</tbody></table></div>` : empty('No recruiters yet. Share the recruiter link from Reach.')}`;
}
function qaView(m) {
  return `${!m && S.me.student ? `<form class="card row" id="cxQa"><input name="q" required maxlength="300" placeholder="Ask T&P, e.g. Which companies take BCA freshers?" style="flex:1"><button class="pri">Ask</button></form>` : ''}
    ${Q.length ? Q.map(x => `<div class="card"><b>Q.</b> ${esc(x.q)} <span class="sm mut">· ${esc(m ? x.name : x.uid === S.uid ? 'You' : 'A student')}</span>${x.a ? `<p style="margin:8px 0 0"><b>A.</b> ${esc(x.a)} <span class="sm mut">· ${esc(x.aBy || 'T&P')}</span></p>` : m ? `<form class="cxA row" data-id="${x.id}" style="margin-top:8px"><input name="a" required maxlength="800" placeholder="Answer (all students will see it)" style="flex:1"><button class="pri">Answer</button></form>` : '<p class="sm mut" style="margin:6px 0 0">Waiting for T&P.</p>'}</div>`).join('') : empty('No questions yet.')}`;
}
function reachView() {
  const al = joinLink('alumni'), re = joinLink('recruiter');
  return `<div class="cards2"><div class="card"><h3 style="margin-top:0">Alumni join link</h3><p class="sm">Share in batch WhatsApp groups. Alumni fill a 1-minute form; you approve them here.</p><div class="qrbox" role="img" aria-label="QR code for the alumni join link">${qrSvg(al, 160)}</div><p class="sm" style="word-break:break-all">${esc(al)}</p><div class="row"><button data-cx="copy:${esc(al)}">Copy link</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Dear alumni, join our Alumni Connect and help juniors with jobs and mentoring: ' + al)}">Share on WhatsApp</a></div></div>
    <div class="card"><h3 style="margin-top:0">Recruiter link</h3><p class="sm">Send to HR contacts. Companies register for campus hiring; they appear under Recruiters.</p><div class="qrbox" role="img" aria-label="QR code for the recruiter link">${qrSvg(re, 160)}</div><p class="sm" style="word-break:break-all">${esc(re)}</p><div class="row"><button data-cx="copy:${esc(re)}">Copy link</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Invite: register for campus recruitment at ' + (S.college?.name || 'our college') + ': ' + re)}">Share on WhatsApp</a></div></div></div>
    <form class="card" id="cxReach"><h3 style="margin-top:0">Send one message</h3><div class="fgrid"><div><label>To</label><select name="to"><option value="students">All students (notice + pop-up)</option>${(S.classes || []).map(c => `<option value="cls:${c.id}">Students of ${esc(className(c))}</option>`).join('')}<option value="alumni">Alumni (email / WhatsApp)</option><option value="recruiters">Recruiters (email)</option></select></div>
      <div class="wide"><label>Message *</label><textarea name="msg" rows="3" required maxlength="800" placeholder="e.g. Infosys campus drive on 12 Jan for BCA and BBA final year."></textarea></div></div>
      <div class="save"><button class="pri">Send</button></div><p class="sm mut">Students get a notice with a pop-up. For alumni and recruiters your email app opens with everyone in BCC, and a WhatsApp share opens for groups.</p></form>`;
}
export default {
  render(el) {
    if (!A || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    const m = canManage();
    const T = [['alumni', 'Alumni directory'], ['jobs', `Jobs & referrals${J.length ? ' · ' + J.length : ''}`], ['mentor', 'Mentoring'], ['qa', 'Ask T&P']];
    if (m) T.splice(3, 0, ['recr', `Recruiters${PR.some(p => p.type === 'recruiter') ? ' · new' : ''}`]), T.push(['reach', 'Reach & join links']);
    if (!T.some(t => t[0] === tab)) tab = T[0][0];
    el.innerHTML = `<div class="vhead"><div><h1>${S.me.student ? 'Alumni &amp; careers' : 'Connect hub'}</h1><p class="mut">${S.me.student ? 'Meet alumni, find jobs and referrals, and ask T&P.' : 'Alumni, recruiters, jobs, mentoring and one-click reach to students, alumni and recruiters.'}</p></div></div>
      <div class="kpis k4"><div><span class="mut sm">Alumni</span><b>${A.filter(a => a.show).length}</b></div><div><span class="mut sm">Mentors</span><b>${A.filter(a => a.show && a.mentor).length}</b></div><div><span class="mut sm">Open jobs</span><b>${J.filter(j => !j.last || j.last >= today()).length}</b></div><div><span class="mut sm">${m ? 'Recruiters' : 'My questions'}</span><b>${m ? R.length : Q.filter(x => x.uid === S.uid).length}</b></div></div>
      ${tabs(T, tab, 'data-cxt')}
      ${tab === 'alumni' ? alumniView(m) : tab === 'jobs' ? jobsView(m) : tab === 'mentor' ? mentorView(m) : tab === 'recr' ? recrView() : tab === 'qa' ? qaView(m) : reachView()}`;
  }
};
const val = (f, n) => (f[n] ? String(f[n].value || '').trim() : '');
document.addEventListener('input', e => { if (['connect', 'myconnect'].includes(S.view) && e.target.id === 'cxQ') { q = e.target.value; clearTimeout(window.__cxT); window.__cxT = setTimeout(() => { rr(); const i = document.getElementById('cxQ'); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } }, 250); } });
document.addEventListener('click', async e => {
  if (!['connect', 'myconnect'].includes(S.view)) return;
  const t = e.target.closest('[data-cxt]'); if (t) { tab = t.dataset.cxt; form = ''; rr(); return; }
  const b = e.target.closest('[data-cx]'); if (!b) return; const i = b.dataset.cx.indexOf(':'), a = i < 0 ? b.dataset.cx : b.dataset.cx.slice(0, i), id = i < 0 ? '' : b.dataset.cx.slice(i + 1);
  try {
    if (['addal', 'addjob', 'addre'].includes(a)) { form = { addal: 'al', addjob: 'job', addre: 're' }[a]; rr(); }
    if (a === 'close') { form = ''; rr(); }
    if (a === 'copy') { try { await navigator.clipboard.writeText(id); toast('Link copied.'); } catch (_) { prompt('Copy this link:', id); } }
    const p = PR.find(x => x.id === id);
    if (a === 'okal' && p) { const { type, at, ...rest } = p; delete rest.id; const r = await addDoc(C('alum'), { ...rest, show: true, src: 'link', at: Date.now(), by: S.uid }); A.unshift({ id: r.id, ...rest, show: true }); await deleteDoc(D('pubreg', id)); PR = PR.filter(x => x.id !== id); toast(`${p.name} is in the directory.`); rr(); }
    if (a === 'okre' && p) { const { type, at, note, ...rest } = p; delete rest.id; const r = await addDoc(C('recr'), { ...rest, notes: note || '', at: Date.now(), by: S.uid }); R.push({ id: r.id, ...rest }); await deleteDoc(D('pubreg', id)); PR = PR.filter(x => x.id !== id); toast(`${p.company} added.`); rr(); }
    if (a === 'nopr' && p) { if (!confirm2(b)) return; await deleteDoc(D('pubreg', id)); PR = PR.filter(x => x.id !== id); rr(); }
    const al = A.find(x => x.id === id);
    if (a === 'hide' && al) { await updateDoc(D('alum', id), { show: !al.show }); al.show = !al.show; rr(); }
    if (a === 'ask' && al) { const topic = (prompt(`What would you like to ask ${al.name}? (career, interview, higher studies…)`) || '').trim().slice(0, 300); if (!topic) return;
      const rec = { uid: S.uid, sid: S.me.sid, name: S.me.name, cls: S.me.className || '', alId: al.id, alName: al.name, topic, status: 'asked', at: Date.now() }; const r = await addDoc(C('mreq'), rec); MR.unshift({ id: r.id, ...rec }); toast('Sent to T&P. They will connect you with ' + al.name + '.'); }
    if (a === 'conn') { const r = MR.find(x => x.id === id); await updateDoc(D('mreq', id), { status: 'done', doneAt: Date.now() }); r.status = 'done'; await postNews({ kind: 'notice', title: `Mentoring: you are connected with ${r.alName}`, text: 'T&P has shared your request. Check your email or phone.', link: '#myconnect', aud: ['uid:' + r.uid] }).catch(() => {}); rr(); }
    if (a === 'deljob') { if (!confirm2(b)) return; await deleteDoc(D('jobs', id)); J = J.filter(x => x.id !== id); rr(); }
    if (a === 'csval') csv('alumni.csv', [['Name', 'Batch', 'Programme', 'Company', 'Designation', 'City', 'Email', 'Mobile', 'LinkedIn', 'Mentor'], ...A.map(x => [x.name, x.batch, x.prog, x.org, x.role, x.city, x.email, x.phone, x.linkedin, x.mentor ? 'Yes' : ''])]);
    if (a === 'csvre') csv('recruiters.csv', [['Company', 'Contact', 'Email', 'Mobile', 'Sector', 'Roles', 'Last visit', 'Offers'], ...R.map(x => [x.company, x.hr, x.email, x.phone, x.sector, x.roles, x.last, x.offers])]);
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!['connect', 'myconnect'].includes(S.view) || !['cxAl', 'cxJob', 'cxRe', 'cxQa', 'cxReach'].includes(f.id) && !f.classList.contains('cxA')) return; e.preventDefault();
  try {
    if (f.id === 'cxAl') { const rec = { name: val(f, 'name'), batch: +val(f, 'batch') || '', prog: val(f, 'prog'), org: val(f, 'org'), role: val(f, 'role'), city: val(f, 'city'), email: val(f, 'email'), phone: val(f, 'phone'), linkedin: val(f, 'linkedin'), mentor: f.mentor.checked, show: true, src: 'staff', at: Date.now(), by: S.uid }; const r = await addDoc(C('alum'), rec); A.unshift({ id: r.id, ...rec }); form = ''; toast('Added.'); }
    if (f.id === 'cxJob') { const rec = { title: val(f, 'title'), company: val(f, 'company'), kind: val(f, 'kind'), by: val(f, 'by'), apply: val(f, 'apply'), last: val(f, 'last'), desc: val(f, 'desc'), at: Date.now(), postedBy: S.uid }; const r = await addDoc(C('jobs'), rec); J.unshift({ id: r.id, ...rec }); form = '';
      await postNews({ kind: 'notice', title: `New ${rec.kind === 'intern' ? 'internship' : rec.kind === 'ref' ? 'alumni referral' : 'job'}: ${rec.title} at ${rec.company}`, text: rec.last ? 'Apply by ' + rec.last : '', link: '#myconnect', aud: ['students'] }).catch(() => {}); toast('Posted. Students have been told.'); }
    if (f.id === 'cxRe') { const rec = { company: val(f, 'company'), hr: val(f, 'hr'), email: val(f, 'email'), phone: val(f, 'phone'), sector: val(f, 'sector'), roles: val(f, 'roles'), last: val(f, 'last'), offers: +val(f, 'offers') || 0, at: Date.now(), by: S.uid }; const r = await addDoc(C('recr'), rec); R.push({ id: r.id, ...rec }); form = ''; toast('Saved.'); }
    if (f.id === 'cxQa') { const rec = { q: val(f, 'q'), uid: S.uid, name: S.me.name, answered: false, at: Date.now() }; const r = await addDoc(C('tpqa'), rec); Q.unshift({ id: r.id, ...rec }); f.reset(); toast('Sent to T&P.'); }
    if (f.classList.contains('cxA')) { const id = f.dataset.id, x = Q.find(y => y.id === id), upd = { a: val(f, 'a'), aBy: S.me.name, answered: true, aAt: Date.now() }; await updateDoc(D('tpqa', id), upd); Object.assign(x, upd);
      await postNews({ kind: 'notice', title: 'T&P answered your question', text: x.q.slice(0, 80), link: '#myconnect', aud: ['uid:' + x.uid] }).catch(() => {}); toast('Answered. Every student can now see it.'); }
    if (f.id === 'cxReach') { const to = val(f, 'to'), msg = val(f, 'msg');
      if (to === 'students' || to.startsWith('cls:')) { await postNews({ kind: 'notice', title: msg.slice(0, 90), text: msg, link: '#my', aud: [to === 'students' ? 'students' : to] }); toast('Sent to students with a pop-up.'); }
      else { const L = (to === 'alumni' ? A.filter(a => a.show) : R).map(x => x.email).filter(x => /@/.test(x || ''));
        if (L.length) location.href = `mailto:?bcc=${encodeURIComponent(L.join(','))}&subject=${encodeURIComponent((S.college?.short || 'College') + ': message')}&body=${encodeURIComponent(msg)}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'); toast(L.length ? `Email opened for ${L.length} ${to}.` : `No emails saved for ${to}; WhatsApp share opened.`); }
      f.reset(); }
  } catch (x) { toast(errMsg(x), true); }
  rr();
});
