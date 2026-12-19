/* Однофайловая читаемая сборка для личного тестирования на телефоне/офлайн.
   В отличие от build.mjs (защищённая dist/ для раздачи ученикам), здесь
   код НЕ обфусцируется — только склеивается в один самодостаточный HTML,
   чтобы избежать проблем с относительными путями (file://, CORS) в
   мобильных браузерах при пересылке через Telegram/почту/облако. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

/* ВЕРСИЯ В ТРЁХ МЕСТАХ. Номер выпуска нужен не только package.json:
   • sw.js кладёт его в имя кэша — по смене имени старый кэш сносится целиком,
     иначе файлы обновляются поодиночке и открытие ловит смесь выпусков;
   • index.html и app.js носят его меткой, и сторож в странице сверяет их
     между собой: разошлись — значит кэш отдал разнородные файлы.
   Проставлять это руками в трёх файлах означает однажды забыть — и забыть
   ровно там, где ошибка не видна до выпуска. Поэтому сборка вписывает сама. */
function stampVersion(){
  const v = JSON.parse(read('package.json')).version;
  const edits = [
    ['sw.js',       /const VERSION = '[^']*';/,                  `const VERSION = '${v}';`],
    ['index.html',  /<meta name="physim-build" content="[^"]*">/, `<meta name="physim-build" content="${v}">`],
    ['js/app.js',   /window\.PHYSIM_BUILD = '[^']*';/,           `window.PHYSIM_BUILD = '${v}';`],
  ];
  for(const [file, whatIs, than] of edits){
    const wasBefore = read(file);
    if(!whatIs.test(wasBefore)) throw new Error(`в ${file} не найдена метка версии — сборка не может её проставить`);
    const became_ = wasBefore.replace(whatIs, than);
    if(became_ !== wasBefore) writeFileSync(join(root, file), became_);
  }
  return v;
}
const VERSION = stampVersion();

/* KaTeX встраиваем целиком, вместе со шрифтами: в один файл нельзя положить
   папку fonts/, а без шрифтов формулы съезжают (браузер подставляет свой
   шрифт с другими метриками). 20 файлов .woff2 в base64 — около 400 КБ. */
function katexCssInlined(){
  return read('vendor/katex/katex.min.css').replace(
    /url\(fonts\/([A-Za-z0-9_\-]+\.woff2)\)/g,
    (_, f) => `url(data:font/woff2;base64,${readFileSync(join(root,'vendor/katex/fonts',f)).toString('base64')})`
  );
}

/* Список файлов берём ПРЯМО из index.html и в том же порядке. Раньше он был
   выписан здесь руками, и новый файл симуляций попадал в обычную версию, но
   не в сборку — расхождение обнаруживалось только по числу симуляций. */
function jsFilesFromHtml(html){
  const out=[]; const re=/<script[^>]*\ssrc="((?:js\/)[^"]+)"/gi; let m;
  while((m=re.exec(html))) out.push(m[1]);
  if(!out.length) throw new Error('в index.html не найдено ни одного <script src="js/...">');
  return out;
}
/* ---------------- Проверка учебного контента перед сборкой ----------------
   Символ «<» внутри формулы браузер принимает за начало тега и проглатывает
   ближайший закрывающий тег — из-за этого половина главы однажды уехала
   внутрь <div class="callout"> и стала серой. Ошибка не видна ни в syntax
   check, ни в тестах физики, поэтому проверяем её здесь и роняем сборку. */
function checkContentEscaping(topicsSrc){
  const TAGS='div|p|ul|ol|li|strong|em|h2|h3|span|br|sup|sub|code|kbd|b|i|article|table|tr|td|th';
  const bad=new RegExp('<(?!\\/?(?:'+TAGS+')[\\s>/])','g');
  const hits=[];
  // все $...$ в js/topics/*.js — формулы KaTeX
  const re=/\$([^$\n]*)\$/g; let m;
  while((m=re.exec(topicsSrc))){
    if(m[1].includes('<'))
      hits.push('неэкранированный «<» в формуле: ' + m[0].slice(0,60));
  }
  if(hits.length){
    console.error('\nСБОРКА ОСТАНОВЛЕНА — в учебном контенте есть «<», ломающий разметку:');
    hits.slice(0,10).forEach(h=>console.error('  • '+h));
    if(hits.length>10) console.error('  … и ещё '+(hits.length-10));
    console.error('Замените «<» на «&lt;» — KaTeX получит его обратно как «<».\n');
    process.exit(1);
  }
  void bad;
}

/* ---------------- Одиночный слеш в формуле ----------------
   Второй способ незаметно испортить формулу: написать в шаблонной строке
   `$\dfrac{a}{b}$` с ОДНИМ слешем. JS съедает его до KaTeX: \dfrac → dfrac
   (набор курсивных букв), \varepsilon → arepsilon, а \v, \b, \t вообще
   становятся управляющими символами. KaTeX при этом чаще всего не падает —
   он честно рисует буквы, — поэтому ошибка живёт до первой жалобы на
   «текст не отрендерился». Так уехали блоки «Главное» и «Покрутите сами».

   Проверяем ИСХОДНЫЙ текст, а не значение строки: внутри $…$ каждый слеш
   обязан быть удвоен. Экранирование кавычек (\' \" \`) разрешено — это
   синтаксис самой строки, а не формулы. */
function checkSingleBackslash(topicsSrc){
  const hits=[];
  const re=/\$([^$\n]*)\$/g; let m;
  while((m=re.exec(topicsSrc))){
    const remainder=m[1].replace(/\\\\/g,'').replace(/\\['"`]/g,'');
    if(remainder.includes('\\')) hits.push(m[0].slice(0,70));
  }
  if(hits.length){
    console.error('\nСБОРКА ОСТАНОВЛЕНА — в формуле одиночный обратный слеш:');
    hits.slice(0,10).forEach(h=>console.error('  • '+h));
    if(hits.length>10) console.error('  … и ещё '+(hits.length-10));
    console.error('Внутри строки слеш надо удваивать: \\\\dfrac, \\\\varepsilon.\n');
    process.exit(1);
  }
}

const JS_FILES = jsFilesFromHtml(read('index.html'));
// Статьи о приёмах выводов (js/ops.js) — такой же учебный текст с формулами.
for (const f of [...JS_FILES.filter(f => f.startsWith('js/topics/')), 'js/ops.js']) {
  checkContentEscaping(read(f));
  checkSingleBackslash(read(f));
}
const bundle = JS_FILES.map((f) => read(f)).join('\n;\n').replace(/<\/script>/gi, '<\\/script>');
/* Свои шрифты (5.0.0) — туда же, в base64: в одном файле папки vendor/fonts нет. */
const inlineFonts = (t) => t.replace(/url\(\.\.\/vendor\/fonts\/([A-Za-z0-9_\-]+\.woff2)\)/g,
  (_, f) => `url(data:font/woff2;base64,${readFileSync(join(root,'vendor/fonts',f)).toString('base64')})`);
const css = inlineFonts(read('css/style.css'));
const sketchCss = inlineFonts(read('css/sketch.css'));

let html = read('index.html');
/* replace() ВАЖНО: заменяем через функцию, а не строку — у строки-замены
   в String.replace есть спецсимволы ($$, $&, $` и т.п.), а бандл содержит
   буквальные '$$' (KaTeX-делимитер формул); строкой-заменой это бы обрезало. */
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => `<style>${css}</style>`);
html = html.replace('<link rel="stylesheet" href="css/sketch.css">', () => `<style>${sketchCss}</style>`);
// KaTeX: <link> и два <script> заменяем встроенными
html = html.replace('<link rel="stylesheet" href="vendor/katex/katex.min.css">',
  () => `<style>${katexCssInlined()}</style>`);
html = html.replace(/[\t ]*<script defer src="vendor\/katex\/([^"]+)"><\/script>\r?\n?/g,
  (_, f) => `<script>${read('vendor/katex/'+f).replace(/<\/script>/gi,'<\\/script>')}</script>\n`);
html = html.replace(/[\t ]*<script defer src="js\/[^"]+"><\/script>\r?\n?/g, '');
/* ВАЖНО: атрибут defer у ИНЛАЙН-скрипта (без src) браузер игнорирует —
   такой script выполняется сразу при парсинге. Поставленный в <head>, он
   бы упал на document.querySelector('#scene') === null, потому что body
   ещё не разобран. Поэтому вставляем перед </body>, а не в <head>. */
html = html.replace('</body>', () => `<script>${bundle}</script>\n</body>`);

writeFileSync(join(root, 'phy-sim-standalone.html'), html);
console.log('Готово: phy-sim-standalone.html', (Buffer.byteLength(html) / 1024 | 0) + ' КБ');
