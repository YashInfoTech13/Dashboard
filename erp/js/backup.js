// Backups for the Yash main admin: download every record of one college (or all colleges) as one JSON file, and later
// put back any record that has gone missing. Restoring never deletes and never overwrites a record that still exists.
import { collection, doc, getDoc, getDocs, setDoc, writeBatch, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, toast, errMsg, today } from './core.js?v=202612251253';

// Every collection a college keeps (colleges/{cid}/<name>). Keep in step with firestore.rules.
export const COLLS = 'acal accpubs accred adjust afiles alum applicants appraisals assets assign aterm attempts attendance audit books budgets canteen cards certreq certs cfile classes corders counters cplan days dutyin eapp eform elect engagements enquiries exams examsched experts fbforms fbresp fbsum feeplans fees gatelog gpass griev hallot hostel hroll icc idcards jobs leaves loans material matfiles meetings mentees mreq naac notices obe offers onboard openings outpass payruns payslips plogins pmsg pprof profiles projects psubs psum pubreg purchases qbank qpfile qpmarks qpreq qpset raudit recr reg regfiles research results reval rfiles roster salary sdocs settings sfiles sleave slogins sos spot staff students subfiles subs surveys svresp tallot tasks testkeys tests tickets timetables tpapps tpcfg tpdrives tpfiles tpmarks tpprof tpqa tptasks transport visitors vouchers wb wbtalk xlogins'.split(' ');

export async function backupCollege(cid, onStep = () => {}) {
  const out = { kind: 'yash-erp-backup', version: 1, cid, at: Date.now(), college: null, data: {}, skipped: [] };
  const c = await getDoc(doc(db, 'colleges', cid)); out.college = c.exists() ? c.data() : null;
  let n = 0;
  for (const name of COLLS) {
    try { const sn = await getDocs(collection(db, 'colleges', cid, name)); if (sn.size) { out.data[name] = {}; sn.docs.forEach(d => { out.data[name][d.id] = d.data(); n++; }); } }
    catch (_) { out.skipped.push(name); }
    onStep(name, n);
  }
  out.count = n;
  try { await updateDoc(doc(db, 'colleges', cid), { lastBackup: out.at, lastBackupCount: n }); } catch (_) {}
  return out;
}
export function download(obj, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// Put back records that are missing. Existing records are left exactly as they are.
export async function restoreMissing(file, onStep = () => {}) {
  const b = JSON.parse(await file.text());
  if (!b || b.kind !== 'yash-erp-backup' || !b.cid || !b.data) throw new Error('This is not a Yash ERP backup file.');
  let back = 0, kept = 0, failed = 0;
  for (const [name, docs] of Object.entries(b.data)) {
    if (!COLLS.includes(name)) continue;
    const have = new Set(); try { (await getDocs(collection(db, 'colleges', b.cid, name))).docs.forEach(d => have.add(d.id)); } catch (_) {}
    const todo = Object.entries(docs).filter(([id]) => !have.has(id)); kept += Object.keys(docs).length - todo.length;
    for (let i = 0; i < todo.length; i += 400) {
      const bt = writeBatch(db); todo.slice(i, i + 400).forEach(([id, d]) => bt.set(doc(db, 'colleges', b.cid, name, id), d));
      try { await bt.commit(); back += Math.min(400, todo.length - i); } catch (_) { for (const [id, d] of todo.slice(i, i + 400)) { try { await setDoc(doc(db, 'colleges', b.cid, name, id), d); back++; } catch (__) { failed++; } } }
    }
    onStep(name, back);
  }
  return { cid: b.cid, back, kept, failed, at: b.at };
}
export const backupAge = c => c && c.lastBackup ? Math.floor((Date.now() - c.lastBackup) / 864e5) : null;
