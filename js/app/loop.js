'use strict';
/* ================================= ЦИКЛ ================================= */
let acc=0,last=performance.now(),frames=0,fpsT=last;
let frameAcc=0;
function loop(now){
  const raw=(now-last)/1000; last=now;
  /* Ограничение частоты кадров. Физика идёт своим фиксированным шагом,
     поэтому реже рисуем — но считаем ровно так же точно. */
  const cap=+(S.settings.fps||0);
  if(cap>0){
    frameAcc+=raw;
    if(frameAcc<1/cap-1e-4){ requestAnimationFrame(loop); return; }
    frameAcc=0;
  }
  const a=A();
  const idle=S.settings.bgPause&&(document.hidden||$('#simpane').classList.contains('hidden'));
  /* Нажали «пуск», стоя на перемотке: продолжаем с этого момента. Раньше
     расчёт так и стоял, пока не сбросишь сцену целиком. */
  if(a&&S.playing&&S.scrub!==null&&S.scrub!==undefined&&typeof resumeFromScrub==='function') resumeFromScrub(a);
  const scrubbing=S.scrub!==null&&S.scrub!==undefined;   // на перемотке расчёт стоит
  if(a&&S.playing&&!idle&&!scrubbing){
    acc+=Math.min(raw,0.05)*S.speed;                       // ускорение/замедление времени
    const budget=Math.ceil(1200*Math.max(1,S.speed));      // шагов за кадр
    let g=0;
    while(acc>=DT&&g++<budget&&S.playing){
      a.def.step(a.state,DT,a.params); acc-=DT;
      if(++a.tick%(+S.settings.graphEvery||6)===0) record(a);
      if(a.state.__stop){
        const ty=a.state.event&&a.state.event.type;
        a.state.done=a.state.done||{};
        if(a.state.done[ty]){ a.state.__stop=null; a.state.event=null; continue; }  // уже показывали
        a.state.done[ty]=true; record(a);
        if(S.loop){ restart(a); S.playing=true; setPlayIcon(); break; }   // зацикливание
        stopEvent(a); break;
      }
    }
  }
  if(a&&!idle){ drawAll(); drawGraphs(); updateCompare(); updateTimeline(); }
  frames++;
  if(now-fpsT>800){ const frameCount=Math.round(frames/((now-fpsT)/1000)), s=frameCount+' fps';
    if(a&&!idle&&typeof economyProbe==='function') economyProbe(frameCount);
    $('#fps').textContent=s;
    const m2=$('#mb-fps'); if(m2) m2.textContent=s;   // тот же счётчик на телефоне
    frames=0; fpsT=now; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function updatePVBox(a){
  const box=$('#pvbox');
  const isCarnot=a.def===SIMS.carnot;
  if(a.def!==SIMS.thermo && !isCarnot){ box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  $('#pvbox').querySelector('.pvhead b').textContent = isCarnot?'Цикл Карно':'PV-диаграмма';
  const T=a.def, p=a.params, s=a.state;
  const fmax=isCarnot?4:1, fstep=isCarnot?0.05:0.02;
  // диапазоны
  let Pmin=1e18,Pmax=-1e18,Vmin=1e18,Vmax=-1e18;
  for(let u=0;u<=fmax;u+=fstep){ const st=T.stateAt(p,u); Pmin=Math.min(Pmin,st.P);Pmax=Math.max(Pmax,st.P);Vmin=Math.min(Vmin,st.V);Vmax=Math.max(Vmax,st.V); }
  if(!isCarnot && Vmax-Vmin<0.5){ Vmin-=2; Vmax+=2; }
  const pd=(Pmax-Pmin)*0.12||Pmax*0.1; Pmin=Math.max(0,Pmin-pd); Pmax+=pd;
  const vd=(Vmax-Vmin)*0.1||1; Vmin=Math.max(0,Vmin-vd); Vmax+=vd;
  const W=300,H=210,mL=12,mB=20;
  const X=V=>clamp(mL+((V-Vmin)/(Vmax-Vmin))*(W-mL-6), mL, W-4);
  const Y=P=>clamp((H-mB)-((P-Pmin)/(Pmax-Pmin))*(H-mB-6), 6, H-mB);
  const CY=y=>Math.max(6,Math.min(H-mB,y)).toFixed(1);   // зажим по вертикали
  const CX=x=>Math.max(mL,Math.min(W-4,x)).toFixed(1);   // зажим по горизонтали
  const cur=isCarnot?s.f:s.u;
  const st=T.stateAt(p,cur);
  // путь кривой (для Карно — вся замкнутая петля)
  let path=''; for(let u=0;u<=fmax+1e-9;u+=fstep){ const q=T.stateAt(p,u); path+=(u===0?'M':'L')+CX(X(q.V))+' '+CY(Y(q.P))+' '; }
  if(isCarnot) path+='Z';
  // площадь
  let area='';
  if(isCarnot && p.showArea){
    area='M'; for(let u=0;u<=fmax+1e-9;u+=fstep){ const q=T.stateAt(p,u); area+=X(q.V).toFixed(1)+' '+Y(q.P).toFixed(1)+' L'; }
    area=area.slice(0,-1)+'Z';
  } else if(!isCarnot && (p.proc!=='isochor'||T.circuit&&T.circuit(p)) && p.showWork!==false){
    const base=(H-mB);                       // основание — ось V, а не Y(0)
    area='M'+X(p.V0).toFixed(1)+' '+base+' ';
    for(let u=0;u<=s.u+1e-9;u+=0.02){ const q=T.stateAt(p,u); area+='L'+X(q.V).toFixed(1)+' '+CY(Y(q.P))+' '; }
    area+='L'+X(st.V).toFixed(1)+' '+base+' Z';
  }
  let nm, rows;
  if(isCarnot){
    const pf=T.perf(p);
    nm='цикл Карно (2 изотермы + 2 адиабаты)';
    rows=`<div class="pvrow"><span>T₁ / T₂</span><span>${p.T1}/${p.T2} K</span></div>`+
         `<div class="pvrow"><span>Q₁ нагрев.</span><span>${pf.Q1.toFixed(0)} Дж</span></div>`+
         `<div class="pvrow"><span>Q₂ холод.</span><span>${pf.Q2.toFixed(0)} Дж</span></div>`+
         `<div class="pvrow"><span>работа/цикл</span><span>${pf.W.toFixed(0)} Дж</span></div>`+
         `<div class="pvrow"><span>КПД 1−T₂/T₁</span><span>${(pf.eff*100).toFixed(1)}%</span></div>`;
  } else {
    /* ΔU — с той же теплоёмкостью Cv = R/(γ−1), что и в показаниях сцены.
       До 9.4 здесь стояло 3/2·R, и при γ ≠ 5/3 панель расходилась с окном
       величин: у адиабаты Q выходило не нулём. */
    const circuit=T.circuit&&T.circuit(p), W_=T.workTo(p,s.u), dU=(p.proc==='iso'&&!circuit)?0:p.n*T.Cv(p)*(st.T-p.T0), Q=dU+W_;
    const IM={iso:'изотерма PV=const',isobar:'изобара P=const',isochor:'изохора V=const',adiab:'адиабата PVᵞ=const',
        line:'прямая на pV-диаграмме',poly:'политропа PVⁿ=const'};
    nm=circuit?`${IM[p.proc].split(' ')[0]} → ${IM[p.proc2].split(' ')[0]}`:IM[p.proc];
    rows=`<div class="pvrow"><span>V</span><span>${st.V.toFixed(1)} л</span></div>`+
         `<div class="pvrow"><span>P</span><span>${(st.P/1000).toFixed(0)} кПа</span></div>`+
         `<div class="pvrow"><span>T</span><span>${st.T.toFixed(0)} K</span></div>`+
         `<div class="pvrow"><span>работа W</span><span>${W_.toFixed(0)} Дж</span></div>`+
         `<div class="pvrow"><span>ΔU</span><span>${dU.toFixed(0)} Дж</span></div>`+
         `<div class="pvrow"><span>Q = ΔU+W</span><span>${Q.toFixed(0)} Дж</span></div>`;
  }
  // деления и подписи осей
  const nT=4; let ticks='';
  for(let i=0;i<=nT;i++){
    const Vv=Vmin+(Vmax-Vmin)*i/nT, Pv=Pmin+(Pmax-Pmin)*i/nT;
    const xx=X(Vv), yy=Y(Pv);
    // ось V (снизу)
    ticks+=`<line x1="${xx.toFixed(1)}" y1="${H-mB}" x2="${xx.toFixed(1)}" y2="${H-mB+3}" stroke="var(--ink-3)" stroke-width="1"/>`+
           `<text x="${xx.toFixed(1)}" y="${H-3}" font-size="10" fill="var(--ink-3)" text-anchor="middle">${Vv.toFixed(0)}</text>`;
    // ось P (слева)
    if(i>0) ticks+=`<line x1="${mL-3}" y1="${yy.toFixed(1)}" x2="${mL}" y2="${yy.toFixed(1)}" stroke="var(--ink-3)" stroke-width="1"/>`+
           `<text x="${mL+2}" y="${(yy-2).toFixed(1)}" font-size="10" fill="var(--ink-3)">${(Pv/1000).toFixed(0)}</text>`;
  }
  $('#pvbody').innerHTML=
    `<svg viewBox="0 0 ${W} ${H}">`+
    `<defs><clipPath id="pvclip"><rect x="${mL}" y="6" width="${W-mL-4}" height="${H-mB-6}"/></clipPath></defs>`+
    `<line x1="${mL}" y1="6" x2="${mL}" y2="${H-mB}" stroke="var(--ink-3)" stroke-width="1"/>`+
    `<line x1="${mL}" y1="${H-mB}" x2="${W-4}" y2="${H-mB}" stroke="var(--ink-3)" stroke-width="1"/>`+
    ticks+
    `<text x="${mL+3}" y="12" font-size="11" fill="var(--ink-2)">P, кПа</text>`+
    `<text x="${W-30}" y="${H-4}" font-size="11" fill="var(--ink-2)">V, л</text>`+
    `<g clip-path="url(#pvclip)">`+
    (area?`<path d="${area}" fill="var(--accent)" opacity="0.16"/>`:'')+
    `<path d="${path}" fill="none" stroke="var(--second)" stroke-width="2"/>`+
    `<circle cx="${CX(X(st.V))}" cy="${CY(Y(st.P))}" r="4.5" fill="var(--measure)"/>`+
    `</g>`+
    (isCarnot?(()=>{
      const pt=T.points(p);
      const verts=[['A',pt.VA*1000,pt.PA],['B',pt.VB*1000,pt.PB],['C',pt.VC*1000,pt.PC],['D',pt.VD*1000,pt.PD]];
      return verts.map(([lab,Vv,Pv])=>{
        const xx=X(Vv).toFixed(1), yy=Y(Pv).toFixed(1);
        return `<circle cx="${xx}" cy="${yy}" r="3.4" fill="var(--ink)"/>`+
               `<text x="${(+xx+4).toFixed(1)}" y="${(+yy-3).toFixed(1)}" font-size="12" font-weight="600" fill="var(--ink)">${lab}</text>`;
      }).join('');
    })():'')+
    `</svg>`+
    `<div class="pvrow"><span>${nm}</span><span></span></div>`+rows;
}
function updateHistoBox(a){
  const box=$('#histobox');
  if(a.def!==SIMS.gas || a.params.histo===false){ box.classList.add('hidden'); return; }
  const p=a.params, s=a.state;
  const M=a.def.measure(s,p), vr=M.vrms||1, bins=16, cnt=new Array(bins).fill(0), vmax=vr*2.6||1;
  for(const m of s.mol){ const sp=Math.hypot(m.vx,m.vy); const bi=Math.min(bins-1,Math.floor(sp/vmax*bins)); cnt[bi]++; }
  const maxC=Math.max(...cnt,1);
  /* Поверх измеренных столбиков — теоретическая кривая Максвелла. В двух
     измерениях p(v) ∝ v·exp(−v²/v²ср.кв), максимум при v = v_ср.кв/√2. Без неё
     панель показывала гистограмму, но сверить её было не с чем: «похоже на
     Максвелла» — не проверка. Обе кривые нормированы на свой максимум, поэтому
     сравнивается форма, а не абсолютная высота. */
  const W=bins*16, H=96;
  const pdf=u=>u*Math.exp(-u*u), pk=pdf(1/Math.SQRT2);
  let curve='';
  for(let i=0;i<=64;i++){
    const u=vmax*i/64/vr, x=W*i/64, y=H-pdf(u)/pk*H*0.92;
    curve+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);
  }
  $('#histo-body').innerHTML=`<div class="hwrap">`+
    `<div class="hbars">`+
    cnt.map(c=>`<div class="hb" style="height:${(c/maxC*100).toFixed(0)}%"></div>`).join('')+`</div>`+
    `<svg class="hcurve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`+
    `<path d="${curve}" fill="none" stroke="var(--danger)" stroke-width="2"/></svg></div>`+
    `<div class="hx">столбики — измерено, кривая — Максвелл</div>`;
  box.classList.remove('hidden');
}
function updateEnergyBox(a){
  const box=$('#energybox');
  /* Панель прячется тремя путями: общей настройкой, флажком «Диаграмма
     энергии» у самой симуляции (6.3.0: раньше он ни на что не влиял) и
     крестиком в заголовке панели — он и снимает этот флажок. */
  const flag=a.def.params.some(q=>q.key==='bars');
  if(!a.def.energies || S.settings.energy===false || (flag&&a.params.bars===false)){ box.classList.add('hidden'); return; }
  const E=a.def.energies(a.state,a.params), p=a.params;
  const bars=[['E_кин',E.Ek,'var(--accent)']];
  // вторую полоску подбираем по тому, какая форма энергии активна
  if(E.Eel>1e-9 || p.mode==='spring' || p.exp==='spring' || p.kind==='spring')
    bars.push(['E_упр',E.Eel,'var(--second)']);
  else if(E.Eth>1e-9 || p.mode==='fric' || p.exp==='collide')
    bars.push(['тепло',E.Eth,'var(--danger)']);
  else if(Math.abs(E.Ep)>1e-9 || p.mode==='hill' || p.exp==='orbit' || p.kind==='pend' || p.kind==='phys')
    bars.push(['E_пот',E.Ep,'var(--second)']);
  const tot=Math.max(E.tot, a.state.E0||E.tot, 1e-6);
  $('#energy-body').innerHTML=`<div class="tot">полная<br>${E.tot.toFixed(0)} Дж</div>`+
    bars.map(([lab,val,col])=>`<div class="ebar">
      <div class="val">${val.toFixed(0)}</div>
      <div class="track"><div class="fill" style="height:${(Math.abs(val)/tot*100).toFixed(1)}%;background:${col}"></div></div>
      <div class="lab">${lab}</div></div>`).join('');
  box.classList.remove('hidden');
}
function record(a){
  /* Записывать нечего: у таких симуляций ни одно показание не меняется со
     временем, и лента снимков только ела бы память. */
  if(a.def.timeless) return;
  if(typeof layersRecord==='function') layersRecord(a);
  /* у самодельной модели точки графиков считает её поток и
     присылает пачками — здесь их не дублируем */
  if(a.def.graphs&&!a.def.outerPoints){
    a.hist.push({t:a.state.t, v:a.def.graphs.map(g=>g.get(a.state,a.params))});
    /* Переполнение истории раньше выбрасывало САМЫЕ СТАРЫЕ точки: на длинном
       прогоне начало кривой пропадало, а сама кривая уползала вправо, потому
       что ось по-прежнему начиналась от нуля. Теперь вместо выбрасывания мы
       ПРОРЕЖИВАЕМ старшую половину — весь прогон остаётся на экране, просто в
       старой части шаг по времени вдвое крупнее (так делают самописцы). */
    if(a.hist.length>4000){
      const half=a.hist.length>>1, kept=[];
      for(let i=0;i<half;i+=2) kept.push(a.hist[i]);
      a.hist=kept.concat(a.hist.slice(half));
    }
  }
  /* Лента состояний для шкалы времени: храним снимки самого state, чтобы
     можно было отмотать расчёт назад и рассмотреть момент. Снимки берём
     реже, чем точки графиков, — иначе память растёт слишком быстро. */
  if(prefGet('timeline')!==false){
    a.tape=a.tape||[];
    const last=a.tape[a.tape.length-1];
    if(!last || a.state.t-last.t>=0.02){
      try{ a.tape.push({t:a.state.t, s:JSON.stringify(a.state)}); }catch(_){}
      if(a.tape.length>900) a.tape.shift();
    }
  }
}
function stopEvent(a){
  const msg=a.state.__stop; a.state.__stop=null; acc=0;
  // по настройке событие может лишь помечаться плашкой, не останавливая время
  if(prefGet('eventPause')!==false){ S.playing=false; setPlayIcon(); }
  const f=$('#eventflag'); f.textContent=msg; f.classList.remove('hidden');
  toast(msg,true);
}

