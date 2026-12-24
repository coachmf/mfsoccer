/* فرز الأصوات من CDN (منصور 2026-12-09) — سبب نفاد حصة قراءات Firestore.
   كان كل زائر على صفحة مباراة يستعلم مجموعة motm كاملة **كل دقيقة** (MOTM_FRESH=60s)،
   ومثله tots لتشكيلة الجولة. التكلفة = مصوّتين × زوار × دقائق: مباراة فيها 150 صوتاً
   و20 زائراً لعشر دقائق = 30 ألف قراءة من مباراة واحدة. تجاوزنا 50 ألف/يوم يومي 8 و9 ديسمبر.
   الآن قراءة واحدة لكل تفويت كاش على CDN يتقاسمها كل الزوار.

   الاستخدام:
     /api/votes/motm/<mid>   ← {at, n, rows:[{n, c, ts}]}        أصوات أفضل لاعب في مباراة
     /api/votes/tots/<rk>    ← {at, n, rows:[{name, f, ts, xi, best, gk, coach, goal}]}

   uid محجوب: الصفحة لا تحتاجه في الفرز، وصوت المستخدم نفسه يُقرأ من مستنده وحده
   (قراءة واحدة لمن سجّل دخوله فقط) بدل تنزيل كل المصوّتين لمعرفة صوته. */
'use strict';
const { accessToken } = require('./lib/google');

const PROJECT = 'mfsoccer-c7ee4';
const API_KEY = 'AIzaSyD_ZzAE4HEKPIuAKCmta8tzN5KOa8IUfuo';   /* نفس المفتاح العام في الصفحة */
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const json = { 'Content-Type':'application/json; charset=utf-8' };

/* معرّفات المباراة والجولة كما تبنيها الصفحة — نرفض ما عداها */
const OK_MID = /^[0-9A-Za-z_~|؀-ۿ -]{1,120}$/;

function val(v){
  if(!v || typeof v !== 'object') return null;
  if('stringValue'  in v) return v.stringValue;
  if('integerValue' in v) return Number(v.integerValue);
  if('doubleValue'  in v) return Number(v.doubleValue);
  if('booleanValue' in v) return v.booleanValue;
  if('nullValue'    in v) return null;
  if('timestampValue' in v) return v.timestampValue;
  if('mapValue'     in v) return fields(v.mapValue.fields);
  if('arrayValue'   in v) return (v.arrayValue.values || []).map(val);
  return null;
}
function fields(f){ const o = {}; for(const k in (f || {})) o[k] = val(f[k]); return o; }

const fail = (code, body) => ({ statusCode:code, headers:{ ...json, 'Cache-Control':'no-store' }, body: JSON.stringify(body) });

let token = null;
/* المفتاح العام أولاً؛ وإذا رُفض (حصة/صلاحية) نعيد المحاولة بحساب الخدمة */
async function runQuery(body){
  const post = (hdr) => fetch(`${BASE}:runQuery` + (hdr ? '' : '?key=' + API_KEY),
    { method:'POST', headers:{ ...json, ...(hdr || {}) }, body: JSON.stringify(body) });
  let r = await post(null);
  if(r.status === 429 || r.status === 403){
    try{
      token = token || await accessToken('https://www.googleapis.com/auth/datastore');
      r = await post({ Authorization:'Bearer ' + token });
    }catch(e){}
  }
  return r;
}

const QUERY = {
  motm: { coll:'motm', field:'mid', select:['n','c','ts'] },
  tots: { coll:'tots', field:'rk', select:['name','f','ts','xi','best','gk','coach','goal'] },
  awards: { coll:'awardvotes', field:'sid', select:['picks','ts'] },   /* جوائز الموسم (awards.js) */
};

exports.handler = async (event) => {
  const parts = (event.path || '').split('/api/votes/')[1] || '';
  const [kind, ...rest] = parts.split('/');
  const id = decodeURIComponent(rest.join('/'));
  const q = QUERY[kind];
  if(!q) return fail(400, { err:'bad kind' });
  if(!id || !OK_MID.test(id)) return fail(400, { err:'bad id' });

  try{
    const r = await runQuery({ structuredQuery:{
      from: [{ collectionId: q.coll }],
      where: { fieldFilter: { field:{ fieldPath:q.field }, op:'EQUAL', value:{ stringValue:id } } },
      select: { fields: q.select.map(f => ({ fieldPath:f })) },
      limit: 3000,
    } });
    if(!r.ok) return fail(502, { err:r.status });
    const out = (await r.json()).filter(x => x && x.document).map(x => fields(x.document.fields));
    return { statusCode:200, headers:{ ...json,
        'Cache-Control':'public, max-age=0, must-revalidate',
        /* دقيقتان طزاجة (الأصوات لا تتغيّر أسرع من ذلك بما يهمّ العارض)، وصمود يوم
           كامل عند عجز الخادم بدل 502 — انظر fantasy.js */
        'Netlify-CDN-Cache-Control':'public, durable, s-maxage=120, stale-while-revalidate=86400' },
      body: JSON.stringify({ at:new Date().toISOString(), n:out.length, rows:out }) };
  }catch(e){ return fail(502, { err:String(e.message || e).slice(0, 200) }); }
};
