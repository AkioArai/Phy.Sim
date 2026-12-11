'use strict';
/* =============================================================================
   ЛАБОРАТОРИЯ: точки, таблица и прямая по методу наименьших квадратов

   Живой график показывает, как величина меняется во времени. Лабораторная
   работа устроена иначе: снимаешь несколько точек «x — y», каждая с
   разбросом, наносишь на бумагу и проводишь прямую, которая ляжет ближе всего
   ко всем. Наклон прямой и есть ответ — g из периода маятника, k пружины,
   h из фотоэффекта. Здесь то же самое:

     • X — параметр симуляции, её показатель или время; Y — показатель;
     • у каждого снятого значения — случайный разброс, как у прибора;
     • оси можно «выпрямить»: T² от L, 1/x, ln y — нелинейная зависимость
       превращается в прямую, и её наклон имеет смысл;
     • прямая по МНК, погрешности наклона и сдвига, R²;
     • таблица и выгрузка в CSV — для отчёта.

   Чистые расчёты (МНК, преобразования) не трогают страницу — их проверяет
   tests/lab.mjs без браузера. Остальное — объявления функций, которые app.js
   вызывает, когда всё загружено.
   ============================================================================= */

const LAB_TRANSFORMS={
  x:   {name_:'x',     f:v=>v},
  sq:  {name_:'x²',    f:v=>v*v},
  sqrt:{name_:'√x',    f:v=>v>=0?Math.sqrt(v):NaN},
  inv: {name_:'1/x',   f:v=>v!==0?1/v:NaN},
  ln:  {name_:'ln x',  f:v=>v>0?Math.log(v):NaN}
};

/* Прямая y = a·x + b (или y = a·x через ноль) по методу наименьших
   квадратов. Погрешности — стандартные ошибки коэффициентов. */
function labLSQ(xs,ys,viaZero){
  const P=[];
  for(let i=0;i<xs.length;i++) if(isFinite(xs[i])&&isFinite(ys[i])) P.push([xs[i],ys[i]]);
  const n=P.length;
  if(n<2) return null;
  let Sx=0,Sy=0,Sxx=0,Sxy=0,Syy=0;
  for(const [x,y] of P){ Sx+=x; Sy+=y; Sxx+=x*x; Sxy+=x*y; Syy+=y*y; }
  let a,b,σa,σb,rest=0;
  if(viaZero){
    if(Sxx===0) return null;
    a=Sxy/Sxx; b=0;
    for(const [x,y] of P) rest+=(y-a*x)*(y-a*x);
    const s2=n>1?rest/(n-1):0;
    σa=Math.sqrt(s2/Sxx); σb=0;
  } else {
    const D=n*Sxx-Sx*Sx;
    if(Math.abs(D)<1e-300) return null;
    a=(n*Sxy-Sx*Sy)/D; b=(Sy-a*Sx)/n;
    for(const [x,y] of P) rest+=(y-a*x-b)*(y-a*x-b);
    const s2=n>2?rest/(n-2):0;
    σa=Math.sqrt(n*s2/D); σb=Math.sqrt(s2*Sxx/D);
  }
  const avg=Sy/n; let full=0;
  for(const [,y] of P) full+=(y-avg)*(y-avg);
  const R2=full>0?1-rest/full:1;
  return {a,b,σa,σb,R2,n};
}

/* Нормальный разброс (Бокс — Мюллер). Генератор можно подменить в тестах. */
function labNoise(rnd){
  rnd=rnd||Math.random;
  let u=0; while(u===0) u=rnd();
  return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*rnd());
}

/* Число с погрешностью: погрешность — две значащие цифры, значение —
   до того же разряда. «9,81 ± 0,12», а не «9,8123456 ± 0,1234». */
function labWithErr(v,σ){
  if(!isFinite(v)) return '—';
  if(!(σ>0)||!isFinite(σ)) return labNumber(v);
  const r=Math.floor(Math.log10(σ))-1;
  const k=Math.pow(10,-r);
  const roundTo=x=>Math.round(x*k)/k;
  const signs=Math.max(0,-r);
  if(signs>8||Math.abs(v)>=1e6) return `${labNumber(v)} ± ${labNumber(σ)}`;
  return `${roundTo(v).toFixed(signs)} ± ${roundTo(σ).toFixed(signs)}`.replace(/\./g,',');
}
function labNumber(v){
  if(!isFinite(v)) return '—';
  const a=Math.abs(v);
  const t=(a!==0&&(a>=1e5||a<1e-3))?v.toExponential(3):(+v.toPrecision(5)).toString();
  return t.replace('.',',');
}

/* Короткое имя для формулы прямой: «период T = 2π√(L/g)» → «период T». */
function labShort(label){
  return String(label).split(' = ')[0].split(' (')[0].trim();
}

/* ---------------- страница ---------------- */
let lab={sim:null, pointsOf:[], rnd:Math.random};

function labSources(a){
  const par=numericParams(a.def).map(p=>({v:'p:'+p.key, t:`параметр: ${p.label}`, unit:p.unit||'', k:labShort(p.label)}));
  // показание «t» дублирует время — его в списке нет
  const pok=simReadings(a.def,a.params).filter(r=>r.label!=='t')
    .map(r=>({v:'r:'+r.i, t:r.label, unit:r.unit, k:labShort(r.label)}));
  const time=a.def.timeless?[]:[{v:'t', t:'время t', unit:a.def.timeUnit||'с', k:'t'}];
  return {x:time.concat(par,pok), y:pok};
}
function labValue(a,src,st,params){
  st=st||a.state; params=params||a.params;
  if(src==='t') return st.t||0;
  if(src.startsWith('p:')) return +params[src.slice(2)];
  const i=+src.slice(2), r=(a.def.readouts(st,params)||[])[i];
  return r && typeof r[1]==='number' ? r[1] : NaN;
}

function openLab(){
  if(typeof hideSceneToast==='function') hideSceneToast();
  const a=A();
  if(!a){ toast('Сначала откройте симуляцию'); return; }
  /* лаборатория пересчитывает модель сама, шаг за шагом, — у самодельной
     модели расчёт в песочнице, синхронно его не повторить */
  if(a.def.homemadeOne){ toast('Лаборатория пока работает только со встроенными симуляциями'); return; }
  const src=labSources(a);
  if(!src.y.length){ toast('У этой симуляции нет числовых показаний — измерять нечего'); return; }
  if(lab.sim!==S.active) lab={sim:S.active, pointsOf:[], rnd:Math.random};
  const opts=(sel,list,value2)=>{
    const el=$(sel); el.innerHTML=list.map(o=>`<option value="${o.v}" data-k="${esc(o.k)}">${esc(o.t)}${o.unit?', '+esc(o.unit):''}</option>`).join('');
    if(value2 && list.some(o=>o.v===value2)) el.value=value2;
  };
  const x0=src.x.find(o=>o.v.startsWith('p:'))||src.x[0];
  opts('#lab-x',src.x,lab.x||x0.v);
  opts('#lab-y',src.y,lab.y||src.y[0].v);
  labBounds();
  $('#modal-lab').classList.remove('hidden');
  labRefresh();
}
function closeLab(){ $('#modal-lab').classList.add('hidden'); }

/* Для серии по параметру подставляем весь его диапазон. */
function labBounds(){
  const a=A(); if(!a) return;
  const x=$('#lab-x').value, series2=x.startsWith('p:');
  $('#modal-lab').dataset.series=series2?'1':'0';
  if(series2){
    const p=numericParams(a.def).find(q=>q.key===x.slice(2));
    if(p){ $('#lab-p0').value=String(p.min); $('#lab-p1').value=String(p.max); }
  }
}

function labScatter(){ return Math.max(0,parseFloat(String($('#lab-noise').value).replace(',','.'))||0)/100; }
function labJitter(v,σ){ return v*(1+σ*labNoise(lab.rnd)); }

function labTake(){
  const a=A(); if(!a) return;
  const xs=$('#lab-x').value, ys=$('#lab-y').value, σ=labScatter();
  let x=labValue(a,xs), y=labValue(a,ys);
  if(!isFinite(x)||!isFinite(y)){ toast('Сейчас это значение не определено'); return; }
  /* параметр выставлен точно — это ручка прибора; показания — с разбросом */
  if(!xs.startsWith('p:')) x=labJitter(x,σ);
  y=labJitter(y,σ);
  lab.pointsOf.push({x,y});
  labRefresh();
}

function labSeries(){
  const a=A(); if(!a) return;
  const xs=$('#lab-x').value, ys=$('#lab-y').value, σ=labScatter();
  if(!xs.startsWith('p:')){ toast('Серия снимается по параметру: выберите параметр по оси X'); return; }
  const key_=xs.slice(2);
  const num_=s=>parseFloat(String(s).replace(',','.'));
  const from_=num_($('#lab-p0').value), to=num_($('#lab-p1').value), n=Math.max(2,Math.min(60,num_($('#lab-n').value)|0));
  const tBefore=Math.max(0,num_($('#lab-at').value)||0);
  if(!isFinite(from_)||!isFinite(to)){ toast('Задайте границы серии'); return; }
  let taken_=0;
  for(let k=0;k<n;k++){
    const v=from_+(to-from_)*k/(n-1);
    const p=Object.assign({},a.params,{[key_]:v});
    const st=a.def.init(p);
    if(!a.def.timeless && tBefore>0){
      let guard=0;
      while((st.t||0)<tBefore-1e-12 && guard++<2e6){ a.def.step(st,DT,p); if(st.__stop) break; }
    }
    const y=labValue(a,ys,st,p);
    if(isFinite(y)){ lab.pointsOf.push({x:v,y:labJitter(y,σ)}); taken_++; }
  }
  toast(taken_?`Снято точек: ${taken_}`:'Ни одной точки: значение не определено');
  labRefresh();
}

/* преобразованные ряды и подписи осей */
function labRows(){
  const tx=LAB_TRANSFORMS[$('#lab-tx').value]||LAB_TRANSFORMS.x, ty=LAB_TRANSFORMS[$('#lab-ty').value]||LAB_TRANSFORMS.x;
  const X=lab.pointsOf.map(q=>tx.f(q.x)), Y=lab.pointsOf.map(q=>ty.f(q.y));
  const name_=(sel,reserve)=>{ const o=$(sel).selectedOptions&&$(sel).selectedOptions[0]; return o?(o.dataset.k||o.textContent):reserve; };
  const nameX=name_('#lab-x','x'), nameY=name_('#lab-y','y');
  const wrapper=(t,name_2)=>t==='x'?name_2:t.replace('x','('+name_2+')');
  return {X,Y,tx,ty,captionX:wrapper(tx.name_,nameX),captionY:wrapper(ty.name_,nameY)};
}

function labRefresh(){
  lab.x=$('#lab-x').value; lab.y=$('#lab-y').value;
  const R=labRows(), m=labLSQ(R.X,R.Y,$('#lab-zero').checked);
  // таблица
  $('#lab-rows').innerHTML=lab.pointsOf.map((q,i)=>`<tr><td>${i+1}</td><td>${labNumber(q.x)}</td><td>${labNumber(q.y)}</td>
    <td>${labNumber(R.X[i])}</td><td>${labNumber(R.Y[i])}</td>
    <td><button class="lab-del" data-i="${i}" aria-label="Удалить точку ${i+1}">×</button></td></tr>`).join('')
    || '<tr><td colspan="6" class="lab-empty">Точек пока нет. Нажмите «Снять точку» или «Серия».</td></tr>';
  $('#lab-rows').querySelectorAll('.lab-del').forEach(b=>b.onclick=()=>{ lab.pointsOf.splice(+b.dataset.i,1); labRefresh(); });
  $('#lab-th-x').textContent=R.tx.name_==='x'?'X':R.tx.name_.replace('x','X');
  $('#lab-th-y').textContent=R.ty.name_==='x'?'Y':R.ty.name_.replace('x','Y');
  // итог
  const out=$('#lab-fit');
  if(!m){ out.textContent=lab.pointsOf.length<2?'Нужно хотя бы две точки.':'По этим точкам прямую не провести.'; }
  else {
    out.innerHTML=`<b>прямая:</b> ${esc(R.captionY)} = (${labWithErr(m.a,m.σa)})·${esc(R.captionX)}`+
      ($('#lab-zero').checked?'':` + (${labWithErr(m.b,m.σb)})`)+
      `<br><b>наклон</b> ${labWithErr(m.a,m.σa)} · <b>R²</b> = ${m.R2.toFixed(4).replace('.',',')} · точек: ${m.n}`+
      (m.R2<0.9&&m.n>2?'<br><span class="lab-warn">Точки плохо ложатся на прямую — попробуйте выпрямить ось: x², √x, 1/x или ln.</span>':'');
  }
  labDraw(R,m);
  const lively=document.querySelector('#lab-live'); if(lively) lively.textContent=m?`Наклон ${labWithErr(m.a,m.σa)}, точек ${m.n}`:'';
}

function labDraw(R,m){
  const cv=$('#lab-cv'); if(!cv||!cv.getContext) return;
  const dpr=window.devicePixelRatio||1, W=cv.clientWidth||460, H=cv.clientHeight||200;
  cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
  const c=cv.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0);
  c.fillStyle=css('--panel-2'); c.fillRect(0,0,W,H);
  const P=[]; for(let i=0;i<R.X.length;i++) if(isFinite(R.X[i])&&isFinite(R.Y[i])) P.push([R.X[i],R.Y[i]]);
  c.font='11px '+(css('--mono')||'monospace'); c.textBaseline='middle';
  if(!P.length){ c.fillStyle=css('--ink-3'); c.fillText('здесь появятся точки',W/2-70,H/2); return; }
  let x0=Math.min(...P.map(q=>q[0])), x1=Math.max(...P.map(q=>q[0]));
  let y0=Math.min(...P.map(q=>q[1])), y1=Math.max(...P.map(q=>q[1]));
  if($('#lab-zero').checked){ x0=Math.min(x0,0); y0=Math.min(y0,0); x1=Math.max(x1,0); y1=Math.max(y1,0); }
  if(x1-x0<1e-12){ x0-=1; x1+=1; } if(y1-y0<1e-12){ y0-=1; y1+=1; }
  const px=(x1-x0)*0.06, py=(y1-y0)*0.1; x0-=px; x1+=px; y0-=py; y1+=py;
  const L=46, B=22, X=v=>L+(v-x0)/(x1-x0)*(W-L-10), Y=v=>H-B-(v-y0)/(y1-y0)*(H-B-10);
  c.strokeStyle=css('--line'); c.lineWidth=1;
  c.beginPath(); c.moveTo(L,6); c.lineTo(L,H-B); c.lineTo(W-6,H-B); c.stroke();
  c.fillStyle=css('--ink-3');
  c.fillText(labNumber(y1),2,12); c.fillText(labNumber(y0),2,H-B-4);
  c.fillText(labNumber(x0),L,H-8); const t1=labNumber(x1); c.fillText(t1,W-8-c.measureText(t1).width,H-8);
  if(m){
    c.strokeStyle=css('--accent'); c.lineWidth=2;
    c.beginPath(); c.moveTo(X(x0),Y(m.a*x0+m.b)); c.lineTo(X(x1),Y(m.a*x1+m.b)); c.stroke();
  }
  c.fillStyle=css('--measure');
  for(const [x,y] of P){ c.beginPath(); c.arc(X(x),Y(y),3.5,0,7); c.fill(); }
}

function labCSV(){
  const R=labRows();
  const q=s=>'"'+String(s).replace(/"/g,'""')+'"';
  const full=sel=>{ const o=$(sel).selectedOptions&&$(sel).selectedOptions[0]; return o?o.textContent.replace(/^параметр: /,''):''; };
  const linesOf=[['№',full('#lab-x'),full('#lab-y'),R.captionX,R.captionY].map(q).join(';')];
  lab.pointsOf.forEach((p,i)=>linesOf.push([i+1,p.x,p.y,R.X[i],R.Y[i]].map(v=>typeof v==='number'?String(v).replace('.',','):v).join(';')));
  const m=labLSQ(R.X,R.Y,$('#lab-zero').checked);
  if(m) linesOf.push('', `${q('наклон a')};${String(m.a).replace('.',',')};${q('±')};${String(m.σa).replace('.',',')}`,
                         `${q('сдвиг b')};${String(m.b).replace('.',',')};${q('±')};${String(m.σb).replace('.',',')}`,
                         `${q('R²')};${String(m.R2).replace('.',',')}`);
  return '﻿'+linesOf.join('\r\n');
}

function attachLab(){
  const box=document.querySelector('#modal-lab'); if(!box) return;
  const on_=(sel,ev,f)=>{ const el=document.querySelector(sel); if(el) el[ev]=f; };
  on_('#lab-close','onclick',closeLab);
  box.addEventListener('click',e=>{ if(e.target===box) closeLab(); });
  box.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); closeLab(); } });
  on_('#lab-x','onchange',()=>{ labBounds(); labRefresh(); });
  on_('#lab-y','onchange',labRefresh);
  on_('#lab-tx','onchange',labRefresh);
  on_('#lab-ty','onchange',labRefresh);
  on_('#lab-zero','onchange',labRefresh);
  on_('#lab-take','onclick',labTake);
  on_('#lab-series','onclick',labSeries);
  on_('#lab-clear','onclick',()=>{ lab.pointsOf=[]; labRefresh(); });
  on_('#lab-csv','onclick',()=>{
    if(!lab.pointsOf.length){ toast('Таблица пуста'); return; }
    const a=A(), name_=`лаборатория-${(a&&S.active)||'сцена'}.csv`;
    saveToFile(name_,new Blob([labCSV()],{type:'text/csv;charset=utf-8'}));
  });
  on_('#lab-copy','onclick',()=>{
    if(!lab.pointsOf.length){ toast('Таблица пуста'); return; }
    const t=labCSV().replace(/^﻿/,'').replace(/;/g,'\t');
    try{ navigator.clipboard.writeText(t).then(()=>toast('Таблица скопирована — вставьте в таблицу или отчёт'),()=>toast('Не удалось скопировать')); }
    catch(_){ toast('Не удалось скопировать'); }
  });
  on_('#mi-lab','onclick',()=>{ const p=document.querySelector('#pop-simmenu'); if(p) p.classList.add('hidden'); openLab(); });
}
