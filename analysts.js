/* =====================================================================
   المحللون — Analysts (منصور 2026-12-11)

   تبويب ثانٍ داخل «تحليل الفيديو»: بطاقات المحللين (3 في الصف) وملف شخصي لكل محلل
   (الصورة، الاسم، الجنسية، العمر، النبذة، السيرة، أماكن التدريب، الدورات والشهادات) ثم شبكة تحليلاته بأسلوب إنستغرام (3 في الصف).

   الربط حقيقي من البيانات: كل فيديو في video.js (القائمة المضمّنة SEED أو وثيقة
   seasons/videos) يحمل الحقل `analyst` = معرّف المحلل هنا. صفحة المحلل تعرض كل فيديو
   منشور يحمل معرّفه، فأي فيديو جديد يُربط به (من لوحة الإدارة أو القائمة) يظهر فيها تلقائياً.

   البيانات: فقط ما يرسله منصور — لا أسماء ولا صور ولا أرقام تجريبية. القائمة فارغة حتى تصل،
   والتبويب لا يظهر للزوار ما دامت فارغة.

   شكل السجل (كل الحقول اختيارية عدا id و name):
   { id:"ahmad-alqattami",                 معرّف ثابت بحروف لاتينية (يُستعمل في الرابط #videos/a/<id>)
     name:"أحمد القطامي", nameEn:"",       الاسم كما يُكتب
     photo:"/assets/analysts/ahmad-alqattami.webp",
     country:"kw", nat:"الكويت",           رمز الدولة ISO (للعلم) + اسم الجنسية
     born:"2004-05-01"  أو  age:22,        تاريخ الميلاد (العمر يُحسب تلقائياً) أو العمر كما أُرسل
     role:"محلل أداء",                      المسمّى إن وُجد
     bio:"نبذة قصيرة",
     wa:"965XXXXXXXX",                     رقم واتساب المحلل بصيغة دولية (أرقام فقط بلا + أو مسافات) — لا يُعرض في الصفحة،
                                           يُبنى رابط wa.me عند الضغط فقط. بلا رقم = لا يظهر قسم التواصل
     waMsg:"",
     ig:"username",                         حساب إنستغرام بلا @ (اختياري) — يظهر رابطاً تحت الاسم                              رسالة افتتاحية خاصة بالمحلل (اختياري، وإلا الرسالة العامة)
     cv:["فقرة", "فقرة"],                   السيرة الذاتية
     places:[{t:"", org:"", from:"", to:""}],  أماكن التدريب/العمل
     courses:[{t:"", org:"", year:""}],
     certs:[{t:"", org:"", year:""}] }      تُعرض الدورات والشهادات معاً في قسم واحد
   ===================================================================== */
(function(){
"use strict";
const ANALYSTS = [
  /* 2026-12-15 منصور: بيانات المحللين كما أرسلها، بلا إضافة */
  { id:"yaqoub-alqais", name:"يعقوب يوسف القيس", photo:"/assets/analysts/yaqoub-alqais.webp", country:"kw", nat:"الكويت", role:"محلل أداء",
    wa:"96594933220",
    places:[
      {t:"نادي الكويت — مواليد 2010", org:"المراحل السنية", year:"سنتين"},
      {t:"نادي الكويت — مواليد 2018 و2014", org:"المراحل السنية", year:"سنة"},
      {t:"أكاديمية فاموس للصغار", org:"المراحل السنية", from:"2025", to:"حتى الآن"},
      {t:"أكاديمية انسباير", org:"فئة الكبار", year:"سنتين"},
      {t:"أكاديمية فاموس", org:"فئة الكبار", year:"سنتين"},
      {t:"محلل أداء — تحت 16 سنة", org:"النادي العربي", year:"سنة"},
      {t:"محلل أداء — تحت 15 سنة", org:"نادي التضامن", year:"سنة"},
      {t:"محلل أداء — أكاديمية فاموس للكبار", org:"فئة الكبار", from:"2025", to:"حتى الآن"} ],
    certs:[
      {t:"مدرب كرة قدم مستوى (C)"},
      {t:"محلل فني كرة قدم مستوى (B)"},
      {t:"شهادة تحليل البرنامج الرياضي", org:"Once Sport Analyzer"} ] },
  { id:"ahmad-alqattami", name:"أحمد القطامي", photo:"/assets/analysts/ahmad-alqattami.webp?v=2", country:"kw", nat:"الكويت", age:23,
    wa:"96598795040", ig:"ahmedalqatami",
    places:[
      {t:"مساعد مدرب — مواليد 2014", org:"نادي كاظمة · قطاع البراعم"} ],
    certs:[
      {t:"AFC C Coaching License"},
      {t:"Performance & Technical Analysis — Level B"} ] },
  /* 2026-12-15 منصور: من سيرته الذاتية (PDF) — كويتي */
  { id:"abdulrahman-alshuaib", name:"عبدالرحمن علي الشعيب", nameEn:"Abdulrahman Ali Alshuaib", photo:"/assets/analysts/abdulrahman-alshuaib.webp?v=2",
    country:"kw", nat:"الكويت", born:"1995-07-21", wa:"96550448474", role:"محلل نادي النصر · الفريق الأول",
    bio:"أمتلك شغفاً كبيراً بتطوير اللاعبين وصقل مهاراتهم الفنية والبدنية وفق أسس تدريبية حديثة، وأؤمن بأهمية بناء شخصية اللاعب إلى جانب تطوير مستواه داخل الملعب.",
    cv:["المؤهل العلمي: بكالوريوس إدارة موارد بشرية."],
    places:[
      {t:"محلل — الفريق الأول", org:"نادي النصر", to:"حالياً"},
      {t:"معايشة مواليد 2014", org:"نادي كاظمة"},
      {t:"معايشة مواليد 2016", org:"نادي اليرموك"},
      {t:"مدرب", org:"أكاديمية سبارك لكرة القدم"},
      {t:"مدرب في دوري الوزارات", org:"فريق الهيئة العامة لشؤون القصر"} ],
    certs:[
      {t:"AFC C Diploma", org:"الاتحاد الكويتي لكرة القدم", year:"2026"},
      {t:"Performance and Technical Analysis in Football Diploma (Level C)", org:"الاتحاد الكويتي لكرة القدم", year:"2026"},
      {t:"Performance and Technical Analysis in Football Diploma (Level B)", org:"الاتحاد الكويتي لكرة القدم · شهادة حضور", year:"2026"},
      {t:"Match Analysis with Once Sport", org:"Once Sport · بالتعاون مع الاتحاد البحريني لكرة القدم", year:"2026"} ] }
,
  /* 2026-12-16 منصور: كما أرسلها في واتساب، بلا إضافة */
  { id:"abdullah-awad", name:"عبدالله عواد", photo:"/assets/analysts/abdullah-awad.webp?v=2", age:34, wa:"96566939883",
    places:[
      {t:"مدرب — فوق 17 سنة", org:"أكاديمية النهضة", to:"حالياً"},
      {t:"مدرب — تحت 12 سنة", org:"أكاديمية سبورتي"} ],
    certs:[
      {t:"دورة تدريب (C)"},
      {t:"دورة التحليل الفني والأداء (B)"} ] }
,
  /* 2026-12-17 منصور: صورته وسيرته كما أرسلها راكان في واتساب، بلا إضافة (الجنسية والعمر والرقم غير مرسلة) */
  { id:"rakan-hawari", name:"راكان محمد حواري", nameEn:"Rakan Mohammad Hawari", photo:"/assets/analysts/rakan-hawari.webp",
    role:"المدير الفني لأكاديمية النشامى",
    bio:"لاعب محترف سابق في الدوري الأردني للمحترفين.",
    places:[
      {t:"المدير الفني", org:"أكاديمية النشامى", to:"حالياً"},
      {t:"المدير الفني للفئات العمرية", org:"نادي الحوارة الأردني"},
      {t:"مدرب — سن 14", org:"نادي العربي", to:"سابقاً"},
      {t:"مدرب — تحت 16 سنة", org:"نادي سبورتي"},
      {t:"معايشة — سن 19", org:"نادي العربي الكويتي"},
      {t:"معايشة — سن 14", org:"نادي القادسية الكويتي"},
      {t:"معايشة — كأس العالم 2026", org:"المنتخب الأردني الأول"} ],
    courses:[
      {t:"دبلوم التدريب الآسيوي (C)"},
      {t:"دبلوم التدريب الآسيوي (B)"},
      {t:"دورة تحليل الأداء — المستوى (C)"},
      {t:"دورة تحليل الأداء — المستوى (B)"},
      {t:"دورة تدريب الناشئين في الهواء الطلق"} ] }
,
  /* 2026-12-20 منصور: من سيرته الذاتية (PDF) وصورته، بلا إضافة (الجنسية والعمر غير مذكورين) */
  { id:"mohamed-moneer", name:"محمد منير", nameEn:"Mohamed Moneer", photo:"/assets/analysts/mohamed-moneer.webp",
    wa:"96566656971", role:"محلل أداء وكشاف",
    bio:"محلل أداء وكشاف كرة قدم، لديه خبرة في تحليل أداء اللاعبين والفرق، ودراسة الخصوم، والكرات الثابتة، وجمع بيانات المباريات مباشرة. حلّ ثانياً بين أفضل كشافي بيانات كرة القدم في الشرق الأوسط عام 2025.",
    cv:["المؤهل العلمي: بكالوريوس هندسة مدنية، جامعة الدلتا للعلوم والتكنولوجيا في مصر، 2022.",
        "البرامج: LongoMatch، Wyscout، InStat، Metrica PlayBase، Metrica Nexus.",
        "اللغات: العربية والإنجليزية."],
    places:[
      {t:"كشاف بيانات كرة القدم", org:"Stats Perform", from:"2024", to:"حتى الآن"},
      {t:"محلل أداء فردي", org:"Peak", from:"2025", to:"حتى الآن"},
      {t:"محلل أداء بالفيديو — تحت 21 سنة (متدرب)", org:"النادي العربي", year:"2023"},
      {t:"تحليل الكرات الثابتة (متدرب عن بُعد)", org:"كيكرز أوفنباخ · ألمانيا", year:"2023"},
      {t:"محلل أداء — تحت 15 سنة (متدرب عن بُعد)", org:"سانت فايت · النمسا", year:"2022"} ],
    certs:[
      {t:"Set-Piece Analysis", org:"Barça Innovation Hub", year:"2022"},
      {t:"High-Press in Football", org:"Barça Innovation Hub", year:"2022"},
      {t:"Goal Kick and Build-Up of Play Analysis", org:"Barça Innovation Hub", year:"2022"},
      {t:"Observation Methodology in Formative Football", org:"Barça Innovation Hub", year:"2022"},
      {t:"Introduction to Game Analysis", org:"Beltagy Football Analysis Services", year:"2022"},
      {t:"Set-Pieces", org:"Beltagy Football Analysis Services", year:"2023"},
      {t:"Scouting Project", org:"Beltagy Football Analysis Services", year:"2023"},
      {t:"Level 1 Introduction to Talent Identification", org:"الاتحاد الإنجليزي لكرة القدم", year:"2022"},
      {t:"Safeguarding Adults", org:"الاتحاد الإنجليزي لكرة القدم", year:"2022"},
      {t:"Respect for Coaches", org:"الاتحاد الإنجليزي لكرة القدم", year:"2022"},
      {t:"Safeguarding for Committee Members", org:"الاتحاد الإنجليزي لكرة القدم", year:"2022"},
      {t:"Level 1 Talent Identification", org:"PFSA", year:"2022"},
      {t:"Introduction to Coaching 1.1", org:"الاتحاد الاسكتلندي لكرة القدم", year:"2022"},
      {t:"Mental Health in Scottish Football", org:"الاتحاد الاسكتلندي لكرة القدم", year:"2022"},
      {t:"Children’s Wellbeing in Scottish Football", org:"الاتحاد الاسكتلندي لكرة القدم", year:"2022"},
      {t:"Data Visualization Using Tableau", org:"Great Learning Academy", year:"2022"} ] }
,
  /* 2026-12-23 منصور: من سيرته الذاتية (PDF) وصورته فيها، بلا إضافة */
  { id:"sharekh-alsharekh", name:"شارخ محمود الشارخ", photo:"/assets/analysts/sharekh-alsharekh.webp",
    country:"kw", nat:"الكويت", born:"1984-08-16", wa:"96560799977", role:"مدرب كرة قدم ومحلل أداء فني",
    bio:"خبرة تتجاوز خمس سنوات في تطوير الأداء الفني للاعبي منتخب الكويت والأندية من مواليد 2009 إلى 2015، تشمل تحليل مباريات الفريق والمنافس بالفيديو وإعداد تقارير تساعد الجهاز الفني على وضع خطط اللعب واختيار التمارين المناسبة للاعبين.",
    cv:["تحليل المباريات: مقارنة أسلوب لعب الفريق بأسلوب المنافس في الهجوم والدفاع، وإعداد تقارير قبل كل مباراة وبعدها توضّح نقاط القوة والضعف لدى الفريقين.",
        "التحليل التكتيكي: دراسة التحولات الهجومية والدفاعية، وتوقيت الضغط، وتمركز اللاعبين، وتنفيذ الكرات الثابتة.",
        "تطوير اللاعبين: تصميم تمارين تناسب احتياجات اللاعبين، ومتابعة تقدّمهم خلال الحصص التدريبية، وإعداد مقاطع فيديو تعليمية توضّح خياراتهم في مواقف اللعب المختلفة.",
        "البرامج: Dartfish، Once، PowerPoint.",
        "أنشأ وطوّر برنامجاً لجميع منتخبات أكاديمية الأزرق (مواليد 2012 و2013 و2014) لتسهيل التواصل وتبادل المعلومات بين الجهازين الفني والإداري.",
        "اللغات: العربية والإنجليزية."],
    places:[
      {t:"مدرب ومحلل — مواليد 2012 إلى 2014", org:"أكاديمية الأزرق", from:"2026", to:"2027"},
      {t:"مدرب ومحلل — تحت 17 سنة", org:"منتخب الكويت للناشئين", from:"2025", to:"2026"},
      {t:"مدرب ومحلل أداء — أربعة معسكرات خارجية", org:"منتخبات المراحل السنية · برعاية الاتحاد الكويتي لكرة القدم"} ],
    certs:[
      {t:"دبلوم التحليل الفني وتطوير الأداء في كرة القدم — المستوى (B)", org:"الاتحاد الكويتي لكرة القدم"},
      {t:"دبلوم التدريب الآسيوي — المستوى (C)", org:"الاتحاد الآسيوي لكرة القدم والاتحاد الكويتي لكرة القدم"},
      {t:"FSI Master Football Tactical Analyst", org:"شهادة إتمام برنامج التحليل التكتيكي لكرة القدم", year:"2025"},
      {t:"دورة تحليل الفيديو باستخدام Dartfish", org:"الاتحاد الكويتي لكرة القدم"},
      {t:"دورة التدريب الإدراكي الحركي", org:"SwitchedOn Training", year:"2025"} ] }
];

const D = document;
const AN = window.VA_AN = {};
const safe = f => { try{ return f(); }catch(e){ return undefined; } };
const H = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const V = () => (window.VIDEOS && window.VIDEOS._h) || null;

/* ترجمة الواجهة — الأسماء والسير تبقى كما كُتبت */
try{ if(typeof I18N!=="undefined" && I18N.DICT){ const T = {
  "المحللون":"Analysts", "التحليلات":"Analysis", "كل المحللين":"All analysts", "المحلل":"Analyst", "تحليلات المحلل":"Analyst's videos",
  "السيرة الذاتية":"Biography", "أماكن التدريب":"Training & clubs", "الدورات والشهادات":"Courses & certificates",
  "تحليل":"analysis", "تحليلان":"analyses", "تحليلات":"analyses", "مباراة":"match", "مباراتان":"matches", "مباريات":"matches", "سنة":"years",
  "لا توجد تحليلات لهذا المحلل بعد":"No analysis by this analyst yet", "المحلل غير موجود":"Analyst not found", "ملف المحلل":"Analyst profile",
  "تبي تحلل لقطاتك أو تطور أداء فريقك؟":"Want your clips analysed or your team's performance improved?",
  "تواصل مع المحلل مباشرة وابدأ رحلتك في تحليل الأداء والتطوير الفني.":"Contact the analyst directly and start your performance analysis journey.",
  "تواصل مع المحلل عبر WhatsApp":"Contact the analyst on WhatsApp",
  "أنت محلل أداء؟":"Are you a performance analyst?", "سجّل ملفك ليظهر هنا بعد مراجعة الإدارة.":"Register your profile. It appears here after review.",
  "سجّل كمحلل":"Register as analyst", "تسجيل محلل":"Analyst registration", "طلبات المحللين":"Analyst requests" };
  for(const k in T) if(I18N.DICT[k]==null) I18N.DICT[k]=T[k]; } }catch(e){}

/* ───────────── البيانات ───────────── */
/* مصدران: القائمة المضمّنة أعلاه + المحللون المعتمدون من نموذج التسجيل (وثائق analysts/{id} في Firestore،
   يكتبها «مدير» عند الاعتماد — analysts-form.js). المعتمد من Firestore يغلب المضمّن عند تطابق المعرّف.
   نسخة محلية في localStorage للعرض الفوري قبل وصول القراءة. */
const LSK = "mf_analysts_v1";
let REMOTE = (()=>{ try{ return JSON.parse(localStorage.getItem(LSK)||"[]") || []; }catch(e){ return []; } })();
let LOADED = false, LOADING = false;
const fillChips = () => document.querySelectorAll("[data-an-chips]").forEach(el=>{ el.outerHTML = chipHTML({analysts: el.dataset.anChips.split(" ")}); });
const rerender = () => { safe(fillChips); if(/^#videos/.test(location.hash) && V() && V().render) safe(()=>V().render()); };
async function load(force){
  if(LOADING || (LOADED && !force)) return; LOADING = true;
  try{
    const db = await new Promise(res=>{ let n = 0; const t = () => (typeof fbDb!=="undefined" && fbDb) ? res(fbDb) : (++n > 100 ? res(null) : setTimeout(t, 300)); t(); });
    if(!db){ LOADED = true; rerender(); return; }
    const q = await db.collection("analysts").get();
    REMOTE = q.docs.map(d=>Object.assign({}, d.data(), {id:d.id})).filter(a=>a.name && !a.hidden);
    LOADED = true;
    try{ localStorage.setItem(LSK, JSON.stringify(REMOTE)); }catch(e){}
    rerender();
  }catch(e){ console.warn("analysts load", e); LOADED = true; rerender(); }
  finally{ LOADING = false; }
}
const list = () => { const m = new Map();
  ANALYSTS.concat(REMOTE).forEach(a=>{ if(a && a.id && a.name) m.set(a.id, a); });
  return [...m.values()]; };
const byId = id => list().find(a=>a.id===id) || null;
/* معرّفات المحللين لفيديو واحد (حقل analyst، أو analysts لفيديو اشترك فيه أكثر من محلل) */
const of = v => { const s = new Set([].concat((v && v.analysts) || [], (v && v.analyst) || []).filter(Boolean)); return [...s]; };
const videosOf = id => { const h = V(); if(!h) return [];
  return h.published().filter(v=>of(v).includes(id)).sort((a,b)=>String(b.pub||"").localeCompare(String(a.pub||""))); };
function ageOf(a){
  if(a.born){ const b = new Date(a.born+"T12:00:00"); if(!isNaN(b)){ const n = new Date(); let y = n.getFullYear()-b.getFullYear();
    if(n.getMonth()<b.getMonth() || (n.getMonth()===b.getMonth() && n.getDate()<b.getDate())) y--; return y; } }
  return a.age ? +a.age : 0;
}
const igName = a => { const m = String((a && a.ig) || "").trim().replace(/^@/, "").match(/^[A-Za-z0-9._]{1,30}$/); return m ? m[0] : ""; };   /* حساب إنستغرام (ig) — منصور 2026-12-15 */
/* صيغة المعدود: 1 و11+ مفرد، 2 مثنى، 3–10 جمع — «2 تحليلان» لا «2 تحليل» (منصور 2026-12-15) */
const cnt = (n, one, two, many) => n===2 ? two : (n>=3 && n<=10) ? many : one;
const nAn = n => cnt(n, "تحليل", "تحليلان", "تحليلات"), nMt = n => cnt(n, "مباراة", "مباراتان", "مباريات");
const ageTxt = n => n ? `${n} سنة` : "";
const flag = (a, w) => a.country ? `<img class="an-flag" src="https://flagcdn.com/w80/${H(String(a.country).toLowerCase())}.png" alt="${H(a.nat||"")}" width="${w||20}" height="${Math.round((w||20)*.72)}" loading="lazy" decoding="async">` : "";
const initials = n => (String(n||"").trim()[0] || "");   /* بلا صورة: الحرف الأول فقط إلى أن تصل صورته */
const photo = (a, cls) => a.photo ? `<img class="${cls}" src="${H(a.photo)}" alt="${H(a.name)}" loading="lazy" decoding="async">`
  : `<span class="${cls} an-ph0" aria-hidden="true">${H(initials(a.name))}</span>`;

/* ───────────── التواصل عبر واتساب (منصور 2026-12-11) ─────────────
   لكل محلل رقمه في سجله (wa). الرقم لا يُكتب في الصفحة ولا في رابط ظاهر: الزر يحمل معرّف المحلل فقط،
   ورابط wa.me يُبنى لحظة الضغط من سجله هو — فلا يذهب محلل إلى رقم غيره. */
const WA_DEF_MSG = "السلام عليكم، حاب أتواصل معاك بخصوص تحليل لقطات فريقي / أدائي.";
const waNum = a => { let n = String((a && a.wa) || "").replace(/\D/g, ""); if(n.startsWith("00")) n = n.slice(2); return /^\d{8,15}$/.test(n) ? n : ""; };
const waIcon = () => safe(()=> typeof WA_SVG!=="undefined" ? WA_SVG : "") || "";
function contactHTML(a){
  if(!waNum(a)) return "";
  return `<section class="an-ct" aria-label="التواصل مع المحلل">
    <div class="an-ct-tx"><h3>تبي تحلل لقطاتك أو تطور أداء فريقك؟</h3>
      <p>تواصل مع المحلل مباشرة وابدأ رحلتك في تحليل الأداء والتطوير الفني.</p></div>
    <a class="an-ct-b" href="#" target="_blank" rel="noopener" data-an-wa="${H(a.id)}"><span class="an-ct-ic" aria-hidden="true">${waIcon()}</span><span>تواصل مع المحلل عبر WhatsApp</span></a>
  </section>`;
}
/* رابط حقيقي (<a target=_blank>) مثل «اقتراحاتكم»: تطبيق iOS يفتح الروابط الخارجية منه، أما window.open من الكود
   فكان لا يفتح شيئاً داخل التطبيق (منصور 2026-12-15). العنوان يُكتب في الرابط لحظة الضغط فقط ثم يُكمل المتصفح الفتح. */
D.addEventListener("click", e=>{
  const b = e.target.closest && e.target.closest("[data-an-wa]"); if(!b) return;
  const a = byId(b.dataset.anWa), n = waNum(a); if(!n){ e.preventDefault(); return; }
  b.href = `https://wa.me/${n}?text=${encodeURIComponent((a.waMsg && String(a.waMsg).trim()) || WA_DEF_MSG)}`;
  setTimeout(()=>{ b.setAttribute("href", "#"); }, 1500);
}, true);

/* ───────────── القائمة ───────────── */
function cardHTML(a){
  const n = videosOf(a.id).length, age = ageOf(a);
  return `<button type="button" class="an-card" data-va-an="${H(a.id)}" aria-label="ملف المحلل: ${H(a.name)}">
    <span class="an-av">${photo(a, "an-img")}</span>
    <span class="an-nm"><b>${H(a.name)}</b>${flag(a, 20)}</span>
    ${age?`<span class="an-age">${H(ageTxt(age))}</span>`:""}
    ${n?`<span class="an-n">${n} ${nAn(n)}</span>`:""}
  </button>`;
}
const skel = () => `<div class="va-skel" aria-hidden="true">${"<div></div>".repeat(2)}</div>`;
function listHTML(){
  /* فريق العمل من لوحة الإدارة (⚙)، وغيرهم من استمارة الانضمام #videos/a/join (analysts-form.js) — منصور 2026-12-15 */
  const L = list(), cta = AN.form && AN.form.ctaHTML ? AN.form.ctaHTML() : "";
  if(!L.length) return LOADED ? `<div class="va-empty"><b>لا يوجد محللون بعد</b></div>${cta}` : skel();
  return `<div class="an-grid">${L.map(cardHTML).join("")}</div>${cta}`;
}

/* ───────────── الملف الشخصي ───────────── */
const items = L => (Array.isArray(L) ? L : []).filter(x=>x && (typeof x==="string" ? x.trim() : (x.t||x.org)));
const when = x => x.year ? String(x.year) : (x.from||x.to) ? [x.from, x.to].filter(Boolean).join(" – ") : "";
/* ترتيب أماكن التدريب (منصور 2026-12-16: «ليش مو مرتبة»): الحالي أولاً، ثم أدوار التحليل، ثم التدريب؛
   وداخل كل مجموعة الأحدث بداية أولاً، والباقي بترتيب الإرسال */
function sortPlaces(L){
  const now = x => x && typeof x==="object" && /حتى الآن|حالياً|حاليا|الآن/.test(String(x.to||""));
  const ana = x => /محلل|تحليل|analys/i.test(typeof x==="string" ? x : (x.t||"")+" "+(x.org||""));
  const rank = x => now(x) ? 0 : ana(x) ? 1 : 2, yr = x => (x && +x.from) || 0;
  return items(L).map((x,i)=>({x,i})).sort((p,q)=> rank(p.x)-rank(q.x) || (rank(p.x)===0 ? ana(q.x)-ana(p.x) : 0) || yr(q.x)-yr(p.x) || p.i-q.i).map(o=>o.x);
}
function tlHTML(title, en, L){
  L = items(L); if(!L.length) return "";
  return `<section class="an-sec"><h3>${H(title)}<small>${H(en)}</small></h3><ol class="an-tl">${L.map(x=>{
    if(typeof x==="string") return `<li><b>${H(x)}</b></li>`;
    const w = when(x);
    return `<li>${w?`<span class="an-yr" dir="ltr">${H(w)}</span>`:""}<b>${H(x.t||x.org)}</b>${x.t&&x.org?`<small>${H(x.org)}</small>`:""}${x.d?`<p>${H(x.d)}</p>`:""}</li>`; }).join("")}</ol></section>`;
}
function tileHTML(v){
  const h = V(), c = h.ctxOf(v);
  return `<article class="an-tile">
    <button type="button" class="va-hit" data-va-play="${H(v.id)}" aria-label="تشغيل: ${H(v.title)}"></button>
    <div class="an-th">${h.thumbHTML(v, c)}
      ${v.dur?`<span class="va-dur" dir="ltr">${h.mmss(v.dur)}</span>`:""}
      <span class="an-pl" aria-hidden="true">${h.PLAY}</span></div>
    <div class="an-tx"><b>${H(v.title)}</b>
      ${c.home?`<span class="an-tm">${h.crestImg(c.home, 16)}<em>${H(c.home)}</em>${c.away?`<i>×</i>${h.crestImg(c.away, 16)}<em>${H(c.away)}</em>`:""}</span>`:""}
      ${c.date?`<small>${H(h.dFmt(c.date))}</small>`:""}</div>
  </article>`;
}
function profileHTML(id){
  const a = byId(id);
  const back = `<button type="button" class="an-back" data-va-an="list"><span aria-hidden="true">›</span>كل المحللين</button>`;
  if(!a) return back + (LOADED ? `<div class="va-empty"><b>المحلل غير موجود</b></div>` : skel());
  return back + recHTML(a);
}
/* ملف محلل من سجله مباشرة — للصفحة العامة ولمعاينة الطلب قبل الاعتماد (preview: بلا تحليلات ولا زر تواصل) */
function recHTML(a, preview){
  const L = preview ? [] : videosOf(a.id), age = ageOf(a);
  const matches = new Set(L.map(v=>v.matchId).filter(Boolean)).size;
  const cv = items(a.cv);
  const secs = [
    cv.length ? `<section class="an-sec"><h3>السيرة الذاتية<small>BIOGRAPHY</small></h3>${cv.map(p=>`<p class="an-p">${H(p)}</p>`).join("")}</section>` : "",
    tlHTML("أماكن التدريب", "TRAINING & CLUBS", sortPlaces(a.places)),
    tlHTML("الدورات والشهادات", "COURSES & CERTIFICATES", [...items(a.courses), ...items(a.certs)])
  ].filter(Boolean);
  return `<section class="an-pro">
    <div class="an-pro-av">${photo(a, "an-img")}</div>
    <div class="an-pro-tx">
      <h2>${H(a.name)}</h2>
      ${a.nameEn?`<span class="an-en" dir="ltr">${H(a.nameEn)}</span>`:""}
      <div class="an-pro-meta">${a.country||a.nat?`<span class="an-nat">${flag(a, 22)}${a.nat?`<b>${H(a.nat)}</b>`:""}</span>`:""}${age?`<span>${H(ageTxt(age))}</span>`:""}${a.role?`<span>${H(a.role)}</span>`:""}${igName(a)?`<a class="an-igl" href="https://www.instagram.com/${H(igName(a))}/" target="_blank" rel="noopener" dir="ltr">@${H(igName(a))}</a>`:""}</div>
      <div class="an-stats"><span><b>${L.length}</b><small>${nAn(L.length)}</small></span><span><b>${matches}</b><small>${nMt(matches)}</small></span></div>
      ${a.bio?`<p class="an-bio">${H(a.bio)}</p>`:""}
    </div></section>
    ${preview ? "" : contactHTML(a)}
    ${secs.length?`<div class="an-secs">${secs.join("")}</div>`:""}
    ${preview ? "" : `<section class="an-vids"><div class="va-sh"><h2>تحليلات المحلل<small>${L.length}</small></h2></div>
      ${L.length ? `<div class="an-ig">${L.map(tileHTML).join("")}</div>` : `<div class="va-empty"><b>لا توجد تحليلات لهذا المحلل بعد</b></div>`}</section>`}`;
}

/* ───────────── الربط مع المشغّل ───────────── */
/* رابط المحلل/المحللين داخل مشغّل الفيديو → ملفه */
function chipHTML(v){
  const ids = of(v), L = ids.map(byId).filter(Boolean);
  /* محلل معتمد من نموذج التسجيل ولم تصل بياناته بعد: مكان مخفي يمتلئ عند وصولها (2026-12-29: اسم حسين التميمي ما كان يطلع للزوار) */
  const wait = !LOADED && L.length < ids.length; if(wait) load();
  if(!L.length) return wait ? `<div class="an-chips" data-an-chips="${H(ids.join(" "))}" hidden></div>` : "";
  return `<div class="an-chips"${wait ? ` data-an-chips="${H(ids.join(" "))}"` : ""}>${L.map(a=>`<button type="button" class="an-chip" data-va-an="${H(a.id)}">
    <span class="an-chip-av">${photo(a, "an-img")}</span><span class="an-chip-tx"><small>المحلل</small><b>${H(a.name)}</b></span>${flag(a, 18)}<span class="go" aria-hidden="true">‹</span></button>`).join("")}</div>`;
}
/* خيارات المحلل في نموذج إدارة الفيديو */
const optionsHTML = sel => `<option value="">— بدون محلل —</option>` + list().map(a=>`<option value="${H(a.id)}"${a.id===sel?" selected":""}>${H(a.name)}</option>`).join("");

/* المسارات: #videos/a (القائمة) · #videos/a/<id> (ملف محلل) */
function viewHTML(r){
  load();
  if(r==="join" && AN.form && AN.form.joinHTML) return AN.form.joinHTML();
  return !r || r==="list" ? listHTML() : profileHTML(r);
}
Object.assign(AN, { waNum, list, byId, of, videosOf, ageOf, listHTML, profileHTML, recHTML, viewHTML, chipHTML, optionsHTML, load, rerender, H, safe,
  title: id => { if(id==="join") return "طلب الانضمام كمحلل"; const a = id && id!=="list" ? byId(id) : null; return a ? a.name : "المحللون"; },
  has: () => list().length > 0, _data: ANALYSTS });
})();
