/* =========================================================
   المحرك: قاعدة البيانات + النقاط + المحاكاة + الأسعار + الترتيب
   ========================================================= */

'use strict';

/* ---------- أدوات عامة ---------- */
function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
function mulberry32(seed){ let a=seed>>>0; return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
function gauss(rng){ return Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng()); }
function fmtM(v){ return v.toFixed(1); }
/* العملة: مسمّى للعرض فقط — الأرقام المخزّنة (أسعار، رصيد، ميزانية) لا تتغيّر */
const CUR='KWD';
/* عزل اتجاه النص (LRI…PDI) حتى تبقى العملة بعد الرقم على يمينه داخل النص العربي: 79.5 KWD */
function fmtK(v){ return '⁦'+fmtM(v)+' '+CUR+'⁩'; }
function esc(s){ return String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const POS_AR = { G:'حارس', D:'مدافع', M:'وسط', F:'مهاجم' };
const POS_ORDER = { G:0, D:1, M:2, F:3 };

/* لاعب خرج من كشف الموقع وفي فرق مشتركين (منصور 2026-09-17): يبقى «غير متوفر» بدل حذفه حتى لا يختفي فجأة من فرقهم.
   p189 = المهاجم السعودي (11 مالكاً، لم يلعب أي مباراة): اسمه «تركي» بلا رقم ولا صورة — «تركي المطيري» صار لاعب الوسط. */
const FORCED_STATUS = { p189: {status:'n', name:'تركي', shirt:0} };
/* لاعبون تركوا الفريق (منصور 2026-10-10): «غير متوفر» فقط — بلا أي تغيير آخر. اسمهم وصورتهم ونقاطهم ومالكوهم
   ومطابقتهم مع أحداث الموقع تبقى كما هي (بخلاف FORCED_STATUS الذي يمنع المطابقة)، فلا تضيع أرقامهم إن أُعيد الاحتساب. */
const FORCED_UNAVAIL = ['ARB|خادم رسول', 'KUW|فينيسيوس', 'SAH|جواو'];
const DB = {
  /* رقم النسخة يُرفع عند أي تغيير جوهري في البذرة (كشف اللاعبين أو
     أسعارهم). الحالة المحفوظة تُبنى من جديد بدل أن تبقى على بيانات
     قديمة — syncPlayers تضيف الجدد فقط ولا تصحّح أسعار الموجودين. */
  KEY: 'kwfantasy_v18',
  state: null,

  load(){
    try{
      const raw = localStorage.getItem(this.KEY);
      if(raw){ this.state = JSON.parse(raw); if(this.state && this.state.ver===1){ (this.state.leagues||[]).forEach(l=>{ if(l.global) l.name='الترتيب العام — الدوري الكويتي الممتاز'; }); this.syncClubs(); this.syncPlayers(); this.syncScoring(); this.applyForcedStatus(); this.syncCoaches();
        if((this.state.priceVer||0) < SEED_PRICE_VER){ this.applySeedPrices(); this.save(); }
        if(normalizeFixtures(this.state)) this.save();
        return; } }
    }catch(e){ console.warn('storage read failed', e); }
    this.state = buildSeedState();
    this.save();
    this.syncCoaches();   // أول تشغيل: المدربون من البذرة
  },
  applyForcedStatus(){ (this.state&&this.state.players||[]).forEach(p=>{ const f=FORCED_STATUS[p.id]; if(f) Object.assign(p, f, {photo:''});
    else if(FORCED_UNAVAIL.includes(p.club+'|'+p.name)) p.status='n'; }); },
  save(){
    this.dirtyAt=Date.now();
    /* تعديلات لم تصل للخادم (منصور 2026-10-18، «احمد ١٦»: تشكيلة الجولة تنمسح وكل شوي يطلب دخول Apple):
       علامة دائمة على الجهاز لكل حساب، تُمسح فقط بعد حفظ ناجح للتشكيلة أو اعتماد نسخة الخادم — فلا يطمسها الدخول من جديد */
    try{ const me=this.state.session; if(me && this.state.teams[me] && typeof TEAM!=='undefined') TEAM.normalize(this.state.teams[me], this.state); }catch(e){}
    /* 2026-10-21: العلامة كانت تُوضع مع كل حفظ (تحديث الجولة، التملّك…) لا مع تغيير التشكيلة — فيظهر «رجّعنا تعديلات فريقك»
       عند كل فتح ويُرفع فريق الجهاز فوق نسخة الخادم. الآن: فقط إن اختلفت التشكيلة عن آخر نسخة حُفظت أو اعتُمدت من الخادم */
    try{ const me=this.state.session; if(me && me!=='u1local' && !this.muted){
      const t=this.state.teams[me], syn=(this.state.syncedSig||{})[me];
      if(t && syn!==undefined && this.teamSig(t)===syn){ if(this.state.unsaved) delete this.state.unsaved[me]; }
      else (this.state.unsaved ??= {})[me]=Date.now();
    } }catch(e){}
    try{ localStorage.setItem(this.KEY, JSON.stringify(this.state)); }
    catch(e){ console.warn('storage write failed', e); }
    this.pushTeam();
  },

  /* ---------- المزامنة مع السحابة ---------- */

  /* حالة اللعبة المشتركة (قواعد، جولات، مباريات، إحصاءات) تُقرأ من السحابة.
     فريق المشترك يُقرأ من مستنده. الجهاز يبقى نسخة احتياطية للعمل بلا شبكة. */
  async hydrate(){
    if(typeof CLOUD==='undefined' || !CLOUD.ready) return {ok:false, err:'offline'};
    const st=this.state;
    /* meta/own (~0.8MB: التملّك ولقطة الترتيب) لا يؤخر الفتح على شبكة بطيئة — يصل في الخلفية ويُطبَّق إن كان أحدث (2026-10-09) */
    /* أول تحميل في الجلسة: من لقطة CDN (سريعة على شبكة الجوال) ثم يتحقق APP من Firestore في الخلفية */
    let snap = null;
    if(!this._snapTried){ this._snapTried = true; if(!CLOUD.admin) snap = await CLOUD.loadSnapshot(); }   // المدير يقرأ Firestore دائماً: لا ينشر فوق لقطة متأخرة
    const ownP = (snap && snap.own) ? null : CLOUD.loadOwn();   // بعد اللقطة: لا تتقاسم معها عرض الشبكة البطيئة
    this.fromSnap = !!snap;
    const game = snap ? snap.game : await CLOUD.loadGame();
    if(game===undefined) return {ok:false, err:'offline'};   // الخادم لم يرد
    if(!game) return {ok:false, err:'no-game'};      // المدير لم ينشر بعد
    /* اللاعبون والجولات (23 مستنداً) لا تُقرأ إلا إذا تغيّرت اللعبة منذ آخر تحميل ناجح على هذا الجهاز:
       الفتح المعتاد يكلّف قراءتين بدل ~25 — أكبر توفير في حصة القراءات المجانية */
    const unchanged = !!game.updated && st.cloudUpdated===game.updated && st.fromCloud && (st.players||[]).length>0 && (st.fixtures||[]).length>0;
    const [players, rounds] = snap ? [snap.players, snap.rounds] : unchanged ? [null, null] : await Promise.all([CLOUD.loadPlayers(), CLOUD.loadRounds()]);

    if(game.rules)   st.rules   = game.rules;
    /* أسماء الكروت ووصفها من الكود دائماً (قابلة للتحديث فوراً على كل الأجهزة)،
       مع إبقاء «مرّات الاستخدام» و«التفعيل» من ضبط المدير في السحابة. */
    if(st.rules && st.rules.chips && typeof SEED_RULES!=='undefined' && SEED_RULES.chips){
      for(const k in SEED_RULES.chips){
        if(st.rules.chips[k]){ st.rules.chips[k].label=SEED_RULES.chips[k].label; st.rules.chips[k].desc=SEED_RULES.chips[k].desc; }
        else st.rules.chips[k]={...SEED_RULES.chips[k]};
      }
    }
    /* سياسة التغييرات الحرة من الكود دائماً (تسري فوراً بلا إعادة نشر) */
    if(st.rules && typeof SEED_RULES!=='undefined'){ st.rules.scoringFromGW = SEED_RULES.scoringFromGW; }
    if(game.scoring) st.scoring = game.scoring;
    if(game.clubs)   st.clubs   = game.clubs;
    if(game.coaches) st.coaches = game.coaches;                    // المدربون وأسعارهم — ينشرها المدير مع اللعبة
    this.syncCoaches();
    if(game.news)    st.news    = game.news;
    if(game.gws)     st.gws     = game.gws;
    if(game.currentGW) st.currentGW = game.currentGW;
    applyFreeRule(st);
    if(game.own)            st.own = game.own;                     // تملّك اللاعبين — يحسبه المدير عند الاحتساب
    if(Array.isArray(game.board)) st.board = game.board;           // لقطة الترتيب العام — ينشرها المدير مع التملّك
    if(game.managerCount!=null) st.managerCount = +game.managerCount;
    if(game.ownUpdated && Array.isArray(game.board)) st.ownUpdated = game.ownUpdated;   /* بلا لوحة في مستند اللعبة: طابع meta/own هو المرجع (وإلا رُفضت لوحته كأنها قديمة) */
    if(game.transferStats)  st.transferStats = game.transferStats;
    /* اللقطة تحمل meta/own: تُطبَّق فوراً — على الشبكة البطيئة كانت قراءته في الخلفية تتجاوز المهلة فيبقى عدد المشاركين
       ودوريات المشجعين من لقطة قديمة (842 فريق، القادسية 1) — 2026-10-09 */
    if(snap && snap.own) CLOUD.applyOwn(st, snap.own);
    else ownP.then(ownDoc=>{                                            // meta/own أحدث من نسخة مستند اللعبة (ينشرها المدير كل ساعة)
      if(!CLOUD.applyOwn(st, ownDoc)) return;
      try{ localStorage.setItem(this.KEY, JSON.stringify(st)); }catch(e){}
      if(typeof APP!=='undefined' && APP.cloudState==='ready' && CLOUD.user && ['players','stats','player','leagues','dashboard'].includes(APP.route)) APP.render();
    });
    this.cloudUpdated = game.updated || null;
    if(players && players.list && players.list.length){
      st.players = players.list; st.fromCloud = true;
      // إعادة تسعير شاملة في البذرة لم تُنشر بعد: تُطبَّق محلياً (المدير ينشرها فتصل للجميع)
      if((+players.priceVer||0) < SEED_PRICE_VER) this.applySeedPrices();
    }

    if(rounds){
      st.playerGW = {};
      const keep = st.fixtures.filter(f => !rounds[f.gw]);
      const merged = keep.slice();
      Object.keys(rounds).sort((a,b)=>a-b).forEach(gw=>{
        (rounds[gw].fixtures||[]).forEach(f=>merged.push(f));
        const pg = rounds[gw].playerGW||{};
        for(const pid in pg){ st.playerGW[pid]=st.playerGW[pid]||{}; st.playerGW[pid][gw]=pg[pid]; }
      });
      merged.sort((a,b)=>(a.gw-b.gw) || String(a.date||'').localeCompare(String(b.date||'')));
      st.fixtures = merged;
      normalizeFixtures(st);
      if(typeof MFSYNC!=='undefined' && MFSYNC.applyCached) MFSYNC.applyCached();   // الجدول من mfsoccer يغلب أي جدول منشور قديم
    }
    if(unchanged || (players && players.list && players.list.length && rounds)) st.cloudUpdated = game.updated;   // تحميل كامل ناجح: نحفظ الطابع
    this.cloudAt = Date.now();
    try{ localStorage.setItem(this.KEY, JSON.stringify(st)); }catch(e){}
    this.applyForcedStatus();
    return {ok:true};
  },

  /* استبدال جلسة الجهاز بحساب السحابة */
  async adoptManager(uid, doc){
    const st=this.state;
    let u = st.users.find(x=>x.id===uid);
    if(!u){ u={id:uid}; st.users.push(u); }
    u.username = doc.username || 'مشترك';
    u.email    = doc.email || '';
    u.teamName = doc.teamName || 'فريقي';
    u.avatar   = doc.avatar || '';
    u.verified = true;
    st.session = uid;

    const blank = { squad:[],xi:[],bench:[],cap:null,vice:null,bank:st.rules.budget,ft:st.rules.freeTransfers,
      usedChips:{},activeChip:null,joinedGW:doc.joinedGW||st.currentGW,history:[],transfers:[],gwPicks:{},pendingHits:0 };
    // فريق كوّنه صاحبه على هذا الجهاز (كضيف أو قبل أن تصل كتابته للخادم) ومستند الخادم بلا فريق:
    // يُرحَّل للحساب ويُرفع بدل أن يُطمس بفريق فارغ.
    const prevLocal = st.teams[uid] || st.teams['u1local'];
    const cloudEmpty = !doc.team || !(doc.team.squad||[]).length;
    (st.syncedSig ??= {})[uid] = cloudEmpty ? '' : this.teamSig(doc.team);   // نسخة الخادم = المرجع لـ«لم يُحفظ»
    let t;
    if(cloudEmpty && prevLocal && (prevLocal.squad||[]).length===st.rules.squadSize && !(prevLocal.history||[]).length){
      t = Object.assign(blank, JSON.parse(JSON.stringify(prevLocal)));
      t.joinedGW = doc.joinedGW || st.currentGW;
      this.pendingPush = true;
    } else if(cloudEmpty && prevLocal && (prevLocal.squad||[]).length){
      // مستند الخادم بلا فريق (قراءة ناقصة/ملف مؤقت) بينما على الجهاز فريق: لا نطمس فريق المشترك بفريق فارغ أبداً
      t = Object.assign(blank, JSON.parse(JSON.stringify(prevLocal)));
    } else t = Object.assign(blank, doc.team||{});
    if(typeof VIEWS!=='undefined' && VIEWS.ui){ VIEWS.ui.tOut=[]; VIEWS.ui.tIn=[]; }   // مسودة انتقالات قديمة لا تصلح لفريق جديد
    t.history = doc.history || [];         // السجل مصدره السحابة وحدها
    t.joinedGW = doc.joinedGW || t.joinedGW;
    if(TEAM.normalize(t, st)) this.pendingPush = true;   // فريق فيه تكرار: يُصلَح ويُرفع
    st.teams[uid] = t;
    if(st.teams['u1local'] && uid!=='u1local') delete st.teams['u1local'];
    try{ localStorage.setItem(this.KEY, JSON.stringify(st)); }catch(e){}
  },

  /* إعادة قراءة حالة اللعبة من السحابة إن تغيّرت (نشر جولة أو احتساب) —
     تُستدعى دورياً وعند العودة للصفحة، فلا يبقى جهاز على جولة قديمة. */
  async refreshFromCloud(){
    if(typeof CLOUD==='undefined' || !CLOUD.ready) return false;
    const game = await CLOUD.loadGame(); if(!game) return false;
    if(game.updated && game.updated===this.cloudUpdated && game.currentGW===this.state.currentGW) return false;
    this.muted = true; clearTimeout(this._pushT);
    try{
      await this.hydrate();
      if(CLOUD.user){ const uid=CLOUD.user.uid, doc=await CLOUD.getManager(uid);
        /* تدقيق 2026-11-09 (H4): نشر المدير (نتيجة/خبر) كان يمسح صفقة لم تُرفع بعد — نحتفظ بها ونعيدها فوق نسخة الخادم */
        const lt=this.state.teams[uid];
        const keep = doc && lt && (this.state.unsaved||{})[uid] && !GWADMIN.deadlinePassed(this.state.currentGW) ? JSON.parse(JSON.stringify(lt)) : null;
        /* فريق الخادم هو نفسه الذي بُني عليه التعديل (لا احتساب ولا تصحيح ولا جهاز آخر): يبقى تعديل الجهاز كاملاً — الكرت والمدرب أيضاً،
           وreapplyLocal يعيد الصفقات والترتيب فقط (2026-12-08) */
        const base=(this.state.syncedSig||{})[uid], rt=doc && doc.team;
        if(keep && base && rt && (rt.squad||[]).length && this.teamSig(rt)===base && +(rt.rolledGW||0)===+(keep.rolledGW||0)
           && (rt.repairedAt||null)===(keep.repairedAt||null)){
          await this.adoptManager(uid, {...doc, team:keep}); this.state.syncedSig[uid]=base; this.pendingPush=true;
          try{ localStorage.setItem(this.KEY, JSON.stringify(this.state)); }catch(e){}
        }
        else if(doc){ await this.adoptManager(uid, doc); if(keep && this.reapplyLocal(uid, keep, doc.team||{})) this.pendingPush=true; } }
    }catch(e){ console.warn('refresh failed', e); }
    this.muted = false;
    if(this.pendingPush){ this.pendingPush=false; this.pushTeam(); }
    return true;
  },

  /* إعادة تعديلات الجهاز فوق نسخة الخادم بعد تصحيح المدير — تعيد true إن تغيّر شيء */
  reapplyLocal(uid, loc, srv){
    const st=this.state, R=st.rules, gw=st.currentGW, nt=st.teams[uid]; if(!nt) return false;
    const key=x=>x.gw+'|'+x.out+'|'+x.in, had=new Set((srv.transfers||[]).map(key));
    const extra=(loc.transfers||[]).filter(x=>+x.gw===+gw && !had.has(key(x)));
    let changed=false; const free=nt.activeChip==='wildcard'||nt.activeChip==='freehit'||!!R.freeChanges;
    for(const x of extra){
      const o=this.player(x.out), i=this.player(x.in); if(!o||!i) continue;
      if(!nt.squad.includes(x.out) || nt.squad.includes(x.in) || o.pos!==i.pos) continue;
      const sq=nt.squad.map(p=>p===x.out?x.in:p), bank=Math.round(((+nt.bank||0)+o.price-i.price)*10)/10;
      if(bank< -1e-9 || TEAM.clubOver(sq, nt.squad, st)) continue;
      nt.squad=sq; nt.xi=(nt.xi||[]).map(p=>p===x.out?x.in:p); nt.bench=(nt.bench||[]).map(p=>p===x.out?x.in:p);
      if(nt.cap===x.out) nt.cap=x.in; if(nt.vice===x.out) nt.vice=x.in;
      nt.bank=bank; (nt.transfers ??= []).push(x);
      if(!free){ if(+nt.ft>0) nt.ft--; else nt.pendingHits=(+nt.pendingHits||0)+R.transferCost; }
      changed=true;
    }
    /* ترتيب التشكيلة والكابتن: إن صارت القائمة نفسها التي على الجهاز */
    const same=a=>JSON.stringify([...(a||[])].sort());
    if(same(nt.squad)===same(loc.squad) && JSON.stringify([nt.xi,nt.bench,nt.cap,nt.vice])!==JSON.stringify([loc.xi,loc.bench,loc.cap,loc.vice])){
      const trial={...nt, xi:loc.xi, bench:loc.bench}; if(TEAM.validateXI(loc.xi, st).ok){ nt.xi=[...loc.xi]; nt.bench=[...loc.bench]; nt.cap=loc.cap; nt.vice=loc.vice; changed=true; }
    }
    if(changed){ (st.unsaved ??= {})[uid]=Date.now(); try{ localStorage.setItem(this.KEY, JSON.stringify(st)); }catch(e){} }
    return changed;
  },
  /* رفع فريق المشترك — مؤجَّل حتى لا نكتب مع كل ضغطة */
  pushTeam(){
    if(typeof CLOUD==='undefined' || !CLOUD.user) return;
    if(this.muted){ this.pendingPush=true; return; }     // يُرفع بعد انتهاء المزامنة
    clearTimeout(this._pushT);
    this._pushT = setTimeout(()=>this.pushWithRetry(), 900);
  },
  /* بصمة التشكيلة (ما يغيّره المشترك فقط) — للمقارنة بين نسخة الجهاز ونسخة الخادم */
  teamSig(t){
    if(!t) return '';
    return JSON.stringify([t.squad||[], t.xi||[], t.bench||[], t.cap??null, t.vice??null, t.coach??null, t.activeChip??null, +t.bank||0, (t.transfers||[]).length]);
  },
  clearUnsaved(uid){ const u=this.state.unsaved; if(u && u[uid]){ delete u[uid]; try{ localStorage.setItem(this.KEY, JSON.stringify(this.state)); }catch(e){} } },
  /* الحفظ كان يفشل بصمت (قراءة الخادم متعذّرة، جلسة منتهية…) فتبقى التعديلات على الجهاز وحده ثم يطمسها الدخول التالي.
     الآن: إعادة محاولة متدرّجة وتنبيه ظاهر ما دامت هناك تعديلات لم تُحفظ والجولة مفتوحة */
  async pushWithRetry(){
    clearTimeout(this._retryT);
    /* تدقيق 2026-11-09 (H5): رفعتان في نفس الوقت كانت تصل فيهما النسخة الأقدم أخيراً — رفع واحد في كل مرة، والطلب أثناءه يُعاد بعده */
    if(this._pushing){ this._pushAgain=true; return false; }
    this._pushing=true;
    /* «تم التبديل / فُعّل الكرت» تظهر قبل تأكيد الخادم (منصور 2026-12-08: «يقول سيفتها وهي ما تسيفت»): الحفظ المعتاد يكتمل في لحظات بلا رسائل؛
       وإن طال نقول إنه جارٍ، ثم نؤكد بعد وصوله فعلاً */
    const uidS=CLOUD.user && CLOUD.user.uid, had=()=>!!(uidS && (this.state.unsaved||{})[uidS]);
    const hadS=had() && !GWADMIN.deadlinePassed(this.state.currentGW);
    const slowT=hadS && !this._saySaved ? setTimeout(()=>{ if(had()){ this._saySaved=uidS; if(typeof UI!=='undefined') UI.toast('جارٍ حفظ فريقك — أبقِ التطبيق مفتوحاً'); } }, 4000) : 0;
    let ok=false; try{ ok = await this.pushTeamNow(); }catch(e){ console.warn('push failed', e); }
    finally{ this._pushing=false; if(this._pushAgain){ this._pushAgain=false; setTimeout(()=>this.pushTeam(), 0); } }
    clearTimeout(slowT);
    const uid=CLOUD.user && CLOUD.user.uid;
    if(this._saySaved && this._saySaved!==uid) this._saySaved=null;
    if(ok===true && this._saySaved && !had()){ this._saySaved=null; if(typeof UI!=='undefined') UI.toast('حُفظ فريقك على الخادم'); }
    else if(ok!==true && hadS && had()) this._saySaved=uid;   /* فشلت محاولة: نؤكد عند نجاح التالية */
    if(ok===true || !uid || !(this.state.unsaved||{})[uid] || GWADMIN.deadlinePassed(this.state.currentGW)){ this._retryN=0; return ok; }
    this._retryN=(this._retryN||0)+1;
    if(this._retryN===2 && typeof UI!=='undefined') UI.toast('تشكيلتك لم تُحفظ على الخادم بعد — نعيد المحاولة تلقائياً، لا تسكّر التطبيق', true);
    this._retryT=setTimeout(()=>{ if(this.muted){ this.pendingPush=true; return; } this.pushWithRetry(); }, [4000,10000,20000,40000,60000][Math.min(this._retryN-1,4)]);
    return ok;
  },
  async pushTeamNow(){
    if(typeof CLOUD==='undefined' || !CLOUD.user) return false;
    if(this.muted){ this.pendingPush=true; return false; }           // أثناء تبديل/تحديث الحساب لا نكتب شيئاً
    const uid=CLOUD.user.uid, t=this.state.teams[uid], u=this.user(uid);
    if(!t) return false;
    if(!this.state.fromCloud){ this.pendingPush=true; return false; }   // قائمة اللاعبين ليست المنشورة: قد تكون معرّفات ناقصة — لا نرفع
    // احتسب المدير جولة بعد آخر تحميل؟ مستند الخادم (انتقالات، كروت، سجل) أحدث من نسخة الجهاز — نعتمده بدل طمسه
    let remote = await CLOUD.getManager(uid);
    if(remote===undefined && CLOUD.serverMe){ const sm = await CLOUD.serverMe(); if(sm) remote = sm; }   /* قراءة Firestore معلّقة: نقرأ عبر الخادم (2026-10-23) */
    if(remote===undefined){ this.pendingPush=true; return false; }    // تعذّرت قراءة الخادم: لا نرفع على العمياني
    if(this.noPush){                                                    // كان الإقلاع بلا قراءة ناجحة: أول قراءة ناجحة تُعتمد أولاً
      this.noPush=false;
      /* 2026-12-08 (توقّف قاعدة البيانات لبلوغ الحصة): من عدّل والخادم واقف كانت أول قراءة ناجحة تمسح تعديله بنسخة الخادم.
         الآن: تعديل لم يُحفظ على فريق سبق اعتماده من الخادم والجولة مفتوحة = نكمل للفحوص أدناه (احتساب، تصحيح، جهاز آخر) ثم نرفع */
      const keepMine = (this.state.unsaved||{})[uid] && (t.squad||[]).length && (this.state.syncedSig||{})[uid]!==undefined
        && !GWADMIN.deadlinePassed(this.state.currentGW);
      if(remote && !keepMine){ this.muted=true; try{ await this.adoptManager(uid, remote); } finally{ this.muted=false; } this.clearUnsaved(uid);
        if(typeof APP!=='undefined') APP.render(); return false; }
    }
    if(remote && remote.lastGW>0 && remote.lastGW!==(t.rolledGW||0) && remote.team && (remote.team.squad||[]).length){
      await this.adoptManager(uid, remote); this.clearUnsaved(uid);
      if(typeof UI!=='undefined') UI.toast(`حُدّث فريقك بعد احتساب الجولة ${remote.lastGW}`);
      if(typeof APP!=='undefined') APP.render();
      return false;
    }
    // المدير أصلح الفريق أو أرجع الكروت على الخادم بعد آخر تحميل: نعتمد نسخته بدل طمسها
    if(remote && remote.team && remote.team.repairedAt && remote.team.repairedAt!==(t.repairedAt||null)){
      /* تصحيح المدير كان يطمس تعديلات المشترك التي لم تُحفظ بعد (منصور 2026-10-24): نعتمد نسخة الخادم ثم نعيد عليها
         صفقات الجولة الجارية الجديدة من الجهاز (إن بقيت صالحة)، وترتيب التشكيلة إن كانت القائمة نفسها — ثم نرفع */
      const keep = (this.state.unsaved||{})[uid] && !GWADMIN.deadlinePassed(this.state.currentGW) ? JSON.parse(JSON.stringify(t)) : null;
      await this.adoptManager(uid, remote); this.clearUnsaved(uid);
      if(keep && this.reapplyLocal(uid, keep, remote.team)){ this.pendingPush=true; setTimeout(()=>this.pushTeam(), 0); }
      if(typeof UI!=='undefined') UI.toast('حُدّث فريقك من الخادم');
      if(typeof APP!=='undefined') APP.render();
      return false;
    }
    const profile = u? {username:u.username, teamName:u.teamName, avatar:u.avatar} : null;
    // بعد الإغلاق: الملف الشخصي يُحفظ، والتشكيلة لا تُرسل أصلاً — والخادم يرفضها كذلك
    if(GWADMIN.deadlinePassed(this.state.currentGW)){
      /* إلا من ليس له فريق على الخادم (أو سُجّل منضماً للجولة التالية): يُحفظ فريقه منضماً للجولة التالية،
         والقواعد على الخادم تسمح بهذا وحده (joinedGW = الجولة المقفلة + 1) */
      const cur=this.state.currentGW, rSquad=((remote&&remote.team&&remote.team.squad)||[]).length;
      /* مشارك في الجولة الجارية لا يصير «منضماً للتالية» أبداً (2026-10-09: علّم حسابَي مديرَين بالجولة 5):
         لقطة تشكيلة الجولة على الجهاز أو سجل نقاط = كان داخلاً قبل الموعد. ومستند الخادم يجب أن يكون مقروءاً فعلاً. */
      const inRound = !!((t.gwPicks||{})[cur]) || (t.history||[]).length>0 || +t.rolledGW>0;
      const late = !!remote && !inRound && (t.squad||[]).length>0 && (!rSquad || +remote.joinedGW>cur);
      if(t.joinedGW>cur && inRound) t.joinedGW = Math.min(+(remote&&remote.joinedGW)||cur, cur);   /* إصلاح علامة خاطئة على الجهاز */
      if(late){
        t.joinedGW=cur+1;
        const {history, ...team} = t;
        /* تدقيق 2026-11-09 (H6): القواعد ترفض joinedGW من الجهاز بعد الموعد فلا يُحفظ فريق المنضم إلا على جهازه —
           الحفظ عبر الخادم (fantasy-save يتحقق: لا فريق سابق أو منضم للتالية، ويكتب joinedGW = الجولة المقفلة + 1) */
        const okL = CLOUD.serverSave ? await CLOUD.serverSave({...(profile||{}), team, late:true}) : false;
        if(okL===true){ (this.state.syncedSig ??= {})[uid]=this.teamSig(t); this.clearUnsaved(uid); return true; }
        return await CLOUD.saveMyTeam({...(profile||{}), joinedGW:cur+1}, team);
      }
      return await CLOUD.saveMyTeam(profile, undefined);
    }
    /* حماية التشكيلات (منصور 2026-10-09: «تاكد ان تشكيلاتهم ما تنمسح»): جهاز فريقه فارغ لا يرفع أبداً فوق تشكيلة
       محفوظة على الخادم (ملف مؤقت بعد قراءة فاشلة، جهاز جديد، ذاكرة ممسوحة…) — يُحفظ الملف الشخصي وحده */
    if(!(t.squad||[]).length && remote && remote.team && (remote.team.squad||[]).length) return await CLOUD.saveMyTeam(profile, undefined);
    /* تدقيق 2026-11-09 (C3): جهاز بنسخة قديمة كان يرفع فريقه فوق نسخة أحدث حفظها جهاز آخر (أي حفظ — تذكير، كابتن — يكفي).
       1) فريق الجهاز = آخر نسخة اعتمدها من الخادم: لا شيء ليُرفع (الملف الشخصي فقط).
       2) الخادم تغيّر منذ آخر اعتماد (جهاز آخر): نعتمد نسخة الخادم ونعيد عليها تعديلات هذا الجهاز ثم نرفع.
       3) الكتابة نفسها مشروطة برقم نسخة الفريق (team.rev) داخل معاملة — لا يكتب أحد فوق نسخة لم يرها. */
    const cur2=this.state.teams[uid] || t;            // قد يكون الفريق اعتُمد من جديد أثناء القراءة
    const base=(this.state.syncedSig||{})[uid], mine=this.teamSig(cur2);
    const rTeam=remote && remote.team, rSig=rTeam && (rTeam.squad||[]).length ? this.teamSig(rTeam) : '';
    if(base!==undefined && mine===base){ this.clearUnsaved(uid); return await CLOUD.saveMyTeam(profile, undefined); }
    const merge = async (srv)=>{
      const keep=JSON.parse(JSON.stringify(this.state.teams[uid]||cur2));
      this.muted=true; try{ await this.adoptManager(uid, srv); } finally{ this.muted=false; }
      this.clearUnsaved(uid);
      if(this.reapplyLocal(uid, keep, srv.team||{})){ this.pendingPush=true; setTimeout(()=>this.pushTeam(), 0); }
      if(typeof UI!=='undefined') UI.toast('فريقك تعدّل من جهاز آخر — اعتمدنا آخر نسخة وأضفنا تعديلاتك عليها');
      if(typeof APP!=='undefined') APP.render();
      return false;
    };
    if(remote && base!==undefined && rSig && rSig!==base && rSig!==mine) return await merge(remote);
    const {history, ...team} = cur2;                 // السجل لا يُرفع: المدير يكتبه
    const expectRev = rTeam ? (+rTeam.rev||0) : 0;
    const okT = await CLOUD.saveMyTeam(profile, team, remote ? expectRev : undefined);
    if(okT && okT.conflict){ const srv = okT.doc || await CLOUD.getManager(uid); if(srv) return await merge(srv); this.pendingPush=true; return false; }
    if(okT===true){ cur2.rev = expectRev+1; (this.state.syncedSig ??= {})[uid]=this.teamSig(cur2); this.clearUnsaved(uid); }
    return okT;
  },
  reset(){ try{ localStorage.removeItem(this.KEY);}catch(e){} this.state = buildSeedState(); this.save(); },

  // ترحيل: تحويل حالة محفوظة بالنظام القديم إلى نظام النقاط الأساسي
  syncScoring(){
    const st=this.state;
    if(st.scoring && st.scoring.appearance && !st.scoring.savesPer && !st.scoring.bonus1) return; // النظام الحالي مطبق
    st.scoring = JSON.parse(JSON.stringify(SEED_SCORING));
    st.playerGW = {};
    st.fixtures.filter(f=>f.status==='F').forEach(f=>{ genMatchStats(st,f); });
    st.gws.filter(g=>g.status==='finished').forEach(g=>{ finalizeGWStats(st,g.n); });
    for(const uid in st.teams){
      const t=st.teams[uid];
      (t.history||[]).forEach(h=>{
        const res=TEAM.gwPoints(t,h.gw,st);
        h.pts=res.total; h.benchPts=res.benchPts;
      });
    }
    st.gws.filter(g=>g.status==='finished').forEach(g=>RANKS.recomputeGWRanks(st,g.n));
    this.save();
  },

  /* تطبيق أسعار البذرة (price + startPrice) على اللاعبين بالاسم — عند رفع SEED_PRICE_VER */
  applySeedPrices(){
    const st=this.state;
    const nn=s=>(s||'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,'');
    let n=0;
    SEED_PLAYERS.forEach(t=>{
      const p=st.players.find(x=>x.club===t[0] && nn(x.name)===nn(t[2]));
      if(p && (p.price!==t[3] || p.startPrice!==t[3])){ p.price=t[3]; p.startPrice=t[3]; n++; }
    });
    st.priceVer=SEED_PRICE_VER;
    return n;
  },
  // أي لاعب جديد يُضاف للبذرة يدخل الحالة المحفوظة تلقائياً (بدون مسح الفرق)
  syncPlayers(){
    const st=this.state;
    if(st.fromCloud) return;      // قائمة اللاعبين من نشر المدير — لا تُضاف معرّفات محلية فوقها
    const nn=s=>(s||'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,'');
    let maxId=st.players.reduce((m,p)=>Math.max(m,+String(p.id).replace(/\D/g,'')||0),0);
    let dirty=false;
    SEED_PLAYERS.forEach(t=>{
      if(st.players.some(p=>p.club===t[0] && nn(p.name)===nn(t[2]))) return;
      st.players.push({ id:'p'+(++maxId), club:t[0], pos:t[1], name:t[2], price:t[3], startPrice:t[3],
        shirt:t[4]||0, status:'a', news:'', photo:'' });
      dirty=true;
    });
    if(dirty) this.save();
  },

  /* المدربون وقواعدهم: المفاتيح الجديدة من الكود، والأسعار/التعديلات من المدير تبقى.
     رفع الميزانية (105 ثم 110) يُضاف لرصيد كل فريق مرة واحدة حسب bankBase — انظر COACH_UPGRADE. */
  syncCoaches(){
    const st=this.state; if(!st || typeof COACH_RULES==='undefined') return;
    st.rules = st.rules||{};
    if(!st.rules.coach) st.rules.coach = JSON.parse(JSON.stringify(COACH_RULES));
    else for(const k in COACH_RULES){ if(st.rules.coach[k]===undefined) st.rules.coach[k]=JSON.parse(JSON.stringify(COACH_RULES[k])); }
    let dirty = (typeof COACHES!=='undefined') ? COACHES.seed(st) : false;
    if(typeof COACH_UPGRADE!=='undefined' && (+st.rules.budget||0) > 100 && COACH_UPGRADE.local(st)) dirty=true;
    if(dirty) this.save();
  },

  // بيانات الأندية الثابتة تُقرأ دائماً من SEED_CLUBS حتى لو الحالة محفوظة من قبل
  syncClubs(){
    let dirty=false;
    (this.state.clubs||[]).forEach(c=>{
      const s=SEED_CLUBS.find(x=>x.id===c.id); if(!s) return;
      ['name','short','crest','color','dark','stadium'].forEach(k=>{ if(c[k]!==s[k]){ c[k]=s[k]; dirty=true; } });
    });
    if(dirty) this.save();
  },

  /* ألوان النادي تُؤخذ دائماً من data.js: نسخة السحابة القديمة كانت تُرجع الأزرق للساحل بعد التحميل من الخادم */
  club(id){
    const c=this.state.clubs.find(c=>c.id===id);
    if(c && typeof SEED_CLUBS!=='undefined'){ const s=SEED_CLUBS.find(x=>x.id===id); if(s){ if(c.color!==s.color) c.color=s.color; if(c.dark!==s.dark) c.dark=s.dark; } }
    return c;
  },
  player(id){ return this.state.players.find(p=>p.id===id); },
  user(id){ return this.state.users.find(u=>u.id===id); },
  me(){ return this.state.session ? this.user(this.state.session) : null; },
  myTeam(){ const m=this.me(); return m ? this.state.teams[m.id] : null; },
  gw(n){ return this.state.gws.find(g=>g.n===n); },
  fixturesOf(gw){ return this.state.fixtures.filter(f=>f.gw===gw); },
  pgw(pid,gw){ const p=this.state.playerGW[pid]; return p ? p[gw] : null; },

  playerTotal(pid){
    let t=0; const rows=this.state.playerGW[pid]||{};
    for(const gw in rows) t+=rows[gw].pts;
    return t;
  },
  playerForm(pid){ // متوسط آخر 4 جولات منتهية
    const rows=this.state.playerGW[pid]||{}; const gws=Object.keys(rows).map(Number).sort((a,b)=>b-a).slice(0,4);
    if(!gws.length) return 0;
    return gws.reduce((s,g)=>s+rows[g].pts,0)/gws.length;
  },
  playerStatSum(pid, key){
    let t=0; const rows=this.state.playerGW[pid]||{};
    for(const gw in rows) t+=rows[gw][key]||0;
    return t;
  },
};

/* =========================================================
   بناء الحالة الأولية
   ========================================================= */
function buildSeedState(){
  const clubs = SEED_CLUBS.map(c=>({...c}));
  const players = SEED_PLAYERS.map((t,i)=>({
    id:'p'+(i+1), club:t[0], pos:t[1], name:t[2], price:t[3], startPrice:t[3],
    shirt:t[4]||0, status:'a', news:'', photo:'',
  }));

  const fixtures = buildFixtures();
  const gws = buildGameweeks(fixtures);

  const st = {
    ver:1, clubs, players, fixtures, gws,
    currentGW: 3,
    playerGW: {},
    priceVer: SEED_PRICE_VER,
    scoring: JSON.parse(JSON.stringify(SEED_SCORING)),
    rules: JSON.parse(JSON.stringify(SEED_RULES)),
    users: [], teams: {}, session: null,
    leagues: [ {id:'L1', code:'OVERALL', name:'الترتيب العام — الدوري الكويتي الممتاز', type:'classic', owner:null, members:[], global:true} ],
    bots: [],   // لا مدراء وهميين — الترتيب والدوريات للمشتركين الحقيقيين فقط
    news: SEED_NEWS.map((n,i)=>({id:'n'+(i+1),...n})),
    notifications: {},
    transferStats: {},
    verifyCodes: {},
    liveSpeed: 2,
  };

  // احتساب الجولتين 1 و2 من النتائج الحقيقية
  for(const res of SEED_RESULTS){
    const fx = st.fixtures.find(f=>f.gw===res.gw && f.h===res.h && f.a===res.a);
    fx.hs=res.hs; fx.as=res.as; fx.status='F'; fx.est=!!res.est; fx.venue=res.venue; fx.date=res.date;
    fx.goals = res.goals.map(g=>({min:g[0], scorer:g[1], club:g[2], assist:g[3], pen:g[4], og:!!g[5]}));
    genMatchStats(st, fx);
  }
  for(const n of [1,2]){ finalizeGWStats(st,n); }
  st.gws.find(g=>g.n===1).status='finished';
  st.gws.find(g=>g.n===2).status='finished';
  st.gws.find(g=>g.n===3).status='next';
  return st;
}

/* المباريات: من موقع mfsoccer فقط (MFSYNC.syncFixtures). البذرة تحمل الجولات
   المعروفة كنسخة احتياطية بلا اتصال؛ الجولة التي لم يُنشر جدولها تبقى فارغة ولا تُولَّد. */
function buildFixtures(){
  const rounds = {};
  SEED_RESULTS.forEach(r=>{ (rounds[r.gw]=rounds[r.gw]||[]).push([r.h, r.a, r.date||null]); });
  (typeof SEED_FIXTURES!=='undefined'? SEED_FIXTURES:[]).forEach(([gw,h,a,date])=>{
    (rounds[gw]=rounds[gw]||[]).push([h, a, date||null]);
  });
  const stadium = id => (SEED_CLUBS.find(c=>c.id===id)||{}).stadium||'';
  const fixtures=[];
  Object.keys(rounds).map(Number).sort((a,b)=>a-b).forEach(gw=>{
    rounds[gw].forEach(([h,a,date])=>{
      fixtures.push({ id:fixtureId(gw,h,a), gw, h, a, hs:null, as:null, goals:[],
        venue: stadium(h), date: date||null, status:'U', est:false, live:null });
    });
  });
  return fixtures;
}
function fixtureId(gw,h,a){ return `f${gw}_${h}_${a}`; }
function pairKey(a,b){ return [a,b].sort().join('-'); }

/* مواعيد المباريات تُكتب بتوقيت الكويت بلا منطقة زمنية («2026-09-10T18:40»)؛
   نثبّتها على +03:00 حتى تتطابق المواعيد على كل الأجهزة أياً كانت منطقتها. */
function kwDate(v){
  if(v instanceof Date) return v;
  const str=String(v||'');
  if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(str)) return new Date(str+(str.length===16?':00':'')+'+03:00');
  return new Date(str);
}
/* موعد الإغلاق = بداية أول مباراة بالجولة (التغييرات مفتوحة حتى انطلاقها)؛
   جولة بلا مباريات = بلا موعد (مفتوحة) */
/* التغييرات الحرة بلا حدود حتى موعد أول جولة تُحتسب (الجولة 4) فقط — منصور 2026-09-30: «ما تكون بلا حدود
   بعد ما تبدأ الجولة 4». من الجولة 5: انتقال مجاني واحد أسبوعياً و−4 لكل إضافي. (بين موعد الجولة 4 واحتسابها
   قفل الخادم يمنع أي تعديل أصلاً.) */
function applyFreeRule(st){
  if(!st || !st.rules || typeof SEED_RULES==='undefined') return;
  st.rules.freeChanges = !!SEED_RULES.freeChanges && (+st.currentGW||1) <= (+SEED_RULES.scoringFromGW||1);
}
function computeDeadlines(gws, fixtures){
  gws.forEach(g=>{
    if(g.status==='finished' || g.deadlineManual) return;
    const dates=fixtures.filter(f=>f.gw===g.n && f.date && f.status!=='P').map(f=>kwDate(f.date)).filter(d=>!isNaN(d)).sort((a,b)=>a-b);   /* المؤجلة لا تحدد الموعد */
    if(!dates.length){ g.deadline=null; return; }
    g.deadline=new Date(dates[0]).toISOString();   /* مع بداية أول مباراة، بلا خصم 90 دقيقة */
  });
}
function buildGameweeks(fixtures){
  const gws=[];
  for(let n=1;n<=22;n++) gws.push({ n, deadline:null, status:'future', avg:null, high:null });
  computeDeadlines(gws, fixtures);
  return gws;
}

/* =========================================================
   توليد إحصاءات المباراة من الأحداث الحقيقية
   ========================================================= */
/* الدقيقة المطلقة من (الشوط، الدقيقة) على مقياس مباراة 90 دقيقة.
   ⚠️ قاعدة الفانتسي مقصودة وثابتة (قرار منصور 2026-09-18): المباراة 90 دقيقة،
   والشباك النظيفة ونقطتا المشاركة عند 60 دقيقة — كقاعدة FPL، مهما طال الوقت
   بدل الضائع. الموقع صار منذ 2026-09-17 يعرض الدقائق الحقيقية (90 + بدل ضائع
   الشوطين) وحدّ الشباك النظيفة عنده ثلثا المباراة — وهذا **لا يُنقل إلى هنا**:
   mfsync يستورد التبديل بالشوط والدقيقة فقط ويُسقط خانة «+» عمداً، وadd1/add2
   لا تُستورد أصلاً. لا تُحدِّث هذه الدالة «لتطابق الموقع» — النقاط المنشورة
   للجولات المنتهية محسوبة على هذا المقياس، وتغييره يغيّرها بأثر رجعي. */
const FPL_MATCH_MIN = 90;
function absMinute(h, m){
  const mm = +m || 0;
  /* «بين الشوطين» يُدخل كالشوط الثاني د45، وكان يُحسب 90 فيظهر من خرج
     في الاستراحة وكأنه أكمل المباراة، ومن دخل فيها بدقيقة واحدة — نفس تصحيح الموقع (منصور 2026-09-16) */
  if(+h === 2 && mm === 45) return 45;
  if(+h === 2 && mm < 45) return 45 + mm;
  return mm;
}

/* تصحيح التشكيلة من التبديلات (يعمل على أي مباراة، قديمة أو مستوردة الآن):
   - بديل (b) لا يوجد له «دخول» في التبديلات = لم يلعب → يُحذف من التشكيلة
   - من «دخل» في التبديلات = b حتى لو كُتب أساسياً خطأً
   - من «خرج» وهو غير مذكور = أساسي ناقص من الكشف → s
   يعيد true إذا تغيّر شيء. */
function fixLineupsFromSubs(st, f){
  if(!f.lineups) return false;
  const find=(name,clubId)=>findByNameClub(st,name,clubId);
  let changed=false;
  for(const cid of [f.h,f.a]){
    const lu=f.lineups[cid]; if(!lu) continue;
    const ins=new Set(), outs=new Set();
    (f.subs||[]).filter(s=>s.club===cid).forEach(s=>{
      const pi=s.in? find(s.in,cid):null;  if(pi) ins.add(pi.id);
      const po=s.out? find(s.out,cid):null; if(po) outs.add(po.id);
    });
    for(const pid in lu){
      if(lu[pid]==='b' && !ins.has(pid)){ delete lu[pid]; changed=true; }
      else if(lu[pid]==='s' && ins.has(pid)){ lu[pid]='b'; changed=true; }
    }
    ins.forEach(pid=>{ if(lu[pid]!=='b'){ lu[pid]='b'; changed=true; } });
    outs.forEach(pid=>{ if(!lu[pid]){ lu[pid]='s'; changed=true; } });
  }
  return changed;
}
/* تُطبَّق على كل المباريات المنتهية (بعد التحميل من الجهاز أو السحابة) — بيانات النسخ القديمة
   كانت تُعلِّم كل لاعبي النادي بدلاء؛ هنا تُصحَّح وتُعاد إحصاءاتها بلا تدخل. */
function normalizeFixtures(st){
  let n=0;
  (st.fixtures||[]).forEach(f=>{
    if(f.status!=='F' || !f.lineups) return;
    if(!fixLineupsFromSubs(st,f)) return;
    if(f.stats){ for(const cid in f.stats){ for(const pid in f.stats[cid]){ if(st.playerGW[pid]) delete st.playerGW[pid][f.gw]; } } }
    genMatchStats(st,f); n++;
  });
  return n;
}

/* لاعب انتقل بين ناديين خلال الموسم يحتفظ برقمه ونقاطه؛ exClubs = أنديته السابقة
   حتى تبقى مبارياته القديمة (الأهداف/التبديلات/الكروت باسمه) تُحتسب على ناديه وقتها. */
function playedFor(p, clubId){ return p.club===clubId || (p.exClubs||[]).includes(clubId); }
function findByNameClub(st, name, clubId){
  return st.players.find(p=>p.club===clubId && p.name===name)
      || st.players.find(p=>playedFor(p,clubId) && p.name===name);
}
function genMatchStats(st, fx){
  // كل شيء من بيانات حقيقية: التشكيلة والتبديلات من موقع النتائج
  // + الأهداف/الكروت/الجزاءات/البونص. لا توليد عشوائي.
  /* تدقيق 2026-11-09 (M3): الحدث يحمل معرّف اللاعب (pid) منذ الآن — تغيير الاسم أو اسمان متشابهان في النادي لا يفصل الحدث
     عن صاحبه. الأحداث القديمة بلا معرّف: بالاسم والنادي كما كانت (فلا تتغيّر نقاط أي جولة سابقة) */
  const find=(name,clubId,pid)=>(pid && st.players.find(p=>p.id===pid)) || findByNameClub(st,name,clubId);
  // on/off = دقيقة الدخول والخروج (لحساب الأهداف المستقبلة أثناء وجوده في الملعب)
  const mkRow=(min,on,off)=>({min,on,off,g:0,a:0,cs:0,gc:0,ps:0,pm:0,og:0,yc:0,rc:0,bonus:0,pts:0});
  fx.stats={}; fx.stats[fx.h]={}; fx.stats[fx.a]={};
  for(const clubId of [fx.h, fx.a]){
    const lu=(fx.lineups||{})[clubId]||{};
    for(const pid in lu){
      // أساسي يبدأ بـ90 دقيقة ثم تُقصّ عند خروجه؛ من دخل بديلاً تُضبط دقائقه من التبديلات
      // (بديل مُعلَّم يدوياً بلا تبديل مسجَّل: 30 دقيقة افتراضاً). من ليس في التشكيلة لم يلعب.
      if(lu[pid]==='s') fx.stats[clubId][pid]=mkRow(90,0,90);
      else if(lu[pid]==='b') fx.stats[clubId][pid]=mkRow(30,60,90);
    }
  }
  /* التبديلات: تُحدّد دقائق الخارج والداخل بدقة */
  (fx.subs||[]).forEach(s=>{
    const clubId=s.club; const rows=fx.stats[clubId]; if(!rows) return;
    const at=Math.max(0, Math.min(FPL_MATCH_MIN, absMinute(s.h, s.m)));
    if(s.out){
      const po=find(s.out, clubId, s.outId);
      if(po){
        if(!rows[po.id]) rows[po.id]=mkRow(90,0,90);
        const r=rows[po.id];
        // خرج بعدما دخل بديلاً: دقائقه = الخروج − الدخول
        r.off=at; r.min=Math.max(1, at-(r.on||0));
      }
    }
    if(s.in){
      const pi=find(s.in, clubId, s.inId);
      // من دخل في الدقيقة 90 شارك فعلاً — دقيقة واحدة على الأقل ليأخذ نقطة المشاركة
      if(pi){ if(!rows[pi.id]) rows[pi.id]=mkRow(0,null,null); rows[pi.id].min=Math.max(1, 90-at); rows[pi.id].on=at; rows[pi.id].off=90; }
    }
  });
  const rowFor=(name,clubId,pid)=>{
    const p=find(name,clubId,pid); if(!p) return null;
    const rows=fx.stats[clubId];
    if(!rows[p.id]) rows[p.id]=mkRow(90,0,90); // مساهم غير محدد بالتشكيلة يُحتسب أساسياً
    return rows[p.id];
  };
  (fx.goals||[]).forEach(g=>{
    if(g.og){ const oc=g.club===fx.h?fx.a:fx.h; const r=rowFor(g.scorer,oc,g.scorerId); if(r) r.og++; return; }
    const r=rowFor(g.scorer,g.club,g.scorerId); if(r) r.g++;
    if(g.assist){ const a=rowFor(g.assist,g.club,g.assistId); if(a) a.a++; }
  });
  // كرت لمن ليس في التشكيلة ولا التبديلات (والتشكيلة معروفة): كرت من الدكة — لا مشاركة ولا خصم
  const listed=(name,clubId,pid)=>{ const lu=(fx.lineups||{})[clubId]; if(!lu) return true; const p=find(name,clubId,pid); return !!(p && (lu[p.id] || fx.stats[clubId][p.id])); };
  (fx.cards||[]).forEach(c=>{ if(!listed(c.name,c.club,c.pid)) return; const r=rowFor(c.name,c.club,c.pid); if(!r) return;
    if(c.type==='r'){ if(!c.ann) r.rc++;   /* ann = طرد أُلغي بالاستئناف: لا خصم، لكن دقائقه تنتهي (منصور 2026-12-05) */
      /* الطرد ينهي دقائقه (منصور 2026-09-30): كان المطرود في الدقيقة 10 يأخذ 90 دقيقة وشباكاً نظيفة */
      const cm=Math.min(FPL_MATCH_MIN, +c.min||0); if(cm>0 && (r.off==null || cm<r.off)){ r.off=cm; r.min=Math.max(1, cm-(r.on||0)); } }
    else r.yc++; });
  (fx.pens||[]).forEach(pn=>{ const r=rowFor(pn.name,pn.club,pn.pid); if(!r) return; if(pn.type==='save') r.ps++; else r.pm++; });
  /* البونص لمن شارك فقط (فحص 2026-10-07): كان يصنع صفاً بـ90 دقيقة لمن ليس في التشكيلة فيأخذ مشاركة وشباكاً نظيفة لم يلعبها.
     التشكيلة معروفة → لا بونص لمن لم يلعب؛ غير معروفة → السلوك القديم (يُعتبر أساسياً). */
  (fx.bonus||[]).forEach(b=>{
    const lu=(fx.lineups||{})[b.club]; const p=find(b.name,b.club,b.pid);
    const r = lu ? (p && fx.stats[b.club][p.id]) : rowFor(b.name,b.club,b.pid);
    if(r && (!lu || r.min>0)) r.bonus=(+b.pts||0);
  });
  // بديل له هدف/كرت/جزاء لكن بلا تبديل مسجَّل: شارك فعلاً — دقيقة واحدة على الأقل (لا يُصفَّر)
  for(const clubId of [fx.h, fx.a]){
    for(const pid in fx.stats[clubId]){
      const r=fx.stats[clubId][pid];
      if(r.min===0 && (r.g||r.a||r.yc||r.rc||r.ps||r.pm||r.og)){ r.min=1; r.on=89; r.off=90; }
    }
  }
  /* مباراة جارية: الدقائق تقف عند الدقيقة الحالية (منصور 2026-10-09) — كان الأساسي يُعدّ 90 دقيقة من صافرة البداية
     فتظهر الشباك النظيفة ونقطتا المشاركة من الدقيقة الأولى. الآن الشباك النظيفة والنقطة الثانية من الدقيقة 60 فقط. */
  if(fx.over===false && fx.liveMin!=null){
    const now=Math.max(0, Math.min(FPL_MATCH_MIN, +fx.liveMin||0));
    for(const clubId of [fx.h, fx.a]) for(const pid in fx.stats[clubId]){
      const r=fx.stats[clubId][pid]; const on=r.on||0;
      if(on>now){ r.min=0; r.off=on; continue; }                 /* لم يدخل بعد */
      if(r.off==null || r.off>now){ r.off=Math.max(on, now); r.min=Math.max(r.min>0?1:0, now-on); }
    }
  }
  // الأهداف المستقبلة أثناء وجوده في الملعب، والشباك النظيفة (60+ دقيقة بلا هدف عليه) — كقاعدة FPL
  for(const side of ['h','a']){
    const clubId=fx[side]; const conceded=(side==='h'?fx.as:fx.hs)||0;
    const against=(fx.goals||[]).filter(g=>g.club!==clubId).map(g=>Math.min(FPL_MATCH_MIN, +g.min||0));
    const timed = against.length===conceded && against.every(m=>m>0);
    const rows=fx.stats[clubId];
    for(const pid in rows){
      const r=rows[pid];
      if(timed && r.on!=null) r.gc=against.filter(m=> m>r.on && m<=r.off).length;
      else r.gc=conceded;                       // بلا دقائق للأهداف: تُحسب على الجميع
      r.cs=(r.gc===0 && r.min>=60)?1:0;
    }
  }
  scoreFixture(st, fx);
}

/* جولة مزدوجة (منصور 2026-09-30): فريق يلعب مباراتين في الجولة (مباراة مؤجلة نُقلت إليها).
   نقاط كل مباراة تبقى في fx.stats، وصف اللاعب في الجولة = مجموع مبارياته فيها (كانت الثانية تمحو الأولى). */
const PGW_SUM = ['min','g','a','cs','gc','ps','pm','og','yc','rc','bonus','pts'];
function aggPGW(st, pid, gw){
  const rows=[];
  st.fixtures.forEach(f=>{ if(f.gw!==gw || !f.stats) return; for(const c in f.stats){ const r=f.stats[c] && f.stats[c][pid]; if(r && r.pts!=null) rows.push(r); } });
  if(rows.length<=1) return rows[0]||null;
  const o=Object.assign({}, rows[0], {fx:rows.length});
  PGW_SUM.forEach(k=>{ o[k]=rows.reduce((s,r)=>s+(+r[k]||0),0); });
  return o;
}
function scoreFixture(st, fx){
  const S = k => st.scoring[k] ? st.scoring[k].val : 0;
  for(const clubId of [fx.h, fx.a]){
    const rows = (fx.stats||{})[clubId]||{};
    for(const pid in rows){
      const r=rows[pid]; const p=st.players.find(x=>x.id===pid);
      if(!p) continue;
      // بديل لم يشارك: صفر دقيقة = صفر نقطة، بلا نقطة مشاركة
      if(!(r.min > 0)){
        r.pts = 0;
        st.playerGW[pid] = st.playerGW[pid]||{};
        st.playerGW[pid][fx.gw] = aggPGW(st, pid, fx.gw) || r;
        continue;
      }
      let pts = r.min>=60 ? S('appearance60') : S('appearance');
      pts += r.g*S('goal'+p.pos) + r.a*S('assist');
      if(r.cs){ if(p.pos==='G') pts+=S('csG'); else if(p.pos==='D') pts+=S('csD'); else if(p.pos==='M') pts+=S('csM'); }
      pts += r.ps*S('penSave') + r.pm*S('penMiss') + r.og*S('ownGoal');
      pts += r.rc ? r.rc*S('red') : r.yc*S('yellow');   /* مثل FPL: خصم الطرد يشمل الصفراء (إنذار ثانٍ = −3 لا −4) */
      if((p.pos==='G'||p.pos==='D') && r.min>0) pts += Math.floor((r.gc||0)/2)*S('concededPer2');   /* مثل FPL: كل هدفين وهو في الملعب، مهما كانت دقائقه (منصور 2026-10-09) */
      pts += r.bonus||0;
      r.pts = pts;
      st.playerGW[pid] = st.playerGW[pid]||{};
      st.playerGW[pid][fx.gw] = aggPGW(st, pid, fx.gw) || r;
    }
  }
}

/* تفصيل نقاط لاعب في مباراة، بنداً بنداً — نفس معادلة scoreFixture أعلاه حرفياً
   (لبطاقة «تفصيل النقاط» على طراز FPL). أي تعديل هناك يُعدَّل هنا. */
function explainPoints(st, p, r){
  const S = k => st.scoring[k] ? st.scoring[k].val : 0;
  const rows=[];
  if(!p || !r || !(r.min > 0)) return { rows, total:0, played:false };
  const add=(label,val,pts)=>rows.push({label,val,pts});
  add('الدقائق', r.min, r.min>=60 ? S('appearance60') : S('appearance'));
  if(r.g)  add('الأهداف', r.g, r.g*S('goal'+p.pos));
  if(r.a)  add('صناعة الأهداف', r.a, r.a*S('assist'));
  if(r.cs){ const k = p.pos==='G'?'csG' : p.pos==='D'?'csD' : p.pos==='M'?'csM' : null; if(k) add('شباك نظيفة', 1, S(k)); }
  if((p.pos==='G'||p.pos==='D') && r.min>0 && r.gc) add('أهداف مستقبلة', r.gc, Math.floor(r.gc/2)*S('concededPer2'));
  if(r.ps) add('تصدي لركلة جزاء', r.ps, r.ps*S('penSave'));
  if(r.pm) add('إهدار ركلة جزاء', r.pm, r.pm*S('penMiss'));
  if(r.og) add('هدف عكسي', r.og, r.og*S('ownGoal'));
  if(r.yc && !r.rc) add('بطاقة صفراء', r.yc, r.yc*S('yellow'));   /* مع الطرد تُحسب الحمراء وحدها */
  if(r.rc) add('بطاقة حمراء', r.rc, r.rc*S('red'));
  if(r.bonus) add('نقاط البونص', r.bonus, r.bonus);
  return { rows, total: rows.reduce((s,x)=>s+x.pts,0), played:true };
}

/* متوسط الجولة وأعلى نقاط — من نقاط المشتركين الفعليين.
   قبل احتساب الجولة (أو بلا مشتركين) تبقى null وتُعرض «—». */
function finalizeGWStats(st, gw){
  const g = st.gws.find(x=>x.n===gw);
  if(g) refreshGWSummary(st, gw);
}
function refreshGWSummary(st, gw){
  const g = st.gws.find(x=>x.n===gw); if(!g) return;
  const pts=[];
  for(const uid in (st.teams||{})){
    const h=(st.teams[uid].history||[]).find(x=>x.gw===gw);
    if(h && typeof h.pts==='number') pts.push(h.pts);
  }
  if(st.managerCount) return;                 // المتوسط والأعلى من احتساب الخادم — لا يُستبدل بأرقام هذا الجهاز
  if(!pts.length){ g.avg=null; g.high=null; return; }
  g.avg  = Math.round(pts.reduce((s,p)=>s+p,0)/pts.length);
  g.high = Math.max(...pts);
}

/* =========================================================
   فريق المستخدم: تحقق، نقاط، تبديل تلقائي، كابتن، كروت
   ========================================================= */
const TEAM = {
  /* حد النادي على القائمة كلها (منصور 2026-11-08: «شلون حاط ٤ لاعبين من الكويت» — 7 فرق تجاوزت الحد بانتقالات لأن الفحص كان لكل اختيار وحده).
     يعيد أول نادٍ يتجاوز الحد في القائمة الجديدة وزاد عدده عن القائمة القديمة، أو null.
     نادٍ تجاوز الحد بانتقال لاعب حقيقي بين الأندية (بدر طارق → كاظمة) لا يُعاقب ما دام عدده لا يزيد. */
  clubOver(newSq, oldSq, st){
    st=st||DB.state; const max=+st.rules.maxPerClub||3;
    const cnt=sq=>{ const c={}; (sq||[]).forEach(pid=>{ const p=DB.player(pid); if(p) c[p.club]=(c[p.club]||0)+1; }); return c; };
    const a=cnt(newSq), b=cnt(oldSq);
    for(const c in a) if(a[c]>max && a[c]>(b[c]||0)) return { club:c, n:a[c], max };
    return null;
  },
  validateSquad(squad, st, coachId){
    st = st||DB.state;
    const R = st.rules, errs=[];
    const coach = (coachId && typeof COACHES!=='undefined') ? COACHES.get(st, coachId) : null;
    if(coachId===null && typeof COACHES!=='undefined' && COACHES.enabled(st) && COACHES.rules(st).required) errs.push('اختر مدرباً لفريقك');
    if(squad.length!==R.squadSize) errs.push(`القائمة يجب أن تضم ${R.squadSize} لاعباً (لديك ${squad.length})`);
    const byPos={G:0,D:0,M:0,F:0}, byClub={};
    let cost=0;
    squad.forEach(pid=>{
      const p=DB.player(pid); if(!p){errs.push('لاعب غير موجود'); return;}
      byPos[p.pos]++; byClub[p.club]=(byClub[p.club]||0)+1; cost+=p.price;
    });
    for(const pos in R.posCount) if(byPos[pos]!==R.posCount[pos])
      errs.push(`${POS_AR[pos]}: المطلوب ${R.posCount[pos]} (لديك ${byPos[pos]})`);
    for(const c in byClub) if(byClub[c]>R.maxPerClub)
      errs.push(`الحد الأقصى ${R.maxPerClub} لاعبين من ${DB.club(c).name} (لديك ${byClub[c]})`);
    if(coach) cost+= +coach.price||0;
    if(cost>R.budget+1e-9) errs.push(`تجاوزت الميزانية: ${fmtM(cost)} من ${fmtK(R.budget)}`);
    return { ok:errs.length===0, errs, cost };
  },
  /* تشكيلة تلقائية من قائمة: الأغلى مع احترام القيود (تُستعمل عند اعتماد الفريق وعند الإصلاح) */
  autoXI(squad, st){
    st=st||DB.state;
    const ps=squad.map(pid=>DB.player(pid)).filter(Boolean);
    const best=pos=>ps.filter(p=>p.pos===pos).sort((a,b)=>b.price-a.price);
    const xi=[best('G')[0], ...best('D').slice(0,3), ...best('M').slice(0,3), best('F')[0]].filter(Boolean);
    const rest=ps.filter(p=>!xi.includes(p)&&p.pos!=='G').sort((a,b)=>b.price-a.price);
    for(const p of rest){
      if(xi.length>=11) break;
      const counts={G:0,D:0,M:0,F:0}; xi.forEach(x=>counts[x.pos]++); counts[p.pos]++;
      if(counts[p.pos]<=st.rules.formationMax[p.pos]) xi.push(p);
    }
    const xiIds=xi.map(p=>p.id);
    const bench=squad.filter(pid=>!xiIds.includes(pid));
    bench.sort((a,b)=>((DB.player(a)||{}).pos==='G'?-1:0)-((DB.player(b)||{}).pos==='G'?-1:0) || ((DB.player(b)||{}).price||0)-((DB.player(a)||{}).price||0));
    return { xi:xiIds, bench };
  },

  /* إصلاح ذاتي للفريق: لا لاعب مكرر، ولا لاعب في التشكيلة والدكة معاً، وكل لاعب من القائمة في مكان واحد.
     يُطبَّق عند التحميل والحفظ وعلى الخادم لكل مشترك. يعيد true إذا غُيّر شيء. */
  normalize(team, st){
    st=st||DB.state; if(!team) return false;
    // قائمة اللاعبين ليست المنشورة (فشل التحميل) ولاعب غير معروف في الفريق: لا نحذفه — قد يكون لاعباً أُضيف لاحقاً
    /* تدقيق 2026-11-09 (H2): قائمة لاعبين قديمة على الجهاز كانت تحذف لاعباً جديداً من الفريق وتعيد بناء التشكيلة بالسعر ثم تُرفع.
       لاعب غير معروف = نقص على هذا الجهاز لا في الفريق: لا نلمس الفريق إطلاقاً (كان الشرط على !fromCloud فقط) */
    if((team.squad||[]).some(pid=>pid && !DB.player(pid))) return false;
    const before=JSON.stringify([team.squad,team.xi,team.bench,team.cap,team.vice]);
    const squad=[]; (team.squad||[]).forEach(pid=>{ if(pid && DB.player(pid) && !squad.includes(pid)) squad.push(pid); });
    team.squad=squad;
    if(!squad.length){ team.xi=[]; team.bench=[]; team.cap=null; team.vice=null; return before!==JSON.stringify([team.squad,team.xi,team.bench,team.cap,team.vice]); }
    let xi=[]; (team.xi||[]).forEach(pid=>{ if(squad.includes(pid) && !xi.includes(pid)) xi.push(pid); });
    let bench=[]; (team.bench||[]).forEach(pid=>{ if(squad.includes(pid) && !xi.includes(pid) && !bench.includes(pid)) bench.push(pid); });
    squad.forEach(pid=>{ if(!xi.includes(pid) && !bench.includes(pid)) bench.push(pid); });
    if(xi.length!==11 || !this.validateXI(xi, st).ok){
      // تشكيلة ناقصة أو غير صالحة بعد إزالة التكرار: نعيد بناءها تلقائياً من القائمة
      const a=this.autoXI(squad, st); xi=a.xi; bench=a.bench;
    }
    // الحارس البديل أول الدكة دائماً؛ ترتيب البدلاء الآخرين كما اختاره المشترك
    bench=[...bench.filter(p=>(DB.player(p)||{}).pos==='G'), ...bench.filter(p=>(DB.player(p)||{}).pos!=='G')];
    team.xi=xi; team.bench=bench;
    if(!xi.includes(team.cap)) team.cap=[...xi].sort((a,b)=>DB.player(b).price-DB.player(a).price)[0]||null;
    if(!xi.includes(team.vice) || team.vice===team.cap) team.vice=[...xi].filter(p=>p!==team.cap).sort((a,b)=>DB.player(b).price-DB.player(a).price)[0]||null;
    return before!==JSON.stringify([team.squad,team.xi,team.bench,team.cap,team.vice]);
  },
  validateXI(xi, st){
    st=st||DB.state; const R=st.rules, errs=[];
    if(xi.length!==11) errs.push('التشكيلة الأساسية 11 لاعباً');
    const byPos={G:0,D:0,M:0,F:0};
    xi.forEach(pid=>{ const p=DB.player(pid); if(p) byPos[p.pos]++; });
    for(const pos of ['G','D','M','F']){
      if(byPos[pos]<R.formationMin[pos]) errs.push(`تشكيلة غير صالحة: الحد الأدنى ${R.formationMin[pos]} ${POS_AR[pos]}`);
      if(byPos[pos]>R.formationMax[pos]) errs.push(`تشكيلة غير صالحة: الحد الأقصى ${R.formationMax[pos]} ${POS_AR[pos]}`);
    }
    return { ok:errs.length===0, errs, formation:`${byPos.D}-${byPos.M}-${byPos.F}` };
  },

  /* نقاط فريق في جولة منتهية — تبديل تلقائي + كابتن + كروت */
  /* مركز لاعب لمشترك بعينه في جولة بعينها (منصور 2026-10-23): كنول p92 صار مهاجماً في نسخ قديمة على الأجهزة خلال
     الجولة 6 فاشتراه مشتركان مكان مهاجم — نقاطه لهما في الجولة 6 فقط تُحسب كمهاجم، ولغيرهما كلاعب وسط، وبعدها وسط للجميع.
     يُستنتج من سجل الصفقات (دخل p92 في الجولة 6 وخرج مهاجم) فلا يُكتب شيء في بيانات المشتركين. */
  POS_OV:{6:{p92:'F'}},
  posFor(team, pid, gw, st){
    st=st||DB.state; const p=st.players.find(x=>x.id===pid); if(!p) return null;
    const ov=(this.POS_OV[gw]||{})[pid]; if(!ov || ov===p.pos || !team) return p.pos;
    const pos=id=>(st.players.find(x=>x.id===id)||{}).pos;
    const bought=(team.transfers||[]).some(x=>+x.gw===+gw && x.in===pid && pos(x.out)===ov);
    return bought ? ov : p.pos;
  },
  /* فرق النقاط إذا حُسب لاعب بمركز آخر (نفس معادلة scoreFixture: الأهداف والشباك النظيفة والأهداف المستقبلة) */
  posDelta(st, r, from, to){
    if(!r || !(r.min>0) || from===to) return 0;
    const S=k=>st.scoring[k]?st.scoring[k].val:0, cs=q=>q==='G'?S('csG'):q==='D'?S('csD'):q==='M'?S('csM'):0, gc=q=>(q==='G'||q==='D')?Math.floor((r.gc||0)/2)*S('concededPer2'):0;
    return (r.g||0)*(S('goal'+to)-S('goal'+from)) + (r.cs?cs(to)-cs(from):0) + gc(to)-gc(from);
  },
  gwPoints(team, gw, st, opts){
    st=st||DB.state; opts=opts||{};
    const picks = team.gwPicks[gw];
    if(!picks) return { total:0, rows:[], benchPts:0, chip:null, capName:'', hits:picks?0:0, coach:null };
    const S=k=>st.scoring[k].val;
    const pts = pid => { const r=DB.pgw(pid,gw); if(!r) return 0; const ov=this.POS_OV[gw]&&this.POS_OV[gw][pid] ? this.posFor(team,pid,gw,st) : null;
      return ov ? r.pts + this.posDelta(st, r, (DB.player(pid)||{}).pos, ov) : r.pts; };
    const played = pid => { const r=DB.pgw(pid,gw); return r && r.min>0; };
    // مباشر: لاعب لم تُلعب مباراة ناديه بعد يبقى في التشكيلة (لا تبديل تلقائي ولا نقل شارة الكابتن)
    const fxOf = clubId => st.fixtures.find(f=>f.gw===gw && (f.h===clubId||f.a===clubId));
    /* التبديل التلقائي ونقل الشارة عند نهاية الجولة فقط (منصور 2026-10-09، مثل FPL): ما دامت في الجولة مباراة لم تنتهِ
       (لم تُلعب، أو status 'F' وهي جارية over=false) يبقى كل لاعب في مكانه — ومنهم من جلس على الدكة في مباراة انتهت
       (يوسف ناصر كابتن بصفر حتى تُحتسب الجولة ثم ينزل وتنتقل الشارة للنائب). المؤجلة 'P' لا تؤخّر الاحتساب. */
    const roundOpen = !!opts.live && st.fixtures.some(f=>f.gw===gw && f.status!=='P' && (f.status!=='F' || f.over===false));
    const pending = pid => roundOpen && !!DB.player(pid);

    let xi=[...picks.xi].filter(pid=>DB.player(pid)), bench=[...picks.bench].filter(pid=>DB.player(pid));
    const chip = picks.chip;

    // تبديل تلقائي بناءً على المشاركة الحقيقية (من تشكيلة موقع النتائج)
    if(chip!=='benchboost'){
      for(let i=0;i<xi.length;i++){
        if(played(xi[i]) || pending(xi[i])) continue;
        const p = DB.player(xi[i]);
        for(let b=0;b<bench.length;b++){
          const bp = DB.player(bench[b]);
          if(!played(bench[b]) || pending(bench[b])) continue;
          if(p.pos==='G' && bp.pos!=='G') continue;
          if(p.pos!=='G' && bp.pos==='G') continue;
          const trial=[...xi]; trial[i]=bench[b];
          if(TEAM.validateXI(trial, st).ok){ const tmp=xi[i]; xi[i]=bench[b]; bench[b]=tmp; break; }
        }
      }
    }
    // الكابتن، وإن لم يشارك فالنائب
    const capUsed = (played(picks.cap) || pending(picks.cap)) ? picks.cap : ((played(picks.vice) || pending(picks.vice))? picks.vice : null);
    const mult = chip==='triplecap' ? 3 : 2;

    let total=0; const rows=[];
    xi.forEach(pid=>{
      let p_=pts(pid);
      let isCap = capUsed===pid;
      const eff = isCap ? p_*mult : p_;
      total+=eff;
      rows.push({pid, pts:p_, eff, cap:isCap, bench:false});
    });
    let benchPts=0;
    bench.forEach(pid=>{
      const p_=pts(pid); benchPts+=p_;
      if(chip==='benchboost') total+=p_;
      rows.push({pid, pts:p_, eff:chip==='benchboost'?p_:0, cap:false, bench:true});
    });
    /* الوايلد كارد والضربة الحرة يلغيان خصم انتقالات الجولة كلها، حتى ما نُفّذ قبل تفعيل الكرت — مثل FPL
       (منصور 2026-10-18: «فريق ابو» فعّل Free Hit بعد 8 صفقات فبقي عليه -28) */
    const hits = (chip==='freehit' || chip==='wildcard') ? 0 : (picks.hits||0);
    total -= hits;
    // المدرب: خانة مستقلة، لا يتأثر بالكابتن ولا بالدكة القوية
    let coach=null;
    if(picks.coach && typeof COACH!=='undefined'){ const cp=COACH.points(st, picks.coach, gw); coach={ id:picks.coach, ...cp }; total+=cp.total; }
    return { total, rows, benchPts, chip, hits, coach, capName: (capUsed && DB.player(capUsed))? DB.player(capUsed).name : '—' };
  },

  /* تدقيق 2026-11-09 (H9): تفصيل الجولة كما احتُسب فعلاً (يُحفظ مع السجل det: [معرّف، نقاط، فعلية، كابتن، دكة]) —
     صفحة النقاط تعرضه بدل إعادة الحساب، فلا يختلف الرقم عن التفصيل بعد أي تصحيح لاحق */
  detOf(res){ return (res && res.rows || []).map(r=>[r.pid, +r.pts||0, +r.eff||0, r.cap?1:0, r.bench?1:0]); },
  fromHistory(hist, gw, picks, st){
    st=st||DB.state; const h=(hist||[]).find(x=>+x.gw===+gw); if(!h || !Array.isArray(h.det) || !h.det.length) return null;
    /* det صفوف [pid,pts,eff,cap,bench] (كتابة الخادم REST) أو نص "pid|pts|eff|cap|bench" (كتابة المتصفح: الـSDK يرفض المصفوفات المتداخلة، 2026-12-02) */
    const rows=h.det.map(d=>typeof d==='string'? d.split('|').map((x,i)=>i?+x:x) : d).map(([pid,pts,eff,cap,bench])=>({pid, pts:+pts||0, eff:+eff||0, cap:!!+cap, bench:!!+bench}));
    let coach=null; if(picks && picks.coach && typeof COACH!=='undefined'){ try{ const cp=COACH.points(st, picks.coach, gw); coach={ id:picks.coach, ...cp }; }catch(e){} }
    const capRow=rows.find(r=>r.cap); const capP=capRow && DB.player(capRow.pid);
    return { total:+h.pts||0, rows, benchPts:+h.benchPts||0, chip:h.chip||null, hits:+h.hits||0, coach, capName: capP? capP.name : '—', stored:true };
  },
  totalPoints(team, st){
    st=st||DB.state;
    return (team.history||[]).reduce((s,h)=>s+h.pts,0);
  },
  /* اختيارات الجولة كما هي الآن في الفريق — تُستعمل عند الاحتساب إذا لم تُلتقط لقطة على الجهاز
     (بعد الموعد يرفض الخادم أي تعديل، فالتشكيلة المحفوظة عنده هي عين الاختيارات المقفلة) */
  picksFrom(team){
    return { xi:[...(team.xi||[])], bench:[...(team.bench||[])], cap:team.cap||null, vice:team.vice||null,
      chip:team.activeChip||null, hits:+team.pendingHits||0, coach:team.coach||null };
  },
  teamValue(team){
    const coach = (team.coach && typeof COACHES!=='undefined') ? COACHES.get(DB.state, team.coach) : null;
    return team.squad.reduce((s,pid)=>s+((DB.player(pid)||{}).price||0),0) + (coach? +coach.price||0 : 0);
  },
};

/* =========================================================
   الترتيب العام — بين المشتركين الحقيقيين فقط.
   لا مجتمع وهمي ولا مدراء مولّدون: كل رقم هنا مبني على نقاط
   لاعبين فعليين، فإذا كان المشتركون ثلاثة فالترتيب «من 3».
   ========================================================= */
const RANKS = {
  finishedGWs(st){ return st.gws.filter(g=>g.status==='finished').map(g=>g.n); },

  /* عدد المشتركين الذين لهم فريق فعلي */
  population(st){ return st.managerCount || Object.keys(st.teams||{}).length; },

  /* مجموع نقاط كل مشترك */
  userTotals(st){
    return Object.keys(st.teams||{}).map(uid=>({
      id: uid,
      total: (st.teams[uid].history||[]).reduce((s,h)=>s+(h.pts||0), 0)
    }));
  },

  /* يعيد ترقيم ترتيب الجولة للجميع دفعة واحدة، مع معالجة التعادل */
  recomputeGWRanks(st, gw){
    const rows=[];
    for(const uid in (st.teams||{})){
      const h=(st.teams[uid].history||[]).find(x=>x.gw===gw);
      if(h) rows.push(h);
    }
    rows.sort((a,b)=>(b.pts||0)-(a.pts||0));
    let prev=null, rank=0;
    rows.forEach((h,i)=>{ if(prev===null || h.pts<prev){ rank=i+1; prev=h.pts; } h.rank=rank; });
    refreshGWSummary(st, gw);
    return rows.length;
  },
  /* الترتيب العام بمجموع النقاط */
  overallRank(st, userTotal){
    const all=this.userTotals(st);
    if(!all.length) return {rank:'-', of:0};
    return {rank: all.filter(x=>x.total>userTotal).length+1, of: all.length};
  },

  /* ترتيب جولة واحدة — من السجل المحفوظ لا من توليد عشوائي */
  gwRank(st, userPts, gw){
    let of=0, better=0;
    for(const uid in (st.teams||{})){
      const h=(st.teams[uid].history||[]).find(x=>x.gw===gw);
      if(!h) continue;
      of++; if(h.pts>userPts) better++;
    }
    return of? {rank:better+1, of} : {rank:'-', of:0};
  },
};

/* =========================================================
   ملكية اللاعبين والانتقالات المحاكاة
   ========================================================= */
const MARKET = {
  /* نسبة التملّك: من فرق المشتركين الفعليين على الخادم (يحسبها المدير وينشرها:
     تلقائياً عند فتحه اللعبة، وعند كل احتساب، ومن زر «تحديث التملّك»).
     بلا سحابة إطلاقاً (تجربة محلية): من فرق هذا الجهاز. لا أرقام مولَّدة. */
  ownership(pid){
    const st=DB.state;
    if(st.managerCount>0 && st.own) return Math.round(((st.own[pid]||0)/st.managerCount)*1000)/10;
    if(typeof CLOUD!=='undefined' && CLOUD.ready) return 0;   // متصل لكن لم تُنشر بعد: لا نُظهر أرقام جهاز واحد
    const users=Object.keys(st.teams||{}); if(!users.length) return 0;
    const real=users.filter(uid=>(st.teams[uid].squad||[]).includes(pid) || st.teams[uid].coach===pid).length;
    return Math.round(real/users.length*1000)/10;
  },
  /* دخول/خروج اللاعب في آخر جولة محتسبة — من صفقات المشتركين الحقيقية */
  transferCounts(pid){
    const t=((DB.state.transferStats||{})[pid])||{in:0,out:0};
    return { in:+t.in||0, out:+t.out||0 };
  },
  /* عتبة تغيّر السعر: صافي 3% من المشتركين (3 على الأقل) — كانت 5% (منصور 2026-10-12: لا لاعب وصلها في الجولة 4) */
  threshold(st){
    st=st||DB.state;
    const n=Math.max(1, st.managerCount||Object.keys(st.teams||{}).length||1);
    return Math.max(3, Math.ceil(n*0.03));
  },
  /* نادٍ لم يلعب في الجولة (مباراته مؤجلة/بلا نتيجة): لاعبوه لا ينخفض سعرهم (منصور 2026-10-20 «الاعبين الي مالعبوا هالجوله لا ينزلون اسعارهم») */
  idleClubs(st, gw){
    const fx=(st.fixtures||[]).filter(f=>f.gw===gw), out=new Set(); if(!fx.length) return out;
    (st.clubs||[]).forEach(c=>{ const id=c.id||c; if(!fx.some(f=>(f.h===id||f.a===id) && f.status==='F')) out.add(id); });
    return out;
  },
  applyPriceChanges(st, gw){
    const changes=[]; const thr=this.threshold(st), idle=gw ? this.idleClubs(st, gw) : new Set();
    st.players.forEach(p=>{
      const tc=this.transferCounts(p.id);
      const net=tc.in-tc.out;
      if(net>=thr){ p.price=Math.round((p.price+st.rules.priceRise)*10)/10; changes.push({p,d:+st.rules.priceRise}); }
      else if(net<=-thr && p.price>3.5 && !idle.has(p.club)){ p.price=Math.round((p.price-st.rules.priceDrop)*10)/10; changes.push({p,d:-st.rules.priceDrop}); }
    });
    return changes;
  },
};

/* =========================================================
   صعوبة المباريات (FDR)
   ========================================================= */
const FDR = {
  rate(oppId, isHome){
    const s = DB.club(oppId).strength - (isHome?0.3:0);
    /* ثلاث درجات فقط (منصور 2026-10-08): سهلة / متوسطة / صعبة — lvl يبقى على مقياس 1..5 (1·3·5) لألوان fdr-l* ومعدّل avgNext */
    if(s>=4.2) return {lvl:5, label:'صعبة'};
    if(s>=2.9) return {lvl:3, label:'متوسطة'};
    return {lvl:1, label:'سهلة'};
  },
  next(clubId, n){
    const st=DB.state;
    return st.fixtures
      .filter(f=>(f.h===clubId||f.a===clubId) && f.status==='U')
      .sort((a,b)=>a.gw-b.gw || String(a.date||'~').localeCompare(String(b.date||'~'))).slice(0,n||5)
      .map(f=>{
        const home=f.h===clubId; const opp=home?f.a:f.h;
        return { gw:f.gw, opp, home, ...this.rate(opp,home) };
      });
  },
  /* القادمة مع المؤجلة في جولتها (منصور 2026-10-10: «تكتب الجولة الخامسة مؤجلة» حتى يفهم المستخدم أنه لن يلعب فيها).
     FDR.next يبقى للمعدّلات والترتيب؛ هذه للعرض فقط */
  upcoming(clubId, n){
    const st=DB.state, cur=+st.currentGW||1;
    return st.fixtures
      .filter(f=>(f.h===clubId||f.a===clubId) && (f.status==='U' || (f.status==='P' && f.gw>=cur)))
      .sort((a,b)=>a.gw-b.gw || String(a.date||'~').localeCompare(String(b.date||'~'))).slice(0,n||5)
      .map(f=>{
        const home=f.h===clubId; const opp=home?f.a:f.h;
        return { gw:f.gw, opp, home, postponed:f.status==='P', ...this.rate(opp,home) };
      });
  },
  /* كل مباريات النادي في جولته القادمة (منصور 2026-12-08: المؤجلات الثلاث في الجولة 11 = مباراتان في جولة واحدة) —
     المؤجلة تظهر فقط إن لم تكن له مباراة غيرها في الجولة */
  nextGW(clubId){
    const all=this.upcoming(clubId,99); if(!all.length) return [];
    const g=all.filter(x=>x.gw===all[0].gw), on=g.filter(x=>!x.postponed);
    return on.length ? on : g.slice(0,1);
  },
  avgNext(clubId, n){
    const fx=this.next(clubId,n||3);
    if(!fx.length) return 3;
    return fx.reduce((s,f)=>s+f.lvl,0)/fx.length;
  },
};

/* =========================================================
   محاكاة البث المباشر
   ========================================================= */
const LIVE = {
  timer:null,
  running(){ return !!DB.state.fixtures.find(f=>f.status==='L'); },

  startGW(gw){
    const st=DB.state;
    // انطلاق الجولة = قفل التشكيلات: لقطة اختيارات كل الفرق
    for(const uid in st.teams){
      const team=st.teams[uid];
      if(team.squad.length && !team.gwPicks[gw]) GWADMIN.snapshotPicks(team, gw);
    }
    st.fixtures.filter(f=>f.gw===gw && f.status==='U').forEach(f=>{
      f.status='L'; f.hs=0; f.as=0; f.goals=[];
      f.live={min:0, events:[]};
      f.stats = this.initLiveStats(st,f);
    });
    const g=st.gws.find(x=>x.n===gw); if(g) g.status='live';
    DB.save();
    this.run();
  },
  initLiveStats(st,f){
    const stats={};
    for(const side of ['h','a']){
      const clubId=f[side];
      const squad=st.players.filter(p=>p.club===clubId && p.status==='a');
      const byPos=pos=>squad.filter(p=>p.pos===pos).sort((a,b)=>b.price-a.price);
      const xi=[byPos('G')[0],...byPos('D').slice(0,4),...byPos('M').slice(0,4),...byPos('F').slice(0,2)].filter(Boolean);
      if(xi.length<11){
        for(const p of squad.filter(x=>!xi.includes(x)&&x.pos!=='G').sort((a,b)=>b.price-a.price)){
          if(xi.length>=11) break; xi.push(p);
        }
      }
      const rows={};
      xi.forEach(p=>{ rows[p.id]={min:0,g:0,a:0,cs:0,gc:0,sv:0,ps:0,pm:0,og:0,yc:0,rc:0,bonus:0,bps:0,pts:0,basePts:0}; });
      stats[clubId]=rows;
    }
    return stats;
  },
  run(){
    if(this.timer) clearInterval(this.timer);
    this.timer=setInterval(()=>this.tick(), 1800);
  },
  stop(){ if(this.timer){clearInterval(this.timer); this.timer=null;} },

  tick(){
    const st=DB.state;
    const liveFx=st.fixtures.filter(f=>f.status==='L');
    if(!liveFx.length){ this.stop(); return; }
    liveFx.forEach(f=>{
      const adv = st.liveSpeed + Math.floor(Math.random()*2);
      f.live.min=Math.min(95, f.live.min+adv);
      const m=f.live.min;
      // تحديث الدقائق
      for(const side of ['h','a']){
        const rows=f.stats[f[side]];
        for(const pid in rows) rows[pid].min=Math.min(90,m);
      }
      // أحداث
      const hStr=DB.club(f.h).strength+0.35, aStr=DB.club(f.a).strength;
      const total=hStr+aStr;
      if(Math.random() < 0.055*adv/2){
        const homeGoal = Math.random() < hStr/total;
        this.liveGoal(st,f,homeGoal?'h':'a',m);
      }
      if(Math.random()<0.02*adv/2) this.liveCard(st,f,m);
      if(m>=93){ this.finishMatch(st,f); }
      else this.rescore(st,f);
    });
    DB.save();
    if(typeof APP!=='undefined') APP.onLiveTick();
  },
  liveGoal(st,f,side,min){
    const clubId=f[side];
    const rows=f.stats[clubId];
    const pids=Object.keys(rows).filter(pid=>DB.player(pid).pos!=='G');
    const weights=pids.map(pid=>{ const p=DB.player(pid); return p.pos==='F'?5:p.pos==='M'?3:1; });
    const scorer=weightedPick(pids,weights);
    rows[scorer].g++;
    let assist=null;
    if(Math.random()<0.65){
      const others=pids.filter(x=>x!==scorer);
      assist=weightedPick(others, others.map(pid=>DB.player(pid).pos==='M'?3:2));
      rows[assist].a++;
    }
    if(side==='h') f.hs++; else f.as++;
    // شباك الخصم
    const oppRows=f.stats[side==='h'?f.a:f.h];
    for(const pid in oppRows) oppRows[pid].gc++;
    f.goals.push({min, scorer:DB.player(scorer).name, club:clubId, assist: assist?DB.player(assist).name:null, pen:Math.random()<0.12});
    f.live.events.push({min, type:'goal', text:`هدف! ${DB.player(scorer).name} (${DB.club(clubId).name})${assist? ' — صناعة '+DB.player(assist).name:''}`});
  },
  liveCard(st,f,min){
    const side=Math.random()<0.5?'h':'a';
    const rows=f.stats[f[side]];
    const pids=Object.keys(rows).filter(pid=>rows[pid].rc===0);
    if(!pids.length) return;
    const pid=pids[Math.floor(Math.random()*pids.length)];
    if(rows[pid].yc===1 && Math.random()<0.3){ rows[pid].rc=1; f.live.events.push({min,type:'red',text:`طرد ${DB.player(pid).name}`}); }
    else if(rows[pid].yc===0){ rows[pid].yc=1; f.live.events.push({min,type:'yellow',text:`إنذار ${DB.player(pid).name}`}); }
  },
  rescore(st,f){
    // شباك نظيفة مؤقتة + تصديات الحارس
    for(const side of ['h','a']){
      const conceded = side==='h'?f.as:f.hs;
      const rows=f.stats[f[side]];
      for(const pid in rows){
        const r=rows[pid];
        r.cs = (conceded===0 && r.min>=60)?1:0;
      }
      const gk=Object.keys(rows).find(pid=>DB.player(pid).pos==='G');
      if(gk) rows[gk].sv=conceded+Math.floor(f.live.min/25);
    }
    scoreFixture(st,f);
  },
  finishMatch(st,f){
    f.status='F';
    f.live.min=90;
    for(const side of ['h','a']){
      const rows=f.stats[f[side]];
      for(const pid in rows) rows[pid].min=Math.min(90,rows[pid].min);
    }
    this.rescore(st,f);
    f.live.events.push({min:90,type:'ft',text:`صافرة النهاية: ${DB.club(f.h).name} ${f.hs} - ${f.as} ${DB.club(f.a).name}`});
  },
};
function weightedPick(items, weights){
  const tot=weights.reduce((a,b)=>a+b,0);
  let r=Math.random()*tot;
  for(let i=0;i<items.length;i++){ r-=weights[i]; if(r<=0) return items[i]; }
  return items[items.length-1];
}

/* =========================================================
   إدارة الجولات: قفل، احتساب، ترحيل
   ========================================================= */
const GWADMIN = {
  /* المنضم بعد إغلاق الجولة (منصور 2026-10-09: «يسوي فريق للجولة الخامسة ما يشارك بالرابعة»):
     فريقه يبدأ من الجولة التالية (joinedGW = الحالية + 1) — يُحفظ على الخادم فوراً، ولا نقاط له في الجولة الجارية */
  lateJoiner(team, st){ st=st||DB.state; return !!(team && +team.joinedGW > st.currentGW && !((team.gwPicks||{})[st.currentGW]) && !(team.history||[]).length); },
  /* قفل تعديل التشكيلة (الكابتن والدكة): بعد الموعد، إلا لمن فريقه يبدأ من الجولة التالية */
  editLocked(team, st){ st=st||DB.state; return this.deadlinePassed(st.currentGW) && !this.lateJoiner(team, st); },
  /* إنهاء الجولة الحالية على هذا الجهاز: تثبيت الحالة + أسعار + الترحيل.
     نقاط المشتركين وترحيل فرقهم يقوم بهما CLOUD.finalizeForAll على الخادم؛
     agg = خلاصته (المتوسط، الأعلى، التملّك، الصفقات، عدد المشتركين). */
  finalize(gw, agg){
    const st=DB.state;
    const fxs=st.fixtures.filter(f=>f.gw===gw);
    if(!fxs.length) return { ok:false, err:`لا يمكن إغلاق الجولة ${gw} — لم يصدر جدولها بعد (المباريات تُسحب من mfsoccer).` };
    // اللعبة واقعية: لا احتساب قبل إدخال كل النتائج الحقيقية
    const pending=fxs.filter(f=>f.status!=='P' && (f.status!=='F' || f.over===false));   /* جارية = لم تنتهِ بعد؛ المؤجلة (P) لا تمنع الإغلاق — تُنقل لجولة موعدها الجديد */
    if(pending.length){
      return { ok:false, err:`لا يمكن إغلاق الجولة — ${pending.length} مباريات بلا نتيجة. اسحبها من mfsoccer أو أدخلها من «النتائج والإحصاءات» أولاً.` };
    }
    const g=st.gws.find(x=>x.n===gw); g.status='finished';
    if(typeof STANDINGS!=='undefined') STANDINGS.snapshot(st, gw);   // ترتيب الجولة المرجعي لنقاط المدرب (لا يتغيّر بتعديل لاحق)

    // فرق هذا الجهاز (ضيف أو بلا اتصال): تُحتسب محلياً ما لم يكن الخادم رحّلها
    const scored={};
    for(const uid in st.teams){
      const team=st.teams[uid];
      if(team.joinedGW>gw) continue;
      if((team.rolledGW||0)>=gw) continue;
      if(!team.gwPicks[gw]) this.snapshotPicks(team, gw);
      if(!(team.history||[]).some(h=>h.gw===gw)){
        const res=TEAM.gwPoints(team, gw, st);
        team.history=team.history||[];
        team.history.push({gw, pts:res.total, benchPts:res.benchPts, rank:0, chip:res.chip, hits:res.hits});
        scored[uid]=res.total;
      }
      this.rollover(team, gw, st);
    }
    RANKS.recomputeGWRanks(st, gw);
    if(agg){
      if(agg.avg!=null)  g.avg=agg.avg;
      if(agg.high!=null) g.high=agg.high;
      if(agg.own)        st.own=agg.own;
      if(agg.board)      st.board=agg.board;
      if(agg.count!=null) st.managerCount=agg.count;
      if(agg.transfers)  st.transferStats=agg.transfers;
    }
    for(const uid in scored){
      const h=(st.teams[uid].history||[]).find(x=>x.gw===gw);
      const rk = h && h.rank ? ` (ترتيب الجولة ${h.rank.toLocaleString('ar')} من ${RANKS.population(st).toLocaleString('ar')})` : '';
      NOTIF.push(uid,'points',`احتُسبت الجولة ${gw}: ${scored[uid]} نقطة${rk}`);
    }
    // أسعار — من صافي صفقات المشتركين الحقيقية
    const changes=MARKET.applyPriceChanges(st, gw);
    for(const uid in st.teams){
      changes.slice(0,6).forEach(ch=>{
        if(st.teams[uid].squad.includes(ch.p.id))
          NOTIF.push(uid,'price',`${ch.d>0?'ارتفع':'انخفض'} سعر ${ch.p.name} إلى ${fmtK(ch.p.price)}`);
      });
    }
    // الجولة التالية (وفي آخر جولة بالموسم تبقى الحالية منتهية)
    const ng=st.gws.find(x=>x.n===gw+1);
    if(ng){ st.currentGW=gw+1; ng.status='next'; }
    applyFreeRule(st);
    this.refreshDeadlines(st);
    DB.save();
    return { ok:true, changes:changes.length };
  },
  /* ترحيل فريق بعد احتساب جولة: كروت وخصومات وانتقالات مجانية والضربة الحرة.
     يُطبَّق على الخادم لكل مشترك، ومحلياً لفرق الجهاز. لا يتكرر (rolledGW). */
  /* لقطة الفريق كما بدأ الجولة — تُؤخذ قبل أول صفقة (لاعب أو مدرب) في الجولة. الضربة الحرة المفعّلة بعدها
     تعتبر صفقات الجولة كلها من ضمنها وترجع الفريق لهذه اللقطة بعد الجولة (منصور 2026-10-18: «ترجع نفس الجولة الرابعة») */
  snapStart(team, st){
    st=st||DB.state;
    if(team.activeChip || (team.gwStart && team.gwStart.gw===st.currentGW)) return;
    team.gwStart={gw:st.currentGW, squad:[...(team.squad||[])], xi:[...(team.xi||[])], bench:[...(team.bench||[])],
      cap:team.cap||null, vice:team.vice||null, bank:+team.bank||0, coach:team.coach||null, coachSince:team.coachSince||null};
  },
  /* منصور 2026-11-09 (عزيز: الكابتن الثلاثي ومباراة الكابتن تأجلت): الكرت لا يُحسب مستخدماً إن ألغى التأجيل أثره —
     الكابتن الثلاثي: مباراة الكابتن مؤجلة (لم يلعب ناديه في الجولة) ولم يأخذ النائب المضاعفة (لم يلعب).  الحساب نفسه لا يتغيّر — فقط الكرت يعود متاحاً (ويُسجَّل في chipRefunds) */
  chipVoided(picks, gw, st){
    st=st||DB.state; if(!picks || !picks.chip) return false;
    const P=pid=>(st.players||[]).find(x=>x.id===pid);
    const postponed=pid=>{ const p=P(pid); if(!p) return false;
      const fx=(st.fixtures||[]).filter(f=>f.gw===gw && (f.h===p.club||f.a===p.club));
      return fx.length>0 && !fx.some(f=>f.status==='F') && fx.some(f=>f.status==='P'); };
    const mins=pid=>{ const r=((st.playerGW||{})[pid]||{})[gw]; return r ? (+r.min||0) : 0; };
    if(picks.chip==='triplecap') return !!picks.cap && postponed(picks.cap) && !(picks.vice && mins(picks.vice)>0);
    /* منصور 2026-11-09: «only triple captain return the chip» — الدكة القوية لا تُعاد بسبب التأجيل */
    return false;
  },
  rollover(team, gw, st){
    st=st||DB.state;
    if((team.rolledGW||0)>=gw) return team;
    const picks=(team.gwPicks||{})[gw];
    if(picks && picks.chip==='freehit' && team.fhBackup){
      team.squad=team.fhBackup.squad; team.xi=team.fhBackup.xi; team.bench=team.fhBackup.bench;
      team.cap=team.fhBackup.cap; team.vice=team.fhBackup.vice; team.bank=team.fhBackup.bank;
      if('coach' in team.fhBackup){ team.coach=team.fhBackup.coach; team.coachSince=team.fhBackup.coachSince; }
    }
    team.fhBackup=null; team.fhCancel=null; team.gwStart=null; team.chipHits=null; team.chipFt=null;
    // الكرت يُحسب مستخدماً هنا فقط (بعد احتساب الجولة) — قبلها يمكن إلغاؤه بلا خسارة
    const freeGW = typeof SEED_RULES!=='undefined' && !!SEED_RULES.freeChanges && gw <= (+SEED_RULES.scoringFromGW||1);   /* جولة التغييرات الحرة */
    if(picks && picks.chip && !(freeGW && picks.chip==='wildcard') && !this.chipVoided(picks, gw, st)){ team.usedChips=team.usedChips||{}; team.usedChips[picks.chip]=(team.usedChips[picks.chip]||0)+1; }   /* الوايلد كارد بلا أثر في جولة حرة — لا يُستهلك */
    else if(picks && picks.chip && this.chipVoided(picks, gw, st)) (team.chipRefunds ??= []).push({gw, chip:picks.chip});
    team.activeChip=null;
    team.pendingHits=0;
    /* نهاية الفترة الحرة: الجميع يبدأ بانتقال مجاني واحد (كـFPL بعد الجولة الأولى) — لا رصيد متراكم من فترة بلا حدود */
    team.ft = freeGW ? st.rules.freeTransfers : Math.min(st.rules.maxSavedTransfers, (+team.ft||0)+st.rules.freeTransfers);
    team.rolledGW=gw;
    return team;
  },
  /* خلاصة الاحتساب من فرق هذا الجهاز فقط — عند غياب السحابة (تجربة محلية) */
  localAgg(st, gw){
    const own={}, transfers={}; const pts=[]; let count=0;
    for(const uid in st.teams){
      const t=st.teams[uid]; if(!(t.squad||[]).length) continue;
      count++;
      t.squad.forEach(pid=>{ own[pid]=(own[pid]||0)+1; });
      if(t.coach) own[t.coach]=(own[t.coach]||0)+1;
      (t.transfers||[]).filter(x=>x.gw===gw).forEach(x=>{
        transfers[x.in]=transfers[x.in]||{in:0,out:0}; transfers[x.in].in++;
        transfers[x.out]=transfers[x.out]||{in:0,out:0}; transfers[x.out].out++;
      });
      if(t.joinedGW<=gw){ const picks=t.gwPicks[gw]||TEAM.picksFrom(t); pts.push(TEAM.gwPoints({...t, gwPicks:{[gw]:picks}}, gw, st).total); }
    }
    return { count, own, transfers,
      avg: pts.length? Math.round(pts.reduce((a,b)=>a+b,0)/pts.length) : null,
      high: pts.length? Math.max(...pts) : null };
  },
  snapshotPicks(team, gw){
    team.gwPicks[gw]=TEAM.picksFrom(team); team.gwPicks[gw].at=new Date().toISOString();   /* وقت اللقطة — snapOK */
    if(gw < (DB.state.currentGW||gw)){ team.gwPicks[gw].chip=null; team.gwPicks[gw].hits=0; }   // جولة سابقة: الكرت الحالي ليس لها
    team.pendingHits=0;
  },
/* منصور 2026-11-29 «مابي ينعاد»: 20 مشتركاً احتُسبت الجولة 9 على لقطة قديمة أخذتها أجهزتهم أثناء التوقف (جدول قديم ظنّ الموعد مرّ).
     اللقطة تُعتمد لجولة لم تُعتمد بعد فقط إذا أُخذت بعد موعدها (at ≥ deadline)؛ غير ذلك = الفريق المقفل نفسه (الخادم يرفض أي تعديل بعد الموعد). */
  snapOK(p, gw, st){
    if(!p) return false; st = st || DB.state;
    const g=(st.gws||[]).find(x=>x.n===gw); if(!g || g.status==='finished') return true;
    const dl=Date.parse(g.deadline||''); return !!(p.at && dl && Date.parse(p.at) >= dl);
  },
  deadlinePassed(gw){
    const g=DB.gw(gw); if(!g || !g.deadline) return false;   // جولة بلا جدول = مفتوحة
    return new Date() > new Date(g.deadline);
  },
  /* الجولة جارية: مرّ موعدها (أو لُعبت مباراة منها) ولم تُعتمد بعد */
  inProgress(gw){
    const g=DB.gw(gw); if(!g || g.status==='finished') return false;
    const fx=DB.state.fixtures.filter(f=>f.gw===gw); if(!fx.length) return false;
    return this.deadlinePassed(gw) || fx.some(f=>f.status==='F');
  },
  refreshDeadlines(st){ st=st||DB.state; computeDeadlines(st.gws, st.fixtures); },
};
/* snapStart تُعرَّف في GWADMIN لكن الواجهة تستدعيها TEAM.snapStart (منذ 1513cac): كان «تنفيذ» الصفقات يفشل بخطأ صامت لكل المشتركين (2026-10-20) */
if(typeof TEAM!=='undefined' && !TEAM.snapStart) TEAM.snapStart = (team, st) => GWADMIN.snapStart(team, st);

/* =========================================================
   إشعارات
   ========================================================= */
const NOTIF = {
  push(uid, type, text){
    const st=DB.state;
    st.notifications[uid]=st.notifications[uid]||[];
    st.notifications[uid].unshift({id:'nt'+Date.now()+Math.random().toString(36).slice(2,6), ts:new Date().toISOString(), type, text, read:false});
    if(st.notifications[uid].length>60) st.notifications[uid].length=60;
  },
  mine(){ const m=DB.me(); return m? (DB.state.notifications[m.id]||[]) : []; },
  unread(){ return this.mine().filter(n=>!n.read).length; },
  markAll(){ this.mine().forEach(n=>n.read=true); DB.save(); },
};

/* =========================================================
   المصادقة (محلية — للتجربة)
   ========================================================= */
const AUTH = {
  hash(s){ let h=5381; for(let i=0;i<s.length;i++) h=((h<<5)+h+s.charCodeAt(i))|0; return 'h'+(h>>>0).toString(36); },
  /* وضع بدون تسجيل دخول: حساب محلي تلقائي */
  guest(){
    const st=DB.state;
    const id='u1local';
    // الضيف دائماً حساب الجهاز «المدرب» — لا يرث فريق مشترك سجّل خروجه
    if(!st.users.find(u=>u.id===id))
      st.users.push({id, username:'المدرب', email:'local@kwfantasy', pass:'', teamName:'فريقي',
        avatar:'', verified:true, created:new Date().toISOString(), admin:false});
    if(st.teams[id]){ st.session=id; DB.save(); return; }
    st.teams[id]={ squad:[],xi:[],bench:[],cap:null,vice:null,bank:st.rules.budget,ft:st.rules.freeTransfers,
      usedChips:{},activeChip:null,joinedGW:st.currentGW,history:[],transfers:[],gwPicks:{},pendingHits:0 };
    st.session=id;
    NOTIF.push(id,'welcome',`أهلاً بك! كوّن فريقك قبل موعد إغلاق الجولة ${st.currentGW}.`);
    DB.save();
  },
  /* الحسابات على Firebase: كلمة المرور لا تمرّ بكودنا ولا تُخزَّن عندنا،
     والحساب يتبع صاحبه على كل أجهزته. */
  cloudUp(){ return typeof CLOUD!=='undefined' && CLOUD.ready; },

  async signup(username,email,pass,teamName){
    if(!this.cloudUp()) return {ok:false, err:'تعذّر الاتصال بالخادم — حاول بعد قليل'};
    const r = await CLOUD.signup(email, pass, username, teamName);
    return r;                       // الجلسة تُلتقط من onAuthStateChanged
  },

  async login(email,pass){
    if(!this.cloudUp()) return {ok:false, err:'تعذّر الاتصال بالخادم — حاول بعد قليل'};
    return await CLOUD.login(email, pass);
  },

  async logout(){
    if(this.cloudUp()) await CLOUD.logout();
    DB.state.session=null; DB.save();
  },

  /* حذف الحساب نهائياً — شرط App Store 5.1.1(v). التنفيذ في CLOUD،
     وهنا نمسح ما بقي على الجهاز بعد نجاحه. */
  async deleteAccount(password){
    if(!this.cloudUp()) return {ok:false, err:'تعذّر الاتصال بالخادم — حاول بعد قليل'};
    const r = await CLOUD.deleteAccount(password);
    if(r.ok){ DB.state.session=null; try{ DB.save(); }catch(e){} }
    return r;
  },

  /* بأي طريقة سجّل دخوله — تحدّد هل نطلب كلمة المرور أم نافذة Google */
  provider(){ return this.cloudUp() ? CLOUD.providerId() : 'password'; },

  async apple(){
    if(!this.cloudUp()) return {ok:false, err:'تعذّر الاتصال بالخادم — حاول بعد قليل'};
    return await CLOUD.appleLogin();
  },

  /* استعادة كلمة المرور: رسالة حقيقية من Firebase لا رمز محلي */
  async forgot(email){
    if(!this.cloudUp()) return {ok:false, err:'تعذّر الاتصال بالخادم'};
    return await CLOUD.resetEmail(email);
  },

  /* توثيق البريد يتم برسالة Firebase؛ نكتفي بتحديث الحالة محلياً */
  async refreshVerified(){
    if(!this.cloudUp() || !CLOUD.user) return false;
    try{ await CLOUD.user.reload(); }catch(e){}
    const m=DB.me();
    if(m && CLOUD.user){ m.verified = !!CLOUD.user.emailVerified; DB.save(); }
    return !!(CLOUD.user && CLOUD.user.emailVerified);
  },
  async resendVerify(){
    if(!this.cloudUp() || !CLOUD.user) return {ok:false, err:'لا توجد جلسة'};
    try{ await CLOUD.user.sendEmailVerification(); return {ok:true}; }
    catch(e){ return {ok:false, err:CLOUD.errAr(e)}; }
  },
};

/* =========================================================
   الدوريات الخاصة
   ========================================================= */
/* النادي المفضل (منصور 2026-10-08): كل مشترك يختاره مرة واحدة، ولكل نادٍ دوري عام لمشجعيه.
   يُخزَّن في حقل الملف avatar بصيغة 'fav:QAD' — حقل يسمح به Firestore للمشترك في كل وقت (قبل الإغلاق وبعده) بلا تعديل القواعد.
   ترتيب دوري النادي = لقطة الترتيب العام (meta/own board، تحمل fav لكل صف) مصفّاة بالنادي — بلا قراءات إضافية. */
/* حقل avatar يحمل الاثنين: 'fav:QAD' ثم اختيارياً '|' + صورة البروفايل (data:image/jpeg;base64 مصغّرة 200px، ~10KB) — منصور 2026-10-08.
   لقطة الترتيب board لا تحمل الصورة (fav فقط)، فلا تكبر. */
const AV = {
  parse(av){ av=String(av||''); const i=av.indexOf('|'); const head=i<0? av : av.slice(0,i), img=i<0? '' : av.slice(i+1);
    const m=/^fav:([A-Z]{3})$/.exec(head);
    return { fav: m? m[1] : null, img: (/^data:image\/(jpeg|png|webp);base64,/.test(img) && img.length<150000)? img : '' }; },
  make(fav, img){ return (fav? 'fav:'+fav : '') + (img? '|'+img : ''); },
  img(av){ return this.parse(av).img; },
};
/* صور البروفايل المصغّرة لجداول الترتيب: مستند واحد meta/avatars (ينشره المدير مع لقطة الترتيب) — قراءة واحدة كل 10 دقائق، ومخزّنة على الجهاز */
const PICS = {
  map:null, at:0, busy:false, CK:'kwf_avpics',
  of(uid){
    const m=DB.me();
    if(m && uid===m.id){ const mine=AV.img(m.avatar); if(mine) return mine; }
    if(typeof MODERATION!=='undefined' && MODERATION.isBlocked(uid)) return '';
    if(!this.map){ try{ const c=JSON.parse(localStorage.getItem(this.CK)||'null'); this.map=(c&&c.map)||{}; }catch(e){ this.map={}; } }
    return this.map[uid] || '';
  },
  async refresh(){
    if(this.busy || typeof CLOUD==='undefined' || !CLOUD.ready) return;
    if(this.at && Date.now()-this.at < 10*60000) return;
    this.busy=true; this.at=Date.now();
    const d=await CLOUD.loadPics();
    if(d && d.map){ this.map=d.map; try{ localStorage.setItem(this.CK, JSON.stringify({map:d.map, at:d.at})); }catch(e){} if(typeof APP!=='undefined' && APP.route==='leagues') APP.render(); }
    this.busy=false;
  },
};
const FAV = {
  of(av){ return AV.parse(av).fav; },
  mine(){ const m=DB.me(); return m? this.of(m.avatar) : null; },
  league(club){ const c=DB.club(club); return c? {id:'FAV_'+club, fav:club, name:c.name, type:'classic', global:false, code:''} : null; },
  async set(club){
    const m=DB.me(); if(!m || !DB.club(club)) return false;
    m.avatar=AV.make(club, AV.img(m.avatar)); DB.save();
    if(typeof CLOUD!=='undefined' && CLOUD.user) return await CLOUD.saveMyTeam({avatar:m.avatar});
    return true;
  },
};

const LEAGUES = {
  /* جولة H2H واحدة: أزواج بالترتيب المعطى؛ العدد الفردي = الأخير يواجه «المتوسط» (متوسط نقاط أعضاء الدوري في الجولة، كـFPL)
     — كان يبقى بلا مباراة كل جولة (فحص 2026-10-07) */
  h2hRound(order, score){
    const res=(A,a,b)=>{ if(a>b){A.w++;A.h2hPts+=3;} else if(a<b){A.l++;} else {A.d++;A.h2hPts+=1;} };
    for(let i=0;i+1<order.length;i+=2){ const A=order[i],B=order[i+1], a=score(A), b=score(B); res(A,a,b); res(B,b,a); }
    if(order.length%2===1 && order.length>1){ const L=order[order.length-1];
      const avg=Math.floor(order.reduce((s,r)=>s+score(r),0)/order.length); res(L, score(L), avg); }
  },
  /* مواجهات H2H وترقيم المراكز على صفوف جاهزة من السحابة */
  decorate(rows, lg){
    if(lg.type!=='h2h') { rows.sort((a,b)=>b.total-a.total); this.movement(rows, lg); return rows; }
    const st=DB.state;
    rows.forEach(r=>{r.w=0;r.d=0;r.l=0;r.h2hPts=0;});
    const done=RANKS.finishedGWs(st).filter(g=>g>=(lg.createdGW||1) && g>=(st.rules.scoringFromGW||1));
    const byId={}; rows.forEach(r=>byId[r.id]=r);
    done.forEach(gw=>{
      const order=[...rows].sort((a,b)=>hashStr(a.id+gw)-hashStr(b.id+gw));
      const at=(r)=>{ const t=DB.state.teams[r.id]; const h=t&&(t.history||[]).find(x=>x.gw===gw);
                      return h? h.pts : (r.hist? (r.hist.find(x=>x.gw===gw)||{}).pts||0 : 0); };
      this.h2hRound(order, at);
    });
    rows.sort((a,b)=>b.h2hPts-a.h2hPts || b.total-a.total);
    rows.forEach((r,i)=>{ r.rank=i+1; r.move=0; });
    return rows;
  },

  /* مخزن الدوريات القادمة من السحابة — تُحدَّث بلا تزامن ثم يُعاد الرسم */
  cloud: { list:null, rows:{}, board:null, at:0, busy:false },
  online(){ return typeof CLOUD!=='undefined' && CLOUD.ready && !!CLOUD.user; },

  /* نسخة محلية من آخر قراءة: تُعرض فوراً عند فتح الدوريات ثم تُحدَّث من الخادم في الخلفية */
  CK:'kwf_leagues_cache',
  restore(){
    if(this.cloud.list || !this.online()) return false;
    try{
      const c=JSON.parse(localStorage.getItem(this.CK)||'null');
      if(!c || c.uid!==CLOUD.user.uid) return false;
      this.cloud.list=c.list||[]; this.cloud.board=c.board||[]; this.cloud.rows=c.rows||{}; this.cloud.at=0;
      return true;
    }catch(e){ return false; }
  },
  removeLocal(id){
    if(this.cloud.list) this.cloud.list=this.cloud.list.filter(l=>l.id!==id);
    delete this.cloud.rows[id];
    if(this.online()) this.persist();
  },
  persist(){
    try{ localStorage.setItem(this.CK, JSON.stringify({uid:CLOUD.user.uid, at:Date.now(), list:this.cloud.list, board:this.cloud.board, rows:this.cloud.rows})); }catch(e){}
  },

  async refresh(force){
    if(!this.online()) return;
    if(this.restore() && typeof APP!=='undefined' && APP.route==='leagues') APP.render();   // المحلية أولاً
    if(this.cloud.busy){ if(!force) return; while(this.cloud.busy) await new Promise(r=>setTimeout(r,120)); }
    if(!force && this.cloud.at && Date.now()-this.cloud.at < 45000) return;
    this.cloud.busy = true;
    try{
      const [list, board] = await Promise.all([CLOUD.myLeagues(), CLOUD.leaderboard(200)]);
      this.cloud.list = list || [];
      this.cloud.board = board || [];
      const rows = {};
      for(const lg of this.cloud.list) rows[lg.id] = await CLOUD.leagueRows(lg);
      this.cloud.rows = rows;
      this.cloud.at = Date.now();
      this.persist();
    }catch(e){ console.warn('leagues refresh failed', e); }
    this.cloud.busy = false;
    if(typeof APP!=='undefined' && APP.route==='leagues') APP.render();
  },

  byId(id){
    if(String(id).startsWith('FAV_')) return FAV.league(String(id).slice(4));
    return DB.state.leagues.find(l=>l.id===id) || (this.cloud.list||[]).find(l=>l.id===id) || null;
  },
  /* دوري جديد/انضمام: يُضاف للقائمة فوراً بلا انتظار قراءة كل الدوريات من الخادم */
  addLocal(lg){
    this.cloud.list = this.cloud.list || [];
    if(!this.cloud.list.some(l=>l.id===lg.id)) this.cloud.list.push(lg);
    this.cloud.at = 0;                       // القراءة التالية تُحدّث الصفوف
  },
  /* حركة الترتيب: المركز الآن مقابل المركز قبل آخر جولة محتسبة (من سجل كل مشترك) */
  movement(rows, lg){
    const st=DB.state;
    const done=RANKS.finishedGWs(st).filter(g=>lg.global || g>=(lg.createdGW||1));
    const last=done.length? Math.max(...done) : 0;
    const rankOf=(arr,key)=>{ const sorted=[...arr].sort((a,b)=>b[key]-a[key]); let prev=null, rank=0; const out={};
      sorted.forEach((r,i)=>{ if(prev===null || r[key]<prev){ rank=i+1; prev=r[key]; } out[r.id]=rank; }); return out; };
    rows.forEach(r=>{
      const hist=r.hist || ((st.teams[r.id]||{}).history||[]).filter(h=>lg.global||h.gw>=(lg.createdGW||1));
      r.prevTotal = hist.filter(h=>h.gw<last).reduce((s,h)=>s+(h.pts||0),0);
      r.playedLast = hist.some(h=>h.gw===last);
    });
    const now=rankOf(rows,'total'), before=rankOf(rows,'prevTotal');
    rows.forEach(r=>{ r.rank=now[r.id]; r.prevRank=before[r.id]; r.move = (last && done.length>1)? (r.prevRank-r.rank) : 0; });
    return rows;
  },
  genCode(){ const c='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<6;i++) s+=c[Math.floor(Math.random()*c.length)]; return s; },
  create(name,type){
    const st=DB.state; const m=DB.me(); if(!m) return null;
    const lg={id:'lg'+Date.now().toString(36), code:this.genCode(), name, type:type||'classic', owner:m.id, members:[m.id], createdGW:st.currentGW, global:false};
    st.leagues.push(lg); DB.save();
    return lg;
  },
  join(code){
    const st=DB.state; const m=DB.me(); if(!m) return {ok:false,err:'سجّل الدخول أولاً'};
    const lg=st.leagues.find(l=>l.code===code.trim().toUpperCase() && !l.global);
    if(!lg) return {ok:false,err:'رمز الدوري غير صحيح'};
    if(lg.members.includes(m.id)) return {ok:false,err:'أنت عضو في هذا الدوري'};
    lg.members.push(m.id); DB.save();
    return {ok:true, lg};
  },
  /* أُلغيت: كانت تحشو الدوري بمدراء وهميين. الدوريات الآن مشتركون حقيقيون فقط. */
  addBots(){ /* no-op */ },
  table(lg){
    const st=DB.state;
    if(this.online()){
      this.refresh();
      // الترتيب العام من لوحة الخادم، والدوري الخاص من مستندات أعضائه
      const cloudRows = lg.global ? this.cloud.board : this.cloud.rows[lg.id];
      if(cloudRows) return this.decorate(cloudRows.map(r=>({...r})), lg);
    }
    const rows=[];
    lg.members.forEach(mid=>{
      const u=DB.user(mid); const team=st.teams[mid];
      if(!u || !team) return;                    // أعضاء وهميون قدامى يُتجاهلون
      const hist=(team.history||[]).filter(h=>lg.global||h.gw>=lg.createdGW);
      const total=hist.reduce((s,h)=>s+h.pts,0);
      const last=hist.length? hist[hist.length-1].pts:0;
      rows.push({id:mid,name:u.username,teamName:u.teamName,total,last,isBot:false});
    });
    // H2H: نقاط 3/1/0 بالمواجهات حسب نقاط الجولة
    if(lg.type==='h2h'){
      rows.forEach(r=>{r.w=0;r.d=0;r.l=0;r.h2hPts=0;});
      const done=RANKS.finishedGWs(st).filter(g=>g>=lg.createdGW && g>=(st.rules.scoringFromGW||1));
      done.forEach(gw=>{
        const scores={};
        rows.forEach(r=>{
          const team=st.teams[r.id]; const h=(team.history||[]).find(x=>x.gw===gw); scores[r.id]=h?h.pts:0;
        });
        // اقتران حسب الترتيب داخل الجولة
        const order=[...rows].sort((a,b)=>hashStr(a.id+gw)-hashStr(b.id+gw));
        this.h2hRound(order, r=>scores[r.id]);
      });
      rows.sort((a,b)=>b.h2hPts-a.h2hPts || b.total-a.total);
      rows.forEach((r,i)=>{ r.rank=i+1; r.move=0; });
    } else {
      rows.sort((a,b)=>b.total-a.total);
      this.movement(rows, lg);
    }
    return rows;
  },
  mine(){
    const m=DB.me(); if(!m) return [];
    if(this.online()){
      this.refresh();                                   // تحديث في الخلفية
      const glob = DB.state.leagues.filter(l=>l.global);
      return glob.concat(this.cloud.list || []);
    }
    return DB.state.leagues.filter(l=>l.global || l.members.includes(m.id));
  },
};
