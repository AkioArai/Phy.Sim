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
        measurement(p,s,x,y){ if(x<0.4||x>6.1||y<0.3||y>4.5) return null; const φ=Xi(x), pp=Yi(y), v=S.в(p);
          return [`V = ${φ.toFixed(2)} V_кр`,`p = ${pp.toFixed(2)} p_кр = ${(pp*v.pc/1e6).toFixed(2)} МПа`,`на изотерме здесь p = ${π(φ,p.tau).toFixed(2)} p_кр`]; }})]; });

  /* ---------- теплопроводность ---------- */
  register('heat',function(p){ const S=this, Ws=6, g0=1.2, gh=2.8;
    const scaleBar=p=>{ const all_=[p.T0,p.T1,p.T2,p.T0+(p.init==='step'?0:p.dT),p.init==='sin'?Math.max(p.T1,p.T2)+p.dT:-1e9].filter(x=>x>-1e8);
      const lo=Math.min(...all_), xi=Math.max(...all_,lo+1); return {Y:T=>g0+(T-lo)/(xi-lo)*gh,Yi:y=>lo+(y-g0)/gh*(xi-lo)}; };
    return [HANDLES({name:'Температуры концов',
        gripsOf(p){ if(p.init==='spot') return []; const SH_=scaleBar(p);
          return [{id:'T1',x:0,y:SH_.Y(p.T1),name_:p=>`T₁ = ${p.T1} °C`,drag_(t,wx,wy,stt){ t.set('T1',scaleBar(stt.p).Yi(wy)); },keys_:{ArrowUp:['T1',1],ArrowDown:['T1',-1]}},
            {id:'T2',x:Ws,y:SH_.Y(p.T2),name_:p=>`T₂ = ${p.T2} °C`,drag_(t,wx,wy,stt){ t.set('T2',scaleBar(stt.p).Yi(wy)); },keys_:{ArrowUp:['T2',1],ArrowDown:['T2',-1]}}]; }}),
      PROBE({hint:'щёлкните по стержню или графику — температура и поток тепла в этом сечении',
        measurement(p,s,x,y){ if(x<0||x>Ws) return null; const N=S.N, f=x/Ws*(N-1), i=Math.min(N-2,Math.floor(f)), T=s.T[i]+(s.T[i+1]-s.T[i])*(f-i);
          return [`x = ${(x/Ws*p.L*100).toFixed(1)} см`,`T = ${T.toFixed(1)} °C`,`поток q = ${(S.поток(s,p,Math.round(f))/1000).toFixed(2)} кВт/м²`]; }})]; });

  /* ---------- броуновское движение: доля частиц внутри круга ---------- */
  register('diffusion',function(p){ const S=this;
    return [PROBE({hint:'щёлкните на расстоянии r от центра — какая доля частиц ближе r, и что даёт теория',
      measurement(p,s,x,y){ const r=Math.hypot(x,y); let n=0; for(let i=0;i<s.n;i++) if(Math.hypot(s.xy[2*i],s.xy[2*i+1])<r) n++;
        const D=S.D(p)*1e12, theory_=s.t>0?1-Math.exp(-r*r/(4*D*s.t)):1;
        return [`r = ${r.toFixed(2)} мкм`,`ближе r: ${(100*n/s.n).toFixed(1)} % частиц`,`теория 1 − e^(−r²/4Dt): ${(100*theory_).toFixed(1)} %`]; }})]; });

  /* ---------- капилляры ---------- */
  register('capillary',function(p){ const S=this;
    const geomOf=p=>{ const hm=Math.abs(S.h(p,p.r)), W=Math.max(70,(Math.min(400,hm)*1.25+30)*0.9), hanging=Math.max(2.4,Math.min(400,hm)*0.07); return {W,hanging,hm}; };
    return [HANDLES({name:'Радиус трубки',
      gripsOf(p){ const g=geomOf(p), w=g.hanging*0.6, x=g.W*0.12; return [{id:'r',x:x+w,y:Math.max(0,clamp(S.h(p,p.r),-400,400))+4,name_:p=>`r = ${p.r} мм (тяните вбок)`,
        drag_(t,wx,wy,stt){ t.set('r',stt.p.r*Math.pow(2,(wx-stt.wx)/(geomOf(stt.p).W*0.08))); },keys_:{ArrowRight:['r',0.05],ArrowLeft:['r',-0.05]}}]; }})]; });

  /* ---------- растяжение: зонд по диаграмме ---------- */
  register('tensile',function(p){ const S=this;
    return [PROBE({hint:'щёлкните по диаграмме σ(ε) — напряжение и сила при этом удлинении',
      measurement(p,s,x,y){ if(p.mode!=='stretch'||!p.diag) return null; const m=S.м(p), gx=3.2, gy=0.5, gw=5.6, gh=3.8, εm=m.ef*1.08;
        if(x<gx||x>gx+gw||y<gy-0.3||y>gy+gh) return null; const ε=(x-gx)/gw*εm, σ=S.σ(p,Math.min(ε,m.ef));
        return [`ε = ${(ε*100).toFixed(2)} %`,`σ = ${(σ/1e6).toFixed(0)} МПа`,`сила ${(σ*S.S(p)/1000).toFixed(2)} кН`,`удлинение ${(ε*p.L*1000).toFixed(1)} мм`]; }})]; });

  /* ---------- циклы Отто и Дизеля ---------- */
  register('otto',function(p){ const S=this;
    const frame_=p=>{ const {P}=S.точки(p), Vm=P[0][0]*1.08, pm=Math.max(P[2][1],P[1][1])*1.1, gx=0.4, gy=0.4, gw=5.4, gh=4;
      return {P,X:V=>gx+V/Vm*gw,Y:pp=>gy+pp/pm*gh,Vi:x=>(x-gx)/gw*Vm,Pi:y=>(y-gy)/gh*pm,gx,gy,gw,gh}; };
    return [HANDLES({name:'Сжатие и подвод теплоты',
        gripsOf(p){ const R_=frame_(p), h=[{id:'eps',x:R_.X(R_.P[1][0]),y:R_.Y(R_.P[1][1]),name_:p=>`ε = ${p.eps} (тяните вбок)`,drag_(t,wx,wy,stt){ const R0_=frame_(stt.p); t.set('eps',stt.p.V1/1000/Math.max(1e-6,R0_.Vi(wx))); },keys_:{ArrowLeft:['eps',0.5],ArrowRight:['eps',-0.5]}}];
          if(p.cyc==='diesel') h.push({id:'rho',x:R_.X(R_.P[2][0]),y:R_.Y(R_.P[2][1]),name_:p=>`β = ${p.rho} (тяните вбок)`,drag_(t,wx,wy,stt){ const R0_=frame_(stt.p); t.set('rho',R0_.Vi(wx)/R0_.P[1][0]); },keys_:{ArrowRight:['rho',0.1],ArrowLeft:['rho',-0.1]}});
          else h.push({id:'qin',x:R_.X(R_.P[2][0]),y:R_.Y(R_.P[2][1]),name_:p=>`теплота сгорания ${p.qin} Дж (тяните вверх)`,drag_(t,wx,wy,stt){ t.set('qin',stt.p.qin*Math.pow(2,(wy-stt.wy)/1.2)); },keys_:{ArrowUp:['qin',10],ArrowDown:['qin',-10]}});
          return h; }}),
      PROBE({hint:'щёлкните по pV-диаграмме — объём, давление и температура в этой точке',
        measurement(p,s,x,y){ const R_=frame_(p); if(x<R_.gx||x>R_.gx+R_.gw||y<R_.gy||y>R_.gy+R_.gh) return null; const V=R_.Vi(x), P=R_.Pi(y), ν=S.точки(p).ν;
          return [`V = ${(V*1000).toFixed(3)} л`,`p = ${(P/1000).toFixed(0)} кПа`,`T = ${(P*V/(ν*8.314462618)).toFixed(0)} К`]; }})]; });
  /* ===================== МЕХАНИКА ===================== */
  const deg=r=>r*180/Math.PI;
  register('circular',function(p){ return [PARAM_HANDLES({name:'Радиус и скорость',gripsOf:[
    {key:'R',где:p=>[p.R,0],name_:p=>`R = ${p.R} м`,set(t,wx,wy){ t.set('R',Math.hypot(wx,wy)); },step_:0.1},
    {key:'v',где:p=>[0,p.R],ось:'x',k:0.5,name_:p=>`v = ${p.v} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode!=='acc'},
    {key:'v0',где:p=>[0,p.R],ось:'x',k:0.5,name_:p=>`v₀ = ${p.v0} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='acc'},
    {key:'at',где:p=>[-p.R,0],ось:'y',k:0.5,name_:p=>`aτ = ${p.at} м/с² (вверх-вниз)`,step_:0.1,showIf:p=>p.mode==='acc'}]})]; });
  register('river',function(p){ return [PARAM_HANDLES({name:'Река и лодка',gripsOf:[
    {key:'d',где:p=>[0,p.d],name_:p=>`d = ${p.d} м`,set(t,wx,wy){ t.set('d',wy); },ось:'y',step_:1},
    {key:'u',где:p=>[-p.d*0.3,p.d/2],ось:'x',k:0.05,name_:p=>`u = ${p.u} м/с (тяните вбок)`,step_:0.1},
    {key:'ang',где:p=>[Math.cos(p.ang*Math.PI/180)*p.vb*p.d*0.04,Math.sin(p.ang*Math.PI/180)*p.vb*p.d*0.04],name_:p=>`нос под ${p.ang}°, v = ${p.vb} м/с`,
      set(t,wx,wy){ t.set('ang',(deg(Math.atan2(wy,wx))+360)%360); t.set('vb',Math.hypot(wx,wy)/(t.p.d*0.04)); },step_:1}]})]; });
  register('incline',function(p){ const S=this; return [PARAM_HANDLES({name:'Угол и длина плоскости',gripsOf:[
    {key:'th',где:(p,s)=>{ const G=S.geom(s||S.init(p),p); return [0,G.H]; },name_:p=>`θ = ${p.th}°`,ось:'y',step_:1,
      set(t,wx,wy){ if(t.p.baseFix) t.set('th',deg(Math.atan2(Math.max(0,wy),t.p.b))); else t.set('th',deg(Math.asin(clamp(wy/t.p.L,0,0.996)))); }},
    {key:'L',где:(p,s)=>{ const G=S.geom(s||S.init(p),p); return [G.X,0]; },name_:p=>p.baseFix?`b = ${p.b} м`:`L = ${p.L} м`,ось:'x',step_:0.5,
      set(t,wx){ if(t.p.baseFix) t.set('b',wx); else t.set('L',wx/Math.cos(t.p.th*Math.PI/180)); }}]})]; });
  register('lift',function(p){ return [PARAM_HANDLES({name:'Разгон и путь',gripsOf:[
    {key:'a',где:()=>[5.4,4],ось:'y',k:0.5,name_:p=>`a = ${p.a} м/с² (вверх-вниз)`,step_:0.1},
    {key:'H',где:()=>[7,8.6],ось:'y',logged:1.5,name_:p=>`путь ${p.H} м (вверх-вниз)`,step_:1}]})]; });
  register('newton2',function(p){ return [PARAM_HANDLES({name:'Тела и сила',gripsOf:[1,2,3].map(i=>({key:'x'+i,где:p=>[p['x'+i],0.15],name_:p=>`x${'₁₂₃'[i-1]} = ${p['x'+i]} м`,ось:'x',step_:0.1,
      set(t,wx){ t.set('x'+i,wx); },showIf:p=>i<=p.n})).concat([
    {key:'F',где:p=>[p['x'+(p.applyTo||1)]+1.2,1.2],ось:'x',k:2,name_:p=>`F = ${p.F} Н (тяните вбок)`,step_:1,showIf:p=>p.Flaw!=='ramp'},
    {key:'Fa',где:p=>[p['x'+(p.applyTo||1)]+1.2,1.2],ось:'x',k:1,name_:p=>`α = ${p.Fa} Н/с (тяните вбок)`,step_:0.1,showIf:p=>p.Flaw==='ramp'}])})]; });
  register('conical',function(p){ return [PARAM_HANDLES({name:'Нить',gripsOf:[
    {key:'th',где:p=>[p.L*Math.sin(p.th*Math.PI/180),-p.L*Math.cos(p.th*Math.PI/180)],name_:p=>`L = ${p.L} м, угол ${p.th}°`,step_:1,
      set(t,wx,wy){ t.set('L',Math.hypot(wx,wy)); t.set('th',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); }}]})]; });
  register('orbit',function(p){ const S=this; return [PARAM_HANDLES({name:'Старт спутника',gripsOf:[
    {key:'r0',где:p=>[p.r0,0],name_:p=>`r₀ = ${p.r0}·10⁶ м`,ось:'x',step_:1,set(t,wx,wy){ t.set('r0',Math.hypot(wx,wy)); }},
    {key:'v0',где:p=>[p.r0,p.r0*0.25],ось:'y',k:0.02,name_:p=>`v₀ = ${p.v0} км/с (вверх-вниз)`,step_:0.1}]}),
    PROBE({hint:'щёлкните в любую точку — поле тяготения, круговая и вторая космическая скорости на этом расстоянии',
      measurement(p,s,x,y){ const r=Math.hypot(x,y)*1e6, mu=S.si(p).mu; if(r<p.Rc*1e6) return ['внутри планеты'];
        return [`r = ${(r/1e6).toFixed(2)}·10⁶ м`,`g = ${(mu/(r*r)).toPrecision(3)} м/с²`,`v₁ = ${(Math.sqrt(mu/r)/1000).toFixed(2)} км/с`,`v₂ = ${(Math.sqrt(2*mu/r)/1000).toFixed(2)} км/с`]; }})]; });
  register('energy',function(p){ const S=this; return [PARAM_HANDLES({name:'Высота, сжатие, горка',gripsOf:[
    {key:'h0',где:p=>[0,p.h0],name_:p=>`h₀ = ${p.h0} м`,ось:'y',step_:0.1,set(t,wx,wy){ t.set('h0',wy); },showIf:p=>p.mode==='hill'},
    {key:'x0',где:p=>[p.x0,0.3],name_:p=>`x₀ = ${p.x0} м`,ось:'x',step_:0.05,set(t,wx){ t.set('x0',wx); },showIf:p=>p.mode==='spring'},
    {key:'v0f',где:()=>[0,0.6],ось:'x',k:1,name_:p=>`v₀ = ${p.v0f} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='fric'},
    {key:'hs',где:p=>[0,p.hs],name_:p=>`h = ${p.hs} м`,ось:'y',step_:0.1,set(t,wx,wy){ t.set('hs',wy); },showIf:p=>p.mode==='slope'},
    {key:'alS',где:p=>[p.hs/Math.tan(p.alS*Math.PI/180),0],name_:p=>`α = ${p.alS}°`,ось:'x',step_:1,set(t,wx){ t.set('alS',deg(Math.atan2(t.p.hs,Math.max(0.01,wx)))); },showIf:p=>p.mode==='slope'}]})]; });
  register('econs',function(p){ return [PARAM_HANDLES({name:'Начальные условия',gripsOf:[
    {key:'x0',где:p=>[p.x0,0.5],name_:p=>`x₀ = ${p.x0} м`,ось:'x',step_:0.1,set(t,wx){ t.set('x0',wx); },showIf:p=>p.exp==='spring'},
    {key:'u1',где:()=>[-4,1.2],ось:'x',k:1,name_:p=>`u₁ = ${p.u1} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.exp==='collide'},
    {key:'u2',где:()=>[4,1.2],ось:'x',k:1,name_:p=>`u₂ = ${p.u2} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.exp==='collide'},
    {key:'r0',где:p=>[p.r0,0],name_:p=>`r₀ = ${p.r0}·10⁶ м`,ось:'x',step_:1,set(t,wx,wy){ t.set('r0',Math.hypot(wx,wy)); },showIf:p=>p.exp==='orbit'}]})]; });
  register('cmass',function(p){ const S=this; return [PARAM_HANDLES({name:'Лодка, выстрел, маятник',gripsOf:[
    {key:'Lb',где:p=>[p.Lb,p.Lb*0.12],name_:p=>`L = ${p.Lb} м`,ось:'x',step_:0.1,set(t,wx){ t.set('Lb',wx); },showIf:p=>p.mode==='boat'},
    {key:'mh',где:p=>[0,p.Lb*0.5],ось:'y',logged:1,name_:p=>`m = ${p.mh} кг (вверх-вниз)`,step_:1,showIf:p=>p.mode==='boat'},
    {key:'th',где:p=>{ const k=0.6; return [p.v0*k*Math.cos(p.th*Math.PI/180),p.v0*k*Math.sin(p.th*Math.PI/180)]; },name_:p=>`v₀ = ${p.v0} м/с, θ = ${p.th}°`,step_:1,
      set(t,wx,wy){ t.set('th',deg(Math.atan2(Math.max(0,wy),Math.max(1e-6,wx)))); t.set('v0',Math.hypot(wx,wy)/0.6); },showIf:p=>p.mode==='shell'},
    {key:'vb',где:()=>[-1,0],ось:'x',logged:1,name_:p=>`v пули = ${p.vb} м/с (тяните вбок)`,step_:1,showIf:p=>p.mode==='pend'}]})]; });
  register('impact',function(p){ return [PARAM_HANDLES({name:'Скорость и упругость',gripsOf:[
    {key:'v0',где:()=>[0,1.4],ось:'y',logged:1,name_:p=>`v₀ = ${p.v0} м/с (вверх-вниз)`,step_:0.1},
    {key:'e',где:()=>[1.4,1.4],ось:'x',k:0.2,name_:p=>`e = ${p.e} (тяните вбок)`,step_:0.01}]})]; });
  register('momentum',function(p){ return [PARAM_HANDLES({name:'Удар и выстрел',gripsOf:[
    {key:'b',где:p=>[0,p.b],name_:p=>`b = ${p.b} м`,ось:'y',step_:0.01,set(t,wx,wy){ t.set('b',wy); },showIf:p=>p.mode==='hit'},
    {key:'v1',где:()=>[-4,-2.5],ось:'x',k:0.5,name_:p=>`v₁ = ${p.v1} м/с (тяните вбок)`,step_:0.1,showIf:p=>p.mode==='hit'},
    {key:'vs',где:()=>[2,1],ось:'x',logged:1.5,name_:p=>`скорость снаряда ${p.vs} м/с (тяните вбок)`,step_:1,showIf:p=>p.mode==='recoil'}]})]; });
  register('rocket',function(p){ return [PARAM_HANDLES({name:'Топливо и истечение',gripsOf:[
    {key:'mf',где:()=>[0,0.2],ось:'y',logged:1,name_:p=>`топливо ${p.mf} кг (вверх-вниз)`,step_:100},
    {key:'u',где:()=>[0.8,0.2],ось:'x',logged:1.5,name_:p=>`u = ${p.u} м/с (тяните вбок)`,step_:50}]})]; });
  register('rotor',function(p){ return [PARAM_HANDLES({name:'Блок и грузы',gripsOf:[
    {key:'R',где:p=>[p.R,0],name_:p=>`R = ${p.R} м`,ось:'x',step_:0.01,set(t,wx,wy){ t.set('R',Math.hypot(wx,wy)); }},
    {key:'m1',где:p=>[p.R,-p.h-3*p.R],ось:'y',logged:-0.6,name_:p=>`m₁ = ${p.m1} кг (вверх-вниз)`,step_:0.1,showIf:p=>p.mode!=='maxwell'},
    {key:'m2',где:p=>[-p.R,-p.h-3*p.R],ось:'y',logged:-0.6,name_:p=>`m₂ = ${p.m2} кг (вверх-вниз)`,step_:0.1,showIf:p=>p.mode==='atwood'},
    {key:'m0',где:()=>[0,0],ось:'y',logged:0.6,name_:p=>`m₀ = ${p.m0} кг (вверх-вниз)`,step_:0.1}]})]; });
  register('spin',function(p){ return [PARAM_HANDLES({name:'Радиусы',gripsOf:[
    {key:'ra',где:p=>[p.ra,0],name_:p=>`начальный r = ${p.ra} м`,ось:'x',step_:0.1,set(t,wx,wy){ t.set('ra',Math.hypot(wx,wy)); },showIf:p=>p.mode==='platform'},
    {key:'rb',где:p=>[-p.rb,0],name_:p=>`конечный r = ${p.rb} м`,ось:'x',step_:0.1,set(t,wx,wy){ t.set('rb',Math.hypot(wx,wy)); },showIf:p=>p.mode==='platform'},
    {key:'Rd',где:p=>[0,p.Rd],name_:p=>`R = ${p.Rd} м`,ось:'y',step_:0.1,set(t,wx,wy){ t.set('Rd',Math.hypot(wx,wy)); },showIf:p=>p.mode==='platform'},
    {key:'r0',где:p=>[p.r0,0],name_:p=>`r₀ = ${p.r0} м`,ось:'x',step_:0.01,set(t,wx,wy){ t.set('r0',Math.hypot(wx,wy)); },showIf:p=>p.mode==='puck'},
    {key:'r1',где:p=>[-p.r1,0],name_:p=>`r₁ = ${p.r1} м`,ось:'x',step_:0.01,set(t,wx,wy){ t.set('r1',Math.hypot(wx,wy)); },showIf:p=>p.mode==='puck'}]})]; });
  register('statics',function(p){ return [PARAM_HANDLES({name:'Опора и грузы',gripsOf:[
    {key:'piv',где:p=>[p.piv,-0.62],name_:p=>`опора в ${p.piv} м`,ось:'x',step_:0.05,set(t,wx){ t.set('piv',wx); },showIf:p=>p.sys==='lever'},
    {key:'m1',где:()=>[0,0.6],ось:'y',logged:0.8,name_:p=>`m₁ = ${p.m1} кг (вверх-вниз)`,step_:0.5,showIf:p=>p.sys==='lever'},
    {key:'m2',где:p=>[p.L,0.6],ось:'y',logged:0.8,name_:p=>`m₂ = ${p.m2} кг (вверх-вниз)`,step_:0.5,showIf:p=>p.sys==='lever'},
    {key:'lpos',где:p=>[p.lpos,0.5],name_:p=>`груз в ${p.lpos} м`,ось:'x',step_:0.05,set(t,wx){ t.set('lpos',wx); },showIf:p=>p.sys==='beam'},
    {key:'ang',где:p=>[p.Ll*Math.cos(p.ang*Math.PI/180),p.Ll*Math.sin(p.ang*Math.PI/180)],name_:p=>`θ = ${p.ang}°`,step_:1,set(t,wx,wy){ t.set('ang',deg(Math.atan2(wy,Math.abs(wx)))); },showIf:p=>p.sys==='ladder'},
    {key:'braceA',где:()=>[1,-1],ось:'y',k:-15,name_:p=>`растяжка под ${p.braceA}° (вверх-вниз)`,step_:1,showIf:p=>p.sys==='bracket'}]})]; });
  register('stability',function(p){ return [PARAM_HANDLES({name:'Наклон плоскости',gripsOf:[
    {key:'ang',где:p=>[2.6*Math.cos(p.ang*Math.PI/180),-2.6*Math.sin(p.ang*Math.PI/180)],name_:p=>`наклон ${p.ang}°`,step_:1,set(t,wx,wy){ t.set('ang',deg(Math.atan2(-wy,Math.max(1e-6,wx)))); }}]})]; });
  register('rolling',function(p){ return [PARAM_HANDLES({name:'Склон',gripsOf:[
    {key:'ang',где:p=>[p.L*Math.cos(p.ang*Math.PI/180),-p.L*Math.sin(p.ang*Math.PI/180)],name_:p=>`α = ${p.ang}°, длина ${p.L} м`,step_:1,
      set(t,wx,wy){ t.set('ang',deg(Math.atan2(-wy,Math.max(1e-6,wx)))); t.set('L',Math.hypot(wx,wy)); }}]})]; });
  register('spring',function(p){ return [PARAM_HANDLES({name:'Отклонение и жёсткость',gripsOf:[
    {key:'A',где:p=>[p.A,0.5],name_:p=>`x₀ = ${p.A} м`,ось:'x',step_:0.1,set(t,wx){ t.set('A',Math.abs(wx)); },showIf:p=>!p.vert},
    {key:'k',где:p=>[-2,1.3],ось:'x',logged:1,name_:p=>`k = ${p.k} Н/м (тяните вбок)`,step_:1,showIf:p=>!p.vert},
    {key:'m',где:p=>[p.A,1.3],ось:'y',logged:0.8,name_:p=>`m = ${p.m} кг (вверх-вниз)`,step_:0.1,showIf:p=>!p.vert}]})]; });
  register('pendulum',function(p){ return [PARAM_HANDLES({name:'Нить и начальный угол',gripsOf:[
    {key:'th0',где:p=>[p.L*Math.sin(p.th0*Math.PI/180),-p.L*Math.cos(p.th0*Math.PI/180)],name_:p=>`L = ${p.L} м, θ₀ = ${p.th0}°`,step_:1,
      set(t,wx,wy){ t.set('L',Math.hypot(wx,wy)); t.set('th0',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); }}]})]; });
  register('damped',function(p){ return [PARAM_HANDLES({name:'Отклонение и трение',gripsOf:[
    {key:'x0',где:p=>[p.x0,0],name_:p=>`x₀ = ${p.x0} м`,ось:'x',step_:0.05,set(t,wx){ t.set('x0',wx); },showIf:p=>p.mode!=='forced'},
    {key:'b',где:()=>[0,1.2],ось:'x',k:0.3,name_:p=>`b = ${p.b} кг/с (тяните вбок)`,step_:0.05},
    {key:'w',где:()=>[0,1.7],ось:'x',k:1,name_:p=>`ω силы = ${p.w} рад/с (тяните вбок)`,step_:0.05,showIf:p=>p.mode==='forced'}]})]; });
  register('physpend',function(p){ return [PARAM_HANDLES({name:'Начальный угол и ось',gripsOf:[
    {key:'thR',где:p=>{ const d=p.pivot==='any'?Math.min(p.xo,p.Lr/2):p.Lr/2, a=p.thR*Math.PI/180; return [d*Math.sin(a),-d*Math.cos(a)]; },name_:p=>`θ₀ = ${p.thR}°`+(p.pivot==='any'?`, x = ${p.xo} м`:''),step_:1,
      set(t,wx,wy){ t.set('thR',deg(Math.atan2(Math.abs(wx),Math.max(1e-6,-wy)))); if(t.p.pivot==='any') t.set('xo',Math.hypot(wx,wy)); }}]})]; });
  register('sound',function(p){ return [PARAM_HANDLES({name:'Частота и громкость',gripsOf:[
    {key:'f',где:()=>[1,1.2],ось:'x',logged:1.5,name_:p=>`f = ${p.f} Гц (тяните вбок)`,step_:1},
    {key:'L',где:()=>[1,-1.2],ось:'y',k:20,name_:p=>`L = ${p.L} дБ (вверх-вниз)`,step_:1}]})]; });
  register('pipe',function(p){ return [PARAM_HANDLES({name:'Длина трубы и резонанс',gripsOf:[
    {key:'L',где:()=>[10,0],ось:'x',logged:4,name_:p=>`L = ${p.L} м (тяните вбок)`,step_:0.01},
    {key:'n',где:()=>[5,1.3],ось:'y',k:1,name_:p=>`резонанс n = ${p.n} (вверх-вниз)`,step_:1}]})]; });
  register('atwood',function(p){ return [PARAM_HANDLES({name:'Новый груз',gripsOf:[
    {key:'mnew',где:()=>[0,1.6],ось:'y',logged:1,name_:p=>`масса нового груза ${p.mnew} кг (вверх-вниз)`,step_:1}]})]; });
})();
