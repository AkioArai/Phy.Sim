'use strict';
/* ======================= ПОВЕДЕНИЕ НА УЗКИХ ЭКРАНАХ =======================
   Телефон: конспект занимает всю ширину, симуляция открывается поверх него
   целиком и закрывается кнопкой «назад». При повороте экрана раскладка
   пересчитывается, а вид симуляции заново вписывается в новые пропорции. */
/* ================= РЕЖИМ ИНТЕРФЕЙСА =================
   Раньше телефонная раскладка включалась просто по ширине окна. Но узкое окно
   на компьютере — это всё ещё компьютер: там есть мышь, есть клавиатура, и
   плавающая панель с ящиком только мешают. Поэтому решаем по СПОСОБУ ВВОДА:
   телефон — это грубый указатель без наведения (палец) и узкий кадр. Плюс
   явный выбор в настройках, если автоматика не угадала. */
function uiMode(){
  const forced=prefGet('uiMode');
  if(forced==='mobile'||forced==='desktop') return forced;
  const coarse = matchMedia('(pointer:coarse)').matches;   // палец, а не мышь
  const noHover= matchMedia('(hover:none)').matches;       // навести курсор нечем
  /* Узкий экран — как было. Плюс низкий: телефон, повёрнутый в альбомную
     ориентацию, имеет ширину под 900 пикселей и раньше переключался в режим
     компьютера — с крошечными кнопками на 412 пикселях высоты. Порог 560 по
     высоте разделяет телефон на боку и планшет (у самого маленького iPad
     короткая сторона 744). */
  /* Высоту берём у ЭКРАНА, а не у окна. Экранная клавиатура на Android
     уменьшает окно: планшет боком при открытых настройках (поле поиска)
     проваливался ниже 560 px, считался телефоном на боку, раскладка
     переключалась — и конспект пропадал. Короткая сторона экрана от
     клавиатуры не зависит. */
  const screen_=window.screen&&screen.width&&screen.height ? Math.min(screen.width,screen.height) : innerHeight;
  const narrow = matchMedia('(max-width:900px)').matches || screen_<=560;
  const uaMob  = /Android|iPhone|iPad|iPod|IEMobile|Mobile Safari|Silk/i.test(navigator.userAgent||'');
  if(!((coarse&&noHover)||uaMob)) return 'desktop';
  /* Планшет: боком — компьютерная раскладка, стоя — телефонная, как бы
     широк он ни был. Раньше решала одна ширина, и iPad Pro или большой
     Android-планшет стоя получали «стенд» в узкую высокую колонку. */
  return (narrow || screenPortrait()) ? 'mobile' : 'desktop';
}
/* Ориентацию берём у экрана, а не у окна: экранная клавиатура делает окно
   планшета стоя «альбомным», и раскладка переключалась бы от каждого поля ввода. */
function screenPortrait(){
  /* Окно заметно выше, чем шире, — тоже стоя: клавиатура окно только укорачивает,
     а старые Safari на iPad не знают screen.orientation. */
  if(innerHeight>innerWidth*1.1) return true;
  try{ const t=screen.orientation&&screen.orientation.type; if(t) return /^portrait/.test(t); }catch(_){}
  if(typeof window.orientation==='number') return Math.abs(window.orientation)!==90;
  return false;
}
function applyUiMode(){
  const m=uiMode(), root=document.documentElement;
  /* Палец в компьютерной раскладке — это планшет боком. Раскладка та же,
     но цели крупнее, а то, что открывалось наведением, видно сразу. */
  const finger=matchMedia('(pointer:coarse)').matches;
  if((root.dataset.touch==='1')!==finger) root.dataset.touch=finger?'1':'0';
  if(root.dataset.ui===m) return false;
  root.dataset.ui=m;
  return true;                                             // режим сменился
}
applyUiMode();

function closeSimMobile(){
  mSheet(false);                          // на всякий случай закрываем шторку параметров
  $('#simpane').classList.add('hidden');
  $('#splitter').classList.add('hidden');
  $('#content').classList.add('wide');
  $('#app').classList.remove('simfull');
  /* Лист мог спрятать конспект инлайновым display, пока сцена была открыта.
     Любой путь закрытия сцены (кнопка «назад», «От вопроса», переход по
     теме) обязан вернуть экран чтения — иначе остаётся пустой белый экран. */
  try{ syncSheet(); }catch(_){}
  resize();
}
$$('#btn-simback').onclick=()=>{ closeSimMobile(); syncMbar(); };
/* Открыть сцену поверх конспекта (кнопка «открыть симуляцию» в шапке). */
function openSimMobile(){
  if(!S.active) return;
  $('#simpane').classList.remove('hidden');
  $('#splitter').classList.add('hidden');
  $('#content').classList.add('wide');
  requestAnimationFrame(()=>{ resize(); });
}

/* ===== Инструменты сцены на телефоне =====
   Левой панели на узком экране нет, поэтому её содержимое показываем списком
   в таком же попапе, как меню симуляции: те же кнопки, те же обработчики. */
/* ---- Список симуляций темы на телефоне ----
   <select> обрезал длинные названия на середине слова. Своя кнопка переносит
   название на вторую строку, а список открывает попапом с полными именами. */
let simPickIds=[];
function fillSimPick(sims){
  simPickIds=sims||[];
  const btn=$('#simpick');
  if(btn) btn.style.display=simPickIds.length?'':'none';
  paintSimPick();
  const box=$('#pop-sims-body'); if(!box) return;
  box.innerHTML='';
  simPickIds.forEach((id,i)=>{
    const b=document.createElement('button');
    b.className='item sp-row'+(id===S.active?' on':''); b.type='button';
    const full=SIMS[id]?SIMS[id].title:id, m=full.match(/^(.*?)(?:\s*[:—]\s+)(.+)$/);
    const e_=x=>String(x).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
    b.innerHTML=`<span class="sp-n">${i+1}</span><span class="sp-t"><b>${e_(m?m[1]:full)}</b>${m?`<small>${e_(m[2])}</small>`:''}</span>${id===S.active?'<span class="sp-on">открыта</span>':''}`;
    b.onclick=()=>{ $('#pop-sims').classList.add('hidden'); if(id!==S.active) openSim(id); };
    box.appendChild(b);
  });
}
/* В шапку телефона ставим короткое имя, в списке — полное. Почти все длинные
   названия построены как «Суть: подробности», «Суть — подробности» или
   «Суть: одно, другое и третье»; отрезав хвост, получаем осмысленное короткое
   имя вместо обрезка слова. Режем по одному разделителю за раз, пока имя не
   станет коротким: так «Импульс: соударение на плоскости и отдача» → «Импульс»,
   а «Затухающие колебания» остаётся целиком. */
function shortSimTitle(s,lim){
  s=String(s||'').trim(); lim=lim||22;
  if(s.length>lim) s=s.replace(/\s*\([^()]*\)\s*$/,'').trim();   // «(закон Гука)» — уточнение
  for(const re of [/\s*[:—]\s+/, /\s*,\s+/, /\s+и\s+/]){
    if(s.length<=lim) break;
    const cut=s.split(re)[0];
    if(cut.length>=6 && cut.length<s.length) s=cut;
  }
  return s;
}
/* Шапка на телефоне — ровно одна строка (каждый её пиксель отнят у сцены),
   поэтому имя не переносим, а ужимаем кегль под доступную ширину. Ниже 11 px
   не опускаемся: дальше уже нечитаемо — там срабатывает многоточие, а полное
   имя всегда есть в списке и в подсказке. */
function fitSimPick(){
  const t=$('#simpick-t'); if(!t||!t.offsetParent) return;
  for(const fs of [14,13,12.5,12,11.5,11]){
    t.style.setProperty('--simpick-fs',fs+'px');
    if(t.scrollWidth<=t.clientWidth+1) return;
  }
}
function paintSimPick(){
  const t=$('#simpick-t'); if(!t) return;
  const id=S.active||simPickIds[0];
  const full=id&&SIMS[id]?SIMS[id].title:'';
  t.textContent=shortSimTitle(full);
  const btn=$('#simpick'); if(btn) btn.title=full;   // полное имя — в подсказке
  fitSimPick();
}
/* Инструменты на телефоне. Раньше это был плоский список из двух десятков
   строк — на маленьком экране просто простыня текста, в которой ничего не
   найти. Теперь папки: столбик слева, по нажатию на папку её инструменты
   раскрываются вправо иконками, как в левой панели компьютера. */
function fillToolsPop(){
  const box=$('#pop-tools-body'); if(!box) return;
  box.innerHTML='';
  /* Подпись под иконкой — в две строки максимум, поэтому режем хвосты:
     сначала скобку с горячей клавишей, потом пояснение после «:» или тире,
     а из оставшегося — предложный хвост («Окружность от центра» →
     «Окружность», «Размерная линия с выносками» → «Размерная линия»). */
  const clean=t=>{
    let x=String(t||'').replace(/\s*\([^)]*\)$/,'').split(/\s*[:—]\s+/)[0].trim();
    if(x.length>15) x=x.split(/\s+(?:от|с|со|на|по|для|в|из)\s+/)[0].trim();
    return x;
  };
  const q=sel=>[...document.querySelectorAll(sel)];

  const folders=[
    {name:'Основные', icon:'<path d="m5 3 6 16 2.2-6.8L20 10z"/>',
     items:q('#rail > .tool')},
    {name:'Чертёж',   icon:'<path d="M4 20h4L20 8l-4-4L4 16z"/>',
     items:q('#grp-classic .tool')},
    {name:'Сцена',    icon:'<path d="M3 17c4 0 5-10 9-10s5 6 9 6" stroke-dasharray="2.5 2.5"/><circle cx="21" cy="13" r="1.6" fill="currentColor" stroke="none"/>',
     items:['btn-snap','btn-coords','btn-clear'].map(i=>$('#'+i)).filter(Boolean)},
    {name:'Сборка',   icon:'<path d="M14 6.5a3.5 3.5 0 1 0-4.6 3.3L4 15.2V20h4.8l5.4-5.4A3.5 3.5 0 0 0 14 6.5z"/>',
     items:q('#simtools button')},
  ].filter(f=>f.items.length);

  for(const f of folders){
    const row=document.createElement('div'); row.className='tf-row';
    const head=document.createElement('button');
    head.className='tf-folder'; head.type='button';
    head.innerHTML=`<svg viewBox="0 0 24 24">${f.icon}</svg><span>${f.name}</span>`;
    const body=document.createElement('div'); body.className='tf-items';
    for(const t of f.items){
      const b=document.createElement('button');
      b.className='tf-tool'+(t.classList.contains('on')?' on':'');
      b.type='button';
      b.innerHTML=(t.querySelector('svg')?t.querySelector('svg').outerHTML:'')
                 +`<i>${clean(t.title||t.textContent)}</i>`;
      b.onclick=()=>{
        if(t.dataset.tool) setTool(t.dataset.tool); else t.click();
        $('#pop-tools').classList.add('hidden');
      };
      body.appendChild(b);
    }
    /* Открыта всегда ровно одна папка: две раскрытые колонки не помещаются
       по ширине телефона. */
    head.onclick=e=>{ e.stopPropagation();
      const was=row.classList.contains('open');
      box.querySelectorAll('.tf-row').forEach(r=>r.classList.remove('open'));
      row.classList.toggle('open',!was); };
    row.appendChild(head); row.appendChild(body); box.appendChild(row);
  }
  if(folders.length) box.firstChild.classList.add('open');   // первая раскрыта сразу
}

/* ===== МОБИЛЬНОЕ УПРАВЛЕНИЕ: плавающий док + шторка параметров/графиков =====
   Кнопки дока проксируют на существующие обработчики — логика не дублируется. */
/* Шторка параметров стала вкладкой листа. Имя функции оставлено: её зовут
   из десятка мест (кнопка панели, аппаратная «назад», переход к конспекту),
   и все они по-прежнему означают «показать/убрать параметры». */
function mSheet(open){
  if(!isNarrow()) return;
  const now = sheetTab()==='params' && detent()!=='peek';
  const needed_ = open===undefined ? !now : !!open;
  if(needed_){ LS.set('sheetTab','params'); if(detent()==='peek') setDetent('half',true); }
  else setDetent('peek',true);
  syncSheet();
  requestAnimationFrame(()=>{ resize(); syncBottomInset(); });
}
$$('#msheet-close').onclick=()=>mSheet(false);
$$('#m-settings').onclick=()=>openPrefs();
$$('#m-cmdk').onclick=()=>cmdkOpen('');
popup($('#m-menu'),$('#pop-simmenu'));      // та же логика попапа, что и у кнопки в топбаре

/* Аппаратная кнопка «назад» в Android-упаковке (packaging/android).
   Оболочка спрашивает страницу, есть ли что закрыть; вернули false —
   она закрывает приложение. Порядок ровно обратный тому, как слои
   открывались: сначала самый верхний. В браузере функция просто не
   вызывается и ничему не мешает. */
window.physimBack=function(){
  const vis=sel=>{ const e=$(sel); return e && !e.classList.contains('hidden'); };
  const pop=[...document.querySelectorAll('.pop')].find(p=>!p.classList.contains('hidden'));
  if(pop){ pop.classList.add('hidden'); return true; }
  if(typeof boardOpen==='function'&&boardOpen()){ closeBoard(); return true; }
  if(vis('#cmdk')){ cmdkClose(); return true; }
  if(vis('#modal-kb')){ $('#modal-kb').classList.add('hidden'); return true; }
  if(vis('#prefs')){ closePrefs(); return true; }
  if(typeof workshopOpen==='function'&&workshopOpen()){ closeWorkshop(); return true; }
  const sb=$('#simbottom');
  if(sb && sb.classList.contains('msheet-open')){ mSheet(false); return true; }
  const side=$('#sidebar');
  if(side && side.classList.contains('open')){ drawer(false); return true; }
  if(isNarrow() && vis('#simpane')){
    closeSimMobile(); syncMbar(); return true;      // из сцены — обратно к конспекту
  }
  return false;
};

/* ================= РЕАЛЬНЫЙ ВИДИМЫЙ ЭКРАН ТЕЛЕФОНА =================
   Адресная строка браузера то выезжает, то прячется, и на телефоне это
   съедает заметную полосу сверху или снизу. Обычные 100vh про неё не знают:
   в Safari они считаются по экрану БЕЗ панелей, поэтому нижняя панель
   управления регулярно оказывалась наполовину под поисковой строкой.

   Поэтому берём размеры у visualViewport — это ровно та область, которую
   пользователь видит: --appvh идёт в высоту приложения, --vvbottom — сколько
   отъедено снизу (панель браузера или экранная клавиатура), и на эту величину
   приподнимается всё плавающее. */
function syncViewport(){
  const vv=window.visualViewport;
  const root=document.documentElement;
  const h = vv ? vv.height : window.innerHeight;
  root.style.setProperty('--appvh', h+'px');
  const hidden = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  root.style.setProperty('--vvbottom', Math.round(hidden)+'px');
  // панель поехала вместе с видимой областью — пересчитываем и запас снизу
  if(typeof syncBottomInset==='function') syncBottomInset();
}
syncViewport();
addEventListener('resize',syncViewport);
addEventListener('orientationchange',()=>setTimeout(syncViewport,120));
if(window.visualViewport){
  visualViewport.addEventListener('resize',syncViewport);
  visualViewport.addEventListener('scroll',syncViewport);
}

/* ================= ТЕЛЕФОН: ЯЩИК С ТЕМАМИ =================
   Дерево тем уезжает за левый край и выдвигается поверх текста с затемнением;
   тап по затемнению возвращает к чтению. */
function drawer(open){
  const sb=$('#sidebar'), bg=$('#drawer-bg'); if(!sb||!bg) return;
  const now = open===undefined ? !sb.classList.contains('open') : open;
  sb.classList.remove('hidden');
  sb.classList.toggle('open', now);
  bg.classList.toggle('show', now);
}
$$('#m-drawer').onclick=()=>drawer();
$$('#drawer-bg').onclick=()=>drawer(false);
$$('#d-settings').onclick=()=>{ drawer(false); openPrefs(); };
// выбрал тему — ящик закрывается сам, иначе он загораживает то, что открыл
$$('#tree').addEventListener('click',e=>{
  if(isNarrow()&&e.target.closest('.topic-item')) drawer(false);
});
$$('#m-more').onclick=null;
popup($('#m-more'),$('#pop-simmenu'));
$$('#m-opensim').onclick=()=>{ const a=A(); if(a) openSimMobile(); else toast('Сначала выберите тему с симуляцией'); };

/* ================= ТЕЛЕФОН: НИЖНЯЯ ПАНЕЛЬ УПРАВЛЕНИЯ =================
   Основной ряд по макету и второй ряд «ещё» (зум, вписать, скорость).
   Кнопки проксируют на уже существующие обработчики — логика не двоится. */
function mbarRow(second){
  $('#mbar').classList.toggle('hide', !!second);
  $('#mbar2').classList.toggle('show', !!second);
  $('#mbar2').classList.toggle('hide', !second);
  syncBottomInset();
}
function syncMbar(){
  /* Панель нужна только на телефоне и только когда есть что запускать.
     На экране конспекта она тоже видна: симуляция под ним продолжает идти,
     и останавливать её, не уходя с текста, — ровно то, что нужно. */
  const show = isNarrow() && !!A();
  $('#mbar').classList.toggle('show', show);
  /* Строка транспорта — дно листа, а не всплывающая панель: на телефоне она
     видна всегда, пока есть что запускать. Раньше её открывали отдельной
     кнопкой, и пуск/стоп оказывался в двух касаниях от пальца. */
  $('#mbar2').classList.toggle('show', show);
  if(!show){ $('#mbar').classList.remove('hide'); $('#mbar2').classList.remove('hide'); }
  try{ syncSheet(); }catch(_){}
  syncBottomInset();
}
/* Сколько снизу занято панелью управления — в пикселях, в --mbot.
   Всё, что пишется у нижнего края (подсказки, плашка события, подписи на
   сцене), обязано подниматься над ней: панель плавающая, её высота меняется
   (пилюля в один ряд или полноширинная строка в два), и фиксированный отступ
   всегда оказывался либо мал, либо слишком велик. */
function syncBottomInset(){
  let h=0;
  /* Меряем по offsetTop, а не по getBoundingClientRect: панели переключаются
     с анимацией (transform), и прямоугольник в момент вызова показывал панель
     ещё сдвинутой — запас получался на десяток пикселей меньше нужного.
     offsetTop про transform ничего не знает и даёт итоговое положение сразу.
     Обе панели position:fixed, поэтому отсчёт идёт от окна. */
  for(const id of ['#mbar','#mbar2']){
    const b=$(id);
    if(!b || !b.classList.contains('show') || b.classList.contains('hide')) continue;
    if(b.offsetHeight) h=Math.max(h, window.innerHeight-b.offsetTop);
  }
  MBOT=Math.round(Math.max(0,h));
  document.documentElement.style.setProperty('--mbot', MBOT+'px');
  return MBOT;
}
/* ---------------- Лист телефона: три положения ----------------
   Край / половина / полный. Лист не накрывает сцену, а отбирает у неё высоту,
   поэтому после каждой смены положения сцена пересчитывает вписывание — иначе
   тело осталось бы за кадром.

   Положение и вкладка — единственное, что добавилось к состоянию приложения;
   всё остальное (тема, параметры, время, масштаб) уже было. */
const DETENTS=['peek','half','full'];
function detent(){ return document.documentElement.dataset.detent||'peek'; }
function setDetent(d,quietly){
  if(!DETENTS.includes(d)) return;
  // лист на телефоне не открывается — конспект и параметры стали страницами
  if(document.documentElement.dataset.m6==='1') d='peek';
  document.documentElement.dataset.detent=d;
  LS.set('detent',d);
  syncSheet();
  /* Сцена получила другую коробку — вписываем её заново. Так и задумано в
     макете: лист отбирает высоту, и то, что было видно, обязано остаться
     видимым; иначе смысл «сцена никогда не уходит с экрана» теряется. */
  if(!quietly) requestAnimationFrame(()=>{ resize(); fitView(); syncBottomInset(); });
}
function cycleDetent(up){
  const i=DETENTS.indexOf(detent());
  setDetent(DETENTS[clamp(i+(up?1:-1),0,DETENTS.length-1)]);
}
/* Какая вкладка листа открыта: параметры, конспект или задачи. */
function sheetTab(){ return LS.get('sheetTab','params'); }
function setSheetTab(t){
  LS.set('sheetTab',t);
  if(t!=='params'){ S.tab = t==='problems'?'problems':'notes'; renderPane(); }
  /* У вкладки своё естественное положение листа. Параметрам нужна видимая
     сцена — они и крутятся ради неё, поэтому половина. Чтению нужен текст,
     поэтому полный: на половине в окно помещалось полторы сотни пикселей,
     то есть три строки. Поднимаем только снизу вверх — если человек сам
     оставил лист развёрнутым, не схлопываем. */
  const needed_ = t==='params' ? 'half' : 'full';
  const now=detent();
  const changedIt = now==='peek' || (needed_==='full' && now==='half');
  if(changedIt) setDetent(needed_,true);
  syncSheet();
  /* Коробка сцены поменялась — вписываем заново. Раньше в полосе над
     конспектом оставался старый вид, рассчитанный на весь экран, и в 88 px
     попадал случайный обрезок: пара подписей без рисунка. */
  requestAnimationFrame(()=>{ resize(); if(changedIt) fitView(); syncBottomInset(); });
}
function syncSheet(){
  /* В компьютерной раскладке листа нет — и его инлайновых display тоже не
     должно быть. Раньше функция просто выходила, и то, что лист успел
     поставить в телефонной раскладке, оставалось: после выезда клавиатуры
     на планшете конспект стоял display:none без всякой возможности вернуть. */
  if(!isNarrow()){ $$('#content').style.display=''; $$('#simbottom').style.display=''; return; }
  /* Нет симуляции — нечего и показывать: лист с пустой строкой показаний
     просто отъедал бы низ экрана у конспекта.

     Признак выносим в атрибут: от него зависит не только лист, но и то, чем
     сейчас является `#content` — вкладкой листа или самостоятельным экраном
     чтения. Без этого различия конспект прятался вместе с листом. */
  const exists=!!A() && !$('#simpane').classList.contains('hidden');
  document.documentElement.dataset.sim = exists ? 'on' : 'off';
  $('#msheet').classList.toggle('hidden',!exists);
  if(!exists){
    document.documentElement.style.setProperty('--foot','0px');
    document.documentElement.style.setProperty('--sheet','0px');
    /* Инлайновый display мог остаться от вкладки «параметры»: там конспект
       прятали руками. Снимаем — иначе экран чтения остаётся пустым. */
    $('#content').style.display='';
    $('#simbottom').style.display='';
    return;
  }
  document.documentElement.style.removeProperty('--sheet');
  const t=sheetTab(), d=detent();
  // по вкладке листа CSS прячет строку показаний там, где читают
  document.documentElement.dataset.sheettab=t;
  for(const b of document.querySelectorAll('#msheet-tabs button'))
    b.classList.toggle('on', b.dataset.sheet===t);
  const pair=d!=='peek' && t==='params';
  const text_=d!=='peek' && t!=='params';
  $('#simbottom').style.display = pair ? '' : 'none';
  $('#content').style.display   = text_ ? '' : 'none';
  /* Высоту строки транспорта меряем, а не задаём: она разная у пилюли и у
     полноширинной строки, а тело листа обязано кончаться ровно над ней. */
  const m2=$('#mbar2'), tl=$('#timeline');
  /* В полном положении транспорт и перемотка спрятаны — значит и место под
     них резервировать не надо, иначе внизу листа остаётся пустая полоса. */
  const fullOne = d==='full';
  const h=(!fullOne && m2&&m2.classList.contains('show'))?m2.offsetHeight:0;
  const ht=(!fullOne && tl&&!tl.classList.contains('hidden'))?tl.offsetHeight:0;
  /* В альбомной ориентации перемотка стоит в одной строке с транспортом — тогда высоты не складываются. */
  const oneWay = h&&ht && innerWidth>innerHeight;
  document.documentElement.style.setProperty('--mbar2h',(oneWay?0:h)+'px');
  document.documentElement.style.setProperty('--foot',(oneWay?Math.max(h,ht):h+ht)+'px');
  const sh=$('#simhead-h'); void sh;
  const header_=document.querySelector('.simhead');
  if(header_) document.documentElement.style.setProperty('--simhead-h',(header_.offsetHeight||36)+'px');
  renderSheetReadouts();
}
/* Строка показаний в шапке листа: четыре величины, дальше — прокруткой. */
function renderSheetReadouts(){
  const box=$('#msheet-ro'); if(!box||!isNarrow()) return;
  const a=A();
  if(!a||!a.def.readouts){ box.innerHTML=''; return; }
  box.innerHTML=a.def.readouts(a.state,a.params).map(([l,v,u])=>{ const q=reading(v,u);
    return `<div class="sr"><span class="sr-l">${vectorsHTML(esc(l))}${q.u?', '+esc(q.u):''}</span>` +
    `<span class="sr-v${q.txt?' sr-txt':''}">${esc(q.v)}</span></div>`; }).join('');
}
/* Ручка листа: тянут — меняется положение, короткий тап — следующее. */
(function sheetHandle(){
  const g=$('#msheet-grab'); if(!g) return;
  let y0=0,t0=0,movedBy=false;
  g.addEventListener('pointerdown',e=>{ y0=e.clientY; t0=Date.now(); movedBy=false; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove',e=>{
    if(!g.hasPointerCapture(e.pointerId)) return;
    const dy=y0-e.clientY;
    if(Math.abs(dy)<28) return;
    movedBy=true; y0=e.clientY;
    cycleDetent(dy>0);                       // вверх — раскрыть, вниз — свернуть
  });
  g.addEventListener('pointerup',e=>{
    if(g.hasPointerCapture(e.pointerId)) g.releasePointerCapture(e.pointerId);
    if(!movedBy && Date.now()-t0<400)
      setDetent(detent()==='full' ? 'peek' : DETENTS[DETENTS.indexOf(detent())+1]);
  });
})();
for(const b of document.querySelectorAll('#msheet-tabs button'))
  b.onclick=()=>setSheetTab(b.dataset.sheet);
$$('#sc-play').onclick=()=>$('#btn-play').click();
$$('#sc-open').onclick=()=>setDetent('peek');

$$('#mb-play').onclick=()=>$('#btn-play').click();
$$('#mb-play2').onclick=()=>$('#btn-play').click();
$$('#mb-back').onclick=()=>$('#tl-prev').click();
$$('#mb-fwd').onclick=()=>$('#tl-next').click();
$$('#mb-params').onclick=()=>mSheet();
$$('#mb-more').onclick=()=>mbarRow(true);
$$('#mb-back2').onclick=()=>mbarRow(false);
/* Карточка «ещё» над дном листа: открывается кнопкой «⋯», закрывается
   ею же или касанием мимо. Масштаб внутри можно жать много раз подряд —
   поэтому кнопки карточки её не закрывают, кроме меню и настроек. */
/* Карточка живёт прямо в <body>: панель сцены — свой слой (z-index 70), и
   всё, что внутри неё, оказывалось под листом показаний, как высоко ни ставь. */
(function(){ const m=document.querySelector('#mbar2 .m2more'); if(m){ m.id='m2more'; document.body.appendChild(m); } })();
function m2more(open){ const m=$('#m2more'), b=$('#mb-more2'); if(!m||!b) return;
  const now=open===undefined?!m.classList.contains('open'):!!open;
  m.classList.toggle('open',now); b.setAttribute('aria-expanded',String(now)); }
$$('#mb-more2').onclick=e=>{ e.stopPropagation(); m2more(); };
document.addEventListener('pointerdown',e=>{ const m=$('#m2more');
  if(m&&m.classList.contains('open')&&!e.target.closest('#m2more')&&!e.target.closest('#mb-more2')) m2more(false); },true);
for(const id of ['#mb-menu','#mb-settings']){ const el=$(id); if(el) el.addEventListener('click',()=>m2more(false)); }
$$('#mb-reset').onclick=()=>$('#btn-reset').click();
$$('#mb-zin').onclick=()=>$('#btn-zin').click();
$$('#mb-zout').onclick=()=>$('#btn-zout').click();
$$('#mb-fit').onclick=()=>{ if(!$('#simpane').classList.contains('hidden')) fitView(); else { openSimMobile(); requestAnimationFrame(fitView); } };
$$('#mb-slow').onclick=()=>stepSpeed(-1);
$$('#mb-fast').onclick=()=>stepSpeed(1);
/* Остальное из нижней панели компьютера — чтобы с телефона было доступно
   ровно то же самое. Здесь зовём функции НАПРЯМУЮ, а не проксируем на кнопки
   нижней панели: на телефоне та панель display:none, и любая её особенность
   (попап, который позиционируется по невидимой кнопке) ломалась молча. */
$$('#mb-undo').onclick=globalUndo;
$$('#mb-redo').onclick=redo;
$$('#mb-settings').onclick=()=>openPrefs();
$$('#mb-menu').onclick=e=>{ const r=e.currentTarget.getBoundingClientRect();
  openSimMenu(r.left+r.width/2, r.top); };
/* Поля скорости и масштаба редактируются пальцем так же, как мышью. */
for(const [id,apply] of [['#mb-speed',v=>setSpeed(v||1)],
                         ['#mb-zoom', v=>{ const a=A(); if(a&&v) a.view.scale=clamp(v/100,ZMIN,ZMAX); setZoom(); }]]){
  const el=$(id); if(!el) continue;
  el.onchange=e=>{ apply(parseFloat(String(e.target.value).replace(',','.').replace(/[×%\s]/g,'')));
                   e.target.blur(); setSpeed(S.speed); setZoom(); };   // вернуть подпись с единицей
  el.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') e.target.blur(); };
  el.onfocus=e=>e.target.select();
}
/* скорость на телефоне — касанием по кругу 0,25× … 8×. Поле с
   клавиатурой ради одного числа поднимало пол-экрана и закрывало сцену. */
{ const sp=$('#mb-speed'); if(sp){ sp.readOnly=true; sp.onfocus=null;
  sp.onclick=()=>{ const R=[0.25,0.5,1,2,4,8], i=R.findIndex(x=>x>S.speed+1e-9);
    setSpeed(R[i<0?0:i]); }; } }
/* Инструменты сцены: на телефоне левой панели нет, поэтому открываем их
   списком — и сразу переключаемся на сцену, иначе рисовать будет негде. */
popup($('#simpick'),$('#pop-sims'));      // выбор симуляции темы на телефоне
popup($('#mb-tools'),$('#pop-tools'));
{ // перед показом наполняем список актуальными инструментами
  const btn=$('#mb-tools'), base=btn.onclick;
  btn.onclick=e=>{ if($('#simpane').classList.contains('hidden')) openSimMobile();
    fillToolsPop(); base(e);
    /* На телефоне панель прижата к низу через CSS и растёт вверх. Инлайновые
       top/left, которые расставляет popup(), тут только мешают: высота
       меняется при раскрытии папки, а положение осталось бы от прежней —
       раскрытая папка уезжала за нижний край экрана. */
    const p=$('#pop-tools');
    if(isNarrow()){ p.style.top=''; p.style.left=''; }
  };
}

/* Поворот экрана и любое изменение размера окна. */
let lastNarrow=isNarrow();
function onViewportChange(){
  applyUiMode();                       // мышь подключили, окно растянули — режим мог смениться
  if(typeof updateLayout==='function') try{ updateLayout(); }catch(_){}
  const now=isNarrow();
  syncViewport(); try{ syncMbar(); }catch(_){}
  if(now!==lastNarrow){
    lastNarrow=now;
    /* Нижняя панель телефона перекладывается по своему событию resize, а оно
       приходит раньше этого (здесь задержка 90 мс): она ещё видела прежний режим
       и оставалась на «стенде» после поворота планшета боком. */
    if(typeof m6Place==='function') try{ m6Place(); }catch(_){}
    /* Смена раскладки на лету (планшет повернули): всё временное, открытое
       в прежней, закрываем. Ящик тем, меню и карточки принадлежат своей
       раскладке и в чужой оказывались не на месте или под другими слоями. */
    document.querySelectorAll('.pop').forEach(x=>x.classList.add('hidden'));
    try{ closeTechnique(); }catch(_){}
    $('#sidebar').classList.remove('open');
    $$('#drawer-bg').classList.remove('show');
    if(now){
      // перешли к узкому экрану: убираем разделитель и прячем сцену, чтобы
      // конспект не оказался зажат в полоску
      $('#splitter').classList.add('hidden');
      if(!$('#simpane').classList.contains('hidden')) $('#content').classList.add('wide');
    } else {
      // вернулись к широкому: восстанавливаем работу бок о бок
      $('#app').classList.remove('simfull');
      try{ mSheet(false); }catch(_){}
      if(!$('#simpane').classList.contains('hidden')){
        $('#splitter').classList.remove('hidden');
        $('#content').classList.remove('wide');
      }
      // на средней ширине панель тем ложится поверх текста — не распахиваем её;
      // у «стенда» содержание поверх конспекта вплоть до 1600 px
      const benchLayout=document.documentElement.dataset.lay==='bench';
      toggleSidebar(innerWidth<(benchLayout?1600:1200));
      if(typeof mark9==='function') try{ mark9(); }catch(_){}
      syncSheet();                      // снять то, что телефонный лист прятал руками
    }
  }
  resize();
  fitSimPick();          // ширина шапки поменялась — подгоняем кегль названия
  fitFormulas($('#pane'));   // и заново решаем, каким формулам нужна прокрутка
  // вписываем сцену заново: при повороте пропорции меняются сильно.
  // Отключается настройкой «вписывать сцену при повороте».
  const a=A();
  if(prefGet('autoFit')!==false && a && a.def.fit && !$('#simpane').classList.contains('hidden')){
    const f=viewInFrame(a.def,a.params);
    a.view.scale=f.scale; a.view.x=f.x; a.view.y=f.y;
  }
}
addEventListener('orientationchange',()=>setTimeout(onViewportChange,120));
addEventListener('resize',()=>{ clearTimeout(window.__vpT);
  window.__vpT=setTimeout(onViewportChange,90); });

function applySettings(){
  const s=S.settings;
  if(s.fs>16) s.fs=12;                                  // миграция со старой px-шкалы
  const root=document.documentElement;
  // «как в системе»: слушаем текущее значение prefers-color-scheme
  /* расписание «день — ночь» подменяет тему на время, не трогая настройки */
  const bySchedule=typeof themeBySchedule==='function'?themeBySchedule(s):null;
  const tone=bySchedule?bySchedule.theme:s.theme;
  root.dataset.theme = tone==='auto'
    ? (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light') : tone;
  root.dataset.density=s.density||'cozy';
  root.dataset.serif = prefGet('serifNotes') ? '1' : '0';
  root.dataset.dock  = prefGet('dockSize')==='big' ? 'big' : 'norm';
  root.dataset.hudside = prefGet('hudSide')==='right' ? 'right' : 'left';
  root.style.setProperty('--fs',s.fs+'pt');
  root.style.setProperty('--hudk',String(prefGet('hudScale')||1));
  // палитра поверх тона: бумага, мята, северная, полночь, контраст
  let paletteOf=bySchedule?bySchedule.palette:(prefGet('palette')||'std');
  /* «Тетрадь» и «Лист» — одна тема в двух тонах: светлый тон берёт лист, тёмный — тетрадь */
  if(!bySchedule){ const dk=root.dataset.theme==='dark'; if(paletteOf==='notebook'&&!dk) paletteOf='paper'; else if(paletteOf==='paper'&&dk) paletteOf='notebook'; }
  /* темы движка (themes.js) кладут токены инлайном поверх «Бумаги и графита» */
  const seedTheme=bySchedule&&bySchedule.seed?bySchedule.seed:(typeof themeSeed==='function'?themeSeed(paletteOf,s):null);
  root.dataset.palette = seedTheme?'std':paletteOf;
  root.dataset.ptheme = seedTheme?(paletteOf==='mine'?'mine':paletteOf):'';
  /* Акцентный цвет. Оттенки -300/-700/-800 выводятся из него же: раньше
     менялся только сам акцент, а подписи и заливки оставались фиолетовыми. */
  const darkTheme=root.dataset.theme==='dark';
  const ACC=typeof ACCENTS!=='undefined'?ACCENTS:{};
  /* «Чернила» — не один цвет, а пара из палитры: густо-синие на бумаге и
     светлые на графите; поэтому их оттенки задаёт CSS, а не эта функция */
  const accent2 = s.accent==='custom' ? (/^#[0-9a-f]{6}$/i.test(prefGet('accentCustom'))?prefGet('accentCustom'):null) : (s.accent==='ink'?null:ACC[s.accent]);
  const shades=['--accent','--accent-soft','--accent-300','--accent-700','--accent-800','--on-accent'];
  if(accent2){
    root.style.setProperty('--accent',accent2);
    root.style.setProperty('--accent-soft',accent2+(darkTheme?'2e':'1f'));
    root.style.setProperty('--accent-300',darkTheme?blend(accent2,'#ffffff',.6):blend(accent2,'#000000',.22));
    root.style.setProperty('--accent-700',darkTheme?blend(accent2,'#000000',.3):blend(accent2,'#ffffff',.2));
    root.style.setProperty('--accent-800',darkTheme?blend(accent2,'#000000',.55):blend(accent2,'#ffffff',.78));
    if(typeof thContrast==='function') root.style.setProperty('--on-accent',thContrast(accent2,'#ffffff')>=3?'#ffffff':'#14130f');
  } else for(const v of shades) root.style.removeProperty(v);
  if(typeof applyThemeTokens==='function') applyThemeTokens(root,seedTheme,accent2);
  // форма и типографика
  const rad=+prefGet('radius'); root.style.setProperty('--radius',rad+'px'); root.style.setProperty('--radius-sm',Math.max(0,Math.round(rad*0.75))+'px');
  const FONTS={sans:'var(--sans)',humanist:'"Segoe UI","Noto Sans","Open Sans","Helvetica Neue",Arial,sans-serif',
    readable:'Verdana,"DejaVu Sans","Tahoma",sans-serif',serif:'Georgia,"Noto Serif","Times New Roman",serif',mono:'var(--mono)'};
  root.style.setProperty('--ui-font',FONTS[prefGet('uiFont')]||FONTS.sans);
  // заголовки: тем же шрифтом, что и текст, только жирнее — как в
  // Obsidian; плотный Inter Tight с 5.0 давал рекламный, «плакатный» вид
  root.style.setProperty('--head','var(--ui-font)');
  root.style.setProperty('--read-w',({narrow:'620px',norm:'760px',wide:'960px',full:'none'})[prefGet('readW')]||'760px');
  // та же ширина числом — для расчёта полей (none в calc() не годится)
  root.style.setProperty('--read-wc',({narrow:'620px',norm:'760px',wide:'960px',full:'100%'})[prefGet('readW')]||'760px');
  root.style.setProperty('--lh',String(prefGet('lineH')||1.65));
  root.dataset.shadows=prefGet('shadows')||'soft';
  root.dataset.btnstyle=prefGet('btnStyle')||'fill';
  root.dataset.bar=prefGet('bar')==='light'?'light':'ink';
  const motion2=prefGet('motion');
  root.dataset.motion = motion2==='auto' ? (matchMedia('(prefers-reduced-motion: reduce)').matches?'calm':'full') : (motion2||'full');
  root.dataset.ripple = prefGet('ripple')===false ? '0' : '1';
  root.dataset.labels = prefGet('labels')||'auto';
  // цвета двух рядов на графиках
  const GRAPH_PALETTE={cb:['#0072b2','#e69f00'],vivid:['#e6194b','#3cb44b']}[prefGet('graphPal')];
  if(GRAPH_PALETTE){ root.style.setProperty('--g1',GRAPH_PALETTE[0]); root.style.setProperty('--g2',GRAPH_PALETTE[1]); }
  else { root.style.removeProperty('--g1'); root.style.removeProperty('--g2'); }
  /* Кастомизация окружения: стиль фона, насыщенность сетки, шрифт и кегль
     подписей, размер стрелок, прозрачность панелей и сторона панели
     инструментов. Всё через data-атрибуты и CSS-переменные, поэтому подхваты-
     вается сразу и на уже нарисованных элементах. */
  root.dataset.bg = prefGet('bgStyle')||'plain';
  root.dataset.rail = prefGet('railSide')==='right' ? 'right' : 'left';
  root.style.setProperty('--panel-a',(prefGet('panelAlpha')||93)+'%');
  $('#hud').classList.toggle('hidden',s.hud===false);
  $('#clock').classList.toggle('hidden',prefGet('clockShow')===false);
  $('#fps').classList.toggle('hidden',prefGet('fpsShow')===false);
  // графики можно выключить целиком — это заметно разгружает слабые машины
  const gp=$('#gbox'); if(gp) gp.classList.toggle('hidden',s.graphs===false);
  // вид интерфейса — сразу после смены настройки
  try{ if(applyUiMode()){ syncViewport(); syncMbar(); } }catch(_){}
  // размер текста меняет и размер формул: подгонку под ширину колонки
  // нужно пересчитать, иначе после «покрупнее» формулы снова вылезают
  try{ fitFormulas($('#pane')); }catch(_){}
  try{ applyWindowMode(!S.__ready); }catch(_){}
  if(typeof updateLayout==='function') try{ updateLayout(); }catch(e){ console.error(e); }
  root.classList.toggle('sketch',prefGet('sketch')!==false);
  if(typeof SKETCH!=='undefined') SKETCH.refresh();
  LS.set('settings',s); resize();
}
// тема «как в системе» реагирует на смену темы устройства на лету
/* Без ?.: одна такая запись роняла весь скрипт на Chrome младше 80 и Safari
   младше 13.1 — пособие показывало картинку и больше ничего. У Safari до 14
   у MediaQueryList есть только addListener. */
{
  const darkTheme=matchMedia('(prefers-color-scheme: dark)');
  const change=()=>{ if(S.settings.theme==='auto') applySettings(); };
  if(darkTheme.addEventListener) darkTheme.addEventListener('change',change);
  else if(darkTheme.addListener) darkTheme.addListener(change);
}

$$('#pvhead').onclick=()=>{ $('#pvbox').classList.toggle('collapsed'); $('#pvtoggle').textContent=$('#pvbox').classList.contains('collapsed')?'▸':'▾'; };

const KEYS=[['Ctrl + M','Мой путь: повторение, карта тем, диагностика, навыки'],['Ctrl + P','Командная палитра: темы, симуляции, команды'],
 ['Ctrl + Shift + P','Палитра: только команды'],
 ['Ctrl + D','Снимок показаний для сравнения'],['S','Закладка на тему'],['F11','Режим окна: окно → весь экран → весь экран в окне'],
 ['J','Симуляция в избранное'],['Ctrl + L','Зациклить проигрывание'],
 [', / .','Шаг по записи назад / вперёд'],['`','Вернуться к живому расчёту'],
 ['Ctrl + ,','Настройки'],['Space','Пуск / стоп'],['R','Сбросить симуляцию'],['Ctrl + Z','Параметры: назад'],['Ctrl + Y','Параметры: вперёд'],
 ['V / Q','Перемещение сцены / выделение'],
 ['P / L / E','Карандаш / линейка / резинка'],
 ['Y / D','Линейка стрелкой (вектор) / линейка с выносками'],
 ['C / N','Окружность / заметка'],['Shift + A','Площадь многоугольника'],
 ['Shift при рисовании','Держать направление: 0°, 45°, 90°'],
 ['Alt + клик','Стереть пометку под курсором'],
 ['Enter / Esc','Замкнуть / отменить построение'],
 ['K','Координаты под курсором'],['A','Привязка к анкерам и узлам сетки'],
 ['F','Симуляция во весь экран'],['H','Скрыть симуляцию'],['Tab','Скрыть панель тем'],['Ctrl + K','Поиск'],
 ['+ / −','Зум'],['[ / ]','Замедлить / ускорить время'],['0','Вписать вид'],['Колесо','Зум к курсору'],['Shift + drag','Панорама (кроме рисующих инструментов)'],['Средняя кнопка','Панорама всегда'],
 ['Два пальца','Зум и панорама на сенсоре'],['ПКМ','Меню симуляции']];
$$('#kb-list').innerHTML=KEYS.map(([k,v])=>`<div class="kb"><span>${v}</span><kbd>${k}</kbd></div>`).join('');
$$('#kb-close').onclick=()=>$('#modal-kb').classList.add('hidden');
$$('#modal-kb').onclick=e=>{ if(e.target.id==='modal-kb') $('#modal-kb').classList.add('hidden'); };

addEventListener('keydown',e=>{
  // пока открыт экран доступа — никакие горячие клавиши не работают
  const lk=document.getElementById('lock');
  if(lk && !lk.classList.contains('hidden')) return;
  // палитра перехватывает клавиатуру целиком (её поле слушает отдельно)
  const ck=document.getElementById('cmdk');
  if(ck && !ck.classList.contains('hidden')) return;
  // «Мой путь» поверх всего: клавиши сцены под ним не работают
  if(typeof pathOpen==='function'&&pathOpen()&&!(e.ctrlKey||e.metaKey)) return;
  const t=e.target, typing=/INPUT|SELECT|TEXTAREA/.test(t.tagName)||t.isContentEditable;
  const C=e.code, mod=e.ctrlKey||e.metaKey;                 // e.code не зависит от раскладки
  // настройки открыты — гасим все прочие сочетания, чтобы не управлять сценой вслепую
  const prefsOpen=!$('#prefs').classList.contains('hidden');
  // инструмент модели слушает клавиши первым: стрелки двигают выделенное
  if(!typing&&!prefsOpen&&!mod){ const im=modelTool(S.tool), a=A();
    if(im&&im.key&&a){ const t2=toolContext(a,null,null,e);
      if(im.key(e.key,t2)){ e.preventDefault(); applyTool(a,true); if(!S.playing) drawAll(); return; } } }
  // командная палитра: Ctrl+P — всё подряд, Ctrl+Shift+P — только команды
  if(mod&&C==='KeyP'){ e.preventDefault(); cmdkOpen(e.shiftKey?'>':''); return; }
  if(mod&&C==='KeyD'){ e.preventDefault(); takeSnapshot(); return; }
  if(mod&&C==='KeyE'){ e.preventDefault(); calcOpen()?closeCalc():openCalc(); return; }
  if(mod&&C==='KeyM'&&typeof openPath==='function'){ e.preventDefault(); pathOpen()?closePathPanel():openPath(); return; }
  if(mod&&C==='KeyL'){ e.preventDefault(); $('#tl-loop').click(); return; }
  if(mod&&C==='Comma'){ e.preventDefault(); prefsOpen? closePrefs() : openPrefs(); return; }
  if(prefsOpen){ if(e.key==='Escape'){ e.preventDefault(); closePrefs(); } return; }
  if(mod&&C==='KeyK'){ e.preventDefault(); $('#tab-search').click(); return; }
  if(mod&&C==='KeyZ'){ e.preventDefault(); globalUndo(); return; }
  if(mod&&C==='KeyY'){ e.preventDefault(); redo(); return; }
  if(mod) return;
  if(typing){ if(C==='Escape') t.blur(); return; }
  // многоточечные инструменты: Enter — замкнуть, Escape — отменить набор
  {
    const ad=A();
    if(ad&&ad.draft&&ad.draft.type==='area'){
      if(C==='Enter'||C==='NumpadEnter'){
        e.preventDefault();
        if(ad.draft.pts.length>=3){ annSnapshot(ad); ad.annos.push(ad.draft); }
        ad.draft=null; return;
      }
      if(C==='Escape'){ e.preventDefault(); ad.draft=null; toast('Построение отменено'); return; }
    }
  }
  /* Выделенное убирается Delete — как везде, где что-то выделяют. */
  if((C==='Delete'||C==='Backspace')&&S.tool==='select'&&S.sel&&S.sel.length){
    const ad=A();
    if(ad){ e.preventDefault(); annSnapshot(ad);
      const remove=new Set(S.sel);
      ad.annos=ad.annos.filter((_,i)=>!remove.has(i));
      toast('Удалено: '+S.sel.length); S.sel=[]; return; }
  }
  if(C==='Escape'&&S.sel&&S.sel.length){ e.preventDefault(); S.sel=[]; return; }
  if(C==='Escape'&&linkFrom){ e.preventDefault(); enableLink(null); return; }
  const map={
    KeyV:()=>setTool('pan'), KeyP:()=>setTool('pencil'), KeyL:()=>setTool('ruler'),
    KeyE:()=>setTool('eraser'), KeyQ:()=>setTool('select'),
    KeyY:()=>asVector(), KeyD:()=>rulerWithLeaders(),
    KeyC:()=>setTool('circle'), KeyN:()=>setTool('note'),
    KeyK:()=>$('#btn-coords').click(),
    KeyA:()=>e.shiftKey? setTool('area') : $('#btn-snap').click(),
    KeyR:()=>$('#btn-reset').click(),
    KeyS:()=>toggleMark(S.topic&&S.topic.id),      // закладка на текущую тему
    F11:()=>cycleWindowMode(),
    Comma:()=>$('#tl-prev').click(),              // покадрово назад
    Period:()=>$('#tl-next').click(),             // покадрово вперёд
    KeyJ:()=>toggleFav(S.active),                 // избранная симуляция
    Backquote:()=>{ scrubLive(); },
    KeyF:()=>$('#btn-simfull').click(), KeyH:()=>$('#btn-simhide').click(),
    Space:()=>$('#btn-play').click(), Tab:()=>$('#btn-rail').click(), KeyB:()=>$('#btn-rail').click(),
    Digit0:fitView, Numpad0:fitView,
    BracketLeft:()=>stepSpeed(-1), BracketRight:()=>stepSpeed(1),
    Equal:()=>zoom(kzs()), NumpadAdd:()=>zoom(kzs()),
    Minus:()=>zoom(1/kzs()), NumpadSubtract:()=>zoom(1/kzs())
  };
  if(map[C]){ e.preventDefault(); map[C](); }
});

/* ПКМ по симуляции → меню симуляции вместо меню браузера */
/* Меню симуляции по правой кнопке.
   ВАЖНО: в браузерах на Linux событие contextmenu приходит уже на НАЖАТИИ,
   поэтому при панорамировании правой кнопкой меню успевало выскочить в
   начале жеста. Поэтому меню не открывается сразу: запрос запоминается, а
   показывается в pointerup — и только если кнопку не тащили. */
/* Вкладки меню сцены. Порядок — по тому, как часто в них заходят:
   сцена (снимок, запись, сброс), данные (график, показания), конструктор
   (только у собираемых мышью), наборы параметров, всё остальное. */
const MENU_TABS=[['scene','Сцена'],['data','Данные'],['build','Конструктор'],
                    ['sets','Наборы'],['more','Ещё']];
/* Вкладку помним отдельно для обычной сцены и для конструктора: в конструктор
   заходят за деталями, на обычной сцене — за снимком, и подсовывать одно
   вместо другого каждый раз было бы навязчиво. */
const menuTab={regular:'scene',builder:'build'};
let menuMode='regular';
function setMenuTab(id){
  menuTab[menuMode]=id;
  document.querySelectorAll('#pop-simmenu .mt-page')
    .forEach(p=>p.classList.toggle('hidden',p.dataset.page!==id));
  document.querySelectorAll('#simmenu-tabs .mt-t')
    .forEach(b=>b.classList.toggle('on',b.dataset.tab===id));
}
/* Содержимое меню собирается ЗАНОВО перед каждым показом: набор вкладок
   зависит от симуляции, а детали конструктора — от её текущего состояния.
   Вызывать это обязан КАЖДЫЙ путь открытия, включая `popup()`: он только
   снимает класс hidden, и без сборки в меню оставалась одна вкладка «Сцена»,
   потому что остальные страницы лежат в разметке скрытыми. */
function buildSceneMenu(){
  const pop=$('#pop-simmenu');
  if(typeof updateLayerMenu==='function') updateLayerMenu();
  // инструменты конструктора (если симуляция их объявляет)
  const tl=$('#simmenu-tools');
  tl.innerHTML='';
  const at=A();
  const builder=!!(at&&at.def.ctxTools);
  if(builder){
    for(const it of at.def.ctxTools(at.params)){
      const b=document.createElement('button'); b.className='item'; b.textContent=it.label;
      b.onclick=()=>{ it.on(at.params); at.state=at.def.init(at.params); pop.classList.add('hidden'); renderSimTools(); };
      tl.appendChild(b);
    }
  }
  const tabs=$('#simmenu-tabs');
  tabs.innerHTML='';
  menuMode=builder?'builder':'regular';
  const visibleOnes=MENU_TABS.filter(([id])=>id!=='build'||builder);
  for(const [id,name] of visibleOnes){
    const b=document.createElement('button');
    b.type='button'; b.className='mt-t'; b.dataset.tab=id; b.textContent=name;
    b.onclick=()=>setMenuTab(id);
    tabs.appendChild(b);
  }
  setMenuTab(menuTab[menuMode]);
}
function openSimMenu(clientX,clientY){
  const pop=$('#pop-simmenu');
  buildSceneMenu();
  document.querySelectorAll('.pop').forEach(p=>p.classList.add('hidden'));
  pop.style.visibility='hidden'; pop.classList.remove('hidden');
  const w=pop.offsetWidth, h=pop.offsetHeight;
  pop.style.left=clamp(clientX,8,innerWidth-w-8)+'px';
  pop.style.top=clamp(clientY,8,innerHeight-h-8)+'px';
  pop.style.visibility='visible';
}
$$('#simpane').addEventListener('contextmenu',e=>{
  e.preventDefault();
  // жест правой кнопкой ещё идёт — решим в pointerup, тащили её или нет
  if(drag&&drag.mode==='pan'&&drag.rmb){ pendingMenu={x:e.clientX,y:e.clientY}; return; }
  openSimMenu(e.clientX,e.clientY);
});

const SPEEDS=[0.05,0.1,0.25,0.5,1,2,4,8,16,32,64,100,200];
function setSpeed(v){
  S.speed=clamp(v,0.05,200);
  const lbl=(S.speed>=1?(Number.isInteger(S.speed)?S.speed:S.speed.toFixed(1)):S.speed)+'×';
  $('#speedval').value=lbl;
  const m2=$('#mb-speed'); if(m2 && document.activeElement!==m2) m2.value=lbl;
}
function stepSpeed(dir){
  const i=SPEEDS.findIndex(x=>x>=S.speed-1e-9);
  const j=clamp((i<0?4:i)+dir,0,SPEEDS.length-1);
  setSpeed(SPEEDS[j]); toast('Скорость времени: '+S.speed+'×');
}
$$('#btn-sup').onclick=()=>stepSpeed(1);
$$('#btn-sdn').onclick=()=>stepSpeed(-1);
$$('#speedval').onchange=e=>{ const v=parseFloat(String(e.target.value).replace(',','.')); setSpeed(v||1); };
$$('#speedval').onkeydown=e=>e.stopPropagation();
setSpeed(+prefGet('defSpeed')||1);          // стартовая скорость времени — из настроек

let tt;
