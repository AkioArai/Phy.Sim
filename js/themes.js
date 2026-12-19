'use strict';
/* ===================== ТЕМЫ ОФОРМЛЕНИЯ =====================
   До 10.1 каждая палитра была десятком токенов, выписанных руками в CSS.
   Здесь — движок: тема задаётся пятью цветами (фон, лист, текст, акцент,
   «красный карандаш» для измерений) и тоном (светлая или тёмная), а все
   остальные токены — линии, сетка сцены, вторичный текст, полоса управления,
   оттенки акцента — выводятся из них смешиванием. На этом движке стоят
   встроенные темы 10.1 («Чертёж», «Доска», «Солнечная»…), свои темы из
   конструктора и обмен темами кодом или файлом.

   Токены кладутся инлайном на <html> поверх палитры «Бумага и графит»: всё,
   чего движок не задаёт (тени, герой главной), остаётся от неё. */

const ENGINE_THEMES={
  // 13.0: чёрная тетрадь, всё карандашом; цвета — только оттенки серого
  notebook:  {name_:'Тетрадь',       tone:'dark',  bg:'#0a0a0a',sheet:'#0e0e0e',text_:'#ececec',accentColor:'#f4f4f4',pencil:'#cfcfcf',scene_:'#0b0b0b',mono:true},
  paper:     {name_:'Лист',          tone:'light', bg:'#f3f2ee',sheet:'#fbfaf7',text_:'#161616',accentColor:'#111111',pencil:'#555555',scene_:'#fdfcfa',mono:true},
  blueprint: {name_:'Чертёж',        tone:'dark',  bg:'#0c2140',sheet:'#11305a',text_:'#e7eefc',accentColor:'#ffd166',pencil:'#ff8a5c',scene_:'#0e2850'},
  chalk:     {name_:'Доска',         tone:'dark',  bg:'#17221c',sheet:'#1e2c25',text_:'#eef1e6',accentColor:'#f2d06b',pencil:'#ff9c7a',scene_:'#1b2821'},
  solar:     {name_:'Солнечная',     tone:'light', bg:'#eee8d5',sheet:'#fdf6e3',text_:'#073642',accentColor:'#2072b8',pencil:'#c4470f'},
  solarnight:{name_:'Солнечная ночь',tone:'dark',  bg:'#00212b',sheet:'#022d39',text_:'#eee8d5',accentColor:'#3cb8ad',pencil:'#e8834a'},
  lavender:  {name_:'Лаванда',       tone:'light', bg:'#efedf7',sheet:'#fbfaff',text_:'#1d1a2b',accentColor:'#6a4cd6',pencil:'#c2410c'},
  coffee:    {name_:'Кофе',          tone:'dark',  bg:'#18140f',sheet:'#221c16',text_:'#efe6da',accentColor:'#e2a65a',pencil:'#f0855a'},
  // зимняя ночь, золото гирлянды и красный карандаш; снег и гирлянда — js/newyear.js
  newyear:   {name_:'Новый год',     tone:'dark',  bg:'#0b1a2e',sheet:'#11243d',text_:'#eef4ff',accentColor:'#f4c04e',pencil:'#ff6f61',scene_:'#0f2138'}
};
/* цвета, которые тема не задаёт: опасность, второй и третий ряд, «верно» */
const TONE_COLORS={
  light:{danger:'#c23b22',second:'#1f7a6d',ok:'#2c7a3f',third:'#8a3a9e'},
  dark: {danger:'#ff7a5e',second:'#59c4b3',ok:'#7fd18f',third:'#d59ae6'}
};

/* ---- цвет: разбор, смешивание, контраст ---- */
function thRGB(h){ h=String(h||'').trim().replace('#',''); if(h.length===3) h=h.replace(/./g,'$&$&');
  if(!/^[0-9a-f]{6}$/i.test(h)) return [0,0,0]; return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)); }
function thHEX(c){ return '#'+c.map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join(''); }
/* смесь a и b: t = 0 — чистый a, t = 1 — чистый b */
function thMix(a,b,t){ const x=thRGB(a), y=thRGB(b); return thHEX(x.map((v,i)=>v+(y[i]-v)*t)); }
function thLuminance(h){ const lin=v=>{ v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); };
  const [r,g,b]=thRGB(h).map(lin); return 0.2126*r+0.7152*g+0.0722*b; }
/* контраст по WCAG 2: 4,5 — норма для текста, 3 — для крупного и значков */
function thContrast(a,b){ const x=thLuminance(a), y=thLuminance(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
const thIsColor=v=>/^#[0-9a-f]{6}$/i.test(String(v||''));

/* Проверка темы, пришедшей снаружи (код, файл, хранилище): только известные
   поля и только цвета вида #rrggbb — иначе в style попало бы что угодно. */
function thSanitize(t){
  if(!t||typeof t!=='object') return null;
  const out={name_:String(t.name_||'Своя тема').replace(/[<>&"]/g,'').slice(0,40)||'Своя тема', tone:t.tone==='dark'?'dark':'light'};
  for(const k of ['bg','sheet','text_','accentColor','pencil']){ if(!thIsColor(t[k])) return null; out[k]=t[k].toLowerCase(); }
  if(thIsColor(t.scene_)) out.scene_=t.scene_.toLowerCase();
  if(t.id&&/^[a-z0-9-]{1,40}$/i.test(t.id)) out.id=t.id;
  return out;
}

/* Все токены из пяти цветов. Пропорции подобраны по «Бумаге и графиту»:
   вторичный текст ~4,5:1 к листу, линии видны, но не спорят с текстом. */
function themeTokens(t){
  const dark=t.tone==='dark', l=t.sheet, f=t.bg, k=t.text_, a=t.accentColor;
  const sc=t.scene_||thMix(l,dark?'#000000':'#ffffff',dark?0.12:0.35);
  const c=TONE_COLORS[dark?'dark':'light'];
  return {
    '--bg':f, '--panel':l, '--panel-2':thMix(l,f,0.55), '--chrome':l, '--rail':thMix(l,f,0.4),
    '--well':thMix(l,f,0.35), '--ground':f, '--canvas':sc, '--hero-bg':thMix(l,f,0.5),
    '--ink':k, '--ink-2':thMix(k,l,0.28), '--ink-3':thMix(k,l,0.44),
    '--line':thMix(k,l,0.8), '--line-soft':thMix(k,l,0.89), '--hair':thMix(k,l,0.89),
    '--grid':thMix(k,sc,0.91), '--grid-major':thMix(k,sc,0.82), '--divider':k+'26',
    '--measure':t.pencil, '--danger':c.danger, '--second':c.second, '--ok':c.ok, '--third':c.third,
    '--bar':l, '--bar-2':thMix(l,f,0.55), '--bar-ink':k, '--bar-ink-2':thMix(k,l,0.28),
    '--bar-line':thMix(k,l,0.8), '--bar-accent':a, '--f-app':a,
    ...(t.mono?monoTokens(t):{})
  };
}
/* одноцветная тема: «второй», «красный», силы и ряды — ступени серого.
   Различие держится на яркости и пунктире, а не на цвете. */
function monoTokens(t){
  const k=t.text_, l=t.sheet, g=x=>thMix(k,l,x);
  return {'--second':g(0.3),'--danger':k,'--ok':g(0.15),'--third':g(0.45),'--measure':g(0.2),
    '--f-grav':k,'--f-norm':g(0.25),'--f-fric':g(0.42),'--f-tens':g(0.12),'--f-elas':g(0.35),'--f-arch':g(0.3),'--f-app':k};
}
/* оттенки акцента — так же, как applySettings выводит их для своего цвета */
function accentTokens(a,dark){
  return {'--accent':a,'--accent-soft':a+(dark?'2e':'1f'),
    // текст и значки на заливке акцентом: белые на тёмном акценте, тёмные на светлом (жёлтый «Чертежа»)
    '--on-accent':thContrast(a,'#ffffff')>=3?'#ffffff':'#14130f',
    '--accent-300':dark?thMix(a,'#ffffff',.6):thMix(a,'#000000',.22),
    '--accent-700':dark?thMix(a,'#000000',.3):thMix(a,'#ffffff',.2),
    '--accent-800':dark?thMix(a,'#000000',.55):thMix(a,'#ffffff',.78)};
}
let thApplied=[];
/* Положить токены темы на <html> (или снять, если тема — CSS-палитра).
   свойАкцент — цвет, выбранный в «Акцентный цвет» поверх темы, или null. */
function applyThemeTokens(root,t,ownAccent){
  for(const k of thApplied) root.style.removeProperty(k);
  thApplied=[];
  if(!t) return;
  const n=themeTokens(t);
  if(!ownAccent) Object.assign(n,accentTokens(t.accentColor,t.tone==='dark'));
  for(const k in n){ root.style.setProperty(k,n[k]); thApplied.push(k); }
}

/* ---- свои темы: хранятся отдельно от настроек ---- */
function myThemes(){ let x=[]; try{ x=LS.get('myThemes',[]); }catch(_){} return (Array.isArray(x)?x:[]).map(thSanitize).filter(Boolean); }
function saveMyThemes(listOf){ LS.set('myThemes',listOf.map(thSanitize).filter(Boolean).slice(0,24)); }
/* карточка для галереи из темы движка */
function themeCard(id,t){ return {id, name_:t.name_, theme:t.tone, palette:id.startsWith('my-')?'mine':id, seed:t,
  c:[t.bg,t.sheet,t.text_,t.accentColor,t.pencil]}; }

/* Какая тема действует сейчас: с учётом расписания «день — ночь».
   Возвращает {theme, palette, seed} или null — тогда берутся сами настройки. */
function themeBySchedule(s){
  const r=s&&s.sched; if(!r||!r.on) return null;
  const h=new Date().getHours(), from=+r.from, to=+r.to;
  const night = from===to ? false : from<to ? (h>=from&&h<to) : (h>=from||h<to);
  return parseThemeId(night?r.night:r.day);
}
/* id карточки → тон, палитра и (для тем движка) сами цвета */
function parseThemeId(id){
  if(!id) return null;
  if(ENGINE_THEMES[id]) return {theme:ENGINE_THEMES[id].tone,palette:id,seed:ENGINE_THEMES[id]};
  if(/^my-/.test(id)){ const t=myThemes().find(x=>x.id===id); return t?{theme:t.tone,palette:'mine',seed:t}:null; }
  const x=(typeof THEMES!=='undefined'?THEMES:[]).find(y=>y.id===id);
  return x?{theme:x.theme,palette:x.palette,seed:null}:null;
}
/* тема движка для текущих настроек (или null — палитра из CSS) */
function themeSeed(paletteOf,s){
  if(ENGINE_THEMES[paletteOf]) return ENGINE_THEMES[paletteOf];
  if(paletteOf==='mine') return thSanitize(s&&s.mine);
  return null;
}

/* ---- обмен: код и файл ---- */
function themeCode(t){ const h=thSanitize(t); delete h.id; return 'PHYTHEME1:'+btoa(unescape(encodeURIComponent(JSON.stringify(h)))); }
function themeFromCode(code){
  const s=String(code||'').replace(/\s+/g,'');
  let h=null;
  const m=/PHYTHEME1:([A-Za-z0-9+/=]+)/.exec(s);
  if(m) h=migrateKeys(JSON.parse(decodeURIComponent(escape(atob(m[1])))));
  else if(/^\{/.test(String(code).trim())) h=migrateKeys(JSON.parse(String(code)));          // содержимое файла .physim-theme.json
  const t=thSanitize(h&&h.topic_?h.topic_:h);
  if(!t) throw new Error('это не тема Phy.Sim');
  return t;
}

/* ---- смена темы: мягкий переход, где браузер умеет (View Transitions) ---- */
function changeThemeSmoothly(make){
  const m=document.documentElement.dataset.motion;
  if(typeof document.startViewTransition==='function'&&m!=='off'&&m!=='calm'){
    try{ document.startViewTransition(()=>{ make(); }); return; }catch(_){}
  }
  make();
}

/* расписание проверяем раз в минуту: тема меняется сама, когда наступает вечер */
{ let wasBefore='';
  setInterval(()=>{ try{
    if(typeof S==='undefined'||!S.settings||!S.settings.sched||!S.settings.sched.on) return;
    const now=JSON.stringify(themeBySchedule(S.settings)||{});
    if(now!==wasBefore){ const first_=!wasBefore; wasBefore=now; if(!first_) changeThemeSmoothly(()=>applySettings()); }
  }catch(_){} },60000); }

/* ===================== КОНСТРУКТОР ТЕМЫ =====================
   Пять цветов и тон. Пока конструктор открыт, тема применяется вживую — всё
   пособие и сцена сразу перекрашиваются; «Отмена» возвращает как было.
   Под цветами — проверка контраста по WCAG: если текст на листе читается
   хуже 4,5:1, конструктор об этом говорит. */
const THEME_FIELDS=[
  ['bg','Фон','за листом, под полосами'],['sheet','Лист','конспект и панели'],['text_','Текст','основной'],
  ['accentColor','Акцент','выделение и кнопки'],['pencil','Карандаш','размеры и измерения'],['scene_','Сцена','поле симуляции']];
function thToHex(v,margin){
  try{ const c=document.createElement('canvas').getContext('2d'); c.fillStyle='#010203'; c.fillStyle=String(v||'').trim();
    const x=c.fillStyle; if(/^#[0-9a-f]{6}$/i.test(x)&&x!=='#010203') return x; }catch(_){}
  return margin;
}
/* тема из того, что сейчас на экране: начало для новой своей темы */
function thCurrent(){
  const c=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const dark=document.documentElement.dataset.theme==='dark';
  return {name_:'Своя тема', tone:dark?'dark':'light', bg:thToHex(c('--bg'),dark?'#0f0f0e':'#efede6'),
    sheet:thToHex(c('--panel'),dark?'#181816':'#fbfaf6'), text_:thToHex(c('--ink'),dark?'#ebe8e0':'#1c1b18'),
    accentColor:thToHex(c('--accent'),dark?'#8ea4ff':'#2346c8'), pencil:thToHex(c('--measure'),dark?'#ee9a5a':'#b4561b'),
    scene_:thToHex(c('--canvas'),dark?'#141413':'#fefdf9')};
}
function thCheck(t){
  const n=themeTokens(t), linesOf=[
    ['Текст на листе',thContrast(t.text_,t.sheet),4.5],
    ['Второстепенный текст',thContrast(n['--ink-3'],t.sheet),4.5],
    ['Акцент на листе',thContrast(t.accentColor,t.sheet),3],
    ['Карандаш на сцене',thContrast(t.pencil,n['--canvas']),3],
    ['Текст на фоне',thContrast(t.text_,t.bg),4.5]];
  return linesOf.map(([i,k,needed])=>`<span class="q-cr ${k>=needed?'ok':'bad'}" title="нужно не меньше ${String(needed).replace('.',',')}:1">${i} <b>${k.toFixed(1).replace('.',',')}:1</b> ${k>=needed?'✓':'— мало'}</span>`).join('');
}
function attachThemeBuilder(body){
  const ed=body.querySelector('#q-ed'); if(!ed) return;
  let wasBefore=null, ink_=null, editing=null;
  const shot=()=>({theme:S.settings.theme,palette:S.settings.palette,mine:S.settings.mine});
  const liveRun=()=>{ S.settings.theme=ink_.tone; S.settings.palette='mine'; S.settings.mine=ink_; applySettings();
    const p=ed.querySelector('#q-ed-check'); if(p) p.innerHTML=thCheck(ink_); };
  const closeIt=(restoreIt)=>{ if(restoreIt&&wasBefore){ Object.assign(S.settings,wasBefore); applySettings(); }
    ed.classList.add('hidden'); ed.innerHTML=''; wasBefore=ink_=editing=null; };
  const open_=(t,id)=>{
    wasBefore=shot(); ink_=Object.assign({},t); editing=id||null;
    if(!ink_.scene_) ink_.scene_=thMix(ink_.sheet,ink_.tone==='dark'?'#000000':'#ffffff',ink_.tone==='dark'?0.12:0.35);
    ed.innerHTML=`<div class="q-ed-head"><input id="q-ed-name" maxlength="40" value="${esc(ink_.name_||'Своя тема')}" aria-label="Название темы">
        <div class="seg" id="q-ed-tone"><button data-v="light" class="${ink_.tone==='light'?'on':''}">Светлая</button><button data-v="dark" class="${ink_.tone==='dark'?'on':''}">Тёмная</button></div></div>
      <div class="q-ed-grid">${THEME_FIELDS.map(([k,i,p])=>`<label class="q-ed-c"><input type="color" data-k="${k}" value="${ink_[k]}"><span><b>${i}</b><i>${p}</i></span></label>`).join('')}</div>
      <div class="q-ed-base"><span>Начать с:</span>${Object.keys(ENGINE_THEMES).map(id=>`<button class="q-chip" data-base="${id}" style="--a:${ENGINE_THEMES[id].sheet};--b:${ENGINE_THEMES[id].accentColor}">${ENGINE_THEMES[id].name_}</button>`).join('')}<button class="q-chip" data-base="__now">как сейчас</button></div>
      <div class="q-ed-check" id="q-ed-check"></div>
      <div class="q-act"><button class="btn primary" id="q-ed-save">Сохранить тему</button><button class="btn" id="q-ed-code">Код темы</button><button class="btn" id="q-ed-file">В файл</button>
        <button class="btn ghost" id="q-ed-x">Отмена</button></div>
      <div class="q-codebox hidden" id="q-ed-codebox"><textarea rows="2" spellcheck="false" readonly></textarea></div>`;
    ed.classList.remove('hidden'); liveRun();
    ed.querySelectorAll('input[type=color]').forEach(i=>i.oninput=()=>{ ink_[i.dataset.k]=i.value; liveRun(); });
    ed.querySelector('#q-ed-name').oninput=e=>{ ink_.name_=e.target.value; };
    ed.querySelectorAll('#q-ed-tone button').forEach(b=>b.onclick=()=>{ ink_.tone=b.dataset.v;
      ed.querySelectorAll('#q-ed-tone button').forEach(x=>x.classList.toggle('on',x===b)); liveRun(); });
    ed.querySelectorAll('[data-base]').forEach(b=>b.onclick=()=>{
      const main=b.dataset.base==='__now'?Object.assign(thCurrent(),wasBefore&&wasBefore.palette==='mine'&&wasBefore.mine?wasBefore.mine:{}):ENGINE_THEMES[b.dataset.base];
      const name_=ink_.name_; Object.assign(ink_,main,{name_}); if(!main.scene_) ink_.scene_=thMix(ink_.sheet,ink_.tone==='dark'?'#000000':'#ffffff',ink_.tone==='dark'?0.12:0.35);
      const id=editing; open_(ink_,id); });
    ed.querySelector('#q-ed-x').onclick=()=>closeIt(true);
    ed.querySelector('#q-ed-save').onclick=()=>{
      const t2=thSanitize(Object.assign({},ink_,{id:editing||('my-'+Date.now().toString(36))})); if(!t2) return;
      const listOf=myThemes().filter(x=>x.id!==t2.id); listOf.push(t2); saveMyThemes(listOf);
      S.settings.theme=t2.tone; S.settings.palette='mine'; S.settings.mine=t2; wasBefore=null;
      if(S.settings.sched&&S.settings.sched.on) S.settings.sched.on=false;
      applySettings(); renderPrefs(); renderPrefsSide(); toast(`Тема «${t2.name_}» сохранена`); };
    ed.querySelector('#q-ed-code').onclick=()=>{ const k=ed.querySelector('#q-ed-codebox'); k.classList.remove('hidden');
      const ta=k.querySelector('textarea'); ta.value=themeCode(ink_); ta.select();
      try{ navigator.clipboard.writeText(ta.value).then(()=>toast('Код темы скопирован'),()=>{}); }catch(_){} };
    ed.querySelector('#q-ed-file').onclick=()=>{ const t2=thSanitize(ink_); delete t2.id;
      const blob=new Blob([JSON.stringify({format_:'physim-theme',versionOf:1,topic_:t2},null,2)],{type:'application/json'});
      saveToFile((t2.name_||'тема').replace(/[\\/:*?"<>|]+/g,'_')+'.physim-theme.json',blob); };
  };
  const newOne=body.querySelector('#q-th-new'); if(newOne) newOne.onclick=()=>open_(thCurrent());
  body.querySelectorAll('[data-th-edit]').forEach(b=>b.onclick=e=>{ e.stopPropagation();
    const t=myThemes().find(x=>x.id===b.dataset.thEdit); if(t) open_(t,t.id); });
  body.querySelectorAll('[data-th-del]').forEach(b=>b.onclick=e=>{ e.stopPropagation();
    const t=myThemes().find(x=>x.id===b.dataset.thDel); if(!t) return;
    askConfirm(`Удалить тему «${t.name_}»?`,()=>{ saveMyThemes(myThemes().filter(x=>x.id!==t.id));
      if(S.settings.palette==='mine'&&S.settings.mine&&S.settings.mine.id===t.id){ S.settings.palette='std'; S.settings.theme=t.tone; S.settings.mine=null; applySettings(); }
      renderPrefs(); }); });
  const file=body.querySelector('#q-th-file');
  if(file) file.onchange=()=>{ const f=file.files&&file.files[0]; if(!f) return;
    const r=new FileReader(); r.onload=()=>{ try{ acceptTheme(themeFromCode(String(r.result))); }catch(e){ toast('Не получилось: '+e.message); } };
    r.readAsText(f); };
  // расписание «день — ночь»
  const on=body.querySelector('#q-sched-on');
  if(on) on.onchange=()=>{ const r=S.settings.sched=Object.assign({day:'light',night:'dark',from:21,to:7},S.settings.sched||{});
    r.on=on.checked; body.querySelector('.q-sched-row').classList.toggle('off',!r.on);
    body.querySelectorAll('[data-sched]').forEach(x=>{ r[x.dataset.sched]=/^(from|to)$/.test(x.dataset.sched)?+x.value:x.value; });
    changeThemeSmoothly(()=>applySettings()); renderPrefsSide(); };
  body.querySelectorAll('[data-sched]').forEach(x=>x.onchange=()=>{ const r=S.settings.sched=Object.assign({day:'light',night:'dark',from:21,to:7},S.settings.sched||{});
    r[x.dataset.sched]=/^(from|to)$/.test(x.dataset.sched)?+x.value:x.value; if(r.on) changeThemeSmoothly(()=>applySettings()); else LS.set('settings',S.settings); });
}
/* принять тему из кода или файла (кнопка «Вставить код» в профилях понимает и темы) */
function acceptTheme(t){
  t=thSanitize(Object.assign({},t,{id:'my-'+Date.now().toString(36)}));
  const listOf=myThemes(); listOf.push(t); saveMyThemes(listOf);
  S.settings.theme=t.tone; S.settings.palette='mine'; S.settings.mine=t;
  applySettings(); renderPrefs(); renderPrefsSide(); toast(`Тема «${t.name_}» добавлена`);
}
