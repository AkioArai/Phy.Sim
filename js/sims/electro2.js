/* ===================== ЗАРЯД В ПОЛЕ И ТОК В СРЕДАХ =====================
   beam — электронно-лучевая трубка. Электрон разгоняется напряжением U₀:
   v₀ = √(2eU₀/m). Между пластинами длиной L с зазором d и напряжением U
   на него действует постоянная сила eU/d — траектория парабола, на выходе
   смещение y₁ = UL²/(4dU₀). Дальше он летит прямо и попадает на экран на
   расстоянии D от пластин:  Y = (UL/2dU₀)·(L/2 + D).
   Движение интегрируется численно (RK4), а пятно на экране сверяется с
   формулой в проверках физики. Время — наносекунды.

   electrolysis — закон Фарадея. Через раствор соли металла валентности z
   течёт ток I; на катоде за время t выделяется масса  m = M·I·t/(zF).
   Секунда сцены — минута опыта. */
Object.assign(SIMS,{
beam:{
  title:'Электрон в поле конденсатора: электронно-лучевая трубка',
  timeUnit:'нс',
  gridUnit:'см',
  params:[
    {key:'U0',label:'Ускоряющее напряжение U₀',unit:'В',min:100,max:5000,step:10,default:1000},
    {key:'U', label:'Напряжение на пластинах U',unit:'В',min:-400,max:400,step:1,default:60},
    {key:'L', label:'Длина пластин L',unit:'см',min:1,max:10,step:0.1,default:4},
    {key:'d', label:'Зазор между пластинами d',unit:'см',min:0.5,max:4,step:0.1,default:1.5},
    {key:'D', label:'От пластин до экрана D',unit:'см',min:2,max:30,step:0.5,default:15},
    {type:'group',label:'Показывать'},
    {key:'field',label:'Поле между пластинами',type:'check',default:true},
    {key:'force',label:'Силу на электрон',type:'check',default:true}
  ],
  e:1.602176634e-19, me:9.1093837015e-31,
  v0(p){ return Math.sqrt(2*this.e*p.U0/this.me); },
  flight(p){ return (p.L+p.D)/100/this.v0(p)*1e9; },                     // нс
  /* численный пролёт одного электрона: путь и точка попадания */
  trajectory(p){
    const key_=[p.U0,p.U,p.L,p.d,p.D].join('|'); if(this._k&&this._k.key_===key_) return this._k;
    const L=p.L/100, d=p.d/100, D=p.D/100, a=this.e*p.U/(this.me*d), v0=this.v0(p);
    // шаги по времени: между пластинами сила постоянна, за ними её нет
    let x=0,y=0,vy=0,t=0, hit_=null; const path_=[[0,0,0]], n1=1500, h1=L/v0/n1;
    for(let i=0;i<n1;i++){
      const y2=y+vy*h1+a*h1*h1/2;
      if(Math.abs(y2)>=d/2){ // долетел до пластины внутри шага: время из квадратного уравнения
        const Y=Math.sign(y2)*d/2, A=a/2, B=vy, C=y-Y, D2=B*B-4*A*C;
        const τ=Math.abs(A)>1e-30?(-B+Math.sign(A)*Math.sqrt(Math.max(0,D2)))/(2*A):-C/B;
        hit_={x:x+v0*τ,y:Y,t:t+τ}; path_.push([hit_.x,Y,hit_.t]); break; }
      y=y2; vy+=a*h1; x+=v0*h1; t+=h1; path_.push([x,y,t]);
    }
    const y1=y;
    if(!hit_){ const n2=300, h2=D/v0/n2; for(let i=0;i<n2;i++){ y+=vy*h2; x+=v0*h2; t+=h2; path_.push([x,y,t]); } }
    this._k={key_,path_: path_,hit_,Y:hit_?null:y,y1,tMelt:L/v0,vy,v0};
    return this._k;
  },
  init(p){ return {t:0,event:null,__stop:null}; },
  step(s,dt,p){
    const T=this.flight(p); s.t+=dt*T/2.5;                               // пролёт — за 2,5 секунды сцены
    if(!s.event&&s.t>=T){ const tr=this.trajectory(p); s.event={type:'screen',t:s.t};
      if(tr.hit_) s.__stop=`Электрон попал в пластину: отклонение больше половины зазора`; }
  },
  margin(s,p){
    const F=NB.fmt, tr=this.trajectory(p), L=p.L/100, d=p.d/100, D=p.D/100;
    const y1=p.U*L*L/(4*d*p.U0), Y=p.U*L*(L/2+D)/(2*d*p.U0);
    const lines=[{t:`v₀ = √(2eU₀/m), U₀ = ${F(p.U0)} В → ${F(tr.v0/1e6)} Мм/с`,c:'theory'},
      {t:`y₁ = UL²/(4dU₀) = ${F(y1*1000)} мм`,c:'theory'}];
    if(tr.hit_) lines.push({t:`|y₁| > d/2 = ${F(d/2*1000)} мм — электрон попадает в пластину`,c:'live'});
    else lines.push({t:`Y = UL(L/2+D)/(2dU₀) = ${F(Y*1000)} мм, расчёт: ${F(tr.Y*1000)} мм`,c:'live'});
    return {lines, plots:[{title:'отклонение на экране Y(U), мм',xl:'U, В',x0:-Math.min(400,Math.ceil(2.4*d*d*p.U0/(L*L))),x1:Math.min(400,Math.ceil(2.4*d*d*p.U0/(L*L))),dot:tr.hit_?null:[p.U,tr.Y*1000],
      series:[{f:u=>{ const yy=u*L*L/(4*d*p.U0); return Math.abs(yy)>=d/2?NaN:u*L*(L/2+D)/(2*d*p.U0)*1000; },kind:'theory'}]}]};
  },
  readouts(s,p){
    const tr=this.trajectory(p), out=[['t',s.t,'нс'],['скорость после разгона v₀',tr.v0/1e6,'Мм/с'],
      ['время между пластинами',tr.tMelt*1e9,'нс'],['напряжённость между пластинами E',p.U/(p.d/100)/1000,'кВ/м']];
    if(tr.hit_) out.push(['попадает в пластину на расстоянии',tr.hit_.x*100,'см']);
    else out.push(['смещение на выходе из пластин y₁',tr.y1*1000,'мм'],['отклонение пятна на экране Y',tr.Y*1000,'мм'],
      ['угол вылета',Math.atan2(tr.vy,tr.v0)*180/Math.PI,'°']);
    return out;
  },
  graphs:[
    {label:'y(t) — отклонение электрона',unit:'мм',series:['y'],get(s,p){ const tr=SIMS.beam.trajectory(p), t=s.t*1e-9;
      let q=tr.path_[0]; for(const r of tr.path_){ if(r[2]>t) break; q=r; } return [q[1]*1000,null]; }}
  ],
  presets:[
    {name:'Осциллограф: пятно уходит на полтора сантиметра',values:{U0:1000,U:60,L:4,d:1.5,D:15}},
    {name:'Слишком большое напряжение — удар о пластину',values:{U0:1000,U:300,L:4,d:1.5,D:15}},
    {name:'Быстрые электроны отклоняются слабее',values:{U0:4000,U:60,L:4,d:1.5,D:15}},
    {name:'Минус на пластинах — луч вниз',values:{U0:1000,U:-80,L:4,d:1.5,D:15}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, span=p.L+p.D+6;
    const tr=this.trajectory(p), Yshift=tr.hit_?p.d/2:Math.abs(tr.Y*100);
    const scale=clamp(Math.min((W-30)/(span*PX_PER_M),(H-40)/(Math.max(5,p.d*2.4,2.6*Yshift)*PX_PER_M)),0.002,30);
    return {x:(p.L+p.D)/2-2,y:0,scale};
  },
  anchors(s,p){ return [{x:-4,y:0},{x:p.L+p.D,y:0}]; },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line'), ok=v.c('--ok');
    const tr=this.trajectory(p), L=p.L, d=p.d, D=p.D, k2=100;         // рисуем в сантиметрах
    // пушка
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.6); ctx.strokeRect(-4,-0.6,2.2,1.2);
    ctx.beginPath(); ctx.moveTo(-1.2,-0.8); ctx.lineTo(-1.2,-0.15); ctx.moveTo(-1.2,0.15); ctx.lineTo(-1.2,0.8); ctx.stroke();
    v.label(ctx,`пушка · U₀ = ${p.U0} В`,-4,-0.6,0,14,ink3);
    // пластины
    const pl=0.18;
    ctx.fillStyle=p.U>=0?dang:acc; ctx.fillRect(0,d/2,L,pl); ctx.fillStyle=p.U>=0?acc:dang; ctx.fillRect(0,-d/2-pl,L,pl);
    v.label(ctx,p.U>=0?'+':'−',L,d/2+pl,4,-6,ink2); v.label(ctx,p.U>=0?'−':'+',L,-d/2-pl,4,8,ink2);
    v.label(ctx,`U = ${p.U} В`,0,d/2+pl,0,-10,ink2);
    if(p.field&&p.U!==0){ ctx.strokeStyle=line; ctx.lineWidth=v.lw(1);
      for(let i=1;i<6;i++){ const x=L*i/6, z=p.U>0?-1:1; v.arrow(ctx,x,-z*d/2*0.8,x,z*d/2*0.8,line); } }
    // экран
    const xs=L+D, hs=Math.max(2.2,d*1.1,tr.Y?Math.abs(tr.Y*k2)*1.2:0); ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(3); ctx.beginPath(); ctx.moveTo(xs,-hs); ctx.lineTo(xs,hs); ctx.stroke();
    v.label(ctx,'экран',xs,-hs,-14,14,ink3);
    ctx.strokeStyle=line; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(-1.2,0); ctx.lineTo(xs,0); ctx.stroke(); ctx.setLineDash([]);
    // траектория до текущего момента — пунктиром целиком, жирно пройденное
    const t=s.t*1e-9;
    ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.4; ctx.beginPath();
    tr.path_.forEach((q,i)=>i?ctx.lineTo(q[0]*k2,q[1]*k2):ctx.moveTo(q[0]*k2,q[1]*k2)); ctx.stroke(); ctx.globalAlpha=1;
    // поток электронов: точки с шагом по времени
    const T=tr.path_[tr.path_.length-1][2], step_=T/10;
    ctx.fillStyle=sec;
    for(let k=0;k<10;k++){ const τ=((t+k*step_)%T+T)%T; let q=tr.path_[0]; for(const r of tr.path_){ if(r[2]>τ) break; q=r; }
      ctx.beginPath(); ctx.arc(q[0]*k2,q[1]*k2,v.lw(2.6),0,7); ctx.fill(); }
    if(p.force&&p.U!==0){ const x=Math.min(L*0.5,L); let q=tr.path_[0]; for(const r of tr.path_){ if(r[0]*k2>x) break; q=r; }
      if(q[0]*k2<=L&&!(tr.hit_&&tr.hit_.x*k2<x)){ const z=Math.sign(p.U); v.arrow(ctx,q[0]*k2,q[1]*k2,q[0]*k2,q[1]*k2+z*Math.min(d*0.35,1.2),ok);
        v.label(ctx,'F = eE',q[0]*k2,q[1]*k2+z*Math.min(d*0.35,1.2),6,z>0?-6:10,ok); } }
    if(tr.hit_){ ctx.fillStyle=dang; ctx.beginPath(); ctx.arc(tr.hit_.x*k2,tr.hit_.y*k2,v.lw(5),0,7); ctx.fill();
      v.label(ctx,'удар о пластину',tr.hit_.x*k2,tr.hit_.y*k2,6,tr.hit_.y>0?-12:14,dang); }
    else { ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(xs,tr.Y*k2,v.lw(6),0,7); ctx.fill();
      v.label(ctx,`Y = ${(tr.Y*1000).toFixed(1)} мм`,xs,tr.Y*k2,8,0,meas); }
  }
},

});
