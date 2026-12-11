/* Проверка вычислителя (js/calc.js) — без браузера.

   1. Счёт с единицами: переводы, производные единицы, приставки, ошибки
      размерности с понятным текстом.
   2. Погрешность: сверка с формулой распространения и с корреляцией —
      (x ± 1) − x обязано давать 0 ± 0, а два независимых измерения — √2.
   3. Формулы курса: сколько разбирается, и что формулы с производными
      не разбираются (d·x/(d·t) «сократилось» бы в x/t).
   4. Сквозная сверка решателя: каждую разобранную формулу решаем
      относительно каждой её величины при случайных значениях остальных,
      подставляем ответ обратно — равенство обязано выполниться. Это
      проверяет и выражение неизвестного, и численный поиск корней.

   Запуск:  npm run calc
*/
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readIt = p => readFileSync(join(ROOT, p), 'utf8');
const topicsSource = () => [...readIt('index.html').matchAll(/src="(js\/topics\/[^"]+)"/g)].map(m => readIt(m[1])).join('\n;\n');
const B_ = new Function(readIt('js/calc.js') + ';return CALC;')();
globalThis.document = { querySelector: () => null };
const { ALL } = new Function(readIt('js/core.js') + topicsSource() + '; return {ALL};')();

const problemsOf = [];
const ok = (name_, cond_, info) => {
  console.log((cond_ ? '  ok   ' : '  FAIL ') + name_ + (info === undefined ? '' : '  ' + JSON.stringify(info)));
  if (!cond_) problemsOf.push(name_);
};
const count_ = s => { try { return B_.countUp(s); } catch (e) { return { error: e.message }; } };

/* ---------------- 1. единицы ---------------- */
{
  const cases = [
    ['72 км/ч в м/с', '20 м/с'],
    ['0,5 · 2 кг · (3 м/с)²', '9 Дж'],
    ['9,8 м/с² · 2 с', '19,6 м/с'],
    ['1 кДж в Дж', '1000 Дж'],
    ['101 325 Па в атм', '1 атм'],
    ['h c / (500 нм) в эВ', '2,48 эВ'],
    ['m_e c^2 в МэВ', '0,511 МэВ'],
    ['kB · 300 К в эВ', '0,02585 эВ'],
    ['sin(30°)', '0,5'],
    ['1500 об/мин в рад/с', '157,1 рад/с'],
    ['√(2 g · 10 м)', '14 м/с'],
    ['NA kB', '8,314 Дж/(моль·К)'],
    ['5 мкФ', '5·10⁻⁶ Ф'],
  ];
  const badly = cases.map(([s, expected]) => [s, count_(s).text_ || count_(s).error, expected]).filter(([, was, expected]) => was !== expected);
  ok('единицы, переводы и постоянные', badly.length === 0, badly);

  const errors = [
    ['2 м + 3 с', /одинаковое/],
    ['ln(5 м)', /безразмерного/],
    ['2 м в с', /разная размерность/],
    ['2 м2', /м²/],
    ['log(2)', /ln .* lg/],
    ['x', /неизвестное обозначение/],
  ];
  const no = errors.map(([s, re]) => [s, count_(s).error || 'без ошибки']).filter(([s, e], k) => !errors[k][1].test(e));
  ok('ошибки размерности названы по-человечески', no.length === 0, no);

  const rr1 = count_('Н = кг·м/с²'), rr2 = count_('Дж = Н');
  ok('проверка размерности равенства', rr1.converges === true && rr2.converges === false && /м/.test(rr2.diffOf), { rr1: rr1.text_, rr2: rr2.text_ });
  const s = count_('sin 30');
  ok('sin без градусов предупреждает о радианах', s.notesList && s.notesList.some(z => /радиан/.test(z)), s.notesList);
}

/* ---------------- 2. погрешность ---------------- */
{
  const a = count_('(2,5 ± 0,1) м / (3,0 ± 0,2) с');
  const σ = (2.5 / 3) * Math.sqrt(Math.pow(0.1 / 2.5, 2) + Math.pow(0.2 / 3, 2));
  ok('деление: σ по формуле распространения', Math.abs(a.σ - σ) < 1e-12 && a.text_ === '0,83 ± 0,06 м/с', { σ: a.σ, expected: σ, text_: a.text_ });
  const b = count_('3 кг ± 2 %');
  ok('относительная погрешность и значащие нули', b.text_ === '3,00 ± 0,06 кг', b.text_);
  const c = count_('(10 ± 1) м − (10 ± 1) м');
  ok('два независимых измерения: погрешность √2', Math.abs(c.σ - Math.SQRT2) < 1e-12, c.σ);
  // одна и та же величина дважды — через переменную: коррелированы
  const env = B_.environment();
  const x = B_.quantity('10 ± 1 м', env);
  env.perUnit = { x };
  const d = B_.formatOut(B_.evalNode(B_.parseText('x - x'), env), env);
  ok('одна величина минус она же: 0 ± 0', d.σ === 0 && d.v === 0, d.text_);
  const e = count_('((2,0 ± 0,1) м) ^ 2');
  ok('степень: σ(x²) = 2x·σ', Math.abs(e.σ - 0.4) < 1e-12, e.text_);
}

/* ---------------- 3. формулы курса ---------------- */
let formulaCount = 0, parsed = 0;
const equalities = [];
{
  const derivatives = [];
  for (const t of ALL) for (const f of t.formulas || []) {
    formulaCount++;
    try {
      const eqs = B_.fromTeX(f.tex); parsed++;
      for (const eq of eqs) equalities.push({ topic_: t.id, tex: f.tex, eq });
      // d·x/(d·t) в разобранном — значит производная прошла как произведение
      for (const eq of eqs) if (/\\dfrac\{d [^{}]*\}\{d /.test(B_.toTeX(eq))) derivatives.push(f.tex);
    } catch (e) { /* нерешаемая — это нормально */ }
  }
  ok(`формулы курса разбираются: ${parsed} из ${formulaCount}`, parsed >= 180, { parsed, formulaCount });
  ok('формулы с производными не выдаются за произведение', derivatives.length === 0, derivatives.slice(0, 3));
}

/* ---------------- 4. сквозная сверка решателя ---------------- */
{
  let caseCount = 0, expressed = 0, numerically = 0, noSolution = 0;
  const fail = [];
  let seedOf = 12345;
  const rand = () => { seedOf = (seedOf * 16807) % 2147483647; return seedOf / 2147483647; };
  for (const { topic_: topic_, eq } of equalities) {
    const perUnit = B_.variables(eq);
    for (const x of perUnit) {
      caseCount++;
      const inputs = {};
      for (const p2 of perUnit) if (p2 !== x) inputs[p2] = String(+(0.2 + 0.6 * rand()).toFixed(4));
      let r;
      try { r = B_.solveFor(eq, x, inputs); }
      catch (e) { if (/нет решения|за пределы|отрицательного|больше 1|деление на ноль/.test(e.message)) { noSolution++; continue; } fail.push(`${topic_} ${x}: ${e.message}`); continue; }
      if (r.way === 'выражено') expressed++; else numerically++;
      // подставляем обратно
      const env = B_.environment();
      const value = {};
      for (const p2 of perUnit) value[p2] = p2 === x ? { v: r.answer.siv, d: r.answer.d, g: {} } : B_.quantity(inputs[p2], env);
      env.perUnit = value;
      const leftOf = B_.evalNode(eq.a, env).v, rightOf = B_.evalNode(eq.b, env).v;
      // значения порядка единицы: «0 = 10⁻¹⁷» — равенство, а не невязка
      const diffs = Math.abs(leftOf - rightOf) / Math.max(Math.abs(leftOf), Math.abs(rightOf), 1e-9);
      if (!(diffs < 1e-6)) fail.push(`${topic_} ${x}: ${B_.toTeX(eq)} → ${r.answer.text_}, невязка ${diffs.toExponential(1)}`);
    }
  }
  ok(`решатель: ответ удовлетворяет формуле (${caseCount} случаев: выражено ${expressed}, численно ${numerically}, без решения ${noSolution})`,
    fail.length === 0 && noSolution < caseCount * 0.1, fail.slice(0, 6));
}

/* ---------------- 5. размерность неизвестного ---------------- */
{
  const [eq] = B_.fromTeX('T=2\\pi\\sqrt{\\dfrac{L}{g}}');
  const T = B_.solveFor(eq, 'T', { L: '1 м', g: '9,8 м/с²' });
  const g = B_.solveFor(eq, 'g', { T: '(2,00 ± 0,01) с', L: '(1,000 ± 0,005) м' });
  ok('маятник: период в секундах, g с погрешностью в м/с²',
    T.answer.text_ === '2,007 с' && g.answer.text_ === '9,87 ± 0,11 м/с²' && g.way === 'выражено' &&
    g.tex === 'g=\\dfrac{4 \\pi^{2} L}{T^{2}}', { T: T.answer.text_, g: g.answer.text_, tex: g.tex });
  const [path_] = B_.fromTeX('x=x_0+v_0t+\\tfrac12at^2');
  const t = B_.solveFor(path_, 't', { x: '10 м', 'x_{0}': '0 м', 'v_{0}': '0 м/с', a: '9,8 м/с²' });
  ok('время падения с 10 м находится численно и в секундах', t.way === 'численно' && t.answer.text_ === '1,429 с', t.answer.text_);
  let error = '';
  try { B_.solveFor(path_, 't', { x: '10 м', 'x_{0}': '0 м', 'v_{0}': '0 м/с', a: '9,8 м/с' }); } catch (e) { error = e.message; }
  ok('несогласованные единицы в формуле — ошибка размерности', /размерност/.test(error), error);
}

/* ---------------- 6. ответы задач с единицами ---------------- */
{
  // каждая единица задач курса должна разбираться, кроме логарифмических
  const unitsOf = new Set();
  for (const t of ALL) for (const pr of t.problems || []) unitsOf.add(pr.unit || '');
  const not_ = [...unitsOf].filter(u => u !== 'дБ' && B_.problemAnswer('1 ' + (u.replace(/^×\s*/, '') || ''), u).error);
  ok(`единицы ответов всех ${unitsOf.size} видов разбираются (кроме дБ)`, not_.length === 0, not_);
  const a2 = B_.problemAnswer('2,5 мДж', 'мкДж'), b2 = B_.problemAnswer('3 Н', 'Дж'), v2 = B_.problemAnswer('42', 'м/с'),
    g2 = B_.problemAnswer('30°', '°'), d2 = B_.problemAnswer('400 км', '×10³ км'), e2 = B_.problemAnswer('25 %', '%');
  ok('ответ с единицами переводится в единицы задачи',
    Math.abs(a2.u - 2500) < 1e-9 && v2.u === 42 && Math.abs(g2.u - 30) < 1e-9 && Math.abs(d2.u - 0.4) < 1e-12 && Math.abs(e2.u - 25) < 1e-9,
    { aa_: a2.u, vOf: v2.u, g: g2.u, d: d2.u, ee_: e2.u });
  ok('не та размерность в ответе названа и объяснена',
    b2.dimensionOf && b2.needed_ === 'Дж' && b2.exists === 'Н' && /не хватает множителя «м»/.test(b2.hintText), b2);
}

console.log(problemsOf.length ? `\nвычислитель: провалов ${problemsOf.length}` : '\nвычислитель сходится');
process.exit(problemsOf.length ? 1 : 0);
