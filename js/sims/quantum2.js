'use strict';
/* =============================================================================
   КВАНТОВАЯ МЕХАНИКА: ИЗМЕРЕНИЕ (3.1.0)

   Две сцены о том, что отличает квантовую механику от волн и частиц по
   отдельности:
     • двухщелевой опыт с одиночными электронами — каждый оставляет одну
       точку, а картина из тысяч точек интерференционная; узнали, через какую
       щель прошёл электрон, — интерференция пропала;
     • опыт Штерна — Герлаха — пучок атомов в неоднородном магнитном поле
       расщепляется на два пятна, а не размазывается полосой; последовательные
       магниты показывают, что измерение меняет состояние.

   Случайность здесь настоящая: каждое попадание разыгрывается по
   вероятности, которую даёт теория, генератором с зерном — поэтому две
   одинаковые настройки дают одинаковую картину, а статистика сходится к
   теории так, как в опыте.
   ============================================================================= */
const КВ2={
  rnd(s){ s.seed=(Math.imul(s.seed^(s.seed>>>15),2246822507)+0x9e3779b9)|0;
    return ((s.seed>>>0)%1000003)/1000003; },
  sinc(x){ return Math.abs(x)<1e-9 ? 1 : Math.sin(x)/x; }
};

Object.assign(SIMS,{
/* ================== ДВУХЩЕЛЕВОЙ ОПЫТ С ОДИНОЧНЫМИ ЭЛЕКТРОНАМИ ================= */
slits1:{
  title:'Двухщелевой опыт: электроны по одному',
  schema:true,
  hudAware:true,
  params:[
    {key:'E',label:'Энергия электронов E',unit:'эВ',min:5,max:300,step:5,default:50},
    {key:'d',label:'Расстояние между щелями d',unit:'нм',min:100,max:1500,step:10,default:400},
    {key:'a',label:'Ширина щели a',unit:'нм',min:20,max:300,step:5,default:80},
    {key:'L',label:'Расстояние до экрана L',unit:'м',min:0.2,max:2,step:0.1,default:1},
    {key:'open',label:'Щели',type:'select',default:'both',
     options:[{v:'both',t:'Открыты обе'},{v:'left',t:'Только верхняя'},{v:'right',t:'Только нижняя'}]},
    {key:'which',label:'Детектор «через какую щель»',type:'check',default:false},
    {key:'rate',label:'Электронов в секунду',min:1,max:400,step:1,default:60},

    {type:'group',label:'Показывать'},
    {key:'theory',label:'Теоретическая кривая |ψ|²',type:'check',default:true},
    {key:'hist',label:'Гистограмма попаданий',type:'check',default:true},

    {type:'group',label:'Остановка таймера'},
    {key:'Nstop',label:'Когда попаданий станет (0 — выкл)',min:0,max:20000,step:100,default:0}
  ],
  h:6.62607015e-34, me:9.1093837015e-31, e:1.602176634e-19,
  /* длина волны де Бройля λ = h/√(2meE), в нм */
  lam(p){ return this.h/Math.sqrt(2*this.me*p.E*this.e)*1e9; },
  /* ширина полосы на экране Δx = λL/d и половина центрального максимума
     огибающей λL/a — в миллиметрах */
  fringe(p){ return this.lam(p)*p.L/p.d*1e3; },
  envelope(p){ return this.lam(p)*p.L/p.a*1e3; },
  /* интенсивность на экране в точке x (мм); малые углы: sin θ ≈ x/L */
  I(p,x){
    const s=x*1e-3/p.L, λ=this.lam(p);
    const env=Math.pow(КВ2.sinc(Math.PI*p.a*s/λ),2);
    if(p.open!=='both' || p.which) return env;         // одна щель или известен путь — без интерференции
    return env*Math.pow(Math.cos(Math.PI*p.d*s/λ),2);
  },
  X(p){ return 1.5*this.envelope(p); },               // полуширина экрана, мм: центральный максимум огибающей и половина соседних
  BINS:120,
  init(p){ return {t:0,seed:20260926,hits:[],bins:new Array(this.BINS).fill(0),полёт:[],копилка:0,__stop:null}; },
  step(s,dt,p){
    s.t+=dt;
    s.копилка+=dt*p.rate;
    const X=this.X(p);
    while(s.копилка>=1){
      s.копилка-=1;
      // точка на экране — отбором по |ψ|² (максимум равен 1 в центре)
      let x, охр=0;
      do{ x=(КВ2.rnd(s)*2-1)*X; } while(КВ2.rnd(s)>this.I(p,x) && ++охр<400);
      const y=КВ2.rnd(s);                              // высота вдоль щели — равномерно
      const щель = p.open==='left'?1 : p.open==='right'?-1 : (КВ2.rnd(s)<0.5?1:-1);
      s.полёт.push({x,y,щель,t:0});
      if(s.полёт.length>60) { const q=s.полёт.shift(); this.засчитать(s,q,X); }
    }
    const скорость=Math.max(1.6,p.rate/30);               // при частом счёте летят быстрее, чтобы долетать
    for(const q of s.полёт) q.t+=dt*скорость;
    while(s.полёт.length && s.полёт[0].t>=1) this.засчитать(s,s.полёт.shift(),X);
    if(p.Nstop>0 && s.hits.length>=p.Nstop){ s.__stop=`Попаданий: ${s.hits.length}. Сравните гистограмму с кривой |ψ|²`; }
  },
  засчитать(s,q,X){
    s.hits.push(q); if(s.hits.length>20000) s.hits.shift();
    const b=Math.floor((q.x+X)/(2*X)*this.BINS); if(b>=0&&b<this.BINS) s.bins[b]++;
  },
  anchors(s,p){ return [{x:0,y:0}]; },
  readouts(s,p){
    return [['попало на экран',s.hits.length,'электронов'],
      ['длина волны де Бройля λ = h/√(2mE)',this.lam(p)*1e3,'пм'],
      ['ширина полосы Δx = λL/d',this.fringe(p),'мм'],
      ['первый ноль огибающей λL/a',this.envelope(p),'мм'],
      ['полос в центральном максимуме ≈ 2d/a',p.open==='both'&&!p.which?2*p.d/p.a:NaN, p.open==='both'&&!p.which?'':'— интерференции нет'],
      ['путь известен',p.which?1:0, p.which?'да — картина двух щелей без полос':'нет']];
  },
  graphs:[],
  presets:[
    {name:'Обе щели: полосы из отдельных точек',values:{open:'both',which:false,rate:60,E:50,d:400,a:80}},
    {name:'Быстро набрать 5000 попаданий',values:{open:'both',which:false,rate:400,Nstop:5000}},
    {name:'Детектор включён — полосы исчезают',values:{open:'both',which:true,rate:200}},
    {name:'Одна щель — только огибающая',values:{open:'left',which:false,rate:200}},
    {name:'Медленные электроны — шире полосы',values:{open:'both',which:false,E:10,rate:200}}
  ],
  fit(p,vp){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    const scale=clamp(Math.min((W-20)/(11.2*PX_PER_M),(H-20)/(8.2*PX_PER_M)),0.002,30);
    return {x:0.4,y:0,scale};
  },
  draw(ctx,s,v,p){
    const acc=v.c('--accent'), meas=v.c('--measure'), dang=v.c('--danger'), ink=v.c('--ink-2'), ink3=v.c('--ink-3'), line=v.c('--line');
    const X=this.X(p), H=3.6;                          // экран — по вертикали от −H до H
    const Y=x=>x/X*H;                                  // миллиметры экрана → сцена
    const src=-5, wall=-2.2, scr=1.8;
    // пушка
    ctx.fillStyle=ink; ctx.fillRect(src-0.5,-0.3,0.5,0.6);
    v.label(ctx,`электроны, E = ${p.E} эВ`,src-0.5,-0.3,0,16,ink3);
    // стенка со щелями (на сцене щели раздвинуты условно, 0,7 — «d»)
    const ys=0.7, wa=0.18;
    ctx.fillStyle=ink3;
    ctx.fillRect(wall-0.08,-H,0.16,H-ys-wa); ctx.fillRect(wall-0.08,-ys+wa,0.16,2*(ys-wa)); ctx.fillRect(wall-0.08,ys+wa,0.16,H-ys-wa);
    if(p.open==='left') ctx.fillRect(wall-0.08,-ys-wa,0.16,2*wa);
    if(p.open==='right') ctx.fillRect(wall-0.08,ys-wa,0.16,2*wa);
    v.label(ctx,`d = ${p.d} нм, a = ${p.a} нм`,wall,-H,-50,16,ink3);
    if(p.which){                                        // детектор у щелей
      for(const y of [ys,-ys]){ ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.arc(wall+0.35,y,0.16,0,7); ctx.stroke(); }
      v.label(ctx,'детектор: какая щель',wall+0.35,ys,-60,-18,dang);
    }
    // летящие электроны: до стенки прямо, потом к точке попадания
    for(const q of s.полёт){
      const yh=Y(q.x), sl=q.щель*ys;
      let x,y;
      if(q.t<0.5){ const u=q.t/0.5; x=src+(wall-src)*u; y=sl*u; }
      else { const u=(q.t-0.5)/0.5; x=wall+(scr-wall)*u; y=sl+(yh-sl)*u; }
      ctx.fillStyle=p.which?dang:acc; ctx.beginPath(); ctx.arc(x,y,v.lw(2.6),0,7); ctx.fill();
    }
    // экран с точками попаданий
    ctx.fillStyle=v.c('--panel-2'); ctx.fillRect(scr,-H,1.1,2*H);
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1); ctx.strokeRect(scr,-H,1.1,2*H);
    ctx.fillStyle=ink; ctx.globalAlpha=Math.max(0.25,Math.min(0.9,300/Math.max(1,s.hits.length)*2));
    const r=v.lw(1.3);
    for(let i=Math.max(0,s.hits.length-8000);i<s.hits.length;i++){ const q=s.hits[i]; ctx.fillRect(scr+0.05+q.y*1.0-r/2,Y(q.x)-r/2,r,r); }
    ctx.globalAlpha=1;
    v.label(ctx,`экран: ${s.hits.length} точек`,scr,H,0,-10,ink);
    // гистограмма и теория — справа от экрана, столбики вбок
    const gx=scr+1.3, gw=2.6;
    let mx=0; for(const b of s.bins) if(b>mx) mx=b;
    if(p.hist && mx>0){
      ctx.fillStyle=acc; ctx.globalAlpha=.45;
      const bh=2*H/this.BINS;
      s.bins.forEach((b,i)=>{ if(b) ctx.fillRect(gx,-H+i*bh,gw*b/mx,bh*0.9); });
      ctx.globalAlpha=1;
    }
    if(p.theory){
      /* Кривая в тех же единицах, что столбики: ожидаемое число попаданий в
         корзину = N·I(x)/ΣI по центрам корзин. Пока точек нет — в полный рост. */
      let S=0; for(let i=0;i<this.BINS;i++) S+=this.I(p,-X+2*X*(i+0.5)/this.BINS);
      const N=s.hits.length, n=400;
      ctx.strokeStyle=dang; ctx.lineWidth=v.lw(1.6); ctx.beginPath();
      for(let i=0;i<=n;i++){ const x=-X+2*X*i/n, I=this.I(p,x);
        const w = mx>0 ? gw*(N*I/S)/mx : gw*I;
        i?ctx.lineTo(gx+Math.min(w,gw*1.2),Y(x)):ctx.moveTo(gx+Math.min(w,gw*1.2),Y(x)); }
      ctx.stroke();
      v.label(ctx,'|ψ|² — теория',gx+gw,H,-80,-10,dang);
    }
    // масштаб экрана
    v.label(ctx,`±${X.toFixed(2)} мм`,scr+1.1,-H,4,10,ink3);
    const Δ=this.fringe(p);
    if(p.open==='both'&&!p.which) v.label(ctx,`полосы через Δx = λL/d = ${Δ.toFixed(3)} мм`,wall,H,-40,-10,ink);
    else v.label(ctx,p.which?'путь известен — интерференции нет':'одна щель — только огибающая',wall,H,-40,-10,dang);
  }
},

});
