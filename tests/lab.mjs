/* Лаборатория (3.0.0): метод наименьших квадратов и оформление погрешностей.
   Запуск: node tests/lab.mjs (входит в npm test). Без браузера: чистые
   функции из js/lab.js выполняются с заглушками страницы. */
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const L_ = new Function(readFileSync(join(ROOT, 'js/lab.js'), 'utf8') +
  ';return {labLSQ, labNoise, labWithErr, labNumber, LAB_TRANSFORMS};')();

const problemsOf = [];
const ok = (name_, cond_, info) => {
  console.log((cond_ ? '  ok   ' : '  FAIL ') + name_ + (info === undefined ? '' : '  ' + JSON.stringify(info)));
  if (!cond_) problemsOf.push(name_);
};
const near = (a, b, d) => Math.abs(a - b) <= d;

// 1. точная прямая восстанавливается точно
{
  const xs = [1, 2, 3, 4, 5], ys = xs.map(x => 2.5 * x - 1);
  const m = L_.labLSQ(xs, ys, false);
  ok('точная прямая: a = 2,5, b = −1, R² = 1, погрешности нулевые',
    near(m.a, 2.5, 1e-12) && near(m.b, -1, 1e-12) && near(m.R2, 1, 1e-12) && m.σa < 1e-9 && m.σb < 1e-9, m);
}
// 2. известный пример из учебников: сверка с ручным расчётом
{
  const xs = [0, 1, 2, 3], ys = [1, 3, 2, 5];
  const m = L_.labLSQ(xs, ys, false);
  // Σx = 6, Σy = 11, Σx² = 14, Σxy = 22: a = (4·22 − 6·11)/(4·14 − 36) = 22/20 = 1,1; b = (11 − 6,6)/4 = 1,1
  // остатки: −0,1; 0,8; −1,3; 0,6 → Σ² = 2,7; s² = 1,35; σa = √(4·1,35/20), σb = √(1,35·14/20)
  ok('МНК по четырём точкам: a = 1,1, b = 1,1 и стандартные ошибки',
    near(m.a, 1.1, 1e-12) && near(m.b, 1.1, 1e-12) &&
    near(m.σa, Math.sqrt(4 * 1.35 / 20), 1e-12) && near(m.σb, Math.sqrt(1.35 * 14 / 20), 1e-12), m);
}
// 3. через ноль
{
  const m = L_.labLSQ([1, 2, 3], [2, 4.1, 5.9], true);
  ok('прямая через ноль: a = Σxy/Σx²', near(m.a, (2 + 8.2 + 17.7) / 14, 1e-12) && m.b === 0, m);
}
// 4. вырожденные случаи
ok('одна точка и одинаковые x — прямой нет',
  L_.labLSQ([1], [2], false) === null && L_.labLSQ([2, 2, 2], [1, 2, 3], false) === null);
ok('нечисла в данных пропускаются', near(L_.labLSQ([1, NaN, 2, 3], [2, 5, 4, 6], false).a, 2, 1e-12));
// 5. маятник: T² = (4π²/g)·L — наклон по зашумлённым точкам близок к истине
{
  let z = 7; const rnd = () => ((z = (z * 16807) % 2147483647) / 2147483647);
  const g = 9.81, Ls = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6];
  const T2 = Ls.map(L => { const T = 2 * Math.PI * Math.sqrt(L / g) * (1 + 0.01 * L_.labNoise(rnd)); return T * T; });
  const m = L_.labLSQ(Ls, T2, false);
  const gMeas = 4 * Math.PI * Math.PI / m.a;
  ok('маятник: g из наклона T²(L) при разбросе 1 % — в пределах 3σ', Math.abs(gMeas - g) < 3 * gMeas * m.σa / m.a + 0.05, { gMeas, σ: gMeas * m.σa / m.a });
}
// 6. разброс: среднее ≈ 0, дисперсия ≈ 1
{
  let z = 11; const rnd = () => ((z = (z * 16807) % 2147483647) / 2147483647);
  const N = 20000; let s = 0, s2 = 0;
  for (let i = 0; i < N; i++) { const v = L_.labNoise(rnd); s += v; s2 += v * v; }
  ok('нормальный разброс: среднее ≈ 0, дисперсия ≈ 1', Math.abs(s / N) < 0.03 && Math.abs(s2 / N - 1) < 0.05, { avg: s / N, dispOf: s2 / N });
}
// 7. оформление
ok('9,8123 ± 0,1234 → «9,81 ± 0,12»', L_.labWithErr(9.8123, 0.1234) === '9,81 ± 0,12', L_.labWithErr(9.8123, 0.1234));
ok('4,0268 ± 0,0031 → «4,0268 ± 0,0031»', L_.labWithErr(4.02684, 0.00312) === '4,0268 ± 0,0031', L_.labWithErr(4.02684, 0.00312));
ok('преобразования осей: x², √x, 1/x, ln x', L_.LAB_TRANSFORMS.sq.f(3) === 9 && L_.LAB_TRANSFORMS.sqrt.f(9) === 3 &&
  L_.LAB_TRANSFORMS.inv.f(4) === 0.25 && near(L_.LAB_TRANSFORMS.ln.f(Math.E), 1, 1e-15) && isNaN(L_.LAB_TRANSFORMS.ln.f(-1)));

console.log(problemsOf.length ? `\nлаборатория: провалов ${problemsOf.length}` : '\nлаборатория считает верно');
process.exit(problemsOf.length ? 1 : 0);
