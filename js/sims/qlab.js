'use strict';
/* =============================================================================
   КВАНТОВАЯ ЛАБОРАТОРИЯ: общий набор приборов

   Квантовый объект нельзя увидеть — ни волну, ни облако, ни электрон в
   полёте. Видно другое: щелчок детектора, число на табло счётчика, ток на
   пикоамперметре, точку на экране. Из этих показаний и складывается всё,
   что мы о кванте знаем. Поэтому квантовые сцены с 10.2.0 устроены как
   лабораторный стенд: источник, установка, детекторы, табло, журнал
   измерений и график с погрешностями. Теория — кривая поверх данных, её
   включают, чтобы сравнить, а не чтобы смотреть вместо опыта.

   Что здесь есть:
     • случайность с зерном: rnd, гаусс, пуассон — одинаковые настройки дают
       одинаковые данные, а статистика сходится к теории как в опыте;
     • детектор: эффективность, тёмный счёт (фон) и мёртвое время —
       реальный счётчик никогда не считает «идеально»;
     • рисунок приборов: корпус, табло, кнопка, детектор, луч, вспышка щелчка;
     • график: оси с делениями, точки с погрешностью ±σ, столбики, кривая;
     • журнал измерений: точки, снятые кнопкой «Записать», переживают смену
       параметров (сцена при смене параметров перезапускается, а журнал — нет),
       по ним проводится прямая МНК (лабМНК из lab.js);
     • кнопки на приборах: сцена рисует их через ЛАБ.кнопка, а нажатие
       приходит через def.нажать (обработчик в app.js) — кнопка работает при
       любом инструменте, кроме рисующих;
     • щелчок звуком (по желанию): короткий шумовой импульс, как у счётчика
       Гейгера, не чаще 40 раз в секунду.
   ============================================================================= */
const LAB={
  /* ---------------- случайность ---------------- */
  rnd(s){ return ART.rnd(s); },
  gaussOf(s){ return ART.gaussOf(s); },
  /* число событий за интервал при среднем μ: точно при малых μ, нормально при больших */
  poisson(s,μ){
    if(!(μ>0)) return 0;
    if(μ<40){ const L=Math.exp(-μ); let k=0, p=1; do{ k++; p*=this.rnd(s); } while(p>L && k<400); return k-1; }
    return Math.max(0,Math.round(μ+Math.sqrt(μ)*this.gaussOf(s)));
  },
  /* Счётчик за время dt: истинная частота rate (1/с) → зарегистрировано.
     eff — эффективность (доля, 0…1), фон — тёмный счёт (1/с),
     мёртвое — мёртвое время τ (с): непродлевающийся счётчик видит
     n/(1 + nτ) из n. */
  count_(s,rate,dt,d){
    d=d||{}; const eff=d.eff==null?1:d.eff, bg=d.bg||0, τ=d.deadTime||0;
    let n=Math.max(0,rate)*eff+bg;
    if(τ>0) n=n/(1+n*τ);
    return this.poisson(s,n*dt);
  },
  σ(N){ return Math.sqrt(Math.max(N,1)); },

  /* ---------------- журнал измерений ----------------
     Живёт вне состояния сцены: смена параметра перезапускает сцену, а
     точки, снятые при прежних параметрах, должны остаться. */
  _log:{},
  journalOf(name_){ return this._log[name_]||(this._log[name_]=[]); },
  recordIt(name_,point){ const log=this.journalOf(name_); log.push(point); if(log.length>200) log.shift(); this.buttonFlash=performance.now(); },
  clearIt(name_){ this._log[name_]=[]; },
  lsq(points,viaZero){
    if(typeof labLSQ!=='function' || points.length<2) return null;
    return labLSQ(points.map(q=>q.x),points.map(q=>q.y),!!viaZero);
  },

  /* ---------------- щелчки ---------------- */
  clickOne(s,x,y,color_){
    (s.sch||(s.sch=[])).push({x,y,t:s.t,c:color_});
    if(s.sch.length>80) s.sch.shift();
    this.soundOf();
  },
  clicks(ctx,v,s,r){
    if(!s.sch) return;
    const R=r||0.11;
    for(const q of s.sch){
      const age=s.t-q.t; if(age<0||age>0.25) continue;
      const k=1-age/0.25;
      ctx.globalAlpha=k; ctx.fillStyle=q.c||v.c('--measure');
      ctx.fillRect(q.x-R*0.5,q.y-R*0.5,R,R);
      ctx.strokeStyle=q.c||v.c('--measure'); ctx.lineWidth=v.lw(1.4);
      const rr=R*(0.7+1.6*(1-k)); ctx.strokeRect(q.x-rr,q.y-rr,2*rr,2*rr);
    }
    ctx.globalAlpha=1;
  },
  /* звук щелчка — по флажку сцены (p.snd), только у открытой и идущей сцены */
  _sound:null, _soundT:0, soundOn:false,
  soundOf(){
    if(!this.soundOn) return;
    try{
      const now=performance.now(); if(now-this._soundT<25) return; this._soundT=now;
      const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
      const ac=this._sound||(this._sound=new AC());
      if(ac.state==='suspended') ac.resume();
      const n=Math.floor(ac.sampleRate*0.004), b=ac.createBuffer(1,n,ac.sampleRate), d=b.getChannelData(0);
      for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
      const src=ac.createBufferSource(), g=ac.createGain(); g.gain.value=0.35;
      src.buffer=b; src.connect(g); g.connect(ac.destination); src.start();
    }catch(_){}
  },

  /* ---------------- цвета темы ---------------- */
  colOf(v){ return {ink:v.c('--ink'), ink2:v.c('--ink-2'), ink3:v.c('--ink-3'), line:v.c('--line'),
    panel:v.c('--panel')||'#fff', panel2:v.c('--panel-2')||'#eee', canvas:v.c('--canvas')||'#fff',
    acc:v.c('--accent'), meas:v.c('--measure'), dang:v.c('--danger'), ok:v.c('--ok'), sec:v.c('--second')}; },
  /* пиксели экрана → единицы сцены */
  px(n){ return n/(typeof ppm==='function'?ppm():40); },

  /* ---------------- рисунок приборов ---------------- */
  rectOf(ctx,x,y,w,h,r){
    r=Math.min(r||0,w/2,h/2);
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  },
  /* корпус прибора: плоская панель, линия чернил, название в левом верхнем углу */
  meter(ctx,v,x,y,w,h,name_,opts){
    const c=this.colOf(v); opts=opts||{};
    this.rectOf(ctx,x,y,w,h,this.px(4));
    ctx.fillStyle=opts.bg||c.panel; ctx.fill();
    ctx.strokeStyle=opts.lineSeg||c.line; ctx.lineWidth=v.lw(1.2); ctx.stroke();
    if(name_) v.text(ctx,name_,x+this.px(8),y+h-this.px(10),c.ink3,opts.fontPx||9.5,'left',true);
  },
  /* табло: тёмное окно с крупными цифрами и подписью над ним */
  displayOf(ctx,v,x,y,w,h,text_,opts){
    /* табло — окно в цвет фона сцены с тонкой рамкой; цифры цветом акцента, единица слева мелко.
       Раньше окно заливалось цветом чернил: на тёмной теме выходил белый прямоугольник. */
    const c=this.colOf(v); opts=opts||{};
    this.rectOf(ctx,x,y,w,h,this.px(4));
    ctx.fillStyle=c.canvas; ctx.fill();
    ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(1.2); ctx.stroke();
    const fontPx=opts.fontPx||Math.max(10,Math.min(20,h*ppm()*0.5));
    v.text(ctx,text_,x+w-this.px(9),y+h/2,opts.color_||c.acc,fontPx,'right',true);
    if(opts.unitOf_) v.text(ctx,opts.unitOf_,x+this.px(8),y+h/2,c.ink3,Math.max(8,Math.min(10,fontPx*0.6)),'left');
    if(opts.name_) v.text(ctx,opts.name_,x,y+h+this.px(8),c.ink3,opts.nameFontSize||9,'left');
  },
  /* кнопка на приборе. Прямоугольник запоминается в экранных пикселях —
     нажатие (def.нажать → ЛАБ.нажать) ищет его здесь. */
  _buttons:[],
  frame(){ this._buttons.length=0; },
  buttonOf(ctx,v,x,y,w,h,text_,actionOf,opts){
    const c=this.colOf(v); opts=opts||{};
    const fresh=this._pressed===text_ && performance.now()-this._pressedT<220;
    this.rectOf(ctx,x,y,w,h,this.px(4));
    ctx.fillStyle=fresh?c.acc:(opts.on?c.acc:c.canvas); ctx.fill();
    ctx.strokeStyle=c.acc; ctx.lineWidth=v.lw(1.4); ctx.stroke();
    // подпись ужимается под ширину кнопки, а не вылезает на соседнюю
    const wPx=w*(typeof ppm==='function'?ppm():40)-10, k=v.textK||1;
    let fs=opts.fontPx||10, label_=String(text_);
    const need=f=>label_.length*f*k*0.62;
    while(fs>7&&need(fs)>wPx) fs-=0.5;
    while(label_.length>3&&need(fs)>wPx) label_=label_.slice(0,-2)+'…';
    v.text(ctx,label_,x+w/2,y+h/2,(fresh||opts.on)?(v.c('--on-accent')||'#fff'):c.acc,fs,'center',true);
    if(typeof toScreen==='function'){
      const [x0,y0]=toScreen(x,y+h), [x1,y1]=toScreen(x+w,y);
      this._buttons.push({x0:Math.min(x0,x1)-4,x1:Math.max(x0,x1)+4,y0:Math.min(y0,y1)-4,y1:Math.max(y0,y1)+4,text_: text_,actionOf});
    }
  },
  _pressed:null, _pressedT:0,
  onPress(s,p,wx,wy,px,py){
    for(let i=this._buttons.length-1;i>=0;i--){ const b=this._buttons[i];
      if(px>=b.x0&&px<=b.x1&&py>=b.y0&&py<=b.y1){ this._pressed=b.text_; this._pressedT=performance.now(); try{ b.actionOf(s,p); }catch(e){ console.warn(e); } return true; } }
    return false;
  },
  /* луч — путь пучка тонким пунктиром: где летит частица, мы не видим */
  ray(ctx,v,points,color_,alpha){
    ctx.save(); ctx.strokeStyle=color_; ctx.globalAlpha=alpha==null?0.5:alpha; ctx.lineWidth=v.lw(1.2);
    ctx.setLineDash([v.lw(5),v.lw(4)]); ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); ctx.restore();
  },
  /* свет — плоская полоса цвета длины волны, без «волн» */
  beamOf(ctx,v,x0,y0,x1,y1,w0,w1,color_,alpha){
    const a=Math.atan2(y1-y0,x1-x0), nx=-Math.sin(a), ny=Math.cos(a);
    ctx.save(); ctx.fillStyle=color_; ctx.globalAlpha=alpha==null?0.35:alpha; ctx.beginPath();
    ctx.moveTo(x0+nx*w0/2,y0+ny*w0/2); ctx.lineTo(x1+nx*w1/2,y1+ny*w1/2);
    ctx.lineTo(x1-nx*w1/2,y1-ny*w1/2); ctx.lineTo(x0-nx*w0/2,y0-ny*w0/2); ctx.closePath(); ctx.fill(); ctx.restore();
  },
  /* источник: корпус с выходным окном справа (повёрнутый на угол ang) */
  sourceOf(ctx,v,x,y,w,h,name_,ang){
    /* корпус источника: тёмный блок с рёбрами охлаждения и светлым выходным окном справа */
    const c=this.colOf(v);
    ctx.save(); ctx.translate(x,y); if(ang) ctx.rotate(ang);
    this.rectOf(ctx,-w,-h/2,w,h,this.px(4)); ctx.fillStyle=c.panel2; ctx.fill(); ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.3); ctx.stroke();
    ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(1);
    for(let i=1;i<4;i++){ const xx=-w+i*w*0.18; ctx.beginPath(); ctx.moveTo(xx,-h*0.32); ctx.lineTo(xx,h*0.32); ctx.stroke(); }
    ctx.fillStyle=c.ink3; ctx.fillRect(-this.px(3),-h*0.22,this.px(6),h*0.44);
    ctx.fillStyle=c.meas; ctx.fillRect(this.px(1),-h*0.14,this.px(3),h*0.28);
    ctx.restore();
    if(name_) v.text(ctx,name_,x-w/2,y-h/2-this.px(11),c.ink3,9.5,'center');
  },
  /* детектор: корпус с окном, повёрнут окном к углу ang; вкл — подсвечен */
  detector(ctx,v,x,y,ang,opts){
    const c=this.colOf(v); opts=opts||{};
    const L=opts.L||0.9, Wd=opts.W||0.42;
    ctx.save(); ctx.translate(x,y); ctx.rotate(ang||0);
    this.rectOf(ctx,0,-Wd/2,L,Wd,this.px(3));
    ctx.fillStyle=opts.color_||c.ink2; ctx.fill();
    ctx.fillStyle=opts.lit?c.meas:c.canvas; ctx.fillRect(-this.px(2),-Wd*0.32,this.px(5),Wd*0.64);
    ctx.restore();
    if(opts.name_) v.text(ctx,opts.name_,x+(opts.dx||0),y+(opts.dy!=null?opts.dy:-Wd/2-this.px(12)),c.ink3,9,'center');
  },
  /* счётчик Гейгера: трубка с окном слюды */
  geiger(ctx,v,x,y,L,opts){
    const c=this.colOf(v); opts=opts||{}; const r=0.22;
    this.rectOf(ctx,x,y-r,L,2*r,r); ctx.fillStyle=c.panel2; ctx.fill(); ctx.strokeStyle=c.ink2; ctx.lineWidth=v.lw(1.4); ctx.stroke();
    ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(x+0.08,y); ctx.lineTo(x+L-0.15,y); ctx.stroke();
    ctx.fillStyle=opts.lit?c.meas:c.ink2; ctx.fillRect(x-this.px(3),y-r*0.8,this.px(4),r*1.6);
  },

  /* ---------------- графики ---------------- */
  ticks(a,b,n){
    const span=Math.abs(b-a)||1, step0=span/(n||5), mag=Math.pow(10,Math.floor(Math.log10(step0)));
    const k=step0/mag, step=(k<1.5?1:k<3.5?2:k<7.5?5:10)*mag;
    const out=[]; for(let t=Math.ceil(Math.min(a,b)/step)*step;t<=Math.max(a,b)+step*1e-9;t+=step) out.push(Math.abs(t)<step*1e-9?0:t);
    return out;
  },
  /* рамка графика: G = {x, y, w, h, x0, x1, y0, y1, xl, yl, имя, логY}.
     Возвращает отображение {X, Y, x, y, w, h} — данные → сцена (с полями). */
  graphOf(ctx,v,G){
    const c=this.colOf(v);
    this.meter(ctx,v,G.x,G.y,G.w,G.h,G.name_);
    const mL=this.px(G.fieldL||40), mB=this.px(24), mT=this.px(G.name_?24:10), mR=this.px(10);
    const x=G.x+mL, y=G.y+mB, w=Math.max(0.2,G.w-mL-mR), h=Math.max(0.2,G.h-mB-mT);
    const ly=v=>G.logY?Math.log10(Math.max(v,1e-300)):v;
    const yA=ly(G.y0), yB=ly(G.y1);
    const M={x,y,w,h,
      X:t=>x+w*(t-G.x0)/(G.x1-G.x0),
      Y:t=>y+h*(ly(t)-yA)/((yB-yA)||1)};
    // деления
    ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(1);
    ctx.beginPath(); ctx.moveTo(x,y+h); ctx.lineTo(x,y); ctx.lineTo(x+w,y); ctx.stroke();
    const fontPx=8.5;
    // деления прореживаем по месту в пикселях: подписи не должны слипаться
    const ppm_=typeof ppm==='function'?ppm():40, thin=(arr,room)=>{ while(arr.length>Math.max(2,room)) arr=arr.filter((_,i)=>i%2===0); return arr; };
    for(const t of thin(this.ticks(G.x0,G.x1,G.nx||5),w*ppm_/34)){ const X=M.X(t); if(X<x-1e-9||X>x+w+1e-9) continue;
      ctx.beginPath(); ctx.moveTo(X,y); ctx.lineTo(X,y+this.px(4)); ctx.stroke();
      v.text(ctx,numberOnScene(t,2),X,y-this.px(9),c.ink3,fontPx,'center'); }
    if(G.logY){
      for(let e=Math.ceil(yA);e<=Math.floor(yB);e++){ const Y=y+h*(e-yA)/((yB-yA)||1);
        ctx.beginPath(); ctx.moveTo(x,Y); ctx.lineTo(x+this.px(4),Y); ctx.stroke();
        v.text(ctx,(e>=-2&&e<=3)?String(+Math.pow(10,e).toFixed(Math.max(0,-e))):'10'+String(e).replace('-','⁻').replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]),x-this.px(4),Y,c.ink3,fontPx,'right'); }
    } else {
      for(const t of thin(this.ticks(G.y0,G.y1,G.ny||4),h*ppm_/15)){ const Y=M.Y(t); if(Y<y-1e-9||Y>y+h+1e-9) continue;
        ctx.beginPath(); ctx.moveTo(x,Y); ctx.lineTo(x+this.px(4),Y); ctx.stroke();
        v.text(ctx,numberOnScene(t,2),x-this.px(4),Y,c.ink3,fontPx,'right'); }
    }
    if(G.xl) v.text(ctx,G.xl,x+w,y-this.px(19),c.ink2,9,'right');
    if(G.yl){ // единица справа в шапке; если не помещается рядом с заголовком — строкой ниже, над осью
      const wPx=G.w*(typeof ppm==='function'?ppm():40), fits=!G.name_||(String(G.name_).length*5.9+String(G.yl).length*5.6+30<wPx);
      v.text(ctx,G.yl,G.x+G.w-this.px(8),G.y+G.h-this.px(G.name_?(fits?10:21):6),c.ink2,9,'right'); }
    return M;
  },
  insideOf(M,X,Y){ return X>=M.x-1e-9&&X<=M.x+M.w+1e-9&&Y>=M.y-1e-9&&Y<=M.y+M.h*1.05; },
  /* точки {x, y, σ} с усами погрешности */
  pointsOf(ctx,v,M,pts,color_,r){
    const c=color_||this.colOf(v).acc, R=this.px(r||3.2), cap=this.px(3);
    ctx.strokeStyle=c; ctx.fillStyle=c; ctx.lineWidth=v.lw(1.3);
    for(const q of pts){ const X=M.X(q.x), Y=M.Y(q.y); if(!isFinite(X)||!isFinite(Y)) continue;
      if(X<M.x-1e-6||X>M.x+M.w+1e-6) continue;
      if(q.σ>0){ const y0=Math.max(M.y,M.Y(q.y-q.σ)), y1=Math.min(M.y+M.h*1.05,M.Y(q.y+q.σ));
        ctx.beginPath(); ctx.moveTo(X,y0); ctx.lineTo(X,y1); ctx.moveTo(X-cap,y0); ctx.lineTo(X+cap,y0); ctx.moveTo(X-cap,y1); ctx.lineTo(X+cap,y1); ctx.stroke(); }
      if(Y<M.y-1e-6||Y>M.y+M.h*1.05) continue;
      ctx.fillRect(X-R,Y-R,2*R,2*R);
    }
  },
  /* кривая теории: f(x) по n точкам, пунктир по желанию */
  curveOf(ctx,v,M,x0,x1,f,color_,dashed,n){
    n=n||240; ctx.save(); ctx.strokeStyle=color_; ctx.lineWidth=v.lw(1.6);
    if(dashed) ctx.setLineDash([v.lw(5),v.lw(4)]);
    ctx.beginPath(); let up=false;
    const lo=M.y, hi=M.y+M.h*1.05;
    for(let i=0;i<=n;i++){ const t=x0+(x1-x0)*i/n, yv=f(t), Y=M.Y(yv), X=M.X(t);
      if(!isFinite(Y)||Y<lo-1e-9||Y>hi+1e-9){ up=false; continue; }
      if(up) ctx.lineTo(X,Y); else { ctx.moveTo(X,Y); up=true; } }
    ctx.stroke(); ctx.restore();
  },
  /* столбики гистограммы: bins[i] на отрезке [a + i·d, a + (i+1)·d] */
  cols(ctx,v,M,bins,a,d,color_,alpha){
    ctx.fillStyle=color_; ctx.globalAlpha=alpha==null?0.45:alpha;
    bins.forEach((b,i)=>{ if(!b) return; const X0=M.X(a+i*d), X1=M.X(a+(i+1)*d), Y=Math.min(M.y+M.h*1.05,M.Y(b));
      ctx.fillRect(Math.min(X0,X1),M.y,Math.abs(X1-X0)*0.92,Y-M.y); });
    ctx.globalAlpha=1;
  },
  /* прямая МНК по журналу: рисует, подписывает наклон */
  line_(ctx,v,M,R,x0,x1,color_){
    if(!R) return;
    this.curveOf(ctx,v,M,x0,x1,t=>R.a*t+R.b,color_,false,400);
  },
  /* строка пояснения внизу стенда (переносится по ширине) */
  /* число ± погрешность с разумным числом знаков: 6.63 ± 0.12 */
  withErr(x,σ){
    if(!isFinite(x)) return '—';
    if(!(σ>0)) return numberOnScene(x,3);
    const p=Math.floor(Math.log10(σ)), d=Math.max(0,-p+(σ/Math.pow(10,p)<2?1:0));
    return `${x.toFixed(Math.min(6,d))} ± ${σ.toFixed(Math.min(6,d))}`;
  },

  /* ---------------- развёртка: детектор ходит туда-обратно ----------------
     Так работает спектрометр (кристалл поворачивается, детектор идёт по
     углу) и гониометр. Позиция u ∈ [0, 1] пробегает отрезок за T секунд,
     в каждой корзине копятся отсчёты и время экспозиции. Скорость счёта в
     корзине — отсчёты / время, погрешность — √отсчётов / время. */
  sweepOf(nb){ return {u:0,dir:1,b:new Array(nb).fill(0),te:new Array(nb).fill(0),passCount:0}; },
  sweepStep(s,r,dt,T,speed,whereUsed){
    const nb=r.b.length;
    if(whereUsed!=null){ r.u=Math.max(0,Math.min(1,whereUsed)); }
    else { r.u+=r.dir*dt/T; if(r.u>=1){ r.u=1; r.dir=-1; r.passCount++; } else if(r.u<=0){ r.u=0; r.dir=1; r.passCount++; } }
    const i=Math.min(nb-1,Math.floor(r.u*nb)), n=this.poisson(s,Math.max(0,speed(r.u))*dt);
    r.b[i]+=n; r.te[i]+=dt; return n;
  },
  /* точки графика из развёртки: x — середина корзины на отрезке [a, b] */
  sweepPoints(r,a,b){
    const nb=r.b.length, out=[];
    for(let i=0;i<nb;i++){ if(!(r.te[i]>0)) continue; const x=a+(b-a)*(i+0.5)/nb;
      out.push({x,y:r.b[i]/r.te[i],σ:Math.sqrt(r.b[i])/r.te[i],n:r.b[i]}); }
    return out;
  },
  /* центр пика по данным: среднее взвешенное с вычетом фона в окне [x0, x1] */
  peakCenter(pts,x0,x1,bg){
    let S=0,Sx=0,N=0; for(const q of pts){ if(q.x<x0||q.x>x1) continue; const w=Math.max(0,q.y-(bg||0)); S+=w; Sx+=w*q.x; N+=q.n||0; }
    if(!(S>0)) return null; const xc=Sx/S;
    let Sv=0; for(const q of pts){ if(q.x<x0||q.x>x1) continue; const w=Math.max(0,q.y-(bg||0)); Sv+=w*(q.x-xc)*(q.x-xc); }
    const σ=Math.sqrt(Sv/S)/Math.sqrt(Math.max(N,1));
    return {x:xc,σ:Math.max(σ,1e-9)};
  },

  /* ---------------- вписывание: широкая и узкая раскладки ---------------- */
  /* стандартный стенд: установка 8,4×7,2 слева и пульт 7,6×7,2 справа;
     на узком экране пульт уходит под установку */
  /* стенд: установка 8,4×7,2 по центру, под ней строка кнопок пульта;
     графики журнала — на полях тетради (margin сцены) */
  layout_(){ return {ax:0,ay:0.5,px:-3.8,py:-3.45}; },
  fitBench(vp){ return this.fitted(vp,9.0,8.9,0,-0.05); },
  /* серии для NB.miniPlot: прямая МНК и бегунок развёртки */
  fitLine(R,x0,x1){ return {pts:[[x0,R.a*x0+R.b],[x1,R.a*x1+R.b]],kind:'live'}; },
  cursor(x,y1){ return {pts:[[x,0],[x,y1]],kind:'live',color:'--ink-3'}; },
  narrowly(vp){ const W=(vp&&vp.W)||(typeof CW!=='undefined'?CW:460), H=(vp&&vp.H)||(typeof CH!=='undefined'?CH:320); return W<1.05*H; },
  fitted(vp,w,h,cx,cy){ return ART.fitBox(vp,w,h,cx,cy); }
};
globalThis.LAB=LAB;
