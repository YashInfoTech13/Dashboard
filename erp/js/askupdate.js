// "Ask for an update": the NBA/NIRF in-charge or the research head picks people and writes what is missing.
// Each person gets a task (tracked in Tasks), an email, and a pop-up on their next login that opens the right page.
import { doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, C, S, esc, toast, errMsg, activeStaff, isTeacher, today } from './core.js?v=202612261501';
import { postNews } from './tpnews.js?v=202612261501';

const OPEN = new Map(); // key → { title, link, msg, pre:[uids] }
export const askOpen = k => OPEN.has(k);
export function askToggle(k, opt) { if (OPEN.has(k)) OPEN.delete(k); else OPEN.set(k, opt); }
const due = () => { const d = new Date(); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10); };

export function askBox(k) {
  const o = OPEN.get(k); if (!o) return '';
  const pre = new Set(o.pre || []), L = activeStaff().filter(s => s.id !== S.uid);
  return `<form class="card askbox" data-askup="${esc(k)}"><h3 style="margin:0 0 6px">Ask for an update</h3>
    <p class="sm mut" style="margin:0 0 10px">Each person gets a task, an email and a pop-up that opens <b>${esc(o.page || 'the page')}</b>. You can follow it in Tasks.</p>
    <div class="fgrid"><div class="wide"><label>What should they do?</label><input name="t" maxlength="120" required value="${esc(o.title || '')}"></div>
    <div class="wide"><label>Details</label><textarea name="d" rows="3" maxlength="600">${esc(o.msg || '')}</textarea></div>
    <div><label>Due by</label><input name="due" type="date" value="${due()}" min="${today()}"></div></div>
    <div class="row" style="margin:10px 0 6px;flex-wrap:wrap"><b class="sm">Who</b><button type="button" class="link sm" data-askpick="teach">All teaching staff</button><button type="button" class="link sm" data-askpick="all">Everyone</button>${o.pre && o.pre.length ? `<button type="button" class="link sm" data-askpick="pre">Suggested (${o.pre.length})</button>` : ''}<button type="button" class="link sm" data-askpick="none">Clear</button><input class="askq" placeholder="Search a name" style="max-width:200px"></div>
    <div class="askppl">${L.map(s => `<label class="chk" data-n="${esc((s.name + ' ' + (s.dept || '') + ' ' + (s.role || '')).toLowerCase())}" data-t="${isTeacher(s) ? 1 : 0}" data-pre="${pre.has(s.id) ? 1 : 0}"><input type="checkbox" name="who" value="${esc(s.id)}"${pre.has(s.id) ? ' checked' : ''}> ${esc(s.name)} <span class="sm mut">${esc(s.role || '')}${s.dept ? ' · ' + esc(s.dept) : ''}</span></label>`).join('')}</div>
    <div class="save"><button class="pri">Send request</button><button type="button" data-askclose="${esc(k)}">Cancel</button><span class="sm mut askn"></span></div></form>`;
}
const count = f => { const n = f.querySelectorAll('[name=who]:checked').length; f.querySelector('.askn').textContent = n ? `${n} selected` : ''; };
document.addEventListener('click', e => {
  const p = e.target.closest('[data-askpick]'); if (p) { const f = p.closest('form'), m = p.dataset.askpick; f.querySelectorAll('.askppl label').forEach(l => { l.querySelector('input').checked = m === 'all' || (m === 'teach' && l.dataset.t === '1') || (m === 'pre' && l.dataset.pre === '1'); }); count(f); return; }
  const c = e.target.closest('[data-askclose]'); if (c) { OPEN.delete(c.dataset.askclose); window.__erpRender && window.__erpRender(); }
});
document.addEventListener('change', e => { const f = e.target.closest('[data-askup]'); if (f && e.target.name === 'who') count(f); });
document.addEventListener('input', e => { if (!e.target.classList.contains('askq')) return; const q = e.target.value.toLowerCase().trim(); e.target.closest('form').querySelectorAll('.askppl label').forEach(l => { l.hidden = !!q && !l.dataset.n.includes(q); }); });
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-askup]'); if (!f) return; e.preventDefault();
  const k = f.dataset.askup, o = OPEN.get(k) || {}, ids = [...f.querySelectorAll('[name=who]:checked')].map(i => i.value);
  if (!ids.length) { toast('Pick at least one person.', true); return; }
  const title = f.t.value.trim(), detail = f.d.value.trim(), dd = f.due.value, btn = f.querySelector('.pri'); btn.disabled = true;
  try {
    const ppl = ids.map(id => activeStaff().find(s => s.id === id)).filter(Boolean);
    for (let i = 0; i < ppl.length; i += 200) {
      const bt = writeBatch(db);
      for (const to of ppl.slice(i, i + 200)) {
        bt.set(doc(C('tasks')), { title, detail: detail + (o.link ? `\n\nOpen: ${location.origin}${location.pathname}?c=${S.cid}${o.link}` : ''), to: to.id, toName: to.name, dept: to.dept || '', by: S.uid, byName: S.me.name, due: dd, pri: 'high', status: 'todo', notes: [], at: Date.now(), src: o.src || 'ask' });
        bt.set(doc(collection(db, 'outbox')), { kind: 'task', toUid: to.id, cid: S.cid, data: { title, due: dd, pri: 'high', action: 'new', name: S.me.name }, at: Date.now() });
      }
      await bt.commit();
    }
    // One pop-up for the whole group (a post can name up to 30 people; larger groups get one per 30).
    for (let i = 0; i < ids.length; i += 30) await postNews({ kind: 'ask', title, text: detail.slice(0, 280), link: o.link || '', aud: ids.slice(i, i + 30).map(u => 'uid:' + u), until: dd });
    OPEN.delete(k); toast(`Sent to ${ppl.length} ${ppl.length === 1 ? 'person' : 'people'}. They have a task, an email and a pop-up.`); window.__erpRender && window.__erpRender();
  } catch (x) { toast(errMsg(x), true); btn.disabled = false; }
});
