// Visitor & gate register (add-on "gate"). The security desk logs visitors (name, phone, purpose, whom to meet, ID
// shown, badge number) with in and out times, and the person being visited gets a pop-up. Material gate passes record
// items going out (returnable or not), who approved them and when they came back. Replaces the paper register.
// Data: visitors/{id} = { name, phone, purpose, meet, meetName, idp, badge, n, inAt, outAt, date }, gpass/{id}.
import { getDocs, addDoc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, toast, errMsg, today, isManager, activeStaff } from '../core.js?v=202612251119';
import { tabs, pill, empty, csv, printDoc, rr, has } from '../money.js?v=202612251119';
import { postNews } from '../tpnews.js?v=202612251119';

const desk = () => S.isSuper || isManager(S.me) || has('gate');
const PURP = ['Meeting', 'Admission enquiry', 'Parent visit', 'Vendor / delivery', 'Interview', 'Guest lecture', 'Official', 'Other'];
const tm = ms => (ms ? new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
let V = null, G = null, key = '', busy = false, tab = 'in', day = today(), form = '';
async function reload() {
  if (busy) return; busy = true;
  try {
    V = (await getDocs(desk() ? query(C('visitors'), where('date', '==', day)) : query(C('visitors'), where('meet', '==', S.uid)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.inAt - a.inAt);
    G = desk() ? (await getDocs(C('gpass'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at) : [];
  } catch (x) { V = V || []; G = G || []; toast(errMsg(x), true); }
  key = S.cid + S.uid + day; busy = false; rr();
}
export const resetGate = () => { V = null; key = ''; };
export default {
  render(el) {
    if (!V || key !== S.cid + S.uid + day) { el.innerHTML = '<p class="mut">Loading…</p>'; reload(); return; }
    if (!desk()) { el.innerHTML = `<div class="vhead"><div><h1>My visitors</h1><p class="mut">People who came to the gate to meet you.</p></div></div>${V.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Date</th><th>Visitor</th><th>Purpose</th><th>In</th><th>Out</th></tr></thead><tbody>${V.slice(0, 60).map(v => `<tr><td>${esc(v.date)}</td><td>${esc(v.name)}${v.n > 1 ? ` +${v.n - 1}` : ''}<br><span class="sm mut">${esc(v.phone)}</span></td><td>${esc(v.purpose)}</td><td>${tm(v.inAt)}</td><td>${tm(v.outAt)}</td></tr>`).join('')}</tbody></table></div>` : empty('No visitors yet.')}`; return; }
    const inside = V.filter(v => !v.outAt), staff = activeStaff().sort((a, b) => a.name.localeCompare(b.name)), gout = G.filter(g => g.ret && !g.backAt);
    el.innerHTML = `<div class="vhead"><div><h1>Visitor &amp; gate register</h1><p class="mut">Visitors in and out, and material gate passes.</p></div><div class="acts"><button class="pri" data-gt="vnew">+ Visitor in</button><button data-gt="gnew">+ Gate pass</button></div></div>
      ${form === 'v' ? `<form class="card" id="gtV"><div class="fgrid"><div><label>Visitor’s name *</label><input name="name" required maxlength="60"></div><div><label>Mobile *</label><input name="phone" type="tel" required pattern="[0-9+ ]{10,15}" maxlength="15"></div><div><label>People</label><input name="n" type="number" min="1" max="50" value="1"></div>
        <div><label>Purpose</label><select name="purpose">${PURP.map(p => `<option>${p}</option>`).join('')}</select></div><div><label>To meet</label><select name="meet"><option value="">Office / not a person</option>${staff.map(s => `<option value="${s.id}">${esc(s.name)} · ${esc(s.dept || '')}</option>`).join('')}</select></div>
        <div><label>ID shown</label><input name="idp" maxlength="40" placeholder="e.g. Driving licence ··1234"></div><div><label>Badge no.</label><input name="badge" maxlength="10"></div><div><label>Vehicle no.</label><input name="veh" maxlength="15"></div></div>
        <div class="save"><button class="pri">Log in</button><button type="button" data-gt="close">Close</button></div></form>` : ''}
      ${form === 'g' ? `<form class="card" id="gtG"><div class="fgrid"><div class="wide"><label>Items going out *</label><input name="items" required maxlength="200" placeholder="2 projectors for the seminar at COEP"></div><div><label>Taken by *</label><input name="by" required maxlength="60"></div><div><label>Approved by</label><select name="appr">${staff.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
        <div><label>Returnable?</label><select name="ret"><option value="1">Yes, will come back</option><option value="0">No</option></select></div><div><label>Expected back</label><input name="due" type="date" min="${today()}"></div></div>
        <div class="save"><button class="pri">Issue gate pass</button><button type="button" data-gt="close">Close</button></div></form>` : ''}
      <div class="kpis k4"><div><span class="mut sm">Visitors ${day === today() ? 'today' : 'on ' + esc(day)}</span><b>${V.reduce((t, v) => t + (+v.n || 1), 0)}</b></div><div><span class="mut sm">Inside now</span><b class="${inside.length ? 'warn' : ''}">${inside.length}</b></div><div><span class="mut sm">Items out (returnable)</span><b>${gout.length}</b></div><div><span class="mut sm">Overdue items</span><b class="${gout.some(g => g.due && g.due < today()) ? 'warn' : ''}">${gout.filter(g => g.due && g.due < today()).length}</b></div></div>
      ${tabs([['in', `Visitors · ${V.length}`], ['gp', `Gate passes${gout.length ? ' · ' + gout.length + ' out' : ''}`]], tab, 'data-gtt')}
      ${tab === 'in' ? `<div class="ctl card"><div><label for="gtDay">Day</label><input id="gtDay" type="date" value="${day}" max="${today()}"></div><div style="flex:0 0 auto;align-self:end" class="row"><button data-gt="csv">Export</button><button data-gt="print">Print register</button></div></div>
        ${V.length ? `<div class="scroll"><table class="staff"><thead><tr><th>Badge</th><th>Visitor</th><th>Purpose · to meet</th><th>ID · vehicle</th><th>In</th><th>Out</th></tr></thead><tbody>${V.map(v => `<tr><td>${esc(v.badge || '')}</td><td>${esc(v.name)}${v.n > 1 ? ` +${v.n - 1}` : ''}<br><span class="sm mut">${esc(v.phone)}</span></td><td>${esc(v.purpose)}<br><span class="sm mut">${esc(v.meetName || '')}</span></td><td class="sm">${esc(v.idp || '')}${v.veh ? '<br>' + esc(v.veh) : ''}</td><td>${tm(v.inAt)}</td><td>${v.outAt ? tm(v.outAt) : `<button class="sm" data-gt="out:${v.id}">Mark out</button>`}</td></tr>`).join('')}</tbody></table></div>` : empty('No visitors on this day.')}`
      : (G.length ? `<div class="scroll"><table class="staff"><thead><tr><th>No.</th><th>Items</th><th>Taken by</th><th>Approved by</th><th>Out</th><th>Back</th></tr></thead><tbody>${G.map(g => `<tr><td>${esc(g.no)}</td><td>${esc(g.items)}</td><td>${esc(g.by)}</td><td>${esc(g.apprName || '')}</td><td>${new Date(g.at).toLocaleDateString('en-IN')}</td><td>${!g.ret ? '<span class="mut sm">Not returnable</span>' : g.backAt ? new Date(g.backAt).toLocaleDateString('en-IN') : `<button class="sm" data-gt="back:${g.id}">Mark back</button>${g.due && g.due < today() ? ' <span class="tag cl">Overdue</span>' : ''}`}</td></tr>`).join('')}</tbody></table></div>` : empty('No gate passes yet.'))}`;
  }
};
document.addEventListener('change', e => { if (S.view === 'gate' && e.target.id === 'gtDay') { day = e.target.value || today(); rr(); } });
document.addEventListener('click', async e => {
  if (S.view !== 'gate') return;
  const t = e.target.closest('[data-gtt]'); if (t) { tab = t.dataset.gtt; rr(); return; }
  const b = e.target.closest('[data-gt]'); if (!b) return; const [a, id] = b.dataset.gt.split(':');
  try {
    if (a === 'vnew') { form = form === 'v' ? '' : 'v'; rr(); } if (a === 'gnew') { form = form === 'g' ? '' : 'g'; rr(); } if (a === 'close') { form = ''; rr(); }
    if (a === 'out') { const v = V.find(x => x.id === id), at = Date.now(); await updateDoc(D('visitors', id), { outAt: at }); v.outAt = at; rr(); }
    if (a === 'back') { const g = G.find(x => x.id === id), at = Date.now(); await updateDoc(D('gpass', id), { backAt: at }); g.backAt = at; rr(); }
    if (a === 'csv' || a === 'print') { const H = ['Badge', 'Name', 'People', 'Mobile', 'Purpose', 'To meet', 'ID', 'Vehicle', 'In', 'Out'], R = V.map(v => [v.badge || '', v.name, v.n || 1, v.phone, v.purpose, v.meetName || '', v.idp || '', v.veh || '', tm(v.inAt), tm(v.outAt)]);
      if (a === 'csv') csv(`visitors ${day}.csv`, [H, ...R]); else printDoc('Visitor register', `<h2>Visitor register · ${esc(day)}</h2><table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sig"><div>Security</div><div>Administrative officer</div></div>`); }
  } catch (x) { toast(errMsg(x), true); }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (S.view !== 'gate' || !['gtV', 'gtG'].includes(f.id)) return; e.preventDefault();
  try {
    if (f.id === 'gtV') { const m = activeStaff().find(s => s.id === f.meet.value), rec = { name: f.name.value.trim(), phone: f.phone.value.trim(), n: +f.n.value || 1, purpose: f.purpose.value, meet: m ? m.id : '', meetName: m ? m.name : '', idp: f.idp.value.trim(), badge: f.badge.value.trim(), veh: f.veh.value.trim().toUpperCase(), inAt: Date.now(), outAt: 0, date: today(), by: S.uid };
      const r = await addDoc(C('visitors'), rec); if (day === today()) V.unshift({ id: r.id, ...rec }); form = '';
      if (m) postNews({ kind: 'notice', title: `Visitor at the gate: ${rec.name}`, text: `${rec.purpose}${rec.n > 1 ? ` · ${rec.n} people` : ''} · ${rec.phone}`, link: '#gate', aud: ['uid:' + m.id] }).catch(() => {});
      toast(m ? `Logged. ${m.name} has been told.` : 'Logged.'); }
    if (f.id === 'gtG') { const ap = activeStaff().find(s => s.id === f.appr.value) || {}, rec = { no: 'GP' + String(G.length + 1).padStart(4, '0'), items: f.items.value.trim(), by: f.by.value.trim(), appr: ap.id || '', apprName: ap.name || '', ret: f.ret.value === '1', due: f.due.value, at: Date.now(), backAt: 0, issuedBy: S.uid };
      const r = await addDoc(C('gpass'), rec); G.unshift({ id: r.id, ...rec }); form = ''; tab = 'gp'; toast(`Gate pass ${rec.no} issued.`);
      printDoc('Gate pass ' + rec.no, `<h2>Material gate pass · ${esc(rec.no)}</h2><table><tbody><tr><th>Date</th><td>${new Date().toLocaleString('en-IN')}</td></tr><tr><th>Items</th><td>${esc(rec.items)}</td></tr><tr><th>Taken by</th><td>${esc(rec.by)}</td></tr><tr><th>Returnable</th><td>${rec.ret ? 'Yes' + (rec.due ? ', by ' + esc(rec.due) : '') : 'No'}</td></tr><tr><th>Approved by</th><td>${esc(rec.apprName)}</td></tr></tbody></table><div class="sig"><div>Approved by</div><div>Security</div></div>`); }
  } catch (x) { toast(errMsg(x), true); }
  rr();
});
