// Public skill passport: one student's shareable profile, by its secret link. Shows only what the student published.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const HOSTS = ['yashinfotech13.github.io', 'localhost', '127.0.0.1'];
if (!HOSTS.includes(location.hostname)) { document.body.innerHTML = '<p style="font:16px system-ui;margin:40px">This copy of Yash ERP is not licensed.</p>'; throw new Error('Unlicensed copy'); }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = document.querySelector('#app'), t = new URLSearchParams(location.search).get('t') || '';
const safe = u => /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : '';
(async () => {
  if (!/^[A-Za-z0-9]{16,40}$/.test(t)) { app.innerHTML = '<div class="panel"><p>This passport link is not complete.</p></div>'; return; }
  let p = null; try { const d = await getDoc(doc(getFirestore(initializeApp(window.SNBP_CONFIG.firebase)), 'passport', t)); p = d.exists() ? d.data() : null; } catch (_) {}
  if (!p) { app.innerHTML = '<div class="panel"><p>This passport has been taken down or the link has changed.</p></div>'; return; }
  document.title = p.name + ' · Skill passport';
  app.innerHTML = `<div class="top"><div><b>${esc(p.college)}</b>Skill passport</div></div><div class="panel hero"><h1>${esc(p.name)}</h1><p class="mut" style="margin:0">${esc(p.cls)}</p>${p.headline ? `<p style="font-weight:600">${esc(p.headline)}</p>` : ''}
    ${(p.skills || []).length ? `<div class="sec"><h2>Skills</h2><div class="chips">${p.skills.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>` : ''}
    ${(p.proj || []).length || (p.certs || []).length ? `<div class="sec"><h2>From college records <span class="ver">Verified by the college ERP</span></h2>${(p.proj || []).map(x => `<div class="it"><b>${esc(x.title)}</b> · ${esc(x.kind)}${x.rank ? ` · <b>Rank ${esc(x.rank)}</b>` : ''}${x.problem ? `<br><span class="mut">${esc(x.problem)}</span>` : ''}</div>`).join('')}${(p.certs || []).map(c => `<div class="it">${esc(c.title)} <span class="mut">${esc(c.no)}</span></div>`).join('')}</div>` : ''}
    ${(p.ach || []).length ? `<div class="sec"><h2>Achievements</h2>${p.ach.map(a => `<div class="it">${esc(a)}</div>`).join('')}</div>` : ''}
    ${(p.links || []).filter(safe).length ? `<div class="sec"><h2>Links</h2>${p.links.filter(safe).map(l => `<div class="it"><a href="${esc(l)}" target="_blank" rel="noopener nofollow">${esc(l.replace(/^https:\/\//, ''))}</a></div>`).join('')}</div>` : ''}
    <p class="mut" style="font-size:12px;margin-top:20px">Updated ${new Date(p.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} · Yash ERP</p></div>`;
})();
