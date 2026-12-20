'use strict';
/* ===================== ВВЕДЕНИЕ: «ЖИВАЯ ТЕТРАДЬ» =====================
   Полминуты, шесть кадров, и каждый — настоящий расчёт, а не мультфильм:
   1. карандаш рисует маятник, и он качается: θ'' = −(g/L)·sin θ, РК4;
   2. под маятником едет лента, перо на грузе пишет x(t) = L·sin θ(t);
   3. источник догоняет свои волны: фронт, испущенный в момент tᵢ, — круг
      радиуса c(t − tᵢ) с центром там, где был источник; впереди гуще;
   4. приближение к атому: боровская орбита n = 2 рассыпается в облако
      |ψ₂₁₀|² — точки выбраны точно по распределению (r⁴e^(−r) и cos²θ),
      густота штрихов = плотность вероятности;
   5. волновой пакет налетает на барьер-линейку: уравнение Шрёдингера
      (WAVEPACKET, тот же решатель, что в сцене туннелирования);
   6. отдаление — улитка-логотип и подпись.
   Тап, клавиша или «Пропустить» закрывают. При prefers-reduced-motion
   движения нет: кадры показываются неподвижными, листаются тапом.
   Само не запускается при reduced-motion, под автоматическим браузером и
   при ссылке прямо на сцену; второй раз — только с главной.            */
const FILM={
  BEATS:[0,5.5,10.5,15.5,20.5,26,30],             // начала кадров и конец, с
  CAP:['маятник: θ″ = −(g/L)·sin θ','лента: перо на грузе пишет x(t) — почти синусоида','источник догоняет свои волны: впереди λ короче, f′ = f/(1 − v/c)',
       'электрон — не шарик на орбите: облако |ψ₂₁₀|², густота штрихов — вероятность','пакет у барьера-линейки: часть проходит насквозь','Phy.Sim — физика, которую можно потрогать'],
  el:null, cv:null, ctx:null, t:0, last:0, raf:0, still:false, k:0,

  /* ---------- расчёты ---------- */
  reset(){
    // маятник: L = 0,805 м даёт период 1,8 с
    this.pend={th:0.62,w:0,t:0,g:9.81,L:0.805};
    this.tape=[];
    // облако |ψ₂₁₀|²: r — Гамма(5,1) в единицах a₀ (сумма пяти экспонент), cos θ ∝ u², φ — равномерно
    let seed=20261220; const rnd=()=>{ seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^(seed>>>15),seed|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
    this.cloud=[];
    for(let i=0;i<2400;i++){
      let r=0; for(let k=0;k<5;k++) r-=Math.log(Math.max(1e-12,rnd()));
      const u=(rnd()<0.5?-1:1)*Math.cbrt(rnd()), s=Math.sqrt(1-u*u), ph=2*Math.PI*rnd();
      this.cloud.push([r*s*Math.cos(ph), r*u, 2*Math.PI*rnd()]);       // проекция на плоскость xz и угол на орбите
    }
    this.wp=null; this.wpT=0;
  },
  stepPend(dt){
    const p=this.pend, f=(th)=>-p.g/p.L*Math.sin(th);
    const k1t=p.w, k1w=f(p.th), k2t=p.w+dt/2*k1w, k2w=f(p.th+dt/2*k1t), k3t=p.w+dt/2*k2w, k3w=f(p.th+dt/2*k2t), k4t=p.w+dt*k3w, k4w=f(p.th+dt*k3t);
    p.th+=dt/6*(k1t+2*k2t+2*k3t+k4t); p.w+=dt/6*(k1w+2*k2w+2*k3w+k4w); p.t+=dt;
  },
  /* довести все расчёты до момента t (фиксированным шагом — кадры не влияют на физику) */
  advance(t){
    if(t<this.t-1e-9){ this.reset(); this.t=0; }
    const dt=1/240, B=this.BEATS;
    while(this.t+dt<=t+1e-9){
      this.t+=dt;
      if(this.t>1.2&&this.t<B[2]+0.6) this.stepPend(dt);
      if(this.t>=B[1]&&this.t<B[2]+0.6&&Math.round(this.t*240)%3===0) this.tape.push([this.t,this.L()*Math.sin(this.pend.th)]);
      if(this.t>=B[4]-0.3&&this.t<B[5]+0.6){
        if(!this.wp) this.wp=WAVEPACKET.make({N:512,L:40,x0:-8,sigma:1.2,E:2.6,pot:WAVEPACKET.barrier(3.2,0.3),dt:0.012});
        this.wpT+=dt*7.5; const n=Math.floor(this.wpT/0.012); if(n>0){ WAVEPACKET.step(this.wp,n); this.wpT-=n*0.012; }
      }
    }
  },
  L(){ return 3.0; },                                                      // длина нити на рисунке

  /* ---------- рисование ---------- */
  col(n,f){ try{ return (typeof css==='function'&&css(n))||f; }catch(_){ return f; } },
  font(px){ try{ return typeof sceneFont==='function'?sceneFont(px):px+'px serif'; }catch(_){ return px+'px serif'; } },
  frame(){
    const c=this.ctx, W=this.W, H=this.H, t=this.t, B=this.BEATS, P=CanvasRenderingContext2D.prototype;
    const bg=this.col('--canvas','#111'), ink=this.col('--ink','#eee'), ink3=this.col('--ink-3','#888'), blue=this.col('--accent','#6aa0ff'), red=this.col('--danger','#e06060');
    c.setTransform(this.dpr,0,0,this.dpr,0,0); c.globalAlpha=1; c.fillStyle=bg; c.fillRect(0,0,W,H);
    const S=Math.min(W,H)/10.5;                                            // пикселей на единицу рисунка
    const beatA=i=>{ const a=B[i], b=B[i+1], f=0.6; return Math.max(0,Math.min(1,(t-a+f)/f,(b+f-t)/f)); };
    const cam=(cx,cy,z)=>{ c.setTransform(this.dpr*S*z,0,0,-this.dpr*S*z,this.dpr*(W/2-cx*S*z),this.dpr*(H/2+cy*S*z)); };
    const lw=(px,z)=>px/(S*(z||1));
    const reveal=(len,f)=>{ c.setLineDash([len*f,len]); };
    const T=(str,x,y,px,color,align)=>{ c.save(); c.setTransform(this.dpr,0,0,this.dpr,0,0); c.font=this.font(px); c.fillStyle=color; c.textAlign=align||'center'; c.textBaseline='middle'; c.fillText(str,x,y); c.restore(); };

    /* 1–2. маятник и лента */
    const a12=Math.max(beatA(0),beatA(1));
    if(a12>0){
      const pan=t<B[1]?0:Math.min(1,(t-B[1])/1.2), cy=0.6-1.8*pan;
      c.save(); cam(0,cy,1); c.globalAlpha=a12; c.lineCap='round';
      const draw=Math.min(1,t/1.2), L=this.L(), th=this.pend.th, bx=L*Math.sin(th), by=3.4-L*Math.cos(th);
      c.strokeStyle=ink; c.lineWidth=lw(2.2);
      reveal(3,draw); c.beginPath(); c.moveTo(-1.5,3.4); c.lineTo(1.5,3.4); c.stroke();
      c.lineWidth=lw(1); for(let x=-1.4;x<=1.4;x+=0.25){ c.beginPath(); c.moveTo(x,3.4); c.lineTo(x+0.2,3.62); c.stroke(); }
      c.setLineDash([]); c.lineWidth=lw(1.6);
      reveal(L,Math.max(0,draw*1.6-0.4)); c.beginPath(); c.moveTo(0,3.4); c.lineTo(bx,by); c.stroke(); c.setLineDash([]);
      if(draw>0.6){ c.globalAlpha=a12*Math.min(1,(draw-0.6)/0.4); c.fillStyle=bg; c.beginPath(); c.arc(bx,by,0.32,0,7); c.fill(); c.lineWidth=lw(2); c.stroke();
        // штриховка груза: тень снизу справа — объём
        c.save(); c.beginPath(); c.arc(bx,by,0.32,0,7); c.clip(); c.lineWidth=lw(1); c.strokeStyle=ink3;
        for(let k=-0.3;k<=0.5;k+=0.07){ c.beginPath(); c.moveTo(bx+k,by-0.4); c.lineTo(bx+k+0.4,by+0.05); c.stroke(); } c.restore(); }
      // дуга размаха и скорость — синими чернилами, в масштабе ω·L
      c.globalAlpha=a12*0.8; c.strokeStyle=blue; c.lineWidth=lw(1.4);
      if(t>1.4){ const v=this.pend.w*L*0.18; c.beginPath(); c.moveTo(bx,by); c.lineTo(bx+v*Math.cos(th),by+v*Math.sin(th)); c.stroke(); }
      // лента: едет вниз, перо на грузе оставляет x(t)
      if(t>=B[1]-0.6){
        const ta=Math.min(1,(t-B[1]+0.6)/0.6), vt=0.9, y0=by-0.45;
        c.globalAlpha=a12*ta; c.strokeStyle=ink3; c.lineWidth=lw(1);
        c.beginPath(); c.moveTo(-3.3,y0); c.lineTo(-3.3,y0-9); c.moveTo(3.3,y0); c.lineTo(3.3,y0-9); c.stroke();
        for(let k=0;k<12;k++){ const yy=y0-((k*0.8+(t-B[1])*vt)%9.6); c.beginPath(); c.moveTo(-3.3,yy); c.lineTo(-3.1,yy); c.stroke(); }
        c.strokeStyle=blue; c.lineWidth=lw(1.8); c.beginPath(); let st=false;
        for(const q of this.tape){ const yy=y0-(t-q[0])*vt; if(yy<y0-9) continue; st?c.lineTo(q[1],yy):c.moveTo(q[1],yy); st=true; }
        c.stroke();
      }
      c.restore();
    }

    /* 3. Доплер: фронты от движущегося источника */
    const a3=beatA(2);
    if(a3>0){
      const t0=B[2]-0.3, tt=Math.max(0,t-t0), cs=2.2, vs=0.55*cs, Tp=0.42, sx=q=>-4+vs*q;
      const zoom=t>B[3]-1.1?1+Math.pow(Math.max(0,(t-(B[3]-1.1))/1.1),2)*9:1, fx=sx(tt);
      c.save(); cam(fx*Math.min(1,(zoom-1)/9),0,zoom); c.globalAlpha=a3; c.lineCap='round';
      for(let i=0;i*Tp<=tt;i++){ const ti=i*Tp, r=cs*(tt-ti); if(r>14) continue;
        c.strokeStyle=ink; c.globalAlpha=a3*Math.max(0.15,1-r/9); c.lineWidth=lw(1.4,zoom); c.beginPath(); c.arc(sx(ti),0,r,0,7); c.stroke(); }
      c.globalAlpha=a3; c.fillStyle=red; c.beginPath(); c.arc(fx,0,0.16/zoom,0,7); c.fill();
      if(zoom<1.5){ c.strokeStyle=red; c.lineWidth=lw(1.6,zoom); c.beginPath(); c.moveTo(fx+0.25,0); c.lineTo(fx+0.25+vs*0.5,0); c.stroke(); }
      c.restore();
    }

    /* 4. атом: орбита рассыпается в облако |ψ₂₁₀|² */
    const a4=beatA(3);
    if(a4>0){
      const tt=t-B[3]+0.6, z=1, sc=0.34;                                  // 1 a₀ = 0,34 единицы рисунка
      c.save(); cam(0,0,z); c.globalAlpha=a4;
      const orb=Math.max(0,Math.min(1,1-(tt-1.6)/1.0));
      if(orb>0){ c.strokeStyle=ink3; c.lineWidth=lw(1.2); c.globalAlpha=a4*orb; c.beginPath(); c.ellipse(0,0,4*sc,4*sc*0.35,0,0,7); c.stroke(); }
      c.globalAlpha=a4; c.fillStyle=red; c.beginPath(); c.arc(0,0,0.09,0,7); c.fill();
      const f=Math.max(0,Math.min(1,(tt-1.2)/1.8)), e=f*f*(3-2*f), d=lw(3.2);
      // сотни коротких штрихов — без карандашной дрожи (P.*): это тонирование, а не линия
      c.strokeStyle=ink; c.lineWidth=lw(1); P.beginPath.call(c);
      for(const q of this.cloud){ const o=q[2]+tt*0.9, x=(4*Math.cos(o))*(1-e)+q[0]*e, y=(4*0.35*Math.sin(o))*(1-e)+q[1]*e;
        if(Math.abs(x)>14||Math.abs(y)>14) continue; P.moveTo.call(c,x*sc-d,y*sc-d); P.lineTo.call(c,x*sc+d,y*sc+d); }
      c.globalAlpha=a4*0.85; P.stroke.call(c);
      c.restore();
    }

    /* 5. волновой пакет и барьер-линейка */
    const a5=beatA(4);
    if(a5>0&&this.wp){
      const w=this.wp, sc=0.42, base=-0.6, HS=5.5, AS=1.6;                 // 1 нм = 0,42 единицы
      c.save(); cam(0,0,1); c.globalAlpha=a5; c.lineCap='round';
      // линейка: ширина 0,3 нм в масштабе, высота — V
      const rx0=0, rx1=0.3*sc, rh=3.2*0.9;
      c.strokeStyle=ink; c.lineWidth=lw(1.6); c.strokeRect(rx0,base,Math.max(rx1,lw(5)),rh);
      c.lineWidth=lw(1); for(let k=0;k<=12;k++){ const yy=base+rh*k/12; c.beginPath(); c.moveTo(rx0,yy); c.lineTo(rx0+(k%4?0.12:0.24),yy); c.stroke(); }
      c.strokeStyle=red; c.setLineDash([lw(6),lw(4)]); c.lineWidth=lw(1.4); c.beginPath(); c.moveTo(-5.5,base+2.6*0.9); c.lineTo(5.5,base+2.6*0.9); c.stroke(); c.setLineDash([]);
      const xs=[], ys=[], rs=[]; for(let i=0;i<w.N;i++){ const x=w.x[i]; if(x<-13||x>13) continue; const q=w.re[i]*w.re[i]+w.im[i]*w.im[i]; xs.push(x*sc); ys.push(base+q*HS); rs.push(base+w.re[i]*AS); }
      // |ψ|²: штрихи с густотой = плотности вероятности
      c.strokeStyle=ink3; c.lineWidth=lw(1); P.beginPath.call(c); let acc=0, next=0.012;
      for(let i=1;i<xs.length;i++){ const dA=(ys[i]+ys[i-1]-2*base)/2*(xs[i]-xs[i-1]); acc+=dA; while(acc>=next){ P.moveTo.call(c,xs[i],base); P.lineTo.call(c,xs[i],ys[i]); next+=0.012; } }
      P.stroke.call(c);
      c.strokeStyle=ink; c.lineWidth=lw(1.8); c.beginPath(); xs.forEach((x,i)=>i?c.lineTo(x,ys[i]):c.moveTo(x,ys[i])); c.stroke();
      c.strokeStyle=blue; c.lineWidth=lw(1.1); c.globalAlpha=a5*0.8; c.beginPath(); xs.forEach((x,i)=>i?c.lineTo(x,rs[i]):c.moveTo(x,rs[i])); c.stroke();
      c.restore();
      const Tm=WAVEPACKET.prob(w,0.3,1e9)+w.lostR;
      if(t>B[4]+2.5){ c.save(); c.globalAlpha=a5; T(`прошло ${(Tm*100).toFixed(0)} % — классически было бы 0`,W/2,H/2-S*3.4,Math.round(Math.max(12,S*0.32)),blue); c.restore(); }
    }

    /* 6. улитка и подпись */
    const a6=beatA(5);
    if(a6>0){
      const tt=t-B[5]+0.6, k=Math.min(W*0.5/440,H*0.4/270), ox=W/2-(105+220)*k, oy=H/2-(185+135)*k-S*0.4;
      c.save(); c.setTransform(this.dpr*k,0,0,this.dpr*k,this.dpr*ox,this.dpr*oy); c.globalAlpha=a6;
      if(!this.snail&&typeof Path2D==='function'&&typeof SNAIL_D==='string') this.snail=new Path2D(SNAIL_D);
      if(this.snail){ const f=Math.min(1,tt/1.8); c.strokeStyle=ink; c.lineWidth=1.6/k; c.setLineDash([4200*f,4200]); c.stroke(this.snail); c.setLineDash([]);
        if(tt>1.6){ c.globalAlpha=a6*Math.min(1,(tt-1.6)/0.7); c.fillStyle=ink; c.fill(this.snail,'evenodd'); } }
      c.restore();
      if(tt>2.0){ c.save(); c.globalAlpha=a6*Math.min(1,(tt-2.0)/0.6); T('Phy.Sim',W/2,H/2+S*2.0,Math.round(Math.max(22,S*0.75)),ink); c.restore(); }
    }

    // подпись кадра — внизу слева, от руки
    const i=Math.max(0,Math.min(5,this.BEATS.findIndex((b,j)=>t>=b&&t<this.BEATS[j+1])));
    { const ca=beatA(i), px=Math.round(Math.max(12,Math.min(16,W/40))); c.save(); c.setTransform(this.dpr,0,0,this.dpr,0,0); c.font=this.font(px);
      const words=this.CAP[i].split(' '), lines=[]; let cur='';
      for(const wd of words){ const tr=cur?cur+' '+wd:wd; if(c.measureText(tr).width>W-32&&cur){ lines.push(cur); cur=wd; } else cur=tr; } if(cur) lines.push(cur);
      c.globalAlpha=ca*0.9; lines.forEach((ln,j)=>T(ln,16,H-26-(lines.length-1-j)*(px+5),px,ink3,'left')); c.restore(); }
    // ход введения: шесть точек
    c.save(); c.setTransform(this.dpr,0,0,this.dpr,0,0); for(let j=0;j<6;j++){ c.globalAlpha=j===i?0.9:0.3; c.fillStyle=ink; c.beginPath(); c.arc(W/2+(j-2.5)*14,H-10,3,0,7); c.fill(); } c.restore();
  },

  /* ---------- жизнь введения ---------- */
  open(auto){
    if(this.el) return;
    this.still=!this.motionOk();
    const el=document.createElement('div'); el.id='film'; el.className='film'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Введение');
    el.innerHTML='<canvas aria-hidden="true"></canvas><button type="button" class="film-skip">Пропустить ›</button>';
    document.body.appendChild(el); this.el=el; this.cv=el.querySelector('canvas'); this.ctx=this.cv.getContext('2d');
    if(typeof SKETCH!=='undefined'&&SKETCH.wrap) SKETCH.wrap(this.ctx);
    this.size(); this.reset(); this.t=0; this.k=0;
    this._rs=()=>{ this.size(); if(this.still) this.render(); }; addEventListener('resize',this._rs);
    this._key=e=>{ if(e.key==='Escape'||e.key===' '||e.key==='Enter'){ e.preventDefault(); this.tap(); } }; addEventListener('keydown',this._key);
    el.addEventListener('click',e=>{ if(e.target.closest('.film-skip')) this.close(); else this.tap(); });
    try{ LS.set('filmSeen',1); }catch(_){}
    if(this.still){ this.showStill(0); return; }
    this.last=0; const loop=(ms)=>{ if(!this.el) return;
      const dt=this.last?Math.min(0.1,(ms-this.last)/1000):0; this.last=ms; const t=this.t+dt;
      if(t>=this.BEATS[6]){ this.close(); return; }
      this.advance(t); this.t=t; this.frame(); this.raf=requestAnimationFrame(loop); };
    this.raf=requestAnimationFrame(loop);
  },
  /* без движения: каждый кадр — в своём итоговом виде, тап листает */
  showStill(k){ this.k=k; const ends=[4.8,9.8,14.2,19.8,25.3,29.6]; this.reset(); this.t=0; this.advance(ends[k]); this.t=ends[k]; this.frame(); },
  tap(){ if(this.still){ if(this.k>=5) this.close(); else this.showStill(this.k+1); } else this.close(); },
  render(){ this.frame(); },
  size(){ const r=this.el.getBoundingClientRect(); this.W=Math.max(1,r.width); this.H=Math.max(1,r.height); this.dpr=Math.min(2,window.devicePixelRatio||1);
    this.cv.width=Math.round(this.W*this.dpr); this.cv.height=Math.round(this.H*this.dpr); },
  close(){
    const el=this.el; if(!el) return; this.el=null; cancelAnimationFrame(this.raf);
    removeEventListener('resize',this._rs); removeEventListener('keydown',this._key);
    el.classList.add('out'); setTimeout(()=>el.remove(),350);
  },
  /* настройка «Анимации»: «Все» — движение всегда, «Спокойные» и «Выключены» —
     неподвижные кадры, «Как в системе» — по prefers-reduced-motion */
  motionOk(){
    const m=typeof prefGet==='function'?prefGet('motion'):'auto';
    if(m==='full') return true; if(m==='calm'||m==='off') return false;
    try{ return !matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){ return true; }
  },
  /* сама — только при первом запуске, после заставки */
  maybeAuto(){
    try{
      if(LS.get('filmSeen',0)) return;
      if(navigator.webdriver) return;
      if(typeof prefGet==='function'&&prefGet('intro')===false) return;
      if(!this.motionOk()) return;
      if(/[?&#](sim|topic|t|s)=/.test(location.search+location.hash)) return;
    }catch(_){ return; }
    let n=0; const wait=setInterval(()=>{ if(!document.getElementById('splash')||++n>60){ clearInterval(wait); this.open(true); } },200);
  }
};
globalThis.FILM=FILM;
if(typeof window!=='undefined') window.addEventListener('load',()=>setTimeout(()=>FILM.maybeAuto(),50));
