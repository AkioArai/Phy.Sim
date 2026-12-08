/* =============================================================================
   ВЫЧИСЛИТЕЛЬ — счёт с единицами и погрешностью, проверка размерности и
   решение формул курса относительно любой величины.

   Телефонный калькулятор для физики не годится: он не знает единиц, и
   самая частая ошибка самоучки — ответ не в тех единицах или вовсе не той
   размерности — остаётся незамеченной до слова «неверно». Здесь каждое
   число несёт размерность, сложить метры с секундами нельзя, а ответ
   приходит в своих единицах.

   Файл не трогает DOM: его целиком проверяет tests/calc.mjs в Node.

   ЕДИНИЦЫ пишутся по-русски, как во всём курсе: 72 км/ч, 9,8 м/с², 5 мкФ.
   ЛАТИНСКИЕ буквы — постоянные: g, c, G, h, ħ, e, k, kB, NA, R, ε0, μ0, me.
   Кириллическая «с» — секунда, латинская «c» — скорость света; в разборе
   «как понято» это видно сразу.

   ПОГРЕШНОСТЬ. Каждое «±» заводит независимый источник. Величина несёт
   производные по всем источникам (прямой автоматический дифференциатор),
   поэтому корреляции учитываются сами: (x ± 1) − x даёт ровно 0 ± 0, а не
   ± 1,4, как вышло бы у сложения погрешностей «в квадратуре» по формулам.
   Итог — σ = √Σ(∂f/∂xᵢ·σᵢ)², линейное приближение: оно честно, пока
   погрешности малы по сравнению с самими величинами.

   РАЗМЕРНОСТЬ — вектор степеней шести основных единиц СИ
   [м, кг, с, А, К, моль]. Угол безразмерен: радиан — это отношение длин.
   ============================================================================= */
const CALC = (function () {
  'use strict';

  /* ---------------- размерности ---------------- */
  const BASE = ['м', 'кг', 'с', 'А', 'К', 'моль'];
  const R_ = (m, kg, s, A, K, mol) => [m || 0, kg || 0, s || 0, A || 0, K || 0, mol || 0];
  const zero = () => [0, 0, 0, 0, 0, 0];
  const dAdd = (a, b) => a.map((x, i) => x + b[i]);
  const dSub = (a, b) => a.map((x, i) => x - b[i]);
  const dMul = (a, k) => a.map(x => x * k);
  const dEqual = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  const dDimensionless = a => a.every(x => Math.abs(x) < 1e-9);

  /* ---------------- единицы ----------------
     [множитель к СИ, размерность, можно ли с приставкой] */
  const PI_ = Math.PI;
  const UNITS_TABLE = {
    'м': [1, R_(1), 1], 'г': [1e-3, R_(0, 1), 1], 'кг': [1, R_(0, 1), 0], 'tt_': [1000, R_(0, 1), 0],
    'с': [1, R_(0, 0, 1), 1], 'мин': [60, R_(0, 0, 1), 0], 'ч': [3600, R_(0, 0, 1), 0],
    'сут': [86400, R_(0, 0, 1), 0], 'год': [31557600, R_(0, 0, 1), 0],
    'А': [1, R_(0, 0, 0, 1), 1], 'К': [1, R_(0, 0, 0, 0, 1), 1], 'моль': [1, R_(0, 0, 0, 0, 0, 1), 1],
    'Н': [1, R_(1, 1, -2), 1], 'Дж': [1, R_(2, 1, -2), 1], 'Вт': [1, R_(2, 1, -3), 1],
    'Па': [1, R_(-1, 1, -2), 1], 'Кл': [1, R_(0, 0, 1, 1), 1], 'В': [1, R_(2, 1, -3, -1), 1],
    'Ом': [1, R_(2, 1, -3, -2), 1], 'Ф': [1, R_(-2, -1, 4, 2), 1], 'Тл': [1, R_(0, 1, -2, -1), 1],
    'Гн': [1, R_(2, 1, -2, -2), 1], 'Вб': [1, R_(2, 1, -2, -1), 1], 'Гц': [1, R_(0, 0, -1), 1],
    'эВ': [1.602176634e-19, R_(2, 1, -2), 1], 'л': [1e-3, R_(3), 1],
    'атм': [101325, R_(-1, 1, -2), 0], 'бар': [1e5, R_(-1, 1, -2), 0],
    'а.е.м.': [1.66053906660e-27, R_(0, 1), 0], 'а.е.': [1.495978707e11, R_(1), 0],
    'св.год': [9.4607304725808e15, R_(1), 0],        // световой год: путь света за юлианский год
    'Å': [1e-10, R_(1), 0], 'рад': [1, zero(), 1], '°': [PI_ / 180, zero(), 0],
    'об': [2 * PI_, zero(), 0], '%': [0.01, zero(), 0], 'раз': [1, zero(), 0],
    /* фотометрия и дозиметрия. Канделу в основу не вводим — в задачах
       пособия свет меряют только в канделах, люменах и люксах, и согласовать
       их между собой достаточно: лм = кд·ср, лк = лм/м². */
    'кд': [1, zero(), 0], 'лм': [1, zero(), 0], 'лк': [1, R_(-2), 0],
    'Зв': [1, R_(2, 0, -2), 1], 'Гр': [1, R_(2, 0, -2), 1], 'Бк': [1, R_(0, 0, -1), 1],
  };
  const PREFIXES = [['мк', 1e-6], ['Т', 1e12], ['Г', 1e9], ['М', 1e6], ['к', 1e3],
    ['д', 1e-1], ['с', 1e-2], ['м', 1e-3], ['н', 1e-9], ['п', 1e-12], ['ф', 1e-15]];

  function unitsAsString(t) {
    try { const d = parseText(t); let only = true;
      walkTree(d, n => { if (n.k !== 'unit' && n.k !== '/' && n.k !== '*' && n.k !== 'jux' && n.k !== '^' && n.k !== 'num') only = false;
        if (n.k === 'unit' && !unitOf(n.w)) only = false; });
      return only; } catch (e) { return false; }
  }
  function walkTree(n, f) { if (!n) return; f(n); if (n.a) walkTree(n.a, f); if (n.b) walkTree(n.b, f); if (n.items) n.items.forEach(x => walkTree(x, f)); }
  function unitOf(word) {
    if (UNITS_TABLE[word]) return { f: UNITS_TABLE[word][0], d: UNITS_TABLE[word][1] };
    for (const [p, k] of PREFIXES) {
      if (word.length > p.length && word.indexOf(p) === 0) {
        const o = UNITS_TABLE[word.slice(p.length)];
        if (o && o[2]) return { f: k * o[0], d: o[1] };
      }
    }
    return null;
  }

  /* ---------------- постоянные (латиница и греческие) ----------------
     Значения CODATA 2018; g — 9,8, как в задачах курса. */
  const CONSTS = {};
  const post = (names, v, d, whatIs) => names.forEach(n => { CONSTS[n] = { v, d, whatIs }; });
  post(['g'], 9.8, R_(1, 0, -2), 'ускорение свободного падения');
  post(['G'], 6.67430e-11, R_(3, -1, -2), 'гравитационная постоянная');
  post(['c'], 299792458, R_(1, 0, -1), 'скорость света');
  post(['h'], 6.62607015e-34, R_(2, 1, -1), 'постоянная Планка');
  post(['hbar', 'ħ'], 1.054571817e-34, R_(2, 1, -1), 'приведённая постоянная Планка');
  post(['e'], 1.602176634e-19, R_(0, 0, 1, 1), 'элементарный заряд');
  post(['me', 'm_e'], 9.1093837015e-31, R_(0, 1), 'масса электрона');
  post(['mp', 'm_p'], 1.67262192369e-27, R_(0, 1), 'масса протона');
  post(['kB', 'k_B', 'kБ'], 1.380649e-23, R_(2, 1, -2, 0, -1), 'постоянная Больцмана');
  post(['NA', 'N_A'], 6.02214076e23, R_(0, 0, 0, 0, 0, -1), 'постоянная Авогадро');
  post(['R'], 8.314462618, R_(2, 1, -2, 0, -1, -1), 'газовая постоянная');
  post(['eps0', 'ε0', 'ε_0'], 8.8541878128e-12, R_(-3, -1, 4, 2), 'электрическая постоянная');
  post(['mu0', 'μ0', 'μ_0'], 1.25663706212e-6, R_(1, 1, -2, -2), 'магнитная постоянная');
  post(['k'], 8.9875517923e9, R_(3, 1, -4, -2), 'постоянная Кулона');
  post(['a0', 'a_0'], 5.29177210903e-11, R_(1), 'боровский радиус');
  post(['pi', 'π'], PI_, zero(), 'число π');

  const FUNCTIONS = {
    sin: 'sin', cos: 'cos', tg: 'tan', tan: 'tan', ctg: 'cot', cot: 'cot',
    arcsin: 'asin', asin: 'asin', arccos: 'acos', acos: 'acos', arctg: 'atan', atan: 'atan',
    sqrt: 'sqrt', ln: 'ln', lg: 'lg', exp: 'exp', abs: 'abs',
  };

  /* ---------------- ошибки ---------------- */
  function Failure(text_, position_) { const e = new Error(text_); e.position_ = position_; e.calculator = true; return e; }

  /* ---------------- разбор строки ---------------- */
  const TOP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
  const CYRILLIC = /[А-Яа-яЁё]/;
  const LATIN = /[A-Za-zαβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩħ]/;

  function tokens(line__) {
    const s = String(line__).replace(/[−–]/g, '-').replace(/ | | /g, ' ');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ' ' || ch === '\t') { i++; continue; }
      // число: 2,5 · 2.5 · 1e-3 · 101 325
      const numer = /^(\d{1,3}(?: \d{3})+(?![\d.,])|\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (numer && /[\d.,]/.test(ch)) {
        const text_ = numer[0];
        // «,» как разделитель дробной части — только между цифрами
        out.push({ t: 'num', v: parseFloat(text_.replace(/ /g, '').replace(',', '.')), position_: i });
        i += text_.length; continue;
      }
      if (ch === '½') { out.push({ t: 'num', v: 0.5, position_: i }); i++; continue; }
      if (TOP[ch] !== undefined) {
        let j = i, t = '';
        while (j < s.length && TOP[s[j]] !== undefined) { t += TOP[s[j]]; j++; }
        if (!/^[+-]?\d+$/.test(t)) throw Failure('непонятная степень «' + s.slice(i, j) + '»', i);
        out.push({ t: 'sup', v: parseInt(t, 10), position_: i }); i = j; continue;
      }
      { const m = /^св\.\s?год/.exec(s.slice(i, i + 7));
        if (m) { out.push({ t: 'word', w: 'св.год', position_: i }); i += m[0].length; continue; } }
      if (s.slice(i, i + 6) === 'а.е.м.') { out.push({ t: 'word', w: 'а.е.м.', position_: i }); i += 6; continue; }
      if (s.slice(i, i + 4) === 'а.е.') { out.push({ t: 'word', w: 'а.е.', position_: i }); i += 4; continue; }
      if (ch === '°' || ch === '%' || ch === 'Å') { out.push({ t: 'word', w: ch, position_: i }); i++; continue; }
      if (CYRILLIC.test(ch)) {
        let j = i; while (j < s.length && CYRILLIC.test(s[j])) j++;
        const w = s.slice(i, j);
        if (/\d/.test(s[j] || '') && w !== 'в')
          throw Failure('после единицы сразу цифра: степень пишется так — ' + w + '² или ' + w + '^2', j);
        out.push(w === 'в' ? { t: 'conv', position_: i } : { t: 'word', w, position_: i });
        i = j; continue;
      }
      if (LATIN.test(ch)) {
        let j = i; while (j < s.length && (LATIN.test(s[j]) || /[\d_]/.test(s[j]) || (s[j] === 'Б' && j > i))) j++;
        out.push({ t: 'id', w: s.slice(i, j), position_: i }); i = j; continue;
      }
      if (s.slice(i, i + 2) === '->') { out.push({ t: 'conv', position_: i }); i += 2; continue; }
      if (s.slice(i, i + 2) === '**') { out.push({ t: 'op', v: '^', position_: i }); i += 2; continue; }
      const signOf = { '+': '+', '-': '-', '*': '*', '·': '*', '×': '*', '⋅': '*', '/': '/', '÷': '/', '^': '^',
        '(': '(', ')': ')', '[': '(', ']': ')', '±': '±', '=': '=', '√': '√', '→': '→' }[ch];
      if (signOf === '→') { out.push({ t: 'conv', position_: i }); i++; continue; }
      if (signOf) { out.push({ t: 'op', v: signOf, position_: i }); i++; continue; }
      throw Failure('непонятный знак «' + ch + '»', i);
    }
    return out;
  }

  /* Дерево: {k:'num',v} {k:'unit',w} {k:'id',w} {k:'var',имя} {k:'neg',a}
     {k:'+'|'-'|'*'|'/',a,b} {k:'jux',items} {k:'^',a,b} {k:'fn',f,a}
     {k:'pm',a,b,отн} {k:'eq',a,b} {k:'conv',a,to} */
  function parseText(line__) {
    try { return parseWithout(line__); }
    catch (e) { e.parse_ = true; throw e; }       // у ошибок записи есть место — его покажем
  }
  function parseWithout(line__) {
    const t2 = tokens(line__);
    let i = 0;
    const look_ = () => t2[i];
    const isIt = (t, v) => t2[i] && t2[i].t === t && (v === undefined || t2[i].v === v);
    const wait = (t, v, whatIs) => { if (!isIt(t, v)) throw Failure('ожидалось ' + whatIs, t2[i] ? t2[i].position_ : String(line__).length); return t2[i++]; };

    function input() {
      if (!t2.length) throw Failure('пустое выражение', 0);
      let a = comparison();
      if (isIt('conv')) {
        const t0 = t2[i++];
        const to = sum();
        const from_ = t0.position_ + (String(line__).slice(t0.position_, t0.position_ + 2) === '->' ? 2 : 1);
        a = { k: 'conv', a, to, текст: String(line__).slice(from_).trim() };
      }
      if (i < t2.length) throw Failure('лишнее в конце: «' + String(line__).slice(t2[i].position_) + '»', t2[i].position_);
      return a;
    }
    function comparison() {
      const a = sum();
      if (isIt('op', '=')) { i++; return { k: 'eq', a, b: sum() }; }
      return a;
    }
    function sum() {
      let a = deriv();
      while (isIt('op', '+') || isIt('op', '-')) { const o = t2[i++].v; a = { k: o, a, b: deriv() }; }
      return a;
    }
    function deriv() {
      let a = unary();
      while (isIt('op', '*') || isIt('op', '/')) { const o = t2[i++].v; a = { k: o, a, b: unary() }; }
      return a;
    }
    function unary() {
      if (isIt('op', '-')) { i++; return { k: 'neg', a: unary() }; }
      if (isIt('op', '+')) { i++; return unary(); }
      return err_();
    }
    function err_() {
      const a = compare_();
      if (!isIt('op', '±')) return a;
      i++;
      const b = compare_();
      if (b.k === 'jux' && b.items.length === 2 && b.items[1].k === 'unit' && b.items[1].w === '%')
        return { k: 'pm', a, b: b.items[0], relOf: true };
      if (b.k === 'unit' && b.w === '%') throw Failure('после ± нужно число: 2 %', t2[i - 1].position_);
      /* «2,5 ± 0,1 м» — физик имеет в виду (2,5 ± 0,1) м: единица стоит
         после погрешности, но относится к обоим числам. */
      if (bareNumber(a) && b.k === 'jux' && bareNumber(b.items[0]) && b.items.length > 1)
        return { k: 'jux', items: [{ k: 'pm', a, b: b.items[0] }].concat(b.items.slice(1)) };
      return { k: 'pm', a, b };
    }
    function bareNumber(n) { return n.k === 'num' || (n.k === 'neg' && n.a.k === 'num'); }
    function atomStarts() {
      const x = look_(); if (!x) return false;
      return x.t === 'num' || x.t === 'word' || x.t === 'id' || (x.t === 'op' && (x.v === '(' || x.v === '√'));
    }
    function compare_() {
      const items = [power()];
      while (atomStarts()) items.push(power());
      return items.length === 1 ? items[0] : { k: 'jux', items };
    }
    function power() {
      let a = atom();
      for (;;) {
        if (isIt('sup')) { a = { k: '^', a, b: { k: 'num', v: t2[i++].v } }; continue; }
        if (isIt('op', '^')) {
          i++;
          let minus = false;
          if (isIt('op', '-')) { minus = true; i++; } else if (isIt('op', '+')) i++;
          let b = atom();
          if (minus) b = { k: 'neg', a: b };
          a = { k: '^', a, b }; continue;
        }
        return a;
      }
    }
    function atom() {
      const x = look_();
      if (!x) throw Failure('выражение оборвалось', String(line__).length);
      if (x.t === 'num') { i++; return { k: 'num', v: x.v }; }
      if (x.t === 'word') { i++; return { k: 'unit', w: x.w, position_: x.position_ }; }
      if (x.t === 'op' && x.v === '(') { i++; const a = sum(); wait('op', ')', 'закрывающая скобка'); return a; }
      if (x.t === 'op' && x.v === '√') { i++; return { k: 'fn', f: 'sqrt', a: power() }; }
      if (x.t === 'id') {
        i++;
        if (FUNCTIONS[x.w]) {
          // sin(30°) или sin 30°
          if (isIt('op', '(')) { i++; const a = sum(); wait('op', ')', 'закрывающая скобка'); return { k: 'fn', f: FUNCTIONS[x.w], a, position_: x.position_ }; }
          return { k: 'fn', f: FUNCTIONS[x.w], a: power(), position_: x.position_ };
        }
        if (x.w === 'log') throw Failure('«log» неоднозначен: напишите ln (натуральный) или lg (десятичный)', x.position_);
        return { k: 'id', w: x.w, position_: x.position_ };
      }
      if (x.t === 'conv') throw Failure('«в» — перевод в единицы, он пишется в конце: 72 км/ч в м/с', x.position_);
      throw Failure('здесь ожидалось число, единица или скобка', x.position_);
    }
    return input();
  }

  /* ---------------- величина с погрешностью ----------------
     {v, d, g:{источник: производная}} */
  function Q(v, d, g) { return { v, d: d || zero(), g: g || {} }; }
  function gAdd(a, ka, b, kb) {
    const g = {};
    for (const k in a) g[k] = (g[k] || 0) + ka * a[k];
    for (const k in b) g[k] = (g[k] || 0) + kb * b[k];
    return g;
  }
  function gMul(a, k) { const g = {}; for (const x in a) g[x] = a[x] * k; return g; }
  function sigmaOf(q, σ) { let s = 0; for (const k in q.g) s += Math.pow(q.g[k] * (σ[k] || 0), 2); return Math.sqrt(s); }

  function dimensionText(d) {
    if (dDimensionless(d)) return 'безразмерная';
    const name_ = pickUnit(d);
    return name_.текст;
  }

  /* Окружение вычисления: источники погрешности, заметки, переменные. */
  function environment(variables2) {
    return { σ: {}, n: 0, notesList: [], perUnit: variables2 || {}, understood: [] };
  }

  function evalNode(n, env) {
    switch (n.k) {
      case 'num': return Q(n.v);
      case 'unit': {
        const e = unitOf(n.w);
        if (!e) {
          const hintText = /^[еЕ]$/.test(n.w) ? ' — заряд электрона пишется латинской e'
            : /^[сС]$/.test(n.w) ? '' : '';
          throw Failure('неизвестная единица «' + n.w + '»' + hintText, n.position_);
        }
        return Q(e.f, e.d);
      }
      case 'id': {
        if (env.perUnit[n.w]) return env.perUnit[n.w];
        const p2 = CONSTS[n.w];
        if (!p2) {
          const cyr = /^[a-z]+$/.test(n.w) && unitOf(n.w.replace(/m/g, 'м').replace(/s/g, 'с'));
          throw Failure('неизвестное обозначение «' + n.w + '»' +
            (cyr ? ' — единицы пишутся по-русски: м, с, кг' : ''), n.position_);
        }
        if (env.understood.indexOf(n.w) < 0) env.understood.push(n.w);
        return Q(p2.v, p2.d);
      }
      case 'units': return evalNode(parseText(n.w), env);
      case 'const': throw Failure('у «const» нет значения', 0);
      case 'var': {
        const q = env.perUnit[n.name_];
        if (!q) throw Failure('не задано значение ' + n.name_, 0);
        return q;
      }
      case 'neg': { const a = evalNode(n.a, env); return Q(-a.v, a.d, gMul(a.g, -1)); }
      case '+': case '-': {
        const a = evalNode(n.a, env), b = evalNode(n.b, env);
        if (!dEqual(a.d, b.d))
          throw Failure('складывать можно только одинаковое: ' + dimensionText(a.d) +
            (n.k === '+' ? ' + ' : ' − ') + dimensionText(b.d), 0);
        const k = n.k === '+' ? 1 : -1;
        return Q(a.v + k * b.v, a.d, gAdd(a.g, 1, b.g, k));
      }
      case '*': return mul(evalNode(n.a, env), evalNode(n.b, env));
      case 'jux': return n.items.map(x => evalNode(x, env)).reduce(mul);
      case '/': {
        const a = evalNode(n.a, env), b = evalNode(n.b, env);
        if (b.v === 0) throw Failure('деление на ноль', 0);
        return Q(a.v / b.v, dSub(a.d, b.d), gAdd(a.g, 1 / b.v, b.g, -a.v / (b.v * b.v)));
      }
      case '^': {
        const a = evalNode(n.a, env), b = evalNode(n.b, env);
        if (!dDimensionless(b.d)) throw Failure('показатель степени должен быть безразмерным', 0);
        const p = b.v;
        if (!dDimensionless(a.d) && Object.keys(b.g).some(k => b.g[k])) throw Failure('у показателя при размерном основании не может быть погрешности', 0);
        const v = Math.pow(a.v, p);
        if (!isFinite(v) || isNaN(v)) throw Failure(a.v < 0 ? 'дробная степень отрицательного числа' : 'степень вышла за пределы', 0);
        let g = gMul(a.g, a.v === 0 ? 0 : p * Math.pow(a.v, p - 1));
        if (Object.keys(b.g).length && a.v > 0) g = gAdd(g, 1, b.g, v * Math.log(a.v));
        return Q(v, dMul(a.d, p), g);
      }
      case 'fn': return fn(n, evalNode(n.a, env), env);
      case 'pm': {
        const a = evalNode(n.a, env), b = evalNode(n.b, env);
        let σ;
        if (n.relOf) σ = Math.abs(a.v) * b.v * 0.01;
        else {
          if (!dEqual(a.d, b.d)) throw Failure('у погрешности другая размерность: ' + dimensionText(a.d) + ' ± ' + dimensionText(b.d) +
            '. Напишите (2,5 ± 0,1) м или 2,5 м ± 0,1 м', 0);
          σ = Math.abs(b.v);
        }
        const id = 'σ' + (++env.n);
        env.σ[id] = σ;
        const g = Object.assign({}, a.g); g[id] = (g[id] || 0) + 1;
        return Q(a.v, a.d, g);
      }
      case 'eq': throw Failure('знак = здесь не к месту', 0);
      default: throw Failure('не умею: ' + n.k, 0);
    }
  }
  function mul(a, b) { return Q(a.v * b.v, dAdd(a.d, b.d), gAdd(a.g, b.v, b.g, a.v)); }

  function fn(n, a, env) {
    const f = n.f;
    const dimless = whatIs => { if (!dDimensionless(a.d)) throw Failure(whatIs + ' берут только от безразмерного, а здесь ' + dimensionText(a.d) +
      ' — нужно отношение величин', n.position_ || 0); };
    const res = (v, dv, d) => Q(v, d || zero(), gMul(a.g, dv));
    switch (f) {
      case 'sin': case 'cos': case 'tan': case 'cot': {
        dimless(f === 'tan' ? 'Тангенс' : f === 'cot' ? 'Котангенс' : f === 'sin' ? 'Синус' : 'Косинус');
        // sin(30) без знака градуса — почти всегда ошибка
        if (n.a.k === 'num' && Math.abs(n.a.v) > 2 * PI_)
          env.notesList.push(f + '(' + String(n.a.v).replace('.', ',') + ') считается в радианах; для градусов напишите ' + String(n.a.v).replace('.', ',') + '°');
        const x = a.v;
        if (f === 'sin') return res(Math.sin(x), Math.cos(x));
        if (f === 'cos') return res(Math.cos(x), -Math.sin(x));
        if (f === 'tan') return res(Math.tan(x), 1 / Math.pow(Math.cos(x), 2));
        return res(1 / Math.tan(x), -1 / Math.pow(Math.sin(x), 2));
      }
      case 'asin': case 'acos': case 'atan': {
        dimless('Арксинус и арккосинус');
        if (f !== 'atan' && Math.abs(a.v) > 1) throw Failure(f === 'asin' ? 'арксинус от числа больше 1: такого угла нет' : 'арккосинус от числа больше 1: такого угла нет', n.position_ || 0);
        const q = f === 'asin' ? res(Math.asin(a.v), 1 / Math.sqrt(1 - a.v * a.v))
          : f === 'acos' ? res(Math.acos(a.v), -1 / Math.sqrt(1 - a.v * a.v))
            : res(Math.atan(a.v), 1 / (1 + a.v * a.v));
        q.угол = true; return q;
      }
      case 'sqrt': {
        if (a.v < 0) throw Failure('корень из отрицательного', n.position_ || 0);
        return Q(Math.sqrt(a.v), dMul(a.d, 0.5), gMul(a.g, a.v === 0 ? 0 : 0.5 / Math.sqrt(a.v)));
      }
      case 'ln': case 'lg': {
        dimless('Логарифм');
        if (a.v <= 0) throw Failure('логарифм берут только от положительного', n.position_ || 0);
        const k = f === 'ln' ? 1 : 1 / Math.LN10;
        return res(Math.log(a.v) * k, k / a.v);
      }
      case 'exp': { dimless('Экспоненту'); const v = Math.exp(a.v); return res(v, v); }
      case 'abs': return Q(Math.abs(a.v), a.d, gMul(a.g, a.v < 0 ? -1 : 1));
    }
    throw Failure('неизвестная функция ' + f, 0);
  }

  /* ---------------- подбор единицы для ответа ---------------- */
  const DERIVED = [
    ['Н', R_(1, 1, -2)], ['Дж', R_(2, 1, -2)], ['Вт', R_(2, 1, -3)], ['Па', R_(-1, 1, -2)],
    ['Кл', R_(0, 0, 1, 1)], ['В', R_(2, 1, -3, -1)], ['Ом', R_(2, 1, -3, -2)], ['Ф', R_(-2, -1, 4, 2)],
    ['Тл', R_(0, 1, -2, -1)], ['Гн', R_(2, 1, -2, -2)], ['Вб', R_(2, 1, -2, -1)],
    ['м/с', R_(1, 0, -1)], ['м/с²', R_(1, 0, -2)], ['кг·м/с', R_(1, 1, -1)], ['кг/м³', R_(-3, 1)],
    ['Н/м', R_(0, 1, -2)], ['В/м', R_(1, 1, -3, -1)], ['Дж/К', R_(2, 1, -2, 0, -1)], ['Вт/м²', R_(0, 1, -3)],
    ['Ом·м', R_(3, 1, -3, -2)], ['Дж·с', R_(2, 1, -1)], ['кг·м²', R_(2, 1)], ['м²/с', R_(2, 0, -1)],
    ['Н·м²/Кл²', R_(3, 1, -4, -2)], ['Ф/м', R_(-3, -1, 4, 2)], ['Гн/м', R_(1, 1, -2, -2)],
    ['Дж/(моль·К)', R_(2, 1, -2, 0, -1, -1)], ['Дж/(кг·К)', R_(2, 0, -2, 0, -1)], ['Дж/кг', R_(2, 0, -2)],
    ['А/м²', R_(-2, 0, 0, 1)], ['Кл/м²', R_(-2, 0, 1, 1)], ['1/моль', R_(0, 0, 0, 0, 0, -1)],
  ];
  const PREFIXABLE = { 'м': 1, 'с': 1, 'Н': 1, 'Дж': 1, 'Вт': 1, 'Па': 1, 'Кл': 1, 'В': 1, 'Ом': 1, 'Ф': 1, 'Тл': 1, 'Гн': 1, 'Вб': 1, 'А': 1, 'Гц': 1 };
  const POWERS = n => String(n).split('').map(c => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '.': '·' }[c] || c)).join('');

  function pickUnit(d) {
    if (dDimensionless(d)) return { текст: '', f: 1, simpleOne: false };
    for (const [name_, dd] of DERIVED) if (dEqual(d, dd)) return { текст: name_, f: 1, simpleOne: !!PREFIXABLE[name_] };
    // из основных: кг·м²/(с³·А)
    const numer = [], denom = [];
    d.forEach((p, i) => {
      if (Math.abs(p) < 1e-9) return;
      const r = Math.round(p * 1000) / 1000;
      const t = BASE[i] + (Math.abs(r) === 1 ? '' : POWERS(Math.abs(r)));
      (r > 0 ? numer : denom).push(t);
    });
    // чтобы кг шёл первым, как принято
    const order = x => x.indexOf('кг') === 0 ? 0 : x.indexOf('м') === 0 ? 1 : 2;
    numer.sort((a, b) => order(a) - order(b));
    let text_ = numer.length ? numer.join('·') : '1';
    if (denom.length) text_ += '/' + (denom.length > 1 ? '(' + denom.join('·') + ')' : denom[0]);
    const simpleOne = numer.length === 1 && !denom.length && PREFIXABLE[numer[0]];
    return { текст: text_, f: 1, simpleOne: !!simpleOne };
  }

  /* ---------------- запись числа ---------------- */
  function powerOfTen(n) { return '10' + POWERS(n); }
  function num(v, signs) {
    if (v === 0) return '0';
    if (!isFinite(v)) return v > 0 ? '∞' : '−∞';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) {
      const e = Math.floor(Math.log10(a));
      let m = v / Math.pow(10, e);
      let t = m.toPrecision(signs || 4);
      if (Math.abs(parseFloat(t)) >= 10) { m /= 10; t = m.toPrecision(signs || 4); return cleanUp(t) + '·' + powerOfTen(e + 1); }
      return cleanUp(t) + '·' + powerOfTen(e);
    }
    return cleanUp(v.toPrecision(signs || 4));
  }
  function cleanUp(t) {
    if (t.indexOf('e') >= 0) t = String(parseFloat(t));
    if (t.indexOf('.') >= 0) t = t.replace(/0+$/, '').replace(/\.$/, '');
    return t.replace('-', '−').replace('.', ',');
  }
  /* Значение ± погрешность по правилам записи результата измерения:
     погрешность — одна значащая цифра (две, если первая 1 или 2), значение
     округлено до того же разряда. Общий множитель 10ⁿ выносится за скобку. */
  function withError(v, σ) {
    if (!(σ > 0)) return { текст: num(v), sigmaText: '' };
    const resSigma = Math.floor(Math.log10(σ));
    const firstOne = Math.floor(σ / Math.pow(10, resSigma));
    const digits = firstOne <= 2 ? 2 : 1;
    const step_ = resSigma - (digits - 1);                 // разряд последней значащей цифры
    const common = Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && Math.abs(v) > 0) || σ >= 1e5 || σ < 1e-3
      ? Math.floor(Math.log10(Math.max(Math.abs(v), σ))) : 0;
    const rounded = x => Math.round(x / Math.pow(10, step_)) * Math.pow(10, step_);
    const signs = Math.max(0, common - step_);
    // нули в конце здесь значащие: 3,00 ± 0,06, а не 3 ± 0,06
    const fmt = x => (rounded(x) / Math.pow(10, common)).toFixed(signs).replace('-', '−').replace('.', ',');
    const t = fmt(v) + ' ± ' + fmt(σ);
    return { текст: common ? '(' + t + ')·' + powerOfTen(common) : t, sigmaText: fmt(σ) };
  }

  const PREFIX_OUT = [[1e9, 'Г'], [1e6, 'М'], [1e3, 'к'], [1, ''], [1e-3, 'м'], [1e-6, 'мк'], [1e-9, 'н'], [1e-12, 'п']];

  /* Итог: текст ответа, погрешность, запасная запись с приставкой. */
  function formatOut(q, env, target) {
    const σ = sigmaOf(q, env.σ);
    let unitText, f;
    if (target) { unitText = target.текст; f = target.f; }
    else { const e = pickUnit(q.d); unitText = e.текст; f = 1; }
    const v = q.v / f, s = σ / f;
    const gl = withError(v, s);
    const totalOf = {
      v, σ: s, unitOf: unitText, текст: gl.текст + (unitText ? ' ' + unitText : ''),
      relativeOne: s > 0 && v !== 0 ? Math.abs(s / v) : 0, d: q.d, siv: q.v, siσ: σ,
      notesList: env.notesList.slice(), understood: env.understood.map(n => ({ name_: n, whatIs: CONSTS[n].whatIs, v: CONSTS[n].v, d: CONSTS[n].d })),
    };
    // та же величина с приставкой: 3,2·10⁻⁶ Ф = 3,2 мкФ
    if (!target) {
      const e = pickUnit(q.d);
      if (e.simpleOne && v !== 0) {
        const a = Math.abs(v);
        const n2 = PREFIX_OUT.find(([k]) => a >= k * 0.99995 && a / k < 999.95);
        if (n2 && n2[0] !== 1) totalOf.otherwise = withError(v / n2[0], s / n2[0]).текст + ' ' + n2[1] + e.текст;
      }
    }
    if (q.угол) totalOf.otherwise = withError(q.v * 180 / PI_, σ * 180 / PI_).текст + '°';
    return totalOf;
  }

  /* ---------------- вход «как есть»: строка → ответ ---------------- */
  function countUp(line__, variables2) {
    const tree = parseText(line__);
    const env = environment(variables2);
    if (tree.k === 'eq') return compare(tree, env);
    if (tree.k === 'conv') {
      const q = evalNode(tree.a, env);
      const env2 = environment();
      const c = evalNode(tree.to, env2);
      if (Object.keys(c.g).length) throw Failure('в единице перевода не может быть погрешности', 0);
      if (!dEqual(q.d, c.d))
        throw Failure('перевести ' + (dimensionText(q.d) || 'число') + ' в ' + (dimensionText(c.d) || 'число') +
          ' нельзя: у них разная размерность', 0);
      return Object.assign(formatOut(q, env, { текст: tree.текст, f: c.v }), { viewKind: 'число' });
    }
    return Object.assign(formatOut(evalNode(tree, env), env), { viewKind: 'число' });
  }

  /* «Н = кг·м/с²» — проверка размерности. Если стоят числа, сверяются и они. */
  function compare(tree, env) {
    const a = evalNode(tree.a, env), b = evalNode(tree.b, env);
    const converges = dEqual(a.d, b.d);
    const res = { viewKind: 'равенство', converges, слева: dimensionText(a.d), справа: dimensionText(b.d), notesList: env.notesList.slice() };
    if (!converges) {
      const diffs = dSub(a.d, b.d);
      res.diffOf = dimensionText(diffs);
      res.текст = 'Размерности не сходятся: слева ' + (res.слева) + ', справа ' + (res.справа) +
        '. Левая часть больше правой в «' + res.diffOf + '».';
    } else {
      const numbersEqual = Math.abs(a.v - b.v) <= 1e-9 * Math.max(Math.abs(a.v), Math.abs(b.v), 1e-300);
      res.numbersEqual = numbersEqual;
      res.текст = 'Размерности сходятся: обе части — ' + (res.слева === 'безразмерная' ? 'безразмерные' : res.слева) + '.' +
        (numbersEqual ? '' : ' Числа при этом разные: ' + num(a.v) + ' и ' + num(b.v) + '.');
    }
    return res;
  }

  /* Разобрать запись величины из поля ввода: «9,8 м/с²», «2 ± 0,1 кг».
     Возвращает величину с погрешностью в окружении env. */
  function quantity(line__, env) {
    const d = parseText(line__);
    if (d.k === 'eq' || d.k === 'conv') throw Failure('здесь нужна одна величина', 0);
    return evalNode(d, env);
  }

  /* ===================== ФОРМУЛЫ КУРСА: TeX → дерево =====================
     Курс написан TeX-ом для KaTeX. Разбираем подмножество, которым он
     пользуется: \dfrac, \tfrac12, \sqrt, степени и индексы, греческие буквы,
     \sin/\cos/\ln, e^{…}, \Delta x, \bar v, \langle v^2\rangle, штрих d',
     единицы в \text{эВ}. Буквы подряд — это произведение (mgh = m·g·h), как
     в самом TeX. Не разбираем и честно говорим «нельзя»: векторы, интегралы,
     суммы, неравенства, пропорциональность. */
  const GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
    vartheta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
    tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    hbar: 'ħ', ell: 'ℓ',
  };
  const TEX_FUNCS = { sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', ln: 'ln', lg: 'lg', exp: 'exp', arcsin: 'asin', arccos: 'acos', arctan: 'atan', arctg: 'atan' };
  const FORBIDDEN = { vec: 'вектор', int: 'интеграл', oint: 'интеграл', iint: 'интеграл', sum: 'сумма', propto: 'пропорциональность',
    sim: 'пропорциональность', ge: 'неравенство', le: 'неравенство', geq: 'неравенство', leq: 'неравенство', ne: 'неравенство',
    neq: 'неравенство', gg: 'неравенство', ll: 'неравенство', infty: 'бесконечность', to: 'предел', lim: 'предел',
    partial: 'частная производная', nabla: 'векторный оператор', dots: 'многоточие', cdots: 'многоточие', ldots: 'многоточие',
    Leftrightarrow: 'равносильность', leftrightarrow: 'равносильность', times: 'векторное произведение' };

  function texTokens(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\\') {
        const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
        out.push({ t: 'cmd', v: m[1] }); i += m[0].length; continue;
      }
      if (/\s/.test(ch)) { i++; continue; }
      if (/\d/.test(ch)) {
        // 13{,}6 — десятичная запятая в TeX-наборе курса
        const m = /^\d+(?:(?:\{,\}|\.)\d+)?/.exec(s.slice(i));
        out.push({ t: 'num', v: parseFloat(m[0].replace('{,}', '.')), s: m[0] }); i += m[0].length; continue;
      }
      out.push({ t: 'ch', v: ch }); i++;
    }
    return out;
  }

  /* Одна строка курса часто несёт несколько формул: «v_x = …,\qquad v_y = …»
     или формулу с пояснением «\quad(\text{покой})». Режем на верхнем уровне
     и разбираем части по отдельности: вектор в первой не должен лишать
     решения вторую. */
  function parts(tex) {
    const out = []; let depth = 0, cur = '';
    for (let i = 0; i < tex.length; i++) {
      const ch = tex[i];
      if (ch === '{') depth++; else if (ch === '}') depth--;
      if (depth === 0 && ch === '\\') {
        const m = /^\\(qquad|quad)(?![A-Za-z])/.exec(tex.slice(i));
        if (m) { out.push(cur); cur = ''; i += m[0].length - 1; continue; }
      }
      cur += ch;
    }
    out.push(cur);
    const cleanOnes = out.map(x => x.replace(/^[\s,;]+|[\s,;]+$/g, '').replace(/(\\[,;! ])+$/g, '').trim())
      .filter(x => x && !/^\(\s*\\text/.test(x))
      /* условие в скобках в конце: «\ (r>R)», «\ (T=\text{const})». Только
         после пробела и только со сравнением или словом внутри — иначе
         срезалась бы скобка самой формулы: R\left(…\right), \ (1+\rho). */
      .map(x => x.replace(/(\\ |\s)\s*\(((?:[^()]*(?:[<>]|\\[lg]e(?![A-Za-z])|=\s*\\text\{const\})[^()]*)|\s*\\text[^()]*)\)\s*$/, '').trim());
    // эффект Доплера: v ± u над v ∓ u — это две формулы
    const totalOf = [];
    for (const x of cleanOnes) {
      if (/\\(pm|mp)(?![A-Za-z])/.test(x)) {
        totalOf.push(x.replace(/\\pm(?![A-Za-z])/g, '+').replace(/\\mp(?![A-Za-z])/g, '-'));
        totalOf.push(x.replace(/\\pm(?![A-Za-z])/g, '-').replace(/\\mp(?![A-Za-z])/g, '+'));
      } else totalOf.push(x);
    }
    return totalOf;
  }
  function fromTeX(tex) {
    const pieces = parts(tex);
    const all = []; let firstOne = null;
    for (const chunk of pieces) {
      try { all.push.apply(all, fromTeXSingle(chunk)); }
      catch (e) { if (!firstOne) firstOne = e; }
    }
    /* «a₀ = 0,0529 нм», «Z = 2» — это значения, а не формулы: решать в них
       нечего. Оставляем равенства, где величин хотя бы две. */
    const formulas = all.filter(eq => variables(eq).length >= 2);
    if (!formulas.length) {
      if (firstOne) throw firstOne;
      const e = Failure('это значение, а не формула'); e.notAllowed = 'значение'; throw e;
    }
    return formulas;
  }
  function fromTeXSingle(tex) {
    /* Производные и дифференциалы: dx/dt, dW = P dV. Буквы здесь не
       множители — d·x/(d·t) «сократилось» бы в x/t, а это другая физика.
       Такие формулы не решаем. Одиночное dF (расстояние на фокус в формуле
       линзы) — обычное произведение, его не трогаем. */
    const fractionD = /\\[dt]?frac\{d(\^\{?\d\}?)?(\\[A-Za-z]+|[A-Za-z])[^{}]*\}\{d(\\[A-Za-z]+|[A-Za-z])/;
    const diff = (tex.match(/(^|[^A-Za-z\\'])d(?:[A-Z]|\\(?!sin|cos|tan|ln|lg|exp|cdot|dfrac|frac|tfrac|text|mathrm|left|right|quad|qquad)[A-Za-z]+)/g) || []).length;
    if (fractionD.test(tex) || diff >= 2) { const e = Failure('в формуле производная — её так не решить'); e.notAllowed = 'производная'; throw e; }
    const t2 = texTokens(tex);
    let i = 0;
    const notAllowed = whatIs => { const e = Failure('в формуле ' + whatIs + ' — её так не решить'); e.notAllowed = whatIs; throw e; };
    const isIt = (t, v) => t2[i] && t2[i].t === t && (v === undefined || t2[i].v === v);
    const skip = () => {
      for (;;) {
        if (isIt('cmd') && /^(,|;|!|:|quad|qquad|left|right|bigl|bigr|Bigl|Bigr|big|Big|displaystyle| )$/.test(t2[i].v)) {
          // \left и \right съедают следующий разделитель как обычную скобку
          if (/^(left|right|bigl|bigr|Bigl|Bigr|big|Big)$/.test(t2[i].v)) { i++; if (isIt('ch', '.')) i++; continue; }
          if (t2[i].v === 'quad' || t2[i].v === 'qquad') return;
          i++; continue;
        }
        return;
      }
    };
    function groupOf() {
      // {…} или одна лексема (\tfrac12, \sqrt2)
      skip();
      if (isIt('ch', '{')) {
        i++;
        const a = sum();
        skip();
        if (!isIt('ch', '}')) notAllowed('непонятная запись');
        i++; return a;
      }
      // \tfrac12, \sqrt2: без скобок аргумент — одна цифра
      if (isIt('num') && /^\d\d+$/.test(t2[i].s)) {
        const x = t2[i];
        t2[i] = { t: 'num', v: parseFloat(x.s.slice(1)), s: x.s.slice(1) };
        return { k: 'num', v: parseFloat(x.s[0]) };
      }
      return atomSingle();
    }
    function rawData() {
      // содержимое {…} как текст — для индексов и \text
      if (!isIt('ch', '{')) { const x = t2[i++]; return x.t === 'cmd' ? '\\' + x.v : String(x.v); }
      let depth = 0, t = '';
      do {
        const x = t2[i++];
        if (x.t === 'ch' && x.v === '{') { depth++; if (depth > 1) t += '{'; continue; }
        if (x.t === 'ch' && x.v === '}') { depth--; if (depth > 0) t += '}'; continue; }
        t += x.t === 'cmd' ? '\\' + x.v + (/^[A-Za-z]/.test(x.v) ? ' ' : '') : String(x.v);
      } while (depth > 0 && i < t2.length);
      return t.trim();
    }
    function equalities() {
      const parts2 = [sum()];
      for (;;) {
        skip();
        if (isIt('ch', '=') || (isIt('cmd', 'approx'))) { i++; parts2.push(sum()); continue; }
        if (isIt('cmd', 'Rightarrow')) { i++; return equalities(); }       // берём вывод, а не посылку
        // «d = … ≤ w/2»: равенство до знака неравенства годится, хвост — нет
        if (isIt('cmd') && /^(le|ge|leq|geq)$/.test(t2[i].v) || isIt('ch', '<') || isIt('ch', '>')) { i = t2.length; break; }
        if (isIt('cmd', 'quad') || isIt('cmd', 'qquad') || isIt('ch', ',')) { i = t2.length; break; }
        break;
      }
      if (i < t2.length) notAllowed('непонятная запись «' + (t2[i].t === 'cmd' ? '\\' + t2[i].v : t2[i].v) + '»');
      if (parts2.length < 2) notAllowed('нет знака равенства');
      // цепочка A = B = C → A = B, A = C; «= const» значения не несёт
      const hasConst = n => { let yes = false; walk(n, m => { if (m.k === 'const') yes = true; }); return yes; };
      const valid = parts2.filter(h => !hasConst(h));
      const out = [];
      for (let k = 1; k < valid.length; k++) out.push({ k: 'eq', a: valid[0], b: valid[k] });
      if (!out.length) notAllowed('равенство постоянной без значения');
      return out;
    }
    function sum() {
      skip();
      let a;
      if (isIt('ch', '-')) { i++; a = { k: 'neg', a: deriv() }; }
      else { if (isIt('ch', '+')) i++; a = deriv(); }
      for (;;) {
        skip();
        if (isIt('ch', '+')) { i++; a = { k: '+', a, b: deriv() }; continue; }
        if (isIt('ch', '-')) { i++; a = { k: '-', a, b: deriv() }; continue; }
        if (isIt('cmd', 'pm')) notAllowed('знак ±');
        return a;
      }
    }
    function deriv() {
      let a = compare_();
      for (;;) {
        skip();
        if (isIt('cmd', 'cdot')) { i++; a = { k: '*', a, b: compare_() }; continue; }
        if (isIt('ch', '/')) { i++; a = { k: '/', a, b: compare_() }; continue; }
        return a;
      }
    }
    function begin() {
      skip();
      const x = t2[i]; if (!x) return false;
      if (x.t === 'num') return true;
      if (x.t === 'ch') return /[A-Za-z(|[]/.test(x.v) || x.v === '{';
      if (x.t === 'cmd') return !/^(cdot|approx|Rightarrow|quad|qquad|right|pm)$/.test(x.v);
      return false;
    }
    function compare_() {
      const items = [power()];
      while (begin() && !(isIt('ch', '|') && items.length && openModule)) items.push(power());
      return items.length === 1 ? items[0] : { k: 'jux', items };
    }
    let openModule = false;
    function power(noPower) {
      let a = atomSingle();
      for (;;) {
        if (isIt('ch', '^') && !noPower) {
          i++;
          const b = groupOf();
          a = { k: '^', a, b };
          continue;
        }
        return a;
      }
    }
    function funcArgument() {
      // \sin\theta, \sin 2\theta, \cos^2\theta, \sin(90^\circ-\theta)
      skip();
      if (isIt('ch', '(')) { return power(); }
      const items = [];
      const fnNext = () => (isIt('cmd') && TEX_FUNCS[t2[i].v]) ||
        (isIt('cmd', 'mathrm') && t2[i + 2] && /^(t|c)$/.test(t2[i + 2].v) && t2[i + 3] && /^(g|t)$/.test(t2[i + 3].v));
      while (begin() && !fnNext() && !(items.length && isIt('ch', '('))) items.push(power());
      if (!items.length) notAllowed('функция без аргумента');
      return items.length === 1 ? items[0] : { k: 'jux', items };
    }
    function variable(name_) {
      // индекс и штрихи
      let complete = name_;
      for (;;) {
        if (isIt('ch', '_')) { i++; complete += '_{' + rawData() + '}'; continue; }
        if (isIt('ch', "'")) { i++; complete += "'"; continue; }
        break;
      }
      // U(x), A(\omega), \psi_n(x) — обозначение функции, а не U·x
      const argSingle = t2[i + 1] && ((t2[i + 1].t === 'ch' && /^[A-Za-z]$/.test(t2[i + 1].v)) || (t2[i + 1].t === 'cmd' && GREEK[t2[i + 1].v]));
      if (isIt('ch', '(') && argSingle && t2[i + 2] && t2[i + 2].t === 'ch' && t2[i + 2].v === ')') {
        complete += '(' + (t2[i + 1].t === 'cmd' ? '\\' + t2[i + 1].v : t2[i + 1].v) + ')'; i += 3;
      }
      return { k: 'var', name_: complete };
    }
    function atomSingle() {
      skip();
      const x = t2[i];
      if (!x) notAllowed('формула оборвалась');
      if (x.t === 'num') { i++; return { k: 'num', v: x.v }; }
      if (x.t === 'ch') {
        if (x.v === '(' || x.v === '[') {
          i++; const a = sum(); skip();
          if (!(isIt('ch', ')') || isIt('ch', ']'))) notAllowed('непарная скобка');
          i++; return a;
        }
        if (x.v === '{') { return groupOf(); }
        if (x.v === '|') {
          i++; const was = openModule; openModule = true;
          const a = sum(); openModule = was; skip();
          if (!isIt('ch', '|')) notAllowed('непарный модуль');
          i++; return { k: 'fn', f: 'abs', a };
        }
        if (/[A-Za-z]/.test(x.v)) {
          i++;
          // e^{…} с буквами в показателе — экспонента; e^2 — заряд в квадрате
          if (x.v === 'e' && isIt('ch', '^')) {
            const saved = i; i++;
            const display_ = groupOf();
            if (hasVariables(display_)) return { k: 'fn', f: 'exp', a: display_ };
            i = saved;
          }
          return variable(x.v);
        }
        if (x.v === '<' || x.v === '>') notAllowed('неравенство');
        notAllowed('непонятный знак «' + x.v + '»');
      }
      // команды
      const c = x.v; i++;
      if (/^(dots|cdots|ldots)$/.test(c)) return { k: 'const' };   // «+…» — часть без значения
      if (FORBIDDEN[c]) notAllowed(FORBIDDEN[c]);
      if (c === 'frac' || c === 'dfrac' || c === 'tfrac') { const a = groupOf(), b = groupOf(); return { k: '/', a, b }; }
      if (c === 'sqrt') {
        let n = 2;
        if (isIt('ch', '[')) { i++; const x2 = t2[i++]; n = x2.v; if (!isIt('ch', ']')) notAllowed('корень'); i++; }
        return { k: '^', a: groupOf(), b: { k: 'num', v: 1 / n } };
      }
      if (TEX_FUNCS[c]) {
        // \cos^2\theta — степень стоит до аргумента, а относится к значению
        let stt = null;
        if (isIt('ch', '^')) { i++; stt = groupOf(); }
        const f = { k: 'fn', f: TEX_FUNCS[c], a: funcArgument() };
        return stt ? { k: '^', a: f, b: stt } : f;
      }
      if (c === 'mathrm' || c === 'text' || c === 'mathcal' || c === 'operatorname') {
        const t = rawData();
        const rm = { tg: 'tan', ctg: 'cot', arctg: 'atan', arcctg: null, sh: null }[t];
        if (c === 'mathrm' && rm) { const f = { k: 'fn', f: rm }; f.a = funcArgument(); return f; }
        if (c === 'text' && unitOf(t)) return { k: 'unit', w: t };
        if (c === 'text' && t === 'const') return { k: 'const' };
        if (c === 'text' && unitsAsString(t)) return { k: 'units', w: t };
        if (c === 'text') notAllowed('слово «' + t + '»');
        if (c === 'mathcal') return variable(t === 'E' ? 'ℰ' : t);
        return variable(t);
      }
      if (c === 'circ') return { k: 'unit', w: '°' };
      if (c === 'bar' || c === 'overline') { const t = rawData(); return variable('\\bar{' + t + '}'); }
      if (c === 'dot' || c === 'ddot') { const t = rawData(); return variable('\\' + c + '{' + t + '}'); }
      if (c === 'Delta' && (isIt('ch') && /[A-Za-z]/.test(t2[i].v) || isIt('cmd') && GREEK[t2[i].v])) {
        const t = t2[i].t === 'cmd' ? '\\' + t2[i].v : t2[i].v; i++;
        return variable('\\Delta ' + t);
      }
      if (c === 'langle') {
        let t = ''; while (i < t2.length && !isIt('cmd', 'rangle')) { const y = t2[i++]; t += y.t === 'cmd' ? '\\' + y.v + ' ' : String(y.v); }
        if (!isIt('cmd', 'rangle')) notAllowed('непарная скобка ⟨');
        i++; return variable('\\langle ' + t.trim() + '\\rangle');
      }
      if (c === 'pi') return { k: 'num', v: PI_, pi: true };
      if (GREEK[c]) return variable('\\' + c);
      notAllowed('команда \\' + c);
    }
    function hasVariables(n) { let yes = false; walk(n, m => { if (m.k === 'var') yes = true; }); return yes; }
    return equalities();
  }

  function walk(n, f) {
    if (!n || typeof n !== 'object') return;
    f(n);
    if (n.a) walk(n.a, f);
    if (n.b) walk(n.b, f);
    if (n.items) n.items.forEach(x => walk(x, f));
  }
  function variables(n) {
    const out = [];
    walk(n, m => { if (m.k === 'var' && out.indexOf(m.name_) < 0) out.push(m.name_); });
    return out;
  }
  function howMany(n, name_) { let k = 0; walk(n, m => { if (m.k === 'var' && m.name_ === name_) k++; }); return k; }

  /* ---------------- дерево → TeX (для показа выраженной формулы) ---------------- */
  const HIGHER = { '+': 1, '-': 1, 'neg': 2, '*': 3, 'jux': 3, '/': 3, '^': 5, 'fn': 6 };
  function toTeX(n, kin) {
    const s = n.k === 'num' || n.k === 'var' || n.k === 'unit' ? 9 : (HIGHER[n.k] || 9);
    const paren = t => (kin !== undefined && s < kin) ? '\\left(' + t + '\\right)' : t;
    switch (n.k) {
      case 'num': return n.pi ? '\\pi' : texNumber(n.v);
      case 'var': return n.name_;
      case 'unit': case 'units': return '\\text{' + n.w + '}';
      case 'neg': return paren('-' + toTeX(n.a, 3));
      case '+': return paren(toTeX(n.a, 1) + '+' + toTeX(n.b, 2));
      case '-': return paren(toTeX(n.a, 1) + '-' + toTeX(n.b, 2));
      case '*': return paren(toTeX(n.a, 3) + '\\cdot ' + toTeX(n.b, 4));
      case 'jux': return paren(n.items.map((x, k) => {
        // \dfrac сама себе скобки: 2\pi\dfrac{m}{k} читается без (…)
        const t = toTeX(x, x.k === '/' ? 3 : 4);
        return k && /^[\d.]/.test(t) ? '\\cdot ' + t : (k ? ' ' : '') + t;
      }).join(''));
      case '/': return paren('\\dfrac{' + toTeX(n.a) + '}{' + toTeX(n.b) + '}');
      case '^': {
        if (n.b.k === 'num' && Math.abs(n.b.v - 0.5) < 1e-12) return '\\sqrt{' + toTeX(n.a) + '}';
        if (n.b.k === 'num' && Math.abs(n.b.v - 1 / 3) < 1e-12) return '\\sqrt[3]{' + toTeX(n.a) + '}';
        if (n.b.k === '/' && n.b.a.k === 'num' && n.b.a.v === 1 && n.b.b.k === 'num' && n.b.b.v === 2) return '\\sqrt{' + toTeX(n.a) + '}';
        return paren(toTeX(n.a, 6) + '^{' + toTeX(n.b) + '}');
      }
      case 'fn': {
        const name_ = { sin: '\\sin', cos: '\\cos', tan: '\\operatorname{tg}', cot: '\\operatorname{ctg}', asin: '\\arcsin', acos: '\\arccos',
          atan: '\\operatorname{arctg}', ln: '\\ln', lg: '\\lg', exp: 'e', sqrt: '\\sqrt', abs: '' }[n.f];
        if (n.f === 'exp') return 'e^{' + toTeX(n.a) + '}';
        if (n.f === 'abs') return '\\left|' + toTeX(n.a) + '\\right|';
        if (n.f === 'sqrt') return '\\sqrt{' + toTeX(n.a) + '}';
        return paren(name_ + '\\left(' + toTeX(n.a) + '\\right)');
      }
      case 'eq': return toTeX(n.a) + '=' + toTeX(n.b);
    }
    return '?';
  }
  function texNumber(v) {
    if (Math.abs(v - Math.round(v)) < 1e-12) return String(Math.round(v));
    for (const q of [2, 3, 4, 6, 8]) if (Math.abs(v * q - Math.round(v * q)) < 1e-12) return '\\tfrac{' + Math.round(v * q) + '}{' + q + '}';
    return String(+v.toPrecision(6)).replace('.', '{,}');
  }

  /* ---------------- решение ----------------
     Если неизвестное входит в формулу один раз — выражаем его, обращая
     действия по пути от корня к неизвестному. Два раза и больше — ищем
     корни численно; размерность неизвестного тогда выводим из самой формулы. */
  const N = v => ({ k: 'num', v });
  function express(eq, x) {
    const inLeft = howMany(eq.a, x), inRight = howMany(eq.b, x);
    if (inLeft + inRight !== 1) return null;
    let node = inLeft ? eq.a : eq.b, acc = inLeft ? eq.b : eq.a;
    const notesList = [];
    for (let step_ = 0; step_ < 200; step_++) {
      if (node.k === 'var' && node.name_ === x) return { k: 'eq', a: node, b: acc, notesList };
      const v2 = m => howMany(m, x) > 0;
      switch (node.k) {
        case '+': if (v2(node.a)) { acc = { k: '-', a: acc, b: node.b }; node = node.a; } else { acc = { k: '-', a: acc, b: node.a }; node = node.b; } break;
        case '-': if (v2(node.a)) { acc = { k: '+', a: acc, b: node.b }; node = node.a; } else { acc = { k: '-', a: node.a, b: acc }; node = node.b; } break;
        case 'neg': acc = { k: 'neg', a: acc }; node = node.a; break;
        case '*': if (v2(node.a)) { acc = { k: '/', a: acc, b: node.b }; node = node.a; } else { acc = { k: '/', a: acc, b: node.a }; node = node.b; } break;
        case 'jux': {
          const k = node.items.findIndex(v2);
          const otherItems = node.items.filter((_, j) => j !== k);
          acc = { k: '/', a: acc, b: otherItems.length === 1 ? otherItems[0] : { k: 'jux', items: otherItems } };
          node = node.items[k]; break;
        }
        case '/': if (v2(node.a)) { acc = { k: 'jux', items: [acc, node.b] }; node = node.a; } else { acc = { k: '/', a: node.a, b: acc }; node = node.b; } break;
        case '^':
          if (v2(node.a)) {
            if (node.b.k === 'num' && Math.abs(node.b.v % 2) === 0) notesList.push('из чётной степени взят положительный корень');
            acc = { k: '^', a: acc, b: node.b.k === 'num' ? N(1 / node.b.v) : { k: '/', a: N(1), b: node.b } };
            node = node.a;
          } else {
            acc = { k: '/', a: { k: 'fn', f: 'ln', a: acc }, b: { k: 'fn', f: 'ln', a: node.a } };
            node = node.b;
          }
          break;
        case 'fn': {
          const inverse = { sin: 'asin', cos: 'acos', tan: 'atan', asin: 'sin', acos: 'cos', atan: 'tan', exp: 'ln', ln: 'exp' }[node.f];
          if (node.f === 'sin' || node.f === 'cos') notesList.push('у ' + (node.f === 'sin' ? 'арксинуса' : 'арккосинуса') + ' взято главное значение; второй угол — ' + (node.f === 'sin' ? '180° минус этот' : 'тот же с минусом'));
          if (node.f === 'lg') acc = { k: '^', a: N(10), b: acc };
          else if (node.f === 'sqrt') acc = { k: '^', a: acc, b: N(2) };
          else if (node.f === 'abs') { notesList.push('модуль снят: взят положительный вариант'); }
          else if (inverse) acc = { k: 'fn', f: inverse, a: acc };
          else return null;
          node = node.a; break;
        }
        default: return null;
      }
    }
    return null;
  }

  /* Размерность с одним неизвестным показателем: d = a + b·x, где x —
     размерность искомой величины. Сложение требует равенства — отсюда x. */
  function deriveDimension(eq, x, valuesOf) {
    let found = null;
    const lvl = (p, q) => {           // p и q — {a, b}
      const db = p.b - q.b;
      if (Math.abs(db) > 1e-12) {
        const d = dMul(dSub(q.a, p.a), 1 / db);
        if (found && !dEqual(found, d)) throw Failure('размерности в формуле не сходятся при этих единицах', 0);
        found = d;
      } else if (!dEqual(p.a, q.a) && (found === null || !dEqual(dAdd(p.a, dMul(found, p.b)), dAdd(q.a, dMul(found, q.b)))))
        throw Failure('размерности в формуле не сходятся: складываются ' + dimensionText(p.a) + ' и ' + dimensionText(q.a), 0);
    };
    const r = n => {
      switch (n.k) {
        case 'num': return { a: zero(), b: 0 };
        case 'unit': { const e = unitOf(n.w); return { a: e.d, b: 0 }; }
        case 'units': return { a: evalNode(parseText(n.w), environment()).d, b: 0 };
        case 'var': return n.name_ === x ? { a: zero(), b: 1 } : { a: valuesOf[n.name_].d, b: 0 };
        case 'neg': return r(n.a);
        case '+': case '-': { const a = r(n.a), b = r(n.b); lvl(a, b); return a.b ? a : b; }
        case '*': { const a = r(n.a), b = r(n.b); return { a: dAdd(a.a, b.a), b: a.b + b.b }; }
        case 'jux': return n.items.map(r).reduce((a, b) => ({ a: dAdd(a.a, b.a), b: a.b + b.b }));
        case '/': { const a = r(n.a), b = r(n.b); return { a: dSub(a.a, b.a), b: a.b - b.b }; }
        case '^': {
          // неизвестное в показателе: показатель безразмерен, значит и само неизвестное
          if (howMany(n.b, x) > 0) {
            if (found && !dEqual(found, zero())) throw Failure('размерности в формуле не сходятся при этих единицах', 0);
            found = zero(); r(n.a); return { a: zero(), b: 0 };
          }
          const a = r(n.a); const p = asNumber(n.b, valuesOf); return { a: dMul(a.a, p), b: a.b * p };
        }
        case 'fn': if (n.f === 'sqrt') { const a = r(n.a); return { a: dMul(a.a, 0.5), b: a.b * 0.5 }; }
          if (n.f === 'abs') return r(n.a);
          return { a: zero(), b: 0 };
        case 'eq': { const a = r(n.a), b = r(n.b); lvl(a, b); return a; }
      }
      return { a: zero(), b: 0 };
    };
    r(eq);
    return found || zero();
  }
  function asNumber(n, valuesOf) {
    const env = environment(valuesOf);
    try { return evalNode(n, env).v; } catch (e) { return NaN; }
  }

  /* Масштаб слагаемых: чтобы «0 = 10⁻¹⁷» считалось равенством, невязку
     сравниваем с самыми крупными слагаемыми формулы, а не с нулём. */
  function nodeScale(n, env) {
    let m = 0;
    walk(n, x => { if (x.k === '+' || x.k === '-') { try { m = Math.max(m, Math.abs(evalNode(x.a, env).v), Math.abs(evalNode(x.b, env).v)); } catch (e) {} } });
    return m;
  }

  /* Упрощение выраженной формулы для показа: g = L/(T/2π)² → 4π²L/T².
     Только перестановки, которые не меняют значения. */
  function simplify(n) {
    if (!n || typeof n !== 'object') return n;
    const u = Object.assign({}, n);
    if (u.a) u.a = simplify(u.a);
    if (u.b) u.b = simplify(u.b);
    if (u.items) u.items = u.items.map(simplify);
    const num2 = x => x && x.k === 'num' && !x.pi;
    const mult = x => x.k === 'jux' ? x.items : x.k === '*' ? mult(x.a).concat(mult(x.b)) : [x];
    const isPi = x => (x.k === 'num' && x.pi) || (x.k === '^' && x.a.k === 'num' && x.a.pi);
    const deriv = listOf => {
      // порядок как в учебнике: число, потом π, потом буквы
      const numbers = listOf.filter(num2);
      const otherItems = listOf.filter(x => !num2(x) && isPi(x)).concat(listOf.filter(x => !num2(x) && !isPi(x)));
      const k = numbers.reduce((a, x) => a * x.v, 1);
      const all = (Math.abs(k - 1) < 1e-15 && otherItems.length ? [] : [N(k)]).concat(otherItems);
      return all.length === 1 ? all[0] : { k: 'jux', items: all };
    };
    switch (u.k) {
      case 'jux': case '*': {
        // (a/b)·c → a·c/b: одна дробь читается лучше, чем дробь с хвостом
        const m = mult(u), fractions = m.filter(x => x.k === '/');
        if (!fractions.length) return deriv(m);
        const topOf = m.filter(x => x.k !== '/').concat([].concat(...fractions.map(d => mult(d.a))));
        const bottomPart = [].concat(...fractions.map(d => mult(d.b)));
        return simplify({ k: '/', a: deriv(topOf), b: deriv(bottomPart) });
      }
      case '^':
        if (u.b.k === 'num' && u.b.v === 1) return u.a;
        if (num2(u.a) && u.b.k === 'num') { const v = Math.pow(u.a.v, u.b.v); if (Math.abs(v - Math.round(v)) < 1e-12) return N(Math.round(v)); }
        if (u.a.k === '^' && u.b.k === 'num' && u.a.b.k === 'num') return simplify({ k: '^', a: u.a.a, b: N(u.a.b.v * u.b.v) });
        // (a/b)² → a²/b²; корень из дроби оставляем корнем: √(m/k) читается лучше √m/√k
        if (u.b.k === 'num' && Number.isInteger(u.b.v) && u.a.k === '/') return simplify({ k: '/', a: { k: '^', a: u.a.a, b: u.b }, b: { k: '^', a: u.a.b, b: u.b } });
        if (u.b.k === 'num' && Number.isInteger(u.b.v) && (u.a.k === 'jux' || u.a.k === '*')) return simplify(deriv(mult(u.a).map(x => ({ k: '^', a: x, b: u.b }))));
        return u;
      case '/':
        if (u.b.k === 'num' && u.b.v === 1) return u.a;
        if (u.b.k === '/') return simplify({ k: '/', a: deriv(mult(u.a).concat(mult(u.b.b))), b: u.b.a });
        if (u.a.k === '/') return simplify({ k: '/', a: u.a.a, b: deriv(mult(u.a.b).concat(mult(u.b))) });
        return u;
      case '-':
        if (u.a.k === 'num' && u.a.v === 0) return { k: 'neg', a: u.b };
        // x − (x₀ + v₀t) → x − x₀ − v₀t;  a − (b − c) → a − b + c
        if (u.b.k === '+') return simplify({ k: '-', a: { k: '-', a: u.a, b: u.b.a }, b: u.b.b });
        if (u.b.k === '-') return simplify({ k: '+', a: { k: '-', a: u.a, b: u.b.a }, b: u.b.b });
        return u;
      case 'neg':
        if (u.a.k === 'neg') return u.a.a;
        return u;
    }
    return u;
  }

  /* Вся работа: формула (узел eq), имя неизвестного, строки с величинами.
     Возвращает выражение (TeX), ответ с погрешностью и заметки. */
  function solveFor(eq, x, inputs) {
    const env = environment();
    const valuesOf = {};
    for (const name_ of variables(eq)) {
      if (name_ === x) continue;
      const line__ = inputs[name_];
      if (line__ === undefined || String(line__).trim() === '') throw Failure('не задано: ' + name_, 0, name_);
      try { valuesOf[name_] = quantity(line__, env); }
      catch (e) { e.fieldOf = name_; throw e; }
    }
    env.perUnit = valuesOf;
    const expr = express(eq, x);
    if (expr) {
      const q = evalNode(expr.b, env);
      /* Проверка подстановкой. Возведение в квадрат (уход из-под корня)
         добавляет посторонний корень: при таких значениях настоящего решения
         может не быть, а выражение его всё равно «найдёт». */
      const v2 = Object.assign({}, valuesOf); v2[x] = Q(q.v, q.d);
      const e2 = environment(v2);
      const l = evalNode(eq.a, e2).v, p = evalNode(eq.b, e2).v;
      if (!(Math.abs(l - p) <= 1e-7 * Math.max(Math.abs(l), Math.abs(p)) + 1e-12 * nodeScale(eq, e2)))
        throw Failure('при этих значениях у формулы нет решения', 0);
      const answer = formatOut(q, env);
      answer.notesList = expr.notesList.concat(answer.notesList);
      return { way: 'выражено', tex: x + '=' + toTeX(simplify(expr.b)), ответ: answer };
    }
    // численно
    const dX = deriveDimension(eq, x, valuesOf);
    const F = xv => {
      const v = Object.assign({}, valuesOf); v[x] = Q(xv, dX, { '__x': 1 });
      const e2 = environment(v); e2.σ = env.σ;
      const a = evalNode(eq.a, e2), b = evalNode(eq.b, e2);
      return { v: a.v - b.v, g: gAdd(a.g, 1, b.g, -1), scaleOf: Math.abs(a.v) + Math.abs(b.v) };
    };
    const roots = [];
    const probes = [0];
    for (let e = -30; e <= 30; e += 0.125) { const t = Math.pow(10, e); probes.push(t, -t); }
    probes.sort((a, b) => a - b);
    let prev = null;
    for (const t of probes) {
      let f; try { f = F(t).v; } catch (err) { prev = null; continue; }
      if (!isFinite(f)) { prev = null; continue; }
      if (f === 0) roots.push(t);
      else if (prev && Math.sign(f) !== Math.sign(prev.f)) {
        let lo = prev.t, hi = t, flo = prev.f;
        for (let k = 0; k < 200; k++) {
          const mid = (lo + hi) / 2; const fm = F(mid).v;
          if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
        }
        const r = (lo + hi) / 2, fr = F(r);
        if (Math.abs(fr.v) <= 1e-7 * Math.max(fr.scaleOf, 1e-300)) roots.push(r);   // не полюс
      }
      prev = { t, f };
    }
    const unique = [];
    for (const r of roots) if (!unique.some(u => Math.abs(u - r) <= 1e-9 * Math.max(Math.abs(r), 1e-300))) unique.push(r);
    if (!unique.length) throw Failure('при этих значениях у формулы нет решения', 0);
    unique.sort((a, b) => (b > 0) - (a > 0) || Math.abs(a) - Math.abs(b));
    const answers = unique.slice(0, 3).map(r => {
      const f = F(r);
      const dFdx = f.g.__x;
      const g = {};
      for (const k in f.g) if (k !== '__x') g[k] = -f.g[k] / dFdx;
      return formatOut(Q(r, dX, g), env);
    });
    const answer = answers[0];
    if (answers.length > 1) answer.others = answers.slice(1).map(a => a.текст);
    answer.notesList = [ 'неизвестное входит в формулу ' + (howMany(eq, x)) + ' раза — корень найден численно' ].concat(answer.notesList);
    return { way: 'численно', tex: null, ответ: answer };
  }

  /* Чего не хватает до нужной размерности: надо Дж, есть Н → «не хватает
     множителя м». Для подсказки в ответах задач. */
  function missing(dNeed, dHas) {
    const r = dSub(dNeed, dHas);
    const nonZero = r.map((x, i) => [x, i]).filter(([x]) => Math.abs(x) > 1e-9);
    if (nonZero.length === 1 && Math.abs(Math.abs(nonZero[0][0]) - 1) < 1e-9) {
      const [x, i] = nonZero[0];
      return x > 0 ? 'не хватает множителя «' + BASE[i] + '»' : 'лишний множитель «' + BASE[i] + '»';
    }
    return 'разница — ' + (pickUnit(r).текст || 'безразмерная');
  }

  /* Ответ задачи: голое число — в единицах задачи; с единицами — переводим
     и сверяем размерность. Единица задачи вроде «×10³ км», «10¹¹ м⁻³», «раз». */
  function problemAnswer(line__, problemUnit) {
    const s = String(line__).trim().replace(/[−–]/g, '-');
    if (/^[-+]?\d[\d ]*(?:[.,]\d+)?(?:[eE][-+]?\d+)?$/.test(s)) return { u: parseFloat(s.replace(/ /g, '').replace(',', '.')) };
    let q;
    try { q = countUp(s); } catch (e) { return { ошибка: e.message }; }
    if (q.viewKind !== 'число') return { ошибка: 'нужна одна величина, без знака =' };
    let c;
    const t = String(problemUnit || '').replace(/^×\s*/, '').trim();
    try { c = t && t !== 'раз' ? countUp(t) : { siv: 1, d: zero() }; } catch (e) { return { ошибка: 'введите число в «' + problemUnit + '»' }; }
    if (!dEqual(q.d, c.d))
      return { dimensionOf: true, exists: dimensionText(q.d), needed_: dimensionText(c.d), hintText: missing(c.d, q.d) };
    return { u: q.siv / c.siv, converted: true };
  }

  return {
    countUp, parseText, quantity, missing, problemAnswer, environment, evalNode, formatOut, fromTeX, variables, howMany,
    выразить: express, solveFor, toTeX, unitOf, pickUnit, dimensionText, число: num, withError, sigmaOf,
    dEqual, CONSTS, UNITS_TABLE,
  };
})();
