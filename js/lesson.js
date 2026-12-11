/* ===================== РЕЖИМ УРОКА =====================
   Тема как презентация: конспект разрезан на слайды по подзаголовкам,
   крупный текст слева, живая сцена справа остаётся на месте. Учителю — для
   проектора, ученику — чтобы пройти тему по шагам, не утонув в длинной
   странице. Слайды собираются из тех же полей темы, что и конспект, поэтому
   отдельно их писать не нужно.
   Клавиши: → / пробел / PgDn — дальше, ← / PgUp — назад, Home / End, Esc — выход. */
const LESSON={slides:[],i:0,on:false};
const _LESSON_LEN=900;   // знаков на слайде, дальше режем по абзацам

function topicSlides(t){
  const sl=[];
  const sec=SECTIONS.find(s=>s.topics.some(x=>x.id===t.id));
  sl.push({viewKind:'title_',html:`<div class="ls-eye">${esc(sec?sec.title:'')}${t.ch?` · глава ${esc(t.ch)}`:''}</div>
    <h1 class="ls-title">${esc(t.title)}</h1>${t.why?`<div class="ls-why">${t.why}</div>`:''}`});
  if(t.key&&t.key.length) sl.push({viewKind:'главное',h:'Главное',html:`<ul class="ls-key">${t.key.map(k=>`<li>${k}</li>`).join('')}</ul>`});
  // подробный разбор — по подзаголовкам h3; кусок без заголовка в начале — «Введение»
  if(t.theory){
    const d=document.createElement('div'); d.innerHTML=t.theory;
    let cur={h:'Введение',nodesOf:[]}; const pieces=[cur];
    for(const n of Array.from(d.childNodes)){
      if(n.nodeType===1&&/^H[34]$/.test(n.tagName)){ cur={h:n.textContent.trim(),nodesOf:[]}; pieces.push(cur); }
      else if(n.nodeType===1||(n.nodeType===3&&n.nodeValue.trim())) cur.nodesOf.push(n);
    }
    for(const k2 of pieces){
      if(!k2.nodesOf.length) continue;
      // длинный кусок режем по абзацам, чтобы влез в слайд без прокрутки
      let portion=[], length_=0, part=0;
      const submit=()=>{ if(!portion.length) return;
        sl.push({viewKind:'text_',h:k2.h+(part?' (продолжение)':''),html:portion.map(n=>n.nodeType===1?n.outerHTML:`<p>${n.nodeValue}</p>`).join('')});
        portion=[]; length_=0; part++; };
      for(const n of k2.nodesOf){
        const L=(n.textContent||'').length;
        if(length_&&length_+L>_LESSON_LEN) submit();
        portion.push(n); length_+=L;
      }
      submit();
    }
  }
  const experiment=(t.explore||[]).find(e=>e.sim&&SIMS[e.sim]);
  if(t.explore&&t.explore.length) sl.push({viewKind:'опыт',h:'Покрутите сами',sim:experiment&&experiment.sim,
    html:`<p class="ls-lead">Сначала скажите, что произойдёт, — потом проверьте на модели справа.</p>
      <ol class="ls-exp">${t.explore.map(e=>`<li><span class="exl-do">${e.do}</span><span class="exl-see">${e.see}</span>
        <button class="btn ls-rev">Показать, что будет</button></li>`).join('')}</ol>`});
  const f2=t.formulas||[];
  for(let k=0;k<f2.length;k+=3) sl.push({viewKind:'формулы',h:'Основные формулы'+(k?' (продолжение)':''),sim:f2[k].sim,
    html:f2.slice(k,k+3).map(f=>`<div class="ls-f"><div>$$${f.tex}$$</div>${f.note?`<div class="ls-fn">${f.note}</div>`:''}</div>`).join('')});
  const fk=(typeof FACTS!=='undefined'&&FACTS[t.id])||[];
  if(fk.length) sl.push({viewKind:'факты',h:'Интересные факты',
    html:fk.map(x=>`<div class="ls-fact"><b>${x.term}</b><p>${x.definition}</p></div>`).join('')});
  for(const q of (t.checks||[]).slice(0,4)) sl.push({viewKind:'question',h:'Проверьте себя',
    html:`<div class="ls-q">${q.q}</div><button class="btn primary ls-rev">Показать ответ</button><div class="ls-a">${q.a}</div>`});
  sl.push({viewKind:'конец',h:'Тема пройдена',html:`<p class="ls-lead">Закрепить — задачами: ответ в них пересчитывается под параметры модели.</p>
    <div class="ls-end">${(t.problems||[]).length?`<button class="btn primary" data-ls="problems">Перейти к задачам · ${t.problems.length}</button>`:''}
      <button class="btn" data-ls="exit">Выйти из урока</button></div>`});
  return sl;
}

function startLesson(){
  const t=S.topic;
  if(!t||t.kind==='recap'||t.id==='intro'){ toast('Откройте тему — урок собирается из её конспекта'); return; }
  LESSON.slides=topicSlides(t); LESSON.i=0; LESSON.on=true; LESSON.topic_=t.id;
  let el=document.getElementById('lesson');
  if(!el){ el=document.createElement('div'); el.id='lesson'; el.className='lesson';
    el.setAttribute('role','region'); el.setAttribute('aria-label','Урок'); el.setAttribute('aria-live','polite');
  }
  // на телефоне урок — поверх всего, и лист снизу не должен его перекрывать:
  // внутри #content у фиксированного слоя свой контекст наложения
  const parent2=isNarrow()?document.body:document.getElementById('content');
  if(el.parentNode!==parent2) parent2.appendChild(el);
  // карточки поверх конспекта уроку только мешают
  if(typeof closeTechnique==='function') closeTechnique();
  if(typeof closeTerm==='function') closeTerm();
  document.documentElement.dataset.lesson='on';
  lessonSlide(0);
  setTimeout(()=>dispatchEvent(new Event('resize')),30);
}
function endLesson(){
  if(!LESSON.on) return;
  LESSON.on=false; delete document.documentElement.dataset.lesson;
  const el=document.getElementById('lesson'); if(el) el.innerHTML='';
  setTimeout(()=>dispatchEvent(new Event('resize')),30);
}
function lessonSlide(i){
  const sl=LESSON.slides, el=document.getElementById('lesson'); if(!el||!sl.length) return;
  i=Math.max(0,Math.min(sl.length-1,i)); LESSON.i=i;
  const s=sl[i];
  el.innerHTML=`<div class="ls-top"><span class="ls-n">${i+1} / ${sl.length}</span>
      <div class="ls-bar"><i style="width:${Math.round(100*(i+1)/sl.length)}%"></i></div>
      <button class="iconbtn ls-x" title="Выйти из урока (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <article class="ls-slide ls-${s.viewKind}">${s.h?`<h2 class="ls-h">${esc(s.h)}</h2>`:''}${s.html}</article>
    <div class="ls-nav"><button class="btn ls-prev"${i?'':' disabled'}>← Назад</button>
      <span class="ls-hint">← → или пробел</span>
      <button class="btn primary ls-next"${i<sl.length-1?'':' disabled'}>Дальше →</button></div>`;
  const art=el.querySelector('.ls-slide');
  typeset(art);
  if(typeof markTerms==='function') try{ markTerms(art,LESSON.topic_); }catch(_){}
  el.querySelector('.ls-x').onclick=endLesson;
  el.querySelector('.ls-prev').onclick=()=>lessonSlide(LESSON.i-1);
  el.querySelector('.ls-next').onclick=()=>lessonSlide(LESSON.i+1);
  el.querySelectorAll('.ls-rev').forEach(b=>b.onclick=()=>{ b.parentElement.classList.add('shown'); b.remove(); });
  el.querySelectorAll('[data-ls]').forEach(b=>b.onclick=()=>{
    const whatIs=b.dataset.ls; endLesson();
    if(whatIs==='problems'){ const tb=document.querySelector('#tabs button[data-tab="problems"]'); if(tb) tb.click(); } });
  // слайд с опытом или формулами своей модели — открываем её на сцене
  if(s.sim&&SIMS[s.sim]&&(!S.sim||S.sim.id!==s.sim)) try{ openSim(s.sim); }catch(_){}
  art.scrollTop=0;
}
addEventListener('keydown',e=>{
  if(!LESSON.on) return;
  const target2=e.target; if(target2&&(target2.tagName==='INPUT'||target2.tagName==='TEXTAREA'||target2.isContentEditable)) return;
  const k=e.key; let move=0;
  if(k==='ArrowRight'||k==='PageDown'||(k===' '&&!e.shiftKey)) move=1;
  else if(k==='ArrowLeft'||k==='PageUp'||(k===' '&&e.shiftKey)) move=-1;
  else if(k==='Home'){ e.preventDefault(); e.stopPropagation(); lessonSlide(0); return; }
  else if(k==='End'){ e.preventDefault(); e.stopPropagation(); lessonSlide(LESSON.slides.length-1); return; }
  else if(k==='Escape'){ e.preventDefault(); e.stopPropagation(); endLesson(); return; }
  if(move){ e.preventDefault(); e.stopPropagation(); lessonSlide(LESSON.i+move); }
},true);
// свайп по слайду на телефоне
(function(){ let x0=null,y0=0;
  addEventListener('touchstart',e=>{ if(!LESSON.on||!e.target.closest||!e.target.closest('#lesson')) return; x0=e.touches[0].clientX; y0=e.touches[0].clientY; },{passive:true});
  addEventListener('touchend',e=>{ if(x0===null) return; const t=e.changedTouches[0], dx=t.clientX-x0, dy=t.clientY-y0; x0=null;
    if(Math.abs(dx)>60&&Math.abs(dx)>1.5*Math.abs(dy)) lessonSlide(LESSON.i+(dx<0?1:-1)); },{passive:true});
})();
