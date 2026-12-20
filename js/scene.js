'use strict';
/* =============================================================================
   СЛОИ СЦЕНЫ

   Общие для всех симуляций надстройки над рисунком. Ни одна симуляция о них
   не знает: всё берётся из контракта — anchors() даёт положение тела,
   VIEW.fbd() сообщает, какие силы нарисованы и в каком масштабе.

     • стробоскоп — метки положения тела через равные промежутки времени.
       Так на фотографиях с многократной вспышкой видно ускорение: метки
       сгущаются там, где тело медленнее;
     • призрак — путь прошлого прогона. Поменяли параметр, перезапустили —
       и видно, что именно изменилось;
     • камера за телом — вид сам едет за телом, если оно улетает из кадра;
     • легенда сил и масштаб стрелок — один цвет на одну силу во всех сценах
       и честная «линейка»: сколько ньютонов в такой длине стрелки.

   Здесь только объявления функций: вызываются они из app.js, когда всё уже
   загружено.
   ============================================================================= */

/* Все опорные точки сцены (anchors). Какая из них — тело, заранее не
   известно: у одних сцен первой идёт опора, у других — тело. Поэтому храним
   все и при рисовании выбираем ту, что сместилась дальше всех. */
function scenePoints(a){
  if(!a || !a.def || !a.def.anchors || a.def.timeless) return null;
  let q=null;
  try{ q=a.def.anchors(a.state,a.params)||[]; }catch(_){ return null; }
  const P=q.slice(0,6).map(r=>[+r.x,+r.y]);
  return P.length && P.every(r=>isFinite(r[0])&&isFinite(r[1])) ? P : null;
}
/* индекс «тела»: та опорная точка, что сместилась дальше всех */
function bodyIndex(rec){
  const n=rec[0].P.length; let best=-1, bi=0;
  for(let k=0;k<n;k++){
    let d=0; const x0=rec[0].P[k][0], y0=rec[0].P[k][1];
    for(let i=1;i<rec.length;i+=Math.max(1,rec.length>>6)){
      const q=rec[i].P[k]; if(!q) continue;
      d=Math.max(d,Math.hypot(q[0]-x0,q[1]-y0));
    }
    const q=rec[rec.length-1].P[k]; if(q) d=Math.max(d,Math.hypot(q[0]-x0,q[1]-y0));
    if(d>best){ best=d; bi=k; }
  }
  return bi;
}
function pointPath(rec,bi){ return rec.filter(r=>r.P[bi]).map(r=>({t:r.t,x:r.P[bi][0],y:r.P[bi][1]})); }
function bodyTrail(rec){
  if(!rec || rec.length<2) return null;
  const pts=pointPath(rec,bodyIndex(rec));
  return pathMoves(pts) ? pts : null;
}

/* Путь «живой», если тело сдвинулось хотя бы на несколько пикселей: у сцен,
   где все точки — неподвижные опоры, рисовать нечего. */
function pathMoves(pts){
  if(!pts || pts.length<2) return false;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const q of pts){ if(q.x<x0)x0=q.x; if(q.x>x1)x1=q.x; if(q.y<y0)y0=q.y; if(q.y>y1)y1=q.y; }
  return Math.max(x1-x0,y1-y0)*ppm() > 6;
}

/* Перезапуск: текущий путь становится призраком, новый начинается с нуля. */
function layersReset(a){
  if(a.traceOf && bodyTrail(a.traceOf)) a.ghostLayer=a.traceOf;
  a.traceOf=[]; a.strobeLayer=[]; a.strobeT=-1;
  layersRecord(a);
}

function layersRecord(a){
  const P=scenePoints(a); if(!P) return;
  const t=a.state.t||0;
  if(!a.traceOf) a.traceOf=[];
  a.traceOf.push({t,P});
  if(a.traceOf.length>3000){                              // прореживаем старшую половину, как историю графиков
    const half=a.traceOf.length>>1, kept=[];
    for(let i=0;i<half;i+=2) kept.push(a.traceOf[i]);
    a.traceOf=kept.concat(a.traceOf.slice(half));
  }
  const step_=+prefGet('strobeDt')||0.25;
  if(!a.strobeLayer) a.strobeLayer=[];
  if(a.strobeT===undefined || a.strobeT<0 || t-a.strobeT>=step_-1e-9){
    a.strobeLayer.push({t,P}); a.strobeT=t;
    if(a.strobeLayer.length>300) a.strobeLayer.shift();
  }
}

/* Камера за телом: плавно подтягиваем центр вида к телу. Плавно — чтобы
   на скачке (перезапуск, перемотка) картинка не дёргалась. */
function layersCamera(a){
  if(!prefGet('follow') || !a.traceOf) return;
  const path_=bodyTrail(a.traceOf); if(!path_) return;
  const q=path_[path_.length-1], v=a.view, k=0.2;
  v.x+=(q.x-v.x)*k; v.y+=(q.y-v.y)*k;
}

/* положение призрака в момент t — линейная интерполяция по пути */
function pathPoint(pts,t){
  if(!pts.length) return null;
  if(t<=pts[0].t) return pts[0];
  if(t>=pts[pts.length-1].t) return pts[pts.length-1];
  let lo=0, hi=pts.length-1;
  while(hi-lo>1){ const m=(lo+hi)>>1; if(pts[m].t<=t) lo=m; else hi=m; }
  const A=pts[lo], B=pts[hi], u=(t-A.t)/Math.max(1e-12,B.t-A.t);
  return {x:A.x+(B.x-A.x)*u, y:A.y+(B.y-A.y)*u};
}

/* Рисуем в мировых координатах, поверх симуляции. */
function layersDraw(ctx,a){
  const v=VIEW;
  const ghostLayer=prefGet('ghost') ? bodyTrail(a.ghostLayer) : null;
  if(ghostLayer){
    const P=ghostLayer, c=v.c('--ink-3');
    ctx.save();
    ctx.strokeStyle=c; ctx.globalAlpha=.55; ctx.lineWidth=v.lw(1.4); ctx.setLineDash([v.lw(5),v.lw(4)]);
    ctx.beginPath(); P.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)); ctx.stroke();
    ctx.setLineDash(EMPTY_DASH);
    const g=pathPoint(P,a.state.t||0);
    if(g){ ctx.globalAlpha=.8; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.arc(g.x,g.y,v.lw(6),0,7); ctx.stroke(); }
    ctx.restore();
    if(g) v.label(ctx,'прошлый прогон',g.x,g.y,10,-12,c);
  }
  /* метки стробоскопа — той же точки, что выбрана телом по всему пути */
  if(prefGet('strobe') && a.traceOf && bodyTrail(a.traceOf) && a.strobeLayer && a.strobeLayer.length>1){
    const P=pointPath(a.strobeLayer,bodyIndex(a.traceOf)), c=v.c('--accent'), step_=+prefGet('strobeDt')||0.25;
    ctx.save(); ctx.fillStyle=c; ctx.strokeStyle=c;
    P.forEach((q,i)=>{
      ctx.globalAlpha=.25+.5*(i+1)/P.length;
      ctx.beginPath(); ctx.arc(q.x,q.y,v.lw(4),0,7); ctx.fill();
    });
    ctx.restore();
    const q=P[0];
    v.label(ctx,`стробоскоп: метки через ${String(step_).replace('.',',')} с`,q.x,q.y,10,-16,c);
  }
}

/* ---- силы: единые цвета, легенда и масштаб ---- */
const FORCE_KINDS=[
  [/^(mg|fg|m·g|вес m·g|сила тяжести)$/i,'--f-grav','сила тяжести'],
  [/^n$/i,'--f-norm','реакция опоры'],
  [/^(fтр|f тр|трение)$/i,'--f-fric','трение'],
  [/^t$/i,'--f-tens','натяжение нити'],
  [/^(упругая|fупр|f упр)$/i,'--f-elas','сила упругости'],
  [/^(f_a|fa|f_арх)$/i,'--f-arch','сила Архимеда'],
  [/^(f|внешняя|тяга.*)$/i,'--f-app','приложенная сила']
];
function forceKind(label){
  const s=String(label||'').trim();
  for(const [re,color_,name_] of FORCE_KINDS) if(re.test(s)) return {color_,name_};
  return null;
}

/* «Круглое» число для масштабной линейки: 1, 2, 5 × 10ⁿ */
function roundOne(x){
  if(!(x>0)) return 1;
  const e=Math.pow(10,Math.floor(Math.log10(x))), m=x/e;
  return (m<1.5?1:m<3.5?2:m<7.5?5:10)*e;
}

/* Легенда — в экранных координатах, в левом нижнем углу сцены. */
function forceLegendLayer(ctx){
  const F=VIEW._fbd;
  if(!F || !F.forceCount.length || prefGet('forceLegend')===false || sceneStrip()) return;
  const k=F.k*ppm();                                  // пикселей на единицу силы
  if(!(k>0) || !isFinite(k)) return;
  const value=roundOne(60/k), px=value*k;
  ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.font=sceneFont(Math.max(9,(+prefGet('labelSize')||11)-1)); ctx.textBaseline='middle';
  const linesOf=F.forceCount.map(f=>({color_:f.color, text_:f.name_?`${f.label} — ${f.name_}`:f.label}));
  const w=Math.max(px+70, ...linesOf.map(r=>ctx.measureText(r.text_).width+22))+14;
  const h=linesOf.length*15+28;
  /* Угол выбираем свободный: левый нижний, если там нет подписей
     сцены, иначе правый нижний (над подписью «сетка»). Раньше легенда
     всегда ложилась влево вниз — поверх пояснений архимедовой силы и ракеты. */
  const occupied=[...VIEW._lbl,...VIEW._txt], overlay=(x,y)=>occupied.reduce((a,r)=>{
    const ox=Math.min(x+w,r.x+r.w)-Math.max(x,r.x), oy=Math.min(y+h,r.y+r.h)-Math.max(y,r.y);
    return a+(ox>0&&oy>0?ox*oy:0); },0);
  let x=10, y=CH-h-10, better=Infinity;
  for(let dy=0; dy<=36; dy+=12){                           // чуть выше, если внизу подписи: на сам рисунок не залезаем
    for(const [cx,cy] of [[10,CH-h-10-dy],[CW-w-10,CH-h-30-dy]]){
      if(cx<0||cy<0) continue; const q=overlay(cx,cy);
      if(q<better-1){ x=cx; y=cy; better=q; } }
    if(better<1) break; }
  VIEW._lbl.push({x,y,w,h});                                   // числа осей под легенду не лягут
  ctx.globalAlpha=.92; ctx.fillStyle=css('--chrome')||'#fff';
  ctx.fillRect(x,y,w,h); ctx.globalAlpha=1;
  ctx.strokeStyle=css('--line'); ctx.lineWidth=1; ctx.strokeRect(x+.5,y+.5,w-1,h-1);
  linesOf.forEach((r,i)=>{
    const yy=y+11+i*15;
    ctx.fillStyle=r.color_; ctx.fillRect(x+8,yy-2,12,4);
    ctx.fillStyle=css('--ink-2'); ctx.fillText(r.text_,x+26,yy);
  });
  const yb=y+h-10;
  ctx.strokeStyle=css('--ink-2'); ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(x+8,yb); ctx.lineTo(x+8+px,yb);
  ctx.moveTo(x+8,yb-4); ctx.lineTo(x+8,yb+4); ctx.moveTo(x+8+px,yb-4); ctx.lineTo(x+8+px,yb+4); ctx.stroke();
  ctx.fillStyle=css('--ink-2');
  ctx.fillText(`= ${fmtNice(value)} ${F.u}`,x+14+px,yb);
  ctx.restore();
}

/* ---- переключатели в меню сцены и в палитре команд ---- */
const LAYER_MENU=[['#mi-strobe','strobe','Стробоскоп'],['#mi-ghost','ghost','Призрак прошлого прогона'],
                 ['#mi-follow','follow','Камера за телом'],['#mi-legend','forceLegend','Легенда сил']];
function toggleLayer(k){
  const on=!prefGet(k);
  prefSet(k,on);
  const m=LAYER_MENU.find(x=>x[1]===k);
  if(m && typeof toast==='function') toast(`${m[2]}: ${on?'включено':'выключено'}`);
  updateLayerMenu();
  if(A()) drawAll();
}
function updateLayerMenu(){
  for(const [sel,k] of LAYER_MENU){
    const b=document.querySelector(sel); if(!b) continue;
    const on=!!prefGet(k);
    b.classList.toggle('on',on); b.setAttribute('aria-checked',on?'true':'false');
  }
}
function attachLayers(){
  for(const [sel,k] of LAYER_MENU){
    const b=document.querySelector(sel); if(!b) continue;
    b.setAttribute('role','menuitemcheckbox');
    b.onclick=()=>toggleLayer(k);
  }
  updateLayerMenu();
}

/* ---- доступность ----
   Холст для программы чтения с экрана — пустое место. Поэтому у сцены есть
   текстовое описание: что это за симуляция и главные показания. Обновляем
   раз в секунду: чаще — программа не успеет дочитать, реже — устареет. */
let descriptionT=0;
function sceneDescription(a){
  const now=Date.now(); if(now-descriptionT<1000) return; descriptionT=now;
  const cv=document.querySelector('#scene'), box=document.querySelector('#scene-desc');
  if(!cv||!box||!a) return;
  let linesOf=[];
  try{
    linesOf=(a.def.readouts(a.state,a.params)||[]).slice(0,6).map(r=>{
      const v=r[1];
      const h=typeof v==='number' ? (isFinite(v)? String(+v.toPrecision(4)).replace('.',',') : 'не определено') : String(v);
      return `${r[0]}: ${h}${r[2]?' '+r[2]:''}`;
    });
  }catch(_){}
  const text_=`Симуляция «${a.def.title}». `+(linesOf.length?linesOf.join('; ')+'.':'');
  if(box.textContent!==text_) box.textContent=text_;
}
/* У кнопок-значков имя берём из подсказки: программа чтения произносит
   aria-label, а title читает не всегда. */
function labelButtons(root){
  (root||document).querySelectorAll('button[title]:not([aria-label])').forEach(b=>{
    if(!b.textContent.trim()) b.setAttribute('aria-label',b.getAttribute('title'));
  });
}

/* ---- экономный режим на слабых устройствах ----
   Если сцена три замера подряд (около 2,5 с) идёт медленнее 24 кадров в
   секунду, а человек ещё не настраивал быстродействие сам, — включаем
   экономные настройки один раз и говорим, где их вернуть. */
let economyStreak=0;
function economyProbe(fps){
  if(prefGet('autoEco')===false || !S.playing) { economyStreak=0; return; }
  if(LS.get('ecoDone',false)) return;
  economyStreak = fps<24 ? economyStreak+1 : 0;
  if(economyStreak>=3) enableEconomy('кадров мало');
}
function enableEconomy(whyNot){
  LS.set('ecoDone',true);
  Object.assign(S.settings,{quality:'low',dprCap:1,graphEvery:12,motion:'off'});
  applySettings();                                   // заодно сохраняет настройки
  if(typeof toast==='function')
    toast('Устройство не успевает — включён экономный режим. Вернуть: Настройки → Быстродействие');
}
/* Совсем слабое железо видно сразу: не больше двух ядер или не больше 1 ГБ памяти. */
function economyOnStart(){
  if(prefGet('autoEco')===false || LS.get('ecoDone',false)) return;
  const nuclei=navigator.hardwareConcurrency||4, memory=navigator.deviceMemory||4;
  if(nuclei<=2 || memory<=1) enableEconomy('слабое устройство');
}
