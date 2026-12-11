/* Проверка учебной структуры пособия.
   ==================================
   Конспект можно писать как угодно; у пособия есть обязательства, которые
   легко нарушить незаметно. Здесь они проверяются как инварианты данных.

   1. Граф предпосылок. Каждая тема из `needs` существует, ссылок на себя нет,
      циклов нет. Цикл означал бы, что тему нельзя прочитать никогда: чтобы
      понять A, нужно понять B, а чтобы понять B — снова A.

   2. Порядок. Предпосылка стоит в оглавлении РАНЬШЕ темы, которая её просит.
      Иначе ученик, читающий подряд, упирается в ссылку вперёд.

   3. Целостность блоков. У формулы либо есть вывод, либо она помечена
      определением. Вывод ссылается на существующую симуляцию и ведёт к одной
      из формул своей темы. У примера есть ответ и хотя бы один шаг.

   4. Имена задач уникальны и не меняются без ведома.

   5. Приёмы выводов. У каждого шага названо, какой математикой он сделан,
      и каждое такое имя есть в справочнике js/ops.js. Статья, которой не
      пользуется ни один шаг, — тоже ошибка: справочник не должен
      разрастаться в отдельный курс математики, от которого мы отказались.

   Запуск:  npm run curriculum
*/
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readIt = p => readFileSync(join(ROOT, p), 'utf8');
const topicsSource = () => [...readIt('index.html').matchAll(/src="(js\/topics\/[^"]+)"/g)].map(m => readIt(m[1])).join('\n;\n');

/* Симуляции и темы поднимаем тем же способом, что и браузер: обычные скрипты
   в общей области видимости. Так проверяется ровно то, что поедет в сборку. */
globalThis.SIMS = {};
globalThis.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
globalThis.PX_PER_M = 40;
/* Имя задачи считает core.js — поднимаем его тем же способом, что и темы.
   DOM там трогают только $ и $$, и только при вызове. */
globalThis.document = { querySelector: () => null };
const { problemId } = new Function(readIt('js/core.js') + '; return {problemId};')();
for (const f of readdirSync(join(ROOT, 'js/sims'))) (0, eval)(readIt('js/sims/' + f));
const { ALL, SECTIONS } = new Function(topicsSource() + '; return {ALL,SECTIONS};')();
const { TECHNIQUES, TECHNIQUE_GROUPS } = new Function(readIt('js/ops.js') + '; return {TECHNIQUES,TECHNIQUE_GROUPS};')();

const badly = [];
const ok = [];
const totalOf = (name_2, problemsOf2) => {
  if (problemsOf2.length) badly.push({ name_: name_2, problemsOf: problemsOf2 }); else ok.push(name_2);
};

/* ---------------- 1. Граф предпосылок ---------------- */
{
  const problemsOf = [];
  const exists = new Set(ALL.map(t => t.id));
  for (const t of ALL) {
    for (const n of t.needs || []) {
      if (n === t.id) problemsOf.push(`${t.id}: ссылается сама на себя`);
      else if (!exists.has(n)) problemsOf.push(`${t.id}: needs «${n}» — такой темы нет`);
    }
  }
  // поиск цикла обходом в глубину
  const color_ = {};
  const path_ = [];
  const go_ = id => {
    if (color_[id] === 2) return false;
    if (color_[id] === 1) { problemsOf.push('цикл предпосылок: ' + path_.slice(path_.indexOf(id)).concat(id).join(' → ')); return true; }
    color_[id] = 1; path_.push(id);
    const t = ALL.find(x => x.id === id);
    for (const n of (t && t.needs) || []) if (exists.has(n) && go_(n)) break;
    path_.pop(); color_[id] = 2;
    return false;
  };
  for (const t of ALL) go_(t.id);
  totalOf('граф предпосылок: без циклов и битых ссылок', problemsOf);
}

/* ---------------- 2. Порядок в оглавлении ---------------- */
{
  const problemsOf = [];
  const place = {};
  ALL.forEach((t, i) => (place[t.id] = i));
  for (const t of ALL)
    for (const n of t.needs || [])
      if (place[n] !== undefined && place[n] > place[t.id])
        problemsOf.push(`${t.id} требует «${n}», а тот идёт в оглавлении позже`);
  totalOf('предпосылки стоят раньше тем, которые их просят', problemsOf);
}

/* ---------------- 3. Целостность новых блоков ---------------- */
{
  const problemsOf = [];
  for (const t of ALL) {
    for (const d of t.derivations || []) {
      if (!d.goal) problemsOf.push(`${t.id}: у вывода нет цели`);
      if (!d.steps || !d.steps.length) problemsOf.push(`${t.id}: вывод «${d.goal}» без шагов`);
      for (const s of d.steps || [])
        if (!s.tex || !s.why) problemsOf.push(`${t.id}: шаг вывода «${d.goal}» без формулы или без обоснования`);
      if (d.sim && !SIMS[d.sim]) problemsOf.push(`${t.id}: вывод ссылается на несуществующую симуляцию «${d.sim}»`);
      /* Цель вывода должна быть формулой этой же темы — иначе вывод повисает.
         Формулу часто пишут цепочкой «A = B = C»; тогда цель «A = C» — её
         законная часть, поэтому сверяем не строку целиком, а все куски цели
         по разные стороны от знаков равенства. */
      const targets = (t.formulas || []).map(f => f.tex.replace(/\s+/g, ''));
      const pieces = (d.goal || '').replace(/\s+/g, '').split('=').filter(Boolean);
      if (d.goal && !targets.some(f => pieces.every(k => f.includes(k))))
        problemsOf.push(`${t.id}: вывод «${d.goal}» не совпадает ни с одной формулой темы`);
    }
    for (const e of t.examples || []) {
      if (!e.task || !e.answer) problemsOf.push(`${t.id}: у примера нет условия или ответа`);
      if (!e.steps || !e.steps.length) problemsOf.push(`${t.id}: пример без шагов решения`);
      if (e.sim && !SIMS[e.sim]) problemsOf.push(`${t.id}: пример ссылается на несуществующую симуляцию «${e.sim}»`);
    }
    for (const q of t.checks || [])
      if (!q.q || !q.a) problemsOf.push(`${t.id}: вопрос «Проверьте себя» без вопроса или без ответа`);
    for (const f of t.formulas || [])
      if (f.kind && !['law', 'definition', 'consequence'].includes(f.kind))
        problemsOf.push(`${t.id}: неизвестный вид формулы «${f.kind}»`);
  }
  totalOf('выводы, примеры и вопросы заполнены целиком', problemsOf);
}

/* ---------------- 4. Имена задач ----------------
   Отметка «решено» хранится по имени задачи, а имя выводится из условия.
   Два следствия, которые надо стеречь:

   • имена обязаны быть уникальными — иначе две задачи делят одну галочку;
   • правка формулировки меняет имя и сбрасывает отметку по этой задаче.
     Второе не ошибка, но об этом надо знать заранее, а не узнавать от
     учеников. Поэтому имена лежат слепком в docs/problem-ids.json, и здесь
     сверяются с ним. Сознательно меняете условие — обновите слепок
     (npm run curriculum -- --обновить) или закрепите задаче явный `id`. */
{
  const problemsOf = [];
  const now = {};
  for (const t of ALL)
    for (const pr of t.problems || []) {
      const id = problemId(t, pr);
      if (now[id]) problemsOf.push(`${t.id}: две задачи с одним именем ${id}`);
      now[id] = (pr.statement || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    }
  totalOf('имена задач уникальны', problemsOf);

  const snapshotPath = 'docs/problem-ids.json';
  const update = process.argv.includes('--обновить');
  let snapshot = null;
  try { snapshot = JSON.parse(readIt(snapshotPath)); } catch (_) {}
  if (update || !snapshot) {
    writeFileSync(join(ROOT, snapshotPath), JSON.stringify(now, null, 1) + '\n');
    console.log(`  ok   слепок имён задач записан (${Object.keys(now).length})`);
  } else {
    const gone = Object.keys(snapshot).filter(id => !now[id]);
    const newOnes = Object.keys(now).filter(id => !snapshot[id]);
    if (gone.length || newOnes.length) {
      console.log(`  ⚠  имена задач изменились: пропало ${gone.length}, появилось ${newOnes.length}`);
      for (const id of gone.slice(0, 6)) console.log(`         · было: ${snapshot[id]}…`);
      console.log('         У этих задач отметка «решено» сбросится у всех, кто их решал.');
      console.log('         Если правка формулировки задумана — npm run curriculum -- --обновить');
    } else console.log(`  ok   имена задач не менялись (${Object.keys(now).length})`);
  }
}

/* ---------------- 5. Приёмы выводов ---------------- */
{
  const problemsOf = [];
  const count_ = {};
  let stepCount = 0;
  for (const t of ALL)
    (t.derivations || []).forEach((d, i) => d.steps.forEach((s, k) => {
      stepCount++;
      const where = `${t.id}, вывод ${i + 1}, шаг ${k + 1}`;
      if (!Array.isArray(s.op) || !s.op.length) { problemsOf.push(`${where}: не назван приём (поле op)`); return; }
      if (new Set(s.op).size !== s.op.length) problemsOf.push(`${where}: приём назван дважды`);
      for (const o of s.op) {
        if (!TECHNIQUES[o]) problemsOf.push(`${where}: приёма «${o}» нет в js/ops.js`);
        else count_[o] = (count_[o] || 0) + 1;
      }
    }));
  const groups = new Set(TECHNIQUE_GROUPS.map(g => g.id));
  for (const [id, p2] of Object.entries(TECHNIQUES)) {
    if (!count_[id]) problemsOf.push(`«${id}»: статья есть, а ни один шаг этим приёмом не сделан`);
    if (!groups.has(p2.groupOf)) problemsOf.push(`«${id}»: неизвестная группа «${p2.groupOf}»`);
    for (const fieldOf of ['brief', 'name_', 'whatIs', 'legit', 'breaks'])
      if (!p2[fieldOf] || !String(p2[fieldOf]).trim()) problemsOf.push(`«${id}»: пустое поле ${fieldOf}`);
    // метка стоит под шагом в узкой колонке телефона
    if (p2.brief && p2.brief.length > 22) problemsOf.push(`«${id}»: метка «${p2.brief}» длиннее 22 знаков`);
  }
  totalOf(`у всех ${stepCount} шагов выводов назван приём, статьи — ${Object.keys(TECHNIQUES).length}, лишних нет`, problemsOf);
}

/* ---------------- 6. У каждой сцены одна тема ----------------
   Сцена, которая открывается из двух тем, — повтор: ученик второй раз видит
   ту же модель под другим заголовком (так было с магнитным полем, световым
   давлением, Архимедом). У каждой симуляции — одна тема-хозяйка: только там
   на неё ссылаются опыты, выводы, формулы и задачи. Другие темы могут
   сослаться на саму тему — разделом «Связи». */
{
  const problemsOf = [];
  const owner = {};
  for (const t of ALL) {
    if (t.kind === 'recap') continue;
    const ownThing = new Set();
    for (const fieldOf of ['explore', 'derivations', 'formulas', 'problems', 'examples'])
      for (const x of t[fieldOf] || []) if (x && x.sim) ownThing.add(x.sim);
    for (const s of ownThing) {
      if (owner[s]) problemsOf.push(`«${s}» открывается и в ${owner[s]}, и в ${t.id}`);
      else owner[s] = t.id;
    }
  }
  for (const s of Object.keys(SIMS)) if (!owner[s]) problemsOf.push(`«${s}» не открывается ни из одной темы`);
  totalOf(`у каждой из ${Object.keys(SIMS).length} сцен одна тема`, problemsOf);
}

/* ---------------- отчёт ---------------- */
for (const name_ of ok) console.log('  ok   ' + name_);
for (const { name_, problemsOf } of badly) {
  console.log('  ПЛОХО ' + name_);
  for (const b of problemsOf.slice(0, 12)) console.log('         · ' + b);
  if (problemsOf.length > 12) console.log(`         … и ещё ${problemsOf.length - 12}`);
}
const withDerivation = ALL.filter(t => (t.derivations || []).length).length;
console.log(`\nтем ${ALL.length} · с выводами ${withDerivation} ·` +
  ` с предпосылками ${ALL.filter(t => (t.needs || []).length).length}`);
console.log(badly.length ? `расхождений: ${badly.length}` : 'учебная структура согласована');
process.exit(badly.length ? 1 : 0);
