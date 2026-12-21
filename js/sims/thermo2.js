/* ===================== РЕАЛЬНЫЙ ГАЗ И ЯВЛЕНИЯ ПЕРЕНОСА =====================
   vdw — изотермы Ван-дер-Ваальса в приведённых переменных
       π = 8τ/(3φ − 1) − 3/φ²,   π = p/p_кр, φ = V/V_кр, τ = T/T_кр.
   Ниже критической температуры изотерма имеет петлю; настоящая изотерма
   идёт по горизонтали — давлению насыщенного пара π_н, которое находится
   правилом Максвелла: площади петли над и под горизонталью равны,
       ∫ π dφ (от φ_ж до φ_п) = π_н·(φ_п − φ_ж).
   Газ под поршнем медленно сжимают при постоянной температуре: точка идёт
   по изотерме, в куполе появляется жидкость, её доля — по правилу рычага.

   heat — теплопроводность стержня: ∂T/∂t = a·∂²T/∂x², a = λ/(ρc).
   Явная схема со стабильным шагом (r = a·dt/dx² ≤ 0,45). Синусоидальный
   профиль затухает точно как exp(−π²at/L²) — на этом стоит проверка.

   diffusion — броуновское движение. Каждая частица за шаг dt смещается по
   каждой оси на гауссову случайную величину с дисперсией 2D·dt, где
   D = kT/(6πηr) — формула Эйнштейна — Стокса. Генератор с зерном: одна и
   та же картина при одних и тех же настройках. */
Object.assign(SIMS,{
vdw:{
  title:'Реальный газ: изотермы Ван-дер-Ваальса',
  schema:true,
  params:[
    {key:'sub',label:'Вещество',type:'select',default:'co2',
     options:[{v:'co2',t:'углекислый газ: T_кр = 304 К, p_кр = 7,38 МПа'},{v:'water',t:'вода: 647 К, 22,1 МПа'},
              {v:'n2',t:'азот: 126 К, 3,40 МПа'},{v:'he',t:'гелий: 5,2 К, 0,227 МПа'}]},
    {key:'tau',label:'Температура T / T_кр',min:0.75,max:1.3,step:0.01,default:0.9},
    {key:'phi0',label:'Начальный объём V / V_кр',min:1,max:5,step:0.1,default:4},
    {key:'phi1',label:'Конечный объём V / V_кр',min:0.45,max:3,step:0.01,default:0.5},
    {key:'dur',label:'Длительность сжатия',unit:'с',min:4,max:40,step:1,default:14},
    {type:'group',label:'Показывать'},
    {key:'loop',  label:'Петлю Ван-дер-Ваальса и равные площади',type:'check',default:true},
    {key:'dome',  label:'Область двух фаз (купол)',type:'check',default:true},
    {key:'family',label:'Другие изотермы',type:'check',default:true}
  ],
  SUB:{co2:{Tc:304.13,pc:7.377e6,name_:'CO₂'},water:{Tc:647.1,pc:22.064e6,name_:'H₂O'},
       n2:{Tc:126.19,pc:3.396e6,name_:'N₂'},he:{Tc:5.195,pc:0.2275e6,name_:'He'}},
  R:8.314462618,
  vOf(p){ return this.SUB[p.sub]||this.SUB.co2; },
  pv(τ,φ){ return 8*τ/(3*φ-1)-3/(φ*φ); },
  /* площадь под изотермой Ван-дер-Ваальса от a до b */
  integral(τ,a,b){ return 8*τ/3*Math.log((3*b-1)/(3*a-1))+3*(1/b-1/a); },
  /* корни уравнения π = π_vdW(φ) при φ > 1/3: 3πφ³ − (π + 8τ)φ² + 9φ − 3 = 0 */
  roots(τ,π){
    const f=φ=>3*π*φ*φ*φ-(π+8*τ)*φ*φ+9*φ-3, out=[];
    let a=0.3334, fa=f(a);
    for(let i=1;i<=3000;i++){
      const b=0.3334*Math.pow(60/0.3334,i/3000), fb=f(b);
      if(fa===0) out.push(a);
      else if(fa*fb<0){ let lo=a,hi=b,flo=fa; for(let k=0;k<70;k++){ const m=(lo+hi)/2, fm=f(m); if(flo*fm<=0) hi=m; else { lo=m; flo=fm; } } out.push((lo+hi)/2); }
      a=b; fa=fb;
    }
    return out;
  },
  _m:new Map(),
  /* правило Максвелла: {πн, φж, φп} или null выше критической температуры */
  maxwellOn(τ){
    if(!(τ<0.99999)) return null;
    const key_=τ.toFixed(6); if(this._m.has(key_)) return this._m.get(key_);
    // экстремумы петли: 4τφ³ = (3φ − 1)²
    const g=φ=>4*τ*φ*φ*φ-(3*φ-1)*(3*φ-1), exp_=[];
    let a=0.3334, ga=g(a);
    for(let i=1;i<=2000;i++){ const b=0.3334+i*0.0025, gb=g(b); if(ga*gb<0){ let lo=a,hi=b,glo=ga; for(let k=0;k<60;k++){ const m=(lo+hi)/2, gm=g(m); if(glo*gm<=0) hi=m; else { lo=m; glo=gm; } } exp_.push((lo+hi)/2); } a=b; ga=gb; }
    if(exp_.length<2){ this._m.set(key_,null); return null; }
    let lo=Math.max(1e-9,this.pv(τ,exp_[0])), hi=this.pv(τ,exp_[1]), res=null;
    for(let k=0;k<80;k++){
      const π=(lo+hi)/2, k2=this.roots(τ,π);
      if(k2.length<3){ break; }
      const phiL=k2[0], phiP=k2[k2.length-1], diffs=this.integral(τ,phiL,phiP)-π*(phiP-phiL);
      res={piN:π,phiL,phiP};
      if(diffs>0) lo=π; else hi=π;
    }
    this._m.set(key_,res); return res;
  },
  /* настоящая изотерма: горизонталь в куполе */
  piR(τ,φ){ const m=this.maxwellOn(τ); if(m&&φ>m.phiL&&φ<m.phiP) return m.piN; return this.pv(τ,φ); },
  liquidShare(τ,φ){ const m=this.maxwellOn(τ); if(!m) return 0; if(φ<=m.phiL) return 1; if(φ>=m.phiP) return 0; return (m.phiP-φ)/(m.phiP-m.phiL); },
  φ(p,t){ return p.phi0*Math.pow(p.phi1/p.phi0,clamp(t/p.dur,0,1)); },
  init(p){ return {t:0,event:null,__stop:null,tr:[[0,this.piR(p.tau,p.phi0)]]}; },
  /* Поле тетради: правило Максвелла с числами (площади петли над и под
     горизонталью равны) и давление при сжатии — с полкой насыщенного пара. */
  margin(s,p){
    const F=NB.fmt, v=this.vOf(p), φ=this.φ(p,s.t), m=this.maxwellOn(p.tau), MPa=π=>π*v.pc/1e6;
    const lines=[{t:`π = 8τ/(3φ − 1) − 3/φ² = ${F(this.piR(p.tau,φ))} при φ = ${F(φ)}`,c:'live'}];
    if(m){
      const d=this.integral(p.tau,m.phiL,m.phiP)-m.piN*(m.phiP-m.phiL);
      lines.push({t:`насыщенный пар: π = ${F(m.piN)} (${F(MPa(m.piN))} МПа)`,c:'theory'},
        {t:`∫π dφ − πΔφ на ${F(m.phiL)}…${F(m.phiP)} = ${F(Math.abs(d)<1e-9?0:d)}`,c:'theory'},
        {t:`жидкости x = (φп − φ)/(φп − φж) = ${F(100*this.liquidShare(p.tau,φ))} %`,c:'ink'});
    } else lines.push({t:'τ ≥ 1: петли нет, газ не сжижается',c:'theory'});
    return {lines, plots:[this.pvPlot(s,p),{title:'давление при сжатии p(t), МПа',xl:'t, с',x0:0,x1:p.dur,y0:0,dot:[s.t,MPa(this.piR(p.tau,φ))],
      series:[{pts:NB.col(s,1).map(q=>[q[0],MPa(q[1])]),kind:'live'},{f:t=>MPa(this.piR(p.tau,this.φ(p,t))),kind:'theory'}]}]};
  },
  /* p–V-диаграмма для поля: изотермы, купол, горизонталь Максвелла. Кэш по параметрам. */
  pvPlot(s,p){
    const τ=p.tau, key=[τ,p.dome,p.family,p.loop].join();
    if(!this._vk||this._vk.key!==key){
      const iso=t=>{ const r=[]; for(let i=0;i<=120;i++){ const φ=0.37*Math.pow(5.6/0.37,i/120); r.push([φ,this.piR(t,φ)]); } return r; };
      const ser=[];
      if(p.family) for(const t of [0.8,0.9,1,1.1,1.2]) if(Math.abs(t-τ)>0.004) ser.push({pts:iso(t),kind:'live',color:'--ink-3'});
      if(p.dome){ const L=[],R=[];
        for(let k=0;k<=30;k++){ const t=0.62+k*(0.999-0.62)/30, m=this.maxwellOn(t); if(m){ L.push([m.phiL,m.piN]); R.push([m.phiP,m.piN]); } }
        if(L.length) ser.push({pts:L.concat([[1,1]],R.reverse()),kind:'theory',color:'--second'}); }
      const m=this.maxwellOn(τ);
      if(m&&p.loop) ser.push({pts:[[m.phiL,m.piN],[m.phiP,m.piN]],kind:'theory'});
      ser.push({pts:iso(τ).map(q=>[q[0],m&&q[0]>m.phiL&&q[0]<m.phiP?m.piN:q[1]]),kind:'live'});
      this._vk={key,ser};
    }
    const φ=this.φ(p,s.t);
    return {title:'изотермы p/p_кр от V/V_кр: полка — сжижение',xl:'V/Vкр',x0:0.3,x1:Math.max(4,p.phi0),y0:0,y1:2,
      dot:[φ,this.piR(τ,φ)],series:this._vk.ser};
  },
  step(s,dt,p){
    if(s.event) return;
    s.t+=dt;
    NB.rec(s,[s.t,this.piR(p.tau,this.φ(p,s.t))],0.05,400);
    if(s.t>=p.dur){ s.t=p.dur; s.event={type:'end',t:s.t};
      const x=this.liquidShare(p.tau,this.φ(p,s.t));
      s.__stop=p.tau>=1?'Выше критической температуры газ не сжижается: жидкость так и не появилась'
        :`Сжатие окончено: жидкости ${(100*x).toFixed(0)} % по массе`; }
  },
  readouts(s,p){
    const v=this.vOf(p), φ=this.φ(p,s.t), π=this.piR(p.tau,φ), m=this.maxwellOn(p.tau), x=this.liquidShare(p.tau,φ);
    const out=[['t',s.t,'с'],['объём V / V_кр',φ,''],['давление p / p_кр',π,''],['давление p',π*v.pc/1e6,'МПа'],
      ['температура T',p.tau*v.Tc,'К']];
    if(m) out.push(['давление насыщенного пара',m.piN*v.pc/1e6,'МПа'],['доля жидкости по массе',100*x,'%']);
    return out;
  },
  graphs:[
    {label:'p(t) — давление при сжатии: горизонталь — кипение наоборот',unit:'МПа',series:['p'],
     get(s,p){ const S=SIMS.vdw; return [S.piR(p.tau,S.φ(p,s.t))*S.vOf(p).pc/1e6,null]; }},
    {label:'Доля жидкости',unit:'%',series:['жидкость'],get(s,p){ const S=SIMS.vdw; return [100*S.liquidShare(p.tau,S.φ(p,s.t)),null]; }}
  ],
  presets:[
    {name:'Ниже критической: газ сжижается',values:{tau:0.9,phi0:4,phi1:0.5}},
    {name:'Почти критическая: купол сужается',values:{tau:0.98,phi0:3,phi1:0.6}},
    {name:'Выше критической: жидкости не будет',values:{tau:1.15,phi0:4,phi1:0.5}},
    {name:'Холодный пар: длинная горизонталь',values:{tau:0.8,phi0:5,phi1:0.48}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-30)/(5*PX_PER_M),(H-30)/(6*PX_PER_M)),0.002,30);
    return {x:0,y:2.2,scale};
  },
  anchors(s,p){ return [{x:-1.4,y:0},{x:1.4,y:4.6}]; },
  /* Сцена — цилиндр под поршнем: слой жидкости и молекулы пара.
     Изотермы и p(t) — на полях. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3');
    const τ=p.tau, v2=this.vOf(p), m=this.maxwellOn(τ);
    const φ=this.φ(p,s.t), π=this.piR(τ,φ), x=this.liquidShare(τ,φ);
    const cx0=-1.3, cx1=1.3, y0=0, top=4.6, h=0.35+3.8*φ/Math.max(p.phi0,1);
    const hl=m&&x>0?h*x*m.phiL/φ:0;
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.2); ctx.beginPath(); ctx.moveTo(cx0,top); ctx.lineTo(cx0,y0); ctx.lineTo(cx1,y0); ctx.lineTo(cx1,top); ctx.stroke();
    NB.hatchRect(ctx,v,cx0-0.3,y0-0.3,cx1+0.3,y0,{gap:5,cross:true,alpha:0.6});
    if(hl>0){ NB.hatchRect(ctx,v,cx0,y0,cx1,y0+hl,{gap:4,alpha:0.7,color:acc});
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.moveTo(cx0,y0+hl); ctx.lineTo(cx1,y0+hl); ctx.stroke(); }
    // молекулы пара: плотность ~ 1/φ_п (или 1/φ без расслоения)
    const dens=m&&x>0&&x<1?1/m.phiP:1/φ, n=Math.round(clamp(80*dens,8,120));
    ctx.fillStyle=ink2; let seed=7;
    const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    if(h-hl>0.16) for(let i=0;i<n;i++){ const xx=cx0+0.08+rnd()*(cx1-cx0-0.16), yy=y0+hl+0.08+rnd()*(h-hl-0.16);
      ctx.beginPath(); ctx.arc(xx+0.04*Math.sin(s.t*3+i),yy,v.lw(1.8),0,7); ctx.fill(); }
    ctx.fillStyle=ink3; ctx.fillRect(cx0+0.03,y0+h,cx1-cx0-0.06,0.18);
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.moveTo(0,y0+h+0.18); ctx.lineTo(0,top+0.4); ctx.stroke();
    v.label(ctx,τ>=1?'газ (флюид)':x>=1?'жидкость':x>0?'жидкость и насыщенный пар':'пар',cx0-0.3,top+0.4,0,-12,acc);
    v.label(ctx,`T = ${(τ*v2.Tc).toFixed(τ*v2.Tc<20?1:0)} К,  p = ${NB.fmt(π*v2.pc/1e6)} МПа`,cx0-0.3,y0-0.3,0,16,ink2);
  }
},

});
