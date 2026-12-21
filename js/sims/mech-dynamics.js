'use strict';
/* Сцены механики: динамика: второй закон, наклонная плоскость, петля, конический маятник, орбиты. */
Object.assign(SIMS,{
/* ================== ДИНАМИКА: ВТОРОЙ ЗАКОН, ТРЕНИЕ, УДАРЫ И ИМПУЛЬС ========= */
newton2:{
  title:'Второй закон, трение и удары',
  params:[
    {key:'n',label:'Число тел',min:1,max:3,step:1,default:2},

    {type:'group',label:'Тело 1'},
    {key:'m1',label:'Масса m₁',unit:'кг',min:0.1,max:2000,step:0.1,default:10},
    {key:'x1',label:'Координата x₀',unit:'м',min:-50,max:50,step:0.1,default:0},
    {key:'v1',label:'Скорость v₀',unit:'м/с',min:-50,max:50,step:0.1,default:0},
    {key:'r1',label:'Шероховатое (трение о поверхность)',type:'check',default:true},

    {type:'group',label:'Тело 2',showIf:p=>(p.n|0)>=2},
    {key:'m2',label:'Масса m₂',unit:'кг',min:0.1,max:2000,step:0.1,default:5},
    {key:'x2',label:'Координата x₀',unit:'м',min:-50,max:50,step:0.1,default:8},
    {key:'v2',label:'Скорость v₀',unit:'м/с',min:-50,max:50,step:0.1,default:0},
    {key:'r2',label:'Шероховатое',type:'check',default:true},

    {type:'group',label:'Тело 3',showIf:p=>(p.n|0)>=3},
    {key:'m3',label:'Масса m₃',unit:'кг',min:0.1,max:2000,step:0.1,default:5},
    {key:'x3',label:'Координата x₀',unit:'м',min:-50,max:50,step:0.1,default:16},
    {key:'v3',label:'Скорость v₀',unit:'м/с',min:-50,max:50,step:0.1,default:0},
    {key:'r3',label:'Шероховатое',type:'check',default:true},

    {type:'group',label:'Поверхности и удар'},
    {key:'mus',  label:'Статический коэффициент μs',min:0,max:2,step:0.01,default:0.5},
    {key:'mud',  label:'Кинетический коэффициент μd',min:0,max:2,step:0.01,default:0.35},
    {key:'e',    label:'Коэффициент восстановления e (0 — неупругий, 1 — упругий)',min:0,max:1,step:0.05,default:1},
    {key:'g',    label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},

    {type:'group',label:'Приложенная сила'},
    {key:'Flaw',   label:'Закон силы',type:'select',default:'const',options:[{v:'const',t:'постоянная F'},{v:'ramp',t:'растёт со временем: F = αt'}]},
    {key:'F',      label:'Сила F',unit:'Н',min:0,max:20000,step:1,default:0,showIf:p=>p.Flaw!=='ramp'},
    {key:'Fa',     label:'Скорость роста силы α',unit:'Н/с',min:0,max:5000,step:0.1,default:10,showIf:p=>p.Flaw==='ramp'},
    {key:'alpha',  label:'Угол приложения α',unit:'°',min:-89,max:89,step:1,default:0},
    {key:'applyTo',label:'К какому телу приложена',min:1,max:3,step:1,default:1,showIf:p=>(p.n|0)>=2},

    {type:'group',label:'Показывать'},
    {key:'dist',label:'Пройденное расстояние',type:'check',default:true},
    {key:'fbd', label:'Диаграмма сил',type:'check',default:true},
    {key:'poly',label:'Многоугольник сил',type:'check',default:false},

    {type:'group',label:'Остановка таймера'},
    {key:'stopHit', label:'При ударе тел',type:'check',default:true},
    {key:'stopSlip',label:'При срыве / проскальзывании',type:'check',default:true},
    {key:'stopRest',label:'Когда всё остановится',type:'check',default:false},
    {key:'tStop',   label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  N(p){ return Math.min(3,Math.max(1,p.n|0)); },
  /* сила постоянная или растущая F = αt */
  Fv(p,t){ return p.Flaw==='ramp'?(p.Fa||0)*Math.max(0,t):p.F; },
  /* к какому телу приложена сила: номер больше числа тел — последнее тело,
     иначе при n = 1 и «телу 2» сила молча пропадала бы */
  targetOf(p){ return Math.min(this.N(p),Math.max(1,p.applyTo|0)); },
  rough(p,i){ return [p.r1,p.r2,p.r3][i]; },
  mass(p,i){ return [p.m1,p.m2,p.m3][i]; },
  half(p,i){ return 0.25+0.12*Math.cbrt(this.mass(p,i)/10); },
  warn(p){
    if(p.mud>p.mus) return 'μd > μs: трение скольжения не может быть больше трения покоя.';
    const al=p.alpha*Math.PI/180;
    if(p.F*Math.sin(al)>=this.mass(p,this.targetOf(p)-1)*p.g && p.F>0)
      return 'Вертикальная составляющая силы больше веса: тело отрывается от поверхности.';
    if(this.N(p)>1){
      const xs=[p.x1,p.x2,p.x3].slice(0,this.N(p));
      for(let i=1;i<xs.length;i++) if(xs[i]<=xs[i-1]) return 'Тела заданы в перекрывающихся координатах: расставьте их по возрастанию x.';
    }
    return null;
  },
  init(p){
    const n=this.N(p);
    const b=[0,1,2].map(i=>({x:[p.x1,p.x2,p.x3][i], v:[p.v1,p.v2,p.v3][i], a:0, fr:0, N:0,
      x0:[p.x1,p.x2,p.x3][i], path:0}));   // x0 — старт, path — пройденный путь
    return {t:0,b,n,hits:0,dE:0,p0:this.mom(p,b,n),slip:false,event:null,__stop:null,tr:[]};
  },
  /* Поле тетради: трение покоя подстраивается под тягу, пока не упрётся в
     μs·N, потом сразу падает до μd·N — «срыв». Пороги — пунктиром. */
  margin(s,p){
    const F=NB.fmt, n=this.N(p), i=this.targetOf(p)-1, b=s.b[i], m=this.mass(p,i), al=p.alpha*Math.PI/180;
    const Fe=this.Fv(p,s.t), Fx=Fe*Math.cos(al), N=Math.max(0,m*p.g-Fe*Math.sin(al)), rough=this.rough(p,i);
    const lines=[{t:`F·cosα = ${F(Fx)} Н,  N = mg − F·sinα = ${F(N)} Н`,c:'ink'}];
    if(rough) lines.push({t:`покой: Fтр ≤ μs·N = ${F(p.mus*N)} Н,  скольжение: μd·N = ${F(p.mud*N)} Н`,c:'theory'});
    lines.push({t:`a = (F·cosα + Fтр)/m = (${F(Fx)} ${b.fr<0?'−':'+'} ${F(Math.abs(b.fr))})/${F(m)} = ${F(b.a)} м/с²`,c:'live'});
    if(n>1) lines.push({t:`импульс системы ${F(this.mom(p,s.b,n))} кг·м/с, ударов ${s.hits}`,c:'ink'});
    const T=Math.max(s.t,p.tStop>0?p.tStop:(p.Flaw==='ramp'?Math.max(4,1.5*(rough?p.mus*m*p.g:10)/Math.max(p.Fa*Math.cos(al),1e-9)):6));
    const S=j=>NB.col(s,j);
    const vs=[]; for(let k=0;k<n;k++) vs.push({pts:S(3+k),kind:'live',color:k?css('--second'):null});
    return { lines, plots:[
      {title:`тяга F·cosα и трение |Fтр| тела ${i+1}, Н`,xl:'t, с',x0:0,x1:T,y0:0,
       series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')}].concat(rough?[{f:()=>p.mus*N,kind:'theory'},{f:()=>p.mud*N,kind:'theory'}]:[])},
      {title:'скорости тел v(t), м/с: наклон — ускорение',xl:'t, с',x0:0,x1:T,series:vs} ]};
  },
  mom(p,b,n){ let s=0; for(let i=0;i<n;i++) s+=this.mass(p,i)*b[i].v; return s; },
  kin(p,b,n){ let s=0; for(let i=0;i<n;i++) s+=0.5*this.mass(p,i)*b[i].v**2; return s; },

  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt, n=this.N(p), g=p.g, al=p.alpha*Math.PI/180;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ s.t=p.tStop;
      s.event={t:p.tStop,type:'time'}; s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    s.t=t;
    const Fe=this.Fv(p,t), Fx=Fe*Math.cos(al), Fy=Fe*Math.sin(al);

    {
      /* --- независимые тела на поверхности + удары --- */
      for(let i=0;i<n;i++){
        const b=s.b[i], m=this.mass(p,i);
        const mine=(this.targetOf(p)===i+1);
        const fx=mine?Fx:0, fy=mine?Fy:0;
        const N=Math.max(0,m*g-fy);
        const muS=this.rough(p,i)?p.mus:0, muD=this.rough(p,i)?p.mud:0;
        let fr,a;
        if(Math.abs(b.v)<1e-6){
          if(Math.abs(fx)<=muS*N){ fr=-fx; a=0; }
          else { fr=-Math.sign(fx)*muD*N; a=(fx+fr)/m;
            if(!s.slip){ s.slip=true;
              if(p.stopSlip&&!(s.done&&s.done.slip)){ s.event={t,type:'slip'};
                s.__stop=`Срыв тела ${i+1}: F·cosα = ${Math.abs(fx).toFixed(1)} Н > μs·N = ${(muS*N).toFixed(1)} Н`;
                return; } }
            b.v+=a*dt; }                                       // из покоя тело трогается (раньше скорость не росла)
        } else {
          fr=-Math.sign(b.v)*muD*N; a=(fx+fr)/m;
          const vn=b.v+a*dt;
          if(Math.sign(vn)!==Math.sign(b.v)){                 // трение довело до нуля
            if(Math.abs(fx)<=muS*N){ b.v=0; a=0; fr=-fx; }    // и удерживает — стоп
            else { b.v=vn; }                                   // силы хватает — едет дальше
          } else b.v=vn;
        }
        b.a=a; b.fr=fr; b.N=N;
        const dxStep=b.v*dt; b.x+=dxStep; b.path+=Math.abs(dxStep);
      }
      /* удары: импульс сохраняется всегда, энергия — только при e = 1 */
      for(let i=0;i<n-1;i++){
        const A=s.b[i], Bb=s.b[i+1];
        const hA=this.half(p,i), hB=this.half(p,i+1);
        const gap=hA+hB;
        // геометрический запрет проникновения (на случай слипшихся тел при e=0)
        if(Bb.x-A.x<gap-1e-9 && Math.abs(A.v-Bb.v)<1e-6){
          const mid=(A.x+Bb.x)/2; A.x=mid-gap/2; Bb.x=mid+gap/2;
        }
        if(Bb.x-A.x<=gap && A.v>Bb.v){
          const mA=this.mass(p,i), mB=this.mass(p,i+1), e=p.e;
          const pBefore=mA*A.v+mB*Bb.v, eBefore=0.5*mA*A.v**2+0.5*mB*Bb.v**2;
          const uA=((mA-e*mB)*A.v+(1+e)*mB*Bb.v)/(mA+mB);
          const uB=((mB-e*mA)*Bb.v+(1+e)*mA*A.v)/(mA+mB);
          A.v=uA; Bb.v=uB; s.hits++;
          s.dE=eBefore-(0.5*mA*uA**2+0.5*mB*uB**2);
          const ov=(hA+hB)-(Bb.x-A.x); A.x-=ov/2; Bb.x+=ov/2;
          if(p.stopHit&&!(s.done&&s.done.hit)){
            s.event={t,type:'hit',i};
            s.__stop=`Удар тел ${i+1} и ${i+2}: импульс ${pBefore.toFixed(2)} → ${(mA*uA+mB*uB).toFixed(2)} кг·м/с (сохранился), потеря энергии ${s.dE.toFixed(2)} Дж`;
            return;
          }
        }
      }
    }
    { const i=this.targetOf(p)-1, Fe=this.Fv(p,s.t); NB.rec(s,[s.t,Fe*Math.cos(al),Math.abs(s.b[i].fr)].concat(s.b.slice(0,n).map(q=>q.v)),0.04,250); }
    if(p.stopRest && !(s.done&&s.done.rest) && s.t>0.3 &&
       s.b.slice(0,n).every(b=>Math.abs(b.v)<1e-4)){
      s.event={t,type:'rest'};
      s.__stop=`Все тела остановились: t = ${s.t.toFixed(3)} с`;
      return;
    }
    // защита от «улёта в бесконечность»: тело ушло далеко за пределы сцены
    const lim=Math.max(120, 40+Math.abs(s.p0)*4);
    if(!(s.done&&s.done.away) && s.b.slice(0,n).some(b=>Math.abs(b.x)>lim)){
      s.event={t,type:'away'};
      s.__stop=`Тело ушло за пределы сцены (движение без сил равномерно и не заканчивается само).`;
    }
  },

  anchors(s,p){ const n=this.N(p); return s.b.slice(0,n).map(b=>({x:b.x,y:0})).concat([{x:0,y:0}]); },
  readouts(s,p){
    const n=this.N(p);
    const out=[['t',s.t,'с']];
    if(p.Flaw==='ramp') out.push(['сила F = αt',this.Fv(p,s.t),'Н']);
    for(let i=0;i<n;i++){
      const b=s.b[i], tag=n>1?` ${i+1}`:'';
      out.push([`x${tag}`,b.x,'м'],[`v${tag}`,b.v,'м/с'],[`a${tag}`,b.a,'м/с²'],
               [`импульс${tag}`,this.mass(p,i)*b.v,'кг·м/с'],[`трение${tag}`,Math.abs(b.fr),'Н']);
    }
    out.push(['ИМПУЛЬС Σp',this.mom(p,s.b,n),'кг·м/с'],
             ['начальный Σp',s.p0,'кг·м/с'],
             ['кин. энергия ΣE',this.kin(p,s.b,n),'Дж'],
             ['ударов',s.hits,''],
             ['потеря энергии в ударе',s.dE,'Дж']);
    return out;
  },
  graphs:[
    {label:'Σp(t) — суммарный импульс',unit:'кг·м/с',series:['Σp'],
     get(s,p){ const S=SIMS.newton2; return [S.mom(p,s.b,S.N(p)),null]; }},
    {label:'ΣE(t) — кинетическая энергия',unit:'Дж',series:['ΣE'],
     get(s,p){ const S=SIMS.newton2; return [S.kin(p,s.b,S.N(p)),null]; }},
    {label:'v(t) — скорости тел',unit:'м/с',series:['тело 1','тело 2'],
     get(s,p){ return [s.b[0].v, SIMS.newton2.N(p)>1?s.b[1].v:null]; }}
  ],
  presets:[
    {name:'Сила растёт: брусок трогается и разгоняется',values:{n:1,m1:4,x1:0,v1:0,r1:true,mus:0.4,mud:0.3,e:1,g:9.8,Flaw:'ramp',Fa:5,F:0,alpha:0,applyTo:1,stopHit:false,stopSlip:false,stopRest:false,tStop:10}},
    {name:'Пример 2 (Орир): торможение авто, μ = 0,8',
     values:{n:1,m1:1500,x1:0,v1:16.67,r1:true,F:0,alpha:0,mus:0.8,mud:0.8,
             stopRest:true,stopSlip:false,stopHit:false,tStop:0}},
    {name:'Пример 2 (Орир): разгон, тяга 0,4·mg',
     values:{n:1,m1:1500,x1:0,v1:0,r1:false,F:5880,alpha:0,mus:0,mud:0,
             stopSlip:false,stopRest:false,tStop:5}},
    {name:'Сила меньше порога — тело стоит',
     values:{n:1,m1:10,x1:0,v1:0,r1:true,F:30,alpha:0,mus:0.5,mud:0.35,tStop:4}},
    {name:'Абсолютно упругий удар (e = 1), равные массы',
     values:{n:2,m1:2,x1:0,v1:6,r1:false,m2:2,x2:8,v2:0,r2:false,
             e:1,F:0,mus:0,mud:0,stopHit:true,tStop:0}},
    {name:'Абсолютно неупругий удар (e = 0): тела слипаются',
     values:{n:2,m1:2,x1:0,v1:6,r1:false,m2:4,x2:8,v2:0,r2:false,
             e:0,F:0,mus:0,mud:0,stopHit:true,tStop:0}},
    {name:'Встречный удар: импульс сохраняется',
     values:{n:2,m1:3,x1:0,v1:5,r1:false,m2:1,x2:10,v2:-5,r2:false,
             e:0.5,F:0,mus:0,mud:0,stopHit:true,tStop:0}},
    {name:'Три тела: цепочка ударов',
     values:{n:3,m1:2,x1:0,v1:6,r1:false,m2:2,x2:6,v2:0,r2:false,
             m3:2,x3:12,v3:0,r3:false,e:1,F:0,mus:0,mud:0,stopHit:false,tStop:6}},
    {name:'Три тела: цепочка упругих ударов',
     values:{n:3,m1:2,x1:0,v1:6,r1:false,m2:2,x2:6,v2:0,r2:false,
             m3:2,x3:12,v3:0,r3:false,e:1,F:0,mus:0,mud:0,stopHit:false,tStop:6}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, n=this.N(p);
    const xs=[p.x1,p.x2,p.x3].slice(0,n);
    const lo=Math.min(...xs)-3, hi=Math.max(...xs)+Math.max(12,Math.abs(p.v1)*2)+3;
    const spanX=Math.max(hi-lo,10);
    const scale=clamp(Math.min((W-60)/(spanX*PX_PER_M),(H-70)/(10*PX_PER_M)),0.002,30);
    return {x:(lo+hi)/2,y:2,scale};
  },
  draw(ctx,s,v,p){
    const n=this.N(p), cols=[v.c('--accent'),v.c('--second'),v.c('--measure')];
    // пол
    ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
    ctx.beginPath(); ctx.moveTo(-1e3,0); ctx.lineTo(1e3,0); ctx.stroke();
    ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
    for(let k=-60;k<300;k+=0.9){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.35,-0.35); ctx.stroke(); }

    const al=p.alpha*Math.PI/180, Fe=this.Fv(p,s.t), Fx=Fe*Math.cos(al), Fy=Fe*Math.sin(al);

    {
      for(let i=0;i<n;i++){
        const b=s.b[i], h=this.half(p,i);
        ctx.fillStyle=cols[i%3]; ctx.fillRect(b.x-h,0,2*h,2*h);
        v.label(ctx,`m${'₁₂₃'[i]} = ${this.mass(p,i)} кг`,b.x,2*h,-30,-12,cols[i%3]);
        v.label(ctx,this.rough(p,i)?'шероховатое':'гладкое',b.x,0,-26,16,v.c('--ink-3'));
        if(Math.abs(b.v)>0.02) v.arrow(ctx,b.x,h,b.x+b.v*0.35,h,v.c('--measure'));
        v.label(ctx,`v = ${b.v.toFixed(2)} м/с`,b.x,h,10,-14,v.c('--measure'));
        // ПРОЙДЕННОЕ РАССТОЯНИЕ: линия от старта до текущего положения
        if(p.dist!==false){
          const yd=-0.8-i*0.75, dx=b.x-b.x0;
          ctx.strokeStyle=cols[i%3]; ctx.globalAlpha=.75; ctx.lineWidth=v.lw(1.5);
          ctx.beginPath(); ctx.moveTo(b.x0,yd); ctx.lineTo(b.x,yd); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(b.x0,yd-0.18); ctx.lineTo(b.x0,yd+0.18);
          ctx.moveTo(b.x,yd-0.18); ctx.lineTo(b.x,yd+0.18); ctx.stroke();
          ctx.globalAlpha=1;
          if(Math.abs(dx)>0.15) v.arrow(ctx,b.x0,yd,b.x,yd,cols[i%3]);
          // пунктир от тела вниз к отметке
          ctx.strokeStyle=cols[i%3]; ctx.globalAlpha=.3; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.lineWidth=v.lw(1);
          ctx.beginPath(); ctx.moveTo(b.x,0); ctx.lineTo(b.x,yd); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha=1;
          const same=Math.abs(b.path-Math.abs(dx))<0.02;
          v.label(ctx,`s${'₁₂₃'[i]} = ${b.path.toFixed(2)} м`+(same?'':` (смещение ${dx.toFixed(2)} м)`),
            (b.x0+b.x)/2,yd,-30,-9,cols[i%3]);
        }
        if(p.fbd && this.targetOf(p)===i+1){
          const F=[{fx:0,fy:-this.mass(p,i)*p.g,label:'Fg',color:v.c('--ink-2')},
                   {fx:0,fy:b.N,label:'N',color:v.c('--second')},
                   {fx:b.fr,fy:0,label:'Fтр',color:v.c('--measure')}];
          if(Fe>0) F.push({fx:Fx,fy:Fy,label:'F',color:v.c('--accent')});
          v.fbd(ctx,{x:b.x,y:h,forces:F,len:2.6,resultant:true,sum:p.poly?{x:b.x+8,y:6}:null});
        }
      }
      v.label(ctx,`Σp = ${this.mom(p,s.b,n).toFixed(2)} кг·м/с   (было ${s.p0.toFixed(2)})`,
        s.b[0].x-2,7.2,0,0,v.c('--ink-3'));
      if(s.hits) v.label(ctx,`ударов: ${s.hits}   потеря энергии: ${s.dE.toFixed(2)} Дж`,
        s.b[0].x-2,6.4,0,0,v.c('--ink-3'));
    }
  }
},

/* ================= ДИНАМИКА: НАКЛОННАЯ ПЛОСКОСТЬ ================= */
incline:{
  title:'Наклонная плоскость',
  /* брусок можно пустить вверх от основания или вниз с вершины, через
     блок на вершине перекинуть нить с грузом m₂, а длину плоскости — сделать
     зависимой от угла при постоянном основании b (задача о самом быстром
     спуске). Координата s отсчитывается от вершины вниз по склону, скорость v
     положительна вниз. Трение всегда против скорости, а в покое — трение покоя,
     пока хватает μs·N. Разворот бруска ловится точно (корень на шаге). */
  params:[
    {type:'group',label:'Тело и плоскость'},
    {key:'m',   label:'Масса бруска m',unit:'кг',min:0.1,max:1000,step:0.1,default:5},
    {key:'th',  label:'Угол наклона θ',unit:'°',min:0,max:85,step:0.5,default:20},
    {key:'mus', label:'Статический коэффициент μs',min:0,max:2,step:0.01,default:0.36},
    {key:'mud', label:'Кинетический коэффициент μd',min:0,max:2,step:0.01,default:0.30},
    {key:'g',   label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},
    {key:'L',   label:'Длина плоскости L',unit:'м',min:1,max:200,step:0.5,default:10,showIf:p=>!p.baseFix},
    {key:'baseFix',label:'Держать постоянным основание (длина зависит от угла)',type:'check',default:false},
    {key:'b',   label:'Основание b',unit:'м',min:0.5,max:200,step:0.1,default:8,showIf:p=>!!p.baseFix},
    {type:'group',label:'Пуск'},
    {key:'start',label:'Откуда',type:'select',default:'top',options:[{v:'top',t:'с вершины вниз'},{v:'bottom',t:'от основания вверх'}]},
    {key:'v0',  label:'Начальная скорость вдоль плоскости',unit:'м/с',min:0,max:100,step:0.1,default:0},
    {type:'group',label:'Груз на нити через блок'},
    {key:'m2',  label:'Масса подвешенного груза m₂ (0 — без нити)',unit:'кг',min:0,max:1000,step:0.1,default:0},
    {type:'group',label:'Режим'},
    {key:'auto',label:'Медленно поднимать плоскость до срыва',type:'check',default:false},
    {key:'rate',label:'Скорость подъёма',unit:'°/с',min:0.5,max:30,step:0.5,default:3},
    {key:'fbd', label:'Диаграмма сил',type:'check',default:true},
    {key:'poly',label:'Многоугольник сил',type:'check',default:true},
    {key:'dist',label:'Пройденный путь',type:'check',default:true},
    {type:'group',label:'Остановка таймера'},
    {key:'stopSlip',  label:'В момент срыва (tg θ = μs)',type:'check',default:true},
    {key:'stopBottom',label:'У основания плоскости',type:'check',default:true},
    {key:'stopTurn',  label:'В верхней точке подъёма (брусок остановился)',type:'check',default:false},
    {key:'tStop',     label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  warn(p){
    if(p.mud>p.mus) return 'μd > μs: трение скольжения не может превышать трение покоя.';
    return null;
  },
  ang(s,p){
    if(s.thSlip!=null) return s.thSlip;               // после срыва плоскость больше не поднимаем
    return p.auto ? Math.min(p.th + p.rate*s.t, 85) : p.th;
  },
  Leff(s,p){ const th=this.ang(s,p)*Math.PI/180; return p.baseFix?p.b/Math.max(Math.cos(th),1e-6):p.L; },
  /* силы при скорости v (вдоль склона, + вниз); груз m₂ тянет вверх по склону */
  forces(s,p,v){
    v=v==null?s.v:v;
    const th=this.ang(s,p)*Math.PI/180, m2=p.m2||0, M=p.m+m2;
    const Fg=p.m*p.g, along=Fg*Math.sin(th), N=Fg*Math.cos(th), lim=p.mus*N;
    const drive=along-m2*p.g;                       // движущая сила системы, + вниз по склону
    const moving=Math.abs(v)>1e-9;
    const stuck=!moving&&Math.abs(drive)<=lim;
    const fr=stuck?-drive:moving?-Math.sign(v)*p.mud*N:-Math.sign(drive)*p.mud*N;
    const a=stuck?0:(drive+fr)/M;
    return {th,Fg,along,N,lim,fr,stuck,a,drive,T:m2*(p.g+a)};
  },
  init(p){ const s0={t:0,s:0,v:0,slipped:false,stopped:false,thSlip:null,event:null,__stop:null,tUp:NaN,tDown:NaN,tTurn:NaN};
    const L=this.Leff(s0,p);
    if(p.start==='bottom'){ s0.s=L; s0.v=-(p.v0||0); } else { s0.s=0; s0.v=p.v0||0; }
    s0.s0=s0.s; if(Math.abs(s0.v)>1e-9){ s0.slipped=true; s0.thSlip=p.auto?p.th:null; }
    s0.tr=[[0,s0.s,s0.v]];
    return s0; },
  /* ускорение бруска (+ вниз по склону) при угле deg, если он уже едет вниз */
  aDown(p,deg){ const th=deg*Math.PI/180, m2=p.m2||0; return (p.m*p.g*(Math.sin(th)-p.mud*Math.cos(th))-m2*p.g)/(p.m+m2); },
  /* Поле тетради: s(t) — парабола с a = g(sinθ − μd·cosθ); ускорение как
     функция угла — с порогом срыва tg θ = μs */
  margin(s,p){
    const F=NB.fmt, f=this.forces(s,p), deg=this.ang(s,p), m2=p.m2||0, thS=Math.atan(p.mus)*180/Math.PI;
    const lines=[{t:`N = mg·cosθ = ${F(f.N)} Н,  mg·sinθ = ${F(f.along)} Н`,c:'ink'},
      m2>0?{t:`a = (mg·sinθ − m₂g + Fтр)/(m + m₂) = ${F(f.a)} м/с²`,c:'live'}
          :{t:`a = g(sinθ ∓ μd·cosθ) = ${F(f.a)} м/с²`,c:'live'},
      {t:`срыв из покоя при tg θ = μs: θ = ${F(thS)}°`,c:'theory'}];
    const L=this.Leff(s,p), T=Math.max(s.t,p.tStop>0?p.tStop:6);
    const a0=this.forces({t:0,s:s.s0,v:(s.tr[0]||[0,0,0])[2],thSlip:null},p).a, v0=(s.tr[0]||[0,0,0])[2];
    const simple=!p.auto&&m2===0&&(v0>=0);
    return { lines, plots:[
      {title:'путь вдоль склона s(t), м (от вершины)',xl:'t, с',x0:0,x1:T,y0:0,y1:L,dot:[s.t,s.s],
       series:[{pts:NB.col(s,1),kind:'live'}].concat(simple&&a0>0||v0>0?[{f:t=>{ const q=s.s0+v0*t+a0*t*t/2; return q>L?NaN:q; },kind:'theory'}]:[])},
      {title:'ускорение вниз a(θ), м/с²: левее порога брусок стоит',xl:'θ, °',x0:0,x1:85,y0:0,y1:p.g,dot:[deg,Math.max(0,f.a)],
       series:[{f:d=>d<thS&&m2===0?0:Math.max(0,this.aDown(p,d)),kind:'theory'}]} ]};
  },
  step(s,dt,p){
    if(s.event) return;
    let t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ t=p.tStop; }
    if(s.stopped){ s.t=t; if(p.tStop>0&&t>=p.tStop){ s.event={t,type:'time'}; s.__stop=`Остановка по времени: t = ${t.toFixed(2)} с`; } return; }
    const n=8, h=(t-s.t)/n;
    for(let k=0;k<n;k++){
      const t0=s.t;
      let f=this.forces(s,p);
      if(f.stuck){ s.t=t0+h; continue; }                     // держится трением покоя
      if(!s.slipped){ const thd=this.ang(s,p); s.slipped=true; s.thSlip=thd;
        if(p.stopSlip&&!(s.done&&s.done.slip)&&Math.abs(s.v)<1e-9){ s.t=t0; s.event={t:t0,type:'slip',th:thd};
          s.__stop=`Срыв при θ = ${thd.toFixed(2)}°  ⇒  μs = tg θ = ${Math.tan(thd*Math.PI/180).toFixed(3)}`; return; } }
      let v1=s.v+f.a*h;
      if(Math.abs(s.v)>1e-9&&Math.sign(v1)!==Math.sign(s.v)){     // брусок остановился на шаге
        const τ=-s.v/f.a; s.s+=s.v*τ+f.a*τ*τ/2; s.t=t0+τ; s.v=0;
        if(isNaN(s.tTurn)){ s.tTurn=s.t; if(s.s0>this.Leff(s,p)-1e-9&&p.start==='bottom') s.tUp=s.t; }
        if(p.stopTurn&&!(s.done&&s.done.turn)){ s.event={t:s.t,type:'turn'};
          s.__stop=`Брусок остановился: t = ${s.t.toFixed(3)} с, путь ${Math.abs(s.s-s.s0).toFixed(2)} м`; return; }
        continue; }
      s.s+=s.v*h+f.a*h*h/2; s.v=v1; s.t=t0+h;
      const L=this.Leff(s,p);
      if(s.s>=L&&s.v>0){ const over=s.s-L, τ=over/Math.max(s.v,1e-9); s.t-=τ; s.v-=f.a*τ; s.s=L;
        if(!isNaN(s.tTurn)&&isNaN(s.tDown)) s.tDown=s.t-s.tTurn;
        s.stopped=true; s.v=Math.max(s.v,0);
        if(p.stopBottom&&!(s.done&&s.done.bottom)){ s.event={t:s.t,type:'bottom'};
          s.__stop=`Брусок у основания: t = ${s.t.toFixed(3)} с, v = ${s.v.toFixed(2)} м/с`; }
        s.v=s.event?s.v:0; return; }
      if(s.s<=0&&s.v<0){ s.s=0; s.stopped=true; s.event={t:s.t,type:'top'}; s.__stop=`Брусок дошёл до вершины: t = ${s.t.toFixed(3)} с, v = ${(-s.v).toFixed(2)} м/с`; return; }
    }
    s.t=t; NB.rec(s,[s.t,s.s,s.v],0.04,250);
    if(p.tStop>0&&t>=p.tStop){ s.event={t,type:'time'}; s.__stop=`Остановка по времени: t = ${t.toFixed(2)} с`; }
  },
  geom(s,p){                       // положение бруска на плоскости (вершина в (0,H))
    const th=this.ang(s,p)*Math.PI/180, L=this.Leff(s,p), H=L*Math.sin(th), X=L*Math.cos(th);
    const x=s.s*Math.cos(th), y=H-s.s*Math.sin(th);
    return {th,H,X,x,y,L};
  },
  anchors(s,p){ const G=this.geom(s,p); return [{x:0,y:0},{x:0,y:G.H},{x:G.X,y:0},{x:G.x,y:G.y}]; },
  readouts(s,p){
    const f=this.forces(s,p), th=this.ang(s,p), out=[['t',s.t,'с'],['угол θ',th,'°'],['tg θ',Math.tan(th*Math.PI/180),''],
      ['вес mg',f.Fg,'Н'],['скатывающая mg·sinθ',f.along,'Н'],['реакция N = mg·cosθ',f.N,'Н'],
      ['порог μs·N',f.lim,'Н'],['модуль трения',Math.abs(f.fr),'Н'],
      ['a (вниз по склону)',f.a,'м/с²'],['путь по плоскости',Math.abs(s.s-s.s0),'м'],['v (вниз по склону)',s.v,'м/с']];
    if(p.baseFix) out.push(['длина плоскости',this.Leff(s,p),'м']);
    if(p.start==='bottom'||!isNaN(s.tTurn)) out.push(['время до остановки',s.tTurn,'с'],['время обратного спуска',s.tDown,'с']);
    out.push(['θ срыва = arctg μs',Math.atan(p.mus)*180/Math.PI,'°']);
    return out;
  },
  graphs:[
    {label:'v(t) — скорость вдоль плоскости (вниз)',unit:'м/с',series:['v'],get:s=>[s.v,null]},
    {label:'s(t) — координата от вершины',unit:'м',series:['s'],get:s=>[s.s,null]},
    {label:'θ(t) — угол наклона',unit:'°',series:['θ'],get(s,p){ return [SIMS.incline.ang(s,p),null]; }}
  ],
  presets:[
    {name:'Пример 3 (Орир): поднимаем до срыва — найти μs',
     values:{m:5,th:5,mus:0.36,mud:0.30,g:9.8,L:10,baseFix:false,start:'top',v0:0,m2:0,auto:true,rate:3,stopSlip:true,stopBottom:true,stopTurn:false,tStop:0}},
    {name:'Скольжение при θ = 30°',
     values:{m:5,th:30,mus:0.36,mud:0.30,g:9.8,L:10,baseFix:false,start:'top',v0:0,m2:0,auto:false,stopSlip:false,stopBottom:true,stopTurn:false,tStop:0}},
    {name:'Брусок держится: θ = 15°, μs = 0,4',
     values:{m:5,th:15,mus:0.4,mud:0.3,g:9.8,L:10,baseFix:false,start:'top',v0:0,m2:0,auto:false,stopSlip:true,stopBottom:true,stopTurn:false,tStop:6}},
    {name:'Гладкая плоскость (μ = 0)',
     values:{m:5,th:30,mus:0,mud:0,g:9.8,L:10,baseFix:false,start:'top',v0:0,m2:0,auto:false,stopSlip:false,stopBottom:true,stopTurn:false,tStop:0}},
    {name:'Толчок вверх: подъём и спуск',
     values:{m:5,th:15,mus:0.2,mud:0.16,g:9.8,L:20,baseFix:false,start:'bottom',v0:6,m2:0,auto:false,stopSlip:false,stopBottom:true,stopTurn:false,tStop:0}},
    {name:'Груз на нити тянет брусок вверх',
     values:{m:5,th:30,mus:0.15,mud:0.1,g:9.8,L:10,baseFix:false,start:'bottom',v0:0,m2:4,auto:false,stopSlip:false,stopBottom:true,stopTurn:false,tStop:0}},
    {name:'Самый быстрый спуск: основание постоянно',
     values:{m:5,th:49,mus:0.14,mud:0.14,g:9.8,baseFix:true,b:8,start:'top',v0:0,m2:0,auto:false,stopSlip:false,stopBottom:true,stopTurn:false,tStop:0}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, L=p.baseFix?p.b/Math.max(Math.cos(p.th*Math.PI/180),0.2):p.L;
    const spanX=L*2.0, spanY=L*1.75;
    const scale=clamp(Math.min((W-60)/(spanX*PX_PER_M),(H-60)/(spanY*PX_PER_M)),0.002,30);
    return {x:L*0.5,y:L*0.5,scale};
  },
  draw(ctx,s,v,p){
    const f=this.forces(s,p), G=this.geom(s,p), L=G.L;
    // клин
    ctx.fillStyle=v.c('--panel-2'); ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(G.X,0); ctx.lineTo(0,G.H); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
    for(let k=0;k<G.X;k+=Math.max(L/25,0.3)){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.3,-0.3); ctx.stroke(); }
    // угол
    ctx.strokeStyle=v.c('--second'); ctx.lineWidth=v.lw(1.4);
    ctx.beginPath(); ctx.arc(G.X,0,L*0.22,Math.PI-G.th,Math.PI); ctx.stroke();
    v.label(ctx,`θ = ${this.ang(s,p).toFixed(1)}°`,G.X-L*0.3,L*0.06,0,0,v.c('--second'));
    // блок и груз на нити
    const hb=0.25*L/10+0.2;
    if((p.m2||0)>0){ const r=Math.max(hb*0.7,0.15), px=-r*0.2, py=G.H+r*0.9;
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.arc(px,py,r,0,7); ctx.stroke();
      const y2=G.H-hb*3+(s.s-s.s0)-(p.start==='bottom'?0:L);   // груз висит вдоль края стола и идёт навстречу бруску
      ctx.beginPath(); ctx.moveTo(G.x-Math.sin(G.th)*0+hb*0,G.y+0.8*hb); ctx.lineTo(px+r*Math.sin(G.th),py+r*Math.cos(G.th)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px-r,py); ctx.lineTo(px-r,y2+hb); ctx.stroke();
      ctx.fillStyle=v.c('--second'); ctx.fillRect(px-r-hb*0.8,y2-hb*0.6,1.6*hb,1.6*hb);
      v.label(ctx,`m₂ = ${p.m2} кг`,px-r,y2,-14,0,v.c('--second')); }
    // брусок (повёрнутый)
    ctx.save();
    ctx.translate(G.x,G.y); ctx.rotate(-G.th);
    ctx.fillStyle=v.c('--accent'); ctx.fillRect(-hb,0,2*hb,1.6*hb);
    ctx.restore();
    v.label(ctx,`m = ${p.m} кг`,G.x,G.y,12,18,v.c('--accent'));   // под бруском: над ним — подписи сил
    v.label(ctx,f.stuck&&Math.abs(s.v)<1e-9?'покой':(s.v<0?'вверх по склону':'вниз по склону'),G.x,G.y,10,-2,f.stuck?v.c('--ink-3'):v.c('--accent'));
    // пройденный путь вдоль плоскости
    if(p.dist!==false && Math.abs(s.s-s.s0)>1e-6){
      const meas=v.c('--measure'), off=0.55*L/10+0.5;
      const s0x=s.s0*Math.cos(G.th), s0y=G.H-s.s0*Math.sin(G.th), ex=G.x, ey=G.y;
      const nx=Math.sin(G.th), ny=Math.cos(G.th);
      const ax=s0x-nx*off, ay=s0y-ny*off, bx=ex-nx*off, by=ey-ny*off;
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.6);
      v.arrow(ctx,ax,ay,bx,by,meas);
      v.label(ctx,`${Math.abs(s.s-s.s0).toFixed(2)} м`,(ax+bx)/2,(ay+by)/2,-40,-10,meas);
    }
    // диаграмма сил в точке бруска
    if(p.fbd){
      const n=[Math.sin(G.th),Math.cos(G.th)];        // нормаль к плоскости
      const tvec=[Math.cos(G.th),-Math.sin(G.th)];    // вдоль плоскости, вниз по склону
      const F=[
        {fx:0,fy:-f.Fg,label:'Fg',color:v.c('--ink-2')},
        {fx:n[0]*f.N,fy:n[1]*f.N,label:'N',color:v.c('--second')},
        {fx:tvec[0]*f.fr,fy:tvec[1]*f.fr,label:'Fтр',color:v.c('--measure')}
      ];
      if((p.m2||0)>0) F.push({fx:-tvec[0]*f.T,fy:-tvec[1]*f.T,label:'T',color:v.c('--ink')});
      v.fbd(ctx,{x:G.x,y:G.y+0.45,forces:F,len:L*0.20,resultant:!f.stuck,
                 sum:p.poly?{x:G.X*0.62,y:G.H*1.12}:null});
    }
  }
},

/* ================= ЭНЕРГИЯ: МЁРТВАЯ ПЕТЛЯ, СФЕРА, НИТЬ =================
   Три задачи об отрыве от опоры. Тело скользит без трения по окружности
   радиуса R; скорость в каждой точке даёт закон сохранения энергии, а сила
   реакции (натяжение) — второй закон для центростремительного ускорения:
     внутри петли и на нити  N = m(v²/R + g·cos φ), φ от нижней точки;
     снаружи сферы           N = m(g·cos θ − v²/R), θ от верхней точки.
   Опора может только толкать (нить — только тянуть): когда N обращается в
   нуль, тело отрывается и дальше летит как брошенное. В опыте с петлёй тело
   скатывается с горки высотой h; путь описан одной координатой q: горка —
   q &lt; 0, петля — 0 ≤ q ≤ 2πR, дальше — ровный пол. */
loop:{
  title:'Мёртвая петля, сфера и нить',
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'loop',options:[{v:'loop',t:'горка и мёртвая петля'},{v:'sphere',t:'соскальзывание с вершины сферы'},{v:'thread',t:'шарик на нити'}]},
    {type:'group',label:'Размеры'},
    {key:'R',  label:'Радиус петли, сферы или длина нити R',unit:'м',min:0.2,max:50,step:0.1,default:2},
    {key:'h',  label:'Высота старта на горке h',unit:'м',min:0.1,max:200,step:0.1,default:5,showIf:p=>p.mode==='loop'},
    {key:'th0',label:'Начальный угол нити от вертикали',unit:'°',min:0,max:180,step:1,default:90,showIf:p=>p.mode==='thread'},
    {key:'v0', label:'Начальная скорость',unit:'м/с',min:0,max:100,step:0.1,default:0},
    {key:'m',  label:'Масса m',unit:'кг',min:0.01,max:100,step:0.01,default:1},
    {key:'g',  label:'Ускорение g',unit:'м/с²',min:1,max:30,step:0.1,default:9.8},
    {type:'group',label:'Остановка таймера'},
    {key:'stopDetach',label:'В момент отрыва (N = 0)',type:'check',default:true},
    {key:'stopBottom',label:'В нижней точке (нить, петля)',type:'check',default:false},
    {key:'tStop',     label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  β:40*Math.PI/180,                                     // угол горки
  D(p){ return 1.3*p.R; },                               // ровный участок от горки до петли
  center(p){ return p.mode==='loop'?[this.D(p),p.R]:[0,0]; },
  /* положение и единичная касательная по координате q (опыт с петлёй) */
  loopPoint(p,q){ const R=p.R, β=this.β, D=this.D(p);
    if(q<0){ const d=-q; return {x:-d*Math.cos(β),y:d*Math.sin(β),tx:Math.cos(β),ty:-Math.sin(β),learner:'slope'}; }
    if(q<D) return {x:q,y:0,tx:1,ty:0,learner:'floor'};
    if(q<=D+2*Math.PI*R){ const f=(q-D)/R; return {x:D+R*Math.sin(f),y:R-R*Math.cos(f),tx:Math.cos(f),ty:Math.sin(f),learner:'петля',f}; }
    return {x:q-2*Math.PI*R,y:0,tx:1,ty:0,learner:'floor'}; },
  init(p){
    const s={t:0,flight:null,event:null,__stop:null,E0:0};
    if(p.mode==='loop'){ s.q=-p.h/Math.sin(this.β); s.w=p.v0; }
    else if(p.mode==='sphere'){ s.f=p.v0>0?0:0.02; s.w=p.v0/p.R; }           // f — угол от верха; без скорости — лёгкий толчок
    else { s.f=p.th0*Math.PI/180; s.w=-p.v0/p.R; }                         // f — угол от низа
    const st=this.stateOf(s,p); s.E0=p.m*(st.v*st.v/2+p.g*st.y); return s; },
  /* положение, скорость, сила реакции в текущем состоянии */
  stateOf(s,p){ const R=p.R, g=p.g, m=p.m;
    if(s.flight){ const f=s.flight; return {x:f.x,y:f.y,vx:f.vx,vy:f.vy,v:Math.hypot(f.vx,f.vy),N:0,angle:NaN,where:'в полёте'}; }
    if(p.mode==='loop'){ const t=this.loopPoint(p,s.q), v=s.w;
      const N=t.learner==='петля'?m*(v*v/R+g*Math.cos(t.f)):t.learner==='slope'?m*g*Math.cos(this.β):m*g;
      return {x:t.x,y:t.y,vx:t.tx*v,vy:t.ty*v,v:Math.abs(v),N,angle:t.learner==='петля'?t.f*180/Math.PI:NaN,where:t.learner}; }
    if(p.mode==='sphere'){ const f=s.f, v=R*s.w; return {x:R*Math.sin(f),y:R*Math.cos(f),vx:v*Math.cos(f),vy:-v*Math.sin(f),v:Math.abs(v),N:m*(g*Math.cos(f)-v*v/R),angle:f*180/Math.PI,where:'на сфере'}; }
    const f=s.f, v=R*s.w; return {x:R*Math.sin(f),y:-R*Math.cos(f),vx:v*Math.cos(f),vy:v*Math.sin(f),v:Math.abs(v),N:m*(v*v/R+g*Math.cos(f)),angle:f*180/Math.PI,where:'на нити'}; },
  accelOf(p,s,q,w){ const g=p.g, R=p.R;
    if(p.mode==='loop'){ const D=this.D(p); if(q<0) return g*Math.sin(this.β); if(q<D) return 0; if(q<=D+2*Math.PI*R) return -g*Math.sin((q-D)/R); return 0; }
    if(p.mode==='sphere') return g/R*Math.sin(q);
    return -g/R*Math.sin(q); },
  step(s,dt,p){ if(s.event) return; let end=s.t+dt; if(p.tStop>0) end=Math.min(end,p.tStop);
    const n=20, h=(end-s.t)/n, R=p.R, C=this.center(p);
    for(let k=0;k<n;k++){
      if(s.flight){ const f=s.flight; f.x+=f.vx*h; f.y+=f.vy*h-0.5*p.g*h*h; f.vy-=p.g*h; s.t+=h;   // парабола — точно
        const r=Math.hypot(f.x-C[0],f.y-C[1]);
        if(p.mode==='sphere'&&f.y<=-R){ s.event={type:'land',t:s.t}; s.__stop=`Тело упало на землю: t = ${s.t.toFixed(3)} с`; return; }
        if(p.mode!=='sphere'&&r>=R&&f.vy*(f.y-C[1])+f.vx*(f.x-C[0])>0){ s.event={type:'catch',t:s.t};
          s.__stop=p.mode==='thread'?`Нить снова натянулась: t = ${s.t.toFixed(3)} с`:`Тело ударилось о петлю: t = ${s.t.toFixed(3)} с`; return; }
        if(f.y<=0&&p.mode==='loop'){ s.event={type:'land',t:s.t}; s.__stop=`Тело упало на пол: t = ${s.t.toFixed(3)} с`; return; }
        continue; }
      const key=p.mode==='loop'?'q':'f', x=s[key], w=s.w;
      // Рунге — Кутта для x'' = a(x)
      const a1=this.accelOf(p,s,x,w), a2=this.accelOf(p,s,x+h/2*w,w+h/2*a1), a3=this.accelOf(p,s,x+h/2*(w+h/2*a1),w+h/2*a2), a4=this.accelOf(p,s,x+h*(w+h/2*a2),w+h*a3);
      const x1=x+h*w+h*h/6*(a1+a2+a3), w1=w+h/6*(a1+2*a2+2*a3+a4);
      const wasBefore=this.stateOf(s,p);
      s[key]=x1; s.w=w1; s.t+=h;
      if(p.mode==='loop'&&s.q< -p.h/Math.sin(this.β)){ s.q=-p.h/Math.sin(this.β); s.w=Math.max(0,s.w); }
      const stt=this.stateOf(s,p);
      // нижняя точка: φ меняет знак (нить, петля)
      if(p.stopBottom&&p.mode!=='sphere'){ const f0=p.mode==='loop'?x:x, f1=p.mode==='loop'?x1:x1;
        const D=this.D(p), re=p.mode==='loop'?(f0<D&&f1>=D)||(f0<D+2*Math.PI*R&&f1>=D+2*Math.PI*R):(Math.sign(f0)!==Math.sign(f1)&&f0!==0);
        if(re){ s.event={type:'bottom',t:s.t}; s.__stop=`Нижняя точка: v = ${stt.v.toFixed(2)} м/с, ${p.mode==='thread'?'натяжение':'реакция'} ${stt.N.toFixed(2)} Н`; return; } }
      // отрыв: сила реакции стала отрицательной (на петле — только в её верхней половине)
      const allowed=p.mode==='sphere'||p.mode==='thread'||(stt.where==='петля');
      if(allowed&&stt.N<0){ // уточняем момент линейно по N
        const d=wasBefore.N/(wasBefore.N-stt.N), xs=x+(x1-x)*d, ws=w+(w1-w)*d; s[key]=xs; s.w=ws; s.t-=h*(1-d);
        const o=this.stateOf(s,p); s.flight={x:o.x,y:o.y,vx:o.vx,vy:o.vy}; s.detachAt={x:o.x,y:o.y,v:o.v,angle:o.angle,t:s.t};
        if(p.stopDetach){ s.event={type:'detach',t:s.t};
          const hgt=p.mode==='loop'?o.y:p.mode==='sphere'?o.y:o.y;
          s.__stop=`Отрыв: t = ${s.t.toFixed(3)} с, высота ${hgt.toFixed(3)} м, скорость ${o.v.toFixed(3)} м/с, угол ${o.angle.toFixed(1)}°`; return; }
      }
    }
    { const o=this.stateOf(s,p); NB.rec(s,[s.t,isFinite(o.angle)&&!s.flight?o.angle:NaN,o.N/(p.m*p.g),p.m*o.v*o.v/2,p.m*p.g*o.y],0.02,300); }
    if(p.tStop>0&&s.t>=p.tStop-1e-9){ s.event={type:'time',t:s.t}; s.__stop=`Остановка по времени: t = ${s.t.toFixed(2)} с`; } },
  /* N/mg как функция угла по закону сохранения энергии (без отрыва):
     петля и нить — угол от нижней точки, сфера — от вершины */
  nTheory(p,deg){ const f=deg*Math.PI/180, R=p.R, g=p.g, v0=p.v0||0;
    if(p.mode==='loop'){ const v2=v0*v0+2*g*(p.h-(R-R*Math.cos(f))); return v2<0?NaN:v2/(g*R)+Math.cos(f); }
    if(p.mode==='sphere'){ const f0=v0>0?0:0.02, v2=v0*v0+2*g*R*(Math.cos(f0)-Math.cos(f)); return Math.cos(f)-v2/(g*R); }   // старт — с лёгким толчком, как в init
    const y0=-R*Math.cos(p.th0*Math.PI/180), v2=v0*v0+2*g*(y0+R*Math.cos(f)); return v2<0?NaN:v2/(g*R)+Math.cos(f); },
  /* Поле тетради: где N/mg пересекает ноль — там отрыв. Энергия: Ek и Ep
     перетекают, сумма — горизонталь. */
  margin(s,p){
    const F=NB.fmt, o=this.stateOf(s,p), m=p.m, g=p.g, R=p.R;
    const E=m*(o.v*o.v/2+g*o.y), lines=[];
    if(p.mode==='loop') lines.push({t:`v² = v₀² + 2g(h − y) = ${F(o.v*o.v)} м²/с²`,c:'live'},
      {t:`N = m(v²/R + g·cosφ) = ${F(o.N)} Н`,c:'live'},{t:`петля без отрыва при h ≥ 2,5R = ${F(2.5*R)} м (v₀ = 0)`,c:'theory'});
    else if(p.mode==='sphere') lines.push({t:`N = m(g·cosφ − v²/R) = ${F(o.N)} Н`,c:'live'},{t:`отрыв при cosφ = 2/3: φ = 48,2°, высота 2R/3 над центром`,c:'theory'});
    else lines.push({t:`T = m(v²/R + g·cosφ) = ${F(o.N)} Н`,c:'live'},{t:`полный оборот при v_низ ≥ √(5gR) = ${F(Math.sqrt(5*g*R))} м/с`,c:'theory'});
    lines.push({t:`E = mv²/2 + mgy = ${F(E)} Дж (было ${F(s.E0)})`,c:'ink'});
    const rng=p.mode==='loop'?[0,360]:p.mode==='sphere'?[0,90]:[0,180];
    const pts=(s.tr||[]).filter(r=>isFinite(r[1])).map(r=>[r[1]>180&&p.mode==='thread'?360-r[1]:Math.abs(r[1]),r[2]]);
    const T=Math.max(s.t,0.5);
    return { lines, plots:[
      {title:`${p.mode==='thread'?'T':'N'}/mg от угла: ноль — отрыв`,xl:'φ, °',x0:rng[0],x1:rng[1],
       series:[{pts,kind:'live'},{f:d=>this.nTheory(p,d),kind:'theory'},{f:()=>0,kind:'theory'}]},
      {title:'энергия: Ek, Ep и сумма, Дж',xl:'t, с',x0:0,x1:T,
       series:[{pts:NB.col(s,3),kind:'live'},{pts:NB.col(s,4),kind:'live',color:css('--second')},
               {pts:(s.tr||[]).map(r=>[r[0],r[3]+r[4]]),kind:'theory'}]} ]};
  },
  readouts(s,p){ const s2=this.stateOf(s,p), E=p.m*(s2.v*s2.v/2+p.g*s2.y);
    return [['t',s.t,'с'],['скорость v',s2.v,'м/с'],['высота y',s2.y,'м'],
      [p.mode==='thread'?'натяжение нити T':'сила реакции N',s2.N,'Н'],[p.mode==='thread'?'T / mg':'N / mg',s2.N/(p.m*p.g),''],
      [p.mode==='sphere'?'угол от вершины':'угол от нижней точки',s2.angle,'°'],['полная энергия',E,'Дж'],['где тело',s2.where,'']]; },
  graphs:[
    {label:'Сила реакции (натяжение)',unit:'Н',series:['N'],get(s,p){ return [SIMS.loop.stateOf(s,p).N,null]; }},
    {label:'Скорость',unit:'м/с',series:['v'],get(s,p){ return [SIMS.loop.stateOf(s,p).v,null]; }}
  ],
  presets:[
    {name:'Петля пройдена: h чуть выше 2,5R',values:{mode:'loop',R:2,h:5.4,v0:0,m:1,g:9.8,stopDetach:true,stopBottom:false,tStop:0}},
    {name:'Не хватило высоты: отрыв в верхней половине',values:{mode:'loop',R:2,h:4,v0:0,m:1,g:9.8,stopDetach:false,stopBottom:false,tStop:0}},
    {name:'Слишком низко: тело катается туда-обратно',values:{mode:'loop',R:2,h:1.5,v0:0,m:1,g:9.8,stopDetach:true,stopBottom:false,tStop:8}},
    {name:'Соскальзывание с вершины сферы',values:{mode:'sphere',R:2,v0:0,m:1,g:9.8,stopDetach:false,stopBottom:false,tStop:0}},
    {name:'Шарик на нити отпущен из горизонтального положения',values:{mode:'thread',R:2,th0:90,v0:0,m:1,g:9.8,stopDetach:true,stopBottom:false,tStop:0}},
    {name:'Шарик на нити: толкнули слабо — нить провисла',values:{mode:'thread',R:2,th0:0,v0:8.5,m:1,g:9.8,stopDetach:false,stopBottom:false,tStop:0}}
  ],
  fit(p,vp){ const W=(vp&&vp.W)||460, H=(vp&&vp.H)||320, R=p.R;
    let x0,x1,y0,y1;
    if(p.mode==='loop'){ const d=p.h/Math.tan(this.β); x0=-d-0.3*R; x1=this.D(p)+1.6*R; y0=-0.3*R; y1=Math.max(p.h,2.5*R)*1.12; }
    else if(p.mode==='sphere'){ x0=-1.3*R; x1=2.6*R; y0=-1.15*R; y1=1.35*R; }
    else { x0=-1.35*R; x1=1.35*R; y0=-1.3*R; y1=1.3*R; }
    const scale=clamp(Math.min((W-50)/((x1-x0)*PX_PER_M),(H-50)/((y1-y0)*PX_PER_M)),0.005,40);
    return {x:(x0+x1)/2,y:(y0+y1)/2,scale}; },
  anchors(s,p){ const c=this.center(p), s2=this.stateOf(s,p); return [{x:c[0],y:c[1]},{x:s2.x,y:s2.y}]; },
  draw(ctx,s,v,p){
    const R=p.R, C=this.center(p), pk=1/ppm(), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), sec=v.c('--second');
    ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2.2);
    if(p.mode==='loop'){ const d=p.h/Math.tan(this.β);
      ctx.beginPath(); ctx.moveTo(-d,p.h); ctx.lineTo(0,0); ctx.lineTo(this.D(p)+3*R,0); ctx.stroke();
      ctx.beginPath(); ctx.arc(C[0],C[1],R,0,7); ctx.stroke();
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
      ctx.beginPath(); ctx.moveTo(-d-0.3*R,2.5*R); ctx.lineTo(this.D(p)+1.4*R,2.5*R); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,'h = 2,5R',-d-0.3*R,2.5*R,4,-10,ink3); v.label(ctx,`h = ${p.h} м`,-d,p.h,8,-12,ink3); }
    else if(p.mode==='sphere'){ ctx.fillStyle=v.c('--panel-2'); ctx.beginPath(); ctx.arc(0,0,R,0,7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1.3*R,-R); ctx.lineTo(2.6*R,-R); ctx.stroke();
      const c=2/3+(p.v0*p.v0)/(3*p.g*R); if(c<=1){ const a=Math.acos(c); ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(4)]);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(R*1.15*Math.sin(a),R*1.15*Math.cos(a)); ctx.stroke(); ctx.setLineDash([]); } }
    else { ctx.fillStyle=ink2; ctx.fillRect(-0.4*R,0,0.8*R,0.06*R); ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(4)]);
      ctx.beginPath(); ctx.arc(0,0,R,0,7); ctx.stroke(); ctx.setLineDash([]); }
    const s2=this.stateOf(s,p);
    if(p.mode==='thread'&&!s.flight){ ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.4); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(s2.x,s2.y); ctx.stroke(); }
    if(p.mode==='thread'&&s.flight){ ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.1); ctx.globalAlpha=.6; ctx.beginPath(); ctx.moveTo(0,0);
      ctx.quadraticCurveTo(s2.x*0.4,s2.y*0.4-0.3*R,s2.x,s2.y); ctx.stroke(); ctx.globalAlpha=1; }
    // точка отрыва
    if(s.detachAt){ ctx.fillStyle=dang; ctx.beginPath(); ctx.arc(s.detachAt.x,s.detachAt.y,v.lw(4),0,7); ctx.fill();
      v.label(ctx,`отрыв на высоте ${s.detachAt.y.toFixed(2)} м`,s.detachAt.x,s.detachAt.y,10,-14,dang); }
    // скорость и сила реакции
    const k=Math.min(0.35*R/Math.max(s2.v,1e-9),8*pk*10);
    if(s2.v>1e-6) v.arrow(ctx,s2.x,s2.y,s2.x+s2.vx*k,s2.y+s2.vy*k,meas);
    if(!s.flight&&Math.abs(s2.N)>1e-9&&s2.where!=='slope'&&s2.where!=='floor'){ const nx=(C[0]-s2.x)/R, ny=(C[1]-s2.y)/R, kN=0.3*R/(p.m*p.g)*Math.sign(p.mode==='sphere'?-1:1);
      v.arrow(ctx,s2.x,s2.y,s2.x+nx*s2.N*kN,s2.y+ny*s2.N*kN,sec); v.label(ctx,`${p.mode==='thread'?'T':'N'} = ${s2.N.toFixed(1)} Н`,s2.x+nx*s2.N*kN,s2.y+ny*s2.N*kN,8,10,sec); }
    ctx.fillStyle=acc; ctx.beginPath(); ctx.arc(s2.x,s2.y,Math.max(0.07*R,v.lw(6)),0,7); ctx.fill();
  },
  /* ---- инструмент модели: «Старт» — тяните тело: по горке — высота, на нити — угол ---- */
  tools(p){ const S1=this; return [{id:'start', name:'Точка старта', cursor:'grab',
    icon:'<circle cx="12" cy="12" r="7"/><circle cx="17" cy="7" r="2.2"/>',
    hint:'потяните тело: на горке — высота старта h, на нити — начальный угол; ↑/↓ — по 0,1 м или 1°',
    down(t){ return t.p.mode!=='sphere'; },
    move(t){ if(t.p.mode==='loop'){ t.set('h',Math.max(0.1,t.wy)); return; }
      if(t.p.mode==='thread'){ t.set('th0',Math.abs(Math.atan2(t.wx,-t.wy))*180/Math.PI); } },
    key(k,t){ const sign={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[k]; if(!sign) return false;
      if(t.p.mode==='loop'){ t.set('h',Math.max(0.1,t.p.h+sign*(t.shift?1:0.1))); return true; }
      if(t.p.mode==='thread'){ t.set('th0',t.p.th0+sign*(t.shift?10:1)); return true; } return false; },
    overlay(o,t2){ const t=t2.p.mode==='loop'?`h = ${t2.p.h} м (порог ${(2.5*t2.p.R).toFixed(2)} м)`:t2.p.mode==='thread'?`θ₀ = ${t2.p.th0}°`:''; if(t) VIEW.label(o,t,t2.wx||0,t2.wy||0,12,-14,css('--accent')); }}]; }
},

/* ================= ДИНАМИКА: КОНИЧЕСКИЙ МАЯТНИК ================= */
conical:{
  title:'Конический маятник',
  params:[
    {type:'group',label:'Маятник'},
    {key:'m', label:'Масса груза m',unit:'кг',min:0.05,max:100,step:0.05,default:1},
    {key:'L', label:'Длина нити L',unit:'м',min:0.2,max:50,step:0.1,default:2},
    {key:'th',label:'Угол нити с вертикалью θ',unit:'°',min:1,max:85,step:0.5,default:30},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},
    {type:'group',label:'Показывать'},
    {key:'fbd', label:'Диаграмма сил',type:'check',default:true},
    {key:'poly',label:'Многоугольник сил (T + mg = центростремит.)',type:'check',default:true},
    {type:'group',label:'Остановка таймера'},
    {key:'turns',label:'Через N оборотов (0 — выкл)',min:0,max:100,step:0.25,default:0},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  kin(p){
    const th=p.th*Math.PI/180;
    const R=p.L*Math.sin(th), hh=p.L*Math.cos(th);
    const T=p.m*p.g/Math.cos(th);            // натяжение нити
    const ac=p.g*Math.tan(th);               // центростремительное ускорение
    const v=Math.sqrt(ac*R);
    const per=2*Math.PI*Math.sqrt(hh/p.g);   // период обращения
    return {th,R,h:hh,T,ac,v,per,w:2*Math.PI/per};
  },
  init(p){ return {t:0,phi:0,event:null,__stop:null}; },
  step(s,dt,p){
    if(s.event) return;
    const K=this.kin(p), t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop){ s.t=p.tStop; s.phi=K.w*p.tStop;
      s.event={t:p.tStop,type:'time'}; s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    if(p.turns>0){ const te=p.turns*K.per;
      if(t>=te&&!(s.done&&s.done.turns)){ s.t=te; s.phi=K.w*te; s.event={t:te,type:'turns'};
        s.__stop=`Пройдено ${p.turns} оборот(а): t = ${te.toFixed(3)} с (период T = ${K.per.toFixed(3)} с)`; return; } }
    s.t=t; s.phi=K.w*t;
  },
  /* Поле тетради: круг задаёт угол — от него зависят период и натяжение.
     Чем круче нить, тем быстрее вращение и тем сильнее натяжение. */
  margin(s,p){
    const F=NB.fmt, K=this.kin(p), per=d=>2*Math.PI*Math.sqrt(p.L*Math.cos(d*Math.PI/180)/p.g);
    return { lines:[
      {t:`T·cosθ = mg,  T·sinθ = mv²/R  ⇒  tgθ = v²/(gR)`,c:'ink'},
      {t:`T = mg/cosθ = ${F(p.m*p.g)}/${F(Math.cos(K.th))} = ${F(K.T)} Н`,c:'live'},
      {t:`v = √(gR·tgθ) = ${F(K.v)} м/с,  R = L·sinθ = ${F(K.R)} м`,c:'live'},
      {t:`период 2π√(L·cosθ/g) = ${F(K.per)} с, от m не зависит`,c:'theory'} ],
      plots:[
      {title:'период обращения от угла, с',xl:'θ, °',x0:0,x1:85,y0:0,dot:[p.th,K.per],series:[{f:per,kind:'theory'}]},
      {title:'натяжение в весах T/mg = 1/cosθ',xl:'θ, °',x0:0,x1:80,y0:0,y1:6,dot:[p.th,K.T/(p.m*p.g)],series:[{f:d=>1/Math.cos(d*Math.PI/180),kind:'theory'}]} ]};
  },
  /* Проекция 3D → 2D: экранный вектор = (X, Y + kZ). Через неё нужно пропускать
     и координаты, и СИЛЫ — иначе сумма сил на экране получается неверной.        */
  PZ:0.38,
  prj(x,y,z){ return [x, y + this.PZ*z]; },
  pos(s,p){
    const K=this.kin(p);
    const X=K.R*Math.cos(s.phi), Y=-K.h, Z=K.R*Math.sin(s.phi);
    const [x,y]=this.prj(X,Y,Z);
    return {x,y,X,Y,Z,K};
  },
  anchors(s,p){
    const r=this.pos(s,p), K=r.K;
    const [ax,ay]=this.prj(0,-K.h,0);
    return [{x:0,y:0},{x:r.x,y:r.y},{x:ax,y:ay},
            ...[0,Math.PI/2,Math.PI,3*Math.PI/2].map(a=>{
              const [px,py]=this.prj(K.R*Math.cos(a),-K.h,K.R*Math.sin(a)); return {x:px,y:py}; })];
  },
  readouts(s,p){
    const K=this.kin(p);
    return [['t',s.t,'с'],['радиус R = L·sinθ',K.R,'м'],['высота h = L·cosθ',K.h,'м'],
            ['натяжение T = mg/cosθ',K.T,'Н'],['вес mg',p.m*p.g,'Н'],
            ['aц = g·tgθ',K.ac,'м/с²'],['скорость v',K.v,'м/с'],
            ['период',K.per,'с'],['ω',K.w,'рад/с'],['обороты',s.t/K.per,''],
            ['угол поворота φ',(s.phi*180/Math.PI)%360,'°']];
  },
  graphs:[
    {label:'x(t) и z(t) — координаты по кругу',unit:'м',series:['x','z'],
     get(s,p){ const r=SIMS.conical.pos(s,p); return [r.X,r.Z]; }},
    {label:'Натяжение T и вес mg',unit:'Н',series:['T','mg'],
     get(s,p){ return [SIMS.conical.kin(p).T, p.m*p.g]; }}
  ],
  presets:[
    {name:'θ = 30°, L = 2 м',values:{m:1,L:2,th:30,g:9.8,turns:0,tStop:0}},
    {name:'Большой угол: θ = 70° — натяжение растёт втрое',values:{m:1,L:2,th:70,g:9.8,turns:0,tStop:0}},
    {name:'Один оборот и стоп',values:{m:1,L:2,th:30,g:9.8,turns:1,tStop:0}}
  ],
  fit(p,vp){
    const K=this.kin(p);
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    // по вертикали — с запасом под стрелку mg ниже груза
    const spanX=Math.max(K.R*2.6,2), spanY=Math.max(K.h*2.5,2.6);
    const scale=clamp(Math.min((W-70)/(spanX*PX_PER_M),(H-60)/(spanY*PX_PER_M)),0.002,30);
    return {x:0,y:-K.h*0.72,scale};
  },
  draw(ctx,s,v,p){
    const r=this.pos(s,p), K=r.K, PZ=this.PZ;
    const [ax,ay]=this.prj(0,-K.h,0);                 // центр окружности на экране
    // подвес
    ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(3);
    ctx.beginPath(); ctx.moveTo(-0.6,0); ctx.lineTo(0.6,0); ctx.stroke();
    // ось вращения и окружность (эллипс в проекции)
    ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1.2); ctx.setLineDash([v.lw(4),v.lw(4)]);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(ax,ay); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ax,ay,K.R,K.R*PZ,0,0,7); ctx.stroke();
    ctx.setLineDash([]);
    v.label(ctx,`h = ${K.h.toFixed(2)} м`,0,-K.h/2,8,0,v.c('--ink-3'));
    // радиус в плоскости круга
    ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1.2);
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(r.x,r.y); ctx.stroke();
    v.label(ctx,`R = ${K.R.toFixed(2)} м`,(ax+r.x)/2,(ay+r.y)/2,6,12,v.c('--ink-3'));
    // нить
    ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(1.8);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(r.x,r.y); ctx.stroke();
    // угол θ между вертикалью и нитью (в экранной проекции)
    const a0=-Math.PI/2, a1=Math.atan2(r.y,r.x), rr=K.h*0.3;
    ctx.strokeStyle=v.c('--second'); ctx.lineWidth=v.lw(1.4);
    ctx.beginPath(); ctx.arc(0,0,rr,Math.min(a0,a1),Math.max(a0,a1)); ctx.stroke();
    const am=(a0+a1)/2;
    v.label(ctx,`θ = ${p.th}°`,rr*1.25*Math.cos(am),rr*1.25*Math.sin(am),
      r.x>=0?6:-46,0,v.c('--second'));
    // СИЛЫ: считаем в 3D и проецируем тем же преобразованием
    if(p.fbd){
      const L=p.L;
      const T3=[(0-r.X)/L*K.T, (0-r.Y)/L*K.T, (0-r.Z)/L*K.T];   // натяжение: от груза к точке подвеса
      const G3=[0,-p.m*p.g,0];                                   // вес
      const [Tx,Ty]=this.prj(T3[0],T3[1],T3[2]);
      const [Gx,Gy]=this.prj(G3[0],G3[1],G3[2]);
      /* Векторы нарисованы в проекции и на экране короче настоящих, поэтому
         подписи берут настоящие величины (mag, resMag). Сумма сил — это
         центростремительная сила m·aц, она направлена к оси вращения. */
      const Fc=p.m*K.ac;
      v.fbd(ctx,{x:r.x,y:r.y,len:K.h*0.55,resultant:true,resMag:Fc,
        sum:p.poly?{x:ax-K.R*1.35,y:ay-K.h*0.5}:null,
        forces:[
          {fx:Gx,fy:Gy,label:'mg',mag:p.m*p.g,color:v.c('--ink-2')},
          {fx:Tx,fy:Ty,label:'T',mag:K.T,color:v.c('--measure')}
        ]});
    }
    // груз
    ctx.fillStyle=v.c('--accent'); ctx.beginPath(); ctx.arc(r.x,r.y,v.lw(8),0,7); ctx.fill();
    v.label(ctx,`период ${K.per.toFixed(2)} с   v = ${K.v.toFixed(2)} м/с   aц = ${K.ac.toFixed(2)} м/с²`,
      -K.R,0,0,-24,v.c('--ink-3'));
  }
}
,

/* ================== ГРАВИТАЦИЯ: ОРБИТАЛЬНОЕ ДВИЖЕНИЕ ================= */
orbit:{
  title:'Тяготение: орбита спутника',
  /* Сцена в своём масштабе: клетка — тысячи километров. Поэтому ни осей с
     числами, ни надписи «сетка N м». */
  schema:true,
  params:[
    {type:'group',label:'Центральное тело'},
    {key:'M',   label:'Масса центрального тела M',unit:'×10²⁴ кг',min:0.001,max:2000,step:0.001,default:5.97},
    {key:'Rc',  label:'Радиус центрального тела',unit:'×10³ км',min:1,max:100,step:1,default:6.37},
    {type:'group',label:'Спутник (начальные условия)'},
    {key:'r0',  label:'Начальное расстояние r₀',unit:'×10³ км',min:1,max:600,step:1,default:42},
    {key:'v0',  label:'Начальная скорость v₀',unit:'км/с',min:0.1,max:20,step:0.05,default:3.07},
    {key:'ang', label:'Угол скорости к радиусу',unit:'°',min:0,max:180,step:1,default:90},
    {type:'group',label:'Показывать'},
    {key:'circleV',label:'Подсказать круговую скорость',type:'check',default:true},
    {key:'trail',  label:'След орбиты',type:'check',default:true},
    {key:'vecs',   label:'Векторы силы и скорости',type:'check',default:true},
    {key:'kepler', label:'Площади за равные времена (II закон Кеплера)',type:'check',default:false},
    {type:'group',label:'Импульс двигателя'},
    {key:'burn',label:'Когда включить',type:'select',default:'none',
     options:[{v:'none',t:'Не включать'},{v:'apo',t:'В апогее (дальней точке)'},
              {v:'peri',t:'В перигее (ближней точке)'},{v:'time',t:'В момент t'}]},
    {key:'dv',label:'Прибавка скорости Δv (минус — торможение)',unit:'км/с',min:-3,max:3,step:0.05,default:0.5,showIf:p=>p.burn!=='none'},
    {key:'tBurn',label:'Момент включения',unit:'ч',min:0,max:1000,step:0.5,default:6,showIf:p=>p.burn==='time'},
    {type:'group',label:'Остановка таймера'},
    {key:'turns',label:'Через N витков (0 — выкл)',min:0,max:50,step:0.25,default:0},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'ч',min:0,max:10000,step:1,default:0}
  ],
  G:6.674e-11,
  /* переводим «удобные» единицы в СИ */
  si(p){ return {M:p.M*1e24, Rc:p.Rc*1e6, r0:p.r0*1e6, v0:p.v0*1e3, mu:this.G*p.M*1e24}; },
  vCirc(p){ const S=this.si(p); return Math.sqrt(S.mu/S.r0); },       // круговая скорость на r₀
  vEsc(p){ const S=this.si(p); return Math.sqrt(2*S.mu/S.r0); },      // вторая космическая
  init(p){
    const S=this.si(p), a=p.ang*Math.PI/180;
    // спутник на оси x справа от центра; радиус смотрит вдоль +x.
    // угол a отсчитывается ОТ радиуса против часовой: a=90° → скорость по касательной (+y).
    return {t:0, x:S.r0, y:0,
      vx:S.v0*Math.cos(a), vy:S.v0*Math.sin(a),
      trail:[[S.r0,0]], turns:0, prevAng:0, rmin:S.r0, rmax:S.r0,
      vr:0, burned:null, ksecs:[], ksec:[[S.r0,0]], kT:this.kStep(S,S.r0,0,S.v0*Math.cos(a),S.v0*Math.sin(a)), kNext:0,
      crashed:false, escaped:false, event:null, __stop:null};
  },
  /* Шаг меток Кеплера — двенадцатая часть периода (в часах). У незамкнутой
     орбиты периода нет, и площади не размечаем. */
  kStep(S,x,y,vx,vy){
    const r=Math.hypot(x,y), E=(vx*vx+vy*vy)/2-S.mu/r;
    if(E>=0) return 0;
    const a=-S.mu/(2*E); return 2*Math.PI*Math.sqrt(a*a*a/S.mu)/3600/12;
  },
  accel(S,x,y){ const r=Math.hypot(x,y), k=-S.mu/(r*r*r); return [k*x,k*y,r]; },
  step(s,dt0,p){
    if(s.event) return;
    const S=this.si(p);
    const dt=dt0*3600;                       // модельное время в часах → быстрее считаем крупным шагом
    const sub=40, h=dt/sub;                  // подшаги для точности (velocity Verlet)
    for(let i=0;i<sub;i++){
      let [ax,ay,r]=this.accel(S,s.x,s.y);
      s.vx+=ax*h/2; s.vy+=ay*h/2;
      s.x+=s.vx*h;  s.y+=s.vy*h;
      let [ax2,ay2,r2]=this.accel(S,s.x,s.y);
      s.vx+=ax2*h/2; s.vy+=ay2*h/2;
      if(r2<=S.Rc){ s.crashed=true; break; }
      if(r2>S.r0*12){ s.escaped=true; break; }
    }
    s.t+=dt0;
    const r=Math.hypot(s.x,s.y);
    /* Импульс двигателя: скорость меняется мгновенно вдоль направления
       движения. Апогей и перигей узнаём по смене знака радиальной скорости. */
    const vr=(s.x*s.vx+s.y*s.vy)/r;
    if(p.burn!=='none' && !s.burned && p.dv){
      /* Старт под 90° к радиусу — это уже апсида: перигей, если скорость
         больше круговой, апогей — если меньше. Круговая орбита годится для обоих. */
      const vc=this.vCirc(p), startAt=s.t<=dt0*1.5 && p.ang===90 &&
        (Math.abs(S.v0-vc)<vc*0.01 || (p.burn==='peri') === (S.v0>vc));
      const due = startAt ? true : p.burn==='time' ? s.t>=p.tBurn
        : p.burn==='apo' ? (s.vr>=0 && vr<0) : (s.vr<=0 && vr>0);   // в самой точке старта — тоже
      if(due){
        const v=Math.hypot(s.vx,s.vy), k=Math.max(0,v+p.dv*1e3)/Math.max(v,1e-9);
        s.vx*=k; s.vy*=k; s.burned={x:s.x,y:s.y,t:s.t};
        s.rmin=s.rmax=r;
        s.kT=this.kStep(S,s.x,s.y,s.vx,s.vy); s.ksecs=[]; s.ksec=[[s.x,s.y]]; s.kNext=s.t;
      }
    }
    s.vr=vr;
    // секторы для второго закона Кеплера
    if(s.kT>0){
      s.ksec.push([s.x,s.y]);
      if(s.t>=s.kNext+s.kT){ s.kNext+=s.kT; s.ksecs.push(s.ksec); s.ksec=[[s.x,s.y]];
        if(s.ksecs.length>12) s.ksecs.shift(); }
    }
    s.rmin=Math.min(s.rmin,r); s.rmax=Math.max(s.rmax,r);
    NB.rec(s,[s.t,r/1e6,Math.hypot(s.vx,s.vy)/1e3],0.1,300);
    if(p.trail){ s.trail.push([s.x,s.y]); if(s.trail.length>6000) s.trail.shift(); }
    // счётчик витков по накоплению угла
    const ang=Math.atan2(s.y,s.x);
    let d=ang-s.prevAng; if(d>Math.PI) d-=2*Math.PI; if(d<-Math.PI) d+=2*Math.PI;
    s.turns+=d/(2*Math.PI); s.prevAng=ang;

    if(s.crashed){ s.event={t:s.t,type:'crash'};
      s.__stop=`Спутник упал на поверхность: t = ${s.t.toFixed(2)} ч`; return; }
    if(s.escaped){ s.event={t:s.t,type:'escape'};
      s.__stop=`Спутник покинул систему (превышена вторая космическая скорость).`; return; }
    if(p.tStop>0 && s.t>=p.tStop){ s.event={t:s.t,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(1)} ч`; return; }
    if(p.turns>0 && Math.abs(s.turns)>=p.turns){ s.event={t:s.t,type:'turns'};
      s.__stop=`Пройдено ${p.turns} витк(а): t = ${s.t.toFixed(2)} ч`; return; }
  },
  anchors(s,p){ return [{x:0,y:0},{x:s.x,y:s.y}]; },
  /* Поле тетради: r(t) мечется между перигеем и апогеем, которые заданы
     энергией и моментом импульса; скорость в каждой точке — по формуле
     vis-viva v² = μ(2/r − 1/a). Пунктир — формулы, линия — интегрирование. */
  margin(s,p){
    const F=NB.fmt, o=this.orbitInfo(s,p), mu=o.S.mu, ell=o.e<1&&o.a>0;
    const rp=ell?o.a*(1-o.e)/1e6:NaN, ra=ell?o.a*(1+o.e)/1e6:NaN, T=Math.max(s.t,ell?Math.min(2.2*o.T/3600,1e4):24);
    const lines=[{t:`v² = μ(2/r − 1/a) = ${F(o.v/1e3)}² (км/с)²`,c:'live'},
      ell?{t:`T = 2π√(a³/μ) = ${F(o.T/3600)} ч,  e = ${F(o.e)}`,c:'theory'}:{t:`e = ${F(o.e)} ≥ 1 — орбита незамкнута`,c:'theory'},
      {t:`E = v²/2 − μ/r = ${F(o.E/1e6)} МДж/кг,  L/2 = ${F(o.L/2e10)}·10¹⁰ м²/с`,c:'ink'}];
    const visviva=r=>{ const v2=mu*(2/(r*1e6)-1/o.a); return v2>0?Math.sqrt(v2)/1e3:NaN; };
    return { lines, plots:[
      {title:'расстояние r(t), 10³ км: между перигеем и апогеем',xl:'t, ч',x0:0,x1:T,y0:0,
       series:[{pts:NB.col(s,1),kind:'live'}].concat(ell?[{f:()=>rp,kind:'theory'},{f:()=>ra,kind:'theory'}]:[])},
      {title:'скорость v(t), км/с; пунктир — v²= μ(2/r − 1/a)',xl:'t, ч',x0:0,x1:T,y0:0,
       series:[{pts:NB.col(s,2),kind:'live'},{pts:(s.tr||[]).map(r=>[r[0],visviva(r[1])]),kind:'theory'}]} ]};
  },
  /* геометрия орбиты из энергии и момента импульса */
  orbitInfo(s,p){
    const S=this.si(p), r=Math.hypot(s.x,s.y), v=Math.hypot(s.vx,s.vy);
    const E=v*v/2 - S.mu/r;                       // удельная энергия
    const a=-S.mu/(2*E);                          // большая полуось (a<0 — гипербола)
    const L=s.x*s.vy - s.y*s.vx;                  // удельный момент импульса
    const e=Math.sqrt(Math.max(0,1+2*E*L*L/(S.mu*S.mu)));
    const T=(a>0)?2*Math.PI*Math.sqrt(a*a*a/S.mu):Infinity;
    return {r,v,E,a,e,L,T,S};
  },
  readouts(s,p){
    const o=this.orbitInfo(s,p);
    const vc=this.vCirc(p), ve=this.vEsc(p);
    const type = o.e<0.01?'круговая' : o.e<1?'эллипс' : o.e<1.01?'парабола' : 'гипербола';
    return [['t',s.t,'ч'],
            ['расстояние r',o.r/1e6,'×10³ км'],['скорость v',o.v/1e3,'км/с'],
            ['круговая скорость vкр',vc/1e3,'км/с'],['вторая космическая v₂',ve/1e3,'км/с'],
            ['тип орбиты',o.e<1?0:1,type],['эксцентриситет e',o.e,''],
            ['большая полуось a',isFinite(o.a)?o.a/1e6:NaN,'×10³ км'],
            ['период T',isFinite(o.T)?o.T/3600:NaN,
              isFinite(o.T)?'ч':'орбита незамкнута — тело уходит от планеты'],
            ['перигей',s.rmin/1e6,'×10³ км'],['апогей',isFinite(o.a)?s.rmax/1e6:NaN,'×10³ км'],
            ['витки',s.turns,''],
            ['секторная скорость ΔS/Δt = L/2',o.L/2/1e10,'×10¹⁰ м²/с — постоянна']];
  },
  graphs:[
    {label:'r(t) — расстояние до центра',unit:'×10³ км',series:['r'],
     get(s,p){ return [Math.hypot(s.x,s.y)/1e6,null]; }},
    {label:'v(t) — скорость',unit:'км/с',series:['v'],
     get(s,p){ return [Math.hypot(s.vx,s.vy)/1e3,null]; }},
    {label:'Энергия: кинетическая и потенциальная',unit:'МДж/кг',series:['E_кин','E_пот'],
     get(s,p){ const S=SIMS.orbit.si(p), r=Math.hypot(s.x,s.y), v=Math.hypot(s.vx,s.vy);
       return [v*v/2/1e6, -S.mu/r/1e6]; }}
  ],
  presets:[
    {name:'Геостационар: круговая орбита 42 000 км',
     values:{M:5.97,Rc:6.37,r0:42,v0:3.07,ang:90,turns:0,tStop:0}},
    {name:'Низкая круговая орбита (МКС ≈ 6800 км)',
     values:{M:5.97,Rc:6.37,r0:6.8,v0:7.66,ang:90,turns:0,tStop:0}},
    {name:'Эллипс: скорость меньше круговой',
     values:{M:5.97,Rc:6.37,r0:42,v0:2.4,ang:90,turns:0,tStop:0}},
    {name:'Улёт: превышена вторая космическая',
     values:{M:5.97,Rc:6.37,r0:42,v0:4.4,ang:90,turns:0,tStop:0}},
    {name:'Падение: слишком малая скорость',
     values:{M:5.97,Rc:6.37,r0:42,v0:1.2,ang:90,turns:0,tStop:0}},
    {name:'Переход на высокую орбиту: импульс в перигее',
     values:{M:5.97,Rc:6.37,r0:10,v0:6.31,ang:90,burn:'peri',dv:1.2,kepler:false,turns:0,tStop:0}},
    {name:'II закон Кеплера на вытянутом эллипсе',
     values:{M:5.97,Rc:6.37,r0:42,v0:1.9,ang:90,burn:'none',kepler:true,turns:0,tStop:0}},
    {name:'Луна вокруг Земли',
     values:{M:5.97,Rc:6.37,r0:384,v0:1.02,ang:90,turns:0,tStop:0}}
  ],
  fit(p,vp){
    const S=this.si(p);
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    /* в кадр должна влезть и орбита после импульса: её апогей считаем по
       энергии и моменту, как будто импульс дан в точке старта */
    const apo=v0=>{ const a0=p.ang*Math.PI/180, E=v0*v0/2-S.mu/S.r0, L=S.r0*v0*Math.sin(a0);
      if(E>=0) return S.r0*3; const a=-S.mu/(2*E), e=Math.sqrt(Math.max(0,1+2*E*L*L/(S.mu*S.mu)));
      return Math.min(a*(1+e),S.r0*6); };
    let R=Math.max(S.r0,apo(S.v0));
    if(p.burn&&p.burn!=='none'&&p.dv) R=Math.max(R,apo(Math.max(0,S.v0+p.dv*1e3)));
    const span=R*2.3/1e6;                           // в единицах сцены (×10³ км → делим)
    const scaleW=(W-60)/(span*PX_PER_M), scaleH=(H-60)/(span*PX_PER_M);
    return {x:0,y:0,scale:clamp(Math.min(scaleW,scaleH),0.002,30)};
  },
  /* сцена в единицах ×10³ км (делим координаты в СИ на 1e6) */
  draw(ctx,s,v,p){
    const S=this.si(p), U=1e6;
    const cx=0,cy=0, Rc=S.Rc/U;
    // центральное тело
    ctx.fillStyle=v.c('--accent'); ctx.globalAlpha=.25;
    ctx.beginPath(); ctx.arc(cx,cy,Rc,0,7); ctx.fill(); ctx.globalAlpha=1;
    ctx.strokeStyle=v.c('--accent'); ctx.lineWidth=v.lw(1.6);
    ctx.beginPath(); ctx.arc(cx,cy,Rc,0,7); ctx.stroke();
    ctx.fillStyle=v.c('--accent'); ctx.beginPath(); ctx.arc(cx,cy,v.lw(3),0,7); ctx.fill();
    v.label(ctx,`M = ${p.M}·10²⁴ кг`,0,0,-40,-Rc*40-6,v.c('--accent'));
    // подсказка круговой орбиты на r₀
    if(p.circleV){
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(5)]);
      ctx.beginPath(); ctx.arc(0,0,p.r0,0,7); ctx.stroke(); ctx.setLineDash([]);
    }
    // II закон Кеплера: секторы, заметённые радиусом за равные времена
    if(p.kepler && s.ksecs.length){
      s.ksecs.forEach((P,i)=>{
        ctx.fillStyle=v.c(i%2?'--accent':'--measure'); ctx.globalAlpha=.16;
        ctx.beginPath(); ctx.moveTo(0,0); P.forEach(q=>ctx.lineTo(q[0]/U,q[1]/U)); ctx.closePath(); ctx.fill();
      });
      ctx.globalAlpha=1;
      const P=s.ksecs[s.ksecs.length-1], q=P[P.length>>1];
      v.label(ctx,`за каждые ${s.kT.toFixed(1)} ч — одна и та же площадь`,q[0]/U,q[1]/U,8,-12,v.c('--ink-2'));
    }
    // точка включения двигателя
    if(s.burned){
      const bx=s.burned.x/U, by=s.burned.y/U;
      ctx.strokeStyle=v.c('--danger'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.arc(bx,by,v.lw(7),0,7); ctx.stroke();
      v.label(ctx,`импульс Δv = ${p.dv>0?'+':''}${p.dv} км/с`,bx,by,10,14,v.c('--danger'));
    }
    // след орбиты
    if(p.trail&&s.trail.length>1&&v.quality!=='low'){
      ctx.strokeStyle=v.c('--second'); ctx.lineWidth=v.lw(1.6); ctx.globalAlpha=.8;
      ctx.beginPath(); s.trail.forEach((q,i)=>i?ctx.lineTo(q[0]/U,q[1]/U):ctx.moveTo(q[0]/U,q[1]/U));
      ctx.stroke(); ctx.globalAlpha=1;
    }
    const px=s.x/U, py=s.y/U;
    // радиус-вектор
    ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(px,py); ctx.stroke(); ctx.setLineDash([]);
    v.label(ctx,`r = ${(Math.hypot(s.x,s.y)/U).toFixed(1)}·10³ км`,px/2,py/2,6,-8,v.c('--ink-3'));
    // векторы
    if(p.vecs){
      const kv=p.r0*0.09/Math.max(this.vCirc(p)/1e3,0.1);
      v.arrow(ctx,px,py,px+s.vx/1e3*kv,py+s.vy/1e3*kv,v.c('--measure'));
      v.label(ctx,`v = ${(Math.hypot(s.vx,s.vy)/1e3).toFixed(2)} км/с`,px+s.vx/1e3*kv,py+s.vy/1e3*kv,8,-10,v.c('--measure'));
      const [ax,ay,r]=this.accel(S,s.x,s.y), am=Math.hypot(ax,ay);
      const ka=p.r0*0.5;
      v.arrow(ctx,px,py,px+ax/am*ka*0.001,py+ay/am*ka*0.001,v.c('--danger'));
      v.label(ctx,'F тяготения',px+ax/am*ka*0.001,py+ay/am*ka*0.001,8,12,v.c('--danger'));
    }
    // спутник
    ctx.fillStyle=v.c('--measure'); ctx.beginPath(); ctx.arc(px,py,v.lw(6),0,7); ctx.fill();
  }
}
});
