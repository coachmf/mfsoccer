/* =====================================================================
   النسخة التجريبية للمحرّرين الجدد (منصور 2026-11-28: «ديمو… حق الموقع كامل عشان الي يبي يجرب التحرير
   واللعب الفعلي على راحته بدون ما يجيس الأساسي»).

   الدخول: mfsoccer.com/demo (أو ?demo=1) — يبقى الوضع مفعّلاً في هذا التبويب حتى «خروج».
   الفكرة: الموقع كله يعمل كما هو وبأحدث بيانات حقيقية، لكن:
     • قاعدة البيانات = غلاف يقرأ من Firestore الحقيقي ويكتب في نسخة محلية على الجهاز فقط (localStorage «mfdemo:ov»).
       أي قراءة لاحقة لوثيقة عُدّلت تأتي من النسخة المحلية (get / onSnapshot / لقطة /api/doc).
     • الاتصال بـ Firestore يتم عبر تطبيق Firebase ثانٍ بلا تسجيل دخول — فحتى لو تسرّبت كتابة لن تقبلها القواعد
       (كل قواعد الكتابة تشترط request.auth).
     • الدخول وهمي: «متدرب تجريبي» بصلاحية محرّر (وثيقة الطاقم في النسخة المحلية)، بلا رمز حقيقي.
     • كل طلبات POST إلى /api و/.netlify (الحفظ عبر الخادم، الإشعارات، الزيارات، الفانتسي) لا تخرج من الجهاز.
     • الإشعارات (messaging) معطّلة.
   ===================================================================== */
(function(){
"use strict";
const Q = location.search, SS = window.sessionStorage;
if(/[?&]demo=0\b/.test(Q)){ try{ SS.removeItem("mf_demo"); }catch(e){} return; }
const on = /[?&]demo(=1)?\b/.test(Q) || /^\/demo\/?$/.test(location.pathname) || (()=>{ try{ return SS.getItem("mf_demo")==="1"; }catch(e){ return false; } })();
if(!on) return;
try{ SS.setItem("mf_demo", "1"); }catch(e){}
document.documentElement.classList.add("mf-demo");

/* ذاكرة الموقع المحلية منفصلة في التجريبي: كل مفاتيح localStorage تصير «mfdemo:ls:<المفتاح>» — نسخة الموسم المخزّنة
   (zain_data) وذاكرة الطاقم وغيرها لا تختلط بالموقع الحقيقي بعد الخروج */
try{
  const sp = Storage.prototype, g = sp.getItem, st = sp.setItem, rm = sp.removeItem;
  const mk = (self, k) => (self===window.localStorage && !String(k).startsWith("mfdemo:")) ? "mfdemo:ls:" + k : k;
  sp.getItem = function(k){ return g.call(this, mk(this, k)); };
  sp.setItem = function(k, v){ return st.call(this, mk(this, k), v); };
  sp.removeItem = function(k){ return rm.call(this, mk(this, k)); };
}catch(e){}

const LS = "mfdemo:ov";
const DEMO_UID = "demo-editor";
const DEMO_USER = {uid:DEMO_UID, email:"demo@mfsoccer.com", displayName:"متدرب تجريبي", isAnonymous:false, emailVerified:true,
  providerData:[], getIdToken: async()=>"", getIdTokenResult: async()=>({claims:{}, token:""}), reload: async()=>{}};

/* ───── النسخة المحلية: path → data (null = محذوفة) ───── */
const TS = () => (window.firebase && firebase.firestore && firebase.firestore.Timestamp) || null;
function enc(v){   /* للحفظ: Timestamp → {__ts:ms} */
  if(v==null || typeof v!=="object") return v;
  if(typeof v.toMillis==="function") return {__ts:v.toMillis()};
  if(Array.isArray(v)) return v.map(enc);
  const o = {}; for(const k in v) o[k] = enc(v[k]); return o;
}
function dec(v){
  if(v==null || typeof v!=="object") return v;
  if(typeof v.__ts==="number" && Object.keys(v).length===1){ const T = TS(); return T ? T.fromMillis(v.__ts) : new Date(v.__ts); }
  if(Array.isArray(v)) return v.map(dec);
  const o = {}; for(const k in v) o[k] = dec(v[k]); return o;
}
function clone(v){
  if(v==null || typeof v!=="object") return v;
  if(typeof v.toMillis==="function"){ const T = TS(); return T ? T.fromMillis(v.toMillis()) : v; }
  if(v instanceof Date) return new Date(v.getTime());
  if(Array.isArray(v)) return v.map(clone);
  const o = {}; for(const k in v) o[k] = clone(v[k]); return o;
}
function toJSONish(v){   /* مثل /api/doc: الطوابع نص ISO */
  if(v==null || typeof v!=="object") return v;
  if(typeof v.toDate==="function") return v.toDate().toISOString();
  if(v instanceof Date) return v.toISOString();
  if(Array.isArray(v)) return v.map(toJSONish);
  const o = {}; for(const k in v) o[k] = toJSONish(v[k]); return o;
}
const OV = new Map();
try{ const raw = JSON.parse(localStorage.getItem(LS) || "{}"); for(const k in raw) OV.set(k, raw[k]===null ? null : dec(raw[k])); }catch(e){}
let saveT = 0;
function persist(){ clearTimeout(saveT); saveT = setTimeout(()=>{
  const o = {}; OV.forEach((v,k)=>{ o[k] = v===null ? null : enc(v); });
  try{ localStorage.setItem(LS, JSON.stringify(o)); }catch(e){ console.warn("[demo] النسخة المحلية كبيرة — تبقى في الذاكرة فقط", e); }
}, 150); }
/* وثيقة الطاقم المحلية: المتدرب محرّر بصلاحية كاملة (مدير) */
function seedStaff(){
  const p = "seasons/staff", cur = OV.get(p);
  if(cur && cur.members && cur.members[DEMO_UID]) return;
  OV.set(p, {members:Object.assign({}, cur && cur.members, {[DEMO_UID]:{name:"متدرب تجريبي", email:DEMO_USER.email, role:"editor", perm:"full", active:true, at:new Date().toISOString()}})});
  persist();
}
seedStaff();

/* ───── FieldValue محلية ───── */
const FV = {
  delete:()=>({__fv:"del"}), serverTimestamp:()=>({__fv:"ts"}),
  increment:n=>({__fv:"inc", n}), arrayUnion:(...v)=>({__fv:"au", v}), arrayRemove:(...v)=>({__fv:"ar", v})
};
const isFV = v => v && typeof v==="object" && typeof v.__fv==="string";
const same = (a,b) => { try{ return JSON.stringify(a)===JSON.stringify(b); }catch(e){ return a===b; } };
function fvApply(fv, cur){
  switch(fv.__fv){
    case "ts": { const T = TS(); return T ? T.now() : new Date(); }
    case "inc": return (typeof cur==="number" ? cur : 0) + fv.n;
    case "au": { const a = Array.isArray(cur) ? cur.slice() : []; fv.v.forEach(x=>{ if(!a.some(y=>same(x,y))) a.push(x); }); return a; }
    case "ar": return (Array.isArray(cur) ? cur : []).filter(y=>!fv.v.some(x=>same(x,y)));
  }
  return cur;
}
/* قيمة جديدة فوق قديمة: merge = دمج الكائنات المتداخلة (set {merge:true})، وإلا استبدال مع حل FieldValue */
function resolve(val, cur, merge){
  if(isFV(val)) return val.__fv==="del" ? undefined : fvApply(val, cur);
  if(val && typeof val==="object" && !Array.isArray(val) && !(typeof val.toMillis==="function") && !(val instanceof Date)){
    const base = merge && cur && typeof cur==="object" && !Array.isArray(cur) ? clone(cur) : {};
    for(const k in val){ const r = resolve(val[k], base[k], merge); if(r===undefined) delete base[k]; else base[k] = r; }
    return base;
  }
  return clone(val);
}
function setPath(obj, dotted, val){
  const ks = String(dotted).split("."); let o = obj;
  for(let i=0; i<ks.length-1; i++){ if(!o[ks[i]] || typeof o[ks[i]]!=="object") o[ks[i]] = {}; o = o[ks[i]]; }
  const last = ks[ks.length-1], r = resolve(val, o[last], false);
  if(r===undefined) delete o[last]; else o[last] = r;
}
const getPath = (obj, dotted) => String(dotted).split(".").reduce((o,k)=>o==null ? undefined : o[k], obj);

/* ───── غلاف Firestore ───── */
let REAL = null;          /* Firestore الحقيقي لتطبيق «mfdemo» بلا دخول — قراءة فقط */
const LISTEN = new Map(); /* path → Set(fn) */
function notify(path){ (LISTEN.get(path)||[]).forEach(f=>{ try{ f(); }catch(e){ console.error(e); } }); }
const autoId = () => Array.from({length:20}, ()=>"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[Math.random()*62|0]).join("");
function fakeSnap(ref, data){
  return {id:ref.id, ref, exists:data!=null, metadata:{hasPendingWrites:false, fromCache:false, isEqual:()=>false},
    data:()=>data==null ? undefined : clone(data), get:f=>data==null ? undefined : clone(getPath(data, f))};
}
async function baseOf(path){
  if(OV.has(path)){ const v = OV.get(path); return v==null ? null : clone(v); }
  try{ const s = await REAL.doc(path).get(); return s.exists ? s.data() : null; }catch(e){ return null; }
}
function colRef(path){
  const id = path.split("/").pop();
  const realCol = () => REAL.collection(path);
  const c = {
    id, path, firestore:null,
    doc:(i)=>docRef(path + "/" + (i==null ? autoId() : i)),
    add: async(d)=>{ const r = docRef(path + "/" + autoId()); await r.set(d); return r; },
    get:(o)=>realCol().get(o),
    onSnapshot:(...a)=>realCol().onSnapshot(...a),
  };
  ["where","orderBy","limit","limitToLast","startAt","startAfter","endAt","endBefore"].forEach(m=>{ c[m] = (...a)=>realCol()[m](...a); });
  return c;
}
function docRef(path){
  const parts = path.split("/"), id = parts[parts.length-1];
  const r = {
    id, path,
    get parent(){ return colRef(parts.slice(0,-1).join("/")); },
    collection:(sub)=>colRef(path + "/" + sub),
    isEqual:(o)=>!!o && o.path===path,
    async get(opts){
      if(OV.has(path)) return fakeSnap(r, OV.get(path));
      try{ return await REAL.doc(path).get(opts); }catch(e){ return fakeSnap(r, null); }
    },
    async set(data, opts){
      const merge = !!(opts && (opts.merge || opts.mergeFields));
      const base = merge ? await baseOf(path) : null;
      OV.set(path, resolve(data, base || {}, merge) || {}); persist(); notify(path);
    },
    async update(a, ...rest){
      const base = (await baseOf(path)) || {};
      if(typeof a==="string" || (a && a._delegate)){ const pairs = [a, ...rest]; for(let i=0; i<pairs.length; i+=2) setPath(base, String(pairs[i]), pairs[i+1]); }
      else for(const k in a) setPath(base, k, a[k]);
      OV.set(path, base); persist(); notify(path);
    },
    async delete(){ OV.set(path, null); persist(); notify(path); },
    onSnapshot(...args){
      let opts = null; if(args[0] && typeof args[0]==="object" && typeof args[0].next!=="function" && typeof args[0]!=="function") opts = args.shift();
      let next = args[0], err = args[1];
      if(next && typeof next==="object"){ err = next.error; next = next.next; }
      let dead = false, lastReal = undefined;
      const emit = () => { if(dead || !next) return;
        if(OV.has(path)) next(fakeSnap(r, OV.get(path)));
        else if(lastReal!==undefined) next(lastReal); };
      const set = LISTEN.get(path) || new Set(); set.add(emit); LISTEN.set(path, set);
      let unReal = ()=>{};
      try{ unReal = REAL.doc(path).onSnapshot(opts || {}, s=>{ lastReal = s; if(!OV.has(path)) emit(); }, e=>{ if(!OV.has(path) && err) err(e); }); }catch(e){}
      if(OV.has(path)) setTimeout(emit, 0);
      return ()=>{ dead = true; set.delete(emit); try{ unReal(); }catch(e){} };
    },
  };
  return r;
}
function makeDb(){
  const db = {
    collection: colRef, doc: docRef,
    async runTransaction(fn){
      const jobs = [];
      const tx = {
        get:(ref)=>ref.get(),
        set:(ref, d, o)=>{ jobs.push(()=>ref.set(d, o)); return tx; },
        update:(ref, ...a)=>{ jobs.push(()=>ref.update(...a)); return tx; },
        delete:(ref)=>{ jobs.push(()=>ref.delete()); return tx; },
      };
      const out = await fn(tx);
      for(const j of jobs) await j();
      return out;
    },
    batch(){ const jobs = []; const b = {
      set:(ref, d, o)=>{ jobs.push(()=>ref.set(d, o)); return b; },
      update:(ref, ...a)=>{ jobs.push(()=>ref.update(...a)); return b; },
      delete:(ref)=>{ jobs.push(()=>ref.delete()); return b; },
      commit: async()=>{ for(const j of jobs) await j(); } }; return b; },
    settings(){}, enablePersistence: async()=>{}, enableNetwork: async()=>{}, disableNetwork: async()=>{},
    clearPersistence: async()=>{}, waitForPendingWrites: async()=>{}, terminate: async()=>{},
  };
  return db;
}

/* ───── تطبيق الغلاف على مكتبة Firebase (يُستدعى من fbInit قبل التهيئة) ───── */
let patched = false, DB = null;
function patchFirebase(){
  if(patched || typeof firebase==="undefined") return; patched = true;
  const origInit = firebase.initializeApp.bind(firebase);
  const origFS = firebase.firestore;
  let demoApp = null;
  firebase.initializeApp = (cfg)=>{ if(!demoApp) demoApp = origInit(cfg, "mfdemo"); return demoApp; };
  const fsFn = function(){ if(!DB){ REAL = (demoApp || firebase.initializeApp(window.FB_CONFIG)).firestore(); try{ REAL.settings({experimentalAutoDetectLongPolling:true, merge:true}); }catch(e){} DB = makeDb(); } return DB; };
  Object.keys(origFS).forEach(k=>{ try{ fsFn[k] = origFS[k]; }catch(e){} });
  fsFn.Timestamp = origFS.Timestamp; fsFn.FieldPath = origFS.FieldPath; fsFn.FieldValue = FV;
  firebase.firestore = fsFn;
  const listeners = [];
  const auth = {
    currentUser: null,   /* بلا رمز: الحفظ يمرّ بالمعاملة (النسخة المحلية) لا بخادم /api/match-save */
    onAuthStateChanged(cb){ listeners.push(cb); setTimeout(()=>cb(DEMO_USER), 0); return ()=>{}; },
    onIdTokenChanged(cb){ setTimeout(()=>cb(DEMO_USER), 0); return ()=>{}; },
    signOut: async()=>{ exitDemo(); },
    signInWithPopup: async()=>({user:DEMO_USER}), signInWithRedirect: async()=>{}, getRedirectResult: async()=>({user:null}),
    signInWithEmailAndPassword: async()=>({user:DEMO_USER}), signInWithCredential: async()=>({user:DEMO_USER}),
    setPersistence: async()=>{}, useDeviceLanguage(){}, languageCode:"ar",
  };
  const origAuth = firebase.auth;
  const authFn = function(){ return auth; };
  Object.keys(origAuth||{}).forEach(k=>{ try{ authFn[k] = origAuth[k]; }catch(e){} });
  firebase.auth = authFn;
  const noop = async()=>"";
  firebase.messaging = Object.assign(()=>({getToken:noop, deleteToken:async()=>true, onMessage(){ return ()=>{}; }, onTokenRefresh(){}, requestPermission:noop}), {isSupported:async()=>false});
}

/* ───── الشبكة: لا كتابة تخرج، واللقطات تأتي من النسخة المحلية إن عُدّلت ───── */
const origFetch = window.fetch.bind(window);
const jsonRes = (o, st) => new Response(JSON.stringify(o), {status:st||200, headers:{"Content-Type":"application/json"}});
function docPathOf(id){ return id.startsWith("boards~") ? "boards/" + id.slice(7) : "seasons/" + (id==="assets-lite" ? "assets" : id); }
window.fetch = function(input, init){
  const url = typeof input==="string" ? input : (input && input.url) || "";
  const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
  let u; try{ u = new URL(url, location.href); }catch(e){ return origFetch(input, init); }
  const local = u.origin===location.origin;
  if(local && method!=="GET" && method!=="HEAD"){
    if(/^\/(api|\.netlify)\//.test(u.pathname)){
      console.info("[demo] حُجب طلب لا يخرج من الجهاز:", method, u.pathname);
      if(/match-save/.test(u.pathname)) return Promise.resolve(jsonRes({ok:false, demo:true}));   /* يعود للمعاملة المحلية */
      return Promise.resolve(jsonRes({ok:true, demo:true}));
    }
  }
  if(local && method==="GET"){
    const m = u.pathname.match(/^\/api\/doc\/([^/?#]+)/);
    if(m){ const id = decodeURIComponent(m[1]), p = docPathOf(id);
      if(OV.has(p)){ let d = OV.get(p); if(d==null) return Promise.resolve(new Response("null", {status:404}));
        d = toJSONish(d); if(id==="assets-lite"){ d = Object.assign({}, d); delete d.PHOTOS; }
        return Promise.resolve(jsonRes(d)); } }
    const n = u.pathname.match(/^\/api\/newsimg\/([^/?#]+)/);
    if(n){ const v = OV.get("newsimg/" + decodeURIComponent(n[1]));
      if(v && typeof v.d==="string") return origFetch(v.d); }
  }
  return origFetch(input, init);
};
try{ const sb = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = (url, data)=>{ try{ const u = new URL(url, location.href); if(u.origin===location.origin) return true; }catch(e){} return sb ? sb(url, data) : false; }; }catch(e){}

/* ───── الواجهة: شارة «تجريبي» + ترحيب + تصفير/خروج ───── */
function exitDemo(){ try{ SS.removeItem("mf_demo"); }catch(e){} location.href = "/?demo=0"; }
function resetDemo(){
  if(!confirm("تمسح كل تعديلاتك التجريبية وترجع للبيانات الحقيقية الحالية؟")) return;
  try{ const ks = []; for(let i=0; i<localStorage.length; i++){ const k = localStorage.key(i); if(k && k.startsWith("mfdemo:")) ks.push(k); }
    ks.forEach(k=>localStorage.removeItem(k)); }catch(e){}
  location.reload();
}
function ui(){
  const css = document.createElement("style");
  css.textContent = `
  .mfd-badge{position:fixed;z-index:9800;left:0;top:38%;display:flex;align-items:center;gap:6px;padding:12px 7px;border-radius:0 12px 12px 0;writing-mode:vertical-rl;
    background:#F59E0B;color:#1a1204;font:800 12px/1 'Vazirmatn',system-ui,sans-serif;border:0;box-shadow:0 6px 18px rgba(0,0,0,.4);cursor:pointer}
  .mfd-badge i{width:8px;height:8px;border-radius:50%;background:#1a1204;animation:mfdp 1.4s infinite}
  @keyframes mfdp{50%{opacity:.25}}
  html.eff-open .mfd-badge{display:none}
  .mfd-sheet{position:fixed;inset:0;z-index:9900;display:grid;place-items:end center;background:rgba(3,7,15,.6)}
  .mfd-box{width:min(520px,100%);box-sizing:border-box;padding:18px 18px calc(18px + env(safe-area-inset-bottom));border-radius:20px 20px 0 0;background:#0f1b2e;color:#e6eef8;
    border:1px solid #F59E0B66;font-family:'Vazirmatn',system-ui,sans-serif;direction:rtl}
  .mfd-box h3{margin:0 0 6px;font-size:1.05rem;color:#FCD34D}
  .mfd-box p{margin:0 0 10px;font-size:.84rem;line-height:1.8;color:#cbd5e1}
  .mfd-box ul{margin:0 0 12px;padding-inline-start:18px;font-size:.82rem;line-height:1.9;color:#cbd5e1}
  .mfd-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .mfd-row button,.mfd-ok{min-height:46px;border-radius:12px;border:1px solid #2a4467;background:#132238;color:#e6eef8;font:inherit;font-weight:800;font-size:.88rem;cursor:pointer}
  .mfd-ok{width:100%;margin-top:8px;background:#F59E0B;border-color:#F59E0B;color:#1a1204}
  .mfd-row .x{color:#fca5a5;border-color:#ef444466}`;
  document.head.appendChild(css);
  const b = document.createElement("button");
  b.type = "button"; b.className = "mfd-badge"; b.innerHTML = "<i></i>تجريبي";
  b.onclick = ()=>sheet(false);
  document.body.appendChild(b);
  let seen = false; try{ seen = localStorage.getItem("mfdemo:seen")==="1"; }catch(e){}
  if(!seen) sheet(true);
}
function sheet(first){
  const s = document.createElement("div");
  s.className = "mfd-sheet";
  s.innerHTML = `<div class="mfd-box" role="dialog" aria-label="النسخة التجريبية">
    <h3>النسخة التجريبية للمحرّرين</h3>
    <p>هذي نسخة كاملة من الموقع ببياناته الحالية، وإنت داخل كمحرّر تجريبي. أي شي تسويه يُحفظ على جهازك بس، ولا يوصل للموقع ولا للناس ولا يرسل إشعارات.</p>
    <ul>
      <li>جرّب تحرير مباراة: الأهداف، البطاقات، التشكيلة، التبديلات.</li>
      <li>جرّب «أداة الوقت الفعلي» ووضع الاستحواذ من لوحة الإدارة.</li>
      <li>«تصفير» يمسح تجاربك ويرجعك للبيانات الحقيقية.</li>
    </ul>
    ${first ? `<button type="button" class="mfd-ok" data-k="ok">تمام، خلني أجرب</button>` :
      `<div class="mfd-row"><button type="button" data-k="reset">تصفير التجارب</button><button type="button" class="x" data-k="exit">خروج من التجريبي</button></div>
       <button type="button" class="mfd-ok" data-k="ok">رجوع</button>`}
  </div>`;
  s.onclick = e=>{ const k = e.target.closest("[data-k]"); if(e.target===s || (k && k.dataset.k==="ok")){ try{ localStorage.setItem("mfdemo:seen","1"); }catch(_){}; s.remove(); return; }
    if(k && k.dataset.k==="reset") resetDemo(); if(k && k.dataset.k==="exit") exitDemo(); };
  document.body.appendChild(s);
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", ui, {once:true}); else ui();

window.MF_DEMO = {on:true, patchFirebase, overlay:OV, reset:resetDemo, exit:exitDemo, uid:DEMO_UID};
})();
