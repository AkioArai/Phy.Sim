'use strict';
/* =============================================================================
   PHY.SIM — ЯДРО. Контракт:

   SIMS[id] = {
     title,
     params:[ {key,label,unit,min,max,step,default}
            | {key,label,type:'check',default}
            | {key,label,type:'select',options:[{v,t}],default}
            | {key,type:'group',label}  // визуальный разделитель
     ],
     init(p)->state,                       // state.t — время, обязательно
     step(s,dt,p),                         // может выставить s.__stop = 'текст' → таймер встаёт
     draw(ctx,s,view,p),                   // мировые координаты, y вверх
     anchors(s,p)->[{x,y}],
     readouts(s,p)->[[label,value,unit]],  // HUD
     graphs:[{label,unit,series?:[n1,n2],get(s,p)->[y1,y2|null]}],
     presets?:[{name,values:{...}}],       // готовые наборы (примеры из учебника)
     fit(p,{W,H})->{x,y,scale}
   }
   TOPIC = { id, ch, title, theory, formulas:[{tex,note,sim?}], problems:[] }
   ============================================================================= */
const $=s=>document.querySelector(s);
/* Тот же поиск, но терпимый к отсутствию элемента. Нужен там, где обработчики
   вешаются на верхнем уровне скрипта: если разметка и скрипт разъехались
   (служебный поток мог отдать их из кэша от разных выпусков), то
   `$('#кнопка').onclick=…` бросает TypeError НА ВЕРХНЕМ УРОВНЕ — и всё
   приложение умирает целиком, показав одну отрисованную разметку. Пропавшая
   кнопка должна стоить одной кнопки, а не всего пособия. */
const STUB={classList:{add(){},remove(){},toggle(){},contains(){return false}},
                addEventListener(){},removeEventListener(){},setAttribute(){},
                focus(){},click(){},style:{},dataset:{}};
const $$=s=>document.querySelector(s)||STUB;
/* Шина событий. Модули подписываются на то, что случилось (тема открыта,
   сцена сменилась, главная показана), а не подменяют чужие функции.
   События: 'topic' (id), 'sim' (id), 'home', 'home-close'. */
const bus={
  handlers:{},
  on(name,fn){ (this.handlers[name]||(this.handlers[name]=[])).push(fn); },
  emit(name,arg){ for(const fn of this.handlers[name]||[]){ try{ fn(arg); }catch(e){ console.error('bus '+name,e); } } }
};

/* ===================== НОМЕР ЗАДАЧИ =====================
   Отметка «решено» раньше хранилась по ПОРЯДКОВОМУ номеру задачи внутри темы
   («mech.1d#3»). Порядок — не имя: стоило вставить задачу в середину темы, и
   у всех, кто уже решал, галочки съезжали на соседние условия. Ошибка тихая:
   приложение уверенно показывает решённой задачу, которую никто не решал.

   Имя задачи теперь выводится из её условия. Условие и есть то, что отличает
   одну задачу от другой: переставили — номер тот же, вставили соседнюю —
   чужие номера не тронуты. Плата за это одна: правка формулировки меняет
   номер и сбрасывает отметку по этой задаче. Поэтому у задачи можно объявить
   `id` явно — тогда текст правится свободно. Расхождения показывает
   `npm run curriculum` по слепку docs/problem-ids.json. */
function hashString(s){
  let h=0x811c9dc5;                                   // FNV-1a, 32 бита
  s=String(s);
  for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; }
  return h.toString(36);
}
/* Сравниваем условия по смыслу, а не по вёрстке: пробелы и разметка меняются
   при правке отступов, задача при этом остаётся той же. */
const statementGist=t=>String(t||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const problemId=(topic_,problem)=>problem.id || (topic_.id+'#'+hashString(statementGist(problem.statement)));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const DT=1/240, PX_PER_M=40;
const EMPTY_DASH=[];                 // переиспользуем: setLineDash([]) на каждом кадре плодил мусор

/* Реестр симуляций: каждый файл js/sims/* добавляет сюда свои определения. */
const SIMS={};
