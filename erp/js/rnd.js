// Research & development: one register for every research activity, filled by each staff member in their own login,
// verified by the research head, and read by Accreditation (NBA Criterion 6, NIRF RP) without retyping.
import { getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S } from './core.js?v=202612261426';
import { has } from './money.js?v=202612261426';
import { ayOf } from './accdata.js?v=202612261426';
import { fyOf } from './money.js?v=202612261426';

export const seesRnd = () => S.isSuper || has('rnd');
// Field: [label, input kind, options]
export const FIELDS = {
  title: ['Title', 'text'], venue: ['Journal', 'text'], index: ['Indexed in', 'sel', ['Scopus', 'Web of Science', 'UGC CARE', 'Peer reviewed', 'Other']],
  issn: ['ISSN', 'text'], isbn: ['ISBN', 'text'], vol: ['Volume, issue, pages', 'text'], doi: ['DOI or link', 'text'], date: ['Date', 'date'], coauth: ['Co-authors / team (as printed)', 'text'],
  org: ['Organised by', 'text'], nat: ['Level', 'sel', ['International', 'National', 'State', 'University', 'Institute']], appno: ['Application / registration no.', 'text'],
  pstat: ['Status', 'sel', ['Filed', 'Published', 'Granted']], agency: ['Funding agency', 'text'], amount: ['Amount (₹)', 'num'], role: ['Your role', 'sel', ['Principal investigator', 'Co-investigator', 'Consultant', 'Team member']],
  jstat: ['Status', 'sel', ['Ongoing', 'Completed']], dur: ['Duration', 'text'], hstat: ['Status', 'sel', ['Registered', 'Thesis submitted', 'Awarded']], n: ['Participants', 'num'], stud: ['Students involved', 'num']
};
// type: [name, short, fields, labels to rename, icon]
export const TYPES = {
  jour: ['Journal paper', 'Journal', ['title', 'venue', 'index', 'issn', 'vol', 'doi', 'date', 'coauth', 'stud'], {}, '▤'],
  conf: ['Conference paper', 'Conference', ['title', 'venue', 'org', 'nat', 'index', 'isbn', 'doi', 'date', 'coauth'], { venue: 'Conference' }, '◎'],
  book: ['Book', 'Book', ['title', 'venue', 'isbn', 'nat', 'date', 'coauth'], { venue: 'Publisher' }, '❒'],
  chap: ['Book chapter', 'Chapter', ['title', 'vol', 'venue', 'isbn', 'date', 'coauth'], { vol: 'Book title', venue: 'Publisher' }, '❏'],
  pat: ['Patent', 'Patent', ['title', 'appno', 'pstat', 'venue', 'date', 'coauth'], { venue: 'Patent office / country', date: 'Date (filed, published or granted)' }, '✪'],
  ipr: ['Copyright / design / trademark', 'IPR', ['title', 'appno', 'pstat', 'date', 'coauth'], {}, '©'],
  proj: ['Funded research project', 'Project', ['title', 'agency', 'amount', 'role', 'jstat', 'dur', 'date', 'coauth', 'stud'], { date: 'Sanction date' }, '◆'],
  cons: ['Consultancy', 'Consultancy', ['title', 'agency', 'amount', 'role', 'date', 'coauth'], { title: 'Work done', agency: 'Client' }, '₹'],
  phd: ['PhD scholar guided', 'PhD guidance', ['title', 'venue', 'hstat', 'date'], { title: 'Scholar and thesis topic', venue: 'University' }, '⚑'],
  award: ['Award or recognition', 'Award', ['title', 'agency', 'nat', 'date'], { agency: 'Awarded by' }, '★'],
  talk: ['Invited talk / resource person', 'Talk', ['title', 'venue', 'nat', 'date'], { title: 'Topic', venue: 'Where' }, '✦'],
  event: ['Seminar / FDP / workshop organised', 'Event', ['title', 'nat', 'n', 'agency', 'amount', 'date'], { agency: 'Sponsor (if any)', amount: 'Sponsorship (₹)' }, '✎'],
  mou: ['Collaboration / MoU', 'MoU', ['title', 'agency', 'dur', 'date'], { title: 'Purpose', agency: 'Partner organisation' }, '⇄']
};
export const label = (t, f) => ((TYPES[t] || [])[3] || {})[f] || FIELDS[f][0];
const top = r => /scopus|web of science/i.test(r.index || '');
// Research points: one comparable number per person, so effort shows across very different activities.
export function points(r) {
  const a = (+r.amount || 0) / 100000;
  switch (r.type) {
    case 'jour': return top(r) ? 10 : /ugc/i.test(r.index || '') ? 6 : 3;
    case 'conf': return top(r) ? 5 : 3;
    case 'book': return 8; case 'chap': return 4;
    case 'pat': return r.pstat === 'Granted' ? 10 : r.pstat === 'Published' ? 6 : 4;
    case 'ipr': return 3;
    case 'proj': return Math.min(25, 5 + Math.round(a * 2));
    case 'cons': return Math.min(12, 2 + Math.round(a));
    case 'phd': return r.hstat === 'Awarded' ? 8 : r.hstat === 'Thesis submitted' ? 4 : 2;
    case 'award': return 4; case 'mou': return 3; case 'talk': return 2; case 'event': return 3;
    default: return 1;
  }
}
export const isPub = r => ['jour', 'conf', 'book', 'chap'].includes(r.type);
export const counts = r => r.state !== 'back'; // returned entries are out until fixed
export const withYears = r => ({ ...r, ay: r.date ? ayOf(r.date) : '', fy: r.date ? fyOf(r.date) : '' });
export async function loadRnd() { return (await getDocs(C('research'))).docs.map(d => withYears({ id: d.id, ...d.data() })); }
export const STATE = { pending: ['Awaiting check', 'wip'], ok: ['Verified', 'tl'], back: ['Returned', 'cl'] };
