'use strict';
/* Сцены механики: скатывание, Архимед, ракета, лифт, гироскоп. */
Object.assign(SIMS,{
/* ============ ВРАЩЕНИЕ: СКАТЫВАНИЕ ТЕЛ И МОМЕНТ ИНЕРЦИИ ============
   Орир, т.1: тело катится без проскальзывания по наклонной плоскости.
   Из mg·sinα − Fтр = m·a и Fтр·R = I·ε, при a = ε·R получаем
       a = g·sinα / (1 + I/(mR²)),
   то есть ускорение зависит ТОЛЬКО от формы (через β = I/mR²), но не от
   массы и радиуса. Нужное для качения трение
       Fтр = m·a·β,  условие непроскальзывания:  μ ≥ β·tgα/(1+β).          */
rolling:{
  title:'Скатывание тел: момент инерции решает, кто быстрее',
  params:[
    {key:'ang',label:'Угол наклона α',unit:'°',min:2,max:45,step:0.5,default:20},
    {key:'L',  label:'Длина склона',unit:'м',min:1,max:20,step:0.5,default:6},
    {key:'R',  label:'Радиус тел',unit:'м',min:0.1,max:0.8,step:0.05,default:0.3},
    {key:'m',  label:'Масса каждого тела',unit:'кг',min:0.1,max:50,step:0.1,default:2},
    {key:'mu', label:'Коэффициент трения μ',min:0,max:1.5,step:0.05,default:0.6},
    {key:'g',  label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},
    {type:'group',label:'Кто участвует'},
    {key:'hoop',  label:'Обруч (β = 1)',type:'check',default:true},
    {key:'disk',  label:'Диск / цилиндр (β = 1/2)',type:'check',default:true},
    {key:'sphere',label:'Шар (β = 2/5)',type:'check',default:true},
    {key:'slide', label:'Брусок без трения (β = 0)',type:'check',default:true},
    {type:'group',label:'Показывать'},
    {key:'energy',label:'Разделение энергии',type:'check',default:true}
  ],
  /* β = I/(mR²) — вся форма тела сидит в одном числе */
  BODIES:[
    {key:'hoop',  name:'обруч',  beta:1,   col:'--danger'},
    {key:'disk',  name:'диск',   beta:0.5, col:'--accent'},
    {key:'sphere',name:'шар',    beta:0.4, col:'--second'},
    {key:'slide', name:'брусок', beta:0,   col:'--measure'}
  ],
  active(p){ return this.BODIES.filter(b=>p[b.key]); },
  acc(p,beta){ return p.g*Math.sin(p.ang*Math.PI/180)/(1+beta); },
  /* нужное трение и предельное, которое может дать поверхность */
  fNeed(p,beta){ return p.m*this.acc(p,beta)*beta; },
  fMax(p){ return p.mu*p.m*p.g*Math.cos(p.ang*Math.PI/180); },
  slips(p,beta){ return beta>0 && this.fNeed(p,beta)>this.fMax(p)+1e-9; },
  /* Ускорение центра на самом деле: если трения не хватает, тело едет юзом,
     и центр разгоняется как брусок с трением μ — g(sin α − μ cos α). */
  aTr(p,beta){
    if(!this.slips(p,beta)) return this.acc(p,beta);
    const r=p.ang*Math.PI/180; return p.g*(Math.sin(r)-p.mu*Math.cos(r));
  },
  tFinish(p,beta){ const a=this.aTr(p,beta); return a>1e-9? Math.sqrt(2*p.L/a) : Infinity; },
  init(p){
    const st={t:0,event:null,__stop:null,done:{}};
    for(const b of this.BODIES) st[b.key]={s:0,v:0,fin:null};
    st.tr=[[0,0,0,0,0]];
    return st;
  },
  /* Поле тетради: v(t) каждого тела — прямые с наклоном g sin α/(1+β);
     и полка финиша v = √(2gh/(1+β)). */
  margin(s,p){
    const F=NB.fmt, act=this.active(p), r=p.ang*Math.PI/180, h=p.L*Math.sin(r);
    const T=Math.max(s.t,...act.map(b=>this.tFinish(p,b.beta)).filter(isFinite))*1.05||1;
    const lines=[{t:`a = g sin α/(1 + β),  h = L sin α = ${F(h)} м`,c:'ink'}];
    for(const b of act){
      const tf=this.tFinish(p,b.beta);
      lines.push({t:`${b.name}: a = ${F(this.aTr(p,b.beta))} м/с², t = ${F(tf)} с${this.slips(p,b.beta)?' (юзом)':''}`,c:s[b.key].fin!==null?'live':'theory'});
    }
    const ser=[];
    this.BODIES.forEach((b,i)=>{ if(!p[b.key]) return;
      const a=this.aTr(p,b.beta), tf=this.tFinish(p,b.beta);
      ser.push({pts:NB.col(s,i+1),kind:'live'},{f:t=>a*Math.min(t,tf),kind:'theory'}); });
    const vmax=Math.sqrt(2*p.g*h)*1.05;
    return {lines, plots:[{title:'скорость центра v(t) — чем меньше β, тем круче',xl:'t, с',x0:0,x1:T,y0:0,y1:vmax,series:ser}]};
  },
  step(s,dt,p){
    s.t+=dt;
    let allDone=true;
    for(const b of this.active(p)){
      const o=s[b.key];
      if(o.fin!==null) continue;
      allDone=false;
      // равноускоренно — считаем точно, а не накапливаем шаги
      const a=this.aTr(p,b.beta), tf=this.tFinish(p,b.beta);
      if(s.t>=tf){ o.s=p.L; o.v=a*tf; o.fin=tf; }
      else { o.v=a*s.t; o.s=a*s.t*s.t/2; }
    }
    NB.rec(s,[s.t].concat(this.BODIES.map(b=>s[b.key].v)),0.02,300);
    // как только финишировал первый — отмечаем событие
    if(!s.done.first){
      const fin=this.active(p).filter(b=>s[b.key].fin!==null);
      if(fin.length){
        s.done.first=true;
        const w=fin[0];
        s.event={type:'first',t:s.t};
        s.__stop=`Первым внизу: ${w.name} (β = ${w.beta}), t = ${s[w.key].fin.toFixed(3)} с`;
      }
    }
  },
  readouts(s,p){
    const a0=p.g*Math.sin(p.ang*Math.PI/180);
    const out=[['t',s.t,'с'],['угол α',p.ang,'°'],
      ['без трения a = g·sinα',a0,'м/с²'],
      ['предельное трение μN',this.fMax(p),'Н']];
    for(const b of this.active(p)){
      const o=s[b.key], a=this.acc(p,b.beta);
      out.push([`${b.name}: a`,a,'м/с²'],
        [`${b.name}: путь`,o.s,'м'],
        [`${b.name}: v`,o.v,'м/с'],
        [`${b.name}: время спуска`,o.fin!==null?o.fin:this.tFinish(p,b.beta),
          o.fin!==null?'с (финиш)':'с (расчёт)'],
        [`${b.name}: нужно трение`,this.fNeed(p,b.beta),
          this.slips(p,b.beta)?'Н — БОЛЬШЕ предельного, поедет юзом':'Н']);
    }
    return out;
  },
  graphs:[
    {label:'Путь по склону',unit:'м',series:['обруч','шар'],
     get(s,p){ return [s.hoop?s.hoop.s:null, s.sphere?s.sphere.s:null]; }},
    {label:'Скорость',unit:'м/с',slope_:0,series:['обруч','шар'],
     get(s,p){ return [s.hoop?s.hoop.v:null, s.sphere?s.sphere.v:null]; }}
  ],
  presets:[
    {name:'Классика: шар обгоняет диск, обруч последний',values:{ang:20,L:6,R:0.3,m:2,mu:0.6}},
    {name:'Крутой склон: трения не хватает, обруч буксует',values:{ang:40,L:6,R:0.3,m:2,mu:0.15}},
    {name:'Только обруч и шар — разница видна лучше всего',values:{ang:25,L:8,R:0.3,m:2,mu:0.8,disk:false,slide:false}},
    {name:'Брусок без трения обгоняет всех',values:{ang:20,L:6,R:0.3,m:2,mu:0.6,slide:true}}
  ],
  anchors(s,p){
    const a=p.ang*Math.PI/180, out=[];
    this.active(p).forEach((b,i)=>{
      const o=s[b.key], lane=(i-1)*2.2*p.R;
      out.push({x:o.s*Math.cos(a)+lane*Math.sin(a), y:-o.s*Math.sin(a)+lane*Math.cos(a)+p.R});
    });
    return out;
  },
  dragPoints(p){ return [{x:p.L*Math.cos(p.ang*Math.PI/180), y:-p.L*Math.sin(p.ang*Math.PI/180)}]; },
  dragMove(p,idx,x,y){
    const L=Math.hypot(x,y); p.L=clamp(Math.round(L*2)/2,1,20);
    const a=Math.atan2(-y,Math.max(x,0.01))*180/Math.PI;
    p.ang=clamp(Math.round(a*2)/2,2,45);
  },
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, a=p.ang*Math.PI/180;
    const spanX=p.L*Math.cos(a)+3, spanY=Math.max(p.L*Math.sin(a)+3.4,4);
    const scale=clamp(Math.min((W-70)/(spanX*PX_PER_M),(H-70)/(spanY*PX_PER_M)),1e-7,30);
    return {x:spanX/2-1.2, y:-p.L*Math.sin(a)/2+0.6, scale};
  },
  draw(ctx,s,v,p){
    const ink=v.c('--ink-2'), ink3=v.c('--ink-3'), dang=v.c('--danger');
    const a=p.ang*Math.PI/180, ca=Math.cos(a), sa=Math.sin(a);
    const ux=[ca,-sa], uy=[sa,ca];                 // вдоль склона и по нормали
    const P=(u,n)=>[u*ux[0]+n*uy[0], u*ux[1]+n*uy[1]];
    // склон
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2.4);
    const e0=P(-0.6,0), e1=P(p.L+0.8,0);
    ctx.beginPath(); ctx.moveTo(e0[0],e0[1]); ctx.lineTo(e1[0],e1[1]); ctx.stroke();
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.5;
    for(let u=-0.4;u<p.L+0.8;u+=0.42){
      const q=P(u,0); ctx.beginPath(); ctx.moveTo(q[0],q[1]); ctx.lineTo(q[0]-0.16,q[1]-0.24); ctx.stroke();
    }
    ctx.globalAlpha=1;
    // отметки старта и финиша
    const st=P(0,0), fi=P(p.L,0);
    ctx.strokeStyle=ink3; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.lineWidth=v.lw(1.2);
    ctx.beginPath(); ctx.moveTo(st[0],st[1]); ctx.lineTo(st[0]+uy[0]*1.6,st[1]+uy[1]*1.6);
    ctx.moveTo(fi[0],fi[1]); ctx.lineTo(fi[0]+uy[0]*1.6,fi[1]+uy[1]*1.6); ctx.stroke();
    ctx.setLineDash([]);
    v.label(ctx,'старт',st[0],st[1],-34,-6,ink3);
    v.label(ctx,`финиш, L = ${p.L} м`,fi[0],fi[1],6,-6,ink3);
    v.label(ctx,`α = ${p.ang}°`,P(0.9,0)[0],P(0.9,0)[1],0,20,ink3);
    // тела на своих дорожках
    const act=this.active(p);
    act.forEach((b,i)=>{
      const col=v.c(b.col), o=s[b.key];
      /* Все тела катятся по ОДНОЙ поверхности: центр на расстоянии R по
         нормали. Разносить их по нормали нельзя — тела уходили под склон;
         они и так расходятся сами, потому что ускорения разные. */
      const q=P(o.s, p.R);
      ctx.strokeStyle=col; ctx.lineWidth=v.lw(2);
      if(b.beta===0){
        // брусок: квадрат, скользит без вращения
        ctx.save(); ctx.translate(q[0],q[1]); ctx.rotate(-a);
        ctx.fillStyle=col; ctx.globalAlpha=.2; ctx.fillRect(-p.R,-p.R,2*p.R,2*p.R); ctx.globalAlpha=1;
        ctx.strokeRect(-p.R,-p.R,2*p.R,2*p.R);
        ctx.restore();
      } else {
        ctx.fillStyle=col; ctx.globalAlpha=.18;
        ctx.beginPath(); ctx.arc(q[0],q[1],p.R,0,7); ctx.fill(); ctx.globalAlpha=1;
        ctx.beginPath(); ctx.arc(q[0],q[1],p.R,0,7); ctx.stroke();
        // спица показывает поворот: φ = s/R
        const ph=-o.s/Math.max(p.R,1e-6)-a;
        ctx.beginPath(); ctx.moveTo(q[0],q[1]);
        ctx.lineTo(q[0]+p.R*Math.cos(ph), q[1]+p.R*Math.sin(ph)); ctx.stroke();
        if(b.beta===1){   // у обруча внутренняя окружность — видно, что масса на ободе
          ctx.globalAlpha=.5;
          ctx.beginPath(); ctx.arc(q[0],q[1],p.R*0.82,0,7); ctx.stroke(); ctx.globalAlpha=1;
        }
      }
      const lab=`${b.name} β=${b.beta}`+(o.fin!==null?`  ${o.fin.toFixed(2)} с`:'');
      v.label(ctx,lab,q[0],q[1],-14,-(p.R*ppm()+12+i*16),col);   // над своим телом, ряды не сливаются
      if(this.slips(p,b.beta)) v.label(ctx,'буксует!',q[0],q[1],-14,p.R*ppm()+14,dang);
    });
    // разделение энергии для первого активного тела
    if(p.energy && act.length){
      const b=act[0], o=s[b.key];
      const Ek=0.5*p.m*o.v*o.v, Er=0.5*p.m*b.beta*o.v*o.v;
      const yb=P(0.2,0)[1]-2.4, xb=P(0.2,0)[0];
      v.label(ctx,`${b.name}: поступательная ${Ek.toFixed(2)} Дж, вращательная ${Er.toFixed(2)} Дж`,xb,yb,0,0,ink3);
      v.label(ctx,`доля вращения β/(1+β) = ${(b.beta/(1+b.beta)*100).toFixed(0)} % энергии`,xb,yb,0,16,ink3);
    }
    v.label(ctx,'a = g·sinα / (1 + I/mR²) — масса и радиус не влияют, важна только форма',
      P(-0.5,0)[0],P(-0.5,0)[1]-3.0,0,0,ink3);
  }
}
,
/* ================= ГИДРОСТАТИКА: АРХИМЕД И ПЛАВАНИЕ =================
   Орир, т.1. Сила Архимеда равна весу вытесненной жидкости:
       F_A = ρж·g·V_погр.
   Плавающее тело тонет ровно настолько, чтобы F_A уравновесила вес:
       ρт·V·g = ρж·g·V_погр  ⇒  V_погр/V = ρт/ρж.
   Если ρт > ρж, тело тонет и лежит на дне: N = mg − F_A.
   Давление на глубине: p = p₀ + ρж·g·h.                                  */
buoyancy:{
  title:'Архимед: плавает, тонет или висит',
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'free',
     options:[{v:'free',t:'тело отпустили — плавает или тонет'},{v:'scale',t:'тело висит на динамометре, глубину задаёте вы'}]},
    {key:'shape',label:'Тело',type:'select',default:'cube',
     options:[{v:'cube',t:'Куб (сторона a)'},{v:'ball',t:'Шар (радиус R)'}]},
    {key:'a',   label:'Размер тела (сторона / радиус)',unit:'м',min:0.1,max:1.2,step:0.05,default:0.4},
    {key:'rho', label:'Плотность тела ρт',unit:'кг/м³',min:50,max:12000,step:10,default:600},
    {key:'liq', label:'Жидкость',type:'select',default:'water',
     options:[{v:'water',t:'вода, 1000 кг/м³'},{v:'oil',t:'масло, 900'},
              {v:'sea',  t:'морская вода, 1025'},{v:'merc',t:'ртуть, 13546'},{v:'custom',t:'своя плотность'}]},
    {key:'rhoC',label:'Плотность своей жидкости',unit:'кг/м³',min:100,max:20000,step:10,default:1200,showIf:p=>p.liq==='custom'},
    {key:'dip', label:'Глубина нижней грани под поверхностью',unit:'м',min:0,max:4,step:0.01,default:0.2,showIf:p=>p.mode==='scale'},
    {key:'depth',label:'Глубина сосуда',unit:'м',min:0.5,max:4,step:0.1,default:1.6},
    {key:'g',   label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},
    {type:'group',label:'Показывать'},
    {key:'forces',label:'Силы',type:'check',default:true},
    {key:'press', label:'Эпюра давления',type:'check',default:true}
  ],
  RHO:{water:1000, oil:900, sea:1025, merc:13546},
  nameOf:{water:'вода', oil:'масло', sea:'морская вода', merc:'ртуть', custom:'liquid'},
  rhoL(p){ return p.liq==='custom'?(p.rhoC||1000):this.RHO[p.liq]; },
  vol(p){ return p.shape==='cube'? Math.pow(p.a,3) : (4/3)*Math.PI*Math.pow(p.a,3); },
  mass(p){ return p.rho*this.vol(p); },
  /* доля объёма под водой в равновесии (для плавающего тела) */
  frac(p){ return clamp(p.rho/this.rhoL(p),0,1); },
  floats(p){ return p.rho<this.rhoL(p); },
  /* Погружённый объём при заданной осадке d (глубина погружения тела) */
  subVol(p,d){
    const h=p.shape==='cube'? p.a : 2*p.a;
    const t=clamp(d,0,h);
    if(p.shape==='cube') return p.a*p.a*t;
    // шаровой сегмент: V = π·t²·(3R − t)/3
    return Math.PI*t*t*(3*p.a-t)/3;
  },
  height(p){ return p.shape==='cube'? p.a : 2*p.a; },
  FA(p,d){ return this.rhoL(p)*p.g*this.subVol(p,d); },
  init(p){
    // тело начинает у поверхности и приходит к равновесию
    return {t:0, d:0.02, v:0, rest:false, event:null, __stop:null, tr:[]};
  },
  /* осадка равновесия: F_A(d) = mg, ищем делением пополам (F_A монотонна) */
  dEq(p){
    const W=this.mass(p)*p.g, H=Math.min(this.height(p),p.depth);
    if(this.FA(p,H)<=W) return H;
    let lo=0, hi=H; for(let i=0;i<60;i++){ const m=(lo+hi)/2; if(this.FA(p,m)<W) lo=m; else hi=m; }
    return (lo+hi)/2;
  },
  /* Поле тетради: F_A(d) = ρж g V_погр(d) против веса mg — пересечение и есть ватерлиния. */
  margin(s,p){
    const F=NB.fmt, W=this.mass(p)*p.g, H=Math.min(this.height(p),p.depth), rl=this.rhoL(p);
    const FA=this.FA(p,s.d), de=this.dEq(p);
    const lines=[{t:`F_A = ρж g V = ${F(rl)}·${F(p.g)}·${F(this.subVol(p,s.d))} = ${F(FA)} Н`,c:'live'},
      {t:`mg = ${F(W)} Н,  ρ/ρж = ${F(p.rho/rl)}`,c:'ink'},
      {t:this.floats(p)?`плавает: осадка ${F(de)} м, под водой ${F(100*this.subVol(p,de)/this.vol(p))} %`:'тонет: F_A < mg даже целиком',c:'theory'}];
    const plots=[{title:'сила Архимеда от осадки, F_A(d)/mg',xl:'d, м',x0:0,x1:H,y0:0,y1:Math.max(1.3,this.FA(p,H)/W*1.05),dot:[s.d,FA/W],
      series:[{f:d=>this.FA(p,d)/W,kind:'theory'},{f:()=>1,kind:'theory',color:'--ink'}]}];
    if(p.mode!=='scale') plots.push({title:'осадка d(t) садится на ватерлинию',xl:'t, с',x0:0,x1:Math.max(4,s.t),y0:0,y1:H,dot:[s.t,s.d],
      series:[{pts:NB.col(s,1),kind:'live'},{f:()=>de,kind:'theory'}]});
    return {lines,plots};
  },
  step(s,dt,p){
    s.t+=dt;
    const m=this.mass(p), W=m*p.g, H=this.height(p);
    // на динамометре тело стоит там, куда его опустили
    if(p.mode==='scale'){ s.d=clamp(p.dip||0,0,Math.min(H,p.depth)); s.v=0; return; }
    /* Осадка d отсчитывается ВНИЗ, поэтому и силу берём вниз-положительной:
       вес тянет топить, Архимед — выталкивать. (Со знаком «вверх» тело
       всплывало из воды вместо того, чтобы садиться на свою ватерлинию.) */
    const F=W-this.FA(p,s.d);
    // вязкое сопротивление, чтобы тело не качалось вечно
    const drag=-6*this.rhoL(p)*Math.pow(p.a,2)*s.v*0.5;
    const acc=(F+drag)/m;
    s.v+=acc*dt; s.d+=s.v*dt;
    // дно сосуда: глубже погрузиться некуда
    if(s.d>Math.min(H,p.depth)){ s.d=Math.min(H,p.depth); if(s.v>0) s.v=0; }
    if(s.d<0){ s.d=0; if(s.v<0) s.v=0; }
    NB.rec(s,[s.t,s.d,this.FA(p,s.d)/W],0.02,300);
    if(!s.rest && Math.abs(s.v)<1e-3 && s.t>1.2){
      s.rest=true; s.event={type:'rest',t:s.t};
      s.__stop=this.floats(p)
        ? `Тело всплыло и плавает: под водой ${(100*this.subVol(p,s.d)/this.vol(p)).toFixed(1)} % объёма`
        : `Тело утонуло: сила Архимеда меньше веса`;
    }
  },
  readouts(s,p){
    const V=this.vol(p), m=this.mass(p), W=m*p.g;
    const FA=this.FA(p,s.d), Vs=this.subVol(p,s.d);
    const rl=this.rhoL(p);
    return [['t',s.t,'с'],
      ['объём тела V',V*1000,'л'],
      ['масса тела',m,'кг'],
      ['вес mg',W,'Н'],
      ['плотность тела ρт',p.rho,'кг/м³'],
      ['плотность жидкости ρж',rl,'кг/м³'],
      ['осадка (глубина погружения)',s.d,'м'],
      ['погружённый объём',Vs*1000,'л'],
      ['доля под водой',100*Vs/V,'%'],
      ['сила Архимеда F_A = ρж·g·V',FA,'Н'],
      ['равнодействующая F_A − mg',FA-W,'Н'],
      ['теоретическая доля ρт/ρж',this.floats(p)?100*this.frac(p):100,
        this.floats(p)?'% — тело плавает':'% — тело тонет'],
      ['давление на дне p = ρ·g·h',rl*p.g*p.depth,'Па'],
      ...(p.mode==='scale'?[['показание динамометра mg − F_A',W-FA,W-FA>=0?'Н':'Н — тело придётся притапливать']]:[]),
      ['состояние',0, this.floats(p)?'плавает':'тонет']];
  },
  graphs:[
    {label:'Осадка',unit:'м',series:['d'],get(s,p){ return [s.d,null]; }},
    {label:'Силы: Архимеда и вес',unit:'Н',series:['F_A','mg'],
     get(s,p){ return [SIMS.buoyancy.FA(p,s.d), SIMS.buoyancy.mass(p)*p.g]; }}
  ],
  presets:[
    {name:'Дерево в воде: плавает, погружено 60 %',values:{shape:'cube',a:0.4,rho:600,liq:'water'}},
    {name:'Лёд в воде: над водой лишь десятая часть',values:{shape:'cube',a:0.4,rho:917,liq:'water'}},
    {name:'Сталь в воде: тонет',values:{shape:'cube',a:0.3,rho:7800,liq:'water'}},
    {name:'Сталь в ртути: всплывает!',values:{shape:'cube',a:0.3,rho:7800,liq:'merc'}},
    {name:'Шар ровно нейтральный (ρт = ρж)',values:{shape:'ball',a:0.3,rho:1000,liq:'water'}},
    {name:'Гиря на динамометре опущена в воду',values:{mode:'scale',shape:'cube',a:0.3,rho:7800,liq:'water',dip:0.2}},
    {name:'Взвесить в неизвестной жидкости',values:{mode:'scale',shape:'cube',a:0.3,rho:2700,liq:'custom',rhoC:1260,dip:0.4}}
  ],
  anchors(s,p){ return [{x:0,y:-s.d+this.height(p)/2}]; },
  dragPoints(p){ return [{x:0,y:0}]; },
  dragMove(p,idx,x,y){ /* уровень жидкости фиксирован — тянуть нечего */ },
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const extra=p.mode==='scale'?0.8:0, spanY=p.depth+2.2+extra, spanX=4.4;
    const scale=clamp(Math.min((W-70)/(spanX*PX_PER_M),(H-70)/(spanY*PX_PER_M)),1e-7,30);
    return {x:0,y:-p.depth/2+0.5+extra/2,scale};
  },
  /* ручки — размер тела (угол), глубина сосуда, а на динамометре —
     само тело: тяните вниз и вверх, динамометр показывает вес в жидкости.
     Зонд — давление в любой точке жидкости. */
  tools(p){ const S=this;
    return [HANDLES({name:'Тело и сосуд',
      gripsOf(p,s){ const H=S.height(p), yc=-(s?s.d:0)+H/2, h=[
        {id:'a',x:p.shape==='cube'?p.a/2:p.a*0.707,y:p.shape==='cube'?yc+p.a/2:yc+p.a*0.707,name_:p=>`размер ${p.a} м`,drag_(t,wx){ t.set('a',p.shape==='cube'?2*Math.abs(wx):Math.abs(wx)/0.707); },keys_:{ArrowRight:['a',0.05],ArrowLeft:['a',-0.05]}},
        {id:'depth',x:-1.9,y:-p.depth,name_:p=>`глубина ${p.depth} м`,drag_(t,wx,wy){ t.set('depth',-wy); },keys_:{ArrowUp:['depth',-0.1],ArrowDown:['depth',0.1]}}];
        if(p.mode==='scale') h.push({id:'dip',x:0,y:yc,name_:p=>`погружение ${p.dip} м`,drag_(t,wx,wy){ t.set('dip',H/2-wy); },keys_:{ArrowUp:['dip',-0.01],ArrowDown:['dip',0.01]}});
        return h; }}),
      PROBE({hint:'щёлкните в жидкость — давление на этой глубине',
        measurement(p,s,x,y){ if(Math.abs(x)>1.9||y>0||y<-p.depth) return null; const ρ=S.rhoL(p), h=-y;
          return [`глубина ${h.toFixed(2)} м`,`избыточное ρgh = ${(ρ*p.g*h/1000).toFixed(2)} кПа`,`полное (с атмосферой) ${(101.3+ρ*p.g*h/1000).toFixed(1)} кПа`]; }})]; },
  /* Строгий рисунок: сосуд — линия, жидкость — один тон, тело — плоская
     фигура. Погружённая часть видна сквозь жидкость — подкрашена ею. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const W=1.9, D=p.depth, rl=this.rhoL(p), px=1/ppm();
    const tone={water:'вода',oil:'масло',sea:'вода',merc:'ртуть'}[p.liq]||'вода';
    const H=this.height(p), yc=-s.d+H/2, am=p.mode==='scale'?0:Math.min(0.03,Math.abs(s.v)*0.05);
    const topOf=x=>{ const r=Math.abs(x)-p.a*(p.shape==='cube'?0.5:1); return r>0?am*Math.sin(r*14-s.t*9)*Math.exp(-r*1.6):0; };
    ART.liquid(ctx,-W,-D,W,0,{tone,topOf});
    v.label(ctx,`${this.nameOf[p.liq]}, ρж = ${rl} кг/м³`,-W,0,4,-12,ink);
    if(p.press){
      const pmax=rl*p.g*D, sc=0.9/Math.max(pmax,1), x0=W+0.08;
      ctx.fillStyle=ART.cc_(ART.term('--measure'),0.08); ctx.beginPath(); ctx.moveTo(x0,0); ctx.lineTo(x0+pmax*sc,-D); ctx.lineTo(x0,-D); ctx.closePath(); ctx.fill();
      ctx.strokeStyle=meas; ctx.globalAlpha=.65; ctx.lineWidth=v.lw(1.2);
      ctx.beginPath(); ctx.moveTo(x0,0); ctx.lineTo(x0+pmax*sc,-D); ctx.lineTo(x0,-D); ctx.stroke();
      for(let i=1;i<=5;i++){ const h=D*i/5; ctx.beginPath(); ctx.moveTo(x0,-h); ctx.lineTo(x0+rl*p.g*h*sc,-h); ctx.stroke(); }
      ctx.globalAlpha=1;
      v.label(ctx,`p = ρgh, на дне ${(pmax/1000).toFixed(1)} кПа`,x0,-D,6,-8,meas);
    }
    const mat=p.rho<300?'пенопласт':p.rho<880?'дерево':p.rho<960?'лёд':p.rho<1600?'пластик':p.rho<3500?'камень':p.rho<9500?'сталь':'свинец';
    const body_=()=>{ ctx.beginPath(); if(p.shape==='cube') ctx.rect(-p.a/2,yc-p.a/2,p.a,p.a); else ctx.arc(0,yc,p.a,0,7); };
    // тело непрозрачно: сначала фон, сверху тон акцента
    body_(); ctx.fillStyle=v.c('--canvas'); ctx.fill(); ctx.fillStyle=ART.cc_(ART.term('--accent'),0.28); ctx.fill();
    ctx.save(); body_(); ctx.clip(); ctx.fillStyle=ART.liquidFill(tone,1.4); ctx.fillRect(-p.a*1.2,-D,p.a*2.4,D+topOf(0)); ctx.restore();
    body_(); ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.6); ctx.stroke();
    ART.beaker(ctx,-W,W,-D,0.7);
    v.label(ctx,`${mat}, ρт = ${p.rho} кг/м³`,0,yc+H/2,-40,-10,ink);
    // динамометр: нить и шкала над сосудом
    if(p.mode==='scale'){ const mg=this.mass(p)*p.g, F=mg-this.FA(p,s.d), yt=yc+H/2, ys=0.95, w=0.14, h=0.6;
      ctx.strokeStyle=ink; ctx.lineWidth=1.2*px; ctx.beginPath(); ctx.moveTo(0,yt); ctx.lineTo(0,ys); ctx.stroke();
      ctx.strokeRect(-w,ys,2*w,h);
      ctx.fillStyle=ART.cc_(ART.term('--accent'),0.8); ctx.fillRect(-w*0.5,ys+h*(1-clamp(F/Math.max(mg,1e-9),0,1)),w,h*clamp(F/Math.max(mg,1e-9),0,1));
      ctx.beginPath(); for(let k=0;k<=10;k++){ ctx.moveTo(w*0.55,ys+h*k/10); ctx.lineTo(w*(k%5?0.8:1),ys+h*k/10); } ctx.stroke();
      v.label(ctx,`динамометр: ${F.toFixed(1)} Н (в воздухе ${mg.toFixed(1)} Н)`,w,ys+h,8,0,acc); }
    if(p.forces){
      const m=this.mass(p), Wt=m*p.g, FA=this.FA(p,s.d);
      const F=[{fx:0, fy:-Wt, label:'mg', color:dang}];
      if(FA>1e-6) F.push({fx:0, fy:FA, label:'F_A', color:sec});
      if(p.mode==='scale'&&Math.abs(Wt-FA)>1e-6) F.push({fx:0, fy:Wt-FA, label:'T', color:acc});
      else if(!this.floats(p) && s.d>=Math.min(H,D)-1e-6) F.push({fx:0, fy:Math.max(0,Wt-FA), label:'N', color:meas});
      v.fbd(ctx,{x:0, y:yc, forces:F, len:1.0, resultant:false, units:'Н'});
    }
    if(s.d>0.001 && s.d<H){
      ctx.strokeStyle=meas; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.lineWidth=v.lw(1.2);
      ctx.beginPath(); ctx.moveTo(-p.a*0.9,0); ctx.lineTo(p.a*0.9,0); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,`под водой ${(100*this.subVol(p,s.d)/this.vol(p)).toFixed(0)} %`,p.a*0.9,0,6,14,meas);
    }
    const f=this.floats(p);
    v.label(ctx, p.mode==='scale'?'динамометр показывает вес минус силу Архимеда':f? `ρт < ρж — плавает, погружено ρт/ρж = ${(100*this.frac(p)).toFixed(1)} % объёма`
                  : `ρт > ρж — тонет: веса больше, чем может вытолкнуть жидкость`,
      -W,-D,0,26,p.mode==='scale'?acc:f?sec:dang);
    v.label(ctx,'сила Архимеда равна весу вытесненной жидкости, а не весу тела',-W,-D,0,42,ink3);
  }
}
,
/* ============ РЕАКТИВНОЕ ДВИЖЕНИЕ: УРАВНЕНИЕ ЦИОЛКОВСКОГО ============
   Орир, т.1, глава об импульсе. Ракета — единственное тело, которое разгоняется,
   ничего не отталкивая снаружи: она отбрасывает часть САМОЙ СЕБЯ.

   За время dt ракета выбрасывает массу dm со скоростью u относительно себя.
   Сохранение импульса замкнутой системы «ракета + выброшенный газ» даёт
       m·dv = u·dm      ⇒      dv/dt = u·q/m(t),        q = dm/dt — расход,
   где F = q·u — реактивная тяга. Она НЕ зависит от скорости ракеты.
   Интегрируя от m₀ до m_к, получаем формулу Циолковского:
       Δv = u·ln(m₀/m_к).
   При старте с Земли к этому добавляется потеря на тяготение −g·t_раб:
   чем дольше горит топливо, тем больше «съедает» сила тяжести.            */
rocket:{
  title:'Реактивное движение: формула Циолковского',
  /* Высота сжата масштабом, иначе ракета мгновенно улетела бы за кадр.
     Поэтому ни осей с числами, ни надписи «сетка N м». */
  schema:true,
  /* «Живая тетрадь», пилот: паспорт — docs/scenes/rocket.md. Физика — в
     step (точный шаг Циолковского), рисунок только читает состояние. */
  pageRects:[[0,0,.58,1],[.55,0,1,1]],   // на телефоне: ракета · графики на полях
  params:[
    {key:'where',label:'Где летим',type:'select',default:'space',
     options:[{v:'space',t:'В космосе — чистая формула Циолковского'},
              {v:'earth',t:'Старт с Земли — с тяготением'}]},
    {key:'mp', label:'Масса ракеты без топлива m_к',unit:'кг',min:100,max:20000,step:100,default:2000},
    {key:'mf', label:'Масса топлива',unit:'кг',min:100,max:200000,step:100,default:18000},
    {key:'u',  label:'Скорость истечения газов u',unit:'м/с',min:500,max:5000,step:50,default:3000},
    {key:'q',  label:'Расход топлива q',unit:'кг/с',min:10,max:2000,step:10,default:200},
    {key:'g',  label:'Ускорение свободного падения g',unit:'м/с²',min:0,max:20,step:0.1,default:9.8},

    {type:'group',label:'Показывать'},
    {key:'vec',   label:'Тяга и вес',type:'check',default:true},
    {key:'jet',   label:'Струю газов',type:'check',default:true},
    {key:'tank',  label:'Указатель топлива',type:'check',default:true},
    {key:'ideal', label:'Идеальный Δv по Циолковскому',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'stopBurn',label:'Когда топливо кончится',type:'check',default:true},
    {key:'tStop',   label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  m0(p){ return p.mp+p.mf; },                          // стартовая масса
  tBurn(p){ return p.mf/Math.max(p.q,1e-9); },         // время работы двигателя
  /* идеальный прирост скорости и потеря на тяготение */
  dvIdeal(p){ return p.u*Math.log(this.m0(p)/Math.max(p.mp,1e-9)); },
  gLoss(p){ return p.where==='earth' ? p.g*this.tBurn(p) : 0; },
  init(p){
    return {t:0,y:0,v:0,m:this.m0(p),burned:0,jet:0,vmax:0,tr:[[0,0,0,this.m0(p)]],event:null,__stop:null};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop){ s.t=p.tStop; s.event={t:p.tStop,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    const g = p.where==='earth' ? p.g : 0;
    const burning = s.burned < p.mf-1e-9;
    /* Пока идёт горение, скорость меняется ТОЧНО по Циолковскому за шаг:
       Δv = u·ln(m₁/m₂) − g·Δt. На последнем шаге топлива меньше, чем q·dt,
       поэтому шаг укорачиваем до момента, когда оно кончилось. */
    let h=dt, F=0;
    const v0=s.v;
    if(burning){
      const dm=Math.min(p.q*dt, p.mf-s.burned);
      h=dm/p.q;
      const m1=this.m0(p)-s.burned;
      s.burned+=dm; s.m=m1-dm;
      F=p.q*p.u;
      s.v+=p.u*Math.log(m1/Math.max(s.m,1e-9))-g*h;
    } else { s.m=p.mp; s.v-=g*h; }
    s.t+=h; s.jet+=h*6;
    s.y+=(v0+s.v)/2*h;
    s.a=F/Math.max(s.m,1e-9)-g;
    if(s.v>s.vmax) s.vmax=s.v;
    /* точки живых графиков и следа: ~120 на время работы двигателя */
    if(s.tr){ const last=s.tr[s.tr.length-1], step_=this.tBurn(p)/120;
      if(s.t-last[0]>=step_-1e-9||(burning&&s.burned>=p.mf-1e-9)){ s.tr.push([s.t,s.y,s.v,s.m]); if(s.tr.length>400) s.tr.splice(1,1); } }
    /* На Земле ракета может не оторваться: если тяга меньше веса, она просто
       стоит на стартовом столе, а не проваливается сквозь него. */
    if(p.where==='earth'&&s.y<0){ s.y=0; if(s.v<0) s.v=0; }
    if(burning && s.burned>=p.mf-1e-9 && p.stopBurn && !s.event){
      s.event={t:s.t,type:'burnout'};
      s.__stop=`Топливо кончилось: t = ${s.t.toFixed(2)} с, v = ${s.v.toFixed(1)} м/с`;
    }
  },
  // якорь — ЦЕНТР корпуса (корпус занимает Y−0.7 … Y+1.15), а не срез сопла
  anchors(s,p){ return [{x:0,y:s.y/this.yScale(p)+0.2}]; },
  /* Высоты бывают километровые, поэтому сцену меряем в «экранных метрах»:
     весь подъём за время работы двигателя укладывается в 8 единиц. */
  yScale(p){
    const tb=this.tBurn(p), dv=this.dvIdeal(p)-this.gLoss(p);
    return Math.max(1, Math.abs(dv)*tb/2/8);
  },
  readouts(s,p){
    const tb=this.tBurn(p), burning=s.burned<p.mf-1e-9;
    const F=burning?p.q*p.u:0;
    return [['t',s.t,'с'],
      ['стартовая масса m₀',this.m0(p),'кг'],
      ['масса сейчас m(t)',s.m,'кг'],
      ['осталось топлива',p.mf-s.burned,'кг'],
      ['отношение масс m₀/m_к',this.m0(p)/Math.max(p.mp,1e-9),''],
      ['реактивная тяга F = q·u',F,'Н'],
      ['вес ракеты m·g',p.where==='earth'?s.m*p.g:0,'Н'],
      ['ускорение a = F/m − g',s.a||0,'м/с²'],
      ['скорость v',s.v,'м/с'],
      ['высота h',s.y,'м'],
      ['время работы двигателя',tb,'с'],
      ['идеальный Δv = u·ln(m₀/m_к)',this.dvIdeal(p),'м/с'],
      ['потеря на тяготение g·t_раб',this.gLoss(p),'м/с'],
      ['ожидаемая скорость в конце',this.dvIdeal(p)-this.gLoss(p),'м/с'],
      ['максимальная скорость',s.vmax,'м/с']];
  },
  graphs:[
    {label:'Скорость ракеты',unit:'м/с',series:['v'],get(s,p){ return [s.v,null]; }},
    {label:'Масса ракеты',unit:'кг',series:['m'],get(s,p){ return [s.m,null]; }},
    {label:'Ускорение',unit:'м/с²',slope_:0,series:['a'],get(s,p){ return [s.a||0,null]; }}
  ],
  presets:[
    {name:'В космосе: чистая формула Циолковского',
     values:{where:'space',mp:2000,mf:18000,u:3000,q:200,tStop:0}},
    {name:'Старт с Земли: видна потеря на тяготение',
     values:{where:'earth',mp:2000,mf:18000,u:3000,q:400,g:9.8,tStop:0}},
    {name:'Тяга меньше веса — ракета не взлетит',
     values:{where:'earth',mp:8000,mf:12000,u:1500,q:40,g:9.8,tStop:0}},
    {name:'Больше топлива — прирост растёт лишь как логарифм',
     values:{where:'space',mp:2000,mf:120000,u:3000,q:600,tStop:0}},
    {name:'Быстрое истечение важнее запаса топлива',
     values:{where:'space',mp:2000,mf:18000,u:4500,q:200,tStop:0}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-30)/(12.4*PX_PER_M),(H-30)/(13.6*PX_PER_M)),0.002,30);
    return {x:1.2,y:4.2,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), dang=v.c('--danger'), meas=v.c('--measure'),
          sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3'), ok=v.c('--ok');
    const Y=s.y/this.yScale(p);                       // экранная высота ракеты
    const burning=s.burned<p.mf-1e-9;

    // ---- земля и стартовый стол (только при старте с Земли)
    if(p.where==='earth'){
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(-4.5,0); ctx.lineTo(4.5,0); ctx.stroke();
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.6;
      for(let x=-4.4;x<4.5;x+=0.5){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x-0.3,-0.3); ctx.stroke(); }
      ctx.globalAlpha=1;
    }

    const ys_=this.yScale(p), tb=this.tBurn(p);
    // ---- след: отметки положения через равные промежутки времени. Расстояние
    //      между ними растёт — это и есть ускорение, видимое глазом
    if(s.tr&&s.tr.length>1){
      const dtm=tb/8; let next=dtm, lastY=-1e9;
      ctx.save(); ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.8;
      ctx.setLineDash([v.lw(2),v.lw(4)]); ctx.beginPath(); ctx.moveTo(-0.95,0);
      for(const q of s.tr) ctx.lineTo(-0.95,q[1]/ys_); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
      for(let i=1;i<s.tr.length;i++){ const q=s.tr[i]; if(q[0]+1e-9<next) continue; next+=dtm;
        const yy=q[1]/ys_; if(Math.abs(yy-Y)<0.25) continue;
        ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(-1.08,yy); ctx.lineTo(-0.82,yy); ctx.stroke();
        if(yy-lastY>0.32){ v.text(ctx,`${q[0].toFixed(0)} с`,-1.15,yy,ink3,9,'right'); lastY=yy; } }
      // дым у Земли: клубы остаются на высотах, где ракета была, и расплываются со временем
      if(p.where==='earth'){
        for(let i=1;i<s.tr.length;i++){ const q=s.tr[i], age=s.t-q[0]; if(q[0]>tb+1e-9||age<0.3||age>tb*0.35) continue;
          const r=0.12+0.9*age/tb, yy=q[1]/ys_-0.85, dx=0.18*Math.sin(i*1.7)*(1+age/tb*3);
          if(yy>Y-0.6) continue;
          ctx.save(); ctx.globalAlpha=Math.max(0,0.55*(1-age/(tb*0.35)));
          ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.arc(dx,yy,r,0,7); ctx.stroke(); ctx.restore(); }
      }
    }

    // ---- факел: длина — от тяги q·u, густота штриховки — от расхода q
    if(p.jet&&burning){
      const Fk=p.q*p.u/(200*3000), L=clamp(0.5+1.4*Math.sqrt(Fk),0.45,2.8)*(1+0.06*Math.sin(s.jet*7.1)+0.04*Math.sin(s.jet*12.7));
      const yN=Y-0.7, gap=clamp(9-p.q/250,3,9);
      const flame=(k,wid)=>c=>{ c.moveTo(-wid,yN); c.bezierCurveTo(-wid*1.5,yN-L*k*0.35,-wid*0.4,yN-L*k*0.8,0,yN-L*k);
        c.bezierCurveTo(wid*0.4,yN-L*k*0.8,wid*1.5,yN-L*k*0.35,wid,yN); c.closePath(); };
      NB.hatchPath(ctx,v,flame(1,0.26),{x0:-0.6,y0:yN-L,x1:0.6,y1:yN},{gap,color:ink,alpha:.55});
      NB.hatchPath(ctx,v,flame(0.55,0.17),{x0:-0.4,y0:yN-L,x1:0.4,y1:yN},{gap:gap*0.6,cross:true,color:dang,alpha:.85});
      ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.4); ctx.beginPath(); flame(1,0.26)(ctx); ctx.stroke();
      // газ уносит импульс вниз со скоростью u — стрелка в масштабе u
      v.arrow(ctx,0.55,yN-0.15,0.55,yN-0.15-clamp(p.u/2500,0.4,2),ink3);
      v.text(ctx,`u = ${p.u} м/с`,0.65,yN-0.35,ink3,9,'left');
    }

    // ---- корпус: тень штриховкой справа — объём цилиндра
    const body=c=>{ c.moveTo(0,Y+1.15); c.lineTo(0.3,Y+0.4); c.lineTo(0.3,Y-0.7); c.lineTo(-0.3,Y-0.7); c.lineTo(-0.3,Y+0.4); c.closePath(); };
    ctx.fillStyle=v.c('--canvas'); ctx.beginPath(); body(ctx); ctx.fill();
    NB.hatchPath(ctx,v,c=>{ c.rect(0.1,Y-0.7,0.2,1.9); },{x0:0.1,y0:Y-0.7,x1:0.32,y1:Y+1.2},{gap:4,color:ink3,alpha:.6});
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2); ctx.beginPath(); body(ctx); ctx.stroke();
    ctx.beginPath();                       // стабилизаторы
    ctx.moveTo(0.3,Y-0.35); ctx.lineTo(0.68,Y-0.75); ctx.lineTo(0.3,Y-0.75);
    ctx.moveTo(-0.3,Y-0.35); ctx.lineTo(-0.68,Y-0.75); ctx.lineTo(-0.3,Y-0.75); ctx.stroke();
    NB.hatchPath(ctx,v,c=>{ c.moveTo(0.3,Y-0.35); c.lineTo(0.68,Y-0.75); c.lineTo(0.3,Y-0.75); c.closePath(); c.moveTo(-0.3,Y-0.35); c.lineTo(-0.68,Y-0.75); c.lineTo(-0.3,Y-0.75); c.closePath(); },
      {x0:-0.7,y0:Y-0.8,x1:0.7,y1:Y-0.3},{gap:3.5,color:acc,alpha:.8});

    // ---- бак: уровень топлива — перекрёстная штриховка, её высота = доля топлива
    if(p.tank){
      const frac=clamp(1-s.burned/Math.max(p.mf,1e-9),0,1);
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1);
      ctx.strokeRect(-0.2,Y-0.6,0.4,0.85);
      if(frac>0) NB.hatchRect(ctx,v,-0.2,Y-0.6,0.2,Y-0.6+0.85*frac,{gap:3.2,cross:true,color:meas,alpha:.75});
    }

    /* ---- Силы приложены к ЦЕНТРУ ракеты: тяга вверх, вес вниз. Тяга не
       зависит от скорости — это главное, что стоит увидеть. */
    if(p.vec){
      /* Тяга и вес — в килоньютонах: fbd сам дописывает значение к подписи,
         и в ньютонах это было бы «600000.0 Н» поперёк всей сцены. */
      const F=(burning?p.q*p.u:0)/1000, Wt=(p.where==='earth'?s.m*p.g:0)/1000;
      const forces=[];
      if(F>0)  forces.push({fx:0,fy:F, label:'тяга F = q·u',color:dang});
      if(Wt>0) forces.push({fx:0,fy:-Wt,label:'вес m·g',color:acc});
      if(forces.length) v.fbd(ctx,{x:0,y:Y+0.2,forces,len:1.9,units:'кН',resultant:false});
    }

    // ---- шкала высоты слева
    ctx.strokeStyle=ink3; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1);
    ctx.beginPath(); ctx.moveTo(-3.6,0); ctx.lineTo(-3.6,9); ctx.stroke(); ctx.globalAlpha=1;
    for(let i=0;i<=8;i+=2){
      ctx.strokeStyle=ink3; ctx.globalAlpha=.5;
      ctx.beginPath(); ctx.moveTo(-3.75,i); ctx.lineTo(-3.45,i); ctx.stroke(); ctx.globalAlpha=1;
      v.label(ctx,fmtKm(i*this.yScale(p)),-3.75,i,-46,0,ink3);
    }
    v.label(ctx,'высота',-3.75,9,-30,-14,ink3);

    /* Сводка — справа и ВЫШЕ ракеты: под ней проходит стрелка веса со своей
       подписью, и раньше строки накладывались друг на друга. */
    const x0=0.75, ys=Y+1.55;
    v.label(ctx,`v = ${s.v.toFixed(0)} м/с`,x0,ys,0,0,meas);     // m(t) и a — на полях и в показаниях

    /* ---- поля страницы: живые графики v(t) и m(t) поверх теории ---- */
    { const tmax=Math.max(tb*1.25,s.t*1.05,1), m0=this.m0(p), g=p.where==='earth'?p.g:0;
      const lift=p.where!=='earth'||p.q*p.u>m0*g;                // со стола уходит сразу — формула верна с t = 0
      const vth=t=>{ if(!lift) return NaN; const tt=Math.min(t,tb), m=m0-p.q*tt; return p.u*Math.log(m0/m)-g*tt-g*Math.max(0,t-tb); };
      const vEnd=this.dvIdeal(p)-this.gLoss(p), vmin=Math.min(0,...(s.tr||[]).map(q=>q[2]),lift?vth(tmax):0), vmax=Math.max(vEnd*1.08,s.vmax*1.05,1);
      const tr=s.tr||[];
      ART.plot(ctx,v,{x:3.0,y:5.7,w:3.3,h:2.5,x0:0,x1:tmax,y0:vmin,y1:vmax,ny:3,nx:3,xl:'t, с',yl:'v, м/с',title:'скорость v(t)',
        series:[{f:vth,color:dang,dash:true,width:1.2},{pts:tr.map(q=>[q[0],q[2]]),color:acc,width:2}],
        marks:[{x:tb,label:'топливо кончилось',color:ink3}],dots:[{x:s.t,y:s.v,color:acc}]});
      ART.plot(ctx,v,{x:3.0,y:1.0,w:3.3,h:2.2,x0:0,x1:tmax,y0:0,y1:m0*1.05,ny:2,nx:3,xl:'t, с',yl:'m, кг',title:'масса m(t)',
        series:[{f:t=>Math.max(p.mp,m0-p.q*t),color:dang,dash:true,width:1.2},{pts:tr.map(q=>[q[0],q[3]]),color:acc,width:2}],
        dots:[{x:s.t,y:s.m,color:acc}]});
      // формула на полях — с числами текущего мгновения
      const vf=p.u*Math.log(m0/Math.max(s.m,1e-9))-g*Math.min(s.t,tb)-g*Math.max(0,s.t-tb);
      v.text(ctx,'v = u·ln(m₀/m) − g·t',3.0,10.6,ink,12,'left',true);
      v.text(ctx,`= ${p.u}·ln(${m0.toFixed(0)}/${s.m.toFixed(0)})${g?` − ${g}·${Math.min(s.t,tb).toFixed(1)}`:''} = ${vf.toFixed(0)} м/с`,3.0,10.15,dang,10,'left');
      v.text(ctx,lift?'пунктир — формула, сплошная — расчёт по шагам':'тяга меньше веса: формула с t = 0 здесь не работает',3.0,9.75,ink3,9,'left');
    }

    // ---- итог главы внизу
    const dv=this.dvIdeal(p), loss=this.gLoss(p);
    v.label(ctx,`Δv = u·ln(m₀/m_к) = ${p.u} · ln(${(this.m0(p)/p.mp).toFixed(2)}) = ${dv.toFixed(0)} м/с`,
      0,-1.5,-150,0,ink3);
    if(p.where==='earth')
      v.label(ctx,`потеря на тяготение g·t_раб = ${loss.toFixed(0)} м/с  →  ожидаемо ${(dv-loss).toFixed(0)} м/с`,
        0,-1.5,-150,14,meas);
    if(p.ideal)
      v.label(ctx,'прирост скорости растёт лишь как ЛОГАРИФМ отношения масс — вот почему ракеты многоступенчатые',
        0,-1.5,-150,28,ink3);
    // не оторвались от стола — прямо об этом говорим
    if(p.where==='earth'&&burning&&p.q*p.u<=s.m*p.g)
      v.label(ctx,'тяга меньше веса — ракета не отрывается от стартового стола',0,-1.5,-150,42,dang);
    else if(!burning)
      v.label(ctx,`двигатель отработал: дальше — свободный полёт (v_max = ${s.vmax.toFixed(0)} м/с)`,
        0,-1.5,-150,42,ok);
  }
}
,


/* ======================= ЛИФТ: ВЕС И НЕВЕСОМОСТЬ =======================
   Орир, т.1: вес — это сила, с которой тело давит на опору, а не сила
   тяжести. Груз стоит на весах в кабине; по второму закону для оси,
   направленной вверх,
       N − mg = m·a   ⇒   P = N = m(g + a).
   Разгон вверх и торможение при спуске (a > 0) — весы показывают больше,
   разгон вниз и торможение при подъёме (a < 0) — меньше, свободное падение
   (a = −g) — ноль: невесомость.

   Поездка задана так же, как у настоящего лифта: разгон с ускорением a до
   скорости v_max, равномерный ход, торможение с тем же ускорением. Если
   этаж близко и до v_max разогнаться не успеть, ход треугольный. Профиль
   считается аналитически (профиль()), а не интегрированием — поэтому время
   поездки и путь разгона в задачах совпадают с моделью до последней цифры.

   Сцена — схема (schema): слева вся шахта в масштабе поездки, справа
   кабина крупно. Метров на сетке нет, есть этажи по 3 м. */
lift:{
  title:'Лифт: вес, перегрузка и невесомость',
  schema:true,
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'trip',
     options:[{v:'trip',t:'Поездка: разгон, ход, торможение'},{v:'break',t:'Обрыв троса: свободное падение'}]},
    {key:'m',label:'Масса груза m',unit:'кг',min:1,max:500,step:1,default:70},
    {key:'g',label:'Ускорение g',unit:'м/с²',min:1,max:25,step:0.1,default:9.8},

    {type:'group',label:'Поездка',showIf:p=>p.mode==='trip'},
    {key:'dir',label:'Направление',type:'select',default:'up',showIf:p=>p.mode==='trip',
     options:[{v:'up',t:'Вверх'},{v:'down',t:'Вниз'}]},
    {key:'H',label:'Путь кабины',unit:'м',min:3,max:300,step:1,default:30},
    {key:'a',label:'Ускорение разгона и торможения',unit:'м/с²',min:0.2,max:8,step:0.1,default:1.5,showIf:p=>p.mode==='trip'},
    {key:'vmax',label:'Скорость хода v_max',unit:'м/с',min:0.5,max:12,step:0.1,default:3,showIf:p=>p.mode==='trip'},

    {type:'group',label:'Обрыв троса',showIf:p=>p.mode==='break'},
    {key:'tBreak',label:'Трос обрывается в момент',unit:'с',min:0,max:10,step:0.1,default:1,showIf:p=>p.mode==='break'},

    {type:'group',label:'Показывать'},
    {key:'forces',label:'Силы на груз (в центре масс)',type:'check',default:true},
    {key:'accel', label:'Ускорение кабины',type:'check',default:true},
    {key:'stopEnd',label:'Остановить таймер, когда кабина встала',type:'check',default:true}
  ],
  /* Профиль поездки: путь s ≥ 0 вдоль направления, скорость и ускорение
     вдоль него, фаза и полное время T. */
  profileOf(p,t){
    const d=Math.max(0,p.H), a=Math.max(1e-6,p.a), vm=Math.max(1e-6,p.vmax);
    let vpk=vm, t1=vm/a, d1=vm*vm/(2*a), tc=(d-2*d1)/vm;
    if(tc<0){ vpk=Math.sqrt(a*d); t1=vpk/a; d1=d/2; tc=0; }
    const T=2*t1+tc;
    if(t<=0) return {s:0,v:0,acc:a,phase:'разгон',T,t1,tc,d1,vpk};
    if(t<t1) return {s:a*t*t/2,v:a*t,acc:a,phase:'разгон',T,t1,tc,d1,vpk};
    if(t<t1+tc) return {s:d1+vpk*(t-t1),v:vpk,acc:0,phase:'равномерный ход',T,t1,tc,d1,vpk};
    if(t<T){ const τ=t-t1-tc; return {s:d1+vpk*tc+vpk*τ-a*τ*τ/2,v:vpk-a*τ,acc:-a,phase:'торможение',T,t1,tc,d1,vpk}; }
    return {s:d,v:0,acc:0,phase:'приехали',T,t1,tc,d1,vpk};
  },
  /* Кинематика кабины по оси «вверх»: высота, скорость, ускорение, фаза. */
  cabin(p,t){
    if(p.mode==='break'){
      const H=Math.max(0,p.H), tb=Math.max(0,p.tBreak);
      if(t<tb) return {y:H,v:0,a:0,phase:'трос держит',freedom:false};
      const τ=t-tb, y=H-p.g*τ*τ/2;
      if(y<=0) return {y:0,v:0,a:0,phase:'удар о дно шахты',freedom:false,bottomOf:true};
      return {y,v:-p.g*τ,a:-p.g,phase:'свободное падение',freedom:true};
    }
    const σ=p.dir==='down'?-1:1, y0=p.dir==='down'?p.H:0, pr=this.profileOf(p,t);
    return {y:y0+σ*pr.s,v:σ*pr.v,a:σ*pr.acc,phase:pr.phase,T:pr.T};
  },
  weight(p,k){ return Math.max(0,p.m*(p.g+k.a)); },
  init(p){ const s={t:0,event:null,__stop:null}; Object.assign(s,this.cabin(p,0)); s.tr=[[0,this.weight(p,s)/(p.m*p.g),s.y,s.v]]; return s; },
  /* Поле тетради: весы показывают m(g + a) — ступеньки перегрузки на разгоне
     и торможении, ноль в свободном падении. Пунктир — профиль поездки. */
  margin(s,p){
    const F=NB.fmt, P=this.weight(p,s), mg=p.m*p.g, S=j=>NB.col(s,j);
    const T=Math.max(s.t,p.mode==='trip'?this.profileOf(p,0).T*1.08:p.tBreak+Math.sqrt(2*p.H/p.g)*1.1);
    return { lines:[{t:`P = m(g + a) = ${F(p.m)}·(${F(p.g)} ${s.a<0?'−':'+'} ${F(Math.abs(s.a))}) = ${F(P)} Н`,c:'live'},
      {t:`весы: ${F(P/p.g)} кг,  перегрузка P/mg = ${F(P/mg)}`,c:'ink'},
      {t:p.mode==='break'?`удар о дно: v = √(2gH) = ${F(Math.sqrt(2*p.g*p.H))} м/с`:`поездка займёт ${F(this.profileOf(p,0).T)} с`,c:'theory'}],
      plots:[{title:'перегрузка P/mg(t): 1 — покой, 0 — невесомость',xl:'t, с',x0:0,x1:T,y0:0,y1:Math.max(1.5,(p.g+(p.a||0))/p.g*1.1),dot:[s.t,P/mg],
        series:[{pts:S(1),kind:'live'},{f:t=>this.weight(p,this.cabin(p,t))/mg,kind:'theory'}]},
        {title:'высота кабины h(t), м',xl:'t, с',x0:0,x1:T,y0:0,y1:p.H,dot:[s.t,s.y],
        series:[{pts:S(2),kind:'live'},{f:t=>this.cabin(p,t).y,kind:'theory'}]} ]};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt, k=this.cabin(p,t);
    Object.assign(s,k); s.t=t;
    NB.rec(s,[t,this.weight(p,k)/(p.m*p.g),k.y,k.v],0.03,300);
    if(p.mode==='trip'&&k.phase==='приехали'){
      s.event={t,type:'arrive'};
      if(p.stopEnd) s.__stop=`Лифт приехал: ${p.H} м за ${k.T.toFixed(2)} с`;
    }
    if(p.mode==='break'&&k.bottomOf){
      const vImpact=Math.sqrt(2*p.g*p.H);
      s.event={t,type:'hit'};
      if(p.stopEnd) s.__stop=`Кабина упала с ${p.H} м: скорость удара ${vImpact.toFixed(1)} м/с (${(vImpact*3.6).toFixed(0)} км/ч)`;
    }
  },
  readouts(s,p){
    const P=this.weight(p,s);
    return [['t',s.t,'с'],
      ['фаза',s.phase,''],
      ['высота кабины h',s.y,'м'],
      ['скорость v (ось вверх)',s.v,'м/с'],
      ['ускорение a (ось вверх)',s.a,'м/с²'],
      ['сила тяжести mg',p.m*p.g,'Н'],
      ['вес P = m(g + a)',P,'Н'],
      ['показания весов',P/p.g,'кг'],
      ['перегрузка P / mg',P/(p.m*p.g),'']];
  },
  graphs:[
    {label:'h(t) — высота кабины',unit:'м',series:['h'],get:s=>[s.y,null]},
    {label:'v(t) — скорость (наклон h(t))',unit:'м/с',slope_:0,series:['v'],get:s=>[s.v,null]},
    {label:'a(t) — ускорение (наклон v(t))',unit:'м/с²',slope_:1,series:['a'],get:s=>[s.a,null]},
    {label:'Вес P и сила тяжести mg',unit:'Н',series:['P','mg'],get(s,p){ return [SIMS.lift.weight(p,s),p.m*p.g]; }}
  ],
  presets:[
    {name:'Скоростной лифт небоскрёба',values:{mode:'trip',dir:'up',H:240,a:1.2,vmax:10,m:70}},
    {name:'Один этаж вниз: разогнаться не успевает',values:{mode:'trip',dir:'down',H:3,a:1,vmax:3,m:70}},
    {name:'Резкий разгон вверх — перегрузка',values:{mode:'trip',dir:'up',H:30,a:5,vmax:6,m:70}},
    {name:'Обрыв троса: невесомость',values:{mode:'break',H:30,tBreak:1,m:70}},
    {name:'Лифт на Луне',values:{mode:'trip',dir:'up',H:30,a:1.5,vmax:3,g:1.6}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    /* Рисунок занимает правые две трети: левый верхний угол по умолчанию
       отдан панели показаний, и шахта под ней была не видна. */
    const spanX=15, spanY=10.4;
    const scale=clamp(Math.min((W-24)/(spanX*PX_PER_M),(H-24)/(spanY*PX_PER_M)),0.002,30);
    return {x:1.6,y:4.3,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink=v.c('--ink'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line'), ok=v.c('--ok'), panel=v.c('--panel');
    const P=this.weight(p,s), mg=p.m*p.g, Hs=Math.max(3,p.H);
    /* ---- шахта целиком: 8 единиц схемы на весь путь ---- */
    const sx0=6.2, sx1=7.8, sy0=0, sy1=8.2, k=(sy1-sy0)/Hs;
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.4);
    ctx.strokeRect(sx0,sy0,sx1-sx0,sy1-sy0);
    const stepRef=Math.max(3,Math.ceil(Hs/24/3)*3);           // не больше ~24 отметок
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1);
    for(let h=stepRef;h<Hs;h+=stepRef){ const y=sy0+h*k; ctx.beginPath(); ctx.moveTo(sx0,y); ctx.lineTo(sx0+0.3,y); ctx.moveTo(sx1-0.3,y); ctx.lineTo(sx1,y); ctx.stroke(); }
    v.label(ctx,`${fmtKm(Hs)}`,sx0,sy1,0,-10,ink3);
    v.label(ctx,'0 м',sx0,sy0,0,12,ink3);
    v.label(ctx,'шахта',sx0,sy0,0,26,ink3);
    const cy=sy0+clamp(s.y,0,Hs)*k, ch=0.55;
    // трос (в обрыве — оборванный конец висит сверху)
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.2);
    ctx.beginPath(); const mx=(sx0+sx1)/2;
    if(p.mode==='break'&&s.t>=p.tBreak){ ctx.moveTo(mx,sy1); ctx.lineTo(mx,sy1-0.5); }
    else { ctx.moveTo(mx,sy1); ctx.lineTo(mx,cy+ch); }
    ctx.stroke();
    ctx.fillStyle=acc; ctx.fillRect(sx0+0.18,cy,sx1-sx0-0.36,ch);
    v.label(ctx,`h = ${s.y.toFixed(1)} м`,sx0,cy+ch/2,-70,0,acc);

    /* ---- кабина крупно ---- */
    const bx0=-1.6, bx1=4.6, by0=0.4, by1=8.2;
    // стены шахты за кабиной: отметки этажей проплывают мимо — видно движение
    ctx.save(); ctx.beginPath(); ctx.rect(bx0-1.1,by0-0.4,bx1-bx0+2.2,by1-by0+0.8); ctx.clip();
    const floorLevel=3, px_=(by1-by0)/6;                         // 6 м шахты на высоту кабины
    const offsetBy=((s.y%floorLevel)+floorLevel)%floorLevel;
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.4);
    for(let i=-2;i<5;i++){
      const y=by0+(i*floorLevel-offsetBy)*px_;
      ctx.beginPath(); ctx.moveTo(bx0-1.1,y); ctx.lineTo(bx0-0.25,y); ctx.moveTo(bx1+0.25,y); ctx.lineTo(bx1+1.1,y); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle=panel; ctx.fillRect(bx0,by0,bx1-bx0,by1-by0);
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.2); ctx.strokeRect(bx0,by0,bx1-bx0,by1-by0);
    // пол и весы
    const fy=by0+0.35;
    ctx.fillStyle=line; ctx.fillRect(bx0,by0,bx1-bx0,0.35);
    const wx0=-0.9, wx1=1.1, wy=fy, wh=0.32;
    ctx.fillStyle=ink3; ctx.fillRect(wx0,wy,wx1-wx0,wh);
    // табло весов
    const tx=2.0, ty=by0+1.2, tw=2.3, th=1.05;
    ctx.fillStyle=v.c('--well'); ctx.strokeStyle=line; ctx.lineWidth=v.lw(1.2);
    ctx.fillRect(tx,ty,tw,th); ctx.strokeRect(tx,ty,tw,th);
    const kg=P/p.g, relOf=P/mg;
    const color_=relOf>1.02?dang:relOf<0.98?(relOf<0.02?meas:acc):ok;
    v.label(ctx,`${kg.toFixed(1)} кг`,tx+0.15,ty+th*0.62,0,0,color_);
    v.label(ctx,'весы',tx+0.15,ty+th,0,9,ink3);
    ctx.strokeStyle=line; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.beginPath(); ctx.moveTo(wx1,wy+wh/2); ctx.lineTo(tx,ty+th/2); ctx.stroke(); ctx.setLineDash([]);
    /* Груз — брусок на весах. Для второго закона это материальная точка:
       обе силы, mg и N, приложены к центру масс и лежат на одной прямой,
       поэтому их можно складывать как числа со знаком. В невесомости
       брусок чуть отходит от весов: опора его больше не держит. */
    const poppedUp=s.freedom?clamp((s.t-p.tBreak)*0.5,0,0.6):0;
    const bsh=Math.min(2.6,1.7+0.4*Math.cbrt(p.m/70)), bv=bsh*0.8;
    const px=(wx0+wx1)/2, bottomPart=wy+wh+poppedUp, cm=bottomPart+bv/2;
    ctx.fillStyle=v.c('--panel-2'); ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.6);
    ctx.fillRect(px-bsh/2,bottomPart,bsh,bv); ctx.strokeRect(px-bsh/2,bottomPart,bsh,bv);
    v.label(ctx,`m = ${p.m} кг`,px-bsh/2,bottomPart+bv*0.7,-66,0,ink3);
    // центр масс: точка, к которой приложены силы
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(px,cm,v.lw(3.2),0,Math.PI*2); ctx.fill();
    if(p.forces){
      // длина mg — от центра масс до пола: стрелки не протыкают кабину
      const L=Math.max(0.6,cm-(by0+0.05));
      const cg=v.c('--f-grav')||dang, cn=v.c('--f-norm')||acc;     // общие цвета сил
      v.arrow(ctx,px,cm,px,cm-L,cg);
      v.label(ctx,`mg = ${mg.toFixed(0)} Н`,px,cm-L,10,6,cg);
      if(P>1e-6){
        const LN=L*P/mg;
        v.arrow(ctx,px,cm,px,cm+LN,cn);
        v.label(ctx,`N = ${P.toFixed(0)} Н`,px,cm+LN,10,-4,cn);
      } else v.label(ctx,'N = 0 — невесомость',px,cm,12,-14,meas);
    }
    // ускорение кабины
    if(p.accel&&Math.abs(s.a)>1e-6){
      const La=clamp(Math.abs(s.a)*0.35,0.4,3.2)*Math.sign(s.a), ax=bx1-0.5, ay=by0+4.8;
      v.arrow(ctx,ax,ay,ax,ay+La,meas);
      v.label(ctx,`a = ${Math.abs(s.a).toFixed(1)} м/с² ${s.a>0?'вверх':'вниз'}`,ax,ay+La,-118,s.a>0?-10:12,meas);
    }
    v.label(ctx,s.phase+(s.v?` · v = ${Math.abs(s.v).toFixed(1)} м/с ${s.v>0?'вверх':'вниз'}`:''),bx0,by1,0,-12,ink2);
    // что значит вес здесь и сейчас
    let meaning;
    if(relOf<0.02) meaning='невесомость: весы ничего не показывают, хотя сила тяжести та же';
    else if(relOf>1.02) meaning=`перегрузка ×${relOf.toFixed(2)}: пол давит сильнее, чем тянет Земля`;
    else if(relOf<0.98) meaning=`легче на ${((1-relOf)*100).toFixed(0)} %: ускорение кабины направлено вниз`;
    else meaning='вес равен силе тяжести: кабина стоит или едет равномерно';
    v.label(ctx,meaning,bx0,by0,0,22,color_);
  }
},

/* ============ МОМЕНТ ИМПУЛЬСА: ГИРОСКОП И ПРЕЦЕССИЯ ============
   Орир, т.1. Момент силы тяжести перпендикулярен моменту импульса, поэтому
   он не меняет |L|, а поворачивает его: dL/dt = M. Отсюда угловая скорость
   прецессии
       Ω = M / (L·sinθ) = m·g·d / (I·ω),
   то есть чем быстрее раскручен волчок, тем МЕДЛЕННЕЕ он прецессирует.
   Условие «быстрого волчка» (гироскопическое приближение): L ≫ I·Ω.       */

});
/* Короткая подпись высоты: метры до километра, дальше — километры. */
function fmtKm(m){
  if(Math.abs(m)>=1000) return (m/1000).toFixed(m>=10000?0:1)+' км';
  return Math.round(m)+' м';
}
