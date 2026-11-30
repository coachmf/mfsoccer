/* =====================================================================
   دوري الهواة الكويتي — الموسم التاسع 2026/2027 (منصور 2026-10-31)

   «ضيف دوري الهواة مع شعاراتهم و اسامي الانديه و التحرير فقط نتيجة بدون
   تفاصيل و يظهر ترتيب الدوري» — 14 فريقاً، النتائج والترتيب فقط: لا أهداف
   ولا بطاقات ولا لاعبين. منفصل تماماً عن باقي الموقع: وثيقة مستقلة
   seasons/amateur {matches:[{id, round, date, time, home, away, hg, ag}], scorers:[{n, t, g}], updated, updatedBy}
   2026-10-31: جدول الأسابيع 2–9 من ملف الاتحاد — المباراة بلا نتيجة (hg/ag = null) مباراة قادمة بوقتها،
   وتُكتب نتيجتها لاحقاً من الإدارة على الصف نفسه.
   الجدول يُحسب من النتائج لحظة العرض. الإدخال: تبويب «الهواة» في الإدارة.
   نفس بناء div1.js ونفس أصنافه (d1-*) في التنسيق.
   وضع الاختبار: ‏?livetest=1 على localhost — تخزين محلي فقط.
   ===================================================================== */
(function(){
"use strict";
const AM = window.AMATEUR = {};
const DOC_ID = "amateur", NAME = "دوري الهواة الكويتي", SEASON_L = "2026/2027", CACHE_K = "mfamateur_cache", LS_TEST = "mfamateur";
const TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]livetest=1\b/.test(location.search);
const H = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const say = (m, k) => { if(typeof toast==="function") toast(m, k); };

/* الفرق المشاركة بترتيب ملصق الاتحاد، والشعارات مقصوصة منه على قرص أبيض */
const TEAMS = {"هايدو":"haido", "لوسيل":"lusail", "كان":"can", "أطلس":"atlas", "الأزرق 82":"azraq82", "أور كامل":"ourcamel", "فيكتوريز":"victories",
  "القادسية":"qadsia", "هومنتمن":"homenetmen", "C7":"c7", "الكوت":"alkout", "فاموس":"vamos", "النهضة":"alnahda", "الريان":"alrayan"};
const crestSrc = c => TEAMS[c] ? `assets/crests/amateur/${TEAMS[c]}.webp?v=1` : "";
const crest = c => { const s = crestSrc(c); return s ? `<img class="d1-cr am-cr" src="${s}" alt="" width="32" height="32" loading="lazy">` : `<span class="d1-cr d1-cr-x">${H(String(c).slice(0,2))}</span>`; };

/* الترجمة (منصور 2026-10-31: «تاكد انه مترجم») — عربي ← إنجليزي في I18N.DICT، وإنجليزي ← اللغات الأخرى في I18N_PT.
   لا يغيّر مفتاحاً موجوداً. أسماء الفرق تبقى بالإنجليزية في كل اللغات اللاتينية. */
const SEASON_AR = `الموسم التاسع ${SEASON_L} · ${Object.keys(TEAMS).length} فريقاً`;
const EN = {"دوري الهواة الكويتي":"Kuwait Amateur League", "دوري الهواة":"Amateur League", "الهواة":"Amateur", [SEASON_AR]:"Season 9 · 2026/2027 · 14 teams",
  "النتائج":"Results", "الفريق":"Team", "الإحصائيات":"Stats", "الهدافون":"Top scorers", "اللاعب":"Player", "الأهداف":"Goals", "لم يُسجَّل أي هدف بعد.":"No goals yet.", "لم تُسجَّل أي نتيجة بعد.":"No results yet.", "لا نتائج بعد.":"No results yet.", "جارٍ التحميل…":"Loading…", "تعذّر الاتصال، جارٍ إعادة المحاولة…":"Connection failed, retrying…",
  "هايدو":"Haido", "لوسيل":"Lusail", "كان":"CAN", "أطلس":"Atlas", "الأزرق 82":"Al-Azraq 82", "أور كامل":"Our Camel", "فيكتوريز":"Victories",
  "القادسية":"Qadsia", "هومنتمن":"Homenetmen", "الكوت":"Al-Kout", "فاموس":"Vamos", "النهضة":"Al-Nahda", "الريان":"Al-Rayan"};
const OV = {
  BR:{"Loading…":"Carregando…", "Connection failed, retrying…":"Falha na conexão, tentando novamente…", "Stats":"Estatísticas", "Top scorers":"Artilheiros", "Player":"Jogador", "Goals":"Gols", "No goals yet.":"Ainda sem gols.", "Kuwait Amateur League":"Liga Amadora do Kuwait", "Amateur League":"Liga Amadora", "Amateur":"Amadores", "Season 9 · 2026/2027 · 14 teams":"9ª temporada · 2026/2027 · 14 times", "No results yet.":"Ainda sem resultados.", "Results":"Resultados", "Team":"Time"},
  PT:{"Loading…":"A carregar…", "Connection failed, retrying…":"Falha na ligação, a tentar novamente…", "Stats":"Estatísticas", "Top scorers":"Melhores marcadores", "Player":"Jogador", "Goals":"Golos", "No goals yet.":"Ainda sem golos.", "Kuwait Amateur League":"Liga Amadora do Kuwait", "Amateur League":"Liga Amadora", "Amateur":"Amadores", "Season 9 · 2026/2027 · 14 teams":"9.ª época · 2026/2027 · 14 equipas", "No results yet.":"Ainda sem resultados.", "Results":"Resultados", "Team":"Equipa"},
  ES:{"Loading…":"Cargando…", "Connection failed, retrying…":"Error de conexión, reintentando…", "Stats":"Estadísticas", "Top scorers":"Goleadores", "Player":"Jugador", "Goals":"Goles", "No goals yet.":"Aún no hay goles.", "Kuwait Amateur League":"Liga Amateur de Kuwait", "Amateur League":"Liga Amateur", "Amateur":"Amateur", "Season 9 · 2026/2027 · 14 teams":"9.ª temporada · 2026/2027 · 14 equipos", "No results yet.":"Aún no hay resultados.", "Results":"Resultados", "Team":"Equipo"},
  FR:{"Loading…":"Chargement…", "Connection failed, retrying…":"Échec de connexion, nouvelle tentative…", "Stats":"Statistiques", "Top scorers":"Buteurs", "Player":"Joueur", "Goals":"Buts", "No goals yet.":"Aucun but pour le moment.", "Kuwait Amateur League":"Ligue amateur du Koweït", "Amateur League":"Ligue amateur", "Amateur":"Amateurs", "Season 9 · 2026/2027 · 14 teams":"9e saison · 2026/2027 · 14 équipes", "No results yet.":"Aucun résultat pour l'instant.", "Results":"Résultats", "Team":"Équipe"},
  SH:{"Loading…":"Učitavanje…", "Connection failed, retrying…":"Veza nije uspjela, pokušavam ponovo…", "Stats":"Statistika", "Top scorers":"Strijelci", "Player":"Igrač", "Goals":"Golovi", "No goals yet.":"Još nema golova.", "Kuwait Amateur League":"Kuvajtska amaterska liga", "Amateur League":"Amaterska liga", "Amateur":"Amateri", "Season 9 · 2026/2027 · 14 teams":"9. sezona · 2026/2027 · 14 timova", "No results yet.":"Još nema rezultata.", "Results":"Rezultati", "Team":"Tim"}
};
(function addI18n(){
  if(typeof I18N==="undefined" || !I18N.DICT) return;
  for(const k in EN) if(I18N.DICT[k]==null) I18N.DICT[k] = EN[k];
  I18N.EXACT = Object.assign(I18N.EXACT || {}, {"كان":1});
  I18N._keysSorted = null; I18N._cmp = null;
  /* I18N_PT في i18n-data.js، ولا يُحمَّل للعربية إلا عند تبديل اللغة (أداء 2026-11-14) — نضيف فوقه حين يصل */
  const ov = () => { if(typeof I18N_PT!=="undefined") for(const L in OV){ const D = I18N_PT[L] || (I18N_PT[L] = {}); for(const k in OV[L]) if(D[k]==null) D[k] = OV[L][k]; } };
  if(typeof I18N.onData==="function") I18N.onData(ov); else ov();
})();

const num = v => (v===null || v===undefined || v==="") ? null : (Number.isFinite(+v) ? +v : null);
const played = m => num(m.hg)!==null && num(m.ag)!==null;
function normalize(d){
  const out = d && Array.isArray(d.matches) ? clone(d) : {matches:[]};
  out.matches = out.matches.filter(m=>m && m.home && m.away).map(m=>Object.assign({id:uid(), date:"", time:""}, m, {round:+m.round||1, hg:num(m.hg), ag:num(m.ag)}));
  /* الهدافون (منصور 2026-11-07: «حطهم من ضمن احصائيات دوري الهواة… بس شعار النادي») — قائمة يدخلها المدير */
  out.scorers = (d && Array.isArray(d.scorers) ? d.scorers : []).filter(x=>x && String(x.n||"").trim()).map(x=>({n:String(x.n).trim().slice(0,60), t:TEAMS[x.t] ? x.t : "", g:Math.max(1, Math.min(99, +x.g||1))}));
  return out;
}
let DATA = null;
AM.data = () => DATA;
/* حالة التحميل (منصور 2026-11-30: «ليش جذي مافي ولا شي») — قبل وصول البيانات كانت الصفحة تقول «لا مباريات بعد» والجدول أصفار،
   فيظن الزائر أن الدوري فارغ. READY = وصلت نسخة (ذاكرة/لقطة/Firestore)، SLOW = مرّت 8 ث بلا بيانات (الاتصال متعثر). */
let READY = false, SLOW = false;
const waitHTML = () => `<p class="d1-empty am-wait">${SLOW ? "تعذّر الاتصال، جارٍ إعادة المحاولة…" : "جارٍ التحميل…"}</p>`;

/* ───────────── التخزين ───────────── */
const store = {
  watch(cb){
    if(TEST){ const r=()=>{ try{ const s=localStorage.getItem(LS_TEST); cb(s?JSON.parse(s):null); }catch(e){ cb(null); } }; r(); window.addEventListener("storage", e=>{ if(e.key===LS_TEST) r(); }); return; }
    let live = false, last = "";
    const early = d => { if(live || !d || !Array.isArray(d.matches)) return; const u = String(d.updated||""); if(last && u <= last) return; last = u; cb(d); };
    try{ const c = localStorage.getItem(CACHE_K); if(c) early(JSON.parse(c)); }catch(e){}
    if(typeof SNAP!=="undefined" && SNAP && SNAP.get) SNAP.get(DOC_ID).then(early).catch(()=>{});
    /* فتح التطبيق من إشعار أو العودة إليه وقناة onSnapshot متوقفة: لقطة حديثة (مفتاح 15 ث) تُطبَّق إن كانت أحدث من المعروض — يستدعيها freshenSeason */
    (window.MF_FRESH = window.MF_FRESH || []).push(()=>{ if(typeof SNAP==="undefined" || !SNAP || !SNAP.get) return; SNAP.get(DOC_ID, true, true).then(d=>{ if(!d || !Array.isArray(d.matches)) return; const u = String(d.updated||""); if(!u || u <= last) return; last = u; cb(d); }).catch(()=>{}); });
    const go = () => { if(typeof fbDb==="undefined" || !fbDb){ setTimeout(go, 400); return; }
      fbDb.collection("seasons").doc(DOC_ID).onSnapshot(s=>{ /* شبكة متعثرة: Firestore يعطي «غير موجودة» من ذاكرته الفارغة (fromCache) — ليست جواباً، فلا نعتبرها ولا نوقف اللقطات (منصور 2026-11-30 «مافي ولا شي») */ if(!s.exists && s.metadata && s.metadata.fromCache) return; live = true; const d = s.exists ? s.data() : null; /* النسخة نفسها المرسومة من اللقطة: لا إعادة رسم (كانت الرئيسية تُرسم مرة لكل بطولة عند كل فتح — منصور 2026-11-20 «فليكرنق») */ const same = !!(d && d.updated && String(d.updated) === last); if(d && d.updated) last = String(d.updated);
        if(d) try{ localStorage.setItem(CACHE_K, JSON.stringify(d)); }catch(e){}
        if(!same) cb(d); }, ()=>{}); };
    go();
    /* إعادة المحاولة: SNAP.get يحفظ الطلب الفاشل (null) فلا يُعاد وحده، وقناة Firestore قد تتعطل على شبكة ضعيفة —
       لقطة جديدة كل 4 ث ثم تتباعد حتى 20 ث، وفوراً عند عودة الشبكة، إلى أن تصل أي نسخة */
    let tries = 0;
    const retry = () => { if(READY || typeof SNAP==="undefined" || !SNAP || !SNAP.get) return;
      tries++; SNAP.get(DOC_ID, true, true).then(early).catch(()=>{});
      setTimeout(retry, Math.min(20000, 4000 * Math.ceil(tries / 3))); };
    setTimeout(retry, 4000);
    window.addEventListener("online", ()=>{ if(!READY){ tries = 0; retry(); } });
  },
  async save(d){
    const obj = clone(d); obj.updated = new Date().toISOString(); obj.updatedBy = (typeof FBUSER!=="undefined" && FBUSER && FBUSER.email) || "";
    if(TEST){ localStorage.setItem(LS_TEST, JSON.stringify(obj)); return obj; }
    if(typeof fbDb==="undefined" || !fbDb) throw new Error("السحابة غير متاحة");
    await fbDb.collection("seasons").doc(DOC_ID).set(obj); return obj;
  }
};

/* ───────────── الحساب ───────────── */
function table(){
  const T = {}; Object.keys(TEAMS).forEach(c=>T[c] = {c, p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0});
  (DATA.matches||[]).filter(played).forEach(m=>{
    const h = T[m.home] || (T[m.home] = {c:m.home, p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0});
    const a = T[m.away] || (T[m.away] = {c:m.away, p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0});
    const hg = +m.hg, ag = +m.ag;
    h.p++; a.p++; h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
    if(hg>ag){ h.w++; a.l++; h.pts += 3; }
    else if(hg<ag){ a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  });
  return Object.values(T).sort((x,y)=>y.pts-x.pts || (y.gf-y.ga)-(x.gf-x.ga) || y.gf-x.gf || x.c.localeCompare(y.c,"ar"));
}
const AR_DOW = ["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const AR_MON = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const dLbl = s => { if(!s) return ""; const d = new Date(s+"T00:00:00"); return isNaN(d) ? H(s) : `${AR_DOW[d.getDay()]} ${d.getDate()} ${AR_MON[d.getMonth()]}`; };
const rounds = () => [...new Set((DATA.matches||[]).map(m=>m.round))].sort((a,b)=>a-b);
const tLbl = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t||"")); if(!m) return H(t||""); let h = +m[1]; const pm = h>=12; h = h%12 || 12; return `${h}:${m[2]} ${pm?"م":"ص"}`; };
/* النتيجة: scp العام من index.html (كل رقم بجانب فريقه كما في div1.js) — النص «h - a» داخل bdi ltr كان يضع هدف المضيف بجانب الضيف (منصور 2026-11-01: «العكس القادسية فايز») */

/* ───────────── العرض ───────────── */
const VIEW = {tab:"table"};
function tableHTML(){
  const rows = table(), any = rows.some(r=>r.p);
  return `<div class="d1-card">
    <table class="d1-tbl">
      <thead><tr><th>#</th><th class="cl">الفريق</th><th title="لعب">ل</th><th title="فوز">ف</th><th title="تعادل">ت</th><th title="خسارة">خ</th><th class="am-g" title="له">له</th><th class="am-g" title="عليه">عليه</th><th title="الفارق"><bdi dir="ltr">+/-</bdi></th><th class="pt" title="النقاط">ن</th></tr></thead>
      <tbody>${rows.map((r,i)=>{ const gd = r.gf-r.ga;
        return `<tr><td class="rk">${i+1}</td><td class="cl"><span class="d1-tm">${crest(r.c)}<b>${H(r.c)}</b></span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="am-g">${r.gf}</td><td class="am-g">${r.ga}</td><td><bdi dir="ltr">${gd>0?"+":""}${gd}</bdi></td><td class="pt">${r.pts}</td></tr>`; }).join("")}</tbody>
    </table>
    ${any ? "" : `<p class="d1-empty">لم تُسجَّل أي نتيجة بعد.</p>`}
  </div>`;
}
/* الإحصائيات ← الهدافون: الأكثر أهدافاً أولاً، والمتساوون بنفس المركز (1، 1، 3…) — شعار النادي فقط بلا صور */
function statsHTML(){
  const L = (DATA.scorers||[]).map((x,i)=>Object.assign({i}, x)).sort((a,b)=>(b.g-a.g) || (a.i-b.i));
  let rk = 0;
  return `<div class="d1-rh"><h3>الهدافون</h3></div>
  <div class="d1-card">${L.length ? `
    <table class="d1-tbl am-sc">
      <thead><tr><th>#</th><th class="cl">اللاعب</th><th class="pt" title="الأهداف">الأهداف</th></tr></thead>
      <tbody>${L.map((x,i)=>{ if(!i || x.g!==L[i-1].g) rk = i+1;
        return `<tr><td class="rk">${rk}</td><td class="cl"><span class="d1-tm">${crest(x.t)}<b>${H(x.n)}</b></span></td><td class="pt">${x.g}</td></tr>`; }).join("")}</tbody>
    </table>` : `<p class="d1-empty">لم يُسجَّل أي هدف بعد.</p>`}
  </div>`;
}
function matchHTML(m){
  const p = played(m), hw = p && m.hg>m.ag, aw = p && m.ag>m.hg;
  return `<div class="d1-m${p?" done":""}">
    <div class="d1-mt h${hw?" win":""}">${crest(m.home)}<b>${H(m.home)}</b></div>
    <div class="d1-ms">${p ? `<bdi dir="ltr" class="sc">${scp(m.hg,m.ag)}</bdi><small>انتهت</small>` : `<span class="tm">${tLbl(m.time)||"—"}</span><small>لم تبدأ</small>`}</div>
    <div class="d1-mt a${aw?" win":""}"><b>${H(m.away)}</b>${crest(m.away)}</div>
  </div>`;
}
function matchesHTML(){
  return rounds().map(r=>{
    const ms = DATA.matches.filter(m=>m.round===r).sort((a,b)=>String(a.date+a.time).localeCompare(String(b.date+b.time))); if(!ms.length) return "";
    const dates = [...new Set(ms.map(m=>m.date).filter(Boolean))];
    return `<section class="d1-rnd" data-amr="${r}">
      <div class="d1-rh"><h3>الجولة ${r}</h3><span>${[...dates.map(dLbl), "ملعب مشرف"].join(" · ")}</span></div>   <!-- منصور 2026-11-26: الهواة دايماً ملعب مشرف -->
      ${dates.length>1 ? dates.map(d=>`<div class="am-day">${dLbl(d)}</div><div class="d1-card d1-ml">${ms.filter(m=>m.date===d).map(matchHTML).join("")}</div>`).join("")
        : `<div class="d1-card d1-ml">${ms.map(matchHTML).join("")}</div>`}
      ${(()=>{ const inR = new Set(ms.flatMap(m=>[m.home, m.away])), rest = Object.keys(TEAMS).filter(c=>!inR.has(c)); return rest.length ? `<p class="d1-bye">راحة: ${rest.map(H).join("، ")}</p>` : ""; })()}
    </section>`;
  }).join("") || `<p class="d1-empty">لا مباريات بعد.</p>`;
}
function render(){
  const v = document.getElementById("v-amateur"); if(!v) return;
  if(!DATA) DATA = normalize(null);
  const tabs = [["table","الترتيب"],["stats","الإحصائيات"],["matches","المباريات"]];   /* «الإحصائيات» يم الترتيب (منصور 2026-11-07) */
  v.innerHTML = `<div class="d1 am">
    <header class="d1-hero"><h2>${NAME}</h2><p>${SEASON_AR}</p></header>
    <nav class="d1-tabs" role="tablist">${tabs.map(([k,t])=>`<button type="button" role="tab" data-amtab="${k}" aria-selected="${VIEW.tab===k}">${t}</button>`).join("")}</nav>
    <div class="d1-body">${!READY ? waitHTML() : VIEW.tab==="table" ? tableHTML() : VIEW.tab==="stats" ? statsHTML() : matchesHTML()}</div>
  </div>`;
  /* المباريات: يفتح على أول جولة لم تكتمل */
  if(VIEW.tab==="matches" && READY && !VIEW.scrolled){ VIEW.scrolled = true;
    const r = rounds().find(r=>DATA.matches.some(m=>m.round===r && !played(m)));
    const el = r!=null && v.querySelector(`[data-amr="${r}"]`); if(el && r!==rounds()[0]) setTimeout(()=>el.scrollIntoView({block:"start"}), 0); }
}
AM.render = render;
AM.count = () => { if(!DATA) DATA = normalize(null); return DATA.matches.length; };
AM.crestSrc = crestSrc;
AM.tableHTML = () => { if(!DATA) DATA = normalize(null); return READY ? tableHTML() : `<div class="d1-card">${waitHTML()}</div>`; };   /* «الدوري» في الرئيسية (mf-shell، منصور 2026-11-05) */
AM.openMatches = () => { VIEW.tab = "matches"; VIEW.scrolled = false; if(document.querySelector("#v-amateur.on")) render(); else if(typeof go==="function") go("amateur"); };
AM.matchesHTML = () => { if(!DATA) DATA = normalize(null); return READY ? matchesHTML() : waitHTML(); };   /* دائرة «دوري الهواة» في صفحة المباريات (mf-shell) */
function repaint(){ if(document.querySelector("#v-amateur.on")) render(); paintAdmin();
  if(document.querySelector("#v-matches.on") && typeof renderMatches==="function") try{ renderMatches(); }catch(e){}
  if(document.querySelector("#v-home.on") && typeof window.renderHome==="function") try{ (window.renderHomeSoon||window.renderHome)(); }catch(e){} }   /* بطاقتا «المباراة القادمة» و«مباريات اليوم» في الإجمالي (2026-11-05) */   /* «جميع المباريات» ودائرة الهواة تُبنى من بياناته */
document.addEventListener("click", e=>{
  const t = e.target.closest && e.target.closest("[data-amtab]");
  if(t){ VIEW.tab = t.dataset.amtab; VIEW.scrolled = false; render(); }
});

/* ───────────── الإدارة: النتيجة فقط ───────────── */
let ED = null;   /* {matches, dirty} نسخة التحرير */
const canEdit = () => TEST || (typeof isAdmin!=="undefined" && !!isAdmin);
const teamOpts = sel => `<option value="">— اختر —</option>` + Object.keys(TEAMS).map(c=>`<option${c===sel?" selected":""}>${H(c)}</option>`).join("");
function adminHTML(){
  if(!ED) ED = {matches:clone((DATA||normalize(null)).matches), scorers:clone((DATA||normalize(null)).scorers||[]), dirty:false};
  const rs = [...new Set(ED.matches.map(m=>m.round))].sort((a,b)=>a-b);
  const row = m => `<div class="d1a-row" data-id="${H(m.id)}">
      <span class="t h">${H(m.home)}</span>
      <input class="sc" type="number" inputmode="numeric" min="0" max="40" data-amf="hg" value="${m.hg==null?"":m.hg}" aria-label="أهداف ${H(m.home)}">
      <span class="x">-</span>
      <input class="sc" type="number" inputmode="numeric" min="0" max="40" data-amf="ag" value="${m.ag==null?"":m.ag}" aria-label="أهداف ${H(m.away)}">
      <span class="t a">${H(m.away)}</span>
      <div class="meta">${m.date?`<span>${dLbl(m.date)}${m.time?` · ${tLbl(m.time)}`:""}</span>`:""}<button type="button" class="dl" data-ama="rm">حذف</button></div>
    </div>`;
  const last = rs[rs.length-1] || 1;
  return `<div id="amAdmin"><h2 class="sec">دوري الهواة</h2>
    <p class="hint">اكتب نتيجة المباراة في صفها ثم «حفظ». مباراة جديدة: الجولة والفريقان (والنتيجة إن لُعبت) ثم «إضافة». الترتيب يُحسب تلقائياً.</p>
    <div class="card pad d1a">
      <div class="d1a-add am-add"><h4>إضافة نتيجة</h4>
        <div class="d1a-addf">
          <label>الجولة<input type="number" min="1" max="40" id="amR" value="${last}"></label>
          <label>التاريخ<input type="date" id="amD"></label>
          <label>الوقت<input type="time" id="amT"></label>
          <label>المضيف<select id="amH">${teamOpts("")}</select></label>
          <label>الضيف<select id="amA">${teamOpts("")}</select></label>
          <label>أهداف المضيف<input type="number" inputmode="numeric" min="0" max="40" id="amHG"></label>
          <label>أهداف الضيف<input type="number" inputmode="numeric" min="0" max="40" id="amAG"></label>
        </div>
        <button type="button" class="btn" data-ama="add">+ إضافة</button>
      </div>
      ${rs.slice().reverse().map((r,i)=>`<details class="rndbox"${i===0?" open":""}><summary><b>الجولة ${r}</b><span class="rc">${ED.matches.filter(m=>m.round===r).length} مباريات</span></summary>
        <div class="d1a-list">${ED.matches.filter(m=>m.round===r).map(row).join("")}</div></details>`).join("")}
      <div class="d1a-add am-scd"><h4>الهدافون</h4>
        <p class="hint">لاعب في كل سطر: عدد الأهداف ثم الاسم ثم «-» ثم الفريق (بالعربي أو الإنجليزي). بلا رقم = هدف واحد.</p>
        <textarea id="amSc" rows="8" dir="rtl" style="width:100%" placeholder="2 راشد العويهان - أور كامل">${H(scText(ED.scorers))}</textarea>
      </div>
      <div class="d1a-save"><button type="button" class="btn" data-ama="save"${ED.dirty?"":" disabled"}>حفظ</button><span>${ED.dirty ? "تعديلات غير محفوظة" : "كل شيء محفوظ"}</span></div>
    </div></div>`;
}
/* نص الهدافين في التحرير ↔ قائمة: «2 الاسم - الفريق» (الفريق بالعربي أو كما في قائمة الاتحاد بالإنجليزي) */
const TEAM_EN = {"OUR CAMEL":"أور كامل","OURCAMEL":"أور كامل","VICTORIES":"فيكتوريز","QADSIA":"القادسية","HAIDO":"هايدو","ALAZRAQ":"الأزرق 82","AL AZRAQ":"الأزرق 82","ALAZRAQ82":"الأزرق 82",
  "ALRAYAN":"الريان","AL RAYAN":"الريان","CAN":"كان","C.A.N":"كان","C7":"C7","ALNAHDA":"النهضة","AL NAHDA":"النهضة","ALKOUT":"الكوت","AL KOUT":"الكوت","VAMOS":"فاموس","ATLAS":"أطلس",
  "LUSIL":"لوسيل","LUSAIL":"لوسيل","HOMENETMEN":"هومنتمن"};
const scText = L => (L||[]).map(x=>`${x.g>1?x.g+" ":""}${x.n} - ${x.t}`).join("\n");
function scParse(txt){
  const out = [], bad = [];
  String(txt||"").split(/\n+/).map(l=>l.trim()).filter(Boolean).forEach(l=>{
    const m = /^(?:(\d{1,2})\s+)?(.+?)\s*[-–—]\s*(.+)$/.exec(l); if(!m){ bad.push(l); return; }
    const raw = m[3].trim(), t = TEAMS[raw] ? raw : TEAM_EN[raw.toUpperCase().replace(/\s+/g," ")] || TEAM_EN[raw.toUpperCase().replace(/\s+/g,"")] || "";
    if(!t){ bad.push(l); return; }
    out.push({n:m[2].trim(), t, g:m[1] ? +m[1] : 1});
  });
  return {out, bad};
}
function paintAdmin(){
  const box = document.getElementById("amAdmin"); if(!box) return;
  if(ED && !ED.dirty) ED = null;
  const t = document.createElement("div"); t.innerHTML = adminHTML(); box.replaceWith(t.firstElementChild);
}
function paintAdminKeep(){ const box = document.getElementById("amAdmin"); if(!box) return; const t = document.createElement("div"); t.innerHTML = adminHTML(); box.replaceWith(t.firstElementChild); }
function setDirty(){ if(!ED) return; ED.dirty = true; const s = document.querySelector("#amAdmin .d1a-save"); if(s){ s.querySelector("button").disabled = false; s.querySelector("span").textContent = "تعديلات غير محفوظة"; } }
document.addEventListener("input", e=>{
  const f = e.target.closest && e.target.closest("#amAdmin [data-amf]"); if(!f || !ED) return;
  const id = f.closest("[data-id]").dataset.id, m = ED.matches.find(x=>x.id===id); if(!m) return;
  m[f.dataset.amf] = num(f.value); setDirty();
});
document.addEventListener("click", async e=>{
  const b = e.target.closest && e.target.closest("#amAdmin [data-ama]"); if(!b || !ED) return;
  const a = b.dataset.ama;
  if(a==="rm"){ const id = b.closest("[data-id]").dataset.id, m = ED.matches.find(x=>x.id===id);
    if(!m || !confirm(`حذف ${m.home} × ${m.away}؟`)) return;
    ED.matches = ED.matches.filter(x=>x.id!==id); ED.dirty = true; paintAdminKeep(); return; }
  if(a==="add"){
    const g = id => document.getElementById(id);
    const home = g("amH").value, away = g("amA").value, round = +g("amR").value || 1, hg = num(g("amHG").value), ag = num(g("amAG").value);
    if(!home || !away || home===away){ say("اختر فريقين مختلفين", "err"); return; }
    if((hg===null) !== (ag===null)){ say("اكتب النتيجة في الخانتين أو اتركهما فارغتين لمباراة قادمة", "err"); return; }
    if(ED.matches.some(x=>x.round===round && [x.home,x.away].some(t=>t===home || t===away))){ say("أحد الفريقين له مباراة في نفس الجولة", "err"); return; }
    ED.matches.push({id:uid(), round, date:g("amD").value, time:g("amT").value, home, away, hg, ag});
    ED.dirty = true; paintAdminKeep(); return; }
  if(a==="save"){
    const bad = ED.matches.find(m=>(num(m.hg)===null) !== (num(m.ag)===null));   /* خانة واحدة فقط = نتيجة ناقصة؛ الفارغتان = مباراة قادمة */
    if(bad){ say(`أكمل نتيجة ${bad.home} × ${bad.away}`, "err"); return; }
    b.disabled = true;
    const sc = scParse((document.getElementById("amSc")||{}).value||""); if(sc.bad.length){ say("سطر هدافين غير مفهوم: "+sc.bad[0], "err"); b.disabled = false; return; }
    try{ const next = normalize({matches:ED.matches, scorers:sc.out}); await store.save(next); DATA = next; ED = null; say("حُفظ دوري الهواة", "ok"); }
    catch(x){ console.error(x); say("تعذّر الحفظ: "+(x.code||x.message), "err"); b.disabled = false; return; }
    repaint(); }
});
function injectAdmin(){
  const v = document.getElementById("v-admin"); if(!v || document.getElementById("amAdmin") || !canEdit()) return;
  if(!document.getElementById("matchAdmin")) return;
  const w = document.createElement("div"); w.innerHTML = adminHTML(); v.appendChild(w.firstElementChild);
}

/* ───────────── ربط الموقع ───────────── */
function hookSite(){
  const nav = document.querySelector("nav.tabs");
  if(nav && !nav.querySelector('[data-v="amateur"]')){
    const b = document.createElement("button"); b.setAttribute("role","tab"); b.dataset.v = "amateur"; b.setAttribute("aria-selected","false");
    b.innerHTML = `<svg class="ic" aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h12M4 18h8"/></svg><span>الهواة</span>`;
    const g = nav.querySelector('[data-v="div1"]') || nav.querySelector('[data-v="analysis"]');
    if(g) g.after(b); else nav.appendChild(b);
    b.addEventListener("click", ()=>{ if(typeof go==="function") go("amateur"); });
  }
  if(!document.getElementById("v-amateur")){ const s = document.createElement("section"); s.className = "view"; s.id = "v-amateur";
    const a = document.getElementById("v-div1") || document.getElementById("v-analysis"); (a?a.parentNode:document.querySelector("main")||document.body).insertBefore(s, a?a.nextSibling:null); }
  if(typeof RENDER==="object" && RENDER) RENDER.amateur = render;
}
function hookAdmin(){
  ["renderAdmin","renderEditorAdmin"].forEach(n=>{ const f = window[n]; if(typeof f!=="function" || f.__amadm) return;
    const w = function(){ const r = f.apply(this, arguments);
      try{ injectAdmin(); if(window.ADMIN_TABS){ const v = document.getElementById("v-admin"); if(v && v.querySelector(".adm-tabs")){ v.querySelector(".adm-tabs").remove(); v.querySelectorAll(".adm-panel").forEach(p=>{ while(p.firstChild) v.insertBefore(p.firstChild, p); p.remove(); }); ADMIN_TABS.organize(); } } }catch(e){ console.error(e); }
      return r; };
    w.__amadm = true; Object.keys(f).forEach(k=>{ try{ w[k] = f[k]; }catch(e){} });
    try{ window[n] = w; }catch(e){} try{ if(n==="renderAdmin") renderAdmin = w; else renderEditorAdmin = w; }catch(e){}
  });
  if(typeof RENDER==="object" && RENDER) RENDER.admin = window.renderAdmin;
}
function boot(){
  if(!DATA) DATA = normalize(null);
  hookSite(); hookAdmin();
  setTimeout(()=>{ if(!READY){ SLOW = true; if(document.querySelector("#v-amateur.on")) render(); } }, 8000);
  store.watch(d=>{ READY = true; SLOW = false; DATA = normalize(d); repaint(); });
}
/* بعد div1.js (يُحمَّل بعده) حتى يلتفّ على دالة الإدارة الملفوفة أصلاً */
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", ()=>setTimeout(boot, 0)); else setTimeout(boot, 0);
})();
