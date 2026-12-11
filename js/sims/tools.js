/* ===================== ИНСТРУМЕНТЫ МОДЕЛЕЙ ДЛЯ СТАРЫХ СЦЕН =====================
   Сцены, написанные до 9.5, получают здесь свои ручки и зонды — не трогая
   их физику. Каждая ручка привязана к тому, что уже нарисовано: поршень,
   конец стержня, вершина цикла, точка на изотерме. Зонд отвечает на вопрос
   «а что здесь?» в любой точке графика или тела — так одна и та же модель
   решает не только задачу, под которую её писали.

   Файл грузится после всех сцен; если какой-то сцены нет (тесты грузят
   файлы по одному), её инструменты просто не ставятся.                     */
(function(){
  const register=(id,f)=>{ if(typeof SIMS!=='undefined'&&SIMS[id]&&!SIMS[id].tools) SIMS[id].tools=f; };
  const findInverse=(f,a,b,y)=>{ let lo=a,hi=b; const up=f(b)>f(a); for(let i=0;i<60;i++){ const m=(lo+hi)/2; if((f(m)<y)===up) lo=m; else hi=m; } return (lo+hi)/2; };

  /* ---------- газ в ящике ---------- */
  register('gas',function(p){ const S=this;
    return [HANDLES({name:'Поршень и температура',
      gripsOf(p){ return [{id:'piston',x:p.Lx*(p.piston?p.pistonX:1),y:p.Ly/2,name_:p=>`поршень: ${Math.round((p.piston?p.pistonX:1)*100)} % ширины`,
          drag_(t,wx){ t.set('piston',true); t.p.piston=true; t.set('pistonX',wx/t.p.Lx); },keys_:{ArrowLeft:['pistonX',-0.05],ArrowRight:['pistonX',0.05]}},
        {id:'T',x:p.Lx+0.5,y:p.Ly*clamp(p.T/1200,0,1),name_:p=>`T = ${p.T} K`,drag_(t,wx,wy){ t.set('T',wy/t.p.Ly*1200); },keys_:{ArrowUp:['T',10],ArrowDown:['T',-10]}}]; }})]; });

  /* ---------- микросостояния ---------- */
  register('micro',function(p){ const S=this;
    return [HANDLES({name:'Дырка в перегородке',
      gripsOf(p){ return [{id:'rate',x:S.Lx/2,y:S.Ly/2,name_:p=>`${p.rate} переходов в секунду (тяните вверх-вниз)`,
        drag_(t,wx,wy,stt){ t.set('rate',stt.p.rate*Math.pow(2,(wy-stt.wy)/1.2)); },keys_:{ArrowUp:['rate',5],ArrowDown:['rate',-5]}}]; }})]; });

  /* ---------- калориметрия: зонд по графику T(Q) ---------- */
  register('calorimetry',function(p){ const S=this;
    const frame_=p=>{ const Sb=S.S(p), x0=-5.2, x1=5.2, y0=-1.6, y1=3.2, Tmin=Math.min(p.T0,Sb.Tm)-20, Tmax=Sb.Tb+230; return {x0,x1,y0,y1,Tmin,Tmax,Qt:S.Qtotal(p)}; };
    return [HANDLES({name:'Начальная температура',
        gripsOf(p){ const R_=frame_(p); return [{id:'T0',x:R_.x0,y:R_.y0+(R_.y1-R_.y0)*clamp((p.T0-R_.Tmin)/(R_.Tmax-R_.Tmin),0,1),name_:p=>`t₀ = ${p.T0} °C`,
          drag_(t,wx,wy,stt){ const R0_=frame_(stt.p); t.set('T0',R0_.Tmin+(wy-R0_.y0)/(R0_.y1-R0_.y0)*(R0_.Tmax-R0_.Tmin)); },keys_:{ArrowUp:['T0',1],ArrowDown:['T0',-1]}}]; }}),
      PROBE({hint:'щёлкните по графику — сколько теплоты подведено к этой точке и что с веществом',
        measurement(p,s,x,y){ const R_=frame_(p); if(x<R_.x0||x>R_.x1) return null; const Q=(x-R_.x0)/(R_.x1-R_.x0)*R_.Qt, st=S.stateAtQ(p,Q);
          return [`Q = ${(Q/1000).toFixed(1)} кДж`,`t = ${st.T.toFixed(1)} °C`,`время нагрева ${(Q/p.P).toFixed(0)} с`]; }})]; });

  /* ---------- цикл Карно: температуры резервуаров на шкале ---------- */
  register('carnot',function(p){ const S=this;
    const xT=-0.7+1.3+0.35, y=T=>-3+6*clamp(T/1200,0,1);
    return [HANDLES({name:'Температуры нагревателя и холодильника',
      gripsOf(p){ return [{id:'T1',x:xT,y:y(p.T1),name_:p=>`T₁ = ${p.T1} K`,drag_(t,wx,wy){ t.set('T1',(wy+3)/6*1200); },keys_:{ArrowUp:['T1',10],ArrowDown:['T1',-10]}},
        {id:'T2',x:xT,y:y(p.T2),name_:p=>`T₂ = ${p.T2} K`,drag_(t,wx,wy){ t.set('T2',(wy+3)/6*1200); },keys_:{ArrowUp:['T2',10],ArrowDown:['T2',-10]}}]; }})]; });

  /* ---------- Ван-дер-Ваальс: изотерма и объём ---------- */
  register('vdw',function(p){ const S=this, π=(φ,τ)=>8*τ/(3*φ-1)-3/(φ*φ);
    const Xi=x=>findInverse(f=>S.X(f),0.36,5.6,x), Yi=y=>(y-0.3)/4*2;
    return [HANDLES({name:'Изотерма и объёмы',
        gripsOf(p){ return [{id:'tau',x:S.X(3),y:S.Y(π(3,p.tau)),name_:p=>`T = ${p.tau} T_кр (тяните вверх-вниз)`,drag_(t,wx,wy){ const φ=3, pp=Yi(wy); t.set('tau',(pp+3/(φ*φ))*(3*φ-1)/8); },keys_:{ArrowUp:['tau',0.01],ArrowDown:['tau',-0.01]}},
          {id:'phi0',x:S.X(p.phi0),y:0.3,name_:p=>`начало V = ${p.phi0} V_кр`,drag_(t,wx){ t.set('phi0',Xi(wx)); },keys_:{ArrowRight:['phi0',0.1],ArrowLeft:['phi0',-0.1]}},
          {id:'phi1',x:S.X(p.phi1),y:0.3,name_:p=>`конец V = ${p.phi1} V_кр`,drag_(t,wx){ t.set('phi1',Xi(wx)); },keys_:{ArrowRight:['phi1',0.01],ArrowLeft:['phi1',-0.01]}}]; }}),
      PROBE({hint:'щёлкните по диаграмме — объём и давление в приведённых и обычных единицах',
        measurement(p,s,x,y){ if(x<0.4||x>6.1||y<0.3||y>4.5) return null; const φ=Xi(x), pp=Yi(y), v=S.vOf(p);
          return [`V = ${φ.toFixed(2)} V_кр`,`p = ${pp.toFixed(2)} p_кр = ${(pp*v.pc/1e6).toFixed(2)} МПа`,`на изотерме здесь p = ${π(φ,p.tau).toFixed(2)} p_кр`]; }})]; });

  /* ---------- теплопроводность ---------- */

  /* ---------- броуновское движение: доля частиц внутри круга ---------- */

  /* ---------- капилляры ---------- */

  /* ---------- растяжение: зонд по диаграмме ---------- */

  /* ---------- циклы Отто и Дизеля ---------- */
  register('otto',function(p){ const S=this;
    const frame_=p=>{ const {P}=S.pointsOf(p), Vm=P[0][0]*1.08, pm=Math.max(P[2][1],P[1][1])*1.1, gx=0.4, gy=0.4, gw=5.4, gh=4;
      return {P,X:V=>gx+V/Vm*gw,Y:pp=>gy+pp/pm*gh,Vi:x=>(x-gx)/gw*Vm,Pi:y=>(y-gy)/gh*pm,gx,gy,gw,gh}; };
    return [HANDLES({name:'Сжатие и подвод теплоты',
        gripsOf(p){ const R_=frame_(p), h=[{id:'eps',x:R_.X(R_.P[1][0]),y:R_.Y(R_.P[1][1]),name_:p=>`ε = ${p.eps} (тяните вбок)`,drag_(t,wx,wy,stt){ const R0_=frame_(stt.p); t.set('eps',stt.p.V1/1000/Math.max(1e-6,R0_.Vi(wx))); },keys_:{ArrowLeft:['eps',0.5],ArrowRight:['eps',-0.5]}}];
          if(p.cyc==='diesel') h.push({id:'rho',x:R_.X(R_.P[2][0]),y:R_.Y(R_.P[2][1]),name_:p=>`β = ${p.rho} (тяните вбок)`,drag_(t,wx,wy,stt){ const R0_=frame_(stt.p); t.set('rho',R0_.Vi(wx)/R0_.P[1][0]); },keys_:{ArrowRight:['rho',0.1],ArrowLeft:['rho',-0.1]}});
          else h.push({id:'qin',x:R_.X(R_.P[2][0]),y:R_.Y(R_.P[2][1]),name_:p=>`теплота сгорания ${p.qin} Дж (тяните вверх)`,drag_(t,wx,wy,stt){ t.set('qin',stt.p.qin*Math.pow(2,(wy-stt.wy)/1.2)); },keys_:{ArrowUp:['qin',10],ArrowDown:['qin',-10]}});
          return h; }}),
      PROBE({hint:'щёлкните по pV-диаграмме — объём, давление и температура в этой точке',
        measurement(p,s,x,y){ const R_=frame_(p); if(x<R_.gx||x>R_.gx+R_.gw||y<R_.gy||y>R_.gy+R_.gh) return null; const V=R_.Vi(x), P=R_.Pi(y), ν=S.pointsOf(p).ν;
          return [`V = ${(V*1000).toFixed(3)} л`,`p = ${(P/1000).toFixed(0)} кПа`,`T = ${(P*V/(ν*8.314462618)).toFixed(0)} К`]; }})]; });
  /* ===================== МЕХАНИКА ===================== */
  const deg=r=>r*180/Math.PI;
  register('circular',function(p){ return [PARAM_HANDLES({name:'Радиус и скорость',gripsOf:[
    {key:'R',where:p=>[p.R,0],name_:p=>`R = ${p.R} м`,set(t,wx,wy){ t.set('R',Math.hypot(wx,wy)); },step_:0.1},
    {key:'v',where:p=>[0,p.R],axis:'x',k:0.5,name_:p=>`v = ${p.v} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode!=='acc'},
    {key:'v0',where:p=>[0,p.R],axis:'x',k:0.5,name_:p=>`v₀ = ${p.v0} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='acc'},
    {key:'at',where:p=>[-p.R,0],axis:'y',k:0.5,name_:p=>`aτ = ${p.at} м/с² (вверх-вниз)`,step_:0.1,showIf:p=>p.mode==='acc'}]})]; });
  register('river',function(p){ return [PARAM_HANDLES({name:'Река и лодка',gripsOf:[
    {key:'d',where:p=>[0,p.d],name_:p=>`d = ${p.d} м`,set(t,wx,wy){ t.set('d',wy); },axis:'y',step_:1},
    {key:'u',where:p=>[-p.d*0.3,p.d/2],axis:'x',k:0.05,name_:p=>`u = ${p.u} м/с (тяните вбок)`,step_:0.1},
    {key:'ang',where:p=>[Math.cos(p.ang*Math.PI/180)*p.vb*p.d*0.04,Math.sin(p.ang*Math.PI/180)*p.vb*p.d*0.04],name_:p=>`нос под ${p.ang}°, v = ${p.vb} м/с`,
      set(t,wx,wy){ t.set('ang',(deg(Math.atan2(wy,wx))+360)%360); t.set('vb',Math.hypot(wx,wy)/(t.p.d*0.04)); },step_:1}]})]; });
  register('incline',function(p){ const S=this; return [PARAM_HANDLES({name:'Угол и длина плоскости',gripsOf:[
    {key:'th',where:(p,s)=>{ const G=S.geom(s||S.init(p),p); return [0,G.H]; },name_:p=>`θ = ${p.th}°`,axis:'y',step_:1,
      set(t,wx,wy){ if(t.p.baseFix) t.set('th',deg(Math.atan2(Math.max(0,wy),t.p.b))); else t.set('th',deg(Math.asin(clamp(wy/t.p.L,0,0.996)))); }},
    {key:'L',where:(p,s)=>{ const G=S.geom(s||S.init(p),p); return [G.X,0]; },name_:p=>p.baseFix?`b = ${p.b} м`:`L = ${p.L} м`,axis:'x',step_:0.5,
      set(t,wx){ if(t.p.baseFix) t.set('b',wx); else t.set('L',wx/Math.cos(t.p.th*Math.PI/180)); }}]})]; });
  register('lift',function(p){ return [PARAM_HANDLES({name:'Разгон и путь',gripsOf:[
    {key:'a',where:()=>[5.4,4],axis:'y',k:0.5,name_:p=>`a = ${p.a} м/с² (вверх-вниз)`,step_:0.1},
    {key:'H',where:()=>[7,8.6],axis:'y',logged:1.5,name_:p=>`путь ${p.H} м (вверх-вниз)`,step_:1}]})]; });
  register('newton2',function(p){ return [PARAM_HANDLES({name:'Тела и сила',gripsOf:[1,2,3].map(i=>({key:'x'+i,where:p=>[p['x'+i],0.15],name_:p=>`x${'₁₂₃'[i-1]} = ${p['x'+i]} м`,axis:'x',step_:0.1,
      set(t,wx){ t.set('x'+i,wx); },showIf:p=>i<=p.n})).concat([
    {key:'F',where:p=>[p['x'+(p.applyTo||1)]+1.2,1.2],axis:'x',k:2,name_:p=>`F = ${p.F} Н (тяните вбок)`,step_:1,showIf:p=>p.Flaw!=='ramp'},
    {key:'Fa',where:p=>[p['x'+(p.applyTo||1)]+1.2,1.2],axis:'x',k:1,name_:p=>`α = ${p.Fa} Н/с (тяните вбок)`,step_:0.1,showIf:p=>p.Flaw==='ramp'}])})]; });
  register('conical',function(p){ return [PARAM_HANDLES({name:'Нить',gripsOf:[
    {key:'th',where:p=>[p.L*Math.sin(p.th*Math.PI/180),-p.L*Math.cos(p.th*Math.PI/180)],name_:p=>`L = ${p.L} м, угол ${p.th}°`,step_:1,
      set(t,wx,wy){ t.set('L',Math.hypot(wx,wy)); t.set('th',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); }}]})]; });
  register('orbit',function(p){ const S=this; return [PARAM_HANDLES({name:'Старт спутника',gripsOf:[
    {key:'r0',where:p=>[p.r0,0],name_:p=>`r₀ = ${p.r0}·10⁶ м`,axis:'x',step_:1,set(t,wx,wy){ t.set('r0',Math.hypot(wx,wy)); }},
    {key:'v0',where:p=>[p.r0,p.r0*0.25],axis:'y',k:0.02,name_:p=>`v₀ = ${p.v0} км/с (вверх-вниз)`,step_:0.1}]}),
    PROBE({hint:'щёлкните в любую точку — поле тяготения, круговая и вторая космическая скорости на этом расстоянии',
      measurement(p,s,x,y){ const r=Math.hypot(x,y)*1e6, mu=S.si(p).mu; if(r<p.Rc*1e6) return ['внутри планеты'];
        return [`r = ${(r/1e6).toFixed(2)}·10⁶ м`,`g = ${(mu/(r*r)).toPrecision(3)} м/с²`,`v₁ = ${(Math.sqrt(mu/r)/1000).toFixed(2)} км/с`,`v₂ = ${(Math.sqrt(2*mu/r)/1000).toFixed(2)} км/с`]; }})]; });
  register('energy',function(p){ const S=this; return [PARAM_HANDLES({name:'Высота, сжатие, горка',gripsOf:[
    {key:'h0',where:p=>[0,p.h0],name_:p=>`h₀ = ${p.h0} м`,axis:'y',step_:0.1,set(t,wx,wy){ t.set('h0',wy); },showIf:p=>p.mode==='hill'},
    {key:'x0',where:p=>[p.x0,0.3],name_:p=>`x₀ = ${p.x0} м`,axis:'x',step_:0.05,set(t,wx){ t.set('x0',wx); },showIf:p=>p.mode==='spring'},
    {key:'v0f',where:()=>[0,0.6],axis:'x',k:1,name_:p=>`v₀ = ${p.v0f} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='fric'},
    {key:'hs',where:p=>[0,p.hs],name_:p=>`h = ${p.hs} м`,axis:'y',step_:0.1,set(t,wx,wy){ t.set('hs',wy); },showIf:p=>p.mode==='slope'},
    {key:'alS',where:p=>[p.hs/Math.tan(p.alS*Math.PI/180),0],name_:p=>`α = ${p.alS}°`,axis:'x',step_:1,set(t,wx){ t.set('alS',deg(Math.atan2(t.p.hs,Math.max(0.01,wx)))); },showIf:p=>p.mode==='slope'}]})]; });
  register('econs',function(p){ return [PARAM_HANDLES({name:'Начальные условия',gripsOf:[
    {key:'x0',where:p=>[p.x0,0.5],name_:p=>`x₀ = ${p.x0} м`,axis:'x',step_:0.1,set(t,wx){ t.set('x0',wx); },showIf:p=>p.exp==='spring'},
    {key:'u1',where:()=>[-4,1.2],axis:'x',k:1,name_:p=>`u₁ = ${p.u1} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.exp==='collide'},
    {key:'u2',where:()=>[4,1.2],axis:'x',k:1,name_:p=>`u₂ = ${p.u2} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.exp==='collide'},
    {key:'r0',where:p=>[p.r0,0],name_:p=>`r₀ = ${p.r0}·10⁶ м`,axis:'x',step_:1,set(t,wx,wy){ t.set('r0',Math.hypot(wx,wy)); },showIf:p=>p.exp==='orbit'}]})]; });
  register('cmass',function(p){ const S=this; return [PARAM_HANDLES({name:'Лодка, выстрел, маятник',gripsOf:[
    {key:'Lb',where:p=>[p.Lb,p.Lb*0.12],name_:p=>`L = ${p.Lb} м`,axis:'x',step_:0.1,set(t,wx){ t.set('Lb',wx); },showIf:p=>p.mode==='boat'},
    {key:'mh',where:p=>[0,p.Lb*0.5],axis:'y',logged:1,name_:p=>`m = ${p.mh} кг (вверх-вниз)`,step_:1,showIf:p=>p.mode==='boat'},
    {key:'th',where:p=>{ const k=0.6; return [p.v0*k*Math.cos(p.th*Math.PI/180),p.v0*k*Math.sin(p.th*Math.PI/180)]; },name_:p=>`v₀ = ${p.v0} м/с, θ = ${p.th}°`,step_:1,
      set(t,wx,wy){ t.set('th',deg(Math.atan2(Math.max(0,wy),Math.max(1e-6,wx)))); t.set('v0',Math.hypot(wx,wy)/0.6); },showIf:p=>p.mode==='shell'},
    {key:'vb',where:()=>[-1,0],axis:'x',logged:1,name_:p=>`v пули = ${p.vb} м/с (тяните вбок)`,step_:1,showIf:p=>p.mode==='pend'}]})]; });
  register('impact',function(p){ return [PARAM_HANDLES({name:'Скорость и упругость',gripsOf:[
    {key:'v0',where:()=>[0,1.4],axis:'y',logged:1,name_:p=>`v₀ = ${p.v0} м/с (вверх-вниз)`,step_:0.1},
    {key:'e',where:()=>[1.4,1.4],axis:'x',k:0.2,name_:p=>`e = ${p.e} (тяните вбок)`,step_:0.01}]})]; });
  register('momentum',function(p){ return [PARAM_HANDLES({name:'Удар и выстрел',gripsOf:[
    {key:'b',where:p=>[0,p.b],name_:p=>`b = ${p.b} м`,axis:'y',step_:0.01,set(t,wx,wy){ t.set('b',wy); },showIf:p=>p.mode==='hit'},
    {key:'v1',where:()=>[-4,-2.5],axis:'x',k:0.5,name_:p=>`v₁ = ${p.v1} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='hit'},
    {key:'vs',where:()=>[2,1],axis:'x',logged:1.5,name_:p=>`скорость снаряда ${p.vs} м/с (тяните вбок)`,step_:1,showIf:p=>p.mode==='recoil'}]})]; });
  register('rocket',function(p){ return [PARAM_HANDLES({name:'Топливо и истечение',gripsOf:[
    {key:'mf',where:()=>[0,0.2],axis:'y',logged:1,name_:p=>`топливо ${p.mf} кг (вверх-вниз)`,step_:100},
    {key:'u',where:()=>[0.8,0.2],axis:'x',logged:1.5,name_:p=>`u = ${p.u} м/с (тяните вбок)`,step_:50}]})]; });
  register('rotor',function(p){ return [PARAM_HANDLES({name:'Блок и грузы',gripsOf:[
    {key:'R',where:p=>[p.R,0],name_:p=>`R = ${p.R} м`,axis:'x',step_:0.01,set(t,wx,wy){ t.set('R',Math.hypot(wx,wy)); }},
    {key:'m1',where:p=>[p.R,-p.h-3*p.R],axis:'y',logged:-0.6,name_:p=>`m₁ = ${p.m1} кг (вверх-вниз)`,step_:0.1,showIf:p=>p.mode!=='maxwell'},
    {key:'m2',where:p=>[-p.R,-p.h-3*p.R],axis:'y',logged:-0.6,name_:p=>`m₂ = ${p.m2} кг (вверх-вниз)`,step_:0.1,showIf:p=>p.mode==='atwood'},
    {key:'m0',where:()=>[0,0],axis:'y',logged:0.6,name_:p=>`m₀ = ${p.m0} кг (вверх-вниз)`,step_:0.1}]})]; });
  register('statics',function(p){ return [PARAM_HANDLES({name:'Опора и грузы',gripsOf:[
    {key:'piv',where:p=>[p.piv,-0.62],name_:p=>`опора в ${p.piv} м`,axis:'x',step_:0.05,set(t,wx){ t.set('piv',wx); },showIf:p=>p.sys==='lever'},
    {key:'m1',where:()=>[0,0.6],axis:'y',logged:0.8,name_:p=>`m₁ = ${p.m1} кг (вверх-вниз)`,step_:0.5,showIf:p=>p.sys==='lever'},
    {key:'m2',where:p=>[p.L,0.6],axis:'y',logged:0.8,name_:p=>`m₂ = ${p.m2} кг (вверх-вниз)`,step_:0.5,showIf:p=>p.sys==='lever'},
    {key:'lpos',where:p=>[p.lpos,0.5],name_:p=>`груз в ${p.lpos} м`,axis:'x',step_:0.05,set(t,wx){ t.set('lpos',wx); },showIf:p=>p.sys==='beam'},
    {key:'ang',where:p=>[p.Ll*Math.cos(p.ang*Math.PI/180),p.Ll*Math.sin(p.ang*Math.PI/180)],name_:p=>`θ = ${p.ang}°`,step_:1,set(t,wx,wy){ t.set('ang',deg(Math.atan2(wy,Math.abs(wx)))); },showIf:p=>p.sys==='ladder'},
    {key:'braceA',where:()=>[1,-1],axis:'y',k:-15,name_:p=>`растяжка под ${p.braceA}° (вверх-вниз)`,step_:1,showIf:p=>p.sys==='bracket'}]})]; });
  register('stability',function(p){ return [PARAM_HANDLES({name:'Наклон плоскости',gripsOf:[
    {key:'ang',where:p=>[2.6*Math.cos(p.ang*Math.PI/180),-2.6*Math.sin(p.ang*Math.PI/180)],name_:p=>`наклон ${p.ang}°`,step_:1,set(t,wx,wy){ t.set('ang',deg(Math.atan2(-wy,Math.max(1e-6,wx)))); }}]})]; });
  register('rolling',function(p){ return [PARAM_HANDLES({name:'Склон',gripsOf:[
    {key:'ang',where:p=>[p.L*Math.cos(p.ang*Math.PI/180),-p.L*Math.sin(p.ang*Math.PI/180)],name_:p=>`α = ${p.ang}°, длина ${p.L} м`,step_:1,
      set(t,wx,wy){ t.set('ang',deg(Math.atan2(-wy,Math.max(1e-6,wx)))); t.set('L',Math.hypot(wx,wy)); }}]})]; });
  register('spring',function(p){ return [PARAM_HANDLES({name:'Отклонение и жёсткость',gripsOf:[
    {key:'A',where:p=>[p.A,0.5],name_:p=>`x₀ = ${p.A} м`,axis:'x',step_:0.1,set(t,wx){ t.set('A',Math.abs(wx)); },showIf:p=>!p.vert},
    {key:'k',where:p=>[-2,1.3],axis:'x',logged:1,name_:p=>`k = ${p.k} Н/м (тяните вбок)`,step_:1,showIf:p=>!p.vert},
    {key:'m',where:p=>[p.A,1.3],axis:'y',logged:0.8,name_:p=>`m = ${p.m} кг (вверх-вниз)`,step_:0.1,showIf:p=>!p.vert}]})]; });
  register('pendulum',function(p){ return [PARAM_HANDLES({name:'Нить и начальный угол',gripsOf:[
    {key:'th0',where:p=>[p.L*Math.sin(p.th0*Math.PI/180),-p.L*Math.cos(p.th0*Math.PI/180)],name_:p=>`L = ${p.L} м, θ₀ = ${p.th0}°`,step_:1,
      set(t,wx,wy){ t.set('L',Math.hypot(wx,wy)); t.set('th0',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); }}]})]; });
  register('damped',function(p){ return [PARAM_HANDLES({name:'Отклонение и трение',gripsOf:[
    {key:'x0',where:p=>[p.x0,0],name_:p=>`x₀ = ${p.x0} м`,axis:'x',step_:0.05,set(t,wx){ t.set('x0',wx); },showIf:p=>p.mode!=='forced'},
    {key:'b',where:()=>[0,1.2],axis:'x',k:0.3,name_:p=>`b = ${p.b} кг/с (тяните вбок)`,step_:0.05},
    {key:'w',where:()=>[0,1.7],axis:'x',k:1,name_:p=>`ω силы = ${p.w} рад/с (тяните вбок)`,step_:0.05,showIf:p=>p.mode==='forced'}]})]; });
  register('physpend',function(p){ return [PARAM_HANDLES({name:'Начальный угол и ось',gripsOf:[
    {key:'thR',where:p=>{ const d=p.pivot==='any'?Math.min(p.xo,p.Lr/2):p.Lr/2, a=p.thR*Math.PI/180; return [d*Math.sin(a),-d*Math.cos(a)]; },name_:p=>`θ₀ = ${p.thR}°`+(p.pivot==='any'?`, x = ${p.xo} м`:''),step_:1,
      set(t,wx,wy){ t.set('thR',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); if(t.p.pivot==='any') t.set('xo',Math.hypot(wx,wy)); }}]})]; });
  register('sound',function(p){ return [PARAM_HANDLES({name:'Частота и громкость',gripsOf:[
    {key:'f',where:()=>[1,1.2],axis:'x',logged:1.5,name_:p=>`f = ${p.f} Гц (тяните вбок)`,step_:1},
    {key:'L',where:()=>[1,-1.2],axis:'y',k:20,name_:p=>`L = ${p.L} дБ (вверх-вниз)`,step_:1}]})]; });
  register('pipe',function(p){ return [PARAM_HANDLES({name:'Длина трубы и резонанс',gripsOf:[
    {key:'L',where:()=>[10,0],axis:'x',logged:4,name_:p=>`L = ${p.L} м (тяните вбок)`,step_:0.01},
    {key:'n',where:()=>[5,1.3],axis:'y',k:1,name_:p=>`резонанс n = ${p.n} (вверх-вниз)`,step_:1}]})]; });
  register('atwood',function(p){ return [PARAM_HANDLES({name:'Новый груз',gripsOf:[
    {key:'mnew',where:()=>[0,1.6],axis:'y',logged:1,name_:p=>`масса нового груза ${p.mnew} кг (вверх-вниз)`,step_:1}]})]; });
})();
