'use strict';
/* =============================================================================
   ДОСКА: нарисованная задача оживает

   Рисуете от руки — доска узнаёт, что нарисовано, и строит из этого модель
   механики:
     · круг                      → шар (масса 1 кг, пока не подписали иначе);
     · прямая на пустом месте    → опора: пол, стена, наклонная плоскость;
     · прямая, начатая на теле   → вектор, приложенный к телу в этой точке;
     · прочие каракули           → просто рисунок, на физику не влияют.
   После каждой фигуры рядом всплывает подпись: «m = 2 кг», «g = 9,8 м/с²»,
   «F = 20 Н», «v = 3 м/с». Что это за величина, решает единица (м/с² —
   ускорение, Н — сила, м/с — скорость), а без единицы — буква. Прямой можно
   дать массу — она станет стержнем: сила у его конца создаёт момент и
   вращает его, а стержень, поставленный между полом и стеной, — та самая
   сползающая лестница. Подписанное ускорение действует только на своё тело;
   «поле g для всех» — на все сразу.

   Рукописные буквы доска пока не читает: подпись набирается в поле или
   выбирается из готовых. Узнаются только сами фигуры.

   Физика — твёрдые тела на плоскости: шары и стержни, опоры неподвижны.
   Удары и скольжение — импульсами в точках касания (концы стержня, шар),
   трение по Кулону: касательный импульс не больше μ·нормального. Шаг
   1/240 с. Масштаб: 80 пикселей — метр, сетка через метр.
   ============================================================================= */
const BOARD={ppm:80, objs:[], undo:[], mode:'pen', run:false, t:0, snap:null, mu:0.3, e:0.25, globalG:null, sel:null, raf:0};

function boardOpen(){ const b=document.getElementById('board'); return !!b&&!b.classList.contains('hidden'); }
function buildBoard(){
  let el=document.getElementById('board'); if(el) return el;
  el=document.createElement('div'); el.id='board'; el.className='board hidden'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Доска');
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  el.innerHTML=`
    <div class="bd-top">
      <b class="bd-ttl">Доска</b>
      <span class="bd-hint" id="bd-hint">Нарисуйте круг — это шар. Прямая — опора. Линия от тела — вектор.</span>
      <span class="spacer"></span>
      <label class="bd-mu" title="Коэффициент трения о опоры">μ <input type="range" id="bd-mu" min="0" max="1" step="0.05"><output id="bd-muv"></output></label>
      <button class="iconbtn" id="bd-undo" title="Отменить">${ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
      <button class="iconbtn" id="bd-clear" title="Стереть всё">${ic('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>
      <button class="iconbtn" id="bd-help" title="Как это работает">${ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>')}</button>
      <button class="iconbtn" id="bd-close" title="Закрыть доску (Esc)">${ic('<path d="M6 6l12 12M18 6 6 18"/>')}</button>
    </div>
    <canvas id="bd-cv"></canvas>
    <div class="bd-info" id="bd-info"></div>
    <div class="bd-pop hidden" id="bd-pop"></div>
    <div class="bd-dock">
      <button class="bd-big" id="bd-tool" aria-pressed="false">${ic('<path d="M4 19l4-1 10-10-3-3L5 15z"/>')}<span>Перо</span></button>
      <button class="bd-big go" id="bd-go">${ic('<path d="M7 5v14l11-7z"/>')}<span>Оживить</span></button>
      <button class="bd-small" id="bd-reset" title="Вернуть как было нарисовано">${ic('<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5"/>')}</button>
    </div>
    <div class="bd-helpbox hidden" id="bd-helpbox">
      <h3>Как оживить рисунок</h3>
      <ol>
        <li><b>Круг</b> — шар. Подпишите массу: <code>m = 2 кг</code>.</li>
        <li><b>Прямая на пустом месте</b> — опора (пол, стена, горка). Дайте ей массу — станет <b>стержнем</b>.</li>
        <li><b>Линия от тела</b> — вектор в этой точке: <code>g = 9,8 м/с²</code>, <code>a = 3 м/с²</code> — ускорение,
          <code>F = 20 Н</code> — сила, <code>v = 2 м/с</code> — начальная скорость. Род величины — по единице.</li>
        <li>Сила у конца стержня его <b>вращает</b>. У стержня можно закрепить ось.</li>
        <li>Лестница: пол, стена, между ними стержень с массой и вектором g — и «Оживить».</li>
        <li>Нажмите на готовую фигуру, чтобы поменять подпись. Ластик стирает касанием.</li>
      </ol>
      <p>Буквы от руки доска пока не читает — подпись набирается в поле или берётся из готовых.</p>
      <button class="btn" id="bd-helpx">Понятно</button>
    </div>`;
  document.body.append(el);
  const cv=el.querySelector('#bd-cv');
  bdAttach(el,cv);
  return el;
}
function openBoard(){
  const el=buildBoard();
  if(typeof closeHome==='function'&&typeof homeOpen==='function'&&homeOpen()) closeHome();
  el.classList.remove('hidden'); document.documentElement.classList.add('board-on');
  try{ const saved=LS.get('board',null); if(saved&&!BOARD.objs.length&&Array.isArray(saved.objs)){ BOARD.objs=saved.objs; BOARD.mu=saved.mu!=null?saved.mu:0.3; BOARD.globalG=saved.globalG||null; } }catch(_){}
  el.querySelector('#bd-mu').value=BOARD.mu; el.querySelector('#bd-muv').textContent=String(BOARD.mu).replace('.',',');
  if(!LS.get('boardHelpSeen',false)){ el.querySelector('#bd-helpbox').classList.remove('hidden'); LS.set('boardHelpSeen',true); }
  bdLoop();
}
function closeBoard(){
  const el=document.getElementById('board'); if(!el) return;
  bdStop(); bdSave(); el.classList.add('hidden'); document.documentElement.classList.remove('board-on');
}
function bdSave(){ try{ LS.set('board',{objs:BOARD.snap?BOARD.snap.objs:BOARD.objs,mu:BOARD.mu,globalG:BOARD.globalG}); }catch(_){} }
function bdPush(){ BOARD.undo.push(JSON.stringify({objs:BOARD.objs,globalG:BOARD.globalG})); if(BOARD.undo.length>60) BOARD.undo.shift(); }
const bdCss=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim()||'#888';

/* ---------------- распознавание штриха ---------------- */
function bdRecognize(pts){
  if(pts.length<3) return {kind:'dot'};
  let len=0; for(let i=1;i<pts.length;i++) len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  const a=pts[0], b=pts[pts.length-1], chord=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(len<14) return {kind:'dot'};
  // прямая: все точки близко к хорде
  if(chord>24){
    let dev=0; const ux=(b[0]-a[0])/chord, uy=(b[1]-a[1])/chord;
    for(const p of pts) dev=Math.max(dev,Math.abs((p[0]-a[0])*uy-(p[1]-a[1])*ux));
    if(dev<Math.max(7,0.07*chord)&&len<chord*1.25) return {kind:'line',a,b};
  }
  // замкнутая: конец вернулся к началу
  let cx=0,cy=0; for(const p of pts){ cx+=p[0]; cy+=p[1]; } cx/=pts.length; cy/=pts.length;
  const rs=pts.map(p=>Math.hypot(p[0]-cx,p[1]-cy)), r=rs.reduce((s,x)=>s+x,0)/rs.length;
  const sd=Math.sqrt(rs.reduce((s,x)=>s+(x-r)*(x-r),0)/rs.length);
  if(chord<Math.max(30,0.3*len/Math.PI)&&len>2.6*r&&r>9){
    if(sd/r<0.22) return {kind:'circle',cx,cy,r};
  }
  return {kind:'ink'};
}

/* ---------------- объекты ----------------
   Координаты — в метрах, ось y вверх; на экран переводит bdS(). */
let bdW=800,bdH=600;
const bdS=(x,y)=>[x*BOARD.ppm, bdH-y*BOARD.ppm];
const bdM=(px,py)=>[px/BOARD.ppm,(bdH-py)/BOARD.ppm];
let bdId=1;
function bdNewId(){ bdId=Math.max(bdId,...BOARD.objs.map(o=>o.id+1),1); return bdId++; }
function bdBodyAt(x,y,pad){
  pad=pad||0.12; let best=null, bd=1e9;
  for(const o of BOARD.objs){
    let d=1e9;
    if(o.type==='ball') d=Math.max(0,Math.hypot(x-o.x,y-o.y)-o.r);
    else if(o.type==='rod'){ const q=bdRodEnds(o); d=bdSegDist(x,y,q[0],q[1],q[2],q[3]).d; }
    if(d<pad&&d<bd){ bd=d; best=o; }
  }
  return best;
}
function bdAnyAt(x,y,pad){
  const b=bdBodyAt(x,y,pad); if(b) return b;
  pad=pad||0.12; let best=null, bd=1e9;
  for(const o of BOARD.objs){ let d=1e9;
    if(o.type==='line') d=bdSegDist(x,y,o.x1,o.y1,o.x2,o.y2).d;
    else if(o.type==='vec'){ const h=bdVecPts(o); if(h) d=bdSegDist(x,y,h[0],h[1],h[2],h[3]).d; }
    else if(o.type==='ink') d=Math.min(...o.pts.map(p=>Math.hypot(p[0]-x,p[1]-y)));
    if(d<pad&&d<bd){ bd=d; best=o; } }
  return best;
}
function bdSegDist(px,py,x1,y1,x2,y2){
  const dx=x2-x1, dy=y2-y1, L2=dx*dx+dy*dy||1e-9; let t=((px-x1)*dx+(py-y1)*dy)/L2; t=Math.max(0,Math.min(1,t));
  const qx=x1+t*dx, qy=y1+t*dy; return {d:Math.hypot(px-qx,py-qy),t,qx,qy};
}
function bdRodEnds(o){ const c=Math.cos(o.th), s=Math.sin(o.th), h=o.L/2; return [o.x-c*h,o.y-s*h,o.x+c*h,o.y+s*h]; }
/* точка приложения вектора: у шара — центр, у стержня — вдоль стержня (u от центра) */
function bdAnchor(v){
  const o=BOARD.objs.find(x=>x.id===v.on); if(!o) return null;
  if(o.type==='ball') return [o.x,o.y];
  if(o.type==='rod') return [o.x+Math.cos(o.th)*v.u, o.y+Math.sin(o.th)*v.u];
  return null;
}
function bdVecPts(v){
  if(v.on==null) return [v.x,v.y,v.x+v.dx,v.y+v.dy];
  const a=bdAnchor(v); if(!a) return null; return [a[0],a[1],a[0]+v.dx,a[1]+v.dy];
}

/* подпись «F = 20 Н», «g=9,8 м/с²», «m 2 кг», «2 кг» → {sym, val, kind} */
function bdParse(txt){
  const s=String(txt||'').trim().replace(/\s+/g,' ').replace('·','*'); if(!s) return null;
  const m=s.match(/^([A-Za-zА-Яа-яαβγωμ_₀-₉0-9]*?)\s*(?:=|:)?\s*([−-]?\d+(?:[.,]\d+)?)\s*(.*)$/);
  if(!m) return null;
  let sym=m[1]||'', val=parseFloat(m[2].replace(',','.').replace('−','-')), unit=(m[3]||'').replace(/[\[\]]/g,'').trim().toLowerCase();
  if(!isFinite(val)) return null;
  let kind=null;
  if(/^м\/с(\^?2|²)$|^m\/s(\^?2|²)$/.test(unit)) kind='acc';
  else if(/^м\/с$|^m\/s$/.test(unit)) kind='vel';
  else if(/^(н|кн|n|kn)$/.test(unit)){ kind='force'; if(/^к|^k/.test(unit)) val*=1000; }
  else if(/^(кг|г|kg|g)$/.test(unit)&&unit!=='g'){ kind='mass'; if(unit==='г') val/=1000; }
  if(!kind){ const L=sym.replace(/[_₀-₉0-9]/g,'');
    if(/^(g|a|w)$/i.test(L)) kind='acc'; else if(/^(F|T|N|P|Q|R)$/.test(L)) kind='force';
    else if(/^(v|u)$/i.test(L)) kind='vel'; else if(/^(m|M)$/.test(L)) kind='mass'; }
  if(!sym) sym={acc:'a',vel:'v',force:'F',mass:'m'}[kind]||'';
  return kind?{sym,val,kind,unit}:null;
}
const BD_UNIT={acc:'м/с²',vel:'м/с',force:'Н',mass:'кг'};
const bdNum=x=>String(+(+x).toFixed(3)).replace('.',',');

/* ---------------- ввод ---------------- */
function bdAttach(el,cv){
  const ctx=cv.getContext('2d');
  const fit=()=>{ const r=cv.getBoundingClientRect(), d=Math.min(devicePixelRatio||1,2); bdW=r.width; bdH=r.height;
    cv.width=Math.round(bdW*d); cv.height=Math.round(bdH*d); ctx.setTransform(d,0,0,d,0,0); };
  BOARD.fit=fit; BOARD.ctx=ctx; BOARD.cv=cv;
  addEventListener('resize',()=>{ if(boardOpen()) fit(); });
  let stroke=null;
  cv.addEventListener('pointerdown',e=>{
    if(BOARD.run) bdStop();
    bdHidePop();
    const r=cv.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top;
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    if(BOARD.mode==='erase'){ stroke={erase:true}; bdEraseAt(px,py); return; }
    stroke={pts:[[px,py]],t0:performance.now()};
  });
  cv.addEventListener('pointermove',e=>{
    if(!stroke) return; const r=cv.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top;
    if(stroke.erase){ bdEraseAt(px,py); return; }
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const q of evs) stroke.pts.push([q.clientX-r.left,q.clientY-r.top]);
    BOARD.draft=stroke.pts;
  });
  const end=()=>{ if(!stroke) return; const s=stroke; stroke=null; BOARD.draft=null;
    if(s.erase){ bdSave(); return; }
    bdStroke(s.pts); };
  cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',()=>{ stroke=null; BOARD.draft=null; });
  el.querySelector('#bd-close').onclick=closeBoard;
  el.querySelector('#bd-undo').onclick=()=>{ bdStop(); const u=BOARD.undo.pop(); if(u){ const j=JSON.parse(u); BOARD.objs=j.objs; BOARD.globalG=j.globalG; BOARD.snap=null; bdSave(); } };
  el.querySelector('#bd-clear').onclick=()=>{ bdStop(); bdPush(); BOARD.objs=[]; BOARD.globalG=null; BOARD.snap=null; BOARD.t=0; bdSave(); };
  el.querySelector('#bd-help').onclick=()=>el.querySelector('#bd-helpbox').classList.toggle('hidden');
  el.querySelector('#bd-helpx').onclick=()=>el.querySelector('#bd-helpbox').classList.add('hidden');
  el.querySelector('#bd-tool').onclick=()=>{ BOARD.mode=BOARD.mode==='pen'?'erase':'pen'; bdToolBtn(); };
  el.querySelector('#bd-go').onclick=()=>BOARD.run?bdStop():bdGo();
  el.querySelector('#bd-reset').onclick=bdReset;
  const mu=el.querySelector('#bd-mu'); mu.oninput=()=>{ BOARD.mu=+mu.value; el.querySelector('#bd-muv').textContent=String(BOARD.mu).replace('.',','); bdSave(); };
  el.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); if(!el.querySelector('#bd-pop').classList.contains('hidden')) bdHidePop(); else closeBoard(); } e.stopPropagation(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&boardOpen()&&!e.target.closest('#board')){ e.preventDefault(); closeBoard(); } },true);
  requestAnimationFrame(fit);
}
function bdToolBtn(){
  const b=document.getElementById('bd-tool'); if(!b) return;
  const er=BOARD.mode==='erase';
  b.setAttribute('aria-pressed',String(er)); b.classList.toggle('on',er);
  b.querySelector('span').textContent=er?'Ластик':'Перо';
  b.querySelector('svg').innerHTML=er?'<path d="M7 21h10M5 15l9-9 5 5-9 9H8z"/>':'<path d="M4 19l4-1 10-10-3-3L5 15z"/>';
}
function bdEraseAt(px,py){
  const [x,y]=bdM(px,py), o=bdAnyAt(x,y,18/BOARD.ppm); if(!o) return;
  bdPush(); BOARD.objs=BOARD.objs.filter(q=>q!==o&&q.on!==o.id); BOARD.snap=null;
}
function bdStroke(pts){
  const g=bdRecognize(pts); if(g.kind==='dot'){ const [x,y]=bdM(pts[0][0],pts[0][1]); const o=bdAnyAt(x,y,16/BOARD.ppm); if(o&&o.type!=='ink') bdEdit(o); return; }
  bdPush(); BOARD.snap=null;
  if(g.kind==='circle'){
    const [x,y]=bdM(g.cx,g.cy), o={id:bdNewId(),type:'ball',x,y,r:g.r/BOARD.ppm,m:1,vx:0,vy:0,named:false};
    BOARD.objs.push(o); bdEdit(o,true);
  } else if(g.kind==='line'){
    const [x1,y1]=bdM(g.a[0],g.a[1]), [x2,y2]=bdM(g.b[0],g.b[1]);
    const host=bdBodyAt(x1,y1,14/BOARD.ppm);
    if(host){
      const v={id:bdNewId(),type:'vec',on:host.id,dx:x2-x1,dy:y2-y1,u:0,label:null};
      if(host.type==='rod'){ const c=Math.cos(host.th), s=Math.sin(host.th); v.u=Math.max(-host.L/2,Math.min(host.L/2,(x1-host.x)*c+(y1-host.y)*s)); }
      BOARD.objs.push(v); bdEdit(v,true);
    } else {
      const o={id:bdNewId(),type:'line',x1,y1,x2,y2};
      BOARD.objs.push(o); bdEdit(o,true);
    }
  } else {
    BOARD.objs.push({id:bdNewId(),type:'ink',pts:pts.map(p=>bdM(p[0],p[1]))});
  }
  bdSave();
}

/* ---------------- подпись к фигуре ---------------- */
function bdHidePop(){ const p=document.getElementById('bd-pop'); if(p) p.classList.add('hidden'); }
function bdEdit(o,fresh){
  const pop=document.getElementById('bd-pop'); if(!pop) return;
  let chips=[], head='', value='', extra='';
  if(o.type==='ball'){ head='Шар'; value=`m = ${bdNum(o.m)} кг`; chips=['m = 0,5 кг','m = 1 кг','m = 2 кг','m = 5 кг']; }
  else if(o.type==='rod'){ head='Стержень'; value=`m = ${bdNum(o.m)} кг`; chips=['m = 1 кг','m = 5 кг','m = 10 кг'];
    extra=`<div class="bd-row"><span>Ось:</span>${[['none','свободен'],['c','в центре'],['a','на конце A'],['b','на конце B']].map(([k,t])=>`<button class="bd-chip${(o.pivot||'none')===k?' on':''}" data-pv="${k}">${t}</button>`).join('')}</div>`; }
  else if(o.type==='line'){ head='Опора'; value=''; chips=['m = 2 кг','m = 10 кг'];
    extra='<div class="bd-note">Пусто — неподвижная опора (пол, стена, горка). С массой станет стержнем.</div><div class="bd-row"><button class="bd-chip" data-field="1">это поле g = 9,8 м/с² для всех тел</button></div>'; }
  else if(o.type==='vec'){ head=o.on==null?'Поле':'Вектор'; value=o.label?`${o.label.sym} = ${bdNum(o.label.val)} ${BD_UNIT[o.label.kind]}`:'';
    chips=['g = 9,8 м/с²','F = 10 Н','F = 50 Н','v = 2 м/с','a = 3 м/с²']; }
  if(fresh&&o.type!=='vec'&&o.type!=='line') value='';
  pop.innerHTML=`<div class="bd-ph"><b>${head}</b><button class="bd-x" title="Готово">✓</button></div>
    <input class="bd-in" type="text" value="${value.replace(/"/g,'&quot;')}" placeholder="${o.type==='vec'?'F = 20 Н, g = 9,8 м/с², v = 3 м/с':o.type==='line'?'оставьте пустым или m = 5 кг':'m = 2 кг'}" autocomplete="off" spellcheck="false">
    <div class="bd-row">${chips.map(c=>`<button class="bd-chip" data-c="${c}">${c}</button>`).join('')}</div>${extra}
    <div class="bd-err hidden"></div>
    <div class="bd-row bd-end"><button class="bd-del">Удалить</button></div>`;
  // ставим рядом с фигурой, не вылезая за край
  const anchor=o.type==='ball'?[o.x,o.y+o.r]:o.type==='rod'?[o.x,o.y]:o.type==='line'?[(o.x1+o.x2)/2,(o.y1+o.y2)/2]:(()=>{ const h=bdVecPts(o); return h?[h[2],h[3]]:[0,0]; })();
  const [sx,sy]=bdS(anchor[0],anchor[1]), cvr=document.getElementById('bd-cv').getBoundingClientRect();
  pop.classList.remove('hidden');
  const w=pop.offsetWidth, h=pop.offsetHeight;
  pop.style.left=Math.max(8,Math.min(cvr.left+sx-w/2,innerWidth-w-8))+'px';
  pop.style.top=Math.max(cvr.top+8,Math.min(cvr.top+sy-h-14<cvr.top+8?cvr.top+sy+18:cvr.top+sy-h-14,innerHeight-h-8))+'px';
  const inp=pop.querySelector('.bd-in'), err=pop.querySelector('.bd-err');
  const touch=matchMedia&&matchMedia('(pointer:coarse)').matches;
  if(!touch) setTimeout(()=>inp.focus(),30);
  const apply=txt=>{
    txt=String(txt||'').trim();
    if(!txt){ if(o.type==='line'||o.type==='ball'||o.type==='rod'){ bdHidePop(); return true; } }
    const p=bdParse(txt);
    if(!p){ err.textContent='Не понял подпись. Пример: m = 2 кг, F = 20 Н, g = 9,8 м/с²'; err.classList.remove('hidden'); return false; }
    if(o.type==='vec'){
      if(p.kind==='mass'){ err.textContent='Масса подписывается у тела, а не у стрелки'; err.classList.remove('hidden'); return false; }
      o.label=p;
      // «g» на пустом месте — поле для всех тел
    } else {
      if(p.kind!=='mass'){ err.textContent='Телу подпишите массу: m = 2 кг. Силу или скорость рисуйте стрелкой от тела'; err.classList.remove('hidden'); return false; }
      if(p.val<=0){ err.textContent='Масса должна быть больше нуля'; err.classList.remove('hidden'); return false; }
      if(o.type==='line'){ // опора с массой — стержень
        const cx=(o.x1+o.x2)/2, cy=(o.y1+o.y2)/2, L=Math.hypot(o.x2-o.x1,o.y2-o.y1), th=Math.atan2(o.y2-o.y1,o.x2-o.x1);
        Object.assign(o,{type:'rod',x:cx,y:cy,L,th,m:p.val,vx:0,vy:0,w:0,pivot:'none'}); delete o.x1; delete o.y1; delete o.x2; delete o.y2;
      } else o.m=p.val;
      o.named=true;
    }
    bdSave(); bdHidePop(); return true;
  };
  inp.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') apply(inp.value); if(e.key==='Escape') bdHidePop(); });
  pop.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ inp.value=b.dataset.c; apply(b.dataset.c); });
  pop.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{ o.pivot=b.dataset.pv; if(o.pivot!=='none'){ const e2=bdRodEnds(o); o.px=o.pivot==='a'?e2[0]:o.pivot==='b'?e2[2]:o.x; o.py=o.pivot==='a'?e2[1]:o.pivot==='b'?e2[3]:o.y; } bdSave(); bdEdit(o); });
  pop.querySelector('.bd-x').onclick=()=>apply(inp.value);
  const fb=pop.querySelector('[data-field]'); if(fb) fb.onclick=()=>{ const dx=o.x2-o.x1, dy=o.y2-o.y1;
    Object.assign(o,{type:'vec',on:null,x:o.x1,y:o.y1,dx,dy,label:{sym:'g',val:9.8,kind:'acc'}}); delete o.x1; delete o.y1; delete o.x2; delete o.y2; bdSave(); bdHidePop(); };
  pop.querySelector('.bd-del').onclick=()=>{ bdPush(); BOARD.objs=BOARD.objs.filter(q=>q!==o&&q.on!==o.id); bdSave(); bdHidePop(); };
  if(o.type==='vec'&&o.on==null) {}
}

/* ---------------- физика ---------------- */
function bdGo(){
  bdHidePop();
  const bodies=BOARD.objs.filter(o=>o.type==='ball'||o.type==='rod');
  if(!bodies.length){ bdHint('Сначала нарисуйте тело: круг — шар, прямая с массой — стержень'); return; }
  const unl=BOARD.objs.filter(o=>o.type==='vec'&&!o.label);
  if(unl.length){ bdHint('Есть стрелка без подписи — нажмите на неё и подпишите (F = 20 Н, g = 9,8 м/с²)'); bdEdit(unl[0]); return; }
  if(!BOARD.snap) BOARD.snap={objs:JSON.parse(JSON.stringify(BOARD.objs))};
  // начальные скорости из стрелок v
  if(BOARD.t===0) for(const v of BOARD.objs) if(v.type==='vec'&&v.label&&v.label.kind==='vel'){ const o=BOARD.objs.find(x=>x.id===v.on); if(!o) continue;
    const L=Math.hypot(v.dx,v.dy)||1; o.vx=(o.vx||0)+v.label.val*v.dx/L; o.vy=(o.vy||0)+v.label.val*v.dy/L; }
  const anyPush=BOARD.objs.some(v=>v.type==='vec'&&v.label);
  if(!anyPush) bdHint('Ни одной силы или ускорения: тела будут стоять. Нарисуйте стрелку от тела и подпишите g = 9,8 м/с²');
  else bdHint('');
  BOARD.run=true; bdGoBtn();
}
function bdStop(){ BOARD.run=false; bdGoBtn(); }
function bdReset(){ bdStop(); if(BOARD.snap){ BOARD.objs=BOARD.snap.objs; BOARD.snap=null; } BOARD.t=0; for(const o of BOARD.objs){ if(o.type==='ball'||o.type==='rod'){ o.vx=0; o.vy=0; o.w=0; } } bdSave(); }
function bdGoBtn(){ const b=document.getElementById('bd-go'); if(!b) return; b.classList.toggle('on',BOARD.run);
  b.querySelector('span').textContent=BOARD.run?'Стоп':'Оживить';
  b.querySelector('svg').innerHTML=BOARD.run?'<path d="M7 6h3v12H7zM14 6h3v12h-3z"/>':'<path d="M7 5v14l11-7z"/>'; }
function bdHint(t){ const h=document.getElementById('bd-hint'); if(h&&t) h.textContent=t; else if(h) h.textContent='Нарисуйте круг — это шар. Прямая — опора. Линия от тела — вектор.'; }

/* внешние воздействия на тело: сила (Н) в точке и ускорение (м/с²) центра */
function bdLoads(o){
  let fx=0,fy=0,tq=0;
  for(const v of BOARD.objs){ if(v.type!=='vec'||!v.label) continue;
    const L=Math.hypot(v.dx,v.dy)||1, ux=v.dx/L, uy=v.dy/L;
    if(v.on==null){ if(v.label.kind==='acc'){ fx+=o.m*v.label.val*ux; fy+=o.m*v.label.val*uy; } continue; }
    if(v.on!==o.id) continue;
    if(v.label.kind==='acc'){ fx+=o.m*v.label.val*ux; fy+=o.m*v.label.val*uy; }
    else if(v.label.kind==='force'){ const F=v.label.val; fx+=F*ux; fy+=F*uy;
      if(o.type==='rod'){ const rx=Math.cos(o.th)*v.u, ry=Math.sin(o.th)*v.u; tq+=rx*F*uy-ry*F*ux; } }
  }
  return {fx,fy,tq};
}
function bdStep(dt){
  const bodies=BOARD.objs.filter(o=>o.type==='ball'||o.type==='rod'), lines=BOARD.objs.filter(o=>o.type==='line');
  for(const o of bodies){
    const L=bdLoads(o);
    if(o.type==='rod'){
      const I=o.m*o.L*o.L/12;
      if(o.pivot&&o.pivot!=='none'){
        // вращение вокруг неподвижной оси: момент нагрузок относительно оси
        const dx=o.x-o.px, dy=o.y-o.py, Ip=I+o.m*(dx*dx+dy*dy);
        const tq=L.tq+(dx*L.fy-dy*L.fx);
        o.w=(o.w||0)+tq/Ip*dt; o.th+=o.w*dt;
        const r=Math.hypot(dx,dy), a0=Math.atan2(dy,dx)+o.w*dt;
        o.x=o.px+r*Math.cos(a0); o.y=o.py+r*Math.sin(a0);
        o.vx=-o.w*(o.y-o.py); o.vy=o.w*(o.x-o.px);
      } else {
        o.vx+=L.fx/o.m*dt; o.vy+=L.fy/o.m*dt; o.w=(o.w||0)+L.tq/I*dt;
        o.x+=o.vx*dt; o.y+=o.vy*dt; o.th+=o.w*dt;
      }
    } else { o.vx+=L.fx/o.m*dt; o.vy+=L.fy/o.m*dt; o.x+=o.vx*dt; o.y+=o.vy*dt; }
  }
  // касания: несколько проходов последовательных импульсов
  for(let it=0;it<4;it++){
    for(const o of bodies) for(const l of lines){
      if(o.type==='ball'){ const q=bdSegDist(o.x,o.y,l.x1,l.y1,l.x2,l.y2); if(q.d<o.r) bdContact(o,q.qx,q.qy,(o.x-q.qx)/(q.d||1e-9),(o.y-q.qy)/(q.d||1e-9),o.r-q.d,o.x,o.y); }
      else { const e=bdRodEnds(o), th=0.03;
        for(const [px,py] of [[e[0],e[1]],[e[2],e[3]]]){ const q=bdSegDist(px,py,l.x1,l.y1,l.x2,l.y2);
          if(q.t>0.001&&q.t<0.999){
            /* Нормаль опоры — к той стороне, где центр стержня. Считать её от
               точки к линии нельзя: быстрый конец за шаг проскакивает линию, и
               такая нормаль переворачивается — стержень проваливался сквозь пол. */
            const lx=l.x2-l.x1, ly=l.y2-l.y1, ll=Math.hypot(lx,ly)||1; let nx=-ly/ll, ny=lx/ll;
            if(nx*(o.x-q.qx)+ny*(o.y-q.qy)<0){ nx=-nx; ny=-ny; }
            const sd=(px-q.qx)*nx+(py-q.qy)*ny;
            if(sd<th&&sd>-0.25) bdContact(o,px,py,nx,ny,th-sd,px,py);
          } else if(q.d<th){ const nx=(px-q.qx)/(q.d||1e-9), ny=(py-q.qy)/(q.d||1e-9); bdContact(o,px,py,nx,ny,th-q.d,px,py); } }
        // концы опоры о стержень (угол стены упирается в середину лестницы)
        for(const [px,py] of [[l.x1,l.y1],[l.x2,l.y2]]){
          // угол, где опора упирается в другую опору, — не свободный край: его пропускаем
          if(lines.some(m=>m!==l&&bdSegDist(px,py,m.x1,m.y1,m.x2,m.y2).d<0.06)) continue;
          const q=bdSegDist(px,py,e[0],e[1],e[2],e[3]);
          if(q.d<th&&q.t>0.02&&q.t<0.98){ const nx=(q.qx-px)/(q.d||1e-9), ny=(q.qy-py)/(q.d||1e-9); bdContact(o,q.qx,q.qy,nx,ny,th-q.d,q.qx,q.qy); } }
      }
    }
    // шар о шар
    for(let i=0;i<bodies.length;i++) for(let j=i+1;j<bodies.length;j++){ const a=bodies[i], b=bodies[j];
      if(a.type!=='ball'||b.type!=='ball') continue; const dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy);
      if(d<a.r+b.r&&d>1e-9){ const nx=dx/d, ny=dy/d, rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
        if(rv<0){ const j2=-(1+BOARD.e)*rv/(1/a.m+1/b.m); a.vx-=j2*nx/a.m; a.vy-=j2*ny/a.m; b.vx+=j2*nx/b.m; b.vy+=j2*ny/b.m; }
        const pen=(a.r+b.r-d)/2; a.x-=nx*pen; a.y-=ny*pen; b.x+=nx*pen; b.y+=ny*pen; } }
  }
  BOARD.t+=dt;
}
/* удар и трение в точке (cx, cy) с нормалью n, направленной от опоры к телу */
function bdContact(o,cx,cy,nx,ny,pen,px,py){
  const pinned=o.type==='rod'&&o.pivot&&o.pivot!=='none';
  const I=o.type==='rod'?o.m*o.L*o.L/12:0;
  const rx=px-o.x, ry=py-o.y;
  const w=o.w||0, vpx=o.vx-w*ry, vpy=o.vy+w*rx;
  const vn=vpx*nx+vpy*ny;
  const rn=rx*ny-ry*nx, tx=-ny, ty=nx, rt=rx*ty-ry*tx;
  const invN=pinned?(1/(I+o.m*((o.x-o.px)**2+(o.y-o.py)**2)))*(((px-o.px)*ny-(py-o.py)*nx)**2):(1/o.m+(I?rn*rn/I:0));
  if(vn<0&&invN>0){
    const jn=-(1+(Math.abs(vn)<0.3?0:BOARD.e))*vn/invN;
    bdImpulse(o,jn*nx,jn*ny,rx,ry,pinned,px,py);
    // трение: гасим скольжение, но не больше μ·jn
    const w2=o.w||0, vtx=o.vx-w2*ry, vty=o.vy+w2*rx, vt=vtx*tx+vty*ty;
    const invT=pinned?invN:(1/o.m+(I?rt*rt/I:0));
    let jt=-vt/invT; const lim=BOARD.mu*jn; jt=Math.max(-lim,Math.min(lim,jt));
    bdImpulse(o,jt*tx,jt*ty,rx,ry,pinned,px,py);
  }
  if(pen>0&&!pinned){ const k=Math.min(pen,0.05)*0.5; o.x+=nx*k; o.y+=ny*k; }
}
function bdImpulse(o,jx,jy,rx,ry,pinned,px,py){
  if(pinned){ const I=o.m*o.L*o.L/12, dx=o.x-o.px, dy=o.y-o.py, Ip=I+o.m*(dx*dx+dy*dy);
    o.w=(o.w||0)+((px-o.px)*jy-(py-o.py)*jx)/Ip; o.vx=-o.w*dy; o.vy=o.w*dx; return; }
  o.vx+=jx/o.m; o.vy+=jy/o.m;
  if(o.type==='rod'){ const I=o.m*o.L*o.L/12; o.w=(o.w||0)+(rx*jy-ry*jx)/I; }
}

/* ---------------- рисунок ---------------- */
function bdLoop(){
  if(BOARD.raf) return;
  let prev=performance.now();
  const tick=now=>{
    BOARD.raf=0; if(!boardOpen()) return;
    const dt=Math.min(0.05,(now-prev)/1000); prev=now;
    if(BOARD.run){ const n=Math.max(1,Math.round(dt*480)); for(let i=0;i<n;i++) bdStep(dt/n);
      // всё улетело за экран — останавливаемся сами
      const away=BOARD.objs.filter(o=>o.type==='ball'||o.type==='rod').every(o=>o.y<-20||o.y>bdH/BOARD.ppm+20||o.x<-20||o.x>bdW/BOARD.ppm+20);
      if(away) bdStop(); }
    bdDraw(); BOARD.raf=requestAnimationFrame(tick);
  };
  BOARD.raf=requestAnimationFrame(tick);
}
function bdDraw(){
  const ctx=BOARD.ctx; if(!ctx) return;
  const ink=bdCss('--ink'), ink3=bdCss('--ink-3'), line=bdCss('--line'), acc=bdCss('--accent'), meas=bdCss('--measure'), dang=bdCss('--danger'), sec=bdCss('--second'), ok=bdCss('--ok');
  ctx.fillStyle=bdCss('--canvas')||bdCss('--panel'); ctx.fillRect(0,0,bdW,bdH);
  // сетка через метр и масштаб
  ctx.strokeStyle=line; ctx.globalAlpha=.5; ctx.lineWidth=1;
  for(let x=0;x<bdW;x+=BOARD.ppm){ ctx.beginPath(); ctx.moveTo(x+.5,0); ctx.lineTo(x+.5,bdH); ctx.stroke(); }
  for(let y=bdH;y>0;y-=BOARD.ppm){ ctx.beginPath(); ctx.moveTo(0,y+.5); ctx.lineTo(bdW,y+.5); ctx.stroke(); }
  ctx.globalAlpha=1;
  ctx.fillStyle=ink3; ctx.font='11px ui-monospace,monospace'; ctx.fillText('клетка — 1 м',10,bdH-10);
  const font=(px,b)=>`${b?'600 ':''}${px}px ui-sans-serif,system-ui,sans-serif`;
  const S_=bdS;
  for(const o of BOARD.objs){
    if(o.type==='ink'){ ctx.strokeStyle=ink3; ctx.lineWidth=2; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); o.pts.forEach((p,i)=>{ const q=S_(p[0],p[1]); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); ctx.stroke(); }
    else if(o.type==='line'){ const a=S_(o.x1,o.y1), b=S_(o.x2,o.y2);
      ctx.strokeStyle=ink; ctx.lineWidth=3; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      // штриховка — признак неподвижной опоры
      const L=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L; ctx.lineWidth=1.2; ctx.strokeStyle=ink3;
      for(let s=6;s<L;s+=12){ const x=a[0]+ux*s, y=a[1]+uy*s; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+uy*8-ux*6,y-ux*8-uy*6); ctx.stroke(); } }
    else if(o.type==='ball'){ const c=S_(o.x,o.y), r=o.r*BOARD.ppm;
      ctx.fillStyle=acc; ctx.globalAlpha=.18; ctx.beginPath(); ctx.arc(c[0],c[1],r,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.strokeStyle=acc; ctx.lineWidth=2.5; ctx.stroke();
      ctx.fillStyle=ink; ctx.font=font(13,true); ctx.textAlign='center'; ctx.fillText(`${bdNum(o.m)} кг`,c[0],c[1]+4); ctx.textAlign='left'; }
    else if(o.type==='rod'){ const e=bdRodEnds(o), a=S_(e[0],e[1]), b=S_(e[2],e[3]);
      ctx.strokeStyle=sec; ctx.lineWidth=7; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      ctx.fillStyle=ink3; ctx.font=font(11); ctx.fillText('A',a[0]-14,a[1]-6); ctx.fillText('B',b[0]+6,b[1]-6);
      const c=S_(o.x,o.y); ctx.fillStyle=ink; ctx.font=font(12,true); ctx.fillText(`${bdNum(o.m)} кг`,c[0]+8,c[1]-10);
      if(o.pivot&&o.pivot!=='none'){ const p=S_(o.px,o.py); ctx.fillStyle=bdCss('--canvas'); ctx.strokeStyle=ink; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(p[0],p[1],6,0,7); ctx.fill(); ctx.stroke(); } }
  }
  for(const v of BOARD.objs){ if(v.type!=='vec') continue; const h=bdVecPts(v); if(!h) continue;
    const a=S_(h[0],h[1]), b=S_(h[2],h[3]), kind=v.label&&v.label.kind;
    const col=kind==='force'?dang:kind==='vel'?ok:kind==='acc'?meas:ink3;
    ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=2.5; ctx.setLineDash(v.label?[]:[6,5]);
    ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); ctx.setLineDash([]);
    const ang=Math.atan2(b[1]-a[1],b[0]-a[0]); ctx.beginPath(); ctx.moveTo(b[0],b[1]); ctx.lineTo(b[0]-12*Math.cos(ang-0.4),b[1]-12*Math.sin(ang-0.4)); ctx.lineTo(b[0]-12*Math.cos(ang+0.4),b[1]-12*Math.sin(ang+0.4)); ctx.closePath(); ctx.fill();
    ctx.font=font(13,true); const t=v.label?`${v.label.sym} = ${bdNum(v.label.val)} ${BD_UNIT[v.label.kind]}`:'подпишите';
    ctx.fillText(t,b[0]+8,b[1]+(b[1]>a[1]?14:-6)); }
  if(BOARD.draft){ ctx.strokeStyle=ink; ctx.lineWidth=2.5; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); BOARD.draft.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.stroke(); }
  // показания
  const info=document.getElementById('bd-info');
  if(info){ const bodies=BOARD.objs.filter(o=>o.type==='ball'||o.type==='rod');
    info.innerHTML=BOARD.t>0||BOARD.run?`<b>t = ${BOARD.t.toFixed(2).replace('.',',')} с</b>`+bodies.slice(0,4).map((o,i)=>{ const v=Math.hypot(o.vx||0,o.vy||0);
      return `<span>${o.type==='ball'?'шар':'стержень'} ${i+1}: v = ${v.toFixed(2).replace('.',',')} м/с${o.type==='rod'?`, ω = ${(o.w||0).toFixed(2).replace('.',',')} рад/с`:''}</span>`; }).join(''):''; }
}
