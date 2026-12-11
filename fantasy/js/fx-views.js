/* =========================================================================
   إعادة تصميم الواجهة حول الملعب (منصور 2026-12-11) — تجربة محلية على فرع mansour/fantasy-ui-exp.
   القاعدة: الملعب وعرض اللاعبين عليه (pitchHTML / slotHTML / bench / الكابتن) لا يُلمس إطلاقاً.
   هذا الملف يستبدل رسم الشاشات المحيطة فقط، ويستخدم نفس دوال البيانات والمنطق كما هي:
   الرئيسية · سوق اللاعبين · ملف اللاعب · المباريات · قائمة الدوريات.  ?fx=0 يرجع الواجهة القديمة كاملة.
   ========================================================================= */
(function(){
  if(/[?&]fx=0/.test(location.search) || typeof VIEWS==='undefined') return;
  document.documentElement.classList.add('fx2');
  /* خلفية الصفحة نفسها (منصور 2026-12-11: «the background itself»): ثلاث اتجاهات للمقارنة ?bg=a|b|c */
  const BG=(location.search.match(/[?&]bg=([a-hp])/)||[])[1]||'p';   /* ف = صفحة سادة + شريط كحلي أعلى الرئيسية فقط (منصور 12-11 بعد مرجع FPL)؛ باقي الحروف خيارات للمقارنة */
  document.documentElement.classList.add('fxbg-'+BG);
  function mountBg(){
    if(document.getElementById('fx-bg')) return;
    const d=document.createElement('div'); d.id='fx-bg'; d.setAttribute('aria-hidden','true');
    if(BG==='b'){
      const cr=document.createElement('div'); cr.className='fx-bg-crests';
      ((DB.state&&DB.state.clubs)||[]).forEach(c=>{
        if(c.crest){ const im=new Image(); im.src=c.crest; im.alt=''; im.decoding='async'; cr.appendChild(im); }
      });
      cr.innerHTML=cr.innerHTML.repeat(8);     /* نفس الشعارات مكررة لتغطية الشاشة (صور فقط، بلا نص) */
      d.appendChild(cr);
    }
    document.body.insertBefore(d, document.body.firstChild);
    const tb=document.getElementById('topbar'); if(tb && tb.offsetHeight) document.documentElement.style.setProperty('--fx-tb', tb.offsetHeight+'px');
  }

  const n=v=>(+v||0).toLocaleString('en');
  const L=()=>(typeof I18N!=='undefined' && I18N.locale)? I18N.locale() : 'ar-KW';
  const gwOf=g=>DB.gw(g)||{};
  const ic=(k,s)=>UI.icon(k,s||18);

  /* عدّاد الإغلاق: يتحدث كل 30 ثانية بدون إعادة رسم الصفحة */
  function cdParts(iso){
    const ms=kwDate(iso)-new Date(); if(!(ms>0)) return null;
    const m=Math.floor(ms/60000); return {d:Math.floor(m/1440), h:Math.floor(m%1440/60), m:m%60};
  }
  function cdHTML(iso){
    const p=cdParts(iso); if(!p) return '';
    const cell=(v,l)=>`<span class="fx-cd-c"><b>${String(v).padStart(2,'0')}</b><i>${l}</i></span>`;
    return `<div class="fx-cd" data-fx-cd="${esc(iso)}">${p.d? cell(p.d,'يوم') : ''}${cell(p.h,'ساعة')}${cell(p.m,'دقيقة')}</div>`;
  }
  setInterval(()=>{ document.querySelectorAll('[data-fx-cd]').forEach(el=>{
    const p=cdParts(el.dataset.fxCd); if(!p){ el.remove(); return; }
    const b=el.querySelectorAll('b'); const v=p.d? [p.d,p.h,p.m] : [p.h,p.m];
    b.forEach((x,i)=>{ if(v[i]!=null) x.textContent=String(v[i]).padStart(2,'0'); });
  }); }, 30000);

  /* مركزي في الترتيب العام (نفس مصدر صفحة الدوريات: المجموع المباشر أثناء الجولة) */
  function myOverall(){
    try{
      const rows=VIEWS.liveApply(VIEWS.globalTable()); const me=DB.me();
      const i=rows.findIndex(r=>r.id===me.id); if(i<0) return null;
      return {rank:rows[i].rank||i+1, move:rows[i].move||0, of:rows.length, total:rows[i].total};
    }catch(e){ return null; }
  }
  const moveTag=mv=> !mv? '' : `<span class="fx-mv ${mv>0?'up':'dn'}">${mv>0?'▲':'▼'} ${n(Math.abs(mv))}</span>`;

  /* أعمدة نقاط الجولات: نقاطي (أزرق) ومتوسط الجولة (خط ذهبي) — بيانات حقيقية من السجل */
  function gwBars(items, o){
    o=o||{}; if(!items.length) return '';
    const W=340, H=o.h||120, pad=18, max=Math.max(10, ...items.map(x=>Math.max(x.v, x.avg||0)));
    const bw=Math.min(26, (W-8)/items.length-6), step=(W-8)/items.length;
    const y=v=>H-pad-(v/max)*(H-pad-16);
    /* RTL: أقدم جولة يمين، الأحدث يسار — كما يُقرأ النص */
    const x=i=>W-4-step*(i+.5);
    const bars=items.map((it,i)=>`<g class="fx-bar${it.hi?' hi':''}">
        <rect x="${(x(i)-bw/2).toFixed(1)}" y="${y(it.v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5,(H-pad)-y(it.v)).toFixed(1)}" rx="3"/>
        <text class="v" x="${x(i).toFixed(1)}" y="${(y(it.v)-5).toFixed(1)}">${it.v}</text>
        <text class="l" x="${x(i).toFixed(1)}" y="${H-3}">${it.l}</text>
        ${it.avg!=null? `<line class="avg" x1="${(x(i)-bw/2-3).toFixed(1)}" x2="${(x(i)+bw/2+3).toFixed(1)}" y1="${y(it.avg).toFixed(1)}" y2="${y(it.avg).toFixed(1)}"/>` : ''}
      </g>`).join('');
    return `<svg class="fx-bars" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(o.label||'')}">${bars}</svg>`;
  }

  /* ============================ الرئيسية ============================ */
  VIEWS.dashboard=function(){
    const st=DB.state, m=DB.me(), team=DB.myTeam();
    const hist=team.history||[];
    const hasSquad=team.squad.length>0;
    const liveOn=typeof LIVEGW!=='undefined' && LIVEGW.active();
    const fromGW=st.rules.scoringFromGW||1;
    const lastFin=[...st.gws].filter(g=>g.status==='finished' && g.n>=fromGW).pop();
    const lastH=lastFin? hist.find(h=>h.gw===lastFin.n) : null;
    const ov=myOverall();
    const total=ov? ov.total : TEAM.totalPoints(team);

    /* لوحة النتيجة: نقاط الجولة الجارية مباشرة، وإلا آخر جولة معتمدة */
    let gwN, gwPts, gwAvg, gwHigh, gwLbl, gwRank=null, live=false, liveNote='';
    if(liveOn){
      LIVEGW.refresh(); const my=LIVEGW.mine(), s=LIVEGW.summary()||{}, mm=LIVEGW.matches();
      live=true; gwN=st.currentGW; gwPts=my? my.total : 0; gwAvg=s.avg; gwHigh=s.high; gwLbl='نقاطك الآن';
      liveNote=mm.total && mm.played===mm.total? 'اكتملت المباريات، بانتظار الاعتماد' : `${mm.played} من ${mm.total} مباريات`;
    } else if(lastFin){
      gwN=lastFin.n; gwPts=lastH? lastH.pts : 0; gwAvg=lastFin.avg; gwHigh=(GWADMIN.champion(lastFin.n)||{}).pts||lastFin.high;
      gwLbl='نقاط الجولة'; if(lastH && +lastH.rank>0) gwRank=+lastH.rank;
    }
    const vsAvg = (gwN && gwAvg!=null && gwAvg!=='—')? gwPts-(+gwAvg) : null;

    /* منصور 2026-12-11: «صغر الداشبورد… خل الأرقام واضحة: الأعلى ونقاطي» → أربع خانات بنفس الوضوح بدل رقم ضخم */
    /* لوحة النتيجة بالوسط (مرجع منصور): المتوسط | نقاطي | الأعلى */
    const board = gwN? `
      <div class="fxd-sc3" ${hasSquad?`onclick="APP.go('points')"`:''}>
        <div class="fxd-gwl">الجولة ${gwN}${live? ' <em class="fx-live">مباشر</em>' : ''}</div>
        <div class="fxd-row3">
          <div class="s"><b class="num">${gwAvg ?? '-'}</b><span>المتوسط</span></div>
          <div class="m"><b class="num">${gwPts}</b><span>${live?'نقاطك الآن':'نقاطي'} ${ic('chev',13)}</span></div>
          <div class="s" onclick="event.stopPropagation();APP.go('champions')"><b class="num">${gwHigh ?? '-'}</b><span>الأعلى ${ic('chev',13)}</span></div>
        </div>
        ${vsAvg!=null || live || gwRank? `<div class="fxd-sub">${vsAvg!=null? `<span class="fxd-vs ${vsAvg>=0?'up':'dn'}">${vsAvg>=0?'+':''}${vsAvg} عن المتوسط</span>` : ''}${gwRank? `<span>ترتيب الجولة ${n(gwRank)}</span>` : ''}${live? `<span class="fxd-note">${liveNote}</span>` : ''}</div>` : ''}
      </div>`
      : `<div class="fxd-sc3 empty"><div class="fxd-gwl">الاحتساب يبدأ من الجولة ${fromGW}</div></div>`;

    const strip = `<div class="fxd-strip">
        <div onclick="APP.go('leagues')"><span>الترتيب العام</span><p><b class="num">${ov? n(ov.rank) : '-'}</b>${ov? moveTag(ov.move) : ''}</p>${ov? `<i>من ${n(ov.of)}</i>` : ''}</div>
        <div><span>مجموع النقاط</span><p><b class="num">${n(total)}</b></p></div>
        <div onclick="APP.go('transfers')"><span>الانتقالات</span><p><b class="num">${hasSquad? VIEWS.ftShown(team) : '-'}</b></p></div>
      </div>`;

    const hero = `<section class="fxd-hero fxd-c">
        <header class="fxd-id" onclick="APP.go('profile')">
          <div class="fxd-team" data-i18n="off">${esc(m.teamName)} ${this.championBadge(m.id)}</div>
          <span class="fxd-go">${ic('chev',18)}</span>
        </header>
        ${board}
        ${strip}
      </section>`;

    /* الإغلاق القادم + الأزرار + القيمة والبنك */
    const next=gwOf(st.currentGW);
    const deadline = liveOn
      ? `<div class="fxd-dl-t"><b>الجولة ${st.currentGW} جارية</b><span>التشكيلة مقفلة حتى اعتماد الجولة</span></div>`
      : `<div class="fxd-dl-t"><b>الجولة ${st.currentGW}</b><span>${next.deadline? 'الإغلاق '+UI.fmtDate(next.deadline) : 'لم يصدر جدول الجولة بعد'}</span></div>
         ${next.deadline? cdHTML(next.deadline) : ''}`;
    const dl = `<section class="fxd-dl">
        <div class="fxd-dl-row">${deadline}</div>
        <div class="fxd-act">
          <button class="fx-btn pri" onclick="APP.go('team')">${ic('shirt')} ${hasSquad?'اختر تشكيلتك':'كوّن فريقك الآن'}</button>
          ${hasSquad? `<button class="fx-btn" onclick="APP.go('transfers')">${ic('swap')} الانتقالات</button>` : ''}
        </div>
        ${hasSquad? `<div class="fxd-money">
          <div><span>قيمة الفريق</span><b class="num">${fmtM(TEAM.teamValue(team))}</b></div>
          <div><span>في البنك</span><b class="num">${fmtM(team.bank)}</b></div>
          <div><span>العملة</span><b>${CUR}</b></div>
        </div>` : ''}
      </section>`;

    /* أداء الموسم */
    const perf = hist.filter(h=>h.gw>=fromGW).slice(-10);
    const best = perf.length? Math.max(...perf.map(h=>h.pts)) : 0;
    const perfCard = perf.length? `<section class="fx-sec">
        <div class="fx-sh"><h3>أداؤك في الجولات</h3><button class="fx-link" onclick="APP.go('points')">النقاط ${ic('chev',14)}</button></div>
        ${gwBars(perf.map(h=>({v:h.pts, l:'ج'+h.gw, avg:(+gwOf(h.gw).avg||null), hi:h.pts===best})), {label:'نقاطك في كل جولة'})}
        <div class="fx-legend"><span class="me">نقاطك</span><span class="avg">متوسط الجولة</span></div>
      </section>` : '';

    /* مباريات الجولة القادمة */
    const fxGw = liveOn? st.currentGW : st.currentGW;
    const fx = st.fixtures.filter(f=>f.gw===fxGw).sort((a,b)=>String(a.date||'~').localeCompare(String(b.date||'~')));
    const fxCard = fx.length? `<section class="fx-sec">
        <div class="fx-sh"><h3>مباريات الجولة ${fxGw}</h3><button class="fx-link" onclick="APP.go('fixtures')">الكل ${ic('chev',14)}</button></div>
        <div class="fx-rail">${fx.map(f=>{
          const mid = f.status==='P'? '<span class="fx-pp">مؤجلة</span>'
            : f.status==='U'? `<span class="fx-t">${f.date? kwDate(f.date).toLocaleTimeString(L(),{hour:'2-digit',minute:'2-digit'}) : '-'}</span><span class="fx-d">${f.date? kwDate(f.date).toLocaleDateString(L(),{weekday:'short',day:'numeric'}) : ''}</span>`
            : `<span class="fx-s num">${f.hs} - ${f.as}</span>${f.status==='L'? `<span class="fx-live">${(f.live||{}).min||''}'</span>` : '<span class="fx-d">انتهت</span>'}`;
          return `<div class="fx-mini" onclick="APP.go('fixtures')">
            <div class="fx-tm">${UI.crest(f.h)}<b>${DB.club(f.h).short}</b></div>
            <div class="fx-mid">${mid}</div>
            <div class="fx-tm">${UI.crest(f.a)}<b>${DB.club(f.a).short}</b></div></div>`; }).join('')}</div>
      </section>` : '';

    /* حركة السوق: الأكثر شراءً وبيعاً (عدد حقيقي من الانتقالات المحتسبة) */
    let market='';
    try{
      const pl=st.players.filter(p=>p.status!=='u');
      const top=k=>[...pl].sort((a,b)=>MARKET.transferCounts(b.id)[k]-MARKET.transferCounts(a.id)[k]).slice(0,3).filter(p=>MARKET.transferCounts(p.id)[k]>0);
      const col=(k,t)=>{ const L_=top(k); return L_.length? `<div class="fx-mk ${k}"><h4>${t}</h4>${L_.map(p=>`
          <div class="fx-mk-r" onclick="VIEWS.openPlayer('${p.id}')">${UI.playerAvatar(p,30)}<span data-i18n="off">${esc(p.name)}</span><b class="num">${n(MARKET.transferCounts(p.id)[k])}</b></div>`).join('')}</div>` : ''; };
      const a=col('in','الأكثر شراءً'), b=col('out','الأكثر بيعاً');
      if(a||b) market=`<section class="fx-sec"><div class="fx-sh"><h3>حركة السوق</h3><button class="fx-link" onclick="VIEWS.ui.statsTab='in';APP.go('stats')">الإحصائيات ${ic('chev',14)}</button></div><div class="fx-mk-g">${a}${b}</div></section>`;
    }catch(e){}

    /* بطل الجولة واضح (منصور 2026-12-11): بطاقة ذهبية بالاسم والنقاط، تفتح تشكيلته */
    let champ='';
    if(!liveOn && lastFin){ const c=GWADMIN.champion(lastFin.n);
      if(c){ const mine=c.id===m.id;
        const go= mine? `VIEWS.ui.pointsGw=${lastFin.n};APP.go('points')` : `VIEWS.openManager('${c.id}');VIEWS.ui.mgrGw=${lastFin.n}`;
        champ=`<section class="fxd-ch${mine?' mine':''}" onclick="${go}">
          <div class="fxd-ch-ic">${ic('trophy',26)}</div>
          <div class="fxd-ch-t"><span>بطل الجولة ${lastFin.n}</span><b data-i18n="off">${mine?'أنت! ':''}${esc(c.teamName)}</b><i data-i18n="off">${esc(c.name)}</i></div>
          <div class="fxd-ch-p"><b class="num">${c.pts}</b><span>نقطة</span></div>
          <button class="fxd-ch-all" onclick="event.stopPropagation();APP.go('champions')">كل الأبطال ${ic('chev',13)}</button>
        </section>`; } }

    /* تشكيلة الجولة مفتوحة في الرئيسية (ملعب عرض للأعلى نقاطاً، ليس ملعب فريقي) */
    let dream='';
    try{ const g=this.dreamGw(); const dt=g&&this.dreamTeam(g.gw);
      if(dt){ const pts={}; dt.xi.forEach(x=>{ pts[x.id]=x.pts; }); const star=DB.player(dt.star.id);
        dream=`<section class="fx-sec fxd-dream">
          <div class="fx-sh"><h3>تشكيلة الجولة ${g.gw}</h3>${g.live? '<em class="fx-live">مباشر</em>' : ''}</div>
          <div class="fxd-dsum">
            <div><span>المجموع</span><b class="num">${dt.tot}</b></div>
            <div><span>الخطة</span><b class="num" dir="ltr">${dt.form}</b></div>
            <div class="st" onclick="VIEWS.openPlayer('${star.id}')"><span>نجم الجولة</span><b><bdi data-i18n="off">${esc(star.name)}</bdi> <em class="num">${dt.star.pts}</em></b></div>
          </div>
          <div class="pitch-frame">${this.pitchHTML({xi:dt.xi.map(x=>x.id), bench:[], cap:null, vice:null}, {view:true, pts})}</div>
        </section>`; } }catch(e){}
    const links=[['fixtures','cal','المباريات'],['stats','stats','الإحصائيات'],['compare','users','مقارنة اللاعبين'],['leagues','trophy','الدوريات'],['guide','news','عن اللعبة'],['about','dev','الدعم والاقتراحات']];

    return `<div class="fxd">
      ${hero}
      ${dl}
      ${champ}
      ${dream}
      ${fxCard}
      ${perfCard}
      ${market}
      <nav class="fx-hub">${links.map(([r,i,l])=>`<button onclick="APP.go('${r}')">${ic(i,20)}<span>${l}${r==='about'&&typeof FEEDBACK!=='undefined'? FEEDBACK.badge():''}</span></button>`).join('')}</nav>
      ${this.devCard(true)}
    </div>`;
  };

  /* ============================ سوق اللاعبين ============================ */
  VIEWS.ui.plLimit=VIEWS.ui.plLimit||60;
  VIEWS.plSet=function(k,v){ this.ui.filters[k]=v; this.ui.plLimit=60; APP.render(); };
  VIEWS.players=function(){
    const st=DB.state, f=this.ui.filters;
    let list=st.players.filter(p=>p.status!=='u');
    if(f.price) list=list.filter(p=>Math.abs(p.price-(+f.price))<0.01);
    if(f.pos) list=list.filter(p=>p.pos===f.pos);
    if(f.club) list=list.filter(p=>p.club===f.club);
    if(f.st) list=list.filter(p=>{ const x=p.status||'a'; return f.st==='x' ? x!=='a' : f.st==='n' ? (x==='n'||x==='d') : x===f.st; });
    if(f.search) list=list.filter(p=>p.name.includes(f.search));
    const key=this.PL_COLS[f.sort]? f.sort : 'total', col=this.PL_COLS[key], dir=f.sortAsc?1:-1;
    list.sort((a,b)=>dir*(col.val(a)-col.val(b)) || DB.playerTotal(b.id)-DB.playerTotal(a.id));
    const prices=[...new Set(st.players.filter(p=>p.status!=='u').map(p=>p.price))].sort((x,y)=>x-y);
    const seg=[['','الكل'],['G','حراس'],['D','دفاع'],['M','وسط'],['F','هجوم']];
    const shown=list.slice(0,this.ui.plLimit);
    const row=p=>{
      const nx=FDR.upcoming(p.club,3);
      return `<div class="fxm-r" onclick="VIEWS.openPlayer('${p.id}')">
        <div class="fxm-ph">${UI.playerAvatar(p,46)}</div>
        <div class="fxm-id">
          <b data-i18n="off">${esc(p.name)}</b> ${UI.statusPill(p)}
          <div class="fxm-meta">${UI.crest(p.club,'sm')}<span>${DB.club(p.club).short}</span><em class="fx-pos ${p.pos}">${POS_AR[p.pos]}</em></div>
          <div class="fxm-fx">${nx.map(x=>x.postponed? '<span class="fdr-m pp">مؤجلة</span>' : `<span class="fdr-c l${x.lvl}" title="${esc(DB.club(x.opp).name)}">${UI.crest(x.opp)}<i>${x.home?'H':'A'}</i></span>`).join('')}</div>
        </div>
        <div class="fxm-n">
          <div class="pts"><b class="num">${DB.playerTotal(p.id)}</b><span>نقاط</span></div>
          <div><b class="num">${fmtM(p.price)}</b><span>السعر</span></div>
          <div><b class="num">${DB.playerForm(p.id).toFixed(1)}</b><span>فورمة</span></div>
          <div class="wide"><b class="num">${MARKET.ownership(p.id)}%</b><span>تملّك</span></div>
          <div class="wide"><b class="num">${DB.playerStatSum(p.id,'g')}</b><span>أهداف</span></div>
          <div class="wide"><b class="num">${DB.playerStatSum(p.id,'a')}</b><span>صناعة</span></div>
        </div>
      </div>`;
    };
    return `<div class="fx-page">
      <header class="fx-ph"><h2>اللاعبون</h2><button class="fx-btn sm" onclick="VIEWS.cmpOpen()">${ic('swap',16)} مقارنة</button></header>
      <div class="fxm-tools">
        <label class="fx-search"><input type="search" placeholder="ابحث باسم اللاعب" value="${esc(f.search||'')}" oninput="VIEWS.ui.filters.search=this.value" onchange="VIEWS.ui.plLimit=60;APP.render()"></label>
        <div class="fx-seg">${seg.map(([v,l])=>`<button class="${(f.pos||'')===v?'on':''}" onclick="VIEWS.plSet('pos','${v}')">${l}</button>`).join('')}</div>
        <div class="fx-sel">
          <select onchange="VIEWS.plSet('club',this.value)"><option value="">كل الأندية</option>${st.clubs.map(c=>`<option value="${c.id}" ${f.club===c.id?'selected':''}>${c.name}</option>`).join('')}</select>
          <select onchange="VIEWS.plSet('price',this.value)"><option value="">كل الأسعار</option>${prices.map(v=>`<option value="${v}" ${+f.price===v?'selected':''}>${fmtM(v)}</option>`).join('')}</select>
          <select onchange="VIEWS.plSet('st',this.value)">${[['','كل الحالات'],['x','المصابون والغائبون'],['i','مصاب'],['s','موقوف'],['n','غير متوفر']].map(([v,l])=>`<option value="${v}" ${(f.st||'')===v?'selected':''}>${l}</option>`).join('')}</select>
        </div>
        <div class="fxm-sort">
          <span>${n(list.length)} لاعب</span>
          <div class="fx-sortby">
            <select onchange="VIEWS.ui.filters.sort=this.value;VIEWS.ui.filters.sortAsc=false;APP.render()">${Object.keys(this.PL_COLS).map(k=>`<option value="${k}" ${key===k?'selected':''}>ترتيب: ${this.PL_COLS[k].label}</option>`).join('')}</select>
            <button class="fx-ico" title="عكس الترتيب" onclick="VIEWS.ui.filters.sortAsc=!VIEWS.ui.filters.sortAsc;APP.render()">${f.sortAsc?'▲':'▼'}</button>
          </div>
        </div>
      </div>
      <div class="fxm-list">${shown.map(row).join('') || '<div class="fx-empty">لا يوجد لاعب بهذه الفلاتر</div>'}</div>
      ${list.length>shown.length? `<button class="fx-btn wide" onclick="VIEWS.ui.plLimit+=60;APP.render()">عرض المزيد (${n(list.length-shown.length)})</button>` : ''}
    </div>`;
  };

  /* ============================ ملف اللاعب ============================ */
  VIEWS.player=function(){
    const pid=this.ui.playerOpen; const p=DB.player(pid);
    if(!p) return '<div class="fx-empty">لاعب غير موجود</div>';
    const c=DB.club(p.club);
    const rows=DB.state.playerGW[pid]||{};
    const gws=Object.keys(rows).map(Number).sort((a,b)=>a-b);
    const tc=MARKET.transferCounts(pid);
    const sum=k=>DB.playerStatSum(pid,k);
    const team=DB.myTeam();
    const tot=DB.playerTotal(pid), ppg=gws.length? Math.round(tot/gws.length*10)/10 : 0;
    const photo=UI.playerPhoto(p);
    const dPrice=p.price-(p.startPrice||p.price);
    const kpi=(v,l,cls)=>`<div class="${cls||''}"><b class="num">${v}</b><span>${l}</span></div>`;
    const sm=(v,l)=>`<div><b class="num">${v}</b><span>${l}</span></div>`;
    const best=gws.length? Math.max(...gws.map(g=>rows[g].pts)) : 0;
    return `<div class="fx-page fxp-page">
      <section class="fxp-hero" style="--club:${c.color};--club2:${c.dark||'#03102C'}">
        <div class="fxp-info">
          <div class="fxp-club">${UI.crest(p.club)}<span>${c.name}</span></div>
          <h2 data-i18n="off">${esc(p.name)}</h2>
          <div class="fxp-tags"><em class="fx-pos ${p.pos}">${POS_AR[p.pos]}</em>${p.shirt?`<span class="num">#${p.shirt}</span>`:''}${UI.statusPill(p)}</div>
          <div class="fxp-price"><b class="num">${fmtK(p.price)}</b>${dPrice? `<span class="${dPrice>0?'up':'dn'}">${dPrice>0?'▲':'▼'}</span>` : ''}</div>
        </div>
        <div class="fxp-ph">${photo? `<img src="${esc(photo)}" alt="" decoding="async">` : UI.playerAvatar(p,96)}</div>
      </section>
      <div class="fxp-act">
        ${team&&team.squad.length&&!team.squad.includes(pid)? `<button class="fx-btn pri" onclick="APP.go('transfers')">${ic('swap')} تعاقد معه</button>`:''}
        <button class="fx-btn" onclick="VIEWS.cmpOpen('${pid}')">${ic('users')} قارن</button>
      </div>
      <div class="fxp-kpi">
        ${kpi(tot,'مجموع النقاط','main')}${kpi(DB.playerForm(pid).toFixed(1),'الفورمة')}${kpi(ppg,'نقاط لكل جولة')}${kpi(MARKET.ownership(pid)+'%','نسبة التملّك')}
      </div>
      ${gws.length? `<section class="fx-sec"><div class="fx-sh"><h3>النقاط في كل جولة</h3></div>
        ${gwBars(gws.slice(-12).map(g=>({v:rows[g].pts, l:'ج'+g, hi:rows[g].pts===best})), {label:'نقاط اللاعب'})}</section>` : ''}
      <section class="fx-sec"><div class="fx-sh"><h3>الموسم</h3></div>
        <div class="fxp-sm">${sm(sum('g'),'أهداف')}${sm(sum('a'),'صناعة')}${sm(sum('cs'),'شباك نظيفة')}${sm(n(sum('min')),'دقائق')}
        ${sm(sum('yc')+' / '+sum('rc'),'صفراء / حمراء')}${sm(sum('bonus'),'بونص')}${sm(n(tc.in),'شراء هذه الجولة')}${sm(n(tc.out),'بيع هذه الجولة')}</div>
      </section>
      <section class="fx-sec"><div class="fx-sh"><h3>المباريات القادمة</h3></div>
        <div class="fxp-fx">${FDR.upcoming(p.club,6).map(x=>`<div class="fxp-fr${x.postponed?' pp':''}">
          <span class="g">ج${x.gw}</span>${UI.crest(x.opp)}<b>${DB.club(x.opp).name}</b><span class="ha">${x.home?'أرضه':'خارج'}</span>
          ${x.postponed? '<span class="fx-pp">مؤجلة</span>' : `<span class="fdr-bar l${x.lvl}" title="${x.label}"></span>`}</div>`).join('')||'<div class="fx-empty">انتهى الموسم</div>'}</div>
      </section>
      ${gws.length? `<section class="fx-sec"><div class="fx-sh"><h3>سجل الجولات</h3></div>
        <div class="scroll-x"><table class="fx-tbl"><tr><th>جولة</th><th>دقائق</th><th>أهداف</th><th>صناعة</th><th>شباك</th><th>إنذار</th><th>طرد</th><th>بونص</th><th>نقاط</th></tr>
        ${gws.slice().reverse().map(g=>{const r=rows[g];return `<tr><td>ج${g}</td><td>${r.min}'</td><td>${r.g||'-'}</td><td>${r.a||'-'}</td><td>${r.cs?'نعم':'-'}</td><td>${r.yc||'-'}</td><td>${r.rc||'-'}</td><td>${r.bonus||'-'}</td><td class="pts num">${r.pts}</td></tr>`;}).join('')}
        </table></div></section>` : ''}
    </div>`;
  };

  /* ============================ المباريات ============================ */
  VIEWS.fixtures=function(){
    const st=DB.state;
    const list=st.gws.map(g=>g.n);
    const gw=this.ui.fxGw||st.currentGW, gi=list.indexOf(gw);
    const G=gwOf(gw);
    const fx=st.fixtures.filter(f=>f.gw===gw).sort((a,b)=>String(a.date||'~').localeCompare(String(b.date||'~')));
    const status = G.status==='finished'? '<em class="fx-tag ok">منتهية</em>' : G.status==='live'? '<em class="fx-live">مباشر</em>'
      : G.deadline? `<em class="fx-tag">الإغلاق ${UI.fmtDateShort(G.deadline)}</em>` : '';
    const days={}; fx.forEach(f=>{ const k=f.date? kwDate(f.date).toLocaleDateString(L(),{weekday:'long',day:'numeric',month:'long'}) : 'موعد غير محدد'; (days[k]=days[k]||[]).push(f); });
    const card=f=>`<div class="fxf-m${f.status==='L'?' live':''}">
        <div class="fxf-row">
          <div class="fxf-t h">${UI.crest(f.h)}<b>${DB.club(f.h).name}</b></div>
          <div class="fxf-c">${f.status==='P'? '<span class="fx-pp">مؤجلة</span>'
            : f.status==='U'? `<span class="fxf-time num">${f.date? kwDate(f.date).toLocaleTimeString(L(),{hour:'2-digit',minute:'2-digit'}) : '-'}</span>`
            : `<span class="fxf-sc num">${f.hs} - ${f.as}</span>${f.status==='L'? `<span class="fx-live">${(f.live||{}).min||''}'</span>` : ''}`}</div>
          <div class="fxf-t a">${UI.crest(f.a)}<b>${DB.club(f.a).name}</b></div>
        </div>
        ${this.goalSides(f)}
        <div class="fxf-v">${esc(f.venue||'')}${f.est?' <em class="fx-tag gold">نتيجة تقديرية</em>':''}</div>
      </div>`;
    const fdrGrid=st.clubs.map(c=>{ const nx=FDR.next(c.id,5);
      return `<tr><td><div class="fxg-c">${UI.crest(c.id,'sm')}<span>${c.short}</span></div></td>${nx.map(x=>`<td><span class="fdr-m l${x.lvl}">${DB.club(x.opp).short}${x.home?'':' (A)'}</span></td>`).join('')}${'<td></td>'.repeat(Math.max(0,5-nx.length))}</tr>`; }).join('');
    return `<div class="fx-page">
      <header class="fx-ph"><h2>المباريات والنتائج</h2></header>
      <div class="fx-gwnav">
        <button ${gi<=0?'disabled':''} onclick="VIEWS.ui.fxGw=${list[gi-1]};APP.render()" aria-label="الجولة السابقة">${ic('chev',20)}</button>
        <div><b>الجولة ${gw}</b>${status}</div>
        <button class="nx" ${gi>=list.length-1?'disabled':''} onclick="VIEWS.ui.fxGw=${list[gi+1]};APP.render()" aria-label="الجولة التالية">${ic('chev',20)}</button>
      </div>
      <div class="fx-pills">${list.map(g=>`<button class="${g===gw?'on':''}${g===st.currentGW?' cur':''}" onclick="VIEWS.ui.fxGw=${g};APP.render()">${g}</button>`).join('')}</div>
      ${!fx.length? '<div class="fx-empty">لم يُنشر جدول هذه الجولة بعد. تظهر المباريات هنا أول ما تُنشر.</div>' : ''}
      ${Object.keys(days).map(d=>`<section class="fxf-day"><h4>${d}</h4>${days[d].map(card).join('')}</section>`).join('')}
      <section class="fx-sec"><div class="fx-sh"><h3>صعوبة المباريات القادمة</h3></div>
        <div class="scroll-x"><table class="fx-tbl fxg"><tr><th>النادي</th><th colspan="5">المباريات الخمس القادمة</th></tr>${fdrGrid}</table></div></section>
    </div>`;
  };

  /* ============================ قائمة الدوريات ============================ */
  const oldLeagues=VIEWS.leagues;
  VIEWS.leagues=function(){
    if(this.ui.leagueOpen) return oldLeagues.call(this);      // تفاصيل الدوري: نفس المنطق، الشكل من CSS
    const st=DB.state, m=DB.me();
    const mine=LEAGUES.mine();
    const priv=mine.filter(l=>!l.global), fav=FAV.mine(), favLg=fav? FAV.league(fav) : null;
    const pub=[...(favLg? [favLg] : []), ...mine.filter(l=>l.global)];
    if(typeof LIVEGW!=='undefined' && LIVEGW.active()) LIVEGW.refresh();
    const myRow=l=>{
      let rows= l.global? this.globalTable() : l.fav? this.favTable(l.fav) : LEAGUES.table(l);
      if(l.type!=='h2h') rows=this.liveApply(rows);
      const i=rows.findIndex(r=>r.id===m.id); const r=i>=0? rows[i] : null;
      let rank= r? (r.rank||i+1) : null;
      if(!r && l.global && !LEAGUES.online()){ const o=RANKS.overallRank(st,TEAM.totalPoints(DB.myTeam())); if(typeof o.rank==='number') rank=o.rank; }
      return {rank, move:r? r.move : 0, n:rows.length};
    };
    const row=l=>{ const x=myRow(l);
      return `<div class="fxl-r" onclick="VIEWS.ui.leagueOpen='${l.id}';APP.render()">
        <div class="fxl-ic">${l.fav? UI.crest(l.fav) : ic(l.global?'trophy':'users',20)}</div>
        <div class="fxl-n"><b data-i18n="off">${esc(l.global? 'الترتيب العام' : l.name)}</b><span>${n(x.n)} فريق${l.fav? ' · دوري المشجعين' : l.type==='h2h'? ' · مواجهات' : ''}</span></div>
        <div class="fxl-rk"><b class="num">${x.rank? n(x.rank) : '-'}</b>${x.rank? this.moveIcon(x.move) : ''}</div>
        <span class="fxl-go">${ic('chev',16)}</span></div>`; };
    const ov=myOverall();
    return `<div class="fx-page">
      <header class="fx-ph"><h2>الدوريات</h2></header>
      <section class="fxl-hero">
        <div class="main"><span>ترتيبك العام</span><b class="num">${ov? n(ov.rank) : '-'}</b>${ov? moveTag(ov.move) : ''}</div>
        <div><span>من أصل</span><b class="num">${ov? n(ov.of) : '-'}</b></div>
        ${st.registered? `<div><span>مسجّل في الفانتسي</span><b class="num">${n(st.registered)}</b></div>` : ''}
      </section>
      <div class="fxd-act">
        <button class="fx-btn pri" onclick="VIEWS.leagueCreateModal()">+ إنشاء دوري</button>
        <button class="fx-btn" onclick="VIEWS.leagueJoinModal()">الانضمام برمز</button>
      </div>
      <section class="fx-sec"><div class="fx-sh"><h3>الدوريات العامة</h3></div>
        <div class="fxl-list">${pub.map(row).join('')}</div>
        ${fav? '' : `<button class="fx-btn wide" onclick="VIEWS.favModal()">اختر فريقك المفضل لتدخل دوري مشجعيه</button>`}
      </section>
      <section class="fx-sec"><div class="fx-sh"><h3>الدوريات الخاصة</h3></div>
        ${priv.length? `<div class="fxl-list">${priv.map(row).join('')}</div>` : '<div class="fx-empty">ما عندك دوري خاص. أنشئ دوري لأصحابك أو انضم برمز.</div>'}
      </section>
    </div>`;
  };
  /* بعد كل رسم: شريط الجولات يبدأ عند الجولة المختارة */
  const _r=APP.render.bind(APP);
  APP.render=function(){ const o=_r.apply(null, arguments); mountBg(); document.documentElement.dataset.fxr=APP.route||'';
    const on=document.querySelector('.fx-pills .on'); if(on) on.scrollIntoView({block:'nearest', inline:'center'});
    return o; };
})();
