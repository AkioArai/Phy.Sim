'use strict';
/* ========================== УПРАВЛЕНИЕ СИМУЛЯЦИЕЙ ====================== */
function openSim(id){
  S.active=id; const a=rt(id); S.sel=[];
  $('#simpane').classList.remove('hidden');
  if(isNarrow()){
    // поверх конспекта, во весь экран: разделитель и вторая колонка не нужны
    $('#splitter').classList.add('hidden');
    $('#content').classList.add('wide');
  } else {
    $('#splitter').classList.remove('hidden');
    $('#content').classList.remove('wide');
  }
  $('#nosim').style.display='none';
  $('#simtitle').textContent=a.def.title;
  if(S.settings.autoplay && !S.playing){ S.playing=true; setPlayIcon(); acc=0; }
  const sel=$('#simsel'); if([...sel.options].some(o=>o.value===id)) sel.value=id;
  paintSimPick();
  document.querySelectorAll('#pop-sims-body .item').forEach((b,i)=>
    b.classList.toggle('on', simPickIds[i]===id));
  $('#eventflag').classList.add('hidden');
  S.playing=true; setPlayIcon(); acc=0;
  loadNotes(a,id); renderNotes();
  renderParams(); buildGraphs(); renderPresets(); renderSimTools();
  if(typeof updateWorkshopMenu==='function') updateWorkshopMenu();
  /* Сцены-схемы во всю ширину (hudAware) открываются со свёрнутой панелью
     показаний: иначе она закрывает половину рисунка. Сохранённое состояние
     панели не трогаем — у остальных симуляций оно возвращается как было. */
  /* На стенде (раскладка «bench») показания живут в деке под сценой и рисунок
     не закрывают — там их не сворачиваем и у схем. */
  { const onBench=typeof benchLayout==='function'&&benchLayout();
    const hud=$('#hud'), folded=(a.def.hudAware&&!onBench) ? true : LS.get('fold.hud',false);
    hud.classList.toggle('fold',folded);
    const btnOf=hud.querySelector('.fp-fold');
    if(btnOf){ btnOf.textContent=folded?'▸':'▾'; btnOf.setAttribute('aria-expanded',String(!folded)); } }
  try{ syncMbar(); }catch(_){}
  requestAnimationFrame(()=>{ resize(); fitView();       // сначала знаем размер холста, потом вписываем
    /* PV-диаграмма, энергия и распределение появляются с первым кадром, уже
       после вписывания. Через мгновение вписываем ещё раз — с учётом их
       места, если пользователь за это время не двигал и не масштабировал вид. */
    const viewKind=JSON.stringify(a.view);
    setTimeout(()=>{ if(A()===a && JSON.stringify(a.view)===viewKind) fitView(); },350); });
  bus.emit('sim',id);
}
/* Свёрнутые группы параметров запоминаются по симуляции: на «Втором законе»
   двадцать семь полей, и держать их все развёрнутыми — значит прокручивать
   панель к нужному после каждого открытия. */
function groupKey(a,label){ return (a?a.def.id||S.active:'?')+'/'+label; }
function groupFolded(a,label,number,fieldTotal){
  const sv=LS.get('pgroups',{}), k=groupKey(a,label);
  if(k in sv) return !!sv[k];
  // по умолчанию сворачиваем только то, что заведомо не влезет на экран
  return fieldTotal>12 && number>=2;
}
function collapseGroup(a,label,how){
  const sv=LS.get('pgroups',{}); sv[groupKey(a,label)]=how; LS.set('pgroups',sv);
}
function renderParams(){
  const box=$('#params'), a=A(); box.innerHTML='';
  if(!a){ box.innerHTML='<div class="empty" style="padding:10px 0">Симуляция не открыта.</div>'; return; }
  /* Видимость группы или поля — условие `если(p)` в описании параметра.
     Раньше здесь было зашито «Тело 2 видно при bodies==='2'»: у «Второго
     закона» число тел задаёт n, поля bodies нет вовсе — и «Тело 2»
     не показывалось никогда, а «Тело 3» висело и при одном теле. */
  let skip=false;
  const fieldCount=a.def.params.filter(p=>p.type!=='group').length;
  let body_=box, groupNumber=0;
  for(const p of a.def.params){
    if(p.type==='group'){
      skip = !paramShown(a,p);
      if(skip) continue;
      const g=document.createElement('div'); g.className='pgroup';
      const h=document.createElement('button');
      h.type='button'; h.className='pg-h';
      h.innerHTML=`<i class="pg-c"></i><span>${p.label}</span><b class="pg-n"></b>`;
      const b=document.createElement('div'); b.className='pg-b';
      g.append(h,b); box.append(g);
      const folded=groupFolded(a,p.label,groupNumber++,fieldCount);
      g.classList.toggle('closed',folded);
      h.onclick=()=>{ const nowIs=!g.classList.contains('closed');
                      g.classList.toggle('closed',nowIs);
                      collapseGroup(a,p.label,nowIs); markGroups(); };
      body_=b; continue;
    }
    if(skip||!paramShown(a,p)) continue;
    const d=document.createElement('div'); d.className='param'; d.dataset.key=p.key;
    if(p.type==='check'){
      d.innerHTML=`<label class="chk"><input type="checkbox" ${a.params[p.key]?'checked':''}>${vectorsHTML(p.label)}</label>`;
      d.querySelector('input').onchange=e=>commit(p.key,e.target.checked);
    } else if(p.type==='select'){
      /* в <option> разметки нет — стрелку-знак убираем, иначе шрифт рисует её как попало */
      d.innerHTML=`<div class="name">${vectorsHTML(p.label)}</div>
        <select>${p.options.map(o=>`<option value="${o.v}" ${a.params[p.key]===o.v?'selected':''}>${noVectors(o.t)}</option>`).join('')}</select>`;
      d.querySelector('select').onchange=e=>{ commit(p.key,e.target.value); renderParams(); buildGraphs(); };
    } else {
      d.innerHTML=`<div class="name">${vectorsHTML(p.label)}</div>
        <div class="numfield">
          <button class="dec" tabindex="-1">−</button>
          <!-- text, а не number: браузер отбрасывает у number всё нечисловое,
               и выражения вида «2*9.8» просто не доходили бы до обработчика.
               inputmode="decimal" всё равно поднимает числовую клавиатуру. -->
          <input type="text" inputmode="decimal" data-num="1"
                 step="${p.step}" min="${p.min}" max="${p.max}" value="${a.params[p.key]}">
          <button class="inc" tabindex="-1">+</button>
        </div><div class="unit">${p.unit||''}</div>`;
      const inp=d.querySelector('input');
      const put=v=>{ if(Number.isNaN(v)) v=p.default; v=clamp(round(v,p.step),p.min,p.max); inp.value=v;
        const pz=d.querySelector('.p-rng'); if(pz) pz.value=v;                // ползунок следует за полем
        commit(p.key,v); };
      /* Поле принимает не только число, но и выражение: «2*9.8», «1/3», «5+2».
         Так работают числовые поля в Blender и CAD — считать в уме не нужно. */
      const evalNum=str=>{
        const s=String(str).replace(',','.').trim();
        if(/^[-+]?[\d.]+(e[-+]?\d+)?$/i.test(s)) return parseFloat(s);
        if(!/^[-+*/().\d\s eE]+$/.test(s)) return NaN;      // только арифметика
        try{ const r=Function('"use strict";return('+s+')')(); return typeof r==='number'&&isFinite(r)?r:NaN; }
        catch(_){ return NaN; }
      };
      inp.onchange=()=>put(evalNum(inp.value));
      inp.onkeydown=e=>{
        e.stopPropagation();
        if(e.key==='Enter'){ inp.blur(); return; }
        // стрелки меняют значение шагами, с Shift — в десять раз крупнее
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault();
          const st=p.step*(e.shiftKey?10:1)*(e.key==='ArrowUp'?1:-1);
          put((evalNum(inp.value)||0)+st);
        }
      };
      // колесо над полем тоже меняет значение — привычно по CAD
      inp.addEventListener('wheel',e=>{
        if(document.activeElement!==inp) return;
        e.preventDefault();
        put((evalNum(inp.value)||0)+p.step*(e.shiftKey?10:1)*(e.deltaY<0?1:-1));
      },{passive:false});
      d.querySelector('.dec').onclick=()=>put(+inp.value-p.step);
      d.querySelector('.inc').onclick=()=>put(+inp.value+p.step);
      /* На телефоне под полем — ползунок во всю ширину: крошечные
         «−» и «+» годятся для одного шага, а не для пути от 10 до 80. Пока
         палец тянет, сцена пересчитывается; в историю — один раз, по отпуску. */
      if((isNarrow()||document.documentElement.dataset.lay==='bench')&&isFinite(p.min)&&isFinite(p.max)&&p.max>p.min){
        const rng=document.createElement('input');
        rng.type='range'; rng.className='p-rng'; rng.min=p.min; rng.max=p.max; rng.step=p.step; rng.value=a.params[p.key];
        rng.oninput=()=>{ const v=+rng.value; inp.value=v; a.params[p.key]=v; try{ restart(a); }catch(_){}
          };
        rng.onchange=()=>put(+rng.value);
        d.classList.add('has-rng'); d.append(rng);
      }
      // средняя кнопка по строке параметра — вернуть значение по умолчанию
      d.addEventListener('auxclick',e=>{ if(e.button===1){ e.preventDefault(); put(p.default); toast(p.label+': по умолчанию'); } });
      d.title=`допустимый диапазон: ${p.min} … ${p.max}\nможно вписать выражение (2*9.8), стрелки и колесо меняют шагами, средняя кнопка — сброс`;
    }
    // помечаем параметры, изменённые относительно значения по умолчанию,
    // и даём вернуть исходное щелчком: средняя кнопка мыши делала это и
    // раньше, но о ней никто не догадывался, а на телефоне её попросту нет
    const orig=initialOf(a.def,p);
    if(orig!==undefined && String(a.params[p.key])!==String(orig)){
      d.classList.add('changed');
      const r=document.createElement('button');
      r.type='button'; r.className='p-undo'; r.textContent='⟲';
      r.title=`Вернуть исходное: ${orig}${p.unit?' '+p.unit:''}`;
      r.onclick=()=>{ commit(p.key,orig); renderParams(); buildGraphs(); };
      d.append(r);
    }
    d.dataset.search=(p.label+' '+(p.unit||'')).toLowerCase();
    body_.append(d);
  }
  applyParamFilter();
}
/* Счётчик на заголовке: сколько полей внутри и сколько из них уведено от
   исходного значения. Без него свёрнутая группа прячет правки молча. */
function markGroups(){
  document.querySelectorAll('#params .pgroup').forEach(g=>{
    const all=[...g.querySelectorAll('.param')].filter(d=>!d.classList.contains('hide'));
    const edited=all.filter(d=>d.classList.contains('changed')).length;
    const n=g.querySelector('.pg-n');
    if(n) n.textContent=edited?`${edited} из ${all.length} изменено`:String(all.length);
    if(n) n.classList.toggle('hot',!!edited);
  });
}
/* Фильтр по названию параметра — у симуляций с полусотней полей это спасает. */
function applyParamFilter(){
  const q=(($('#pfilter')&&$('#pfilter').value)||'').trim().toLowerCase();
  document.querySelectorAll('#params .param').forEach(d=>{
    d.classList.toggle('hide', !!q && !(d.dataset.search||'').includes(q));
  });
  // группу целиком прячем, если в ней ничего не осталось; при поиске
  // раскрываем — иначе найденное лежало бы в свёрнутой группе
  document.querySelectorAll('#params .pgroup').forEach(g=>{
    const exists=[...g.querySelectorAll('.param')].some(d=>!d.classList.contains('hide'));
    g.style.display=exists?'':'none';
    g.classList.toggle('found',!!q&&exists);
  });
  markGroups();
}
if($('#pfilter')){
  $('#pfilter').oninput=applyParamFilter;
  $('#pfilter').onkeydown=e=>{ e.stopPropagation(); if(e.key==='Escape'){ e.target.value=''; applyParamFilter(); } };
}
if($('#btn-pdefaults')) $('#btn-pdefaults').onclick=()=>{
  const a=A(); if(!a) return;
  for(const p of a.def.params) if(p.type!=='group') a.params[p.key]=initialOf(a.def,p);
  pushUndo(a); restart(a); renderParams(); buildGraphs(); toast('Параметры сброшены к исходным');
};
if($('#btn-prand')) $('#btn-prand').onclick=()=>{
  const a=A(); if(!a) return;
  /* Случайные значения — чтобы быстро «пощупать» диапазон. Берём только
     числовые поля и держимся середины диапазона, иначе легко получить
     физически бессмысленную комбинацию. */
  for(const p of a.def.params){
    if(p.type==='group'||p.type==='check'||p.type==='select') continue;
    if(p.min===undefined||p.max===undefined) continue;
    const lo=p.min+(p.max-p.min)*0.15, hi=p.min+(p.max-p.min)*0.85;
    a.params[p.key]=round(lo+Math.random()*(hi-lo), p.step||0.1);
  }
  pushUndo(a); restart(a); renderParams(); buildGraphs(); toast('Случайные параметры — Ctrl+Z вернёт');
};
const round=(v,step)=>{ const dg=(String(step).split('.')[1]||'').length; return +(+v).toFixed(dg); };
function paramShown(a,p){
  if(typeof p.showIf!=='function') return true;
  try{ return !!p.showIf(a.params); }catch(_){ return true; }
}
function paramVisibility(a){ return a.def.params.map(p=>paramShown(a,p)?1:0).join(''); }
function commit(key,val){
  const a=A(); if(!a) return;
  const wasBefore=paramVisibility(a);
  a.params[key]=val;
  restart(a); fitView();
  pushUndo(a);
  // поменялось, какие группы нужны (число тел, режим опыта) — перестраиваем
  // панель, но курсор оставляем в том же поле: человек мог ещё печатать
  if(wasBefore!==paramVisibility(a)){
    const focus_=document.activeElement, inField=focus_&&focus_.closest&&focus_.closest('#params .param');
    renderParams();
    if(inField){ const inp=document.querySelector(`#params .param[data-key="${key}"] input[data-num]`);
      if(inp){ inp.focus(); try{ inp.setSelectionRange(inp.value.length,inp.value.length); }catch(_){} } }
  }
}
/* Запись текущих параметров в историю Undo (общая точка для commit,
   сброса к умолчаниям и случайных значений). */
function pushUndo(a){
  a=a||A(); if(!a) return;
  const s=JSON.stringify(a.params);
  if(a.undo[a.undo.length-1]!==s){ a.undo.push(s); if(a.undo.length>60) a.undo.shift(); a.redo=[]; }
}
function restart(a){
  a.state=a.def.init(a.params); a.hist=[]; a.tick=0; acc=0; analysis=null;
  a.tape=[]; S.scrub=null; updateTimeline();
  /* След тоже начинаем заново: тело скачком возвращается в начало, и без
     сброса от последней точки к новой протягивалась прямая через весь
     экран — та самая «телепортация траектории». */
  $('#eventflag').classList.add('hidden');
  if(typeof layersReset==='function') layersReset(a);
}

/* ======================= ШКАЛА ВРЕМЕНИ (перемотка) =======================
   Пока идёт расчёт, ползунок стоит в конце и просто показывает время. Стоит
   потянуть его — включается режим просмотра (S.scrub): состояние берётся из
   ленты снимков, расчёт при этом стоит. Кнопка «живой расчёт» возвращает
   всё как было. Похоже на таймлайн видеоредактора. */
function updateTimeline(){
  const a=A(), tl=$('#timeline'); if(!tl) return;
  /* У симуляций с признаком timeless показания и графики от времени не
     зависят: перематывать нечего, и шкала только сбивала бы с толку —
     казалось бы, что процесс идёт во времени, хотя на сцене просто
     иллюстрация. */
  const on=prefGet('timeline')!==false && !!a && !a.def.timeless;
  tl.classList.toggle('hidden',!on);
  if(!on) return;
  const tape=a.tape||[];
  const r=$('#tl-range');
  r.max=String(Math.max(0,tape.length-1));
  const scrubbing=S.scrub!==null&&S.scrub!==undefined;
  if(!scrubbing) r.value=String(Math.max(0,tape.length-1));
  tl.classList.toggle('scrub',scrubbing);
  const t=scrubbing? (tape[S.scrub]?tape[S.scrub].t:0) : (a.state.t||0);
  $('#tl-time').textContent=(scrubbing?'◀ ':'')+`t = ${t.toFixed(2)} ${a.def.timeUnit||'c'}`;
}
function scrubTo(i){
  const a=A(); if(!a||!a.tape||!a.tape.length) return;
  const idx=clamp(Math.round(i),0,a.tape.length-1);
  S.scrub=idx;
  try{ a.state=JSON.parse(a.tape[idx].s); }catch(_){}
  if(S.playing){ S.playing=false; setPlayIcon(); }
  $('#tl-range').value=String(idx);
  updateTimeline();
}
/* Продолжить расчёт с кадра перемотки: всё, что было «после», отбрасываем —
   и снимки шкалы, и точки графиков, иначе кривая раздвоится. */
function resumeFromScrub(a){
  const idx=S.scrub; S.scrub=null;
  if(a.tape&&idx!=null&&idx<a.tape.length){ a.tape.length=idx+1; try{ a.state=JSON.parse(a.tape[idx].s); }catch(_){} }
  const t=a.state&&a.state.t||0;
  if(a.hist) a.hist=a.hist.filter(h=>h.t<=t+1e-9);
  a.state.__stop=null; a.state.event=null;
  updateTimeline();
}
function scrubLive(){
  const a=A(); if(!a) return;
  if(S.scrub!==null&&S.scrub!==undefined&&a.tape&&a.tape.length){
    // возвращаемся к последнему рассчитанному состоянию
    try{ a.state=JSON.parse(a.tape[a.tape.length-1].s); }catch(_){}
  }
  S.scrub=null; updateTimeline();
}
if($('#tl-range')){
  $('#tl-range').addEventListener('input',e=>scrubTo(+e.target.value));
  $('#tl-range').addEventListener('keydown',e=>e.stopPropagation());
  $('#tl-prev').onclick=()=>{ const a=A(); if(!a||!a.tape) return;
    scrubTo((S.scrub===null||S.scrub===undefined? a.tape.length-1 : S.scrub)-1); };
  $('#tl-next').onclick=()=>{ const a=A(); if(!a||!a.tape) return;
    scrubTo((S.scrub===null||S.scrub===undefined? a.tape.length-1 : S.scrub)+1); };
  $('#tl-live').onclick=()=>{ scrubLive(); toast('Живой расчёт'); };
  $('#tl-loop').onclick=()=>{ S.loop=!S.loop; LS.set('loop',S.loop);
    $('#tl-loop').classList.toggle('on',S.loop);
    toast('Зацикливание: '+(S.loop?'вкл — по событию сброс и заново':'выкл')); };
  $('#tl-loop').classList.toggle('on',S.loop);
}
function applyParams(s){ const a=A(); a.params=JSON.parse(s); restart(a); renderParams(); buildGraphs(); }
/* Отмена и повтор ПАРАМЕТРОВ (не действий на сцене). Когда истории нет,
   раньше кнопка молчала, и это читалось как «не работает» — особенно на
   телефоне, где не видно ни курсора, ни подсветки. Теперь отвечает всегда. */
function undo(){ const a=A();
  if(!a){ toast('Сначала откройте симуляцию'); return; }
  if(a.undo.length<2){ toast('Отменять нечего: параметры не менялись'); return; }
  a.redo.push(a.undo.pop()); applyParams(a.undo[a.undo.length-1]); toast('Параметры: назад'); }
function redo(){ const a=A();
  if(!a){ toast('Сначала откройте симуляцию'); return; }
  if(!a.redo.length){ toast('Повторять нечего'); return; }
  const s=a.redo.pop(); a.undo.push(s); applyParams(s); toast('Параметры: вперёд'); }
/* Одна отмена на всё, что можно отменить, в порядке «последнее сделанное —
   первым»: сборка в конструкторе, потом пометки инструментами, потом
   параметры. Ctrl+Z ходил этой цепочкой и раньше, а кнопки «отменить» —
   и на компьютере, и на телефоне — звали только откат параметров. На
   телефоне клавиатуры нет, поэтому отменить рисунок было нечем вовсе. */
function globalUndo(){
  const a=A();
  if(a&&a.def.undoAction&&a.def.undoAction(a.params)){ a.state=a.def.init(a.params); return; }
  if(annUndo()) return;
  undo();
}

