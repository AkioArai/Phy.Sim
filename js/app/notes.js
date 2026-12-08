'use strict';
/* ======================== ЗАМЕТКИ-КАРТОЧКИ ========================
   Прежняя заметка была пометкой на холсте: точка с текстом в мировых
   координатах. Она уезжала вместе со сценой при панораме, правилась только
   через диалог «введите текст», стиралась случайным мазком резинки и не
   умела ничего, кроме одной строки.

   Теперь это карточка в ЭКРАННЫХ координатах — как панель показателей, но
   своя у каждого опыта. Заголовок виден всегда, тело раскрывается щелчком,
   размер меняется за уголок. Резинка её не трогает в принципе: карточки
   больше не лежат в annos.

   Положение храним долей от размера сцены, а не пикселями: иначе при смене
   размера окна или повороте телефона карточки оказывались бы за краем.

   Старые пометки типа note продолжают рисоваться на холсте как раньше. */
const NOTES_KEY='notes';
function notesList(a){ if(a&&!a.notes) a.notes=[]; return a?a.notes:[]; }
/* Заметка из хранилища или из файла: поля приводим к ожидаемому виду.
   Файл мог прийти с чужого устройства или быть поправлен руками — без этого
   карточка без x вставала в NaN, а сохранённое «правится» открывало её
   после перезапуска сразу в режиме правки. */
function cleanNote(n){
  n=n&&typeof n==='object'?n:{};
  const num=(v,d)=>typeof v==='number'&&isFinite(v)?v:d;
  return {id:typeof n.id==='string'&&n.id?n.id:newId(),
    x:clamp(num(n.x,0.1),0,1), y:clamp(num(n.y,0.1),0,1),
    w:clamp(num(n.w,230),150,700), h:clamp(num(n.h,175),80,700),
    title:String(n.title||'').slice(0,200), text:String(n.text||'').slice(0,20000),
    open:n.open!==false, tucked:!!n.tucked, links:Array.isArray(n.links)?n.links.filter(x=>typeof x==='string'):[],
    edit:false};
}
function loadNotes(a,id){
  const all=LS.get(NOTES_KEY,{})||{};
  a.notes=Array.isArray(all[id])?all[id].map(cleanNote):[];
}
function saveNotes(){
  const a=A(); if(!a||!S.active) return;
  const all=LS.get(NOTES_KEY,{})||{};
  // «правится» и «какая связанная открыта» — состояние экрана, не заметки
  if(a.notes&&a.notes.length) all[S.active]=a.notes.map(n=>{ const c=Object.assign({},n); delete c.edit; delete c.display_; return c; });
  else delete all[S.active];
  LS.set(NOTES_KEY,all);
}
let noteCount=0;
const newId=()=>'n'+(Date.now().toString(36))+(++noteCount).toString(36);

/* Разметка тела: «#» — чуть крупнее, «##» — совсем крупно. Порядок именно
   такой, как просили; в обычном маркдауне он обратный, поэтому подсказка в
   редакторе говорит об этом прямо. */
function noteToHTML(text){
  return String(text||'').split('\n').map(s=>{
    const t=s.trim();
    if(!t) return '<p>&nbsp;</p>';
    if(t.startsWith('##')) return `<p class="h2">${esc(t.slice(2).trim())}</p>`;
    if(t.startsWith('#'))  return `<p class="h1">${esc(t.slice(1).trim())}</p>`;
    return `<p>${esc(t)}</p>`;
  }).join('');
}
function newNote(px,py){
  const a=A(); if(!a) return;
  const W=Math.max(1,CW), H=Math.max(1,CH);
  const n={id:newId(), x:clamp((px-110)/W,0,1), y:clamp((py-20)/H,0,1),
           w:isNarrow()?250:230, h:175, title:'', text:'', open:true, tucked:false, links:[], edit:true};
  notesList(a).push(n);
  saveNotes(); renderNotes();
  // сразу в правку: карточку заводят, чтобы что-то написать
  setTimeout(()=>{ const t=document.querySelector(`.ncard[data-id="${n.id}"] .nc-ti`); if(t) t.focus(); },30);
}
function noteById(a,id){ return notesList(a).find(n=>n.id===id); }
function removeNote(a,id){
  a.notes=notesList(a).filter(n=>n.id!==id);
  for(const n of a.notes) n.links=(n.links||[]).filter(x=>x!==id);
  saveNotes(); renderNotes();
}
/* Связывание: точка в центре каждой карточки. Щелчок по чужой — связать
   или развязать, по своей — выйти из режима. */
let linkFrom=null;
function enableLink(id){
  linkFrom = linkFrom===id ? null : id;
  document.querySelector('#notelayer').classList.toggle('linking',!!linkFrom);
  renderNotes();
  if(linkFrom) toast('Нажмите кружок в середине другой карточки — свяжет или развяжет');
}
function toggleLink(a,from,whereTo){
  if(from===whereTo){ enableLink(null); return; }
  const n1=noteById(a,from), n2=noteById(a,whereTo); if(!n1||!n2) return;
  n1.links=n1.links||[]; n2.links=n2.links||[];
  const wasBefore=n1.links.includes(whereTo);
  if(wasBefore){ n1.links=n1.links.filter(x=>x!==whereTo); n2.links=n2.links.filter(x=>x!==from); toast('Связь убрана'); }
  else { n1.links.push(whereTo); n2.links.push(from); toast('Связано: '+n1.title+' ↔ '+n2.title); }
  saveNotes(); renderNotes();
}

function renderNotes(){
  const layer_=$('#notelayer'); if(!layer_) return;
  const a=A();
  /* Слой пересобирается целиком — и на каждом пересчёте раскладки тоже.
     Если в этот момент в карточке что-то печатали, узел с фокусом исчезал
     вместе со всеми, и набор молча уходил в никуда. Поэтому запоминаем, где
     стоял курсор, и возвращаем его после сборки. */
  let focus_=null;
  { const e=document.activeElement, k=e&&e.closest&&e.closest('.ncard');
    if(k&&(e.classList.contains('nc-ti')||e.tagName==='TEXTAREA'))
      focus_={id:k.dataset.id, fieldOf:e.classList.contains('nc-ti')?'.nc-ti':'textarea',
             s:e.selectionStart, e2:e.selectionEnd}; }
  [...layer_.querySelectorAll('.ncard')].forEach(e=>e.remove());
  if(!a){ drawLinks(); return; }
  const W=Math.max(1,CW), H=Math.max(1,CH);
  for(const n of notesList(a)){
    const el=document.createElement('div');
    el.className='ncard'+(n.open===false?' closed':'')+(n.tucked?' tucked':'')+(linkFrom===n.id?' sel':'');
    el.dataset.id=n.id;
    /* Карточка целиком в пределах сцены: доля от ширины сама по себе не
       держит правый край — после сужения окна или поворота телефона
       карточка у края уезжала за сцену и доставалась только прокруткой. */
    const widthOf=n.tucked?150:Math.min(n.w||230,W), height2=n.tucked||n.open===false?40:Math.min(n.h||150,H);
    el.style.left=Math.round(clamp(clamp(n.x,0,1)*W,0,Math.max(0,W-widthOf)))+'px';
    el.style.top=Math.round(clamp(clamp(n.y,0,1)*H,0,Math.max(0,H-height2)))+'px';
    if(!n.tucked){ el.style.width=widthOf+'px'; if(n.open!==false) el.style.height=height2+'px'; }

    const display_=n.display_&&noteById(a,n.display_)?n.display_:null;   // какая связанная открыта внутри
    const cur=display_?noteById(a,display_):n;

    const header_=document.createElement('div'); header_.className='nc-head';
    header_.innerHTML=
      `<button class="nc-b nc-chev" title="Свернуть/раскрыть">▾</button>`+
      `<span class="nc-t"></span>`+
      (n.tucked?'':
        `<button class="nc-b act-edit" title="Править текст">✎</button>`+
        `<button class="nc-b act-link" title="Связать с другой заметкой">⚯</button>`+
        `<button class="nc-b act-tuck" title="Убрать в ярлычок">–</button>`+
        `<button class="nc-b del act-del" title="Удалить заметку">✕</button>`);
    header_.querySelector('.nc-t').textContent=cur.title||'Заметка';
    el.appendChild(header_);

    const body_=document.createElement('div'); body_.className='nc-body';
    if(n.edit&&!display_){
      /* Заголовок правится тут же, отдельной строкой: он виден всегда, в том
         числе у свёрнутой карточки, и искать для него двойной щелчок по
         шапке — лишняя загадка. */
      const ti=document.createElement('input');
      ti.className='nc-ti'; ti.value=n.title||''; ti.placeholder='Заголовок';
      ti.onkeydown=e=>{ e.stopPropagation();
        if(e.key==='Enter'){ e.preventDefault(); const t=el.querySelector('textarea'); if(t) t.focus(); }
        if(e.key==='Escape'){ n.edit=false; saveNotes(); renderNotes(); } };
      ti.oninput=()=>{ n.title=ti.value; header_.querySelector('.nc-t').textContent=ti.value||'Заметка'; };
      ti.onchange=()=>saveNotes();
      body_.appendChild(ti);
      const ta=document.createElement('textarea');
      ta.value=n.text||'';
      ta.placeholder='Текст заметки.\n# строка чуть крупнее\n## строка совсем крупная';
      ta.onkeydown=e=>{ e.stopPropagation();
        if(e.key==='Escape'){ n.edit=false; saveNotes(); renderNotes(); } };
      /* Текст сохраняем по ходу набора (с паузой), а не только при уходе:
         закрыли вкладку посреди фразы — фраза осталась. */
      let pause=0;
      ta.oninput=()=>{ n.text=ta.value; clearTimeout(pause); pause=setTimeout(saveNotes,600); };
      ta.onfocus=()=>{ n.title=ti.value; };
      body_.appendChild(ta);
      const hintText=document.createElement('div'); hintText.className='nc-hint';
      hintText.textContent='# — крупнее, ## — совсем крупно';
      body_.appendChild(hintText);
    } else {
      body_.innerHTML=noteToHTML(cur.text)||'<p style="color:var(--ink-3)">Пусто. Нажмите ✎, чтобы написать.</p>';
    }
    el.appendChild(body_);

    /* Связанные заметки читаются прямо здесь: полоска снизу переключает
       содержимое карточки, не открывая вторую поверх сцены. */
    const links2=(n.links||[]).filter(id=>noteById(a,id));
    if(links2.length&&!n.tucked){
      const pg=document.createElement('div'); pg.className='nc-pager';
      if(display_){
        const b=document.createElement('button'); b.className='nc-back'; b.textContent='← назад';
        b.onclick=()=>{ n.display_=null; renderNotes(); };
        pg.appendChild(b);
      }
      for(const id of links2){
        const m=noteById(a,id);
        const b=document.createElement('button');
        b.className='nc-p'+(display_===id?' on':''); b.textContent=m.title||'Заметка';
        b.onclick=()=>{ n.display_ = n.display_===id ? null : id; n.edit=false; renderNotes(); };
        pg.appendChild(b);
      }
      el.appendChild(pg);
    }

    if(!n.tucked&&n.open!==false){
      const grip=document.createElement('div'); grip.className='nc-grip'; grip.title='Потяните — изменится размер';
      el.appendChild(grip);
      dragSize(grip,n,el);
    }
    const point=document.createElement('button');
    point.className='nc-dot'+(linkFrom===n.id?' from':'');
    point.textContent=linkFrom===n.id?'●':'○';
    point.title=linkFrom===n.id?'Это начало связи':'Связать с началом';
    point.onclick=e=>{ e.stopPropagation();
      if(!linkFrom) enableLink(n.id); else toggleLink(a,linkFrom,n.id); };
    el.appendChild(point);

    // действия шапки
    header_.querySelector('.nc-chev').onclick=e=>{ e.stopPropagation();
      n.open=n.open===false; n.edit=false; saveNotes(); renderNotes(); };
    const btnOf=s=>header_.querySelector(s);
    if(btnOf('.act-edit')) btnOf('.act-edit').onclick=e=>{ e.stopPropagation();
      n.display_=null; n.open=true; n.edit=!n.edit; renderNotes();
      if(n.edit) setTimeout(()=>{ const t=el.querySelector('.nc-ti'); if(t) t.focus(); },20); };
    if(btnOf('.act-link')) btnOf('.act-link').onclick=e=>{ e.stopPropagation(); enableLink(n.id); };
    if(btnOf('.act-tuck')) btnOf('.act-tuck').onclick=e=>{ e.stopPropagation();
      n.tucked=true; n.edit=false; saveNotes(); renderNotes(); toast('Заметка убрана в ярлычок — нажмите на него, чтобы вернуть'); };
    if(btnOf('.act-del')) btnOf('.act-del').onclick=e=>{ e.stopPropagation();
      askConfirm(`Удалить заметку «${n.title||'Заметка'}»? Это не отменить.`,
        ()=>removeNote(a,n.id),'Удаление заметки'); };
    if(n.tucked) header_.ondblclick=()=>{ n.tucked=false; saveNotes(); renderNotes(); };
    // заголовок правится двойным щелчком по нему
    if(!n.tucked) header_.querySelector('.nc-t').ondblclick=e=>{ e.stopPropagation();
      askText('Заголовок заметки',n.title||'',v=>{ n.title=v; saveNotes(); renderNotes(); }); };

    /* Правка кончается, когда фокус ушёл из КАРТОЧКИ, а не из поля текста.
       Раньше blur у текста сразу пересобирал карточку: щелчок по заголовку
       закрывал правку, а «удалить» во время правки терял нажатие — кнопка
       исчезала между mousedown и click. Нажатие внутри карточки помечаем,
       и такой уход фокуса правку не закрывает. */
    if(n.edit){
      let insideOf=0;
      el.addEventListener('pointerdown',()=>{ insideOf=Date.now(); },true);
      el.addEventListener('focusout',e=>{
        const whereTo=e.relatedTarget;
        if(whereTo&&el.contains(whereTo)) return;
        if(Date.now()-insideOf<700) return;
        setTimeout(()=>{ if(!n.edit) return;
          const f=document.activeElement; if(f&&el.contains(f)) return;
          const t=el.querySelector('textarea'), h=el.querySelector('.nc-ti');
          if(t) n.text=t.value; if(h) n.title=h.value;
          n.edit=false; saveNotes(); renderNotes(); },0);
      });
    }
    dragNote(header_,n,el);
    layer_.appendChild(el);
  }
  if(focus_){
    const e=layer_.querySelector(`.ncard[data-id="${focus_.id}"] ${focus_.fieldOf}`);
    if(e){ e.focus(); try{ e.setSelectionRange(focus_.s,focus_.e2); }catch(_){} }
  }
  drawLinks();
}
/* Нажатие мимо карточки закрывает правку, даже если фокус к этому моменту
   уже ушёл (например, в диалог «удалить?», который потом отменили): без
   этого карточка оставалась в режиме правки, пока не перерисуют сцену. */
document.addEventListener('pointerdown',e=>{
  const a=A(); if(!a||!a.notes||!a.notes.some(n=>n.edit)) return;
  if(e.target.closest&&(e.target.closest('.modal-bg')||e.target.closest('#toast'))) return;
  let wasBefore=false;
  for(const n of a.notes){
    if(!n.edit) continue;
    const el=document.querySelector(`.ncard[data-id="${n.id}"]`);
    if(el&&el.contains(e.target)) continue;
    if(el){ const t=el.querySelector('textarea'), h=el.querySelector('.nc-ti'); if(t) n.text=t.value; if(h) n.title=h.value; }
    n.edit=false; wasBefore=true;
  }
  if(wasBefore){ saveNotes(); setTimeout(renderNotes,0); }
},true);
/* Перенос карточки за шапку. Позиция пересчитывается в долю сцены сразу:
   тогда она переживёт и поворот телефона, и изменение окна. */
function dragNote(grip,n,el){
  grip.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')) return;
    e.preventDefault(); e.stopPropagation();
    const r=el.getBoundingClientRect(), sl=$('#notelayer').getBoundingClientRect();
    const dx=e.clientX-r.left, dy=e.clientY-r.top, x0=e.clientX, y0=e.clientY;
    let movedBy=false;
    try{ grip.setPointerCapture(e.pointerId); }catch(_){}
    const lead=q=>{
      if(!movedBy&&Math.hypot(q.clientX-x0,q.clientY-y0)<5) return;
      movedBy=true;
      const x=clamp(q.clientX-sl.left-dx,0,Math.max(0,sl.width-r.width));
      const y=clamp(q.clientY-sl.top-dy,0,Math.max(0,sl.height-r.height));
      el.style.left=Math.round(x)+'px'; el.style.top=Math.round(y)+'px';
      n.x=x/Math.max(1,sl.width); n.y=y/Math.max(1,sl.height);
      drawLinks();
    };
    const finished=ev=>{ grip.removeEventListener('pointermove',lead);
      grip.removeEventListener('pointerup',finished);
      grip.removeEventListener('pointercancel',finished);
      /* Ярлычок возвращается касанием: подсказка так и говорит «нажмите».
         Раньше нужен был двойной щелчок, которого на телефоне нет. */
      if(!movedBy&&ev&&ev.type==='pointerup'&&n.tucked){ n.tucked=false; renderNotes(); }
      saveNotes(); };
    grip.addEventListener('pointermove',lead);
    grip.addEventListener('pointerup',finished);
    grip.addEventListener('pointercancel',finished);
  });
}
function dragSize(grip,n,el){
  grip.addEventListener('pointerdown',e=>{
    e.preventDefault(); e.stopPropagation();
    const r=el.getBoundingClientRect(), x0=e.clientX, y0=e.clientY, w0=r.width, h0=r.height;
    try{ grip.setPointerCapture(e.pointerId); }catch(_){}
    const lead=q=>{
      n.w=Math.round(clamp(w0+(q.clientX-x0),150,700));
      n.h=Math.round(clamp(h0+(q.clientY-y0),80,700));
      el.style.width=n.w+'px'; el.style.height=n.h+'px';
      drawLinks();
    };
    const finished=()=>{ grip.removeEventListener('pointermove',lead);
      grip.removeEventListener('pointerup',finished);
      grip.removeEventListener('pointercancel',finished);
      saveNotes(); };
    grip.addEventListener('pointermove',lead);
    grip.addEventListener('pointerup',finished);
    grip.addEventListener('pointercancel',finished);
  });
}
/* Связи рисуем от края до края карточек, а не от центра до центра: иначе
   линия проходила бы прямо по тексту обеих. Слой лежит ПОД карточками и
   полупрозрачен — сцену он не закрывает. */
function drawLinks(){
  const svg=$('#notelinks'); if(!svg) return;
  const a=A();
  svg.innerHTML='';
  if(!a||!notesList(a).length) return;
  const sl=$('#notelayer').getBoundingClientRect();
  const core={};
  for(const el of document.querySelectorAll('#notelayer .ncard')){
    const r=el.getBoundingClientRect();
    core[el.dataset.id]={x:r.left-sl.left+r.width/2, y:r.top-sl.top+r.height/2,
                        w:r.width/2, h:r.height/2};
  }
  const edge=(c,kx,ky)=>{          // точка выхода отрезка из прямоугольника
    const dx=kx-c.x, dy=ky-c.y;
    if(!dx&&!dy) return [c.x,c.y];
    const t=Math.min(Math.abs(dx)>1e-6?c.w/Math.abs(dx):Infinity,
                     Math.abs(dy)>1e-6?c.h/Math.abs(dy):Infinity);
    return [c.x+dx*t, c.y+dy*t];
  };
  const wasBefore=new Set();
  for(const n of notesList(a)) for(const id of (n.links||[])){
    const key_=[n.id,id].sort().join('|'); if(wasBefore.has(key_)) continue; wasBefore.add(key_);
    const c1=core[n.id], c2=core[id]; if(!c1||!c2) continue;
    const [x1,y1]=edge(c1,c2.x,c2.y), [x2,y2]=edge(c2,c1.x,c1.y);
    const l=document.createElementNS('http://www.w3.org/2000/svg','line');
    l.setAttribute('x1',x1); l.setAttribute('y1',y1);
    l.setAttribute('x2',x2); l.setAttribute('y2',y2);
    l.setAttribute('stroke',css('--accent'));
    l.setAttribute('stroke-width','1.6');
    l.setAttribute('stroke-dasharray','5 4');
    l.setAttribute('opacity','0.45');
    svg.appendChild(l);
  }
}

