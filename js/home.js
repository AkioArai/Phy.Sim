/* =============================================================================
   ВИД РАЗДЕЛОВ, ШАПКА ТЕМЫ, ГЛАВНЫЙ ЭКРАН

   У каждого раздела курса — свой цвет и значок. Они не украшение: по ним
   видно, где вы находитесь, в дереве, на карте, в шапке темы и на главном
   экране, не читая подписей. Цвет раздела живёт рядом с акцентом, а не
   вместо него: акцент по-прежнему отмечает то, что активно.

   Как и path.js, файл грузится до app.js: на верхнем уровне — только
   объявления; всё, что трогает помощники app.js, вызывается позже.
   ============================================================================= */

/* Два оттенка на раздел: для светлой основы и для тёмной — один и тот же
   синий на белом и на почти чёрном читается по-разному. */
const SECTION_STYLE={
  intro:  {s:'#5d5294',term:'#9184d9',iconOf:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'},
  mech:   {s:'#2563eb',term:'#60a5fa',iconOf:'<path d="M3 20c2.5-9 8-13.5 16-10"/><circle cx="19.5" cy="10" r="1.8"/><path d="M3 20h18"/>'},
  thermo: {s:'#ea580c',term:'#fb923c',iconOf:'<path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>'},
  electro:{s:'#b45309',term:'#fbbf24',iconOf:'<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>'},
  em:     {s:'#7c3aed',term:'#a78bfa',iconOf:'<path d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3z"/><path d="M6 7h4M14 7h4"/>'},
  optics: {s:'#0e7490',term:'#22d3ee',iconOf:'<path d="M12 3c2.2 3 2.2 15 0 18-2.2-3-2.2-15 0-18z"/><path d="M2 8l10 4 10-4M2 16l10-4 10 4"/>'},
  rel:    {s:'#4d7c0f',term:'#a3e635',iconOf:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="M3 12h3M18 12h3"/>'},
  quantum:{s:'#be185d',term:'#f472b6',iconOf:'<circle cx="12" cy="12" r="1.7" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>'}
};
function topicSection(t){
  if(!t) return null;
  for(const s of SECTIONS) if(s.topics.some(x=>x.id===t.id)) return s;
  return null;
}
function sectionStyle(sec){ return SECTION_STYLE[sec&&sec.id]||SECTION_STYLE.intro; }
/* стиль для элемента с цветом раздела: оба оттенка, CSS выберет по теме */
function sectionCss(sec){ const v=sectionStyle(sec); return `--sec-l:${v.s};--sec-d:${v.term}`; }
function sectionIcon(sec,clOf){ return sec&&LOGOS[sec.id]?sectionLogo(sec.id,clOf||'sec-ic'):sectionDot(clOf); }

/* ---------------- шапка темы ----------------
   Полоса цвета раздела, значок и короткая сводка: сколько читать, сколько
   формул, выводов, задач и симуляций. По ней видно, большая тема или
   маленькая, до того как начнёшь листать. */
function wordsInTopic(t){
  const text_=[t.why,t.theory,(t.key||[]).join(' '),(t.explore||[]).map(e=>e.do+' '+e.see).join(' '),
    ((typeof FACTS!=='undefined'&&FACTS[t.id])||[]).map(x=>x.term+' '+x.definition).join(' ')].join(' ');
  return text_.replace(/<[^>]+>/g,' ').replace(/\$[^$]*\$/g,' x ').split(/\s+/).filter(Boolean).length;
}
/* шапка — только название и одна тихая строка под ним: раздел,
   номер темы и время чтения. Чипы со счётчиками формул, выводов и задач
   убраны: эти числа видны во вкладках и в самом тексте, а над заголовком
   они были шумом. */
function topicHeader(t){
  const ch=document.querySelector('.chead'); if(!ch) return;
  const sec=topicSection(t);
  ch.classList.add('sx'); ch.setAttribute('style',sectionCss(sec));
  const oldOne=document.getElementById('t-ic'); if(oldOne) oldOne.remove();
  let meta=document.getElementById('t-meta');
  if(!meta){ meta=document.createElement('span'); meta.id='t-meta'; meta.className='t-meta'; const sub=document.getElementById('t-sub'); if(sub) sub.appendChild(meta); }
  if(t.kind==='recap'||!(t.theory||(t.formulas||[]).length)){ meta.textContent=''; return; }
  meta.textContent=` · ${Math.max(1,Math.round(wordsInTopic(t)/170))} мин`;
}

/* ---------------- полоса чтения и «наверх» ---------------- */
function attachReading(){
  const content=document.getElementById('content'), pane=document.getElementById('pane');
  if(!content||!pane||document.getElementById('readbar')) return;
  const bar=document.createElement('div'); bar.id='readbar'; bar.className='readbar'; bar.innerHTML='<i></i>';
  content.prepend(bar);
  const up=document.createElement('button'); up.className='to-top hidden'; up.title='К началу темы';
  up.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  content.append(up);
  // прокручивается то панель (компьютер), то вся колонка (телефон)
  const scroller=()=>pane.scrollHeight>pane.clientHeight+4&&getComputedStyle(pane).overflowY!=='visible'?pane:content;
  let frame=0, prevRun=0;
  /* Шапка темы уезжает вверх, когда листаешь вниз, и возвращается от
     лёгкой прокрутки вверх — как адресная строка в мобильном браузере. На
     планшете и узком окне она занимала до трети высоты над текстом. На
     телефоне шапка и так прокручивается вместе с текстом — там не трогаем. */
  /* Шапка лежит ПОВЕРХ текста (компьютерная раскладка), а у панели сверху
     отступ ровно на её высоту. Спрятать — значит сдвинуть шапку вверх
     трансформацией: текст под ней не двигается ни на пиксель. Первая версия
     убирала шапку отрицательным отступом, и весь текст прыгал вверх на её
     высоту — открытая карточка приёма оставалась на месте и закрывала метку. */
  const header_=document.querySelector('.chead');
  const overTop=()=>document.documentElement.dataset.ui==='desktop';
  let prevHeight=-1;
  measureHeader=()=>{
    if(!header_) return;
    if(!overTop()){ if(prevHeight!==-1){ pane.style.paddingTop=''; prevHeight=-1; } return; }
    const h=Math.round(header_.getBoundingClientRect().height);
    if(h!==prevHeight){ prevHeight=h; pane.style.paddingTop=(h+18)+'px'; }
  };
  const hide=how=>{
    if(!header_) return;
    header_.classList.toggle('tuck',!!how&&overTop());
  };
  if(window.ResizeObserver&&header_){ try{ new window.ResizeObserver(()=>measureHeader()).observe(header_); }catch(_){} }
  addEventListener('resize',()=>measureHeader());
  showHeader=()=>{ prevRun=0; hide(false); measureHeader(); };
  const update=()=>{ frame=0; measureHeader();
    const elOf=scroller(), max=elOf.scrollHeight-elOf.clientHeight;
    if(elOf===pane&&prefGet('headerTuck')!==false){
      const y=elOf.scrollTop, d=y-prevRun;
      if(y<24) hide(false);
      else if(d>8&&y>80&&max>240) hide(true);
      else if(d<-14) hide(false);
      if(Math.abs(d)>8||y<24) prevRun=y;
    } else hide(false);
    const shareOf=max>40?Math.min(1,elOf.scrollTop/max):0;
    bar.firstChild.style.transform=`scaleX(${shareOf})`;
    bar.classList.toggle('hidden',max<=40);
    up.classList.toggle('hidden',elOf.scrollTop<elOf.clientHeight*1.2);
  };
  const later=()=>{ if(!frame) frame=requestAnimationFrame(update); };
  pane.addEventListener('scroll',later,{passive:true});
  content.addEventListener('scroll',later,{passive:true});
  addEventListener('resize',later);
  up.onclick=()=>{ const elOf=scroller();
    try{ elOf.scrollTo({top:0,behavior:document.documentElement.dataset.motion==='full'?'smooth':'auto'}); }catch(_){ elOf.scrollTop=0; } };
  updateReading=later;
}
let updateReading=()=>{}, showHeader=()=>{}, measureHeader=()=>{};

/* ---------------- главный экран ---------------- */
function homeOpen(){ const h=document.getElementById('home'); return !!h&&!h.classList.contains('hidden'); }
function buildHome(){
  let h=document.getElementById('home'); if(h) return h;
  h=document.createElement('section'); h.id='home'; h.className='home hidden'; h.setAttribute('aria-label','Главная');
  const body=document.querySelector('#app>.body')||document.body;
  body.append(h);
  return h;
}
function openHome(){
  const h=buildHome();
  drawHome(h);
  h.classList.remove('hidden'); h.scrollTop=0;
  document.documentElement.classList.add('home-on');
  updateNav();
  if(typeof isNarrow==='function'&&isNarrow()){
    if(typeof drawer==='function') drawer(false);
    // на телефоне сцена — экран поверх всего: главную под ней не видно
    const sp=document.getElementById('simpane');
    if(sp&&!sp.classList.contains('hidden')&&typeof closeSimMobile==='function'){ closeSimMobile(); if(typeof syncMbar==='function') syncMbar(); }
  }
  bus.emit('home');
}
function closeHome(){
  const h=document.getElementById('home'); if(!h||h.classList.contains('hidden')) return;
  h.classList.add('hidden'); document.documentElement.classList.remove('home-on');
  updateNav();
  requestAnimationFrame(()=>{ try{ resize(); }catch(_){} });
  bus.emit('home-close');
}
/* ---------------- задача дня ----------------
   Одна задача в день — из тем, к которым вы готовы («фронт» модели ученика),
   а если путь не начат — из всего курса. Решается в своей теме: условие
   привязано к параметрам симуляции. */
function problemOfDay(stateOf){
  const d=Math.floor(Date.now()/864e5);
  let topics_=ALL.filter(t=>t.kind!=='recap'&&t.id!=='intro'&&(t.problems||[]).length);
  const front=stateOf&&stateOf.front?topics_.filter(t=>stateOf.front.includes(t.id)):[];
  if(front.length) topics_=front;
  if(!topics_.length) return null;
  const t=topics_[(d*31)%topics_.length];
  const easy=t.problems.map((p,i)=>({p,i})).filter(x=>(x.p.level||1)<=3);
  const x=(easy.length?easy:t.problems.map((p,i)=>({p,i})))[(d*17)%(easy.length||t.problems.length)];
  return {t,pr:x.p,i:x.i};
}
function openProblem(topic_,i){
  openTopic(topic_); closeHome();
  const b=document.querySelector('#tabs button[data-tab="problems"]'); if(b) b.click();
  setTimeout(()=>{ const el=document.querySelector(`#pane .problem[data-i="${i}"]`); if(!el) return;
    try{ el.scrollIntoView({block:'center',behavior:'smooth'}); }catch(_){ el.scrollIntoView(); }
    el.classList.add('flash'); setTimeout(()=>el.classList.remove('flash'),2200);
    const inp=el.querySelector('input'); if(inp&&!(typeof isNarrow==='function'&&isNarrow())) setTimeout(()=>inp.focus({preventScroll:true}),400); },160);
}

/* ---------------- значки разделов ----------------
   Пока у разделов нет своих логотипов, вместо значка — простой знак цвета
   раздела: квадратик на карточке главной и точка в оглавлении. Логотипы
   автор нарисует сам. Чтобы поставить логотип, положите в ЛОГО[id раздела]
   SVG-разметку на сетке 24×24 (линии stroke="currentColor") — и он
   появится и на главной, и в оглавлении, без других правок. */
const LOGOS={};
function sectionLogo(id,clOf){ const r=LOGOS[id];
  if(r) return `<svg class="${clOf||'sec-logo'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${r}</svg>`;
  return `<svg class="${clOf||'sec-logo'} sec-mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" stroke="none"/></svg>`; }
function sectionDot(clOf){ return `<svg class="${clOf||'sec-ic'} sec-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/></svg>`; }

/* ---------------- веер хаоса: рисунок на главной ----------------
   Полсотни двойных маятников отпущены почти одинаково: начальные углы
   различаются на стотысячные доли градуса. Первые секунды они движутся как
   один, затем расходятся веером. Законы движения точные, начальные условия
   почти одинаковые — а будущее непредсказуемо: так выглядит хаос.

   Уравнения — для двух одинаковых грузов на одинаковых невесомых стержнях
   (лагранжиан, приведённый к двум уравнениям для θ₁, θ₂); интегрирование —
   Рунге — Кутта 4-го порядка шагом 1/480 с. Касание поднимает маятники в
   точку касания и отпускает заново; через 28 секунд они начинают сами.
   Без анимации — один кадр уже разошедшегося веера. */
const FAN={N:48, scatter:1.7e-7, g:9.8, L:1};      // 1.7·10⁻⁷ рад ≈ 10⁻⁵ градуса между соседями
function fanAccelerations(θ1,θ2,ω1,ω2){
  const g=FAN.g, L=FAN.L, d=θ1-θ2, c=Math.cos(d), s=Math.sin(d), sign=3-Math.cos(2*d);
  const α1=(-3*g*Math.sin(θ1)-g*Math.sin(θ1-2*θ2)-2*s*(ω2*ω2*L+ω1*ω1*L*c))/(L*sign);
  const α2=(2*s*(2*ω1*ω1*L+2*g*Math.cos(θ1)+ω2*ω2*L*c))/(L*sign);
  return [α1,α2];
}
function fanStep(q,h){                         // q = [θ1, θ2, ω1, ω2]
  const f=y=>{ const a=fanAccelerations(y[0],y[1],y[2],y[3]); return [y[2],y[3],a[0],a[1]]; };
  const k1=f(q), y2=q.map((v,i)=>v+h/2*k1[i]), k2=f(y2), y3=q.map((v,i)=>v+h/2*k2[i]), k3=f(y3),
        y4=q.map((v,i)=>v+h*k3[i]), k4=f(y4);
  for(let i=0;i<4;i++) q[i]+=h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]);
}
function homeFan(cv){
  if(!cv||cv._alive) return; cv._alive=true;
  const ctx=cv.getContext('2d');
  // подвес справа, если слева на рисунке лежит текст
  const fanX=()=>W>=640?0.74:0.5;
  let W=0,H=0,pendulums=[],time=0,colors=null,th0_=null,frameCount=0;
  const launch=(θ1,θ2)=>{ time=0;
    pendulums=Array.from({length:FAN.N},(_,i)=>({q:[θ1+i*FAN.scatter,θ2,0,0],traceOf:[]})); };
  const randomly=()=>{ const r=Math.random; launch(Math.PI*(0.55+0.2*r()),Math.PI*(0.5+0.35*r())); };
  launch(Math.PI*0.62,Math.PI*0.7);
  const darkTheme=()=>document.documentElement.dataset.theme==='dark';
  const color_=(name_,reserve)=>{ const x=getComputedStyle(document.documentElement).getPropertyValue(name_).trim(), m=x.match(/^#([0-9a-f]{6})$/i);
    return m?[0,2,4].map(i=>parseInt(m[1].substr(i,2),16)):reserve; };
  const sizeOf=()=>{ const w=cv.clientWidth,h=cv.clientHeight; if(!w||!h) return false;
    if(w!==W||h!==H){ W=w; H=h; const dpr=Math.min(devicePixelRatio||1,2); cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
    return true; };
  const advance=dt=>{ const n=Math.max(1,Math.round(dt*480)), h=dt/n;
    for(const m of pendulums) for(let k=0;k<n;k++) fanStep(m.q,h);
    time+=dt; };
  // касание: поднять маятники в точку касания и отпустить
  cv.addEventListener('pointerdown',e=>{ const r=cv.getBoundingClientRect(), x=e.clientX-r.left-W*fanX(), y=e.clientY-r.top-H*0.5;
    const θ=Math.atan2(x,y); launch(θ,θ+0.0001); },{passive:true});
  const draw_=()=>{
    if(!colors||th0_!==darkTheme()){ th0_=darkTheme(); colors={bg:color_('--hero-bg',[243,241,234]),aa_:color_('--accent',[35,70,200]),bb_:color_('--danger',[194,59,34]),hOf:color_('--ink',[28,27,24])}; }
    const dpr=cv.width/W; ctx.setTransform(dpr,0,0,dpr,0,0);
    const f=colors.bg; ctx.fillStyle=`rgb(${f[0]},${f[1]},${f[2]})`; ctx.fillRect(0,0,W,H);
    const ox=W*fanX(), oy=H*0.5, L=Math.min(H*0.235,W*0.2), N=pendulums.length;
    const mixOf=k=>colors.aa_.map((v,i)=>Math.round(v+(colors.bb_[i]-v)*k));
    // насколько веер раскрылся: пока маятники идут вместе, стержни плотные;
    // когда разошлись — стержни бледнеют, и рисунок держат следы концов
    const f2=pendulums.map(m=>m.q[1]), avg=f2.reduce((a,b)=>a+b,0)/N, expanded=Math.min(1,Math.sqrt(f2.reduce((a,b)=>a+(b-avg)*(b-avg),0)/N)/1.2);
    const alphaRod=0.5-0.36*expanded, alphaTrace=0.1+0.12*expanded;
    // следы концов — тонкие ленты
    ctx.lineWidth=1;
    pendulums.forEach((m,i)=>{ const c=mixOf(i/(N-1)); if(m.traceOf.length<2) return;
      ctx.strokeStyle=`rgba(${c[0]},${c[1]},${c[2]},${alphaTrace.toFixed(3)})`; ctx.beginPath();
      m.traceOf.forEach(([x,y],k)=>k?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); });
    // стержни — веер
    pendulums.forEach((m,i)=>{ const [θ1,θ2]=m.q, c=mixOf(i/(N-1));
      const x1=ox+L*Math.sin(θ1), y1=oy+L*Math.cos(θ1), x2=x1+L*Math.sin(θ2), y2=y1+L*Math.cos(θ2);
      ctx.strokeStyle=`rgba(${c[0]},${c[1]},${c[2]},${alphaRod.toFixed(3)})`; ctx.lineWidth=1.2;
      ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      ctx.fillStyle=`rgb(${c[0]},${c[1]},${c[2]})`; ctx.beginPath(); ctx.arc(x2,y2,1.8,0,7); ctx.fill();
      m.traceOf.push([x2,y2]); if(m.traceOf.length>48) m.traceOf.shift(); });
    const h=colors.hOf; ctx.fillStyle=`rgb(${h[0]},${h[1]},${h[2]})`; ctx.beginPath(); ctx.arc(ox,oy,3,0,7); ctx.fill();
  };
  let prevRun=performance.now();
  const cycleOf=now=>{
    if(!document.body.contains(cv)||!homeOpen()){ cv._alive=false; return; }
    const dt=Math.min(0.033,(now-prevRun)/1000); prevRun=now;
    if(document.visibilityState==='visible'&&sizeOf()){
      if(document.documentElement.dataset.motion==='full'){ advance(dt); draw_(); if(time>28) randomly(); }
      else if(frameCount<1||th0_!==darkTheme()){ if(!frameCount) for(let k=0;k<12*60;k++) advance(1/60); for(const m of pendulums) m.traceOf=[]; draw_(); frameCount++; }
    }
    requestAnimationFrame(cycleOf);
  };
  requestAnimationFrame(cycleOf);
}

/* ---------------- главная ----------------
   Сверху шапка во всю ширину: живой веер маятников, поверх слева — куда
   продолжить и три числа. Ниже курс нумерованным списком разделов: прогресс
   и тема, с которой откроется раздел. Внизу задача дня и «Мой путь». Никаких номеров выпуска, подписей к рисункам
   и кнопок, которые уже есть в верхней панели (поиск, мастерская). */
const SECTION_ART={
  mech:'<path d="M5 41h38"/><path d="M8 41C13 15 30 9 38 33" stroke-dasharray="3 4"/><circle cx="38" cy="33" r="4" class="f"/>',
  thermo:'<path d="M20 29V10a4 4 0 0 1 8 0v19"/><circle cx="24" cy="35" r="7"/><circle cx="24" cy="35" r="3" class="f"/><path d="M24 32V17M32 13h5M32 19h5M32 25h5"/>',
  electro:'<circle cx="13" cy="24" r="6"/><path d="M10 24h6M13 21v6"/><circle cx="35" cy="24" r="6"/><path d="M32 24h6"/><path d="M19 21c4-4 6-4 10 0M19 27c4 4 6 4 10 0M18 16c5-8 7-8 12 0M18 32c5 8 7 8 12 0"/>',
  em:'<path d="M14 8v16a10 10 0 0 0 20 0V8"/><path d="M10 8h8M30 8h8"/><path d="M14 13h-4M38 13h-4" class="t"/><path d="M8 40h32" stroke-dasharray="2 3"/>',
  optics:'<path d="M24 7c5 6 5 28 0 34c-5-6-5-28 0-34z"/><path d="M4 16h20l19 8M4 32h20l19-8"/><circle cx="43" cy="24" r="1.6" class="f"/>',
  rel:'<path d="M24 5v38M6 24h36"/><path d="M8 8l32 32M40 8L8 40" stroke-dasharray="3 3"/><path d="M14 43c6-8 6-14 10-19s4-11 10-19"/>',
  quantum:'<path d="M4 34h7c2 0 3-7 5-7s3 14 5 14 3-20 4-20 3 20 4 20 3-14 5-14 3 7 5 7h5"/><circle cx="24" cy="11" r="3" class="f"/><path d="M14 11a10 4 0 1 0 20 0a10 4 0 1 0-20 0"/>'
};
function sectionArt(id){ const d=SECTION_ART[id]; return d?`<svg class="h13-art" viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`:''; }
/* Главная — карта курса, а не рекламный баннер. Сверху одна строка
   «где вы остановились» и инструменты, которыми пользуются чаще всего.
   Ниже — схема курса, как схема метро: раздел — линия своего цвета, тема —
   станция; пройденные станции закрашены, текущая обведена. Любая станция
   открывает свою тему одним касанием. Внизу — задача дня и «Мой путь».
   Ни счётчиков «94 симуляции», ни «Начните здесь», ни картинки ради картинки. */
function drawHome(h){
  const stateOf=(typeof hasPath==='function'&&hasPath())?pathState():null;
  const last_=LS.get('lastTopic',null), tLast=last_&&last_!=='intro'?ALL.find(t=>t.id===last_):null;
  const sectionTopics=sec=>sec.topics.filter(t=>t.kind!=='recap'&&t.id!=='intro');
  const status2=id=>stateOf&&stateOf.topics_[id]||null;
  const mastered=id=>{ const x=status2(id); return !!x&&(x.status==='done'||x.status==='due'); };
  const seen=new Set((S.recent||[]).concat(LS.get('recent',[])||[]));
  const first=ALL.find(t=>t.id==='mech.1d')||ALL[1];
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const arrow=ic('<path d="M5 12h14M13 6l6 6-6 6"/>');
  const cur=tLast||first, curSec=topicSection(cur), curStatus=status2(cur.id);
  const pct=curStatus?Math.round(curStatus.mastery*100):0;
  const nextIn=sec=>{ const ts=sectionTopics(sec); return (stateOf&&ts.find(x=>!mastered(x.id)))||ts[0]; };
  const log=stateOf?journalOf():null;
  // ---- верх: где вы остановились
  const top=`<section class="h13-top">
      <div class="h13-cont sx" style="${sectionCss(curSec)}">
        <div class="h13-k">${tLast?'Вы остановились на теме':'Первая тема курса'}</div>
        <button class="h13-title" data-topic="${cur.id}"><span>${esc(cur.title)}</span>${arrow}</button>
        <div class="h13-meta">${esc(curSec?curSec.title:'')}${(cur.problems||[]).length?` · ${plural(cur.problems.length,'задача','задачи','задач')}`:''}
          ${curStatus&&curStatus.status!=='new'?`<span class="h13-bar"><i style="width:${pct}%"></i></span> ${pct} %`:''}</div>
        ${tLast?'':'<button class="h13-link" data-topic="intro">Сначала прочитать, как устроено пособие</button>'}
      </div>
      <div class="h13-tools">
        <button class="h13-tool" id="hm-board">${ic('<path d="M4 19l4-1 10-10-3-3L5 15z"/><path d="M13 7l3 3"/><circle cx="18.5" cy="18.5" r="2.5"/>')}<b>Доска</b><small>нарисуйте задачу — она оживёт</small></button>
        <button class="h13-tool" id="hm-calc">${ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h2M12 18h4"/>')}<b>Вычислитель</b><small>с единицами и погрешностью</small></button>
        <button class="h13-tool" id="hm-path">${ic('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h5a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h5"/>')}<b>Мой путь</b><small>${stateOf?'что повторить сегодня':'диагностика за 20 минут'}</small></button>
      </div>
    </section>`;
  // ---- карта курса
  const lines=SECTIONS.filter(s=>s.id!=='intro').map(sec=>{
    const ts=sectionTopics(sec), n=stateOf?ts.filter(t=>mastered(t.id)).length:0;
    const stops=ts.map(t=>{ const st=t.id===cur.id?'cur':mastered(t.id)?'done':seen.has(t.id)?'seen':'';
      return `<li><button class="h13-stop ${st}" data-topic="${t.id}" title="${esc(t.title)}"><i></i><span>${esc(t.title)}</span></button></li>`; }).join('');
    return `<div class="h13-line sx" style="${sectionCss(sec)}">
        <button class="h13-sname" data-sec="${sec.id}">${sectionArt(sec.id)}<span><b>${esc(sec.title)}</b><small>${n?`${n} из ${ts.length}`:plural(ts.length,'тема','темы','тем')}</small></span></button>
        <ol class="h13-stops" style="--n:${ts.length}">${stops}</ol>
      </div>`; }).join('');
  const legend=`<span class="h13-leg"><i class="cur"></i>сейчас <i class="done"></i>освоено <i class="seen"></i>открывали <i></i>впереди</span>`;
  // ---- низ: задача дня и путь
  const pod=problemOfDay(stateOf);
  const task=pod?`<section class="h13-card">
      <div class="h13-k">Задача дня · ${esc(pod.t.title)}</div>
      <div class="hm4-stmt">${pod.pr.statement}</div>
      <button class="btn" id="hm-task-go" data-t="${pod.t.id}" data-i="${pod.i}">Решить${arrow}</button>
    </section>`:'';
  let path_='';
  if(stateOf){
    const fixes=LEARN.skillsToFix(log), empty=!Object.keys(log.problems_).length&&!log.diagnostic;
    path_=empty
      ? `<section class="h13-card"><div class="h13-k">Мой путь</div><p class="h13-big">Диагностика</p><p>12 задач, около 20 минут — покажут, с какой темы начать.</p><button class="btn" data-path="diag">Пройти${arrow}</button></section>`
      : `<section class="h13-card"><div class="h13-k">Мой путь</div><p class="h13-big">${plural(stateOf.review.length,'тема','темы','тем')} пора повторить</p><p>${fixes.length?`Навыков починить: ${fixes.length}`:'Навыки в порядке'}</p><button class="btn" data-path="today">Открыть${arrow}</button></section>`;
  }
  h.innerHTML=`<div class="hm hm13">
    <div class="h13-page">
      <h1 class="sr-only">Phy.Sim — главная</h1>
      ${top}
      <section class="h13-map" aria-label="Карта курса">
        <div class="h13-h"><h2>Карта курса</h2>${legend}</div>
        ${lines}
      </section>
      ${task||path_?`<div class="h13-row">${task}${path_}</div>`:''}
    </div>
  </div>`;
  h.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>{ openTopic(b.dataset.topic); closeHome(); });
  h.querySelectorAll('[data-sec]').forEach(b=>b.onclick=()=>{
    const sec=SECTIONS.find(s=>s.id===b.dataset.sec), t=nextIn(sec);
    if(S.open&&!S.open.includes(sec.id)){ S.open.push(sec.id); LS.set('open',S.open); }
    openTopic(t.id); closeHome();
  });
  h.querySelectorAll('[data-path]').forEach(b=>b.onclick=()=>openPath(b.dataset.path));
  const tg=h.querySelector('#hm-task-go'); if(tg) tg.onclick=()=>openProblem(pod.t.id,pod.i);
  const hb=h.querySelector('#hm-board'); if(hb) hb.onclick=()=>{ if(typeof openBoard==='function') openBoard(); };
  const hc=h.querySelector('#hm-calc'); if(hc) hc.onclick=()=>{ if(typeof openCalc==='function') openCalc(); };
  const hp=h.querySelector('#hm-path'); if(hp) hp.onclick=()=>{ if(typeof openPath==='function') openPath(stateOf?'today':'diag'); };
  const stt=h.querySelector('.hm4-stmt'); if(stt&&typeof typeset==='function') try{ typeset(stt); }catch(_){}
}
function attachHome(){
  buildHome();
  const b=document.getElementById('btn-home'); if(b) b.onclick=()=>homeOpen()?closeHome():openHome();
  const logo=document.getElementById('tbrand'); if(logo) logo.onclick=()=>openHome();
  const m=document.getElementById('m-home'); if(m) m.onclick=()=>openHome();
  const d=document.querySelector('.drawer-foot .brand'); if(d){ d.style.cursor='pointer'; d.onclick=()=>openHome(); }
  // кнопки, открывающие список тем или сцену, уводят с главной
  document.addEventListener('click',e=>{
    if(!homeOpen()) return;
    if(e.target.closest&&e.target.closest('#tab-topics,#tab-search,#tab-marks,#btn-simhide,#btn-simfull,#m-opensim,#btn-rail')) closeHome();
  },true);
  // «Курс» — это ещё и «покажи список тем», если он был спрятан
  const course=document.getElementById('tab-topics');
  if(course) course.addEventListener('click',()=>{ if(typeof pathOpen==='function'&&pathOpen()) closePathPanel();
    const sb=document.getElementById('sidebar'); if(sb&&sb.classList.contains('hidden')&&!(typeof isNarrow==='function'&&isNarrow())) toggleSidebar(false);
    updateNav(); });
  const rd=document.getElementById('btn-reading'); if(rd) rd.onclick=()=>readingMode();
  updateNav();
  attachReading();
}

/* ---------------- навигация верхней панели ----------------
   Три места, где можно быть: Главная, Курс (конспект и модель), Мой путь.
   Подсвечено то, где вы сейчас; класс `cur`, а не `on`: `on` у «Курса»
   исторически значит «в боковой панели — дерево тем, а не закладки». */
function updateNav(){
  const homeView=homeOpen(), path_=typeof pathOpen==='function'&&pathOpen();
  const b=(id,how)=>{ const e=document.getElementById(id); if(e){ e.classList.toggle('cur',how); e.setAttribute('aria-current',how?'page':'false'); } };
  b('btn-home',homeView&&!path_); b('tab-topics',!homeView&&!path_); b('btn-path',path_);
  const m=document.getElementById('m-home'); if(m) m.classList.toggle('on',homeView);
}
/* ---------------- режим чтения ----------------
   Одной кнопкой: убрать сцену и список тем, оставить текст по центру.
   Второе нажатие возвращает ровно то, что было открыто до него. */
let reading_=null;
function readingMode(on){
  if(on===undefined) on=!reading_;
  const sim=document.getElementById('simpane'), sb=document.getElementById('sidebar');
  if(on&&!reading_){
    reading_={scene_:sim&&!sim.classList.contains('hidden'), topics_:sb&&!sb.classList.contains('hidden')};
    if(reading_.scene_) document.getElementById('btn-simhide').click();
    if(reading_.topics_) toggleSidebar(true);
    toast('Режим чтения — та же кнопка вернёт сцену и список тем');
  } else if(!on&&reading_){
    const wasBefore=reading_; reading_=null;
    if(wasBefore.scene_&&sim&&sim.classList.contains('hidden')) document.getElementById('btn-simhide').click();
    if(wasBefore.topics_) toggleSidebar(false);
  }
  document.documentElement.classList.toggle('reading',!!reading_);
  const btn=document.getElementById('btn-reading'); if(btn) btn.classList.toggle('on',!!reading_);
  requestAnimationFrame(()=>{ try{ resize(); }catch(_){} });
}
