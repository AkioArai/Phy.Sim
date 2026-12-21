'use strict';
/* Сцены механики: кинематика: одномерное и двумерное движение. */
/* ====================== СИМУЛЯЦИЯ: ОДНОМЕРНОЕ ДВИЖЕНИЕ ================== */
/* ТЕЛО ОДНОМЕРНОГО ДВИЖЕНИЯ. Закон движения — один из трёх:
     'a'      — равноускоренное: x = x₀ + v₀τ + aτ²/2;
     'jerk'   — ускорение меняется равномерно (рывок j): x = x₀ + v₀τ + aτ²/2 + jτ³/6;
     'stages' — по участкам: разгон (aᵣ, Tᵣ), равномерно (Tₙ), торможение (aₜ, Tₜ),
                дальше — без ускорения. На каждом участке ускорение постоянно,
                поэтому решение точное, а скорость — ломаная.
   Все три решаются в замкнутом виде — ни шагов интегрирования, ни накопления ошибки. */
const mkBody=(x0,v0,a,t0,law,j,st,al,kp)=>({x0,v0,a,t0,law:law||'a',j:j||0,st:st||null,al:al||0,kp:kp==null?1:kp,tab_:null,x:x0,v:0,acc:0,path:0,started:false,landed:false});
/* закон с сопротивлением a(v) = a₀ − α·|v|ᵏ·sign v. В замкнутом виде не
   решается, поэтому таблица x(τ), v(τ) строится Рунге — Куттой с шагом 2 мс по
   мере надобности и хранится в теле. Без постоянного a₀ сопротивление не может
   развернуть тело: скорость дошла до нуля — тело стоит (при k &lt; 1 это
   случается за конечное время, при k ≥ 1 — только асимптотически). */
const DRAG_STEP=0.002;
function accDrag(b,v){ return b.a-b.al*Math.pow(Math.abs(v),b.kp)*Math.sign(v); }
function kinDrag(b,τ){
  if(!b.tab_) b.tab_={x:[b.x0],v:[b.v0],stopAt:false};
  const T=b.tab_, h=DRAG_STEP, n=Math.min(Math.ceil(τ/h)+1,600000);
  while(T.x.length<=n){ const i=T.x.length-1, x=T.x[i], v=T.v[i];
    if(T.stopAt){ T.x.push(x); T.v.push(0); continue; }
    const k1=accDrag(b,v), k2=accDrag(b,v+h/2*k1), k3=accDrag(b,v+h/2*k2), k4=accDrag(b,v+h*k3);
    let v1=v+h/6*(k1+2*k2+2*k3+k4), x1=x+h/6*(v+2*(v+h/2*k1)+2*(v+h/2*k2)+(v+h*k3));
    if(b.a===0&&v!==0&&Math.sign(v1)!==Math.sign(v)){ const f=v/(v-v1); x1=x+v*h*f/2; v1=0; T.stopAt=true; }
    else if(b.a===0&&Math.abs(v1)<1e-6*Math.max(1,Math.abs(b.v0))){ v1=0; T.stopAt=true; }   // докатилось до нуля по касательной
    T.x.push(x1); T.v.push(v1); }
  const i=Math.min(Math.floor(τ/h),T.x.length-2), f=clamp(τ/h-i,0,1);
  const v=T.v[i]+(T.v[i+1]-T.v[i])*f;
  return {x:T.x[i]+(T.x[i+1]-T.x[i])*f, v, a:T.stopAt&&i+1>=T.x.length-1&&v===0?0:(v===0&&b.a===0?0:accDrag(b,v)), learner:-1};
}
function kin1(b,τ){
  if(b.law==='drag') return kinDrag(b,τ);
  if(b.law==='jerk') return {x:b.x0+b.v0*τ+b.a*τ*τ/2+b.j*τ*τ*τ/6, v:b.v0+b.a*τ+b.j*τ*τ/2, a:b.a+b.j*τ, learner:-1};
  if(b.law==='stages'&&b.st){
    let x=b.x0, v=b.v0, rest=τ;
    for(let k=0;k<b.st.length;k++){ const [T,A]=b.st[k], d=Math.min(rest,T);
      if(rest<=T) return {x:x+v*d+A*d*d/2, v:v+A*d, a:A, learner:k};
      x+=v*T+A*T*T/2; v+=A*T; rest-=T; }
    return {x:x+v*rest, v, a:0, learner:b.st.length};
  }
  return {x:b.x0+b.v0*τ+0.5*b.a*τ*τ, v:b.v0+b.a*τ, a:b.a, learner:-1};
}
const STAGES1=['разгон','равномерно','торможение','без ускорения'];
/* тело i (0, 1) по параметрам: законы и участки у каждого свои */
function bodyKin(p,i){
  const k=i+1, law=p['law'+k]||'a';
  const st=law==='stages'?[[+p['T'+k+'1']||0,+p['A'+k+'1']||0],[+p['T'+k+'2']||0,0],[+p['T'+k+'3']||0,+p['A'+k+'3']||0]]:null;
  return i? mkBody(p.x02,p.v02,p.a2,p.delay,law,p.j2,st,p.al2,p.k2) : mkBody(p.x01,p.v01,p.a1,0,law,p.j1,st,p.al1,p.k1);
}
/* первый момент τ > 0, когда f(τ) меняет знак: шагом и делением пополам */
function firstRoot(f,τmax,step_){
  let τ0=1e-6, f0=f(τ0);
  for(let τ=step_;τ<=τmax+1e-9;τ+=step_){ const f1=f(τ);
    if(f0===0) return τ0;
    if(Math.sign(f1)!==Math.sign(f0)){ let lo=τ0,hi=τ; for(let i=0;i<60;i++){ const m=(lo+hi)/2; if(Math.sign(f(m))===Math.sign(f0)) lo=m; else hi=m; } return hi; }
    τ0=τ; f0=f1; }
  return NaN;
}

/* наименьший положительный корень y0 + v0τ + aτ²/2 = 0 (время падения на уровень y = 0) */
function fallTime(y0,v0,a){
  if(y0<=0 && v0<=0) return 0;
  if(Math.abs(a)<1e-12) return v0<0 ? -y0/v0 : Infinity;
  const D=v0*v0-2*a*y0; if(D<0) return Infinity;
  const q=Math.sqrt(D);
  const r=[(-v0+q)/a,(-v0-q)/a].filter(t=>t>1e-9).sort((x,y)=>x-y);
  return r.length?r[0]:Infinity;
}

/* точное время касания плоскости x = G: x0 + v0τ + aτ²/2 = G.
   Важно: тело, стартующее прямо С плоскости вверх, не должно «приземляться» в момент старта,
   поэтому нулевой корень отбрасывается — берём первый строго положительный.            */
function groundTau(b,G){
  if(b.law&&b.law!=='a'){                           // закон не квадратичный — ищем корень численно
    if(b.x0<=G+1e-9 && b.v0<=0) return 0;
    return firstRoot(τ=>kin1(b,τ).x-G,120,0.02); }
  if(b.x0<=G+1e-9 && b.v0<=0) return 0;            // уже лежит и никуда не летит
  const A=0.5*b.a, B=b.v0, C=b.x0-G;
  if(Math.abs(A)<1e-12){ const t=Math.abs(B)<1e-12?NaN:-C/B; return (t>1e-6)?t:NaN; }
  const D=B*B-4*A*C; if(D<0) return NaN;
  const q=Math.sqrt(D);
  const r=[(-B+q)/(2*A),(-B-q)/(2*A)].filter(x=>x>1e-6).sort((x,y)=>x-y);
  return r.length?r[0]:NaN;
}

function bodyAt(b,t){                   // точное решение по закону движения тела
  const tau=t-b.t0;
  if(tau<0) return {x:b.x0, v:0, acc:0, learner:-1, started:false};
  const r=kin1(b,tau);
  return {x:r.x, v:r.v, acc:r.a, learner:r.learner, started:true};
}
/* аналитическое время встречи двух тел (нужно и симуляции, и задачам) */
function meetTime(p){
  const A=0.5*(p.a1-p.a2);
  const d=p.delay;
  // x1(t) = x01 + v01 t + a1 t²/2 ; x2(t) = x02 + v02 (t−d) + a2 (t−d)²/2 , t ≥ d
  const B=p.v01-p.v02+p.a2*d;
  const C=p.x01-p.x02+p.v02*d-0.5*p.a2*d*d;
  const roots=[];
  if(Math.abs(A)<1e-12){ if(Math.abs(B)>1e-12) roots.push(-C/B); }
  else{
    const D=B*B-4*A*C;
    if(D>=0){ const q=Math.sqrt(D); roots.push((-B+q)/(2*A),(-B-q)/(2*A)); }
  }
  const good=roots.filter(t=>t>=Math.max(d,0)-1e-9).sort((a,b)=>a-b);
  return good.length?good[0]:NaN;
}


Object.assign(SIMS,{
kin1d:{
  preset0:0,
  title:'Одномерное движение',
  params:[
    {key:'bodies',label:'Система',type:'select',default:'1',
     options:[{v:'1',t:'Одно тело'},{v:'2',t:'Два тела'}]},
    {key:'axis',label:'Ось движения',type:'select',default:'x',
     options:[{v:'x',t:'Горизонтальная (x)'},{v:'y',t:'Вертикальная (вверх)'}]},

    {type:'group',label:'Тело 1'},
    {key:'law1',label:'Закон движения',type:'select',default:'a',
     options:[{v:'a',t:'равноускоренно (a = const)'},{v:'stages',t:'по участкам: разгон, равномерно, торможение'},{v:'jerk',t:'ускорение растёт равномерно (рывок)'},{v:'drag',t:'с сопротивлением: a = a₀ − α·vᵏ'}]},
    {key:'x01',label:'Начальная координата x₀',unit:'м',   min:-500,max:500,step:0.5,default:0},
    {key:'v01',label:'Начальная скорость v₀',  unit:'м/с', min:-100,max:100,step:0.5,default:20},
    {key:'a1', label:'Ускорение a (при сопротивлении — постоянная часть a₀)',unit:'м/с²',min:-50, max:50, step:0.1,default:-9.8,showIf:p=>p.law1!=='stages'},
    {key:'j1', label:'Рывок j = Δa/Δt',        unit:'м/с³',min:-20, max:20, step:0.1,default:1,showIf:p=>p.law1==='jerk'},
    {key:'al1',label:'Сопротивление α (в a = a₀ − α·vᵏ)',unit:'СИ',min:0,max:50,step:0.001,default:0.5,showIf:p=>p.law1==='drag'},
    {key:'k1', label:'Показатель k',min:0,max:3,step:0.5,default:1,showIf:p=>p.law1==='drag'},
    {key:'T11',label:'Разгон: длительность',unit:'с',min:0,max:60,step:0.1,default:4,showIf:p=>true&&p.law1==='stages'},
    {key:'A11',label:'Разгон: ускорение',unit:'м/с²',min:-50,max:50,step:0.1,default:3,showIf:p=>true&&p.law1==='stages'},
    {key:'T12',label:'Равномерно: длительность',unit:'с',min:0,max:60,step:0.1,default:3,showIf:p=>true&&p.law1==='stages'},
    {key:'T13',label:'Торможение: длительность',unit:'с',min:0,max:60,step:0.1,default:3,showIf:p=>true&&p.law1==='stages'},
    {key:'A13',label:'Торможение: ускорение',unit:'м/с²',min:-50,max:50,step:0.1,default:-4,showIf:p=>true&&p.law1==='stages'},

    {type:'group',label:'Тело 2',showIf:p=>p.bodies==='2'},
    {key:'law2',label:'Закон движения',type:'select',default:'a',showIf:p=>p.bodies==='2',
     options:[{v:'a',t:'равноускоренно (a = const)'},{v:'stages',t:'по участкам: разгон, равномерно, торможение'},{v:'jerk',t:'ускорение растёт равномерно (рывок)'},{v:'drag',t:'с сопротивлением: a = a₀ − α·vᵏ'}]},
    {key:'x02',  label:'Начальная координата x₀',unit:'м',   min:-500,max:500,step:0.5,default:0},
    {key:'v02',  label:'Начальная скорость v₀',  unit:'м/с', min:-100,max:100,step:0.5,default:20},
    {key:'a2',   label:'Ускорение a (при сопротивлении — постоянная часть a₀)',unit:'м/с²',min:-50, max:50, step:0.1,default:-9.8,showIf:p=>p.law2!=='stages'},
    {key:'j2',   label:'Рывок j = Δa/Δt',        unit:'м/с³',min:-20, max:20, step:0.1,default:1,showIf:p=>p.bodies==='2'&&p.law2==='jerk'},
    {key:'al2',label:'Сопротивление α (в a = a₀ − α·vᵏ)',unit:'СИ',min:0,max:50,step:0.001,default:0.5,showIf:p=>p.bodies==='2'&&p.law2==='drag'},
    {key:'k2', label:'Показатель k',min:0,max:3,step:0.5,default:1,showIf:p=>p.bodies==='2'&&p.law2==='drag'},
    {key:'T21',label:'Разгон: длительность',unit:'с',min:0,max:60,step:0.1,default:4,showIf:p=>p.bodies==='2'&&p.law2==='stages'},
    {key:'A21',label:'Разгон: ускорение',unit:'м/с²',min:-50,max:50,step:0.1,default:3,showIf:p=>p.bodies==='2'&&p.law2==='stages'},
    {key:'T22',label:'Равномерно: длительность',unit:'с',min:0,max:60,step:0.1,default:3,showIf:p=>p.bodies==='2'&&p.law2==='stages'},
    {key:'T23',label:'Торможение: длительность',unit:'с',min:0,max:60,step:0.1,default:3,showIf:p=>p.bodies==='2'&&p.law2==='stages'},
    {key:'A23',label:'Торможение: ускорение',unit:'м/с²',min:-50,max:50,step:0.1,default:-4,showIf:p=>p.bodies==='2'&&p.law2==='stages'},
    {key:'delay',label:'Задержка старта Δt',     unit:'с',   min:0,   max:60, step:0.1,default:1},

    {type:'group',label:'Плоскость (опора)'},
    {key:'ground',    label:'Добавить плоскость',type:'check',default:false},
    {key:'gx',        label:'Координата плоскости',unit:'м',min:-500,max:500,step:0.5,default:0},
    {key:'rest',      label:'Коэффициент восстановления e (0 — тело остаётся)',min:0,max:1,step:0.05,default:0},
    {key:'stopGround',label:'Останавливать при касании плоскости',type:'check',default:false},

    {type:'group',label:'Показывать'},
    {key:'tape',  label:'Ленту: положения через равные промежутки времени',type:'check',default:true},
    {key:'tapeDt',label:'Шаг ленты',unit:'с',min:0.1,max:2,step:0.05,default:0.5,showIf:p=>!!p.tape},
    {key:'arrows',label:'Стрелки скорости и ускорения',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'tStop',   label:'Остановить в момент t (0 — не останавливать)',unit:'с',min:0,max:600,step:0.1,default:0},
    {key:'stopMeet',label:'Останавливать при встрече тел (пересечение x(t))',type:'check',default:true}
  ],
  init(p){
    return {t:0, prevD:null, event:null, __stop:null, b:[bodyKin(p,0),bodyKin(p,1)], ribbon:[[],[]], traceMark:0, tr:[[0,+p.x01,+p.v01,+p.x02,+p.v02]]};
  },
  step(s,dt,p){
    if(s.event) return;
    const n=(p.bodies==='2')?2:1;
    const t=s.t+dt;

    // событие: заданное время
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ this.setT(s,p,p.tStop,n);
      s.event={t:p.tStop,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }

    this.setT(s,p,t,n,dt);

    // плоскость: посадка / отскок
    if(p.ground){
      const G=p.gx;
      for(let i=0;i<n;i++){
        const b=s.b[i];
        if(!b.started||b.landed||b.x>=G-1e-9) continue;
        const tau=groundTau(b,G);                 // точное время касания
        const tl=isFinite(tau)?b.t0+tau:t;
        const kh=isFinite(tau)?kin1(b,tau):{v:b.v,a:b.acc}, vHit=kh.v;
        b.x=G; b.v=vHit;
        if(p.rest>0 && Math.abs(vHit)>0.2){       // отскок: тело «перезапускается» от плоскости
          // после отскока закон — равноускоренный с тем ускорением, что было в миг удара
          if(b.law==='drag'){ b.x0=G; b.v0=-p.rest*vHit; b.t0=tl; b.v=b.v0; b.tab_=null; }   // сопротивление остаётся
          else { b.x0=G; b.v0=-p.rest*vHit; b.t0=tl; b.v=b.v0; b.a=kh.a; b.law='a'; }
        } else { b.landed=true; b.v=0; }
        if(p.stopGround && !s.event){
          s.t=tl; s.event={t:tl,type:'ground',x:G};
          s.__stop=`Касание плоскости телом ${i+1}: t = ${tl.toFixed(3)} с, v = ${vHit.toFixed(2)} м/с`;
          return;
        }
      }
    }

    // событие: встреча тел (пересечение графиков x(t))
    if(n===2 && p.stopMeet){
      const D=s.b[0].x-s.b[1].x;
      /* Точное равенство нулю у чисел с плавающей точкой практически недостижимо,
         поэтому «встреча» ловится по зазору EPS и по смене знака разности. */
      const EPS=1e-9;
      if(s.prevD!==null && t>p.delay && (Math.abs(D)<EPS || Math.sign(D)!==Math.sign(s.prevD))){
        const quad=(p.law1||'a')==='a'&&(p.law2||'a')==='a';
        let tm=quad?meetTime(p):NaN;
        if(!isFinite(tm)||tm<t-dt-1e-6||tm>t+1e-6){
          // закон не квадратичный (или корень вне шага) — делим шаг пополам по разности координат
          const b1=bodyKin(p,0), b2=bodyKin(p,1), d=τ=>bodyAt(b1,τ).x-bodyAt(b2,τ).x;
          let lo=t-dt, hi=t; const s0=Math.sign(d(lo));
          for(let k=0;k<60;k++){ const m=(lo+hi)/2; if(Math.sign(d(m))===s0) lo=m; else hi=m; }
          tm=hi;
        }
        this.setT(s,p,tm,n);
        const x=s.b[0].x;
        s.event={t:tm,type:'meet',x};
        s.__stop=`Встреча тел: t = ${tm.toFixed(3)} с, координата ${x.toFixed(2)} м`;
        return;
      }
      s.prevD=D;
    }
  },
  setT(s,p,t,n,dt){
    for(let i=0;i<2;i++){
      const b=s.b[i];
      if(b.landed){ b.v=0; b.acc=0; continue; }
      const r=bodyAt(b,t);
      if(i<n && r.started && dt) b.path += Math.abs(r.v)*dt;   // пройденный путь
      b.x=r.x; b.v=r.v; b.acc=r.started?r.acc:0; b.learner=r.learner; b.started=r.started;
    }
    // лента: положение каждые tapeDt секунд (точно на метках времени)
    const Δ=Math.max(0.05,+p.tapeDt||0.5);
    while(s.traceMark<=t+1e-9){ const tk=s.traceMark;
      for(let i=0;i<n;i++){ const b=s.b[i]; if(tk<b.t0-1e-9) continue;
        const r=b.landed?{x:b.x}:bodyAt(b,tk); s.ribbon[i].push(r.x); if(s.ribbon[i].length>400) s.ribbon[i].shift(); }
      s.traceMark=+(tk+Δ).toFixed(6); }
    s.t=t;
    NB.rec(s,[t,s.b[0].x,s.b[0].v,s.b[1].x,s.b[1].v],0.04,250);
  },
  anchors(s,p){
    const n=(p.bodies==='2')?2:1, out=[{x:0,y:0}];
    const P=(x)=>p.axis==='y'?{x:0,y:x}:{x,y:0};
    for(let i=0;i<n;i++){ out.push(P(s.b[i].x)); out.push(P(s.b[i].x0)); }
    if(s.event&&s.event.type==='meet') out.push(P(s.event.x));
    return out;
  },
  readouts(s,p){
    const n=(p.bodies==='2')?2:1, r=[['t',s.t,'с']];
    for(let i=0;i<n;i++){
      const b=s.b[i], tag=n===2?` ${i+1}`:'';
      r.push([`x${tag}`,b.x,'м'],[`v${tag}`,b.v,'м/с'],[`a${tag}`,b.started?b.acc:0,'м/с²'],
             [`путь${tag}`,b.path,'м'],[`перемещение${tag}`,b.x-b.x0,'м']);
      if(b.law==='stages'&&b.started&&!b.landed) r.push([`участок${tag}`,STAGES1[Math.max(0,b.learner)],'']);
    }
    return r;
  },
  graphs:[
    {label:'x(t) — координата', unit:'м',
     get:(s,p)=>[s.b[0].x, p.bodies==='2'?s.b[1].x:null]},
    {label:'v(t) — скорость (наклон x(t))', unit:'м/с', slope_:0,
     get:(s,p)=>[s.b[0].v, p.bodies==='2'?s.b[1].v:null]},
    {label:'a(t) — ускорение (наклон v(t))', unit:'м/с²', slope_:1,
     get:(s,p)=>[s.b[0].started?s.b[0].acc:0, p.bodies==='2'?(s.b[1].started?s.b[1].acc:0):null]}
  ],
  presets:[
    {name:'Свободное падение с высоты 20 м',
     values:{bodies:'1',axis:'y',law1:'a',x01:20,v01:0,a1:-9.8,ground:true,gx:0,rest:0,stopGround:true,tStop:0}},
    {name:'Два мяча вверх с интервалом 1 с',
     values:{bodies:'2',axis:'y',law1:'a',law2:'a',x01:0,v01:20,a1:-9.8,x02:0,v02:20,a2:-9.8,delay:1,
             stopMeet:true,ground:false,tStop:0}},
    {name:'Торможение: v₀ = 20 м/с, a = −4 м/с²',
     values:{bodies:'1',axis:'x',law1:'a',x01:0,v01:20,a1:-4,ground:false,tStop:0,stopMeet:false}},
    {name:'Мяч прыгает: e = 0,7',
     values:{bodies:'1',axis:'y',law1:'a',x01:10,v01:0,a1:-9.8,ground:true,gx:0,rest:0.7,stopGround:false,tStop:12}},
    {name:'Поездка: разгон 4 с, 6 с равномерно, торможение',
     values:{bodies:'1',axis:'x',law1:'stages',x01:0,v01:0,T11:4,A11:3,T12:6,T13:4,A13:-3,ground:false,tStop:14,stopMeet:false}},
    {name:'Догонялки: автобус равномерно, машина разгоняется с места',
     values:{bodies:'2',axis:'x',law1:'a',x01:40,v01:12,a1:0,law2:'stages',x02:0,v02:0,T21:8,A21:3,T22:30,T23:0,A23:0,delay:0,stopMeet:true,ground:false,tStop:0}},
    {name:'Рывок: ускорение нарастает от нуля',
     values:{bodies:'1',axis:'x',law1:'jerk',x01:0,v01:0,a1:0,j1:1.5,ground:false,tStop:8,stopMeet:false}},
    {name:'Торможение, при котором ускорение равно α√v',
     values:{bodies:'1',axis:'x',law1:'drag',x01:0,v01:25,a1:0,al1:0.5,k1:0.5,ground:false,tStop:0,stopMeet:false}},
    {name:'Падение с сопротивлением воздуха ∝ v²',
     values:{bodies:'2',axis:'y',law1:'drag',x01:150,v01:0,a1:-9.8,al1:0.05,k1:2,law2:'a',x02:150,v02:0,a2:-9.8,delay:0,ground:true,gx:0,rest:0,stopGround:false,stopMeet:false,tStop:8}},
    {name:'Встречные: разгон против торможения',
     values:{bodies:'2',axis:'x',law1:'stages',x01:0,v01:0,T11:5,A11:2,T12:20,T13:0,A13:0,law2:'a',x02:150,v02:-18,a2:1.5,delay:0,stopMeet:true,ground:false,tStop:0}}
  ],
  /* вписываем весь «прогон»: считаем координаты обоих тел до события/до 12 с */
  /* сколько секунд длится «прогон»: до события или 12 с */
  horizon(p){
    const n=(p.bodies==='2')?2:1, bodies=[bodyKin(p,0),bodyKin(p,1)];
    let T = p.tStop>0 ? p.tStop : 12;
    const quad=(p.law1||'a')==='a'&&(p.law2||'a')==='a';
    if(n===2 && p.stopMeet){ const tm=quad?meetTime(p):firstRoot(τ=>bodyAt(bodies[0],τ).x-bodyAt(bodies[1],τ).x,60,0.05);
      if(isFinite(tm)&&tm>0) T=Math.min(T,tm*1.15); }
    if(p.ground){ for(let i=0;i<n;i++){ const tg=groundTau(bodies[i],p.gx);
      if(isFinite(tg)&&tg>0) T=Math.min(T,bodies[i].t0+tg*1.1); } }
    return clamp(T,0.5,60);
  },
  /* Поле тетради: x(t) и v(t) — синим что было, красным пунктиром точное
     решение закона движения (без плоскости — до первого касания) */
  margin(s,p){
    const n=(p.bodies==='2')?2:1, T=Math.max(this.horizon(p),s.t), F=NB.fmt;
    const th=(i,key)=>{ const b=bodyKin(p,i), tg=p.ground?groundTau(b,p.gx):NaN, tEnd=isFinite(tg)?b.t0+tg:Infinity;
      return t=>(t<b.t0-1e-9||t>tEnd)?NaN:bodyAt(b,t)[key]; };
    const ser=(j,key)=>{ const r=[{pts:NB.col(s,j),kind:'live'},{f:th(0,key),kind:'theory'}];
      if(n===2) r.push({pts:NB.col(s,j+2),kind:'live',color:css('--second')},{f:th(1,key),kind:'theory'}); return r; };
    const b=s.b[0], law=p.law1||'a', t=s.t, lines=[];
    if(law==='a'&&!(p.ground&&p.rest>0)){
      const sg=x=>x<0?' − ':' + ';
      lines.push({t:`x = x₀ + v₀t + at²/2`,c:'ink'});
      lines.push({t:`= ${F(+p.x01)}${sg(p.v01)}${F(Math.abs(p.v01))}·${F(t)}${sg(p.a1)}${F(Math.abs(p.a1))}·${F(t)}²/2 = ${F(b.x)} м`,c:'live'});
      lines.push({t:`v = v₀ + at = ${F(b.v)} м/с`,c:'live'});
    } else {
      lines.push({t:`x = ${F(b.x)} м,  v = ${F(b.v)} м/с`,c:'live'});
      lines.push({t:`a = ${F(b.started?b.acc:0)} м/с²,  путь ${F(b.path)} м`,c:'ink'});
    }
    if(n===2) lines.push({t:`зазор x₂ − x₁ = ${F(s.b[1].x-b.x)} м`,c:'ink'});
    return { lines, plots:[
      {title:'x(t), м: линия — прошло, пунктир — закон',xl:'t, с',yl:'x, м',x0:0,x1:T,series:ser(1,'x'),dot:[t,b.x]},
      {title:'v(t), м/с — наклон x(t)',xl:'t, с',yl:'v, м/с',x0:0,x1:T,series:ser(2,'v'),dot:[t,b.v]} ]};
  },
  fit(p,vp){
    const n=(p.bodies==='2')?2:1;
    const bodies=[bodyKin(p,0),bodyKin(p,1)];
    let T = p.tStop>0 ? p.tStop : 12;
    const quad=(p.law1||'a')==='a'&&(p.law2||'a')==='a';
    if(n===2 && p.stopMeet){ const tm=quad?meetTime(p):firstRoot(τ=>bodyAt(bodies[0],τ).x-bodyAt(bodies[1],τ).x,60,0.05);
      if(isFinite(tm)&&tm>0) T=Math.min(T,tm*1.15); }
    if(p.ground){ for(let i=0;i<n;i++){ const tg=groundTau(bodies[i],p.gx);
      if(isFinite(tg)&&tg>0) T=Math.min(T,bodies[i].t0+tg*1.1); } }
    T=clamp(T,0.5,60);
    let lo=Infinity, hi=-Infinity;
    for(let i=0;i<n;i++){
      for(let k=0;k<=80;k++){
        const x=bodyAt(bodies[i],T*k/80).x;
        if(p.ground&&x<p.gx) continue;
        lo=Math.min(lo,x); hi=Math.max(hi,x);
      }
    }
    if(p.ground){ lo=Math.min(lo,p.gx); hi=Math.max(hi,p.gx); }
    if(!isFinite(lo)){ lo=-10; hi=10; }
    let span=Math.max(hi-lo,2)*1.3, c=(lo+hi)/2;
    const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320;
    const px=(p.axis==='y'?H:W)-60;
    const scale=clamp(px/(span*PX_PER_M),0.002,30);
    return p.axis==='y' ? {x:0,y:c,scale} : {x:c,y:0,scale};
  },
  /* масштаб стрелок: столько пикселей на 1 м/с и на 1 м/с² */
  STR:{v:3, a:9},
  /* дорожка тела i: смещение от оси в пикселях, поперёк оси */
  trackOf(p,i){ return (p.bodies==='2')?(i?-22:22):0; },
  draw(ctx,s,v,p){
    const vert=p.axis==='y', n=(p.bodies==='2')?2:1;
    const ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), meas=v.c('--measure'), dang=v.c('--danger');
    const pk=1/ppm();                                     // метров на пиксель
    // точка на оси x со сдвигом поперёк оси на d пикселей
    const P=(x,d)=>vert?[d*pk,x]:[x,d*pk];
    const L=1e4;
    // ось движения
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.5);
    ctx.beginPath();
    if(vert){ ctx.moveTo(0,-L); ctx.lineTo(0,L); } else { ctx.moveTo(-L,0); ctx.lineTo(L,0); }
    ctx.stroke();
    v.label(ctx,vert?'x, м (вверх)':'x, м',...P(0,0),vert?8:-16,vert?-14:16,ink3);

    // плоскость (опора)
    if(p.ground){
      const G=p.gx, w=40*pk;
      ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.5);
      ctx.beginPath();
      if(vert){ ctx.moveTo(-w,G); ctx.lineTo(w,G); } else { ctx.moveTo(G,-w); ctx.lineTo(G,w); }
      ctx.stroke();
      v.label(ctx,'плоскость',...(vert?[w,G]:[G,w]),vert?-64:6,vert?14:-6,ink3);
    }

    const cols=[v.c('--accent'),v.c('--second')];
    for(let i=0;i<n;i++){
      const b=s.b[i], d=this.trackOf(p,i), c=cols[i];
      // дорожка тела
      if(n===2){ ctx.strokeStyle=c; ctx.globalAlpha=.18; ctx.lineWidth=v.lw(1);
        ctx.beginPath(); ctx.moveTo(...P(-L,d)); ctx.lineTo(...P(L,d)); ctx.stroke(); ctx.globalAlpha=1; }
      // лента: где тело было через равные промежутки — густо, значит медленно
      if(p.tape){ ctx.fillStyle=c;
        s.ribbon[i].forEach((x,k,m)=>{ ctx.globalAlpha=0.25+0.55*(k+1)/m.length; const [qx,qy]=P(x,d);
          ctx.beginPath(); ctx.arc(qx,qy,v.lw(2.2),0,7); ctx.fill(); });
        ctx.globalAlpha=1; }
      // начальная точка
      const [sx,sy]=P(b.x0,d);
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2);
      ctx.beginPath(); ctx.moveTo(...P(b.x0,d-9)); ctx.lineTo(...P(b.x0,d+9)); ctx.stroke();
      // перемещение (от x0 до x)
      ctx.strokeStyle=c; ctx.globalAlpha=.3; ctx.lineWidth=v.lw(4);
      ctx.beginPath(); ctx.moveTo(sx,sy); ctx.lineTo(...P(b.x,d)); ctx.stroke(); ctx.globalAlpha=1;
      // тело
      const [cx,cy]=P(b.x,d);
      ctx.fillStyle=c; ctx.beginPath(); ctx.arc(cx,cy,v.lw(7),0,7); ctx.fill();
      // стрелки: скорость (над телом) и ускорение (под ним)
      if(p.arrows&&b.started&&!b.landed){
        const axis2=(x,dd)=>P(x,dd);
        if(Math.abs(b.v)>0.02){ const e=axis2(b.x+b.v*this.STR.v*pk,d); v.arrow(ctx,cx,cy,e[0],e[1],meas); }
        if(Math.abs(b.acc)>0.02){ const [ax,ay]=axis2(b.x,d+(i?-12:12)), e=axis2(b.x+b.acc*this.STR.a*pk,d+(i?-12:12));
          ctx.globalAlpha=.85; v.arrow(ctx,ax,ay,e[0],e[1],dang); ctx.globalAlpha=1; }
      }
      v.label(ctx,n===2?`тело ${i+1}`:'тело',cx,cy,10,i?14:-14,c);
      if(!b.started&&b.t0>s.t+1e-9) v.label(ctx,`старт через ${(b.t0-s.t).toFixed(1)} с`,cx,cy,10,i?28:-28,ink3);
      else if(b.law==='stages'&&!b.landed) v.label(ctx,STAGES1[Math.max(0,b.learner)],cx,cy,10,i?28:-28,ink3);
    }
    // точка встречи
    if(s.event&&s.event.type==='meet'){
      const [ex,ey]=P(s.event.x,0);
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.6);
      ctx.beginPath(); ctx.arc(ex,ey,v.lw(14),0,7); ctx.stroke();
      v.label(ctx,`встреча: t=${s.event.t.toFixed(2)} с, x=${s.event.x.toFixed(2)} м`,ex,ey,16,-18,meas);
    }
  },
  /* ---- инструменты модели: тело берут прямо на сцене ----
     «Положение» — выделить тело и вести его вдоль оси (или стрелками клавиатуры),
     «Скорость» и «Ускорение» — тянуть стрелку от тела: её длина и есть величина. */
  tools(p){ const S1=this;
    const axis2=p=>p.axis==='y';
    const onAxis=(t)=>axis2(t.p)?t.wy:t.wx;                       // координата указателя вдоль оси
    const bodyScreen=(t,i)=>{ const b=t.s.b[i], d=S1.trackOf(t.p,i);
      return t.toScreen(...(axis2(t.p)?[d/t.ppm,b.x]:[b.x,d/t.ppm])); };
    const startScreen=(t,i)=>{ const d=S1.trackOf(t.p,i), x=t.p[i?'x02':'x01'];
      return t.toScreen(...(axis2(t.p)?[d/t.ppm,x]:[x,d/t.ppm])); };
    const closest=(t)=>{ const n=t.p.bodies==='2'?2:1; let ray=-1, min=26;
      for(let i=0;i<n;i++) for(const q of [bodyScreen(t,i),startScreen(t,i)]){ const d=Math.hypot(q[0]-t.px,q[1]-t.py); if(d<min){ min=d; ray=i; } }
      return ray; };
    const keyA=(p,i)=>{ const k=i+1, law=p['law'+k]||'a'; return law==='stages'?'A'+k+'1':(i?'a2':'a1'); };
    const ring=(o,t,i,colOf,thick)=>{ const [x,y]=bodyScreen(t,i); const [wx,wy]=toWorld(x,y);
      o.strokeStyle=colOf; o.lineWidth=VIEW.lw(thick); o.beginPath(); o.arc(wx,wy,VIEW.lw(13),0,7); o.stroke(); };
    const arrowTool=(t,i,clOf,scl,dd)=>({
      down(t2){ const i=closest(t2); if(i<0) return false; t2.choice.i=i; t2.choice.clOf=clOf(t2.p,i); return true; },
      move(t2){ const i=t2.choice.i, b=t2.s.b[i], [ex,ey]=bodyScreen(t2,i), offsetBy=axis2(t2.p)?(ey-t2.py):(t2.px-ex);
        t2.set(t2.choice.clOf, offsetBy/scl); },
      key(k,t2){ const i=t2.choice.i; if(i==null) return false; const key_=clOf(t2.p,i), step_=t2.shift?5:0.5, sign={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[k];
        if(!sign) return false; t2.set(key_,(+t2.p[key_]||0)+sign*step_); return true; } });
    const spd=arrowTool(null,0,(p,i)=>i?'v02':'v01',this.STR.v);
    const acc=arrowTool(null,0,keyA,this.STR.a);
    const drawing=(t,o,whichOne)=>{ const n=t.p.bodies==='2'?2:1, under=t.px!=null?closest(t):-1;
      for(let i=0;i<n;i++){ if(i===t.choice.i) ring(o,t,i,css('--accent'),2); else if(i===under) ring(o,t,i,css('--ink-3'),1.2); }
      const i=t.choice.i; if(i==null||i>=n) return;
      const [x,y]=bodyScreen(t,i), [wx,wy]=toWorld(x,y);
      const caption_=whichOne==='x'?`x₀ = ${t.p[i?'x02':'x01']} м`:whichOne==='v'?`v₀ = ${t.p[i?'v02':'v01']} м/с`:`a = ${t.p[keyA(t.p,i)]} м/с²`;
      VIEW.label(o,caption_,wx,wy,16,i?30:-30,css('--accent')); };
    return [
      {id:'pos', name:'Положение тела', cursor:'ew-resize',
       icon:'<circle cx="12" cy="12" r="3.2"/><path d="M3 12h4.5M16.5 12H21M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>',
       hint:'щёлкните тело и ведите вдоль оси; стрелки клавиатуры сдвигают выделенное (с Shift — крупнее)',
       down(t){ const i=closest(t); if(i<0){ t.choice.i=null; return false; } t.choice.i=i; return true; },
       move(t){ const i=t.choice.i; t.set(i?'x02':'x01',onAxis(t)); },
       key(k,t){ const i=t.choice.i; if(i==null) return false; const clOf=i?'x02':'x01', step_=t.shift?5:0.5;
         const sign=axis2(t.p)?{ArrowUp:1,ArrowDown:-1}[k]:{ArrowRight:1,ArrowLeft:-1}[k]; if(!sign) return false;
         t.set(clOf,(+t.p[clOf]||0)+sign*step_); return true; },
       overlay(o,t){ drawing(t,o,'x'); }},
      Object.assign({id:'vel', name:'Скорость стрелкой', cursor:'crosshair',
       icon:'<circle cx="5" cy="12" r="2.4"/><path d="M8 12h12M16.5 8.5 20 12l-3.5 3.5"/>',
       hint:'потяните от тела: длина стрелки — начальная скорость; влево — отрицательная',
       overlay(o,t){ drawing(t,o,'v'); }},spd),
      Object.assign({id:'acc', name:'Ускорение стрелкой', cursor:'crosshair',
       icon:'<circle cx="5" cy="12" r="2.4"/><path d="M8 12h12M16.5 8.5 20 12l-3.5 3.5M12 9v6M15 9v6"/>',
       hint:'потяните от тела: длина стрелки — ускорение (при участках — ускорение разгона)',
       overlay(o,t){ drawing(t,o,'a'); }},acc)
    ];
  }
},

/* ---------------- ДВУМЕРНОЕ ДВИЖЕНИЕ: движение снаряда ---------------- */
proj2d:{
  title:'Баллистика: движение снаряда',
  params:[
    {key:'bodies',label:'Система',type:'select',default:'1',
     options:[{v:'1',t:'Одно тело'},{v:'2',t:'Два тела'},{v:'3',t:'Три тела'}]},

    {type:'group',label:'Тело 1'},
    {key:'x01',label:'Начальная координата x₀',unit:'м',  min:-20000,max:20000,step:0.5,default:0},
    {key:'y01',label:'Начальная высота y₀',    unit:'м',  min:0,    max:1000,step:0.5,default:0},
    {key:'v01',label:'Начальная скорость v₀',  unit:'м/с',min:0,    max:400, step:0.5,default:25},
    {key:'a01',label:'Угол броска θ',          unit:'°',  min:0,    max:360, step:1,  default:45},

    {type:'group',label:'Тело 2',showIf:p=>p.bodies!=='1'},
    {key:'x02',  label:'Начальная координата x₀',unit:'м',  min:-20000,max:20000,step:0.5,default:40},
    {key:'y02',  label:'Начальная высота y₀',    unit:'м',  min:0,    max:1000,step:0.5,default:25},
    {key:'v02',  label:'Начальная скорость v₀',  unit:'м/с',min:0,    max:400, step:0.5,default:0},
    {key:'a02',  label:'Угол броска θ',          unit:'°',  min:0,    max:360, step:1,  default:0},
    {key:'delay',label:'Задержка старта Δt',     unit:'с',  min:0,    max:60,  step:0.1,default:0},

    {type:'group',label:'Тело 3',showIf:p=>p.bodies==='3'},
    {key:'x03',   label:'Начальная координата x₀',unit:'м',  min:-20000,max:20000,step:0.5,default:0},
    {key:'y03',   label:'Начальная высота y₀',    unit:'м',  min:0,    max:1000,step:0.5,default:0},
    {key:'v03',   label:'Начальная скорость v₀',  unit:'м/с',min:0,    max:400, step:0.5,default:25},
    {key:'a03',   label:'Угол броска θ',          unit:'°',  min:0,    max:360, step:1,  default:60},
    {key:'delay3',label:'Задержка старта Δt',     unit:'с',  min:0,    max:60,  step:0.1,default:0},

    /* Третья ось. Бросок — плоское движение, пока ничто не толкает
       тело вбок. Азимут поворачивает плоскость броска, боковой ветер даёт
       ускорение вдоль z — и видно, что три проекции движутся независимо:
       x и z равномерно (или равноускоренно под ветром), y — как всегда. */
    {type:'group',label:'Третья ось z'},
    {key:'d3',  label:'Показать в пространстве (оси x, y, z)',type:'check',default:false},
    {key:'az1', label:'Азимут броска φ (от оси x к оси z)',unit:'°',min:-90,max:90,step:1,default:30,showIf:p=>!!p.d3},
    {key:'az2', label:'Азимут тела 2',unit:'°',min:-90,max:90,step:1,default:0,showIf:p=>!!p.d3&&p.bodies!=='1'},
    {key:'az3', label:'Азимут тела 3',unit:'°',min:-90,max:90,step:1,default:-30,showIf:p=>!!p.d3&&p.bodies==='3'},
    {key:'wind',label:'Боковой ветер: ускорение вдоль z',unit:'м/с²',min:-10,max:10,step:0.1,default:0,showIf:p=>!!p.d3},

    {type:'group',label:'Общее'},
    {key:'ay',  label:'Ускорение вдоль оси y (равно −g)',unit:'м/с²',min:-50,max:50,step:0.1,default:-9.8},
    {key:'comp',  label:'Проекции скорости vx и vy',type:'check',default:true},
    {key:'guides',label:'Высшая точка и дальность (тело 1)',type:'check',default:true},
    {key:'tape2', label:'Положения через равные промежутки времени',type:'check',default:false},
    {key:'trail', label:'Траектории',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'tStop',   label:'Остановить в момент t (0 — не останавливать)',unit:'с',min:0,max:600,step:0.1,default:0},
    {key:'stopLand',label:'Останавливать при падении на землю',type:'check',default:true},
    {key:'stopHit', label:'Останавливать при встрече любых двух тел (попадание)',type:'check',default:true},
    {key:'stopTop', label:'Останавливать в высшей точке тела 1',type:'check',default:false},
    {key:'stopPerp',label:'Останавливать, когда скорости тел 1 и 2 перпендикулярны',type:'check',default:false,showIf:p=>p.bodies!=='1'},
    {key:'hitR',    label:'Радиус попадания',unit:'м',min:0.1,max:20,step:0.1,default:0.6}
  ],

  presets:[
    {name:'Классический бросок: v₀ = 25, θ = 45°',
     values:{bodies:'1',x01:0,y01:0,v01:25,a01:45,ay:-9.8,stopLand:true,tStop:0}},
    {name:'Два угла — одна дальность (30° и 60°)',
     values:{bodies:'2',x01:0,y01:0,v01:25,a01:30,x02:0,y02:0,v02:25,a02:60,delay:0,
             ay:-9.8,stopLand:false,stopHit:false,tStop:0}},
    {name:'«Попади в обезьяну» (цель 40 м, 25 м)',
     values:{bodies:'2',x01:0,y01:0,v01:35,a01:32,x02:40,y02:25,v02:0,a02:0,delay:0,
             ay:-9.8,stopHit:true,hitR:0.6,stopLand:true,tStop:0}},
    {name:'Три угла при одной скорости: 30°, 45° и 60°',
     values:{bodies:'3',x01:0,y01:0,v01:25,a01:30,x02:0,y02:0,v02:25,a02:45,delay:0,x03:0,y03:0,v03:25,a03:60,delay3:0,
             ay:-9.8,stopLand:false,stopHit:false,tStop:0,tape2:true,comp:false}},
    {name:'Три тела: бросок, падение и горизонтальный полёт',
     values:{bodies:'3',x01:0,y01:0,v01:30,a01:50,x02:30,y02:40,v02:0,a02:0,delay:0,x03:0,y03:40,v03:12,a03:0,delay3:0,
             ay:-9.8,stopLand:false,stopHit:true,hitR:0.8,tStop:0,tape2:true,comp:false}},
    {name:'Горизонтальный бросок с высоты 45 м',
     values:{bodies:'1',x01:0,y01:45,v01:15,a01:0,ay:-9.8,stopLand:true,tStop:0}},
    {name:'Без тяготения: ускорение по y = 0',
     values:{bodies:'1',x01:0,y01:0,v01:25,a01:45,ay:0,stopLand:false,tStop:8}},
    {name:'В пространстве: бросок под азимутом 30°',
     values:{bodies:'1',x01:0,y01:0,v01:25,a01:45,d3:true,az1:30,wind:0,ay:-9.8,stopLand:true,tStop:0}},
    {name:'В пространстве: боковой ветер сносит мяч',
     values:{bodies:'1',x01:0,y01:0,v01:25,a01:45,d3:true,az1:0,wind:3,ay:-9.8,stopLand:true,tStop:0}}
  ],
  /* параметры тела i (0/1) */
  /* число тел и параметры тела i (0, 1, 2) */
  n(p){ return Math.max(1,Math.min(3,+p.bodies||1)); },
  bodyP(p,i){ const az=p.d3?([p.az1,p.az2,p.az3][i])||0:0;
    if(i===2) return {x0:p.x03,y0:p.y03,v0:p.v03,ang:p.a03,t0:p.delay3||0,az};
    return i? {x0:p.x02,y0:p.y02,v0:p.v02,ang:p.a02,t0:p.delay,az}
            : {x0:p.x01,y0:p.y01,v0:p.v01,ang:p.a01,t0:0,az}; },
  /* ключи параметров тела i — для инструментов */
  keysOf(i){ return [['x01','y01','v01','a01'],['x02','y02','v02','a02'],['x03','y03','v03','a03']][i]; },
  rotate3d(p){ return !!p.d3; },
  rot0:{yaw:-0.75,pitch:0.4},
  /* точное положение тела i в момент t (с посадкой на землю y = 0) */
  posOf(p,i,t){
    const b=this.bodyP(p,i), tau=t-b.t0, a=p.ay, aw=p.d3?(p.wind||0):0;
    /* горизонтальная скорость v₀cosθ раскладывается по азимуту на x и z;
       без третьей оси азимут равен нулю и всё как в плоском броске */
    const th=b.ang*Math.PI/180, f=b.az*Math.PI/180, vh=b.v0*Math.cos(th);
    const vx=vh*Math.cos(f), vz0=vh*Math.sin(f), vy0=b.v0*Math.sin(th);
    const tf=fallTime(b.y0,vy0,a);                       // время до земли (может быть ∞)
    if(tau<=0) return {x:b.x0,y:b.y0,z:0,vx:0,vy:0,vz:0,started:false,landed:false,tf,tLand:b.t0+tf};
    const tt=Math.min(tau,tf);
    const landed=tau>=tf;
    return {x:b.x0+vx*tt, y:Math.max(0,b.y0+vy0*tt+0.5*a*tt*tt), z:vz0*tt+0.5*aw*tt*tt,
            vx:landed?0:vx, vy:landed?0:(vy0+a*tt), vz:landed?0:(vz0+aw*tt),
            started:true, landed, tf, tLand:b.t0+tf};
  },
  /* касательное и нормальное ускорение, радиус кривизны траектории тела i:
     aτ = (a·v)/v, aₙ = |a × v|/v, R = v²/aₙ */
  curvature(p,i,t){ const r=this.posOf(p,i,t), a=[0,p.ay,p.d3?(p.wind||0):0], v=[r.vx,r.vy,r.vz], vm=Math.hypot(v[0],v[1],v[2]);
    if(!r.started||r.landed||vm<1e-9) return {at:0,an:0,R:Infinity};
    const at=(a[0]*v[0]+a[1]*v[1]+a[2]*v[2])/vm, am=Math.hypot(a[0],a[1],a[2]), an=Math.sqrt(Math.max(0,am*am-at*at));
    return {at,an,R:an>1e-12?vm*vm/an:Infinity}; },
  dist(p,t,i,j){ i=i||0; j=j==null?1:j; const A=this.posOf(p,i,t), B=this.posOf(p,j,t); return Math.hypot(A.x-B.x,A.y-B.y,A.z-B.z); },
  pairs(p){ const n=this.n(p); return n===3?[[0,1],[0,2],[1,2]]:n===2?[[0,1]]:[]; },

  init(p){
    const R=[0,1,2].map(i=>this.posOf(p,i,0));
    return {t:0, trails:R.map(r=>[[r.x,r.y,0]]), hmax:R.map(r=>r.y),
            landed:[false,false,false], event:null, __stop:null, ribbon:[[],[],[]], traceMark:0, tr:[[0,R[0].x,R[0].y,R[0].vx,R[0].vy]]};
  },
  put(s,p,t,n){
    s.t=t;
    for(let i=0;i<n;i++){
      const r=this.posOf(p,i,t);
      if(r.y>s.hmax[i]) s.hmax[i]=r.y;
      const tr=s.trails[i], l=tr[tr.length-1];
      if(r.started && (!l || Math.hypot(r.x-l[0],r.y-l[1],r.z-(l[2]||0))>0.02)) tr.push([r.x,r.y,r.z]);
      if(tr.length>6000) tr.shift();
    }
    // положения через равные промежутки (по 0,5 с) — видно, что по x шаги равные
    while(s.traceMark<=t+1e-9){ const tk=s.traceMark;
      for(let i=0;i<n;i++){ const b=this.bodyP(p,i); if(tk<b.t0-1e-9) continue; const r=this.posOf(p,i,tk); s.ribbon[i].push([r.x,r.y,r.z]); if(s.ribbon[i].length>300) s.ribbon[i].shift(); }
      s.traceMark=+(tk+0.5).toFixed(6); }
    const r0=this.posOf(p,0,t); NB.rec(s,[t,r0.x,r0.y,r0.vx,r0.vy],0.04,250);
  },
  /* Поле тетради: проекции движутся независимо — vx постоянна, vy убывает
     прямой с наклоном a_y; y(t) — парабола. Линия — прошло, пунктир — закон. */
  margin(s,p){
    const F=NB.fmt, b=this.bodyP(p,0), th=b.ang*Math.PI/180, f=b.az*Math.PI/180, g=-p.ay;
    const vx=b.v0*Math.cos(th)*Math.cos(f), vy0=b.v0*Math.sin(th), r=this.posOf(p,0,s.t), tf=fallTime(b.y0,vy0,p.ay);
    const T=Math.max(s.t,isFinite(tf)?tf:(p.tStop>0?p.tStop:6));
    const law=key=>t=>{ if(t<b.t0||t>b.t0+tf+1e-9) return NaN; const q=this.posOf(p,0,Math.min(t,b.t0+tf-1e-9)); return q[key]; };
    const t=Math.max(0,s.t-b.t0), lines=[
      {t:`x = x₀ + v₀cosθ·t = ${F(b.x0)} + ${F(vx)}·${F(t)} = ${F(r.x)} м`,c:'live'},
      {t:`y = y₀ + v₀sinθ·t − gt²/2 = ${F(r.y)} м`,c:'live'},
      {t:`vx = ${F(r.vx)} м/с,  vy = ${F(r.vy)} м/с`,c:'ink'} ];
    if(g>0&&isFinite(tf)){ const H=b.y0+Math.max(0,vy0)**2/(2*g);
      lines.push({t:`полёт ${F(tf)} с,  H = ${F(H)} м,  L = ${F(vx*tf)} м`,c:'theory'}); }
    const S=j=>NB.col(s,j);
    return { lines, plots:[
      {title:'проекции скорости vx(t) и vy(t), м/с',xl:'t, с',x0:0,x1:T,dot:[s.t,r.vy],
       series:[{pts:S(3),kind:'live'},{pts:S(4),kind:'live'},{f:law('vx'),kind:'theory'},{f:law('vy'),kind:'theory'}]},
      {title:'высота y(t), м — парабола',xl:'t, с',x0:0,x1:T,y0:0,dot:[s.t,r.y],
       series:[{pts:S(2),kind:'live'},{f:law('y'),kind:'theory'}]} ]};
  },
  step(s,dt,p){
    if(s.event) return;
    const n=this.n(p), t=s.t+dt;

    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ this.put(s,p,p.tStop,n);
      s.event={t:p.tStop,type:'time'}; s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }

    // встреча (попадание) любых двух тел: |rᵢ − rⱼ| ≤ радиуса попадания
    if(n>=2 && p.stopHit){
      let better=null;
      for(const [i,j] of this.pairs(p)){
        const d0=this.dist(p,s.t,i,j), d1=this.dist(p,t,i,j);
        if(d1<=p.hitR && d0>p.hitR){
          let lo=s.t, hi=t;
          for(let k=0;k<50;k++){ const m=(lo+hi)/2; if(this.dist(p,m,i,j)<=p.hitR) hi=m; else lo=m; }
          if(!better||hi<better.t) better={t:hi,i,j};
        }
      }
      if(better){
        this.put(s,p,better.t,n);
        const A=this.posOf(p,better.i,better.t);
        s.event={t:better.t,type:'hit',x:A.x,y:A.y,i:better.i,j:better.j};
        s.__stop=`Встреча тел ${better.i+1} и ${better.j+1}: t = ${better.t.toFixed(3)} с, точка (${A.x.toFixed(2)}; ${A.y.toFixed(2)}) м`;
        return;
      }
    }

    // высшая точка тела 1: vy меняет знак с плюса на минус
    if(p.stopTop){ const a=this.posOf(p,0,s.t), b=this.posOf(p,0,t);
      if(a.started&&b.started&&!b.landed&&a.vy>0&&b.vy<=0){ let lo=s.t, hi=t;
        for(let k=0;k<50;k++){ const m=(lo+hi)/2; if(this.posOf(p,0,m).vy>0) lo=m; else hi=m; }
        this.put(s,p,hi,n); const r=this.posOf(p,0,hi); s.event={t:hi,type:'top',x:r.x,y:r.y};
        s.__stop=`Тело 1 в высшей точке: t = ${hi.toFixed(3)} с, H = ${r.y.toFixed(2)} м, радиус кривизны ${this.curvature(p,0,hi).R.toFixed(2)} м`; return; } }
    // скорости тел 1 и 2 становятся перпендикулярными: скалярное произведение меняет знак
    if(n>=2&&p.stopPerp){ const pr=τ=>{ const A=this.posOf(p,0,τ), B=this.posOf(p,1,τ); return (A.started&&B.started&&!A.landed&&!B.landed)?A.vx*B.vx+A.vy*B.vy+A.vz*B.vz:NaN; };
      const f0=pr(s.t), f1=pr(t);
      if(isFinite(f0)&&isFinite(f1)&&f0!==0&&Math.sign(f0)!==Math.sign(f1)){ let lo=s.t, hi=t;
        for(let k=0;k<50;k++){ const m=(lo+hi)/2; if(Math.sign(pr(m))===Math.sign(f0)) lo=m; else hi=m; }
        this.put(s,p,hi,n); s.event={t:hi,type:'perp'};
        s.__stop=`Скорости тел 1 и 2 перпендикулярны: t = ${hi.toFixed(3)} с, расстояние ${this.dist(p,hi).toFixed(2)} м`; return; } }

    // падение на землю
    for(let i=0;i<n;i++){
      const r=this.posOf(p,i,t);
      if(r.started && r.landed && !s.landed[i]){
        s.landed[i]=true;
        if(!(r.tf>1e-9)) continue;                   // лежит на земле с самого начала (мишень) — это не падение
        const tl=r.tLand;
        this.put(s,p,Math.min(t,tl),n);
        if(p.stopLand){
          const L=this.posOf(p,i,tl);
          s.event={t:tl,type:'land',x:L.x,y:0,i};
          s.__stop=`Тело ${i+1} упало: t = ${tl.toFixed(3)} с, x = ${L.x.toFixed(2)} м`;
          return;
        }
      }
    }
    this.put(s,p,t,n);
  },

  anchors(s,p){
    const n=this.n(p), out=[{x:0,y:0}];
    for(let i=0;i<n;i++){
      const b=this.bodyP(p,i), r=this.posOf(p,i,s.t);
      const th=b.ang*Math.PI/180, vx=b.v0*Math.cos(th), vy0=b.v0*Math.sin(th);
      out.push({x:b.x0,y:b.y0},{x:r.x,y:r.y});
      if(vy0>0&&p.ay<0) out.push({x:b.x0-vx*vy0/p.ay, y:b.y0-vy0*vy0/(2*p.ay)});   // высшая точка
      out.push({x:this.posOf(p,i,r.tLand).x, y:0});                       // точка падения
    }
    if(s.event&&s.event.type==='hit') out.push({x:s.event.x,y:s.event.y});
    return out;
  },
  readouts(s,p){
    const n=this.n(p), out=[['t',s.t,'с']];
    for(let i=0;i<n;i++){
      const r=this.posOf(p,i,s.t), tag=n>=2?` ${i+1}`:'';
      const v=Math.hypot(r.vx,r.vy,r.vz);
      const ang=v>1e-6?(Math.atan2(r.vy,Math.hypot(r.vx,r.vz))*180/Math.PI+360)%360:0;
      out.push([`x${tag}`,r.x,'м'],[`y${tag}`,r.y,'м']);
      if(p.d3) out.push([`z${tag}`,r.z,'м']);
      out.push([`v${tag}`,v,'м/с'],[`vx${tag}`,r.vx,'м/с'],[`vy${tag}`,r.vy,'м/с']);
      if(p.d3) out.push([`vz${tag}`,r.vz,'м/с']);
      out.push([`угол v${tag}`,ang,'°'],
               [`H max${tag}`,s.hmax[i],'м'],
               [`t полёта${tag}`,r.tLand,
                 isFinite(r.tLand)?'с':'не приземлится: ускорение направлено вверх']);
    }
    { const K_=this.curvature(p,0,s.t), tag=n>=2?' 1':'';
      out.push([`aτ${tag} (вдоль скорости)`,K_.at,'м/с²'],[`aₙ${tag} (поперёк скорости)`,K_.an,'м/с²'],
        [`радиус кривизны${tag}`,isFinite(K_.R)?K_.R:NaN,'м']); }
    if(n===2) out.push(['расстояние',this.dist(p,s.t),'м']);
    if(n===3) for(const [i,j] of this.pairs(p)) out.push([`расстояние ${i+1}–${j+1}`,this.dist(p,s.t,i,j),'м']);
    return out;
  },
  graphs:[
    {label:'y(t) — высота', unit:'м', get(s,p){ const t=s.t;
      const S=SIMS.proj2d, n=S.n(p); return [S.posOf(p,0,t).y, n>1?S.posOf(p,1,t).y:null, n>2?S.posOf(p,2,t).y:null]; }},
    {label:'x(t) — дальность', unit:'м', get(s,p){ const t=s.t;
      const S=SIMS.proj2d, n=S.n(p); return [S.posOf(p,0,t).x, n>1?S.posOf(p,1,t).x:null, n>2?S.posOf(p,2,t).x:null]; }},
    {label:'v<sub>x</sub>(t) — горизонтальная проекция', unit:'м/с', slope_:1, get(s,p){ const t=s.t;
      const S=SIMS.proj2d, n=S.n(p); return [S.posOf(p,0,t).vx, n>1?S.posOf(p,1,t).vx:null, n>2?S.posOf(p,2,t).vx:null]; }},
    {label:'v<sub>y</sub>(t) — вертикальная проекция', unit:'м/с', slope_:0, get(s,p){ const t=s.t;
      const S=SIMS.proj2d, n=S.n(p); return [S.posOf(p,0,t).vy, n>1?S.posOf(p,1,t).vy:null, n>2?S.posOf(p,2,t).vy:null]; }}
  ],
  /* ---- инструменты модели ----
     «Старт» — взять тело за точку старта и перенести; «Бросок» — потянуть от
     точки старта: длина стрелки — скорость, направление — угол (как рогатка),
     и сразу виден пунктир будущей траектории. Стрелки клавиатуры: ←/→ — угол,
     ↑/↓ — скорость выделенного тела. */
  PIXELS:3,                                                       // пикселей стрелки на 1 м/с
  tools(p){ if(p.d3) return []; const S1=this;
    const screen_=(t,i)=>{ const b=S1.bodyP(t.p,i); return t.toScreen(b.x0,b.y0); };
    const nearest=(t2)=>{ let ray=-1, min=28; for(let i=0;i<S1.n(t2.p);i++){
      for(const q of [screen_(t2,i), (r=>t2.toScreen(r.x,r.y))(S1.posOf(t2.p,i,t2.s.t))]){ const d=Math.hypot(q[0]-t2.px,q[1]-t2.py); if(d<min){ min=d; ray=i; } } }
      return ray; };
    const rings=(o,t)=>{ const under=t.px!=null?nearest(t):-1;
      for(let i=0;i<S1.n(t.p);i++){ const b=S1.bodyP(t.p,i);
        if(i===t.choice.i||i===under){ o.strokeStyle=i===t.choice.i?css('--accent'):css('--ink-3'); o.lineWidth=VIEW.lw(i===t.choice.i?2:1.2);
          o.beginPath(); o.arc(b.x0,b.y0,VIEW.lw(12),0,7); o.stroke(); } } };
    // пунктир будущей траектории тела i по текущим параметрам
    const dashed=(o,t,i)=>{ const b=S1.bodyP(t.p,i); const tl=S1.posOf(t.p,i,0).tLand, T=isFinite(tl)?tl:8;
      o.strokeStyle=css('--accent'); o.globalAlpha=.55; o.lineWidth=VIEW.lw(1.4); o.setLineDash([VIEW.lw(5),VIEW.lw(4)]); o.beginPath();
      for(let k=0;k<=80;k++){ const r=S1.posOf(t.p,i,b.t0+T*k/80); k?o.lineTo(r.x,r.y):o.moveTo(r.x,r.y); }
      o.stroke(); o.setLineDash([]); o.globalAlpha=1; };
    return [
      {id:'start', name:'Старт тела', cursor:'move',
       icon:'<circle cx="12" cy="12" r="3.2"/><path d="M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21"/>',
       hint:'возьмите тело за точку старта и перенесите; высота не опустится ниже земли',
       down(t){ const i=nearest(t); t.choice.i=i<0?null:i; return i>=0; },
       move(t){ const k=S1.keysOf(t.choice.i); t.set(k[0],t.wx); t.set(k[1],Math.max(0,t.wy)); },
       key(k,t){ const i=t.choice.i; if(i==null) return false; const k2=S1.keysOf(i), w=t.shift?5:0.5;
         const d={ArrowLeft:[-w,0],ArrowRight:[w,0],ArrowUp:[0,w],ArrowDown:[0,-w]}[k]; if(!d) return false;
         t.set(k2[0],t.p[k2[0]]+d[0]); t.set(k2[1],Math.max(0,t.p[k2[1]]+d[1])); return true; },
       overlay(o,t){ rings(o,t); const i=t.choice.i; if(i==null||i>=S1.n(t.p)) return; const b=S1.bodyP(t.p,i);
         VIEW.label(o,`x₀ = ${b.x0} м, y₀ = ${b.y0} м`,b.x0,b.y0,14,-18,css('--accent')); }},
      {id:'aim', name:'Бросок стрелкой', cursor:'crosshair',
       icon:'<circle cx="5" cy="19" r="2.4"/><path d="M7 17 19 5M13 5h6v6"/>',
       hint:'потяните от точки старта: длина — скорость, направление — угол; ←/→ меняют угол, ↑/↓ — скорость',
       down(t){ const i=nearest(t); t.choice.i=i<0?null:i; return i>=0; },
       move(t){ const i=t.choice.i, [sx,sy]=screen_(t,i), dx=t.px-sx, dy=sy-t.py, k=S1.keysOf(i);
         t.set(k[2],Math.hypot(dx,dy)/S1.PIXELS); t.set(k[3],((Math.atan2(dy,dx)*180/Math.PI)+360)%360); },
       key(k,t){ const i=t.choice.i; if(i==null) return false; const k2=S1.keysOf(i), w=t.shift?5:1;
         if(k==='ArrowLeft'||k==='ArrowRight'){ t.set(k2[3],(t.p[k2[3]]+(k==='ArrowRight'?-w:w)+360)%360); return true; }
         if(k==='ArrowUp'||k==='ArrowDown'){ t.set(k2[2],Math.max(0,t.p[k2[2]]+(k==='ArrowUp'?w*0.5:-w*0.5))); return true; }
         return false; },
       overlay(o,t){ rings(o,t); const i=t.choice.i; if(i==null||i>=S1.n(t.p)) return; const b=S1.bodyP(t.p,i);
         const th=b.ang*Math.PI/180, L=b.v0*S1.PIXELS/t.ppm;
         VIEW.arrow(o,b.x0,b.y0,b.x0+L*Math.cos(th),b.y0+L*Math.sin(th),css('--accent'));
         dashed(o,t,i);
         VIEW.label(o,`v₀ = ${b.v0} м/с, θ = ${b.ang}°`,b.x0+L*Math.cos(th),b.y0+L*Math.sin(th),10,-12,css('--accent')); }}
    ];
  },
  fit(p,vp){
    if(p.d3) return this.fit3(p,vp);
    const n=this.n(p);
    let T=p.tStop>0?p.tStop:0;
    for(let i=0;i<n;i++){ const tl=this.posOf(p,i,0).tLand; if(isFinite(tl)) T=Math.max(T,tl); }
    T=clamp(T||8,0.5,120);
    let x0=0,x1=0,y1=1;
    for(let i=0;i<n;i++) for(let k=0;k<=80;k++){
      const r=this.posOf(p,i,T*k/80);
      x0=Math.min(x0,r.x); x1=Math.max(x1,r.x); y1=Math.max(y1,r.y);
    }
    const spanX=Math.max(x1-x0,2)*1.2, spanY=Math.max(y1,2)*1.35;
    const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-60)/(spanX*PX_PER_M),(H-50)/(spanY*PX_PER_M)),0.002,30);
    /* Высокий узкий кадр (телефон стоя): по ширине влезает впритык, а по
       высоте остаётся много места — земля оказывалась посередине, и низ
       экрана пустовал. Прижимаем землю к нижнему краю с полями в 44 px. */
    const k=PX_PER_M*scale, hM=H/k;
    return {x:(x0+x1)/2, y:Math.max(y1*0.42, hM/2-44/k), scale};
  },
  /* ---------- бросок в пространстве ---------- */
  coverage(p){
    const n=this.n(p);
    let T=p.tStop>0?p.tStop:0;
    for(let i=0;i<n;i++){ const tl=this.posOf(p,i,0).tLand; if(isFinite(tl)) T=Math.max(T,tl); }
    T=clamp(T||8,0.5,120);
    let R=2;
    for(let i=0;i<n;i++) for(let k=0;k<=80;k++){ const r=this.posOf(p,i,T*k/80); R=Math.max(R,Math.abs(r.x),r.y,Math.abs(r.z)); }
    return {T,R};
  },
  fit3(p,vp){
    const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320, {R}=this.coverage(p);
    const scale=clamp(Math.min(W,H)/(2.5*R*PX_PER_M),0.002,30);
    return {x:0,y:R*0.25,scale};
  },
  draw3(ctx,s,v,p){
    const n=this.n(p), cols=[v.c('--accent'),v.c('--second'),v.c('--third')||v.c('--danger')];
    const ink3=v.c('--ink-3'), line=v.c('--line'), meas=v.c('--measure');
    const {R}=this.coverage(p), pr=v.p3();
    const P=(x,y,z)=>{ const q=pr(x,-z,y); return [q[0],q[1]]; };   // мир: y вверх; проекция: z вверх
    const L=R*1.1;
    // земля — сетка на плоскости x–z
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.6;
    const step_=Math.pow(10,Math.floor(Math.log10(L/2)))*(L/Math.pow(10,Math.floor(Math.log10(L/2)))>10?5:1);
    for(let k=-L;k<=L+1e-9;k+=step_){
      let a=P(k,0,-L), b=P(k,0,L); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      a=P(-L,0,k); b=P(L,0,k); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
    }
    ctx.globalAlpha=1;
    // оси
    for(const [x,y,z,im] of [[L,0,0,'x, м'],[0,L,0,'y, м'],[0,0,L,'z, м']]){
      const o=P(0,0,0), e=P(x,y,z); v.arrow(ctx,o[0],o[1],e[0],e[1],ink3); v.label(ctx,im,e[0],e[1],6,-6,ink3);
    }
    for(let i=0;i<n;i++){
      const r=this.posOf(p,i,s.t), tr=s.trails[i];
      if(p.trail&&tr.length>1){
        // тень траектории на земле: видно, что сверху движение — прямая (без ветра)
        ctx.strokeStyle=cols[i]; ctx.globalAlpha=.3; ctx.lineWidth=v.lw(1.4); ctx.setLineDash([v.lw(4),v.lw(3)]);
        ctx.beginPath(); tr.forEach((q,k)=>{ const a=P(q[0],0,q[2]||0); k?ctx.lineTo(a[0],a[1]):ctx.moveTo(a[0],a[1]); }); ctx.stroke();
        ctx.setLineDash(EMPTY_DASH); ctx.globalAlpha=1;
        ctx.lineWidth=v.lw(2); ctx.beginPath(); tr.forEach((q,k)=>{ const a=P(q[0],q[1],q[2]||0); k?ctx.lineTo(a[0],a[1]):ctx.moveTo(a[0],a[1]); }); ctx.stroke();
      }
      const B=P(r.x,r.y,r.z), G=P(r.x,0,r.z);
      ctx.strokeStyle=ink3; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(2),v.lw(3)]);
      ctx.beginPath(); ctx.moveTo(B[0],B[1]); ctx.lineTo(G[0],G[1]); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); ctx.globalAlpha=1;
      if(r.started&&!r.landed){
        const k=R*0.18/Math.max(1,Math.hypot(r.vx,r.vy,r.vz));
        const E=P(r.x+r.vx*k,r.y+r.vy*k,r.z+r.vz*k);
        v.arrow(ctx,B[0],B[1],E[0],E[1],meas);
        if(p.comp){
          for(const [dx,dy,dz,im,sign] of [[r.vx,0,0,'vx',r.vx],[0,r.vy,0,'vy',r.vy],[0,0,r.vz,'vz',r.vz]]){
            if(Math.abs(sign)<0.05) continue;
            const e=P(r.x+dx*k,r.y+dy*k,r.z+dz*k); v.arrow(ctx,B[0],B[1],e[0],e[1],cols[i]);
            v.label(ctx,`${im} = ${sign.toFixed(1)}`,e[0],e[1],4,-6,cols[i]);
          }
        }
      }
      ctx.fillStyle=cols[i]; ctx.beginPath(); ctx.arc(B[0],B[1],v.lw(6),0,7); ctx.fill();
      ctx.fillStyle=ink3; ctx.globalAlpha=.5; ctx.beginPath(); ctx.arc(G[0],G[1],v.lw(3.5),0,7); ctx.fill(); ctx.globalAlpha=1;
      if(r.landed) v.label(ctx,`упал: x = ${r.x.toFixed(1)} м, z = ${r.z.toFixed(1)} м`,B[0],B[1],10,-12,cols[i]);
    }
    const o=P(-L,0,-L);
    v.label(ctx,'протяните по сцене, чтобы повернуть · пунктир на земле — тень траектории',o[0],o[1],0,18,ink3);
  },
  draw(ctx,s,v,p){
    if(p.d3) return this.draw3(ctx,s,v,p);
    const n=this.n(p);
    const cols=[v.c('--accent'),v.c('--second'),v.c('--third')||v.c('--danger')];
    let T=0; for(let i=0;i<n;i++){ const tl=this.posOf(p,i,0).tLand; if(isFinite(tl)) T=Math.max(T,tl); }
    if(!T) T=Math.max(s.t,8);
    const span=Math.max(Math.abs(this.posOf(p,0,T).x-p.x01),20);

    // земля и оси координат
    ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
    ctx.beginPath(); ctx.moveTo(-span*0.35,0); ctx.lineTo(span*1.35,0); ctx.stroke();
    ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
    for(let k=-span*0.35;k<span*1.35;k+=Math.max(span/45,0.4)){
      const d=Math.max(span/80,0.25);
      ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-d,-d); ctx.stroke();
    }
    const H=Math.max(...s.hmax.slice(0,n),span*0.3);
    v.arrow(ctx,0,0,span*1.3,0,v.c('--ink-3'));          // ось X
    v.arrow(ctx,0,0,0,H*1.25,v.c('--ink-3'));            // ось Y
    v.label(ctx,'x, м',span*1.3,0,6,14,v.c('--ink-3'));
    v.label(ctx,'y, м',0,H*1.25,8,-6,v.c('--ink-3'));

    for(let i=0;i<n;i++){
      const b=this.bodyP(p,i), r=this.posOf(p,i,s.t);
      const th=b.ang*Math.PI/180, vx0=b.v0*Math.cos(th), vy0=b.v0*Math.sin(th);
      // траектория
      if(p.trail&&v.quality!=='low'&&s.trails[i].length>1){
        ctx.strokeStyle=cols[i]; ctx.lineWidth=v.lw(1.8); ctx.beginPath();
        s.trails[i].forEach((q,k)=>k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke();
      }
      // старт: высота и угол
      if(b.y0>0){
        ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
        ctx.beginPath(); ctx.moveTo(b.x0,0); ctx.lineTo(b.x0,b.y0); ctx.stroke(); ctx.setLineDash([]);
        v.label(ctx,`y₀ = ${b.y0} м`,b.x0,b.y0/2,6,0,v.c('--ink-3'));
      }
      if(b.v0>0){
        const rr=Math.max(span*0.07,0.8);
        ctx.strokeStyle=cols[i]; ctx.lineWidth=v.lw(1.3); ctx.globalAlpha=.8;
        ctx.beginPath(); ctx.arc(b.x0,b.y0,rr,0,th,th<0); ctx.stroke(); ctx.globalAlpha=1;
        v.label(ctx,`θ${n>=2?(i+1):''} = ${b.ang}°`,
          b.x0+rr*1.1*Math.cos(th/2), b.y0+rr*1.1*Math.sin(th/2), 6,-4, cols[i]);
      }
      // высшая точка и дальность (для тела 1)
      if(p.guides&&i===0&&vy0>0&&p.ay<0){
        const ax=b.x0-vx0*vy0/p.ay, ay=b.y0-vy0*vy0/(2*p.ay), lx=this.posOf(p,0,r.tLand).x;
        ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
        ctx.beginPath(); ctx.moveTo(ax,0); ctx.lineTo(ax,ay); ctx.moveTo(0,ay); ctx.lineTo(ax,ay); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle=v.c('--measure'); ctx.beginPath(); ctx.arc(ax,ay,v.lw(3.5),0,7); ctx.fill();
        v.label(ctx,`H = ${ay.toFixed(2)} м`,ax,ay,8,-10,v.c('--measure'));
        const yy=-Math.max(H*0.1,0.6);
        v.arrow(ctx,b.x0,yy,lx,yy,v.c('--measure'));
        v.label(ctx,`L = ${(lx-b.x0).toFixed(2)} м`,(b.x0+lx)/2,yy,-24,14,v.c('--measure'));
      }
      // векторы скорости
      const k=Math.max(span/(Math.max(b.v0,1)*6),0.04);
      if(r.started&&!r.landed){
        if(p.comp&&(Math.abs(r.vx)+Math.abs(r.vy))>0.05){
          v.arrow(ctx,r.x,r.y,r.x+r.vx*k,r.y,cols[i]);
          v.arrow(ctx,r.x,r.y,r.x,r.y+r.vy*k,cols[i]);
          ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
          ctx.beginPath(); ctx.moveTo(r.x+r.vx*k,r.y); ctx.lineTo(r.x+r.vx*k,r.y+r.vy*k);
          ctx.lineTo(r.x,r.y+r.vy*k); ctx.stroke(); ctx.setLineDash([]);
          v.label(ctx,`vx = ${r.vx.toFixed(1)}`,r.x+r.vx*k,r.y,4,14,cols[i]);
          v.label(ctx,`vy = ${r.vy.toFixed(1)}`,r.x,r.y+r.vy*k,8,-4,cols[i]);
        }
        v.arrow(ctx,r.x,r.y,r.x+r.vx*k,r.y+r.vy*k,v.c('--measure'));
        v.label(ctx,`v = ${Math.hypot(r.vx,r.vy).toFixed(1)} м/с`,r.x+r.vx*k,r.y+r.vy*k,8,-10,v.c('--measure'));
      }
      if(p.tape2&&s.ribbon){ ctx.fillStyle=cols[i]; ctx.globalAlpha=.55;
        for(const q of s.ribbon[i]){ ctx.beginPath(); ctx.arc(q[0],q[1],v.lw(2.4),0,7); ctx.fill(); } ctx.globalAlpha=1; }
      ctx.fillStyle=cols[i]; ctx.beginPath(); ctx.arc(r.x,r.y,v.lw(6),0,7); ctx.fill();
      if(n>=2) v.label(ctx,`тело ${i+1}`,r.x,r.y,10,-12,cols[i]);
    }
    // событие
    if(s.event&&(s.event.type==='hit'||s.event.type==='land')){
      ctx.strokeStyle=v.c('--measure'); ctx.lineWidth=v.lw(1.8);
      ctx.beginPath(); ctx.arc(s.event.x,s.event.y||0,v.lw(11),0,7); ctx.stroke();
      if(s.event.type==='hit')
        v.label(ctx,`попадание: t = ${s.event.t.toFixed(2)} с`,s.event.x,s.event.y,14,-16,v.c('--measure'));
    }
  }
}
,

/* ---------------- МЕТОД РАЗМЕРНОСТЕЙ: МАЯТНИК ----------------
   Догадка T = k·Lᵃ·mᵇ·gᶜ проверяется двумя способами сразу. Справа —
   весы размерностей: показатели при метре, килограмме и секунде у левой
   и правой частей; совпасть они должны все три. Слева — настоящий маятник
   (sin θ без упрощений), его период мерится по прохождению нижней точки.
   При верной догадке k = T/(LᵃmᵇGᶜ) остаётся одним и тем же, как ни крути
   длину, массу и g; при неверной — плывёт. */
dims:{
  title:'Метод размерностей: период маятника',
  params:[
    {type:'group',label:'Маятник'},
    {key:'L',  label:'Длина нити L',unit:'м',min:0.1,max:4,step:0.05,default:1},
    {key:'m',  label:'Масса груза m',unit:'кг',min:0.05,max:5,step:0.05,default:0.5},
    {key:'g',  label:'Ускорение свободного падения g',unit:'м/с²',min:1,max:25,step:0.1,default:9.8},
    {key:'th0',label:'Начальный угол θ₀',unit:'°',min:2,max:60,step:1,default:8},
    {type:'group',label:'Догадка T = k · Lᵃ · mᵇ · gᶜ'},
    {key:'a',label:'Показатель при длине a',unit:'',min:-2,max:2,step:0.5,default:1},
    {key:'b',label:'Показатель при массе b',unit:'',min:-2,max:2,step:0.5,default:0},
    {key:'c',label:'Показатель при g, c',unit:'',min:-2,max:2,step:0.5,default:0}
  ],
  /* показатели размерности правой части при метре, килограмме, секунде;
     [g] = м·с⁻², поэтому g даёт и метры, и секунды */
  powers(p){ return {m:p.a+p.c, kg:p.b, s:-2*p.c}; },
  converges(p){ const d=this.powers(p); return Math.abs(d.m)<1e-9&&Math.abs(d.kg)<1e-9&&Math.abs(d.s-1)<1e-9; },
  guess(p){ return Math.pow(p.L,p.a)*Math.pow(p.m,p.b)*Math.pow(p.g,p.c); },
  unitOf_(p){ const d=this.powers(p), h=x=>String(x).replace('.',',').replace('-','−'), out=[];
    for(const [k,v] of [['м',d.m],['кг',d.kg],['с',d.s]]) if(Math.abs(v)>1e-9) out.push(v===1?k:`${k}^${h(v)}`);
    return out.join('·')||'безразмерно'; },
  init(p){ return {t:0,th:p.th0*Math.PI/180,w:0,intersections:[],T:NaN,event:null}; },
  step(s,dt,p){ const n=4, h=dt/n, k=p.g/p.L;
    for(let i=0;i<n;i++){ const f=(th,w)=>[w,-k*Math.sin(th)];
      const a1=f(s.th,s.w), a2=f(s.th+h/2*a1[0],s.w+h/2*a1[1]), a3=f(s.th+h/2*a2[0],s.w+h/2*a2[1]), a4=f(s.th+h*a3[0],s.w+h*a3[1]);
      const th1=s.th+h/6*(a1[0]+2*a2[0]+2*a3[0]+a4[0]), w1=s.w+h/6*(a1[1]+2*a2[1]+2*a3[1]+a4[1]);
      // прохождение нижней точки (в любую сторону) — полпериода между соседними
      if((s.th<0)!==(th1<0)&&th1!==s.th){ const tc=s.t+h*(-s.th)/(th1-s.th); s.intersections.push(tc);
        if(s.intersections.length>1) s.T=2*(tc-s.intersections[s.intersections.length-2]);
        if(s.intersections.length>6) s.intersections.shift(); }
      s.th=th1; s.w=w1; s.t+=h; } },
  readouts(s,p){ const X=this.guess(p), ok=this.converges(p);
    return [['t',s.t,'с'],['угол θ',s.th*180/Math.PI,'°'],['период T (измерен)',s.T,'с'],
      ['Lᵃ·mᵇ·gᶜ',X,this.unitOf_(p)],['k = T / (Lᵃ·mᵇ·gᶜ)',ok?s.T/X:NaN,''],
      ['размерности',ok?'сходятся':'не сходятся','']]; },
  graphs:[{label:'θ(t) — угол',unit:'°',series:['θ'],get(s){ return [s.th*180/Math.PI,null]; }}],
  presets:[
    {name:'Догадка «T ∝ L» — размерности не сходятся',values:{L:1,m:0.5,g:9.8,th0:8,a:1,b:0,c:0}},
    {name:'Верная догадка a = ½, b = 0, c = −½',values:{L:1,m:0.5,g:9.8,th0:8,a:0.5,b:0,c:-0.5}},
    {name:'Та же догадка на Луне (g = 1,6)',values:{L:1,m:0.5,g:1.6,th0:8,a:0.5,b:0,c:-0.5}},
    {name:'Большой размах: k уже не 2π',values:{L:1,m:0.5,g:9.8,th0:60,a:0.5,b:0,c:-0.5}}
  ],
  fit(p,vp){ const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, h=p.L*1.15+0.4, w=Math.max(p.L*1.1,0.8)+h*1.25;
    const scale=clamp(Math.min((W-40)/(w*PX_PER_M),(H-40)/(h*PX_PER_M)),0.05,30);
    return {x:(-Math.max(p.L*1.1,0.8)/2+h*0.6), y:-h/2+0.25, scale}; },
  anchors(s,p){ return [{x:0,y:0},{x:p.L*Math.sin(s.th),y:-p.L*Math.cos(s.th)}]; },
  draw(ctx,s,v,p){
    const pk=1/ppm(), acc=v.c('--accent'), ink=v.c('--ink'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), ok=v.c('--ok'), dang=v.c('--danger');
    const y0=0, bx=p.L*Math.sin(s.th), by=y0-p.L*Math.cos(s.th), r=Math.max(0.035,0.06*Math.cbrt(p.m))*Math.min(1,p.L)+3*pk;
    // подвес
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.moveTo(-0.25*Math.max(1,p.L*0.4),y0); ctx.lineTo(0.25*Math.max(1,p.L*0.4),y0); ctx.stroke();
    ctx.lineWidth=v.lw(1); for(let k=-4;k<=4;k++){ const x=k*0.06*Math.max(1,p.L*0.4); ctx.beginPath(); ctx.moveTo(x,y0); ctx.lineTo(x+0.04,y0+0.05); ctx.stroke(); }
    // вертикаль и дуга размаха
    ctx.strokeStyle=ink3; ctx.setLineDash([v.lw(3),v.lw(4)]); ctx.beginPath(); ctx.moveTo(0,y0); ctx.lineTo(0,y0-p.L-0.08); ctx.stroke();
    const A=p.th0*Math.PI/180; ctx.beginPath(); ctx.arc(0,y0,p.L,-Math.PI/2-A,-Math.PI/2+A); ctx.stroke(); ctx.setLineDash([]);
    // нить и груз
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.moveTo(0,y0); ctx.lineTo(bx,by); ctx.stroke();
    ctx.fillStyle=acc; ctx.beginPath(); ctx.arc(bx,by,r,0,7); ctx.fill();
    v.label(ctx,`L = ${p.L} м`,bx/2,y0-p.L/2,12,0,ink3);
    v.label(ctx,`m = ${p.m} кг`,bx,by,14,14,ink3);
    // весы размерностей
    const w=22*pk, X0=Math.max(p.L*1.1,0.8)*0.55+0.25, Y0=y0-1.4*w, d=this.powers(p), ok_=this.converges(p);
    const txt=(t,x,y,col,px,al,b)=>v.text(ctx,t,x,y,col,px,al,b);
    txt('Размерности',X0,Y0,ink2,12,'left',true);
    txt('[T]',X0+7*w,Y0-w*1.1,ink2,12,'center',true); txt('[Lᵃ mᵇ gᶜ]',X0+11*w,Y0-w*1.1,ink2,12,'center',true);
    const h=x=>(Math.abs(x)<1e-9?'0':String(x).replace('.',',').replace('-','−'));
    [['метр, м',0,d.m],['килограмм, кг',0,d.kg],['секунда, с',1,d.s]].forEach(([name_,l,pr],i)=>{
      const y=Y0-w*(2.2+i*1.15), equals=Math.abs(l-pr)<1e-9;
      txt(name_,X0,y,ink2,12,'left'); txt(h(l),X0+7*w,y,ink,13,'center',true);
      txt(equals?'=':'≠',X0+9*w,y,equals?ok:dang,14,'center',true); txt(h(pr),X0+11*w,y,equals?ok:dang,13,'center',true); });
    const yK=Y0-w*6;
    txt(`a + c = ${h(d.m)},   b = ${h(d.kg)},   −2c = ${h(d.s)}`,X0,yK,ink3,11,'left');
    if(ok_){ txt(Number.isFinite(s.T)?`k = T / (Lᵃmᵇgᶜ) = ${(s.T/this.guess(p)).toFixed(3)}`:'k — после второго прохода нижней точки',X0,yK-w*1.3,ok,13,'left',true);
      txt('меняйте L, m и g — k останется прежним',X0,yK-w*2.4,ink3,11,'left'); }
    else txt('догадка неверна: подберите a, b, c',X0,yK-w*1.3,dang,13,'left',true);
  },
  /* ---- инструмент модели: «Груз» — тяните груз: вниз-вверх длина нити, вбок — начальный угол ---- */
  tools(p){ const S1=this;
    return [{id:'bob', name:'Груз', cursor:'grab',
      icon:'<path d="M12 3v11"/><circle cx="12" cy="17" r="4"/><path d="M8 3h8"/>',
      hint:'потяните груз: вниз и вверх — длина нити, в сторону — начальный угол; ↑/↓ — длина, ←/→ — угол',
      down(t){ const y0=0, d=Math.hypot(t.wx,t.wy-y0); return d>0.05; },
      move(t){ const y0=0, dx=t.wx, dy=y0-t.wy; t.set('L',Math.hypot(dx,dy)); t.set('th0',Math.abs(Math.atan2(dx,Math.max(dy,1e-6)))*180/Math.PI); },
      key(k,t){ if(k==='ArrowUp'||k==='ArrowDown'){ t.set('L',t.p.L+(k==='ArrowDown'?1:-1)*(t.shift?0.5:0.05)); return true; }
        if(k==='ArrowLeft'||k==='ArrowRight'){ t.set('th0',t.p.th0+(k==='ArrowRight'?1:-1)*(t.shift?10:1)); return true; } return false; },
      overlay(o,t){ const y0=0, A=t.p.th0*Math.PI/180, x=t.p.L*Math.sin(A), y=y0-t.p.L*Math.cos(A);
        o.strokeStyle=css('--accent'); o.lineWidth=1/t.ppm; o.setLineDash([4/t.ppm,4/t.ppm]); o.beginPath(); o.moveTo(0,y0); o.lineTo(x,y); o.stroke(); o.setLineDash([]);
        VIEW.label(o,`L = ${t.p.L} м, θ₀ = ${t.p.th0}°`,x,y,12,-14,css('--accent')); }}];
  }
},

/* ---------------- ПЕРЕПРАВА ЧЕРЕЗ РЕКУ: СЛОЖЕНИЕ СКОРОСТЕЙ ---------------- */
river:{
  title:'Переправа через реку: снос',
  params:[
    {type:'group',label:'Река'},
    {key:'d',  label:'Ширина реки d',        unit:'м',  min:5,  max:2000,step:1,  default:200},
    {key:'u',  label:'Скорость течения u',   unit:'м/с',min:0,  max:20,  step:0.1,default:2},
    {type:'group',label:'Лодка'},
    {key:'vb', label:'Скорость лодки (отн. воды) v',unit:'м/с',min:0.1,max:30,step:0.1,default:4},
    {key:'ang',label:'Угол носа θ (от оси x)',unit:'°', min:0,  max:360, step:1,  default:90},
    {type:'group',label:'Показывать'},
    {key:'comp', label:'Параллелограмм скоростей',type:'check',default:true},
    {key:'trail',label:'Траекторию',type:'check',default:true},
    {type:'group',label:'Остановка таймера'},
    {key:'stopBank',label:'Останавливать у берега',type:'check',default:true},
    {key:'tStop',   label:'Остановить в момент t (0 — не останавливать)',unit:'с',min:0,max:6000,step:0.5,default:0}
  ],
  presets:[
    {name:'Нос строго поперёк: минимальное время',
     values:{d:200,u:2,vb:4,ang:90,stopBank:true,tStop:0}},
    {name:'Переправа без сноса (θ = arccos(−u/v))',
     values:{d:200,u:2,vb:4,ang:120,stopBank:true,tStop:0}},
    {name:'Течение сильнее лодки: снос неизбежен',
     values:{d:200,u:6,vb:3,ang:90,stopBank:true,tStop:0}}
  ],
  warn(p){
    const th=p.ang*Math.PI/180;
    if(p.vb*Math.sin(th)<=0) return 'При таком угле лодка не идёт к противоположному берегу: поперечная проекция скорости ≤ 0.';
    if(p.vb<=p.u) return 'Скорость лодки не больше скорости течения: переправа без сноса невозможна ни при каком угле.';
    return null;
  },
  vel(p){
    const th=p.ang*Math.PI/180;
    const bx=p.vb*Math.cos(th), by=p.vb*Math.sin(th);
    return {bx,by, vx:bx+p.u, vy:by};                     // v_берег = v_лодки + v_течения
  },
  tCross(p){ const {vy}=this.vel(p); return vy>1e-9 ? p.d/vy : Infinity; },
  init(p){ return {t:0,x:0,y:0,trail:[[0,0]],event:null,__stop:null}; },
  /* снос и время переправы как функции угла носа θ (в градусах) */
  driftAt(p,deg){ const th=deg*Math.PI/180, vy=p.vb*Math.sin(th); return vy>1e-9?(p.u+p.vb*Math.cos(th))*p.d/vy:NaN; },
  timeAt(p,deg){ const vy=p.vb*Math.sin(deg*Math.PI/180); return vy>1e-9?p.d/vy:NaN; },
  /* Поле тетради: вся «карта» переправы — снос и время для каждого угла
     носа; точка — нынешний угол. Пунктир здесь — формула, линия — расчёт
     этой лодки, которая уже плывёт. */
  margin(s,p){
    const F=NB.fmt, V=this.vel(p), th=p.ang*Math.PI/180, tc=this.tCross(p);
    const lines=[{t:`скорость у берега v + u = (${F(V.vx)}; ${F(V.vy)}) м/с`,c:'ink'}];
    if(isFinite(tc)) lines.push({t:`t = d/(v·sinθ) = ${F(p.d)}/${F(V.vy)} = ${F(tc)} с`,c:'live'},
                               {t:`Δx = (u + v·cosθ)·t = ${F(V.vx)}·${F(tc)} = ${F(V.vx*tc)} м`,c:'live'});
    else lines.push({t:'поперёк лодка не движется: v·sinθ ≤ 0',c:'theory'});
    if(p.vb>p.u) lines.push({t:`без сноса: cosθ = −u/v, θ = ${F(Math.acos(-p.u/p.vb)*180/Math.PI)}°`,c:'theory'});
    else lines.push({t:`меньше всего снос при cosθ = −v/u, θ = ${F(Math.acos(-p.vb/p.u)*180/Math.PI)}°`,c:'theory'});
    const dx=this.driftAt(p,p.ang), lim=Math.max(3*p.d,Math.abs(dx)||0);
    return { lines, plots:[
      {title:'снос Δx(θ), м: где кривая пересекает 0 — без сноса',xl:'θ, °',x0:10,x1:170,
       y0:-lim,y1:lim,dot:[p.ang,dx],series:[{f:d=>this.driftAt(p,d),kind:'theory'}]},
      {title:'время переправы t(θ), с: меньше всего при θ = 90°',xl:'θ, °',x0:10,x1:170,y0:0,
       y1:Math.min(4*p.d/p.vb,Math.max(this.timeAt(p,10),0)),dot:[p.ang,this.timeAt(p,p.ang)],series:[{f:d=>this.timeAt(p,d),kind:'theory'}]} ]};
  },
  put(s,p,t){
    const V=this.vel(p);
    s.t=t; s.x=V.vx*t; s.y=clamp(V.vy*t,0,p.d);
    const l=s.trail[s.trail.length-1];
    if(Math.hypot(s.x-l[0],s.y-l[1])>p.d/400) s.trail.push([s.x,s.y]);
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt, V=this.vel(p);
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ this.put(s,p,p.tStop);
      s.event={t:p.tStop,type:'time'}; s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    const tc=this.tCross(p);
    if(p.stopBank && V.vy>0 && t>=tc){
      this.put(s,p,tc); s.y=p.d;
      s.event={t:tc,type:'cross',x:s.x,y:p.d};
      s.__stop=`Переправа: t = ${tc.toFixed(2)} с, снос Δx = ${s.x.toFixed(2)} м`;
      return;
    }
    if(p.stopBank && V.vy<0 && t*Math.abs(V.vy)>=0 && s.y<=0 && t>0.05){
      this.put(s,p,t); s.y=0;
      s.event={t,type:'back',x:s.x,y:0};
      s.__stop=`Лодка вернулась к своему берегу: t = ${t.toFixed(2)} с`; return;
    }
    this.put(s,p,t);
  },
  anchors(s,p){
    const V=this.vel(p), tc=this.tCross(p);
    const out=[{x:0,y:0},{x:s.x,y:s.y},{x:0,y:p.d}];
    if(isFinite(tc)) out.push({x:V.vx*tc,y:p.d});
    return out;
  },
  readouts(s,p){
    const V=this.vel(p), tc=this.tCross(p);
    const vres=Math.hypot(V.vx,V.vy);
    const ang=vres>1e-9?(Math.atan2(V.vy,V.vx)*180/Math.PI+360)%360:0;
    const need=(p.vb>p.u)?Math.acos(-p.u/p.vb)*180/Math.PI:NaN;   // cosθ = −u/v
    return [['t',s.t,'с'],
            ['v лодки',p.vb,'м/с'],['течение u',p.u,'м/с'],
            ['v результ.',vres,'м/с'],['угол v',ang,'°'],
            ['vx',V.vx,'м/с'],['vy',V.vy,'м/с'],
            ['x (снос)',s.x,'м'],['y',s.y,'м'],
            ['ширина d',p.d,'м'],
            ['t переправы',tc,isFinite(tc)?'с':'лодка идёт вдоль берега и не переправится'],
            ['снос итог',isFinite(tc)?V.vx*tc:NaN,isFinite(tc)?'м':'переправы нет — сносить нечего'],
            ['θ без сноса',need,isFinite(need)?'°':'течение быстрее лодки — снос не убрать']];
  },
  graphs:[
    {label:'x(t) — снос вдоль течения', unit:'м', series:['лодка'], get:s=>[s.x,null]},
    {label:'y(t) — продвижение поперёк', unit:'м', series:['лодка'], get:s=>[s.y,null]}
  ],
  fit(p,vp){
    const V=this.vel(p), tc=this.tCross(p);
    const X=isFinite(tc)?V.vx*tc:V.vx*20;
    const x0=Math.min(0,X)-p.d*0.1, x1=Math.max(0,X)+p.d*0.1;
    const spanX=Math.max(x1-x0,p.d*0.6), spanY=p.d*1.3;
    const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-60)/(spanX*PX_PER_M),(H-50)/(spanY*PX_PER_M)),0.002,30);
    return {x:(x0+x1)/2, y:p.d/2, scale};
  },
  draw(ctx,s,v,p){
    const V=this.vel(p), tc=this.tCross(p);
    const X=isFinite(tc)?V.vx*tc:V.vx*20;
    const L=Math.max(Math.abs(X),p.d)*1.5;
    // вода и берега
    /* Вода — штрихи течения: они плывут со скоростью u (сдвиг u·t), а их
       густота растёт с u. Стоячая вода — пустая полоса. Берега — косая
       штриховка земли. */
    if(p.u>0){ const rows=9, gap=Math.max(p.d/6,p.d*0.9/Math.sqrt(p.u)), dash=Math.min(gap*0.45,p.d*0.12);
      ctx.save(); ctx.beginPath(); ctx.rect(-L,0,3*L,p.d); ctx.clip();
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1); ctx.globalAlpha=0.55; ctx.beginPath();
      for(let r=0;r<rows;r++){ const yy=p.d*(r+0.5)/rows, sh=((s.t*p.u+r*gap*0.37)%gap+gap)%gap;
        for(let x=-L-gap+sh;x<2*L;x+=gap){ ctx.moveTo(x,yy); ctx.lineTo(x+dash,yy); } }
      ctx.stroke(); ctx.restore(); }
    NB.hatchRect(ctx,v,-L,-p.d*0.06,2*L,0,{gap:7,alpha:0.4});
    NB.hatchRect(ctx,v,-L,p.d,2*L,p.d*1.06,{gap:7,alpha:0.4});
    ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
    ctx.beginPath(); ctx.moveTo(-L,0); ctx.lineTo(2*L,0); ctx.moveTo(-L,p.d); ctx.lineTo(2*L,p.d); ctx.stroke();
    v.label(ctx,'свой берег',-L*0.35,0,0,16,v.c('--ink-3'));
    v.label(ctx,'противоположный берег',-L*0.35,p.d,0,-14,v.c('--ink-3'));
    // стрелки течения
    for(let k=1;k<=3;k++){
      const yy=p.d*k/4;
      if(p.u>0) v.arrow(ctx,-L*0.3,yy,-L*0.3+p.d*0.18,yy,v.c('--ink-3'));
    }
    v.label(ctx,`u = ${p.u} м/с`,-L*0.3,p.d/2,0,-14,v.c('--ink-3'));
    // ширина
    ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,p.d); ctx.stroke(); ctx.setLineDash([]);
    v.label(ctx,`d = ${p.d} м`,0,p.d/2,-58,0,v.c('--ink-3'));
    // траектория и снос
    if(p.trail&&s.trail.length>1){
      ctx.strokeStyle=v.c('--accent'); ctx.lineWidth=v.lw(1.8); ctx.beginPath();
      s.trail.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke();
    }
    if(isFinite(tc)){
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
      ctx.beginPath(); ctx.moveTo(0,p.d); ctx.lineTo(X,p.d); ctx.stroke(); ctx.setLineDash([]);
      v.arrow(ctx,0,p.d*1.12,X,p.d*1.12,v.c('--measure'));
      v.label(ctx,`снос Δx = ${X.toFixed(1)} м`,X/2,p.d*1.12,-30,-12,v.c('--measure'));
    }
    // параллелограмм скоростей
    const k=Math.max(p.d/(Math.max(p.vb+p.u,1)*4),0.05);
    if(p.comp){
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
      ctx.beginPath();
      ctx.moveTo(s.x+V.bx*k,s.y+V.by*k); ctx.lineTo(s.x+V.vx*k,s.y+V.vy*k);
      ctx.lineTo(s.x+p.u*k,s.y); ctx.stroke(); ctx.setLineDash([]);
      v.arrow(ctx,s.x,s.y,s.x+V.bx*k,s.y+V.by*k,v.c('--second'));
      v.label(ctx,`v = ${p.vb} м/с`,s.x+V.bx*k,s.y+V.by*k,6,-10,v.c('--second'));
      v.arrow(ctx,s.x,s.y,s.x+p.u*k,s.y,v.c('--ink-3'));
      v.label(ctx,`u`,s.x+p.u*k,s.y,6,12,v.c('--ink-3'));
    }
    v.arrow(ctx,s.x,s.y,s.x+V.vx*k,s.y+V.vy*k,v.c('--measure'));
    v.label(ctx,`v рез = ${Math.hypot(V.vx,V.vy).toFixed(2)} м/с`,s.x+V.vx*k,s.y+V.vy*k,8,-10,v.c('--measure'));
    // угол носа
    const rr=p.d*0.09;
    ctx.strokeStyle=v.c('--second'); ctx.lineWidth=v.lw(1.3);
    ctx.beginPath(); ctx.arc(s.x,s.y,rr,0,p.ang*Math.PI/180); ctx.stroke();
    v.label(ctx,`θ = ${p.ang}°`,s.x+rr,s.y+rr*0.4,8,0,v.c('--second'));
    // лодка
    ctx.fillStyle=v.c('--accent'); ctx.beginPath(); ctx.arc(s.x,s.y,v.lw(6),0,7); ctx.fill();
  }
},

/* ---------------- РАВНОМЕРНОЕ ДВИЖЕНИЕ ПО ОКРУЖНОСТИ ---------------- */
circular:{
  title:'Движение по окружности',
  params:[
    {key:'mode',label:'Задавать движение',type:'select',default:'v',
     options:[{v:'v',t:'равномерно, через скорость v'},{v:'T',t:'равномерно, через период T'},{v:'acc',t:'с касательным ускорением aτ'}]},
    /* Верхние пределы подняты так, чтобы помещались и планетные масштабы
       (пример «Экватор Земли»). Ползунка нет — только числовое поле с шагом,
       поэтому широкий диапазон не мешает точной установке обычных значений. */
    {key:'R',  label:'Радиус R',   unit:'м',  min:0.2,max:1e7,  step:0.1,default:5},
    {key:'v',  label:'Скорость v', unit:'м/с',min:0.1,max:1000, step:0.1,default:10,showIf:p=>p.mode==='v'},
    {key:'T',  label:'Период T',   unit:'с',  min:0.1,max:1e5,  step:0.1,default:3.14,showIf:p=>p.mode==='T'},
    {key:'v0', label:'Начальная скорость v₀',unit:'м/с',min:0,max:1000,step:0.1,default:0,showIf:p=>p.mode==='acc'},
    {key:'at', label:'Касательное ускорение aτ',unit:'м/с²',min:-100,max:100,step:0.01,default:0.5,showIf:p=>p.mode==='acc'},
    {key:'dir',label:'Направление',type:'select',default:'ccw',
     options:[{v:'ccw',t:'против часовой'},{v:'cw',t:'по часовой'}]},
    {type:'group',label:'Показывать'},
    {key:'showA',label:'Центростремительное ускорение',type:'check',default:true},
    {key:'showR',label:'Радиус-вектор и угол',type:'check',default:true},
    {key:'trail',label:'След',type:'check',default:true},
    {type:'group',label:'Остановка таймера'},
    {key:'turns',label:'Остановить через N оборотов (0 — не останавливать)',min:0,max:100,step:0.25,default:0},
    {key:'tStop',label:'Остановить в момент t (0 — не останавливать)',unit:'с',min:0,max:6000,step:0.1,default:0}
  ],
  presets:[
    {name:'Экватор Земли (ускорение ≈ 0,034 м/с²)',
     values:{mode:'T',R:6.37e6,T:8.64e4,v:463,dir:'ccw',turns:0,tStop:0}},
    {name:'Карусель: R = 5 м, v = 10 м/с',
     values:{mode:'v',R:5,v:10,dir:'ccw',turns:0,tStop:0}},
    {name:'Один оборот и стоп',
     values:{mode:'v',R:5,v:10,dir:'ccw',turns:1,tStop:0}},
    {name:'Разгон с места: v = aτt, стоп через 0,1 оборота',
     values:{mode:'acc',R:5,v0:0,at:0.5,dir:'ccw',turns:0.1,tStop:0}},
    {name:'Торможение на повороте до остановки',
     values:{mode:'acc',R:20,v0:15,at:-2,dir:'ccw',turns:0,tStop:0}}
  ],
  /* путь по дуге и скорость в момент t (при разгоне — v = v₀ + aτt, не ниже нуля) */
  arcOf(p,t){ if(p.mode!=='acc') return null; const v0=p.v0||0, a=p.at||0;
    const tcOf=a<0?v0/(-a):Infinity, τ=Math.min(t,tcOf); return {s:v0*τ+a*τ*τ/2, v:Math.max(0,v0+a*τ), tcOf}; },
  kin(p,t){                                 // согласованные v, T, ω, a_c (при разгоне — мгновенные)
    const d=this.arcOf(p,t||0);
    const v = d ? d.v : p.mode==='v' ? p.v : 2*Math.PI*p.R/p.T;
    const T = 2*Math.PI*p.R/Math.max(v,1e-9);
    const at=d&&!(d.v===0&&(p.at||0)<0)?(p.at||0):0;
    return {v, T, w:v/p.R, ac:v*v/p.R, at, a:Math.hypot(at,v*v/p.R), path:d?d.s:v*(t||0), sgn:p.dir==='cw'?-1:1};
  },
  /* момент, когда пройдено n оборотов */
  tTurns(p,n){ const L=2*Math.PI*p.R*n;
    if(p.mode!=='acc') return n*this.kin(p,0).T;
    const v0=p.v0||0, a=p.at||0;
    if(Math.abs(a)<1e-12) return v0>0?L/v0:Infinity;
    const D=v0*v0+2*a*L; if(D<0) return Infinity; const t=(-v0+Math.sqrt(D))/a; return t>0?t:Infinity; },
  init(p){ return {t:0,phi:0,trail:[],event:null,__stop:null,tr:[[0,p.R,0,this.kin(p,0).ac]]}; },
  put(s,p,t){
    const K=this.kin(p,t);
    s.t=t; s.phi=p.mode==='acc'?K.sgn*K.path/p.R:K.sgn*K.w*t;
    if(p.trail){ s.trail.push([p.R*Math.cos(s.phi),p.R*Math.sin(s.phi)]);
      if(s.trail.length>4000) s.trail.shift(); }
    NB.rec(s,[t,p.R*Math.cos(s.phi),p.R*Math.sin(s.phi),K.ac],Math.min(0.04,this.kin(p,0).T/120||0.04),250);
  },
  /* Поле тетради: проекции x(t) = R·cos φ и y(t) = R·sin φ — гармонические
     колебания; центростремительное ускорение aₙ = v²/R */
  margin(s,p){
    const F=NB.fmt, K=this.kin(p,s.t), K0=this.kin(p,0), T=Math.max(s.t,p.turns>0?this.tTurns(p,p.turns):(isFinite(K0.T)?Math.min(2*K0.T,60):6));
    const ang=t=>{ const k=this.kin(p,t); return p.mode==='acc'?k.sgn*k.path/p.R:k.sgn*k.w*t; };
    const lines=[{t:`aₙ = v²/R = ${F(K.v)}²/${F(p.R)} = ${F(K.ac)} м/с²`,c:'live'},
      {t:`ω = v/R = ${F(K.w)} рад/с,  T = 2πR/v = ${F(K.T)} с`,c:'ink'}];
    if(p.mode==='acc') lines.push({t:`aτ = ${F(K.at)},  |a| = √(aτ² + aₙ²) = ${F(K.a)} м/с²`,c:'ink'});
    return { lines, plots:[
      {title:'проекции x(t) = R·cos φ, y(t) = R·sin φ, м',xl:'t, с',x0:0,x1:T,y0:-p.R,y1:p.R,dot:[s.t,p.R*Math.cos(s.phi)],
       series:[{pts:NB.col(s,1),kind:'live'},{pts:NB.col(s,2),kind:'live'},{f:t=>p.R*Math.cos(ang(t)),kind:'theory'},{f:t=>p.R*Math.sin(ang(t)),kind:'theory'}]},
      {title:'aₙ(t) = v²/R, м/с²',xl:'t, с',x0:0,x1:T,y0:0,dot:[s.t,K.ac],
       series:[{pts:NB.col(s,3),kind:'live'},{f:t=>this.kin(p,t).ac,kind:'theory'}]} ]};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ this.put(s,p,p.tStop);
      s.event={t:p.tStop,type:'time'}; s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    if(p.mode==='acc'){ const d=this.arcOf(p,t); if(isFinite(d.tcOf)&&t>=d.tcOf&&s.t<d.tcOf&&!(s.done&&s.done.stop)){ this.put(s,p,d.tcOf);
        s.event={t:d.tcOf,type:'stop'}; s.__stop=`Тело остановилось: t = ${d.tcOf.toFixed(3)} с, путь ${d.s.toFixed(2)} м`; return; } }
    if(p.turns>0){
      const te=this.tTurns(p,p.turns);
      if(t>=te&&!(s.done&&s.done.turns)){ this.put(s,p,te);
        s.event={t:te,type:'turns'};
        s.__stop=`Пройдено ${p.turns} оборот(а): t = ${te.toFixed(3)} с`; return; }
    }
    this.put(s,p,t);
  },
  pos(s,p){
    const K=this.kin(p,s.t);
    const x=p.R*Math.cos(s.phi), y=p.R*Math.sin(s.phi);
    const ex=-K.sgn*Math.sin(s.phi), ey=K.sgn*Math.cos(s.phi);          // касательная по ходу
    const vx=K.v*ex, vy=K.v*ey;
    const ax=-K.ac*Math.cos(s.phi)+K.at*ex, ay=-K.ac*Math.sin(s.phi)+K.at*ey;
    return {x,y,vx,vy,ax,ay,ex,ey,K};
  },
  anchors(s,p){
    const r=this.pos(s,p);
    return [{x:0,y:0},{x:r.x,y:r.y},{x:p.R,y:0},{x:-p.R,y:0},{x:0,y:p.R},{x:0,y:-p.R}];
  },
  readouts(s,p){
    const r=this.pos(s,p), K=r.K;
    if(p.mode==='acc') return [['t',s.t,'с'],['R',p.R,'м'],['v',K.v,'м/с'],['путь по дуге s',K.path,'м'],['обороты',K.path/(2*Math.PI*p.R),''],
      ['aτ (вдоль скорости)',K.at,'м/с²'],['aₙ = v²/R (к центру)',K.ac,'м/с²'],['полное ускорение |a|',K.a,'м/с²'],
      ['угол между a и v',K.a>1e-12?Math.atan2(K.ac,K.at)*180/Math.PI:NaN,'°'],['ω',K.w,'рад/с']];
    return [['t',s.t,'с'],['R',p.R,'м'],['v',K.v,'м/с'],['период T',K.T,'с'],
            ['частота ν',1/K.T,'Гц'],['ω',K.w,'рад/с'],['aц = v²/R',K.ac,'м/с²'],
            ['угол φ',(s.phi*180/Math.PI)%360,'°'],['обороты',s.t/K.T,''],
            ['x',r.x,'м'],['y',r.y,'м'],['vx',r.vx,'м/с'],['vy',r.vy,'м/с']];
  },
  graphs:[
    {label:'x(t) и y(t) — координаты',unit:'м',series:['x','y'],
     get(s,p){ const r=SIMS.circular.pos(s,p); return [r.x,r.y]; }},
    {label:'v<sub>x</sub>(t) и v<sub>y</sub>(t) — проекции скорости',unit:'м/с',slope_:0,series:['vx','vy'],
     get(s,p){ const r=SIMS.circular.pos(s,p); return [r.vx,r.vy]; }},
    {label:'a<sub>x</sub>(t) и a<sub>y</sub>(t) — проекции ускорения',unit:'м/с²',slope_:1,series:['ax','ay'],
     get(s,p){ const r=SIMS.circular.pos(s,p); return [r.ax,r.ay]; }}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320;
    // нижняя граница 1e-7 (а не 0.002): радиус может быть планетарным —
    // пример «Экватор Земли», R = 6370 км
    const scale=clamp(Math.min((W-70)/(2.6*p.R*PX_PER_M),(H-50)/(2.6*p.R*PX_PER_M)),1e-7,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,p1,p){
    const v=p1, r=this.pos(s,p), K=r.K;
    // окружность
    ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1.4);
    ctx.beginPath(); ctx.arc(0,0,p.R,0,7); ctx.stroke();
    // центр
    ctx.fillStyle=v.c('--ink-3'); ctx.beginPath(); ctx.arc(0,0,v.lw(3),0,7); ctx.fill();
    v.label(ctx,'O',0,0,-14,10,v.c('--ink-3'));
    // след
    if(p.trail&&s.trail.length>1&&v.quality!=='low'){
      ctx.strokeStyle=v.c('--accent'); ctx.globalAlpha=.55; ctx.lineWidth=v.lw(2.4);
      ctx.beginPath(); s.trail.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
      ctx.stroke(); ctx.globalAlpha=1;
    }
    // радиус и угол
    if(p.showR){
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1.2); ctx.setLineDash([v.lw(4),v.lw(4)]);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(r.x,r.y); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,`R = ${p.R} м`,r.x/2,r.y/2,6,-8,v.c('--ink-3'));
      ctx.strokeStyle=v.c('--second'); ctx.lineWidth=v.lw(1.3);
      ctx.beginPath(); ctx.arc(0,0,p.R*0.22,0,s.phi,s.phi<0); ctx.stroke();
      v.label(ctx,`φ = ${((s.phi*180/Math.PI)%360).toFixed(0)}°`,
        p.R*0.28*Math.cos(s.phi/2),p.R*0.28*Math.sin(s.phi/2),6,-4,v.c('--second'));
    }
    // векторы: v — по касательной, a_c — к центру
    const vRef=p.mode==='acc'?Math.max(K.v,(p.v0||0)+Math.abs(p.at||0)*4,1e-6):Math.max(K.v,1e-6);
    const kv=p.R/vRef*0.55, ka=p.R/Math.max(p.mode==='acc'?Math.max(K.a,Math.abs(p.at||0)):K.ac,1e-6)*0.55;
    if(K.v>1e-9){ v.arrow(ctx,r.x,r.y,r.x+r.vx*kv,r.y+r.vy*kv,v.c('--measure'));
      v.label(ctx,`v = ${K.v.toFixed(2)} м/с`,r.x+r.vx*kv,r.y+r.vy*kv,8,-10,v.c('--measure')); }
    if(p.showA){
      if(p.mode==='acc'){ const nx=-Math.cos(s.phi), ny=-Math.sin(s.phi);
        ctx.globalAlpha=.55; v.arrow(ctx,r.x,r.y,r.x+nx*K.ac*ka,r.y+ny*K.ac*ka,v.c('--danger'));
        if(Math.abs(K.at)>1e-9) v.arrow(ctx,r.x,r.y,r.x+r.ex*K.at*ka,r.y+r.ey*K.at*ka,v.c('--danger')); ctx.globalAlpha=1;
        if(K.a>1e-9){ v.arrow(ctx,r.x,r.y,r.x+r.ax*ka,r.y+r.ay*ka,v.c('--danger'));
          v.label(ctx,`a = ${K.a.toFixed(2)} м/с²`,r.x+r.ax*ka*0.9,r.y+r.ay*ka*0.9,8,12,v.c('--danger')); } }
      else { v.arrow(ctx,r.x,r.y,r.x+r.ax*ka,r.y+r.ay*ka,v.c('--danger'));
        v.label(ctx,`aц = ${K.ac.toFixed(2)} м/с²`,r.x+r.ax*ka*0.9,r.y+r.ay*ka*0.9,8,12,v.c('--danger')); }
    }
    // тело
    ctx.fillStyle=v.c('--accent'); ctx.beginPath(); ctx.arc(r.x,r.y,v.lw(7),0,7); ctx.fill();
    if(p.mode!=='acc') v.label(ctx,`T = ${K.T.toFixed(2)} с   ω = ${K.w.toFixed(2)} рад/с`,-p.R,-p.R*1.22,0,0,v.c('--ink-3'));
    else v.label(ctx,`aτ = ${K.at.toFixed(2)} м/с²   aₙ = ${K.ac.toFixed(2)} м/с²`,-p.R,-p.R*1.22,0,0,v.c('--ink-3'));
  }
}
});
