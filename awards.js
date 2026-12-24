/* =====================================================================
   جوائز أساطير الكويت — جوائز الموسم وتصويت الجمهور (2026-12-24)
   كل جائزة باسم أسطورة كويتية. القائمة الأولية تُبنى تلقائياً من أرقام الدوري
   بعد ختام القسم الأول (الجولة 11)، يعتمدها فريق العمل وينشرها، ثم يصوّت الجمهور.
   صوت الجمهور جزء من الحسم فقط (النسبة مكتوبة على كل جائزة) — الباقي للجنة
   الخبراء والأرقام وكباتن ومدربي الأندية، ويُحسب خارج الموقع.

   البيانات:
     awards/<موسم>               ← {pub, open, lists:{best:[{n,c}],…, goal:[{id,p,c,m,r}]}, at, by}  يكتبها الطاقم
     awardvotes/<موسم>_<uid>     ← {uid, name, sid, picks:{best:"الاسم|النادي",…, goal:"<id>"}, ts}  صوت المشجع
     /api/votes/awards/<موسم>    ← فرز الأصوات من CDN (votes.js) بلا uid
   كل الأرقام تُحسب من وثيقة الموسم الموجودة (الدوري فقط) — لا يُكتب في وثيقة الموسم شيء.
   ===================================================================== */
(function(){
"use strict";
const SID = "2026-2027", HALF = 11, LEAGUE = "الدوري", SEASON_START = "2026-08-25";
const H = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $id = id => document.getElementById(id);
const safe = (f, d) => { try{ return f(); }catch(e){ console.error("[awards]", e); return d; } };
const key = x => x.n + "|" + x.c;

/* الجوائز — fan = نسبة الجمهور في الحسم النهائي، vote = يصوّت عليها الجمهور هنا */
const AW = [
  {k:"best", t:"أفضل 3 لاعبين",   n:"جائزة سعد الحوطي",        pz:"الكرة الذهبية · الفضية · البرونزية", fan:20, vote:1, size:8,
   d:"مفتوحة للمحليين والمحترفين. الترشيح بمتوسط التقييم، مع شرط 50% من دقائق فريقه."},
  {k:"loc",  t:"أفضل لاعب محلي",  n:"جائزة فتحي كميل",          pz:"أفضل لاعب كويتي", fan:20, vote:1, size:5,
   d:"للاعبين الكويتيين، بمتوسط التقييم والمساهمة في الأهداف."},
  {k:"pro",  t:"أفضل لاعب محترف", n:"جائزة روجيريو",            pz:"أفضل محترف أجنبي", fan:20, vote:1, size:5,
   d:"للمحترفين الأجانب، بمتوسط التقييم والمساهمة في الأهداف."},
  {k:"gs",   t:"أفضل هداف",       n:"حذاء جاسم يعقوب الذهبي",   pz:"الحذاء الذهبي", fan:0, vote:0, size:10,
   d:"رقمية بحتة: الأكثر أهدافاً، وعند التساوي الأقل دقائق ثم الأكثر صناعة."},
  {k:"goal", t:"أفضل هدف",        n:"جائزة عبدالله البلوشي",    pz:"هدف الموسم", fan:50, vote:1, size:22,
   d:"المرشحون أهداف الجولة المعتمدة في تشكيلة الجمهور. الحسم: اللجنة 50% والجمهور 50%."},
  {k:"gk",   t:"أفضل حارس",       n:"قفاز أحمد الطرابلسي",      pz:"القفاز الذهبي", fan:15, vote:1, size:5,
   d:"الشباك النظيفة ثم متوسط التقييم، مع شرط 50% من دقائق فريقه."},
  {k:"co",   t:"أفضل مدرب",       n:"جائزة صالح زكريا",          pz:"أفضل مدرب", fan:15, vote:1, size:5,
   d:"مدربو الفرق الأعلى في الترتيب. المدرب المرشّح لا يصوّت في هذه الجائزة."},
  {k:"yg",   t:"أفضل لاعب ناشئ",  n:"جائزة بشار عبدالله",       pz:"النجم الصاعد", fan:20, vote:1, size:5,
   d:"تحت 21 سنة عند انطلاق الموسم، و30% من دقائق فريقه على الأقل."},
  {k:"fp",   t:"اللعب النظيف",    n:"جائزة اللعب النظيف",        pz:"للأندية", fan:0, vote:0, size:12,
   d:"إنذار = 1، طرد بإنذارين = 3، طرد مباشر = 4. الأقل نقاطاً يفوز."}
];
const VOTE_KEYS = AW.filter(a=>a.vote).map(a=>a.k);

const ST = { cfg:null, rows:[], mine:null, picks:{}, tab:"best", loaded:false, busy:false };

/* ───────────── الأرقام (الدوري فقط) ───────────── */
function lastRound(){
  return safe(()=>Math.max(0, ...ALL.matches.filter(m=>compOf(m)===LEAGUE && !isUpcoming(m)).map(m=>+m.round||0)), 0);
}
function ageAtStart(n, c){
  const d = ((window.PLAYER_DOB||{})[c]||{})[n]; if(!d) return null;
  const b = new Date(d+"T00:00:00"), s = new Date(SEASON_START+"T00:00:00");
  let a = s.getFullYear()-b.getFullYear(); if(s < new Date(s.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
}
const isPro = (n, c) => { const x = safe(()=>natOf(n, c), ""); return !!x && x!=="kw"; };

function compute(){
  return withComp(LEAGUE, ()=>{
    const play = {}, rat = {}, sc = {};
    playerPlay().forEach(p=>{ play[key(p)] = p; });
    averageRatings().forEach(r=>{ rat[key(r)] = r; });
    scorers().forEach(s=>{ sc[key(s)] = s; });
    const clubMins = {};
    playedMatches().forEach(m=>[m.home, m.away].forEach(c=>{ clubMins[c] = (clubMins[c]||0) + 90; }));
    const men = Object.values(play).map(p=>{
      const r = rat[key(p)] || {}, s = sc[key(p)] || {};
      return { n:p.n, c:p.c, mins:p.mins, apps:p.apps, cs:p.cs||0, gk:!!p.gk,
        avg:+r.avg||0, g:s.g||0, a:s.a||0, share:clubMins[p.c] ? p.mins/clubMins[p.c] : 0,
        pro:isPro(p.n, p.c), age:ageAtStart(p.n, p.c) };
    });
    const byRating = (a,b) => b.avg-a.avg || (b.g+b.a)-(a.g+a.a) || b.mins-a.mins;
    const field = men.filter(x=>!x.gk && x.avg>0);
    const out = {};
    out.best = field.filter(x=>x.share>=.5).sort(byRating);
    out.loc  = field.filter(x=>x.share>=.5 && !x.pro).sort(byRating);
    out.pro  = field.filter(x=>x.share>=.5 && x.pro).sort(byRating);
    out.yg   = men.filter(x=>x.age!=null && x.age<21 && x.share>=.3 && x.avg>0).sort(byRating);
    out.gk   = men.filter(x=>x.gk && x.share>=.5).sort((a,b)=>b.cs-a.cs || b.avg-a.avg);
    out.gs   = scorers().slice(0, 10).map(s=>({ n:s.n, c:s.c, g:s.g, a:s.a, mins:(play[key(s)]||{}).mins||0 }));
    out.co   = standings().slice(0, 6).map(r=>{ const k = (typeof CLUB_COACH!=="undefined" && CLUB_COACH[r.c]) || {};
      return { n:k.n||"", c:r.c, P:r.P, W:r.W, D:r.D, L:r.L, Pts:r.Pts, nat:k.nat||"" }; }).filter(x=>x.n);
    out.goal = (ALL.tots||[]).filter(t=>(t.comp||LEAGUE)===LEAGUE && t.done && t.goal)
      .sort((a,b)=>a.r-b.r).map(t=>{ const g = roundGoals(t.r, LEAGUE).find(x=>x.id===t.goal); return g ? { id:g.id, n:g.p, c:g.club, m:g.m, r:t.r, v:t.goalV||0 } : null; })
      .filter(Boolean);
    const fp = {}; CLUBS.forEach(c=>{ fp[c] = { c, n:c, y:0, y2:0, r:0, pts:0 }; });
    CARDS.forEach(x=>{ const e = fp[x.club]; if(!e) return;
      if(isYellow(x.type)) e.y++; else if(/ثان/.test(x.type||"")) e.y2++; else if(isRed(x.type)) e.r++; });
    out.fp = Object.values(fp).map(e=>({ ...e, pts:e.y + e.y2*3 + e.r*4 })).sort((a,b)=>a.pts-b.pts || a.r-b.r || a.y2-b.y2);
    return out;
  });
}

/* ───────────── السحابة ───────────── */
async function loadCfg(){
  try{ const d = await fbDb.collection("awards").doc(SID).get(); ST.cfg = d.exists ? (d.data()||{}) : {}; }
  catch(e){ ST.cfg = ST.cfg || {}; }
}
async function loadVotes(bust){
  try{
    const r = await fetch("/api/votes/awards/" + encodeURIComponent(SID) + (bust ? "?t="+Date.now() : ""));
    const d = r.ok ? await r.json() : null; ST.rows = d && Array.isArray(d.rows) ? d.rows : [];
  }catch(e){ ST.rows = ST.rows || []; }
  ST.mine = null;
  if(window.FAN_REF() && fbDb){
    try{ const d = await fbDb.collection("awardvotes").doc(SID+"_"+FAN.uid).get(); if(d.exists) ST.mine = d.data()||null; }catch(e){}
  }
  /* لقطة CDN متأخرة دقيقتين: صوتي من مستندي هو المرجع */
  if(ST.mine){ ST.rows = ST.rows.filter(x=>x.ts!==ST.mine.ts).concat([{ picks:ST.mine.picks, ts:ST.mine.ts }]); ST.picks = { ...(ST.mine.picks||{}) }; }
}
window.FAN_REF = () => (typeof FAN!=="undefined" && FAN) ? FAN : null;

function tally(k){
  const t = {}; let n = 0;
  ST.rows.forEach(b=>{ const v = b && b.picks && b.picks[k]; if(v){ t[v] = (t[v]||0)+1; n++; } });
  return { t, n };
}

async function saveCfg(patch){
  const doc = { ...(ST.cfg||{}), ...patch, at:new Date().toISOString(), by:(typeof FBUSER!=="undefined" && FBUSER && FBUSER.email)||"" };
  try{ await fbDb.collection("awards").doc(SID).set(doc); ST.cfg = doc; return true; }
  catch(e){ toast("تعذّر الحفظ: "+(e.code||e.message||e), "err"); return false; }
}
async function saveVote(){
  const F = window.FAN_REF(); if(!F){ toast("سجّل دخولك أولاً", "err"); return false; }
  if(!(ST.cfg && ST.cfg.open)){ toast("التصويت مغلق", "err"); return false; }
  const picks = {}; VOTE_KEYS.forEach(k=>{ if(ST.picks[k]) picks[k] = String(ST.picks[k]).slice(0, 160); });
  if(!Object.keys(picks).length){ toast("اختر مرشحاً واحداً على الأقل", "err"); return false; }
  const doc = { uid:F.uid, name:String(F.name||"").slice(0, 60), sid:SID, picks, ts:new Date().toISOString() };
  try{ await fbDb.collection("awardvotes").doc(SID+"_"+F.uid).set(doc); ST.mine = doc; return true; }
  catch(e){ toast("تعذّر إرسال صوتك: "+(e.code||e.message||e), "err"); return false; }
}

/* ───────────── القائمة المعروضة ───────────── */
function liveList(a, S){
  const d = dropped(), L = (S[a.k] || []).filter(x=>!d.has(a.k+"#"+candId(a, x)));
  return a.k==="goal" ? L : L.slice(0, a.size);
}
function shownList(a, S){
  const pub = ST.cfg && ST.cfg.lists && ST.cfg.lists[a.k];
  if(!a.vote || !pub) return liveList(a, S);
  const all = S[a.k] || [];
  return pub.map(p=>{ const id = a.k==="goal" ? p.id : key(p);
    return all.find(x=>(a.k==="goal" ? x.id : key(x))===id) || { ...p }; });
}
const candId = (a, x) => a.k==="goal" ? x.id : key(x);

function statLine(a, x){
  const f = v => Number(v||0).toLocaleString("en-US", {maximumFractionDigits:2});
  if(a.k==="gs") return `${f(x.g)} هدف · ${f(x.a)} صناعة · ${f(x.mins)} دقيقة`;
  if(a.k==="gk") return `${f(x.cs)} شباك نظيفة · تقييم ${f(x.avg)} · ${f(x.apps)} مباراة`;
  if(a.k==="co") return `${H(x.c)} · ${f(x.Pts)} نقطة من ${f(x.P)} مباراة (${f(x.W)} فوز)`;
  if(a.k==="goal") return `الجولة ${f(x.r)} · الدقيقة ${f(x.m)}`;
  if(a.k==="fp") return `${f(x.y)} إنذار · ${f(x.y2)} طرد بإنذارين · ${f(x.r)} طرد مباشر`;
  return `تقييم ${f(x.avg)} · ${f(x.g)} هدف · ${f(x.a)} صناعة · ${f(x.mins)} دقيقة${x.age!=null && a.k==="yg" ? " · "+x.age+" سنة" : ""}`;
}
function bigNum(a, x){
  if(a.k==="gs") return x.g;
  if(a.k==="gk") return x.cs;
  if(a.k==="co") return x.Pts;
  if(a.k==="fp") return x.pts;
  if(a.k==="goal") return "";
  return Number(x.avg||0).toFixed(2);
}

/* ───────────── الرسم ───────────── */
function headHTML(lr){
  const pub = ST.cfg && ST.cfg.pub, open = ST.cfg && ST.cfg.open;
  const state = !pub ? `القائمة الأولية تُعلن بعد ختام القسم الأول (الجولة ${HALF}) — الأرقام الحالية حتى الجولة ${lr}.`
    : open ? `القائمة الأولية معتمدة والتصويت مفتوح. الأرقام تتحدّث حتى نهاية الدوري.` : `القائمة الأولية معتمدة. التصويت مغلق حالياً.`;
  return `<div class="aw-hero">
    <div class="aw-brand">MF SOCCER · دوري زين 2026/27</div>
    <h2 class="aw-title">جوائز أساطير الكويت</h2>
    <p class="aw-sub">${H(state)}</p>
  </div>`;
}
function tabsHTML(){
  return `<div class="aw-tabs" role="tablist" aria-label="الجوائز">${AW.map(a=>
    `<button type="button" role="tab" class="aw-tab" data-aw="${a.k}" aria-selected="${a.k===ST.tab}">${H(a.t)}<small>${H(a.n)}</small></button>`).join("")}</div>`;
}
function awardHTML(a, S){
  const L = shownList(a, S), T = tally(a.k), pub = ST.cfg && ST.cfg.pub, open = ST.cfg && ST.cfg.open && pub;
  const canVote = a.vote && open, mine = ST.picks[a.k] || "";
  const medal = i => a.k==="best" && i<3 ? ["الذهبية","الفضية","البرونزية"][i] : "";
  const rows = L.length ? L.map((x, i)=>{
    const id = candId(a, x), v = T.t[id]||0, pc = T.n ? Math.round(v/T.n*100) : 0;
    const who = a.k==="fp" ? `<b>${H(x.c)}</b>` : `<b>${H(x.n)}</b><small>${H(a.k==="co" ? (x.nat||"") : x.c)}</small>`;
    return `<div class="aw-row${mine===id?" on":""}">
      <span class="aw-rk">${i+1}</span>
      <span class="aw-cr">${safe(()=>crest(x.c), "")}</span>
      <div class="aw-who">
        <div class="aw-nm">${who}${medal(i) && !pub ? `<em>${medal(i)}</em>` : ""}</div>
        <div class="aw-st">${statLine(a, x)}</div>
        ${a.vote && pub && T.n ? `<div class="aw-bar" aria-label="${pc}% من أصوات الجمهور"><i style="width:${pc}%"></i></div><div class="aw-pc">${pc}% · ${v} صوت</div>` : ""}
      </div>
      <span class="aw-big">${H(bigNum(a, x))}</span>
      ${canVote ? `<button type="button" class="aw-pick" data-pick="${H(id)}" aria-pressed="${mine===id}">${mine===id?"اخترته":"اختر"}</button>` : ""}
      ${isAdmin && a.vote && !pub ? `<button type="button" class="aw-x" data-drop="${H(id)}" aria-label="استبعاد ${H(x.n||x.c)}">×</button>` : ""}
    </div>`;
  }).join("") : `<p class="hint" style="margin:0">${a.k==="goal" ? "تظهر هنا أهداف الجولة بعد اعتماد تشكيلة الجمهور لكل جولة." : "لا يوجد مرشحون مؤهَّلون بعد."}</p>`;
  return `<div class="card pad aw-card">
    <div class="aw-ah"><div><div class="aw-pz">${H(a.t)} · ${H(a.pz)}</div><h3 class="aw-an">${H(a.n)}</h3></div>
      ${a.fan ? `<span class="aw-fan">صوت الجمهور ${a.fan}%</span>` : `<span class="aw-fan aw-num">بالأرقام</span>`}</div>
    <p class="aw-d">${H(a.d)}</p>
    <div class="aw-list">${rows}</div>
  </div>`;
}
function voteBarHTML(){
  const pub = ST.cfg && ST.cfg.pub, open = ST.cfg && ST.cfg.open;
  if(!pub) return "";
  if(!open) return `<div class="card pad"><p class="hint" style="margin:0">التصويت مغلق حالياً.</p></div>`;
  if(!window.FAN_REF()) return `<div class="card pad aw-cta"><p class="hint">التصويت للمشتركين المسجّلين — سجّل دخولك من قسم <b>التوقعات</b> بنفس الحساب، ثم ارجع هنا.</p>
    <button class="btn" type="button" onclick="document.querySelector('nav.tabs button[data-v=predict]').click()">الذهاب للتسجيل</button></div>`;
  const n = VOTE_KEYS.filter(k=>ST.picks[k]).length;
  return `<div class="aw-send"><span>اخترت في ${n} من ${VOTE_KEYS.length} جوائز${ST.mine?" · صوتك محفوظ ويمكنك تعديله":""}</span>
    <button type="button" class="btn" id="awSave">${ST.mine?"تحديث صوتي":"إرسال صوتي"}</button></div>`;
}
function adminHTML(S){
  if(!isAdmin) return "";
  const pub = ST.cfg && ST.cfg.pub, open = ST.cfg && ST.cfg.open, lr = lastRound();
  return `<div class="card pad aw-adm"><h3 class="aw-an" style="font-size:18px">إدارة الجوائز</h3>
    <p class="hint">${pub ? `القائمة معتمدة ${ST.cfg.at ? "في "+H(String(ST.cfg.at).slice(0,10)) : ""}.` : `القائمة غير منشورة. الجولة الحالية ${lr} من ${HALF}. استبعد بـ × من لا تريده، ثم اعتمد.`}</p>
    <div class="aw-acts">
      ${pub ? `<button type="button" class="btn" id="awOpen">${open?"إغلاق التصويت":"فتح التصويت"}</button>
        <button type="button" class="btn ghost" id="awUnpub">سحب القائمة للتعديل</button>`
        : `<button type="button" class="btn" id="awPub">اعتماد القائمة الأولية وفتح التصويت</button>`}
      <span class="hint" style="margin:0">${ST.rows.length} صوت حتى الآن</span>
    </div></div>`;
}

function render(){
  const box = $id("v-awards"); if(!box) return;
  if(typeof ALL==="undefined" || !ALL || !ALL.matches){ box.innerHTML = `<div class="card pad"><p class="hint" style="margin:0">جارٍ التحميل…</p></div>`; return; }
  const S = safe(compute, {}), lr = lastRound();
  ST.S = S;
  const a = AW.find(x=>x.k===ST.tab) || AW[0];
  box.innerHTML = `<div class="aw">${headHTML(lr)}${tabsHTML()}${adminHTML(S)}${awardHTML(a, S)}${voteBarHTML()}</div>`;
  wire();
  if(!ST.loaded){ ST.loaded = true; Promise.all([loadCfg(), loadVotes()]).then(()=>{ if(isOn()) render(); }); }
}
const isOn = () => !!document.querySelector("#v-awards.on");

function dropped(){ return new Set((ST.cfg && ST.cfg.drop) || []); }
function wire(){
  const box = $id("v-awards"); if(!box) return;
  box.querySelectorAll("[data-aw]").forEach(b=>b.onclick=()=>{ ST.tab = b.dataset.aw; render();
    const t = box.querySelector('.aw-tab[aria-selected="true"]'); if(t && t.scrollIntoView) t.scrollIntoView({block:"nearest", inline:"center"}); });
  box.querySelectorAll("[data-pick]").forEach(b=>b.onclick=()=>{ const v = b.dataset.pick;
    ST.picks[ST.tab] = ST.picks[ST.tab]===v ? "" : v; render(); });
  box.querySelectorAll("[data-drop]").forEach(b=>b.onclick=async()=>{
    const d = dropped(); d.add(ST.tab+"#"+b.dataset.drop); await saveCfg({ drop:[...d] }); render(); });
  const sv = $id("awSave");
  if(sv) sv.onclick = async()=>{ busy(sv, true, "جارٍ الإرسال…"); const ok = await saveVote(); busy(sv, false);
    if(ok){ toast("سُجّل صوتك ✅", "ok"); await loadVotes(true); render(); } };
  const pb = $id("awPub");
  if(pb) pb.onclick = async()=>{
    const S = ST.S || compute(), d = dropped(), lists = {};
    AW.filter(a=>a.vote).forEach(a=>{
      lists[a.k] = liveList(a, S).filter(x=>!d.has(a.k+"#"+candId(a, x))).slice(0, a.size)
        .map(x=>a.k==="goal" ? { id:x.id, n:x.n, c:x.c, m:x.m, r:x.r } : { n:x.n, c:x.c });
    });
    busy(pb, true, "جارٍ الاعتماد…");
    const ok = await saveCfg({ pub:true, open:true, lists, round:lastRound() });
    busy(pb, false); if(ok){ toast("اعتُمدت القائمة وفُتح التصويت ✅", "ok"); render(); }
  };
  const op = $id("awOpen");
  if(op) op.onclick = async()=>{ if(await saveCfg({ open:!ST.cfg.open })) render(); };
  const up = $id("awUnpub");
  if(up) up.onclick = async()=>{ if(await saveCfg({ pub:false, open:false })) render(); };
}

/* ───────────── ربط الموقع (نفس طريقة news.js) ───────────── */
function hookSite(){
  const nav = document.querySelector("nav.tabs .in") || document.querySelector("nav.tabs");
  if(nav && !document.querySelector('nav.tabs [data-v="awards"]')){
    const b = document.createElement("button"); b.setAttribute("role","tab"); b.dataset.v = "awards"; b.setAttribute("aria-selected","false");
    b.innerHTML = `<svg class="ic" aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a2.5 2.5 0 0 0 3 4M16 6h3a2.5 2.5 0 0 1-3 4"/><path d="M12 13v4M9 20h6M10 17h4"/></svg>الجوائز`;
    const f = nav.querySelector('[data-v="fans"]'); if(f) f.after(b); else nav.appendChild(b);
    b.addEventListener("click", ()=>{ if(typeof go==="function") go("awards"); });
  }
  if(!$id("v-awards")){
    const s = document.createElement("section"); s.className = "view"; s.id = "v-awards";
    const a = $id("v-fans"); (a ? a.parentNode : document.querySelector("main") || document.body).insertBefore(s, a ? a.nextSibling : null);
  }
  if(typeof RENDER==="object" && RENDER) RENDER.awards = render;
}
function boot(){
  hookSite();
  /* رابط مباشر mfsoccer.com/#awards */
  if(/^#awards/.test(location.hash) && typeof go==="function") setTimeout(()=>{ if(!isOn()) go("awards"); }, 0);
  /* تحديث حيّ للأرقام عند وصول وثيقة موسم جديدة */
  const ra = window.renderAll;
  if(typeof ra==="function" && !ra.__aw){
    const w = function(){ const r = ra.apply(this, arguments); if(isOn()) safe(render); return r; };
    w.__aw = true; try{ window.renderAll = w; }catch(e){} try{ renderAll = w; }catch(e){}
  }
}
window.AWARDS = { render, compute, AW, SID };
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
