/* =====================================================================
   РАСКЛАДКА 9.0 ДЛЯ КОМПЬЮТЕРА: «СТЕНД»
   =====================================================================
   Экран устроен как рабочий стол физика: слева раскрыт учебник, справа
   стоит прибор. Читать и крутить можно одновременно — в 8.0 конспект и
   параметры делили одну панель и переключались вкладками, и это мешало
   ровно в ту минуту, когда текст говорит «измените массу и посмотрите».

     • шапка — знак, «Содержание ▾» с текущей темой, поиск по курсу,
       «Мой путь», закладки, вычислитель, настройки;
     • содержание — дерево тем, выдвигается слева; на широком экране его
       можно оставить открытым, на узком оно ложится поверх и закрывается
       после выбора темы;
     • слева — конспект, справа — стенд: шапка с выбором сцены и
       инструментами в одну строку, сама сцена, под ней пульт (пуск, шаги,
       перемотка, скорость, масштаб), а ниже — дека в три колонки:
       параметры с ползунками, показания, графики. Показания больше не
       висят поверх рисунка.

   Тема без сцены (введение, итоги) открывается конспектом на всё окно.
   Узлы не пересоздаются, а переставляются: у кнопок остаются те же id и
   обработчики. «Колонки» в настройках возвращают всё на место. Телефон
   устроен по эскизу автора и меняет только облик. */
const B9={places:[], вкл:false};
function benchLayout(){ return document.documentElement.dataset.lay==='bench'; }
const sign9={
  chevron:'<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  tocList:'<svg viewBox="0 0 24 24"><path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10"/></svg>',
  cross:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
function btn9(id,clOf,html,title){ const b=document.createElement('button'); b.id=id; b.className=clOf; b.type='button';
  b.innerHTML=html; if(title) b.title=title; return b; }

function build9(){
  if(document.getElementById('b9-toc')) return;
  const brand=document.getElementById('tbrand');
  // «Содержание ▾» — раздел и тема
  const toc=btn9('b9-toc','b9-toc',`${sign9.tocList}<span class="b9-sec"></span><b class="b9-t"></b>${sign9.chevron}`,'Содержание курса (B)');
  brand.after(toc);
  // пульт под сценой: сюда переезжает строка управления
  const console_=document.createElement('div'); console_.id='b9-deck'; console_.className='b9-deck';
  console_.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  const tl=document.getElementById('timeline'); tl.parentNode.insertBefore(console_,tl);
  // шапка содержания — закрыть
  const sb=document.getElementById('sidebar');
  const shp=document.createElement('div'); shp.className='b9-tochead'; shp.id='b9-tochead';
  shp.innerHTML='<b id="b9-tocttl">Содержание</b><button class="b9-allt hidden" id="b9-allt" title="Показать все темы курса">все темы</button><span class="spacer"></span>';
  shp.append(btn9('b9-tocx','iconbtn',sign9.cross,'Закрыть содержание (B)'));
  sb.prepend(shp);
  attach9();
}

function attach9(){
  const contents=()=>{ if(typeof closeHome==='function') closeHome();
    if(typeof pathOpen==='function'&&pathOpen()&&typeof closePathPanel==='function') closePathPanel();
    // «Содержание» — всегда весь курс, даже если перед этим смотрели закладки
    const openState=!document.getElementById('sidebar').classList.contains('hidden');
    if(S.markMode){ bookmarkMode(false); if(openState){ mark9(); return; } }
    toggleSidebar(); LS.set('b9Toc',!document.getElementById('sidebar').classList.contains('hidden')); mark9();
    requestAnimationFrame(()=>{ try{ resize(); }catch(_){} }); };
  document.getElementById('b9-toc').onclick=e=>{ e.stopPropagation(); contents(); };
  const closeIt=()=>{ toggleSidebar(true); LS.set('b9Toc',false); if(S.markMode) bookmarkMode(false); mark9(); requestAnimationFrame(()=>{ try{ resize(); }catch(_){} }); };
  document.getElementById('b9-tocx').onclick=closeIt;
  document.getElementById('b9-allt').onclick=()=>bookmarkMode(false);
  // Esc закрывает содержание и закладки, если поверх ничего другого не открыто
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||!benchLayout()) return; const sb=document.getElementById('sidebar');
    if(!sb||sb.classList.contains('hidden')) return;
    if(document.querySelector('.modal-bg:not(.hidden),.cmdk:not(.hidden),#prefs:not(.hidden),#workshop:not(.hidden)')) return;
    if(e.target&&e.target.closest&&e.target.closest('input,textarea,select')&&e.target.id!=='search') return;
    e.preventDefault(); closeIt();
  });
  // на узком экране содержание лежит поверх: щелчок мимо закрывает
  document.addEventListener('pointerdown',e=>{
    if(!benchLayout()||!overlay9()) return; const sb=document.getElementById('sidebar');
    if(sb&&!sb.classList.contains('hidden')&&!e.target.closest('#sidebar,#b9-toc,#tab-marks,#tab-topics,.pop,.modal-bg,.cmdk,.prefs')){ toggleSidebar(true); mark9(); }
  },true);
  const closing=document.getElementById('tab-marks');
  // обработчик в app.js уже переключил режим: открыть панель с закладками или закрыть её
  // закрыв закладки, возвращаем панель как была: на широком экране содержание обычно открыто
  let prevOpen=false;
  if(closing) closing.addEventListener('click',()=>{ if(!benchLayout()) return; const sb=document.getElementById('sidebar');
    if(S.markMode){ prevOpen=!sb.classList.contains('hidden')&&!overlay9(); toggleSidebar(false); }
    else toggleSidebar(!prevOpen);
    mark9(); requestAnimationFrame(()=>{ try{ resize(); }catch(_){} }); });
  const course=document.getElementById('tab-topics');
  if(course) course.addEventListener('click',()=>{ if(benchLayout()){ toggleSidebar(false); mark9(); } });
  document.getElementById('rail').addEventListener('click',()=>{ if(benchLayout()) setTimeout(mark9,0); });
}
/* содержание поверх конспекта, а не рядом: окно уже 1600 px — иначе
   стенду остаётся меньше половины экрана */
function overlay9(){ return innerWidth<1600; }

function width9(){
  const c=document.getElementById('content'); if(!c) return;
  const w=LS.get('b9NotesW',null), by=Math.round(clamp(innerWidth*0.36,380,640));
  c.style.setProperty('--b9-nw',Math.round(clamp(w||by,340,Math.max(340,innerWidth-560)))+'px');
}

function mark9(){
  const app=document.getElementById('app'); if(!app||!document.getElementById('b9-toc')) return;
  const sp=document.getElementById('simpane');
  app.classList.toggle('b9-read',!S.active||sp.classList.contains('hidden'));
  app.classList.toggle('b9-over',overlay9());
  /* узкий стенд: три колонки деки не помещаются — она становится одной
     прокручиваемой лентой (параметры, показания, графики друг под другом) */
  const w=sp.getBoundingClientRect().width;
  if(w>0) app.classList.toggle('b9-tight',w<860);
  const t=S.topic, toc=document.getElementById('b9-toc');
  if(toc&&t){ const sec=typeof topicSection==='function'?topicSection(t):null;
    toc.querySelector('.b9-sec').textContent=sec?sec.title:(t.section||'');
    toc.querySelector('.b9-t').textContent=(t.ch&&t.kind!=='recap'?t.ch+' · ':'')+t.title; }
  const shown=!document.getElementById('sidebar').classList.contains('hidden');
  const caption=document.getElementById('b9-tocttl'), all=document.getElementById('b9-allt');
  if(caption) caption.textContent=S.markMode?'Закладки':'Содержание';
  if(all) all.classList.toggle('hidden',!S.markMode);
  const kz=document.getElementById('tab-marks'); if(kz) kz.classList.toggle('on',S.markMode&&shown);
  if(toc){ toc.classList.toggle('on',shown); toc.setAttribute('aria-expanded',String(shown)); }
}

/* ---- перестановка узлов: туда и обратно ---- */
function rearrange9(on_){
  if(on_){
    const take=(el,whereTo,before_)=>{ if(!el||!whereTo) return; B9.places.push([el,el.parentNode,el.nextSibling]);
      whereTo.insertBefore(el,before_||null); };
    const tb=document.querySelector('.topbar');
    const sh=document.querySelector('#simpane .simhead');
    take(document.getElementById('rail'),sh,document.getElementById('clock'));
    /* меню сцены и «во весь экран» — в шапке самой сцены, а не в
       общей панели: они про сцену, и на главной им нечего делать.
       Настройки — последней кнопкой общей панели. */
    take(document.getElementById('btn-simmenu'),sh,null);
    take(document.getElementById('btn-simfull'),sh,null);
    take(document.getElementById('btn-settings'),tb,null);
    const console_=document.getElementById('b9-deck');
    take(document.querySelector('.statusbar'),console_,null);
    take(document.getElementById('timeline'),console_,null);
    const bottomPart=document.getElementById('simbottom');
    take(document.getElementById('hud'),bottomPart,document.getElementById('gbox'));
  } else {
    while(B9.places.length){ const [el,parent2,traceOf]=B9.places.pop(); parent2.insertBefore(el,traceOf&&traceOf.parentNode===parent2?traceOf:null); }
  }
}

/* Включить или выключить раскладку по виду интерфейса и настройке. */
function updateLayout(){
  const root=document.documentElement;
  const needed_=root.dataset.ui==='desktop'&&(typeof prefGet!=='function'||prefGet('deskLayout')!=='classic');
  root.dataset.lay=needed_?'bench':'classic';
  if(!document.getElementById('b9-toc')) return;
  if(needed_===B9.вкл){ mark9(); return; }
  B9.вкл=needed_;
  const app=document.getElementById('app');
  rearrange9(needed_);
  if(needed_){
    app.classList.remove('mid');
    const sp=document.getElementById('simpane'); sp.style.flex=''; sp.style.width='';
    const bottomPart=document.getElementById('simbottom'); if(bottomPart){ bottomPart.classList.remove('collapsed'); }
    toggleSidebar(overlay9()||LS.get('b9Toc',innerWidth>=1600)===false);
    const hud=document.getElementById('hud'); if(hud){ hud.style.left=''; hud.style.top=''; hud.style.width=''; hud.style.height=''; }
    width9();
  } else {
    app.classList.remove('b9-read','b9-over');
    if(!(typeof isNarrow==='function'&&isNarrow())&&innerWidth>=1200) toggleSidebar(false);
  }
  mark9();
  try{ if(typeof renderParams==='function'&&A()) renderParams(); }catch(_){}
  requestAnimationFrame(()=>{ try{ resize(); if(typeof fitView==='function'&&A()) fitView(); }catch(_){} });
}

/* После выбора темы: содержание закрыть, если оно лежит поверх; подписи
   обновить. Тема без сцены открывается конспектом на всё окно. */
(function(){
  const old=window.openTopic;
  if(typeof old!=='function') return;
  window.openTopic=function(id){
    const r=old.apply(this,arguments);
    if(benchLayout()){
      if(overlay9()) toggleSidebar(true);
      else toggleSidebar(LS.get('b9Toc',innerWidth>=1600)===false);
      width9();
      requestAnimationFrame(()=>{ try{ resize(); }catch(_){} });
    }
    mark9();
    return r;
  };
  const scene_=window.openSim;
  if(typeof scene_==='function') window.openSim=function(){ const r=scene_.apply(this,arguments); mark9(); return r; };
})();
addEventListener('resize',()=>{ if(benchLayout()){ width9(); mark9(); } });
/* разделитель меняет ширину стенда без события resize */
if(window.ResizeObserver) try{ new ResizeObserver(()=>{ if(benchLayout()) mark9(); }).observe(document.getElementById('simpane')); }catch(_){}
build9();
updateLayout();
