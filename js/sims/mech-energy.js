'use strict';
/* Сцены механики: работа и энергия, импульс, вращение блока, статика. */
Object.assign(SIMS,{
/* ================== РАБОТА И ЭНЕРГИЯ ================= */
energy:{
  title:'Работа и энергия: превращения',
  params:[
    {key:'mode',label:'Сценарий',type:'select',default:'hill',
     options:[{v:'hill', t:'Горка: Eкин ⇄ Eпот'},
              {v:'spring',t:'Пружина: Eупр ⇄ Eкин'},
              {v:'fric',  t:'Трение: работа уходит в тепло'},
              {v:'slope', t:'Горка с трением: съехать и остановиться'}]},
    {key:'m', label:'Масса m',unit:'кг',min:0.1,max:100,step:0.1,default:2},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},

    {type:'group',label:'Горка'},
    {key:'h0', label:'Начальная высота h₀',unit:'м',min:0,max:100,step:0.5,default:10},
    {key:'v0h',label:'Начальная скорость (+ вверх)',unit:'м/с',min:-30,max:30,step:0.5,default:0},

    {type:'group',label:'Пружина'},
    {key:'k',  label:'Жёсткость k',unit:'Н/м',min:1,max:2000,step:1,default:80},
    {key:'x0', label:'Начальное сжатие/растяжение x₀',unit:'м',min:-3,max:3,step:0.05,default:1.5},

    {type:'group',label:'Трение'},
    {key:'v0f',label:'Начальная скорость v₀',unit:'м/с',min:0.5,max:50,step:0.5,default:12},
    {key:'mu', label:'Коэффициент трения μ',min:0.01,max:2,step:0.01,default:0.3},

    {type:'group',label:'Горка с трением',showIf:p=>p.mode==='slope'},
    {key:'hs', label:'Высота горки h',unit:'м',min:0.1,max:100,step:0.1,default:3,showIf:p=>p.mode==='slope'},
    {key:'alS',label:'Угол склона α',unit:'°',min:5,max:85,step:0.5,default:35,showIf:p=>p.mode==='slope'},
    {key:'muS',label:'Коэффициент трения μ (склон и пол)',min:0,max:2,step:0.01,default:0.25,showIf:p=>p.mode==='slope'},

    {type:'group',label:'Показывать'},
    {key:'bars',label:'Диаграмма энергии (столбцы)',type:'check',default:true},
    {key:'trail',label:'След',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'stopEvent',label:'На ключевом событии (низ горки / остановка)',type:'check',default:true},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],

  /* ---- энергия по сценарию ---- */
  energies(s,p){
    if(p.mode==='hill'){
      const Ek=0.5*p.m*s.v*s.v, Ep=p.m*p.g*Math.max(0,s.y);
      return {Ek,Ep,Eel:0,Eth:0,tot:Ek+Ep};
    }
    if(p.mode==='spring'){
      const Ek=0.5*p.m*s.v*s.v, Eel=0.5*p.k*s.x*s.x;
      return {Ek,Ep:0,Eel,Eth:0,tot:Ek+Eel};
    }
    if(p.mode==='slope'){ const Ek=0.5*p.m*s.v*s.v, Ep=p.m*p.g*Math.max(0,s.y);
      return {Ek,Ep,Eel:0,Eth:s.heat,tot:Ek+Ep+s.heat}; }
    const Ek=0.5*p.m*s.v*s.v;
    return {Ek,Ep:0,Eel:0,Eth:s.heat,tot:Ek+s.heat};
  },
  /* горка с трением: s — путь от вершины; склон длиной h/sin α, дальше пол */
  slopeOf(p){ const a=p.alS*Math.PI/180; return {a,L:p.hs/Math.sin(a)}; },
  slopePoint(p,sp){ const {a,L}=this.slopeOf(p);
    if(sp<=L) return {x:sp*Math.cos(a),y:p.hs-sp*Math.sin(a)}; return {x:L*Math.cos(a)+(sp-L),y:0}; },
  init(p){
    if(p.mode==='hill')   return {t:0,x:0,y:p.h0,v:p.v0h,heat:0,trail:[],E0:null,event:null,__stop:null};
    if(p.mode==='spring') return {t:0,x:p.x0,v:0,heat:0,trail:[],E0:null,event:null,__stop:null};
    if(p.mode==='slope') return {t:0,x:0,y:p.hs,sp:0,v:0,heat:0,trail:[],E0:null,event:null,__stop:null,onSlope:true};
    return {t:0,x:0,v:p.v0f,heat:0,trail:[],E0:null,event:null,__stop:null};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ s.t=p.tStop; s.event={t:p.tStop,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    s.t=t;

    if(p.mode==='hill'){
      // свободное вертикальное движение, Verlet + упругий отскок от земли
      s.y+=s.v*dt-0.5*p.g*dt*dt; s.v-=p.g*dt;
      if(s.y<0){
        // отражаем от земли; энергию на диаграмме считаем по |v| на уровне y=0
        // поднимаем на y=0 без прибавки энергии: ½v² + g·y сохраняется точно
        s.v=Math.sqrt(Math.max(0,s.v*s.v+2*p.g*s.y)); s.y=0;
        if(!(s.done&&s.done.bottom)){ s.event={t:s.t,type:'bottom'};
          if(p.stopEvent) s.__stop=`Низ горки: вся E_пот перешла в E_кин. v = ${Math.abs(s.v).toFixed(2)} м/с`; else s.event=null; }
      }
      if(p.trail){ s.trail.push([s.x,s.y]); if(s.trail.length>2000) s.trail.shift(); }
    }
    else if(p.mode==='spring'){
      // гармонические колебания, velocity Verlet: энергия дрожит на ≈(ωΔt)²/4, но не уплывает
      const a1=-p.k*s.x/p.m;
      s.x+=s.v*dt+0.5*a1*dt*dt;
      const a2=-p.k*s.x/p.m;
      s.v+=0.5*(a1+a2)*dt;
    }
    else if(p.mode==='slope'){
      const {a,L}=this.slopeOf(p), n=8, h=dt/n;
      let rest2=dt;
      for(let k=0;k<n*2&&rest2>1e-12;k++){
        const on=s.sp<L-1e-12, acc=on?p.g*(Math.sin(a)-p.muS*Math.cos(a)):-p.muS*p.g, N=on?p.m*p.g*Math.cos(a):p.m*p.g;
        if(s.v<=1e-12&&acc<=0){ s.v=0; break; }                     // трение держит
        let hh=Math.min(h,rest2);
        if(acc<0&&s.v+acc*hh<0) hh=s.v/(-acc);                     // остановится внутри шага
        let ds=s.v*hh+acc*hh*hh/2;
        if(on&&s.sp+ds>L){ const d=L-s.sp;                          // излом склона: точно до него
          hh=Math.abs(acc)>1e-12?(-s.v+Math.sqrt(Math.max(0,s.v*s.v+2*acc*d)))/acc:d/Math.max(s.v,1e-12); ds=d; }
        s.sp+=ds; s.v=Math.max(0,s.v+acc*hh); s.heat+=p.muS*N*ds; rest2-=hh;
        if(s.v===0&&!on) break; }
      const q=this.slopePoint(p,s.sp); s.x=q.x; s.y=q.y;
      if(p.trail){ s.trail.push([s.x,s.y]); if(s.trail.length>2000) s.trail.shift(); }
      if(s.v===0&&s.t>dt*1.5&&!(s.done&&s.done.rest)){ s.event={t:s.t,type:'rest'};
        if(p.stopEvent) s.__stop=`Тело остановилось в ${s.x.toFixed(2)} м по горизонтали от вершины; в тепло ушло ${s.heat.toFixed(2)} Дж`; else s.event=null; }
    }
    else {
      // трение тормозит: a = -μ g, energy → heat
      if(s.v>1e-6){
        const a=p.mu*p.g, dv=a*dt;
        const vn=Math.max(0,s.v-dv);
        const dx=(s.v+vn)/2*dt;
        s.heat+=p.mu*p.m*p.g*dx;          // работа трения = μmg·Δx
        s.x+=dx; s.v=vn;
        if(p.trail){ s.trail.push([s.x,0]); if(s.trail.length>2000) s.trail.shift(); }
      } else if(!(s.done&&s.done.rest)){
        s.event={t:s.t,type:'rest'};
        if(p.stopEvent) s.__stop=`Тело остановилось: вся E_кин ушла в тепло (${s.heat.toFixed(1)} Дж). Путь ${s.x.toFixed(2)} м`; else s.event=null;
      }
    }
    if(s.E0===null) s.E0=this.energies(s,p).tot;
    { const E=this.energies(s,p); NB.rec(s,[s.t,E.Ek,E.Ep+E.Eel,E.Eth,this.coord(s,p)],0.03,300); }
  },
  /* координата для энергетической диаграммы: высота, удлинение или путь */
  coord(s,p){ return p.mode==='hill'?s.y:p.mode==='slope'?s.sp:s.x; },
  /* Поле тетради. Сверху — энергетическая диаграмма: потенциальная энергия
     как функция координаты и уровень полной энергии; тело может быть только
     там, где U ≤ E, а Eкин — расстояние от кривой до уровня. Снизу — энергии
     во времени: перетекают, сумма (с теплом) постоянна. */
  margin(s,p){
    const F=NB.fmt, E=this.energies(s,p), E0=s.E0==null?E.tot:s.E0, m=p.m, g=p.g, c=this.coord(s,p);
    let lines, P1;
    if(p.mode==='hill'){ const top=p.h0+Math.max(0,p.v0h)**2/(2*g);
      lines=[{t:`mv²/2 + mgh = ${F(E.Ek)} + ${F(E.Ep)} = ${F(E.tot)} Дж`,c:'live'},{t:`высшая точка h = h₀ + v₀²/2g = ${F(top)} м`,c:'theory'}];
      P1={title:'U(h) = mgh и уровень E, Дж',xl:'h, м',x0:0,x1:Math.max(top,0.1)*1.1,y0:0,dot:[c,E.Ep],series:[{f:h=>m*g*h,kind:'live'},{f:()=>E0,kind:'theory'}]}; }
    else if(p.mode==='spring'){ const A=Math.abs(p.x0);
      lines=[{t:`mv²/2 + kx²/2 = ${F(E.Ek)} + ${F(E.Eel)} = ${F(E.tot)} Дж`,c:'live'},{t:`точки поворота x = ±${F(A)} м, v_max = x₀√(k/m) = ${F(A*Math.sqrt(p.k/m))} м/с`,c:'theory'}];
      P1={title:'U(x) = kx²/2 и уровень E: яма',xl:'x, м',x0:-1.4*A-0.1,x1:1.4*A+0.1,y0:0,y1:E0*1.6+1e-9,dot:[c,E.Eel],series:[{f:x=>p.k*x*x/2,kind:'live'},{f:()=>E0,kind:'theory'}]}; }
    else if(p.mode==='slope'){ const {a,L}=this.slopeOf(p);
      lines=[{t:`mgh = Eкин + Q,  Q = μN·s = ${F(E.Eth)} Дж`,c:'live'},{t:`на склоне a = g(sinα − μcosα) = ${F(g*(Math.sin(a)-p.muS*Math.cos(a)))} м/с²`,c:'theory'}];
      const Emech=sp=>{ const sl=Math.min(sp,L), fl=Math.max(0,sp-L); return m*g*p.hs-p.muS*m*g*Math.cos(a)*sl-p.muS*m*g*fl; };
      const X=Math.max(L*1.5,c*1.2);
      P1={title:'механическая энергия вдоль пути, Дж: убывает на μN',xl:'s, м',x0:0,x1:X,y0:0,y1:E0,dot:[c,E.Ek+E.Ep],
          series:[{f:sp=>{ const e=Emech(sp); return e<0?NaN:e; },kind:'theory'},{f:sp=>m*g*this.slopePoint(p,sp).y,kind:'live'}]}; }
    else { const Ls=p.v0f*p.v0f/(2*p.mu*g);
      lines=[{t:`mv₀²/2 = μmg·L  ⇒  L = v₀²/(2μg) = ${F(Ls)} м`,c:'theory'},{t:`тепло Q = μmg·x = ${F(E.Eth)} Дж из ${F(E0)}`,c:'live'}];
      P1={title:'Eкин(x) = E₀ − μmg·x, Дж: прямая до нуля',xl:'x, м',x0:0,x1:Ls*1.1,y0:0,y1:E0,dot:[c,E.Ek],series:[{f:x=>x>Ls?NaN:E0-p.mu*m*g*x,kind:'theory'}]}; }
    const T=Math.max(s.t,p.tStop>0?p.tStop:3);
    return { lines, plots:[P1,
      {title:'энергии во времени, Дж: Eкин, U, тепло; пунктир — сумма',xl:'t, с',x0:0,x1:T,y0:0,
       series:[{pts:NB.col(s,1),kind:'live'},{pts:NB.col(s,2),kind:'live',color:css('--second')},{pts:NB.col(s,3),kind:'live',color:css('--ink-3')},
               {pts:(s.tr||[]).map(r=>[r[0],r[1]+r[2]+r[3]]),kind:'theory'}]} ]};
  },
  anchors(s,p){
    if(p.mode==='hill') return [{x:0,y:0},{x:0,y:s.y},{x:0,y:p.h0}];
    if(p.mode==='spring') return [{x:s.x,y:0},{x:0,y:0}];
    if(p.mode==='slope') return [{x:0,y:p.hs},{x:s.x,y:s.y},{x:this.slopeOf(p).L*Math.cos(this.slopeOf(p).a),y:0}];
    return [{x:0,y:0},{x:s.x,y:0}];
  },
  readouts(s,p){
    const E=this.energies(s,p);
    const out=[['t',s.t,'с']];
    if(p.mode==='hill') out.push(['высота y',s.y,'м'],['скорость v',s.v,'м/с']);
    if(p.mode==='spring') out.push(['смещение x',s.x,'м'],['скорость v',s.v,'м/с'],['сила пружины',-p.k*s.x,'Н']);
    if(p.mode==='fric') out.push(['путь x',s.x,'м'],['скорость v',s.v,'м/с']);
    if(p.mode==='slope') out.push(['смещение по горизонтали от вершины',s.x,'м'],['высота y',s.y,'м'],['путь вдоль опоры',s.sp,'м'],['скорость v',s.v,'м/с']);
    out.push(['E кинетическая',E.Ek,'Дж']);
    if(p.mode==='hill')   out.push(['E потенциальная',E.Ep,'Дж']);
    if(p.mode==='spring') out.push(['E упругая',E.Eel,'Дж']);
    if(p.mode==='slope')  out.push(['E потенциальная',E.Ep,'Дж']);
    if(p.mode==='fric'||p.mode==='slope') out.push(['ушло в тепло',E.Eth,'Дж']);
    out.push(['ПОЛНАЯ E',E.tot,'Дж']);
    if(s.E0!==null) out.push(['E в начале',s.E0,'Дж']);
    return out;
  },
  graphs:[
    {label:'Энергии во времени',unit:'Дж',series:['кинетическая','потенц./упругая/тепло'],
     get(s,p){ const E=SIMS.energy.energies(s,p);
       return [E.Ek, p.mode==='hill'||p.mode==='slope'?E.Ep:(p.mode==='spring'?E.Eel:E.Eth)]; }},
    {label:'Полная энергия (проверка сохранения)',unit:'Дж',series:['E полная'],
     get(s,p){ return [SIMS.energy.energies(s,p).tot,null]; }}
  ],
  presets:[
    {name:'Горка: падение с 10 м',values:{mode:'hill',m:2,h0:10,v0h:0,g:9.8,stopEvent:true,tStop:0}},
    {name:'Горка: брошено вверх с 5 м',values:{mode:'hill',m:2,h0:5,v0h:10,g:9.8,stopEvent:false,tStop:0}},
    {name:'Пружина: колебания',values:{mode:'spring',m:2,k:80,x0:1.5,g:9.8,stopEvent:false,tStop:0}},
    {name:'Пружина жёстче — быстрее колебания',values:{mode:'spring',m:1,k:400,x0:1,g:9.8,tStop:0}},
    {name:'Трение: тело тормозит',values:{mode:'fric',m:2,v0f:12,mu:0.3,g:9.8,stopEvent:true,tStop:0}},
    {name:'Трение слабое — едет далеко',values:{mode:'fric',m:2,v0f:12,mu:0.08,g:9.8,stopEvent:true,tStop:0}},
    {name:'Горка с трением: съехала и остановилась',values:{mode:'slope',m:2,hs:3,alS:35,muS:0.25,g:9.8,stopEvent:true,tStop:0}},
    {name:'Та же горка круче — останавливается там же',values:{mode:'slope',m:2,hs:3,alS:60,muS:0.25,g:9.8,stopEvent:true,tStop:0}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    let spanX,spanY,cx,cy;
    if(p.mode==='hill'){ spanX=8; spanY=Math.max(p.h0*1.3,4); cx=0; cy=spanY/2; }
    else if(p.mode==='spring'){ spanX=Math.max(Math.abs(p.x0)*3.5,3); spanY=spanX*H/W; cx=0; cy=0; }
    else if(p.mode==='slope'){ const l=p.muS>0?p.hs/p.muS:p.hs*4; spanX=Math.max(l*1.2,p.hs*1.5,3); spanY=Math.max(p.hs*1.5,spanX*H/W*0.6); cx=l/2; cy=p.hs*0.45; }
    else { const d=p.v0f*p.v0f/(2*p.mu*p.g); spanX=Math.max(d*1.3,6); spanY=spanX*H/W; cx=d/2; cy=1; }
    const scale=clamp(Math.min((W-60)/(spanX*PX_PER_M),(H-60)/(spanY*PX_PER_M)),0.002,30);
    return {x:cx,y:cy,scale};
  },
  draw(ctx,s,v,p){
    const E=this.energies(s,p), sz=0.28+0.08*Math.cbrt(p.m);
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger');

    if(p.mode==='hill'){
      // земля + вертикальная шкала высоты
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(6,0); ctx.stroke();
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
      for(let k=-6;k<6;k+=0.7){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.3,-0.3); ctx.stroke(); }
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(4),v.lw(4)]);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,p.h0); ctx.stroke(); ctx.setLineDash([]);
      // тело
      ctx.fillStyle=acc; ctx.beginPath(); ctx.arc(0,s.y+sz,v.lw(9),0,7); ctx.fill();
      v.label(ctx,`h = ${s.y.toFixed(2)} м`,0,s.y+sz,14,-6,v.c('--ink-3'));
      if(Math.abs(s.v)>0.05) v.arrow(ctx,0,s.y+sz,0,s.y+sz+s.v*0.2,meas);
    }
    else if(p.mode==='spring'){
      const wall=-Math.max(Math.abs(p.x0)*2,2);
      // стена и пол
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(wall,-1); ctx.lineTo(wall,1.4); ctx.moveTo(wall,0); ctx.lineTo(4,0); ctx.stroke();
      // пружина (зигзаг) от стены до тела
      const bx=s.x, coils=14, x1=wall, x2=bx-sz;
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.8); ctx.beginPath(); ctx.moveTo(x1,0.5);
      for(let i=0;i<=coils;i++){ const tt=i/coils; ctx.lineTo(x1+(x2-x1)*tt, 0.5+(i%2?0.22:-0.22)); }
      ctx.lineTo(x2,0.5); ctx.stroke();
      // положение равновесия
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
      ctx.beginPath(); ctx.moveTo(0,-0.6); ctx.lineTo(0,1.2); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,'равновесие',0,1.2,-30,-4,v.c('--ink-3'));
      // границы амплитуды
      ctx.strokeStyle=sec; ctx.globalAlpha=.45; ctx.setLineDash([v.lw(2),v.lw(4)]); ctx.lineWidth=v.lw(1);
      for(const sgn of [1,-1]){ ctx.beginPath(); ctx.moveTo(sgn*Math.abs(p.x0),-0.5); ctx.lineTo(sgn*Math.abs(p.x0),1.1); ctx.stroke(); }
      ctx.setLineDash([]); ctx.globalAlpha=1;
      // тело
      ctx.fillStyle=acc; ctx.fillRect(bx-sz,0.5-sz,2*sz,2*sz);
      if(Math.abs(s.v)>0.05) v.arrow(ctx,bx,0.5,bx+s.v*0.2,0.5,meas);
      // ЛИНИЯ СМЕЩЕНИЯ Δx снизу: от положения равновесия до тела
      {
        const yd=-0.75;
        ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.6);
        ctx.beginPath(); ctx.moveTo(0,yd); ctx.lineTo(bx,yd); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0,yd-0.13); ctx.lineTo(0,yd+0.13);
        ctx.moveTo(bx,yd-0.13); ctx.lineTo(bx,yd+0.13); ctx.stroke();
        if(Math.abs(bx)>0.1) v.arrow(ctx,0,yd,bx,yd,meas);
        v.label(ctx,`Δx = ${s.x.toFixed(2)} м`,bx/2,yd,-24,-10,meas);
        ctx.strokeStyle=meas; ctx.globalAlpha=.35; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.lineWidth=v.lw(1);
        ctx.beginPath(); ctx.moveTo(bx,0.5-sz); ctx.lineTo(bx,yd); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha=1;
        v.label(ctx,`Eупр = kΔx²/2 = ${(0.5*p.k*s.x*s.x).toFixed(2)} Дж`,bx/2,yd,-42,16,v.c('--ink-3'));
      }
    }
    else if(p.mode==='slope'){
      const {a,L}=this.slopeOf(p), X=L*Math.cos(a), far=Math.max(p.muS>0?p.hs/p.muS:p.hs*4,X)*1.3+1;
      ctx.fillStyle=v.c('--panel-2'); ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,p.hs); ctx.lineTo(X,0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0,p.hs); ctx.lineTo(X,0); ctx.lineTo(far,0); ctx.stroke();
      if(p.trail&&s.trail.length>1){ ctx.strokeStyle=dang; ctx.globalAlpha=.35; ctx.lineWidth=v.lw(2.4); ctx.beginPath();
        s.trail.forEach((q,k)=>k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke(); ctx.globalAlpha=1; }
      const onSlope=s.sp<L-1e-9, ang=onSlope?-a:0, r=Math.max(0.08*p.hs,0.12);
      ctx.save(); ctx.translate(s.x,s.y); ctx.rotate(ang); ctx.fillStyle=acc; ctx.fillRect(-r,0,2*r,1.4*r); ctx.restore();
      if(s.v>0.05){ const ux=onSlope?Math.cos(a):1, uy=onSlope?-Math.sin(a):0; v.arrow(ctx,s.x,s.y+r,s.x+ux*s.v*0.15,s.y+r+uy*s.v*0.15,meas); }
      v.label(ctx,`h = ${p.hs} м, α = ${p.alS}°`,0,p.hs,8,-12,v.c('--ink-3'));
      v.label(ctx,`по горизонтали ${s.x.toFixed(2)} м`,s.x,0,0,18,v.c('--ink-3'));
    }
    else {
      // пол
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(-2,0); ctx.lineTo(1e3,0); ctx.stroke();
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
      for(let k=-2;k<200;k+=0.7){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.3,-0.3); ctx.stroke(); }
      if(p.trail&&s.x>0){ ctx.strokeStyle=dang; ctx.globalAlpha=.3; ctx.lineWidth=v.lw(2.4);
        ctx.beginPath(); ctx.moveTo(0,sz); ctx.lineTo(s.x,sz); ctx.stroke(); ctx.globalAlpha=1; }
      ctx.fillStyle=acc; ctx.fillRect(s.x-sz,0,2*sz,2*sz);
      v.label(ctx,`s = ${s.x.toFixed(2)} м`,s.x,2*sz,-16,-14,v.c('--ink-3'));
      if(s.v>0.05){ v.arrow(ctx,s.x,sz,s.x+s.v*0.25,sz,meas);
        v.arrow(ctx,s.x-sz,sz*0.6,s.x-sz-p.mu*p.m*p.g*0.006,sz*0.6,dang);
        v.label(ctx,'F трения',s.x-sz,sz*0.6,-56,0,dang); }
    }

    // диаграмма энергии вынесена в HTML-оверлей (#energybox), см. updateEnergyBox()

  }
}
,

/* ================== ЦЕНТР МАСС И ИМПУЛЬС =================
   Три задачи, где внешних сил по горизонтали нет (или они не меняют движение
   центра масс), поэтому импульс системы сохраняется, а центр масс движется
   так, как двигался бы без внутренних сил.
     • Человек идёт по лодке: центр масс «человек + лодка» стоит на месте,
       лодка отъезжает на mL/(m + M).
     • Снаряд разрывается в верхней точке: осколки разлетаются по горизонтали,
       а их центр масс продолжает ту же параболу.
     • Баллистический маятник: пуля застревает в бруске (импульс сохраняется,
       энергия — нет), дальше брусок с пулей поднимается (энергия сохраняется). */
cmass:{
  title:'Центр масс: лодка, разрыв снаряда, баллистический маятник',
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'boat',options:[{v:'boat',t:'человек идёт по лодке'},{v:'shell',t:'снаряд разрывается в верхней точке'},{v:'pend',t:'баллистический маятник'}]},
    {type:'group',label:'Лодка',showIf:p=>p.mode==='boat'},
    {key:'M', label:'Масса лодки M',unit:'кг',min:1,max:5000,step:1,default:150,showIf:p=>p.mode==='boat'},
    {key:'Lb',label:'Длина лодки L',unit:'м',min:0.5,max:50,step:0.1,default:4,showIf:p=>p.mode==='boat'},
    {key:'mh',label:'Масса человека m',unit:'кг',min:1,max:500,step:1,default:60,showIf:p=>p.mode==='boat'},
    {key:'u', label:'Скорость человека относительно лодки',unit:'м/с',min:0.1,max:10,step:0.1,default:1,showIf:p=>p.mode==='boat'},
    {type:'group',label:'Снаряд',showIf:p=>p.mode==='shell'},
    {key:'v0',label:'Начальная скорость v₀',unit:'м/с',min:1,max:500,step:1,default:50,showIf:p=>p.mode==='shell'},
    {key:'th',label:'Угол выстрела θ',unit:'°',min:5,max:89,step:1,default:60,showIf:p=>p.mode==='shell'},
    {key:'fr',label:'Доля массы осколка 1',min:0.05,max:0.95,step:0.05,default:0.5,showIf:p=>p.mode==='shell'},
    {key:'k1',label:'Скорость осколка 1 сразу после разрыва (в долях скорости снаряда)',min:-3,max:3,step:0.05,default:0,showIf:p=>p.mode==='shell'},
    {type:'group',label:'Баллистический маятник',showIf:p=>p.mode==='pend'},
    {key:'mb',label:'Масса пули m',unit:'кг',min:0.001,max:1,step:0.001,default:0.01,showIf:p=>p.mode==='pend'},
    {key:'vb',label:'Скорость пули v',unit:'м/с',min:1,max:2000,step:1,default:400,showIf:p=>p.mode==='pend'},
    {key:'Mb',label:'Масса бруска M',unit:'кг',min:0.05,max:100,step:0.01,default:2,showIf:p=>p.mode==='pend'},
    {key:'Lp',label:'Длина нити l',unit:'м',min:0.1,max:10,step:0.05,default:1,showIf:p=>p.mode==='pend'},
    {type:'group',label:'Общее'},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:1,max:30,step:0.1,default:9.8},
    {key:'stopEnd',label:'Остановить в конце опыта',type:'check',default:true},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  /* ---- снаряд ---- */
  projectile(p){ const th=p.th*Math.PI/180, vx=p.v0*Math.cos(th), vy=p.v0*Math.sin(th), tt=vy/p.g, H=vy*vy/(2*p.g), xt=vx*tt;
    const v1=p.k1*vx, v2=(vx-p.fr*v1)/(1-p.fr), tf=Math.sqrt(2*H/p.g);
    return {vx,vy,tt,H,xt,v1,v2,tf,T:tt+tf}; },
  /* ---- маятник ---- */
  hit_(p){ const V=p.mb*p.vb/(p.mb+p.Mb); return {V,h:V*V/(2*p.g),tI:0.25}; },
  init(p){ const s={t:0,event:null,__stop:null};
    if(p.mode==='pend'){ s.th=0; s.w=0; s.hit_=false; s.max=0; }
    this.recCM(s,p); return s; },
  step(s,dt,p){ if(s.event) return; let t=s.t+dt; if(p.tStop>0) t=Math.min(t,p.tStop);
    if(p.mode==='boat'){ const T=p.Lb/p.u; if(p.stopEnd&&t>=T&&s.t<T){ s.t=T; s.event={type:'end',t:T}; s.__stop=`Человек дошёл до конца лодки: t = ${T.toFixed(2)} с, лодка сместилась на ${this.boat(p,T).X.toFixed(3)} м`; return; } }
    if(p.mode==='shell'){ const K_=this.projectile(p); if(p.stopEnd&&t>=K_.T&&s.t<K_.T){ s.t=K_.T; s.event={type:'land',t:K_.T};
      s.__stop=`Осколки упали: t = ${K_.T.toFixed(2)} с; первый в ${(K_.xt+K_.v1*K_.tf).toFixed(1)} м, второй в ${(K_.xt+K_.v2*K_.tf).toFixed(1)} м`; return; } }
    if(p.mode==='pend'){ const U_=this.hit_(p), n=20, h=(t-s.t)/n;
      for(let k=0;k<n;k++){ const tk=s.t+h*(k+1);
        if(!s.hit_){ if(tk>=U_.tI){ s.hit_=true; s.w=U_.V/p.Lp; } continue; }
        const f=(th)=>-p.g/p.Lp*Math.sin(th), a1=f(s.th), a2=f(s.th+h/2*s.w), a3=f(s.th+h/2*(s.w+h/2*a1)), a4=f(s.th+h*(s.w+h/2*a2));
        const th1=s.th+h*s.w+h*h/6*(a1+a2+a3), w1=s.w+h/6*(a1+2*a2+2*a3+a4);
        if(p.stopEnd&&s.w>0&&w1<=0){ const d=s.w/(s.w-w1); s.th=s.th+(th1-s.th)*d; s.w=0; s.t=tk-h*(1-d); s.max=s.th;
          s.event={type:'max',t:s.t}; s.__stop=`Наибольшее отклонение: ${(s.th*180/Math.PI).toFixed(2)}°, подъём ${(p.Lp*(1-Math.cos(s.th))).toFixed(4)} м`; return; }
        s.th=th1; s.w=w1; s.max=Math.max(s.max,s.th); } }
    s.t=t; this.recCM(s,p); if(p.tStop>0&&t>=p.tStop){ s.event={type:'time',t}; s.__stop=`Остановка по времени: t = ${t.toFixed(2)} с`; } },
  /* ряд для поля: [t, тело 1, тело 2, центр масс] по горизонтали; у маятника — [t, высота, —, —] */
  recCM(s,p){ const t=s.t;
    if(p.mode==='boat'){ const L_=this.boat(p,t); NB.rec(s,[t,L_.X+p.Lb/2,L_.xh,(p.M*(L_.X+p.Lb/2)+p.mh*L_.xh)/(p.M+p.mh)],0.03,300); }
    else if(p.mode==='shell'){ const a=this.fragment(p,0,t), b=this.fragment(p,1,t); NB.rec(s,[t,a.x,b.x,p.fr*a.x+(1-p.fr)*b.x],0.03,300); }
    else NB.rec(s,[t,p.Lp*(1-Math.cos(s.th)),0,0],0.01,300); },
  /* Поле тетради: центр масс замкнутой системы движется так, будто внутренних
     сил нет — у лодки стоит, у снаряда летит равномерно по x. Маятник:
     импульс сохраняется в ударе, энергия — после него. */
  margin(s,p){
    const F=NB.fmt, S=j=>NB.col(s,j);
    if(p.mode==='boat'){ const T=p.Lb/p.u, d=p.mh*p.Lb/(p.mh+p.M), L_=this.boat(p,s.t), x0=(p.M*p.Lb/2)/(p.M+p.mh);
      return { lines:[{t:`MX + m(X + s) = const  ⇒  X = −m·s/(m + M)`,c:'ink'},
        {t:`лодка: ${F(L_.X)} м, в конце −mL/(m + M) = ${F(-d)} м`,c:'live'}],
        plots:[{title:'по горизонтали, м: лодка, человек, центр масс',xl:'t, с',x0:0,x1:Math.max(T*1.15,s.t),
          series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:S(3),kind:'live',color:css('--ink-3')},{f:()=>x0,kind:'theory'}]}] }; }
    if(p.mode==='shell'){ const K_=this.projectile(p), T=K_.T;
      return { lines:[{t:`x ЦМ = vₓ·t = ${F(K_.vx)}·t — разрыв его не сбивает`,c:'theory'},
        {t:`осколки: v₁ = ${F(K_.v1)}, v₂ = (vₓ − f·v₁)/(1 − f) = ${F(K_.v2)} м/с`,c:'live'},
        {t:`падают в ${F(K_.xt+K_.v1*K_.tf)} и ${F(K_.xt+K_.v2*K_.tf)} м,  ЦМ в ${F(2*K_.xt)} м`,c:'ink'}],
        plots:[{title:'x осколков и центра масс, м; пунктир — vₓ·t',xl:'t, с',x0:0,x1:T,
          series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:S(3),kind:'live',color:css('--ink-3')},{f:t=>K_.vx*t,kind:'theory'}]}] }; }
    const U_=this.hit_(p), M=p.mb+p.Mb, E1=p.mb*p.vb*p.vb/2, E2=M*U_.V*U_.V/2;
    return { lines:[{t:`удар: mv = (m + M)V  ⇒  V = ${F(U_.V)} м/с`,c:'live'},
      {t:`подъём h = V²/2g = ${F(U_.h)} м`,c:'theory'},
      {t:`в тепло ушло ${F(E1-E2)} Дж из ${F(E1)} (${F(100*(1-E2/E1))} %)`,c:'ink'}],
      plots:[{title:'высота бруска h(t), м; пунктир — V²/2g',xl:'t, с',x0:0,x1:Math.max(s.t,U_.tI+Math.PI*Math.sqrt(p.Lp/p.g)),y0:0,
        series:[{pts:S(1),kind:'live'},{f:()=>U_.h,kind:'theory'}]}] };
  },
  boat(p,t){ const sp=Math.min(p.u*t,p.Lb), X=-p.mh*sp/(p.mh+p.M); return {sp,X,xh:X+sp,v:t<p.Lb/p.u?-p.mh*p.u/(p.mh+p.M):0}; },
  readouts(s,p){ const out=[['t',s.t,'с']];
    if(p.mode==='boat'){ const L_=this.boat(p,s.t), cm=(p.M*(L_.X+p.Lb/2)+p.mh*L_.xh)/(p.M+p.mh);
      out.push(['смещение лодки',L_.X,'м'],['смещение человека относительно земли',L_.xh,'м'],['скорость лодки',L_.v,'м/с'],['центр масс системы x',cm,'м']); }
    else if(p.mode==='shell'){ const K_=this.projectile(p), t=s.t, oc=[this.fragment(p,0,t),this.fragment(p,1,t)], cmx=p.fr*oc[0].x+(1-p.fr)*oc[1].x, cmy=p.fr*oc[0].y+(1-p.fr)*oc[1].y;
      out.push(['центр масс x',cmx,'м'],['центр масс y',cmy,'м'],['осколок 1: x',oc[0].x,'м'],['осколок 2: x',oc[1].x,'м'],['высота разрыва',t>=K_.tt?K_.H:NaN,'м']); }
    else { const U_=this.hit_(p), M=p.mb+p.Mb, v=s.hit_?Math.abs(s.w)*p.Lp:0, h=p.Lp*(1-Math.cos(s.th));
      out.push(['угол нити',s.th*180/Math.PI,'°'],['высота подъёма бруска',h,'м'],['скорость бруска',v,'м/с'],
        ['энергия пули до удара',p.mb*p.vb*p.vb/2,'Дж'],['механическая энергия после удара',s.hit_?M*v*v/2+M*p.g*h:NaN,'Дж']); }
    return out; },
  fragment(p,i,t){ const K_=this.projectile(p);
    if(t<=K_.tt) return {x:K_.vx*t,y:K_.vy*t-p.g*t*t/2};
    const τ=Math.min(t-K_.tt,K_.tf), v=i?K_.v2:K_.v1; return {x:K_.xt+v*τ,y:Math.max(0,K_.H-p.g*τ*τ/2)}; },
  graphs:[{label:'Центр масс по горизонтали',unit:'м',series:['x ЦМ'],get(s,p){ const r=SIMS.cmass.readouts(s,p).find(q=>/центр масс/.test(q[0])); return [r?r[1]:null,null]; }}],
  presets:[
    {name:'Человек проходит по лодке: лодка отъезжает',values:{mode:'boat',M:150,Lb:4,mh:60,u:1,g:9.8,stopEnd:true,tStop:0}},
    {name:'Лёгкая лодка: отъезжает почти на всю длину',values:{mode:'boat',M:20,Lb:4,mh:80,u:1,g:9.8,stopEnd:true,tStop:0}},
    {name:'Разрыв в верхней точке: половина падает отвесно',values:{mode:'shell',v0:50,th:60,fr:0.5,k1:0,g:9.8,stopEnd:true,tStop:0}},
    {name:'Осколок летит назад по той же траектории',values:{mode:'shell',v0:50,th:60,fr:0.5,k1:-1,g:9.8,stopEnd:true,tStop:0}},
    {name:'Баллистический маятник: пуля в брусок',values:{mode:'pend',mb:0.01,vb:400,Mb:2,Lp:1,g:9.8,stopEnd:true,tStop:0}}
  ],
  fit(p,vp){ const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320; let x0,x1,y0,y1;
    if(p.mode==='boat'){ x0=-p.Lb*0.6; x1=p.Lb*1.6; y0=-p.Lb*0.3; y1=p.Lb*0.5; }
    else if(p.mode==='shell'){ const K_=this.projectile(p), xs=[0,K_.xt+K_.v1*K_.tf,K_.xt+K_.v2*K_.tf,2*K_.xt]; x0=Math.min(...xs); x1=Math.max(...xs); y0=0; y1=K_.H*1.2; const d=(x1-x0)*0.08; x0-=d; x1+=d; }
    else { x0=-p.Lp*1.3; x1=p.Lp*1.3; y0=-p.Lp*1.25; y1=p.Lp*0.3; }
    const scale=clamp(Math.min((W-60)/((x1-x0)*PX_PER_M),(H-60)/((y1-y0)*PX_PER_M)),0.0005,40); return {x:(x0+x1)/2,y:(y0+y1)/2,scale}; },
  anchors(s,p){ return [{x:0,y:0}]; },
  draw(ctx,s,v,p){
    const ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'), pk=1/ppm();
    const cm2=(x,y)=>{ ctx.fillStyle=meas; ctx.beginPath(); ctx.moveTo(x,y+6*pk); ctx.lineTo(x-6*pk,y-5*pk); ctx.lineTo(x+6*pk,y-5*pk); ctx.closePath(); ctx.fill(); };
    if(p.mode==='boat'){ const L_=this.boat(p,s.t), L=p.Lb, h=L*0.12, cm=(p.M*(L_.X+L/2)+p.mh*L_.xh)/(p.M+p.mh);
      // вода — по обе стороны лодки, но не сквозь корпус
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); { const a0=L_.X+L*0.05, a1=L_.X+L*0.95; let pen=false;
        for(let x=-L;x<=2*L;x+=L/60){ const y=0.012*L*Math.sin(x*12/L+s.t*2); if(x>a0&&x<a1){ pen=false; continue; } pen?ctx.lineTo(x,y):ctx.moveTo(x,y); pen=true; } } ctx.stroke();
      ctx.fillStyle=ink2; ctx.beginPath(); ctx.moveTo(L_.X-L*0.03,h); ctx.lineTo(L_.X+L*1.03,h); ctx.lineTo(L_.X+L*0.92,-h*0.4); ctx.lineTo(L_.X+L*0.08,-h*0.4); ctx.closePath(); ctx.fill();
      const hx=L_.xh, ph=L*0.22; ctx.strokeStyle=acc; ctx.lineWidth=v.lw(3); ctx.beginPath(); ctx.moveTo(hx,h); ctx.lineTo(hx,h+ph); ctx.stroke();
      ctx.fillStyle=acc; ctx.beginPath(); ctx.arc(hx,h+ph+0.05*L,0.05*L,0,7); ctx.fill();
      ctx.strokeStyle=meas; ctx.setLineDash([v.lw(3),v.lw(4)]); ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(cm,-0.3*L); ctx.lineTo(cm,0.5*L); ctx.stroke(); ctx.setLineDash([]);
      cm2(cm,h*0.4); v.label(ctx,'центр масс стоит',cm,0.45*L,6,-4,meas);
      ctx.strokeStyle=ink3; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.beginPath(); ctx.moveTo(0,-0.2*L); ctx.lineTo(0,h); ctx.stroke(); ctx.setLineDash([]);
      if(Math.abs(L_.X)>1e-6){ v.arrow(ctx,0,-0.2*L,L_.X,-0.2*L,ink2); v.label(ctx,`лодка ${L_.X.toFixed(2)} м`,L_.X/2,-0.2*L,0,14,ink2); } }
    else if(p.mode==='shell'){ const K_=this.projectile(p);
      ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.moveTo(-1e5,0); ctx.lineTo(1e5,0); ctx.stroke();
      ctx.strokeStyle=meas; ctx.globalAlpha=.55; ctx.setLineDash([v.lw(4),v.lw(4)]); ctx.lineWidth=v.lw(1.2); ctx.beginPath();
      for(let k=0;k<=80;k++){ const τ=2*K_.tt*k/80; const x=K_.vx*τ, y=K_.vy*τ-p.g*τ*τ/2; k?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1;
      const cols=[acc,sec];
      for(let i=0;i<2;i++){ ctx.strokeStyle=cols[i]; ctx.lineWidth=v.lw(2); ctx.beginPath(); const n=60;
        for(let k=0;k<=n;k++){ const τ=Math.min(s.t,K_.T)*k/n, q=this.fragment(p,i,τ); k?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y); } ctx.stroke();
        const q=this.fragment(p,i,Math.min(s.t,K_.T)); ctx.fillStyle=cols[i]; ctx.beginPath(); ctx.arc(q.x,q.y,v.lw(5),0,7); ctx.fill();
        if(s.t>=K_.tt) v.label(ctx,`осколок ${i+1}`,q.x,q.y,8,-12,cols[i]); }
      if(s.t>=K_.tt){ ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.5); for(let k=0;k<8;k++){ const a=k*Math.PI/4; ctx.beginPath(); ctx.moveTo(K_.xt+5*pk*Math.cos(a),K_.H+5*pk*Math.sin(a)); ctx.lineTo(K_.xt+12*pk*Math.cos(a),K_.H+12*pk*Math.sin(a)); ctx.stroke(); }
        const a=this.fragment(p,0,Math.min(s.t,K_.T)), b=this.fragment(p,1,Math.min(s.t,K_.T)); cm2(p.fr*a.x+(1-p.fr)*b.x,p.fr*a.y+(1-p.fr)*b.y);
        v.label(ctx,'центр масс идёт по прежней параболе',K_.xt,K_.H,10,-26,meas); } }
    else { const L=p.Lp, U_=this.hit_(p), bx=L*Math.sin(s.th), by=-L*Math.cos(s.th), r=0.09*L;
      ctx.fillStyle=ink2; ctx.fillRect(-0.4*L,0,0.8*L,0.05*L);
      ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.3); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(bx,by); ctx.stroke();
      ctx.save(); ctx.translate(bx,by); ctx.rotate(s.th); ctx.fillStyle=acc; ctx.fillRect(-r,-r,2*r,1.6*r); ctx.restore();
      if(!s.hit_){ const xb=-L*1.2+(L*1.2-r)*Math.min(1,s.t/U_.tI); ctx.fillStyle=dang; ctx.fillRect(xb-0.04*L,by-0.01*L,0.08*L,0.02*L); v.label(ctx,`пуля ${p.vb} м/с`,xb,by,0,-12,dang); }
      ctx.strokeStyle=ink3; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(-0.6*L,-L); ctx.lineTo(0.9*L,-L); ctx.stroke();
      if(s.th>1e-4){ ctx.beginPath(); ctx.moveTo(bx-0.3*L,by); ctx.lineTo(bx+0.3*L,by); ctx.stroke(); } ctx.setLineDash([]);
      if(s.th>1e-4) v.label(ctx,`h = ${(L*(1-Math.cos(s.th))).toFixed(3)} м`,bx,by,24,-6,meas); }
  }
},

/* ================== ВРАЩЕНИЕ: БЛОК С МАССОЙ, МАХОВИК, МАЯТНИК МАКСВЕЛЛА ==================
   У блока, по которому идёт нить, есть масса — значит, есть и момент инерции
   I = k·m₀R² (диск k = ½, обруч k = 1). Нить не проскальзывает, поэтому
   угловое ускорение ε = a/R, и натяжения по обе стороны блока разные: их
   разность раскручивает блок, (T₁ − T₂)R = Iε. Все три опыта — равноускоренные:
     блок и два груза   a = (m₁ − m₂)g / (m₁ + m₂ + k·m₀);
     груз на маховике   a = m g / (m + k·m₀);
     маятник Максвелла  a = g / (1 + k·R²/r²), r — радиус оси с нитью. */
rotor:{
  title:'Блок с массой, маховик и маятник Максвелла',
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'atwood',options:[{v:'atwood',t:'блок с массой и два груза'},{v:'unwind',t:'груз на нити, намотанной на маховик'},{v:'maxwell',t:'маятник Максвелла'}]},
    {type:'group',label:'Блок (маховик, диск)'},
    {key:'shape',label:'Форма',type:'select',default:'disk',options:[{v:'disk',t:'сплошной диск (k = ½)'},{v:'ring',t:'тонкий обод (k = 1)'}]},
    {key:'m0',label:'Масса блока m₀',unit:'кг',min:0,max:100,step:0.1,default:2},
    {key:'R', label:'Радиус блока R',unit:'м',min:0.02,max:2,step:0.01,default:0.2},
    {key:'r', label:'Радиус оси, на которую намотана нить r',unit:'м',min:0.005,max:2,step:0.005,default:0.2,showIf:p=>p.mode==='maxwell'},
    {type:'group',label:'Грузы',showIf:p=>p.mode!=='maxwell'},
    {key:'m1',label:'Масса груза m₁',unit:'кг',min:0.01,max:100,step:0.01,default:3,showIf:p=>p.mode!=='maxwell'},
    {key:'m2',label:'Масса груза m₂',unit:'кг',min:0.01,max:100,step:0.01,default:1,showIf:p=>p.mode==='atwood'},
    {type:'group',label:'Общее'},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:1,max:30,step:0.1,default:9.8},
    {key:'h', label:'Путь до остановки таймера',unit:'м',min:0.1,max:20,step:0.05,default:2},
    {key:'stopH',label:'Остановить, когда груз пройдёт этот путь',type:'check',default:true},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  k(p){ return p.shape==='ring'?1:0.5; },
  /* ускорение «главного» тела (вниз) и натяжения */
  dyn(p){ const k=this.k(p), g=p.g;
    if(p.mode==='atwood'){ const a=(p.m1-p.m2)*g/(p.m1+p.m2+k*p.m0); return {a,T1:p.m1*(g-a),T2:p.m2*(g+a),rad:p.R}; }
    if(p.mode==='unwind'){ const a=p.m1*g/(p.m1+k*p.m0); return {a,T1:p.m1*(g-a),T2:NaN,rad:p.R}; }
    const a=g/(1+k*p.R*p.R/(p.r*p.r)); return {a,T1:p.m0*(g-a),T2:NaN,rad:p.r}; },
  init(p){ return {t:0,event:null,__stop:null}; },
  path_(p,t){ const d=this.dyn(p); return {s:d.a*t*t/2, v:d.a*t, φ:d.a*t*t/2/d.rad, ω:d.a*t/d.rad}; },
  step(s,dt,p){ if(s.event) return; let t=s.t+dt; if(p.tStop>0) t=Math.min(t,p.tStop);
    const d=this.dyn(p);
    if(p.stopH&&Math.abs(d.a)>1e-12){ const th=Math.sqrt(2*p.h/Math.abs(d.a)); if(t>=th&&s.t<th){ s.t=th; const P_=this.path_(p,th);
      s.event={type:'h',t:th}; s.__stop=`Груз прошёл ${p.h} м: t = ${th.toFixed(3)} с, v = ${Math.abs(P_.v).toFixed(3)} м/с`; return; } }
    s.t=t; { const e=this.split(p,t); NB.rec(s,[t,e.tr,e.rot,e.dU,this.path_(p,t).v],0.02,300); }
    if(p.tStop>0&&t>=p.tStop){ s.event={type:'time',t}; s.__stop=`Остановка по времени: t = ${t.toFixed(2)} с`; } },
  /* энергия, потерянная грузами, делится на поступательную и вращательную */
  split(p,t){ const P_=this.path_(p,t), v=P_.v, k=this.k(p), sd=Math.abs(P_.s);
    if(p.mode==='atwood') return {tr:(p.m1+p.m2)*v*v/2, rot:k*p.m0*v*v/2, dU:(p.m1-p.m2)*p.g*P_.s};
    if(p.mode==='unwind') return {tr:p.m1*v*v/2, rot:k*p.m0*v*v/2, dU:p.m1*p.g*sd};
    return {tr:p.m0*v*v/2, rot:k*p.m0*p.R*p.R*P_.ω*P_.ω/2, dU:p.m0*p.g*sd}; },
  /* Поле тетради: ускорение меньше, чем без блока — часть энергии уходит во
     вращение. Поступательная + вращательная = потеря потенциальной. */
  margin(s,p){
    const F=NB.fmt, d=this.dyn(p), k=this.k(p), e=this.split(p,s.t), S=j=>NB.col(s,j);
    const T=Math.max(s.t,p.stopH&&Math.abs(d.a)>1e-12?Math.sqrt(2*p.h/Math.abs(d.a)):3);
    const fm=p.mode==='atwood'?`a = (m₁ − m₂)g/(m₁ + m₂ + k·m₀) = ${F(d.a)} м/с²`
      :p.mode==='unwind'?`a = m₁g/(m₁ + k·m₀) = ${F(d.a)} м/с²`:`a = g/(1 + kR²/r²) = ${F(d.a)} м/с²`;
    return { lines:[{t:fm,c:'live'},{t:`I = k·m₀R², k = ${F(k)};  вращение забрало ${F(e.tr+e.rot>0?100*e.rot/(e.tr+e.rot):0)} %`,c:'ink'},
      {t:`Eпост + Eвращ = ${F(e.tr)} + ${F(e.rot)} = ${F(e.tr+e.rot)} Дж = ΔU`,c:'theory'}],
      plots:[{title:'энергии, Дж: поступательная, вращения; пунктир — потеря U',xl:'t, с',x0:0,x1:T,y0:0,
        series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:S(3),kind:'theory'}]},
        {title:'скорость груза v(t), м/с; пунктир — без блока',xl:'t, с',x0:0,x1:T,
        series:[{pts:S(4),kind:'live'},{f:t=>(p.mode==='atwood'?(p.m1-p.m2)/(p.m1+p.m2):1)*p.g*t,kind:'theory'}]} ]};
  },
  readouts(s,p){ const P_=this.path_(p,s.t);
    return [['t',s.t,'с'],['путь груза',Math.abs(P_.s),'м'],['скорость груза',Math.abs(P_.v),'м/с'],['угловая скорость блока',Math.abs(P_.ω),'рад/с'],['обороты блока',Math.abs(P_.φ)/(2*Math.PI),'']]; },
  graphs:[{label:'Скорость груза',unit:'м/с',series:['v'],get(s,p){ return [Math.abs(SIMS.rotor.path_(p,s.t).v),null]; }}],
  presets:[
    {name:'Блок-диск и грузы 3 и 1 кг',values:{mode:'atwood',shape:'disk',m0:2,R:0.2,m1:3,m2:1,g:9.8,h:2,stopH:true,tStop:0}},
    {name:'Лёгкий блок: обычная машина Атвуда',values:{mode:'atwood',shape:'disk',m0:0,R:0.2,m1:3,m2:1,g:9.8,h:2,stopH:true,tStop:0}},
    {name:'Тяжёлый обод: грузы еле ползут',values:{mode:'atwood',shape:'ring',m0:20,R:0.2,m1:3,m2:1,g:9.8,h:2,stopH:true,tStop:0}},
    {name:'Груз раскручивает маховик',values:{mode:'unwind',shape:'disk',m0:8,R:0.3,m1:1,g:9.8,h:2,stopH:true,tStop:0}},
    {name:'Маятник Максвелла: нить на тонкой оси',values:{mode:'maxwell',shape:'disk',m0:0.5,R:0.1,r:0.01,g:9.8,h:1,stopH:true,tStop:0}},
    {name:'Цилиндр на собственной нити: a = 2g/3',values:{mode:'maxwell',shape:'disk',m0:0.5,R:0.1,r:0.1,g:9.8,h:1,stopH:true,tStop:0}}
  ],
  fit(p,vp){ const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320, R=p.R, h=p.h;
    const top=R*2, bot=p.mode==='atwood'?-(2*h+4*R):-(h+3*R), sx=Math.max(R*5,h*0.9), sy=top-bot;
    const scale=clamp(Math.min((W-60)/(sx*PX_PER_M),(H-60)/(sy*PX_PER_M)),0.002,80);
    return {x:0,y:(top+bot)/2,scale}; },
  anchors(s,p){ return [{x:0,y:0}]; },
  draw(ctx,s,v,p){
    const R=p.R, d=this.dyn(p), P_=this.path_(p,s.t), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), pk=1/ppm();
    const wheel=(x,y,rr,φ,rays)=>{ ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(x,y,rr,0,7); ctx.stroke();
      ctx.fillStyle=v.c('--panel-2'); ctx.globalAlpha=.6; ctx.fill(); ctx.globalAlpha=1;
      ctx.lineWidth=v.lw(1.2); for(let k=0;k<rays;k++){ const a=φ+k*2*Math.PI/rays; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+rr*Math.cos(a),y+rr*Math.sin(a)); ctx.stroke(); }
      ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(x+rr*0.8*Math.cos(φ),y+rr*0.8*Math.sin(φ),v.lw(3),0,7); ctx.fill(); };
    const load=(x,y,m,c,txt)=>{ const w=Math.max(R*0.9,0.12)*Math.cbrt(Math.max(m,0.05)/2); ctx.fillStyle=c; ctx.fillRect(x-w/2,y-w,w,w); v.label(ctx,txt,x,y-w/2,w*ppm()/2+8,0,c); return w; };
    ctx.fillStyle=ink2; ctx.fillRect(-R*2.5,R*1.6,R*5,R*0.25);
    if(p.mode==='atwood'){ const s1=P_.s, y0=-p.h-3*R;
      ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.5); ctx.beginPath(); ctx.moveTo(0,R*1.6); ctx.lineTo(0,0); ctx.stroke();
      wheel(0,0,R,-P_.φ,6);
      const y1=y0-s1, y2=y0+s1;
      ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.3); ctx.beginPath(); ctx.moveTo(-R,0); ctx.lineTo(-R,y1); ctx.moveTo(R,0); ctx.lineTo(R,y2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI); ctx.stroke();
      load(-R,y1,p.m1,acc,`m₁ = ${p.m1} кг`); load(R,y2,p.m2,sec,`m₂ = ${p.m2} кг`); }
    else if(p.mode==='unwind'){ const y0=-R*1.5;
      ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(1.5); ctx.beginPath(); ctx.moveTo(0,R*1.6); ctx.lineTo(0,0); ctx.stroke();
      wheel(0,0,R,-P_.φ,8); const y1=y0-P_.s;
      ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.3); ctx.beginPath(); ctx.moveTo(R,0); ctx.lineTo(R,y1); ctx.stroke();
      load(R,y1,p.m1,acc,`m = ${p.m1} кг`); }
    else { const yc=-R*1.2-P_.s;
      ctx.strokeStyle=v.c('--ink'); ctx.lineWidth=v.lw(1.3); ctx.beginPath(); ctx.moveTo(-p.r,R*1.6); ctx.lineTo(-p.r,yc); ctx.stroke();
      wheel(0,yc,R,P_.φ,6); ctx.strokeStyle=ink3; ctx.beginPath(); ctx.arc(0,yc,p.r,0,7); ctx.stroke(); }
    // путь
    ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.2); ctx.setLineDash([v.lw(3),v.lw(4)]);
    const xm=-R*2.2, ya=p.mode==='maxwell'?-R*1.2:p.mode==='unwind'?-R*1.5:-p.h-3*R;
    ctx.beginPath(); ctx.moveTo(xm,ya); ctx.lineTo(xm,ya-p.h); ctx.stroke(); ctx.setLineDash([]);
    v.label(ctx,`h = ${p.h} м`,xm,ya-p.h/2,-10,0,meas);
    v.label(ctx,`ω = ${Math.abs(P_.ω).toFixed(2)} рад/с`,0,R*1.9,0,-14,ink3);
  }
},

/* ================== ЗАКОН СОХРАНЕНИЯ ЭНЕРГИИ ================= */
econs:{
  title:'Сохранение энергии: три опыта',
  params:[
    {key:'exp',label:'Опыт',type:'select',default:'spring',
     options:[{v:'spring',t:'Пружина: полная мех. энергия постоянна'},
              {v:'collide',t:'Соударение двух тел'},
              {v:'orbit',t:'Гравитация: энергия на орбите'}]},

    {type:'group',label:'Пружина'},
    {key:'m', label:'Масса m',unit:'кг',min:0.1,max:20,step:0.1,default:1},
    {key:'k', label:'Жёсткость k',unit:'Н/м',min:1,max:400,step:1,default:40},
    {key:'x0',label:'Начальное отклонение x₀',unit:'м',min:-4,max:4,step:0.1,default:2},

    {type:'group',label:'Соударение'},
    {key:'m1',label:'Масса m₁',unit:'кг',min:0.1,max:50,step:0.1,default:2},
    {key:'u1',label:'Скорость m₁',unit:'м/с',min:-20,max:20,step:0.5,default:5},
    {key:'m2',label:'Масса m₂',unit:'кг',min:0.1,max:50,step:0.1,default:3},
    {key:'u2',label:'Скорость m₂',unit:'м/с',min:-20,max:20,step:0.5,default:0},
    {key:'e', label:'Коэффициент восстановления e (1 — упругий, 0 — слипаются)',min:0,max:1,step:0.05,default:1},

    {type:'group',label:'Гравитация'},
    {key:'M',  label:'Масса центра M',unit:'×10²⁴ кг',min:0.1,max:2000,step:0.1,default:5.97},
    {key:'r0', label:'Расстояние r₀',unit:'×10³ км',min:6.5,max:400,step:1,default:42},
    {key:'v0', label:'Скорость v₀',unit:'км/с',min:0.1,max:15,step:0.05,default:3.07},

    {type:'group',label:'Остановка таймера'},
    {key:'stopHit',label:'При ударе (соударение)',type:'check',default:true},
    {key:'tStop',label:'В момент t (0 — выкл)',unit:'с',min:0,max:600,step:0.1,default:0}
  ],
  G:6.674e-11,

  /* энергии для диаграммы (единый интерфейс) */
  energies(s,p){
    if(p.exp==='spring'){
      const Ek=0.5*p.m*s.v*s.v, Eel=0.5*p.k*s.x*s.x;
      return {Ek,Ep:0,Eel,Eth:0,tot:Ek+Eel};
    }
    if(p.exp==='collide'){
      const Ek=0.5*p.m1*s.v1*s.v1+0.5*p.m2*s.v2*s.v2;
      return {Ek,Ep:0,Eel:0,Eth:s.heat,tot:Ek+s.heat};
    }
    const S=this.si(p), r=Math.hypot(s.x,s.y), v=Math.hypot(s.vx,s.vy);
    const Ek=0.5*v*v, Ep=-S.mu/r;                     // на единицу массы
    return {Ek:Ek/1e6,Ep:Ep/1e6,Eel:0,Eth:0,tot:(Ek+Ep)/1e6};
  },
  si(p){ return {mu:this.G*p.M*1e24, r0:p.r0*1e6, v0:p.v0*1e3}; },

  init(p){
    if(p.exp==='spring') return {t:0,x:p.x0,v:0,event:null,__stop:null};
    if(p.exp==='collide') return {t:0,x1:-6,x2:2,v1:p.u1,v2:p.u2,heat:0,hit:false,event:null,__stop:null};
    const S=this.si(p);
    return {t:0,x:S.r0,y:0,vx:0,vy:S.v0,trail:[[S.r0,0]],event:null,__stop:null};
  },
  step(s,dt,p){
    if(s.event) return;
    const t=s.t+dt;
    if(p.tStop>0&&t>=p.tStop&&!(s.done&&s.done.time)){ s.t=p.tStop; s.event={t:p.tStop,type:'time'};
      s.__stop=`Остановка по времени: t = ${p.tStop.toFixed(2)} с`; return; }
    s.t=t;

    if(p.exp==='spring'){
      const a1=-p.k*s.x/p.m; s.x+=s.v*dt+0.5*a1*dt*dt;
      const a2=-p.k*s.x/p.m; s.v+=0.5*(a1+a2)*dt;
    }
    else if(p.exp==='collide'){
      const h1=0.2+0.06*Math.cbrt(p.m1), h2=0.2+0.06*Math.cbrt(p.m2);
      s.x1+=s.v1*dt; s.x2+=s.v2*dt;
      if(!s.hit && s.x2-s.x1<=h1+h2 && s.v1>s.v2){
        const eB=0.5*p.m1*s.v1*s.v1+0.5*p.m2*s.v2*s.v2;
        const u1=((p.m1-p.e*p.m2)*s.v1+(1+p.e)*p.m2*s.v2)/(p.m1+p.m2);
        const u2=((p.m2-p.e*p.m1)*s.v2+(1+p.e)*p.m1*s.v1)/(p.m1+p.m2);
        s.v1=u1; s.v2=u2; s.hit=true;
        s.heat=eB-(0.5*p.m1*u1*u1+0.5*p.m2*u2*u2);
        const ov=(h1+h2)-(s.x2-s.x1), sm=p.m1+p.m2; s.x1-=ov*p.m2/sm; s.x2+=ov*p.m1/sm;   // ∝ 1/m: центр масс не дёргается
        if(p.stopHit&&!(s.done&&s.done.hit)){ s.event={t:s.t,type:'hit'};
          const p0=p.m1*p.u1+p.m2*p.u2;
          s.__stop=`Удар: импульс ${p0.toFixed(1)} кг·м/с сохранился, в тепло ушло ${s.heat.toFixed(1)} Дж`; }
      }
      if(Math.abs(s.x1)>12||Math.abs(s.x2)>12){ if(!(s.done&&s.done.away)){ s.event={t:s.t,type:'away'};
        s.__stop=`Тела разошлись.`; } }
    }
    else {
      const S=this.si(p), sub=60, h=dt*3600/sub;
      const Rc=6.37e6;                                  // радиус центрального тела
      for(let i=0;i<sub;i++){
        const acc=(x,y)=>{const r=Math.hypot(x,y),k=-S.mu/(r*r*r);return [k*x,k*y];};
        let [ax,ay]=acc(s.x,s.y);
        s.vx+=ax*h/2; s.vy+=ay*h/2; s.x+=s.vx*h; s.y+=s.vy*h;
        let [ax2,ay2]=acc(s.x,s.y); s.vx+=ax2*h/2; s.vy+=ay2*h/2;
        if(Math.hypot(s.x,s.y)<=Rc){                    // упал на поверхность
          const r=Math.hypot(s.x,s.y)||1;
          s.x*=Rc/r; s.y*=Rc/r; s.vx=0; s.vy=0;
          if(!(s.done&&s.done.crash)){ s.event={t:s.t,type:'crash'};
            s.__stop=`Спутник упал на поверхность центрального тела: t = ${s.t.toFixed(2)} ч`; }
          break;
        }
      }
      if(s.trail){ s.trail.push([s.x,s.y]); if(s.trail.length>4000) s.trail.shift(); }
    }
    { const E=this.energies(s,p), q=p.exp==='collide'?[p.m1*s.v1,p.m2*s.v2]:p.exp==='spring'?[s.x,0]:[Math.hypot(s.x,s.y)/1e6,0];
      NB.rec(s,[s.t,E.Ek,E.Ep+E.Eel,E.Eth,q[0],q[1]],p.exp==='orbit'?0.1:0.03,300); }
  },
  /* Поле тетради: что сохраняется в каждом опыте. Пружина — яма U(x);
     удар — импульсы тел и их сумма (ступенька у каждого, сумма ровная);
     орбита — Eкин и Eпот на килограмм, сумма отрицательна и постоянна. */
  margin(s,p){
    const F=NB.fmt, E=this.energies(s,p), T=Math.max(s.t,p.tStop>0?p.tStop:(p.exp==='orbit'?24:3)), S=j=>NB.col(s,j);
    let lines, P1;
    if(p.exp==='spring'){ const A=Math.abs(p.x0), E0=p.k*p.x0*p.x0/2;
      lines=[{t:`mv²/2 + kx²/2 = ${F(E.Ek)} + ${F(E.Eel)} = ${F(E.tot)} Дж`,c:'live'},{t:`kx₀²/2 = ${F(E0)} Дж — столько и всегда`,c:'theory'}];
      P1={title:'U(x) = kx²/2 и уровень E: яма',xl:'x, м',x0:-1.4*A-0.1,x1:1.4*A+0.1,y0:0,y1:E0*1.6+1e-9,dot:[s.x,E.Eel],series:[{f:x=>p.k*x*x/2,kind:'live'},{f:()=>E0,kind:'theory'}]}; }
    else if(p.exp==='collide'){ const P0=p.m1*p.u1+p.m2*p.u2, M=p.m1+p.m2;
      const u1=((p.m1-p.e*p.m2)*p.u1+(1+p.e)*p.m2*p.u2)/M, u2=((p.m2-p.e*p.m1)*p.u2+(1+p.e)*p.m1*p.u1)/M;
      lines=[{t:`m₁v₁ + m₂v₂ = ${F(p.m1*s.v1)} + ${F(p.m2*s.v2)} = ${F(p.m1*s.v1+p.m2*s.v2)} кг·м/с`,c:'live'},
        {t:`после удара: v₁ = ${F(u1)}, v₂ = ${F(u2)} м/с (e = ${F(p.e)})`,c:'theory'},
        {t:`в тепло (1 − e²)·μΔv²/2 = ${F((1-p.e*p.e)*(p.m1*p.m2/M)*(p.u1-p.u2)**2/2)} Дж`,c:'theory'}];
      P1={title:'импульсы тел и сумма, кг·м/с: сумма не меняется',xl:'t, с',x0:0,x1:T,
          series:[{pts:S(4),kind:'live'},{pts:S(5),kind:'live',color:css('--second')},{f:()=>P0,kind:'theory'}]}; }
    else { const o=E, Sg=this.si(p), r=Math.hypot(s.x,s.y);
      lines=[{t:`v²/2 − GM/r = ${F(o.Ek)} ${o.Ep<0?'−':'+'} ${F(Math.abs(o.Ep))} = ${F(o.tot)} МДж/кг`,c:'live'},
        {t:o.tot<0?'E < 0 — спутник связан с планетой':'E ≥ 0 — спутник улетит',c:'theory'}];
      P1={title:'расстояние r(t), 10³ км',xl:'t, ч',x0:0,x1:T,y0:0,series:[{pts:S(4),kind:'live'}]}; }
    return { lines, plots:[P1,
      {title:'энергии во времени: Eкин, U, тепло; пунктир — сумма',xl:p.exp==='orbit'?'t, ч':'t, с',x0:0,x1:T,
       series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:S(3),kind:'live',color:css('--ink-3')},
               {pts:(s.tr||[]).map(r=>[r[0],r[1]+r[2]+r[3]]),kind:'theory'}]} ]};
  },
  anchors(s,p){
    if(p.exp==='spring') return [{x:s.x,y:0},{x:0,y:0}];
    if(p.exp==='collide') return [{x:s.x1,y:0},{x:s.x2,y:0}];
    return [{x:0,y:0},{x:s.x/1e6,y:s.y/1e6}];
  },
  readouts(s,p){
    const E=this.energies(s,p);
    if(p.exp==='spring')
      return [['t',s.t,'с'],['отклонение x',s.x,'м'],['скорость v',s.v,'м/с'],
              ['E кинетическая',E.Ek,'Дж'],['E упругая',E.Eel,'Дж'],['ПОЛНАЯ E',E.tot,'Дж']];
    if(p.exp==='collide')
      return [['t',s.t,'с'],['v₁',s.v1,'м/с'],['v₂',s.v2,'м/с'],
              ['импульс Σp',p.m1*s.v1+p.m2*s.v2,'кг·м/с'],['было Σp',p.m1*p.u1+p.m2*p.u2,'кг·м/с'],
              ['E кинетическая',E.Ek,'Дж'],['ушло в тепло',E.Eth,'Дж'],['ПОЛНАЯ E',E.tot,'Дж']];
    const r=Math.hypot(s.x,s.y)/1e6, v=Math.hypot(s.vx,s.vy)/1e3;
    return [['t',s.t,'ч'],['расстояние r',r,'×10³ км'],['скорость v',v,'км/с'],
            ['E кин (уд.)',E.Ek,'МДж/кг'],['E пот (уд.)',E.Ep,'МДж/кг'],['ПОЛНАЯ E',E.tot,'МДж/кг']];
  },
  graphs:[
    {label:'Энергии во времени',unit:'Дж',series:['кинетическая','потенц./упр./тепло'],
     get(s,p){ const E=SIMS.econs.energies(s,p);
       return [E.Ek, p.exp==='spring'?E.Eel:(p.exp==='collide'?E.Eth:E.Ep)]; }},
    {label:'Полная энергия (проверка сохранения)',unit:'Дж',series:['E полная'],
     get(s,p){ return [SIMS.econs.energies(s,p).tot,null]; }}
  ],
  presets:[
    {name:'Пружина: колебания, E = ½kx² постоянна',values:{exp:'spring',m:1,k:40,x0:2,tStop:0}},
    {name:'Упругий удар (e=1): равные массы обмениваются',values:{exp:'collide',m1:2,u1:5,m2:2,u2:0,e:1,stopHit:true,tStop:0}},
    {name:'Неупругий удар (e=0): тела слипаются',values:{exp:'collide',m1:2,u1:5,m2:3,u2:0,e:0,stopHit:true,tStop:0}},
    {name:'Встречный удар',values:{exp:'collide',m1:3,u1:4,m2:1,u2:-6,e:0.5,stopHit:true,tStop:0}},
    {name:'Орбита: E < 0 (связанное состояние)',values:{exp:'orbit',M:5.97,r0:42,v0:3.07,tStop:0}},
    {name:'Орбита эллиптическая: скорость меньше круговой',values:{exp:'orbit',M:5.97,r0:42,v0:2.4,tStop:0}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    if(p.exp==='spring'){ const sp=Math.max(Math.abs(p.x0)*3,4);
      return {x:0,y:0,scale:clamp(Math.min((W-60)/(sp*PX_PER_M),(H-60)/(sp*H/W*PX_PER_M)),0.002,30)}; }
    if(p.exp==='collide'){ const sp=18;
      return {x:0,y:0,scale:clamp((W-60)/(sp*PX_PER_M),0.002,30)}; }
    const S=this.si(p), span=S.r0*2.6/1e6;
    return {x:0,y:0,scale:clamp(Math.min((W-60)/(span*PX_PER_M),(H-60)/(span*PX_PER_M)),0.002,30)};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger');
    if(p.exp==='spring'){
      const wall=-Math.max(Math.abs(p.x0)*2,2.5), sz=0.3+0.06*Math.cbrt(p.m);
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(wall,-1.2); ctx.lineTo(wall,1.4); ctx.moveTo(wall,0); ctx.lineTo(5,0); ctx.stroke();
      const coils=14, x2=s.x-sz;
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.8); ctx.beginPath(); ctx.moveTo(wall,0.5);
      for(let i=0;i<=coils;i++) ctx.lineTo(wall+(x2-wall)*i/coils, 0.5+(i%2?0.24:-0.24));
      ctx.lineTo(x2,0.5); ctx.stroke();
      ctx.strokeStyle=v.c('--line'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
      ctx.beginPath(); ctx.moveTo(0,-0.8); ctx.lineTo(0,1.3); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,'равновесие',0,1.3,-30,-2,v.c('--ink-3'));
      ctx.fillStyle=acc; ctx.fillRect(s.x-sz,0.5-sz,2*sz,2*sz);
      v.label(ctx,`x = ${s.x.toFixed(2)} м`,s.x,0.5+sz,-20,-16,v.c('--ink-3'));
      if(Math.abs(s.v)>0.05) v.arrow(ctx,s.x,0.5,s.x+s.v*0.25,0.5,meas);
    }
    else if(p.exp==='collide'){
      const h1=0.2+0.06*Math.cbrt(p.m1), h2=0.2+0.06*Math.cbrt(p.m2);
      ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(-13,0); ctx.lineTo(13,0); ctx.stroke();
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1);
      for(let k=-13;k<13;k+=0.8){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.3,-0.3); ctx.stroke(); }
      ctx.fillStyle=acc; ctx.fillRect(s.x1-h1,0,2*h1,2*h1);
      ctx.fillStyle=sec; ctx.fillRect(s.x2-h2,0,2*h2,2*h2);
      v.label(ctx,`m₁ = ${p.m1} кг`,s.x1,2*h1,-24,-12,acc);
      v.label(ctx,`m₂ = ${p.m2} кг`,s.x2,2*h2,-24,-12,sec);
      if(Math.abs(s.v1)>0.05) v.arrow(ctx,s.x1,h1,s.x1+s.v1*0.3,h1,meas);
      if(Math.abs(s.v2)>0.05) v.arrow(ctx,s.x2,h2,s.x2+s.v2*0.3,h2,meas);
      v.label(ctx,`Σp = ${(p.m1*s.v1+p.m2*s.v2).toFixed(1)} (было ${(p.m1*p.u1+p.m2*p.u2).toFixed(1)})`,-11,3,0,0,v.c('--ink-3'));
      if(s.hit) v.label(ctx,`в тепло: ${s.heat.toFixed(1)} Дж`,-11,2.3,0,0,v.c('--ink-3'));
    }
    else {
      const S=this.si(p), U=1e6, Rc=6.37;
      ctx.fillStyle=acc; ctx.globalAlpha=.22; ctx.beginPath(); ctx.arc(0,0,Rc,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(1.5); ctx.beginPath(); ctx.arc(0,0,Rc,0,7); ctx.stroke();
      if(s.trail&&s.trail.length>1&&v.quality!=='low'){
        ctx.strokeStyle=sec; ctx.lineWidth=v.lw(1.6); ctx.globalAlpha=.8;
        ctx.beginPath(); s.trail.forEach((q,i)=>i?ctx.lineTo(q[0]/U,q[1]/U):ctx.moveTo(q[0]/U,q[1]/U)); ctx.stroke(); ctx.globalAlpha=1;
      }
      const px=s.x/U,py=s.y/U;
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(px,py); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(px,py,v.lw(6),0,7); ctx.fill();
      v.label(ctx,`r = ${(Math.hypot(s.x,s.y)/U).toFixed(1)}·10³ км`,px,py,10,-8,v.c('--ink-3'));
    }
  }
}
,

/* ================== СТАТИКА: РАВНОВЕСИЕ ТВЁРДОГО ТЕЛА ================= */
momentum:{
  title:'Импульс: соударение на плоскости и отдача',
  params:[
    {key:'mode',label:'Опыт',type:'select',default:'hit',
     options:[{v:'hit',   t:'Косое соударение двух шайб'},
              {v:'recoil',t:'Отдача: разлёт из покоя'}]},

    {type:'group',label:'Соударение'},
    {key:'m1',label:'Масса налетающей m₁',unit:'кг',min:0.2,max:20,step:0.1,default:2},
    {key:'v1',label:'Скорость налетающей v₁',unit:'м/с',min:0.5,max:12,step:0.1,default:5},
    {key:'m2',label:'Масса покоящейся m₂',unit:'кг',min:0.2,max:20,step:0.1,default:2},
    {key:'b', label:'Прицельное расстояние b',unit:'м',min:-1.2,max:1.2,step:0.05,default:0.45},
    {key:'e', label:'Коэффициент восстановления e (1 — упругое, 0 — слипаются)',min:0,max:1,step:0.05,default:1},

    {type:'group',label:'Отдача'},
    {key:'M', label:'Масса пушки M',unit:'кг',min:1,max:2000,step:1,default:400},
    {key:'ms',label:'Масса снаряда m',unit:'кг',min:0.1,max:100,step:0.1,default:8},
    {key:'vs',label:'Скорость снаряда',unit:'м/с',min:1,max:400,step:1,default:200},

    {type:'group',label:'Показывать'},
    {key:'vec', label:'Векторы импульса',type:'check',default:true},
    {key:'cm',  label:'Центр масс',type:'check',default:true},
    {key:'trail',label:'Следы',type:'check',default:true}
  ],
  rad(m){ return clamp(0.22*Math.cbrt(m),0.16,0.62); },
  /* Скорости после удара. Импульс идёт вдоль линии центров, касательная
     составляющая не меняется — шайбы гладкие. */
  resolve(m1,v1,m2,v2,n,e){
    const un=(v1[0]-v2[0])*n[0]+(v1[1]-v2[1])*n[1];
    const J=(1+e)*un/(1/m1+1/m2);
    return [[v1[0]-J/m1*n[0], v1[1]-J/m1*n[1]],
            [v2[0]+J/m2*n[0], v2[1]+J/m2*n[1]], J];
  },
  vcm(p){
    if(p.mode==='recoil') return [0,0];
    return [p.m1*p.v1/(p.m1+p.m2), 0];
  },
  recoilV(p){ return p.ms*p.vs/p.M; },
  init(p){
    if(p.mode==='recoil'){
      return {t:0,mode:'recoil',fired:false,
        xg:0, xs:0, vg:0, vsh:0, tr1:[], tr2:[], event:null,__stop:null};
    }
    const r1=this.rad(p.m1), r2=this.rad(p.m2);
    return {t:0,mode:'hit',hit:false,tHit:null,
      x1:-4.2, y1:p.b, vx1:p.v1, vy1:0,
      x2:0,    y2:0,  vx2:0,     vy2:0,
      n:[1,0], Jimp:0, tr1:[], tr2:[], event:null,__stop:null};
  },
  step(s,dt,p){
    s.t+=dt;
    if(s.mode==='recoil'){
      if(!s.fired && s.t>0.6){ s.fired=true; s.vsh=p.vs; s.vg=-this.recoilV(p); }
      // скорости настоящие, но для показа сжимаем: иначе снаряд мгновенно улетает
      const k=0.02;
      s.xs+=s.vsh*dt*k; s.xg+=s.vg*dt*k;
      if(p.trail){ s.tr1.push([s.xg,0.35]); s.tr2.push([s.xs,-0.35]);
        if(s.tr1.length>260) s.tr1.shift(); if(s.tr2.length>260) s.tr2.shift(); }
      NB.rec(s,[s.t,p.M*s.vg,p.ms*s.vsh,0,0],0.02,300);
      return;
    }
    const r1=this.rad(p.m1), r2=this.rad(p.m2), R=r1+r2;
    s.x1+=s.vx1*dt; s.y1+=s.vy1*dt;
    s.x2+=s.vx2*dt; s.y2+=s.vy2*dt;
    {
      /* Удар — всякий раз, когда шайбы касаются и СБЛИЖАЮТСЯ: так повторное
         касание (например, при неупругом ударе) тоже обрабатывается. */
      const dx=s.x2-s.x1, dy=s.y2-s.y1, d=Math.hypot(dx,dy);
      const nn=d>1e-9?[dx/d,dy/d]:[1,0];
      const app=(s.vx1-s.vx2)*nn[0]+(s.vy1-s.vy2)*nn[1];
      if(d<=R && d>1e-9 && app>1e-12){
        const n=nn;
        const [a,b,J]=this.resolve(p.m1,[s.vx1,s.vy1],p.m2,[s.vx2,s.vy2],n,p.e);
        s.vx1=a[0]; s.vy1=a[1]; s.vx2=b[0]; s.vy2=b[1];
        s.n=n; s.Jimp=Math.abs(J); if(!s.hit) s.tHit=s.t; s.hit=true;
        /* Разводим шайбы, чтобы не залипли, — но обратно пропорционально массам.
           Если развести поровну, центр масс дёрнется, а он обязан идти
           равномерно сквозь удар: внешних сил нет. */
        const ov=(R-d)+1e-4, sum=p.m1+p.m2;
        const d1=ov*p.m2/sum, d2=ov*p.m1/sum;
        s.x1-=n[0]*d1; s.y1-=n[1]*d1;
        s.x2+=n[0]*d2; s.y2+=n[1]*d2;
        if(!s.event) s.event={type:'hit',t:s.t};
      }
    }
    if(p.trail){
      s.tr1.push([s.x1,s.y1]); s.tr2.push([s.x2,s.y2]);
      if(s.tr1.length>300) s.tr1.shift(); if(s.tr2.length>300) s.tr2.shift();
    }
    NB.rec(s,[s.t,p.m1*s.vx1,p.m2*s.vx2,p.m1*s.vy1,p.m2*s.vy2],0.02,300);
  },
  /* Поле тетради: проекции импульсов. У каждой шайбы — ступенька в миг
     удара, у суммы — ровная линия (пунктир — m₁v₁ и 0). */
  margin(s,p){
    const F=NB.fmt, S=j=>NB.col(s,j), sum=(a,b)=>(s.tr||[]).map(r=>[r[0],r[a]+r[b]]);
    if(s.mode==='recoil'){ const V=this.recoilV(p);
      return { lines:[{t:`0 = MV + mv  ⇒  V = −mv/M = −${F(p.ms)}·${F(p.vs)}/${F(p.M)} = ${F(-V)} м/с`,c:'live'},
        {t:`энергия делится обратно массам: Eснаряда/Eпушки = M/m = ${F(p.M/p.ms)}`,c:'theory'}],
        plots:[{title:'импульсы пушки и снаряда, кг·м/с; сумма — 0',xl:'t, с',x0:0,x1:Math.max(s.t,2),
          series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:sum(1,2),kind:'live',color:css('--ink-3')},{f:()=>0,kind:'theory'}]}] };
    }
    const T=Math.max(s.t,3), P0=p.m1*p.v1, lines=[{t:`Σpx = ${F(p.m1*s.vx1+p.m2*s.vx2)} (было ${F(P0)}),  Σpy = ${F(p.m1*s.vy1+p.m2*s.vy2)} кг·м/с`,c:'live'}];
    if(s.hit){ const a1=Math.atan2(s.vy1,s.vx1)*180/Math.PI, a2=Math.atan2(s.vy2,s.vx2)*180/Math.PI;
      lines.push({t:`разлёт: ${F(a1)}° и ${F(a2)}°, между ними ${F(Math.abs(a1-a2))}°`,c:'ink'});
      if(p.e===1&&Math.abs(p.m1-p.m2)<1e-9) lines.push({t:'равные массы, упругий удар: разлетаются под 90°',c:'theory'}); }
    return { lines, plots:[
      {title:'px шайб и сумма, кг·м/с; пунктир — m₁v₁',xl:'t, с',x0:0,x1:T,
       series:[{pts:S(1),kind:'live'},{pts:S(2),kind:'live',color:css('--second')},{pts:sum(1,2),kind:'live',color:css('--ink-3')},{f:()=>P0,kind:'theory'}]},
      {title:'py шайб и сумма, кг·м/с; пунктир — 0',xl:'t, с',x0:0,x1:T,
       series:[{pts:S(3),kind:'live'},{pts:S(4),kind:'live',color:css('--second')},{pts:sum(3,4),kind:'live',color:css('--ink-3')},{f:()=>0,kind:'theory'}]} ]};
  },
  readouts(s,p){
    if(s.mode==='recoil'){
      const V=this.recoilV(p);
      return [['t',s.t,'с'],
        ['импульс снаряда',p.ms*p.vs,'кг·м/с'],
        ['импульс пушки',-p.M*V,'кг·м/с'],
        ['сумма импульсов',p.ms*p.vs-p.M*V,'кг·м/с — ровно ноль, как и было'],
        ['скорость отдачи',V,'м/с'],
        ['энергия снаряда',0.5*p.ms*p.vs*p.vs,'Дж'],
        ['энергия пушки',0.5*p.M*V*V,'Дж'],
        ['доля энергии у пушки',100*(0.5*p.M*V*V)/(0.5*p.ms*p.vs*p.vs+0.5*p.M*V*V),'%']];
    }
    const P0x=p.m1*p.v1, P0y=0;
    const Px=p.m1*s.vx1+p.m2*s.vx2, Py=p.m1*s.vy1+p.m2*s.vy2;
    const K0=0.5*p.m1*p.v1*p.v1;
    const K=0.5*p.m1*(s.vx1**2+s.vy1**2)+0.5*p.m2*(s.vx2**2+s.vy2**2);
    const out=[['t',s.t,'с'],
      ['импульс по x',Px,'кг·м/с'],['было по x',P0x,'кг·м/с'],
      ['импульс по y',Py,'кг·м/с'],['было по y',P0y,'кг·м/с'],
      ['кинетическая E',K,'Дж'],['было E',K0,'Дж'],
      ['ушло в тепло',K0-K,'Дж']];
    if(s.hit){
      const a1=Math.atan2(s.vy1,s.vx1)*180/Math.PI, a2=Math.atan2(s.vy2,s.vx2)*180/Math.PI;
      out.push(['угол m₁ после удара',a1,'°'],['угол m₂ после удара',a2,'°'],
        ['угол между ними',Math.abs(((a1-a2)%360+540)%360-180),'°']);
    }
    return out;
  },
  /* Контракт графиков: get обязан вернуть МАССИВ рядов [y₁, y₂|null].
     Одно число ломает отрисовку — история потом перебирается по элементам. */
  graphs:[
    {label:'Импульс системы',unit:'кг·м/с',series:['Σpx','Σpy'],
     get(s,p){ return s.mode==='recoil'
       ? [p.ms*p.vs-(s.fired? p.M*SIMS.momentum.recoilV(p) : 0), null]
       : [p.m1*s.vx1+p.m2*s.vx2, p.m1*s.vy1+p.m2*s.vy2]; }},
    {label:'Кинетическая энергия',unit:'Дж',series:['E'],
     get(s,p){ return s.mode==='recoil'
       ? [s.fired? 0.5*p.ms*p.vs*p.vs+0.5*p.M*SIMS.momentum.recoilV(p)**2 : 0, null]
       : [0.5*p.m1*(s.vx1**2+s.vy1**2)+0.5*p.m2*(s.vx2**2+s.vy2**2), null]; }}
  ],
  presets:[
    {name:'Лобовой упругий, равные массы: обмен скоростями',values:{mode:'hit',m1:2,m2:2,v1:5,b:0,e:1}},
    {name:'Косой упругий, равные массы: разлёт ровно под 90°',values:{mode:'hit',m1:2,m2:2,v1:5,b:0.45,e:1}},
    {name:'Слипание: максимум тепла',values:{mode:'hit',m1:2,m2:3,v1:6,b:0,e:0}},
    {name:'Лёгкая в тяжёлую: отскок назад',values:{mode:'hit',m1:1,m2:12,v1:6,b:0,e:1}},
    {name:'Тяжёлая в лёгкую: почти не замечает',values:{mode:'hit',m1:12,m2:1,v1:5,b:0,e:1}},
    {name:'Отдача пушки',values:{mode:'recoil',M:400,ms:8,vs:200}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-50)/(11*PX_PER_M),(H-50)/(7.5*PX_PER_M)),0.002,30);
    return {x:0,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'),
          sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    if(s.mode==='recoil'){ this.drawRecoil(ctx,s,v,p,{acc,meas,dang,sec,ink,ink3}); return; }
    const r1=this.rad(p.m1), r2=this.rad(p.m2);

    // линия движения налетающей шайбы и прицельное расстояние
    ctx.strokeStyle=ink3; ctx.globalAlpha=.28; ctx.setLineDash([v.lw(3),v.lw(4)]); ctx.lineWidth=v.lw(1);
    ctx.beginPath(); ctx.moveTo(-5,p.b); ctx.lineTo(5,p.b); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5,0); ctx.lineTo(5,0); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha=1;
    if(Math.abs(p.b)>0.02){
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.3);
      ctx.beginPath(); ctx.moveTo(-3.2,0); ctx.lineTo(-3.2,p.b); ctx.stroke();
      v.label(ctx,`b = ${p.b.toFixed(2)} м`,-3.2,p.b/2,-52,4,meas);
    }
    // следы
    if(p.trail) for(const [tr,col] of [[s.tr1,dang],[s.tr2,acc]]){
      if(tr.length<2) continue;
      ctx.strokeStyle=col; ctx.globalAlpha=.22; ctx.lineWidth=v.lw(1.4);
      ctx.beginPath(); tr.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
      ctx.stroke(); ctx.globalAlpha=1;
    }
    // линия центров в момент удара
    if(s.hit){
      ctx.strokeStyle=sec; ctx.globalAlpha=.5; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.lineWidth=v.lw(1.2);
      ctx.beginPath();
      ctx.moveTo(s.x1-s.n[0]*1.4, s.y1-s.n[1]*1.4);
      ctx.lineTo(s.x1+s.n[0]*2.6, s.y1+s.n[1]*2.6);
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1;
      v.label(ctx,'вдоль этой линии передан импульс',s.x1+s.n[0]*2.6,s.y1+s.n[1]*2.6,-58,-10,sec);
    }
    // шайбы
    const disk=(x,y,r,col,txt)=>{
      ctx.fillStyle=col; ctx.globalAlpha=.22;
      ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=col; ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
      ctx.fillStyle=col; ctx.beginPath(); ctx.arc(x,y,v.lw(2.2),0,7); ctx.fill();
      v.label(ctx,txt,x,y,-14,-r*20-8,col);
    };
    disk(s.x1,s.y1,r1,dang,`m₁ = ${p.m1} кг`);
    disk(s.x2,s.y2,r2,acc,`m₂ = ${p.m2} кг`);
    // векторы импульса
    if(p.vec){
      const sc=0.5/Math.max(1,p.m1*p.v1/4);
      const arrow=(x,y,px,py,col,lab)=>{
        const L=Math.hypot(px,py); if(L<1e-6) return;
        const ex=x+px*sc, ey=y+py*sc;
        v.arrow(ctx,x,y,ex,ey,col);
        v.label(ctx,lab,ex,ey,px>=0?8:-64,py>=0?-8:14,col);
      };
      arrow(s.x1,s.y1,p.m1*s.vx1,p.m1*s.vy1,dang,`p₁ = ${(p.m1*Math.hypot(s.vx1,s.vy1)).toFixed(2)}`);
      arrow(s.x2,s.y2,p.m2*s.vx2,p.m2*s.vy2,acc,`p₂ = ${(p.m2*Math.hypot(s.vx2,s.vy2)).toFixed(2)}`);
    }
    // центр масс — движется равномерно, удар его не трогает
    if(p.cm){
      const cx=(p.m1*s.x1+p.m2*s.x2)/(p.m1+p.m2), cy=(p.m1*s.y1+p.m2*s.y2)/(p.m1+p.m2);
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1.6);
      ctx.beginPath(); ctx.arc(cx,cy,0.13,0,7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx-0.2,cy); ctx.lineTo(cx+0.2,cy);
      ctx.moveTo(cx,cy-0.2); ctx.lineTo(cx,cy+0.2); ctx.stroke();
      v.label(ctx,'центр масс',cx,cy,-30,-16,meas);
    }
    // итог
    const yb=-2.75;
    if(!s.hit){
      v.label(ctx,'до удара: весь импульс у налетающей шайбы',-4.9,yb,0,0,ink3);
      v.label(ctx,'центр масс идёт равномерно — и будет идти так же после удара',-4.9,yb,0,17,ink3);
    } else {
      const a1=Math.atan2(s.vy1,s.vx1)*180/Math.PI, a2=Math.atan2(s.vy2,s.vx2)*180/Math.PI;
      const gap=Math.abs(((a1-a2)%360+540)%360-180);
      v.label(ctx,`после удара шайбы расходятся под ${gap.toFixed(1)}°`,-4.9,yb,0,0,ink);
      if(Math.abs(p.m1-p.m2)<1e-9 && p.e>0.99 && Math.abs(p.b)>0.02)
        v.label(ctx,'при равных массах и упругом ударе это всегда ровно 90°',-4.9,yb,0,17,meas);
      else if(p.e<0.01)
        v.label(ctx,'слипание: тела идут вместе, потеря энергии наибольшая',-4.9,yb,0,17,ink3);
      else
        v.label(ctx,'импульс сохранился по обеим осям, часть энергии ушла в тепло',-4.9,yb,0,17,ink3);
    }
  },
  drawRecoil(ctx,s,v,p,C){
    const {acc,meas,dang,sec,ink,ink3}=C;
    const V=this.recoilV(p);
    // земля
    ctx.strokeStyle=ink3; ctx.globalAlpha=.4; ctx.lineWidth=v.lw(1.4);
    ctx.beginPath(); ctx.moveTo(-5,-1.1); ctx.lineTo(5,-1.1); ctx.stroke(); ctx.globalAlpha=1;
    // пушка
    const gx=s.xg;
    ctx.fillStyle=sec; ctx.globalAlpha=.25; ctx.fillRect(gx-0.6,0.05,1.2,0.6); ctx.globalAlpha=1;
    ctx.strokeStyle=sec; ctx.lineWidth=v.lw(2); ctx.strokeRect(gx-0.6,0.05,1.2,0.6);
    ctx.beginPath(); ctx.moveTo(gx+0.6,0.35); ctx.lineTo(gx+1.5,0.35); ctx.stroke();
    v.label(ctx,`пушка M = ${p.M} кг`,gx,0.65,-34,-10,sec);
    // снаряд
    if(s.fired){
      ctx.fillStyle=dang; ctx.beginPath(); ctx.arc(1.5+s.xs,0.35,0.16,0,7); ctx.fill();
      v.label(ctx,`снаряд m = ${p.ms} кг`,1.5+s.xs,0.35,-16,-16,dang);
    }
    // векторы импульса — равны по модулю и противоположны
    if(p.vec && s.fired){
      const sc=1.6/Math.max(1,p.ms*p.vs);
      v.arrow(ctx,gx,-0.45,gx-p.M*V*sc,-0.45,sec);
      v.label(ctx,`p = ${(p.M*V).toFixed(0)} кг·м/с`,gx-p.M*V*sc,-0.45,-70,16,sec);
      v.arrow(ctx,1.5+s.xs,-0.45,1.5+s.xs+p.ms*p.vs*sc,-0.45,dang);
      v.label(ctx,`p = ${(p.ms*p.vs).toFixed(0)} кг·м/с`,1.5+s.xs+p.ms*p.vs*sc,-0.45,8,16,dang);
    }
    const yb=-1.75;
    if(!s.fired){
      v.label(ctx,'до выстрела всё покоится: суммарный импульс равен нулю',-4.9,yb,0,0,ink3);
    } else {
      v.label(ctx,`импульсы равны по модулю (${(p.ms*p.vs).toFixed(0)} кг·м/с) и противоположны — сумма осталась нулём`,-4.9,yb,0,0,ink);
      v.label(ctx,`скорость отдачи V = mv/M = ${V.toFixed(2)} м/с`,-4.9,yb,0,17,meas);
      const Es=0.5*p.ms*p.vs*p.vs, Eg=0.5*p.M*V*V;
      v.label(ctx,`энергия делится неровно: пушке достаётся ${(100*Eg/(Es+Eg)).toFixed(1)} % — она тяжелее`,-4.9,yb,0,34,ink3);
    }
  }
},

stability:{
  title:'Устойчивость: опрокинется или соскользнёт',
  params:[
    {key:'w',  label:'Ширина тела',unit:'м',min:0.2,max:3,step:0.05,default:0.8},
    {key:'h',  label:'Высота тела',unit:'м',min:0.2,max:4,step:0.05,default:2},
    {key:'m',  label:'Масса',unit:'кг',min:1,max:500,step:1,default:60},
    {key:'ang',label:'Угол наклона плоскости',unit:'°',min:0,max:60,step:0.5,default:12},
    {key:'mu', label:'Коэффициент трения μ',min:0,max:1.5,step:0.01,default:0.5},
    {key:'g',  label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},
    {type:'group',label:'Показывать'},
    {key:'vert',label:'Отвес из центра масс',type:'check',default:true},
    {key:'forces',label:'Силы',type:'check',default:true}
  ],
  /* Предельный угол опрокидывания: отвес из центра масс выходит за нижнее ребро. */
  tipAngle(p){ return Math.atan(p.w/p.h)*180/Math.PI; },
  /* Предельный угол скольжения: составляющая тяжести вдоль склона превысила трение. */
  slipAngle(p){ return Math.atan(p.mu)*180/Math.PI; },
  verdict(p){
    const t=this.tipAngle(p), sl=this.slipAngle(p);
    if(p.ang<Math.min(t,sl)) return 'стоит';
    return (sl<t)? 'скользит' : 'опрокидывается';
  },
  /* Смещение точки приложения нормальной силы от центра основания:
     d = h·tgα/2. Когда оно достигает w/2, тело встаёт на ребро. */
  shift(p){ return p.h*Math.tan(p.ang*Math.PI/180)/2; },
  init(p){ return {t:0,phi:0,om:0,slide:0,vs:0,fallen:false,event:null,__stop:null}; },
  /* Поле тетради: два независимых предела. Опрокидывание — точка опоры N
     уходит к ребру (h·tgα/2 = w/2); скольжение — нужное трение tgα
     превышает μ. Кто случится раньше, решает меньший угол. */
  margin(s,p){
    const F=NB.fmt, tA=this.tipAngle(p), sA=this.slipAngle(p), d=this.shift(p), tg=Math.tan(p.ang*Math.PI/180);
    return { lines:[{t:`опрокинется при tgα = w/h: α = ${F(tA)}°`,c:'theory'},{t:`соскользнёт при tgα = μ: α = ${F(sA)}°`,c:'theory'},
      {t:`сейчас α = ${F(p.ang)}°: ${this.verdict(p)}`,c:'live'}],
      plots:[{title:'сдвиг точки опоры h·tgα/2, м; пунктир — край w/2',xl:'α, °',x0:0,x1:60,y0:0,y1:Math.max(p.w,d*1.2),dot:[p.ang,d],
        series:[{f:a=>p.h*Math.tan(a*Math.PI/180)/2,kind:'live'},{f:()=>p.w/2,kind:'theory'}]},
        {title:'нужное трение tgα; пунктир — μ',xl:'α, °',x0:0,x1:60,y0:0,y1:Math.max(1.8,p.mu*1.2),dot:[p.ang,tg],
        series:[{f:a=>Math.tan(a*Math.PI/180),kind:'live'},{f:()=>p.mu,kind:'theory'}]} ]};
  },
  step(s,dt,p){
    s.t+=dt;
    const verd=this.verdict(p), a=p.ang*Math.PI/180, g=p.g;
    if(verd==='опрокидывается'){
      /* Поворот вокруг НИЖНЕГО ПРАВОГО ребра. Момент создаёт вес,
         плечо — горизонтальный вынос центра масс за ребро. */
      const w=p.w, h=p.h;
      const r=Math.hypot(w/2,h/2);                 // расстояние от ребра до центра масс
      const b=Math.atan2(h/2,w/2);                 // его угол над основанием
      const I=(p.m*(w*w+h*h)/12)+p.m*r*r;          // момент инерции относительно ребра
      const th=a+s.phi;                            // текущий наклон тела
      const eps=p.m*g*r*Math.sin(th-(Math.PI/2-b))/I;
      s.om+=Math.max(eps,0)*dt; s.phi+=s.om*dt;
      /* Тело «легло», когда его боковая грань коснулась склона. Грань
         перпендикулярна основанию, поэтому это ровно поворот на 90° вокруг
         ребра — независимо от пропорций тела. (Раньше стоял предел π/2−β —
         это угол до положения равновесия на ребре, а не до лежания: тело
         останавливалось повёрнутым на ~10–20° с текстом «легло».) */
      const lim=Math.PI/2;
      if(s.phi>=lim){
        s.phi=lim; s.om=0;
        if(!s.fallen){ s.fallen=true; s.event={type:'fell',t:s.t}; }
      }
    } else if(verd==='скользит'){
      const acc=g*(Math.sin(a)-p.mu*Math.cos(a));
      s.vs+=Math.max(acc,0)*dt; s.slide+=s.vs*dt;
      if(s.slide>3.2){ s.slide=3.2; s.vs=0; }
    } else { s.phi=0; s.om=0; s.slide=0; s.vs=0; s.fallen=false; }
  },
  readouts(s,p){
    const t=this.tipAngle(p), sl=this.slipAngle(p), d=this.shift(p), verd=this.verdict(p);
    const rad=p.ang*Math.PI/180, W=p.m*p.g;
    return [['t',s.t,'с'],
      ['угол наклона',p.ang,'°'],
      ['предел опрокидывания arctg(w/h)',t,'°'],
      ['предел скольжения arctg μ',sl,'°'],
      ['что случится раньше',0, sl<t? 'скольжение — трения не хватит' : 'опрокидывание — тело узкое и высокое'],
      ['состояние',0,verd],
      ['вес',W,'Н'],
      ['нормальная реакция N',W*Math.cos(rad),'Н'],
      ['скатывающая сила',W*Math.sin(rad),'Н'],
      ['предельное трение μN',p.mu*W*Math.cos(rad),'Н'],
      ['сдвиг точки опоры',d,d>=p.w/2? 'м — вышел за ребро' : 'м (ребро на '+(p.w/2).toFixed(2)+' м)'],
      ['поворот от начала',s.phi*180/Math.PI, verd==='опрокидывается'? (s.fallen?'° — тело легло':'° и растёт') : '°'],
      ['проехало по склону',s.slide, verd==='скользит'?'м':'м']];
  },
  presets:[
    {name:'Высокий шкаф: опрокинется раньше, чем поедет',values:{w:0.6,h:1.8,mu:0.6,ang:12}},
    {name:'Низкий ящик: сначала поедет',values:{w:1.6,h:0.6,mu:0.25,ang:10}},
    {name:'Куб: ровно 45°',values:{w:1,h:1,mu:1.2,ang:40}},
    {name:'Гладкий склон: скользит почти сразу',values:{w:0.8,h:2,mu:0.05,ang:5}},
    {name:'На грани опрокидывания',values:{w:0.8,h:2,mu:1.2,ang:21.8}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const span=Math.max(6,p.h*2.2);
    const scale=clamp(Math.min((W-60)/(8*PX_PER_M),(H-60)/(span*PX_PER_M)),0.002,30);
    return {x:0,y:0.2,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'),
          sec=v.c('--second'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    const a=p.ang*Math.PI/180, ca=Math.cos(a), sa=Math.sin(a);
    const w=p.w, h=p.h, verd=this.verdict(p);
    // склон
    ctx.save();
    ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2.2);
    ctx.beginPath(); ctx.moveTo(-4.2*ca,-4.2*(-sa)); ctx.lineTo(4.2*ca,4.2*(-sa));
    // штриховка под склоном
    ctx.stroke();
    ctx.strokeStyle=ink3; ctx.globalAlpha=.45; ctx.lineWidth=v.lw(1);
    for(let u=-4;u<=4;u+=0.32){
      const bx=u*ca, by=-u*sa;
      ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx-0.18,by-0.22); ctx.stroke();
    }
    ctx.globalAlpha=1; ctx.restore();
    // угол наклона
    {
      const rad=1.5;
      ctx.strokeStyle=ink3; ctx.globalAlpha=.6; ctx.lineWidth=v.lw(1.2);
      ctx.beginPath();
      for(let i=0;i<=28;i++){ const t=-a*i/28;
        const x=rad*Math.cos(t), y=rad*Math.sin(t);
        i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
      ctx.stroke(); ctx.globalAlpha=1;
      v.label(ctx,`α = ${p.ang}°`,rad*1.2*Math.cos(-a/2),rad*1.2*Math.sin(-a/2),-14,4,ink3);
    }
    // тело: ставим на склон; сползание сдвигает его вдоль плоскости
    const ux=[ca,-sa], uy=[sa,ca];            // вдоль склона и по нормали
    const slid=s.slide||0;
    const P0=(u,n)=>[(u+slid)*ux[0]+n*uy[0], (u+slid)*ux[1]+n*uy[1]];
    /* ОПРОКИДЫВАНИЕ: всё тело поворачивается вокруг НИЖНЕГО ПРАВОГО ребра.
       Ребро остаётся на месте, остальные углы описывают вокруг него дугу. */
    const piv=P0(w/2,0), phi=s.phi||0, cf=Math.cos(-phi), sf=Math.sin(-phi);
    const P=(u,n)=>{
      const q=P0(u,n), dx=q[0]-piv[0], dy=q[1]-piv[1];
      return [piv[0]+dx*cf-dy*sf, piv[1]+dx*sf+dy*cf];
    };
    const c0=P(-w/2,0), c1=P(w/2,0), c2=P(w/2,h), c3=P(-w/2,h);
    ctx.fillStyle=acc; ctx.globalAlpha=.16;
    ctx.beginPath(); ctx.moveTo(c0[0],c0[1]); ctx.lineTo(c1[0],c1[1]);
    ctx.lineTo(c2[0],c2[1]); ctx.lineTo(c3[0],c3[1]); ctx.closePath(); ctx.fill();
    ctx.globalAlpha=1;
    ctx.strokeStyle=verd==='стоит'?acc:dang; ctx.lineWidth=v.lw(2.2);
    ctx.beginPath(); ctx.moveTo(c0[0],c0[1]); ctx.lineTo(c1[0],c1[1]);
    ctx.lineTo(c2[0],c2[1]); ctx.lineTo(c3[0],c3[1]); ctx.closePath(); ctx.stroke();
    // ребро, вокруг которого идёт опрокидывание
    if(this.verdict(p)==='опрокидывается'){
      ctx.strokeStyle=dang; ctx.lineWidth=v.lw(2.2);
      ctx.beginPath(); ctx.arc(piv[0],piv[1],0.10,0,7); ctx.stroke();
      v.label(ctx,'ось поворота',piv[0],piv[1],10,20,dang);
    }
    // центр масс
    const cm=P(0,h/2);
    ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(cm[0],cm[1],v.lw(3.4),0,7); ctx.fill();
    v.label(ctx,'центр масс',cm[0],cm[1],10,-6,meas);
    // отвес: где вертикаль из центра масс встречает основание
    if(p.vert){
      ctx.strokeStyle=meas; ctx.globalAlpha=.65; ctx.setLineDash([v.lw(4),v.lw(4)]); ctx.lineWidth=v.lw(1.4);
      ctx.beginPath(); ctx.moveTo(cm[0],cm[1]); ctx.lineTo(cm[0],cm[1]-h*1.15); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha=1;
      // точка пересечения отвеса с линией основания
      const t=(cm[0]*uy[1]-cm[1]*uy[0])/(ux[0]*uy[1]-ux[1]*uy[0]);
      const foot=P(t,0);
      const inside=Math.abs(t)<=w/2+1e-9;
      ctx.fillStyle=inside?acc:dang;
      ctx.beginPath(); ctx.arc(foot[0],foot[1],v.lw(3),0,7); ctx.fill();
      v.label(ctx,inside?'отвес внутри основания':'отвес вышел за ребро',
        foot[0],foot[1],-42,20,inside?acc:dang);
    }
    // силы
    if(p.forces){
      const W=p.m*p.g, sc=1.1/Math.max(W,1);
      v.arrow(ctx,cm[0],cm[1],cm[0],cm[1]-W*sc,dang);
      v.label(ctx,'mg',cm[0],cm[1]-W*sc,-16,14,dang);
      const N=W*ca, sh=clamp(this.shift(p),-w/2,w/2);
      const np=P(sh,0);
      v.arrow(ctx,np[0],np[1],np[0]+N*sc*uy[0],np[1]+N*sc*uy[1],acc);
      v.label(ctx,'N',np[0]+N*sc*uy[0],np[1]+N*sc*uy[1],8,-4,acc);
      const F=Math.min(W*sa,p.mu*N);
      if(F>1e-6){
        v.arrow(ctx,c0[0],c0[1],c0[0]+F*sc*ux[0],c0[1]+F*sc*ux[1],sec);
        v.label(ctx,'трение',c0[0]+F*sc*ux[0],c0[1]+F*sc*ux[1],-38,16,sec);
      }
    }
    // итог
    const t=this.tipAngle(p), sl=this.slipAngle(p), yb=-2.9;
    const col=verd==='стоит'?acc:dang;
    v.label(ctx,`опрокидывание при ${t.toFixed(1)}°, скольжение при ${sl.toFixed(1)}°`,-4.6,yb,0,-44,ink3);   // стопка вверх: внизу кадра места нет
    v.label(ctx, verd==='стоит' ? `α = ${p.ang}° меньше обоих пределов — тело стоит`
              : (verd==='скользит' ? `α = ${p.ang}° ≥ ${sl.toFixed(1)}° — трения не хватило, тело едет вниз`
                                   : (s.fallen ? `тело опрокинулось через нижнее ребро и легло`
                                               : `α = ${p.ang}° ≥ ${t.toFixed(1)}° — отвес вышел за ребро, тело валится`)),
      -4.6,yb,0,-22,col);
    v.label(ctx, sl<t ? 'узкое высокое тело опрокидывается, широкое низкое — скользит: здесь раньше наступит скольжение'
                      : 'здесь раньше наступит опрокидывание: тело слишком высокое для своей ширины',
      -4.6,yb,0,0,ink3);
  }
},

statics:{
  title:'Статика: равновесие тел',
  params:[
    {key:'sys',label:'Система',type:'select',default:'lever',
     options:[{v:'lever', t:'Рычаг: две массы на опоре'},
              {v:'beam',  t:'Балка на двух опорах'},
              {v:'ladder',t:'Лестница у стены'},
              {v:'bracket',t:'Кронштейн: вывеска на стене'}]},
    {key:'g', label:'Ускорение g',unit:'м/с²',min:0.5,max:30,step:0.1,default:9.8},

    {type:'group',label:'Рычаг'},
    {key:'m1', label:'Масса слева m₁',unit:'кг',min:0.1,max:200,step:0.5,default:20},
    {key:'m2', label:'Масса справа m₂',unit:'кг',min:0.1,max:200,step:0.5,default:30},
    {key:'L',  label:'Длина стержня L',unit:'м',min:1,max:10,step:0.1,default:4},
    {key:'piv',label:'Положение опоры от левого конца',unit:'м',min:0.1,max:9.9,step:0.05,default:2.4},

    {type:'group',label:'Балка на двух опорах'},
    {key:'Lb', label:'Длина балки',unit:'м',min:2,max:12,step:0.1,default:6},
    {key:'mb', label:'Масса балки',unit:'кг',min:0,max:500,step:1,default:40},
    {key:'load',label:'Груз на балке',unit:'кг',min:0,max:1000,step:1,default:100},
    {key:'lpos',label:'Положение груза от левой опоры',unit:'м',min:0,max:12,step:0.1,default:2},

    {type:'group',label:'Лестница'},
    {key:'Ll', label:'Длина лестницы',unit:'м',min:2,max:10,step:0.1,default:5},
    {key:'ang',label:'Угол к полу θ',unit:'°',min:20,max:85,step:1,default:60},
    {key:'mL', label:'Масса лестницы',unit:'кг',min:1,max:50,step:0.5,default:10},
    {key:'mMan',label:'Масса человека',unit:'кг',min:0,max:150,step:1,default:70},
    {key:'sMan',label:'Положение человека (доля длины)',min:0,max:1,step:0.05,default:0.5},
    {key:'muF',label:'Трение о пол μ',min:0,max:1.5,step:0.05,default:0.4},

    {type:'group',label:'Кронштейн'},
    {key:'Lbr',label:'Вылет кронштейна',unit:'м',min:0.5,max:4,step:0.1,default:1.5},
    {key:'mSign',label:'Масса вывески',unit:'кг',min:1,max:200,step:1,default:25},
    {key:'braceA',label:'Угол растяжки к стене',unit:'°',min:15,max:75,step:1,default:40}
  ],
  /* каждая система возвращает силы реакции и признак равновесия */
  solve(p){
    if(p.sys==='lever'){
      const W1=p.m1*p.g, W2=p.m2*p.g, a=p.piv, b=p.L-p.piv;
      const tau=W2*b - W1*a;                       // момент относительно опоры (+ по часовой = вниз справа)
      const N=W1+W2;                               // реакция опоры
      const balancedPiv=p.m2*p.L/(p.m1+p.m2);      // m1·a = m2·(L−a) ⇒ a = m2·L/(m1+m2)
      return {W1,W2,N,tau,a,b,balanced:Math.abs(tau)<0.5,balancedPiv};
    }
    if(p.sys==='beam'){
      /* Опоры стоят на 0 и Lb, но САМА балка может быть длиннее: если груз
         вынесен дальше правой опоры, он лежит на свесе балки, а не висит в
         воздухе за её концом (раньше груз рисовался вне балки и вращался
         вместе с ней — тело буквально лежало «за бруском»).
         Вес балки приложен в середине её полной длины. */
      const Wb=p.mb*p.g, Wl=p.load*p.g, L=p.Lb, d=p.lpos;
      const Lbeam=Math.max(L, d+0.4);                       // полная длина со свесом
      // ΣF=0, Στ=0 относительно левой опоры
      const R2=(Wb*(Lbeam/2)+Wl*d)/L;
      const R1=Wb+Wl-R2;
      // опора умеет только подпирать: если реакция вышла отрицательной, балка задирается и опрокидывается
      const tipL=R1<0, tipR=R2<0;
      // момент опрокидывания относительно ближней опоры
      const tipTau = tipR ? (Wl*(0-d)-Wb*(Lbeam/2))    // груз левее левой опоры
                   : (tipL ? (Wl*(d-L)-Wb*(Lbeam/2-L)) : 0);
      return {Wb,Wl,R1,R2,L,Lbeam,d,tipL,tipR,tipTau,balanced:!tipL&&!tipR};
    }
    if(p.sys==='ladder'){
      const th=p.ang*Math.PI/180, W=p.mL*p.g, Wm=p.mMan*p.g, L=p.Ll;
      const N=W+Wm;                                // реакция пола (верт.)
      // момент относительно нижней опоры: стена даёт горизонт. реакцию Fw
      // W на L/2, Wm на sMan·L; Fw·L·sinθ = W·(L/2)cosθ + Wm·(sMan·L)cosθ
      const Fw=(W*(L/2)*Math.cos(th)+Wm*(p.sMan*L)*Math.cos(th))/(L*Math.sin(th));
      const need=Fw, avail=p.muF*N;                // трение о пол должно удержать Fw
      return {th,W,Wm,N,Fw,need,avail,L,slips:need>avail};
    }
    // bracket: горизонтальный стержень к стене + растяжка (трос) под углом
    const th=p.braceA*Math.PI/180, W=p.mSign*p.g, Lr=p.Lbr;
    // трос крепится к концу стержня и к стене выше; вертикальная составляющая держит вес
    // момент относительно крепления стержня к стене: T·sinθ·Lr = W·Lr → T=W/sinθ
    const T=W/Math.sin(th);
    const comp=T*Math.cos(th);                     // стержень сжат этой силой
    return {th,W,T,comp,Lr,balanced:true};
  },
  init(p){ return {t:0,rot:0,vrot:0,event:null,__stop:null}; },
  /* Поле тетради: условие равновесия как функция того, что можно двигать.
     Пунктир — формула, точка — нынешние параметры. */
  margin(s,p){
    const F=NB.fmt, d=this.solve(p), g=p.g;
    if(p.sys==='lever') return { lines:[{t:`m₁g·a = m₂g·b: ${F(d.W1)}·${F(d.a)} ${Math.abs(d.tau)<0.5?'=':'≠'} ${F(d.W2)}·${F(d.b)}`,c:'live'},
        {t:`момент M = m₂g·b − m₁g·a = ${F(d.tau)} Н·м`,c:'ink'},{t:`равновесие при a = m₂L/(m₁ + m₂) = ${F(d.balancedPiv)} м`,c:'theory'}],
      plots:[{title:'момент сил тяжести от положения опоры, Н·м',xl:'a, м',x0:0,x1:p.L,dot:[p.piv,d.tau],
        series:[{f:a=>d.W2*(p.L-a)-d.W1*a,kind:'theory'},{f:()=>0,kind:'theory'}]}] };
    if(p.sys==='beam') return { lines:[{t:`R₁ + R₂ = Mg + mg = ${F(d.Wb+d.Wl)} Н`,c:'ink'},
        {t:`R₂ = (Mg·L′/2 + mg·x)/L = ${F(d.R2)} Н,  R₁ = ${F(d.R1)} Н`,c:'live'},
        {t:d.balanced?'обе реакции ≥ 0 — балка лежит':'реакция < 0: опора не тянет — балка опрокидывается',c:'theory'}],
      plots:[{title:'реакции опор от положения груза, Н: < 0 — опрокидывание',xl:'x, м',x0:0,x1:Math.max(p.Lb,p.lpos)+0.5,dot:[p.lpos,d.R2],
        series:[{f:x=>{ const q=this.solve(Object.assign({},p,{lpos:x})); return q.R2; },kind:'live'},{f:x=>{ const q=this.solve(Object.assign({},p,{lpos:x})); return q.R1; },kind:'live',color:css('--second')},{f:()=>0,kind:'theory'}]}] };
    if(p.sys==='ladder') return { lines:[{t:`стена: F = (Mg/2 + mg·s)·ctgθ = ${F(d.Fw)} Н`,c:'live'},
        {t:`трение пола держит не больше μN = ${F(d.avail)} Н`,c:'theory'},{t:d.slips?'нужно больше, чем есть, — лестница поедет':'хватает — стоит',c:'ink'}],
      plots:[{title:'нужное трение от того, где человек, Н; пунктир — μN',xl:'доля длины',x0:0,x1:1,y0:0,dot:[p.sMan,d.need],
        series:[{f:q=>this.solve(Object.assign({},p,{sMan:q})).need,kind:'live'},{f:()=>d.avail,kind:'theory'}]}] };
    return { lines:[{t:`T·sinθ = mg  ⇒  T = mg/sinθ = ${F(d.T)} Н`,c:'live'},{t:`стержень сжат: T·cosθ = ${F(d.comp)} Н`,c:'ink'},
        {t:'чем круче растяжка, тем меньше натяжение',c:'theory'}],
      plots:[{title:'натяжение растяжки от угла к стене, Н',xl:'θ, °',x0:15,x1:75,y0:0,dot:[p.braceA,d.T],
        series:[{f:a=>d.W/Math.sin(a*Math.PI/180),kind:'theory'}]}] };
  },
  step(s,dt,p){
    s.t+=dt;
    // показательное (не гиперточное) вращение неуравновешенных систем
    const d=this.solve(p);
    let drive=0;
    if(p.sys==='lever'){                                         // настоящая динамика: ε = −M·cos φ / I
      const I=p.m1*d.a*d.a+p.m2*d.b*d.b;                       // невесомый стержень, точечные грузы
      drive = -d.tau*Math.cos(s.rot)/Math.max(I,1e-9)/60;      // ε/60: ниже s.vrot += drive·dt·60 — итого ε·dt
    }
    else if(p.sys==='ladder' && d.slips) drive = -0.15;        // низ уезжает, угол падает: rot < 0
    else if(p.sys==='beam' && !d.balanced)                      // груз вынесен за опору — балка опрокидывается
      drive = (d.tipR? 1:-1)*0.05;
    else if(p.sys==='bracket'){                                 // вывеска на кронштейне слегка покачивается
      s.sway = (s.sway||0) + dt*1.6;
    }
    if(Math.abs(drive)>1e-9){
      s.vrot += drive*dt*60;
      if(p.sys!=='lever') s.vrot *= 0.998;                      // лёгкое затухание (у рычага его нет)
      s.rot  += s.vrot*dt;
      if(p.sys==='ladder'){
        // лестница валится, пока не ляжет на пол: угол не может стать меньше нуля
        const th0=p.ang*Math.PI/180;
        if(s.rot<=-th0){ s.rot=-th0; s.vrot=0; }
        if(s.rot>0){ s.rot=0; s.vrot=0; }
      }
      if(p.sys==='beam'){ s.rot=Math.max(-0.5,Math.min(0.5,s.rot)); }   // балка кренится до упора в пол
      if(p.sys==='lever'){
        // концы стержня упираются в пол: тяжёлый конец не проваливается ниже уровня опоры.
        // максимальный угол наклона — когда более длинное плечо коснулось пола (высота опоры ≈ 0.6 м).
        const armL=Math.max(p.piv,p.L-p.piv);
        const maxTilt=Math.min(0.6, Math.asin(Math.min(1,0.6/Math.max(armL,0.01))));
        if(s.rot> maxTilt){ s.rot= maxTilt; s.vrot=0; }         // левый конец лёг на пол
        if(s.rot<-maxTilt){ s.rot=-maxTilt; s.vrot=0; }         // правый конец лёг на пол
      }
    } else { s.vrot*=0.9; }                                     // уравновешено — успокаивается
  },
  warn(p){
    const d=this.solve(p);
    if(p.sys==='lever' && !d.balanced)
      return `Рычаг не уравновешен: момент ${d.tau>0?'вращает по часовой':'против часовой'} (${Math.abs(d.tau).toFixed(0)} Н·м). Опора для равновесия — на ${d.balancedPiv.toFixed(2)} м от левого конца.`;
    if(p.sys==='ladder' && d.slips)
      return `Лестница скользит: нужно трение ${d.need.toFixed(0)} Н, а пол даёт максимум ${d.avail.toFixed(0)} Н.`;
    return null;
  },
  anchors(s,p){
    const d=this.solve(p);
    if(p.sys==='lever') return [{x:0,y:0},{x:p.piv,y:0},{x:p.L,y:0}];
    if(p.sys==='beam') return [{x:0,y:0},{x:p.Lb,y:0},{x:p.lpos,y:0}];
    if(p.sys==='ladder'){ const th=d.th; return [{x:0,y:0},{x:p.Ll*Math.cos(th),y:0},{x:0,y:p.Ll*Math.sin(th)}]; }
    return [{x:0,y:0},{x:p.Lbr,y:0}];
  },
  readouts(s,p){
    const d=this.solve(p);
    if(p.sys==='lever')
      return [['вес слева m₁g',d.W1,'Н'],['вес справа m₂g',d.W2,'Н'],
              ['плечо слева',d.a,'м'],['плечо справа',d.b,'м'],
              ['момент слева',d.W1*d.a,'Н·м'],['момент справа',d.W2*d.b,'Н·м'],
              ['реакция опоры N',d.N,'Н'],
              ['равновесие',d.balanced?1:0,d.balanced?'да':'нет'],
              ['опора для равновесия',d.balancedPiv,'м']];
    if(p.sys==='beam')
      return [['вес балки',d.Wb,'Н'],['вес груза',d.Wl,'Н'],
              ['положение груза от левой опоры',d.d,'м'],
              ['пролёт между опорами',d.L,'м'],
              ['полная длина балки',d.Lbeam, d.Lbeam>d.L+1e-6? `м (свес ${(d.Lbeam-d.L).toFixed(1)} м)` : 'м'],
              ['реакция левой опоры R₁',d.R1,'Н'],['реакция правой опоры R₂',d.R2,'Н'],
              ['сумма реакций',d.R1+d.R2,'Н'],['сумма весов',d.Wb+d.Wl,'Н'],
              ['равновесие',d.balanced?1:0,
                d.balanced?'да: обе реакции положительны'
                          :'НЕТ: балка опрокидывается — груз вынесен за опору'],
              ['угол наклона',(s.rot||0)*180/Math.PI,'°']];
    if(p.sys==='ladder')
      return [['угол θ',p.ang,'°'],['вес лестницы',d.W,'Н'],['вес человека',d.Wm,'Н'],
              ['реакция пола N',d.N,'Н'],['реакция стены Fw',d.Fw,'Н'],
              ['нужно трение',d.need,'Н'],['доступно μN',d.avail,'Н'],
              ['состояние',d.slips?0:1,d.slips?'скользит':'держится']];
    return [['вес вывески',d.W,'Н'],['натяжение троса T',d.T,'Н'],
            ['сжатие стержня',d.comp,'Н'],['угол растяжки',p.braceA,'°']];
  },
  graphs:[],
  presets:[
    {name:'Рычаг: уравновешен',values:{sys:'lever',m1:20,m2:30,L:4,piv:2.4,g:9.8}},
    {name:'Рычаг: перевешивает правая',values:{sys:'lever',m1:20,m2:30,L:4,piv:2.0,g:9.8}},
    {name:'Балка: груз вынесен за опору — опрокидывается',values:{sys:'beam',Lb:6,mb:40,load:300,lpos:8.5,g:9.8}},
    {name:'Балка: груз ближе к левой опоре',values:{sys:'beam',Lb:6,mb:40,load:100,lpos:2,g:9.8}},
    {name:'Лестница держится (θ=60°, μ=0.4)',values:{sys:'ladder',Ll:5,ang:60,mL:10,mMan:70,sMan:0.5,muF:0.4,g:9.8}},
    {name:'Лестница: человек слишком высоко — скользит',values:{sys:'ladder',Ll:5,ang:60,mL:10,mMan:70,sMan:0.9,muF:0.4,g:9.8}},
    {name:'Кронштейн с вывеской',values:{sys:'bracket',Lbr:1.5,mSign:25,braceA:40,g:9.8}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    let spanX,spanY,cx,cy;
    if(p.sys==='lever'){ spanX=p.L*1.5; spanY=p.L*0.9; cx=p.L/2; cy=0.3; }
    else if(p.sys==='beam'){
      /* по горизонтали учитываем груз, вынесенный за опору, по вертикали —
         стрелки сил (до 0.42·L вверх и вниз) и строку состояния под полом */
      const Lb=Math.max(p.Lb,p.lpos+0.4);
      spanX=Lb*1.35+1;
      spanY=Lb*1.2;
      cx=Lb/2; cy=0.1;
    }
    else if(p.sys==='ladder'){ const th=p.ang*Math.PI/180; spanX=Math.max(p.Ll*Math.cos(th),p.Ll*Math.sin(th))*2.2; spanY=p.Ll*1.2; cx=p.Ll*Math.cos(th)/2; cy=p.Ll*Math.sin(th)/2; }
    else { spanX=p.Lbr*2.6; spanY=p.Lbr*2.2; cx=p.Lbr*0.3; cy=0; }
    const scale=clamp(Math.min((W-70)/(spanX*PX_PER_M),(H-70)/(spanY*PX_PER_M)),0.002,30);
    return {x:cx,y:cy,scale};
  },
  draw(ctx,s,v,p){
    const d=this.solve(p), acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'),
          dang=v.c('--danger'), ink=v.c('--ink-2'), ink3=v.c('--ink-3');
    /* Масштаб стрелок сил АДАПТИВНЫЙ: самая большая сила системы получает
       стрелку в четверть характерного размера сцены. Раньше стоял жёсткий
       коэффициент 0.0022 м/Н — при грузе 300 кг (2940 Н) стрелка выходила
       длиной 6,5 м на балке длиной 6 м и уезжала далеко за экран. */
    const kF=(()=>{
      let span, forces;
      if(p.sys==='lever'){ span=p.L; forces=[d.W1,d.W2,d.N]; }
      else if(p.sys==='beam'){ span=p.Lb; forces=[d.Wb,d.Wl,d.R1,d.R2]; }
      else if(p.sys==='ladder'){ span=p.Ll; forces=[d.W,d.Wm,d.N,d.Fw,d.need]; }
      else { span=p.Lbr*2; forces=[d.W,d.T,d.comp]; }
      const Fmax=Math.max(1,...forces.map(f=>Math.abs(f)||0));
      return (span*0.42)/Fmax;                       // длиннейшая стрелка ≈ 0.42 span
    })();

    if(p.sys==='lever'){
      const rot=s.rot||0, cs=Math.cos(rot), sn=Math.sin(rot);
      // пол-ограничитель: концы стержня упираются, вечного вращения нет
      ctx.strokeStyle=v.c('--ink-3'); ctx.lineWidth=v.lw(1.5);
      const floorY=-0.62;
      ctx.beginPath(); ctx.moveTo(-0.6,floorY); ctx.lineTo(p.L+0.6,floorY); ctx.stroke();
      ctx.lineWidth=v.lw(1);
      for(let k=-0.6;k<p.L+0.6;k+=0.5){ ctx.beginPath(); ctx.moveTo(k,floorY); ctx.lineTo(k-0.25,floorY-0.25); ctx.stroke(); }
      // точки стержня, повёрнутые вокруг опоры
      const piv={x:p.piv,y:0};
      const R=(x)=>({x:piv.x+(x-piv.x)*cs, y:(x-piv.x)*sn});     // поворот точки на оси стержня
      const P0=R(0), PL=R(p.L);
      // стержень
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(4);
      ctx.beginPath(); ctx.moveTo(P0.x,P0.y); ctx.lineTo(PL.x,PL.y); ctx.stroke();
      // опора
      ctx.fillStyle=sec; ctx.beginPath();
      ctx.moveTo(piv.x,0); ctx.lineTo(piv.x-0.35,-0.6); ctx.lineTo(piv.x+0.35,-0.6); ctx.closePath(); ctx.fill();
      // грузы
      const s1=0.2+0.06*Math.cbrt(p.m1), s2=0.2+0.06*Math.cbrt(p.m2);
      // грузы наклоняются вместе со стержнем — квадрат «лежит» на плече
      const box=(cx,cy,half,col)=>{
        ctx.save(); ctx.translate(cx,cy); ctx.rotate(rot);
        ctx.fillStyle=col; ctx.fillRect(-half,0,2*half,2*half);
        ctx.strokeStyle=v.c('--ink-2'); ctx.lineWidth=v.lw(1);
        ctx.strokeRect(-half,0,2*half,2*half);
        ctx.restore();
      };
      box(P0.x,P0.y,s1,acc);
      box(PL.x,PL.y,s2,meas);
      v.label(ctx,`m₁ = ${p.m1} кг`,P0.x,P0.y,-20,-14,acc);
      v.label(ctx,`m₂ = ${p.m2} кг`,PL.x,PL.y,-20,-14,meas);
      // веса (всегда вниз)
      v.arrow(ctx,P0.x,P0.y,P0.x,P0.y-d.W1*kF,dang);
      v.arrow(ctx,PL.x,PL.y,PL.x,PL.y-d.W2*kF,dang);
      v.label(ctx,`${d.W1.toFixed(0)} Н`,P0.x,P0.y-d.W1*kF,6,-4,dang);
      v.label(ctx,`${d.W2.toFixed(0)} Н`,PL.x,PL.y-d.W2*kF,6,-4,dang);
      // дуга суммарного момента вокруг опоры
      if(!d.balanced){
        v.torqueArc(ctx,piv.x,0.1,0.7,-d.tau,d.tau>0?dang:sec);
        v.label(ctx,d.tau>0?'вращает по часовой':'против часовой',piv.x,0.9,-46,0,d.tau>0?dang:sec);
      } else {
        v.label(ctx,'РАВНОВЕСИЕ  Στ = 0',piv.x,0.9,-52,0,sec);
      }
      // подписи моментов
      v.label(ctx,`τ_л = ${(d.W1*d.a).toFixed(0)} Н·м`,piv.x-d.a*0.5,-0.7,-30,0,ink3);
      v.label(ctx,`τ_п = ${(d.W2*d.b).toFixed(0)} Н·м`,piv.x+d.b*0.5,-0.7,-30,0,ink3);
    }

    else if(p.sys==='beam'){
      const L=d.L, Lb=d.Lbeam, rot=s.rot||0;
      // при опрокидывании балка поворачивается вокруг той опоры, что ещё нагружена
      const pivX = d.tipR? 0 : L;
      const R=(x)=>({x:pivX+(x-pivX)*Math.cos(rot), y:(x-pivX)*Math.sin(rot)});
      const B0=R(0), BL=R(Lb);          // балка рисуется на всю длину, включая свес
      // пол — чтобы было видно, куда валится
      if(!d.balanced){
        ctx.strokeStyle=ink3; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1.2);
        ctx.beginPath(); ctx.moveTo(-1,-0.7); ctx.lineTo(Lb+1,-0.7); ctx.stroke(); ctx.globalAlpha=1;
      }
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(6);
      ctx.beginPath(); ctx.moveTo(B0.x,B0.y); ctx.lineTo(BL.x,BL.y); ctx.stroke();
      // отметка свеса за правой опорой
      if(Lb>L+1e-6){
        const S1=R(L), S2=R(Lb);
        ctx.strokeStyle=sec; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1);
        ctx.setLineDash([v.lw(3),v.lw(3)]);
        ctx.beginPath(); ctx.moveTo(S1.x,S1.y-0.28); ctx.lineTo(S2.x,S2.y-0.28); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha=1;
        v.label(ctx,`свес ${(Lb-L).toFixed(1)} м`,(S1.x+S2.x)/2,(S1.y+S2.y)/2,-24,22,sec);
      }
      /* Опоры стоят на месте. Подписи разведены по вертикали в МИРОВЫХ
         координатах, а не пиксельными сдвигами от одной точки: иначе на
         разных зумах строки наезжали друг на друга (см. отчёт по «грузу за
         опорой»). Реакция показывается только когда она положительна —
         опора умеет лишь подпирать. */
      [[0,d.R1],[L,d.R2]].forEach(([x,Rr])=>{
        ctx.fillStyle=Rr<0?dang:sec; ctx.beginPath();
        ctx.moveTo(x,-0.05); ctx.lineTo(x-0.3,-0.65); ctx.lineTo(x+0.3,-0.65); ctx.closePath(); ctx.fill();
        if(Rr>=0){
          v.arrow(ctx,x,0.05,x,0.05+Rr*kF,sec);
          v.label(ctx,`R = ${Rr.toFixed(0)} Н`,x,0.05+Rr*kF,-26,-8,sec);
        } else {
          // опора, с которой балка снялась: помечаем её и уводим текст вбок
          ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.6);
          ctx.beginPath(); ctx.arc(x,-0.35,0.22,0,7); ctx.stroke();
          v.label(ctx,`опора разгружена (R < 0)`,x,-0.9,-56,0,dang);
        }
      });
      // вес балки в центре (точка едет вместе с балкой)
      const Bc=R(Lb/2);   // центр тяжести — середина ПОЛНОЙ длины, включая свес
      v.arrow(ctx,Bc.x,Bc.y,Bc.x,Bc.y-d.Wb*kF,dang);
      // подпись веса — под остриём стрелки: сбоку она попадала бы на саму балку
      v.label(ctx,`вес балки ${d.Wb.toFixed(0)} Н`,Bc.x,Bc.y-d.Wb*kF,-30,14,dang);
      // груз: поворачивается вместе с балкой
      const Bg=R(p.lpos), bs=0.25;
      ctx.save(); ctx.translate(Bg.x,Bg.y); ctx.rotate(rot);
      ctx.fillStyle=acc; ctx.fillRect(-bs,0,2*bs,2*bs);
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(1); ctx.strokeRect(-bs,0,2*bs,2*bs);
      ctx.restore();
      v.label(ctx,`${p.load} кг`,Bg.x,Bg.y,10,-16,acc);
      v.arrow(ctx,Bg.x,Bg.y,Bg.x,Bg.y-d.Wl*kF,dang);
      v.label(ctx,`${d.Wl.toFixed(0)} Н`,Bg.x,Bg.y-d.Wl*kF,8,0,dang);
      // строка состояния — ниже пола, отдельным «этажом», чтобы ни с чем не пересекаться
      const yMsg=-1.35-Math.max(d.Wb,d.Wl)*kF*0.10;
      if(!d.balanced){
        v.torqueArc(ctx,pivX,0.15,0.7,d.tipR?-1:1,dang);
        v.label(ctx,'ОПРОКИДЫВАЕТСЯ: груз вынесен за опору',0,yMsg,0,0,dang);
        v.label(ctx,'опора умеет только подпирать, а не тянуть вниз',0,yMsg,0,16,ink3);
      } else {
        v.label(ctx,'равновесие: обе реакции положительны',0,yMsg,0,0,sec);
      }
    }

    else if(p.sys==='ladder'){
      const th0=d.th, rot=s.rot||0, L=p.Ll;
      const th=th0+rot;                                // при скольжении угол уменьшается (падает)
      const tx=L*Math.cos(th), ty=L*Math.sin(th);
      // пол и стена
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(-0.6,0); ctx.lineTo(tx+1.2,0); ctx.moveTo(0,-0.3); ctx.lineTo(0,ty+1.2); ctx.stroke();
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1);
      for(let k=-0.6;k<tx+1.2;k+=0.4){ ctx.beginPath(); ctx.moveTo(k,0); ctx.lineTo(k-0.2,-0.2); ctx.stroke(); }
      // лестница: две тетивы и ступеньки — по ним и видно поворот
      const ux=(tx-0)/L, uy=(0-ty)/L;             // единичный вектор вдоль лестницы
      const px=-uy, py=ux, wgap=0.13*L/5+0.06;    // нормаль и полуширина
      ctx.strokeStyle=d.slips?dang:acc; ctx.lineWidth=v.lw(3);
      for(const sgn of [1,-1]){
        ctx.beginPath();
        ctx.moveTo(0+px*wgap*sgn, ty+py*wgap*sgn);
        ctx.lineTo(tx+px*wgap*sgn, 0+py*wgap*sgn);
        ctx.stroke();
      }
      ctx.lineWidth=v.lw(1.6);
      for(let i=1;i<8;i++){
        const t=i/8, bxr=t*tx, byr=ty+t*(0-ty);
        ctx.beginPath();
        ctx.moveTo(bxr+px*wgap, byr+py*wgap);
        ctx.lineTo(bxr-px*wgap, byr-py*wgap);
        ctx.stroke();
      }
      // человек
      const hx=p.sMan*tx, hy=(1-p.sMan)*ty;
      ctx.fillStyle=meas; ctx.beginPath(); ctx.arc(hx,hy,v.lw(6),0,7); ctx.fill();
      v.label(ctx,`${p.mMan} кг`,hx,hy,10,-6,meas);
      // силы (веса вниз, реакции — от стены/пола)
      v.arrow(ctx,hx,hy,hx,hy-d.Wm*kF,dang);
      v.arrow(ctx,tx*0.5,ty*0.5,tx*0.5,ty*0.5-d.W*kF,dang);
      v.label(ctx,`вес ${d.W.toFixed(0)} Н`,tx*0.5,ty*0.5-d.W*kF,6,-4,dang);
      // реакция стены — горизонтальная, от стены
      v.arrow(ctx,0,ty,d.Fw*kF,ty,sec);
      v.label(ctx,`Fw = ${d.Fw.toFixed(0)} Н`,d.Fw*kF,ty,6,-6,sec);
      // реакция пола — вертикально вверх у основания
      v.arrow(ctx,tx,0,tx,d.N*kF,sec);
      v.label(ctx,`N = ${d.N.toFixed(0)} Н`,tx,d.N*kF,6,4,sec);
      // трение — горизонтально у основания
      v.arrow(ctx,tx,0.02,tx-d.need*kF,0.02,meas);
      v.label(ctx,`Fтр = ${d.need.toFixed(0)} Н`,tx-d.need*kF,0.02,-30,-14,meas);
      v.label(ctx,d.slips?'СКОЛЬЗИТ':'держится',tx*0.5,ty*0.5,14,18,d.slips?dang:sec);
      v.label(ctx,`θ = ${p.ang}°`,0.6,0.12,10,0,ink3);
    }

    else {                                            // кронштейн
      const Lr=p.Lbr, th=d.th, ty=Lr*Math.tan(th);
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(2);
      ctx.beginPath(); ctx.moveTo(0,-ty-0.6); ctx.lineTo(0,0.9); ctx.stroke();
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1);
      for(let k=-ty-0.6;k<0.9;k+=0.4){ ctx.beginPath(); ctx.moveTo(0,k); ctx.lineTo(-0.25,k+0.2); ctx.stroke(); }
      // стержень (сжат) и трос (натянут)
      ctx.strokeStyle=acc; ctx.lineWidth=v.lw(4);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Lr,0); ctx.stroke();
      ctx.strokeStyle=sec; ctx.lineWidth=v.lw(2.4);
      ctx.beginPath(); ctx.moveTo(Lr,0); ctx.lineTo(0,ty); ctx.stroke();
      // натяжение троса — вдоль троса от конца стержня
      const tl=Math.hypot(Lr,ty), ux=-Lr/tl, uy=ty/tl;
      v.arrow(ctx,Lr,0,Lr+ux*d.T*kF,uy*d.T*kF,sec);
      v.label(ctx,`T = ${d.T.toFixed(0)} Н`,Lr*0.5,ty*0.5,6,0,sec);
      // вывеска висит на подвесе и слегка покачивается — видно, что тело подвижно
      const bs=0.28, sw=0.12*Math.sin(s.sway||0);
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.4);
      ctx.beginPath(); ctx.moveTo(Lr,0); ctx.lineTo(Lr+0.22*Math.sin(sw),-0.22*Math.cos(sw)); ctx.stroke();
      ctx.save();
      ctx.translate(Lr,0); ctx.rotate(sw); ctx.translate(-Lr,0);
      ctx.fillStyle=meas; ctx.fillRect(Lr-bs,-0.9,2*bs,0.7);
      ctx.strokeStyle=ink; ctx.lineWidth=v.lw(1); ctx.strokeRect(Lr-bs,-0.9,2*bs,0.7);
      ctx.restore();
      v.label(ctx,`${p.mSign} кг`,Lr,-0.9,-16,-4,meas);
      v.arrow(ctx,Lr,0,Lr,-d.W*kF,dang);
      v.label(ctx,`${d.W.toFixed(0)} Н`,Lr,-d.W*kF,6,-4,dang);
      v.label(ctx,`стержень сжат: ${d.comp.toFixed(0)} Н`,Lr*0.5,0,-40,16,ink3);
    }
  }
}
});
