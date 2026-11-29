/* =========================================================
   MF SOCCER Premium — إضافات الإحساس (منصور 2026-11-26: «سوّهم وورني كل إضافة»)
   1) بطاقة نتيجة مباشرة مثبّتة أعلى التطبيق أثناء أي مباراة جارية (تُفتح بالضغط)
   2) حركة على النتيجة عند تسجيل هدف (في كل مكان تظهر فيه نتيجة تلك المباراة)
   3) السحب للأسفل لتحديث «المباريات»
   للعرض فقط: نفس البيانات ونفس الدوال (isLive, matchKey, freshenSeason) — لا يكتب شيئاً.
   ========================================================= */
(function(){
  'use strict';
  const D = document;
  const safe = f => { try{ return f(); }catch(e){ return undefined; } };
  const H = s => (typeof esc === "function" ? esc(s) : String(s == null ? "" : s));
  const reduce = () => safe(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const curView = () => { const b = D.querySelector('nav.tabs button[aria-selected="true"]'); return b ? b.dataset.v : ""; };

  /* ---------------- 1) بطاقة النتيجة المباشرة ---------------- */
  let card = null, lastHTML = "";
  function liveMatches(){
    const L = safe(() => (typeof MATCHES !== "undefined" ? MATCHES : []).filter(m => m && isLive(m))) || [];
    return L.sort((a, b) => (safe(() => kickoffTS(a)) || 0) - (safe(() => kickoffTS(b)) || 0));
  }
  function crestImg(c){
    const h = safe(() => crest(c)) || "";
    const m = /src="([^"]+)"/.exec(h); return m ? `<img src="${m[1]}" alt="" width="22" height="22" decoding="async">` : `<i class="pm-lc-x">${H(String(c).slice(0, 2))}</i>`;
  }
  function paintLive(){
    if(!card){ card = D.createElement("button"); card.type = "button"; card.className = "pm-live"; card.hidden = true; D.body.appendChild(card);
      card.addEventListener("click", () => { const k = card.dataset.k; if(k){ location.hash = "#m/" + k; } }); }
    const onMatch = !!D.querySelector("#mpage.on");
    const L = liveMatches();
    if(!L.length || onMatch){ card.hidden = true; card.classList.remove("on"); lastHTML = ""; return; }
    const m = L[0], k = safe(() => matchKey(m)) || "";
    const clk = safe(() => mclkHTML(m)) || (m.status === "ht" ? "بين الشوطين" : "مباشر");
    const html = `<span class="pm-lc-dot" aria-hidden="true"></span>
      <span class="pm-lc-t h">${crestImg(m.home)}<b>${H(m.home)}</b></span>
      <span class="pm-lc-sc" data-pm-sc="${H(k)}" dir="ltr"><b>${+m.hg || 0}</b><i>-</i><b>${+m.ag || 0}</b></span>
      <span class="pm-lc-t a"><b>${H(m.away)}</b>${crestImg(m.away)}</span>
      <span class="pm-lc-clk">${clk}${L.length > 1 ? ` · +${L.length - 1}` : ""}</span>`;
    card.dataset.k = k;
    card.setAttribute("aria-label", `مباشر: ${m.home} ${+m.hg||0} - ${+m.ag||0} ${m.away}`);
    if(html !== lastHTML){ card.innerHTML = html; lastHTML = html; }
    if(card.hidden){ card.hidden = false; requestAnimationFrame(() => card.classList.add("on")); }
  }

  /* ---------------- 2) حركة الهدف ---------------- */
  /* كل نتيجة معروضة تُعرّف بمباراتها؛ إن تغيّر نصها بعد أن عُرضت مرة = هدف جديد → حركة */
  const SEEN = new Map();
  function scoreNodes(){
    const out = [];
    D.querySelectorAll("[data-mopen]").forEach(r => { const s = r.querySelector(".mxd-sc, .mc-score, .mc-sc, .hm-td-sc, .mf-rc-sc, .sc"); if(s) out.push([r.getAttribute("data-mopen"), s]); });
    D.querySelectorAll("[data-pm-sc]").forEach(s => out.push([s.getAttribute("data-pm-sc"), s]));
    const mp = D.querySelector("#mpage.on .mp-res"), sh = D.querySelector("#mpage.on [data-share-match]");
    if(mp && sh) out.push([sh.getAttribute("data-share-match"), mp]);
    return out;
  }
  function scanGoals(){
    scoreNodes().forEach(([k, el]) => {
      if(!k) return; const t = el.textContent.replace(/\s+/g, "");
      /* سعد/منصور 2026-11-29 «ليش تنبض النتيجة» (أندرويد): كانت تنبض مع أي تغيّر في النص — لو تناوبت نسختان من البيانات
         (لقطة CDN قديمة والبث الحي) ينقلب 0-0 ↔ 0-1 فتنبض مراراً بلا هدف. الآن فقط إذا زاد مجموع الأهداف عن أعلى مجموع سابق. */
      const tot = (t.match(/\d+/g) || []).slice(0, 2).reduce((x, y) => x + +y, 0), best = SEEN.get(k + "#max");
      SEEN.set(k + "#max", Math.max(tot, best ?? tot));
      const prev = SEEN.get(k);
      if(prev !== undefined && prev !== t && /\d/.test(t) && best !== undefined && tot > best){
        if(!reduce()){ el.classList.remove("pm-goal"); void el.offsetWidth; el.classList.add("pm-goal"); setTimeout(() => el.classList.remove("pm-goal"), 2600); }
        const row = el.closest("[data-mopen]"); if(row){ row.classList.add("pm-goal-row"); setTimeout(() => row.classList.remove("pm-goal-row"), 3200); }
      }
      SEEN.set(k, t);
    });
  }

  /* ---------------- 3) السحب للتحديث في «المباريات» ---------------- */
  let ptr = null, y0 = null, pulling = false, busy = false;
  const TH = 90;
  function ptrEl(){ if(!ptr){ ptr = D.createElement("div"); ptr.className = "pm-ptr"; ptr.innerHTML = `<i></i><span>اسحب للتحديث</span>`; D.body.appendChild(ptr); } return ptr; }
  function atTop(){ return (window.scrollY || D.documentElement.scrollTop || 0) <= 0; }
  D.addEventListener("touchstart", e => {
    if(busy || curView() !== "matches" || D.querySelector("#mpage.on, #pprof.on, .mf-hub.on, .mf-sheet.on") || !atTop()) { y0 = null; return; }
    y0 = e.touches[0].clientY; pulling = false;
  }, {passive: true});
  D.addEventListener("touchmove", e => {
    if(y0 === null) return; const dy = e.touches[0].clientY - y0;
    if(dy <= 0 || !atTop()){ if(pulling){ pulling = false; ptrEl().classList.remove("show","ready"); ptrEl().style.transform = ""; } return; }
    pulling = true; const p = ptrEl(), d = Math.min(dy * .5, 80);
    p.classList.add("show"); p.style.transform = `translate(-50%, ${d}px)`;
    p.querySelector("i").style.transform = `rotate(${dy * 2}deg)`;
    const ready = dy > TH; p.classList.toggle("ready", ready); p.querySelector("span").textContent = ready ? "اترك للتحديث" : "اسحب للتحديث";
  }, {passive: true});
  D.addEventListener("touchend", async e => {
    if(y0 === null || !pulling){ y0 = null; return; }
    const dy = (e.changedTouches[0] || {}).clientY - y0; y0 = null; pulling = false;
    const p = ptrEl();
    if(!(dy > TH)){ p.classList.remove("show","ready"); p.style.transform = ""; return; }
    busy = true; p.classList.add("spin"); p.classList.remove("ready"); p.style.transform = "translate(-50%, 54px)"; p.querySelector("span").textContent = "جارٍ التحديث…";
    /* حد أقصى 6 ثوانٍ: الشبكة البطيئة لا تُبقي «جارٍ التحديث…» عالقاً (منصور 2026-11-26) — التحديث يكمل وحده في الخلفية */
    try{ safe(() => { FRESH_AT = 0; }); await Promise.race([ (typeof freshenSeason === "function" ? freshenSeason() : null), new Promise(r => setTimeout(r, 6000)) ]); }catch(err){}
    safe(() => { if(typeof renderMatches === "function" && curView() === "matches") renderMatches(); });
    p.querySelector("span").textContent = "تم التحديث";
    setTimeout(() => { p.classList.remove("show","spin"); p.style.transform = ""; busy = false; }, 650);
  }, {passive: true});

  /* ---------------- 4) تسخين الشعارات والأعلام (منصور 2026-11-26 «تتأخر») ----------------
     بعد جاهزية البيانات وفي وقت الفراغ: كل شعار/علم لفرق المباريات يُحمَّل ويُفكّ مسبقاً مرة واحدة،
     فيظهر فوراً في ملف اللاعب و«مباراة بمباراة» وكل القوائم بدل أن يبدأ تحميله لحظة فتحها. للعرض فقط. */
  let warmed = false;
  function warmCrests(){
    if(warmed) return;
    const all = safe(() => (typeof ALL !== "undefined" && ALL && ALL.matches) || (typeof MATCHES !== "undefined" ? MATCHES : null));
    if(!all || !all.length || typeof crest !== "function") return;
    warmed = true;
    const names = new Set(); all.forEach(m => { if(m){ names.add(m.home); names.add(m.away); } });
    safe(() => (typeof EXT_COMPS !== "undefined" ? EXT_COMPS : []).forEach(c => (c.teams || []).forEach(t => names.add(t))));   /* المنتخب والبطولات الخارجية */
    const srcs = new Set();
    names.forEach(n => { const h = safe(() => crest(n)) || ""; const r = /src="([^"]+)"/.exec(h); if(r) srcs.add(r[1]); });
    const list = [...srcs]; let i = 0;
    const step = () => { for(let k = 0; k < 6 && i < list.length; k++, i++){ const im = new Image(); im.decoding = "async"; im.src = list[i]; safe(() => im.decode().catch(() => {})); }
      if(i < list.length) (window.requestIdleCallback || (f => setTimeout(f, 120)))(step); };
    (window.requestIdleCallback || (f => setTimeout(f, 800)))(step);
  }

  /* ---------------- 5) أسماء ملعب التشكيلة داخل الملعب (منصور 2026-11-26 «عبدالمحسن العجمي على الطرف مقطوع») ----------------
     لاعب الطرف يتوسّط اسمُه نقطته فيخرج طرف الاسم عن الملعب (overflow:hidden) فيُقص. يُزاح الاسم وحده أفقياً
     بقدر ما خرج فيبقى كاملاً داخل الملعب، والصورة في مكانها. للعرض فقط، ويُعاد الحساب مع كل رسم وتغيير مقاس. */
  function fitPitchNames(){
    D.querySelectorAll(".mpx-pitch").forEach(pt => {
      const P = pt.getBoundingClientRect(); if(!P.width) return;
      pt.querySelectorAll(".mpx-nm").forEach(n => {
        const old = n.style.transform; n.style.transform = "";
        const r = n.getBoundingClientRect(); let dx = 0;
        if(r.width > P.width - 8) dx = 0;
        else if(r.left < P.left + 4) dx = P.left + 4 - r.left;
        else if(r.right > P.right - 4) dx = P.right - 4 - r.right;
        const t = dx ? `translateX(${dx.toFixed(1)}px)` : "";
        n.style.transform = t; if(t !== old) n.classList.toggle("pm-fit", !!dx);
      });
    });
  }
  window.addEventListener("resize", () => safe(fitPitchNames));

  /* ---------------- التشغيل ---------------- */
  let q = 0;
  /* 13) الكؤوس: «—» مكان الموعد غير المحدد يُخفى (العرض فقط) */
  function tidyCups(){ D.querySelectorAll("#v-matches .mc .mc-time:not(.pm-nt)").forEach(t => { if(/^[—–-]$/.test(t.textContent.trim())) t.classList.add("pm-nt"); }); }
  const tick = () => { q = 0; safe(paintLive); safe(scanGoals); safe(tidyCups); safe(fitPitchNames); if(!warmed) safe(warmCrests); };
  new MutationObserver(() => { if(!q) q = requestAnimationFrame(tick); }).observe(D.body, {childList: true, subtree: true, characterData: true});
  setInterval(tick, 5000);   /* الساعة في البطاقة تتقدّم حتى بلا تحديث بيانات */
  window.addEventListener("hashchange", () => setTimeout(tick, 60));
  setTimeout(tick, 400);
  window.PMX = { tick, paintLive, scanGoals };
})();
