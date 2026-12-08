/* صور اللاعبين على الملعب بدل القمصان (منصور 2026-12-08) — يُحمَّل بعد kits-number.js. من لا صورة له يبقى بقميصه، وشعار ناديه يظهر للجميع
   لأن الشعار الذي تحت الاسم شعار الخصم. التنسيق في css/pitch-photo.css */
'use strict';
(function(){
  if(typeof UI==='undefined' || !UI.pitchKit) return;
  const kit=UI.pitchKit;
  UI.pitchKit=function(p, w){
    const c=DB.club(p.club), cr=c? `<img class="pk-cr" src="${c.crest}" alt="" decoding="sync">` : '';
    const b=this.playerPhotoBase && this.playerPhotoBase(p);
    if(!b) return kit.call(this, p, w).replace(/<\/div>\s*$/, cr+'</div>');
    const v=this.photoVer();
    return `<div class="pk"><img class="pk-ph ld" onload="this.classList.remove('ld')" src="${esc(b)}_s.webp${v}" srcset="${esc(b)}_s.webp${v} 240w, ${esc(b)}.webp${v} 800w" sizes="(max-width:860px) 72px, 130px" alt="" decoding="sync" onerror="this.onerror=null;this.removeAttribute('srcset');this.outerHTML=UI.kitImg('${p.club}',${p.pos==='G'},54)">${cr}</div>`;
  };
  /* الاسم على البطاقة: الأخير، إلا إذا كان اسماً أول شائعاً (علي حسين، يوسف ناصر) فالاسمان معاً إن كانا قصيرين */
  let first=null, n=0;
  UI.pitchName=function(p){
    const L=(DB.state&&DB.state.players)||[];
    if(!first || n!==L.length){ n=L.length; first=new Set(L.filter(x=>x.name.includes(' ')).map(x=>x.name.split(' ')[0])); }
    const a=p.name.trim().split(/\s+/), z=a[a.length-1];
    return document.documentElement.dir==='rtl' && a.length===2 && first.has(z) && p.name.length<=11 ? a.join(' ') : z;
  };
})();
