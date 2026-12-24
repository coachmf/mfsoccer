/* من يقرأ بياناتنا من خارج الموقع (apilog من lib/guard.js) — للمالك ومنصور فقط. GET بترويسة Authorization: Bearer <رمز Firebase>. */
'use strict';
const { serviceAccount, accessToken, verifyIdToken } = require('./lib/google');
const { makeIO } = require('./lib/fsrest');
const VIEWERS = ['iiTgVfDryXNLb9IrOyLkkNMHDxq2', '8wlEYODqGPTqZKSQEtevcz0MGEl2'];   /* المالك ومنصور (مثل STAFF_ADMINS) */
const H = { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' };
const KEEP = 30 * 864e5;
exports.handler = async (event) => {
  const auth = (event.headers || {}).authorization || (event.headers || {}).Authorization || '';
  let uid = '';
  try{ uid = await verifyIdToken(auth.replace(/^Bearer /, ''), serviceAccount().project_id); }catch(e){}
  if(!VIEWERS.includes(uid)) return { statusCode:403, headers:H, body:'{"ok":false}' };
  try{
    const io = makeIO(await accessToken('https://www.googleapis.com/auth/datastore')), all = await io.list('apilog'), old = Date.now() - KEEP;
    const dead = all.filter(d => +d.data.last < old).slice(0, 400);
    if(dead.length) await io.commit(dead.map(d => ({ delete:true, path:'apilog/' + d.id })));   /* لا يبقى السجل أكثر من 30 يوماً */
    const rows = all.filter(d => +d.data.last >= old).map(d => d.data).sort((a, b) => b.last - a.last).slice(0, 200);
    return { statusCode:200, headers:H, body: JSON.stringify({ ok:true, rows }) };
  }catch(e){ return { statusCode:502, headers:H, body: JSON.stringify({ ok:false, err:String(e.message || e).slice(0, 200) }) }; }
};
