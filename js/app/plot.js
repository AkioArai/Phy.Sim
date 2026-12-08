'use strict';
/* ============================== ЗАСТАВКА ==============================
   Разметка заставки лежит в index.html и показывается с первого кадра —
   это же и есть индикатор загрузки. Здесь только финал: к моменту, когда
   выполняется эта строка, приложение уже собрано, поэтому досматриваем
   падение точки и раздвигаем «занавес».

   Тап или клавиша пропускают анимацию: смотреть её каждый раз незачем,
   а совсем отключить можно в настройках оформления. */
(function playIntro(){
  const sp=$('#splash'); if(!sp) return;
  const kill=()=>sp.remove();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(prefGet('intro')===false || reduce){ kill(); return; }
  const FALL=1500;      // знак дорисован: орбита, ось, виток частицы, имя
  const PART=440;       // мягкое затухание с лёгким приближением
  let done=false, timer=0;
  const open=()=>{
    if(done) return; done=true; clearTimeout(timer);
    sp.classList.add('go');
    setTimeout(kill,PART);
  };
  /* Движение запускаем не сразу, а когда раскладка устоялась. На телефоне
     браузер размечает страницу сначала под широкую область и только потом
     применяет <meta viewport>: анимация, начатая в первом кадре, проигрывалась
     в старом окне — точка падала в правом нижнем углу, а потом всё скачком
     вставало по центру. Двух кадров после load хватает, чтобы этого не было. */
  const start=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(done) return;
    sp.classList.add('run');
    // частица делает виток по орбите и встаёт на место (SMIL — без него она просто стоит)
    setTimeout(()=>{ const m=document.getElementById('sp-run'); try{ if(m&&m.beginElement) m.beginElement(); }catch(_){} },520);
    timer=setTimeout(open,FALL);
  }));
  if(document.readyState==='complete') start();
  else addEventListener('load',start,{once:true});
  sp.addEventListener('pointerdown',open);
  addEventListener('keydown',open,{once:true});
})();

/* ====================== КОМПИЛЯЦИЯ ГРАФИКА ==============================
   График на панели — это лента, которую ведёт цикл отрисовки: она начинается
   там, где включили расчёт, пишется с частотой кадров, прореживается через
   `graphEvery` и обрывается там, где нажали паузу. Смотреть по ней за
   процессом удобно, а вот вставить её в отчёт нельзя: у двух запусков с теми
   же параметрами получаются разные картинки.

   Здесь другое: симуляция считается заново от начальных условий, своим
   постоянным шагом, и значения снимаются на равномерной сетке времени.
   Результат зависит только от параметров и промежутка — при тех же входных
   данных он повторяется до последней цифры.

   Точность ограничена интегратором самой симуляции, поэтому шаг можно взять
   мельче штатного. Замерено на пружинном маятнике против x = A·cos(ωt):
   при шаге 1/240 наибольшее расхождение 3,8·10⁻⁴ м, вчетверо мельче —
   2,4·10⁻⁵, в шестнадцать раз мельче — 1,5·10⁻⁶ (амплитуда 0,6 м). То есть
   ошибка падает как КВАДРАТ шага: вчетверо мельче — в шестнадцать раз точнее.
   У баллистики расхождение ровно нулевое: её график считается по замкнутой
   формуле, а не численно. Обе проверки — в tests/regress.js.               */

/* Считаем ряд точек для всех графиков симуляции.
   Возвращает {ts:[…], ys:[график][серия][…], stop:{t,текст}|null, dt}. */
function buildRow(def, params, t0, t1, pointCount, fraction){
  const st=def.init(params);
  const dt=DT/Math.max(1,fraction|0);
  /* Ограничитель шагов: при промежутке в часы и мелком шаге браузер иначе
     просто встанет. Лучше честно огрубить шаг, чем повесить вкладку. */
  const MAX=4e6;
  const needed=Math.ceil((t1-(st.t||0))/dt);
  const step_ = needed>MAX ? (t1-(st.t||0))/MAX : dt;
  const ts=[], ys=def.graphs.map(()=>[[],[],[]]);
  let stop=null;
  const take_=t=>{
    ts.push(t);
    def.graphs.forEach((g,gi)=>{
      const v=g.get(st,params);
      ys[gi][0].push(v[0]); ys[gi][1].push(v.length>1?v[1]:null); ys[gi][2].push(v.length>2?v[2]:null);
    });
  };
  const gridStep=(t1-t0)/Math.max(1,pointCount-1);
  let nextOne=t0;
  if((st.t||0)>=t0-1e-12) { take_(st.t||0); nextOne=t0+gridStep; }
  /* Идём вперёд постоянным шагом и снимаем показания, когда перешли через
     очередной узел сетки. Интерполировать между узлами нельзя: у события
     (удар, падение) состояние меняется скачком. */
  let guard=0;
  while(st.t<t1-1e-12 && guard++<MAX+10){
    def.step(st,step_,params);
    if(st.t>=nextOne-1e-12 && st.t<=t1+1e-9){
      take_(st.t);
      while(nextOne<=st.t+1e-12) nextOne+=gridStep;
    }
    if(st.__stop){ stop={t:st.t,текст:String(st.__stop)}; take_(st.t); break; }
  }
  return {ts,ys,stop,dt:step_};
}

/* То же самое, но кусками по 40 мс, с отдачей управления между ними.
   Синхронная петля на длинном промежутке подвешивала вкладку: на телефоне
   это выглядит как «нажал — ничего не произошло», а Android через несколько
   секунд предлагает закрыть страницу. Теперь между кусками успевает
   отрисоваться прогресс, и жест «отмена» доходит. */
function buildRowGradually(def, params, t0, t1, pointCount, fraction, progress){
  return new Promise((isDone,problem)=>{
    const st=def.init(params);
    const dt=DT/Math.max(1,fraction|0);
    const MAX=4e6;
    const needed=Math.ceil((t1-(st.t||0))/dt);
    const step_ = needed>MAX ? (t1-(st.t||0))/MAX : dt;
    const ts=[], ys=def.graphs.map(()=>[[],[],[]]);
    let stop=null, guard=0;
    const take_=t=>{
      ts.push(t);
      def.graphs.forEach((g,gi)=>{
        const v=g.get(st,params);
        ys[gi][0].push(v[0]); ys[gi][1].push(v.length>1?v[1]:null); ys[gi][2].push(v.length>2?v[2]:null);
      });
    };
    const gridStep=(t1-t0)/Math.max(1,pointCount-1);
    let nextOne=t0;
    if((st.t||0)>=t0-1e-12){ take_(st.t||0); nextOne=t0+gridStep; }
    const begin=t0;
    const chunk=()=>{
      const edge=performance.now()+40;
      try{
        while(st.t<t1-1e-12 && guard++<MAX+10){
          def.step(st,step_,params);
          if(st.t>=nextOne-1e-12 && st.t<=t1+1e-9){
            take_(st.t);
            while(nextOne<=st.t+1e-12) nextOne+=gridStep;
          }
          if(st.__stop){ stop={t:st.t,текст:String(st.__stop)}; take_(st.t); break; }
          if(performance.now()>edge) break;
        }
      }catch(e){ problem(e); return; }
      if(st.t<t1-1e-12 && !stop && guard<MAX+10){
        if(progress) progress((st.t-begin)/Math.max(1e-9,t1-begin));
        setTimeout(chunk,0);
      } else isDone({ts,ys,stop,dt:step_});
    };
    chunk();
  });
}

/* Рисование не знает, куда рисует: два движка (холст и SVG) отвечают на один
   и тот же набор вызовов. Иначе пришлось бы держать две копии одной разметки
   и чинить отступы дважды. */
function canvasEngine(ctx,k){
  const S=v=>v*k;
  return {
    rect:(x,y,w,h,c)=>{ ctx.fillStyle=c; ctx.fillRect(S(x),S(y),S(w),S(h)); },
    line:(x1,y1,x2,y2,c,w,dash)=>{ ctx.strokeStyle=c; ctx.lineWidth=S(w);
      ctx.setLineDash((dash||[]).map(S)); ctx.beginPath();
      ctx.moveTo(S(x1),S(y1)); ctx.lineTo(S(x2),S(y2)); ctx.stroke(); ctx.setLineDash([]); },
    poly:(pts,c,w,dash)=>{ if(pts.length<2) return; ctx.strokeStyle=c; ctx.lineWidth=S(w);
      ctx.lineJoin='round'; ctx.lineCap='round';
      ctx.setLineDash((dash||[]).map(S)); ctx.beginPath();
      pts.forEach(([x,y],i)=>i?ctx.lineTo(S(x),S(y)):ctx.moveTo(S(x),S(y)));
      ctx.stroke(); ctx.setLineDash([]); },
    text:(s,x,y,c,px,ank,mono)=>{ ctx.fillStyle=c;
      ctx.font=`${S(px)}px ${mono?'ui-monospace,Menlo,monospace':'Inter,system-ui,sans-serif'}`;
      ctx.textAlign=ank||'left'; ctx.textBaseline='alphabetic';
      ctx.fillText(s,S(x),S(y)); ctx.textAlign='left'; },
  };
}
function svgEngine(pieces){
  const q=s=>esc(s);
  const n=v=>Math.round(v*100)/100;
  return {
    rect:(x,y,w,h,c)=>pieces.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${c}"/>`),
    line:(x1,y1,x2,y2,c,w,dash)=>pieces.push(
      `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${c}" stroke-width="${w}"`+
      (dash&&dash.length?` stroke-dasharray="${dash.join(' ')}"`:'')+`/>`),
    poly:(pts,c,w,dash)=>{ if(pts.length<2) return;
      pieces.push(`<polyline fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`+
        (dash&&dash.length?` stroke-dasharray="${dash.join(' ')}"`:'')+
        ` points="${pts.map(([x,y])=>n(x)+','+n(y)).join(' ')}"/>`); },
    text:(s,x,y,c,px,ank,mono)=>pieces.push(
      `<text x="${n(x)}" y="${n(y)}" fill="${c}" font-size="${px}"`+
      ` font-family="${mono?'ui-monospace, Menlo, monospace':'Inter, system-ui, sans-serif'}"`+
      (ank==='end'?' text-anchor="end"':ank==='center'?' text-anchor="middle"':'')+`>${q(s)}</text>`),
  };
}

/* Красивые деления: 1, 2, 5 на порядок. Иначе на оси появляются подписи
   вида 0.31 / 0.62 / 0.93, по которым ничего не прочитать. */
function axisTick(span, howMany){
  const rough=span/Math.max(1,howMany);
  const order=Math.pow(10,Math.floor(Math.log10(rough)));
  const m=rough/order;
  return (m<1.5?1:m<3?2:m<7?5:10)*order;
}

/* Одна картинка: рамка, оси с делениями, кривые, легенда, подпись.
   ОТСТУПЫ. Поля вокруг поля построения заданы явно и с запасом: кривая
   никогда не касается края картинки, а подписи осей не срезаются. Раньше
   график на панели рисовался с отступом в два пикселя, и крайняя точка
   сливалась с рамкой. */
function drawGraph(dr, o){
  const {W,H,graphOf,row,gi,caption_,lightTheme}=o;
  // ось X — время либо параметр развёртки; подпись приходит с рядом
  const xlab=row.xlab||'t, с';
  const C = lightTheme
    ? {фон:'#ffffff',сетка:'#e7e3d8',ось:'#8a867b',текст:'#1c1b18',quiet:'#6f6b61',lineSeg:'#2346c8',secondOne:'#1f7a6d',thirdOne:'#8a3a9e',event_:'#b4561b'}
    : {фон:'#141413',сетка:'#2a2a27',ось:'#8f8b80',текст:'#ebe8e0',quiet:'#8f8b80',lineSeg:'#8ea4ff',secondOne:'#59c4b3',thirdOne:'#d59ae6',event_:'#ee9a5a'};
  /* Поля: слева место числам оси Y, снизу — оси времени, сверху — заголовку
     с легендой, справа — последней подписи на оси времени. */
  const M={l:82,r:34,t:56,b:60};
  const px=M.l, py=M.t, pw=W-M.l-M.r, ph=H-M.t-M.b;

  dr.rect(0,0,W,H,C.фон);

  const ts=row.ts;
  const t0=ts[0], t1=ts[ts.length-1];
  const tSpan=Math.max(t1-t0,1e-9);
  let lo=Infinity, hi=-Infinity;
  for(const series2 of row.ys[gi]) for(const y of series2)
    if(y!==null&&isFinite(y)){ if(y<lo)lo=y; if(y>hi)hi=y; }
  if(!isFinite(lo)){ lo=0; hi=1; }
  if(hi-lo<1e-9){ hi+=0.5; lo-=0.5; }
  const margin=(hi-lo)*0.08; lo-=margin; hi+=margin;   // кривая не липнет к рамке

  const X=t=>px+(t-t0)/tSpan*pw;
  const Y=y=>py+ph-(y-lo)/(hi-lo)*ph;

  // сетка и деления
  const stepY=axisTick(hi-lo,5), stepX=axisTick(tSpan,6);
  for(let v=Math.ceil(lo/stepY)*stepY; v<=hi+1e-9; v+=stepY){
    dr.line(px,Y(v),px+pw,Y(v),C.сетка,1);
    dr.text(fmt(v),px-10,Y(v)+4,C.quiet,12,'end',true);
  }
  for(let v=Math.ceil(t0/stepX)*stepX; v<=t1+1e-9; v+=stepX){
    dr.line(X(v),py,X(v),py+ph,C.сетка,1);
    dr.text(fmt(v),X(v),py+ph+22,C.quiet,12,'center',true);
  }
  if(lo<0&&hi>0) dr.line(px,Y(0),px+pw,Y(0),C.ось,1.4);
  dr.line(px,py,px,py+ph,C.ось,1.4);
  dr.line(px,py+ph,px+pw,py+ph,C.ось,1.4);

  // кривые
  const names=graphOf.series||['тело 1','тело 2','тело 3'];
  const colOf=s=>s===2?C.thirdOne:s?C.secondOne:C.lineSeg, pcs=s=>s===2?[2,4]:s?[7,5]:null;
  for(let s=0;s<row.ys[gi].length&&s<3;s++){
    const series2=row.ys[gi][s];
    if(!series2.some(y=>y!==null&&isFinite(y))) continue;
    const pts=[];
    series2.forEach((y,i)=>{ if(y!==null&&isFinite(y)) pts.push([X(ts[i]),Y(y)]); });
    dr.poly(pts,colOf(s),s?2:2.4,pcs(s));
  }
  // отметка события (падение, удар): дальше кривой просто нет
  if(row.stop && row.stop.t<=t1+1e-9){
    dr.line(X(row.stop.t),py,X(row.stop.t),py+ph,C.event_,1.4,[5,4]);
    dr.text(row.stop.текст,X(row.stop.t)-8,py+14,C.event_,11.5,'end');
  }

  // заголовок, легенда и подпись под осью
  dr.text(`${graphOf.label}, ${graphOf.unit}`,px,py-26,C.текст,17);
  let lx=px;
  for(let s=0;s<row.ys[gi].length&&s<3;s++){
    const series2=row.ys[gi][s];
    if(!series2.some(y=>y!==null&&isFinite(y))) continue;
    if(!names[s]) continue;            // у развёртки кривая одна, легенда ей ни к чему
    dr.line(lx,py-9,lx+22,py-9,colOf(s),2.4,pcs(s));
    dr.text(names[s],lx+28,py-5,C.quiet,12);
    lx+=28+names[s].length*7+18;
  }
  dr.text(xlab,px+pw,py+ph+42,C.quiet,12,'end',true);
  dr.text(caption_,px,H-16,C.quiet,11);
}

