// Research audit (add-on "raudit", under Research). For one academic year, every teacher's research register is
// checked against the target for their level: verified points, publications, Scopus / Web of Science, proof attached,
// entries still waiting or returned, journal papers without indexing, and the same title reported twice. The research
// head signs each person off (Exceeds · Meets · Below · Nil) with a remark; faculty see their own scorecard.
// Read live from the research register, nothing typed twice. Data: raudit/targets, raudit/{ay}_{uid}.
import { getDocs, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, activeStaff, isTeacher, isApprover, lvlOf, lvlName } from '../core.js?v=202612261620';
import { tabs, empty, csv, pill, printDoc, rr, has } from '../money.js?v=202612261620';
import { loadRnd, points, isPub, TYPES, STATE } from '../rnd.js?v=202612261620';
import { CAY, ayAdd } from '../accdata.js?v=202612261620';

export const seesRA = () => S.isSuper || has('rnd') || has('iqac') || isApprover(S.me);
const DEF = { principal: { pts: 20, pubs: 2 }, hod: { pts: 15, pubs: 2 }, faculty: { pts: 10, pubs: 1 }, admin: { pts: 0, pubs: 0 }, subadmin: { pts: 0, pubs: 0 } };
const GR = { ex: ['Exceeds target', 'tl'], meets: ['Meets target', 'tl'], below: ['Below target', 'wip'], nil: ['No research this year', 'cl'] };
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
let R = null, TG = null, SO = {}, key = '', busy = false, ay = '', dept = '', open = '', tab = 'all';
async function reload() {
  if (busy) return; busy = true;
  try {
    const [r, t, so] = await Promise.all([loadRnd(), getDoc(D('raudit', 'targets')).catch(() => null), seesRA() ? getDocs(C('raudit')).catch(() => null) : Promise.all([-1, 0].map(k => getDoc(D('raudit', `${ayAdd(CAY(), k)}_${S.uid}`)).catch(() => null))).then(L => ({ docs: L.filter(d => d && d.exists()) }))]);
    R = r; TG = { ...DEF, ...((t && t.exists() && t.data().levels) || {}) }; SO = {}; (so ? so.docs : []).forEach(d => { if (d.id !== 'targets') SO[d.id] = d.data(); }); key = S.cid;
  } catch (x) { R = R || []; TG = TG || DEF; toast(errMsg(x), true); }
  busy = false; rr();
}
// One person's audit for the year.
export function auditOf(s, L, all) {
  const mine = L.filter(r => r.uid === s.id), ok = mine.filter(r => r.state === 'ok'), tg = TG[lvlOf(s)] || DEF.faculty;
  const dupT = new Set(all.filter(r => r.uid !== s.id).map(r => norm(r.title))), seen = {};
  const flags = [];
  const noProof = mine.filter(r => !r.file).length; if (noProof) flags.push(`${noProof} without proof`);
  const wait = mine.filter(r => (r.state || 'pending') === 'pending').length; if (wait) flags.push(`${wait} awaiting check`);
  const back = mine.filter(r => r.state === 'back').length; if (back) flags.push(`${back} returned`);
  const noIdx = mine.filter(r => r.type === 'jour' && !r.index).length; if (noIdx) flags.push(`${noIdx} journal paper${noIdx > 1 ? 's' : ''} without indexing`);
  const dup = mine.filter(r => { const k = norm(r.title); if (!k) return false; const d = seen[k] || dupT.has(k); seen[k] = 1; return d; }).length; if (dup) flags.push(`${dup} possible duplicate${dup > 1 ? 's' : ''}`);
  const pts = ok.reduce((a, r) => a + points(r), 0), pubs = ok.filter(isPub).length, top = ok.filter(r => isPub(r) && /scopus|web of science/i.test(r.index || '')).length;
  const pct = tg.pts ? Math.round(pts / tg.pts * 100) : (pts ? 100 : 0);
  const grade = !mine.length ? 'nil' : (tg.pts && pts >= tg.pts * 1.5 && pubs >= tg.pubs) ? 'ex' : (pts >= tg.pts && pubs >= tg.pubs) ? 'meets' : 'below';
  if (mine.length && grade === 'below') flags.push(`${tg.pts - pts > 0 ? tg.pts - pts + ' points' : ''}${tg.pts - pts > 0 && tg.pubs - pubs > 0 ? ' and ' : ''}${tg.pubs - pubs > 0 ? tg.pubs - pubs + ' publication' + (tg.pubs - pubs > 1 ? 's' : '') : ''} short of target`);
  if (!mine.length) flags.push('Nothing reported this year');
  return { s, n: mine.length, ok: ok.length, pts, pubs, top, tg, pct, grade, flags, list: mine, by: Object.fromEntries(Object.keys(TYPES).map(k => [k, mine.filter(r => r.type === k).length])) };
}
function card(a, so) {
  return `<div class="card raper"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><h2 style="margin:0">${esc(a.s.name)}</h2><p class="sm mut" style="margin:2px 0 0">${esc(lvlName(a.s))} · ${esc(a.s.dept || '')} · ${esc(ay)}</p></div>${pill(GR[(so || {}).grade || a.grade][0], GR[(so || {}).grade || a.grade][1])}</div>
    <div class="kpis k4" style="margin-top:12px"><div><span class="mut sm">Verified points</span><b>${a.pts}</b><small>target ${a.tg.pts}</small></div><div><span class="mut sm">Publications</span><b>${a.pubs}</b><small>target ${a.tg.pubs}</small></div><div><span class="mut sm">Scopus / WoS</span><b>${a.top}</b></div><div><span class="mut sm">Target reached</span><b>${a.pct}%</b></div></div>
    <div class="aabar"><i style="width:${Math.min(100, a.pct)}%"></i></div>
    ${a.flags.length ? `<ul class="raflags">${a.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p class="sm" style="color:#0E9F8E">✓ Everything checked, proof attached and on target.</p>'}
    ${a.list.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Type</th><th>Title</th><th>Date</th><th>Proof</th><th>Points</th><th>Status</th></tr></thead><tbody>${a.list.map(r => `<tr><td>${esc((TYPES[r.type] || ['Other', 'Other'])[1])}</td><td>${esc(r.title)}${r.index ? ` <span class="sm mut">· ${esc(r.index)}</span>` : ''}</td><td class="sm">${esc(r.date || '')}</td><td>${r.file ? '✓' : '<span class="bad">—</span>'}</td><td>${points(r)}</td><td>${pill(STATE[r.state || 'pending'][0], STATE[r.state || 'pending'][1])}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${so ? `<p class="rdback"><b>Audited by ${esc(so.byName)}:</b> ${esc(GR[so.grade][0])}${so.remark ? ' · ' + esc(so.remark) : ''}</p>` : ''}
    ${seesRA() && a.s.id !== S.uid ? `<form id="raSign" data-uid="${a.s.id}" class="fgrid card inset"><div><label>Audit result</label><select name="grade">${Object.entries(GR).map(([k, [l]]) => `<option value="${k}"${((so || {}).grade || a.grade) === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div><div class="wide"><label>Remark</label><input name="remark" maxlength="300" value="${esc((so || {}).remark || '')}" placeholder="e.g. Attach the acceptance letter for the Scopus paper"></div><div class="wide"><button class="pri">${so ? 'Update sign-off' : 'Sign off audit'}</button></div></form>` : ''}</div>`;
}
export default {
  render(el) {
    if (!R || key !== S.cid) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    if (!ay) ay = CAY();
    const L = R.filter(r => r.ay === ay), staff = activeStaff().filter(s => isTeacher(s) && !['admin', 'subadmin'].includes(lvlOf(s)) || L.some(r => r.uid === s.id));
    const A = staff.map(s => auditOf(s, L, L));
    const head = `<div class="vhead"><div><h1>Research audit</h1><p class="mut">Each teacher’s research for the year, checked against their target, with proof and verification. Read live from Research &amp; development.</p></div>
      <div class="acts"><button data-ra="ay:-1" aria-label="Previous year">‹</button><b>${esc(ay)}</b><button data-ra="ay:1" aria-label="Next year">›</button><a class="btn" href="#research">Research register</a></div></div>`;
    if (!seesRA()) { const me = A.find(a => a.s.id === S.uid) || auditOf(S.me && { ...S.me, id: S.uid }, L, L); el.innerHTML = head + card(me, SO[`${ay}_${S.uid}`]); return; }
    if (open) { const a = A.find(x => x.s.id === open); el.innerHTML = head + `<button class="link" data-ra="back">← Everyone</button>` + (a ? card(a, SO[`${ay}_${a.s.id}`]) : ''); return; }
    const depts = [...new Set(A.map(a => a.s.dept || '—'))].sort(), X = A.filter(a => !dept || (a.s.dept || '—') === dept), shown = tab === 'flag' ? X.filter(a => a.flags.length) : tab === 'todo' ? X.filter(a => !SO[`${ay}_${a.s.id}`]) : X;
    const c = g => X.filter(a => (SO[`${ay}_${a.s.id}`] || {}).grade === g || (!SO[`${ay}_${a.s.id}`] && a.grade === g)).length;
    el.innerHTML = head + `<div class="kpis k5"><div><span class="mut sm">Faculty</span><b>${X.length}</b></div><div><span class="mut sm">Exceeds</span><b>${c('ex')}</b></div><div><span class="mut sm">Meets</span><b>${c('meets')}</b></div><div><span class="mut sm">Below</span><b class="${c('below') ? 'warn' : ''}">${c('below')}</b></div><div><span class="mut sm">Nil</span><b class="${c('nil') ? 'bad' : ''}">${c('nil')}</b></div></div>
      <div class="ctl card"><div><label for="raDept">Department</label><select id="raDept"><option value="">Every department</option>${depts.map(d => `<option${d === dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div><div style="flex:0 0 auto;align-self:end" class="row"><button data-ra="targets">Targets</button><button data-ra="csv">Export</button><button data-ra="print">Report / PDF</button></div></div>
      ${tgForm ? targetsForm() : ''}
      ${tabs([['all', 'Everyone'], ['flag', `Needs attention · ${X.filter(a => a.flags.length).length}`], ['todo', `Not signed off · ${X.filter(a => !SO[`${ay}_${a.s.id}`]).length}`]], tab, 'data-rat')}
      ${shown.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Name</th><th>Department</th><th class="n">Entries</th><th class="n">Verified</th><th class="n">Points</th><th class="n">Pubs</th><th class="n">Scopus/WoS</th><th class="n">Target</th><th>Flags</th><th>Audit</th><th></th></tr></thead><tbody>
      ${shown.sort((a, b) => b.pct - a.pct).map(a => { const so = SO[`${ay}_${a.s.id}`]; return `<tr><td>${esc(a.s.name)}</td><td>${esc(a.s.dept || '')}</td><td class="n">${a.n}</td><td class="n">${a.ok}</td><td class="n"><b>${a.pts}</b>/${a.tg.pts}</td><td class="n">${a.pubs}/${a.tg.pubs}</td><td class="n">${a.top}</td><td class="n"><div class="aabar sm"><i style="width:${Math.min(100, a.pct)}%"></i></div>${a.pct}%</td><td class="sm">${a.flags.map(esc).join(' · ') || '<span style="color:#0E9F8E">✓ Clean</span>'}</td><td>${so ? pill(GR[so.grade][0], GR[so.grade][1]) : '<span class="mut sm">Pending</span>'}</td><td><button class="link" data-ra="open:${a.s.id}">Audit</button></td></tr>`; }).join('')}</tbody></table></div>` : empty('Nobody here.')}`;
  }
};
let tgForm = false;
const targetsForm = () => `<form class="card" id="raTg"><h3 style="margin-top:0">Yearly targets by level</h3><div class="fgrid">${['principal', 'hod', 'faculty'].map(l => `<div><label>${esc(lvlName({ level: l }))}: points</label><input name="p_${l}" type="number" min="0" max="200" value="${TG[l].pts}"></div><div><label>${esc(lvlName({ level: l }))}: publications</label><input name="u_${l}" type="number" min="0" max="50" value="${TG[l].pubs}"></div>`).join('')}</div><div class="save"><button class="pri">Save targets</button><button type="button" data-ra="targets">Close</button></div></form>`;
document.addEventListener('click', async e => {
  if (S.view !== 'raudit') return;
  const t = e.target.closest('[data-rat]'); if (t) { tab = t.dataset.rat; rr(); return; }
  const b = e.target.closest('[data-ra]'); if (!b) return; const [a, x] = b.dataset.ra.split(':');
  if (a === 'ay') { ay = ayAdd(ay, +x); rr(); }
  if (a === 'open') { open = x; rr(); window.scrollTo({ top: 0 }); }
  if (a === 'back') { open = ''; rr(); }
  if (a === 'targets') { tgForm = !tgForm; rr(); }
  if (a === 'csv' || a === 'print') {
    const L = R.filter(r => r.ay === ay), A = activeStaff().filter(s => isTeacher(s) && !['admin', 'subadmin'].includes(lvlOf(s))).filter(s => !dept || (s.dept || '—') === dept).map(s => auditOf(s, L, L));
    const H = ['Name', 'Department', 'Entries', 'Verified', 'Points', 'Target points', 'Publications', 'Target pubs', 'Scopus/WoS', 'Result', 'Flags', 'Remark'];
    const row = z => { const so = SO[`${ay}_${z.s.id}`]; return [z.s.name, z.s.dept || '', z.n, z.ok, z.pts, z.tg.pts, z.pubs, z.tg.pubs, z.top, GR[(so || {}).grade || z.grade][0] + (so ? '' : ' (not signed off)'), z.flags.join('; '), (so || {}).remark || '']; };
    if (a === 'csv') csv(`research audit ${ay}.csv`, [H, ...A.map(row)]); else printDoc('Research audit', `<h2>Research audit · ${esc(ay)}${dept ? ' · ' + esc(dept) : ''}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${A.map(z => `<tr>${row(z).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sig"><div>Research head</div><div>Principal</div></div>`);
  }
});
document.addEventListener('change', e => { if (S.view === 'raudit' && e.target.id === 'raDept') { dept = e.target.value; rr(); } });
document.addEventListener('submit', async e => {
  if (S.view !== 'raudit') return; const f = e.target; if (!['raSign', 'raTg'].includes(f.id)) return; e.preventDefault();
  try {
    if (f.id === 'raTg') { const levels = {}; for (const l of ['principal', 'hod', 'faculty']) levels[l] = { pts: +f['p_' + l].value || 0, pubs: +f['u_' + l].value || 0 }; await setDoc(D('raudit', 'targets'), { levels, by: S.uid, at: Date.now() }); TG = { ...TG, ...levels }; tgForm = false; toast('Targets saved.'); rr(); }
    if (f.id === 'raSign') { const uid = f.dataset.uid, s = (S.staff || []).find(z => z.id === uid) || {}, L = R.filter(r => r.ay === ay), a = auditOf(s, L, L);
      const rec = { ay, uid, name: s.name || '', dept: s.dept || '', grade: f.grade.value, remark: f.remark.value.trim(), pts: a.pts, pubs: a.pubs, flags: a.flags.slice(0, 10), by: S.uid, byName: S.me.name, at: Date.now() };
      await setDoc(D('raudit', `${ay}_${uid}`), rec); SO[`${ay}_${uid}`] = rec; toast('Signed off.'); rr(); }
  } catch (x) { toast(errMsg(x), true); }
});
