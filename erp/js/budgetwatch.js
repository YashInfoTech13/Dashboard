// Budget watch: after every expense, and whenever Finance opens, each budget line is compared with what has been spent.
// At the alert level (default 80%) and again past 100%, the line's budget in-charge, the accounts team and the admins
// get a pop-up, and the in-charge (or the admins) a task and an email, once per level per line per year.
import { getDoc, getDocs, query, where, setDoc, doc, collection, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, C, D, S, isManager } from './core.js?v=202612141013';
import { postNews } from './tpnews.js?v=202612141013';

const inr = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
export const warnPct = b => +(b && b.warn) || 80;
// Spent per head from the year's vouchers (approved expenses only).
export const spentOf = V => { const m = {}; for (const v of V) if (v.type === 'expense' && v.status === 'approved') m[v.head] = (m[v.head] || 0) + (+v.amount || 0); return m; };
export const levelOf = (sp, lim, warn) => (!lim ? '' : sp > lim ? 'over' : sp >= lim * warn / 100 ? 'warn' : '');
// Year-end forecast: spending so far, scaled to twelve months.
export function forecast(sp, fy) {
  const s = new Date(+fy.slice(0, 4), 3, 1), now = new Date(), months = Math.max(1, Math.min(12, (now - s) / (30.44 * 864e5)));
  return now < s ? sp : Math.round(sp / months * 12);
}
export async function budgetWatch(fy, given) {
  try {
    const bs = await getDoc(D('budgets', fy)); if (!bs.exists()) return;
    const B = bs.data(), lim = B.heads || {}, sent = { ...(B.alerts || {}) }, warn = warnPct(B);
    const V = given || (await getDocs(query(C('vouchers'), where('fy', '==', fy)))).docs.map(d => d.data()), sp = spentOf(V);
    const rank = { '': 0, warn: 1, over: 2 }, hits = [];
    for (const h of Object.keys(lim)) { const lv = levelOf(sp[h] || 0, +lim[h], warn); if (rank[lv] > rank[sent[h] || '']) hits.push([h, lv]); }
    if (!hits.length) return;
    const staff = (S.staff || []).filter(s => s.active), admins = staff.filter(s => isManager(s)), fin = staff.filter(s => (s.perms || []).includes('accounts'));
    for (const [h, lv] of hits) {
      const own = (B.owner || {})[h], s = sp[h] || 0, l = +lim[h], pct = Math.round(s / l * 100);
      const title = lv === 'over' ? `Budget crossed: ${h} is at ${pct}% (${inr(s)} of ${inr(l)})` : `Budget alert: ${h} has used ${pct}% of its budget`;
      const text = lv === 'over' ? `Spending on ${h} for ${fy} is ${inr(s - l)} over the approved budget. Hold further spending, or get a revised budget approved.` : `${inr(l - s)} is left on ${h} for ${fy}. Plan the remaining spending or ask for a revision.`;
      const aud = [...new Set([...(own ? ['uid:' + own] : []), 'lvl:admin', 'lvl:subadmin', ...fin.map(x => 'uid:' + x.id)])].slice(0, 30);
      await postNews({ kind: 'budget', title, text, link: '#finance', aud });
      const to = own ? staff.filter(x => x.id === own) : admins;
      if (to.length) {
        const bt = writeBatch(db), due = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
        for (const p of to.slice(0, 20)) {
          bt.set(doc(C('tasks')), { title, detail: text + `\n\nOpen Finance → Budget to review ${h}.`, to: p.id, toName: p.name, dept: p.dept || '', by: S.uid, byName: (S.me || {}).name || 'Budget watch', due, pri: lv === 'over' ? 'high' : 'normal', status: 'todo', notes: [], at: Date.now(), src: 'budget' });
          bt.set(doc(collection(db, 'outbox')), { kind: 'task', toUid: p.id, cid: S.cid, data: { title, due, pri: lv === 'over' ? 'high' : 'normal', action: 'new', name: 'Budget watch' }, at: Date.now() });
        }
        await bt.commit();
      }
      sent[h] = lv;
    }
    await setDoc(D('budgets', fy), { alerts: sent }, { merge: true });
    return hits;
  } catch (_) { /* people without access to the books simply skip the check; Finance repeats it when opened */ }
}
