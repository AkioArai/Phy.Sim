'use strict';
/* ============================ ПОЛНОЭКРАННЫЕ НАСТРОЙКИ ============================
   Схема описывает каждую настройку декларативно: раздел, тип, подпись, пояснение
   и значение по умолчанию. Отсюда сами собой получаются поиск по всем разделам
   и сброс отдельной настройки — не нужно дублировать разметку. */
const PREF_CATS=[
  {id:'quick',name:'Главное',       icon:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'},
  {id:'look', name:'Внешний вид', icon:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>'},
  {id:'scene',name:'Сцена',        icon:'<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18"/>'},
  {id:'behav',name:'Поведение',    icon:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1"/>'},
  {id:'perf', name:'Быстродействие',icon:'<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 12l5-3"/>'},
  {id:'rec',  name:'Запись видео',  icon:'<rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 10l7-4v12l-7-4"/>'},
  {id:'keys', name:'Горячие клавиши',icon:'<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'},
  {id:'ref',  name:'Справочник',     icon:'<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 8h7M8 12h7"/>'},
  {id:'data', name:'Данные',        icon:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'},
  {id:'about',name:'О программе',   icon:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'}
];
const PREF_DEFAULTS={theme:'light',accent:'ink',density:'cozy',fs:12,
  quality:'high',bgPause:true,fps:0,videoQ:'med',autoEco:true,
  nums:true,hud:true,events:true,energy:true,grid:true,graphs:true,lineW:1,labelFix:true,timeline:true,
  autoplay:false,restore:true,confirmReset:false,
  // новая волна настроек
  serifNotes:true,toasts:true,dockSize:'norm',intro:true,winMode:'window',
  gridStepMode:'auto',gridKind:'auto',gridLabels:true,axisTicks:true,hudSide:'left',hudScale:1,numPrec:2,
  clockShow:true,fpsShow:true,
  eventPause:true,zoomInvert:false,zoomSens:1,keyZoomStep:1.8,defSpeed:1,
  autoFit:true,mAutoOpen:true,
  dprCap:0,graphEvery:6,
  // обвязка сцены и папка инструментов раздела
  axes:false,edgeRuler:false,crosshair:false,miniMap:false,sceneTitle:false,
  handles:'hover',
  // кастомизация окружения
  uiMode:'auto',bgStyle:'plain',gridAlpha:1,sceneFont:'hand',labelSize:12,labelHalo:true,arrowScale:1,rot3dInvX:true,rot3dInvY:false,hudRows:6,strobe:false,strobeDt:0.25,ghost:false,follow:false,forceLegend:true,
  panelAlpha:93,railSide:'left',deskLayout:'bench',
  // персонализация
  palette:'notebook',accentCustom:'#2346c8',radius:0,sketch:true,uiFont:'sans',readW:'norm',lineH:1.65,
  shadows:'soft',btnStyle:'fill',motion:'auto',ripple:false,tips:'fast',labels:'auto',graphPal:'std',
  startScreen:'home',headerTuck:true,
  // 4.0.0
  bar:'light',glossary:false,level:'school'};
const PREFS=[
  {cat:'look',key:'sketch',type:'toggle',def:true,
   name:'Карандашный стиль',desc:'Рамки, линии сцен и подписи будто нарисованы от руки. Выключите, если нужны ровные линии (например, для печати).'},
  {cat:'look',key:'theme',type:'select',def:'dark',
   name:'Тема оформления',desc:'Светлая удобнее при проекции на доску, тёмная — при работе в затемнённом классе. «Как в системе» следует за настройкой устройства.',
   options:[['light','Светлая'],['dark','Тёмная'],['auto','Как в системе']]},
  {cat:'look',key:'accent',type:'select',def:'ink',
   name:'Акцентный цвет',desc:'Цвет выделения, активных кнопок и первого ряда на графиках. «Чернила» подстраиваются под тему: густо-синие на бумаге, светлые на графите.',
   options:[['ink','Чернила'],['violet','Фиолетовый'],['blue','Синий'],['teal','Бирюзовый'],['amber','Янтарный'],['rose','Красный'],
            ['green','Зелёный'],['indigo','Индиго'],['orange','Оранжевый'],['pink','Розовый'],['graphite','Графит'],['custom','Свой цвет']]},
  {cat:'look',key:'accentCustom',type:'color',def:'#2346c8',
   name:'Свой акцентный цвет',desc:'Любой цвет — оттенки для текста, заливок и границ приложение подберёт само. Действует, когда выше выбран «Свой цвет».'},
  {cat:'look',key:'palette',type:'select',def:'notebook',
   name:'Палитра',desc:'Основа поверх светлой или тёмной темы. «Бумага и графит» (9.0) — тёплая бумага днём и графит вечером; «Сепия» — ещё теплее, для долгого чтения; «Полночь» — чёрная, для OLED-экранов; «Контраст» — для яркого солнца и слабого зрения.',
   options:[['notebook','Тетрадь'],['paper','Лист'],['std','Бумага и графит'],['sepia','Сепия'],['mint','Мята'],['nord','Северная'],['oled','Полночь'],['contrast','Контраст'],
            ['blueprint','Чертёж'],['chalk','Доска'],['solar','Солнечная'],['solarnight','Солнечная ночь'],['lavender','Лаванда'],['coffee','Кофе'],['mine','Своя тема']]},
  {cat:'look',key:'bar',type:'select',def:'light',
   name:'Верхняя панель',desc:'«Чернильная» — тёмная полоса с логотипом, отделяет управление от содержания (4.0.0). «Светлая» — как до 4.0, в цвет страницы.',
   options:[['ink','Чернильная'],['light','Светлая']]},
  {cat:'look',key:'radius',type:'range',def:3,min:0,max:14,step:1,unit:' px',
   name:'Скругление углов',desc:'От строгих прямых углов до мягких «таблеток». Меняет кнопки, карточки, поля и панели.'},
  {cat:'look',key:'uiFont',type:'select',def:'sans',
   name:'Шрифт интерфейса',desc:'По умолчанию — IBM Plex Sans, он встроен в пособие и работает без сети. Остальные берутся из системы. «Крупный читаемый» — широкий шрифт с открытыми буквами, его легче читать при усталых глазах и дислексии.',
   options:[['sans','IBM Plex Sans'],['humanist','Гуманистический'],['readable','Крупный читаемый'],['serif','С засечками'],['mono','Моноширинный']]},
  {cat:'look',key:'readW',type:'select',def:'norm',
   name:'Ширина колонки текста',desc:'Длинная строка утомляет: глазу трудно найти начало следующей. Узкая колонка — как в книге.',
   options:[['narrow','Узкая'],['norm','Обычная'],['wide','Широкая'],['full','Во всю ширину']]},
  {cat:'look',key:'lineH',type:'range',def:1.65,min:1.35,max:2.1,step:0.05,unit:'',
   name:'Межстрочный интервал',desc:'Расстояние между строками конспекта. Больше — легче читать с экрана, меньше — больше текста видно сразу.'},
  {cat:'look',key:'motion',type:'select',def:'auto',
   name:'Анимации',desc:'«Как в системе» следует за настройкой «уменьшить движение» устройства. «Спокойные» оставляют только плавную смену цвета.',
   options:[['auto','Как в системе'],['full','Все'],['calm','Спокойные'],['off','Выключены']]},
  {cat:'look',key:'ripple',type:'toggle',def:false,
   name:'Волна при нажатии',desc:'Мягкий круг расходится от точки, куда вы нажали, — видно, что кнопка сработала.'},
  {cat:'look',key:'btnStyle',type:'select',def:'fill',
   name:'Стиль кнопок',desc:'Как выглядят главные кнопки: «Проверить», «Открыть модель».',
   options:[['fill','Заливка'],['soft','Мягкие'],['outline','Контур']]},
  {cat:'look',key:'shadows',type:'select',def:'soft',
   name:'Тени',desc:'Глубина плавающих панелей, меню и карточек.',
   options:[['none','Без теней'],['soft','Мягкие'],['deep','Глубокие']]},
  {cat:'look',key:'labels',type:'select',def:'auto',
   name:'Подписи у кнопок',desc:'Текст рядом со значками в верхней панели. «Авто» — когда на экране хватает места.',
   options:[['auto','Авто'],['on','Всегда'],['off','Только значки']]},
  {cat:'look',key:'tips',type:'select',def:'fast',
   name:'Подсказки при наведении',desc:'«Быстрые» появляются сразу и показывают горячую клавишу; «системные» — как в браузере, с задержкой.',
   options:[['fast','Быстрые'],['native','Системные'],['off','Не показывать']]},
  {cat:'look',key:'graphPal',type:'select',def:'std',
   name:'Цвета графиков',desc:'«Для дальтоников» — пара синий/оранжевый, которую различают при любом типе цветовой слепоты.',
   options:[['std','Как акцент'],['cb','Для дальтоников'],['vivid','Яркие']]},
  {cat:'look',key:'fs',type:'range',def:12,min:10,max:16,step:0.5,unit:' pt',
   name:'Размер шрифта',desc:'Влияет на конспект, формулы и подписи в интерфейсе.'},
  {cat:'look',key:'density',type:'select',def:'cozy',
   name:'Плотность интерфейса',desc:'Компактная умещает больше на экран, просторная удобнее для сенсорного экрана и проектора.',
   options:[['compact','Компактная'],['cozy','Обычная'],['roomy','Просторная']]},
  {cat:'look',key:'serifNotes',type:'toggle',def:true,
   name:'Книжный шрифт в темах',desc:'Текст тем набирается книжным шрифтом Literata — как в бумажном учебнике; он встроен в пособие. Выключите, чтобы читать рубленым IBM Plex Sans.'},
  {cat:'look',key:'toasts',type:'toggle',def:true,
   name:'Всплывающие подсказки',desc:'Короткие сообщения внизу экрана: «симуляция сброшена», «привязка: вкл» и подобные.'},
  {cat:'look',key:'winMode',type:'select',def:'window',
   name:'Режим окна',desc:'«Весь экран в окне» — окно без рамки на весь экран: не выкидывает из приложения по Alt+Tab, удобно показывать с проектора. В браузере настоящего управления окном нет, есть только полноэкранный режим: там «в окне» и «весь экран в окне» означают одно и то же.',
   options:[['window','В окне'],['full','Во весь экран'],['fullwin','Весь экран в окне']]},
  {cat:'look',key:'intro',type:'toggle',def:true,
   name:'Заставка при запуске',desc:'Короткая анимация «Phy.Sim» перед входом. Выключите, если пособие открывается по многу раз за урок.'},
  {cat:'look',key:'dockSize',type:'select',def:'norm',
   name:'Размер пульта на телефоне',desc:'Крупный удобнее для больших пальцев, обычный экономит место на сцене.',
   options:[['norm','Обычный'],['big','Крупный']]},

  {cat:'scene',key:'hudRows',type:'select',def:6,
   name:'Панель показаний: сколько строк сразу',desc:'Остальные раскрываются строкой «ещё N». Полная панель на узкой сцене закрывает половину рисунка.',
   options:[[4,'4'],[6,'6'],[10,'10'],[0,'Все']]},
  {cat:'scene',key:'rot3dInvX',type:'toggle',def:true,
   name:'Объёмные сцены: инвертировать поворот по оси X',desc:'Протянули вверх — фигура наклоняется к вам, как будто её тянут за верхний край. Выключите, чтобы протягивание вверх наклоняло её от вас.'},
  {cat:'scene',key:'rot3dInvY',type:'toggle',def:false,
   name:'Объёмные сцены: инвертировать поворот по вертикальной оси',desc:'Меняет направление поворота при протягивании влево-вправо.'},
  {cat:'scene',key:'strobe',type:'toggle',def:false,
   name:'Стробоскоп',desc:'Метки положения тела через равные промежутки времени — как на снимке с многократной вспышкой. Где метки гуще, тело медленнее.'},
  {cat:'scene',key:'strobeDt',type:'range',def:0.25,min:0.05,max:1,step:0.05,unit:' с',
   name:'Шаг стробоскопа',desc:'Через сколько секунд ставится следующая метка.'},
  {cat:'scene',key:'ghost',type:'toggle',def:false,
   name:'Призрак прошлого прогона',desc:'После перезапуска пунктиром остаётся прежний путь тела и кружок там, где оно было в тот же момент. Удобно сравнивать, что изменил параметр.'},
  {cat:'scene',key:'follow',type:'toggle',def:false,
   name:'Камера за телом',desc:'Вид сам едет за телом, если оно улетает из кадра.'},
  {cat:'scene',key:'forceLegend',type:'toggle',def:true,
   name:'Легенда сил и масштаб',desc:'У диаграммы сил — список цветов и линейка: сколько ньютонов в такой длине стрелки.'},
  {cat:'scene',key:'nums',type:'toggle',def:true,
   name:'Числа на сцене',desc:'Подписи величин прямо у тел и векторов. Выключите, если хотите, чтобы ученики считали сами.'},
  {cat:'scene',key:'hud',type:'toggle',def:true,
   name:'Панель показаний',desc:'Список величин в левом верхнем углу сцены.'},
  {cat:'scene',key:'events',type:'toggle',def:true,
   name:'Плашки событий',desc:'Всплывающие отметки о падении, столкновении, достижении предела.'},
  {cat:'scene',key:'energy',type:'toggle',def:true,
   name:'Диаграмма энергии',desc:'Столбики кинетической, потенциальной и полной энергии.'},
  {cat:'scene',key:'grid',type:'toggle',def:true,
   name:'Координатная сетка',desc:'Разметка сцены с шагом в метрах. Без неё картинка чище, но труднее оценить масштаб.'},
  {cat:'scene',key:'gridKind',type:'select',def:'auto',
   name:'Разметка сцены',desc:'Клетка — это утверждение «клетка равна стольким-то метрам». На схемах, графиках и в чужих единицах метров нет, и решётка там навязывает структуру, которой нет. «По смыслу сцены» ставит клетку там, где метры есть, и редкие точки там, где их нет.',
   options:[['auto','По смыслу сцены'],['grid','Всегда клетка'],['dots','Всегда точки'],['none','Без разметки']]},
  {cat:'scene',key:'graphs',type:'toggle',def:true,
   name:'Графики под сценой',desc:'Зависимости величин от времени. Отключение немного разгружает слабые машины.'},
  {cat:'scene',key:'lineW',type:'range',def:1,min:0.6,max:2,step:0.1,unit:'×',
   name:'Толщина линий',desc:'Общий множитель для всех штрихов на сцене. Увеличьте при показе через проектор из дальнего ряда.'},
  {cat:'scene',key:'gridStepMode',type:'select',def:'auto',
   name:'Крупность сетки',desc:'Автоматика подбирает шаг под текущий зум; крупная и мелкая сдвигают его на один шаг в свою сторону.',
   options:[['auto','Автоматически'],['coarse','Крупнее'],['fine','Мельче']]},
  {cat:'scene',key:'gridLabels',type:'toggle',def:true,
   name:'Подпись шага сетки',desc:'Надпись «сетка N м» в углу сцены. На схемах и графиках не показывается: там клетка ничего не измеряет.'},
  {cat:'scene',key:'axisTicks',type:'toggle',def:true,
   name:'Числовые оси (риски с числами)',
   desc:'Оси координат с делениями и числами у делений: по ним координату видно сразу, а не через счёт клеток от начала. Выключите, если числа мешают смотреть на саму картину. На схемах и графиках — цепи, PV-диаграмме, спектрах — таких осей нет в любом случае: там сцена не измеряется в метрах.'},
  {cat:'scene',key:'hudSide',type:'select',def:'left',
   name:'Сторона панели показаний',desc:'Слева — классика; справа может мешать PV-диаграмме и панели энергии.',
   options:[['left','Слева'],['right','Справа']]},
  {cat:'scene',key:'hudScale',type:'range',def:1,min:0.8,max:1.6,step:0.1,unit:'×',
   name:'Размер панели показаний',desc:'Множитель шрифта в панели показаний. Крупнее — виднее с задних парт.'},
  {cat:'scene',key:'numPrec',type:'select',def:2,
   name:'Точность чисел в показаниях',desc:'Сколько знаков после запятой выводить в панели показаний.',
   options:[[1,'1 знак'],[2,'2 знака'],[3,'3 знака']]},
  {cat:'scene',key:'clockShow',type:'toggle',def:true,
   name:'Часы t в шапке',desc:'Текущее время симуляции над сценой (на компьютере).'},
  {cat:'scene',key:'timeline',type:'toggle',def:true,
   name:'Шкала времени под сценой',desc:'Полоса перемотки: можно вернуться к любому моменту расчёта и рассмотреть его покадрово. Отключите, если не нужна — расчёт станет чуть легче.'},
  {cat:'scene',key:'labelFix',type:'toggle',def:true,
   name:'Разводить подписи на сцене',desc:'Автоматически сдвигает наехавшие друг на друга подписи и возвращает в кадр уехавшие за край. Выключите, если хотите видеть их строго там, где они рассчитаны.'},

  {cat:'scene',key:'handles',type:'select',def:'hover',
   name:'Ручки перетаскивания',desc:'Кружки на телах, за которые их можно тянуть. По умолчанию всплывают только под курсором — сцена остаётся чистой, но подсказка никуда не делась.',
   options:[['hover','Под курсором'],['always','Показывать всегда'],['never','Не показывать']]},
  {cat:'scene',key:'axes',type:'toggle',def:false,
   name:'Оси координат',desc:'Тонкие оси x и y через начало отсчёта с отметкой нуля — сразу видно, откуда считаются координаты.'},
  {cat:'scene',key:'edgeRuler',type:'toggle',def:false,
   name:'Линейки по краям кадра',desc:'Шкалы сверху и слева, как в графических редакторах: показывают, какие метры сейчас в кадре.'},
  {cat:'scene',key:'crosshair',type:'toggle',def:false,
   name:'Перекрестие курсора',desc:'Пунктирные линии через весь кадр от указателя — помогают точно совместить точку с телом или делением.'},
  {cat:'scene',key:'miniMap',type:'toggle',def:false,
   name:'Мини-карта сцены',desc:'Окошко в углу: вся сцена целиком и рамка того, что сейчас видно. Удобно, когда зумом ушли далеко.'},
  {cat:'scene',key:'sceneTitle',type:'toggle',def:false,
   name:'Название сцены на картинке',desc:'Подпись симуляции внизу кадра — снимок экрана становится самодостаточным.'},

  {cat:'look',key:'bgStyle',type:'select',def:'plain',
   name:'Фон сцены',desc:'Подложка под рисунком. «Тетрадь» и «миллиметровка» ближе к бумажному черновику, «точки» — к макетным программам.',
   options:[['plain','Сплошной'],['paper','Тетрадь в клетку'],['mm','Миллиметровка'],['dots','Точки'],['dark','Тёмная лаборатория']]},
  {cat:'look',key:'gridAlpha',type:'range',def:1,min:0.2,max:2,step:0.1,unit:'×',
   name:'Насыщенность сетки',desc:'Насколько заметны линии координатной сетки.'},
  {cat:'look',key:'sceneFont',type:'select',def:'hand',
   name:'Шрифт подписей на сцене',desc:'Моноширинный ровно выстраивает числа в столбик, пропорциональный компактнее.',
   options:[['hand','От руки'],['mono','Моноширинный'],['sans','Без засечек'],['serif','С засечками']]},
  {cat:'look',key:'labelSize',type:'range',def:11,min:9,max:16,step:0.5,unit:' px',
   name:'Кегль подписей на сцене',desc:'Размер надписей у тел и векторов. Крупнее — видно с задней парты.'},
  {cat:'look',key:'labelHalo',type:'toggle',def:true,
   name:'Ореол под подписями',desc:'Тонкая обводка цветом фона: подпись, легшая на линию или стрелку, остаётся читаемой.'},
  {cat:'look',key:'arrowScale',type:'range',def:1,min:0.6,max:2,step:0.1,unit:'×',
   name:'Размер наконечников стрелок',desc:'Величина «оперения» у векторов сил, скоростей и полей.'},
  {cat:'look',key:'panelAlpha',type:'range',def:93,min:40,max:100,step:1,unit:' %',
   name:'Непрозрачность плавающих панелей',desc:'Насколько панели показаний и энергии перекрывают рисунок под собой.'},
  {cat:'look',key:'uiMode',type:'select',def:'auto',
   name:'Вид интерфейса',desc:'Телефонный вид — тонкая шапка, ящик тем и плавающая панель — включается сам, когда управление идёт пальцем на маленьком экране. Узкое окно на компьютере телефоном не считается. Здесь вид можно задать вручную.',
   options:[['auto','Определять автоматически'],['desktop','Компьютерный'],['mobile','Телефонный']]},
  {cat:'look',key:'deskLayout',type:'select',def:'bench',
   name:'Раскладка на компьютере',desc:'«Стенд» (9.0): слева конспект, справа прибор — сцена, пульт и дека с параметрами, показаниями и графиками; содержание выдвигается кнопкой в шапке. «Колонки» — прежний вид: инструменты, список тем, конспект и сцена рядом.',
   options:[['bench','Стенд'],['classic','Колонки']]},
  {cat:'look',key:'railSide',type:'select',def:'left',
   name:'Панель инструментов',desc:'С какой стороны экрана держать колонку инструментов.',
   options:[['left','Слева'],['right','Справа']]},

  {cat:'behav',key:'level',type:'select',def:'school',
   name:'Уровень изложения',desc:'«Вуз» добавляет в темы раздел с выводами через векторы, производные и интегралы — там, где он уже написан. Переключатель есть и в шапке темы (6.0.0).',
   options:[['school','Школа'],['uni','Школа и вуз']]},
  {cat:'behav',key:'glossary',type:'toggle',def:false,
   name:'Термины в конспекте',desc:'Первое упоминание понятия подчёркнуто пунктиром: наведите или нажмите — откроется короткое определение и ссылка на тему, где оно вводится (4.0.0).'},
  {cat:'behav',key:'autoplay',type:'toggle',def:false,
   name:'Запускать время сразу',desc:'Симуляция начинает считать, как только вы её открыли, без нажатия на пуск.'},
  {cat:'behav',key:'headerTuck',type:'toggle',def:true,
   name:'Прятать шапку темы при чтении',desc:'Когда листаете конспект вниз, заголовок и вкладки уезжают вверх и освобождают место тексту; лёгкая прокрутка вверх возвращает их.'},
  {cat:'behav',key:'startScreen',type:'select',def:'home',
   name:'При запуске',desc:'Главный экран — продолжить с того же места, «Мой путь» на сегодня и все разделы. Или сразу последняя тема, как было до 2.1.',
   options:[['home','Главный экран'],['last','Сразу тема']]},
  {cat:'behav',key:'restore',type:'toggle',def:true,
   name:'Открывать последнюю тему',desc:'При следующем запуске приложение вернётся туда, где вы остановились.'},
  {cat:'behav',key:'eventPause',type:'toggle',def:true,
   name:'Останавливать время на событиях',desc:'Падение, столкновение, срыв — таймер встаёт, чтобы рассмотреть момент. Выключите, и события будут лишь помечаться плашкой.'},
  {cat:'behav',key:'confirmReset',type:'toggle',def:false,
   name:'Подтверждать сброс симуляции',desc:'Перед сбросом по кнопке или клавише R появится вопрос — защита от случайного нажатия.'},
  {cat:'behav',key:'defSpeed',type:'select',def:1,
   name:'Скорость времени при запуске',desc:'С каким множителем времени открывается приложение.',
   options:[[0.5,'0.5× — замедленно'],[1,'1× — обычная'],[2,'2×'],[4,'4×']]},
  {cat:'behav',key:'zoomInvert',type:'toggle',def:false,
   name:'Инвертировать зум колесом',desc:'Поменять направление: колесо от себя будет отдалять, а не приближать.'},
  {cat:'behav',key:'zoomSens',type:'range',def:1,min:0.4,max:2.5,step:0.1,unit:'×',
   name:'Чувствительность зума колесом',desc:'Насколько быстро колесо мыши и тачпад меняют масштаб. Жест двумя пальцами не масштабируется — он следует прямо за пальцами.'},
  {cat:'behav',key:'keyZoomStep',type:'range',def:1.8,min:1.2,max:2.6,step:0.1,unit:'×',
   name:'Шаг зума кнопками',desc:'Во сколько раз меняется масштаб по кнопкам «+/−» и клавишам.'},
  {cat:'behav',key:'autoFit',type:'toggle',def:true,
   name:'Вписывать сцену при повороте',desc:'При повороте телефона или изменении окна вид заново подгоняется под сцену. Выключите, чтобы зум и панорама не сбрасывались.'},
  {cat:'behav',key:'mAutoOpen',type:'toggle',def:true,
   name:'Телефон: открывать симуляцию сразу',desc:'При выборе темы на телефоне симуляция разворачивается сама. Выключите, чтобы начинать с конспекта и открывать её кнопкой ▷.'},

  {cat:'perf',key:'quality',type:'select',def:'high',
   name:'Качество отрисовки',desc:'На высоком включены следы тел, чёткость под плотные экраны и мелкая сетка.',
   options:[['high','Высокое — следы, чёткость, мелкая сетка'],['med','Среднее'],['low','Экономное — без следов, без сглаживания']]},
  {cat:'perf',key:'bgPause',type:'toggle',def:true,
   name:'Останавливать время в фоне',desc:'Пока вкладка свёрнута или сцена скрыта, расчёт не идёт и ноутбук не греется.'},
  {cat:'perf',key:'fps',type:'select',def:0,
   name:'Ограничение частоты кадров',desc:'Реже перерисовывать сцену. Точность расчёта не меняется — шаг физики остаётся прежним.',
   options:[[0,'Без ограничения'],[60,'60 кадров в секунду'],[30,'30 кадров'],[24,'24 кадра — самый экономный']]},
  {cat:'perf',key:'dprCap',type:'select',def:0,
   name:'Чёткость на плотных экранах',desc:'Предел разрешения холста. 1× заметно разгружает слабые устройства с retina-экраном ценой лёгкой нечёткости.',
   options:[[0,'Автоматически'],[1,'1× — экономно'],[2,'2× — максимум']]},
  {cat:'perf',key:'graphEvery',type:'select',def:6,
   name:'Плотность точек графиков',desc:'Как часто запоминать точку для графиков под сценой. Реже — легче для памяти на длинных прогонах.',
   options:[[3,'Часто — плавные кривые'],[6,'Обычно'],[12,'Редко — экономно']]},
  {cat:'perf',key:'autoEco',type:'toggle',def:true,
   name:'Экономный режим сам, если устройство не успевает',desc:'Если сцена несколько секунд идёт медленнее 24 кадров в секунду, пособие один раз само включит экономное качество и скажет об этом.'},
  {cat:'perf',key:'fpsShow',type:'toggle',def:true,
   name:'Счётчик кадров',desc:'Показатель fps в правом нижнем углу (на компьютере).'},

  {cat:'rec',key:'videoQ',type:'select',def:'med',
   name:'Качество записи',desc:'Чем выше, тем крупнее файл. Для показа в классе обычно хватает среднего.',
   options:[['low','Экономное — 2,5 Мбит/с, 24 кадра'],['med','Среднее — 8 Мбит/с, 30 кадров'],
            ['high','Высокое — 16 Мбит/с, 60 кадров'],['max','Максимальное — 40 Мбит/с, 60 кадров, 2×']]}
];
let prefCat='quick';
function prefGet(k){ const v=S.settings[k]; return v===undefined? PREF_DEFAULTS[k] : v; }
function prefSet(k,v){ S.settings[k]=v; applySettings(); renderPrefs(); renderPrefsSide(); }

function renderPrefsSide(){
  const box=$('#prefs-side'); if(!box) return;
  // сколько настроек раздела отличается от исходных — видно, где вы уже что-то меняли
  const changed=id=>PREFS.filter(p=>p.cat===id&&String(prefGet(p.key))!==String(p.def)).length;
  // на телефоне список разделов — отдельный экран, и у него свой заголовок и крестик
  box.innerHTML=`<div class="prefs-side-top"><h3>Настройки</h3><button class="iconbtn" id="prefs-close2" title="Закрыть" aria-label="Закрыть настройки"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`+
    '<div class="grp">Разделы</div>'+PREF_CATS.map(c=>{ const n=changed(c.id);
    return `<button class="prefs-cat${c.id===prefCat?' on':''}" data-cat="${c.id}">
       <svg viewBox="0 0 24 24">${c.icon}</svg><span>${c.name}</span>${n?`<b class="pc-n" title="Изменено настроек: ${n}">${n}</b>`:''}</button>`; }).join('');
  box.querySelectorAll('.prefs-cat').forEach(b=>b.onclick=()=>{
    prefCat=b.dataset.cat;
    // подсветку переключаем сразу здесь: перерисовывается только правая часть,
    // поэтому сам список разделов иначе остался бы со старой отметкой
    box.querySelectorAll('.prefs-cat').forEach(x=>x.classList.toggle('on',x===b));
    $('#prefs-search').value=''; renderPrefs();
    prefsScreen('main');
  });
  const kr=box.querySelector('#prefs-close2'); if(kr) kr.onclick=closePrefs;
}
function bySegments(p){
  return p.options.length<=4 && p.options.every(o=>String(o[1]).length<=15) && p.options.reduce((a,o)=>a+String(o[1]).length,0)<=40;
}
function prefRow(p){
  const v=prefGet(p.key), isDef=String(v)===String(p.def);
  let ctl='';
  if(p.type==='toggle')
    ctl=`<label class="sw-t"><input type="checkbox" data-k="${p.key}" ${v?'checked':''}><i></i></label>`;
  else if(p.type==='select'&&bySegments(p))
    /* Два-четыре коротких варианта видны сразу и выбираются одним нажатием:
       выпадающий список прятал их и требовал двух. */
    ctl=`<div class="seg" role="radiogroup" data-seg="${p.key}">${p.options.map(([ov,ot])=>
      `<button role="radio" aria-checked="${String(ov)===String(v)}" class="${String(ov)===String(v)?'on':''}" data-v="${ov}">${ot}</button>`).join('')}</div>`;
  else if(p.type==='select')
    ctl=`<select data-k="${p.key}">${p.options.map(([ov,ot])=>
      `<option value="${ov}"${String(ov)===String(v)?' selected':''}>${ot}</option>`).join('')}</select>`;
  else if(p.type==='color')
    ctl=`<input type="color" data-k="${p.key}" value="${v}"><span class="pset-val">${v}</span>`;
  else if(p.type==='range')
    ctl=`<input type="range" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}">
         <span class="pset-val">${v}${p.unit||''}</span>`;
  const reset=isDef?'':`<button class="pset-reset" data-reset="${p.key}" title="Вернуть значение по умолчанию">
      <svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>`;
  return `<div class="pset" data-search="${(p.name+' '+p.desc).toLowerCase()}">
      <div class="pset-l"><div class="pset-name">${p.name}</div><div class="pset-desc">${p.desc}</div></div>
      <div class="pset-c">${reset}${ctl}</div></div>`;
}
function renderPrefs(){
  const body=$('#prefs-body'); if(!body) return;
  const q=($('#prefs-search').value||'').trim().toLowerCase();
  /* Неизвестный раздел не должен ронять весь экран настроек: разделы
     переименовывают и убирают, а имя раздела могли запомнить или передать
     снаружи. Не нашли — показываем первый, а не падаем на cat.name. */
  const cat=PREF_CATS.find(c=>c.id===prefCat)||PREF_CATS[0];
  prefCat=cat.id;
  $('#prefs-title').textContent = q? 'Поиск по настройкам' : cat.name;
  if(q){
    // при поиске показываем совпадения из всех разделов сразу
    const hits=PREFS.filter(p=>(p.name+' '+p.desc).toLowerCase().includes(q));
    const keys=KEYS.filter(([k,v])=>(k+' '+v).toLowerCase().includes(q));
    let html='';
    if(hits.length){
      const byCat={};
      for(const p of hits) (byCat[p.cat]=byCat[p.cat]||[]).push(p);
      for(const c of PREF_CATS) if(byCat[c.id])
        html+=`<div class="pset-h">${c.name}</div>`+byCat[c.id].map(prefRow).join('');
    }
    if(keys.length)
      html+=`<div class="pset-h">Горячие клавиши</div><div class="prefs-keys">`+
        keys.map(([k,v])=>`<div class="kb"><span>${v}</span><kbd>${k}</kbd></div>`).join('')+`</div>`;
    body.innerHTML = html || `<div class="prefs-empty">Ничего не найдено по запросу «${q}».</div>`;
  } else if(prefCat==='quick'){
    body.innerHTML=mainPrefsPage();
    attachMainPrefs(body);
  } else if(prefCat==='keys'){
    body.innerHTML=`<div class="pset-h">Клавиши и мышь</div><div class="prefs-keys">`+
      KEYS.map(([k,v])=>`<div class="kb"><span>${v}</span><kbd>${k}</kbd></div>`).join('')+`</div>`;
  } else if(prefCat==='data'){
    let bytes=0, keysN=0;
    try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i);
      if(k&&k.startsWith('physim.')){ keysN++; bytes+=(localStorage.getItem(k)||'').length; } } }catch(_){}
    const presets=(()=>{ try{ return Object.keys(LS.get('presets',{})).length; }catch(_){ return 0; } })();
    body.innerHTML=`
      <div class="pset-h">Что хранится на этом компьютере</div>
      <div class="prefs-stat">
        <div><b>${keysN}</b>записей</div>
        <div><b>${(bytes/1024).toFixed(1)} КБ</b>занято</div>
        <div><b>${presets}</b>своих наборов</div>
      </div>
      <div class="pset-desc" style="margin:10px 0 4px">Данные никуда не отправляются и остаются только в этом браузере.</div>
      <div class="pset"><div class="pset-l"><div class="pset-name">Сбросить настройки</div>
        <div class="pset-desc">Вернуть внешний вид, сцену и качество к исходным значениям. Наборы и пометки не тронутся.</div></div>
        <div class="pset-c"><button class="btn" id="pref-reset-all">Сбросить</button></div></div>
      <div class="pset"><div class="pset-l"><div class="pset-name">Удалить свои наборы параметров</div>
        <div class="pset-desc">Сохранённые вами состояния симуляций. Готовые примеры останутся.</div></div>
        <div class="pset-c"><button class="btn" id="pref-clear-presets">Удалить</button></div></div>
      <div class="pset"><div class="pset-l"><div class="pset-name">Очистить всё хранилище</div>
        <div class="pset-desc">Удаляет настройки, наборы и пометки. Отменить это будет нельзя.</div></div>
        <div class="pset-c"><button class="btn" id="pref-clear-all">Очистить</button></div></div>
      <div class="pset"><div class="pset-l"><div class="pset-name">Сохранить всё в файл</div>
        <div class="pset-desc">Настройки, наборы параметров, закладки, стиль инструментов и — главное — отметки о решённых задачах. Чтобы перенести на другое устройство или уберечь перед переустановкой.</div></div>
        <div class="pset-c"><button class="btn" id="pref-export">Скачать</button></div></div>
      <div class="pset"><div class="pset-l"><div class="pset-name">Загрузить из файла</div>
        <div class="pset-desc">Восстанавливает всё из ранее сохранённого файла, включая прогресс по задачам. Файлы старых версий тоже подходят.</div></div>
        <div class="pset-c"><button class="btn" id="pref-import">Выбрать файл</button>
          <input type="file" id="pref-import-file" accept="application/json" style="display:none"></div></div>
`;
    $('#pref-reset-all').onclick=()=>askConfirm('Внешний вид, сцена, поведение и качество вернутся к исходным значениям. Прогресс, наборы и пометки не тронутся.',()=>{
      LS.set('prefsUndo',Object.assign({},S.settings));
      S.settings=Object.assign({}, PREF_DEFAULTS); applySettings(); renderPrefs(); renderPrefsSide();
      toast('Настройки сброшены — «Главное → Вернуть как было» отменит');
    },'Сбросить настройки?',{ok:'Сбросить'});
    $('#pref-clear-presets').onclick=()=>askConfirm('Сохранённые вами состояния симуляций будут удалены. Готовые примеры останутся.',()=>{
      LS.set('presets',{}); renderPrefs(); toast('Наборы удалены');
    },'Удалить свои наборы?',{ok:'Удалить',danger:true});
    $('#pref-clear-all').onclick=()=>askConfirm('Настройки, прогресс по задачам и «Моему пути», наборы, заметки и пометки будут стёрты, а сохранённая офлайн-копия пособия — очищена. Отменить это нельзя: если прогресс нужен, сначала «Сохранить всё в файл».',
      ()=>clearAll(),'Очистить всё?',{ok:'Очистить всё',danger:true});
    /* В файл идёт ВСЁ, что пользователь нажил, а не одни настройки. Раньше
       отметки о решённых задачах (solved) в него не попадали: человек делал
       резервную копию, восстанавливал её и обнаруживал, что 380 задач снова
       не решены. Это же единственная защита перед переустановкой на
       телефоне, где обновление стирает хранилище. */
    $('#pref-export').onclick=()=>{
      const solved=Object.keys(S.solved||{}).length;
      const data=JSON.stringify({app:'physim',v:2,settings:S.settings,
        presets:LS.get('presets',{}),marks:S.marks,
        solved:S.solved,favs:S.favs,tstyle:S.tstyle,recent:S.recent,
        journal:LS.get('journal',null)},null,1);
      saveToFile('physim-данные.json',new Blob([data],{type:'application/json'}));
      toast(`Сохранено: решённых задач ${solved}`);
    };
    $('#pref-import').onclick=()=>$('#pref-import-file').click();
    $('#pref-import-file').onchange=e=>{
      const f=e.target.files&&e.target.files[0]; if(!f) return;
      const rd=new FileReader();
      rd.onload=()=>{
        try{
          const j=migrateKeys(JSON.parse(rd.result));
          if(j.app!=='physim') throw 0;
          if(j.settings) S.settings=Object.assign({}, PREF_DEFAULTS, j.settings);
          if(j.presets)  LS.set('presets',j.presets);
          if(j.marks){ S.marks=j.marks; LS.set('marks',S.marks); }
          /* Прогресс СЛИВАЕМ, а не заменяем: если человек успел решить
             что-то и на этом устройстве, копия не должна это стереть. */
          /* Файл мог быть сделан прежней версией, где отметка хранилась по
             порядковому номеру задачи. Переводим тем же кодом, что и при
             запуске, иначе загруженный архив расставил бы галочки мимо. */
          if(j.solved){ S.solved=Object.assign({}, S.solved, convertMarks(j.solved)); LS.set('solved',S.solved); }
          if(j.favs){ S.favs=[...new Set([...(S.favs||[]),...j.favs])]; LS.set('favs',S.favs); }
          if(j.tstyle){ S.tstyle=Object.assign({}, S.tstyle, j.tstyle); LS.set('tstyle',S.tstyle); }
          if(j.recent){ S.recent=j.recent; LS.set('recent',S.recent); }
          if(j.journal&&typeof mergeJournal==='function') mergeJournal(j.journal);
          applySettings(); renderPrefs(); renderTree(); renderPane();
          toast(j.solved?`Загружено, решённых задач ${Object.keys(S.solved).length}`:'Данные загружены');
        }catch(_){ toast('Это не файл настроек Phy.Sim'); }
      };
      rd.readAsText(f);
    };
  } else if(prefCat==='about'){
    const nSim=Object.keys(SIMS).length;
    const nTop=SECTIONS.reduce((a,s)=>a+s.topics.length,0);
    const nF=[].concat(...SECTIONS.map(s=>s.topics)).reduce((a,t)=>a+(t.formulas||[]).length,0);
    body.innerHTML=`
      <div class="pset-h">Phy.Sim</div>
      <div class="prefs-stat">
        <div><b>${SECTIONS.length}</b>разделов</div><div><b>${nTop}</b>тем</div>
        <div><b>${nF}</b>формул</div><div><b>${nSim}</b>симуляций</div>
      </div>
      <div class="prefs-about" style="margin-top:14px">
        Интерактивный курс физики по учебнику <b>Дж. Орира</b>, тома 1 и 2.
        Каждая формула связана с живой моделью: параметры можно менять и сразу видеть,
        что произойдёт.<br><br>
        Работает целиком в браузере, без интернета и установки — файл можно носить на флешке
        и открывать на любом компьютере. Всё, что вы настроите или сохраните,
        остаётся только на этом устройстве.<br><br>
        <b>Автор:</b> Бобожонов С.&nbsp;Ш. — студент первого курса факультета ИЯФИТ
        Ташкентского филиала НИЯУ МИФИ. Об ошибках и о том, чего здесь не хватает,
        пишите в личные сообщения в Телеграме.
      </div>
      <div class="prefs-links">
        <button class="btn" id="pref-keys">Горячие клавиши</button>
        <a class="btn" href="https://t.me/TheFirstSomi" target="_blank" rel="noopener">Автор: t.me/TheFirstSomi</a>
        <a class="btn" href="https://telegram.me/SOMITGC" target="_blank" rel="noopener">Telegram-канал</a>
      </div>`;
    const kb=$('#pref-keys'); if(kb) kb.onclick=()=>openPrefs('keys');
  } else if(prefCat==='ref'){
    body.innerHTML=refHTML();
    typeset(body);
    body.querySelectorAll('[data-ref]').forEach(b2=>b2.onclick=()=>{
      body.querySelectorAll('[data-ref]').forEach(x=>x.classList.toggle('primary',x===b2));
      body.querySelectorAll('.ref-body').forEach(x=>x.classList.toggle('hidden',x.dataset.p!==b2.dataset.ref));
    });
    body.querySelectorAll('.op-row').forEach(r=>r.onclick=e=>{
      e.stopPropagation();
      if(r.classList.contains('on')){ closeTechnique(); return; }
      openTechnique(r.dataset.op,null,r);
    });
  } else {
    const list=PREFS.filter(p=>p.cat===prefCat);
    body.innerHTML=`<div class="pset-h">${cat.name}</div>`+list.map(prefRow).join('');
  }
  // общие обработчики для всех отрисованных управляющих элементов
  body.querySelectorAll('[data-k]').forEach(el=>{
    const k=el.dataset.k, p=PREFS.find(x=>x.key===k);
    if(!p) return;
    if(p.type==='toggle') el.onchange=()=>prefSet(k,el.checked);
    else if(p.type==='color'){
      el.oninput=()=>{ S.settings[k]=el.value; if(k==='accentCustom') S.settings.accent='custom';
        const lab=el.parentElement.querySelector('.pset-val'); if(lab) lab.textContent=el.value; applySettings(); };
      el.onchange=()=>renderPrefs();
    }
    // у числовых настроек приводим тип: select всегда отдаёт строку
    else if(p.type==='select') el.onchange=()=>
      prefSet(k, typeof p.def==='number'? +el.value : el.value);
    else if(p.type==='range'){
      el.oninput=()=>{ S.settings[k]=+el.value;
        const lab=el.parentElement.querySelector('.pset-val');
        if(lab) lab.textContent=el.value+(p.unit||'');
        applySettings(); };
      el.onchange=()=>renderPrefs();
    }
  });
  body.querySelectorAll('[data-seg]').forEach(g=>{
    const k=g.dataset.seg, p=PREFS.find(x=>x.key===k); if(!p) return;
    g.querySelectorAll('button').forEach(b=>b.onclick=()=>prefSet(k, typeof p.def==='number'? +b.dataset.v : b.dataset.v));
  });
  body.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{
    const p=PREFS.find(x=>x.key===b.dataset.reset); prefSet(p.key,p.def);
  });
}
/* ======================= НАСТРОЙКИ: «ГЛАВНОЕ» =======================
   Всё, что меняют чаще всего, на одном экране и без выпадающих списков:
   тема — карточками с живым образцом, акцент — образцами цвета, размер
   текста — кнопками. Ниже — профили: готовые наборы («Проектор», «Чтение»)
   и свои, которые можно сохранить и передать другому кодом. */
const THEMES=[
  {id:'light', name_:'Бумага',   theme:'light',palette:'std',     c:['#ecead9','#fbfaf6','#1c1b18','#2346c8']},
  {id:'dark',  name_:'Графит',   theme:'dark', palette:'std',     c:['#121211','#1b1b19','#ebe8e0','#8ea4ff']},
  {id:'auto',  name_:'Как в системе',theme:'auto',palette:'std',  c:['#ecead9','#1b1b19','#1c1b18','#2346c8']},
  {id:'sepia', name_:'Сепия',   theme:'light',palette:'sepia',   c:['#f3eee3','#fbf8f0','#2a2318','#8a5a2b']},
  {id:'mint',  name_:'Мята',     theme:'light',palette:'mint',    c:['#eef4f1','#fbfdfc','#14211b','#0d9488']},
  {id:'nord',  name_:'Северная', theme:'dark', palette:'nord',    c:['#1f2530','#262e3b','#e6ebf2','#88c0d0']},
  {id:'oled',  name_:'Полночь',  theme:'dark', palette:'oled',    c:['#000000','#0a0a0d','#f0f0f4','#9184d9']},
  {id:'contrast',name_:'Контраст',theme:'light',palette:'contrast',c:['#ffffff','#ffffff','#000000','#3b2fb3']},
  // темы на движке themes.js — из пяти цветов
  ...Object.keys(typeof ENGINE_THEMES!=='undefined'?ENGINE_THEMES:{}).map(id=>themeCard(id,ENGINE_THEMES[id]))
];
const ACCENTS={ink:'#2346c8',violet:'#5b48e8',blue:'#3b82f6',teal:'#0d9488',amber:'#d97706',rose:'#e11d48',
  green:'#16a34a',indigo:'#4f46e5',orange:'#ea580c',pink:'#db2777',graphite:'#475569'};
const PRESET_PROFILES=[
  {name_:'Проектор',whatIs:'крупный текст, толстые линии, контраст',
   n:{fs:15,density:'roomy',lineW:1.6,labelSize:14,hudScale:1.4,theme:'light',palette:'contrast',arrowScale:1.4}},
  {name_:'Чтение',whatIs:'бумажная палитра, засечки, узкая колонка',
   n:{theme:'light',palette:'sepia',serifNotes:true,fs:13,lineH:1.85,readW:'narrow'}},
  {name_:'Вечер',whatIs:'тёмная северная палитра, тёплый акцент, спокойные анимации',
   n:{theme:'dark',palette:'nord',accent:'amber',motion:'calm'}},
  {name_:'Экономия',whatIs:'для слабых устройств: без анимаций, теней и лишней чёткости',
   n:{quality:'low',fps:30,motion:'off',ripple:false,shadows:'none',dprCap:1}}
];
function currentTheme(){
  const t=prefGet('theme'), p=prefGet('palette');
  if(p==='mine'){ const m=S.settings.mine; return m&&m.id?m.id:''; }
  const x=THEMES.find(y=>y.theme===t&&y.palette===p);
  return x?x.id:'';
}
function mainPrefsPage(){
  const th=currentTheme(), ac=prefGet('accent')||'ink', fs=prefGet('fs');
  const own=LS.get('profiles',{});
  const seg=(k,options)=>`<div class="seg" data-seg="${k}">${options.map(([v,t])=>
    `<button class="${String(prefGet(k))===String(v)?'on':''}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const mine=typeof myThemes==='function'?myThemes():[];
  const all=THEMES.concat(mine.map(t=>themeCard(t.id,t)));
  const r=S.settings.sched||{};
  const choice=(name_,sign)=>`<select class="q-sel" data-sched="${name_}">${all.filter(x=>x.id!=='auto').map(x=>
    `<option value="${x.id}"${x.id===sign?' selected':''}>${esc(x.name_)}</option>`).join('')}</select>`;
  const clockOf=(name_,sign)=>`<select class="q-sel q-h" data-sched="${name_}">${Array.from({length:24},(_,h)=>
    `<option value="${h}"${h===+sign?' selected':''}>${String(h).padStart(2,'0')}:00</option>`).join('')}</select>`;
  return `<div class="q">
  <section class="q-s"><h4>Тема</h4><div class="q-themes">${all.map(x=>
    `<div class="q-tcell"><button class="q-theme${x.id===th?' on':''}" data-theme-id="${x.id}" title="${esc(x.name_)}">
       <span class="q-prev" style="background:${x.c[0]}">${x.id==='auto'?`<span class="q-half" style="background:${x.c[1]}"></span>`:''}
         <span class="q-win" style="background:${x.c[1]}"><i style="background:${x.c[2]}"></i><i style="background:${x.c[2]};width:55%"></i><b style="background:${x.c[3]}"></b>${x.c[4]?`<em style="background:${x.c[4]}"></em>`:''}</span></span>
       <span class="q-name">${esc(x.name_)}</span></button>${/^my-/.test(x.id)?`<span class="q-tact"><button class="iconbtn" data-th-edit="${x.id}" title="Изменить тему">✎</button><button class="iconbtn" data-th-del="${x.id}" title="Удалить тему">×</button></span>`:''}</div>`).join('')}
    <button class="q-theme q-new" id="q-th-new" title="Собрать свою тему из пяти цветов"><span class="q-prev q-plus">＋</span><span class="q-name">Своя тема</span></button></div>
    <div class="q-ed hidden" id="q-ed"></div>
    <div class="q-th-io"><label class="btn ghost">Открыть тему из файла<input type="file" id="q-th-file" accept=".json,application/json" hidden></label>
      <span class="q-help">Тему можно передать кодом: «Код темы» в конструкторе, «Вставить код» в профилях ниже.</span></div>
    <div class="q-sched">
      <label class="chk"><input type="checkbox" id="q-sched-on"${r.on?' checked':''}> <span>День и ночь: менять тему по часам</span></label>
      <div class="q-sched-row${r.on?'':' off'}">днём ${choice('day',r.day||'light')} ночью ${choice('night',r.night||'dark')} с ${clockOf('from',r.from==null?21:r.from)} до ${clockOf('to',r.to==null?7:r.to)}</div>
    </div></section>
  <section class="q-s"><h4>Акцентный цвет</h4><div class="q-acc">${Object.keys(ACCENTS).map(k=>
    `<button class="q-sw${ac===k?' on':''}" data-acc="${k}" style="--c:${ACCENTS[k]}" title="${(PREFS.find(p=>p.key==='accent').options.find(o=>o[0]===k)||[0,k])[1]}"></button>`).join('')}
    <label class="q-sw q-own${ac==='custom'?' on':''}" title="Свой цвет" style="--c:${prefGet('accentCustom')}"><input type="color" id="q-own" value="${prefGet('accentCustom')}"></label></div></section>
  <section class="q-s"><h4>Текст</h4>
    <div class="q-row"><div class="q-fs"><button class="btn" data-fs="-0.5" title="Мельче">A−</button><b>${fs} pt</b><button class="btn" data-fs="0.5" title="Крупнее">A+</button></div>
      ${seg('serifNotes',[[true,'Книжный (Literata)'],[false,'Рубленый (Plex)']])}</div>
    <p class="q-sample">Сила, действующая на тело, равна произведению массы на ускорение: $F=ma$.</p></section>
  <section class="q-s"><h4>Интерфейс</h4>
    <div class="q-grid">
      ${document.documentElement.dataset.ui==='desktop'?`<span>Раскладка</span>${seg('deskLayout',[['bench','Стенд: конспект и прибор'],['classic','Колонки']])}`:''}
      <span>Плотность</span>${seg('density',[['compact','Плотно'],['cozy','Обычно'],['roomy','Просторно']])}
      <span>Анимации</span>${seg('motion',[['auto','Авто'],['full','Все'],['calm','Спокойно'],['off','Нет']])}
      <span>Углы</span><div class="q-rad"><input type="range" min="0" max="14" step="1" value="${prefGet('radius')}" id="q-rad"><b>${prefGet('radius')} px</b></div>
    </div></section>
  <section class="q-s"><h4>Профили</h4>
    <p class="q-help">Профиль — набор настроек одним нажатием. Применение запоминает, как было, — его можно вернуть.</p>
    <div class="q-prof">${PRESET_PROFILES.map((x,i)=>`<button class="pt-card" data-prof="${i}"><b>${x.name_}</b><span>${x.whatIs}</span></button>`).join('')}
      ${Object.keys(own).map(name_=>`<div class="pt-card q-mine"><b>${esc(name_)}</b><span>ваш профиль · ${Object.keys(own[name_]).length} настроек</span>
        <div class="q-mine-a"><button class="btn primary" data-mine="${esc(name_)}">Применить</button><button class="btn ghost" data-mine-del="${esc(name_)}" title="Удалить профиль">Удалить</button></div></div>`).join('')}</div>
    <div class="q-act">
      ${LS.get('prefsUndo',null)?'<button class="btn" id="q-undo">Вернуть как было</button>':''}
      <button class="btn" id="q-save">Сохранить текущие как профиль…</button>
      <button class="btn" id="q-code">Код для обмена</button>
      <button class="btn" id="q-paste">Вставить код</button>
    </div>
    <div class="q-codebox hidden" id="q-codebox"><textarea id="q-codetext" rows="3" spellcheck="false"></textarea>
      <div class="q-act"><button class="btn primary" id="q-code-go"></button><button class="btn ghost" id="q-code-x">Закрыть</button></div></div>
  </section></div>`;
}
/* какие настройки несёт профиль и код: всё, что отличается от исходного */
function changedSettings(){
  const out={};
  for(const p of PREFS){ const v=prefGet(p.key); if(String(v)!==String(p.def)) out[p.key]=v; }
  return out;
}
function applyProfile(n,name_){
  LS.set('prefsUndo',Object.assign({},S.settings));
  S.settings=Object.assign({},S.settings,n);
  applySettings(); renderPrefs(); renderPrefsSide();
  toast(`Профиль «${name_}» применён`);
}
function settingsCode(){
  const json=JSON.stringify(changedSettings());
  return 'PHYSIM1:'+btoa(unescape(encodeURIComponent(json)));
}
function parseCode(code){
  const m=/PHYSIM1:([A-Za-z0-9+/=]+)/.exec(String(code).replace(/\s+/g,''));
  if(!m) throw new Error('это не код настроек Phy.Sim');
  const n=migrateKeys(JSON.parse(decodeURIComponent(escape(atob(m[1])))));
  // только известные ключи известных типов: код пришёл снаружи
  const out={};
  for(const k in n){ const p=PREFS.find(x=>x.key===k); if(!p) continue;
    const v=n[k];
    if(p.type==='toggle'&&typeof v==='boolean') out[k]=v;
    else if(p.type==='range'&&typeof v==='number'&&isFinite(v)) out[k]=Math.min(p.max,Math.max(p.min,v));
    else if(p.type==='select'&&p.options.some(o=>String(o[0])===String(v))) out[k]=typeof p.def==='number'?+v:v;
    else if(p.type==='color'&&/^#[0-9a-f]{6}$/i.test(v)) out[k]=v; }
  return out;
}
function attachMainPrefs(body){
  typeset(body);
  body.querySelectorAll('[data-theme-id]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.themeId, x=typeof parseThemeId==='function'?parseThemeId(id):THEMES.find(y=>y.id===id);
    if(!x) return;
    changeThemeSmoothly(()=>{ S.settings.theme=x.theme; S.settings.palette=x.palette;
      if(x.palette==='mine') S.settings.mine=x.seed;
      // выбрали тему руками — расписание больше не спорит с выбором
      if(S.settings.sched&&S.settings.sched.on){ S.settings.sched.on=false; toast('Смена по часам выключена: тема выбрана вручную'); }
      applySettings(); });
    renderPrefs(); renderPrefsSide();
  });
  attachThemeBuilder(body);
  body.querySelectorAll('[data-acc]').forEach(b=>b.onclick=()=>prefSet('accent',b.dataset.acc));
  const own=body.querySelector('#q-own');
  own.oninput=()=>{ S.settings.accentCustom=own.value; S.settings.accent='custom'; own.parentElement.style.setProperty('--c',own.value); applySettings(); };
  own.onchange=()=>{ renderPrefs(); renderPrefsSide(); };
  body.querySelectorAll('[data-fs]').forEach(b=>b.onclick=()=>{
    const v=Math.min(16,Math.max(10,(+prefGet('fs')||12)+(+b.dataset.fs))); prefSet('fs',v); });
  body.querySelectorAll('[data-seg]').forEach(g=>{ const k=g.dataset.seg;
    g.querySelectorAll('button').forEach(b=>b.onclick=()=>{ const v=b.dataset.v;
      prefSet(k, v==='true'?true:v==='false'?false:v); }); });
  const rad=body.querySelector('#q-rad');
  rad.oninput=()=>{ S.settings.radius=+rad.value; rad.nextElementSibling.textContent=rad.value+' px'; applySettings(); };
  rad.onchange=()=>renderPrefsSide();
  body.querySelectorAll('[data-prof]').forEach(b=>b.onclick=()=>{ const x=PRESET_PROFILES[+b.dataset.prof]; applyProfile(x.n,x.name_); });
  body.querySelectorAll('[data-mine]').forEach(b=>b.onclick=()=>{ const own=LS.get('profiles',{}); if(own[b.dataset.mine]) applyProfile(own[b.dataset.mine],b.dataset.mine); });
  body.querySelectorAll('[data-mine-del]').forEach(b=>b.onclick=()=>askConfirm(`Удалить профиль «${b.dataset.mineDel}»?`,()=>{
    const own=LS.get('profiles',{}); delete own[b.dataset.mineDel]; LS.set('profiles',own); renderPrefs(); }));
  const undo=body.querySelector('#q-undo');
  if(undo) undo.onclick=()=>{ const wasBefore=LS.get('prefsUndo',null); if(!wasBefore) return;
    S.settings=wasBefore; LS.set('prefsUndo',null); applySettings(); renderPrefs(); renderPrefsSide(); toast('Настройки возвращены'); };
  const box=body.querySelector('#q-codebox'), text_=body.querySelector('#q-codetext'), go=body.querySelector('#q-code-go');
  text_.addEventListener('keydown',e=>e.stopPropagation());
  body.querySelector('#q-save').onclick=()=>{
    box.classList.remove('hidden'); text_.value=''; text_.placeholder='Название профиля, например «Мой вечерний»';
    text_.rows=1; go.textContent='Сохранить профиль'; text_.focus();
    go.onclick=()=>{ const name_=text_.value.trim().slice(0,40); if(!name_){ text_.focus(); return; }
      const own=LS.get('profiles',{}); own[name_]=changedSettings(); LS.set('profiles',own);
      toast(`Профиль «${name_}» сохранён`); renderPrefs(); };
  };
  body.querySelector('#q-code').onclick=()=>{
    box.classList.remove('hidden'); text_.rows=3; text_.value=settingsCode(); text_.select();
    go.textContent='Скопировать';
    go.onclick=()=>{ text_.select(); let ok_=false; try{ ok_=document.execCommand('copy'); }catch(_){}
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(text_.value).then(()=>toast('Код скопирован'),()=>{});
      else toast(ok_?'Код скопирован':'Выделите код и скопируйте'); };
  };
  body.querySelector('#q-paste').onclick=()=>{
    box.classList.remove('hidden'); text_.rows=3; text_.value=''; text_.placeholder='Вставьте код настроек PHYSIM1:… или темы PHYTHEME1:…';
    go.textContent='Применить код'; text_.focus();
    go.onclick=()=>{ try{
        if(/PHYTHEME1:|"формат"\s*:\s*"physim-theme"/.test(text_.value)&&typeof themeFromCode==='function'){ acceptTheme(themeFromCode(text_.value)); return; }
        const n=parseCode(text_.value);
        if(!Object.keys(n).length){ toast('В коде нет знакомых настроек'); return; }
        applyProfile(n,'из кода'); }catch(e){ toast('Не получилось: '+e.message); } };
  };
  body.querySelector('#q-code-x').onclick=()=>box.classList.add('hidden');
}

/* ======================= ОТКЛИК ИНТЕРФЕЙСА =======================
   Волна от точки нажатия, быстрые подсказки с горячей клавишей вместо
   системных (те появляются через секунду и без клавиши), подписи у
   кнопок верхней панели. Всё отключается в настройках. */
const WAVE='.btn,.iconbtn,.tbtn,.pt-card,.pt-chip,.pop .item,.tabs button,.path-tabs button,.sk-i,.aq-i,.dg-t,.prefs-cat,.seg button,.q-theme,.pr-grp,.topic-item';
function attachWave(){
  document.addEventListener('pointerdown',e=>{
    const root=document.documentElement;
    if(root.dataset.motion==='off'||root.dataset.motion==='calm'||root.dataset.ripple==='0') return;
    const el=e.target.closest&&e.target.closest(WAVE); if(!el||el.disabled) return;
    const r=el.getBoundingClientRect(); if(r.width<8||r.height<8) return;
    if(getComputedStyle(el).position==='static') el.style.position='relative';
    let box=el.querySelector(':scope>.rpl');
    if(!box){ box=document.createElement('span'); box.className='rpl'; el.append(box); }
    const d=Math.max(r.width,r.height)*2.2, w=document.createElement('i');
    w.style.width=w.style.height=d+'px';
    w.style.left=(e.clientX-r.left-d/2)+'px'; w.style.top=(e.clientY-r.top-d/2)+'px';
    box.append(w);
    setTimeout(()=>{ w.remove(); if(!box.childNodes.length) box.remove(); },600);
  },{passive:true});
}
let hintText=null, hintTimer=0;
function attachHints(){
  const tip=document.createElement('div'); tip.className='tip'; tip.setAttribute('role','tooltip'); document.body.append(tip);
  hintText=tip;
  const hide=()=>{ clearTimeout(hintTimer); tip.classList.remove('on'); };
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse') return;
    const mode=prefGet('tips'); if(mode==='native') return;
    const el=e.target.closest&&e.target.closest('.iconbtn,.tbtn,.btn,.op-chip,.f-solve');
    if(!el) return;
    // заголовок могли поменять после прошлого наведения — забираем свежий
    if(el.hasAttribute('title')){ el.dataset.tip=el.getAttribute('title'); el.removeAttribute('title'); }
    const t=el.dataset.tip; if(!t||mode==='off') return;
    clearTimeout(hintTimer);
    hintTimer=setTimeout(()=>{
      const m=/^(.*?)\s*\(([^()]*(?:Ctrl|Shift|Alt|Tab|Esc|Space|F\d+|^[A-Z0-9,.\[\]`+−-]$)[^()]*)\)\s*$/.exec(t);
      tip.innerHTML=m?`${esc(m[1])}<kbd>${esc(m[2])}</kbd>`:esc(t);
      tip.classList.add('on');
      const r=el.getBoundingClientRect(), tw=tip.offsetWidth, th=tip.offsetHeight;
      let x=r.left+r.width/2-tw/2, y=r.bottom+8;
      if(y+th>innerHeight-4) y=r.top-th-8;
      x=Math.max(6,Math.min(innerWidth-tw-6,x));
      tip.style.left=x+'px'; tip.style.top=y+'px';
    },320);
  });
  document.addEventListener('pointerout',e=>{ if(e.target.closest&&e.target.closest('.iconbtn,.tbtn,.btn,.op-chip,.f-solve')) hide(); });
  document.addEventListener('pointerdown',hide,true);
  addEventListener('scroll',hide,true);
  addEventListener('blur',hide);
}
function attachLabels(){
  for(const b of document.querySelectorAll('.topbar .iconbtn[data-label]')){
    if(b.querySelector('.lbl')) continue;
    const s=document.createElement('span'); s.className='lbl'; s.textContent=b.dataset.label; b.append(s);
  }
}
/* оттенки акцента: -300 (текст), -700 (заливка), -800 (тихая граница) — из
   одного цвета, иначе у «своего» акцента они оставались фиолетовыми */
function blend(a,b,t){
  const h=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
  const A=h(a),B=h(b);
  return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('');
}

/* Полная очистка. Раньше стиралось только хранилище, а состояние в памяти
   (прогресс, журнал, заметки) тут же записывалось обратно при следующем
   сохранении — и «очищенное» возвращалось. Теперь: хранилище, кэш
   офлайн-копии, служебный поток — и перезапуск страницы с чистого листа. */
function clearAll(){
  try{ const del=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i);
    if(k&&k.startsWith('physim.')) del.push(k); } del.forEach(k=>localStorage.removeItem(k)); }catch(_){}
  try{ sessionStorage.clear(); }catch(_){}
  // пока страница перезапускается, ничего не должно успеть записаться обратно
  LS.set=()=>{};
  const wait=[];
  try{ if(window.caches&&caches.keys) wait.push(caches.keys().then(ks=>Promise.all(ks.filter(k=>/physim/i.test(k)).map(k=>caches.delete(k))))); }catch(_){}
  try{ if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)
    wait.push(navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister())))); }catch(_){}
  toast('Всё очищено — пособие перезапускается');
  const next=()=>setTimeout(()=>location.reload(),600);
  Promise.all(wait).then(next,next);
}
/* Телефон: настройки в два шага — список разделов, затем раздел.
   На широком экране оба видны рядом, атрибут ни на что не влияет. */
function prefsScreen(m){ const p=$('#prefs'); if(p) p.dataset.m=m; }
function openPrefs(cat){
  if(cat) prefCat=cat;
  hideSceneToast();
  $('#prefs').classList.remove('hidden');
  prefsScreen(cat?'main':'list');
  renderPrefsSide(); renderPrefs();
  // на сенсоре фокус в поле поиска выдвигает клавиатуру ради ничего — не ставим
  if(document.documentElement.dataset.touch!=='1') setTimeout(()=>$('#prefs-search').focus(),30);
}
function closePrefs(){ $('#prefs').classList.add('hidden'); resize(); }
$$('#prefs-close').onclick=closePrefs;
$$('#prefs-back').onclick=()=>{ $('#prefs-search').value=''; renderPrefs(); prefsScreen('list'); };
$$('#prefs-search').oninput=()=>renderPrefs();
$$('#prefs').addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); closePrefs(); } });

