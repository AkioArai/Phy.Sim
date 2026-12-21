'use strict';
Object.assign(SIMS,{
/* ================= МАГНИТНАЯ СИЛА (гл. 17) ================= */
magnetism:{
  title:'Магнитное поле и сила Лоренца',
  hudAware:true,
  params:[
    {key:'scene',label:'Явление',type:'select',default:'lorentz',
     options:[{v:'lorentz',t:'Заряд в магнитном поле (окружность)'},
              {v:'wire',   t:'Магнитное поле провода с током'},
              {v:'force',  t:'Сила на проводник с током'}]},
    {key:'B',  label:'Магнитное поле B',unit:'Тл',min:0.05,max:2,step:0.05,default:0.5},
    {key:'q',  label:'Заряд q',unit:'нКл',min:-10,max:10,step:0.5,default:5},
    {key:'m',  label:'Масса частицы (усл.)',min:0.1,max:5,step:0.1,default:1},
    {key:'v0', label:'Скорость частицы v',unit:'м/с',min:0.5,max:8,step:0.1,default:3},
    {key:'d3', label:'Объёмный вид (поворачивается протягиванием)',type:'check',default:false,showIf:p=>p.scene==='lorentz'||p.scene==='wire'},
    {key:'vpar',label:'Скорость вдоль поля v∥',unit:'м/с',min:-5,max:5,step:0.1,default:1.5,showIf:p=>p.scene==='lorentz'&&!!p.d3},

    {type:'group',label:'Провод / проводник'},
    {key:'I',  label:'Ток в проводе I',unit:'А',min:-10,max:10,step:0.5,default:5},
    {key:'wireLen',label:'Длина проводника L',unit:'м',min:0.5,max:5,step:0.1,default:2},

    {type:'group',label:'Показывать'},
    {key:'field',label:'Обозначение поля B (⊗/⊙)',type:'check',default:true},
    {key:'trail',label:'След частицы',type:'check',default:true},
    {type:'group',label:'Остановка таймера'},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  /* Циклотронная частота ω = qB/m и радиус R = mv/(qB) = v/|ω|.
     Единицы у сцены условные (заряд в нКл, масса «усл.»), но связь величин
     настоящая: показание R, период T = 2π/|ω| и нарисованная окружность должны
     совпадать — иначе линейка на сцене будет спорить с панелью. */
  /* с составляющей скорости вдоль поля окружность вытягивается в
     спираль — сила Лоренца на v∥ не действует. Объёмный вид показывает это
     и поворачивается протягиванием. */
  rotate3d(p){ return (p.scene==='lorentz'||p.scene==='wire') && !!p.d3; },
  rot0:{yaw:-0.6,pitch:0.28},
  omega(p){ return p.q*p.B/Math.max(p.m,1e-9); },
  radius(p){ const w=Math.abs(this.omega(p)); return w>1e-12?p.v0/w:Infinity; },
  init(p){
    // старт слева, скорость вправо
    return {t:0,x:-3,y:0,z:0,vx:p.v0,vy:0,trail:[],event:null,__stop:null};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ s.t=p.tStop; s.event={t:p.tStop,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    s.t=t;
    if(p.scene==='lorentz'){
      /* Сила Лоренца F = qv×B перпендикулярна скорости, поэтому она только
         поворачивает вектор v, не меняя его модуля. Явный Эйлер этого не умеет:
         он каждый шаг удлиняет v в √(1+(ωh)²) раз, и частица по спирали
         «разгоняется» — за три оборота набегало почти 0,8 %. Поэтому шаг делаем
         точным: v поворачиваем на угол ωh, а смещение берём как интеграл
         повёрнутого вектора, ∫₀ʰ R(−ωt)v dt. Ошибки нет вообще ни в модуле
         скорости, ни в радиусе. */
      const w=this.omega(p), a=w*dt;
      let S, Cc;                                    // ∫cos и ∫sin по шагу
      if(Math.abs(a)<1e-9){ S=dt; Cc=a*dt/2; }      // предел ω→0: прямая
      else { S=Math.sin(a)/w; Cc=(1-Math.cos(a))/w; }
      const vx=s.vx, vy=s.vy;
      s.x+=S*vx+Cc*vy; s.y+=-Cc*vx+S*vy;
      const ca=Math.cos(a), sa=Math.sin(a);
      s.vx=ca*vx+sa*vy; s.vy=-sa*vx+ca*vy;
      if(p.d3) s.z+=(p.vpar||0)*dt;
      NB.rec(s,[s.t,s.y],0.02,500);
      if(p.trail){ s.trail.push([s.x,s.y,s.z]); if(s.trail.length>(p.d3?1400:600)) s.trail.shift(); }
    }
  },
  anchors(s,p){ if(p.scene==='lorentz') return [{x:s.x,y:s.y}]; return [{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt;
    if(p.scene==='lorentz'){
      const w=this.omega(p), R=this.radius(p), v0=p.v0;
      const yth=t=>Math.abs(w)<1e-12?0:-v0*(1-Math.cos(w*t))/w;
      const T=Math.abs(w)>1e-12?2*Math.PI/Math.abs(w):Infinity, t1=Math.max(2,Math.min(3*T,20),s.t);
      return {lines:[{t:`R = mv/(|q|B) = ${F(p.m)}·${F(v0)}/(${F(Math.abs(p.q))}·${F(p.B)}) = ${F(R)} м`,c:'theory'},
        {t:`T = 2πm/(|q|B) = ${F(T)} с, от v не зависит`,c:'theory'},
        {t:`|v| = ${F(Math.hypot(s.vx,s.vy))} м/с — сила ⊥ v, работы не совершает`,c:'live'}],
        plots:[{title:'координата y(t), м',xl:'t, с',x0:0,x1:t1,dot:[s.t,s.y],
          series:[{f:yth,kind:'theory'},{pts:NB.col(s,1),kind:'live'}]}]};
    }
    if(p.scene==='wire'){
      const mu0=1.2566e-6, I=Math.abs(p.I);
      return {lines:[{t:`B = μ₀I/2πr = 0,2·${F(I)}/1 = ${F(mu0*I/(2*Math.PI)*1e6)} мкТл (r = 1 м)`,c:'theory'},
        {t:'линии — окружности; направление по правилу буравчика',c:'ink'}],
        plots:[{title:'поле провода B(r), мкТл',xl:'r, м',x0:0.2,x1:5,y0:0,dot:[1,mu0*I/(2*Math.PI)*1e6],
          series:[{f:r=>mu0*I/(2*Math.PI*r)*1e6,kind:'theory'}]}]};
    }
    const Fa=Math.abs(p.I)*p.wireLen*p.B;
    return {lines:[{t:`F = BIL = ${F(p.B)}·${F(Math.abs(p.I))}·${F(p.wireLen)} = ${F(Fa)} Н`,c:'theory'},
      {t:'направление — правило левой руки',c:'ink'}],
      plots:[{title:'сила Ампера F(I), Н',xl:'I, А',x0:-10,x1:10,dot:[p.I,p.I*p.wireLen*p.B],
        series:[{f:i=>i*p.wireLen*p.B,kind:'theory'}]}]};
  },
  readouts(s,p){
    if(p.scene==='lorentz'){
      const speed=Math.hypot(s.vx,s.vy), R=this.radius(p), w=Math.abs(this.omega(p));
      return [['t',s.t,'с'],['скорость v',speed,'м/с'],
        ['магнитное поле B',p.B,'Тл'],['заряд q',p.q,'нКл'],
        ['радиус R = mv/(qB)',R,'м'],
        ['период T = 2πm/(qB)',w>1e-12?2*Math.PI/w:Infinity,'с'],
        ['оборотов пройдено',w*s.t/(2*Math.PI),''],
        ...(p.d3?[['скорость вдоль поля v∥',p.vpar,'м/с'],['шаг спирали h = v∥·T',w>1e-12?Math.abs(p.vpar)*2*Math.PI/w:Infinity,'м']]:[]),
        ['сила Лоренца F = qvB',Math.abs(p.q*1e-9)*speed*p.B*1e9,'нН'],
        ['направление',p.q>0?1:0,p.q>0?'по часовой':'против часовой']];
    }
    if(p.scene==='wire'){
      const mu0=1.2566e-6, r=1;
      return [['ток I',p.I,'А'],['поле на r=1: B=μ₀I/2πr',mu0*Math.abs(p.I)/(2*Math.PI*r)*1e6,'мкТл'],
        ['направление поля','','правило правой руки']];
    }
    const F=Math.abs(p.I)*p.wireLen*p.B;
    return [['ток I',p.I,'А'],['длина L',p.wireLen,'м'],['поле B',p.B,'Тл'],
      ['сила F = BIL',F,'Н'],['направление',p.I>0?1:0,p.I>0?'вверх':'вниз']];
  },
  graphs:[],
  presets:[
    {name:'Заряд по окружности в поле',values:{scene:'lorentz',B:0.5,q:5,m:1,v0:3}},
    {name:'Сильнее поле — меньше радиус',values:{scene:'lorentz',B:1.5,q:5,m:1,v0:3}},
    {name:'Отрицательный заряд — в другую сторону',values:{scene:'lorentz',B:0.5,q:-5,m:1,v0:3}},
    {name:'Поле провода с током',values:{scene:'wire',I:5,B:0.5}},
    {name:'Сила на проводник F = BIL',values:{scene:'force',I:5,wireLen:2,B:0.5}},
    {name:'В объёме: скорость под углом к полю — спираль',values:{scene:'lorentz',B:0.5,q:5,m:1,v0:3,d3:true,vpar:1.5}},
    {name:'В объёме: кольца поля вокруг провода',values:{scene:'wire',I:5,d3:true}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-70)/(10*PX_PER_M),(H-70)/(9*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  /* провод с током в объёме: силовые линии — кольца вокруг провода на
     любой высоте, направление — по правилу правой руки (большой палец по току) */
  wire3(ctx,s,v,p){
    const dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const pr=v.p3(), dir=p.I>=0?1:-1, ph=s.t*0.8*dir;
    const ring=(r,z)=>{ ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.6); ctx.globalAlpha=.75; ctx.beginPath();
      for(let i=0;i<=72;i++){ const a=i/72*2*Math.PI, e=pr(r*Math.cos(a),r*Math.sin(a),z); i?ctx.lineTo(e[0],e[1]):ctx.moveTo(e[0],e[1]); } ctx.stroke(); ctx.globalAlpha=1;
      for(let j=0;j<3;j++){ const a=ph+j*2*Math.PI/3, a2=a+dir*0.25, e1=pr(r*Math.cos(a),r*Math.sin(a),z), e2=pr(r*Math.cos(a2),r*Math.sin(a2),z); v.arrow(ctx,e1[0],e1[1],e2[0],e2[1],sec); } };
    for(const z of [-2.4,-0.6,1.2]) for(const r of [0.9,1.8,2.7]) ring(r,z);
    // провод и ток
    const a=pr(0,0,-3.6), b=pr(0,0,3.0);
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(5); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
    for(const z of [-3,-1.5,0,1.5]){ const e1=pr(0,0,z), e2=pr(0,0,z+0.6*dir); v.arrow(ctx,e1[0],e1[1],e2[0],e2[1],dang); }
    v.text(ctx,`I = ${p.I} А`,b[0]+0.2,b[1],dang,11,'left',true);
    const mu0=1.2566e-6;
    v.text(ctx,'силовые линии — кольца вокруг провода на любой высоте',0,-4.3,ink,10,'center',true);
    v.text(ctx,`правая рука: большой палец по току — пальцы по B;  B = μ₀I/2πr = ${(mu0*Math.abs(p.I)/(2*Math.PI)*1e6).toFixed(2)} мкТл при r = 1 м`,0,-4.7,ink3,9,'center');
  },
  /* объёмный вид: B вверх по оси z, спираль вокруг неё; камера следует за частицей по высоте */
  draw3(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const pr=v.p3(), R=this.radius(p), k=isFinite(R)?Math.min(1,2.4/R):1;
    const sp=Math.hypot(s.vx,s.vy)||1, qm=Math.sign(p.q)||1;
    const fx=qm*s.vy/sp, fy=-qm*s.vx/sp;                 // к оси спирали
    const cx=s.x+(isFinite(R)?R*fx:0), cy=s.y+(isFinite(R)?R*fy:0);
    const P=(x,y,z)=>pr((x-cx)*k,(y-cy)*k,(z-s.z)*k+0.8);
    // поле: вертикальные стрелки
    if(p.field){ for(const X of [-3,0,3]) for(const Y of [-3,0,3]){ if(!X&&!Y) continue;
      const a=pr(X,Y,-3.6), b=pr(X,Y,2.6); ctx.globalAlpha=.35; v.arrow(ctx,a[0],a[1],b[0],b[1],ink3); ctx.globalAlpha=1; }
      const q=pr(3,3,2.9); v.text(ctx,'B',q[0],q[1],ink3,12,'center',true); }
    // ось спирали
    { const a=pr(0,0,-3.6), b=pr(0,0,2.6); ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
      ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); }
    // след-спираль
    if(p.trail&&s.trail.length>1){ ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.8);
      let prev=null; s.trail.forEach((q,i)=>{ const e=P(q[0],q[1],q[2]||0); if(Math.abs((q[2]-s.z)*k)>4.4){ prev=null; return; }
        if(prev){ ctx.globalAlpha=0.3+0.7*i/s.trail.length; ctx.lineWidth=v.lw(2.2); ctx.beginPath(); ctx.moveTo(prev[0],prev[1]); ctx.lineTo(e[0],e[1]); ctx.stroke(); } prev=e; });
      ctx.globalAlpha=1; }
    // частица, скорость, сила
    const o=P(s.x,s.y,s.z), vz=p.vpar||0, vn=Math.hypot(s.vx,s.vy,vz)||1;
    const ve=P(s.x+s.vx/vn*1.3/k,s.y+s.vy/vn*1.3/k,s.z+vz/vn*1.3/k); v.arrow(ctx,o[0],o[1],ve[0],ve[1],meas); v.text(ctx,'v',ve[0]+0.15,ve[1]+0.15,meas,11,'left',true);
    const fe=P(s.x+fx*0.9/k,s.y+fy*0.9/k,s.z); v.arrow(ctx,o[0],o[1],fe[0],fe[1],dang); v.text(ctx,'F',fe[0]+0.15,fe[1]+0.15,dang,11,'left',true);
    ctx.fillStyle=p.q>0?dang:acc; ctx.beginPath(); ctx.arc(o[0],o[1],v.lw(7),0,7); ctx.fill();
    const w=Math.abs(this.omega(p)), h=w>1e-12?Math.abs(vz)*2*Math.PI/w:0;
    v.text(ctx,`F = qv×B лежит в плоскости, поперёк поля: вдоль B скорость не меняется`,0,-4.1,ink,10,'center',true);
    v.text(ctx,vz?`окружность R = ${isFinite(R)?R.toFixed(2):'∞'} м вытянулась в спираль с шагом h = v∥T = ${h.toFixed(2)} м`:'v∥ = 0 — движение по окружности',0,-4.5,ink3,10,'center');
    if(k<0.999) v.text(ctx,`масштаб по радиусу уменьшен в ${(1/k).toFixed(1)} раза`,0,-4.9,ink3,9,'center');
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    if(p.scene==='lorentz' && p.d3) return this.draw3(ctx,s,v,p);
    if(p.scene==='wire' && p.d3) return this.wire3(ctx,s,v,p);
    /* фоновое поле B. У заряда q > 0, идущего по часовой, поле смотрит к нам
       (⊙): F = qv×B указывает в центр. До 3.3.0 здесь стоял ⊗ при том же
       направлении обхода — знак не сходился. У проводника с током, наоборот,
       сила «вверх» при токе вправо — это поле от нас (⊗). */
    if(p.field){
      const toUs=p.scene==='lorentz';
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1);
      for(let x=-5;x<=5;x+=1.4) for(let y=-4;y<=4;y+=1.4){
        v.outOfPlane(ctx,x,y,toUs,ink3,v.lw(4));
      }
      v.label(ctx,toUs?'B ⊙ (из экрана, к нам)':'B ⊗ (в плоскость экрана)',-5,-4,0,-8,ink3);
    }
    if(p.scene==='lorentz'){
      // след
      if(p.trail&&s.trail.length>1){ ctx.strokeStyle=acc; ctx.globalAlpha=.4; ctx.lineWidth=v.lw(1.5);
        ctx.beginPath(); s.trail.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke(); ctx.globalAlpha=1; }
      // частица
      ctx.fillStyle=p.q>0?dang:acc; ctx.beginPath(); ctx.arc(s.x,s.y,0.22,0,7); ctx.fill();
      v.label(ctx,`q = ${p.q} нКл`,s.x,s.y,10,-8,p.q>0?dang:acc);
      // скорость
      const sp=Math.hypot(s.vx,s.vy);
      if(sp>1e-6) v.arrow(ctx,s.x,s.y,s.x+s.vx/sp*1.2,s.y+s.vy/sp*1.2,meas);
      v.label(ctx,'v',s.x+s.vx/sp*1.2,s.y+s.vy/sp*1.2,6,0,meas);
      // сила Лоренца (перпендикулярно v, к центру)
      const qm=Math.sign(p.q);
      const fx=qm*s.vy, fy=-qm*s.vx, fn=Math.hypot(fx,fy)||1;
      v.arrow(ctx,s.x,s.y,s.x+fx/fn*0.9,s.y+fy/fn*0.9,dang);
      v.label(ctx,'F',s.x+fx/fn*0.9,s.y+fy/fn*0.9,6,0,dang);
    }
    else if(p.scene==='wire'){
      // провод перпендикулярно экрану в центре — ток из экрана (⊙) если I>0
      v.outOfPlane(ctx,0,0,p.I>0,dang,v.lw(9));
      v.label(ctx,`провод, ток I = ${p.I} А`,0,0,12,-12,dang);
      // концентрические силовые линии поля
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.4); ctx.globalAlpha=.6;
      for(let r=0.8;r<=4;r+=0.8){
        ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.stroke();
        // стрелка направления (правило правой руки)
        const dir=p.I>0?1:-1;
        const ax=r, ay=0, tx=ax, ty=ay-0.25*dir;
        v.arrow(ctx,ax,ay+0.01,ax+0.35*dir,ay,sec);
      }
      ctx.globalAlpha=1;
      v.label(ctx,'силовые линии — концентрические окружности',0,-4.2,-70,0,ink3);
    }
    else {
      // проводник (горизонтальный) в поле, сила BIL вертикально
      const L=p.wireLen;
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(5);
      ctx.beginPath(); ctx.moveTo(-L,0); ctx.lineTo(L,0); ctx.stroke();
      v.label(ctx,`проводник L = ${L} м, ток I = ${p.I} А`,0,0,-56,-14,acc);
      // ток стрелкой
      v.arrow(ctx,-L*0.3,0,L*0.3,0,dang);
      // сила F = BIL перпендикулярно (вверх при I>0)
      const F=Math.abs(p.I)*L*p.B, dir=p.I>0?1:-1, fl=Math.min(3,0.5+F*0.4);
      v.arrow(ctx,0,0,0,dir*fl,dang);
      v.label(ctx,`F = BIL = ${F.toFixed(2)} Н`,0,dir*fl,8,0,dang);
    }
  }
}
,

/* ================== ЗАМКНУТАЯ ЦЕПЬ С БАТАРЕЕЙ ================= */
battery:{
  title:'Замкнутая цепь с батареей',
  /* Сцена — схема цепи: метров на ней нет. Поэтому ни осей с числами, ни
     надписи «сетка N м». */
  schema:true,
  pageRects:[[0,0,.62,1],[.62,0,1,.52],[.62,.52,1,1]],   // на телефоне — по частям, панели стоят вплотную
  params:[
    {key:'topo',label:'Схема',type:'select',default:'series',
     options:[{v:'series', t:'R + C последовательно (RC-заряд)'},
              {v:'twoR',   t:'Два резистора последовательно'},
              {v:'parR',   t:'Два резистора параллельно'}]},
    {key:'U', label:'ЭДС батареи',unit:'В',min:1,max:50,step:1,default:12},
    {key:'R1',label:'Сопротивление R₁',unit:'кОм',min:0.1,max:20,step:0.1,default:10},
    {key:'R2',label:'Сопротивление R₂',unit:'кОм',min:0.1,max:20,step:0.1,default:3},
    // τ = R·C: кОм·мкФ даёт миллисекунды. При 10 кОм и 47 мкФ это 0,47 с —
    // заряд успевает нарисоваться на глазах и совпадает с секундомером.
    {key:'C1',label:'Ёмкость C₁',unit:'мкФ',min:0.1,max:200,step:0.1,default:47},
    {type:'group',label:'Показывать'},
    {key:'flow',  label:'Движение тока',type:'check',default:true},
    {key:'reset', label:'Сбросить заряд',type:'check',default:false}
  ],
  /* Собственный MNA-решатель (метод Гаусса с выбором главного элемента).
     Раньше он брался из конструктора цепей; конструкторы удалены, поэтому
     решатель теперь живёт здесь и ни от чего не зависит. */
  solveLinear(A,b){ return (()=>{
    const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
    for(let col=0;col<n;col++){ let piv=col; for(let r=col+1;r<n;r++) if(Math.abs(M[r][col])>Math.abs(M[piv][col]))piv=r;
      if(Math.abs(M[piv][col])<1e-12)continue; [M[col],M[piv]]=[M[piv],M[col]];
      for(let r=0;r<n;r++){ if(r===col)continue; const f=M[r][col]/M[col][col]; for(let cc=col;cc<=n;cc++)M[r][cc]-=f*M[col][cc]; } }
    return M.map((row,i)=>Math.abs(M[i][i])<1e-12?0:row[n]/M[i][i]); })();
  },
  build(p){
    const R1=p.R1*1e3,R2=p.R2*1e3,C1=p.C1*1e-6,U=p.U;
    if(p.topo==='series') return {nNodes:3,comps:[{type:'R',n1:1,n2:2,value:R1,id:'R1'},{type:'C',n1:2,n2:0,value:C1,id:'C1'}],vsrc:[{n1:1,n2:0,value:U}]};
    if(p.topo==='twoR')   return {nNodes:3,comps:[{type:'R',n1:1,n2:2,value:R1,id:'R1'},{type:'R',n1:2,n2:0,value:R2,id:'R2'}],vsrc:[{n1:1,n2:0,value:U}]};
    return {nNodes:2,comps:[{type:'R',n1:1,n2:0,value:R1,id:'R1'},{type:'R',n1:1,n2:0,value:R2,id:'R2'}],vsrc:[{n1:1,n2:0,value:U}]};
  },
  stamp(net,dt,capV){
    const {nNodes,comps,vsrc}=net,nV=vsrc.length,sz=(nNodes-1)+nV;
    const G=Array.from({length:sz},()=>new Array(sz).fill(0)),I=new Array(sz).fill(0),ni=n=>n-1;
    for(const c of comps){
      if(c.type==='R'){ const g=1/c.value,a=c.n1,b=c.n2; if(a>0)G[ni(a)][ni(a)]+=g; if(b>0)G[ni(b)][ni(b)]+=g; if(a>0&&b>0){G[ni(a)][ni(b)]-=g;G[ni(b)][ni(a)]-=g;} }
      else if(c.type==='C'){ const geq=c.value/dt,a=c.n1,b=c.n2,vp=capV[c.id]||0; if(a>0)G[ni(a)][ni(a)]+=geq; if(b>0)G[ni(b)][ni(b)]+=geq; if(a>0&&b>0){G[ni(a)][ni(b)]-=geq;G[ni(b)][ni(a)]-=geq;} const ieq=geq*vp; if(a>0)I[ni(a)]+=ieq; if(b>0)I[ni(b)]-=ieq; }
    }
    vsrc.forEach((vs,k)=>{ const row=(nNodes-1)+k,a=vs.n1,b=vs.n2; if(a>0){G[ni(a)][row]+=1;G[row][ni(a)]+=1;} if(b>0){G[ni(b)][row]-=1;G[row][ni(b)]-=1;} I[row]=vs.value; });
    const x=this.solveLinear(G,I),volts=new Array(nNodes).fill(0); for(let nn=1;nn<nNodes;nn++)volts[nn]=x[ni(nn)];
    return {volts,isrc:-x[sz-vsrc.length]};
  },
  init(p){ const net=this.build(p); const capV={}; for(const c of net.comps) if(c.type==='C')capV[c.id]=0;
    return {t:0,capV,volts:new Array(net.nNodes).fill(0),isrc:0,flow:0,event:null,__stop:null}; },
  step(s,dt,p){
    if(p.reset){ const net=this.build(p); for(const c of net.comps) if(c.type==='C')s.capV[c.id]=0; }
    /* Схему продвигаем НАСТОЯЩИМ шагом времени. Раньше здесь стояло dt·0,02 —
       «чтобы заряд наползал плавнее», но тогда конденсатор заряжался в 50 раз
       медленнее показанной тут же постоянной времени τ = RC, и секундомер на
       сцене противоречил панели. Плавность обеспечивается не подменой времени,
       а номиналами: при R = 10 кОм и C = 47 мкФ τ = 0,47 с — как раз десятки
       кадров на глаз. */
    const net=this.build(p), h=dt, r=this.stamp(net,h,s.capV);
    s.volts=r.volts; s.isrc=r.isrc;
    for(const c of net.comps) if(c.type==='C')s.capV[c.id]=r.volts[c.n1]-r.volts[c.n2];
    // скорость точек тока растёт с током, но не бесконечно: от 0,1 до 3 ед./с
    const sp=I_=>Math.sign(I_)*Math.min(3,1.2*Math.log10(1+Math.abs(I_)*1000*20));
    s.flow+=sp(r.isrc)*dt; s.t+=dt;
    if(p.topo==='parR'){ const c1=net.comps[0], c2=net.comps[1];
      s.ph1=(s.ph1||0)+sp((r.volts[c1.n1]-r.volts[c1.n2])/c1.value)*dt; s.ph2=(s.ph2||0)+sp((r.volts[c2.n1]-r.volts[c2.n2])/c2.value)*dt; }
    if(p.topo==='series'){ (s.hist||(s.hist=[])).push([s.t,r.isrc*1000,s.capV.C1||0]); if(s.hist.length>900) s.hist.splice(0,s.hist.length-900); }
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt;
    if(p.topo==='series'){
      const tau=p.R1*p.C1/1000, I0=p.U/p.R1, h=s.hist||[];
      const pts=h.map(r=>[r[0],r[1]]);
      return {lines:[{t:`τ = RC = ${F(p.R1)} кОм·${F(p.C1)} мкФ = ${F(tau)} с`,c:'theory'},
        {t:`I = (ℰ/R)exp(−t/τ) = ${F(I0)}·exp(−${F(s.t/tau)}) = ${F(I0*Math.exp(-s.t/tau))} мА`,c:'theory'},
        {t:`расчёт цепи: I = ${F(s.isrc*1000)} мА, Uc = ${F(s.capV.C1||0)} В`,c:'live'}],
        plots:[{title:'ток зарядки I(t), мА',xl:'t, с',x0:0,x1:Math.max(5*tau,s.t),y0:0,y1:I0*1.1,dot:[s.t,s.isrc*1000],
          series:[{f:t=>I0*Math.exp(-t/tau),kind:'theory'},{pts,kind:'live'}]}]};
    }
    const net=this.build(p), lines=[{t:`ЭДС ${F(p.U)} В, ток батареи ${F(s.isrc*1000)} мА`,c:'live'}];
    let P=0;
    for(const c of net.comps) if(c.type==='R'){ const V=Math.abs(s.volts[c.n1]-s.volts[c.n2]); P+=V*V/c.value; lines.push({t:`${c.id}: U = ${F(V)} В, I = U/R = ${F(V/c.value*1000)} мА`,c:'theory'}); }
    lines.push({t:`ΣU²/R = ${F(P*1000)} мВт = ℰI = ${F(p.U*s.isrc*1000)} мВт`,c:'ink'});
    return {lines,plots:[]};
  },
  readouts(s,p){
    const net=this.build(p);
    const out=[['t',s.t,'с'],['ЭДС батареи',p.U,'В'],['ток батареи I',s.isrc*1000,'мА']];
    for(const c of net.comps){
      if(c.type==='R'){ const Vd=Math.abs(s.volts[c.n1]-s.volts[c.n2]); out.push([`${c.id}: ток`,Vd/c.value*1000,'мА'],[`${c.id}: U`,Vd,'В']); }
      if(c.type==='C'){ out.push([`${c.id}: заряд U`,s.capV[c.id],'В'],[`${c.id}: энергия`,0.5*c.value*s.capV[c.id]**2*1e6,'мкДж']); }
    }
    if(p.topo==='series') out.push(['τ = RC',p.R1*p.C1,'мс']);
    return out;
  },
  graphs:[
    {label:'Ток батареи',unit:'мА',series:['I'],get(s,p){ return [s.isrc*1000,null]; }},
    {label:'Напряжение на C',unit:'В',series:['U(C)'],get(s,p){ const k=Object.keys(s.capV); return [k.length?s.capV[k[0]]:0,null]; }}
  ],
  presets:[
    {name:'RC-заряд от батареи (τ = 0,47 с)',values:{topo:'series',U:12,R1:10,C1:47}},
    {name:'Быстрый заряд: τ = 47 мс',values:{topo:'series',U:12,R1:1,C1:47}},
    {name:'Два резистора последовательно',values:{topo:'twoR',U:12,R1:2,R2:3}},
    {name:'Два резистора параллельно',values:{topo:'parR',U:12,R1:2,R2:3}}
  ],
  textRef:34,
  fit(p,vp){ return fitWithCaption(vp,16,8.6,0,0,[],20); },
  /* Слева — схема с приборами, справа — то, что из неё следует:
     для RC — графики I(t) и U_C(t) с теорией, для двух резисторов —
     столбики законов Кирхгофа (напряжения складываются или токи делятся). */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const net=this.build(p), I=s.isrc*1000, xL=-7.4, xR=-0.6, yT=3.2, yB=-3.2;
    const Vd=(c)=>Math.abs(s.volts[c.n1]-s.volts[c.n2]), fmt=(x,d)=>numberOnScene(x,d==null?3:d).replace('.',',');
    if(p.flow){ // точки тока — под элементами
      if(p.topo==='parR'){ const xa=-3.6, c1=net.comps[0], c2=net.comps[1];
        if(Math.abs(I)>1e-4){ ART.flowDots(ctx,v,[[xL,-0.45],[xL,yT],[xa,yT]],s.flow,dang); ART.flowDots(ctx,v,[[xa,yB],[xL,yB],[xL,-0.45]],s.flow,dang);
          ART.flowDots(ctx,v,[[xa,yT],[xa,yB]],s.ph1||0,dang); ART.flowDots(ctx,v,[[xa,yT],[xR,yT],[xR,yB],[xa,yB]],s.ph2||0,dang); } }
      else if(Math.abs(I)>0.01*p.U/p.R1) ART.flowDots(ctx,v,[[xL,-0.45],[xL,yT],[xR,yT],[xR,yB],[xL,yB],[xL,-0.45]],s.flow,dang);
    }
    // батарея слева, «+» сверху; амперметр в общей ветви
    ART.cell(ctx,v,xL,0.45,xL,-0.45,{label:`ℰ = ${p.U} В`,side:-1});   // подпись внутрь цепи: слева — край кадра
    ART.wire(ctx,v,[[xL,0.45],[xL,yT],[xL+1.0,yT]]);
    ART.meterSym(ctx,v,xL+1.5,yT,'A',`${fmt(I)} мА`,{ry:0.78});
    ART.wire(ctx,v,[[xL+1.92,yT],[xL+2.4,yT]]);
    let flowPaths=[];
    if(p.topo==='parR'){
      const xa=-3.6, xb=xR, c1=net.comps[0], c2=net.comps[1], I1=Vd(c1)/c1.value*1000, I2=Vd(c2)/c2.value*1000;
      ART.wire(ctx,v,[[xL+2.4,yT],[xb,yT],[xb,1.1]]); ART.wire(ctx,v,[[xa,yT],[xa,1.1]]);
      ART.resistor(ctx,v,xa,1.1,xa,-1.1,{label:`R₁ = ${p.R1} кОм`,side:-1});
      ART.resistor(ctx,v,xb,1.1,xb,-1.1,{label:`R₂ = ${p.R2} кОм`,side:1});
      ART.wire(ctx,v,[[xa,-1.1],[xa,yB]]); ART.wire(ctx,v,[[xb,-1.1],[xb,yB],[xL,yB],[xL,-0.45]]);
      ART.node(ctx,v,xa,yT); ART.node(ctx,v,xa,yB);
      v.text(ctx,`I₁ = ${fmt(I1)} мА`,xa-0.3,-1.75,dang,10,'right');
      v.text(ctx,`I₂ = ${fmt(I2)} мА`,xb+0.3,-1.75,dang,10,'left');
      flowPaths=[[[xL,-0.45],[xL,yT],[xa,yT]],[[xa,yT],[xa,yB]],[[xa,yT],[xb,yT],[xb,yB],[xa,yB]],[[xa,yB],[xL,yB],[xL,-0.45]]];
      // справа: ток делится, напряжение одно
      const bx=2.4, bw=4.9, Imax=Math.max(I,1e-9);
      v.text(ctx,'Узел: ток делится между ветвями',bx,3.25,ink,11,'left',true);
      const bar=(y,val,col,txt)=>{ const w=bw*Math.max(0,val)/Imax; ctx.fillStyle=col; ctx.globalAlpha=.85; ctx.fillRect(bx,y-0.22,w,0.44); ctx.globalAlpha=1; v.text(ctx,txt,bx,y+0.5,ink,10,'left'); };
      bar(2.0,I,dang,`I = ${fmt(I)} мА (через батарею)`);
      bar(0.8,I1,acc,`I₁ = U/R₁ = ${fmt(I1)} мА`);
      bar(-0.4,I2,acc,`I₂ = U/R₂ = ${fmt(I2)} мА`);
      ctx.fillStyle=acc; ctx.globalAlpha=.45; ctx.fillRect(bx,-1.82,bw*I1/Imax,0.44); ctx.fillRect(bx+bw*I1/Imax,-1.82,bw*I2/Imax,0.44); ctx.globalAlpha=1;
      v.text(ctx,'I₁ + I₂ = I — заряд в узле не копится',bx,-1.1,meas,10,'left',true);
      v.text(ctx,`на обоих резисторах одно напряжение U = ${fmt(Vd(c1))} В`,bx,-2.7,ink3,10,'left');
      v.text(ctx,`R = R₁R₂/(R₁+R₂) = ${fmt(p.R1*p.R2/(p.R1+p.R2))} кОм`,bx,-3.3,ink3,10,'left');
    } else {
      const c1=net.comps[0], c2=net.comps[1];
      ART.wire(ctx,v,[[xL+2.4,yT],[-4.6,yT]]);
      ART.resistor(ctx,v,-4.6,yT,-2.4,yT,{label:`R₁ = ${p.R1} кОм`,side:1});
      ART.wire(ctx,v,[[-2.4,yT],[xR,yT],[xR,1.0]]);
      if(p.topo==='series') ART.capacitorSym(ctx,v,xR,1.0,xR,-1.0,{label:`C = ${p.C1} мкФ`,side:1,plate:0.6});
      else ART.resistor(ctx,v,xR,1.0,xR,-1.0,{label:`R₂ = ${p.R2} кОм`,side:1});
      ART.wire(ctx,v,[[xR,-1.0],[xR,yB],[xL,yB],[xL,-0.45]]);
      // вольтметры: над R₁ и левее второго элемента
      ART.wire(ctx,v,[[-4.6,yT],[-4.6,yT-1.1],[-4.0,yT-1.1]],ink3); ART.wire(ctx,v,[[-2.4,yT],[-2.4,yT-1.1],[-3.0,yT-1.1]],ink3);
      ART.meterSym(ctx,v,-3.5,yT-1.1,'V',`U₁ = ${fmt(Vd(c1))} В`,{ry:-0.78,r:0.38});
      ART.wire(ctx,v,[[xR,1.0],[xR-1.3,1.0],[xR-1.3,0.42]],ink3); ART.wire(ctx,v,[[xR,-1.0],[xR-1.3,-1.0],[xR-1.3,-0.42]],ink3);
      ART.meterSym(ctx,v,xR-1.3,0,'V','',{r:0.38});
      v.text(ctx,`U₂ = ${fmt(p.topo==='series'?(s.capV.C1||0):Vd(c2))} В`,xR-1.85,0,meas,11,'right',true);
      if(p.topo==='series'){ // заряд на обкладках: число знаков растёт с напряжением
        const n=Math.round(4*Math.min(1,(s.capV.C1||0)/p.U));
        if(n) { v.text(ctx,'+'.repeat(n),xR+0.75,0.66,dang,10,'left',true); v.text(ctx,'−'.repeat(n),xR+0.75,-0.66,acc,10,'left',true); }
      }
      flowPaths=[[xL,-0.45],[xL,yT],[xR,yT],[xR,yB],[xL,yB],[xL,-0.45]];
      if(p.topo==='series'){
        const tau=p.R1*p.C1/1000, T=Math.max(5*tau,0.05), Uc=s.capV.C1||0, h=s.hist||[];
        const P1=ART.plot(ctx,v,{x:2.9,y:0.8,w:4.6,h:2.1,x0:0,x1:T,y0:0,y1:p.U/(p.R1)*1.1,xl:'t, с',yl:'I, мА',title:'ток падает',
          series:[{f:t=>p.U/p.R1*Math.exp(-t/tau),color:ink3,dash:true},{pts:h.map(q=>[q[0],q[1]]),color:dang}],
          marks:[{x:tau,label:'τ',color:meas}],dots:[{x:Math.min(s.t,T),y:I,color:dang}]});
        ART.plot(ctx,v,{x:2.9,y:-3.1,w:4.6,h:2.1,x0:0,x1:T,y0:0,y1:p.U*1.1,xl:'t, с',yl:'U_C, В',title:'конденсатор заряжается',
          series:[{f:t=>p.U*(1-Math.exp(-t/tau)),color:ink3,dash:true},{pts:h.map(q=>[q[0],q[2]]),color:sec}],
          marks:[{x:tau,label:'τ = RC',color:meas}],dots:[{x:Math.min(s.t,T),y:Uc,color:sec}]});
        v.text(ctx,`за τ = ${fmt(tau)} с — до 63 % ℰ`,2.9,-3.95,ink3,10,'left');
      } else {
        const U1=Vd(c1), U2=Vd(c2), bx=2.4, bw=4.9;
        v.text(ctx,'Последовательно: напряжения складываются',bx,3.25,ink,11,'left',true);
        const bar=(y,val,col,txt)=>{ ctx.fillStyle=col; ctx.globalAlpha=.85; ctx.fillRect(bx,y-0.22,bw*val/p.U,0.44); ctx.globalAlpha=1; v.text(ctx,txt,bx,y+0.5,ink,10,'left'); };
        bar(2.0,p.U,dang,`ℰ = ${p.U} В`);
        ctx.fillStyle=acc; ctx.globalAlpha=.85; ctx.fillRect(bx,0.58,bw*U1/p.U,0.44); ctx.globalAlpha=.5; ctx.fillRect(bx+bw*U1/p.U,0.58,bw*U2/p.U,0.44); ctx.globalAlpha=1;
        v.text(ctx,`U₁ = ${fmt(U1)} В   +   U₂ = ${fmt(U2)} В   =   ℰ`,bx,1.3,ink,10,'left');
        v.text(ctx,`ток один на всю цепь: I = ℰ/(R₁+R₂) = ${fmt(I)} мА`,bx,-0.4,meas,10,'left',true);
        v.text(ctx,'напряжение делится пропорционально сопротивлениям:',bx,-1.3,ink3,10,'left');
        v.text(ctx,`U₁ : U₂ = R₁ : R₂ = ${fmt(p.R1/p.R2)}`,bx,-1.85,ink3,10,'left');
      }
    }
  }

}
,

/* ================== ГЛ.18: ЗАКОН АМПЕРА И КОНФИГУРАЦИИ ТОКОВ ================= */
ampere:{
  title:'Закон Ампера: поля токов',
  /* Время здесь ни на что не влияет: показания и графики от него не
     зависят. Движение на сцене — иллюстрация процесса, а не его ход во
     времени, поэтому часы, шкала времени и графики по времени скрыты. */
  timeless:true,
  params:[
    {key:'scene',label:'Конфигурация',type:'select',default:'wire',
     options:[{v:'wire',  t:'Прямой провод: B = μ₀I/2πr'},
              {v:'two',   t:'Два провода: притяжение и отталкивание'},
              {v:'solen', t:'Соленоид: однородное поле внутри'}]},
    {key:'I1',label:'Ток I₁',unit:'А',min:-20,max:20,step:0.5,default:10},
    {key:'I2',label:'Ток I₂ (второй провод)',unit:'А',min:-20,max:20,step:0.5,default:10},
    {key:'d', label:'Расстояние между проводами',unit:'м',min:0.5,max:8,step:0.1,default:3},

    {type:'group',label:'Соленоид'},
    {key:'N',label:'Число витков N',min:4,max:40,step:1,default:16},
    {key:'L',label:'Длина соленоида L',unit:'м',min:2,max:10,step:0.5,default:7},

    {type:'group',label:'Контур Ампера (пробный)'},
    {key:'ar',label:'Радиус контура r',unit:'м',min:0.4,max:6,step:0.1,default:2},

    {type:'group',label:'Показывать'},
    {key:'lines', label:'Силовые линии поля',type:'check',default:true},
    {key:'loop',  label:'Контур Ампера и поток',type:'check',default:true},
    {key:'forceV',label:'Силы между проводами',type:'check',default:true}
  ],
  mu0:4*Math.PI*1e-7,
  /* поле прямого провода на расстоянии r (Тл) */
  Bwire(I,r){ return this.mu0*I/(2*Math.PI*Math.max(r,0.02)); },
  /* поле соленоида внутри: B = μ₀·n·I, n = N/L */
  Bsolen(p){ return this.mu0*(p.N/p.L)*p.I1; },
  /* сила на единицу длины между параллельными токами: F/L = μ₀I₁I₂/(2πd) */
  Fpair(p){ return this.mu0*p.I1*p.I2/(2*Math.PI*Math.max(p.d,0.02)); },
  /* положения проводов */
  wires(p){
    if(p.scene==='wire')  return [{x:0,y:0,I:p.I1}];
    if(p.scene==='two')   return [{x:-p.d/2,y:0,I:p.I1},{x:p.d/2,y:0,I:p.I2}];
    return [];
  },
  /* суммарное поле в точке (вектор), от всех проводов; для соленоида — однородное внутри */
  fieldAt(p,x,y){
    if(p.scene==='solen'){
      const halfL=p.L/2, R=1.3;
      const inside = Math.abs(x)<halfL && Math.abs(y)<R;
      return inside?{Bx:this.Bsolen(p),By:0,mag:Math.abs(this.Bsolen(p))}:{Bx:0,By:0,mag:0};
    }
    let Bx=0,By=0;
    for(const w of this.wires(p)){
      const dx=x-w.x, dy=y-w.y, r=Math.hypot(dx,dy);
      if(r<0.03) continue;
      const B=this.Bwire(w.I,r);          // направление: по правилу правой руки (⊙ ток на нас)
      Bx+= -B*dy/r; By+= B*dx/r;
    }
    return {Bx,By,mag:Math.hypot(Bx,By)};
  },
  /* численная циркуляция ∮B·ds по окружности радиуса ar вокруг центра —
     должна равняться μ₀·Iохв (закон Ампера) и НЕ зависеть от радиуса */
  circulation(p){
    const N=360, R=p.ar; let sum=0;
    for(let i=0;i<N;i++){
      const a=(i+0.5)/N*2*Math.PI, x=R*Math.cos(a), y=R*Math.sin(a);
      const B=this.fieldAt(p,x,y);
      const tx=-Math.sin(a), ty=Math.cos(a);        // касательная (обход против часовой)
      sum+=(B.Bx*tx+B.By*ty)*(2*Math.PI*R/N);
    }
    return sum;
  },
  Ienc(p){ let I=0; for(const w of this.wires(p)) if(Math.hypot(w.x,w.y)<p.ar) I+=w.I; return I; },
  init(p){ return {t:0,event:null,__stop:null}; },
  step(s,dt,p){ s.t+=dt; },
  anchors(s,p){ const w=this.wires(p); return w.length?w.map(q=>({x:q.x,y:q.y})):[{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt, mu=this.mu0;
    if(p.scene==='solen'){
      const B=this.Bsolen(p);
      return {lines:[{t:`B = μ₀(N/L)I = 1,257·${F(p.N/p.L)}·${F(p.I1)} = ${F(B*1e6)} мкТл`,c:'theory'},
        {t:'внутри поле однородно, снаружи ≈ 0',c:'ink'}],
        plots:[{title:'поле внутри B(I), мкТл',xl:'I, А',x0:-20,x1:20,dot:[p.I1,B*1e6],
          series:[{f:i=>mu*(p.N/p.L)*i*1e6,kind:'theory'}]}]};
    }
    const circ=this.circulation(p), Ie=this.Ienc(p);
    const lines=[{t:`∮B·dl = ${F(circ*1e6)} мкТл·м (сумма по 360 точкам)`,c:'live'},
      {t:`μ₀Iохв = 1,257·${F(Ie)} = ${F(mu*Ie*1e6)} мкТл·м`,c:'theory'}];
    if(p.scene==='two') lines.push({t:`F/L = μ₀I₁I₂/(2πd) = ${F(this.Fpair(p)*1e6)} мкН/м`,c:'theory'});
    return {lines, plots:[{title:'циркуляция от радиуса контура, мкТл·м',xl:'r, м',x0:0.4,x1:6,dot:[p.ar,circ*1e6],
      series:[{f:r=>{ let I=0; for(const w of this.wires(p)) if(Math.hypot(w.x,w.y)<r) I+=w.I; return mu*I*1e6; },kind:'theory'}]}]};
  },
  readouts(s,p){
    if(p.scene==='solen'){
      const B=this.Bsolen(p);
      return [['витков N',p.N,''],['длина L',p.L,'м'],
        ['плотность витков n = N/L',p.N/p.L,'1/м'],['ток I',p.I1,'А'],
        ['поле внутри B = μ₀nI',B*1e6,'мкТл'],['поле снаружи',0,'мкТл (≈0)']];
    }
    const circ=this.circulation(p), Ienc=this.Ienc(p), theory=this.mu0*Ienc;
    const out=[['ток I₁',p.I1,'А'],
      ['B на расстоянии r',this.Bwire(p.I1,p.ar)*1e6,'мкТл'],
      ['радиус контура r',p.ar,'м'],
      ['циркуляция ∮B·ds',circ*1e6,'мкТл·м'],
      ['μ₀·Iохв (закон Ампера)',theory*1e6,'мкТл·м'],
      ['совпадение',Math.abs(circ-theory)<Math.abs(theory)*0.02+1e-12?1:0,'✓']];
    if(p.scene==='two'){
      const F=this.Fpair(p);
      out.push(['ток I₂',p.I2,'А'],['сила на единицу длины F/L',F*1e6,'мкН/м'],
        ['характер',p.I1*p.I2>0?1:0,p.I1*p.I2>0?'притяжение (токи сонаправлены)':'отталкивание']);
    }
    return out;
  },
  graphs:[],
  presets:[
    {name:'Прямой провод и контур Ампера',values:{scene:'wire',I1:10,ar:2}},
    {name:'Контур больше — циркуляция та же',values:{scene:'wire',I1:10,ar:4}},
    {name:'Два тока в одну сторону: притяжение',values:{scene:'two',I1:10,I2:10,d:3}},
    {name:'Встречные токи: отталкивание',values:{scene:'two',I1:10,I2:-10,d:3}},
    {name:'Соленоид: однородное поле',values:{scene:'solen',I1:10,N:16,L:7}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const span=p.scene==='solen'?Math.max(p.L*1.3,10):Math.max(p.d*2.4,p.ar*2.6,10);
    const scale=clamp(Math.min((W-60)/(span*PX_PER_M),(H-60)/(span*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');

    if(p.scene==='solen'){
      const halfL=p.L/2, R=1.3;
      // витки: точки ⊙ сверху (ток на нас) и ⊗ снизу (от нас)
      for(let i=0;i<p.N;i++){
        const x=-halfL+ (i+0.5)*(p.L/p.N);
        v.outOfPlane(ctx,x, R, p.I1>0, dang, v.lw(7));
        v.outOfPlane(ctx,x,-R, p.I1<0, dang, v.lw(7));
      }
      v.label(ctx,`соленоид: N = ${p.N} витков, L = ${p.L} м`,0,R,-56,-16,ink3);
      // однородное поле внутри
      if(p.lines){
        const B=this.Bsolen(p), dir=B>=0?1:-1;
        for(let yy=-R*0.7;yy<=R*0.7;yy+=R*0.7){
          for(let k=0;k<5;k++){
            const x0=-halfL*0.8 + k*(halfL*1.6/5);
            v.arrow(ctx,x0,yy,x0+dir*0.9,yy,sec);
          }
        }
        /* Внутри бегут метки поля — поле однородно, поэтому все идут
           с одинаковой скоростью и строго параллельно оси. */
        {
          const spd=dir*clamp(Math.abs(B)*4e5,0.2,2.5), span=halfL*1.7;
          for(let yy=-R*0.7;yy<=R*0.7;yy+=R*0.35){
            for(let m=0;m<4;m++){
              let u=((s.t*spd/span + m/4)%1+1)%1;
              const x=-span/2+u*span;
              ctx.fillStyle=sec; ctx.globalAlpha=.5;
              ctx.beginPath(); ctx.arc(x,yy,v.lw(1.9),0,7); ctx.fill();
              ctx.globalAlpha=1;
            }
          }
        }
        v.label(ctx,`B = μ₀nI = ${(Math.abs(B)*1e6).toFixed(2)} мкТл (однородно)`,0,0,-70,R*20+22,sec);
        v.label(ctx,'снаружи поля практически нет',0,-R,-56,26,ink3);
      }
      return;
    }

    // силовые линии — концентрические окружности вокруг каждого провода
    if(p.lines){
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.2); ctx.globalAlpha=.5;
      for(const w of this.wires(p)){
        for(let r=0.6;r<=4.2;r+=0.7){
          ctx.beginPath(); ctx.arc(w.x,w.y,r,0,7); ctx.stroke();
          const dir=w.I>0?1:-1;                       // направление обхода
          v.arrow(ctx,w.x+r,w.y,w.x+r,w.y+dir*0.5,sec);
        }
      }
      ctx.globalAlpha=1;
      /* По линиям бегут метки — видно, КУДА закручено поле.
         Скорость пропорциональна току: слабый ток — вялое вращение. */
      for(const w of this.wires(p)){
        const dir=w.I>0?1:-1, spd=dir*clamp(Math.abs(w.I)/10,0.15,2.2);
        for(let r=0.6;r<=4.2;r+=0.7){
          const per=2*Math.PI*r;
          for(let m=0;m<3;m++){
            const a=(s.t*spd*1.1/r + m*2*Math.PI/3);
            const x=w.x+r*Math.cos(a), y=w.y+r*Math.sin(a);
            ctx.fillStyle=sec; ctx.globalAlpha=.75;
            ctx.beginPath(); ctx.arc(x,y,v.lw(2.2),0,7); ctx.fill();
            ctx.globalAlpha=1;
          }
        }
      }
    }
    // контур Ампера
    if(p.loop && p.scene==='wire'){
      const circ=this.circulation(p), Ienc=this.Ienc(p);
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(2.2); ctx.setLineDash([v.lw(6),v.lw(4)]);
      ctx.beginPath(); ctx.arc(0,0,p.ar,0,7); ctx.stroke(); ctx.setLineDash([]);
      // касательные стрелки обхода
      for(let i=0;i<8;i++){ const a=i/8*2*Math.PI, x=p.ar*Math.cos(a), y=p.ar*Math.sin(a);
        v.arrow(ctx,x,y,x-Math.sin(a)*0.5,y+Math.cos(a)*0.5,meas); }
      /* ЖИВОЙ ОБХОД: точка идёт по контуру и на ходу набирает ∮B·ds.
         Пройденная дуга подсвечивается, а счётчик показывает, как сумма
         дорастает ровно до μ₀·Iохв — теорема о циркуляции прямо на глазах. */
      {
        const per=4.5;                                  // секунд на полный обход
        const u=((s.t%per)+per)%per/per;                // доля пройденного пути
        ctx.strokeStyle=meas; ctx.lineWidth=v.lw(3.4); ctx.globalAlpha=.35;
        ctx.beginPath();
        for(let i=0;i<=64;i++){ const a=u*2*Math.PI*i/64;
          const x=p.ar*Math.cos(a), y=p.ar*Math.sin(a);
          i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
        ctx.stroke(); ctx.globalAlpha=1;
        const a=u*2*Math.PI, px=p.ar*Math.cos(a), py=p.ar*Math.sin(a);
        // вектор B в текущей точке — он всюду касателен к контуру
        v.arrow(ctx,px,py,px-Math.sin(a)*0.75,py+Math.cos(a)*0.75,acc);
        ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(px,py,v.lw(4.5),0,7); ctx.fill();
        v.label(ctx,`набрано ${(circ*u*1e6).toFixed(3)} мкТл·м`,px,py,10,-8,meas);
      }
      v.label(ctx,'контур Ампера',0,p.ar,-34,-8,meas);
      v.label(ctx,`за полный обход ∮B·ds = ${(circ*1e6).toFixed(3)} мкТл·м = μ₀·Iохв`,0,-p.ar,-96,20,meas);
      v.label(ctx,`Iохв = ${Ienc.toFixed(1)} А — не зависит от радиуса контура`,0,-p.ar,-86,34,ink3);
    }
    // провода (⊙ / ⊗) — с пульсацией, отражающей ток
    for(const w of this.wires(p)){
      if(Math.abs(w.I)>0.01){
        // ток «дышит»: расходящееся колечко показывает, что заряд течёт непрерывно
        const per=1.6/clamp(Math.abs(w.I)/10,0.3,3);
        const u=((s.t%per)+per)%per/per;
        ctx.strokeStyle=dang; ctx.globalAlpha=(1-u)*0.45; ctx.lineWidth=v.lw(1.6);
        ctx.beginPath(); ctx.arc(w.x,w.y,0.18+u*0.42,0,7); ctx.stroke();
        ctx.globalAlpha=1;
      }
      v.outOfPlane(ctx,w.x,w.y,w.I>0,dang,v.lw(10));
      v.label(ctx,`I = ${w.I} А`,w.x,w.y,-16,-18,dang);
    }
    // силы между проводами
    if(p.forceV && p.scene==='two'){
      const F=this.Fpair(p), attract=p.I1*p.I2>0;
      const fl=Math.min(1.6,0.4+Math.log10(1+Math.abs(F)*1e6)*0.5);
      const s1=attract?1:-1;
      v.arrow(ctx,-p.d/2,-0.6,-p.d/2+s1*fl,-0.6,acc);
      v.arrow(ctx, p.d/2,-0.6, p.d/2-s1*fl,-0.6,acc);
      v.label(ctx,`F/L = ${(Math.abs(F)*1e6).toFixed(2)} мкН/м`,0,-0.6,-40,20,acc);
      v.label(ctx,attract?'токи сонаправлены → притяжение':'токи встречные → отталкивание',0,-0.6,-64,34,ink3);
    }
  }
},

/* ================= ГЛ.18: ЗАКОН БИО–САВАРА (виток с током) ================= */
biot:{
  title:'Закон Био–Савара: виток с током',
  /* Время здесь ни на что не влияет: показания и графики от него не
     зависят. Движение на сцене — иллюстрация процесса, а не его ход во
     времени, поэтому часы, шкала времени и графики по времени скрыты. */
  timeless:true,
  params:[
    {key:'I',label:'Ток в витке I',unit:'А',min:-20,max:20,step:0.5,default:10},
    {key:'R',label:'Радиус витка R',unit:'м',min:0.5,max:4,step:0.1,default:2},
    {key:'turns',label:'Число витков (катушка)',min:1,max:20,step:1,default:1},

    {type:'group',label:'Пробная точка'},
    {key:'px',label:'Положение x (вдоль оси)',unit:'м',min:-8,max:8,step:0.1,default:0},
    {key:'py',label:'Положение y',unit:'м',min:-8,max:8,step:0.1,default:0},

    {type:'group',label:'Показывать'},
    {key:'elems', label:'Вклады элементов dl',type:'check',default:true},
    {key:'axis',  label:'График B на оси',type:'check',default:true}
  ],
  mu0:4*Math.PI*1e-7,
  /* Численное интегрирование Био–Савара по кольцу радиуса R в плоскости, перпендикулярной экрану.
     Виток лежит в плоскости yz, ось витка — x. Считаем поле в точке на плоскости (x,y). */
  Bat(p,x,y){
    const N=240, R=p.R, I=p.I*p.turns, mu=this.mu0;
    let Bx=0,By=0;
    for(let i=0;i<N;i++){
      const a=(i+0.5)/N*2*Math.PI;
      // элемент кольца: положение (0, R cos a, R sin a); dl направлен по касательной
      const sx=0, sy=R*Math.cos(a), sz=R*Math.sin(a);
      const dlx=0, dly=-R*Math.sin(a)*(2*Math.PI/N), dlz=R*Math.cos(a)*(2*Math.PI/N);
      const rx=x-sx, ry=y-sy, rz=0-sz;
      const r=Math.hypot(rx,ry,rz); if(r<0.05) continue;
      // dB = (μ₀/4π)·I·(dl × r)/r³
      const cx=dly*rz-dlz*ry, cy=dlz*rx-dlx*rz;
      const k=mu*I/(4*Math.PI*r*r*r);
      Bx+=k*cx; By+=k*cy;
    }
    return {Bx,By,mag:Math.hypot(Bx,By)};
  },
  /* аналитика на оси: B = μ₀ I R² / (2(R²+x²)^1,5) */
  Baxis(p,x){ const R=p.R, I=p.I*p.turns; return this.mu0*I*R*R/(2*Math.pow(R*R+x*x,1.5)); },
  Bcenter(p){ return this.mu0*p.I*p.turns/(2*p.R); },
  init(p){ return {t:0,event:null,__stop:null}; },
  step(s,dt,p){ s.t+=dt; },
  dragPoints(p){ return [{x:p.px,y:p.py}]; },
  dragMove(p,idx,x,y){ p.px=Math.round(x*10)/10; p.py=Math.round(y*10)/10; },
  anchors(s,p){ return [{x:0,y:0},{x:p.px,y:p.py}]; },
  margin(s,p){
    const F=NB.fmt, Bc=this.Bcenter(p), B=this.Bat(p,p.px,p.py);
    return {lines:[{t:`B₀ = μ₀NI/2R = μ₀·${F(p.turns*p.I)}/${F(2*p.R)} = ${F(Bc*1e6)} мкТл`,c:'theory'},
      {t:`ось: B = μ₀NIR²/2(R²+x²)^1,5 = ${F(Math.abs(this.Baxis(p,p.px))*1e6)} мкТл`,c:'theory'},
      {t:`сумма вкладов dl в точке: |B| = ${F(B.mag*1e6)} мкТл`,c:'live'}],
      plots:[{title:'поле на оси B(x), мкТл',xl:'x, м',x0:-8,x1:8,y0:0,dot:[p.px,Math.abs(this.Baxis(p,p.px))*1e6],
        series:[{f:x=>Math.abs(this.Baxis(p,x))*1e6,kind:'theory'}]}]};
  },
  readouts(s,p){
    const B=this.Bat(p,p.px,p.py), Bc=this.Bcenter(p), Bax=this.Baxis(p,p.px);
    return [['ток I',p.I,'А'],['витков',p.turns,''],['радиус R',p.R,'м'],
      ['B в пробной точке',B.mag*1e6,'мкТл'],
      ['B в центре = μ₀I/2R',Bc*1e6,'мкТл'],
      ['B на оси (аналитика)',Math.abs(Bax)*1e6,'мкТл'],
      ['Bₓ',B.Bx*1e6,'мкТл'],['Bᵧ',B.By*1e6,'мкТл']];
  },
  graphs:[],
  presets:[
    {name:'Виток: поле в центре',values:{I:10,R:2,turns:1,px:0,py:0}},
    {name:'Точка на оси витка',values:{I:10,R:2,turns:1,px:2,py:0}},
    {name:'Катушка из 10 витков',values:{I:10,R:2,turns:10,px:0,py:0}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const span=Math.max(p.R*3.5,10);
    const scale=clamp(Math.min((W-60)/(span*PX_PER_M),(H-60)/(span*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink3=v.c('--ink-3');
    // виток: в проекции — два сечения провода сверху и снизу (⊙ и ⊗)
    v.outOfPlane(ctx,0, p.R, p.I>0, dang, v.lw(9));
    v.outOfPlane(ctx,0,-p.R, p.I<0, dang, v.lw(9));
    // «кольцо» пунктиром (плоскость витка перпендикулярна экрану)
    ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.2); ctx.globalAlpha=.5; ctx.setLineDash([v.lw(4),v.lw(4)]);
    ctx.beginPath(); ctx.ellipse ? ctx.ellipse(0,0,p.R*0.28,p.R,0,0,7) : ctx.arc(0,0,p.R,0,7); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha=1;
    v.label(ctx,`виток R = ${p.R} м, I = ${p.I} А${p.turns>1?` ×${p.turns}`:''}`,0,p.R,-52,-16,dang);

    // вклады элементов dl в пробную точку
    if(p.elems){
      const B=this.Bat(p,p.px,p.py);
      // показываем два «сечения» и векторы вкладов
      for(const sy of [p.R,-p.R]){
        ctx.strokeStyle=sec; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1);
        ctx.beginPath(); ctx.moveTo(0,sy); ctx.lineTo(p.px,p.py); ctx.stroke(); ctx.globalAlpha=1;
      }
      v.label(ctx,'вклады dB от элементов dl',0,0,-52,-p.R*20-30,ink3);
    }
    // ось витка
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.6;
    ctx.beginPath(); ctx.moveTo(-p.R*3,0); ctx.lineTo(p.R*3,0); ctx.stroke(); ctx.globalAlpha=1;
    v.label(ctx,'ось витка',p.R*3,0,-40,-10,ink3);

    // поле вдоль оси — стрелки
    if(p.axis){
      for(let x=-p.R*2.4;x<=p.R*2.4;x+=p.R*0.6){
        const B=this.Baxis(p,x), dir=B>=0?1:-1, len=Math.min(1.2,0.15+Math.abs(B)*1e6*0.12);
        v.arrow(ctx,x,0,x+dir*len,0,sec);
      }
      v.label(ctx,`B(центр) = μ₀I/2R = ${(Math.abs(this.Bcenter(p))*1e6).toFixed(2)} мкТл`,0,0,-72,-14,sec);
    }
    // пробная точка
    const B=this.Bat(p,p.px,p.py);
    ctx.strokeStyle=meas; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(p.px,p.py,0.18,0,7); ctx.stroke();
    if(B.mag>1e-12){
      const len=Math.min(1.8,0.3+Math.log10(1+B.mag*1e6)*0.7);
      v.arrow(ctx,p.px,p.py,p.px+B.Bx/B.mag*len,p.py+B.By/B.mag*len,meas);
      v.label(ctx,`B = ${(B.mag*1e6).toFixed(2)} мкТл`,p.px,p.py,10,-8,meas);
    }
    v.label(ctx,'пробную точку можно перетаскивать',0,-p.R*2.6,-60,0,ink3);
  }
},

/* ================= ГЛ.18: МАГНЕТИЗМ ВЕЩЕСТВА (домены) ================= */
magmat:{
  title:'Магнетизм вещества: домены и намагничивание',
  /* Сцена — кусок вещества в условном масштабе: домены рисуются по клеткам,
     а не по метрам. Поэтому ни осей с числами, ни надписи «сетка N м». */
  schema:true,
  params:[
    {key:'kind',label:'Вещество',type:'select',default:'ferro',
     options:[{v:'ferro',t:'Ферромагнетик (железо)'},
              {v:'para', t:'Парамагнетик'},
              {v:'dia',  t:'Диамагнетик'}]},
    {key:'Bext',label:'Внешнее поле B₀',unit:'мТл',min:-10,max:10,step:0.2,default:0},
    {key:'T',   label:'Температура (тепловой хаос)',unit:'усл.',min:0,max:10,step:0.1,default:1},
    {key:'n',   label:'Число доменов по стороне',min:4,max:12,step:1,default:8},
    {type:'group',label:'Показывать'},
    {key:'grid',label:'Сетка доменов',type:'check',default:true}
  ],
  /* ТАБЛИЧНАЯ магнитная восприимчивость χ: именно эти значения и спрашиваются
     в задаче про μ = 1 + χ. Раньше панель показывала здесь коэффициенты самой
     модели (−0,06 … 1,0) — числа, которых у настоящих веществ не бывает, и
     ученик, прочитавший χ с панели, получал не тот ответ, что в ключе. */
  CHI:{ferro:500, para:2e-5, dia:-1e-5},
  chi(p){ const x=this.CHI[p.kind]; return x===undefined?0:x; },
  /* Коэффициент сцепления домена с полем — величина уже не табличная, а
     подобранная так, чтобы разницу между веществами было ВИДНО: при настоящих
     χ ≈ 10⁻⁵ парамагнетик на экране не шевельнулся бы совсем. Порядок
     («ферро ≫ пара > |диа|») сохранён. */
  COUP:{ferro:1.0, para:0.035, dia:-0.018},
  coup(p){ const c=this.COUP[p.kind]; return c===undefined?0:c; },
  Teff(p){ return Math.max(p.T,0.08); },
  /* Безразмерный параметр Больцмана u = (энергия в поле)/(тепловая энергия).
     Он пропорционален B/T — это и есть закон Кюри, о котором говорит задача. */
  u(p){ return this.coup(p)*p.Bext/this.Teff(p); },
  /* Равновесная намагниченность = средняя проекция ⟨cos θ⟩ при распределении
     Больцмана p(θ) ∝ e^{u·cos θ}. В двух измерениях это I₁(u)/I₀(u); считаем
     интеграл численно и с вынесенным максимумом e^{u(cosθ−1)}, чтобы не
     переполнялось при больших u. При малых u ⟨cos θ⟩ ≈ u/2 — линейный участок,
     где намагниченность и правда пропорциональна B/T. */
  Meq(p){
    const u=this.u(p), N=360; let num=0, den=0;
    for(let i=0;i<N;i++){
      const th=(i+0.5)/N*2*Math.PI, c=Math.cos(th), w=Math.exp(Math.abs(u)*(c-1));
      num+=c*w; den+=w;
    }
    const A=den>0?num/den:0;
    return u>=0?A:-A;                                 // диамагнетик — против поля
  },
  init(p){
    const n=p.n, dom=[];
    for(let i=0;i<n*n;i++) dom.push({a:Math.random()*2*Math.PI});
    return {t:0,dom,M:0,Mavg:null,event:null,__stop:null};
  },
  step(s,dt,p){
    /* Домен — броуновский ротатор в поле: момент сил μ×B поворачивает его к полю
       (или от поля у диамагнетика), а тепловое движение сбивает. Оба слагаемых
       имеют смысл по отдельности: момент зависит только от B, диффузия — только
       от T, а их отношение u = k/D = coup·B/T задаёт равновесие. Поэтому
       измеренная намагниченность САМА выходит на Meq — раньше домены
       выстраивались полностью при любом поле, и панель показывала равновесие
       0,04, пока на сцене стояло 1,0. */
    const D=2.0*this.Teff(p);                          // вращательная диффузия ∝ T
    const k=Math.abs(this.coup(p)*p.Bext)*2.0;         // момент сил ∝ B
    const dir=this.u(p)>=0?0:Math.PI;                  // куда тянет: по полю или против
    const sig=Math.sqrt(2*D*dt);
    for(const d of s.dom){
      // гауссов шум (Бокс–Мюллер): у него нет «краёв», в отличие от Math.random()
      const g=Math.sqrt(-2*Math.log(Math.random()+1e-12))*Math.cos(2*Math.PI*Math.random());
      d.a += -k*Math.sin(d.a-dir)*dt + sig*g;
    }
    let sum=0; for(const d of s.dom) sum+=Math.cos(d.a);
    s.M=sum/s.dom.length;
    /* Доменов всего n², поэтому мгновенное среднее скачет на ~1/√(2n²).
       Сглаженное значение и сравнивают с равновесным. */
    const al=Math.min(1,dt/1.5);
    s.Mavg=(s.Mavg==null)?s.M:s.Mavg+(s.M-s.Mavg)*al;
    s.t+=dt;
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt, u=this.u(p), Me=this.Meq(p), M=s.Mavg==null?s.M:s.Mavg;
    const save=Object.assign({},p);
    return {lines:[{t:`u = сцепление·B₀/T = ${F(u)},  Mравн = ${F(Me)}`,c:'theory'},
      {t:`M (сглаженное) = ${F(M)},  доменов ${s.dom.length}`,c:'live'}],
      plots:[{title:'намагниченность M(B₀)',xl:'B₀, мТл',x0:-10,x1:10,y0:-1,y1:1,dot:[p.Bext,M],
        series:[{f:b=>{ save.Bext=b; return this.Meq(save); },kind:'theory'}]}]};
  },
  readouts(s,p){
    const kind={ferro:'ферромагнетик',para:'парамагнетик',dia:'диамагнетик'}[p.kind];
    const u=this.u(p);
    return [['t',s.t,'с'],['вещество',0,kind],
      ['внешнее поле B₀',p.Bext,'мТл'],
      ['восприимчивость χ (таблица)',this.chi(p),''],
      ['проницаемость μ = 1 + χ',1+this.chi(p),''],
      ['температура',p.T,'усл.'],
      ['параметр u = сцепление·B₀/T',u,''],
      ['равновесная M = ⟨cos θ⟩',this.Meq(p),''],
      ['линейный предел (Кюри) u/2',u/2,''],
      ['намагниченность M (мгновенно)',s.M,''],
      ['M (среднее по времени)',s.Mavg==null?s.M:s.Mavg,''],
      ['доменов',s.dom.length,'']];
  },
  graphs:[
    {label:'Намагниченность M',unit:'',series:['M','равновесная'],
     get(s,p){ return [s.M,SIMS.magmat.Meq(p)]; }},
    {label:'Внешнее поле B₀',unit:'мТл',series:['B₀'],get(s,p){ return [p.Bext,null]; }}
  ],
  presets:[
    {name:'Железо без поля: домены хаотичны',values:{kind:'ferro',Bext:0,T:1,n:8}},
    {name:'Железо в поле: домены выстраиваются',values:{kind:'ferro',Bext:4,T:1,n:8}},
    {name:'Парамагнетик: слабое выстраивание',values:{kind:'para',Bext:6,T:1,n:8}},
    {name:'Диамагнетик: против поля',values:{kind:'dia',Bext:6,T:1,n:8}},
    {name:'Нагрев разрушает порядок',values:{kind:'ferro',Bext:4,T:8,n:8}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-70)/(11*PX_PER_M),(H-70)/(10*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink3=v.c('--ink-3');
    const n=p.n, span=8, cell=span/n, x0=-span/2, y0=-span/2;
    // внешнее поле — фоновые стрелки
    if(Math.abs(p.Bext)>0.01){
      const dir=p.Bext>0?1:-1;
      ctx.globalAlpha=.35;
      for(let y=-4.6;y<=4.6;y+=1.5) v.arrow(ctx,-5.4,y,-5.4+dir*0.9,y,sec);
      ctx.globalAlpha=1;
      v.label(ctx,`внешнее поле B₀ = ${p.Bext} мТл`,-5.4,4.9,-20,-10,sec);
    }
    // рамка образца
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.5); ctx.strokeRect(x0,y0,span,span);
    // домены-стрелки
    for(let i=0;i<n;i++) for(let j=0;j<n;j++){
      const d=s.dom[i*n+j]; if(!d) continue;
      const cx=x0+cell*(i+0.5), cy=y0+cell*(j+0.5);
      if(p.grid){ ctx.strokeStyle=ink3; ctx.globalAlpha=.18; ctx.lineWidth=v.lw(0.8);
        ctx.strokeRect(x0+cell*i,y0+cell*j,cell,cell); ctx.globalAlpha=1; }
      const L=cell*0.36, ux=Math.cos(d.a), uy=Math.sin(d.a);
      const aligned=Math.cos(d.a)>0.5;
      v.arrow(ctx,cx-ux*L,cy-uy*L,cx+ux*L,cy+uy*L, aligned?dang:acc);
    }
    // намагниченность
    v.label(ctx,`намагниченность M = ${s.M.toFixed(2)}`,0,y0,-46,20,meas);
    const kind={ferro:'ферромагнетик: сильное выстраивание, остаётся намагниченным',
                para:'парамагнетик: слабое выстраивание по полю',
                dia:'диамагнетик: слабое выстраивание против поля'}[p.kind];
    v.label(ctx,kind,0,y0,-98,34,ink3);
    if(p.T>4) v.label(ctx,'высокая температура разрушает упорядоченность',0,y0,-86,48,dang);
  }
}
,

/* ================== ГЛ.19: ЭДС ДВИЖЕНИЯ (стержень на рельсах) ================= */
induction:{
  title:'ЭДС индукции: стержень на рельсах',
  params:[
    {key:'B',label:'Магнитное поле B',unit:'Тл',min:0.05,max:2,step:0.05,default:0.5},
    {key:'L',label:'Длина стержня (ширина рельсов) L',unit:'м',min:0.5,max:4,step:0.1,default:2},
    {key:'R',label:'Сопротивление контура R',unit:'Ом',min:0.2,max:20,step:0.1,default:2},
    {key:'x', label:'Положение стержня x',unit:'м',min:-4,max:4,step:0.1,default:0},

    {type:'group',label:'Движение'},
    {key:'auto',label:'Автоматическое движение',type:'check',default:true},
    {key:'mode',label:'Как движется',type:'select',default:'osc',
     options:[{v:'osc',t:'Колебания туда-сюда'},{v:'const',t:'Равномерно вправо'}]},
    {key:'v0',  label:'Скорость (или амплитуда) v',unit:'м/с',min:0.2,max:6,step:0.1,default:2},

    {type:'group',label:'Показывать'},
    {key:'field',label:'Поле B (⊗)',type:'check',default:true},
    {key:'force',label:'Сила Ампера (противодействие)',type:'check',default:true},
    {key:'flow', label:'Ток в контуре',type:'check',default:true}
  ],
  /* ЭДС движения: 𝓔 = B·L·v ; ток I = 𝓔/R ; тормозящая сила F = B·I·L */
  emf(p,v){ return p.B*p.L*v; },
  current(p,v){ return this.emf(p,v)/p.R; },
  force(p,v){ return p.B*this.current(p,v)*p.L; },
  init(p){ return {t:0,x:p.x,v:p._vdrag||0,phase:0,event:null,__stop:null}; },
  step(s,dt,p){
    s.t+=dt;
    if(p.auto){
      if(p.mode==='osc'){
        s.phase+=dt*1.2;
        const A=Math.min(3.2,p.v0*0.9);
        const nx=A*Math.sin(s.phase);
        s.v=(nx-s.x)/dt; s.x=nx;
      } else {
        s.x+=p.v0*dt; s.v=p.v0;
        if(s.x>3.6) s.x=-3.6;                     // возврат для наглядности
      }
      p.x=Math.round(s.x*10)/10; p._vdrag=0;
    } else {
      // стержень двигает пользователь: скорость от движения мыши, затем плавно спадает
      s.x=p.x; s.v=(p._vdrag||0)*Math.exp(-dt*4);
      p._vdrag=s.v;
    }
    { const fl=p.B*(s.x+4)*p.L, tr=s.tr, last=tr&&tr.length?tr[tr.length-1]:null;
      const d=last&&s.t-last[0]>1e-9&&last[3]!=null&&Math.abs(fl-last[3])<p.B*p.L*2?-(fl-last[3])/(s.t-last[0]):NaN;
      if(!last||s.t-last[0]>=0.02-1e-9) NB.rec(s,[s.t,isFinite(d)?-d:NaN,this.emf(p,s.v),fl],0.02,500); }
  },
  dragPoints(p){ return [{x:p.x,y:0}]; },
  dragMove(p,idx,x,y){
    const nx=clamp(Math.round(x*10)/10,-4,4);
    const dx=nx-(p.x||0);
    if(Math.abs(dx)>1e-9) p._vdrag=clamp(dx*45,-8,8);   // скорость из перемещения мыши
    p.x=nx;
  },
  anchors(s,p){ return [{x:s.x,y:0}]; },
  margin(s,p){
    const F=NB.fmt, v=s.v, E=this.emf(p,v), I=this.current(p,v);
    return {lines:[{t:`ℰ = BLv = ${F(p.B)}·${F(p.L)}·${F(v)} = ${F(E)} В`,c:'theory'},
      {t:`I = ℰ/R = ${F(I)} А, F = BIL = ${F(this.force(p,v))} Н`,c:'live'},
      {t:`F·v = ${F(Math.abs(this.force(p,v)*v))} Вт = ℰI = ${F(Math.abs(E*I))} Вт`,c:'ink'}],
      plots:[{title:'ЭДС ℰ(t): расчёт BLv и −dΦ/dt',xl:'t, с',x0:Math.max(0,s.t-8),x1:Math.max(8,s.t),dot:[s.t,E],
        series:[{pts:NB.col(s,2),kind:'theory'},{pts:NB.col(s,1),kind:'live'}]}]};
  },
  readouts(s,p){
    const v=s.v, E=this.emf(p,v), I=this.current(p,v), F=this.force(p,v);
    const area=(s.x+4)*p.L, flux=p.B*area;
    return [['t',s.t,'с'],['скорость стержня v',v,'м/с'],
      ['площадь контура',area,'м²'],['поток Φ = B·S',flux,'Вб'],
      ['ЭДС = B·L·v',E,'В'],['ток I = ЭДС/R',I,'А'],
      ['сила Ампера F = B·I·L',F,'Н'],
      ['мех. мощность F·v',Math.abs(F*v),'Вт'],
      ['электр. мощность ЭДС·I',Math.abs(E*I),'Вт'],
      ['направление',v>0?1:0,v>0?'ток против часовой (Ленц)':'ток по часовой']];
  },
  graphs:[
    {label:'ЭДС индукции',unit:'В',series:['ЭДС'],get(s,p){ return [SIMS.induction.emf(p,s.v),null]; }},
    {label:'Ток в контуре',unit:'А',series:['I'],get(s,p){ return [SIMS.induction.current(p,s.v),null]; }},
    {label:'Магнитный поток Φ',unit:'Вб',series:['Φ'],get(s,p){ return [p.B*(s.x+4)*p.L,null]; }}
  ],
  presets:[
    {name:'Колебания стержня',values:{B:0.5,L:2,R:2,auto:true,mode:'osc',v0:2}},
    {name:'Равномерное движение — постоянная ЭДС',values:{B:0.5,L:2,R:2,auto:true,mode:'const',v0:2}},
    {name:'Двигать вручную (авто выкл)',values:{B:0.5,L:2,R:2,auto:false}},
    {name:'Сильное поле — большая ЭДС',values:{B:1.5,L:2,R:2,auto:true,mode:'osc',v0:2}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-70)/(11*PX_PER_M),(H-70)/(8*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const half=p.L/2, xL=-4;
    // поле ⊗ (в экран)
    if(p.field){ for(let x=-4;x<=4;x+=1) for(let y=-half;y<=half;y+=Math.max(0.6,p.L/3))
      v.outOfPlane(ctx,x,y,false,ink3,v.lw(4)); }
    // рельсы
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2.5);
    ctx.beginPath(); ctx.moveTo(xL,half); ctx.lineTo(4.2,half); ctx.moveTo(xL,-half); ctx.lineTo(4.2,-half); ctx.stroke();
    // левый резистор (замыкающий контур)
    ctx.fillStyle=v.c('--canvas'); ctx.strokeStyle=acc; ctx.lineWidth=v.lw(2);
    ctx.beginPath(); ctx.rect(xL-0.22,-0.6,0.44,1.2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2.5);
    ctx.beginPath(); ctx.moveTo(xL,half); ctx.lineTo(xL,0.6); ctx.moveTo(xL,-0.6); ctx.lineTo(xL,-half); ctx.stroke();
    v.label(ctx,`R = ${p.R} Ом`,xL,0,-40,0,acc);
    // стержень
    ctx.strokeStyle=dang; ctx.lineWidth=v.lw(5);
    ctx.beginPath(); ctx.moveTo(s.x,half); ctx.lineTo(s.x,-half); ctx.stroke();
    v.label(ctx,'стержень',s.x,half,-22,-14,dang);
    // скорость
    if(Math.abs(s.v)>0.02){
      v.arrow(ctx,s.x,0,s.x+clamp(s.v*0.4,-1.6,1.6),0,meas);
      v.label(ctx,`v = ${s.v.toFixed(2)} м/с`,s.x,0,10,-10,meas);
    }
    // сила Ампера — против движения (закон Ленца)
    if(p.force && Math.abs(s.v)>0.02){
      const F=this.force(p,s.v), dir=-Math.sign(s.v);
      const fl=Math.min(1.6,0.3+Math.abs(F)*0.5);
      v.arrow(ctx,s.x,-half*0.55,s.x+dir*fl,-half*0.55,acc);
      v.label(ctx,`F = ${Math.abs(F).toFixed(2)} Н (против движения)`,s.x,-half*0.55,-60,18,acc);
    }
    // ток по контуру
    if(p.flow && Math.abs(s.v)>0.02){
      const I=this.current(p,s.v), dir=Math.sign(I)||1;
      const path=[[xL,half],[s.x,half],[s.x,-half],[xL,-half],[xL,half]];
      let total=0; const seg=[];
      for(let i=0;i<path.length-1;i++){ const d=Math.hypot(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]); seg.push(d); total+=d; }
      ctx.fillStyle=dang; const nd=14;
      for(let k=0;k<nd;k++){ let dist=(((s.t*Math.min(2,Math.abs(I))*dir)+k/nd*total)%total+total)%total;
        for(let i=0;i<seg.length;i++){ if(dist<=seg[i]){ const t=dist/seg[i];
          ctx.beginPath(); ctx.arc(path[i][0]+(path[i+1][0]-path[i][0])*t,path[i][1]+(path[i+1][1]-path[i][1])*t,v.lw(2.4),0,7); ctx.fill(); break; } dist-=seg[i]; } }
      v.label(ctx,`I = ${Math.abs(I).toFixed(2)} А`,(xL+s.x)/2,half,-16,-14,dang);
    }
    v.label(ctx,`ЭДС = B·L·v = ${this.emf(p,s.v).toFixed(3)} В`,0,-half,-52,26,ink3);
    v.label(ctx,p.auto?'выключите «авто», чтобы двигать стержень мышью':'стержень можно перетаскивать мышью',0,-half,-84,42,ink3);
  }
},

/* ================= ГЛ.19: ЗАКОН ЛЕНЦА (рамка и магнит) ================= */
lenz:{
  title:'Закон Фарадея и Ленца: рамка и магнит',
  params:[
    {key:'scene',label:'Опыт',type:'select',default:'loop',
     options:[{v:'loop',  t:'Рамка входит в область поля'},
              {v:'magnet',t:'Магнит приближается к катушке'}]},
    {key:'B',label:'Магнитное поле B',unit:'Тл',min:0.05,max:2,step:0.05,default:0.6},
    {key:'a',label:'Размер рамки',unit:'м',min:0.5,max:3,step:0.1,default:1.6},
    {key:'R',label:'Сопротивление рамки R',unit:'Ом',min:0.2,max:20,step:0.1,default:1},
    {key:'x',label:'Положение рамки / магнита',unit:'м',min:-6,max:6,step:0.1,default:-4},

    {type:'group',label:'Движение'},
    {key:'auto',label:'Автоматическое движение',type:'check',default:true},
    {key:'v0',  label:'Скорость / амплитуда',unit:'м/с',min:0.2,max:5,step:0.1,default:2},

    {type:'group',label:'Показывать'},
    {key:'field',label:'Область поля',type:'check',default:true},
    {key:'flow', label:'Индукционный ток',type:'check',default:true}
  ],
  /* поток через рамку: для 'loop' — доля рамки внутри области поля [x1..x2] */
  fieldZone(){ return {x1:-1.6,x2:1.6}; },
  flux(p,x){
    if(p.scene==='loop'){
      const z=this.fieldZone(), a=p.a;
      const lo=Math.max(x-a/2,z.x1), hi=Math.min(x+a/2,z.x2);
      const w=Math.max(0,hi-lo);                       // ширина перекрытия
      return p.B*w*a;
    }
    // магнит: поток убывает с расстоянием (диполь ~ 1/(d²+d0²)^1,5)
    const d=Math.abs(x)+0.001, d0=0.7;
    return p.B*p.a*p.a*Math.pow(d0,3)/Math.pow(d*d+d0*d0,1.5);
  },
  emf(p,x,v){                                          // 𝓔 = −dΦ/dt = −(dΦ/dx)·v
    const h=1e-3;
    const dPhidx=(this.flux(p,x+h)-this.flux(p,x-h))/(2*h);
    return -dPhidx*v;
  },
  /* плавное затухание скорости у краёв рабочей области */
  taper(x){ const lim=4.4; return clamp((lim-Math.abs(x))/0.9,0,1); },
  init(p){ return {t:0,x:p.x,v:p._vdrag||0,phase:0,event:null,__stop:null}; },
  step(s,dt,p){
    s.t+=dt;
    if(p.auto){
      s.phase+=dt*0.8;
      const A=p.scene==='loop'?3.6:3.0;
      const nx=A*Math.sin(s.phase);
      s.v=(nx-s.x)/dt; s.x=nx; p.x=Math.round(s.x*10)/10;
      p._vdrag=0;
    } else {
      // после отпускания мыши скорость плавно спадает к нулю
      s.x=p.x; s.v=(p._vdrag||0)*Math.exp(-dt*4);
      p._vdrag=s.v;
    }
    NB.rec(s,[s.t,this.emf(p,s.x,s.v)],0.02,500);
  },
  dragPoints(p){ return [{x:p.x,y:0}]; },
  dragMove(p,idx,x,y){
    // при ручном движении скорость берём заданную (ползунок), знак — по направлению,
    // а у границ области она плавно падает до нуля
    const nx=clamp(Math.round(x*10)/10,-6,6);
    const dir=Math.sign(nx-(p.x||0));
    if(dir!==0) p._vdrag=dir*p.v0*this.taper(nx);
    p.x=nx;
  },
  anchors(s,p){ return [{x:s.x,y:0}]; },
  margin(s,p){
    const F=NB.fmt, Ph=this.flux(p,s.x), E=this.emf(p,s.x,s.v);
    return {lines:[{t:`Φ = ${F(Ph)} Вб, ℰ = −dΦ/dt = ${F(E)} В`,c:'live'},
      {t:`I = ℰ/R = ${F(E/p.R)} А — ток мешает изменению потока`,c:'theory'}],
      plots:[{title:'поток от положения Φ(x), Вб',xl:'x, м',x0:-6,x1:6,dot:[s.x,Ph],
        series:[{f:x=>this.flux(p,x),kind:'theory'}]},
        {title:'ЭДС ℰ(t), В',xl:'t, с',x0:Math.max(0,s.t-8),x1:Math.max(8,s.t),dot:[s.t,E],
        series:[{pts:NB.col(s,1),kind:'live'}]}]};
  },
  readouts(s,p){
    const F=this.flux(p,s.x), E=this.emf(p,s.x,s.v), I=E/p.R;
    const z=this.fieldZone();
    const inside = p.scene==='loop' && (s.x-p.a/2>=z.x1) && (s.x+p.a/2<=z.x2);
    return [['t',s.t,'с'],['положение x',s.x,'м'],['скорость v',s.v,'м/с'],
      ['поток Φ',F,'Вб'],['ЭДС = −dΦ/dt',E,'В'],['ток I = ЭДС/R',I,'А'],
      ['мощность I²R',I*I*p.R,'Вт'],
      ['состояние',inside?1:0, inside?'рамка целиком внутри: Φ=const, ЭДС=0':'поток меняется — есть ЭДС'],
      ['направление тока',E>0?1:0,E>0?'против часовой':'по часовой']];
  },
  graphs:[
    {label:'Магнитный поток Φ',unit:'Вб',series:['Φ'],get(s,p){ return [SIMS.lenz.flux(p,s.x),null]; }},
    {label:'ЭДС = −dΦ/dt',unit:'В',slope_:0,signOf:-1,series:['ЭДС'],get(s,p){ return [SIMS.lenz.emf(p,s.x,s.v),null]; }},
    {label:'Индукционный ток',unit:'А',series:['I'],get(s,p){ return [SIMS.lenz.emf(p,s.x,s.v)/p.R,null]; }}
  ],
  presets:[
    {name:'Рамка входит и выходит из поля',values:{scene:'loop',B:0.6,a:1.6,R:1,auto:true,v0:2}},
    {name:'Внутри поля ЭДС исчезает',values:{scene:'loop',B:0.6,a:1.2,R:1,auto:true,v0:1}},
    {name:'Магнит и катушка',values:{scene:'magnet',B:1.2,a:1.6,R:1,auto:true,v0:2}},
    {name:'Двигать вручную (авто выкл)',values:{scene:'loop',B:0.6,a:1.6,R:1,auto:false}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-70)/(13*PX_PER_M),(H-70)/(8*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const a=p.a, E=this.emf(p,s.x,s.v), I=E/p.R;

    if(p.scene==='loop'){
      const z=this.fieldZone();
      // область поля
      if(p.field){
        ctx.fillStyle=sec; ctx.globalAlpha=.1; ctx.fillRect(z.x1,-2.4,z.x2-z.x1,4.8); ctx.globalAlpha=1;
        ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.4); ctx.setLineDash([v.lw(5),v.lw(4)]);
        ctx.strokeRect(z.x1,-2.4,z.x2-z.x1,4.8); ctx.setLineDash([]);
        for(let x=z.x1+0.4;x<z.x2;x+=0.7) for(let y=-2;y<=2;y+=0.9) v.outOfPlane(ctx,x,y,false,ink3,v.lw(4));
        v.label(ctx,'область поля B ⊗',(z.x1+z.x2)/2,2.4,-32,-10,sec);
      }
      // рамка
      ctx.strokeStyle=dang; ctx.lineWidth=v.lw(3);
      ctx.strokeRect(s.x-a/2,-a/2,a,a);
      v.label(ctx,'рамка',s.x,a/2,-16,-12,dang);
    } else {
      // катушка справа
      const cx=2.4;
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(3);
      for(let i=0;i<5;i++){ ctx.beginPath(); ctx.ellipse ? ctx.ellipse(cx+i*0.28,0,0.22,a*0.7,0,0,7) : ctx.arc(cx+i*0.28,0,a*0.7,0,7); ctx.stroke(); }
      v.label(ctx,'катушка',cx+0.6,a*0.7,-14,-12,acc);
      // магнит (перетаскиваемый)
      const mw=1.1, mh=0.6;
      ctx.fillStyle=dang; ctx.fillRect(s.x-mw/2,-mh/2,mw/2,mh);
      ctx.fillStyle=sec;  ctx.fillRect(s.x,-mh/2,mw/2,mh);
      v.label(ctx,'N',s.x-mw/4,0,-4,4,'#fff'); v.label(ctx,'S',s.x+mw/4,0,-4,4,'#fff');
      v.label(ctx,'магнит',s.x,mh/2,-18,-12,dang);
      // линии поля магнита
      ctx.strokeStyle=sec; ctx.globalAlpha=.4; ctx.lineWidth=v.lw(1.2);
      for(let k=1;k<=3;k++){ ctx.beginPath(); ctx.ellipse ? ctx.ellipse(s.x,0,mw*0.6+k*0.5,mh*0.6+k*0.55,0,0,7) : ctx.arc(s.x,0,k*0.5,0,7); ctx.stroke(); }
      ctx.globalAlpha=1;
    }
    // скорость
    if(Math.abs(s.v)>0.02){
      v.arrow(ctx,s.x,-a/2-0.5,s.x+clamp(s.v*0.35,-1.4,1.4),-a/2-0.5,meas);
      v.label(ctx,`v = ${s.v.toFixed(2)} м/с`,s.x,-a/2-0.5,-24,18,meas);
    }
    // индукционный ток по рамке/катушке
    if(p.flow && Math.abs(I)>1e-3 && p.scene==='loop'){
      const dir=Math.sign(I)||1;
      const path=[[s.x-a/2,-a/2],[s.x+a/2,-a/2],[s.x+a/2,a/2],[s.x-a/2,a/2],[s.x-a/2,-a/2]];
      let total=0; const seg=[];
      for(let i=0;i<path.length-1;i++){ const d=Math.hypot(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]); seg.push(d); total+=d; }
      ctx.fillStyle=dang; const nd=12;
      for(let k=0;k<nd;k++){ let dist=(((s.t*Math.min(3,Math.abs(I))*dir)+k/nd*total)%total+total)%total;
        for(let i=0;i<seg.length;i++){ if(dist<=seg[i]){ const t=dist/seg[i];
          ctx.beginPath(); ctx.arc(path[i][0]+(path[i+1][0]-path[i][0])*t,path[i][1]+(path[i+1][1]-path[i][1])*t,v.lw(2.4),0,7); ctx.fill(); break; } dist-=seg[i]; } }
    }
    // подписи
    v.label(ctx,`Φ = ${this.flux(p,s.x).toFixed(3)} Вб`,0,-2.9,-30,0,ink3);
    v.label(ctx,`ЭДС = −dΦ/dt = ${E.toFixed(3)} В,  I = ${I.toFixed(3)} А`,0,-2.9,-64,16,ink3);
    if(Math.abs(E)<1e-3) v.label(ctx,'поток не меняется → ЭДС = 0 (закон Фарадея)',0,-2.9,-78,32,sec);
    else v.label(ctx,'индукционный ток противодействует изменению потока (Ленц)',0,-2.9,-96,32,acc);
    v.label(ctx,p.auto?'выключите «авто», чтобы двигать мышью':'объект можно перетаскивать мышью',0,3.1,-64,0,ink3);
  }
},

/* ================= ГЛ.19: ГЕНЕРАТОР, САМОИНДУКЦИЯ, ТРАНСФОРМАТОР ================= */
generator:{
  title:'Генератор, индуктивность, трансформатор',
  /* Сцена — схема машины: рамка, катушка и трансформатор нарисованы условно.
     Поэтому ни осей с числами, ни надписи «сетка N м». */
  schema:true,
  params:[
    {key:'mode',label:'Устройство',type:'select',default:'gen',
     options:[{v:'gen',  t:'Генератор: вращение рамки'},
              {v:'rl',   t:'Самоиндукция: RL-цепь'},
              {v:'trans',t:'Трансформатор'}]},

    {type:'group',label:'Генератор'},
    {key:'B',    label:'Поле B',unit:'Тл',min:0.05,max:2,step:0.05,default:0.5},
    {key:'area', label:'Площадь рамки S',unit:'м²',min:0.2,max:4,step:0.1,default:1},
    {key:'Nturn',label:'Число витков N',min:1,max:100,step:1,default:10},
    {key:'omega',label:'Угловая скорость ω',unit:'рад/с',min:0.5,max:20,step:0.5,default:4},
    {key:'ang',  label:'Угол рамки (вручную)',unit:'°',min:0,max:360,step:5,default:0},

    {type:'group',label:'RL-цепь (самоиндукция)'},
    {key:'Lind',label:'Индуктивность L',unit:'Гн',min:0.1,max:10,step:0.1,default:2},
    {key:'Rres',label:'Сопротивление R',unit:'Ом',min:0.5,max:20,step:0.5,default:4},
    {key:'Usrc',label:'Напряжение U',unit:'В',min:1,max:50,step:1,default:12},

    {type:'group',label:'Трансформатор'},
    {key:'N1',label:'Витков первичной N₁',min:10,max:500,step:10,default:100},
    {key:'N2',label:'Витков вторичной N₂',min:10,max:500,step:10,default:300},
    {key:'U1',label:'Напряжение на входе U₁',unit:'В',min:1,max:250,step:1,default:100},

    {type:'group',label:'Движение'},
    {key:'auto',label:'Автоматическое вращение',type:'check',default:true}
  ],
  /* генератор: 𝓔 = N·B·S·ω·sin(ωt) */
  emfGen(p,ang){ return p.Nturn*p.B*p.area*p.omega*Math.sin(ang); },
  emfAmp(p){ return p.Nturn*p.B*p.area*p.omega; },
  /* RL: I(t) = (U/R)(1 − exp(−t/τ)), τ = L/R ; энергия W = ½LI² */
  tau(p){ return p.Lind/p.Rres; },
  Irl(p,t){ return (p.Usrc/p.Rres)*(1-Math.exp(-t/this.tau(p))); },
  /* трансформатор: U₂/U₁ = N₂/N₁, мощность сохраняется */
  trans(p){
    const U2=p.U1*p.N2/p.N1;
    return {U2, ratio:p.N2/p.N1, kind:p.N2>p.N1?'повышающий':(p.N2<p.N1?'понижающий':'разделительный')};
  },
  init(p){ return {t:0,ang:p.ang*Math.PI/180,event:null,__stop:null}; },
  step(s,dt,p){
    s.t+=dt;
    if(p.mode==='gen'){
      if(p.auto){ s.ang+=p.omega*dt; p.ang=Math.round((s.ang*180/Math.PI)%360); }
      else s.ang=p.ang*Math.PI/180;
    }
  },
  dragPoints(p){
    if(p.mode!=='gen') return [];
    const r=1.6, a=p.ang*Math.PI/180;
    return [{x:r*Math.cos(a), y:r*Math.sin(a)}];       // ручка рамки — перетаскиванием крутим
  },
  dragMove(p,idx,x,y){ p.ang=Math.round(((Math.atan2(y,x)*180/Math.PI)+360)%360); },
  anchors(s,p){ return [{x:0,y:0}]; },
  margin(s,p){
    const F=NB.fmt;
    if(p.mode==='gen'){
      const A=this.emfAmp(p), E=this.emfGen(p,s.ang), w=p.omega;
      return {lines:[{t:`ℰ₀ = NBSω = ${F(p.Nturn)}·${F(p.B)}·${F(p.area)}·${F(w)} = ${F(A)} В`,c:'theory'},
        {t:`ℰ = ℰ₀ sin φ = ${F(E)} В, ℰд = ℰ₀/√2 = ${F(A/Math.SQRT2)} В`,c:'live'}],
        plots:[{title:'ЭДС от угла рамки, В',xl:'φ, °',x0:0,x1:360,dot:[((s.ang*180/Math.PI)%360+360)%360,E],
          series:[{f:a=>A*Math.sin(a*Math.PI/180),kind:'theory'}]}]};
    }
    if(p.mode==='rl'){
      const tau=this.tau(p), Im=p.Usrc/p.Rres, I=this.Irl(p,s.t);
      return {lines:[{t:`τ = L/R = ${F(p.Lind)}/${F(p.Rres)} = ${F(tau)} с`,c:'theory'},
        {t:`I = (U/R)(1 − exp(−t/τ)) = ${F(Im)}·(1 − exp(−${F(s.t/tau)})) = ${F(I)} А`,c:'live'}],
        plots:[{title:'ток катушки I(t), А',xl:'t, с',x0:0,x1:Math.max(5*tau,s.t),y0:0,y1:Im*1.1,dot:[s.t,I],
          series:[{f:t=>Im,kind:'theory'},{f:t=>this.Irl(p,t),kind:'live'}]}]};
    }
    const tr=this.trans(p);
    return {lines:[{t:`U₂ = U₁N₂/N₁ = ${F(p.U1)}·${F(p.N2)}/${F(p.N1)} = ${F(tr.U2)} В`,c:'theory'},
      {t:`идеальный: U₁I₁ = U₂I₂, I₂ = I₁N₁/N₂`,c:'ink'}],
      plots:[{title:'выход U₂(N₂), В',xl:'N₂',x0:10,x1:500,y0:0,dot:[p.N2,tr.U2],
        series:[{f:n=>p.U1*n/p.N1,kind:'theory'}]}]};
  },
  readouts(s,p){
    if(p.mode==='gen'){
      const E=this.emfGen(p,s.ang), A=this.emfAmp(p);
      const flux=p.Nturn*p.B*p.area*Math.cos(s.ang);
      return [['t',s.t,'с'],['угол рамки',(s.ang*180/Math.PI)%360,'°'],
        ['поток NΦ = NBS·cos',flux,'Вб'],
        ['ЭДС = NBSω·sin(ωt)',E,'В'],['амплитуда ЭДС',A,'В'],
        ['действующее значение (÷√2)',A/Math.SQRT2,'В'],
        ['частота f = ω/2π',p.omega/(2*Math.PI),'Гц'],
        ['период T',2*Math.PI/p.omega,'с'],
        ['витков N',p.Nturn,'']];
    }
    if(p.mode==='rl'){
      const I=this.Irl(p,s.t), Imax=p.Usrc/p.Rres, tau=this.tau(p);
      return [['t',s.t,'с'],['постоянная времени τ = L/R',tau,'с'],
        ['ток I(t)',I,'А'],['предельный ток U/R',Imax,'А'],
        ['доля от предела',I/Imax*100,'%'],
        ['ЭДС самоиндукции L·dI/dt',p.Lind*(Imax-I)/tau,'В'],
        ['энергия поля W = ½LI²',0.5*p.Lind*I*I,'Дж'],
        ['предельная энергия',0.5*p.Lind*Imax*Imax,'Дж']];
    }
    const tr=this.trans(p), I1=1, I2=I1*p.N1/p.N2;
    return [['витков N₁',p.N1,''],['витков N₂',p.N2,''],
      ['коэффициент N₂/N₁',tr.ratio,''],
      ['напряжение U₁',p.U1,'В'],['напряжение U₂ = U₁·N₂/N₁',tr.U2,'В'],
      ['тип',0,tr.kind],
      ['при токе I₁ = 1 А, ток I₂',I2,'А'],
      ['мощность U₁I₁',p.U1*I1,'Вт'],['мощность U₂I₂',tr.U2*I2,'Вт']];
  },
  graphs:[
    {label:'ЭДС генератора',unit:'В',series:['ЭДС'],get(s,p){ return [p.mode==='gen'?SIMS.generator.emfGen(p,s.ang):0,null]; }},
    {label:'Ток в RL-цепи',unit:'А',series:['I'],get(s,p){ return [p.mode==='rl'?SIMS.generator.Irl(p,s.t):0,null]; }}
  ],
  presets:[
    {name:'Генератор переменного тока',values:{mode:'gen',B:0.5,area:1,Nturn:10,omega:4,auto:true}},
    {name:'Больше витков — больше ЭДС',values:{mode:'gen',B:0.5,area:1,Nturn:40,omega:4,auto:true}},
    {name:'Крутить рамку вручную',values:{mode:'gen',B:0.5,area:1,Nturn:10,omega:4,auto:false}},
    {name:'RL-цепь: ток нарастает плавно',values:{mode:'rl',Lind:2,Rres:4,Usrc:12}},
    {name:'Большая индуктивность — дольше нарастание',values:{mode:'rl',Lind:8,Rres:4,Usrc:12}},
    {name:'Повышающий трансформатор',values:{mode:'trans',N1:100,N2:300,U1:100}},
    {name:'Понижающий трансформатор',values:{mode:'trans',N1:300,N2:100,U1:100}}
  ],
  textRef:34,
  fit(p,vp){ return fitWithCaption(vp,16,8.8,3,-0.2,[],20); },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const fmt=(x,d)=>numberOnScene(x,d==null?3:d).replace('.',',');
    /* ---------- ГЕНЕРАТОР: рамка между полюсами, в косой проекции ---------- */
    if(p.mode==='gen'){
      const a=s.ang, r=1.6, Lz=3.2, P=(x,y,z)=>[x+0.42*z,y+0.26*z];
      const E=this.emfGen(p,a), A=this.emfAmp(p);
      // полюса магнита
      const pole=(x0,w,txt,col)=>{ const q=[P(x0,-2,-2),P(x0+w,-2,-2),P(x0+w,2,-2),P(x0,2,-2)], f=[P(x0,-2,2),P(x0+w,-2,2),P(x0+w,2,2),P(x0,2,2)];
        ctx.fillStyle=col; ctx.globalAlpha=.22; ctx.beginPath(); [...q,].forEach((c,i)=>i?ctx.lineTo(c[0],c[1]):ctx.moveTo(c[0],c[1])); ctx.closePath(); ctx.fill();
        ctx.globalAlpha=.35; ctx.beginPath(); f.forEach((c,i)=>i?ctx.lineTo(c[0],c[1]):ctx.moveTo(c[0],c[1])); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=col; ctx.lineWidth=v.lw(1.4); ctx.beginPath(); f.forEach((c,i)=>i?ctx.lineTo(c[0],c[1]):ctx.moveTo(c[0],c[1])); ctx.closePath(); ctx.stroke();
        for(let i=0;i<4;i++){ ctx.beginPath(); ctx.moveTo(q[i][0],q[i][1]); ctx.lineTo(f[i][0],f[i][1]); ctx.stroke(); }
        const m=P(x0+w/2,0,2); v.text(ctx,txt,m[0],m[1],col,16,'center',true); };
      pole(-4.3,0.9,'N',dang); 
      // линии поля B: слева направо
      for(const y of [-1.4,0,1.4]) for(const z of [-1.2,1.2]){ const A1=P(-3.3,y,z), B1=P(3.3,y,z); ctx.globalAlpha=.35; v.arrow(ctx,A1[0],A1[1],B1[0],B1[1],ink3); ctx.globalAlpha=1; }
      // рамка: две длинные стороны вдоль оси z и два торца
      const c1=[r*Math.cos(a),r*Math.sin(a)], c2=[-c1[0],-c1[1]];
      const corners=[P(c1[0],c1[1],-Lz/2),P(c1[0],c1[1],Lz/2),P(c2[0],c2[1],Lz/2),P(c2[0],c2[1],-Lz/2)];
      ctx.strokeStyle=dang; ctx.lineWidth=v.lw(3.4); ctx.lineJoin='round'; ctx.beginPath(); corners.forEach((c,i)=>i?ctx.lineTo(c[0],c[1]):ctx.moveTo(c[0],c[1])); ctx.closePath(); ctx.stroke();
      // ось и нормаль к рамке
      const ax0=P(0,0,-Lz/2-0.6), ax1=P(0,0,Lz/2+1.4); ctx.strokeStyle=ink3; ctx.setLineDash([v.lw(4),v.lw(3)]); ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(ax0[0],ax0[1]); ctx.lineTo(ax1[0],ax1[1]); ctx.stroke(); ctx.setLineDash(EMPTY_DASH);
      const nrm=[-Math.sin(a),Math.cos(a)]; v.arrow(ctx,0,0,nrm[0]*1.25,nrm[1]*1.25,sec); v.text(ctx,'n',nrm[0]*1.6,nrm[1]*1.6,sec,12,'center',true);
      pole(3.4,0.9,'S',acc);
      // контактные кольца на переднем конце оси и провод к лампе
      const ring=P(0,0,Lz/2+1.0);
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2); for(const dz of [0,0.35]){ const q=P(0,0,Lz/2+0.8+dz); ctx.beginPath(); ctx.ellipse(q[0],q[1],0.12,0.34,0,0,7); ctx.stroke(); }
      const lamp=[ring[0],-3.35];
      ART.wire(ctx,v,[[ring[0]-0.15,ring[1]-0.3],[ring[0]-0.15,-2.6],[lamp[0]-0.38,-2.95]],ink3);
      ART.wire(ctx,v,[[ring[0]+0.2,ring[1]-0.3],[ring[0]+0.2,-2.6],[lamp[0]+0.38,-2.95]],ink3);
      ART.lamp(ctx,v,lamp[0],lamp[1],Math.abs(E)/Math.max(A,1e-9),{r:0.36});
      v.text(ctx,`ЭДС = ${fmt(E)} В`,lamp[0]+0.65,lamp[1],meas,12,'left',true);
      // ручка поворота — середина ближней стороны рамки
      ctx.fillStyle=dang; ctx.beginPath(); ctx.arc(c1[0],c1[1],v.lw(5),0,7); ctx.fill();
      v.text(ctx,`поле B = ${p.B} Тл · рамка ${p.Nturn} вит. · S = ${p.area} м²`,-4.4,3.45,ink3,10,'left');
      // справа: поток и ЭДС за оборот
      const T=2*Math.PI, th=((a%T)+T)%T;
      ART.plot(ctx,v,{x:6.2,y:-2.6,w:4.4,h:4.6,x0:0,x1:360,y0:-1.15,y1:1.15,nx:4,ny:2,xl:'угол, °',yl:'доля от максимума',title:'за один оборот',
        series:[{f:x=>Math.cos(x*Math.PI/180),color:sec,label:'Φ'},{f:x=>Math.sin(x*Math.PI/180),color:meas,label:'ЭДС'}],
        marks:[{x:th*180/Math.PI,color:ink3}],dots:[{x:th*180/Math.PI,y:Math.cos(th),color:sec},{x:th*180/Math.PI,y:Math.sin(th),color:meas}]});
      v.text(ctx,'ЭДС наибольшая, когда поток Φ = 0',6.2,-3.45,ink3,9.5,'left');
      v.text(ctx,`амплитуда NBSω = ${fmt(A)} В`,6.2,-3.95,meas,10,'left',true);
      if(!p.auto) v.text(ctx,'тяните красную точку, чтобы повернуть рамку',-4.4,-3.95,ink3,9.5,'left');
      return;
    }
    /* ---------- RL-ЦЕПЬ: ток нарастает не сразу ---------- */
    if(p.mode==='rl'){
      const I=this.Irl(p,s.t), Imax=p.Usrc/p.Rres, tau=this.tau(p), UL=p.Lind*(Imax-I)/tau;
      const xL=-4.4, xR=3.6, yT=2.6, yB=-2.6;
      ART.cell(ctx,v,xL,0.45,xL,-0.45,{label:`U = ${p.Usrc} В`,side:1});
      ART.wire(ctx,v,[[xL,0.45],[xL,yT],[-2.9,yT]]);
      ART.meterSym(ctx,v,-2.45,yT,'A',`I = ${fmt(I)} А`,{ry:0.78});
      ART.wire(ctx,v,[[-2.0,yT],[-1.2,yT]]);
      ART.resistor(ctx,v,-1.2,yT,1.2,yT,{label:`R = ${p.Rres} Ом`,side:-1});
      ART.wire(ctx,v,[[1.2,yT],[xR,yT],[xR,1.2]]);
      ART.coil(ctx,v,xR,1.2,xR,-1.2,{label:`L = ${p.Lind} Гн`,side:1,turns:5,len:2.2});
      ART.wire(ctx,v,[[xR,-1.2],[xR,yB],[xL,yB],[xL,-0.45]]);
      if(I>0.01*Imax) ART.flowDots(ctx,v,[[xL,-0.45],[xL,yT],[xR,yT],[xR,yB],[xL,yB],[xL,-0.45]],s.t*Math.min(3,1.5*I/Imax*2),dang);
      v.text(ctx,`ЭДС самоиндукции ${fmt(UL)} В`,xR-0.6,0,sec,10,'right',true);
      v.text(ctx,'против нарастания тока',xR-0.6,-0.45,ink3,9.5,'right');
      const T=Math.max(5*tau,0.5);
      ART.plot(ctx,v,{x:6.0,y:-2.4,w:4.6,h:4.4,x0:0,x1:T,y0:0,y1:Imax*1.12,xl:'t, с',yl:'I, А',title:'ток нарастает плавно',
        series:[{f:t=>this.Irl(p,t),color:dang},{f:t=>Imax,color:ink3,dash:true,label:'U/R'}],marks:[{x:tau,label:'τ = L/R',color:meas}],dots:[{x:Math.min(s.t,T),y:I,color:dang}]});
      v.text(ctx,`за τ = ${fmt(tau)} с ток доходит до 63 % от U/R`,6.0,-3.4,ink3,9.5,'left');
      v.text(ctx,`энергия в катушке W = LI²/2 = ${fmt(0.5*p.Lind*I*I)} Дж`,6.0,-3.9,meas,10,'left',true);
      return;
    }
    /* ---------- ТРАНСФОРМАТОР ---------- */
    const tr=this.trans(p), w=2*Math.PI*0.6, ph=s.t*w;
    const kx0=-2.6, kx1=2.6, ky0=-2.4, ky1=2.4, th2=0.7;
    ctx.fillStyle=ink3; ctx.globalAlpha=.22;
    ctx.fillRect(kx0,ky0,kx1-kx0,th2); ctx.fillRect(kx0,ky1-th2,kx1-kx0,th2); ctx.fillRect(kx0,ky0,th2,ky1-ky0); ctx.fillRect(kx1-th2,ky0,th2,ky1-ky0); ctx.globalAlpha=1;
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2); ctx.strokeRect(kx0,ky0,kx1-kx0,ky1-ky0); ctx.strokeRect(kx0+th2,ky0+th2,kx1-kx0-2*th2,ky1-ky0-2*th2);
    v.text(ctx,'стальной сердечник',0,ky1+0.3,ink3,10,'center');
    // обмотки: видимых витков ∝ N (до 18)
    const wind=(xc,N,col)=>{ const n=Math.max(3,Math.min(18,Math.round(N/25))), y0=-1.5, y1=1.5;
      ctx.strokeStyle=col; ctx.lineWidth=v.lw(2.2);
      for(let i=0;i<n;i++){ const y=y0+(y1-y0)*(i+0.5)/n; ctx.beginPath(); ctx.ellipse(xc,y,th2*0.85,0.09,0,0,7); ctx.stroke(); }
      return n; };
    wind(kx0+th2/2,p.N1,dang); wind(kx1-th2/2,p.N2,acc);
    // источник и нагрузка
    ART.wire(ctx,v,[[kx0-0.25,1.5],[-4.6,1.5],[-4.6,0.5]]); ART.wire(ctx,v,[[kx0-0.25,-1.5],[-4.6,-1.5],[-4.6,-0.5]]);
    ART.sourceAC(ctx,v,-4.6,0.5,-4.6,-0.5,{label:`U₁ = ${p.U1} В`,side:-1,labelColor:dang});
    ART.wire(ctx,v,[[kx1+0.25,1.5],[4.6,1.5],[4.6,0.4]]); ART.wire(ctx,v,[[kx1+0.25,-1.5],[4.6,-1.5],[4.6,-0.4]]);
    ART.lamp(ctx,v,4.6,0,Math.min(1,tr.U2/Math.max(p.U1,1)*0.7),{r:0.4});
    v.text(ctx,`U₂ = ${fmt(tr.U2)} В`,4.6,-0.85,acc,12,'center',true);
    v.text(ctx,`N₁ = ${p.N1}`,kx0+th2/2,-1.95,dang,10,'center',true); v.text(ctx,`N₂ = ${p.N2}`,kx1-th2/2,-1.95,acc,10,'center',true);
    v.text(ctx,`U₂/U₁ = N₂/N₁ = ${fmt(tr.ratio)} — ${tr.kind}`,0,ky0-0.5,ink,11,'center',true);
    const Am=Math.max(p.U1,tr.U2);
    ART.plot(ctx,v,{x:6.6,y:-2.3,w:4.0,h:4.3,x0:0,x1:2,y0:-Am*1.15,y1:Am*1.15,nx:2,ny:2,xl:'t, с',yl:'u, В',title:'напряжения в обмотках',
      series:[{f:t=>p.U1*Math.sin(w*t),color:dang,label:'u₁'},{f:t=>tr.U2*Math.sin(w*t),color:acc,label:'u₂'}],
      marks:[{x:(s.t%2),color:ink3}]});
    v.text(ctx,'мощность (без потерь) сохраняется: U₁I₁ = U₂I₂',6.6,-3.4,ink3,9.5,'left');
  }
}
,
});
