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
    return { n, shown: !!bar && !bar.hidden, moved: a.pages && a.pages.k === 1 && (a.view.x !== x0 || a.view.y !== 0), k: a.pages && a.pages.k,
      bigger: s0 > a.pages.base.scale * 1.3 };
  });
  res.push({ name: 'телефон: схема по частям (неопределённость)', ok: r.n >= 2 && r.shown && r.moved && r.bigger, msg: JSON.stringify(r) });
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
