'use strict';
/* ===================== ВОЛНОВОЙ ПАКЕТ: УРАВНЕНИЕ ШРЁДИНГЕРА =====================
   Одномерное нестационарное уравнение для электрона
       iħ ∂ψ/∂t = −(ħ²/2m) ∂²ψ/∂x² + V(x) ψ
   в единицах, удобных атомным масштабам: x — нм, энергия — эВ, время —
   ħ/эВ (0,658 фс). Тогда ħ²/2m = C = 0,0381 эВ·нм², и уравнение
       i ∂ψ/∂τ = −C ∂²ψ/∂x² + V ψ.

   Метод — расщепление по Стрэнгу (split-operator):
       ψ(τ+Δ) = e^{−iVΔ/2} · F⁻¹ e^{−iCk²Δ} F · e^{−iVΔ/2} ψ(τ).
   Каждый множитель — поворот фазы, поэтому шаг унитарен при любом Δ:
   нормировка сохраняется до ошибок округления. Кинетическая часть точна
   (в импульсном представлении), ошибка O(Δ³) на шаг — только от того,
   что V и p не коммутируют.

   Края расчётной области поглощают (маска плавно гасит ψ у границ), иначе
   пакет вышел бы с другой стороны: БПФ делает область кольцом. Что
   поглотилось, учитываем отдельно слева и справа — так прошедшая доля
   считается и после того, как пакет ушёл за край.

   Физика здесь, отрисовка — в сценах (tunnel) и во введении.            */
const WAVEPACKET={
  C:0.0380998212,          // ħ²/2mₑ, эВ·нм²
  TU:0.6582119569,         // ħ/эВ в фемтосекундах

  /* БПФ по основанию 2 на месте; inv — обратное (с делением на N) */
  fft(re,im,inv){
    const n=re.length;
    for(let i=1,j=0;i<n;i++){ let bit=n>>1; for(;j&bit;bit>>=1) j^=bit; j^=bit;
      if(i<j){ let t=re[i]; re[i]=re[j]; re[j]=t; t=im[i]; im[i]=im[j]; im[j]=t; } }
    for(let len=2;len<=n;len<<=1){
      const ang=(inv?2:-2)*Math.PI/len, wr=Math.cos(ang), wi=Math.sin(ang), h=len>>1;
      for(let i=0;i<n;i+=len){ let cr=1, ci=0;
        for(let k=0;k<h;k++){ const a=i+k, b=a+h, xr=re[b]*cr-im[b]*ci, xi=re[b]*ci+im[b]*cr;
          re[b]=re[a]-xr; im[b]=im[a]-xi; re[a]+=xr; im[a]+=xi;
          const t=cr*wr-ci*wi; ci=cr*wi+ci*wr; cr=t; } }
    }
    if(inv){ for(let i=0;i<n;i++){ re[i]/=n; im[i]/=n; } }
  },

  /* Прямоугольный барьер высоты V на [0, a]. Ячейки на краях берут V по
     доле перекрытия, иначе ширина барьера в 2–3 ячейки округлялась бы. */
  barrier(V,a){ return (x0,x1)=>{ const o=Math.max(0,Math.min(x1,a)-Math.max(x0,0)); return V*o/(x1-x0); }; },

  /* o: {N, L, x0, sigma, E, pot(xa,xb)→V, dt, absorb} — всё в нм, эВ, ħ/эВ */
  make(o){
    const N=o.N||2048, L=o.L||40, dx=L/N, dt=o.dt||0.016, C=this.C;
    const w={N,L,dx,dt,tau:0,re:new Float64Array(N),im:new Float64Array(N),
      vr:new Float64Array(N),vi:new Float64Array(N),kr:new Float64Array(N),ki:new Float64Array(N),
      V:new Float64Array(N),mask:new Float64Array(N),x:new Float64Array(N),lostL:0,lostR:0,
      k0:Math.sqrt(Math.max(o.E,1e-6)/C),sigma:o.sigma||1.5,E:o.E};
    for(let i=0;i<N;i++){ const x=-L/2+(i+0.5)*dx; w.x[i]=x;
      w.V[i]=o.pot?o.pot(x-dx/2,x+dx/2):0;
      const ph=-w.V[i]*dt/2; w.vr[i]=Math.cos(ph); w.vi[i]=Math.sin(ph);
      const k=2*Math.PI*(i<N/2?i:i-N)/L, pk=-C*k*k*dt; w.kr[i]=Math.cos(pk); w.ki[i]=Math.sin(pk);
      // поглощающие края: последние 12 % с каждой стороны, гладкий спад
      const edge=(L/2-Math.abs(x))/(L*0.12); w.mask[i]=o.absorb===false||edge>=1?1:Math.pow(Math.sin(Math.PI/2*Math.max(0,edge)),0.125);
    }
    // гауссов пакет: |ψ|² — нормальное распределение с σ, средний импульс ħk₀
    const s=w.sigma; let nn=0;
    for(let i=0;i<N;i++){ const d=w.x[i]-o.x0, g=Math.exp(-d*d/(4*s*s)); w.re[i]=g*Math.cos(w.k0*w.x[i]); w.im[i]=g*Math.sin(w.k0*w.x[i]); nn+=g*g*dx; }
    nn=1/Math.sqrt(nn); for(let i=0;i<N;i++){ w.re[i]*=nn; w.im[i]*=nn; }
    return w;
  },
  /* n шагов Стрэнга; соседние полушаги V склеены в один */
  step(w,n){
    const {N,re,im,vr,vi,kr,ki,mask}=w, half=N>>1;
    for(let s=0;s<n;s++){
      for(let i=0;i<N;i++){ const a=re[i]*vr[i]-im[i]*vi[i], b=re[i]*vi[i]+im[i]*vr[i]; re[i]=a; im[i]=b; }
      this.fft(re,im,false);
      for(let i=0;i<N;i++){ const a=re[i]*kr[i]-im[i]*ki[i], b=re[i]*ki[i]+im[i]*kr[i]; re[i]=a; im[i]=b; }
      this.fft(re,im,true);
      for(let i=0;i<N;i++){ const a=re[i]*vr[i]-im[i]*vi[i], b=re[i]*vi[i]+im[i]*vr[i]; re[i]=a; im[i]=b; }
      // поглощение у краёв: что исчезло, записываем на свою сторону
      let lL=0, lR=0;
      for(let i=0;i<N;i++){ const m=mask[i]; if(m<1){ const p=re[i]*re[i]+im[i]*im[i]; re[i]*=m; im[i]*=m;
        const lost=p*(1-m*m)*w.dx; if(i<half) lL+=lost; else lR+=lost; } }
      w.lostL+=lL; w.lostR+=lR; w.tau+=w.dt;
    }
  },
  prob(w,xa,xb){ let p=0; for(let i=0;i<w.N;i++){ const x=w.x[i]; if(x>=xa&&x<xb) p+=w.re[i]*w.re[i]+w.im[i]*w.im[i]; } return p*w.dx; },
  norm(w){ return this.prob(w,-Infinity,Infinity); },
  /* средняя энергия ⟨H⟩: кинетическая в импульсном представлении + ⟨V⟩ */
  energy(w){
    const N=w.N, re=Float64Array.from(w.re), im=Float64Array.from(w.im); let ek=0, ev=0, n=0;
    for(let i=0;i<N;i++){ const p=w.re[i]*w.re[i]+w.im[i]*w.im[i]; ev+=w.V[i]*p; n+=p; }
    this.fft(re,im,false);
    let nk=0; for(let i=0;i<N;i++){ const k=2*Math.PI*(i<N/2?i:i-N)/w.L, p=re[i]*re[i]+im[i]*im[i]; ek+=this.C*k*k*p; nk+=p; }
    return ek/nk+ev/n;
  },
  /* точная прозрачность прямоугольного барьера для плоской волны с энергией E */
  Tplane(E,V,a){
    const C=this.C; if(E<=0) return 0;
    if(Math.abs(E-V)<1e-9){ const k=Math.sqrt(E/C); return 1/(1+k*k*a*a/4); }
    if(E<V){ const K=Math.sqrt((V-E)/C), sh=Math.sinh(K*a); return 1/(1+V*V*sh*sh/(4*E*(V-E))); }
    const q=Math.sqrt((E-V)/C), sn=Math.sin(q*a); return 1/(1+V*V*sn*sn/(4*E*(E-V)));
  },
  /* прозрачность для гауссова пакета: T(E(k)), усреднённая по его
     импульсному распределению |φ(k)|² ∝ exp(−(k−k₀)²/(2σₖ²)), σₖ = 1/(2σ) */
  Tpacket(E,V,a,sigma){
    const C=this.C, k0=Math.sqrt(E/C), sk=1/(2*sigma); let num=0, den=0;
    for(let i=-400;i<=400;i++){ const k=k0+sk*8*i/400, g=Math.exp(-(k-k0)*(k-k0)/(2*sk*sk)); den+=g; if(k>0) num+=g*this.Tplane(C*k*k,V,a); }
    return num/den;
  }
};
globalThis.WAVEPACKET=WAVEPACKET;
