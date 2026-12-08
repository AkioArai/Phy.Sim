'use strict';
/* ===================== РАЗВЁРТКА ПО ПАРАМЕТРУ =====================
   Компилятор графиков гонит модель по времени. Половина симуляций —
   37 из 76 — объявлены timeless: у них от времени не зависит ничего, и
   графиков нет вовсе. Между тем зависимость там есть, просто не от времени:
   поле от расстояния, КПД от температуры холодильника, смещение Комптона от
   угла. Развёртка строит именно её: по оси X — параметр, по оси Y —
   показатель, а каждая точка получается отдельным прогоном модели.

   Для симуляций без времени прогона нет вовсе: init() и readouts(), то есть
   развёртка там мгновенная. Для остальных модель доводится до заданного
   момента — «дальность на момент падения», «скорость через 3 секунды».

   Считаем кусками по 40 мс: сотня прогонов подряд подвешивала бы вкладку,
   а на телефоне это выглядит как «нажал — ничего не произошло». */
function simReadings(def,params){
  try{
    const st=def.init(params);
    return (def.readouts(st,params)||[])
      .map((r,i)=>({i,label:r[0],unit:r[2]||'',число:typeof r[1]==='number'&&isFinite(r[1])}))
      .filter(r=>r.число);
  }catch(_){ return []; }
}
function numericParams(def){
  return (def.params||[]).filter(p=>p.type!=='group'&&p.type!=='check'&&p.type!=='select'
    && typeof p.default==='number' && isFinite(p.min) && isFinite(p.max) && p.max>p.min);
}
function buildSweep(def, params, key_, from_, to, pointCount, tBefore, fraction, whichOnes, progress){
  return new Promise((isDone,problem)=>{
    const xs=[], ys=whichOnes.map(()=>[[],[]]);
    const dt=DT/Math.max(1,fraction|0);
    const stepP=(to-from_)/Math.max(1,pointCount-1);
    let i=0, stops=0;
    const single=v=>{
      const p=Object.assign({}, params, {[key_]:v});
      const st=def.init(p);
      if(!def.timeless && tBefore>0){
        let guard=0;
        while((st.t||0)<tBefore-1e-12 && guard++<4e6){
          def.step(st,dt,p);
          if(st.__stop){ stops++; break; }
        }
      }
      const r=def.readouts(st,p)||[];
      whichOnes.forEach((gi,k)=>{
        const v2=r[gi] && typeof r[gi][1]==='number' && isFinite(r[gi][1]) ? r[gi][1] : null;
        ys[k][0].push(v2); ys[k][1].push(null);
      });
      xs.push(v);
    };
    const chunk=()=>{
      const edge=performance.now()+40;
      try{
        while(i<pointCount){
          single(from_+i*stepP); i++;
          if(performance.now()>edge) break;
        }
      }catch(e){ problem(e); return; }
      if(progress) progress(i/pointCount);
      if(i<pointCount){ setTimeout(chunk,0); return; }
      isDone({ts:xs,ys,dt,stop:null,sweepOf:true,stops});
    };
    setTimeout(chunk,0);
  });
}

/* Собрать картинку целиком: несколько графиков — один под другим. */
function graphToImage(o){
  const {a,row,whichOnes,W,Hsingle,format_,lightTheme}=o;
  const graphList=o.graphList||a.def.graphs;
  const N=whichOnes.length;
  const H=Hsingle*N;
  const caption_=row.caption_ || (`${a.def.title} · шаг ${row.dt.toFixed(5)} с · `+
    `${row.ts.length} точек · ${row.ts[0].toFixed(2)}…${row.ts[row.ts.length-1].toFixed(2)} с`);
  if(format_==='svg'){
    const pieces=[];
    pieces.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
    whichOnes.forEach((gi,k)=>{
      pieces.push(`<g transform="translate(0 ${k*Hsingle})">`);
      drawGraph(svgEngine(pieces),
        {W,H:Hsingle,graphOf:graphList[gi],row,gi,caption_,lightTheme});
      pieces.push('</g>');
    });
    pieces.push('</svg>');
    return {текст:pieces.join('\n'),mime:'image/svg+xml',ext:'svg'};
  }
  /* ПРЕДЕЛ ХОЛСТА. Браузер не отдаёт ошибку, если холст слишком велик, — он
     молча рисует пустоту. На телефоне предел заметно ниже, чем на компьютере
     (у iOS при малой памяти это вообще 5 Мпикс), а четыре графика стопкой при
     удвоении дают 13,8 Мпикс и 53 МБ. Отсюда и «компиляция не работает»:
     файл сохранялся, но был пустым.

     Поэтому масштаб подбираем под площадь: сперва пробуем вдвое крупнее,
     не влезло — рисуем один к одному, не влезло и это — ужимаем картинку
     целиком. Лучше отдать график помельче, чем белый лист. */
  const mpixLimit = matchMedia('(pointer:coarse)').matches ? 6 : 16;
  const limitOf=mpixLimit*1e6;
  let k=2, scaleOf=1;
  if(W*H*k*k>limitOf) k=1;
  if(W*H>limitOf) scaleOf=Math.sqrt(limitOf/(W*H));
  const cw=Math.max(1,Math.round(W*k*scaleOf)), ch=Math.max(1,Math.round(H*k*scaleOf));
  const cv=document.createElement('canvas');
  cv.width=cw; cv.height=ch;
  const ctx=cv.getContext('2d');
  const s=k*scaleOf;
  whichOnes.forEach((gi,idx)=>{
    ctx.save(); ctx.translate(0,idx*Hsingle*s);
    drawGraph(canvasEngine(ctx,s),
      {W,H:Hsingle,graphOf:graphList[gi],row,gi,caption_,lightTheme});
    ctx.restore();
  });
  return {canvas_:cv,scaleOf:+s.toFixed(3),
          mime:format_==='jpeg'?'image/jpeg':'image/png',ext:format_==='jpeg'?'jpg':'png'};
}

/* Холст мог не нарисоваться: браузер молча отдаёт прозрачный. Проверяем по
   углу — там заведомо лежит фон, а не пустота. */
function canvasNotEmpty(cv){
  try{
    const d=cv.getContext('2d').getImageData(2,2,1,1).data;
    return d[3]>0;
  }catch(_){ return true; }        // getImageData могли запретить — не придираемся
}

/* ------------------------- СОХРАНЕНИЕ ФАЙЛА -------------------------
   `<a download>` работает не везде, и там, где не работает, он не сообщает
   об этом — просто ничего не происходит. Два таких места важны для нас:

   • Android-обёртка. WebView без DownloadListener не скачивает ничего:
     ни blob:, ни data:. Именно поэтому в .apk «не работали» и компиляция
     графика, и снимок кадра, и запись, и выгрузка данных. Теперь оболочка
     даёт мост PhySim.saveFile — файл пишется из Java в «Загрузки».
   • Safari на iPhone: атрибут download у blob-ссылки игнорирует и открывает
     файл вместо сохранения. Там спасает системный «Поделиться».

   Порядок: мост оболочки → системный «Поделиться» → обычная ссылка →
   открыть в новой вкладке, чтобы человек сохранил вручную. Каждый шаг
   честно сообщает, чем кончилось. */
/* Blob.text() появился в Chrome 76 и Safari 14 — читаем по-старому. */
function fileText(blob){
  return new Promise((r,j)=>{ const f=new FileReader();
    f.onload=()=>r(String(f.result||''));
    f.onerror=()=>j(new Error('не прочитался')); f.readAsText(blob); });
}
function blobToBase64(blob){
  return new Promise((r,j)=>{ const f=new FileReader();
    f.onload=()=>r(String(f.result).split(',')[1]||'');
    f.onerror=()=>j(new Error('не прочитался')); f.readAsDataURL(blob); });
}
async function saveToFile(name_,blob){
  const bridge = typeof window!=='undefined' && window.PhySim && window.PhySim.saveFile;
  if(bridge){
    try{
      const where=window.PhySim.saveFile(name_,blob.type||'application/octet-stream',
                                       await blobToBase64(blob));
      if(where){ toast('Сохранено: '+where); return 'мост'; }
    }catch(e){ /* мост есть, но не сработал — идём дальше */ }
  }
  /* Системный лист «Поделиться»: на телефоне это и есть «сохранить в файлы». */
  try{
    if(navigator.canShare && navigator.share){
      const f=new File([blob],name_,{type:blob.type||'application/octet-stream'});
      if(navigator.canShare({files:[f]})){
        await navigator.share({files:[f],title:name_});
        return 'поделиться';
      }
    }
  }catch(e){
    if(e && e.name==='AbortError') return 'отменено';   // человек закрыл лист
  }
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  if('download' in a){
    a.href=url; a.download=name_; a.rel='noopener'; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),8000);
    return 'ссылка';
  }
  /* Последний рубеж: открыть картинку, человек сохранит её сам. */
  const w=window.open(url,'_blank');
  setTimeout(()=>URL.revokeObjectURL(url),20000);
  if(!w){ toast('Браузер не дал сохранить файл — разрешите всплывающие окна'); return 'нет'; }
  toast('Файл открыт в новой вкладке — сохраните его оттуда');
  return 'вкладка';
}
/* Старое имя оставлено: им пользуются снимок кадра, запись и выгрузка данных. */
function downloadFile(name_,blob){ saveToFile(name_,blob); }

/* Какие режимы компиляции доступны этой симуляции. По времени — только там,
   где от времени что-то зависит; по параметру — везде, где есть числовой
   параметр и хоть один числовой показатель, то есть практически везде. */
function compileModes(a){
  return {
    time: !!(a.def.graphs && a.def.graphs.length && !a.def.timeless),
    sweep: numericParams(a.def).length>0 && simReadings(a.def,a.params).length>0,
  };
}
function openPlotCompile(){
  const a=A();
  if(!a){ toast('Сначала откройте симуляцию'); return; }
  if(a.def.homemadeOne){ toast('Компиляция пересчитывает модель заново, а самодельная живёт в песочнице — снимите кадр или графики с экрана'); return; }
  const allowed=compileModes(a);
  if(!allowed.time&&!allowed.sweep){
    toast('Этой симуляции нечего компилировать: ни времени, ни числовых показателей'); return;
  }
  /* Режим помним между запусками, но не вопреки симуляции: у безвременных
     по времени строить нечего, и подсовывать им пустой режим незачем. */
  const modeSel=$('#pl-mode');
  [...modeSel.options].forEach(o=>o.disabled=!allowed[o.value]);
  let mode2=LS.get('plotMode','time');
  if(!allowed[mode2]) mode2=allowed.time?'time':'sweep';
  modeSel.value=mode2;
  const par=numericParams(a.def);
  const parSel=$('#pl-par'); parSel.innerHTML='';
  par.forEach(pp=>{ const x=document.createElement('option');
    x.value=pp.key; x.textContent=pp.label+(pp.unit?`, ${pp.unit}`:''); parSel.append(x); });
  const lastRun=(LS.get('plotSweep',{})||{})[S.active];
  if(lastRun&&par.some(pp=>pp.key===lastRun.key)) parSel.value=lastRun.key;
  /* Границы по умолчанию — весь допустимый диапазон параметра: развёртку
     затевают, чтобы увидеть ход зависимости целиком, а не рядом с текущим
     значением. */
  const applyBounds=()=>{
    const pp=par.find(x=>x.key===parSel.value); if(!pp) return;
    $('#pl-p0').value=String(pp.min); $('#pl-p1').value=String(pp.max);
  };
  parSel.onchange=()=>{ applyBounds(); fillBuildList(); };
  applyBounds();
  if(lastRun&&lastRun.key===parSel.value){
    if(lastRun.p0!==undefined) $('#pl-p0').value=String(lastRun.p0);
    if(lastRun.p1!==undefined) $('#pl-p1').value=String(lastRun.p1);
    if(lastRun.at!==undefined) $('#pl-at').value=String(lastRun.at);
  }
  // «в момент t» бессмысленно там, где времени нет
  $('#pl-row-at').style.display=a.def.timeless?'none':'';
  $('.pl-acc-row')&&($('.pl-acc-row').style.display='');
  const fillBuildList=()=>{
    const sel=$('#pl-which'); sel.innerHTML='';
    const listOf = modeSel.value==='sweep'
      ? simReadings(a.def,a.params).map(r=>({label:r.label,unit:r.unit,i:r.i}))
      : a.def.graphs.map((g,i)=>({label:g.label,unit:g.unit,i}));
    const o=document.createElement('option'); o.value='all';
    o.textContent = modeSel.value==='sweep'
      ? 'все показатели, один под другим' : 'все графики, один под другим';
    sel.append(o);
    for(const g of listOf){
      const x=document.createElement('option'); x.value=String(g.i);
      x.textContent=g.unit?`${g.label}, ${g.unit}`:g.label; sel.append(x);
    }
    $('#pl-pts-l').textContent = modeSel.value==='sweep' ? 'Точек по параметру' : 'Точек по времени';
    const acc=document.querySelector('.pl-acc-row');
    if(acc) acc.style.display = (modeSel.value==='sweep'&&a.def.timeless) ? 'none' : '';
    $('#pl-lead').textContent = modeSel.value==='sweep'
      ? 'Каждая точка — отдельный прогон модели с этим значением параметра. Так видно не один ответ, а всю зависимость: где максимум, на что похож закон.'
      : 'Симуляция считается заново с начальных условий — не снимок экрана, а пересчёт. Один и тот же промежуток при тех же параметрах всегда даёт одну и ту же картинку.';
    document.querySelector('.modal.plot').dataset.mode=modeSel.value;
  };
  modeSel.onchange=()=>{ LS.set('plotMode',modeSel.value); fillBuildList(); };
  fillBuildList();
  /* Настройки диалога помним между запусками: компилируют обычно не один
     график, а серию — с одним размером и в одном формате. Каждый раз
     перенабирать их заново было бы мелкой, но регулярной пыткой.
     Промежуток — исключение: он свой у каждой симуляции. */
  const p=LS.get('plotOpts',{});
  for(const [id,clOf] of [['#pl-pts','pts'],['#pl-w','w'],['#pl-h','h']])
    if(p[clOf]!==undefined) $(id).value=String(p[clOf]);
  if(p.acc!==undefined) $('#pl-acc').value=String(p.acc);
  if(p.fmt!==undefined) $('#pl-fmt').value=String(p.fmt);
  if(p.light!==undefined) $('#pl-light').checked=!!p.light;
  $('#pl-t0').value='0';
  /* Конец промежутка по умолчанию — сколько уже насчитано, но не меньше
     пяти секунд: на односекундном окне у большинства процессов не видно
     ничего, кроме начала. */
  $('#pl-t1').value=String(Math.max(5,Math.ceil(a.state.t||0)));
  $('#pl-note').textContent='';
  $('#modal-plot').classList.remove('hidden');
  /* Фокус на кнопку, а не в поле: Enter тогда сразу компилирует, а Esc
     закрывает — диалог отвечает клавиатуре так же, как остальные. */
  setTimeout(()=>{ try{ $('#pl-go').focus(); }catch(_){} },0);
}

function runPlotCompile(){
  const a=A(); if(!a) return;
  const num_=(id,by)=>{ const v=parseFloat(String($(id).value).replace(',','.')); return isFinite(v)?v:by; };
  const mode=$('#pl-mode').value;
  const pointCount=clamp(Math.round(num_('#pl-pts',mode==='sweep'?120:800)),2,20000);
  const fraction=+$('#pl-acc').value||1;
  const W=clamp(Math.round(num_('#pl-w',1200)),320,4000);
  const Hsingle=clamp(Math.round(num_('#pl-h',720)),240,4000);
  const format_=$('#pl-fmt').value;
  const lightTheme=$('#pl-light').checked;
  LS.set('plotOpts',{pts:pointCount,w:W,h:Hsingle,acc:fraction,fmt:format_,light:lightTheme});

  /* Развёртка по параметру и прогон по времени отличаются только тем, откуда
     берутся точки: дальше обе идут одной дорогой — картинка, предел холста,
     сохранение файла. */
  let collect, graphList, whichOnes, fileName;
  if(mode==='sweep'){
    const key_=$('#pl-par').value;
    const pp=numericParams(a.def).find(x=>x.key===key_);
    if(!pp){ $('#pl-note').textContent='Выберите параметр по оси X.'; return; }
    const p0=num_('#pl-p0',pp.min), p1=num_('#pl-p1',pp.max);
    if(!(p1>p0)){ $('#pl-note').textContent='Конечное значение параметра должно быть больше начального.'; return; }
    const tBefore=a.def.timeless?0:Math.max(0,num_('#pl-at',0));
    const pok=simReadings(a.def,a.params);
    whichOnes = $('#pl-which').value==='all' ? pok.map(r=>r.i) : [+$('#pl-which').value];
    graphList=[];
    const byIndex={}; for(const r of pok) byIndex[r.i]=r;
    whichOnes.forEach(i=>{ const r=byIndex[i]||{label:'показатель '+i,unit:''};
      graphList[i]={label:r.label,unit:r.unit,series:['']}; });
    const caption_=`${a.def.title} · ${pp.label} от ${p0} до ${p1}`+
      (pp.unit?` ${pp.unit}`:'')+` · ${pointCount} точек`+
      (tBefore>0?` · на момент t = ${tBefore} с`:'');
    LS.set('plotSweep',Object.assign({}, LS.get('plotSweep',{})||{}, {[S.active]:{key:key_,p0,p1,at:tBefore}}));
    fileName=`${S.active}-развёртка-${key_}`;
    collect=buildSweep(a.def,a.params,key_,p0,p1,pointCount,tBefore,fraction,whichOnes,
        d=>{ $('#pl-note').textContent='Считаю… '+Math.round(d*100)+' %'; })
      .then(row=>{
        // ряд собран по выбранным показателям подряд, а рисуем по их номерам
        const by={}; whichOnes.forEach((gi,k)=>{ by[gi]=row.ys[k]; });
        return Object.assign({}, row, {ys:by, xlab:pp.label+(pp.unit?`, ${pp.unit}`:''), caption_});
      });
  } else {
    const t0=num_('#pl-t0',0), t1=num_('#pl-t1',10);
    if(!(t1>t0)){ $('#pl-note').textContent='Конец промежутка должен быть больше начала.'; return; }
    graphList=a.def.graphs;
    whichOnes = $('#pl-which').value==='all' ? a.def.graphs.map((_,i)=>i) : [+$('#pl-which').value];
    fileName=`${S.active}-график`;
    collect=buildRowGradually(a.def,a.params,t0,t1,pointCount,fraction,
        d=>{ $('#pl-note').textContent='Считаю… '+Math.round(d*100)+' %'; });
  }

  const btnOf=$('#pl-go'); btnOf.disabled=true;
  $('#pl-note').textContent='Считаю…';
  collect
    .then(async row=>{
      if(row.ts.length<2) throw new Error('на этом промежутке точек не набралось');
      $('#pl-note').textContent='Рисую…';
      await new Promise(r=>requestAnimationFrame(r));
      const from=graphToImage({a,row,whichOnes,W,Hsingle,format_,lightTheme,graphList});
      const name_=`${fileName}.${from.ext}`;
      let blob;
      if(from.текст) blob=new Blob([from.текст],{type:from.mime});
      else {
        if(!canvasNotEmpty(from.canvas_))
          throw new Error('картинка такого размера не поместилась в память — уменьшите размер или число графиков');
        blob=await new Promise(r=>from.canvas_.toBlob(r,from.mime,
              from.mime==='image/jpeg'?0.94:undefined));
        if(!blob) throw new Error('браузер не собрал картинку — уменьшите размер');
      }
      $('#modal-plot').classList.add('hidden');
      const how=await saveToFile(name_,blob);
      if(how==='отменено') return;
      const shrunk = from.scaleOf && from.scaleOf<2 ? ` · ужато до ${Math.round(from.scaleOf*100/2)} %` : '';
      if(how!=='мост'&&how!=='вкладка'&&how!=='нет')
        toast(row.sweepOf
          ? `Развёртка сохранена · ${row.ts.length} прогонов`+shrunk
          : `График сохранён · шаг ${row.dt.toFixed(5)} с`+(row.stop?' · '+row.stop.текст:'')+shrunk);
    })
    .catch(e=>{ $('#pl-note').textContent='Не вышло: '+(e&&e.message||e); })
    .then(()=>{ btnOf.disabled=false; });          // .finally — только с Chrome 63
}

$$('#mi-plot').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openPlotCompile(); };
$$('#pl-cancel').onclick=()=>$('#modal-plot').classList.add('hidden');
$$('#pl-go').onclick=runPlotCompile;
$$('#modal-plot').onclick=e=>{ if(e.target.id==='modal-plot') $('#modal-plot').classList.add('hidden'); };
$$('#modal-plot').addEventListener('keydown',e=>{
  if(e.key==='Enter' && !$('#pl-go').disabled){ e.preventDefault(); runPlotCompile(); }
  if(e.key==='Escape'){ e.preventDefault(); $('#modal-plot').classList.add('hidden'); }
  e.stopPropagation();                      // горячие клавиши сцены тут не нужны
});

