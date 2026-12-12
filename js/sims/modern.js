/* ===================== СТО, АТОМ, ЯДРО, ЧАСТИЦЫ =====================
   relforce — частица в однородном поле, сила F = qE постоянна. Импульс растёт
       линейно, p = Ft, а скорость — нет: v = c·(Ft)/√((mc)² + (Ft)²) < c.
       Кинетическая энергия K = (γ − 1)mc² равна работе F·x. Рядом —
       классическая частица с v = Ft/m, которая обгоняет свет.
   rutherford — альфа-частицы на ядре. Отталкивание U = K·d/r, где
       d = 2Z·k e²/K — расстояние наибольшего сближения при лобовом ударе
       (k e² = 1,44 МэВ·фм). Угол рассеяния tg(θ/2) = d/(2b). Прицельные
       параметры распределены по площади пучка, поэтому доля частиц,
       рассеянных на угол больше θ₀, равна (b(θ₀)/b_max)².
   chain — цепная реакция в шаре топлива. Нейтрон летит до деления в
       среднем λ_f, до захвата без деления — λ_c; деление даёт 2 или 3
       нейтрона (в среднем 2,5) и 200 МэВ. Из маленького шара нейтроны
       утекают — так появляется критический размер; стержни поглощают.
   shield — ионизирующие излучения: пробег альфа-частиц, поглощение бета-
       частиц, ослабление гамма-лучей I = I₀·e^(−μd). Мощность дозы гамма-
       источника Ḣ = Γ·A/r²·e^(−μd).
   tracks — камера Вильсона в магнитном поле: радиус трека r = p/(qB),
       густота капель растёт к концу пробега как 1/β². */
const MOD7={
  c:299792458, e:1.602176634e-19,
  /* генератор с зерном: опыт повторяется, а проверки воспроизводимы */
  rng(seedOf){ let s=(seedOf>>>0)||1; return ()=>{ s^=s<<13; s>>>=0; s^=s>>17; s^=s<<5; s>>>=0; return s/4294967296; }; }
};

Object.assign(SIMS,{
/* ------------------------------------------------------------------ */
relforce:{
  title:'Разгон постоянной силой: скорость упирается в c',
  schema:true, timeUnit:'нс',
  params:[
    {key:'part',label:'Частица',type:'select',default:'e',
     options:[{v:'e',t:'электрон: mc² = 0,511 МэВ'},{v:'p',t:'протон: mc² = 938 МэВ'}]},
    {key:'E',label:'Напряжённость поля E',unit:'МВ/м',min:0.1,max:20,step:0.1,default:1},
    {key:'cls',label:'Показать классическую частицу (v = Ft/m)',type:'check',default:true}
  ],
  M:{e:{m:9.1093837015e-31,mc2:0.51099895,name_:'электрон'},p:{m:1.67262192e-27,mc2:938.27208816,name_:'протон'}},
  hOf(p){ return this.M[p.part]||this.M.e; },
  F(p){ return MOD7.e*p.E*1e6; },
  τ(p){ return this.hOf(p).m*MOD7.c/this.F(p); },                       // с: время, за которое Ft = mc
  L0(p){ return this.hOf(p).m*MOD7.c*MOD7.c/this.F(p); },                // м: путь, на котором работа = mc²
  u(p,tn){ return this.F(p)*tn*1e-9/(this.hOf(p).m*MOD7.c); },         // Ft/mc
  γ(p,tn){ const u=this.u(p,tn); return Math.sqrt(1+u*u); },
  β(p,tn){ const u=this.u(p,tn); return u/Math.sqrt(1+u*u); },
  x(p,tn){ return this.L0(p)*(this.γ(p,tn)-1); },
  init(p){ return {t:0,event:null,__stop:null}; },
  step(s,dt,p){ s.t+=dt*this.τ(p)*1e9/2;                              // две секунды сцены — одно τ
    if(this.x(p,s.t)>6*this.L0(p)&&!s.event){ s.event={type:'far',t:s.t}; s.__stop='Частица ушла за край: скорость почти c, а энергия всё растёт'; } },
  readouts(s,p){
    const h=this.hOf(p), u=this.u(p,s.t), γ=this.γ(p,s.t);
    return [['t',s.t,'нс'],['импульс p = Ft',u*h.mc2,'МэВ/c'],['скорость v/c',this.β(p,s.t),''],['классическая оценка Ft/(mc)',u,''],
      ['лоренц-фактор γ',γ,''],['кинетическая энергия K = (γ − 1)mc²',(γ-1)*h.mc2,'МэВ'],['работа поля F·x',this.F(p)*this.x(p,s.t)/MOD7.e/1e6,'МэВ'],
      ['пройденный путь x',this.x(p,s.t),'м']];
  },
  graphs:[
    {label:'Скорость: теория относительности и классика',unit:'v/c',series:['СТО','классика'],
     get(s,p){ const S=SIMS.relforce; return [S.β(p,s.t),p.cls?S.u(p,s.t):null]; }},
    {label:'Лоренц-фактор',unit:'γ',series:['γ'],get(s,p){ return [SIMS.relforce.γ(p,s.t),null]; }}
  ],
  presets:[
    {name:'Электрон, 1 МВ/м',values:{part:'e',E:1,cls:true}},
    {name:'Протон в том же поле: в 1836 раз медленнее разгон',values:{part:'p',E:1,cls:true}},
    {name:'Сильное поле ускорителя: 20 МВ/м',values:{part:'e',E:20,cls:true}}
  ],
  explanations(p,s){ const β=this.β(p,s?s.t:0);
    return [[`импульс p = Ft растёт без предела, а скорость — нет: v = ${numberOnScene(β,4)}c`,css('--ink-2'),true]]; },
  textRef:34,
  fit(p,vp){ return fitWithCaption(vp,19.4,8.8,0,0,[],14); },
  /* Три дорожки сверху: свет, частица и «классическая» частица с v = Ft/m.
     Путь — в единицах L₀ = mc²/F: частица отстаёт от света навсегда ровно на L₀,
     классика обгоняет свет, чего не бывает. Внизу — v(t) и энергетический баланс. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), meas=v.c('--measure'), dang=v.c('--danger'), line=v.c('--line');
    const h=this.hOf(p), u=this.u(p,s.t), β=this.β(p,s.t), γ=this.γ(p,s.t), τn=this.τ(p)*1e9, tt=s.t/τn;
    const X0=-8.2, X1=9.2, Lm=6, k=(X1-X0)/Lm, d3=x=>numberOnScene(x,3);
    // шкала пути
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1);
    for(let i=0;i<=Lm;i++){ const x=X0+i*k; ctx.globalAlpha=.5; ctx.beginPath(); ctx.moveTo(x,0.95); ctx.lineTo(x,1.1); ctx.stroke(); ctx.globalAlpha=1; v.text(ctx,String(i),x,0.7,ink3,9,'center'); }
    v.text(ctx,'путь x, в единицах mc²/F',X1,0.25,ink3,9.5,'right');
    const lanes=[[3.9,'свет',meas],[2.9,h.name_,acc]].concat(p.cls?[[1.9,'классика',ink2]]:[]);
    for(const [y,name,col] of lanes){ ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(X0,y); ctx.lineTo(X1,y); ctx.stroke();
      v.text(ctx,name,X0-0.25,y,col,10.5,'right',true); }
    const runner=(y,x,col,hollow)=>{ const over=x>Lm, xx=X0+Math.min(x,Lm)*k;
      ctx.strokeStyle=col; ctx.globalAlpha=.35; ctx.lineWidth=v.lw(3); ctx.beginPath(); ctx.moveTo(X0,y); ctx.lineTo(xx,y); ctx.stroke(); ctx.globalAlpha=1;
      if(hollow){ ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.setLineDash([v.lw(3),v.lw(2)]); ctx.beginPath(); ctx.arc(xx,y,v.lw(6),0,7); ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle=col; ctx.beginPath(); ctx.arc(xx,y,v.lw(6),0,7); ctx.fill(); }
      if(over) v.text(ctx,'→ за краем',xx-0.3,y+0.38,col,9.5,'right'); };
    const xl=u, xp=this.x(p,s.t)/this.L0(p), xc=u*u/2;
    runner(3.9,xl,meas,false); runner(2.9,xp,acc,false); if(p.cls) runner(1.9,xc,xc>xl?dang:ink2,true);
    if(xl<=Lm&&xp<=Lm&&xl-xp>0.25){ const ya=3.4; ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); v.arrow(ctx,X0+xp*k,ya,X0+xl*k,ya,ink3); v.text(ctx,'отстаёт от света на mc²/F',X0+(xp+xl)/2*k,ya-0.24,ink3,9,'center'); }
    // низ слева: скорость от времени
    const T=Math.max(4,Math.ceil(tt)+1);
    ART.plot(ctx,v,{x:-8.2,y:-3.7,w:8.6,h:2.9,x0:0,x1:T,y0:0,y1:1.5,nx:4,ny:3,title:'скорость: СТО и классика',yl:'v/c',xl:'t, в единицах mc/F',
      series:[{f:t=>t/Math.sqrt(1+t*t),color:acc}].concat(p.cls?[{f:t=>t<=1.5?t:NaN,color:ink2,dash:true}]:[]),
      marks:[],dots:[{x:tt,y:β,color:acc}].concat(p.cls&&u<=1.5?[{x:tt,y:u,color:ink2}]:[])});
    { const Y=-3.7+2.9/1.5; ART.dashed(ctx,v,-8.2,Y,0.4,Y,meas,.8); v.text(ctx,'c',0.55,Y,meas,11,'left',true); }
    // низ справа: числа
    const bx=2.6, rows=[[`v = ${d3(β)}c`,acc,true],[`p = Ft = ${d3(u*h.mc2)} МэВ/c`,ink2,false],[`γ = ${d3(γ)}`,ink2,false],
      [`K = (γ − 1)mc² = ${d3((γ-1)*h.mc2)} МэВ`,ink2,false],[`работа поля F·x = ${d3(this.F(p)*this.x(p,s.t)/MOD7.e/1e6)} МэВ`,ink3,false]];
    v.text(ctx,`${h.name_} · mc² = ${d3(h.mc2)} МэВ · E = ${String(p.E).replace('.',',')} МВ/м`,bx,-0.35,ink3,10,'left');
    rows.forEach(([t,col,b],i)=>v.text(ctx,t,bx,-1.05-0.62*i,col,b?13:11,'left',b));
  }
},

/* ------------------------------------------------------------------ */
rutherford:{
  title:'Опыт Резерфорда: рассеяние альфа-частиц на ядре',
  schema:true,
  params:[
    {key:'K',label:'Энергия альфа-частиц K',unit:'МэВ',min:1,max:10,step:0.1,default:5},
    {key:'Z',label:'Мишень',type:'select',default:'79',
     options:[{v:'79',t:'золото, Z = 79'},{v:'47',t:'серебро, Z = 47'},{v:'29',t:'медь, Z = 29'},{v:'13',t:'алюминий, Z = 13'}]},
    {key:'bmax',label:'Полуширина пучка b_max',unit:'фм',min:50,max:600,step:5,default:250},
    {key:'rate',label:'Частиц в секунду',min:2,max:60,step:1,default:20},
    {type:'group',label:'Показывать'},
    {key:'hist',label:'Счётчик по углам и формула Резерфорда',type:'check',default:true}
  ],
  ke2:1.439964,                                                        // МэВ·фм
  d(p){ return 2*(+p.Z)*this.ke2/p.K; },                               // фм
  b90(p){ return this.d(p)/2; },
  θ(p,b){ return 2*Math.atan(this.d(p)/(2*Math.abs(b))); },
  WINDOW_:900,                                                            // фм от ядра до края
  init(p){ return {t:0,event:null,__stop:null,hOf:[],binsOf:new Array(18).fill(0),total:0,backward:0,traceOf:0,g:MOD7.rng(20240917),hits_:[]}; },
  step(s,dt,p){
    s.t+=dt;
    const V=520, d=this.d(p), W=this.WINDOW_;
    // новые частицы: прицельный параметр равномерно по площади круга b ≤ b_max
    s.traceOf+=dt*p.rate;
    // на краю окна частица уже чуть заторможена полем: полная энергия — K, как у прилетевшей из бесконечности
    // и момент импульса тот же, что на бесконечности: y₀·v₀ = b·V — прицельный параметр задан «издалека»
    while(s.traceOf>=1){ s.traceOf-=1; const b=p.bmax*Math.sqrt(s.g())*(s.g()<0.5?-1:1); s.hOf.push(this.startAt(b,V,d,W)); }
    // ускорение a = V²·d/(2r²) от ядра (отталкивание); шаг — скоростной Верле с шагом по расстоянию
    const ax=(x,y)=>{ const r2=x*x+y*y, r=Math.sqrt(r2), a=V*V*d/(2*r2); return [a*x/r,a*y/r]; };
    const step_=(q,h)=>{ const [a1,b1]=ax(q.x,q.y); q.vx+=a1*h/2; q.vy+=b1*h/2; q.x+=q.vx*h; q.y+=q.vy*h;
      const [a2,b2]=ax(q.x,q.y); q.vx+=a2*h/2; q.vy+=b2*h/2; };
    for(const q of s.hOf){ if(!q.isLive) continue;
      let rest=dt;
      while(rest>0){ const r=Math.hypot(q.x,q.y), h=Math.min(rest,0.04*Math.max(r,d*0.3)/V); step_(q,h); rest-=h; }
      const last=q.path_[q.path_.length-1]; if(Math.hypot(q.x-last[0],q.y-last[1])>8) q.path_.push([q.x,q.y]);
      if(Math.hypot(q.x,q.y)>W*1.02&&q.x*q.vx+q.y*q.vy>0){ q.isLive=false;            // вылетела из круга наружу
        // счётчик стоит «на бесконечности»: невидимо доводим копию траектории до 60 окон
        const k={x:q.x,y:q.y,vx:q.vx,vy:q.vy}; for(let i=0;i<4000&&Math.hypot(k.x,k.y)<60*W;i++) step_(k,0.1*Math.hypot(k.x,k.y)/V);
        const θ=Math.atan2(Math.abs(k.vy),k.vx); q.θ=θ; const i=Math.min(17,Math.floor(θ*180/Math.PI/10));
        s.binsOf[i]++; s.total++; if(θ>Math.PI/2) s.backward++; q.t=s.t;
        if(s.hits_){ s.hits_.push({ψ:Math.atan2(k.vy,k.vx),t:s.t}); if(s.hits_.length>500) s.hits_.shift(); } } }
    s.hOf=s.hOf.filter(q=>q.isLive||s.t-q.t<1.2);
    if(s.hOf.length>240) s.hOf.splice(0,s.hOf.length-240);
  },
  /* доля частиц с углом больше θ₀: (b(θ₀)/b_max)², b(θ₀) = (d/2)·ctg(θ₀/2) */
  startAt(b,V,d,W){ let y=b, v0=V;
    for(let i=0;i<4;i++){ v0=V*Math.sqrt(Math.max(0,1-d/Math.hypot(W,y))); y=b*V/Math.max(v0,1e-9); }
    return {x:-W,y,vx:v0,vy:0,path_:[[-W,y]],isLive:true}; },
  shareOf(p,θ0){ const b=this.d(p)/2/Math.tan(θ0/2); return Math.min(1,b*b/(p.bmax*p.bmax)); },
  readouts(s,p){
    return [['t',s.t,'с'],['наименьшее расстояние при лобовом ударе d',this.d(p),'фм'],['прицельный параметр для θ = 90°',this.b90(p),'фм'],
      ['ожидаемая доля отражённых назад',100*this.shareOf(p,Math.PI/2),'%'],['сосчитано частиц',s.total,''],
      ['отражено назад (θ > 90°)',s.total?100*s.backward/s.total:0,'%']];
  },
  graphs:[],
  presets:[
    {name:'Золото, 5 МэВ — как у Гейгера и Марсдена',values:{K:5,Z:'79',bmax:250}},
    {name:'Узкий пучок у самого ядра: много отражений',values:{K:5,Z:'79',bmax:80}},
    {name:'Алюминий: ядро слабее',values:{K:5,Z:'13',bmax:120}},
    {name:'Быстрые частицы: отражений меньше',values:{K:10,Z:'79',bmax:250}}
  ],
  /* на телефоне счётчик по углам стоит под кругом, а не справа */
  narrowly(W,H){ return (W||460)<1.05*(H||320); },
  fit(p,vp){ const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    if(this.narrowly(W,H)) return {x:0,y:p.hist?-650:0,scale:clamp(Math.min((W-16)/(1900*PX_PER_M),(H-20)/((p.hist?3200:1850)*PX_PER_M)),1e-6,30)};
    return {x:p.hist?260:0,y:0,scale:clamp(Math.min((W-20)/((p.hist?2500:1850)*PX_PER_M),(H-20)/(1850*PX_PER_M)),1e-6,30)}; },
  /* Модель: экран-кольцо вокруг ядра, как у Гейгера и Марсдена. Частицы
     пролетают, оставляя короткие хвосты, и вспыхивают на кольце там, куда
     улетели. Почти все вспышки — впереди, справа; изредка одна загорается
     сзади — частица подлетела к ядру почти в лоб и отскочила. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), ink=v.c('--ink'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), dang=v.c('--danger');
    const W=this.WINDOW_, d=this.d(p);
    // кольцо-экран и вспышки на нём
    ctx.strokeStyle=ink3; ctx.globalAlpha=.3; ctx.lineWidth=v.lw(6); ctx.beginPath(); ctx.arc(0,0,W,0,7); ctx.stroke(); ctx.globalAlpha=1;
    for(const u of s.hits_||[]){ const a2=Math.max(0,1-(s.t-u.t)/8), backward=Math.abs(u.ψ)>Math.PI/2;
      WAVES7.spark(ctx,v,W*Math.cos(u.ψ),W*Math.sin(u.ψ),backward?3.6:2.2,backward?dang:acc,a2*(backward?1:0.7)); }
    // пучок слева
    ctx.fillStyle=acc; ctx.globalAlpha=.06; ctx.fillRect(-W,-Math.min(p.bmax,W),W*0.35,2*Math.min(p.bmax,W)); ctx.globalAlpha=1;
    // ядро: зона, куда частице с энергией K не подойти ближе d
    ctx.fillStyle=dang; ctx.globalAlpha=.12; ctx.beginPath(); ctx.arc(0,0,Math.max(d,30),0,7); ctx.fill(); ctx.globalAlpha=1;
    ctx.fillStyle=dang; ctx.beginPath(); ctx.arc(0,0,Math.max(v.lw(4),7),0,7); ctx.fill();
    // траектории: короткие хвосты
    for(const q of s.hOf){ if(!q.isLive&&s.t-q.t>0.4) continue; const p2=q.path_, n=p2.length, from_=Math.max(0,n-14), a2=q.isLive?1:1-(s.t-q.t)/0.4;
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.3); ctx.globalAlpha=0.55*a2; ctx.beginPath();
      for(let i=from_;i<n;i++) i>from_?ctx.lineTo(p2[i][0],p2[i][1]):ctx.moveTo(p2[i][0],p2[i][1]); ctx.lineTo(q.x,q.y); ctx.stroke();
      if(q.isLive){ ctx.globalAlpha=1; ctx.fillStyle=acc; ctx.beginPath(); ctx.arc(q.x,q.y,v.lw(2.4),0,7); ctx.fill(); } }
    ctx.globalAlpha=1;
    v.text(ctx,'α →',-W,Math.min(p.bmax,W)+60,ink3,10.5,'left');
    if(!p.hist) return;
    // счётчик по углам: столбики — опыт, точки — формула Резерфорда
    const nd=typeof CW!=='undefined'&&this.narrowly(CW,CH);
    const gx=nd?-W*0.95:W*1.18, gy=nd?-W*2.35:-W*0.7, gw=nd?W*1.9:W*0.9, gh=nd?W*1.05:W*1.4, N=Math.max(1,s.total);
    const expect=i=>{ const a=this.shareOf(p,Math.max(1e-6,i*Math.PI/18)), b=i===17?0:this.shareOf(p,(i+1)*Math.PI/18); return N*(a-b); };
    const swing=Math.max(5,...s.binsOf.map(x=>x),...[1,2,3].map(expect)), logged=x=>Math.log10(1+x)/Math.log10(1+swing);
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(gx,gy); ctx.lineTo(gx+gw,gy); ctx.stroke();
    for(let i=0;i<18;i++){ const x=gx+gw*i/18, w=gw/18*0.78;
      ctx.fillStyle=i>=9?dang:acc; ctx.globalAlpha=.7; ctx.fillRect(x,gy,w,gh*logged(s.binsOf[i])); ctx.globalAlpha=1;
      if(i>0){ ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x+w/2,gy+gh*logged(expect(i)),v.lw(2.2),0,7); ctx.fill(); } }
    v.text(ctx,'0°',gx,gy-W*0.08,ink3,9.5,'left'); v.text(ctx,'180°',gx+gw,gy-W*0.08,ink3,9.5,'right');
    v.text(ctx,'• формула Резерфорда',gx+gw,gy+gh+W*0.06,ink2,9.5,'right');
  }
},

});
