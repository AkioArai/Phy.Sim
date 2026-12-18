'use strict';
/* ================================== UI ================================= */
document.querySelectorAll('.tool').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
/* ---- Настройки инструмента ----
   Цвет, толщина и — где это имеет смысл — пунктир. Полоса показывается
   только когда выбран инструмент, который что-то рисует, и одинакова на
   компьютере и на телефоне: на маленьком экране отдельного места под неё
   нет, а так она занимает одну строку у края сцены.

   Толщина хранится МНОЖИТЕЛЕМ, а не абсолютным числом. У линейки своя
   привычная толщина, у карандаша своя; множитель 1 означает «как было
   всегда», поэтому вид уже нарисованного и умолчания не меняются, а
   «жирно» одинаково жирно для любого инструмента. */
const TOOL_COLORS=[['--danger','красный'],['--accent','синий'],['--second','фиолетовый'],
                   ['--measure','оранжевый'],['--ok','зелёный'],['--ink','чёрный']];
const TOOL_WIDTHS=[[0.5,'тонко'],[1,'обычно'],[1.75,'жирно'],[3,'маркер']];
const TOOL_LINES=[['solid','сплошная'],['dash','пунктир'],['dot','точки']];
const TOOL_ALPHA=[[1,'плотно'],[0.65,'полупрозрачно'],[0.35,'едва видно']];
/* Базовый вид каждого инструмента и список того, что у него настраивается.
   `opts` — не украшение: каждый пункт что-то меняет в отрисовке, поэтому
   список у инструментов разный. Стрелки нужны вектору и не нужны кругу;
   заливка — замкнутым фигурам; подпись с числом — измерительным.

   Раньше настраивались только цвет и толщина, да ещё пунктир у двух
   инструментов; всё остальное было зашито в отрисовке намертво. */
const TOOL_STYLE={
  pencil:{c:'--danger',  base:2,   opts:['line','alpha']},
  ruler: {c:'--measure', base:1.4, opts:['line','alpha','arrow','ang','ext','label','unit','dec']},
  circle:{c:'--second',  base:1.4, opts:['line','alpha','label','fill']},
  area:  {c:'--second',  base:1.4, opts:['line','alpha','label','fill']},
  /* Ниже — типы пометок, которых больше нет в стойке: вектор сведён в
     линейку, размерная линия — тоже, транспортир и направляющая убраны.
     Заметка тоже здесь: она перестала быть пометкой на холсте и стала
     карточкой со своим оформлением, но текст, написанный прежними версиями,
     обязан открываться как открывался.
     Описания оставлены, чтобы РАНЕЕ НАРИСОВАННОЕ открывалось как прежде:
     отрисовка берёт основу стиля отсюда по типу пометки. */
  note:  {c:'--measure', base:2,   past:true},
  vector:{c:'--accent',  base:1.4, past:true},
  dim:   {c:'--measure', base:1,   line:'solid', past:true},
  angle: {c:'--accent',  base:1.4, past:true},
  guide: {c:'--accent',  base:1,   line:'dash', past:true},
};
/* Инструменты, которые оставляют пометку на сцене. Список нужен не только
   полосе настроек: у них Shift и Alt заняты рисованием, а не панорамой. */
const DRAWING_TOOLS=new Set(Object.keys(TOOL_STYLE).filter(k=>!TOOL_STYLE[k].past));
/* Shift держит направление: 0°, 45°, 90°. Считаем по мировым координатам —
   оси сцены равномасштабны, поэтому угол на экране получается тот же. */
function subEquation(x0,y0,x,y,hold){
  if(!hold) return [x,y];
  const dx=x-x0, dy=y-y0, d=Math.hypot(dx,dy);
  if(d<1e-9) return [x,y];
  const step_=Math.PI/4, a=Math.round(Math.atan2(dy,dx)/step_)*step_;
  return [x0+d*Math.cos(a), y0+d*Math.sin(a)];
}
/* Пунктир в мировых единицах: рисунок масштабируется зумом, и постоянный
   шаг в пикселях на отдалении сливался бы в сплошную. */
function dashOf(line,w){
  if(line==='dash') return [VIEW.lw(5*w),VIEW.lw(3.5*w)];
  if(line==='dot')  return [VIEW.lw(0.1),VIEW.lw(2.8*w)];
  return EMPTY_DASH;
}
/* Разовый перенос со старого ключа pen: у кого карандаш был настроен, тот
   его настройку и получает, остальные — умолчания. */
if(!S.tstyle){
  S.tstyle={};
  const old=LS.get('pen',null);
  for(const [t,d] of Object.entries(TOOL_STYLE)){
    S.tstyle[t]=Object.assign({}, {c:d.c, k:1}, d.dash!==undefined?{dash:d.dash}:{});
  }
  if(old&&old.c) S.tstyle.pencil={c:old.c,k:(old.w||2)/TOOL_STYLE.pencil.base};
  LS.set('tstyle',S.tstyle);
}
const tstyle=t=>S.tstyle[t]||{c:(TOOL_STYLE[t]||{}).c,k:1};
/* Цвет и толщина, с которыми пометка будет создана. Кладутся в саму пометку
   в момент создания: иначе смена цвета перекрашивала бы нарисованное раньше. */
function markStyle(t){
  const d=TOOL_STYLE[t]||{base:1}, s=tstyle(t);
  const o={c:s.c||d.c, w:(d.base||1)*(s.k||1)};
  const exists=x=>(d.opts||[]).includes(x);
  if(exists('line'))  o.line = s.line!==undefined ? s.line : (d.line||'solid');
  if(exists('alpha')) o.a    = s.a!==undefined ? s.a : 1;
  if(exists('label')) o.lbl  = s.lbl!==undefined ? s.lbl : true;
  if(exists('fill'))  o.fill = s.fill!==undefined ? s.fill : true;
  if(exists('arrow')) o.arr  = s.arr!==undefined ? s.arr : (d.arr||'none');
  if(exists('size'))  o.fs   = s.fs!==undefined ? s.fs : 1;
  if(exists('ext'))   o.ext  = s.ext!==undefined ? s.ext : false;
  if(exists('ang'))   o.ang  = s.ang===true;
  if(exists('unit'))  o.unit = s.unit||'m';
  if(exists('dec'))   o.dec  = s.dec!==undefined ? s.dec : 2;
  /* Старое поле dash держим ради пометок, нарисованных прежними версиями:
     они хранят его в себе и должны рисоваться как рисовались. */
  if(d.dash!==undefined) o.dash=s.dash!==undefined?s.dash:d.dash;
  return o;
}
/* Линия пометки: новое поле line, а если его нет — старое dash. */
function lineOf(an,D){
  if(an.line) return an.line;
  const d=an.dash!==undefined?an.dash:D.dash;
  return d ? 'dash' : (D.line||'solid');
}
/* Единицы длины для линейки. Сцена считает в метрах, поэтому единица —
   это только множитель при выводе: оптике удобнее нанометры, карте — километры. */
const LENGTH_UNITS=[['km',1e-3,'км'],['m',1,'м'],['mm',1e3,'мм'],['nm',1e9,'нм']];
const unitName=u=>(LENGTH_UNITS.find(x=>x[0]===u)||LENGTH_UNITS[1])[2];
const unitFactor=u=>(LENGTH_UNITS.find(x=>x[0]===u)||LENGTH_UNITS[1])[1];

/* ===== ЦВЕТ ИНСТРУМЕНТА =====
   Цвет хранится либо именем переменной темы ('--danger'), либо кодом
   ('#7c3aed'). Первое следует за сменой темы, второе — нет, и это осознанно:
   свой цвет человек подобрал под конкретную картинку. */
const colorToCss=v=>String(v||'').startsWith('#')?v:`var(${v})`;
function colorToHex(v){
  const t=String(v||'');
  if(t.startsWith('#')) return normHex(t);
  return normHex(css(t)||'#888888');
}
function normHex(t){
  t=String(t||'').trim();
  const m=t.match(/^rgba?\(([^)]+)\)$/i);
  if(m){ const [r,g,b]=m[1].split(',').map(x=>Math.round(parseFloat(x))); return rgbToHex(r,g,b); }
  if(/^#[0-9a-f]{3}$/i.test(t)) return '#'+t[1]+t[1]+t[2]+t[2]+t[3]+t[3];
  return /^#[0-9a-f]{6}$/i.test(t) ? t.toLowerCase() : '#888888';
}
const rgbToHex=(r,g,b)=>'#'+[r,g,b].map(x=>clamp(Math.round(x),0,255).toString(16).padStart(2,'0')).join('');
function hsvToRgb(h,s,v){
  h=((h%360)+360)%360; const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return [(r+m)*255,(g+m)*255,(b+m)*255];
}
function rgbToHsv(r,g,b){
  r/=255; g/=255; b/=255;
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
  let h=0;
  if(d){ h = mx===r ? 60*(((g-b)/d)%6) : mx===g ? 60*((b-r)/d+2) : 60*((r-g)/d+4); }
  return [((h%360)+360)%360, mx?d/mx:0, mx];
}
/* Круг рисуем попиксельно: оттенок по углу, насыщенность по радиусу.
   176×176 — тридцать тысяч точек, это доли миллисекунды и считается заново
   только при смене яркости. */
function drawCircle(cv,val){
  const ctx=cv.getContext('2d'), N=cv.width, R=N/2, img=ctx.createImageData(N,N);
  const d=img.data;
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const dx=x-R+0.5, dy=y-R+0.5, r=Math.hypot(dx,dy), i=(y*N+x)*4;
    if(r>R){ d[i+3]=0; continue; }
    const [cr,cg,cb]=hsvToRgb(Math.atan2(dy,dx)*180/Math.PI+90, Math.min(1,r/(R-1)), val);
    d[i]=cr; d[i+1]=cg; d[i+2]=cb;
    d[i+3]=r>R-1.2 ? Math.round(255*(R-r)/1.2) : 255;   // мягкий край вместо лесенки
  }
  ctx.putImageData(img,0,0);
}
function circlePoint(cv,h,s){
  const R=cv.width/2, a=(h-90)*Math.PI/180, r=s*(R-1);
  return [R+r*Math.cos(a), R+r*Math.sin(a)];
}
let paletteClose=null;
function openPalette(anchor,currentItem,take){
  const pop=$('#pop-color'); if(!pop) return;
  const cv=$('#cw-canvas'), val=$('#cw-val'), prev=$('#cw-prev'), hex=$('#cw-hex');
  let [h,sat,v]=rgbToHsv(...[1,3,5].map(i=>parseInt(colorToHex(currentItem).substr(i,2),16)));
  const showIt=()=>{
    const hx=rgbToHex(...hsvToRgb(h,sat,v));
    prev.style.background=hx; hex.value=hx.slice(1);
    const ctx=cv.getContext('2d');
    drawCircle(cv,v);
    const [px,py]=circlePoint(cv,h,sat);
    ctx.lineWidth=2; ctx.strokeStyle=v>0.6&&sat<0.6?'#00000099':'#ffffffcc';
    ctx.beginPath(); ctx.arc(px,py,7,0,7); ctx.stroke();
    ctx.lineWidth=1; ctx.strokeStyle='#00000055';
    ctx.beginPath(); ctx.arc(px,py,8.4,0,7); ctx.stroke();
  };
  const accept=()=>{ take(rgbToHex(...hsvToRgb(h,sat,v))); };
  val.value=Math.round(v*100);
  val.oninput=()=>{ v=+val.value/100; showIt(); };
  val.onchange=accept;
  const looped=e=>{
    const r=cv.getBoundingClientRect(), R=cv.width/2;
    const dx=(e.clientX-r.left)*(cv.width/r.width)-R, dy=(e.clientY-r.top)*(cv.height/r.height)-R;
    h=Math.atan2(dy,dx)*180/Math.PI+90; sat=Math.min(1,Math.hypot(dx,dy)/(R-1));
    showIt();
  };
  cv.onpointerdown=e=>{ cv.setPointerCapture(e.pointerId); looped(e); };
  cv.onpointermove=e=>{ if(e.buttons) looped(e); };
  cv.onpointerup=accept;
  hex.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') hex.blur(); };
  hex.onchange=()=>{
    const hx=normHex('#'+String(hex.value).replace(/[^0-9a-f]/gi,''));
    [h,sat,v]=rgbToHsv(...[1,3,5].map(i=>parseInt(hx.substr(i,2),16)));
    val.value=Math.round(v*100); showIt(); take(hx);
  };
  // готовые цвета темы — внутри палитры, а не в самой полосе
  const ps=$('#cw-presets'); ps.innerHTML='';
  for(const [cv2,name] of TOOL_COLORS){
    const b=document.createElement('button');
    b.type='button'; b.className='cw-p'+(currentItem===cv2?' on':''); b.title=name;
    b.style.background=`var(${cv2})`;
    b.onclick=()=>{ take(cv2); closePalette(); };
    ps.appendChild(b);
  }
  $('#cw-ok').onclick=()=>{ accept(); closePalette(); };
  showIt();
  document.querySelectorAll('.pop').forEach(x=>{ if(x!==pop) x.classList.add('hidden'); });
  pop.style.visibility='hidden'; pop.classList.remove('hidden');
  const r=anchor.getBoundingClientRect(), w=pop.offsetWidth, hh=pop.offsetHeight;
  pop.style.left=clamp(r.left+r.width/2-w/2,8,innerWidth-w-8)+'px';
  pop.style.top=clamp(r.top-hh-8, 8, innerHeight-hh-8)+'px';
  pop.style.visibility='visible';
  paletteClose=closePalette;
}
function closePalette(){ const p=$('#pop-color'); if(p) p.classList.add('hidden'); paletteClose=null; }
/* Последние цвета: три кружка рядом с палитрой. Возврат к только что
   использованному цвету — самое частое действие, а искать его заново в круге
   каждый раз утомительно. */
function rememberColor(v){
  const wasBefore=(S.recentColors||[]).filter(x=>x!==v);
  S.recentColors=[v,...wasBefore].slice(0,6);
  LS.set('recentColors',S.recentColors);
}
function renderToolbar(){
  const bar=$('#penbar'); if(!bar) return;
  /* Полосу показываем только живым рисующим инструментам. Описания «былых»
     типов пометок в TOOL_STYLE остались ради старых рисунков — настраивать
     в них нечего, инструмента с таким именем в стойке уже нет. */
  const def=TOOL_STYLE[S.tool];
  const isLive=!!def && !def.past;
  bar.classList.toggle('hidden', !isLive);
  $('#cwrap').classList.toggle('has-toolbar', isLive);
  if(!isLive) return;
  const s=tstyle(S.tool);
  const ws=$('#pb-widths'), ex=$('#pb-extra'), rec=$('#pb-recent');
  ws.innerHTML=''; ex.innerHTML=''; rec.innerHTML='';
  const save=upd=>{ if(upd.c) rememberColor(upd.c);
                    S.tstyle=Object.assign({}, S.tstyle, {[S.tool]:Object.assign({}, tstyle(S.tool), upd)});
                    LS.set('tstyle',S.tstyle); renderToolbar(); };
  const exists=x=>(def.opts||[]).includes(x);

  /* ЦВЕТ. Кружок открывает круговую палитру; рядом — три последних цвета.
     Шести готовых кнопок в полосе больше нет: они ушли внутрь палитры, а
     место заняли те цвета, которыми человек действительно только что рисовал. */
  const curColor=s.c||def.c;
  const point=$('#pb-color');
  if(point){
    point.style.setProperty('--pc', colorToCss(curColor));
    point.onclick=e=>{ e.stopPropagation(); openPalette(point,curColor,v=>save({c:v})); };
  }
  for(const v of (S.recentColors||[]).filter(v=>v!==curColor).slice(0,3)){
    const b=document.createElement('button');
    b.type='button'; b.className='pb-dot pb-mini'; b.title='Недавний цвет';
    b.style.setProperty('--pc',colorToCss(v));
    b.innerHTML='<i></i>';
    b.onclick=()=>save({c:v});
    rec.appendChild(b);
  }

  /* ТОЛЩИНА числом. Четыре заготовки не покрывали ни тонкой разметки, ни
     жирного маркера для доски, а «жирно» у линейки и у карандаша означало
     разное. Вводим толщину в пикселях — она и хранится множителем к базовой
     толщине инструмента, поэтому нарисованное раньше не меняется. */
  {
    const px=+((def.base||1)*(s.k||1)).toFixed(2);
    const box=document.createElement('div'); box.className='pb-num'; box.title='Толщина линии, пикселей';
    box.innerHTML=`<button class="pb-nb" data-d="-1" tabindex="-1">−</button>`+
                  `<input class="pb-ni" inputmode="decimal" value="${px}">`+
                  `<span class="pb-nu">px</span>`+
                  `<button class="pb-nb" data-d="1" tabindex="-1">+</button>`;
    const inp=box.querySelector('.pb-ni');
    const put=v=>{ v=clamp(+v||0.1,0.2,24); save({k:v/(def.base||1)}); };
    inp.onchange=()=>put(String(inp.value).replace(',','.'));
    inp.onkeydown=e=>{ e.stopPropagation();
      if(e.key==='Enter'){ inp.blur(); return; }
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){ e.preventDefault();
        put((+String(inp.value).replace(',','.')||1)+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?1:0.2)); } };
    box.querySelectorAll('.pb-nb').forEach(b2=>b2.onclick=()=>
      put((+String(inp.value).replace(',','.')||1)+(+b2.dataset.d)*0.2));
    ws.appendChild(box);
    const inverse=document.createElement('span'); inverse.className='pb-prev';
    inverse.style.setProperty('--pw',Math.max(1,Math.min(22,px))+'px');
    inverse.style.setProperty('--pc',colorToCss(curColor));
    inverse.innerHTML='<i></i>';
    ws.appendChild(inverse);
  }

  /* Остальные свойства — сегментами. Показываем только то, что этот
     инструмент действительно умеет: список объявлен в TOOL_STYLE.opts.
     В самой полосе остаётся только то, что меняют по ходу рисования; всё
     прочее уходит в «Ещё» строками с подписями — иначе у линейки полоса
     разрасталась почти на тысячу пикселей и не влезала в сцену. */
  const moreBox=$('#tm-body'); if(moreBox) moreBox.innerHTML='';
  let inMore=0;
  const groupOf=(title_,itemsOf,currentOne,at_,inStrip)=>{
    const g=document.createElement('div'); g.className='pb-seg'; g.title=title_;
    for(const [v,caption_,markup] of itemsOf){
      const b=document.createElement('button');
      b.type='button'; b.className='pb-s'+(currentOne===v?' on':''); b.title=caption_;
      b.innerHTML=markup||caption_;
      b.onclick=()=>at_(v);
      g.appendChild(b);
    }
    if(inStrip||!moreBox){ ex.appendChild(g); return; }
    const line__=document.createElement('div'); line__.className='tm-row';
    const name_=document.createElement('span'); name_.className='tm-l'; name_.textContent=title_;
    line__.append(name_,g); moreBox.appendChild(line__); inMore++;
  };
  if(exists('line')){
    const cur=s.line!==undefined?s.line:(def.line||'solid');
    /* На компьютере тип линии стоит в полосе, на телефоне уезжает в «⋯»:
       там на всю полосу 368 пикселей, и три кнопки типа линии — это ровно
       та разница, после которой полоса начинает ползать вбок. */
    groupOf('Тип линии',TOOL_LINES.map(([v,n])=>[v,n,`<i class="ln-${v}"></i>`]),cur,v=>save({line:v}),!isNarrow());
  }
  /* ПРОЗРАЧНОСТЬ ползунком. Три ступени — грубо: между «полупрозрачно» и
     «едва видно» лежит почти всё, что нужно для подложки под чертёж. */
  if(exists('alpha')){
    const a1=Math.round((s.a!==undefined?s.a:1)*100);
    const box=document.createElement('div'); box.className='pb-alpha'; box.title='Прозрачность';
    box.innerHTML=`<input type="range" min="5" max="100" step="5" value="${a1}">`+
                  `<input class="pb-ap" inputmode="numeric" value="${a1}"><span class="pb-nu">%</span>`;
    const [floor,num_]=[box.querySelector('input[type=range]'),box.querySelector('.pb-ap')];
    // тянем — видно сразу, сохраняем по отпусканию: перерисовка полосы на
    // каждом шаге обрывала бы сам жест
    floor.oninput=()=>{ num_.value=floor.value; };
    floor.onchange=()=>save({a:+floor.value/100});
    num_.onchange=()=>save({a:clamp(+num_.value||100,5,100)/100});
    num_.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') num_.blur(); };
    ex.appendChild(box);
  }
  if(exists('arrow')){
    const cur=s.arr!==undefined?s.arr:(def.arr||'none');
    groupOf('Стрелки',[['none','без стрелок','—'],['end','на конце','→'],['both','с обеих сторон','↔']],
      cur,v=>save({arr:v}));
  }
  if(exists('ang')){
    const on=s.ang===true;
    groupOf('Угол к горизонтали',[[false,'без угла','·'],[true,'показывать угол','∠']],on,v=>save({ang:v}));
  }
  if(exists('size')){
    const cur=s.fs!==undefined?s.fs:1;
    groupOf('Кегль подписи',[[0.85,'мелко','<span style="font-size:9px">А</span>'],
                            [1,'обычно','<span style="font-size:12px">А</span>'],
                            [1.35,'крупно','<span style="font-size:15px">А</span>']],
      cur,v=>save({fs:v}));
  }
  if(exists('fill')){
    const on=s.fill!==false;
    groupOf('Заливка',[[true,'с заливкой','<i class="fl on"></i>'],[false,'без заливки','<i class="fl"></i>']],
      on,v=>save({fill:v}));
  }
  if(exists('ext')){
    const on=s.ext===true;
    groupOf('Выноски как на чертеже',[[false,'простая линия','—'],[true,'с выносками','⟷']],
      on,v=>save({ext:v}));
  }
  if(exists('unit')){
    const cur=s.unit||'m';
    groupOf('Единица измерения',LENGTH_UNITS.map(([v,,n])=>[v,n,n]),cur,v=>save({unit:v}));
  }
  if(exists('dec')){
    const cur=s.dec!==undefined?s.dec:2;
    groupOf('Знаков после запятой',[0,1,2,3].map(v=>[v,v+' знаков после запятой',String(v)]),cur,v=>save({dec:v}));
  }
  if(exists('label')){
    const on=s.lbl!==false;
    groupOf('Подпись с числом',[[true,'показывать число','1,2'],[false,'без числа','·']],
      on,v=>save({lbl:v}));
  }
  /* Кнопка «Ещё» появляется только когда за ней что-то есть. */
  const moreBtn=$('#pb-more');
  if(moreBtn){
    moreBtn.classList.toggle('hidden',!inMore);
    moreBtn.onclick=e=>{ e.stopPropagation();
      const pop=$('#pop-toolmore');
      if(!pop.classList.contains('hidden')){ pop.classList.add('hidden'); return; }
      document.querySelectorAll('.pop').forEach(x=>x.classList.add('hidden'));
      pop.style.visibility='hidden'; pop.classList.remove('hidden');
      const r=moreBtn.getBoundingClientRect(), w=pop.offsetWidth, hh=pop.offsetHeight;
      pop.style.left=clamp(r.left+r.width/2-w/2,8,innerWidth-w-8)+'px';
      pop.style.top=clamp(r.top-hh-8,8,innerHeight-hh-8)+'px';
      pop.style.visibility='visible';
    };
  }
  /* Сброс к исходному виду: настроек стало много, и вернуть инструмент
     к заводскому состоянию щелчками было бы долго. Кнопка стоит в разметке
     последней, чтобы «Ещё» и сброс не уезжали за край прокруткой полосы. */
  const resetOne=$('#pb-reset');
  if(resetOne) resetOne.onclick=()=>{ const t=Object.assign({}, S.tstyle); delete t[S.tool];
                                S.tstyle=t; LS.set('tstyle',S.tstyle); renderToolbar(); };
}
/* Размерная линия была отдельным инструментом, хотя строит то же измерение,
   что и линейка, — отличалась только оформлением концов. Держать ради этого
   вторую кнопку в стойке незачем: у линейки есть переключатель «с выносками».
   Старые пометки типа dim продолжают рисоваться как раньше (TOOL_STYLE.dim). */
function rulerWithLeaders(){ rulerInMode({ext:true,arr:'none'}); }
/* Вектор был отдельным инструментом и строил тот же отрезок, что линейка, —
   отличался стрелкой на конце. Теперь это её настройка. */
function asVector(){ rulerInMode({arr:'end',ext:false}); }
function rulerInMode(mode){
  S.tstyle=Object.assign({}, S.tstyle, {ruler:Object.assign({}, tstyle('ruler'), mode)});
  LS.set('tstyle',S.tstyle);
  setTool('ruler');
}
function setTool(t){
  const a=A(); if(a&&a.draft&&a.draft.type!==t) a.draft=null;   // бросаем недорисованное
  if(t!=='select') S.sel=[];                                    // выбор живёт только внутри своего инструмента
  S.tool=t;
  document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  renderToolbar();
  const CUR={pan:'grab',eraser:'cell',note:'text',select:'default'};
  const im=modelTool(t);
  $('#cwrap').style.cursor=im?(im.cursor||'pointer'):(CUR[t]||'crosshair');
  if(im&&im.hint) toast(im.name+': '+im.hint);
  // подсказка, как завершить многоточечный инструмент
  if(t==='select') toast('Выделение: клик по рисунку — выбрать, протяг — обвести рамкой, Delete — удалить');
  else if(t==='area') toast('Площадь: кликайте вершины, двойной клик — замкнуть');
}
/* Копирование в буфер: clipboard API работает только в защищённом контексте,
   поэтому для http-адресов локальной сети оставлен запасной путь. */
function copyText(t){
  try{
    if(navigator.clipboard&&window.isSecureContext) { navigator.clipboard.writeText(t); return true; }
  }catch(_){}
  try{
    const ta=document.createElement('textarea');
    ta.value=t; ta.style.cssText='position:fixed;opacity:0;left:-9999px';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove(); return true;
  }catch(_){ return false; }
}
$$('#btn-snap').onclick=()=>{ S.snap=!S.snap; LS.set('snap',S.snap);
  $('#btn-snap').classList.toggle('on',S.snap); toast('Привязка: '+(S.snap?'вкл':'выкл')); };
$$('#btn-snap').classList.toggle('on',S.snap);
$$('#btn-clear').onclick=()=>{ const a=A(); if(a){ annSnapshot(a); a.annos=[]; toast('Пометки стёрты (Ctrl+Z вернёт)'); } };
/* Координаты под курсором: постоянная подсказка у указателя — как строка
   состояния в CAD. Работает с любым инструментом, ничего не рисует в сцену. */
$$('#btn-coords').onclick=()=>{
  S.coords=!S.coords; LS.set('coords',S.coords);
  $('#btn-coords').classList.toggle('on',S.coords);
  toast('Координаты под курсором: '+(S.coords?'вкл':'выкл'));
};
$$('#btn-coords').classList.toggle('on',S.coords);
$$('#cwrap').addEventListener('pointermove',e=>{
  const r=scene.getBoundingClientRect();
  const px=e.clientX-r.left, py=e.clientY-r.top;
  const out=px<0||py<0||px>r.width||py>r.height;
  /* S.ptr нужен всегда — по нему всплывают ручки перетаскивания под курсором;
     S.mouse наполняем только когда включены координаты под курсором. */
  S.ptr = out ? null : {px,py};
  if(!S.coords||out){ S.mouse=null; return; }
  const [wx,wy]=toWorld(px,py); S.mouse={x:wx,y:wy};
});
$$('#cwrap').addEventListener('pointerleave',()=>{ S.mouse=null; S.ptr=null; });

/* ===== Папки в панели инструментов =====
   Панель разрослась, поэтому кнопки собраны в сворачиваемые группы. */
function initRailGroups(){
  const open=LS.get('railGroups',{classic:true,sect:true,build:true});
  document.querySelectorAll('.railgrp').forEach(g=>{
    const id=g.dataset.grp;
    g.classList.toggle('closed',open[id]===false);
    g.querySelector('.grphead').onclick=()=>{
      const closed=g.classList.toggle('closed');
      const st=LS.get('railGroups',{}); st[id]=!closed; LS.set('railGroups',st);
    };
  });
}
initRailGroups();


/* ===== ИНСТРУМЕНТЫ МОДЕЛИ =====
   Общие инструменты (карандаш, линейка…) работают с любой сценой. Инструмент
   модели принадлежит одной симуляции и действует на саму модель: выделить
   тело и передвинуть его, протянуть стрелку скорости, навести ракету.
   Симуляция объявляет их в def.tools — массив или функция параметров:
     {id, name, icon (svg-разметка 24×24), hint, cursor,
      down(т) → false, если нажатие не попало; move(т); up(т);
      hover(т) — подсветка под курсором; key(клавиша, т) → true, если обработана;
      overlay(octx, т) — рисунок инструмента поверх сцены}
   т — контекст: {a, p, s, wx, wy, px, py, ppm, shift, выбор, set(ключ, значение)}.
   set округляет до шага параметра и держит в его пределах; пока тянут,
   сцена перезапускается с новыми параметрами, а в историю отмены и в поля
   параметров значение попадает, когда кнопку отпустили. */
/* Собрать условие задачи в модели: открыть сцену, вернуть параметры к
   умолчаниям и наложить на них значения из условия (pr.setup). */
function buildStatement(pr){
  if(!pr||!pr.sim||!SIMS[pr.sim]) return;
  openSim(pr.sim); const a=A(); if(!a) return;
  const v={}; for(const q of a.def.params) if(q.key) v[q.key]=q.default;
  Object.assign(v,pr.setup||{});
  loadPreset(v); S.playing=false;
  if(typeof isNarrow==='function'&&isNarrow()&&typeof openSimMobile==='function') try{ openSimMobile(); }catch(_){}
  toast('Условие собрано в модели — запустите её');
}
function modelTools(a){
  a=a||A(); if(!a||!a.def.tools) return [];
  try{ const t=typeof a.def.tools==='function'?a.def.tools(a.params):a.def.tools; return t||[]; }catch(_){ return []; }
}
function modelTool(id){ if(!id||!/^sim:/.test(id)) return null; return modelTools().find(x=>'sim:'+x.id===id)||null; }
function toolContext(a,px,py,e){
  const [wx,wy]=px==null?[NaN,NaN]:toWorld(px,py);
  a.tools_=a.tools_||{};
  const touched=a.tools_.touched||(a.tools_.touched=new Set());
  return {a,p:a.params,s:a.state,wx,wy,px,py,ppm:ppm(),shift:!!(e&&e.shiftKey),choice:a.tools_,toScreen,
    set(key,v){ const pd=(a.def.params||[]).find(x=>x.key===key); if(!pd||!isFinite(v)) return;
      if(isFinite(pd.min)) v=Math.max(pd.min,v); if(isFinite(pd.max)) v=Math.min(pd.max,v);
      if(pd.step) v=round(Math.round(v/pd.step)*pd.step,pd.step);
      if(a.params[key]!==v){ a.params[key]=v; touched.add(key); } }};
}
/* значения, изменённые инструментом, — в поля параметров (без перестройки панели) */
function paramField(key,v){
  const d=document.querySelector(`#params .param[data-key="${key}"]`); if(!d) return;
  const inp=d.querySelector('input[data-num]'); if(inp&&document.activeElement!==inp) inp.value=v;
  const rz=d.querySelector('.p-rng'); if(rz) rz.value=v;
}
function applyTool(a,totalOf){
  const t=a.tools_&&a.tools_.touched; if(!t||!t.size) return;
  for(const k of t) paramField(k,a.params[k]);
  if(totalOf){ restart(a); pushUndo(a); t.clear();
    document.querySelectorAll('#params .param').forEach(d=>{ const pd=(a.def.params||[]).find(x=>x.key===d.dataset.key);
      if(pd) d.classList.toggle('changed',String(a.params[pd.key])!==String(initialOf(a.def,pd))); }); }
  else { a.state=a.def.init(a.params); a.hist=[]; a.tick=0; }
}

/* ===== Инструменты конкретной симуляции в левой панели =====
   Раньше ctxTools жили только в меню по правой кнопке — на телефоне туда
   вообще не попасть. Теперь они рисуются кнопками в общей папке. */
function renderSimTools(){
  const box=$('#simtools'), sep=$('#grp-build'); if(!box) return;
  const a=A();
  const items=(a&&a.def.ctxTools)? a.def.ctxTools(a.params) : [];
  const own=a?modelTools(a):[];
  box.innerHTML=''; sep.style.display=(items.length||own.length)?'':'none';
  for(const t of own){
    const b=document.createElement('button');
    b.className='iconbtn tool simtool simtool-m'+(S.tool==='sim:'+t.id?' on':''); b.dataset.tool='sim:'+t.id;
    b.title=t.name+(t.hint?' — '+t.hint:''); b.setAttribute('aria-label',t.name);
    b.innerHTML=`<svg viewBox="0 0 24 24">${t.icon||'<circle cx="12" cy="12" r="5"/>'}</svg>`;
    b.onclick=()=>setTool('sim:'+t.id);
    box.appendChild(b);
  }
  // выбранный инструмент модели остался от другой сцены — возвращаемся к перемещению
  if(/^sim:/.test(S.tool||'')&&!own.some(t2=>'sim:'+t2.id===S.tool)) setTool('pan');
  items.forEach((it,i)=>{
    const b=document.createElement('button');
    b.className='iconbtn simtool';
    // «● » в начале подписи означает выбранный инструмент симуляции
    const on=/^●/.test(it.label);
    b.classList.toggle('on',on);
    b.title=it.label.replace(/^[●○]\s*/,'');
    b.textContent=simToolGlyph(it.label,i);
    b.onclick=()=>{
      const cur=A(); if(!cur) return;
      it.on(cur.params); cur.state=cur.def.init(cur.params);
      renderSimTools();
    };
    box.appendChild(b);
  });
}
/* Короткий значок для кнопки: берём осмысленную букву из подписи. */
function simToolGlyph(label,i){
  const t=label.replace(/^[●○]\s*/,'').toLowerCase();
  if(/провод|wire/.test(t)) return '╱';
  if(/резистор/.test(t))    return 'R';
  if(/конденсатор/.test(t)) return 'C';
  if(/катушк|индуктив/.test(t)) return 'L';
  if(/лампа|нагруз/.test(t)) return '⊗';
  if(/батаре|источник|эдс/.test(t)) return '⎓';
  if(/ключ|выключ/.test(t)) return '⌁';
  if(/стереть|удал|ласт/.test(t)) return '⌫';
  if(/отменить|назад/.test(t)) return '↶';
  if(/вывод|выход/.test(t))  return 'B';
  if(/груз|масса/.test(t))   return 'm';
  if(/блок/.test(t))         return '◎';
  if(/опор|закреп/.test(t))  return '⊥';
  if(/нить|верёвк/.test(t))  return '│';
  return String(i+1);
}
function toggleSidebar(force){
  const sb=$('#sidebar');
  const hide = force===undefined ? !sb.classList.contains('hidden') : force;
  sb.classList.toggle('hidden',hide);
  $('#btn-rail').setAttribute('aria-pressed',String(!hide));
}
$$('#btn-rail').onclick=()=>toggleSidebar();
$$('#side-close').onclick=()=>toggleSidebar(true);
/* в полноэкранном режиме накладная панель тем закрывается сразу после выбора темы */
function autoCloseRail(){
  if($('#app').classList.contains('simfull')||$('#app').classList.contains('mid')){
    $('#sidebar').classList.add('hidden');
    $('#btn-rail').setAttribute('aria-pressed','false');
  }
}
const tabOn=s=>['#tab-topics','#tab-search','#tab-marks'].forEach(x=>$(x).classList.toggle('on',x===s));
$$('#tab-topics').onclick=()=>{ S.markMode=false; tabOn('#tab-topics'); $('#search').value=''; renderTree(); };
$$('#tab-search').onclick=()=>{ tabOn('#tab-search'); $('#sidebar').classList.remove('hidden'); $('#search').focus(); };
/* Закладки — переключатель: второе нажатие возвращает полный список тем.
   Раньше режим закладок включался навсегда: на «стенде» панель с ними нельзя
   было закрыть кнопкой, а «Содержание» потом открывалось всё с теми же
   закладками вместо курса. */
function bookmarkMode(on){
  S.markMode=!!on; tabOn(on?'#tab-marks':'#tab-topics');
  if(!on&&$('#search').value&&document.documentElement.dataset.lay==='bench') $('#search').value='';
  renderTree($('#search').value);
  const z=$('#tab-marks'); if(z) z.setAttribute('aria-pressed',String(!!on));
  document.querySelectorAll('#side-seg button').forEach(b=>b.classList.toggle('on',(b.dataset.m==='1')===!!on));
  if(typeof mark9==='function') mark9();
}
document.querySelectorAll('#side-seg button').forEach(b=>b.onclick=()=>bookmarkMode(b.dataset.m==='1'));
/* Закладки — своё маленькое меню у кнопки, а не режим панели содержания:
   раньше они открывали ту же панель, что и «Содержание», и после них
   содержание приходилось переключать обратно на весь курс. */
function marksPop(){
  let pop=document.getElementById('marks-pop');
  const shut=()=>{ pop.classList.add('hidden'); $('#tab-marks').classList.remove('on'); };
  if(pop&&!pop.classList.contains('hidden')){ shut(); return; }
  if(!pop){ pop=document.createElement('div'); pop.id='marks-pop'; pop.className='pop marks-pop hidden'; document.body.append(pop);
    document.addEventListener('pointerdown',e=>{ if(pop.classList.contains('hidden')) return;
      if(!e.target.closest('#marks-pop,#tab-marks')) shut(); },true);
    document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!pop.classList.contains('hidden')) shut(); }); }
  const t=S.topic, on=!!(t&&S.marks.includes(t.id));
  const list=S.marks.map(id=>ALL.find(x=>x.id===id)).filter(Boolean);
  const e_=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  pop.innerHTML='<div class="ttl">Закладки</div>'
    +(t?`<button class="item mk-toggle${on?' on':''}" type="button"><span class="mk-star">${on?'★':'☆'}</span>${on?'Убрать эту тему':'Добавить эту тему'}<small>${e_(t.title)}</small></button>`:'')
    +(list.length?`<div class="mk-list">${list.map(x=>`<button class="item mk-go${t&&x.id===t.id?' cur':''}" type="button" data-to="${x.id}"><span class="mk-sec">${e_(x.section||'')}</span>${e_(x.title)}</button>`).join('')}</div>`
      :'<div class="mk-empty">Пока пусто. Отмечайте темы, к которым хотите вернуться.</div>');
  const r=$('#tab-marks').getBoundingClientRect();
  pop.style.position='fixed'; pop.style.top=(r.bottom+6)+'px'; pop.style.right=Math.max(8,innerWidth-r.right)+'px'; pop.style.left='auto';
  pop.classList.remove('hidden'); $('#tab-marks').classList.add('on');
  const tg=pop.querySelector('.mk-toggle'); if(tg) tg.onclick=()=>{ toggleMark(t.id); shut(); marksPop(); };
  pop.querySelectorAll('.mk-go').forEach(b=>b.onclick=()=>{ shut(); openTopic(b.dataset.to); });
}
$$('#tab-marks').onclick=e=>{ if(e) e.stopPropagation(); marksPop(); };
$$('#search').oninput=e=>{ S.markMode=false; renderTree(e.target.value); };
$$('#search').onkeydown=e=>e.stopPropagation();

$$('#btn-simhide').onclick=()=>{
  const p=$('#simpane'), was=p.classList.contains('hidden');
  /* Во весь экран конспекта нет, и спрятать поверх этого ещё и сцену значило
     остаться с пустым экраном: не видно ни текста, ни модели. «Скрыть
     симуляцию» — это «хочу читать», поэтому полный экран снимаем. */
  if(!was && $('#app').classList.contains('simfull')){
    $('#app').classList.remove('simfull');
    if(!$('#app').classList.contains('mid')){
      $('#sidebar').classList.remove('hidden');
      $('#btn-rail').setAttribute('aria-pressed','true');
    }
  }
  p.classList.toggle('hidden');
  if(isNarrow()){
    // на узком экране сцена всегда во весь экран, разделителя нет
    $('#splitter').classList.add('hidden');
    $('#content').classList.add('wide');
  } else {
    $('#splitter').classList.toggle('hidden',!was);
    $('#content').classList.toggle('wide',p.classList.contains('hidden'));
  }
  if(was) requestAnimationFrame(resize); else resize();
};
/* Полноэкранный режим браузера (F11, кнопка окна) меняет размер без
   события resize в некоторых оболочках — пересчитываем сцену явно. */
document.addEventListener('fullscreenchange',()=>requestAnimationFrame(()=>{ try{ resize(); fitView(); }catch(_){} }));
$$('#btn-simfull').onclick=()=>{
  if(!S.active){ toast('Сначала откройте симуляцию из формулы'); return; }
  const on=$('#app').classList.toggle('simfull');
  $('#simpane').classList.remove('hidden'); $('#splitter').classList.remove('hidden');
  /* входя в полный экран, прячем список тем; выходя — возвращаем.
     Кнопкой ☰ (или клавишей B) его можно открыть поверх симуляции в любой момент. */
  const sb=$('#sidebar');
  const closeIt= on || $('#app').classList.contains('mid');   // на средней ширине панель поверх и так закрыта
  sb.classList.toggle('hidden',closeIt);
  $('#btn-rail').setAttribute('aria-pressed',String(!closeIt));
  if(on) toast('Содержание — кнопка слева вверху или клавиша B');
  if(typeof mark9==='function') mark9();
  requestAnimationFrame(resize);
};
$$('#btn-play').onclick=()=>{
  const a=A(); if(!a) return;
  if(!S.playing && a.state.event){                        // продолжаем прогон дальше, а не начинаем заново
    a.state.done=a.state.done||{};
    a.state.done[a.state.event.type]=true;                // это событие уже отработали
    a.state.event=null; a.state.__stop=null;
    $('#eventflag').classList.add('hidden');
  }
  S.playing=!S.playing; setPlayIcon();
};
function setPlayIcon(){
  const pl=S.playing;
  $('#ic-play').style.display=pl?'none':'block'; $('#ic-pause').style.display=pl?'block':'none';
  /* Та же пара иконок на нижней панели телефона. Раньше её здесь не было,
     и кнопка «пуск» на телефоне не переключалась визуально, хотя симуляция шла. */
  for(const [a,b] of [['#ic-mbplay','#ic-mbpause'],['#ic-mbplay2','#ic-mbpause2'],
                      ['#ic-scplay','#ic-scpause']]){
    const p=$(a), q=$(b);
    if(p&&q){ p.style.display=pl?'none':'block'; q.style.display=pl?'block':'none'; }
  }
}
function doReset(){ const a=A(); if(!a) return; restart(a); toast('Симуляция сброшена'); }
$$('#btn-reset').onclick=()=>{ if(!A()) return;
  if(prefGet('confirmReset')) askConfirm('Сбросить симуляцию к начальному состоянию?',doReset);
  else doReset(); };
$$('#btn-undo').onclick=globalUndo; $('#btn-redo').onclick=redo;
$$('#btn-makeout').onclick=()=>{
  const a=A(); if(!a||!a.def.makeOutput) return;
  a.def.makeOutput(a.params); a.state=a.def.init(a.params);
  toast('Вывод B создан в конце цепи');
};
$$('#btn-graph').onclick=()=>{ S.graphOn=!S.graphOn; $('#gbox').classList.toggle('off',!S.graphOn);
  $('#btn-graph').setAttribute('aria-pressed',String(S.graphOn)); requestAnimationFrame(resize); };

/* ---------------- Разделители панелей ----------------
   Пальцем разделители тянулись рывками. Три причины, все три лечатся здесь.

   1. Без `touch-action:none` браузер считает протяг по узкой полоске началом
      прокрутки, перехватывает жест и присылает `pointercancel` — палец едет,
      панель стоит, потом скачком догоняет. Именно это видно на планшете в
      режиме компьютера, где разделители вообще доступны пальцу.
   2. Без захвата указателя события теряются, стоит пальцу соскользнуть с
      полоски в пять пикселей — а соскальзывает он всегда.
   3. `resize()` на каждом `pointermove` пересобирает холсты и перерисовывает
      сцену. Палец шлёт до 240 событий в секунду, кадров при этом 60: три
      четверти работы выбрасывалось, а очередь ввода забивалась. Теперь
      раскладка пересчитывается один раз в кадр.

   Двойной клик по разделителю сворачивает панель — на это не влияет. */
function drag_(grip, begin_, lead){
  let thrust=null, waits=false;
  const frame=()=>{ if(waits) return; waits=true;
    requestAnimationFrame(()=>{ waits=false; if(thrust) resize(); }); };
  grip.addEventListener('pointerdown',e=>{
    if(e.button!==undefined && e.button!==0) return;
    thrust=begin_(e); grip.classList.add('drag');
    try{ grip.setPointerCapture(e.pointerId); }catch(_){}
    e.preventDefault();
  });
  grip.addEventListener('pointermove',e=>{ if(!thrust) return; lead(e,thrust); frame(); });
  const end=e=>{
    if(!thrust) return;
    thrust=null; grip.classList.remove('drag');
    try{ grip.releasePointerCapture(e.pointerId); }catch(_){}
    requestAnimationFrame(resize);
  };
  grip.addEventListener('pointerup',end);
  grip.addEventListener('pointercancel',end);   // браузер отобрал жест
  grip.addEventListener('lostpointercapture',end);
}

/* нижняя панель симуляции: перетаскивание высоты + сворачивание двойным кликом */
const bottom=$('#simbottom'), hsplit=$('#hsplit');
drag_(hsplit,
  e=>({y:e.clientY,h:bottom.getBoundingClientRect().height}),
  (e,t)=>{
    const max=$('#simpane').getBoundingClientRect().height-180;
    const h=clamp(t.h-(e.clientY-t.y),0,Math.max(60,max));
    bottom.classList.toggle('collapsed',h<24);
    bottomHeight=h; LS.set('bottomH',h);
    bottom.style.height=h+'px';
  });
hsplit.addEventListener('dblclick',()=>{
  const col=bottom.classList.toggle('collapsed');
  if(!col){ bottomHeight=300; LS.set('bottomH',300); bottom.style.height='300px'; }
  requestAnimationFrame(resize);
});

drag_($('#splitter'),
  ()=>({}),
  e=>{
    /* Запоминаем долю, а не пиксели: пиксели, выставленные в альбомной
       ориентации, переживали поворот — сцена в 740 px оставалась на экране
       в 820, а на iPad Pro конспект сжимался в ноль. */
    if(document.documentElement.dataset.lay==='bench'){      // конспект слева от разделителя, стенд справа
      const w=clamp(e.clientX-$('#content').getBoundingClientRect().left,340,Math.max(340,innerWidth-560));
      LS.set('b9NotesW',w); $('#content').style.setProperty('--b9-nw',w+'px'); return;
    }
    const k=columnsOf(); if(!k) return;
    const w=clamp(innerWidth-e.clientX-k.onRight,300,Math.max(300,k.available-360));
    LS.set('simFrac',w/k.available);
    layoutColumns();
  });
// на средней ширине панель тем лежит поверх текста: касание по тексту её убирает
$$('#content').addEventListener('pointerdown',()=>{
  if($('#app').classList.contains('mid')&&!$('#sidebar').classList.contains('hidden')) toggleSidebar(true);
});
// двойной клик по разделителю — вернуть ширину по умолчанию
$$('#splitter').addEventListener('dblclick',()=>{ LS.set('simFrac',null); requestAnimationFrame(resize); });

/* ============ КОЛОНКИ НА КОМПЬЮТЕРНОЙ РАСКЛАДКЕ ============
   Раньше сцена стояла ровно в 470 px, а панель тем — в 280. На мониторе в
   1500 px это давало конспекту 700 px, на планшете боком (1080) — 281, на
   восьмидюймовом (960) — 161: читать было нечего. Теперь:
     • сцена — доля доступной ширины (по умолчанию 42 %, не шире 470 px),
       а если человек потянул разделитель — его доля;
     • конспекту всегда остаётся не меньше 360 px;
     • на средней ширине (компьютерная раскладка уже 1200 px) панель тем
       не отнимает ширину, а ложится поверх — класс .mid у #app.
   Ширину пишем в style только здесь и только в компьютерной раскладке: в
   телефонной style очищается, иначе он перебил бы её правила (так и было
   после поворота планшета). */
let bottomHeight=LS.get('bottomH',null);
function columnsOf(){
  const body_=document.querySelector('.body'); if(!body_) return null;
  const rail_=$('#rail'), side=$('#sidebar'), sec=$('#splitter');
  const isVisibleNow=el=>el&&!el.classList.contains('hidden')&&getComputedStyle(el).display!=='none';
  const overTop=$('#app').classList.contains('mid')||$('#app').classList.contains('simfull');
  const occupied=(isVisibleNow(rail_)?rail_.offsetWidth:0)+(isVisibleNow(side)&&!overTop?side.offsetWidth:0)
              +(isVisibleNow(sec)?sec.offsetWidth:0);
  const onRight= document.documentElement.dataset.rail==='right'&&isVisibleNow(rail_)? rail_.offsetWidth : 0;
  return {available:Math.max(0,body_.clientWidth-occupied), onRight: onRight};
}
function layoutColumns(){
  const app=$('#app'), sp=$('#simpane'); if(!app||!sp) return;
  /* стенд 9.0: стенд тянется сам, ширину конспекта задаёт bench.js, высоту
     деки — разделитель над ней (как в колонках) */
  if(document.documentElement.dataset.lay==='bench'){
    app.classList.remove('mid'); sp.style.flex=''; sp.style.width='';
    const n=$('#simbottom'); if(n&&!n.classList.contains('collapsed')) n.style.height=Math.round(clamp(bottomHeight||Math.max(220,innerHeight*0.3),150,Math.max(160,innerHeight-360)))+'px';
    return;
  }
  const mean=!isNarrow()&&innerWidth<1200;
  if(app.classList.contains('mid')!==mean){
    app.classList.toggle('mid',mean);
    /* на средней ширине панель тем по умолчанию закрыта, на широкой открыта.
       В телефонной раскладке ею управляет ящик — не трогаем. */
    if(!isNarrow()&&!app.classList.contains('simfull')) toggleSidebar(mean);
  }
  const bottomPart=$('#simbottom');
  if(isNarrow()||app.classList.contains('simfull')||sp.classList.contains('hidden')){
    sp.style.flex=''; sp.style.width='';
    if(isNarrow()&&bottomPart) bottomPart.style.height='';
    return;
  }
  const k=columnsOf(); if(!k||!k.available) return;
  const shareOf=LS.get('simFrac',null);
  let w= shareOf? shareOf*k.available : Math.min(470,Math.max(320,k.available*0.42));
  w=Math.round(Math.max(300,Math.min(w,k.available-360)));
  sp.style.flex=`0 0 ${w}px`; sp.style.width=w+'px';
  if(bottomPart&&bottomHeight!=null&&!bottomPart.classList.contains('collapsed')){
    const max=Math.max(60,sp.getBoundingClientRect().height-180);
    bottomPart.style.height=Math.min(bottomHeight,max)+'px';
  }
}

function popup(btn,pop){
  btn.onclick=e=>{
    e.stopPropagation();
    document.querySelectorAll('.pop').forEach(p=>{ if(p!==pop) p.classList.add('hidden'); });
    if(!pop.classList.contains('hidden')){ pop.classList.add('hidden'); return; }
    // содержимое — до замера: иначе размер считается по старой разметке,
    // а меню сцены открывалось вообще без вкладок
    if(pop.id==='pop-simmenu') buildSceneMenu();
    const r=btn.getBoundingClientRect();
    pop.style.visibility='hidden'; pop.classList.remove('hidden');
    const h=pop.offsetHeight,w=pop.offsetWidth;
    pop.style.top=(r.bottom+h+8>innerHeight?r.top-h-6:r.bottom+6)+'px';
    pop.style.left=clamp(r.left,8,innerWidth-w-8)+'px';
    pop.style.visibility='visible';
  };
}
popup($('#btn-simmenu'),$('#pop-simmenu'));
$$('#btn-settings').onclick=()=>openPrefs();
$$('#btn-cmdk').onclick=()=>cmdkOpen('');
$$('#mi-cmdk').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); cmdkOpen(''); };
$$('#mi-teacher').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openTeacher(); };
$$('#mi-snap').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); takeSnapshot(); };
$$('#mi-copyout').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); copyReadouts(); };
/* Заметки живут в памяти браузера и переживают перезагрузку сами. В файл их
   выгружают, чтобы перенести на другое устройство или раздать классу. */
$$('#mi-notes-save').onclick=async()=>{
  $('#pop-simmenu').classList.add('hidden');
  const a=A(); if(!a||!notesList(a).length){ toast('В этой симуляции заметок нет'); return; }
  const data={viewKind:'phy.sim/заметки',versionOf:1,симуляция:S.active,notesList:notesList(a)};
  await saveToFile(`${S.active}-заметки.json`,
    new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));
};
$$('#mi-notes-load').onclick=()=>{
  $('#pop-simmenu').classList.add('hidden');
  const a=A(); if(!a){ toast('Сначала откройте симуляцию'); return; }
  const input=document.createElement('input');
  input.type='file'; input.accept='.json,application/json';
  input.onchange=async()=>{
    const f=input.files&&input.files[0]; if(!f) return;
    try{
      const d=migrateKeys(JSON.parse(await fileText(f)));
      const listOf=Array.isArray(d)?d:d.notesList;
      if(!Array.isArray(listOf)) throw new Error('это не файл заметок');
      /* Идентификаторы перевыдаём: иначе загруженные заметки склеились бы
         связями с теми, что уже лежат в этой симуляции. */
      const mapOf={};
      const freshOnes=listOf.map(n=>{ const h=cleanNote(n); mapOf[n&&n.id]=h.id=newId(); return h; });
      for(const n of freshOnes) n.links=(n.links||[]).map(x=>mapOf[x]).filter(Boolean);
      a.notes=[...notesList(a),...freshOnes];
      saveNotes(); renderNotes();
      toast('Загружено заметок: '+freshOnes.length);
    }catch(e){ toast('Не вышло: '+(e&&e.message||e)); }
  };
  input.click();
};
$$('#mi-fitv').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); if(A()) fitView(); };
$$('#mi-clear').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); $('#btn-clear').click(); };
$$('#mi-keys').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openPrefs('keys'); };
$$('#mi-prefs').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openPrefs(); };
addEventListener('click',()=>document.querySelectorAll('.pop').forEach(p=>p.classList.add('hidden')));
document.querySelectorAll('.pop').forEach(p=>p.addEventListener('click',e=>e.stopPropagation()));

$$('#mi-save').onclick=()=>{
  const a=A(); if(!a){ toast('Симуляция не открыта'); return; }
  askText('Название набора параметров',a.def.title,name=>savePresetAs(a,name)); }
function savePresetAs(a,name){
  const all=LS.get('presets',{}); if(!all[S.active]) all[S.active]=[];
  all[S.active].push({name,values:Object.assign({}, a.params)});
  LS.set('presets',all); renderPresets(); toast('Параметры сохранены');
};
$$('#mi-reset').onclick=()=>{
  const a=A(); if(!a) return;
  a.params={}; for(const p of a.def.params) if(p.type!=='group') a.params[p.key]=initialOf(a.def,p);
  restart(a); a.annos=[];
  renderParams(); buildGraphs(); fitView(); toast('Всё сброшено');
};
$$('#mi-png').onclick=()=>{
  if(!A()) return;
  const o=document.createElement('canvas'); o.width=scene.width; o.height=scene.height;
  const c=o.getContext('2d'); c.fillStyle=css('--canvas'); c.fillRect(0,0,o.width,o.height);
  c.drawImage(scene,0,0); c.drawImage(overlay,0,0);
  /* Через общий путь сохранения, а не ссылкой: в Android-обёртке ссылка
     молчит, и «снимок кадра» там никогда не работал. */
  o.toBlob(b=>{ if(b) saveToFile(S.active+'.png',b); else toast('Не вышло собрать снимок'); },'image/png');
};
const VQ={low:{b:2.5e6,fps:24,k:1},med:{b:8e6,fps:30,k:1},high:{b:16e6,fps:60,k:1},max:{b:40e6,fps:60,k:2}};
$$('#mi-rec').onclick=()=>{
  if(S.rec){ S.rec.stop(); return; }
  if(!A()){ toast('Симуляция не открыта'); return; }
  const q=VQ[S.settings.videoQ||'med'];
  const m=document.createElement('canvas');
  m.width=scene.width*q.k; m.height=scene.height*q.k;
  const mc=m.getContext('2d'); mc.imageSmoothingQuality='high'; let alive=true;
  (function pump(){ if(!alive) return;
    mc.fillStyle=css('--canvas'); mc.fillRect(0,0,m.width,m.height);
    mc.drawImage(scene,0,0,m.width,m.height); mc.drawImage(overlay,0,0,m.width,m.height);
    requestAnimationFrame(pump); })();
  const types=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
  const mime=types.find(t=>MediaRecorder.isTypeSupported(t))||'video/webm';
  const rec=new MediaRecorder(m.captureStream(q.fps),{mimeType:mime,videoBitsPerSecond:q.b});
  const chunks=[];
  rec.ondataavailable=e=>chunks.push(e.data);
  rec.onstop=()=>{ alive=false; S.rec=null; $('#rec-label').textContent='Записать симуляцию (WebM)';
    saveToFile(S.active+'.webm',new Blob(chunks,{type:'video/webm'})); };
  rec.start(); S.rec=rec; $('#rec-label').textContent='Остановить запись'; toast('Идёт запись…');
};
function loadPreset(values){
  const a=A(); if(!a) return;
  /* Значение из набора приводим к допустимому диапазону параметра.
     Иначе поле показывало бы одно, а состояние держало другое, и первое же
     нажатие «+» молча схлопнуло бы сценарий к границе. */
  for(const p of a.def.params){
    if(p.type==='group' || values[p.key]===undefined) continue;
    let v=values[p.key];
    if(typeof v==='number' && typeof p.min==='number') v=clamp(v,p.min,p.max);
    a.params[p.key]=v;
  }
  // конструкторы могут собирать не только числа, но и саму схему
  if(values.__preset && a.def.applyPreset) a.def.applyPreset(a.params, values.__preset);
  restart(a); renderParams(); buildGraphs(); fitView();
  const s=JSON.stringify(a.params);
  if(a.undo[a.undo.length-1]!==s){ a.undo.push(s); a.redo=[]; }
  toast('Загружен набор параметров');
}
function renderPresets(){
  const box=$('#presets'); box.innerHTML='';
  const a=A(); if(!a) return;
  const built=a.def.presets||[];
  const mine=LS.get('presets',{})[S.active]||[];

  if(built.length){
    const h=document.createElement('div'); h.className='ttl'; h.style.padding='2px 9px 4px';
    h.textContent='Примеры из учебника'; box.append(h);
    built.forEach(pr=>{
      const d=document.createElement('div'); d.className='preset';
      const b=document.createElement('button'); b.innerHTML=vectorsHTML(esc(pr.name)); b.title=pr.note||'';
      b.onclick=()=>loadPreset(pr.values);
      const t=document.createElement('span'); t.className='del'; t.style.cursor='default';
      t.textContent='§'; t.title='Готовый пример, удалить нельзя';
      d.append(b,t); box.append(d);
    });
  }
  const h2=document.createElement('div'); h2.className='ttl'; h2.style.padding='8px 9px 4px';
  h2.textContent='Мои наборы'; box.append(h2);
  if(!mine.length){ const e=document.createElement('div'); e.className='preset';
    e.style.color='var(--ink-3)'; e.textContent='Пока пусто'; box.append(e); return; }
  mine.forEach((pr,i)=>{
    const d=document.createElement('div'); d.className='preset';
    const b=document.createElement('button'); b.textContent=pr.name;
    b.onclick=()=>loadPreset(pr.values);
    const x=document.createElement('button'); x.className='del'; x.textContent='✕';
    x.onclick=()=>{ const all=LS.get('presets',{}); all[S.active].splice(i,1); LS.set('presets',all); renderPresets(); };
    d.append(b,x); box.append(d);
  });
}
