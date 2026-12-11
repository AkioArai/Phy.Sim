/* ===================== МАСТЕРСКАЯ =====================
   Своя симуляция без программирования: человек описывает явление словами,
   копирует задание (инструкция + описание) в любой ИИ, вставляет ответ —
   и запускает. Модель исполняется в песочнице (sandbox.js); здесь — всё
   вокруг: список своих симуляций, редактор, проверка с отчётом, который
   можно отправить ИИ обратно, инструкция с примерами, файлы и копирование.

   Текста и задач у самодельных симуляций нет намеренно: только модель —
   параметры, показания, графики, рисунок, ручки и зонд.                    */

/* ---------- Примеры из инструкции ----------
   Написаны настоящими функциями, а не строками: синтаксис проверяется сразу,
   и тесты прогоняют их через песочницу, как любой код от ИИ. На странице
   они не вызываются — в Мастерскую уходит текст их тела. */
function samplePendulum(){
  simulation({
    title: 'Маятник с затуханием',
    description: 'Математический маятник: точечный груз на невесомой нити. Уравнение θ″ = −(g/L)·sin θ − b·θ′ решается численно, поэтому большие углы честные; период малых колебаний T = 2π√(L/g).',
    params: [
      { type: 'group', label: 'Маятник' },
      { key: 'L', label: 'Длина нити', unit: 'м', min: 0.2, max: 3, step: 0.05, default: 1 },
      { key: 'th0', label: 'Начальный угол', unit: '°', min: -170, max: 170, step: 1, default: 40 },
      { type: 'group', label: 'Сопротивление' },
      { key: 'damp', label: 'Учитывать сопротивление воздуха', type: 'check', default: false },
      { key: 'b', label: 'Коэффициент затухания', unit: '1/с', min: 0, max: 2, step: 0.05, default: 0.3, if: p => p.damp },
    ],
    presets: [
      { name: 'Малые колебания: период не зависит от угла', values: { L: 1, th0: 5, damp: false } },
      { name: 'Почти вверх ногами', values: { L: 1, th0: 170, damp: false } },
      { name: 'Затухающие колебания', values: { L: 1.5, th0: 60, damp: true, b: 0.4 } },
    ],
    view: p => ({ x: [-p.L * 1.25, p.L * 1.25], y: [-p.L * 1.3, p.L * 0.35] }),

    init(p) {
      return { t: 0, th: p.th0 * deg, w: 0 };
    },
    step(s, dt, p) {
      const b = p.damp ? p.b : 0;
      s.w += (-(g / p.L) * Math.sin(s.th) - b * s.w) * dt;   // сначала угловая скорость…
      s.th += s.w * dt;                                     // …потом угол
      s.t += dt;
    },
    readouts(s, p) {
      const T0 = 2 * Math.PI * Math.sqrt(p.L / g);
      return [
        ['угол θ', s.th / deg, '°'],
        ['угловая скорость ω', s.w, 'рад/с'],
        ['период малых колебаний T₀', T0, 'с'],
      ];
    },
    graphs: [
      { label: 'θ(t) — угол', unit: '°', get: s => s.th / deg },
    ],
    draw(d, s, p) {
      const x = p.L * Math.sin(s.th), y = -p.L * Math.cos(s.th);
      d.ground(0.35, 0, -0.35, 0);                              // потолок: справа налево — штриховка сверху
      d.line(0, -p.L * 1.15, 0, 0, { color: 'line', dash: true });   // вертикаль
      d.line(0, 0, x, y, { color: 'ink2' });                    // нить
      d.pivot(0, 0);
      d.angle(0, 0, 0.3 * p.L, -Math.PI / 2, -Math.PI / 2 + s.th, { label: 'θ' });
      d.ball(x, y, 0.05 + 0.03 * p.L, { color: 'accent' });
      d.force(x, y, 0, -1, { kind: 'gravity', scale: 0.25 * p.L, label: 'mg' });
    },
    handles(s, p) {
      const a = p.th0 * deg;
      return [{
        x: p.L * Math.sin(a), y: -p.L * Math.cos(a), label: 'L и θ₀ — тяните',
        drag: (x, y) => ({ L: Math.hypot(x, y), th0: Math.atan2(x, -y) / deg }),
      }];
    },
  });
}
function sampleOutflow(){
  // Сосуд с отверстием в боковой стенке: закон Торричелли v = μ√(2gh)
  const Y0 = 0.4;                           // дно сосуда стоит на подставке высотой 0,4 м

  simulation({
    title: 'Истечение из сосуда',
    description: 'Вода вытекает через малое отверстие в стенке. Скорость струи по Торричелли v = μ√(2gh), уровень падает как dh/dt = −(s/S)·v; струя — парабола свободного падения.',
    params: [
      { key: 'H', label: 'Начальный уровень воды', unit: 'м', min: 0.2, max: 1.8, step: 0.05, default: 1.2 },
      { key: 'z', label: 'Высота отверстия над дном', unit: 'м', min: 0, max: 1, step: 0.05, default: 0.2 },
      { key: 'D', label: 'Диаметр сосуда', unit: 'см', min: 10, max: 80, step: 1, default: 40 },
      { key: 'dh', label: 'Диаметр отверстия', unit: 'мм', min: 2, max: 30, step: 1, default: 12 },
      { key: 'mu', label: 'Коэффициент расхода μ', min: 0.5, max: 1, step: 0.01, default: 0.62 },
    ],
    presets: [
      { name: 'Отверстие у дна: струя бьёт дальше всего вначале', values: { H: 1.6, z: 0, mu: 0.62 } },
      { name: 'Отверстие посередине', values: { H: 1.6, z: 0.8, mu: 0.62 } },
      { name: 'Идеальная жидкость: μ = 1', values: { H: 1.2, z: 0.2, mu: 1 } },
    ],
    view: { x: [-0.6, 2.4], y: [-0.25, 2.4] },

    init(p) {
      return { t: 0, h: p.H, done: false };      // h — уровень воды над дном
    },
    step(s, dt, p) {
      s.t += dt;
      if (s.done) return;
      const R = p.D / 200, r = p.dh / 2000;      // радиусы сосуда и отверстия, м
      const above = s.h - p.z;                    // высота воды над отверстием
      if (above <= 0) { s.done = true; s.stop = 'Вода опустилась до отверстия — течь перестала'; return; }
      const v = p.mu * Math.sqrt(2 * g * above);  // скорость струи
      s.h -= v * (r * r) / (R * R) * dt;          // убыль объёма = расход
    },
    readouts(s, p) {
      const above = Math.max(0, s.h - p.z), v = p.mu * Math.sqrt(2 * g * above);
      const tf = Math.sqrt(2 * (Y0 + p.z) / g);   // время полёта струи до пола
      return [['уровень h', s.h, 'м'], ['скорость струи v', v, 'м/с'], ['дальность струи', v * tf, 'м']];
    },
    graphs: [
      { label: 'h(t) — уровень', unit: 'м', get: s => s.h },
    ],
    draw(d, s, p) {
      const R = p.D / 200, yh = Y0 + p.z;
      d.ground(-0.6, 0, 2.4, 0);                  // пол
      d.rect(-R * 0.7, 0, R * 1.4, Y0, { color: 'ink3', fill: true });   // подставка
      d.liquid(-R, Y0, R, Y0 + s.h, { kind: 'water' });
      d.vessel(-R, R, Y0, Y0 + 2);
      const above = s.h - p.z;
      if (above > 0) {
        const v = p.mu * Math.sqrt(2 * g * above), tf = Math.sqrt(2 * yh / g), pts = [];
        for (let i = 0; i <= 24; i++) { const t = tf * i / 24; pts.push([R + v * t, yh - g * t * t / 2]); }
        d.jet(pts, 0.006 + p.dh / 4000, { kind: 'water' });
      }
      d.dimension(-R, Y0, -R, Y0 + s.h, 'h', { offset: 18 });
    },
    handles(s, p) {
      const R = p.D / 200;
      return [
        { x: 0, y: Y0 + p.H, label: 'уровень', drag: (x, y) => ({ H: y - Y0 }) },
        { x: R, y: Y0 + p.z, label: 'отверстие', drag: (x, y) => ({ z: y - Y0 }) },
      ];
    },
    probe(x, y, s, p) {
      const R = p.D / 200;
      if (Math.abs(x) > R || y < Y0 || y > Y0 + s.h) return null;   // не в воде
      const depth = Y0 + s.h - y;
      return ['глубина ' + depth.toFixed(2) + ' м', 'давление ' + (101.3 + 1000 * g * depth / 1000).toFixed(1) + ' кПа'];
    },
  });
}
function sampleBlock(){
  simulation({
    title: 'Брусок на наклонной плоскости',
    description: 'Брусок на плоскости с углом α и трением μ. Если tg α > μ, он скользит с ускорением a = g(sin α − μ cos α); иначе покоится, и трение покоя равно mg sin α.',
    params: [
      { key: 'a', label: 'Угол наклона α', unit: '°', min: 5, max: 60, step: 1, default: 30 },
      { key: 'L', label: 'Длина плоскости', unit: 'м', min: 1, max: 5, step: 0.1, default: 3 },
      { key: 'm', label: 'Масса бруска', unit: 'кг', min: 0.1, max: 10, step: 0.1, default: 2 },
      { key: 'mu', label: 'Коэффициент трения μ', min: 0, max: 1, step: 0.01, default: 0.2 },
      { key: 'forces', label: 'Показывать силы', type: 'check', default: true },
    ],
    presets: [
      { name: 'Скользит: tg α > μ', values: { a: 30, mu: 0.2 } },
      { name: 'Стоит: трения хватает', values: { a: 20, mu: 0.5 } },
      { name: 'Без трения: a = g sin α', values: { a: 30, mu: 0 } },
    ],
    view: p => ({ x: [-0.5, p.L + 0.4], y: [-0.7, p.L * 0.9 + 0.3] }),

    init(p) {
      return { t: 0, x: 0, v: 0, done: false };     // x — путь вдоль склона от вершины
    },
    step(s, dt, p) {
      s.t += dt;
      if (s.done) return;
      const a = p.a * deg, down = g * Math.sin(a), fr = p.mu * g * Math.cos(a);
      if (s.v === 0 && down <= fr) return;          // трение покоя держит брусок
      s.v += (down - fr) * dt;
      s.x += s.v * dt;
      if (s.x >= p.L) { s.x = p.L; s.done = true; s.stop = 'Брусок у основания плоскости'; }
    },
    readouts(s, p) {
      const a = p.a * deg, acc = Math.max(0, g * Math.sin(a) - p.mu * g * Math.cos(a));
      return [['ускорение', acc, 'м/с²'], ['скорость', s.v, 'м/с'], ['путь', s.x, 'м'],
              ['сила трения', p.mu * p.m * g * Math.cos(a), 'Н']];
    },
    graphs: [
      { label: 'v(t) — скорость', unit: 'м/с', get: s => s.v },
    ],
    draw(d, s, p) {
      const a = p.a * deg, H = p.L * Math.sin(a), B = p.L * Math.cos(a);
      d.ground(-0.4, 0, B + 0.3, 0);
      d.polygon([[0, 0], [B, 0], [0, H]], { color: 'ink2', fill: true });
      d.angle(B, 0, 0.45, Math.PI - a, Math.PI, { label: 'α' });
      // брусок: переносим начало в точку на склоне и поворачиваем вдоль склона
      const cx = s.x * Math.cos(a), cy = H - s.x * Math.sin(a), w = 0.4, h = 0.25;
      d.save();
      d.translate(cx, cy);
      d.rotate(-a);
      d.block(-w / 2, 0, w, h, { color: 'accent', label: 'm' });
      d.restore();
      if (p.forces) {
        const mx = cx + Math.sin(a) * h / 2, my = cy + Math.cos(a) * h / 2, k = 0.6 / (p.m * g);   // mg — стрелка 0,6 м
        const N = p.m * g * Math.cos(a), F = p.mu * N;
        d.force(mx, my, 0, -p.m * g, { kind: 'gravity', scale: k, label: 'mg' });
        d.force(mx, my, N * Math.sin(a), N * Math.cos(a), { kind: 'normal', scale: k, label: 'N' });
        if (F > 0) d.force(mx, my, -F * Math.cos(a), F * Math.sin(a), { kind: 'friction', scale: k, label: 'Fтр' });
      }
    },
    handles(s, p) {
      const a = p.a * deg;
      return [
        { x: 0, y: p.L * Math.sin(a), label: 'угол', drag: (x, y) => ({ a: Math.asin(clamp(y / p.L, 0, 1)) / deg }) },
        { x: p.L * Math.cos(a), y: 0, label: 'длина', drag: (x, y) => ({ L: x / Math.cos(a) }) },
      ];
    },
  });
}
function sampleText(f){
  const s=f.toString(), body_=s.slice(s.indexOf('{')+1,s.lastIndexOf('}')).replace(/^\n+|\s+$/g,'');
  const indent=Math.min(...body_.split('\n').filter(l=>l.trim()).map(l=>l.match(/^ */)[0].length));
  return body_.split('\n').map(l=>l.slice(indent)).join('\n');
}
const WORKSHOP_EXAMPLES=[
  {id:'ex-pendulum',title:'Маятник с затуханием',f:samplePendulum,whatIs:'ручка у шара, график угла, условное поле'},
  {id:'ex-vessel',title:'Истечение из сосуда',f:sampleOutflow,whatIs:'жидкость и струя, две ручки, зонд давления'},
  {id:'ex-incline',title:'Брусок на наклонной плоскости',f:sampleBlock,whatIs:'поворот фигуры, силы, событие-остановка'}
];

/* ---------- Инструкция для ИИ ---------- */
/* опц: уровень — 'school' | 'uni'; коротко — один пример вместо трёх
   (для ИИ с маленьким окном: бесплатные тарифы, локальные модели) */
const WORKSHOP_LEVELS={
  school:`Уровень — школьный курс (9–11 класс). Формулы — школьные: равноускоренное движение, законы Ньютона, сохранение энергии и импульса, газовые законы, закон Ома. Подписи и показания — простыми словами («скорость», «высота»), без производных и векторных обозначений в тексте. Параметров немного (3–6), каждый понятен без объяснений.`,
  uni:`Уровень — вузовский курс общей физики (как у Иродова, Савельева). Можно дифференциальные уравнения, интегрирование численно, векторные величины, фазовые портреты, точные и приближённые решения рядом для сравнения. В показаниях — величины, которые проверяют теорию (сохраняющиеся энергия, импульс, момент; период по формуле и измеренный). В description — уравнения модели.`};
function promptForAI(requestOf,opts){
  opts=opts||{};
  const samplesList=opts.shortly?WORKSHOP_EXAMPLES.slice(0,1):WORKSHOP_EXAMPLES;
  const pr=samplesList.map((x,i)=>`### Пример ${i+1}. ${x.title} (${x.whatIs})\n\n\`\`\`js\n${sampleText(x.f)}\n\`\`\``).join('\n\n');
  const problem=(requestOf||'').trim();
  return `# Задание: симуляция для приложения Phy.Sim (формат ${HOMEMADE_FORMAT})

Ты пишешь код интерактивной физической симуляции для учебного приложения Phy.Sim. Человек вставит твой код в «Мастерскую» приложения и запустит. Код выполняется в изолированной песочнице: нет страницы, DOM, canvas, сети, таймеров и хранилища. Панель параметров, показания, графики, управление временем, масштаб и инструменты приложение делает само — от тебя нужна только модель по описанному ниже формату.
${problem?`
Коротко, что попросили (полностью — в конце): ${problem.split('\n')[0].slice(0,200)}
`:''}
## Как действовать

1. Сначала физика, потом код: какие тела и величины, какие уравнения их связывают, какие допущения (точка, без трения, малые углы…). Запиши это в \`description\`.
2. Реши, что человек будет менять (params), что видеть (рисунок), что читать (readouts) и как это меняется со временем (graphs). Подбери 2–4 \`presets\`, каждый показывает отдельный случай.
3. Подбери \`view\` так, чтобы движение помещалось при любых параметрах и во всех presets: обычно это функция от p.
4. Напиши код и пройди список «Перед ответом проверь себя» в конце.

## ${opts.level==='uni'?'Уровень: вуз':'Уровень: школа'}

${WORKSHOP_LEVELS[opts.level==='uni'?'uni':'school']}

## Что прислать в ответ

Один блок кода \`\`\`js … \`\`\` целиком, без сокращений и без «…остальное как было». Внутри — ровно один вызов \`simulation({ ... })\`; выше него можно объявить свои константы и функции. Нельзя: import, require, fetch, document, window, canvas, setTimeout, setInterval, Math.random (для случайности есть seeded).

## Каркас

\`\`\`js
simulation({
  title: 'Короткое название',
  description: 'Какая модель: 2–4 предложения — допущения и уравнения',
  params: [ /* параметры, см. ниже */ ],
  presets: [ /* 2–4 готовых набора: каждый показывает свой случай */ ],
  view: { x: [xmin, xmax], y: [ymin, ymax] },   // что видно, в метрах; можно функцией p => ({ x: [...], y: [...] })
  init(p) { return { t: 0 /* … состояние … */ }; },
  step(s, dt, p) { /* … */ s.t += dt; },
  readouts(s, p) { return [['название', значение, 'единица']]; },
  graphs: [ { label: 'x(t) — координата', unit: 'м', get: (s, p) => s.x } ],
  draw(d, s, p) { /* рисунок через d, см. ниже */ },
  handles(s, p) { return []; },          // необязательно: ручки, которые тянут мышью
  probe(x, y, s, p) { return null; },    // необязательно: зонд — величины в точке
});
\`\`\`

## Параметры: params

- Число: \`{ key: 'm', label: 'Масса шара', unit: 'кг', min: 0.1, max: 10, step: 0.1, default: 1 }\`
- Флажок: \`{ key: 'air', label: 'Учитывать сопротивление воздуха', type: 'check', default: false }\`
- Выбор: \`{ key: 'mode', label: 'Опыт', type: 'select', options: [{ v: 'free', t: 'Свободное падение' }, { v: 'slope', t: 'По склону' }], default: 'free' }\`
- Заголовок группы: \`{ type: 'group', label: 'Начальные условия' }\`
- Поле видно не всегда: добавь \`if: p => p.air\`.

\`key\` — латиница без пробелов, уникальный. \`p\` — объект со значениями всех параметров: \`p.m\`, \`p.air\`, \`p.mode\`. Пользователь меняет параметр — модель запускается заново: снова вызывается \`init(p)\`. Угол в параметрах удобнее давать в градусах, а в формулах переводить: \`p.a * deg\`. Подбери min, max и default так, чтобы при любых значениях картинка помещалась и формулы не делились на ноль.

\`presets\` — готовые наборы: \`[{ name: 'Что показывает этот набор', values: { m: 2, air: true } }]\`.

## Время: init и step

- \`init(p)\` возвращает состояние \`s\` — обычный объект из чисел, строк, булевых значений и массивов. Обязательно \`s.t = 0\`.
- \`step(s, dt, p)\` продвигает модель на \`dt\` секунд: меняет \`s\` на месте и прибавляет \`s.t += dt\`. По умолчанию dt = 1/240 с; свой шаг — поле \`dt: 1/1000\` в simulation (от 0.00001 до 0.1).
- Интегрируй устойчиво: полу-неявный Эйлер (сначала скорость, потом координата) или \`rk4\`. Не вычисляй всё заново формулой от t, если система этого не позволяет.
- Остановить время на событии (удар, достигли цели, вода кончилась): \`s.stop = 'Шар коснулся земли'\`. Время встанет, сообщение покажется. Одно и то же сообщение второй раз не останавливает, поэтому заведи флаг: \`if (!s.done && условие) { s.done = true; s.stop = '…'; }\`, а после события \`step\` должен только двигать \`s.t\`.
- Неподвижная сцена (геометрия, оптическая схема, поле): \`static: true\` — тогда \`step\` и \`graphs\` не нужны.
- \`step\` должен быть быстрым: меньше 0,5 мс. До ~2000 частиц — нормально.

## Показания и графики

- \`readouts(s, p)\` → массив \`[название, число, единица]\`. Числа не округляй — приложение само форматирует. Вместо числа можно строку ('да', 'нет', 'вверх').
- \`graphs\` — графики по времени. \`get(s, p)\` возвращает число или массив до трёх чисел; для нескольких кривых добавь \`series: ['тело 1', 'тело 2']\`. Не больше 3–4 графиков.
- \`timeUnit: 'мин'\` — если время в модели не в секундах.

## Рисунок: draw(d, s, p)

Мир в метрах (или в своих единицах — тогда поставь \`schema: true\`, и оси без чисел), ось y направлена ВВЕРХ. \`view\` задаёт видимую область. Рисуй только методами \`d\`; координаты и радиусы фигур — в единицах мира, толщина линий \`width\`, размер текста \`size\`, смещения \`dx\`, \`dy\` и размер точек — в пикселях экрана.

Общие настройки \`o\` (последний аргумент, всё необязательно): \`color\` — цвет линии или тела; \`fill: true\` — лёгкая заливка тем же цветом, \`fill: 'имя'\` — сплошная заливка; \`width\` — толщина, px; \`dash: true\` — пунктир; \`alpha\` — прозрачность 0…1; \`label\` — подпись.

Простые фигуры:
- \`d.line(x1, y1, x2, y2, o)\` — отрезок (нить, стержень: \`width: 3\`).
- \`d.path([[x, y], …], o)\` — ломаная; \`o.close: true\` — замкнуть. \`d.polygon(points, o)\` — замкнутый многоугольник.
- \`d.rect(x, y, w, h, o)\` — прямоугольник, (x, y) — левый НИЖНИЙ угол.
- \`d.circle(x, y, r, o)\` — окружность (с \`fill\` — круг).
- \`d.dot(x, y, o)\` — точка размером \`o.size\` px. \`d.particles([[x, y], …], o)\` — много точек сразу (молекулы).
- \`d.trail([[x, y], …], o)\` — след траектории (бледная линия).
- \`d.text(x, y, 'текст', o)\` — текст; \`o.size\`, \`o.align: 'left' | 'center' | 'right'\`, \`o.bold\`, \`o.dx\`, \`o.dy\` (dy > 0 — выше).
- \`d.label(x, y, 'текст', o)\` — подпись у точки; сама уходит от наложений. Для подписей тел и величин лучше она.

Физические предметы:
- \`d.ball(x, y, r, o)\` — шар, тело-точка.
- \`d.block(x, y, w, h, o)\` — брусок, груз, тележка; (x, y) — левый нижний угол; заливка всегда лёгкая, цвета \`o.color\`; \`o.label\` пишется внутри.
- \`d.spring(x1, y1, x2, y2, o)\` — пружина; \`o.coils\` — число витков, \`o.radius\` — полуширина.
- \`d.ground(x1, y1, x2, y2, o)\` — опора со штриховкой справа по ходу: слева направо — штриховка снизу (пол), справа налево — сверху (потолок), снизу вверх — справа (стена).
- \`d.pivot(x, y)\` — шарнир, ось вращения.
- \`d.arrow(x1, y1, x2, y2, o)\` — стрелка (скорость, ускорение, поток); \`o.label\` у острия.
- \`d.force(x, y, Fx, Fy, o)\` — вектор силы из точки (x, y); \`o.scale\` — метров на ньютон (подбери, чтобы самая большая сила была ~1/4 сцены), \`o.kind\`: 'gravity', 'normal', 'friction', 'tension', 'elastic', 'buoyancy' — цвет по виду силы; \`o.label\`.
- \`d.angle(cx, cy, r, a0, a1, o)\` — дуга угла от a0 до a1 (радианы, от оси x против часовой) с подписью \`o.label\`.
- \`d.dimension(x1, y1, x2, y2, 'подпись', o)\` — размерная линия; \`o.offset\` — отступ, px.

Жидкости и тепло:
- \`d.vessel(x0, x1, yBottom, yTop, o)\` — сосуд; \`o.bottom: false\` — без дна (трубка).
- \`d.liquid(x0, y0, x1, y1, o)\` — жидкость в прямоугольнике, y1 — уровень; \`o.kind\`: 'water', 'oil', 'mercury', 'honey', 'blood'; \`o.surface\` — массив высот поверхности по ширине (для кривой поверхности).
- \`d.jet([[x, y], …], ширина, o)\` — струя (ширина в метрах, число или массив по точкам). \`d.drop(x, y, r, o)\` — капля.
- \`d.gas(x, y, w, h, { T, density })\` — газ: оттенок по температуре T, К.
- \`d.cylinder({ x, bottom, width, height, gasHeight, T, heat: 'heat' | 'cool' | 'insulated', molecules: [[0…1, 0…1], …] })\` — цилиндр с поршнем; x — середина.
- \`d.heater(x, y, w, { on, cold })\` — плита нагревателя или холодильника. \`d.thermometer(x, y, h, доля)\`, \`d.gauge(x, y, r, доля)\` — термометр и шкала прибора (доля 0…1).

Поясняющий текст внизу сцены: \`d.caption(['строка 1', ['важная строка', 'danger', true]])\`.

Поворот и сдвиг для наклонных тел: \`d.save(); d.translate(x, y); d.rotate(угол); …фигуры в своих координатах…; d.restore();\` — работает для простых фигур, предметов, стрелок и подписей.

### Цвета — только имена

ink, ink2, ink3 — чернила: основное, вторичное, бледное (контуры, нити, опоры); accent — главное тело; second — второе тело, вода; third — третье; danger — тепло, опасность; ok — «хорошо», равновесие; measure — размеры и измерения; line — бледные вспомогательные линии; canvas — цвет фона (закрыть что-то «дыркой»). Силы — gravity, normal, friction, tension, elastic, buoyancy. Температура — \`{ T: 450 }\` или \`'T:450'\`. Другие цвета («#ff0000», «red») приложение заменит ближайшими из палитры — не пиши их.

### Стиль

Строгий плоский чертёж, как в учебнике: тонкие линии, лёгкие заливки, без теней, бликов, градиентов, «реалистичных» текстур и пламени. Тело — простая фигура. Кроме чернил — 2–3 цвета на сцену. Подписи короткие (буква или «v = 3,2 м/с»). Не перегружай: главное явление должно быть видно сразу. Масштаб: важные предметы не мельче ~1/20 видимой области.

## Ручки: handles(s, p)

Квадратные ручки на рисунке, которые человек тянет мышью или пальцем; при этом меняются параметры. Возвращают массив:
\`{ x, y, label: 'подсказка', drag(x, y, p) { return { ключ: новоеЗначение }; } }\`
\`(x, y)\` — где ручка сейчас (обычно точка, которую задаёт параметр: начальное положение тела, уровень, конец нити); \`drag\` получает координаты указателя в мире и возвращает новые значения параметров (приложение само обрежет их до min…max и шага). Сделай 1–3 ручки на самое важное.

## Зонд: probe(x, y, s, p)

Человек щёлкает в точку сцены — покажи местные величины: массив коротких строк (до 6) или \`null\`, если там мерить нечего. Например, давление на глубине, скорость потока, поле в точке.

## Помощники (уже объявлены)

\`deg\` = π/180; \`g\` = 9.81; \`clamp(x, a, b)\`; \`lerp(a, b, k)\`; \`rk4(f, y, t, dt)\` — шаг Рунге — Кутты, где \`f(t, y)\` возвращает массив производных, \`y\` — массив; \`seeded(42)\` — генератор случайных чисел (вызов возвращает число от 0 до 1; одинаковое зерно — одинаковая картина).

## Частые ошибки (их находит проверка — лучше не допускать)

- Угол из параметров в градусах подставлен в \`Math.sin\` без \`* deg\`.
- Ось y считается направленной вниз: тело «падает» вверх. Здесь y — ВВЕРХ, g тянет к −y.
- \`s.t\` не растёт, или после события \`step\` продолжает менять тела — показания уходят.
- Деление на параметр, который может быть 0 (min: 0), или корень из отрицательного при краевых значениях → NaN.
- \`view\` подобран под default, а при max тело улетает за край; или наоборот, при min всё сжимается в точку.
- Цвета \`'#ff0000'\`, \`'red'\`, \`'rgba(…)'\` — приложение заменит ближайшими, пиши имена из палитры.
- Тяжёлый \`step\`: попарные взаимодействия тысяч частиц (O(n²)) или большие массивы в каждом шаге.
- \`readouts\` возвращает \`undefined\` или объект вместо числа; \`graphs.get\` возвращает строку.
- Свои функции вызываются как \`this.f()\` из стрелочных функций — объяви их выше \`simulation\` обычными функциями.
- Подписи наезжают друг на друга: подписывай \`d.label\` — она сама отходит, а длинный текст выноси в \`d.caption\`.

## Перед ответом проверь себя

1. Физика верная, единицы СИ (или указаны в unit), знаки и направления осей согласованы с картинкой (y вверх).
2. При крайних значениях всех параметров (min и max) нет деления на ноль, корня из отрицательного, NaN; сцена помещается во view.
3. \`s.t\` растёт в step; событие останавливает время один раз.
4. Каждый параметр на что-то влияет, каждое показание считается из состояния.
5. Рисунок строгий: имена цветов из палитры, ничего лишнего.
6. Есть \`description\` и 2–4 \`presets\`; при переключении каждого набора картинка помещается во \`view\`.

## ${opts.shortly?'Пример':'Примеры'}

${pr}

## Что нужно сделать

${problem||'(опишите здесь, какую симуляцию сделать: явление, что менять, что показывать)'}
`;
}

/* ---------- Хранилище ---------- */
const WS={tab:'list', currentOf:null, reports:{}, flow:{}};
function wsList(){ const l=LS.get('workshop',[]); return Array.isArray(l)?l.filter(x=>x&&x.id):[]; }
function wsSave(listOf){ LS.set('workshop',listOf); }
function wsFind(id){ return wsList().find(x=>x.id===id)||null; }
function wsRefresh(id,measOf){
  const l=wsList(), i=l.findIndex(x=>x.id===id); if(i<0) return null;
  l[i]=Object.assign({},l[i],measOf,{updated:Date.now()}); wsSave(l); return l[i];
}
function wsNew(fields){
  const z=Object.assign({id:'u'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),title:'Новая симуляция',request:'',code:'',
    format:HOMEMADE_FORMAT,created:Date.now(),updated:Date.now(),check:null},fields||{});
  const l=wsList(); l.unshift(z); wsSave(l); return z;
}
function wsTitle(code){
  const m=/title\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/.exec(cleanAICode(code)||''); return m?m[2].slice(0,90):null;
}

/* ---------- Отчёт проверки ---------- */
function wsErrorLine(e){
  return `${e.where?e.where:'code'}${e.line?', строка '+e.line:''}: ${e.msg}${e.preset?` (параметры: ${e.preset})`:''}`;
}
function wsReportForAI(entry,report,remark,withCode){
  const code2=cleanAICode(entry.code), linesOf=code2.split('\n');
  const chunk=L=>{ if(!L) return ''; const a=Math.max(1,L-2), b=Math.min(linesOf.length,L+2), out=[];
    for(let i=a;i<=b;i++) out.push(`${i===L?'>':' '} ${String(i).padStart(3)} | ${linesOf[i-1]}`); return '\n```\n'+out.join('\n')+'\n```'; };
  const err=(report.errors||[]), pr=(report.warnings||[]);
  let t=`Симуляция для Phy.Sim${report.metaOf?` «${report.metaOf.title}»`:''} не прошла автоматическую проверку. Исправь код по инструкции формата ${HOMEMADE_FORMAT} и пришли его целиком одним блоком \`\`\`js.\n`;
  if(!err.length&&!pr.length) t=`Симуляция для Phy.Sim${report.metaOf?` «${report.metaOf.title}»`:''} проходит проверку. Доработай её, как описано ниже, и пришли код целиком одним блоком \`\`\`js.\n`;
  if(err.length) t+=`\nОшибки (${err.length}):\n`+err.map((e,i)=>`${i+1}. ${wsErrorLine(e)}${e.params?`\n   значения: ${JSON.stringify(e.params)}`:''}${chunk(e.line)}`).join('\n');
  if(pr.length) t+=`\n\nПредупреждения (${pr.length}):\n`+pr.map((e,i)=>`${i+1}. ${wsErrorLine(e)}`).join('\n');
  const match=report.advices||(report.metaOf&&report.metaOf.advices)||[];
  if(match.length) t+=`\n\nСоветы (${match.length}):\n`+match.map((e,i)=>`${i+1}. ${wsErrorLine(e)}`).join('\n');
  if(remark&&remark.trim()) t+=`\n\nЗамечания от меня:\n${remark.trim()}`;
  if(withCode) t+=`\n\nТекущий код:\n\`\`\`js\n${code2}\n\`\`\``;
  return t;
}

/* ---------- Подсказки к описанию ----------
   Хорошее описание — половина успеха: ИИ угадывает меньше. Кнопки «структуры»
   дописывают заготовки строк, «идеи» — готовые описания, с которых легко начать. */
const REQUEST_STRUCTURE=[['Явление','Явление: '],['Менять','Менять (параметры): '],['Показывать','Показывать на рисунке: '],
  ['Показания','Показания (числа): '],['Графики','Графики по времени: '],['Ручки','Ручки (тянуть мышью): '],['Задача','Проверить на задаче: ']];
const WORKSHOP_IDEAS=[
  ['Бросок с сопротивлением','Тело бросают под углом к горизонту с учётом сопротивления воздуха F = −kv. Менять: скорость, угол, массу, k. Показывать траекторию с сопротивлением и без, дальность и высоту; графики vx(t) и vy(t). Ручка — вектор начальной скорости.'],
  ['Маятник Фуко','Маятник Фуко на широте φ: плоскость качаний поворачивается. Вид сверху: след груза-розетка. Менять: широту, длину, начальную амплитуду, ускорение времени. Показания: период поворота плоскости 24 ч / sin φ и измеренный угол поворота.'],
  ['LC-контур','Колебательный LC-контур с сопротивлением R. Схема, заряд на конденсаторе и ток в катушке; энергия перетекает между полями. Менять L, C, R. Графики q(t), I(t) и энергий. Показания: период по Томсону и измеренный.'],
  ['Эффект Доплера','Источник звука движется мимо неподвижного наблюдателя; волновые фронты — окружности. Менять скорость источника (до сверхзвуковой) и частоту. Показывать частоту, которую слышит наблюдатель, до и после пролёта; при v > c — конус Маха.'],
  ['Броуновское движение','Крупная частица в газе мелких молекул, которые её толкают. Менять температуру, массу частицы, число молекул. След частицы; график среднего квадрата смещения ⟨x²⟩(t) и прямая по Эйнштейну.'],
  ['Связанные маятники','Два одинаковых маятника, соединённых пружиной: биения, энергия переходит от одного к другому. Менять жёсткость связи и начальные отклонения. Графики углов обоих; показания — период биений по теории и измеренный.'],
  ['Заряд в поле','Заряженная частица в однородных электрическом и магнитном полях: циклоида, дрейф E×B. Менять q/m, E, B и начальную скорость. Показывать траекторию и вектор скорости; показания — скорость дрейфа E/B.'],
  ['Цикл Карно','Цикл Карно для идеального газа: цилиндр с поршнем и pV-диаграмма. Менять температуры нагревателя и холодильника, объёмы. Показания: работа за цикл, КПД измеренный и 1 − T₂/T₁.']];

/* ---------- Окно Мастерской ---------- */
const WORKSHOP_TABS=[['list','Мои симуляции'],['edit','Редактор'],['guide','Инструкция для ИИ']];
const WORKSHOP_ICON='<svg viewBox="0 0 24 24"><path d="M14.5 5.5l4 4M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13 7l4 4"/></svg>';
function buildWorkshop(){
  let p=document.getElementById('workshop'); if(p) return p;
  p=document.createElement('div'); p.id='workshop'; p.className='path wk hidden';
  p.setAttribute('role','dialog'); p.setAttribute('aria-label','Мастерская');
  p.innerHTML=`<div class="path-box">
    <div class="path-h">
      <div class="path-title">${WORKSHOP_ICON}Мастерская</div>
      <div class="path-tabs" role="tablist">${WORKSHOP_TABS.map(([id,name_])=>`<button role="tab" data-wt="${id}">${name_}</button>`).join('')}<i class="path-ink"></i></div>
      <button class="iconbtn path-x" title="Закрыть (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="path-body wk-body" id="wk-body"></div></div>`;
  document.body.append(p);
  p.querySelector('.path-x').onclick=closeWorkshop;
  p.addEventListener('pointerdown',e=>{ if(e.target===p) closeWorkshop(); });
  p.querySelectorAll('[data-wt]').forEach(b=>b.onclick=()=>workshopTab(b.dataset.wt));
  p.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); closeWorkshop(); } e.stopPropagation(); });
  return p;
}
function openWorkshop(tab,id){
  const p=buildWorkshop();
  if(id) WS.currentOf=id;
  if(typeof hideSceneToast==='function') hideSceneToast();
  p.classList.remove('hidden'); document.documentElement.classList.add('wk-on');
  if(typeof closePathPanel==='function'&&typeof pathOpen==='function'&&pathOpen()) closePathPanel();
  workshopTab(tab||WS.tab);
}
function closeWorkshop(){
  const p=document.getElementById('workshop'); if(!p) return;
  p.classList.add('hidden'); document.documentElement.classList.remove('wk-on');
}
const workshopOpen=()=>{ const p=document.getElementById('workshop'); return !!p&&!p.classList.contains('hidden'); };
function workshopTab(id){
  if(id==='edit'&&!(WS.currentOf&&wsFind(WS.currentOf))) id='list';
  WS.tab=id;
  const p=buildWorkshop(), body=p.querySelector('#wk-body');
  p.querySelectorAll('[data-wt]').forEach(b=>{ const on=b.dataset.wt===id; b.classList.toggle('on',on); b.setAttribute('aria-selected',on?'true':'false');
    if(b.dataset.wt==='edit') b.classList.toggle('hidden',!(WS.currentOf&&wsFind(WS.currentOf))); });
  const on=p.querySelector('[data-wt].on'), ink=p.querySelector('.path-ink');
  if(on&&ink){ ink.style.width=on.offsetWidth+'px'; ink.style.transform=`translateX(${on.offsetLeft}px)`; }
  body.scrollTop=0; body.innerHTML='';
  ({list:drawWorkshopList,edit:drawWorkshopEditor,guide:drawWorkshopPrompt})[id](body);
}
const wsDate=t=>{ try{ return new Date(t).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+', '+new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}); }catch(_){ return ''; } };
function wsStatus(z){
  if(!z.code||!z.code.trim()) return '<span class="wk-st">нет кода</span>';
  if(!z.check) return '<span class="wk-st">не проверена</span>';
  if(z.check.errorCount) return `<span class="wk-st bad">ошибок: ${z.check.errorCount}</span>`;
  return `<span class="wk-st good">проверена${z.check.warningCount?` · замечаний: ${z.check.warningCount}`:''}</span>`;
}
function drawWorkshopList(body){
  const l=wsList();
  body.innerHTML=`
    <section class="wk-how">
      <div class="wk-steps">
        <div><b>1</b><span>Опишите словами, какое явление показать и что в нём менять.</span></div>
        <div><b>2</b><span>Скопируйте задание и отправьте любому ИИ — ChatGPT, Claude, DeepSeek, GigaChat.</span></div>
        <div><b>3</b><span>Вставьте ответ, нажмите «Проверить» и «Запустить». Ошибки — одной кнопкой обратно в ИИ.</span></div>
      </div>
      <div class="wk-acts"><button class="btn primary" id="wk-new">Новая симуляция</button><button class="btn" id="wk-paste">Вставить готовый код</button>
        <label class="btn wk-file">Открыть файл<input type="file" id="wk-file" accept=".js,.txt,text/javascript,text/plain" hidden></label></div>
    </section>
    <h3 class="wk-h">Мои симуляции</h3>
    ${l.length?`<div class="wk-grid">${l.map(z=>`<div class="wk-card" data-id="${esc(z.id)}">
        <b>${esc(z.title||'Без названия')}</b><span>${wsDate(z.updated)} · ${wsStatus(z)}</span>
        ${z.description?`<p class="wk-cdesc">${esc(z.description.slice(0,170))}${z.description.length>170?'…':''}</p>`:z.request?`<p>${esc(z.request.slice(0,140))}${z.request.length>140?'…':''}</p>`:''}
        <div class="wk-row"><button class="btn primary" data-act="run"${z.code&&z.code.trim()?'':' disabled'}>Запустить</button><button class="btn" data-act="edit">Править</button>
          <button class="btn ghost" data-act="dup" title="Копия — чтобы попробовать другой вариант, не трогая этот">Копия</button>
          <button class="btn ghost" data-act="copy" title="Скопировать код — чтобы отправить другу">Код</button><button class="btn ghost" data-act="file" title="Скачать файл .js">Файл</button>
          <button class="btn ghost" data-act="del" title="Удалить">Удалить</button></div></div>`).join('')}</div>`
      :`<p class="wk-empty">Пока пусто. Начните с «Новой симуляции» или посмотрите примеры ниже — это те же примеры, что ИИ видит в инструкции.</p>`}
    <h3 class="wk-h">Примеры</h3>
    <div class="wk-grid">${WORKSHOP_EXAMPLES.map(x=>`<div class="wk-card wk-ex" data-ex="${x.id}"><b>${esc(x.title)}</b><span>${esc(x.whatIs)}</span>
      <div class="wk-row"><button class="btn primary" data-act="run">Запустить</button><button class="btn" data-act="copy">Сделать копию</button></div></div>`).join('')}</div>
    <p class="wk-note">Самодельные симуляции хранятся только на этом устройстве. Чтобы перенести или поделиться — «Код» или «Файл», а на другом устройстве «Вставить готовый код». Модель выполняется в песочнице: ей недоступны ваши заметки, прогресс и сеть.</p>`;
  body.querySelector('#wk-new').onclick=()=>{ const z=wsNew(); WS.currentOf=z.id; workshopTab('edit'); setTimeout(()=>{ const t=document.getElementById('wk-req'); if(t) t.focus(); },60); };
  body.querySelector('#wk-paste').onclick=()=>{ const z=wsNew({title:'Вставленный код'}); WS.currentOf=z.id; workshopTab('edit'); setTimeout(()=>{ const t=document.getElementById('wk-code'); if(t) t.focus(); },60); };
  const f2=body.querySelector('#wk-file');
  f2.onchange=()=>{ const f=f2.files&&f2.files[0]; if(!f) return; const r=new FileReader();
    r.onload=()=>{ const code2=String(r.result||''); const z=wsNew({title:wsTitle(code2)||f.name.replace(/\.[^.]+$/,''),code:code2}); WS.currentOf=z.id; workshopTab('edit'); toast('Файл открыт — проверьте и запустите'); };
    r.readAsText(f); };
  body.querySelectorAll('.wk-card[data-id]').forEach(card=>{ const id=card.dataset.id;
    card.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{ const z=wsFind(id); if(!z) return;
      const act=b.dataset.act;
      if(act==='run') launchFromWorkshop(z);
      else if(act==='edit'){ WS.currentOf=id; workshopTab('edit'); }
      else if(act==='dup'){ const k=wsNew({title:z.title+' (копия)',request:z.request,code:z.code,level:z.level,short:z.short,description:z.description});
        WS.currentOf=k.id; workshopTab('edit'); toast('Копия создана'); }
      else if(act==='copy'){ copyText(wsFile(z)); toast('Код скопирован — его можно вставить в Мастерскую на другом устройстве'); }
      else if(act==='file'){ downloadFile(wsFileName(z),new Blob([wsFile(z)],{type:'text/javascript'})); }
      else if(act==='del') askConfirm(`Удалить «${z.title}»? Код пропадёт с этого устройства.`,()=>{ wsSave(wsList().filter(x=>x.id!==id)); if(WS.currentOf===id) WS.currentOf=null; drawWorkshopList(body); },'Удалить симуляцию',{ok:'Удалить'});
    }); });
  body.querySelectorAll('.wk-card[data-ex]').forEach(card=>{ const x=WORKSHOP_EXAMPLES.find(q=>q.id===card.dataset.ex);
    card.querySelector('[data-act="run"]').onclick=()=>launchFromWorkshop({id:x.id,title:x.title,code:sampleText(x.f),sample:true});
    card.querySelector('[data-act="copy"]').onclick=()=>{ const z=wsNew({title:x.title,code:sampleText(x.f),request:'Пример из инструкции: '+x.title}); WS.currentOf=z.id; workshopTab('edit'); toast('Копия создана — её можно править'); }; });
}
function wsFileName(z){ return (String(z.title||'симуляция').replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,60)||'симуляция')+'.physim.js'; }
function wsFile(z){
  const code2=cleanAICode(z.code);
  return `// Phy.Sim — самодельная симуляция, формат ${HOMEMADE_FORMAT}. Открыть: Мастерская → «Вставить готовый код» или «Открыть файл».\n`+
    (z.request?z.request.split('\n').map(l=>'// '+l).join('\n')+'\n':'')+code2+'\n';
}
function drawWorkshopEditor(body){
  const z=wsFind(WS.currentOf); if(!z){ workshopTab('list'); return; }
  const report=WS.reports[z.id]||null;
  body.innerHTML=`
    <div class="wk-ed">
      <section class="wk-sec">
        <div class="wk-sh"><b>1</b><span>Что должна показывать симуляция</span></div>
        <div class="wk-chips" id="wk-struct"><span class="wk-chips-l">Добавить строку:</span>${REQUEST_STRUCTURE.map(([i2,t],i)=>`<button class="wk-chip" data-st="${i}" title="Дописать «${esc(t.trim())}»">${i2}</button>`).join('')}</div>
        <textarea id="wk-req" class="wk-ta" rows="5" placeholder="Например: шар бросают под углом к горизонту с учётом сопротивления воздуха. Менять: скорость, угол, массу, коэффициент сопротивления. Показывать траекторию с сопротивлением и без, дальность и высоту, графики скоростей vx и vy. Ручка — направление и величина начальной скорости.">${esc(z.request||'')}</textarea>
        ${(z.request||'').trim()?'':`<div class="wk-chips wk-ideas"><span class="wk-chips-l">Идеи:</span>${WORKSHOP_IDEAS.map(([i2],i)=>`<button class="wk-chip" data-idea="${i}">${esc(i2)}</button>`).join('')}</div>`}
        <div class="wk-opts">
          <span>Уровень</span><div class="seg" id="wk-level"><button data-v="school" class="${z.level!=='uni'?'on':''}">Школа</button><button data-v="uni" class="${z.level==='uni'?'on':''}">Вуз</button></div>
          <span>Задание</span><div class="seg" id="wk-len"><button data-v="full" class="${z.short?'':'on'}">Полное</button><button data-v="short" class="${z.short?'on':''}" title="Один пример вместо трёх — для ИИ с маленьким окном">Короткое</button></div>
          <span class="wk-hint" id="wk-len-n"></span>
        </div>
        <div class="wk-row"><button class="btn primary" id="wk-copy-task">Скопировать задание для ИИ</button>
          <span class="wk-hint">Инструкция и ваше описание — одним текстом. Вставьте в чат с ИИ и отправьте.</span></div>
      </section>
      <section class="wk-sec">
        <div class="wk-sh"><b>2</b><span>Ответ ИИ — код симуляции</span><span class="wk-saved" id="wk-saved"></span>
          <button class="btn ghost wk-vbtn${(z.versions||[]).length?'':' hidden'}" id="wk-vers" title="Прежние версии кода: вернуть, если новый ответ ИИ оказался хуже">Версии · ${(z.versions||[]).length}</button></div>
        <div class="wk-vlist hidden" id="wk-vlist"></div>
        <textarea id="wk-code" class="wk-ta wk-code" rows="16" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Вставьте сюда ответ ИИ целиком — блок кода найдётся сам">${esc(z.code||'')}</textarea>
        <div class="wk-row"><button class="btn" id="wk-check">Проверить</button><button class="btn primary" id="wk-run">Запустить</button>
          <span class="wk-hint">Проверка гоняет модель на разных параметрах и ищет ошибки, NaN и зависания. Вставленный ответ проверяется сам.</span></div>
      </section>
      <section class="wk-sec" id="wk-report">${report?reportHTML(z,report):''}</section>
    </div>`;
  const req=body.querySelector('#wk-req'), code=body.querySelector('#wk-code'), saved=body.querySelector('#wk-saved');
  let timer=0;
  const save=()=>{ clearTimeout(timer); timer=setTimeout(()=>{ const t=wsTitle(code.value);
    wsRefresh(z.id,{request:req.value,code:code.value,title:t||(z.title==='Новая симуляция'&&req.value.trim()?req.value.trim().split(/[.\n]/)[0].slice(0,60):z.title)});
    saved.textContent='сохранено'; setTimeout(()=>{ saved.textContent=''; },1200); },350); };
  req.oninput=save;
  /* вставили ответ ИИ (код заметно изменился разом) — проверяем сами, без лишнего нажатия */
  let earlier=code.value, auto=0;
  code.oninput=()=>{ delete WS.reports[z.id]; save();
    const jump=Math.abs(code.value.length-earlier.length)>120; earlier=code.value;
    clearTimeout(auto); if(jump&&cleanAICode(code.value)) auto=setTimeout(()=>wsCheck(z.id,code.value),700); };
  // Tab в коде — два пробела, а не уход фокуса; Shift+Tab — как обычно
  code.addEventListener('keydown',e=>{ if(e.key==='Tab'&&!e.shiftKey&&!e.ctrlKey&&!e.altKey){ e.preventDefault();
    const a=code.selectionStart, b=code.selectionEnd; code.setRangeText('  ',a,b,'end'); code.dispatchEvent(new Event('input')); } });
  const options=()=>({level:(wsFind(z.id)||z).level==='uni'?'uni':'school',shortly:!!(wsFind(z.id)||z).short});
  const length_=()=>{ const n=body.querySelector('#wk-len-n'); if(n) n.textContent=`≈ ${Math.round(promptForAI(req.value,options()).length/1000)} тыс. знаков`; };
  length_();
  body.querySelectorAll('#wk-level button').forEach(b=>b.onclick=()=>{ wsRefresh(z.id,{level:b.dataset.v});
    body.querySelectorAll('#wk-level button').forEach(x=>x.classList.toggle('on',x===b)); length_(); });
  body.querySelectorAll('#wk-len button').forEach(b=>b.onclick=()=>{ wsRefresh(z.id,{short:b.dataset.v==='short'});
    body.querySelectorAll('#wk-len button').forEach(x=>x.classList.toggle('on',x===b)); length_(); });
  body.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{ const t=REQUEST_STRUCTURE[+b.dataset.st][1];
    const v=req.value.replace(/\s+$/,''); req.value=(v?v+'\n':'')+t; req.focus(); req.setSelectionRange(req.value.length,req.value.length); save(); length_(); });
  body.querySelectorAll('[data-idea]').forEach(b=>b.onclick=()=>{ req.value=WORKSHOP_IDEAS[+b.dataset.idea][1]; save(); length_();
    const i=b.closest('.wk-ideas'); if(i) i.remove(); req.focus(); });
  body.querySelector('#wk-copy-task').onclick=()=>{ wsRefresh(z.id,{request:req.value});
    if(!req.value.trim()){ toast('Сначала опишите, что должна показывать симуляция'); req.focus(); return; }
    copyText(promptForAI(req.value,options())); toast('Задание скопировано — вставьте его в чат с ИИ'); };
  // версии кода: список и возврат
  const vb=body.querySelector('#wk-vers'), vl=body.querySelector('#wk-vlist');
  if(vb) vb.onclick=()=>{ const zz=wsFind(z.id)||z; vl.classList.toggle('hidden');
    vl.innerHTML=(zz.versions||[]).slice().reverse().map((v,i,a)=>`<div class="wk-v"><span>${wsDate(v.at)} · ${esc(v.title||'')} · ${v.errorCount==null?'не проверялась':v.errorCount?`<b class="bad">ошибок: ${v.errorCount}</b>`:'<b class="good">проверена</b>'} · ${v.code.split('\n').length} строк</span>
      <button class="btn ghost" data-vback="${a.length-1-i}">Вернуть</button></div>`).join('');
    vl.querySelectorAll('[data-vback]').forEach(x=>x.onclick=()=>{ const zz2=wsFind(z.id); const v=(zz2.versions||[])[+x.dataset.vback]; if(!v) return;
      wsSaveVersion(z.id); wsRefresh(z.id,{code:v.code,title:wsTitle(v.code)||zz2.title,versionBase:v.code,versionAt:Date.now()}); delete WS.reports[z.id];
      workshopTab('edit'); toast('Версия возвращена — текущий код тоже сохранён в версиях'); }); };
  body.querySelector('#wk-check').onclick=()=>wsCheck(z.id,code.value);
  body.querySelector('#wk-run').onclick=()=>{ wsNewVersion(z.id,code.value);
    wsRefresh(z.id,{code:code.value,request:req.value,title:wsTitle(code.value)||z.title,versionBase:code.value,versionAt:Date.now()}); launchFromWorkshop(wsFind(z.id)); };
  bindReport(body,z);
}
function reportHTML(z,o){
  if(o.running) return `<div class="wk-rep"><div class="wk-rep-h">Проверяю модель…</div></div>`;
  const err=o.errors||[], pr=o.warnings||[];
  const head=err.length?`<div class="wk-rep-h bad">Найдено ошибок: ${err.length}</div>`
    :`<div class="wk-rep-h good">Проверка пройдена${o.presetCount?`: ${o.presetCount} ${plural(o.presetCount,'набор','набора','наборов').replace(/^\d+\s/,'')} параметров`:''}${o.msStep?`, шаг модели ${o.msStep<0.01?(o.msStep*1000).toFixed(1)+' мкс':o.msStep.toFixed(2)+' мс'}`:''}</div>`;
  const match=o.advices||(o.metaOf&&o.metaOf.advices)||[], op=o.metaOf&&o.metaOf.description;
  const item=(e,clOf)=>`<li class="${clOf}${e.line?' wk-goto':''}"${e.line?` data-line="${e.line}" title="Показать строку ${e.line} в коде"`:''}><b>${esc(e.where||'code')}${e.line?`, строка ${e.line}`:''}</b> — ${esc(e.msg)}${e.preset?` <small>(${esc(e.preset)})</small>`:''}</li>`;
  return `<div class="wk-rep">${head}
    ${op?`<p class="wk-desc"><b>Модель.</b> ${esc(op)}</p>`:''}
    ${err.length?`<ul class="wk-list">${err.map(e=>item(e,'bad')).join('')}</ul>`:''}
    ${pr.length?`<div class="wk-sub">Замечания</div><ul class="wk-list">${pr.map(e=>item(e,'warn')).join('')}</ul>`:''}
    ${match.length?`<div class="wk-sub">Советы — сделают модель понятнее</div><ul class="wk-list">${match.map(e=>item(e,'tip')).join('')}</ul>`:''}
    <div class="wk-sub">Что ещё поправить — по желанию</div>
    <textarea id="wk-note" class="wk-ta" rows="2" placeholder="Например: шар слишком мелкий; добавь график энергии; трение должно зависеть от скорости">${esc(z.note||'')}</textarea>
    <div class="wk-row"><button class="btn${err.length||pr.length?' primary':''}" id="wk-copy-rep">${err.length||pr.length?'Скопировать отчёт для ИИ':'Скопировать замечания для ИИ'}</button>
      <label class="chk wk-withcode" title="Нужно, если пишете в новый чат: там ИИ не видит прежний код"><input type="checkbox" id="wk-withcode"> <span>приложить код</span></label>
      <span class="wk-hint">Отправьте в тот же чат — ИИ пришлёт исправленный код.</span></div></div>`;
}
function bindReport(body,z){
  const b=body.querySelector('#wk-copy-rep'); if(!b) return;
  const n=body.querySelector('#wk-note');
  if(n) n.oninput=()=>wsRefresh(z.id,{note:n.value});
  const k=body.querySelector('#wk-withcode');
  b.onclick=()=>{ const o=WS.reports[z.id]; if(!o) return; copyText(wsReportForAI(wsFind(z.id)||z,o,n?n.value:'',k&&k.checked)); toast('Отчёт скопирован — отправьте его ИИ'); };
  // щелчок по ошибке со строкой — выделить эту строку в коде
  body.querySelectorAll('.wk-goto').forEach(li=>li.onclick=()=>{ const ta=document.getElementById('wk-code'); if(!ta) return;
    const L=+li.dataset.line, linesOf=ta.value.split('\n'); let a=0; for(let i=0;i<L-1&&i<linesOf.length;i++) a+=linesOf[i].length+1;
    const b2=a+((linesOf[L-1]||'').length); ta.focus(); ta.setSelectionRange(a,b2);
    const lh=parseFloat(getComputedStyle(ta).lineHeight)||18; ta.scrollTop=Math.max(0,(L-4)*lh); ta.scrollIntoView({block:'center',behavior:'smooth'}); });
}
/* Версии: прежний код откладывается, когда на его место встаёт заметно
   другой — новый ответ ИИ. До 12 версий на симуляцию. */
function wsSaveVersion(id){
  const z=wsFind(id); if(!z||!cleanAICode(z.code)) return;
  const v=(z.versions||[]).slice(), code2=z.code;
  if(v.length&&v[v.length-1].code===code2) return;
  v.push({code:code2,at:z.updated||Date.now(),title:z.title,errorCount:z.check?z.check.errorCount:null});
  wsRefresh(id,{versions:v.slice(-12)});
}
function wsNewVersion(id,code2){
  const z=wsFind(id); if(!z) return;
  const was=cleanAICode(z.versionBase||''), became=cleanAICode(code2);
  // версия — то, что уже проверяли или запускали; правка буквы версией не считается
  if(was&&became&&was!==became&&Math.abs(was.length-became.length)+(was.slice(0,200)===became.slice(0,200)?0:200)>40){
    const v=(z.versions||[]).slice(); if(!v.length||v[v.length-1].code!==z.versionBase) v.push({code:z.versionBase,at:z.versionAt||z.updated,title:wsTitle(z.versionBase)||z.title,errorCount:z.versionErr==null?null:z.versionErr});
    wsRefresh(id,{versions:v.slice(-12)});
  }
}
function wsCheck(id,code2){
  wsNewVersion(id,code2);
  wsRefresh(id,{code:code2,title:wsTitle(code2)||(wsFind(id)||{}).title});
  WS.reports[id]={running:true};
  const redraw=()=>{ const box=document.getElementById('wk-report'); const z=wsFind(id);
    if(box&&z&&WS.currentOf===id){ box.innerHTML=reportHTML(z,WS.reports[id]); bindReport(box,z);
      const vb=document.getElementById('wk-vers'), n=(z.versions||[]).length; if(vb){ vb.classList.toggle('hidden',!n); vb.textContent='Версии · '+n; } } };
  redraw();
  if(!cleanAICode(code2)){ WS.reports[id]={errors:[{where:'code',msg:'код пуст — вставьте ответ ИИ'}],warnings:[]}; redraw(); return Promise.resolve(WS.reports[id]); }
  return checkCode(code2).then(o=>{
    WS.reports[id]=o;
    wsRefresh(id,{check:{errorCount:(o.errors||[]).length,warningCount:(o.warnings||[]).length,at:Date.now()},
      description:o.metaOf&&o.metaOf.description||'',versionBase:code2,versionAt:Date.now(),versionErr:(o.errors||[]).length});
    redraw(); return o;
  });
}

function drawWorkshopPrompt(body){
  const t=promptForAI('');
  body.innerHTML=`<div class="wk-guide">
    <p class="wk-note">Это текст, который ИИ получает вместе с вашим описанием: формат модели, методы рисования, палитра, стиль и три рабочих примера (их можно запустить на вкладке «Мои симуляции»). Обычно копировать его отдельно не нужно — кнопка «Скопировать задание для ИИ» в редакторе кладёт инструкцию и описание одним текстом.</p>
    <div class="wk-row"><button class="btn" id="wk-copy-guide">Скопировать инструкцию</button><span class="wk-hint">формат ${HOMEMADE_FORMAT} · ${t.length.toLocaleString('ru-RU')} знаков</span></div>
    <pre class="wk-pre">${esc(t)}</pre></div>`;
  body.querySelector('#wk-copy-guide').onclick=()=>{ copyText(t); toast('Инструкция скопирована'); };
}

/* ---------- Запуск ---------- */
function launchFromWorkshop(z){
  if(!z||!cleanAICode(z.code)){ toast('Нет кода — вставьте ответ ИИ'); return Promise.resolve(false); }
  const id='my-'+z.id;
  const p=createWorker(z.code);
  toast('Запускаю…');
  return p.isReady.then(()=>{
    if(SIMS[id]&&SIMS[id].disable) SIMS[id].disable();
    delete RT[id];
    SIMS[id]=homemadeDefinition(id,z,p);
    closeWorkshop();
    if(typeof closeHome==='function') try{ closeHome(); }catch(_){}
    /* в шапке сцены — список симуляций темы; у самодельной темы нет,
       поэтому в списке одна она сама */
    const sel=document.getElementById('simsel');
    if(sel){ sel.innerHTML=`<option value="${id}">${esc(SIMS[id].title)}</option>`; sel.style.display=''; sel.onchange=e=>openSim(e.target.value); }
    if(typeof fillSimPick==='function') fillSimPick([id]);
    openSim(id);
    if(typeof isNarrow==='function'&&isNarrow()&&typeof openSimMobile==='function') try{ openSimMobile(); }catch(_){}
    updateWorkshopMenu();
    return true;
  },refusal=>{
    const o=Object.assign({presetCount:0},refusal);
    if(z.sample){ toast('Пример не запустился: '+((o.errors||[])[0]||{}).msg); return false; }
    WS.reports[z.id]=o; wsRefresh(z.id,{check:{errorCount:(o.errors||[]).length,warningCount:(o.warnings||[]).length,at:Date.now()}});
    WS.currentOf=z.id; openWorkshop('edit');
    toast('Код не запустился — ошибки в отчёте');
    return false;
  });
}
/* «Править в Мастерской» — в меню сцены, только у самодельных */
function updateWorkshopMenu(){
  const a=A(), b=document.getElementById('mi-wk-edit');
  if(b) b.classList.toggle('hidden',!(a&&a.def.homemadeOne&&a.def.entry&&!a.def.entry.sample));
}
function editCurrent(){
  const a=A(); if(!a||!a.def.homemadeOne) return;
  const z=a.def.entry; if(z.sample){ openWorkshop('list'); return; }
  WS.currentOf=z.id; openWorkshop('edit');
}

/* ---------- Кнопки входа ---------- */
(function(){
  const b=document.getElementById('btn-workshop'); if(b) b.onclick=()=>workshopOpen()?closeWorkshop():openWorkshop();
  const d=document.getElementById('d-workshop'); if(d) d.onclick=()=>{ if(typeof drawer==='function') drawer(false); openWorkshop(); };
  const mi=document.getElementById('mi-workshop'); if(mi) mi.onclick=()=>{ const pm=document.getElementById('pop-simmenu'); if(pm) pm.classList.add('hidden'); openWorkshop(); };
  const me=document.getElementById('mi-wk-edit'); if(me) me.onclick=()=>{ const pm=document.getElementById('pop-simmenu'); if(pm) pm.classList.add('hidden'); editCurrent(); };
  if(typeof CMDS!=='undefined'){
    CMDS.push({k:'Мастерская',t:'Мастерская: своя симуляция с помощью ИИ',run:()=>openWorkshop('list')});
    CMDS.push({k:'Мастерская',t:'Новая самодельная симуляция',run:()=>{ const z=wsNew(); WS.currentOf=z.id; openWorkshop('edit'); }});
    CMDS.push({k:'Мастерская',t:'Скопировать инструкцию для ИИ',run:()=>{ copyText(promptForAI('')); toast('Инструкция скопирована'); }});
  }
})();
