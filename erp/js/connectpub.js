// Public Connect page: alumni join the college's Alumni Connect, or a recruiter registers for campus hiring, without a
// login. The sign-up waits for the T&P cell to approve it; nothing of the college can be read from here.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, getDoc, collection, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const HOSTS = ['yashinfotech13.github.io', 'localhost', '127.0.0.1'];
if (!HOSTS.includes(location.hostname)) { document.body.innerHTML = '<p style="font:16px system-ui;margin:40px">This copy of Yash ERP is not licensed.</p>'; throw new Error('Unlicensed copy'); }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s), app = $('#app'), P = new URLSearchParams(location.search), cid = P.get('c') || '', kind = P.get('f') || '';
const F = {
  alumni: { title: 'Join Alumni Connect', intro: 'Stay in touch with your college, help juniors with jobs and guidance, and hear about alumni meets. Takes one minute.',
    fields: [['name', 'Your name', 'text', 1], ['batch', 'Passing year', 'number', 1], ['prog', 'Programme (e.g. BCA)', 'text', 1], ['org', 'Company or university now', 'text'], ['role', 'Designation or course', 'text'], ['city', 'City', 'text'], ['email', 'Email', 'email', 1], ['phone', 'Mobile', 'tel'], ['linkedin', 'LinkedIn profile link', 'url']],
    tick: ['mentor', 'I am happy to mentor students (career advice, mock interviews, referrals)'] },
  recruiter: { title: 'Register for campus recruitment', intro: 'Tell us about your hiring needs. Our Training & Placement cell will contact you to plan a drive or share profiles.',
    fields: [['company', 'Company', 'text', 1], ['hr', 'Your name', 'text', 1], ['email', 'Work email', 'email', 1], ['phone', 'Mobile', 'tel', 1], ['sector', 'Sector', 'text'], ['roles', 'Roles you hire for', 'text'], ['note', 'Anything else (batch, programme, number of openings)', 'text']] }
};
const msg = t => { app.innerHTML += `<div class="panel done"><b>✓</b><p>${esc(t)}</p></div>`; };
(async () => {
  const f = F[kind];
  if (!f || !/^[a-z0-9-]{2,60}$/.test(cid)) { app.innerHTML = '<div class="panel"><p>This link is not complete. Ask the college for the link again.</p></div>'; return; }
  const db = getFirestore(initializeApp(window.SNBP_CONFIG.firebase)); let col = {};
  try { const c = await getDoc(doc(db, 'colleges', cid)); col = c.exists() ? c.data() : {}; } catch (_) {}
  const head = `<div class="top">${col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : ''}<div><b>${esc(col.short || col.name || 'College')}</b>${kind === 'alumni' ? 'Alumni Connect' : 'Training & Placement'}</div></div>`;
  const k = 'cx:' + cid + ':' + kind; let done = false; try { done = !!localStorage.getItem(k); } catch (_) {}
  if (done) { app.innerHTML = head; msg('You have already sent this form from this device. Thank you!'); return; }
  app.innerHTML = head + `<form class="panel" id="f"><h1>${f.title}</h1><p class="mut">${f.intro}</p><div class="g2">${f.fields.map(([n, l, t, r]) => `<div${n === 'note' ? ' style="grid-column:1/-1"' : ''}><label class="f" for="${n}">${l}${r ? ' *' : ''}</label><input id="${n}" name="${n}" type="${t}" maxlength="${t === 'url' ? 300 : 90}"${r ? ' required' : ''}${t === 'number' ? ' min="1950" max="2100"' : ''}></div>`).join('')}</div>
    ${f.tick ? `<label class="chk"><input type="checkbox" name="${f.tick[0]}"> ${f.tick[1]}</label>` : ''}<label class="chk"><input type="checkbox" name="ok" required> The college may store these details and contact me.</label>
    <input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="err" id="e" role="status"></p><button>Send</button></form>`;
  $('#f').addEventListener('submit', async e => {
    e.preventDefault(); const fm = e.target; if (fm.hp.value) return;
    const rec = { type: kind, at: Date.now() }; f.fields.forEach(([n, , t]) => { const v = fm[n].value.trim(); rec[n] = t === 'number' ? (+v || 0) : v.slice(0, t === 'url' ? 300 : 90); });
    if (rec.linkedin && !/^https:\/\//i.test(rec.linkedin)) { $('#e').textContent = 'The LinkedIn link must start with https://'; return; }
    if (f.tick) rec[f.tick[0]] = fm[f.tick[0]].checked;
    const b = fm.querySelector('button'); b.disabled = true;
    try { await addDoc(collection(db, 'colleges', cid, 'pubreg'), rec); try { localStorage.setItem(k, '1'); } catch (_) {}
      app.innerHTML = head; msg(kind === 'alumni' ? 'Welcome back! The T&P cell will add you to Alumni Connect shortly.' : 'Thank you! Our Training & Placement cell will contact you soon.');
    } catch (_) { b.disabled = false; $('#e').textContent = 'Could not send. Check the connection and try again.'; }
  });
})();
