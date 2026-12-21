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
      {t:`Карно между ${F(P[0][2])} и ${F(P[2][2])} K: ${F(100*ηc)} %`,c:'ink'}],
      plots:[{title:'КПД от степени сжатия η(ε), %',xl:'ε',x0:3,x1:24,y0:0,y1:Math.max(80,100*at(24)*1.05),dot:[p.eps,100*η],
        series:[{f:e=>100*at(e),kind:'theory'}]}]};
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
    const scale=clamp(Math.min((W-20)/(9.4*PX_PER_M),(H-20)/(5.4*PX_PER_M)),0.002,30);
    return {x:4.5,y:2.5,scale};
  },
  anchors(){ return [{x:0,y:0},{x:9,y:5}]; },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const pts=this.pointsOf(p), {P}=pts, Vm=P[0][0]*1.08, pm=Math.max(P[2][1],P[1][1])*1.1;
    const gx=0.4, gy=0.4, gw=5.4, gh=4;
    const X=V=>gx+V/Vm*gw, Y=pp=>gy+pp/pm*gh;
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(gx,gy+gh+0.2); ctx.lineTo(gx,gy); ctx.lineTo(gx+gw+0.2,gy); ctx.stroke();
    v.label(ctx,'p',gx,gy+gh+0.2,6,0,ink3); v.label(ctx,'V',gx+gw+0.2,gy,-8,12,ink3);
    // площадь цикла — работа
    ctx.fillStyle=acc; ctx.globalAlpha=.15; ctx.beginPath();
    for(let i=0;i<=400;i++){ const [V,pp]=this.on_(p,i/100,pts); i?ctx.lineTo(X(V),Y(pp)):ctx.moveTo(X(V),Y(pp)); }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
    const colOf=[ink2,dang,acc,sec], names=['сжатие (адиабата)',p.cyc==='otto'?'вспышка (изохора)':'сгорание (изобара)','рабочий ход (адиабата)','выпуск (изохора)'];
    for(let k=0;k<4;k++){ ctx.strokeStyle=colOf[k]; ctx.lineWidth=v.lw(2.2); ctx.beginPath();
      for(let i=0;i<=80;i++){ const [V,pp]=this.on_(p,k+i/80,pts); i?ctx.lineTo(X(V),Y(pp)):ctx.moveTo(X(V),Y(pp)); } ctx.stroke(); }
    P.forEach((q,i)=>{ ctx.fillStyle=ink2; ctx.beginPath(); ctx.arc(X(q[0]),Y(q[1]),v.lw(3),0,7); ctx.fill(); v.label(ctx,String(i+1),X(q[0]),Y(q[1]),6,-8,ink2); });
    const [V,pp]=this.on_(p,s.u,pts), k=Math.floor(s.u);
    ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(X(V),Y(pp),v.lw(5),0,7); ctx.fill();
    v.label(ctx,names[k],gx+gw*0.35,gy+gh,0,0,colOf[k]);
    // цилиндр и поршень
    const cx0=6.6, cx1=8.4, bottomPart=0.4, H=4.2, hV=0.4+3.4*V/Vm;
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.moveTo(cx0,bottomPart+H); ctx.lineTo(cx0,bottomPart); ctx.lineTo(cx1,bottomPart); ctx.lineTo(cx1,bottomPart+H); ctx.stroke();
    /* газ в цилиндре: густота штриховки — давление (чем гуще, тем выше p) */
    const T=pp*V/(pts.ν*8.314462618);
    NB.hatchRect(ctx,v,cx0,bottomPart,cx1,bottomPart+hV,{gap:clamp(16/Math.sqrt(pp/p.p1/1000),3,16),alpha:0.55});
    if(k===1){ ctx.fillStyle=dang; ctx.globalAlpha=.5; ctx.beginPath(); ctx.arc((cx0+cx1)/2,bottomPart+hV*0.5,0.25+0.15*Math.sin(s.t*30),0,7); ctx.fill(); ctx.globalAlpha=1; }
    ctx.fillStyle=ink3; ctx.fillRect(cx0+0.05,bottomPart+hV,cx1-cx0-0.1,0.3);
    ctx.strokeStyle=ink2; ctx.beginPath(); ctx.moveTo((cx0+cx1)/2,bottomPart+hV+0.3); ctx.lineTo((cx0+cx1)/2,bottomPart+H+0.4); ctx.stroke();
    v.label(ctx,`T = ${T.toFixed(0)} К`,cx0,bottomPart,0,14,ink2);
    v.label(ctx,`КПД ${(100*this.etaFormula(p)).toFixed(1)} %`,gx+gw*0.55,gy+gh*0.8,0,0,acc);
    if(p.carnot){ const etaC=1-p.T1/P[2][2]; v.label(ctx,`Карно между ${p.T1} и ${P[2][2].toFixed(0)} К: ${(100*etaC).toFixed(0)} %`,gx+gw*0.55,gy+gh*0.8,0,16,ink3); }
  }
}
});
