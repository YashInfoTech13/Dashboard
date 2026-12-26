// Skill passport (add-on "passport"). Each student builds a one-page profile: skills, achievements, links, plus what the
// ERP already knows (projects and hackathon results, certificates issued by the college). One tap publishes it as a
// verified link and QR code to share with recruiters and on LinkedIn; it can be taken down any time.
// Data: pprof/{sid} = { token, headline, skills, ach, links, show }, passport/{token} = public snapshot { cid, name, ... }.
import { getDocs, getDoc, setDoc, deleteDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, db, esc, toast, errMsg, appUrl, safeUrl } from '../core.js?v=202612261426';
import { empty, rr } from '../money.js?v=202612261426';
import { qrSvg, newToken } from '../cardface.js?v=202612261426';
import { doc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

let PP = null, AUTO = null, key = '', busy = false;
async function load() {
  if (busy) return; busy = true;
  try {
    const d = await getDoc(D('pprof', S.me.sid)); PP = d.exists() ? d.data() : { headline: '', skills: '', ach: '', links: '' };
    const proj = []; try { (await getDocs(C('projects'))).docs.forEach(x => { const p = x.data(), t = (p.teamOf || {})[S.me.sid]; if (!t) return; const team = (p.teams || []).find(y => y.id === t) || {}; const rank = (p.results || {}).ranks ? (p.results.ranks[t] || '') : ''; proj.push({ title: p.title, kind: p.kind || 'Project', team: team.name || '', problem: team.problem || '', rank }); }); } catch (_) {}
    const certs = []; try { (await getDocs(query(C('certreq'), where('uid', '==', S.uid)))).docs.forEach(x => { const r = x.data(); if (r.status === 'issued' && !['tc', 'migration', 'fee', 'feepaid'].includes(r.kind)) certs.push({ title: r.title || r.kind, no: r.no || '' }); }); } catch (_) {}
    AUTO = { proj, certs };
  } catch (x) { PP = PP || {}; AUTO = AUTO || { proj: [], certs: [] }; toast(errMsg(x), true); }
  key = S.cid + S.uid; busy = false; rr();
}
export const resetPassport = () => { PP = null; key = ''; };
const link = t => appUrl().replace(/\/erp\/?(\?.*)?$/, '/erp/') + `passport.html?t=${t}`;
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 12);
export default {
  render(el) {
    if (!PP || key !== S.cid + S.uid) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    const live = !!PP.token && PP.show;
    el.innerHTML = `<div class="vhead"><div><h1>My skill passport</h1><p class="mut">A one-page profile to share with recruiters. College records (projects, certificates) are added and verified by the ERP.</p></div></div>
      ${live ? `<div class="card" style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><div class="qrbox">${qrSvg(link(PP.token), 130)}</div><div style="flex:1;min-width:220px"><b>Your passport is live</b><p class="sm" style="word-break:break-all">${esc(link(PP.token))}</p><div class="row"><button data-pp="copy">Copy link</button><a class="btn" target="_blank" rel="noopener" href="${esc(link(PP.token))}">Open ↗</a><button class="link" data-pp="off">Take it down</button></div></div></div>` : ''}
      <form class="card" id="ppF"><div class="fgrid"><div class="wide"><label>Headline</label><input name="headline" maxlength="120" value="${esc(PP.headline || '')}" placeholder="BCA student · Python and data analytics · looking for internships"></div>
        <div class="wide"><label>Skills (comma separated)</label><input name="skills" maxlength="300" value="${esc(PP.skills || '')}" placeholder="Python, SQL, Excel, Communication"></div>
        <div class="wide"><label>Achievements, one per line</label><textarea name="ach" rows="4" maxlength="1200" placeholder="Winner, Smart Campus Hackathon 2026&#10;NPTEL: Data Science (Elite)">${esc(PP.ach || '')}</textarea></div>
        <div class="wide"><label>Links, one per line (LinkedIn, GitHub, portfolio)</label><textarea name="links" rows="2" maxlength="600" placeholder="https://linkedin.com/in/…">${esc(PP.links || '')}</textarea></div></div>
        <h3>From college records <span class="sm mut">(verified)</span></h3>
        ${AUTO.proj.length || AUTO.certs.length ? `<ul class="inbox">${AUTO.proj.map(p => `<li><div style="flex:1"><b>${esc(p.title)}</b> · ${esc(p.kind)}${p.team ? ' · team ' + esc(p.team) : ''}${p.problem ? `<br><span class="sm mut">${esc(p.problem)}</span>` : ''}</div>${p.rank ? `<span class="tag tl">Rank ${esc(p.rank)}</span>` : ''}</li>`).join('')}${AUTO.certs.map(c => `<li><div style="flex:1"><b>${esc(c.title)}</b></div><span class="sm mut">${esc(c.no)}</span></li>`).join('')}</ul>` : '<p class="mut sm">Projects, hackathons and certificates from the college appear here automatically.</p>'}
        <div class="save"><button class="pri">${live ? 'Save and update the link' : 'Save and publish my passport'}</button><button type="button" data-pp="save">Save only</button></div></form>`;
  }
};
async function save(f, publish) {
  const rec = { headline: f.headline.value.trim(), skills: f.skills.value.trim(), ach: f.ach.value.trim(), links: f.links.value.trim(), token: PP.token || '', show: publish ? true : !!PP.show, at: Date.now() };
  const bad = lines(rec.links).find(l => safeUrl(l) === '#' || !/^https:\/\//i.test(l)); if (bad) throw new Error('Links must start with https:// (' + bad.slice(0, 40) + ')');
  if (publish && !rec.token) rec.token = newToken();
  await setDoc(D('pprof', S.me.sid), rec); PP = rec;
  if (rec.show && rec.token) await setDoc(doc(db, 'passport', rec.token), { cid: S.cid, uid: S.uid, college: S.college?.name || '', name: S.me.name, cls: S.me.className || '', headline: rec.headline, skills: rec.skills.split(',').map(x => x.trim()).filter(Boolean).slice(0, 25), ach: lines(rec.ach), links: lines(rec.links), proj: AUTO.proj.slice(0, 10), certs: AUTO.certs.slice(0, 10), at: Date.now() });
}
document.addEventListener('click', async e => {
  if (S.view !== 'mypassport') return; const b = e.target.closest('[data-pp]'); if (!b) return; const a = b.dataset.pp;
  try {
    if (a === 'copy') { try { await navigator.clipboard.writeText(link(PP.token)); toast('Link copied.'); } catch (_) { prompt('Copy this link:', link(PP.token)); } }
    if (a === 'off') { await deleteDoc(doc(db, 'passport', PP.token)); PP.show = false; await setDoc(D('pprof', S.me.sid), PP); toast('Taken down. The link no longer works.'); rr(); }
    if (a === 'save') { await save(document.getElementById('ppF'), false); toast('Saved.'); rr(); }
  } catch (x) { toast(x.message && !x.code ? x.message : errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'mypassport' || e.target.id !== 'ppF') return; e.preventDefault();
  try { await save(e.target, true); toast('Published. Share the link or QR code.'); rr(); } catch (x) { toast(x.message && !x.code ? x.message : errMsg(x), true); }
});
