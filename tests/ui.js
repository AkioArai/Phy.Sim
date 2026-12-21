// Сводная проверка перед выпуском: загрузка без ошибок, все 77 симуляций
// (300 шагов и отрисовка настоящим кодом приложения), формулы в колонке,
// карандаш, F11, запрет выделения, вкладки задач и мобильная раскладка.
// Гоняется и по исходникам, и по собранному одностраничнику.
//
//   npm i -D playwright && npm test
//
// Браузер берётся из playwright; если он лежит отдельно, путь можно передать
// в CHROMIUM_PATH. Специально не в devDependencies: репозиторий должен
// клонироваться и открываться без единой установки.
const { chromium } = require('playwright');
const path = require('path'), http = require('http'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
               '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
const server = http.createServer((q, s) => {
  const p = path.join(ROOT, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});

const fails = [];
const ok = (name, cond, info) => {
  console.log((cond ? '  ok   ' : '  FAIL ') + name + (info === undefined ? '' : '  ' + JSON.stringify(info)));
  if (!cond) fails.push(name);
};

async function boot(b, url, ui) {
  const p = await b.newPage(ui === 'mobile'
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1' }
    : { viewport: { width: 1500, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**cdnjs.cloudflare.com**', r => r.abort());
  await p.goto(url);
  await p.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(600);
  // с 2.1.0 пособие открывается главным экраном; тесты работают с темой под ним
  await p.evaluate(() => { if (typeof closeHome === 'function') closeHome(); });
  /* 9.0: на компьютере по умолчанию «стенд». Проверки ниже писались для
     раскладки колонками — она осталась настройкой и должна работать, —
     поэтому гоняем их на ней; стенд проверяется своим блоком 9.0. */
  if (ui !== 'mobile') { await p.evaluate(() => prefSet('deskLayout', 'classic')); await p.waitForTimeout(200); }
  return { p, errs };
}

/* ВЕРСИЯ В ЧЕТЫРЁХ МЕСТАХ. Имя кэша служебного потока несёт номер выпуска:
   по его смене старый кэш сносится целиком. Пока имя было постоянным, файлы
   обновлялись поодиночке, и открытие могло получить разметку одного выпуска
   со скриптом другого — приложение умирало на первой же привязке обработчика
   и показывало отрисованную страницу, где ничего не работает. Метки в
   index.html и app.js сверяет сторож в самой странице. Разойтись им нельзя. */
function checkVersions() {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const take = (file, re) => (fs.readFileSync(path.join(ROOT, file), 'utf8').match(re) || [])[1];
  const where = {
    'sw.js':       take('sw.js', /const VERSION = '([^']*)'/),
    'index.html':  take('index.html', /<meta name="physim-build" content="([^"]*)">/),
    'js/app.js':   take('js/app.js', /window\.PHYSIM_BUILD = '([^']*)'/),
    // 10.1: PKGBUILD для Arch качает архив тега — с другой версией он собрал бы старое пособие
    'packaging/arch/PKGBUILD': take('packaging/arch/PKGBUILD', /^pkgver=(\S+)$/m),
  };
  const bad = Object.entries(where).filter(([, x]) => x !== v);
  ok('версия одна во всех файлах', bad.length === 0, { 'package.json': v, ...where });
}

/* ПЛАНШЕТЫ. Здесь ломалось чаще всего, и по трём разным причинам.
   1. Поворот: ширина сцены, выставленная разделителем в альбомной
      ориентации, оставалась в style и перебивала телефонную раскладку —
      сцена в 740 px на экране в 820.
   2. Средняя ширина: планшет боком получает компьютерную раскладку, а в ней
      панель тем 280 px и сцена 470 px оставляли конспекту 161–481 px.
   3. Палец: кнопки 26×24 и ручка разделителя в 5 px.
   Проверяем на iPad Air (820×1180) и iPad Pro 12,9 (1024×1366) — первый в
   портрете телефонный, боком компьютерный; второй компьютерный в обоих. */
const UA_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15';
async function tablets(b, url, label) {
  console.log('--- ' + label + ' (планшет) ---');
  const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, userAgent: UA_IPAD });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**cdnjs.cloudflare.com**', r => r.abort());
  await p.goto(url);
  await p.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(500);
  const viewKind = () => p.evaluate(() => {
    const r = s => { const e = document.querySelector(s); const b = e.getBoundingClientRect();
      return getComputedStyle(e).display === 'none' || !b.width ? 0 : Math.round(b.width); };
    const small = [...document.querySelectorAll('.statusbar button,.simhead button,.timeline button,.rail button')]
      .filter(x => { const b = x.getBoundingClientRect(); return getComputedStyle(x).display !== 'none' && b.width > 0 &&
        b.top < innerHeight && (b.width < 34 || b.height < 34); }).map(x => x.id || x.className);
    return { ui: document.documentElement.dataset.ui, W: innerWidth, notesText: r('#content'), scene_: r('#simpane'),
             sceneStyle: document.querySelector('#simpane').getAttribute('style') || '',
             topicsOver: document.querySelector('#app').classList.contains('mid'),
             topicsOpen: !document.querySelector('#sidebar').classList.contains('hidden'), small };
  });
  // проверки ниже — про раскладку колонками (7.0: теперь она настройка)
  await p.evaluate(() => prefSet('deskLayout', 'classic'));
  await p.evaluate(() => openTopic('mech.2d')); await p.waitForTimeout(300);
  const portrait = await viewKind();
  await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(600);
  const landscape = await viewKind();
  // пальцем растягиваем сцену почти во весь экран
  const r = await (await p.$('#splitter')).boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + 150); await p.mouse.down();
  await p.mouse.move(60, r.y + 150, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
  const stretched = await viewKind();
  await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(600);
  const backward = await viewKind();
  await p.setViewportSize({ width: 1024, height: 1366 }); await p.waitForTimeout(600);
  const about = await viewKind();
  ok('планшет: поворот без ошибок', errs.length === 0, errs.slice(0, 3));
  ok('планшет боком: конспекту не меньше 360 px, панель тем поверх',
    landscape.ui === 'desktop' && landscape.notesText >= 360 && landscape.topicsOver && !landscape.topicsOpen &&
    stretched.notesText >= 360 && about.ui === 'mobile', { landscape, stretched, about });   // 10.1: iPad Pro стоя — телефонная раскладка
  ok('планшет: после поворота ширина сцены не перебивает телефонную раскладку',
    portrait.ui === 'mobile' && backward.ui === 'mobile' && backward.sceneStyle === '' && backward.scene_ === 820,
    { portrait, backward });
  ok('планшет боком: кнопки под палец не меньше 34 px', landscape.small.length === 0, landscape.small);
  // 9.0: та же проверка для «стенда» — шапка, инструменты и пульт под палец
  await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(400);
  const bench9 = await p.evaluate(async () => { prefSet('deskLayout', 'bench'); openTopic('mech.2d'); await new Promise(r => setTimeout(r, 400));
    return { lay: document.documentElement.dataset.lay, small: [...document.querySelectorAll('.topbar .iconbtn,#b9-toc,#rail .tool,#b9-deck .iconbtn')]
      .filter(x => { const b = x.getBoundingClientRect(); return getComputedStyle(x).display !== 'none' && b.width > 0 && (b.width < 34 || b.height < 34); })
      .map(x => x.id || x.className) }; });
  ok('планшет боком: шапка, инструменты и пульт «стенда» под палец', bench9.lay === 'bench' && bench9.small.length === 0, bench9);
  // 10.1: стоя — телефон при любой ширине (iPad Pro 1024), боком — «стенд» без нижней панели телефона
  const mode = () => p.evaluate(() => { const d = document.getElementById('m6dock');
    return { ui: document.documentElement.dataset.ui, lay: document.documentElement.dataset.lay,
             phonePanel: !!d && getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().height > 0,
             contents: !document.getElementById('sidebar').classList.contains('hidden') }; });
  await p.setViewportSize({ width: 1024, height: 1366 }); await p.waitForTimeout(500);
  const upright = await mode();
  await p.setViewportSize({ width: 1366, height: 1024 }); await p.waitForTimeout(500);
  const sideways = await mode();
  ok('планшет: стоя телефонная раскладка при любой ширине, боком «стенд» без телефонной панели и открытого содержания',
    upright.ui === 'mobile' && sideways.ui === 'desktop' && sideways.lay === 'bench' && !sideways.phonePanel && !sideways.contents, { upright, sideways });
  await ctx.close();

  /* Настройки на Android-планшете. Поле поиска получало фокус, выезжала
     клавиатура, окно становилось ниже 560 px — и планшет считался телефоном
     на боку: раскладка переключалась, телефонный лист ставил конспекту
     display:none прямо в style, а после возврата стиль оставался. Текст
     пропадал насовсем. Проверяем обе защиты: (1) клавиатура раскладку не
     переключает — высоту решает экран, а не окно; (2) если раскладка всё же
     переключилась туда и обратно, конспект возвращается. */
  const keys_ = await b.newContext({ viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' });
  const notesView = pg => pg.evaluate(() => { const c = document.querySelector('#content'), r = c.getBoundingClientRect();
    return { ui: document.documentElement.dataset.ui, isVisibleNow: getComputedStyle(c).display !== 'none' && r.width > 300 && r.height > 100,
             focus_: document.activeElement && document.activeElement.id }; });
  const scenario = async pinScreen => {
    const pg = await keys_.newPage();
    if (pinScreen) await pg.addInitScript(() => { Object.defineProperty(screen, 'width', { get: () => 1280 });
      Object.defineProperty(screen, 'height', { get: () => 800 }); });
    await pg.route('**cdnjs.cloudflare.com**', r => r.abort());
    await pg.goto(url); await pg.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(400);
    await pg.setViewportSize({ width: 1280, height: 800 });
    await pg.evaluate(() => prefSet('deskLayout', 'classic'));      // проверка — про раскладку колонками
    await pg.evaluate(() => openTopic('mech.2d')); await pg.waitForTimeout(300);
    await pg.click('#btn-settings'); await pg.waitForTimeout(150);
    const focus_ = (await notesView(pg)).focus_;
    await pg.setViewportSize({ width: 1280, height: 380 }); await pg.waitForTimeout(400);     // клавиатура
    const at_ = await notesView(pg);
    await pg.click('#prefs-close'); await pg.setViewportSize({ width: 1280, height: 800 }); await pg.waitForTimeout(500);
    const after = await notesView(pg);
    await pg.close();
    return { focus_: focus_, at_, after: after };
  };
  const real = await scenario(true), switched = await scenario(false);
  await keys_.close();
  ok('настройки на планшете: клавиатура не переключает раскладку и не зовётся зря',
    real.at_.ui === 'desktop' && real.focus_ !== 'prefs-search' && real.after.isVisibleNow, real);
  ok('после смены раскладки туда и обратно конспект виден', switched.after.ui === 'desktop' && switched.after.isVisibleNow, switched);
}

/* ПОВТОРНЫЙ ЗАПУСК. Все остальные проверки открывают страницу с чистым
   хранилищем — а человек открывает пособие во второй, десятый, сотый раз.
   С 1.6.0 по 1.8.0 каждый повторный запуск падал: блок запуска стоял в
   середине app.js, восстанавливал прошлую тему с симуляцией, та читала
   заметки, а ключ заметок был объявлен ниже — «мёртвая зона» const. Первый
   запуск открывал введение и проскакивал, поэтому тесты молчали.
   Здесь: для каждой темы (в одностраничнике — для трёх) запоминаем её,
   кладём заметку и перезапускаем страницу в том же хранилище. */
async function restartRun(b, url, label, allTopics) {
  console.log('--- ' + label + ' (повторный запуск) ---');
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**cdnjs.cloudflare.com**', r => r.abort());
  await p.goto(url); await p.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
  const topics_ = await p.evaluate(() => ALL.map(t => t.id));
  const choice = allTopics ? topics_ : ['intro', 'mech.2d', 'el.current'].filter(t => topics_.includes(t));
  const fellAll = [];
  for (const id of choice) {
    errs.length = 0;
    await p.evaluate(id => { openTopic(id);
      // заметка к открытой симуляции — ровно то, что роняло запуск
      if (S.active) { const all = LS.get('notes', {}) || {}; all[S.active] = [{ id: 'n1', x: .5, y: .5, title: 'проверка', body: '', links: [] }]; LS.set('notes', all); }
    }, id);
    await p.reload(); await p.waitForTimeout(250);
    const r = await p.evaluate(() => ({ isReady: window.PHYSIM_READY === true, topic_: S.topic && S.topic.id,
      text_: (document.querySelector('#pane').textContent || '').trim().length }));
    if (errs.length || !r.isReady || r.topic_ !== id || r.text_ < 50) fellAll.push(id + ': ' + (errs[0] || JSON.stringify(r)));
  }
  await ctx.close();
  ok(`повторный запуск восстанавливает тему без ошибок (${choice.length} тем)`, fellAll.length === 0, fellAll.slice(0, 4));
}

/* СТОРОЖ СТРАНИЦЫ и старые движки. Настоящего старого браузера здесь нет,
   поэтому (а) убираем из страницы то, чего в старых нет, и смотрим, что
   пособие живо; (б) ломаем app.js и смотрим, что человек получает
   объяснение, а не картинку без слов. Только исходники: в одностраничнике
   app.js встроен в страницу, подменить его отдельно нельзя. */
async function watchdog(b) {
  console.log('\n=== старые движки и сторож страницы ===');
  const url = 'http://localhost:8971/';
  const open_ = async (prep, options) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1200, height: 800 } }, options || {}));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**cdnjs.cloudflare.com**', r => r.abort());
    if (prep) await prep(p);
    await p.goto(url); await p.waitForTimeout(5200);
    const totalOf = await p.evaluate(() => {
      const d = [...document.querySelectorAll('body > div')].find(x => (x.getAttribute('style') || '').includes('9999'));
      return { isReady: window.PHYSIM_READY === true, messageOf: d ? d.innerText.replace(/\s+/g, ' ') : '' };
    });
    await ctx.close();
    return Object.assign(totalOf, { errs });
  };
  const noNew = await open_(p => p.addInitScript(() => {
    delete window.ResizeObserver; MediaQueryList.prototype.addEventListener = undefined;
    Blob.prototype.text = undefined; delete Promise.prototype.finally;
  }));
  ok('без ResizeObserver, addEventListener у медиазапроса, Blob.text и finally пособие работает',
    noNew.isReady && !noNew.messageOf && noNew.errs.length === 0, noNew);
  const fell = await open_(async p => {
    await p.route('**/js/app.js', r => r.fulfill({ contentType: 'text/javascript', body: 'const x = a?.b ?? ;' }));
    await p.addInitScript(() => { try { sessionStorage.setItem('physim-чинили', '1'); } catch (e) {} });
  });
  ok('упал скрипт — сторож объясняет и показывает саму ошибку',
    /не загрузилось/.test(fell.messageOf) && /app\.js:\d+/.test(fell.messageOf), fell.messageOf.slice(0, 200));
  const oldOne = await open_(async p => {
    await p.route('**/js/app.js', r => r.fulfill({ contentType: 'text/javascript', body: 'const x = a?.b;' }));
    await p.addInitScript(() => { delete window.PointerEvent; });
  }, { userAgent: 'Mozilla/5.0 (Linux; Android 7.1.1; TB-X304L; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/55.0.2883.91 Safari/537.36' });
  ok('старый WebView — сторож называет движок и что обновить',
    /слишком старый/.test(oldOne.messageOf) && /Android WebView 55/.test(oldOne.messageOf) &&
    /Android System WebView/.test(oldOne.messageOf), oldOne.messageOf.slice(0, 260));
}

(async () => {
  checkVersions();
  await new Promise(r => server.listen(8971, r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

  for (const [label, url] of [['исходники', 'http://localhost:8971/'],
                              ['одностраничник', 'http://localhost:8971/phy-sim-standalone.html']]) {
    console.log('\n=== ' + label + ' (ПК) ===');
    const { p, errs } = await boot(b, url, 'desk');

    ok('загрузка без ошибок', errs.length === 0, errs.slice(0, 3));

    /* Скрипт обязан доложить, что дочитан до конца: на эту отметку смотрит
       сторож в странице. Без неё он решит, что загрузка сорвалась. */
    const markOf = await p.evaluate(() => ({ isReady: window.PHYSIM_READY === true,
                                            buildOf: window.PHYSIM_BUILD || null }));
    ok('скрипт доложил о полной загрузке', markOf.isReady && !!markOf.buildOf, markOf);

    /* Пропавший элемент разметки стоит одной кнопки, а не всего пособия:
       обработчики на верхнем уровне вешаются через терпимый к null поиск. */
    const tolerates = await p.evaluate(() => {
      try { $$('#такого-элемента-нет').onclick = () => {};
            $$('#такого-элемента-нет').addEventListener('click', () => {});
            $$('#такого-элемента-нет').classList.toggle('x', true);
            return 'ок'; }
      catch (e) { return e.message; }
    });
    ok('нехватка элемента не роняет скрипт', tolerates === 'ок', tolerates);

    const counts = await p.evaluate(() => ({
      sims: Object.keys(SIMS).length,
      topics: ALL.length,
      problems: ALL.reduce((n, t) => n + (t.problems || []).length, 0),
    }));
    ok('94 симуляции', counts.sims === 94, counts);
    ok('темы и задачи на месте', counts.topics >= 40 && counts.problems >= 430, counts);

    // Каждая симуляция: настоящая инициализация приложения → 300 шагов → отрисовка
    // тем же кодом, что и в жизни. Ловим и исключения, и NaN в показаниях.
    const sims = await p.evaluate(() => {
      const bad = { thrown: [], NaN: [] };
      for (const id of Object.keys(SIMS)) {
        try {
          openSim(id);
          const a = A();
          for (let i = 0; i < 300; i++) a.def.step(a.state, 1 / 120, a.params);
          drawAll();
          /* Показание — это массив [подпись, значение, единица], а не объект.
             Проверка читала x.v, которого у массива нет: условие никогда не
             выполнялось, и за всё время она не проверила ни одной величины.
             Само по себе нечисловое значение законно — им пользуются там, где
             величины нет: «угол конуса Маха» до перехода через скорость звука,
             «изображение — действительное», заголовок раздела показаний.
             Важно другое: ученику нельзя показать слово NaN. fmt() обязан
             превратить такое в прочерк — это и проверяем. */
          const r = a.def.readouts ? a.def.readouts(a.state, a.params) : [];
          for (const str2 of r) {
            if (typeof str2[1] !== 'number' || isFinite(str2[1])) continue;
            const display_ = fmt(str2[1]);
            if (/nan|infinity/i.test(display_)) bad.NaN.push(`${id}: «${str2[0]}» → ${display_}`);
          }
        } catch (e) { bad.thrown.push(id + ': ' + e.message); }
      }
      return bad;
    });
    ok('все симуляции считаются и рисуются', sims.thrown.length === 0, sims.thrown.slice(0, 5));
    ok('нечисловые показания выводятся прочерком, а не словом NaN', sims.NaN.length === 0, sims.NaN.slice(0, 5));

    /* Числовые оси. Считаем непрозрачные пиксели на слое, где нарисована ОДНА
       сетка: если оси с числами рисуются, чернил заметно больше. Проверяем две
       вещи — что настройка их и вправду убирает там, где они уместны, и что на
       схемах и графиках (schema) их нет ни при каком положении настройки:
       метрам на электрической схеме или PV-диаграмме взяться неоткуда. */
    const axes = await p.evaluate(() => {
      const ink = (id, on) => {
        const a = A();
        S.settings.grid = true; S.settings.gridLabels = true; S.settings.axisTicks = on;
        resize();
        if (a.def.fit) Object.assign(a.view, a.def.fit(a.params, { W: scene.clientWidth, H: scene.clientHeight }));
        applyWorld(sctx); drawGrid(sctx);
        const d = sctx.getImageData(0, 0, scene.width, scene.height).data;
        let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
        return n;
      };
      const no = [], notRemoved = [];
      for (const id of Object.keys(SIMS)) {
        openSim(id);
        const s = ink(id, true), without = ink(id, false);
        if (SIMS[id].schema) { if (s !== without) no.push(id); }
        else if (!(s > without)) notRemoved.push(id);
      }
      const schemaCount = Object.keys(SIMS).filter(id => SIMS[id].schema).length;
      return { no: no, notRemoved, schemaCount };
    });
    ok('на схемах и графиках числовых осей нет', axes.no.length === 0, axes.no.slice(0, 5));
    ok('настройка убирает числовые оси', axes.notRemoved.length === 0, axes.notRemoved.slice(0, 5));
    ok('схемы размечены', axes.schemaCount === 53, axes.schemaCount);

    // Формулы: ни одна не должна вылезать за свой блок.
    const wide = await p.evaluate(async () => {
      let over = 0, seen = 0;
      for (const t of ALL) {
        openTopic(t.id);
        await new Promise(r => setTimeout(r, 30));
        for (const k of document.querySelectorAll('#pane .katex-display')) {
          seen++;
          const inner = k.querySelector('.katex-html > .base') || k.querySelector('.katex');
          if (inner && inner.getBoundingClientRect().width > k.getBoundingClientRect().width + 1) over++;
        }
      }
      return { seen, over };
    });
    ok('формулы влезают в колонку', wide.over === 0 && wide.seen > 200, wide);

    /* Формула может не упасть, а тихо превратиться в набор букв: одиночный
       слеш в шаблонной строке JS съедает до KaTeX, и «\dfrac» приезжает как
       «dfrac». Сборка ловит это в исходнике, здесь — в готовых данных: гоняем
       каждый кусок через KaTeX с throwOnError и отдельно ищем имена команд,
       оставшиеся без слеша. Внутренности \text{} и \mathrm{} пропускаем —
       там «max» и «tg» стоят законно. */
    const tech = await p.evaluate(() => {
      const COMMANDS = ['dfrac', 'tfrac', 'frac', 'sqrt', 'sum', 'int', 'oint', 'vec', 'times',
        'cdot', 'alpha', 'beta', 'gamma', 'delta', 'Delta', 'theta', 'lambda', 'varphi',
        'varepsilon', 'omega', 'Omega', 'hbar', 'approx', 'propto', 'perp', 'text', 'mathrm',
        'left', 'right', 'quad', 'qquad', 'partial', 'infty', 'rightarrow', 'ddot', 'langle'];
      const badly = [];
      const txt = s => { const d = document.createElement('div'); d.innerHTML = s; return d.textContent; };
      const pieces = s => { const o = []; const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g; let m;
        while ((m = re.exec(s))) o.push([m[1] || m[2], !!m[1]]); return o; };
      const probe_ = (id, raw, dm) => {
        if (typeof raw !== 'string') return;
        /* Как и в приложении: строка едет через innerHTML, поэтому «&lt;»
           доходит до KaTeX уже как «<». Сравниваем то же, что увидит он. */
        const tex = txt(raw);
        try { katex.renderToString(tex, { displayMode: dm, throwOnError: true }); }
        catch (e) { badly.push(id + ': ' + tex.slice(0, 50) + ' — ' + e.message.slice(0, 60)); return; }
        const bare = tex.replace(/\\(?:text|mathrm|operatorname)\{[^}]*\}/g, '');
        for (const k of COMMANDS)
          if (new RegExp('(^|[^\\\\A-Za-z])' + k + '(?![A-Za-z])').test(bare))
            { badly.push(id + ': ' + tex.slice(0, 50) + ' — потерян слеш перед «' + k + '»'); return; }
        if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(tex))
          badly.push(id + ': управляющий символ вместо \\v/\\b/\\t');
      };
      const fieldOf = (id, s) => { if (typeof s === 'string') for (const [x, dm] of pieces(txt(s))) probe_(id, x, dm); };
      let total = 0;
      for (const t of ALL) {
        for (const f of t.formulas || []) { total++; probe_(t.id, f.tex, true); }
        for (const d of t.derivations || []) {
          total++; probe_(t.id, d.goal, true);
          for (const x of d.from || []) { total++; probe_(t.id, x, false); }
          for (const s of d.steps || []) { total++; probe_(t.id, s.tex, true); fieldOf(t.id, s.why); }
        }
        for (const k of t.key || []) { total++; fieldOf(t.id, k); }
        for (const e of t.explore || []) { total++; fieldOf(t.id, e.do); fieldOf(t.id, e.see); }
        for (const q of t.checks || []) { fieldOf(t.id, q.q); fieldOf(t.id, q.a); }
        for (const m of t.mistakes || []) { fieldOf(t.id, m.wrong); fieldOf(t.id, m.right); fieldOf(t.id, m.why); }
        for (const l of t.links || []) fieldOf(t.id, l.text);
        for (const pr of t.problems || []) { fieldOf(t.id, pr.statement); fieldOf(t.id, pr.hint); }
        fieldOf(t.id, t.why); fieldOf(t.id, t.theory);
      }
      return { total: total, badly };
    });
    ok('формулы не потеряли обратный слеш', tech.badly.length === 0 && tech.total > 600,
      tech.badly.length ? tech.badly.slice(0, 6) : tech.total);

    /* Компиляция графика. Обещание тут сильное — «математически достоверный
       результат», — поэтому и проверяем его не на глаз, а против замкнутых
       формул, которые записаны здесь отдельно от кода симуляций.

       Баллистика: y(t) = y₀ + v₀sinθ·t − gt²/2 — её график считается по
       формуле, расхождение обязано быть нулевым.
       Пружина: x(t) = A·cos(ωt), ω = √(k/m) — здесь идёт настоящее
       интегрирование, поэтому проверяем и то, что мельче шаг — точнее ответ.
       И отдельно: два запуска подряд дают побитово одно и то же. */
    const comp = await p.evaluate(() => {
      const from = {};
      openSim('proj2d');
      const a = A();
      Object.assign(a.params, { bodies: '1', x01: 0, y01: 40, v01: 23.7, a01: 37,
                                ay: -9.8, stopLand: false, stopHit: false, tStop: 0 });
      const gi = a.def.graphs.findIndex(g => /высот/i.test(g.label));
      const balance = buildRow(a.def, a.params, 0, 3, 301, 16);
      const th = 37 * Math.PI / 180;
      from.ballistics = 0;
      balance.ts.forEach((t, i) => { const y = balance.ys[gi][0][i];
        if (y === null || !isFinite(y)) return;
        from.ballistics = Math.max(from.ballistics, Math.abs(y - (40 + 23.7 * Math.sin(th) * t - 9.8 * t * t / 2))); });

      const p1 = buildRow(a.def, a.params, 0, 2, 101, 4);
      const p2 = buildRow(a.def, a.params, 0, 2, 101, 4);
      from.repeated = JSON.stringify(p1) === JSON.stringify(p2);

      openSim('spring');
      const b = A();
      Object.assign(b.params, { m: 0.8, k: 50, A: 0.6, damp: false, periods: 0, tStop: 0 });
      const gj = b.def.graphs.findIndex(g => /Смещение/i.test(g.label));
      const w = Math.sqrt(50 / 0.8);
      const measureOf = fraction => { const r2 = buildRow(b.def, b.params, 0, 2, 201, fraction); let m = 0;
        r2.ts.forEach((t, i) => { const y = r2.ys[gj][0][i]; if (y === null || !isFinite(y)) return;
          m = Math.max(m, Math.abs(y - 0.6 * Math.cos(w * t))); }); return m; };
      from.spring1 = measureOf(1); from.spring4 = measureOf(4); from.spring16 = measureOf(16);

      // событие обрывает кривую там же, где его считает физика: 2v₀sinθ/g
      openSim('proj2d');
      const c = A();
      Object.assign(c.params, { bodies: '1', y01: 0, v01: 25, a01: 45, ay: -9.8,
                                stopLand: true, tStop: 0 });
      const own_ = buildRow(c.def, c.params, 0, 20, 400, 1);
      from.fall_ = own_.stop ? +own_.stop.t.toFixed(2) : null;
      from.fallExpected = +(2 * 25 * Math.sin(Math.PI / 4) / 9.8).toFixed(2);

      // ни одна симуляция с графиками по времени не должна падать при компиляции
      from.thrown = [];
      for (const id of Object.keys(SIMS)) {
        const d = SIMS[id];
        if (!d.graphs || !d.graphs.length || d.timeless) continue;
        try { openSim(id); const x = A();
          const r = buildRow(x.def, x.params, 0, 2, 40, 1);
          graphToImage({ a: x, row: r, whichOnes: [0], W: 600, Hsingle: 360, format_: 'svg', lightTheme: true });
        } catch (e) { from.thrown.push(id + ': ' + e.message); }
      }
      return from;
    });
    /* Компиляция на телефоне падала по двум причинам, и обе невидимы:
       холст больше предела браузера рисуется ПУСТЫМ без единой ошибки, а
       ссылка с download в Android-обёртке молча ничего не делает. Проверяем
       первое здесь (второе — в Java, её видно только в .apk).

       Числа: четыре графика стопкой при удвоении дают 13,8 Мпикс, на
       телефоне предел вдвое ниже. Ограничитель обязан ужать картинку, а не
       отдать белый лист. */
    const canvases = await p.evaluate(() => {
      openSim('proj2d');                       // четыре графика — худший случай
      const a = A();
      const row = buildRow(a.def, a.params, 0, 4, 200, 1);
      const all = a.def.graphs.map((_, i) => i);
      const measureOf = (W, H) => { const from = graphToImage({ a, row, whichOnes: all, W, Hsingle: H,
                                                           format_: 'png', lightTheme: true });
        return { mpix: +(from.canvas_.width * from.canvas_.height / 1e6).toFixed(2),
                 empty: !canvasNotEmpty(from.canvas_) }; };
      return { ordinary: measureOf(1200, 720), huge: measureOf(4000, 4000), graphCount: all.length };
    });
    ok('картинка графика влезает в предел холста',
      canvases.graphCount >= 4 && !canvases.ordinary.empty && !canvases.huge.empty &&
      canvases.ordinary.mpix <= 16 && canvases.huge.mpix <= 16, canvases);

    ok('компиляция графика сходится с формулой',
      comp.ballistics === 0 && comp.repeated &&
      comp.spring16 < 5e-6 && comp.spring4 < comp.spring1 / 4 &&
      comp.fall_ === comp.fallExpected && comp.thrown.length === 0,
      { ...comp, thrown: comp.thrown.slice(0, 3) });

    /* РАЗВЁРТКА ПО ПАРАМЕТРУ. До неё компилировать умели 36 симуляций из 76:
       остальные объявлены timeless, и графика по времени у них нет вовсе.
       Зависимость там есть, просто не от времени. Проверяем по закону
       Кулона: вне заряженного шара E·r² обязано быть постоянным. */
    const sweep_ = await p.evaluate(async () => {
      let timeCount = 0, byParam = 0; const noneOf = [];
      for (const id of Object.keys(SIMS)) {
        openSim(id);
        const m = compileModes(A());
        if (m.time) timeCount++;
        if (m.sweep) byParam++;
        if (!m.time && !m.sweep) noneOf.push(id);
      }
      openSim('charged');
      await new Promise(z => setTimeout(z, 150));
      const a = A(), pok = simReadings(a.def, a.params);
      const gi = (pok.find(x => /^поле E/.test(x.label)) || {}).i;
      const row = await buildSweep(a.def, a.params, 'px', 2, 8, 25, 0, 1, [gi], null);
      const pairs = row.ts.map((x, i) => [x, row.ys[0][0][i]])
                        .filter(([, y]) => y !== null && isFinite(y));
      const outside = pairs.filter(([x]) => Math.abs(x) > a.params.R * 1.2).map(([x, y]) => y * x * x);
      const scatter = outside.length ? (Math.max(...outside) - Math.min(...outside)) / Math.abs(outside[0]) : 1;
      // и та же развёртка целиком, через картинку
      let file = null;
      const prevSave = window.saveToFile;
      window.saveToFile = async (name_, blob) => { file = { name_, text_: await blob.text() }; return 'ссылка'; };
      openPlotCompile();
      document.querySelector('#pl-mode').value = 'sweep';
      document.querySelector('#pl-mode').dispatchEvent(new Event('change'));
      await new Promise(z => setTimeout(z, 60));
      document.querySelector('#pl-par').value = 'px';
      document.querySelector('#pl-par').dispatchEvent(new Event('change'));
      document.querySelector('#pl-p0').value = '2';
      document.querySelector('#pl-p1').value = '9';
      document.querySelector('#pl-pts').value = '40';
      document.querySelector('#pl-fmt').value = 'svg';
      document.querySelector('#pl-which').value = String(gi);
      runPlotCompile();
      for (let i = 0; i < 100 && !file; i++) await new Promise(z => setTimeout(z, 50));
      window.saveToFile = prevSave;
      document.querySelector('#modal-plot').classList.add('hidden');
      return { timeCount, byParam, noneOf, pointCount: pairs.length, scatter,
               name_: file && file.name_,
               curvePoints: file && ((file.text_.match(/points="([^"]+)"/) || [])[1] || '').trim().split(/\s+/).length };
    });
    ok('развёртка по параметру работает там, где нет времени',
        sweep_.byParam >= 80 && sweep_.timeCount === 50 && sweep_.noneOf.length <= 3, sweep_);
    ok('развёртка сходится с законом Кулона',
        sweep_.pointCount === 25 && sweep_.scatter < 1e-12, { pointCount: sweep_.pointCount, scatter: sweep_.scatter });
    ok('развёртка доходит до картинки',
        sweep_.name_ === 'charged-развёртка-px.svg' && sweep_.curvePoints === 40,
        { name_: sweep_.name_, pointCount: sweep_.curvePoints });

    /* Блоки пособия. Проверяем не наличие полей в данных (это делает
       curriculum.mjs), а что они дошли до экрана и работают: шаги вывода
       раскрываются по одному, решение примера открывается кнопкой. */
    const lessonOf = await p.evaluate(async () => {
      openTopic('mech.osc');
      await new Promise(r => setTimeout(r, 120));
      const empty = s => document.querySelectorAll(s).length;
      const stepCount = () => document.querySelectorAll('.dv-step.on').length;
      const wasBefore2 = stepCount();
      document.querySelector('.dv-next').click();
      const after = stepCount();
      document.querySelector('.dv-all').click();
      const entirely = stepCount();
      document.querySelector('.ex-go').click();
      const solution = document.querySelector('.example').classList.contains('open');
      return { whyOf: empty('.why'), prerequisites: empty('.need'), derivationCount: empty('.deriv'),
               sampleCount: empty('.example'), questionCount: empty('.qa'),
               wasBefore: wasBefore2, after: after, entirely, solution };
    });
    ok('блоки пособия на экране',
       lessonOf.whyOf === 1 && lessonOf.prerequisites === 2 && lessonOf.derivationCount === 3 &&
       lessonOf.sampleCount === 1 && lessonOf.questionCount >= 5, lessonOf);
    ok('вывод раскрывается по шагам',
       lessonOf.wasBefore === 0 && lessonOf.after === 1 && lessonOf.entirely === 5, lessonOf);
    ok('решение примера открывается', lessonOf.solution === true, lessonOf.solution);

    /* Инструменты: полоса настроек, клики по ней НАСТОЯЩЕЙ мышью и рисование
       по холсту. Программный .click() здесь не годится: он не проходит
       hit-testing и не зависит от захвата указателя, поэтому пропускал баг,
       из-за которого на компьютере цвет карандаша не переключался вовсе. */
    await p.evaluate(() => { openSim('kin1d'); setTool('pencil'); });
    await p.waitForTimeout(200);

    const bar = await p.evaluate(() => {
      const b = document.querySelector('#penbar');
      const dot = document.querySelector('#pb-color');
      const num = document.querySelector('#pb-widths .pb-ni');
      const r = k => { const q = k.getBoundingClientRect();
        return [Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2)]; };
      return { isVisible: !b.classList.contains('hidden') && b.getBoundingClientRect().height > 0,
               fits: b.scrollWidth <= b.clientWidth + 1,
               color_: r(dot), thickness: num ? num.value : null };
    });
    ok('полоса настроек инструмента', bar.isVisible && bar.fits && bar.thickness !== null, bar);

    /* Круговая палитра: открывается кнопкой-кружком, выбор мышью по кругу
       ставит цвет и запоминается в «недавних». Шести готовых кнопок в самой
       полосе больше нет — они внутри палитры. */
    await p.mouse.click(bar.color_[0], bar.color_[1]);
    await p.waitForTimeout(150);
    const circleOf = await p.evaluate(() => {
      const e = document.querySelector('#pop-color'), q = e.getBoundingClientRect();
      const cv = document.querySelector('#cw-canvas').getBoundingClientRect();
      return { openOne: !e.classList.contains('hidden'),
               inFrame: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight,
               presetTotal: document.querySelectorAll('#cw-presets .cw-p').length,
               circleOf: [Math.round(cv.left + cv.width * 0.78), Math.round(cv.top + cv.height * 0.3)] };
    });
    ok('круговая палитра открывается кнопкой цвета',
        circleOf.openOne && circleOf.inFrame && circleOf.presetTotal === 6, circleOf);
    await p.mouse.move(circleOf.circleOf[0], circleOf.circleOf[1]);
    await p.mouse.down(); await p.mouse.up();
    await p.waitForTimeout(150);
    const color_ = await p.evaluate(() => ({ c: markStyle('pencil').c, recentOnes: (S.recentColors || []).length }));
    ok('выбор по кругу ставит цвет и запоминается',
        /^#[0-9a-f]{6}$/.test(color_.c) && color_.recentOnes >= 1, color_);
    await p.evaluate(() => document.querySelectorAll('.pop').forEach(x => x.classList.add('hidden')));

    /* Толщина вводится числом, а не выбирается из трёх-четырёх заготовок. */
    await p.fill('#pb-widths .pb-ni', '7.5');
    await p.press('#pb-widths .pb-ni', 'Enter');
    await p.waitForTimeout(150);
    const thickness = await p.evaluate(() => markStyle('pencil').w);
    ok('толщина задаётся числом', Math.abs(thickness - 7.5) < 1e-9, { w: thickness });

    /* Прозрачность — ползунком, а не тремя ступенями. */
    await p.evaluate(() => { const r = document.querySelector('.pb-alpha input[type=range]');
      r.value = 40; r.dispatchEvent(new Event('input', { bubbles: true }));
      r.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(150);
    ok('прозрачность задаётся ползунком',
        Math.abs((await p.evaluate(() => markStyle('pencil').a)) - 0.4) < 1e-9);

    const scene = await p.evaluate(() => { const r = document.querySelector('#scene').getBoundingClientRect();
      return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) }; });
    await p.evaluate(() => { const a = A(); a.annos = []; setTool('pencil'); });
    await p.mouse.move(scene.cx - 60, scene.cy + 60); await p.mouse.down();
    for (const d of [20, 40, 60, 80]) { await p.mouse.move(scene.cx - 60 + d, scene.cy + 60 + d / 2); }
    await p.mouse.up(); await p.waitForTimeout(150);
    const drawn = await p.evaluate(() => { const a = A(), l = a.annos[a.annos.length - 1];
      return { total: a.annos.length, type_: l && l.type, w: l && l.w, a: l && l.a }; });
    ok('карандаш рисует по холсту выбранным стилем',
        drawn.total === 1 && drawn.type_ === 'pencil' && Math.abs(drawn.w - 7.5) < 1e-9
        && Math.abs(drawn.a - 0.4) < 1e-9, drawn);

    // Полоса не должна накрывать шапки плавающих панелей — иначе их не схватить.
    const hud = await p.evaluate(() => {
      const r = document.querySelector('#hud .fp-head').getBoundingClientRect();
      const c = [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
      const top = document.elementFromPoint(c[0], c[1]);
      return { isFree: !!(top && top.closest('#hud .fp-head')),
               covered: top ? (top.id || top.className) : 'ничего' };
    });
    ok('полоса не накрывает шапку панели показателей', hud.isFree, hud);

    /* Настройки положены каждому рисующему инструменту, и каждому — ровно те,
       которыми он умеет пользоваться. В полосе остаётся только то, что меняют
       по ходу рисования; всё прочее — в «Ещё», иначе полоса не влезает в сцену. */
    const tools = await p.evaluate(async () => {
      const r = {};
      for (const t of ['pencil','ruler','circle','area','note','pan','select','eraser']) {
        setTool(t); await new Promise(z => setTimeout(z, 20));
        const bar = document.querySelector('#penbar');
        r[t] = { strip: !bar.classList.contains('hidden'),
                 fits: bar.scrollWidth <= bar.clientWidth + 1,
                 inStrip: [...document.querySelectorAll('#pb-extra .pb-seg')].map(g => g.title),
                 inMore: [...document.querySelectorAll('#tm-body .tm-row .pb-seg')].map(g => g.title),
                 resetOne: document.querySelectorAll('#pb-reset').length };
      }
      return r;
    });
    const drawers = ['pencil','ruler','circle','area'];
    ok('полоса настроек у всех рисующих инструментов',
        drawers.every(t => tools[t].strip)
        && !tools.pan.strip && !tools.select.strip && !tools.eraser.strip
        && !tools.note.strip,        // у карточки своё оформление, полоса стилей ей не нужна
        Object.fromEntries(Object.entries(tools).map(([k, v]) => [k, v.strip])));
    ok('полоса инструмента влезает в сцену',
        drawers.every(t => tools[t].fits),
        Object.fromEntries(drawers.map(t => [t, tools[t].fits])));
    const expected = {
      pencil: [],                                   // на компьютере у карандаша всё в полосе
      ruler:  ['Стрелки','Угол к горизонтали','Выноски как на чертеже','Единица измерения','Знаков после запятой','Подпись с числом'],
      circle: ['Заливка','Подпись с числом'],
      area:   ['Заливка','Подпись с числом'],
    };
    const diverged = drawers.filter(t => tools[t].inMore.join('|') !== expected[t].join('|'));
    ok('каждому инструменту — свой набор настроек', diverged.length === 0,
        Object.fromEntries(diverged.map(t => [t, { needed_: expected[t], exists: tools[t].inMore }])));
    ok('сброс к исходному виду есть у каждого рисующего',
        drawers.every(t => tools[t].resetOne === 1),
        Object.fromEntries(drawers.map(t => [t, tools[t].resetOne])));

    /* Убранные инструменты: транспортир, направляющая, зум рамкой, пробник и
       след за телами. Вектор и размерная линия сведены в линейку. */
    const removedIt = await p.evaluate(async () => {
      const btnOf = t => document.querySelectorAll(`#rail [data-tool="${t}"]`).length;
      setTool('pan'); rulerWithLeaders(); await new Promise(z => setTimeout(z, 20));
      const leaders = { toolOf: S.tool, ext: markStyle('ruler').ext };
      asVector(); await new Promise(z => setTimeout(z, 20));
      const vec = { toolOf: S.tool, arr: markStyle('ruler').arr };
      return { buttonsOf: ['dim','vector','angle','guide','marquee','probe'].map(btnOf),
               traceOf: document.querySelectorAll('#btn-trace').length,
               toolsSection: document.querySelectorAll('#secttools').length,
               leaders, vec: vec };
    });
    ok('убранные инструменты исчезли из стойки',
        removedIt.buttonsOf.every(n => n === 0) && removedIt.traceOf === 0 && removedIt.toolsSection === 0, removedIt);
    ok('вектор и размерная линия сведены в линейку',
        removedIt.leaders.toolOf === 'ruler' && removedIt.leaders.ext === true
        && removedIt.vec.toolOf === 'ruler' && removedIt.vec.arr === 'end', removedIt);

    /* ЗАМЕТКИ-КАРТОЧКИ. Были пометкой на холсте: уезжали вместе со сценой,
       правились через диалог и стирались случайным мазком резинки. Стали
       карточками в экранных координатах со своим заголовком, разметкой,
       размером и связями. */
    const notes2 = await p.evaluate(async () => {
      const pause = m => new Promise(z => setTimeout(z, m));
      openSim('kin1d'); await pause(200);
      LS.set('notes', {}); A().notes = []; renderNotes();
      newNote(160, 120); await pause(60);
      newNote(360, 260); await pause(60);
      const a = A(), [n1, n2] = a.notes;
      n1.title = 'Приложение 1'; n1.text = 'Обычная\n# Чуть крупнее\n## Совсем крупно'; n1.edit = false;
      n2.title = 'Приложение 2'; n2.text = 'Второй текст'; n2.edit = false;
      saveNotes(); renderNotes(); await pause(60);
      const markup = { h1: document.querySelectorAll('.nc-body .h1').length,
                         h2: document.querySelectorAll('.nc-body .h2').length,
                         headers: [...document.querySelectorAll('.ncard .nc-t')].map(e => e.textContent) };
      // связь: линия рисуется, у каждой карточки появляется страница другой
      toggleLink(a, n1.id, n2.id); await pause(60);
      const linkOf = { links: [n1.links.length, n2.links.length],
                      lineCount: document.querySelectorAll('#notelinks line').length,
                      pageCount: document.querySelectorAll('.nc-pager .nc-p').length };
      // чтение связанной внутри карточки
      document.querySelector('.ncard .nc-pager .nc-p').click(); await pause(60);
      const insideOf = { header: document.querySelector('.ncard .nc-t').textContent,
                       backward: !!document.querySelector('.nc-back') };
      // резинка карточки не трогает
      setTool('eraser');
      for (let i = 0; i < 60; i++) erase(-30 + i, 0);
      const afterEraser = A().notes.length;
      // переживают уход в другую симуляцию и обратно
      openSim('proj2d'); await pause(120);
      const foreignCount = A().notes.length;
      openSim('kin1d'); await pause(150);
      const returned = { noteTotal: A().notes.length, cardCount: document.querySelectorAll('.ncard').length,
                          linkCount: A().notes[0].links.length };
      // выгрузка в файл
      let file = null;
      const wasBefore2 = window.saveToFile;
      window.saveToFile = async (name_, blob) => { file = { name_, text_: await blob.text() }; return 'ссылка'; };
      document.querySelector('#mi-notes-save').click();
      for (let i = 0; i < 60 && !file; i++) await pause(50);
      window.saveToFile = wasBefore2;
      A().notes = []; saveNotes(); renderNotes();
      return { markup, linkOf, insideOf, afterEraser, foreignCount, returned,
               file: file && { name_: file.name_, noteTotal: JSON.parse(file.text_).notesList.length } };
    });
    ok('заметка стала карточкой с заголовком и разметкой',
        notes2.markup.h1 === 1 && notes2.markup.h2 === 1
        && notes2.markup.headers.join('|') === 'Приложение 1|Приложение 2', notes2.markup);
    ok('заметки связываются и читаются одна в другой',
        notes2.linkOf.links[0] === 1 && notes2.linkOf.links[1] === 1 && notes2.linkOf.lineCount === 1
        && notes2.linkOf.pageCount === 2 && notes2.insideOf.header === 'Приложение 2' && notes2.insideOf.backward,
        { ...notes2.linkOf, ...notes2.insideOf });
    ok('резинка не стирает заметки', notes2.afterEraser === 2, notes2.afterEraser);
    ok('заметки свои у каждой симуляции и переживают возврат',
        notes2.foreignCount === 0 && notes2.returned.noteTotal === 2 && notes2.returned.cardCount === 2
        && notes2.returned.linkCount === 1, { foreignCount: notes2.foreignCount, ...notes2.returned });
    ok('заметки выгружаются в файл',
        notes2.file && notes2.file.name_ === 'kin1d-заметки.json' && notes2.file.noteTotal === 2, notes2.file);

    /* Линейка меряет в выбранных единицах и с выбранной точностью. */
    const measures = await p.evaluate(() => ({
      m:  lengthMeasure(2.53718, { unit: 'm',  dec: 2 }),
      mm: lengthMeasure(2.53718, { unit: 'mm', dec: 1 }),
      km: lengthMeasure(2.53718, { unit: 'km', dec: 3 }),
    }));
    ok('линейка меряет в выбранных единицах',
        measures.m === '2.54 м' && measures.mm === '2537.2 мм' && measures.km === '0.003 км', measures);

    /* Shift при рисовании держит направление, а не панорамирует сцену:
       раньше Shift+ЛКМ уводил вид, и построить горизонталь было нечем. */
    const wasBefore = await p.evaluate(() => { const a = A(); a.annos = []; setTool('ruler');
      return { x: a.view.x, y: a.view.y }; });
    await p.keyboard.down('Shift');
    await p.mouse.move(scene.cx - 120, scene.cy - 40); await p.mouse.down();
    for (const d of [40, 90, 140]) await p.mouse.move(scene.cx - 120 + d, scene.cy - 40 + 7);
    await p.mouse.up();
    await p.keyboard.up('Shift');
    const exactly = await p.evaluate(() => { const a = A(), l = a.annos[a.annos.length - 1];
      return { total: a.annos.length, type_: l && l.type,
               angle: l && Math.round(Math.atan2(l.p[3] - l.p[1], l.p[2] - l.p[0]) * 180 / Math.PI),
               viewKind: { x: a.view.x, y: a.view.y } }; });
    ok('Shift держит направление и не уводит сцену',
        exactly.total === 1 && exactly.type_ === 'ruler' && exactly.angle === 0
        && exactly.viewKind.x === wasBefore.x && exactly.viewKind.y === wasBefore.y, exactly);

    // Alt+клик стирает пометку, не заставляя уходить за резинкой в стойку.
    await p.keyboard.down('Alt');
    await p.mouse.click(scene.cx - 60, scene.cy - 40);
    await p.keyboard.up('Alt');
    const erased = await p.evaluate(() => ({ remaining: A().annos.length }));
    ok('Alt+клик стирает пометку под курсором', erased.remaining === 0, erased);

    /* Меню сцены разложено по вкладкам: на виду одна группа, а не все
       одиннадцать команд разом. «Конструктор» есть только там, где сцену
       действительно собирают мышью, и открывается сразу. */
    const menu = await p.evaluate(async () => {
      const shown = () => [...document.querySelectorAll('#pop-simmenu .mt-page:not(.hidden) .item:not(.hidden)')]
                            .filter(i => getComputedStyle(i).display !== 'none').map(i => i.textContent.trim());
      openSim('kin1d'); await new Promise(z => setTimeout(z, 150));
      openSimMenu(500, 300);
      const regular = { tabs: [...document.querySelectorAll('#simmenu-tabs .mt-t')].map(t => t.textContent),
                        scene_: shown() };
      setMenuTab('more'); regular.moreOf = shown();
      openSim('resistors'); await new Promise(z => setTimeout(z, 200));
      openSimMenu(500, 300);
      const circuit = { tabs: [...document.querySelectorAll('#simmenu-tabs .mt-t')].map(t => t.textContent),
                     isActive: document.querySelector('#simmenu-tabs .mt-t.on').dataset.tab,
                     partCount: document.querySelectorAll('#simmenu-tools .item').length };
      document.querySelector('#pop-simmenu').classList.add('hidden');
      return { regular: regular, circuit, total: document.querySelectorAll('#pop-simmenu .item').length };
    });
    ok('меню сцены разложено по вкладкам',
        menu.regular.tabs.join('|') === 'Сцена|Данные|Наборы|Ещё'
        && menu.regular.scene_.length === 7 && menu.regular.moreOf.length === 5 && !menu.regular.moreOf.includes('Мой путь') && !menu.regular.moreOf.includes('Мастерская') && menu.regular.moreOf.includes('Ссылка на этот опыт') && menu.regular.moreOf.includes('Урок по слайдам')
        && menu.total > menu.regular.scene_.length, menu.regular);
    ok('конструктор получает свою вкладку и открывает её сразу',
        menu.circuit.tabs.includes('Конструктор') && menu.circuit.isActive === 'build'
        && menu.circuit.partCount > 0, menu.circuit);

    /* Меню открывают КНОПКОЙ, а не вызовом openSimMenu из теста. Кнопка идёт
       через общий popup(), который только снимает класс hidden: без сборки
       содержимого в меню оставалась одна вкладка «Сцена», а остальные
       команды исчезали. Проверка именно этого пути. */
    await p.evaluate(async () => { openSim('kin1d'); await new Promise(z => setTimeout(z, 200)); });
    await p.click('#btn-simmenu');
    await p.waitForTimeout(150);
    const byButton = await p.evaluate(() => ({
      tabCount: document.querySelectorAll('#simmenu-tabs .mt-t').length,
      total: document.querySelectorAll('#pop-simmenu .item').length,
      shown: document.querySelectorAll('#pop-simmenu .mt-page:not(.hidden) .item').length,
      openState: !document.querySelector('#pop-simmenu').classList.contains('hidden') }));
    ok('кнопка ⋮ открывает меню со всеми вкладками',
        byButton.openState && byButton.tabCount === 4 && byButton.total >= 12
        && byButton.shown >= 4, byButton);
    await p.evaluate(() => document.querySelectorAll('.pop').forEach(x => x.classList.add('hidden')));

    // Режим учителя: варианты различаются, ключ сходится с пересчётом.
    const teach = await p.evaluate(() => {
      const topics = ALL.filter(t => (t.problems || []).length).map(t => t.id);
      const v = buildVariants({ topics, levels: [1,2,3,4], count: 4, per: 4, seed: 11 });
      const presets_ = new Set(v.map(x => x.items.map(i => JSON.stringify(i.params)).join('|')));
      let agreed = 0, total = 0;
      for (const variant of v) for (const it of variant.items) {
        total++;
        const again = it.pr.answer(it.params);
        if (Number.isFinite(again) && Number.isFinite(it.answer) &&
            Math.abs(again - it.answer) <= Math.abs(it.answer) * 1e-12) agreed++;
      }
      return { variantCount: v.length, distinct: presets_.size, total: total, agreed };
    });
    ok('варианты контрольной различаются', teach.distinct === teach.variantCount, teach);
    ok('лист ответов сходится с пересчётом', teach.agreed === teach.total && teach.total > 10, teach);

    // F11 в браузере: кольцо из двух режимов, «весь экран в окне» не предлагается.
    const wm = await p.evaluate(() => {
      const seq = [];
      prefSet('winMode', 'window');
      for (let i = 0; i < 4; i++) { cycleWindowMode(); seq.push(prefGet('winMode')); }
      prefSet('winMode', 'window');
      return seq;
    });
    ok('F11 переключает режим окна', wm.join(',') === 'full,window,full,window', wm);


    // Выделение текста: запрещено везде, кроме полей ввода.
    const sel = await p.evaluate(() => {
      const i = document.createElement('input'); document.body.appendChild(i);
      const r = { body: getComputedStyle(document.body).userSelect,
                  input: getComputedStyle(i).userSelect };
      i.remove(); return r;
    });
    ok('текст не выделяется, поля — выделяются',
        sel.body === 'none' && sel.input === 'text', sel);

    // Вкладка «Задачи» скрыта там, где задач нет.
    const tabs = await p.evaluate(async () => {
      const empty = ALL.find(t => !(t.problems || []).length);
      const full = ALL.find(t => (t.problems || []).length);
      const st = {};
      for (const [k, t] of [['empty', empty], ['exists', full]]) {
        if (!t) { st[k] = null; continue; }
        openTopic(t.id); await new Promise(r => setTimeout(r, 30));
        const el = document.querySelector('#tabs');
        st[k] = el.classList.contains('hidden') ? 'скрыт' : 'виден';
      }
      return st;
    });
    ok('вкладки прячутся, когда задач нет',
        (tabs.empty === null || tabs.empty === 'скрыт') && tabs.exists === 'виден', tabs);

    /* ОТМЕТКИ О РЕШЁННОМ. Ключом служило место задачи в главе (тема + номер),
       поэтому вставленная в середину задача сдвигала чужие галочки на соседей:
       человек открывал главу и видел решённым то, чего не решал. Теперь ключ —
       имя задачи, посчитанное по её условию. Проверяем оба свойства: имя не
       меняется от вставки и ни у каких двух задач оно не совпадает. */
    const names = await p.evaluate(() => {
      const t = ALL.find(x => (x.problems || []).length > 2);
      const wasBefore2 = t.problems.map(pr => problemId(t, pr));
      t.problems.unshift({ name: 'вставка', statement: 'Свежая задача, вставленная первой.' });
      const became_ = t.problems.slice(1).map(pr => problemId(t, pr));
      t.problems.shift();
      const seen = new Set();
      let total = 0, repeatCount = 0;
      for (const topic_2 of ALL) for (const pr of topic_2.problems || []) {
        total++;
        const k = problemId(topic_2, pr);
        if (seen.has(k)) repeatCount++;
        seen.add(k);
      }
      return { shiftedBy: wasBefore2.filter((k, i) => k !== became_[i]).length, total: total, repeatCount };
    });
    ok('имя задачи не зависит от её места в главе',
        names.shiftedBy === 0 && names.repeatCount === 0 && names.total >= 384, names);

    /* Архив с прошлой версии и уже сохранённый прогресс написаны старыми
       ключами. Их переводят на имена — и тот, кого не опознали, остаётся как
       был: лучше лишняя галочка, чем потерянная. */
    const perUnit = await p.evaluate(() => {
      const t = ALL.find(x => (x.problems || []).length > 2);
      const became_ = convertMarks({ [t.id + '#1']: true, 'нет-такой-темы#9': true });
      return { convertedIt: became_[problemId(t, t.problems[1])] === true,
               oldRemoved: !((t.id + '#1') in became_),
               foreignKept: became_['нет-такой-темы#9'] === true };
    });
    ok('старые отметки по номеру переводятся в имена',
        perUnit.convertedIt && perUnit.oldRemoved && perUnit.foreignKept, perUnit);

    /* Настройки открывали раздел по имени из хранилища. Имя из будущей версии
       (или просто опечатка) не находилось в списке, и весь экран падал на
       чтении имени у ничего. Незнакомый раздел должен превращаться в первый. */
    const setting = await p.evaluate(() => {
      try {
        openPrefs('такого-раздела-нет');
        const t = document.querySelector('#prefs-title').textContent;
        const n = document.querySelectorAll('#prefs-body *').length;
        closePrefs();
        return { header: t, fieldTotal: n };
      } catch (e) { return { error: e.message }; }
    });
    ok('настройки переживают неизвестный раздел',
        !setting.error && !!setting.header && setting.fieldTotal > 0, setting);

    /* ПРИЁМЫ ВЫВОДОВ. Под каждым шагом — метки математики, которой он сделан
       (js/ops.js), метка открывает карточку статьи, из карточки — переход в
       другой вывод тем же приёмом. Отдельной главы математики нет, поэтому
       всё это держится на трёх вещах, их и проверяем: метки дошли до экрана
       все до одной, карточка встаёт у метки и не закрывает её, переход
       раскрывает нужный вывод до нужного шага. */
    const technique = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      openTopic('mech.osc'); await sleep(150);
      const wasExpected = S.topic.derivations.reduce((n, dv) =>
        n + dv.steps.reduce((m, st) => m + st.op.length, 0), 0);
      const markCount = document.querySelectorAll('#pane .op-chip').length;
      const d = document.querySelector('#pane .deriv[data-d="1"]');
      d.querySelector('.dv-all').click();
      const chip = d.querySelector('.dv-step[data-k="1"] .op-chip');
      chip.scrollIntoView({ block: 'center' }); await sleep(50);
      chip.click(); await sleep(200);
      const c = document.querySelector('#opcard');
      const cr = c.getBoundingClientRect(), mr = chip.getBoundingClientRect();
      const out = {
        markCount, wasExpected, openOne: techniqueOpen(), technique: c.dataset.op,
        formulaCount: c.querySelectorAll('.katex').length,
        inFrame: cr.left >= 0 && cr.top >= 0 && cr.right <= innerWidth && cr.bottom <= innerHeight,
        markVisible: mr.bottom <= cr.top || mr.top >= cr.bottom || mr.right <= cr.left || mr.left >= cr.right,
        linkTotal: c.querySelectorAll('.opc-go').length,
      };
      const go = c.querySelector('.opc-go');
      const [tid, dd, kk] = [go.dataset.t, +go.dataset.d, +go.dataset.k];
      go.click(); await sleep(400);
      const step_ = document.querySelector(`#pane .deriv[data-d="${dd}"] .dv-step[data-k="${kk}"]`);
      out.wentOver = S.topic.id === tid && !!step_ && step_.classList.contains('on') &&
        !!step_.querySelector(`.op-chip[data-op="${out.technique}"]`);
      out.hasClosed = !techniqueOpen();
      /* Справочник: вкладки обязаны показывать по одной странице. До 1.7.0
         у .ref-body.hidden не было правила, и все страницы стояли друг под
         другом — вкладка «Константы» подсвечивалась, но ничего не меняла. */
      openPrefs('ref'); await sleep(100);
      document.querySelector('#prefs [data-ref="o"]').click();
      out.pageCount = [...document.querySelectorAll('#prefs .ref-body')]
        .filter(x => getComputedStyle(x).display !== 'none').length;
      out.rowCount = document.querySelectorAll('#prefs .op-row').length;
      document.querySelector('#prefs .op-row').click(); await sleep(100);
      out.fromReference = techniqueOpen();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(50);
      out.escClosed = !techniqueOpen();
      out.settingsKept = !document.querySelector('#prefs').classList.contains('hidden');
      closePrefs();
      return out;
    });
    ok('метки приёмов стоят под каждым шагом вывода',
        technique.markCount > 0 && technique.markCount === technique.wasExpected, technique);
    ok('карточка приёма встаёт у метки и не закрывает её',
        technique.openOne && technique.technique === 'малый-угол' && technique.formulaCount > 0 &&
        technique.inFrame && technique.markVisible, technique);
    ok('из карточки — в другой вывод тем же приёмом, до нужного шага',
        technique.linkTotal >= 1 && technique.wentOver && technique.hasClosed, technique);
    ok('вкладки справочника показывают по одной странице',
        technique.pageCount === 1 && technique.rowCount === 41, technique);
    ok('Esc закрывает карточку, а настройки под ней остаются',
        technique.fromReference && technique.escClosed && technique.settingsKept, technique);

    /* ВЫЧИСЛИТЕЛЬ. Сам счёт проверяет tests/calc.mjs; здесь — что до него
       можно добраться и что он работает в настоящей странице: строка с
       единицами и погрешностью, кнопка «решить» у формулы в конспекте,
       ответ задачи с единицами и ответ не той размерности. */
    const calc = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const out = {};
      document.querySelector('#btn-calc').click(); await sleep(150);
      out.didOpen = !document.querySelector('#calc').classList.contains('hidden');
      const input = document.querySelector('#calc-in');
      input.value = '(2,5 ± 0,1) м / (3,0 ± 0,2) с'; input.dispatchEvent(new Event('input')); await sleep(200);
      out.count_ = document.querySelector('#calc-out .calc-res').textContent;
      input.value = '2 м + 3 с'; input.dispatchEvent(new Event('input')); await sleep(200);
      out.error = document.querySelector('#calc-out .calc-err').textContent;
      closeCalc();
      openTopic('mech.osc'); await sleep(200);
      out.solveButtons = document.querySelectorAll('#pane .f-solve').length;
      // «решить» у маятника: T = 2π√(L/g), найдём g
      const i = S.topic.formulas.findIndex(f => /\\dfrac\{L\}\{g\}/.test(f.tex));
      document.querySelector(`#pane .f-solve[data-f="${i}"]`).click(); await sleep(250);
      document.querySelector('#calc-unk .calc-v[data-v="g"]').click(); await sleep(150);
      for (const inp of document.querySelectorAll('#calc-fields .calc-val')) {
        inp.value = inp.dataset.v === 'T' ? '(2,00 ± 0,01) с' : '(1,000 ± 0,005) м';
        inp.dispatchEvent(new Event('input'));
      }
      await sleep(250);
      out.formula = document.querySelector('#calc-fres .calc-res').textContent.replace(/\s+/g, ' ');
      out.expression = !!document.querySelector('#calc-fres .calc-ftex .katex');
      closeCalc();
      // задача: ответ с единицами и не той размерности
      document.querySelector('#tabs button[data-tab="problems"]').click(); await sleep(250);
      const problem = document.querySelector('#pane .problem');
      const t = S.topic, pr = t.problems[+problem.dataset.i];
      const P = pr.sim ? rt(pr.sim).params : {};
      const correct = pr.answer(P);
      out.unitOf = pr.unit;
      const enter = async text_ => { problem.querySelector('input').value = text_; problem.querySelector('.check').click(); await sleep(80);
        return problem.querySelector('.verdict').textContent; };
      // правильный ответ, но в тысячу раз более мелких единицах той же величины
      const fine = { 'м': 'мм', 'с': 'мс', 'кг': 'г', 'Н': 'мН', 'Дж': 'мДж', 'м/с': 'мм/с' }[pr.unit];
      out.withUnits = fine ? await enter(String(correct * 1000).replace('.', ',') + ' ' + fine) : 'нет подходящей единицы';
      out.wrongDim = await enter('3 кг·м²');
      return out;
    });
    ok('вычислитель: единицы, погрешность и ошибка размерности в странице',
      calc.didOpen && calc.count_ === '0,83 ± 0,06 м/с' && /одинаковое/.test(calc.error), calc);
    ok('кнопка «решить» у формулы: g маятника с погрешностью',
      calc.solveButtons > 0 && /9,87 ± 0,11 м\/с²/.test(calc.formula) && calc.expression, calc);
    ok('ответ задачи с единицами переводится, не та размерность названа',
      /верно/.test(calc.withUnits) && /размерность не та/.test(calc.wrongDim), { withUnits: calc.withUnits, wrongDim: calc.wrongDim, unitOf: calc.unitOf });

    /* ПРОИЗВОДНАЯ И ИНТЕГРАЛ НА ГРАФИКАХ. Числа сверяет tests/graphs.mjs;
       здесь — что настоящий щелчок и протяжка мышью по холсту доходят до
       разбора. Историю набираем шагами расчёта, а не ожиданием: так
       быстрее и одинаково на любой машине. */
    const typeIn = async (topic_2, simOf, seconds) => {
      await p.evaluate(([topic_3, simOf2, seconds2]) => {
        openTopic(topic_3); openSim(simOf2); S.playing = false;
        const a = A();
        /* 10.2.1: сцена может открываться со своего набора (§ 1 — падение до земли);
           касательная и площадь сверяются на умолчаниях параметров */
        for (const q of a.def.params) if (q.key) a.params[q.key] = q.default;
        restart(a);
        for (let k = 0; k < seconds2 / DT; k++) { a.def.step(a.state, DT, a.params); if (++a.tick % 6 === 0) record(a); }
        drawGraphs();
      }, [topic_2, simOf, seconds]);
      await p.waitForTimeout(100);
    };
    const canvas_ = async n => { const c = (await p.$$('#gbox canvas.gcv'))[n]; await c.scrollIntoViewIfNeeded(); return c.boundingBox(); };
    const parse_ = () => p.evaluate(() => document.querySelector('#g-an').innerText.replace(/\s+/g, ' '));
    await typeIn('mech.1d', 'kin1d', 3);
    const hintText = await parse_();
    let r = await canvas_(0);
    await p.mouse.click(r.x + r.width * 0.55, r.y + r.height / 2); await p.waitForTimeout(150);
    const tangent = await parse_();
    r = await canvas_(1);
    await p.mouse.move(r.x + r.width * 0.2, r.y + r.height / 2); await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.8, r.y + r.height / 2, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(150);
    const area2 = await parse_();
    ok('касание графика x(t): наклон сверен с v(t)',
      hintText.trim() === '' && /Касательная в момент/.test(tangent) &&
      /Наклон графика «x\(t\)»: [\d,−-]+ м\/с\. График «v\(t\)» в этот же момент: [\d,−-]+ м\/с — совпадает/.test(tangent), { hintText, tangent: tangent });
    ok('протяжка по графику v(t): площадь сверена с изменением x(t)',
      /Площадь под графиком «v\(t\)»: [\d,−-]+ м\. Изменение величины «x\(t\)» за это время: [\d,−-]+ м — совпадает/.test(area2), area2);
    await typeIn('mech.osc', 'pendulum', 3);
    r = await canvas_(0);
    await p.mouse.click(r.x + r.width * 0.4, r.y + r.height / 2); await p.waitForTimeout(150);
    const pendulumOf = await parse_();
    ok('угол в градусах против угловой скорости в рад/с — через вычислитель', /рад\/с — совпадает/.test(pendulumOf), pendulumOf);
    await typeIn('em.induction', 'lenz', 3);
    const lenz2 = await p.evaluate(() => {
      const a = A(); if (!a || a.def !== SIMS.lenz) return 'нет симуляции';
      // момент большой ЭДС, где сверка не вырождается в «0 = 0», — и не на
      // ступеньке: поток через рамку кусочно-линейный, на изломе наклон по
      // точкам неточен (и текст это признаёт), а на полке он точен
      const H = a.hist, ee = k => H[k].v[1][0], exactly2 = k => [-3, -2, -1, 1, 2, 3].every(d => Math.abs(ee(k + d) - ee(k)) < 0.05 * Math.abs(ee(k)));
      let i = -1;
      for (let k = 4; k < H.length - 4; k++) if (exactly2(k) && (i < 0 || Math.abs(ee(k)) > Math.abs(ee(i)))) i = k;
      if (i < 0) return 'нет полки ЭДС';
      analysis = { viewKind: 'tangent', t1: H[i].t, g: 0 }; drawGraphs();
      return document.querySelector('#g-an').innerText.replace(/\s+/g, ' ');
    });
    ok('ЭДС = −dΦ/dt: наклон берётся с минусом', /взятый с минусом: [\d,−-]*[1-9]/.test(lenz2) && /совпадает/.test(lenz2), lenz2);
    const resetOne = await p.evaluate(() => { restart(A()); drawGraphs(); return document.querySelector('#g-an').innerText; });
    // 5.0.0: без разбора блок пуст и не занимает места — подсказки-абзаца больше нет
    ok('сброс симуляции снимает разбор', resetOne.trim() === '', resetOne);

    /* ============ «Мой путь»: журнал, диагностика, тренажёр, «От вопроса» ============ */
    /* «Второй закон»: число тел задаёт n, поля bodies там нет. Группа
       «Тело 2» была зашита под bodies и не показывалась никогда. */
    await p.evaluate(() => { openTopic('mech.dyn'); openSim('newton2'); });
    const bodyGroups = () => p.evaluate(() => [...document.querySelectorAll('#params .pg-h span')].map(x => x.textContent).filter(x => /^Тело/.test(x)).join());
    const fieldN = p.locator('#params .param[data-key="n"] input');
    await fieldN.fill('3'); await fieldN.press('Enter'); await p.waitForTimeout(150);
    const three = await bodyGroups();
    await fieldN.fill('1'); await fieldN.press('Enter'); await p.waitForTimeout(150);
    const one = await bodyGroups();
    await fieldN.fill('2'); await fieldN.press('Enter'); await p.waitForTimeout(150);
    ok('динамика: при трёх телах видны параметры всех трёх, при одном — только первого',
      three === 'Тело 1,Тело 2,Тело 3' && one === 'Тело 1' && (await bodyGroups()) === 'Тело 1,Тело 2', { three, one });

    /* «Мой путь»: кнопка, пять вкладок, карта из 27 тем, Esc закрывает */
    await p.evaluate(() => { localStorage.removeItem('physim.journal'); learnJournal = null; });
    await p.click('#btn-path'); await p.waitForTimeout(350);
    const pathView = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const r = { isOpen: pathOpen(), tabs: [...document.querySelectorAll('#path [data-pt]')].map(b => b.textContent) };
      r.startAt = !!document.querySelector('#path .pt-start');
      document.querySelector('#path [data-pt="map"]').click(); await sleep(150);
      r.nodeCount = document.querySelectorAll('#path .pm-n').length;
      r.front = [...document.querySelectorAll('#path .pm-n.front')].map(g => g.dataset.id);
      document.querySelector('#path .pm-n[data-id="mech.dyn"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await sleep(100);
      r.card = (document.querySelector('#pm-card') || {}).textContent || '';
      document.querySelector('#path [data-pt="ask"]').click(); await sleep(100);
      r.questionCount = document.querySelectorAll('#path .aq-i').length;
      return r;
    });
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    const didClose = await p.evaluate(() => !pathOpen());
    ok('«Мой путь»: пять вкладок, карта всех тем, фронт — начало курса, Esc закрывает',
      pathView.isOpen && pathView.tabs.join('|') === 'Сегодня|Карта|Диагностика|Навыки|От вопроса' && pathView.startAt &&
      pathView.nodeCount === 36 && pathView.front.join() === 'intro.dim,mech.1d' && /Одномерное движение/.test(pathView.card) &&
      pathView.questionCount >= 36 && didClose, pathView);

    /* Неверный ответ с перепутанными sin и cos узнаётся и записывается */
    const fan = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      for (const t of ALL) for (const [i, pr] of (t.problems || []).entries()) {
        if (!pr.sim || !SIMS[pr.sim]) continue;
        const P = rt(pr.sim).params, def = SIMS[pr.sim];
        const q = def.params.find(q => answerParams(pr, P).includes(q.key) && q.unit === '°' && P[q.key] !== 45 && P[q.key] !== 0);
        if (!q) continue;
        let v; try { v = pr.answer(Object.assign({}, P, { [q.key]: 90 - P[q.key] })); } catch (e) { continue; }
        if (!isFinite(v) || Math.abs(v - pr.answer(P)) <= Math.abs(pr.answer(P)) * 0.02) continue;
        openTopic(t.id); document.querySelector('#tabs button[data-tab="problems"]').click(); await sleep(150);
        const el = document.querySelector(`#pane .problem[data-i="${i}"]`);
        el.querySelector('input').value = String(v); el.querySelector('.check').click(); await sleep(80);
        const z = journalOf().problems_[problemId(t, pr)];
        return { topic_: t.id, verdictOf: el.querySelector('.verdict').textContent, parse_: (el.querySelector('.pr-fan') || {}).textContent || '',
          buttonOf: !!el.querySelector('.pr-fan-go'), recorded: !!z && z.p.length === 1 && z.p[0][2] === 'sin-cos',
          strip: (document.querySelector('#t-path') || {}).textContent || '' };
      }
      return null;
    });
    ok('неверный ответ: «похоже, перепутаны sin и cos», попытка в журнале, полоса темы обновилась',
      fan && /sin и cos/.test(fan.parse_) && fan.buttonOf && fan.recorded && /в работе|трудности/.test(fan.strip), fan);

    /* Диагностика целиком: двенадцать «не знаю» → совет начать с 1D */
    const diagnostic = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      localStorage.removeItem('physim.diagRun'); diagOf = null;
      openPath('diag'); await sleep(100);
      document.querySelector('#dg-go').click(); await sleep(80);
      let n = 0;
      while (document.querySelector('#path .pc-skip') && n < 20) {
        document.querySelector('#path .pc-skip').click(); await sleep(30);
        document.querySelector('#path .pc-nextbtn').click(); await sleep(30); n++;
      }
      const r = { problemCount: n, totalOf: (document.querySelector('#path .dg-res') || {}).textContent || '', stored: !!journalOf().diagnostic };
      closePathPanel(); return r;
    });
    ok('диагностика: 12 задач и совет начать с «Одномерного движения»',
      diagnostic.problemCount === 12 && /Начните с темы «Одномерное движение»/.test(diagnostic.totalOf) && diagnostic.stored, diagnostic);

    /* Тренажёр навыка: пять верных подряд чинят его */
    const drill = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      openPath('skills', { skillOf: 'signOf' }); await sleep(100);
      for (let k = 0; k < 5; k++) {
        const inp = document.querySelector('#sk-train input');
        inp.value = String(trainer.exercise_.answer).replace('.', ',');
        document.querySelector('#sk-train .sk-check').click(); await sleep(40);
        if (k < 4) { document.querySelector('#sk-train .sk-check').click(); await sleep(40); }
      }
      const r = { repaired: !!(document.querySelector('#sk-train .sk-fixed')), journalOf: journalOf().trainer['signOf'] };
      closePathPanel(); return r;
    });
    ok('тренажёр: пять верных подряд — навык починен', drill.repaired && drill.journalOf.correct === 5, drill);

    /* «От вопроса» открывает тему и симуляцию */
    const question = await p.evaluate(async () => {
      openPath('ask'); await new Promise(r => setTimeout(r, 100));
      const b = [...document.querySelectorAll('#path .aq-i')].find(x => x.dataset.s === 'orbit'); b.click();
      await new Promise(r => setTimeout(r, 200));
      return { topic_: S.topic.id, simOf: S.active, isClosed: !pathOpen() };
    });
    ok('«От вопроса»: «Почему спутник не падает?» ведёт в гравитацию и орбиту', question.topic_ === 'mech.grav' && question.simOf === 'orbit' && question.isClosed, question);

    /* Настройки: карточка темы, код обмена туда и обратно, профиль с возвратом */
    const settings2 = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const wasBefore2 = JSON.stringify(S.settings);
      openPrefs('quick'); await sleep(100);
      document.querySelector('[data-theme-id="oled"]').click(); await sleep(50);
      const r = { paletteOf: document.documentElement.dataset.palette, tone: document.documentElement.dataset.theme };
      document.querySelector('[data-acc="teal"]').click(); await sleep(50);
      r.accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      r.hue = getComputedStyle(document.documentElement).getPropertyValue('--accent-300').trim();
      const code = settingsCode(); r.code = /^PHYSIM1:/.test(code);
      S.settings = JSON.parse(wasBefore2); applySettings();
      r.back_ = parseCode(code);
      let foreignItem = ''; try { parseCode('PHYSIM1:' + btoa('{"fs":"<img>","palette":"virus","theme":"dark"}')); } catch (e) { foreignItem = e.message; }
      r.foreignItem = parseCode('PHYSIM1:' + btoa('{"fs":"<img>","palette":"virus","theme":"dark"}'));
      openPrefs('quick'); await sleep(50);
      document.querySelector('[data-prof="0"]').click(); await sleep(50);
      r.projector = prefGet('fs') === 15 && prefGet('palette') === 'contrast';
      document.querySelector('#q-undo').click(); await sleep(50);
      r.restored = prefGet('palette') === JSON.parse(wasBefore2).palette || prefGet('palette') === 'std';
      r.segments = document.querySelectorAll('#prefs-body .seg').length;
      closePrefs(); S.settings = JSON.parse(wasBefore2); applySettings();
      return r;
    });
    ok('настройки: тема карточкой, производные оттенки акцента, код обмена, профиль и «вернуть как было»',
      settings2.paletteOf === 'oled' && settings2.tone === 'dark' && settings2.accentColor === '#0d9488' && settings2.hue && settings2.hue !== '#d2cefd' &&
      settings2.code && settings2.back_.palette === 'oled' && settings2.back_.accent === 'teal' &&
      settings2.foreignItem.theme === 'dark' && !('fs' in settings2.foreignItem) && !('palette' in settings2.foreignItem) &&
      settings2.projector && settings2.restored && settings2.segments >= 4, settings2);

    /* журнал сливается из файла, а не затирается */
    const merge = await p.evaluate(() => {
      const log = journalOf(), n0 = Object.keys(log.problems_).length;
      const foreignItem = LEARN.newJournal();
      LEARN.recordAttempt(foreignItem, { topic_: 'mech.1d', problem: 'чужая#1', level: 2, ok: true, t: 1 });
      mergeJournal(JSON.parse(JSON.stringify(foreignItem)));
      return { wasBefore: n0, became_: Object.keys(journalOf().problems_).length };
    });
    ok('прогресс из файла сливается с текущим', merge.became_ === merge.wasBefore + 1, merge);

    /* ============ Диалоги, цвета разделов, главная ============ */
    /* Диалог подтверждения жил под настройками (z-index 80 против 140):
       «Сбросить настройки» открывал окно, которого не видно. */
    await p.evaluate(() => { S.settings.fs = 14; applySettings(); openPrefs('data'); });
    await p.click('#pref-reset-all'); await p.waitForTimeout(200);
    const dialog = await p.evaluate(() => {
      const m = document.querySelector('#modal-ask .modal').getBoundingClientRect();
      const el = document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2);
      return { overTop: !!el && !!el.closest('#modal-ask'), focus_: document.activeElement && document.activeElement.id };
    });
    await p.click('#ask-ok'); await p.waitForTimeout(150);
    const afterReset = await p.evaluate(() => {
      // сообщение пропускает указатель насквозь, поэтому elementFromPoint его не видит:
      // сверяем, что оно показано и лежит слоем выше настроек
      const t = document.querySelector('#toast'), z = el => +getComputedStyle(el).zIndex;
      const r = { fs: prefGet('fs'), messageVisible: t.classList.contains('show') && z(t) > z(document.querySelector('#prefs')), restoreIt: !!LS.get('prefsUndo', null) };
      closePrefs(); return r;
    });
    ok('диалог «Сбросить настройки?» поверх настроек, сброс работает, сообщение видно над настройками',
      dialog.overTop && dialog.focus_ === 'ask-ok' && afterReset.fs === 12 && afterReset.messageVisible && afterReset.restoreIt, { dialog, afterReset });
    await p.evaluate(() => prefSet('deskLayout', 'classic'));   // сброс вернул раскладку по умолчанию

    /* Цвет и значок раздела: дерево, шапка темы, сводка, полоса чтения */
    const sectionOf = await p.evaluate(async () => {
      openTopic('th.kinetic'); await new Promise(r => setTimeout(r, 150));
      const sec = [...document.querySelectorAll('#tree .sec')].find(x => /МКТ/.test(x.textContent));
      const pane = document.querySelector('#pane');
      pane.scrollTop = (pane.scrollHeight - pane.clientHeight) / 2; pane.dispatchEvent(new Event('scroll'));
      await new Promise(r => setTimeout(r, 120));
      const ch = document.querySelector('.chead');
      return { treeColor: sec && sec.classList.contains('sx') && !!sec.querySelector('.sec-ic'),
        color_: getComputedStyle(ch).getPropertyValue('--sec').trim(), noChips: !document.querySelector('#t-ic, .chead .tm-chip'),
        summary: document.querySelector('#t-meta').textContent.replace(/\s+/g, ' ').trim(),
        reading_: document.querySelector('#readbar i').style.transform, upward: !document.querySelector('.to-top').classList.contains('hidden') };
    });
    ok('раздел в цвете: значок в дереве, в шапке только время чтения (5.0), полоса чтения и «наверх»',
      sectionOf.treeColor && /^#|^rgb/.test(sectionOf.color_) && sectionOf.noChips && /^· \d+ мин$/.test(sectionOf.summary) &&
      /scaleX\(0\.[1-9]/.test(sectionOf.reading_) && sectionOf.upward, sectionOf);

    /* Главный экран: при запуске, разделы открывают первую неосвоенную тему */
    {
      const hp = await b.newPage({ viewport: { width: 1400, height: 900 } });
      const hErrs = []; hp.on('pageerror', e => hErrs.push(e.message));
      await hp.route('**cdnjs.cloudflare.com**', r => r.abort());
      await hp.goto(url); await hp.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {}); await hp.waitForTimeout(500);
      // 12.5: главная — карта курса: раздел — линия своего цвета, тема — станция
      // 13.0: главная — тетрадь: оглавление разделов с формулой и засечками прогресса
      const home = await hp.evaluate(() => ({ isVisible: homeOpen(), sectionCount: document.querySelectorAll('#home .nb-name[data-sec]').length,
        formulas: [...document.querySelectorAll('#home .nb-f')].map(x => x.textContent.trim()),
        searchOf: !document.querySelector('#hm-search'), tallies: document.querySelectorAll('#home .nb-tally').length }));
      await hp.click('#home .nb-name[data-sec="optics"]'); await hp.waitForTimeout(250);
      const topic_ = await hp.evaluate(() => ({ topic_: S.topic.id, isHiddenNow: !homeOpen() }));
      await hp.click('#tbrand'); await hp.waitForTimeout(200);
      const again_ = await hp.evaluate(() => ({ isVisible: homeOpen(), continueIt: (document.querySelector('#home .nb-cont') || {}).textContent || '' }));
      await hp.evaluate(() => { S.settings.startScreen = 'last'; applySettings(); });
      await hp.reload(); await hp.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {}); await hp.waitForTimeout(500);
      const noHome = await hp.evaluate(() => ({ isVisible: homeOpen(), topic_: S.topic.id }));
      ok('главный экран: 7 разделов с формулой и прогрессом, раздел ведёт в тему, «Главная» возвращает, настройка «сразу тема»',
        home.isVisible && home.sectionCount === 7 && new Set(home.formulas).size === 7 && home.searchOf && home.tallies === 7 &&
        topic_.topic_ === 'op.matter' && topic_.isHiddenNow && again_.isVisible && /Взаимодействие излучения/.test(again_.continueIt) &&
        !noHome.isVisible && noHome.topic_ === 'op.matter' && hErrs.length === 0, { home: home, topic_: topic_, again_, noHome, hErrs });

      /* «Очистить всё»: стирает хранилище и кэш офлайн-копии и перезапускает.
         Раньше состояние в памяти тут же записывалось обратно. */
      await hp.evaluate(() => { S.solved['x#1'] = 1; LS.set('solved', S.solved); markAttempt(ALL[1], ALL[1].problems[0], true, [], 'тест');
        openPrefs('data'); document.querySelector('#pref-clear-all').click(); });
      await hp.waitForTimeout(150);
      const redOne = await hp.evaluate(() => document.querySelector('#ask-ok').classList.contains('danger') && document.activeElement.id === 'ask-cancel');
      await Promise.all([hp.waitForNavigation({ timeout: 8000 }).catch(() => null), hp.click('#ask-ok')]);
      await hp.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {}); await hp.waitForTimeout(500);
      const clean = await hp.evaluate(() => {
        const keysOf = []; for (let i = 0; i < localStorage.length; i++) keysOf.push(localStorage.key(i));
        return { solvedCount: Object.keys(S.solved).length, journalOf: Object.keys(journalOf().problems_).length,
          keysOf: keysOf.filter(k => /^physim\.(solved|journal|settings)$/.test(k) && localStorage.getItem(k) !== '{}' && !/"задачи":\{\}/.test(localStorage.getItem(k))),
          home: homeOpen(), isReady: window.PHYSIM_READY === true };
      });
      ok('«Очистить всё»: красная кнопка, фокус на «Отмена», после перезапуска прогресса нет и пособие работает',
        redOne && clean.solvedCount === 0 && clean.journalOf === 0 && clean.home && clean.isReady && hErrs.length === 0, { redOne, clean: clean, hErrs });
      await hp.close();
    }

    /* ============ Заметки, шапка темы, навигация и поиск ============ */
    /* Заметки: шесть ошибок, каждая — настоящими нажатиями */
    {
      await p.evaluate(() => { closeHome(); openTopic('mech.1d'); openSim('kin1d'); A().notes = []; saveNotes(); renderNotes(); });
      await p.waitForTimeout(150);
      await p.keyboard.press('n'); await p.waitForTimeout(80);
      const sc = await (await p.$('#scene')).boundingBox();
      await p.mouse.click(sc.x + sc.width * 0.4, sc.y + sc.height * 0.4); await p.waitForTimeout(150);
      await p.keyboard.type('Опыт'); await p.keyboard.press('Enter'); await p.keyboard.type('строка текста');
      await p.click('.ncard .nc-ti'); await p.waitForTimeout(120);
      const header = await p.evaluate(() => ({ fieldOf: !!document.querySelector('.ncard .nc-ti'), focus_: document.activeElement.className }));
      await p.click('.ncard .act-del'); await p.waitForTimeout(150);
      const deletion = await p.evaluate(() => !document.querySelector('#modal-ask').classList.contains('hidden'));
      await p.click('#ask-cancel'); await p.waitForTimeout(100);
      // клик по сцене вне карточки — правка закрывается, текст сохранён
      await p.mouse.click(sc.x + 20, sc.y + sc.height - 20); await p.waitForTimeout(200);
      const savedIt = await p.evaluate(() => { const n = A().notes[0]; const all = LS.get('notes', {}); return { editOf: !!n.edit, text_: n.text, inStorage: !!(all.kin1d && all.kin1d[0] && all.kin1d[0].text === 'строка текста' && !('edit' in all.kin1d[0])) }; });
      await p.evaluate(() => { document.querySelector('#tool-pan') ; setTool('pan'); });
      await p.click('.ncard .act-tuck'); await p.waitForTimeout(120);
      await p.click('.ncard.tucked .nc-head'); await p.waitForTimeout(150);
      const tab__ = await p.evaluate(() => !A().notes[0].tucked);
      await p.evaluate(() => { const n = A().notes[0]; n.x = 0.97; n.y = 0.95; renderNotes(); });
      /* Chromium из Playwright 1.63 по-настоящему уходит в полноэкранный режим,
         если до этого его включил какой-нибудь тест, — и тогда окно не меняет
         размер. Выходим из него перед сменой размера. */
      await p.evaluate(() => document.fullscreenElement && document.exitFullscreen().catch(() => {})); await p.waitForTimeout(150);
      await p.setViewportSize({ width: 1100, height: 760 }); await p.waitForTimeout(400);
      const inFrame = await p.evaluate(() => { const c = document.querySelector('.ncard').getBoundingClientRect(), l = document.querySelector('#notelayer').getBoundingClientRect();
        return c.right <= l.right + 1 && c.bottom <= l.bottom + 1 && c.left >= l.left - 1; });
      await p.setViewportSize({ width: 1500, height: 950 }); await p.waitForTimeout(300);
      const fromFile = await p.evaluate(() => { const h = cleanNote({ title: 5, x: 'x', links: [1, 'a'] }); return isFinite(h.x) && h.title === '5' && h.links.join() === 'a' && h.edit === false; });
      ok('заметки: к заголовку можно вернуться, «удалить» при правке срабатывает, текст сохраняется без «правится», ярлычок — касанием, карточка в кадре после сужения, файл чистится',
        header.fieldOf && header.focus_ === 'nc-ti' && deletion && !savedIt.editOf && savedIt.text_ === 'строка текста' && savedIt.inStorage &&
        tab__ && inFrame && fromFile, { header, deletion, savedIt: savedIt, tab__, inFrame, fromFile });
      await p.evaluate(() => { A().notes = []; saveNotes(); renderNotes(); });
    }

    /* Шапка темы уезжает вверх при чтении и возвращается от прокрутки вверх */
    {
      await p.evaluate(() => { closeHome(); openTopic('mech.osc'); });
      await p.waitForTimeout(200);
      const pn2 = await (await p.$('#pane')).boundingBox();
      await p.mouse.move(pn2.x + pn2.width / 2, pn2.y + pn2.height / 2);
      for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(60); }
      await p.waitForTimeout(450);
      /* Текст не должен прыгать, когда шапка уезжает: берём формулу на
         экране и сверяем её место до и после того, как шапка спряталась. */
      const down2 = await p.evaluate(async () => {
        const f = [...document.querySelectorAll('#pane .formula')].find(x => { const r = x.getBoundingClientRect(); return r.top > 300 && r.top < 600; });
        const to = f ? f.getBoundingClientRect().top : NaN;
        await new Promise(r => setTimeout(r, 400));
        const c = document.querySelector('.chead').getBoundingClientRect(), k = document.querySelector('#content').getBoundingClientRect();
        return { isHidden: c.bottom <= k.top + 1, offsetBy: f ? Math.abs(f.getBoundingClientRect().top - to) : 'нет формулы',
          indent: parseFloat(document.querySelector('#pane').style.paddingTop) }; });
      await p.mouse.wheel(0, -80); await p.waitForTimeout(450);
      const up2 = await p.evaluate(() => { const c = document.querySelector('.chead').getBoundingClientRect(), k = document.querySelector('#content').getBoundingClientRect(); return { isVisible: c.top >= k.top - 1 && !document.querySelector('.chead').classList.contains('tuck') }; });
      await p.evaluate(() => openTopic('mech.1d')); await p.waitForTimeout(150);
      const newTheme = await p.evaluate(() => !document.querySelector('.chead').classList.contains('tuck'));
      ok('шапка темы уезжает при прокрутке вниз (текст не прыгает), возвращается при прокрутке вверх и при смене темы',
        down2.isHidden && down2.offsetBy === 0 && down2.indent > 100 && up2.isVisible && newTheme, { down: down2, up: up2, newTheme });
    }

    /* Навигация словами, поиск по курсу, режим чтения */
    {
      // 6.0: вкладки «Главная» нет — на главную ведёт знак Phy.Sim
      await p.click('#tbrand'); await p.waitForTimeout(150);
      const onHome = await p.evaluate(() => homeOpen() && getComputedStyle(document.querySelector('#btn-home')).display === 'none');
      await p.click('#tab-topics'); await p.waitForTimeout(150);
      const inCourse = await p.evaluate(() => ({ course: document.querySelector('#tab-topics').classList.contains('cur'), home: homeOpen() }));
      await p.click('#btn-cmdk'); await p.waitForTimeout(150);
      const paletteOf = await p.evaluate(() => { const c = document.getElementById('cmdk'); const r = !!c && !c.classList.contains('hidden'); return r; });
      await p.keyboard.press('Escape'); await p.waitForTimeout(100);
      await p.evaluate(() => { openTopic('mech.dyn'); openSim('newton2'); });
      await p.click('#btn-reading'); await p.waitForTimeout(250);
      const reading_ = await p.evaluate(() => ({ scene_: document.querySelector('#simpane').classList.contains('hidden'), topics_: document.querySelector('#sidebar').classList.contains('hidden') }));
      await p.click('#btn-reading'); await p.waitForTimeout(250);
      const back_ = await p.evaluate(() => ({ scene_: !document.querySelector('#simpane').classList.contains('hidden'), topics_: !document.querySelector('#sidebar').classList.contains('hidden') }));
      ok('навигация Главная/Курс, поиск по курсу открывает палитру, режим чтения прячет и возвращает сцену и темы',
        onHome && inCourse.course && !inCourse.home && paletteOf && reading_.scene_ && reading_.topics_ && back_.scene_ && back_.topics_, { onHome, inCourse, paletteOf, reading_, back_ });
    }

    /* Лифт: в «Динамике», считает вес и держит шапку и графики */
    {
      const liftOf = await p.evaluate(() => {
        openTopic('mech.dyn'); openSim('lift'); const a = A(); restart(a);
        for (let k = 0; k < 1 / DT; k++) { a.def.step(a.state, DT, a.params); if (++a.tick % 6 === 0) record(a); }
        drawAll(); drawGraphs();
        const r = Object.fromEntries(a.def.readouts(a.state, a.params).map(x => [x[0], x[1]]));
        const problemCount = S.topic.problems.filter(x => x.sim === 'lift').length;
        const option = [...document.querySelectorAll('#simsel option')].some(o => o.value === 'lift');
        const phase = [...document.querySelectorAll('#hud-body .ro')].map(x => x.textContent).find(x => /фаза/.test(x)) || '';
        return { P: r['вес P = m(g + a)'], kg: r['показания весов'], phase: phase, problemCount: problemCount, option };
      });
      ok('лифт в «Динамике»: вес m(g + a), весы в килограммах, фаза словом, 5 задач',
        Math.abs(liftOf.P - 70 * (9.8 + 1.5)) < 1e-6 && Math.abs(liftOf.kg - 70 * 11.3 / 9.8) < 1e-6 && /разгон/.test(liftOf.phase) && !/0\.00/.test(liftOf.phase) &&
        liftOf.problemCount === 5 && liftOf.option, liftOf);
    }

    /* ============ Слои сцены, лаборатория, доступность ============ */
    /* Теория относительности и переменный ток: темы на месте, у световых
       часов время в наносекундах — и в шапке, и на шкале времени. */
    {
      const hundred = await p.evaluate(() => {
        const sectionOf2 = SECTIONS.find(x => x.id === 'rel');
        openTopic('rel.sr'); openSim('lightclock'); const a = A(); restart(a);
        for (let k = 0; k < 2 / DT; k++) { a.def.step(a.state, DT, a.params); if (++a.tick % 6 === 0) record(a); }
        drawAll(); updateHud(a); updateTimeline();
        const clockOf = document.querySelector('#clock').textContent, scaleBar = document.querySelector('#tl-time').textContent;
        const topic_2 = S.topic;
        openTopic('em.ac'); openSim('rlc');
        return { sectionOf: sectionOf2 && sectionOf2.title, topics_: sectionOf2 && sectionOf2.topics.length, problemCount: topic_2.problems.length,
          derivationCount: topic_2.derivations.length, clockOf, scaleBar, ac: S.topic && S.topic.id, rlc: S.active,
          home: typeof sectionStyle === 'function' && sectionStyle(sectionOf2).s };
      });
      ok('раздел «Теория относительности»: тема, 15 задач, 6 выводов (разгон силой), часы в нс; переменный ток открывается',
        hundred.sectionOf === 'Теория относительности' && hundred.problemCount === 15 && hundred.derivationCount === 6 &&
        /нс/.test(hundred.clockOf) && /нс/.test(hundred.scaleBar) && hundred.ac === 'em.ac' && hundred.rlc === 'rlc' && hundred.home === '#4d7c0f', hundred);
    }
    /* Слои сцены: стробоскоп ставит метки, призрак остаётся после перезапуска,
       у наклонной плоскости — легенда сил с масштабом. */
    {
      const layers = await p.evaluate(() => {
        S.settings.strobe = true; S.settings.ghost = true;
        openTopic('mech.2d'); openSim('proj2d'); const a = A(); restart(a);
        for (let k = 0; k < 2 / DT; k++) { a.def.step(a.state, DT, a.params); if (++a.tick % 6 === 0) record(a); }
        const markCount = a.strobeLayer.length;
        restart(a);
        const ghostLayer = !!(a.ghostLayer && bodyTrail(a.ghostLayer));
        drawAll();
        openTopic('mech.dyn'); openSim('incline'); const b = A(); restart(b); drawAll();
        const legend = VIEW._fbd && VIEW._fbd.forceCount.map(f => f.label + ':' + f.color);
        S.settings.strobe = false; S.settings.ghost = false; applySettings();
        const itemsOf = ['#mi-strobe', '#mi-ghost', '#mi-follow', '#mi-legend'].every(x => document.querySelector(x));
        return { markCount, ghostLayer, legend, itemsOf };
      });
      ok('слои сцены: стробоскоп раз в 0,25 с, призрак прошлого прогона, легенда сил в общих цветах',
        layers.markCount >= 8 && layers.markCount <= 10 && layers.ghostLayer && layers.itemsOf &&
        Array.isArray(layers.legend) && layers.legend.length >= 2 && layers.legend.some(x => /^N:/.test(x)), layers);
    }
    /* Лаборатория: серия по длине маятника, T² через ноль — наклон 4π²/g */
    {
      const lab = await p.evaluate(() => {
        openTopic('mech.osc'); openSim('pendulum'); openLab();
        const selectIt = (sel, re) => { const o = [...document.querySelectorAll(sel + ' option')].find(x => re.test(x.textContent)); if (o) document.querySelector(sel).value = o.value; };
        selectIt('#lab-x', /Длина нити/); labBounds(); selectIt('#lab-y', /^период T/);
        document.querySelector('#lab-ty').value = 'sq'; document.querySelector('#lab-zero').checked = true;
        document.querySelector('#lab-noise').value = '0';
        lab.pointsOf = []; labSeries();
        const R = labRows(), m = labLSQ(R.X, R.Y, true), g = A().params.g;
        const lineTotal = document.querySelectorAll('#lab-rows tr').length, csv = labCSV();
        closeLab();
        return { slope_: m && m.a, expected: 4 * Math.PI * Math.PI / g, lineTotal, csv: csv.split('\r\n').length };
      });
      ok('лаборатория: серия по параметру, T² от L — наклон 4π²/g, таблица и CSV',
        Math.abs(lab.slope_ - lab.expected) / lab.expected < 0.02 && lab.lineTotal === 8 && lab.csv >= 9, lab);
    }
    /* Доступность: описание сцены, живая область у сообщений, имена у кнопок */
    {
      const reach = await p.evaluate(() => {
        const a = A(); descriptionT = 0; sceneDescription(a);
        const without = [...document.querySelectorAll('.topbar button')].filter(b => b.offsetParent && !b.textContent.trim() && !b.getAttribute('aria-label'));
        return { descriptionOf: document.querySelector('#scene-desc').textContent.slice(0, 80),
          toastEl: document.querySelector('#toast').getAttribute('aria-live'), noName: without.map(b => b.id) };
      });
      ok('доступность: сцена описана словами, сообщения объявляются, у кнопок-значков есть имена',
        /^Симуляция «/.test(reach.descriptionOf) && reach.toastEl === 'polite' && reach.noName.length === 0, reach);
    }

    /* ============ Объёмные сцены: орбитали ============ */
    /* Орбитали: облако строится, сцена поворачивается протягиванием, панель
       показаний у схемы свёрнута; новые темы открываются со своими сценами. */
    {
      const o2 = await p.evaluate(async () => {
        openTopic('q.hydrogen'); openSim('orbital'); loadPreset({ n:4, l:3, m:-2, kind:'real', slice:false });
        await new Promise(z => setTimeout(z, 120));
        const a = A(), cloudOf = a.def.cloud(a.params), folded = document.querySelector('#hud').classList.contains('fold');
        const r = document.querySelector('#scene').getBoundingClientRect();
        const to = Object.assign({}, a.view.rot || {});
        const ev = (type_, x, y) => document.querySelector('#scene').dispatchEvent(new PointerEvent(type_, { clientX:x, clientY:y, button:0, bubbles:true, pointerId:1, pointerType:'mouse' }));
        ev('pointerdown', r.left + 150, r.top + 200);
        window.dispatchEvent(new PointerEvent('pointermove', { clientX:r.left + 250, clientY:r.top + 240, pointerId:1, bubbles:true }));
        window.dispatchEvent(new PointerEvent('pointerup', { clientX:r.left + 250, clientY:r.top + 240, pointerId:1, bubbles:true }));
        const after = a.view.rot;
        const topics_ = ['q.slits'].map(id => { openTopic(id); return S.topic && S.topic.id === id && S.topic.problems.length === 5; });
        openSim('slits1'); const b = A(); restart(b);
        for (let k = 0; k < 3 / DT; k++) b.def.step(b.state, DT, b.params);
        const hits2 = b.state.hits.length;
        openSim('lift');
        const asBefore = document.querySelector('#hud').classList.contains('fold') === LS.get('fold.hud', false);
        return { pointCount: cloudOf.N, folded, turned: !!after && Math.abs((after.yaw || 0) - (to.yaw === undefined ? -0.6 : to.yaw)) > 0.5,
                 topics_: topics_, hits: hits2, asBefore };
      });
      ok('орбиталь 4f вращается протягиванием, панель у схемы свёрнута (у лифта — как была), новые темы с задачами, электроны копятся',
        o2.pointCount >= 1000 && o2.folded && o2.turned && o2.topics_.every(Boolean) && o2.hits > 100 && o2.asBefore, o2);
    }

    /* ============ Объёмные сцены: бросок и маятник ============ */
    /* Бросок с третьей осью: сцена становится объёмной и крутится, сетка
       прячется; конический маятник снова плоский; вращение твёрдого тела
       и лотки частицы в ящике поворачиваются; спектр рентгена набирается;
       лазер выходит на порог; тема «Лазер» с пятью… шестью задачами. */
    {
      const t2 = await p.evaluate(async () => {
        const rotates = (id, vals) => { openSim(id); loadPreset(vals); const a = A();
          const r = document.querySelector('#scene').getBoundingClientRect();
          const to = Object.assign({}, a.view.rot || a.def.rot0 || {});
          const ev = (type_, x, y) => document.querySelector('#scene').dispatchEvent(new PointerEvent(type_, { clientX:x, clientY:y, button:0, bubbles:true, pointerId:1, pointerType:'mouse' }));
          ev('pointerdown', r.left + 150, r.top + 200);
          window.dispatchEvent(new PointerEvent('pointermove', { clientX:r.left + 260, clientY:r.top + 240, pointerId:1, bubbles:true }));
          window.dispatchEvent(new PointerEvent('pointerup', { clientX:r.left + 260, clientY:r.top + 240, pointerId:1, bubbles:true }));
          const after = a.view.rot || {};
          return Math.abs((after.yaw || 0) - (to.yaw || 0)) > 0.5; };
        const throw_ = rotates('proj2d', { d3:true, az1:30 });
        const flatOne = (() => { openSim('proj2d'); loadPreset({ d3:false }); return !(typeof A().def.rotate3d === 'function' && A().def.rotate3d(A().params)); })();
        const pendulumOf2 = !SIMS.conical || !SIMS.conical.rotate3d;
        /* 10.2: лоток с водой в «частице в ящике» заменён измерением координаты и спектром — сцена плоская */
        const crate = !SIMS.box.rotate3d && typeof SIMS.box.onPress === 'function';
        openSim('xray'); const x = A(); restart(x); for (let k = 0; k < 4 / DT; k++) x.def.step(x.state, DT, x.params);
        return { throw_: throw_, flatOne, pendulumOf: pendulumOf2, crate, photonCount: x.state.N };
      });
      ok('бросок вращается в объёме, маятник плоский, рентген копит спектр',
        t2.throw_ && t2.flatOne && t2.pendulumOf && t2.crate && t2.photonCount > 100, t2);
    }

    /* ============ Объёмные сцены: проекция ============ */
    /* Объёмная проекция — правая тройка: x вправо, z вверх, y уходит в
       глубину от зрителя. До 3.3.0 изображение было зеркальным. Поворот по вертикали по умолчанию
       инвертирован и выключается настройкой. Минковский и ЭМ-волна открываются
       объёмными; сцены из «Что попробовать» попадают в меню темы. */
    {
      const t2 = await p.evaluate(async () => {
        const pr = VIEW.p3({yaw:0, pitch:0.4});
        const O = pr(0,0,0), X = pr(1,0,0), Y = pr(0,1,0), Z = pr(0,0,1);
        /* на экране (Y вверх): глубина растёт к зрителю; у правой тройки ось y уходит от зрителя */
        const rightOne = Y[2] < O[2] && X[0] > O[0] && Z[1] > O[1];
        const pull = (dy) => { openSim('orbital'); const a = A(); a.view.rot = {yaw:0, pitch:0.3};
          const r = document.querySelector('#scene').getBoundingClientRect();
          document.querySelector('#scene').dispatchEvent(new PointerEvent('pointerdown', { clientX:r.left+150, clientY:r.top+200, button:0, bubbles:true, pointerId:1, pointerType:'mouse' }));
          window.dispatchEvent(new PointerEvent('pointermove', { clientX:r.left+150, clientY:r.top+200+dy, pointerId:1, bubbles:true }));
          window.dispatchEvent(new PointerEvent('pointerup', { clientX:r.left+150, clientY:r.top+200+dy, pointerId:1, bubbles:true }));
          return a.view.rot.pitch; };
        const wasBefore2 = S.settings.rot3dInvX;
        S.settings.rot3dInvX = true; const invOf = pull(-40);
        S.settings.rot3dInvX = false; const straight = pull(-40);
        S.settings.rot3dInvX = wasBefore2;
        openSim('minkowski'); const mk = typeof A().def.rotate3d === 'function' && A().def.rotate3d(A().params);
        openSim('emwave'); const emOf = A().def.rotate3d(A().params);
        openTopic('mech.rot'); const inMenu = [...document.querySelectorAll('#simsel option')].some(o => o.value === 'rolling');
        return { rightOne, invOf, straight, mk: mk, emOf, inMenu };
      });
      ok('проекция — правая тройка, поворот по вертикали инвертируется настройкой, Минковский и ЭМ-волна объёмные, сцены из «попробовать» в меню темы',
        t2.rightOne && t2.invOf > 0.3 && t2.straight < 0.3 && t2.mk && t2.emOf && t2.inMenu, t2);
    }

    /* ============ Стрелки векторов и подписи ============ */
    /* Стрелка вектора (U+20D7) рисуется сама, а не остаётся «квадратиком»;
       слово в колонке единиц показывается значением; целые — без «.00»;
       числа на сцене — «1,7·10⁴», а не «1.7e+4»; вписывание обходит все
       плавающие панели; сцены из панелей держат подписи внутри рамок. */
    {
      const t2 = await p.evaluate(async () => {
        const html = vectorsHTML('F⃗ = m·a⃗'), vec = (html.match(/class="vec"/g)||[]).length === 2 && !/⃗/.test(html);
        const word = reading(0, 'частица НЕ должна пройти'), flag = reading(1, 'да: hf > W₀'),
              zero = reading(0, 'Дж — затухание выключено'), count_ = reading(2, 'из 2'), whole_ = reading(6, ''),
              shareOf = reading(0.5, '(всегда 0,5)');
        const readings = word.txt && word.v === 'частица НЕ должна пройти' && flag.txt && !zero.txt && zero.u.startsWith('Дж')
          && !count_.txt && count_.v === '2' && whole_.v === '6' && !shareOf.txt;
        const numbers = numberOnScene(17000) === '1.7·10⁴' && numberOnScene(3.2e-6) === '3.2·10⁻⁶' && numberOnScene(8.43) === '8.43';
        // тепловая машина: после появления PV-диаграммы цилиндр вписан мимо неё
        openSim('thermo'); await new Promise(r => setTimeout(r, 700));
        const a = A(), pv = document.getElementById('pvbox').getBoundingClientRect(), w = document.querySelector('#cwrap').getBoundingClientRect();
        const [cx] = toScreen(1.4, 0), [, cyTop] = toScreen(0, 3);     // правый край и верх цилиндра
        const miss = !(cx + w.left > pv.left - 4 && cyTop + w.top < pv.bottom);
        // панельные сцены: свёрнутая панель показаний, текст ужимается в узком окне
        const panelOnes = ['quarks','decay','forces','nucleus','bands','micro'].every(id => SIMS[id].hudAware && SIMS[id].schema);
        openSim('forces'); drawAll(); const fontPx = VIEW.textK > 0 && VIEW.textK <= 1;
        return { vec: vec, readings, numbers, miss, panelOnes, fontPx, pv: [pv.left, pv.bottom], cx, cyTop };
      });
      ok('стрелки векторов, слово вместо единицы, целые без .00, числа ·10ⁿ, вписывание мимо PV-диаграммы, панельные сцены',
        t2.vec && t2.readings && t2.numbers && t2.miss && t2.panelOnes && t2.fontPx, t2);
    }

    /* ============ Оптика: дисперсия и Френель; плоский стиль ============ */
    /* Конечные повороты — до ста ходов; оптика: дисперсия, Френель, закон
       секанса, F′ — задний фокус, телескоп на далёкий предмет; пояснение
       под рисунком не налезает на сцену. */
    {
      const t2 = await p.evaluate(async () => {
        const Rf = SIMS.refraction, violet = Rf.theta2({ mat1:'air', mat2:'glass', ang:50, lam:400 }), red = Rf.theta2({ mat1:'air', mat2:'glass', ang:50, lam:700 });
        const dispersion = violet < red && Math.abs(Rf.n2({ mat2:'glass', lam:550 }) - 1.5) < 1e-12;
        const fresnel_ = Math.abs(Rf.R({ mat1:'air', mat2:'glass', ang:0, lam:550 }) - 0.04) < 1e-9;
        const focus_ = SIMS.lens.focusName({ side:'right' }) === 'F′';
        const B = SIMS.bench, kepler2 = B.chain(Object.assign({ demo:'kepler', n:2 }, B.DEMOS.kepler));
        const telescope = Math.abs(kepler2.angOf + 9) < 1e-9 && !isFinite(kepler2.x);
        openSim('lens'); restart(A()); fitView(); drawAll();
        const badge = VIEW._txt.some(r => r.w === CW && r.y > CH * 0.5);
        return { dispersion, fresnel_, focus_: focus_, telescope, badge };
      });
      ok('дисперсия, Френель, закон секанса, F′, телескоп Кеплера ×9, пояснение под рисунком',
        Object.values(t2).every(Boolean), t2);
    }

    /* Декоративных градиентов больше нет: шапка темы, главная, кнопки */
    {
      const deg = await p.evaluate(() => {
        openHome();
        const bg = (el, pseudo) => el ? getComputedStyle(el, pseudo || null).backgroundImage : 'нет элемента';
        const r = { header_: bg(document.querySelector('.chead'), '::before'), hero: bg(document.querySelector('.hm-hero'), '::before'),
          sectionOf: bg(document.querySelector('.nb-tally')), buttonOf: bg(document.querySelector('.btn.primary')) };
        closeHome(); return r;
      });
      ok('декоративных градиентов нет', Object.values(deg).every(x => !/gradient/.test(x)), deg);
    }

    /* Доска (12.5): круг — шар, линия от тела — вектор, прямая с массой — стержень;
       шар с g падает на g·t²/2, лестница между полом и стеной сползает и ложится на пол */
    {
      const bd = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        LS.set('boardHelpSeen', true); openBoard(); await sleep(200);
        const P = (x, y) => bdS(x, y), seg = (x1, y1, x2, y2) => { const q = []; for (let i = 0; i <= 12; i++) q.push(P(x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12)); bdStroke(q); };
        BOARD.objs = []; BOARD.snap = null; BOARD.t = 0;
        const c = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 2 * Math.PI; c.push(P(4 + 0.4 * Math.cos(a), 5 + 0.4 * Math.sin(a))); }
        bdStroke(c); document.querySelector('#bd-pop [data-c="m = 2 кг"]').click();
        seg(4, 5, 4, 4); document.querySelector('#bd-pop [data-c="g = 9,8 м/с²"]').click();
        const kinds = BOARD.objs.map(o => o.type).join(), ball = BOARD.objs[0];
        bdGo(); for (let i = 0; i < 240; i++) bdStep(1 / 240); bdStop();
        const fell = 5 - ball.y;
        bdReset(); BOARD.objs = []; BOARD.mu = 0;
        seg(1, 1, 14, 1); bdHidePop(); seg(2, 1, 2, 7); bdHidePop(); seg(4.43, 1.03, 2.03, 4.77);
        const inp = document.querySelector('#bd-pop .bd-in'); inp.value = 'm = 10 кг'; document.querySelector('#bd-pop .bd-x').click();
        const rod = BOARD.objs.find(o => o.type === 'rod'); seg(rod.x, rod.y, rod.x, rod.y - 0.8); document.querySelector('#bd-pop [data-c="g = 9,8 м/с²"]').click();
        bdGo(); for (let i = 0; i < 480; i++) bdStep(1 / 240); bdStop();
        const e = bdRodEnds(rod), parsed = [bdParse('F = 20 Н'), bdParse('v=3 м/с'), bdParse('g = 9,8 м/с²'), bdParse('m 500 г')].map(x => x && x.kind + ':' + x.val);
        bdReset(); BOARD.objs = []; closeBoard();
        return { kinds, fell, ladder: e.map(x => +x.toFixed(2)), parsed };
      });
      ok('доска: шар с g падает на 4,9 м за секунду, лестница сползает и ложится на пол, подписи разбираются',
        bd.kinds === 'ball,vec' && Math.abs(bd.fell - 4.9) < 0.05 && Math.min(bd.ladder[1], bd.ladder[3]) > 0.98 && Math.max(bd.ladder[1], bd.ladder[3]) < 1.2
        && bd.parsed.join() === 'force:20,vel:3,acc:9.8,mass:0.5', bd);
    }

    /* Доска 12.6: шаблоны сходятся с учебником, распознаются брусок/клин/пружина, почерк читает «m2» */
    {
      const bt = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)); openBoard(); await sleep(150);
        const r = {}, run = sec => { bdGo(); for (let i = 0; i < sec * 480; i++) bdStep(1 / 480); bdStop(); };
        bdTemplate('atwood', { m1: 2, m2: 3 }); { const b = BOARD.objs.filter(o => o.type === 'box')[1], y0 = b.y; run(1); r.atwood = y0 - b.y; }
        bdReset(); bdTemplate('incline', { th: 30, mus: 0.2, m: 1 }); { const b = BOARD.objs.find(o => o.type === 'box'), x0 = b.x, y0 = b.y; run(1); r.incline = Math.hypot(b.x - x0, b.y - y0); }
        bdReset(); bdTemplate('spring', { m: 1, k: 40, A: 0.5 }); { const b = BOARD.objs.find(o => o.type === 'box'), ts = []; let pv = 0; bdGo(); for (let i = 0; i < 3 * 480; i++) { bdStep(1 / 480); if (pv > 0 && b.vy <= 0) ts.push(BOARD.t); pv = b.vy; } bdStop(); r.spring = ts[1] - ts[0]; }
        bdReset(); BOARD.objs = [];
        const P = (x, y) => bdS(x, y), poly = (pts, n) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; for (let k = 0; k < n; k++) o.push(P(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)); } o.push(P(pts[0][0], pts[0][1])); return o; };
        r.shapes = [bdRecognize(poly([[2, 3], [4, 3], [4, 3.6], [2, 3.6]], 10)).kind, bdRecognize(poly([[6, 1], [10, 1], [10, 3.5]], 12)).kind];
        const z = [P(6, 3)]; for (let i = 1; i < 16; i++) z.push(P(6 + (i % 2 ? 0.2 : -0.2), 3 + i * 0.25)); z.push(P(6, 7)); r.shapes.push(bdRecognize(z).kind);
        // ластик стирает фигуру под собой; «Удалить» в окне — только со второго нажатия; нажатия сразу после открытия окна глушатся
        bdTemplate('atwood'); const n0 = BOARD.objs.length, box = BOARD.objs.find(o => o.type === 'box'), sp = bdS(box.x, box.y);
        bdEraseAt(sp[0], sp[1]); r.erased = n0 - BOARD.objs.length;
        const ball = { id: bdNewId(), type: 'ball', x: 5, y: 5, r: 0.4, m: 1, th: 0, vx: 0, vy: 0, w: 0 }; BOARD.objs.push(ball); bdEdit(ball);
        const del = document.querySelector('#bd-pop .bd-del'); r.fastClick = true;
        del.click(); r.firstClick = BOARD.objs.includes(ball) && del.classList.contains('sure'); del.click(); r.secondClick = !BOARD.objs.includes(ball);
        closeBoard(); return r;
      });
      ok('доска: Атвуд, наклонная и пружина сходятся с формулами; брусок, клин и зигзаг узнаются',
        Math.abs(bt.atwood - 0.98) < 0.03 && Math.abs(bt.incline - 1.601) < 0.05 && Math.abs(bt.spring - 0.993) < 0.02 && bt.shapes.join() === 'rect,tri,zigzag' && bt.erased >= 1 && bt.fastClick && bt.firstClick && bt.secondClick, bt);
    }

    /* Доска (13.0): детали и цепи. RC-цепь за τ = (R + r)·C заряжает конденсатор до 63 % ЭДС;
       Атвуд со столом из деталей: a = g(1 − μ)/2, нить проводится касаниями груз → блок → груз */
    {
      const bc = await p.evaluate(() => {
        openBoard(); const r = {};
        bcTemplate('rc'); BOARD.objs.find(o => o.kind === 'sw').on = true; bdGo(); bdStop();
        const C = BOARD.objs.find(o => o.kind === 'C'), tau = (100 + 0.5) * 1e-3; let t = 0;
        while (t < tau) { bdStep(1 / 480); t += 1 / 480; } r.rc = C.u / 6;
        bdReset(); BOARD.objs = []; BOARD.mu = 0.3; bcPart('table'); bcPart('box'); bcPart('box');
        const bx = BOARD.objs.filter(o => o.type === 'box'), pl = BOARD.objs.find(o => o.type === 'pulley'); bdSetTool('rope');
        for (const o of [bx[0], pl, bx[1]]) { const q = bdS(o.x, o.y); bcRopeTap(q[0], q[1]); }
        r.rope = BOARD.objs.filter(o => o.type === 'link' && o.kind === 'rope' && o.b).length;
        const y0 = bx[1].y; bdGo(); bdStop(); t = 0; while (t < 0.5) { bdStep(1 / 480); t += 1 / 480; }
        r.drop = y0 - bx[1].y; r.expect = 9.8 * (1 - 0.3) / 2 * 0.25 / 2;
        bdReset(); BOARD.objs = []; bdSetTool('pen'); closeBoard(); return r;
      });
      ok('доска: RC-цепь заряжается до 63 % за τ, Атвуд со столом из деталей сходится с a = g(1 − μ)/2',
        Math.abs(bc.rc - 0.632) < 0.01 && bc.rope === 1 && Math.abs(bc.drop - bc.expect) / bc.expect < 0.03, bc);
    }

    /* ============ Панель, знак Φ, шрифты ============ */
    /* Чернильная панель и знак; свои шрифты загружены; на главной живое поле
       и миниатюры, задача дня ведёт к своей задаче; в шапке темы нет чипов;
       чтения вслух и режима прогноза больше нет; термины по умолчанию не
       подчёркнуты, по настройке — подчёркнуты и открывают карточку; урок
       собирается из темы и листается клавишами. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {};
        const bar2 = getComputedStyle(document.querySelector('.topbar')).backgroundColor;
        // 9.0: полоса — цвета --bar (бумага днём, графит вечером)
        const barColor = getComputedStyle(document.querySelector('.topbar')).getPropertyValue('--bar').trim().replace('#', '');
        // 13.0: полоса — цвета листа, знак — улитка (маска), а не старый Φ
        const brandMask = getComputedStyle(document.querySelector('#tbrand'), '::before');
        r.panelOf = !/rgba\(0, 0, 0, 0\)/.test(bar2) && !!barColor && /url/.test(brandMask.maskImage || brandMask.webkitMaskImage || '');
        await document.fonts.ready;
        await Promise.all(['600 20px "IBM Plex Sans"', '16px "IBM Plex Sans"', '12px "IBM Plex Mono"', '16px Literata', 'italic 16px Literata'].map(f => document.fonts.load(f, 'Ая')));
        r.fontsOf = document.fonts.check('600 20px "IBM Plex Sans"', 'Ая') && document.fonts.check('12px "IBM Plex Mono"', 'Ая') && document.fonts.check('16px Literata', 'Ая')
          && [...document.fonts].some(f => /Literata/.test(f.family) && f.status === 'loaded');
        openHome(); await sleep(400);
        r.fieldOf = document.querySelectorAll('#home .nb-sec').length === 7 && document.querySelectorAll('#home .nb-topic').length >= 30
          && document.querySelectorAll('#home .nb-f').length === 7 && !document.querySelector('#home canvas[data-mini]');
        r.signOf = !!document.querySelector('#tbrand svg ellipse') && /svg/.test(document.querySelector('link[rel=icon]').href);
        r.noExtras = !document.querySelector('#home .hm-q, #home .hm-tools, #home .hm4-heat, #home .hm-foot');
        const btnOf = document.querySelector('#hm-task-go'), pod = { term: btnOf.dataset.t, i: btnOf.dataset.i };
        btnOf.click(); await sleep(700);
        const target = document.querySelector(`#pane .problem[data-i="${pod.i}"]`);
        r.problem = S.topic.id === pod.term && S.tab === 'problems' && !!target && target.classList.contains('flash');
        r.goneOne = typeof readAloud === 'undefined' && typeof attachForecast === 'undefined' && !PREFS.some(x => x.key === 'predict') &&
          !document.querySelector('.t-acts, .m-acts, .statusbar .brand, .simhead-lbl') && !document.querySelector('#pane .pr-lead');
        openTopic('mech.dyn'); await sleep(200);
        r.quietly = !document.querySelector('#pane .gl');
        S.settings.glossary = true; renderPane(); await sleep(50);
        const gl = document.querySelectorAll('#pane .gl'), names2 = Array.from(gl).map(g => GLOSSARY[+g.dataset.g].term);
        r.terms = gl.length >= 5 && new Set(names2).size === names2.length && !document.querySelector('#pane .katex .gl, #pane h2 .gl, #pane button .gl');
        gl[0].click(); await sleep(100);
        const pop = document.querySelector('#glpop');
        r.card = !!pop && !pop.classList.contains('hidden') && pop.textContent.includes(GLOSSARY[+gl[0].dataset.g].term);
        closeTerm(); S.settings.glossary = false; renderPane();
        document.querySelector('#cmdk-inp').value = 'импульс';
        r.paletteOf = cmdkSource().some(x => x.k === 'Термин' && x.t === 'Импульс');
        startLesson(); await sleep(150);
        const n = LESSON.slides.length;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        r.lessonOf = n > 8 && LESSON.i === 2 && getComputedStyle(document.querySelector('#pane')).display === 'none' &&
          document.querySelector('#lesson .ls-n').textContent.trim() === `3 / ${n}` && document.querySelector('#simpane').getBoundingClientRect().width > 200;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        r.output = !LESSON.on && getComputedStyle(document.querySelector('#pane')).display !== 'none';
        return r;
      });
      ok('панель и знак Φ, шрифты, живое поле и разделы без анимаций, задача дня, лишнее убрано, термины по настройке, урок клавишами',
        Object.values(t2).every(Boolean), t2);
    }

    /* ============ Главная: шапка ============ */
    /* Светлая тема — светлая шапка главной; значки разделов одноцветные,
       без тёмных плиток; в полном экране сцена берёт всю ширину, даже если
       ширину задали разделителем; ссылка на опыт собирает изменённые
       параметры и по ней симуляция открывается с ними же. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {};
        S.settings.theme = 'light'; applySettings(); openHome(); await sleep(300);
        const bg = getComputedStyle(document.querySelector('#home')).backgroundColor.match(/\d+/g).map(Number);
        r.lightTheme = bg[0] > 200 && bg[1] > 200 && bg[2] > 200;
        // 13.0: картинок у разделов нет — их главная формула; в оглавлении — метка раздела
        r.icons = document.querySelectorAll('#home .nb-f').length === 7 && !document.querySelector('#home svg linearGradient')
          && document.querySelectorAll('#tree .sec-ic.sec-mark circle, .sec>.hd .sec-mark circle').length >= 7;
        closeHome(); openTopic('mech.energy'); await sleep(150);
        const sp = document.querySelector('#simpane'); sp.style.width = '500px'; sp.style.flex = '0 0 500px';
        document.querySelector('#btn-simfull').click(); await sleep(200);
        const w = sp.getBoundingClientRect(), body_ = document.querySelector('.body').getBoundingClientRect();
        r.fullScreenOn = w.right >= body_.right - 2 && w.width > 800;
        document.querySelector('#btn-simfull').click(); await sleep(150);
        openTopic('mech.2d'); openSim('proj2d'); commit('a01', 60); commit('v01', 30);
        const url = experimentLink();
        r.link_ = /#sim=proj2d&topic=mech\.2d/.test(url) && /a01=60/.test(url) && /v01=30/.test(url) && !/x01=/.test(url);
        commit('a01', 45); commit('v01', 25);
        location.hash = url.split('#')[1]; await sleep(300);
        r.hasOpened = S.active === 'proj2d' && A().params.a01 === 60 && A().params.v01 === 30;
        commit('a01', 45); commit('v01', 25);
        return r;
      });
      ok('светлая шапка главной, одноцветные значки разделов, полный экран без пустой полосы, ссылка на опыт',
        Object.values(t2).every(Boolean), t2);
    }

    /* ============ Главная: рисунок ============
       Шапка главной — мыльная плёнка: цвета посчитаны по спектру, и верх
       плёнки, стёкший до десятков нанометров, тёмный, а ниже — яркие порядки.
       Новые темы «Импульс» и «Гидромеханика» стоят в механике по порядку
       книги, их сцены открываются, у механики — вузовский уровень. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {};
        // 7.0: плёнку сменила рябь; 9.1: рябь сменил веер двойных маятников —
        // на рисунке должны быть линии, заметно отличные от фона
        r.spectrum = typeof homeFan === 'function';
        S.settings.theme = 'dark'; applySettings(); openHome(); await sleep(1500);
        // 12.5: вместо картинки — карта курса; линии раздела видны на тёмной теме
        // 13.0: засечки прогресса видны на тёмной теме
        const tick = document.querySelector('#home .nb-tally path.f');
        r.film = document.querySelectorAll('#home .nb-topic').length >= 30 && !!tick && getComputedStyle(tick).stroke !== 'none';
        closeHome();
        // гидромеханика — тема механики сразу после импульса; отдельного раздела нет
        const mech = SECTIONS.find(s => s.id === 'mech').topics.map(t => t.id);
        r.order = mech.indexOf('mech.momentum') === mech.indexOf('mech.energy') + 1 && mech.indexOf('mech.fluids') === mech.indexOf('mech.momentum') + 1 && !SECTIONS.some(s => s.id === 'hydro');
        r.scenes = ['impact', 'torricelli', 'bernoulli'].every(id => { openSim(id); return S.active === id && A().state; });
        S.settings.level = 'uni'; openTopic('mech.fluids'); await sleep(150);
        r.uniOf = !!document.querySelector('#pane .uni') && !document.querySelector('#t-lvl').classList.contains('hidden')
          && ['mech.1d', 'mech.2d', 'mech.dyn', 'mech.grav', 'mech.momentum', 'mech.work', 'mech.energy', 'mech.fluids', 'mech.rot', 'mech.osc'].every(id => hasUni({ id }));
        S.settings.level = 'school'; S.settings.theme = 'light'; applySettings(); renderPane();
        return r;
      });
      ok('рисунок на главной (веер маятников), темы «Импульс» и «Гидромеханика», вузовский уровень механики',
        Object.values(t2).every(Boolean), t2);
    }

    /* ============ Диаграмма энергии и полный экран ============
       Диаграмму энергии прячут крестиком и флажком «Диаграмма энергии»
       (раньше флажок ни на что не влиял). Смена любой настройки больше не
       выводит из полноэкранного режима. Новые темы по термодинамике и
       электричеству на своих местах, их сцены открываются. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {};
        closeHome(); openTopic('mech.work'); openSim('energy'); S.playing = true; await sleep(250);
        const box = document.getElementById('energybox');
        r.isShown = !box.classList.contains('hidden');
        document.getElementById('energy-close').click(); await sleep(150);
        r.hiddenByCross = box.classList.contains('hidden') && A().params.bars === false;
        A().params.bars = true; await sleep(150);
        r.cameBack = !box.classList.contains('hidden');
        A().params.bars = false; await sleep(150);
        r.hiddenByFlag = box.classList.contains('hidden');
        A().params.bars = true;
        // полный экран: подменяем состояние документа и следим, не зовут ли выход
        let exited = 0; const oldOne = document.exitFullscreen;
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.documentElement });
        document.exitFullscreen = () => { exited++; return Promise.resolve(); };
        prefSet('level', 'uni'); prefSet('level', 'school'); applySettings();
        r.fullScreenOn = exited === 0;
        delete document.fullscreenElement; document.exitFullscreen = oldOne;
        const id_ = ALL.map(t => t.id);
        r.topics_ = id_.indexOf('th.phase') === id_.indexOf('th.thermo') + 1 && id_.indexOf('th.second') === id_.indexOf('th.phase') + 1;
        r.scenes = ['vdw', 'beam'].every(id => { openSim(id); return S.active === id && A().state; });
        r.uniOf = ['th.kinetic', 'th.thermo', 'th.second', 'th.phase', 'el.force', 'el.statics', 'el.current'].every(id => hasUni({ id }));
        return r;
      });
      ok('диаграмма энергии прячется, полный экран не сбрасывается, темы и сцены термодинамики и электричества',
        Object.values(t2).every(Boolean), t2);
    }

    /* ============ Темы и сцены: одна тема на сцену ============
       Каждая сцена живёт ровно в одной теме: повторы (магнетизм, давление
       света, ракета, Архимед, Бернулли и др.) разнесены. Новые темы
       «Твёрдые тела», «Цепи и измерения», «Трёхфазный ток» стоят после своих
       соседей, их сцены и сцены колебаний и машин открываются. */
    {
      const t2 = await p.evaluate(() => {
        const r = {};
        const where = {};
        for (const t of ALL) {
          if (t.kind === 'recap') continue;
          const s = new Set();
          (t.explore || []).forEach(e => e.sim && s.add(e.sim));
          (t.derivations || []).forEach(e => e.sim && s.add(e.sim));
          (t.formulas || []).forEach(e => e.sim && s.add(e.sim));
          (t.problems || []).forEach(e => e.sim && s.add(e.sim));
          for (const id of s) (where[id] = where[id] || []).push(t.id);
        }
        const repeats = Object.entries(where).filter(([, v]) => v.length > 1);
        r.noRepeats = repeats.length === 0 || repeats.map(([k, v]) => k + ':' + v.join('+')).join(' ');
        const id_ = ALL.map(t => t.id);
        r.topics_ = id_.indexOf('mech.momentum') > id_.indexOf('mech.energy');
        r.scenes = ['otto', 'rlc', 'generator'].every(id => { openSim(id); return S.active === id && A().state; });
        r.uniOf = ['em.fields', 'em.induction', 'em.ac'].every(id => hasUni({ id }));
        return r;
      });
      ok('у каждой сцены одна тема, новые темы и сцены по книгам на месте', Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Раскладка «стенд» ============
       Слева конспект, справа стенд: шапка с выбором сцены и инструментами в
       строку, сцена, пульт, дека с параметрами (с ползунками), показаниями и
       графиками. Содержание выдвигается кнопкой «Содержание ▾»; до 1600 px
       ложится поверх и закрывается после выбора темы. Тема без сцены —
       конспект во всё окно. Главная — титульный лист. «Колонки» возвращают
       узлы на место. Двенадцать сцен 7.0 по-прежнему живые. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {}, $ = s => document.querySelector(s), shown = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';
        LS.set('b9Toc', false); LS.set('b9NotesW', null);
        prefSet('deskLayout', 'bench'); closeHome(); openTopic('mech.work'); await sleep(300);
        const app = $('#app'), sp = $('#simpane').getBoundingClientRect(), c = $('#content').getBoundingClientRect();
        r.layout = document.documentElement.dataset.lay === 'bench';
        r.nearby = shown($('#content')) && shown($('#simpane')) && c.right <= sp.left + 6 && sp.width > 500 && c.width >= 340;
        r.header_ = !!$('.topbar > #btn-settings') && shown($('#b9-toc')) && $('#b9-toc .b9-t').textContent.includes('Работа и энергия');
        r.toolsList = !!$('#simpane > .simhead #rail') && shown($('#rail [data-tool="pencil"]'));
        r.console_ = !!$('#b9-deck #btn-play') && !!$('#b9-deck #tl-range') && $('#b9-deck').getBoundingClientRect().top >= $('#cwrap').getBoundingClientRect().bottom - 1;
        r.deck = shown($('#simbottom')) && !!$('#simbottom > #hud') && shown($('#hud')) && shown($('#simbottom .pbox')) && $('#hud .ro') !== null && !$('#hud .ro-btn');
        r.sliders = document.querySelectorAll('#params .p-rng').length > 0;
        // ползунок двигает параметр, поле — ползунок
        const pz = $('#params .param.has-rng .p-rng'), clOf = pz.closest('.param').dataset.key, newOne = +pz.min + (+pz.max - +pz.min) / 2;
        pz.value = newOne; pz.dispatchEvent(new Event('input')); pz.dispatchEvent(new Event('change')); await sleep(60);
        r.sliderWorks = Math.abs(A().params[clOf] - +pz.value) < 1e-9;
        // содержание: открыть кнопкой, выбор темы его закрывает (окно уже 1600)
        $('#b9-toc').click(); await sleep(120); r.contents = shown($('#sidebar')) && app.classList.contains('b9-over');
        openTopic('mech.osc'); await sleep(200); r.contentsClosed = !shown($('#sidebar')) && $('#b9-toc .b9-t').textContent.includes('Колебательное');
        // разделитель меняет ширину конспекта
        const w0 = $('#content').getBoundingClientRect().width; $('#content').style.setProperty('--b9-nw', (w0 + 80) + 'px'); await sleep(80);
        r.widthOf = Math.abs($('#content').getBoundingClientRect().width - w0 - 80) < 2; width9();
        // тема без сцены — конспект во всё окно
        openTopic('intro'); await sleep(250);
        r.noScene = app.classList.contains('b9-read') && shown($('#content')) && !shown($('#simpane')) && $('#content').getBoundingClientRect().width > innerWidth * 0.9;
        openTopic('mech.work'); await sleep(250);
        r.cameBack = !app.classList.contains('b9-read') && shown($('#simpane')) && !!S.active;
        const id_ = ALL.map(t => t.id);
        r.bookTopics = id_.indexOf('mech.sound') === id_.indexOf('mech.osc') + 1 && id_.indexOf('q.thermal') === id_.indexOf('q.wave') - 1;
        const frame = () => { const c = $('#scene'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < x.length; i += 97) h = (h * 31 + x[i]) | 0; return h; };
        const live = [];
        for (const id of ['sound', 'pipe', 'polar', 'mirror', 'blackbody', 'relforce', 'rutherford']) {
          openSim(id); S.playing = true; await sleep(350); const a = frame(); await sleep(450); const b = frame();
          if (S.active === id && A().state && a !== b) live.push(id); }
        r.scenesLive = live.length === 7 || live;
        r.uniBooks = ['mech.sound', 'op.matter', 'op.interf', 'op.optics', 'rel.sr', 'q.thermal', 'q.wave', 'q.hydrogen', 'q.nuclear', 'q.particles'].every(id => hasUni({ id }));
        // титульный лист: заглавие, «Продолжить», оглавление с отточиями, рисунок с рябью
        openHome(); await sleep(300);
        // 10.3: «Продолжить» с кнопкой, разделы плитками, рисунок без подписи; ни выпуска, ни поиска, ни мастерской
        r.title_ = !!$('#home .nb-cont [data-topic]') && document.querySelectorAll('#home .nb-name[data-sec]').length === 7
          && !!$('#home #hm-board') && !$('#home figcaption') && !/выпуск|Рис\. 1/.test($('#home').textContent)
          && !$('#home #hm-search') && !$('#home #hm-workshop');
        closeHome();
        // облик: чернила вместо фиолетового, прямые углы, книжный шрифт темы
        const ks = getComputedStyle(document.documentElement);
        // 13.0: тетрадь — прямые углы, одноцветные чернила, заголовки от руки
        r.look = /^0(px)?$/.test(ks.getPropertyValue('--radius').trim()) && prefGet('accent') === 'ink' && document.documentElement.classList.contains('sketch')
          && /Caveat/.test(getComputedStyle($('.chead h1')).fontFamily) && /Neucha/.test(getComputedStyle(document.body).fontFamily);
        // назад к колонкам: узлы на своих местах
        prefSet('deskLayout', 'classic'); await sleep(250);
        r.columnsOf = document.documentElement.dataset.lay === 'classic' && $('#app > .statusbar') !== null && $('#simpane > #timeline') !== null
          && $('#simpane > .simhead') !== null && $('#cwrap > #hud') !== null && $('.body > #rail') !== null
          && $('.statusbar > #btn-settings') !== null && shown($('#content')) && !shown($('#b9-deck')) && !shown($('#b9-toc'));
        return r;
      });
      ok('стенд — конспект слева, прибор справа, инструменты в шапке сцены, пульт, дека с ползунками и показаниями; содержание; титульный лист; 12 сцен живые; колонки возвращаются',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Инструменты модели ============
       У сцены свои инструменты: тело в одномерном движении берут и несут
       вдоль оси, в баллистике целятся стрелкой, корабль двигают по морю.
       Скорость в одномерном движении бывает неравномерной (участки, рывок),
       в баллистике до трёх тел, новая сцена «Ракета навстречу кораблю»,
       новая вводная тема — метод размерностей со своей моделью. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {}, $ = s => document.querySelector(s);
        prefSet('deskLayout', 'bench'); closeHome(); openTopic('mech.1d'); openSim('kin1d'); await sleep(200);
        const btnOf = [...document.querySelectorAll('.simtool-m')].map(b => b.dataset.tool);
        r.buttonsOf = ['sim:pos', 'sim:vel', 'sim:acc'].every(x => btnOf.includes(x));
        // тело берут за точку и переносят: параметр, поле и отмена следуют
        const a = A(); a.state = a.def.init(a.params); const x0 = a.params.x01, u0 = (a.undo || S.undo || []).length;
        setTool('sim:pos'); const tools_ = modelTool('sim:pos');
        const [sx, sy] = toScreen(x0, 0);
        const t0_ = toolContext(a, sx, sy, null); const took = tools_.down(t0_);
        tools_.move(toolContext(a, sx + 60, sy, null)); applyTool(a, true); await sleep(60);
        r.carry = took !== false && Math.abs(A().params.x01 - x0) > 1 && +document.querySelector('#params [data-key="x01"] input[data-num]').value === A().params.x01;
        const x1 = A().params.x01; const tk = toolContext(A(), null, null, null);
        r.hotkeys = tools_.key('ArrowRight', tk) === true && (applyTool(A(), true), Math.abs(A().params.x01 - x1 - 0.5) < 1e-6);
        setTool('pan');
        // неравномерное движение по участкам: разгон → равномерно → торможение
        const d = SIMS.kin1d, pp = d.presets.find(q => /Поездка/.test(q.name)).values, p1 = Object.assign({}, d.params.reduce((o, q) => (q.key && (o[q.key] = q.default), o), {}), pp);
        const s1 = d.init(p1), learner = new Set();
        for (let i = 0; i < 120 * 14; i++) { d.step(s1, 1 / 120, p1); const ro = d.readouts(s1, p1).find(x => /участок/.test(x[0])); if (ro) learner.add(String(ro[1])); }
        r.stagesOf = ['разгон', 'равномерно', 'торможение'].every(x => [...learner].some(y => y.includes(x)));
        // баллистика: три тела, три ряда на графике
        const b = SIMS.proj2d, pb = Object.assign({}, b.params.reduce((o, q) => (q.key && (o[q.key] = q.default), o), {}), b.presets.find(q => /Три угла/.test(q.name)).values);
        const sb = b.init(pb); for (let i = 0; i < 120; i++) b.step(sb, 1 / 120, pb);
        r.threeBodies = b.graphs[0].get(sb, pb).filter(v => typeof v === 'number').length === 3 && b.tools(pb).some(t => t.id === 'aim');
        // метод размерностей: вводная тема, весы сходятся при a = ½, c = −½, период ≈ 2π√(L/g)
        const D = SIMS.dims, pd = { L: 1.6, m: 2, g: 9.8, th0: 4, a: 0.5, b: 0, c: -0.5 }, sd = D.init(pd);
        for (let i = 0; i < 120 * 6; i++) D.step(sd, 1 / 120, pd);
        r.dimensions = D.converges(pd) && !D.converges(Object.assign({}, pd, { a: 1 })) && Math.abs(sd.T - 2 * Math.PI * Math.sqrt(1.6 / 9.8)) < 0.01
          && SECTIONS[0].topics.some(t => t.id === 'intro.dim') && !!TECHNIQUES['dimensions'];
        openTopic('intro.dim'); await sleep(250);
        r.dimTopic = S.active === 'dims' && /X=k/.test(S.topic.formulas[0].tex) && document.querySelector('#t-sub').textContent.includes('вводная');
        r.sceneCount = Object.keys(SIMS).length === 94 || Object.keys(SIMS).length;
        return r;
      });
      ok('инструменты модели (перенос тела, стрелки клавиатуры), участки разгона и торможения, три тела, сближение тел, метод размерностей',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Задачи из задачника в моделях ============
       У задачи из задачника — метка, фильтр «по Иродову» и кнопка «Собрать в
       модели»: она открывает сцену с параметрами условия. Новые сцены (сближение
       в потоке, погоня, брусок на доске, петля) живые, у наклонной плоскости —
       пуск вверх и груз на блоке, у одномерного движения — сопротивление. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {}, $ = s => document.querySelector(s);
        closeHome(); openTopic('mech.2d'); S.tab = 'problems'; S.prFilter = 'all'; renderPane(); await sleep(150);
        const all = document.querySelectorAll('#pane .problem').length;
        r.marksOf = document.querySelectorAll('#pane .problem .pr-src').length >= 8;
        const f = $('#pane .pr-filter button[data-f="src"]'); r.filter_ = !!f;
        if (f) { f.click(); await sleep(120); }
        const remaining = document.querySelectorAll('#pane .problem').length;
        r.filterWorks = remaining > 0 && remaining < all && document.querySelectorAll('#pane .problem .pr-src').length === remaining;
        // «Собрать в модели»: сцена открыта, параметры — из условия
        const t = S.topic, btnOf = $('#pane .problem .btn.setup');
        const pr = t.problems[+btnOf.closest('.problem').dataset.i];
        btnOf.click(); await sleep(250);
        r.assembled = S.active === pr.sim && Object.keys(pr.setup).every(k => String(A().params[k]) === String(pr.setup[k]) ||
          Math.abs(+A().params[k] - +pr.setup[k]) < 1e-9);
        S.prFilter = 'all'; S.tab = 'notes'; renderPane();
        // новые сцены живые
        const frame = () => { const c = $('#scene'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < x.length; i += 97) h = (h * 31 + x[i]) | 0; return h; };
        const live = [];
        for (const [topic_2, id] of [['mech.2d', 'river'], ['mech.dyn', 'lift'], ['mech.energy', 'loop']]) {
          openTopic(topic_2); openSim(id); S.playing = true; await sleep(350); const a = frame(); await sleep(450); const b = frame();
          if (S.active === id && a !== b) live.push(id); }
        r.scenesLive = live.length === 3 || live;
        // модели решают задачи: сопротивление, наклонная с блоком, петля
        const K = SIMS.kin1d, pk = Object.assign(K.params.reduce((o, q) => (q.key && (o[q.key] = q.default), o), {}), { law1:'drag', v01:9, a1:0, al1:0.3, k1:0.5 });
        const sk = K.init(pk); for (let i = 0; i < 120 * 30; i++) K.step(sk, 1 / 120, pk);
        r.resistance = Math.abs(sk.b[0].x - 2 * 27 / 0.9) < 1e-2 && sk.b[0].v === 0;
        const I = SIMS.incline, pi = Object.assign(I.params.reduce((o, q) => (q.key && (o[q.key] = q.default), o), {}), { th:30, mus:0.1, mud:0.1, start:'bottom', m:2, m2:3, stopBottom:true, stopSlip:false });
        const si = I.init(pi); for (let i = 0; i < 120 * 2; i++) I.step(si, 1 / 120, pi);
        r.blockOf = si.v < 0 && Math.abs(I.forces(si, pi).T - 3 * (9.8 - (3 * 9.8 - 2 * 9.8 * 0.5 - 0.1 * 2 * 9.8 * Math.cos(Math.PI / 6)) / 5)) < 1e-6;
        const L = SIMS.loop, pl = Object.assign(L.params.reduce((o, q) => (q.key && (o[q.key] = q.default), o), {}), { mode:'sphere', R:1, stopDetach:true });
        const sl = L.init(pl); for (let i = 0; i < 120 * 6 && !sl.event; i++) L.step(sl, 1 / 120, pl);
        r.sphereOf = sl.event && sl.event.type === 'detach' && Math.abs(sl.detachAt.y - 2 / 3) < 2e-3;
        r.noRocket = !SIMS.intercept;
        return r;
      });
      ok('задачи Иродова — метка, фильтр, «Собрать в модели»; новые сцены живые; сопротивление, блок, отрыв со сферы',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Механика под задачник ============
       Центр масс, блок с массой, момент импульса, сложение колебаний — живые
       сцены в своих темах; горка с трением, сила F = αt, пружины и лифт решают
       задачи, а «Собрать в модели» ставит режим из условия. */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {}, $ = s => document.querySelector(s);
        const par = (d, o) => Object.assign(d.params.reduce((a, q) => (q.key && (a[q.key] = q.default), a), {}), o);
        const frame = () => { const c = $('#scene'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < x.length; i += 97) h = (h * 31 + x[i]) | 0; return h; };
        closeHome();
        const live = [];
        for (const [topic_2, id] of [['mech.momentum', 'cmass'], ['mech.rot', 'rotor'], ['mech.rot', 'rolling']]) {
          openTopic(topic_2); openSim(id); if ('stopH' in A().params) A().params.stopH = false; restart(A()); S.playing = true; await sleep(350); const a = frame(); await sleep(450); const b = frame();
          if (S.active === id && a !== b) live.push(id); }
        r.scenesLive = live.length === 3 || live;
        // горка с трением: остановка в h/μ от вершины
        const E = SIMS.energy, pe = par(E, { mode:'slope', hs:3, alS:35, muS:0.25, stopEvent:true, tStop:0 });
        const se = E.init(pe); for (let i = 0; i < 120 * 30 && !se.__stop; i++) E.step(se, 1 / 120, pe);
        r.slope = Math.abs(E.readouts(se, pe).find(x => /по горизонтали/.test(x[0]))[1] - 12) < 1e-6;
        // сила F = αt сдвигает брусок с места (раньше он так и стоял)
        const N = SIMS.newton2, pn = par(N, N.presets[0].values);
        const sn = N.init(pn); for (let i = 0; i < 120 * 8; i++) N.step(sn, 1 / 120, pn);
        r.forceGrows = pn.Flaw === 'ramp' && sn.b[0].v > 0.1;
        // две пружины последовательно: период не показан, но колебания идут с T = 2π√(m(k₁+k₂)/k₁k₂)
        const P = SIMS.spring, ps = par(P, { springs:'series', k:20, k2:30, m:1.5, periods:2 });
        const ss = P.init(ps); for (let i = 0; i < 120 * 20 && !ss.__stop; i++) P.step(ss, 1 / 120, ps);
        r.springsOf = Math.abs(ss.t - 2 * 2 * Math.PI * Math.sqrt(1.5 * 50 / 600)) < 0.02 && !P.readouts(ss, ps).some(x => /^период/.test(x[0]));
        // маятник в лифте: в свободно падающей кабине период бесконечен
        r.liftOf = SIMS.pendulum.T(par(SIMS.pendulum, { aL:-9.8, g:9.8 })) === Infinity;
        return r;
      });
      ok('центр масс, блок, момент импульса, Лиссажу — живые; горка, сила αt, пружины, лифт решают задачи',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Термодинамика: живые сцены и pV ============
       Механика жидкостей — отдельный раздел со своим цветом; новые сцены живые;
       задача из темы о распределениях собирает модель; панель pV считает ΔU с
       той же теплоёмкостью, что и окно величин (у адиабаты Q = 0). */
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const r = {}, $ = s => document.querySelector(s);
        const frame = () => { const c = $('#scene'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < x.length; i += 97) h = (h * 31 + x[i]) | 0; return h; };
        closeHome();
        const live = [];
        for (const [topic_2, id] of [['mech.fluids', 'torricelli'], ['th.kinetic', 'gas'], ['th.second', 'carnot']]) {
          openTopic(topic_2); openSim(id); restart(A()); S.playing = true; await sleep(350); const a = frame(); await sleep(450); const b = frame();
          if (S.active === id && a !== b) live.push(id); }
        r.scenesLive = live.length === 3 || live;
        // панель pV: у адиабаты теплота ноль и при γ ≠ 5/3
        openTopic('th.thermo'); openSim('thermo'); loadPreset({ proc:'adiab', n:1, T0:600, V0:8, Vend:25, gamma:1.4, tStop:0 });
        const a = A(); for (let i = 0; i < 120; i++) a.def.step(a.state, 1 / 120, a.params); updatePVBox(a);
        const qRow = [...document.querySelectorAll('#pvbody .pvrow')].find(x => /^Q/.test(x.textContent));
        r.panelPV = !!qRow && Math.abs(parseFloat(qRow.lastElementChild.textContent)) < 1;
        // тёмный фон: стекло и жидкость рисуются без ошибок
        const wasBefore2 = prefGet('bgStyle'); prefSet('bgStyle', 'dark'); openTopic('mech.fluids'); openSim('torricelli'); await sleep(200);
        r.darkOne = ART.darkOne() === true; prefSet('bgStyle', wasBefore2 || 'plain');
        return r;
      });
      ok('сцены живые, панель pV согласна с окном величин',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Плоский вид сцен ============
       В механике, гидро- и термодинамике у каждой сцены есть свои инструменты,
       и каждая квадратная ручка правда двигает параметр; рисунки этих разделов
       обходятся без градиентов; процесс в газе бывает из двух участков;
       тело можно взвесить на динамометре в жидкости. */
    {
      const t2 = await p.evaluate(async () => {
        const r = {}; closeHome();
        const noTools = [], deadOnes = [];
        for (const sec of SECTIONS.filter(s => ['mech', 'thermo'].includes(s.id))) for (const t of sec.topics) {
          if (t.kind === 'recap') continue; const sims = new Set();
          for (const f of ['explore', 'formulas', 'problems', 'derivations']) for (const x of t[f] || []) if (x.sim) sims.add(x.sim);
          for (const id of sims) {
            openTopic(t.id); openSim(id); const a = A(), tt = modelTools(a);
            if (!tt.length) { noTools.push(id); continue; }
            for (const tool_ of tt.filter(i => i.listOf)) for (const h0 of tool_.listOf(toolContext(a, 0, 0))) {
              const h = tool_.listOf(toolContext(a, 0, 0)).find(x => x.id === h0.id) || h0;
              const [sx, sy] = toScreen(h.x, h.y), to = JSON.stringify(a.params), t0_ = toolContext(a, sx, sy);
              if (!tool_.down(t0_)) { deadOnes.push(id + ':' + h0.id + ' мимо'); continue; }
              let offsetBy = false;
              for (const [dx, dy] of [[60, -60], [-60, 60]]) { const t2_ = toolContext(a, sx + dx, sy + dy); t2_.choice = t0_.choice; tool_.move(t2_);
                if (JSON.stringify(a.params) !== to) offsetBy = true; }
              if (!offsetBy) deadOnes.push(id + ':' + h0.id); applyTool(a, true);
            }
          }
        }
        r.toolsList = !noTools.length || noTools; r.gripsOf = !deadOnes.length || deadOnes;
        // цепочка: изобара 10 → 20 л при 300 К, затем изохора до 300 К
        const T = SIMS.thermo, pp = { proc:'isobar', n:1, T0:300, V0:10, Vend:20, gamma:1.4, proc2:'isochor', T2:300 };
        const s1 = T.stateAt(pp, 0.5), s2 = T.stateAt(pp, 1);
        r.chainOf = Math.abs(s1.T - 600) < 1 && Math.abs(s2.T - 300) < 1 && Math.abs(s2.V - 20) < 0.01;
        // динамометр: показание = mg − F_A, меньше веса
        openTopic('mech.fluids'); openSim('buoyancy'); loadPreset({ mode:'scale', shape:'cube', a:0.3, rho:7800, liq:'water', dip:0.2 });
        const row = A().def.readouts(A().state, A().params).find(x => /динамометр/.test(x[0]));
        r.dynamometer = !!row && row[1] > 0 && row[1] < 7800 * 0.027 * 9.81;
        return r;
      });
      const flatOnes = ['draw', 'sims/fluids', 'sims/thermo', 'sims/mech-kinematics', 'sims/mech-dynamics', 'sims/mech-energy', 'sims/mech-bodies', 'sims/tools'].filter(f => /Gradient\(/.test(fs.readFileSync(path.join(ROOT, 'js/' + f + '.js'), 'utf8')));
      t2.noGradients = !flatOnes.length || flatOnes;
      ok('у всех сцен механики, гидро- и термодинамики есть инструменты и живые ручки, рисунки без градиентов, процесс из двух участков, динамометр',
        Object.values(t2).every(v => v === true), t2);
    }

    /* ============ Мастерская, песочница, лаборатория, меню сцены ============
       Примеры из инструкции и шесть сцен, написанных строго по ней (как их
       написал бы ИИ), проходят проверку без единого замечания и запускаются.
       Песочница не видит страницу и хранилище; синтаксическая ошибка
       называет строку; зависание ловит сторож; ручка самодельной сцены
       двигает параметры; чужой цвет становится цветом палитры. */
    {
      const samplesOf = fs.readdirSync(path.join(ROOT, 'tests/workshop')).filter(f => f.endsWith('.js')).sort()
        .map(f => [f, fs.readFileSync(path.join(ROOT, 'tests/workshop', f), 'utf8')]);
      const t2 = await p.evaluate(async (samplesOf2) => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)); const r = {}; closeHome();
        const all = WORKSHOP_EXAMPLES.map(x => [x.id, sampleText(x.f)]).concat(samplesOf2);
        const bad = [];
        for (const [name_, code2] of all) { const o = await checkCode(code2);
          if ((o.errors || []).length || (o.warnings || []).length) bad.push(name_ + ': ' + (o.errors || []).concat(o.warnings || []).map(e => e.msg).join('; ')); }
        r.samplesOf = !bad.length || bad;
        // песочница: ни хранилища, ни страницы; данные страницы целы
        LS.set('секрет', 'не трогать');
        const o1 = await checkCode("simulation({ title: 'x', init(p){ localStorage.setItem('physim.секрет', 'взлом'); return { t: 0 }; }, step(s,dt){ s.t += dt; }, draw(d){ d.dot(0,0); } });");
        const o22 = await checkCode("simulation({ title: 'x', init(p){ document.title = 'взлом'; return { t: 0 }; }, step(s,dt){ s.t += dt; }, draw(d){ d.dot(0,0); } });");
        const o3 = await checkCode("simulation({ title: 'x', init(p){ fetch('https://example.com'); return { t: 0 }; }, step(s,dt){ s.t += dt; }, draw(d){ d.dot(0,0); } });");
        r.sandbox = o1.errors.length === 1 && o22.errors.length === 1 && o3.errors.length === 1 && LS.get('секрет') === 'не трогать' && document.title !== 'взлом'
          || [o1.errors, o22.errors, o3.errors].map(x => x.map(e => e.msg).join());
        // синтаксис: номер строки
        const o4 = await checkCode("simulation({\n  title: 'x',\n  params: [ { key: 'a', min: 0, max: 1, default: 0.5 ],\n  init(p){ return { t: 0 }; }, draw(d){ d.dot(0,0); }\n});");
        r.line__ = (o4.errors[0] || {}).line === 3 || o4.errors;
        // ошибка в draw названа и показана с номером строки
        const o5 = await checkCode("simulation({ title: 'x',\n  init(p){ return { t: 0 }; },\n  step(s,dt){ s.t += dt; },\n  draw(d){ d.fillRect(0, 0, 1, 1); } });");
        r.wrongMethod = /нет метода fillRect/.test((o5.errors[0] || {}).msg) && o5.errors[0].line === 4 || o5.errors;
        // зависание
        const t0 = Date.now();
        const o6 = await checkCode("simulation({ title: 'x', init(p){ return { t: 0 }; }, step(s,dt){ s.t += dt; if (s.t > 0.3) for(;;){} }, draw(d,s){ d.dot(s.t,0); } });");
        r.watchdog = /не отвечает/.test((o6.errors[0] || {}).msg) && Date.now() - t0 < 9000 || [o6.errors, Date.now() - t0];
        // запуск примера и ручка
        await launchFromWorkshop({ id: 'ex-pendulum', title: 'M', code: sampleText(samplePendulum), sample: true });
        await sleep(400); const a = A();
        r.startup = a.def.homemadeOne && a.state.list.length > 3 && a.state.ro.length === 3 && /самодельная/.test(a.def.title) || [a.def.title, a.state.list.length];
        S.playing = false; setTool('sim:grips');
        const tool_ = modelTools(a).find(x => x.id === 'grips'), h = tool_.listOf(toolContext(a, 0, 0))[0];
        const [sx, sy] = toScreen(h.x, h.y), t0_ = toolContext(a, sx, sy);
        tool_.down(t0_); const t2_ = toolContext(a, sx + 40, sy + 30); t2_.choice = t0_.choice; tool_.move(t2_);
        await sleep(300); applyTool(a, true);
        r.grip = a.params.L !== 1 && a.params.th0 !== 40 || a.params;
        setTool('pan');
        // цвета: имя палитры и чужой цвет
        r.colors = homemadeColor('accent') === css('--accent') && homemadeColor('#ff1010') === css('--danger') && homemadeColor('green') === css('--ok');
        // Мастерская: новая запись, код, проверка, хранение, задание для ИИ
        const z = wsNew({ request: 'Маятник', code: sampleText(samplePendulum) });
        const o7 = await wsCheck(z.id, z.code);
        r.storageOf = !o7.errors.length && wsFind(z.id).check && wsFind(z.id).check.errorCount === 0 && wsFind(z.id).title === 'Маятник с затуханием';
        const back = promptForAI('Шар на пружине');
        r.taskOf = /simulation\(\{/.test(back) && /Шар на пружине\s*$/.test(back) && back.includes(sampleText(sampleOutflow).slice(0, 200));
        openWorkshop('edit', z.id); await sleep(100);
        r.winOf = !!document.querySelector('#workshop:not(.hidden) #wk-code') && /Проверка пройдена/.test(document.getElementById('wk-report').textContent);
        closeWorkshop(); wsSave(wsList().filter(x => x.id !== z.id)); LS.set('секрет', null);
        return r;
      }, samplesOf);
      ok('Мастерская — примеры и образцы проходят проверку, песочница изолирована, ошибки со строкой, сторож, ручки, палитра, хранение',
        Object.values(t2).every(v => v === true), t2);
    }

    // 10.0.1: дальний красный не зеленеет, тепловые сцены без ореолов-градиентов, фотоэффект на узком экране
    {
      const t2 = await p.evaluate(() => {
        const rgb = s => s.match(/\d+/g).map(Number), r = {};
        r.redColor = [650, 700, 750, 780].every(l => { const [R, G, B] = rgb(WAVES7.waveColor(l)); return R > G + 40 && R > B + 40; });
        r.flatly = ['blackbody', 'relforce', 'rutherford'].every(id => !/create(Radial|Linear)Gradient/.test(String(SIMS[id].draw)));
        // журнал фотоэффекта — на полях тетради, в холсте только установка и кнопки
        r.narrowly = typeof SIMS.photoeffect.margin === 'function' && !/graphOf/.test(String(SIMS.photoeffect.draw));
        return r;
      });
      ok('спектр за 680 нм красный, тепловые и релятивистские сцены плоские, журнал фотоэффекта на полях',
        Object.values(t2).every(v => v === true), t2);
    }

    // 10.1: закладки закрываются, темы движка, конструктор и обмен темой, расписание, Мастерская
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), r = {}, root = document.documentElement, c = n => getComputedStyle(root).getPropertyValue(n).trim();
        try { closeHome(); } catch (_) {}
        const prevSettings = JSON.parse(JSON.stringify(S.settings)), prevLayout = prefGet('deskLayout');
        // закладки на «стенде»: открыть, закрыть повторным нажатием, «Содержание» — снова весь курс
        prefSet('deskLayout', 'bench'); await sleep(150);
        const met = S.marks.slice(); S.marks = ['mech.2d']; toggleSidebar(true);
        const btnOf = document.getElementById('tab-marks');
        // 12.5: закладки — своё меню у кнопки; панель содержания они не трогают
        const pop_ = () => document.getElementById('marks-pop');
        btnOf.click(); await sleep(80); const openedIt = !!pop_() && !pop_().classList.contains('hidden') && /Двумерное/.test(pop_().textContent)
          && document.getElementById('sidebar').classList.contains('hidden') && !S.markMode;
        btnOf.click(); await sleep(80); const closedIt = pop_().classList.contains('hidden');
        btnOf.click(); await sleep(80); document.getElementById('b9-toc').click(); await sleep(80);
        r.bookmarks = openedIt && closedIt && !S.markMode && pop_().classList.contains('hidden') || { openedIt, closedIt, mode: S.markMode };
        toggleSidebar(true); S.marks = met; prefSet('deskLayout', prevLayout);
        // темы движка: токены и цвет текста на светлом акценте
        S.settings.theme = 'dark'; S.settings.palette = 'blueprint'; S.settings.accent = 'ink'; applySettings();
        r.blueprintOf = c('--bg') === '#0c2140' && c('--on-accent') === '#14130f' && root.dataset.palette === 'std' && root.dataset.theme === 'dark' || [c('--bg'), c('--on-accent')];
        S.settings.palette = 'std'; S.settings.theme = 'light'; applySettings();
        r.removed = c('--bg') !== '#0c2140';
        // своя тема: код туда-обратно, чистка опасного ввода, контраст
        const t1_ = { name_: 'Проба', tone: 'light', bg: '#eeeeee', sheet: '#ffffff', text_: '#111111', accentColor: '#2255cc', pencil: '#cc5500' };
        const t2_ = themeFromCode(themeCode(t1_));
        r.code = t2_.bg === '#eeeeee' && t2_.name_ === 'Проба' && thSanitize({ ...t1_, bg: 'url(javascript:alert(1))' }) === null;
        r.contrast = Math.abs(thContrast('#000000', '#ffffff') - 21) < 0.01;
        // расписание: окно, в которое попадает текущий час, — ночная тема
        const h = new Date().getHours();
        r.schedule = JSON.stringify(themeBySchedule({ sched: { on: true, day: 'light', night: 'chalk', s: h, to: (h + 2) % 24 } })) === JSON.stringify(parseThemeId('chalk'))
          && themeBySchedule({ sched: { on: false } }) === null;
        S.settings = prevSettings; applySettings();
        // Мастерская: уровни, короткое задание, описание в примерах, советы в отчёте
        const full = promptForAI('Шар', { level: 'uni' }), core = promptForAI('Шар', { shortly: true });
        r.instruction = /Уровень: вуз/.test(full) && /Уровень: школа/.test(core) && core.length < full.length * 0.8 && /Частые ошибки/.test(full) && /Шар\s*$/.test(core);
        const o = await checkCode("simulation({ title: 'x', params: [{ key: 'a', label: 'a', min: 0, max: 1, default: 0.5 }], init(p){ return { t: 0, x: 0 }; }, step(s,dt,p){ s.t += dt; s.x = Math.sin(s.t) * p.a; }, draw(d,s){ d.dot(s.x, 0); } });");
        r.advices = !o.errors.length && (o.advices || []).length === 2 && !(o.warnings || []).some(e => /description|presets/.test(e.where));
        return r;
      });
      ok('закладки закрываются, темы движка и своя тема, обмен кодом, расписание, инструкция по уровням, советы Мастерской',
        Object.values(t2).every(v => v === true), t2);
    }

    // 10.2: квантовая физика как лаборатория — приборы, кнопки на сцене, журнал, честная статистика
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), r = {}, DT = 1 / 120;
        try { closeHome(); } catch (_) {}
        const run = (id, vals, sec_) => { openSim(id); loadPreset(vals); const a = A(); restart(a);
          for (let k = 0; k < sec_ / DT; k++) a.def.step(a.state, DT, a.params); return a; };
        // кнопка на приборе: нажатие по сцене пишет точку в журнал и не перезапускает сцену
        openSim('photoeffect'); loadPreset({ plot: 'Uf', U: -0.82 }); await sleep(400);
        const a = A(), name_ = a.def.logName(a.params); LAB.clearIt(name_);
        const t0 = a.state.t, btnOf = LAB._buttons.find(b => /Записать U/.test(b.text_)), sc2 = document.querySelector('#scene').getBoundingClientRect();
        if (btnOf) { const x = sc2.left + (btnOf.x0 + btnOf.x1) / 2, y = sc2.top + (btnOf.y0 + btnOf.y1) / 2;
          document.querySelector('#scene').dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, button: 0, bubbles: true, pointerId: 7, pointerType: 'mouse' }));
          window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, button: 0, bubbles: true, pointerId: 7 })); }
        r.buttonOf = !!btnOf && LAB.journalOf(name_).length === 1 && A().state.t >= t0 || { btnOf: !!btnOf, jl: LAB.journalOf(name_).length };
        // журнал переживает смену параметра; по пяти длинам волн — h
        for (const [lam, U] of [[350, -1.26], [300, -1.85], [250, -2.68], [450, -0.48]]) { loadPreset({ lam, U }); LAB.recordIt(A().def.logName(A().params), { x: A().def.freq(A().params) / 1e14, y: -U, σ: 0.03 }); }
        const R = LAB.lsq(LAB.journalOf(name_)), h = R && R.a * 1.602176634e-19 / 1e14;
        r.planck = !!R && Math.abs(h / 6.626e-34 - 1) < 0.03 || h;
        // Франк — Герц: пики через 4,9 В
        const fh = run('bohr', { gas: 'hg', Ur: 1.5 }, 30), pk = fh.def.peaks(fh.state, fh.params);
        r.franck = !!pk && Math.abs(pk.E - 4.89) < 0.25 || pk;
        // распад: оценка T½ по счёту сходится к заданному
        const r2 = run('decay', { type: 'beta', A: 14, Z: 6, half: 10, N0: 200000, r: 1 }, 40), est = r2.def.estimate(r2.state, r2.params);
        r.decayOf = !!est && Math.abs(est.T - 10) < 3 * est.σT + 0.3 || est;
        // новые сцены в темах, прежние показания на месте, никаких «волн со стрелочкой» и градиентов
        openTopic('q.slits'); const slits = [...document.querySelectorAll('#simsel option')].map(o => o.value);
        r.topics_ = slits.join() === 'slits1' || slits;
        const lab2 = ['slits1', 'photoeffect', 'decay', 'compton', 'debroglie', 'uncertainty', 'box', 'tunnel', 'bohr', 'hspectrum', 'xray', 'rutherford', 'antimatter'];
        r.flatly = lab2.every(id => !/create(Radial|Linear)Gradient|\.photon\(|КС\.пакет\(/.test(String(SIMS[id].draw))) || lab2.filter(id => /create(Radial|Linear)Gradient|\.photon\(|КС\.пакет\(/.test(String(SIMS[id].draw)));
        r.buttonsOf = lab2.every(id => typeof SIMS[id].onPress === 'function');
        return r;
      });
      ok('квантовая лаборатория — кнопка на приборе пишет в журнал, h по фотоэффекту, Франк — Герц 4,9 В, T½ по счёту',
        Object.values(t2).every(v => v === true), t2);
    }

    // 10.2.1: сообщение сцены не висит над окнами; кадр по следу рисунка; § 1 открывается падением
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), r = {};
        try { closeHome(); } catch (_) {}
        const toastEl = document.getElementById('toast'), prevToasts = prefGet('toasts');
        prefSet('toasts', true);
        // сообщение сцены показано, окно открылось — сообщение ушло; пока окно открыто, новое не появляется
        toast('Тело 1 упало', true); const wasBefore2 = toastEl.classList.contains('show');
        openPrefs(); await sleep(30); const goneOne = !toastEl.classList.contains('show');
        toast('Тело 2 упало', true); const notPopped = !toastEl.classList.contains('show');
        closePrefs(); toast('просто подсказка'); const ordinary = toastEl.classList.contains('show');
        r.toastEl = wasBefore2 && goneOne && notPopped && ordinary || { wasBefore: wasBefore2, goneOne, notPopped, ordinary };
        prefSet('toasts', prevToasts);
        // маятник: по следу рисунка кадр крупнее, чем по запасному fit; схема не трогается
        openSim('pendulum'); await sleep(400); resize();
        const a = A(), v0 = viewInFrame(a.def, a.params), v1 = refineByInk(a, v0);
        r.pendulumOf = v1.scale / v0.scale > 1.3 || v1.scale / v0.scale;
        openSim('quarks'); await sleep(200); const q = A(), q0 = viewInFrame(q.def, q.params);
        r.schemaOf = refineByInk(q, q0) === q0;
        // § 1: падение с высоты 20 м, «изменено» не горит, сброс возвращает к нему же
        delete RT.kin1d; openSim('kin1d'); await sleep(200);
        const k = A();
        r.first_ = k.params.axis === 'y' && k.params.x01 === 20 && k.params.ground === true && !document.querySelector('#params .param.changed');
        k.params.v01 = 7; document.getElementById('btn-pdefaults') && document.getElementById('btn-pdefaults').click();
        r.resetOne = A().params.v01 === 0 && A().params.axis === 'y';
        return r;
      });
      ok('сообщение сцены не висит над окнами, кадр по следу рисунка (схемы не трогаются), § 1 открывается падением с высоты',
        Object.values(t2).every(v => v === true), t2);
    }

    // 10.3: одно действие — одно место; меню сцены в шапке сцены; новогодняя тема со снегом
    {
      const t2 = await p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), r = {};
        const isVisibleNow = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
        closeHome(); openTopic('mech.2d'); await sleep(200);
        r.menu = !document.getElementById('mi-cmdk') && !document.getElementById('mi-workshop') && !document.getElementById('mi-clear') && !document.getElementById('mi-reset');
        openSimMenu(200, 200); setMenuTab('more'); await sleep(50);
        r.moreOf = !isVisibleNow('#mi-calc') && !isVisibleNow('#mi-path') && !isVisibleNow('#mi-prefs') && isVisibleNow('#mi-lesson') && isVisibleNow('#mi-keys');
        document.querySelector('#pop-simmenu').classList.add('hidden');
        if (document.documentElement.dataset.lay === 'bench')
          r.sceneHeader = !!document.querySelector('.simhead #btn-simmenu') && !!document.querySelector('.simhead #btn-simfull') && document.querySelector('.topbar').lastElementChild.id === 'btn-settings';
        openHome(); await sleep(100);
        r.homeWithoutScene = !isVisibleNow('#btn-simmenu') && !isVisibleNow('#btn-simfull') && !isVisibleNow('#btn-reading');
        // новый год: тема из движка, снег только на главной и только в этой теме
        const wasBefore2 = { theme: S.settings.theme, palette: S.settings.palette };
        const x = parseThemeId('newyear'); S.settings.theme = x.theme; S.settings.palette = x.palette; applySettings(); openHome(); await sleep(400);
        const snowNow = document.querySelector('#home .ny-snow');
        r.snow = !!snowNow && snowNow.width > 0 && NY.flakes.length >= 30 && NY.flakes.length <= 70
          && /svg/.test(getComputedStyle(document.querySelector('.topbar'), '::after').backgroundImage);
        closeHome(); await sleep(80);
        r.sceneWithoutSnow = !document.querySelector('#simpane .ny-snow') && !NY.isAlive;
        S.settings.theme = wasBefore2.theme; S.settings.palette = wasBefore2.palette; applySettings(); openHome(); await sleep(150);
        r.snowGone = !document.querySelector('.ny-snow') && getComputedStyle(document.querySelector('.topbar'), '::after').content === 'none';
        closeHome();
        return r;
      });
      ok('без дублей в меню сцены, меню сцены в её шапке, новогодняя тема — снег только на главной',
        Object.values(t2).every(v => v === true), t2);
    }

    await p.close();

    // --- телефон ---
    console.log('--- ' + label + ' (телефон) ---');
    const m = await boot(b, url, 'mobile');
    ok('мобильная загрузка без ошибок', m.errs.length === 0, m.errs.slice(0, 3));
    ok('телефон не задет «стендом»',
      await m.p.evaluate(() => document.documentElement.dataset.lay === 'classic' && getComputedStyle(document.querySelector('#b9-toc')).display === 'none'
        && getComputedStyle(document.querySelector('#b9-deck')).display === 'none'), null);

    const mob = await m.p.evaluate(() => ({
      ui: document.documentElement.dataset.ui,
      desktopHeader: Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
      header_: Math.round(document.querySelector('.mtop').getBoundingClientRect().height),
      // шапка симуляции меряется только с открытой симуляцией: пока показан
      // конспект, панель свёрнута и её высота честно равна нулю
      simHeader: (() => { openSim(Object.keys(SIMS)[0]); openSimMobile();
                         return Math.round(document.querySelector('.simhead').getBoundingClientRect().height); })(),
      key_: !!document.querySelector('#m6-tools svg') && getComputedStyle(document.querySelector('#m6-tools')).display !== 'none',
      play2: !!document.querySelector('#m6-play') && getComputedStyle(document.querySelector('#m6-play')).display !== 'none',
      folders: (() => { openSim(Object.keys(SIMS)[0]); fillToolsPop();
                      return document.querySelectorAll('#pop-tools .tf-folder').length; })(),
    }));
    // .mtop — 46 px по макету, шапка симуляции 6.0 — 52 px
    ok('мобильная раскладка', mob.ui === 'mobile' && mob.desktopHeader === 0 &&
        mob.header_ === 46 && mob.simHeader > 0 && mob.simHeader <= 56, mob);
    ok('карандаш и пуск в нижней панели', mob.key_ && mob.play2, mob);
    ok('инструменты папками', mob.folders >= 3, mob);
    ok('Мастерская на телефоне — во весь экран, без горизонтальной прокрутки, вход из ящика',
      await m.p.evaluate(() => { openWorkshop('list'); const b = document.querySelector('#workshop .path-body'), r = b.getBoundingClientRect();
        const ok_ = r.width >= innerWidth - 12 && b.scrollWidth <= b.clientWidth + 1 && !!document.getElementById('d-workshop');
        closeWorkshop(); return ok_; }), null);

    const mpen = await m.p.evaluate(() => {
      setTool('pencil');
      const bar = document.querySelector('#penbar');
      const r = bar.getBoundingClientRect();
      return { isVisible: r.height > 0, inFrame: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
               fits: bar.scrollWidth <= bar.clientWidth + 1,
               dotOf: !!document.querySelector('#pb-color'),
               thickness: !!document.querySelector('#pb-widths .pb-ni') };
    });
    /* На телефоне полосе достаётся 374 пикселя. У карандаша всё влезает;
       у линейки настроек больше, и полоса прокручивается вбок — при этом
       «⋯» и сброс прижаты справа и остаются на виду. */
    ok('карандаш на телефоне',
        mpen.isVisible && mpen.inFrame && mpen.fits && mpen.dotOf && mpen.thickness, mpen);

    /* На телефоне меню сцены открывают три разные кнопки, и каждая обязана
       собрать его заново: одна из них шла через общий popup() и оставляла
       меню без вкладок. */
    const mmenu = await m.p.evaluate(async () => {
      const r = {};
      for (const s of ['#m-menu', '#m-more', '#mb-menu']) {
        document.querySelectorAll('.pop').forEach(x => x.classList.add('hidden'));
        document.querySelector('#simmenu-tabs').innerHTML = '';    // чистый лист перед каждой
        const b = document.querySelector(s); if (!b) { r[s] = null; continue; }
        b.click(); await new Promise(z => setTimeout(z, 60));
        r[s] = { tabCount: document.querySelectorAll('#simmenu-tabs .mt-t').length,
                 commandCount: document.querySelectorAll('#pop-simmenu .item').length };
      }
      document.querySelectorAll('.pop').forEach(x => x.classList.add('hidden'));
      return r;
    });
    ok('каждая кнопка меню на телефоне собирает вкладки',
        Object.values(mmenu).every(v => v && v.tabCount === 4 && v.commandCount >= 12), mmenu);

    /* Настройки во весь экран обязаны накрывать закреплённую обвязку: лист
       показаний лежал поперёк открытых настроек, потому что его слой (126)
       выше, чем был у настроек (120). */
    const overTop = await m.p.evaluate(async () => {
      openPrefs(); await new Promise(z => setTimeout(z, 250));
      const bad = [];
      for (const s of ['#mbar', '#mbar2', '#msheet', '#timeline', '#stripctl']) {
        const e = document.querySelector(s); if (!e) continue;
        const q = e.getBoundingClientRect(); if (!q.height) continue;
        const t = document.elementFromPoint(Math.round(q.left + q.width / 2),
                                            Math.round(q.top + q.height / 2));
        if (t && !t.closest('#prefs')) bad.push({ panelOf: s, fromTop: t.id || String(t.className) });
      }
      closePrefs(); await new Promise(z => setTimeout(z, 120));
      return bad;
    });
    ok('нижние панели не лезут поверх настроек', overTop.length === 0, overTop);

    /* Нижняя панель 6.0: шкала времени, показания, ряд кнопок; карточка
       «ещё» встаёт над панелью и не уходит под сцену. */
    const bottomOf = await m.p.evaluate(async () => {
      const sleep = t => new Promise(r => setTimeout(r, t || 300));
      closeHome(); openSim('lens'); openSimMobile(); await sleep(500);
      const d = document.querySelector('#m6dock'), c = document.querySelector('#cwrap').getBoundingClientRect(), r = d.getBoundingClientRect();
      const out = { height: Math.round(r.height), time: !!d.querySelector('#timeline'), readings: d.querySelectorAll('#msheet-ro .sr').length,
        buttonCount: d.querySelectorAll('.m6-row button').length, sceneAbovePanel: Math.round(c.bottom) <= Math.round(r.top) + 1 };
      m6Card('more'); await sleep(150);
      const k = document.querySelector('#m6card').getBoundingClientRect();
      out.mapOf = Math.round(k.height);
      out.fromTop = (document.elementFromPoint(k.left + k.width / 2, k.top + 12) || document.body).closest('#m6card') !== null;
      m6Card(null);
      return out;
    });
    ok('нижняя панель: время, показания, семь кнопок, сцена над ней, карточка «ещё» поверх',
      bottomOf.time && bottomOf.readings > 2 && bottomOf.buttonCount === 7 && bottomOf.sceneAbovePanel && bottomOf.height < 190 && bottomOf.fromTop && bottomOf.mapOf > 60, bottomOf);
    {
      const side2 = await b.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
      await side2.route('**cdnjs.cloudflare.com**', r => r.abort());
      await side2.goto(url); await side2.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
      await side2.waitForTimeout(600);
      const r = await side2.evaluate(async () => {
        closeHome(); openTopic('mech.dyn'); openSim('newton2'); openSimMobile(); setDetent('peek');
        await new Promise(z => setTimeout(z, 600));
        const m2 = document.querySelector('#mbar2').getBoundingClientRect(), c = document.querySelector('#cwrap').getBoundingClientRect();
        return { ui: document.documentElement.dataset.ui, doc: Math.round(m2.height), scene_: Math.round(c.height) };
      });
      await side2.close();
      ok('телефон боком: транспорт строкой, сцене остаётся место', r.ui === 'mobile' && r.doc < 64 && r.scene_ > 150, r);
    }

    /* Конспект на телефоне. Правила листа прятали `#content` в положении
       «край» — а это положение по умолчанию и единственное, когда симуляция
       закрыта. Читать на телефоне было нечего, при том что текст исправно
       рендерился: элемент просто был display:none.

       Проверяем в трёх состояниях, потому что `#content` играет две роли:
       самостоятельный экран чтения (сцены нет) и вкладка листа (сцена есть). */
    const notesText = await m.p.evaluate(async () => {
      const sleep = () => new Promise(r => setTimeout(r, 500));
      const gauge = () => { const c = document.querySelector('#content');
        const r = c.getBoundingClientRect();
        return { shown: getComputedStyle(c).display !== 'none' && r.width > 0 && r.height > 0,
                 height: Math.round(r.height),
                 textOf: (document.querySelector('#pane').textContent || '').trim().length }; };
      const from = {};
      document.querySelector('#m6-notes').click(); await sleep();
      from.noScene = gauge();
      openTopic('mech.2d'); openSimMobile(); await sleep();
      from.withScene = gauge();
      document.querySelector('#m6-notes').click(); await sleep();
      from.reading_ = gauge();
      from.detent = document.documentElement.dataset.detent;
      return from;
    });
    // 6.0: конспект — своя страница; пока открыта сцена, его не видно
    ok('конспект на телефоне — отдельная страница',
      notesText.noScene.shown && notesText.noScene.textOf > 500 && !notesText.withScene.shown &&
      notesText.reading_.shown && notesText.reading_.height > 400 && notesText.detent === 'peek', notesText);

    /* Разделители пальцем. На планшете в режиме компьютера протяг по
       разделителю браузер принимал за прокрутку и отбирал жест — панель
       ехала рывками. Лечится `touch-action:none`; проверяем именно свойство,
       потому что симулировать «отобранный жест» в тесте нечем. */
    const grips = await m.p.evaluate(() => {
      const stt = s => { const e = document.querySelector(s); if (!e) return null;
        const c = getComputedStyle(e); return c.touchAction; };
      return { hsplit: stt('#hsplit'), splitter: stt('.splitter'), header_: stt('.fp-head') };
    });
    ok('разделители не отдают жест прокрутке',
      grips.hsplit === 'none' && grips.splitter === 'none', grips);

    /* 6.0: лист с тремя положениями на телефоне больше не открывается;
       параметры и графики — страница во весь экран. */
    const str = await m.p.evaluate(async () => {
      const sleep = t => new Promise(r => setTimeout(r, t || 250));
      openTopic('mech.2d'); openSimMobile(); setDetent('full'); await sleep();
      const r = { detent: document.documentElement.dataset.detent };
      document.querySelector('#m6-params').click(); await sleep();
      const sb = document.querySelector('#simbottom').getBoundingClientRect();
      r.fullScreen = Math.round(sb.width) === innerWidth && Math.round(sb.height) >= innerHeight - 2;
      r.paramCount = document.querySelectorAll('#params .param').length;
      r.sliderCount = document.querySelectorAll('#params .p-rng').length;
      document.querySelector('#m6-phead [data-p="graphs"]').click(); await sleep();
      r.graphList = getComputedStyle(document.querySelector('#gbox')).display !== 'none' && getComputedStyle(document.querySelector('#simbottom .pbox')).display === 'none';
      document.querySelector('#m6-pclose').click(); await sleep();
      r.closedOne = !document.documentElement.dataset.m6p;
      return r;
    });
    ok('параметры и графики — страница во весь экран, лист не открывается',
      str.detent === 'peek' && str.fullScreen && str.paramCount > 3 && str.sliderCount > 2 && str.graphList && str.closedOne, str);

    /* Карточка приёма на телефоне: рядом с меткой в узкой колонке ей не
       поместиться, поэтому это нижний лист во всю ширину — и он обязан лечь
       поверх нижних панелей, а не под них (так уже было с настройками). */
    const bodyTechnique = await m.p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      openTopic('mech.osc'); await sleep(300);
      closeSimMobile(); await sleep(400);
      const d = document.querySelector('#pane .deriv[data-d="1"]');
      d.querySelector('.dv-all').click();
      const chip = d.querySelector('.dv-step[data-k="1"] .op-chip');
      chip.scrollIntoView({ block: 'center' }); await sleep(100);
      chip.click(); await sleep(250);
      const c = document.querySelector('#opcard'), r = c.getBoundingClientRect();
      const atBottom = document.elementFromPoint(r.left + r.width / 2, r.bottom - 12);
      const out = { sheet: c.classList.contains('sheet'), bottomIndent: Math.round(innerHeight - r.bottom),
                    fullWidth: Math.round(r.width) === innerWidth, overTop: !!atBottom && c.contains(atBottom),
                    height: Math.round(r.height), screen_: innerHeight };
      closeTechnique();
      return out;
    });
    const bodyCalc = await m.p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      closeTechnique();
      openCalc({ tab: 'expr' }); await sleep(450);   // панель въезжает снизу за 0,32 с
      const c = document.querySelector('#calc').getBoundingClientRect();
      const input = document.querySelector('#calc-in');
      input.value = '72 км/ч в м/с'; input.dispatchEvent(new Event('input')); await sleep(200);
      const r = { full_screen: Math.round(c.width) === innerWidth && Math.round(c.bottom) === innerHeight && c.top <= 1,
        overTop: document.elementFromPoint(innerWidth / 2, innerHeight - 20).closest('#calc') !== null,
        answer: (document.querySelector('#calc-out .calc-res') || {}).textContent };
      closeCalc();
      return r;
    });
    ok('на телефоне вычислитель во весь экран поверх панелей', bodyCalc.full_screen && bodyCalc.overTop && bodyCalc.answer === '20 м/с', bodyCalc);

    /* касание графика пальцем на телефоне: разбор появляется под графиками */
    await m.p.evaluate(() => {
      openTopic('mech.osc'); openSim('spring'); openSimMobile(); S.playing = false;
      const a = A();
      for (let k = 0; k < 3 / DT; k++) { a.def.step(a.state, DT, a.params); if (++a.tick % 6 === 0) record(a); }
      m6Page('graphs'); drawGraphs();
      document.querySelector('#gbox canvas.gcv').scrollIntoView({ block: 'center' });
    });
    await m.p.waitForTimeout(400);
    const gk = await (await m.p.$('#gbox canvas.gcv')).boundingBox();
    /* 12.5: короткое касание пальцем разбор не ставит (случайно задеть график легко),
       касательная — долгим нажатием; страница при этом никуда не прокручивается */
    const scrollAt = () => m.p.evaluate(() => [...document.querySelectorAll('*')].reduce((a, e) => a + e.scrollTop, 0));
    const tch = await m.p.context().newCDPSession(m.p), pt = { x: gk.x + gk.width * 0.5, y: gk.y + gk.height / 2 };
    await m.p.touchscreen.tap(pt.x, pt.y); await m.p.waitForTimeout(300);
    const quickTap = await m.p.evaluate(() => document.querySelector('#g-an').innerText.trim());
    const s0 = await scrollAt();
    await tch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] }); await m.p.waitForTimeout(550);
    await tch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await m.p.waitForTimeout(300);
    const bodyGraph = await m.p.evaluate(() => ({ text_: document.querySelector('#g-an').innerText.replace(/\s+/g, ' ') }));
    bodyGraph.quickTap = quickTap; bodyGraph.stayed = (await scrollAt()) === s0;
    ok('на телефоне: короткое касание графика ничего не ставит, долгое — касательная и сверка, без прокрутки',
      !bodyGraph.quickTap && /Касательная в момент/.test(bodyGraph.text_) && /совпадает/.test(bodyGraph.text_) && bodyGraph.stayed, bodyGraph);

    /* 2.0.0 на телефоне: «Мой путь» во весь экран; закрытие сцены
       возвращает конспект (раньше при закрытии не через кнопку оставался
       пустой белый экран) */
    const bodyPath = await m.p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      openPath('today'); await sleep(400);
      const b = document.querySelector('#path .path-box').getBoundingClientRect();
      const r = { whole: Math.round(b.width) === innerWidth && Math.round(b.height) >= innerHeight - 2, iconOf: !!document.querySelector('#m-path') };
      document.querySelector('#path [data-pt="map"]').click(); await sleep(200);
      const svg = document.querySelector('#path svg.pm').getBoundingClientRect();
      r.mapFits = svg.width <= innerWidth;
      closePathPanel();
      openTopic('mech.dyn'); openSim('newton2'); openSimMobile(); await sleep(200);
      closeSimMobile(); await sleep(300);
      const c = document.querySelector('#content').getBoundingClientRect();
      r.notesText = c.height > 300 && getComputedStyle(document.querySelector('#content')).display !== 'none';
      return r;
    });
    ok('телефон: «Мой путь» во весь экран, карта в ширину экрана, после закрытия сцены виден конспект',
      bodyPath.whole && bodyPath.iconOf && bodyPath.mapFits && bodyPath.notesText, bodyPath);
    ok('на телефоне карточка приёма — нижний лист поверх панелей',
      bodyTechnique.sheet && bodyTechnique.bottomIndent === 0 && bodyTechnique.fullWidth &&
      bodyTechnique.overTop && bodyTechnique.height <= bodyTechnique.screen_ * 0.8, bodyTechnique);

    /* 4.0.0 на телефоне: урок — поверх листа во весь экран, свайп листает;
       кнопки урока и чтения — первой строкой конспекта */
    const bodyLesson = await m.p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      m6Page(''); openTopic('op.optics'); await sleep(200);
      closeSimMobile(); await sleep(100);
      const buttonsOf = !!document.querySelector('#mi-lesson') &&
        getComputedStyle(document.querySelector('#m-calc')).display === 'none' && getComputedStyle(document.querySelector('#m-search')).display !== 'none';
      startLesson(); await sleep(200);
      const el = document.querySelector('#lesson'), b = el.getBoundingClientRect();
      const x = innerWidth / 2, y = innerHeight / 2, fromTop = document.elementFromPoint(x, y);
      // до свайпа: он перерисует слайд, и найденный узел выпадет из документа
      const overTop2 = el.contains(fromTop);
      const to = LESSON.i;
      const t = (type, cx) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), type === 'touchstart'
        ? { touches: [{ clientX: cx, clientY: y }] } : { changedTouches: [{ clientX: cx, clientY: y }] }));
      t('touchstart', 300); t('touchend', 120);
      const r = { buttonsOf, whole: Math.round(b.width) === innerWidth && Math.round(b.height) >= innerHeight - 2,
        overTop: overTop2, swipe: LESSON.i === to + 1 };
      endLesson(); return r;
    });
    ok('телефон: урок из меню во весь экран, свайп листает; в шапке поиск вместо вычислителя', Object.values(bodyLesson).every(x => x === true), bodyLesson);

    /* 6.0.0: экран симуляции по эскизу — шапка [конспект][симуляция ▾][параметры][⋮],
       внизу кнопки; пуск/стоп не сбрасывает время; настройки — только в
       ящике тем (в шапке сцены и в «ещё» их нет); инструменты — сеткой. */
    const screen6 = await m.p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      m6Page(''); closeHome(); openTopic('mech.2d'); openSimMobile(); await sleep(300);
      const isVisibleNow = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; };
      const head = [...document.querySelectorAll('.simhead > *')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map(e => e.id);
      const r = { header_: head.join(','), frame_: getComputedStyle(document.querySelector('#simpick')).borderTopWidth !== '0px',
        noSettings: !isVisibleNow('#m-settings') && !isVisibleNow('#m-cmdk') && !isVisibleNow('#btn-simback') && !isVisibleNow('#d-path') };
      S.playing = true; setPlayIcon(); A().state.t = 1.234;
      document.querySelector('#m6-play').click(); await sleep(50);
      r.stopAt = !S.playing && Math.abs(A().state.t - 1.234) < 1e-9;
      m6Card('tools'); await sleep(80);
      r.toolCount = document.querySelectorAll('#m6card .m6c-grid button').length;
      m6Card(null);
      setMenuTab && openSimMenu(200, 200); setMenuTab('more');
      r.noSettingsInMenu = !isVisibleNow('#mi-prefs');
      document.querySelector('#pop-simmenu').classList.add('hidden');
      return r;
    });
    ok('телефон: шапка по эскизу, рамка у смены симуляции, стоп без сброса, инструменты сеткой, настройки только в ящике',
      /^m6-notes,simpick,m6-params,m-menu$/.test(screen6.header_) && screen6.frame_ && screen6.noSettings && screen6.stopAt &&
      screen6.toolCount >= 8 && screen6.noSettingsInMenu, screen6);

    // 10.2.1: настройки на телефоне в два шага — список разделов с подписями, затем раздел со стрелкой назад
    {
      const n3 = await m.p.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms)), r = {}, isVisibleNow = q => { const e = document.querySelector(q); return !!e && e.offsetParent !== null && e.getBoundingClientRect().width > 0; };
        openPrefs(); await sleep(150);
        const pr = document.getElementById('prefs'), cation = document.querySelector('.prefs-cat');
        r.listOf = pr.dataset.m === 'list' && !isVisibleNow('.prefs-main') && cation.getBoundingClientRect().width > innerWidth * 0.8 && getComputedStyle(cation.querySelector('span')).display !== 'none';
        cation.click(); await sleep(120);
        r.sectionOf = pr.dataset.m === 'main' && isVisibleNow('.prefs-main') && !isVisibleNow('.prefs-side') && isVisibleNow('#prefs-back') && document.querySelector('.prefs-body').getBoundingClientRect().width > innerWidth * 0.9;
        document.getElementById('prefs-back').click(); await sleep(80);
        r.backward = pr.dataset.m === 'list' && isVisibleNow('.prefs-side');
        closePrefs();
        return r;
      });
      ok('телефон: настройки — список разделов во весь экран, раздел во весь экран, стрелка назад', Object.values(n3).every(v => v === true), n3);
    }

    await m.p.close();

    await tablets(b, url, label);
    await restartRun(b, url, label, label === 'исходники');
  }

  await watchdog(b);

  await b.close(); server.close();
  console.log('\n' + (fails.length ? 'ПРОВАЛЕНО: ' + fails.join(' | ') : 'всё прошло'));
  process.exit(fails.length ? 1 : 0);
})();
