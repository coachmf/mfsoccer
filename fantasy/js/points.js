/* =========================================================
   صفحة النقاط على طراز FPL:
   - بعد موعد إغلاق الجولة يظهر الملعب وتحت كل لاعب نقاطه (مباشرة أثناء الجولة، ومعتمدة بعدها)
   - الضغط على اللاعب يفتح بطاقة «تفصيل النقاط»: المباراة، والدقائق/الأهداف/الصناعة/الشباك
     النظيفة/البطاقات/البونص بنداً بنداً — نفس معادلة الاحتساب (explainPoints في engine.js)
   يُحمَّل بعد live-gw.js ويستبدل VIEWS.points القديمة (الجدول).
   ========================================================= */
'use strict';
/* سهما التبديل التلقائي (أعلى = دخل، أسفل = خرج) */
const SUB_ARROW = {
  in:  '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 4l7 8h-4.5v8h-5v-8H5z" fill="currentColor"/></svg>',
  out: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 20l-7-8h4.5V4h5v8H19z" fill="currentColor"/></svg>'
};

Object.assign(VIEWS, {
  /* ترتيب الجولة وأعلى نقاطها من لقطة الترتيب board (تحمل hist لكل مشترك) — بلا قراءات إضافية (منصور 2026-10-08) */
  gwBoard(gw){
    const b=(typeof LEAGUES!=='undefined' && LEAGUES.cloud && LEAGUES.cloud.board) || [];
    const rows=[]; b.forEach(r=>{ const h=(r.hist||[]).find(x=>+x.gw===+gw); if(h) rows.push({id:r.id, name:r.name, p:+h.pts||0}); });
    rows.sort((a,b)=>b.p-a.p); return rows;
  },
  gwRankOf(gw, uid){ const rows=this.gwBoard(gw); const i=rows.findIndex(r=>r.id===uid); if(i<0) return null; const p=rows[i].p; return rows.findIndex(r=>r.p===p)+1; },
  /* شريط الخواص (منصور 2026-10-12): كل كرت وجولة استعماله من السجل، والمفعّل للجولة الجارية، والباقي «متاح».
     pend = {key, gw} كرت الجولة الجارية قبل احتسابها — للآخرين بعد الإغلاق فقط (لا نكشف كرته قبل الموعد) */
  /* view = الجولة المعروضة (منصور 2026-10-28 «المفروض بس يطلع لي شنو استعمل خاصيه هالجوله فقط»): يُبرز كرت هذه الجولة وحده،
     والباقي محايد بحالته (متاح / استُنفد) — كانت كل الكروت المستعملة في أي جولة تظهر مضيئة فبدا كأنه فعّل خاصيتين */
  chipsStrip(hist, pend, view){
    const chips=DB.state.rules.chips; const IC={wildcard:'swap', benchboost:'stats', triplecap:'trophy', freehit:'spark'};
    const used={}; (hist||[]).forEach(h=>{ if(h && h.chip) (used[h.chip]=used[h.chip]||[]).push(+h.gw); });
    const tiles=Object.keys(chips).filter(k=>chips[k].enabled).map(k=>{
      const c=chips[k], u=(used[k]||[]).sort((a,b)=>a-b);
      const on=pend && pend.key===k && !u.includes(+pend.gw);
      const left=c.uses-u.length-(on?1:0);
      if(view!=null){
        const here=u.includes(+view), onHere=on && +pend.gw===+view;
        const txt = onHere ? 'مفعّل · الجولة '+view : here ? 'الجولة '+view : left>0 ? 'متاح' : 'استُنفد';
        return `<div class="cs-t ${onHere?'on':here?'used':'free'}"><i>${UI.icon(IC[k]||'spark',16)}</i><b>${esc(c.label)}</b><span>${txt}</span></div>`;
      }
      const st=[...u.map(g=>'الجولة '+g), ...(on? ['مفعّل · الجولة '+pend.gw] : [])];
      if(!st.length || (left>0 && c.uses>1)) st.push(left>0? 'متاح' : '');
      return `<div class="cs-t ${on?'on':u.length?'used':'free'}"><i>${UI.icon(IC[k]||'spark',16)}</i><b>${esc(c.label)}</b><span>${st.filter(Boolean).join(' · ')}</span></div>`;
    }).join('');
    return `<div class="chips-strip"><div class="cs-h">الخواص</div><div class="cs-row">${tiles}</div></div>`;
  },
  needBoard(){ if(typeof LEAGUES!=='undefined' && LEAGUES.online() && !LEAGUES.cloud.board && !this._boardAsk){ this._boardAsk=true; LEAGUES.refresh().then(()=>APP.render()); } },
  /* لوحة نقاط الجولة — 3 تصاميم للاختيار (منصور 2026-10-08: الشريط ما عجبه). PTS_STYLE يحدد المعتمد */
  ptsGrid(o){
    const fmt=v=> v==null? '—' : (+v).toLocaleString('en');
    /* أثناء الجولة: صاحب الأعلى من الترتيب المباشر (2026-10-09: «اطق على الأعلى ما يوديني» — كان لا يُضغط إلا بعد الاعتماد) */
    const lr = o.live && typeof LIVEGW!=='undefined' && LIVEGW.cache && LIVEGW.cache.gw===o.gw ? (LIVEGW.cache.rows||[]) : null;
    const lTop = lr && lr.length ? lr.reduce((a,r)=> (r.live>a.live? r : a), lr[0]) : null;
    const top = lTop ? {id:lTop.id, p:lTop.live} : this.gwBoard(o.gw)[0];
    const highV = o.high!=null? o.high : (top? top.p : null);
    const highClick = top && top.p===highV ? `VIEWS.openManager('${top.id}')` : (o.live? '' : `APP.go('champions')`);
    const diff = (o.pts!=null && o.avg!=null)? o.pts-o.avg : null;
    const hc = highClick? ` class="link" onclick="${highClick}"` : '';
    const lbl = o.live? (o.other? 'نقاطه الآن' : 'نقاطك الآن') : 'نقاط الجولة';
    const chip = o.chip? `<em class="pv-chip">${esc(o.chip)}</em>` : '';
    const hits = `<bdi dir="ltr">${o.hits? '-'+o.hits : '0'}</bdi>`;
    const dTxt = `<bdi dir="ltr">${diff==null? '—' : (diff>0?'+':'')+diff}</bdi>`;
    const dCls = diff==null? '' : diff>=0? 'up' : 'down';
    const st = this.ui.ptsStyle || 'B';   // منصور اختار B (2026-10-08)
    if(st==='B') return `<div class="pv pv-b">
      <div class="pvb-score">
        <div class="pvb-me"><b>${fmt(o.pts)}</b><span>${lbl}</span></div>
        <i class="pvb-sep"></i>
        <div class="pvb-avg"><b>${fmt(o.avg)}</b><span>المتوسط</span></div>
      </div>
      ${chip}
      <div class="pvb-row">
        <div${hc}><span>الأعلى</span><b>${fmt(highV)}</b></div>
        <div><span>ترتيب الجولة</span><b>${fmt(o.rank)}</b></div>
        <div class="${dCls}"><span>عن المتوسط</span><b>${dTxt}</b></div>
        <div><span>الخصم</span><b>${hits}</b></div>
      </div></div>`;
    if(st==='C'){ const max=Math.max(highV||0,o.pts||0,1), pc=Math.round(Math.min(1,(o.pts||0)/max)*100);
      return `<div class="pv pv-c">
      <div class="pvc-ring" style="--p:${pc}"><div><b>${fmt(o.pts)}</b><span>${lbl}</span></div></div>
      <div class="pvc-list">
        <div><span>المتوسط</span><b>${fmt(o.avg)}</b></div>
        <div${hc}><span>الأعلى</span><b><u>${fmt(highV)}</u></b></div>
        <div><span>ترتيب الجولة</span><b>${fmt(o.rank)}</b></div>
        <div class="${dCls}"><span>عن المتوسط</span><b>${dTxt}</b></div>
        <div><span>خصم الانتقالات</span><b>${hits}</b></div>
      </div>${chip}</div>`; }
    return `<div class="pv pv-a">
      <div class="pva-main"><span>${lbl}</span><b>${fmt(o.pts)}</b>${chip}<small class="${dCls}">${dTxt} عن المتوسط</small></div>
      <div class="pva-grid">
        <div><b>${fmt(o.avg)}</b><span>المتوسط</span></div>
        <div${hc}><b><u>${fmt(highV)}</u></b><span>الأعلى</span></div>
        <div><b>${fmt(o.rank)}</b><span>ترتيب الجولة</span></div>
        <div><b>${hits}</b><span>خصم الانتقالات</span></div>
      </div></div>`;
  },
  /* الجولات التي لفريقي نقاط فيها: المعتمدة من السجل + الجارية الآن */
  pointsGws(team){
    const st=DB.state, hist=(team&&team.history)||[];
    const liveOn = typeof LIVEGW!=='undefined' && LIVEGW.active() && ((team&&team.squad)||[]).length>0 && !hist.some(x=>x.gw===st.currentGW) && !GWADMIN.lateJoiner(team);
    const gws=[...new Set(hist.map(x=>x.gw))].sort((a,b)=>a-b);
    if(liveOn) gws.push(st.currentGW);
    return { gws, liveOn };
  },

  /* نقاط فريقي في جولة: من السجل إن اعتُمدت، أو حساب مباشر إن كانت جارية */
  pointsData(team, gw, isLive){
    const st=DB.state;
    const res = isLive ? LIVEGW.mine() : (TEAM.fromHistory(team.history, gw, (team.gwPicks||{})[gw], st) || TEAM.gwPoints(team, gw, st));
    const ls = isLive ? (LIVEGW.summary()||{}) : {};
    const g = DB.gw(gw)||{};
    const hist=(team.history||[]).find(x=>x.gw===gw);
    const h = (isLive || !hist) ? {gw, pts:res.total, hits:res.hits, benchPts:res.benchPts, chip:res.chip, rank:(ls.rank||null)} : hist;
    const picks = isLive ? LIVEGW.picksOf(team, gw) : (team.gwPicks[gw]||null);
    const champ = (!isLive && typeof GWADMIN.champion==='function') ? GWADMIN.champion(gw) : null;
    return { res, h, picks, isLive,
      avg:  isLive ? (ls.avg ?? null)  : (g.avg ?? null),
      high: isLive ? (ls.high ?? null) : (g.high ?? (champ? champ.pts : null)) };
  },

  /* معلومات كل لاعب على بطاقة النقاط: نقاطه، الكابتن، دخل/خرج بالتبديل التلقائي، مباراته لم تُلعب */
  clubFx(club, gw){
    const l=DB.state.fixtures.filter(f=>f.gw===gw && (f.h===club||f.a===club)).sort((a,b)=>String(a.date||'~').localeCompare(String(b.date||'~')));
    const on=l.filter(f=>f.status!=='P'); return on.length ? on : l.slice(0,1);
  },
  pointsSlotInfo(res, picks, gw){
    const st=DB.state, info={};
    const origXI = picks ? (picks.xi||[]) : [];
    const mult = res.chip==='triplecap' ? 3 : 2;
    /* كل مباريات النادي في الجولة (مزدوجة = اثنتان) — المؤجلة لا تُحسب إن كانت له غيرها */
    const fxsOf = club => this.clubFx(club, gw);
    res.rows.forEach(r=>{
      const p=DB.player(r.pid); if(!p) return;
      const fxs=fxsOf(p.club), fx=fxs[0], s=DB.pgw(r.pid,gw);
      const inOrig=origXI.includes(r.pid);
      const counted = !r.bench || res.chip==='benchboost';
      info[r.pid]={
        pts:r.pts, eff:r.eff, cap:r.cap, bench:r.bench, counted,
        vice: !r.cap && !!picks && picks.vice===r.pid,
        mult: r.cap ? mult : (counted ? 1 : 0),
        sub: (!r.bench && origXI.length && !inOrig) ? 'in' : (r.bench && inOrig) ? 'out' : '',
        pending: !!fx && fxs.every(f=>f.status!=='F'), noMatch: !fx, played: !!(s && s.min>0),
        /* مباراته لم تُلعب: نعرض خصمها (منصور 2026-10-10: «تحته الجولة اللي بتنلعب مثلاً القادسية (A)») */
        opp: fx ? (fx.h===p.club ? fx.a : fx.h) : null, home: !!fx && fx.h===p.club, postponed: !!fx && fx.status==='P',
        opps: fxs.map(f=>({ opp:f.h===p.club?f.a:f.h, home:f.h===p.club, postponed:f.status==='P' })),
        /* جولة مزدوجة لُعبت إحدى مباراتيها: الباقي يظهر في خانة ثانية بجانب النقاط (منصور 2026-12-08) */
        left: fxs.some(f=>f.status==='F') ? fxs.filter(f=>f.status!=='F').map(f=>({ opp:f.h===p.club?f.a:f.h, home:f.h===p.club })) : [],
      };
    });
    return info;
  },

  /* بطاقة لاعب على ملعب النقاط */
  pointsSlot(pid, i, gw){
    const p=DB.player(pid); if(!p) return '';
    i=i||{};
    const shown = i.counted ? i.eff : i.pts;
    const txt = i.pending ? (i.postponed ? 'مؤجلة' : i.opp ? UI.oppLines(i.opps) : 'لم تُلعب') : i.noMatch ? 'بلا مباراة' : String(shown);
    const cls = (i.pending||i.noMatch) ? 'pend' : !i.counted ? 'bn' : shown<0 ? 'neg' : shown===0 ? 'zero' : '';
    /* التبديل التلقائي: سهم أخضر للداخل وأحمر للخارج بدل كلمتي «دخل/خرج» (منصور 2026-10-12) */
    const tag = i.sub==='in' ? `<div class="sub in" title="دخل" aria-label="دخل">${SUB_ARROW.in}</div>` : i.sub==='out' ? `<div class="sub out" title="خرج" aria-label="خرج">${SUB_ARROW.out}</div>` : '';
    return `<div class="pslot pts-slot ${i.sub==='out'?'out':''}" onclick="VIEWS.pointsSheet('${pid}',${gw},${i.mult==null?1:i.mult},'${i.sub||''}')">
      ${i.cap? '<div class="badge">C</div>' : i.vice? '<div class="badge v">V</div>' : ''}
      ${tag}
      <div class="club-tag">${DB.club(p.club).short}</div>
      ${UI.pitchKit(p, 54)}
      <div class="nm">${esc(UI.pitchName(p))}</div>
      ${(i.left||[]).length ? `<div class="pt-two"><div class="pt score ${cls}">${txt}</div><div class="pt score pend">${UI.oppLines(i.left)}</div></div>` : `<div class="pt score ${cls}">${txt}</div>`}
    </div>`;
  },

  /* الملعب بنقاط الجولة: التشكيلة بعد التبديل التلقائي كما احتُسبت */
  pointsPitch(res, info, gw){
    const xi=res.rows.filter(r=>!r.bench).map(r=>r.pid), bench=res.rows.filter(r=>r.bench).map(r=>r.pid);
    const vt={ xi, bench, cap:null, vice:null, coach: res.coach? res.coach.id : null };
    const slot=pid=>this.pointsSlot(pid, info[pid], gw);
    let k=0;
    return `<div class="pitch-frame">
      ${this.pitchHTML(vt, {view:true, slot, coachPts:res.coach||null, gw})}
      ${this.coachBarHTML(vt, {coachPts:res.coach||null, gw})}
      <div class="bench-strip">
        ${bench.map(pid=>{ const p=DB.player(pid); const lbl=p.pos==='G' ? 'حارس' : `بديل ${++k} · ${POS_AR[p.pos]}`;
          return `<div class="bench-slot"><div class="bench-pos">${lbl}</div>${slot(pid)}</div>`; }).join('')}
      </div>
      ${res.chip==='benchboost' ? '<div class="tiny bench-hint">دكة قوية — نقاط الدكة محسوبة ضمن مجموعك</div>' : ''}
    </div>`;
  },

  /* عرض القائمة */
  pointsList(res, info, gw){
    const st=DB.state;
    const mult = res.chip==='triplecap' ? 3 : 2;
    const row=r=>{
      const p=DB.player(r.pid); if(!p) return '';
      const s=DB.pgw(r.pid,gw), i=info[r.pid]||{};
      return `<tr onclick="VIEWS.pointsSheet('${p.id}',${gw},${i.mult==null?1:i.mult},'${i.sub||''}')" style="cursor:pointer">
        <td><div class="row">${UI.playerAvatar(p,28)} <div><b>${esc(p.name)}</b> ${r.cap?'<span class="pill gold">C</span>':''} ${i.sub==='in'?`<span class="sub-ar in" title="دخل">${SUB_ARROW.in}</span>`:i.sub==='out'?`<span class="sub-ar out" title="خرج">${SUB_ARROW.out}</span>`:''}<div class="tiny">${DB.club(p.club).short} · ${POS_AR[p.pos]}</div></div></div></td>
        <td class="tiny">${i.pending? (i.postponed ? 'مؤجلة' : i.opp ? UI.oppLines(i.opps) : 'لم تُلعب') : (s? s.min+"'" : '—')+((i.left||[]).length? UI.oppLines(i.left) : '')}</td><td class="tiny">${s? s.g:0}/${s? s.a:0}</td><td class="tiny">${s&&s.bonus? '+'+s.bonus:'—'}</td>
        <td class="num" style="color:var(--accent)">${r.cap? r.eff+' ('+r.pts+'×'+mult+')' : (i.counted? r.eff : r.pts)}</td></tr>`;
    };
    return `<div class="card"><h3>التشكيلة الأساسية — الكابتن: ${esc(res.capName)}</h3>
      <div class="scroll-x"><table class="tbl"><tr><th>اللاعب</th><th>دقائق</th><th>أهداف/صناعة</th><th>بونص</th><th>النقاط</th></tr>
      ${res.rows.filter(r=>!r.bench).map(row).join('')}</table></div>
      <h3 style="margin-top:16px">الدكة ${res.chip==='benchboost'?'<span class="pill green">دكة قوية — احتُسبت</span>':''}</h3>
      <div class="scroll-x"><table class="tbl">${res.rows.filter(r=>r.bench).map(row).join('')}</table></div>
      ${res.coach && COACHES.get(st,res.coach.id) ? (()=>{ const c=COACHES.get(st,res.coach.id), cp=res.coach; const txt = cp.gone? 'غادر النادي' : cp.pending && !cp.rows.length ? 'لم تُلعب' : !cp.matches.length ? 'بلا مباراة' : cp.total;
        return `<h3 style="margin-top:16px">المدرب</h3><div class="scroll-x"><table class="tbl"><tr onclick="VIEWS.coachPointsSheet('${c.id}',${gw})" style="cursor:pointer">
        <td><div class="row">${COACH_UI.avatar(c,28)} <div><b>${esc(c.name)}</b><div class="tiny">${DB.club(c.club).short} · المدرب</div></div></div></td>
        <td class="tiny" colspan="3">${cp.rows.filter(r=>r.pts).map(r=>`${r.label} ${r.pts>0?'+':''}${r.pts}`).join(' · ')||'—'}</td>
        <td class="num" style="color:var(--accent)">${txt}</td></tr></table></div>`; })() : ''}
    </div>`;
  },

  /* ======================= صفحة النقاط ======================= */
  points(){
    const st=DB.state, team=DB.myTeam(), m=DB.me();
    const {gws, liveOn}=this.pointsGws(team);
    if(!gws.length) return `<div class="pts-page"><div class="card"><h3>النقاط</h3>
      <div class="muted">${GWADMIN.lateJoiner(team) ? `فريقك يبدأ من الجولة ${team.joinedGW} — تظهر نقاطك هنا من موعد إغلاقها، وتتحدث مع كل مباراة تُلعب.` : 'لا نقاط بعد — تظهر نقاط فريقك هنا بعد موعد إغلاق الجولة، وتتحدث مع كل مباراة تُلعب.'}</div>
      <button class="btn sec" style="margin-top:12px" onclick="APP.go('live')">${UI.icon('live',18)} المركز المباشر — مباريات الجولة</button></div></div>`;
    const gw = gws.includes(this.ui.pointsGw) ? this.ui.pointsGw : gws[gws.length-1];
    const isLive = liveOn && gw===st.currentGW;
    if(isLive) LIVEGW.refresh();
    const d=this.pointsData(team, gw, isLive);
    const {res,h,picks}=d;
    const info=this.pointsSlotInfo(res, picks, gw);
    const i=gws.indexOf(gw), prev=gws[i-1], next=gws[i+1];
    const chipLabel = h.chip ? ((st.rules.chips[h.chip]||{}).label||h.chip) : '';
    const view=this.ui.pointsView||'pitch';
    const notes=[];
    if(isLive){ const lm=LIVEGW.matches(); notes.push(`${lm.played} من ${lm.total} مباريات لُعبت${LIVEGW.snapLabel()? ' · '+LIVEGW.snapLabel() : ''}`); }
    else if(typeof h.rank==='number') notes.push(`ترتيب الجولة: ${h.rank.toLocaleString('ar')}`);
    if(h.hits) notes.push(`خصم انتقالات: -${h.hits}`);
    notes.push(`نقاط الدكة: ${h.benchPts}`);
    const fmt=v=> (v==null ? '—' : v);
    this.needBoard();
    const myRank = typeof h.rank==='number' && h.rank>0 ? h.rank : this.gwRankOf(gw, m.id);
    return `<div class="pickteam pts-page">
      <div class="pts-hero">
        <div class="pts-team" data-i18n="off">${esc(m.teamName)}</div>
        <div class="pts-nav">
          <button class="prev" ${prev==null?'disabled':''} onclick="VIEWS.ui.pointsGw=${prev};APP.render()" title="الجولة السابقة">${UI.icon('chev',22)}</button>
          <div class="pts-gw">الجولة ${gw} ${isLive?'<span class="pill red">مباشر</span>':''}</div>
          <button class="next" ${next==null?'disabled':''} onclick="VIEWS.ui.pointsGw=${next};APP.render()" title="الجولة التالية">${UI.icon('chev',22)}</button>
        </div>
        ${this.ptsGrid({gw, pts:h.pts, live:isLive, avg:d.avg, high:d.high, rank:isLive? (h.rank||null) : myRank, hits:h.hits, chip:chipLabel})}
        <div class="pts-note">${notes.filter(n=>!/^ترتيب الجولة|^خصم انتقالات/.test(n)).map(n=>`<span>${n}</span>`).join(' · ')}</div>
      </div>
      ${this.chipsStrip(team.history, (()=>{ const cg=st.currentGW, pk=(team.gwPicks||{})[cg]; const k=GWADMIN.deadlinePassed(cg)? (pk&&pk.chip) : team.activeChip; return k? {key:k, gw:cg} : null; })(), gw)}
      <div class="pt-toggle">
        <button class="${view==='pitch'?'active':''}" onclick="VIEWS.ui.pointsView='pitch';APP.render()">الملعب</button>
        <button class="${view==='list'?'active':''}" onclick="VIEWS.ui.pointsView='list';APP.render()">قائمة</button>
      </div>
      ${view==='pitch' ? this.pointsPitch(res, info, gw) : this.pointsList(res, info, gw)}
      ${isLive ? `<div class="tiny pts-foot">النقاط تتحدث مع كل مباراة تُسجَّل، وتُعتمد رسمياً عند إغلاق الجولة. لاعب لم تُلعب مباراته بعد يبقى في تشكيلتك.</div>` : ''}
    </div>`;
  },

  /* ======================= بطاقة تفصيل النقاط ======================= */
  pointsSheet(pid, gw, mult, sub){
    const st=DB.state, p=DB.player(pid); if(!p) return;
    gw=+gw; mult = (mult==null) ? 1 : +mult; sub=sub||'';
    const c=DB.club(p.club);
    const POS_FULL={G:'حارس مرمى',D:'مدافع',M:'لاعب وسط',F:'مهاجم'};
    const fxs=this.clubFx(p.club, gw), fx=fxs[0];
    const r=DB.pgw(pid,gw);
    const played = !!(r && r.min>0);
    const done = fxs.some(f=>f.status==='F');
    /* مركز خاص بهذا المشترك في هذه الجولة (TEAM.posFor — كنول الجولة 6) */
    const vt = (this.ui && this.ui.managerDoc && this.ui.managerDoc.team) || (DB.myTeam && DB.myTeam()) || null;
    const ovPos = vt ? TEAM.posFor(vt, pid, gw, st) : p.pos;
    const pX = ovPos && ovPos!==p.pos ? Object.assign({}, p, {pos:ovPos}) : p;
    /* تدقيق 2026-11-09 (M5): جولة مزدوجة (مباراتان لناديه) — التفصيل لكل مباراة على حدة (الحضور والشباك النظيفة والأهداف المستقبلة لكل مباراة)
       بدل تفصيل واحد على المجموع لا يطابق النقاط */
    let ex;
    if(r && r.fx > 1){
      const per=[]; st.fixtures.forEach(f=>{ if(f.gw!==gw || !f.stats) return; for(const c in f.stats){ const x=f.stats[c] && f.stats[c][pid]; if(x && x.pts!=null) per.push(x); } });
      const parts=per.map((x,i)=>{ const e=explainPoints(st, pX, x); e.rows.forEach(rw=>{ rw.label=rw.label+' (المباراة '+(i+1)+')'; }); return e; });
      ex={ rows: [].concat(...parts.map(e=>e.rows)), total: parts.reduce((s,e)=>s+e.total,0), played: parts.some(e=>e.played) };
    } else ex = explainPoints(st, pX, r);
    const total = r ? (r.pts||0) + (ovPos && ovPos!==p.pos ? TEAM.posDelta(st, r, p.pos, ovPos) : 0) : 0;
    if(played && ex.total!==total) console.warn('points breakdown mismatch', pid, gw, ex.total, total);
    const side=id=>`<span class="tm ${id===p.club?'me':''}">${UI.crest(id)}<b>${DB.club(id).short}</b></span>`;
    const match = !fx
      ? `<div class="bd-match"><span class="muted">لا مباراة لناديه في هذه الجولة</span></div>`
      : fxs.map(fx=>`<div class="bd-match">${side(fx.h)}${(fx.status==='F'||fx.status==='L') ? `<span class="sc"><i>${fx.hs}</i><i>-</i><i>${fx.as}</i></span>` : `<span class="sc tm">${fx.status==='P'? 'مؤجلة' : UI.fmtDateShort(fx.date)}</span>`}${side(fx.a)}</div>`).join('');
    let body='', tot='';
    if(!fx) body=`<tr><td colspan="3" class="muted">لا مباراة — لا نقاط في هذه الجولة</td></tr>`;
    else if(!done && !played) body=`<tr><td colspan="3" class="muted">${fx.status==='L' ? 'المباراة جارية' : 'لم تُلعب المباراة بعد'} — النقاط تظهر بعد تسجيل المباراة</td></tr>`;
    else if(!played) body=`<tr><td>لم يشارك في المباراة</td><td>—</td><td>0</td></tr>`;
    else body=ex.rows.map(x=>`<tr><td>${x.label}</td><td>${x.val}</td><td class="${x.pts<0?'neg':''}">${x.pts}</td></tr>`).join('');
    if(fx && (done || played)){
      tot=`<tr class="tot"><td>المجموع</td><td></td><td>${total}</td></tr>`
        + (mult>1 ? `<tr class="tot cap"><td>الكابتن ×${mult}</td><td></td><td>${total*mult}</td></tr>` : '');
    }
    const notes=[];
    if(sub==='in') notes.push('دخل من الدكة تلقائياً مكان لاعب أساسي لم يشارك.');
    if(sub==='out') notes.push('لم يشارك، فدخل بديله من الدكة تلقائياً.');
    if(mult===0) notes.push('على الدكة — نقاطه لا تُضاف إلى مجموعك (إلا مع كرت الدكة القوية).');
    UI.sheet(`
      <div class="ps-head ps-head-photo" style="background:linear-gradient(135deg,${c.color} 0%,${c.dark} 100%)">
        <div class="ps-kit">${UI.playerPhoto(p)? `<img class="ps-photo ps-cut" src="${esc(UI.playerPhoto(p))}" alt="">` : UI.kitImg(p.club, p.pos==='G', 84)}</div>
        <div style="flex:1">
          <div class="ps-pos">${POS_FULL[p.pos]}</div>
          <div class="ps-name">${esc(p.name)}</div>
          <div class="ps-club">${c.name}${p.shirt?` · #${p.shirt}`:''}</div>
        </div>
        ${UI.crest(p.club,'lg')}
      </div>
      <div class="bd-gw">الجولة ${gw}${fx && fx.date ? ' · '+UI.fmtDate(fx.date) : ''}</div>
      ${match}
      <div class="bd-card">
        <h4>تفصيل النقاط</h4>
        <table class="bd-tbl"><tr><th>البند</th><th>العدد</th><th>النقاط</th></tr>${body}${tot}</table>
      </div>
      ${notes.length ? `<div class="bd-note">${notes.join(' ')}</div>` : ''}
      <div class="ps-actions"><button class="btn ghost" onclick="UI.closeSheet();VIEWS.openPlayer('${pid}')">الملف الكامل</button></div>`);
  },
});
