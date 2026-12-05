/* =========================================================
   الربط مع موقع محمد الفيلكاوي — mfsoccer.com
   البيانات تُقرأ مباشرة من قاعدة بياناته (Firestore) وتُسكب
   في محرر النتائج: النتيجة، الأهداف والصناعة، الكروت، الجزاءات.
   البونص والتشكيلات تبقى يدوية إلى أن ينزلها الموقع.
   ========================================================= */
/* لاعبون انضموا للكشف قبل إدخالهم في كشوفات الموقع (نفس SQUAD_ADD في index.html للموقع).
   يُدمجون في squads عند القراءة فيصلون لسحب الكشوفات كلاعبين جدد بانتظار التأكيد، و price = سعره المقترح في اللعبة. */
const MF_SQUAD_ADD = {
  'العربي': [ {n:'وليد ولد الشيخ', p:'CAM', s:0, price:8.5}, {n:'علي عبدالرسول', p:'LB', s:16}, {n:'علي الدوخي', p:'ST', s:9}, {n:'عمر العازمي', p:'CM', s:27}, {n:'حسين كنكوني', p:'GK', s:1}, {n:'حسين العريان', p:'ST', s:99}, {n:'عايد ماجد', p:'CB', s:36}, {n:'يوسف صباح', p:'CAM', s:70}, {n:'حمد الحربي', p:'CDM', s:12}, {n:'فواز الداوود', p:'CAM', s:88}, {n:'سعود العنبري', p:'ST', s:40}, {n:'حسين اشكناني', p:'CM', s:8}, {n:'طلال المطرود', p:'RB', s:0}, {n:'صالح الرويضان', p:'LM', s:90}, {n:'بدر الدين سوياد', p:'CB', s:0} ],
  'النصر':  [ {n:'مسفر العدواني', p:'ST', s:0}, {n:'ابراهيم الظفيري', p:'CM', s:25}, {n:'احمد الرشيدي', p:'CB', s:14}, {n:'محمد عجاج', p:'GK', s:1}, {n:'مزيد نواف', p:'ST', s:88} ],   /* بلا سعر مقترح: يحدّده المدير في «لاعبون جدد بانتظار التأكيد» */
  'الفحيحيل': [ {n:'فهد الشلال', p:'LM', s:19}, {n:'احمد الشمري', p:'GK', s:22}, {n:'عبدالرحمن سالم', p:'CB', s:12} ],
  'الساحل': [ {n:'فاضل الصراف', p:'LM', s:20} ],
  'القادسية': [ {n:'ناصر الرواحي', p:'RM', s:0} ],   /* منصور 2026-09-20: جناح أيمن عُماني — بلا سعر مقترح، يحدّده المدير */
  'السالمية': [ {n:'فهد العميري', p:'RB', s:94}, {n:'علي دشتي', p:'CB', s:28} ],
  'الجهراء': [ {n:'عبدالرحمن الاصيمع', p:'RM', s:10}, {n:'عبدالعزيز المسافر', p:'GK', s:0}, {n:'محمد الرشيدي', p:'GK', s:39} ],
};
/* انتقالات (نفس SQUAD_MOVE في index.html): تُطبّق على squads عند القراءة، فيلتقطها سحب الكشوفات كانتقال ويبقى السعر. */
/* تصحيح رقم القميص (نفس SQUAD_NUM في index.html) */
const MF_SQUAD_NUM = [
  {c:'العربي', n:'احمد عادي', s:26},
  {c:'العربي', n:'عايد ماجد', s:36},
  {c:'العربي', n:'حسين اشكناني', s:8, p:'CM'},
  {c:'الجهراء', n:'تركي المطيري', s:22, p:'CM'},
  {c:'الجهراء', n:'عبدالرحمن الاصيمع', s:10, p:'RM'},
];
/* إعادة تسمية (نفس SQUAD_RENAME في index.html) */
const MF_SQUAD_RENAME = [
  {c:'الجهراء', from:'تركي المطيري (وسط)', to:'تركي المطيري'},
];
const MF_SQUAD_MOVE = [
  {n:'بدر طارق', from:'العربي', to:'كاظمة', s:77},
  {n:'شيلدون', from:'العربي', to:'الصليبخات', s:33},   // منصور 2026-09-22
  {n:'مزيد نواف', from:'النصر', to:'الشباب', s:0, p:'CAM'},   // منصور 2026-10-08 (مزيد المطيري)
];
const MFSYNC = {
  URL: 'https://firestore.googleapis.com/v1/projects/mfsoccer-c7ee4/databases/(default)/documents/seasons/2026-2027?key=AIzaSyD_ZzAE4HEKPIuAKCmta8tzN5KOa8IUfuo',

  /* فك ترميز قيم Firestore */
  un(v){
    if(v==null) return null;
    if('stringValue' in v) return v.stringValue;
    if('integerValue' in v) return +v.integerValue;
    if('doubleValue' in v) return v.doubleValue;
    if('booleanValue' in v) return v.booleanValue;
    if('nullValue' in v) return null;
    if('timestampValue' in v) return v.timestampValue;
    if('arrayValue' in v) return (v.arrayValue.values||[]).map(x=>this.un(x));
    if('mapValue' in v){ const o={}; for(const k in (v.mapValue.fields||{})) o[k]=this.un(v.mapValue.fields[k]); return o; }
    return v;
  },

  /* ───── المباريات المؤجلة (منصور 2026-09-30: «المؤجلة تُحسب في جولة موعدها الفعلي») ─────
     نافذة الجولة n = من أول مباراة «في موعدها» فيها حتى بداية الجولة التالية. مباراة نُقل موعدها بعيداً
     عن بقية جولتها (أكثر من 4 أيام عن منتصف مواعيدها) تُحسب في الجولة التي يقع موعدها الجديد في نافذتها
     — فيلعب الفريق مباراتين في تلك الجولة (جولة مزدوجة)، ولا تُنقل أبداً إلى جولة أُغلقت.
     مباراة لم تُلعب ومضى على موعدها يوم (أو بلا موعد وقد بدأت جولتها قبل 3 أيام) = مؤجلة (P):
     لا تمنع إغلاق جولتها، وتعود تلقائياً حين يُكتب لها موعد جديد. لا يعتمد على أي جدول مسبق. */
  gwWindows(data){
    const by={};
    (data.matches||[]).filter(m=>(!m.comp||m.comp==='الدوري') && m.date).forEach(m=>{
      const t=kwDate(m.date+'T'+(m.time||'18:00')).getTime(); if(isNaN(t)) return; (by[+m.round]=by[+m.round]||[]).push(t); });
    const win={};
    Object.keys(by).forEach(r=>{ const a=by[r].sort((x,y)=>x-y), med=a[Math.floor(a.length/2)];
      const on=a.filter(t=>Math.abs(t-med)<=4*86400e3); win[r]={start:Math.min(...on), med}; });
    return win;
  },
  gwOf(m, win, st){
    st=st||DB.state; const r=+m.round, total=(st.rules&&st.rules.totalGWs)||22;
    /* تدقيق 2026-11-09 (C4): مباراة لُعبت ولها مباراة منتهية في الفانتسي تبقى في جولتها — كانت مؤجلة لُعبت لاحقاً تنتقل للجولة التالية
       بعد إغلاق جولتها فتُنشأ لها مباراة ثانية ويأخذ اللاعبون نقاطها مرتين */
    { const h=this.clubId(m.home), a=this.clubId(m.away);
      /* نفس المباراة لا نفس الطرفين فقط: الطرفان قد يتقابلان مرتين بنفس الأرض في الموسم — فالمطابقة بيوم المباراة أيضاً */
      const day=String(m.date||'').slice(0,10);
      const pin=h && a && day && (st.fixtures||[]).find(x=>x.status==='F' && x.h===h && x.a===a && String(x.date||'').slice(0,10)===day);
      if(pin) return pin.gw; }
    const fin=n=>((st.gws||[]).find(g=>g.n===n)||{}).status==='finished';
    if(!m.date || !win) return r;
    if(this.notedPP(m)) return r;   /* «مؤجلة» على الموقع بموعد مؤقت: تبقى في جولتها مؤجلة حتى يُكتب موعدها الفعلي */
    const t=kwDate(m.date+'T'+(m.time||'18:00')).getTime(); const w=win[r];
    if(isNaN(t) || !w || Math.abs(t-w.med)<=4*86400e3) return r;          // في موعد جولته
    let g=r; for(let n=1;n<=total;n++){ if(win[n] && win[n].start<=t) g=n; }   // آخر جولة بدأت قبل موعدها الجديد
    if(fin(g) && !fin(r)) g=r;                                              // لا نقل إلى جولة أُغلقت
    while(g<=total && fin(g)) g++;
    return Math.min(total, Math.max(1, g));
  },
  /* ملاحظة «مؤجلة» على الموقع (منصور 2026-10-29: الكويت × كاظمة ج7 كُتب لها 18/12 موعداً مؤقتاً فنُقلت لجولة ديسمبر
     وظهر «الكويت ضد الساحل» في الجولة 7). تُرفع الملاحظة من الموقع حين يُحدَّد الموعد الفعلي. */
  notedPP(m){ return /مؤج/.test(m.note||'') && !(m.status==='ft'); },
  postponed(m, win, data){
    if(this.isPlayed(m, data)) return false;
    if(this.notedPP(m)) return true;
    if(!m.date){
      /* بلا تاريخ وباقي مباريات جولتها لها مواعيد = مؤجلة رسمياً (جدول الاتحاد 2026-10-02: «يحدد لاحقا») */
      const ms=(data&&data.matches)||[];
      if(ms.some(x=>x!==m && +x.round===+m.round && (!x.comp||x.comp===(m.comp||'الدوري')) && x.date)) return true;
      const w=win&&win[+m.round]; return !!(w && Date.now() > w.start + 3*86400e3); }
    const ko=kwDate(m.date+'T'+(m.time||'23:59')).getTime();
    return !isNaN(ko) && Date.now() > ko + 24*3600e3;
  },

  /* هل انتهت المباراة؟ (منصور 2026-09-30) — «لُعبت» تصير صحيحة من أول هدف أثناء اللعب، فكان إغلاق الجولة
     ممكناً والمباراة الأخيرة جارية. مثل matchOver في الموقع: «انتهت» صراحة، أو ليست في مرحلة جارية
     (قبل/شوط أول/استراحة/شوط ثانٍ) ومضى على انطلاقها ساعتان (بلا موعد: نهاية يوم المباراة). */
  isOver(m, data){
    if(!this.isPlayed(m, data)) return false;
    if(m.status==='ft') return true;
    if(!m.date) return false;
    const ko = kwDate(m.date+'T'+(m.time||'23:59'));
    /* حالة شوط عالقة (الكويت–الجهراء ج3 بقيت «h1» شهراً فجُمّدت الدقائق عند 45): بعد 6 ساعات من الانطلاق تُعدّ منتهية مهما كانت الحالة (منصور 2026-10-10) */
    if(['pre','h1','ht','h2','e1','e2','pso'].includes(m.status)) return !isNaN(ko) && Date.now() > ko.getTime() + 6*3600e3;
    return !isNaN(ko) && Date.now() > ko.getTime() + 2*3600e3;
  },

  /* الدقيقة الحالية (0-120) لمباراة جارية (منصور 2026-10-09: الشباك النظيفة لا تُحسب قبل الدقيقة 60):
     من ساعة المحرّر (m.pst = لحظة بداية الشوط) وإلا تقدير من موعد الانطلاق (ربع ساعة استراحة). */
  liveMinute(m){
    if(m.status==='ht') return 45;
    const P={h1:[0,45],h2:[45,90],e1:[90,105],e2:[105,120]}[m.status];
    if(P && +m.pst) return Math.min(P[1], P[0]+Math.max(0, Math.floor((Date.now()- +m.pst)/60000))+1);
    const ko=m.date ? kwDate(m.date+'T'+(m.time||'23:59')).getTime() : NaN; if(isNaN(ko)) return null;
    const el=Math.max(0, Math.floor((Date.now()-ko)/60000));
    if(m.status==='h1') return Math.min(45, el);                 /* الشوط الأول المتأخر لا يُقدَّر بأكثر من 45 */
    if(m.status==='e1') return Math.max(91, Math.min(105, el));
    if(m.status==='e2') return Math.max(106, Math.min(120, el));
    if(m.status==='h2') return Math.max(46, Math.min(90, el-15));
    return el<=45 ? el : el<60 ? 45 : Math.min(90, el-15);
  },

  /* هل لُعبت المباراة فعلاً؟ الموقع يخزّن 0-0 كقيمة افتراضية للمباريات القادمة،
     فلا تُعدّ نتيجةً إلا إذا مضى موعد الانطلاق (أو سُجّلت أهداف). بلا موعد: لا. */
  isPlayed(m, data){
    const has = m.hg!=null && m.ag!=null && m.hg!=='' && m.ag!=='';
    if(!has) return false;
    if((+m.hg||0)+(+m.ag||0) > 0) return true;
    /* المحرّر اختار مرحلة اللعب (منصور 2026-10-09): بدأت فعلاً ولو قبل الموعد المكتوب أو بلا تشكيلة بعد */
    if(['h1','ht','h2','e1','e2','pso','ft'].includes(m.status)) return true;
    if(!m.date) return false;
    const ko = kwDate(m.date+'T'+(m.time||'23:59'));      // توقيت الكويت دائماً، لا توقيت جهاز الزائر
    if(isNaN(ko) || ko.getTime() > Date.now()) return false;
    /* 0-0 بعد الموعد: لا تُعدّ نتيجة إلا بدليل لعب (تشكيلة مسجّلة على الموقع) — وإلا فمباراة مؤجلة/لم تُدخل بياناتها بعد */
    if(data && Array.isArray(data.lineups)){
      const comp = m.comp || 'الدوري';
      return data.lineups.some(x => +x.r === +m.round && (!x.comp || x.comp === comp) && (x.club === m.home || x.club === m.away));
    }
    return true;
  },

  async fetchSeason(){
    const d = await this.fetchSeasonRaw();
    if(d && d.squads){
      MF_SQUAD_RENAME.forEach(r=>{ const l=d.squads[r.c]; if(!Array.isArray(l)) return; const nm=e=>String(typeof e==='string'?e:(e&&e.n)||'').trim();
        if(!l.some(e=>nm(e)===r.from)) return;
        d.squads[r.c]=l.filter(e=>nm(e)!==r.to).map(e=>nm(e)===r.from ? Object.assign({}, typeof e==='object'?e:{}, {n:r.to}) : e); });
      for(const c in MF_SQUAD_ADD){
        if(!Array.isArray(d.squads[c])) continue;
        MF_SQUAD_ADD[c].forEach(x=>{ if(!d.squads[c].some(e=>this.norm(typeof e==='string'?e:(e&&e.n))===this.norm(x.n))) d.squads[c].push({n:x.n, p:x.p, s:x.s}); });
      }
      MF_SQUAD_NUM.forEach(x=>{ const l=d.squads[x.c]; if(!Array.isArray(l)) return;
        const i=l.findIndex(e=>this.norm(typeof e==='string'?e:(e&&e.n))===this.norm(x.n)); if(i<0) return;
        l[i]=Object.assign({}, typeof l[i]==='object'?l[i]:{n:l[i]}, {s:x.s}, x.p?{p:x.p}:{}); });
      MF_SQUAD_MOVE.forEach(mv=>{ const nm=e=>this.norm(typeof e==='string'?e:(e&&e.n)), src=d.squads[mv.from], dst=d.squads[mv.to];
        if(!Array.isArray(dst)) return;
        /* يُشال من ناديه القديم دائماً — MF_SQUAD_ADD يرجّعه للقديم لو كان بالجديد أصلاً (منصور 2026-10-08) */
        const i=Array.isArray(src)?src.findIndex(e=>nm(e)===this.norm(mv.n)):-1, old=i>=0?src.splice(i,1)[0]:{};
        if(dst.some(e=>nm(e)===this.norm(mv.n))) return;
        dst.push(Object.assign({p:''}, typeof old==='object'?old:{}, {n:mv.n, s:mv.s}, mv.p?{p:mv.p}:{})); });
      /* أسماء كشوف الموقع لكل نادٍ — تمنع المطابقة التقريبية لاسم موجود حرفياً في الكشف (انظر resolvePlayer) */
      const site={};
      for(const c in d.squads){ const cid=this.clubId(c); if(!cid || !Array.isArray(d.squads[c])) continue;
        site[cid]=new Set(d.squads[c].map(e=>this.norm(typeof e==='string'?e:(e&&e.n))).filter(Boolean)); }
      this._site=site;
    }
    return d;
  },
  async fetchSeasonRaw(){
    /* الزائر: لقطة CDN (/api/doc) بلا أي قراءة من Firestore — تتجدد كل دقيقة (منصور 2026-09-30: حصة القراءة).
       المدير يقرأ Firestore مباشرة (أحدث نسخة عند الاحتساب). */
    if(!(typeof CLOUD!=='undefined' && CLOUD.admin)){
      try{ const r=await fetch('/api/doc/2026-2027', {cache:'no-cache'}); if(r.ok){ const d=await r.json(); if(d && Array.isArray(d.matches)) return d; } }catch(e){}
    }
    // الأفضل: نفس اتصال Firestore الذي تستعمله اللعبة (قراءة واحدة، بلا مفتاح REST الذي يُحدّ بـ429)
    if(typeof CLOUD!=='undefined' && CLOUD.ready && CLOUD.db){
      try{
        const s = await CLOUD.db.collection('seasons').doc('2026-2027').get();
        if(s.exists) return s.data();
      }catch(e){ /* نجرّب REST أدناه */ }
    }
    const r = await fetch(this.URL);
    if(!r.ok) throw new Error('تعذر الوصول لموقع mfsoccer (HTTP '+r.status+')');
    const j = await r.json();
    const d = {};
    for(const k in j.fields) d[k]=this.un(j.fields[k]);
    return d;
  },

  /* تطبيع الأسماء العربية للمطابقة: إزالة رقم القميص والمسافات وتوحيد الهمزات */
  norm(s){
    return (s||'')
      .replace(/^[\s\d]+\s*-?\s*/,'')
      .replace(/[ً-ٰٟـ]/g,'')   /* التشكيل والتطويل (محمود الأســود) — منصور 2026-09-30 */
      .replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
      .replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ء/g,'').replace(/ث/g,'ت')
      .replace(/\s+/g,'');
  },

  clubId(name){
    const alias = {'الصليبخات':'SLB','الصليبيخات':'SLB'};
    const n=(name||'').trim();
    if(alias[n]) return alias[n];
    const c = DB.state.clubs.find(c=>this.norm(c.name)===this.norm(n));
    return c? c.id : null;
  },

  lev(a,b){
    if(Math.abs(a.length-b.length)>2) return 9;
    const m=[...Array(a.length+1)].map((_,i)=>[i,...Array(b.length).fill(0)]);
    for(let j=0;j<=b.length;j++) m[0][j]=j;
    for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++)
      m[i][j]=Math.min(m[i-1][j]+1, m[i][j-1]+1, m[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
    return m[a.length][b.length];
  },

  /* أسماء يكتبها الموقع مختلفة عن قوائمنا */
  ALIAS: {
    'JAH|عبدالله السعيدي':'عبدالله الداحس',
    /* الموقع «أبوبكر دومبيا» وكشفنا «أبوبكر دوما» — كان يُطابَق بليفنشتاين (فرق
       حرفين) وهو هامش رفيع: أي لاعب تضامن باسم قريب قد يسرق المطابقة. المدخل
       هنا يجعلها حرفية. يُحذف متى وُحِّد الاسم في كشف الفانتسي، وإلى ذلك الحين
       لا يضر: إن لم يوجد «أبوبكر دوما» يسقط السطر وتكمل المطابقة العادية. */
    'TDM|أبوبكر دومبيا':'أبوبكر دوما',
    /* الموقع صار يكتب الاسم الكامل «خالد محمد سعدون» (النصر #15) وكشفنا «خالد محمد» — الفرق أكثر من حرفين فكان يُعدّ
       لاعباً جديداً (ظهر في «لاعبون جدد بانتظار التأكيد») ولا تُحتسب له نقاط من الجولة 9 (منصور 2026-11-28) */
    'NSR|خالد محمد سعدون':'خالد محمد',
  },

  resolvePlayer(mfName, clubId, report){
    const raw0=String(mfName||'').trim();
    // الموقع يكتب أحياناً رقم القميص وحده («17») — نطابقه بالرقم
    if(/^\d{1,2}$/.test(raw0)){
      const byNo=DB.state.players.find(p=>p.club===clubId && +p.shirt===+raw0 && p.status!=='u')
               || DB.state.players.find(p=>p.club===clubId && +p.shirt===+raw0);
      if(byNo) return byNo;
      if(report) report.unmatched.push(`رقم ${raw0} (${DB.club(clubId).name})`);
      return null;
    }
    const clean=raw0.replace(/^[\s\d]+\s*-?\s*/,'').trim();
    const al=this.ALIAS[clubId+'|'+clean];
    if(al){ const p=DB.state.players.find(x=>x.club===clubId && x.name===al); if(p) return p; }
    const nm=this.norm(mfName);
    if(!nm) return null;
    /* اسم بتمييز بين قوسين («تركي المطيري (وسط)») = لاعب مستقل: مطابقة حرفية فقط، وإلا لورث نقاط ومالكي صاحب الاسم الأصلي */
    const exactOnly=/[()]/.test(clean);
    const forced=(typeof FORCED_STATUS!=='undefined')?FORCED_STATUS:{};   /* لاعب محذوف من الكشف لا يُطابق أي اسم من الموقع */
    const squad=[...DB.state.players.filter(p=>p.club===clubId && !forced[p.id]),
                 ...DB.state.players.filter(p=>p.club!==clubId && (p.exClubs||[]).includes(clubId))];
    let hit = squad.find(p=>this.norm(p.name)===nm);
    /* لاعب منقول في MF_SQUAD_MOVE ولم يُنفَّذ نقله في كشف اللعبة بعد (مثل «مزيد نواف» النصر ← الشباب): نجده بالاسم في ناديه القديم */
    if(!hit && typeof MF_SQUAD_MOVE!=='undefined' && MF_SQUAD_MOVE.some(mv=>this.norm(mv.n)===nm && this.clubId(mv.to)===clubId))
      hit = DB.state.players.find(p=>this.norm(p.name)===nm && !forced[p.id]) || null;
    if(exactOnly){ if(!hit && report) report.unmatched.push(`${clean} (${DB.club(clubId).name})`); return hit||null; }
    /* اسم موجود حرفياً في كشف النادي على الموقع (وهي الأسماء التي يسحبها المحرّر) ولا يطابق أحداً في اللعبة = لاعب جديد لم يُضف بعد.
       لا مطابقة تقريبية له (منصور 2026-10-09): كانت «علي دشتي» تُعطى لـ«مهدي دشتي» و«عايد ماجد» لـ«يوسف ماجد» قبل إضافتهما.
       المسموح فقط اختلاف إملائي بسيط مع نفس الاسم الأول؛ وإلا لا نقاط لأحد حتى يُضاف اللاعب، ثم تُحسب له تلقائياً. */
    if(!hit && this._site && this._site[clubId] && this._site[clubId].has(nm)){
      const first=w=>this.norm(String(w||'').split(/\s+/)[0]);
      hit = squad.find(p=>this.lev(this.norm(p.name),nm)<=2 && first(p.name)===first(clean)) || null;
      if(!hit && report) report.unmatched.push(`${clean} (${DB.club(clubId).name}) لاعب جديد لم يُضف للعبة`);
      return hit;
    }
    if(!hit) hit = squad.find(p=>{const n=this.norm(p.name); return n.length>3 && nm.length>3 && (n.includes(nm)||nm.includes(n));});
    if(!hit) hit = squad.find(p=>this.lev(this.norm(p.name),nm)<=2);
    if(!hit){
      // مطابقة بالاسم الجزئي الفريد: «فيتور دا سيلفا» عنده = «فيتور فييرا» عندنا
      const raw=(mfName||'').replace(/^[\s\d]+\s*-?\s*/,'');
      /* الاسم الأول وحده لا يكفي (كان «فيصل عجب» يُطابق «فيصل المكيمي»): نطابق باسم العائلة/الأجزاء التالية فقط */
      const parts=raw.split(/\s+/).filter(Boolean);
      const toks=(parts.length>1?parts.slice(1):parts).map(t=>this.norm(t)).filter(t=>t.length>=4 && t!=='عبدالله' && t!=='محمد');
      for(const t of toks){
        const cands=squad.filter(p=>p.name.split(/\s+/).some(w=>this.norm(w)===t));
        if(cands.length===1){ hit=cands[0]; break; }
      }
    }
    if(!hit && report) report.unmatched.push(`${mfName.replace(/^[\s\d]+\s*-?\s*/,'')} (${DB.club(clubId).name})`);
    return hit||null;
  },

  /* ---------- الجدول: من الموقع فقط ----------
     كل مباراة على الموقع (الدوري) تُنشأ أو تُحدَّث عندنا (الفريقان والموعد)؛
     المباراة غير المنتهية التي ليست على الموقع تُحذف. جولة بلا مباريات على
     الموقع تبقى فارغة بلا موعد. لا توليد ولا تخمين. */
  syncFixtures(data, st, opts){
    st=st||DB.state; opts=opts||{};
    const rep={created:0, updated:0, removed:0, notes:[]};
    const total=(st.rules&&st.rules.totalGWs)||22;
    const ms=(data.matches||[]).filter(m=>(!m.comp||m.comp==='الدوري') && +m.round>=1 && +m.round<=total);
    const seen=new Set(), win=this.gwWindows(data);
    ms.forEach(m=>{
      const h=this.clubId(m.home), a=this.clubId(m.away);
      if(!h||!a){ rep.notes.push(`نادٍ غير معروف: ${m.home} × ${m.away}`); return; }
      const gw=this.gwOf(m, win, st);
      if(gw!==+m.round) rep.notes.push(`مؤجلة: ${m.home} × ${m.away} (ج${m.round}) تُحسب في الجولة ${gw} حسب موعدها`);
      let f=st.fixtures.find(x=>x.gw===gw && !seen.has(x.id) && ((x.h===h&&x.a===a)||(x.h===a&&x.a===h)));
      const date = this.kickoff(m, f);
      if(!f){
        f={ id:fixtureId(gw,h,a), gw, h, a, hs:null, as:null, goals:[], cards:[], pens:[], subs:[], lineups:null,
            venue:DB.club(h).stadium, date, status:'U', est:false, live:null };
        st.fixtures.push(f); rep.created++;
      } else {
        let ch=false;
        if(f.status==='U' && (f.h!==h||f.a!==a)){ f.h=h; f.a=a; f.venue=DB.club(h).stadium; ch=true; }
        if(date && f.date!==date){ f.date=date; ch=true; }
        if(!date && f.date && f.status!=='F'){ f.date=null; ch=true; }   /* أُلغي موعدها على الموقع (مؤجلة) — لا نُبقي الموعد القديم */
        if(ch) rep.updated++;
      }
      /* مؤجلة ↔ قادمة (النتيجة نفسها يضعها importRound) */
      if(f.status==='U' || f.status==='P'){ const pp=this.postponed(m, win, data); const ns=pp?'P':'U'; if(f.status!==ns){ f.status=ns; rep.updated++; } }
      seen.add(f.id);
    });
    /* بيانات بلا مباريات دوري (خلل مؤقت في القراءة): لا نحذف شيئاً من الجدول (منصور 2026-09-30) */
    if(opts.removeMissing!==false && ms.length>0){
      const before=st.fixtures.length;
      /* مباراة مؤجلة (P) نُقلت لجولة أخرى تُحذف من جولتها الأصلية حتى لو أُغلقت — لا نقاط لها هناك */
      st.fixtures=st.fixtures.filter(f=>seen.has(f.id) || f.status==='F' || (f.status!=='P' && f.status!=='U' && ((st.gws||[]).find(g=>g.n===f.gw)||{}).status==='finished'));   /* «قادمة» في جولة منتهية = خلل (لا تبقى) */
      rep.removed=before-st.fixtures.length;
    }
    st.fixtures.sort((a,b)=>(a.gw-b.gw)||String(a.date||'').localeCompare(String(b.date||'')));
    GWADMIN.refreshDeadlines(st);
    return rep;
  },

  /* سحب الجدول تلقائياً عند فتح اللعبة (كل 3 ساعات) — على كل جهاز، قراءة فقط.
     النتائج والإحصاءات تبقى من نشر المدير؛ هنا الفريقان والموعد فقط. */
  KEYF:'kwf_fx_sync',
  CACHE:'kwf_fx_cache',
  /* آخر جدول مسحوب من الموقع يُطبَّق فوراً (بلا شبكة) بعد كل تحميل/مزامنة من السحابة —
     حتى لا يعود جدول قديم مولَّد من نشر سابق ولو للحظات */
  /* موعد المباراة من الموقع (منصور 2026-11-28 «ليش الديدلاين مكتوب غلط»: ظهر إغلاق الجولة 9 «٦:٠٠ م» بدل 5:20):
     مباراة بلا ساعة على الموقع كانت تأخذ 18:00 افتراضياً، فنسخة قديمة من جدول الموقع (قبل إضافة الساعات) تغلب
     الموعد الصحيح المنشور. الآن: بلا ساعة → نُبقي ساعة مباراتنا إن كانت في اليوم نفسه، و18:00 فقط لمباراة جديدة. */
  kickoff(m, f){
    if(!m || !m.date) return null;
    if(m.time) return m.date+'T'+m.time;
    if(f && f.date && String(f.date).slice(0,10)===m.date) return f.date;
    return m.date+'T18:00';
  },
  applyCached(){
    try{
      const c=JSON.parse(localStorage.getItem(this.CACHE)||'null');
      if(!c || !Array.isArray(c.matches)) return null;
      /* نسخة أقدم من 6 ساعات لا تُطبَّق: كانت تبقى أياماً إن تعثّر السحب وتعيد مواعيد قديمة فوق المنشورة */
      if(!c.at || Date.now()-c.at > 6*3600e3) return null;
      const rep=this.syncFixtures({matches:c.matches}, DB.state, {removeMissing:true});
      if(rep.created||rep.updated||rep.removed){ try{ localStorage.setItem(DB.KEY, JSON.stringify(DB.state)); }catch(e){} }
      return rep;
    }catch(e){ return null; }
  },
  async autoFixtures(force){
    const cached=this.applyCached();
    let last=0; try{ last=+localStorage.getItem(this.KEYF)||0; }catch(e){}
    if(!force && cached && Date.now()-last < 3*3600e3){      // بلا نسخة مخزّنة نسحب فوراً مهما كان التوقيت
      if(cached && (cached.created||cached.updated||cached.removed) && typeof APP!=='undefined') APP.render();
      return cached;
    }
    let data;
    try{ data=await this.fetchSeason(); }catch(e){ return cached; }
    const rep=this.syncFixtures(data, DB.state, {removeMissing:true});
    // النتائج والتشكيلات والتبديلات والأهداف: من الموقع مباشرة على كل جهاز — لا تنتظر المدير
    const win=this.gwWindows(data);   /* المؤجلة المنقولة تُسحب في جولتها الجديدة */
    const played=new Set((data.matches||[]).filter(m=>(!m.comp||m.comp==='الدوري') && this.isPlayed(m, data)).map(m=>this.gwOf(m, win, DB.state)));
    let ev=0;
    for(const gw of [...played].sort((a,b)=>a-b)){ const r=await this.importRound(gw,{quiet:true,data}); if(r) ev+=r.goals+r.subs+r.xi; }
    rep.events=ev; rep.rounds=played.size;
    /* قفل الخادم يتبع الموعد الحقيقي (منصور 2026-09-30): كان يُكتب عند النشر فقط، فإن عُدّل موعد المباراة الأولى
       في الموقع (18:00 ← 18:40) بقي الخادم يرفض التعديلات من 18:00 والواجهة تسمح حتى 18:40 */
    try{ if(typeof CLOUD!=='undefined' && CLOUD.admin){ const st=DB.state, g=(st.gws||[]).find(x=>x.n===st.currentGW), lk=await CLOUD.readLock();
      if(g && g.status!=='finished' && lk && lk.gw===st.currentGW && (lk.deadlineISO||null)!==(g.deadline||null)) await CLOUD.publishLock(st); } }catch(e){ console.warn('lock sync', e); }
    try{ localStorage.setItem(this.KEYF, String(Date.now())); }catch(e){}
    try{ localStorage.setItem(this.CACHE, JSON.stringify({at:Date.now(), matches:(data.matches||[]).map(m=>({round:m.round,home:m.home,away:m.away,date:m.date,time:m.time,comp:m.comp}))})); }catch(e){}
    try{ localStorage.setItem(DB.KEY, JSON.stringify(DB.state)); }catch(e){}
    if(typeof APP!=='undefined') APP.render();
    return rep;
  },

  /* زر الإدارة: سحب الجدول الآن مع تقرير */
  async adminSyncFixtures(){
    UI.toast('جاري سحب الجدول من موقع mfsoccer…');
    const rep=await this.autoFixtures(true);
    if(!rep){ UI.toast('تعذّر الوصول لموقع mfsoccer', true); return; }
    DB.save(); APP.render();
    const st=DB.state;
    const rounds=st.gws.map(g=>{ const n=st.fixtures.filter(f=>f.gw===g.n).length; return n? `ج${g.n}: ${n} مباريات` : null; }).filter(Boolean);
    UI.modal(`<h3>سحب الجدول من mfsoccer</h3>
      <div class="muted" style="line-height:2">${rep.created} مباراة جديدة · ${rep.updated} محدَّثة · ${rep.removed} حُذفت (ليست على الموقع)</div>
      <div class="tiny" style="margin-top:8px">${rounds.join(' · ')||'لا مباريات على الموقع'}</div>
      ${rep.notes.length? `<div class="tiny" style="margin-top:8px;color:var(--gold)">${rep.notes.map(esc).join('<br>')}</div>`:''}
      <div class="tiny" style="margin-top:10px">الجولات التي لم ينشر الموقع جدولها تبقى فارغة وبلا موعد إغلاق. لا تنسَ «نشر حالة اللعبة» بعد السحب.</div>
      <button class="btn" style="margin-top:12px" onclick="UI.closeModal()">تمام</button>`);
  },

  /* استيراد جولة كاملة من الموقع. opts.quiet = بلا واجهة (المزامنة التلقائية على كل جهاز)، opts.data = مستند مسحوب مسبقاً */
  async importRound(gw, opts){
    opts=opts||{}; const quiet=!!opts.quiet;
    if(!quiet) UI.toast('جاري السحب من موقع mfsoccer…');
    let data=opts.data;
    if(!data){
      try{ data = await this.fetchSeason(); }
      catch(e){ if(!quiet) UI.toast(e.message, true); return null; }
    }

    const st=DB.state;
    const report={matches:0, goals:0, cards:0, pens:0, xi:0, subs:0, unmatched:[], notes:[], noXI:[], xiFixed:[], benchCards:[], upd:data.lastUpdate||''};
    /* تدقيق 2026-11-09 (H1): جولة محتسبة مجمّدة — المزامنة التلقائية على كل جهاز لا تعيد بناء إحصاءاتها (كانت كل أجهزة المشتركين
       تعيد حسابها بمراكز اليوم فيختلف ما يرونه عن المحتسب). التصحيح بعد الاحتساب: زر «سحب نتائج الجولة» للمدير فقط */
    if(quiet && !opts.force && (DB.gw(gw)||{}).status==='finished') return report;
    // الجدول كله من الموقع أولاً: يُنشئ مباريات الجولة إن لم تكن عندنا ويحذف ما ليس على الموقع
    const fxRep=this.syncFixtures(data, st, {removeMissing:true});
    fxRep.notes.forEach(n=>report.notes.push(n));
    const win=this.gwWindows(data);
    const ms=(data.matches||[]).filter(m=>(!m.comp || m.comp==='الدوري') && this.gwOf(m, win, st)===gw);   /* تشمل المؤجلة المنقولة إلى هذه الجولة */
    if(!ms.length){ if(quiet) return report; DB.save(); APP.render(); UI.toast(`الجولة ${gw} غير موجودة على الموقع بعد — تبقى فارغة`, true); return report; }

    const used=new Set();
    for(const m of ms){
      const h=this.clubId(m.home), a=this.clubId(m.away);
      if(!h||!a){ report.notes.push(`نادٍ غير معروف: ${m.home} × ${m.away}`); continue; }
      let f=st.fixtures.find(x=>x.gw===gw && !used.has(x.id) && ((x.h===h&&x.a===a)||(x.h===a&&x.a===h)));
      if(!f) f=st.fixtures.find(x=>x.gw===gw && !used.has(x.id) && [x.h,x.a].some(c=>c===h||c===a));
      if(!f){ report.notes.push(`ما لقيت بالجدول: ${m.home} × ${m.away}`); continue; }
      used.add(f.id);
      /* فقط تصحيح النقاط اليدوي يوقف الاستيراد؛ تعديل المباراة والبونص لا (منصور 2026-10-07) */
      if(f.ptsFix){ report.notes.push(`مباراة فيها تصحيح نقاط يدوي — لم تُستورد: ${m.home} × ${m.away}`); continue; }

      // مسح إحصاءات النسخة القديمة من playerGW
      if(f.stats){ for(const cid in f.stats){ for(const pid in f.stats[cid]){ if(st.playerGW[pid]) delete st.playerGW[pid][gw]; } } }
      f.stats=null;

      f.h=h; f.a=a; f.venue=DB.club(h).stadium;
      if(m.date) f.date=this.kickoff(m, f);
      const played = this.isPlayed(m, data);
      if(played){ f.hs=+m.hg; f.as=+m.ag; f.status='F'; f.est=false; f.over=this.isOver(m, data);
                  if(f.over) delete f.liveMin; else f.liveMin=this.liveMinute(m); }
      else { f.hs=null; f.as=null; f.status=this.postponed(m, win, data)?'P':'U'; f.goals=[]; f.cards=[]; f.pens=[];
             f.lineups=null; f.subs=[]; report.matches++; continue; }

      const pair=(sc,cd)=>{const s=this.clubId(sc),c=this.clubId(cd);return (s===h&&c===a)||(s===a&&c===h);};

      // الأهداف والصناعة (مع الأهداف العكسية وركلات الجزاء المسجلة)
      f.goals=[];
      (data.goals||[]).filter(g=>+g.r===+m.round && (!g.comp||g.comp==='الدوري') && pair(g.sc,g.cd)).forEach(g=>{
        const benefiting=this.clubId(g.sc);
        if(g.og){
          const ogClub = benefiting===h? a : h;
          const pl=this.resolvePlayer(g.og, ogClub, report);
          /* لاعب غير معروف: الهدف يبقى (لتوقيت الأهداف المستقبلة) بلا مسجّل (منصور 2026-09-30) */
          f.goals.push({min:+g.m||0, scorer:pl?pl.name:null, ...(pl?{scorerId:pl.id}:{}), club:benefiting, assist:null, pen:false, og:true}); if(pl) report.goals++;
          return;
        }
        const pl=this.resolvePlayer(g.p, benefiting, report);
        let assist=null, assistId=null;
        if(g.a){ const ap=this.resolvePlayer(g.a, benefiting, report); if(ap){ assist=ap.name; assistId=ap.id; } }
        /* مسجّل غير معروف لا يُسقط الهدف كله: الصناعة تُحتسب وتوقيت الأهداف المستقبلة يبقى صحيحاً */
        f.goals.push({min:+g.m||0, scorer:pl?pl.name:null, ...(pl?{scorerId:pl.id}:{}), club:benefiting, assist, ...(assistId?{assistId}:{}), pen:(g.det==='ركلة جزاء')});
        report.goals++;
      });
      f.goals.sort((x,y)=>x.min-y.min);

      // الكروت: إنذار = أصفر، إنذار ثانٍ/طرد مباشر = أحمر
      // (الطرد بإنذارين = -3 فقط، فنحذف الأصفر الأول مثل FPL)
      f.cards=[];
      (data.cards||[]).filter(c=>+c.r===+m.round && (!c.comp||c.comp==='الدوري')).forEach(c=>{
        const cid=this.clubId(c.club);
        if(cid!==h && cid!==a) return;
        const pl=this.resolvePlayer(c.p, cid, report); if(!pl) return;
        const red = c.type!=='إنذار';
        f.cards.push({name:pl.name, pid:pl.id, club:cid, type: red?'r':'y', ...(red && +c.m>0 ? {min:+c.m} : {}), ...(c.type==='إنذار ثانٍ'?{second:true}:{}), ...(c.ann?{ann:1}:{})});
        report.cards++;
      });
      /* الطرد بإنذارين = -3 فقط (يُحذف الإنذار الأول) — أياً كان ترتيب إدخال البطاقتين (منصور 2026-09-30) */
      f.cards.filter(x=>x.second).forEach(r=>{ const yi=f.cards.findIndex(x=>x.name===r.name && x.club===r.club && x.type==='y'); if(yi>=0) f.cards.splice(yi,1); });
      f.cards.forEach(x=>{ delete x.second; });

      // ركلات الجزاء غير المسجلة = إهدار (المسجلة محسوبة ضمن الأهداف)
      f.pens=[];
      const savedPens=[];
      /* «أعيدت» ليست إهداراً — الإعادة لها سجلها الخاص (منصور 2026-09-30) */
      (data.pens||[]).filter(p=>+p.r===+m.round && (!p.comp||p.comp==='الدوري') && p.res!=='سجلت' && p.res!=='أعيدت').forEach(p=>{
        const cid=this.clubId(p.by);
        if(cid!==h && cid!==a) return;
        if(p.res==='تصدى لها الحارس') savedPens.push({vs: cid===h?a:h, m:+p.m||0});
        const pl=this.resolvePlayer(p.p, cid, report); if(!pl) return;
        f.pens.push({name:pl.name, pid:pl.id, club:cid, type:'miss'});
        report.pens++;
      });

      // التشكيلة: الأساسيون من كشف الموقع (s)، ومن دخل بديلاً من تبديلات الموقع (b).
      // من لم يُذكر في الاثنين لا يُدرج أصلاً = لم يلعب (صفر دقيقة).
      const lu = {};
      const anyXI = (data.lineups||[]).some(x=>+x.r===+m.round && (!x.comp||x.comp==='الدوري') &&
                                               [h,a].includes(this.clubId(x.club)));
      if(anyXI){
        lu[h]={}; lu[a]={};
        (data.lineups||[]).filter(x=>+x.r===+m.round && (!x.comp||x.comp==='الدوري')).forEach(x=>{
          const cid=this.clubId(x.club); if(cid!==h && cid!==a) return;
          const pl=this.resolvePlayer(x.p, cid, report); if(!pl) return;
          lu[cid][pl.id]='s'; report.xi++;
        });
        f.lineups=lu;
      }

      // التبديلات: خروج ودخول بالشوط والدقيقة.
      // خانة «+» (x) في تبديلات الموقع — الوقت بدل الضائع — تُسقَط عمداً، وحقلا
      // add1/add2 في المباراة لا يُستوردان: الفانتسي يحسب على مباراة 90 دقيقة
      // وشباك نظيفة عند 60 كقاعدة FPL. راجع التعليق فوق absMinute في engine.js
      // قبل أي تغيير هنا. (منصور 2026-09-18)
      f.subs=[];
      (data.subs||[]).filter(x=>+x.r===+m.round && (!x.comp||x.comp==='الدوري')).forEach(x=>{
        const cid=this.clubId(x.club); if(cid!==h && cid!==a) return;
        const po = x.out? this.resolvePlayer(x.out, cid, report) : null;
        const pi = x.in ? this.resolvePlayer(x.in , cid, report) : null;
        if(!po && !pi) return;
        f.subs.push({club:cid, out:po?po.name:'', in:pi?pi.name:'', ...(po?{outId:po.id}:{}), ...(pi?{inId:pi.id}:{}), h:+x.h||1, m:+x.m||0});
        // الداخل بديلاً = b (حتى لو كتبه الموقع خطأً ضمن الأساسيين)، والخارج لا بد أنه لعب:
        // إن لم يكن في تشكيلة الموقع فهو أساسي ناقص من كشفها (ما لم يكن دخل بديلاً قبل ذلك)
        if(f.lineups && f.lineups[cid]){
          if(pi){ if(f.lineups[cid][pi.id]==='s') report.xiFixed.push(`${pi.name} (${DB.club(cid).name}) مكتوب أساسياً في الموقع وهو دخل بديلاً`); f.lineups[cid][pi.id]='b'; }
          if(po && !f.lineups[cid][po.id]){ f.lineups[cid][po.id]='s'; report.xiFixed.push(`${po.name} (${DB.club(cid).name}) خرج في الدقيقة ${absMinute(x.h,x.m)} وهو غير مذكور في تشكيلة الموقع — احتُسب أساسياً`); }
        }
        report.subs++;
      });
      f.subs.sort((p,q)=>absMinute(p.h,p.m)-absMinute(q.h,q.m));
      /* ركلة جزاء تصدّى لها الحارس: نقاط التصدّي لحارس الفريق المنفَّذ عليه الموجود في الملعب لحظتها (منصور 2026-09-30) */
      savedPens.forEach(sp=>{
        const lu=(f.lineups||{})[sp.vs]||{};
        const on=pl=>{ const inS=f.subs.find(x=>x.club===sp.vs && x.in===pl.name), outS=f.subs.find(x=>x.club===sp.vs && x.out===pl.name);
          const start = lu[pl.id]==='s' ? 0 : inS ? absMinute(inS.h,inS.m) : null; if(start==null) return false;
          const end = outS ? absMinute(outS.h,outS.m) : 999; return start<=sp.m && sp.m<=end; };
        const gk=st.players.find(x=>x.club===sp.vs && x.pos==='G' && on(x));
        if(gk) f.pens.push({name:gk.name, pid:gk.id, club:sp.vs, type:'save'});
      });

      genMatchStats(st,f);
      if(f.lineups){ for(const cid of [h,a]){ const nS=Object.values(f.lineups[cid]||{}).filter(v=>v==='s').length; if(nS!==11) report.notes.push(`${DB.club(cid).name} (${DB.club(f.h).short} × ${DB.club(f.a).short}): عدد الأساسيين بعد التصحيح ${nS} وليس 11 — راجع تشكيلة الموقع`); } }
      // مساهم (هدف/صناعة/كرت/جزاء) غير مذكور في تشكيلة الموقع ولا تبديلاته: احتُسب أساسياً — يُنبَّه عليه
      if(f.lineups){
        for(const cid of [h,a]){
          for(const pid in (f.stats[cid]||{})){
            if(!f.lineups[cid] || f.lineups[cid][pid]) continue;
            const p=DB.player(pid); if(p) report.noXI.push(`${p.name} (${DB.club(cid).name}) — ${DB.club(f.h).short} × ${DB.club(f.a).short}`);
          }
        }
        (f.cards||[]).forEach(c=>{ const p=st.players.find(x=>x.club===c.club && x.name===c.name); if(p && f.lineups[c.club] && !f.lineups[c.club][p.id] && !(f.stats[c.club]||{})[p.id]) report.benchCards.push(`${c.name} (${DB.club(c.club).name}) — ${c.type==='r'?'حمراء':'صفراء'} — ${DB.club(f.h).short} × ${DB.club(f.a).short}`); });
      }
      report.matches++;
    }

    if(st.fixtures.some(x=>x.gw===gw && x.status==='F')) finalizeGWStats(st,gw);
    GWADMIN.refreshDeadlines(st);

    if(quiet) return report;               // المزامنة التلقائية: سجل المشتركين يبقى من الخادم (إعادة الاحتساب للمدير)
    // لو الجولة محتسبة: تصحيح نقاط الفرق بأثر رجعي
    const g=DB.gw(gw);
    if(g && g.status==='finished'){
      for(const uid in st.teams){
        const team=st.teams[uid];
        const hh=(team.history||[]).find(x=>x.gw===gw);
        if(!hh) continue;
        const res=TEAM.gwPoints(team,gw,st);
        hh.pts=res.total; hh.benchPts=res.benchPts;
      }
      RANKS.recomputeGWRanks(st, gw);   // الترتيب بعد اكتمال نقاط الجميع
    }
    DB.save(); APP.render();
    if(g && g.status==='finished' && typeof CLOUD!=='undefined' && CLOUD.admin){
      CLOUD.publishRound(st, gw).then(r=>{ if(r && r.ok && typeof ADMIN!=='undefined') ADMIN.refinalize(gw); else UI.toast('تعذّر نشر التصحيح للخادم', true); }).catch(()=>{});
    }

    UI.modal(`<h3>استيراد الجولة ${gw} من mfsoccer</h3>
      <div class="tiny" style="margin-bottom:8px">آخر تحديث للموقع: ${esc(report.upd)}</div>
      <div class="muted" style="line-height:2">
        ${report.matches} مباريات · ${report.goals} أهداف · ${report.cards} كروت · ${report.pens} جزاءات مهدرة
        · ${report.xi} أساسي · ${report.subs} تبديل
      </div>
      ${report.unmatched.length? `<h3 style="font-size:.85rem;margin-top:10px;color:var(--red)">أسماء ما انطابقت مع قوائمنا (انسحبت بدونها):</h3>
        <div class="tiny">${report.unmatched.map(esc).join('<br>')}</div>`:''}
      ${report.noXI.length? `<h3 style="font-size:.85rem;margin-top:10px;color:var(--gold)">سجّلوا/صنعوا وهم غير مذكورين في تشكيلة الموقع ولا تبديلاته — احتُسبوا أساسيين (90 دقيقة). راجع بيانات الموقع:</h3>
        <div class="tiny">${report.noXI.map(esc).join('<br>')}</div>`:''}
      ${report.xiFixed.length? `<h3 style="font-size:.85rem;margin-top:10px;color:var(--gold)">تصحيحات تلقائية لتشكيلة الموقع (من التبديلات):</h3>
        <div class="tiny">${report.xiFixed.map(esc).join('<br>')}</div>`:''}
      ${report.benchCards.length? `<h3 style="font-size:.85rem;margin-top:10px;color:var(--gold)">كروت لغير المشاركين (لم يُذكروا في التشكيلة ولا التبديلات) — لم تُحتسب مشاركة ولا خصم. تأكد إن كانوا لعبوا فعلاً:</h3>
        <div class="tiny">${report.benchCards.map(esc).join('<br>')}</div>`:''}
      ${report.notes.length? `<div class="tiny" style="margin-top:8px;color:var(--gold)">${report.notes.map(esc).join('<br>')}</div>`:''}
      <div class="tiny" style="margin-top:10px">البونص (3/2/1) والتشكيلات تدخلها يدوياً من «تحرير» — الموقع ما ينزلها بعد.</div>
      <button class="btn" style="margin-top:12px" onclick="UI.closeModal()">تمام</button>`);
  },
};
