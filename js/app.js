'use strict';
/* ================================= СТАРТ ===============================
   Стоит последним, после всех объявлений. Раньше он был в середине файла, и
   всё, что объявлено ниже, при запуске ещё лежало в «мёртвой зоне» const.
   Первый запуск открывал введение и проскакивал; повторный восстанавливал
   тему с симуляцией, та читала свои заметки — ключ ЗАМ_КЛЮЧ объявлен ниже —
   и скрипт падал на полпути. С 1.6.0 по 1.8.0 так ломался каждый повторный
   запуск: пол-интерфейса без обработчиков, а тема запомнена, и падение
   повторялось снова и снова.

   Теперь, во-первых, объявлено всё. Во-вторых, неудачное восстановление
   прошлой темы не должно запирать пособие: открываем введение и забываем
   тему, на которой упали. */
function startup(){
  applySettings();
  if(typeof attachPath==='function') try{ attachPath(); }catch(e){ console.error('Мой путь не подключился',e); }
  try{ attachWave(); attachHints(); attachLabels(); }catch(e){ console.error('отклик интерфейса',e); }
  if(typeof attachHome==='function') try{ attachHome(); }catch(e){ console.error('главная',e); }
  if(typeof attachTerms==='function') try{ attachTerms(); }catch(e){ console.error('словарь',e); }
  if(typeof attachM6==='function') try{ attachM6(); }catch(e){ console.error('телефон 6.0',e); }
  if(typeof openExperimentFromLink==='function'){ try{ openExperimentFromLink(); }catch(e){ console.error('ссылка на опыт',e); }
    addEventListener('hashchange',()=>{ try{ openExperimentFromLink(); }catch(_){} }); }
  if(typeof attachLayers==='function') try{ attachLayers(); }catch(e){ console.error('слои',e); }
  if(typeof attachLab==='function') try{ attachLab(); }catch(e){ console.error('лаборатория',e); }
  if(typeof labelButtons==='function') try{ labelButtons(); economyOnStart(); }catch(e){ console.error('доступность',e); }
  // дальше applySettings вызывается уже по действию пользователя
  S.__ready=true;
  setTool('pan'); renderTree(); renderParams();
  /* Лист телефона открывается там же, где его закрыли в прошлый раз. */
  document.documentElement.dataset.detent=LS.get('detent','peek');
  /* Лист занимает высоту не сразу: строку транспорта и перемотку надо сперва
     измерить. Поэтому первое вписывание делаем после первой раскладки. */
  if(isNarrow()) requestAnimationFrame(()=>{ try{ syncSheet(); resize(); fitView(); }catch(_){} });
  if(isNarrow()) closeSimMobile();          // на телефоне начинаем с конспекта
  // при следующем запуске откроем ту же тему, если это разрешено в настройках
  const previousOne=LS.get('lastTopic',null);
  const topic_=(S.settings.restore!==false && previousOne && ALL.some(t=>t.id===previousOne)) ? previousOne : 'intro';
  try{ openTopic(topic_); }
  catch(e){
    console.error('не открылась тема '+topic_, e);
    LS.set('lastTopic','intro');
    if(topic_!=='intro') openTopic('intro');
    else throw e;
  }
  /* Главный экран ложится поверх уже открытой темы: «Продолжить»
     и выбор раздела уводят с него, а тема под ним готова сразу. */
  // ссылка на опыт важнее стартового экрана: по ней пришли за конкретной симуляцией
  const byLink=typeof FROM_LINK!=='undefined'&&FROM_LINK;
  if(typeof openHome==='function'&&prefGet('startScreen')!=='last'&&!byLink) try{ openHome(); }catch(e){ console.error('главная',e); }
  resize();
  addEventListener('load',()=>{ typeset($('#pane')); resize(); });
}
startup();

/* ===================== ОТМЕТКА ОБ УСПЕШНОЙ ЗАГРУЗКЕ =====================
   Последняя строка файла. Если она выполнилась — скрипт дочитан до конца и
   весь интерфейс подключён. Сторож в index.html смотрит на эту отметку:
   когда её нет, значит скрипт умер по дороге, и надо чинить кэш.
   Номер выпуска тут же: сторож сверяет его с номером в разметке и ловит
   случай, когда служебный поток отдал файлы от разных версий. */
window.PHYSIM_BUILD = '12.0.0';
window.PHYSIM_READY = true;
