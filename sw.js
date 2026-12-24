/* =========================================================
   خادم الخدمة — يجعل mfsoccer تطبيقاً قابلاً للتثبيت على
   الآيفون والأندرويد، ويفتح بلا إنترنت على آخر ما شُوهد.

   المبدأ: الصفحة والملفات الثابتة من الذاكرة أولاً (فالفتح فوري)،
   ويُجلب الجديد في الخلفية؛ فإن اختلفت الصفحة أُخبرت النافذة
   فعرضت زر «تحديث». وبيانات Firestore لا تُخزَّن إطلاقاً —
   الأرقام تُقرأ حيّة دائماً (النتائج ليست في الصفحة أصلاً).

   عند كل نشر: ارفع رقم VER فتُبنى ذاكرة جديدة وتُحذف القديمة.
   ========================================================= */
const VER   = 'mf-2026-12-24-2403-awards';
const SHELL = 'shell-' + VER;
const RUN   = 'run-'   + VER;
/* الصور (لاعبون، شعارات، خلفيات) في ذاكرة ثابتة لا ترتبط برقم النسخة (منصور 2026-11-20: «الصور قاعده تطول»):
   كانت ضمن RUN فتُمسح مع كل نشر ويعاد تنزيل كل الصور. الصورة المستبدلة تأتي برابط ?v= جديد، وما عداه يُجدَّد بعد 3 أيام. */
const IMG   = 'mf-img-1';
/* آخر لقطة ناجحة من /api/doc — شبكة أمان ليوم تعجز فيه قاعدة البيانات.
   8 ديسمبر 2026: تجاوزت القراءات حصة فايرستور اليومية فردّت الدوال 502،
   وفتح الموقع بلا مباريات ولا ترتيب ولا أخبار. الشبكة تبقى أولاً دائماً. */
const SNAPC = 'mf-snap-1';
const isImg = url => url.origin === location.origin && /^\/(assets|fantasy\/assets)\/.+\.(webp|png|jpe?g|svg|avif)$/i.test(url.pathname);

/* الحد الأدنى ليفتح التطبيق بلا إنترنت */
const PRECACHE = [
  '/', '/index.html', '/site.webmanifest',
  '/favicon.svg', '/favicon.ico', '/favicon-32.png', '/apple-touch-icon.png',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-192.png', '/icon-maskable-512.png',
  '/assets/crests/sq/qadsia.png',  '/assets/crests/sq/kuwait.png',
  '/assets/crests/sq/arabi.png',   '/assets/crests/sq/kazma.png',
  '/assets/crests/sq/salmiya.png', '/assets/crests/sq/nasr.png',
  '/assets/crests/sq/shabab.png',  '/assets/crests/sq/jahra.png',
  '/assets/crests/sq/fahaheel.png','/assets/crests/sq/sahel.png',
  '/assets/crests/sq/tadamon.png', '/assets/crests/sq/sulaibikhat.png',
  '/assets/hero/kpl-light.webp', '/assets/hero/kpl-dark.webp', '/assets/hero/brand-mf.png',
  '/assets/hero/qadsia_12.webp', '/assets/hero/arabi_77.webp', '/assets/hero/kuwait_26.webp',
  '/assets/hero/salmiya_9.webp', '/assets/hero/kazma_10.webp',
  '/assets/hero/stadium.jpg', '/assets/hero/stadium_dark.jpg',
  '/assets/pens/goal.webp',
  '/site-theme.css', '/site-i18n.js', '/i18n-langs.js',   /* i18n-data.js لغير العربية فقط: يُخزَّن عند أول طلب */ '/fantasy/js/i18n-more.js',
  '/admin-tabs.css', '/admin-tabs.js', '/gulf.css', '/gulf.js', '/livepush.js', '/notify.js', '/presence.js', '/notif-prefs.js', '/notif-prefs.css', '/fantasy/js/push.js', '/analysis.css', '/analysis.js', '/efftime.css', '/efftime.js', '/div1.css', '/div1.js', '/amateur.js', '/player-dob.js', '/news.css', '/news.js', '/awards.css', '/awards.js', '/video.css', '/video.js', '/analysts.css', '/analysts.js', '/analysts-form.js', '/app-shell.css', '/app-shell.js', '/ext.css', '/ext.js', '/tstats-data.js', '/mf-brand.css', '/mf-shell.js', '/fmx.css', '/fmx.js', '/mxday.css', '/mxday.js', '/premium.css', '/premium.js', '/visitors.js', '/assets/brand/mf-mark.webp', '/assets/brand/mf-emblem.webp'
];

/* نطاقات تُخزَّن عند أول استعمال: الخطوط ثابتة فلا داعي لإعادة جلبها */
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    /* ملف واحد مفقود يجب ألا يُفشل التثبيت كله */
    await Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})));
    /* ملفات الصفحة بأرقام نسخها (?v=) تُجهَّز هنا قبل أن تتسلّم النسخة الجديدة (منصور 2026-11-22: التطبيق يعلق
       أحياناً على هيكل الرئيسية). كانت ذاكرة RUN تبدأ فارغة بعد كل نشر، فأول فتح بعده ينزّل ~40 ملفاً من الشبكة،
       والسكربت الرئيسي ينتظر 14 ورقة أنماط قبله — شبكة جوال بطيئة = شاشة الهيكل حتى تكتمل. الملف الذي لم يتغير
       رقمه يُنقل من ذاكرة النسخة السابقة بلا تنزيل؛ i18n-data (913 ك.ب، لغير العربية فقط) يبقى عند الطلب. */
    try {
      const page = await c.match('/');
      const html = page ? (await page.clone().text()).replace(/<!--[\s\S]*?-->/g, '') : '';
      const urls = [...new Set([...html.matchAll(/(?:href|src)="((?!https?:|\/\/|data:)[^"]+\.(?:css|js)\?v=[^"]+)"/g)]
        .map(m => m[1]).filter(u => !/i18n-data\.js/.test(u)).map(u => new URL(u, location.origin + '/').href))];
      await Promise.all(urls.map(async u => {
        if (await c.match(u)) return;
        const old = await caches.match(u);
        if (old && old.ok) return c.put(u, old);
        return c.add(u).catch(() => {});
      }));
    } catch (err) {}
  })());
});

/* نقل صور النسخ السابقة إلى الذاكرة الثابتة — في الخلفية بعد التفعيل لا قبله (منصور 2026-11-26 «صورة اللاعب تختفي / الشعارات تتأخر»):
   كان النقل داخل activate، وطلبات الصفحة كلها تنتظر انتهاء التفعيل، فبعد كل نشر تتأخر الصور أو تفشل على الجوال.
   الآن يُفعَّل الخادم فوراً، والصورة غير الموجودة في الذاكرة الثابتة تُؤخذ من ذاكرة النسخة السابقة إن وُجدت. */
let MIGRATING = null;
function migrateOld(){
  return MIGRATING || (MIGRATING = (async () => {
    try {
      const img = await caches.open(IMG);
      const olds = (await caches.keys()).filter(k => k.indexOf('run-') === 0 && k !== RUN);
      for (const k of olds) {
        const old = await caches.open(k);
        for (const rq of await old.keys()) {
          if (!isImg(new URL(rq.url)) || await img.match(rq)) continue;
          const rs = await old.match(rq); if (rs && rs.ok) await img.put(rq, rs);
        }
        await caches.delete(k);
      }
    } catch (err) {}
  })());
}

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    /* mf-np = تفضيلات الإشعارات (notif-prefs.js) — ليست ذاكرة ملفات فلا تُحذف مع كل نسخة؛ ذاكرات run- القديمة تبقى حتى ينقل migrateOld صورها */
    await Promise.all(keys.filter(k => k !== SHELL && k !== RUN && k !== IMG && k !== SNAPC && k !== 'mf-np' && k.indexOf('run-') !== 0).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* الصفحة تطلب التحديث الفوري بعد موافقة المستخدم */
/* صفحات فتحت الصوت بلمسة (notif-prefs.js) — هي وحدها تشغّل الصوت المختار، وغيرها يأخذ صوت النظام */
const AUDIO_OK = new Set();
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'MF_AUDIO' && e.source && e.source.id) { if (e.data.ok) AUDIO_OK.add(e.source.id); else AUDIO_OK.delete(e.source.id); }
});

const isFont = url => FONT_HOSTS.includes(url.hostname);

/* مفتاح الصفحة في الذاكرة بلا استعلام: /?v=matches و / نسخة واحدة */
const pageKey = url => new Request(url.origin + url.pathname);

async function notifyClients(msg) {
  const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  cs.forEach(c => { try { c.postMessage(msg); } catch (err) {} });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* أعلام المنتخبات (flagcdn): ثابتة — تُحفظ في ذاكرة الصور وتُعرض فوراً (منصور 2026-11-26 «الشعارات تتأخر») */
  if (url.hostname === 'flagcdn.com') {
    e.respondWith((async () => {
      const c = await caches.open(IMG);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }
      catch (err) { return Response.error(); }
    })());
    return;
  }

  /* Firestore وكل خدمة حيّة: لا تخزين ولا اعتراض */
  if (url.origin !== location.origin && !isFont(url)) return;

  /* الخطوط: من الذاكرة إن وُجدت، وإلا من الشبكة ثم تُخزَّن */
  if (isFont(url)) {
    e.respondWith((async () => {
      const c = await caches.open(RUN);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }
      catch (err) { return hit || Response.error(); }
    })());
    return;
  }

  /* أداة وقت اللعب: الشبكة أولاً. صفحة قيد التطوير، والذاكرة أولاً
     كانت تُبقي المُشغّل على نسخة قديمة بلا أن يدري (منصور 2026-09-17). */
  if (url.pathname === '/bip.html' || url.pathname === '/bip') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) { const c = await caches.open(RUN); c.put(req, res.clone()); }
        return res;
      } catch (err) {
        const c = await caches.open(RUN);
        return (await c.match(req)) || Response.error();
      }
    })());
    return;
  }

  /* لقطات الوثائق (/api/doc) من الشبكة دائماً (منصور 2026-09-29): كانت تمر بقاعدة «الذاكرة أولاً»
     فيفتح الموقع على نسخة قديمة، وقد يُفتح محرّر مباراة عليها */
  /* صور الأخبار (/api/newsimg/<id>): الصورة لا تتغيّر بعد رفعها (الاستبدال = معرّف جديد)، فتُحفظ في ذاكرة الصور الثابتة
     وتُعرض منها فوراً بلا شبكة (منصور 2026-11-22 «الصور تتاخر» — كانت تتخطى خادم الخدمة فتُطلب من CDN في كل فتح) */
  if (url.pathname.startsWith('/api/newsimg/')) {
    e.respondWith((async () => {
      const c = await caches.open(IMG);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
      catch (err) { return Response.error(); }
    })());
    return;
  }
  /* لقطات الوثائق: الشبكة أولاً كما هي، لكن نحتفظ بآخر نسخة ناجحة ونخدمها
     فقط إذا انقطعت الشبكة أو ردّ الخادم بخطأ 5xx. أخطاء 4xx تمرّ كما هي
     (404 يعني أن الوثيقة حُذفت فعلاً). الرد البديل يحمل x-mf-stale. */
  /* يغطّي /api/fantasy/ أيضاً (أضيف 2026-12-09): كان الفانتسي بلا شبكة أمان في
     أي طبقة، فهو الوحيد الذي سقط يوم نفدت حصة قراءات Firestore. */
  if ((url.pathname.startsWith('/api/doc/') || url.pathname.startsWith('/api/fantasy/'))
      && !url.pathname.includes('stamp~')) {
    e.respondWith((async () => {
      const key = pageKey(url);
      const stale = async () => {
        const c = await caches.open(SNAPC); const old = await c.match(key);
        if (!old) return null;
        const h = new Headers(old.headers); h.set('x-mf-stale', '1'); h.set('Cache-Control', 'no-store');
        return new Response(await old.arrayBuffer(), { status: 200, headers: h });
      };
      try {
        const res = await fetch(req);
        if (res.ok) { const c = await caches.open(SNAPC); c.put(key, res.clone()); return res; }
        if (res.status >= 500) return (await stale()) || res;
        return res;
      } catch (err) {
        return (await stale()) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/api/')) return;

  /* فحص النسخة من الفانتسي (?vcheck): من الشبكة مباشرة بلا ذاكرة — يكشف نسخة أحدث من المحفوظة */
  if (url.searchParams.has('vcheck')) return;

  /* بيانات الموسم: الشبكة أولاً دائماً حتى لا تُعرض نتائج قديمة */
  if (url.pathname.endsWith('/data.json')) {
    e.respondWith((async () => {
      try { const res = await fetch(req); const c = await caches.open(RUN); c.put(req, res.clone()); return res; }
      catch (err) { return (await caches.match(req)) || Response.error(); }
    })());
    return;
  }

  /* الصفحات: من الذاكرة فوراً (الفتح لا ينتظر الشبكة)، ويُجلب الجديد في الخلفية.
     كانت الشبكة أولاً فبقي التطبيق فارغاً بطول زمن تنزيل الصفحة (≈470 ك.ب) في كل فتح.
     النتائج ليست في الصفحة (تُقرأ من Firestore) فلا يتأخر أي رقم. إن اختلفت الصفحة
     الجديدة عن المحفوظة تُخزَّن وتُخبَر النافذة فتعرض زر التحديث. */
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(SHELL);
      const key = pageKey(url);
      const hit = (await c.match(key)) || (url.pathname === '/' ? await c.match('/index.html') : null);
      /* النسخة تُقرأ قبل تسليم الرد للنافذة، فبعد التسليم لا يمكن استنساخه */
      const hitText = hit ? hit.clone().text().catch(() => '') : null;
      const refresh = (async () => {
        try {
          const res = await fetch(req);
          if (!res.ok) return res;
          if (hit) {
            const [a, b] = await Promise.all([hitText, res.clone().text()]);
            await c.put(key, res.clone());
            if (a !== b) notifyClients({ type: 'HTML_UPDATED', path: url.pathname });
          } else {
            await c.put(key, res.clone());
          }
          return res;
        } catch (err) { return null; }
      })();
      if (hit) { e.waitUntil(refresh); return hit; }
      return (await refresh) || (await c.match('/index.html')) || Response.error();
    })());
    return;
  }

  /* الصور: من الذاكرة الثابتة مباشرة بلا إعادة تنزيل في كل عرض؛ تُجدَّد في الخلفية فقط إن مضى على حفظها 3 أيام */
  if (isImg(url)) {
    e.respondWith((async () => {
      const c = await caches.open(IMG);
      e.waitUntil(migrateOld());   /* في الخلفية — لا ينتظره أي طلب */
      const hit = await c.match(req);
      const get = () => fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
      if (hit) {
        const d = Date.parse(hit.headers.get('date') || '');
        if (d && Date.now() - d > 3 * 864e5) e.waitUntil(get());
        return hit;
      }
      /* لم تُنقل بعد؟ من ذاكرة النسخة السابقة فوراً */
      const prev = await caches.match(req);
      if (prev && prev.ok) { e.waitUntil(c.put(req, prev.clone())); return prev; }
      return (await get()) || Response.error();
    })());
    return;
  }

  /* بقية ملفات الموقع: الذاكرة أولاً مع تحديث صامت في الخلفية */
  e.respondWith((async () => {
    const c = await caches.open(RUN);
    const hit = (await c.match(req)) || (await (await caches.open(SHELL)).match(req));
    const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; })
                          .catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  })());
});

/* =========================================================
   الإشعارات الفورية (Web Push عبر Firebase Cloud Messaging)

   لا نستعمل firebase-messaging-sw.js: خادمان على النطاق نفسه
   يتنازعان السيطرة وأحدهما يُبطل الآخر. بدلاً منه نستقبل الدفعة
   هنا مباشرة، ويمرّر PUSH تسجيلَ هذا الخادم إلى getToken.

   شكل الحمولة يختلف بين حملات Console وواجهة HTTP v1، فنقرأ
   الشكلين ونسقط بأمان إلى رسالة عامة بدل إشعار فارغ.
   ========================================================= */
/* تفضيلات الجهاز (notif-prefs.js تكتبها في ذاكرة mf-np): كتم الكل، ساعات عدم الإزعاج، «بلا صوت» لنوع الحدث */
async function npPrefs() {
  try { const r = await (await caches.open('mf-np')).match('/__np'); return r ? await r.json() : null; } catch (err) { return null; }
}
const NP_SND = { r30:'remind', r15:'remind', r5:'remind', ko:'kickoff', h2:'kickoff', et:'kickoff', ft:'ft', ht:'ft',
  g:'goal', gp:'goal', gog:'goal', gat:'goal', y:'yellow', r:'red', r2:'red', var:'var', pa:'pen', pm:'pen', pso:'pen',
  sub:'sub', add:'remind', xi:'lineup', form:'lineup', gen:'remind', fd:'remind' };
function npQuiet(P, ev) {
  if (!P) return false;
  if (P.muteAll || P.soundOn === 0) return true;
  if ((P.snd || {})[NP_SND[ev] || 'remind'] === 'mute') return true;
  const d = P.dnd; if (!d || !d.on) return false;
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  const pm = s => { const a = String(s || '0:0').split(':'); return (+a[0] || 0) * 60 + (+a[1] || 0); };
  const f = pm(d.from), t = pm(d.to);
  return f <= t ? (m >= f && m < t) : (m >= f || m < t);
}

/* آخر 60 معرّف إشعار وصل هذا الجهاز (ذاكرة mf-np) */
async function seenPush(id) {
  try {
    const c = await caches.open('mf-np'), r = await c.match('/__ids');
    const a = r ? await r.json() : [];
    if (a.indexOf(id) >= 0) return true;
    a.push(id); await c.put('/__ids', new Response(JSON.stringify(a.slice(-60)), { headers: { 'Content-Type': 'application/json' } }));
    return false;
  } catch (err) { return false; }
}

self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) { p = {}; }
  const n = p.notification || (p.data && p.data.notification) || p.data || p;
  const title = n.title || 'الدوري الكويتي الممتاز';
  const body  = n.body  || n.message || '';
  const url   = (p.fcmOptions && p.fcmOptions.link) || (p.data && p.data.url) || n.click_action || '/';
  const ev    = (p.data && p.data.ev) || '';
  const id    = (p.data && p.data.id) || '';
  e.waitUntil((async () => {
    const P = await npPrefs();
    /* الحدث نفسه قد يصل مرتين (إرسال مباشر + موضوع، منصور 2026-11-07): نفس الوسم بلا تنبيه ثانٍ.
       لا نتجاهله كلياً — Safari يلغي الاشتراك إن وصل إشعار بلا عرض */
    const dup = id ? await seenPush(id) : false;
    /* صفحة مفتوحة ظاهرة: هي تشغّل الصوت المختار للحدث، فالإشعار نفسه صامت حتى لا يتداخل الصوتان */
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    /* صامت فقط إن كانت صفحة ظاهرة فتحت الصوت فعلاً — وإلا صوت النظام واهتزازه (كان الإشعار صامتاً والصفحة عاجزة عن التشغيل) */
    const seen = cs.some(c => c.visibilityState === 'visible' && AUDIO_OK.has(c.id));
    cs.forEach(c => { try { c.postMessage({ mfpush: { ev, title, body, url } }); } catch (err) {} });
    await self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: n.tag || (id ? 'mf-' + id : ('mf-' + (ev || 'x') + '-' + Date.now())),   /* كل حدث إشعار مستقل — لا يمحو الهدفُ الثاني الأول */
      renotify: !dup,
      vibrate: [200, 100, 200],   /* أندرويد/كروم — الآيفون يتبع إعدادات النظام */
      silent: dup || seen || npQuiet(P, ev),
      data: { url }
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    /* تبويب مفتوح على الموقع: نركّز عليه بدل فتح نسخة ثانية */
    for (const c of all) {
      if (c.url.indexOf(self.location.origin) === 0) {
        await c.focus();
        /* Safari (iPhone) بلا WindowClient.navigate: الصفحة نفسها تنتقل لصفحة المباراة عند وصول الرسالة */
        try { c.postMessage({ type: 'MF_OPEN', url }); } catch (er) {}
        if (c.navigate) { try { return await c.navigate(url); } catch (er) {} }
        return null;
      }
    }
    return clients.openWindow(url);
  })());
});
