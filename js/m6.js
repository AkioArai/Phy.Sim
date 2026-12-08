/* ===================== ТЕЛЕФОН 6.0: ЭКРАН СИМУЛЯЦИИ =====================
   Сцена — во весь экран, и больше ничего не выезжает на неё снизу.
     Шапка: [конспект] [симуляция ▾ — в рамке] [параметры] [⋮]
     Низ:   шкала времени · показания · кнопки
            отменить, повторить, скорость, пуск/стоп, сброс, инструменты, ещё
   Конспект и задачи — отдельной страницей (кнопка слева), параметры и
   графики — тоже отдельной страницей во весь экран (кнопка справа). Лист с
   тремя положениями, в котором всё это теснилось над сценой, на телефоне
   больше не открывается.
   Шкала времени и строка показаний — те же элементы, что и раньше: их не
   копируем, а переносим в нижнюю панель, поэтому все обработчики и
   обновления продолжают работать. На компьютере они возвращаются на место. */
const M6={places:new Map(), pageOf:''};
const ICONS6={
  notesText:'<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12h7M9 15.5h7M9 19h4"/>',
  parameters:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="9" cy="17" r="2.3"/>',
  undoOne:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  повтор:'<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  resetOne:'<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
  карандаш:'<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
  moreOf:'<circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  play:'<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  stopAt:'<rect x="7" y="5.5" width="3.6" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1" fill="currentColor" stroke="none"/>',
  closeIt:'<path d="M6 6l12 12M18 6L6 18"/>',
  frame:'<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><circle cx="12" cy="12" r="3"/>'
};
const svg6=(p,clOf)=>`<svg viewBox="0 0 24 24"${clOf?` class="${clOf}"`:''} aria-hidden="true">${p}</svg>`;

function m6Build(){
  if(document.getElementById('m6dock')) return;
  const sp=document.getElementById('simpane'), head=sp&&sp.querySelector('.simhead'); if(!head) return;
  // шапка: конспект слева, параметры справа
  const notesText=document.createElement('button');
  notesText.className='iconbtn m6-only'; notesText.id='m6-notes'; notesText.title='Конспект и задачи';
  notesText.innerHTML=svg6(ICONS6.notesText);
  head.insertBefore(notesText,head.firstChild);
  const params_=document.createElement('button');
  params_.className='iconbtn m6-only'; params_.id='m6-params'; params_.title='Параметры и графики';
  params_.innerHTML=svg6(ICONS6.parameters);
  const menu=document.getElementById('m-menu');
  head.insertBefore(params_,menu||null);
  notesText.onclick=()=>{ m6Page(''); closeSimMobile(); try{ syncMbar(); }catch(_){} };
  params_.onclick=()=>m6Page('params');
  // нижняя панель
  const d=document.createElement('div'); d.id='m6dock'; d.className='m6dock m6-only';
  d.innerHTML=`<div class="m6-tl" id="m6-tl"></div><div class="m6-ro" id="m6-ro"></div>
    <div class="m6-row">
      <button class="m6b" id="m6-undo" title="Отменить">${svg6(ICONS6.undoOne)}</button>
      <button class="m6b" id="m6-redo" title="Повторить">${svg6(ICONS6.повтор)}</button>
      <button class="m6b m6-speed" id="m6-speed" title="Скорость времени">1×</button>
      <button class="m6-play" id="m6-play" title="Пуск / стоп">${svg6(ICONS6.play,'m6-ip')}${svg6(ICONS6.stopAt,'m6-is')}</button>
      <button class="m6b" id="m6-reset" title="Сбросить">${svg6(ICONS6.resetOne)}</button>
      <button class="m6b" id="m6-tools" title="Инструменты">${svg6(ICONS6.карандаш)}</button>
      <button class="m6b" id="m6-more" title="Масштаб и кадры" aria-label="Масштаб и кадры">${svg6(ICONS6.frame)}</button>
    </div>`;
  sp.appendChild(d);
  const $6=id=>document.getElementById(id);
  $6('m6-undo').onclick=()=>{ try{ globalUndo(); }catch(_){} };
  $6('m6-redo').onclick=()=>{ try{ redo(); }catch(_){} };
  /* Пуск и стоп — одна кнопка. Стоп только останавливает время: сцена
     остаётся там, где была, сбрасывает её отдельная кнопка. */
  $6('m6-play').onclick=()=>{ const b=document.getElementById('btn-play'); if(b) b.click(); m6Refresh(); };
  $6('m6-reset').onclick=()=>{ const b=document.getElementById('btn-reset'); if(b) b.click(); };
  $6('m6-speed').onclick=e=>{ e.stopPropagation(); m6Card('speed'); };
  $6('m6-tools').onclick=e=>{ e.stopPropagation(); m6Card('tools'); };
  $6('m6-more').onclick=e=>{ e.stopPropagation(); m6Card('more'); };
  // страница параметров: шапка с вкладками поверх #simbottom
  const sb=document.getElementById('simbottom');
  if(sb&&!document.getElementById('m6-phead')){
    const h=document.createElement('div'); h.id='m6-phead'; h.className='m6-phead m6-only';
    h.innerHTML=`<button class="iconbtn" id="m6-pclose" title="Вернуться к сцене">${svg6(ICONS6.closeIt)}</button>
      <div class="m6-seg" role="tablist"><button data-p="params" class="on">Параметры</button><button data-p="graphs">Графики</button></div>`;
    sb.insertBefore(h,sb.firstChild);
    h.querySelector('#m6-pclose').onclick=()=>m6Page('');
    h.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>m6Page(b.dataset.p));
  }
  // карточка над нижней панелью: скорость, инструменты, «ещё»
  const k=document.createElement('div'); k.id='m6card'; k.className='m6card hidden'; k.setAttribute('role','dialog');
  document.body.appendChild(k);
  document.addEventListener('pointerdown',e=>{ if(!k.classList.contains('hidden')&&!k.contains(e.target)&&!e.target.closest('#m6dock')) m6Card(null); },true);
  setInterval(m6Refresh,300);
}

/* Переносим шкалу времени и показания в нижнюю панель и обратно. */
function m6Place(){
  const needed_=isNarrow();
  document.documentElement.dataset.m6=needed_?'1':'0';
  for(const [id,whereTo] of [['timeline','m6-tl'],['msheet-ro','m6-ro']]){
    const el=document.getElementById(id), box=document.getElementById(whereTo); if(!el||!box) continue;
    if(needed_){ if(el.parentNode!==box){ M6.places.set(id,{p:el.parentNode,n:el.nextSibling}); box.appendChild(el); } }
    else { const m=M6.places.get(id); if(m&&el.parentNode===box){ m.p.insertBefore(el,m.n&&m.n.parentNode===m.p?m.n:null); } }
  }
  if(!needed_) m6Page('');
  // лист с тремя положениями на телефоне больше не открывается: всегда «край»
  if(needed_&&document.documentElement.dataset.detent!=='peek'){ document.documentElement.dataset.detent='peek'; try{ syncSheet(); }catch(_){} }
}
function m6Refresh(){
  if(!isNarrow()) return;
  const sp=document.getElementById('m6-speed'); if(sp){ const v=S.speed; sp.textContent=(v>=1?(Number.isInteger(v)?v:v.toFixed(1)):v)+'×'; }
  const pl=document.getElementById('m6-play'); if(pl) pl.classList.toggle('on',!!S.playing);
  const tl=document.getElementById('m6-tools'); if(tl) tl.classList.toggle('on',!!(S.tool&&S.tool!=='pan'));
}

/* ---- страницы: параметры и графики во весь экран ---- */
function m6Page(which){
  M6.pageOf=which||'';
  const root=document.documentElement;
  if(M6.pageOf) root.dataset.m6p=M6.pageOf; else delete root.dataset.m6p;
  document.querySelectorAll('#m6-phead [data-p]').forEach(b=>b.classList.toggle('on',b.dataset.p===M6.pageOf));
  m6Card(null);
  if(M6.pageOf==='params'){ try{ renderParams(); }catch(_){} const sb=document.getElementById('simbottom'); if(sb) sb.scrollTop=0; }
  if(M6.pageOf==='graphs') requestAnimationFrame(()=>{ try{ buildGraphs(); drawGraphs(); }catch(_){} });
  if(!M6.pageOf) requestAnimationFrame(()=>{ try{ resize(); }catch(_){} });
}

/* ---- карточки над нижней панелью ---- */
function m6Card(whatIs){
  const k=document.getElementById('m6card'); if(!k) return;
  if(!whatIs||k.dataset.what===whatIs&&!k.classList.contains('hidden')){ k.classList.add('hidden'); k.dataset.what=''; return; }
  k.dataset.what=whatIs;
  if(whatIs==='speed'){
    const P_=[0.1,0.25,0.5,1,2,4,8,16];
    k.innerHTML=`<div class="m6c-h">Скорость времени</div>
      <div class="m6c-step"><button data-d="-1" aria-label="Медленнее">«</button><b>${(document.getElementById('m6-speed')||{}).textContent||'1×'}</b><button data-d="1" aria-label="Быстрее">»</button></div>
      <div class="m6c-chips">${P_.map(v=>`<button data-v="${v}" class="${Math.abs(v-S.speed)<1e-9?'on':''}">${v}×</button>`).join('')}</div>`;
    k.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{ try{ stepSpeed(+b.dataset.d); }catch(_){} m6Refresh(); k.dataset.what=''; m6Card('speed'); });
    k.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{ setSpeed(+b.dataset.v); m6Refresh(); m6Card(null); });
  } else if(whatIs==='tools'){
    m6Tools(k);
  } else {
    /* «Ещё» — то, что на компьютере стоит в нижней строке и не вошло в
       панель: масштаб, вписывание, покадровый шаг, повтор, живой расчёт. */
    const z=(document.getElementById('zoomval')||{}).value||'100%';
    k.innerHTML=`<div class="m6c-h">Масштаб и кадры</div>
      <div class="m6c-step"><button id="m6z-out" aria-label="Отдалить">−</button><b>${z}</b><button id="m6z-in" aria-label="Приблизить">+</button></div>
      <div class="m6c-grid">
        <button id="m6-fit">${svg6('<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M9 12h6"/>')}<span>Вписать</span></button>
        <button id="m6-prev">${svg6('<path d="M15 5l-7 7 7 7M6 5v14"/>')}<span>Кадр назад</span></button>
        <button id="m6-next">${svg6('<path d="M9 5l7 7-7 7M18 5v14"/>')}<span>Кадр вперёд</span></button>
        <button id="m6-loop" class="${S.loop?'on':''}">${svg6('<path d="M4 10a5 5 0 0 1 5-5h9m0 0-3-3m3 3-3 3M20 14a5 5 0 0 1-5 5H6m0 0 3 3m-3-3 3-3"/>')}<span>По кругу</span></button>
      </div>`;
    const click2=(id,f)=>{ const b=k.querySelector('#'+id); if(b) b.onclick=f; };
    const via=id=>()=>{ const b=document.getElementById(id); if(b) b.click(); k.dataset.what=''; m6Card('more'); };
    click2('m6z-out',via('btn-zout')); click2('m6z-in',via('btn-zin'));
    click2('m6-fit',()=>{ try{ fitView(); }catch(_){} m6Card(null); });
    click2('m6-prev',via('tl-prev')); click2('m6-next',via('tl-next')); click2('m6-loop',via('tl-loop'));
  }
  k.classList.remove('hidden');
}

/* Инструменты — сеткой по группам, крупными плитками. Сами кнопки те же,
   что в левой панели компьютера: нажатие здесь включает тот же инструмент. */
function m6Tools(k){
  const q=sel=>Array.from(document.querySelectorAll(sel));
  const caption_=t=>{ let x=String(t.title||t.textContent||'').replace(/\s*\([^)]*\)$/,'').split(/\s*[:—]\s+/)[0].trim();
    if(x.length>14) x=x.split(/\s+(?:от|с|со|на|по|для|в|из)\s+/)[0].trim(); return x; };
  const groups=[['Основные',q('#rail > .tool')],['Чертёж',q('#grp-classic .tool')],
    ['Сцена',['btn-snap','btn-coords','btn-clear'].map(i=>document.getElementById(i)).filter(Boolean)],
    ['Сборка',q('#simtools button')]].filter(g=>g[1].length);
  k.innerHTML=`<div class="m6c-h">Инструменты</div>`+groups.map(([name_,btnOf])=>`<div class="m6c-sub">${name_}</div>
    <div class="m6c-grid">${btnOf.map((b,i)=>`<button data-g="${name_}" data-i="${i}" class="${b.classList.contains('on')||b.getAttribute('aria-pressed')==='true'?'on':''}">${b.querySelector('svg')?b.querySelector('svg').outerHTML:''}<span>${esc(caption_(b))}</span></button>`).join('')}</div>`).join('');
  k.querySelectorAll('[data-g]').forEach(x=>x.onclick=()=>{
    const g=groups.find(g2=>g2[0]===x.dataset.g), b=g&&g[1][+x.dataset.i]; if(!b) return;
    if(b.dataset.tool) setTool(b.dataset.tool); else b.click();
    m6Card(null); m6Refresh();
  });
}

function attachM6(){
  m6Build(); m6Place(); m6Refresh();
  addEventListener('resize',()=>requestAnimationFrame(m6Place));
}
