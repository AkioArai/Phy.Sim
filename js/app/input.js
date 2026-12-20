'use strict';
/* =========================== ИНСТРУМЕНТЫ / МЫШЬ ======================== */
function snapPt(x,y){
  const a=A(); if(!S.snap) return [x,y];
  let best=null,bd=14/ppm();
  for(const an of (a.def.anchors?a.def.anchors(a.state,a.params):[])){
    const d=Math.hypot(an.x-x,an.y-y); if(d<bd){ bd=d; best=[an.x,an.y]; }
  }
  if(best) return best;
  const g=gridStep(), gx=Math.round(x/g)*g, gy=Math.round(y/g)*g;   // узлы сетки
  return Math.hypot(gx-x,gy-y)<12/ppm()?[gx,gy]:[x,y];
}
let drag=null;
/* ===== ПИНЧ-ЗУМ ДВУМЯ ПАЛЬЦАМИ =====
   Аналог зума колесом мыши/тачпадом, но для сенсорных экранов: два пальца
   на сцене масштабируют её к точке между пальцами и одновременно панорамируют
   (разведение — приблизить, сведение — отдалить). Отслеживаем только касания
   (pointerType==='touch'), так что поведение мыши и пера не меняется. */
const touches=new Map();          // pointerId → {x,y} в координатах холста
let pinch=null;                   // база жеста: {dist, cx, cy} с прошлого кадра
function startPinch(){
  const [p1,p2]=[...touches.values()];
  pinch={dist:Math.max(1,Math.hypot(p1.x-p2.x,p1.y-p2.y)),cx:(p1.x+p2.x)/2,cy:(p1.y+p2.y)/2};
}
/* Ни выделения, ни нативного перетаскивания в области сцены: браузер иначе
   принимает движение мыши по панели за протягивание выделенного текста и
   тащит его как файл. CSS user-select это уже запрещает, но два обработчика
   нужны для случаев, когда выделение началось ВНЕ сцены и дотянулось до неё. */
$$('#cwrap').addEventListener('dragstart',e=>e.preventDefault());
$$('#cwrap').addEventListener('selectstart',e=>{
  if(e.target.closest('input,textarea,[contenteditable]')) return;   // поля ввода не трогаем
  e.preventDefault();
});

/* Любой клик мимо текстового поля снимает случайное выделение. Раньше оно
   снималось только кликом по конспекту (там выделение начинается заново), а
   ткнув в сцену, панель или кнопку, убрать подсветку было нечем. */
document.addEventListener('pointerdown',e=>{
  if(e.target.closest&&e.target.closest('input,textarea,[contenteditable]')) return;
  const sel=window.getSelection&&window.getSelection();
  if(sel&&!sel.isCollapsed) sel.removeAllRanges();
},true);

$$('#cwrap').addEventListener('pointerdown',e=>{
  /* Внутри #cwrap лежат не только холсты, но и плавающие панели, полоса
     карандаша, флажок события. Раньше жест начинался от нажатия по любому
     из них, и вместе с жестом срабатывал setPointerCapture на #cwrap:
     указатель уводился с кнопки, pointerup приходил уже на #cwrap, и click
     не рождался вовсе — цвет и толщина карандаша не переключались.
     Проверяем не список классов, а саму цель: жест начинается только от
     сцены. Тогда любая будущая панель внутри обёртки работает сама собой.
     (#overlay брать не нужно — у него pointer-events:none, и события
     холста всегда приходят на #scene.) */
  if(e.target!==scene) return;
  const a=A(); if(!a) return;
  const r=scene.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top;
  const [wx,wy]=toWorld(px,py);
  if(e.pointerType==='touch'){
    touches.set(e.pointerId,{x:px,y:py});
    if(touches.size>=2){                 // второй палец — переходим в пинч, отменяя одиночный жест
      if(drag&&drag.mode==='dragpt'&&drag.wasPlaying){ S.playing=true; setPlayIcon(); acc=0; }
      if(a.draft) a.draft=null;          // отбрасываем случайно начатую пометку
      drag=null; startPinch(); return;
    }
  }
  /* Панорама: средняя кнопка, Shift+ЛКМ и ПРАВАЯ кнопка (как в CAD).
     Раньше правая кнопка не панорамировала вовсе, зато успевала схватить
     точку симуляции и одновременно открыть контекстное меню.
     Исключение — рисующие инструменты: у них Shift держит направление линии,
     как в любом редакторе, и панорама остаётся на двух других кнопках. */
  if(e.button===1||e.button===2||(e.shiftKey&&!DRAWING_TOOLS.has(S.tool))){
    drag={mode:'pan',px,py,vx:a.view.x,vy:a.view.y,rmb:e.button===2,moved:false};
    try{ e.currentTarget.setPointerCapture&&e.currentTarget.setPointerCapture(e.pointerId); }catch(_){}
    return;
  }
  // КОНСТРУКТОР ЦЕПЕЙ: если симуляция умеет строиться мышью, ЛКМ отдаётся ей
  // ЦЕЛИКОМ — независимо от выбранного инструмента (перо, линейка и пр. не мешают).
  // Панорама остаётся на Shift, средней кнопке и протягивании пустого места.
  // держим указатель за собой: жест не теряется, если увели за край сцены
  try{ e.currentTarget.setPointerCapture&&e.currentTarget.setPointerCapture(e.pointerId); }catch(_){}
  /* Кнопки на приборах. Лабораторные сцены рисуют на стенде кнопки
     «Записать точку», «Сбросить счёт»; нажатие на такую кнопку отдаётся сцене
     при любом инструменте, кроме рисующих, и не перезапускает её: счёт и
     журнал измерений остаются. Мимо кнопки — обычный жест. */
  if(e.button===0 && a.def.onPress && !DRAWING_TOOLS.has(S.tool) && S.tool!=='select' && S.tool!=='eraser' && S.tool!=='note'){
    let hit=false; try{ hit=!!a.def.onPress(a.state,a.params,wx,wy,px,py); }catch(_){}
    if(hit){ drag=null; return; }
  }
  /* Пробник — исключение: его выбирают осознанно, чтобы измерить потенциал
     узла, и рисовать в этот момент не хотят. Без этой оговорки конструктор
     перехватывал бы нажатие всегда, и пробник в нём просто не работал. */
  // инструмент модели: нажатие отдаётся ему; не попал — сцену можно двигать
  const im=modelTool(S.tool);
  if(im && e.button===0){
    const t=toolContext(a,px,py,e);
    if(im.down && im.down(t)!==false){
      drag={mode:'simtool',tool:im,wasPlaying:S.playing};
      if(S.playing&&im.pause!==false){ S.playing=false; setPlayIcon(); }
      applyTool(a,false);
    } else drag={mode:'pan',px,py,vx:a.view.x,vy:a.view.y};
    return;
  }
  /* Рисующие инструменты, резинка и заметка в конструкторе рисуют, а не
     строят: раньше нажатие уходило конструктору при любом инструменте, и
     карандаш в таких сценах молчал. */
  if((a.def.clickAt || a.def.wireStart) && e.button===0 && S.tool!=='select' && !DRAWING_TOOLS.has(S.tool) && S.tool!=='eraser' && S.tool!=='note'){  // строит ТОЛЬКО левая кнопка; ПКМ — меню
    if(a.def.wireStart){
      const h=a.def.wireStart(a.params,wx,wy);       // попали в узел → тянем провод
      if(h){ drag={mode:'simdraw',handle:h}; return; }
    }
    drag={mode:'click',px,py,wx,wy,moved:false,vx:a.view.x,vy:a.view.y};
    return;
  }
  // перетаскивание точек симуляции (заряды, пробы, гауссова поверхность) — приоритет над панорамой.
  // Работает в режимах курсора и панорамы: если кликнули близко к точке, хватаем её.
  if(a.def.dragPoints && e.button===0 && (S.tool==='cursor'||S.tool==='pan')){
    const pts=a.def.dragPoints(a.params);
    let best=-1, bestPx=22;                       // 22 px радиус попадания
    for(let i=0;i<pts.length;i++){
      const sp=toScreen(pts[i].x,pts[i].y);
      const dpx=Math.hypot(sp[0]-px, sp[1]-py);
      if(dpx<bestPx){ bestPx=dpx; best=i; }
    }
    if(best>=0){
      drag={mode:'dragpt',idx:best, wasPlaying:S.playing};   // запоминаем, шло ли время
      if(S.playing){ S.playing=false; setPlayIcon(); }        // на время перетаскивания — пауза
      return;
    }
  }
  /* Объёмные сцены: протягивание левой кнопкой или пальцем поворачивает
     фигуру, а не двигает вид. Двигать вид — Shift, средняя кнопка, два пальца. */
  /* rotate3d может быть и функцией параметров: бросок поворачивается, только когда включена третья ось */
  const volume = typeof a.def.rotate3d==='function' ? a.def.rotate3d(a.params) : a.def.rotate3d;
  if(volume && e.button===0 && (S.tool==='cursor'||S.tool==='pan')){
    const r=a.view.rot||(a.view.rot=Object.assign({yaw:-0.6,pitch:0.35},a.def.rot0||{}));
    drag={mode:'rot3d',px,py,yaw:r.yaw,pitch:r.pitch}; return;
  }
  if(S.tool==='pan'){ drag={mode:'pan',px,py,vx:a.view.x,vy:a.view.y}; return; }
  const [sx,sy]=snapPt(wx,wy);
  /* Alt+клик — быстрый ластик: убрать одну лишнюю пометку, не уходя за
     резинкой в стойку и не возвращаясь потом обратно. */
  if(e.altKey&&DRAWING_TOOLS.has(S.tool)){
    a.draft=null; annSnapshot(a); erase(wx,wy); drag={mode:'erase'}; return;
  }
  /* ВЫДЕЛЕНИЕ. Клик по пометке выбирает её, протяг по пустому месту обводит
     рамкой, протяг по выбранному — переносит. Shift добавляет к выбору.
     Раньше этим местом в стойке владели зум рамкой и пробник: первый
     дублировал колесо и клавишу 0, второй показывал координаты, которые и так
     висят под курсором по клавише K. Двигать нарисованное было нечем вовсе —
     ошибся на полсантиметра, стирай и рисуй заново. */
  if(S.tool==='select'){
    const r=12/ppm();
    const under=[...a.annos.keys()].reverse().find(i=>hitAnnotation(a.annos[i],wx,wy,r));
    if(under===undefined){
      if(!e.shiftKey) S.sel=[];
      drag={mode:'band',x0:wx,y0:wy,x1:wx,y1:wy,wasBefore:S.sel.slice()};
    } else {
      if(e.shiftKey) S.sel = S.sel.includes(under) ? S.sel.filter(i=>i!==under) : [...S.sel,under];
      else if(!S.sel.includes(under)) S.sel=[under];
      if(S.sel.length){ annSnapshot(a); drag={mode:'move',wx,wy,movedBy:false}; }
    }
    return;
  }
  if(S.tool==='pencil'){ a.draft=Object.assign({}, {type:'pencil', pts:[[sx,sy]]}, markStyle('pencil')); drag={mode:'draw'}; }
  else if(S.tool==='ruler'||S.tool==='circle'){
    a.draft=Object.assign({}, {type:S.tool, p:[sx,sy,sx,sy]}, markStyle(S.tool)); drag={mode:'draw'};
  }
  else if(S.tool==='eraser'){ annSnapshot(a); erase(wx,wy); drag={mode:'erase'}; }
  else if(S.tool==='note'){ newNote(px,py); }
  else if(S.tool==='area'){
    /* Площадь набирается кликами по вершинам и замыкается двойным кликом
       или клавишей Enter. */
    if(!a.draft||a.draft.type!=='area') a.draft=Object.assign({}, {type:'area', pts:[]}, markStyle('area'));
    const prev=a.draft.pts[a.draft.pts.length-1];
    a.draft.pts.push(prev?subEquation(prev[0],prev[1],sx,sy,e.shiftKey):[sx,sy]);
    if(e.detail>=2&&a.draft.pts.length>=4){
      a.draft.pts.pop(); annSnapshot(a); a.annos.push(a.draft); a.draft=null;
    }
  }
});
addEventListener('pointermove',e=>{
  const a=A(); if(!drag||!a) return;
  const r=scene.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top;
  const [wx,wy]=toWorld(px,py);
  if(drag.mode==='pan'){
    if(Math.hypot(px-drag.px,py-drag.py)>3) drag.moved=true;
    a.view.x=drag.vx-(px-drag.px)/ppm(); a.view.y=drag.vy+(py-drag.py)/ppm();
  }
  else if(drag.mode==='rot3d'){
    const r=a.view.rot||(a.view.rot=Object.assign({yaw:-0.6,pitch:0.35},a.def.rot0||{}));
    /* Направления поворота — настройки: по умолчанию вертикаль
       инвертирована — протянули вверх, фигура наклоняется к зрителю. */
    const sx=prefGet('rot3dInvY')?-1:1, sy=prefGet('rot3dInvX')?-1:1;
    r.yaw=drag.yaw+sx*(px-drag.px)*0.01;
    r.pitch=clamp(drag.pitch+sy*(py-drag.py)*0.01,-1.5,1.5);
    if(!S.playing) drawAll();
  }
  else if(drag.mode==='simdraw'){ a.def.wireMove(a.params,drag.handle,wx,wy); }
  else if(drag.mode==='click'){
    if(Math.hypot(px-drag.px,py-drag.py)>6) drag.moved=true;
    // потянули мимо узла — значит хотели подвинуть сцену
    if(drag.moved){ a.view.x=drag.vx-(px-drag.px)/ppm(); a.view.y=drag.vy+(py-drag.py)/ppm(); }
  }
  else if(drag.mode==='dragpt'){ a.def.dragMove(a.params,drag.idx,wx,wy); a.state=a.def.init(a.params); }
  else if(drag.mode==='simtool'){ const t=toolContext(a,px,py,e); if(drag.tool.move) drag.tool.move(t); applyTool(a,false); if(!S.playing) drawAll(); }
  else if(drag.mode==='draw'&&a.draft){
    const [sx,sy]=snapPt(wx,wy);
    if(a.draft.type==='pencil'){
      /* С зажатым Shift карандаш ведёт прямую от начала штриха: набранное
         от руки отбрасывается, а отпустив Shift, можно рисовать дальше. */
      if(e.shiftKey){
        const [x0,y0]=a.draft.pts[0];
        a.draft.pts=[[x0,y0],subEquation(x0,y0,wx,wy,true)];
      } else a.draft.pts.push([wx,wy]);
    }
    else {
      const [x,y]=subEquation(a.draft.p[0],a.draft.p[1],sx,sy,e.shiftKey&&a.draft.type!=='circle');
      a.draft.p[2]=x; a.draft.p[3]=y;
    }
  }
  else if(drag.mode==='band'){ drag.x1=wx; drag.y1=wy; }
  else if(drag.mode==='move'){
    const dx=wx-drag.wx, dy=wy-drag.wy;
    if(dx||dy) drag.movedBy=true;
    for(const i of S.sel) if(a.annos[i]) moveAnnotation(a.annos[i],dx,dy);
    drag.wx=wx; drag.wy=wy;
  }
  else if(drag.mode==='erase') erase(wx,wy);
});
/* pointercancel — отдельный случай: система может забрать жест себе
   (звонок, системный свайп, переключение окна), и тогда pointerup НЕ придёт.
   Без этого обработчика объект остался бы «приклеен» к курсору. */
addEventListener('pointercancel',()=>{
  const a=A();
  if(drag&&drag.mode==='dragpt'&&drag.wasPlaying){ S.playing=true; setPlayIcon(); acc=0; }
  if(a) a.draft=null;
  drag=null;
});
let pendingMenu=null;        // отложенный запрос меню от правой кнопки
addEventListener('pointerup',()=>{
  const a=A();
  if(drag&&drag.mode==='pan'&&drag.rmb){
    // кнопку не тащили — значит это был обычный правый клик, показываем меню
    if(!drag.moved&&pendingMenu) openSimMenu(pendingMenu.x,pendingMenu.y);
    pendingMenu=null;
  }
  if(a&&a.draft&&drag&&drag.mode==='draw'){
    const d=a.draft;
    const ok=d.type==='pencil'?d.pts.length>2:Math.hypot(d.p[2]-d.p[0],d.p[3]-d.p[1])>0.05;
    if(ok){ annSnapshot(a); a.annos.push(d); }
  }
  /* Обводка рамкой: берём всё, что попало габаритом в обведённое. */
  if(a&&drag&&drag.mode==='band'){
    const x0=Math.min(drag.x0,drag.x1), x1=Math.max(drag.x0,drag.x1);
    const y0=Math.min(drag.y0,drag.y1), y1=Math.max(drag.y0,drag.y1);
    if(Math.abs(x1-x0)>1e-6||Math.abs(y1-y0)>1e-6){
      const taken=[];
      a.annos.forEach((an,i)=>{ const b=annoBounds(an);
        if(b&&b[2]>=x0&&b[0]<=x1&&b[3]>=y0&&b[1]<=y1) taken.push(i); });
      S.sel=[...new Set([...(drag.wasBefore||[]),...taken])];
      if(S.sel.length) toast('Выделено: '+S.sel.length+' — тяните, чтобы передвинуть; Delete удалит');
    }
  }
  if(a&&drag&&drag.mode==='simtool'){
    if(drag.tool.up) drag.tool.up(toolContext(a,null,null));
    applyTool(a,true);
    if(drag.wasPlaying){ S.playing=true; setPlayIcon(); acc=0; }
  }
  if(drag&&drag.mode==='dragpt'&&drag.wasPlaying){         // возобновляем время, если оно шло до перетаскивания
    S.playing=true; setPlayIcon(); acc=0;
  }
  if(a&&drag&&drag.mode==='click'&&!drag.moved&&a.def.clickAt){   // клик по схеме конструктора
    a.def.clickAt(a.params, drag.wx, drag.wy);
    a.state=a.def.init(a.params);
  }
  if(a&&drag&&drag.mode==='simdraw'&&a.def.wireEnd){               // завершение рисования провода
    a.def.wireEnd(a.params, drag.handle);
    a.state=a.def.init(a.params);
  }
  /* Черновик сбрасываем, КРОМЕ многоточечных инструментов (транспортир,
     площадь): у них вершины копятся между кликами, а завершает набор
     двойной клик или Enter. */
  if(a&&!(a.draft&&a.draft.type==='area')) a.draft=null;
  drag=null;
});
/* ===== ИСТОРИЯ ПОМЕТОК: карандаш, линейка, вектор, резинка отменяются по Ctrl+Z ===== */
function annSnapshot(a){
  a=a||A(); if(!a) return;
  (a.annHist=a.annHist||[]).push(JSON.stringify(a.annos||[]));
  if(a.annHist.length>60) a.annHist.shift();     // держим последние 60 действий
}
function annUndo(){
  const a=A();
  if(!a) return false;
  S.sel=[];                       // номера пометок после отката уже не те
  if(!a.annHist||!a.annHist.length) return false;
  a.annos=JSON.parse(a.annHist.pop());
  toast(a.annHist.length? 'Пометка отменена' : 'Отменена последняя пометка');
  return true;
}
/* Попадание точки в пометку. Одна проверка на всех: ею пользуются и резинка,
   и выделение, — иначе стирание и выбор расходились бы в том, что считать
   «попал», и по одной и той же пометке щёлкать приходилось бы по-разному. */
function hitAnnotation(an,x,y,r){
  const nearSeg=(x1,y1,x2,y2)=>{
    const dx=x2-x1, dy=y2-y1, L2=dx*dx+dy*dy||1e-9;
    const t=clamp(((x-x1)*dx+(y-y1)*dy)/L2,0,1);
    return Math.hypot(x1+t*dx-x,y1+t*dy-y)<=r;
  };
  if(an.type==='pencil') return an.pts.some(q=>Math.hypot(q[0]-x,q[1]-y)<r);
  if(an.type==='angle'||an.type==='area'){
    const P=an.pts;
    for(let i=0;i<P.length-1;i++) if(nearSeg(P[i][0],P[i][1],P[i+1][0],P[i+1][1])) return true;
    if(an.type==='area'&&P.length>2&&nearSeg(P[P.length-1][0],P[P.length-1][1],P[0][0],P[0][1])) return true;
    return false;
  }
  if(an.type==='note') return Math.hypot(an.p[0]-x,an.p[1]-y)<=r;
  if(an.type==='guide') return an.dir==='v'? Math.abs(an.p[0]-x)<=r : Math.abs(an.p[1]-y)<=r;
  if(an.type==='circle'){
    const R=Math.hypot(an.p[2]-an.p[0],an.p[3]-an.p[1]);
    return Math.abs(Math.hypot(x-an.p[0],y-an.p[1])-R)<=r;
  }
  return nearSeg(an.p[0],an.p[1],an.p[2],an.p[3]);
}
/* Габарит пометки — для рамки вокруг выделенного и для проверки «попала ли
   пометка в обводку». */
function annoBounds(an){
  const empty=[Infinity,Infinity,-Infinity,-Infinity];
  const addItem=(b,x,y)=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];
  let b=empty;
  if(an.pts) for(const q of an.pts) b=addItem(b,q[0],q[1]);
  else if(an.type==='circle'){
    const R=Math.hypot(an.p[2]-an.p[0],an.p[3]-an.p[1]);
    b=addItem(addItem(b,an.p[0]-R,an.p[1]-R),an.p[0]+R,an.p[1]+R);
  }
  else if(an.p&&an.p.length>=4) b=addItem(addItem(b,an.p[0],an.p[1]),an.p[2],an.p[3]);
  else if(an.p) b=addItem(b,an.p[0],an.p[1]);
  return isFinite(b[0])?b:null;
}
/* Перенос пометки. Координаты лежат в двух видах — список точек либо пара
   концов, — поэтому сдвиг один на оба вида, а не по случаю на каждый тип. */
function moveAnnotation(an,dx,dy){
  if(an.pts) an.pts=an.pts.map(q=>[q[0]+dx,q[1]+dy]);
  else if(an.p&&an.p.length>=4) an.p=[an.p[0]+dx,an.p[1]+dy,an.p[2]+dx,an.p[3]+dy];
  else if(an.p) an.p=[an.p[0]+dx,an.p[1]+dy];
}
function erase(x,y){
  const a=A(), r=12/ppm();
  a.annos=a.annos.filter(an=>!hitAnnotation(an,x,y,r));
  S.sel=[];
}
$$('#cwrap').addEventListener('wheel',e=>{
  const a=A(); if(!a) return;
  e.preventDefault();
  const r=scene.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top;
  const [wx,wy]=toWorld(px,py);
  // чувствительность и направление настраиваются пользователем
  const k=Math.exp(-e.deltaY*0.006*(+prefGet('zoomSens')||1)*(prefGet('zoomInvert')?-1:1));
  a.view.scale=clamp(a.view.scale*clamp(k,0.35,2.9),ZMIN,ZMAX); setZoom();
  const [nx,ny]=toWorld(px,py); a.view.x+=wx-nx; a.view.y+=wy-ny;
},{passive:false});
/* Пинч: отдельный слушатель. Обычный pointermove выше на пинч не реагирует
   (drag сброшен при заходе в жест), поэтому конфликта нет. */
addEventListener('pointermove',e=>{
  if(!pinch||e.pointerType!=='touch') return;
  const a=A(); const p=touches.get(e.pointerId); if(!a||!p) return;
  const r=scene.getBoundingClientRect(); p.x=e.clientX-r.left; p.y=e.clientY-r.top;
  if(touches.size<2) return;
  const [p1,p2]=[...touches.values()];
  const dist=Math.max(1,Math.hypot(p1.x-p2.x,p1.y-p2.y)), cx=(p1.x+p2.x)/2, cy=(p1.y+p2.y)/2;
  // 1) масштаб: держим мировую точку под ПРЕЖНЕЙ серединой на месте
  const [wcx,wcy]=toWorld(pinch.cx,pinch.cy);
  a.view.scale=clamp(a.view.scale*(dist/pinch.dist),ZMIN,ZMAX);
  const [ncx,ncy]=toWorld(pinch.cx,pinch.cy); a.view.x+=wcx-ncx; a.view.y+=wcy-ncy;
  // 2) панорама: середина между пальцами сдвинулась — двигаем вид следом
  a.view.x-=(cx-pinch.cx)/ppm(); a.view.y+=(cy-pinch.cy)/ppm();
  pinch.dist=dist; pinch.cx=cx; pinch.cy=cy; setZoom();
},{passive:false});
function dropTouch(e){
  if(touches.delete(e.pointerId) && touches.size<2) pinch=null;   // палец поднят — жест окончен
}
addEventListener('pointerup',dropTouch);
addEventListener('pointercancel',dropTouch);
/* Нижний предел зума опущен до 1e-7: иначе сцены планетарного масштаба
   (пример «Экватор Земли», R = 6370 км) не помещались в кадр — fit упирался
   в старый предел 0.002 и показывал пустое поле. */
const ZMIN=1e-7, ZMAX=30;                      // 0.00001% … 3000%
function zoomLabel(v){
  const p=v*100;
  if(p<0.01) return p.toExponential(1)+'%';    // планетарные масштабы
  return (p<10?p.toFixed(p<1?2:1):Math.round(p))+'%';
}
function setZoom(){
  const lbl=zoomLabel(A()?A().view.scale:1);
  $('#zoomval').value=lbl;
  const m2=$('#mb-zoom'); if(m2 && document.activeElement!==m2) m2.value=lbl;   // то же поле на телефоне
}
const zoom=f=>{ const a=A(); if(!a) return; a.view.scale=clamp(a.view.scale*f,ZMIN,ZMAX); setZoom(); };
/* Вид «вписать в кадр». Схемы, которые занимают всю сцену (диаграмма
   Минковского, орбитали), объявляют hudAware: у них рисунок вписывается в
   часть кадра под панелью показаний, иначе панель закрывала бы его верх.
   Если места под панелью слишком мало — вписываем как обычно. */
/* «Вписать в кадр» с учётом плавающих панелей: показатели,
   энергия, PV-диаграмма, распределение, сравнение. Панели — препятствия;
   перебираем прямоугольники, чьи края совпадают с краями кадра или панелей,
   отбрасываем те, что задевают панель, и вписываем рисунок в тот, где он
   выходит крупнее. Раньше учитывалась одна панель показаний, и цилиндр
   тепловой машины уходил под PV-диаграмму справа. Если свободное место
   слишком мало (мельче половины кадра), панели просто лежат поверх. */
function viewInFrame(def,params){
  /* Полоса над конспектом (телефон, 88 px, 3.5.0): вписать всю сцену в неё —
     значит сделать тела точками. Берём обычный масштаб, как у сцены
     нормальной высоты, и центрируем полосу на телах (anchors) — видно
     «окно» в самое интересное место. */
  if(CH>0 && CH<140 && typeof isNarrow==='function' && isNarrow()){
    const g=def.fit(params,{W:CW,H:Math.max(CH,CW*0.62)}), a=A();
    let ys=[]; try{ if(def.anchors&&a) ys=(def.anchors(a.state,params)||[]).map(q=>q.y).filter(isFinite); }catch(_){}
    const yc=ys.length?(Math.min(...ys)+Math.max(...ys))/2:g.y;
    return Object.assign({},g,{y:yc});
  }
  const f=def.fit(params,{W:CW,H:CH});
  const wr=document.querySelector('#cwrap'); if(!wr) return f;
  const w=wr.getBoundingClientRect(), prep_=[];
  for(const id of ['hud','energybox','pvbox','histobox','cmpbox']){ const el=document.getElementById(id); if(!el) continue;
    if(el.classList.contains('hidden')||el.classList.contains('fold')) continue;
    if(id==='hud' && prefGet('hud')===false) continue;
    const q=el.getBoundingClientRect(); if(!(q.width>0&&q.height>0) || getComputedStyle(el).display==='none') continue;
    const r={l:q.left-w.left-6,t:q.top-w.top-6,r:q.right-w.left+6,b:q.bottom-w.top+6};
    if(r.r<=0||r.b<=0||r.l>=CW||r.t>=CH) continue;
    prep_.push(r); }
  if(!prep_.length) return f;
  const Ls=[0,...prep_.map(r=>r.r)], Rs=[CW,...prep_.map(r=>r.l)], Ts=[0,...prep_.map(r=>r.b)], Bs=[CH,...prep_.map(r=>r.t)];
  let best=null;
  for(const l of Ls) for(const r of Rs) for(const t of Ts) for(const b of Bs){
    const ww=r-l, hh=b-t; if(ww<CW*0.35||hh<CH*0.35) continue;
    if(prep_.some(o=>o.l<r&&o.r>l&&o.t<b&&o.b>t)) continue;
    const g=def.fit(params,{W:ww,H:hh}), k=PX_PER_M*g.scale;
    if(best&&g.scale<=best.scale) continue;
    best=Object.assign({},g,{x:g.x-((l+r)/2-CW/2)/k, y:g.y+((t+b)/2-CH/2)/k});
  }
  if(!best||best.scale<f.scale*0.5) return f;
  return best;
}
/* Кадр по следу рисунка.
   def.fit каждая сцена писала сама, с запасом «на всякий случай», и у
   половины сцен рисунок занимал треть кадра, а на телефоне стоя — пятую
   часть: точка на осях ±600 м, крошечная балка посреди пустого поля.
   Править 135 вписываний по одному — значит сломать их заново при первой
   же смене параметров. Поэтому общее правило: после def.fit сцену молча
   прогоняем вперёд на копии состояния (до 8 с или до её остановки) и
   рисуем в невидимый холст; объединение того, что было нарисовано за это
   время, — честный размер рисунка вместе с будущей траекторией. Под него и
   подгоняем масштаб и центр: рисунок занимает ~88 % кадра по большей
   стороне. Только увеличиваем и не больше чем втрое; схемы-панели не
   трогаем. Сцены, у которых состояние не копируется, меряются по одному
   кадру. */
let _traceCanvas=null;
function inkTrace(a,v){
  /* меряем в половинном разрешении: след нужен с точностью до пикселя
     экрана, а getImageData полного холста на телефоне — десятки мс */
  const DPR0=DPR; DPR=0.5;
  try{ return inkTraceAt(a,v); } finally{ DPR=DPR0; }
}
function inkTraceAt(a,v){
  const W=Math.max(1,Math.round(CW*DPR)), H=Math.max(1,Math.round(CH*DPR));
  const c=_traceCanvas||(_traceCanvas=document.createElement('canvas'));
  if(c.width!==W||c.height!==H){ c.width=W; c.height=H; }
  const g=c.getContext('2d',{willReadFrequently:true});
  const former=a.view; a.view=Object.assign({},former,v);
  /* Меряем от НАЧАЛЬНОГО состояния, а не от текущего: иначе повторное
     вписывание посреди опыта (поворот экрана, 350 мс после открытия) мерит
     уже сдвинувшийся рисунок, и масштаб прыгает. */
  let st=null; try{ st=a.def.homemadeOne?a.state:a.def.init(a.params);   // самодельные сцены живут в песочнице — их init не трогаем
    st=typeof structuredClone==='function'?structuredClone(st):JSON.parse(JSON.stringify(st)); }catch(_){ st=null; }
  const frameCount=st?11:1, step_=1/120, stepsBetween=96;                  // 11 кадров через 0,8 с = 8 с модели
  /* Счёт попаданий по строкам и столбцам: линия оси во всю ширину кадра —
     не рисунок, иначе у одномерного движения «рисунок» всегда занимал бы
     весь кадр по ширине. Строки и столбцы, закрашенные больше чем на 85 %,
     в след не идут. */
  const s=1, nx=W, ny=H;
  const grid=new Uint8Array(nx*ny);
  let x0=W,x1=-1,y0=H,y1=-1;
  const soundOf=typeof LAB!=='undefined'?LAB.soundOn:false;
  try{
    for(let k=0;k<frameCount;k++){
      if(k>0) for(let i=0;i<stepsBetween;i++){ a.def.step(st,step_,a.params); if(st.__stop) break; }
      if(typeof LAB!=='undefined'){ LAB.soundOn=false; LAB.frame(); }
      VIEW.labelFrame();
      applyWorld(g); g.save();
      try{ a.def.draw(g,st||a.state,VIEW,a.params); }finally{ g.restore(); }
      const d=g.getImageData(0,0,W,H).data;
      for(let j=0;j<ny;j++){ const o=j*s*W*4;
        for(let i=0;i<nx;i++) if(d[o+i*s*4+3]>10) grid[j*nx+i]=1; }
      if(st&&st.__stop) break;
    }
    const str=new Uint16Array(ny), stl=new Uint16Array(nx);
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) if(grid[j*nx+i]){ str[j]++; stl[i]++; }
    for(let j=0;j<ny;j++){ if(str[j]>nx*0.85) continue;
      for(let i=0;i<nx;i++) if(grid[j*nx+i]&&stl[i]<=ny*0.85){ const x=i*s, y=j*s; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } }
  }catch(_){ x1=-1; }
  finally{ a.view=former; VIEW.labelFrame(); if(typeof LAB!=='undefined'){ LAB.soundOn=soundOf; LAB.frame(); } }
  if(x1<0) return null;
  return {l:x0/DPR,r:x1/DPR,t:y0/DPR,b:y1/DPR};
}
function refineByInk(a,v){
  /* схемы-панели (schema/hudAware) свёрстаны во весь кадр сами — их не трогаем */
  if(!a||!a.def||a.def.noTrace||a.def.rotate3d||a.def.schema||a.def.hudAware) return v;
  if(!(CW>140&&CH>140)) return v;                                  // полоса над конспектом — своё правило
  const sl=inkTrace(a,v); if(!sl) return v;
  const bw=Math.max(1,sl.r-sl.l), bh=Math.max(1,sl.b-sl.t);
  const fieldOf=prefGet('fitMargin')!=null?+prefGet('fitMargin'):0.88;
  let k=Math.min(CW*fieldOf/bw, CH*fieldOf/bh);
  /* только увеличиваем: что «вылезает» за кадр — это силовые линии и оси,
     они и должны уходить за край */
  if(k<1.12) return v;
  k=Math.min(k,3);
  const ppm0=PX_PER_M*v.scale;
  const cx=(sl.l+sl.r)/2, cy=(sl.t+sl.b)/2;                          // центр следа на экране
  const wx=v.x+(cx-CW/2)/ppm0, wy=v.y-(cy-CH/2)/ppm0;               // он же в мире
  return Object.assign({},v,{x:wx,y:wy,scale:clamp(v.scale*k,ZMIN,ZMAX)});
}
function fitView(){ const a=A(); if(!a) return;
  let v=viewInFrame(a.def,a.params);
  if(prefGet('fitByInk')!==false){ try{ v=refineByInk(a,v); }catch(_){} }
  Object.assign(a.view,v); setZoom(); }
const kzs=()=>clamp(+prefGet('keyZoomStep')||1.8,1.2,2.6);   // настраиваемый шаг зума
$$('#btn-zin').onclick=()=>zoom(kzs());
$$('#btn-zout').onclick=()=>zoom(1/kzs());
$$('#zoomval').onchange=e=>{ const a=A(), v=parseFloat(String(e.target.value).replace(',','.')); if(a&&v) a.view.scale=clamp(v/100,ZMIN,ZMAX); setZoom(); };
$$('#zoomval').onkeydown=e=>e.stopPropagation();
$$('#btn-fit').onclick=fitView;

