// The add-on modules that use the register engine. Each is switched on per college by the Yash main admin only.
// types: key: [name, short name, fields, renamed labels, icon, only the people responsible can add it, hint, required fields]
import { makeRegister } from './reg.js?v=202612241619';
import { rs } from './money.js?v=202612241619';

const uniq = (L, k) => new Set(L.map(r => r[k]).filter(Boolean)).size;
const sum = (L, k) => L.reduce((t, r) => t + (+r[k] || 0), 0);
const SDG = ['1 No poverty', '2 Zero hunger', '3 Good health', '4 Quality education', '5 Gender equality', '6 Clean water', '7 Clean energy', '8 Decent work', '9 Industry & innovation', '10 Reduced inequalities', '11 Sustainable cities', '12 Responsible consumption', '13 Climate action', '14 Life below water', '15 Life on land', '16 Peace & justice', '17 Partnerships'];

export const CFG = {
  alumni: { key: 'alumni', title: 'Alumni', intro: 'Every former student, where they are now, alumni meets and contributions. Feeds NBA Criterion 9 and NAAC 5.4.', perms: ['tp', 'iqac'], keeper: 'the Training & Placement cell', addLabel: 'Add',
    fields: { batch: ['Passing year', 'num'], prog: ['Programme', 'text'], status: ['Now', 'sel', ['Employed', 'Higher studies', 'Entrepreneur', 'Preparing for exams', 'Other']], org: ['Organisation / university', 'text'], role: ['Designation / course', 'text'], city: ['City', 'text'], phone: ['Mobile', 'text'], email: ['Email', 'text'], aname: ['Alumnus', 'text'] },
    types: { rec: ['Alumnus record', 'Alumnus', ['title', 'batch', 'prog', 'status', 'org', 'role', 'city', 'phone', 'email', 'date'], { title: 'Name', date: 'Updated on' }, '◉', 0, 'Name, batch, where they are now'],
      meet: ['Alumni meet or talk', 'Meet', ['title', 'place', 'n', 'date', 'notes'], { n: 'Alumni attended' }, '✦', 0, 'Reunions, guest talks, mentoring'],
      give: ['Contribution', 'Contribution', ['title', 'aname', 'amount', 'date', 'notes'], { title: 'What was given' }, '♥', 0, 'Money, books, equipment, time'] },
    kpis: (L, all) => { const A = all.filter(r => r.type === 'rec' && r.state !== 'back'); return [[A.length, 'Alumni on record'], [A.filter(r => r.status === 'Employed').length, 'Employed'], [A.filter(r => r.status === 'Higher studies').length, 'Higher studies'], [A.filter(r => r.status === 'Entrepreneur').length, 'Entrepreneurs'], [L.filter(r => r.type === 'meet').length, 'Meets this year'], [rs(sum(L.filter(r => r.type === 'give'), 'amount')), 'Contributions this year']]; } },

  activities: { key: 'activities', title: 'Student activities & achievements', intro: 'Competitions, sports, cultural events, awards, NSS/NCC, certifications and internships, with certificates. Feeds NBA 5.6 and NAAC Criterion 5.', perms: ['sa', 'iqac', 'tp'], keeper: 'the student affairs office', selfAdd: true, verify: true, addLabel: 'Add achievement',
    types: { comp: ['Competition or hackathon', 'Competition', ['stu', 'title', 'level', 'org', 'pos', 'team', 'date'], { title: 'Event' }, '⚑', 0, 'Quiz, case study, hackathon', ['stu']],
      sport: ['Sports', 'Sports', ['stu', 'title', 'level', 'org', 'pos', 'team', 'date'], { title: 'Event / game' }, '◎', 0, 'Any tournament or meet', ['stu']],
      cult: ['Cultural', 'Cultural', ['stu', 'title', 'level', 'org', 'pos', 'team', 'date'], { title: 'Event' }, '♪', 0, 'Music, dance, drama, art', ['stu']],
      award: ['Award or recognition', 'Award', ['stu', 'title', 'level', 'agency', 'date'], { agency: 'Given by' }, '★', 0, 'Scholar, medal, honour', ['stu']],
      nss: ['NSS / NCC / outreach', 'Outreach', ['title', 'place', 'n', 'org', 'date', 'notes'], { n: 'Students took part', org: 'Organised with' }, '✚', 0, 'Camps, drives, extension work'],
      cert: ['Certification or MOOC', 'Certification', ['stu', 'title', 'agency', 'hours', 'date'], { agency: 'Platform / body' }, '✎', 0, 'NPTEL, Coursera, NISM…', ['stu']],
      intern: ['Internship', 'Internship', ['stu', 'title', 'date', 'to', 'notes'], { title: 'Organisation', date: 'From' }, '⌂', 0, 'Summer, winter, live projects', ['stu']] },
    kpis: L => [[L.length, 'Entries this year'], [uniq(L, 'sid'), 'Students involved'], [L.filter(r => ['Winner', 'Runner-up', 'Third'].includes(r.pos) || r.type === 'award').length, 'Prizes and awards'], [L.filter(r => ['International', 'National'].includes(r.level)).length, 'National / international'], [L.filter(r => r.type === 'nss').length, 'Outreach activities'], [L.filter(r => r.type === 'cert').length, 'Certifications']] },

  committees: { key: 'committees', title: 'Committees & meetings', intro: 'Statutory and academic committees, members, minutes and action taken. Feeds NBA Criterion 2 and NAAC Criterion 6.', perms: ['comm', 'iqac'], keeper: 'the committee coordinator', proof: true,
    fields: { cat: ['Type', 'sel', ['Statutory (anti-ragging, ICC, grievance, SC/ST)', 'IQAC', 'Academic', 'Student welfare', 'Administrative']], members: ['Members (one per line)', 'area'], atr: ['Action taken', 'area'] },
    types: { comm: ['Committee', 'Committee', ['title', 'cat', 'staff', 'members', 'date'], { title: 'Committee name', staff: 'Convenor', date: 'Formed on' }, '☰', 0, 'Name, convenor, members'],
      meet: ['Meeting and minutes', 'Meeting', ['title', 'date', 'n', 'notes', 'atr'], { title: 'Committee', n: 'Members present', notes: 'Minutes' }, '✎', 0, 'Minutes and action taken'] },
    kpis: (L, all) => [[all.filter(r => r.type === 'comm').length, 'Committees'], [L.filter(r => r.type === 'meet').length, 'Meetings this year'], [L.filter(r => r.type === 'meet' && r.atr).length, 'With action taken recorded']] },

  infra: { key: 'infra', title: 'Infrastructure & labs', intro: 'Classrooms, halls and laboratories with capacity, ICT and equipment, and maintenance. Feeds NBA Criterion 8 and NAAC Criterion 4.', perms: ['estate', 'purchase', 'iqac'], keeper: 'the estate office',
    fields: { cap: ['Seats', 'num'], area: ['Area (sq m)', 'num'], ict: ['ICT', 'sel', ['Smart board and projector', 'Projector', 'Computers', 'None']], equip: ['Major equipment', 'area'] },
    types: { room: ['Classroom or hall', 'Room', ['title', 'cap', 'area', 'ict', 'date'], { title: 'Room number / name', date: 'In use since' }, '▭', 0, 'Seats, area, ICT'],
      lab: ['Laboratory', 'Lab', ['title', 'cap', 'area', 'equip', 'amount', 'date'], { amount: 'Equipment value (₹)', date: 'In use since' }, '⚗', 0, 'Equipment and value'],
      maint: ['Maintenance', 'Maintenance', ['title', 'place', 'amount', 'date', 'notes'], { title: 'Work done', place: 'Where' }, '⚙', 0, 'Repairs and upkeep'] },
    kpis: (L, all) => { const R = all.filter(r => r.type === 'room'), B = all.filter(r => r.type === 'lab'); return [[R.length, 'Classrooms and halls'], [B.length, 'Laboratories'], [sum(R, 'cap') + sum(B, 'cap'), 'Seats in all'], [R.filter(r => r.ict && r.ict !== 'None').length, 'ICT-enabled rooms'], [rs(sum(B, 'amount')), 'Lab equipment value'], [rs(sum(L.filter(r => r.type === 'maint'), 'amount')), 'Maintenance this year']]; } },

  support: { key: 'support', title: 'Scholarships & student support', intro: 'Scholarships and freeships, skill programmes, competitive exams and progression to higher studies. Feeds NAAC Criterion 5 and NIRF.', perms: ['sa', 'accounts', 'iqac', 'tp'], keeper: 'the student affairs office',
    fields: { kind: ['Programme', 'sel', ['Soft skills', 'Language and communication', 'ICT / computing', 'Life skills', 'Yoga and wellness', 'Competitive exam coaching', 'Career counselling', 'Bridge course', 'Remedial coaching']], result: ['Result', 'sel', ['Qualified', 'Not qualified']], course: ['Course', 'text'] },
    types: { schol: ['Scholarship or freeship', 'Scholarship', ['stu', 'title', 'agency', 'amount', 'date'], { title: 'Scheme', agency: 'Given by (government / college / other)' }, '₹', 0, 'Government, college or private', ['stu']],
      prog: ['Support programme', 'Programme', ['title', 'kind', 'n', 'hours', 'date'], { n: 'Students took part' }, '✦', 0, 'Soft skills, coaching, counselling'],
      exam: ['Competitive exam result', 'Exam', ['stu', 'title', 'result', 'date'], { title: 'Exam (CAT, GATE, NET, UPSC…)' }, '✓', 0, 'Who qualified', ['stu']],
      higher: ['Progressed to higher studies', 'Higher studies', ['stu', 'title', 'course', 'date'], { title: 'University / institute' }, '⇧', 0, 'After graduating', ['stu']] },
    kpis: L => { const S1 = L.filter(r => r.type === 'schol'); return [[uniq(S1, 'sid'), 'Students with a scholarship'], [rs(sum(S1, 'amount')), 'Scholarship amount'], [L.filter(r => r.type === 'prog').length, 'Support programmes'], [sum(L.filter(r => r.type === 'prog'), 'n'), 'Participants'], [L.filter(r => r.type === 'exam' && r.result === 'Qualified').length, 'Qualified competitive exams'], [L.filter(r => r.type === 'higher').length, 'Went on to higher studies']]; } },

  green: { key: 'green', title: 'Green campus & SDG', intro: 'Environment, energy, water, waste, gender equity and outreach, tagged to the UN Sustainable Development Goals. Feeds NAAC Criterion 7 and NIRF SDG.', perms: ['estate', 'iqac'], keeper: 'the estate office', selfAdd: true, verify: true,
    fields: { sdg: ['SDG', 'sel', SDG], value: ['Quantity', 'num'], unit: ['Unit (kW, kg, litres, trees…)', 'text'] },
    types: { act: ['Activity or drive', 'Activity', ['title', 'sdg', 'n', 'place', 'date', 'notes'], { n: 'People took part' }, '❀', 0, 'Tree plantation, clean-up, awareness'],
      energy: ['Energy and resources', 'Resource', ['title', 'sdg', 'value', 'unit', 'date'], { title: 'What (solar, rain-water harvesting, composting…)' }, '☀', 0, 'Measured savings and installs'],
      audit: ['Audit or certification', 'Audit', ['title', 'agency', 'date', 'notes'], { title: 'Green / energy / environment audit' }, '✓', 1, 'By an outside agency'],
      gender: ['Gender equity and inclusion', 'Gender', ['title', 'n', 'date', 'notes'], { n: 'People took part' }, '⚥', 0, 'Programmes and facilities'] },
    kpis: L => [[L.filter(r => r.type === 'act' || r.type === 'gender').length, 'Activities this year'], [sum(L, 'n'), 'Participants'], [L.filter(r => r.type === 'energy').length, 'Resource measures'], [L.filter(r => r.type === 'audit').length, 'Audits'], [uniq(L, 'sdg'), 'SDGs covered']] },

  fdp: { key: 'fdp', title: 'Staff development', intro: 'FDPs, workshops, conferences and online courses attended or organised by staff. Feeds NBA Criterion 6 and NAAC 6.3.', perms: ['hr', 'iqac'], keeper: 'HR', selfAdd: true, verify: true, addLabel: 'Add a programme',
    fields: { kind: ['Kind', 'sel', ['FDP', 'Workshop', 'Seminar', 'Conference', 'MOOC / online course', 'Training', 'Refresher / orientation']] },
    types: { att: ['Programme attended', 'Attended', ['title', 'kind', 'org', 'mode', 'hours', 'date', 'to'], { date: 'From' }, '✎', 0, 'With certificate'],
      org: ['Programme organised', 'Organised', ['title', 'kind', 'n', 'mode', 'agency', 'amount', 'date', 'to'], { agency: 'Sponsor (if any)', amount: 'Grant (₹)', date: 'From' }, '✦', 0, 'For staff of this or other colleges'] },
    kpis: L => { const A = L.filter(r => r.type === 'att'); return [[A.length, 'Programmes attended'], [new Set(A.map(r => r.uid)).size, 'Staff who attended'], [sum(A, 'hours'), 'Hours of training'], [L.filter(r => r.type === 'org').length, 'Programmes organised']]; } }
};
CFG.vac = { key: 'vac', title: 'Value-added courses', intro: 'Certificate and value-added courses beyond the syllabus, with enrolment and completion. Feeds NAAC 1.2.', perms: ['iqac', 'dean'], keeper: 'the IQAC',
  fields: { done: ['Students completed', 'num'] },
  types: { vac: ['Value-added or certificate course', 'Course', ['title', 'staff', 'hours', 'n', 'done', 'date', 'to'], { staff: 'Coordinator', n: 'Students enrolled', date: 'From' }, '✎', 0, 'Beyond the syllabus'] },
  kpis: L => [[L.length, 'Courses this year'], [sum(L, 'n'), 'Students enrolled'], [sum(L, 'done'), 'Completed'], [sum(L, 'hours'), 'Hours of teaching']] };
export const VIEWS = Object.fromEntries(Object.entries(CFG).map(([k, c]) => [k, makeRegister(c)]));
