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
  if(def.margin&&typeof NB!=='undefined'){ const a0=A(), R=a0&&NB.cardRect(Object.assign({},a0,{pages:null}));
    if(R) prep_.push({l:R.l-6,t:R.t-6,r:R.l+R.w+10,b:R.t+R.h+10}); }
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
function inkTraceAt(a,v,keepGrid){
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
  if(keepGrid&&grid.some(q=>q)) return {l:0,r:CW,t:0,b:CH,grid,nx,ny,k:DPR};   // для разбиения на части нужна вся сетка
  if(x1<0) return null;
  const box={l:x0/DPR,r:x1/DPR,t:y0/DPR,b:y1/DPR};
  return box;
}
/* ---- Постраничный показ схем на телефоне ----
   Сцены-схемы (квантовые опыты, цепи, графики) свёрстаны в ширину: прибор,
   гистограмма, журнал в один ряд. В узком вертикальном кадре телефона такой
   ряд ужимался до полосы посередине, а текст — до 5–7 px. Здесь рисунок
   режется по пустым промежуткам (рекурсивный XY-разрез, как при разборе
   страниц документа) на крупные блоки, и кадр показывает их по одному,
   с переключателем «‹ 1/3 ›». Сама сцена об этом не знает: меняется
   только вид, мировые координаты, ручки и физика те же. */
function inkBlocks(g){
  const {grid,nx,ny}=g, minGap=Math.max(2,Math.round(2*g.k));
  const inkOf=(b)=>{ let n=0; for(let j=b.t;j<=b.b;j++) for(let i=b.l;i<=b.r;i++) n+=grid[j*nx+i]; return n; };
  const shrink=(b)=>{ let {l,r,t,b:bb}=b;
    const col=i=>{ for(let j=t;j<=bb;j++) if(grid[j*nx+i]) return true; return false; };
    const row=j=>{ for(let i=l;i<=r;i++) if(grid[j*nx+i]) return true; return false; };
    while(l<r&&!col(l)) l++; while(r>l&&!col(r)) r--; while(t<bb&&!row(t)) t++; while(bb>t&&!row(bb)) bb--;
    return {l,r,t,b:bb}; };
  const root=shrink({l:0,r:nx-1,t:0,b:ny-1}), total=inkOf(root)||1, rootArea=(root.r-root.l+1)*(root.b-root.t+1);
  /* Все «почти пустые» промежутки по оси: линия считается пустой, если на
     неё попало не больше 3 % её длины — сквозная подпись или тонкая
     стрелка не склеивают две панели в одну. */
  const gapsIn=(b,axis)=>{ const out_=[]; let run=0, start=0;
    const A0=axis==='x'?b.l:b.t, A1=axis==='x'?b.r:b.b, ext=axis==="x"?b.b-b.t+1:b.r-b.l+1, lim=Math.min(3,Math.floor(ext*0.03));
    for(let q=A0;q<=A1+1;q++){ let n=0;
      if(q<=A1){ if(axis==='x'){ for(let j=b.t;j<=b.b&&n<=lim;j++) n+=grid[j*nx+q]; } else { for(let i=b.l;i<=b.r&&n<=lim;i++) n+=grid[q*nx+i]; } }
      const empty=q<=A1&&n<=lim;
      if(empty){ if(!run) start=q; run++; } else { if(run>=minGap&&start>A0) out_.push({axis,at:start,len:run}); run=0; } }
    return out_; };
  let blocks=[root];
  for(let iter=0; iter<6 && blocks.length<4; iter++){
    let pick=null;
    blocks.forEach((b,idx)=>{ for(const ax of ['x','y']) for(const gp of gapsIn(b,ax)){
      const A=ax==='x'?shrink({l:b.l,r:gp.at-1,t:b.t,b:b.b}):shrink({l:b.l,r:b.r,t:b.t,b:gp.at-1});
      const B=ax==='x'?shrink({l:gp.at+gp.len,r:b.r,t:b.t,b:b.b}):shrink({l:b.l,r:b.r,t:gp.at+gp.len,b:b.b});
      const ia=inkOf(A), ib=inkOf(B);
      // мелочь (подпись, стрелка) не отдельная страница: каждая сторона — заметная доля и блока, и всего рисунка
      if(Math.min(ia,ib)<Math.max(total*0.06,(ia+ib)*0.15)) continue;
      // и по площади: строчка с числом — не часть схемы
      const ar=q=>(q.r-q.l+1)*(q.b-q.t+1); if(Math.min(ar(A),ar(B))<rootArea*0.1) continue;
      const score=Math.min(ia,ib)*Math.sqrt(gp.len);
      if(!pick||score>pick.score) pick={idx,A,B,score}; } });
    if(!pick) break;
    blocks.splice(pick.idx,1,pick.A,pick.B);
  }
  return blocks.length>1?blocks:null;
}
/* Части, заданные сценой: def.pageRects — прямоугольники [x0,y0,x1,y1] в
   долях рамки рисунка (y вниз). Нужны там, где панели стоят вплотную и
   пустых промежутков для разреза нет. Каждую часть поджимаем по чернилам. */
function sceneBlocks(g,rects){
  const {grid,nx,ny}=g; let l=nx,r=-1,t=ny,b=-1;
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) if(grid[j*nx+i]){ if(i<l)l=i; if(i>r)r=i; if(j<t)t=j; if(j>b)b=j; }
  if(r<0) return null;
  const W=r-l+1, H=b-t+1, out_=[];
  for(const q of rects){
    let L=Math.max(l,Math.floor(l+q[0]*W)), R=Math.min(r,Math.ceil(l+q[2]*W)-1), T=Math.max(t,Math.floor(t+q[1]*H)), B=Math.min(b,Math.ceil(t+q[3]*H)-1);
    const col=i=>{ for(let j=T;j<=B;j++) if(grid[j*nx+i]) return true; return false; };
    const row=j=>{ for(let i=L;i<=R;i++) if(grid[j*nx+i]) return true; return false; };
    while(L<R&&!col(L)) L++; while(R>L&&!col(R)) R--; while(T<B&&!row(T)) T++; while(B>T&&!row(B)) B--;
    if(R>L&&B>T) out_.push({l:L,r:R,t:T,b:B});
  }
  return out_.length>1?out_:null;
}
function pagesWanted(a){
  return a&&a.def&&(a.def.schema||a.def.margin)&&typeof isNarrow==='function'&&isNarrow()
    &&CW<620&&CH>CW*0.9&&CH>=140&&prefGet('panelPages')!==false
    // у сцен с PV-диаграммой и прочими панелями поверх холста место уже поделено
    &&!['hud','energybox','pvbox','histobox','cmpbox'].some(id=>{ const el=document.getElementById(id);
      return el&&id!=='hud'&&!el.classList.contains('hidden')&&!el.classList.contains('fold')&&el.getBoundingClientRect().width>0; });
}
function pagedView(a,v){
  const prev=a.pages; a.pages=null;
  if(!pagesWanted(a)) return v;
  const D0=DPR; DPR=2; let g=null;
  try{ g=inkTraceAt(a,v,true); }catch(_){ g=null; } finally{ DPR=D0; }
  if(!g||!g.grid) return v;
  const pr=typeof a.def.pageRects==='function'?a.def.pageRects(a.params):a.def.pageRects;
  let bl=pr?sceneBlocks(g,pr):inkBlocks(g);
  /* Сцена с полем тетради: даже если сама помещается целиком, поле
     графиков и формул идёт отдельной частью после неё */
  if(!bl&&a.def.margin) bl=[{l:0,t:0,r:g.nx-1,b:g.ny-1}];
  if(!bl) return v;
  const k0=PX_PER_M*v.scale, sc=1/g.k;
  const toW=(px,py)=>[v.x+(px-CW/2)/k0, v.y-(py-CH/2)/k0];
  const rects=bl.map(b=>{ const [x0,y1]=toW(b.l*sc,b.t*sc), [x1,y0]=toW((b.r+1)*sc,(b.b+1)*sc); return {x0,x1,y0,y1}; });
  if(a.def.margin&&typeof NB!=='undefined'&&NB.cardSpec(a)) rects.push(Object.assign({card:true},rects[rects.length-1]));
  const key=rects.length+':'+a.def.title;
  const k=prev&&prev.key===key?Math.min(prev.k,rects.length-1):0;
  a.pages={rects,k,key,base:Object.assign({},v)};
  return pageView(a);
}
function pageView(a){
  const P=a.pages, r=P.rects[P.k], top=40, pad=12;
  const bw=Math.max(1e-6,r.x1-r.x0), bh=Math.max(1e-6,r.y1-r.y0);
  let sc=Math.min((CW-2*pad)/bw,(CH-top-2*pad)/bh)/PX_PER_M;
  sc=Math.min(sc,P.base.scale*4);                                  // кроху не раздуваем
  const cy=(CH-top)/2+top, k=PX_PER_M*sc;
  return Object.assign({},P.base,{scale:clamp(sc,ZMIN,ZMAX),x:(r.x0+r.x1)/2,y:(r.y0+r.y1)/2+(cy-CH/2)/k});
}
/* Всё, что вне текущей части, приглушаем: соседние панели, попавшие на
   край кадра, иначе выглядят обрезанными кусками. */
function pageMask(ctx){
  const a=A(); if(!a||!a.pages) return;
  const r=a.pages.rects[a.pages.k]; if(r.card) return;             // поле тетради закрывает холст само
  const [x0,y0]=toScreen(r.x0,r.y1), [x1,y1]=toScreen(r.x1,r.y0), p=8;
  ctx.save(); ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.fillStyle=VIEW._halo||css('--canvas')||'#fff'; ctx.globalAlpha=0.82;
  ctx.beginPath(); ctx.rect(0,0,CW,CH); ctx.rect(x0-p,y0-p,x1-x0+2*p,y1-y0+2*p); ctx.fill('evenodd');
  ctx.restore();
}
function pageBar(){
  const a=A(); let bar=document.getElementById('pagebar');
  if(!a||!a.pages){ if(bar) bar.hidden=true; return; }
  if(!bar){
    bar=document.createElement('div'); bar.id='pagebar'; bar.className='pagebar';
    bar.innerHTML='<button type="button" data-d="-1" aria-label="Предыдущая часть">‹</button><span></span><button type="button" data-d="1" aria-label="Следующая часть">›</button>';
    bar.addEventListener('click',e=>{ const btn=e.target.closest('button'); const a2=A(); if(!btn||!a2||!a2.pages) return;
      const n=a2.pages.rects.length; a2.pages.k=(a2.pages.k+(+btn.dataset.d)+n)%n;
      Object.assign(a2.view,pageView(a2)); setZoom(); pageBar(); });
    document.getElementById('cwrap').appendChild(bar);
  }
  bar.hidden=false;
  bar.querySelector('span').textContent=`часть ${a.pages.k+1} из ${a.pages.rects.length}`;
}
function refineByInk(a,v){
  /* схемы-панели (schema/hudAware) свёрстаны во весь кадр сами — их не трогаем */
  if(!a||!a.def||a.def.noTrace||a.def.rotate3d||a.def.schema||a.def.hudAware) return v;
  if(!(CW>140&&CH>140)) return v;                                  // полоса над конспектом — своё правило
  const sl=inkTrace(a,v); if(!sl) return v;
  const bw=Math.max(1,sl.r-sl.l), bh=Math.max(1,sl.b-sl.t);
  const fieldOf=prefGet('fitMargin')!=null?+prefGet('fitMargin'):0.88;
  /* Поле тетради слева занимает свою полосу: рисунок вписываем справа от
     него и при нужде уменьшаем, чтобы подписи не ушли под карточку */
  const R=a.def.margin&&typeof NB!=='undefined'?NB.cardRect(Object.assign({},a,{pages:null})):null;
  const fl=R?R.l+R.w+12:0, fw=CW-fl;
  let k=Math.min(fw*fieldOf/bw, CH*fieldOf/bh);
  /* без поля только увеличиваем: что «вылезает» за кадр — это силовые
     линии и оси, они и должны уходить за край */
  if(!R&&k<1.12) return v;
  if(R&&sl.l>=fl&&k<1.12) k=1;
  k=clamp(k,R?0.35:1,3);
  const ppm0=PX_PER_M*v.scale;
  const cx=(sl.l+sl.r)/2, cy=(sl.t+sl.b)/2;                          // центр следа на экране
  const wx=v.x+(cx-CW/2)/ppm0, wy=v.y-(cy-CH/2)/ppm0;               // он же в мире
  const sc=clamp(v.scale*k,ZMIN,ZMAX), k1=PX_PER_M*sc, shift=(fl+fw/2-CW/2)/k1;   // центр следа — в центр свободной полосы
  if(R&&k===1&&sl.l>=fl) return v;
  return Object.assign({},v,{x:wx-shift,y:wy,scale:sc});
}
function fitView(){ const a=A(); if(!a) return;
  let v=viewInFrame(a.def,a.params);
  if(prefGet('fitByInk')!==false){ try{ v=refineByInk(a,v); }catch(_){} }
  try{ v=pagedView(a,v); }catch(_){ a.pages=null; }
  Object.assign(a.view,v); setZoom(); pageBar(); }
const kzs=()=>clamp(+prefGet('keyZoomStep')||1.8,1.2,2.6);   // настраиваемый шаг зума
$$('#btn-zin').onclick=()=>zoom(kzs());
$$('#btn-zout').onclick=()=>zoom(1/kzs());
$$('#zoomval').onchange=e=>{ const a=A(), v=parseFloat(String(e.target.value).replace(',','.')); if(a&&v) a.view.scale=clamp(v/100,ZMIN,ZMAX); setZoom(); };
$$('#zoomval').onkeydown=e=>e.stopPropagation();
$$('#btn-fit').onclick=fitView;

