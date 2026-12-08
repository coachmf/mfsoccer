/* احتساب الجولة تلقائياً على الخادم كل 5 دقائق (تدقيق 2026-11-09، الدفعة 3 — منصور: «اللعبة تدير نفسها»).
   لا يحتاج جهاز مدير مفتوحاً: إن اكتملت مباريات الجولة وبونصها (أو مرّت 18 ساعة) يحتسب نقاط الجميع على دفعات
   قابلة للاستئناف ثم يغلق الجولة ويفتح التالية. التفاصيل في lib/gw-core.js، والسجل في fantasy/<season>/meta/gwrun.
   عند الفشل يُرسل تنبيه لمنصور وحده (failed أدناه). */
'use strict';
const { accessToken } = require('./lib/google');
const { makeIO } = require('./lib/fsrest');
const core = require('./lib/gw-core');
const { notifyStaff, notifyMe } = require('./lib/staff-alert');
const xiAlert = require('./lib/xi-alert');
const gwPush = require('./lib/gw-push');

/* أعطال Firestore العابرة (429/50x/الشبكة) تُصلح نفسها في التشغيل التالي: لا تنبيه إلا بعد 5 تشغيلات فاشلة متتالية (10 دقائق)، ومرة في اليوم.
   العدّاد في meta/gwfail؛ «متتالية» = الفشل السابق قبل أقل من 3.5 دقيقة، فلا حاجة لقراءة أو تصفير عند النجاح. */
const FAIL = 'fantasy/2026-2027/meta/gwfail';
const TRANSIENT = /(^| )(429|50[0-4])( |$)|fetch failed|ETIMEDOUT|ECONNRESET|EAI_AGAIN|socket|timed? ?out/i;
async function failed(io, at, msg){
  const title = 'تنبيه للإدارة: تعذّر احتساب الجولة تلقائياً';
  if(!TRANSIENT.test(msg)) return notifyMe(at, `gwfail|${msg.slice(0, 60)}`, title, msg + ' — تُعاد المحاولة كل دقيقتين');
  const f = await io.get(FAIL), d = (f && f.data) || {}, now = Date.now();
  const n = (now - Date.parse(d.last || 0) < 3.5 * 60e3 ? (+d.n || 0) : 0) + 1;
  await io.commit([{ path:FAIL, data:{ n, last:new Date(now).toISOString(), msg }, mask:false }]);
  if(n < 5) return { quiet:n };
  const why = /(^| )429( |$)/.test(msg) ? 'قاعدة البيانات ترفض القراءة (429): غالباً انتهى الحد اليومي المجاني — راجع الدفع في Firebase' : msg;
  return notifyMe(at, `gwfail|transient|${new Date(now).toISOString().slice(0, 10)}`, title, why);
}

async function run(){
  const at = await accessToken('https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging');
  const io = makeIO(at);
  let r;
  try{ r = await core.step(io, { by:'server', budgetMs:18000 }); }
  catch(e){
    const msg = String(e && e.message || e).slice(0, 200);
    await failed(io, at, msg).catch(() => null);
    throw e;
  }
  /* الترتيب الحي للجولة الجارية (meta/liveboard) — فقط حين لا يوجد احتساب جارٍ في هذا التشغيل */
  if(r && r.idle && r.idle !== 'finished'){
    try{ r.live = await core.live(io); }catch(e){ r.live = { error:String(e && e.message || e).slice(0, 120) }; }
    /* تنبيه التشكيلة قبل الإغلاق بساعة (مصاب/موقوف/مباراة مؤجلة في الأساسيين) — مرة لكل جولة */
    if(r.live && r.live.idle === 'before deadline'){ try{ r.xi = await xiAlert.run(io, at); }catch(e){ r.xi = { error:String(e && e.message || e).slice(0, 120) }; } }
  }
  /* نتيجة كل مشترك بعد الاحتساب (مرة لكل جولة، خلال 24 ساعة من اكتماله) */
  if(r && (r.state === 'done' || r.idle)){ try{ const p = await gwPush.run(io, at); if(!p.idle) r.push = p; }catch(e){ r.push = { error:String(e && e.message || e).slice(0, 120) }; } }
  /* مراقب التأخير — تنبيه واحد لكل حالة (notifyStaff يمنع التكرار بالتوقيع) */
  try{ const W = await core.watch(io); for(const w of W) await notifyMe(at, w.sig, w.title, w.body).catch(() => null); if(W.length) r.watch = W.map(w => w.sig); }catch(e){}
  /* نبضة: آخر فحص للخادم ونتيجته — تظهر في لوحة الجولات فيُعرف أن الأتمتة تعمل */
  try{ await io.commit([{ path:'fantasy/2026-2027/meta/gwbeat', data:{ at:new Date().toISOString(), gw:r.gw||null, result:JSON.stringify(r).slice(0, 300) }, mask:false }]); }catch(e){}
  if(r.state === 'done') await notifyStaff(at, `gwdone|${r.gw}`, `احتُسبت الجولة ${r.gw} تلقائياً`,
    `${r.eligible} مشتركاً · المتوسط ${r.avg} · الأعلى ${r.high} · تغيّر سعر ${r.prices} لاعباً`).catch(() => null);
  return r;
}

exports.handler = async () => {
  try{ const r = await run(); console.log('fantasy-gw', JSON.stringify(r)); return { statusCode:200, body:JSON.stringify(r) }; }
  catch(e){ console.error('fantasy-gw failed', e); return { statusCode:500, body:String(e.message || e) }; }
};
exports._run = run;
