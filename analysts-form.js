/* =====================================================================
   تسجيل المحللين — نموذج يعبّيه المحلل بنفسه + مراجعة الإدارة (فهد الفيلكاوي 2026-12-12:
   «خلها مثل استمارة تسجيل المحلل يعبيها وتنرفع بعد مراجعة»)

   مكانان:
     1) لوحة الإدارة (⚙) ← تبويب «المحللون» ← «ملف المحلل»: لكل عضو في فريق العمل بحسابه (منصور 2026-12-12).
        وتحته «طلبات المحللين» للمالك و«مدير» فقط (نفس صلاحية الأخبار isNewsStaff).
     2) استمارة عامة #videos/a/join (منصور 2026-12-15: «حتى الي مو معانا بفريق العمل يقدر يقدم طلب استماره …
        يحط شهادته كصوره و صورته و معلوماته و احنا نقبل او نرفض»): بلا حساب — دخول مجهول عند الإرسال فقط،
        صور الشهادات (1–3) إلزامية وواتساب إلزامي. صور الشهادات تبقى في الطلب للإدارة فقط ولا تُنشر.
     الطلب في analystReq/{uid}؛ يرجع المتقدّم لنفس الرابط من نفس الجهاز ليرى حالته أو يعدّله.

   الدورة: المحلل يرسل → status "pending" → المدير يعاين الملف كما سيظهر ثم «اعتماد ونشر»
   (يكتب analysts/{id} العامة ويصير الطلب "approved" مع pubId) أو «رفض» مع سبب.
   أي تعديل لاحق من المحلل يرجع الطلب "pending" والملف المنشور يبقى كما هو حتى يُعتمد التعديل.
   «إخفاء من الموقع» يحذف analysts/{id} ويصير الطلب "removed".
   القواعد: firestore.rules ← analystReq / analysts (تحتاج نشراً من Firebase console).
   ===================================================================== */
(function(){
"use strict";
const AN = window.VA_AN; if(!AN) return;
const D = document, H = AN.H, safe = AN.safe;

/* ترجمة الواجهة */
try{ if(typeof I18N!=="undefined" && I18N.DICT){ const T = {
  "استمارة تسجيل محلل":"Analyst registration form", "البيانات الأساسية":"Basic details", "الاسم بالعربي":"Name (Arabic)", "الاسم بالإنجليزي":"Name (English)",
  "الصورة الشخصية":"Profile photo", "الجنسية":"Nationality", "تاريخ الميلاد":"Date of birth", "المسمّى":"Title", "نبذة قصيرة":"Short bio",
  "السيرة الذاتية":"Biography", "أماكن التدريب":"Training & clubs", "الدورات والشهادات":"Courses & certificates", "التواصل":"Contact",
  "رقم واتساب":"WhatsApp number", "إرسال للمراجعة":"Submit for review", "حفظ التعديل وإرساله":"Save and resubmit", "قيد المراجعة":"Under review",
  "منشور":"Published", "مرفوض":"Rejected", "مخفي":"Hidden", "تعديل بياناتي":"Edit my details", "عرض ملفي":"View my profile",
  "اعتماد ونشر":"Approve & publish", "رفض":"Reject", "حذف الطلب":"Delete request", "إخفاء من الموقع":"Hide from site", "معاينة":"Preview",
  "إضافة مكان":"Add place", "إضافة دورة أو شهادة":"Add course or certificate", "حذف":"Remove", "اختيار صورة":"Choose photo", "تغيير الصورة":"Change photo" };
  for(const k in T) if(I18N.DICT[k]==null) I18N.DICT[k]=T[k]; } }catch(e){}

const COUNTRIES = [["kw","الكويت"],["sa","السعودية"],["bh","البحرين"],["qa","قطر"],["ae","الإمارات"],["om","عُمان"],["eg","مصر"],["jo","الأردن"],
  ["lb","لبنان"],["sy","سوريا"],["iq","العراق"],["ps","فلسطين"],["ye","اليمن"],["sd","السودان"],["ly","ليبيا"],["tn","تونس"],["dz","الجزائر"],["ma","المغرب"],
  ["es","إسبانيا"],["pt","البرتغال"],["br","البرازيل"],["gb","بريطانيا"],["fr","فرنسا"],["it","إيطاليا"],["de","ألمانيا"],["us","الولايات المتحدة"]];
const natOf = c => (COUNTRIES.find(x=>x[0]===c) || [,""])[1];
const ST_T = {pending:"قيد المراجعة", approved:"منشور", rejected:"مرفوض", removed:"مخفي"};
const LIM = {name:80, nameEn:80, role:60, bio:300, cv:2500, rows:15, cell:120};

/* ───────────── الصلاحيات و Firebase ───────────── */
/* منصور 2026-12-12: «مو أي أحد يسجل كمحلل، بس اللي مسجلين كمحرر، ومن الإعدادات (⚙) يقدرون يضيفون».
   isEditorAny = أي عضو في فريق العمل (المالك، «مدير»، أو محرر «المباريات فقط») ← يعبّي ملفه.
   isStaff = المالك أو «مدير» ← يراجع ويعتمد (نفس صلاحية الأخبار). */
const isEditorAny = () => !!window.__AF_TEST || (typeof isAdmin!=="undefined" && !!isAdmin);
const isStaff = () => { if(window.__AF_TEST) return window.__AF_TEST!=="editor";
  const mo = typeof window.MF_MATCHES_ONLY==="function" && window.MF_MATCHES_ONLY();
  return isEditorAny() && !mo; };
const dbReady = () => new Promise((res, rej)=>{ let n = 0; const t = () => (typeof fbDb!=="undefined" && fbDb) ? res(fbDb) : (++n > 60 ? rej(new Error("تعذّر الاتصال بالخادم")) : setTimeout(t, 250)); t(); });
const curUser = () => safe(()=> typeof fbAuth!=="undefined" && fbAuth && fbAuth.currentUser) || null;
/* الاستمارة العامة: أي زائر — حسابه الحالي إن وُجد (مشجّع)، وإلا دخول مجهول عند الإرسال فقط */
const isJoin = () => /^#videos\/a\/join\b/.test(location.hash) && !D.getElementById("anAdmin");
async function ensureUser(){
  await dbReady();
  const u = curUser(); if(u) return u;
  if(isEditorAny()) throw new Error("سجّل دخولك بحساب المحرر");
  const c = await fbAuth.signInAnonymously(); return c.user;
}
const errMsg = e => { const c = e && e.code || "";
  if(/permission-denied/.test(c)) return "لا توجد صلاحية للحفظ" + (isStaff() ? " — تأكد أن قواعد analystReq/analysts منشورة في Firebase" : "");
  if(/unavailable|network/.test(c)) return "تعذّر الاتصال، حاول مرة ثانية";
  if(/operation-not-allowed|admin-restricted/.test(c)) return "تسجيل الدخول المجهول غير مفعّل في Firebase";
  return (e && e.message) || "حدث خطأ غير متوقع"; };
const say = (m, k) => { if(typeof toast==="function") safe(()=>toast(m, k)); };

/* ───────────── حالة النموذج ───────────── */
const blankRow = k => k==="places" ? {org:"", t:"", from:"", to:""} : {t:"", org:"", year:""};
const blank = () => ({name:"", nameEn:"", photo:"", country:"kw", born:"", role:"محلل أداء", bio:"", cv:"", wa:"",
  places:[blankRow("places")], courses:[blankRow("courses")], certImgs:[], ok:false});
const CERT_MAX = 3;
const ME = {uid:"", req:null, loaded:false, loading:false, err:"", edit:false, busy:false, msg:"", draft:blank()};

function fromReq(r){
  const d = blank();
  ["name","nameEn","photo","country","born","role","bio","wa"].forEach(k=>{ if(r[k]!=null) d[k] = String(r[k]); });
  d.cv = (r.cv||[]).join("\n\n");
  d.places = (r.places||[]).length ? r.places.map(x=>Object.assign(blankRow("places"), x)) : [blankRow("places")];
  d.courses = (r.courses||[]).length ? r.courses.map(x=>Object.assign(blankRow("courses"), x)) : [blankRow("courses")];
  d.certImgs = (r.certImgs||[]).slice(0, CERT_MAX);
  d.ok = true; return d;
}
async function loadMine(){
  const u = curUser(); if(!u){ ME.loaded = true; return; }
  if(ME.loading || (ME.loaded && ME.uid===u.uid)) return;
  ME.loading = true; ME.uid = u.uid;
  try{ const db = await dbReady(); const s = await db.collection("analystReq").doc(u.uid).get();
    const got = s.exists ? s.data() : null;
    if(got || !ME.req) ME.req = got;   /* لا يمحو طلباً أُرسل للتو أثناء هذه القراءة */
    if(ME.req && !ME.edit && !ME.busy) ME.draft = fromReq(ME.req); }
  catch(e){ console.warn("analystReq", e); }
  finally{ ME.loading = false; ME.loaded = true; paint(); }
}

/* ───────────── النموذج ───────────── */
const fld = (label, inner, hint, req) => `<label class="anf-f"><span class="anf-l">${H(label)}${req?`<i class="anf-req" aria-hidden="true">*</i>`:""}</span>${inner}${hint?`<small class="anf-h">${H(hint)}</small>`:""}</label>`;
const inp = (k, v, attrs) => `<input class="anf-i" data-af="${k}" value="${H(v)}" ${attrs||""}>`;
function rowsHTML(k){
  const L = ME.draft[k];
  return `<div class="anf-rows">${L.map((x,i)=>`<div class="anf-row">
    ${k==="places"
      ? `<div class="anf-g2">${fld("النادي / الجهة", `<input class="anf-i" data-af-r="${k}.${i}.org" value="${H(x.org)}" maxlength="${LIM.cell}" placeholder="مثال: نادي الكويت">`)}
         ${fld("المنصب", `<input class="anf-i" data-af-r="${k}.${i}.t" value="${H(x.t)}" maxlength="${LIM.cell}" placeholder="مثال: محلل أداء الفريق الأول">`)}</div>
         <div class="anf-g2 anf-yrs">${fld("من سنة", `<input class="anf-i" data-af-r="${k}.${i}.from" value="${H(x.from)}" inputmode="numeric" maxlength="4" dir="ltr" placeholder="2023">`)}
         ${fld("إلى سنة", `<input class="anf-i" data-af-r="${k}.${i}.to" value="${H(x.to)}" maxlength="10" dir="auto" placeholder="2024 أو الآن">`)}</div>`
      : `<div class="anf-g2">${fld("اسم الدورة أو الشهادة", `<input class="anf-i" data-af-r="${k}.${i}.t" value="${H(x.t)}" maxlength="${LIM.cell}" placeholder="مثال: رخصة تحليل الأداء">`)}
         ${fld("الجهة المانحة", `<input class="anf-i" data-af-r="${k}.${i}.org" value="${H(x.org)}" maxlength="${LIM.cell}" placeholder="مثال: الاتحاد الآسيوي">`)}</div>
         <div class="anf-g2 anf-yrs">${fld("السنة", `<input class="anf-i" data-af-r="${k}.${i}.year" value="${H(x.year)}" inputmode="numeric" maxlength="4" dir="ltr" placeholder="2024">`)}</div>`}
    ${L.length>1?`<button type="button" class="anf-x" data-af-del="${k}.${i}">حذف</button>`:""}
  </div>`).join("")}</div>
  ${L.length<LIM.rows?`<button type="button" class="anf-add" data-af-add="${k}">${k==="places"?"إضافة مكان":"إضافة دورة أو شهادة"}</button>`:""}`;
}
function formHTML(){
  const d = ME.draft, again = !!ME.req;
  return `<form class="anf" novalidate data-af-form>
    <section class="anf-sec"><h3>البيانات الأساسية<small>BASIC DETAILS</small></h3>
      <div class="anf-ph">
        <span class="anf-ph-av">${d.photo?`<img src="${H(d.photo)}" alt="">`:`<span aria-hidden="true">${H((d.name||"").trim()[0]||"")}</span>`}</span>
        <div class="anf-ph-tx"><b>الصورة الشخصية<i class="anf-req" aria-hidden="true">*</i></b><small>صورة واضحة للوجه، تُقصّ مربعة تلقائياً</small>
          <label class="anf-btn2">${d.photo?"تغيير الصورة":"اختيار صورة"}<input type="file" accept="image/jpeg,image/png,image/webp" data-af-photo hidden></label></div>
      </div>
      <div class="anf-g2">${fld("الاسم بالعربي", inp("name", d.name, `maxlength="${LIM.name}" autocomplete="name" required`), "", true)}
        ${fld("الاسم بالإنجليزي", inp("nameEn", d.nameEn, `maxlength="${LIM.nameEn}" dir="ltr" placeholder="Full name"`))}</div>
      <div class="anf-g2">${fld("الجنسية", `<select class="anf-i" data-af="country">${COUNTRIES.map(([c,n])=>`<option value="${c}"${c===d.country?" selected":""}>${H(n)}</option>`).join("")}</select>`, "", true)}
        ${fld("تاريخ الميلاد", inp("born", d.born, `type="date" dir="ltr" max="${new Date().getFullYear()-14}-12-31" min="1950-01-01"`), "يُعرض العمر فقط")}</div>
      ${fld("المسمّى", inp("role", d.role, `maxlength="${LIM.role}" placeholder="مثال: محلل أداء"`))}
      ${fld("نبذة قصيرة", `<textarea class="anf-i" data-af="bio" rows="3" maxlength="${LIM.bio}" placeholder="سطرين عنك وعن عملك في التحليل">${H(d.bio)}</textarea>`, `حتى ${LIM.bio} حرف`)}
    </section>
    <section class="anf-sec"><h3>السيرة الذاتية<small>BIOGRAPHY</small></h3>
      ${fld("السيرة", `<textarea class="anf-i" data-af="cv" rows="6" maxlength="${LIM.cv}" placeholder="خبرتك ومسيرتك — اترك سطراً فارغاً بين كل فقرة">${H(d.cv)}</textarea>`)}
    </section>
    <section class="anf-sec"><h3>أماكن التدريب<small>TRAINING &amp; CLUBS</small></h3>${rowsHTML("places")}</section>
    <section class="anf-sec"><h3>الدورات والشهادات<small>COURSES &amp; CERTIFICATES</small></h3>${rowsHTML("courses")}</section>
    <section class="anf-sec"><h3>صور الشهادات${isJoin()?`<i class="anf-req" aria-hidden="true">*</i>`:""}<small>CERTIFICATE PHOTOS</small></h3>
      <p class="anf-intro">صورة واضحة لكل شهادة (حتى ${CERT_MAX}). تراها الإدارة فقط للتحقق، ولا تُنشر في ملفك.</p>
      <div class="anf-certs">${(d.certImgs||[]).map((c,i)=>`<figure class="anf-cert"><img src="${H(c)}" alt="شهادة ${i+1}"><button type="button" class="anf-x" data-af-cdel="${i}">حذف</button></figure>`).join("")}
        ${(d.certImgs||[]).length<CERT_MAX?`<label class="anf-cert anf-cert-add"><span>إضافة صورة شهادة</span><input type="file" accept="image/jpeg,image/png,image/webp" data-af-cert hidden></label>`:""}</div>
    </section>
    <section class="anf-sec"><h3>التواصل<small>CONTACT</small></h3>
      ${fld("رقم واتساب", inp("wa", d.wa, `type="tel" inputmode="tel" dir="ltr" maxlength="20" placeholder="965XXXXXXXX"`), isJoin() ? "مع رمز الدولة — للتواصل معك بخصوص طلبك. لا يُكتب الرقم في الصفحة" : "مع رمز الدولة. لا يُكتب الرقم في الصفحة — يظهر زر «تواصل مع المحلل» فقط", isJoin())}
    </section>
    <label class="anf-ok"><input type="checkbox" data-af="ok"${d.ok?" checked":""}><span>أوافق على عرض هذه البيانات في ملفي العام على MF Soccer بعد مراجعة الإدارة.</span></label>
    ${ME.msg?`<p class="anf-err" role="alert">${H(ME.msg)}</p>`:""}
    <div class="anf-act">
      <button type="submit" class="an-btn"${ME.busy?" disabled":""}>${ME.busy?"جارٍ الإرسال…":again?"حفظ التعديل وإرساله":"إرسال للمراجعة"}</button>
      ${again?`<button type="button" class="anf-btn2" data-af-cancel>إلغاء</button>`:""}
    </div>
  </form>`;
}
function statusHTML(){
  const r = ME.req, s = r.status || "pending";
  const txt = s==="pending" ? "وصل طلبك، وسيظهر ملفك في قائمة المحللين بعد مراجعة الإدارة."
    : s==="approved" ? "ملفك منشور في قائمة المحللين. أي تعديل ترسله يُراجع قبل أن يظهر."
    : s==="rejected" ? "لم يُعتمد الطلب. عدّل بياناتك وأرسلها مرة ثانية."
    : "ملفك مخفي من الموقع حالياً.";
  return `<section class="anf-st anf-st-${H(s)}">
    <span class="anf-pill">${H(ST_T[s]||s)}</span>
    <h3>${H(r.name||"")}</h3><p>${H(txt)}</p>
    ${s==="rejected" && r.note ? `<p class="anf-note"><b>ملاحظة الإدارة:</b> ${H(r.note)}</p>` : ""}
    <div class="anf-act">
      <button type="button" class="an-btn" data-af-edit>تعديل بياناتي</button>
      ${s==="approved" && r.pubId ? `<a class="anf-btn2" href="#videos/a/${encodeURIComponent(r.pubId)}" data-va-an="${H(r.pubId)}">عرض ملفي</a>` : ""}
    </div>
  </section>`;
}
/* ملفي كمحلل — داخل لوحة الإدارة (⚙) لكل أعضاء فريق العمل */
function myHTML(){
  if(curUser() && (!ME.loaded || ME.uid!==curUser().uid)) loadMine();
  const head = `<p class="anf-intro">عبّئ بياناتك، وبعد مراجعة الإدارة يظهر ملفك في قائمة المحللين وتُربط به تحليلاتك.</p>`;
  if(ME.loading) return head + `<div class="va-skel" aria-hidden="true"><div></div></div>`;
  return (ME.req && !ME.edit ? "" : head) + (ME.req && !ME.edit ? statusHTML() : formHTML());
}
/* الاستمارة العامة — #videos/a/join داخل «تحليل الفيديو ← المحللون» */
function joinHTML(){
  if(curUser() && (!ME.loaded || ME.uid!==curUser().uid)) loadMine();
  const back = `<button type="button" class="an-back" data-va-an="list"><span aria-hidden="true">›</span>كل المحللين</button>`;
  const head = `<header class="anf-hd"><h2>طلب الانضمام كمحلل</h2><p>عبّئ بياناتك وأرفق صور شهاداتك. بعد مراجعة الإدارة يظهر ملفك في قائمة المحللين، وسنتواصل معك على واتساب.</p></header>`;
  if(ME.loading) return back + head + `<div class="va-skel" aria-hidden="true"><div></div></div>`;
  return back + head + (ME.req && !ME.edit ? statusHTML() : formHTML());
}
/* دعوة الانضمام في قائمة المحللين */
const ctaHTML = () => `<a class="anf-cta" href="#videos/a/join" data-va-an="join"><span><b>أنت محلل أداء؟</b><small>قدّم طلب انضمام مع شهاداتك، ويظهر ملفك هنا بعد مراجعة الإدارة.</small></span><em>انضم كمحلل</em></a>`;

/* ───────────── الصورة: قصّ مربع من الوسط ‏600px ───────────── */
async function squarePhoto(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type||"")) throw new Error("الملف ليس صورة (JPG / PNG / WebP)");
  if(file.size > 20*1024*1024) throw new Error("الصورة أكبر من 20 ميغابايت");
  let src; try{ src = await createImageBitmap(file, {imageOrientation:"from-image"}); }
  catch(e){ src = await new Promise((res, rej)=>{ const u = URL.createObjectURL(file), im = new Image(); im.onload = ()=>{ URL.revokeObjectURL(u); res(im); }; im.onerror = ()=>rej(new Error("صيغة الصورة غير مدعومة")); im.src = u; }); }
  const W = src.width, Hh = src.height, s = Math.min(W, Hh), sx = (W-s)/2, sy = Math.max(0, (Hh-s)*0.3);   /* أعلى قليلاً من الوسط: الوجه */
  const c = D.createElement("canvas"), g = c.getContext("2d");
  const webp = c.toDataURL && (()=>{ const t = D.createElement("canvas"); t.width = t.height = 2; return t.toDataURL("image/webp").startsWith("data:image/webp"); })();
  const type = webp ? "image/webp" : "image/jpeg";
  let n = 600, q = .85, d = "";
  for(let i=0; i<8; i++){ c.width = c.height = n; g.fillStyle = "#0B1736"; g.fillRect(0,0,n,n); g.drawImage(src, sx, sy, s, s, 0, 0, n, n);
    d = c.toDataURL(type, q); if(d.length < 240000) break; if(q > .6) q -= .08; else n = Math.round(n*.85); }
  if(src.close) src.close();
  return d;
}
/* صورة شهادة: بلا قصّ، الضلع الأطول ‏1400px، JPEG حتى ~200KB (حجم الطلب كله تحت حد Firestore 1MB) */
async function certPhoto(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type||"")) throw new Error("الملف ليس صورة (JPG / PNG / WebP)");
  if(file.size > 25*1024*1024) throw new Error("الصورة أكبر من 25 ميغابايت");
  let src; try{ src = await createImageBitmap(file, {imageOrientation:"from-image"}); }
  catch(e){ src = await new Promise((res, rej)=>{ const u = URL.createObjectURL(file), im = new Image(); im.onload = ()=>{ URL.revokeObjectURL(u); res(im); }; im.onerror = ()=>rej(new Error("صيغة الصورة غير مدعومة")); im.src = u; }); }
  const c = D.createElement("canvas"), g = c.getContext("2d");
  let L = 1400, q = .8, d = "";
  for(let i=0; i<10; i++){ const k = Math.min(1, L/Math.max(src.width, src.height)); c.width = Math.round(src.width*k); c.height = Math.round(src.height*k);
    g.fillStyle = "#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(src, 0, 0, c.width, c.height);
    d = c.toDataURL("image/jpeg", q); if(d.length < 210000) break; if(q > .55) q -= .08; else L = Math.round(L*.85); }
  if(src.close) src.close();
  return d;
}

/* ───────────── الإرسال ───────────── */
const clip = (v, n) => String(v==null?"":v).trim().slice(0, n);
const yr = v => { const m = String(v||"").trim(); return /^\d{4}$/.test(m) ? m : clip(m, 10); };
function build(){
  const d = ME.draft, wa = String(d.wa||"").replace(/\D/g, "").replace(/^00/, "");
  const doc = {
    name: clip(d.name, LIM.name), nameEn: clip(d.nameEn, LIM.nameEn), photo: d.photo || "",
    country: d.country || "", nat: natOf(d.country), born: /^\d{4}-\d{2}-\d{2}$/.test(d.born) ? d.born : "",
    role: clip(d.role, LIM.role), bio: clip(d.bio, LIM.bio), wa,
    cv: String(d.cv||"").slice(0, LIM.cv).split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean),
    places: d.places.map(x=>({org:clip(x.org, LIM.cell), t:clip(x.t, LIM.cell), from:yr(x.from), to:yr(x.to)})).filter(x=>x.org||x.t).slice(0, LIM.rows),
    courses: d.courses.map(x=>({t:clip(x.t, LIM.cell), org:clip(x.org, LIM.cell), year:yr(x.year)})).filter(x=>x.t||x.org).slice(0, LIM.rows),
    certImgs: (d.certImgs||[]).filter(c=>/^data:image\//.test(c)).slice(0, CERT_MAX), src: isJoin() ? "public" : "team",
    status: "pending", at: new Date().toISOString()
  };
  let err = "";
  if(doc.name.length < 2) err = "اكتب اسمك بالعربي";
  else if(!doc.photo) err = "أضف صورتك الشخصية";
  else if(!doc.country) err = "اختر الجنسية";
  else if(isJoin() && !doc.certImgs.length) err = "أرفق صورة شهادة واحدة على الأقل";
  else if(isJoin() && !wa) err = "اكتب رقم واتساب للتواصل معك";
  else if(wa && !/^\d{8,15}$/.test(wa)) err = "رقم واتساب غير صحيح — اكتبه مع رمز الدولة (مثال 965XXXXXXXX)";
  else if(JSON.stringify(doc).length > 950000) err = "حجم الصور كبير — احذف صورة شهادة";
  else if(!d.ok) err = "وافق على عرض البيانات في ملفك العام";
  return {doc, err};
}
async function submit(){
  const {doc, err} = build();
  if(err){ ME.msg = err; paint(); safe(()=>D.querySelector(".anf-err").scrollIntoView({block:"center"})); return; }
  ME.busy = true; ME.msg = ""; paint();
  try{
    const u = await ensureUser(), db = await dbReady();
    if(ME.req && ME.req.pubId) doc.pubId = ME.req.pubId;
    if(ME.req && ME.req.first) doc.first = ME.req.first; else doc.first = doc.at;
    await db.collection("analystReq").doc(u.uid).set(doc);
    ME.uid = u.uid; ME.req = doc; ME.edit = false; ME.loaded = true;
    say("وصل طلبك — سيُراجع قريباً", "ok");
    toTop();
  }catch(e){ console.error(e); ME.msg = errMsg(e); }
  finally{ ME.busy = false; paint(); }
}

/* ───────────── مراجعة الإدارة ───────────── */
const RV = {list:null, loading:false, err:"", open:"", busy:""};
async function loadReview(force){
  if(RV.loading || (RV.list && !force)) return; RV.loading = true; RV.err = "";
  try{ const db = await dbReady(); const q = await db.collection("analystReq").get();
    RV.list = q.docs.map(d=>Object.assign({}, d.data(), {uid:d.id}));
    const o = {pending:0, approved:1, rejected:2, removed:3};
    RV.list.sort((a,b)=>(o[a.status]??9)-(o[b.status]??9) || String(b.at||"").localeCompare(String(a.at||""))); }
  catch(e){ console.error(e); RV.err = errMsg(e); RV.list = RV.list || []; }
  finally{ RV.loading = false; paint(); }
}
const pendingN = () => (RV.list||[]).filter(r=>(r.status||"pending")==="pending").length;
const dShort = s => { const t = new Date(s); return isNaN(t) ? "" : t.toLocaleDateString("ar-KW-u-nu-latn", {day:"numeric", month:"short", year:"numeric"}); };
/* طلبات المحللين — للمالك و«مدير» فقط، تحت «ملفي» في نفس التبويب */
function reviewHTML(){
  if(!isStaff()) return "";
  const n = pendingN();
  const head = `<header class="anf-sub"><h3>طلبات المحللين${n?`<span class="anf-dot">${n} بانتظار المراجعة</span>`:""}</h3>
    <button type="button" class="anf-btn2" data-af-reload>تحديث</button></header>`;
  if(!RV.list){ loadReview(); return head + `<div class="va-skel" aria-hidden="true"><div></div></div>`; }
  if(RV.err) return head + `<p class="anf-err" role="alert">${H(RV.err)}</p>`;
  if(!RV.list.length) return head + `<p class="anf-intro">لا توجد طلبات بعد.</p>`;
  return head + `<div class="anf-rv">${RV.list.map(r=>{
    const s = r.status || "pending", open = RV.open===r.uid, busy = RV.busy===r.uid;
    const rec = Object.assign({}, r, {id: r.pubId || "preview"});
    return `<article class="anf-rq${open?" open":""}">
      <button type="button" class="anf-rq-h" data-af-open="${H(r.uid)}" aria-expanded="${open}">
        <span class="anf-rq-av">${r.photo?`<img src="${H(r.photo)}" alt="">`:""}</span>
        <span class="anf-rq-tx"><b>${H(r.name||"—")}</b><small>${H(r.nat||"")}${r.at?` · ${H(dShort(r.at))}`:""}${r.wa?` · <bdi dir="ltr">+${H(r.wa)}</bdi>`:""}</small></span>
        <span class="anf-pill anf-pill-${H(s)}">${H(ST_T[s]||s)}</span></button>
      ${open ? `<div class="anf-rq-b">
        <p class="anf-src">${r.src==="public" ? "من استمارة الانضمام العامة" : "من فريق العمل"}${r.wa?` · واتساب <a href="https://wa.me/${H(r.wa)}" target="_blank" rel="noopener" dir="ltr">+${H(r.wa)}</a>`:""}</p>
        ${(r.certImgs||[]).length ? `<div class="anf-sub"><h3>صور الشهادات<small>للإدارة فقط</small></h3></div><div class="anf-certs">${r.certImgs.map((c,i)=>`<button type="button" class="anf-cert" data-af-zoom="${H(r.uid)}.${i}" aria-label="تكبير الشهادة ${i+1}"><img src="${H(c)}" alt=""></button>`).join("")}</div>` : (r.src==="public" ? `<p class="anf-note">لم تُرفق صور شهادات.</p>` : "")}
        <div class="anf-pv">${AN.recHTML(rec, true)}</div>
        ${s==="rejected" && r.note ? `<p class="anf-note"><b>سبب الرفض:</b> ${H(r.note)}</p>` : ""}
        <div class="anf-act">
          ${s!=="approved" ? `<button type="button" class="an-btn" data-af-ok="${H(r.uid)}"${busy?" disabled":""}>اعتماد ونشر</button>` : ""}
          ${s==="pending" ? `<button type="button" class="anf-btn2" data-af-no="${H(r.uid)}"${busy?" disabled":""}>رفض</button>` : ""}
          ${s==="approved" && r.pubId ? `<a class="anf-btn2" href="#videos/a/${encodeURIComponent(r.pubId)}" data-va-an="${H(r.pubId)}">عرض الملف المنشور</a><button type="button" class="anf-btn2" data-af-hide="${H(r.uid)}"${busy?" disabled":""}>إخفاء من الموقع</button>` : ""}
          <button type="button" class="anf-btn2 anf-danger" data-af-rm="${H(r.uid)}"${busy?" disabled":""}>حذف الطلب</button>
        </div></div>` : ""}
    </article>`; }).join("")}</div>`;
}
const slug = s => String(s||"").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40);
const PUB_KEYS = ["name","nameEn","photo","country","nat","born","role","bio","wa","cv","places","courses"];
async function approve(r){
  const db = await dbReady();
  let id = r.pubId;
  if(!id){ const base = slug(r.nameEn) || ("analyst-" + r.uid.slice(0, 6).toLowerCase()); id = base;
    for(let i=2; i<50; i++){ const s = await db.collection("analysts").doc(id).get(); if(!s.exists || s.data().uid===r.uid) break; id = base + "-" + i; } }
  const pub = {uid:r.uid, approvedAt:new Date().toISOString()}; PUB_KEYS.forEach(k=>{ if(r[k]!=null) pub[k] = r[k]; });
  await db.collection("analysts").doc(id).set(pub);
  await db.collection("analystReq").doc(r.uid).update({status:"approved", pubId:id, note:"", reviewedAt:pub.approvedAt, by:safe(()=>curUser().uid)||""});
  return id;
}
async function act(kind, uid){
  const r = (RV.list||[]).find(x=>x.uid===uid); if(!r) return;
  let note = "";
  if(kind==="no"){ note = prompt("سبب الرفض (يظهر للمحلل):", ""); if(note===null) return; }
  if(kind==="hide" && !confirm(`إخفاء ملف «${r.name}» من قائمة المحللين؟ يبقى الطلب ويمكن اعتماده لاحقاً.`)) return;
  if(kind==="rm" && !confirm(`حذف طلب «${r.name}» نهائياً؟${r.pubId && r.status==="approved" ? " الملف المنشور يُحذف أيضاً." : ""}`)) return;
  RV.busy = uid; paint();
  try{
    const db = await dbReady(), ref = db.collection("analystReq").doc(uid), now = new Date().toISOString(), by = safe(()=>curUser().uid)||"";
    if(kind==="ok"){ await approve(r); say("اعتُمد ونُشر الملف", "ok"); }
    else if(kind==="no"){ await ref.update({status:"rejected", note:String(note).trim().slice(0, 300), reviewedAt:now, by}); say("رُفض الطلب", "ok"); }
    else if(kind==="hide"){ if(r.pubId) await db.collection("analysts").doc(r.pubId).delete(); await ref.update({status:"removed", reviewedAt:now, by}); say("أُخفي الملف من الموقع", "ok"); }
    else if(kind==="rm"){ if(r.pubId && r.status==="approved") await db.collection("analysts").doc(r.pubId).delete(); await ref.delete(); say("حُذف الطلب", "ok"); }
    await AN.load(true);
  }catch(e){ console.error(e); alert(errMsg(e)); }
  finally{ RV.busy = ""; await loadReview(true); }
}

/* ───────────── الأحداث ───────────── */
D.addEventListener("input", e=>{
  const t = e.target; if(!t.closest || !t.closest("[data-af-form]")) return;
  if(t.dataset.af){ ME.draft[t.dataset.af] = t.type==="checkbox" ? t.checked : t.value; return; }
  if(t.dataset.afR){ const [k, i, f] = t.dataset.afR.split("."); if(ME.draft[k] && ME.draft[k][+i]) ME.draft[k][+i][f] = t.value; }
});
D.addEventListener("change", async e=>{
  const t = e.target;
  if(t.dataset && t.dataset.af==="ok"){ ME.draft.ok = t.checked; if(t.checked && ME.msg){ ME.msg = ""; const er = D.querySelector(".anf-err"); if(er) er.remove(); } return; }
  if(t.dataset && t.dataset.af==="country"){ ME.draft.country = t.value; return; }
  if(t.hasAttribute && t.hasAttribute("data-af-cert") && t.files && t.files[0]){
    try{ const c = await certPhoto(t.files[0]); ME.draft.certImgs = (ME.draft.certImgs||[]).concat(c).slice(0, CERT_MAX); ME.msg = ""; }
    catch(err){ ME.msg = err.message || "تعذّرت قراءة الصورة"; }
    paint(); return; }
  if(!t.hasAttribute || !t.hasAttribute("data-af-photo") || !t.files || !t.files[0]) return;
  try{ ME.draft.photo = await squarePhoto(t.files[0]); ME.msg = ""; }
  catch(err){ ME.msg = err.message || "تعذّرت قراءة الصورة"; }
  paint();
});
D.addEventListener("submit", e=>{ if(e.target.matches && e.target.matches("[data-af-form]")){ e.preventDefault(); if(!ME.busy) submit(); } });
D.addEventListener("click", e=>{
  const lb = e.target.closest && e.target.closest(".anf-lb"); if(lb){ lb.remove(); return; }
  const t = e.target.closest && e.target.closest("[data-af-add],[data-af-del],[data-af-edit],[data-af-cancel],[data-af-open],[data-af-ok],[data-af-no],[data-af-hide],[data-af-rm],[data-af-copy],[data-af-reload],[data-af-cdel],[data-af-zoom]");
  if(!t) return;
  const ds = t.dataset;
  if(ds.afCdel!=null){ ME.draft.certImgs.splice(+ds.afCdel, 1); paint(); return; }
  if(ds.afZoom){ const [uid, i] = ds.afZoom.split("."), r = (RV.list||[]).find(x=>x.uid===uid), src = r && (r.certImgs||[])[+i]; if(!src) return;
    const o = D.createElement("div"); o.className = "anf-lb"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "صورة الشهادة");
    o.innerHTML = `<img src="${H(src)}" alt=""><span>اضغط للإغلاق</span>`; D.body.appendChild(o); return; }
  if(ds.afAdd){ ME.draft[ds.afAdd].push(blankRow(ds.afAdd)); paint(); return; }
  if(ds.afDel){ const [k, i] = ds.afDel.split("."); ME.draft[k].splice(+i, 1); paint(); return; }
  if(t.hasAttribute("data-af-edit")){ ME.edit = true; ME.draft = fromReq(ME.req); ME.msg = ""; paint(); toTop(); return; }
  if(t.hasAttribute("data-af-cancel")){ ME.edit = false; ME.msg = ""; paint(); return; }
  if(ds.afOpen){ RV.open = RV.open===ds.afOpen ? "" : ds.afOpen; paint(); return; }
  if(ds.afOk) return void act("ok", ds.afOk);
  if(ds.afNo) return void act("no", ds.afNo);
  if(ds.afHide) return void act("hide", ds.afHide);
  if(ds.afRm) return void act("rm", ds.afRm);
  if(t.hasAttribute("data-af-reload")){ loadReview(true); return; }
});

/* ───────────── لوحة الإدارة (⚙): تبويب «المحللون» ─────────────
   قسم عنوانه «ملف المحلل» يُضاف بعد رسم لوحة الإدارة (renderAdmin / renderEditorAdmin)،
   وadmin-tabs.js يضعه في تبويب «المحللون» — ظاهر لكل فريق العمل بما فيهم محرر «المباريات فقط». */
const adminHTML = () => `<div id="anAdmin" class="anf-adm"><h2 class="sec">ملف المحلل</h2>${myHTML()}${reviewHTML()}</div>`;
function paint(){
  const box = D.getElementById("anAdmin");
  if(box){ const t = D.createElement("div"); t.innerHTML = adminHTML(); box.replaceWith(t.firstElementChild); }
  AN.rerender();
}
const toTop = () => { const b = D.getElementById("anAdmin"); window.scrollTo({top: b ? b.getBoundingClientRect().top + scrollY - 80 : 0, behavior:"instant"}); };
function injectAdmin(){
  const v = D.getElementById("v-admin"); if(!v || D.getElementById("anAdmin") || !isEditorAny()) return;
  if(!v.querySelector("h2.sec") || v.querySelector("#loginBtn")) return;   /* شاشة الدخول */
  const w = D.createElement("div"); w.innerHTML = adminHTML(); v.appendChild(w.firstElementChild);
  /* أعد بناء التبويبات ليدخل القسم في «المحللون» (نفس طريقة الأخبار والفيديو) */
  if(window.ADMIN_TABS && v.querySelector(".adm-tabs") && !D.getElementById("anAdmin").closest(".adm-panel")){
    v.querySelector(".adm-tabs").remove(); v.querySelectorAll(".adm-panel").forEach(p=>{ while(p.firstChild) v.insertBefore(p.firstChild, p); p.remove(); });
    ADMIN_TABS.organize(); }
}
function hookAdmin(){
  ["renderAdmin","renderEditorAdmin"].forEach(n=>{ const f = window[n]; if(typeof f!=="function" || f.__anadm) return;
    const w = function(){ const r = f.apply(this, arguments); setTimeout(()=>safe(injectAdmin), 0); return r; };
    Object.keys(f).forEach(k=>{ try{ w[k] = f[k]; }catch(e){} }); w.__anadm = true;
    try{ window[n] = w; }catch(e){} try{ if(n==="renderAdmin") renderAdmin = w; else renderEditorAdmin = w; }catch(e){}
  });
  if(typeof RENDER==="object" && RENDER) RENDER.admin = window.renderAdmin;
  if(D.querySelector("#v-admin.on")) safe(injectAdmin);
}
/* بعد video.js وadmin-tabs.js (اللي يلفّون نفس الدوال) */
if(D.readyState==="loading") D.addEventListener("DOMContentLoaded", ()=>setTimeout(hookAdmin, 30)); else setTimeout(hookAdmin, 30);

/* تغيّر المستخدم (دخول/خروج) → حالة الطلب من جديد */
(function watch(){ if(typeof fbAuth!=="undefined" && fbAuth){ fbAuth.onAuthStateChanged(u=>{ const id = (u && u.uid) || ""; if((id===ME.uid && ME.loaded) || ME.busy) return;   /* الدخول المجهول أثناء الإرسال لا يمسح الاستمارة */ ME.uid = ""; ME.loaded = false; ME.req = null; ME.edit = false; ME.msg = ""; ME.draft = blank(); RV.list = null; RV.open = ""; paint(); }); } else setTimeout(watch, 400); })();

AN.form = {isStaff, isEditorAny, adminHTML, injectAdmin, joinHTML, ctaHTML, _ME:ME, _RV:RV};
})();
