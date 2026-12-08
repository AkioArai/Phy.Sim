'use strict';
/* ============================ РЕЖИМ УЧИТЕЛЯ ============================
   Печать контрольной в нескольких вариантах и отдельного листа ответов.

   Смысл ровно в том, ради чего задачи вообще считаются формулой, а не
   записаны числом: у каждого варианта свои параметры симуляции, поэтому
   и ответы разные. Списать у соседа нечего, а проверять всё равно по
   одному листу.

   Две вещи, из-за которых это не сводится к «распечатать условия»:

   1) На бумаге нет панели параметров, а условия ссылаются на неё
      («значения — в параметрах слева»). Значит, в каждый вариант нужно
      вписать сами числа. Какие именно — определяем не на глаз: гоняем
      answer через Proxy и смотрим, какие ключи она действительно читает.
      Что не влияет на ответ, то и печатать незачем.

   2) Случайные параметры сплошь и рядом дают «события не происходит»
      (брошенное вверх тело не останавливается, если его разгоняют).
      Поэтому набор перебирается, пока ответ не окажется конечным. */

/* Число для печати: без хвоста нулей, но и без потери значащих цифр.
   fmt() всегда даёт два знака после точки, и «1404.00 Ом» в условии
   контрольной выглядит опечаткой. */
function fmtNice(v){
  if(!isFinite(v)) return '—';
  if(Number.isInteger(v)) return String(v);
  const a=Math.abs(v);
  if(a>=1e5||(a<1e-3&&a>0)) return v.toExponential(2);
  return String(+v.toFixed(a>=100?1:a>=1?2:4));
}

/* Склонение при числительном: «6 вариантов по 4 задачи». */
function plural(n,one,few,many){
  const d=Math.abs(n)%100, e=d%10;
  return n+' '+(d>10&&d<20?many:e===1?one:e>=2&&e<=4?few:many);
}

/* Какие параметры читает answer. Proxy-ловушка честнее любого разбора
   текста: она видит ровно те обращения, что произошли. */
function answerParams(pr, params){
  const used=new Set();
  try{
    pr.answer(new Proxy(Object.assign({}, params),{ get(t,k){ if(typeof k==='string') used.add(k); return t[k]; } }));
  }catch(_){ /* упавшая answer просто не даст списка — не беда */ }
  return [...used];
}

/* Датчик случайных чисел с явным зерном: «вариант 3» обязан печататься
   одинаково и сегодня, и через месяц, иначе учитель не сможет повторить
   раздачу или проверить работу по позже распечатанному ключу. */
function seeded(seed){
  let s=(seed>>>0)||1;
  return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
}

function randomParams(def, rnd){
  const p={};
  for(const q of def.params){
    if(q.type==='group') continue;
    if(q.type==='select'){ const o=q.options||[]; p[q.key]=o.length?o[Math.floor(rnd()*o.length)].v:q.default; }
    else if(typeof q.default==='boolean') p[q.key]=rnd()<0.5;
    else if(typeof q.min==='number'&&typeof q.max==='number'){
      /* Берём среднюю треть диапазона: у краёв слишком часто получается
         вырожденный случай, а «красивые» числа нужнее экзотических.
         Шаг параметра округляет до того же вида, что и ползунок. */
      const lo=q.min+(q.max-q.min)*0.25, hi=q.min+(q.max-q.min)*0.75;
      const v=lo+rnd()*(hi-lo);
      p[q.key]=q.step?Math.round(v/q.step)*q.step:Math.round(v*100)/100;
    } else p[q.key]=q.default;
  }
  return p;
}

/* Набор параметров, при котором у задачи есть конечный ответ. */
function solvableParams(pr, def, rnd){
  for(let i=0;i<60;i++){
    const p=randomParams(def,rnd);
    let v; try{ v=pr.answer(p); }catch(_){ continue; }
    if(typeof v==='number'&&isFinite(v)) return {params:p, answer:v};
  }
  const p={}; for(const q of def.params) if(q.type!=='group') p[q.key]=q.default;
  let v=NaN; try{ v=pr.answer(p); }catch(_){}
  return {params:p, answer:v};       // сдаёмся и печатаем умолчания
}

function buildVariants(o){
  const pool=[];
  for(const t of ALL){
    if(!o.topics.includes(t.id)) continue;
    (t.problems||[]).forEach((pr,i)=>{
      if(o.levels.includes(pr.level)&&pr.sim&&SIMS[pr.sim]) pool.push({t,pr,i});
    });
  }
  if(!pool.length) return [];
  const variants=[];
  for(let v=0;v<o.count;v++){
    const rnd=seeded(o.seed+v*7919);        // своё зерно на вариант
    const bag=pool.slice();
    // перемешивание Фишера — Йетса тем же датчиком, что и параметры
    for(let i=bag.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [bag[i],bag[j]]=[bag[j],bag[i]]; }
    // задачу без вычислимого ответа (её условие держится на особом наборе) пропускаем
    const items=[];
    for(const {t,pr} of bag){
      if(items.length>=o.per) break;
      const def=SIMS[pr.sim];
      const {params,answer}=solvableParams(pr,def,rnd);
      if(!Number.isFinite(answer)) continue;
      const keys=answerParams(pr,params);
      const given=def.params.filter(q=>q.type!=='group'&&keys.includes(q.key)).map(q=>{
        let v=params[q.key];
        if(q.type==='select'){ const o2=(q.options||[]).find(x=>x.v===v); v=o2?o2.t:v; }
        else if(typeof v==='boolean') v=v?'да':'нет';
        else if(typeof v==='number') v=fmtNice(v);
        return {label:q.label, value:v, unit:q.unit||''};
      });
      items.push({topic:t.title, sim:def.title, pr, given, answer, params, keys});
    }
    variants.push({n:v+1, items});
  }
  return variants;
}

function renderWorksheet(o){
  const variants=buildVariants(o);
  if(!variants.length){ toast('В выбранных темах нет задач нужного уровня'); return; }
  const box=$('#worksheet'), body=$('#ws-body');
  const date=new Date().toLocaleDateString('ru-RU');
  const sheet=v=>`
    <section class="ws-page">
      <header class="ws-head">
        <div><b>${o.title||'Контрольная работа'}</b> · вариант ${v.n}</div>
        <div class="ws-meta">Фамилия, класс: ______________________  ·  ${date}</div>
      </header>
      <ol class="ws-list">${v.items.map(it=>`
        <li>
          <div class="ws-topic">${it.topic} · ${it.sim}</div>
          <div class="ws-st">${it.pr.statement}</div>
          ${it.given.length?`<div class="ws-given"><b>Дано:</b> ${it.given.map(d=>
            `${d.label} = ${d.value}${d.unit?' '+d.unit:''}`).join(';  ')}</div>`:''}
          <div class="ws-ans">Ответ: ______________ ${it.pr.unit}</div>
        </li>`).join('')}</ol>
    </section>`;
  const key_=`
    <section class="ws-page ws-key">
      <header class="ws-head"><div><b>${o.title||'Контрольная работа'}</b> · лист ответов</div>
        <div class="ws-meta">только для учителя · ${date}</div></header>
      ${variants.map(v=>`<div class="ws-keycol"><b>Вариант ${v.n}</b><ol>${
        v.items.map(it=>`<li>${isFinite(it.answer)?fmtNice(it.answer):'события нет'} ${it.pr.unit}</li>`).join('')
      }</ol></div>`).join('')}
    </section>`;
  body.innerHTML=variants.map(sheet).join('')+(o.key?key_:'');
  typeset(body);
  box.classList.remove('hidden');
  $('#ws-count').textContent=`${plural(variants.length,'вариант','варианта','вариантов')} `+
    `по ${plural(variants[0].items.length,'задаче','задачи','задач')}`;
}

function openTeacher(){
  const topicsWithProblems=ALL.filter(t=>(t.problems||[]).length);
  const box=$('#modal-teacher');
  $('#tm-topics').innerHTML=topicsWithProblems.map(t=>
    `<label class="tm-topic"><input type="checkbox" value="${t.id}"${t.id===(S.topic&&S.topic.id)?' checked':''}>
       <span>${t.title}</span><i>${t.problems.length}</i></label>`).join('');
  box.classList.remove('hidden');
}

function initTeacher(){
  const box=$('#modal-teacher'); if(!box) return;
  const closeIt=()=>box.classList.add('hidden');
  $('#tm-cancel').onclick=closeIt;
  box.addEventListener('click',e=>{ if(e.target===box) closeIt(); });
  $('#tm-all').onclick=()=>box.querySelectorAll('#tm-topics input').forEach(c=>c.checked=true);
  $('#tm-none').onclick=()=>box.querySelectorAll('#tm-topics input').forEach(c=>c.checked=false);
  $('#tm-make').onclick=()=>{
    const topics=[...box.querySelectorAll('#tm-topics input:checked')].map(c=>c.value);
    if(!topics.length){ toast('Выберите хотя бы одну тему'); return; }
    const levels=[...box.querySelectorAll('.tm-lvl input:checked')].map(c=>+c.value);
    if(!levels.length){ toast('Выберите хотя бы один уровень сложности'); return; }
    closeIt();
    renderWorksheet({
      topics, levels,
      count:Math.max(1,Math.min(40,+$('#tm-count').value||4)),
      per:Math.max(1,Math.min(20,+$('#tm-per').value||5)),
      seed:+$('#tm-seed').value||1,
      key:$('#tm-key').checked,
      title:$('#tm-title').value.trim(),
    });
  };
  $('#ws-close').onclick=()=>$('#worksheet').classList.add('hidden');
  $('#ws-print').onclick=()=>window.print();
  $('#ws-again').onclick=()=>{ $('#worksheet').classList.add('hidden'); openTeacher(); };
}
initTeacher();


/* СТАРТ — функция запуск() в самом конце файла, см. там. */

