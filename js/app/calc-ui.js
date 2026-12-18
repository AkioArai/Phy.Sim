'use strict';
/* ===================== ВЫЧИСЛИТЕЛЬ =====================
   Две вкладки: «Счёт» — выражение с единицами и погрешностью, перевод
   единиц, проверка размерности равенства; «Формула» — любая формула курса,
   решённая относительно любой её величины. Движок — js/calc.js (ВЫЧ), он
   не знает про DOM и проверяется отдельно (npm run calc). Здесь — только
   панель: справа на компьютере, во весь экран на телефоне. */
function hasCalc(){ return typeof CALC!=='undefined'; }
const calcState={tab:'expr',formula:null,unknownOne:null,valuesOf:{},cache:null};

/* Все формулы курса, которые разбираются, по равенствам: у одной строки
   «v_x = …, v_y = …» их несколько, и решать нужно каждое отдельно. */
function courseFormulas(){
  if(calcState.cache) return calcState.cache;
  const out=[];
  for(const t of ALL) (t.formulas||[]).forEach((f,i)=>{
    let eqs; try{ eqs=CALC.fromTeX(f.tex); }catch(_){ return; }
    eqs.forEach((eq,k)=>out.push({topic_:t,f:i,k,eq,tex:CALC.toTeX(eq),perUnit:CALC.variables(eq)}));
  });
  return calcState.cache=out;
}
// функцией, а не const: её зовёт отрисовка конспекта ещё при запуске, раньше этой строки
function formulaSolvable(f){ try{ CALC.fromTeX(f.tex); return true; }catch(_){ return false; } }

/* Что за величина — из «Справочника»: v → «скорость, м/с». Буква одна на
   разные вещи в разных разделах (k — жёсткость, постоянная Больцмана,
   Кулона), поэтому ищем сначала в разделе темы. */
const SYMBOLS_SECTION={mech:'Механика',th:'Теплота',el:'Электричество и магнетизм',em:'Электричество и магнетизм',op:'Волны, оптика, кванты',q:'Волны, оптика, кванты'};
function quantityHint(name_,topic_){
  const basis=name_.replace(/_\{.*$/,'').replace(/'+$/,'').replace(/^\\Delta /,'\\Delta ');
  const sectionOf=SYMBOLS_SECTION[(topic_&&topic_.id||'').split('.')[0]];
  const find2=rows=>{ for(const [simOf,whatIs,unitOf_] of rows){
      const variants=simOf.replace(/\$/g,'').split(/,\\?\s*/).map(x=>x.trim());
      if(variants.indexOf(basis)>=0) return {whatIs,unitOf_}; } return null; };
  const ownOne=SYMBOLS.find(([r])=>r===sectionOf);
  return (ownOne&&find2(ownOne[1]))||SYMBOLS.reduce((a,[,rows])=>a||find2(rows),null);
}
/* Постоянные подставляем сами, но только там, где буква точно означает её:
   h в механике — высота, а не Планк; c в теплоте — теплоёмкость. */
function constantFor(name_,topic_){
  const r=(topic_&&topic_.id||'').split('.')[0];
  const always={'G':'6,674·10⁻¹¹ Н·м²/кг²','\\hbar':'1,0546·10⁻³⁴ Дж·с','N_{A}':'6,022·10²³ 1/моль',
    '\\varepsilon_{0}':'8,854·10⁻¹² Ф/м','\\mu_{0}':'1,2566·10⁻⁶ Гн/м','m_{e}':'9,109·10⁻³¹ кг','k_{\\text {Б}}':'1,381·10⁻²³ Дж/К'};
  if(always[name_]) return always[name_];
  if(name_==='g'&&(r==='mech'||r==='th')) return '9,8 м/с²';
  if(name_==='c'&&(r==='em'||r==='op'||r==='q')) return '2,998·10⁸ м/с';
  if(name_==='h'&&r==='q') return '6,626·10⁻³⁴ Дж·с';
  if(name_==='e'&&(r==='q'||r==='el')) return '1,602·10⁻¹⁹ Кл';
  if(name_==='k'&&r==='el') return '8,988·10⁹ Н·м²/Кл²';
  if(name_==='k'&&(r==='th'||r==='q')) return '1,381·10⁻²³ Дж/К';
  if(name_==='R'&&r==='th') return '8,314 Дж/(моль·К)';
  return null;
}

function buildCalc(){
  let c=document.getElementById('calc'); if(c) return c;
  c=document.createElement('div'); c.id='calc'; c.className='calc hidden';
  c.setAttribute('role','dialog'); c.setAttribute('aria-label','Вычислитель');
  c.innerHTML=`
    <div class="calc-h">
      <div class="calc-tabs" role="tablist"><button data-ct="expr" class="on" role="tab">Счёт</button><button data-ct="form" role="tab">По формуле</button></div>
      <button class="iconbtn calc-kb" title="Клавиатура устройства" aria-label="Клавиатура устройства" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/></svg></button>
      <button class="iconbtn calc-x" title="Закрыть (Esc)" aria-label="Закрыть">×</button>
    </div>
    <div class="calc-page" data-cp="expr">
      <div class="calc-screen">
        <input class="calc-in" id="calc-in" type="text" inputmode="text" autocomplete="off" autocorrect="off"
          autocapitalize="off" spellcheck="false" placeholder="72 км/ч в м/с">
        <div class="calc-out" id="calc-out"></div>
      </div>
      <div class="calc-l">Попробуйте</div>
      <div class="calc-ex">${['72 км/ч в м/с','(2,5 ± 0,1) м / (3,0 ± 0,2) с','½ · 2 кг · (3 м/с)²','h c / (500 нм) в эВ',
        '√(2 g · 10 м)','sin(30°)','Н = кг·м/с²','1500 об/мин в рад/с'].map(x=>`<button class="calc-chip">${esc(x)}</button>`).join('')}</div>
      <div class="calc-l calc-hist-h hidden">Недавнее</div>
      <div class="calc-hist" id="calc-hist"></div>
      <details class="calc-help"><summary>Как писать</summary>
        <p><b>Единицы — по-русски</b>, как в курсе: м, с, кг, Н, Дж, Вт, Па, В, А, Ом, Ф, Тл, эВ, л, мин, ч,
          °, % и приставки: км, мм, мкФ, нм, МэВ. Степень — м² или м^2.</p>
        <p><b>Латинские буквы — постоянные</b>: g, c, G, h, ħ (hbar), e, me, mp, k (Кулона), kB, NA, R, ε0, μ0, π.
          Кириллическая «с» — секунда, латинская «c» — скорость света.</p>
        <p><b>Погрешность</b>: (2,5 ± 0,1) м, 2,5 ± 0,1 м или 3 кг ± 2 %. Считается по правилу
          σ = √Σ(∂f/∂x·σ)²: оно верно, пока погрешности малы.</p>
        <p><b>Перевод</b>: в конце «в км/ч» или «→ км/ч». <b>Проверка размерности</b>: напишите равенство
          единиц — «Дж = Н·м».</p>
        <p>Пробел между числом и единицей связывает сильнее деления: 72 км/ч — это 72 км, делённые на час,
          а 1/2 кг — это 1/(2 кг). Функции: sin, cos, tg, arcsin, arccos, arctg, √ или sqrt, ln, lg, exp.
          Угол без знака ° считается в радианах.</p>
      </details>
    </div>
    <div class="calc-page hidden" data-cp="form">
      <div class="calc-fpick">
        <input class="calc-in" id="calc-fq" type="text" autocomplete="off" spellcheck="false" placeholder="Найти формулу: период, линза, Ом…">
        <div class="calc-flist" id="calc-flist"></div>
      </div>
      <div class="calc-fsel hidden" id="calc-fsel">
        <button class="btn calc-back">← Другая формула</button>
        <div class="calc-ftop"><div class="calc-ftex" id="calc-ftex"></div><div class="calc-fwho" id="calc-fwho"></div></div>
        <div class="calc-l">Найти</div>
        <div class="calc-unk" id="calc-unk"></div>
        <div class="calc-l">Известно</div>
        <div class="calc-fields" id="calc-fields"></div>
        <div class="calc-fres" id="calc-fres"></div>
      </div>
    </div>
    <div class="calc-pad" id="calc-pad"></div>`;
  document.body.appendChild(c);
  c.querySelector('.calc-x').onclick=closeCalc;
  c.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>calcTab(b.dataset.ct));
  const input=c.querySelector('#calc-in');
  let expected=null;
  input.addEventListener('input',()=>{ clearTimeout(expected); expected=setTimeout(evalLine,90); });
  input.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Enter'){ evalLine(); rememberLine(input.value); }
    if(e.key==='Escape'){ e.preventDefault(); closeCalc(); }
  });
  c.querySelectorAll('.calc-chip').forEach(b=>b.onclick=()=>{ input.value=b.textContent; evalLine(); if(!padOnly()) input.focus(); });
  input.addEventListener('focus',()=>{ calcState.target=input; markTarget(); });
  c.querySelector('.calc-kb').onclick=()=>{ LS.set('calcKbd',padOnly()); applyPad(); const t=calcState.target||input; if(!padOnly()) t.focus(); };
  buildPad(c.querySelector('#calc-pad'));
  const searchOf=c.querySelector('#calc-fq');
  searchOf.addEventListener('input',()=>formulaList(searchOf.value));
  searchOf.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Escape'){ e.preventDefault(); closeCalc(); } });
  c.querySelector('.calc-back').onclick=()=>{ calcState.formula=null; showFormula(); applyPad(); };
  // клавиши сцены внутри панели не нужны
  c.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); closeCalc(); } e.stopPropagation(); });
  return c;
}
function calcTab(id){
  calcState.tab=id;
  const c=buildCalc();
  c.querySelectorAll('[data-ct]').forEach(b=>b.classList.toggle('on',b.dataset.ct===id));
  c.querySelectorAll('[data-cp]').forEach(p=>p.classList.toggle('hidden',p.dataset.cp!==id));
  if(id==='form') showFormula();
  else { drawHistory(); calcState.target=$('#calc-in'); markTarget(); setTimeout(()=>{ const i=$('#calc-in'); if(i&&!isNarrow()&&!padOnly()) i.focus(); },30); }
  applyPad();
}
function openCalc(options){
  if(!hasCalc()){ toast('Вычислитель не загрузился'); return; }
  const c=buildCalc();
  c.classList.remove('hidden');
  document.documentElement.classList.add('calc-on');
  options=options||{};
  if(options.formula){ calcState.formula=options.formula; calcState.unknownOne=null; calcTab('form'); }
  else calcTab(options.tab||calcState.tab);
  requestAnimationFrame(resize);
}
function closeCalc(){
  const c=document.getElementById('calc'); if(c) c.classList.add('hidden');
  document.documentElement.classList.remove('calc-on');
  requestAnimationFrame(resize);
}
const calcOpen=()=>{ const c=document.getElementById('calc'); return !!c&&!c.classList.contains('hidden'); };

/* ---------- Клавиатура вычислителя ----------
   На планшете и телефоне системная клавиатура закрывает полэкрана и не
   знает ни «м/с²», ни «±». Поэтому по умолчанию на сенсорном экране поля
   не вызывают её (inputmode="none"), а ввод идёт с этой клавиатуры; кнопка
   с клавиатурой в шапке включает системную. На компьютере печатать удобнее
   руками — там клавиатура вычислителя просто подсказка под полем. */
const CALC_KEYS=[
  ['7','8','9','÷','(',')'],
  ['4','5','6','×','^','√('],
  ['1','2','3','−','±','°'],
  ['0',',','π','+','⌫','=']];
const CALC_UNITS=['м','с','кг','Н','Дж','Вт','Па','В','А','Ом','м/с','м/с²','км/ч','К','эВ','Гц','Кл','Ф','Тл'];
const CALC_MORE=['sin(','cos(','tg(','ln(','lg(','g','c','h','e','10^',' в ','²','³','мк','м','к','М','н'];
function touchy(){ return !!(window.matchMedia&&matchMedia('(pointer:coarse)').matches); }
function padOnly(){ const v=LS.get('calcKbd',null); return v===null?touchy():!v; }
function buildPad(box){
  const key=(t,cls)=>`<button type="button" class="ck${cls?' '+cls:''}" data-k="${esc(t)}">${esc(t==='√('?'√':t==='10^'?'10ˣ':t===' в '?'в …':(t.length>1?t.replace(/\($/,''):t))}</button>`;
  box.innerHTML=`<div class="ck-strip">${CALC_UNITS.map(u=>key(u,'unit')).join('')}</div>`+
    `<div class="ck-grid">${CALC_KEYS.map(r=>r.map(t=>key(t,/[0-9,π]/.test(t)&&t.length===1?'num':t==='='?'eq':t==='⌫'?'del':'op')).join('')).join('')}</div>`+
    `<div class="ck-strip">${CALC_MORE.map(u=>key(u,'fn')).join('')}<button type="button" class="ck fn clr" data-k="AC">очистить</button></div>`;
  box.addEventListener('pointerdown',e=>{ if(e.target.closest('.ck')) e.preventDefault(); });   // фокус и курсор остаются в поле
  box.querySelectorAll('.ck').forEach(b=>b.onclick=()=>padKey(b.dataset.k));
}
function padKey(k){
  const t=calcState.target&&document.body.contains(calcState.target)&&!calcState.target.closest('.hidden')?calcState.target:(calcState.tab==='form'?document.querySelector('#calc-fields .calc-val'):$('#calc-in'));
  if(!t) return;
  const v=t.value, a=t.selectionStart==null||document.activeElement!==t?v.length:t.selectionStart, b=t.selectionEnd==null||document.activeElement!==t?v.length:t.selectionEnd;
  let nv=v, pos=a;
  if(k==='⌫'){ if(a===b&&a>0){ nv=v.slice(0,a-1)+v.slice(b); pos=a-1; } else { nv=v.slice(0,a)+v.slice(b); pos=a; } }
  else if(k==='AC'){ nv=''; pos=0; }
  else if(k==='='){ if(t.id==='calc-in'){ evalLine(); rememberLine(v); } return; }
  else {
    // единица после числа — через пробел, как в курсе: «72 км/ч»
    let ins=k==='×'?' · ':k==='÷'?' / ':k==='+'?' + ':k==='−'?' − ':k==='±'?' ± ':k;
    if(/^[А-Яа-яЁё]/.test(k)&&a>0&&/[0-9)]$/.test(v.slice(0,a))) ins=' '+ins;
    nv=v.slice(0,a)+ins+v.slice(b); pos=a+ins.length;
  }
  t.value=nv;
  try{ t.setSelectionRange(pos,pos); }catch(_){}
  t.dispatchEvent(new Event('input',{bubbles:true}));
}
function applyPad(){
  const c=document.getElementById('calc'); if(!c) return;
  const only=padOnly();
  c.classList.toggle('pad-only',only);
  c.querySelectorAll('.calc-in#calc-in,.calc-val').forEach(i=>i.setAttribute('inputmode',only?'none':'text'));
  const kb=c.querySelector('.calc-kb'); if(kb){ kb.setAttribute('aria-pressed',String(!only)); kb.classList.toggle('on',!only); }
  // в списке формул клавиатура не нужна: там ищут словами
  const pad=c.querySelector('#calc-pad'); if(pad) pad.classList.toggle('hidden',calcState.tab==='form'&&!calcState.formula);
}
function markTarget(){
  document.querySelectorAll('#calc .calc-in,#calc .calc-val').forEach(i=>i.classList.toggle('tgt',i===calcState.target));
}

/* ---------- Счёт ---------- */
function evalLine(){
  const input=$('#calc-in'), out=$('#calc-out'); if(!input||!out) return;
  const s=input.value.trim();
  if(!s){ out.innerHTML=''; return; }
  let r;
  try{ r=CALC.countUp(s); }
  catch(e){
    const p2=e.parse_&&typeof e.position_==='number'&&e.position_<s.length ? e.position_ : -1;
    out.innerHTML=`<div class="calc-err">${esc(e.message)}</div>`+
      (p2>=0?`<div class="calc-where">${esc(s.slice(0,p2))}<mark>${esc(s.slice(p2,p2+1)||' ')}</mark>${esc(s.slice(p2+1))}</div>`:'');
    return;
  }
  if(r.viewKind==='равенство'){
    out.innerHTML=`<div class="calc-verdict ${r.converges?'ok':'bad'}">${esc(r.text_)}</div>`+
      (r.notesList.length?`<div class="calc-note">${r.notesList.map(esc).join('<br>')}</div>`:'');
    return;
  }
  out.innerHTML=`<div class="calc-res">${esc(r.text_)}</div>`+
    (r.otherwise?`<div class="calc-alt">= ${esc(r.otherwise)}</div>`:'')+
    (r.relativeOne?`<div class="calc-alt">относительная погрешность ${CALC.num(r.relativeOne*100,2)} %</div>`:'')+
    (r.understood.length?`<div class="calc-note">Как понято: ${r.understood.map(p=>`<b>${esc(p.name_)}</b> — ${esc(p.whatIs)}`).join(', ')}</div>`:'')+
    (r.notesList.length?`<div class="calc-note warn">${r.notesList.map(esc).join('<br>')}</div>`:'');
}
function rememberLine(s){
  s=String(s||'').trim(); if(!s) return;
  try{ CALC.countUp(s); }catch(_){ return; }        // в историю — только то, что посчиталось
  const h=[s].concat((LS.get('calcHist',[])||[]).filter(x=>x!==s)).slice(0,10);
  LS.set('calcHist',h); drawHistory();
}
function drawHistory(){
  const box=$('#calc-hist'); if(!box) return;
  const h=LS.get('calcHist',[])||[];
  const head=document.querySelector('.calc-hist-h'); if(head) head.classList.toggle('hidden',!h.length);
  box.innerHTML=h.map(x=>`<button class="calc-hrow">${esc(x)}</button>`).join('');
  box.querySelectorAll('.calc-hrow').forEach(b=>b.onclick=()=>{ $('#calc-in').value=b.textContent; evalLine(); });
}

/* ---------- Формула ---------- */
function showFormula(){
  const selected=!!calcState.formula;
  $('#calc-fsel').classList.toggle('hidden',!selected);
  document.querySelector('.calc-fpick').classList.toggle('hidden',selected);
  if(!selected){ formulaList($('#calc-fq').value); return; }
  const f=calcState.formula;
  const ftex=$('#calc-ftex'); ftex.innerHTML=`$$${f.tex}$$`;
  $('#calc-fwho').textContent=f.topic_.title;
  if(!calcState.unknownOne||f.perUnit.indexOf(calcState.unknownOne)<0){
    // по умолчанию — то, что стоит слева один
    calcState.unknownOne= f.eq.a.k==='var' ? f.eq.a.name_ : f.perUnit[0];
  }
  const unk=$('#calc-unk');
  unk.innerHTML=f.perUnit.map(p=>`<button class="calc-v${p===calcState.unknownOne?' on':''}" data-v="${esc(p)}">$${p}$</button>`).join('');
  unk.querySelectorAll('.calc-v').forEach(b=>b.onclick=()=>{ calcState.unknownOne=b.dataset.v; showFormula(); });
  const fields=$('#calc-fields');
  fields.innerHTML=f.perUnit.filter(p=>p!==calcState.unknownOne).map(p=>{
    const pm=quantityHint(p,f.topic_), post=constantFor(p,f.topic_);
    if(calcState.valuesOf[p]===undefined&&post) calcState.valuesOf[p]=post;
    const value=calcState.valuesOf[p]||'';
    return `<label class="calc-row"><span class="calc-var">$${p}$</span>
      <input class="calc-val" data-v="${esc(p)}" type="text" autocomplete="off" spellcheck="false"
        value="${esc(value)}" placeholder="${esc(pm&&pm.unitOf_&&pm.unitOf_!=='—'?'например, 2 '+pm.unitOf_.split(/[ ;(]/)[0]:'число')}">
      <span class="calc-hint">${esc(pm?pm.whatIs:'')}${post?' · постоянная, подставлена':''}</span></label>`;
  }).join('');
  fields.querySelectorAll('.calc-val').forEach((i,k)=>{
    if(k===0&&(!calcState.target||!calcState.target.classList.contains('calc-val'))) calcState.target=i;
    i.addEventListener('focus',()=>{ calcState.target=i; markTarget(); });
    i.addEventListener('pointerdown',()=>{ calcState.target=i; markTarget(); });
    i.addEventListener('input',()=>{ calcState.valuesOf[i.dataset.v]=i.value; solveFormula(); });
    i.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Escape'){ e.preventDefault(); closeCalc(); } });
  });
  typeset($('#calc-fsel'));
  applyPad(); markTarget();
  solveFormula();
}
function solveFormula(){
  const f=calcState.formula, x=calcState.unknownOne, res=$('#calc-fres'); if(!f||!res) return;
  document.querySelectorAll('#calc-fields .calc-val').forEach(i=>i.classList.remove('bad'));
  const inputs={}; let empty=0;
  for(const p of f.perUnit) if(p!==x){ const v=(calcState.valuesOf[p]||'').trim(); if(!v) empty++; inputs[p]=v; }
  if(empty){ res.innerHTML=`<div class="calc-note">Заполните ${empty===1?'ещё одно поле':'поля выше'} — с единицами: «2 кг», «9,8 м/с²», «(1,00 ± 0,01) м».</div>`; return; }
  try{
    const r=CALC.solveFor(f.eq,x,inputs);
    // формула уже решена относительно x — второй раз её не показываем
    const alreadyExpressed=f.eq.a.k==='var'&&f.eq.a.name_===x;
    res.innerHTML=(r.tex&&!alreadyExpressed?`<div class="calc-ftex">$$${r.tex}$$</div>`:'')+
      `<div class="calc-res">$${x}$ = ${esc(r.answer.text_)}</div>`+
      (r.answer.otherwise?`<div class="calc-alt">= ${esc(r.answer.otherwise)}</div>`:'')+
      (r.answer.others?`<div class="calc-alt">другие корни: ${r.answer.others.map(esc).join('; ')}</div>`:'')+
      (r.answer.notesList.length?`<div class="calc-note">${r.answer.notesList.map(esc).join('<br>')}</div>`:'');
  }catch(e){
    if(e.fieldOf){ const i=document.querySelector(`#calc-fields .calc-val[data-v="${CSS&&CSS.escape?CSS.escape(e.fieldOf):e.fieldOf}"]`); if(i) i.classList.add('bad'); }
    res.innerHTML=`<div class="calc-err">${e.fieldOf?'$'+e.fieldOf+'$: ':''}${esc(e.message)}</div>`;
  }
  typeset(res);
}
function formulaList(requestOf){
  const box=$('#calc-flist'); if(!box) return;
  const q=String(requestOf||'').trim().toLowerCase();
  const all=courseFormulas();
  const fitsIn=f=>!q||f.topic_.title.toLowerCase().indexOf(q)>=0||f.tex.toLowerCase().indexOf(q)>=0||
    f.perUnit.some(p=>{ const pm=quantityHint(p,f.topic_); return pm&&pm.whatIs.toLowerCase().indexOf(q)>=0; });
  const ownItem=S.topic&&all.filter(f=>f.topic_===S.topic&&fitsIn(f));
  const otherItems=all.filter(f=>(!S.topic||f.topic_!==S.topic)&&fitsIn(f)).slice(0,q?80:40);
  const row=f=>`<button class="calc-frow" data-i="${all.indexOf(f)}"><span class="calc-fw">${esc(f.topic_.title)}</span>$${f.tex}$</button>`;
  box.innerHTML=(ownItem&&ownItem.length?`<div class="calc-l">В этой теме</div>${ownItem.map(row).join('')}`:'')+
    (otherItems.length?`<div class="calc-l">${q?'Найдено':'Все формулы курса'}</div>${otherItems.map(row).join('')}`:'')+
    (!(ownItem&&ownItem.length)&&!otherItems.length?'<div class="calc-note">Ничего не нашлось.</div>':'')+
    `<div class="calc-note">Решаются ${all.length} равенств из формул курса. Векторы, интегралы, производные и
      неравенства так не решить — их здесь нет.</div>`;
  box.querySelectorAll('.calc-frow').forEach(b=>b.onclick=()=>{
    calcState.formula=all[+b.dataset.i]; calcState.unknownOne=null; showFormula();
  });
  typeset(box);
}
/* Кнопка «решить» у формулы в конспекте. */
function solveCourseFormula(topic_,i){
  const f=courseFormulas().find(x=>x.topic_===topic_&&x.f===i);
  if(f) openCalc({formula:f});
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&typeof pathOpen==='function'&&pathOpen()&&!techniqueOpen()){ e.preventDefault(); e.stopPropagation(); closePathPanel(); return; }
  if(e.key==='Escape'&&calcOpen()&&!techniqueOpen()){ e.preventDefault(); e.stopPropagation(); closeCalc(); }
},true);
$$('#btn-calc').onclick=()=>calcOpen()?closeCalc():openCalc();
$$('#m-calc').onclick=()=>openCalc();
{ const mpp=document.getElementById('m-search'); if(mpp) mpp.onclick=()=>cmdkOpen(); }
$$('#mi-calc').onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openCalc(); };
{ const ss=document.getElementById('mi-share'); if(ss) ss.onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); shareExperiment(); }; }
{ const uu_=document.getElementById('mi-lesson'); if(uu_) uu_.onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); if(isNarrow()) setSheetTab('notes'); startLesson(); }; }
{ const sl=document.getElementById('mi-gloss'); if(sl) sl.onclick=()=>{ $('#pop-simmenu').classList.add('hidden'); openGlossary(); }; }

