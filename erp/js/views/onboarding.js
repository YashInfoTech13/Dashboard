// New staff joining — from HR's first entry to full ERP access, in nine visible steps.
// HR enters → login email goes out → the new person fills details and documents → Head HR checks →
// Dean approves and assigns a program lead → IT registers the thumb → ID card is made automatically and handed over →
// the college admin switches on full access → ready. Everyone involved sees the same status and gets an email when it is their turn.
import { linksPicker, readLinks } from '../extlinks.js?v=202612141025';
import { auditIn, audit } from '../audit.js?v=202612141025';
import { doc, getDoc, getDocs, updateDoc, writeBatch, collection, arrayUnion, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { tabsField, readTabs } from '../tabpick.js?v=202612141025';
import { C, D, S, db, esc, setting, toast, errMsg, isManager, isApprover, lvlOf, LEVELS, activeStaff, av, showId, nextEmpId, today, fmt, toEmp, genPw, loginFor, loginKey, appUrl, missingRequired, isLead, lvlName } from '../core.js?v=202612141025';
import { has, PERMS, PRESETS, stamp, tabs, pill, empty, rr, confirm2 } from '../money.js?v=202612141025';
import { pubOf } from '../data.js?v=202612141025';
import { myDocs, docSummary } from './documents.js?v=202612141025';
import { issueStaffCard } from './idcards.js?v=202612141025';
import { cardFront, cardBack, cardStyles, printCards, loadOffers, withNet, loadNet } from '../cardkit.js?v=202612141025';

export const STAGES = [
  { k: 'entry', n: 'HR entry', d: 'Basic details entered and submitted', who: 'HR' },
  { k: 'email', n: 'Login email', d: 'ERP ID, one-time password and login link emailed', who: 'Automatic' },
  { k: 'details', n: 'Details & documents', d: 'Personal, academic and professional details, documents uploaded', who: 'New staff' },
  { k: 'hrhead', n: 'Head HR check', d: 'Details and documents cross-checked', who: 'Head HR' },
  { k: 'dean', n: 'Dean approval', d: 'Approved and program lead assigned', who: 'Dean' },
  { k: 'it', n: 'IT · thumb', d: 'Biometric (thumb) registration', who: 'IT' },
  { k: 'idcard', n: 'ID card', d: 'Card made automatically, printed and handed over', who: 'Library / ID cards' },
  { k: 'access', n: 'Full ERP access', d: 'All required modules switched on', who: 'College admin' },
  { k: 'ready', n: 'Ready', d: 'Onboarding complete, using the ERP', who: '' }
];
const ix = k => STAGES.findIndex(s => s.k === k);
const nm = k => (STAGES[ix(k)] || {}).n || k;
// Who acts on each step. "Explicit" holders get the email; admins can always step in.
const holds = (k, s) => ({ hrhead: has('hrhead', s), dean: has('dean', s) || lvlOf(s) === 'principal', it: has('it', s), idcard: has('idcard', s) || has('library', s), access: isManager(s), details: false })[k] || false;
const explicit = (k, s) => ({ hrhead: (s.perms || []).includes('hrhead'), dean: (s.perms || []).includes('dean') || lvlOf(s) === 'principal', it: (s.perms || []).includes('it'), idcard: (s.perms || []).some(p => p === 'idcard' || p === 'library'), access: lvlOf(s) === 'admin' })[k];
export const canAct = k => holds(k, S.me) || (S.isSuper && k !== 'details');
export const canSeeAll = () => has('hr') || has('hrhead') || has('dean') || has('it') || has('idcard') || has('library') || isApprover(S.me);
const holdersOf = k => { const ex = activeStaff().filter(s => explicit(k, s)); return (ex.length ? ex : activeStaff().filter(s => holds(k, s))).slice(0, 4); };

let list = null, sel = '', tab = 'status', F = { q: '', show: 'open' }, mine = null, newForm = false, busy = false;
async function load() { try { const sn = await getDocs(C('onboard')); list = sn.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (x) { list = list || []; toast(errMsg(x), true); } rr(); }
export async function myOnboard() { if (mine === null) { try { const s = await getDoc(D('onboard', S.uid)); mine = s.exists() ? { id: s.id, ...s.data() } : false; } catch (_) { mine = false; } } return mine; }
export const obCached = () => mine;
export const obTodo = () => (list || []).filter(o => o.stage !== 'ready' && canAct(o.stage));
export function loadOnboard() { if (list === null && canSeeAll()) { list = []; load(); } }

// Email the people who act on a step (or the new joiner).
function notify(bt, toUids, ob, action, note = '') {
  for (const u of [...new Set(toUids)].slice(0, 5)) bt.set(doc(collection(db, 'outbox')), { kind: 'onboard', toUid: u, cid: S.cid, data: { stage: ob.stage, name: ob.name, action, note: String(note || '').slice(0, 300), by: S.me.name || '' }, at: Date.now() });
}
async function move(ob, done, next, extra = {}, msg = '') {
  const st = { ...(ob.st || {}), [done]: { at: Date.now(), by: S.uid, byName: S.me.name || '', ...extra } };
  const bt = writeBatch(db), upd = { stage: next, st, back: null, updatedAt: Date.now(), log: arrayUnion(stamp(nm(done) + ' done', extra.note ? { note: extra.note } : {})) };
  bt.update(D('onboard', ob.id), upd);
  const nob = { ...ob, ...upd };
  if (next !== 'ready') notify(bt, holdersOf(next).map(s => s.id), nob, 'todo');
  notify(bt, [ob.id], nob, 'done');
  await bt.commit(); Object.assign(ob, { stage: next, st, back: null });
  toast(msg || `${nm(done)} done. ${next === 'ready' ? 'Onboarding complete.' : 'Now with ' + STAGES[ix(next)].who + '.'}`);
}

export default {
  render(el) {
    cardStyles();
    if (!canSeeAll()) { if (mine === null) { myOnboard().then(rr); el.innerHTML = '<p class="mut">Loading…</p>'; return; } el.innerHTML = `<div class="vhead"><div><h1>My joining</h1><p class="mut">Your onboarding steps and who is on each one.</p></div></div>${mine ? selfView(mine) : empty('You have no joining steps open. Welcome aboard!')}`; return; }
    if (list === null) { list = []; load(); }
    const o = list.find(x => x.id === sel);
    const T = [['status', 'Status & follow-up'], ['timeline', 'Timeline']];
    el.innerHTML = `<div class="vhead"><div><h1>New staff joining</h1><p class="mut">From offer to full access in nine steps. Everyone involved sees the same status and gets an email when it is their turn.</p></div>
      <div class="row">${has('hr') ? '<button class="pri" data-ob="new">+ New staff entry</button>' : ''}</div></div>
      ${newForm ? entryForm() : ''}${kpis()}
      ${o ? detail(o) : `${tabs(T, tab, 'data-obt')}${tab === 'status' ? statusTable() : timelineAll()}`}`;
  }
};
function kpis() {
  const open = list.filter(x => x.stage !== 'ready'), done = list.filter(x => x.stage === 'ready'), month = today().slice(0, 7);
  const dur = done.map(x => ((x.st?.access?.at || x.updatedAt || 0) - (x.at || 0)) / 864e5).filter(v => v > 0);
  return `<div class="kpis k4"><div><span class="mut sm">Joining now</span><b>${open.length}</b></div><div><span class="mut sm">Waiting on you</span><b>${obTodo().length}</b></div>
    <div><span class="mut sm">Completed this month</span><b>${done.filter(x => new Date(x.st?.access?.at || 0).toISOString().slice(0, 7) === month).length}</b></div><div><span class="mut sm">Average days to complete</span><b>${dur.length ? Math.round(dur.reduce((a, b) => a + b, 0) / dur.length * 10) / 10 : '—'}</b></div></div>`;
}
const cell = (o, k) => { const i = ix(o.stage), j = ix(k); return j < i || o.stage === 'ready' ? '<span class="obs ok" title="Done">✓<i>Done</i></span>' : j === i ? `<span class="obs now" title="In progress">◔<i>${o.back && k === 'details' ? 'Sent back' : 'In progress'}</i></span>` : '<span class="obs" title="Pending">○<i>Pending</i></span>'; };
function statusTable() {
  const rows = list.filter(o => (F.show === 'all' || (F.show === 'open' ? o.stage !== 'ready' : F.show === 'mine' ? canAct(o.stage) : o.stage === 'ready')) && (!F.q || [o.name, o.empId, o.dept, o.role].join(' ').toLowerCase().includes(F.q.toLowerCase())));
  return `<div class="ctl card"><div><label for="obQ">Search</label><input id="obQ" type="search" value="${esc(F.q)}" placeholder="Name, ID, department…"></div><div><label for="obShow">Show</label><select id="obShow">${[['open', 'In progress'], ['mine', 'Waiting on me'], ['done', 'Completed'], ['all', 'Everyone']].map(([k, n]) => `<option value="${k}"${F.show === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
    ${rows.length ? `<div class="scroll"><table class="staff obt"><thead><tr><th>New staff</th><th>Current step</th><th>Details</th><th>Head HR</th><th>Dean</th><th>IT · thumb</th><th>ID card</th><th>ERP</th><th></th></tr></thead><tbody>
    ${rows.map(o => `<tr><td><button class="link" data-ob="open:${o.id}"><span class="ph">${av(o.empId || o.id, o.name, 30)}<span><b>${esc(o.name)}</b><span class="sm mut" style="display:block">${esc(o.role || '')} · ${esc(o.dept || '')}</span></span></span></button></td>
      <td>${o.stage === 'ready' ? pill('Completed', 'tl') : `<b>${esc(nm(o.stage))}</b><span class="sm mut" style="display:block">${esc(STAGES[ix(o.stage)].who)} · ${days(o)}</span>`}</td>
      ${['details', 'hrhead', 'dean', 'it', 'idcard', 'access'].map(k => `<td>${cell(o, k)}</td>`).join('')}
      <td>${o.stage === 'ready' ? '' : canAct(o.stage) ? `<button class="pri" data-ob="open:${o.id}">Act now</button>` : `<button data-ob="follow:${o.id}" title="Email a reminder to ${esc(o.stage === 'details' ? o.name : STAGES[ix(o.stage)].who)}">Follow up</button>`}</td></tr>`).join('')}</tbody></table></div>` : empty(F.show === 'open' ? 'Nobody is joining right now.' + (has('hr') ? ' Start with “New staff entry”.' : '') : 'Nothing here.')}`;
}
const days = o => { const t = (o.st && o.st[STAGES[ix(o.stage) - 1]?.k]?.at) || o.at || Date.now(), d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'since today' : `${d} day${d > 1 ? 's' : ''} waiting`; };
function timelineAll() {
  const open = list.filter(o => o.stage !== 'ready');
  return open.length ? open.map(o => `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(o.name)}</b><button data-ob="open:${o.id}">Open</button></div>${steps(o, true)}</div>`).join('') : empty('Nobody is joining right now.');
}
function steps(o, compact) {
  const i = ix(o.stage);
  return `<ol class="obline${compact ? ' compact' : ''}">${STAGES.map((s, j) => { const st = (o.st || {})[s.k], cls = j < i || o.stage === 'ready' ? 'ok' : j === i ? 'now' : '';
    return `<li class="${cls}"><span class="dot">${cls === 'ok' ? '✓' : j + 1}</span><div><b>${s.n}</b>${compact ? '' : `<span class="sm mut">${s.d}</span>`}<span class="sm">${st ? `${esc(st.byName || 'Done')} · ${new Date(st.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${st.lead ? ' · lead ' + esc(st.leadName || '') : ''}${st.bio ? ' · thumb ID ' + esc(st.bio) : ''}${st.cardNo ? ' · ' + esc(st.cardNo) : ''}` : cls === 'now' ? `<i class="mut">With ${esc(s.who)}</i>` : ''}</span></div></li>`; }).join('')}</ol>`;
}
function detail(o) {
  const st = S.staff.find(s => s.id === o.id) || {}, act = canAct(o.stage), leads = activeStaff().filter(s => isLead(s));
  const k = o.stage;
  const back = ['hrhead', 'dean'].includes(k) && act ? `<button data-ob="back:${o.id}">Send back for correction</button>` : '';
  const panel = !act && k !== 'details' ? '' : k === 'details' ? (has('hr') ? `<div class="card inset"><p>${esc(o.name.split(' ')[0])} is filling in details and documents.${o.back ? ` Sent back: “${esc(o.back.note)}”` : ''}</p><div class="row"><a class="btn" href="#documents" data-ob="docs:${o.id}">Open their file</a><button data-ob="follow:${o.id}">Remind them</button><button data-ob="submit:${o.id}">Submit on their behalf</button></div></div>` : '')
    : k === 'hrhead' ? `<div class="card inset"><p>Cross-check the details and documents, then approve or send back.</p><div class="row"><a class="btn" href="#documents" data-ob="docs:${o.id}">Open their documents</a><button class="pri" data-ob="ok:${o.id}">Approve</button>${back}</div></div>`
    : k === 'dean' ? `<form class="card inset fgrid" data-dean="${o.id}"><div><label>Program lead (reports to)</label><select name="lead" required><option value="">Choose…</option>${leads.map(s => `<option value="${s.id}">${esc(s.name)} · ${esc(s.role || lvlName(s))}</option>`).join('')}</select></div><div><label>Program / school</label><input name="prog" maxlength="60" value="${esc(o.program || '')}" list="obProgs"><datalist id="obProgs">${(setting('programs') || []).map(p => `<option>${esc(p)}</option>`).join('')}</datalist></div><div class="wide row"><button class="pri">Approve and assign</button>${back}</div></form>`
    : k === 'it' ? `<form class="card inset fgrid" data-it="${o.id}"><div><label>Thumb / biometric user ID</label><input name="bio" required maxlength="30" placeholder="ID on the attendance machine"></div><div><label>Machine / location</label><input name="dev" maxlength="60" placeholder="e.g. Main gate"></div><div class="wide"><button class="pri">Registered · make the ID card</button></div><p class="sm mut wide">Saving this makes the ID card automatically and sends it to the ID-card desk.</p></form>`
    : k === 'idcard' ? `<div class="card inset"><p>The card was made automatically${o.st?.idcard_made ? ' (' + esc(o.st.idcard_made.cardNo || '') + ')' : ''}. Print it, hand it over, then mark it here.</p><div id="obCard" class="idwrap"></div><div class="row"><button data-ob="print:${o.id}">Print card</button><button data-ob="remake:${o.id}">Remake card</button><button class="pri" data-ob="given:${o.id}">Card handed over</button></div></div>`
    : k === 'access' ? `<form class="card inset" data-acc="${o.id}"><p>Switch on the modules ${esc(o.name.split(' ')[0])} needs, then activate full access.</p><div class="row" style="flex-wrap:wrap">${PRESETS.map(([n, p]) => `<button type="button" class="chip" data-preset="${p.join(',')}">${esc(n)}</button>`).join('')}</div>
        <fieldset class="perms">${PERMS.map(([pk, pn, pd]) => `<label class="chk"><input type="checkbox" name="perm" value="${pk}"${(st.perms || []).includes(pk) ? ' checked' : ''}> <b>${pn}</b> <span class="sm mut">${pd}</span></label>`).join('')}</fieldset>${(() => { const sf = S.staff.find(x => x.id === o.id) || {}; return tabsField(sf.tabs, sf.level || o.level, sf.perms || st.perms || [], sf.role || o.role); })()}<input type="hidden" name="level" value="${esc(o.level || 'faculty')}"><input type="hidden" name="role" value="${esc(o.role || '')}"><div class="save"><button class="pri">Activate full access</button></div></form>` : '';
  if (k === 'idcard') setTimeout(async () => { const box = document.getElementById('obCard'); if (!box) return; try { const s = await getDoc(D('idcards', 's_' + o.id)); if (s.exists()) { const c = s.data(), offs = await loadOffers(S.cid, 'staff'); await loadNet(); box.innerHTML = cardFront(c, withNet(S.college)) + cardBack(c, withNet(S.college), offs); box.dataset.no = c.no; } else box.innerHTML = '<p class="mut">No card yet: press “Remake card”.</p>'; } catch (_) {} }, 30);
  return `<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><button class="link" data-ob="open:">← Everyone joining</button><h2 style="margin:4px 0">${esc(o.name)}</h2>
    <p class="sm mut">${esc(o.empId || '')} · ${esc(o.role || '')} · ${esc(o.dept || '')}${o.doj ? ' · joins ' + fmt(o.doj, { day: 'numeric', month: 'short', year: 'numeric' }) : ''} · ${esc(o.email || '')}</p></div>
    ${o.stage === 'ready' ? pill('Completed', 'tl') : pill('Now: ' + nm(o.stage), 'wip')}</div>
    ${o.back && o.stage === 'details' ? `<p class="bad">Sent back by ${esc(o.back.byName)}: “${esc(o.back.note)}”</p>` : ''}
    ${panel || (o.stage !== 'ready' ? `<p class="mut">Waiting on ${esc(STAGES[ix(o.stage)].who)}. <button data-ob="follow:${o.id}">Send a reminder</button></p>` : '')}
    ${steps(o)}
    <details><summary>History</summary><ol class="trail">${(o.log || []).map(l => `<li><b>${esc(l.what)}</b> · ${esc(l.byName)} · ${new Date(l.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${l.note ? ' · ' + esc(l.note) : ''}</li>`).join('')}</ol></details></div>`;
}
// The new joiner's own view (mobile friendly): progress ring, steps, and what to do now.
export function selfView(o, small) {
  const i = o.stage === 'ready' ? STAGES.length : ix(o.stage), pct = Math.round(i / STAGES.length * 100);
  const now = o.stage === 'details' ? `<p><b>Your turn:</b> fill in your profile, upload your documents and experience, then submit.</p>${o.back ? `<p class="bad">HR asked for a change: “${esc(o.back.note)}”</p>` : ''}<div class="row"><a class="btn" href="#documents">My documents</a><a class="btn" href="#profile">My profile</a><button class="pri" data-ob="submitme">Submit for verification</button></div>`
    : o.stage === 'ready' ? '<p>All done. Welcome aboard!</p>' : `<p>Now with <b>${esc(STAGES[ix(o.stage)].who)}</b>: ${esc(STAGES[ix(o.stage)].d.toLowerCase())}. You will get an email at each step.</p>`;
  return `<div class="card obself${small ? ' small' : ''}"><div class="row" style="gap:18px;align-items:center"><div class="ring" style="--p:${pct}"><b>${pct}%</b><span>${o.stage === 'ready' ? 'Complete' : 'In progress'}</span></div><div style="flex:1"><h2 style="margin:0">Your joining</h2>${now}</div></div>
    <ul class="obchk">${STAGES.map((s, j) => `<li class="${j < i ? 'ok' : j === i ? 'now' : ''}"><span>${j < i ? '✓' : j === i ? '◔' : '○'}</span>${s.n}</li>`).join('')}</ul></div>`;
}
function entryForm() {
  const lv = LEVELS.filter(l => !['admin', 'subadmin'].includes(l.k));
  const ds = [...new Set([...(setting('departments') || []), ...S.staff.map(s => s.dept).filter(Boolean)])].sort();
  return `<form id="obForm" class="card"><div class="row" style="justify-content:space-between"><h2>New staff entry</h2><button type="button" data-ob="new">Close</button></div>
    <p class="sm mut">Submitting creates their ERP login and emails the ID, one-time password and link straight away. They get limited access (profile, documents, ID card) until the admin activates full access.</p>
    <div class="fgrid"><div><label for="obName">Full name *</label><input id="obName" required maxlength="80"></div><div><label for="obEmail">Email *</label><input id="obEmail" type="email" required maxlength="120"></div>
    <div><label for="obId">Employee ID *</label><input id="obId" required maxlength="40" value="${esc(nextEmpId([...(S.roster || []), ...(S.staff || [])]))}" placeholder="e.g. EMP012"></div><div><label for="obPhone">Mobile</label><input id="obPhone" type="tel" maxlength="15"></div>
    <div><label for="obDept">Department *</label><select id="obDept" required><option value="">Choose…</option>${ds.map(d => `<option>${esc(d)}</option>`).join('')}</select></div>
    <div><label for="obRole">Designation *</label><input id="obRole" required maxlength="80" placeholder="e.g. Assistant Professor"></div>
    <div><label for="obLevel">Level</label><select id="obLevel">${lv.map(l => `<option value="${l.k}"${l.k === 'faculty' ? ' selected' : ''}>${l.n}</option>`).join('')}</select></div>
    <div><label for="obDoj">Joining date *</label><input id="obDoj" type="date" required value="${today()}"></div>
    <div><label for="obType">Employment type</label><select id="obType">${['Permanent', 'Probation', 'Contract', 'Visiting', 'Ad-hoc'].map(x => `<option>${x}</option>`).join('')}</select></div>
    <div><label for="obProg">Program / school</label><input id="obProg" maxlength="60" list="obProgs2"><datalist id="obProgs2">${(setting('programs') || []).map(p => `<option>${esc(p)}</option>`).join('')}</datalist></div></div>
    ${tabsField(null, 'faculty', [], '', 'custom')}${linksPicker([])}
    <div class="save"><button class="pri">Submit and send login email</button><span class="sm" id="obMsg"></span></div></form>`;
}

async function createJoiner(f) {
  const g = id => document.getElementById(id), m = g('obMsg');
  const name = g('obName').value.trim(), email = g('obEmail').value.trim().toLowerCase(), empId = g('obId').value.trim(), emp = toEmp(empId);
  if (!emp || emp.includes('@')) { m.textContent = 'Employee ID: letters and numbers only.'; return; }
  if (S.staff.some(s => s.active && s.emp === emp)) { m.textContent = 'That Employee ID is already in use.'; return; }
  if (S.staff.some(s => s.active && (s.email || '').toLowerCase() === email)) { m.textContent = 'That email already has an account here.'; return; }
  const btn = f.querySelector('.pri'); btn.disabled = true; m.textContent = 'Creating the login…';
  try {
    const pw = genPw(), { uid, existing } = await loginFor(email, pw);
    if (S.staff.some(s => s.id === uid)) { m.textContent = 'This person already has an account in this college.'; btn.disabled = false; return; }
    const rec = { name: name.slice(0, 80), emp, empId: empId.slice(0, 40), email, authEmail: email, level: g('obLevel').value, role: g('obRole').value.trim().slice(0, 80), dept: g('obDept').value, phone: g('obPhone').value.trim().slice(0, 15), active: true, limited: true, mustChange: !existing, createdAt: Date.now(), createdBy: S.uid, ...(readTabs(f) ? { tabs: readTabs(f) } : {}), ...(readLinks(f).length ? { extLinks: readLinks(f) } : {}) };
    const ob = { uid, name: rec.name, empId: rec.empId, email, dept: rec.dept, role: rec.role, level: rec.level, doj: g('obDoj').value, empType: g('obType').value, program: g('obProg').value.trim(), stage: 'details', at: Date.now(), by: S.uid, byName: S.me.name || '',
      st: { entry: { at: Date.now(), by: S.uid, byName: S.me.name || '' }, email: { at: Date.now(), byName: 'Automatic' } }, log: [stamp('HR entry'), stamp('Login email queued')] };
    const bt = writeBatch(db);
    bt.set(D('staff', uid), rec); bt.set(D('roster', uid), pubOf(rec)); bt.set(D('onboard', uid), ob);
    bt.set(doc(db, 'logins', loginKey(S.cid, emp)), { email, uid, cid: S.cid });
    if (!existing) { bt.set(doc(db, 'logins', email), { email, uid, cid: S.cid }); bt.set(doc(db, 'users', uid), { cid: S.cid }); }
    bt.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid: S.cid, data: { tempPw: existing ? '' : pw, existing, loginUrl: appUrl(), empId: rec.empId, email, name: rec.name, role: rec.role, college: setting('orgName') }, at: Date.now() });
    await bt.commit();
    newForm = false; sel = uid; toast(`${rec.name} added. Login details are on their way to ${email}.`); load();
  } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'That email already has a login.' : errMsg(x); btn.disabled = false; }
}
async function submitDetails(o, self) {
  if (self) {
    if (missingRequired(S.profile).length) { toast('Fill in your profile first: ' + missingRequired(S.profile).map(f => f[1]).join(', '), true); location.hash = '#profile'; return; }
    const sm = docSummary(await myDocs()); if (sm.missing.length) { toast('Upload these first: ' + sm.missing.map(x => x.n).join(', '), true); location.hash = '#documents'; return; }
  }
  await move(o, 'details', 'hrhead', self ? {} : { note: 'Submitted by HR' }, 'Submitted. Head HR will check your details and documents.');
}

document.addEventListener('input', e => { if (S.view === 'onboarding' && e.target.id === 'obQ') { F.q = e.target.value; clearTimeout(window.__obT); window.__obT = setTimeout(rr, 250); } });
document.addEventListener('change', e => { if (S.view === 'onboarding' && e.target.id === 'obShow') { F.show = e.target.value; rr(); } });
document.addEventListener('click', async e => {
  if (!['onboarding', 'home'].includes(S.view)) return;
  const t = e.target.closest('[data-obt]'); if (t) { tab = t.dataset.obt; rr(); return; }
  const pr = e.target.closest('[data-preset]'); if (pr) { const f = pr.closest('form'); const want = pr.dataset.preset.split(','); for (const i of f.querySelectorAll('[name=perm]')) if (want.includes(i.value)) i.checked = true; pr.classList.add('on'); return; }
  const b = e.target.closest('[data-ob]'); if (!b || busy) return; const [a, id] = b.dataset.ob.split(':'), o = (list || []).find(x => x.id === id);
  try {
    if (a === 'new') { newForm = !newForm; rr(); window.scrollTo(0, 0); return; }
    if (a === 'open') { sel = id || ''; rr(); window.scrollTo(0, 0); return; }
    if (a === 'docs') { sessionStorage.setItem('erp-docs-who', id); return; }
    busy = true;
    if (a === 'submitme') { const m = await myOnboard(); if (m && m.stage === 'details') { await submitDetails(m, true); mine = null; await myOnboard(); rr(); } }
    if (a === 'submit') await submitDetails(o, false);
    if (a === 'ok' && o.stage === 'hrhead') await move(o, 'hrhead', 'dean');
    if (a === 'back') { const note = (prompt('What should they correct? They will get this note by email.') || '').trim(); if (note) { const bt = writeBatch(db), bk = { note: note.slice(0, 300), by: S.uid, byName: S.me.name, at: Date.now() }; bt.update(D('onboard', o.id), { stage: 'details', back: bk, updatedAt: Date.now(), log: arrayUnion(stamp('Sent back from ' + nm(o.stage), { note: bk.note })) }); notify(bt, [o.id], { ...o, stage: 'details' }, 'back', note); await bt.commit(); Object.assign(o, { stage: 'details', back: bk }); toast('Sent back. They have been emailed your note.'); } }
    if (a === 'follow') { const k = o.stage, bt = writeBatch(db); notify(bt, k === 'details' ? [o.id] : holdersOf(k).map(s => s.id), o, 'follow'); bt.update(D('onboard', o.id), { log: arrayUnion(stamp('Follow-up sent for ' + nm(k))) }); await bt.commit(); toast(`Reminder emailed to ${k === 'details' ? o.name : STAGES[ix(k)].who}.`); }
    if (a === 'print') { const s = await getDoc(D('idcards', 's_' + o.id)); if (s.exists()) { await loadNet(); printCards([s.data()], withNet(S.college), () => []); } }
    if (a === 'remake') { const c = await issueStaffCard(o.id); await updateDoc(D('onboard', o.id), { st: { ...(o.st || {}), idcard_made: { at: Date.now(), byName: S.me.name, cardNo: c.no } } }); toast('Card remade.'); }
    if (a === 'given' && o.stage === 'idcard') { const s = await getDoc(D('idcards', 's_' + o.id)); const no = s.exists() ? s.data().no : ''; if (s.exists()) await updateDoc(D('idcards', 's_' + o.id), { delivered: true, deliveredAt: Date.now(), deliveredBy: S.me.name }); await move(o, 'idcard', 'access', { cardNo: no }); }
  } catch (x) { toast(errMsg(x), true); }
  busy = false; rr();
});
document.addEventListener('submit', async e => {
  if (S.view !== 'onboarding') return; const f = e.target;
  if (f.id === 'obForm') { e.preventDefault(); await createJoiner(f); return; }
  const o = (list || []).find(x => x.id === (f.dataset.dean || f.dataset.it || f.dataset.acc)); if (!o) return; e.preventDefault();
  const btn = f.querySelector('.pri'); btn.disabled = true;
  try {
    if (f.dataset.dean) { const lead = activeStaff().find(s => s.id === f.lead.value); await move(o, 'dean', 'it', { lead: f.lead.value, leadName: lead ? lead.name : '', program: f.prog.value.trim() }); }
    if (f.dataset.it) {
      const bio = f.bio.value.trim(); let c = null; try { c = await issueStaffCard(o.id); } catch (x) { toast('Thumb saved, but the ID card could not be made: ' + errMsg(x), true); }
      const st = { ...(o.st || {}), ...(c ? { idcard_made: { at: Date.now(), byName: 'Automatic', cardNo: c.no } } : {}) }; o.st = st;
      await move(o, 'it', 'idcard', { bio, dev: f.dev.value.trim() }, c ? `Thumb registered. ID card ${c.no} made and sent to the ID-card desk.` : '');
    }
    if (f.dataset.acc) {
      const perms = [...f.querySelectorAll('[name=perm]:checked')].map(i => i.value), s = S.staff.find(x => x.id === o.id) || {};
      const tabs = readTabs(f), bt = writeBatch(db); bt.update(D('staff', o.id), { limited: false, perms, tabs: tabs || deleteField() }); auditIn(bt, 'Full access switched on', o.name, `roles ${perms.join(', ') || 'none'}`); await bt.commit();
      await move(o, 'access', 'ready', { perms: perms.join(', ') }, `Full access switched on for ${o.name}. Onboarding complete.`);
      void s;
    }
  } catch (x) { toast(errMsg(x), true); }
  btn.disabled = false; rr();
});
