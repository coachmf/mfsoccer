/* =========================================================
   الجولة المباشرة — النقاط تظهر أثناء الجولة لا بعد إغلاقها
   بعد موعد الإغلاق، ومع كل مباراة تُلعب وتُسجَّل على mfsoccer، تُحسب نقاط
   كل مشترك من تشكيلته المقفلة على الجهاز (نفس الإحصاءات على كل الأجهزة)،
   فيرى نقاطه الحالية وترتيبه المباشر والمتوسط. الاعتماد الرسمي عند
   «احتساب وإغلاق» من المدير بعد آخر مباراة.
   يُحمَّل بعد guide.js.
   ========================================================= */
'use strict';

const LIVEGW = {
  cache:{ at:0, rows:null, gw:0 }, busy:false,
  gw(){ return DB.state.currentGW; },
  active(){ return GWADMIN.inProgress(this.gw()); },
  /* «لُعبت» = انتهت فعلاً: status 'F' تعني أن للمباراة نتيجة/إحصاءات (تُحتسب مباشرة)، وover=false أثناء اللعب (2026-10-09: «1 من 6 لُعبت» والمباراة في شوطها الأول) */
  matches(){ const fx=DB.state.fixtures.filter(f=>f.gw===this.gw()); return { played:fx.filter(f=>f.status==='F' && f.over!==false).length, live:fx.filter(f=>f.status==='F' && f.over===false).length, total:fx.length }; },
  picksOf(team, gw){ const p = team.gwPicks && team.gwPicks[gw]; return (p && GWADMIN.snapOK(p, gw)) ? p : TEAM.picksFrom(team); },
  calc(team, gw){ return TEAM.gwPoints({...team, gwPicks:{[gw]:this.picksOf(team,gw)}}, gw, DB.state, {live:true}); },
  /* نقاطي الآن */
  mine(){
    const t=DB.myTeam(); if(!t || !(t.squad||[]).length) return null;
    if(GWADMIN.lateJoiner(t)) return null;   /* فريقه يبدأ من الجولة التالية */
    return this.calc(t, this.gw());
  },
  /* نقاط كل المشتركين الآن (للترتيب والمتوسط):
     - جهاز المدير: يقرأ المشتركين، يحسب، وينشر لقطة meta/live (مرة كل 5 دقائق على الأكثر).
     - أي جهاز آخر: يقرأ اللقطة فقط (قراءة واحدة بدل قراءة كل المشتركين). */
  lastPub:0,
  /* فترة النشر: 5 دقائق أثناء مباراة جارية (انطلقت خلال آخر 3 ساعات أو تنطلق خلال 10 دقائق)، وإلا 30 دقيقة */
  pubEvery(){
    const now=Date.now(); const gw=this.gw();
    const on=DB.state.fixtures.some(f=>f.gw===gw && f.date && (()=>{ const k=kwDate(f.date).getTime(); return k-10*60000<=now && now<=k+3*3600*1000; })());
    return on ? 5*60000 : 30*60000;
  },
  /* المتوسط والترتيب الحي ونقاط الدوريات (منصور 2026-10-09): لا تتحرك أثناء المباريات — تتحدث مرة يومياً بعد ساعة
     من نهاية آخر مباراة اليوم (انطلاق آخر مباراة + ساعتان للمباراة + ساعة). بين أول انطلاقة وذلك الوقت تبقى آخر لقطة.
     نقاط المشترك نفسه (mine) تبقى مباشرة. الحساب من تشكيلات كل المشتركين (CDN /api/fantasy-teams) بمحرك النقاط نفسه
     على كل جهاز — لا اعتماد على جهاز مدير (كان meta/live غائباً فظهر «1 / 1»). */
  FROZEN_KEY:'kwf_livefrozen',
  kwDay(t){ return new Date(t + 3*3600e3).toISOString().slice(0,10); },
  todayKicks(){ const gw=this.gw(), today=this.kwDay(Date.now());
    return DB.state.fixtures.filter(f=>f.gw===gw && f.date).map(f=>kwDate(f.date).getTime()).filter(k=>!isNaN(k) && this.kwDay(k)===today); },
  unlockAt(){ const ks=this.todayKicks(); return ks.length ? Math.max(...ks) + 3*3600e3 : 0; },
  /* منصور 2026-10-09 (لاحقاً): «خل الترتيب لايف» — أُلغي التجميد اليومي؛ المتوسط والترتيب والدوريات مباشرة كل 3 دقائق */
  LIVE_ALWAYS: true,
  frozenNow(){ if(this.LIVE_ALWAYS) return false; const ks=this.todayKicks(); if(!ks.length) return false; const now=Date.now(); return now >= Math.min(...ks) && now < this.unlockAt(); },
  /* لقطة كلها أصفار بعد مباراة لُعبت = حُسبت قبل وصول الإحصاءات (منصور 2026-10-24: «انا الاول… مباشر صفر») — لا تُحفظ ولا تُعتمد */
  /* 2026-10-31 («ليش المتوسط جذي» — متوسط -1 وأعلى 0 ونقاطه 7): خصم الانتقالات يجعل اللقطة المبكرة سالبة لا صفراً فكانت تمرّ —
     لا أحد فوق الصفر بعد مباراة لُعبت = حساب قبل وصول الإحصاءات */
  zeroRows(rows){ return Array.isArray(rows) && rows.length>1 && this.matches().played>0 && rows.every(r=>(+r.live||0)<=0); },
  loadFrozen(gw){ try{ const v=JSON.parse(localStorage.getItem(this.FROZEN_KEY)||'null'); return (v && v.gw===gw && Array.isArray(v.rows) && !this.zeroRows(v.rows)) ? v : null; }catch(e){ return null; } },
  saveFrozen(gw, rows, at){ try{ localStorage.setItem(this.FROZEN_KEY, JSON.stringify({gw, at, rows})); }catch(e){} },
  async refresh(force){
    if(!this.active()) return null;
    if(this.busy) return this.cache.rows;
    const gw=this.gw();
    if(this.frozenNow()){
      /* أثناء مباريات اليوم: آخر لقطة محفوظة (أو لا شيء) — لا حساب جديد */
      const fz=this.loadFrozen(gw);
      this.cache={ at:Date.now(), rows: fz? fz.rows : null, gw }; this.snapAt = fz? fz.at : null;
      return this.cache.rows;
    }
    /* الحداثة لا تشترط وجود صفوف: فشل الجلب كان يعيد الطلب مع كل رسم (حلقة refresh ↔ render — 2026-10-09) */
    if(!force && this.cache.gw===gw && Date.now()-this.cache.at < 3*60000) return this.cache.rows;
    this.busy=true;
    try{
      let rows=null;
      /* أولاً: لقطة الخادم (تدقيق 2026-11-09، البند 2) — نفس الأرقام على كل الأجهزة وبلا تحميل تشكيلات الجميع.
         تُعتمد إن كانت لهذه الجولة وحديثة (≤ 45 دقيقة؛ الخادم يجددها كل 30 دقيقة على الأقل) وتعكس عدد المباريات المنتهية على هذا الجهاز على الأقل؛ وإلا الحساب المحلي القديم */
      const B = (typeof CLOUD!=='undefined' && CLOUD.loadLiveBoard) ? await CLOUD.loadLiveBoard() : null;
      if(B && +B.gw===gw && Date.now()-Date.parse(B.at) < 45*60000 && (+B.played||0) >= this.matches().played && !this.zeroRows(B.rows)){
        rows = B.rows.map(r=>({ id:r.id, name:r.name, teamName:r.teamName, live:+r.live||0, total:+r.total||0, prev: r.prev==null? undefined : +r.prev, liveRank:+r.liveRank||0 }));
        this.snapAt = B.at; this.src='server'; this.saveFrozen(gw, rows, this.snapAt);
      }
      const T = rows ? null : ((typeof CLOUD!=='undefined' && CLOUD.loadTeamsSnap) ? await CLOUD.loadTeamsSnap() : null);
      if(rows){ /* لقطة الخادم */ }
      else if(T && Array.isArray(T.rows) && T.rows.length){ this.src='device';
        rows = T.rows.map(v=>{ let live=0; try{ live=+this.calc(v.team, gw).total||0; }catch(e){ live=0; }
          return { id:v.id, name:v.name, teamName:v.teamName, live, total:v.total }; });
        /* نقاط كل فريق قبل آخر مباراة انتهت — لأسهم الترتيب بعد كل مباراة (منصور 2026-10-11) */
        const pv=this.beforeLast(T.rows, gw); if(pv) rows.forEach(r=>{ if(pv[r.id]!=null) r.prev=pv[r.id]; });
        rows.sort((a,b)=>b.live-a.live);
        let prev=null, rank=0; rows.forEach((r,i)=>{ if(prev===null || r.live<prev){ rank=i+1; prev=r.live; } r.liveRank=rank; });
        if(this.zeroRows(rows)){ rows=null; }   /* حساب سابق لأوانه — نعيد المحاولة بعد دقيقتين */
        else { this.snapAt = new Date().toISOString(); this.saveFrozen(gw, rows, this.snapAt); }
      } else {
        const fz=this.loadFrozen(gw); if(fz){ rows=fz.rows; this.snapAt=fz.at; }
      }
      /* بلا صفوف (فشل/بلا اتصال): إعادة المحاولة بعد دقيقتين لا مع كل رسم */
      this.cache={ at: rows ? Date.now() : Date.now()-60000, rows, gw };   /* فشل: إعادة بعد دقيقتين */
    }catch(e){ console.warn('live refresh failed', e); this.cache={ at:Date.now()-60000, rows:this.cache.rows, gw }; }
    this.busy=false;
    if(this.cache.rows && typeof APP!=='undefined' && ['dashboard','points','leagues'].includes(APP.route)) APP.render();   // لا رسم بعد نتيجة فارغة
    return this.cache.rows;
  },
  /* نص يوضح متى يتحدث المتوسط والترتيب */
  pendingLabel(){
    if(!this.frozenNow()) return '';
    const d=new Date(this.unlockAt());
    return 'المتوسط والترتيب يتحدثان '+d.toLocaleTimeString('ar-KW',{hour:'2-digit',minute:'2-digit', timeZone:'Asia/Kuwait'});
  },
  summary(){
    const rows=this.cache.rows; if(!rows || !rows.length || this.cache.gw!==this.gw()) return null;
    const me=DB.me(); const mine=me? rows.find(r=>r.id===me.id) : null;
    return { rank: mine? mine.liveRank : null, of: rows.length,
      avg: Math.round(rows.reduce((s,r)=>s+r.live,0)/rows.length), high: rows[0].live, at:this.snapAt||null };
  },
  /* «آخر تحديث» للقطة الحية — تُعرض للزائر حتى يعرف أن الأرقام لقطة لا لحظية */
  snapLabel(){
    if(!this.snapAt) return '';
    const d=new Date(this.snapAt); if(isNaN(d)) return '';
    return 'آخر تحديث '+d.toLocaleTimeString('ar-KW',{hour:'2-digit',minute:'2-digit'});
  },
  liveOf(id){ const r=(this.cache.rows||[]).find(x=>x.id===id); return r? r.live : null; },
  /* نقاط الجولة قبل آخر مباراة انتهت (نفس الاحتساب والمباراة تُعامل كأنها لم تُلعب) — null إن لم تنتهِ مباراة بعد */
  prevOf(id){ const r=(this.cache.rows||[]).find(x=>x.id===id); return r && r.prev!=null ? r.prev : null; },
  beforeLast(teams, gw){
    const st=DB.state;
    const fin=st.fixtures.filter(f=>f.gw===gw && f.status==='F' && f.over!==false && f.stats);
    if(!fin.length) return null;
    const f=fin.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0];   /* آخر مباراة بالموعد */
    const pids=new Set(); for(const c in f.stats) for(const pid in (f.stats[c]||{})) pids.add(pid);
    const saved={}; pids.forEach(pid=>{ saved[pid]=st.playerGW[pid] ? st.playerGW[pid][gw] : undefined; });
    const sStats=f.stats, sStatus=f.status, sOver=f.over;
    const out={};
    try{
      f.stats=null; f.status='U'; f.over=false;
      pids.forEach(pid=>{ const r=aggPGW(st, pid, gw); st.playerGW[pid]=st.playerGW[pid]||{}; if(r) st.playerGW[pid][gw]=r; else delete st.playerGW[pid][gw]; });
      teams.forEach(v=>{ try{ out[v.id]=+this.calc(v.team, gw).total||0; }catch(e){} });
    }finally{
      f.stats=sStats; f.status=sStatus; f.over=sOver;
      pids.forEach(pid=>{ if(saved[pid]===undefined){ if(st.playerGW[pid]) delete st.playerGW[pid][gw]; } else st.playerGW[pid][gw]=saved[pid]; });
    }
    return out;
  },
  /* «ترتيبك الآن» في الرئيسية = الترتيب العام المباشر (المجموع الرسمي + نقاط الجولة الجارية) — نفس صف «الترتيب العام» في الدوريات
     (منصور 2026-10-28: الرئيسية كانت ترتّب بنقاط الجولة وحدها 672 / 1,379 والدوريات بالمجموع 139 / 1,402) */
  overall(){
    try{
      if(typeof VIEWS==='undefined' || !VIEWS.globalTable || !this.cache.rows || typeof LEAGUES==='undefined' || !LEAGUES.online()) return null;
      if(!LEAGUES.cloud.board){ LEAGUES.refresh(); return null; }   /* قبل وصول لوحة الترتيب: «—» لا «1 / 1» */
      const me=DB.me(); if(!me) return null;
      const rows=VIEWS.liveApply(VIEWS.globalTable()); const i=rows.findIndex(r=>r.id===me.id);
      return i>=0 ? { rank: rows[i].rank||i+1, of: rows.length } : null;
    }catch(e){ return null; }
  },
  /* كتلة الرئيسية */
  heroBlock(){
    if(!this.active()) return '';
    this.refresh();
    const st=DB.state, m=this.matches(), my=this.mine(), s=this.summary(), ov=this.overall();
    const done = m.total && m.played===m.total;
    return `
      <div class="hh-gwtitle">الجولة ${st.currentGW} · <span class="pill red">مباشر</span>
        <span class="tiny" style="opacity:.85">${done? 'اكتملت المباريات — بانتظار اعتماد الجولة' : `${m.played} من ${m.total} مباريات لُعبت`}${this.frozenNow()? ' · '+this.pendingLabel() : (s&&s.at? ' · '+this.snapLabel() : '')}</span></div>
      <div class="hh-stats">
        <div><b>${s? s.avg : '—'}</b><span>المتوسط الآن</span></div>
        <div class="big" onclick="APP.go('points')"><b>${my? my.total : 0}</b><span>نقاطك الآن ${UI.icon('chev',13)}</span></div>
        <div><b>${ov? ov.rank.toLocaleString('ar') : '—'}<small style="font-size:.55em;opacity:.8">${ov? ' / '+ov.of.toLocaleString('ar') : ''}</small></b><span>ترتيبك الآن</span></div>
      </div>`;
  },
};

/* تحديث دوري أثناء الجولة: النتائج من mfsoccer كل 5 دقائق ثم إعادة الحساب */
setInterval(()=>{ if(LIVEGW.active() && typeof MFSYNC!=='undefined' && !document.hidden) MFSYNC.autoFixtures(true).then(()=>LIVEGW.refresh(true)); }, 5*60000);
