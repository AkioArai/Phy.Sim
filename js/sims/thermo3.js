/* ===================== КАПИЛЛЯРЫ, ТВЁРДЫЕ ТЕЛА, ДВИГАТЕЛИ =====================
   capillary — подъём жидкости в трёх трубках радиусов r, 2r, 4r:
       h = 2σ·cosθ / (ρ·g·r).
   Смачивающая жидкость (вода, спирт) поднимается, несмачивающая (ртуть,
   θ > 90°) опускается. Всё в миллиметрах.

   tensile — испытание стержня на растяжение. Деформацию задаёт машина:
   ε растёт равномерно, напряжение — по диаграмме материала: прямая Гука
   σ = Eε до предела текучести, затем упрочнение до предела прочности,
   шейка и разрыв. Хрупкий чугун рвётся почти без пластической части.
   Второй опыт — нагрев: свободный стержень удлиняется на Δl = αlΔT,
   зажатый между стенами получает напряжение σ = EαΔT.

   otto — циклы Отто (бензиновый) и Дизеля в pV-координатах: две адиабаты,
   изохора (у Дизеля — изобара подвода тепла) и изохора выпуска. КПД
       Отто:   η = 1 − ε^(1−γ),
       Дизель: η = 1 − (β^γ − 1) / (γ·ε^(γ−1)·(β − 1)), β — степень предварительного расширения.
   Работа и теплота считаются численно по участкам — так формула КПД
   проверяется, а не переписывается. */
Object.assign(SIMS,{
otto:{
  title:'Циклы Отто и Дизеля: как работает двигатель',
  schema:true,
  params:[
    {key:'cyc',label:'Цикл',type:'select',default:'otto',
     options:[{v:'otto',t:'Отто: бензиновый двигатель'},{v:'diesel',t:'Дизель: воспламенение от сжатия'}]},
    {key:'eps',label:'Степень сжатия ε = V₁/V₂',min:3,max:24,step:0.5,default:9},
    {key:'rho',label:'Степень предварительного расширения β',min:1.1,max:4,step:0.1,default:2,showIf:p=>p.cyc==='diesel'},
    {key:'qin',label:'Тепло от сгорания на цикл',unit:'Дж',min:50,max:2000,step:10,default:600,showIf:p=>p.cyc==='otto'},
    {key:'gam',label:'Показатель адиабаты γ',min:1.2,max:1.67,step:0.01,default:1.4},
    {key:'T1',label:'Температура на впуске T₁',unit:'К',min:250,max:400,step:1,default:300},
    {key:'p1',label:'Давление на впуске p₁',unit:'кПа',min:50,max:200,step:1,default:100},
    {key:'V1',label:'Объём цилиндра V₁',unit:'л',min:0.1,max:2,step:0.05,default:0.5},
    {type:'group',label:'Показывать'},
    {key:'carnot',label:'КПД Карно для тех же температур',type:'check',default:true}
  ],
  /* четыре вершины цикла: 1 — впуск (низ), 2 — после сжатия, 3 — после
     сгорания, 4 — перед выпуском */
  pointsOf(p){
    const g=p.gam, V1=p.V1/1000, p1=p.p1*1000, V2=V1/p.eps, ν=p1*V1/(8.314462618*p.T1), Cv=8.314462618/(g-1);
    const p2=p1*Math.pow(p.eps,g), T2=p.T1*Math.pow(p.eps,g-1);
    let p3,V3,T3;
    if(p.cyc==='otto'){ T3=T2+p.qin/(ν*Cv); V3=V2; p3=p2*T3/T2; }
    else { V3=V2*p.rho; p3=p2; T3=T2*p.rho; }
    const p4=p3*Math.pow(V3/V1,g), T4=T3*Math.pow(V3/V1,g-1);
    return {g,ν,Cv,P:[[V1,p1,p.T1],[V2,p2,T2],[V3,p3,T3],[V1,p4,T4]]};
  },
  /* путь по циклу: параметр u ∈ [0, 4) */
  on_(p,u,pts){
    const {g,P}=pts||this.pointsOf(p), k=Math.floor(u)%4, f=u-Math.floor(u), [a,b]=[P[k],P[(k+1)%4]];
    if(k===0||k===2){ const V=a[0]*Math.pow(b[0]/a[0],f), pp=a[1]*Math.pow(a[0]/V,g); return [V,pp]; }   // адиабаты
    if(k===1&&p.cyc==='diesel'){ const V=a[0]+(b[0]-a[0])*f; return [V,a[1]]; }                  // изобара
    return [a[0],a[1]+(b[1]-a[1])*f];                                                         // изохоры
  },
  /* работа и теплоты — численно по участкам */
  /* баланс зависит только от параметров — запоминаем последний (численный интеграл дорог для кадра) */
  balanceSheet(p){
    const key=[p.cyc,p.eps,p.rho,p.qin,p.gam,p.T1,p.p1,p.V1].join('|');
    if(this._bk!==key){ this._bk=key; this._bv=this.balanceCalc(p); }
    return this._bv;
  },
  balanceCalc(p){
    const pts=this.pointsOf(p), {ν,Cv,P}=pts, R=8.314462618, n=4000;
    let A=0;   // вершины считаем один раз: раньше on_ пересчитывал их 32 000 раз за вызов (7 мс)
    for(let k=0;k<4;k++){ let [Va,pa]=this.on_(p,k,pts);
      for(let i=1;i<=n;i++){ const [Vb,pb]=this.on_(p,k+i/n,pts); A+=(pa+pb)/2*(Vb-Va); Va=Vb; pa=pb; } }
    const Q1=p.cyc==='otto'?ν*Cv*(P[2][2]-P[1][2]):ν*(Cv+R)*(P[2][2]-P[1][2]);
    const Q2=ν*Cv*(P[3][2]-P[0][2]);
    return {A,Q1,Q2,η:A/Q1};
  },
  etaFormula(p){ const g=p.gam, e=p.eps; if(p.cyc==='otto') return 1-Math.pow(e,1-g);
    const r=p.rho; return 1-(Math.pow(r,g)-1)/(g*Math.pow(e,g-1)*(r-1)); },
  /* Поле тетради: КПД по формуле с числами и кривая η(ε) — пологая
     насыщающаяся: каждое следующее удвоение сжатия даёт всё меньше. */
  margin(s,p){
    const F=NB.fmt, {P}=this.pointsOf(p), η=this.etaFormula(p), ηc=1-P[0][2]/P[2][2], o=p.cyc==='otto';
    const at=e=>this.etaFormula(Object.assign({},p,{eps:e}));
    return { lines:[
      o?{t:`η = 1 − ε^(1−γ) = 1 − ${F(p.eps)}^(${F(1-p.gam)}) = ${F(100*η)} %`,c:'theory'}
       :{t:`η = 1 − (β^γ − 1)/(γ ε^(γ−1)(β − 1)) = ${F(100*η)} %`,c:'theory'},
      {t:`T: ${F(P[0][2])} → ${F(P[1][2])} → ${F(P[2][2])} → ${F(P[3][2])} K`,c:'live'},
      p.carnot?{t:`Карно между ${F(P[0][2])} и ${F(P[2][2])} K: ${F(100*ηc)} %`,c:'ink'}:null].filter(Boolean),
      plots:[this.pvPlot(s,p),{title:'КПД от степени сжатия η(ε), %',xl:'ε',x0:3,x1:24,y0:0,y1:Math.max(80,100*at(24)*1.05),dot:[p.eps,100*η],
        series:[{f:e=>100*at(e),kind:'theory'}]}]};
  },
  /* p–V-петля для поля: точки кэшируются по параметрам цикла */
  pvPlot(s,p){
    const key=[p.cyc,p.eps,p.gam,p.rho,p.qin,p.p1,p.T1,p.V1].join();
    if(!this._pv||this._pv.key!==key){ const pts=this.pointsOf(p), r=[];
      for(let i=0;i<=160;i++){ const q=this.on_(p,i/40,pts); r.push([q[0]*1000,q[1]/1e5]); }
      this._pv={key,r,pm:Math.max(pts.P[2][1],pts.P[1][1])/1e5*1.08,Vm:pts.P[0][0]*1000*1.05}; }
    const q=this.on_(p,s.u), P=this._pv;
    return {title:'p–V: площадь петли — работа за цикл',xl:'V, л',x0:0,x1:P.Vm,y0:0,y1:P.pm,dot:[q[0]*1000,q[1]/1e5],
      series:[{pts:P.r,kind:'live'}]};
  },
  init(p){ return {t:0,u:0,event:null,__stop:null}; },
  step(s,dt,p){ s.t+=dt; s.u=(s.u+dt*0.8)%4; },
  readouts(s,p){
    const {P}=this.pointsOf(p), b=this.balanceSheet(p);
    const out=[['t',s.t,'с'],['работа за цикл A',b.A,'Дж'],['получено тепла Q₁',b.Q1,'Дж'],['отдано тепла Q₂',b.Q2,'Дж'],
      ['КПД = A/Q₁',100*b.η,'%'],['наибольшая температура',P[2][2],'К'],['давление в конце сжатия',P[1][1]/1e5,'атм']];
    return out;
  },
  graphs:[
    {label:'Давление в цилиндре',unit:'атм',series:['p'],get(s,p){ return [SIMS.otto.on_(p,s.u)[1]/1e5,null]; }}
  ],
  presets:[
    {name:'Бензиновый двигатель: ε = 9',values:{cyc:'otto',eps:9}},
    {name:'Дизель: ε = 18',values:{cyc:'diesel',eps:18,rho:2}},
    {name:'Слабое сжатие — низкий КПД',values:{cyc:'otto',eps:4}},
    {name:'Одноатомный газ вместо воздуха',values:{cyc:'otto',eps:9,gam:1.67}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-30)/(5.4*PX_PER_M),(H-30)/(6.2*PX_PER_M)),0.002,30);
    return {x:0,y:2.3,scale};
  },
  anchors(){ return [{x:-2,y:0},{x:2,y:5}]; },
  /* Сцена — цилиндр с поршнем; p–V-диаграмма и η(ε) — на полях. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), dang=v.c('--danger'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3');
    const pts=this.pointsOf(p), {P}=pts, Vm=P[0][0]*1.08;
    const [V,pp]=this.on_(p,s.u,pts), k=Math.floor(s.u)%4;
    const colOf=[ink2,dang,acc,sec], names=['сжатие (адиабата)',p.cyc==='otto'?'вспышка (изохора)':'сгорание (изобара)','рабочий ход (адиабата)','выпуск (изохора)'];
    const cx0=-1.1, cx1=1.1, y0=0, H=4.4, hV=0.3+3.6*V/Vm;
    // головка цилиндра с клапанами и свечой — сверху нет, цилиндр «вверх ногами»: дно — головка
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.2);
    ctx.beginPath(); ctx.moveTo(cx0,y0+H); ctx.lineTo(cx0,y0); ctx.lineTo(cx1,y0); ctx.lineTo(cx1,y0+H); ctx.stroke();
    NB.hatchRect(ctx,v,cx0-0.35,y0-0.3,cx1+0.35,y0,{gap:5,cross:true,alpha:0.6});
    NB.hatchRect(ctx,v,cx0-0.35,y0,cx0,y0+H,{gap:5,cross:true,alpha:0.6});
    NB.hatchRect(ctx,v,cx1,y0,cx1+0.35,y0+H,{gap:5,cross:true,alpha:0.6});
    /* газ: густота штриховки — давление */
    NB.hatchRect(ctx,v,cx0,y0,cx1,y0+hV,{gap:clamp(16/Math.sqrt(pp/p.p1/1000),3,16),alpha:0.55,color:colOf[k]});
    if(k===1){ ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.4); const r=0.3+0.12*Math.sin(s.t*30);
      for(let i=0;i<8;i++){ const a=i*Math.PI/4; ctx.beginPath(); ctx.moveTo(Math.cos(a)*0.1,y0+0.25+Math.sin(a)*0.1); ctx.lineTo(Math.cos(a)*r,y0+0.25+Math.sin(a)*r); ctx.stroke(); } }
    // поршень и шток
    ctx.fillStyle=ink3; ctx.fillRect(cx0+0.04,y0+hV,cx1-cx0-0.08,0.32);
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.moveTo(0,y0+hV+0.32); ctx.lineTo(0,y0+H+0.5); ctx.stroke();
    const T=pp*V/(pts.ν*8.314462618);
    v.label(ctx,`${k+1}. ${names[k]}`,cx0-0.35,y0+H+0.5,0,-12,colOf[k]);
    v.label(ctx,`p = ${NB.fmt(pp/1e5)} атм,  T = ${T.toFixed(0)} К`,cx0-0.35,y0-0.3,0,16,ink2);
  }
}
});
