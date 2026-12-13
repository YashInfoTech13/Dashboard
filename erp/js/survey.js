// Public survey page: one survey, answered on a 1–5 scale without a login. Only open surveys can be read or answered;
// each device answers once. Nothing else of the college can be read from here.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, getDoc, collection, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const HOSTS = ['yashinfotech13.github.io', 'localhost', '127.0.0.1'];
if (!HOSTS.includes(location.hostname)) { document.body.innerHTML = '<p style="font:16px system-ui;margin:40px">This copy of Yash ERP is not licensed.</p>'; throw new Error('Unlicensed copy'); }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s), app = $('#app'), P = new URLSearchParams(location.search), cid = P.get('c') || '', sid = P.get('s') || '';
const msg = (h, t) => { app.innerHTML = `<div class="panel done"><b>${h}</b><p class="mut">${esc(t)}</p></div>`; };
const SCALE = [[1, 'Poor'], [2, 'Fair'], [3, 'Good'], [4, 'Very good'], [5, 'Excellent']];
(async () => {
  if (!cid || !sid || !/^[a-z0-9-]{2,60}$/.test(cid) || !/^[A-Za-z0-9]{6,40}$/.test(sid)) { msg('?', 'This survey link is not complete. Ask the college for the link again.'); return; }
  const db = getFirestore(initializeApp(window.SNBP_CONFIG.firebase));
  let col = {}, s = null;
  try { const c = await getDoc(doc(db, 'colleges', cid)); col = c.exists() ? c.data() : {}; } catch (_) {}
  try { const d = await getDoc(doc(db, 'colleges', cid, 'surveys', sid)); s = d.exists() ? d.data() : null; } catch (_) { s = null; }
  const head = `<div class="top">${col.logo && /^data:image\//.test(col.logo) ? `<img src="${col.logo}" alt="">` : ''}<div><b>${esc(col.short || col.name || 'College')}</b>Feedback survey</div></div>`;
  if (!s) { app.innerHTML = head; app.insertAdjacentHTML('beforeend', '<div class="panel done"><b>✕</b><p class="mut">This survey is closed or the link has changed. Thank you for your time.</p></div>'); return; }
  const k = 'sv:' + cid + ':' + sid; let done = false; try { done = !!localStorage.getItem(k); } catch (_) {}
  if (done) { app.innerHTML = head + '<div class="panel done"><b>✓</b><p class="mut">You have already answered this survey on this device. Thank you!</p></div>'; return; }
  const ext = ['employer', 'cur_emp', 'alumni', 'cur_alu', 'parent'].includes(s.kind);
  app.innerHTML = head + `<form class="panel" id="f"><h1>${esc(s.title)}</h1><p class="mut">Choose 1 (poor) to 5 (excellent) for each statement. It takes about two minutes and your answers are anonymous.</p>
    ${s.qs.map((q, i) => `<div class="q"><p>${i + 1}. ${esc(q.q)}</p><div class="sc" role="radiogroup" aria-label="Question ${i + 1}">${SCALE.map(([v, t]) => `<label><input type="radio" name="q${i}" value="${v}" required><span>${v}</span><small>${t}</small></label>`).join('')}</div></div>`).join('')}
    <div class="q"><p>Anything else you would like to tell us? <span class="mut">(optional)</span></p><textarea name="c" rows="3" maxlength="1000"></textarea></div>
    ${ext ? '<div class="q"><p>Your organisation or relation <span class="mut">(optional)</span></p><input type="text" name="who" maxlength="80"></div>' : ''}
    <input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="err" id="e" role="status"></p><button>Send my answers</button></form>`;
  $('#f').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target; if (f.hp.value) return;
    const ans = s.qs.map((_, i) => +((f.querySelector(`[name=q${i}]:checked`) || {}).value || 0));
    if (ans.some(v => !v)) { $('#e').textContent = 'Please answer every statement.'; return; }
    const b = f.querySelector('button'); b.disabled = true;
    try { await addDoc(collection(db, 'colleges', cid, 'svresp'), { sid, ans, comment: f.c.value.trim().slice(0, 1000), who: f.who ? f.who.value.trim().slice(0, 80) : '', at: Date.now() });
      try { localStorage.setItem(k, '1'); } catch (_) {} app.innerHTML = head + '<div class="panel done"><b>✓</b><p>Thank you! Your answers have been recorded.</p></div>';
    } catch (_) { b.disabled = false; $('#e').textContent = 'Could not send. The survey may have just closed; check the connection and try again.'; }
  });
})();
