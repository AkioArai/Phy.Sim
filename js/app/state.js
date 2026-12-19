'use strict';
/* =============================== СОСТОЯНИЕ ============================== */
const LS={get:(k,d)=>{try{const v=localStorage.getItem('physim.'+k);return v?migrateKeys(JSON.parse(v)):d}catch(_){return d}},
          set:(k,v)=>{try{localStorage.setItem('physim.'+k,JSON.stringify(v))}catch(_){}}};
const RT={};
const S={topic:null,tab:'notes',active:null,playing:false,tool:'pan',markMode:false,graphOn:true,rec:null,speed:1,
  snap:LS.get('snap',true), marks:LS.get('marks',[]), open:LS.get('open',['intro','mech']),
  recent:LS.get('recent',[]), recentColors:LS.get('recentColors',[]), sel:[],
  /* Стиль инструментов: цвет хранится ИМЕНЕМ CSS-переменной, а не готовым
     цветом, — тогда рисунок сам подстраивается под светлую и тёмную тему.
     Заполняется из TOOL_STYLE ниже; старый ключ pen переносится туда же. */
  tstyle:LS.get('tstyle',null),
  scrub:null, loop:LS.get('loop',false), favs:LS.get('favs',[]),
  coords:LS.get('coords',false), mouse:null,
  /* Решённые задачи. Ключ — имя задачи (идЗадачи); хранится между запусками,
     иначе при 384 задачах ученик не помнит, докуда дошёл. */
  solved:LS.get('solved',{}),
  settings:LS.get('settings',{theme:'dark',palette:'notebook',fs:12,quality:'high',bgPause:true,videoQ:'med',nums:true,hud:true,events:true,energy:true})};

/* 13.0: новый облик — чёрная тетрадь. Тем, у кого настройки остались от
   прежних версий, его ставим один раз; дальше выбор темы снова за учеником. */
if(!LS.get('design13',false)){
  Object.assign(S.settings,{theme:'dark',palette:'notebook',accent:'ink',sceneFont:'hand',radius:0,sketch:true});
  LS.set('settings',S.settings); LS.set('design13',true);
}

/* Высота плавающей панели управления на телефоне: она лежит ПОВЕРХ сцены,
   поэтому всё, что рисуется у нижнего края (мини-карта, название сцены),
   должно подниматься на столько же — иначе оно под панелью. Значение ставит
   syncBottomInset(); на компьютере всегда 0. */
let MBOT=0;

/* Исходное значение параметра. Умолчания в описании параметров —
   опора задач и проверок, их не трогаем; но сцена может открываться
   нагляднее — с набора def.набор0: § 1 начинается падением с высоты 20 м,
   а не телом, которое улетает за край кадра. «Сбросить» и отметки
   «изменено» считают от этого исходного. */
function initialOf(def,p){
  const n=def.preset0!=null&&def.presets&&def.presets[def.preset0];
  return n&&n.values&&(p.key in n.values)?n.values[p.key]:p.default;
}
function rt(id){
  if(!RT[id]){
    const def=SIMS[id];
    const params={};
    for(const p of def.params) if(p.type!=='group') params[p.key]=initialOf(def,p);
    RT[id]={def,params,state:def.init(params),view:Object.assign({}, def.fit(params,{W:CW,H:CH})),
            hist:[],tick:0,annos:[],draft:null,undo:[JSON.stringify(params)],redo:[]};
  }
  return RT[id];
}
const A=()=>S.active?RT[S.active]:null;
/* узкий экран (телефон): вид интерфейса ставит applyUiMode в mobile.js */
const isNarrow=()=>document.documentElement.dataset.ui==='mobile';
