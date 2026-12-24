/* حماية روابط البيانات العامة + سجل القرّاء (منصور 2026-12-24: «هل ستادو مربوط فينا؟»).
   1) المنع: طلب من صفحة موقع آخر (Sec-Fetch-Site: cross-site أو Origin/Referer غير نطاقنا) ← 403.
   2) السجل: كل قارئ ليس صفحةً من موقعنا (تطبيق آخر، سكربت، موقع محجوب) يُسجَّل في apilog — عنوان الشبكة
      مقصوص (بلا آخر خانة)، الدولة، اسم البرنامج، وماذا قرأ. لا يُمنع من لا يكشف نفسه: نراه في السجل أولاً.
   الزائر العادي لا يُسجَّل ولا يُؤخَّر. Netlify-Vary يفصل نسخة CDN لصفحاتنا عن غيرها، فالغريب لا يأخذ نسخة
   زوارنا دون أن يمرّ من هنا؛ والدالة لا تعمل إلا عند تجدّد النسخة، فالعدد في السجل حدّ أدنى لا عدد دقيق.
   apilog لا تقرؤه إلا دالة readers.js (القواعد تمنع كل ما لم يُذكر). */
'use strict';
const crypto = require('crypto');
const { accessToken } = require('./google');
const { BASE, PROJECT, enc } = require('./fsrest');

/* المنع مطفأ: منصور 2026-12-24 «لا ترفع الحماية بس أبي أشوف السجل». لا تُشغَّل إلا بطلبه. */
const BLOCK = false;
const VARY = 'query,header=Sec-Fetch-Site';
const OURS = /^(www\.)?mfsoccer\.com$|^([a-z0-9-]+--)?mfsoccer[a-z0-9-]*\.netlify\.app$|^localhost$|^127\.0\.0\.1$/i;
const host = u => { try{ return new URL(u).hostname; }catch(e){ return ''; } };
const low = h => { const o = {}; for(const k in (h || {})) o[k.toLowerCase()] = String(h[k] == null ? '' : h[k]); return o; };

/* own = صفحة من موقعنا، foreign = موقع آخر مؤكد، unknown = لا يقول من هو (تطبيق أو سكربت) */
function classify(headers){
  const h = low(headers), site = h['sec-fetch-site'] || '', from = host(h.origin) || host(h.referer);
  if(site === 'cross-site' || (from && !OURS.test(from)) || h.origin === 'null') return { kind:'foreign', from };
  if(site === 'same-origin' || site === 'same-site' || from) return { kind:'own', from };
  return { kind:'unknown', from:'' };
}
function cutIp(ip){
  ip = String(ip || '').split(',')[0].trim();
  if(/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.replace(/\.\d+$/, '.x');
  return ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + '::x' : '';
}
function country(h){
  try{ const g = JSON.parse(Buffer.from(h['x-nf-geo'] || '', 'base64').toString('utf8')); return (g.country && g.country.code) || ''; }catch(e){ return h['x-country'] || ''; }
}
const kuwaitDay = t => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

const HELD = new Map();   /* عدّ مؤجل في الذاكرة: كتابة واحدة لكل قارئ كل 10 دقائق لكل نسخة دالة */
const EVERY = 10 * 60e3;
async function log(event, kind, from, blocked, now){
  const h = low(event.headers), ua = (h['user-agent'] || '').slice(0, 160), ip = cutIp(h['x-nf-client-connection-ip'] || h['x-forwarded-for']);
  const what = String(event.path || '').replace(/^\/(\.netlify\/functions|api)\//, '').replace(/[^\w~/.-]/g, '').slice(0, 60);
  const day = kuwaitDay(now), key = day + '_' + crypto.createHash('sha256').update([ua, ip, from].join('|')).digest('hex').slice(0, 14);
  const c = HELD.get(key) || { n:0, at:0, what:new Set() }; c.n++; c.what.add(what);
  if(HELD.size > 400) HELD.clear();
  HELD.set(key, c);
  if(now - c.at < EVERY) return false;
  const n = c.n, list = [...c.what]; c.n = 0; c.at = now; c.what = new Set();
  const doc = `projects/${PROJECT}/databases/(default)/documents/apilog/${key}`;
  const data = { day, ua, ip, country: country(h), from, kind, blocked, last: now };
  const at = await accessToken('https://www.googleapis.com/auth/datastore');
  const r = await fetch(`${BASE}:commit`, { method:'POST', headers:{ Authorization:'Bearer ' + at, 'Content-Type':'application/json' }, signal: AbortSignal.timeout(2500),
    body: JSON.stringify({ writes:[{ update:{ name:doc, fields: enc(data).mapValue.fields }, updateMask:{ fieldPaths:Object.keys(data) },
      updateTransforms:[ { fieldPath:'n', increment:{ integerValue:String(n) } }, { fieldPath:'what', appendMissingElements: enc(list).arrayValue } ] }] }) });
  return r.ok;
}

function guard(handler){
  return async (event, ctx) => {
    let c = { kind:'own', from:'' };
    try{ c = classify(event.headers); }catch(e){}
    if(c.kind !== 'own'){ try{ await log(event, c.kind, c.from, BLOCK && c.kind === 'foreign', Date.now()); }catch(e){ /* السجل لا يوقف القراءة */ } }
    if(BLOCK && c.kind === 'foreign') return { statusCode:403, headers:{ 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'Netlify-Vary':VARY }, body:'{"err":"forbidden"}' };
    const res = await handler(event, ctx);
    if(res && res.headers){ if(BLOCK) delete res.headers['Access-Control-Allow-Origin']; res.headers['Netlify-Vary'] = VARY; }
    return res;
  };
}
module.exports = { guard, classify, cutIp, log, VARY };
