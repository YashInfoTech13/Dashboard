// Security log: every change to access (accounts, roles, levels, modules, main admins) is written once to /audit and
// can never be edited or deleted. Main admins read all of it; a college admin reads their own college's entries.
import { doc, collection, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S } from './core.js?v=202612240951';
import { getDocs, query, where, orderBy, limit } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { esc } from './core.js?v=202612240951';
export const auditRec = (act, target = '', detail = '', cid = S.cid || '') => ({ cid, by: S.uid, byName: (S.me && S.me.name) || '', act: String(act).slice(0, 60), target: String(target).slice(0, 120), detail: String(detail).slice(0, 400), at: Date.now() });
// Add the entry to a batch that is about to be committed (so the change and its log entry land together).
// Written on its own (not inside the change's batch), so a missing log rule can never block the change itself.
export const auditIn = (bt, ...a) => { LOG = null; addDoc(collection(db, 'audit'), auditRec(...a)).catch(() => {}); return bt; };
export const audit = (...a) => { LOG = null; return addDoc(collection(db, 'audit'), auditRec(...a)).catch(() => {}); };

// The log on screen: latest first. Main admins see every college; a college admin sees their own.
let LOG = null, key = '';
export const auditReady = () => !!LOG && key === (S.isSuper && !S.cid ? '*' : S.cid);
export async function loadAudit() {
  const k = S.isSuper && !S.cid ? '*' : S.cid; if (LOG && key === k) return LOG; key = k;
  try {
    const q = k === '*' ? query(collection(db, 'audit'), orderBy('at', 'desc'), limit(80)) : query(collection(db, 'audit'), where('cid', '==', k), limit(300));
    LOG = (await getDocs(q)).docs.map(d => d.data()).sort((a, b) => b.at - a.at).slice(0, 80);
  } catch (_) { LOG = []; }
  return LOG;
}
export function auditCard(names = {}) {
  if (!LOG) return '<details class="card"><summary><b>Security log</b> <span class="sm mut">loading…</span></summary></details>';
  return `<details class="card seclog"><summary><b>Security log</b> <span class="sm mut">${LOG.length ? 'last ' + LOG.length + ' changes to access · cannot be edited or deleted' : 'no changes recorded yet'}</span></summary>
    ${LOG.length ? `<div class="scroll"><table class="staff"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Whom</th>${key === '*' ? '<th>College</th>' : ''}<th>Details</th></tr></thead><tbody>${LOG.map(e => `<tr><td class="sm">${new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td><td>${esc(e.byName || '—')}</td><td><b>${esc(e.act)}</b></td><td>${esc(e.target)}</td>${key === '*' ? `<td class="sm">${esc(names[e.cid] || e.cid || 'Network')}</td>` : ''}<td class="sm mut">${esc(e.detail)}</td></tr>`).join('')}</tbody></table></div>` : ''}</details>`;
}
