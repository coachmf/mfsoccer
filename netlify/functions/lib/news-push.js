/* إشعار لكل خبر ينزل في «الأخبار» (منصور 2026-12-07: «اي شي ينزل بالاخبار يطلع اشعار للناس»).
   يناديه push-vote-cron كل دقيقة. المصدر فهرس المنشور seasons/news، فيغطي النشر من اللوحة والمجدول وأي طريق آخر.
   · مهلة 3 دقائق بعد أول ظهور: خبر أُلغي نشره خلالها لا يُرسل عنه شيء.
   · كل خبر مرة واحدة: التعديل أو التثبيت أو إعادة النشر لا ترسل ثانية (pushlog/news.sent).
   · يُحجز الخبر في السجل قبل الإرسال وبشرط updateTime: فشل الكتابة أو تداخل تشغيلين = لا إرسال، لا تكرار.
   · أول تشغيل يعتبر كل المنشور سابقاً مُرسلاً. أكثر من 3 أخبار معاً = إشعار واحد يجمعها.
   المستلمون: من اختار «أخبار وإعلانات MF SOCCER» (gen، مفعّل افتراضياً) والأجهزة القديمة (all). */
'use strict';
const REG = require('./reg');

const PROJECT = 'mfsoccer-c7ee4';
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const WAIT = 3 * 60e3, GIVE_UP = 60 * 60e3, MAX_SINGLE = 3;
const COND = "'all' in topics || 'gen' in topics";
const SITE = 'https://mfsoccer.com/';
const FIRST = 'mxdir1v6uhy1bjca';   /* خبر سفيكو نزل قبل تشغيل الميزة: يُرسل إشعاره عند أول تشغيل (منصور 2026-12-08) */

const str = v => (v && typeof v.stringValue === 'string') ? v.stringValue : '';
const arr = v => ((v && v.arrayValue && v.arrayValue.values) || []);
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if(s.length <= n) return s;
  const t = s.slice(0, n - 1), i = t.lastIndexOf(' '); return (i > n * .6 ? t.slice(0, i) : t) + '…'; };

async function run(at, now){
  now = now || Date.now();
  const H = { Authorization:'Bearer ' + at };
  const read = async p => { const r = await fetch(`${DOCS}/${p}`, { headers:H });
    if(r.status === 404) return null; if(!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };

  const idx = await read('seasons/news');
  if(!idx || !idx.fields || !idx.fields.items) return { ok:true, skip:'no index' };
  const items = arr(idx.fields.items).map(v => { const f = (v.mapValue && v.mapValue.fields) || {};
    return { id:str(f.id), title:str(f.title), sub:str(f.sub), pub:str(f.pub) }; }).filter(x => x.id && x.title);
  const due = x => { const t = Date.parse(x.pub); return !isFinite(t) || t <= now; };   /* المجدول ينتظر موعده */

  const log = await read('pushlog/news');   /* خطأ القراءة يوقف التشغيل ولا يُعامل كأول مرة */
  const first = !log;
  const sent = new Set(arr(log && log.fields && log.fields.sent).map(str));
  const seen = new Map(arr(log && log.fields && log.fields.seen).map(str).map(s => { const i = s.lastIndexOf('@'); return [s.slice(0, i), +s.slice(i + 1)]; }));
  let stamp = log && log.updateTime;

  const save = async () => {
    const live = new Set(items.map(x => x.id)), all = [...sent];
    const keep = all.filter(i => !live.has(i)).slice(-400).concat(all.filter(i => live.has(i)));
    const A = a => ({ arrayValue:{ values:a.map(x => ({ stringValue:x })) } });
    const pre = stamp ? 'currentDocument.updateTime=' + encodeURIComponent(stamp) : 'currentDocument.exists=false';
    const r = await fetch(`${DOCS}/pushlog/news?${pre}`, { method:'PATCH', headers:{ ...H, 'Content-Type':'application/json' },
      body: JSON.stringify({ fields:{ sent:A(keep), seen:A([...seen].map(([i, t]) => i + '@' + t)), updated:{ stringValue:new Date(now).toISOString() } } }) });
    if(!r.ok) throw new Error('pushlog/news write ' + r.status);
    stamp = (await r.json()).updateTime;
  };

  if(first){ items.filter(x => due(x) && x.id !== FIRST).forEach(x => sent.add(x.id)); await save(); return { ok:true, first:true, n:sent.size }; }

  let changed = false;
  const fresh = items.filter(x => due(x) && !sent.has(x.id)), ids = new Set(fresh.map(x => x.id));
  fresh.forEach(x => { if(!seen.has(x.id)){ seen.set(x.id, now); changed = true; } });
  [...seen.keys()].forEach(i => { if(!ids.has(i)){ seen.delete(i); changed = true; } });   /* أُلغي نشره قبل الإرسال */

  const ripe = fresh.filter(x => now - seen.get(x.id) >= WAIT);
  const late = ripe.filter(x => now - seen.get(x.id) > GIVE_UP), go = ripe.filter(x => !late.includes(x));
  const since = new Map(go.map(x => [x.id, seen.get(x.id)]));
  ripe.forEach(x => { sent.add(x.id); seen.delete(x.id); changed = true; });
  if(changed) await save();
  if(!go.length) return { ok:true, waiting:seen.size, late:late.length, sent:[] };

  const batches = go.length > MAX_SINGLE
    ? [{ ids:go.map(x => x.id), title:'أخبار جديدة في MF SOCCER', body:cut(go.map(x => x.title).join(' · '), 170), url:SITE + '#news' }]
    : go.map(x => ({ ids:[x.id], title:cut(x.title, 110), body:cut(x.sub, 170), url:SITE + '#news/a/' + encodeURIComponent(x.id) }));
  const done = [], failed = [];
  for(const b of batches) ((await send(at, b, now)) ? done : failed).push(...b.ids);
  /* لم يصل لأحد: يعود للانتظار بوقته الأصلي فيُعاد في الدقيقة التالية (حتى ساعة) */
  if(failed.length){ failed.forEach(i => { sent.delete(i); seen.set(i, since.get(i)); }); await save(); }
  return { ok:!failed.length, waiting:seen.size, late:late.length, sent:done, failed };
}

async function send(at, b, now){
  const msg = { notification:{ title:b.title, body:b.body }, data:{ ev:'gen', url:b.url, id:'n' + b.ids[0] },
    apns:{ headers:{ 'apns-priority':'10', 'apns-push-type':'alert', 'apns-expiration':String(Math.floor(now / 1000) + 3600) }, payload:{ aps:{ sound:'default' } } } };
  let ok = false;
  try{
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, { method:'POST',
      headers:{ Authorization:'Bearer ' + at, 'Content-Type':'application/json' },
      body: JSON.stringify({ message:{ condition:COND, ...msg, android:{ priority:'HIGH', notification:{ sound:'default' } }, webpush:{ fcm_options:{ link:b.url } } } }) });
    if(r.ok) ok = true; else console.error('news send', r.status, (await r.text()).slice(0, 200));
  }catch(e){ console.error('news send', e && e.message); }
  /* تطبيق الآيفون خارج المواضيع: يصله مباشرة (x) كما في إشعارات التصويت */
  try{ const d = await REG.sendDirect(at, PROJECT, [{ condition:COND }], msg, x => x.x); if(d.ok) ok = true; }
  catch(e){ console.error('news direct', e && e.message); }
  return ok;
}
module.exports = { run, cut, WAIT };
