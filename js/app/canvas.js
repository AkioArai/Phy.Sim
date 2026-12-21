'use strict';
/* ================================ ХОЛСТЫ =============================== */
const scene=$('#scene'), overlay=$('#overlay');
const sctx=scene.getContext('2d'), octx=overlay.getContext('2d');
if(typeof SKETCH!=='undefined') SKETCH.wrap(sctx);   // линии сцен — карандашом (js/sketch.js)
let CW=0,CH=0,DPR=1, gcanvas=[];
function resize(){
  if(typeof layoutColumns==='function') layoutColumns();
  if(typeof fpClampAll==='function') setTimeout(fpClampAll,0);   // панели держим внутри сцены
  // на месте незанятой сцены — объяснение, а не белое поле
  { const empty=$('#simempty'); if(empty) empty.classList.toggle('hidden', !!A()); }
  // карточки заметок стоят долей от размера сцены: пересобираем вслед за ней
  if(typeof renderNotes==='function') requestAnimationFrame(renderNotes);
  const r=$('#cwrap').getBoundingClientRect();
  DPR=S.settings.quality==='low'?1:Math.min(devicePixelRatio||1,S.settings.quality==='high'?2:1.5);
  const cap=+S.settings.dprCap||0; if(cap>0) DPR=Math.min(DPR,cap);   // жёсткий предел чёткости из настроек
  const prevStrip=CH>0&&CH<140, prevCH=CH;          // 140 — порог ПОЛОСКА (объявлен ниже)
  CW=r.width; CH=r.height;
  /* Телефон: сцена вошла в полосу над конспектом или вышла из неё —
     вписываем заново. Иначе в полосе 88 px оставался вид, рассчитанный на
     полный экран, и виден был случайный обрезок рисунка. */
  if(typeof isNarrow==='function' && isNarrow() && A() && prevCH>0 && (prevStrip!==(CH>0&&CH<140)))
    requestAnimationFrame(()=>{ if(typeof fitView==='function') fitView(); });
  /* узкая сцена: плавающие панели ужимаются, чтобы не ложиться друг
     на друга — см. #cwrap.narrow в стилях */
  $('#cwrap').classList.toggle('narrow', CW>0 && CW<660);
  $('#cwrap').classList.toggle('strip', CH>0 && CH<140);        // полоса над конспектом: панели прячем
  for(const c of [scene,overlay]){ c.width=Math.max(1,CW*DPR); c.height=Math.max(1,CH*DPR); }
  for(const c of gcanvas){ const b=c.getBoundingClientRect();
    c.width=Math.max(1,b.width*DPR); c.height=Math.max(1,b.height*DPR); }
}
let _rzPending=false;
/* ResizeObserver есть в Chrome 64 и Safari 13.1, а не везде, где пособие
   должно открываться. Без него сцену пересчитывает обычный resize окна —
   чуть позже при перетаскивании разделителя, но без поломки. */
if(window.ResizeObserver) new ResizeObserver(()=>{   // rAF-обёртка гасит «ResizeObserver loop»
  if(_rzPending) return;
  _rzPending=true;
  requestAnimationFrame(()=>{ _rzPending=false; resize(); });
}).observe($('#cwrap'));

const ppm=()=>PX_PER_M*(A()?A().view.scale:1);
const toScreen=(x,y)=>{const v=A().view; return [(x-v.x)*ppm()+CW/2, -(y-v.y)*ppm()+CH/2];};
const toWorld=(px,py)=>{const v=A().view; return [(px-CW/2)/ppm()+v.x, -(py-CH/2)/ppm()+v.y];};
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* Сцена сжата в полоску (полное положение листа на телефоне — 88 пикселей).
   Подписи, числа осей и надпись про сетку рассчитаны на полноразмерную
   сцену: в полоске они наезжают друг на друга и превращаются в кашу.
   Пока сцена ниже этого порога, показываем только тела и траекторию —
   это взгляд, а не прибор. Настройку «без чисел» при этом не трогаем:
   человек её не менял. */
const STRIP=140;
function sceneStrip(){ return CH>0 && CH<STRIP; }

/* Векторы в подписях. Знак «⃗» (U+20D7) — комбинируемая стрелка над
   предыдущей буквой. Шрифты рисуют её кто как: моноширинные на Android —
   отдельной стрелкой рядом с буквой или пустым квадратом. Поэтому стрелку
   рисуем сами: текст выводится без неё, а над нужной буквой — тонкая
   стрелка по ширине буквы. Работает для fillText и strokeText. */
const VECTOR='\u20d7';
function textWithVectors(ctx,text,x,y,stroke2){
  text=String(text);
  if(text.indexOf(VECTOR)<0){ if(stroke2) ctx.strokeText(text,x,y); else ctx.fillText(text,x,y); return; }
  const pure=text.split(VECTOR).join(''), where=[]; let k=0;
  for(let i=0;i<text.length;i++){ if(text[i]===VECTOR) where.push(k-1); else k++; }
  if(stroke2){ ctx.strokeText(pure,x,y); return; }
  ctx.fillText(pure,x,y);
  // левый край строки с учётом выравнивания
  const W=ctx.measureText(pure).width, al=ctx.textAlign;
  const x0 = al==='center'?x-W/2 : (al==='right'||al==='end'?x-W:x);
  const m=/(\d+(?:\.\d+)?)px/.exec(ctx.font), fs=m?+m[1]:11;
  const topOf = ctx.textBaseline==='middle' ? y-fs*0.62 : (ctx.textBaseline==='top'?y-fs*0.12:y-fs*1.02);
  ctx.save(); ctx.strokeStyle=ctx.fillStyle; ctx.lineWidth=Math.max(1,fs/11); ctx.lineCap='round';
  for(const i of where){ if(i<0) continue;
    const a=x0+ctx.measureText(pure.slice(0,i)).width, w=ctx.measureText(pure[i]).width;
    const xa=a+w*0.12, xb=a+w*0.92, h=Math.max(2,fs*0.2);
    ctx.beginPath(); ctx.moveTo(xa,topOf); ctx.lineTo(xb,topOf); ctx.moveTo(xb-h,topOf-h*0.6); ctx.lineTo(xb,topOf); ctx.lineTo(xb-h,topOf+h*0.6); ctx.stroke(); }
  ctx.restore();
}
/* то же для HTML: буква со стрелкой — <span class="vec">, стрелка рисуется стилями */
function vectorsHTML(html){ return String(html).replace(/([^\s<>])\u20d7/g,'<span class="vec">$1</span>'); }
function noVectors(s){ return String(s).split(VECTOR).join(''); }
const VIEW={
  get quality(){return S.settings.quality}, c:css,
  /* 3D. Сцены с rotate3d:true рисуют объёмные фигуры: ориентация
     хранится в виде (a.view.rot) и меняется протягиванием по сцене — мышью
     или пальцем. Проекция ортогональная: z — вверх, поворот вокруг
     вертикали (yaw) и наклон к зрителю (pitch). Возвращает функцию
     (x,y,z) → [X, Y, глубина]; глубина растёт к зрителю. */
  get rot3d(){ const a=A(); return (a&&a.view.rot)||(a&&a.def.rot0)||{yaw:-0.6,pitch:0.35}; },
  p3(rot,extra){
    const y0=(rot||this.rot3d).yaw+(extra||0), p0=(rot||this.rot3d).pitch;
    const cy=Math.cos(y0), sy=Math.sin(y0), cp=Math.cos(p0), sp=Math.sin(p0);
    /* Зритель стоит со стороны −y и смотрит вдоль +y, как в учебнике:
       x — вправо, z — вверх, y — в глубину. До 3.3.0 зритель стоял со
       стороны +y при тех же x вправо и z вверх, а это зеркальное
       изображение: правило буравчика на экране выглядело правилом левой
       руки, винтовая линия закручивалась не в ту сторону. */
    return (x,y,z)=>{ const x1=x*cy-y*sy, y1=x*sy+y*cy;          // поворот вокруг z
      return [x1, z*cp+y1*sp, z*sp-y1*cp]; };                        // наклон вокруг x
  },
  lw:px=>px*(S.settings.lineW||1)/ppm(),
  /* Кегль надписей-панелей. Сцены-схемы из панелей (hudAware +
     schema) свёрстаны под ~36 px на единицу сцены; в узком окне текст
     фиксированного кегля вылезал за свои рамки. Там кегль ужимается вместе
     с рисунком, но не мельче 72 %. Прочие сцены не затрагиваются. */
  textK:1,
  fontPx(def){ const ref=def&&(def.textRef||(def.hudAware&&def.schema?36:0));
    // по частям панели уже разведены, и места под полный кегль хватает
    this.textK=ref&&!this.paged?clamp(ppm()/ref,0.72,1):1; },
  /* Подписи на сцене. Позиции в симуляциях заданы вручную пиксельными
     сдвигами, поэтому на разных зумах и наборах параметров они наезжали друг
     на друга и уползали за кадр. Раскладку чиним здесь, централизованно —
     как это делают CAD и библиотеки графиков:
       1) подпись прижимается внутрь кадра, если вылезла за край;
       2) если она перекрыла уже нарисованную, её сдвигаем по вертикали до
          свободного места (несколько попыток вверх/вниз).
     Список занятых прямоугольников обнуляется каждый кадр (labelFrame). */
  _lbl:[], _txt:[],
  /* Память раскладки. Без неё каждый кадр решался с нуля: стоило сцене
     сдвинуться на пиксель, как подпись перескакивала на соседний ряд и тут же
     обратно — на панорамировании это выглядело как дрожь. Теперь для каждой
     подписи запоминается её вертикальная поправка, она переиспользуется, пока
     не мешает, а меняется — плавно, по несколько пикселей за кадр. */
  _lblMem:new Map(), _lblSeq:0, _lblFrame:0,
  /* Ореол под подписью: тонкая обводка цветом фона. Подпись,
     легшая на линию, стрелку или сетку, остаётся читаемой — так делают
     на картах. Цвет берём раз в кадр: getComputedStyle не бесплатен. */
  _halo:null,
  labelFrame(){
    this._halo = prefGet('labelHalo')===false ? null
      : (prefGet('bgStyle')==='dark' ? '#161821' : (css('--canvas')||'#fff'));
    this._fbd=null;
    this._lbl.length=0; this._txt.length=0; this._lblSeq=0; this._lblFrame++;
    if(this._lblFrame%600===0){                      // изредка чистим память
      for(const [k,m] of this._lblMem) if(this._lblFrame-m.f>600) this._lblMem.delete(k);
    }
  },
  label(ctx,text,wx,wy,dx=0,dy=0,color){
    /* В полосе над конспектом (88 px) подписи превращались в кашу поверх
       рисунка — там это взгляд на тела, а не прибор. */
    if(sceneStrip()) return;
    if(S.settings.nums===false){                     // режим «без чисел»
      text=String(text).replace(/=\s*[-+]?[\d.,]+(?:e[-+]?\d+)?\s*[^\s,;]*/gi,'')
                       .replace(/\s{2,}/g,' ').trim();
      if(!text) return;
    }
    const [sx,sy]=toScreen(wx,wy);
    ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
    const base=+prefGet('labelSize')||11;
    ctx.fillStyle=color||css('--ink-2'); ctx.font=sceneFont(base); ctx.textBaseline='middle';
    let x=sx+dx, y=sy+dy;
    if(S.settings.labelFix!==false && isFinite(x) && isFinite(y)){
      // 0) длинные пояснения ужимаем по кеглю, пока не влезут в кадр
      let w=ctx.measureText(noVectors(text)).width;
      if(w>CW-6){
        for(let fs=base-1;fs>=Math.max(7,base-3)&&w>CW-6;fs--){
          ctx.font=sceneFont(fs);
          w=ctx.measureText(text).width;
        }
      }
      const h=base+1;
      // 1) вернуть в кадр
      x=Math.max(2,Math.min(x,CW-w-2));
      y=Math.max(8,Math.min(y,CH-6));
      // 2) развести с уже нарисованными
      const over=(r,yy)=>x < r.x+r.w+3 && x+w+3 > r.x && yy-h/2 < r.y+r.h && yy+h/2 > r.y;
      const hit=(yy)=>this._lbl.some(r=>over(r,yy))||this._txt.some(r=>over(r,yy));
      /* Ключ подписи: текст с выкинутыми числами (значения меняются каждый
         кадр, а надпись — та же) плюс её номер по порядку отрисовки. */
      const key=String(text).replace(/[-+0-9.,]+/g,'#')+'|'+(this._lblSeq++);
      const mem=this._lblMem.get(key);
      let tgt = mem ? mem.tgt : 0;
      if(hit(y+tgt)){                                // прошлая поправка больше не годится
        tgt=0;
        if(hit(y)){
          const step=13;
          for(let i=1;i<=6;i++){
            let done=false;
            for(const d of [step*i, -step*i]){
              const cand=y+d;
              if(cand<8||cand>CH-6) continue;
              if(!hit(cand)){ tgt=d; done=true; break; }
            }
            if(done) break;
          }
        }
      } else if(tgt!==0 && !hit(y)){
        /* Место под подписью освободилось — возвращаемся, но не сразу:
           иначе на границе она принялась бы мигать туда-сюда. */
        const free=(mem.free||0)+1;
        if(free>25){ tgt=0; mem.free=0; } else mem.free=free;
      } else if(mem) mem.free=0;
      // плавный переход к целевой поправке — вместо скачка на целый ряд
      let cur = mem ? mem.cur : tgt;
      const d=tgt-cur;
      cur += Math.max(-2.5,Math.min(2.5,d));
      if(Math.abs(tgt-cur)<0.5) cur=tgt;
      this._lblMem.set(key,{tgt,cur,free:mem?mem.free:0,f:this._lblFrame});
      y+=cur;
      this._lbl.push({x,y:y-h/2,w,h});
      if(this._lbl.length>400) this._lbl.shift();      // страховка от разрастания
    }
    if(this._halo){
      ctx.lineJoin='round'; ctx.lineWidth=3; ctx.strokeStyle=this._halo;
      ctx.globalAlpha=Math.min(1,ctx.globalAlpha*0.9); textWithVectors(ctx,text,x,y,true);
      ctx.globalAlpha=1;
    }
    textWithVectors(ctx,text,x,y); ctx.restore();
  },
  /* Ореол нужен тексту, лежащему на фоне сцены. Тёмные цифры на светлом
     табло или белые буквы на цветной плашке лежат на своём фоне — по
     яркости они близки к цвету ореола, и ореол им только мешает. */
  haloFits(col){
    const lum=c=>{ const m=typeof ART!=='undefined'&&ART.rgb(c); return m?(0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255:null; };
    const a=lum(col), b=lum(this._halo); return a===null||b===null||Math.abs(a-b)>0.3;
  },
  /* Текст в заданной точке — без раскладки. Подписи v.label разводятся,
     чтобы не налезать друг на друга; для содержимого клеток таблицы это
     вредно: символ уезжает в соседнюю клетку. align — 'center' | 'left' | 'right'. */
  text(ctx,text,wx,wy,color,px,align,bold){
    if(sceneStrip()) return;
    const [sx,sy]=toScreen(wx,wy);
    ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
    ctx.font=(bold?'600 ':'')+sceneFont((px||(+prefGet('labelSize')||11))*this.textK);
    ctx.textAlign=align||'center'; ctx.textBaseline='middle';
    const col=color||css('--ink-2');
    /* ореол цвета фона — как у подписей: надпись поверх линий и частиц
       остаётся читаемой. Белый текст на цветной плашке ореола не получает. */
    if(this._halo&&this.haloFits(col)){ ctx.lineJoin='round'; ctx.lineWidth=3; ctx.strokeStyle=this._halo;
      ctx.globalAlpha=Math.min(1,ctx.globalAlpha*0.9); textWithVectors(ctx,String(text),sx,sy,true); ctx.globalAlpha=1; }
    ctx.fillStyle=col; textWithVectors(ctx,String(text),sx,sy);
    // место надписи запоминаем: по нему легенда сил выбирает свободный угол
    if(this._txt.length<400){ const w=ctx.measureText(noVectors(text)).width, al=ctx.textAlign, h=(px||11)*1.3;
      this._txt.push({x:al==='center'?sx-w/2:(al==='right'?sx-w:sx),y:sy-h/2,w,h}); }
    ctx.restore();
  },
  /* ---- Диаграмма свободного тела (рис. 4-10 у Орира) ----
     o = { x, y,                      точка приложения (центр тела)
           forces:[{fx,fy,label,color?}],   силы в ньютонах
           len,                       длина самой большой стрелки в метрах сцены
           resultant:true|false,      рисовать ли F_рез
           sum:{x,y}|null,            где строить треугольник (многоугольник) сил
           units:'Н' }                                                              */
  fbd(ctx,o){
    const F=o.forces.filter(f=>Math.hypot(f.fx,f.fy)>1e-9);
    if(!F.length) return {k:1,rx:0,ry:0};
    const maxF=Math.max(...F.map(f=>Math.hypot(f.fx,f.fy)));
    const k=(o.len||2)/maxF;                       // метров сцены на ньютон
    const u=o.units||'Н';
    const rx=F.reduce((a,f)=>a+f.fx,0), ry=F.reduce((a,f)=>a+f.fy,0);
    /* Одна сила — один цвет во всех сценах: вид силы узнаём по
       подписи. Первая диаграмма кадра задаёт масштаб для легенды. */
    for(const f of F){ const v=typeof forceKind==='function'?forceKind(f.label):null;
      if(v){ f.color=this.c(v.color_); f.name_=v.name_; } }
    if(!this._fbd) this._fbd={k, u, forceCount:[]};
    for(const f of F) if(!this._fbd.forceCount.some(x=>x.label===f.label))
      this._fbd.forceCount.push({label:f.label, color:f.color||this.c('--ink-2'), name_:f.name_});
    for(const f of F){
      const c=f.color||this.c('--ink-2');
      this.arrow(ctx,o.x,o.y,o.x+f.fx*k,o.y+f.fy*k,c);
      /* mag — настоящая величина силы. Нужна там, где вектор нарисован в
         проекции (объёмные сцены): длина на экране короче настоящей. */
      const m=isFinite(f.mag)?f.mag:Math.hypot(f.fx,f.fy);
      this.label(ctx,`${f.label} = ${m.toFixed(1)} ${u}`,o.x+f.fx*k,o.y+f.fy*k,
        f.fx>=0?8:-8-String(f.label).length*7, f.fy>=0?-10:12, c);
    }
    if(o.resultant!==false && Math.hypot(rx,ry)>1e-6){
      ctx.save(); ctx.setLineDash([this.lw(5),this.lw(4)]);
      this.arrow(ctx,o.x,o.y,o.x+rx*k,o.y+ry*k,this.c('--danger'));
      ctx.restore();
      this.label(ctx,`F рез = ${(isFinite(o.resMag)?o.resMag:Math.hypot(rx,ry)).toFixed(1)} ${u}`,
        o.x+rx*k,o.y+ry*k,8,12,this.c('--danger'));
    }
    if(o.sum){                                     // правило многоугольника: хвост к концу
      let px=o.sum.x, py=o.sum.y;
      ctx.save(); ctx.globalAlpha=.9;
      for(const f of F){
        const c=f.color||this.c('--ink-2');
        this.arrow(ctx,px,py,px+f.fx*k,py+f.fy*k,c);
        px+=f.fx*k; py+=f.fy*k;
      }
      ctx.restore();
      if(Math.hypot(rx,ry)>1e-6){
        ctx.save(); ctx.setLineDash([this.lw(5),this.lw(4)]);
        this.arrow(ctx,o.sum.x,o.sum.y,o.sum.x+rx*k,o.sum.y+ry*k,this.c('--danger'));
        ctx.restore();
      } else {
        this.label(ctx,'F рез = 0',o.sum.x,o.sum.y,10,-10,this.c('--danger'));
      }
      this.label(ctx,'сумма сил',o.sum.x,o.sum.y,-30,16,this.c('--ink-3'));
    }
    return {k,rx,ry};
  },
  arrow(ctx,x1,y1,x2,y2,color){
    const L=Math.hypot(x2-x1,y2-y1); if(L<1e-9) return;
    // размер наконечника настраивается: с задней парты мелкие стрелки не видны
    const a=Math.atan2(y2-y1,x2-x1), h=Math.min(L*0.35,this.lw(9*(+prefGet('arrowScale')||1)));
    ctx.strokeStyle=color; ctx.fillStyle=color; ctx.lineWidth=this.lw(1.8);
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2,y2);
    ctx.lineTo(x2-h*Math.cos(a-0.42),y2-h*Math.sin(a-0.42));
    ctx.lineTo(x2-h*Math.cos(a+0.42),y2-h*Math.sin(a+0.42));
    ctx.closePath(); ctx.fill();
  },
  /* Фотон: волна с наконечником. (x,y) — голова, dir — направление
     полёта. Раньше каждая сцена рисовала свою «змейку»: по шесть точек на
     длину волны (ломаная вместо синусоиды), амплитуда плясала под гауссовой
     огибающей — получался червяк. Здесь синусоида гладкая (не меньше 20 точек
     на период), амплитуда постоянна, хвост плавно гаснет, у головы стрелка,
     под линией — мягкий ореол того же цвета.
     o: {len, lam, amp, phase, color, lw, alpha} в метрах сцены. */
  /* ---- Пояснение под рисунком ----
     Строки выводов («θ₁ < θпр — свет делится на два луча», «Γ = −d′/d…»)
     раньше стояли пиксельными сдвигами от точки сцены и в узком окне
     наезжали друг на друга и на рисунок. Теперь это блок в ЭКРАННЫХ
     координатах у нижнего края кадра: строки переносятся по ширине кадра, а
     fit сцены заранее отнимает его высоту (fitСПояснением).
     строки: [[текст, цвет, жирно], …]; пустые пропускаются. */
  _measure:null,
  splitCaption(linesOf,W){
    const m=this._measure||(this._measure=document.createElement('canvas').getContext('2d'));
    const k=this.textK||1, px=10.5*k, out=[];
    for(const q of linesOf||[]){ if(!q||!q[0]) continue; const [t,col,bold]=q;
      m.font=(bold?'600 ':'')+sceneFont(px); let cur='';
      for(const w of String(t).split(' ')){ const tt=cur?cur+' '+w:w;
        if(cur && m.measureText(noVectors(tt)).width>W){ out.push({t:cur,col,bold}); cur=w; } else cur=tt; }
      if(cur) out.push({t:cur,col,bold}); }
    return {linesOf:out,px,lh:Math.round(px*1.42)};
  },
  captionHeight(linesOf,W){
    const r=this.splitCaption(linesOf,Math.max(120,(W||CW)-32));
    return r.linesOf.length? r.linesOf.length*r.lh+14 : 0;
  },
  /* зовётся в начале draw: место пояснения занято заранее, и подписи сцены
     (VIEW.label) обходят его, а не ложатся под плашку */
  takeBottom(linesOf){
    if(sceneStrip()) return;
    const fieldOf=(typeof isNarrow==='function'&&isNarrow())?78:16;
    const r=this.splitCaption(linesOf,Math.max(120,CW-2*fieldOf)); if(!r.linesOf.length) return;
    const h=r.linesOf.length*r.lh+10; this._lbl.push({x:0,y:CH-h-4,w:CW,h:h+4});
  },
  explanation(ctx,linesOf){
    if(sceneStrip()) return 0;
    /* на телефоне справа внизу висит круглая кнопка инструментов — обходим её */
    const fieldOf=(typeof isNarrow==='function'&&isNarrow())?78:16;
    const r=this.splitCaption(linesOf,Math.max(120,CW-2*fieldOf)); if(!r.linesOf.length) return 0;
    const h=r.linesOf.length*r.lh+10, y0=CH-h-4;
    ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
    ctx.globalAlpha=.86; ctx.fillStyle=css('--canvas')||'#fff'; ctx.fillRect(0,y0,CW,h+4); ctx.globalAlpha=1;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    r.linesOf.forEach((q,i)=>{ ctx.font=(q.bold?'600 ':'')+sceneFont(r.px); ctx.fillStyle=q.col||css('--ink-2');
      textWithVectors(ctx,q.t,CW/2,y0+5+r.lh*(i+0.5)); });
    ctx.restore();
    this._txt.push({x:0,y:y0,w:CW,h});
    return h;
  },
  photon(ctx,x,y,dir,o){
    o=o||{}; const len=o.len||1, lam=Math.max(o.lam||0.3,1e-3), A=o.amp==null?0.1:o.amp, ph=o.phase||0;
    const ux=Math.cos(dir), uy=Math.sin(dir), N=Math.max(24,Math.ceil(len/lam*22));
    const pts=[];
    for(let i=0;i<=N;i++){ const t=i/N, d=len*t, tail=Math.min(1,t/0.3), w=A*tail*tail*(3-2*tail)*Math.sin(2*Math.PI*(d-len)/lam-ph);
      pts.push([x-ux*(len-d)-uy*w, y-uy*(len-d)+ux*w]); }
    const path=()=>{ ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); };
    ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round';
    if(o.alpha!=null) ctx.globalAlpha=o.alpha;
    const base=ctx.globalAlpha;
    ctx.strokeStyle=o.color||this.c('--second');
    ctx.globalAlpha=base*0.18; ctx.lineWidth=this.lw((o.lw||2)*3.2); path(); ctx.stroke();
    ctx.globalAlpha=base; ctx.lineWidth=this.lw(o.lw||2); path(); ctx.stroke();
    const h=this.lw(7);
    ctx.fillStyle=o.color||this.c('--second'); ctx.beginPath(); ctx.moveTo(x+ux*h*0.6,y+uy*h*0.6);
    ctx.lineTo(x-ux*h*0.6-uy*h*0.55,y-uy*h*0.6+ux*h*0.55); ctx.lineTo(x-ux*h*0.6+uy*h*0.55,y-uy*h*0.6-ux*h*0.55); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  /* Дуговая стрелка момента силы вокруг точки (cx,cy).
     dir > 0 — против часовой, dir < 0 — по часовой. r — радиус дуги (в метрах).
     Дуга рисуется полилинией с явной параметризацией, а не ctx.arc: мировая
     система перевёрнута по y (setTransform ... −k), и флаг направления arc в ней
     зеркалится — из-за этого дуга выходила короткой, а наконечник вставал
     поперёк неё («кривые стрелки момента»). У полилинии направление хода и
     касательная в конце известны точно. */
  torqueArc(ctx,cx,cy,r,dir,color){
    if(Math.abs(dir)<1e-9) return;
    const sgn=dir>0?1:-1;                    // +1 — против часовой (в мире y — вверх)
    const span=4.2;                          // длина дуги ~240°
    const gap=2*Math.PI-span;
    const th0=-Math.PI/2+sgn*gap/2;          // разрыв дуги всегда смотрит вниз
    ctx.strokeStyle=color; ctx.fillStyle=color;
    ctx.lineWidth=this.lw(2.2); ctx.lineCap='round';
    ctx.beginPath();
    const N=42;
    for(let i=0;i<=N;i++){
      const th=th0+sgn*span*i/N;
      const x=cx+r*Math.cos(th), y=cy+r*Math.sin(th);
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    ctx.stroke();
    // наконечник: касательная в конце дуги по направлению хода
    const the=th0+sgn*span;
    const tx=cx+r*Math.cos(the), ty=cy+r*Math.sin(the);
    const tang=the+sgn*Math.PI/2;
    const h=Math.min(this.lw(10),r*0.55);
    ctx.beginPath(); ctx.moveTo(tx+h*0.3*Math.cos(tang),ty+h*0.3*Math.sin(tang));
    ctx.lineTo(tx-h*Math.cos(tang-0.46),ty-h*Math.sin(tang-0.46));
    ctx.lineTo(tx-h*Math.cos(tang+0.46),ty-h*Math.sin(tang+0.46));
    ctx.closePath(); ctx.fill();
  },
  /* Маркер вектора, перпендикулярного экрану:
     out=true — «на нас» (точка ⊙), out=false — «от нас» (крестик ⊗). */
  outOfPlane(ctx,x,y,out,color,rr){
    const r=rr||this.lw(7);
    ctx.strokeStyle=color; ctx.fillStyle=color; ctx.lineWidth=this.lw(1.6);
    ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
    if(out){ ctx.beginPath(); ctx.arc(x,y,r*0.28,0,7); ctx.fill(); }        // точка внутри
    else {                                                                  // крестик внутри
      const d=r*0.62;
      ctx.beginPath();
      ctx.moveTo(x-d,y-d); ctx.lineTo(x+d,y+d);
      ctx.moveTo(x-d,y+d); ctx.lineTo(x+d,y-d); ctx.stroke();
    }
  }
};
function gridStep(){
  const k=ppm(); let s=1;
  while(s*k<42) s*=(String(s)[0]==='1'?2.5:2);
  while(s*k>130) s/=(String(s)[0]==='1'?2:2.5);
  // настройка крупности: сдвигаем автоматический шаг на одну ступень
  const m=S.settings.gridStepMode;
  if(m==='coarse') s*=(String(s)[0]==='1'?2.5:2);
  else if(m==='fine') s/=(String(s)[0]==='1'?2:2.5);
  return s;
}
function applyWorld(ctx){
  const v=A().view, k=ppm();
  ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,CW,CH);
  ctx.setTransform(k*DPR,0,0,-k*DPR,(CW/2-v.x*k)*DPR,(CH/2+v.y*k)*DPR);
}
/* Есть ли у сцены масштаб в метрах.

   Метрическая сетка и числа на осях — обещание: одна клетка равна стольким-то
   метрам. У большей части симуляций так и есть, тело действительно стоит в
   точке x = 3 м. Но добрая половина сцен — не пространство:

     • схемы: цепь, батарея, генератор — там нет никаких метров;
     • графики: PV-диаграмма Карно, кривая нагрева, спектр, разложение Фурье —
       там свои оси со своими величинами;
     • сцены в чужом масштабе: орбита (клетка — тысяча километров), ядро
       (фемтометры), атом Бора, частица в ящике (нанометры).

   Подписать всё это метрами — значит соврать, причём убедительно: число у
   риски выглядит как измерение. Поэтому симуляция объявляет о себе сама
   признаком schema, и на таких сценах ни осей с числами, ни надписи
   «сетка N м» не рисуется. Сама сетка остаётся: как фон она никому не мешает
   и никакой величины не утверждает. */
function metric(){
  const a=A();
  return !(a && a.def && (a.def.schema || is3dNow(a)));
}
/* Сцена, которая по желанию переходит в объём (бросок с осью z): пока она
   объёмная, плоская сетка с числами за ней лгала бы — её не рисуем. */
function is3dNow(a){ const r=a&&a.def&&a.def.rotate3d; return typeof r==='function' ? !!r(a.params) : false; }
/* Единица длины для линейки, размера, площади и координат под курсором.
   На схеме числа остаются (расстояние на картинке — тоже расстояние), но без
   «м»: приписать метры к отрезку на электрической схеме было бы неправдой. */
function lengthUnit(){ return metric()?' м':''; }
/* Подпись измерения линейкой: своя единица и своя точность.
   Сцена считает в метрах, поэтому единица — множитель при выводе: оптике
   удобнее нанометры, карте — километры. На схемах единиц нет вовсе (см.
   метрическая()), там остаётся голое число в метрах сцены. */
function lengthMeasure(d,an){
  const dec=an&&an.dec!==undefined?clamp(an.dec|0,0,3):2;
  if(!metric()) return d.toFixed(dec);
  const u=(an&&an.unit)||'m';
  return (d*unitFactor(u)).toFixed(dec)+' '+unitName(u);
}
/* Чем заполнен фон сцены.
   Метрическая решётка — это утверждение: «клетка равна стольким-то метрам».
   На 42 сценах из 76 такого масштаба нет вовсе — это схемы (цепь, генератор),
   графики (PV-диаграмма, спектр, Фурье) и сцены в чужих единицах (орбита в
   тысячах километров, ядро в фемтометрах). Раньше сетка рисовалась и там:
   в коде стояло оправдание «как фон она никому не мешает». Мешает — клетчатое
   поле читается как система координат и навязывает схеме структуру, которой
   у неё нет.

   Поэтому фон выбирается по смыслу сцены: где метры есть — решётка, где их
   нет — редкие точки (они держат ощущение глубины и масштаба движения, но
   ничего не измеряют) или чистый фон. Настройка `sceneBg` перекрывает выбор
   вручную, значение `auto` — описанное правило. */
function sceneBg(){
  const mode=prefGet('gridKind')||'auto';
  if(mode!=='auto') return mode;
  return metric() ? 'grid' : 'dots';
}
function drawGrid(ctx){
  const k=ppm(), step=gridStep();
  const [x0,y1]=toWorld(0,0), [x1,y0]=toWorld(CW,CH);
  ctx.lineWidth=1/k;
  const minor=S.settings.quality==='high';
  const ga=+prefGet('gridAlpha')||1;                     // насыщенность сетки из настроек
  const viewKind=sceneBg();
  ctx.save(); ctx.globalAlpha=Math.min(1,ga);
  if(viewKind==='dots'){
    /* Точки ставим в узлах КРУПНОЙ клетки: мелкая при отдалении сливается в
       серый шум. Радиус — в экранных пикселях, иначе зум превращал бы точки
       то в пятна, то в ничто. */
    const w=step*5, r=1.1/k;
    ctx.fillStyle=css('--grid-major');
    for(let i=Math.floor(x0/w)*w;i<=x1;i+=w)
      for(let j=Math.floor(y0/w)*w;j<=y1;j+=w){
        ctx.beginPath(); ctx.arc(i,j,r,0,7); ctx.fill();
      }
  } else if(viewKind==='grid'){
    for(let i=Math.floor(x0/step)*step;i<=x1;i+=step){
      const maj=Math.abs(i%(step*5))<step/9; if(!minor&&!maj) continue;
      ctx.strokeStyle=maj?css('--grid-major'):css('--grid');
      ctx.beginPath(); ctx.moveTo(i,y0); ctx.lineTo(i,y1); ctx.stroke();
    }
    for(let j=Math.floor(y0/step)*step;j<=y1;j+=step){
      const maj=Math.abs(j%(step*5))<step/9; if(!minor&&!maj) continue;
      ctx.strokeStyle=maj?css('--grid-major'):css('--grid');
      ctx.beginPath(); ctx.moveTo(x0,j); ctx.lineTo(x1,j); ctx.stroke();
    }
  }
  ctx.restore();
  if(prefGet('axisTicks')!==false && metric() && !sceneStrip())
    drawAxes(ctx,step,x0,x1,y0,y1);
  if(S.settings.gridLabels!==false && metric() && !sceneStrip())
    VIEW.label(ctx,`сетка ${step} ${(A()&&A().def.gridUnit)||'м'}`,x1,y0,-80,-10,css('--ink-3'));   // gridUnit — у сцен в см или мкм
}

/* ---------------------- ОСИ С ДЕЛЕНИЯМИ И ЧИСЛАМИ ----------------------
   Сетка показывает масштаб, но не даёт прочитать координату: чтобы понять,
   где тело, приходилось считать клетки от начала координат. Здесь рисуются
   сами оси, риски на них и числа у рисок.

   Две вещи, из-за которых это не сводится к паре строк:

   • Числа нельзя рисовать в мировых координатах. Мир перевёрнут по вертикали
     (ось y смотрит вверх, см. applyWorld) и масштабируется зумом — текст вышел
     бы вверх ногами и то микроскопическим, то огромным. Поэтому переходим в
     экранные координаты и там рисуем.

   • Мимо VIEW.label: он разводит подписи, чтобы те не налезали друг на друга,
     а число деления обязано стоять ровно у своей риски — уехавшее число врёт.

   Если начало координат ушло за кадр, ось прижимается к краю: иначе, отъехав
   в сторону, пользователь остался бы вообще без чисел. */
function drawAxes(ctx,step,x0,x1,y0,y1){
  const k=ppm(), maj=step*5;
  const color_=css('--ink-3'), axisColor=css('--grid-major');

  // положение осей в мире: на нуле, а если ноль вне кадра — у ближней границы
  const fieldsX=18/k, fieldsY=16/k;                  // отступ от края в мировых единицах
  const axisY=Math.min(Math.max(0,y0+fieldsY),y1-fieldsY);   // где рисуем горизонтальную ось
  const axisX=Math.min(Math.max(0,x0+fieldsX),x1-fieldsX);   // где рисуем вертикальную
  const zeroVisible=(0>=x0&&0<=x1&&0>=y0&&0<=y1);

  ctx.save();
  ctx.lineWidth=1.4/k; ctx.strokeStyle=axisColor; ctx.globalAlpha=0.9;
  ctx.beginPath(); ctx.moveTo(x0,axisY); ctx.lineTo(x1,axisY);
                   ctx.moveTo(axisX,y0); ctx.lineTo(axisX,y1); ctx.stroke();
  /* Риски двух родов, как на настоящей линейке: мелкие на каждом шаге сетки и
     длинные на каждом пятом — по ним глаз считает деления, не пересчитывая
     клетки. Подписываются только длинные. */
  ctx.lineWidth=1/k;
  for(const [w,length_] of [[step,3/k],[maj,6/k]]){
    ctx.beginPath();
    for(let i=Math.ceil(x0/w)*w;i<=x1;i+=w){ ctx.moveTo(i,axisY-length_); ctx.lineTo(i,axisY+length_); }
    for(let j=Math.ceil(y0/w)*w;j<=y1;j+=w){ ctx.moveTo(axisX-length_,j); ctx.lineTo(axisX+length_,j); }
    ctx.stroke();
  }
  ctx.restore();

  if(S.settings.nums===false || sceneStrip()) return;   // «без чисел» и сцена-полоска

  /* Числа. Шаг подписей загрубляем, пока соседние не перестанут наезжать:
     при сильном отдалении рисок много, и все подписать нельзя. */
  ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
  const fontPx=Math.max(8,(+prefGet('labelSize')||11)-2);
  ctx.font=sceneFont(fontPx); ctx.fillStyle=color_;
  ctx.textBaseline='top'; ctx.textAlign='center';

  const caption_=v=>{
    // 2.5, 0.5 — с запятой как в остальном пособии; целые — без хвоста
    const s=Math.abs(v)<1e-9?'0':(Math.abs(v)>=1e4||Math.abs(v)<1e-3
      ? v.toExponential(0) : String(+v.toFixed(3)));
    return s.replace('.',',');
  };
  const widthOf=v=>ctx.measureText(caption_(v)).width;

  /* Начинаем с шага сетки — тогда число стоит у каждой клетки, и координата
     читается без счёта. Загрубляем только пока подписи налезают друг на друга:
     на сильном отдалении клеток в кадре сотни, все подписать нельзя. */
  let stepX=step, stepY=step;
  while(stepX*k < widthOf(x1)+14 && stepX<step*1e5) stepX*=2;
  while(stepY*k < fontPx+8   && stepY<step*1e5) stepY*=2;

  /* С какой стороны от оси ставить числа. Когда начало координат уходит за
     кадр, ось прижата к краю — и подписи «как обычно» оказались бы за краем и
     обрезались. Поэтому у прижатой оси они ставятся внутрь кадра. */
  const fromBottom = !(0 < y0);        // ноль ушёл ВНИЗ → ось прижата к низу, числа над ней
  const onLeft = !(0 < x0);        // ноль ушёл ВЛЕВО → ось прижата к левому краю, числа справа
  const [,scrY]=toScreen(0,axisY), [scrX]=toScreen(axisX,0);

  /* Сами числа рисуются ПОСЛЕ сцены (drawGridNums): тогда видно, где уже
     стоят подписи сцены и панели, и число, которое легло бы под них, просто
     пропускается — раньше «-2,5» оси наезжало на «aц = 20 м/с²». */
  const font_=ctx.font, list=[];
  for(let i=Math.ceil(x0/stepX)*stepX;i<=x1;i+=stepX){
    if(zeroVisible && Math.abs(i)<stepX/9) continue;         // ноль подпишем один раз
    const [sx]=toScreen(i,0);
    list.push({t:caption_(i),x:sx,y:scrY+(fromBottom?7:-7),al:'center',bl:fromBottom?'top':'bottom'});
  }
  for(let j=Math.ceil(y0/stepY)*stepY;j<=y1;j+=stepY){
    if(zeroVisible && Math.abs(j)<stepY/9) continue;
    const [,sy]=toScreen(0,j);
    list.push({t:caption_(j),x:scrX+(onLeft?-7:7),y:sy,al:onLeft?'right':'left',bl:'middle'});
  }
  if(zeroVisible){ const [zx,zy]=toScreen(0,0); list.push({t:'0',x:zx-4,y:zy+4,al:'right',bl:'top'}); }
  ctx.restore();
  GRID_NUMS={font:font_,color:color_,px:fontPx,list};
}
let GRID_NUMS=null;
function drawGridNums(ctx){
  const G=GRID_NUMS; GRID_NUMS=null; if(!G||!G.list.length) return;
  ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.font=G.font; ctx.fillStyle=G.color;
  // занятые места: подписи сцены и панели поверх холста
  const busy=VIEW._txt.concat(VIEW._lbl);
  const wr=document.getElementById('cwrap');
  if(wr){ const w=wr.getBoundingClientRect();
    for(const id of ['hud','energybox','pvbox','histobox','cmpbox','warnbar','pagebar']){ const el=document.getElementById(id);
      if(!el||el.hidden||el.classList.contains('hidden')) continue; const q=el.getBoundingClientRect();
      if(q.width>0&&q.height>0) busy.push({x:q.left-w.left,y:q.top-w.top,w:q.width,h:q.height}); } }
  for(const n of G.list){
    ctx.textAlign=n.al; ctx.textBaseline=n.bl;
    const w=ctx.measureText(n.t).width, h=G.px;
    const x=n.al==='center'?n.x-w/2:n.al==='right'?n.x-w:n.x;
    const y=n.bl==='top'?n.y:n.bl==='bottom'?n.y-h:n.y-h/2;
    if(x<1||y<1||x+w>CW-1||y+h>CH-1) continue;                         // не обрезаем краем кадра
    if(busy.some(r=>x<r.x+r.w+2&&x+w>r.x-2&&y<r.y+r.h+1&&y+h>r.y-1)) continue;
    ctx.fillText(n.t,n.x,n.y);
  }
  ctx.restore();
}
/* Семейство и кегль подписей на сцене — из настроек оформления. */
const SCENE_FONTS={hand:'Neucha,"IBM Plex Sans",system-ui,sans-serif',mono:'"IBM Plex Mono",ui-monospace,monospace',sans:'"IBM Plex Sans",system-ui,sans-serif',serif:'"Literata",Georgia,serif'};
function sceneFont(px){
  const f=SCENE_FONTS[prefGet('sceneFont')]||SCENE_FONTS.hand;
  return (px||prefGet('labelSize')||11)+'px '+f;
}
/* fit с местом под пояснением: рисунок w×h (центр cx, cy) вписывается в кадр
   над блоком строк, который сцена выведет VIEW.пояснение. */
function fitWithCaption(vp,w,h,cx,cy,linesOf,fields){
  const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320, hp=VIEW.captionHeight(linesOf,W), m=fields==null?24:fields;
  const scale=clamp(Math.min((W-m)/(w*PX_PER_M),(H-hp-m)/(h*PX_PER_M)),0.002,30);
  return {x:cx||0, y:(cy||0)-(hp/2)/(PX_PER_M*scale), scale};
}
/* Число для подписи на сцене: 8,43 · 1,7·10⁴ · 3,2·10⁻⁶ — без «8.4e+0» */
function numberOnScene(v,signs){
  if(!isFinite(v)) return '—';
  const a=Math.abs(v), d=signs==null?2:signs;
  if(a===0) return '0';
  if(a>=1e4||a<1e-2){ const e=Math.floor(Math.log10(a)), m=v/Math.pow(10,e);
    const stt=String(e).replace(/-/,'⁻').replace(/\d/g,c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[c]);
    return `${(+m.toFixed(Math.max(1,d-1))).toString()}·10${stt}`; }
  return String(+v.toFixed(a>=100?Math.min(d,1):d));
}
const fmt=v=>{
  if(!isFinite(v)) return '—';
  const d=+S.settings.numPrec||2;                        // точность из настроек
  return (Math.abs(v)>=1e4||(Math.abs(v)<0.01&&v!==0))?(+v).toExponential(d):(+v).toFixed(d);
};

function drawAll(){
  const a=A(); if(!a) return;
  { const pb=document.getElementById('pagebar'); if(pb&&!pb.hidden&&!a.pages) pb.hidden=true; }
  VIEW.paged=!!a.pages;   // сцена показана по частям — длинные подписи переносит сама
  VIEW.labelFrame();                       // новый кадр — раскладка подписей с чистого листа
  VIEW.fontPx(a.def);
  if(typeof layersCamera==='function') layersCamera(a);
  applyWorld(sctx);
  if(S.settings.grid!==false && !is3dNow(a)) drawGrid(sctx);
  /* Сцену рисуем в собственном состоянии холста. Внутри draw бывают ранние
     выходы (например, соленоид рисуется и сразу return), и если там осталась
     непогашенной прозрачность или пунктир, они протекли бы в слой пометок
     и в следующий кадр. save/restore закрывает это раз и навсегда. */
  sctx.save();
  sctx.globalAlpha=1; sctx.setLineDash(EMPTY_DASH); sctx.lineWidth=1;
  try{ a.def.draw(sctx,a.state,VIEW,a.params);
       if(typeof layersDraw==='function') layersDraw(sctx,a); }
  finally{ sctx.restore(); }
  if(typeof forceLegendLayer==='function') forceLegendLayer(sctx);
  drawGridNums(sctx);
  if(a.pages&&typeof pageMask==='function') pageMask(sctx);
  if(a.def.margin&&typeof NB!=='undefined') NB.card(sctx,a);      // поле тетради: графики и формулы
  applyWorld(octx);
  const list=a.draft?a.annos.concat([a.draft]):a.annos;
  for(const an of list){
    /* Цвет и толщина — у каждой пометки свои, взятые в момент создания:
       смена настройки не должна перекрашивать нарисованное раньше. У пометок
       из старых версий полей нет, поэтому падаем на прежние умолчания. */
    const D=TOOL_STYLE[an.type]||{}, AC=css(an.c||D.c||'--accent'), AW=an.w||D.base||1;
    const ADASH=an.dash!==undefined?an.dash:D.dash;
    /* Стиль пометки применяем целиком и одинаково: линия, прозрачность,
       подпись, заливка. Каждая пометка помнит его с момента создания. */
    const ALINE=lineOf(an,D), ADS=dashOf(ALINE,AW);
    const AA=an.a!==undefined?an.a:1;
    const caption_=an.lbl!==false;
    const placing=(txt,x,y,dx,dy)=>{ if(caption_) VIEW.label(octx,txt,x,y,dx,dy,AC); };
    octx.save(); octx.globalAlpha=AA;
    if(an.type==='pencil'){
      octx.strokeStyle=AC; octx.lineWidth=VIEW.lw(AW);
      octx.lineJoin='round'; octx.lineCap=ALINE==='dot'?'round':'round';
      octx.setLineDash(ADS);
      octx.beginPath(); an.pts.forEach((q,i)=>i?octx.lineTo(q[0],q[1]):octx.moveTo(q[0],q[1])); octx.stroke();
      octx.setLineDash(EMPTY_DASH);
    } else if(an.type==='ruler'){
      /* Линейка вобрала в себя два прежних инструмента: вектор (стрелка на
         конце) и размерную линию (выноски). Это одно и то же измерение с
         разным оформлением, и держать ради оформления три кнопки в стойке
         было незачем. Угол к горизонтали — отдельная настройка: он нужен
         при разложении сил и мешает, когда меряешь просто длину. */
      const [x1,y1,x2,y2]=an.p, d=Math.hypot(x2-x1,y2-y1);
      const arrows=an.arr||'none';
      const angle=an.ang ? `  ∠${(Math.atan2(y2-y1,x2-x1)*180/Math.PI).toFixed(0)}°` : '';
      const text_=lengthMeasure(d,an)+angle;
      octx.strokeStyle=AC; octx.lineWidth=VIEW.lw(AW); octx.setLineDash(ADS);
      if(an.ext){
        const dx=x2-x1, dy=y2-y1, L=Math.hypot(dx,dy)||1e-9;
        const nx=-dy/L, ny=dx/L, off=VIEW.lw(14);
        const ax=x1+nx*off, ay=y1+ny*off, bx=x2+nx*off, by=y2+ny*off;
        octx.beginPath();
        octx.moveTo(x1,y1); octx.lineTo(ax+nx*off*0.25,ay+ny*off*0.25);
        octx.moveTo(x2,y2); octx.lineTo(bx+nx*off*0.25,by+ny*off*0.25);
        octx.stroke(); octx.setLineDash(EMPTY_DASH);
        VIEW.arrow(octx,ax,ay,bx,by,AC); VIEW.arrow(octx,bx,by,ax,ay,AC);
        placing(text_,(ax+bx)/2,(ay+by)/2,-16,-8);
      } else {
        if(arrows==='none'){
          octx.beginPath(); octx.moveTo(x1,y1); octx.lineTo(x2,y2); octx.stroke();
        } else {
          VIEW.arrow(octx,x1,y1,x2,y2,AC);
          if(arrows==='both') VIEW.arrow(octx,x2,y2,x1,y1,AC);
        }
        octx.setLineDash(EMPTY_DASH);
        placing(text_,(x1+x2)/2,(y1+y2)/2,6,-8);
      }
      /* Точки на концах: видно, ЧТО именно измерено. Без них конец линейки
         на глаз не отличить от случайного места рядом, а привязка к узлу
         тела или сетки только по числу не проверяется. */
      octx.setLineDash(EMPTY_DASH); octx.fillStyle=AC;
      for(const [hx,hy] of [[x1,y1],[x2,y2]]){
        octx.beginPath(); octx.arc(hx,hy,VIEW.lw(Math.max(1.6,AW*1.1)),0,7); octx.fill();
      }
    } else if(an.type==='vector'){
      const [x1,y1,x2,y2]=an.p;
      const arrows=an.arr||'end';
      octx.lineWidth=VIEW.lw(AW); octx.strokeStyle=AC; octx.setLineDash(ADS);
      if(arrows==='none'){
        octx.beginPath(); octx.moveTo(x1,y1); octx.lineTo(x2,y2); octx.stroke();
      } else {
        VIEW.arrow(octx,x1,y1,x2,y2,AC);
        if(arrows==='both') VIEW.arrow(octx,x2,y2,x1,y1,AC);
      }
      octx.setLineDash(EMPTY_DASH);
      placing(`${Math.hypot(x2-x1,y2-y1).toFixed(2)} ∠${(Math.atan2(y2-y1,x2-x1)*180/Math.PI).toFixed(0)}°`,x2,y2,8,-8);
    } else if(an.type==='dim'){
      /* Размерная линия как в чертеже: сама линия со стрелками на концах
         и две выноски-перпендикуляра от измеряемых точек. */
      const [x1,y1,x2,y2]=an.p, dx=x2-x1, dy=y2-y1, L=Math.hypot(dx,dy)||1e-9;
      const nx=-dy/L, ny=dx/L, off=VIEW.lw(14);
      const ax=x1+nx*off, ay=y1+ny*off, bx=x2+nx*off, by=y2+ny*off;
      octx.strokeStyle=AC; octx.lineWidth=VIEW.lw(AW);
      if(ADASH) octx.setLineDash([VIEW.lw(5),VIEW.lw(3)]);
      octx.beginPath();
      octx.moveTo(x1,y1); octx.lineTo(ax+nx*off*0.25,ay+ny*off*0.25);
      octx.moveTo(x2,y2); octx.lineTo(bx+nx*off*0.25,by+ny*off*0.25);
      octx.stroke(); octx.setLineDash(EMPTY_DASH);
      VIEW.arrow(octx,ax,ay,bx,by,AC);
      VIEW.arrow(octx,bx,by,ax,ay,AC);
      placing(`${L.toFixed(2)}${lengthUnit()}`,(ax+bx)/2,(ay+by)/2,-16,-8);
    } else if(an.type==='circle'){
      const [cx0,cy0,px2,py2]=an.p, R=Math.hypot(px2-cx0,py2-cy0);
      octx.strokeStyle=AC; octx.lineWidth=VIEW.lw(AW);
      octx.beginPath(); octx.arc(cx0,cy0,R,0,7);
      if(an.fill!==false){ octx.fillStyle=AC; octx.globalAlpha=AA*0.14; octx.fill(); octx.globalAlpha=AA; }
      octx.setLineDash(ADS); octx.stroke(); octx.setLineDash(EMPTY_DASH);
      octx.setLineDash([VIEW.lw(3),VIEW.lw(3)]);
      octx.beginPath(); octx.moveTo(cx0,cy0); octx.lineTo(px2,py2); octx.stroke();
      octx.setLineDash(EMPTY_DASH);
      placing(`R = ${R.toFixed(2)}${lengthUnit()}   S = ${(Math.PI*R*R).toFixed(2)}${metric()?' м²':''}`,cx0,cy0,8,-10);
    } else if(an.type==='angle'&&an.pts.length>=2){
      // транспортир: вершина — вторая точка
      const P=an.pts, col=AC;
      octx.strokeStyle=col; octx.lineWidth=VIEW.lw(AW); octx.setLineDash(ADS);
      octx.beginPath(); P.forEach((q,i)=>i?octx.lineTo(q[0],q[1]):octx.moveTo(q[0],q[1])); octx.stroke();
      octx.setLineDash(EMPTY_DASH);
      if(P.length>=3){
        const [A1,V0,B1]=P;
        const a1=Math.atan2(A1[1]-V0[1],A1[0]-V0[0]), a2=Math.atan2(B1[1]-V0[1],B1[0]-V0[0]);
        let d=a2-a1; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
        const R=Math.min(Math.hypot(A1[0]-V0[0],A1[1]-V0[1]),Math.hypot(B1[0]-V0[0],B1[1]-V0[1]))*0.4;
        octx.beginPath();
        for(let i=0;i<=30;i++){ const t=a1+d*i/30, x=V0[0]+R*Math.cos(t), y=V0[1]+R*Math.sin(t); i?octx.lineTo(x,y):octx.moveTo(x,y); }
        octx.stroke();
        placing(`${Math.abs(d*180/Math.PI).toFixed(1)}°`,V0[0]+R*Math.cos(a1+d/2),V0[1]+R*Math.sin(a1+d/2),8,-6);
      }
    } else if(an.type==='area'&&an.pts.length>=2){
      const P=an.pts, col=AC;
      octx.strokeStyle=col; octx.lineWidth=VIEW.lw(AW); octx.setLineDash(ADS);
      octx.beginPath(); P.forEach((q,i)=>i?octx.lineTo(q[0],q[1]):octx.moveTo(q[0],q[1]));
      if(P.length>=3){
        octx.closePath();
        if(an.fill!==false){ octx.fillStyle=col; octx.globalAlpha=AA*0.14; octx.fill(); octx.globalAlpha=AA; }
      }
      octx.stroke(); octx.setLineDash(EMPTY_DASH);
      if(P.length>=3){
        // площадь по формуле шнурования (Гаусса)
        let S2=0, cx0=0, cy0=0;
        for(let i=0;i<P.length;i++){ const j=(i+1)%P.length; S2+=P[i][0]*P[j][1]-P[j][0]*P[i][1]; cx0+=P[i][0]; cy0+=P[i][1]; }
        let per=0; for(let i=0;i<P.length;i++){ const j=(i+1)%P.length; per+=Math.hypot(P[j][0]-P[i][0],P[j][1]-P[i][1]); }
        placing(`S = ${Math.abs(S2/2).toFixed(2)}${metric()?' м²':''}   P = ${per.toFixed(2)}${lengthUnit()}`,
          cx0/P.length,cy0/P.length,-40,0);
      }
    } else if(an.type==='note'){
      const [x,y]=an.p, col=AC;
      octx.fillStyle=col; octx.beginPath(); octx.arc(x,y,VIEW.lw(1.5*AW),0,7); octx.fill();
      /* Кегль заметки — свой: подпись к телу и абзац пояснения на сцене
         требуют разного размера, а раньше он был один на всё. */
      const fontPx=+prefGet('labelSize')||11;
      if(an.fs&&an.fs!==1){
        const was=S.settings.labelSize;
        S.settings.labelSize=Math.round(fontPx*an.fs*10)/10;
        VIEW.label(octx,an.text,x,y,10,-8,col);
        S.settings.labelSize=was;
      } else VIEW.label(octx,an.text,x,y,10,-8,col);
    } else if(an.type==='guide'){
      const [x,y]=an.p;
      const [wx0,wy1]=toWorld(0,0), [wx1,wy0]=toWorld(CW,CH);
      octx.strokeStyle=AC; octx.globalAlpha=AA*.55;
      octx.lineWidth=VIEW.lw(AW);
      octx.setLineDash(ADS);
      octx.beginPath();
      if(an.dir==='v'){ octx.moveTo(x,wy0); octx.lineTo(x,wy1); }
      else { octx.moveTo(wx0,y); octx.lineTo(wx1,y); }
      octx.stroke(); octx.setLineDash(EMPTY_DASH); octx.globalAlpha=AA;
      VIEW.label(octx,an.dir==='v'?`x = ${x.toFixed(2)}`:`y = ${y.toFixed(2)}`,
        an.dir==='v'?x:wx0, an.dir==='v'?wy0:y, 6, -6, AC);
    }
    octx.restore();
  }
  /* ВЫДЕЛЕНИЕ: рамка обводки и габариты выбранного. Рисуем поверх пометок,
     чтобы подсветка не пряталась под ними. */
  if(drag&&drag.mode==='band'){
    const x0=Math.min(drag.x0,drag.x1), x1=Math.max(drag.x0,drag.x1);
    const y0=Math.min(drag.y0,drag.y1), y1=Math.max(drag.y0,drag.y1);
    octx.save();
    octx.strokeStyle=css('--accent'); octx.lineWidth=VIEW.lw(1);
    octx.setLineDash([VIEW.lw(4),VIEW.lw(3)]);
    octx.strokeRect(x0,y0,x1-x0,y1-y0);
    octx.globalAlpha=.08; octx.fillStyle=css('--accent'); octx.fillRect(x0,y0,x1-x0,y1-y0);
    octx.restore();
  }
  if(S.sel&&S.sel.length&&S.tool==='select'){
    octx.save();
    octx.strokeStyle=css('--accent'); octx.lineWidth=VIEW.lw(1);
    const floor=VIEW.lw(5);
    for(const i of S.sel){
      const an=a.annos[i]; if(!an) continue;
      const b=annoBounds(an); if(!b) continue;
      octx.setLineDash([VIEW.lw(3),VIEW.lw(2.5)]);
      octx.strokeRect(b[0]-floor,b[1]-floor,(b[2]-b[0])+2*floor,(b[3]-b[1])+2*floor);
      octx.setLineDash(EMPTY_DASH);
      // уголки: видно, что рамка — это выбор, а не часть рисунка
      octx.fillStyle=css('--accent');
      for(const [hx,hy] of [[b[0]-floor,b[1]-floor],[b[2]+floor,b[1]-floor],[b[0]-floor,b[3]+floor],[b[2]+floor,b[3]+floor]]){
        octx.beginPath(); octx.arc(hx,hy,VIEW.lw(2.4),0,7); octx.fill();
      }
    }
    octx.restore();
  }
  // координаты под курсором
  if(S.coords&&S.mouse){
    const col=css('--ink-3'), {x,y}=S.mouse;
    octx.strokeStyle=col; octx.globalAlpha=.45; octx.lineWidth=VIEW.lw(1);
    octx.setLineDash([VIEW.lw(3),VIEW.lw(3)]);
    const [wx0,wy1]=toWorld(0,0), [wx1,wy0]=toWorld(CW,CH);
    octx.beginPath();
    octx.moveTo(wx0,y); octx.lineTo(wx1,y); octx.moveTo(x,wy0); octx.lineTo(x,wy1);
    octx.stroke(); octx.setLineDash(EMPTY_DASH); octx.globalAlpha=1;
    VIEW.label(octx,`${x.toFixed(2)} ; ${y.toFixed(2)}${lengthUnit()}`,x,y,10,-10,col);
  }
  /* Ручки перетаскивания. Постоянные кружки засоряли рисунок, поэтому по
     умолчанию их видно только под курсором: подвели мышь к точке — ручка
     появилась, увели — исчезла. Режим задаётся настройкой «Ручки
     перетаскивания»: под курсором / всегда / никогда. */
  const hMode=prefGet('handles');
  if(a.def.dragPoints && hMode!=='never' && (S.tool==='cursor'||S.tool==='pan')){
    let pts=[]; try{ pts=a.def.dragPoints(a.params)||[]; }catch(_){}
    for(const q of pts){
      if(!isFinite(q.x)||!isFinite(q.y)) continue;
      if(hMode!=='always'){
        const held=drag&&drag.mode==='dragpt';           // пока тянем — ручка видна
        let near=held;
        if(!near&&S.ptr){
          const sp=toScreen(q.x,q.y);
          near=Math.hypot(sp[0]-S.ptr.px,sp[1]-S.ptr.py)<26;
        }
        if(!near) continue;
      }
      const rr=VIEW.lw(6.5);
      octx.fillStyle=css('--accent'); octx.globalAlpha=.16;
      octx.beginPath(); octx.arc(q.x,q.y,rr,0,7); octx.fill();
      octx.globalAlpha=1;
      octx.strokeStyle=css('--accent'); octx.lineWidth=VIEW.lw(1.6);
      octx.beginPath(); octx.arc(q.x,q.y,rr,0,7); octx.stroke();
      octx.beginPath();
      octx.moveTo(q.x-rr*0.45,q.y); octx.lineTo(q.x+rr*0.45,q.y);
      octx.moveTo(q.x,q.y-rr*0.45); octx.lineTo(q.x,q.y+rr*0.45);
      octx.stroke();
    }
  }
  if(S.snap&&S.tool!=='pan'){
    octx.fillStyle=css('--measure'); octx.globalAlpha=.7;
    for(const an of (a.def.anchors?a.def.anchors(a.state,a.params):[])){
      octx.beginPath(); octx.arc(an.x,an.y,VIEW.lw(3.5),0,7); octx.fill();
    }
    octx.globalAlpha=1;
  }
  { const im=modelTool(S.tool);
    if(im&&im.overlay){ octx.save(); try{ im.overlay(octx,toolContext(a,S.ptr?S.ptr.px:null,S.ptr?S.ptr.py:null)); }catch(e){ console.error(e); } octx.restore(); } }
  drawSceneChrome(a);
  updateEnergyBox(a);
  $('#btn-makeout').style.display = a.def.makeOutput ? '' : 'none';
  updateHistoBox(a);
  updatePVBox(a);
  const w=a.def.warn?a.def.warn(a.params,a.state):null;
  const wb=$('#warnbar');
  const showW = w && S.settings.events!==false;
  if((showW?w:'')!==wb.dataset.msg){ wb.dataset.msg=showW?w:''; wb.textContent=showW?w:''; wb.classList.toggle('hidden',!showW); }
  updateHud(a);
  if(isNarrow()) renderSheetReadouts();   // та же величина в шапке листа
  /* Часы в шапке — там же, где и остальное время: если от него ничего не
     зависит, бегущий счётчик только создаёт впечатление идущего процесса. */
  const clockOf=$('#clock');
  clockOf.classList.toggle('hidden', a.def.timeless || prefGet('clockShow')===false);
  /* У части сцен секунда сцены изображает другую единицу (у световых часов —
     наносекунду): её и пишем, иначе часы в шапке спорили бы с показаниями. */
  if(!a.def.timeless) clockOf.textContent=`t = ${a.state.t.toFixed(2)} ${a.def.timeUnit||'c'}`;
}

/* ================= ОБВЯЗКА СЦЕНЫ =================
   Пять необязательных слоёв поверх картинки, каждый со своим выключателем в
   настройках: оси координат, линейки по краям кадра, перекрестие курсора,
   мини-карта и заголовок сцены. Всё рисуется в ЭКРАННЫХ координатах на слое
   пометок — поэтому не зависит от зума и не мешает самой симуляции. */
function drawSceneChrome(a){
  const on=k=>prefGet(k)!==false;
  if(!on('axes')&&!on('edgeRuler')&&!on('crosshair')&&!on('miniMap')&&!on('sceneTitle')) return;
  octx.save(); octx.setTransform(DPR,0,0,DPR,0,0);
  octx.font='10px ui-monospace,monospace'; octx.textBaseline='middle';
  const ink3=css('--ink-3'), line=css('--line'), acc=css('--accent');
  const k=ppm();

  // --- оси координат: где в кадре начало отсчёта и куда растут x и y
  if(on('axes')){
    const o=toScreen(0,0);
    octx.strokeStyle=ink3; octx.globalAlpha=.55; octx.lineWidth=1;
    if(o[1]>=0&&o[1]<=CH){ octx.beginPath(); octx.moveTo(0,o[1]); octx.lineTo(CW,o[1]); octx.stroke(); }
    if(o[0]>=0&&o[0]<=CW){ octx.beginPath(); octx.moveTo(o[0],0); octx.lineTo(o[0],CH); octx.stroke(); }
    octx.globalAlpha=1;
    if(o[0]>=0&&o[0]<=CW&&o[1]>=0&&o[1]<=CH){
      octx.fillStyle=ink3;
      octx.fillText('0',o[0]+4,o[1]+9);
      octx.fillText('x',Math.min(CW-10,o[0]+42),o[1]-7);
      octx.fillText('y',o[0]+7,Math.max(9,o[1]-42));
    }
  }

  // --- линейки по краям кадра, как в графических редакторах
  if(on('edgeRuler')){
    const step=gridStep(), T=15;
    octx.globalAlpha=.86; octx.fillStyle=css('--panel');
    octx.fillRect(0,0,CW,T); octx.fillRect(0,0,T,CH); octx.globalAlpha=1;
    octx.strokeStyle=line; octx.lineWidth=1; octx.globalAlpha=.8;
    octx.beginPath(); octx.moveTo(0,T+.5); octx.lineTo(CW,T+.5);
    octx.moveTo(T+.5,0); octx.lineTo(T+.5,CH); octx.stroke(); octx.globalAlpha=1;
    octx.fillStyle=ink3;
    const [wx0,wy1]=toWorld(0,0), [wx1,wy0]=toWorld(CW,CH);
    for(let i=Math.ceil(wx0/step)*step;i<=wx1;i+=step){
      const sx=toScreen(i,0)[0]; if(sx<T) continue;
      octx.strokeStyle=line; octx.beginPath(); octx.moveTo(sx,T-4); octx.lineTo(sx,T); octx.stroke();
      octx.fillText(fmtShort(i),sx+2,7);
    }
    for(let j=Math.ceil(wy0/step)*step;j<=wy1;j+=step){
      const sy=toScreen(0,j)[1]; if(sy<T) continue;
      octx.strokeStyle=line; octx.beginPath(); octx.moveTo(T-4,sy); octx.lineTo(T,sy); octx.stroke();
      octx.save(); octx.translate(7,sy); octx.rotate(-Math.PI/2);
      octx.textAlign='center'; octx.fillText(fmtShort(j),0,0); octx.restore(); octx.textAlign='left';
    }
  }

  // --- перекрестие через весь кадр: точное прицеливание, как в CAD
  if(on('crosshair')&&S.ptr){
    octx.strokeStyle=acc; octx.globalAlpha=.3; octx.lineWidth=1;
    octx.setLineDash([4,4]);
    octx.beginPath();
    octx.moveTo(0,S.ptr.py+.5); octx.lineTo(CW,S.ptr.py+.5);
    octx.moveTo(S.ptr.px+.5,0); octx.lineTo(S.ptr.px+.5,CH);
    octx.stroke(); octx.setLineDash([]); octx.globalAlpha=1;
  }

  // --- мини-карта: где мы находимся относительно всей сцены
  if(on('miniMap')){
    let box=null;
    try{
      const pts=(a.def.anchors?a.def.anchors(a.state,a.params):[])||[];
      if(pts.length){
        const xs=pts.map(q=>q.x).filter(isFinite), ys=pts.map(q=>q.y).filter(isFinite);
        if(xs.length) box={x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)};
      }
    }catch(_){}
    if(box){
      const [vx0,vy1]=toWorld(0,0), [vx1,vy0]=toWorld(CW,CH);
      const wx0=Math.min(box.x0,vx0), wx1=Math.max(box.x1,vx1);
      const wy0=Math.min(box.y0,vy0), wy1=Math.max(box.y1,vy1);
      const wW=Math.max(wx1-wx0,1e-6), wH=Math.max(wy1-wy0,1e-6);
      const MW=86, MH=Math.max(34,Math.min(70,MW*wH/wW));
      const mx=CW-MW-8, my=CH-MH-8-MBOT;   // над плавающей панелью телефона
      const sc=Math.min(MW/wW,MH/wH);
      const P=(x,y)=>[mx+MW/2+(x-(wx0+wx1)/2)*sc, my+MH/2-(y-(wy0+wy1)/2)*sc];
      octx.globalAlpha=.82; octx.fillStyle=css('--panel'); octx.fillRect(mx,my,MW,MH); octx.globalAlpha=1;
      octx.strokeStyle=line; octx.lineWidth=1; octx.strokeRect(mx+.5,my+.5,MW,MH);
      const b0=P(box.x0,box.y1), b1=P(box.x1,box.y0);
      octx.strokeStyle=ink3; octx.globalAlpha=.7;
      octx.strokeRect(b0[0],b0[1],Math.max(2,b1[0]-b0[0]),Math.max(2,b1[1]-b0[1]));
      octx.globalAlpha=1;
      const v0=P(vx0,vy1), v1=P(vx1,vy0);
      octx.strokeStyle=acc; octx.lineWidth=1.4;
      octx.strokeRect(v0[0],v0[1],Math.max(3,v1[0]-v0[0]),Math.max(3,v1[1]-v0[1]));
    }
  }

  // --- заголовок сцены: чтобы снимок экрана был самодостаточным
  if(on('sceneTitle')){
    const t=a.def.title||'';
    octx.font='11px ui-monospace,monospace'; octx.fillStyle=ink3;
    const w=octx.measureText(t).width;
    octx.fillText(t,Math.max(4,(CW-w)/2),CH-8-MBOT);
  }
  octx.restore();
}
/* короткая подпись деления линейки: 2.5 вместо 2.50, 1e3 вместо 1000 */
function fmtShort(v){
  if(Math.abs(v)<1e-9) return '0';
  if(Math.abs(v)>=1e4||Math.abs(v)<1e-3) return (+v).toExponential(0);
  return String(+(+v).toFixed(2));
}
/* Панель показаний. Уменьшая её, пользователь раньше получал полосу прокрутки
   внутри крошечного окошка — прокручивать её мышью на сцене неудобно, да и
   выглядит чужеродно. Теперь полосы нет: сколько строк влезло, столько и
   показано, а про остальные честно сказано в последней строке. */
/* Показание-«флажок». Старые сцены пишут слово в колонку единиц, а в
   значение — 0 или 1: ['состояние', 0, 'стоит'] выходило «0.00 стоит».
   Смотрим на первое слово «единицы»: если это не единица измерения
   (м/с, кг·м², ·10⁶, %, «из», «раз», «электронов»…), значит, это текст —
   показываем его значением, а число-флажок прячем. */
const UNIT_ATOMS=new Set(('м см мм км нм мкм пм фм Мм с мс мкс нс фс мин ч сут год лет кг г т Н нН мкН кН Дж кДж МДж нДж мкДж '+
  'Вт кВт МВт Па кПа МПа ГПа мкПа К K °C эВ кэВ МэВ ГэВ В мВ кВ мкВ А мА мкА Ом кОм МОм Тл мТл мкТл нТл Гц кГц МГц ГГц ТГц '+
  'Кл мкКл нКл Ф мкФ нФ пФ Гн мГн Вб моль рад об дптр л атм дБ Бк % ° ‰ c e ħ a₀ I₀ τ '+
  'из раз отн. усл. усл.ед. ед. шт штук электронов фотонов частиц атомов ядер точек витков').split(' '));
function isUnit(u){
  const t=String(u).trim().split(/\s+/)[0];
  if(!t) return true;
  if(/^[·×(]/.test(t)) return true;                       // ·10⁶ м/с, ×10³ км, (поглощение)
  return t.replace(/[()²³⁻¹⁰⁴⁵⁶⁷⁸⁹\d]/g,'').split(/[\/·]/).every(x=>x===''||UNIT_ATOMS.has(x));
}
function reading(v,u){
  if(typeof v==='number' && (v===0||v===1||isNaN(v)) && typeof u==='string' && u && !isUnit(u))
    return {txt:true, v:u, u:''};
  if(typeof v==='string') return v===''?{txt:true, v:u||'', u:''}:{txt:true, v:v, u:u||''};
  // целые (номер уровня, число электронов, заряд Z) — без «.00»
  const whole_=Number.isInteger(v) && Math.abs(v)<1e4;
  return {txt:false, v:whole_?String(v):fmt(v), u:u||''};
}
function updateHud(a){
  if(typeof sceneDescription==='function') sceneDescription(a);
  const body=$('#hud-body'), panel=$('#hud'); if(!body||!panel) return;
  /* Показания — две колонки, а не выровненный пробелами текст. Раньше строка
     собиралась как `padEnd(14) + padStart(9) + единица`: при длинном названии
     или широкой единице она вылезала за панель и обрезалась на полуслове.
     Колонки решают это сами: подпись слева ужимается, число справа стоит на
     месте и не прыгает, когда меняется знак. */
  const data=a.def.readouts(a.state,a.params);
  const rows=data.map(([l,v,u])=>{ const q=reading(v,u);
    return `<div class="ro"><span class="ro-l">${vectorsHTML(esc(l))}</span>` +
    // значение может быть словом (фаза движения, режим) — выводим как есть
    `<span class="ro-v${q.txt?' ro-txt':''}">${esc(q.v)}</span>` +
    `<span class="ro-u">${esc(q.u)}</span></div>`; });
  const lh=parseFloat(getComputedStyle(body).lineHeight)||17;
  /* Обрезаем строки, только если размер панели чем-то ОГРАНИЧЕН: явной высотой
     (пользователь потянул за уголок) или max-height из темы (на телефоне).
     Мерить при этом надо по самому ограничению, а не по фактической высоте:
     содержимое влияет на высоту, высота — на число строк, и получилась бы
     петля, в которой панель ужимается до одной строки. И не по положению:
     перетащив панель вниз, пользователь просил её подвинуть, а не сократить. */
  const head=panel.querySelector('.fp-head');
  const headH=head?head.offsetHeight:0;
  let avail=Infinity;
  if(panel.style.height) avail=parseFloat(panel.style.height)-headH-13;
  else {
    const mh=parseFloat(getComputedStyle(panel).maxHeight);
    if(isFinite(mh)) avail=mh-headH-13;
  }
  let n=rows.length, bySize=false;
  if(isFinite(avail) && avail>0 && lh>0){
    const fits=Math.floor(avail/lh);
    if(fits<rows.length){ n=Math.max(1,fits-1); bySize=true; }   // строка «ещё N» тоже место занимает
  }
  /* по умолчанию панель показывает первые строки (настройка «hudRows»),
     остальные — по нажатию на «ещё N». Полная панель на узкой сцене
     закрывала половину рисунка. */
  // в деке стенда места хватает — показания видны все и сразу
  const limit=document.documentElement.dataset.lay==='bench'?0:(+prefGet('hudRows')||0);
  let collapse=false;
  if(!bySize && limit>0 && rows.length>limit+1){
    if(!S.hudFull) n=Math.min(n,limit); else collapse=true;
  }
  body.innerHTML = n>=rows.length ? rows.join('')+(collapse?`<div class="ro ro-more ro-btn">▴ свернуть до ${limit}</div>`:'')
    : rows.slice(0,n).concat([bySize?`<div class="ro ro-more">… ещё ${rows.length-n} — растяните панель</div>`
                                       :`<div class="ro ro-more ro-btn">▾ ещё ${rows.length-n}</div>`]).join('');
  if(!body.dataset.more){ body.dataset.more='1';
    body.addEventListener('click',e=>{ if(!e.target.closest('.ro-btn')) return;
      S.hudFull=!S.hudFull; const a2=A(); if(a2) updateHud(a2); }); }
}

/* ------------------------------- ГРАФИКИ -------------------------------- */
function buildGraphs(){
  const box=$('#gbox'), a=A(); box.innerHTML=''; gcanvas=[];
  /* Кнопку графиков прячем там, где графиков не бывает: все они строятся по
     времени, а у симуляций с признаком timeless от времени ничего не зависит —
     получилась бы горизонтальная прямая и ложное впечатление, что процесс
     идёт. Прятать надо именно кнопку, иначе она включает пустую панель. */
  const occur = !!(a && a.def.graphs && a.def.graphs.length && !a.def.timeless);
  const btnOf=$('#btn-graph'); if(btnOf) btnOf.classList.toggle('hidden',!occur);
  box.classList.toggle('off',!occur || !S.graphOn);
  if(!occur) return;
  a.def.graphs.forEach((g,i)=>{
    const nb=+a.params.bodies||1, two=nb>=2;
    const names=g.series||['тело 1','тело 2','тело 3'];
    const show2 = g.series ? (g.series.length>1) : two;
    const show3 = g.series ? (g.series.length>2) : nb>=3;
    const t=document.createElement('div'); t.className='gtitle';
    t.innerHTML=`<span>${g.label}, ${g.unit}</span>
      <span class="lg"><span class="sw" style="background:var(--g1,var(--accent))"></span>${names[0]}</span>
      ${show2?`<span class="lg"><span class="sw" style="background:var(--g2,var(--second))"></span>${names[1]}</span>`:''}
      ${show3?`<span class="lg"><span class="sw" style="background:var(--g3,var(--third,var(--danger)))"></span>${names[2]}</span>`:''}`;
    const c=document.createElement('canvas');
    c.className='gcv'; c.dataset.g=i;
    box.append(t,c); gcanvas.push(c);
    attachAnalysis(c);
  });
  const parse_=document.createElement('div'); parse_.className='g-an'; parse_.id='g-an';
  box.append(parse_);
  analysis=null; lastAnalysis='';
  requestAnimationFrame(resize);
}
/* цвет и штрих ряда графика: тело 1 — сплошная, 2 — штрих, 3 — точки */
function seriesColor(s){ return s===2?(css('--g3')||css('--third')||css('--danger')):s?(css('--g2')||css('--second')):(css('--g1')||css('--accent')); }
function seriesDash(s){ return s===2?[1.5,2.5]:s?[4,3]:[]; }
function drawGraphs(){
  const a=A(); if(!a||!S.graphOn||!gcanvas.length) return;
  if(S.settings.graphs===false) return;
  const H=a.hist; if(H.length<2){ updateAnalysis(a); return; }   // после сброса снять разбор
  /* Ось времени строится по РЕАЛЬНОМУ диапазону истории, а не от нуля.
     Раньше начало оси было жёстко привязано к t = 0, и стоило первой точке
     истории уехать вперёд, как кривая переставала доставать до левого края. */
  const {t0,tMax,span}=graphAxis(a);
  a.def.graphs.forEach((g,gi)=>{
    const cv=gcanvas[gi], ctx=cv.getContext('2d'); if(typeof SKETCH!=='undefined') SKETCH.wrap(ctx,{amp:0.6});
    const W=cv.width/DPR, Hh=cv.height/DPR;
    ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,Hh);
    let lo=Infinity,hi=-Infinity;
    for(const h of H) for(const y of h.v[gi]) if(y!==null&&isFinite(y)){ if(y<lo)lo=y; if(y>hi)hi=y; }
    if(!isFinite(lo)) return;
    if(hi-lo<1e-6){ hi+=1; lo-=1; }
    const pad=(hi-lo)*0.15; lo-=pad; hi+=pad;
    const X=t=>(t-t0)/span*(W-4)+2, Y=y=>Hh-4-(y-lo)/(hi-lo)*(Hh-8);
    if(lo<0&&hi>0){ ctx.strokeStyle=css('--line'); ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(0,Y(0)); ctx.lineTo(W,Y(0)); ctx.stroke(); }
    for(let s=0;s<H[H.length-1].v[gi].length&&s<3;s++){
      if(H[H.length-1].v[gi][s]==null) continue;
      ctx.strokeStyle=seriesColor(s); ctx.lineWidth=1.6;
      if(s) ctx.setLineDash(seriesDash(s));
      ctx.beginPath();
      let started=false;
      for(const h of H){ const y=h.v[gi][s]; if(y===null||!isFinite(y)) continue;
        started?ctx.lineTo(X(h.t),Y(y)):ctx.moveTo(X(h.t),Y(y)); started=true; }
      ctx.stroke(); ctx.setLineDash([]);
    }
    const ev=a.state.event;
    if(ev){
      ctx.strokeStyle=css('--measure'); ctx.lineWidth=1; ctx.setLineDash([3,3]);
      ctx.beginPath(); ctx.moveTo(X(ev.t),0); ctx.lineTo(X(ev.t),Hh); ctx.stroke(); ctx.setLineDash([]);
      if(gi===0&&ev.type==='meet'){
        ctx.fillStyle=css('--measure'); ctx.beginPath(); ctx.arc(X(ev.t),Y(ev.x),3.5,0,7); ctx.fill();
      }
    }
    if(analysis) drawAnalysis(ctx,a,gi,X,Y,W,Hh);
    ctx.fillStyle=css('--ink-3'); ctx.font='9px ui-monospace,monospace';
    ctx.fillText(fmt(hi),3,9); ctx.fillText(fmt(lo),3,Hh-3);
    // если начало истории уже не в нуле, честно показываем видимый интервал
    const tu=a.def.timeUnit||'c';
    const tlab = t0>0.05 ? `${t0.toFixed(1)}…${tMax.toFixed(1)} ${tu}` : `t=${tMax.toFixed(1)} ${tu}`;
    ctx.fillText(tlab,W-6-ctx.measureText(tlab).width,Hh-3);
  });
  updateAnalysis(a);
}

/* ------------------ ПРОИЗВОДНАЯ И ИНТЕГРАЛ НА ГРАФИКЕ ------------------
   Касание графика ставит касательную: её наклон — производная величины в
   этот момент. Протяжка по графику закрашивает площадь под кривой: она —
   интеграл, то есть накопленное изменение. Оба приёма из статей курса
   («Производная», «Интеграл») здесь видны на живой кривой.

   Главное — сверка. У части графиков в симуляциях помечено, чьей
   производной они являются (поле наклон, при нужде знак: ЭДС = −dΦ/dt).
   Тогда под графиками написано: «наклон x(t) в момент 1,2 с — 11,8 м/с;
   график v(t) в этот же момент — 11,8 м/с». То, что в учебнике говорится
   словами, здесь сходится числами. Связь помечена руками, а не выведена из
   единиц: у орбиты r(t) и v(t) единицы подходят, но v — не dr/dt.

   Наклон — квадратичная аппроксимация по точкам истории в окне вокруг
   момента (кривая записывается с шагом 1/40 с), площадь — трапеции.
   Время касания хранится абсолютным: пауза, прокрутка и прореживание
   истории его не сбивают; после сброса симуляции разбор снимается. */
let analysis=null, lastAnalysis='';
function graphAxis(a){
  const H=a.hist, t0=H[0].t, tMax=Math.max(H[H.length-1].t,t0+1e-3);
  return {t0,tMax,span:Math.max(tMax-t0,1e-3)};
}
function timeAtPoint(cv,clientX){
  const a=A(); if(!a||!a.hist||a.hist.length<2) return null;
  const r=cv.getBoundingClientRect(), {t0,span}=graphAxis(a);
  const W=r.width, x=clientX-r.left;
  return t0+Math.max(0,Math.min(1,(x-2)/(W-4)))*span;
}
/* Жесты на графике. Мышью: щелчок — касательная, протяжка — площадь.
   Пальцем случайно задеть график легко (листали панель — и вот уже
   касательная), поэтому на сенсорном экране касательная ставится только
   долгим нажатием, площадь — протяжкой вдоль оси времени, а короткое касание
   лишь убирает разбор. Вертикальная прокрутка через график проходит как
   обычно. Результат пишется прямо на графике, страницу никуда не уводит. */
function attachAnalysis(c){
  let thrust=null, hold=null;
  c.style.touchAction='pan-y';
  const clearHold=()=>{ if(hold){ clearTimeout(hold); hold=null; } };
  c.addEventListener('pointerdown',e=>{
    const t=timeAtPoint(c,e.clientX); if(t===null) return;
    const touch=e.pointerType!=='mouse';
    thrust={x:e.clientX,y:e.clientY,t,offsetBy:false,touch,held:false};
    if(touch){ clearHold(); hold=setTimeout(()=>{ if(thrust&&!thrust.offsetBy){ thrust.held=true; analysis={viewKind:'tangent',t1:thrust.t,g:+c.dataset.g}; drawGraphs(); if(navigator.vibrate) try{ navigator.vibrate(8); }catch(_){} } },380); }
    else try{ c.setPointerCapture(e.pointerId); }catch(_){}
  });
  c.addEventListener('pointermove',e=>{
    if(!thrust) return;
    const dx=Math.abs(e.clientX-thrust.x), dy=Math.abs(e.clientY-thrust.y);
    if(!thrust.offsetBy&&dx>(thrust.touch?12:6)&&dx>dy*1.3){ thrust.offsetBy=true; clearHold(); if(thrust.touch) try{ c.setPointerCapture(e.pointerId); }catch(_){} }
    else if(thrust.touch&&dy>10&&!thrust.offsetBy){ clearHold(); thrust=null; return; }   // это прокрутка
    if(thrust.offsetBy){ const t=timeAtPoint(c,e.clientX); if(t!==null) analysis={viewKind:'площадь',t1:thrust.t,t2:t,g:+c.dataset.g}; drawGraphs(); }
  });
  c.addEventListener('pointerup',()=>{
    clearHold(); if(!thrust) return;
    if(!thrust.offsetBy&&!thrust.held){
      if(thrust.touch) analysis=null;                    // короткое касание пальцем — убрать разбор
      else analysis={viewKind:'tangent',t1:thrust.t,g:+c.dataset.g};
    }
    thrust=null; drawGraphs();
  });
  c.addEventListener('pointercancel',()=>{ clearHold(); thrust=null; });
}
/* значение ряда в момент t — линейная интерполяция по истории */
function valueIn(H,gi,s,t){
  let lo=0,hi=H.length-1;
  if(t<=H[0].t) return H[0].v[gi][s];
  if(t>=H[hi].t) return H[hi].v[gi][s];
  while(hi-lo>1){ const m=(lo+hi)>>1; if(H[m].t<=t) lo=m; else hi=m; }
  const a=H[lo].v[gi][s], b=H[hi].v[gi][s];
  if(a===null||b===null||!isFinite(a)||!isFinite(b)) return null;
  return a+(b-a)*(t-H[lo].t)/Math.max(1e-12,H[hi].t-H[lo].t);
}
/* Значение и наклон в момент t — по многочлену через 5 ближайших точек
   истории (формула численного дифференцирования 4-го порядка). Центральная
   разность по двум соседям при записи раз в 1/40 с ошибается на (ωh)²/6 —
   на быстрых колебаниях это проценты; многочлен по пяти точкам — сотые
   доли процента. Значение парного графика берётся тем же многочленом, а не
   прямой между точками: иначе сравнивались бы разные приближения. */
function locally(H,gi,s,t,n){
  n=n||5;
  let k=0; while(k<H.length-1&&H[k].t<t) k++;
  let from_=Math.max(0,k-(n>>1)); const to=Math.min(H.length-1,from_+n-1); from_=Math.max(0,to-n+1);
  const xs=[],ys=[];
  for(let i=from_;i<=to;i++){ const y=H[i].v[gi][s]; if(y===null||!isFinite(y)) return null; xs.push(H[i].t-t); ys.push(y); }
  const m=xs.length; if(m<2) return null;
  const h=Math.max(1e-12,(xs[m-1]-xs[0])/(m-1));
  // Вандермонд в масштабе шага: c0 + c1·u + … , u = (tᵢ − t)/h
  const M=xs.map((x,i)=>{ const r=[]; let q=1; for(let j=0;j<m;j++){ r.push(q); q*=x/h; } r.push(ys[i]); return r; });
  for(let c=0;c<m;c++){
    let piv=c; for(let r=c+1;r<m;r++) if(Math.abs(M[r][c])>Math.abs(M[piv][c])) piv=r;
    if(!M[piv][c]) return null;
    const tmp=M[c]; M[c]=M[piv]; M[piv]=tmp;
    for(let r=0;r<m;r++) if(r!==c){ const f=M[r][c]/M[c][c]; for(let j=c;j<=m;j++) M[r][j]-=f*M[c][j]; }
  }
  return { y:M[0][m]/M[0][0], k:M[1][m]/M[1][1]/h };
}
function slopeIn(H,gi,s,t){ const l=locally(H,gi,s,t); return l?l.k:null; }
/* площадь под кривой между t1 и t2 — трапеции, со знаком */
function areaIn(H,gi,s,t1,t2){
  const a=Math.min(t1,t2), b=Math.max(t1,t2);
  const points=[[a,valueIn(H,gi,s,a)]];
  for(const h of H) if(h.t>a&&h.t<b) points.push([h.t,h.v[gi][s]]);
  points.push([b,valueIn(H,gi,s,b)]);
  let S=0;
  for(let i=1;i<points.length;i++){
    const [x0,y0]=points[i-1],[x1,y1]=points[i];
    if(y0===null||y1===null||!isFinite(y0)||!isFinite(y1)) return null;
    S+=(x1-x0)*(y0+y1)/2;
  }
  return t2>=t1?S:-S;
}
function drawAnalysis(ctx,a,gi,X,Y,W,Hh){
  const H=a.hist, g=a.def.graphs[gi], anion=analysis;
  const color_=seriesColor;
  ctx.save();
  ctx.strokeStyle=css('--measure'); ctx.lineWidth=1; ctx.setLineDash([2,3]);
  for(const t of anion.viewKind==='площадь'?[anion.t1,anion.t2]:[anion.t1]){ ctx.beginPath(); ctx.moveTo(X(t),0); ctx.lineTo(X(t),Hh); ctx.stroke(); }
  ctx.setLineDash([]);
  for(let s=0;s<H[H.length-1].v[gi].length&&s<3;s++){
    if(H[H.length-1].v[gi][s]==null) continue;
    if(anion.viewKind==='tangent'){
      const l=locally(H,gi,s,anion.t1); if(!l) continue;
      const y=l.y, k=l.k;
      const dt=(X(anion.t1+1)-X(anion.t1))>0 ? 0.18*W/(X(anion.t1+1)-X(anion.t1)) : 0;
      ctx.strokeStyle=css('--measure'); ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(X(anion.t1-dt),Y(y-k*dt)); ctx.lineTo(X(anion.t1+dt),Y(y+k*dt)); ctx.stroke();
      ctx.fillStyle=color_(s); ctx.beginPath(); ctx.arc(X(anion.t1),Y(y),3.2,0,7); ctx.fill();
    } else {
      const a1=Math.min(anion.t1,anion.t2), b1=Math.max(anion.t1,anion.t2);
      ctx.beginPath(); ctx.moveTo(X(a1),Y(0));
      const y1=valueIn(H,gi,s,a1); if(y1!==null) ctx.lineTo(X(a1),Y(y1));
      for(const h of H) if(h.t>a1&&h.t<b1&&h.v[gi][s]!==null) ctx.lineTo(X(h.t),Y(h.v[gi][s]));
      const y2=valueIn(H,gi,s,b1); if(y2!==null) ctx.lineTo(X(b1),Y(y2));
      ctx.lineTo(X(b1),Y(0)); ctx.closePath();
      ctx.globalAlpha=0.22; ctx.fillStyle=color_(s); ctx.fill(); ctx.globalAlpha=1;
    }
  }
  // итог — подписью на самом графике (по первому ряду), подробности — под графиками
  { const num=v=>typeof CALC!=='undefined'?CALC.num(v,3):(+v).toFixed(3), u=g.unit||'';
    let txt='';
    if(anion.viewKind==='tangent'){ const k=slopeIn(H,gi,0,anion.t1); if(k!==null&&isFinite(k)) txt=`наклон ${num(k)} ${u?u+'/с':''}`.trim(); }
    else { const v=areaIn(H,gi,0,Math.min(anion.t1,anion.t2),Math.max(anion.t1,anion.t2)); if(v!==null&&isFinite(v)) txt=`площадь ${num(v)} ${u?u+'·с':''}`.trim(); }
    if(txt){ ctx.font='600 11px ui-sans-serif,system-ui,sans-serif'; const w=ctx.measureText(txt).width+12, x0=W-w-4, y0=4;
      ctx.fillStyle=css('--panel'); ctx.globalAlpha=.92; ctx.fillRect(x0,y0,w,18); ctx.globalAlpha=1;
      ctx.strokeStyle=css('--measure'); ctx.lineWidth=1; ctx.strokeRect(x0+.5,y0+.5,w-1,17);
      ctx.fillStyle=css('--measure'); ctx.fillText(txt,x0+6,y0+13); }
  }
  ctx.restore();
}
/* Подпись графика без разметки и индексов — для текста разбора. */
function graphName(g){
  const t=String(g.label).replace(/<sub>(.*?)<\/sub>/g,'$1');
  const signOf=/^\S+\(t\)/.exec(t);                       // «x(t) — координата» → x(t)
  if(signOf) return signOf[0];
  let i=t.split(/\s+[—=]\s+/)[0].replace(/\s+во времени$/,'').trim();
  // «Угол» → «угол», но «ЭДС» остаётся ЭДС
  if(i.length>1&&i[1]!==i[1].toUpperCase()) i=i[0].toLowerCase()+i.slice(1);
  return i;
}
/* Единица наклона и площади: у связанного графика — его единица, иначе
   «единица/с» и «единица·с» как есть. Единицы графиков в разных единицах
   (угол в градусах, угловая скорость в рад/с) сверяются через вычислитель. */
function unitMultiplier(u){
  if(!u) return 1;
  try{ return hasCalc()? CALC.countUp('1 '+u).siv : NaN; }catch(_){ return NaN; }
}
function updateAnalysis(a){
  const box=document.getElementById('g-an'); if(!box) return;
  const H=a.hist, gs=a.def.graphs, anion=analysis;
  let html;
  if(!anion||!H.length||(anion.t1<H[0].t-1e-9)){
    analysis=null;
    html='';
  } else {
    // шум счёта вроде 7·10⁻¹⁶ при нулевом наклоне показываем нулём: мерилом
    // служит размах самого графика, а не абсолютный порог
    const span2=gi=>{ let m=0; for(const h of H) for(const y of h.v[gi]) if(y!==null&&isFinite(y)) m=Math.max(m,Math.abs(y)); return m; };
    const clean=(v,gi,measureOf)=>Math.abs(v)<1e-9*span2(gi)*(measureOf||1)?0:v;
    const t=v=>CALC?CALC.num(v,3):v.toFixed(2);
    const linesOf=[];
    const rowsOf=gi=>[0,1,2].filter(s=>H[H.length-1].v[gi][s]!=null).map(s=>({s,name_:(gs[gi].series||[])[s]}));
    const tail=(s,gi)=>rowsOf(gi).length>1?` (${gs[gi].series?gs[gi].series[s]:'тело '+(s+1)})`:'';
    if(anion.viewKind==='tangent'){
      linesOf.push(`<b>Касательная в момент ${t(anion.t1)} с.</b> Наклон касательной — производная: как быстро величина меняется именно сейчас.`);
      gs.forEach((g,gi)=>{
        for(const {s} of rowsOf(gi)){
          const k=slopeIn(H,gi,s,anion.t1); if(k===null) continue;
          // есть ли график, который объявлен производной этого?
          const j=gs.findIndex(x=>x.slope_===gi);
          if(j>=0){
            const gj=gs[j], signOf=gj.signOf||1;
            const kSI=k*unitMultiplier(g.unit), fj=unitMultiplier(gj.unit);
            const slopeInUnits=clean(kSI/fj*signOf,j), lu=locally(H,j,s,anion.t1), u=lu?lu.y:null;
            // у нуля относительная разница ничего не значит: 0,001 против 0,0012 —
            // это «20 %» — поэтому знаменатель не меньше 5 % размаха графика
            const mismatch=u!==null&&isFinite(slopeInUnits)? Math.abs(slopeInUnits-u)/Math.max(Math.abs(u),Math.abs(slopeInUnits),0.05*span2(j),1e-12) : NaN;
            linesOf.push(`Наклон графика «<i>${esc(graphName(g))}</i>»${tail(s,gi)}${signOf<0?', взятый с минусом':''}: ${t(slopeInUnits)} ${esc(gj.unit)}. `+
              `График «<i>${esc(graphName(gj))}</i>» в этот же момент: ${u===null?'—':t(u)} ${esc(gj.unit)}`+
              (isFinite(mismatch)?(mismatch<0.03?` — <span class="g-ok">совпадает</span>${mismatch>0.001?` (расхождение ${CALC.num(mismatch*100,2)} %)`:''}.`:` — расхождение ${CALC.num(mismatch*100,2)} %: здесь кривая меняется резче, чем записываются её точки (раз в 1/40 с), и наклон по ним неточен. Возьмите соседний момент.`):'.'));
          } else if(gi===anion.g) {
            // у графика нет пары — просто его наклон, и только у того, которого коснулись
            linesOf.push(`Наклон графика «<i>${esc(graphName(g))}</i>»${tail(s,gi)}: ${t(clean(k,gi,1/graphAxis(a).span))} ${esc(g.unit?g.unit+'/с':'1/с')}.`);
          }
        }
      });
    } else {
      const [a1,b1]=[anion.t1,anion.t2];
      linesOf.push(`<b>Площадь под кривой от ${t(Math.min(a1,b1))} до ${t(Math.max(a1,b1))} с.</b> Площадь — интеграл: сколько величина накопила за этот промежуток.`);
      gs.forEach((g,gi)=>{
        for(const {s} of rowsOf(gi)){
          const S=areaIn(H,gi,s,Math.min(a1,b1),Math.max(a1,b1)); if(S===null) continue;
          const i=g.slope_;
          if(i!==undefined){
            const gi2=gs[i], signOf=g.signOf||1;
            const SSI=S*unitMultiplier(g.unit)*signOf, fi=unitMultiplier(gi2.unit);
            const areaInUnits=clean(SSI/fi,i);
            const y1=valueIn(H,i,s,Math.min(a1,b1)), y2=valueIn(H,i,s,Math.max(a1,b1));
            const Δ=y1!==null&&y2!==null?y2-y1:null;
            const mismatch=Δ!==null&&isFinite(areaInUnits)? Math.abs(areaInUnits-Δ)/Math.max(Math.abs(Δ),Math.abs(areaInUnits),0.05*span2(i),1e-12) : NaN;
            linesOf.push(`Площадь под графиком «<i>${esc(graphName(g))}</i>»${tail(s,gi)}${signOf<0?', взятая с минусом':''}: ${t(areaInUnits)} ${esc(gi2.unit)}. `+
              `Изменение величины «<i>${esc(graphName(gi2))}</i>» за это время: ${Δ===null?'—':t(Δ)} ${esc(gi2.unit)}`+
              (isFinite(mismatch)?(mismatch<0.03||Math.abs(areaInUnits-Δ)<1e-9?` — <span class="g-ok">совпадает</span>.`:` — расхождение ${CALC.num(mismatch*100,2)} %.`):'.'));
          } else if(gi===anion.g) {
            linesOf.push(`Площадь под графиком «<i>${esc(graphName(g))}</i>»${tail(s,gi)}: ${t(clean(S,gi,graphAxis(a).span))} ${esc(g.unit?g.unit+'·с':'с')}.`);
          }
        }
      });
    }
    html=linesOf.map(x=>`<div>${x}</div>`).join('')+
      `<div class="g-act">${hasTechniques()?`<button class="op-chip" data-op="${anion.viewKind==='tangent'?'производная':'интеграл'}">${anion.viewKind==='tangent'?'что такое производная':'что такое интеграл'}</button>`:''}
       <button class="btn g-clear">убрать</button></div>`;
  }
  if(html===lastAnalysis) return;
  lastAnalysis=html; box.innerHTML=html;
  const x=box.querySelector('.g-clear'); if(x) x.onclick=()=>{ analysis=null; drawGraphs(); };
  const h2=box.querySelector('.op-chip'); if(h2) h2.onclick=e=>{ e.stopPropagation(); openTechnique(h2.dataset.op,null,h2); };
}

