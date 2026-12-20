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
