// Admissions: enquiry → counselled → applied → documents → admitted (becomes a student record, fee billed) or lost. Follow-ups, WhatsApp, source funnel.
import { myLinks, linkBtn } from '../extlinks.js?v=202612141014';
import { getDocs, getDoc, addDoc, updateDoc, setDoc, arrayUnion, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, today, toast, errMsg, fmt, setting, addD } from '../core.js?v=202612141014';
import { className, classById, forget } from '../academics.js?v=202612141014';
import { autoLogins } from '../studentlogins.js?v=202612141014';
import { has, nextNo, stamp, tabs, pill, empty, csv, confirm2, rr } from '../money.js?v=202612141014';

let E = null, tab = 'board', form = '', open = '', prog = '', q = '';
export const STAGES = [['enquiry', 'Enquiry'], ['counselled', 'Counselled'], ['applied', 'Applied'], ['docs', 'Documents'], ['admitted', 'Admitted'], ['lost', 'Not joining']];
const SOURCES = ['Walk-in', 'Phone', 'Website', 'Referral', 'Social media', 'Newspaper', 'Education fair', 'School visit'];
const DOCS = ['10th marksheet', '12th marksheet', 'Leaving certificate', 'Aadhaar', 'Photo', 'Caste / category certificate', 'Migration certificate', 'Gap certificate'];
const canAdm = () => has('admissions');
async function load() { try { E = (await getDocs(C('enquiries'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (x) { E = []; toast(errMsg(x), true); } rr(); }
const stName = k => (STAGES.find(s => s[0] === k) || [k, k])[1];
const wa = e => `https://wa.me/${String(e.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(`Hello ${e.name.split(' ')[0]}, thank you for your interest in ${e.program || 'our programs'} at ${S.college?.name || 'our college'}. Can we help you with the next step of admission?`)}`;

export default {
  keep: () => !!document.querySelector('#enqForm[data-dirty]'),
  render(el) {
    if (!canAdm()) { el.innerHTML = empty('Admissions are handled by the admissions team. Ask your admin for <b>Admissions</b> access.'); return; }
    if (E === null) { E = []; load(); }
    const list = E.filter(e => (!prog || e.program === prog) && (!q || [e.name, e.phone, e.email, e.no].join(' ').toLowerCase().includes(q.toLowerCase())));
    const due = E.filter(e => e.followUp && e.followUp <= today() && !['admitted', 'lost'].includes(e.stage));
    el.innerHTML = `<div class="vhead"><div><h1>Admissions</h1><p class="mut">From the first enquiry to a student on the rolls.</p></div><div class="acts">${myLinks().map(linkBtn).join('')}<button class="pri" data-ad="form:new">+ New enquiry</button></div></div>
      <div class="kpis k4"><div><b>${E.length}</b><span>Enquiries</span></div><div><b>${E.filter(e => ['applied', 'docs'].includes(e.stage)).length}</b><span>Applications in progress</span></div><div><b>${E.filter(e => e.stage === 'admitted').length}</b><span>Admitted</span></div><div><b class="${due.length ? 'bad' : ''}">${due.length}</b><span>Follow-ups due</span></div></div>
      ${form ? enqForm() : ''}
      ${tabs([['board', 'Pipeline'], ['due', `Follow-ups${due.length ? ` <b class="nb">${due.length}</b>` : ''}`], ['funnel', 'Sources & conversion']], tab)}
      ${tab !== 'funnel' ? `<div class="ctl card"><div><label for="adProg">Program</label><select id="adProg"><option value="">All programs</option>${(setting('programs') || []).map(p => `<option${p === prog ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div><div><label for="adQ">Search</label><input id="adQ" type="search" value="${esc(q)}" placeholder="Name, phone, enquiry no."></div><div class="row" style="flex:0 0 auto"><button data-ad="csv">Download (CSV)</button></div></div>` : ''}
      ${tab === 'board' ? board(list) : tab === 'due' ? rows(due.filter(e => list.includes(e)), 'No follow-ups due.') : funnel()}`;
  }
};
function enqForm() {
  const e = form === 'new' ? { source: 'Walk-in', program: (setting('programs') || [])[0] } : E.find(x => x.id === form);
  return `<form id="enqForm" class="card" data-id="${form}"><div class="row" style="justify-content:space-between"><h2>${form === 'new' ? 'New enquiry' : 'Edit ' + esc(e.name)}</h2><button type="button" data-ad="form:">Close</button></div><div class="fgrid">
    ${[['name', 'Student name', 1], ['phone', 'Mobile', 1], ['email', 'Email'], ['parent', 'Parent name'], ['pPhone', 'Parent mobile'], ['school', 'School / college last attended'], ['marks', '12th / last exam %'], ['city', 'City']].map(([k, l, r]) => `<div><label>${l}</label><input name="${k}" maxlength="100"${r ? ' required' : ''} value="${esc(e[k] || '')}"></div>`).join('')}
    <div><label>Program</label><select name="program">${(setting('programs') || []).map(p => `<option${p === e.program ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
    <div><label>How they heard of us</label><select name="source">${SOURCES.map(s => `<option${s === e.source ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
    <div><label>Follow up on</label><input name="followUp" type="date" value="${esc(e.followUp || addD(today(), 2))}"></div>
    <div class="wide"><label>Notes</label><input name="notes" maxlength="300" value="${esc(e.notes || '')}"></div><div class="save wide"><button class="pri">Save enquiry</button></div></div></form>`;
}
function board(list) {
  return `<div class="kanban">${STAGES.map(([k, n]) => { const c = list.filter(e => (e.stage || 'enquiry') === k); return `<div class="col"><h3>${n} <span class="mut">${c.length}</span></h3>${c.slice(0, 40).map(card).join('') || '<p class="sm mut">—</p>'}</div>`; }).join('')}</div>${open ? detail(E.find(x => x.id === open)) : ''}`;
}
const card = e => `<button class="kcard${open === e.id ? ' on' : ''}" data-ad="open:${e.id}"><b>${esc(e.name)}</b><span>${esc(e.program || '')} · ${esc(e.source || '')}</span>${e.followUp && e.followUp <= today() && !['admitted', 'lost'].includes(e.stage) ? '<em>Follow up</em>' : ''}</button>`;
function rows(list, none) { return list.length ? list.map(e => `<div class="card row" style="justify-content:space-between"><span><b>${esc(e.name)}</b> · ${esc(e.program || '')} · ${pill(stName(e.stage || 'enquiry'))} <span class="sm mut">due ${fmt(e.followUp, { day: 'numeric', month: 'short' })}</span></span><span class="row"><a class="btn wa sm" target="_blank" rel="noopener" href="${wa(e)}">WhatsApp</a><button class="sm" data-ad="open:${e.id}">Open</button></span></div>`).join('') + (open ? detail(E.find(x => x.id === open)) : '') : empty(none); }
function detail(e) {
  if (!e) return '';
  const st = e.stage || 'enquiry', got = e.docs || [];
  return `<div class="card adet" id="adDet"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(e.name)} <span class="sm mut">${esc(e.no || '')}</span></h2><button data-ad="open:${e.id}">Close</button></div>
    <p>${esc(e.program || '')} · ${esc(e.phone || '')} ${e.email ? '· ' + esc(e.email) : ''} ${e.parent ? '· parent ' + esc(e.parent) + ' ' + esc(e.pPhone || '') : ''}</p><p class="sm mut">${esc(e.school || '')} ${e.marks ? '· ' + esc(e.marks) + '%' : ''} ${e.city ? '· ' + esc(e.city) : ''} · source ${esc(e.source || '')}</p>
    ${e.notes ? `<p>${esc(e.notes)}</p>` : ''}
    <div class="row"><label class="sm" for="adStage">Stage</label><select id="adStage" data-id="${e.id}">${STAGES.filter(s => s[0] !== 'admitted').map(([k, n]) => `<option value="${k}"${k === st ? ' selected' : ''}>${n}</option>`).join('')}${st === 'admitted' ? '<option selected>Admitted</option>' : ''}</select>
      <label class="sm" for="adFu">Follow up</label><input id="adFu" type="date" data-id="${e.id}" value="${esc(e.followUp || '')}"><a class="btn wa sm" target="_blank" rel="noopener" href="${wa(e)}">WhatsApp</a><button class="sm" data-ad="form:${e.id}">Edit</button></div>
    <h3>Documents received</h3><div class="chips">${DOCS.map(d => `<label class="chk"><input type="checkbox" class="adDoc" data-id="${e.id}" value="${esc(d)}"${got.includes(d) ? ' checked' : ''}> ${esc(d)}</label>`).join('')}</div>
    ${st !== 'admitted' && st !== 'lost' ? `<form class="fgrid card inset" data-admit="${e.id}"><h3 class="wide">Admit to a class</h3><div><label>Class</label><select name="cls" required>${S.classes.map(c => `<option value="${c.id}">${esc(className(c))}</option>`).join('')}</select></div><div><label>Roll no.</label><input name="roll" required maxlength="12"></div><div><label>PRN / enrolment no.</label><input name="prn" maxlength="30"></div>
      <div class="wide"><button class="pri">Admit and create student record</button> <span class="sm mut">Creates the student in the class. Fees can then be billed from Fees & accounts.</span></div></form>` : st === 'admitted' ? `<p>${pill('Admitted', 'tl')} to ${esc(className(classById(e.classId)) || '')} · <a href="#students">Open students</a></p>` : ''}
    <ol class="trail">${(e.log || []).map(l => `<li><b>${esc(l.what)}</b> · ${esc(l.byName)} · ${new Date(l.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</li>`).join('')}</ol></div>`;
}
function funnel() {
  const by = {}; for (const e of E) { const s = e.source || 'Other'; by[s] = by[s] || { n: 0, a: 0 }; by[s].n++; if (e.stage === 'admitted') by[s].a++; }
  // How far each enquiry got: lost ones count only as enquiries.
  const reach = e => e.stage === 'lost' ? 0 : Math.max(0, STAGES.findIndex(s => s[0] === (e.stage || 'enquiry')));
  const steps = STAGES.slice(0, 5).map(([, n], i) => [n, E.filter(e => reach(e) >= i).length]);
  const top = Math.max(1, E.length);
  return `<div class="two"><div class="card"><h3>Conversion</h3>${steps.map(([n, c]) => `<div class="fun"><span>${n}</span><span class="mbar"><i style="width:${c / top * 100}%"></i></span><b>${c}</b></div>`).join('')}<p class="sm mut">${E.length ? Math.round(E.filter(e => e.stage === 'admitted').length / E.length * 100) : 0}% of enquiries joined.</p></div>
    <div class="card"><h3>By source</h3><table class="mini"><thead><tr><th>Source</th><th class="r">Enquiries</th><th class="r">Admitted</th><th class="r">Conversion</th></tr></thead><tbody>${Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([s, x]) => `<tr><td>${esc(s)}</td><td class="r">${x.n}</td><td class="r">${x.a}</td><td class="r">${Math.round(x.a / x.n * 100)}%</td></tr>`).join('')}</tbody></table></div></div>`;
}

document.addEventListener('input', e => { if (S.view !== 'admissions') return; if (e.target.id === 'adQ') { q = e.target.value; clearTimeout(window.__adQ); window.__adQ = setTimeout(rr, 250); } const f = e.target.closest('#enqForm'); if (f) f.dataset.dirty = '1'; });
document.addEventListener('change', async e => {
  if (S.view !== 'admissions') return;
  try {
    if (e.target.id === 'adProg') { prog = e.target.value; rr(); }
    else if (e.target.id === 'adStage') { const id = e.target.dataset.id, v = e.target.value; await updateDoc(D('enquiries', id), { stage: v, log: arrayUnion(stamp('Moved to ' + stName(v))) }); Object.assign(E.find(x => x.id === id), { stage: v }); toast('Moved to ' + stName(v) + '.'); load(); }
    else if (e.target.id === 'adFu') { await updateDoc(D('enquiries', e.target.dataset.id), { followUp: e.target.value }); toast('Follow-up date saved.'); load(); }
    else if (e.target.classList.contains('adDoc')) { const id = e.target.dataset.id, x = E.find(z => z.id === id), docs = new Set(x.docs || []); e.target.checked ? docs.add(e.target.value) : docs.delete(e.target.value); await updateDoc(D('enquiries', id), { docs: [...docs] }); x.docs = [...docs]; }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('click', e => {
  if (S.view !== 'admissions') return;
  const t = e.target.closest('[data-mt]'); if (t) { tab = t.dataset.mt; rr(); return; }
  const b = e.target.closest('[data-ad]'); if (!b) return; const [a, x] = b.dataset.ad.split(':');
  if (a === 'form') { form = x || ''; rr(); window.scrollTo(0, 0); }
  else if (a === 'open') { open = open === x ? '' : x; rr(); if (open) setTimeout(() => document.getElementById('adDet')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
  else if (a === 'csv') csv('admissions.csv', [['No', 'Name', 'Phone', 'Email', 'Program', 'Source', 'Stage', 'Parent', 'Parent phone', 'School', 'Marks', 'City', 'Follow up'], ...E.map(e => [e.no, e.name, e.phone, e.email, e.program, e.source, stName(e.stage || 'enquiry'), e.parent, e.pPhone, e.school, e.marks, e.city, e.followUp])]);
});
document.addEventListener('submit', async e => {
  if (S.view !== 'admissions') return; const f = e.target;
  try {
    if (f.id === 'enqForm') {
      e.preventDefault(); const o = {}; for (const k of ['name', 'phone', 'email', 'parent', 'pPhone', 'school', 'marks', 'city', 'program', 'source', 'followUp', 'notes']) o[k] = f.elements[k].value.trim();
      if (f.dataset.id === 'new') { const no = await nextNo('enq', 'ENQ'); await addDoc(C('enquiries'), { ...o, no, stage: 'enquiry', docs: [], by: S.uid, at: Date.now(), log: [stamp('Enquiry taken')] }); toast(`Enquiry ${no} saved.`); }
      else { await updateDoc(D('enquiries', f.dataset.id), o); toast('Saved.'); }
      form = ''; load();
    }
    if (f.dataset.admit) {
      e.preventDefault(); const x = E.find(z => z.id === f.dataset.admit), cls = f.cls.value, btn = f.querySelector('.pri'); btn.disabled = true;
      const ref = doc(C('students'));
      await setDoc(ref, { name: x.name, roll: f.roll.value.trim(), prn: f.prn.value.trim(), classId: cls, phone: x.phone || '', email: x.email || '', guardian: x.parent || '', gPhone: x.pPhone || '', admYear: setting('academicYear'), status: 'active', enquiry: x.id, at: Date.now() });
      await updateDoc(D('enquiries', x.id), { stage: 'admitted', classId: cls, studentId: ref.id, log: arrayUnion(stamp('Admitted', { note: className(classById(cls)) })) });
      forget('students', cls);
      let made = 0; try { made = await autoLogins(classById(cls), [{ id: ref.id, name: x.name, roll: f.roll.value.trim(), prn: f.prn.value.trim(), classId: cls, email: x.email || '' }]); } catch (_) {}
      toast(`${x.name} admitted to ${className(classById(cls))}.${made ? ' Their ERP login was emailed to ' + x.email + '.' : x.email ? '' : ' Add their email to send the ERP login.'}`); load();
    }
  } catch (x) { toast(errMsg(x), true); }
});
