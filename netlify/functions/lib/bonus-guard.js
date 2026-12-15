/* حارس البونص على الخادم (منصور 2026-12-15: «لازم نتأكد ان ما يتكرر… تأكد من كل المباريات ولا يتكرر هالغلط»).
   يعمل مع match-audit-cron كل 10 دقائق بحساب الخدمة:
   - كل مباراة منتهية في الجولة الحالية والسابقة ولها 3 بونص ← نسخة احتياطية في meta/bonusbak (تتحدث إن غيّر المدير البونص).
   - مباراة كان لها بونص في النسخة الاحتياطية وصارت بلا بونص (أو ناقص) على الخادم ← يرجعه تلقائياً بنفس محرك الفانتسي
     (genMatchStats + finalizeGWStats فتعود نقاط اللاعبين) ويكتب الجولة بشرط نسخة الخادم التي قرأها، ثم يبلغ منصور.
   مسح مقصود للبونص: شاشة المباراة في الفانتسي تضع bonusCleared:true على المباراة ← لا يُرجع. */
'use strict';
const { makeEngine, buildState } = require('./fantasy-engine');

const SEASON = '2026-2027', F = `fantasy/${SEASON}`, BAK = `${F}/meta/bonusbak`;
const clone = x => JSON.parse(JSON.stringify(x));
const rowsOf = f => ((f && f.bonus) || []).filter(b => b && b.name);
const sig = rows => rows.map(b => `${b.pid || ''}:${b.name}:${b.pts}`).sort().join('|');
const done = f => f && f.status === 'F' && f.over !== false && f.hs != null;

/* opts.dry: لا كتابة (للاختبار) */
async function guard(io, opts){
  opts = opts || {};
  const root = await io.get(F); if(!root) return { skip:'no game' };
  const cur = +root.data.currentGW; if(!cur) return { skip:'no gw' };
  const bakDoc = await io.get(BAK); const bak = (bakDoc && bakDoc.data && bakDoc.data.fx) || {};
  let bakChanged = false;
  const lost = {};                      /* gw → [fid] */
  const rds = {};
  for(const gw of [cur - 1, cur]){
    if(gw < 1) continue;
    const rd = await io.get(`${F}/rounds/${gw}`); if(!rd) continue; rds[gw] = rd;
    for(const f of (rd.data.fixtures || [])){
      if(!done(f)) continue;
      const rows = rowsOf(f), b = bak[f.id];
      if(rows.length >= 3){ if(!b || sig(b.rows) !== sig(rows)){ bak[f.id] = { gw, rows:clone(rows), at:new Date().toISOString() }; bakChanged = true; } }
      else if(f.bonusCleared){ if(b){ delete bak[f.id]; bakChanged = true; } }
      else if(b && b.rows && b.rows.length >= 3) (lost[gw] = lost[gw] || []).push(f.id);
    }
  }
  const restored = [];
  const gws = Object.keys(lost);
  if(gws.length){
    const [players, list] = await Promise.all([io.get(`${F}/meta/players`), io.list(`${F}/rounds`, 50)]);
    const R = {}; list.forEach(d => { R[d.id] = d.data; });
    const E = makeEngine(), st = buildState(E, root.data, players.data, clone(R));
    for(const g of gws){
      const gw = +g;
      for(const fid of lost[g]){
        const f = st.fixtures.find(x => x.id === fid); if(!f) continue;
        f.bonus = clone(bak[fid].rows);
        if(f.stats){ for(const c in f.stats){ for(const pid in f.stats[c]){ if(st.playerGW[pid]) delete st.playerGW[pid][gw]; } } }
        f.stats = null; E.genMatchStats(st, f);
        restored.push({ gw, fid, names:f.bonus.map(b => b.name) });
      }
      E.finalizeGWStats(st, gw);
      const pg = {}; for(const pid in st.playerGW){ const row = st.playerGW[pid][gw]; if(row) pg[pid] = row; }
      if(!opts.dry){
        try{ await io.commit([{ path:`${F}/rounds/${gw}`, data:{ fixtures:clone(st.fixtures.filter(x => x.gw === gw)), playerGW:pg,
          updated:new Date().toISOString(), by:'bonus-guard', cv:2 }, mask:false, updateTime:rds[gw].updateTime }]); }
        catch(e){ if(e.precondition) return { raced:gw, restored:[] }; throw e; }   /* تغيّرت الجولة أثناءنا — التشغيل التالي يعيد */
      }
      opts.state && (opts.state[gw] = { fixtures:st.fixtures.filter(x => x.gw === gw), playerGW:pg });
    }
  }
  if(bakChanged && !opts.dry){
    /* بونص الجولات الأقدم من السابقة لا يُراقب — يبقى حجم المستند صغيراً */
    for(const k in bak) if(!(bak[k].gw >= cur - 1)) delete bak[k];
    await io.commit([{ path:BAK, data:{ fx:bak, updated:new Date().toISOString() }, mask:false }]);
  }
  return { cur, backed:Object.keys(bak).length, restored, bak };
}

module.exports = { guard };
