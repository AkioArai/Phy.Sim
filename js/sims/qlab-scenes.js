'use strict';
/* =============================================================================
   КВАНТОВАЯ ЛАБОРАТОРИЯ: сцены-стенды

   Прежние сцены квантового раздела показывали то, чего увидеть нельзя:
   «волну со стрелочкой» вместо фотона, электрон, летящий по траектории
   между щелями, облако вместо измерений. Здесь те же сцены переделаны в
   лабораторные установки: источник, детекторы, счётчики и табло, журнал
   измерений, график с погрешностями ±√N. Теория — кривая поверх данных.

   Каждая сцена сохраняет прежние параметры и показания: на них опираются
   задачи раздела и проверки физики. Новое добавлено рядом — режимы
   детектора, экспозиция, звук щелчков, кнопки на приборах.

   Раскладка: широкая (установка слева, пульт справа) и узкая (пульт под
   установкой — на телефоне стоя). Все координаты — в единицах сцены; v.text
   и v.label рисуют мимо ctx.translate, поэтому смещения раскладки
   складываются вручную.
   ============================================================================= */

/* общие кнопки и флажки лабораторных сцен */
const LAB_SOUND={key:'snd',label:'Щелчки детектора звуком',type:'check',default:false};
function labPress(s,p,wx,wy,px,py){ return LAB.onPress(s,p,wx,wy,px,py); }

/* ================== ДВУХЩЕЛЕВОЙ ОПЫТ: ЭКРАН-ДЕТЕКТОР И КАРЕТКА ================== */
(function(){
  const D=SIMS.slits1; if(!D) return;
  const oldOnes=D.params.filter(q=>q.type!=='group'||true);
  Object.assign(D,{
    title:'Двухщелевой опыт: электроны по одному',
    timeless:false,
    params:[
      {key:'E',label:'Энергия электронов E',unit:'эВ',min:5,max:300,step:5,default:50},
      {key:'d',label:'Расстояние между щелями d',unit:'нм',min:100,max:1500,step:10,default:400},
      {key:'a',label:'Ширина щели a',unit:'нм',min:20,max:300,step:5,default:80},
      {key:'L',label:'Расстояние до экрана L',unit:'м',min:0.2,max:2,step:0.1,default:1},
      {key:'open',label:'Щели',type:'select',default:'both',
       options:[{v:'both',t:'Открыты обе'},{v:'left',t:'Только верхняя'},{v:'right',t:'Только нижняя'}]},
      {key:'which',label:'Детектор «через какую щель»',type:'check',default:false},
      {key:'rate',label:'Электронов в секунду',min:1,max:400,step:1,default:60},

      {type:'group',label:'Детектор'},
      {key:'det',label:'Чем регистрируем',type:'select',default:'screen',
       options:[{v:'screen',t:'Позиционный экран: каждая точка — электрон'},{v:'scan',t:'Счётчик на каретке: снимаем точки по одной'}]},
      {key:'xd',label:'Положение каретки (от центра, % полуширины)',unit:'%',min:-100,max:100,step:1,default:0,showIf:p=>p.det==='scan'},
      LAB_SOUND,

      {type:'group',label:'Показывать'},
      {key:'theory',label:'Теория |ψ|² поверх данных',type:'check',default:true},
      {key:'hist',label:'Гистограмма попаданий',type:'check',default:true},

      {type:'group',label:'Остановка таймера'},
      {key:'Nstop',label:'Когда попаданий станет (0 — выкл)',min:0,max:20000,step:100,default:0}
    ],
    /* окно каретки — 1/40 ширины экрана; вероятность попасть в него */
    winOf(p){ return 2*this.X(p)/40; },
    Pwindow(p){
      const k=[p.E,p.d,p.a,p.L,p.open,p.which,p.xd].join('|'); if(this._pk===k) return this._pv;
      const X=this.X(p), xc=p.xd/100*X, w=this.winOf(p);
      let S=0, Sw=0; const n=2000;
      for(let i=0;i<n;i++){ const x=-X+2*X*(i+0.5)/n, I=this.I(p,x); S+=I; if(Math.abs(x-xc)<w/2) Sw+=I; }
      // за пределами экрана почти ничего нет: нормируем на видимую часть
      this._pk=k; this._pv=S>0?Sw/S:0; return this._pv;
    },
    bg:0.4,                                         // тёмный счёт всего экрана, 1/с
    init(p){ return {t:0,seed:20260926,hits:[],bins:new Array(this.BINS).fill(0),flight:[],piggy:0,
      N:0,tE:0,sch:[],path_:[0,0],__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd;
      s.t+=dt; s.tE+=dt;
      const X=this.X(p);
      if(p.det==='scan'){
        const μ=(p.rate*this.Pwindow(p)+this.bg/40)*dt, n=LAB.poisson(s,μ);
        for(let i=0;i<n;i++){ s.N++; LAB.clickOne(s,0,0); }
        if(p.which&&p.open==='both'){ const m=LAB.poisson(s,p.rate*dt); for(let i=0;i<m;i++) s.path_[LAB.rnd(s)<0.5?0:1]++; }
        return;
      }
      s.piggy+=dt*p.rate;
      while(s.piggy>=1){
        s.piggy-=1;
        let x, ochre=0;
        do{ x=(KV2.rnd(s)*2-1)*X; } while(KV2.rnd(s)>this.I(p,x) && ++ochre<400);
        const y=KV2.rnd(s);
        const slit = p.open==='left'?1 : p.open==='right'?-1 : (KV2.rnd(s)<0.5?1:-1);
        if(p.which&&p.open==='both') s.path_[slit>0?0:1]++;
        this.countIt(s,{x,y,slit: slit},X);
        LAB.clickOne(s,x,y);
      }
      // тёмный счёт экрана: случайные точки по всей площади
      const f=LAB.poisson(s,this.bg*dt);
      for(let i=0;i<f;i++){ const x=(LAB.rnd(s)*2-1)*X, y=LAB.rnd(s); this.countIt(s,{x,y,slit:0},X); }
      if(p.Nstop>0 && s.hits.length>=p.Nstop){ s.__stop=`Попаданий: ${s.hits.length}. Сравните гистограмму с кривой |ψ|²`; }
    },
    readouts(s,p){
      const out=[['попало на экран',s.hits.length,'электронов'],
        ['длина волны де Бройля λ = h/√(2mE)',this.lam(p)*1e3,'пм'],
        ['ширина полосы Δx = λL/d',this.fringe(p),'мм'],
        ['первый ноль огибающей λL/a',this.envelope(p),'мм'],
        ['полос в центральном максимуме ≈ 2d/a',p.open==='both'&&!p.which?2*p.d/p.a:NaN, p.open==='both'&&!p.which?'':'— интерференции нет'],
        ['путь известен',p.which?1:0, p.which?'да — картина двух щелей без полос':'нет']];
      if(p.det==='scan'){
        const r=s.tE>0?s.N/s.tE:0;
        out.push(['каретка: x',p.xd/100*this.X(p),'мм'],['каретка: отсчётов',s.N,''],['каретка: скорость счёта',r,'1/с'],
          ['каретка: ожидается',p.rate*this.Pwindow(p)+this.bg/40,'1/с']);
      }
      return out;
    },
    onPress:labPress,
    layout_(narrowly){ return narrowly?{ax:0,ay:4.0,px:-3.8,py:-4.1}:{ax:-4.6,ay:0,px:0.5,py:0}; },
    fit(p,vp){ return LAB.narrowly(vp)?LAB.fitted(vp,8.9,15.8,0,0):LAB.fitted(vp,17.6,7.9,-0.4,0); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), Lr=this.layout_(LAB.narrowly()), ax=Lr.ax, ay=Lr.ay, X=this.X(p);
      const H=3.3, scr=3.2;                              // экран: x = scr…scr+0.5, по высоте ±H
      const Y=x=>ay+x/X*H;                               // мм экрана → сцена
      /* ---- установка ---- */
      LAB.sourceOf(ctx,v,ax-2.9,ay,1.1,0.8,'электронная пушка');
      v.text(ctx,`E = ${p.E} эВ · ${p.rate} 1/с`,ax-3.45,ay+0.68,c.ink2,9.5,'center',true);
      LAB.beamOf(ctx,v,ax-2.85,ay,ax-0.95,ay,1.3,1.3,c.acc,0.18);
      // стенка со щелями
      const wall=ax-0.9, ys=0.55, wa=0.14;
      ctx.fillStyle=c.ink2;
      ctx.fillRect(wall-0.09,ay-H,0.18,H-ys-wa); ctx.fillRect(wall-0.07,ay-ys+wa,0.14,2*(ys-wa)); ctx.fillRect(wall-0.07,ay+ys+wa,0.14,H-ys-wa);
      if(p.open==='left') ctx.fillRect(wall-0.07,ay-ys-wa,0.14,2*wa);
      if(p.open==='right') ctx.fillRect(wall-0.07,ay+ys-wa,0.14,2*wa);
      v.text(ctx,`d = ${p.d} нм, a = ${p.a} нм`,wall,ay-H-0.3,c.ink3,9,'center');
      if(p.which&&p.open==='both'){
        for(const [k,y] of [[0,ys],[1,-ys]]){
          LAB.rectOf(ctx,wall+0.15,ay+y-0.16,0.42,0.32,LAB.px(3)); ctx.fillStyle=c.dang; ctx.globalAlpha=.85; ctx.fill(); ctx.globalAlpha=1;
          v.text(ctx,String(s.path_[k]),wall+0.75,ay+y,c.dang,9,'left',true); }
        v.text(ctx,'датчики пути',wall+0.36,ay+ys+0.42,c.dang,9,'center');
      }
      // между щелью и экраном — ничего не рисуем: путь электрона не наблюдается
      v.text(ctx,'путь не наблюдается',(wall+ax+scr)/2-0.2,ay+H+0.25,c.ink3,9,'center');
      if(p.det==='screen'){
        // позиционно-чувствительный экран: микроканальная пластина и люминофор
        ctx.fillStyle=c.panel2; ctx.fillRect(ax+scr,ay-H,0.55,2*H); ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.2); ctx.strokeRect(ax+scr,ay-H,0.55,2*H);
        { const nb=s.bins.length, mx=Math.max(1,...s.bins), hb=2*H/nb; ctx.fillStyle=c.acc; ctx.globalAlpha=.55;
          for(let i=0;i<nb;i++) if(s.bins[i]) ctx.fillRect(ax+scr+0.62,ay-H+i*hb,0.9*s.bins[i]/mx,hb*0.85); ctx.globalAlpha=1; }
        const r=v.lw(1.4), alpha=Math.max(0.35,Math.min(0.95,600/Math.max(1,s.hits.length)));
        ctx.fillStyle=c.meas; ctx.globalAlpha=alpha;
        for(let i=Math.max(0,s.hits.length-9000);i<s.hits.length;i++){ const q=s.hits[i]; ctx.fillRect(ax+scr+0.04+q.y*0.47-r/2,Y(q.x)-r/2,r,r); }
        ctx.globalAlpha=1;
        // вспышки последних попаданий
        if(s.sch) for(const q of s.sch){ const age=s.t-q.t; if(age<0||age>0.2) continue;
          ctx.strokeStyle=c.meas; ctx.globalAlpha=1-age/0.2; ctx.lineWidth=v.lw(1.4);
          const R=0.04+0.1*age/0.2; ctx.strokeRect(ax+scr+0.04+q.y*0.47-R,Y(q.x)-R,2*R,2*R); }
        ctx.globalAlpha=1;
        v.text(ctx,'экран-детектор',ax+scr+0.27,ay+H+0.25,c.ink3,9,'center');
        v.text(ctx,`±${X.toFixed(2)} мм`,ax+scr+0.27,ay-H-0.3,c.ink3,9,'center');
      } else {
        // рельс каретки и сам счётчик в окне xd
        ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.4);
        ctx.beginPath(); ctx.moveTo(ax+scr+0.6,ay-H); ctx.lineTo(ax+scr+0.6,ay+H); ctx.stroke();
        for(let k=-4;k<=4;k++){ const yy=ay+k/4*H; ctx.beginPath(); ctx.moveTo(ax+scr+0.6,yy); ctx.lineTo(ax+scr+0.75,yy); ctx.stroke(); }
        const yc=Y(p.xd/100*X), hw=Math.max(0.05,this.winOf(p)/X*H/2);
        ctx.fillStyle=c.ink; ctx.fillRect(ax+scr,yc-0.32,0.55,0.64);
        const lit=s.sch&&s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.08;
        ctx.fillStyle=lit?c.meas:c.canvas; ctx.fillRect(ax+scr-0.04,yc-hw,0.08,2*hw);
        v.text(ctx,`x = ${(p.xd/100*X).toFixed(3)} мм`,ax+scr+0.3,yc+0.5,c.ink2,9,'center',true);
        v.text(ctx,'счётчик на каретке',ax+scr+0.3,ay+H+0.25,c.ink3,9,'center');
      }
      /* ---- пульт ---- */
      const px=Lr.px, py=Lr.py;
      LAB.meter(ctx,v,px,py+0.95,7.6,2.65,p.det==='scan'?'счётчик каретки':'экран: счёт попаданий');
      const N=p.det==='scan'?s.N:s.hits.length, r=s.tE>0?N/s.tE:0;
      // верхний ряд ниже края прибора: на телефоне подпись прибора иначе налезает на подписи табло
      LAB.displayOf(ctx,v,px+0.25,py+2.12,3.5,0.66,String(N),{unitOf_:'отсчётов N'});
      LAB.displayOf(ctx,v,px+3.95,py+2.12,3.4,0.66,s.tE.toFixed(1),{unitOf_:'экспозиция, с'});
      LAB.displayOf(ctx,v,px+0.25,py+1.15,7.1,0.66,`${r.toFixed(2)} ± ${(Math.sqrt(Math.max(N,1))/Math.max(s.tE,1e-9)).toFixed(2)}`,{unitOf_:'скорость N/t ± √N/t, 1/с'});
      const logName='slits1:'+[p.E,p.d,p.a,p.L,p.open,p.which].join('|');
      const log=LAB.journalOf(logName);
      if(p.det==='scan'){
        LAB.buttonOf(ctx,v,px,py+0.2,2.55,0.55,'Записать точку',(s,p)=>{ if(s.tE<=0) return;
          LAB.recordIt(logName,{x:p.xd/100*SIMS.slits1.X(p),y:s.N/s.tE,σ:Math.sqrt(Math.max(s.N,1))/s.tE}); s.N=0; s.tE=0; });
        LAB.buttonOf(ctx,v,px+2.65,py+0.2,2.3,0.55,'Сбросить счёт',(s)=>{ s.N=0; s.tE=0; });
        LAB.buttonOf(ctx,v,px+5.05,py+0.2,2.55,0.55,'Очистить журнал',()=>LAB.clearIt(logName));
      } else {
        LAB.buttonOf(ctx,v,px,py+0.2,3.7,0.55,'Очистить экран',(s)=>{ s.hits.length=0; s.bins.fill(0); s.tE=0; s.path_=[0,0]; });
        if(3.8*ppm()>=150) v.text(ctx,'каждая точка — один электрон',px+5.6,py+0.47,c.ink3,9,'center');
      }
      // график
      if(p.det==='scan'){
        const ymax=Math.max(1,...log.map(q=>q.y+q.σ),p.theory?(p.rate*this.Pwindow(Object.assign({},p,{xd:0}))+0.01)*1.15:0);
        const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:3.55,x0:-X,x1:X,y0:0,y1:ymax*1.08,xl:'x каретки, мм',yl:'N/t, 1/с',name_:`журнал: ${log.length} точек`});
        if(p.theory) LAB.curveOf(ctx,v,M,-X,X,x=>p.rate*this.Pwindow(Object.assign({},p,{xd:x/X*100}))+this.bg/40,c.dang,true,160);
        LAB.pointsOf(ctx,v,M,log,c.acc);
        const xn=M.X(p.xd/100*X); ctx.strokeStyle=c.ink3; ctx.globalAlpha=.5; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(xn,M.y); ctx.lineTo(xn,M.y+M.h); ctx.stroke(); ctx.globalAlpha=1;
        if(!log.length) v.text(ctx,'двигайте каретку и записывайте точки',M.x+M.w/2,M.y+M.h/2,c.ink3,9.5,'center');
      } else if(p.hist){
        const nb=40, b=new Array(nb).fill(0), w=2*X/nb;
        for(const q of s.hits){ const i=Math.floor((q.x+X)/w); if(i>=0&&i<nb) b[i]++; }
        const mx=Math.max(4,...b.map(n=>n+Math.sqrt(n)));
        const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:3.55,x0:-X,x1:X,y0:0,y1:mx*1.08,xl:'x на экране, мм',yl:'попаданий',name_:'распределение по экрану ± √N'});
        LAB.cols(ctx,v,M,b,-X,w,c.acc,0.35);
        LAB.pointsOf(ctx,v,M,b.map((n,i)=>({x:-X+(i+0.5)*w,y:n,σ:Math.sqrt(n)})),c.acc,2.2);
        if(p.theory){
          let S=0; for(let i=0;i<nb;i++) S+=this.I(p,-X+(i+0.5)*w);
          const Nr=s.hits.length; LAB.curveOf(ctx,v,M,-X,X,x=>Nr>0?Nr*this.I(p,x)/S:0,c.dang,false,300);
        }
      }
    }
  });
})();

/* ================== ФОТОЭФФЕКТ: ФОТОЭЛЕМЕНТ, ПИКОАМПЕРМЕТР, ПОСТОЯННАЯ ПЛАНКА ================== */
(function(){
  const D=SIMS.photoeffect; if(!D) return;
  Object.assign(D,{
    title:'Фотоэффект: опыт Столетова',
    timeless:false,
    params:[
      {key:'metal',label:'Металл катода (работа выхода)',type:'select',default:'na',
       options:[{v:'cs',t:'Цезий — 2,14 эВ'},{v:'na',t:'Натрий — 2,28 эВ'},
                {v:'zn',t:'Цинк — 4,3 эВ'},{v:'pt',t:'Платина — 5,65 эВ'}]},
      {key:'lam', label:'Длина волны света λ (монохроматор)',unit:'нм',min:150,max:900,step:5,default:400},
      {key:'inten',label:'Интенсивность света',unit:'%',min:0,max:100,step:5,default:60},
      {key:'U',label:'Напряжение на аноде U (минус — тормозит)',unit:'В',min:-5,max:5,step:0.05,default:1},

      {type:'group',label:'Журнал'},
      {key:'plot',label:'Что строим',type:'select',default:'IU',
       options:[{v:'IU',t:'Вольт-амперная характеристика I(U)'},{v:'Uf',t:'Запирающее напряжение от частоты: U₃(f) → h'}]},

      {type:'group',label:'Показывать'},
      {key:'graph',label:'Теория поверх данных',type:'check',default:true},
      {key:'ladder',label:'Лестница энергий hf = W₀ + Eмакс',type:'check',default:false}
    ],
    /* Поток фотонов через монохроматор при 100 % — 2·10⁹ в секунду. Квантовый
       выход η растёт от нуля у красной границы и выходит на 5 %: так ведут
       себя настоящие фотокатоды. Ток насыщения — единицы-десятки пикоампер. */
    Φ100:2e9,
    η(p){ const d=this.Emax(p); return d>0?0.05*(1-Math.exp(-d/0.5)):0; },
    Isat_pA(p){ return this.Φ100*p.inten/100*this.η(p)*this.e*1e12; },
    noiseGain:0.03,                                        // шум усилителя пикоамперметра, пА
    gateOf:0.25,                                         // время усреднения, с
    init(p){ return {t:0,seed:12345,measOf:0,sigmaMeas:0,piggy:0,sch:[],__stop:null}; },
    step(s,dt,p){
      s.t+=dt; s.piggy+=dt;
      if(s.piggy>=this.gateOf){ s.piggy-=this.gateOf;
        const I=this.Isat_pA(p)*this.frac(p);             // пА
        const n=I*1e-12/this.e*this.gateOf;                // электронов за ворота
        const Nn=LAB.poisson(s,n);
        s.measOf=Nn*this.e/this.gateOf*1e12+this.noiseGain*LAB.gaussOf(s);
        s.sigmaMeas=Math.hypot(Math.sqrt(Math.max(n,1))*this.e/this.gateOf*1e12,this.noiseGain);
      }
    },
    readouts(s,p){
      const E=this.Ephot(p), W0=this.W0(p), Em=this.Emax(p), ok=Em>0;
      const out=[['длина волны λ',p.lam,'нм'],
        ['частота f = c/λ',this.freq(p)/1e14,'·10¹⁴ Гц'],
        ['энергия фотона E = hf',E,'эВ'],
        ['работа выхода W₀',W0,'эВ'],
        ['красная граница λ₀ = hc/W₀',this.lam0(p),'нм'],
        ['есть ли фотоэффект',ok?1:0, ok?'да: hf > W₀':'нет: фотон слабее работы выхода']];
      if(ok) out.push(['максимальная энергия Eмакс = hf − W₀',Em,'эВ'],
          ['задерживающее напряжение U = Eмакс/e',this.Ustop(p),'В'],
          ['скорость электрона √(2Eмакс/m)',Math.sqrt(2*Em*this.e/9.1093837e-31)/1e6,'·10⁶ м/с']);
      out.push(['напряжение на аноде',p.U,'В'],
        ['ток, доля от насыщения',this.frac(p)*100, ok?'%':'% — электронов нет'],
        ['пикоамперметр: ток I',s.measOf,'пА'],
        ['поток фотонов',this.Φ100*p.inten/100,'1/с'],
        ['квантовый выход катода',this.η(p)*100,'%']);
      return out;
    },
    onPress:labPress,
    narrowly(W,H){ return (W||460)<1.05*(H||320); },
    layout_(narrowly){ return narrowly?{ax:0,ay:3.9,px:-3.9,py:-4.3}:{ax:-4.5,ay:0,px:0.6,py:0}; },
    fit(p,vp){
      const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
      if(this.narrowly(W,H)) return ART.fitBox(vp,9.0,16.4,0,-0.25-1);
      return ART.fitBox(vp,17.8,8.2,-0.3,0);
    },
    logName(p){ return 'photoeffect:'+p.plot+(p.plot==='IU'?':'+[p.metal,p.lam,p.inten].join('|'):':'+p.metal); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), nd=typeof CW!=='undefined'&&this.narrowly(CW,CH), Lr=this.layout_(nd), ax=Lr.ax, ay=Lr.ay;
      const E=this.Ephot(p), W0=this.W0(p), Em=this.Emax(p), light=ART.colorLambda(p.lam);
      /* ---- установка: лампа → монохроматор → фотоэлемент, под ним цепь ---- */
      const cx=ax+2.0, cy=ay+1.55, R=1.3, xc=cx-0.85, xa=cx+0.75, yw=ay-1.75, frac=this.frac(p);
      LAB.sourceOf(ctx,v,ax-2.9,cy,1.1,0.9,'ртутная лампа');
      LAB.beamOf(ctx,v,ax-2.85,cy,ax-2.2,cy,0.22,0.22,c.ink3,0.3);
      LAB.meter(ctx,v,ax-2.2,cy-0.5,1.6,1.0,'');
      ctx.fillStyle=light; ctx.fillRect(ax-2.05,cy-0.35,0.22,0.7);
      v.text(ctx,`${p.lam} нм`,ax-0.75,cy,c.ink,10.5,'right',true);
      v.text(ctx,'монохроматор',ax-1.4,cy+0.75,c.ink3,9,'center');
      if(p.inten>0) LAB.beamOf(ctx,v,ax-0.6,cy,xc,cy,0.32,0.9,light,0.15+0.45*p.inten/100);
      // колба фотоэлемента
      ctx.fillStyle=c.panel2; ctx.globalAlpha=.35; ctx.beginPath(); ctx.arc(cx,cy,R,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.5); ctx.beginPath(); ctx.arc(cx,cy,R,0,7); ctx.stroke();
      ctx.strokeStyle=c.ink2; ctx.lineWidth=v.lw(5); ctx.beginPath(); ctx.arc(xc+0.75,cy,0.8,Math.PI*0.7,Math.PI*1.3); ctx.stroke();
      ctx.lineWidth=v.lw(3); ctx.beginPath(); ctx.moveTo(xa,cy-0.55); ctx.lineTo(xa,cy+0.55); ctx.stroke();
      v.text(ctx,'K',xc-0.05,cy+0.8,c.ink3,9.5,'center',true); v.text(ctx,'A',xa,cy+0.8,c.ink3,9.5,'center',true);
      // фотоэлектроны: часть долетает до анода, остальных разворачивает тормозящее поле
      if(Em>0 && p.inten>0){ const n=9;
        for(let i=0;i<n;i++){ const ph=((s.t*0.9+i/n)%1+1)%1, yo=(i%3-1)*0.25, reach=(i+0.5)/n<frac;
          const dm=reach?1:Math.max(0.12,Math.min(0.9,(i+0.5)/n*0.9*(Em/(Em+Math.max(0,-p.U)+1e-9))));
          const k=reach?ph:dm*(1-Math.abs(2*ph-1)), x=xc+0.12+(xa-xc-0.2)*k;
          ctx.fillStyle=c.meas; ctx.globalAlpha=0.35+0.6*p.inten/100; ctx.beginPath(); ctx.arc(x,cy+yo*(1-k*0.6),LAB.px(2.6),0,7); ctx.fill(); }
        ctx.globalAlpha=1; }
      v.text(ctx,`катод: ${({cs:'цезий',na:'натрий',zn:'цинк',pt:'платина'})[p.metal]} · W₀ = ${String(W0).replace('.',',')} эВ`,cx,cy+R+0.3,c.ink2,9.5,'center');
      // цепь: катод — источник — пикоамперметр — анод
      const wire=c.ink2;
      const ca=cx-0.85, cb=cx-0.35, mx=cx+0.7, mr=0.32, yb=cy-R-0.2, xl=cx-1.7, xr=cx+1.7;
      ART.wire(ctx,v,[[xc,cy-0.45],[xc,yb],[xl,yb],[xl,yw],[ca,yw]],wire);
      ART.wire(ctx,v,[[cb,yw],[mx-mr,yw]],wire);
      ART.wire(ctx,v,[[mx+mr,yw],[xr,yw],[xr,yb],[xa,yb],[xa,cy-0.55]],wire);
      if(p.U>=0) ART.cell(ctx,v,cb,yw,ca,yw,{side:-1}); else ART.cell(ctx,v,ca,yw,cb,yw,{side:-1});
      ART.meterSym(ctx,v,mx,yw,'pA','',{r:mr});
      // табло слева от фотоэлемента
      LAB.displayOf(ctx,v,ax-3.9,ay-1.2,3.0,0.72,(p.U>0?'+':'')+p.U.toFixed(2).replace('.',','),{name_:'источник U, В',color_:p.U<0?c.dang:undefined});
      LAB.displayOf(ctx,v,ax-3.9,ay-2.6,3.0,0.72,s.measOf.toFixed(2).replace('.',','),{name_:'пикоамперметр, пА'});
      if(p.ladder){
        const x0=ax-3.9, y0=ay-3.55, k=7.6/Math.max(6,E,W0+0.5);
        ctx.fillStyle=light; ctx.globalAlpha=.85; ctx.fillRect(x0,y0+0.55,E*k,0.3); ctx.globalAlpha=1;
        v.text(ctx,`hf = ${E.toFixed(2)} эВ`,x0+E*k+0.1,y0+0.7,c.ink2,9,'left');
        ctx.fillStyle=c.ink3; ctx.globalAlpha=.55; ctx.fillRect(x0,y0,Math.min(W0,E)*k,0.3); ctx.globalAlpha=1;
        ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1); ctx.strokeRect(x0,y0,W0*k,0.3);
        if(Em>0){ ctx.fillStyle=c.meas; ctx.fillRect(x0+W0*k,y0,Em*k,0.3); }
        v.text(ctx,Em>0?`W₀ + Eмакс = ${W0} + ${Em.toFixed(2)}`:'фотону не хватает энергии',x0+Math.max(W0,E)*k+0.1,y0+0.15,Em>0?c.ink2:c.dang,9,'left');
      } else {
        v.text(ctx,Em>0?`hf = ${E.toFixed(2)} эВ > W₀ — электроны вылетают`:`hf = ${E.toFixed(2)} эВ < W₀ — тока нет при любой яркости`,ax-3.9,ay-3.55,Em>0?c.ink3:c.dang,9.5,'left');
      }
      /* ---- пульт: журнал и график ---- */
      const px=Lr.px, py=Lr.py, log=LAB.journalOf(this.logName(p)), im=this.logName(p);
      if(p.plot==='IU'){
        LAB.buttonOf(ctx,v,px,py+3.0,3.6,0.6,'Записать I(U)',(s,p)=>LAB.recordIt(SIMS.photoeffect.logName(p),{x:p.U,y:s.measOf,σ:s.sigmaMeas}));
      } else {
        LAB.buttonOf(ctx,v,px,py+3.0,3.6,0.6,'Записать U₃ при этой f',(s,p)=>LAB.recordIt(SIMS.photoeffect.logName(p),{x:SIMS.photoeffect.freq(p)/1e14,y:-p.U,σ:0.03}));
      }
      LAB.buttonOf(ctx,v,px+3.75,py+3.0,3.85,0.6,'Очистить журнал',()=>LAB.clearIt(im));
      if(p.plot==='IU'){
        const Imax=Math.max(1,this.Isat_pA(Object.assign({},p,{inten:100}))*1.1,...log.map(q=>q.y+q.σ));
        const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:6.35,x0:-5,x1:5,y0:-0.15*Imax/4,y1:Imax,xl:'U, В',yl:'I, пА',name_:`I(U): ${log.length} точек · λ = ${p.lam} нм, ${p.inten} %`});
        if(p.graph) LAB.curveOf(ctx,v,M,-5,5,U=>this.Isat_pA(p)*this.frac(p,U),c.dang,true,300);
        LAB.pointsOf(ctx,v,M,log,c.acc);
        ctx.fillStyle=c.meas; const X0=M.X(p.U), Y0=M.Y(s.measOf); ctx.beginPath(); ctx.arc(X0,Y0,LAB.px(4),0,7); ctx.fill();
        if(p.graph&&Em>0&&-Em>=-5) v.text(ctx,`−U₃ = −${Em.toFixed(2)} В`,M.X(-Em)-LAB.px(6),M.y+M.h*0.12,c.dang,9,'right');
        if(!log.length) v.text(ctx,'меняйте U и записывайте ток',M.x+M.w*0.62,M.y+M.h*0.25,c.ink3,9.5,'center');
      } else {
        const fmin=Math.min(3,...log.map(q=>q.x)), fmax=Math.max(12,...log.map(q=>q.x));
        const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:6.35,x0:fmin,x1:fmax,y0:0,y1:Math.max(3,...log.map(q=>q.y+0.3)),xl:'f, 10¹⁴ Гц',yl:'U₃, В',name_:`U₃(f): ${log.length} точек · ${({cs:'цезий',na:'натрий',zn:'цинк',pt:'платина'})[p.metal]}`});
        if(p.graph) LAB.curveOf(ctx,v,M,fmin,fmax,f=>this.h*f*1e14/this.e-W0,c.dang,true,40);
        LAB.pointsOf(ctx,v,M,log,c.acc);
        const R=LAB.lsq(log);
        if(R){ LAB.line_(ctx,v,M,R,fmin,fmax,c.acc);
          const h=R.a*this.e/1e14, σh=R.σa*this.e/1e14;
          v.text(ctx,`наклон → h = (${LAB.withErr(h*1e34,σh*1e34)})·10⁻³⁴ Дж·с`,M.x+LAB.px(6),M.y+M.h-LAB.px(10),c.acc,9.5,'left',true);
          v.text(ctx,`сдвиг → W₀ = ${LAB.withErr(-R.b,R.σb)} эВ`,M.x+LAB.px(6),M.y+M.h-LAB.px(26),c.acc,9.5,'left',true);
        } else v.text(ctx,'подберите U, при котором ток пропал, и запишите; повторите для 3–5 длин волн',M.x+M.w/2,M.y+M.h*0.55,c.ink3,9,'center');
      }
    }
  });
})();

/* ================== РАСПАД: СЧЁТЧИК ГЕЙГЕРА И ПЕРЕСЧЁТНОЕ УСТРОЙСТВО ================== */
(function(){
  const D=SIMS.decay; if(!D) return;
  Object.assign(D,{
    title:'Радиоактивный распад: счётчик Гейгера',
    params:[
      {key:'type',label:'Вид распада',type:'select',default:'alpha',
       options:[{v:'alpha',t:'Альфа-распад'},{v:'beta',t:'Бета-минус распад'},{v:'gamma',t:'Гамма-излучение'}]},
      {key:'A',label:'Массовое число A',min:4,max:238,step:1,default:238},
      {key:'Z',label:'Заряд Z',min:2,max:92,step:1,default:92},
      {key:'half',label:'Период полураспада T½',unit:'с',min:0.5,max:60,step:0.5,default:10},

      {type:'group',label:'Счётчик'},
      {key:'N0',label:'Ядер в образце в начале',min:1000,max:200000,step:1000,default:20000},
      {key:'r',label:'Расстояние от образца до окна',unit:'см',min:0.5,max:20,step:0.5,default:2},
      {key:'gate',label:'Время одного счёта',unit:'с',min:0.5,max:10,step:0.5,default:1},
      {key:'bg',label:'Фон помещения',type:'check',default:true},
      LAB_SOUND,

      {type:'group',label:'Показывать'},
      {key:'curve',label:'Теория поверх данных',type:'check',default:true},
      {key:'atoms',label:'Схема превращения ядра',type:'check',default:true},
      {key:'logy',label:'Логарифмическая шкала счёта',type:'check',default:false}
    ],
    bgSpeed:0.4,                                         // фон, 1/с
    tauDead:2e-4,                                         // мёртвое время счётчика, с
    /* Эффективность: телесный угол окна (радиус 1 см) и вероятность, что
       частица в трубке ионизует газ. α тормозится в воздухе за ~4 см,
       γ счётчик Гейгера почти не замечает. */
    effective(p){
      const R=1, Ω=0.5*(1-p.r/Math.sqrt(p.r*p.r+R*R));
      const inner={alpha:p.r<=4?0.95:0,beta:0.9,gamma:0.012}[p.type];
      return Ω*inner;
    },
    activity(p,t){ return this.lam(p)*p.N0*this.frac(p,t); },
    init(p){ return {t:0,seed:4242,rowsOf:[],vOf:0,capOf:0,total:0,sch:[],event:null,__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd;
      s.t+=dt; s.capOf+=dt;
      const μ=this.activity(p,s.t)*this.effective(p)+(p.bg?this.bgSpeed:0);
      const n=LAB.count_(s,μ,dt,{deadTime:this.tauDead});
      for(let i=0;i<n;i++){ s.vOf++; s.total++; if(i<6) LAB.clickOne(s,0,0); }
      if(s.capOf>=p.gate){ s.capOf-=p.gate; s.rowsOf.push({t:s.t-p.gate/2,n:s.vOf}); s.vOf=0; if(s.rowsOf.length>400) s.rowsOf.shift(); }
    },
    /* T½ по журналу: прямая по ln(n − фон) от t, веса не учитываем */
    /* T½ по журналу: счёт за интервал исправляем на мёртвое время
       (m/(1 − mτ)), вычитаем фон и проводим прямую по ln от t. Без
       поправки сильный источник «живёт» дольше: в начале счётчик
       пропускает больше частиц, чем в конце. */
    estimate(s,p){
      const fon=(p.bg?this.bgSpeed:0)*p.gate, τ=this.tauDead;
      const fixed=n=>{ const m=n/p.gate; return m*τ<0.9?m/(1-m*τ)*p.gate:n; };
      const pts=s.rowsOf.map(q=>({x:q.t,n:fixed(q.n)})).filter(q=>q.n-fon>3).map(q=>({x:q.x,y:Math.log(q.n-fon)}));
      if(pts.length<4) return null;
      const R=LAB.lsq(pts); if(!R||!(R.a<0)) return null;
      const T=-Math.LN2/R.a, σT=Math.LN2*R.σa/(R.a*R.a);
      return {T,σT};
    },
    readouts(s,p){
      const f=this.frac(p,s.t), pr=this.product(p), est=this.estimate(s,p);
      const out=[['t',s.t,'с'],
        ['вид распада',0,{alpha:'альфа',beta:'бета-минус',gamma:'гамма'}[p.type]],
        ['исходное ядро',0,`A = ${p.A}, Z = ${p.Z}`],
        ['после распада',0,`A = ${pr.A}, Z = ${pr.Z}`],
        ['вылетает',0,pr.emitted],
        ['период полураспада T½',p.half,'с'],
        ['постоянная распада λ = ln2/T½',this.lam(p),'1/с'],
        ['среднее время жизни τ = 1/λ',this.tau(p),'с'],
        ['прошло периодов полураспада',this.halves(p,s.t),''],
        ['осталось ядер',f*100,'%'],
        ['распалось',(1-f)*100,'%'],
        ['через один период останется',50,'%'],
        ['через два периода',25,'%'],
        ['через три периода',12.5,'%'],
        ['активность образца A = λN',this.activity(p,s.t),'Бк'],
        ['эффективность регистрации',this.effective(p)*100,'%'],
        ['счётчик: всего отсчётов',s.total,''],
        ['счётчик: последний счёт',s.rowsOf.length?s.rowsOf[s.rowsOf.length-1].n:NaN,`за ${p.gate} с`]];
      if(est) out.push(['измеренный T½ по счёту',est.T,`± ${est.σT.toFixed(2)} с`]);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.narrowly(vp)?LAB.fitted(vp,9,15.6,0,-0.3):LAB.fitted(vp,17.6,8.3,-0.2,0); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), nd=LAB.narrowly(), ax=nd?0:-4.5, ay=nd?3.9:0, px=nd?-3.8:0.6, py=nd?-4.1:0;
      const pr=this.product(p);
      /* ---- вверху: ядра образца (увеличено) — распавшиеся гаснут по закону 2^(−t/T½) ---- */
      const cols=10, rows=5, gx0=ax-3.9, gy0=ay+1.75, st=0.3;
      let left=0;
      for(let i=0;i<cols*rows;i++){ const u=((Math.sin(i*12.9898+p.A*0.37)*43758.5453)%1+1)%1, tDec=-p.half*Math.log2(Math.max(u,1e-9)), alive=s.t<tDec;
        if(alive) left++;
        const x=gx0+(i%cols)*st+st/2, y=gy0+Math.floor(i/cols)*st+st/2;
        ctx.beginPath(); ctx.arc(x,y,st*0.36,0,7);
        if(alive){ ctx.fillStyle=c.dang; ctx.globalAlpha=.85; ctx.fill(); ctx.globalAlpha=1; }
        else { ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1); ctx.stroke(); } }
      v.text(ctx,`ядра образца (увеличено): осталось ${left} из ${cols*rows}`,gx0,gy0+rows*st+0.3,c.ink2,9.5,'left');
      if(p.atoms){
        v.text(ctx,`${p.A},${p.Z} → ${pr.A},${pr.Z} + ${({alpha:'α',beta:'e⁻ + ν̄',gamma:'γ'})[p.type]}`,ax+3.9,gy0+1.3,c.acc,10.5,'right',true);
        v.text(ctx,`N = N₀·2^(−t/T½), T½ = ${p.half} с`,ax+3.9,gy0+0.8,c.ink3,9.5,'right');
      }
      /* ---- посередине: образец под окном счётчика Гейгера ---- */
      const ox=ax-3.0, oy=ay+0.55;
      ctx.fillStyle=c.ink2; ctx.fillRect(ox-0.7,oy-0.25,1.4,0.16);
      ctx.fillStyle=c.dang; ctx.globalAlpha=.8; ctx.fillRect(ox-0.45,oy-0.09,0.9,0.12); ctx.globalAlpha=1;
      v.text(ctx,`образец A = ${p.A}, Z = ${p.Z}`,ox,oy-0.55,c.ink3,9,'center');
      const gx=ox+0.85+p.r*0.12;
      LAB.geiger(ctx,v,gx,oy,2.6,{lit:s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.06});
      v.text(ctx,`счётчик Гейгера, окно в ${p.r} см`,gx+1.3,oy+0.5,c.ink3,9,'center');
      if(p.type==='alpha'&&p.r>4) v.text(ctx,'α не долетают: пробег в воздухе ≈ 4 см',gx+1.3,oy-0.5,c.dang,9,'center');
      if(p.type==='gamma') v.text(ctx,'γ почти не ионизуют газ: эффективность ~1 %',gx+1.3,oy-0.5,c.dang,9,'center');
      ART.wire(ctx,v,[[gx+2.6,oy],[gx+3.0,oy],[gx+3.0,ay-0.6]],c.ink3);
      /* ---- внизу: пересчётное устройство ---- */
      LAB.meter(ctx,v,ax-3.9,ay-3.75,7.8,3.15,'пересчётное устройство');
      LAB.displayOf(ctx,v,ax-3.65,ay-2.2,3.6,0.7,String(s.vOf),{name_:`идёт счёт: ${s.capOf.toFixed(1)} из ${p.gate} с`});
      LAB.displayOf(ctx,v,ax+0.15,ay-2.2,3.5,0.7,String(s.rowsOf.length?s.rowsOf[s.rowsOf.length-1].n:0),{name_:'прошлый интервал'});
      LAB.displayOf(ctx,v,ax-3.65,ay-3.5,3.6,0.62,String(s.total),{name_:'всего'});
      LAB.displayOf(ctx,v,ax+0.15,ay-3.5,3.5,0.62,s.t.toFixed(1).replace('.',',')+' с',{name_:'время'});
      /* ---- график: счёт по интервалам ---- */
      const fon=(p.bg?this.bgSpeed:0)*p.gate, ef=this.effective(p);
      const expect=t=>this.activity(p,t)*ef*p.gate/(1+this.activity(p,t)*ef*this.tauDead)+fon;
      const tmax=Math.max(p.half*5,s.t+p.gate);
      const ymax=Math.max(5,expect(0)*1.15,...s.rowsOf.map(q=>q.n+Math.sqrt(q.n)));
      const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:6.2,x0:0,x1:tmax,y0:p.logy?Math.max(0.5,fon*0.5||0.5):0,y1:ymax*1.1,logY:p.logy,
        xl:'t, с',yl:`отсчётов за ${p.gate} с`,name_:`журнал счёта: ${s.rowsOf.length} интервалов`});
      if(p.curve) LAB.curveOf(ctx,v,M,0,tmax,expect,c.dang,true,200);
      LAB.pointsOf(ctx,v,M,s.rowsOf.map(q=>({x:q.t,y:Math.max(q.n,p.logy?0.6:0),σ:Math.sqrt(Math.max(q.n,1))})),c.acc,2.6);
      if(p.bg&&p.curve){ ctx.save(); ctx.strokeStyle=c.ink3; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.lineWidth=v.lw(1);
        const Y=M.Y(fon); ctx.beginPath(); ctx.moveTo(M.x,Y); ctx.lineTo(M.x+M.w,Y); ctx.stroke(); ctx.restore();
        v.text(ctx,'фон',M.x+M.w-LAB.px(4),M.Y(fon)+LAB.px(8),c.ink3,8.5,'right'); }
      const est=this.estimate(s,p);
      v.text(ctx,est?`по наклону ln n: T½ = ${LAB.withErr(est.T,est.σT)} с`:'T½ появится после 4–5 интервалов',M.x+M.w-LAB.px(6),M.y+M.h-LAB.px(10),est?c.acc:c.ink3,9.5,'right',true);
      LAB.buttonOf(ctx,v,px,py+2.95,3.6,0.6,'Новый образец',(s)=>{ Object.assign(s,SIMS.decay.init(p)); });
      LAB.buttonOf(ctx,v,px+3.75,py+2.95,3.85,0.6,p.logy?'Шкала: линейная':'Шкала: логарифм',(s,p)=>{ p.logy=!p.logy; if(typeof renderParams==='function') renderParams(); });
    }
  });
})();

/* ================== КОМПТОН: РЕНТГЕНОВСКАЯ ТРУБКА, РАССЕИВАТЕЛЬ, КРИСТАЛЛ-СПЕКТРОМЕТР ==================
   Как у Комптона в 1923 году: монохроматический рентген падает на графит,
   под углом θ стоит кристаллический спектрометр и считает фотоны по длине
   волны. В спектре две линии: несмещённая (рассеяние на всём атоме) и
   смещённая на Δλ = λC(1 − cos θ) — на свободном электроне. Сдвиг меряют
   по положению пиков, а по нескольким углам строят Δλ от (1 − cos θ):
   наклон прямой и есть комптоновская длина λC = h/mc. */
(function(){
  const D=SIMS.compton; if(!D) return;
  Object.assign(D,{
    timeless:false,
    params:[
      {key:'lam',label:'Длина волны падающего фотона λ',unit:'пм',min:1,max:100,step:0.5,default:20},
      {key:'ang',label:'Угол рассеяния θ (поворот плеча спектрометра)',unit:'°',min:0,max:180,step:1,default:90},
      {key:'mat',label:'Рассеиватель',type:'select',default:'c',
       options:[{v:'c',t:'Графит — смещённая линия сильнее'},{v:'al',t:'Алюминий'},{v:'cu',t:'Медь — несмещённая сильнее'}]},
      LAB_SOUND,

      {type:'group',label:'Показывать'},
      {key:'bars', label:'Теория поверх данных',type:'check',default:true},
      {key:'vec',  label:'Треугольник импульсов (расчёт)',type:'check',default:false},
      {key:'graph',label:'Журнал Δλ от (1 − cos θ)',type:'check',default:true}
    ],
    w0:{c:0.25,al:0.45,cu:0.7},                             // доля несмещённой линии
    winOf(p){ return [Math.max(0.2,p.lam-2.5-0.03*p.lam), p.lam+2*this.lamC()+2.5+0.03*p.lam]; },
    σλ(p){ return 0.16+0.01*p.lam; },                     // разрешение спектрометра, пм
    speedOf(p,λ){
      const g=(x,σ)=>Math.exp(-x*x/(2*σ*σ))/(σ*Math.sqrt(2*Math.PI)), σ=this.σλ(p), w0=this.w0[p.mat||'c'];
      const th=p.ang*Math.PI/180, KN=(1+Math.cos(th)**2)/2+0.15;
      return 60*KN*(w0*g(λ-p.lam,σ)+(1-w0)*g(λ-this.lamOut(p),σ*1.3))+0.6;
    },
    init(p){ return {t:0,seed:1923,rr_:LAB.sweepOf(70),N:0,sch:[],__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt;
      const [a,b]=this.winOf(p);
      const n=LAB.sweepStep(s,s.rr_,dt,10,u=>this.speedOf(p,a+(b-a)*u));
      s.N+=n; for(let i=0;i<Math.min(n,4);i++) LAB.clickOne(s,0,0);
    },
    offsetBy(s,p){
      const [a,b]=this.winOf(p), pts=LAB.sweepPoints(s.rr_,a,b), σ=this.σλ(p), l2=this.lamOut(p);
      const p0=LAB.peakCenter(pts,p.lam-2.5*σ,p.lam+2.5*σ,0.6), p1=LAB.peakCenter(pts,l2-2.5*σ*1.3,l2+2.5*σ*1.3,0.6);
      if(!p0||!p1||s.rr_.passCount<1) return null;
      return {d:p1.x-p0.x,σ:Math.hypot(p0.σ,p1.σ)+0.02};
    },
    readouts(s,p){
      const out=[['длина волны до удара λ',p.lam,'пм'],
        ['угол рассеяния θ',p.ang,'°'],
        ['комптоновская длина λC = h/mc',this.lamC(),'пм'],
        ['сдвиг Δλ = λC(1 − cosθ)',this.dLam(p),'пм'],
        ['длина волны после λ′',this.lamOut(p),'пм'],
        ['энергия фотона до',this.Ein(p),'кэВ'],
        ['энергия фотона после',this.Eout(p),'кэВ'],
        ['энергия электрона отдачи',this.Eelectron(p),'кэВ'],
        ['проверка сохранения энергии',this.Eout(p)+this.Eelectron(p),'кэВ'],
        ['угол отдачи электрона φ (по другую сторону оси)',Math.abs(this.phiElectron(p)),'°'],
        ['импульс фотона до p = h/λ',this.pIn(p)*1e24,'·10⁻²⁴ кг·м/с'],
        ['спектрометр: отсчётов',s.N,'']];
      const sd=this.offsetBy(s,p); if(sd) out.push(['измеренный сдвиг пиков',sd.d,`± ${sd.σ.toFixed(3)} пм`]);
      return out;
    },
    /* плечо спектрометра можно тянуть мышью */
    E0(){ const L=LAB.layout_(); return [L.ax+0.2,L.ay-1.5]; },
    dragPoints(p){ const [ex,ey]=this.E0(), a=p.ang*Math.PI/180; return [{x:ex+3.0*Math.cos(a),y:ey+3.0*Math.sin(a)}]; },
    dragMove(p,idx,x,y){ const [ex,ey]=this.E0(); p.ang=clamp(Math.round(Math.atan2(Math.max(0,y-ey),x-ex)*180/Math.PI),0,180); },
    anchors(s,p){ const [ex,ey]=this.E0(); return [{x:ex,y:ey}]; },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), [ex,ey]=this.E0(), th=p.ang*Math.PI/180;
      /* ---- установка, вид сверху ---- */
      const xr=c.meas, xs=c.sec, ca=Math.cos(th), sa=Math.sin(th), Ld=3.0;
      LAB.sourceOf(ctx,v,ex-3.5,ey,1.0,0.8,'');
      v.text(ctx,'рентгеновская трубка',ex-4.0,ey-0.7,c.ink3,9,'center');
      v.text(ctx,`λ = ${String(p.lam).replace('.',',')} пм`,ex-4.0,ey+0.65,c.ink2,10,'center',true);
      ctx.fillStyle=c.ink2; ctx.fillRect(ex-2.3,ey+0.1,0.1,0.45); ctx.fillRect(ex-2.3,ey-0.55,0.1,0.45);
      LAB.beamOf(ctx,v,ex-3.45,ey,ex,ey,0.16,0.16,xr,0.55);
      LAB.beamOf(ctx,v,ex,ey,ex+3.4,ey,0.16,0.2,xr,0.18);
      ctx.fillStyle=c.ink3; ctx.fillRect(ex+3.4,ey-0.35,0.22,0.7);
      v.text(ctx,'ловушка',ex+3.5,ey-0.65,c.ink3,8.5,'center');
      // плечо спектрометра: рельс, рассеянный пучок, кристалл и счётчик в одном корпусе
      ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(4); ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(ex,ey); ctx.lineTo(ex+(Ld+0.5)*ca,ey+(Ld+0.5)*sa); ctx.stroke();
      LAB.beamOf(ctx,v,ex,ey,ex+Ld*ca,ey+Ld*sa,0.12,0.22,xs,0.5);
      { ctx.save(); ctx.translate(ex+Ld*ca,ey+Ld*sa); ctx.rotate(th);
        LAB.rectOf(ctx,0,-0.32,0.95,0.64,LAB.px(4)); ctx.fillStyle=c.panel2; ctx.fill(); ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.3); ctx.stroke();
        const lit=s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.05; ctx.fillStyle=lit?c.meas:c.ink3; ctx.fillRect(-0.03,-0.18,0.07,0.36);
        ctx.restore(); }
      const lx=ex+(Ld+1.25)*ca, ly=ey+(Ld+1.25)*sa;
      v.text(ctx,'спектрометр',lx,ly+0.15,c.ink3,9,ca<-0.3?'right':ca>0.3?'left':'center');
      // мишень и электрон отдачи
      const φ=this.phiElectron(p)*Math.PI/180, Ke=this.Eelectron(p);
      if(Ke>1e-6) ART.dashed(ctx,v,ex,ey,ex+1.5*Math.cos(φ),ey+1.5*Math.sin(φ),c.meas,.7);
      if(Ke>1e-6) v.text(ctx,'e⁻',ex+1.75*Math.cos(φ),ey+1.75*Math.sin(φ),c.meas,10,'center',true);
      ctx.fillStyle=c.ink2; ctx.fillRect(ex-0.3,ey-0.3,0.6,0.6);
      v.text(ctx,{c:'графит',al:'алюминий',cu:'медь'}[p.mat||'c'],ex,ey-0.62,c.ink2,9,'center');
      if(p.ang>0.5){ ART.arcOf(ctx,v,ex,ey,0,th,1.0,c.sec); v.text(ctx,`θ = ${p.ang}°`,ex+1.4*Math.cos(th/2),ey+1.4*Math.sin(th/2),c.sec,10.5,'center',true); }
      v.text(ctx,'плечо спектрометра можно тянуть',L.ax-3.9,L.ay-3.75,c.ink3,9,'left');
      if(p.vec){
        const O=[L.ax-3.9,L.ay+2.5], Lp=1.9, q=this.pOut(p)/this.pIn(p), A=[O[0]+Lp,O[1]], B=[O[0]+Lp*q*ca,O[1]+Lp*q*sa];
        v.text(ctx,'импульс: p⃗ = p⃗′ + p⃗ₑ',O[0],O[1]+(sa>0.3?Lp*q*sa+0.45:0.5),c.ink3,9,'left');
        v.arrow(ctx,O[0],O[1],A[0],A[1],c.dang); v.arrow(ctx,O[0],O[1],B[0],B[1],c.sec); if(Ke>1e-6) v.arrow(ctx,B[0],B[1],A[0],A[1],c.meas);
      }
      /* ---- пульт: спектр и журнал ---- */
      const px=L.px, py=L.py, [a,b]=this.winOf(p), pts=LAB.sweepPoints(s.rr_,a,b);
      const ymax=Math.max(10,...pts.map(q=>q.y+q.σ),p.bars?this.speedOf(p,p.lam)*1.05:0);
      const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:a,x1:b,y0:0,y1:ymax*1.08,xl:'λ, пм',yl:'фотонов/с',name_:`спектр под θ = ${p.ang}° · проходов ${s.rr_.passCount}`});
      if(p.bars){ LAB.curveOf(ctx,v,M,a,b,l=>this.speedOf(p,l),c.dang,true,300);
        for(const [l,t] of [[p.lam,'λ'],[this.lamOut(p),'λ′']]) v.text(ctx,t,M.X(l),M.y+M.h-LAB.px(8),c.dang,9,'center',true); }
      LAB.pointsOf(ctx,v,M,pts,c.acc,2.2);
      const xu=M.X(a+(b-a)*s.rr_.u); ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(xu,M.y); ctx.lineTo(xu,M.y+M.h); ctx.stroke();
      const sd=this.offsetBy(s,p), log=LAB.journalOf('compton');
      v.text(ctx,sd?`Δλ = ${LAB.withErr(sd.d,sd.σ)} пм`:'Δλ — после прохода',px,py-0.55,sd?c.acc:c.ink3,9.5,'left',true);
      LAB.buttonOf(ctx,v,px+3.4,py-0.85,2.2,0.55,'Записать Δλ',(s,p)=>{ const d=SIMS.compton.offsetBy(s,p); if(d) LAB.recordIt('compton',{x:1-Math.cos(p.ang*Math.PI/180),y:d.d,σ:d.σ}); });
      LAB.buttonOf(ctx,v,px+5.7,py-0.85,1.9,0.55,'Очистить',()=>LAB.clearIt('compton'));
      if(p.graph){
        const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:2,y0:0,y1:Math.max(5.5,...log.map(q=>q.y+q.σ)),xl:'1 − cos θ',yl:'Δλ, пм',name_:`журнал: ${log.length} углов`});
        if(p.bars) LAB.curveOf(ctx,v,G,0,2,x=>this.lamC()*x,c.dang,true,2);
        LAB.pointsOf(ctx,v,G,log,c.acc);
        const R=LAB.lsq(log,true);
        if(R){ LAB.line_(ctx,v,G,R,0,2,c.acc);
          const h=R.a*1e-12*this.me*this.c, σh=R.σa*1e-12*this.me*this.c;
          v.text(ctx,`λC = ${LAB.withErr(R.a,R.σa)} пм → h = (${LAB.withErr(h*1e34,σh*1e34)})·10⁻³⁴`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
        else v.text(ctx,'запишите сдвиг при 3–4 углах',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
      }
    }
  });
})();

/* ================== РЕНТГЕН: ТРУБКА И БРЭГГОВСКИЙ СПЕКТРОМЕТР ==================
   Кристалл NaCl (2d = 564 пм) поворачивается, счётчик Гейгера ходит за ним
   на угол 2φ; на угле φ отражается только λ = 2d·sin φ. Развёртка по
   углу даёт спектр: сплошной тормозной с резким краем λмин = hc/eU
   (Дуэйн — Хант) и линии Kα, Kβ (Мозли). По краю при разных U — h. */
(function(){
  const D=SIMS.xray; if(!D) return;
  Object.assign(D,{
    timeless:false,
    params:[
      {key:'U',label:'Напряжение на трубке U',unit:'кВ',min:5,max:60,step:1,default:35},
      {key:'Z',label:'Материал анода: Z',min:20,max:80,step:1,default:29},
      LAB_SOUND,
      {type:'group',label:'Журнал'},
      {key:'plot',label:'Что строим',type:'select',default:'dh',
       options:[{v:'dh',t:'λмин от 1/U (Дуэйн — Хант) → h'},{v:'mo',t:'√f линии Kα от Z (Мозли)'}]},
      {type:'group',label:'Показывать'},
      {key:'lines',label:'Характеристические линии',type:'check',default:true},
      {key:'brems',label:'Тормозное излучение и теоретическая кривая',type:'check',default:true}
    ],
    d2:564,                                              // 2d NaCl, пм
    bg:0.5,
    spd(p,λ){
      let r=this.bg;
      if(p.brems) r+=this.brem(p,λ)*0.9;
      if(p.lines&&this.linesVisible(p)){ const g=(x,σ)=>Math.exp(-x*x/(2*σ*σ));
        const σ=Math.max(0.6,0.006*this.lamKa(p)); r+=180*g(λ-this.lamKa(p),σ)+40*g(λ-this.lamKb(p),σ); }
      return r;
    },
    init(p){ return {t:0,seed:18951108,rr_:LAB.sweepOf(110),N:0,sch:[],history_:null,__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt;
      const LM=this.LMAX(p), n=LAB.sweepStep(s,s.rr_,dt,8,u=>this.spd(p,u*LM));
      s.N+=n; for(let i=0;i<Math.min(n,3);i++) LAB.clickOne(s,0,0);
    },
    /* край Дуэйна — Ханта: как в лаборатории, продолжаем прямой круто
       растущий участок спектра до пересечения с фоном */
    lambdaMin(s,p){
      if(s.rr_.passCount<1||!p.brems) return null;
      const pts=LAB.sweepPoints(s.rr_,0,this.LMAX(p)).filter(q=>q.n>0||q.y===0);
      // сглаженный максимум тормозного спектра (без линий)
      const lm=this.lamMin(p), ymax=Math.max(...pts.filter(q=>q.x<lm*2.2&&q.x>lm*1.2).map(q=>q.y),1);
      const stretch=pts.filter(q=>q.x<lm*1.8 && q.y>this.bg+0.12*ymax && q.y<0.65*ymax);
      if(stretch.length<3) return null;
      const R=LAB.lsq(stretch.map(q=>({x:q.x,y:q.y-this.bg})));
      if(!R||!(R.a>0)) return null;
      const x0=-R.b/R.a, σ=Math.hypot(R.σb/R.a,R.b*R.σa/(R.a*R.a));
      return isFinite(x0)&&x0>0?{x:x0,σ:Math.max(σ,0.3)}:null;
    },
    Kα(s,p){ if(!this.linesVisible(p)||s.rr_.passCount<1) return null; const l=this.lamKa(p), pts=LAB.sweepPoints(s.rr_,0,this.LMAX(p));
      return LAB.peakCenter(pts,l*0.96,l*1.04,this.bg); },
    readouts(s,p){
      const out=[['напряжение U',p.U,'кВ'],
        ['материал анода Z',p.Z,this.anodes[p.Z]||''],
        ['граница спектра λмин = hc/eU',this.lamMin(p),'пм'],
        ['максимальная энергия фотона',p.U,'кэВ'],
        ['линия Kα: длина волны',this.lamKa(p),'пм'],
        ['линия Kα: энергия',this.EKa(p),'кэВ'],
        ['линия Kβ: длина волны',this.lamKb(p),'пм'],
        ['есть ли характеристические линии',this.linesVisible(p)?1:0,
          this.linesVisible(p)?'да':'нет: напряжения не хватает выбить K-электрон'],
        ['фотонов в спектре',s.N,'']];
      const m=this.lambdaMin(s,p); if(m) out.push(['измеренный край λмин',m.x,`± ${m.σ.toFixed(1)} пм`]);
      const k=this.Kα(s,p); if(k) out.push(['измеренная линия Kα',k.x,`± ${k.σ.toFixed(2)} пм`]);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, LM=this.LMAX(p);
      const lambdaCur=s.rr_.u*LM, φ=Math.asin(Math.min(1,lambdaCur/this.d2));
      /* ---- установка: трубка → щели → кристалл → счётчик на 2φ ---- */
      const cx=ax+0.7, cy=ay+0.2, tx0=ax-4.0, tx1=ax-1.8;
      // рентгеновская трубка: колба, нить катода, наклонный анод
      LAB.rectOf(ctx,tx0,cy-0.75,tx1-tx0,1.5,0.6); ctx.fillStyle=c.panel2; ctx.globalAlpha=.5; ctx.fill(); ctx.globalAlpha=1; ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.4); ctx.stroke();
      ctx.strokeStyle=c.dang; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); for(let i=0;i<=8;i++){ const y=cy-0.3+i*0.075; i?ctx.lineTo(tx0+0.3+(i%2)*0.1,y):ctx.moveTo(tx0+0.3,y); } ctx.stroke();
      ctx.fillStyle=c.ink2; ctx.beginPath(); ctx.moveTo(tx1-0.55,cy-0.45); ctx.lineTo(tx1-0.2,cy-0.45); ctx.lineTo(tx1-0.2,cy+0.45); ctx.lineTo(tx1-0.75,cy+0.45); ctx.closePath(); ctx.fill();
      v.arrow(ctx,tx0+0.55,cy+0.0,tx1-0.7,cy+0.0,c.acc);
      v.text(ctx,`трубка ${p.U} кВ · анод ${this.anodes[p.Z]||''}`,(tx0+tx1)/2,cy+1.0,c.ink2,9,'center',true);
      v.text(ctx,'e⁻',tx0+0.85,cy+0.25,c.acc,9,'center');
      // пучок вниз из анода, затем через щели к кристаллу
      ctx.fillStyle=c.ink2; ctx.fillRect(ax-1.2,cy+0.1,0.1,0.45); ctx.fillRect(ax-1.2,cy-0.55,0.1,0.45);
      LAB.beamOf(ctx,v,tx1-0.2,cy,cx,cy,0.12,0.12,c.meas,0.45);
      // кристалл повёрнут на φ, счётчик — на 2φ
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(φ); ctx.fillStyle=c.acc; ctx.fillRect(-0.6,-0.08,1.2,0.16); ctx.restore();
      v.text(ctx,'кристалл NaCl',cx,cy-0.55,c.ink3,9,'center');
      const Ld=2.9, a2=2*φ;
      ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(4); ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx+(Ld+0.3)*Math.cos(a2),cy+(Ld+0.3)*Math.sin(a2)); ctx.stroke();
      LAB.beamOf(ctx,v,cx,cy,cx+Ld*Math.cos(a2),cy+Ld*Math.sin(a2),0.1,0.14,c.meas,0.45);
      LAB.detector(ctx,v,cx+Ld*Math.cos(a2),cy+Ld*Math.sin(a2),a2,{L:0.85,W:0.45,lit:s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.05});
      ART.arcOf(ctx,v,cx,cy,0,a2,1.15,c.sec);
      v.text(ctx,`2φ = ${(a2*180/Math.PI).toFixed(1).replace('.',',')}°`,cx+1.35*Math.cos(a2/2)+0.1,cy+1.35*Math.sin(a2/2),c.sec,9.5,'left',true);
      v.text(ctx,'счётчик Гейгера',cx+(Ld+0.4)*Math.cos(a2)+0.3,cy+(Ld+0.4)*Math.sin(a2)-0.6,c.ink3,9,'center');
      LAB.displayOf(ctx,v,ax-3.9,ay-3.3,3.4,0.66,String(s.N),{name_:'отсчётов'});
      LAB.displayOf(ctx,v,ax-0.2,ay-3.3,3.6,0.66,`${lambdaCur.toFixed(0)} пм`,{name_:'λ = 2d·sin φ'});
      /* ---- пульт ---- */
      const px=L.px, py=L.py, pts=LAB.sweepPoints(s.rr_,0,LM);
      const ymax=Math.max(10,...pts.map(q=>q.y+q.σ));
      const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:0,x1:LM,y0:0,y1:ymax*1.1,xl:'λ, пм',yl:'имп/с',name_:`спектр · проходов ${s.rr_.passCount}`});
      if(p.brems) LAB.curveOf(ctx,v,M,0,LM,l=>this.spd(p,l),c.dang,true,400);
      LAB.pointsOf(ctx,v,M,pts,c.acc,2);
      const xu=M.X(lambdaCur); ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(xu,M.y); ctx.lineTo(xu,M.y+M.h); ctx.stroke();
      const m=this.lambdaMin(s,p), k=this.Kα(s,p);
      if(m){ ctx.strokeStyle=c.acc; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(M.X(m.x),M.y); ctx.lineTo(M.X(m.x),M.y+M.h*0.6); ctx.stroke(); ctx.setLineDash(EMPTY_DASH);
        v.text(ctx,'λмин',M.X(m.x),M.y+M.h*0.65,c.acc,9,'center',true); }
      const log=LAB.journalOf('xray:'+p.plot);
      v.text(ctx,p.plot==='dh'?(m?`λмин = ${LAB.withErr(m.x,m.σ)} пм`:'край — после прохода'):(k?`Kα = ${LAB.withErr(k.x,k.σ)} пм`:'линии Kα нет или нет прохода'),px,py-0.55,c.acc,9.5,'left',true);
      LAB.buttonOf(ctx,v,px+3.4,py-0.85,2.2,0.55,'Записать',(s,p)=>{
        if(p.plot==='dh'){ const m=SIMS.xray.lambdaMin(s,p); if(m) LAB.recordIt('xray:dh',{x:1/p.U,y:m.x,σ:m.σ}); }
        else { const k=SIMS.xray.Kα(s,p); if(k){ const f=2.99792458e8/(k.x*1e-12); LAB.recordIt('xray:mo',{x:p.Z,y:Math.sqrt(f)/1e8,σ:Math.sqrt(f)/1e8*k.σ/k.x/2}); } } });
      LAB.buttonOf(ctx,v,px+5.7,py-0.85,1.9,0.55,'Очистить',(s,p)=>LAB.clearIt('xray:'+p.plot));
      if(p.plot==='dh'){
        const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:0.21,y0:0,y1:Math.max(80,...log.map(q=>q.y+q.σ)),xl:'1/U, 1/кВ',yl:'λмин, пм',name_:`журнал: ${log.length} напряжений`});
        LAB.pointsOf(ctx,v,G,log,c.acc);
        const R=LAB.lsq(log,true);
        if(R){ LAB.line_(ctx,v,G,R,0,0.21,c.acc); const h=R.a*1e-12*1e3*this.e/this.c, σh=R.σa*1e-12*1e3*this.e/this.c;
          v.text(ctx,`наклон hc/e → h = (${LAB.withErr(h*1e34,σh*1e34)})·10⁻³⁴ Дж·с`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
        else v.text(ctx,'запишите λмин при 3–4 напряжениях',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
      } else {
        const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:15,x1:85,y0:0,y1:Math.max(20,...log.map(q=>q.y+0.5)),xl:'Z',yl:'√f, 10⁸ Гц^½',name_:`журнал Мозли: ${log.length} анодов`});
        LAB.pointsOf(ctx,v,G,log,c.acc);
        const R=LAB.lsq(log);
        if(R){ LAB.line_(ctx,v,G,R,15,85,c.acc); v.text(ctx,`√f = a(Z − σ): экранирование σ = ${LAB.withErr(-R.b/R.a,Math.abs(R.σb/R.a))}`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
        else v.text(ctx,'меняйте анод Z и записывайте Kα',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
      }
    }
  });
})();

/* ================== СПЕКТР ВОДОРОДА: РАЗРЯДНАЯ ТРУБКА И ДИФРАКЦИОННЫЙ СПЕКТРОМЕТР ==================
   Свет газоразрядной трубки (или лампы сплошного спектра через холодный
   водород) падает на решётку 300 штрихов/мм; приёмник ходит по углу,
   sin φ = λ/d. Линии стоят там, где ΔE между уровнями даёт λ = hc/ΔE.
   По нескольким линиям строят 1/λ от (1/nf² − 1/ni²): наклон — постоянная
   Ридберга. */
(function(){
  const D=SIMS.hspectrum; if(!D) return;
  Object.assign(D,{
    timeless:false,
    params:[
      {key:'proc',label:'Опыт',type:'select',default:'emit',
       options:[{v:'emit',t:'Испускание: светится разрядная трубка'},
                {v:'absorb',t:'Поглощение: лампа сквозь холодный водород'},
                {v:'stim',t:'Вынужденное испускание: одна усиленная линия'}]},
      {key:'ni',label:'Верхний уровень выбранной линии',min:2,max:8,step:1,default:3},
      {key:'nf',label:'Нижний уровень',min:1,max:7,step:1,default:2},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'series',label:'Все линии трубки (иначе только выбранная)',type:'check',default:true},
      {key:'scale', label:'Весь диапазон 90…2000 нм (иначе видимый)',type:'check',default:false}
    ],
    dSol:3333.3,                                          // нм, 300 штрихов/мм
    rangeOf(p){ return p.scale?[90,2000]:[370,720]; },
    linesList(){ if(this._linear) return this._linear; const out=[];
      for(let lo=1;lo<=3;lo++) for(let hi=lo+1;hi<=8;hi++){ const dE=this.E(hi)-this.E(lo), l=this.h*this.c/(dE*this.e)*1e9;
        const w=Math.pow(hi*hi/(hi*hi-lo*lo),0.5)*Math.pow(1/(hi-lo),1.6)*(lo===2?1:lo===1?0.6:0.4); out.push({lo,hi,l,w}); }
      return this._linear=out; },
    sigmaL(p){ return p.scale?3.5:0.9; },
    spd(p,λ){
      const g=(x,σ)=>Math.exp(-x*x/(2*σ*σ)), σ=this.sigmaL(p), sel=this.lamNm(p);
      if(p.proc==='absorb'){
        let r=60*Math.exp(-Math.pow((λ-600)/700,2));
        for(const q of this.linesList()) if(q.lo===this.lo(p)) r*=1-0.85*g(λ-q.l,σ*1.2);
        return r+0.3;
      }
      if(p.proc==='stim') return 0.3+400*g(λ-sel,σ*0.5);
      let r=0.4;
      for(const q of this.linesList()){ if(!p.series && !(q.lo===this.lo(p)&&q.hi===this.hi(p))) continue; r+=90*q.w*g(λ-q.l,σ); }
      return r;
    },
    init(p){ return {t:0,seed:1885,rr_:LAB.sweepOf(p.scale?240:140),N:0,sch:[],__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt;
      const [a,b]=this.rangeOf(p), n=LAB.sweepStep(s,s.rr_,dt,12,u=>this.spd(p,a+(b-a)*u));
      s.N+=n; for(let i=0;i<Math.min(n,3);i++) LAB.clickOne(s,0,0);
    },
    measureIt(s,p){ const [a,b]=this.rangeOf(p), l=this.lamNm(p); if(l<a||l>b||s.rr_.passCount<1) return null;
      const pts=LAB.sweepPoints(s.rr_,a,b), w=this.sigmaL(p)*3;
      if(p.proc==='absorb'){ const inv=pts.map(q=>({x:q.x,y:Math.max(0,60*Math.exp(-Math.pow((q.x-600)/700,2))+0.3-q.y),n:q.n})); return LAB.peakCenter(inv,l-w,l+w,0); }
      return LAB.peakCenter(pts,l-w,l+w,0.4); },
    readouts(s,p){
      const hi=this.hi(p), lo=this.lo(p);
      const out=[['процесс',{emit:'спонтанное испускание',absorb:'поглощение',stim:'вынужденное испускание'}[p.proc],''],
        ['верхний уровень',hi,''],
        ['нижний уровень',lo,''],
        ['энергия верхнего',this.E(hi),'эВ'],
        ['энергия нижнего',this.E(lo),'эВ'],
        ['энергия фотона ΔE',this.dE(p),'эВ'],
        ['длина волны λ = hc/ΔE',this.lamNm(p),'нм'],
        ['по формуле Ридберга',this.lamRydberg(p),'нм'],
        ['частота',this.freq(p)/1e12,'ТГц'],
        ['серия',this.seriesName(p),''],
        ['виден ли глазом',this.visible(p)?1:0,this.visible(p)?'да':'нет'],
        ['фотонов на выходе',p.proc==='stim'?2:(p.proc==='absorb'?0:1),''],
        ['приёмник: отсчётов',s.N,'']];
      const m=this.measureIt(s,p); if(m) out.push(['измеренная λ выбранной линии',m.x,`± ${m.σ.toFixed(2)} нм`]);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, [a,b]=this.rangeOf(p), lambdaCur=a+(b-a)*s.rr_.u;
      const φ=Math.asin(Math.min(1,lambdaCur/this.dSol));
      /* ---- верх: трубка → щель → решётка → приёмник на плече ---- */
      const gx=ax+0.4, gy=ay+1.9;
      if(p.proc==='absorb'){
        LAB.sourceOf(ctx,v,ax-3.0,gy,1.0,0.7,'');
        LAB.meter(ctx,v,ax-2.8,gy-0.35,1.1,0.7,''); v.text(ctx,'H₂',ax-2.25,gy,c.ink2,10,'center',true);
        v.text(ctx,'лампа и кювета с водородом',ax-2.6,gy-0.65,c.ink3,9,'center');
      } else {
        LAB.rectOf(ctx,ax-4.0,gy-0.22,2.2,0.44,0.22); ctx.fillStyle=ART.colorLambda(p.proc==='stim'?this.lamNm(p):656); ctx.globalAlpha=.55; ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=c.ink2; ctx.lineWidth=v.lw(1.3); ctx.stroke();
        v.text(ctx,p.proc==='stim'?'резонатор с водородом':'разрядная трубка H₂',ax-2.9,gy-0.6,c.ink3,9,'center');
      }
      ctx.fillStyle=c.ink2; ctx.fillRect(ax-1.45,gy+0.08,0.1,0.4); ctx.fillRect(ax-1.45,gy-0.48,0.1,0.4);
      LAB.beamOf(ctx,v,ax-1.6,gy,gx,gy,0.12,0.12,c.ink3,0.35);
      ctx.fillStyle=c.ink2; ctx.fillRect(gx-0.05,gy-0.6,0.1,1.2);
      v.text(ctx,'решётка 300 штр/мм',gx,gy+0.9,c.ink3,9,'center');
      const Ld=3.0, col=ART.colorLambda(lambdaCur);
      LAB.beamOf(ctx,v,gx,gy,gx+Ld*Math.cos(φ),gy+Ld*Math.sin(φ),0.08,0.14,col,0.7);
      LAB.detector(ctx,v,gx+Ld*Math.cos(φ),gy+Ld*Math.sin(φ),φ,{L:0.75,W:0.42,lit:s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.05});
      ART.arcOf(ctx,v,gx,gy,0,φ,1.3,c.sec); v.text(ctx,`φ = ${(φ*180/Math.PI).toFixed(1).replace('.',',')}°`,gx+1.45,gy-0.35,c.sec,9.5,'left',true);
      /* ---- низ слева: уровни водорода и выбранный переход ---- */
      const lx0=ax-3.9, lx1=ax-0.7, ly=ay-3.4, lh=2.9, nl=this.lo(p), Yn=n=>ly+lh*(1-nl*nl/(n*n)), top=Math.max(6,this.hi(p));
      for(let n=nl;n<=top;n++){ const on=n===this.hi(p)||n===this.lo(p); ctx.strokeStyle=on?c.ink2:c.ink3; ctx.globalAlpha=on?1:0.6; ctx.lineWidth=v.lw(on?1.6:1);
        ctx.beginPath(); ctx.moveTo(lx0,Yn(n)); ctx.lineTo(lx1,Yn(n)); ctx.stroke(); ctx.globalAlpha=1;
        if(n<=nl+2||n===top) v.text(ctx,`n = ${n}`,lx1+0.12,Yn(n),on?c.ink2:c.ink3,8.5,'left'); }
      { const xa=(lx0+lx1)/2, y1=Yn(this.hi(p)), y2=Yn(this.lo(p)), cl=ART.colorLambda(this.lamNm(p));
        if(p.proc==='absorb') v.arrow(ctx,xa,y2,xa,y1,cl); else v.arrow(ctx,xa,y1,xa,y2,cl);
        v.text(ctx,`${this.hi(p)} → ${this.lo(p)}: ${this.lamNm(p).toFixed(1).replace('.',',')} нм`,xa+0.15,(y1+y2)/2,c.ink2,9,'left',true); }
      v.text(ctx,'уровни водорода Eₙ = −13,6/n² эВ',lx0,ly+lh+0.35,c.ink3,9,'left');
      LAB.displayOf(ctx,v,ax+0.9,ay-1.35,2.9,0.62,String(s.N),{name_:'отсчётов'});
      LAB.displayOf(ctx,v,ax+0.9,ay-2.75,2.9,0.62,lambdaCur.toFixed(1).replace('.',',')+' нм',{name_:'λ = d·sin φ'});
      /* ---- пульт ---- */
      const px=L.px, py=L.py, pts=LAB.sweepPoints(s.rr_,a,b), ymax=Math.max(10,...pts.map(q=>q.y+q.σ));
      const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:a,x1:b,y0:0,y1:ymax*1.1,xl:'λ, нм',yl:'имп/с',name_:`спектр · проходов ${s.rr_.passCount}`});
      // цветная полоска видимого диапазона под осью
      for(let l=Math.max(a,380);l<Math.min(b,750);l+=(b-a)/300){ ctx.fillStyle=ART.colorLambda(l); ctx.fillRect(M.X(l),M.y-LAB.px(3),Math.abs(M.X(l+(b-a)/300)-M.X(l))+LAB.px(0.5),LAB.px(3)); }
      LAB.pointsOf(ctx,v,M,pts,c.acc,p.scale?1.6:2.2);
      const xu=M.X(lambdaCur); ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(xu,M.y); ctx.lineTo(xu,M.y+M.h); ctx.stroke();
      const sel=this.lamNm(p); if(sel>=a&&sel<=b){ ctx.strokeStyle=c.dang; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(M.X(sel),M.y); ctx.lineTo(M.X(sel),M.y+M.h); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); }
      const m=this.measureIt(s,p), log=LAB.journalOf('hspectrum');
      v.text(ctx,m?`λ ${this.hi(p)}→${this.lo(p)} = ${LAB.withErr(m.x,m.σ)} нм`:(sel<a||sel>b?'линия вне диапазона: включите весь диапазон':'λ — после прохода'),px,py-0.55,m?c.acc:c.ink3,9.5,'left',true);
      LAB.buttonOf(ctx,v,px+3.6,py-0.85,2.0,0.55,'Записать',(s,p)=>{ const m=SIMS.hspectrum.measureIt(s,p); if(m){ const lo=SIMS.hspectrum.lo(p), hi=SIMS.hspectrum.hi(p);
        LAB.recordIt('hspectrum',{x:1/(lo*lo)-1/(hi*hi),y:1000/m.x,σ:1000*m.σ/(m.x*m.x)}); } });
      LAB.buttonOf(ctx,v,px+5.7,py-0.85,1.9,0.55,'Очистить',()=>LAB.clearIt('hspectrum'));
      const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:1,y0:0,y1:Math.max(3,...log.map(q=>q.y+q.σ)),xl:'1/nf² − 1/ni²',yl:'1/λ, мкм⁻¹',name_:`журнал: ${log.length} линий`});
      LAB.pointsOf(ctx,v,G,log,c.acc);
      const R=LAB.lsq(log,true);
      if(R){ LAB.line_(ctx,v,G,R,0,1,c.acc); v.text(ctx,`наклон → R = (${LAB.withErr(R.a,R.σa)})·10⁶ м⁻¹`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
      else v.text(ctx,'запишите 3–4 линии разных переходов',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
    }
  });
})();

/* ================== ДИФРАКЦИЯ ЭЛЕКТРОНОВ: ПУШКА, КРИСТАЛЛ, ЦИЛИНДР ФАРАДЕЯ ==================
   Пучок электронов с энергией eU проходит тонкий кристалл; цилиндр
   Фарадея на поворотном плече ходит по углу и считает электроны. Пики —
   там, где d·sin θ = mλ. Положение первого пика при разных U даёт
   λ(U), а наклон λ от 1/√U — h/√(2me): проверка λ = h/p. */
(function(){
  const D=SIMS.debroglie; if(!D) return;
  Object.assign(D,{
    timeless:false,
    params:[
      {key:'obj',label:'Что разгоняем',type:'select',default:'e',
       options:[{v:'e',t:'Электрон'},{v:'p',t:'Протон'},{v:'ball',t:'Шарик 1 г'}]},
      {key:'U',  label:'Ускоряющее напряжение U',unit:'В',min:1,max:1000,step:1,default:100,showIf:p=>p.obj!=='ball'},
      {key:'vball',label:'Скорость шарика',unit:'м/с',min:0.1,max:20,step:0.1,default:5,showIf:p=>p.obj==='ball'},
      {key:'d',  label:'Период кристалла d',unit:'нм',min:0.05,max:0.5,step:0.01,default:0.2},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'diff',label:'Идёт счёт (развёртка по углу)',type:'check',default:true},
      {key:'wave',label:'Теория поверх данных',type:'check',default:true}
    ],
    spd(p,sn){
      const r=this.lam(p)/(p.d*1e-9), g=(x,σ)=>Math.exp(-x*x/(2*σ*σ)), σ=0.025;
      if(!this.visible(p)) return 0.3+150*g(sn,0.012);
      let R=0.3+120*g(sn,σ);
      for(let m=1;m<=4;m++) if(m*r<=0.98){ const w=[0,0.6,0.28,0.12,0.06][m]; R+=120*w*(g(sn-m*r,σ)+g(sn+m*r,σ)); }
      return R;
    },
    init(p){ return {t:0,seed:24011927,rr_:LAB.sweepOf(120),N:0,sch:[],flying:[],bins:[],hits:[],piggy:0,__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt;
      if(!p.diff) return;
      const n=LAB.sweepStep(s,s.rr_,dt,10,u=>this.spd(p,-0.95+1.9*u));
      s.N+=n; for(let i=0;i<Math.min(n,3);i++) LAB.clickOne(s,0,0);
    },
    peakOf(s,p){ const r=this.lam(p)/(p.d*1e-9); if(!this.visible(p)||r>0.95||s.rr_.passCount<1) return null;
      const pts=LAB.sweepPoints(s.rr_,-0.95,0.95);
      const a=LAB.peakCenter(pts,r-0.07,r+0.07,0.3), b=LAB.peakCenter(pts,-r-0.07,-r+0.07,0.3);
      if(!a||!b) return a; return {x:(a.x-b.x)/2,σ:Math.hypot(a.σ,b.σ)/2}; },
    readouts(s,p){
      const lam=this.lamNm(p), nm={e:'электрон',p:'протон',ball:'шарик 1 г'}[p.obj];
      const out=[['объект',nm,''],
        ['масса',this.mass(p),'кг'],
        ['скорость',this.speed(p),'м/с'],
        ['импульс p',this.p(p),'кг·м/с'],
        ['длина волны λ = h/p',lam,'нм']];
      if(p.obj!=='ball') out.push(['энергия eU',p.U,'эВ']);
      out.push(['период кристалла d',p.d,'нм'],['отношение λ/d',this.lam(p)/(p.d*1e-9),'']);
      if(this.visible(p)) for(const a of this.angles(p)) out.push([`максимум m = ${a.m}: угол`,a.th*180/Math.PI,'°']);
      else out.push(['дифракция','нет','λ слишком мала — волновые свойства незаметны']);
      out.push(['электронов долетело до экрана',s.N,'']);
      const pk=this.peakOf(s,p); if(pk) out.push(['измеренный sin θ первого пика',pk.x,`± ${pk.σ.toFixed(4)}`],['измеренная λ = d·sin θ',p.d*pk.x,'нм']);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, sn=-0.95+1.9*s.rr_.u, θ=Math.asin(sn);
      const kx=ax-0.5, ky=ay+0.45, R=3.1;
      LAB.sourceOf(ctx,v,ax-2.6,ky,1.1,0.8,'');
      v.text(ctx,p.obj==='ball'?'пушка: шарик':`${({e:'электронная',p:'протонная'})[p.obj]} пушка`,ax-3.15,ky-0.72,c.ink3,9,'center');
      v.text(ctx,p.obj==='ball'?`${String(p.vball).replace('.',',')} м/с`:`U = ${p.U} В`,ax-3.15,ky+0.68,c.ink2,10,'center',true);
      LAB.beamOf(ctx,v,ax-2.55,ky,kx-0.1,ky,0.14,0.14,c.acc,0.4);
      // шкала углов по дуге плеча
      ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(1.2); ctx.beginPath();
      for(let i=0;i<=60;i++){ const q=-1.27+2.54*i/60; i?ctx.lineTo(kx+R*Math.cos(q),ky+R*Math.sin(q)):ctx.moveTo(kx+R*Math.cos(q),ky+R*Math.sin(q)); } ctx.stroke();
      for(let dg=-60;dg<=60;dg+=15){ const q=dg*Math.PI/180, big=dg%30===0;
        ctx.beginPath(); ctx.moveTo(kx+(R-(big?0.18:0.1))*Math.cos(q),ky+(R-(big?0.18:0.1))*Math.sin(q)); ctx.lineTo(kx+R*Math.cos(q),ky+R*Math.sin(q)); ctx.stroke();
        if(big) v.text(ctx,`${dg}°`,kx+(R-0.45)*Math.cos(q),ky+(R-0.45)*Math.sin(q),c.ink3,8.5,'center'); }
      // где ждать максимумы: d·sin θ = mλ
      if(p.wave&&this.visible(p)) for(const A of this.angles(p)) for(const sg of [1,-1]){ const q=sg*A.th; if(Math.abs(q)>1.27) continue;
        ART.dashed(ctx,v,kx,ky,kx+(R-0.2)*Math.cos(q),ky+(R-0.2)*Math.sin(q),c.dang,.35); }
      // кристалл
      for(let i=-4;i<=4;i++) for(let j=0;j<3;j++){ ctx.fillStyle=c.ink2; ctx.beginPath(); ctx.arc(kx-0.16+j*0.16,ky+i*0.16,LAB.px(2.4),0,7); ctx.fill(); }
      v.text(ctx,`кристалл, d = ${String(p.d).replace('.',',')} нм`,kx,ky-0.95,c.ink3,9,'center');
      LAB.beamOf(ctx,v,kx,ky,kx+R*Math.cos(θ),ky+R*Math.sin(θ),0.08,0.16,c.acc,0.45);
      LAB.detector(ctx,v,kx+R*Math.cos(θ),ky+R*Math.sin(θ),θ,{L:0.75,W:0.45,lit:s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.05});
      LAB.displayOf(ctx,v,ax-3.9,ay-3.3,3.4,0.72,String(s.N),{name_:'отсчётов'});
      LAB.displayOf(ctx,v,ax-0.2,ay-3.3,3.4,0.72,(θ*180/Math.PI).toFixed(1).replace('.',',')+'°',{name_:'угол плеча θ'});
      /* ---- пульт ---- */
      const px=L.px, py=L.py, pts=LAB.sweepPoints(s.rr_,-0.95,0.95), ymax=Math.max(10,...pts.map(q=>q.y+q.σ));
      const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:-0.95,x1:0.95,y0:0,y1:ymax*1.1,xl:'sin θ',yl:'электронов/с',name_:`угловое распределение · проходов ${s.rr_.passCount}`});
      if(p.wave) LAB.curveOf(ctx,v,M,-0.95,0.95,x=>this.spd(p,x),c.dang,true,400);
      LAB.pointsOf(ctx,v,M,pts,c.acc,2);
      const xu=M.X(sn); ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(xu,M.y); ctx.lineTo(xu,M.y+M.h); ctx.stroke();
      const pk=this.peakOf(s,p), log=LAB.journalOf('debroglie:'+p.obj+':'+p.d);
      v.text(ctx,pk?`λ = d·sin θ = ${LAB.withErr(p.d*pk.x,p.d*pk.σ)} нм`:(this.visible(p)?'пик — после прохода':'дифракции нет: λ ≪ d'),px,py-0.55,pk?c.acc:c.ink3,9.5,'left',true);
      LAB.buttonOf(ctx,v,px+3.6,py-0.85,2.0,0.55,'Записать',(s,p)=>{ const k=SIMS.debroglie.peakOf(s,p); if(k&&p.obj!=='ball') LAB.recordIt('debroglie:'+p.obj+':'+p.d,{x:1/Math.sqrt(p.U),y:p.d*k.x,σ:p.d*k.σ}); });
      LAB.buttonOf(ctx,v,px+5.7,py-0.85,1.9,0.55,'Очистить',(s,p)=>LAB.clearIt('debroglie:'+p.obj+':'+p.d));
      const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:Math.max(0.35,...log.map(q=>q.x*1.1)),y0:0,y1:Math.max(0.3,...log.map(q=>q.y+q.σ)),xl:'1/√U, В^−½',yl:'λ, нм',name_:`журнал: ${log.length} напряжений`});
      if(p.wave&&p.obj!=='ball') LAB.curveOf(ctx,v,G,0,1,x=>this.h/Math.sqrt(2*this.mass(p)*this.e)*x*1e9,c.dang,true,2);
      LAB.pointsOf(ctx,v,G,log,c.acc);
      const Rg=LAB.lsq(log,true);
      if(Rg){ LAB.line_(ctx,v,G,Rg,0,1,c.acc); const k=Math.sqrt(2*this.mass(p)*this.e)*1e-9;
        v.text(ctx,`наклон ${LAB.withErr(Rg.a,Rg.σa)} нм·В^½ → h = (${LAB.withErr(Rg.a*k*1e34,Rg.σa*k*1e34)})·10⁻³⁴`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
      else v.text(ctx,'меняйте U и записывайте λ',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
    }
  });
})();

/* ================== НЕОПРЕДЕЛЁННОСТЬ: ДИАФРАГМА И ДЕТЕКТОР ПОПЕРЕЧНОГО ИМПУЛЬСА ==================
   Электроны с импульсом p = ħk₀ проходят мягкую (гауссову) диафрагму
   шириной Δx — так мы задаём, где частица была. На детекторе в L = 1 м
   место попадания y даёт поперечный импульс p_y = p·y/L. Разброс p_y по
   тысячам попаданий и есть Δp; у гауссовой диафрагмы Δx·Δp = ħ/2 ровно.
   Уже диафрагма — шире пятно. По журналу Δp от 1/Δx наклон даёт ħ/2. */
(function(){
  const D=SIMS.uncertainty; if(!D) return;
  Object.assign(D,{
    title:'Принцип неопределённости: диафрагма и разброс импульса',
    params:[
      {key:'dx',label:'Ширина диафрагмы Δx',unit:'нм',min:0.05,max:2,step:0.01,default:0.5},
      {key:'p0',label:'Импульс пучка: волновое число k₀ = p/ħ',unit:'нм⁻¹',min:0,max:20,step:0.5,default:8},
      {key:'rate',label:'Электронов в секунду',min:5,max:400,step:5,default:80},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'spec', label:'Гистограмма поперечного импульса',type:'check',default:true},
      {key:'parts',label:'Теория поверх данных',type:'check',default:true},
      {key:'auto', label:'Часы пакета идут (расплывание, фс)',type:'check',default:true}
    ],
    Lscreen:1,
    rangeOf(p){ return 4*this.dp(p)*1e24; },               // ±, в 10⁻²⁴ кг·м/с
    NB:48,
    init(p){ return {t:0,tE:0,seed:1927,b:new Array(this.NB).fill(0),N:0,S1:0,S2:0,sch:[],__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd;
      if(p.auto) s.t+=dt;
      s.tE+=dt;
      if(!(p.p0>0)) return;
      const n=LAB.poisson(s,p.rate*dt), Δ=this.dp(p)*1e24, X=this.rangeOf(p);
      for(let i=0;i<n;i++){ const py=Δ*LAB.gaussOf(s); s.N++; s.S1+=py; s.S2+=py*py;
        const k=Math.floor((py+X)/(2*X)*this.NB); if(k>=0&&k<this.NB) s.b[k]++; if(i<4) LAB.clickOne(s,0,py); }
    },
    measureOf(s){ if(s.N<20) return null; const m=s.S1/s.N, v=s.S2/s.N-m*m, sd=Math.sqrt(Math.max(v,0)); return {sd,σ:sd/Math.sqrt(2*(s.N-1))}; },
    readouts(s,p){
      const out=[['ширина пакета Δx',p.dx,'нм'],
        ['разброс импульса Δp',this.dp(p)*1e24,'·10⁻²⁴ кг·м/с'],
        ['произведение Δx·Δp',this.product(p)*1e34,'·10⁻³⁴'],
        ['предел ħ/2',this.hbar/2*1e34,'·10⁻³⁴'],
        ['во сколько раз больше предела',this.product(p)/(this.hbar/2),''],
        ['разброс скорости электрона',this.dv(p)/1e3,'км/с'],
        ['ширина сейчас Δx(t)',this.sig(p,s.t),'нм'],
        ['время расплывания τ = 2mΔx²/ħ',this.tau(p),'фс'],
        ['вывод',p.dx<0.2?'координата задана точно — импульс размыт сильно'
          :(p.dx>1.2?'импульс задан точно — координата размыта сильно':'промежуточный случай'),''],
        ['детектор: электронов',s.N,'']];
      const m=this.measureOf(s); if(m) out.push(['измеренный Δp (разброс попаданий)',m.sd,`± ${m.σ.toFixed(4)} ·10⁻²⁴`],['измеренное Δx·Δp',p.dx*1e-9*m.sd*1e-24*1e34,'·10⁻³⁴']);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, X=this.rangeOf(p);
      /* ---- установка ---- */
      const by=ay+0.55, H=2.6, wall=ax-1.2, dx0=ax+2.4;
      LAB.sourceOf(ctx,v,ax-2.9,by,1.1,0.8,'');
      v.text(ctx,'электронная пушка',ax-3.45,by-0.72,c.ink3,9,'center');
      v.text(ctx,`k₀ = ${String(p.p0).replace('.',',')} нм⁻¹`,ax-3.45,by+0.68,c.ink2,10,'center',true);
      LAB.beamOf(ctx,v,ax-2.85,by,wall,by,0.5,0.5,c.acc,0.25);
      // диафрагма: зазор на рисунке растёт с Δx
      const g=0.1+0.6*Math.min(1,p.dx/2);
      ctx.fillStyle=c.ink2; ctx.fillRect(wall-0.07,by+g/2,0.14,H-g/2); ctx.fillRect(wall-0.07,by-H,0.14,H-g/2);
      v.text(ctx,`Δx = ${String(p.dx).replace('.',',')} нм`,wall,by+H+0.3,c.ink2,10,'center',true);
      // веер: куда в среднем расходятся электроны за щелью (±Δp/p)
      const Δ=this.dp(p)*1e24, spread=Math.min(H*0.95,Δ/X*H*2);
      ctx.fillStyle=c.acc; ctx.globalAlpha=.1; ctx.beginPath(); ctx.moveTo(wall,by+g/2); ctx.lineTo(dx0,by+spread); ctx.lineTo(dx0,by-spread); ctx.lineTo(wall,by-g/2); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
      ART.dashed(ctx,v,wall,by,dx0,by+spread,c.acc,.45); ART.dashed(ctx,v,wall,by,dx0,by-spread,c.acc,.45);
      // позиционный детектор и накопленная гистограмма за ним
      ctx.fillStyle=c.panel2; ctx.fillRect(dx0,by-H,0.4,2*H); ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.2); ctx.strokeRect(dx0,by-H,0.4,2*H);
      for(const q of s.sch){ const age=s.t-q.t; if(age<0||age>0.25) continue; ctx.fillStyle=c.meas; ctx.globalAlpha=1-age/0.25;
        const yy=by+q.y/X*H; if(Math.abs(yy-by)<H) ctx.fillRect(dx0+0.04,yy-0.03,0.32,0.06); }
      ctx.globalAlpha=1;
      { const nb=s.b.length, mx=Math.max(1,...s.b), hb=2*H/nb;
        ctx.fillStyle=c.acc; ctx.globalAlpha=.55; for(let i=0;i<nb;i++) if(s.b[i]) ctx.fillRect(dx0+0.45,by-H+i*hb,1.1*s.b[i]/mx,hb*0.85); ctx.globalAlpha=1; }
      v.text(ctx,'детектор',dx0+0.2,by+H+0.3,c.ink3,9,'center');
      LAB.displayOf(ctx,v,ax-3.9,ay-3.3,3.4,0.72,String(s.N),{name_:'электронов'});
      const m=this.measureOf(s);
      LAB.displayOf(ctx,v,ax-0.2,ay-3.3,3.6,0.72,m?m.sd.toFixed(4).replace('.',','):'—',{name_:'Δp_y, 10⁻²⁴ кг·м/с'});
      if(!(p.p0>0)) v.text(ctx,'k₀ = 0: частица стоит и до детектора не летит',ax,ay-1.9,c.dang,9,'center');
      /* ---- пульт ---- */
      const px=L.px, py=L.py;
      if(p.spec){
        const w=2*X/this.NB, ymax=Math.max(5,...s.b.map(n=>n+Math.sqrt(n)));
        const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:-X,x1:X,y0:0,y1:ymax*1.1,xl:'p_y, 10⁻²⁴ кг·м/с',yl:'попаданий',name_:`распределение p_y · ${s.N} электронов`});
        LAB.cols(ctx,v,M,s.b,-X,w,c.acc,0.35);
        LAB.pointsOf(ctx,v,M,s.b.map((n,i)=>({x:-X+(i+0.5)*w,y:n,σ:Math.sqrt(n)})),c.acc,2);
        if(p.parts){ const Δ=this.dp(p)*1e24; LAB.curveOf(ctx,v,M,-X,X,x=>s.N*w*Math.exp(-x*x/(2*Δ*Δ))/(Δ*Math.sqrt(2*Math.PI)),c.dang,false,200); }
      }
      const log=LAB.journalOf('uncertainty');
      v.text(ctx,m?`Δx·Δp = ${LAB.withErr(p.dx*m.sd*10,p.dx*m.σ*10)}·10⁻³⁴`:'Δp — после 20 попаданий',px,py-0.55,m?c.acc:c.ink3,9,'left',true);
      LAB.buttonOf(ctx,v,px+5.0,py-0.85,1.3,0.55,'Записать',(s,p)=>{ const m2=SIMS.uncertainty.measureOf(s); if(m2) LAB.recordIt('uncertainty',{x:1/p.dx,y:m2.sd,σ:m2.σ}); });
      LAB.buttonOf(ctx,v,px+6.4,py-0.85,1.2,0.55,'Сброс',(s)=>{ s.b.fill(0); s.N=0; s.S1=0; s.S2=0; s.tE=0; });
      const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:Math.max(5,...log.map(q=>q.x*1.1)),y0:0,y1:Math.max(0.3,...log.map(q=>q.y+q.σ)),xl:'1/Δx, нм⁻¹',yl:'Δp, 10⁻²⁴',name_:`журнал: ${log.length} диафрагм`});
      if(p.parts) LAB.curveOf(ctx,v,G,0,25,x=>this.hbar/2*x*1e9*1e24,c.dang,true,2);
      LAB.pointsOf(ctx,v,G,log,c.acc);
      const R=LAB.lsq(log,true);
      if(R){ LAB.line_(ctx,v,G,R,0,25,c.acc); v.text(ctx,`наклон = ħ/2 → ħ = (${LAB.withErr(2*R.a*10,2*R.σa*10)})·10⁻³⁴ Дж·с`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
      else v.text(ctx,'меняйте Δx и записывайте Δp',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
    }
  });
})();

/* ================== ЧАСТИЦА В ЯЩИКЕ: ИЗМЕРЕНИЕ КООРДИНАТЫ И СПЕКТР ПОГЛОЩЕНИЯ ==================
   Квантовая яма шириной L (наноструктура или молекула-краситель). Два
   опыта. Координата: частицу готовят на уровне n и меряют, где она; каждая
   попытка — одна точка, гистограмма сходится к |ψₙ|² с n горбами и n − 1
   нулями. Спектр: сквозь яму светят лампой, спектрометр видит провалы на
   энергиях переходов 1 → 2, 1 → 4…; энергия первого провала 3E₁ растёт
   как 1/L² — по журналу находится h. */
(function(){
  const D=SIMS.box; if(!D) return;
  const no=()=>false;
  Object.assign(D,{
    rotate3d:undefined,
    params:[
      {key:'L',label:'Ширина ямы L',unit:'нм',min:0.2,max:3,step:0.05,default:1},
      {key:'n',label:'Номер уровня n',min:1,max:8,step:1,default:2},
      {key:'part',label:'Частица',type:'select',default:'e',
       options:[{v:'e',t:'Электрон'},{v:'p',t:'Протон'}]},
      {key:'mode',label:'Опыт',type:'select',default:'pos',
       options:[{v:'pos',t:'Где частица: измерение координаты'},{v:'spec',t:'Спектр поглощения ямы'}]},
      {key:'mix',label:'Смесь уровней n и n+1',type:'check',default:false,showIf:p=>p.mode==='pos'},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'prob',  label:'Теория |ψ|² поверх данных',type:'check',default:true},
      {key:'levels',label:'Лестница уровней энергии',type:'check',default:true},
      {key:'d3',label:'',type:'check',default:false,showIf:no},
      {key:'form',label:'',type:'check',default:false,showIf:no},
      {key:'psi',label:'',type:'check',default:false,showIf:no},
      {key:'auto',label:'',type:'check',default:true,showIf:no}
    ],
    NB:40,
    dens(p,x){ const a=this.probAt(p,p.n,x); return p.mix?(a+this.probAt(p,p.n+1,x))/2:a; },
    /* спектр: пропускание; провалы на переходах с основного уровня, разрешены нечётные Δn */
    transitions(p){ const out=[], E1=this.E(p,1); for(const k of [2,4,6]) out.push({k,E:this.E(p,k)-E1,w:k===2?1:k===4?0.25:0.08}); return out; },
    windowE(p){ return [0,1.25*(this.E(p,4)-this.E(p,1))]; },
    skip(p,E){ let T=1; const σ=0.03*(this.E(p,2)-this.E(p,1));
      for(const q of this.transitions(p)) T*=1-0.8*q.w*Math.exp(-Math.pow((E-q.E)/σ,2)/2); return T; },
    init(p){ return {t:0,seed:1926,b:new Array(this.NB).fill(0),N:0,rr_:LAB.sweepOf(120),sch:[],__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt;
      if(p.mode==='spec'){ const [a,b]=this.windowE(p); LAB.sweepStep(s,s.rr_,dt,10,u=>300*this.skip(p,a+(b-a)*u)); return; }
      const n=LAB.poisson(s,40*dt), mx=2/p.L*1.0001;
      for(let i=0;i<n;i++){ let x, k=0; do{ x=LAB.rnd(s)*p.L; k++; } while(LAB.rnd(s)*mx>this.dens(p,x)&&k<200);
        s.N++; const j=Math.min(this.NB-1,Math.floor(x/p.L*this.NB)); s.b[j]++; if(i<3) LAB.clickOne(s,x,0); }
    },
    firstFail(s,p){ if(p.mode!=='spec'||s.rr_.passCount<1) return null; const [a,b]=this.windowE(p), pts=LAB.sweepPoints(s.rr_,a,b), E=this.E(p,2)-this.E(p,1), w=0.08*E;
      return LAB.peakCenter(pts.map(q=>({x:q.x,y:Math.max(0,300-q.y),n:q.n})),E-w,E+w,0); },
    readouts(s,p){
      const n=p.n; let norm=0; const N=2000;
      for(let i=0;i<N;i++){ const x=(i+0.5)*p.L/N; norm+=this.probAt(p,n,x)*(p.L/N); }
      const out=[['частица',p.part==='e'?'электрон':'протон',''],
        ['ширина ящика L',p.L,'нм'],
        ['номер уровня n',n,''],
        ['энергия Eₙ = n²h²/8mL²',this.E(p,n),'эВ'],
        ['энергия основного уровня E₁',this.E(p,1),'эВ'],
        ['отношение Eₙ/E₁ (должно быть n²)',this.E(p,n)/this.E(p,1),''],
        ['длина волны λ = 2L/n',this.lam(p,n),'нм'],
        ['узлов внутри ящика',this.nodesInside(p,n),''],
        ['нормировка ∫|ψ|²dx',norm,''],
        ['следующий уровень Eₙ₊₁',this.E(p,n+1),'эВ'],
        ['разность уровней',this.E(p,n+1)-this.E(p,n),'эВ'],
        ['измерений координаты',s.N,'']];
      const q=this.firstFail(s,p); if(q) out.push(['измеренный переход 1 → 2',q.x,`± ${q.σ.toFixed(4)} эВ`]);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay;
      /* ---- яма: стенки, лестница уровней и |ψ|² на выбранном уровне ---- */
      const x0=ax-3.3, x1=ax+2.9, yb=ay-1.45, yt=ay+3.3, W=x1-x0;
      const nmax=Math.max(p.n+(p.mix?1:0)+1,4), k=(yt-yb-0.5)/this.E(p,nmax), Ylev=m=>yb+k*this.E(p,m);
      ctx.fillStyle=c.panel2; ctx.fillRect(x0,yb,W,yt-yb); 
      ctx.fillStyle=c.ink2; ctx.fillRect(x0-0.2,yb-0.15,0.2,yt-yb+0.15); ctx.fillRect(x1,yb-0.15,0.2,yt-yb+0.15); ctx.fillRect(x0-0.2,yb-0.15,W+0.4,0.15);
      for(let m=1;m<=nmax;m++){ const y=Ylev(m), on=m===p.n||(p.mix&&m===p.n+1);
        if(!on&&!p.levels) continue;
        ctx.strokeStyle=on?c.acc:c.ink3; ctx.globalAlpha=on?1:0.55; ctx.lineWidth=v.lw(on?1.6:1); ctx.setLineDash(on?[]:[v.lw(4),v.lw(3)]);
        ctx.beginPath(); ctx.moveTo(x0,y); ctx.lineTo(x1,y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1;
        v.text(ctx,`n = ${m}`,x1-0.12,y+0.2,on?c.acc:c.ink3,9,'right',on); }
      if(p.mode==='pos'){
        const y=Ylev(p.n), A=Math.min(1.1,0.8*(Ylev(2)-Ylev(1))+0.3), mx=2/p.L*(p.mix?1.3:1);
        ctx.fillStyle=c.acc; ctx.globalAlpha=.25; ctx.beginPath(); ctx.moveTo(x0,y);
        for(let i=0;i<=120;i++){ const xx=p.L*i/120; ctx.lineTo(x0+W*i/120,y+A*this.dens(p,xx)/mx); } ctx.lineTo(x1,y); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=c.acc; ctx.lineWidth=v.lw(1.8); ctx.beginPath();
        for(let i=0;i<=120;i++){ const xx=p.L*i/120; const X=x0+W*i/120, Y=y+A*this.dens(p,xx)/mx; i?ctx.lineTo(X,Y):ctx.moveTo(X,Y); } ctx.stroke();
        v.text(ctx,'|ψ|²',x0+0.15,y+A*0.85,c.acc,10,'left',true);
        for(const q of s.sch){ const age=s.t-q.t; if(age<0||age>0.35) continue; ctx.fillStyle=c.meas; ctx.globalAlpha=1-age/0.35;
          ctx.beginPath(); ctx.arc(x0+q.x/p.L*W,y,LAB.px(5),0,7); ctx.fill(); }
        ctx.globalAlpha=1;
        v.text(ctx,'каждая вспышка — одно измерение координаты',x0,yb-0.5,c.ink3,9,'left');
      } else {
        for(const q of this.transitions(p)){ const ya=Ylev(1), yb2=Ylev(q.k); if(yb2>yt) continue; const xx=x0+0.6+q.k*0.45;
          ctx.globalAlpha=0.4+0.6*q.w; v.arrow(ctx,xx,ya,xx,yb2,c.meas); ctx.globalAlpha=1; v.text(ctx,`1→${q.k}`,xx+0.1,(ya+yb2)/2,c.meas,8.5,'left'); }
        v.text(ctx,'поглощение: фотон поднимает частицу с n = 1',x0,yb-0.5,c.ink3,9,'left');
      }
      v.text(ctx,`L = ${String(p.L).replace('.',',')} нм · ${p.part==='e'?'электрон':'протон'}`,x0,yt+0.35,c.ink2,10,'left',true);
      LAB.displayOf(ctx,v,ax-3.9,ay-3.45,3.4,0.66,String(p.mode==='pos'?s.N:s.rr_.passCount),{name_:p.mode==='pos'?'измерений':'проходов спектрометра'});
      LAB.displayOf(ctx,v,ax-0.2,ay-3.45,3.4,0.66,`${this.E(p,p.n).toFixed(3).replace('.',',')} эВ`,{name_:`E${'₁₂₃₄₅₆₇₈₉'[p.n-1]||p.n} = n²h²/8mL²`});
      /* ---- пульт ---- */
      const px=L.px, py=L.py;
      if(p.mode==='pos'){
        const w=p.L/this.NB, ymax=Math.max(5,...s.b.map(n=>n+Math.sqrt(n)));
        const M=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:6.35,x0:0,x1:p.L,y0:0,y1:ymax*1.1,xl:'x, нм',yl:'попаданий',name_:`где оказалась частица · ${s.N} измерений`});
        LAB.cols(ctx,v,M,s.b,0,w,c.acc,0.35);
        LAB.pointsOf(ctx,v,M,s.b.map((n,i)=>({x:(i+0.5)*w,y:n,σ:Math.sqrt(n)})),c.acc,2.4);
        if(p.prob) LAB.curveOf(ctx,v,M,0,p.L,x=>s.N*w*this.dens(p,x),c.dang,false,300);
        LAB.buttonOf(ctx,v,px+5.6,py+3.0,2.0,0.55,'Сброс',(s)=>{ s.b.fill(0); s.N=0; });
      } else {
        const [a,b]=this.windowE(p), pts=LAB.sweepPoints(s.rr_,a,b);
        const M=LAB.graphOf(ctx,v,{x:px,y:py-0.15,w:7.6,h:3.75,x0:a,x1:b,y0:0,y1:340,xl:'энергия фотона, эВ',yl:'прошло, 1/с',name_:`пропускание ямы · проходов ${s.rr_.passCount}`});
        if(p.prob) LAB.curveOf(ctx,v,M,a,b,E=>300*this.skip(p,E),c.dang,true,400);
        LAB.pointsOf(ctx,v,M,pts,c.acc,2);
        const q=this.firstFail(s,p), log=LAB.journalOf('box:'+p.part);
        v.text(ctx,q?`провал 1 → 2: ${LAB.withErr(q.x,q.σ)} эВ`:'провал — после прохода',px,py-0.55,q?c.acc:c.ink3,9.5,'left',true);
        LAB.buttonOf(ctx,v,px+4.4,py-0.85,1.9,0.55,'Записать',(s,p)=>{ const q=SIMS.box.firstFail(s,p); if(q) LAB.recordIt('box:'+p.part,{x:1/(p.L*p.L),y:q.x,σ:q.σ}); });
        LAB.buttonOf(ctx,v,px+6.4,py-0.85,1.2,0.55,'Очистить',(s,p)=>LAB.clearIt('box:'+p.part));
        const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.6,x0:0,x1:Math.max(2,...log.map(q=>q.x*1.1)),y0:0,y1:Math.max(1,...log.map(q=>q.y+q.σ)),xl:'1/L², нм⁻²',yl:'E₁→₂, эВ',name_:`журнал: ${log.length} ям`});
        LAB.pointsOf(ctx,v,G,log,c.acc);
        const R=LAB.lsq(log,true);
        if(R){ LAB.line_(ctx,v,G,R,0,30,c.acc); const k=Math.sqrt(R.a*this.e*1e-18*8*this.mass(p)/3), σk=k*R.σa/(2*R.a);
          v.text(ctx,`наклон = 3h²/8m → h = (${LAB.withErr(k*1e34,σk*1e34)})·10⁻³⁴`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
        else v.text(ctx,'меняйте L и записывайте провал 1 → 2',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
      }
    }
  });
})();

/* ================== ТУННЕЛЬНЫЙ ЭФФЕКТ: СЧЁТЧИКИ ПРОШЕДШИХ И ТУННЕЛЬНЫЙ МИКРОСКОП ==================
   Опыт 1: электроны с энергией E налетают на барьер V шириной a; один
   детектор стоит за барьером, другой ловит отражённые. Доля прошедших
   N_T/N и есть прозрачность T — её меряют с погрешностью √(T(1−T)/N).
   Опыт 2: туннельный микроскоп — игла над поверхностью, ток через зазор
   падает в e раз на каждые 1/(2κ); наклон ln I от зазора даёт κ, а с
   ним и высоту барьера (работу выхода). */
(function(){
  const D=SIMS.tunnel; if(!D) return;
  /* Опыт по умолчанию — волновой пакет из js/sims/quantum.js: честное
     решение уравнения Шрёдингера. Счётчики и микроскоп — второй и третий
     опыты; в режиме «пакет» все методы передают управление ему. */
  const PKT={init:D.init,step:D.step,readouts:D.readouts,draw:D.draw,fit:D.fit,pageRects:D.pageRects};
  const isP=p=>!p||!p.mode||p.mode==='packet';
  Object.assign(D,{
    timeless:false,
    params:[
      {key:'E',label:'Энергия частицы E',unit:'эВ',min:0.1,max:10,step:0.1,default:2},
      {key:'V',label:'Высота барьера V',unit:'эВ',min:0.1,max:10,step:0.1,default:5},
      {key:'a',label:'Ширина барьера (зазор) a',unit:'нм',min:0.05,max:2,step:0.01,default:0.3},
      {key:'mode',label:'Опыт',type:'select',default:'packet',
       options:[{v:'packet',t:'Волновой пакет: уравнение Шрёдингера'},{v:'count',t:'Счётчики: сколько прошло, сколько отразилось'},{v:'stm',t:'Туннельный микроскоп: ток через зазор'}]},
      {key:'rate',label:'Электронов в секунду',min:10,max:2000,step:10,default:400,showIf:p=>p.mode==='count'},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'wave',label:'Теория поверх данных',type:'check',default:true,showIf:p=>p.mode!=='packet'},
      {key:'auto',label:'',type:'check',default:true,showIf:()=>false}
    ],
    I0:2e4,                                              // нА при T = 1 (условно)
    pageRects:p=>isP(p)?PKT.pageRects:null,
    init(p){ if(isP(p)) return PKT.init.call(this,p); return {t:0,seed:1928,N:0,NT:0,NR:0,sch:[],I:0,σI:0,capOf:0,event:null,__stop:null}; },
    step(s,dt,p){
      if(isP(p)) return PKT.step.call(this,s,dt,Object.assign({},p,{auto:true}));
      LAB.soundOn=!!p.snd; s.t+=dt;
      const T=this.T(p);
      if(p.mode==='count'){
        const n=LAB.poisson(s,p.rate*dt);
        for(let i=0;i<n;i++){ s.N++; if(LAB.rnd(s)<T){ s.NT++; LAB.clickOne(s,1,0); } else { s.NR++; if(i<2) LAB.clickOne(s,-1,0); } }
      } else {
        s.capOf+=dt; if(s.capOf>=0.2){ s.capOf=0; const I=this.I0*T, n=I*1e-9/1.602e-19*0.2;
          s.I=LAB.poisson(s,n)*1.602e-19/0.2*1e9+0.002*LAB.gaussOf(s); s.σI=Math.hypot(Math.sqrt(Math.max(n,1))*1.602e-19/0.2*1e9,0.002); }
      }
    },
    readouts(s,p){
      if(isP(p)) return PKT.readouts.call(this,s,p);
      const T=this.T(p), K=this.kappa(p);
      const out=[['энергия частицы E',p.E,'эВ'],
        ['высота барьера V',p.V,'эВ'],
        ['ширина барьера a',p.a,'нм'],
        ['классически',0, p.E<p.V?'частица НЕ должна пройти':'частица проходит всегда'],
        ['прозрачность T',T,''],
        ['вероятность прохождения',T*100,'%'],
        ['вероятность отражения',this.R(p)*100,'%'],
        ['длина волны снаружи',this.lamOut(p),'нм']];
      if(p.E<p.V) out.push(['коэффициент затухания κ',K/1e9,'1/нм'],['глубина проникновения 1/κ',1/K*1e9,'нм'],['оценка exp(−2κa)',Math.exp(-2*K*p.a*1e-9),'']);
      if(p.mode==='count'){ out.push(['налетело',s.N,''],['прошло',s.NT,''],['отразилось',s.NR,'']);
        if(s.N>0){ const t=s.NT/s.N; out.push(['измеренная прозрачность N_T/N',t,`± ${Math.sqrt(Math.max(t*(1-t),1/s.N)/s.N).toExponential(1)}`]); } }
      else out.push(['туннельный ток',s.I,'нА']);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return isP(p)?PKT.fit.call(this,p,vp):LAB.fitBench(vp); },
    logName(p){ return 'tunnel:'+p.mode+':'+p.E+':'+p.V; },
    draw(ctx,s,v,p){
      if(isP(p)) return PKT.draw.call(this,ctx,s,v,Object.assign({},p,{wave:true}));
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, T=this.T(p);
      const lit=k=>s.sch.some(q=>q.x===k&&s.t-q.t<0.06);
      if(p.mode==='count'){
        /* верх — установка: пушка, барьер, два счётчика; низ — модель: V(x), уровень E и ψ(x) */
        const by=ay+2.2, bw=0.3+0.9*Math.min(1,p.a/2), bx=ax+0.2;
        LAB.sourceOf(ctx,v,ax-2.4,by,1.0,0.75,'');
        v.text(ctx,`пушка · E = ${String(p.E).replace('.',',')} эВ`,ax-2.9,by+0.65,c.ink2,9.5,'center',true);
        LAB.beamOf(ctx,v,ax-2.35,by,bx-bw/2,by,0.18,0.18,c.acc,0.4);
        if(T>1e-4) LAB.beamOf(ctx,v,bx+bw/2,by,ax+2.5,by,0.18*Math.min(1,Math.sqrt(T)*3),0.18*Math.min(1,Math.sqrt(T)*3),c.acc,0.4);
        LAB.rectOf(ctx,bx-bw/2,by-1.0,bw,2.0,LAB.px(2)); ctx.fillStyle=c.ink2; ctx.globalAlpha=.3+0.5*Math.min(1,p.V/10); ctx.fill(); ctx.globalAlpha=1;
        ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.2); ctx.stroke();
        v.text(ctx,'барьер',bx,by+1.25,c.ink3,9,'center');
        LAB.detector(ctx,v,ax+2.6,by,0,{L:0.8,W:0.55,lit:lit(1)});
        v.text(ctx,'прошли',ax+3.0,by-0.6,c.ink3,9,'center');
        LAB.detector(ctx,v,ax-1.25,by-0.85,Math.PI*0.88,{L:0.6,W:0.45,lit:lit(-1)});
        v.text(ctx,'отражённые',ax-1.75,by-1.35,c.ink3,9,'center');
        // модель
        const ey=ay-2.3, x0=ax-3.9, x1=ax+3.7, k=1.5/Math.max(p.V,p.E,1), xl=bx-bw/2, xr=bx+bw/2, yE=ey+p.E*k;
        ctx.strokeStyle=c.ink2; ctx.lineWidth=v.lw(1.6); ctx.beginPath(); ctx.moveTo(x0,ey); ctx.lineTo(xl,ey); ctx.lineTo(xl,ey+p.V*k); ctx.lineTo(xr,ey+p.V*k); ctx.lineTo(xr,ey); ctx.lineTo(x1,ey); ctx.stroke();
        ART.dashed(ctx,v,x0,yE,x1,yE,c.ink3,.6);
        v.text(ctx,`V = ${String(p.V).replace('.',',')} эВ`,xr+0.1,ey+p.V*k+0.05,c.ink2,9,'left');
        v.text(ctx,'E',x0-0.1,yE,c.ink3,9.5,'right',true);
        // ψ(x): до барьера — бегущая волна, внутри — спад, за барьером — волна с амплитудой √T
        const A=0.42, lamV=0.75, tail=Math.sqrt(Math.max(T,0)), dec=Math.log(Math.max(tail,1e-6))/(xr-xl);
        ctx.strokeStyle=c.acc; ctx.lineWidth=v.lw(1.8); ctx.beginPath();
        for(let i=0;i<=320;i++){ const x=x0+(x1-x0)*i/320; let y;
          if(x<xl) y=A*Math.cos(2*Math.PI*(x-xl)/lamV-s.t*4);
          else if(x<=xr) y=A*Math.exp(dec*(x-xl))*Math.cos(-s.t*4);
          else y=A*tail*Math.cos(2*Math.PI*(x-xr)/lamV-s.t*4);
          i?ctx.lineTo(x,yE+y):ctx.moveTo(x,yE+y); }
        ctx.stroke();
        v.text(ctx,'ψ(x), модель',x0+0.1,yE+A+0.3,c.acc,9,'left');
        LAB.displayOf(ctx,v,ax-3.9,ay-3.55,2.4,0.6,String(s.N),{name_:'налетело',fontPx:12});
        LAB.displayOf(ctx,v,ax-1.3,ay-3.55,2.4,0.6,String(s.NT),{name_:'прошло',fontPx:12});
        LAB.displayOf(ctx,v,ax+1.3,ay-3.55,2.4,0.6,String(s.NR),{name_:'отразилось',fontPx:12});
      } else {
        const sy=ay-0.6, gap=0.3+1.2*Math.min(1,p.a/2);
        for(let i=-6;i<=6;i++){ ctx.fillStyle=c.ink2; ctx.beginPath(); ctx.arc(ax+i*0.42,sy-0.25,0.2,0,7); ctx.fill(); }
        v.text(ctx,'поверхность образца',ax,sy-0.75,c.ink3,8.5,'center');
        ctx.fillStyle=c.ink2; ctx.beginPath(); ctx.moveTo(ax-0.5,sy+gap+1.8); ctx.lineTo(ax+0.5,sy+gap+1.8); ctx.lineTo(ax,sy+gap); ctx.closePath(); ctx.fill();
        ctx.fillRect(ax-0.15,sy+gap+1.8,0.3,0.8);
        ctx.strokeStyle=c.dang; ctx.lineWidth=v.lw(1); ctx.beginPath(); ctx.moveTo(ax+0.6,sy-0.05); ctx.lineTo(ax+0.6,sy+gap); ctx.stroke();
        v.text(ctx,`зазор a = ${p.a} нм`,ax+0.75,sy+gap/2,c.dang,9,'left',true);
        v.text(ctx,`игла · смещение ${(p.V-p.E).toFixed(1)} В над барьером`,ax,sy+gap+2.85,c.ink3,8.5,'center');
        LAB.displayOf(ctx,v,ax-4.0,ay-3.2,4.4,0.7,s.I<0.01?s.I.toExponential(2):s.I.toFixed(3),{name_:'туннельный ток',unitOf_:'нА'});
        LAB.displayOf(ctx,v,ax+0.6,ay-3.2,3.4,0.7,p.a.toFixed(2),{name_:'зазор',unitOf_:'нм'});
      }
      /* ---- пульт: журнал ---- */
      const px=L.px, py=L.py, log2=LAB.journalOf(this.logName(p));
      const tm=s.N>0?s.NT/s.N:0, σt=s.N>0?Math.sqrt(Math.max(tm*(1-tm),1/s.N)/s.N):0;
      if(p.mode==='count'){
        LAB.displayOf(ctx,v,px,py+2.55,7.6,0.75,s.N?`${tm.toExponential(3)} ± ${σt.toExponential(1)}`:'—',{name_:`измеренная прозрачность N_T/N · теория ${T.toExponential(3)}`});
        LAB.buttonOf(ctx,v,px,py+1.4,2.4,0.55,'Записать T(a)',(s,p)=>{ if(s.NT>0) LAB.recordIt(SIMS.tunnel.logName(p),{x:p.a,y:s.NT/s.N,σ:Math.sqrt(s.NT)/s.N}); s.N=s.NT=s.NR=0; });
        LAB.buttonOf(ctx,v,px+2.55,py+1.4,2.4,0.55,'Сбросить счёт',(s)=>{ s.N=s.NT=s.NR=0; });
      } else {
        LAB.buttonOf(ctx,v,px,py+1.4,2.4,0.55,'Записать I(a)',(s,p)=>{ if(s.I>0) LAB.recordIt(SIMS.tunnel.logName(p),{x:p.a,y:s.I,σ:s.σI}); });
      }
      LAB.buttonOf(ctx,v,px+5.1,py+1.4,2.5,0.55,'Очистить журнал',(s,p)=>LAB.clearIt(SIMS.tunnel.logName(p)));
      const yv=q=>q.y, k=p.mode==='count'?1:this.I0;
      const ys=log2.map(yv).filter(y=>y>0), ymin=Math.min(1e-6*k,...ys.map(y=>y/3)), ymax=Math.max(1.2*k,...ys.map(y=>y*3));
      const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:4.55,x0:0,x1:2,y0:Math.max(ymin,1e-12),y1:Math.min(ymax,10*k),logY:true,xl:'a, нм',yl:p.mode==='count'?'T':'I, нА',name_:`журнал: ${log2.length} точек (лог. шкала)`});
      if(p.wave) LAB.curveOf(ctx,v,G,0.05,2,a=>k*this.T(Object.assign({},p,{a})),c.dang,true,200);
      LAB.pointsOf(ctx,v,G,log2.filter(q=>q.y>0),c.acc);
      const R=LAB.lsq(log2.filter(q=>q.y>0).map(q=>({x:q.x,y:Math.log(q.y)})));
      if(R&&R.a<0&&log2.length>=3){ const κ=-R.a/2, σκ=R.σa/2, Vm=(κ*1e9*this.hbar)**2/(2*this.me)/this.e;
        v.text(ctx,`наклон ln: −2κ → κ = ${LAB.withErr(κ,σκ)} нм⁻¹ → V − E = ${Vm.toFixed(2)} эВ`,G.x+LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'left',true); }
      else v.text(ctx,'меняйте a и записывайте',G.x+G.w/2,G.y+G.h/2,c.ink3,9,'center');
    }
  });
})();

/* ================== ДИСКРЕТНЫЕ УРОВНИ: ОПЫТ ФРАНКА — ГЕРЦА (и модель Бора) ==================
   Электроны из катода разгоняются сеткой до энергии eU и летят сквозь пары
   ртути (или неон). Пока eU меньше энергии первого возбуждения, удары
   упругие и почти всё доходит до коллектора; с eU = 4,9 эВ атом забирает
   ровно 4,9 эВ — электрон уже не одолевает задерживающие 1,5 В, ток падает.
   Пики повторяются через каждые 4,9 В: энергию атом принимает только
   порциями. Это и есть первый постулат Бора. Показания модели Бора для
   водорода сохранены — на них опираются задачи. */
(function(){
  const D=SIMS.bohr; if(!D) return;
  const no=()=>false;
  Object.assign(D,{
    title:'Дискретные уровни атома: опыт Франка — Герца',
    schema:true, hudAware:true, timeless:false,
    params:[
      {key:'gas',label:'Газ в трубке',type:'select',default:'hg',
       options:[{v:'hg',t:'Пары ртути (первое возбуждение 4,9 эВ)'},{v:'ne',t:'Неон (18,7 эВ, свечение полосами)'}]},
      {key:'Ur',label:'Задерживающее напряжение',unit:'В',min:0,max:4,step:0.1,default:1.5},
      {key:'n',label:'Модель Бора для водорода: номер орбиты n',min:1,max:6,step:1,default:1},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'levels',label:'Лестница уровней атома',type:'check',default:true},
      {key:'wave',label:'Теория поверх данных',type:'check',default:true},
      {key:'anim',label:'',type:'check',default:true,showIf:no}
    ],
    gas:{hg:{E1:4.89,U:32,cont:2.1,levelsOf:[0,4.67,4.89,5.46,6.70,10.44],name_:'ртуть'},ne:{E1:18.7,U:85,cont:1.0,levelsOf:[0,16.6,18.7,20.6,21.56],name_:'неон'}},
    /* ток коллектора: после k неупругих ударов остаток энергии e(U − Uк) − kE₁
       должен одолеть задерживающее поле; разброс энергий смазывает край */
    current_(p,U){
      const g=this.gas[p.gas||'hg'], e=U-g.cont; if(e<=0) return 0;
      let I=0; const σ=0.45*(g.E1/4.89)**0.5;
      for(const d of [-1.5,-0.75,0,0.75,1.5]){ const ee=e+d*σ, w=Math.exp(-d*d/2); if(ee<=0) continue;
        const k=Math.floor(ee/g.E1), rest=ee-k*g.E1; I+=w/(1+Math.exp(-(rest-p.Ur)/0.18)); }
      return 60*Math.pow(U/g.U,1.1)*I/2.5;
    },
    init(p){ return {t:0,seed:1914,rr_:LAB.sweepOf(180),ph:0,sch:[],event:null,__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt; s.ph+=dt;
      const g=this.gas[p.gas||'hg'];
      LAB.sweepStep(s,s.rr_,dt,14,u=>this.current_(p,u*g.U)*40);
    },
    peaks(s,p){
      const g=this.gas[p.gas||'hg']; if(s.rr_.passCount<1) return null;
      const pts=LAB.sweepPoints(s.rr_,0,g.U), out=[];
      for(let k=1;k<=8;k++){ const Uc=g.cont+p.Ur+k*g.E1-0.35*g.E1/4.89; if(Uc>g.U-0.5) break;
        const c=LAB.peakCenter(pts,Uc-0.3*g.E1,Uc+0.15*g.E1,0); if(c) out.push(c); }
      if(out.length<2) return null;
      const R=LAB.lsq(out.map((c,i)=>({x:i,y:c.x}))); return R?{E:R.a,σ:R.σa||0.05,n:out.length,peaks:out}:null;
    },
    readouts(s,p){
      const n=p.n, g=this.gas[p.gas||'hg'], pk=this.peaks(s,p);
      const out=[['газ',g.name_,''],['первое возбуждение (табличное)',g.E1,'эВ'],
        ['свечение после удара λ = hc/E₁',1239.84/g.E1,'нм']];
      if(pk) out.push(['измеренное расстояние между пиками',pk.E,`± ${pk.σ.toFixed(3)} В`]);
      out.push(['номер орбиты n',n,''],
        ['энергия Eₙ = −13,6/n²',this.E(n),'эВ'],
        ['радиус rₙ = n²·a₀',this.r(n),'нм'],
        ['боровский радиус a₀',this.a0,'нм'],
        ['скорость электрона',this.vOrb(n)/1e6,'·10⁶ м/с'],
        ['доля от скорости света',this.vOrb(n)/2.99792458e8,''],
        ['длина волны де Бройля',this.lamDB(n),'нм'],
        ['длин волн на орбите',this.wavesOnOrbit(n),'(должно быть n)'],
        ['энергия ионизации с этого уровня',this.ionization(n),'эВ'],
        ['следующий уровень Eₙ₊₁',this.E(n+1),'эВ'],
        ['разность до следующего',this.E(n+1)-this.E(n),'эВ']);
      return out;
    },
    presets:[
      {name:'Ртуть: пики через 4,9 В',values:{gas:'hg',Ur:1.5,n:1}},
      {name:'Неон: пики через ~19 В',values:{gas:'ne',Ur:1.5,n:1}},
      {name:'Без задерживающего поля — провалы мельче',values:{gas:'hg',Ur:0.2,n:1}},
      {name:'Бор: первое возбуждённое n = 2',values:{gas:'hg',n:2}},
      {name:'Бор: n = 3',values:{gas:'hg',n:3}}
    ],
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay, g=this.gas[p.gas||'hg'], U=s.rr_.u*g.U;
      /* ---- трубка: катод, сетка, коллектор; под ней цепь ---- */
      const ty=ay+1.9, x0=ax-3.5, xg=ax+1.6, x1=ax+2.7, hh=1.1;
      ctx.fillStyle=c.panel2; LAB.rectOf(ctx,x0-0.35,ty-hh,x1-x0+0.7,2*hh,0.7); ctx.globalAlpha=.4; ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.5); ctx.stroke();
      // где электроны набрали E₁ и отдали её атому — там вспышка (у неона видимые полосы)
      const kmax=Math.floor(Math.max(0,U-g.cont)/g.E1), glow=p.gas==='ne'?'#e8723a':'#8a5cff';
      for(let i=1;i<=kmax;i++){ const xx=x0+(xg-x0)*Math.min(1,(g.cont+i*g.E1)/Math.max(U,1e-9));
        ctx.fillStyle=glow; ctx.globalAlpha=p.gas==='ne'?.5:.28; ctx.fillRect(xx-0.12,ty-hh*0.85,0.24,hh*1.7); ctx.globalAlpha=1; }
      // электроны: разгон до сетки, после сетки — тормозящее поле
      if(U>g.cont){ const n=10;
        for(let i=0;i<n;i++){ const ph=((s.ph*0.7+i/n)%1+1)%1, yo=((i*37)%7-3)*0.22, reach=(I_=>I_)(i%3!==0||this.current_(p,U)>8);
          let x; if(ph<0.75) x=x0+0.15+(xg-x0-0.15)*Math.pow(ph/0.75,2); else { const q=(ph-0.75)/0.25; x=reach?xg+(x1-xg)*q:xg+(x1-xg)*0.5*(1-Math.abs(2*q-1)); }
          ctx.fillStyle=c.acc; ctx.globalAlpha=.8; ctx.beginPath(); ctx.arc(x,ty+yo,LAB.px(2.4),0,7); ctx.fill(); }
        ctx.globalAlpha=1; }
      ctx.fillStyle=c.ink2; ctx.fillRect(x0-0.06,ty-hh*0.7,0.12,hh*1.4); ctx.fillRect(x1-0.06,ty-hh*0.7,0.12,hh*1.4);
      ctx.strokeStyle=c.ink2; ctx.lineWidth=v.lw(1.4); ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.beginPath(); ctx.moveTo(xg,ty-hh*0.8); ctx.lineTo(xg,ty+hh*0.8); ctx.stroke(); ctx.setLineDash(EMPTY_DASH);
      v.text(ctx,'катод',x0,ty+hh+0.3,c.ink3,9,'center'); v.text(ctx,'сетка',xg,ty+hh+0.3,c.ink3,9,'center'); v.text(ctx,'коллектор',x1+0.2,ty+hh+0.3,c.ink3,9,'center');
      v.text(ctx,`пары: ${g.name_}`,x0+0.25,ty+hh-0.3,c.ink3,9,'left');
      // цепь: U между катодом и сеткой, Uз между сеткой и коллектором, амперметр в цепи коллектора
      const yw=ty-hh-0.75, wire=c.ink2, xm=(x0+xg)/2;
      ART.wire(ctx,v,[[x0,ty-hh*0.7],[x0,yw],[xm-0.25,yw]],wire); ART.cell(ctx,v,xm+0.25,yw,xm-0.25,yw,{side:-1});
      ART.wire(ctx,v,[[xm+0.25,yw],[xg,yw],[xg,ty-hh*0.8]],wire);
      const xr=(xg+x1)/2+0.3; ART.wire(ctx,v,[[xg,yw],[xg,yw-0.7],[xr-0.6,yw-0.7]],wire); ART.cell(ctx,v,xr-0.6,yw-0.7,xr-0.1,yw-0.7,{side:-1});
      ART.wire(ctx,v,[[xr-0.1,yw-0.7],[x1+0.6-0.3,yw-0.7]],wire); ART.meterSym(ctx,v,x1+0.6,yw-0.7,'nA','',{r:0.28});
      ART.wire(ctx,v,[[x1+0.6,yw-0.7+0.28],[x1+0.6,ty-hh*0.7-0.2],[x1,ty-hh*0.7-0.2],[x1,ty-hh*0.7]],wire);
      v.text(ctx,'U',xm,yw-0.45,c.ink2,10,'center',true); v.text(ctx,'U_з',xr-0.35,yw-0.3,c.ink2,10,'center',true);
      const I=s.rr_.te[Math.min(179,Math.floor(s.rr_.u*180))]>0?this.current_(p,U):0;
      LAB.displayOf(ctx,v,ax-3.9,ay-2.55,2.5,0.62,U.toFixed(2).replace('.',','),{name_:'U, В'});
      LAB.displayOf(ctx,v,ax-1.25,ay-2.55,2.2,0.62,p.Ur.toFixed(1).replace('.',','),{name_:'U_з, В'});
      LAB.displayOf(ctx,v,ax+1.1,ay-2.55,2.6,0.62,I.toFixed(2).replace('.',','),{name_:'ток, нА'});
      if(p.levels){
        const lx0=ax-3.9, lx1=ax+3.7, ly=ay-3.55, Emax=g.levelsOf[g.levelsOf.length-1], X=E=>lx0+(lx1-lx0)*E/Emax;
        ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(lx0,ly); ctx.lineTo(lx1,ly); ctx.stroke();
        for(const E of g.levelsOf){ const on=E===g.E1; ctx.strokeStyle=on?c.acc:c.ink3; ctx.lineWidth=v.lw(on?2.2:1.2); ctx.beginPath(); ctx.moveTo(X(E),ly-0.14); ctx.lineTo(X(E),ly+0.14); ctx.stroke();
          if(E===0||on||E===Emax) v.text(ctx,`${String(E).replace('.',',')}`,X(E),ly-0.38,on?c.acc:c.ink3,8.5,'center',on); }
        v.text(ctx,`уровни атома (${g.name_}), эВ`,lx0,ly+0.35,c.ink3,9,'left');
      }
      /* ---- пульт: ВАХ ---- */
      const px=L.px, py=L.py, pts=LAB.sweepPoints(s.rr_,0,g.U).map(q=>(Object.assign({},q,{y:q.y/40,σ:q.σ/40})));
      let cm=0; for(let i=0;i<=200;i++) cm=Math.max(cm,this.current_(p,g.U*i/200));
      const ymax=Math.max(10,...pts.map(q=>q.y+q.σ),cm*1.05);
      const M=LAB.graphOf(ctx,v,{x:px,y:py-1.6,w:7.6,h:5.2,x0:0,x1:g.U,y0:0,y1:ymax*1.08,xl:'U, В',yl:'I, нА',name_:`ток коллектора · проходов ${s.rr_.passCount}`});
      if(p.wave) LAB.curveOf(ctx,v,M,0,g.U,u=>this.current_(p,u),c.dang,false,500);
      LAB.pointsOf(ctx,v,M,pts,c.acc,1.8);
      const xu=M.X(U); ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(xu,M.y); ctx.lineTo(xu,M.y+M.h); ctx.stroke();
      const pk=this.peaks(s,p);
      if(pk) for(const q of pk.peaks){ ctx.strokeStyle=c.acc; ctx.setLineDash([v.lw(2),v.lw(3)]); ctx.beginPath(); ctx.moveTo(M.X(q.x),M.y); ctx.lineTo(M.X(q.x),M.y+M.h*0.92); ctx.stroke(); ctx.setLineDash(EMPTY_DASH); }
      LAB.displayOf(ctx,v,px,py-3.55,7.6,0.75,pk?`ΔU = ${LAB.withErr(pk.E,pk.σ)} В`:'—',{name_:pk?`по ${pk.n} пикам → атом принимает ${pk.E.toFixed(2)} эВ, излучает λ = ${(1239.84/pk.E).toFixed(0)} нм`:'расстояние между пиками — после прохода'});
    }
  });
})();

/* ================== РЕЗЕРФОРД: СЧЁТЧИК СЦИНТИЛЛЯЦИЙ НА ПОВОРОТНОМ ПЛЕЧЕ ==================
   Как у Гейгера и Марсдена: α-частицы из коллимированного источника
   падают на тонкую фольгу, микроскоп с экраном из ZnS на поворотном плече
   считает вспышки под углом θ. Траекторий никто не видел — видели число
   вспышек в минуту. Закон N ∝ 1/sin⁴(θ/2) проверяют, умножая счёт на
   sin⁴(θ/2): должно выйти постоянное число. */
(function(){
  const D=SIMS.rutherford; if(!D) return;
  const oldInit=D.init, oldStep=D.step;
  Object.assign(D,{
    hudAware:true, timeless:false,
    params:[
      {key:'K',label:'Энергия альфа-частиц K',unit:'МэВ',min:1,max:10,step:0.1,default:5},
      {key:'Z',label:'Мишень',type:'select',default:'79',
       options:[{v:'79',t:'золото, Z = 79'},{v:'47',t:'серебро, Z = 47'},{v:'29',t:'медь, Z = 29'},{v:'13',t:'алюминий, Z = 13'}]},
      {key:'thd',label:'Угол счётчика θ (поворот плеча)',unit:'°',min:5,max:170,step:1,default:30},
      {key:'bmax',label:'Полуширина пучка b_max (модель кольца)',unit:'фм',min:50,max:600,step:5,default:250},
      {key:'rate',label:'Интенсивность пучка',min:2,max:60,step:1,default:20},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'hist',label:'Теория поверх данных',type:'check',default:true}
    ],
    /* скорость счёта под углом θ: (Z/K)² / sin⁴(θ/2), нормировка — золото,
       5 МэВ, 20 единиц пучка: около 500 вспышек в секунду под 10° */
    speedOf(p,θdeg){ const s=Math.sin(θdeg*Math.PI/360); return 0.029*Math.pow(+p.Z/79,2)*Math.pow(5/p.K,2)*(p.rate/20)/Math.pow(s,4); },
    bg:0.02,
    init(p){ const s=oldInit.call(this,p); return Object.assign(s,{N:0,tE:0,sch:[],seed:1911}); },
    step(s,dt,p){
      LAB.soundOn=!!p.snd;
      oldStep.call(this,s,dt,p);
      s.tE+=dt; const n=LAB.poisson(s,(this.speedOf(p,p.thd)+this.bg)*dt);
      for(let i=0;i<n;i++){ s.N++; if(i<4) LAB.clickOne(s,0,0); }
    },
    readouts(s,p){
      const r=s.tE>0?s.N/s.tE:0;
      return [['t',s.t,'с'],['наименьшее расстояние при лобовом ударе d',this.d(p),'фм'],['прицельный параметр для θ = 90°',this.b90(p),'фм'],
        ['ожидаемая доля отражённых назад',100*this.shareOf(p,Math.PI/2),'%'],['сосчитано частиц',s.total,''],
        ['отражено назад (θ > 90°)',s.total?100*s.backward/s.total:0,'%'],
        ['счётчик: угол θ',p.thd,'°'],['счётчик: вспышек',s.N,''],['счётчик: скорость',r,'1/с'],
        ['ожидается по Резерфорду',this.speedOf(p,p.thd)+this.bg,'1/с']];
    },
    center(){ const L=LAB.layout_(); return [L.ax-0.2,L.ay+0.35]; },
    dragPoints(p){ const [cx,cy]=this.center(), a=p.thd*Math.PI/180; return [{x:cx+2.3*Math.cos(a),y:cy+2.3*Math.sin(a)}]; },
    dragMove(p,idx,x,y){ const [cx,cy]=this.center(); p.thd=clamp(Math.round(Math.atan2(Math.max(0,y-cy),x-cx)*180/Math.PI),5,170); },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    logName(p){ return 'rutherford:'+p.Z+':'+p.K; },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), [cx,cy]=this.center(), θ=p.thd*Math.PI/180;
      // вакуумная камера
      ctx.fillStyle=c.panel2; ctx.globalAlpha=.35; ctx.beginPath(); ctx.arc(cx,cy,2.75,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.5); ctx.beginPath(); ctx.arc(cx,cy,2.75,0,7); ctx.stroke();
      v.text(ctx,'вакуумная камера',cx-2.75,cy+2.95,c.ink3,9,'left');
      // источник в свинцовом блоке и щель
      ctx.fillStyle=c.ink2; ctx.fillRect(cx-2.45,cy-0.4,0.75,0.8); ctx.fillStyle=c.meas; ctx.fillRect(cx-1.78,cy-0.08,0.08,0.16);
      v.text(ctx,'α',cx-2.07,cy,c.canvas,10,'center',true);
      ctx.fillStyle=c.ink2; ctx.fillRect(cx-1.4,cy+0.08,0.1,0.4); ctx.fillRect(cx-1.4,cy-0.48,0.1,0.4);
      LAB.beamOf(ctx,v,cx-1.7,cy,cx,cy,0.1,0.1,c.meas,0.5);
      // несколько траекторий у фольги: чем ближе к ядру, тем больше угол (модель)
      const kd=0.0004*(this.d?this.d(p):45);
      ctx.strokeStyle=c.meas; ctx.lineWidth=v.lw(1); ctx.globalAlpha=.4;
      for(const b of [0.02,0.05,0.12,0.3,-0.04,-0.1,-0.25]){ const th=2*Math.atan(kd/Math.abs(b))*Math.sign(b);
        ctx.beginPath(); ctx.moveTo(cx-0.9,cy+b); ctx.lineTo(cx,cy+b); ctx.lineTo(cx+1.6*Math.cos(th),cy+b+1.6*Math.sin(th)); ctx.stroke(); }
      ctx.globalAlpha=1;
      ctx.fillStyle='#c9a227'; ctx.fillRect(cx-0.03,cy-0.95,0.06,1.9);
      v.text(ctx,`фольга: ${({79:'золото',47:'серебро',29:'медь',13:'алюминий'})[p.Z]}`,cx+0.12,cy-1.2,c.ink2,9,'left');
      // плечо: экран ZnS с микроскопом
      ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(4); ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx+2.4*Math.cos(θ),cy+2.4*Math.sin(θ)); ctx.stroke();
      LAB.detector(ctx,v,cx+2.3*Math.cos(θ),cy+2.3*Math.sin(θ),θ,{L:0.8,W:0.45,lit:s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.06});
      ART.arcOf(ctx,v,cx,cy,0,θ,0.9,c.sec); v.text(ctx,`θ = ${p.thd}°`,cx+1.25*Math.cos(θ/2),cy+1.25*Math.sin(θ/2),c.sec,10,'center',true);
      v.text(ctx,'экран ZnS с микроскопом — плечо тянется',L.ax+3.9,L.ay+3.85,c.ink3,9,'right');
      const r=s.tE>0?s.N/s.tE:0;
      LAB.displayOf(ctx,v,L.ax-4.0,L.ay-3.25,2.6,0.6,String(s.N),{name_:'вспышек',fontPx:13});
      LAB.displayOf(ctx,v,L.ax-1.25,L.ay-3.25,2.4,0.6,s.tE.toFixed(0),{name_:'время, с',fontPx:13});
      LAB.displayOf(ctx,v,L.ax+1.3,L.ay-3.25,2.7,0.6,r.toFixed(2),{name_:'1/с',fontPx:13});
      /* ---- пульт ---- */
      const px=L.px, py=L.py, im=this.logName(p), log=LAB.journalOf(im);
      LAB.buttonOf(ctx,v,px,py+3.05,2.6,0.55,'Записать N(θ)',(s,p)=>{ if(s.N>0) LAB.recordIt(SIMS.rutherford.logName(p),{x:p.thd,y:s.N/s.tE,σ:Math.sqrt(s.N)/s.tE}); s.N=0; s.tE=0; });
      LAB.buttonOf(ctx,v,px+2.75,py+3.05,2.2,0.55,'Сброс счёта',(s)=>{ s.N=0; s.tE=0; });
      LAB.buttonOf(ctx,v,px+5.1,py+3.05,2.5,0.55,'Очистить журнал',(s,p)=>LAB.clearIt(SIMS.rutherford.logName(p)));
      const G=LAB.graphOf(ctx,v,{x:px,y:py-0.6,w:7.6,h:3.4,x0:0,x1:180,y0:0.005,y1:2000,logY:true,xl:'θ, °',yl:'вспышек/с',name_:`журнал: ${log.length} углов`});
      if(p.hist) LAB.curveOf(ctx,v,G,5,178,t=>this.speedOf(p,t)+this.bg,c.dang,true,300);
      LAB.pointsOf(ctx,v,G,log,c.acc);
      const s4=t=>Math.pow(Math.sin(t*Math.PI/360),4), q=log.map(z=>({x:z.x,y:z.y*s4(z.x)*1000,σ:z.σ*s4(z.x)*1000}));
      const H=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:2.85,x0:0,x1:180,y0:0,y1:Math.max(0.1,...q.map(z=>z.y+z.σ))*1.2,xl:'θ, °',yl:'N·sin⁴(θ/2), 10⁻³/с',name_:'проверка закона: должно быть постоянным'});
      if(p.hist) LAB.curveOf(ctx,v,H,5,178,()=>this.speedOf(p,90)*s4(90)*1000,c.dang,true,2);
      LAB.pointsOf(ctx,v,H,q,c.acc);
    }
  });
})();

/* ================== АНТИВЕЩЕСТВО: СОВПАДЕНИЯ ДВУХ ДЕТЕКТОРОВ И СПЕКТРОМЕТР ПАР ==================
   Аннигиляция: источник ²²Na испускает позитроны, они аннигилируют рядом;
   два сцинтилляционных детектора включены на совпадения. Совпадения есть,
   только когда детекторы стоят друг напротив друга — фотоны летят
   встречно; спектр одного детектора показывает пик 511 кэВ = mc².
   Рождение пар: меченые фотоны энергии Eγ на свинцовой мишени, магнитный
   спектрометр ловит e⁺ и e⁻ в совпадении; ниже 2mc² счёт — только фон. */
(function(){
  const D=SIMS.antimatter; if(!D) return;
  Object.assign(D,{
    hudAware:true, schema:true, timeless:false,
    params:[
      {key:'proc',label:'Опыт',type:'select',default:'annih',
       options:[{v:'annih',t:'Аннигиляция: совпадения двух детекторов'},{v:'pair', t:'Рождение пар: спектрометр e⁺e⁻'}]},
      {key:'phi',label:'Угол между детекторами',unit:'°',min:90,max:180,step:1,default:180,showIf:p=>p.proc==='annih'},
      {key:'Eg',label:'Энергия фотона (для рождения пары)',unit:'МэВ',min:0.2,max:5,step:0.01,default:2,showIf:p=>p.proc==='pair'},
      LAB_SOUND,
      {type:'group',label:'Показывать'},
      {key:'bal', label:'Теория поверх данных',type:'check',default:true},
      {key:'anim',label:'',type:'check',default:true,showIf:()=>false},
      {key:'pet', label:'',type:'check',default:true,showIf:()=>false}
    ],
    A:2e4,                                               // распадов ²²Na в секунду (условно)
    ε:0.01,                                              // доля фотонов, попадающих в детектор
    matched(p){ const d=(p.phi-180)/3.5; return this.A*0.9*this.ε*0.7*Math.exp(-d*d/2)+2*50e-9*Math.pow(this.A*this.ε*2.5,2); },
    par(p){ const t=1.022; return p.Eg<=t?0.05:0.05+40*Math.pow(Math.log(p.Eg/t),1.6); },
    NB:75,
    init(p){ return {t:0,ph:0,seed:1932,N:0,tE:0,b:new Array(this.NB).fill(0),sch:[],hitsList:[],sum:0,sum2:0,n2:0,__stop:null}; },
    step(s,dt,p){
      LAB.soundOn=!!p.snd; s.t+=dt; s.tE+=dt; s.ph+=dt;
      if(p.proc==='annih'){
        const n=LAB.poisson(s,this.matched(p)*dt); s.N+=n; for(let i=0;i<Math.min(n,4);i++) LAB.clickOne(s,0,0);
        // спектр детектора 1: 511 кэВ и 1275 кэВ, с комптоновскими «пьедесталами»
        const m=LAB.poisson(s,90*dt);
        for(let i=0;i<m;i++){ const E0=LAB.rnd(s)<0.78?511:1275, edge=E0*(2*E0/511)/(1+2*E0/511);
          let E=LAB.rnd(s)<0.32?E0*(1+0.045*LAB.gaussOf(s)):LAB.rnd(s)*edge; const k=Math.floor(E/1500*this.NB); if(k>=0&&k<this.NB) s.b[k]++; }
      } else {
        const n=LAB.poisson(s,this.par(p)*dt);
        for(let i=0;i<n;i++){ s.N++; if(i<4) LAB.clickOne(s,0,0);
          if(p.Eg>1.022){ const T=p.Eg-1.022+0.03*LAB.gaussOf(s); s.sum+=T; s.sum2+=T*T; s.n2++; } }
      }
    },
    readouts(s,p){
      const r=s.tE>0?s.N/s.tE:0;
      let out;
      if(p.proc==='annih') out=[['процесс','аннигиляция e⁺ + e⁻ → 2γ',''],
        ['энергия покоя электрона mc²',this.me,'МэВ'],['энергия покоя позитрона',this.me,'МэВ'],['всего энергии',this.Etotal(),'МэВ'],
        ['рождается фотонов',2,''],['энергия каждого фотона',this.Ephoton(),'МэВ'],['проверка сохранения энергии',2*this.Ephoton(),'МэВ'],
        ['почему два, а не один','иначе не сохранился бы импульс',''],['вещество исчезает полностью',100,'% массы → энергия'],
        ['совпадений',s.N,''],['скорость совпадений',r,'1/с']];
      else out=[['процесс','рождение пары γ → e⁺ + e⁻',''],['энергия фотона',p.Eg,'МэВ'],['порог 2mc²',this.threshold(),'МэВ'],
        ['хватает ли энергии',this.canPair(p)?1:0,this.canPair(p)?'да':'НЕТ: пара не родится'],['уйдёт на массы частиц',this.canPair(p)?this.threshold():0,'МэВ'],
        ['останется кинетической',this.kinetic(p),'МэВ'],['на каждую частицу',this.kinetic(p)/2,'МэВ'],['нужно тяжёлое ядро рядом',1,'чтобы сохранился импульс'],
        ['пар в совпадении',s.N,''],['скорость счёта пар',r,'1/с']];
      if(p.proc==='pair'&&s.n2>2) out.push(['измеренная T₊ + T₋',s.sum/s.n2,'МэВ']);
      return out;
    },
    onPress:labPress,
    fit(p,vp){ return LAB.fitBench(vp); },
    logName(p){ return 'antimatter:'+p.proc; },
    draw(ctx,s,v,p){
      LAB.frame();
      const c=LAB.colOf(v), L=LAB.layout_(), ax=L.ax, ay=L.ay+0.5, im=this.logName(p), log=LAB.journalOf(im), r=s.tE>0?s.N/s.tE:0;
      const lit=s.sch.length&&s.t-s.sch[s.sch.length-1].t<0.06;
      if(p.proc==='annih'){
        const φ=p.phi*Math.PI/180, R=2.7, sy=ay+0.6;
        // шкала угла второго детектора
        ctx.strokeStyle=c.line; ctx.lineWidth=v.lw(1.2); ctx.beginPath();
        for(let i=0;i<=40;i++){ const q=Math.PI/2+Math.PI/2*i/40; i?ctx.lineTo(ax+R*Math.cos(Math.PI+q),sy+R*Math.sin(Math.PI+q)):ctx.moveTo(ax+R*Math.cos(Math.PI+q),sy+R*Math.sin(Math.PI+q)); } ctx.stroke();
        for(let dg=90;dg<=180;dg+=30){ const q=Math.PI+dg*Math.PI/180; v.text(ctx,`${dg}°`,ax+(R+0.85)*Math.cos(q),sy+(R+0.85)*Math.sin(q),c.ink3,8.5,'center'); }
        // пара γ-квантов по 511 кэВ — строго в противоположные стороны
        const ga=Math.PI+0.0; ART.dashed(ctx,v,ax-(R-0.2),sy,ax+(R-0.2),sy,c.meas,.55);
        v.text(ctx,'e⁺ + e⁻ → γ + γ, по 511 кэВ',ax,sy+0.45,c.meas,9,'center');
        ctx.fillStyle=c.dang; ctx.beginPath(); ctx.arc(ax,sy,0.17,0,7); ctx.fill();
        v.text(ctx,'источник ²²Na',ax,sy-0.45,c.ink2,9,'center',true);
        LAB.detector(ctx,v,ax-R,sy,Math.PI,{L:1.0,W:0.6,lit});
        LAB.detector(ctx,v,ax-R*Math.cos(φ),sy-R*Math.sin(φ),Math.PI+φ,{L:1.0,W:0.6,lit});
        v.text(ctx,'детектор 1',ax-R-0.5,sy+0.6,c.ink3,9,'center');
        v.text(ctx,'детектор 2',ax-R*Math.cos(φ)+0.5*Math.cos(φ),sy-R*Math.sin(φ)-0.65,c.ink3,9,'center');
        ART.arcOf(ctx,v,ax,sy,Math.PI,Math.PI+φ,0.75,c.sec);
        // схема совпадений: щелчок, только если оба детектора сработали в окне 50 нс
        const bx=ax-0.9, by=ay-2.1;
        LAB.rectOf(ctx,bx,by,1.8,0.55,LAB.px(3)); ctx.fillStyle=c.panel2; ctx.fill(); ctx.strokeStyle=lit?c.meas:c.ink3; ctx.lineWidth=v.lw(1.3); ctx.stroke();
        v.text(ctx,'совпадения',bx+0.9,by+0.28,lit?c.meas:c.ink2,9,'center',true);
        ART.wire(ctx,v,[[ax-R-0.4,sy-0.3],[ax-R-0.4,by+0.28],[bx,by+0.28]],c.ink3);
        ART.wire(ctx,v,[[ax-R*Math.cos(φ)-0.6*Math.cos(φ),sy-R*Math.sin(φ)-0.3],[ax+3.0,sy-R*Math.sin(φ)-0.3>by+0.28?by+0.28:by+0.28],[bx+1.8,by+0.28]],c.ink3);
        v.text(ctx,'окно 50 нс',bx+0.9,by-0.25,c.ink3,8.5,'center');
      } else {
        LAB.sourceOf(ctx,v,ax-2.6,ay,1.0,0.6,'');
        v.text(ctx,`γ: ${p.Eg} МэВ`,ax-3.1,ay+0.55,c.ink2,9,'center',true);
        LAB.ray(ctx,v,[[ax-2.6,ay],[ax-0.1,ay]],c.ink3,0.5);
        ctx.fillStyle=c.ink2; ctx.fillRect(ax-0.1,ay-0.5,0.12,1.0); v.text(ctx,'свинец',ax,ay-0.75,c.ink3,8.5,'center');
        LAB.rectOf(ctx,ax+0.4,ay-2.0,2.8,4.0,0.2); ctx.strokeStyle=c.ink3; ctx.lineWidth=v.lw(1.2); ctx.stroke();
        v.text(ctx,'магнит ⊙ B',ax+1.8,ay+2.25,c.ink3,8.5,'center');
        LAB.detector(ctx,v,ax+3.5,ay+1.6,0,{L:0.7,W:0.45,lit,name_:'e⁺',dy:0.5});
        LAB.detector(ctx,v,ax+3.5,ay-1.6,0,{L:0.7,W:0.45,lit,name_:'e⁻',dy:-0.5});
        LAB.ray(ctx,v,[[ax+0.1,ay],[ax+1.5,ay+0.7],[ax+3.4,ay+1.6]],c.acc,0.4); LAB.ray(ctx,v,[[ax+0.1,ay],[ax+1.5,ay-0.7],[ax+3.4,ay-1.6]],c.acc,0.4);
      }
      LAB.displayOf(ctx,v,ax-4.0,L.ay-3.25,2.6,0.6,String(s.N),{name_:p.proc==='annih'?'совпадений':'пар',fontPx:13});
      LAB.displayOf(ctx,v,ax-1.25,L.ay-3.25,2.4,0.6,s.tE.toFixed(0),{name_:'время, с',fontPx:13});
      LAB.displayOf(ctx,v,ax+1.3,L.ay-3.25,2.7,0.6,r.toFixed(2),{name_:'1/с',fontPx:13});
      /* ---- пульт ---- */
      const px=L.px, py=L.py;
      LAB.buttonOf(ctx,v,px,py+3.05,2.6,0.55,'Записать точку',(s,p)=>{ if(s.tE>0) LAB.recordIt(SIMS.antimatter.logName(p),{x:p.proc==='annih'?p.phi:p.Eg,y:s.N/s.tE,σ:Math.sqrt(Math.max(s.N,1))/s.tE}); s.N=0; s.tE=0; });
      LAB.buttonOf(ctx,v,px+2.75,py+3.05,2.2,0.55,'Сброс счёта',(s)=>{ s.N=0; s.tE=0; });
      LAB.buttonOf(ctx,v,px+5.1,py+3.05,2.5,0.55,'Очистить журнал',(s,p)=>LAB.clearIt(SIMS.antimatter.logName(p)));
      if(p.proc==='annih'){
        const G=LAB.graphOf(ctx,v,{x:px,y:py-0.4,w:7.6,h:3.2,x0:90,x1:180,y0:0,y1:Math.max(this.matched({phi:180})*1.2,...log.map(q=>q.y+q.σ)),xl:'угол между детекторами, °',yl:'совпадений/с',name_:`журнал: ${log.length} углов`});
        if(p.bal) LAB.curveOf(ctx,v,G,90,180,phi=>this.matched({phi}),c.dang,true,300);
        LAB.pointsOf(ctx,v,G,log,c.acc);
        const w=1500/this.NB, ymax=Math.max(5,...s.b.map(n=>n+Math.sqrt(n)));
        const H=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:3.0,x0:0,x1:1500,y0:0,y1:ymax*1.1,xl:'E, кэВ',yl:'фотонов',name_:'спектр детектора 1'});
        LAB.cols(ctx,v,H,s.b,0,w,c.acc,0.5);
        for(const [E,t] of [[511,'511 кэВ = mc²'],[1275,'1275 кэВ (²²Na)']]) v.text(ctx,t,H.X(E),H.y+H.h-LAB.px(10),c.dang,8.5,'center',true);
      } else {
        const G=LAB.graphOf(ctx,v,{x:px,y:py-3.6,w:7.6,h:6.35,x0:0,x1:5,y0:0,y1:Math.max(10,this.par({Eg:5})*1.1,...log.map(q=>q.y+q.σ)),xl:'Eγ, МэВ',yl:'пар/с',name_:`журнал: ${log.length} энергий`});
        if(p.bal) LAB.curveOf(ctx,v,G,0,5,Eg=>this.par({Eg}),c.dang,true,300);
        ctx.strokeStyle=c.ink3; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.beginPath(); ctx.moveTo(G.X(1.022),G.y); ctx.lineTo(G.X(1.022),G.y+G.h); ctx.stroke(); ctx.setLineDash(EMPTY_DASH);
        v.text(ctx,'2mc² = 1,022 МэВ',G.X(1.022)+LAB.px(4),G.y+G.h*0.85,c.ink3,8.5,'left');
        LAB.pointsOf(ctx,v,G,log,c.acc);
        if(s.n2>2) v.text(ctx,`сумма энергий пары: ${(s.sum/s.n2).toFixed(3)} МэВ = Eγ − 2mc²`,G.x+G.w-LAB.px(6),G.y+G.h-LAB.px(10),c.acc,9,'right',true);
      }
    }
  });
})();
