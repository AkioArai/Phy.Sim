'use strict';
/* ============================== ДЕРЕВО ТЕМ ============================== */
/* Избранные симуляции — быстрый доступ через палитру (клавиша J). */
function toggleFav(id){
  if(!id){ toast('Сначала откройте симуляцию'); return; }
  const i=S.favs.indexOf(id);
  i<0? S.favs.push(id) : S.favs.splice(i,1);
  LS.set('favs',S.favs);
  toast((i<0?'В избранное: ':'Убрано из избранного: ')+(SIMS[id]?SIMS[id].title:id));
}
/* Закладка на тему: используется и звёздочкой в дереве, и клавишей S. */
function toggleMark(id){
  if(!id) return;
  const i=S.marks.indexOf(id);
  i<0? S.marks.push(id) : S.marks.splice(i,1);
  LS.set('marks',S.marks);
  renderTree($('#search').value);
  const t=ALL.find(x=>x.id===id);
  toast((i<0?'В закладки: ':'Убрано из закладок: ')+(t?t.title:id));
}
function renderTree(q=''){
  const box=$('#tree'); box.innerHTML=''; q=q.trim().toLowerCase();
  // состояние тем из «Моего пути»: метка освоения у каждой темы с задачами
  let stateOf=null; try{ if(typeof hasPath==='function'&&hasPath()) stateOf=pathState(); }catch(_){}
  let total=0;
  for(const sec of SECTIONS){
    const kids=sec.topics.filter(t=>{
      if(S.markMode&&!S.marks.includes(t.id)) return false;
      if(!q) return true;
      const hay=(t.title+' '+t.theory
        +' '+t.formulas.map(f=>f.tex+f.note).join(' ')
        +' '+(t.mistakes||[]).map(m=>m.wrong+m.right+(m.why||'')).join(' ')
        +' '+(t.quiz||[]).map(x=>x.q+x.a).join(' ')
        +' '+(t.problems||[]).map(x=>x.statement+(x.hint||'')).join(' ')).toLowerCase();
      return hay.includes(q)||sec.title.toLowerCase().includes(q);
    });
    if(!kids.length) continue;
    total+=kids.length;
    const el=document.createElement('div');
    el.className='sec'+((S.open.includes(sec.id)||q||S.markMode)?' open':'')+(sec.hard?' hard':'');
    const hd=document.createElement('button'); hd.className='hd';
    // значок и цвет раздела; без home.js — прежняя точка
    const signOf=typeof sectionIcon==='function'
      ? (el.classList.add('sx'), el.setAttribute('style',sectionCss(sec)), sectionIcon(sec,'sec-ic'))
      : '<span class="dot"></span>';
    hd.innerHTML=`<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>
      ${signOf}<span>${sec.title}</span>${
        sec.hard?'<span class="hardtag" title="Раздел повышенной сложности, не обязателен к изучению">сложный</span>':''
      }<span class="n">${kids.length}</span>`;
    hd.onclick=()=>{ el.classList.toggle('open');
      const i=S.open.indexOf(sec.id); i<0?S.open.push(sec.id):S.open.splice(i,1); LS.set('open',S.open); };
    const kbox=document.createElement('div'); kbox.className='kids';
    for(const t of kids){
      const ready=!!(t.theory||t.formulas.length);
      const b=document.createElement('button');
      b.className='topic-item'+(S.topic&&S.topic.id===t.id?' active':'')+(ready?'':' wip')
        +(sec.hard?' hard':'')+(t.kind==='recap'?' recap':'');
      const st=document.createElement('span');
      st.className='star'+(S.marks.includes(t.id)?' on':''); st.textContent='★';
      st.onclick=e=>{ e.stopPropagation(); toggleMark(t.id); };
      const ch=document.createElement('span'); ch.className='ch';
      ch.textContent=t.kind==='recap'?'✓':(t.ch?t.ch+'.':'§');
      const tx=document.createElement('span'); tx.textContent=t.title; tx.style.flex='1';
      b.append(st,ch,tx);
      if(stateOf){ const m2=topicMark(t,stateOf); if(m2) b.append(m2); }
      b.onclick=()=>{ openTopic(t.id); autoCloseRail(); };
      kbox.append(b);
    }
    el.append(hd,kbox); box.append(el);
  }
  if(!total) box.innerHTML=`<div class="empty">${S.markMode?'Закладок нет. Нажмите ★ у темы.':'Ничего не нашлось.'}</div>`;
}

/* ============================= ОТКРЫТИЕ ТЕМЫ ============================ */
function openTopic(id){
  const t=ALL.find(x=>x.id===id); if(!t) return;
  if(typeof endLesson==='function'&&LESSON.on&&LESSON.topic_!==id) endLesson();
  S.topic=t; S.tab='notes';
  LS.set('lastTopic',t.id);
  // список недавних тем — для быстрого возврата через палитру
  S.recent=[t.id].concat((S.recent||[]).filter(x=>x!==t.id)).slice(0,12);
  LS.set('recent',S.recent);
  $('#t-title').textContent=t.title;
  $('#t-sub').textContent = t.kind==='recap' ? `${t.section} · итог раздела`
    : t.ch ? `${t.section} · тема ${t.ch}` : t.id==='intro' ? `${t.section} · руководство` : `${t.section} · вводная тема`;
  $('#crumb').textContent=t.section;
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab==='notes'));
  /* Вкладки нужны, только когда есть между чем переключаться. У введения и
     итогов разделов задач нет вовсе, и пара «Повторение | Задачи» там —
     просто шум над текстом. */
  const np=$('#nprob'), pb=document.querySelector('#tabs button[data-tab="problems"]');
  if(np) np.textContent=t.problems.length||'';
  if(pb) pb.classList.toggle('empty-tab',!t.problems.length);
  $('#tabs').classList.toggle('hidden', !t.problems.length);
  renderPane(); renderTree($('#search').value); paneTop();
  if(typeof topicStrip==='function') try{ topicStrip(t); }catch(_){}
  if(typeof levelSwitch==='function') try{ levelSwitch(t); }catch(_){}
  if(typeof topicHeader==='function') try{ topicHeader(t); closeHome(); showHeader(); updateReading(); }catch(e){ console.error(e); }
  /* В список идут и сцены из «Что попробовать»: так тема показывает
     все свои опыты, а не только те, к которым есть формула или задача. */
  const sims=[...new Set([...t.formulas,...t.problems,...(t.explore||[])].map(x=>x.sim).filter(id=>id&&SIMS[id]))];
  const sel=$('#simsel');
  sel.innerHTML=sims.map(id=>`<option value="${id}">${SIMS[id].title}</option>`).join('');
  // пустая строка, а не 'block': инлайновый display перебил бы правило
  // «[data-ui=mobile] #simsel{display:none}» и на телефоне остались бы
  // и <select>, и кнопка выбора — она бы ужалась вдвое
  sel.style.display=sims.length?'':'none';
  sel.onchange=e=>openSim(e.target.value);
  fillSimPick(sims);
  // симуляция темы открывается сама; на телефоне это поведение настраивается
  if(sims.length && !sims.includes(S.active)){
    if(isNarrow() && prefGet('mAutoOpen')===false){
      // готовим симуляцию (панели, параметры), но конспект не перекрываем
      S.active=sims[0]; rt(S.active); sel.value=sims[0];
      renderParams(); buildGraphs(); renderPresets();
      closeSimMobile();
    } else openSim(sims[0]);
  }
  else if(sims.length) sel.value=S.active;
  /* У введения и итогов разделов своих симуляций нет, а сцена оставалась
     от предыдущей темы: читаешь итог механики — сбоку крутится маятник из
     прошлой темы. Закрываем её и отдаём ширину тексту. */
  if(!sims.length){
    S.active=null;
    $('#simpane').classList.add('hidden');
    $('#splitter').classList.add('hidden');
    $('#content').classList.add('wide');
    $('#app').classList.remove('simfull');
    if(!$('#app').classList.contains('mid')){
      $('#sidebar').classList.remove('hidden');
      $('#btn-rail').setAttribute('aria-pressed','true');
    }
    renderParams(); buildGraphs(); renderPresets();
    try{ syncSheet(); }catch(_){}
    requestAnimationFrame(resize);
  }
  /* На телефоне тема открывается вместе со своей симуляцией, и лист при этом
     оставался в положении «край» на вкладке «Параметры»: нажал на тему в
     списке — приехал к ползункам. Открываем лист на конспекте: сверху сцена,
     снизу текст темы, то есть ровно то, за чем нажимали. */
  if(isNarrow() && document.documentElement.dataset.m6!=='1' && A() && !$('#simpane').classList.contains('hidden')){
    LS.set('sheetTab','notes');
    if(detent()!=='full') setDetent('full',true);
    try{ syncSheet(); }catch(_){}
    requestAnimationFrame(()=>{ resize(); syncBottomInset(); });
  }
  bus.emit('topic',id);
}
/* Прокрутка текста: на компьютере крутится сам .pane, на телефоне —
   весь .content вместе с заголовком и вкладками. Сбрасывать нужно тот,
   который сейчас прокручивается, поэтому не выбираем, а обнуляем оба. */
function paneTop(){
  const p=$('#pane'), c=$('#content');
  if(p) p.scrollTop=0;
  if(c) c.scrollTop=0;
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{
  S.tab=b.dataset.tab;
  if(typeof showHeader==='function') showHeader();
  document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));
  renderPane();
  // вкладки уехали вместе с текстом — после переключения возвращаем к началу,
  // иначе задачи открываются с середины списка
  if(isNarrow()) paneTop();
});

/* =============================================================================
   АНАТОМИЯ ТЕМЫ

   Пособие устроено как ПОВТОРЕНИЕ, а не как курс с нуля. Разница
   принципиальная и определяет весь порядок блоков.

   Курс с нуля обязан вести за руку: длинный текст, подводки, аналогии, всё
   объясняется в одном темпе. Читать это подряд утомительно, а вернуться к
   нужному месту невозможно — оно растворено в абзацах.

   Повторение устроено наоборот. Предполагается, что тему уже проходили и
   нужно освежить: что здесь главное, где ловушка, какой формулой считать.
   Поэтому сверху — короткое и плотное, а подробный разбор спрятан под
   раскрывающийся заголовок: он нужен, когда «освежить» не сработало.

   И главное: ПЕРВИЧНА СИМУЛЯЦИЯ. Читать про то, что период маятника не
   зависит от амплитуды, бесполезно — это надо увидеть. Поэтому сразу после
   заголовка стоит блок «Покрутите сами»: три-четыре конкретных действия с
   моделью и то, что при этом должно произойти. Текст идёт следом и работает
   подписью к увиденному.

   Порядок блоков:

     1. Зачем              why          одна фраза: о чём тема
     2. Покрутите сами     explore      что сделать в модели и что увидеть
     3. Главное            key          5–7 строк, которые и есть повторение
     4. Что нужно знать    needs        темы-предпосылки + быстрая проверка
     5. Подробный разбор   theory       свёрнут; для тех, кому мало главного
     6. Вывод формул       derivations  по шагам, каждый с обоснованием
     7. Формулы            formulas     (+ kind: закон / определение / следствие)
     8. Разобранный пример examples     решение целиком, с названным методом
     9. Типичные ошибки    mistakes
    10. Проверьте себя     checks       и сквозные связи links
        Задачи             problems     отдельной вкладкой
   ============================================================================= */

/* Что за формула перед нами. Различие не педантизм: определение выводить
   бессмысленно (его вводят соглашением), закон выводится из более общего,
   следствие — из соседних формул этой же темы. */
const FKIND={law:'закон',definition:'определение',consequence:'следствие'};

/* ---------- 2. Покрутите сами ----------
   Модель первична. Здесь не пересказ того, что будет ниже, а список действий:
   что подвигать и что при этом произойдёт. Ученик, который сам увидел, что
   период не изменился, уже не забудет этого — в отличие от того, кто прочёл
   ту же фразу. Кнопка открывает нужную модель прямо отсюда. */
function exploreHTML(t){
  if(!t.explore||!t.explore.length) return '';
  const sim=t.explore.find(e=>e.sim&&SIMS[e.sim]);
  return `<div class="explore">
    <div class="ex-h">Покрутите сами</div>
    <ol class="ex-list">${t.explore.map(e=>`<li>
        <span class="exl-do">${e.do}</span>
        <span class="exl-see">${e.see}</span></li>`).join('')}</ol>
    ${sim?`<button class="btn primary ex-open" data-sim="${sim.sim}">Открыть модель</button>`:''}
  </div>`;
}

/* ---------- 3. Главное ----------
   То, ради чего страницу открывают во второй раз. Пять-семь строк без воды:
   определение, формула с условием применимости, ловушка. Если после них
   вспомнилось — дальше можно не читать. */
function keyHTML(t){
  if(!t.key||!t.key.length) return '';
  return `<div class="keybox">
    <div class="key-h">Главное</div>
    <ul class="key-list">${t.key.map(k=>`<li>${k}</li>`).join('')}</ul>
  </div>`;
}

/* ---------- 1. Зачем ---------- */
function whyHTML(t){
  if(!t.why) return '';
  return `<div class="why"><div class="why-h">Зачем эта тема</div><div>${t.why}</div></div>`;
}

/* ---------- 2. Что нужно знать ----------
   Чипы с темами-предпосылками и три вопроса из их «Проверь себя».
   Проверка НЕ запирает тему: она подсказывает, что стоит освежить. Жёсткий
   замок в школьном пособии — способ потерять ученика на первой же теме. */
function needsHTML(t){
  const ns=(t.needs||[]).map(id=>ALL.find(x=>x.id===id)).filter(Boolean);
  if(!ns.length) return '';
  const chips=ns.map(d=>`<button class="need" data-to="${d.id}">
      <span class="need-t">${d.ch?d.ch+'. ':''}${d.title}</span>
      <span class="need-s">${d.section}</span></button>`).join('');
  const questions=[].concat(...ns.map(d=>(d.checks||[]).map(q=>(Object.assign({}, q, {from:d.title}))))).slice(0,3);
  return `<div class="needs">
    <div class="needs-h">Чтобы читать дальше, нужно понимать</div>
    <div class="need-row">${chips}</div>
    ${questions.length?`<button class="btn needs-go">Проверить за минуту</button>
      <div class="needs-q">${questions.map((q,i)=>`<div class="qa" data-i="${i}">
        <div class="qa-q"><span class="qa-n">${i+1}</span><span>${q.q}</span></div>
        <button class="btn qa-btn">Показать ответ</button>
        <div class="qa-a">${q.a}<div class="qa-from">${q.from}</div></div>
      </div>`).join('')}
      <div class="needs-tail">Не ответили — откройте тему выше и вернитесь. Ответили — читайте дальше.</div>
      </div>`:''}
  </div>`;
}

/* ---------- 4. Вывод формул ----------
   Шаги раскрываются по одному. Смысл именно в этом: увидев цель и первый
   шаг, есть шанс продолжить самому, а готовый вывод целиком читается глазами
   и не оставляет следа. Кнопка «показать целиком» для тех, кто вернулся
   повторить. */
function derivHTML(t){
  if(!t.derivations||!t.derivations.length) return '';
  return `<h2 class="sect">Откуда берутся формулы</h2>
    ${t.derivations.map((d,i)=>`<div class="deriv" data-d="${i}">
      <div class="dv-goal">
        <span class="dv-tag">вывести</span>
        <span class="dv-tex">$$${d.goal}$$</span>
      </div>
      ${d.from&&d.from.length?`<div class="dv-from">исходим из:
        ${d.from.map(f=>`<span class="dv-f">$${f}$</span>`).join('')}</div>`:''}
      <div class="dv-steps">
        ${d.steps.map((s,k)=>`<div class="dv-step" data-k="${k}">
          <span class="dv-n">${k+1}</span>
          <span class="dv-body"><span class="dv-eq">$$${s.tex}$$</span>
          <span class="dv-why">${s.why}</span>${techniqueChips(s,t,i,k)}</span>
        </div>`).join('')}
      </div>
      <div class="dv-ctl">
        <button class="btn primary dv-next">Первый шаг</button>
        <button class="btn dv-all">Показать целиком</button>
        ${d.sim&&SIMS[d.sim]?`<button class="btn dv-sim" data-sim="${d.sim}">Проверить в симуляции</button>`:''}
      </div>
    </div>`).join('')}`;
}

/* ---------- 6. Разобранный пример ----------
   Отличается от задачи тем, что решение показано целиком и у него названо
   ИМЯ метода. Ученик, который видел «энергетический подход» три раза подряд,
   начинает узнавать его в новой задаче — а без имени приём не переносится. */
function examplesHTML(t){
  if(!t.examples||!t.examples.length) return '';
  return `<h2 class="sect">Разобранный пример</h2>
    ${t.examples.map((e,i)=>`<div class="example" data-e="${i}">
      <div class="ex-task">${e.task}</div>
      ${e.method?`<div class="ex-method"><span>метод</span>${e.method}</div>`:''}
      <button class="btn primary ex-go">Показать решение</button>
      <div class="ex-body">
        ${e.steps.map((s,k)=>`<div class="ex-step"><span class="ex-n">${k+1}</span>
          <span>${s.text}${s.tex?`<div class="ex-eq">$$${s.tex}$$</div>`:''}</span></div>`).join('')}
        <div class="ex-ans"><span>ответ</span>${e.answer}</div>
        ${e.check?`<div class="ex-check">Проверка: ${e.check}</div>`:''}
      </div>
    </div>`).join('')}`;
}

/* ---------- 9. Проверь себя ----------
   Вопросы без вычислений: если ответ формулируется своими словами, тема
   усвоена. Те же карточки потом всплывают в повторении. */
function checksHTML(t){
  if(!t.checks||!t.checks.length) return '';
  return `<h2 class="sect">Проверьте себя</h2>
    <p class="qa-lead">Без вычислений. Ответьте своими словами, потом сверьтесь.</p>
    ${t.checks.map((q,i)=>`<div class="qa" data-i="${i}">
      <div class="qa-q"><span class="qa-n">${i+1}</span><span>${q.q}</span></div>
      <button class="btn qa-btn">Показать ответ</button>
      <div class="qa-a">${q.a}</div>
    </div>`).join('')}`;
}

/* Общая проводка новых блоков: раскрытие ответов, шагов вывода и решений. */
function wireLesson(pane){
  pane.querySelectorAll('.qa').forEach(el=>{
    const b=el.querySelector('.qa-btn'); if(!b) return;
    b.onclick=()=>{ const on=el.classList.toggle('open'); b.textContent=on?'Скрыть ответ':'Показать ответ'; };
  });
  pane.querySelectorAll('.need').forEach(b=>b.onclick=()=>{ openTopic(b.dataset.to); autoCloseRail(); });
  pane.querySelectorAll('.ex-open').forEach(b=>b.onclick=()=>{
    openSim(b.dataset.sim); if(isNarrow()) openSimMobile();
  });
  const ng=pane.querySelector('.needs-go');
  if(ng) ng.onclick=()=>{ pane.querySelector('.needs').classList.add('open'); ng.remove(); };
  pane.querySelectorAll('.deriv').forEach(el=>{
    const stepList=[...el.querySelectorAll('.dv-step')];
    const next=el.querySelector('.dv-next'), all=el.querySelector('.dv-all');
    let openState=0;
    const update=()=>{
      stepList.forEach((s,i)=>s.classList.toggle('on',i<openState));
      next.textContent = openState===0?'Первый шаг'
        : openState>=stepList.length?'Вывод закончен' : `Следующий шаг (${openState}/${stepList.length})`;
      next.disabled = openState>=stepList.length;
    };
    next.onclick=()=>{ openState=Math.min(stepList.length,openState+1); update(); };
    all.onclick=()=>{ openState=stepList.length; update(); };
    // переход из карточки приёма: открыть вывод до нужного шага, не сворачивая
    el._openUntil=n=>{ openState=Math.max(openState,Math.min(stepList.length,n)); update(); };
    const sm=el.querySelector('.dv-sim');
    if(sm) sm.onclick=()=>{ openSim(sm.dataset.sim); if(isNarrow()) openSimMobile(); };
    update();
  });
  pane.querySelectorAll('.op-chip').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    // повторное нажатие на ту же метку закрывает карточку
    if(b.classList.contains('on')){ closeTechnique(); return; }
    const t=ALL.find(x=>x.id===b.dataset.t);
    openTechnique(b.dataset.op, t?{t,i:+b.dataset.d,k:+b.dataset.k}:null, b);
  });
  pane.querySelectorAll('.example').forEach(el=>{
    const b=el.querySelector('.ex-go');
    b.onclick=()=>{ const on=el.classList.toggle('open'); b.textContent=on?'Скрыть решение':'Показать решение'; };
  });
}

/* ---------- Приёмы выводов ----------
   Под каждым шагом вывода — метки: какой математикой он сделан (js/ops.js).
   Метка открывает карточку: что за приём, когда он законен, где ломается —
   и какие ещё выводы курса сделаны им же. Отдельной главы «Математика» нет
   намеренно: однажды она была, и в неё не заходили. Приём встречают в
   работе, там, где он понадобился, и видят его тридцать раз, а не один.
   Метка «физика» отмечает шаги, где в вывод входит закон, определение или
   допущение, — так видно, где физика, а где преобразования. */
/* Функция, а не стрелка в const: её зовёт отрисовка конспекта, выше по
   файлу, и объявление функции не зависит от того, где оно стоит. Если
   ops.js не загрузился, конспект рисуется как раньше — без меток. */
function hasTechniques(){ return typeof TECHNIQUES!=='undefined'; }
function techniqueChips(s,t,i,k){
  if(!hasTechniques()||!s.op||!s.op.length) return '';
  return `<span class="dv-ops">${s.op.filter(o=>TECHNIQUES[o]).map(o=>
    `<button class="op-chip${o==='физика'?' fiz':''}" data-op="${o}" data-t="${t.id}"
      data-d="${i}" data-k="${k}" title="${TECHNIQUES[o].name_}">${TECHNIQUES[o].brief}</button>`).join('')}</span>`;
}
/* Где каким приёмом пользуются. Считается один раз: содержание курса за
   время работы не меняется. */
let _techniqueSites=null;
function techniqueSites(){
  if(_techniqueSites) return _techniqueSites;
  const m={};
  for(const t of ALL) (t.derivations||[]).forEach((d,i)=>d.steps.forEach((s,k)=>{
    for(const o of s.op||[]) (m[o]=m[o]||[]).push({t,i,k});
  }));
  return _techniqueSites=m;
}
const inDerivations=n=>`в ${n} ${n%10===1&&n%100!==11?'выводе':'выводах'}`;
/* где — шаг, из которого открыли карточку: {t,i,k}. Без него (из справочника
   или палитры) карточка показывает все выводы курса с этим приёмом. */
function techniqueHTML(id,where){
  const p=TECHNIQUES[id]; if(!p) return '';
  const gr=(TECHNIQUE_GROUPS.find(g=>g.id===p.groupOf)||{}).name||'';
  const [l1,l2,l3]=p.captions||['Что это','Когда законно','Где ломается'];
  let bottomPart='';
  if(id==='физика'){
    if(where){
      const d=where.t.derivations[where.i];
      const n=d.steps.map((s,k)=>(s.op||[]).includes('физика')?k+1:0).filter(Boolean);
      bottomPart=`<div class="opc-sec"><div class="opc-l">В этом выводе</div><div>Физика входит
        в шаг${n.length>1?'и':''} ${n.join(', ')} из ${d.steps.length}.
        ${n.length<d.steps.length?'Остальное — математика.':'Здесь нет ни одного чисто математического шага.'}</div></div>`;
    }
  } else {
    // выводы, а не шаги: в одном выводе приём бывает и дважды
    const derivations2=[];
    for(const x of techniqueSites()[id]||[]){
      const was=derivations2[derivations2.length-1];
      if(was&&was.t===x.t&&was.i===x.i) was.stepList.push(x.k);
      else derivations2.push({t:x.t,i:x.i,stepList:[x.k]});
    }
    const listOf=where? derivations2.filter(v=>!(v.t===where.t&&v.i===where.i)) : derivations2;
    bottomPart=`<div class="opc-sec opc-used"><div class="opc-l">${where?'Тем же приёмом — ещё ':'В курсе — '}${inDerivations(listOf.length)}</div>
      ${listOf.map(v=>`<button class="opc-go" data-t="${v.t.id}" data-d="${v.i}" data-k="${v.stepList[0]}">
        <span class="opc-gt">${v.t.title} · шаг ${v.stepList.map(k=>k+1).join(', ')}</span>
        <span class="opc-gf">$${v.t.derivations[v.i].goal}$</span></button>`).join('')
        ||'<div class="opc-none">Больше нигде в курсе — только здесь.</div>'}</div>`;
  }
  return `<div class="opc-h"><span class="opc-grp">${gr}</span>
      <button class="opc-x" aria-label="Закрыть">×</button></div>
    <div class="opc-t">${p.name_}</div>
    <div class="opc-body">
      <div class="opc-sec"><div class="opc-l">${l1}</div><div>${p.whatIs}</div></div>
      <div class="opc-sec"><div class="opc-l">${l2}</div><div>${p.legit}</div></div>
      <div class="opc-sec"><div class="opc-l">${l3}</div><div>${p.breaks}</div></div>
      ${bottomPart}
    </div>`;
}
let techniqueAnchor=null;
function openTechnique(id,where,anchor){
  if(!hasTechniques()||!TECHNIQUES[id]) return;
  let c=document.getElementById('opcard');
  if(!c){
    c=document.createElement('div'); c.id='opcard'; c.className='opcard hidden';
    c.setAttribute('role','dialog'); document.body.appendChild(c);
  }
  c.innerHTML=techniqueHTML(id,where);
  c.dataset.op=id;
  c.classList.remove('hidden');
  c.querySelector('.opc-body').scrollTop=0;
  typeset(c);
  document.querySelectorAll('.op-chip.on,.op-row.on').forEach(x=>x.classList.remove('on'));
  techniqueAnchor=anchor||null;
  if(anchor) anchor.classList.add('on');
  // метка вне экрана (открыли программно) — карточка просто посередине
  if(anchor){ const r=anchor.getBoundingClientRect(); if(r.bottom<0||r.top>innerHeight) techniqueAnchor=null; }
  placeTechnique();
  // KaTeX меняет высоту уже после вставки — уточняем место следующим кадром
  requestAnimationFrame(placeTechnique);
  c.querySelector('.opc-x').onclick=closeTechnique;
  c.querySelectorAll('.opc-go').forEach(b=>b.onclick=()=>{
    closeTechnique(); toDerivationStep(b.dataset.t,+b.dataset.d,+b.dataset.k);
  });
}
function techniqueOpen(){ const c=document.getElementById('opcard'); return !!c&&!c.classList.contains('hidden'); }
function closeTechnique(){
  const c=document.getElementById('opcard'); if(c) c.classList.add('hidden');
  document.querySelectorAll('.op-chip.on,.op-row.on').forEach(x=>x.classList.remove('on'));
  techniqueAnchor=null;
}
/* На компьютере карточка встаёт у метки — под ней или над ней, где хватает
   места; без метки — посередине. На телефоне это нижний лист во всю ширину:
   рядом с меткой в узкой колонке ей не поместиться. */
function placeTechnique(){
  const c=document.getElementById('opcard'); if(!c||c.classList.contains('hidden')) return;
  const narrowly=isNarrow(), ya=techniqueAnchor&&techniqueAnchor.isConnected?techniqueAnchor:null;
  c.classList.toggle('sheet',narrowly);
  c.classList.toggle('center',!narrowly&&!ya);
  c.style.left=c.style.top=c.style.maxHeight='';
  if(narrowly||!ya) return;
  const r=ya.getBoundingClientRect(), w=c.offsetWidth, h=c.offsetHeight;
  if(r.bottom<0||r.top>innerHeight){ closeTechnique(); return; }   // метка уехала из виду
  /* Карточка не должна закрывать саму метку: иначе не видно, к какому шагу
     она относится, и повторным нажатием её не закрыть. Под меткой, над
     ней, а если высоты не хватает ни там, ни там — в большем из двух мест,
     ужавшись; совсем тесно — сбоку. */
  const bottomPart=innerHeight-r.bottom-14, topOf=r.top-14;
  let x=Math.min(Math.max(8,r.left),innerWidth-w-8), y;
  if(h<=bottomPart) y=r.bottom+6;
  else if(h<=topOf) y=r.top-6-h;
  else if(Math.max(bottomPart,topOf)>=260){
    const m=Math.max(bottomPart,topOf); c.style.maxHeight=m+'px';
    y= m===bottomPart ? r.bottom+6 : r.top-6-c.offsetHeight;
  } else {
    x= r.right+8+w<=innerWidth-8 ? r.right+8 : Math.max(8,r.left-8-w);
    y=Math.min(Math.max(8,r.top-40),innerHeight-h-8);
  }
  c.style.left=x+'px'; c.style.top=y+'px';
}
/* Переход к шагу другого вывода: открыть тему, раскрыть вывод до этого
   шага и подсветить его. Настройки и палитра закрываются — иначе переход
   случился бы за ними. */
function toDerivationStep(tid,d,k){
  const pr=document.getElementById('prefs');
  if(pr&&!pr.classList.contains('hidden')) closePrefs();
  if(!S.topic||S.topic.id!==tid||S.tab!=='notes'){ openTopic(tid); autoCloseRail(); }
  requestAnimationFrame(()=>{
    const el=document.querySelector(`#pane .deriv[data-d="${d}"]`); if(!el) return;
    if(el._openUntil) el._openUntil(k+1);
    const step_=el.querySelector(`.dv-step[data-k="${k}"]`)||el;
    step_.scrollIntoView({block:'center',behavior:'smooth'});
    step_.classList.remove('flash'); void step_.offsetWidth; step_.classList.add('flash');
  });
}
/* Закрытие: Esc, касание мимо карточки. Слушаем в фазе захвата, чтобы Esc
   сначала закрыл карточку, а не настройки или сцену под ней. */
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&techniqueOpen()){ e.preventDefault(); e.stopPropagation(); closeTechnique(); }
},true);
document.addEventListener('pointerdown',e=>{
  if(!techniqueOpen()) return;
  const c=document.getElementById('opcard');
  if(c.contains(e.target)||e.target.closest('.op-chip,.op-row')) return;
  closeTechnique();
},true);
document.addEventListener('scroll',e=>{
  const c=document.getElementById('opcard');
  if(techniqueOpen()&&!(e.target instanceof Node&&c.contains(e.target))) placeTechnique();
},true);
addEventListener('resize',placeTechnique);
/* Весь список приёмов — вкладка справочника в настройках. */
function techniqueListHTML(){
  if(!hasTechniques()) return '';
  const where=techniqueSites();
  return `<div class="ref-lead">Математика, которой сделаны выводы курса. Метка под шагом вывода
      открывает ту же статью; число справа — сколько шагов сделано этим приёмом.</div>`+
    TECHNIQUE_GROUPS.map(g=>{
      const ids=Object.keys(TECHNIQUES).filter(id=>TECHNIQUES[id].groupOf===g.id);
      return `<div class="ref-grp">${g.name}</div><div class="op-list">${ids.map(id=>
        `<button class="op-row" data-op="${id}"><span>${TECHNIQUES[id].name_}</span>
          <span class="op-n">${(where[id]||[]).length}</span></button>`).join('')}</div>`;
    }).join('');
}

/* ---------- Типичные ошибки ----------
   Конспект показывает только правильный путь, и ученик не узнаёт своей ошибки
   в лицо. Здесь ошибка названа вслух: сначала соблазнительная неверная мысль,
   потом верная, потом объяснение, откуда берётся соблазн. */
function mistakesHTML(t){
  if(!t.mistakes||!t.mistakes.length) return '';
  return `<h2 class="sect">Типичные ошибки</h2>
    ${t.mistakes.map(m=>`<div class="pitfall">
      <div class="pf-row bad"><span class="pf-tag">так думают</span><span>${m.wrong}</span></div>
      <div class="pf-row good"><span class="pf-tag">на самом деле</span><span>${m.right}</span></div>
      ${m.why?`<div class="pf-why">${m.why}</div>`:''}
    </div>`).join('')}`;
}
/* ---------- Сквозные связи ----------
   Одна и та же идея (сохранение энергии, поток, потенциал, резонанс) живёт
   в разных разделах. Ссылки внизу темы соединяют их в одну сеть. */
function linksHTML(t){
  if(!t.links||!t.links.length) return '';
  const items=t.links.map(l=>{
    const d=ALL.find(x=>x.id===l.to); if(!d) return '';
    return `<button class="xlink" data-to="${l.to}">
      <span class="xl-h">${d.ch?d.ch+'. ':''}${d.title}<span class="xl-sec">${d.section}</span></span>
      <span class="xl-t">${l.text}</span></button>`;
  }).filter(Boolean).join('');
  return items?`<h2 class="sect">Та же идея в других главах</h2><div class="xlinks">${items}</div>`:'';
}
function wireLinks(pane){
  pane.querySelectorAll('.xlink').forEach(b=>b.onclick=()=>{ openTopic(b.dataset.to); autoCloseRail(); });
}
/* ---------- Отчего ответ не сошёлся ----------
   Голое «не сходится» ничему не учит: ученик не знает, ошибся он в физике или
   в арифметике, и просто гадает дальше. А самая частая ошибка курса вовсе не
   физическая: посчитали в миллиметрах вместо метров, в граммах вместо
   килограммов, забыли перевести часы в секунды. Это видно по самому числу —
   отношение к верному ответу оказывается круглой степенью десяти.

   Разбираем три случая, каждый со своей подсказкой:
     • ответ отличается ровно в 10ⁿ раз — почти наверняка единицы;
     • отличается знаком — перепутано направление оси или знак работы;
     • отличается вдвое, вчетверо или в π раз — характерные промахи в формуле
       (забытая половина в кинетической энергии, радиус вместо диаметра).

   Всё остальное оставляем без комментария: гадать за ученика вредно. */
function parse_(given,correct){
  if(!isFinite(given)||!isFinite(correct)||Math.abs(correct)<1e-12) return '';
  if(Math.abs(given)<1e-12) return '';
  if(given*correct<0) return ' · знак другой: проверьте направление оси';
  const k=Math.abs(given)/Math.abs(correct);
  const power=Math.round(Math.log10(k));
  if(power!==0 && Math.abs(k/Math.pow(10,power)-1)<0.02)
    return ` · ответ в ${Math.pow(10,Math.abs(power))} раз ${power>0?'больше':'меньше'} — похоже на единицы`;
  for(const [mn,text_] of [[2,'вдвое'],[0.5,'вдвое'],[4,'вчетверо'],[0.25,'вчетверо'],
                           [Math.PI,'в π раз'],[1/Math.PI,'в π раз'],
                           [2*Math.PI,'в 2π раз'],[1/(2*Math.PI),'в 2π раз']])
    if(Math.abs(k/mn-1)<0.02)
      return ` · отличается ${text_} — проверьте формулу`;
  return '';
}


/* =============================================================================
   СПРАВОЧНИК: обозначения, константы, единицы

   В курсе 252 формулы и в них около сотни обозначений. Ученик, забывший, что
   такое $\gamma$ или $\langle r\rangle$, до сих пор не мог посмотреть это
   нигде: приходилось листать главы наугад. Три таблицы закрывают вопрос.

   Значения констант выписаны здесь один раз и совпадают с теми, что заложены
   в симуляции; расхождение поймал бы набор сверок с аналитикой. Число g взято
   таким, каким им пользуются задачи курса, — 9,8, а не 9,81: иначе ответы
   разъезжались бы с условиями.
   ============================================================================= */
const SYMBOLS=[
  ['Механика',[
    ['$x,\ y$','координата','м'],['$\\Delta x$','перемещение (проекция)','м'],['$S$','путь','м'],
    ['$t$','время','с'],['$v$','скорость','м/с'],['$\\bar v$','средняя скорость','м/с'],
    ['$a$','ускорение','м/с²'],['$g$','ускорение свободного падения','м/с²'],
    ['$m$','масса','кг'],['$F$','сила','Н'],['$N$','сила нормальной реакции','Н'],
    ['$\\mu$','коэффициент трения','—'],['$p$','импульс','кг·м/с'],
    ['$A$','работа','Дж'],['$K$','кинетическая энергия','Дж'],['$U$','потенциальная энергия','Дж'],
    ['$P$','мощность','Вт'],['$M$','момент силы','Н·м'],['$I$','момент инерции','кг·м²'],
    ['$\\omega$','угловая (циклическая) частота','рад/с'],['$T$','период','с'],['$\\nu$','частота','Гц'],
    ['$k$','жёсткость пружины','Н/м'],['$G$','гравитационная постоянная','Н·м²/кг²']
  ]],
  ['Теплота',[
    ['$T$','температура','К'],['$p$','давление','Па'],['$V$','объём','м³'],
    ['$n$','концентрация','1/м³'],['$\\nu$','количество вещества','моль'],
    ['$Q$','теплота','Дж'],['$\\Delta U$','изменение внутренней энергии','Дж'],
    ['$S$','энтропия','Дж/К'],['$\\eta$','КПД','—'],
    ['$c$','удельная теплоёмкость','Дж/(кг·К)'],['$\\lambda$','удельная теплота плавления','Дж/кг'],
    ['$R$','универсальная газовая постоянная','Дж/(моль·К)'],['$k_{\\text{Б}}$','постоянная Больцмана','Дж/К']
  ]],
  ['Электричество и магнетизм',[
    ['$q,\ Q$','заряд','Кл'],['$E$','напряжённость поля','В/м'],['$\\varphi$','потенциал','В'],
    ['$U$','напряжение','В'],['$C$','ёмкость','Ф'],['$I$','сила тока','А'],
    ['$R$','сопротивление','Ом'],['$\\rho$','удельное сопротивление','Ом·м'],
    ['$\\varepsilon$','ЭДС источника; диэлектрическая проницаемость','В; —'],
    ['$r$','внутреннее сопротивление','Ом'],['$B$','индукция магнитного поля','Тл'],
    ['$\\Phi$','магнитный поток','Вб'],['$L$','индуктивность','Гн'],
    ['$\\varepsilon_0$','электрическая постоянная','Ф/м'],['$\\mu_0$','магнитная постоянная','Гн/м']
  ]],
  ['Волны, оптика, кванты',[
    ['$\\lambda$','длина волны','м'],['$c$','скорость света в вакууме','м/с'],
    ['$n$','показатель преломления','—'],['$f$','фокусное расстояние','м'],
    ['$\\Gamma$','увеличение','—'],['$d$','период решётки; расстояние до предмета','м'],
    ['$h$','постоянная Планка','Дж·с'],['$\\hbar$','приведённая постоянная Планка','Дж·с'],
    ['$A$','работа выхода','Дж (эВ)'],['$\\psi$','волновая функция','—'],
    ['$Z$','зарядовое число','—'],['$A$','массовое число','—'],
    ['$T_{1/2}$','период полураспада','с'],['$a_0$','боровский радиус','м']
  ]]
];
const CONSTANTS=[
  ['$g$','ускорение свободного падения','9,8 м/с²','в задачах курса берётся именно 9,8'],
  ['$G$','гравитационная постоянная','6,674·10⁻¹¹ Н·м²/кг²',''],
  ['$c$','скорость света в вакууме','2,998·10⁸ м/с','ровно 299 792 458 по определению метра'],
  ['$h$','постоянная Планка','6,626·10⁻³⁴ Дж·с','с 2019 года — точное значение'],
  ['$\\hbar$','приведённая постоянная Планка','1,055·10⁻³⁴ Дж·с','$h/2\\pi$'],
  ['$e$','элементарный заряд','1,602·10⁻¹⁹ Кл','точное значение'],
  ['$m_e$','масса электрона','9,109·10⁻³¹ кг','энергия покоя 511 кэВ'],
  ['$m_p$','масса протона','1,673·10⁻²⁷ кг',''],
  ['$u$','атомная единица массы','1,661·10⁻²⁷ кг','1/12 массы атома углерода-12'],
  ['$k_{\\text{Б}}$','постоянная Больцмана','1,381·10⁻²³ Дж/К','точное значение'],
  ['$N_A$','постоянная Авогадро','6,022·10²³ 1/моль','точное значение'],
  ['$R$','газовая постоянная','8,314 Дж/(моль·К)','$R=k_{\\text{Б}}N_A$'],
  ['$\\varepsilon_0$','электрическая постоянная','8,854·10⁻¹² Ф/м',''],
  ['$\\mu_0$','магнитная постоянная','1,257·10⁻⁶ Гн/м','$c^2=1/\\varepsilon_0\\mu_0$'],
  ['$k$','постоянная Кулона','8,988·10⁹ Н·м²/Кл²','$k=1/4\\pi\\varepsilon_0$'],
  ['$a_0$','боровский радиус','5,292·10⁻¹¹ м',''],
  ['$R_\\infty$','постоянная Ридберга','1,097·10⁷ 1/м','']
];
const UNITS=[
  ['Приставки',[['Т','тера','10¹²'],['Г','гига','10⁹'],['М','мега','10⁶'],['к','кило','10³'],
    ['с','санти','10⁻²'],['м','милли','10⁻³'],['мк','микро','10⁻⁶'],['н','нано','10⁻⁹'],
    ['п','пико','10⁻¹²'],['ф','фемто','10⁻¹⁵']]],
  ['Часто нужные переводы',[
    ['1 км/ч','','0,278 м/с'],['1 м/с','','3,6 км/ч'],
    ['1 эВ','','1,602·10⁻¹⁹ Дж'],['1 Å','','10⁻¹⁰ м'],
    ['1 л','','10⁻³ м³'],['1 атм','','101 325 Па'],
    ['1 мм рт. ст.','','133,3 Па'],['0 °C','','273,15 К']]]
];

/* Таблицы собираются из данных выше, а не размечены руками: добавить строку —
   значит дописать её в один массив. */
function refHTML(){
  const sym=SYMBOLS.map(([sectionOf,linesOf])=>`
    <div class="ref-grp">${sectionOf}</div>
    <table class="ref"><tbody>${linesOf.map(([z,whatIs,unitOf_2])=>
      `<tr><td class="ref-s">${z}</td><td>${whatIs}</td><td class="ref-u">${unitOf_2}</td></tr>`).join('')}</tbody></table>`).join('');
  const constant=`<table class="ref"><tbody>${CONSTANTS.map(([z,whatIs,value,note])=>
      `<tr><td class="ref-s">${z}</td><td>${whatIs}${note?`<span class="ref-n">${note}</span>`:''}</td>
       <td class="ref-v">${value}</td></tr>`).join('')}</tbody></table>`;
  const unitOf_=UNITS.map(([sectionOf,linesOf])=>`
    <div class="ref-grp">${sectionOf}</div>
    <table class="ref"><tbody>${linesOf.map(([a,b,v])=>
      `<tr><td class="ref-s">${a}</td><td>${b}</td><td class="ref-v">${v}</td></tr>`).join('')}</tbody></table>`).join('');
  return `<div class="pset-h">Справочник</div>
    <div class="ref-lead">Обозначения курса, значения постоянных и переводы единиц.
      Те же числа заложены в симуляции: расхождение поймали бы сверки с аналитикой.</div>
    <div class="ref-tabs">
      <button class="btn primary" data-ref="s">Обозначения</button>
      <button class="btn" data-ref="c">Константы</button>
      <button class="btn" data-ref="u">Единицы</button>
      ${hasTechniques()?'<button class="btn" data-ref="o">Приёмы выводов</button>':''}
    </div>
    <div class="ref-body" data-p="s">${sym}</div>
    <div class="ref-body hidden" data-p="c">${constant}</div>
    <div class="ref-body hidden" data-p="u">${unitOf_}</div>
    <div class="ref-body hidden" data-p="o">${techniqueListHTML()}</div>`;
}

/* ---------- Итог раздела ----------
   Псевдо-тема в конце каждого раздела: главное, сквозные идеи, лист формул
   и качественные вопросы на понимание (без чисел — только смысл). */
function renderRecap(t,pane){
  const sec=SECTIONS.find(s=>s.id===t.secId)||{topics:[]};
  const kids=sec.topics.filter(x=>x.kind!=='recap'&&x.formulas&&x.formulas.length);
  const sheet=kids.map(k=>`<div class="fsheet">
      <button class="fs-h" data-to="${k.id}">${k.ch?k.ch+'. ':''}${k.title} <span>→</span></button>
      ${k.formulas.map(f=>`<div class="fs-f">$$${f.tex}$$</div>`).join('')}
    </div>`).join('');
  pane.innerHTML=`<article>
    <div class="recap-lead">Раздел пройден. Ниже — то, что должно остаться в голове,
      когда подробности забудутся.</div>
    <h2 class="sect">Главное</h2>${t.theory}
    ${t.threads&&t.threads.length?`<h2 class="sect">Сквозные идеи</h2>
      ${t.threads.map(x=>`<div class="thread"><div class="th-h">${x.title}</div>
        <div class="th-b">${x.text}</div></div>`).join('')}`:''}
    ${t.quiz&&t.quiz.length?`<h2 class="sect">Проверьте себя</h2>
      <p class="qa-lead">Вопросы без вычислений: если можете ответить своими словами — раздел усвоен.</p>
      ${t.quiz.map((q,i)=>`<div class="qa" data-i="${i}">
        <div class="qa-q"><span class="qa-n">${i+1}</span><span>${q.q}</span></div>
        <button class="btn qa-btn">Показать ответ</button>
        <div class="qa-a">${q.a}</div>
      </div>`).join('')}`:''}
    ${sheet?`<h2 class="sect">Все формулы раздела</h2>${sheet}`:''}
    ${linksHTML(t)}
  </article>`;
  pane.querySelectorAll('.qa').forEach(el=>{
    const b=el.querySelector('.qa-btn');
    b.onclick=()=>{ const on=el.classList.toggle('open'); b.textContent=on?'Скрыть ответ':'Показать ответ'; };
  });
  pane.querySelectorAll('.fs-h').forEach(b=>b.onclick=()=>{ openTopic(b.dataset.to); autoCloseRail(); });
  wireLinks(pane);
}

function renderPane(){
  const t=S.topic, pane=$('#pane');
  if(S.tab==='notes'){
    if(t.kind==='recap'){ renderRecap(t,pane); typeset(pane); return; }
    if(!t.theory&&!t.formulas.length){
      pane.innerHTML=`<div class="empty">Материал этой главы ещё не добавлен.<br>
        Пришлите ключевые моменты — тема появится здесь целиком, со своей симуляцией.</div>`;
      return;
    }
    const hardNote = t.hard ? `<div class="hardnote"><span>▲</span><span>
      <b>Раздел повышенной сложности.</b> Эта тема не входит в обязательную программу и требует
      уверенного владения предыдущими разделами. Её можно спокойно пропустить и вернуться позже.
      <br><b>Осторожно с симуляциями.</b> Здесь они дают лишь наглядный образ и могут содержать
      серьёзные расхождения с действительностью: масштабы условны, многое упрощено, а часть явлений
      вообще не имеет корректного наглядного изображения. Опирайтесь на формулы и текст, а картинку
      воспринимайте как подсказку для интуиции, а не как портрет реальности.
      </span></div>` : '';
    /* Девять блоков темы в неизменном порядке. Пустые поля просто не дают
       разметки, поэтому старые темы без why/needs/derivations выглядят ровно
       как раньше — переход на новую анатомию идёт темами, а не рывком. */
    /* Подробный разбор свёрнут: это повторение, а не чтение с нуля. Тем, кому
       главного не хватило, разбор в одном нажатии; остальным он не мешает
       добраться до формул, ошибок и задач. */
    pane.innerHTML=`<article>${hardNote}
      ${whyHTML(t)}
      ${exploreHTML(t)}
      ${keyHTML(t)}
      ${needsHTML(t)}
      <details class="deep"${t.key&&t.key.length?'':' open'}>
        <summary><span class="deep-h">Подробный разбор</span>
          <span class="deep-s">полный текст темы</span></summary>
        <div class="deep-b">${t.theory}</div>
      </details>
      ${typeof uniHTML==='function'?uniHTML(t):''}
      ${derivHTML(t)}
      <h2 class="sect">Основные формулы</h2>
      ${t.formulas.map((f,i)=>`
        <div class="formula" data-f="${i}">
          ${f.kind?`<span class="f-kind ${f.kind}">${FKIND[f.kind]||f.kind}</span>`:''}
          ${hasCalc()&&formulaSolvable(f)?`<button class="f-solve" data-f="${i}" title="Решить относительно любой величины">решить</button>`:''}
          <div>$$${f.tex}$$</div>
          ${f.note?`<div class="note">${f.note}</div>`:''}
        </div>`).join('')}
      ${examplesHTML(t)}
      ${typeof factsHTML==='function'?factsHTML(t):mistakesHTML(t)}
      ${checksHTML(t)}
      ${linksHTML(t)}
    </article>`;
    wireLinks(pane); wireLesson(pane);
    if(typeof attachSelfCheck==='function') attachSelfCheck(pane,t);
    pane.querySelectorAll('.f-solve').forEach(b=>b.onclick=e=>{ e.stopPropagation(); solveCourseFormula(t,+b.dataset.f); });
  } else {
    if(!t.problems.length){ pane.innerHTML='<div class="empty">Задач по этой главе пока нет.</div>'; return; }
    const dots=n=>`<span class="dots">${'<i class="f"></i>'.repeat(n)}${'<i></i>'.repeat(5-n)}</span>`;
    /* Задачи сгруппированы по симуляциям: в главе их бывает до семи, и сплошной
       список из тридцати пяти условий читать невозможно. Порядок групп — как
       в формулах темы, внутри группы — по возрастанию сложности. */
    const order=[...new Set(t.problems.map(p=>p.sim||''))];
    const nSolved=t.problems.filter(p=>S.solved[problemId(t,p)]).length;
    pane.innerHTML=`
      <div class="pr-prog"><div class="pp-bar"><i style="width:${Math.round(100*nSolved/t.problems.length)}%"></i></div>
        <span class="pp-txt">решено ${nSolved} из ${t.problems.length}</span>
        ${nSolved?'<button class="pp-reset">сбросить</button>':''}</div>
      ${t.problems.some(p=>p.src)?`<div class="pr-filter" role="group" aria-label="Какие задачи показывать">
        <button data-f="all" class="${S.prFilter!=='src'?'on':''}">все задачи · ${t.problems.length}</button>
        <button data-f="src" class="${S.prFilter==='src'?'on':''}">по Иродову · ${t.problems.filter(p=>p.src).length}</button></div>`:''}
      ${order.map(sid=>{
        const grp=t.problems.map((p,i)=>({p,i})).filter(x=>(x.p.sim||'')===sid&&(S.prFilter!=='src'||x.p.src));
        if(!grp.length) return '';
        const done=grp.filter(x=>S.solved[problemId(t,x.p)]).length;
        const head=sid&&SIMS[sid]
          ? `<button class="pr-grp" data-sim="${sid}">${SIMS[sid].title}<span>решено ${done} из ${grp.length} · <b>Открыть модель</b></span></button>`
          : '<div class="pr-grp static">Без симуляции</div>';
        return head+grp.map(({p:pr,i},k)=>`
        <div class="problem${S.solved[problemId(t,pr)]?' done':''}" data-i="${i}">
          <div class="head">${dots(pr.level)}
            <span class="pr-n">задача ${k+1}</span>
            ${pr.level>=5?'<span class="pr-hard">олимпиадная</span>':''}
            ${pr.src?`<span class="pr-src" title="Условие пересказано по задачнику И. Е. Иродова «Задачи по общей физике»">${pr.src}</span>`:''}
            <span class="pr-done" title="решена">✓</span>
          </div>
          <div class="st">${pr.statement}</div>
          <div class="answer">
            <input type="text" autocomplete="off" spellcheck="false" placeholder="ответ${pr.unit?', '+pr.unit:''} — можно с единицами">
            <button class="btn primary check">Проверить</button>
            ${pr.setup&&pr.sim?'<button class="btn setup" title="Открыть модель с параметрами из условия">Собрать в модели</button>':''}
            ${pr.sim&&typeof boardTemplateFor==='function'&&boardTemplateFor(pr.sim)?'<button class="btn board-go" title="Нарисовать условие на доске и оживить">На доске</button>':''}
            ${pr.hint?'<button class="btn hint">Подсказка</button>':''}
            <button class="btn reveal">Показать ответ</button>
            <span class="verdict" role="status" aria-live="polite"></span>
          </div>
        </div>`).join('');
      }).join('')}`;
    pane.querySelectorAll('.pr-filter button').forEach(b=>b.onclick=()=>{ S.prFilter=b.dataset.f; renderPane(); });
    pane.querySelectorAll('.pr-grp[data-sim]').forEach(b=>
      b.onclick=()=>{ openSim(b.dataset.sim); autoCloseRail(); });
    const rs=pane.querySelector('.pp-reset');
    if(rs) rs.onclick=()=>{
      t.problems.forEach(p=>{ delete S.solved[problemId(t,p)]; });
      LS.set('solved',S.solved); renderPane(); toast('Отметки о решении по этой теме сброшены');
    };
    pane.querySelectorAll('.problem').forEach(el=>{
      const i=+el.dataset.i, pr=t.problems[i], key=problemId(t,pr);
      const out=el.querySelector('.verdict'), inp=el.querySelector('input');
      const bg=el.querySelector('.board-go'); if(bg) bg.onclick=()=>openBoardFor(pr.sim,pr.setup);
      const P=()=>pr.sim?rt(pr.sim).params:{};
      /* Ответ можно ввести с единицами: «2,5 мДж» в задаче про мкДж
         переводится сам, а «3 Н» в задаче про джоули получает не «не
         сходится», а «размерность не та» — это другая ошибка, и лечится
         она иначе: не пересчётом, а формулой. */
      const check=()=>{
        let u, converted=false;
        if(hasCalc()){
          const r=CALC.problemAnswer(inp.value,pr.unit);
          if(r.dimensionOf){ out.className='verdict no';
            out.textContent=`✗ размерность не та: ответ — в ${pr.unit} (${r.needed_}), а у вас ${r.exists}; ${r.hintText}`; return; }
          if(r.error){ out.className='verdict no'; out.textContent=inp.value.trim()?r.error:'введите число'; return; }
          u=r.u; converted=!!r.converted;
        } else u=parseFloat(inp.value.replace(',','.'));
        if(Number.isNaN(u)){ out.className='verdict no'; out.textContent='введите число'; return; }
        const ans=pr.answer(P());
        if(!isFinite(ans)){ out.className='verdict no'; out.textContent='при этих параметрах события нет'; return; }
        const ok=Math.abs(u-ans)<=Math.max(Math.abs(ans)*0.015,1e-9);
        /* Неверный ответ сверяется с веером типовых промахов (js/learn.js):
           «похоже, перепутаны sin и cos» полезнее, чем «не сходится». Если
           промах не узнан — остаётся прежняя грубая подсказка по числу. */
        const fan=ok||typeof slipsForProblem!=='function'?[]:slipsForProblem(pr,P(),u);
        out.className='verdict '+(ok?'ok':'no');
        out.textContent=(ok?'✓ верно':('✗ не сходится'+(fan.length?'':parse_(u,ans))))+(converted?` (в единицах задачи: ${fmt(u)} ${pr.unit})`:'');
        if(typeof showSlips==='function') showSlips(el,fan);
        el.classList.remove('flash-ok','shake'); void el.offsetWidth;
        el.classList.add(ok?'flash-ok':'shake');
        if(typeof markAttempt==='function'){ markAttempt(t,pr,ok,fan,'topic'); try{ topicStrip(t); }catch(_){} }
        if(ok&&!S.solved[key]){
          S.solved[key]=1; LS.set('solved',S.solved);
          el.classList.add('done'); updateProgress();
        }
      };
      el.querySelector('.check').onclick=check;
      // Enter в поле ответа = «Проверить»: с клавиатуры так быстрее
      inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); check(); } };
      el.querySelector('.reveal').onclick=()=>{
        // подсмотренный ответ — тоже сведение о теме: засчитываем как промах,
        // если задача ещё не решена (решённую подсмотреть не стыдно)
        if(!S.solved[key]&&typeof markAttempt==='function') markAttempt(t,pr,false,[],'ответ');
        const ans=pr.answer(P()); out.className='verdict ok';
        out.textContent=isFinite(ans)?`${fmt(ans)} ${pr.unit}`:'события не происходит';
      };
      const h=el.querySelector('.hint'); if(h) h.onclick=()=>toast(pr.hint);
      /* Задача из задачника собирается в модели одним нажатием: сцена
         открывается с параметрами условия, дальше её запускают и меряют. */
      const su=el.querySelector('.setup'); if(su) su.onclick=()=>{ buildStatement(pr); };
    });
    /* пересчёт полосы прогресса без полной перерисовки — иначе теряется
       введённый в другие задачи текст */
    function updateProgress(){
      const n=t.problems.filter(p=>S.solved[problemId(t,p)]).length;
      const bar=pane.querySelector('.pp-bar i'), txt=pane.querySelector('.pp-txt');
      if(bar) bar.style.width=Math.round(100*n/t.problems.length)+'%';
      if(txt) txt.textContent=`решено ${n} из ${t.problems.length}`;
      for(const sid of order){
        const grp=t.problems.map((p,k)=>({p,k})).filter(x=>(x.p.sim||'')===sid);
        const done=grp.filter(x=>S.solved[problemId(t,x.p)]).length;
        const hd=pane.querySelector(`.pr-grp[data-sim="${sid}"] span`);
        if(hd) hd.innerHTML=`решено ${done} из ${grp.length} · <b>Открыть модель</b>`;
      }
      const nb=$('#nprob');
      if(nb) nb.textContent=t.problems.length;
    }
  }
  typeset(pane);
  if(S.tab==='notes'){
    if(typeof markTerms==='function') try{ markTerms(pane.querySelector('article'),t.id); }catch(_){}
  }
}
function typeset(el){
  if(!window.renderMathInElement) return;
  try{ renderMathInElement(el,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false}); }catch(_){}
  fitFormulas(el);
  /* И ещё раз следующим кадром, и после загрузки шрифтов. Пока шрифты KaTeX
     не подгрузились, формула меряется подстановочным шрифтом и выходит уже
     процентов на шесть — подгонка по такой ширине оставляла формулу шире
     колонки. document.fonts.ready срабатывает один раз, это не дорого. */
  requestAnimationFrame(()=>fitFormulas(el));
  if(document.fonts && document.fonts.ready)
    document.fonts.ready.then(()=>fitFormulas(el)).catch(()=>{});
}
/* Длинная формула шире колонки уводила в горизонтальную прокрутку ВСЮ
   страницу: на телефоне приходилось возить текст влево-вправо, чтобы дочитать
   строку. Выносные формулы ($$…$$) прокручиваются сами по себе всегда, а из
   строчных помечаем только те, что действительно не поместились: остальные
   должны остаться обычным текстом, иначе inline-block сдвинет их с базовой
   линии на ровном месте. */
function fitFormulas(root){
  if(!root || !root.clientWidth) return;
  /* Ширину меряем у КАЖДОЙ формулы отдельно, а не одну на весь конспект:
     внутри врезок («типичные ошибки», условия задач) своя колонка, у́же общей
     на два-три десятка пикселей, и формула, которая в тексте помещается, там
     уже вылезает. */
  /* Выносные формулы сначала пробуем УМЕНЬШИТЬ до ширины колонки: возить
     формулу пальцем хуже, чем прочесть её чуть мельче. Ниже 0.68 не опускаемся
     — дальше нечитаемо, и такие (их единицы) прокручиваются по-старому. */
  for(const d of root.querySelectorAll('.katex-display')){
    d.style.fontSize='';                       // мерим в исходном кегле
    const avail=blockWidth(d);
    if(!(avail>0)) continue;
    /* Несколько проходов: формула ужимается не строго пропорционально кеглю
       (в ней есть куски, которые почти не сжимаются), и одного деления не
       хватало — формула оставалась на несколько процентов шире колонки. */
    let k=1;
    for(let pass=0; pass<4; pass++){
      const wide=katexWidth(d);
      if(wide<=avail) break;
      const next=Math.max(0.68, k*avail/wide*0.995);
      if(next>=k) break;                       // уже не ужимается — дальше прокрутка
      k=next;
      d.style.fontSize=k.toFixed(3)+'em';
      if(k<=0.68) break;                       // ниже не опускаемся — дальше прокрутка
    }
  }
  for(const k of root.querySelectorAll('.katex')){
    const p=k.parentElement;
    if(p && p.classList.contains('katex-display')) continue;   // у выносных своя полоса
    k.classList.remove('katex-scroll');                        // мерим без ограничения
    const avail=blockWidth(k);
    if(avail>0 && katexWidth(k)>avail-1) k.classList.add('katex-scroll');
  }
}
/* Ширина текстовой колонки, в которой стоит формула: ближайший предок,
   который что-то из себя представляет по ширине, без его полей. */
function blockWidth(el){
  for(let p=el.parentElement; p; p=p.parentElement){
    if(!p.clientWidth) continue;
    const cs=getComputedStyle(p);
    return p.clientWidth-parseFloat(cs.paddingLeft||0)-parseFloat(cs.paddingRight||0);
  }
  return 0;
}
/* Настоящая ширина формулы — это ширина её .katex-base. У самой .katex она
   уже ограничена колонкой (а у выносных ещё и прокруткой), так что мерить по
   ней значит всегда получать «влезает». */
function katexWidth(k){
  let w=0;
  for(const base of k.querySelectorAll('.katex-html>.katex-base'))
    w=Math.max(w,base.getBoundingClientRect().width);
  return w||k.getBoundingClientRect().width;
}

