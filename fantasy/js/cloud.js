/* =========================================================
   السحابة — حسابات وفرق ودوريات مشتركة على Firebase
   يُحمَّل قبل engine.js في index.html.

   البنية في Firestore (نفس مشروع الموقع mfsoccer-c7ee4):

     fantasy/{season}                  ← حالة اللعبة: القواعد والنقاط والجولات
     fantasy/{season}/meta/players     ← اللاعبون وأسعارهم
     fantasy/{season}/rounds/{gw}      ← مباريات الجولة بإحصاءاتها
     fantasy/{season}/managers/{uid}   ← المشترك: ملفه وفريقه وسجله
     fantasy/{season}/leagues/{id}     ← الدوريات الخاصة

   من يكتب ماذا:
     - حالة اللعبة والجولات: المدير وحده
     - ملف المشترك وفريقه: صاحبه وحده
     - سجل النقاط (history/total): المدير وحده عند احتساب الجولة،
       حتى لا يستطيع أحد كتابة نقاطه بنفسه
   ========================================================= */
'use strict';

const CLOUD = {
  CFG: {
    apiKey: "AIzaSyD_ZzAE4HEKPIuAKCmta8tzN5KOa8IUfuo",
    /* نطاقنا لا نطاق Firebase الوسيط: المتصفحات تعزل تخزين
       النطاقات، فكانت حالة الدخول تضيع بين التحويل والعودة
       («missing initial state»). netlify.toml يمرّر /__/auth/*. */
    authDomain: "mfsoccer.com",
    projectId: "mfsoccer-c7ee4",
    storageBucket: "mfsoccer-c7ee4.firebasestorage.app",
    messagingSenderId: "574478199897",
    appId: "1:574478199897:web:dbd2b7dae6384503ea9548"
  },
  /* من يملك النشر والاحتساب — نفس نموذج الموقع الرئيسي:
     المالك، أو محرّر مفعّل في seasons/staff. مطابق لـ isFanAdmin
     في firestore.rules، فلا تظهر صلاحية هنا يرفضها الخادم. */
  OWNER_UID: "iiTgVfDryXNLb9IrOyLkkNMHDxq2",
  SEASON: "2026-2027",

  db: null, auth: null, user: null,
  ready: false,            // تهيّأت المكتبة والاتصال
  admin: false,            // الحساب الحالي مدير
  state: 'init',           // init | ready | offline
  _listeners: [],

  /* ---------- تهيئة ---------- */
  init(){
    if(typeof firebase === 'undefined'){ this.state='offline'; return false; }
    try{
      // الموقع الرئيسي قد يكون هيّأ التطبيق مسبقاً في نفس الصفحة
      if(!firebase.apps || !firebase.apps.length) firebase.initializeApp(this.CFG);
      this.auth = firebase.auth();
      this.db   = firebase.firestore();
      try{ this.db.settings({ experimentalAutoDetectLongPolling:true, merge:true }); }catch(e){}
      this.boundOps();
      /* الجلسة تبقى محفوظة على الجهاز (سفاري أحياناً يفقدها بلا هذا) */
      try{ this.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); }catch(e){}
      this.ready = true; this.state='ready';
      /* لو رجعنا من دخول Google عبر إعادة توجيه، التقط النتيجة (وأي خطأ مفهوم) */
      this.auth.getRedirectResult().catch(()=>{});
      this.auth.onAuthStateChanged(u => this._onAuth(u));
      return true;
    }catch(e){ console.warn('cloud init failed', e); this.state='offline'; return false; }
  },

  /* لا شيء يعلق بلا نهاية (منصور 2026-10-09: «وايد اشياء قاعده تعلق»): كل قراءة/كتابة Firestore في الصفحة
     تُرفض بخطأ deadline-exceeded إن لم يرد الخادم خلال المهلة — كل المستدعين أصلاً في try/catch فيظهر خطأ
     مفهوم («الشبكة بطيئة») ويرجع الزر بدل «جارٍ…» للأبد. الكتابة نفسها تبقى في طابور Firestore وتُرسل لما يرجع الاتصال. */
  /* batch: كتابة دفعة الاحتساب (100–200 فريق بسجلاتها) تأخذ أكثر من 30 ث — مهلة 30 ث كانت تقطع احتساب كل جولة في منتصفه
     (يُكتب جزء ويتوقف الباقي — الجولة 8: 800 من 1458 مشتركاً) — منصور 2026-11-09 */
  OP_MS: { docGet:15000, queryGet:25000, write:30000, batch:240000, adminWrite:120000 },
  boundOps(){
    const fs = firebase.firestore; if(!fs || fs.__bounded) return; fs.__bounded = true;
    const lim = (p, ms, what) => new Promise((res, rej) => {
      if(typeof ms === 'function') ms = ms();
      const t = setTimeout(() => { const e = new Error('timeout: '+what); e.code = 'deadline-exceeded'; rej(e); }, ms);
      Promise.resolve(p).then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
    });
    const wrap = (C, name, ms) => {
      const P = C && C.prototype; if(!P || typeof P[name] !== 'function') return;
      const orig = P[name];
      P[name] = function(...a){ return lim(orig.apply(this, a), ms, (C.name||'')+'.'+name); };
      if(C === fs.Query && name === 'get')
        /* الاستعلام من الخادم دائماً: بلا اتصال كان Firestore يعيد ما في ذاكرة الجهاز بصمت (ملف المشترك وحده) —
           فحُسب الترتيب الحي «1 / 1» ومتوسط 0 على جهاز المدير (2026-10-09). فشل صريح أفضل من نتيجة ناقصة. */
        P[name] = function(o){ return lim(orig.call(this, o || {source:'server'}), ms, 'Query.get'); };
    };
    const M = this.OP_MS;
    wrap(fs.DocumentReference, 'get', M.docGet);
    wrap(fs.Query, 'get', M.queryGet);
    /* المدير ينشر مستندات كبيرة (حالة اللعبة، لقطة الترتيب، اللاعبون) تأخذ أكثر من 30 ث — مهلة دقيقتين له وحده */
    const wMs = () => (this.admin ? M.adminWrite : M.write);
    ['set','update','delete'].forEach(n => wrap(fs.DocumentReference, n, wMs));
    wrap(fs.CollectionReference, 'add', M.write);
    wrap(fs.WriteBatch, 'commit', M.batch);
  },

  async _onAuth(u){
    this.user = u || null;
    this.admin = false;
    if(u){
      if(u.uid === this.OWNER_UID) this.admin = true;
      else {
        // فريق العمل مخزّن كخريطة داخل seasons/staff تماماً كالموقع الرئيسي
        try{
          const s = await this.db.collection('seasons').doc('staff').get();
          const m = (s.exists && s.data().members) || {};
          const me = m[u.uid];
          this.admin = !!(me && me.role==='editor' && me.active===true && me.perm!=='matches');   // «محرر» = تحرير مباريات الموقع فقط (2026-10-19)
        }catch(e){ /* اللاعب العادي لا يقرأ هذا المستند — يبقى غير مدير */ }
      }
    }
    this.authResolved = true;
    this._listeners.forEach(fn=>{ try{ fn(u); }catch(e){ console.warn(e); } });
  },
  /* لا يُستدعى المستمع بـnull قبل أن يحسم Firebase الجلسة — وإلا يُهيَّأ فريق ضيف ويُرفع فوق فريق الحساب */
  onAuth(fn){ this._listeners.push(fn); if(this.authResolved) fn(this.user); },

  /* ---------- مسارات ---------- */
  root(){ return this.db.collection('fantasy').doc(this.SEASON); },
  managers(){ return this.root().collection('managers'); },
  leaguesCol(){ return this.root().collection('leagues'); },
  round(gw){ return this.root().collection('rounds').doc(String(gw)); },
  /* نسخة كاتب الجولات (منصور 2026-12-15): قاعدة Firestore ترفض كتابة rounds/<gw> بلا cv>=2 — فجهاز مدير بنسخة قديمة مخزّنة
     (بلا حماية البونص) لا يستطيع محو بونص الخادم. ارفعه فقط مع تغيير يستلزم حجب الأجهزة القديمة. */
  ROUND_CV: 2,
  playersDoc(){ return this.root().collection('meta').doc('players'); },
  liveDoc(){ return this.root().collection('meta').doc('live'); },
  ownDoc(){ return this.root().collection('meta').doc('own'); },
  picsDoc(){ return this.root().collection('meta').doc('avatars'); },   // صور البروفايل المصغّرة (40px) لمن رفع صورة فقط — لجداول الترتيب        // التملّك ولقطة الترتيب العام — مستند مستقل حتى لا يُعاد تحميل اللعبة كل ساعة      // نقاط الجولة الجارية لكل المشتركين — ينشرها المدير
  lockDoc(){ return this.root().collection('meta').doc('lock'); },

  /* ---------- قفل الجولة ----------
     مستند صغير تقرؤه قواعد الأمان: بعد الموعد يرفض الخادم أي تعديل
     على التشكيلة، فلا يكفي أن يكون القفل في الواجهة. */
  async publishLock(st){
    const g = (st.gws||[]).find(x=>x.n===st.currentGW);
    if(!g) return {ok:false, err:'لا توجد جولة حالية'};
    // جولة بلا جدول بعد (mfsoccer لم ينشره): لا موعد — تبقى مفتوحة على الخادم إلى أن يصدر
    const has = !!g.deadline;
    const dl = has ? new Date(g.deadline) : new Date('2099-01-01T00:00:00Z');
    const body = {
      gw: st.currentGW,
      deadline: firebase.firestore.Timestamp.fromDate(dl),
      deadlineISO: g.deadline || null,
      provisional: !has,
      open: g.status !== 'finished',
      updated: new Date().toISOString()
    };
    const r = await this.race(this.lockDoc().set(body));
    return r.ok ? {ok:true, gw:body.gw, deadline:g.deadline} : {ok:false, err:'تعذّر نشر موعد الإغلاق'};
  },

  /* الموعد كما يراه الخادم — الواجهة تستعمله حتى لا تعتمد على ساعة الجهاز */
  async readLock(){
    try{
      const s = await this.lockDoc().get();
      return s.exists ? s.data() : null;
    }catch(e){ return null; }
  },

  /* Firestore يطبّق الكتابة محلياً فوراً لكن الوعد ينتظر الخادم،
     فبلا اتصال يبقى معلقاً — نسابقه بمهلة كما يفعل الموقع الرئيسي. */
  race(p, ms){
    return Promise.race([
      p.then(v=>({ok:true, v})).catch(err=>({ok:false, err})),
      new Promise(r=>setTimeout(()=>r({ok:false, timeout:true}), ms||9000))
    ]);
  },

  /* ---------- المصادقة ---------- */
  async signup(email, pass, username, teamName){
    if(!this.ready) return {ok:false, err:'السحابة غير متاحة — تأكد من الاتصال'};
    email=String(email||'').trim().toLowerCase();
    username=String(username||'').trim(); teamName=String(teamName||'').trim();
    if(!email || !pass || !username || !teamName) return {ok:false, err:'كل الحقول مطلوبة'};
    if(pass.length < 6) return {ok:false, err:'كلمة المرور 6 أحرف على الأقل'};
    const clash = await this.usernameConflict(username, null);
    if(clash) return {ok:false, err:`اسم المستخدم يشبه «${clash}» — اختر اسماً مميّزاً`};
    // أثناء التسجيل يتوقف مستمع الدخول (APP.initCloud) عن إنشاء مستند افتراضي
    // حتى لا يطمس اسم المستخدم واسم الفريق اللذين كتبهما المشترك.
    this.signingUp = true;
    /* لو اكتمل إنشاء الحساب بعد المهلة (شبكة بطيئة) يأخذ مستمع الدخول الاسمين اللذين كتبهما المشترك */
    this._pendingSignup = {username, teamName, email};
    try{
      /* زر «جارٍ الإنشاء…» لا يعلق أبداً (محمد القلاف 2026-10-09): كل خطوة شبكة بمهلة */
      const cr = await this.race(this.auth.createUserWithEmailAndPassword(email, pass), 30000);
      if(cr.timeout) return {ok:false, err:'الشبكة بطيئة — انتظر قليلاً ثم جرّب «دخول» بنفس البريد وكلمة المرور'};
      if(!cr.ok) throw cr.err;
      const cred = cr.v;
      // لا ننتظر كتابة المستند بلا حدّ: على شبكة تحجب قناة Firestore يبقى
      // الوعد معلقاً بلا خطأ فيعلق زر التسجيل، والحساب أُنشئ فعلاً.
      const saved = await this.createManager(cred.user.uid, username, teamName, email);
      if(saved) this._pendingSignup = null;
      try{ cred.user.sendEmailVerification().catch(()=>{}); }catch(e){}   // بلا انتظار
      return saved ? {ok:true}
                   : {ok:true, warn:'أُنشئ حسابك، لكن حفظ بياناتك تأخّر — أعد فتح الصفحة'};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
    finally{ this.signingUp = false; }
  },

  async login(email, pass){
    if(!this.ready) return {ok:false, err:'السحابة غير متاحة — تأكد من الاتصال'};
    try{
      const r = await this.race(this.auth.signInWithEmailAndPassword(String(email||'').trim().toLowerCase(), pass), 30000);
      if(r.timeout) return {ok:false, err:'الشبكة بطيئة — حاول مرة ثانية بعد لحظات'};
      if(!r.ok) throw r.err;
      return {ok:true};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },

  async logout(){ try{ await this.auth.signOut(); }catch(e){} },

  /* ================= حذف الحساب نهائياً =================
     شرط App Store (5.1.1(v)): من أنشأ حسابه داخل التطبيق لازم يقدر
     يحذفه من داخله. الترتيب مهم: تُمسح مستندات Firestore أولاً وحساب
     المصادقة لا يزال قائماً — بعد حذفه تسقط صلاحيات القواعد فوراً
     ولن نستطيع لمس أي مستند. */

  /* أي مزوّد استعمله المشترك للدخول */
  providerId(){
    const d = (this.user && this.user.providerData) || [];
    return (d[0] && d[0].providerId) || 'password';
  },

  /* Firebase يرفض الحذف إن مضى وقت على آخر دخول — نؤكّد الهوية أولاً */
  /* جلسة طازجة = لا تأكيد مطلوباً إطلاقاً */
  sessionFresh(){
    const u = this.user; if(!u) return false;
    const last = Date.parse((u.metadata && u.metadata.lastSignInTime) || 0);
    return !!last && (Date.now() - last) < 4 * 60 * 1000;
  },
  /* هل يحتاج المشترك كلمة مرور للتأكيد، أم نافذة مزوّد؟ */
  needsPassword(){ return this.providerId() === 'password' && !this.sessionFresh(); },

  async reauth(password){
    const u = this.user;
    if(!u) return {ok:false, err:'لست مسجّل الدخول'};
    const pid = this.providerId();
    try{
      if(pid === 'google.com'){
        const prov = new firebase.auth.GoogleAuthProvider();
        prov.setCustomParameters({prompt:'select_account'});
        await u.reauthenticateWithPopup(prov);
      }else if(pid === 'apple.com'){
        /* من دخل بـApple لا يملك كلمة مرور — نعيد مصادقته بنافذة Apple */
        /* بلا addScope: طلب نطاقات من جديد يستدعي شاشة موافقة، وإلغاؤها
           يرجع auth/user-cancelled. التأكيد وحده يكفي هنا. */
        const prov = new firebase.auth.OAuthProvider('apple.com');
        await u.reauthenticateWithPopup(prov);
      }else{
        if(!password) return {ok:false, err:'اكتب كلمة المرور للتأكيد'};
        const cred = firebase.auth.EmailAuthProvider.credential(u.email, password);
        await u.reauthenticateWithCredential(cred);
      }
      return {ok:true};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },

  /* حذف كل ما يخص المشترك من قاعدة البيانات. يُكمل رغم فشل أي جزء
     ويعيد أسماء ما تعذّر حذفه حتى نصارح المشترك بدل ادّعاء النجاح. */
  async purgeUserData(uid){
    const failed = [];
    const step = async (label, fn) => { try{ await fn(); }catch(e){ failed.push(label); } };

    await step('فريق الفانتسي', () => this.managers().doc(uid).delete());
    await step('حساب الموقع',  () => this.db.collection('fans').doc(uid).delete());

    await step('التوقعات', async () => {
      const q = await this.db.collection('preds').where('uid','==',uid).get();
      await Promise.all(q.docs.map(d => d.ref.delete()));
    });
    await step('أصوات تشكيلة الجمهور', async () => {
      const q = await this.db.collection('tots').where('uid','==',uid).get();
      await Promise.all(q.docs.map(d => d.ref.delete()));
    });
    await step('رسائل الدعم', async () => {
      const q = await this.root().collection('feedback').where('uid','==',uid).get();
      await Promise.all(q.docs.map(d => d.ref.delete()));
    });
    /* الدوريات الخاصة: ما يملكه يُحذف، وما انضم إليه يخرج منه فقط
       حتى لا نُفقد بقية الأعضاء دوريهم. */
    await step('الدوريات الخاصة', async () => {
      const q = await this.leaguesCol().where('members','array-contains',uid).get();
      await Promise.all(q.docs.map(d => (d.data()||{}).owner === uid
        ? d.ref.delete()
        : d.ref.update({ members: firebase.firestore.FieldValue.arrayRemove(uid) })));
    });
    return failed;
  },

  async deleteAccount(password){
    if(!this.ready)  return {ok:false, err:'السحابة غير متاحة — تأكد من الاتصال'};
    if(!this.user)   return {ok:false, err:'لست مسجّل الدخول'};
    const u = this.user, uid = u.uid;

    /* Firebase لا يطلب تأكيداً إلا إن قدمت الجلسة. ومن أنشأ حسابه للتو
       جلسته طازجة، فلا نفتح له نافذة أصلاً — وهذا يتجنّب فشل النوافذ
       المنبثقة على Safari الجوال (auth/user-cancelled). */
    const last = Date.parse((u.metadata && u.metadata.lastSignInTime) || 0);
    const fresh = last && (Date.now() - last) < 4 * 60 * 1000;
    if(!fresh){
      const re = await this.reauth(password);
      if(!re.ok) return re;
    }

    const failed = await this.purgeUserData(uid);

    try{ await u.delete(); }
    catch(e){
      /* الجلسة قدمت بين الفحص والحذف: نؤكّد الهوية مرة واحدة ونعيد */
      if(e && e.code === 'auth/requires-recent-login'){
        const re = await this.reauth(password);
        if(!re.ok) return re;
        try{ await u.delete(); }
        catch(e2){ return {ok:false, err:this.errAr(e2)}; }
      }
      else return {ok:false, err:this.errAr(e)};
    }

    /* الحساب زال — لا نُبقي فريقاً محلياً باسمه على الجهاز */
    try{
      Object.keys(localStorage)
        .filter(k => k.indexOf('kwf_') === 0 || k === (DB && DB.KEY))
        .forEach(k => localStorage.removeItem(k));
    }catch(e){}

    return failed.length ? {ok:true, warn:'حُذف حسابك، لكن تعذّر حذف: ' + failed.join('، ') + ' — راسلنا لإتمامها'}
                         : {ok:true};
  },

  /* هل نحن داخل تطبيق أندرويد (TWA)؟
     TWA يفتح صفحة المزوّد في سياق تصفّح منفصل، وحين يعود يُنشئ Chrome
     سياقاً جديداً فلا ينجو sessionStorage — فيفشل signInWithRedirect
     برسالة «missing initial state» مهما كان authDomain.
     لكنه يتشارك تخزين Chrome لنفس النطاق، فالدخول من المتصفح يسري
     على التطبيق تلقائياً. نكشفه بـdisplay-mode ونوجّه المستخدم. */
  isTWA(){
    try{
      if(document.referrer.indexOf('android-app://') === 0) return true;
      return window.matchMedia('(display-mode: standalone)').matches
          && /Android/i.test(navigator.userAgent);
    }catch(e){ return false; }
  },

  /* هل نحن داخل غلاف iOS (WKWebView)؟
     الغلاف يعترض window.open ويحمّل الوجهة في النافذة الرئيسية نفسها
     (WebView.swift: createWebViewWith → webView.load)، فتُدمَّر الصفحة
     التي كتبت حالة الانتظار في sessionStorage، ويعود المستخدم إلى
     /__/auth/handler بلا حالة: «missing initial state».
     لذا لا نستعمل النافذة المنبثقة هنا إطلاقاً بل التحويل المباشر.
     الكشف: كوكي يضعها الغلاف (Settings.swift: platformCookie)،
     واحتياطاً بصمة الـUser-Agent التي يوقّع بها نفسه. */
  isIOSApp(){
    try{
      if(/(^|;\s*)app-platform=iOS%20App%20Store|(^|;\s*)app-platform=iOS App Store/.test(document.cookie||'')) return true;
      return /PWAShell/.test(navigator.userAgent||'');
    }catch(e){ return false; }
  },

  /* هل نحن داخل متصفح تطبيق (إنستغرام/تيك توك/سناب/فيسبوك)؟ Google يرفض OAuth فيها */
  inAppBrowser(){
    const ua=(navigator.userAgent||'').toLowerCase();
    return /instagram|fbav|fban|fb_iab|tiktok|musical_ly|snapchat|line\/|micromessenger/.test(ua);
  },
  /* الدخول بحساب Google — يحتاج تفعيل Google في Firebase Authentication وإضافة النطاق في Authorized domains */
  async googleLogin(){
    if(!this.ready) return {ok:false, err:'السحابة غير متاحة — تأكد من الاتصال'};
    if(this.inAppBrowser()) return {ok:false, err:'الدخول عبر Google لا يعمل داخل متصفح التطبيق (إنستغرام/تيك توك/سناب). افتح mfsoccer.com في Safari أو Chrome، أو ادخل بالبريد وكلمة المرور.'};
    /* Google يحجب OAuth داخل أي WebView مدمج منذ 2021، فيردّ 400 على
       accounts.youtube.com. لا التفاف ممكن — نوجّه للبديلين الصالحين. */
    if(this.isIOSApp()) return {ok:false, err:'الدخول عبر Google لا يعمل داخل التطبيق — هذا قيد من Google على التطبيقات. ادخل بـApple أو بالبريد وكلمة المرور. وإن كان حسابك بـGoogle، اضغط «نسيت كلمة المرور» وعيّن كلمة مرور لنفس الحساب.'};
    let prov;
    try{ prov=new firebase.auth.GoogleAuthProvider(); prov.setCustomParameters({prompt:'select_account'}); }
    catch(e){ return {ok:false, err:'الدخول عبر Google غير متاح في هذه النسخة'}; }
    try{ await this.auth.signInWithPopup(prov); return {ok:true}; }
    catch(e){
      if(e && (e.code==='auth/popup-blocked' || e.code==='auth/cancelled-popup-request')){
        /* داخل TWA التحويل يفشل حتماً — نوجّه للمتصفح بدل رسالة مبهمة */
        if(this.isTWA()) return {ok:false, openBrowser:true,
          err:'افتح الموقع في المتصفح لتسجيل الدخول بـGoogle، ثم ارجع للتطبيق — ستجد نفسك داخلاً.'};
        try{ await this.auth.signInWithRedirect(prov); return {ok:true, redirect:true}; }catch(e2){ return {ok:false, err:this.errAr(e2)}; }
      }
      // شبكات العمل والمدارس تحجب أحياناً نافذة Google (firebaseapp.com) فتظهر «can't reach this page» وتُغلق
      const c=(e&&e.code)||'';
      if(c==='auth/popup-closed-by-user' || c==='auth/network-request-failed' || c==='auth/internal-error')
        return {ok:false, err:this.errAr(e)+' — إذا كانت شبكتك (عمل/مدرسة) تحجب Google، أنشئ حساباً بالبريد وكلمة المرور من «حساب جديد» أو جرّب من بيانات الجوال'};
      return {ok:false, err:this.errAr(e)};
    }
  },

  /* الدخول بحساب Apple — شرط App Store 4.8: أي تطبيق يعرض دخولاً بطرف
     ثالث (Google) لازم يعرض بديلاً يحصر البيانات بالاسم والبريد ويتيح
     إخفاء البريد. Sign in with Apple يحقق ذلك.
     ملاحظة للغلاف: appleid.apple.com ونطاق Firebase لازم يكونا في
     WKAppBoundDomains وauthOrigins وإلا منع iOS النافذة فصار الزر ميتاً. */
  async appleLogin(){
    if(!this.ready) return {ok:false, err:'السحابة غير متاحة — تأكد من الاتصال'};
    let prov;
    try{
      prov = new firebase.auth.OAuthProvider('apple.com');
      prov.addScope('email'); prov.addScope('name');
      prov.setCustomParameters({ locale: 'ar_KW' });
    }catch(e){ return {ok:false, err:'الدخول عبر Apple غير متاح في هذه النسخة'}; }
    /* داخل الغلاف: تحويل مباشر بلا نافذة منبثقة — النافذة هي ما يكسر الجلسة */
    if(this.isIOSApp()){
      try{ await this.auth.signInWithRedirect(prov); return {ok:true, redirect:true}; }
      catch(e2){ return {ok:false, err:this.errAr(e2)}; }
    }
    try{ await this.auth.signInWithPopup(prov); return {ok:true}; }
    catch(e){
      const c = (e && e.code) || '';
      if(c==='auth/popup-blocked' || c==='auth/cancelled-popup-request'){
        if(this.isTWA()) return {ok:false, openBrowser:true,
          err:'افتح الموقع في المتصفح لتسجيل الدخول بـApple، ثم ارجع للتطبيق — ستجد نفسك داخلاً.'};
        try{ await this.auth.signInWithRedirect(prov); return {ok:true, redirect:true}; }
        catch(e2){ return {ok:false, err:this.errAr(e2)}; }
      }
      if(c==='auth/popup-closed-by-user') return {ok:false, err:'أُغلقت نافذة Apple قبل إكمال الدخول'};
      return {ok:false, err:this.errAr(e)};
    }
  },

  /* استعادة كلمة المرور برسالة حقيقية من Firebase — لا رمز محلي */
  async resetEmail(email){
    if(!this.ready) return {ok:false, err:'السحابة غير متاحة'};
    try{
      await this.auth.sendPasswordResetEmail(String(email||'').trim().toLowerCase());
      return {ok:true};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },

  errAr(e){
    const c = (e && e.code) || '';
    const map = {
      'auth/email-already-in-use':'البريد مسجل مسبقاً — سجّل الدخول بدلاً من إنشاء حساب',
      'auth/invalid-email':'صيغة البريد غير صحيحة',
      'auth/weak-password':'كلمة المرور ضعيفة — 6 أحرف على الأقل',
      'auth/user-not-found':'لا يوجد حساب بهذا البريد',
      'auth/wrong-password':'كلمة المرور غير صحيحة',
      'auth/invalid-credential':'البريد أو كلمة المرور غير صحيحة',
      'auth/too-many-requests':'محاولات كثيرة — انتظر قليلاً ثم أعد المحاولة',
      'auth/network-request-failed':'تعذّر الاتصال بالشبكة',
      'auth/operation-not-allowed':'طريقة الدخول هذه غير مفعّلة في إعدادات Firebase',
      'auth/popup-closed-by-user':'أُغلقت نافذة Google قبل إكمال الدخول',
      'auth/unauthorized-domain':'هذا النطاق غير مصرّح له في Firebase (Authorized domains)',
      'auth/account-exists-with-different-credential':'هذا البريد مسجّل بطريقة أخرى — ادخل بالطريقة التي سجّلت بها أول مرة',
      'auth/invalid-credential':'تعذّر التحقق من الحساب — أعد المحاولة',
      'auth/requires-recent-login':'انتهت صلاحية جلستك — أعد تسجيل الدخول ثم كرّر المحاولة',
      'auth/user-cancelled':'أُلغي التأكيد. سجّل خروجاً ثم ادخل من جديد وأعد المحاولة مباشرة',
      'auth/popup-blocked':'المتصفح حجب نافذة التأكيد — سجّل خروجاً ثم ادخل من جديد وأعد المحاولة مباشرة',
      'auth/user-mismatch':'الحساب الذي أكّدت به لا يطابق حسابك الحالي',
      'permission-denied':'لا تملك صلاحية هذه العملية',
      'deadline-exceeded':'الشبكة بطيئة — ما وصلنا رد الخادم، حاول مرة ثانية',
      'unavailable':'تعذّر الوصول للخادم — تأكد من الإنترنت وحاول مرة ثانية'
    };
    return map[c] || ((e && e.message) || 'حدث خطأ غير متوقع');
  },

  /* ---------- المشتركون ---------- */
  async usernameTaken(username){
    try{
      const q = await this.managers().where('username','==',username).limit(1).get();
      return !q.empty;
    }catch(e){ return false; }   // تعذّر التحقق: لا نمنع التسجيل
  },

  /* تعارض الاسم — أوسع من المطابقة الحرفية.
     «أحمد» و«احمد» و«Ahmed» و«أحـمد» تبدو أسماءً مختلفة للخادم لكنها
     واحدة في عين القارئ، فتلتبس لوحة الترتيب. نوحّدها بنفس تطبيع
     MODERATION (تجريد التشكيل، توحيد الألف والياء والهاء، إسقاط
     المسافات، توحيد حالة الأحرف) ثم نقارن.

     نفحص مصدرين: لقطة الترتيب المحمّلة أصلاً (مجانية وتغطي الجميع)،
     ثم استعلام حرفي للخادم يلتقط من سجّل بعد آخر لقطة.
     يعيد الاسم المتعارض أو null. */
  async usernameConflict(username, myUid){
    const norm = (t) => (typeof MODERATION!=='undefined')
      ? MODERATION.norm(t)
      : String(t||'').trim().toLowerCase();
    const want = norm(username);
    if(!want) return null;

    try{
      const board = (typeof DB!=='undefined' && DB.state && Array.isArray(DB.state.board)) ? DB.state.board : [];
      const hit = board.find(r => r && r.id !== myUid && norm(r.name) === want);
      if(hit) return hit.name;
    }catch(e){}

    /* المسجَّل حديثاً قد لا يكون في اللقطة بعد */
    try{
      const qr = await this.race(this.managers().where('username','==',String(username).trim()).limit(1).get(), 6000);   // بلا مهلة كان يعلّق التسجيل على شبكة بطيئة
      const q = qr.ok ? qr.v : null;
      if(q && !q.empty && q.docs[0].id !== myUid) return (q.docs[0].data()||{}).username || String(username).trim();
    }catch(e){}
    return null;
  },

  /* البريد لا يُحفظ في المستند: مجموعة المشتركين مقروءة للجميع (لوحة الترتيب)،
     وFirebase Auth يحتفظ به أصلاً. */
  async createManager(uid, username, teamName, email){
    const doc = {
      username, teamName, avatar:'',
      joinedGW: (typeof DB!=='undefined' && DB.state ? DB.state.currentGW : 1),
      created: new Date().toISOString(),
      team: null, history: [], total: 0, lastGW: 0
    };
    /* إنشاء فقط: إن وُجد الملف (قراءة سابقة فشلت أو سباق) يُعاد كما هو — كان set+merge يصفّر history/total لمشترك قائم
       فضاعت نقاط الجولة 4 لمشتركَين (2026-10-12) */
    const ref = this.managers().doc(uid);
    const r = await this.race(this.db.runTransaction(async tx => {
      const s = await tx.get(ref);
      if(s.exists) return s.data();
      tx.set(ref, doc); return doc;
    }));
    return r.ok === true ? (r.v || doc) : null;
  },

  /* ملف المشترك عبر الخادم (netlify/functions/fantasy-me.js) — HTTPS عادي لا قناة Firestore: يقرأ الملف، وإن لم يوجد
     ينشئه بالشكل الصحيح (التشكيلة قبل الإغلاق فقط). لمن تعذّر عليه Firestore من جهازه — 2026-10-09. يعيد المستند أو null */
  /* حفظ الملف الشخصي/التشكيلة عبر /api/fantasy-save (حساب الخدمة) — احتياط لما تفشل الكتابة من الجهاز */
  async serverSave(patch){
    if(!this.user || typeof fetch==='undefined') return false;
    try{
      const idToken = await this.race(this.user.getIdToken(), 15000);
      if(!idToken.ok) return false;
      const body = { idToken: idToken.v };
      ['username','teamName','avatar','team','expectRev','late'].forEach(k=>{ if(patch[k] !== undefined) body[k] = patch[k]; });
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, 20000);
      const r = await fetch('/api/fantasy-save', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(body), ...(ctl ? {signal:ctl.signal} : {}) });
      clearTimeout(t);
      const j = await r.json().catch(()=>null);
      if(j && !j.ok && j.err==='conflict') return 'conflict';
      return !!(j && j.ok);
    }catch(e){ return false; }
  },
  /* نشر قائمة اللاعبين عبر /api/fantasy-players (حساب الخدمة) — HTTPS عادي بدل قناة Firestore التي تنتهي مهلتها
     على الجوال البطيء مع مستند ~320KB (منصور 2026-10-24). يعيد {ok} */
  async serverPlayers(list, priceVer, updated){
    if(!this.user || !this.admin || typeof fetch==='undefined') return {ok:false};
    try{
      const idToken = await this.race(this.user.getIdToken(), 15000);
      if(!idToken.ok) return {ok:false};
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, 90000);
      const r = await fetch('/api/fantasy-players', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ idToken: idToken.v, list, priceVer, updated }), ...(ctl ? {signal:ctl.signal} : {}) });
      clearTimeout(t);
      const j = await r.json().catch(()=>null);
      return {ok: !!(j && j.ok)};
    }catch(e){ return {ok:false}; }
  },
  async serverMe(extra){
    if(!this.user || typeof fetch==='undefined') return null;
    try{
      const idToken = await this.race(this.user.getIdToken(), 15000);
      if(!idToken.ok) return null;
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, 20000);
      const r = await fetch('/api/fantasy-me', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ idToken: idToken.v, ...(extra||{}) }), ...(ctl ? {signal:ctl.signal} : {}) });
      clearTimeout(t);
      const j = await r.json().catch(()=>null);
      return (j && j.ok && j.doc) ? j.doc : null;
    }catch(e){ return null; }
  },

  /* null = لا مستند (حساب جديد) · undefined = فشلت القراءة (شبكة) — لا يُعامَل الفشل كحساب جديد أبداً */
  async getManager(uid){
    try{
      const s = await this.managers().doc(uid).get();
      return s.exists ? s.data() : null;
    }catch(e){ return undefined; }
  },

  /* حفظ الملف والفريق — لا يمسّ history ولا total (المدير وحده يكتبهما).
     بعد موعد الإغلاق يرفض الخادم التشكيلة، فنرسل الملف وحده. */
  async saveMyTeam(profile, team, expectRev){
    if(!this.user) return false;
    /* تدقيق 2026-11-09 (L1): الحساب الذي بدأ الحفظ — إن تبدّل الحساب أثناء الانتظار (خروج ودخول) لا يُكتب فريق الأول في ملف الثاني */
    const uid0 = this.user.uid, same = () => !!(this.user && this.user.uid === uid0);
    const patch = {updated:new Date().toISOString()};
    if(team !== undefined) patch.team = team || null;   // undefined = لا تمسّ التشكيلة
    /* تدقيق 2026-11-09 (C3): كتابة الفريق مشروطة برقم نسخته على الخادم — داخل معاملة: إن تغيّر منذ قرأناه (جهاز آخر،
       تصحيح المدير، احتساب) تُرفض ويعود المستند ليُدمج بدل الكتابة فوقه. update يستبدل خريطة الفريق كاملة (لا بقايا مفاتيح قديمة) */
    if(team && expectRev !== undefined){
      const ref = this.managers().doc(this.user.uid), nt = {...team, rev: expectRev+1};
      if(profile){ ['username','teamName','avatar'].forEach(k=>{ if(profile[k]!=null) patch[k]=profile[k]; }); }
      const tr = await this.race(this.db.runTransaction(async tx => {
        const s = await tx.get(ref);
        if(!s.exists) return {missing:true};
        const d = s.data(), cur = +((d.team||{}).rev)||0;
        if(cur !== expectRev) return {conflict:true, doc:d};
        tx.update(ref, {...patch, team: nt}); return {ok:true};
      }), 15000);
      if(tr.ok === true && tr.v && tr.v.ok) return true;
      if(tr.ok === true && tr.v && tr.v.conflict) return {conflict:true, doc:tr.v.doc};
      const denied = tr.err && tr.err.code === 'permission-denied', missing = tr.v && tr.v.missing;
      /* رفض القواعد لا يعني فريقاً خاطئاً بالضرورة (نسخة قواعد أشدّ، ساعة الجهاز…): الخادم يتحقق بنفسه ويحفظ أو يوضّح السبب */
      if(!missing){
        if(!same()) return false;
        const sv = await this.serverSave({...patch, team: nt, expectRev});
        if(sv === true) return true;
        if(sv === 'conflict') return {conflict:true};
        /* 2026-12-08 (بلوغ حصة القاعدة): المعاملات ومسار الخادم يُرفضان بينما القراءة والكتابة العاديتان تعملان —
           نقرأ رقم النسخة من الخادم مباشرة، فإن لم يتغيّر نكتب كتابة عادية (القواعد نفسها تُطبَّق)، وإن تغيّر يُدمج كالمعتاد */
        if(tr.timeout || (tr.err && tr.err.code === 'resource-exhausted')){
          const g = await this.race(ref.get({source:'server'}), 10000);
          if(!g.ok || !g.v || !g.v.exists || !same()) return false;
          const d = g.v.data();
          if((+((d.team||{}).rev)||0) !== expectRev) return {conflict:true, doc:d};
          const w = await this.race(ref.update({...patch, team: nt}), 15000);
          return w.ok === true;
        }
        return false;
      }
      patch.team = nt;                                   // ملف مفقود/لا صلاحية: المسار القديم أدناه يصلحه أو يوضّح السبب
    }
    if(profile){
      if(profile.username!=null) patch.username = profile.username;
      if(profile.teamName!=null) patch.teamName = profile.teamName;
      if(profile.avatar  !=null) patch.avatar   = profile.avatar;
      if(profile.joinedGW!=null) patch.joinedGW = profile.joinedGW;   /* المنضم بعد الإغلاق فقط (GWADMIN.lateJoiner) */
    }
    if(!same()) return false;
    const r = await this.race(this.managers().doc(uid0).set(patch, {merge:true}));
    if(r.ok === true) return true;
    /* قناة Firestore معلّقة/محجوبة على الجهاز (تطبيق iOS — محمد القلاف ووالده 2026-10-23: لم يُحفظ لهما شيء منذ 9 أكتوبر):
       نحفظ عبر خادمنا بنفس شروط القواعد بالضبط بدل الفشل الصامت. «لا صلاحية» (جولة مقفلة/ملف ناقص) يبقى كما هو أدناه */
    if(!(r.err && r.err.code === 'permission-denied')){
      if(!same()) return false;
      const sv = await this.serverSave(patch);
      if(sv === true) return true;
    }
    // الخادم يرفض تعديل التشكيلة بعد الإغلاق — نوضّح السبب بدل فشل صامت
    const code = r.err && r.err.code;
    /* مستند المشترك غير موجود على الخادم (سُجّل على شبكة بطيئة ولم تكتمل كتابة ملفه): set+merge يصير «إنشاء»
       والقاعدة ترفضه (total/history ناقصان) — فكان الحفظ يفشل دائماً بـ«لا تملك صلاحية» (2026-10-09).
       ننشئ الملف الصحيح ثم نعيد الحفظ مرة واحدة. */
    if(code === 'permission-denied' && !this._repairing){
      this._repairing = true;
      try{
        const g = await this.race(this.managers().doc(this.user.uid).get(), 15000);
        if(g.ok && g.v && !g.v.exists){
          const me = (typeof DB!=='undefined' && DB.me) ? DB.me() : null;
          const un = patch.username || (me && me.username) || (this.user.email||'مشترك').split('@')[0];
          const tn = patch.teamName || (me && me.teamName) || 'فريقي';
          await this.createManager(this.user.uid, un, tn, this.user.email||'');
          const g2 = await this.race(this.managers().doc(this.user.uid).get(), 15000);
          let made = !!(g2.ok && g2.v && g2.v.exists);
          if(!made){   // تعذّر الإنشاء من الجهاز: عبر الخادم مع تشكيلة الجهاز
            const lt = (typeof DB!=='undefined' && DB.state.teams) ? DB.state.teams[this.user.uid] : null;
            made = !!(await this.serverMe({ username:un, teamName:tn, team: (lt && (lt.squad||[]).length) ? lt : null }));
          }
          if(made){
            if(typeof DB!=='undefined'){ DB.noPush = false; }
            /* الملف الجديد بلا فريق: نرفع تشكيلة الجهاز معه (قبل الإغلاق) حتى لا يبقى فريق المشترك فارغاً على الخادم */
            let t2 = team;
            try{
              if(t2===undefined && typeof DB!=='undefined' && typeof GWADMIN!=='undefined' && !GWADMIN.deadlinePassed(DB.state.currentGW)){
                const lt = DB.state.teams && DB.state.teams[this.user.uid];
                if(lt && (lt.squad||[]).length){ const {history, ...rest} = JSON.parse(JSON.stringify(lt)); t2 = rest; }
              }
            }catch(e){}
            return await this.saveMyTeam(profile, t2);
          }
        }
      }catch(e){}
      finally{ this._repairing = false; }
    }
    if(code === 'permission-denied' && typeof UI!=='undefined'){
      UI.toast(patch.team !== undefined
        ? 'أُغلقت الجولة — لا يمكن تعديل التشكيلة بعد الموعد'
        : 'تعذّر الحفظ — لا تملك صلاحية هذه العملية', true);
    }
    return false;
  },

  /* ---------- الجولة المباشرة ----------
     كان كل زائر يقرأ كل المشتركين كل دقيقة ليحسب المتوسط والترتيب الحي (382 قراءة × كل زائر × كل دقيقة).
     الآن جهاز المدير وحده يقرؤهم ويحسب ويكتب لقطة واحدة meta/live، وكل زائر يقرأ هذه اللقطة فقط (قراءة واحدة). */
  /* فرق المشتركين لجولة بعد موعدها: مقفلة على الخادم فلا تتغيّر — تُقرأ مرة واحدة لكل جولة على الجهاز
     بدل قراءة كل المشتركين كل 5 دقائق (≈800 قراءة × 12 في الساعة لكل جهاز مدير — منصور 2026-09-30: حصة القراءة) */
  _liveTeams:null,
  async liveTeams(gw){
    const g=(typeof DB!=='undefined' && DB.gw) ? DB.gw(gw) : null, dl=g&&g.deadline ? Date.parse(g.deadline) : NaN;
    const locked=!isNaN(dl) && Date.now()>dl;
    if(locked && this._liveTeams && this._liveTeams.gw===gw && this._liveTeams.at>dl) return this._liveTeams.list;
    const q=await this.managers().get(); const list=[];
    q.forEach(d=>{ const v=d.data(); if(!v.team || !(v.team.squad||[]).length) return; if(+v.joinedGW>gw) return;   /* منضم للجولة التالية: خارج الترتيب المباشر */
      list.push({id:d.id, name:v.username||'مشترك', teamName:v.teamName||'', total:+v.total||0, team:v.team}); });
    const known = (typeof DB!=='undefined' && DB.state && +DB.state.managerCount) || 0;
    if(known && list.length < known*0.5) throw new Error('قراءة ناقصة للمشتركين');   // لا لقطة حية من ذاكرة الجهاز
    this._liveTeams={gw, at:Date.now(), list};
    return list;
  },
  async publishLive(gw, calc){
    if(!this.admin) return {ok:false, err:'للمدير فقط'};
    let L;
    try{ L = await this.liveTeams(gw); }
    catch(e){ return {ok:false, err:'تعذّرت قراءة المشتركين'}; }
    const rows=[];
    L.forEach(v=>{ let live=0; try{ live=+calc(v.team, gw).total||0; }catch(e){ live=0; }
      rows.push({ id:v.id, name:v.name, teamName:v.teamName, live, total:v.total }); });
    rows.sort((a,b)=>b.live-a.live);
    const at=new Date().toISOString();
    const r = await this.race(this.liveDoc().set({gw, at, rows, by:(this.user&&this.user.email)||''}));
    if(!r.ok) return {ok:false, err:'تعذّر نشر اللقطة الحية'};
    return {ok:true, rows, at, gw};
  },
  async readLive(){
    try{ const s=await this.liveDoc().get(); return s.exists ? s.data() : null; }
    catch(e){ return undefined; }
  },

  /* لوحة الترتيب العام — من نقاط المشتركين الحقيقيين */
  async leaderboard(limit){
    // اللقطة المنشورة (كل المشتركين، بلا قراءة إضافية). المشترك الجديد قبل تحديث اللقطة يُضاف محلياً.
    const st = (typeof DB!=='undefined' && DB.state) || null;
    if(st && (!this._ownAt || Date.now()-this._ownAt > 5*60000)){      // لقطة أحدث؟ قراءة واحدة كل 5 دقائق على الأكثر
      this._ownAt = Date.now();
      const o = await this.loadOwn(); if(this.applyOwn(st, o)){ try{ localStorage.setItem(DB.KEY, JSON.stringify(st)); }catch(e){} }
    }
    if(st && Array.isArray(st.board) && st.board.length){
      const rows = st.board.map(r=>({...r, hist:(r.hist||[]).slice()}));
      const me = DB.me && DB.me(); const t = me && st.teams[me.id];
      if(me && t && (t.squad||[]).length && !rows.some(r=>r.id===me.id)){
        const hist=(t.history||[]).map(h=>({gw:+h.gw,pts:+h.pts||0}));
        rows.push({ id:me.id, name:me.username||'مشترك', teamName:me.teamName||'', total:hist.reduce((s,h)=>s+h.pts,0), hist, last:hist.length?hist[hist.length-1].pts:0,
          fav: (typeof FAV!=='undefined'? FAV.mine() : null) });
      }
      rows.sort((a,b)=>b.total-a.total || (a.name||'').localeCompare(b.name||'','ar'));
      return rows;
    }
    try{
      const q = await this.managers().orderBy('total','desc').limit(limit||100).get();
      const rows=[];
      q.forEach(d=>{ const v=d.data();
        if(!v.team || !(v.team.squad||[]).length) return;      // مشترك بلا فريق لا يظهر في الترتيب
        rows.push({
        id:d.id, name:v.username||'مشترك', teamName:v.teamName||'', total:+v.total||0,
        hist:v.history||[],
        last:(v.history&&v.history.length)? (+v.history[v.history.length-1].pts||0) : 0 }); });
      return rows;
    }catch(e){ return null; }
  },

  /* قائمة المشتركين كاملة — للمدير فقط (قراءة واحدة لكل مشترك، تُخزَّن في الجلسة) */
  async listManagers(){
    try{
      const q = await this.managers().get();
      const rows=[];
      q.forEach(d=>{ const v=d.data()||{};
        rows.push({ id:d.id, username:v.username||'', teamName:v.teamName||'', total:+v.total||0,
          hasTeam: !!(v.team && (v.team.squad||[]).length), chip: (v.team && v.team.activeChip)||null,
          joinedGW:v.joinedGW||null, created:v.created||'', updated:v.updated||'', lastGW:+v.lastGW||0 }); });
      return rows;
    }catch(e){ return null; }
  },

  async managerCount(){
    /* عدّ على الخادم (قراءة واحدة لكل 1000) بدل تنزيل كل المشتركين */
    try{ const c=this.managers(); if(typeof c.count==='function'){ const s=await c.count().get(); return s.data().count; } }catch(e){}
    /* مكتبة compat بلا count(): كان يُنزَّل كل المشتركين (1500+ قراءة و13 ثانية — «—» في لوحة الإدارة، 2026-10-10).
       العدّ على الخادم عبر REST runAggregationQuery برمز المستخدم نفسه: قراءة لكل 1000 مستند */
    try{
      if(this.user && typeof fetch!=='undefined'){
        const tok=await this.user.getIdToken();
        const r=await fetch(`https://firestore.googleapis.com/v1/projects/mfsoccer-c7ee4/databases/(default)/documents/fantasy/${this.SEASON}:runAggregationQuery`,
          {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+tok},
           body:JSON.stringify({structuredAggregationQuery:{structuredQuery:{from:[{collectionId:'managers'}]}, aggregations:[{alias:'n', count:{}}]}})});
        if(r.ok){ const j=await r.json(); const n=+(((j[0]||{}).result||{}).aggregateFields||{}).n?.integerValue; if(n>=0) return n; }
      }
    }catch(e){}
    try{ const q=await this.managers().get(); return q.size; }catch(e){ return null; }
  },

  /* ---------- نسبة التملّك ----------
     تُحسب من فرق المشتركين الفعليين على الخادم (من كوّن فريقاً فقط).
     قراءة واحدة لكل مشترك، فلا تُستدعى من كل زائر — المدير يحسبها وينشرها
     مع اللعبة فتصل الجميع بقراءة واحدة. */
  /* سطر في لقطة الترتيب العام (تُنشر مع اللعبة فيقرؤها الجميع بقراءة واحدة بدل قراءة كل المشتركين) */
  boardRow(uid, v, hist, total){
    hist = (hist || v.history || []).map(h=>({gw:+h.gw, pts:+h.pts||0}));
    return { id:uid, name:v.username||'مشترك', teamName:v.teamName||'', total: total!=null? +total : (+v.total||0),
      hist, last: hist.length? hist[hist.length-1].pts : 0,
      fav: (/^fav:([A-Z]{3})(?:\||$)/.exec(v.avatar||'')||[])[1] || null };   // النادي المفضل (دوري النادي العام) — الصورة بعد «|» لا تدخل اللقطة
  },
  async computeOwnership(){
    let q;
    try{ q = await this.managers().get(); }
    catch(e){ return {ok:false, err:'تعذّرت قراءة قائمة المشتركين'}; }
    const own={}; let count=0; const board=[]; const pics={};
    q.forEach(d=>{
      const v=d.data(); const squad=(v.team && v.team.squad)||[];
      const im=String(v.avatar||''); const k=im.indexOf('|'); if(k>=0 && /^data:image\//.test(im.slice(k+1))) pics[d.id]=im.slice(k+1);
      if(!squad.length) return;
      count++;
      squad.forEach(pid=>{ own[pid]=(own[pid]||0)+1; });
      if(v.team.coach) own[v.team.coach]=(own[v.team.coach]||0)+1;
      board.push(this.boardRow(d.id, v));
    });
    board.sort((a,b)=>b.total-a.total || a.name.localeCompare(b.name,'ar'));
    const known = (typeof DB!=='undefined' && DB.state && +DB.state.managerCount) || 0;
    if(known && count < known*0.5) return {ok:false, err:`قراءة ناقصة (${count} من ~${known}) — لم تُنشر`};   // لا ننشر لقطة من ذاكرة الجهاز
    return {ok:true, own, count, total:q.size, board, pics};
  },
  /* صورة مصغّرة 40px (~1KB) من صورة البروفايل — تُبنى على جهاز المدير وقت النشر */
  async thumb(src){
    try{
      const img=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=src; });
      const S=40, c=document.createElement('canvas'); c.width=S; c.height=S;
      c.getContext('2d').drawImage(img, 0, 0, S, S);
      return c.toDataURL('image/jpeg', .6);
    }catch(e){ return null; }
  },
  async publishPics(pics){
    const map={}; let size=0;
    for(const [uid, src] of Object.entries(pics||{})){
      const t=await this.thumb(src); if(!t) continue;
      if(size + t.length > 850000) break;          // حد مستند Firestore (1MB) — احتياط
      map[uid]=t; size+=t.length;
    }
    const at=new Date().toISOString();
    await this.race(this.picsDoc().set({ map, at }));
    return Object.keys(map).length;
  },
  async loadPics(){
    try{ const s=await this.picsDoc().get(); return s.exists? s.data() : null; }catch(e){ return null; }
  },

  /* المدير: يحسب التملّك وينشره وحده (بلا إعادة نشر اللعبة كاملة) */
  async publishOwnership(st){
    if(!this.admin) return {ok:false, err:'تحديث التملّك للمدير فقط'};
    const c = await this.computeOwnership();
    if(!c.ok) return c;
    st.own = c.own; st.managerCount = c.count; st.registered = c.total; st.ownUpdated = new Date().toISOString(); st.board = c.board;
    // يُكتب في meta/own لا في مستند اللعبة: تغيير «updated» في مستند اللعبة يجعل كل جهاز مفتوح يعيد تحميلها كاملة (~25 قراءة)
    /* المستند يكبر مع عدد المشتركين (لقطة الترتيب): الكتابة تأخذ ~30 ث فكانت تُبلَّغ «لم يكتمل النشر» وهي تُكتب — مهلة دقيقة ونصف */
    const r = await this.race(this.ownDoc().set({
      own: c.own, managerCount: c.count, registered: c.total, ownUpdated: st.ownUpdated, board: c.board,
      updatedBy: (this.user && this.user.email) || ''
    }), 90000);
    if(!r.ok) return {ok:false, err: r.timeout ? 'الاتصال بطيء — لم يكتمل النشر' : this.errAr(r.err)};
    try{ await this.publishPics(c.pics); if(typeof PICS!=='undefined') PICS.at=0; }catch(e){ console.warn('pics publish failed', e); }
    return {ok:true, count:c.count, total:c.total};
  },

  /* ---------- حالة اللعبة (المدير يكتبها، الجميع يقرؤها) ---------- */
  /* لقطة CDN (netlify/functions/fantasy.js): اللعبة + اللاعبون + الجولات في ~80 ك.ب — أسرع بكثير من قناة Firestore
     على شبكة الجوال (2026-10-09). أي فشل/مهلة = null فنرجع لـFirestore كما كان */
  /* تشكيلات كل المشتركين (CDN) — للمتوسط والترتيب الحي بعد ساعة من آخر مباراة اليوم */
  /* الترتيب الحي كما حسبه الخادم (meta/liveboard عبر /api/fantasy-live) — تدقيق 2026-11-09، البند 2 */
  async loadLiveBoard(){
    if(typeof fetch==='undefined' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
    try{
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, 10000);
      const r = await fetch('/api/fantasy-live/'+this.SEASON, ctl ? {signal:ctl.signal} : {});
      clearTimeout(t);
      if(!r.ok) return null;
      const v = await r.json(); return (v && Array.isArray(v.rows) && v.rows.length) ? v : null;
    }catch(e){ return null; }
  },
  async loadTeamsSnap(){
    if(typeof fetch==='undefined' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
    try{
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, 20000);
      const r = await fetch('/api/fantasy-teams/'+this.SEASON, ctl ? {signal:ctl.signal} : {});
      clearTimeout(t);
      if(!r.ok) return null;
      const v = await r.json(); return (v && Array.isArray(v.rows)) ? v : null;
    }catch(e){ return null; }
  },
  async loadSnapshot(ms){
    if(typeof fetch==='undefined' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
    try{
      const ctl = typeof AbortController!=='undefined' ? new AbortController() : null;
      const t = setTimeout(()=>{ try{ ctl && ctl.abort(); }catch(e){} }, ms||8000);
      const r = await fetch('/api/fantasy/'+this.SEASON, ctl ? {signal:ctl.signal} : {});
      clearTimeout(t);
      if(!r.ok) return null;
      const v = await r.json();
      return (v && v.game && v.players && v.rounds && Object.keys(v.rounds).length) ? v : null;
    }catch(e){ return null; }
  },
  async loadGame(){
    if(!this.ready) return null;
    try{
      const s = await this.root().get();
      return s.exists ? s.data() : null;
    }catch(e){ return undefined; }   // فشل الشبكة (undefined) ≠ لا لعبة منشورة (null)
  },
  /* التملّك واللقطة من meta/own (أحدث من نسخة مستند اللعبة عادةً) */
  async loadOwn(){
    try{ const s = await this.ownDoc().get(); return s.exists ? s.data() : null; }
    catch(e){ return null; }
  },
  /* تطبيق نسخة التملّك/اللقطة على الحالة إن كانت أحدث */
  applyOwn(st, o){
    if(!o || !o.ownUpdated) return false;
    if(st.ownUpdated && o.ownUpdated <= st.ownUpdated) return false;
    if(o.own) st.own=o.own; if(Array.isArray(o.board)) st.board=o.board;
    if(o.managerCount!=null) st.managerCount=+o.managerCount; if(o.registered!=null) st.registered=+o.registered; st.ownUpdated=o.ownUpdated;
    return true;
  },

  async loadPlayers(){
    try{
      const s = await this.playersDoc().get();
      if(!s.exists) return null;
      const v=s.data();
      return { list: v.list || [], priceVer: +v.priceVer || 0 };
    }catch(e){ return null; }
  },

  async loadRounds(){
    try{
      const q = await this.root().collection('rounds').get();
      const out={};
      q.forEach(d=>{ out[+d.id] = d.data(); });
      return out;
    }catch(e){ return null; }
  },

  /* نسخة أحدث نُشرت من جهاز مدير آخر منذ تحميل هذا الجهاز؟ (منصور 2026-09-30) — النشر فوقها يعيد
     الجولة الحالية والأسعار وتصحيحات الآخرين للوراء */
  async newerElsewhere(){
    try{ const s=await this.root().get({source:'server'}); const u=s.exists ? (s.data()||{}).updated : null;
      const mine=(typeof DB!=='undefined') ? (DB.cloudUpdated || (DB.state&&DB.state.cloudUpdated) || null) : null;
      return !!(u && mine && u!==mine); }catch(e){ return false; }
  },
  /* أسعار لم تصل للخادم (نشر قائمة اللاعبين تعذّر بعد الاحتساب): يرسلها جهاز المدير تلقائياً عند الفتح وكل 10 دقائق.
     الأسعار وحدها فوق نسخة الخادم (لا تُمس الحالة ولا المركز ولا الأسماء)، وفقط إن كان هذا الجهاز آخر من نشر اللعبة — فلا يرسل أسعاراً قديمة (2026-10-19) */
  /* قفل الخادم على جولة أقدم من الجولة الحالية (نشر سابق لم يكتمل): يُصلحه جهاز المدير عند الفتح */
  async syncLock(st){
    if(!this.admin || !st || !st.currentGW) return {ok:false, skip:'n/a'};
    const g=await this.race(this.lockDoc().get({source:'server'}), 15000); if(!g.ok) return {ok:false, skip:'offline'};
    const d=(g.v && g.v.exists) ? g.v.data() : null;
    if(d && +d.gw >= +st.currentGW) return {ok:true, n:0};
    const root=await this.race(this.root().get({source:'server'}), 15000); if(!root.ok) return {ok:false, skip:'offline'};
    if(+((root.v.data()||{}).currentGW) !== +st.currentGW) return {ok:false, skip:'stale-device'};   // الجهاز نفسه متأخر عن الخادم
    const r=await this.publishLock(st); return r.ok ? {ok:true, n:1, gw:r.gw} : {ok:false, skip:'write-failed'};
  },
  async syncPrices(st){
    if(!this.admin || !st || !st.cloudUpdated || !(st.players||[]).length) return {ok:false, skip:'n/a'};
    const root=await this.race(this.root().get({source:'server'}), 15000); if(!root.ok) return {ok:false, skip:'offline'};
    if(((root.v.data()||{}).updated) !== st.cloudUpdated) return {ok:false, skip:'not-last-publisher'};
    const g=await this.race(this.playersDoc().get({source:'server'}), 20000); if(!g.ok) return {ok:false, skip:'offline'};
    const list=((g.v.data()||{}).list||[]).slice(), mine={}; st.players.forEach(p=>{ mine[p.id]=p; });
    /* لا ينخفض سعر لاعب لم يلعب ناديه في آخر جولة محتسبة (مؤجلة) — ويُعاد سعره على هذا الجهاز لسعر الخادم (2026-10-20: 8 لاعبين من القادسية والعربي والسالمية) */
    const lastGW=(+st.currentGW||1)-1, idle=(typeof MARKET!=='undefined' && MARKET.idleClubs && lastGW>0) ? MARKET.idleClubs(st, lastGW) : new Set();
    let restored=0;
    const changed=[]; list.forEach((p,i)=>{ const m=mine[p.id]; if(!(m && m.price!=null && +m.price!==+p.price)) return;
      if(+m.price < +p.price && idle.has(p.club)){ m.price=+p.price; restored++; return; }
      changed.push({id:p.id, name:p.name, from:+p.price, to:+m.price}); list[i]={...p, price:+m.price}; });
    if(restored){ try{ DB.save(); }catch(e){} }
    if(!changed.length){ if(st.playersPending){ st.playersPending=null; try{ DB.save(); }catch(e){} } return {ok:true, n:0}; }
    const upd=new Date().toISOString();
    let r=await this.race(this.playersDoc().update({list, updated:upd}), 20000);
    if(!r.ok) r=await this.serverPlayers(list, undefined, upd);   /* الجوال البطيء: عبر الخادم */
    if(!r.ok) return {ok:false, skip:'write-failed', n:changed.length};
    st.playersPending=null; try{ DB.save(); }catch(e){}
    return {ok:true, n:changed.length, changed};
  },
  markPublished(st, u){ if(typeof DB!=='undefined') DB.cloudUpdated=u; if(st) st.cloudUpdated=u; },
  /* تعديل لاعب واحد في meta/players (الحالة: مصاب/موقوف…) — منصور 2026-10-16: كانت الحالة تُحفظ على جهاز المدير فقط
     ولا تصل للمشتركين إلا بـ«نشر اللعبة» الثقيل. نقرأ نسخة الخادم ونغيّر حقول هذا اللاعب وحده حتى لا نكتب فوق تعديلات جهاز آخر. */
  async publishPlayerFields(pid, fields){
    if(!this.admin) return {ok:false, err:'النشر للمدير فقط'};
    const g = await this.race(this.playersDoc().get({source:'server'}));
    if(!g.ok) return {ok:false, err: g.timeout ? 'الاتصال بطيء — لم تُنشر الحالة' : this.errAr(g.err)};
    const list = ((g.v.data()||{}).list || []).slice();
    const i = list.findIndex(p=>p.id===pid);
    if(i<0) return {ok:false, err:'اللاعب غير موجود في القائمة المنشورة — انشر اللعبة أولاً'};
    list[i] = {...list[i], ...fields};
    const r = await this.race(this.playersDoc().update({list, updated: new Date().toISOString()}));
    return r.ok ? {ok:true} : {ok:false, err: r.timeout ? 'الاتصال بطيء — لم تُنشر الحالة' : this.errAr(r.err)};
  },

  /* لاعبون جدد فقط (منصور 2026-11-07: «ليش ما انتشروا الاعبين الجدد») — كان «تأكيد ونشر» يستدعي publishGame الثقيل
     فتنتهي مهلة مستند اللعبة على الجوال (9 ث) ولا يصل اللاعبون للخادم. هنا نقرأ قائمة الخادم ونضيف الجدد وحدهم
     (بلا تكرار، ومعرّف جديد لو تصادم) بمهلة أطول، وإن تعذّر فعبر دالة الخادم /api/fantasy-players. */
  async publishNewPlayers(players){
    if(!this.admin) return {ok:false, err:'النشر للمدير فقط'};
    const g = await this.race(this.playersDoc().get({source:'server'}), 30000);
    if(!g.ok) return {ok:false, err: g.timeout ? 'الاتصال بطيء — لم يكتمل النشر' : this.errAr(g.err)};
    const d = g.v.data()||{}; const list = (d.list||[]).slice();
    const norm = s => (typeof MFSYNC!=='undefined' ? MFSYNC.norm(s) : String(s||'').trim());
    let mx = list.reduce((m,p)=>Math.max(m, +String(p.id).replace(/\D/g,'')||0), 0);
    const added = [];
    (players||[]).forEach(p=>{
      if(list.some(x=>x.club===p.club && norm(x.name)===norm(p.name))) return;
      const q = {...p}; delete q.newAt;
      if(list.some(x=>x.id===q.id)) q.id = 'p'+(++mx);
      list.push(q); added.push(q);
    });
    if(!added.length) return {ok:true, added};
    const updated = new Date().toISOString();
    let r = await this.race(this.playersDoc().update({list, updated}), 30000);
    if(!r.ok) r = await this.serverPlayers(list, d.priceVer || (typeof SEED_PRICE_VER!=='undefined'? SEED_PRICE_VER : 1), updated);
    return r.ok ? {ok:true, added, list} : {ok:false, err: r.timeout ? 'الاتصال بطيء — لم يكتمل النشر' : 'تعذّر نشر اللاعبين الجدد'};
  },

  async publishGame(st){
    if(!this.admin) return {ok:false, err:'الاحتساب والنشر للمدير فقط'};
    if(await this.newerElsewhere()) return {ok:false, err:'نُشرت نسخة أحدث من جهاز مدير آخر — أعد تحميل الصفحة ثم انشر'};
    const meta = {
      rules: st.rules, scoring: st.scoring, currentGW: st.currentGW,
      gws: st.gws, news: st.news, liveSpeed: st.liveSpeed,
      clubs: st.clubs,
      coaches: st.coaches||[],
      own: st.own||{}, managerCount: st.managerCount||0, transferStats: st.transferStats||{},
      /* لوحة الترتيب في meta/own وحدها (تدقيق 2026-11-09، M7): نسختها في مستند اللعبة (~1MB قرب نهاية الموسم) كانت تُقرأ مع كل فحص
         كل 5 دقائق على كل جهاز وتقترب من حد حجم المستند — تُحذف من هنا */
      ownUpdated: st.ownUpdated||null, board: firebase.firestore.FieldValue.delete(),
      updated: new Date().toISOString(),
      updatedBy: (this.user && this.user.email) || ''
    };
    let r = await this.race(this.root().set(meta, {merge:true}));
    if(r.ok) this.markPublished(st, meta.updated);
    if(!r.ok) return {ok:false, err: r.timeout ? 'الاتصال بطيء — لم يكتمل النشر' : this.errAr(r.err)};
    /* قفل الانتقالات أولاً (صغير وحاسم): 2026-10-20 تعذّر نشر اللاعبين بعد احتساب الجولة 5 فلم يُنشر القفل وبقيت الانتقالات مغلقة على موعد الجولة 5 */
    const lk0 = await this.publishLock(st); if(!lk0.ok) return {ok:false, err:lk0.err};

    /* قائمة اللاعبين كبيرة: تُعاد حتى 3 مرات بمهلة أطول — 2026-10-19 تعذّر نشرها بعد احتساب الجولة 5 فبقيت الأسعار الجديدة على جهاز المدير وحده */
    const pv = (typeof SEED_PRICE_VER!=='undefined'? SEED_PRICE_VER : 1);
    r = await this.race(this.playersDoc().set({list: st.players, priceVer: pv, updated: meta.updated}), 20000);
    if(!r.ok) r = await this.serverPlayers(st.players, pv, meta.updated);   /* الجوال البطيء (2026-10-24): عبر الخادم بدل 3 محاولات من القناة */
    if(!r.ok){ st.playersPending = meta.updated; try{ DB.save(); }catch(e){} return {ok:false, err:'نُشرت الإعدادات لكن تعذّر نشر اللاعبين — ستُعاد تلقائياً عند فتح اللعبة'}; }
    st.playersPending = null;

    // الجولات: كل جولة في مستند مستقل حتى لا يتجاوز الحد الأعلى للمستند
    const byGW = {};
    st.fixtures.forEach(f=>{ (byGW[f.gw] = byGW[f.gw] || []).push(f); });
    const total = (st.rules && st.rules.totalGWs) || 22;
    for(let gw=1; gw<=total; gw++){
      const pg = {};
      for(const pid in st.playerGW){ const row=st.playerGW[pid][gw]; if(row) pg[pid]=row; }
      // جولة بلا مباريات تُنشر فارغة صراحةً حتى لا يبقى على الخادم جدول قديم مولَّد
      const rr = await this.race(this.round(gw).set({fixtures: byGW[gw]||[], playerGW: pg, updated: meta.updated, cv:this.ROUND_CV}));
      if(!rr.ok) return {ok:false, err:`تعذّر نشر الجولة ${gw}`};
    }
    const lk = await this.publishLock(st);
    if(!lk.ok) return {ok:false, err:lk.err};
    return {ok:true, rounds:Object.keys(byGW).length, deadline:lk.deadline};
  },

  /* نشر نتائج جولة واحدة فقط — أسرع من نشر الموسم كله */
  async publishRound(st, gw, opts){
    if(!this.admin) return {ok:false, err:'النشر للمدير فقط'};
    if(await this.newerElsewhere()) return {ok:false, err:'نُشرت نسخة أحدث من جهاز مدير آخر — أعد تحميل الصفحة ثم انشر'};
    /* منصور 2026-12-13 («امس كان فيه بونص… ليش ما انحطوا… حل المشكله»): النشر يكتب الجولة كاملة من نسخة هذا الجهاز،
       فجهاز مدير بلا بونص (نسخته أقدم، والمزامنة التلقائية تنشر كل 4 دقائق) كان يمحو بونص الخادم. الآن: مباراة بلا بونص هنا
       وببونص على الخادم تأخذ بونص الخادم وتُعاد إحصاءاتها قبل النشر. يُستثنى فقط ما مسحه المدير بنفسه من شاشة المباراة (opts.clearedBonus). */
    const keep=(opts && opts.clearedBonus) || null;
    let srvUpdated=null;
    try{
      /* منصور 2026-12-14 (تنبيه «نتيجة مباراة لم تصل للفانتسي» لكاظمة × النصر وهي منتهية): جهاز بنسخة أقدم (قراءة الموقع فشلت أو لم تتحدث)
         كان ينشر الجولة كاملة فيرجع مباراة منتهية على الخادم إلى «قادمة». الآن تُقرأ نسخة الخادم دائماً قبل النشر:
         مباراة منتهية هناك وغير منتهية هنا تأخذ نسخة الخادم (النتيجة والأحداث والبونص) وتُعاد إحصاءاتها. opts.allowRevert لتراجع مقصود. */
      const s=await this.race(this.round(gw).get({source:'server'}));
      if(!s || !s.ok) return {ok:false, err:'تعذّرت قراءة الجولة من الخادم — لم تُنشر حتى لا تُمحى نتيجة أو بونص'};
      const srv=(s.v && s.v.exists && s.v.data().fixtures) || [];
      srvUpdated=(s.v && s.v.exists && s.v.data().updated) || null;
      let fixed=0, kept=0;
      const done=x=>x && x.status==='F' && x.over!==false;
      if(!(opts && opts.allowRevert)) for(const f of st.fixtures.filter(x=>x.gw===gw)){
        const o=srv.find(x=>x.id===f.id); if(!done(o) || done(f)) continue;
        if(f.stats){ for(const c in f.stats){ for(const pid in f.stats[c]){ if(st.playerGW[pid]) delete st.playerGW[pid][gw]; } } }
        const id=f.id; for(const k of Object.keys(f)) delete f[k]; Object.assign(f, JSON.parse(JSON.stringify(o)), {id});
        f.stats=null; if(typeof genMatchStats==='function') genMatchStats(st, f);
        kept++;
      }
      if(kept){ if(typeof finalizeGWStats==='function') finalizeGWStats(st, gw); if(typeof DB!=='undefined' && DB.save) DB.save(); console.log('publishRound: kept server result for', kept, 'finished match(es) in gw', gw); }
      for(const f of st.fixtures.filter(x=>x.gw===gw)){
        if((f.bonus||[]).some(b=>b && b.name) || f.id===keep) continue;
        const o=srv.find(x=>x.id===f.id), ob=((o && o.bonus)||[]).filter(b=>b && b.name);
        if(!ob.length) continue;
        f.bonus=JSON.parse(JSON.stringify(ob));
        if(f.stats){ for(const c in f.stats){ for(const pid in f.stats[c]){ if(st.playerGW[pid]) delete st.playerGW[pid][gw]; } } }
        f.stats=null;
        if(typeof genMatchStats==='function') genMatchStats(st, f);
        fixed++;
      }
      if(fixed){ if(typeof finalizeGWStats==='function') finalizeGWStats(st, gw); if(typeof DB!=='undefined' && DB.save) DB.save(); console.log('publishRound: kept server bonus for', fixed, 'match(es) in gw', gw); }
    }catch(e){ console.warn('publishRound bonus guard', e); return {ok:false, err:'تعذّر فحص البونص قبل النشر'}; }
    const fixtures = st.fixtures.filter(f=>f.gw===gw);
    const pg = {};
    for(const pid in st.playerGW){ const row=st.playerGW[pid][gw]; if(row) pg[pid]=row; }
    const now = new Date().toISOString();
    /* منصور 2026-12-15 (تنبيه «بلا بونص» لكل مباريات الجولة 11 ثالث مرة): set() العادية إن طالت مهلتها تبقى في طابور Firestore على الجهاز
       وتصل الخادم بعد دقائق فتكتب نسخة قديمة فوق بونص أُدخل في الأثناء (نُشرت 05:02 ووصلت 05:10). الآن معاملة: تُقرأ الجولة على الخادم
       لحظة الكتابة ولا تُكتب إلا إن لم تتغيّر منذ فحص البونص أعلاه (حقل updated)؛ المعاملة لا تُخزَّن في طابور، فإما الآن أو لا شيء. */
    const ref=this.round(gw);
    let r = await this.race(this.db.runTransaction(async tx=>{
      const c=await tx.get(ref);
      const u=(c.exists && c.data().updated) || null;
      if(u!==srvUpdated){ const e=new Error('round changed'); e.changed=true; throw e; }
      tx.set(ref, {fixtures, playerGW:pg, updated:now, cv:this.ROUND_CV});
    }), 30000);
    if(!r.ok) return {ok:false, err: r.err && r.err.changed ? 'تغيّرت الجولة على الخادم أثناء النشر — أعد التحميل ثم انشر' : 'تعذّر نشر الجولة'};
    r = await this.race(this.root().set({gws:st.gws, currentGW:st.currentGW, updated:now}, {merge:true}));
    if(r.ok) this.markPublished(st, now);
    if(!r.ok) return {ok:false, err:'نُشرت المباريات لكن تعذّر تحديث حالة الجولات'};
    await this.publishLock(st);
    return {ok:true};
  },

  /* ---------- احتساب الجولة للجميع ---------- */
  /* يجلب كل المشتركين ويحسب نقاط كل فريق من إحصاءات المباريات.
     الاختيارات = التشكيلة المحفوظة على الخادم (بعد الموعد يرفض الخادم تعديلها)،
     أو لقطة الجولة إن وصلت. ثم يكتب في مستند كل مشترك: السجل والمجموع
     والاختيارات المحتسبة وترحيل الفريق (انتقالات مجانية، تصفير الكرت والخصومات،
     إرجاع فريق الضربة الحرة). ويعيد خلاصة: المتوسط والأعلى والتملّك والصفقات.
     المدير وحده. يمكن تكراره بأمان (لا يُحتسب أحد مرتين). */
  validPicks(p, st){
    if(!p) return false;
    const xi=p.xi||[], bench=p.bench||[], sq=[...xi, ...bench];
    if(xi.length!==11 || bench.length!==(st.rules.squadSize||15)-11 || new Set(sq).size!==sq.length) return false;
    if(sq.some(pid=>!DB.player(pid))) return false;
    if(!TEAM.validateXI(xi, st).ok) return false;
    if(!p.cap || !xi.includes(p.cap) || (p.vice && !xi.includes(p.vice))) return false;
    if(p.chip && !Object.keys((st.rules&&st.rules.chips)||{benchboost:1,triplecap:1,freehit:1,wildcard:1}).includes(p.chip)) return false;
    return true;
  },
  async finalizeForAll(st, gw, computeFn, opts){
    this._badPicks=0; this._alreadyDone=0;
    opts=opts||{};                       // {recompute:true} = إعادة احتساب جولة محتسبة بعد تصحيح نتيجة
    if(!this.admin) return {ok:false, err:'الاحتساب والنشر للمدير فقط'};
    if(!st.fromCloud) return {ok:false, err:'قائمة اللاعبين على هذا الجهاز ليست النسخة المنشورة — أعد تحميل الصفحة ثم حاول'};
    let snap;
    try{ snap = await this.managers().get(); }
    catch(e){ return {ok:false, err:'تعذّر قراءة قائمة المشتركين'}; }
    let skipped=0;

    const fill = t => Object.assign({ squad:[],xi:[],bench:[],cap:null,vice:null,bank:st.rules.budget,
      ft:st.rules.freeTransfers, usedChips:{}, activeChip:null, joinedGW:1,
      transfers:[], gwPicks:{}, pendingHits:0 }, t||{});

    const rows=[], writes=[]; const own={}, transfers={}; let count=0; const board=[];
    const donePts=[];                                            // محتسبون في تشغيل سابق انقطع — يدخلون المتوسط والأعلى
    snap.forEach(d=>{
      const v=d.data();
      // لاعب غير معروف في القائمة = خلل بيانات على هذا الجهاز، لا في فريق المشترك: لا نحذفه من فريقه — نتخطاه ونبلّغ
      if(((v.team&&v.team.squad)||[]).some(pid=>!DB.player(pid))){ skipped++; board.push(this.boardRow(d.id, v)); return; }
      const team=fill(v.team);
      delete team.history;                                       // السجل يُكتب من هنا لا من الفريق
      TEAM.normalize(team, st);                                  // لا لاعب مكرر عند الاحتساب
      const squad=team.squad||[];
      if(!squad.length){                                         // لم يكوّن فريقاً بعد
        if(v.email!==undefined) writes.push([d.id, {email: firebase.firestore.FieldValue.delete()}]);
        return;
      }
      count++;
      squad.forEach(pid=>{ own[pid]=(own[pid]||0)+1; });
      if(team.coach) own[team.coach]=(own[team.coach]||0)+1;
      (team.transfers||[]).filter(t=>t.gw===gw).forEach(t=>{
        transfers[t.in]=transfers[t.in]||{in:0,out:0};   transfers[t.in].in++;
        transfers[t.out]=transfers[t.out]||{in:0,out:0}; transfers[t.out].out++;
      });
      const joined = v.joinedGW || team.joinedGW || 1;
      if(joined > gw){ board.push(this.boardRow(d.id, v)); return; }                                    // اشترك بعد هذه الجولة
      const prev=(v.history||[]).find(h=>h.gw===gw);
      if(prev && (team.rolledGW||0)>=gw && !opts.recompute){ this._alreadyDone=(this._alreadyDone||0)+1; donePts.push(+prev.pts||0); board.push(this.boardRow(d.id, v)); return; }   // محتسبة ومرحَّلة مسبقاً
      team.gwPicks = team.gwPicks||{};
      /* لقطة تشكيلة غير صالحة (عُدّلت من المتصفح: 15 لاعباً في التشكيلة، كابتن من خارجها، كرت غير معروف…)
         لا تُعتمد — تُبنى من الفريق المقفل على الخادم عند الموعد (منصور 2026-09-30) */
      if(team.gwPicks[gw] && !this.validPicks(team.gwPicks[gw], st)){ team.gwPicks[gw]=null; this._badPicks=(this._badPicks||0)+1; }
      if(team.gwPicks[gw] && !GWADMIN.snapOK(team.gwPicks[gw], gw, st)) team.gwPicks[gw]=null;   /* لقطة قبل الموعد (2026-11-29) */
      /* إعادة احتساب جولة سابقة بلا تشكيلة محفوظة صالحة: لا نحسبها بفريق اليوم (قد يضم صفقات جولة لاحقة) — تبقى نتيجتها كما هي */
      if(opts.recompute && prev && !team.gwPicks[gw]){ donePts.push(+prev.pts||0); board.push(this.boardRow(d.id, v)); return; }
      if(!team.gwPicks[gw]){
        team.gwPicks[gw] = TEAM.picksFrom(team);
        // احتساب جولة سابقة بلا لقطة: الكرت المفعّل الآن يخص الجولة الجارية لا هذه — لا يُحسب ولا يُستهلك
        if(gw < st.currentGW){ team.gwPicks[gw].chip=null; team.gwPicks[gw].hits=0; }
      }
      // إعادة الاحتساب: نفس الاختيارات المحفوظة، نقاط جديدة من الإحصاءات المصحَّحة
      const res = (prev && !opts.recompute)
        ? {total:+prev.pts||0, benchPts:+prev.benchPts||0, chip:prev.chip||null, hits:+prev.hits||0}
        : computeFn(team, gw);
      rows.push({uid:d.id, data:v, team, res});
    });

    rows.sort((a,b)=>b.res.total-a.res.total);
    let prevPts=null, rank=0;
    rows.forEach((r,i)=>{ if(prevPts===null || r.res.total<prevPts){ rank=i+1; prevPts=r.res.total; } r.rank=rank; });

    rows.forEach(r=>{
      const prevDet=((r.data.history||[]).find(h=>h.gw===gw)||{}).det;
      const det=(r.res.rows && r.res.rows.length) ? TEAM.detOf(r.res) : prevDet;
      const hist=(r.data.history||[]).filter(h=>h.gw!==gw).concat([Object.assign({
        gw, pts:r.res.total, benchPts:r.res.benchPts, rank:r.rank,
        chip:r.res.chip||null, hits:r.res.hits||0
      }, det ? {det} : {})]).sort((a,b)=>a.gw-b.gw)
        /* منصور 2026-12-02 «اعادة احتساب عدلها»: سجل الخادم يحفظ det مصفوفات متداخلة (REST يقبلها) والـSDK يرفضها
           («Nested arrays are not supported») فكانت إعادة الاحتساب تفشل كلها — نكتبها نصوصاً، وengine.fromHistory يقرأ الصيغتين */
        .map(h=>Array.isArray(h.det) && h.det.some(Array.isArray) ? Object.assign({}, h, {det:h.det.map(x=>Array.isArray(x)? x.join('|') : x)}) : h);
      GWADMIN.rollover(r.team, gw, st);
      const team = JSON.parse(JSON.stringify(r.team));           // لا undefined في Firestore
      board.push(this.boardRow(r.uid, r.data, hist, hist.reduce((s,h)=>s+(h.pts||0), 0)));
      /* تدقيق 2026-11-09 (C2): إعادة الاحتساب كانت تكتب الفريق كاملاً بنسخة قُرئت قبل دقائق فتمسح صفقات الجولة المفتوحة —
         الآن تكتب النقاط والسجل فقط. والاحتساب العادي يرفع رقم نسخة الفريق فيُرفض أي حفظ من جهاز لم يرَ الترحيل */
      if(opts.recompute) writes.push([r.uid, { history: hist, total: hist.reduce((s,h)=>s+(h.pts||0), 0), lastGW: Math.max(gw, +r.data.lastGW||0) }]);
      else { team.rev = (+((r.data.team||{}).rev)||0) + 1;
        writes.push([r.uid, {
          history: hist,
          total: hist.reduce((s,h)=>s+(h.pts||0), 0),
          lastGW: gw,
          team,
          email: firebase.firestore.FieldValue.delete()
        }]); }
    });

    // الكتابة على دفعات (حد Firestore 500 عملية للدفعة). 2026-10-11: دفعة 400 فريق تستغرق أكثر من 20 ث
    // (كل فريق بسجل اختياراته) فكانت «تفشل» وهي تُكتب فعلاً — 200 لكل دفعة ومهلة دقيقتين
    let done=0;
    for(let i=0;i<writes.length;i+=100){
      const chunk=writes.slice(i,i+100);
      const batch=this.db.batch();
      chunk.forEach(([uid,data])=>batch.set(this.managers().doc(uid), data, {merge:true}));
      const w = await this.race(batch.commit(), this.OP_MS.batch);
      if(!w.ok) return {ok:false, err:`تعذّر حفظ نتائج المشتركين (${done} من ${writes.length})`, done};
      done += chunk.length;
    }
    /* المتوسط والأعلى على كل من احتُسب في الجولة، لا على من احتُسب في هذا التشغيل وحده —
       2026-10-21: الجولة 5 نُشرت 36 / 51 والحقيقي 48 / 98 لأن احتساباً سابقاً انقطع فتخطّى هذا التشغيل من رُحّلت فرقهم */
    const pts=rows.map(r=>r.res.total).concat(donePts);
    board.sort((a,b)=>b.total-a.total || a.name.localeCompare(b.name,'ar'));
    return { ok:true, count, ranked:rows.length, own, transfers, board, skipped, alreadyDone:this._alreadyDone||0,
      avg: pts.length? Math.round(pts.reduce((a,b)=>a+b,0)/pts.length) : null,
      high: pts.length? Math.max(...pts) : null };
  },

  /* ---------- إصلاح كل الفرق وإرجاع الكروت ----------
     لكل مشترك: إزالة التكرار وإصلاح التشكيلة، وتصفير الكروت المستخدمة (تعود كلها متاحة).
     الكرت المفعّل للجولة الحالية يبقى مفعّلاً (يقدر يلغيه). repairedAt يجعل الأجهزة تعتمد النسخة الجديدة. */
  async repairAll(st, opts){
    opts=opts||{};
    if(!this.admin) return {ok:false, err:'للمدير فقط'};
    if(!st.fromCloud) return {ok:false, err:'قائمة اللاعبين على هذا الجهاز ليست النسخة المنشورة — أعد تحميل الصفحة ثم حاول'};
    let snap;
    try{ snap = await this.managers().get(); }
    catch(e){ return {ok:false, err:'تعذّرت قراءة قائمة المشتركين'}; }
    const now=new Date().toISOString();
    const writes=[]; let fixed=0, chips=0;
    snap.forEach(d=>{
      const v=d.data(); if(!v.team || !(v.team.squad||[]).length) return;
      if((v.team.squad||[]).some(pid=>!DB.player(pid))) return;   // لاعب غير معروف على هذا الجهاز: لا نلمس هذا الفريق
      const team=JSON.parse(JSON.stringify(v.team));
      const changed=TEAM.normalize(team, st);
      const hadChips=Object.values(team.usedChips||{}).some(n=>n>0);
      if(opts.resetChips){ team.usedChips={}; }
      if(changed) fixed++;
      if(opts.resetChips && hadChips) chips++;
      if(changed || (opts.resetChips && hadChips)){
        /* تدقيق 2026-11-09 (M8): الحقول التي تغيّرت فقط، والرقم يُزاد على الخادم — لا يُكتب فريق كامل قُرئ قبل دقائق فوق حفظ المشترك */
        const up={'team.repairedAt':now, 'team.rev':firebase.firestore.FieldValue.increment(1)};
        if(changed) ['squad','xi','bench','cap','vice'].forEach(k=>{ up['team.'+k]=team[k]===undefined? null : team[k]; });
        if(opts.resetChips) up['team.usedChips']={};
        writes.push([d.id, up]);
      }
    });
    let done=0;
    for(let i=0;i<writes.length;i+=400){
      const chunk=writes.slice(i,i+400);
      const batch=this.db.batch();
      chunk.forEach(([uid,data])=>batch.update(this.managers().doc(uid), data));
      const w = await this.race(batch.commit(), this.OP_MS.batch);
      if(!w.ok) return {ok:false, err:`تعذّر الحفظ (${done} من ${writes.length})`, done};
      done += chunk.length;
    }
    // فرق هذا الجهاز
    for(const uid in st.teams){ const t=st.teams[uid]; if(TEAM.normalize(t, st) || opts.resetChips){ if(opts.resetChips) t.usedChips={}; t.repairedAt=now; } }
    return {ok:true, total:snap.size, fixed, chips, written:writes.length};
  },

  /* ---------- ترقية الميزانية (المدرب): +5 لكل فريق مرة واحدة ----------
     repairedAt تجعل كل جهاز يعتمد نسخة الخادم بدل طمسها بنسخته القديمة. */
  async bumpBudget(st){
    if(!this.admin) return {ok:false, err:'الترقية للمدير فقط'};
    if(typeof COACH_UPGRADE==='undefined') return {ok:false, err:'ملف المدرب غير محمّل'};
    let snap;
    try{ snap = await this.managers().get(); }
    catch(e){ return {ok:false, err:'تعذّرت قراءة قائمة المشتركين'}; }
    const now=new Date().toISOString();
    const writes=[]; let bumped=0;
    snap.forEach(d=>{
      const v=d.data(); if(!v.team || !(v.team.squad||[]).length) return;
      const team=JSON.parse(JSON.stringify(v.team));
      if(COACH_UPGRADE.bumpTeam(team, st)){ bumped++;
        writes.push([d.id, {'team.bank':firebase.firestore.FieldValue.increment(Math.round((team.bank-(+v.team.bank||0))*10)/10), 'team.bankBase':team.bankBase, 'team.bankVer':team.bankVer,
          'team.repairedAt':now, 'team.rev':firebase.firestore.FieldValue.increment(1)}]); }
    });
    let done=0;
    for(let i=0;i<writes.length;i+=400){
      const chunk=writes.slice(i,i+400);
      const batch=this.db.batch();
      chunk.forEach(([uid,data])=>batch.update(this.managers().doc(uid), data));
      const w = await this.race(batch.commit(), this.OP_MS.batch);
      if(!w.ok) return {ok:false, err:`تعذّر الحفظ (${done} من ${writes.length})`, done};
      done += chunk.length;
    }
    for(const uid in st.teams){ if(COACH_UPGRADE.bumpTeam(st.teams[uid], st)) st.teams[uid].repairedAt=now; }
    return {ok:true, total:snap.size, bumped};
  },

  /* ---------- الدوريات ---------- */
  async createLeague(name, type){
    if(!this.user) return {ok:false, err:'سجّل الدخول أولاً'};
    const code = this.genCode();
    const lg = { name, type: type||'classic', code, owner:this.user.uid,
                 members:[this.user.uid], createdGW:(DB.state? DB.state.currentGW : 1),
                 created:new Date().toISOString(), global:false };
    try{
      const ref = await this.leaguesCol().add(lg);
      return {ok:true, lg:{...lg, id:ref.id}};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },

  /* دوريات مشترك آخر الخاصة (صفحة المدير) — استعلام واحد */
  async leaguesOf(uid){
    try{
      const q = await this.leaguesCol().where('members','array-contains',uid).get();
      const out=[]; q.forEach(d=>{ const v=d.data(); out.push({id:d.id, name:v.name, type:v.type||'classic', members:v.members||[], createdGW:v.createdGW||1, code:v.code}); });
      return out;
    }catch(e){ return []; }
  },
  /* صورة + ملاحظة تحت اسم الدوري الخاص — لصاحب الدوري فقط (قاعدة leagues: «The league owner may edit their own league») — منصور 2026-10-08 */
  async saveLeagueInfo(id, info){
    if(!this.user) return {ok:false, err:'سجّل دخولك أولاً'};
    try{
      await this.leaguesCol().doc(id).update({ banner: info.banner||'', note: info.note||'', infoUpdated: new Date().toISOString() });
      return {ok:true};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },
  /* مغادرة دوري خاص: يحذف المشترك نفسه فقط من members (قاعدة Firestore «Leaving» تسمح بذلك) — منصور 2026-10-08 */
  async leaveLeague(id){
    if(!this.user) return {ok:false, err:'سجّل دخولك أولاً'};
    try{
      await this.leaguesCol().doc(id).update({ members: firebase.firestore.FieldValue.arrayRemove(this.user.uid) });
      return {ok:true};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },
  async joinLeague(code){
    if(!this.user) return {ok:false, err:'سجّل الدخول أولاً'};
    code = String(code||'').trim().toUpperCase();
    try{
      const q = await this.leaguesCol().where('code','==',code).limit(1).get();
      if(q.empty) return {ok:false, err:'رمز الدوري غير صحيح'};
      const d = q.docs[0], lg = d.data();
      if((lg.members||[]).includes(this.user.uid)) return {ok:false, err:'أنت عضو في هذا الدوري'};
      await d.ref.update({ members: firebase.firestore.FieldValue.arrayUnion(this.user.uid) });
      return {ok:true, lg:{...lg, id:d.id, members:(lg.members||[]).concat([this.user.uid])}};
    }catch(e){ return {ok:false, err:this.errAr(e)}; }
  },

  async myLeagues(){
    if(!this.user) return [];
    try{
      const q = await this.leaguesCol().where('members','array-contains',this.user.uid).get();
      const out=[]; q.forEach(d=>out.push({...d.data(), id:d.id}));
      return out;
    }catch(e){ return []; }
  },

  /* صفوف دوري خاص — يقرأ مستندات أعضائه */
  async leagueRows(lg){
    const ids=(lg.members||[]).slice(0,300);
    const out=[];
    for(let i=0;i<ids.length;i+=10){
      const part=ids.slice(i,i+10);
      try{
        const q=await this.managers().where(firebase.firestore.FieldPath.documentId(),'in',part).get();
        q.forEach(d=>{ const v=d.data();
          const hist=(v.history||[]).filter(h=>lg.global || h.gw>=(lg.createdGW||1));
          out.push({ id:d.id, name:v.username||'مشترك', teamName:v.teamName||'', hist,
                     total:hist.reduce((s,h)=>s+(h.pts||0),0),
                     last:hist.length? (+hist[hist.length-1].pts||0):0 });
        });
      }catch(e){ /* تجاهل الدفعة المتعذّرة */ }
    }
    out.sort((a,b)=>b.total-a.total);
    return out;
  },

  genCode(){
    const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s='';
    for(let i=0;i<6;i++) s+=A[Math.floor(Math.random()*A.length)];
    return s;
  },
};
