/* ===================== КОНТУР, ДВИГАТЕЛЬ, ТРЁХФАЗНЫЙ ТОК =====================
   lc — свободные колебания в контуре: заряженный конденсатор замыкают на
   катушку. q″ + (R/L)q′ + q/(LC) = 0, интегрируется RK4 мелкими шагами.
   Энергия перетекает из поля конденсатора в поле катушки и обратно,
   T = 2π√(LC) (формула Томсона); сопротивление гасит колебания.

   dcmotor — двигатель постоянного тока с постоянными магнитами. Вращаясь,
   якорь наводит противо-ЭДС E = kω, поэтому ток I = (U − kω)/R падает по
   мере разгона. J·dω/dt = kI − M — линейное уравнение, шаг точный:
   ω → ω∞ + (ω − ω∞)·e^(−dt/τ),  τ = JR/k²,  ω∞ = (U − RM/k)/k.

   threephase — три синусоиды со сдвигом 120°, звезда или треугольник,
   нагрузка по фазам. Три катушки статора, сдвинутые на 120°, создают поле
   постоянной величины 1,5·B_max, вращающееся с частотой сети, — на этом
   работает асинхронный двигатель. */
Object.assign(SIMS,{
lc:{
  title:'Колебательный контур: свободные колебания',
  timeUnit:'мс',
  schema:true,
  params:[
    {key:'C',label:'Ёмкость C',unit:'мкФ',min:1,max:1000,step:1,default:100},
    {key:'L',label:'Индуктивность L',unit:'мГн',min:10,max:2000,step:10,default:400},
    {key:'R',label:'Сопротивление R',unit:'Ом',min:0,max:200,step:0.5,default:2},
    {key:'U0',label:'Начальное напряжение на конденсаторе',unit:'В',min:1,max:100,step:1,default:20},
    {type:'group',label:'Показывать'},
    {key:'spring',label:'Механическая аналогия: груз на пружине',type:'check',default:true}
  ],
  T(p){ return 2*Math.PI*Math.sqrt(p.L/1000*p.C*1e-6)*1000; },        // мс
  init(p){ return {t:0,q:p.C*1e-6*p.U0,i:0,event:null,__stop:null}; },
  step(s,dt,p){
    const L=p.L/1000, C=p.C*1e-6, R=p.R, step_=dt*this.T(p)/2.5/1000;   // период — за 2,5 секунды сцены
    const n=200, h=step_/n, f=(q,i)=>[i,-(R*i+q/C)/L];
    for(let k=0;k<n;k++){
      const [a1,b1]=f(s.q,s.i), [a2,b2]=f(s.q+h*a1/2,s.i+h*b1/2), [a3,b3]=f(s.q+h*a2/2,s.i+h*b2/2), [a4,b4]=f(s.q+h*a3,s.i+h*b3);
      s.q+=h*(a1+2*a2+2*a3+a4)/6; s.i+=h*(b1+2*b2+2*b3+b4)/6;
    }
    s.t+=step_*1000;
  },
  energiesOf(s,p){ const C=p.C*1e-6, L=p.L/1000; return {WC:s.q*s.q/(2*C),WL:L*s.i*s.i/2}; },
  readouts(s,p){
    const E=this.energiesOf(s,p), C=p.C*1e-6;
    return [['t',s.t,'мс'],['заряд q',s.q*1e6,'мкКл'],['напряжение на конденсаторе',s.q/C,'В'],['ток I',s.i*1000,'мА'],
      ['энергия поля конденсатора',E.WC*1000,'мДж'],['энергия поля катушки',E.WL*1000,'мДж'],['полная энергия',(E.WC+E.WL)*1000,'мДж']];
  },
  graphs:[
    {label:'q(t) — заряд конденсатора',unit:'мкКл',series:['q'],get:s=>[s.q*1e6,null]},
    {label:'Энергия: конденсатор и катушка',unit:'мДж',series:['W_C','W_L'],get(s,p){ const E=SIMS.lc.energiesOf(s,p); return [E.WC*1000,E.WL*1000]; }}
  ],
  presets:[
    {name:'Почти без потерь: энергия переливается',values:{R:0.5}},
    {name:'Заметное затухание',values:{R:20}},
    {name:'Критическое затухание: колебаний нет',values:{C:100,L:400,R:126.5}},
    {name:'Вчетверо большая ёмкость — период вдвое длиннее',values:{C:400,R:2}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-20)/(9*PX_PER_M),(H-20)/(5.6*PX_PER_M)),0.002,30);
    return {x:4.4,y:2.5,scale};
  },
  anchors(){ return [{x:0,y:0},{x:9,y:5}]; },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const C=p.C*1e-6, q0=C*p.U0, x=s.q/q0, I0=q0/Math.sqrt(p.L/1000*C), y=s.i/I0, E=this.energiesOf(s,p), W0=q0*q0/(2*C);
    // схема: конденсатор слева, катушка справа
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.8);
    ctx.beginPath(); ctx.moveTo(1,4.2); ctx.lineTo(5,4.2); ctx.lineTo(5,3.3); ctx.moveTo(5,1.7); ctx.lineTo(5,0.8); ctx.lineTo(1,0.8); ctx.lineTo(1,2.2); ctx.moveTo(1,2.8); ctx.lineTo(1,4.2); ctx.stroke();
    ctx.lineWidth=v.lw(3); ctx.beginPath(); ctx.moveTo(0.4,2.8); ctx.lineTo(1.6,2.8); ctx.moveTo(0.4,2.2); ctx.lineTo(1.6,2.2); ctx.stroke();
    // заряды на обкладках
    const nq=Math.round(Math.abs(x)*6);
    for(let k=0;k<nq;k++){ const xx=0.5+k*0.18; v.label(ctx,x>0?'+':'−',xx,2.95,-3,0,x>0?dang:acc); v.label(ctx,x>0?'−':'+',xx,2.05,-3,0,x>0?acc:dang); }
    if(Math.abs(x)>0.05){ ctx.strokeStyle=meas; ctx.globalAlpha=Math.abs(x)*0.8; ctx.lineWidth=v.lw(1);
      for(let k=0;k<5;k++){ const xx=0.55+k*0.25; ctx.beginPath(); ctx.moveTo(xx,2.75); ctx.lineTo(xx,2.25); ctx.stroke(); } ctx.globalAlpha=1; }
    v.label(ctx,`C = ${p.C} мкФ`,0.4,2.5,-70,0,ink3);
    // катушка: витки и поле, пропорциональное току
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.8);
    for(let k=0;k<5;k++){ ctx.beginPath(); ctx.ellipse(5,1.85+k*0.32,0.35,0.16,0,0,Math.PI); ctx.stroke(); }
    if(Math.abs(y)>0.05){ ctx.strokeStyle=sec; ctx.globalAlpha=Math.abs(y)*0.7; ctx.lineWidth=v.lw(1.2);
      for(const r of [0.6,0.9]){ ctx.beginPath(); ctx.ellipse(5,2.5,r,1.1+r*0.3,0,0,7); ctx.stroke(); } ctx.globalAlpha=1; }
    v.label(ctx,`L = ${p.L} мГн`,5.4,2.5,8,0,ink3);
    if(p.R>0){ ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.5); ctx.fillStyle=v.c('--panel'); ctx.fillRect(2.6,0.68,0.8,0.24); ctx.strokeRect(2.6,0.68,0.8,0.24); v.label(ctx,`R = ${p.R} Ом`,2.6,0.68,0,14,ink3); }
    // ток по контуру
    if(Math.abs(y)>0.03){ const z=Math.sign(s.i); v.arrow(ctx,3-z*0.6,4.2,3+z*0.6,4.2,acc); v.label(ctx,`I = ${(s.i*1000).toFixed(0)} мА`,3,4.2,-30,-12,acc); }
    // столбики энергии
    const bx=6.4, bh=3.4, tot=Math.max(W0,1e-12);
    for(const [k,[W,name_,colOf]] of [[E.WC,'конденсатор',meas],[E.WL,'катушка',sec]].entries()){
      const x0=bx+k*0.9; ctx.fillStyle=line; ctx.fillRect(x0,0.8,0.55,bh); ctx.fillStyle=colOf; ctx.fillRect(x0,0.8,0.55,bh*W/tot);
      v.label(ctx,name_,x0,0.8,-6,14+k*12,colOf); }
    v.label(ctx,'энергия',bx,0.8+bh,0,-10,ink3);
    // механическая аналогия: смещение груза ~ заряд, скорость ~ ток
    if(p.spring){ const gx=8.4+0*x, yy=2.5+x*1.3;
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(gx,4.6);
      for(let k=0;k<=10;k++) ctx.lineTo(gx+(k%2?0.18:-0.18),4.6-(4.6-yy-0.25)*k/10); ctx.stroke();
      ctx.fillStyle=ink2; ctx.fillRect(gx-0.25,yy-0.25,0.5,0.5);
      v.label(ctx,'q ↔ x, I ↔ v',gx-0.4,0.8,0,14,ink3); }
  }
},

dcmotor:{
  title:'Двигатель постоянного тока: противо-ЭДС и КПД',
  schema:true,
  params:[
    {key:'U',label:'Напряжение питания U',unit:'В',min:1,max:48,step:0.5,default:12},
    {key:'R',label:'Сопротивление обмотки якоря R',unit:'Ом',min:0.1,max:10,step:0.1,default:1},
    {key:'k',label:'Постоянная двигателя k',unit:'В·с/рад',min:0.01,max:0.5,step:0.005,default:0.05},
    {key:'M',label:'Момент нагрузки M',unit:'Н·м',min:0,max:1,step:0.005,default:0.1},
    {key:'J',label:'Момент инерции якоря J',unit:'×10⁻⁴ кг·м²',min:0.5,max:50,step:0.5,default:5}
  ],
  τ(p){ return p.J*1e-4*p.R/(p.k*p.k); },
  omegaSteady(p){ return (p.U-p.R*p.M/p.k)/p.k; },
  init(p){ return {t:0,ω:0,φ:0,event:null,__stop:null}; },
  step(s,dt,p){
    s.t+=dt;
    if(p.k*p.U/p.R<=p.M){ s.ω=0; if(!s.event){ s.event={type:'stall',t:s.t}; s.__stop='Пусковой момент меньше нагрузки: двигатель не трогается, вся мощность уходит в тепло'; } return; }
    const omegaSet=this.omegaSteady(p); s.ω=omegaSet+(s.ω-omegaSet)*Math.exp(-dt/this.τ(p));
    s.φ+=Math.min(s.ω,25)*dt;                                         // видимое вращение не быстрее 4 об/с
  },
  current_(s,p){ return (p.U-p.k*s.ω)/p.R; },
  readouts(s,p){
    const I=this.current_(s,p), Pin=p.U*I, Pm=p.M*s.ω, Pq=I*I*p.R;
    return [['t',s.t,'с'],['частота вращения',s.ω*60/(2*Math.PI),'об/мин'],['ток якоря I',I,'А'],['противо-ЭДС E = kω',p.k*s.ω,'В'],
      ['потребляемая мощность UI',Pin,'Вт'],['полезная мощность Mω',Pm,'Вт'],['тепло в обмотке I²R',Pq,'Вт'],['КПД',Pin>0?100*Pm/Pin:0,'%']];
  },
  graphs:[
    {label:'Частота вращения',unit:'об/мин',series:['n'],get:s=>[s.ω*60/(2*Math.PI),null]},
    {label:'Ток якоря: бросок при пуске',unit:'А',series:['I'],get(s,p){ return [SIMS.dcmotor.current_(s,p),null]; }}
  ],
  presets:[
    {name:'Пуск: ток сначала огромный',values:{U:12,R:1,k:0.05,M:0.1}},
    {name:'Холостой ход: почти без тока',values:{U:12,R:1,k:0.05,M:0}},
    {name:'Перегрузка: двигатель не трогается',values:{U:12,R:1,k:0.05,M:0.7}},
    {name:'Вдвое большее напряжение — вдвое быстрее',values:{U:24,R:1,k:0.05,M:0.1}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-20)/(9*PX_PER_M),(H-20)/(5.6*PX_PER_M)),0.002,30);
    return {x:4.3,y:2.5,scale};
  },
  anchors(){ return [{x:0,y:0},{x:9,y:5}]; },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line'), ok=v.c('--ok');
    const cx=2.6, cy=2.6, I=this.current_(s,p);
    // статор: магниты N и S
    ctx.fillStyle=dang; ctx.globalAlpha=.75; ctx.fillRect(cx-2.4,cy-1.1,0.7,2.2); ctx.fillStyle=acc; ctx.fillRect(cx+1.7,cy-1.1,0.7,2.2); ctx.globalAlpha=1;
    v.label(ctx,'N',cx-2.1,cy,-4,0,'#fff'); v.label(ctx,'S',cx+2,cy,-4,0,'#fff');
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); for(let k=-2;k<=2;k++){ ctx.beginPath(); ctx.moveTo(cx-1.7,cy+k*0.4); ctx.lineTo(cx+1.7,cy+k*0.4); ctx.stroke(); }
    // якорь — рамка, видимая сбоку: ширина проекции cos φ
    const c=Math.cos(s.φ), w=1.3*c;
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.4); ctx.beginPath(); ctx.moveTo(cx-w,cy+1.2); ctx.lineTo(cx-w,cy-1.2); ctx.moveTo(cx+w,cy+1.2); ctx.lineTo(cx+w,cy-1.2); ctx.stroke();
    ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.moveTo(cx-w,cy+1.2); ctx.lineTo(cx+w,cy+1.2); ctx.moveTo(cx-w,cy-1.2); ctx.lineTo(cx+w,cy-1.2); ctx.stroke();
    // сила Ампера на стороны рамки
    if(Math.abs(I)>1e-3){ const L=clamp(Math.abs(I)/(p.U/p.R)*1.1,0.2,1.1)*Math.sign(I);
      v.arrow(ctx,cx-w,cy,cx-w,cy+L,ok); v.arrow(ctx,cx+w,cy,cx+w,cy-L,ok); }
    // коллектор и щётки
    ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(cx,cy-1.9,0.25,0,7); ctx.fill();
    ctx.fillStyle=ink3; ctx.fillRect(cx-0.55,cy-2.05,0.25,0.3); ctx.fillRect(cx+0.3,cy-2.05,0.25,0.3);
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.moveTo(cx-0.55,cy-1.9); ctx.lineTo(cx-1.4,cy-1.9); ctx.lineTo(cx-1.4,cy-2.4);
    ctx.moveTo(cx+0.55,cy-1.9); ctx.lineTo(cx+1.4,cy-1.9); ctx.lineTo(cx+1.4,cy-2.4); ctx.stroke();
    v.label(ctx,`U = ${p.U} В`,cx-0.4,cy-2.4,0,10,ink2);
    // груз на барабане: нагрузка
    ctx.strokeStyle=ink3; ctx.beginPath(); ctx.arc(cx,cy+1.9,0.3,0,7); ctx.stroke();
    v.label(ctx,`нагрузка ${p.M} Н·м`,cx+0.4,cy+1.9,6,0,ink3);
    // баланс мощности
    const Pin=Math.max(1e-9,p.U*I), Pm=p.M*s.ω, Pq=I*I*p.R, bx=6, bw=2.6, by=4.2;
    v.label(ctx,'куда идёт мощность',bx,by,0,-12,ink2);
    ctx.fillStyle=line; ctx.fillRect(bx,by-0.5,bw,0.4);
    ctx.fillStyle=ok; ctx.fillRect(bx,by-0.5,bw*Math.max(0,Pm)/Pin,0.4);
    ctx.fillStyle=dang; ctx.fillRect(bx+bw*Math.max(0,Pm)/Pin,by-0.5,bw*Pq/Pin,0.4);
    v.label(ctx,`работа ${Pm.toFixed(1)} Вт`,bx,by-0.5,0,14,ok); v.label(ctx,`тепло ${Pq.toFixed(1)} Вт`,bx,by-0.5,0,28,dang);
    const n=s.ω*60/(2*Math.PI);
    v.label(ctx,`${n.toFixed(0)} об/мин`,bx,2.6,0,0,acc);
    v.label(ctx,`I = ${I.toFixed(2)} А, E = ${(p.k*s.ω).toFixed(2)} В`,bx,2.6,0,16,ink2);
  }
},

});
