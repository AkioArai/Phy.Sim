'use strict';
/* =============================================================================
   СПЕЦИАЛЬНАЯ ТЕОРИЯ ОТНОСИТЕЛЬНОСТИ

   Три сцены на одну идею: скорость света одинакова для всех, и из этого
   одного факта следуют замедление времени, сокращение длины, новое правило
   сложения скоростей и связь энергии с массой.

   Все три считаются по точным формулам, без шагов интегрирования: у
   равномерного движения и у разгона постоянной силой решение известно в
   замкнутом виде, и ошибке накопиться негде.
   ============================================================================= */
const C_LIGHT=299792458;                          // м/с, точно по определению метра
const REL={
  gamma(b){ b=Math.min(Math.abs(b),0.999999); return 1/Math.sqrt(1-b*b); },
  /* сложение скоростей вдоль одной прямой, скорости в долях c */
  add(b,u){ return (b+u)/(1+b*u); }
};

Object.assign(SIMS,{
/* ================== СВЕТОВЫЕ ЧАСЫ ================= */
lightclock:{
  title:'Световые часы: замедление времени и сокращение длины',
  /* Свет проходит 0,3 м за наносекунду. Покажи мы его в настоящем темпе —
     вспышка пролетала бы кадр за миллиардную долю секунды. Поэтому секунда
     сцены изображает одну наносекунду: всё остальное — расстояния, скорости,
     отношения — настоящее. */
  timeUnit:'нс',
  schema:true,
  hudAware:true,
  params:[
    {key:'beta',label:'Скорость часов v/c',min:0,max:0.99,step:0.01,default:0.6},
    {key:'L0',label:'Расстояние между зеркалами L₀',unit:'м',min:0.15,max:1.5,step:0.05,default:0.3},

    {type:'group',label:'Показывать'},
    {key:'path',label:'Путь света в лаборатории',type:'check',default:true},
    {key:'tri', label:'Треугольник: L₀, vΔt/2, cΔt/2',type:'check',default:true},
    {key:'rod', label:'Стержень: сокращение длины',type:'check',default:true},
    {key:'l0',label:'Длина стержня в покое ℓ₀',unit:'м',min:0.3,max:3,step:0.1,default:1.2,showIf:p=>!!p.rod},

    {type:'group',label:'Остановка таймера'},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'нс',min:0,max:200,step:1,default:0}
  ],
  c:C_LIGHT*1e-9,                                   // м/нс
  g(p){ return REL.gamma(p.beta); },
  /* период тика часов в покое: свет туда и обратно */
  T0(p){ return 2*p.L0/this.c; },
  /* рисунок в своих единицах: высота часов Lh, дорожка от xL до xR; k — единиц рисунка на метр */
  track(p){ const Lh=2.3; return {xL:-9.4, xR:1.4, W:10.8, Lh, k:Lh/p.L0}; },
  init(p){ return {t:0,__stop:null}; },
  step(s,dt,p){
    const t=s.t+dt;
    if(p.tStop>0 && t>=p.tStop){ s.t=p.tStop;
      s.__stop=`Остановка: по часам лаборатории прошло ${p.tStop} нс, по движущимся — ${(p.tStop/this.g(p)).toFixed(2)} нс`; return; }
    s.t=t;
  },
  /* высота вспышки над нижним зеркалом при периоде тика T (по часам лаборатории) */
  photonY(t,T,L){ const ph=t/(T/2), k=Math.floor(ph), f=ph-k; return (k%2? 1-f : f)*L; },
  movX(s,p){
    const tr=this.track(p), v=p.beta*this.c*tr.k;           // единиц рисунка за нс
    if(v<1e-9) return {x:(tr.xL+tr.xR)/2, t0:0, v:0};
    const run=v*s.t, off=run%tr.W;
    return {x:tr.xL+off, t0:s.t-off/v, v};
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  readouts(s,p){
    const g=this.g(p), T0=this.T0(p);
    const out=[['t (часы лаборатории)',s.t,'нс'],
      ['γ = 1/√(1 − v²/c²)',g,''],
      ['скорость часов v',p.beta*C_LIGHT/1e8,'·10⁸ м/с'],
      ['τ движущихся часов = t/γ',s.t/g,'нс'],
      ['отставание t − τ',s.t-s.t/g,'нс'],
      ['тик часов в покое T₀ = 2L₀/c',T0,'нс'],
      ['тик движущихся по часам лаборатории γT₀',g*T0,'нс'],
      ['тиков у часов в покое',Math.floor(s.t/T0),''],
      ['тиков у движущихся часов',Math.floor(s.t/(g*T0)),'']];
    if(p.rod) out.push(['длина стержня в покое ℓ₀',p.l0,'м'],
      ['длина движущегося ℓ = ℓ₀/γ',p.l0/g,'м']);
    return out;
  },
  graphs:[
    {label:'Показания часов',unit:'нс',series:['лаборатория t','движущиеся τ'],
     get(s,p){ return [s.t, s.t/SIMS.lightclock.g(p)]; }},
    {label:'Число тиков',unit:'',series:['в покое','в движении'],
     get(s,p){ const d=SIMS.lightclock, T0=d.T0(p); return [Math.floor(s.t/T0), Math.floor(s.t/(d.g(p)*T0))]; }}
  ],
  presets:[
    {name:'Часы стоят: ход одинаков',values:{beta:0,L0:0.3,tStop:0}},
    {name:'v = 0,6c: γ = 1,25',values:{beta:0.6,L0:0.3,tStop:0}},
    {name:'v = 0,8c: γ = 5/3',values:{beta:0.8,L0:0.3,tStop:0}},
    {name:'v ≈ 0,87c: время вдвое медленнее',values:{beta:0.87,L0:0.3,tStop:0}},
    {name:'v = 0,99c: γ ≈ 7',values:{beta:0.99,L0:0.3,tStop:0}}
  ],
  textRef:34,
  fit(p,vp){ return fitWithCaption(vp,19.4,8.8,0,0,[],14); },
  /* Поле: γ и τ = t/γ с числами кадра; тики обоих часов — ступеньки,
     красным пунктиром ожидаемый ход t/(γT₀) */
  margin(s,p){
    const g=this.g(p), T0=this.T0(p), Tm=g*T0, t=s.t, b=String(p.beta).replace('.',',');
    const tx=Math.max(t,4*Tm), stair=T=>{ const pts=[[0,0]]; for(let k=1;k*T<=t;k++) pts.push([k*T,k-1],[k*T,k]); pts.push([t,Math.floor(t/T)]); return pts; };
    const lines=[
      {t:`γ = 1/√(1 − ${b}²) = ${NB.fmt(g)}`,c:'ink'},
      {t:`τ = t/γ = ${NB.fmt(t)}/${NB.fmt(g)} = ${NB.fmt(t/g)} нс`,c:'live'},
      {t:`тик: T₀ = 2L₀/c = ${NB.fmt(T0)} нс, в движении γT₀ = ${NB.fmt(Tm)} нс`,c:'theory'}];
    if(p.rod) lines.push({t:`ℓ = ℓ₀/γ = ${NB.fmt(p.l0)}/${NB.fmt(g)} = ${NB.fmt(p.l0/g)} м`,c:'live'});
    return {lines,plots:[{title:'число тиков: в покое — серым, в движении — синим',xl:'t, нс',x0:0,x1:tx,y0:0,y1:Math.max(2,tx/T0),
      series:[{pts:stair(T0),kind:'live',color:'--ink-3'},{f:x=>x/Tm,kind:'theory'},{pts:stair(Tm),kind:'live'}]}]};
  },
  /* одни часы: два зеркала, пунктир «трубки», вспышка */
  clock(ctx,v,x,y0,L,py,col,ph){
    const w=0.45;
    ctx.strokeStyle=col; ctx.lineWidth=v.lw(3);
    ctx.beginPath(); ctx.moveTo(x-w,y0); ctx.lineTo(x+w,y0); ctx.moveTo(x-w,y0+L); ctx.lineTo(x+w,y0+L); ctx.stroke();
    ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
    ctx.beginPath(); ctx.moveTo(x-w,y0); ctx.lineTo(x-w,y0+L); ctx.moveTo(x+w,y0); ctx.lineTo(x+w,y0+L); ctx.stroke();
    ctx.setLineDash(EMPTY_DASH);
    ctx.fillStyle=ph; ctx.beginPath(); ctx.arc(x,y0+py,v.lw(5),0,7); ctx.fill();
  },
  /* циферблат: 8 делений, одно деление — один тик часов в покое T₀ */
  dial(ctx,v,x,y,r,turns,col,title,val){
    const ink3=v.c('--ink-3'), line=v.c('--line');
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2);
    for(let i=0;i<8;i++){ const a=Math.PI/2-i*Math.PI/4; ctx.beginPath(); ctx.moveTo(x+0.82*r*Math.cos(a),y+0.82*r*Math.sin(a)); ctx.lineTo(x+r*Math.cos(a),y+r*Math.sin(a)); ctx.stroke(); }
    const a=Math.PI/2-turns*2*Math.PI;
    ctx.strokeStyle=col; ctx.lineWidth=v.lw(2.6); ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+0.78*r*Math.cos(a),y+0.78*r*Math.sin(a)); ctx.stroke();
    ctx.fillStyle=col; ctx.beginPath(); ctx.arc(x,y,v.lw(3.5),0,7); ctx.fill();
    v.text(ctx,title,x,y-r-0.4,ink3,10,'center');
    v.text(ctx,val,x,y-r-0.85,col,11,'center',true);
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), ink=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const tr=this.track(p), L=tr.Lh, g=this.g(p), T0=this.T0(p), Tm=g*T0, d2=x=>x.toFixed(2).replace('.',',');
    const yR=1.0, yM=-3.4;                                  // низ часов в покое и движущихся
    // дорожки
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1);
    ctx.beginPath(); ctx.moveTo(tr.xL,yR-0.12); ctx.lineTo(tr.xR,yR-0.12); ctx.moveTo(tr.xL,yM-0.12); ctx.lineTo(tr.xR,yM-0.12); ctx.stroke();
    // часы в покое
    const xr=(tr.xL+tr.xR)/2;
    this.clock(ctx,v,xr,yR,L,this.photonY(s.t,T0,L),ink,meas);
    v.text(ctx,`часы в покое · тиков ${Math.floor(s.t/T0)}`,tr.xL,yR+L+0.45,ink,11,'left',true);
    // движущиеся часы и путь вспышки в лаборатории
    const m=this.movX(s,p); let tri=null;
    ctx.save(); ctx.beginPath(); ctx.rect(tr.xL-0.5,yM-1,tr.W+1,L+2); ctx.clip();
    if(p.path && m.v>1e-9){
      const X=t=>m.x-m.v*(s.t-t), pts=[[X(m.t0),this.photonY(m.t0,Tm,L)]], k0=Math.ceil(m.t0/(Tm/2)), k1=Math.floor(s.t/(Tm/2));
      for(let k=k0;k<=k1;k++){ const t=k*Tm/2; pts.push([X(t),this.photonY(t,Tm,L)]); }
      pts.push([m.x,this.photonY(s.t,Tm,L)]);
      ctx.strokeStyle=meas; ctx.globalAlpha=.75; ctx.lineWidth=v.lw(1.6);
      ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],yM+q[1]):ctx.moveTo(q[0],yM+q[1])); ctx.stroke(); ctx.globalAlpha=1;
      if(p.tri && p.beta>0.05){
        let kk=Math.floor(s.t/(Tm/2))-1; if(kk%2) kk--;
        if(kk>=k0 && (kk+1)*Tm/2<=s.t){ const xa=X(kk*Tm/2), xb=X((kk+1)*Tm/2);
          ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.3); ctx.setLineDash([v.lw(4),v.lw(3)]);
          ctx.beginPath(); ctx.moveTo(xa,yM); ctx.lineTo(xb,yM); ctx.lineTo(xb,yM+L); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); tri=[xa,xb]; }
      }
    }
    this.clock(ctx,v,m.x,yM,L,this.photonY(s.t,Tm,L),acc,meas);
    if(m.v>1e-9) v.arrow(ctx,m.x+0.7,yM+L/2,m.x+0.7+0.4+1.6*p.beta,yM+L/2,acc);
    ctx.restore();
    if(tri){
      v.text(ctx,'vΔt/2',(tri[0]+tri[1])/2,yM-0.4,sec,10,'center',true);
      v.text(ctx,'L₀',tri[1]+0.15,yM+L/2,sec,10,'left',true);
      v.text(ctx,'cΔt/2',(tri[0]+tri[1])/2-0.15,yM+L/2+0.25,meas,10,'right',true);
    }
    v.text(ctx,`движущиеся часы, v = ${String(p.beta).replace('.',',')}c · тиков ${Math.floor(s.t/Tm)}`,tr.xL,yM+L+0.45,acc,11,'left',true);
    // справа: два циферблата
    const px=3.0;
    this.dial(ctx,v,px+1.6,2.5,1.2,s.t/T0/8,ink,'лаборатория',`t = ${d2(s.t)} нс`);
    this.dial(ctx,v,px+4.9,2.5,1.2,s.t/g/T0/8,acc,'в движении',`τ = ${d2(s.t/g)} нс`);
    v.text(ctx,`γ = 1/√(1 − v²/c²) = ${g.toFixed(3).replace('.',',')}`,px,-0.25,ink,12,'left',true);
    v.text(ctx,`τ = t/γ: ход в ${d2(g)} раза медленнее`,px,-0.8,ink3,10,'left');
    if(p.rod){
      const W=6.2, k=W/p.l0, h=0.32, y1=-2.0, y2=-3.3;
      ctx.fillStyle=ink3; ctx.globalAlpha=.6; ctx.fillRect(px,y1,W,h); ctx.globalAlpha=1;
      ctx.fillStyle=sec; ctx.fillRect(px,y2,W/g,h);
      ART.dashed(ctx,v,px+W/g,y2-0.1,px+W/g,y1+h+0.1,ink3,.5);
      v.text(ctx,`стержень в покое ℓ₀ = ${d2(p.l0)} м`,px,y1+h+0.3,ink,10,'left');
      v.text(ctx,`движется: ℓ = ℓ₀/γ = ${d2(p.l0/g)} м`,px,y2+h+0.3,sec,10,'left',true);
    }
    v.text(ctx,`1 с на экране — 1 нс; за 1 нс свет проходит 0,30 м · L₀ = ${d2(p.L0)} м`,tr.xL,-4.25,ink3,9.5,'left');
  }
},

/* ================== ДИАГРАММА МИНКОВСКОГО =================
   Диаграмма — это стопка «снимков пространства», положенных друг на друга
   по времени. Поэтому она оживлена: внизу — полоса пространства «сейчас»
   (Земля, ракета, снаряд, свет), вверху — та же история целиком. Линия
   «сейчас на Земле» ползёт вверх и показывает, какой снимок изображён в
   полосе; косая линия «сейчас в ракете» — что одновременно для ракеты.
   В 3.0.0 сцена была неподвижной и перегруженной подписями: половину её
   закрывала панель показаний, и понять из неё что-нибудь было трудно. */
minkowski:{
  title:'Диаграмма Минковского: одновременность и сложение скоростей',
  schema:true,
  timeUnit:'год',                                    // секунда сцены — год по земным часам
  hudAware:true,
  /* объёмный вид — плоскость пространства (x, y) и время вверх.
     Световой «конус» тогда и правда конус: вспышка расходится кругом. */
  rotate3d(p){ return p.view!=='2d'; },
  rot0:{yaw:-0.55,pitch:0.32},
  params:[
    {key:'view',label:'Вид',type:'select',default:'3d',
     options:[{v:'3d',t:'Объёмный: пространство x, y и время вверх — световой конус'},{v:'2d',t:'Плоский: x и ct'}]},
    {key:'beta',label:'Скорость ракеты v/c',min:-0.9,max:0.9,step:0.05,default:0.6},
    {key:'u',label:'Скорость снаряда в ракете u′/c',min:-0.95,max:0.95,step:0.05,default:0.6},
    {key:'dx',label:'Расстояние между событиями A и B в ракете Δx′',unit:'св. год',min:0,max:3,step:0.25,default:2},

    {type:'group',label:'Показывать'},
    {key:'cone', label:'Свет и световой конус',type:'check',default:true},
    {key:'simul',label:'События A и B, одновременные в ракете',type:'check',default:true},
    {key:'galileo',label:'Ответ Галилея v + u′',type:'check',default:true},
    {key:'grid', label:'Сетка ракеты (x′, ct′)',type:'check',default:false}
  ],
  T1:1.5, TEND:5.4,                                  // момент A и B в ракете; конец показа
  g(p){ return REL.gamma(p.beta); },
  uLab(p){ return REL.add(p.beta,p.u); },
  /* события ракеты (x′, ct′) → координаты Земли (x, ct) */
  toLab(p,x1,t1){ const g=this.g(p), b=p.beta; return [g*(x1+b*t1), g*(t1+b*x1)]; },
  events(p){ return {A:this.toLab(p,0,this.T1), B:this.toLab(p,p.dx,this.T1)}; },
  init(p){ return {t:0,__stop:null}; },
  step(s,dt,p){
    const t=s.t+dt;
    if(t>=this.TEND){ s.t=this.TEND;
      const E=this.events(p);
      s.__stop=`В ракете A и B произошли одновременно, а на Земле B ${E.B[1]>=E.A[1]?'позже':'раньше'} на ${Math.abs(E.B[1]-E.A[1]).toFixed(2)} года. ↻ — посмотреть снова`;
      return; }
    s.t=t;
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  readouts(s,p){
    const g=this.g(p), u=this.uLab(p), E=this.events(p);
    const dt=E.B[1]-E.A[1], dX=E.B[0]-E.A[0];
    return [['время: на Земле t · в ракете t/γ',s.t,`год · ${(s.t/g).toFixed(2)} год`],
      ['γ ракеты',g,''],
      ['снаряд u = (v + u′)/(1 + vu′/c²)',u,'c'],
      ['по Галилею v + u′',p.beta+p.u, Math.abs(p.beta+p.u)>=1?'c — быстрее света!':'c'],
      ['A и B на Земле: Δt = γvΔx′/c²',dt,'год'],
      ['интервал (cΔt)² − Δx²',dt*dt-dX*dX,'св. год² — как и в ракете']];
  },
  graphs:[],
  presets:[
    {name:'0,6c + 0,6c = 0,88c',values:{beta:0.6,u:0.6,dx:2}},
    {name:'0,9c + 0,9c = 0,994c',values:{beta:0.9,u:0.9,dx:2}},
    {name:'Медленно: почти как у Галилея',values:{beta:0.1,u:0.1,dx:2}},
    {name:'Встречный снаряд',values:{beta:0.6,u:-0.8,dx:2}},
    {name:'Ракета стоит: одновременность общая',values:{beta:0,u:0.5,dx:2}}
  ],
  /* Поле: сложение скоростей с числами кадра, u(u′) против Галилея,
     сдвиг одновременности и инвариант интервала */
  margin(s,p){
    const g=this.g(p), u=this.uLab(p), E=this.events(p), dt=E.B[1]-E.A[1], dX=E.B[0]-E.A[0], f=x=>NB.fmt(x);
    const b=p.beta;
    return {lines:[
      {t:'u = (v + u′)/(1 + vu′/c²)',c:'ink'},
      {t:`  = (${f(b)} + ${f(p.u)})/(1 + ${f(b*p.u)}) = ${f(u)}c`,c:'live'},
      {t:`по Галилею v + u′ = ${f(b+p.u)}c${Math.abs(b+p.u)>=1?' — быстрее света':''}`,c:'theory'},
      {t:`Δt = γvΔx′/c² = ${f(g)}·${f(b)}·${f(p.dx)} = ${f(dt)} года`,c:'live'},
      {t:`(cΔt)² − Δx² = ${f(dt*dt-dX*dX)} = −Δx′² = ${f(-p.dx*p.dx)}`,c:'ink'}],
      plots:[{title:`скорость снаряда на Земле при v = ${f(b)}c`,xl:'u′/c',x0:-0.95,x1:0.95,y0:-2,y1:2,
        series:[{f:x=>b+x,kind:'theory'},{pts:[[-0.95,1],[0.95,1]],kind:'live',color:'--ink-3'},{pts:[[-0.95,-1],[0.95,-1]],kind:'live',color:'--ink-3'},
          {f:x=>REL.add(b,x),kind:'live'}],dot:[p.u,u]}]};
  },
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    if(p.view!=='2d'){ const scale=clamp(Math.min((W-24)/(10.8*PX_PER_M),(H-24)/(10.4*PX_PER_M)),0.002,30); return {x:0,y:0.2,scale}; }
    const scale=clamp(Math.min((W-24)/(9.2*PX_PER_M),(H-24)/(8.9*PX_PER_M)),0.002,30);
    return {x:0,y:1.6,scale};
  },
  /* объёмный вид: x и y — пространство, вверх — ct. Всё рисуется проекцией
     VIEW.p3; поворачивают протягиванием. */
  draw3(ctx,s,v,p){
    const acc=v.c('--accent'), ok=v.c('--ok'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink=v.c('--ink-2'), ink3=v.c('--ink-3'), sec=v.c('--second');
    const pr0=v.p3(), OY=-1.9, pr=(x,y,z)=>{ const q=pr0(x,y,z); return [q[0],q[1]+OY,q[2]]; };
    const T=4.4, R=4.0, b=p.beta, g=this.g(p), u=this.uLab(p), t=Math.min(s.t,T), E=this.events(p);
    const lineSeg=(pts,col,w,alpha,dash)=>{ ctx.strokeStyle=col; ctx.lineWidth=v.lw(w); ctx.globalAlpha=alpha==null?1:alpha;
      ctx.setLineDash(dash?[v.lw(5),v.lw(4)]:EMPTY_DASH); ctx.beginPath();
      pts.forEach((q,i)=>{ const e=pr(q[0],q[1],q[2]); i?ctx.lineTo(e[0],e[1]):ctx.moveTo(e[0],e[1]); }); ctx.stroke();
      ctx.setLineDash(EMPTY_DASH); ctx.globalAlpha=1; };
    const face=(pts,col,alpha)=>{ ctx.fillStyle=col; ctx.globalAlpha=alpha; ctx.beginPath();
      pts.forEach((q,i)=>{ const e=pr(q[0],q[1],q[2]); i?ctx.lineTo(e[0],e[1]):ctx.moveTo(e[0],e[1]); }); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1; };
    const point=(x,y,z,r,col,empty)=>{ const e=pr(x,y,z); ctx.beginPath(); ctx.arc(e[0],e[1],v.lw(r),0,7);
      if(empty){ ctx.strokeStyle=col; ctx.lineWidth=v.lw(1.6); ctx.stroke(); } else { ctx.fillStyle=col; ctx.fill(); } return e; };
    const circleOf=(r,z)=>{ const pts=[]; for(let i=0;i<=64;i++){ const a=i/64*2*Math.PI; pts.push([r*Math.cos(a),r*Math.sin(a),z]); } return pts; };
    // пол: плоскость пространства в момент 0 и сетка
    face([[-R,-R,0],[R,-R,0],[R,R,0],[-R,R,0]],ink3,.05);
    for(let k=-3;k<=3;k++){ lineSeg([[k,-R,0],[k,R,0]],ink3,1,.18); lineSeg([[-R,k,0],[R,k,0]],ink3,1,.18); }
    // световой конус: прошлое бледно, будущее ярче
    if(p.cone){
      for(const [z0,sign,al] of [[0,-1,.25],[0,1,.6]]){
        for(let i=0;i<12;i++){ const a=i/12*2*Math.PI, L=sign>0?T:1.6; lineSeg([[0,0,0],[L*Math.cos(a),L*Math.sin(a),sign*L]],meas,1,al*0.4); }
        for(const h of sign>0?[1,2,3,4]:[0.8,1.6]) lineSeg(circleOf(h,sign*h),meas,1.1,al*0.8);
      }
      face(circleOf(T,T),meas,.05);
    }
    // оси
    lineSeg([[-R,0,0],[R,0,0]],ink,1.4); lineSeg([[0,-R,0],[0,R,0]],ink,1.4); lineSeg([[0,0,-2],[0,0,T+0.4]],ink,1.4);
    { const a=pr(R+0.15,0,0), bq=pr(0,R+0.15,0), c=pr(0,0,T+0.55);
      v.text(ctx,'x',a[0],a[1],ink3,10,'center',true); v.text(ctx,'y',bq[0],bq[1],ink3,10,'center',true); v.text(ctx,'ct',c[0],c[1],ink3,10,'center',true); }
    // «сейчас» Земли: горизонтальная плоскость, на ней — круг света радиусом ct
    face([[-R,-R,t],[R,-R,t],[R,R,t],[-R,R,t]],ink,.06);
    lineSeg([[-R,-R,t],[R,-R,t],[R,R,t],[-R,R,t],[-R,-R,t]],ink,1,.35,true);
    if(p.cone && t>0.02) lineSeg(circleOf(Math.min(t,R),t),meas,2.2,.9);
    // «сейчас» ракеты: наклонная плоскость ct = τ/γ… через ракету, t′ = t/γ
    if(Math.abs(b)>1e-6){
      /* t′ = γ(t − βx) = τ ⇒ ct = τ/γ + βx: плоскость наклонена вдоль x */
      const τ=t/g, Z=x=>τ/g+b*x;
      face([[-R,-R,Z(-R)],[R,-R,Z(R)],[R,R,Z(R)],[-R,R,Z(-R)]],acc,.08);
      lineSeg([[-R,0,Z(-R)],[R,0,Z(R)]],acc,1.6,.8,true);
    }
    // мировые линии: Земля, ракета, снаряд (вдоль x), Галилей
    const wl=(uu,col,w,to,dash,al)=>lineSeg([[0,0,0],[uu*to,0,to]],col,w,al,dash);
    wl(0,ink,2,T,false,.3); wl(b,acc,2.4,T,false,.3); wl(u,ok,2.2,T,false,.3);
    if(p.galileo) wl(b+p.u,dang,1.6,T,true,.5);
    wl(0,ink,2.6,t); wl(b,acc,3,t); wl(u,ok,2.8,t);
    // события A и B
    if(p.simul) for(const [q,n] of [[E.A,'A'],[E.B,'B']]) if(q[1]<=T+0.5){ const e=point(q[0],0,q[1],5.5,sec,t<q[1]); v.text(ctx,n,e[0]+0.25,e[1]+0.1,sec,11,'left',true); }
    // тела сейчас
    const e0=point(0,0,t,4.5,ink), e1=point(b*t,0,t,5.5,acc), e2=point(u*t,0,t,5,ok);
    v.text(ctx,'Земля',e0[0]-0.2,e0[1]+0.3,ink,10,'right',true);
    v.text(ctx,'ракета',e1[0]+0.2,e1[1]+0.3,acc,10,'left',true);
    v.text(ctx,'снаряд',e2[0]+0.2,e2[1]-0.3,ok,10,'left',true);
    // подписи-пояснения по краю
    v.text(ctx,'конус — куда успевает дойти свет вспышки из начала координат',0,-4.35,meas,10,'center',true);
    v.text(ctx,'серая плоскость — «сейчас» Земли, синяя — «сейчас» ракеты',0,-4.7,ink3,10,'center');
    v.text(ctx,'протяните по сцене, чтобы повернуть',0,-5.05,ink3,9,'center');
  },
  draw(ctx,s,v,p){
    if(p.view!=='2d') return this.draw3(ctx,s,v,p);
    const acc=v.c('--accent'), ok=v.c('--ok'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line'), sec=v.c('--second');
    const X0=-4, X1=4, T=5.6, b=p.beta, g=this.g(p), u=this.uLab(p), uG=b+p.u;
    const t=s.t, E=this.events(p);
    const dot=(x,y,r,c,empty)=>{ ctx.beginPath(); ctx.arc(x,y,v.lw(r),0,7);
      if(empty){ ctx.strokeStyle=c; ctx.lineWidth=v.lw(1.6); ctx.stroke(); } else { ctx.fillStyle=c; ctx.fill(); } };

    /* ---------- диаграмма ---------- */
    ctx.save(); ctx.beginPath(); ctx.rect(X0,-0.25,X1-X0,T+0.25); ctx.clip();
    // сетка Земли: годы и световые годы
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.55;
    for(let k=-4;k<=4;k++){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k,T); ctx.stroke(); }
    for(let k=1;k<=5;k++){ ctx.beginPath(); ctx.moveTo(X0,k); ctx.lineTo(X1,k); ctx.stroke(); }
    ctx.globalAlpha=1;
    if(p.grid && Math.abs(b)>1e-6){
      ctx.strokeStyle=acc; ctx.globalAlpha=.2;
      for(let k=-8;k<=8;k++){
        const a=this.toLab(p,k,-8), c2=this.toLab(p,k,8), d=this.toLab(p,-8,k), e=this.toLab(p,8,k);
        ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(c2[0],c2[1]); ctx.moveTo(d[0],d[1]); ctx.lineTo(e[0],e[1]); ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    // световой конус
    if(p.cone){
      ctx.fillStyle=meas; ctx.globalAlpha=.07;
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(T,T); ctx.lineTo(-T,T); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.8);
      ctx.beginPath(); ctx.moveTo(-T,T); ctx.lineTo(0,0); ctx.lineTo(T,T); ctx.stroke();
    }
    // мировые линии: Земля (ось ct), ракета (ось ct′), снаряд, Галилей
    const wl=(uu,col,w,dash,to)=>{ ctx.strokeStyle=col; ctx.lineWidth=v.lw(w); ctx.setLineDash(dash?[v.lw(6),v.lw(4)]:EMPTY_DASH);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(uu*to,to); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); };
    ctx.globalAlpha=.35; wl(0,ink,2,false,T); wl(b,acc,2.4,false,T); wl(u,ok,2.2,false,T);
    if(p.galileo) wl(uG,dang,1.6,true,T);
    ctx.globalAlpha=1;
    // пройденная часть мировых линий — ярко
    wl(0,ink,2.4,false,t); wl(b,acc,2.8,false,t); wl(u,ok,2.6,false,t);
    if(p.galileo) wl(uG,dang,1.8,true,t);
    // ось x′ ракеты (её «сейчас» в момент старта) — тонко
    { const d=this.toLab(p,-8,0), e=this.toLab(p,8,0);
      ctx.strokeStyle=acc; ctx.globalAlpha=.45; ctx.lineWidth=v.lw(1.2);
      ctx.beginPath(); ctx.moveTo(d[0],d[1]); ctx.lineTo(e[0],e[1]); ctx.stroke(); ctx.globalAlpha=1; }
    // «сейчас на Земле» — горизонталь
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(1.4); ctx.setLineDash([v.lw(2),v.lw(3)]);
    ctx.beginPath(); ctx.moveTo(X0,t); ctx.lineTo(X1,t); ctx.stroke();
    // «сейчас в ракете» — косая линия через ракету: ct′ = t/γ
    const r1=this.toLab(p,-8,t/g), r2=this.toLab(p,8,t/g);
    ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.8);
    ctx.beginPath(); ctx.moveTo(r1[0],r1[1]); ctx.lineTo(r2[0],r2[1]); ctx.stroke(); ctx.setLineDash(EMPTY_DASH);
    // события A и B: пустые — ещё не случились по земным часам, залитые — уже
    if(p.simul){
      const l1=this.toLab(p,-8,this.T1), l2=this.toLab(p,8,this.T1);
      ctx.strokeStyle=sec; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1);
      ctx.beginPath(); ctx.moveTo(l1[0],l1[1]); ctx.lineTo(l2[0],l2[1]); ctx.stroke(); ctx.globalAlpha=1;
      for(const q of [E.A,E.B]) dot(q[0],q[1],5.5,sec,t<q[1]);
    }
    // тела на мировых линиях в момент t
    dot(0,t,4,ink); dot(b*t,t,5,acc); dot(u*t,t,4.5,ok);
    ctx.restore();
    // оси
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(1.4);
    ctx.beginPath(); ctx.moveTo(X0,0); ctx.lineTo(X1,0); ctx.moveTo(0,0); ctx.lineTo(0,T); ctx.stroke();
    v.label(ctx,'ct, год',0,T,6,6,ink3);
    v.label(ctx,'x, св. год',X1,0,-62,-8,ink3);
    v.label(ctx,'сейчас на Земле',X0,t,4,-8,ink);
    { const q=this.toLab(p,Math.min(3,3.6/g),t/g); if(q[1]<T && q[1]>0) v.label(ctx,'сейчас в ракете',q[0],q[1],-40,-12,acc); }
    if(p.simul){
      v.label(ctx,'A',E.A[0],E.A[1],-16,-8,sec); v.label(ctx,'B',E.B[0],E.B[1],8,-8,sec);
    }

    /* ---------- полоса пространства «сейчас» ---------- */
    const yS=-1.3;
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1);
    ctx.beginPath(); ctx.moveTo(X0,yS); ctx.lineTo(X1,yS); ctx.stroke();
    for(let k=-4;k<=4;k++){ ctx.beginPath(); ctx.moveTo(k,yS-0.08); ctx.lineTo(k,yS+0.08); ctx.stroke(); }
    v.label(ctx,`пространство сейчас — t = ${t.toFixed(2)} год по земным часам`,X0,yS,0,46,ink3);
    const inX=x=>x>=X0-1e-9&&x<=X1+1e-9;
    if(p.cone){ for(const x of [-t,t]) if(inX(x)) dot(x,yS,4,meas); }
    if(p.simul) for(const [q,n] of [[E.A,'A'],[E.B,'B']])
      if(Math.abs(t-q[1])<0.12 && inX(q[0])){ dot(q[0],yS,9,sec,true); v.label(ctx,`вспышка ${n}`,q[0],yS,-24,-30,sec); }
    // у каждого тела своя строка подписи — точки часто стоят рядом
    const bodies=[[0,ink,'Земля',4,16],[b*t,acc,'ракета',5.5,-16],[u*t,ok,'снаряд',4.5,-30]];
    if(p.galileo) bodies.push([uG*t,dang,'Галилей',4,30]);
    for(const [x,c,name_,r,dy] of bodies){ if(!inX(x)) continue; dot(x,yS,r,c,name_==='Галилей');
      v.label(ctx,name_,x,yS,-16,dy,c); }
    if(p.cone && inX(t)) v.label(ctx,'свет',t,yS,-10,16,meas);
  }
},

});
