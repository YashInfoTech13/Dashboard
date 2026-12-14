// Sahayak: the ERP's help assistant, by voice or typing, in English, Hindi and Marathi. It knows the person's role and
// the pages they can open, explains common tasks step by step, and takes them to the right page. It runs entirely in
// the browser (the browser's own speech recognition and voices); nothing is sent to an outside AI service.
import { S, esc } from './core.js?v=202612141025';
import { DESC } from './nav.js?v=202612141025';

const LANGS = { en: ['English', 'en-IN'], hi: ['हिन्दी', 'hi-IN'], mr: ['मराठी', 'mr-IN'] };
const T = {
  en: { hi: n => `Hi ${n}! I'm Sahayak. Ask me how to do something in the ERP, by typing or with the mic.`, ph: 'Ask, e.g. “How do I apply for leave?”', listen: 'Listening… speak now', open: 'Open', none: 'I didn’t catch that. Try asking like “how do I apply for leave?”, or tap one of the suggestions.', noacc: l => `You don’t have ${l} in your login. Ask your college admin if you need it.`, can: 'Here is what you can do in your login:', page: (l, d) => `${l}: ${d}. Tap Open to go there.`, voice: 'Speak replies', mic: 'Speak', nomic: 'Voice input isn’t available in this browser. Type your question instead.', send: 'Send', title: 'Sahayak · help', go: l => `Opening ${l}.` },
  hi: { hi: n => `नमस्ते ${n}! मैं सहायक हूँ। ERP में कोई भी काम कैसे करें, लिखकर या माइक दबाकर पूछिए।`, ph: 'पूछें, जैसे “छुट्टी कैसे लूँ?”', listen: 'सुन रहा हूँ… अब बोलिए', open: 'खोलें', none: 'मैं समझ नहीं पाया। ऐसे पूछिए: “छुट्टी कैसे लूँ?”, या कोई सुझाव दबाइए।', noacc: l => `आपके लॉगिन में ${l} नहीं है। ज़रूरत हो तो कॉलेज एडमिन से पूछें।`, can: 'आपके लॉगिन में आप ये कर सकते हैं:', page: (l, d) => `${l}: ${d}। वहाँ जाने के लिए “खोलें” दबाएँ।`, voice: 'जवाब बोलकर सुनाएँ', mic: 'बोलें', nomic: 'इस ब्राउज़र में आवाज़ से पूछना उपलब्ध नहीं है। कृपया लिखकर पूछें।', send: 'भेजें', title: 'सहायक · मदद', go: l => `${l} खोल रहा हूँ।` },
  mr: { hi: n => `नमस्कार ${n}! मी सहायक आहे. ERP मध्ये कोणतेही काम कसे करायचे ते लिहून किंवा माइक दाबून विचारा.`, ph: 'विचारा, उदा. “रजा कशी घ्यायची?”', listen: 'ऐकत आहे… आता बोला', open: 'उघडा', none: 'मला समजले नाही. असे विचारा: “रजा कशी घ्यायची?”, किंवा एखादी सूचना दाबा.', noacc: l => `तुमच्या लॉगिनमध्ये ${l} नाही. गरज असल्यास कॉलेज ॲडमिनला विचारा.`, can: 'तुमच्या लॉगिनमध्ये तुम्ही हे करू शकता:', page: (l, d) => `${l}: ${d}. तिथे जाण्यासाठी “उघडा” दाबा.`, voice: 'उत्तर बोलून ऐकवा', mic: 'बोला', nomic: 'या ब्राउझरमध्ये आवाजाने विचारता येत नाही. कृपया लिहून विचारा.', send: 'पाठवा', title: 'सहायक · मदत', go: l => `${l} उघडत आहे.` }
};
// How-tos: [who, page, keywords (any language), steps {en, hi, mr}]. who: staff | teacher | student | all.
const H = [
  ['staff', 'leave', 'leave chutti chhutti छुट्टी अवकाश रजा सुट्टी', { en: ['Open Leave.', 'Choose the type of leave and the dates.', 'Write the reason and press Apply.', 'Your approver is told; you’ll see the decision here and by email.'], hi: ['Leave पेज खोलें।', 'छुट्टी का प्रकार और तारीखें चुनें।', 'कारण लिखें और Apply दबाएँ।', 'आपके अप्रूवर को सूचना जाती है; फैसला यहीं और ईमेल पर दिखेगा।'], mr: ['Leave पान उघडा.', 'रजेचा प्रकार आणि तारखा निवडा.', 'कारण लिहा आणि Apply दाबा.', 'मंजुरी देणाऱ्यांना कळवले जाते; निर्णय इथे आणि ईमेलवर दिसेल.'] }],
  ['staff', 'daily', 'daily log activity report दैनिक रोज रिपोर्ट रोजाना दैनंदिन अहवाल कामकाज', { en: ['Open Daily activity (it opens in the evening).', 'Add what you did today, with hours.', 'Press Submit. It takes about two minutes.'], hi: ['Daily activity खोलें (यह शाम को खुलता है)।', 'आज किए काम और घंटे जोड़ें।', 'Submit दबाएँ। लगभग दो मिनट लगते हैं।'], mr: ['Daily activity उघडा (ते संध्याकाळी उघडते).', 'आज केलेली कामे आणि तास जोडा.', 'Submit दाबा. साधारण दोन मिनिटे लागतात.'] }],
  ['teacher', 'attendance', 'attendance mark present absent हाजिरी उपस्थिति अटेंडेंस हजेरी उपस्थिती', { en: ['Open Attendance.', 'Choose the class, subject and lecture.', 'Everyone starts as present: tap the students who are absent.', 'Press Save. Low attendance is flagged automatically.'], hi: ['Attendance खोलें।', 'क्लास, विषय और लेक्चर चुनें।', 'सभी उपस्थित माने जाते हैं: जो अनुपस्थित हैं उन्हें दबाएँ।', 'Save दबाएँ। कम हाजिरी अपने-आप दिखती है।'], mr: ['Attendance उघडा.', 'वर्ग, विषय आणि लेक्चर निवडा.', 'सगळे उपस्थित धरले जातात: गैरहजर विद्यार्थ्यांवर टॅप करा.', 'Save दाबा. कमी हजेरी आपोआप दिसते.'] }],
  ['student', 'myresults', 'attendance result marks हाजिरी उपस्थिति रिजल्ट परिणाम अंक हजेरी उपस्थिती निकाल गुण', { en: ['Open Results & attendance.', 'Your attendance, subject by subject, is at the top.', 'Your results for each semester are below.'], hi: ['Results & attendance खोलें।', 'ऊपर विषयवार आपकी हाजिरी है।', 'नीचे हर सेमेस्टर का परिणाम है।'], mr: ['Results & attendance उघडा.', 'वर विषयवार तुमची हजेरी आहे.', 'खाली प्रत्येक सत्राचा निकाल आहे.'] }],
  ['teacher', 'marks', 'marks enter exam internal अंक नंबर परीक्षा मार्क्स गुण', { en: ['Open Marks & exams.', 'Choose the class, exam and subject.', 'Type each student’s marks and press Save.', 'Results, reports and CO–PO attainment update from these marks.'], hi: ['Marks & exams खोलें।', 'क्लास, परीक्षा और विषय चुनें।', 'हर छात्र के अंक भरें और Save दबाएँ।', 'रिजल्ट, रिपोर्ट और CO–PO इन्हीं अंकों से अपडेट होते हैं।'], mr: ['Marks & exams उघडा.', 'वर्ग, परीक्षा आणि विषय निवडा.', 'प्रत्येक विद्यार्थ्याचे गुण भरा आणि Save दाबा.', 'निकाल, अहवाल आणि CO–PO याच गुणांवरून अपडेट होतात.'] }],
  ['teacher', 'learn', 'notes material upload share pdf slides नोट्स सामग्री अपलोड साहित्य', { en: ['Open Notes & assignments.', 'Pick your subject.', 'Press Share notes, add a file or a link, and share.', 'Students of that class get a pop-up and find it in their login.'], hi: ['Notes & assignments खोलें।', 'अपना विषय चुनें।', 'Share notes दबाएँ, फ़ाइल या लिंक जोड़ें और शेयर करें।', 'उस क्लास के छात्रों को पॉप-अप मिलता है और नोट्स उनके लॉगिन में दिखते हैं।'], mr: ['Notes & assignments उघडा.', 'तुमचा विषय निवडा.', 'Share notes दाबा, फाइल किंवा लिंक जोडा आणि शेअर करा.', 'त्या वर्गातील विद्यार्थ्यांना पॉप-अप मिळतो आणि नोट्स त्यांच्या लॉगिनमध्ये दिसतात.'] }],
  ['student', 'mynotes', 'notes material pdf slides study नोट्स सामग्री पढ़ाई साहित्य अभ्यास', { en: ['Open Notes & material.', 'Choose a subject at the top.', 'Tap Open to read or download.'], hi: ['Notes & material खोलें।', 'ऊपर विषय चुनें।', 'पढ़ने या डाउनलोड के लिए Open दबाएँ।'], mr: ['Notes & material उघडा.', 'वर विषय निवडा.', 'वाचण्यासाठी किंवा डाउनलोडसाठी Open दाबा.'] }],
  ['teacher', 'learn', 'assignment homework grade submission असाइनमेंट गृहकार्य होमवर्क स्वाध्याय', { en: ['Open Notes & assignments and pick the subject.', 'Go to the Assignments tab and press New assignment.', 'To grade, press Submissions, type marks and feedback, and Save.'], hi: ['Notes & assignments खोलें और विषय चुनें।', 'Assignments टैब में New assignment दबाएँ।', 'जाँचने के लिए Submissions दबाएँ, अंक और फीडबैक लिखें और Save करें।'], mr: ['Notes & assignments उघडा आणि विषय निवडा.', 'Assignments टॅबमध्ये New assignment दाबा.', 'तपासण्यासाठी Submissions दाबा, गुण आणि अभिप्राय लिहा आणि Save करा.'] }],
  ['student', 'myassign', 'assignment homework submit असाइनमेंट गृहकार्य होमवर्क जमा स्वाध्याय', { en: ['Open Assignments.', 'Press Submit work on the assignment.', 'Write your answer or attach your file, then press Hand in.', 'Your marks and feedback appear here once graded.'], hi: ['Assignments खोलें।', 'असाइनमेंट पर Submit work दबाएँ।', 'उत्तर लिखें या फ़ाइल जोड़ें, फिर Hand in दबाएँ।', 'जाँच के बाद अंक और फीडबैक यहीं दिखेंगे।'], mr: ['Assignments उघडा.', 'असाइनमेंटवर Submit work दाबा.', 'उत्तर लिहा किंवा फाइल जोडा, मग Hand in दाबा.', 'तपासल्यानंतर गुण आणि अभिप्राय इथेच दिसतील.'] }],
  ['staff', 'timetable', 'timetable schedule lecture समय सारणी टाइमटेबल वेळापत्रक', { en: ['Open Timetable.', 'Choose a class to see or edit its week; My week shows your own lectures.'], hi: ['Timetable खोलें।', 'क्लास चुनें; My week में आपके अपने लेक्चर दिखते हैं।'], mr: ['Timetable उघडा.', 'वर्ग निवडा; My week मध्ये तुमची लेक्चर्स दिसतात.'] }],
  ['student', 'mytt', 'timetable schedule lecture समय सारणी टाइमटेबल वेळापत्रक', { en: ['Open Timetable.', 'Today’s row is highlighted.'], hi: ['Timetable खोलें।', 'आज की पंक्ति हाइलाइट रहती है।'], mr: ['Timetable उघडा.', 'आजची ओळ हायलाइट असते.'] }],
  ['student', 'myfees', 'fees fee pay receipt फीस शुल्क रसीद फी पावती', { en: ['Open Fees.', 'See what is paid, what is due, and download receipts.'], hi: ['Fees खोलें।', 'भरी हुई, बाकी फीस और रसीदें यहाँ हैं।'], mr: ['Fees उघडा.', 'भरलेली, बाकी फी आणि पावत्या इथे आहेत.'] }],
  ['student', 'myexams', 'hall ticket admit card exam seat प्रवेश पत्र हॉल टिकट परीक्षा हॉल तिकीट', { en: ['Open Exams.', 'Your exam timetable and seat are listed.', 'Press Hall ticket to view or print it.'], hi: ['Exams खोलें।', 'परीक्षा की समय-सारणी और सीट दिखती है।', 'Hall ticket दबाकर देखें या प्रिंट करें।'], mr: ['Exams उघडा.', 'परीक्षेचे वेळापत्रक आणि बैठक क्रमांक दिसतो.', 'Hall ticket दाबून पाहा किंवा प्रिंट करा.'] }],
  ['student', 'mycerts', 'certificate bonafide प्रमाणपत्र बोनाफाइड दाखला', { en: ['Open Certificates.', 'Choose the certificate, write why you need it, and send.', 'You are told when it is ready.'], hi: ['Certificates खोलें।', 'प्रमाणपत्र चुनें, कारण लिखें और भेजें।', 'तैयार होने पर सूचना मिलेगी।'], mr: ['Certificates उघडा.', 'प्रमाणपत्र निवडा, कारण लिहा आणि पाठवा.', 'तयार झाल्यावर कळवले जाईल.'] }],
  ['staff', 'certs', 'certificate letter experience प्रमाणपत्र पत्र दाखला', { en: ['Open Certificates & letters.', 'Ask for the letter you need, or issue one if it is your job.'], hi: ['Certificates & letters खोलें।', 'ज़रूरी पत्र माँगें, या आपका काम हो तो जारी करें।'], mr: ['Certificates & letters उघडा.', 'आवश्यक पत्र मागा, किंवा तुमचे काम असल्यास द्या.'] }],
  ['all', 'helpdesk', 'complaint problem issue grievance help desk शिकायत समस्या परेशानी तक्रार अडचण', { en: ['Open Helpdesk.', 'Write the problem and send it.', 'You can follow the reply and status there.'], hi: ['Helpdesk खोलें।', 'समस्या लिखकर भेजें।', 'जवाब और स्थिति वहीं दिखेगी।'], mr: ['Helpdesk उघडा.', 'अडचण लिहून पाठवा.', 'उत्तर आणि स्थिती तिथेच दिसेल.'] }],
  ['staff', 'profile', 'photo signature id card sign फोटो हस्ताक्षर सही आईडी ओळखपत्र', { en: ['Open My profile.', 'Upload a clear photo and your signature.', 'They appear on your ID card.'], hi: ['My profile खोलें।', 'साफ़ फोटो और अपना हस्ताक्षर अपलोड करें।', 'ये आपके आईडी कार्ड पर आते हैं।'], mr: ['My profile उघडा.', 'स्पष्ट फोटो आणि तुमची सही अपलोड करा.', 'ते तुमच्या ओळखपत्रावर येतात.'] }],
  ['student', 'my', 'photo signature id card sign फोटो हस्ताक्षर सही आईडी ओळखपत्र', { en: ['On Home, use the photo and signature box to upload both.', 'Your ID card is under ID card.'], hi: ['Home पर फोटो और हस्ताक्षर वाले बॉक्स से दोनों अपलोड करें।', 'आपका आईडी कार्ड ID card में है।'], mr: ['Home वर फोटो आणि सहीच्या बॉक्समधून दोन्ही अपलोड करा.', 'तुमचे ओळखपत्र ID card मध्ये आहे.'] }],
  ['staff', 'payslips', 'salary payslip pay वेतन सैलरी तनख्वाह पगार', { en: ['Open My payslips.', 'Pick the month to view or download it.'], hi: ['My payslips खोलें।', 'महीना चुनकर देखें या डाउनलोड करें।'], mr: ['My payslips उघडा.', 'महिना निवडून पाहा किंवा डाउनलोड करा.'] }],
  ['all', 'profile', 'password change forgot पासवर्ड संकेतशब्द', { en: ['To change it: open My profile and use Change password.', 'Forgot it? On the sign-in page press “Forgot ID or password”: a secure link comes to your email.'], hi: ['बदलने के लिए: My profile में Change password इस्तेमाल करें।', 'भूल गए? लॉगिन पेज पर “Forgot ID or password” दबाएँ: ईमेल पर सुरक्षित लिंक आएगा।'], mr: ['बदलण्यासाठी: My profile मध्ये Change password वापरा.', 'विसरलात? लॉगिन पानावर “Forgot ID or password” दाबा: ईमेलवर सुरक्षित लिंक येईल.'] }],
  ['staff', 'tasks', 'task work assigned to do काम कार्य टास्क', { en: ['Open Tasks.', 'See tasks given to you, update their status, or give a task with a due date.'], hi: ['Tasks खोलें।', 'आपको दिए काम देखें, स्थिति बदलें, या तारीख के साथ काम दें।'], mr: ['Tasks उघडा.', 'तुम्हाला दिलेली कामे पाहा, स्थिती बदला, किंवा तारखेसह काम द्या.'] }],
  ['staff', 'approvals', 'approve approval pending sanction मंजूरी अनुमोदन मंजुरी', { en: ['Open Approvals.', 'Everything waiting for you is there: approve or reject with a note.'], hi: ['Approvals खोलें।', 'आपके पास लंबित सब कुछ वहाँ है: नोट के साथ मंज़ूर या अस्वीकार करें।'], mr: ['Approvals उघडा.', 'तुमच्याकडे प्रलंबित सर्व तिथे आहे: नोंदीसह मंजूर किंवा नामंजूर करा.'] }],
  ['staff', 'research', 'research paper publication patent project शोध प्रकाशन पेटेंट संशोधन', { en: ['Open Research & development.', 'Press Add research, choose the type, fill the details and attach proof.', 'The research head checks it; it then appears in NBA and NIRF reports.'], hi: ['Research & development खोलें।', 'Add research दबाएँ, प्रकार चुनें, जानकारी भरें और प्रमाण जोड़ें।', 'रिसर्च हेड जाँचते हैं; फिर यह NBA और NIRF रिपोर्ट में आता है।'], mr: ['Research & development उघडा.', 'Add research दाबा, प्रकार निवडा, माहिती भरा आणि पुरावा जोडा.', 'संशोधन प्रमुख तपासतात; मग ते NBA आणि NIRF अहवालात येते.'] }],
  ['teacher', 'obe', 'co po course outcome mapping obe attainment सीओ पीओ', { en: ['Open My courses · CO–PO.', 'Pick your subject and write its course outcomes.', 'Map each CO to the POs (1, 2 or 3) and save: attainment is calculated for you.'], hi: ['My courses · CO–PO खोलें।', 'विषय चुनें और कोर्स आउटकम लिखें।', 'हर CO को PO से (1, 2, 3) जोड़ें और सेव करें: अटेनमेंट अपने-आप निकलता है।'], mr: ['My courses · CO–PO उघडा.', 'विषय निवडा आणि कोर्स आउटकम लिहा.', 'प्रत्येक CO ला PO शी (1, 2, 3) जोडा आणि सेव्ह करा: अटेनमेंट आपोआप मोजले जाते.'] }],
  ['staff', 'placement', 'placement job internship drive company नौकरी प्लेसमेंट इंटर्नशिप नोकरी', { en: ['Open Training & Placement.', 'Drives, eligible students, rounds, offers and reports are there.'], hi: ['Training & Placement खोलें।', 'ड्राइव, योग्य छात्र, राउंड, ऑफर और रिपोर्ट वहाँ हैं।'], mr: ['Training & Placement उघडा.', 'ड्राइव्ह, पात्र विद्यार्थी, फेऱ्या, ऑफर आणि अहवाल तिथे आहेत.'] }],
  ['student', 'myplace', 'placement job internship drive company hackathon नौकरी प्लेसमेंट इंटर्नशिप नोकरी', { en: ['Open Placements.', 'Apply to drives you are eligible for and follow each round.', 'Keep your resume and profile up to date there.'], hi: ['Placements खोलें।', 'जिन ड्राइव के लिए योग्य हैं उनमें आवेदन करें और हर राउंड देखें।', 'अपना रिज़्यूमे और प्रोफ़ाइल वहीं अपडेट रखें।'], mr: ['Placements उघडा.', 'पात्र असलेल्या ड्राइव्हसाठी अर्ज करा आणि प्रत्येक फेरी पाहा.', 'तुमचा रेझ्युमे आणि प्रोफाइल तिथेच अपडेट ठेवा.'] }],
  ['staff', 'library', 'library book issue return पुस्तक लाइब्रेरी ग्रंथालय', { en: ['Open Library.', 'Search the catalogue, or see the books issued to you.'], hi: ['Library खोलें।', 'किताबें खोजें या आपको दी गई किताबें देखें।'], mr: ['Library उघडा.', 'पुस्तके शोधा किंवा तुम्हाला दिलेली पुस्तके पाहा.'] }],
  ['student', 'mylib', 'library book due fine पुस्तक लाइब्रेरी किताब ग्रंथालय दंड', { en: ['Open Library.', 'Books with you, due dates and any overdue are shown.'], hi: ['Library खोलें।', 'आपके पास की किताबें, लौटाने की तारीख और देरी दिखती है।'], mr: ['Library उघडा.', 'तुमच्याकडील पुस्तके, परत करण्याची तारीख आणि उशीर दिसतो.'] }],
  ['student', 'mymentor', 'mentor guide counsellor मेंटर मार्गदर्शक', { en: ['Open My mentor.', 'Your mentor’s name is there: meet them for any help.'], hi: ['My mentor खोलें।', 'आपके मेंटर का नाम वहाँ है: किसी भी मदद के लिए उनसे मिलें।'], mr: ['My mentor उघडा.', 'तुमच्या मार्गदर्शकाचे नाव तिथे आहे: कोणत्याही मदतीसाठी त्यांना भेटा.'] }],
  ['student', 'mytests', 'test quiz online test टेस्ट परीक्षा चाचणी', { en: ['Open Tests.', 'An open test shows a Start button; finish and submit before the time ends.'], hi: ['Tests खोलें।', 'खुला टेस्ट Start बटन दिखाता है; समय खत्म होने से पहले जमा करें।'], mr: ['Tests उघडा.', 'सुरू असलेल्या चाचणीला Start बटण दिसते; वेळ संपण्यापूर्वी सबमिट करा.'] }]
];
const WHAT = 'what can help menu options all कया क्या मदद सब मेनू काय मदत सगळे सर्व';
let lang = 'en', speakOn = true, open = false, rec = null, log = [];
try { lang = localStorage.getItem('asstLang') || (/^hi/.test(navigator.language) ? 'hi' : /^mr/.test(navigator.language) ? 'mr' : 'en'); speakOn = localStorage.getItem('asstVoice') !== '0'; } catch (_) {}
const L = () => T[lang] || T.en;
const isStu = () => !!(S.me && S.me.student);
const pages = () => (S.pageList ? S.pageList() : []);
const label = k => ((S.allPages ? S.allPages() : pages()).find(p => p[0] === k) || [k, k.charAt(0).toUpperCase() + k.slice(1)])[1];
const can = k => (S.canOpen ? S.canOpen(k) : false);
const allPages = () => (S.allPages ? S.allPages() : pages());
const norm = s => ' ' + String(s || '').toLowerCase().replace(/[?.!,;:“”"'’()]/g, ' ').replace(/\s+/g, ' ') + ' ';
function match(q) {
  const t = norm(q); if (!t.trim()) return null;
  if (WHAT.split(' ').some(w => w.length > 2 && t.includes(' ' + w + ' ')) && t.trim().split(' ').length <= 6 && !H.some(h => h[2].split(' ').some(w => w.length > 3 && t.includes(w)))) return { what: true };
  const role = isStu() ? 'student' : 'staff', teach = S.me && ['faculty', 'hod', 'principal'].includes(S.me.level);
  // A page named outright (e.g. "payroll"), even one this login doesn't have.
  for (const [k, l] of allPages()) { const w = norm(l).split(' ').filter(x => x.length >= 5 && !['students', 'student', 'staff', 'accounts', 'exams'].includes(x)); if (w.length && w.every(x => t.includes(' ' + x)) && !H.some(h => h[1] === k)) return can(k) ? { page: k } : { no: l }; }
  let best = null, bs = 0, other = null, os = 0;
  for (const h of H) {
    const mine = !(h[0] === 'student' && role !== 'student') && !((h[0] === 'staff' || h[0] === 'teacher') && role === 'student');
    let sc = 0; for (const w of h[2].split(' ')) if (w && t.includes(w.length <= 3 ? ' ' + w + ' ' : w)) sc += w.length > 5 ? 2 : 1;
    if (h[0] === 'teacher' && teach) sc += 0.5;
    if (mine && sc > bs) { bs = sc; best = h; } if (!mine && sc > os) { os = sc; other = h; }
  }
  if (best && bs >= 1) return { how: best };
  if (other && os >= 1) return { no: (allPages().find(x => x[0] === other[1]) || [0, other[1].charAt(0).toUpperCase() + other[1].slice(1)])[1] };
  // A page name or description said directly
  let bp = null, bps = 0;
  for (const [k, l] of pages()) { const words = norm(l + ' ' + (DESC[k] || '')).split(' ').filter(w => w.length > 3); const sc = words.filter(w => t.includes(' ' + w)).length; if (sc > bps) { bps = sc; bp = k; } }
  return bp && bps >= 1 ? { page: bp } : null;
}
function answer(q) {
  const m = match(q), l = L();
  if (!m) return { text: l.none, chips: true };
  if (m.no) return { text: l.noacc(m.no) };
  if (m.what) return { text: l.can, list: pages().slice(0, 14).map(([k, x]) => [k, x]) };
  if (m.how) { const [, k, , st] = m.how; if (!can(k)) return { text: l.noacc(label(k) || k) }; const steps = st[lang] || st.en; return { text: steps.join(' '), steps, go: k }; }
  return { text: l.page(label(m.page), DESC[m.page] || ''), go: m.page };
}
function speak(text) {
  if (!speakOn || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/[·•]/g, ', ')); u.lang = LANGS[lang][1]; const v = speechSynthesis.getVoices().find(x => x.lang === LANGS[lang][1]) || speechSynthesis.getVoices().find(x => x.lang && x.lang.startsWith(lang)); if (v) u.voice = v; u.rate = 0.98; speechSynthesis.speak(u); } catch (_) {}
}
const chipsFor = () => (isStu() ? { en: ['How do I submit an assignment?', 'Where are my notes?', 'My attendance', 'Hall ticket'], hi: ['असाइनमेंट कैसे जमा करूँ?', 'मेरे नोट्स कहाँ हैं?', 'मेरी हाजिरी', 'हॉल टिकट'], mr: ['असाइनमेंट कशी जमा करू?', 'माझ्या नोट्स कुठे आहेत?', 'माझी हजेरी', 'हॉल तिकीट'] }
  : { en: ['How do I apply for leave?', 'Fill my daily log', 'Share notes with my class', 'What can I do here?'], hi: ['छुट्टी कैसे लूँ?', 'दैनिक रिपोर्ट भरनी है', 'क्लास को नोट्स भेजने हैं', 'मैं यहाँ क्या कर सकता हूँ?'], mr: ['रजा कशी घ्यायची?', 'दैनंदिन अहवाल भरायचा आहे', 'वर्गाला नोट्स पाठवायच्या आहेत', 'मी इथे काय करू शकतो?'] })[lang];
function draw() {
  const p = document.getElementById('asst'); if (!p) return; const l = L();
  p.querySelector('.asttitle').textContent = l.title; p.querySelector('#asstQ').placeholder = l.ph; p.querySelector('#asstSend').textContent = l.send; p.querySelector('.astvoice span').textContent = l.voice;
  p.querySelector('#asstMic').setAttribute('aria-label', l.mic); p.querySelector('#asstMic').hidden = !SR;
  const box = p.querySelector('.astlog');
  box.innerHTML = log.map(x => x.me ? `<div class="astme">${esc(x.text)}</div>` : `<div class="astbot">${x.steps ? `<ol>${x.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : `<p>${esc(x.text)}</p>`}${x.list ? `<div class="astchips">${x.list.map(([k, t]) => `<button data-astgo="${esc(k)}">${esc(t)}</button>`).join('')}</div>` : ''}${x.go ? `<button class="pri sm" data-astgo="${esc(x.go)}">${esc(l.open)}: ${esc(label(x.go))}</button>` : ''}${x.chips ? `<div class="astchips">${chipsFor().map(c => `<button data-astq="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}
function ask(q) { q = String(q || '').trim(); if (!q) return; log.push({ me: true, text: q }); const a = answer(q); log.push(a); log = log.slice(-30); draw(); speak(a.text); }
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function listen() {
  const l = L(); if (!SR) { log.push({ text: l.nomic }); draw(); return; }
  try { if (rec) { rec.abort(); rec = null; return; } rec = new SR(); rec.lang = LANGS[lang][1]; rec.interimResults = true; rec.maxAlternatives = 1;
    const q = document.getElementById('asstQ'), mic = document.getElementById('asstMic'); mic.classList.add('on'); q.placeholder = l.listen; speechSynthesis && speechSynthesis.cancel && speechSynthesis.cancel();
    rec.onresult = e => { const r = e.results[e.results.length - 1]; q.value = r[0].transcript; if (r.isFinal) { const v = q.value; q.value = ''; ask(v); } };
    rec.onend = rec.onerror = () => { mic.classList.remove('on'); q.placeholder = L().ph; rec = null; };
    rec.start();
  } catch (_) { rec = null; }
}
export function mountAssistant() {
  if (!S.me || document.getElementById('asstBtn')) { if (S.me && document.getElementById('asstBtn')) document.getElementById('asstBtn').hidden = false; return; }
  document.body.insertAdjacentHTML('beforeend', `<button id="asstBtn" class="astbtn" aria-label="Sahayak, the help assistant" aria-expanded="false"><span aria-hidden="true">✦</span></button>
    <section id="asst" class="astpanel" role="dialog" aria-label="Help assistant" hidden><header><b class="asttitle"></b><select id="asstLang" aria-label="Language">${Object.entries(LANGS).map(([k, [n]]) => `<option value="${k}"${k === lang ? ' selected' : ''}>${n}</option>`).join('')}</select><button class="astx" data-astclose aria-label="Close">×</button></header>
    <div class="astlog" aria-live="polite"></div>
    <form id="asstF" class="astin"><button type="button" id="asstMic" class="astmic" aria-label="Speak"><span aria-hidden="true">🎙</span></button><input id="asstQ" autocomplete="off" maxlength="200"><button id="asstSend" class="pri"></button></form>
    <label class="astvoice chk"><input type="checkbox" id="asstVoice"${speakOn ? ' checked' : ''}> <span></span></label></section>`);
  log = [{ text: L().hi((S.me.name || '').split(' ')[0] || ''), chips: true }];
  draw();
}
export function hideAssistant() { const b = document.getElementById('asstBtn'), p = document.getElementById('asst'); if (b) b.hidden = true; if (p) p.hidden = true; open = false; }
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#asstBtn')) { const p = document.getElementById('asst'); open = !open; p.hidden = !open; t.closest('#asstBtn').setAttribute('aria-expanded', String(open)); if (open) { draw(); document.getElementById('asstQ').focus(); } else if (window.speechSynthesis) speechSynthesis.cancel(); return; }
  if (t.closest('[data-astclose]')) { open = false; document.getElementById('asst').hidden = true; document.getElementById('asstBtn').setAttribute('aria-expanded', 'false'); if (window.speechSynthesis) speechSynthesis.cancel(); return; }
  if (t.closest('#asstMic')) { listen(); return; }
  const g = t.closest('[data-astgo]'); if (g) { const k = g.dataset.astgo; if (can(k)) { speak(L().go(label(k))); location.hash = '#' + k; if (matchMedia('(max-width:700px)').matches) { open = false; document.getElementById('asst').hidden = true; } } return; }
  const q = t.closest('[data-astq]'); if (q) ask(q.dataset.astq);
});
document.addEventListener('submit', e => { if (e.target.id !== 'asstF') return; e.preventDefault(); const q = document.getElementById('asstQ'); ask(q.value); q.value = ''; });
document.addEventListener('change', e => {
  if (e.target.id === 'asstLang') { lang = e.target.value; try { localStorage.setItem('asstLang', lang); } catch (_) {} log.push({ text: L().hi((S.me.name || '').split(' ')[0] || ''), chips: true }); draw(); }
  if (e.target.id === 'asstVoice') { speakOn = e.target.checked; try { localStorage.setItem('asstVoice', speakOn ? '1' : '0'); } catch (_) {} if (!speakOn && window.speechSynthesis) speechSynthesis.cancel(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { open = false; const p = document.getElementById('asst'); if (p) p.hidden = true; } });
