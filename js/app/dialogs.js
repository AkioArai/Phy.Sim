'use strict';
/* ===================== СВОИ ДИАЛОГИ =====================
   prompt() и confirm() браузера в Android-WebView без WebChromeClient молча
   возвращают null и false — в .apk из-за этого не работали ни заметки, ни
   сохранение набора параметров, ни одно подтверждение. Свой диалог ведёт
   себя одинаково везде и выглядит как остальное приложение.
   Обратный вызов, а не Promise: точки вызова остаются такими же простыми. */
function askBox(o){
  const bg=$('#modal-ask'); if(!bg){ if(o.onOk) o.onOk(o.value||''); return; }
  const inp=$('#ask-inp');
  $('#ask-title').textContent=o.title||'';
  $('#ask-text').textContent=o.text||'';
  $('#ask-text').style.display=o.text?'':'none';
  inp.classList.toggle('hidden', !o.input);
  inp.value=o.input? (o.value||'') : '';
  $('#ask-ok').textContent=o.ok||'ОК';
  // опасное действие (стереть данные) — красная кнопка, чтобы не нажать по привычке
  $('#ask-ok').classList.toggle('danger',!!o.danger);
  bg.classList.toggle('danger',!!o.danger);
  bg.classList.remove('hidden');
  if(o.input) setTimeout(()=>{ inp.focus(); inp.select(); },40);
  else setTimeout(()=>{ (o.danger?$('#ask-cancel'):$('#ask-ok')).focus(); },40);
  const close=()=>{ bg.classList.add('hidden'); document.removeEventListener('keydown',key,true); };
  const done=()=>{ const v=o.input? inp.value : true; close(); if(o.onOk) o.onOk(v); };
  const key=e=>{ // диалог перехватывает клавиатуру целиком: иначе Esc и Enter
                 // уходят в сцену и, например, запускают расчёт
    e.stopPropagation();
    if(e.key==='Escape'){ e.preventDefault(); close(); }
    else if(e.key==='Enter'){ e.preventDefault(); done(); } };
  document.addEventListener('keydown',key,true);
  $('#ask-ok').onclick=done;
  $('#ask-cancel').onclick=close;
  bg.onclick=e=>{ if(e.target===bg) close(); };
}
/* Подтверждение: действие выполняется только по «ОК». */
function askConfirm(text,onOk,title,opts){ askBox(Object.assign({title:title||'Подтверждение',text,onOk},opts||{})); }
/* Ввод строки: onOk получает введённое, пустая строка не проходит. */
function askText(title,value,onOk){
  askBox({title,input:true,value,onOk:v=>{ v=(v||'').trim(); if(v) onOk(v); }});
}

/* Сообщение сцены («Тело 1 упало…») относится к рисунку. Пока поверх сцены
   открыто окно — настройки, «Мой путь», Мастерская, поиск, лаборатория, —
   такое сообщение не показываем, а уже показанное убираем при открытии окна: раньше оно висело поверх чужого экрана. Плашка на сцене остаётся. */
function windowOverScene(){
  const root=document.documentElement;
  return root.classList.contains('path-on')||root.classList.contains('wk-on')||
    !!document.querySelector('#prefs:not(.hidden), #cmdk:not(.hidden), .modal-bg:not(.hidden)');
}
function hideSceneToast(){ const t=$('#toast'); if(t&&t.dataset.scene==='1'){ t.classList.remove('show'); t.dataset.scene=''; } }
function toast(m,scene_){
  if(prefGet('toasts')===false) return;     // подсказки можно выключить в настройках
  if(scene_&&windowOverScene()) return;
  const t=$('#toast'); t.textContent=m; t.classList.add('show'); t.dataset.scene=scene_?'1':'';
  clearTimeout(tt); tt=setTimeout(()=>{ t.classList.remove('show'); t.dataset.scene=''; },2400); }

/* ==================== ПЛАВАЮЩИЕ ПАНЕЛИ НАД СЦЕНОЙ ====================
   Показатели, энергия, PV-диаграмма, гистограмма и сравнение ведут себя как
   окна в системе: их таскают за заголовок, размер меняют за уголок, двойной
   клик по заголовку сворачивает в полоску. Геометрия каждой панели хранится
   в localStorage, поэтому расстановка переживает перезагрузку.

   Позиции задаются ТОЛЬКО через left/top: панели по умолчанию прижаты
   правым или нижним краем (right/bottom), и если этого не снять, при
   перетаскивании панель растягивалась бы вместо того, чтобы ехать. */
const FPANELS=['hud','energybox','pvbox','histobox','cmpbox'];
function fpLoad(){ return LS.get('panels',{}); }
function fpSave(id,geom){
  const all=fpLoad(); all[id]=Object.assign({}, all[id]||{}, geom); LS.set('panels',all);
}
function fpApply(el){
  const g=fpLoad()[el.id];
  if(!g) return;
  if(g.x!==undefined){ el.style.left=g.x+'px'; el.style.right='auto'; }
  if(g.y!==undefined){ el.style.top=g.y+'px';  el.style.bottom='auto'; }
  if(g.w) el.style.width=g.w+'px';
  if(g.h) el.style.height=g.h+'px';
  if(g.rolled) el.classList.add('rolled');
}
function fpClampAll(){
  const wrap=$('#cwrap'); if(!wrap) return;
  const W=wrap.clientWidth, H=wrap.clientHeight;
  for(const id of FPANELS){
    const el=document.getElementById(id);
    if(!el||el.classList.contains('hidden')||!el.style.left) continue;
    const r=el.getBoundingClientRect();
    const x=clamp(parseFloat(el.style.left)||0, 0, Math.max(0,W-Math.min(r.width,W)));
    const y=clamp(parseFloat(el.style.top)||0,  0, Math.max(0,H-28));
    el.style.left=x+'px'; el.style.top=y+'px';
  }
}
function makeFloating(el){
  if(!el||el.__fp) return; el.__fp=true;
  const head=el.querySelector('.fp-head');
  if(!head) return;
  /* Кнопка сворачивания. На телефоне панель показаний закрывала до 60 % ширины
     сцены; теперь её убирают одним касанием, оставляя только заголовок.
     Состояние хранится по id панели, поэтому переживает перезапуск. */
  const fold=document.createElement('button');
  fold.className='fp-fold'; fold.type='button';
  fold.title='Свернуть или развернуть панель';
  const key='fold.'+(el.id||'panel');
  const paint=()=>{ const f=el.classList.contains('fold'); fold.textContent=f?'▸':'▾';
                    fold.setAttribute('aria-expanded',String(!f)); };
  if(LS.get(key,false)) el.classList.add('fold');
  paint();
  fold.onclick=e=>{ e.stopPropagation();
    el.classList.toggle('fold'); LS.set(key,el.classList.contains('fold')); paint();
    requestAnimationFrame(()=>{ try{ resize(); }catch(_){} }); };
  fold.onpointerdown=e=>e.stopPropagation();     // чтобы не начиналось перетаскивание
  head.appendChild(fold);
  // уголок изменения размера
  const grip=document.createElement('div');
  grip.className='fp-grip'; grip.title='Потяните, чтобы изменить размер';
  el.appendChild(grip);
  fpApply(el);

  // перевод из right/bottom в left/top перед первым перетаскиванием
  const toLeftTop=()=>{
    const wrap=$('#cwrap'), pr=wrap.getBoundingClientRect(), r=el.getBoundingClientRect();
    el.style.left=(r.left-pr.left)+'px'; el.style.top=(r.top-pr.top)+'px';
    el.style.right='auto'; el.style.bottom='auto';
  };

  let drag=null;
  head.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')) return;          // кнопки в шапке работают как обычно
    e.preventDefault(); e.stopPropagation();
    toLeftTop();
    /* Границы и размер меряем ОДИН раз, на старте. Раньше на каждое движение
       вызывался getBoundingClientRect — браузер пересчитывал раскладку в том
       же кадре, и на телефоне панель ползла рывками. */
    const wrap=$('#cwrap'), r=el.getBoundingClientRect();
    drag={sx:e.clientX, sy:e.clientY,
          x0:parseFloat(el.style.left)||0, y0:parseFloat(el.style.top)||0, moved:false,
          maxX:Math.max(0,wrap.clientWidth-r.width),
          maxY:Math.max(0,wrap.clientHeight-r.height)};
    try{ head.setPointerCapture(e.pointerId); }catch(_){}
  });
  head.addEventListener('pointermove',e=>{
    if(!drag) return;
    const dx=e.clientX-drag.sx, dy=e.clientY-drag.sy;
    if(!drag.moved && Math.hypot(dx,dy)<3) return;   // порог: короткий клик не считается перетаскиванием
    drag.moved=true; el.classList.add('dragging');
    /* Панель не уезжает за нижний край: раньше вниз можно было утащить так,
       что от неё оставалась одна шапка, а уголок изменения размера просто
       обрезался сценой и становился недосягаем. */
    el.style.left=clamp(drag.x0+dx, 0, drag.maxX)+'px';
    el.style.top =clamp(drag.y0+dy, 0, drag.maxY)+'px';
  });
  const endDrag=()=>{
    if(!drag) return;
    if(drag.moved) fpSave(el.id,{x:parseFloat(el.style.left)||0, y:parseFloat(el.style.top)||0});
    drag=null; el.classList.remove('dragging');
  };
  head.addEventListener('pointerup',endDrag);
  head.addEventListener('pointercancel',endDrag);
  // двойной клик по шапке — свернуть/развернуть
  head.addEventListener('dblclick',e=>{
    if(e.target.closest('button')) return;
    const rolled=el.classList.toggle('rolled');
    fpSave(el.id,{rolled});
  });

  let rs=null;
  grip.addEventListener('pointerdown',e=>{
    e.preventDefault(); e.stopPropagation();
    const r=el.getBoundingClientRect();
    rs={sx:e.clientX, sy:e.clientY, w0:r.width, h0:r.height};
    try{ grip.setPointerCapture(e.pointerId); }catch(_){}
  });
  grip.addEventListener('pointermove',e=>{
    if(!rs) return;
    el.classList.remove('rolled');
    const wrap=$('#cwrap');
    const w=clamp(rs.w0+(e.clientX-rs.sx),120,wrap.clientWidth);
    const h=clamp(rs.h0+(e.clientY-rs.sy),60,wrap.clientHeight);
    el.style.width=w+'px'; el.style.height=h+'px';
  });
  const endRs=()=>{
    if(!rs) return;
    fpSave(el.id,{w:parseFloat(el.style.width)||undefined, h:parseFloat(el.style.height)||undefined, rolled:false});
    rs=null;
  };
  grip.addEventListener('pointerup',endRs);
  grip.addEventListener('pointercancel',endRs);
}
function initFloatingPanels(){ for(const id of FPANELS) makeFloating(document.getElementById(id)); }
function resetPanels(){
  LS.set('panels',{});
  for(const id of FPANELS){
    const el=document.getElementById(id); if(!el) continue;
    el.classList.remove('rolled');
    el.style.left=el.style.top=el.style.right=el.style.bottom=el.style.width=el.style.height='';
  }
  toast('Расположение панелей сброшено');
}

/* ======================== КОМАНДНАЯ ПАЛИТРА (Ctrl+P) =====================
   Единая строка поиска по темам, симуляциям, настройкам и действиям — как в
   Obsidian и VS Code. «>» в начале запроса оставляет только команды. */
const CMDS=[
  {k:'Навигация',t:'Главная',run:()=>openHome()},
  {k:'Вид',t:'Режим чтения: только текст',run:()=>readingMode()},
  {k:'Словарь',t:'Словарь терминов: определения с поиском',run:()=>openGlossary()},
  {k:'Опыт',t:'Ссылка на этот опыт: симуляция с текущими параметрами',run:()=>shareExperiment()},
  {k:'Урок',t:'Режим урока: тема слайдами рядом со сценой',run:()=>startLesson()},
  {k:'Мой путь',t:'Мой путь: что сегодня',hint:'Ctrl+M',run:()=>openPath('today')},
  {k:'Мой путь',t:'Карта тем и предпосылок',run:()=>openPath('map')},
  {k:'Мой путь',t:'Диагностика по всему курсу',run:()=>openPath('diag')},
  {k:'Мой путь',t:'Тренажёр навыков: ремонт типовых ошибок',run:()=>openPath('skills')},
  {k:'Мой путь',t:'От вопроса: почему небо голубое и другие',run:()=>openPath('ask')},
  {k:'Вычислитель',t:'Вычислитель: счёт с единицами', hint:'Ctrl+E', run:()=>openCalc({tab:'expr'})},
  {k:'Вычислитель',t:'Решить формулу курса относительно величины', run:()=>openCalc({tab:'form'})},
  {k:'Симуляция',t:'Пуск / пауза',       hint:'Space', run:()=>$('#btn-play').click()},
  {k:'Симуляция',t:'Сбросить симуляцию', hint:'R',     run:()=>$('#btn-reset').click()},
  {k:'Симуляция',t:'Вписать вид',        hint:'0',     run:fitView},
  {k:'Симуляция',t:'Ускорить время',     hint:']',     run:()=>stepSpeed(1)},
  {k:'Симуляция',t:'Замедлить время',    hint:'[',     run:()=>stepSpeed(-1)},
  {k:'Симуляция',t:'Снимок кадра (PNG)', run:()=>$('#mi-png').click()},
  {k:'Симуляция',t:'Скомпилировать график (PNG/SVG)', run:()=>openPlotCompile()},
  {k:'Симуляция',t:'Записать видео (WebM)', run:()=>$('#mi-rec').click()},
  {k:'Симуляция',t:'Сохранить параметры как набор', run:()=>$('#mi-save').click()},
  {k:'Симуляция',t:'Снимок для сравнения', hint:'Ctrl+D', run:()=>takeSnapshot()},
  {k:'Симуляция',t:'Скопировать все показания', run:()=>copyReadouts()},
  {k:'Симуляция',t:'Скопировать параметры', run:()=>copyParams()},
  {k:'Вид',t:'Режим окна: следующий', hint:'F11', run:()=>cycleWindowMode()},
  {k:'Вид',t:'Во весь экран (браузер)', run:()=>toggleFullscreen()},
  {k:'Вид',t:'Симуляция во весь экран', hint:'F', run:()=>$('#btn-simfull').click()},
  {k:'Данные',t:'Лаборатория: точки, таблица и прямая', run:()=>openLab()},
  {k:'Сцена',t:'Стробоскоп: вкл/выкл', run:()=>toggleLayer('strobe')},
  {k:'Сцена',t:'Призрак прошлого прогона: вкл/выкл', run:()=>toggleLayer('ghost')},
  {k:'Сцена',t:'Камера за телом: вкл/выкл', run:()=>toggleLayer('follow')},
  {k:'Сцена',t:'Легенда сил: вкл/выкл', run:()=>toggleLayer('forceLegend')},
  {k:'Вид',t:'Скрыть/показать симуляцию', hint:'H', run:()=>$('#btn-simhide').click()},
  {k:'Вид',t:'Скрыть/показать панель тем', hint:'Tab', run:()=>$('#btn-rail').click()},
  {k:'Вид',t:'Светлая тема',  run:()=>prefSet('theme','light')},
  {k:'Вид',t:'Тёмная тема',   run:()=>prefSet('theme','dark')},
  {k:'Вид',t:'Тема как в системе', run:()=>prefSet('theme','auto')},
  {k:'Вид',t:'Спокойный режим: убрать числа со сцены', run:()=>prefSet('nums',!prefGet('nums'))},
  {k:'Вид',t:'Показать/скрыть сетку', run:()=>prefSet('grid',!prefGet('grid'))},
  {k:'Вид',t:'Показать/скрыть графики', run:()=>prefSet('graphs',!prefGet('graphs'))},
  {k:'Инструмент',t:'Перемещение', hint:'V', run:()=>setTool('pan')},
  {k:'Инструмент',t:'Выделение: выбрать и двигать нарисованное', hint:'Q', run:()=>setTool('select')},
  {k:'Открыть',t:'Доска: нарисовать задачу и оживить', run:()=>{ if(typeof openBoard==='function') openBoard(); }},
  {k:'Инструмент',t:'Карандаш', hint:'P', run:()=>setTool('pencil')},
  {k:'Инструмент',t:'Линейка', hint:'L', run:()=>setTool('ruler')},
  {k:'Инструмент',t:'Линейка с выносками', hint:'D', run:()=>rulerWithLeaders()},
  {k:'Инструмент',t:'Линейка вектором (со стрелкой)', hint:'Y', run:()=>asVector()},
  {k:'Инструмент',t:'Окружность', hint:'C', run:()=>setTool('circle')},
  {k:'Инструмент',t:'Площадь многоугольника', hint:'Shift+A', run:()=>setTool('area')},
  {k:'Инструмент',t:'Заметка на сцене', hint:'N', run:()=>setTool('note')},
  {k:'Инструмент',t:'Координаты под курсором', hint:'K', run:()=>$('#btn-coords').click()},
  {k:'Инструмент',t:'Стереть все пометки', run:()=>$('#btn-clear').click()},
  {k:'Симуляция',t:'Все параметры — по умолчанию', run:()=>$('#btn-pdefaults').click()},
  {k:'Симуляция',t:'Случайные параметры', run:()=>$('#btn-prand').click()},
  {k:'Симуляция',t:'В избранное / убрать', hint:'J', run:()=>toggleFav(S.active)},
  {k:'Время',t:'Зациклить проигрывание', hint:'Ctrl+L', run:()=>$('#tl-loop').click()},
  {k:'Время',t:'Шаг назад', hint:',', run:()=>$('#tl-prev').click()},
  {k:'Время',t:'Шаг вперёд', hint:'.', run:()=>$('#tl-next').click()},
  {k:'Время',t:'Вернуться к живому расчёту', hint:'`', run:()=>scrubLive()},
  {k:'Вид',t:'Сбросить расположение панелей', run:()=>resetPanels()},
  {k:'Прочее',t:'Настройки', hint:'Ctrl+,', run:()=>openPrefs()},
  {k:'Прочее',t:'Горячие клавиши', run:()=>openPrefs('keys')},
  {k:'Прочее',t:'Сохранить все данные в файл', run:()=>{ openPrefs('data'); setTimeout(()=>$('#pref-export')&&$('#pref-export').click(),120); }},
  {k:'Прочее',t:'Данные и настройки', run:()=>{ openPrefs('data'); }},
  {k:'Учителю',t:'Собрать контрольную в нескольких вариантах', run:()=>openTeacher()},
  {k:'Учителю',t:'Печать контрольной и листа ответов', run:()=>openTeacher()}
];
let cmdkSel=0, cmdkItems=[];
function cmdkOpen(prefix){
  const el=$('#cmdk'); if(!el) return;
  hideSceneToast();
  el.classList.remove('hidden');
  const inp=$('#cmdk-inp');
  inp.value=prefix||''; cmdkSel=0; cmdkRender();
  setTimeout(()=>{ inp.focus(); inp.setSelectionRange(inp.value.length,inp.value.length); },20);
}
function cmdkClose(){ $('#cmdk').classList.add('hidden'); }
function cmdkSource(){
  const q=($('#cmdk-inp').value||'');
  const onlyCmd=q.startsWith('>');
  const s=(onlyCmd?q.slice(1):q).trim().toLowerCase();
  let list=[];
  if(!onlyCmd){
    // недавние темы — первыми при пустом запросе
    if(!s){
      for(const id of (S.favs||[])){
        if(SIMS[id]) list.push({k:'Избранное',t:SIMS[id].title,hint:'симуляция',run:()=>openSim(id)});
      }
      for(const id of (S.recent||[]).slice(0,5)){
        const t=ALL.find(x=>x.id===id);
        if(t) list.push({k:'Недавнее',t:t.title,hint:t.section,run:()=>openTopic(t.id)});
      }
    }
    for(const t of ALL)
      list.push({k:'Тема',t:t.title,hint:t.section,sub:(t.theory||'').slice(0,400),run:()=>openTopic(t.id)});
    for(const id of Object.keys(SIMS))
      list.push({k:'Симуляция',t:SIMS[id].title,hint:'открыть',run:()=>openSim(id)});
    if(hasTechniques()) for(const id of Object.keys(TECHNIQUES))
      list.push({k:'Приём',t:TECHNIQUES[id].name_,hint:'приём вывода',
                 sub:TECHNIQUES[id].whatIs.replace(/\$[^$]*\$/g,' '),run:()=>openTechnique(id,null,null)});
    if(typeof GLOSSARY!=='undefined') GLOSSARY.forEach((g,i)=>
      list.push({k:'Термин',t:g.term,hint:'определение',sub:g.definition.replace(/\$[^$]*\$/g,' '),run:()=>termCard(i,null)}));
    for(const pr of PREFS)
      list.push({k:'Настройка',t:pr.name,hint:(PREF_CATS.find(c=>c.id===pr.cat)||{}).name||'',
                 sub:pr.desc,run:()=>openPrefs(pr.cat)});
  }
  list=list.concat(CMDS);
  /* Без запроса показываем весь список команд (он прокручивается): при
     жёстком срезе в 40 записей последние команды были недостижимы. */
  if(!s) return list.slice(0,200);
  // нечёткий поиск: все буквы запроса встречаются по порядку
  const score=(txt)=>{
    const l=txt.toLowerCase();
    const i=l.indexOf(s);
    if(i>=0) return 100-i;
    let pos=-1;
    for(const ch of s){ pos=l.indexOf(ch,pos+1); if(pos<0) return -1; }
    return 30;
  };
  return list.map(it=>{
    let sc=score(it.t);
    if(sc<0&&it.sub) sc=score(it.sub)>0?10:-1;
    if(sc<0&&it.k) sc=score(it.k)>0?5:-1;
    return {it,sc};
  }).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc).slice(0,60).map(x=>x.it);
}
function cmdkRender(){
  const box=$('#cmdk-list'); if(!box) return;
  cmdkItems=cmdkSource();
  if(!cmdkItems.length){ box.innerHTML='<div class="cmdk-empty">Ничего не найдено</div>'; return; }
  cmdkSel=clamp(cmdkSel,0,cmdkItems.length-1);
  box.innerHTML=cmdkItems.map((it,i)=>
    `<button class="cmdk-item${i===cmdkSel?' sel':''}" data-i="${i}">
       <span class="k">${it.k}</span><span class="t">${esc(it.t)}</span>
       ${it.hint?`<span class="h">${esc(it.hint)}</span>`:''}</button>`).join('');
  box.querySelectorAll('.cmdk-item').forEach(b=>{
    b.onclick=()=>cmdkRun(+b.dataset.i);
    b.onmousemove=()=>{ if(cmdkSel!==+b.dataset.i){ cmdkSel=+b.dataset.i;
      box.querySelectorAll('.cmdk-item').forEach(x=>x.classList.toggle('sel',x===b)); } };
  });
  const sel=box.querySelector('.sel'); if(sel) sel.scrollIntoView({block:'nearest'});
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function cmdkRun(i){
  const it=cmdkItems[i]; if(!it) return;
  cmdkClose();
  try{ it.run(); }catch(e){ toast('Не удалось выполнить: '+e.message); }
}
if($('#cmdk-inp')){
  $('#cmdk-inp').addEventListener('input',()=>{ cmdkSel=0; cmdkRender(); });
  $('#cmdk-inp').addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='ArrowDown'){ e.preventDefault(); cmdkSel++; cmdkRender(); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); cmdkSel--; cmdkRender(); }
    else if(e.key==='Enter'){ e.preventDefault(); cmdkRun(cmdkSel); }
    else if(e.key==='Escape'){ e.preventDefault(); cmdkClose(); }
  });
  $('#cmdk').addEventListener('click',e=>{ if(e.target.id==='cmdk') cmdkClose(); });
}

/* ================= УДОБСТВА: снимок, копирование, полный экран ============ */
function takeSnapshot(){
  const a=A(); if(!a){ toast('Сначала откройте симуляцию'); return; }
  S.snapshot={sim:S.active,t:a.state.t,
    rows:a.def.readouts(a.state,a.params).filter(r=>typeof r[1]==='number'&&isFinite(r[1]))};
  $('#cmpbox').classList.remove('hidden');
  updateCompare();
  toast('Снимок сделан: показания сравниваются с текущими');
}
function updateCompare(){
  const box=$('#cmpbox'); if(!box||box.classList.contains('hidden')) return;
  const a=A(), snap=S.snapshot;
  if(!a||!snap||snap.sim!==S.active){
    $('#cmp-body').innerHTML='<div style="color:var(--ink-3)">Снимок сделан в другой симуляции.</div>';
    return;
  }
  const now=a.def.readouts(a.state,a.params);
  const rows=snap.rows.map(([l,v0])=>{
    const cur=now.find(r=>r[0]===l);
    if(!cur||typeof cur[1]!=='number'||!isFinite(cur[1])) return '';
    const d=cur[1]-v0;
    const cls=Math.abs(d)<1e-9?'':(d>0?'up':'dn');
    const sign=d>0?'+':'';
    return `<div class="cmp-row"><span>${esc(l)}</span>
      <span class="d ${cls}">${sign}${fmt(d)}</span></div>`;
  }).join('');
  $('#cmp-body').innerHTML=`<div class="cmp-row" style="color:var(--ink-3)">
      <span>снимок при t</span><span>${snap.t.toFixed(2)} с</span></div>`+rows;
}
if($('#energy-close')) $('#energy-close').onclick=()=>{
  const a=A(); if(!a) return;
  const flag=a.def.params.some(q=>q.key==='bars');
  if(flag){ a.params.bars=false; try{ renderParams(); }catch(_){} }
  else prefSet('energy',false);
  $('#energybox').classList.add('hidden');
  toast(flag?'Диаграмма энергии скрыта — вернуть её можно флажком в параметрах':'Диаграмма энергии скрыта — вернуть её можно в настройках сцены');
};
if($('#cmp-close')) $('#cmp-close').onclick=()=>{ $('#cmpbox').classList.add('hidden'); S.snapshot=null; };

function copyReadouts(){
  const a=A(); if(!a){ toast('Сначала откройте симуляцию'); return; }
  const txt=a.def.title+'\n'+a.def.readouts(a.state,a.params)
    .map(([l,v,u])=>`${l}\t${typeof v==='number'?fmt(v):v}\t${u||''}`).join('\n');
  toast(copyText(txt)?'Показания скопированы':'Не удалось скопировать');
}
function copyParams(){
  const a=A(); if(!a){ toast('Сначала откройте симуляцию'); return; }
  const txt=a.def.params.filter(q=>q.type!=='group')
    .map(q=>`${q.label}\t${a.params[q.key]}\t${q.unit||''}`).join('\n');
  toast(copyText(a.def.title+'\n'+txt)?'Параметры скопированы':'Не удалось скопировать');
}
function toggleFullscreen(){
  try{
    if(document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }catch(_){ toast('Полноэкранный режим недоступен'); }
}

/* ======================= РЕЖИМ ОКНА =======================
   Три состояния: обычное окно, весь экран и «весь экран в окне» (окно во
   весь экран, но без рамки и поверх панели задач — так удобно показывать
   с проектора: не выкидывает из приложения по Alt+Tab).

   В упаковке .exe этим управляет сама оболочка — она подставляет
   window.physimShell (см. packaging/windows/preload.js). В браузере
   настоящего управления окном нет: браузер даёт только полноэкранный режим,
   поэтому «в окне» и «весь экран в окне» там означают одно и то же —
   выйти из полноэкранного. Об этом честно сказано в описании настройки.

   init=true — вызов при запуске: тогда полноэкранный режим НЕ включаем,
   браузер всё равно отклонит его без действия пользователя. */
/* F11 перебирает три режима: окно → во весь экран → весь экран в окне.
   В браузере «весь экран в окне» неотличим от обычного окна (управления
   окном там нет), поэтому цикл сокращается до двух состояний — иначе одно
   нажатие из трёх выглядело бы так, будто клавиша не сработала. */
function cycleWindowMode(){
  const shell=!!(window.physimShell&&physimShell.setWindowMode);
  const ring=shell? ['window','full','fullwin'] : ['window','full'];
  const i=ring.indexOf(prefGet('winMode'));
  const next=ring[(i+1)%ring.length];
  prefSet('winMode',next);
  toast('Режим окна: '+({window:'в окне',full:'во весь экран',fullwin:'весь экран в окне'})[next]);
}
/* applySettings зовёт эту функцию при ЛЮБОЙ смене настройки. Раньше она
   каждый раз приводила окно к сохранённому режиму, и стоило в полноэкранном
   режиме (кнопка, F11 браузера) переключить, например, «Школа | Вуз» —
   сохранённое «в окне» выкидывало из полного экрана. Теперь режим
   применяется, только когда изменилась сама настройка winMode. */
let _windowMode=null;
function applyWindowMode(init){
  const m=prefGet('winMode')||'window';
  if(m===_windowMode) return;
  _windowMode=m;
  if(window.physimShell && physimShell.setWindowMode){
    try{ physimShell.setWindowMode(m); }catch(_){}
    return;
  }
  if(init) return;
  try{
    if(m==='full' && !document.fullscreenElement) document.documentElement.requestFullscreen();
    else if(m!=='full' && document.fullscreenElement) document.exitFullscreen();
  }catch(_){ toast('Полноэкранный режим недоступен'); }
}

initFloatingPanels();


