/* =====================================================================
   المحللون — Analysts (منصور 2026-12-11)

   تبويب ثانٍ داخل «تحليل الفيديو»: بطاقات المحللين (3 في الصف) وملف شخصي لكل محلل
   (الصورة، الاسم، الجنسية، العمر، النبذة، السيرة، أماكن التدريب، الدورات، الشهادات،
   الخبرات) ثم شبكة تحليلاته بأسلوب إنستغرام (3 في الصف).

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
     cv:["فقرة", "فقرة"],                   السيرة الذاتية
     places:[{t:"", org:"", from:"", to:""}],  أماكن التدريب/العمل
     courses:[{t:"", org:"", year:""}],
     certs:[{t:"", org:"", year:""}],
     exp:[{t:"", org:"", year:""}] }       الخبرات والمشاركات الفنية
   ===================================================================== */
(function(){
"use strict";
const ANALYSTS = [
  /* تُضاف بيانات المحللين هنا عند وصولها من منصور */
];

const D = document;
const AN = window.VA_AN = {};
const safe = f => { try{ return f(); }catch(e){ return undefined; } };
const H = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const V = () => (window.VIDEOS && window.VIDEOS._h) || null;

/* ترجمة الواجهة — الأسماء والسير تبقى كما كُتبت */
try{ if(typeof I18N!=="undefined" && I18N.DICT){ const T = {
  "المحللون":"Analysts", "التحليلات":"Analysis", "كل المحللين":"All analysts", "المحلل":"Analyst", "تحليلات المحلل":"Analyst's videos",
  "السيرة الذاتية":"Biography", "أماكن التدريب":"Training & clubs", "الدورات التدريبية":"Courses", "الشهادات والمؤهلات":"Certificates",
  "الخبرات والمشاركات":"Experience", "تحليل":"analysis", "مباراة":"match", "مباريات":"matches", "سنة":"years",
  "لا توجد تحليلات لهذا المحلل بعد":"No analysis by this analyst yet", "المحلل غير موجود":"Analyst not found", "ملف المحلل":"Analyst profile" };
  for(const k in T) if(I18N.DICT[k]==null) I18N.DICT[k]=T[k]; } }catch(e){}

/* ───────────── البيانات ───────────── */
const list = () => ANALYSTS.filter(a=>a && a.id && a.name);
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
const ageTxt = n => n ? `${n} سنة` : "";
const flag = (a, w) => a.country ? `<img class="an-flag" src="https://flagcdn.com/w80/${H(String(a.country).toLowerCase())}.png" alt="${H(a.nat||"")}" width="${w||20}" height="${Math.round((w||20)*.72)}" loading="lazy" decoding="async">` : "";
const initials = n => (String(n||"").trim()[0] || "");   /* بلا صورة: الحرف الأول فقط إلى أن تصل صورته */
const photo = (a, cls) => a.photo ? `<img class="${cls}" src="${H(a.photo)}" alt="${H(a.name)}" loading="lazy" decoding="async">`
  : `<span class="${cls} an-ph0" aria-hidden="true">${H(initials(a.name))}</span>`;

/* ───────────── القائمة ───────────── */
function cardHTML(a){
  const n = videosOf(a.id).length, age = ageOf(a);
  return `<button type="button" class="an-card" data-va-an="${H(a.id)}" aria-label="ملف المحلل: ${H(a.name)}">
    <span class="an-av">${photo(a, "an-img")}</span>
    <span class="an-nm"><b>${H(a.name)}</b>${flag(a, 20)}</span>
    ${age?`<span class="an-age">${H(ageTxt(age))}</span>`:""}
    ${n?`<span class="an-n">${n} ${n>10||n<3?"تحليل":"تحليلات"}</span>`:""}
  </button>`;
}
function listHTML(){
  const L = list();
  if(!L.length) return `<div class="va-empty"><b>لا يوجد محللون بعد</b></div>`;
  return `<div class="an-grid">${L.map(cardHTML).join("")}</div>`;
}

/* ───────────── الملف الشخصي ───────────── */
const items = L => (Array.isArray(L) ? L : []).filter(x=>x && (typeof x==="string" ? x.trim() : (x.t||x.org)));
const when = x => x.year ? String(x.year) : (x.from||x.to) ? [x.from, x.to].filter(Boolean).join(" – ") : "";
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
  if(!a) return back + `<div class="va-empty"><b>المحلل غير موجود</b></div>`;
  const L = videosOf(a.id), age = ageOf(a);
  const matches = new Set(L.map(v=>v.matchId).filter(Boolean)).size;
  const cv = items(a.cv);
  const secs = [
    cv.length ? `<section class="an-sec"><h3>السيرة الذاتية<small>BIOGRAPHY</small></h3>${cv.map(p=>`<p class="an-p">${H(p)}</p>`).join("")}</section>` : "",
    tlHTML("أماكن التدريب", "TRAINING & CLUBS", a.places),
    tlHTML("الدورات التدريبية", "COURSES", a.courses),
    tlHTML("الشهادات والمؤهلات", "CERTIFICATES", a.certs),
    tlHTML("الخبرات والمشاركات", "EXPERIENCE", a.exp)
  ].filter(Boolean);
  return back + `<section class="an-pro">
    <div class="an-pro-av">${photo(a, "an-img")}</div>
    <div class="an-pro-tx">
      <h2>${H(a.name)}</h2>
      ${a.nameEn?`<span class="an-en" dir="ltr">${H(a.nameEn)}</span>`:""}
      <div class="an-pro-meta">${a.country||a.nat?`<span class="an-nat">${flag(a, 22)}${a.nat?`<b>${H(a.nat)}</b>`:""}</span>`:""}${age?`<span>${H(ageTxt(age))}</span>`:""}${a.role?`<span>${H(a.role)}</span>`:""}</div>
      <div class="an-stats"><span><b>${L.length}</b><small>${L.length>10||L.length<3?"تحليل":"تحليلات"}</small></span><span><b>${matches}</b><small>${matches>10||matches<3?"مباراة":"مباريات"}</small></span></div>
      ${a.bio?`<p class="an-bio">${H(a.bio)}</p>`:""}
    </div></section>
    ${secs.length?`<div class="an-secs">${secs.join("")}</div>`:""}
    <section class="an-vids"><div class="va-sh"><h2>تحليلات المحلل<small>${L.length}</small></h2></div>
      ${L.length ? `<div class="an-ig">${L.map(tileHTML).join("")}</div>` : `<div class="va-empty"><b>لا توجد تحليلات لهذا المحلل بعد</b></div>`}</section>`;
}

/* ───────────── الربط مع المشغّل ───────────── */
/* رابط المحلل/المحللين داخل مشغّل الفيديو → ملفه */
function chipHTML(v){
  const L = of(v).map(byId).filter(Boolean); if(!L.length) return "";
  return `<div class="an-chips">${L.map(a=>`<button type="button" class="an-chip" data-va-an="${H(a.id)}">
    <span class="an-chip-av">${photo(a, "an-img")}</span><span class="an-chip-tx"><small>المحلل</small><b>${H(a.name)}</b></span>${flag(a, 18)}<span class="go" aria-hidden="true">‹</span></button>`).join("")}</div>`;
}
/* خيارات المحلل في نموذج إدارة الفيديو */
const optionsHTML = sel => `<option value="">— بدون محلل —</option>` + list().map(a=>`<option value="${H(a.id)}"${a.id===sel?" selected":""}>${H(a.name)}</option>`).join("");

Object.assign(AN, { list, byId, of, videosOf, ageOf, listHTML, profileHTML, chipHTML, optionsHTML,
  title: id => { const a = id && id!=="list" ? byId(id) : null; return a ? a.name : "المحللون"; },
  has: () => list().length > 0, _data: ANALYSTS });
})();
