/* Законы сохранения и точные решения на ДОЛГОМ счёте.
   ===================================================
   physics.mjs сверяет показания с формулами в отдельные моменты. Здесь
   сцены прогоняются десятки секунд модельного времени, и проверяется то,
   что не должно «уплывать»: энергия, импульс, момент импульса, центр масс,
   нормировка. Плюс общее правило: draw ничего не меняет в состоянии.

   Запуск:  npm run invariants
*/
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript',
               '.woff2':'font/woff2', '.woff':'font/woff', '.svg':'image/svg+xml', '.png':'image/png' };
const server = createServer(async (q, s) => {
  try {
    const p = join(ROOT, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
    s.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    s.end(await readFile(p));
  } catch { s.writeHead(404); s.end(); }
});
await new Promise(r => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch();
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => typeof openSim === 'function' && typeof SIMS === 'object');

const res = await page.evaluate(() => {
  const out = [];
  const check = (name, got, want, tol) => {
    const d = Math.abs(got - want) / (Math.abs(want) > 1e-12 ? Math.abs(want) : 1);
    out.push({ name, ok: isFinite(got) && d <= tol, got, d, msg: `получено ${got}, ожидалось ${want} (расх. ${d.toExponential(2)}, допуск ${tol})` });
  };
  const truth = (name, ok, msg) => out.push({ name, ok: !!ok, msg });
  S.playing = false;
  /* прогон сцены напрямую, без экрана; cb вызывается после каждого шага */
  const run = (id, over, T, cb, ignoreStop) => {
    const d = SIMS[id], pr = {};
    for (const q of d.params) if (q.key) pr[q.key] = q.default;
    Object.assign(pr, over || {});
    const st = d.init(pr); const N = Math.round(T / DT);
    let n = 0;
    for (; n < N; n++) { d.step(st, DT, pr); if (cb) cb(st, pr, d, n); if (st.__stop && !ignoreStop) break; }
    return { st, pr, d, n };
  };

  // Ракета: скорость в конце горения — формула Циолковского (−g·t на Земле)
  for (const where of ['space', 'earth']) {
    const o = run('rocket', { where }, 400);
    check(`rocket ${where}: v в конце горения`, o.st.v, o.d.dvIdeal(o.pr) - (where === 'earth' ? o.d.gLoss(o.pr) : 0), 1e-6);
    check(`rocket ${where}: момент конца горения`, o.st.t, o.d.tBurn(o.pr), 1e-9);
  }
  { /* Высота в конце горения — против численного эталона: RK4 с шагом
       в 100 раз мельче (dv/dt = q·u/(m₀ − q·t) − g, dy/dt = v). */
    for (const [where, q] of [['space', 217.3], ['earth', 217.3], ['earth', 400]]) {
      const o = run('rocket', { where, q }, 400), pr = o.pr, g = where === 'earth' ? pr.g : 0;
      const m0 = o.d.m0(pr), tB = o.d.tBurn(pr), n = Math.ceil(tB / (DT / 100)), h = tB / n;
      const f = (t, v) => [v, pr.q * pr.u / (m0 - pr.q * t) - g];
      let y = 0, v = 0, t = 0;
      for (let i = 0; i < n; i++) {
        const k1 = f(t, v), k2 = f(t + h / 2, v + h / 2 * k1[1]), k3 = f(t + h / 2, v + h / 2 * k2[1]), k4 = f(t + h, v + h * k3[1]);
        y += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); v += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]); t += h;
      }
      check(`rocket ${where} q=${q}: высота в конце горения`, o.st.y, y, 1e-6);
      check(`rocket ${where} q=${q}: v в конце горения (эталон RK4)`, o.st.v, v, 1e-6);
    }
  }
  { // время горения не кратно шагу
    const o = run('rocket', { where: 'space', q: 217.3 }, 400);
    check('rocket q=217,3: v в конце горения', o.st.v, o.d.dvIdeal(o.pr), 1e-6);
    check('rocket q=217,3: момент конца горения', o.st.t, o.d.tBurn(o.pr), 1e-9);
  }
  { // точки живого графика v(t) лежат на кривой Циолковского v = u·ln(m₀/m) − g·t
    for (const where of ['space', 'earth']) {
      const o = run('rocket', { where, q: 400 }, 400), pr = o.pr, g = where === 'earth' ? pr.g : 0, m0 = pr.mp + pr.mf, tb = pr.mf / pr.q;
      let worst = 0; for (const q of o.st.tr) { if (q[0] > tb + 1e-9) continue; worst = Math.max(worst, Math.abs(q[2] - (pr.u * Math.log(m0 / q[3]) - g * q[0]))); }
      truth(`rocket ${where}: точки графика v(t) на кривой Циолковского`, o.st.tr.length > 100 && worst < 1e-6, `точек ${o.st.tr.length}, наибольшее отклонение ${worst} м/с`);
    }
  }
  { // тяга меньше веса — стоит на столе
    const o = run('rocket', { where: 'earth', q: 10, u: 3000 }, 5);
    truth('rocket: тяга < веса — ракета стоит', o.st.y === 0 && o.st.v === 0, `y=${o.st.y}, v=${o.st.v}`);
  }

  { // лодка: центр масс неподвижен
    const xs = [];
    const o = run('cmass', { mode: 'boat' }, 8, (st, pr, d) => {
      const L = d.boat(pr, st.t); xs.push((pr.M * (L.X + pr.Lb / 2) + pr.mh * L.xh) / (pr.M + pr.mh)); }, true);
    truth('cmass лодка: центр масс неподвижен', Math.max(...xs) - Math.min(...xs) < 1e-9, `разброс ${Math.max(...xs) - Math.min(...xs)}`);
    const L = o.d.boat(o.pr, o.st.t);
    check('cmass лодка: смещение лодки', L.X, -o.pr.mh * o.pr.Lb / (o.pr.mh + o.pr.M), 1e-9);
  }

  { // орбита: энергия и момент импульса
    let E0, L0, E, L;
    run('orbit', { v0: 3.6, circleV: false, trail: false }, 60, (st, pr, d, n) => {
      const s_ = d.si(pr), mu = s_.mu || s_.GM;
      E = (st.vx ** 2 + st.vy ** 2) / 2 - mu / Math.hypot(st.x, st.y); L = st.x * st.vy - st.y * st.vx;
      if (n === 0) { E0 = E; L0 = L; } });
    check('orbit: энергия за 60 с', E, E0, 1e-7);
    check('orbit: момент импульса за 60 с', L, L0, 1e-9);
  }

  { let E0, E; run('pendulum', { th0: 120, exact: true }, 60, (st, pr, d, n) => {
      const w = d.w(pr); E = st.v ** 2 / 2 + w * w * (1 - Math.cos(st.q)); if (n === 0) E0 = E; });
    check('pendulum θ₀=120°: энергия за 60 с', E, E0, 1e-4); }
  { let E0, E; run('spring', {}, 60, (st, pr, d, n) => {
      const w = d.w(pr); E = st.v ** 2 / 2 + w * w * st.q * st.q / 2; if (n === 0) E0 = E; });
    check('spring: энергия за 60 с', E, E0, 2e-4); }

  { // шайбы: импульс всегда, энергия при e = 1
    const o = run('momentum', { e: 1 }, 8), st = o.st, pr = o.pr;
    check('momentum e=1: импульс x', pr.m1 * st.vx1 + pr.m2 * st.vx2, pr.m1 * pr.v1, 1e-12);
    check('momentum e=1: импульс y', pr.m1 * st.vy1 + pr.m2 * st.vy2, 0, 1e-12);
    check('momentum e=1: энергия', pr.m1 * (st.vx1 ** 2 + st.vy1 ** 2) / 2 + pr.m2 * (st.vx2 ** 2 + st.vy2 ** 2) / 2, pr.m1 * pr.v1 ** 2 / 2, 1e-12);
  }
  for (const e of [0, 0.5]) {
    const o = run('momentum', { e, m1: 3, m2: 1, b: 0.3 }, 8), st = o.st, pr = o.pr;
    check(`momentum e=${e}: импульс x`, pr.m1 * st.vx1 + pr.m2 * st.vx2, pr.m1 * pr.v1, 1e-12);
    // после удара шайбы не проходят друг сквозь друга
    const d = Math.hypot(st.x2 - st.x1, st.y2 - st.y1), R = o.d.rad(pr.m1) + o.d.rad(pr.m2);
    truth(`momentum e=${e}: шайбы не перекрываются`, d >= R - 1e-3, `d=${d}, R=${R}`);
  }

  { // удар в econs: центр масс идёт равномерно и сквозь удар
    const xs = [], ts = [];
    run('econs', { exp: 'collide', m1: 2, u1: 5, m2: 3, u2: 0, e: 0.6, stopHit: false, tStop: 0 }, 4, (st, pr) => {
      xs.push((pr.m1 * st.x1 + pr.m2 * st.x2) / (pr.m1 + pr.m2)); ts.push(st.t); }, true);
    const vc = (xs[xs.length - 1] - xs[0]) / (ts[ts.length - 1] - ts[0]);
    let worst = 0; for (let i = 0; i < xs.length; i++) worst = Math.max(worst, Math.abs(xs[i] - (xs[0] + vc * (ts[i] - ts[0]))));
    truth('econs удар: центр масс без рывка', worst < 1e-6, `наибольшее отклонение ${worst}`);
  }

  { let K0, K; run('gas', { heater: false, piston: false }, 20, (st, pr, d, n) => {
      K = 0; for (const m of st.mol) K += m.vx * m.vx + m.vy * m.vy; if (n === 0) K0 = K; });
    check('gas: кинетическая энергия', K, K0, 1e-9); }

  { // энергия на горке: отскок от пола не добавляет энергии
    let E0, E; run('energy', { mode: 'hill', stopEvent: false, tStop: 0 }, 30, (st, pr, d, n) => {
      E = st.v * st.v / 2 + pr.g * st.y; if (n === 0) E0 = E; }, true);
    check('energy горка: полная энергия за 30 с', E, E0, 1e-3); }

  { // ящик: нормировка |ψ|²
    const d = SIMS.box, pr = {}; for (const q of d.params) if (q.key) pr[q.key] = q.default;
    for (const n of [1, 2, 3]) { pr.n = n; let I = 0; const N = 4000;
      for (let i = 0; i < N; i++) I += d.dens(pr, (i + 0.5) / N) / N;
      check(`box n=${n}: ∫|ψ|² = 1`, I, 1, 1e-6); }
  }

  { // туннель: R + T = 1 не нужно, но T по точной формуле
    const d = SIMS.tunnel, pr = {}; for (const q of d.params) if (q.key) pr[q.key] = q.default;
    const T = d.T(pr); truth('tunnel: 0 < T < 1', T > 0 && T < 1, `T=${T}`);
  }

  { // волновой пакет (js/sims/wavepacket.js): уравнение Шрёдингера, расщепление по Стрэнгу
    const W = WAVEPACKET, PK = SIMS.tunnel.PK;
    const mk = (E, V, a) => W.make({ N: PK.N, L: PK.L, x0: PK.x0, sigma: PK.sigma, E, pot: W.barrier(V, a), dt: PK.dtau });
    { // нормировка: ∫|ψ|² + поглощённое краями = 1 на всём проходе
      const w = mk(2, 5, 0.3); let worst = 0; const H0 = W.energy(w); let Hmid = null;
      for (let k = 0; k < 60; k++) { W.step(w, 100); worst = Math.max(worst, Math.abs(W.norm(w) + w.lostL + w.lostR - 1)); if (k === 6) Hmid = W.energy(w); }
      truth('пакет: нормировка сохраняется (|Δ| < 1e-9 за 6000 шагов)', worst < 1e-9, `наибольшее отклонение ${worst.toExponential(2)}`);
      // ⟨H⟩ = E + Cσₖ² до встречи с барьером и сохраняется, пока пакет не дошёл до поглощающих краёв
      check('пакет: средняя энергия ⟨H⟩ = E + ħ²σₖ²/2m', H0, 2 + W.C / (4 * PK.sigma * PK.sigma), 1e-6);
      check('пакет: ⟨H⟩ сохраняется при ударе о барьер', Hmid, H0, 2e-3);
    }
    // прохождение: доля за барьером после прохода = T(E), усреднённая по импульсам пакета
    for (const [E, V, a] of [[2, 5, 0.3], [2, 5, 0.05], [4.5, 5, 0.3], [7, 5, 0.3], [2, 9, 0.6], [10, 5, 1]]) {
      const pr = { E, V, a }, w = mk(E, V, a), n = Math.ceil(SIMS.tunnel.passOf(pr) / PK.dtau); W.step(w, n);
      const Tm = W.prob(w, a, 1e9) + w.lostR, Tp = W.Tpacket(E, V, a, PK.sigma);
      check(`пакет E=${E} V=${V} a=${a}: прошло = T по пакету`, Tm, Tp, 0.03);
    }
    // для узкого по импульсу пакета усреднённая T близка к T плоской волны (формула сцены)
    { const p0 = { E: 2, V: 5, a: 0.3 }; check('пакет: T пакета ≈ T плоской волны', W.Tpacket(2, 5, 0.3, 6), SIMS.tunnel.T(p0), 0.01); }
    // сцена: после прохода «прошлый проход» = T по пакету
    { const d = SIMS.tunnel, pr = {}; for (const q of d.params) if (q.key) pr[q.key] = q.default; pr.mode = 'packet';
      const st = d.init(pr); let g = 0; while (st.lastT == null && g++ < 20000) d.step(st, DT, pr);
      check('сцена туннелирования: прошло за проход = T по пакету', st.lastT, d.Tpacket(pr), 0.03);
      const ro = d.readouts(st, pr), nr = ro.find(r => /нормировка/.test(r[0]));
      check('сцена туннелирования: нормировка в показаниях', nr && nr[1], 1, 1e-9); }
  }

  // draw не меняет состояние ни в одной сцене
  const bad = [];
  for (const id of Object.keys(SIMS)) {
    const d = SIMS[id]; if (!d.draw || !d.init || !d.params) continue;
    try {
      openSim(id); S.playing = false; const a = A(), st = a.state, pr = a.params;
      for (let i = 0; i < 240; i++) { d.step(st, DT, pr); if (st.__stop) break; }
      const before = JSON.stringify(st); sctx.save(); d.draw(sctx, st, VIEW, pr); sctx.restore();
      if (JSON.stringify(st) !== before) bad.push(id);
    } catch (e) { bad.push(id + ': ' + e.message); }
  }
  // сцены, которых раньше не касался ни один тест: показания есть и не пустые
  for (const id of ['periodic', 'crystal', 'pauli', 'forces']) {
    openSim(id); S.playing = false; const a = A();
    for (let i = 0; i < 240; i++) a.def.step(a.state, DT, a.params);
    const ro = a.def.readouts ? a.def.readouts(a.state, a.params) : [];
    truth(`${id}: показания на месте`, Array.isArray(ro) && ro.length > 0 && ro.every(r => r && r[0] != null), JSON.stringify(ro).slice(0, 200));
  }
  truth('draw не меняет состояние сцен', !bad.length, bad.join(', '));

  /* ===== Механика в стиле «живой тетради» =====
     Поле тетради (def.margin) показывает записанный ряд s.tr и точный закон.
     Здесь: ряд совпадает с законом, а поле собирается без NaN. */
  const marginOk = (id, over, T) => {
    const o = run(id, over, T, null, true), m = o.d.margin(o.st, o.pr);
    const nums = [].concat(...(m.plots || []).map(P => [].concat(...P.series.map(q => q.pts ? q.pts.flat().filter(v => !Number.isNaN(v))
      : q.dots ? q.dots.map(d => d.y) : q.bars ? q.bars.slice()
      : [0.1, 0.3, 0.5, 0.7, 0.9].map(k => q.f(P.x0 + (P.x1 - P.x0) * k)).filter(v => !Number.isNaN(v))))));
    const okLines = (m.lines || []).length > 0 && m.lines.every(L => !/NaN|undefined/.test(typeof L === 'string' ? L : L.t));
    truth(`${id}: поле тетради собирается`, okLines && nums.length > 4 && nums.every(isFinite), JSON.stringify((m.lines || []).map(L => L.t || L)).slice(0, 160));
    return o;
  };
  /* Правило «живой тетради»: график — только на поле. В сценах с полем
     (def.margin) холст рисует опыт, а не оси с кривыми. */
  { const off = Object.keys(SIMS).filter(id => SIMS[id].margin && /ART\.plot\(|ART\.axes\(|LAB\.graphOf\(/.test(String(SIMS[id].draw)));
    truth('графики только на поле: в холстах сцен с полем нет ART.plot и LAB.graphOf', !off.length, off.join(', ')); }
  /* ===== Лабораторные стенды квантового раздела =====
     Журнал и графики — на полях. Записываем в журнал точные значения модели
     и проверяем, что прямая МНК на полях даёт заложенную константу. */
  { const benches = ['slits1', 'photoeffect', 'decay', 'compton', 'xray', 'hspectrum', 'debroglie', 'uncertainty', 'box', 'bohr', 'rutherford', 'antimatter'];
    for (const id of benches) marginOk(id, {}, 3);
    marginOk('tunnel', { mode: 'count' }, 3); marginOk('tunnel', { mode: 'stm' }, 3);
    marginOk('slits1', { det: 'scan' }, 3); marginOk('box', { mode: 'spec' }, 3); marginOk('antimatter', { proc: 'pair' }, 3); marginOk('xray', { plot: 'mo' }, 3);
    const slopeOf = m => { for (const P of m.plots) for (const q of P.series) if (q.kind === 'live' && q.pts && q.pts.length === 2 && q.pts[1][0] !== q.pts[0][0]) return (q.pts[1][1] - q.pts[0][1]) / (q.pts[1][0] - q.pts[0][0]); return NaN; };
    { // фотоэффект: U₃(f) — прямая с наклоном h/e
      const o = run('photoeffect', { plot: 'Uf', metal: 'na' }, 0.1, null, true), D = o.d; LAB._log = {};
      for (const lam of [250, 300, 350, 400, 450]) { const q = Object.assign({}, o.pr, { lam }); LAB.recordIt(D.logName(q), { x: D.freq(q) / 1e14, y: D.Emax(q), σ: 0.03 }); }
      check('photoeffect: наклон U₃(f) на полях → h', slopeOf(D.margin(o.st, o.pr)) * D.e / 1e14, D.h, 1e-9); }
    { // Комптон: Δλ(1 − cos θ) — прямая через ноль с наклоном λC = h/mc
      const o = run('compton', {}, 0.1, null, true), D = o.d; LAB._log = {};
      for (const ang of [30, 60, 90, 120, 150]) { const q = Object.assign({}, o.pr, { ang }); LAB.recordIt('compton', { x: 1 - Math.cos(ang * Math.PI / 180), y: D.dLam(q), σ: 0.05 }); }
      check('compton: наклон Δλ(1 − cos θ) на полях = λC = 2,426 пм', slopeOf(D.margin(o.st, o.pr)), 2.42631, 2e-4); }
    { // де Бройль: λ(1/√U) — наклон h/√(2me)
      const o = run('debroglie', { obj: 'e' }, 0.1, null, true), D = o.d; LAB._log = {}; const im = 'debroglie:' + o.pr.obj + ':' + o.pr.d;
      for (const U of [50, 100, 200, 400]) LAB.recordIt(im, { x: 1 / Math.sqrt(U), y: D.h / Math.sqrt(2 * D.mass(o.pr) * D.e * U) * 1e9, σ: 0.001 });
      check('debroglie: наклон λ(1/√U) на полях → h', slopeOf(D.margin(o.st, o.pr)) * Math.sqrt(2 * D.mass(o.pr) * D.e) * 1e-9, D.h, 1e-9); }
    { // туннель: ln T(a) — прямая с наклоном −2κ, κ = √(2m(V − E))/ħ
      const o = run('tunnel', { mode: 'count' }, 0.1, null, true), D = o.d; LAB._log = {};
      for (const a of [0.6, 0.8, 1.0, 1.2, 1.4]) { const q = Object.assign({}, o.pr, { a }); LAB.recordIt(D.logName(q), { x: a, y: D.T(q), σ: D.T(q) * 0.05 }); }
      const L = D.margin(o.st, o.pr).lines.map(l => l.t).join(' '), mt = /V − E = ([\d.]+) эВ/.exec(L);
      check('tunnel: по наклону ln T(a) на полях V − E', mt ? +mt[1] : NaN, o.pr.V - o.pr.E, 0.02); }
    LAB._log = {}; }
  { // орбитали: P(r) нормирована, ⟨r⟩ = (3n² − l(l+1))/2 a₀, радиальных узлов n − l − 1
    const D = SIMS.orbital; let worst = 0, nodes = true, norm = 0;
    for (const [n, l] of [[1, 0], [2, 0], [2, 1], [3, 0], [3, 2], [4, 1], [5, 3], [6, 0]]) {
      const T = D.rad(n, l); worst = Math.max(worst, Math.abs(T.mean - (3 * n * n - l * (l + 1)) / 2) / ((3 * n * n - l * (l + 1)) / 2));
      nodes = nodes && T.nodesOf.length === n - l - 1; norm = Math.max(norm, Math.abs(T.C[T.N] - 1)); }
    check('orbital: ⟨r⟩ по таблице P(r) = (3n² − l(l+1))/2 a₀', 1 + worst, 1, 1e-4);
    truth('orbital: радиальных узлов n − l − 1, ∫P(r)dr = 1', nodes && norm < 1e-12, JSON.stringify({ nodes, norm }));
    marginOk('orbital', { n: 3, l: 2, m: 0 }, 0.1); marginOk('orbital', { n: 4, l: 1, m: 1, kind: 'complex' }, 0.1); }
  { // световые часы: ступенька тиков на полях кончается на floor(t/γT₀)
    const o = marginOk('lightclock', { beta: 0.8, L0: 0.3 }, 20), M = o.d.margin(o.st, o.pr).plots[0], st = M.series[2].pts;
    check('lightclock: тиков движущихся часов на полях = ⌊t/γT₀⌋', st[st.length - 1][1] + 1, Math.floor(o.st.t / (o.d.g(o.pr) * o.d.T0(o.pr))) + 1, 1e-12); }
  { // Минковский: сложение скоростей и инвариант интервала
    const o = marginOk('minkowski', { view: '2d', beta: 0.6, u: 0.6, dx: 2 }, 1), D = o.d, E = D.events(o.pr), dt = E.B[1] - E.A[1], dX = E.B[0] - E.A[0];
    check('minkowski: 0,6c ⊕ 0,6c = 1,2/1,36 c', D.uLab(o.pr), 1.2 / 1.36, 1e-12);
    check('minkowski: (cΔt)² − Δx² = −Δx′²', dt * dt - dX * dX, -4, 1e-12);
    check('minkowski: Δt = γvΔx′/c²', dt, D.g(o.pr) * 0.6 * 2, 1e-12);
    marginOk('minkowski', { view: '3d' }, 1); }
  { // kin1d: записанные x(t), v(t) лежат на точном решении x₀ + v₀t + at²/2
    const o = marginOk('kin1d', { bodies: '2', law1: 'a', law2: 'a', ground: false, stopMeet: false, tStop: 0, x01: 3, v01: 12, a1: -2.5, x02: 0, v02: 2, a2: 1.5, delay: 1 }, 6);
    let worst = 0;
    for (const r of o.st.tr) for (const i of [0, 1]) { const b = bodyKin(o.pr, i), q = bodyAt(b, r[0]);
      if (r[0] >= b.t0) worst = Math.max(worst, Math.abs(r[1 + 2 * i] - q.x), Math.abs(r[2 + 2 * i] - q.v)); }
    truth('kin1d: ряд на поле = точный закон движения', o.st.tr.length > 50 && worst < 1e-9, `строк ${o.st.tr.length}, наибольшее отклонение ${worst}`);
  }  { // proj2d: x — равномерно, y — парабола; ряд на поле совпадает с законом, vx постоянна
    const o = marginOk('proj2d', { bodies: '1', v01: 25, a01: 50, y01: 4, stopLand: true }, 10);
    let worst = 0, vxs = o.st.tr.map(r => r[3]).slice(1, -1);
    for (const r of o.st.tr) { const q = o.d.posOf(o.pr, 0, r[0]); worst = Math.max(worst, Math.abs(r[1] - q.x), Math.abs(r[2] - q.y), Math.abs(r[4] - q.vy)); }
    truth('proj2d: ряд на поле = точный закон, vx постоянна', worst < 1e-9 && Math.max(...vxs) - Math.min(...vxs) < 1e-12, `отклонение ${worst}`);
    const th = 50 * Math.PI / 180, vy0 = 25 * Math.sin(th);
    check('proj2d: время полёта = (vy₀ + √(vy₀² + 2g·y₀))/g', o.st.t, (vy0 + Math.sqrt(vy0 * vy0 + 2 * 9.8 * 4)) / 9.8, 1e-6);
  }  { // circular: проекции — R·cos φ и R·sin φ, |r| = R; при разгоне aₙ = v²/R
    for (const over of [{ mode: 'v', v: 7, R: 3 }, { mode: 'acc', v0: 1, at: 0.8, R: 4 }]) {
      const o = marginOk('circular', over, 6);
      let worst = 0; for (const r of o.st.tr) { worst = Math.max(worst, Math.abs(Math.hypot(r[1], r[2]) - o.pr.R)); const K = o.d.kin(o.pr, r[0]); worst = Math.max(worst, Math.abs(r[3] - K.v * K.v / o.pr.R)); }
      truth(`circular ${over.mode}: |r| = R и aₙ = v²/R на всём ряде`, worst < 1e-9, `отклонение ${worst}`);
    }
  }
  { // river: снос в конце переправы = (u + v·cosθ)·d/(v·sinθ)
    for (const ang of [90, 120, 70]) {
      const o = marginOk('river', { d: 200, u: 2, vb: 4, ang, stopBank: true }, 200);
      check(`river θ=${ang}°: снос = (u + v·cosθ)·d/(v·sinθ)`, o.st.x + 1e-12, o.d.driftAt(o.pr, ang) + 1e-12, 1e-9);
    }
  }  { // newton2: тяга растёт F = αt — трение покоя равно тяге до μs·mg, потом μd·mg; срыв в t = μs·mg/α
    const o = marginOk('newton2', { n: 1, m1: 4, v1: 0, r1: true, mus: 0.4, mud: 0.3, g: 9.8, Flaw: 'ramp', Fa: 5, alpha: 0, stopSlip: false, stopHit: false, stopRest: false, tStop: 0 }, 6);
    const tS = 0.4 * 4 * 9.8 / 5; let worst = 0;
    for (const r of o.st.tr) { if (Math.abs(r[0] - tS) < 0.05) continue; const want = r[0] < tS ? r[1] : 0.3 * 4 * 9.8; worst = Math.max(worst, Math.abs(r[2] - want)); }
    truth('newton2: трение покоя = тяге, после срыва = μd·N', worst < 1e-9, `отклонение ${worst} Н`);
    const vEnd = o.st.b[0].v, tE = o.st.t; // после срыва a = (αt − μd·mg)/m: v = [α(t²−tS²)/2 − μd·mg(t−tS)]/m
    check('newton2: скорость после срыва = ∫(αt − μd·mg)dt/m', vEnd, (5 * (tE * tE - tS * tS) / 2 - 0.3 * 4 * 9.8 * (tE - tS)) / 4, 5e-3);
  }  { // incline: с вершины s(t) = a·t²/2, a = g(sinθ − μd·cosθ); у основания v = √(2aL)
    const o = marginOk('incline', { m: 5, th: 30, mus: 0.36, mud: 0.3, g: 9.8, L: 10, start: 'top', v0: 0, m2: 0, auto: false, stopSlip: false, stopBottom: true }, 10);
    const a = 9.8 * (Math.sin(Math.PI / 6) - 0.3 * Math.cos(Math.PI / 6));
    let worst = 0; for (const r of o.st.tr) worst = Math.max(worst, Math.abs(r[1] - a * r[0] * r[0] / 2));
    truth('incline: ряд s(t) = a·t²/2', o.st.tr.length > 20 && worst < 1e-9, `отклонение ${worst} м`);
    check('incline: у основания v = √(2aL)', o.st.v, Math.sqrt(2 * a * 10), 1e-7);   // момент касания основания — линейный откат на шаге, ошибка O(h²)
    check('incline: поле: a(θ) по формуле', o.d.aDown(o.pr, 30), a, 1e-12);
  }  { // loop: N/mg на ряду поля = формула из закона сохранения энергии; энергия постоянна
    for (const over of [{ mode: 'loop', R: 2, h: 5.4, stopDetach: true }, { mode: 'sphere', R: 2, stopDetach: true }, { mode: 'thread', R: 2, th0: 90, stopDetach: true }]) {
      const o = marginOk('loop', Object.assign({ v0: 0, m: 1, g: 9.8, stopBottom: false, tStop: 0 }, over), 4);
      let worst = 0, dE = 0; const E0 = o.st.tr[0][3] + o.st.tr[0][4];
      for (const r of o.st.tr) { dE = Math.max(dE, Math.abs(r[3] + r[4] - o.st.E0) / o.st.E0);
        if (isFinite(r[1])) worst = Math.max(worst, Math.abs(r[2] - o.d.nTheory(o.pr, over.mode === 'thread' ? r[1] : r[1]))); }
      // на петле РК4 переступает излом профиля (горка → пол → петля): энергия уходит на 1e-5, поэтому допуск 1e-4
      truth(`loop ${over.mode}: N/mg на поле = m(v²/R ± g·cosφ) из закона сохранения`, worst < 1e-4 && dE < 1e-4, `N: ${worst.toExponential(2)}, энергия: ${dE.toExponential(2)}`);
    }
  }
  { // orbit: скорость на поле совпадает с vis-viva v² = μ(2/r − 1/a) для эллипса
    const o = marginOk('orbit', { r0: 42, v0: 2.6, ang: 90, burn: 'none', turns: 0, tStop: 0 }, 60);
    const S = o.d.si(o.pr), E = (S.v0 ** 2) / 2 - S.mu / S.r0, a = -S.mu / (2 * E);
    let worst = 0; for (const r of o.st.tr.slice(1)) worst = Math.max(worst, Math.abs(r[2] - Math.sqrt(S.mu * (2 / (r[1] * 1e6) - 1 / a)) / 1e3) / r[2]);
    truth('orbit: v(r) на поле = vis-viva (Верле, 40 подшагов)', o.st.tr.length > 100 && worst < 1e-5, `наибольшее отн. отклонение ${worst.toExponential(2)}`);
  }
  marginOk('conical', {}, 1);
  { // energy, econs: сумма энергий с теплом на ряду поля постоянна
    for (const over of [{ mode: 'hill', h0: 10, v0h: 0, stopEvent: false }, { mode: 'spring', k: 80, x0: 1.5 }, { mode: 'fric', v0f: 12, mu: 0.3, stopEvent: false }, { mode: 'slope', hs: 3, alS: 35, muS: 0.25, stopEvent: false }]) {
      const o = marginOk('energy', Object.assign({ m: 2, g: 9.8, tStop: 0 }, over), 4);
      let dE = 0; const E0 = o.st.E0; for (const r of o.st.tr) dE = Math.max(dE, Math.abs(r[1] + r[2] + r[3] - E0) / E0);
      // Верле у пружины держит энергию с дрожью ≈ (ωΔt)²/4 = 1,7e-4, не уплывая; остальное — точные формулы
      truth(`energy ${over.mode}: Eкин + U + Q на поле постоянна`, dE < (over.mode === 'spring' ? 3e-4 : 1e-6), `наибольшее отн. отклонение ${dE.toExponential(2)}`);
    }
    const o = marginOk('econs', { exp: 'collide', m1: 2, u1: 5, m2: 3, u2: 0, e: 0.5, stopHit: false }, 3);
    let dp = 0; for (const r of o.st.tr) dp = Math.max(dp, Math.abs(r[4] + r[5] - 10));
    truth('econs collide: m₁v₁ + m₂v₂ на поле = 10 кг·м/с всё время', dp < 1e-9, `отклонение ${dp}`);
    check('econs collide: тепло = (1 − e²)·μ·Δu²/2', o.st.heat, (1 - 0.25) * (6 / 5) * 25 / 2, 1e-9);
    marginOk('econs', { exp: 'orbit' }, 2); marginOk('econs', { exp: 'spring' }, 2);
  }
  { // cmass: центр масс лодки стоит, центр масс осколков летит равномерно vₓ·t
    const b = marginOk('cmass', { mode: 'boat', M: 150, Lb: 4, mh: 60, u: 1, stopEnd: true }, 6);
    let w = 0; for (const r of b.st.tr) w = Math.max(w, Math.abs(r[3] - b.st.tr[0][3]));
    truth('cmass лодка: центр масс неподвижен', w < 1e-12, `сдвиг ${w}`);
    const sh = marginOk('cmass', { mode: 'shell', v0: 50, th: 60, fr: 0.3, k1: -0.5, stopEnd: true }, 12), K = sh.d.projectile(sh.pr);
    w = 0; for (const r of sh.st.tr) w = Math.max(w, Math.abs(r[3] - K.vx * r[0]));
    truth('cmass снаряд: x ЦМ = vₓ·t до падения осколков', w < 1e-9, `отклонение ${w}`);
    const pd = marginOk('cmass', { mode: 'pend', mb: 0.01, vb: 400, Mb: 2, Lp: 1, stopEnd: true }, 3), U = pd.d.hit_(pd.pr);
    check('cmass маятник: подъём = V²/2g, V = mv/(m + M)', pd.pr.Lp * (1 - Math.cos(pd.st.th)), U.h, 1e-6);
  }
  { // momentum: Σp на поле постоянен через удар, отдача — сумма ноль
    const o = marginOk('momentum', { mode: 'hit', m1: 2, v1: 5, m2: 3, b: 0.3, e: 0.8 }, 3);
    let d = 0; for (const r of o.st.tr) d = Math.max(d, Math.abs(r[1] + r[2] - 10), Math.abs(r[3] + r[4]));
    truth('momentum: Σpx = m₁v₁ и Σpy = 0 на всём ряде', o.st.hit && d < 1e-9, `отклонение ${d}`);
    const q = marginOk('momentum', { mode: 'recoil', M: 400, ms: 8, vs: 200 }, 2); d = 0; for (const r of q.st.tr) d = Math.max(d, Math.abs(r[1] + r[2]));
    truth('momentum отдача: MV + mv = 0', d < 1e-9, `отклонение ${d}`);
  }
  { // rotor: поступательная + вращательная = потеря потенциальной энергии
    for (const mode of ['atwood', 'unwind', 'maxwell']) {
      const o = marginOk('rotor', { mode, shape: 'disk', m0: 2, R: 0.2, r: 0.05, m1: 3, m2: 1, h: 2, stopH: true }, 5);
      let d = 0; for (const r of o.st.tr) d = Math.max(d, Math.abs(r[1] + r[2] - r[3]) / Math.max(r[3], 1e-9));
      truth(`rotor ${mode}: Eпост + Eвращ = ΔU`, d < 1e-9, `отн. отклонение ${d}`);
    }
  }
  { // statics, stability: поле собирается, момент при равновесной опоре — ноль
    for (const sys of ['lever', 'beam', 'ladder', 'bracket']) marginOk('statics', { sys }, 0.5);
    const o = SIMS.statics, pr = {}; for (const q of o.params) if (q.key) pr[q.key] = q.default; pr.sys = 'lever';
    pr.piv = o.solve(pr).balancedPiv; check('statics: момент при a = m₂L/(m₁+m₂)', o.solve(pr).tau + 1, 1, 1e-12);
    marginOk('stability', { ang: 12 }, 1); marginOk('stability', { ang: 30 }, 1);
  }
  { // lift: весы показывают m(g + a); при обрыве троса — ноль
    const o = marginOk('lift', { mode: 'trip', dir: 'up', H: 30, a: 1.5, vmax: 3 }, 20);
    let w = 0; for (const r of o.st.tr) { const k = o.d.cabin(o.pr, r[0]); w = Math.max(w, Math.abs(r[1] - Math.max(0, 1 + k.a / o.pr.g))); }
    check('lift: P/mg = 1 + a/g по всей поездке', w + 1, 1, 1e-12);
    const b = marginOk('lift', { mode: 'break', tBreak: 1, H: 30 }, 2.5), last = b.st.tr[b.st.tr.length - 1];
    check('lift: при обрыве троса весы показывают 0', last[1] + 1, 1, 1e-12);
  }
  { // rolling: t = √(2L/a), a = g sin α/(1+β); при нехватке трения — юзом, a = g(sin α − μ cos α)
    const o = marginOk('rolling', { ang: 20, L: 6, mu: 0.6 }, 4);
    for (const b of o.d.BODIES) check(`rolling: время спуска ${b.name}`, o.st[b.key].fin, Math.sqrt(2 * 6 / (9.8 * Math.sin(20 * Math.PI / 180) / (1 + b.beta))), 1e-12);
    const q = marginOk('rolling', { ang: 40, L: 6, mu: 0.1 }, 4), r = 40 * Math.PI / 180;
    truth('rolling: при μ = 0,1 и 40° обруч едет юзом', q.d.slips(q.pr, 1));
    check('rolling: юзом центр разгоняется как брусок с трением', q.st.hoop.fin, Math.sqrt(2 * 6 / (9.8 * (Math.sin(r) - 0.1 * Math.cos(r)))), 1e-12);
  }
  { // buoyancy: плавающее тело садится на осадку F_A(d) = mg
    const o = marginOk('buoyancy', { mode: 'free', shape: 'cube', a: 0.4, rho: 600 }, 30);
    check('buoyancy: осадка сходится к равновесной', o.st.d, o.d.dEq(o.pr), 2e-3);
    check('buoyancy: куб ρ = 600 в воде — под водой 60 %', o.d.subVol(o.pr, o.d.dEq(o.pr)) / o.d.vol(o.pr), 0.6, 1e-9);
    marginOk('buoyancy', { mode: 'free', shape: 'ball', a: 0.3, rho: 900 }, 3);
  }
  { // atwood: классическая машина, a = g(m₂ − m₁)/(m₁ + m₂), Σ T·a = 0
    const d = SIMS.atwood, pr = {}; for (const q of d.params) if (q.key) pr[q.key] = q.default;
    const L = d.loads(pr, d.solve(pr)), m = d.margin(d.init(pr), pr);
    check('atwood: ускорение классической машины', Math.abs(L[0].a), 10 * (20 - 10) / 30, 1e-9);
    check('atwood: натяжение 2m₁m₂g/(m₁+m₂)', L[0].T, 2 * 10 * 20 * 10 / 30, 1e-9);
    check('atwood: Σ T·a = 0', L.reduce((z, q) => z + q.T * q.a, 0) + 1, 1, 1e-9);
    truth('atwood: поле тетради собирается', m && m.lines.length > 2 && m.lines.every(x => !/NaN|undefined/.test(x.t)));
  }
  { // impact: площадь под F(t) у стенки и у мата одна — (1 + e) m v₀
    const o = marginOk('impact', {}, 3);
    for (const k of [o.pr.k1, o.pr.k2]) {
      const u = o.d.hit_(o.pr, k), N = 4000, h = u.tau / N; let J = 0;
      for (let i = 0; i <= N; i++) J += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * o.d.trackOf(o.pr, k, i * h).F;
      check(`impact: ∫F dt = (1 + e) m v₀ при k = ${k} кН/м`, J * h / 3, (1 + o.pr.e) * o.pr.m * o.pr.v0, 1e-9);
    }
  }
  { // torricelli: одно отверстие — уровень по точной формуле, v = √(2gh/(1 − r²))
    const o = marginOk('torricelli', { mode: 'one', fill: false }, 8);
    let w = 0; for (const r of o.st.tr) w = Math.max(w, Math.abs(r[1] - o.d.level1(o.pr, r[0])));
    check('torricelli: записанный уровень = точный закон', w + 1, 1, 1e-12);
    const two = marginOk('torricelli', { mode: 'two', fill: false }, 8), t = two.st.tr;
    truth('torricelli: два отверстия — уровень только падает', t.every((r, i) => !i || r[1] <= t[i - 1][1] + 1e-15));
    marginOk('torricelli', { mode: 'three', fill: true }, 1);
  }
  { // bernoulli: H + v²/2g + y одинаково вдоль трубы
    const d = SIMS.bernoulli, pr = {}; for (const q of d.params) if (q.key) pr[q.key] = q.default; pr.dy = 0.7;
    const E = x => d.headAt(pr, x) + Math.pow(d.vAt(pr, x), 2) / (2 * pr.g) + d.yAt(pr, x);
    let w = 0; for (let x = d.X0; x <= d.X1; x += 0.1) w = Math.max(w, Math.abs(E(x) - E(d.X0)));
    check('bernoulli: H + v²/2g + y = const', w + 1, 1, 1e-12);
    marginOk('bernoulli', { dy: 0.7 }, 0.2);
  }

  /* ===== Молекулярная физика и термодинамика ===== */
  { // gas: давление от ударов о стенки = P V = N m⟨v²⟩/2; нагреватель доводит до цели
    const o = marginOk('gas', { N: 400 }, 10), a = o.st.tr.filter(r => r[0] > 2);
    const mean = j => a.reduce((z, r) => z + r[j], 0) / a.length;
    check('gas: давление ударов = теории (среднее за 8 с, N = 400)', mean(1) / mean(2), 1, 0.01);
    const h = marginOk('gas', { N: 200, heater: true, Tset: 900, theat: 5 }, 8);
    check('gas: нагреватель довёл газ до 900 K', h.d.measure(h.st, h.pr).Tkin, 900, 1e-6);
    check('gas: гистограмма нормирована', h.d.histo(h.st, h.pr, 14, 4).reduce((z, x) => z + x, 0) * 4 / 14, 1, 1e-9);
  }
  { // micro: среднее n(t) по 300 прогонам = N/2 + (n₀ − N/2)e^(−2νt/N)
    let acc = 0; for (let k = 0; k < 300; k++) acc += run('micro', { N: 60, rate: 60 }, 0.5).st.n;
    const m = SIMS.micro.nMean({ N: 60, rate: 60 }, 60, 0.5);
    truth('micro: среднее n(0,5 с) по Эренфесту (±1,5 ≈ 7σ)', Math.abs(acc / 300 - m) < 1.5, `${acc / 300} против ${m}`);
    marginOk('micro', { N: 30, rate: 60 }, 3);
  }
  { // thermo: первый закон, изотерма и адиабата
    const T = SIMS.thermo, pr = {}; for (const q of T.params) if (q.key) pr[q.key] = q.default;
    check('thermo: работа изотермы = νRT ln(V/V₀)', T.law1(pr, 1).A, pr.n * 8.314 * pr.T0 * Math.log(pr.Vend / pr.V0), 1e-7);
    pr.proc = 'adiab'; const L = T.law1(pr, 1);
    check('thermo: на адиабате Q = 0 (Симпсон)', L.Q / L.A + 1, 1, 1e-6);
    for (const proc of ['iso', 'isobar', 'isochor', 'adiab', 'poly']) marginOk('thermo', { proc }, 1);
    marginOk('thermo', { proc: 'isobar', proc2: 'isochor', T2: 300 }, 3);
  }
  { // carnot: Q₁/T₁ = Q₂/T₂, η = 1 − T₂/T₁, цикл T–S замкнут
    const C = SIMS.carnot, pr = {}; for (const q of C.params) if (q.key) pr[q.key] = q.default; const pf = C.perf(pr);
    check('carnot: Q₁/T₁ = Q₂/T₂', pf.Q1 / pr.T1 - pf.Q2 / pr.T2 + 1, 1, 1e-12);
    check('carnot: W/Q₁ = 1 − T₂/T₁', pf.effReal, pf.eff, 1e-12);
    check('carnot: энтропия в конце цикла = 0', C.entropy(pr, 3.9999999) + 1, 1, 1e-6);
    marginOk('carnot', {}, 4);
  }
  { // otto: КПД по площади цикла = формуле
    for (const cyc of ['otto', 'diesel']) {
      const O = SIMS.otto, pr = {}; for (const q of O.params) if (q.key) pr[q.key] = q.default; pr.cyc = cyc;
      check(`otto (${cyc}): A/Q₁ = формуле КПД`, O.balanceSheet(pr).η, O.etaFormula(pr), 1e-6);
      marginOk('otto', { cyc }, 1);
    }
  }
  { // calorimetry: вся теплота — сумма этапов; пар не кипит повторно
    const K = SIMS.calorimetry, pr = {}; for (const q of K.params) if (q.key) pr[q.key] = q.default;
    check('calorimetry: лёд −30 °C → пар +200 °C', K.Qtotal(pr), 0.5 * (2100 * 30 + 334000 + 4200 * 100 + 2260000 + 2000 * 200), 1e-12);
    pr.T0 = 150; truth('calorimetry: пар 150 °C — только нагрев пара', K.stages(pr).length === 1 && K.stages(pr)[0].kind === 'нагрев пара');
    const o = marginOk('calorimetry', {}, 60);
    let w = 0; for (const r of o.st.tr) w = Math.max(w, Math.abs(r[1] - K.stateAtQ(o.pr, Math.min(o.pr.P * r[0], K.Qtotal(o.pr))).T));
    check('calorimetry: записанная T(t) = T(Q = Pt)', w + 1, 1, 1e-6);
  }
  { // vdw: правило равных площадей, давление насыщенного пара при τ = 0,9
    const V = SIMS.vdw, m = V.maxwellOn(0.9);
    check('vdw: площади петли равны', V.integral(0.9, m.phiL, m.phiP) - m.piN * (m.phiP - m.phiL) + 1, 1, 1e-9);
    check('vdw: π_н(τ = 0,9) = 0,647', m.piN, 0.647, 0.001);
    marginOk('vdw', { tau: 0.9 }, 14); marginOk('vdw', { tau: 1.15 }, 5);
  }

  /* ===== Колебания и волны ===== */
  { // spring: Verlet против точного x = A cos ωt; фазовая ошибка ≈ ω³Δt²t/24 ≈ 6e-4 за 10 с
    const o = marginOk('spring', {}, 10), sp = o.d; let e = 0;
    for (const r of o.st.tr) e = Math.max(e, Math.abs(r[1] - o.pr.A * Math.cos(sp.w(o.pr) * r[0])));
    check('spring: x(t) = A cos ωt (за 10 с, допуск 1e-3·A)', e / o.pr.A + 1, 1, 1e-3);
    for (const springs of ['series', 'parallel']) marginOk('spring', { springs, k2: 60 }, 2);
    check('spring: последовательно 1/k = 1/k₁ + 1/k₂', sp.kEff({ springs: 'series', k: 40, k2: 60 }), 24, 1e-12);
  }
  { // pendulum: период при 60° = T₀/AGM(1, cos 30°) по пересечениям нуля
    const o = marginOk('pendulum', { exact: true, th0: 60 }, 20), tr = o.st.tr, zs = [];
    for (let i = 1; i < tr.length; i++) if (tr[i - 1][1] > 0 && tr[i][1] <= 0) zs.push(tr[i - 1][0] + (tr[i][0] - tr[i - 1][0]) * tr[i - 1][1] / (tr[i - 1][1] - tr[i][1]));
    const T0 = o.d.T(o.pr), Tm = (zs[zs.length - 1] - zs[0]) / (zs.length - 1);
    check('pendulum: точный период при θ₀ = 60° (по нулям, шаг записи 0,02 с)', Tm, T0 * 1.07318, 1e-3);
    marginOk('pendulum', { exact: false, th0: 10 }, 3);
  }
  { // physpend: I = m(L²/12 + d²), быстрее всего при d = L/√12
    const o = marginOk('physpend', { pivot: 'any', xo: 0.2 }, 3), P = o.d, pr = o.pr;
    check('physpend: I по Штейнеру', P.I(pr), pr.mr * (pr.Lr * pr.Lr / 12 + 0.04), 1e-12);
    const Tx = x => 2 * Math.PI * Math.sqrt((pr.Lr * pr.Lr / 12 + x * x) / (pr.g * x)), xm = pr.Lr / Math.sqrt(12);
    truth('physpend: T(d) минимален при d = L/√12', Tx(xm) < Tx(xm * 0.98) && Tx(xm) < Tx(xm * 1.02));
  }
  { // damped: RK4 = точному решению во всех режимах
    for (const [name, over] of [['слабое трение', {}], ['перезатухание', { b: 20 }], ['вынужденные', { mode: 'driven' }]]) {
      const o = marginOk('damped', over, 10); let e = 0;
      for (const r of o.st.tr) e = Math.max(e, Math.abs(r[1] - o.d.exact(o.pr, r[0])));
      check(`damped (${name}): x(t) = точному решению`, e + 1, 1, 1e-6);
    }
  }
  { // wave, standing: v = λf, узлы
    const w = marginOk('wave', {}, 2); check('wave: ω/k = λf', w.d.omega(w.pr) / w.d.k(w.pr), w.pr.lam * w.pr.f, 1e-12);
    const st = marginOk('standing', { n: 3 }, 1), S = st.d;
    let e = 0; for (const x of S.nodePos(st.pr)) e = Math.max(e, Math.abs(S.y(st.pr, x, 0.37)));
    check('standing: в узлах y = 0', e + 1, 1, 1e-12);
  }
  { // doppler: слышимая частота по запаздывающему моменту испускания
    const D = SIMS.doppler, a = run('doppler', {}, 0.6, null, true), b = run('doppler', {}, 1.2, null, true);
    check('doppler: при сближении f(v)/(v − vₛ)', D.heard(a.pr, a.st).f, 440 * 340 / 260, 1e-9);
    check('doppler: при удалении f(v)/(v + vₛ)', D.heard(b.pr, b.st).f, 440 * 340 / 420, 1e-9);
    const c = run('doppler', { vs: 400, xo: 26 }, 0.1, null, true);
    truth('doppler: сверхзвуковой источник до пролёта не слышен', Number.isNaN(D.heard(c.pr, c.st).f));
    marginOk('doppler', {}, 1);
  }
  { // sound, pipe
    const s = marginOk('sound', {}, 0.2), m = s.d.m(s.pr);
    check('sound: p₀ = √(2ρvI) при 70 дБ в воздухе', s.d.pa(s.pr), Math.sqrt(2 * m.ρ * m.v * 1e-5), 1e-12);
    marginOk('sound', { two: true, f2: 444 }, 0.2); marginOk('sound', { two: true, f2: 660 }, 0.2);
    const o = marginOk('pipe', { kind: 'closed', n: 2, L: 0.5, T: 0 }, 0.2);
    check('pipe: закрытая, n = 2 → f = 3v/4L', o.d.f(o.pr), 3 * 331.3 / 2, 1e-12);
    marginOk('pipe', { kind: 'open', n: 3 }, 0.2);
  }
  /* ---------- электричество и магнетизм ---------- */
  { // efield, gauss, charged, capacitor, resistors
    const e = marginOk('efield', {}, 0.1), cs = e.d.charges(e.pr);
    let Ex = 0, Ey = 0; for (const c of cs) { const dx = e.pr.tx - c.x, dy = e.pr.ty - c.y, r = Math.hypot(dx, dy); Ex += e.d.k * c.q * dx / r ** 3; Ey += e.d.k * c.q * dy / r ** 3; }
    check('efield: поле = сумма полей зарядов', e.d.fieldAt(e.pr, e.pr.tx, e.pr.ty).mag, Math.hypot(Ex, Ey), 1e-12);
    const g = marginOk('gauss', {}, 0.1);
    check('gauss: ∮E·n dl = 2πk·Q_внутр', g.d.flux(g.pr), g.d.fluxTheory(g.pr), 1e-9);
    marginOk('charged', {}, 0.1); marginOk('charged', { shape: 'line' }, 0.1);
    const ch = run('charged', { shape: 'sphere' }, 0.1).pr, D = SIMS.charged;
    check('charged: поле шара непрерывно на поверхности', D.fieldMag(ch, ch.R * (1 - 1e-9)), D.fieldMag(ch, ch.R * (1 + 1e-9)), 1e-6);
    const c = marginOk('capacitor', {}, 0.1), k = c.d.calc(c.pr);
    check('capacitor: C = εε₀S/d', k.C, k.eps * c.d.eps0 * k.S / k.d, 1e-12);
    check('capacitor: W = CU²/2', k.W, k.C * c.pr.volt ** 2 / 2, 1e-12);
    for (const pr of SIMS.resistors.presets) { const q = run('resistors', pr.values, 0.05).pr, r = SIMS.resistors.calc(q);
      if (r.status !== 'ok') continue;
      truth(`resistors «${pr.name}»: Кирхгоф и баланс мощности`, Math.abs(r.kcl) < 1e-9 && Math.abs(r.Psum - r.Psrc) < 1e-9 * Math.max(1, r.Psrc), `невязка ${r.kcl}, ΔP ${r.Psum - r.Psrc}`); }
  }
  { // magnetism: точный поворот скорости — y(t) на круговой траектории
    const o = marginOk('magnetism', {}, 6), w = o.d.omega(o.pr); let e = 0;
    for (const r of o.st.tr) e = Math.max(e, Math.abs(r[1] + o.pr.v0 * (1 - Math.cos(w * r[0])) / w));
    truth('magnetism: записанный y(t) = −v(1 − cos ωt)/ω', o.st.tr.length > 100 && e < 1e-9, `отклонение ${e}`);
    marginOk('magnetism', { scene: 'wire' }, 0.1); marginOk('magnetism', { scene: 'force' }, 0.1);
  }
  { // ampere, biot
    for (const ar of [1, 4, 6]) { const o = run('ampere', { scene: 'two', ar }, 0.05);
      check(`ampere: ∮B·dl = μ₀I_охв (r = ${ar})`, o.d.circulation(o.pr), o.d.mu0 * o.d.Ienc(o.pr), 1e-9); }
    marginOk('ampere', {}, 0.1); marginOk('ampere', { scene: 'solen' }, 0.1);
    for (const px of [0, 1.5, 4]) { const o = run('biot', { px, py: 0 }, 0.05);
      check(`biot: сумма вкладов dl на оси = формула (x = ${px})`, o.d.Bat(o.pr, px, 0).mag, Math.abs(o.d.Baxis(o.pr, px)), 1e-9); }
    marginOk('biot', {}, 0.1);
  }
  { // induction, lenz, generator
    const o = marginOk('induction', { mode: 'run' }, 3); let e = 0;
    for (const r of o.st.tr) if (isFinite(r[1])) e = Math.max(e, Math.abs(r[1] - r[2]));
    truth('induction: dΦ/dt по записи = BLv', e < 1e-9, `отклонение ${e}`);
    check('induction: Fv = ℰI', Math.abs(o.d.force(o.pr, 1.3) * 1.3), Math.abs(o.d.emf(o.pr, 1.3) * o.d.current(o.pr, 1.3)), 1e-12);
    marginOk('induction', {}, 2);
    for (const scene of ['loop', 'magnet']) { const L = run('lenz', { scene }, 0.05), v = 1.7, x = scene === 'loop' ? 1.2 : 0.3, h = 1e-5;
      check(`lenz (${scene}): ℰ = −dΦ/dt`, L.d.emf(L.pr, x, v), -(L.d.flux(L.pr, x + h) - L.d.flux(L.pr, x - h)) / (2 * h) * v, 1e-4);
      marginOk('lenz', { scene }, 2); }
    const G = marginOk('generator', {}, 1), a = 0.7, h = 1e-6, p = G.pr;
    check('generator: ℰ = −N dΦ/dt', G.d.emfGen(p, a), p.Nturn * p.B * p.area * p.omega * (Math.cos(a - h) - Math.cos(a + h)) / (2 * h), 1e-7);
    marginOk('generator', { mode: 'rl' }, 1); marginOk('generator', { mode: 'trans' }, 0.1);
  }
  { // magmat, battery
    marginOk('magmat', { Bext: 5 }, 1);
    const b = marginOk('battery', {}, 0.5); let e = 0;
    for (const r of b.st.hist) e = Math.max(e, Math.abs(r[1] - b.pr.U / b.pr.R1 * Math.exp(-r[0] / (b.pr.R1 * b.pr.C1 / 1000))) / (b.pr.U / b.pr.R1));
    truth('battery: ток зарядки = (ℰ/R)e^{−t/RC} (неявная схема, 5e-3)', b.st.hist.length > 50 && e < 5e-3, `отклонение ${e}`);
  }
  /* ---------- оптика ---------- */
  { // refraction, tir, polar, radpressure
    const r = marginOk('refraction', {}, 0.1), R = r.d, p = r.pr;
    check('refraction: n₁ sin θ₁ = n₂ sin θ₂', R.n1(p) * Math.sin(p.ang * Math.PI / 180), R.n2(p) * Math.sin(R.theta2(p) * Math.PI / 180), 1e-12);
    const p0 = Object.assign({}, p, { ang: 0 }), n1 = R.n1(p0), n2 = R.n2(p0);
    check('refraction: при нормальном падении R = ((n₁ − n₂)/(n₁ + n₂))²', R.R(p0), ((n1 - n2) / (n1 + n2)) ** 2, 1e-12);
    marginOk('refraction', { mat1: 'glass', mat2: 'air', ang: 60 }, 0.1);
    const t = marginOk('tir', {}, 0.1), pc = Object.assign({}, t.pr, { ang: t.d.critical(t.pr) - 1e-7 });
    check('tir: у предельного угла θ₂ → 90°', t.d.refr(pc), 90, 1e-3);
    marginOk('tir', { mode: 'fiber' }, 0.1);
    const q = marginOk('polar', { mid: true }, 0.1), c = q.d.circuit(q.pr);
    check('polar: три поляроида — ½cos²45°·cos²15°', c[2].I, 0.5 * Math.cos(Math.PI / 4) ** 2 * Math.cos(Math.PI / 12) ** 2, 1e-12);
    const b = marginOk('polar', { mode: 'brewster' }, 0.1);
    truth('polar: на угле Брюстера Rp = 0', b.d.fresnel_(b.pr, b.d.thetaB(b.pr)).Rp < 1e-28, `Rp = ${b.d.fresnel_(b.pr, b.d.thetaB(b.pr)).Rp}`);
    const rp = marginOk('radpressure', { surf: 'mirror' }, 1);
    check('radpressure: зеркало — p = 2P/(4πr²c)', rp.d.pressure(rp.pr), 2 * rp.pr.P / (4 * Math.PI * rp.pr.r ** 2 * rp.d.c), 1e-12);
  }
  { // interf2, grating: максимумы там, где разность хода — целое число волн
    const o = marginOk('interf2', {}, 0.1), p = o.pr, lam = p.lam * 1e-9;
    for (const m of [1, 3]) check(`interf2: в максимуме m = ${m} I = 4I₀`, o.d.I(p, p.Ls * Math.tan(Math.asin(m * lam / (p.d * 1e-3)))), 4, 1e-9);
    const g = marginOk('grating', { N: 7 }, 0.1); let e = 0;
    for (const M of g.d.maxAngles(g.pr)) e = Math.max(e, Math.abs(g.d.Igrating(g.pr, M.th) / 49 - 1));
    truth('grating: главные максимумы sin θ = mλ/d дают N²', e < 1e-6, `отклонение ${e}`);
    const sl = marginOk('grating', { mode: 'slit' }, 0.1); let z = 0;
    for (const M of sl.d.minAngles(sl.pr)) z = Math.max(z, sl.d.Islit(sl.pr, M.th));
    truth('grating: минимумы щели a sin θ = mλ — нули', z < 1e-20, `наибольшее ${z}`);
  }
  { // lens, mirror, bench: формулы и трассировка лучей
    for (const kind of ['conv', 'div']) { const o = marginOk('lens', { kind }, 0.1), p = o.pr;
      check(`lens (${kind}): 1/d + 1/d′ = 1/F`, 1 / p.d + 1 / o.d.dPrime(p), 1 / o.d.F(p), 1e-12); }
    for (const kind of ['concave', 'convex']) { const o = marginOk('mirror', { kind }, 0.1), p = o.pr;
      check(`mirror (${kind}): 1/d + 1/f = 1/F`, 1 / p.d + 1 / o.d.f(p), 1 / o.d.Fs(p), 1e-12); }
    const o = marginOk('bench', {}, 0.1), c = o.d.chain(o.pr);
    let e = 0; for (const u of [-0.3, 0.1, 0.5]) { const pts = o.d.trace(o.pr, o.pr.h, u, c.x), last = pts[pts.length - 1], prev = pts[pts.length - 2];
      e = Math.max(e, Math.abs(last[1] - c.h), Math.abs(prev[1] + (last[1] - prev[1]) * (c.x - prev[0]) / (last[0] - prev[0]) - c.h)); }
    truth('bench: лучи из вершины предмета сходятся в изображении по формуле линзы', isFinite(c.x) && e < 1e-9, `отклонение ${e}`);
  }
  { // beam, displacement, emwave, rlc
    const o = marginOk('beam', {}, 0.1), t = o.d.trajectory(o.pr), L = o.pr.L / 100, d = o.pr.d / 100, D = o.pr.D / 100;
    check('beam: Y = UL(L/2 + D)/(2dU₀)', t.Y, o.pr.U * L * (L / 2 + D) / (2 * d * o.pr.U0), 1e-9);
    const q = marginOk('displacement', {}, 1);
    check('displacement: B непрерывно на краю пластин', q.d.Bat(q.pr, q.pr.Rp * (1 - 1e-12)), q.d.Bat(q.pr, q.pr.Rp * (1 + 1e-12)), 1e-9);
    marginOk('displacement', { where: 'wire' }, 0.5);
    const w = marginOk('emwave', {}, 1);
    check('emwave: E/B = c', w.d.Eat(w.pr, 1.3, 0.4) / w.d.Bat(w.pr, 1.3, 0.4), w.d.cLight(), 1e-12);
    const r = marginOk('rlc', {}, 1), k = r.d.calc(r.pr);
    check('rlc: ½U₀I₀cos φ = ½I₀²R', 0.5 * r.pr.U0 * k.I0 * Math.cos(k.phi), 0.5 * k.I0 ** 2 * r.pr.R, 1e-12);
    check('rlc: на f₀ ток I₀ = U₀/R', r.d.calc(r.pr, r.d.f0(r.pr)).I0, r.pr.U0 / r.pr.R, 1e-12);
  }
  { /* Квантовый раздел: графики на полях, сцены — сам опыт */
    const bb = marginOk('blackbody', {}, 0.5), p = bb.pr, M = bb.d.margin(bb.st, p).plots[0];
    check('blackbody: λmax·T = b (закон Вина)', bb.d.λmax(p.T) * 1e-9 * p.T, 2.897771955e-3, 1e-12);
    let best = 0, lb = 0; for (let l = 1; l < M.x1; l += 0.5) { const y = M.series[0].f(l); if (y > best) { best = y; lb = l; } }
    check('blackbody: максимум кривой на полях — в λmax', lb, bb.d.λmax(p.T), 2e-3);
    const fe = marginOk('fermi', { metal: 'cu' }, 0.5);
    check('fermi: EF меди = 7,0 эВ', fe.d.EF(fe.pr), 7.04, 0.01);
    check('fermi: f(EF) = 1/2 при любой T', fe.d.f(Object.assign({}, fe.pr, { T: 1234 }), fe.d.EF(fe.pr)), 0.5, 1e-12);
    const pe = marginOk('periodic', { Z: 18 }, 0.1), ion = pe.d.ion;
    truth('periodic: пики энергии ионизации — у благородных газов', [2, 10, 18].every(z => ion[z] > ion[z - 1] && ion[z] > ion[z + 1]));
    const rf = marginOk('relforce', {}, 6), tn = rf.st.t, h = rf.d.hOf(rf.pr), g = rf.d.γ(rf.pr, tn);
    check('relforce: работа поля F·x = (γ − 1)mc²', rf.d.F(rf.pr) * rf.d.x(rf.pr, tn), (g - 1) * h.m * 299792458 ** 2, 1e-9);
    truth('relforce: v < c при любом t', [1, 10, 1e3, 1e6].every(t => rf.d.β(rf.pr, t * rf.d.τ(rf.pr) * 1e9) < 1));
    { // bands: число живых пар флуктуирует около n₀ = 4·10⁶·e^(−Eg/2kT) (закон Литтла: темп × время жизни)
      let sum = 0, k = 0;
      const o = run('bands', { mat: 'si', T: 500 }, 600, (st, pr, d, n) => { if (n > 24000 && n % 24 === 0) { sum += st.pairs.length; k++; } });
      marginOk('bands', { mat: 'si', T: 500 }, 1);
      check('bands: среднее число пар = n₀', sum / k, o.d.nStar(o.pr), 0.1);
      truth('bands: у металла пар нет, у алмаза при 300 К — тоже', run('bands', { mat: 'metal' }, 20).st.pairs.length === 0 && run('bands', { mat: 'diamond' }, 20).st.pairs.length === 0);
    }
    { // pauli: заполнение живое, но кончается ровно на Z; ни в одной подоболочке больше 2(2l+1)
      const o = marginOk('pauli', { Z: 26 }, 26 * 0.45 + 0.1);
      check('pauli: заполнилось ровно Z электронов', o.d.shown(o.st, o.pr), 26, 0);
      let ok = true; for (let Z = 1; Z <= 36; Z++) { const f = o.d.fill({ Z }); ok = ok && f.reduce((a, q) => a + q.e, 0) === Z && f.every(q => q.e <= 2 * (2 * q.l + 1)); }
      truth('pauli: сумма по подоболочкам = Z, ёмкость 2(2l + 1) не превышена (Z = 1…36)', ok);
    }
    marginOk('crystal', { kind: 'covalent' }, 0.5);
  }







  return out;
});

/* Телефон: схема из нескольких панелей показывается по частям, крупно */
{
  const { devices } = await import('playwright');
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'] });
  const ph = await ctx2.newPage();
  await ph.goto(`http://localhost:${port}/index.html`);
  await ph.waitForFunction(() => typeof openSim === 'function' && typeof SIMS === 'object');
  await ph.waitForTimeout(400);
  const r = await ph.evaluate(async () => {
    if (typeof closeHome === 'function') closeHome();
    openSim('uncertainty'); openSimMobile(); S.playing = false;
    await new Promise(r => setTimeout(r, 200)); resize(); fitView(); drawAll();
    const a = A(), bar = document.getElementById('pagebar');
    const n = a.pages ? a.pages.rects.length : 0, s0 = a.view.scale, x0 = a.view.x;
    if (bar) bar.querySelector('button[data-d="1"]').click();
    // стенд целиком на первой части, вторая — поле тетради с журналом
    return { n, shown: !!bar && !bar.hidden, k: a.pages && a.pages.k, card: NB.cardPage(a) };
  });
  res.push({ name: 'телефон: стенд по частям — установка, затем поле (неопределённость)', ok: r.n >= 2 && r.shown && r.k === 1 && r.card, msg: JSON.stringify(r) });
  /* Сцены, где панели стоят вплотную: части заданы самой сценой (pageRects).
     В каждой части текст текущей панели не мельче порога. */
  const MINPX = 9;
  const small = await ph.evaluate(async (MINPX) => {
    const out = {};
    for (const id of ['periodic', 'quarks', 'rlc', 'battery', 'nucleus', 'fermi', 'bands', 'bench', 'emwave']) {
      if (typeof closeHome === 'function') closeHome();
      openSim(id); openSimMobile(); S.playing = false;
      await new Promise(r => setTimeout(r, 120)); resize(); fitView();
      const a = A(), n = a.pages ? a.pages.rects.length : 0, fonts = [];
      const ft = sctx.fillText;
      sctx.fillText = function (t, x, y, w) {
        const m = this.getTransform(), sc = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) / DPR;
        const fm = /([\d.]+)px/.exec(this.font), px = (fm ? +fm[1] : 10) * sc;
        const P = A().pages, r = P && P.rects[P.k], [sx, sy] = [(m.a * x + m.c * y + m.e) / DPR, (m.b * x + m.d * y + m.f) / DPR];
        if (r && String(t).trim()) { const [x0, y0] = toScreen(r.x0, r.y1), [x1, y1] = toScreen(r.x1, r.y0);
          if (sx > x0 && sx < x1 && sy > y0 && sy < y1 && this.globalAlpha > 0.3) fonts.push([px, String(t).slice(0, 24)]); }
        return ft.apply(this, arguments);
      };
      try { for (let k = 0; k < Math.max(n, 1); k++) { if (a.pages) { a.pages.k = k; a.view = Object.assign(a.view, pageView(a)); } drawAll(); } }
      finally { sctx.fillText = ft; }
      fonts.sort((p, q) => p[0] - q[0]);
      out[id] = { n, min: fonts.length ? +fonts[0][0].toFixed(1) : 0, what: fonts.length ? fonts[0][1] : '', med: fonts.length ? +fonts[fonts.length >> 1][0].toFixed(1) : 0 };
    }
    return out;
  }, MINPX);
  for (const [id, q] of Object.entries(small))
    res.push({ name: `телефон: ${id} по частям, текст не мельче ${MINPX}px`, ok: q.n >= 2 && q.min >= MINPX, got: `${q.n} ч., мин ${q.min}px «${q.what}», медиана ${q.med}px`, d: 0, msg: JSON.stringify(q) });
  /* Введение: все кадры рисуются без ошибок и быстро; физика в кадрах честная */
  const film = await ph.evaluate(() => {
    FILM.open(); cancelAnimationFrame(FILM.raf); FILM.raf = 0;
    const out = { shown: !!document.getElementById('film'), still: FILM.still, worst: 0, sum: 0, n: 0, err: null };
    try { for (let t = 0; t < 29.9; t += 0.25) { FILM.advance(t); FILM.t = t; const t0 = performance.now(); FILM.frame(); const ms = performance.now() - t0; out.worst = Math.max(out.worst, ms); out.sum += ms; out.n++; } }
    catch (e) { out.err = String(e); }
    // маятник: период по переходам через ноль против 2π√(L/g)(1 + θ₀²/16 + 11θ₀⁴/3072)
    FILM.reset(); const P = FILM.pend, th0 = P.th, zs = []; let prev = P.th;
    for (let i = 0; i < 240 * 8; i++) { FILM.stepPend(1 / 240); if (prev > 0 && P.th <= 0) zs.push(P.t - (1 / 240) * P.th / (P.th - prev)); prev = P.th; }
    out.Tm = (zs[zs.length - 1] - zs[0]) / (zs.length - 1);
    out.Tth = 2 * Math.PI * Math.sqrt(P.L / P.g) * (1 + th0 * th0 / 16 + 11 * th0 ** 4 / 3072);
    // облако |ψ₂₁₀|²: ⟨z²⟩/⟨x²⟩ = 3 (⟨r²⟩ = 30a₀², ⟨cos²θ⟩ = 3/5)
    let zz = 0, xx = 0; for (const q of FILM.cloud) { zz += q[1] * q[1]; xx += q[0] * q[0]; } out.ratio = zz / xx;
    FILM.close(); out.closed = !document.getElementById('film') || document.getElementById('film').classList.contains('out');
    out.seen = LS.get('filmSeen', 0);
    return out;
  });
  res.push({ name: 'введение: открывается, все кадры рисуются без ошибок', ok: film.shown && !film.err && film.n > 100, msg: JSON.stringify(film) });
  res.push({ name: 'введение: кадр в среднем < 4 мс (60 fps с запасом)', ok: film.sum / film.n < 4, got: `${(film.sum / film.n).toFixed(2)} мс, худший ${film.worst.toFixed(1)} мс`, d: 0, msg: JSON.stringify(film) });
  const near = (name, got, want, tol) => { const d = Math.abs(got - want) / Math.abs(want); res.push({ name, ok: isFinite(got) && d <= tol, got, d, msg: `получено ${got}, ожидалось ${want}` }); };
  near('введение: период маятника = 2π√(L/g)·(1 + θ₀²/16 + …)', film.Tm, film.Tth, 2e-4);
  near('введение: облако |ψ₂₁₀|², ⟨z²⟩/⟨x²⟩ = 3', film.ratio, 3, 0.08);
  res.push({ name: 'введение: «пропустить» закрывает и запоминает', ok: film.closed && !!film.seen, msg: JSON.stringify(film) });
  await ctx2.close();
}
{
  const ctx3 = await browser.newContext({ reducedMotion: 'reduce' });
  const pr = await ctx3.newPage();
  await pr.goto(`http://localhost:${port}/index.html`);
  await pr.waitForFunction(() => typeof FILM === 'object' && typeof WAVEPACKET === 'object');
  await pr.waitForTimeout(600);
  const r = await pr.evaluate(() => { const auto = !!document.getElementById('film');
    FILM.open(); const still = FILM.still, raf = FILM.raf; FILM.tap(); const k = FILM.k; FILM.close(); return { auto, still, raf, k }; });
  res.push({ name: 'введение при «уменьшить движение»: само не идёт, кадры неподвижны и листаются', ok: !r.auto && r.still && !r.raf && r.k === 1, msg: JSON.stringify(r) });
  await ctx3.close();
}
await browser.close();
server.close();
let bad = 0;
for (const r of res) {
  if (r.ok) console.log(`  ok    ${r.name}` + (process.env.VERBOSE && r.got != null ? `  [${r.got}; расх. ${r.d.toExponential(1)}]` : ""));
  else { bad++; console.log(`  ОШИБ  ${r.name}\n         · ${r.msg}`); }
}
if (errs.length) { console.log('\nОшибки страницы:', errs.slice(0, 3)); }
console.log(`\nпроверок ${res.length}, расхождений ${bad}`);
process.exit(bad ? 1 : 0);
