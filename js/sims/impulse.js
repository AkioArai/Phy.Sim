/* ===================== ИМПУЛЬС СИЛЫ =====================
   Один и тот же мяч одновременно ударяется в две стенки: жёсткую (сверху)
   и мягкий мат (снизу). Скорость отскока одна и та же, значит, одинаково
   и изменение импульса, и площадь под графиком силы F(t). Отличаются
   форма импульса: у жёсткой стенки сила огромная и короткая, у мата —
   малая и долгая. На этом стоят подушки безопасности, каски и маты.

   Модель контакта (Walton — Braun): при сжатии сила F = k·δ, при разгрузке
   стенка «пружинит» жёстче, k/e², начиная с остаточной вмятины
   δ₀ = δmax(1 − e²). Сила непрерывна, начинается и кончается нулём, а
   скорость отскока ровно e·v₀. Всё решается аналитически:
       ω = √(k/m),  δmax = v₀/ω,  Fmax = v₀√(mk),
       время контакта τ = π(1 + e)/(2ω),  ∫F dt = (1 + e)·m·v₀.
   Время в сцене — миллисекунды: секунда сцены растянута так, чтобы удар
   о мат длился около полутора секунд. */
Object.assign(SIMS,{
impact:{
  title:'Импульс силы: удар о жёсткую стенку и о мат',
  timeUnit:'мс',
  params:[
    {key:'m', label:'Масса мяча m',unit:'кг',min:0.05,max:5,step:0.01,default:0.45},
    {key:'v0',label:'Скорость перед ударом v₀',unit:'м/с',min:1,max:30,step:0.5,default:10},
    {key:'e', label:'Коэффициент восстановления e',min:0.1,max:1,step:0.05,default:0.8},
    {type:'group',label:'Стенки'},
    {key:'k1',label:'Жёсткость стенки k₁',unit:'кН/м',min:5,max:500,step:5,default:200},
    {key:'k2',label:'Жёсткость мата k₂',unit:'кН/м',min:0.2,max:20,step:0.1,default:2},
    {type:'group',label:'Показывать'},
    {key:'forces',label:'Силу удара',type:'check',default:true},
    {key:'area',  label:'График F(t) с площадью над стенками',type:'check',default:true}
  ],
  /* Удар о стенку жёсткости k (кН/м): всё в СИ, время в секундах. */
  hit_(p,k){
    const K=k*1000, w=Math.sqrt(K/p.m), dm=p.v0/w, e=p.e;
    const t1=Math.PI/(2*w), tau=t1*(1+e);
    return {K,w,dm,d0:dm*(1-e*e),t1,tau,wu:w/e,Fm:p.v0*Math.sqrt(p.m*K)};
  },
  /* Состояние дорожки в момент t (с): вдавливание δ, скорость v (к стенке +), сила F. */
  trackOf(p,k,t){
    const u=this.hit_(p,k);
    if(t<0) return {δ:p.v0*t,v:p.v0,F:0,contact:false,uu_: u};
    if(t<=u.t1) return {δ:u.dm*Math.sin(u.w*t),v:p.v0*Math.cos(u.w*t),F:u.K*u.dm*Math.sin(u.w*t),contact:true,uu_: u};
    if(t<=u.tau){ const τ=t-u.t1, A=u.dm-u.d0;
      return {δ:u.d0+A*Math.cos(u.wu*τ),v:-A*u.wu*Math.sin(u.wu*τ),F:u.Fm*Math.cos(u.wu*τ),contact:true,uu_: u}; }
    return {δ:u.d0-p.e*p.v0*(t-u.tau),v:-p.e*p.v0,F:0,contact:false,uu_: u,after:true};
  },
  /* Поле тетради: F(t) о стенку и о мат. Площади под кривыми равны:
     ∫F dt = m v₀ (сжатие) + e m v₀ (отскок) = (1 + e) m v₀. */
  margin(s,p){
    const F=NB.fmt, u1=this.hit_(p,p.k1), u2=this.hit_(p,p.k2), J=(1+p.e)*p.m*p.v0;
    const T=u2.tau*1000*1.05, tn=s.t/1000;
    const part=k=>{ const r=[]; const t1=Math.min(tn,T/1000); if(t1<=0) return r;
      for(let i=0;i<=80;i++){ const t=t1*i/80; r.push([t*1000,this.trackOf(p,k,t).F/1000]); } return r; };
    return { lines:[
      {t:`J = (1 + e) m v₀ = ${F(1+p.e)}·${F(p.m)}·${F(p.v0)} = ${F(J)} Н·с`,c:'theory'},
      {t:`стенка: τ = ${F(u1.tau*1000)} мс, F_max = ${F(u1.Fm)} Н`,c:'live'},
      {t:`мат:    τ = ${F(u2.tau*1000)} мс, F_max = ${F(u2.Fm)} Н`,c:'live'},
      {t:`F_max·τ почти одинаково: удар мягче — дольше`,c:'ink'}],
      plots:[{title:'сила удара F(t), кН — площадь одна и та же',xl:'t, мс',x0:0,x1:T,y0:0,y1:u1.Fm/1000*1.05,
        series:[{pts:part(p.k1),kind:'live'},{pts:part(p.k2),kind:'live'},
          {f:t=>this.trackOf(p,p.k1,t/1000).F/1000,kind:'theory'},{f:t=>this.trackOf(p,p.k2,t/1000).F/1000,kind:'theory'}]}]};
  },
  startAt(p){ return 0.5*this.hit_(p,p.k2).tau; },           // мяч подлетает полудлительность удара о мат
  init(p){ return {t:-this.startAt(p)*1000,event:null,__stop:null}; },
  step(s,dt,p){
    if(s.event) return;
    const τ2=this.hit_(p,p.k2).tau*1000, slow=τ2/1.6;      // мс физического времени на секунду сцены
    s.t+=dt*slow;
    const end=τ2+this.startAt(p)*1000*1.4;
    if(s.t>=end){ s.t=end; s.event={type:'end',t:s.t};
      s.__stop=`Оба удара закончились: импульс силы одинаков, ${((1+p.e)*p.m*p.v0).toFixed(2)} Н·с`; }
  },
  readouts(s,p){
    const t=s.t/1000, a=this.trackOf(p,p.k1,t), b=this.trackOf(p,p.k2,t);
    return [['t',s.t,'мс'],
      ['импульс мяча до удара m·v₀',p.m*p.v0,'кг·м/с'],
      ['стенка: сила F₁',a.F,'Н'],
      ['стенка: импульс силы ∫F₁dt',p.m*(p.v0-a.v),'Н·с'],
      ['стенка: время удара τ₁',a.uu_.tau*1000,'мс'],
      ['мат: сила F₂',b.F,'Н'],
      ['мат: импульс силы ∫F₂dt',p.m*(p.v0-b.v),'Н·с'],
      ['мат: время удара τ₂',b.uu_.tau*1000,'мс'],
      ['скорость мяча (к стенке +)',a.v,'м/с']];
  },
  graphs:[
    {label:'F(t) — сила удара: стенка и мат',unit:'Н',series:['F₁ стенка','F₂ мат'],
     get(s,p){ const t=s.t/1000; return [SIMS.impact.trackOf(p,p.k1,t).F,SIMS.impact.trackOf(p,p.k2,t).F]; }},
    {label:'p(t) — импульс мяча: меняется на одну и ту же величину',unit:'кг·м/с',series:['p₁','p₂'],
     get(s,p){ const t=s.t/1000; return [p.m*SIMS.impact.trackOf(p,p.k1,t).v,p.m*SIMS.impact.trackOf(p,p.k2,t).v]; }}
  ],
  presets:[
    {name:'Футбольный мяч: бетон и мат',values:{m:0.45,v0:10,e:0.8,k1:200,k2:2}},
    {name:'Пластилин: почти не отскакивает',values:{m:0.45,v0:10,e:0.1,k1:200,k2:2}},
    {name:'Упругий мяч: отскок с той же скоростью',values:{m:0.45,v0:10,e:1,k1:200,k2:2}},
    {name:'Человек в машине: руль и подушка',values:{m:5,v0:15,e:0.3,k1:500,k2:5}},
    {name:'Мат в сто раз мягче: сила в десять раз меньше',values:{m:1,v0:8,e:0.6,k1:200,k2:2}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-30)/(2.3*PX_PER_M),(H-30)/(3.1*PX_PER_M)),0.002,30);
    return {x:-0.62,y:0.62,scale};
  },
  anchors(s,p){ return [{x:0,y:0.75},{x:0,y:-0.35}]; },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), sec=v.c('--second'), meas=v.c('--measure'), dang=v.c('--danger'),
          ink=v.c('--ink'), ink2=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const cf=v.c('--f-norm')||acc;
    const t=s.t/1000, R=clamp(0.11*Math.cbrt(p.m/0.45),0.06,0.22);
    const u1=this.hit_(p,p.k1), u2=this.hit_(p,p.k2), Fup=Math.max(u1.Fm,u2.Fm);
    const road=[{y:0.75,k:p.k1,uu_:u1,name_:'жёсткая стенка',colOf:dang},{y:-0.35,k:p.k2,uu_:u2,name_:'мат',colOf:acc}];
    for(const [i,d] of road.entries()){
      const s2=this.trackOf(p,d.k,t), y=d.y;
      // пол дорожки
      ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(-1.7,y-R-0.02); ctx.lineTo(0.45,y-R-0.02); ctx.stroke();
      let face_=0;
      if(i===0){ // жёсткая стенка: штриховка, мяч сплющивается сам
        ctx.fillStyle=ink3; ctx.globalAlpha=.25; ctx.fillRect(0,y-R-0.12,0.18,2*R+0.24); ctx.globalAlpha=1;
        ctx.strokeStyle=ink2; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.moveTo(0,y-R-0.12); ctx.lineTo(0,y+R+0.12); ctx.stroke();
        const sz=s2.contact?Math.max(0,s2.δ):(s2.after?0:0);
        const rx=Math.max(R*0.4,R-sz/2), cx=Math.min(-rx,s2.δ-R+sz/2);
        ctx.fillStyle=d.colOf; ctx.globalAlpha=.22; ctx.beginPath(); ctx.ellipse(cx,y,rx,R*(1+0.5*sz/R*0.5),0,0,7); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=d.colOf; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.ellipse(cx,y,rx,R*(1+0.5*sz/R*0.5),0,0,7); ctx.stroke();
        face_=cx+rx;
      } else { // мат: вминается мат, мяч остаётся круглым
        const L=0.32, vm=s2.contact?Math.max(0,s2.δ):(s2.after?u2.d0*Math.exp(-(t-u2.tau)/(u2.tau*2)):0);
        ctx.fillStyle=ink3; ctx.globalAlpha=.25; ctx.fillRect(L,y-R-0.12,0.12,2*R+0.24); ctx.globalAlpha=1;
        ctx.fillStyle=d.colOf; ctx.globalAlpha=.14;
        const well=()=>{ ctx.bezierCurveTo(0,y-R,vm,y-R*0.75,vm,y); ctx.bezierCurveTo(vm,y+R*0.75,0,y+R,0,y+R+0.12); };
        ctx.beginPath(); ctx.moveTo(L,y-R-0.12); ctx.lineTo(0,y-R-0.12); well(); ctx.lineTo(L,y+R+0.12); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=d.colOf; ctx.lineWidth=v.lw(1.4);
        ctx.beginPath(); ctx.moveTo(0,y-R-0.12); well(); ctx.stroke();
        const cx=Math.min(s2.δ,vm)-R;
        ctx.fillStyle=d.colOf; ctx.globalAlpha=.22; ctx.beginPath(); ctx.arc(cx,y,R,0,7); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=d.colOf; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(cx,y,R,0,7); ctx.stroke();
        face_=cx+R;
      }
      v.label(ctx,d.name_+` · k = ${d.k} кН/м`,-1.65,y+R+0.12,0,-8,ink2);
      const vv=s2.v, stt=vv>0?'→':'←';
      v.label(ctx,`v = ${Math.abs(vv).toFixed(1)} м/с ${stt}`,-1.65,y,0,0,ink3);
      if(p.forces&&s2.F>1e-9){
        const L=Math.max(0.04,0.55*s2.F/Fup);
        v.arrow(ctx,face_,y,face_-L,y,cf);
        v.label(ctx,`F = ${s2.F>=1000?(s2.F/1000).toFixed(2)+' кН':s2.F.toFixed(0)+' Н'}`,face_-L,y,-8,-14,cf);
      }
    }
    /* F(t) над дорожками: два импульса, площади равны */
    if(p.area){
      const x0=-1.6, x1=0.4, y0=1.3, h=0.85, t0=-this.startAt(p), tEnd=u2.tau+this.startAt(p)*1.4;
      const X=τ=>x0+(τ-t0)/(tEnd-t0)*(x1-x0), Y=F=>y0+h*F/Fup;
      ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y0); ctx.moveTo(X(0),y0); ctx.lineTo(X(0),y0+h+0.05); ctx.stroke();
      v.label(ctx,'F(t)',X(0),y0+h+0.05,6,0,ink3);
      for(const d of road){
        const to=Math.min(t,d.uu_.tau);
        ctx.fillStyle=d.colOf; ctx.globalAlpha=.18; ctx.beginPath(); ctx.moveTo(X(0),y0);
        if(to>0) for(let i=0;i<=80;i++){ const τ=to*i/80; ctx.lineTo(X(τ),Y(this.trackOf(p,d.k,τ).F)); }
        ctx.lineTo(X(Math.max(0,to)),y0); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=d.colOf; ctx.lineWidth=v.lw(1.8); ctx.beginPath();
        for(let i=0;i<=120;i++){ const τ=d.uu_.tau*i/120; i?ctx.lineTo(X(τ),Y(this.trackOf(p,d.k,τ).F)):ctx.moveTo(X(τ),Y(0)); }
        ctx.globalAlpha=.35; ctx.stroke(); ctx.globalAlpha=1;
      }
      ctx.strokeStyle=meas; ctx.lineWidth=v.lw(1); ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(X(t),y0); ctx.lineTo(X(t),y0+h); ctx.stroke(); ctx.setLineDash([]);
      v.label(ctx,`площади равны: ∫F dt = (1 + e)·m·v₀ = ${((1+p.e)*p.m*p.v0).toFixed(2)} Н·с`,x0,y0,0,14,ink2);
    }
  }
}
});
