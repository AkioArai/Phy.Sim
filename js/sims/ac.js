'use strict';
/* =============================================================================
   ПЕРЕМЕННЫЙ ТОК: последовательный RLC-контур и резонанс.

   Считаем установившийся режим по точным формулам: ток синусоидален и
   сдвинут по фазе на φ, tg φ = (X_L − X_C)/R. Переходный процесс в первые
   периоды здесь сознательно опущен — тема о том, что происходит, когда всё
   установилось: сопротивления, фазы, резонанс, мощность.

   Сети 50 Гц — это 50 колебаний в секунду; показывать их в настоящем темпе
   бессмысленно. Секунда сцены изображает 10 мс, часы и графики идут в мс.
   ============================================================================= */
Object.assign(SIMS,{
rlc:{
  title:'Переменный ток: RLC-контур и резонанс',
  timeUnit:'мс',
  schema:true,
  pageRects:[[0,0,.37,.5],[0,.5,.37,1],[.33,0,.68,1],[.68,0,1,1]],   // на телефоне — по частям, панели стоят вплотную
  SLOW:10,                                            // мс физического времени на секунду сцены
  params:[
    {key:'U0',label:'Амплитуда напряжения U₀',unit:'В',min:1,max:50,step:1,default:10},
    {key:'f', label:'Частота генератора f',unit:'Гц',min:5,max:200,step:1,default:40},
    {key:'R', label:'Сопротивление R',unit:'Ом',min:1,max:200,step:1,default:10},
    {key:'L', label:'Индуктивность L',unit:'мГн',min:10,max:1000,step:10,default:100},
    {key:'C', label:'Ёмкость C',unit:'мкФ',min:10,max:1000,step:10,default:100},

    {type:'group',label:'Показывать'},
    {key:'phasor',label:'Векторная диаграмма',type:'check',default:true},
    {key:'curve', label:'Резонансная кривая I₀(f)',type:'check',default:true},
    {key:'flow',  label:'Движение тока в схеме',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'мс',min:0,max:500,step:1,default:0}
  ],
  /* всё в СИ */
  calc(p,f){
    f=f===undefined?p.f:f;
    const w=2*Math.PI*f, L=p.L*1e-3, C=p.C*1e-6;
    const XL=w*L, XC=1/(w*C), X=XL-XC, Z=Math.hypot(p.R,X), I0=p.U0/Z;
    return {w,L,C,XL,XC,X,Z,I0,phi:Math.atan2(X,p.R)};
  },
  f0(p){ return 1/(2*Math.PI*Math.sqrt(p.L*1e-3*p.C*1e-6)); },
  /* мгновенные значения в момент t (в секундах) */
  inst(p,t){
    const k=this.calc(p), ph=k.w*t;
    const i=k.I0*Math.sin(ph-k.phi);
    return {u:p.U0*Math.sin(ph), i, uR:p.R*i,
      uL:k.XL*k.I0*Math.cos(ph-k.phi), uC:-k.XC*k.I0*Math.cos(ph-k.phi), k};
  },
  /* Заряд, прошедший по контуру, — интеграл тока. Начальное значение берём
     так, чтобы качание было симметричным около нуля: q = −(I₀/ω)·cos(ωt − φ),
     в единицах секунд сцены. */
  init(p){ const k=this.calc(p), w=k.w*this.SLOW*1e-3;
    return {t:0,q:-k.I0/w*Math.cos(-k.phi),__stop:null}; },
  step(s,dt,p){
    const t=s.t+dt*this.SLOW;
    if(p.tStop>0 && t>=p.tStop){ s.t=p.tStop; s.__stop=`Остановка по времени: t = ${p.tStop} мс`; return; }
    /* заряд, прошедший по цепи, — для бегущих точек в схеме */
    s.q+=this.inst(p,s.t*1e-3).i*dt;
    s.t=t;
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt, k=this.calc(p), f0=this.f0(p);
    return {lines:[{t:`Z = √(R² + (XL − XC)²) = √(${F(p.R)}² + (${F(k.XL)} − ${F(k.XC)})²) = ${F(k.Z)} Ом`,c:'theory'},
      {t:`I₀ = U₀/Z = ${F(k.I0)} А, φ = ${F(k.phi*180/Math.PI)}°`},
      {t:`f₀ = 1/(2π√LC) = ${F(f0)} Гц`,c:'theory'},
      {t:`P = ½U₀I₀cos φ = ${F(0.5*p.U0*k.I0*Math.cos(k.phi))} Вт = ½I₀²R`,c:'live'}],
      plots:[{title:'резонансная кривая I₀(f), А',xl:'f, Гц',x0:5,x1:200,y0:0,y1:p.U0/p.R*1.1,dot:[p.f,k.I0],
        series:[{f:f=>this.calc(p,f).I0,kind:'theory'}]}]};
  },
  readouts(s,p){
    const m=this.inst(p,s.t*1e-3), k=m.k;
    return [['t',s.t,'мс'],
      ['круговая частота ω = 2πf',k.w,'рад/с'],
      ['X_L = ωL',k.XL,'Ом'],
      ['X_C = 1/(ωC)',k.XC,'Ом'],
      ['полное сопротивление Z',k.Z,'Ом'],
      ['амплитуда тока I₀ = U₀/Z',k.I0,'А'],
      ['действующий ток I = I₀/√2',k.I0/Math.SQRT2,'А'],
      ['сдвиг фаз φ',k.phi*180/Math.PI, k.phi>0.01?'° — ток отстаёт':(k.phi<-0.01?'° — ток опережает':'° — в фазе')],
      ['cos φ',Math.cos(k.phi),''],
      ['амплитуда U_L',k.XL*k.I0,'В'],
      ['амплитуда U_C',k.XC*k.I0,'В'],
      ['средняя мощность P = ½U₀I₀cos φ',0.5*p.U0*k.I0*Math.cos(k.phi),'Вт'],
      ['мгновенные: u',m.u,'В'],
      ['мгновенные: i',m.i,'А']];
  },
  graphs:[
    {label:'Напряжения',unit:'В',series:['u генератора','u на R'],
     get(s,p){ const m=SIMS.rlc.inst(p,s.t*1e-3); return [m.u,m.uR]; }},
    {label:'Ток',unit:'А',series:['i'],
     get(s,p){ const m=SIMS.rlc.inst(p,s.t*1e-3); return [m.i,null]; }},
    {label:'Мгновенная мощность генератора',unit:'Вт',series:['p = ui'],
     get(s,p){ const m=SIMS.rlc.inst(p,s.t*1e-3); return [m.u*m.i,null]; }}
  ],
  presets:[
    {name:'Ниже резонанса: ток опережает',values:{U0:10,f:25,R:10,L:100,C:100}},
    {name:'Резонанс: f = 50 Гц',values:{U0:10,f:50,R:10,L:100,C:100}},
    {name:'Выше резонанса: ток отстаёт',values:{U0:10,f:100,R:10,L:100,C:100}},
    {name:'Резонанс напряжений: U_C больше U₀',values:{U0:10,f:50,R:5,L:500,C:20}},
    {name:'Большое R — пологая кривая',values:{U0:10,f:50,R:150,L:100,C:100}}
  ],
  textRef:34,
  fit(p,vp){ return fitWithCaption(vp,19.4,8.8,0,0,[],14); },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'), ok=v.c('--ok'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const m=this.inst(p,s.t*1e-3), k=m.k, f0=this.f0(p), fmt=(x,d)=>numberOnScene(x,d==null?3:d).replace('.',',');
    const UR=p.R*k.I0, UL=k.XL*k.I0, UC=k.XC*k.I0;
    /* ---- схема ---- */
    const X0=-9.4, X1=-3.2, Yb=0.9, Yt=3.5;
    if(p.flow){ // переменный ток качает заряды туда-обратно
      const Tscene=1/(p.f*this.SLOW*1e-3), qa=Math.max(1e-12,k.I0*Tscene/Math.PI), per=2*((X1-X0)+(Yt-Yb));
      ctx.globalAlpha=.4+0.6*Math.min(1,Math.abs(m.i)/Math.max(1e-9,k.I0));
      ART.flowDots(ctx,v,[[X0,Yb],[X0,Yt],[X1,Yt],[X1,Yb],[X0,Yb]],0.25*s.q/qa*per,meas,per/14); ctx.globalAlpha=1;
    }
    ART.sourceAC(ctx,v,X0,Yb+0.2,X0,Yt-0.2,{side:-1});
    ART.wire(ctx,v,[[X0,Yt-0.2],[X0,Yt],[X0+0.5,Yt]]); ART.wire(ctx,v,[[X0,Yb+0.2],[X0,Yb],[X1,Yb],[X1,Yt],[X1-0.4,Yt]]);
    const sg=(X1-0.4-(X0+0.5))/3, xa=X0+0.5;
    ART.resistor(ctx,v,xa,Yt,xa+sg,Yt,{color:ink});
    ART.coil(ctx,v,xa+sg,Yt,xa+2*sg,Yt,{color:sec,turns:4,len:1.3});
    ART.capacitorSym(ctx,v,xa+2*sg,Yt,xa+3*sg,Yt,{color:ok});
    v.text(ctx,'R',xa+sg/2,Yt+0.5,ink,11,'center',true); v.text(ctx,'L',xa+1.5*sg,Yt+0.55,sec,11,'center',true); v.text(ctx,'C',xa+2.5*sg,Yt+0.62,ok,11,'center',true);
    v.text(ctx,`U_R = ${fmt(UR,2)} В`,xa+sg/2,Yt-0.62,ink,9.5,'center');
    v.text(ctx,`U_L = ${fmt(UL,2)} В`,xa+1.5*sg,Yt-1.05,sec,9.5,'center');
    v.text(ctx,`U_C = ${fmt(UC,2)} В`,xa+2.5*sg,Yt-0.62,ok,9.5,'center');
    v.text(ctx,`R = ${p.R} Ом   L = ${p.L} мГн   C = ${p.C} мкФ`,(X0+X1)/2,Yb-0.45,ink3,9.5,'center');
    v.text(ctx,`генератор: U₀ = ${p.U0} В, f = ${p.f} Гц`,(X0+X1)/2,Yb-0.9,ink3,9.5,'center');
    /* ---- u(t) и i(t): два периода, ток сдвинут на φ ---- */
    const T=1000/p.f, tt=s.t%(2*T), Im=Math.max(k.I0,1e-9);
    ART.plot(ctx,v,{x:-9.0,y:-3.9,w:5.6,h:2.5,x0:0,x1:2*T,y0:-1.15,y1:1.15,nx:2,ny:2,xl:'t, мс',title:'напряжение и ток во времени',
      series:[{f:t=>Math.sin(k.w*t*1e-3),color:acc,label:'u'},{f:t=>Math.sin(k.w*t*1e-3-k.phi),color:dang,label:'i'}],
      marks:[{x:tt,color:ink3}],dots:[{x:tt,y:Math.sin(k.w*tt*1e-3),color:acc},{x:tt,y:Math.sin(k.w*tt*1e-3-k.phi),color:dang}]});
    /* ---- векторная диаграмма: ток — по горизонтали ---- */
    if(p.phasor){
      const cx=-1.6, cy=0.0, sc=2.9/Math.max(p.U0,UL,UC,UR,1e-9);
      v.text(ctx,'векторная диаграмма амплитуд',cx-0.4,3.95,ink,11,'left',true);
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(cx-0.3,cy); ctx.lineTo(cx+3.6,cy); ctx.stroke();
      const tipTxt=(t,x,y,dx,dy,col,al)=>v.text(ctx,t,x+dx,y+dy,col,11,al||'center',true);
      const ex=cx+UR*sc, eL=cy+UL*sc, eC=cy-UC*sc, eU=cy+(UL-UC)*sc;
      ctx.save(); ctx.setLineDash([v.lw(4),v.lw(3)]); v.arrow(ctx,cx,cy,cx+3.4,cy,dang); ctx.restore(); tipTxt('I',cx+3.4,cy,0.15,0.3,dang,'left');
      v.arrow(ctx,ex,cy,ex,eL,sec); tipTxt(`U_L = ${fmt(UL,2)} В`,ex,eL,0.15,0.1,sec,'left');
      v.arrow(ctx,ex,cy,ex,eC,ok); tipTxt(`U_C = ${fmt(UC,2)} В`,ex,eC,0.15,-0.1,ok,'left');
      v.arrow(ctx,cx,cy,ex,cy,ink); tipTxt('U_R',cx+UR*sc*0.5,cy,0,((UL-UC)>=0)?-0.4:0.4,ink);
      v.arrow(ctx,cx,cy,ex,eU,acc); { const up=(UL-UC)>=0; tipTxt(`U₀ = ${p.U0} В`,cx,cy,-0.25,up?0.35:-0.35,acc,'right'); }
      v.text(ctx,`φ = ${fmt(k.phi*180/Math.PI,2)}° — ${Math.abs(k.phi)<0.01?'ток в фазе с U':(k.phi>0?'ток отстаёт':'ток опережает')}`,cx-0.4,-3.95,ink,10,'left',true);
    }
    /* ---- резонансная кривая ---- */
    if(p.curve){
      const fmax=200, Imax=p.U0/p.R;
      ART.plot(ctx,v,{x:3.9,y:-3.3,w:5.4,h:6.1,x0:0,x1:fmax,y0:0,y1:Imax*1.1,nx:4,ny:2,xl:'f, Гц',yl:'I₀, А',title:'резонанс: ток наибольший при X_L = X_C',
        series:[{f:f=>this.calc(p,Math.max(f,0.5)).I0,color:acc}],marks:f0<=fmax?[{x:f0,label:`f₀ = ${fmt(f0)} Гц`,color:dang}]:[],dots:[{x:p.f,y:k.I0,color:meas}]});
    }
  }
}
});
