/* احتساب «تحدي التوقعات» أولاً بأول (منصور 2026-10-11: «ودنا تكون النقاط أول بأول»).
   كان جدول الجمهور (boards/{season}) لا يتحدث إلا حين يضغط المالك «احتسب» بعد نهاية الجولة،
   والقواعد تسمح للمالك وحده بكتابته. هنا نفس معادلة scoreRound في index.html بحساب الخدمة:
   المباريات المنتهية فقط من جولات الدوري (الجولة الحالية + آخر جولة محتسبة)، نتيجة مطابقة 5،
   اتجاه صحيح 2، هداف الجولة 3 — وإعادة الاحتساب لا تضاعف النقاط (نطرح القديم ونضيف الجديد).
   هداف الجولة (منصور 2026-10-20: «المفروض يكون اكثر واحد مسجل اهداف… احتسب كل الجولات»): صاحب أكثر الأهداف
   في الجولة وحده — يتساوى أكثر من لاعب فيُحسب للجميع، والأهداف العكسية لا تُحسب. RULE يُكتب في جدول الجمهور،
   وإن غاب أُعيد احتساب كل الجولات مرة واحدة بالقاعدة الجديدة.
   POST {idToken}  ← محرّر/مالك بعد حفظ مباراة (index.html يستدعيها تلقائياً).
   الدالة preds-score-cron تستدعي run() كل 10 دقائق احتياطاً. */
'use strict';
const { accessToken, verifyIdToken } = require('./lib/google');

const PROJECT = 'mfsoccer-c7ee4';
const SEASON = '2026-2027';
const OWNER = 'iiTgVfDryXNLb9IrOyLkkNMHDxq2';
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const PT_EXACT = 5, PT_RIGHT = 2, PT_SCORER = 3;
const RULE = 'top-scorer';
const LIVE = ['h1','ht','h2','e1','e2','etb','pso'];
const H = { 'Content-Type':'application/json; charset=utf-8', 'Access-Control-Allow-Origin':'https://mfsoccer.com',
  'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Cache-Control':'no-store' };
const out = (code, body) => ({ statusCode:code, headers:H, body:JSON.stringify(body) });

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
function enc(x){
  if(x === null || x === undefined) return { nullValue:null };
  if(typeof x === 'boolean') return { booleanValue:x };
  if(typeof x === 'number') return Number.isInteger(x) ? { integerValue:String(x) } : { doubleValue:x };
  if(typeof x === 'string') return { stringValue:x };
  if(Array.isArray(x)) return { arrayValue:{ values:x.map(enc) } };
  if(typeof x === 'object'){ const f = {}; for(const k in x) if(x[k] !== undefined) f[k] = enc(x[k]); return { mapValue:{ fields:f } }; }
  return { nullValue:null };
}

const compOf = x => x.comp || 'الدوري';
/* اسم الهداف للمقارنة — توقعات قديمة محفوظة برقم القميص «33-فيتور دا سيلفا» (نفس scKey في index.html) */
const scKey = n => String(n || '').replace(/^\s*\d+\s*[-–]\s*/, '').replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
/* هداف الجولة = صاحب أكثر الأهداف (بلا العكسية)؛ التعادل يُحسب للجميع */
function topScorers(goals){
  const n = {};
  goals.forEach(g => { if(g.og || !g.p) return; const k = scKey(g.p); n[k] = (n[k] || 0) + 1; });
  const mx = Math.max(0, ...Object.values(n));
  return new Set(mx ? Object.keys(n).filter(k => n[k] === mx) : []);
}
/* موعد المباراة بتوقيت الكويت (+03:00) */
function kickoff(m){
  if(!m.date) return null;
  const t = /^\d{1,2}:\d{2}$/.test(String(m.time || '')) ? m.time.padStart(5, '0') : '23:59';
  const ms = Date.parse(`${m.date}T${t}:00+03:00`);
  return isNaN(ms) ? null : ms;
}
/* منتهية فقط — لا تُحتسب نتيجة مباراة جارية. «ft» حاسمة؛ المباريات القديمة بلا حالة تُعدّ منتهية
   بعد ساعتين من موعدها إن سُجّل لها هدف أو تشكيلة؛ حالة شوط عالقة بعد 6 ساعات تُعدّ منتهية */
function finished(m, d){
  if(m.status === 'ft') return true;
  if(m.status === 'pre') return false;
  const k = kickoff(m); if(k === null) return false;
  if(LIVE.includes(m.status)) return Date.now() > k + 6*3600e3;
  if(Date.now() < k + 2*3600e3) return false;
  const r = +m.round, c = compOf(m);
  const hasGoal = (d.goals || []).some(g => +g.r === r && compOf(g) === c && (g.sc === m.home || g.sc === m.away));
  const hasXI = (d.lineups || []).some(x => +x.r === r && compOf(x) === c && (x.club === m.home || x.club === m.away));
  return hasGoal || hasXI;
}
/* انطلقت (منصور 2026-10-18، طلب مشجع: «تحطون توقعات اللاعبين لمن المباراة تبلش… للمصداقية»): التوقعات تُنشر من أول صافرة في الجولة */
function started(m){
  if(m.status === 'ft' || LIVE.includes(m.status)) return true;
  if(m.status === 'pre') return false;
  const k = kickoff(m); return k !== null && Date.now() >= k;
}

/* المؤجلة تُتوقَّع وتُحتسب في جولة موعدها الجديد مثل الفانتسي (منصور 2026-12-08: العربي×السالمية والقادسية×الساحل ج5 والكويت×كاظمة ج7 ← الجولة 11):
   بعيدة أكثر من 4 أيام عن منتصف جولتها ← آخر جولة بدأت قبل موعدها. من الجولة 11 فقط، فلا تتغير جولات محتسبة. نفس الدالة في index.html */
const PRED_MOVE_FROM = 11;
function predRoundMap(matches){
  const L = (matches||[]).filter(m=>(m.comp||"الدوري")==="الدوري" && +m.round), by = {}, day = m=>Date.parse(String(m.date||"").slice(0,10)+"T12:00:00Z"), D = 864e5;
  L.forEach(m=>{ const t = day(m); if(!isNaN(t)) (by[+m.round] = by[+m.round]||[]).push(t); });
  const win = {}; Object.keys(by).forEach(r=>{ const a = by[r].sort((x,y)=>x-y), med = a[Math.floor(a.length/2)]; win[r] = {med, start:Math.min(...a.filter(t=>Math.abs(t-med)<=4*D))}; });
  const rounds = Object.keys(win).map(Number).sort((a,b)=>a-b);
  return m=>{ const r = +m.round||0, t = day(m), w = win[r];
    if(isNaN(t) || !w || Math.abs(t-w.med)<=4*D) return r;
    let g = r; rounds.forEach(n=>{ if(win[n].start<=t) g = n; });
    return g>=PRED_MOVE_FROM ? g : r; };
}

async function get(path, auth){
  const r = await fetch(`${DOCS}/${path}`, { headers:auth });
  if(r.status === 404) return null;
  if(!r.ok) throw new Error(`read ${path} ${r.status}`);
  return fields((await r.json()).fields);
}
async function predsOf(rk, auth){
  const r = await fetch(`${DOCS}:runQuery`, { method:'POST', headers:{ ...auth, 'Content-Type':'application/json' },
    body: JSON.stringify({ structuredQuery:{ from:[{ collectionId:'preds' }],
      where:{ fieldFilter:{ field:{ fieldPath:'rk' }, op:'EQUAL', value:{ stringValue:rk } } } } }) });
  if(!r.ok) throw new Error('preds ' + r.status);
  return (await r.json()).filter(x => x.document).map(x => fields(x.document.fields));
}

async function run(){
  const at = await accessToken('https://www.googleapis.com/auth/datastore');
  const auth = { Authorization:'Bearer ' + at };
  const [season, board, cur] = await Promise.all([get(`seasons/${SEASON}`, auth), get(`boards/${SEASON}`, auth), get('rounds/current', auth)]);
  if(!season) throw new Error('season missing');
  const curR = cur && +cur.round || 0;
  const lastR = board && +board.lastRound || 0;
  const all = !(board && board.rule === RULE);   /* قاعدة جديدة لم تُطبّق بعد: كل الجولات المحتسبة سابقاً مرة واحدة */
  const done = all ? Object.values((board && board.rows) || {}).flatMap(x => Object.keys(x.r || {}).map(Number)) : [];
  const rounds = [...new Set([...done, lastR, curR].filter(Boolean))].sort((a, b) => a - b);
  const rows = (board && board.rows) ? JSON.parse(JSON.stringify(board.rows)) : {};
  let lastRound = lastR, lastMonth = board && board.lastMonth || '', scored = [], changed = all;
  const picksDocs = {};
  const prOf = predRoundMap(season.matches);

  for(const r of rounds){
    const rms = (season.matches || []).filter(m => compOf(m) === 'الدوري' && prOf(m) === r);
    const ms = rms.filter(m => finished(m, season));
    if(!ms.length && !rms.some(started)) continue;   /* لا نتيجة بعد لكن الجولة انطلقت: ننشر التوقعات وحدها بلا احتساب */
    const scoreIt = ms.length > 0;
    const actual = {}; ms.forEach(m => actual[m.home + '|' + m.away] = [+m.hg || 0, +m.ag || 0]);
    /* هداف الجولة: صاحب أكثر الأهداف في المباريات المنتهية فقط */
    const scorers = topScorers((season.goals || []).filter(g => compOf(g) === 'الدوري'
      && ms.some(m => +m.round === +g.r && ((m.home === g.sc && m.away === g.cd) || (m.home === g.cd && m.away === g.sc)))));
    const month = String((ms[0] || rms[0]).date || '').slice(0, 7);
    const preds = await predsOf(`${SEASON}_${r}`, auth);
    const pub = {};   /* توقعات كل مشترك — تظهر في بروفايله (boards/{season}_p{round})؛ الجولة مقفلة فلا ضرر من نشرها */
    preds.forEach(p => {
      if(!p || !p.uid) return;
      let pts = 0;
      Object.entries(p.picks || {}).forEach(([k, v]) => {
        const a = actual[k]; if(!a) return;
        const ph = +v[0] || 0, pa = +v[1] || 0;
        if(ph === a[0] && pa === a[1]) pts += PT_EXACT;
        else if(Math.sign(ph - pa) === Math.sign(a[0] - a[1])) pts += PT_RIGHT;
      });
      const scOk = !!(p.scorer && scorers.has(scKey(p.scorer)));
      if(scOk) pts += PT_SCORER;
      if(!(rows[p.uid] && rows[p.uid].h)) pub[p.uid] = { n:p.name || 'مشترك', pk:p.picks || {}, sc:p.scorer || '', scOk, pts };
      if(!scoreIt) return;
      const row = rows[p.uid] || { n:p.name || 'مشترك', t:0, r:{}, m:{} };
      row.n = p.name || row.n;
      row.r = row.r || {}; row.m = row.m || {};
      const prev = +row.r[r] || 0;
      if(prev !== pts || row.r[r] === undefined) changed = true;
      row.r[r] = pts;
      row.m[month] = Math.max(0, (+row.m[month] || 0) - prev + pts);
      row.t = Math.max(0, (+row.t || 0) - prev + pts);
      rows[p.uid] = row;
    });
    picksDocs[r] = { r, res:actual, rows:pub, updated:new Date().toISOString() };
    if(!scoreIt) continue;
    scored.push({ round:r, matches:ms.length, preds:preds.length });
    if(r >= lastRound){ lastRound = r; lastMonth = month; }
  }
  let relock = null; try{ relock = await syncLock(season, cur, auth); }catch(e){ relock = { error:String(e.message || e).slice(0, 120) }; }
  if(relock) console.log('preds lock', JSON.stringify(relock));
  const opened = await openNext(season, cur, auth);
  let fans = null; try{ fans = await openFansVote(season, auth); }catch(e){ fans = { error:String(e.message || e).slice(0, 120) }; }
  /* توقعات الجولات المنطلقة/المحتسبة (للبروفايلات وصفحة المباراة) — تُكتب كل مرة تتغير فيها النقاط أو النتائج أو لم تُنشر بعد */
  for(const r in picksDocs){
    const ex = await get(`boards/${SEASON}_p${r}`, auth);
    if(ex && !changed && Object.keys(ex.rows || {}).length === Object.keys(picksDocs[r].rows).length
       && JSON.stringify(ex.res || {}) === JSON.stringify(picksDocs[r].res)) continue;
    const pw = await fetch(`${DOCS}/boards/${SEASON}_p${r}`, { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' },
      body: JSON.stringify({ fields:enc(picksDocs[r]).mapValue.fields }) });
    if(!pw.ok) console.warn('write picks', r, pw.status);
  }
  if(!scored.length) return { ok:true, scored, written:false, opened, fans, published:Object.keys(picksDocs) };
  if(!changed && lastRound === lastR) return { ok:true, scored, written:false, opened, fans };
  const body = { rows, lastRound, lastMonth, rule:RULE, updated:new Date().toISOString() };
  const w = await fetch(`${DOCS}/boards/${SEASON}`, { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' },
    body: JSON.stringify({ fields:enc(body).mapValue.fields }) });
  if(!w.ok) throw new Error('write board ' + w.status + ' ' + (await w.text()).slice(0, 200));
  return { ok:true, scored, written:true, lastRound, opened, fans };
}

/* إقفال الجولة المفتوحة تلقائياً يتبع جدول الموقع (2026-12-08): جولة فُتحت قبل تحديد وقت مبارياتها تأخذ 23:59، فإن كُتب الوقت
   أو تغيّر موعد أول مباراة يتعدّل الإقفال. ما فتحه المدير يدوياً (بلا auto) لا يُلمس، ولا تُفتح جولة أُقفلت. */
async function syncLock(season, cur, auth){
  if(!cur || !cur.rk || cur.open === false) return null;
  const d = await get(`rounds/${cur.rk}`, auth);
  if(!d || d.auto !== true || d.open !== true) return null;
  const was = Date.parse(d.lockAt); if(!(Date.now() < was)) return null;
  const prOf = predRoundMap(season.matches);
  const ks = (season.matches || []).filter(m => compOf(m) === 'الدوري' && prOf(m) === +cur.round).map(kickoff).filter(k => k !== null);
  const first = ks.length ? Math.min(...ks) : null;
  if(first === null || first === was) return null;
  const iso = new Date(first).toISOString();
  const w = await fetch(`${DOCS}/rounds/${cur.rk}?updateMask.fieldPaths=lockAt&updateMask.fieldPaths=lockLabel`, { method:'PATCH',
    headers:{ ...auth, 'Content-Type':'application/json' }, body:JSON.stringify({ fields:{ lockAt:{ timestampValue:iso }, lockLabel:{ stringValue:iso } } }) });
  if(!w.ok) throw new Error('lock ' + w.status);
  return { round:+cur.round, lockAt:iso };
}

/* فتح توقعات الجولة التالية تلقائياً (منصور 2026-10-11: «بعد اخر مباره بالجوله… ينحسب و يفتح توقعات الجوله الي بعدها»).
   الجولة الحالية «انتهت» إذا انتهت كل مبارياتها التي موعدها قبل أول مباراة في الجولة التالية (المؤجلة لما بعدها لا توقفها).
   الإقفال = أول مباراة في الجولة التالية. لا نغيّر شيئاً إن كانت التالية مفتوحة أصلاً. */
async function openNext(season, cur, auth){
  const curR = cur && +cur.round || 0;
  if(!curR) return null;
  const league = (season.matches || []).filter(m => compOf(m) === 'الدوري');
  const nextR = curR + 1, prOf = predRoundMap(season.matches);
  const nextMs = league.filter(m => prOf(m) === nextR).map(m => ({ m, k:kickoff(m) })).filter(x => x.k !== null).sort((a, b) => a.k - b.k);
  if(!nextMs.length) return null;
  const firstNext = nextMs[0].k;
  if(Date.now() >= firstNext) return null;                       /* فات موعدها — لا نفتح جولة مقفلة */
  const curMs = league.filter(m => prOf(m) === curR);
  const pending = curMs.filter(m => { const k = kickoff(m); return k !== null && k < firstNext && !finished(m, season); });
  if(!curMs.length || pending.length) return null;
  const rk = `${SEASON}_${nextR}`;
  const month = String(nextMs[0].m.date || '').slice(0, 7);
  const lockISO = new Date(firstNext).toISOString();
  const doc = { fields:{ round:{ integerValue:String(nextR) }, month:{ stringValue:month }, open:{ booleanValue:true },
    lockAt:{ timestampValue:lockISO }, lockLabel:{ stringValue:lockISO }, auto:{ booleanValue:true } } };
  const w1 = await fetch(`${DOCS}/rounds/${rk}`, { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' }, body:JSON.stringify(doc) });
  if(!w1.ok) throw new Error('open round ' + w1.status);
  const w2 = await fetch(`${DOCS}/rounds/current`, { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' },
    body:JSON.stringify({ fields:{ rk:{ stringValue:rk }, round:{ integerValue:String(nextR) }, open:{ booleanValue:true } } }) });
  if(!w2.ok) throw new Error('current round ' + w2.status);
  return { round:nextR, lockAt:lockISO };
}

/* فتح تصويت «تشكيلة الجمهور» تلقائياً (منصور 2026-12-06: «تشكيلة الجمهور مافتح… قلنا تلقائياً المفروض يفتح»).
   كان الفتح يدوياً من لوحة الإدارة فقط. الآن: آخر جولة دوري لُعبت كل مبارياتها (نفس roundPlayed في index.html: المؤجلة لما بعد
   آخر مباراة ملعوبة بأكثر من 7 أيام لا تمنع) ولا يوجد لها صف في tots ← يُضاف صف مفتوح + قفل الخادم totlock.
   صف موجود (مفتوح أو مغلق أو معتمد) لا يُلمس أبداً — الإغلاق والاعتماد يبقيان يدويين. الكتابة مشروطة بنسخة المستند. */
const VOTE_FROM_ROUND = 3;
async function openFansVote(season, auth){
  const league = (season.matches || []).filter(m => compOf(m) === 'الدوري');
  const played = r => {
    const ms = league.filter(m => (+m.round || 0) === r && (kickoff(m) !== null || finished(m, season)));
    const done = ms.filter(m => finished(m, season)); if(!ms.length || !done.length) return false;
    const last = Math.max(...done.map(m => kickoff(m) || 0));
    return ms.every(m => finished(m, season) || ((kickoff(m) || 0) - last > 7*864e5));
  };
  const rounds = [...new Set(league.map(m => +m.round || 0))].filter(r => r >= VOTE_FROM_ROUND).sort((a, b) => b - a);
  const r = rounds.find(played); if(!r) return null;
  if((season.tots || []).some(t => +t.r === r && (t.comp || 'الدوري') === 'الدوري')) return null;
  const raw = await fetch(`${DOCS}/seasons/${SEASON}?mask.fieldPaths=tots`, { headers:auth });
  if(!raw.ok) throw new Error('tots read ' + raw.status);
  const d = await raw.json(), tots = (fields(d.fields).tots) || [];
  if(tots.some(t => +t.r === r && (t.comp || 'الدوري') === 'الدوري')) return null;
  tots.push({ r, comp:'الدوري', open:true, done:false, auto:true });
  const w = await fetch(`${DOCS}/seasons/${SEASON}?updateMask.fieldPaths=tots&currentDocument.updateTime=${encodeURIComponent(d.updateTime)}`,
    { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' }, body:JSON.stringify({ fields:{ tots:enc(tots) } }) });
  if(!w.ok){ if(w.status === 400 || w.status === 409 || w.status === 412) return { round:r, retry:true }; throw new Error('tots write ' + w.status); }
  const key = encodeURIComponent(`${r}|الدوري`);
  const l = await fetch(`${DOCS}/totlock/${key}`, { method:'PATCH', headers:{ ...auth, 'Content-Type':'application/json' },
    body:JSON.stringify({ fields:enc({ open:true, r, comp:'الدوري', at:new Date().toISOString(), auto:true }).mapValue.fields }) });
  if(!l.ok) throw new Error('totlock ' + l.status);
  return { round:r, opened:true };
}

async function isStaff(uid, auth){
  if(uid === OWNER) return true;
  const s = await get('seasons/staff', auth);
  const m = s && s.members && s.members[uid];
  return !!(m && m.role === 'editor' && m.active === true);
}

exports.run = run;
exports._openFansVote = openFansVote;
exports._openNext = openNext;
exports._map = predRoundMap;
exports.handler = async (event) => {
  if(event.httpMethod === 'OPTIONS') return { statusCode:204, headers:H, body:'' };
  if(event.httpMethod !== 'POST') return out(405, { ok:false, err:'POST فقط' });
  let b; try{ b = JSON.parse(event.body || '{}'); }catch(e){ return out(400, { ok:false, err:'جسم غير صالح' }); }
  let uid;
  try{ uid = await verifyIdToken(b.idToken, PROJECT); }catch(e){ return out(401, { ok:false, err:String(e.message || e) }); }
  try{
    const at = await accessToken('https://www.googleapis.com/auth/datastore');
    if(!(await isStaff(uid, { Authorization:'Bearer ' + at }))) return out(403, { ok:false, err:'للمحررين فقط' });
    return out(200, await run());
  }catch(e){ return out(500, { ok:false, err:String(e.message || e) }); }
};
