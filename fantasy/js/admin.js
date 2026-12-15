/* لوحة الإدارة */
'use strict';

const ADMIN = {
  view(){
    if(!ADMINAUTH.active()) return ADMINAUTH.loginView();
    const sec=VIEWS.ui.adminSec;
    const menu=[['gws','الجولات والاحتساب'],['results','النتائج والإحصاءات'],['scoring','نظام النقاط'],
      ['rules','قواعد اللعبة'],['players','اللاعبون'],['clubs','الأندية'],['coaches','المدربون'],
      ['users','المستخدمون'],['admins','المديرون'],['feedback','الاقتراحات'],['push','الإشعارات'],['cloud','السحابة'],['data','البيانات']];
    return `<h2 style="margin-bottom:12px">لوحة الإدارة</h2>
    <div class="admin-grid">
      <div class="admin-menu">${menu.map(([id,l])=>`<button class="${sec===id?'active':''}" onclick="VIEWS.ui.adminSec='${id}';APP.render()">${l}</button>`).join('')}</div>
      <div>${this.missingBonusAlert()}${this['sec_'+sec]()}</div>
    </div>`;
  },
  /* تنبيه دائم أعلى لوحة الإدارة (منصور 2026-11-07: «مابي ولا غلطه تتكرر»): مباراة لُعبت من الجولة 4 بلا 3 بونص،
     أو مباراة انتهت في الموقع وما زالت غير معتمدة — بزر يفتح نموذجها مباشرة */
  missingBonusAlert(){
    try{
      const st=DB.state, gw=st.currentGW;
      const bad=(st.fixtures||[]).filter(f=>f.gw>=4 && f.gw<=gw && f.status==='F' && f.hs!=null && ((f.bonus||[]).filter(b=>b&&b.name).length<3));
      if(!bad.length) return '';
      const nm=c=>{ try{ return DB.club(c).short; }catch(e){ return c; } };
      return `<div class="card" style="border:2px solid #F0605A;background:rgba(240,96,90,.10)"><h3 style="color:#F0605A">مباريات انتهت بلا بونص (${bad.length})</h3>
        <div class="tiny" style="margin-bottom:8px">نقاط البونص لا تصل للمشتركين حتى تُدخل وتُنشر الجولة.</div>
        ${bad.map(f=>`<div class="row spread" style="padding:6px 0"><span>ج${f.gw} · ${nm(f.h)} ${f.hs}-${f.as} ${nm(f.a)}</span>
          <button class="btn sm" onclick="VIEWS.ui.adminSec='results';VIEWS.ui.adminGw=${f.gw};VIEWS.ui.editFx='${f.id}';APP.render()">إدخال البونص</button></div>`).join('')}</div>`;
    }catch(e){ return ''; }
  },

  sec_admins(){ return ADMINAUTH.section(); },

  /* ---------- الإشعارات ----------
     يصل كل من فعّل الإشعارات: الموقع، وتطبيق أندرويد. الإرسال يمرّ
     بدالة Netlify تتحقّق من هويتك على الخادم — فلا يكفي أن تكون
     الشاشة أمامك. */
  sec_push(){
    return `<div class="card"><h3>إرسال إشعار</h3>
      <div class="tiny" style="margin-bottom:12px;color:var(--text3)">
        يصل فوراً لكل من فعّل الإشعارات، والتطبيق مغلق.
        اكتب بوضوح — لا يمكن سحب إشعار بعد إرساله.</div>
      <div class="field"><label>العنوان <span class="tiny">(80 حرفاً)</span></label>
        <input id="pn_title" maxlength="80" placeholder="⚽ الكويت 1-0 القادسية"></div>
      <div class="field"><label>النص <span class="tiny">(240 حرفاً)</span></label>
        <input id="pn_body" maxlength="240" placeholder="هدف في الدقيقة 23"></div>
      <div class="field"><label>الوجهة عند الضغط</label>
        <select id="pn_url">
          <optgroup label="الموقع">
          <option value="/">الصفحة الرئيسية</option>
          <option value="/#go/matches">المباريات</option>
          <option value="/#go/table">الترتيب</option>
          <option value="/#go/cups">الكؤوس</option>
          <option value="/#go/players">إحصائيات اللاعبين</option>
          <option value="/#go/teams">إحصائيات الفرق</option>
          <option value="/#go/refs">إحصائيات الحكام</option>
          <option value="/#go/videos">تحليل الفيديو</option>
          <option value="/#go/news">الأخبار</option>
          <option value="/#go/predict">التوقعات</option>
          <option value="/#go/fans">تشكيلة الجمهور</option>
          <option value="/#go/clubs">الأندية</option>
          </optgroup>
          <optgroup label="الفانتسي">
          <option value="/fantasy/">الفانتسي</option>
          <option value="/fantasy/#players">لاعبو الفانتسي</option>
          </optgroup>
        </select></div>
      <button class="btn" onclick="ADMIN.pushSend(event)">إرسال للجميع</button>
      <div class="tiny" style="margin-top:12px;color:var(--text3)">
        قوالب جاهزة: <a href="#" onclick="ADMIN.pushFill('⚽ هدف!','');return false">هدف</a> ·
        <a href="#" onclick="ADMIN.pushFill('⏰ الجولة تُغلق بعد ساعتين','راجع تشكيلتك وانتقالاتك');return false">إغلاق الجولة</a> ·
        <a href="#" onclick="ADMIN.pushFill('📊 النقاط اعتُمدت','شوف نقاطك وترتيبك في الجولة');return false">اعتماد النقاط</a>
      </div>
    </div>`;
  },

  pushFill(t,b){ const a=document.getElementById('pn_title'), c=document.getElementById('pn_body');
    if(a) a.value=t; if(c) c.value=b; if(a) a.focus(); },

  async pushSend(ev){
    const btn = ev && ev.target;
    const title = gv('pn_title'), body = gv('pn_body');
    const sel = document.getElementById('pn_url');
    if(!title){ UI.toast('اكتب العنوان', true); return; }
    if(!confirm(`سيصل هذا الإشعار لكل المشتركين فوراً ولا يمكن سحبه:\n\n${title}\n${body}`)) return;
    VIEWS._busy(btn, true, 'جارٍ الإرسال…');
    try{
      if(!CLOUD.user) throw new Error('سجّل الدخول بحساب الموقع أولاً');
      const idt = await CLOUD.user.getIdToken();
      const r = await fetch('/.netlify/functions/push-send', {
        method:'POST',
        headers:{'Content-Type':'application/json', Authorization:'Bearer '+idt},
        body: JSON.stringify({ title, body, url: sel? sel.value : '/' })
      });
      const j = await r.json().catch(()=>({ok:false, err:'ردّ غير مفهوم من الخادم'}));
      if(j.ok){ UI.toast('أُرسل الإشعار'); this.pushFill('',''); }
      else UI.toast(j.err || 'تعذّر الإرسال', true);
    }catch(e){ UI.toast(String(e.message||e), true); }
    VIEWS._busy(btn, false);
  },

  /* ---------- السحابة ---------- */
  sec_cloud(){
    setTimeout(()=>this.cloudAsync(),0);          // بعد الرسم: عدد المشتركين وحالة القفل
    const up = typeof CLOUD!=='undefined' && CLOUD.ready;
    const u  = up && CLOUD.user;
    const st = APP.cloudState;
    const stateAr = {ready:'متصل — حالة اللعبة منشورة', nogame:'متصل — لم تُنشر اللعبة بعد',
                     offline:'غير متصل', init:'جارٍ الاتصال…'}[st] || st;
    return `<div class="card"><h3>السحابة والمشتركون</h3>
      <div class="tiny" style="margin-bottom:12px">حالة اللعبة تُنشر مرة واحدة من هنا فتصل كل المشتركين تلقائياً.
      بلا نشر تبقى نتائجك على جهازك ولا تُحتسب نقاط أحد.</div>
      <table class="tbl">
        <tr><td>الاتصال</td><td><span class="pill ${st==='ready'?'green':(st==='offline'?'':'gold')}">${stateAr}</span></td></tr>
        <tr><td>حساب المدير</td><td style="direction:ltr;text-align:right">${u? esc(u.email) : '—'}</td></tr>
        <tr><td>صلاحية النشر</td><td>${up&&CLOUD.admin? '<span class="pill green">متاحة</span>' : '<span class="pill">غير متاحة</span>'}</td></tr>
        <tr><td>عدد المشتركين</td><td id="mgrCount">جارٍ العدّ…</td></tr>
        <tr><td>نسبة التملّك</td><td>${DB.state.ownUpdated
          ? 'من '+(DB.state.managerCount||0)+' فريقاً — حُدّثت '+new Date(DB.state.ownUpdated).toLocaleString('ar-KW',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
          : (DB.state.managerCount? 'من '+DB.state.managerCount+' فريقاً (آخر احتساب)' : 'لم تُنشر بعد')}</td></tr>
        <tr><td>قفل التشكيلات على الخادم</td><td id="lockState">—</td></tr>
      </table>
      <div class="tiny" style="margin-top:8px">القفل يُنشر مع اللعبة. قبل أول نشر يرفض الخادم كل التشكيلات —
      وهذا مقصود: لا أحد يلعب قبل أن تعتمد الجولة.</div>
      <div style="height:12px"></div>
      ${!u? `<div class="tiny" style="margin-bottom:10px">سجّل دخول حساب المدير في السحابة (نفس حساب الموقع الرئيسي) لتتمكن من النشر:</div>
        <div class="field"><label>البريد</label><input id="cl_email" type="email" style="direction:ltr"></div>
        <div class="field"><label>كلمة المرور</label><input id="cl_pass" type="password" style="direction:ltr"></div>
        <button class="btn" onclick="ADMIN.cloudLogin()">دخول السحابة</button>`
      : `<div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn" onclick="ADMIN.doPublish()">نشر حالة اللعبة للمشتركين</button>
          <button class="btn sec" onclick="ADMIN.refreshOwnership()">تحديث نسبة التملّك الآن</button>
          <button class="btn sec" onclick="ADMIN.repairAllAsk()">إصلاح الفرق وإرجاع كل الكروت للجميع</button>
          <button class="btn sec" onclick="ADMIN.cloudLogout()">خروج من السحابة</button>
        </div>`}
    </div>
    `;
  },

  /* إصلاح كل الفرق (لاعب مكرر) وإرجاع كل الكروت لكل المشتركين */
  repairAllAsk(){
    UI.modal(`<h3>إصلاح الفرق وإرجاع الكروت</h3>
      <p class="muted" style="line-height:1.8">لكل مشترك على الخادم: يُزال أي لاعب مكرر وتُصلَح التشكيلة، وتُصفَّر الكروت المستخدمة فتعود
      كلها متاحة (الكرت المفعّل لهذه الجولة يبقى مفعّلاً ويقدر صاحبه يلغيه). لا تتأثر النقاط ولا السجل.</p>
      <div class="row" style="gap:8px"><button class="btn" onclick="UI.closeModal();ADMIN.repairAll(true)">نفّذ للجميع</button>
      <button class="btn sec" onclick="UI.closeModal();ADMIN.repairAll(false)">إصلاح الفرق فقط</button>
      <button class="btn sec" onclick="UI.closeModal()">تراجع</button></div>`);
  },
  async repairAll(resetChips){
    if(typeof CLOUD==='undefined' || !CLOUD.ready){ UI.toast('السحابة غير متاحة', true); return; }
    if(!CLOUD.admin){ UI.toast('سجّل دخول المدير في السحابة أولاً', true); return; }
    UI.toast('جارٍ فحص فرق المشتركين…');
    const r=await CLOUD.repairAll(DB.state, {resetChips});
    if(r.ok){ DB.save(); UI.toast(`فُحص ${r.total} مشتركاً — أُصلح ${r.fixed} فريقاً${resetChips?` وأُرجعت الكروت لـ${r.chips} مشتركاً`:''}`); APP.render(); }
    else UI.toast(r.err, true);
  },

  /* التملّك من فرق المشتركين الفعليين الآن — يُنشر وحده فيصل الجميع */
  async refreshOwnership(){
    if(typeof CLOUD==='undefined' || !CLOUD.ready){ UI.toast('السحابة غير متاحة', true); return; }
    if(!CLOUD.admin){ UI.toast('سجّل دخول المدير في السحابة أولاً', true); return; }
    UI.toast('جارٍ حساب التملّك من فرق المشتركين…');
    const r=await CLOUD.publishOwnership(DB.state);
    if(r.ok){ DB.save(); UI.toast(`حُدّثت نسبة التملّك من ${r.count} فريقاً (من أصل ${r.total} مشتركاً) ونُشرت للجميع`); APP.render(); }
    else UI.toast(r.err, true);
  },

  async cloudLogin(){
    const r=await CLOUD.login(gv('cl_email'), gv('cl_pass'));
    UI.toast(r.ok? 'تم الدخول للسحابة' : r.err, !r.ok);
    APP.render();
  },
  async cloudLogout(){ await CLOUD.logout(); UI.toast('خرجت من السحابة'); APP.render(); },

  /* ---------- الجولات ---------- */
  cloudAsync(){ (async()=>{ if(typeof CLOUD!=='undefined' && CLOUD.ready){
      const n=await CLOUD.managerCount(); const el=document.getElementById('mgrCount');
      if(el){ const wt=+DB.state.managerCount||0;
        el.textContent = n==null? 'تعذّرت القراءة' : (wt? `${n} مسجّلاً · ${wt} كوّنوا فريقاً · ${Math.max(0,n-wt)} بلا فريق` : n+' مسجّلاً'); }
      const lk=await CLOUD.readLock(); const le=document.getElementById('lockState');
      if(le){
        if(!lk) le.innerHTML='<span class="pill gold">لم يُنشر — التشكيلات مرفوضة</span>';
        else{
          const d=new Date(lk.deadlineISO || (lk.deadline&&lk.deadline.seconds*1000));
          const open = lk.open && Date.now() < d.getTime();
          le.innerHTML = '<span class="pill '+(open?'green':'')+'">الجولة '+lk.gw+' — '
            + (open? 'مفتوحة حتى ' : 'مقفلة منذ ')
            + d.toLocaleString('ar-KW',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</span>';
        }
      }
    }})(); },

  sec_gws(){
    const st=DB.state;
    const cur=st.fixtures.filter(f=>f.gw===st.currentGW);
    const pending=cur.filter(f=>f.status!=='P' && (f.status!=='F' || f.over===false)).length;
    const noFx=!cur.length;
    const toLocal=iso=>{ if(!iso) return ''; const d=new Date(iso); const p=n=>String(n).padStart(2,'0');
      return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
    return `<div class="card"><h3 class="row spread" style="flex-wrap:wrap;gap:8px">إدارة الجولات
        <button class="btn sm" onclick="MFSYNC.adminSyncFixtures()">${UI.icon('swap',14)} سحب الجدول من موقع mfsoccer</button></h3>
      <div class="tiny" style="margin-bottom:10px">الجدول يُسحب من mfsoccer فقط: الجولة التي لم ينشر الموقع مبارياتها تبقى فارغة وبلا موعد إغلاق. موعد الإغلاق = انطلاق أول مباراة في الجولة. بعد الموعد تصير الجولة «مباشرة»: النقاط تظهر للمشتركين مع كل مباراة تُسجَّل على الموقع (ترتيب ومتوسط مباشران). الزر أدناه يُفعَّل فقط بعد اكتمال كل نتائج الجولة: يعتمد النقاط رسمياً على الخادم ويفتح الجولة التالية.</div>
      <div id="gwRunBox" class="tiny" style="margin-bottom:10px">${this.gwRunHTML()}</div>
      <div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center">
        <button class="btn danger" ${(pending||noFx)?'disabled':''} onclick="ADMIN.finalizeConfirm()">اعتماد وإغلاق الجولة ${st.currentGW}</button>
        <span class="pill ${(pending||noFx)?'gold':'green'}">${noFx? 'لم يصدر جدول الجولة بعد' : pending? `ناقص ${pending} نتيجة` : 'كل النتائج مدخلة — جاهزة للإغلاق'}</span>
      </div>
      <div class="scroll-x"><table class="tbl"><tr><th>جولة</th><th>الحالة</th><th>مباريات</th><th>الموعد النهائي (بتوقيت جهازك)</th><th>متوسط</th><th></th></tr>
      ${st.gws.map(g=>{ const n=st.fixtures.filter(f=>f.gw===g.n).length; return `<tr><td class="num">ج${g.n}</td>
        <td>${g.status==='finished'?'<span class="pill green">منتهية</span>':g.status==='live'?'<span class="pill red">مباشر</span>':g.status==='next'?'<span class="pill gold">الحالية</span>':'<span class="pill">قادمة</span>'}</td>
        <td class="num">${n||'<span class="pill">بلا جدول</span>'}</td>
        <td><input type="datetime-local" value="${toLocal(g.deadline)}" style="width:200px" onchange="ADMIN.setDeadline(${g.n},this.value)" ${g.status==='finished'?'disabled':''}>
            ${g.deadlineManual? `<span class="pill gold" title="موعد يدوي">يدوي</span> <button class="btn sm sec" onclick="ADMIN.autoDeadline(${g.n})">تلقائي</button>` : ''}</td>
        <td>${g.avg??'—'}</td><td>${g.n < (st.rules.scoringFromGW||1) ? '<span class="tiny">قبل بداية الاحتساب</span>' : (g.status==='finished'? `<button class="btn sm sec" onclick="ADMIN.refinalizeConfirm(${g.n})">إعادة احتساب</button>`:'')}</td></tr>`; }).join('')}</table></div>
    </div>`;
  },
  /* إعادة احتساب جولة محتسبة (بعد تصحيح نتيجة أو إعادة سحبها): نفس اختيارات كل مشترك، نقاط جديدة */
  async refinalize(gw){
    const st=DB.state;
    if(gw < (st.rules.scoringFromGW||1)){ UI.closeModal(); UI.toast(`الاحتساب يبدأ من الجولة ${st.rules.scoringFromGW} — الجولة ${gw} لا تُحتسب`, true); return; }
    if(typeof CLOUD==='undefined' || !CLOUD.admin){ UI.toast('سجّل دخول المدير في السحابة أولاً', true); return; }
    UI.closeModal();
    UI.toast(`جارٍ إعادة احتساب الجولة ${gw} للمشتركين…`);
    const all=await CLOUD.finalizeForAll(st, gw, (team,g)=>TEAM.gwPoints(team,g,st), {recompute:true});
    if(!all.ok){ UI.toast(all.err, true); return; }
    const g=DB.gw(gw); if(g){ g.avg=all.avg; g.high=all.high; }
    st.own=all.own; st.managerCount=all.count; if(all.board) st.board=all.board;
    DB.save();
    const pub=await CLOUD.publishGame(st);
    UI.toast(pub.ok? `أُعيد احتساب الجولة ${gw} لـ${all.ranked} مشتركاً (متوسط ${all.avg??'—'} · الأعلى ${all.high??'—'}) ونُشرت` : 'أُعيد الاحتساب لكن تعذّر النشر: '+pub.err, !pub.ok);
    APP.render();
  },
  refinalizeConfirm(gw){
    UI.modal(`<h3>إعادة احتساب الجولة ${gw}</h3><p class="muted">تُعاد نقاط كل مشترك من الإحصاءات الحالية بنفس تشكيلته المحتسبة (لا تتغيّر الانتقالات ولا الكروت)، ويُحدَّث الترتيب والمتوسط. استعملها بعد تصحيح نتيجة أو إعادة سحب الجولة.</p>
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn danger" onclick="ADMIN.refinalize(${gw})">إعادة الاحتساب</button>
      <button class="btn sec" onclick="UI.closeModal()">إلغاء</button></div>`);
  },
  setDeadline(n,v){
    const g=DB.gw(n);
    if(!v){ g.deadline=null; g.deadlineManual=false; GWADMIN.refreshDeadlines(); DB.save(); APP.render(); return; }
    g.deadline=new Date(v).toISOString(); g.deadlineManual=true; DB.save(); UI.toast('عُدّل موعد الجولة '+n+' يدوياً — انشر اللعبة ليصل للمشتركين'); APP.render();
  },
  autoDeadline(n){ const g=DB.gw(n); g.deadlineManual=false; GWADMIN.refreshDeadlines(); DB.save(); UI.toast('رجع موعد الجولة '+n+' تلقائياً من الجدول'); APP.render(); },
  finalizeConfirm(){
    const gw=DB.state.currentGW;
    UI.modal(`<h3>احتساب الجولة ${gw}</h3><p class="muted">سيتم احتساب نقاط كل الفرق من النتائج الحقيقية المدخلة، وتحديث الترتيب والأسعار، وفتح الجولة ${gw+1}. لا يمكن التراجع.</p>
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn danger" onclick="ADMIN.doFinalize()">احتساب وإغلاق</button>
      <button class="btn sec" onclick="UI.closeModal()">إلغاء</button></div>`);
  },
  /* احتساب الجولة تلقائياً (منصور 2026-10-11: «بعد نهاية آخر مباراة بالجولة تفتح التالية»):
     أي جهاز مدير مفتوح يحتسب الجولة الجارية متى انتهت كل مبارياتها وأُدخل بونصها كاملاً، أو بعد 18 ساعة من آخر انطلاق
     إن لم يُدخل البونص. مهلة 3 ساعات بعد آخر انطلاق لتصحيحات المحرّرين. قفل 15 دقيقة على الجهاز حتى لا يتكرر. */
  AUTO_FIN_KEY:'kwf_autofin', _autoFinBusy:false,
  autoFinalizeReady(st){
    st=st||DB.state; const gw=st.currentGW;
    if(!(gw>=(st.rules.scoringFromGW||1))) return {ok:false, why:'before scoring'};
    const g=DB.gw(gw); if(!g || g.status==='finished') return {ok:false, why:'finished'};
    const played=st.fixtures.filter(f=>f.gw===gw && f.status!=='P');
    if(!played.length) return {ok:false, why:'no fixtures'};
    if(played.some(f=>f.status!=='F' || f.over===false)) return {ok:false, why:'matches left'};
    const last=Math.max(...played.map(f=>Date.parse(f.date)).filter(n=>!isNaN(n)));
    const now=Date.now();
    if(!isFinite(last)) return {ok:false, why:'too soon'};
    /* البونص مُدخل لكل المباريات = النتائج راجعها المدير: الاحتساب فوراً (منصور 2026-10-28: الجولة بقيت مغلقة ساعات بعد آخر مباراة).
       بلا بونص: ننتظر 3 ساعات بعد آخر انطلاقة ثم حتى 18 ساعة للبونص كما كان */
    const bonus=played.every(f=>(f.bonus||[]).length>=3);
    if(bonus) return {ok:true, gw};
    if(now < last + 3*3600e3) return {ok:false, why:'too soon'};
    if(now < last + 18*3600e3) return {ok:false, why:'waiting bonus'};
    return {ok:true, gw};
  },
  /* مزامنة تلقائية للجولة على الخادم (منصور 2026-11-07: «كل جوله قاعده تصير مشاكل… سو كل شي»): أي جهاز مدير مفتوح يسحب
     النتائج من الموقع ويقارنها بنسخة الخادم rounds/<gw>؛ مباراة انتهت (أو نتيجتها/بونصها مختلف) ← نشر الجولة فوراً.
     كانت نتائج الجمعة لا تصل الخادم إلا حين ينشر أحد يدوياً. قفل 4 دقائق بين الأجهزة */
  AUTO_SYNC_KEY:'kwf_autosync_at',
  async autoSync(){
    const st=DB.state;
    if(typeof CLOUD==='undefined' || !CLOUD.admin || !st.fromCloud || this._autoSyncBusy) return;
    try{ const l=+localStorage.getItem(this.AUTO_SYNC_KEY)||0; if(Date.now()-l < 4*60e3) return; }catch(e){}
    this._autoSyncBusy=true;
    try{
      if(typeof MFSYNC!=='undefined') await MFSYNC.autoFixtures(true);
      const gws=[...new Set((st.fixtures||[]).filter(f=>f.status==='F' && f.hs!=null).map(f=>f.gw))].filter(g=>g>=st.currentGW-1 && g<=st.currentGW);
      for(const gw of gws){
        const s=await CLOUD.round(gw).get({source:'server'}).catch(()=>null);
        const srv=((s && s.exists && s.data().fixtures)||[]);
        /* مفاتيح مرتّبة: Firestore يعيد الخرائط بترتيب مختلف عن الجهاز — وإلا ظهر «اختلاف» دائم ونُشرت الجولة كل 4 دقائق */
        const canon=x=>JSON.stringify(x,(k,v)=>v && typeof v==='object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o,kk)=>(o[kk]=v[kk],o),{}) : v);
        /* تدقيق 2026-11-09 (C6): أي تغيّر في الأهداف/البطاقات/الجزاءات/التبديلات/التشكيلة يُنشر أيضاً — كانت النتيجة والبونص وحدهما */
        const sig=f=>[f.hs,f.as,!!f.over,(f.bonus||[]).filter(b=>b&&b.name).map(b=>b.name+b.pts).join('|'),
          canon([f.goals||[],f.cards||[],f.pens||[],f.subs||[],f.lineups||null])].join('/');
        const diff=st.fixtures.filter(f=>f.gw===gw && f.status==='F' && f.hs!=null).some(f=>{ const o=srv.find(x=>x.id===f.id); return !o || sig(o)!==sig(f); });
        if(diff){ try{ localStorage.setItem(this.AUTO_SYNC_KEY, String(Date.now())); }catch(e){}
          const r=await CLOUD.publishRound(st, gw); console.log('autoSync gw', gw, r); }
      }
      /* مواعيد المباريات (منصور 2026-11-21: «الجوله التاسعه مؤجله واحنا عدلنا ليش جذي صار»): تعديل الموعد في الموقع يصل الجهاز عبر
         MFSYNC لكنه لم يكن يُنشر (المقارنة أعلاه للنتائج فقط) فبقي الخادم على المواعيد القديمة: موعد إغلاق خاطئ وتنبيه «لم تصل النتيجة».
         توقيع مواعيد كل جولة قادمة يُحفظ محلياً؛ إن تغيّر تُقرأ نسخة الخادم مرة واحدة وتُنشر الجولة إن اختلفت (ومعها مواعيد الإغلاق والقفل) */
      try{
        const K='kwf_dates_sig'; let seen={}; try{ seen=JSON.parse(localStorage.getItem(K)||'{}')||{}; }catch(e){}
        const total=(st.rules && st.rules.totalGWs)||22, dsigOf=L=>L.map(f=>f.id+'@'+(f.date||'')).sort().join(';'); let ch=false;
        for(let gw=st.currentGW; gw<=total; gw++){
          const g=DB.gw(gw); if(!g || g.status==='finished') continue;
          const loc=st.fixtures.filter(f=>f.gw===gw); if(!loc.length) continue;
          const dsig=dsigOf(loc); if(seen[gw]===dsig) continue;
          const s=await CLOUD.round(gw).get({source:'server'}).catch(()=>null); if(!s) continue;
          if(dsigOf((s.exists && s.data().fixtures)||[])!==dsig){ const r=await CLOUD.publishRound(st, gw); console.log('autoSync dates gw', gw, r); if(!r.ok) continue; }
          seen[gw]=dsig; ch=true;
        }
        if(ch) try{ localStorage.setItem(K, JSON.stringify(seen)); }catch(e){}
      }catch(e){ console.warn('autoSync dates', e); }
    }catch(e){ console.warn('autoSync', e); }
    finally{ this._autoSyncBusy=false; }
  },
  /* حالة الاحتساب التلقائي على الخادم (meta/gwrun) — للمتابعة فقط */
  gwRunHTML(){
    const d=this._gwRun;
    if(this._gwRunAt===undefined || Date.now()-this._gwRunAt > 60e3){
      this._gwRunAt=Date.now();
      try{ const M=id=>CLOUD.root().collection('meta').doc(id).get();
        Promise.all([M('gwrun'), M('gwbeat'), M('xialert'), M('gwpush'), M('bkstat')]).then(([s,b,x,p,k])=>{
        this._gwRun=s.exists ? s.data() : null; this._gwBeat=b.exists ? b.data() : null;
        this._gwX={ xi:x.exists? x.data():null, push:p.exists? p.data():null, bk:k.exists? k.data():null };
        const el=document.getElementById('gwRunBox'); if(el) el.innerHTML=this.gwRunHTML(); }).catch(()=>{}); }catch(e){}
    }
    const bt=this._gwBeat, beat = bt && bt.at ? (()=>{ const m=Math.round((Date.now()-Date.parse(bt.at))/60000);
      return ` · <span class="pill ${m<=15?'green':'red'}">آخر فحص للخادم قبل ${m} دقيقة</span>`; })() : '';
    if(!d) return '<b>الاحتساب التلقائي على الخادم:</b> يعمل كل 5 دقائق — يحتسب الجولة بعد اكتمال مبارياتها وبونصها ويفتح التالية'+beat+this.gwAutoLines();
    const st={done:'اكتمل', scoring:'جارٍ'}[d.state]||d.state||'';
    const t=d.updated ? new Date(d.updated).toLocaleString('ar-KW',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'numeric'}) : '';
    return `<b>الاحتساب التلقائي على الخادم:</b> الجولة ${d.gw} — ${st}${d.state==='done'&&d.avg!=null?` (متوسط ${d.avg}، أعلى ${d.high})`:''}${d.state==='scoring'&&d.remaining?` — بقي ${d.remaining}`:''} · آخر تحديث ${t}${beat}`
      + ((d.log||[]).length ? `<div style="opacity:.75;margin-top:4px">${(d.log||[]).slice(-3).map(x=>esc(String(x))).join('<br>')}</div>` : '') + this.gwAutoLines();
  },
  /* بقية الأتمتة على الخادم في سطر لكل منها (منصور 2026-11-09): الترتيب المباشر، تنبيه التشكيلة، نتيجة الجولة، النسخة الاحتياطية */
  gwAutoLines(){
    const X=this._gwX||{}, cur=DB.state.currentGW; let lv=null;
    try{ lv=JSON.parse((this._gwBeat||{}).result||'{}').live||null; }catch(e){}
    const hm=t=>t? new Date(t).toLocaleString('ar-KW',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'numeric'}) : '';
    const L=[];
    L.push('الترتيب المباشر: '+(!lv ? '—' : lv.error ? `<span class="pill red">خطأ</span> ${esc(lv.error)}` : lv.idle==='before deadline' ? 'يبدأ بعد إغلاق الجولة'
      : lv.idle==='not live' ? 'لا جولة جارية' : (lv.n ? `${lv.n} مشتركاً · متوسط ${lv.avg} · أعلى ${lv.high}${lv.at? ' · '+hm(lv.at):''}` : esc(JSON.stringify(lv)))));
    const xi=X.xi; L.push('تنبيه التشكيلة قبل الإغلاق بساعة: '+(xi && +xi.gw===cur ? `أُرسل للجولة ${xi.gw} — ${xi.users??'…'} مشتركاً، ${xi.sent??'…'} جهازاً` : 'لم يحن بعد'));
    const p=X.push; L.push('نتيجة الجولة للمشتركين: '+(p ? `الجولة ${p.gw} — ${p.sent??'…'} جهازاً` : 'بعد احتساب الجولة 9'));
    const k=X.bk; const kOld=k && Date.now()-Date.parse(k.at) > 30*3600e3;
    L.push('النسخة الاحتياطية: '+(k ? `<span class="pill ${kOld?'red':'green'}">${k.day}</span> ${(k.counts||{}).managers||0} مشتركاً · ${k.kb} KB · ${k.days||1} يوماً محفوظة` : 'أول نسخة خلال ساعة'));
    return `<div style="margin-top:6px;line-height:1.7">${L.join('<br>')}</div>`;
  },
  async autoFinalize(){
    const st=DB.state;
    if(typeof CLOUD==='undefined' || !CLOUD.admin || !st.fromCloud || this._autoFinBusy) return;
    const r=this.autoFinalizeReady(st); if(!r.ok) return;
    /* الخادم يحتسب الجولة (fantasy-gw-cron، تدقيق 2026-11-09): هذا الجهاز احتياط فقط — لا يبدأ إلا إن لم يتقدّم الخادم
       خلال 20 دقيقة من جاهزية الجولة (لا تشغيلان معاً، ولا احتساب يُقطع بإغلاق الصفحة) */
    try{
      const s=await CLOUD.root().collection('meta').doc('gwrun').get(), d=s.exists ? s.data() : null;
      if(d && d.gw===st.currentGW && (d.state==='done' || (d.updated && Date.now()-Date.parse(d.updated) < 20*60e3))) return;
      const k='kwf_ready_'+st.currentGW; let since=+localStorage.getItem(k)||0;
      if(!since){ since=Date.now(); localStorage.setItem(k, String(since)); }
      if(Date.now()-since < 20*60e3) return;
    }catch(e){ return; }
    try{ const l=+localStorage.getItem(this.AUTO_FIN_KEY)||0; if(Date.now()-l < 15*60e3) return; localStorage.setItem(this.AUTO_FIN_KEY, String(Date.now())); }catch(e){}
    this._autoFinBusy=true;
    /* إغلاق الصفحة أثناء الاحتساب يقطعه في منتصفه — تنبيه المتصفح قبل المغادرة */
    const warn=e=>{ e.preventDefault(); e.returnValue='جارٍ احتساب الجولة — انتظر حتى يكتمل'; return e.returnValue; };
    window.addEventListener('beforeunload', warn);
    try{ await this.doFinalize(true); } finally{ this._autoFinBusy=false; window.removeEventListener('beforeunload', warn); }
    /* نشر القفل قد يتعثّر على اتصال بطيء فتبقى الانتقالات مغلقة — إعادة محاولة بعد دقيقة (والخادم يصلحه كل 10 دقائق: fantasy-lock-cron) */
    setTimeout(()=>{ try{ CLOUD.syncLock(DB.state).catch(()=>{}); }catch(e){} }, 60000);
  },
  async doFinalize(auto){
    const st=DB.state, gw=st.currentGW;
    if(!auto) UI.closeModal();
    if(gw < (st.rules.scoringFromGW||1)){ UI.toast(`الاحتساب يبدأ من الجولة ${st.rules.scoringFromGW} — الجولة ${gw} لا تُحتسب`, true); return; }
    const fxs=st.fixtures.filter(f=>f.gw===gw);
    if(!fxs.length){ UI.toast(`الجولة ${gw} بلا جدول بعد — اسحب الجدول من mfsoccer أولاً`, true); return; }
    if(fxs.some(f=>f.status!=='P' && (f.status!=='F' || f.over===false))){ UI.toast('بقيت مباريات بلا نتيجة — اسحب الجولة من mfsoccer أولاً', true); return; }

    // ترتيب الجولة المرجعي لنقاط المدرب يُثبَّت قبل الاحتساب (تعديل لاحق لا يغيّره)
    if(typeof STANDINGS!=='undefined') STANDINGS.snapshot(st, gw);
    // 1) الخادم أولاً: نقاط كل مشترك من تشكيلته المقفلة + ترحيل فريقه + خلاصة التملّك والصفقات
    let agg=null;
    const cloudOn = typeof CLOUD!=='undefined' && CLOUD.admin;
    if(cloudOn){
      UI.toast('جارٍ احتساب نقاط المشتركين على الخادم…');
      const all = await CLOUD.finalizeForAll(st, gw, (team, g)=>TEAM.gwPoints(team, g, st));
      if(!all.ok){ UI.toast(all.err, true); return; }
      agg={avg:all.avg, high:all.high, own:all.own, count:all.count, transfers:all.transfers, ranked:all.ranked, board:all.board};
      /* احتساب سابق انقطع في منتصفه: الترتيب والمتوسط حُسبا على جزء فقط — إعادة احتساب الجولة للجميع بعد النشر */
      if(all.alreadyDone) this._needRefin=gw;
      if(all.skipped) UI.toast(`تنبيه: ${all.skipped} فريقاً فيه لاعب غير معروف على هذا الجهاز فلم يُحتسب — أعد تحميل الصفحة ثم «إعادة احتساب»`, true);
    } else if(typeof CLOUD!=='undefined' && CLOUD.ready){
      UI.toast('سجّل دخول المدير في السحابة أولاً — الاحتساب المحلي لا يصل للمشتركين', true); return;
    } else agg=GWADMIN.localAgg(st, gw);        // بلا سحابة: تجربة محلية

    // 2) هذا الجهاز: تثبيت الجولة والأسعار وفتح التالية
    const res=GWADMIN.finalize(gw, agg);
    if(!res.ok){ UI.toast(res.err, true); return; }

    // 3) النشر للجميع
    if(cloudOn){
      const pub = await CLOUD.publishGame(st);
      if(pub.ok) UI.toast(`نُشرت الجولة ${gw} واحتُسبت لـ${agg.ranked} مشتركاً (متوسط ${agg.avg??'—'} · الأعلى ${agg.high??'—'}) — تغيّر سعر ${res.changes} لاعباً`);
      else UI.toast('احتُسبت على الخادم لكن تعذّر النشر: '+pub.err+' — اضغط «نشر حالة اللعبة» من قسم السحابة', true);
    } else UI.toast(`احتُسبت الجولة ${gw} محلياً — تغيّر سعر ${res.changes} لاعباً`);
    if(this._needRefin===gw){ this._needRefin=null; await this.refinalize(gw); }
    if(auto) APP.render(); else APP.go('dashboard');
  },

  /* فريق قادم من مستند مشترك: نكمّل الحقول الناقصة حتى تعمل عليه دوال الاحتساب */
  cloudTeam(t){
    const st=DB.state;
    return Object.assign({ squad:[],xi:[],bench:[],cap:null,vice:null,bank:st.rules.budget,
      ft:st.rules.freeTransfers, usedChips:{}, activeChip:null, joinedGW:1,
      history:[], transfers:[], gwPicks:{}, pendingHits:0 }, t||{});
  },

  /* نشر يدوي لحالة اللعبة بلا احتساب */
  async doPublish(){
    if(typeof CLOUD==='undefined' || !CLOUD.ready){ UI.toast('السحابة غير متاحة', true); return; }
    if(!CLOUD.admin){ UI.toast('سجّل دخول المدير في السحابة أولاً', true); return; }
    if(!DB.state.fromCloud){ UI.toast('قائمة اللاعبين على هذا الجهاز ليست النسخة المنشورة (لم تُحمَّل من الخادم) — أعد تحميل الصفحة قبل النشر حتى لا تُطمس فرق المشتركين', true); return; }
    UI.toast('جارٍ النشر…');
    const r=await CLOUD.publishGame(DB.state);
    UI.toast(r.ok? `نُشرت اللعبة (${r.rounds} جولة) — وصلت لكل المشتركين` : r.err, !r.ok);
    APP.render();
  },

  /* ---------- النتائج ---------- */
  sec_results(){
    const st=DB.state;
    const gw=VIEWS.ui.adminGw||st.currentGW;
    const fx=st.fixtures.filter(f=>f.gw===gw);
    if(VIEWS.ui.editFx) return this.fxEditor(VIEWS.ui.editFx);
    return `<div class="card"><h3 class="row spread" style="flex-wrap:wrap;gap:8px">نتائج وإحصاءات المباريات
        <span class="row" style="gap:6px;flex-wrap:wrap">
        <button class="btn sm sec" onclick="MFSYNC.adminSyncFixtures()">${UI.icon('cal',14)} سحب الجدول كله</button>
        <button class="btn sm" onclick="MFSYNC.importRound(${gw})">${UI.icon('swap',14)} سحب نتائج الجولة ${gw} من mfsoccer</button></span></h3>
      ${!fx.length? `<div class="muted" style="margin:8px 0">لم ينشر الموقع جدول الجولة ${gw} بعد — تبقى فارغة حتى يصدر.</div>`:''}
      <div class="tiny" style="margin-bottom:8px">عدّل نتيجة أي مباراة وأهدافها ثم «حفظ وإعادة الاحتساب» — تُعاد إحصاءات اللاعبين ونقاطهم تلقائياً، ولو كانت الجولة محتسبة تُصحّح نقاط كل الفرق بأثر رجعي. ولمطابقة الجدول الرسمي: افتح أي مباراة وعدّل الفريقين والموعد وعلّم «لم تُلعب بعد».</div>
      <div class="tabs">${st.gws.slice(0,Math.max(3,st.currentGW)).map(g=>`<button class="${g.n===gw?'active':''}" onclick="VIEWS.ui.adminGw=${g.n};APP.render()">ج${g.n}</button>`).join('')}</div>
      ${fx.map(f=>`<div class="fx">
        <div class="team">${UI.crest(f.h)} ${DB.club(f.h).short}</div>
        <div class="score">${f.status==='P'?'مؤجلة':f.status!=='U'? f.hs+' - '+f.as:'—'}</div>
        <div class="team a">${UI.crest(f.a)} ${DB.club(f.a).short}</div>
        ${f.est?'<span class="pill gold">تقديرية</span>':''}
        <button class="btn sm sec" onclick="VIEWS.ui.editFx='${f.id}';APP.render()">تحرير</button>
      </div>`).join('')}
    </div>`;
  },
  fxEditor(fid){
    const st=DB.state;
    const f=st.fixtures.find(x=>x.id===fid);
    if(!f){ VIEWS.ui.editFx=null; return this.sec_results(); }   // المباراة أُزيلت بمزامنة الجدول
    const squads=this.fxPlayers(f);   /* C5: لاعبو أحداث المباراة ولو انتقلوا */
    const isSel=(sel,p)=> sel && typeof sel==='object' ? (sel.id ? sel.id===p.id : sel.name===p.name) : sel===p.name;   /* M3: بالمعرّف أولاً */
    const opts=sel=>squads.map(p=>`<option value="${p.id}" ${isSel(sel,p)?'selected':''}>${esc(p.name)} (${DB.club(p.club).short})</option>`).join('');
    const clubOpts=sel=>st.clubs.map(c=>`<option value="${c.id}" ${sel===c.id?'selected':''}>${c.name}</option>`).join('');
    return `<div class="card"><h3>تحرير: ${DB.club(f.h).name} × ${DB.club(f.a).name} — ج${f.gw}</h3>
      <div class="tiny" style="margin-bottom:8px">عدّل الفريقين والموعد ليطابقوا الجدول الرسمي للدوري — الجدولة الافتراضية تقديرية إلى أن تُعتمد الجولات الحقيقية.</div>
      <div class="row" style="gap:10px;margin-bottom:8px;flex-wrap:wrap">
        <div class="field" style="flex:1;min-width:140px"><label>صاحب الأرض</label><select id="fx_h">${clubOpts(f.h)}</select></div>
        <div class="field" style="flex:1;min-width:140px"><label>الضيف</label><select id="fx_a">${clubOpts(f.a)}</select></div>
        <div class="field" style="flex:1;min-width:180px"><label>الموعد</label><input id="fx_date" type="datetime-local" value="${(f.date||'').slice(0,16)}"></div>
      </div>
      <div class="row" style="gap:10px;margin-bottom:12px">
        <div class="field" style="flex:1"><label>أهداف صاحب الأرض</label><input id="fx_hs" type="number" min="0" value="${f.hs??0}"></div>
        <div class="field" style="flex:1"><label>أهداف الضيف</label><input id="fx_as" type="number" min="0" value="${f.as??0}"></div>
        <label class="pill" style="cursor:pointer;align-self:center"><input type="checkbox" id="fx_upcoming" ${f.status==='U'?'checked':''} style="width:auto"> لم تُلعب بعد</label>
      </div>
      <h3 style="font-size:.9rem">التشكيلة والمشاركة (من موقع النتائج)</h3>
      <div class="tiny" style="margin-bottom:6px">من موقع mfsoccer: أزرق = أساسي · أصفر = دخل بديلاً (الدقائق من تبديلات الموقع) · رمادي = لم يلعب. اضغط الاسم للتبديل يدوياً (بديل بلا تبديل مسجَّل يُحتسب 30 دقيقة). من سجّل أو أخذ كرتاً وهو غير مذكور بالتشكيلة يُحتسب أساسياً ويظهر في تقرير السحب.</div>
      ${[f.h,f.a].map(cid=>{ const rows=(f.stats||{})[cid]||{}; const list=st.players.filter(p=>p.club===cid&&p.status!=='u');
        const order={s:0,b:1,n:2};
        return `<div style="margin-bottom:8px"><b class="tiny">${DB.club(cid).name}</b>
        <span class="tiny" style="margin-inline-start:8px">أساسي ${list.filter(p=>((f.lineups||{})[cid]||{})[p.id]==='s').length} · دخل بديلاً ${list.filter(p=>((f.lineups||{})[cid]||{})[p.id]==='b').length}</span>
        <div class="lu-grid">${[...list].sort((a,b)=>(order[(((f.lineups||{})[cid]||{})[a.id])||'n']-order[(((f.lineups||{})[cid]||{})[b.id])||'n']) || (a.shirt-b.shirt)).map(p=>{
          const s=((f.lineups||{})[cid]||{})[p.id]||'n';
          const r=rows[p.id]; const mins=(r && r.min>0)? ` <small dir="ltr">${r.min}'</small>` : '';
          return `<span class="lu ${s}" data-pid="${p.id}" data-club="${cid}" onclick="ADMIN.cycleLu(this)">${esc(p.name)}${mins}</span>`;
        }).join('')}</div></div>`; }).join('')}
      <h3 style="font-size:.9rem;margin-top:12px">الأهداف</h3>
      <div id="goalRows">${(f.goals||[]).map((g,i)=>this.goalRow(f,g,i,opts)).join('')}</div>
      <button class="btn sm sec" style="margin:8px 0" onclick="ADMIN.addGoalRow('${fid}')">+ إضافة هدف</button>
      <h3 style="font-size:.9rem;margin-top:12px">الكروت (صفراء -1 / حمراء -3)</h3>
      <div id="cardRows">${(f.cards||[]).map((c,i)=>this.cardRow(c,i,opts)).join('')}</div>
      <button class="btn sm sec" style="margin:8px 0" onclick="ADMIN.addCardRow('${fid}')">+ إضافة كرت</button>
      <h3 style="font-size:.9rem;margin-top:12px">ركلات الجزاء (ضائعة / تصدي الحارس)</h3>
      <div id="penRows">${(f.pens||[]).map((p,i)=>this.penRow(p,i,opts)).join('')}</div>
      <button class="btn sm sec" style="margin:8px 0" onclick="ADMIN.addPenRow('${fid}')">+ إضافة ركلة جزاء</button>
      <h3 style="font-size:.9rem;margin-top:12px">البونص — أفضل ثلاثة بالمباراة</h3>
      ${[[3,'أفضل لاعب بالمباراة (+3)'],[2,'ثاني أفضل لاعب (+2)'],[1,'ثالث أفضل لاعب (+1)']].map(([bp,label])=>{
        const cur=(f.bonus||[]).find(b=>b.pts===bp);
        return `<div class="row" style="gap:8px;margin-bottom:6px;align-items:center;flex-wrap:wrap">
          <span class="tiny" style="width:160px;font-weight:700">${label}</span>
          <select class="bx_sel" data-pts="${bp}" style="width:230px"><option value="">—</option>${opts(cur?{name:cur.name,id:cur.pid}:null)}</select>
        </div>`;
      }).join('')}
      <div class="row" style="gap:8px;margin-top:10px">
        <button class="btn" onclick="ADMIN.saveFx('${fid}')">حفظ وإعادة الاحتساب</button>
        <button class="btn sec" onclick="VIEWS.ui.editFx=null;APP.render()">رجوع</button>
      </div></div>`;
  },
  goalRow(f,g,i,opts){
    return `<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap" data-goal="${i}">
      <input type="number" placeholder="دقيقة" value="${g?g.min:''}" style="width:70px" class="g_min">
      <select class="g_scorer" style="width:180px"><option value="">— الهداف —</option>${opts(g?{name:g.scorer,id:g.scorerId}:null)}</select>
      <select class="g_assist" style="width:180px"><option value="">بدون صناعة</option>${opts(g&&g.assist?{name:g.assist,id:g.assistId}:null)}</select>
      <label class="pill" style="cursor:pointer"><input type="checkbox" class="g_pen" ${g&&g.pen?'checked':''} style="width:auto"> جزاء</label>
      <label class="pill" style="cursor:pointer"><input type="checkbox" class="g_og" ${g&&g.og?'checked':''} style="width:auto"> عكسي</label>
      <button class="btn sm danger" onclick="this.closest('[data-goal]').remove()">✕</button>
    </div>`;
  },
  cycleLu(el){
    const next={n:'s', s:'b', b:'n'}[el.classList.contains('s')?'s':el.classList.contains('b')?'b':'n'];
    el.classList.remove('n','s','b'); el.classList.add(next);
  },
  cardRow(c,i,opts){
    return `<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap" data-card="${i}">
      <select class="c_player" style="width:200px"><option value="">— اللاعب —</option>${opts(c?{name:c.name,id:c.pid}:null)}</select>
      <select class="c_type" style="width:110px">
        <option value="y" ${c&&c.type==='r'?'':'selected'}>صفراء</option>
        <option value="r" ${c&&c.type==='r'?'selected':''}>حمراء</option></select>
      <button class="btn sm danger" onclick="this.closest('[data-card]').remove()">✕</button>
    </div>`;
  },
  penRow(p,i,opts){
    return `<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap" data-pen="${i}">
      <select class="p_player" style="width:200px"><option value="">— اللاعب —</option>${opts(p?{name:p.name,id:p.pid}:null)}</select>
      <select class="p_type" style="width:150px">
        <option value="miss" ${p&&p.type==='save'?'':'selected'}>أهدر الركلة</option>
        <option value="save" ${p&&p.type==='save'?'selected':''}>تصدى لها (حارس)</option></select>
      <button class="btn sm danger" onclick="this.closest('[data-pen]').remove()">✕</button>
    </div>`;
  },
  /* لاعبو المباراة في نموذج التحرير: لاعبو الناديين + كل من له حدث أو مكان في تشكيلة هذه المباراة ولو انتقل ناديه بعدها
     (تدقيق 2026-11-09، C5: كانت أحداث اللاعب المنتقل تُحذف بصمت عند حفظ البونص) */
  fxPlayers(f){
    const st=DB.state, names=new Set();
    (f.goals||[]).forEach(g=>{ if(g.scorer) names.add(g.scorer); if(g.assist) names.add(g.assist); });
    [...(f.cards||[]), ...(f.pens||[]), ...(f.bonus||[])].forEach(x=>{ if(x.name) names.add(x.name); });
    const inLu=new Set(); Object.values(f.lineups||{}).forEach(o=>Object.keys(o||{}).forEach(pid=>inLu.add(pid)));
    return st.players.filter(p=>((p.club===f.h||p.club===f.a)&&p.status!=='u') || inLu.has(p.id) || names.has(p.name));
  },
  /* نادي اللاعب في هذه المباراة (لا ناديه الحالي): من التشكيلة أو حدث سابق، وإلا ناديه إن كان أحد الطرفين */
  fxClubOf(f, p, prev){
    if(p.club===f.h || p.club===f.a) return p.club;
    for(const c of [f.h, f.a]) if(((f.lineups||{})[c]||{})[p.id] || ((prev&&prev.lineups||{})[c]||{})[p.id]) return c;
    const ev=[...((prev&&prev.cards)||[]), ...((prev&&prev.pens)||[]), ...((prev&&prev.bonus)||[])].find(x=>x.name===p.name && (x.club===f.h||x.club===f.a));
    if(ev) return ev.club;
    const g=((prev&&prev.goals)||[]).find(x=>x.scorer===p.name && !x.og); if(g) return g.club;
    return p.club;
  },
  fxOpts(fid){
    const st=DB.state;
    const f=st.fixtures.find(x=>x.id===fid);
    const squads=this.fxPlayers(f);
    const isSel=(sel,p)=> sel && typeof sel==='object' ? (sel.id ? sel.id===p.id : sel.name===p.name) : sel===p.name;
    return sel=>squads.map(p=>`<option value="${p.id}" ${isSel(sel,p)?'selected':''}>${esc(p.name)} (${DB.club(p.club).short})</option>`).join('');
  },
  addCardRow(fid){ document.getElementById('cardRows').insertAdjacentHTML('beforeend', this.cardRow(null,Date.now(),this.fxOpts(fid))); },
  addPenRow(fid){ document.getElementById('penRows').insertAdjacentHTML('beforeend', this.penRow(null,Date.now(),this.fxOpts(fid))); },
  addGoalRow(fid){
    const st=DB.state;
    const f=st.fixtures.find(x=>x.id===fid);
    const squads=this.fxPlayers(f);
    const opts=sel=>squads.map(p=>`<option value="${p.id}">${esc(p.name)} (${DB.club(p.club).short})</option>`).join('');
    document.getElementById('goalRows').insertAdjacentHTML('beforeend', this.goalRow(f,null,Date.now(),opts));
  },
  saveFx(fid){
    /* لاعب واحد لا يأخذ خانتي بونص (كانت تُحفظ وتُحتسب الأخيرة فقط) — قبل أي تعديل */
    const bxIds=[...document.querySelectorAll('.bx_sel')].map(s=>s.value).filter(Boolean);
    if(new Set(bxIds).size!==bxIds.length){ UI.toast('البونص: نفس اللاعب مختار في خانتين — اختر ثلاثة لاعبين مختلفين', true); return; }
    const st=DB.state;
    const f=st.fixtures.find(x=>x.id===fid);
    const prev=JSON.parse(JSON.stringify({goals:f.goals||[], cards:f.cards||[], pens:f.pens||[], bonus:f.bonus||[], lineups:f.lineups||{}}));
    // مسح إحصاءات النسخة القديمة قبل أي تعديل
    if(f.stats){ for(const clubId in f.stats){ for(const pid in f.stats[clubId]){ if(st.playerGW[pid]) delete st.playerGW[pid][f.gw]; } } }
    f.stats=null;
    f.h=gv('fx_h')||f.h; f.a=gv('fx_a')||f.a;
    if(gv('fx_date')) f.date=gv('fx_date');
    f.venue=DB.club(f.h).stadium;
    const upcoming=document.getElementById('fx_upcoming');
    if(upcoming && upcoming.checked){
      f.hs=null; f.as=null; f.goals=[]; f.cards=[]; f.pens=[]; f.bonus=[]; f.lineups=null; f.subs=[]; f.status='U'; f.est=false;
      GWADMIN.refreshDeadlines(st);
      DB.save(); VIEWS.ui.editFx=null;
      UI.toast('حُفظت المباراة كمباراة قادمة'); APP.render(); return;
    }
    f.hs=+gv('fx_hs'); f.as=+gv('fx_as'); f.status='F'; f.est=false;
    f.goals=[];
    document.querySelectorAll('#goalRows [data-goal]').forEach(row=>{
      const min=+row.querySelector('.g_min').value||0;          // هدف بلا دقيقة (كما يستورده الموقع أحياناً) يبقى ولا يُحذف
      const scorerId=row.querySelector('.g_scorer').value;
      const assistId=row.querySelector('.g_assist').value;
      if(!scorerId) return;
      const sp=DB.player(scorerId);
      const og=row.querySelector('.g_og').checked;
      const sc=this.fxClubOf(f, sp, prev);
      f.goals.push({min, scorer:sp.name, scorerId:sp.id, club: og? (sc===f.h? f.a : f.h) : sc, assist: assistId? DB.player(assistId).name:null, ...(assistId?{assistId}:{}),
        pen:row.querySelector('.g_pen').checked, og});          // العكسي يُحسب للفريق الآخر
    });
    f.goals.sort((a,b)=>a.min-b.min);
    /* منصور 2026-10-07: حفظ المباراة (والبونص) لا يوقف المزامنة — أي تعديل لاحق في الموقع يصل للفانتسي، والبونص يبقى (importRound لا يمسّه) */
    f.lineups={};
    document.querySelectorAll('.lu[data-pid]').forEach(el=>{
      const stt=el.classList.contains('s')?'s':el.classList.contains('b')?'b':null;
      if(!stt) return;
      const cid=el.dataset.club;
      f.lineups[cid]=f.lineups[cid]||{};
      f.lineups[cid][el.dataset.pid]=stt;
    });
    /* تدقيق 2026-11-09 (C5): البطاقة تحتفظ بدقيقتها (الطرد يقطع دقائق اللعب والشباك النظيفة) ونادي اللاعب في المباراة لا ناديه الحالي */
    f.cards=[];
    document.querySelectorAll('#cardRows [data-card]').forEach(row=>{
      const id=row.querySelector('.c_player').value; if(!id) return;
      const p=DB.player(id), type=row.querySelector('.c_type').value;
      const old=prev.cards.find(x=>x.name===p.name && x.type===type);
      f.cards.push({name:p.name, pid:p.id, club:this.fxClubOf(f, p, prev), type, ...(old && old.min ? {min:old.min} : {})});
    });
    f.pens=[];
    document.querySelectorAll('#penRows [data-pen]').forEach(row=>{
      const id=row.querySelector('.p_player').value; if(!id) return;
      const p=DB.player(id);
      f.pens.push({name:p.name, pid:p.id, club:this.fxClubOf(f, p, prev), type:row.querySelector('.p_type').value});
    });
    f.bonus=[];
    document.querySelectorAll('.bx_sel').forEach(sel=>{
      const id=sel.value; if(!id) return;
      const p=DB.player(id);
      f.bonus.push({name:p.name, pid:p.id, club:this.fxClubOf(f, p, prev), pts:+sel.dataset.pts});
    });
    /* حارس البونص على الخادم (bonus-guard) يرجع بونصاً اختفى؛ المسح المقصود من هذه الشاشة يُعلَّم فلا يُرجع */
    if((f.bonus||[]).length) delete f.bonusCleared; else if(prev.bonus.length) f.bonusCleared=true;
    // مسح إحصاءات المباراة القديمة من playerGW ثم إعادة التوليد
    if(f.stats){ for(const clubId in f.stats){ for(const pid in f.stats[clubId]){ if(st.playerGW[pid]) delete st.playerGW[pid][f.gw]; } } }
    f.stats=null;
    genMatchStats(st,f);
    finalizeGWStats(st,f.gw);
    // لو الجولة محتسبة: تصحيح نقاط الفرق بأثر رجعي
    const g=DB.gw(f.gw);
    if(g.status==='finished'){
      for(const uid in st.teams){
        const team=st.teams[uid];
        const h=(team.history||[]).find(x=>x.gw===f.gw);
        if(!h) continue;
        const res=TEAM.gwPoints(team,f.gw,st);
        h.pts=res.total; h.benchPts=res.benchPts;
        NOTIF.push(uid,'points',`صُحّحت نتيجة مباراة بالجولة ${f.gw} — نقاطك الآن ${res.total}`);
      }
      RANKS.recomputeGWRanks(st, f.gw);   // الترتيب بعد اكتمال نقاط الجميع
    }
    GWADMIN.refreshDeadlines(st);
    DB.save(); VIEWS.ui.editFx=null;
    UI.toast('حُفظت النتيجة وأُعيد الاحتساب '); APP.render();
    /* تدقيق 2026-11-09: النتيجة/البونص تُنشر فوراً للخادم، والخادم (fantasy-gw-cron كل 5 دقائق) يحتسب الجولة ويفتح التالية —
       لا احتساب من هذه الشاشة (كان يبدأ بعد 8 ث من جهاز قد يُغلق فينقطع في منتصفه). تصحيح جولة منتهية: إعادة احتساب نقاطها فقط */
    if(typeof CLOUD!=='undefined' && CLOUD.admin){
      CLOUD.publishRound(st, f.gw, {clearedBonus: (prev.bonus.length && !(f.bonus||[]).length) ? f.id : null}).then(r=>{
        if(!r || !r.ok){ UI.toast('حُفظت على جهازك لكن تعذّر نشرها للخادم: '+((r&&r.err)||'')+' — ستُعاد تلقائياً', true); return; }
        UI.toast(g.status==='finished' ? 'نُشر التصحيح — جارٍ إعادة احتساب نقاط الجولة '+f.gw : 'نُشرت النتيجة — الخادم يحتسب الجولة تلقائياً بعد اكتمال البونص');
        if(g.status==='finished') this.refinalize(f.gw);
      }).catch(()=>{});
    }
  },

  /* ---------- نظام النقاط ---------- */
  sec_scoring(){
    const st=DB.state;
    return `<div class="card"><h3>نظام احتساب النقاط</h3>
      <div class="tiny" style="margin-bottom:10px">عدّل قيمة أي بند — يُطبّق على الجولات القادمة فوراً (ولإعادة احتساب جولة سابقة، عدّل أي مباراة فيها من قسم النتائج).</div>
      <div class="grid g2">
      ${Object.entries(st.scoring).map(([k,v])=>`
        <div class="row spread" style="border:1px solid var(--line);border-radius:9px;padding:8px 12px">
          <span style="font-size:.85rem">${esc(v.label)}</span>
          <input type="number" value="${v.val}" style="width:70px;text-align:center" onchange="DB.state.scoring['${k}'].val=+this.value;DB.save();UI.toast('حُفظ')"></div>`).join('')}
      </div></div>`;
  },

  /* ---------- القواعد ---------- */
  sec_rules(){
    const R=DB.state.rules;
    const num=(path,label,val)=>`<div class="field"><label>${label}</label>
      <input type="number" step="0.1" value="${val}" onchange="ADMIN.setRule('${path}',+this.value)"></div>`;
    return `<div class="card"><h3>قواعد اللعبة</h3>
      <div class="grid g3">
        ${num('budget','الميزانية (KWD)',R.budget)}
        ${num('maxPerClub','أقصى عدد من نفس النادي',R.maxPerClub)}
        ${num('freeTransfers','انتقالات مجانية/جولة',R.freeTransfers)}
        ${num('maxSavedTransfers','أقصى انتقالات مدّخرة',R.maxSavedTransfers)}
        ${num('transferCost','خصم الانتقال الإضافي',R.transferCost)}
        ${num('priceRise','مقدار ارتفاع السعر',R.priceRise)}
      </div>
      <h3 style="margin-top:14px">الكروت</h3>
      ${Object.entries(R.chips).map(([k,c])=>`
        <div class="row spread" style="border:1px solid var(--line);border-radius:9px;padding:8px 12px;margin-bottom:6px;flex-wrap:wrap;gap:6px">
          <div><b>${esc(c.label)}</b> <span class="tiny">${esc(c.desc)}</span></div>
          <div class="row" style="gap:8px">
            <label class="tiny">مرات الاستخدام <input type="number" value="${c.uses}" style="width:60px" onchange="DB.state.rules.chips['${k}'].uses=+this.value;DB.save()"></label>
            <label class="pill" style="cursor:pointer"><input type="checkbox" ${c.enabled?'checked':''} style="width:auto" onchange="DB.state.rules.chips['${k}'].enabled=this.checked;DB.save();APP.render()"> مفعّل</label>
          </div></div>`).join('')}
    </div>`;
  },
  setRule(path,val){ DB.state.rules[path]=val; DB.save(); UI.toast('حُفظ'); },

  /* ---------- اللاعبون ---------- */
  sec_players(){
    const st=DB.state; const f=VIEWS.ui.filters;
    let list=st.players.filter(p=>p.status!=='u');
    if(f.club) list=list.filter(p=>p.club===f.club);
    if(f.search) list=list.filter(p=>p.name.includes(f.search));
    return this.sec_pending() + `<div class="card"><h3>إدارة اللاعبين (${list.length})</h3>
      <div class="row" style="gap:6px;margin-bottom:10px;flex-wrap:wrap">
        <select style="width:auto" onchange="VIEWS.ui.filters.club=this.value;APP.render()">
          <option value="">كل الأندية</option>${st.clubs.map(c=>`<option value="${c.id}" ${f.club===c.id?'selected':''}>${c.name}</option>`).join('')}</select>
        <input style="width:150px" placeholder="بحث" value="${esc(f.search)}" onchange="VIEWS.ui.filters.search=this.value;APP.render()">
        <button class="btn sm" onclick="ADMIN.playerModal()">+ لاعب جديد</button>
      </div>
      <div class="scroll-x"><table class="tbl"><tr><th>اللاعب</th><th>مركز</th><th>سعر</th><th>حالة</th><th>نقاط</th><th></th></tr>
      ${list.slice(0,80).map(p=>`<tr>
        <td><div class="row">${UI.playerAvatar(p,26)} <div><b>${esc(p.name)}</b>${p.newAt?' <span class="pill new">جديد</span>':''}<div class="tiny">${DB.club(p.club).short}</div></div></div></td>
        <td><select style="width:auto;padding:4px" onchange="ADMIN.setPos('${p.id}',this)">${['G','D','M','F'].map(x=>`<option value="${x}" ${p.pos===x?'selected':''}>${POS_AR[x]}</option>`).join('')}</select></td>
        <td><input type="number" step="0.1" value="${p.price}" style="width:70px;padding:4px" onchange="DB.player('${p.id}').price=+this.value;DB.save()"></td>
        <td><select style="width:auto;padding:4px" onchange="ADMIN.setStatus('${p.id}',this.value)">
          <option value="a" ${p.status==='a'?'selected':''}>متاح</option><option value="i" ${p.status==='i'?'selected':''}>مصاب</option>
          <option value="s" ${p.status==='s'?'selected':''}>موقوف</option><option value="n" ${(p.status==='n'||p.status==='d')?'selected':''}>غير متوفر</option></select></td>
        <td class="num">${DB.playerTotal(p.id)}</td>
        <td><div class="row" style="gap:4px">
          <button class="btn sm sec" onclick="ADMIN.playerModal('${p.id}')"></button>
          <button class="btn sm sec" title="تعديل نقاط جولة يدوياً" onclick="ADMIN.pointsFix('${p.id}')"></button>
        </div></td></tr>`).join('')}
      </table></div></div>`;
  },
  /* ---------- لاعبون جدد بانتظار التأكيد (المدير فقط) ----------
     يأتون من سحب الكشوفات ويبقون هنا حتى يحدّد المدير أسعارهم ويضغط «تأكيد ونشر»؛ عندها ينتقلون إلى قائمة اللاعبين ويُنشرون للمشتركين. */
  sec_pending(){
    const st=DB.state;
    /* تنظيف: لاعب «بانتظار التأكيد» صار موجوداً في القائمة المنشورة (أُكّد من جهاز آخر أو نُشر مع اللعبة) — القائمة محلية على الجهاز فكانت تبقى قديمة (منصور 2026-09-17) */
    if(Array.isArray(st.pending) && st.pending.length && st.fromCloud){
      /* + الاسم البديل (MFSYNC.ALIAS) أو نفس النادي ونفس رقم القميص للاعب منشور (منصور 2026-12-01: «خالد محمد سعدون» ظل يظهر وهو «خالد محمد» #15 — «حط تجاهل عشان مايطلع») */
      const al=p=>{ const v=MFSYNC.ALIAS && MFSYNC.ALIAS[p.club+'|'+String(p.name||'').trim()]; return v ? MFSYNC.norm(v) : null; };
      const has=p=>(st.players||[]).some(x=>x.club===p.club && x.status!=='u' && (MFSYNC.norm(x.name)===MFSYNC.norm(p.name) || MFSYNC.norm(x.name)===al(p)
        || (+p.shirt>0 && +x.shirt===+p.shirt)));
      const before=st.pending.length; st.pending=st.pending.filter(p=>!has(p));
      if(st.pending.length!==before) DB.save();
    }
    const P=Array.isArray(st.pending)?st.pending:[];
    if(!P.length) return '';
    return `<div class="card pend">
      <h3 class="row spread" style="flex-wrap:wrap;gap:8px">لاعبون جدد بانتظار التأكيد <span class="pill new">${P.length}</span>
        <button class="btn sm" onclick="ADMIN.confirmPending()">تأكيد ونشر للجميع</button></h3>
      <div class="tiny" style="margin-bottom:8px">ما يشوفهم المشتركون قبل ما تحدّد أسعارهم وتضغط تأكيد. «تجاهل» يحذف اللاعب من القائمة (يرجع مع السحب القادم لو ظل في كشف الموقع).</div>
      <div class="scroll-x"><table class="tbl"><tr><th>اللاعب</th><th>مركز</th><th>سعر</th><th></th></tr>
      ${P.map(p=>`<tr>
        <td><div class="row">${UI.playerAvatar(p,26)} <div><b>${esc(p.name)}</b><div class="tiny">${DB.club(p.club).short}${p.shirt?` · ${p.shirt}`:''}</div></div></div></td>
        <td><select style="width:auto;padding:4px" onchange="ADMIN.pendingSet('${p.id}','pos',this.value)">${['G','D','M','F'].map(x=>`<option value="${x}" ${p.pos===x?'selected':''}>${POS_AR[x]}</option>`).join('')}</select></td>
        <td><input type="number" step="0.1" value="${p.price}" style="width:70px;padding:4px" onchange="ADMIN.pendingSet('${p.id}','price',+this.value)"></td>
        <td><button class="btn sm sec" onclick="ADMIN.pendingDrop('${p.id}')">تجاهل</button></td></tr>`).join('')}
      </table></div></div>`;
  },
  pendingSet(pid,k,v){ const p=(DB.state.pending||[]).find(x=>x.id===pid); if(!p) return; p[k]=v; if(k==='price') p.startPrice=v; DB.save(); },
  pendingDrop(pid){ const st=DB.state; st.pending=(st.pending||[]).filter(x=>x.id!==pid); DB.save(); APP.render(); },
  async confirmPending(){
    const st=DB.state; const P=Array.isArray(st.pending)?st.pending:[];
    if(!P.length) return;
    if(typeof CLOUD==='undefined' || !CLOUD.ready){ UI.toast('السحابة غير متاحة', true); return; }
    if(!CLOUD.admin){ UI.toast('سجّل دخول المدير في السحابة أولاً', true); return; }
    if(!st.fromCloud){ UI.toast('قائمة اللاعبين على هذا الجهاز ليست النسخة المنشورة — أعد تحميل الصفحة ثم أكّد', true); return; }
    if(P.some(p=>!(p.price>0))){ UI.toast('حدّد سعراً لكل لاعب قبل التأكيد', true); return; }
    /* التكرار وتصادم المعرّفات يُفحصان مقابل قائمة الخادم داخل publishNewPlayers (القائمة المحلية قد تحوي لاعبين لم يُنشروا) */
    const fresh=P.map(p=>{ const q={...p, status:'a', startPrice:p.price}; delete q.newAt; return q; });
    /* ينشر الجدد وحدهم في قائمة الخادم (لا «نشر اللعبة» الثقيل)؛ ولا تُفرَّغ قائمة الانتظار إلا بعد نجاح النشر — كانت تُفرَّغ قبله فيضيع اللاعبون لو انقطع */
    UI.toast('جاري نشر اللاعبين الجدد للمشتركين…');
    const r=await CLOUD.publishNewPlayers(fresh);
    if(!r.ok){ UI.toast((r.err||'تعذّر النشر')+' — بقوا في قائمة الانتظار، أعد المحاولة', true); return; }
    /* دمج لا استبدال: أسعار المدير المحلية غير المنشورة تبقى كما هي */
    (r.added||[]).forEach(q=>{ if(!st.players.some(x=>x.id===q.id || (x.club===q.club && MFSYNC.norm(x.name)===MFSYNC.norm(q.name)))) st.players.push(q); });
    st.pending=[]; DB.save(); APP.render();
    const n=(r.added||[]).length, dup=fresh.length-n;
    UI.toast(n ? `نُشر ${n} لاعباً جديداً للجميع${dup?` · ${dup} كان منشوراً من قبل`:''}` : 'كل اللاعبين منشورون من قبل');
  },
  /* الحالة تُنشر فوراً للمشتركين (منصور 2026-10-16) بدل أن تبقى على جهاز المدير حتى «نشر اللعبة» */
  async setStatus(pid,val){
    DB.player(pid).status=val; DB.save();
    if(val!=='a') this.injuryNotify(pid);
    if(typeof CLOUD==='undefined' || !CLOUD.ready || !CLOUD.admin){ UI.toast('حُفظت على هذا الجهاز فقط — سجّل دخول المدير في السحابة لنشرها', true); return; }
    UI.toast('جاري نشر الحالة للمشتركين…');
    const r=await CLOUD.publishPlayerFields(pid,{status:val});
    if(r.ok) UI.toast(`نُشرت حالة ${DB.player(pid).name} للجميع`); else UI.toast(r.err||'تعذّر نشر الحالة', true);
  },
  injuryNotify(pid){
    const p=DB.player(pid); const st=DB.state;
    const label=UI.statusLabel(p)||'غير متوفر';
    for(const uid in st.teams) if(st.teams[uid].squad.includes(pid))
      NOTIF.push(uid,'injury',`${p.name} ${label} — فكّر ببديل قبل إغلاق الجولة`);
    DB.save();
  },
  playerModal(pid){
    const p=pid? DB.player(pid):null;
    const st=DB.state;
    UI.modal(`<h3>${p?'تعديل لاعب':'لاعب جديد'}</h3>
      <div class="field"><label>الاسم</label><input id="pl_name" value="${p?esc(p.name):''}"></div>
      <div class="row" style="gap:8px">
        <div class="field" style="flex:1"><label>النادي</label><select id="pl_club">${st.clubs.map(c=>`<option value="${c.id}" ${p&&p.club===c.id?'selected':''}>${c.name}</option>`).join('')}</select></div>
        <div class="field" style="flex:1"><label>المركز</label><select id="pl_pos">${['G','D','M','F'].map(x=>`<option value="${x}" ${p&&p.pos===x?'selected':''}>${POS_AR[x]}</option>`).join('')}</select></div>
      </div>
      <div class="row" style="gap:8px">
        <div class="field" style="flex:1"><label>السعر</label><input id="pl_price" type="number" step="0.1" value="${p?p.price:5.0}"></div>
        <div class="field" style="flex:1"><label>رقم القميص</label><input id="pl_shirt" type="number" value="${p?p.shirt:''}"></div>
      </div>
      <div class="field"><label>رابط الصورة (اختياري)</label><input id="pl_photo" value="${p?esc(p.photo):''}" placeholder="https://..."></div>
      <div class="row" style="gap:8px">
        <button class="btn" onclick="ADMIN.savePlayer('${pid||''}')">حفظ</button>
        ${p?`<button class="btn danger" onclick="ADMIN.removePlayer('${pid}')">حذف من اللعبة</button>`:''}
      </div>`);
  },
  savePlayer(pid){
    const st=DB.state;
    const data={name:gv('pl_name'),club:gv('pl_club'),pos:gv('pl_pos'),price:+gv('pl_price')||5,shirt:+gv('pl_shirt')||0,photo:gv('pl_photo'),news:''};
    if(!data.name){UI.toast('الاسم مطلوب',true);return;}
    if(pid){ Object.assign(DB.player(pid),data); }
    else st.players.push({id:'p'+(st.players.length+1)+'x', ...data, startPrice:data.price, status:'a'});
    DB.save(); UI.closeModal(); UI.toast('حُفظ '); APP.render();
  },
  removePlayer(pid){
    DB.player(pid).status='u'; DB.save(); UI.closeModal(); UI.toast('حُذف من اللعبة'); APP.render();
  },
  pointsFix(pid){
    const p=DB.player(pid);
    const rows=DB.state.playerGW[pid]||{};
    const gws=Object.keys(rows).map(Number).sort((a,b)=>a-b);
    UI.modal(`<h3>تصحيح نقاط ${esc(p.name)} يدوياً</h3>
      ${gws.length? gws.map(g=>`<div class="row spread" style="margin-bottom:6px">
        <span>الجولة ${g}</span>
        <input type="number" value="${rows[g].pts}" style="width:80px" onchange="ADMIN.applyPointsFix('${pid}',${g},+this.value)"></div>`).join('')
      : '<div class="muted">لا توجد جولات محتسبة لهذا اللاعب.</div>'}
      <div class="tiny" style="margin-top:8px">التعديل يصحّح تلقائياً نقاط كل الفرق التي تملكه في تلك الجولة.</div>`);
  },
  applyPointsFix(pid,gw,val){
    const st=DB.state;
    st.playerGW[pid][gw].pts=val;
    { const pc=(DB.player(pid)||{}).club; const fx=st.fixtures.find(x=>x.gw===gw && (x.h===pc||x.a===pc)); if(fx) fx.ptsFix=true; }   // تصحيح نقاط يدوي: لا تطمسه المزامنة
    const g=DB.gw(gw);
    if(g.status==='finished'){
      for(const uid in st.teams){
        const team=st.teams[uid];
        const h=(team.history||[]).find(x=>x.gw===gw);
        if(!h) continue;
        const res=TEAM.gwPoints(team,gw,st);
        h.pts=res.total; h.benchPts=res.benchPts;
      }
    }
    DB.save(); UI.toast('صُحّح ');
  },

  /* ---------- الأندية ---------- */
  sec_clubs(){
    const st=DB.state;
    return `<div class="card"><h3>الأندية</h3>
      <div class="scroll-x"><table class="tbl"><tr><th>النادي</th><th>الاسم</th><th>القوة (للصعوبة)</th><th>الملعب</th><th>اللون</th></tr>
      ${st.clubs.map(c=>`<tr>
        <td>${UI.crest(c.id,'lg')}</td>
        <td><input value="${esc(c.name)}" style="width:120px;padding:5px" onchange="DB.club('${c.id}').name=this.value;DB.save()"></td>
        <td><input type="number" step="0.1" min="1" max="5" value="${c.strength}" style="width:70px;padding:5px" onchange="DB.club('${c.id}').strength=+this.value;DB.save()"></td>
        <td><input value="${esc(c.stadium)}" style="width:170px;padding:5px" onchange="DB.club('${c.id}').stadium=this.value;DB.save()"></td>
        <td><input type="color" value="${c.color}" style="width:44px;padding:2px;height:32px" onchange="DB.club('${c.id}').color=this.value;DB.save()"></td>
      </tr>`).join('')}</table></div>
      <div class="tiny" style="margin-top:8px">القوة تتحكم بتقييم صعوبة المباريات وبالمحاكاة. لإضافة نادٍ جديد (موسم قادم) أضف صفاً في data.js أو اطلبها كتحديث.</div>
    </div>`;
  },

  /* ---------- المستخدمون (المشتركون الحقيقيون من السحابة) ---------- */
  /* تغيير مركز لاعب: يُعاد بناء تشكيلة كل من يملكه عند الاحتساب — تأكيد صريح مع عدد المالكين */
  async setPos(pid, sel){   /* يُنشر للجميع فوراً كالحالة (منصور 2026-10-19 — كان محلياً حتى «نشر اللعبة») */
    const p=DB.player(pid); if(!p) return;
    const owners=+(DB.state.own||{})[pid]||0;
    const msg = owners
      ? `يملك «${p.name}» ${owners} مشتركاً. تغيير مركزه من ${POS_AR[p.pos]} إلى ${POS_AR[sel.value]} سيغيّر عدد اللاعبين في مراكز فرقهم وقد يُعاد بناء تشكيلاتهم تلقائياً عند الاحتساب. متأكد؟`
      : `تغيير مركز «${p.name}» من ${POS_AR[p.pos]} إلى ${POS_AR[sel.value]}؟`;
    if(!confirm(msg)){ sel.value=p.pos; return; }
    p.pos=sel.value; DB.save();
    if(typeof CLOUD==='undefined' || !CLOUD.ready || !CLOUD.admin){ UI.toast('حُفظ على هذا الجهاز فقط — سجّل دخول المدير في السحابة لنشره', true); return; }
    UI.toast('جاري نشر المركز للمشتركين…');
    const r=await CLOUD.publishPlayerFields(pid,{pos:sel.value});
    if(r.ok) UI.toast(`نُشر مركز ${p.name}: ${POS_AR[sel.value]}`); else UI.toast(r.err||'تعذّر نشر المركز', true);
  },
  loadManagers(force){
    if(this._mgrsLoading) return;
    if(this._mgrs && !force) return;
    this._mgrsLoading=true; this._mgrsErr=false;
    CLOUD.listManagers().then(rows=>{
      this._mgrsLoading=false; this._mgrsErr=!rows; if(rows){ this._mgrs=rows; this._mgrsAt=new Date(); }
      if(APP.route==='admin' && VIEWS.ui.adminSec==='users') APP.render();
    });
  },
  sec_users(){
    const up = typeof CLOUD!=='undefined' && CLOUD.ready;
    if(!up) return `<div class="card"><h3>المستخدمون</h3><div class="tiny">لا اتصال بالسحابة — قائمة المشتركين تُقرأ من الخادم فقط.</div></div>`;
    this.loadManagers(false);
    const rows=this._mgrs||[];
    const withTeam=rows.filter(r=>r.hasTeam).length;
    const status = this._mgrsLoading? 'جارٍ قراءة المشتركين من الخادم…'
      : this._mgrsErr? 'تعذّرت قراءة قائمة المشتركين'
      : `${rows.length} مشتركاً · ${withTeam} كوّنوا فريقاً · ${rows.length-withTeam} بلا فريق` + (this._mgrsAt? ' · قُرئت '+this._mgrsAt.toLocaleTimeString('ar-KW',{hour:'2-digit',minute:'2-digit'}) : '');
    return `<div class="card"><h3>المستخدمون (${rows.length})</h3>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
        <input id="mgrQ" placeholder="بحث باسم المشترك أو الفريق" value="${esc(this._mgrQ||'')}" style="width:auto;min-width:220px"
          oninput="ADMIN._mgrQ=this.value;document.getElementById('mgrTable').innerHTML=ADMIN.usersTable()">
        <button class="btn sm sec" onclick="ADMIN.loadManagers(true);APP.render()" ${this._mgrsLoading?'disabled':''}>تحديث من الخادم</button>
      </div>
      <div class="tiny" style="margin-bottom:8px">${status}. القائمة من الخادم (مجموعة managers) وتُقرأ مرة واحدة عند فتح القسم. اضغط مشتركاً لعرض تشكيلته.</div>
      <div id="mgrTable">${this.usersTable()}</div>
    </div>`;
  },
  usersTable(){
    let rows=(this._mgrs||[]).slice();
    const q=(this._mgrQ||'').trim();
    if(q) rows=rows.filter(r=>(r.username+' '+r.teamName).includes(q));
    rows.sort((a,b)=>(b.total-a.total) || (b.hasTeam-a.hasTeam) || (b.created>a.created?1:-1));
    if(!rows.length) return `<div class="tiny">${this._mgrsLoading?'…':'لا نتائج'}</div>`;
    const CH={wildcard:'وايلد كارد',benchboost:'دكة قوية',triplecap:'كابتن ثلاثي',freehit:'ضربة حرة'};
    const dt=iso=>iso? new Date(iso).toLocaleDateString('ar-KW',{month:'short',day:'numeric'}) : '—';
    return `<div class="scroll-x"><table class="tbl">
      <tr><th>#</th><th>المشترك</th><th>الفريق</th><th>نقاط</th><th>الحالة</th><th>انضم</th><th>آخر تحديث</th></tr>
      ${rows.slice(0,500).map((r,i)=>`<tr style="cursor:pointer" onclick="VIEWS.openManager('${r.id}')" title="عرض التشكيلة">
        <td class="num">${i+1}</td>
        <td><b>${esc(r.username||'—')}</b></td>
        <td>${esc(r.teamName||'—')}</td>
        <td class="num" style="color:var(--accent)">${r.total}</td>
        <td class="tiny">${r.hasTeam? '<span class="pill green">فريق مكتمل</span>' : '<span class="pill">بلا فريق</span>'} ${r.chip? `<span class="pill gold">${CH[r.chip]||r.chip}</span>`:''}</td>
        <td class="tiny">${r.joinedGW? 'ج'+r.joinedGW+' · ':''}${dt(r.created)}</td>
        <td class="tiny">${dt(r.updated)}</td></tr>`).join('')}
    </table></div>${rows.length>500? `<div class="tiny">يُعرض أول 500 من ${rows.length}</div>`:''}`;
  },

  /* ---------- البيانات ---------- */
  sec_data(){
    return `<div class="card"><h3>البيانات</h3>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="btn sec" onclick="ADMIN.exportData()">تصدير نسخة احتياطية (JSON)</button>
        <button class="btn sec" onclick="document.getElementById('importFile').click()">استيراد نسخة</button>
        <input type="file" id="importFile" accept=".json" style="display:none" onchange="ADMIN.importData(this)">
        <button class="btn danger" onclick="ADMIN.resetConfirm()">إعادة ضبط اللعبة بالكامل</button>
      </div>
      <div class="tiny" style="margin-top:10px">كل البيانات محفوظة محلياً في متصفحك (localStorage). التصدير ينشئ ملفاً يمكن استيراده على جهاز آخر.</div>
    </div>`;
  },
  exportData(){
    const blob=new Blob([JSON.stringify(DB.state)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='kuwait-fantasy-backup.json';
    a.click();
  },
  importData(input){
    const file=input.files[0]; if(!file) return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{ const data=JSON.parse(reader.result);
        if(data.ver!==1) throw new Error('نسخة غير متوافقة');
        DB.state=data; DB.save(); UI.toast('استُوردت البيانات '); APP.render();
      }catch(e){ UI.toast('ملف غير صالح: '+e.message,true); }
    };
    reader.readAsText(file);
  },
  resetConfirm(){
    UI.modal(`<h3>إعادة ضبط كاملة</h3><p class="muted">سيُحذف كل شيء: الحسابات، الفرق، الدوريات، التعديلات — وتعود اللعبة لحالتها الأولى (الجولتان 1-2 الحقيقيتان محفوظتان في البذرة). متأكد؟</p>
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn danger" onclick="DB.reset();UI.closeModal();APP.go('dashboard')">نعم، إعادة ضبط</button>
      <button class="btn sec" onclick="UI.closeModal()">إلغاء</button></div>`);
  },
};
