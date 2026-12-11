/* =============================================================================
   «МОЙ ПУТЬ» — интерфейс модели ученика

   Логика — в js/learn.js (УЧ), здесь только страница. Файл грузится ДО
   app.js, поэтому на верхнем уровне тут одни объявления функций: всё, что
   трогает помощники app.js ($, LS, S, openTopic…), вызывается позже —
   из запуска приложения (подключитьПуть) или по нажатию.

   Пять вкладок:
     Сегодня      — что повторить, какой навык починить, куда идти дальше;
     Карта        — граф предпосылок с состоянием каждой темы;
     Диагностика  — двенадцать задач по всему курсу и совет, с чего начать;
     Навыки       — ремонтные блоки: объяснение, приём, тренажёр;
     От вопроса   — вход для тех, кто пришёл не по программе.
   ============================================================================= */

let learnJournal=null;
function hasPath(){ return typeof LEARN!=='undefined'; }
function journalOf(){
  if(!learnJournal){
    learnJournal=LEARN.repair(LS.get('journal',null));
    migrateOldMarks();
  }
  return learnJournal;
}
function saveJournal(){ LS.set('journal',learnJournal); }

/* Отметки «решено» из версий до 2.0.0 не знают, когда задача решалась.
   Переносим их как решённые три дня назад: темы, где решено достаточно,
   сразу попадут в «пора повторить» — честнее, чем считать их свежими. */
function migrateOldMarks(){
  const log=learnJournal;
  if(log.moved_) return;
  const t0=Date.now()-3*LEARN.DAY;
  let n=0;
  for(const t of ALL) for(const pr of t.problems||[]){
    const id=problemId(t,pr);
    if(S.solved&&S.solved[id]&&!log.problems_[id]){
      LEARN.recordAttempt(log,{topic_:t.id,problem:id,level:pr.level,ok:true,t:t0+n,whence:'старое'}); n++;
    }
  }
  log.moved_=1; saveJournal();
}
function pathState(){ return LEARN.state_(journalOf(),ALL); }

const STATUS={new:'не начата',work:'в работе',done:'освоена',due:'пора повторить',stuck:'трудности'};
const topicById=id=>ALL.find(t=>t.id===id);
function when_(ts){
  const d=Math.round((ts-Date.now())/LEARN.DAY);
  if(d<=0) return 'сегодня';
  if(d===1) return 'завтра';
  return 'через '+plural(d,'день','дня','дней');
}
function percent(x){ return Math.round(x*100)+' %'; }

/* ---------------- запись попыток из обычной вкладки «Задачи» ---------------- */
function siUnit(u){
  try{ const q=CALC.countUp('1 '+u); return {k:q.siv, siOf:CALC.dimensionText(q.d)}; }catch(_){ return null; }
}
function slipsForProblem(pr,params,given){
  if(!hasPath()||!pr.sim||!SIMS[pr.sim]) return [];
  try{ return LEARN.slipFan(pr,params,SIMS[pr.sim],given,hasCalc()?siUnit:null); }catch(_){ return []; }
}
function markAttempt(t,pr,ok,fan,whence){
  if(!hasPath()) return;
  const v=(fan&&fan[0])||null;
  LEARN.recordAttempt(journalOf(),{topic_:t.id,problem:problemId(t,pr),level:pr.level,ok,
    viewKind:v?v.viewKind:'',skillOf:v?v.skillOf:'',whence:whence||'topic'});
  saveJournal();
  updatePathBadge();
}
/* Строка разбора под неверным ответом: что, похоже, произошло, и кнопка
   в ремонт навыка. */
function showSlips(whereTo,fan){
  let box=whereTo.querySelector('.pr-fan');
  if(!fan||!fan.length){ if(box) box.remove(); return; }
  if(!box){ box=document.createElement('div'); box.className='pr-fan'; whereTo.append(box); }
  const v=fan[0], n=LEARN.SKILLS[v.skillOf];
  box.innerHTML=`<span class="pr-fan-i">?</span><span class="pr-fan-t">Похоже, ${esc(v.text_)}.`+
    (fan[1]?` Или: ${esc(fan[1].text_)}.`:'')+`</span>`+
    (n?`<button class="btn pr-fan-go" data-skill="${v.skillOf}">Починить: ${esc(n.name_.toLowerCase())}</button>`:'');
  const b=box.querySelector('.pr-fan-go');
  if(b) b.onclick=()=>openPath('skills',{skillOf:b.dataset.skill});
}

/* ---------------- статус темы: дерево и шапка ---------------- */
function topicMark(t,stateOf){
  if(!hasPath()||!(t.problems||[]).length) return null;
  stateOf=stateOf||pathState();
  const x=stateOf.topics_[t.id]; if(!x) return null;
  const m=document.createElement('span');
  m.className='tm s-'+x.status;
  m.style.setProperty('--p',Math.round(x.mastery*100)+'%');
  m.title=`${STATUS[x.status]} · освоение ${percent(x.mastery)}`;
  return m;
}
function topicStrip(t){
  const box=document.getElementById('t-path'); if(!box) return;
  if(!hasPath()||!(t.problems||[]).length){ box.innerHTML=''; box.classList.add('hidden'); return; }
  const stateOf=pathState(), x=stateOf.topics_[t.id];
  // у нетронутой темы полоса «не начата · 0 %» ничего не сообщает
  if(!x||x.status==='new'){ box.innerHTML=''; box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const bl=(x.status==='stuck'||x.status==='new'||x.status==='work')?LEARN.blockers(stateOf,ALL,t.id).slice(0,3):[];
  const dueDate=x.status==='done'&&x.dueDate?` · повторить ${when_(x.dueDate)}`:'';
  box.innerHTML=`<button class="tp-main s-${x.status}" title="Открыть «Мой путь»">
      <span class="tp-bar"><i style="width:${Math.round(x.mastery*100)}%"></i></span>
      <span class="tp-txt"><b>${STATUS[x.status]}</b> · освоение ${percent(x.mastery)} · решено ${x.solvedCount} из ${x.total}${dueDate}</span>
    </button>`+
    (bl.length?`<div class="tp-need">${x.status==='stuck'?'Мешает':'Сначала стоит'}: ${bl.map(b=>
      `<button class="tp-need-b s-${b.status}" data-to="${b.id}">${esc(topicById(b.id).title)} <small>${percent(b.mastery)}</small></button>`).join('')}</div>`:'');
  box.querySelector('.tp-main').onclick=()=>openPath('map',{topic_:t.id});
  box.querySelectorAll('.tp-need-b').forEach(b=>b.onclick=()=>{ openTopic(b.dataset.to); if(typeof autoCloseRail==='function') autoCloseRail(); });
}
function updatePathBadge(){
  if(!hasPath()) return;
  const stateOf=pathState(), fixes=LEARN.skillsToFix(journalOf());
  const n=stateOf.review.length+fixes.length;
  for(const id of ['path-badge','m-path-badge']){
    const b=document.getElementById(id); if(!b) continue;
    b.textContent=n>9?'9+':String(n); b.classList.toggle('hidden',!n);
  }
  if(S.topic) topicStrip(S.topic);
}

/* ---------------- карточка задачи ----------------
   Самодостаточная: условие, «Дано» с числами, поле ответа. Числа берутся
   не из симуляции, а подбираются датчиком с зерном — одна и та же
   карточка в течение дня показывает одно и то же. */
function cardData(t,pr,seedOf){
  const def=SIMS[pr.sim];
  const {params,answer}=solvableParams(pr,def,seeded(seedOf));
  const keys=answerParams(pr,params);
  const given=def.params.filter(q=>q.type!=='group'&&keys.includes(q.key)).map(q=>{
    let v=params[q.key];
    if(q.type==='select'){ const o=(q.options||[]).find(x=>x.v===v); v=o?o.t:v; }
    else if(typeof v==='boolean') v=v?'да':'нет';
    else if(typeof v==='number') v=fmtNice(v).replace('.',',');
    return {label:q.label,value:v,unit:q.unit||''};
  });
  return {params,answer,given};
}
function problemCard(o){
  const {t,pr}=o, d=cardData(t,pr,o.seedOf);
  const el=document.createElement('div'); el.className='pc';
  const points=`<span class="dots">${'<i class="f"></i>'.repeat(pr.level)}${'<i></i>'.repeat(5-pr.level)}</span>`;
  el.innerHTML=`<div class="pc-h">${points}<span class="pc-topic">${esc(t.title)}</span>
      ${SIMS[pr.sim].title!==t.title?`<span class="pc-sim">${esc(SIMS[pr.sim].title)}</span>`:''}${o.markOf?`<span class="pc-tag">${esc(o.markOf)}</span>`:''}</div>
    <div class="pc-st">${pr.statement}</div>
    ${d.given.length?`<div class="pc-given"><span class="pc-gl">Дано</span>${d.given.map(x=>
      `<span class="pc-g">${x.label}: <b>${x.value}</b>${x.unit&&!/^×/.test(x.unit)?' '+x.unit:x.unit?' '+x.unit:''}</span>`).join('')}</div>`:''}
    <div class="pc-ans">
      <input type="text" autocomplete="off" spellcheck="false" inputmode="decimal" placeholder="ответ${pr.unit?', '+pr.unit:''} — можно с единицами">
      <button class="btn primary pc-check">Проверить</button>
      <button class="btn pc-skip">${o.skip||'Не знаю'}</button>
      <button class="btn ghost pc-open" title="Открыть эту задачу в симуляции с теми же числами">В симуляции</button>
    </div>
    <div class="pc-out" aria-live="polite"></div>`;
  const inp=el.querySelector('input'), out=el.querySelector('.pc-out');
  let isDone=false;
  const totalOf=(ok,fan,text_,skip)=>{
    isDone=true; el.classList.add(ok?'ok':'no'); el.classList.add('done');
    out.innerHTML=`<div class="pc-v ${ok?'ok':'no'}">${text_}</div>`;
    if(!ok&&fan&&fan.length) showSlips(out,fan);
    el.querySelectorAll('.pc-check,.pc-skip').forEach(b=>b.disabled=true); inp.disabled=true;
    if(o.isDone) o.isDone(ok,fan||[],skip);
  };
  const check=()=>{
    if(isDone) return;
    let u;
    if(hasCalc()){
      const r=CALC.problemAnswer(inp.value,pr.unit);
      if(r.dimensionOf){ out.innerHTML=`<div class="pc-v no">Размерность не та: ответ — в ${esc(pr.unit)} (${esc(r.needed_)}), а у вас ${esc(r.exists)}. ${esc(r.hintText)}</div>`; el.classList.add('shake'); setTimeout(()=>el.classList.remove('shake'),400); return; }
      if(r.error){ out.innerHTML=`<div class="pc-v no">${esc(inp.value.trim()?r.error:'введите число')}</div>`; return; }
      u=r.u;
    } else u=parseFloat(inp.value.replace(',','.'));
    if(!isFinite(u)){ out.innerHTML='<div class="pc-v no">введите число</div>'; return; }
    const ans=d.answer;
    const ok=Math.abs(u-ans)<=Math.max(Math.abs(ans)*0.015,1e-9);
    const fan=ok?[]:slipsForProblem(pr,d.params,u);
    totalOf(ok,fan,ok?`✓ Верно: ${fmtNice(ans).replace('.',',')} ${esc(pr.unit)}`:`✗ Не сходится. Верный ответ: ${fmtNice(ans).replace('.',',')} ${esc(pr.unit)}`);
  };
  el.querySelector('.pc-check').onclick=check;
  inp.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter'){ e.preventDefault(); check(); } });
  el.querySelector('.pc-skip').onclick=()=>totalOf(false,[],`Ответ: ${fmtNice(d.answer).replace('.',',')} ${esc(pr.unit)}. ${pr.hint?'Подсказка: '+esc(pr.hint):''}`,true);
  el.querySelector('.pc-open').onclick=()=>{
    const r=rt(pr.sim); r.params=Object.assign({},r.params,d.params);
    closePathPanel(); openTopic(t.id); openSim(pr.sim); restart(rt(pr.sim)); renderParams(); buildGraphs();
    if(isNarrow()) openSimMobile();
    toast('Числа задачи перенесены в симуляцию');
  };
  return el;
}

/* ---------------- панель ---------------- */
const PATH_TABS=[['today','Сегодня'],['map','Карта'],['diag','Диагностика'],['skills','Навыки'],['ask','От вопроса']];
const path_={tab:'today',topic_:null,skillOf:null};
function buildPath(){
  let p=document.getElementById('path'); if(p) return p;
  p=document.createElement('div'); p.id='path'; p.className='path hidden';
  p.setAttribute('role','dialog'); p.setAttribute('aria-label','Мой путь');
  p.innerHTML=`<div class="path-box">
    <div class="path-h">
      <div class="path-title"><svg viewBox="0 0 24 24"><path d="M5 19c3-1 3-5 7-6s4-5 7-7"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="6" r="2"/></svg>Мой путь</div>
      <div class="path-tabs" role="tablist">${PATH_TABS.map(([id,name_])=>`<button role="tab" data-pt="${id}">${name_}</button>`).join('')}<i class="path-ink"></i></div>
      <button class="iconbtn path-x" title="Закрыть (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="path-body" id="path-body"></div></div>`;
  document.body.append(p);
  p.querySelector('.path-x').onclick=closePathPanel;
  p.addEventListener('pointerdown',e=>{ if(e.target===p) closePathPanel(); });
  p.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>pathTab(b.dataset.pt));
  p.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); closePathPanel(); } e.stopPropagation(); });
  return p;
}
function openPath(tab,opts){
  if(!hasPath()){ toast('Модуль «Мой путь» не загрузился'); return; }
  const p=buildPath();
  opts=opts||{};
  if(opts.topic_) path_.topic_=opts.topic_;
  if(opts.skillOf) path_.skillOf=opts.skillOf;
  if(typeof hideSceneToast==='function') hideSceneToast();
  p.classList.remove('hidden');
  document.documentElement.classList.add('path-on');
  if(typeof updateNav==='function') updateNav();
  pathTab(tab||path_.tab);
}
function closePathPanel(){
  const p=document.getElementById('path'); if(!p) return;
  p.classList.add('hidden'); document.documentElement.classList.remove('path-on');
  if(typeof updateNav==='function') updateNav();
  updatePathBadge();
  if(typeof renderTree==='function') renderTree(($('#search')||{}).value||'');
}
const pathOpen=()=>{ const p=document.getElementById('path'); return !!p&&!p.classList.contains('hidden'); };
function pathTab(id){
  path_.tab=id;
  const p=buildPath(), body=p.querySelector('#path-body');
  p.querySelectorAll('[data-pt]').forEach(b=>{ const on=b.dataset.pt===id; b.classList.toggle('on',on); b.setAttribute('aria-selected',on?'true':'false'); });
  // скользящая черта под вкладкой
  const on=p.querySelector('[data-pt].on'), ink=p.querySelector('.path-ink');
  if(on&&ink){ ink.style.width=on.offsetWidth+'px'; ink.style.transform=`translateX(${on.offsetLeft}px)`; }
  body.scrollTop=0;
  body.innerHTML='';
  ({today:drawToday,map:drawMap,diag:drawDiagnostic,skills:drawSkills,ask:drawQuestions})[id](body);
  typeset(body);
}

/* ---------------- Сегодня ---------------- */
function dayNumber(){ return Math.floor(Date.now()/LEARN.DAY); }
function hashOf(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function problemForReview(t){
  const log=journalOf();
  const s=(t.problems||[]).map((pr,i)=>({pr,i})).filter(x=>x.pr.sim&&SIMS[x.pr.sim]&&x.pr.level>=2&&x.pr.level<=4);
  if(!s.length) return null;
  // сначала те, что уже решались: повторение — это возврат, а не новое
  const wasBefore=s.filter(x=>log.problems_[problemId(t,x.pr)]);
  const pool=wasBefore.length?wasBefore:s;
  return pool[(dayNumber()+hashOf(t.id))%pool.length];
}
function drawToday(body){
  const stateOf=pathState(), log=journalOf(), fixes=LEARN.skillsToFix(log);
  const topics_=Object.keys(stateOf.topics_), count_={new:0,work:0,done:0,due:0,stuck:0};
  for(const id of topics_) count_[stateOf.topics_[id].status]++;
  const empty=!Object.keys(log.problems_).length&&!log.diagnostic;
  const segments=['done','due','work','stuck','new'].map(s=>`<i class="s-${s}" style="flex:${count_[s]||0.0001}" title="${STATUS[s]}: ${count_[s]}"></i>`).join('');
  body.innerHTML=`<div class="pt-sum">
      <div class="pt-sum-t"><b>${count_.done+count_.due}</b> из ${topics_.length} тем освоено
        <span>· в работе ${count_.work+count_.stuck} · пора повторить ${count_.due}</span></div>
      <div class="pt-seg">${segments}</div>
      <div class="pt-legend">${['done','due','work','stuck','new'].map(s=>`<span class="s-${s}"><i></i>${STATUS[s]}</span>`).join('')}</div>
    </div>`;
  const blockOf=(head,under)=>{ const d=document.createElement('section'); d.className='pt-block';
    d.innerHTML=`<h3>${head}</h3>${under?`<p class="pt-sub">${under}</p>`:''}`; body.append(d); return d; };
  if(empty){
    const d=blockOf('С чего начать','Приложение пока ничего о вас не знает. Есть три дороги — выберите любую.');
    d.insertAdjacentHTML('beforeend',`<div class="pt-start">
      <button class="pt-card" data-go="diag"><b>Диагностика</b><span>12 задач по всему курсу, около 20 минут. В конце — с какой темы начать.</span></button>
      <button class="pt-card" data-go="map"><b>Карта курса</b><span>Все темы и связи между ними: что на чём держится.</span></button>
      <button class="pt-card" data-go="ask"><b>У меня вопрос</b><span>«Почему спутник не падает?» — сорок вопросов, каждый ведёт в тему и симуляцию.</span></button>
    </div>`);
    d.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>pathTab(b.dataset.go));
  }
  if(stateOf.review.length){
    const d=blockOf('Повторить сегодня',`Эти темы вы освоили, но с тех пор прошло время. Одна задача на тему — со свежими числами. Решите — и тема отложится ${'на срок побольше'}.`);
    for(const id of stateOf.review.slice(0,3)){
      const t=topicById(id), x=problemForReview(t); if(!x) continue;
      const k=problemCard({t,pr:x.pr,seedOf:dayNumber()*31+hashOf(id),markOf:'повторение',
        isDone:(ok,fan)=>{ markAttempt(t,x.pr,ok,fan,'repeat');
          const s=journalOf().topics_[id];
          k.insertAdjacentHTML('beforeend',`<div class="pc-next">${ok?`Тема отложена: следующее повторение ${when_(s.traceOf)}.`:'Вернёмся к ней завтра. Посмотрите разбор ниже или откройте тему.'}
            <button class="btn ghost" data-open="${id}">Открыть тему</button></div>`);
          k.querySelector('[data-open]').onclick=()=>{ closePathPanel(); openTopic(id); };
        }});
      d.append(k);
    }
    if(stateOf.review.length>3) d.insertAdjacentHTML('beforeend',`<p class="pt-sub">И ещё ${plural(stateOf.review.length-3,'тема','темы','тем')} — после этих.</p>`);
  }
  if(fixes.length){
    const d=blockOf('Починить навык','Одни и те же промахи в разных задачах — это не случайность, а навык. Пять верных упражнений подряд, и он считается починенным.');
    const row=document.createElement('div'); row.className='pt-chips';
    for(const r of fixes.slice(0,6)){
      const n=LEARN.SKILLS[r.skillOf];
      const b=document.createElement('button'); b.className='pt-chip warn';
      b.innerHTML=`${esc(n.name_)} <small>${plural(r.errorCount,'промах','промаха','промахов')}</small>`;
      b.onclick=()=>{ path_.skillOf=r.skillOf; pathTab('skills'); };
      row.append(b);
    }
    d.append(row);
  }
  if(stateOf.difficulties.length){
    const d=blockOf('Где трудно','Здесь несколько промахов подряд. Часто дело не в самой теме, а в той, на которой она стоит.');
    for(const id of stateOf.difficulties.slice(0,3)){
      const bl=LEARN.blockers(stateOf,ALL,id).slice(0,3), t=topicById(id);
      d.insertAdjacentHTML('beforeend',`<div class="pt-row"><button class="pt-link s-stuck" data-open="${id}">${esc(t.title)}</button>
        <span class="pt-arrow">${bl.length?'мешает:':'предпосылки в порядке — стоит перечитать разбор и ошибки темы'}</span>
        ${bl.map(b=>`<button class="pt-link s-${b.status}" data-open="${b.id}">${esc(topicById(b.id).title)} <small>${percent(b.mastery)}</small></button>`).join('')}</div>`);
    }
  }
  if(stateOf.front.length){
    const d=blockOf('Дальше по курсу','Всё, на чём эти темы держатся, у вас уже освоено.');
    const row=document.createElement('div'); row.className='pt-start';
    for(const id of stateOf.front.slice(0,3)){
      const t=topicById(id), x=stateOf.topics_[id];
      const b=document.createElement('button'); b.className='pt-card';
      b.innerHTML=`<b>${esc(t.title)}</b><span>${esc(t.section)} · ${x.status==='new'?'не начата':`освоение ${percent(x.mastery)}`} · ${plural(t.problems.length,'задача','задачи','задач')}</span>`;
      b.onclick=()=>{ closePathPanel(); openTopic(id); };
      row.append(b);
    }
    d.append(row);
  }
  if(!empty&&!stateOf.review.length&&!fixes.length&&!stateOf.difficulties.length)
    blockOf('На сегодня всё','Повторять пока нечего, промахов, которые стоило бы чинить, нет. Можно идти дальше по курсу или заглянуть в «От вопроса».');
  body.querySelectorAll('[data-open]').forEach(b=>{ if(!b.onclick) b.onclick=()=>{ closePathPanel(); openTopic(b.dataset.open); }; });
}

/* ---------------- Карта ----------------
   Слои — по длине самой длинной цепочки предпосылок: тема стоит ниже всех,
   на которых держится. Внутри слоя — порядок курса. */
function layersMap(){
  const topics_=ALL.filter(t=>!/\.recap$/.test(t.id)&&t.id!=='intro');
  const depth={};
  const g=id=>{ if(depth[id]!==undefined) return depth[id]; depth[id]=0;
    const t=topicById(id); let d=0; for(const n of (t&&t.needs)||[]) d=Math.max(d,g(n)+1); return depth[id]=d; };
  for(const t of topics_) g(t.id);
  const layers=[]; for(const t of topics_){ (layers[depth[t.id]]=layers[depth[t.id]]||[]).push(t); }
  return layers.filter(Boolean);
}
function drawMap(body){
  const stateOf=pathState(), layers=layersMap();
  const W=Math.max(300,(body.clientWidth||900)-24), n=Math.max.apply(null,layers.map(s=>s.length));
  const gap=10, w=Math.min(168,Math.floor((W-gap*(n+1))/n)), h=52, stepY=86;
  const pos={};
  layers.forEach((layer_2,y)=>{
    const widthOf=layer_2.length*w+(layer_2.length-1)*gap, x0=(W-widthOf)/2;
    layer_2.forEach((t,k)=>{ pos[t.id]={x:x0+k*(w+gap),y:14+y*stepY}; });
  });
  const H=14+layers.length*stepY;
  let edges='';
  for(const layer_ of layers) for(const t of layer_) for(const nid of t.needs||[]){
    const a=pos[nid], b=pos[t.id]; if(!a||!b) continue;
    const x1=a.x+w/2, y1=a.y+h, x2=b.x+w/2, y2=b.y, my=(y1+y2)/2;
    const x=stateOf.topics_[nid], isLive=x&&(x.status==='done'||x.status==='due');
    edges+=`<path class="pm-e${isLive?' on':''}" data-from="${nid}" data-to="${t.id}" d="M${x1} ${y1}C${x1} ${my},${x2} ${my},${x2} ${y2}"/>`;
  }
  let nodesOf='';
  for(const layer_ of layers) for(const t of layer_){
    const p=pos[t.id], x=stateOf.topics_[t.id]||{status:'new',mastery:0};
    const front=stateOf.front.includes(t.id);
    const sect=typeof topicSection==='function'?topicSection(t):null;
    nodesOf+=`<g class="pm-n s-${x.status}${front?' front':''}${path_.topic_===t.id?' sel':''}${sect?' sx':''}" style="${sect?sectionCss(sect):''}" data-id="${t.id}" transform="translate(${p.x},${p.y})" tabindex="0" role="button" aria-label="${esc(t.title)}: ${STATUS[x.status]}">
      <title>${esc(t.title)}</title><rect width="${w}" height="${h}" rx="4"/>${sect?`<rect class="pm-sec" x="0" y="9" width="3" height="${h-18}" rx="1.5"/>`:''}
      <rect class="pm-fill" y="${h-4}" width="${Math.max(0,w*x.mastery)}" height="4" rx="2"/>
      <text x="9" y="19" class="pm-t">${esc(clipTo(t.title,w))}</text>
      <text x="9" y="36" class="pm-s">${esc(t.ch?t.section.split(' ')[0]+' · '+t.ch:t.section)} · ${Math.round(x.mastery*100)}%</text>
    </g>`;
  }
  body.innerHTML=`<div class="pm-help">Сверху — основания, ниже — темы, которые на них стоят. Линия светится, когда предпосылка освоена.
      Обведены темы <b class="pm-front-l">фронта</b> — к ним вы готовы прямо сейчас.</div>
    <div class="pm-wrap"><svg class="pm" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${edges}${nodesOf}</svg></div>
    <div class="pm-card" id="pm-card"></div>`;
  const svg=body.querySelector('svg');
  const selectIt=id=>{
    path_.topic_=id;
    svg.querySelectorAll('.pm-n').forEach(g=>g.classList.toggle('sel',g.dataset.id===id));
    svg.querySelectorAll('.pm-e').forEach(e=>e.classList.toggle('hl',e.dataset.to===id||e.dataset.from===id));
    topicMapCard(body.querySelector('#pm-card'),id,stateOf);
  };
  svg.querySelectorAll('.pm-n').forEach(g=>{
    g.onclick=()=>selectIt(g.dataset.id);
    g.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); selectIt(g.dataset.id); } };
  });
  if(path_.topic_&&pos[path_.topic_]) selectIt(path_.topic_);
}
function clipTo(s,w){ const max=Math.max(8,Math.floor((w-16)/7.6)); return s.length>max?s.slice(0,max-1)+'…':s; }
function topicMapCard(box,id,stateOf){
  const t=topicById(id), x=stateOf.topics_[id]; if(!t||!x){ box.innerHTML=''; return; }
  const bl=LEARN.blockers(stateOf,ALL,id);
  const next=ALL.filter(u=>(u.needs||[]).includes(id));
  box.innerHTML=`<div class="pm-c-h"><b>${esc(t.title)}</b><span class="pm-st s-${x.status}">${STATUS[x.status]}</span></div>
    <div class="pm-c-bar"><i style="width:${Math.round(x.mastery*100)}%"></i></div>
    <div class="pm-c-l">Освоение ${percent(x.mastery)} · решено ${x.solvedCount} из ${x.total} · попыток ${x.attempts}${x.dueDate&&x.stage__>=0?` · повторить ${when_(x.dueDate)}`:''}</div>
    ${bl.length?`<div class="pm-c-l">Не освоено из того, на чём она стоит: ${bl.slice(0,4).map(b=>`<button class="pt-link s-${b.status}" data-open="${b.id}">${esc(topicById(b.id).title)}</button>`).join(' ')}</div>`
      :`<div class="pm-c-l ok">Всё, на чём она стоит, освоено.</div>`}
    ${next.length?`<div class="pm-c-l">Открывает дорогу к: ${next.map(u=>esc(u.title)).join(', ')}</div>`:''}
    <div class="pm-c-act"><button class="btn primary" data-open="${id}">Открыть тему</button>
      <button class="btn" data-prob="${id}">К задачам</button></div>`;
  box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ closePathPanel(); openTopic(b.dataset.open); });
  const pr=box.querySelector('[data-prob]');
  if(pr) pr.onclick=()=>{ closePathPanel(); openTopic(id); const b=document.querySelector('#tabs button[data-tab="problems"]'); if(b) b.click(); };
}

/* ---------------- Диагностика ---------------- */
let diagOf=null;
function startDiagnostic(){
  const seedOf=Date.now()%100000;
  const preset=LEARN.chooseDiagnostic(ALL,SIMS,seeded(seedOf));
  diagOf={seedOf,preset:preset.map((x,k)=>Object.assign({},x,{seedOf:seedOf*13+k})),k:0,results:{},begin:Date.now()};
  LS.set('diagRun',diagOf);
}
function drawDiagnostic(body){
  if(!diagOf) diagOf=LS.get('diagRun',null);
  const log=journalOf();
  if(!diagOf||diagOf.k>=diagOf.preset.length){
    const wasBefore=log.diagnostic;
    body.innerHTML=`<div class="dg-intro">
      <h3>Диагностика по всему курсу</h3>
      <p>Двенадцать задач — по одной из ключевых тем, от кинематики до квантов. Числа случайные, условие — как в обычной задаче курса.
         Калькулятор и вычислитель можно открывать; учебник — лучше не надо: смысл в том, чтобы увидеть, что помнится само.</p>
      <p>Не знаете — жмите «Не знаю»: это такой же полезный ответ. В конце — какие темы держат остальные и с какой начать.</p>
      <button class="btn primary big" id="dg-go">${wasBefore?'Пройти заново':'Начать'}</button>
    </div>`;
    if(wasBefore) body.append(diagnosticResult(wasBefore));
    body.querySelector('#dg-go').onclick=()=>{ startDiagnostic(); pathTab('diag'); };
    return;
  }
  const x=diagOf.preset[diagOf.k], t=topicById(x.topic_), pr=t.problems[x.i];
  body.innerHTML=`<div class="dg-prog"><span>Задача ${diagOf.k+1} из ${diagOf.preset.length}</span>
      <div class="dg-bar">${diagOf.preset.map((y,k)=>`<i class="${k<diagOf.k?(diagOf.results[y.topic_]==='ok'?'ok':'no'):k===diagOf.k?'cur':''}"></i>`).join('')}</div>
      <button class="btn ghost" id="dg-stop">Прервать</button></div>`;
  const k2=problemCard({t,pr,seedOf:x.seedOf,markOf:'диагностика',
    isDone:(ok,fan,skip)=>{
      diagOf.results[x.topic_]=ok?'ok':skip?'skip':'fail';
      LEARN.recordAttempt(journalOf(),{topic_:t.id,problem:problemId(t,pr),level:pr.level,ok,
        viewKind:fan[0]?fan[0].viewKind:'',skillOf:fan[0]?fan[0].skillOf:'',whence:'diagnostic'});
      saveJournal();
      LS.set('diagRun',diagOf);
      const next=document.createElement('button'); next.className='btn primary pc-nextbtn';
      const lastOf=diagOf.k===diagOf.preset.length-1;
      next.textContent=lastOf?'Посмотреть итог':'Следующая задача';
      next.onclick=()=>{ diagOf.k++;
        if(diagOf.k>=diagOf.preset.length){ journalOf().diagnostic={t:Date.now(),results:diagOf.results}; saveJournal(); LS.set('diagRun',null); diagOf=null; updatePathBadge(); }
        else LS.set('diagRun',diagOf);
        pathTab('diag'); };
      k2.append(next); next.focus();
    }});
  body.append(k2);
  body.querySelector('#dg-stop').onclick=()=>{ LS.set('diagRun',diagOf); diagOf=null; LS.set('diagRun',null); pathTab('diag'); };
  setTimeout(()=>{ const i=k2.querySelector('input'); if(i&&!isNarrow()) i.focus(); },60);
}
function diagnosticResult(d){
  const box=document.createElement('div'); box.className='dg-res';
  const advice=LEARN.diagnosticAdvice(d.results,ALL);
  const topics_=LEARN.DIAG_TOPICS.filter(id=>d.results[id]);
  const correct=topics_.filter(id=>d.results[id]==='ok').length;
  box.innerHTML=`<h3>Итог от ${new Date(d.t).toLocaleDateString('ru-RU')}: ${correct} из ${topics_.length}</h3>
    <div class="dg-grid">${topics_.map(id=>{ const r=d.results[id];
      return `<button class="dg-t ${r}" data-open="${id}"><i>${r==='ok'?'✓':r==='skip'?'—':'✗'}</i>${esc(topicById(id).title)}</button>`; }).join('')}</div>
    ${advice.begin_?`<div class="dg-advice"><b>Начните с темы «${esc(topicById(advice.begin_).title)}».</b>
       Среди провалов у неё нет проваленных предпосылок — значит, её можно чинить прямо сейчас, и она потянет за собой остальные.
       ${advice.later_.length?`<br>Потом: ${advice.later_.map(id=>esc(topicById(id).title)).join(' → ')}.`:''}
       <div class="pm-c-act"><button class="btn primary" data-open="${advice.begin_}">Открыть «${esc(topicById(advice.begin_).title)}»</button>
       <button class="btn" data-go="map">Посмотреть на карте</button></div></div>`
      :`<div class="dg-advice ok"><b>Все двенадцать — верно.</b> Основания курса держатся. Дальше — по карте или «От вопроса».</div>`}`;
  box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ closePathPanel(); openTopic(b.dataset.open); });
  const m=box.querySelector('[data-go]'); if(m) m.onclick=()=>{ path_.topic_=advice.begin_; pathTab('map'); };
  return box;
}

/* ---------------- Навыки ---------------- */
const trainer={skillOf:null,exercise_:null,seedOf:1};
function drawSkills(body){
  const log=journalOf(), fixes=LEARN.skillsToFix(log), errorCount={};
  for(const r of fixes) errorCount[r.skillOf]=r.errorCount;
  const ids=Object.keys(LEARN.SKILLS);
  if(!path_.skillOf||!LEARN.SKILLS[path_.skillOf]) path_.skillOf=(fixes[0]&&fixes[0].skillOf)||ids[0];
  body.innerHTML=`<div class="sk">
    <div class="sk-list">${ids.map(id=>{ const n=LEARN.SKILLS[id], r2=log.trainer[id];
      return `<button class="sk-i${id===path_.skillOf?' on':''}" data-sk="${id}"><span>${esc(n.name_)}</span>
        ${errorCount[id]?`<small class="warn">${plural(errorCount[id],'промах','промаха','промахов')}</small>`:r2&&r2.repaired?'<small class="ok">починен</small>':''}</button>`; }).join('')}</div>
    <div class="sk-main" id="sk-main"></div></div>`;
  body.querySelectorAll('[data-sk]').forEach(b=>b.onclick=()=>{ path_.skillOf=b.dataset.sk; trainer.exercise_=null; pathTab('skills'); });
  skillBlock(body.querySelector('#sk-main'),path_.skillOf);
}
function skillBlock(box,id){
  const n=LEARN.SKILLS[id], log=journalOf(), r=log.trainer[id]||{series:0,total:0,correct:0,repaired:0};
  // где этот промах случался: последние задачи с этим навыком
  const where=[];
  for(const zid in log.problems_){ const z=log.problems_[zid];
    for(const p of z.p) if(!p[1]&&p[4]===id){ where.push({topic_:z.topic_,t:p[0],zid}); } }
  where.sort((a,b)=>b.t-a.t);
  const technique=typeof TECHNIQUES!=='undefined'&&TECHNIQUES[n.technique];
  box.innerHTML=`<h3>${esc(n.name_)}</h3>
    <p class="sk-why">${n.gist}</p>
    <div class="sk-rule"><b>Правило</b>${n.ruleOf}</div>
    ${technique?`<button class="op-chip sk-op" data-op="${n.technique}">Приём в справочнике: ${esc(technique.name_)}</button>`:''}
    ${where.length?`<div class="sk-where"><b>Где это было у вас</b>${[...new Set(where.map(x=>x.topic_))].slice(0,5).map(id2=>{ const t=topicById(id2);
       return t?`<button class="pt-link" data-open="${id2}">${esc(t.title)}</button>`:''; }).join('')}</div>`:''}
    <div class="sk-train" id="sk-train"></div>`;
  const h=box.querySelector('.sk-op'); if(h) h.onclick=e=>{ e.stopPropagation(); openTechnique(h.dataset.op,null,h); };
  box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ closePathPanel(); openTopic(b.dataset.open); });
  const tr=box.querySelector('#sk-train');
  if(!n.exercise_){
    tr.innerHTML=`<div class="sk-no">Для этого навыка нет упражнений на числа: он чинится вниманием к условию, а не счётом.
      Вернитесь к задачам из списка выше и решите их, держа правило перед глазами.</div>`;
    return;
  }
  exercise(tr,id,r);
}
function exercise(tr,id,r){
  const n=LEARN.SKILLS[id];
  if(!trainer.exercise_||trainer.skillOf!==id){
    trainer.skillOf=id; trainer.seedOf=(Date.now()%9973)+1;
    trainer.exercise_=n.exercise_(seeded(trainer.seedOf),hasCalc()?CALC:null);
  }
  const u2=trainer.exercise_;
  const points=`<span class="sk-dots" title="Пять верных подряд — навык починен">${[0,1,2,3,4].map(k=>`<i class="${k<r.series?'on':''}"></i>`).join('')}</span>`;
  tr.innerHTML=`<div class="sk-t-h"><b>Тренажёр</b>${points}<span class="sk-stat">${r.total?`верно ${r.correct} из ${r.total}`:''}${r.repaired?' · починен '+new Date(r.repaired).toLocaleDateString('ru-RU'):''}</span></div>
    <div class="sk-q">${esc(u2.question)}</div>
    <div class="pc-ans"><input type="text" autocomplete="off" inputmode="decimal" placeholder="ответ${u2.unitOf?', '+u2.unitOf:''}">
      <button class="btn primary sk-check">Проверить</button><button class="btn sk-next">Другое</button></div>
    <div class="pc-out"></div>`;
  const inp=tr.querySelector('input'), out=tr.querySelector('.pc-out');
  let submitted=false;
  const check=()=>{
    if(submitted){ trainer.exercise_=null; exercise(tr,id,journalOf().trainer[id]||{series:0,total:0,correct:0}); return; }
    let u;
    if(hasCalc()&&u2.unitOf){ const q=CALC.problemAnswer(inp.value,u2.unitOf); if(q.error||q.dimensionOf){ out.innerHTML=`<div class="pc-v no">${esc(q.hintText||q.error||'введите число')}</div>`; return; } u=q.u; }
    else u=parseFloat(String(inp.value).replace(',','.').replace(/\s/g,''));
    if(!isFinite(u)){ out.innerHTML='<div class="pc-v no">введите число</div>'; return; }
    const ok=Math.abs(u-u2.answer)<=Math.max(Math.abs(u2.answer)*0.01,1e-9);
    const was=(journalOf().trainer[id]||{}).repaired||0;
    LEARN.recordDrill(journalOf(),id,ok); saveJournal();
    const rr2=journalOf().trainer[id];
    const repaired=rr2.repaired&&rr2.repaired!==was;
    submitted=true;
    out.innerHTML=`<div class="pc-v ${ok?'ok':'no'}">${ok?'✓ Верно':'✗ Нет'}: ${fmtNice(u2.answer).replace('.',',')} ${esc(u2.unitOf)}. ${esc(u2.explanation)}</div>`+
      (repaired?`<div class="sk-fixed">Пять подряд — навык починен. Старые промахи с ним больше не зовут в ремонт.</div>`:'');
    tr.querySelectorAll('.sk-dots i').forEach((d,k)=>d.classList.toggle('on',k<rr2.series||repaired));
    tr.querySelector('.sk-check').textContent='Дальше';
    tr.querySelector('.sk-check').focus();
    updatePathBadge();
  };
  tr.querySelector('.sk-check').onclick=check;
  inp.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter'){ e.preventDefault(); check(); } });
  tr.querySelector('.sk-next').onclick=()=>{ trainer.exercise_=null; exercise(tr,id,journalOf().trainer[id]||{series:0,total:0,correct:0}); };
  if(!isNarrow()) setTimeout(()=>inp.focus(),30);
}

/* ---------------- От вопроса ---------------- */
function drawQuestions(body){
  const sections=[...new Set(LEARN.QUESTIONS.map(v=>v.sectionOf))];
  body.innerHTML=`<div class="aq-h"><p>Не обязательно идти по программе. Выберите вопрос — откроется тема, где на него отвечают,
      и симуляция, в которой ответ можно увидеть своими руками.</p>
    <input type="search" id="aq-q" placeholder="Найти вопрос…" autocomplete="off"></div>
    <div class="aq">${sections.map(r=>`<section class="aq-s" data-r="${esc(r)}"><h4>${esc(r)}</h4>${LEARN.QUESTIONS.filter(v=>v.sectionOf===r).map(v=>
      `<button class="aq-i" data-t="${v.topic_}" data-s="${v.sim}"><span>${esc(v.question)}</span><small>${esc(topicById(v.topic_).title)} · ${esc(SIMS[v.sim].title)}</small></button>`).join('')}</section>`).join('')}</div>`;
  body.querySelectorAll('.aq-i').forEach(b=>b.onclick=()=>{
    closePathPanel(); openTopic(b.dataset.t); openSim(b.dataset.s);
    if(isNarrow()) openSimMobile();
  });
  const q=body.querySelector('#aq-q');
  q.addEventListener('keydown',e=>e.stopPropagation());
  q.oninput=()=>{ const s=q.value.trim().toLowerCase();
    body.querySelectorAll('.aq-i').forEach(b=>b.classList.toggle('hidden',!!s&&!b.textContent.toLowerCase().includes(s)));
    body.querySelectorAll('.aq-s').forEach(sec=>sec.classList.toggle('hidden',!sec.querySelector('.aq-i:not(.hidden)'))); };
}

/* ---------------- самопроверка в конспекте ---------------- */
function attachSelfCheck(pane,t){
  if(!hasPath()) return;
  pane.querySelectorAll('.qa').forEach(el=>{
    const i=+el.dataset.i, box=el.querySelector('.qa-a'); if(!box||el.querySelector('.qa-self')) return;
    const wasBefore=journalOf().questions[t.id+'#'+i];
    const d=document.createElement('div'); d.className='qa-self';
    d.innerHTML=`<span>Вы знали ответ?</span><button class="qa-y${wasBefore&&wasBefore[1]?' on':''}">Да</button><button class="qa-n${wasBefore&&!wasBefore[1]?' on':''}">Нет</button>`;
    box.after(d);
    const yes=d.querySelector('.qa-y'), no=d.querySelector('.qa-n');
    const mark_=knew=>{ LEARN.recordQuestion(journalOf(),t.id,i,knew); saveJournal();
      yes.classList.toggle('on',knew); no.classList.toggle('on',!knew); topicStrip(t); };
    yes.onclick=()=>mark_(true); no.onclick=()=>mark_(false);
  });
}

/* ---------------- перенос в файл ---------------- */
/* Прогресс из файла сливается с текущим, а не заменяет: попытки
   объединяются по времени, из двух тренажёров берётся более долгий. */
function mergeJournal(h){
  if(!hasPath()||!h) return;
  const log=journalOf(), d=LEARN.repair(h);
  for(const id in d.problems_){
    const a=log.problems_[id], b=d.problems_[id];
    if(!a){ log.problems_[id]=b; continue; }
    const all={}; for(const p of a.p.concat(b.p)) all[p[0]+':'+p[1]]=p;
    a.p=Object.keys(all).map(k=>all[k]).sort((x,y)=>x[0]-y[0]).slice(-12);
    a.isSolved=Math.max(a.isSolved||0,b.isSolved||0);
  }
  for(const k in d.questions) if(!log.questions[k]||log.questions[k][0]<d.questions[k][0]) log.questions[k]=d.questions[k];
  for(const k in d.skillsOf) log.skillsOf[k]=[...new Set((log.skillsOf[k]||[]).concat(d.skillsOf[k]))].sort((a,b)=>a-b).slice(-20);
  for(const k in d.trainer) if(!log.trainer[k]||log.trainer[k].total<d.trainer[k].total) log.trainer[k]=d.trainer[k];
  for(const k in d.topics_) if(!log.topics_[k]||log.topics_[k].lastOne<d.topics_[k].lastOne) log.topics_[k]=d.topics_[k];
  if(d.diagnostic&&(!log.diagnostic||log.diagnostic.t<d.diagnostic.t)) log.diagnostic=d.diagnostic;
  saveJournal(); updatePathBadge();
}

/* ---------------- подключение ---------------- */
function attachPath(){
  if(!hasPath()) return;
  const b=document.getElementById('btn-path'); if(b) b.onclick=()=>pathOpen()?closePathPanel():openPath();
  const m=document.getElementById('m-path'); if(m) m.onclick=()=>openPath();
  const d=document.getElementById('d-path'); if(d) d.onclick=()=>{ if(typeof drawer==='function') drawer(false); openPath(); };
  const mi=document.getElementById('mi-path'); if(mi) mi.onclick=()=>{ const pm=document.getElementById('pop-simmenu'); if(pm) pm.classList.add('hidden'); openPath(); };
  updatePathBadge();
  addEventListener('resize',()=>{ if(pathOpen()&&path_.tab==='map') pathTab('map'); });
}
