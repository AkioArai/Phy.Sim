/* Проверка модели ученика (js/learn.js) — без браузера.

   1. Журнал → освоение → статус: решённые задачи поднимают тему, ошибки
      опускают, свежие ошибки дают «трудности».
   2. Граф: фронт — темы, все предпосылки которых освоены; блокеры — то,
      что мешает теме, ближние первыми, освоенное не раскрывается.
   3. Повторение: срок уходит всё дальше после каждого удачного возврата,
      провал на повторении откатывает.
   4. Диагностика: двенадцать задач с конечным ответом; совет начинает с
      провала, у которого нет проваленных предпосылок.
   5. Веер ошибок на всех задачах курса: каждый промах, который модуль умеет
      называть, воспроизводится «испорченными» параметрами и узнаётся;
      верный ответ промахом не называется никогда.
   6. Тренажёры: у каждого навыка упражнения с конечным ответом; перевод
      единиц сверен с вычислителем.
   7. «От вопроса»: каждая строка ведёт в существующую тему и симуляцию,
      которая в этой теме действительно используется.

   Запуск:  npm run learn
*/
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readIt = p => readFileSync(join(ROOT, p), 'utf8');
const topicsSource = () => [...readIt('index.html').matchAll(/src="(js\/topics\/[^"]+)"/g)].map(m => readIt(m[1])).join('\n;\n');
globalThis.document = { querySelector: () => null };
const kernel = new Function(readIt('js/core.js') + ';return {SIMS, problemId};')();
globalThis.SIMS = kernel.SIMS; globalThis.problemId = kernel.problemId;
for (const f of readdirSync(join(ROOT, 'js/sims')).filter(f => f.endsWith('.js')).sort())
  new Function(readIt('js/sims/' + f))();
const { ALL } = new Function(topicsSource() + ';return {ALL};')();
const B_ = new Function(readIt('js/calc.js') + ';return CALC;')();
const U_ = new Function(readIt('js/learn.js') + ';return LEARN;')();
const SIMS = kernel.SIMS, problemId = kernel.problemId;

const problemsOf = [];
const ok = (name_, cond_, info) => {
  console.log((cond_ ? '  ok   ' : '  FAIL ') + name_ + (info === undefined ? '' : '  ' + JSON.stringify(info)));
  if (!cond_) problemsOf.push(name_);
};
const topic_ = id => ALL.find(t => t.id === id);
const DAY = U_.DAY, T0 = Date.UTC(2026, 0, 10);
const defaults = def => { const p = {}; for (const q of def.params || []) if (q.key) p[q.key] = q.default; return p; };
const unitOf_ = u => { try { const q = B_.countUp('1 ' + u); return { k: q.siv, siOf: B_.dimensionText(q.d) }; } catch (e) { return null; } };
let seedOf = 4242;
const rnd = () => { seedOf = (seedOf * 16807) % 2147483647; return seedOf / 2147483647; };

/* ---------------- 1. освоение ---------------- */
{
  const t = topic_('mech.1d');
  let log2 = U_.newJournal();
  const sol = (pr, ok, dt = 0) => { log2 = U_.recordAttempt(log2, { topic_: t.id, problem: problemId(t, pr), level: pr.level, ok, t: T0 + dt }); };
  const s0 = U_.state_(log2, ALL, T0);
  ok('пустой журнал: тема не начата, фронт — первые темы курса',
    s0.topics_['mech.1d'].status === 'new' && s0.front.slice(0, 2).join() === 'intro.dim,mech.1d' && !s0.front.includes('mech.dyn'), s0.front.slice(0, 4));
  sol(t.problems[0], false); sol(t.problems[0], true);
  const s1 = U_.state_(log2, ALL, T0);
  ok('одна решённая задача — «в работе»', s1.topics_['mech.1d'].status === 'work' && s1.topics_['mech.1d'].mastery > 0, s1.topics_['mech.1d']);
  for (const pr of t.problems.slice(1, 4)) sol(pr, true);
  const s2 = U_.state_(log2, ALL, T0 + 1000);
  ok('четыре задачи — освоена, на фронт выходит двумерное движение',
    s2.topics_['mech.1d'].status === 'done' && s2.front.includes('mech.2d') && !s2.front.includes('mech.1d'), { term: s2.topics_['mech.1d'], front: s2.front.slice(0, 3) });
  let log22 = U_.newJournal();
  const t2 = topic_('mech.dyn');
  for (let k = 0; k < 4; k++) log22 = U_.recordAttempt(log22, { topic_: t2.id, problem: problemId(t2, t2.problems[k % 2]), level: 2, ok: false, t: T0 + k });
  const s3 = U_.state_(log22, ALL, T0 + 10);
  ok('четыре свежих промаха — «трудности»', s3.topics_['mech.dyn'].status === 'stuck' && s3.difficulties.includes('mech.dyn'), s3.topics_['mech.dyn']);
  const bl = U_.blockers(s3, ALL, 'mech.dyn');
  ok('блокеры «Динамики»: 1D и 2D, ближние первыми', bl.map(b => b.id).join() === 'mech.1d,mech.2d', bl);
  // с освоенной 1D она из блокеров уходит и дальше не раскрывается
  const bl2 = U_.blockers(U_.state_(log2, ALL, T0 + 1000), ALL, 'mech.grav').map(b => b.id);
  ok('освоенная предпосылка не блокирует', !bl2.includes('mech.1d') && bl2.includes('mech.dyn'), bl2);
  // вопросы самопроверки двигают освоение
  let log3 = U_.newJournal();
  (topic_('mech.osc').checks || []).forEach((_, i) => { log3 = U_.recordQuestion(log3, 'mech.osc', i, true, T0); });
  ok('«знал» в самопроверке засчитывается', U_.state_(log3, ALL, T0).topics_['mech.osc'].mastery > 0);
  ok('битый журнал чинится, а не роняет', U_.state_(U_.repair({ problems_: 5 }), ALL, T0).front.length > 0);
}

/* ---------------- 2. повторение ---------------- */
{
  const t = topic_('mech.1d');
  let log2 = U_.newJournal();
  const times = (k, ok, day) => { log2 = U_.recordAttempt(log2, { topic_: t.id, problem: problemId(t, t.problems[k]), level: t.problems[k].level, ok, t: T0 + day * DAY }); };
  for (let k = 0; k < 4; k++) times(k, true, 0);
  const dueDates = [log2.topics_['mech.1d'].traceOf];
  const stt = d => U_.state_(log2, ALL, T0 + d * DAY).topics_['mech.1d'].status;
  const to = stt(1), v2 = stt(3);
  times(0, true, 3); dueDates.push(log2.topics_['mech.1d'].traceOf);
  times(1, true, 3 + 6); dueDates.push(log2.topics_['mech.1d'].traceOf);
  const stepList = dueDates.map((s, i) => i ? Math.round((s - dueDates[i - 1]) / DAY) : 0);
  ok('срок повторения: освоена → «пора повторить» → интервал растёт',
    to === 'done' && v2 === 'due' && stepList[1] > 0 && (dueDates[2] - T0 - 9 * DAY) > (dueDates[1] - T0 - 3 * DAY), { to: to, vOf: v2, stepList });
  const stage__ = log2.topics_['mech.1d'].stage__;
  times(2, false, 60);
  ok('провал на повторении откатывает этап и возвращает через день',
    log2.topics_['mech.1d'].stage__ === stage__ - 1 && Math.round((log2.topics_['mech.1d'].traceOf - T0) / DAY) === 61, log2.topics_['mech.1d']);
}

/* ---------------- 3. диагностика ---------------- */
{
  const preset = U_.chooseDiagnostic(ALL, SIMS, rnd);
  const badly = preset.filter(({ topic_: id, i }) => {
    const pr = topic_(id).problems[i];
    let v; try { v = pr.answer(defaults(SIMS[pr.sim])); } catch (e) { return true; }
    return !isFinite(v);
  });
  ok(`диагностика: ${preset.length} тем, у каждой задача с симуляцией`, preset.length === 12 && preset.every(x => topic_(x.topic_).problems[x.i].sim), preset.map(x => x.topic_));
  ok('ответ при умолчаниях конечен (или подберётся перебором)', badly.length <= 3, badly);
  const s4 = U_.diagnosticAdvice({ 'mech.1d': 'ok', 'mech.2d': 'ok', 'mech.dyn': 'fail', 'mech.energy': 'fail', 'mech.osc': 'skip', 'el.current': 'fail' }, ALL);
  ok('совет: начать с «Динамики» — у неё нет проваленных предпосылок', s4.begin_ === 'mech.dyn' && s4.later_.includes('mech.energy'), s4);
  ok('совет без провалов — пуст', U_.diagnosticAdvice({ 'mech.1d': 'ok' }, ALL).begin_ === null);
}

/* ---------------- 4. веер ошибок ---------------- */
{
  let problemCount = 0, withSlip = 0, learned = 0, falsePositives = 0, rightBySlip = 0;
  const kinds = {}, fail = [];
  for (const t of ALL) for (const pr of t.problems || []) {
    if (!pr.sim || !SIMS[pr.sim]) continue;
    problemCount++;
    const def = SIMS[pr.sim], p = defaults(def);
    let correct; try { correct = pr.answer(p); } catch (e) { continue; }
    if (!isFinite(correct)) continue;
    if (U_.slipFan(pr, p, def, correct, unitOf_).length) rightBySlip++;
    // воспроизводим каждый промах из параметров и проверяем, что он узнаётся
    const fieldTotal = {}; for (const q of def.params) if (q.key) fieldTotal[q.key] = q;
    const probes = [];
    for (const k in p) {
      const q = fieldTotal[k]; if (!q) continue;
      if (q.unit === '°' && typeof p[k] === 'number' && p[k] !== 45) probes.push(['sin-cos', { [k]: 90 - p[k] }]);
      if (typeof p[k] === 'boolean') probes.push(['модель', { [k]: !p[k] }]);
      if (typeof p[k] === 'number' && q.unit && !/°/.test(q.unit) && q.type !== 'select') {
        const e = unitOf_(q.unit); if (e && Math.abs(e.k - 1) > 1e-9) probes.push(['единицы', { [k]: p[k] / e.k }]);
      }
    }
    const numer = Object.keys(p).filter(k => fieldTotal[k] && typeof p[k] === 'number' && fieldTotal[k].unit && fieldTotal[k].unit !== '°' && fieldTotal[k].type !== 'select');
    for (let a = 0; a < numer.length; a++) for (let b = a + 1; b < numer.length; b++)
      if (fieldTotal[numer[a]].unit === fieldTotal[numer[b]].unit && p[numer[a]] !== p[numer[b]]) probes.push(['перепутаны', { [numer[a]]: p[numer[b]], [numer[b]]: p[numer[a]] }]);
    let was = false;
    for (const [viewKind, measOf] of probes) {
      let v; try { v = pr.answer(Object.assign({}, p, measOf)); } catch (e) { continue; }
      if (!isFinite(v) || U_.near(v, correct)) continue;
      // тот же ответ может дать и другой, более простой промах (знак, ×2) —
      // тогда веер вправе назвать его; засчитываем узнавание любого из них
      const others = U_.slipFan(pr, p, def, v, unitOf_);
      if (others.length && !others.some(x => x.viewKind === viewKind) && others[0].viewKind !== viewKind && ['знак', 'множитель', 'порядок', 'g', 'степень'].includes(others[0].viewKind)) { learned++; was = true; continue; }
      was = true;
      const v2 = U_.slipFan(pr, p, def, v, unitOf_);
      if (v2.some(x => x.viewKind === viewKind)) { learned++; kinds[viewKind] = (kinds[viewKind] || 0) + 1; }
      else fail.push(`${t.id}/${pr.sim}: ${viewKind} → ${JSON.stringify(v2)}`);
    }
    if (was) withSlip++;
    // случайное число далеко от всех промахов не должно получать объяснений
    const foreignOne = correct * (1.37 + 0.11 * (problemCount % 5));
    if (U_.slipFan(pr, p, def, foreignOne, unitOf_).length) falsePositives++;
  }
  ok(`верный ответ никогда не называется промахом (${problemCount} задач)`, rightBySlip === 0, rightBySlip);
  ok(`промахи из параметров узнаются: ${learned} случаев в ${withSlip} задачах`, fail.length === 0 && learned > 100, fail.slice(0, 5));
  ok('случайное число редко получает объяснение (< 10 %)', falsePositives < problemCount * 0.1, { falsePositives, problemCount: problemCount });
  // перевод единиц: сантиметры, подставленные как метры
  const t = topic_('mech.osc'), pr = t.problems.find(x => x.sim === 'pendulum');
  const def = SIMS.pendulum;
  const offsetKey = def.params.find(q => q.unit === 'см' || q.unit === 'г');
  const signOf = U_.slipFan(pr, defaults(def), def, -pr.answer(defaults(def)), unitOf_);
  ok('потерянный знак и приставка узнаются по самому числу',
    signOf.some(x => x.viewKind === 'знак') && U_.slipFan(pr, defaults(def), def, pr.answer(defaults(def)) * 1000, unitOf_).some(x => x.viewKind === 'порядок'), signOf);
  // явный случай единиц: задача, читающая параметр в сантиметрах
  let unitsOf = null;
  for (const tt of ALL) for (const p2 of tt.problems || []) {
    if (unitsOf || !p2.sim || !SIMS[p2.sim]) continue;
    const d2 = SIMS[p2.sim], par = defaults(d2);
    for (const q of d2.params) {
      if (!q.key || typeof par[q.key] !== 'number' || !q.unit || /°/.test(q.unit)) continue;
      const e = unitOf_(q.unit); if (!e || Math.abs(e.k - 1) < 1e-9) continue;
      let v, v2; try { v2 = p2.answer(par); v = p2.answer(Object.assign({}, par, { [q.key]: par[q.key] / e.k })); } catch (_) { continue; }
      if (!isFinite(v) || U_.near(v, v2)) continue;
      const r = U_.slipFan(p2, par, d2, v, unitOf_);
      unitsOf = { problem: tt.id + '/' + p2.sim, fieldOf: q.label, unitOf: q.unit, learned: r.some(x => x.viewKind === 'единицы'), r };
      break;
    }
  }
  ok('непереведённая единица узнаётся', unitsOf && unitsOf.learned, unitsOf);
  void offsetKey;
}

/* ---------------- 5. тренажёры ---------------- */
{
  const badly = [];
  let exerciseCount = 0;
  for (const [id, n] of Object.entries(U_.SKILLS)) {
    if (!n.name_ || !n.gist || !n.ruleOf) badly.push(id + ': нет текста');
    if (!n.exercise_) continue;
    for (let k = 0; k < 40; k++) {
      const u = n.exercise_(rnd, B_); exerciseCount++;
      if (!u.question || !isFinite(u.answer)) { badly.push(id + ': ' + JSON.stringify(u)); break; }
    }
  }
  ok(`тренажёры: ${exerciseCount} упражнений, у всех конечный ответ`, badly.length === 0, badly);
  const perUnit = [['72 км/ч', 'м/с', 20], ['45 см', 'м', 0.45], ['2,7 г/см³', 'кг/м³', 2700], ['13,6 эВ', 'Дж', 13.6 * 1.602176634e-19]];
  const check_ = perUnit.filter(([from, v, expected]) => Math.abs(B_.countUp(from).siv / B_.countUp('1 ' + v).siv - expected) > Math.abs(expected) * 1e-9);
  ok('перевод единиц в тренажёре идёт через вычислитель', check_.length === 0, check_);
  const techniquesList = new Function(readIt('js/ops.js') + ';return TECHNIQUES;')();
  const noTechnique = Object.entries(U_.SKILLS).filter(([, n2]) => !techniquesList[n2.technique]).map(([id, n2]) => id + '→' + n2.technique);
  ok('у каждого навыка есть статья в справочнике приёмов', noTechnique.length === 0, noTechnique);
  let log2 = U_.newJournal();
  for (let k = 0; k < 5; k++) log2 = U_.recordDrill(log2, 'signOf', true, T0 + k);
  log2 = U_.recordAttempt(log2, { topic_: 'mech.1d', problem: 'x', ok: false, skillOf: 'signOf', t: T0 - 10 });
  log2 = U_.recordAttempt(log2, { topic_: 'mech.1d', problem: 'x', ok: false, skillOf: 'unitsOf', t: T0 });
  const fixes = U_.skillsToFix(log2, T0 + 100).map(x => x.skillOf);
  ok('пять верных подряд чинят навык: старые ошибки уходят из ремонта', !fixes.includes('signOf') && fixes.includes('unitsOf'), fixes);
}

/* ---------------- 6. от вопроса ---------------- */
{
  const badly = [];
  for (const v2 of U_.QUESTIONS) {
    const t = topic_(v2.topic_);
    if (!t) { badly.push('нет темы ' + v2.topic_); continue; }
    if (!SIMS[v2.sim]) { badly.push('нет симуляции ' + v2.sim); continue; }
    if (!JSON.stringify(t).includes("'" + v2.sim + "'") && !JSON.stringify(t).includes('"' + v2.sim + '"')) badly.push(`${v2.sim} не встречается в теме ${v2.topic_}`);
  }
  const sectionCount = new Set(U_.QUESTIONS.map(v => v.sectionOf)).size;
  ok(`«от вопроса»: ${U_.QUESTIONS.length} вопросов в ${sectionCount} разделах ведут в живые темы и симуляции`, badly.length === 0 && U_.QUESTIONS.length >= 36, badly);
}

console.log(problemsOf.length ? `\nмодель ученика: провалов ${problemsOf.length}` : '\nмодель ученика сходится');
process.exit(problemsOf.length ? 1 : 0);
