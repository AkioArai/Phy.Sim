/* ===================== ГИДРОМЕХАНИКА =====================
   Две сцены к теме «Гидромеханика».

   torricelli — истечение из сосуда. Из уравнения Бернулли для поверхности
   и отверстия скорость струи v = √(2gh / (1 − r²)), где h — напор над
   отверстием, r = a/A — отношение площадей отверстия и сосуда (при узком
   отверстии r → 0 и остаётся формула Торричелли v = √(2gh), скорость
   свободного падения с высоты h). Уровень падает со скоростью r·v, поэтому
   √h убывает линейно:  √h(t) = √h₀ − βt/2,  β = r·√(2g/(1 − r²)).
   Струя летит горизонтально и падает на пол на расстоянии L = v·√(2z/g),
   при r → 0  L = 2√(h·z): дальше всех бьёт отверстие посередине столба.

   drag — шарик в вязкой жидкости. Уравнение движения (ось вниз):
       m·dv/dt = (m − ρV)·g − F(v).
   Сопротивление на выбор: линейное по Стоксу 6πηrv, квадратичное
   ½·C·ρ·πr²·v² с C = 0,47 или полное с коэффициентом C(Re) по формуле
   Уайта: C = 24/Re + 6/(1 + √Re) + 0,4 — оно само переходит от Стокса
   к квадратичному закону с ростом числа Рейнольдса Re = 2ρvr/η.
   Время релаксации у малых шариков — доли миллисекунды, поэтому шаг
   сделан неявным: он устойчив при любом dt. */
Object.assign(SIMS,{
torricelli:{
  title:'Истечение из сосуда: формула Торричелли',
  params:[
    {key:'mode',label:'Отверстия',type:'select',default:'one',
     options:[{v:'one',t:'одно отверстие на высоте z'},{v:'two',t:'два отверстия: z и z₂'},{v:'three',t:'три отверстия: ¼, ½ и ¾ начального уровня'}]},
    {key:'Y0',label:'Начальный уровень воды Y₀',unit:'м',min:0.3,max:2,step:0.01,default:1.2},
    {key:'z', label:'Высота отверстия над полом z',unit:'м',min:0.02,max:1.9,step:0.01,default:0.4,showIf:p=>p.mode!=='three'},
    {key:'z2',label:'Высота второго отверстия z₂',unit:'м',min:0.02,max:1.9,step:0.01,default:0.8,showIf:p=>p.mode==='two'},
    {key:'d', label:'Диаметр отверстия d',unit:'мм',min:3,max:40,step:1,default:12},
    {key:'D', label:'Диаметр сосуда D',unit:'см',min:5,max:80,step:1,default:30},
    {key:'fill',label:'Доливать: уровень держится постоянным',type:'check',default:false},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:1,max:25,step:0.1,default:9.8},
    {type:'group',label:'Показывать'},
    {key:'jets',label:'Струи и точки падения',type:'check',default:true},
    {key:'vec', label:'Скорость вытекания',type:'check',default:true},
    {key:'flow',label:'Метки течения в сосуде',type:'check',default:true}
  ],
  r(p){ return Math.pow(p.d/1000/(p.D/100),2); },
  holes(p){ if(p.mode==='three') return [p.Y0/4,p.Y0/2,3*p.Y0/4];
    if(p.mode==='two') return [Math.min(p.z,p.Y0),Math.min(p.z2==null?0.8:p.z2,p.Y0)];
    return [Math.min(p.z,p.Y0)]; },
  /* скорости струй при уровне Y: Бернулли с учётом скорости опускания поверхности U */
  speeds(p,Y){
    const z=this.holes(p), r=p.fill?0:this.r(p);
    if(z.length===1){ const h=Math.max(0,Y-z[0]); return [Math.sqrt(2*p.g*h/(1-r*r))]; }
    let U=0, v=[];
    for(let k=0;k<30;k++){ v=z.map(zz=>Y>zz?Math.sqrt(2*p.g*(Y-zz)+U*U):0); U=r*v.reduce((a,b)=>a+b,0); }
    return v;
  },
  level1(p,t){ const z=this.holes(p)[0], h0=Math.max(0,p.Y0-z), r=this.r(p), β=r*Math.sqrt(2*p.g/(1-r*r));
    const k=Math.sqrt(h0)-β*t/2; return z+(k>0?k*k:0); },
  init(p){ return {t:0,Y:p.Y0,event:null,__stop:null,phase:0,tr:[[0,p.Y0,this.speeds(p,p.Y0)[0]]]}; },
  /* время опустошения до отверстия при одном отверстии: √h₀ = βT/2 */
  tEmpty(p){ const z=this.holes(p)[0], h0=Math.max(0,p.Y0-z), r=this.r(p), β=r*Math.sqrt(2*p.g/(1-r*r)); return β>0?2*Math.sqrt(h0)/β:Infinity; },
  /* Поле тетради: v = √(2gh), дальность L = 2√(h z), и уровень Y(t) —
     парабола по t для одного отверстия (dY/dt = −r v). */
  margin(s,p){
    const F=NB.fmt, z=this.holes(p), v=this.speeds(p,s.Y), h=Math.max(0,s.Y-z[0]);
    const lines=[{t:`v = √(2g h) = √(2·${F(p.g)}·${F(h)}) = ${F(v[0])} м/с`,c:'live'},
      {t:`дальность L = 2√(h z) = ${F(2*Math.sqrt(h*z[0]))} м`,c:'theory'}];
    if(z.length>1) lines.push({t:`струи: ${v.map(F).join(' · ')} м/с`,c:'ink'});
    if(p.fill) return {lines:lines.concat([{t:`дальше всех бьёт струя из z = Y₀/2 = ${F(p.Y0/2)} м`,c:'ink'}]),
      plots:[{title:'дальность струи L(z) при постоянном уровне',xl:'z, м',x0:0,x1:p.Y0,y0:0,y1:p.Y0*1.08,dot:[z[0],2*Math.sqrt(h*z[0])],
        series:[{f:q=>2*Math.sqrt(Math.max(0,(p.Y0-q)*q)),kind:'theory'}]}]};
    const one=z.length===1, T=one?this.tEmpty(p):Math.max(10,s.t*1.3);
    const X=Math.max(s.t,Math.min(T,600))*1.05;
    if(one) lines.push({t:`вытечет до отверстия за T = 2√h₀/β = ${F(T)} с`,c:'theory'});
    return {lines, plots:[{title:'уровень воды Y(t), м',xl:'t, с',x0:0,x1:X,y0:0,y1:p.Y0,dot:[s.t,s.Y],
      series:[{pts:NB.col(s,1),kind:'live'}].concat(one?[{f:t=>this.level1(p,t),kind:'theory'}]:[])},
      {title:'скорость струи v(t), м/с',xl:'t, с',x0:0,x1:X,y0:0,y1:this.speeds(p,p.Y0)[0]*1.05,dot:[s.t,v[0]],
      series:[{pts:NB.col(s,2),kind:'live'}].concat(one?[{f:t=>this.speeds(p,this.level1(p,t))[0],kind:'theory'}]:[])}]};
  },
  step(s,dt,p){
    if(s.event) return;
    s.phase=(s.phase+dt)%10;
    const z=this.holes(p), bottomPart=Math.min(...z);
    if(p.fill){ s.t+=dt; s.Y=p.Y0; return; }
    if(z.length===1){ s.t+=dt; s.Y=this.level1(p,s.t); }
    else { // RK4 по уровню
      const f=Y=>-this.r(p)*this.speeds(p,Y).reduce((a,b)=>a+b,0);
      const n=4, h=dt/n;
      for(let i=0;i<n;i++){ const Y=s.Y, k1=f(Y), k2=f(Y+h*k1/2), k3=f(Y+h*k2/2), k4=f(Y+h*k3);
        s.Y=Math.max(bottomPart,Y+h*(k1+2*k2+2*k3+k4)/6); }
      s.t+=dt;
    }
    NB.rec(s,[s.t,s.Y,this.speeds(p,s.Y)[0]],0.05,300);
    if(s.Y<=bottomPart+1e-9){ s.Y=bottomPart; s.event={type:'empty',t:s.t};
      s.__stop=`Вода вытекла до ${z.length>1?'нижнего ':''}отверстия за ${s.t.toFixed(1)} с`; }
  },
  readouts(s,p){
    const z=this.holes(p), v=this.speeds(p,s.Y), r=this.r(p), a=Math.PI*Math.pow(p.d/2000,2);
    const out=[['t',s.t,'с'],['уровень воды Y',s.Y,'м']];
    if(z.length===1){
      out.push(['напор h = Y − z',s.Y-z[0],'м'],['скорость струи v',v[0],'м/с'],
        ['дальность струи L',v[0]*Math.sqrt(2*z[0]/p.g),'м'],['расход Q = a·v',a*v[0]*1000,'л/с'],
        ['скорость опускания уровня',p.fill?0:r*v[0]*100,'см/с']);
    } else z.forEach((zz,i)=>out.push([`отверстие ${i+1} (z = ${zz.toFixed(2)} м): v`,v[i],'м/с'],[`отверстие ${i+1}: дальность L`,v[i]*Math.sqrt(2*zz/p.g),'м']));
    out.push(['отдача струй на сосуд ρav²',1000*a*v.reduce((q,x)=>q+x*x,0),'Н']);
    if(p.fill) out.push(['доливают',a*v.reduce((q,x)=>q+x,0)*1000,'л/с']);
    return out;
  },
  graphs:[
    {label:'Y(t) — уровень воды',unit:'м',series:['Y'],get:s=>[s.Y,null]},
    {label:'v(t) — скорость струи (нижнее отверстие)',unit:'м/с',series:['v'],get(s,p){ return [SIMS.torricelli.speeds(p,s.Y)[0],null]; }},
    {label:'√h(t) — убывает по прямой',unit:'√м',series:['√h'],get(s,p){ return [Math.sqrt(Math.max(0,s.Y-SIMS.torricelli.holes(p)[0])),null]; }}
  ],
  presets:[
    {name:'Три струи: дальше всех бьёт средняя',values:{mode:'three',Y0:1.2,d:8,D:30}},
    {name:'Отверстие посередине: рекордная дальность',values:{mode:'one',Y0:1.2,z:0.6,d:10,D:20}},
    {name:'Две струи падают в одну точку',values:{mode:'two',Y0:1.2,z:0.3,z2:0.9,d:10,D:30}},
    {name:'Уровень держат постоянным',values:{mode:'one',Y0:1.2,z:0.4,d:12,D:30,fill:true}},
    {name:'Широкое отверстие: сосуд пустеет на глазах',values:{mode:'one',Y0:1,z:0.2,d:40,D:12}},
    {name:'Бочка на Луне',values:{mode:'one',Y0:1.2,z:0.4,d:12,D:12,g:1.6}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, X=Math.max(1.2,p.Y0*1.15+0.3), Y=p.Y0+0.3;
    const scale=clamp(Math.min((W-30)/(X*PX_PER_M),(H-40)/(Y*PX_PER_M)),0.002,30);
    return {x:X/2-0.25,y:Y/2-0.08,scale};
  },
  anchors(s,p){ return this.holes(p).map(z=>({x:p.D/200,y:z})); },
  /* инструменты на сцене. Ручки — уровень воды, высоты отверстий,
     ширина сосуда; зонд — давление в любой точке воды и скорость струи на
     любой высоте под отверстием. С ними одна сцена решает не только задачу
     о дальности, но и задачи о давлении на стенку, о двух струях в одну
     точку, о скорости удара струи о пол. */
  tools(p){ const S=this;
    return [HANDLES({name:'Уровень, отверстия, сосуд',
      gripsOf(p){ const R=p.D/200, h=[{id:'Y0',x:-R,y:p.Y0,name_:p=>`Y₀ = ${p.Y0} м`,drag_(t,wx,wy){ t.set('Y0',wy); },keys_:{ArrowUp:['Y0',0.01],ArrowDown:['Y0',-0.01]}},
          {id:'D',x:R,y:p.Y0+0.12,name_:p=>`D = ${p.D} см`,drag_(t,wx){ t.set('D',Math.abs(wx)*200); },keys_:{ArrowRight:['D',1],ArrowLeft:['D',-1]}}];
        if(p.mode!=='three') h.push({id:'z',x:R,y:Math.min(p.z,p.Y0),name_:p=>`z = ${p.z} м`,drag_(t,wx,wy){ t.set('z',wy); },keys_:{ArrowUp:['z',0.01],ArrowDown:['z',-0.01]}});
        if(p.mode==='two') h.push({id:'z2',x:R,y:Math.min(p.z2,p.Y0),name_:p=>`z₂ = ${p.z2} м`,drag_(t,wx,wy){ t.set('z2',wy); },keys_:{ArrowUp:['z2',0.01],ArrowDown:['z2',-0.01]}});
        return h; }}),
      PROBE({hint:'щёлкните в воду — глубина и давление; под отверстием — скорость струи на этой высоте',
        measurement(p,s,x,y){ const R=p.D/200;
          if(Math.abs(x)<=R&&y>=0&&y<=s.Y){ const h=s.Y-y; return [`глубина ${h.toFixed(3)} м`,`избыточное давление ρgh = ${(1000*p.g*h/1000).toFixed(2)} кПа`]; }
          if(x>R&&y>=0){ const z=S.holes(p), v=S.speeds(p,s.Y); let better=null;
            z.forEach((zz,i)=>{ if(v[i]>1e-6&&y<=zz){ const t=Math.sqrt(2*(zz-y)/p.g), xx=R+v[i]*t; if(Math.abs(xx-x)<0.08&&(!better||Math.abs(xx-x)<better.d)) better={i,d:Math.abs(xx-x),u:Math.hypot(v[i],p.g*t),t}; } });
            if(better) return [`струя ${z.length>1?better.i+1:''} на высоте ${y.toFixed(2)} м`,`скорость ${better.u.toFixed(2)} м/с`,`в полёте ${better.t.toFixed(3)} с`]; }
          return null; }})]; },
  /* Рисунок в строгом виде: сосуд — линия, вода — заливка одного тона.
     Метки течения считаются от времени по плоскому стоку r = r₀√(1 − τ)
     (поток через окружность вокруг дыры одинаков — жидкость несжимаема):
     видно, что вода стекается к отверстию со всего объёма и разгоняется
     только у самой дыры. Струя сужается по мере разгона (расход a·v в
     каждом сечении один), у пола — след: точка падения отступает к сосуду. */
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const px=1/ppm(), R=p.D/200, z=this.holes(p), vs=this.speeds(p,s.Y), Hs=p.Y0+0.12, X1=Math.max(1.2,p.Y0*1.15+0.1);
    ART.floor(ctx,-R-0.3,X1+0.1,0,Math.max(8*px,0.03),ink3);
    // след на полу: от нынешней точки падения до самой дальней
    if(p.jets) z.forEach((zz,i)=>{
      const L0=this.speeds(p,p.Y0)[i]*Math.sqrt(2*zz/p.g), L=vs[i]*Math.sqrt(2*zz/p.g);
      if(L0-L>1e-3){ ctx.strokeStyle=ART.liquidLine('вода'); ctx.globalAlpha=0.5; ctx.lineWidth=3*px; ctx.beginPath(); ctx.moveTo(R+L,1.5*px); ctx.lineTo(R+L0,1.5*px); ctx.stroke(); ctx.globalAlpha=1; } });
    ART.liquid(ctx,-R,0,R,s.Y,{tone:'вода'});
    // метки течения
    const opened=z.map((zz,i)=>s.Y>zz+1e-4&&vs[i]>1e-6);
    if(p.flow!==false&&opened.some(x=>x)){
      const N=56, idx=opened.map((o,i)=>o?i:-1).filter(i=>i>=0);
      ctx.strokeStyle=ART.liquidLine('вода'); ctx.lineCap='round'; ctx.lineWidth=1.2*px;
      const where=(i,x0,y0,τ)=>{ const q=Math.sqrt(Math.max(0,1-τ)); return [R+(x0-R)*q, z[i]+(y0-z[i])*q]; };
      for(let k=0;k<N;k++){
        const i=idx[k%idx.length], h1=(k*0.6180339887)%1, h2=(k*0.7548776662)%1, h3=(k*0.5698402910)%1;
        const τ=(s.t*(0.22+0.1*h3)+h1)%1, x0=-R*0.94+1.88*R*h2, y0=0.02+(s.Y-0.04)*h3;
        const [x,y]=where(i,x0,y0,τ), [xa,ya]=where(i,x0,y0,Math.max(0,τ-0.035));
        if(y>s.Y-2*px||ya>s.Y-2*px) continue;
        ctx.globalAlpha=0.45*Math.min(1,τ*8)*Math.min(1,(1-τ)*20);
        ctx.beginPath(); ctx.moveTo(xa,ya); ctx.lineTo(x,y); ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    ART.beaker(ctx,-R,R,0,Hs);
    // доливная труба
    if(p.fill){ const xt=-R*0.55, a=Math.max(1.6*px,p.d/2000*1.2);
      ctx.strokeStyle=ink2; ctx.lineWidth=2*px; ctx.beginPath(); ctx.moveTo(-R-0.25,Hs+0.08); ctx.lineTo(xt,Hs+0.08); ctx.lineTo(xt,Hs+0.02); ctx.stroke();
      ctx.fillStyle=ART.cc_(ART.tone('вода'),0.75); ctx.fillRect(xt-a,s.Y,2*a,Hs+0.02-s.Y);
      v.label(ctx,'доливают',-R-0.25,Hs+0.08,0,-10,ink3); }
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(-R-0.12,p.Y0); ctx.lineTo(-R,p.Y0); ctx.stroke(); ctx.setLineDash([]);
    v.label(ctx,`Y = ${s.Y.toFixed(2)} м`,-R,s.Y,-74,0,ink2);
    z.forEach((zz,i)=>{
      const vv=vs[i], hw0=Math.max(1.6*px,p.d/2000);
      ctx.fillStyle=v.c('--canvas'); ctx.fillRect(R-2*px,zz-hw0,4*px,2*hw0);
      if(s.Y>zz){ const xh=-R*0.45+i*R*0.25;
        ART.sizeOf(ctx,xh,zz,s.Y,meas,0.9*px,2.5*px); v.label(ctx,`h${z.length>1?(i+1):''}`,xh,(zz+s.Y)/2,6,0,meas); }
      if(vv<=1e-6) return;
      const x0=R, T=Math.sqrt(2*zz/p.g), L=vv*T;
      if(p.jets){
        const tauR=T*0.86, pts=[], hw=[];
        for(let k=0;k<=48;k++){ const τ=tauR*k/48, sp=Math.hypot(vv,p.g*τ); pts.push([x0+vv*τ,zz-p.g*τ*τ/2]); hw.push(hw0*Math.sqrt(vv/sp)); }
        ART.jetOf(ctx,pts,hw,'вода');
        const rk=hw0*Math.sqrt(vv/Math.hypot(vv,p.g*T))*1.2;
        for(let k=0;k<4;k++){ const τ=tauR+((s.phase*1.7+k/4)%1)*(T-tauR); ART.dropOf(ctx,x0+vv*τ,zz-p.g*τ*τ/2,rk,'вода'); }
        ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.moveTo(x0+L,-0.03); ctx.lineTo(x0+L,0.03); ctx.stroke();
        v.label(ctx,`L${z.length>1?(i+1):''} = ${L.toFixed(2)} м`,x0+L,0,-20,16+(z.length>1?i*16:0),meas);
      }
      if(p.vec){ const k=0.06; v.arrow(ctx,x0,zz,x0+vv*k,zz,acc); v.label(ctx,`v = ${vv.toFixed(2)} м/с`,x0+vv*k,zz,6,-12,acc); }
    });
  }
},

});
