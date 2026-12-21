/* Проверка связей «производная — интеграл» между графиками симуляций.
   ====================================================================
   В 1.9.0 у графика может стоять пометка наклон: i — «этот график есть
   производная графика i по времени» (со знаком знак: −1 для ЭДС = −dΦ/dt).
   По ней приложение сверяет наклон касательной с соседним графиком и
   площадь под кривой — с изменением величины. Если пометка неверна,
   ученик увидит «расхождение» там, где физика права, — или, хуже,
   «совпадает» там, где связи нет. Поэтому здесь:

   1. пометки корректны: индекс существует, ряды соответствуют, а единицы
      согласованы по размерности — [график i] / с = [график j];
   2. связь выполняется численно: прогоняем симуляцию шагом DT, пишем
      историю так же, как приложение (каждые 6 шагов), и сравниваем
      центральную разность графика i с графиком j (в СИ, со знаком).
      Допуск 5 %: это средняя ошибка за 4 с, у гладких моделей она
      меньше 1 %, у ЭДС с током через сопротивление — около 4 %.

   Запуск:  npm run graphs   (без браузера)
*/
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readIt = p => readFileSync(join(ROOT, p), 'utf8');
globalThis.document = { querySelector: () => null };
const { SIMS, DT } = new Function(readIt('js/core.js') + ';return {SIMS, DT: typeof DT!=="undefined"?DT:1/240};')();
globalThis.SIMS = SIMS;
// сцены записывают ряд для поля тетради через NB.rec
globalThis.NB = new Function(readIt('js/notebook.js') + ';return NB;')();
for (const f of readdirSync(join(ROOT, 'js/sims')).filter(f => f.endsWith('.js')).sort())
  new Function(readIt('js/sims/' + f))();
const B_ = new Function(readIt('js/calc.js') + ';return CALC;')();

const problemsOf = [];
const ok = (name_, cond_, info) => {
  console.log((cond_ ? '  ok   ' : '  FAIL ') + name_ + (info === undefined ? '' : '  ' + JSON.stringify(info)));
  if (!cond_) problemsOf.push(name_);
};
const unitOf_ = u => (u ? B_.countUp('1 ' + u) : { siv: 1, d: [0, 0, 0, 0, 0, 0] });

const links = [];
for (const [id, d] of Object.entries(SIMS)) (d.graphs || []).forEach((g, j) => {
  if (g.slope_ !== undefined) links.push({ id, d, j, i: g.slope_, signOf: g.signOf || 1 });
});
ok(`пометок «наклон» найдено: ${links.length}`, links.length >= 14, links.map(s => s.id + ':' + s.j + '←' + s.i));

/* ---------------- 1. пометки корректны ---------------- */
{
  const badly = [];
  for (const { id, d, i, j, signOf } of links) {
    const gi = d.graphs[i], gj = d.graphs[j];
    if (!gi || i === j) { badly.push(`${id}: наклон ${i} — нет такого графика`); continue; }
    if (signOf !== 1 && signOf !== -1) badly.push(`${id}: знак ${signOf}`);
    const ni = (gi.series || [1]).length, nj = (gj.series || [1]).length;
    if (ni !== nj) badly.push(`${id}: рядов ${nj} против ${ni}`);
    let ui, uj;
    try { ui = unitOf_(gi.unit); uj = unitOf_(gj.unit); } catch (e) { badly.push(`${id}: единица не разбирается — ${e.message}`); continue; }
    const needed = ui.d.slice(); needed[2] -= 1;                // [i]/с
    if (!B_.dEqual(needed, uj.d)) badly.push(`${id}: «${gi.unit}»/с ≠ «${gj.unit}»`);
  }
  ok('пометки: график существует, ряды и размерности сходятся', badly.length === 0, badly);
}

/* ---------------- 2. связь выполняется численно ---------------- */
{
  const badly = [], totalOf = [];
  for (const { id, d, i, j, signOf } of links) {
    const p = {};
    for (const q of d.params || []) if (q.key) p[q.key] = q.default;
    const s = d.init(p), H = [];
    for (let k = 0; k < 4 / DT; k++) {
      d.step(s, DT, p);
      if ((k + 1) % 6 === 0) H.push({ t: s.t, v: d.graphs.map(g => g.get(s, p)) });
      if (s.__stop) break;
    }
    const fi = unitOf_(d.graphs[i].unit).siv, fj = unitOf_(d.graphs[j].unit).siv;
    let error = 0, scaleOf = 0, n = 0;
    for (let k = 1; k < H.length - 1; k++) for (const row of [0, 1]) {
      const a = H[k - 1].v[i][row], b = H[k + 1].v[i][row], y = H[k].v[j][row];
      if (a == null || b == null || y == null || !isFinite(a + b + y)) continue;
      const slope_ = (b - a) / (H[k + 1].t - H[k - 1].t) * fi * signOf;
      error += Math.abs(slope_ - y * fj); scaleOf += Math.abs(y * fj); n++;
    }
    const relOf = scaleOf > 0 ? error / scaleOf : NaN;
    totalOf.push(`${id}:${j}←${i} ${(relOf * 100).toFixed(2)}%`);
    if (!(n >= 50 && relOf < 0.05)) badly.push(`${id}: «${d.graphs[j].label}» ≠ d/dt «${d.graphs[i].label}» — ${n} точек, ошибка ${(relOf * 100).toFixed(1)} %`);
  }
  ok('наклон графика i совпадает с графиком j (средняя ошибка < 5 %)', badly.length === 0, badly.length ? badly : totalOf);
}

console.log(problemsOf.length ? `\nграфики: провалов ${problemsOf.length}` : '\nсвязи графиков сходятся');
process.exit(problemsOf.length ? 1 : 0);
