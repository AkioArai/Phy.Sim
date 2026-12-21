'use strict';
/* ===================== ЖИВАЯ ТЕТРАДЬ: ПРИЁМЫ РИСОВАНИЯ =====================
   Общие приёмы для сцен в стиле «нарисовано карандашом, но честно».
   Правила стиля — в CLAUDE.md. Коротко:
   • величину показываем плотностью штриха, а не градиентом и не свечением;
   • графит — рисунок, синие чернила — векторы и графики, красный
     карандаш — одна ключевая величина;
   • дрожь линий делает SKETCH (js/sketch.js) и зависит от длины линии,
     не от времени, поэтому рисунок не «кипит».
   Здесь только рисование: физику сцена считает сама и передаёт числа.   */
const NB={
  /* Штриховка под кривой: вертикальные штрихи от базовой линии y0 до y(x).
     Штрихи стоят там, где накопленная площадь проходит кратные q, поэтому
     их густота пропорциональна высоте кривой (|ψ|², давление…). Привязка
     к накопленной площади, а не к сетке экрана: штрихи едут вместе с
     пакетом и не мерцают. xs, ys — мировые координаты, ys ≥ y0. */
  hatchUnder(ctx,v,xs,ys,y0,o){
    o=o||{}; const n=xs.length; if(n<2) return;
    let area=0; for(let i=1;i<n;i++) area+=Math.max(0,(ys[i]+ys[i-1])/2-y0)*(xs[i]-xs[i-1]);
    const q=o.q||area/(o.lines||60); if(!(q>0)) return;
    ctx.save(); ctx.strokeStyle=o.color||v.c('--ink-3'); ctx.lineWidth=v.lw(o.width||1); ctx.globalAlpha=o.alpha==null?0.75:o.alpha;
    ctx.beginPath(); let acc=0, next=q/2, drawn=0;
    for(let i=1;i<n&&drawn<(o.max||400);i++){
      const h0=Math.max(0,ys[i-1]-y0), h1=Math.max(0,ys[i]-y0), dA=(h0+h1)/2*(xs[i]-xs[i-1]);
      while(acc+dA>=next&&drawn<(o.max||400)){ const f=dA>0?(next-acc)/dA:0, x=xs[i-1]+(xs[i]-xs[i-1])*f, h=h0+(h1-h0)*f;
        if(h*ppm()>1.5){ ctx.moveTo(x,y0); ctx.lineTo(x+(o.slant||0)*h,y0+h); drawn++; } next+=q; }
      acc+=dA;
    }
    ctx.stroke(); ctx.restore();
  },
  /* Косая штриховка прямоугольника: шаг в пикселях, cross — вторым слоем
     поперёк. Плотность (шаг) задаёт сцена из величины. */
  hatchRect(ctx,v,x0,y0,x1,y1,o){
    o=o||{}; const k=ppm(), gap=Math.max(2.5,o.gap||6)/k, W=x1-x0, H=y1-y0; if(W<=0||H<=0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x0,y0,W,H); ctx.clip();
    ctx.strokeStyle=o.color||v.c('--ink-2'); ctx.lineWidth=v.lw(o.width||1); ctx.globalAlpha=o.alpha==null?0.7:o.alpha;
    const pass=(sgn)=>{ ctx.beginPath(); for(let s=-H;s<=W+H;s+=gap){ ctx.moveTo(x0+s,y0); ctx.lineTo(x0+s+sgn*H,y1); } ctx.stroke(); };
    pass(1); if(o.cross) pass(-1);
    ctx.restore();
  },
  /* Штриховка внутри произвольного контура: build(ctx) строит путь,
     bb — охватывающий прямоугольник {x0,y0,x1,y1} */
  hatchPath(ctx,v,build,bb,o){
    ctx.save(); ctx.beginPath(); build(ctx); ctx.clip();
    this.hatchRect(ctx,v,bb.x0,bb.y0,bb.x1,bb.y1,o); ctx.restore();
  },
  /* Полилиния по точкам (мировые координаты) */
  line(ctx,v,xs,ys,o){
    o=o||{}; ctx.save(); ctx.strokeStyle=o.color||v.c('--ink-2'); ctx.lineWidth=v.lw(o.width||1.6); if(o.alpha!=null) ctx.globalAlpha=o.alpha;
    if(o.dash) ctx.setLineDash([v.lw(5),v.lw(4)]);
    ctx.beginPath(); for(let i=0;i<xs.length;i++) i?ctx.lineTo(xs[i],ys[i]):ctx.moveTo(xs[i],ys[i]); ctx.stroke(); ctx.restore();
  },
  /* «Водопад» — поверхность f(x,t) в косой проекции. Срезы рисуем от
     дальнего к ближнему, каждый закрашиваем цветом листа: ближний срез
     закрывает дальние, и получается объём без 3D-движка. slices —
     [{ys:[…], tag}], xs общие (0…1 по ширине), высота ys — 0…1. */
  waterfall(ctx,v,slices,o){
    const n=slices.length; if(!n) return;
    const bg=v.c('--canvas')||'#111', ink=o.color||v.c('--ink-2'), m=o.xs.length;
    for(let j=0;j<n;j++){
      const s=slices[j], f=n>1?j/(n-1):1, ox=o.x+o.dx*(1-f), oy=o.y+o.dy*(1-f);   // последний срез — ближний, внизу слева
      ctx.save(); ctx.beginPath();
      for(let i=0;i<m;i++){ const X=ox+o.xs[i]*o.w, Y=oy+s.ys[i]*o.h; i?ctx.lineTo(X,Y):ctx.moveTo(X,Y); }
      ctx.lineTo(ox+o.w,oy); ctx.lineTo(ox,oy); ctx.closePath();
      ctx.fillStyle=bg; ctx.fill();
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(j===n-1?1.8:1); ctx.globalAlpha=0.35+0.65*f;
      ctx.beginPath(); for(let i=0;i<m;i++){ const X=ox+o.xs[i]*o.w, Y=oy+s.ys[i]*o.h; i?ctx.lineTo(X,Y):ctx.moveTo(X,Y); } ctx.stroke();
      ctx.restore();
    }
  },
  /* Лупа: рамка-выноска и тонкая линия к месту, которое она увеличивает */
  loupe(ctx,v,box,target,title){
    const ink3=v.c('--ink-3');
    ctx.save(); ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.globalAlpha=0.8;
    ctx.strokeRect(box.x,box.y,box.w,box.h);
    if(target){ ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.beginPath(); ctx.moveTo(box.x+box.w/2,box.y+box.h); ctx.lineTo(target[0],target[1]); ctx.stroke(); }
    ctx.restore();
    if(title) v.text(ctx,title,box.x,box.y+box.h+0.25,ink3,10,'left');
  }
};
globalThis.NB=NB;

/* ===================== ПОЛЕ ТЕТРАДИ =====================
   Карточка на поле холста в экранных пикселях: живые графики и формулы
   с числами текущего кадра. Сцена описывает её функцией def.margin(s,p):
     { lines:[ 'строка' | {t:'строка', c:'live'|'theory'|'ink'} ],
       plots:[ {title, xl, yl, x0,x1,y0,y1 (необязательно),
                series:[{pts:[[x,y],…] | f:x=>y, kind:'live'|'theory'}],
                dot:[x,y]} ] }
   live — синие чернила (расчёт), theory — красный карандаш пунктиром.
   На десктопе карточка стоит в левом верхнем углу и сцена вписывается
   рядом (viewInFrame считает её препятствием). На телефоне карточка —
   отдельная часть сцены в листалке частей (pagedView). */
NB.CARD={ w:250, pad:10, plotH:96, line:15 };
NB.cardSpec=function(a){
  if(!a||!a.def||typeof a.def.margin!=='function') return null;
  try{ return a.def.margin(a.state,a.params)||null; }catch(_){ return null; }
};
NB.cardPage=function(a){ return !!(a&&a.pages&&a.pages.rects[a.pages.k]&&a.pages.rects[a.pages.k].card); };
/* Прямоугольник карточки в пикселях холста {l,t,w,h} или null */
NB.cardRect=function(a,spec){
  spec=spec||NB.cardSpec(a); if(!spec) return null;
  if(a.pages) return NB.cardPage(a)?{l:12,t:46,w:CW-24,h:CH-58,full:true}:null;
  if(CW<520||CH<260) return null;                         // узкий холст без частей — карточку не рисуем
  const C=NB.CARD, w=Math.min(C.w,Math.round(CW*0.34)), np=(spec.plots||[]).length, nl=(spec.lines||[]).length;
  let h=C.pad*2+nl*C.line+np*(C.plotH+2*11+22);
  /* полоса предупреждения сцены лежит поверх холста сверху — карточку опускаем под неё */
  const wb=typeof document!=='undefined'&&document.getElementById('warnbar');
  const t=wb&&!wb.classList.contains('hidden')&&wb.offsetHeight? wb.offsetHeight+16 : 10;
  h=Math.min(h,CH-t-10);
  return {l:10,t,w,h};
};
NB.card=function(ctx,a){
  const spec=NB.cardSpec(a), R=spec&&NB.cardRect(a,spec); if(!R) return;
  const C=NB.CARD, ink=css('--ink-2'), ink3=css('--ink-3'), bg=css('--canvas')||'#111';
  const col={live:css('--accent')||ink, theory:css('--warn')||css('--bad')||ink3, ink};
  const big=!!R.full, fs=big?13:11, lh=big?20:C.line;
  ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
  if(big){ ctx.fillStyle=bg; ctx.fillRect(0,0,CW,CH); }
  ctx.fillStyle=bg; ctx.fillRect(R.l,R.t,R.w,R.h);
  ctx.strokeStyle=ink3; ctx.lineWidth=1; ctx.globalAlpha=0.8; ctx.strokeRect(R.l+0.5,R.t+0.5,R.w-1,R.h-1); ctx.globalAlpha=1;
  ctx.textBaseline='middle'; ctx.textAlign='left';
  let y=R.t+C.pad+lh/2; const x=R.l+C.pad, W=R.w-2*C.pad;
  for(const L of spec.lines||[]){
    const o=typeof L==='string'?{t:L}:L; if(y>R.t+R.h-6) break;
    ctx.font=(o.b?'600 ':'')+sceneFont(fs); ctx.fillStyle=col[o.c]||ink;
    NB.fitText(ctx,o.t.replace(/_/g,''),x,y,W); y+=lh;   // «F_max» в тетради пишется как Fmax
  }
  const plots=spec.plots||[]; if(plots.length){
    const room=R.t+R.h-C.pad-(y-lh/2), ph=Math.max(40,Math.min(big?220:C.plotH,room/plots.length-(2*fs+22)));
    for(const P of plots){ y=NB.miniPlot(ctx,P,x,y-lh/2+6,W,ph,fs,col,ink3)+8; if(y>R.t+R.h) break; }
  }
  ctx.restore();
};
/* Текст, ужатый по ширине: длинную строку обрезаем многоточием */
NB.fitText=function(ctx,t,x,y,W){
  t=String(t); if(ctx.measureText(t).width<=W){ ctx.fillText(t,x,y); return; }
  while(t.length>2&&ctx.measureText(t+'…').width>W) t=t.slice(0,-1);
  ctx.fillText(t+'…',x,y);
};
NB.fmt=function(v){ const a=Math.abs(v); if(!isFinite(v)) return '—'; if(a<1e-9) return '0';
  if(a>=1e6||a<0.01){ const e=Math.floor(Math.log10(a)), m=v/Math.pow(10,e);
    return (m.toFixed(1)+'·10'+String(e).replace(/-/,'⁻').replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d])).replace('.',',').replace(/^-/,'−'); }
  const s=a>=100?v.toFixed(0):a>=10?v.toFixed(1):v.toFixed(2);
  return s.replace('.',',').replace(/^-/,'−'); };
/* Маленький график в пикселях; возвращает нижний край */
NB.miniPlot=function(ctx,P,x,top,W,H,fs,col,ink3){
  /* series: {pts|f, kind, color} — линии; {dots:[{x,y,σ}]} — точки журнала
     с усами ±σ; {bars:[…], a, d} — столбики гистограммы. P.logY — лог. шкала. */
  const ser=P.series||[]; let x0=P.x0,x1=P.x1,y0=P.y0,y1=P.y1;
  const pts=ser.map(S=>S.pts||(S.dots?S.dots.map(q=>[q.x,q.y]):S.bars?S.bars.map((b,i)=>[S.a+(i+0.5)*S.d,b]):[]));
  const all=[].concat(...pts);
  if(x0==null) x0=all.length?Math.min(...all.map(q=>q[0])):0;
  if(x1==null) x1=all.length?Math.max(...all.map(q=>q[0])):1;
  if(!(x1>x0)) x1=x0+1;
  const fv=ser.map(S=>{ if(!S.f) return null; const r=[]; for(let i=0;i<=60;i++){ const t=x0+(x1-x0)*i/60; r.push([t,S.f(t)]); } return r; });
  const ys=all.map(q=>q[1]).concat(...fv.filter(Boolean).map(r=>r.map(q=>q[1]))).filter(isFinite);
  if(y0==null) y0=ys.length?Math.min(0,...ys):0;
  if(y1==null) y1=ys.length?Math.max(...ys):1;
  if(!(y1>y0)){ y1=y0+1; }
  const lg=!!P.logY&&y0>0;
  if(!lg){ const pad=(y1-y0)*0.06; if(P.y0==null) y0-=pad*(y0<0?1:0); if(P.y1==null) y1+=pad; }
  const ly=v=>lg?Math.log10(Math.max(v,1e-300)):v, yA=ly(y0), yB=ly(y1);
  const tH=fs+6, gx=x+30, gy=top+tH, gw=W-34, gh=H;
  const X=t=>gx+(t-x0)/(x1-x0)*gw, Y=v=>gy+gh-(ly(v)-yA)/(yB-yA)*gh;
  ctx.font=sceneFont(fs); ctx.fillStyle=ink3; ctx.textAlign='left'; NB.fitText(ctx,P.title||'',x,top+fs/2+1,W);
  ctx.strokeStyle=ink3; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(gx,gy); ctx.lineTo(gx,gy+gh); ctx.lineTo(gx+gw,gy+gh); ctx.stroke();
  if(!lg&&y0<0&&y1>0){ ctx.globalAlpha=0.4; ctx.beginPath(); ctx.moveTo(gx,Y(0)); ctx.lineTo(gx+gw,Y(0)); ctx.stroke(); ctx.globalAlpha=1; }
  ctx.font=sceneFont(fs-1); ctx.textAlign='right';
  ctx.fillText(NB.fmt(y1),gx-3,gy+4); ctx.fillText(NB.fmt(y0),gx-3,gy+gh-3);
  ctx.textAlign='left'; ctx.fillText(NB.fmt(x0),gx,gy+gh+fs/2+3);
  ctx.textAlign='right'; ctx.fillText((P.xl?P.xl+' ':'')+NB.fmt(x1),gx+gw,gy+gh+fs/2+3);
  ctx.save(); ctx.beginPath(); ctx.rect(gx,gy-2,gw+2,gh+4); ctx.clip();
  const colOf=(S,th)=>S.color?(S.color.slice(0,2)==='--'?(css(S.color)||col.ink):S.color):(th?col.theory:col.live);
  ser.forEach((S,i)=>{
    if(S.bars){ ctx.fillStyle=colOf(S,false); ctx.globalAlpha=0.35; const yb=Y(lg?y0:Math.max(y0,0));
      S.bars.forEach((b,j)=>{ if(!(b>0)) return; const a=X(S.a+j*S.d), e=X(S.a+(j+1)*S.d), yt=Y(b); ctx.fillRect(Math.min(a,e),yt,Math.abs(e-a)*0.9,yb-yt); });
      ctx.globalAlpha=1; return; }
    if(S.dots){ const c=colOf(S,false); ctx.strokeStyle=c; ctx.fillStyle=c; ctx.lineWidth=1.2;
      S.dots.forEach(q=>{ const px=X(q.x), py=Y(q.y); if(!isFinite(px)||!isFinite(py)) return;
        const sg=q.σ||q.s||0;
        if(sg>0){ const a=Y(lg?Math.max(q.y-sg,y0):q.y-sg), b=Y(q.y+sg); ctx.beginPath(); ctx.moveTo(px,a); ctx.lineTo(px,b); ctx.moveTo(px-2.5,a); ctx.lineTo(px+2.5,a); ctx.moveTo(px-2.5,b); ctx.lineTo(px+2.5,b); ctx.stroke(); }
        if(!S.bare) ctx.fillRect(px-2.5,py-2.5,5,5); });
      return; }
    const r=S.pts||fv[i]; if(!r||r.length<2) return;
    const th=S.kind==='theory'; ctx.strokeStyle=colOf(S,th); ctx.lineWidth=th?1.3:1.8;
    ctx.setLineDash(th?[5,4]:[]); ctx.beginPath(); let pen=false; r.forEach(q=>{ if(!isFinite(q[1])||(lg&&!(q[1]>0))){ pen=false; return; } const px=X(q[0]), py=Y(q[1]); pen?ctx.lineTo(px,py):ctx.moveTo(px,py); pen=true; }); ctx.stroke(); });
  ctx.setLineDash([]);
  if(P.dot&&isFinite(P.dot[1])){ ctx.fillStyle=col.live; ctx.beginPath(); ctx.arc(X(P.dot[0]),Y(P.dot[1]),3,0,7); ctx.fill(); }
  ctx.restore();
  return gy+gh+fs+4;
};
/* Запись ряда для графиков на полях: строка [t, …] раз в every секунд,
   не больше max строк (старые прореживаем через одну — график не рвётся). */
NB.rec=function(s,row,every,max){
  const tr=s.tr||(s.tr=[]), last=tr.length?tr[tr.length-1][0]:-Infinity;
  if(row[0]-last<every-1e-9) return;
  tr.push(row); if(tr.length>(max||300)){ const k=[]; for(let i=0;i<tr.length;i+=2) k.push(tr[i]); s.tr=k; }
};
NB.col=function(s,j){ return (s.tr||[]).map(r=>[r[0],r[j]]); };
