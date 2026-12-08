/* Аудит ответов к задачам.
   ========================
   Ответы к 380 задачам не записаны числом — они вычисляются из текущих
   параметров симуляции. Это и есть главная ценность пособия (у соседа по
   парте другие числа), и главный риск: ошибку в такой формуле глазами не
   увидишь, а проверить её можно только прогоном.

   Что проверяется по каждой задаче:

     1) задача заполнена: есть условие, единица, уровень, существующая
        симуляция и answer-функция;
     2) answer не падает ни на умолчаниях, ни на 40 случайных наборах
        параметров из объявленных диапазонов;
     3) ответ — число, а не строка или undefined;
     4) ответ достижим: хотя бы на одном наборе получается конечное число.
        Задача, всегда дающая NaN, не решается вовсе;
     5) ответ не совпадает с показанием на экране: иначе задача решается
        чтением панели показателей, а не физикой.

   Отдельно, уже не ошибками, а сводкой для глаз:

     • ответ, не зависящий от параметров, — у соседа по парте будет тот же.
       Это бывает намеренно (работа силы натяжения ровно ноль; числа заданы
       прямо в условии), поэтому список печатается, но прогон не валит;
     • ответ, не определённый при некоторых допустимых параметрах. Тоже
       бывает верным: при коэффициенте восстановления 1 путь и правда
       бесконечен. Полезно знать, где ученик увидит прочерк.

   Порог «слишком большого числа» намеренно убран: при сильном затухании
   амплитуда честно падает в 10¹² раз, и всякая граница ловила бы физику,
   а не ошибки.

   Запуск:  npm i -D playwright && npm run audit
*/
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript',
               '.woff2':'font/woff2', '.woff':'font/woff' };
const server = createServer(async (q, s) => {
  try {
    const p = join(ROOT, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
    s.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    s.end(await readFile(p));
  } catch { s.writeHead(404); s.end(); }
});

const PORT = 8981;
const SAMPLES = 40;          // наборов параметров на задачу
const READOUT_TOL = 1e-9;    // относительная близость к показанию на экране

await new Promise(r => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));
await page.goto(`http://localhost:${PORT}/`);
await page.waitForSelector('#splash', { state: 'detached', timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);

const report = await page.evaluate(({ SAMPLES, READOUT_TOL }) => {
  /* Детерминированный генератор: прогон должен быть воспроизводимым, иначе
     «иногда падает» невозможно расследовать. */
  let seed = 20260729;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

  const problems = [];
  for (const t of ALL) for (const [i, pr] of (t.problems || []).entries())
    problems.push({ topic: t.id, idx: i, pr });

  const issues = { emptyOnes:[], noSimulation:[], fall:[], nonNumber:[],
                   alwaysNaN:[], fromScreen:[], fromScreenL1:[], foreignKey:[], deadBranch:[],
                   unitsOf:[], constants:[], noAnswer:[] };

  // случайный набор параметров в объявленных границах
  const sample = def => {
    const p = {};
    for (const q of def.params) {
      if (q.type === 'group') continue;
      if (q.type === 'select') {
        const o = q.options || [];
        p[q.key] = o.length ? o[Math.floor(rnd() * o.length)].v : q.default;
      } else if (q.type === 'toggle' || typeof q.default === 'boolean') {
        p[q.key] = rnd() < 0.5;
      } else if (typeof q.min === 'number' && typeof q.max === 'number') {
        const v = q.min + rnd() * (q.max - q.min);
        p[q.key] = q.step ? Math.round(v / q.step) * q.step : v;
      } else p[q.key] = q.default;
    }
    return p;
  };
  const defaults = def => {
    const p = {};
    for (const q of def.params) if (q.type !== 'group') p[q.key] = q.default;
    return p;
  };

  for (const { topic, idx, pr } of problems) {
    const where = `${topic}#${idx + 1}`;

    /* unit:'' — законно: у безразмерного коэффициента единицы нет. Требуем
       только, чтобы поле было строкой, а не забытым undefined. */
    if (!pr.statement || typeof pr.unit !== 'string' || !pr.level) { issues.emptyOnes.push(where); continue; }
    const def = SIMS[pr.sim];
    if (!def) { issues.noSimulation.push(`${where} → ${pr.sim}`); continue; }
    if (typeof pr.answer !== 'function') { issues.emptyOnes.push(where + ' (нет answer)'); continue; }

    const valuesOf = [];
    let fell = null, nonNumber = false, undefinedCount = 0;

    const presets_ = [defaults(def)];
    /* 9.2: у задачи может быть свой набор условия (pr.setup) — его собирает
       кнопка «Собрать в модели». Это самый законный набор из всех: на нём
       задача и должна решаться, поэтому он идёт сразу после умолчаний. */
    if (pr.setup) presets_.push(Object.assign(defaults(def), pr.setup));
    for (let k = 0; k < SAMPLES; k++) presets_.push(sample(def));

    for (const p of presets_) {
      let v;
      try { v = pr.answer(p); }
      catch (e) { fell = e.message; break; }
      if (typeof v !== 'number') { nonNumber = true; break; }
      // NaN и ±Infinity — законные ответы «события не будет» и «бесконечно»;
      // приложение показывает и то, и другое прочерком
      if (Number.isFinite(v)) valuesOf.push(v); else undefinedCount++;
    }

    if (fell)      { issues.fall.push(`${where}: ${fell}`); continue; }
    if (nonNumber)   { issues.nonNumber.push(where); continue; }
    if (!valuesOf.length) { issues.alwaysNaN.push(where); continue; }
    if (undefinedCount)
      issues.noAnswer.push(`${where}: прочерк на ${undefinedCount} из ${presets_.length} наборов`);

    /* Читает ли answer параметр, которого у симуляции нет? Такой ключ даёт
       undefined, и формула тихо считает мусор. Ловушка Proxy показывает
       ровно те обращения, что были. */
    const declared = new Set(def.params.filter(q => q.type !== 'group').map(q => q.key));
    const read = new Set();
    try {
      pr.answer(new Proxy(defaults(def), {
        get(t, k) { if (typeof k === 'string') read.add(k); return t[k]; } }));
    } catch (_) {}
    const foreign = [...read].filter(k => !declared.has(k) &&
      !['toString','valueOf','then','constructor'].includes(k));
    if (foreign.length) issues.foreignKey.push(`${where}: ${foreign.join(', ')}`);

    /* МЁРТВАЯ ВЕТКА. Ответ сравнивает параметр-переключатель со строкой, которой
       нет среди его значений: ветка недостижима, и для соответствующего варианта
       выдаётся ответ от другого. Так задача про линзу считала рассеивающую
       собирающей, потому что в симуляции значение 'div', а в ответе 'diverging'. */
    {
      const permitted = new Set();
      for (const q of def.params || []) for (const o of q.options || []) permitted.add(o.v);
      const src = pr.answer.toString();
      for (const m of new Set([...src.matchAll(/(['"])([A-Za-z][A-Za-z0-9_]*)\1/g)].map(x => x[2])))
        if (!permitted.has(m)) issues.deadBranch.push(`${where}: сравнение с «${m}», а у симуляции значения [${[...permitted].join(', ')}]`);
    }

    /* ЕДИНИЦЫ. Если ответ пропорционален ровно одному параметру с коэффициентом-
       числом, то его единица обязана быть согласована с единицей параметра.
       Расхождение бывает и законным (энергия связи = 8,8 МэВ · A), поэтому это
       сводка для сверки глазами, а не ошибка. Именно так нашлись «мкс» вместо
       «мс» у τ = RC и «см» вместо «м» у линзы. */
    {
      const def0 = defaults(def);
      const unitsOf = {};
      for (const q of def.params) if (q.type !== 'group') unitsOf[q.key] = q.unit || '';
      const own = [...read].filter(k => declared.has(k) && typeof def0[k] === 'number');
      if (own.length === 1) {
        const k = own[0];
        try {
          const a = pr.answer(def0);
          const p2 = { ...def0 }; p2[k] = def0[k] * 2;
          const bq = pr.answer(p2);
          if (Number.isFinite(a) && Number.isFinite(bq) && a !== 0 && Math.abs(bq / a - 2) < 1e-9) {
            const unitOf_ = unitsOf[k] || '—';
            if (unitOf_ !== (pr.unit || '—'))
              issues.unitsOf.push(`${where}: ответ = ${(a / def0[k]).toPrecision(4)} · ${k} [${unitOf_}], а единица задачи «${pr.unit}»`);
          }
        } catch (_) {}
      }
    }

    const uniqueOnes = new Set(valuesOf.map(v => v.toPrecision(9)));
    if (uniqueOnes.size === 1 && valuesOf.length > 3)
      issues.constants.push(`${where} = ${valuesOf[0]} ${pr.unit}`);

    /* Совпадает ли ответ с числом, которое и так видно на экране? Тогда
       задача решается чтением панели, а не физикой.

       ВАЖНО: показание — это МАССИВ [подпись, значение, единица], а не
       объект. Проверка сначала смотрела r.v и r.k, которых не существует,
       поэтому условие никогда не выполнялось и «0 совпадений» ничего не
       означал. Совпадение считаем подозрительным только если оно держится
       на ВСЕХ наборах параметров: разовое совпадение чисел — случайность. */
    if (def.readouts) {
      try {
        // 12 наборов, а не 6: на шести у задачи с ответом из малых целых чисел совпадение
        // с показанием случается само собой (7.0: число неспаренных электронов)
        const presetsForScreen = [defaults(def), ...presets_.slice(1, 12)];
        let caption_ = null, matchedEverywhere = true, comparisonCount = 0, step_ = 0;
        for (const p of presetsForScreen) {
          const reference = pr.answer(p);
          if (!Number.isFinite(reference) || reference === 0) continue;
          /* Каждый набор прогоняем РАЗНОЕ время. Иначе показание «t» у всех
             наборов одинаково (ровно 1 с), и любая задача с постоянным
             ответом 1 «совпадает с часами» — ложная тревога. */
          const frameCount = 90 + 37 * (step_++);
          let st = def.init(p);
          for (let i = 0; i < frameCount; i++) def.step(st, 1 / 120, p);
          const rs = def.readouts(st, p) || [];
          let foundIt = null;
          for (const r of rs) {
            const [subOf, value] = Array.isArray(r) ? r : [r.label, r.v];
            if (typeof value !== 'number' || !Number.isFinite(value)) continue;
            if (Math.abs(value - reference) <= Math.abs(reference) * READOUT_TOL) { foundIt = subOf; break; }
          }
          comparisonCount++;
          if (!foundIt || (caption_ && foundIt !== caption_)) { matchedEverywhere = false; break; }
          caption_ = foundIt;
        }
        /* Задачи уровня 1 — «оглядеться»: они и должны решаться сверкой с
           панелью, там смысл в том, чтобы найти нужную величину среди прочих.
           Дефект — это когда с панели списывается задача уровня 2 и выше. */
        if (matchedEverywhere && comparisonCount >= 3 && caption_) {
          const line__ = `${where}: совпадает с показанием «${caption_}» на всех наборах`;
          (pr.level <= 1 ? issues.fromScreenL1 : issues.fromScreen).push(line__);
        }
      } catch (_) { /* показания могут требовать холста — не повод падать */ }
    }
  }

  return { всего: problems.length, issues };
}, { SAMPLES, READOUT_TOL });

await browser.close();
server.close();

/* ---------- отчёт ---------- */
const LABELS = {
  emptyOnes:        'Не заполнены (условие, единица, уровень или answer)',
  noSimulation:  'Ссылаются на несуществующую симуляцию',
  fall:        'answer падает с исключением',
  nonNumber:       'answer возвращает не число',
  alwaysNaN:     'Ответ никогда не определён — задача нерешаема',
  fromScreen:       'Ответ уровня 2+ совпадает с показанием на экране',
  fromScreenL1:    'Ответ уровня 1 совпадает с показанием (так и задумано)',
  foreignKey:     'answer читает параметр, которого у симуляции нет',
  deadBranch:  'answer сравнивает переключатель с несуществующим значением',
  unitsOf:       'Ответ пропорционален одному параметру — сверьте единицы',
  constants:    'Ответ не зависит от параметров (у всех учеников одинаков)',
  noAnswer:     'Ответ не определён при некоторых допустимых параметрах',
};
/* Мягкие категории — не дефекты, а сводка: постоянный ответ, прочерк при
   крайних параметрах и списываемая с панели задача уровня 1 бывают
   правильными по замыслу. Печатаем, но прогон не валим. */
const SOFT = new Set(['constants', 'noAnswer', 'fromScreenL1', 'unitsOf']);

console.log(`Проверено задач: ${report.всего}\n`);
let hard = 0, softCount = 0;
for (const [k, list] of Object.entries(report.issues)) {
  if (!list.length) { console.log(`  ok   ${LABELS[k]}: 0`); continue; }
  const soft = SOFT.has(k);
  soft ? (softCount += list.length) : (hard += list.length);
  console.log(`  ${soft ? 'ВНИМ ' : 'ОШИБ '} ${LABELS[k]}: ${list.length}`);
  for (const s of list.slice(0, 12)) console.log(`         · ${s}`);
  if (list.length > 12) console.log(`         … и ещё ${list.length - 12}`);
}
if (pageErrors.length) { hard += pageErrors.length; console.log('\nОшибки страницы:', pageErrors.slice(0, 5)); }

console.log(hard ? `\nОШИБОК: ${hard}` : `\nошибок нет${softCount ? `, предупреждений ${softCount}` : ''}`);
process.exit(hard ? 1 : 0);
