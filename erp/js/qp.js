// Question-paper setting: shared pieces for the exam cell, the external paper setter's portal and evaluation.
// A request (qpreq) carries the PATTERN: sections, each with N questions of M marks, of which the student attempts A.
// A set (qpset/<req>_<n>) holds the questions an external setter wrote for that pattern, or an uploaded file
// (qpfile/<req>_<n>). Sets stay sealed: the exam cell sees only the checks until it unseals or draws one.
import { esc, fmt, setting, S } from './core.js?v=202612261316';

export const BLOOM = [['L1', 'Remember'], ['L2', 'Understand'], ['L3', 'Apply'], ['L4', 'Analyse'], ['L5', 'Evaluate'], ['L6', 'Create']];
export const SETN = ['A', 'B', 'C', 'D', 'E'];
export const ST = { assigned: ['Assigned', 'wip'], accepted: ['Writing', 'wip'], submitted: ['Submitted · sealed', 'tl'], returned: ['Sent back', 'cl'], approved: ['Approved · sealed', 'tl'], drawn: ['Paper drawn', 'tl'], done: ['Evaluated', 'tl'] };
// A ready pattern for each common exam, editable by the exam cell.
export const PRESETS = {
  'Internal (20 marks)': { max: 20, mins: 60, secs: [{ t: 'Answer any 4', n: 5, a: 4, m: 2 }, { t: 'Answer any 2', n: 3, a: 2, m: 6 }] },
  'Mid-term (30 marks)': { max: 30, mins: 90, secs: [{ t: 'Answer any 5', n: 6, a: 5, m: 2 }, { t: 'Answer any 2', n: 3, a: 2, m: 5 }, { t: 'Answer any 1', n: 2, a: 1, m: 10 }] },
  'End-semester (60 marks)': { max: 60, mins: 150, secs: [{ t: 'Answer any 5', n: 7, a: 5, m: 2 }, { t: 'Answer any 4', n: 6, a: 4, m: 5 }, { t: 'Answer any 2', n: 3, a: 2, m: 15 }] },
  'End-semester (80 marks)': { max: 80, mins: 180, secs: [{ t: 'Answer all', n: 10, a: 10, m: 2 }, { t: 'Answer any 4', n: 6, a: 4, m: 5 }, { t: 'Answer any 2', n: 3, a: 2, m: 20 }] },
};
export const secTotal = s => (+s.a || 0) * (+s.m || 0);
export const patTotal = secs => (secs || []).reduce((t, s) => t + secTotal(s), 0);
export const slots = secs => (secs || []).flatMap((s, si) => Array.from({ length: +s.n || 0 }, (_, i) => ({ si, sec: String.fromCharCode(65 + si), no: i + 1, m: +s.m || 0 })));
export const qKey = (si, no) => `${si}.${no}`;

// Checks on one set against the pattern: complete, marks right, COs covered, Bloom mix, repeats inside the set.
export function check(req, set) {
  const out = { ok: true, notes: [], filled: 0, slots: 0, hi: 0, cos: [] };
  if (set.file && !(set.qs || []).some(q => q.text)) { out.notes.push('Uploaded as a file: checked by the exam cell on unsealing'); out.file = true; return out; }
  const S0 = slots(req.secs), qs = set.qs || {}; out.slots = S0.length;
  for (const s of S0) { const q = qs[qKey(s.si, s.no)]; if (q && String(q.text || '').trim().length > 5) out.filled++; }
  if (out.filled < out.slots) { out.ok = false; out.notes.push(`${out.slots - out.filled} question${out.slots - out.filled > 1 ? 's' : ''} still empty`); }
  const filled = Object.values(qs).filter(q => q && q.text);
  const cos = new Set(filled.map(q => q.co).filter(Boolean)); out.cos = [...cos].sort();
  const need = (req.cos || []).filter(c => !cos.has(c)); if (need.length) { out.ok = false; out.notes.push(`Not covered: ${need.join(', ')}`); }
  const hi = filled.filter(q => ['L3', 'L4', 'L5', 'L6'].includes(q.bloom)).length; out.hi = filled.length ? Math.round(hi / filled.length * 100) : 0;
  if (filled.length && out.hi < 30) out.notes.push(`Only ${out.hi}% questions at Apply level or above (aim for 30%)`);
  const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3);
  for (let i = 0; i < filled.length; i++) for (let j = i + 1; j < filled.length; j++) if (sim(norm(filled[i].text), norm(filled[j].text)) > 0.75) { out.notes.push('Two questions in this set are nearly the same'); i = filled.length; break; }
  return out;
}
// Word-set similarity of two texts (0–1).
export function sim(a, b) { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n); }
const words = t => String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3);
// How much two sets repeat each other, and repeats of questions asked before.
export function overlap(setA, setB) {
  const qa = Object.values(setA.qs || {}).filter(q => q && q.text), qb = Object.values(setB.qs || {}).filter(q => q && q.text);
  if (!qa.length || !qb.length) return 0; let n = 0;
  for (const x of qa) if (qb.some(y => sim(words(x.text), words(y.text)) > 0.7)) n++;
  return Math.round(n / qa.length * 100);
}
export function repeatsFrom(set, past) {
  const out = []; for (const q of Object.values(set.qs || {})) { if (!q || !q.text) continue; const w = words(q.text); const hit = past.find(p => sim(w, words(p.text)) > 0.7); if (hit) out.push({ q, from: hit.from }); }
  return out;
}
// A short code printed on each paper, so a leaked copy can be traced to the set and the print.
export const traceCode = (reqId, n, at) => { let h = 2166136261; for (const c of `${reqId}|${n}|${at}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36).toUpperCase().slice(0, 6); };

// The printed question paper.
export function paperHtml(req, set, opts = {}) {
  const org = setting('orgName') || (S.college && S.college.name) || '';
  const qs = set.qs || {}, code = opts.code || '';
  const date = req.date ? fmt(req.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return `<div class="qp" style="font-family:'Times New Roman',Georgia,serif;color:#000;max-width:720px;margin:auto">
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px">
      ${S.college && S.college.logo ? `<img src="${esc(S.college.logo)}" alt="" style="height:54px">` : ''}
      <div style="font-size:20px;font-weight:700">${esc(org)}</div>
      <div style="font-size:15px;font-weight:700;margin-top:2px">${esc(req.examName || '')}</div>
      <div style="font-size:14px;margin-top:2px">${esc(req.cls || '')}</div></div>
    <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:8px"><tr><td><b>Subject:</b> ${esc(req.sub)} · ${esc(req.subName || '')}</td><td style="text-align:right"><b>Max. marks:</b> ${req.max}</td></tr>
      <tr><td><b>Date:</b> ${esc(date)}${req.session ? ' · ' + esc(req.session) : ''}</td><td style="text-align:right"><b>Time:</b> ${Math.floor(req.mins / 60) ? Math.floor(req.mins / 60) + ' h ' : ''}${req.mins % 60 ? (req.mins % 60) + ' min' : ''}</td></tr>
      <tr><td><b>Seat no.:</b> ______________</td><td style="text-align:right;font-size:11px;color:#444">${code ? 'Paper code ' + esc(code) : ''}</td></tr></table>
    <div style="font-size:13px;border:1px solid #000;padding:6px 10px;margin-bottom:12px"><b>Instructions:</b> ${esc(req.instr || 'All questions carry marks as shown. Figures to the right indicate full marks.')}</div>
    ${(req.secs || []).map((s, si) => `<div style="margin:14px 0 6px;font-size:15px;font-weight:700;display:flex;justify-content:space-between"><span>Section ${String.fromCharCode(65 + si)} · ${esc(s.t || '')}</span><span>(${s.a} × ${s.m} = ${secTotal(s)})</span></div>
      <ol style="margin:0;padding-left:26px;font-size:14px;line-height:1.55">${Array.from({ length: +s.n }, (_, i) => { const q = qs[qKey(si, i + 1)] || {}; return `<li style="margin:4px 0"><div style="display:flex;gap:10px;justify-content:space-between"><span style="white-space:pre-wrap">${esc(q.text || '')}</span><span style="white-space:nowrap">[${s.m}]${q.co || q.bloom ? ` <small style="color:#555">${esc([q.co, q.bloom].filter(Boolean).join(' · '))}</small>` : ''}</span></div></li>`; }).join('')}</ol>`).join('')}
    <p style="text-align:center;margin-top:22px;font-size:13px">*** End of paper ***</p></div>`;
}
// The sample template the external setter receives: the pattern with empty slots.
export function templateHtml(req) {
  return `<div style="font-family:Arial,sans-serif;max-width:720px;margin:auto;color:#111">
    <h2 style="margin:0">Question paper template</h2><p style="margin:4px 0 12px;color:#444">${esc(req.examName)} · ${esc(req.cls)} · ${esc(req.sub)} ${esc(req.subName || '')}</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px"><tr><td style="border:1px solid #999;padding:6px"><b>Max. marks</b> ${req.max}</td><td style="border:1px solid #999;padding:6px"><b>Duration</b> ${req.mins} min</td><td style="border:1px solid #999;padding:6px"><b>Sets needed</b> ${req.sets}</td><td style="border:1px solid #999;padding:6px"><b>Due</b> ${esc(req.due || '')}</td></tr></table>
    ${req.syll ? `<p style="font-size:13px"><b>Syllabus / units:</b> ${esc(req.syll)}</p>` : ''}${(req.cos || []).length ? `<p style="font-size:13px"><b>Course outcomes to cover:</b> ${esc(req.cos.join(', '))}</p>` : ''}
    ${(req.secs || []).map((s, si) => `<h3 style="margin:14px 0 4px">Section ${String.fromCharCode(65 + si)} · ${esc(s.t)} · ${s.n} questions of ${s.m} marks (student attempts ${s.a})</h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#eee"><th style="border:1px solid #999;padding:5px;width:40px">Q</th><th style="border:1px solid #999;padding:5px">Question</th><th style="border:1px solid #999;padding:5px;width:50px">Marks</th><th style="border:1px solid #999;padding:5px;width:50px">CO</th><th style="border:1px solid #999;padding:5px;width:70px">Bloom</th></tr>
      ${Array.from({ length: +s.n }, (_, i) => `<tr><td style="border:1px solid #999;padding:14px 5px;text-align:center">${i + 1}</td><td style="border:1px solid #999"></td><td style="border:1px solid #999;text-align:center">${s.m}</td><td style="border:1px solid #999"></td><td style="border:1px solid #999"></td></tr>`).join('')}</table>`).join('')}
    <p style="font-size:12px;color:#444;margin-top:14px">Bloom levels: ${BLOOM.map(b => b.join(' ')).join(' · ')}. Each set must be different. Write the sets in the ERP, or upload each set as a PDF or Word file following this layout.</p></div>`;
}
// Best marks a student earns in a section when they answer more than they need: the top A answers count.
export function scoreSheet(req, marks) {
  let tot = 0; const per = [];
  (req.secs || []).forEach((s, si) => { const v = Array.from({ length: +s.n }, (_, i) => +(marks || {})[qKey(si, i + 1)] || 0).sort((a, b) => b - a).slice(0, +s.a); const t = v.reduce((a, b) => a + b, 0); per.push(t); tot += t; });
  return { tot: Math.round(tot * 2) / 2, per };
}
