// One inbox for everything waiting on me: leave, purchases, expenses, expert sessions, appraisals.
import { getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S, esc, fmt, toast, errMsg, isApprover, isHod } from '../core.js?v=202612111736';
import { pendingForMe } from './leave.js?v=202612111736';
import { canAct } from './purchase.js?v=202612111736';
import { rs, empty, rr } from '../money.js?v=202612111736';

let data = null, at = 0;
export async function loadInbox(force) {
  if (!force && data && Date.now() - at < 60000) return data;
  at = Date.now(); const out = { purchases: [], vouchers: [], experts: [] };
  try {
    if (isApprover(S.me) || isHod(S.me)) {
      const [p, e] = await Promise.all([getDocs(query(C('purchases'), where('status', 'in', ['pending_hod', 'pending_principal', 'pending_admin']))), getDocs(query(C('engagements'), where('status', '==', 'proposed')))]);
      out.purchases = p.docs.map(d => ({ id: d.id, ...d.data() })).filter(canAct);
      out.experts = e.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => isApprover(S.me) || x.dept === S.me.dept);
    }
    if (isApprover(S.me)) out.vouchers = (await getDocs(query(C('vouchers'), where('status', '==', 'pending')))).docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (x) { toast(errMsg(x), true); }
  data = out; rr(); return out;
}
export const inboxCount = () => pendingForMe().length + (data ? data.purchases.length + data.vouchers.length + data.experts.length : 0);
const go = (view, tab) => `href="#${view}" data-go-tab="${tab}"`;

export default {
  render(el) {
    if (!data || Date.now() - at > 60000) loadInbox();
    const L = pendingForMe(), d = data || { purchases: [], vouchers: [], experts: [] };
    const n = L.length + d.purchases.length + d.vouchers.length + d.experts.length;
    const sec = (title, arr, view, tab, line) => arr.length ? `<section class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${title} <b class="nb">${arr.length}</b></h3><a class="btn sm" ${go(view, tab)}>Open ${title.toLowerCase()}</a></div><ul class="inbox">${arr.slice(0, 6).map(x => `<li>${line(x)}</li>`).join('')}</ul></section>` : '';
    el.innerHTML = `<div class="vhead"><div><h1>Approvals</h1><p class="mut">${n ? `${n} thing${n > 1 ? 's' : ''} waiting for you, oldest first.` : 'Nothing waiting for you.'}</p></div><button data-inbox="refresh">Refresh</button></div>
      ${!data ? '<p class="mut">Checking…</p>' : n ? [
        sec('Leave', L, 'leave', 'approvals', l => `<b>${esc(l.name)}</b> · ${esc(l.type)} · ${fmt(l.from, { day: 'numeric', month: 'short' })}${l.to !== l.from ? ' to ' + fmt(l.to, { day: 'numeric', month: 'short' }) : ''} · ${l.days} day${l.days > 1 ? 's' : ''}`),
        sec('Purchases', d.purchases, 'purchase', 'approve', p => `<b>${esc(p.no)}</b> · ${esc(p.why)} · ${esc(p.byName)} · <b>${rs(p.total)}</b>`),
        sec('Expenses', d.vouchers, 'finance', 'approve', v => `<b>${rs(v.amount)}</b> · ${esc(v.head)} · ${esc(v.party || '')} · by ${esc(v.byName)}`),
        sec('Expert sessions', d.experts, 'experts', 'approve', x => `<b>${esc(x.title)}</b> · ${esc(x.kind)} · ${fmt(x.date, { day: 'numeric', month: 'short' })} · ${esc(x.byName)}${x.fee ? ' · ' + rs(x.fee) : ''}`)
      ].join('') : empty('You’re all caught up. New requests appear here the moment they reach you.')}`;
  }
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go-tab]'); if (g) sessionStorage.setItem('erp-tab', g.dataset.goTab);
  if (e.target.closest('[data-inbox]') && S.view === 'approvals') loadInbox(true);
});
