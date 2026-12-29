'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { optimizarPresupuesto } = require('../optimizador.js');
const Ofertas = require('../ofertas.js');
const goals = ['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion'];
const game = (id, price, extra = {}) => ({ id: String(id), name: 'Juego ' + id, price, currency: 'EUR',
  tagList: ['RPG'], s: 0.5, originalCents: 1500, quality: 40, durationMinutes: 45, ...extra });
const optimize = (rows, limit, objetivo) => optimizarPresupuesto(rows, limit, { objetivo, moneda: 'EUR' });
const ids = result => result.juegos.map(g => g.id);

test('7.3 · afinidad conserva precisión, suma céntimos y no modifica las filas', () => {
  const rows = Object.freeze([
    game(1, 0.3, { s: 0.9 }), game(2, 0.1, { s: 0.45 }), game(3, 0.2, { s: 0.450000001 }),
    game(4, 0.01, { noData: true, s: 1 })
  ].map(Object.freeze));
  const result = optimize(rows, 0.31, 'afinidad');
  assert.deepEqual(result, { juegos: [rows[1], rows[2]], totalCentimos: 30, saldoCentimos: 1, valorTotal: 0.900000001 });
  assert.equal(result.juegos[0], rows[1]);
  assert.equal(optimize(rows, 0.1 + 0.2, 'afinidad').saldoCentimos, 0);
  assert.deepEqual(ids(optimize(rows, 0.29, 'afinidad')), ['3']);
});

test('7.3 · ahorro absoluto observado frente a porcentajes redondeados y estimaciones', () => {
  const rows = [
    game(1, 4.99, { originalCents: 999 }), game(2, 2.98, { originalCents: 662 }),
    game(3, 2.01, { originalCents: 339 }), game(4, 0.01, { originalCents: null, orig: 900, off: '-99%' }),
    game(5, 0.01, { originalCents: 1 }), game(6, 0.01, { originalCents: 50.1 })
  ];
  assert.deepEqual(optimize(rows, 5, 'ahorro'), {
    juegos: rows.slice(1, 3), totalCentimos: 499, saldoCentimos: 1, valorTotal: 502
  });
});

test('7.3 · precio tachado regional con separadores, sin adivinar importes ni convertir divisas', () => {
  for (const [label, currency, expected] of [
    ['1.234,56 €', 'EUR', 123456], ['1\u00a0234,56€', 'EUR', 123456], ['£1.29', 'GBP', 129],
    ['R$ 59,99', 'BRL', 5999], ['US$ 1,000.00', 'USD', 100000], ['Mex$ 24.00', 'MXN', 2400],
    ['99 MXN', 'MXN', 9900], ['0,01 €', 'EUR', 1], ['9.99 USD', 'EUR', null], ['R$ 40,00', 'USD', null],
    ['1,999,99 €', 'EUR', null], ['-3,00 €', 'EUR', null], ['2.333 €', 'EUR', null],
    ['1e4', 'EUR', null], ['4,00 € extra', 'EUR', null], ['', 'EUR', null]
  ]) assert.equal(Ofertas.originalCents(undefined, label, currency), expected, label);
  assert.equal(Ofertas.originalCents('231', null, 'EUR'), 231);
  assert.equal(Ofertas.originalCents('231', '£2.31', 'EUR'), null);
  assert.equal(Ofertas.originalCents('2.31', null, 'EUR'), null);
});

test('7.3 · cantidad y variedad funcionan sin perfil y desempatan por gasto e identificador', () => {
  const rows = [
    game(1, 1, { tagList: [' RPG ', 'Puzzle'] }), game(2, 1, { tagList: ['rpg'] }),
    game(3, 1.99, { tagList: ['Puzzle'] }), game(4, 0.01, { tagList: [] }),
    game(5, 2, { tagList: ['Acción'] })
  ].map(g => ({ ...g, s: -1, noData: true }));
  for (const list of [rows, rows.slice().reverse()]) {
    assert.deepEqual(ids(optimize(list, 3, 'cantidad')), ['4', '1', '2']);
    const variety = optimize(list, 3, 'variedad');
    assert.deepEqual(ids(variety), ['1', '3']);
    assert.equal(variety.valorTotal, 2);
    assert.equal(variety.saldoCentimos, 1);
    assert.equal(optimize(list, 10, 'variedad').juegos.length, 3);
  }
});

test('7.3 · calidad y duración requieren datos propios, sin usar horas de otros juegos', () => {
  const rows = [
    game(1, 5, { quality: 90, durationMinutes: 120 }), game(2, 2, { quality: 45, durationMinutes: 60 }),
    game(3, 2, { quality: 45, durationMinutes: 59 }),
    game(4, 1, { quality: null, durationMinutes: null, pct: 99, like: { hours: 999 }, playtime_forever: 9999 }),
    game(5, 1, { quality: 101, durationMinutes: Infinity }), game(6, 1, { quality: -5, durationMinutes: 2.5 })
  ];
  assert.deepEqual(optimize(rows, 5, 'calidad'), {
    juegos: rows.slice(1, 3), valorTotal: 90, totalCentimos: 400, saldoCentimos: 100
  });
  assert.deepEqual(ids(optimize(rows, 5, 'duracion')), ['1']);
  assert.equal(optimize(rows, 20, 'duracion').valorTotal, 239);
});

test('7.3 · los seis criterios excluyen no disponibles, packs, poseídos y duplicados, incluso sin perfil', () => {
  const rows = [
    game(1, 1), game(1, 0.89), game(2, 0.1), game(2, 0.01, { owned: true }),
    game(3, 0.3, { badge: 'En tu biblioteca' }), game(3, 0.2), game(4, 0.1, { bundle: true }),
    game(5, 0.1, { currency: 'USD' }), game(6, 0.1, { available: false }), game(7, 0.1, { pending: true }),
    game(8, 0), game(9, null), game(10, -1), game(11, 0.123), game('b12', 1), game('42"><', 1), null
  ];
  for (const goal of goals) {
    const result = optimize(rows, 10, goal);
    assert.deepEqual(result.juegos, [rows[1]], goal);
    assert.equal(result.totalCentimos, 89);
    assert.equal(result.saldoCentimos, 911);
  }
  assert.throws(() => optimizarPresupuesto([rows[0], rows[7]], 2), /moneda/);
});

test('7.3 · casos vacíos, datos ausentes, presupuesto cero y objetivos inválidos', () => {
  const unknown = game(1, 1, { tagList: [], durationMinutes: undefined, s: NaN, originalCents: null, quality: null });
  for (const goal of goals) {
    const empty = { juegos: [], totalCentimos: 0, saldoCentimos: 99, valorTotal: 0 };
    assert.deepEqual(optimize([], 0.99, goal), empty);
    assert.deepEqual(optimize([unknown], 0.99, goal), empty);
    assert.deepEqual(optimize([unknown], 0, goal), { ...empty, saldoCentimos: 0 });
    if (goal !== 'cantidad') assert.deepEqual(optimize([unknown], 5, goal), { ...empty, saldoCentimos: 500 });
  }
  assert.throws(() => optimize([], 5, 'otro'), RangeError);
  assert.throws(() => optimize(null, 5, 'cantidad'), TypeError);
  for (const value of [-1, '1.23', 1.234, NaN, Infinity, 1e9 + 1])
    assert.throws(() => optimize([], value, 'ahorro'), RangeError);
});

test('7.3 · limita filas, ancho y celdas antes de reservar memoria y aprovecha costes con divisor común', () => {
  for (const goal of goals) assert.throws(() => optimize(Array(20001), 1, goal), /20 000/);
  const wide = [game(1, 9999.99), game(2, 9999.98)];
  assert.throws(() => optimize(wide, 10000, 'duracion'), /Reduce el presupuesto/);
  const many = Array.from({ length: 501 }, (_, i) => game(i + 1, i ? 2 : 2.01));
  assert.throws(() => optimize(many, 500, 'calidad'), /Demasiadas combinaciones/);
  assert.equal(optimize(many, 500, 'cantidad').juegos.length, 250);
  assert.equal(optimize(many, 500, 'variedad').juegos.length, 1);
  assert.equal(optimize([game(1, 800000), game(2, 600000)], 1000000, 'duracion').totalCentimos, 60000000);
});

test('7.3 · máximo y menor gasto coinciden con todos los subconjuntos en 60 muestras por objetivo', () => {
  let seed = 73;
  const random = n => (seed = seed * 48271 % 2147483647) % n;
  for (let trial = 0; trial < 60; trial++) {
    const limit = random(200);
    const rows = Array.from({ length: 7 }, (_, i) => {
      const cents = random(60) + 1;
      return game(i + 1, cents / 100, { tagList: ['T' + random(4)], s: random(101) / 100,
        quality: random(101), durationMinutes: random(120), originalCents: cents + random(75) });
    });
    const best = Object.fromEntries(goals.map(k => [k, { cost: 0, value: 0 }]));
    for (let mask = 0; mask < 1 << rows.length; mask++) {
      const subset = rows.filter((_, i) => mask & (1 << i));
      const sum = fn => subset.reduce((n, g) => n + fn(g), 0);
      const cost = sum(g => Math.round(g.price * 100));
      if (cost > limit) continue;
      const values = { afinidad: sum(g => Math.round(g.s * 100)) / 100, ahorro: sum(g => g.originalCents) - cost,
        cantidad: subset.length, variedad: new Set(subset.map(g => g.tagList[0])).size,
        calidad: sum(g => g.quality), duracion: sum(g => g.durationMinutes) };
      for (const goal of goals) {
        const value = values[goal], prev = best[goal];
        if (value > prev.value || (value === prev.value && cost < prev.cost)) best[goal] = { cost, value };
      }
    }
    for (const goal of goals) {
      const r = optimize(rows, limit / 100, goal);
      assert.deepEqual({ cost: r.totalCentimos, value: r.valorTotal }, best[goal], goal + ' muestra ' + trial);
      assert.equal(r.saldoCentimos, limit - best[goal].cost);
      assert.equal(new Set(ids(r)).size, r.juegos.length);
    }
  }
});

// Ejecutar los scripts en el orden de app.html. DOM y almacenamiento locales,
// sin servicios externos ni sustituciones del cálculo, los filtros o los eventos.
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('app.html');
async function page(rows, max = '10') {
  const n = {}, calls = [];
  const document = { getElementById: id => n[id], addEventListener() {} };
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    n[id] = {
      style: {}, value: '', checked: false, classList: { toggle() {} },
      focus() { document.activeElement = this; },
      handlers: {}, addEventListener(type, fn) { (this.handlers[type] ??= []).push(fn); },
      set textContent(value) { this.content = value; this.markup = ''; },
      get textContent() { return this.content; },
      set innerHTML(value) { this.markup = value; this.content = ''; },
      get innerHTML() { return this.markup; }
    };
  }
  const state = { max, packs: false };
  const local = {
    get(keys, cb) { cb(structuredClone(Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]])))); },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const fetch = url => { calls.push(url); throw Error('Consulta inesperada'); };
  const ctx = vm.createContext({ document, window: { addEventListener() {}, fetch }, fetch,
    chrome: { storage: { local }, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } },
    AbortController, URL, URLSearchParams, TextEncoder });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  ctx.rows = structuredClone(rows);
  run("PAGE = 1; done = rows; searchBudget = num($('max').value); view()");
  const select = goal => { n.budgetGoal.value = goal; n.budgetGoal.onchange(); };
  const input = value => { n.max.value = value; n.max.handlers.input.forEach(fn => fn()); };
  const chosen = () => [...n.budgetResult.innerHTML.matchAll(/\/app\/(\d+)"/g)].map(m => m[1]);
  n.budgetPanel.open = true;
  n.budgetPanel.ontoggle();
  return { ctx, n, run, chosen, select, input, calls, state };
}

test('7.3 · selector accesible y seis combinaciones sobre todas las páginas sin consultas nuevas', async () => {
  const selector = html.match(/<select id="budgetGoal"[^>]*>[\s\S]+?<\/select>/)[0];
  assert.match(selector, /aria-describedby="budgetHint"/);
  assert.deepEqual([...selector.matchAll(/value="(\w+)"/g)].map(m => m[1]), goals);
  const { n, chosen, select, calls } = await page([
    game(1, 9.99, { s: 1, off: '-90%', durationMinutes: 45 }),
    game(2, 3, { s: 0.2, off: '-10%', durationMinutes: null }),
    game(3, 2, { s: 0.3, off: '-20%', durationMinutes: 125 }),
    game(4, 4, { s: 0.1, off: '-25%', tagList: ['Racing'], durationMinutes: 120 }),
    game(5, 10, { s: 0, off: '-5%', originalCents: 5001, durationMinutes: null })
  ], '10,00');
  assert.match(n.list.innerHTML, /Juego 1/);
  assert.doesNotMatch(n.list.innerHTML, /Juego 2/);
  assert.deepEqual(chosen(), ['1']);
  assert.match(n.budgetResult.innerHTML, /Total 9,99.*Saldo 0,01.*100 puntos de afinidad/);
  select('ahorro');
  assert.deepEqual(chosen(), ['5']);
  assert.match(n.budgetResult.innerHTML, /Total 10,00.*Saldo 0,00.*Ahorro 40,01.*antes 50,01/);
  select('cantidad');
  assert.deepEqual(chosen(), ['3', '2', '4']);
  assert.match(n.budgetResult.innerHTML, /Total 9,00.*Saldo 1,00.*3 juegos/);
  select('variedad');
  assert.deepEqual(chosen(), ['3', '4']);
  assert.match(n.budgetResult.innerHTML, /Total 6,00.*Saldo 4,00.*RPG.*Racing/);
  select('calidad');
  assert.deepEqual(chosen(), ['1']);
  assert.match(n.budgetResult.innerHTML, /90 puntos de calidad del precio.*90\/100/);
  select('duracion');
  assert.deepEqual(chosen(), ['3', '4']);
  assert.match(n.budgetResult.innerHTML, /Duración 4 h 5 min.*2 h 5 min.*2 h/);
  assert.deepEqual(calls, []);
});

test('7.3 · de la fila de Steam a la combinación con biblioteca, caché regional y minutos explícitos', async () => {
  const { ctx, n, chosen, select, calls, state } = await page([]);
  function row(id, current, regular, minutes) {
    return {
      dataset: { dsAppid: id, durationMinutes: minutes },
      querySelector(selector) {
        if (selector === '[data-price-final]') return { dataset: { priceFinal: current, currency: 'EUR', discount: '90' } };
        if (selector === '.discount_original_price' && regular) return { textContent: regular };
        if (selector === '.title') return { textContent: 'Oferta ' + id };
        return null;
      }
    };
  }
  const entries = [
    row('1', '499', '9,99 €', '90'), row('2', '500', '29,99 €', '50'),
    row('3', '200', '49,99 €', '900'), row('4', '1', '50.00 USD', '—'),
    row('5', '2', '', '0'), row('6', '1', '90,00 €', '900')
  ];
  ctx.DOMParser = class { parseFromString() { return { querySelectorAll: () => entries }; } };
  ctx.searchStore = async () => ctx.parseRows('').items;
  ctx.authInfo = async () => ({ steamid: '1' });
  ctx.userdata = async () => ({ owned: ['3'], wish: [] });
  ctx.owned = async () => [];
  ctx.familyShared = async () => ['6'];
  ctx.bulkTags = async list => Object.fromEntries(list.map(id => [id, ['Puzzle']]));
  select('ahorro');
  await n.go.onclick();
  assert.match(n.status.textContent, /^Listo/);
  assert.deepEqual(chosen(), ['1', '2']);
  assert.match(n.budgetResult.innerHTML, /Total 9,99.*Saldo 0,01.*Ahorro 29,99/);
  assert.equal(state.dc[0].items[0].originalCents, 999);
  assert.equal(state.dc[0].items[3].originalCents, null);
  assert.equal(state.dc[0].items[4].durationMinutes, null);
  select('duracion');
  assert.deepEqual(chosen(), ['1', '2']);
  assert.match(n.budgetResult.innerHTML, /Duración 2 h 20 min/);
  ctx.searchStore = async () => { throw Error('Debe reutilizar la caché'); };
  await n.go.onclick();
  assert.match(n.status.textContent, /^Listo/);
  assert.deepEqual(chosen(), ['1', '2']);
  assert.deepEqual(calls, []);
});

test('7.3 · calidad se recalcula con el historial comparable y respeta mínimos, etiquetas y ocultos', async () => {
  const { n, select, chosen, run, calls } = await page([
    game(1, 10, { off: '-90%' }), game(2, 5, { off: '-20%' }),
    game(3, 5, { off: '-20%', tagList: ['Puzzle'] }), game(4, 1, { off: '', quality: 100 })
  ]);
  select('calidad');
  assert.deepEqual(chosen(), ['1']);
  run(`lows = {
    2: { amountCents: 500, region: 'ES', currency: 'EUR' },
    3: { amountCents: 500, region: 'ES', currency: 'EUR' },
    4: { amountCents: 100, region: 'FR', currency: 'EUR' }
  }; view(false)`);
  assert.deepEqual(chosen(), ['2', '3']);
  assert.match(n.budgetResult.innerHTML, /120 puntos de calidad/);
  n.onlyLows.checked = true;
  n.onlyLows.onchange();
  select('cantidad');
  assert.deepEqual(chosen(), ['2', '3']);
  run("sel = ['Puzzle']; view()");
  assert.deepEqual(chosen(), ['3']);
  run("hidden.add('3'); view()");
  assert.deepEqual(chosen(), []);
  assert.match(n.budgetResult.textContent, /Ningún juego.*Total 0,00.*Saldo 10,00/);
  assert.deepEqual(calls, []);
});

test('7.3 · datos ausentes, cambio de límite y país no dejan una selección obsoleta', async () => {
  const { n, chosen, input, select } = await page([
    game(1, 3.99, { noData: true, s: -1, tagList: [], originalCents: null, durationMinutes: null, off: '' }),
    game(2, 0.01, { currency: 'USD' })
  ]);
  for (const goal of goals.filter(g => g !== 'cantidad')) {
    select(goal);
    assert.deepEqual(chosen(), []);
    assert.match(n.budgetResult.textContent, /Ningún juego.*Saldo 10,00/);
    assert.doesNotMatch(n.budgetResult.textContent, /NaN|undefined|Infinity/);
  }
  select('cantidad');
  input('4,00');
  assert.match(n.budgetResult.innerHTML, /Total 3,99.*Saldo 0,01/);
  for (const value of ['0', '3,999', '-1', '1e1', '', '10 euros']) {
    input(value);
    assert.match(n.budgetResult.textContent, /dos decimales/);
    assert.deepEqual(chosen(), []);
  }
  input('10.01');
  assert.match(n.budgetResult.textContent, /Vuelve a buscar/);
  input('3.99');
  assert.deepEqual(chosen(), ['1']);
  n.cc.value = 'GB';
  n.cc.onchange();
  assert.equal(n.budgetPanel.hidden, true);
  assert.deepEqual(chosen(), []);
});

test('7.3 · buscar y combinar validan el mismo importe antes de iniciar una descarga', async () => {
  const { n, chosen, input, calls } = await page([game(1, 0.49)]);
  for (const value of ['2.001', '5,10 €', '1e2', '1000000000.01']) {
    input(value);
    await n.go.onclick();
    assert.equal(n.status.textContent, n.budgetResult.textContent);
    assert.match(n.status.textContent, /dos decimales|máximo admitido/);
    assert.deepEqual(chosen(), []);
  }
  input(',50');
  assert.deepEqual(chosen(), ['1']);
  assert.match(n.budgetResult.innerHTML, /Saldo 0,01/);
  assert.deepEqual(calls, []);
});

test('7.3 · cancelar una búsqueda recupera la combinación y descarta la respuesta tardía', async () => {
  const { ctx, n, select, chosen } = await page([game(1, 3.99), game(2, 6)]);
  select('duracion');
  const before = n.budgetResult.innerHTML;
  assert.match(before, /Total 9,99.*Duración 1 h 30 min/);
  const wait = Promise.withResolvers();
  ctx.loadDeals = () => wait.promise;
  ctx.authInfo = async () => null;
  const search = n.go.onclick();
  assert.equal(n.budgetPanel.hidden, true);
  assert.deepEqual(chosen(), []);
  n.cancel.onclick();
  assert.equal(n.budgetPanel.hidden, false);
  assert.equal(n.budgetResult.innerHTML, before);
  wait.resolve([game(3, 0.01)]);
  await search;
  assert.equal(n.budgetResult.innerHTML, before);
  assert.deepEqual(chosen(), ['1', '2']);
});

test('7.3 · escapa títulos y etiquetas de la combinación, con enlaces solo a identificadores de Steam', async () => {
  const { n, select, chosen } = await page([
    game(1, 1, { name: '<img src=x>', tagList: ['<script>'], url: 'https://otro.invalid/' }),
    game('1" onclick="x', 1, { tagList: ['T'] })
  ]);
  select('variedad');
  assert.deepEqual(chosen(), ['1']);
  assert.match(n.budgetResult.innerHTML, /https:\/\/store\.steampowered\.com\/app\/1".*noopener noreferrer.*&lt;img src=x&gt;.*&lt;script&gt;/);
  assert.doesNotMatch(n.budgetResult.innerHTML, /<img|<script|onclick|otro\.invalid/);
});

test('7.3 · una combinación grande se pagina sin recortar el total ni repetir el cálculo', async () => {
  const { n, chosen, select, ctx } = await page(Array.from({ length: 101 }, (_, i) => game(i + 1, 0.01)));
  select('cantidad');
  assert.equal(n.budgetPages.hidden, false);
  assert.equal(n.budgetPrev.disabled, true);
  assert.equal(chosen().length, 50);
  const seen = new Set(chosen());
  ctx.optimizarPresupuesto = () => { throw Error('No recalcular al paginar'); };
  for (const expected of [50, 1]) {
    n.budgetNext.onclick();
    assert.equal(chosen().length, expected);
    assert.match(n.budgetResult.innerHTML, /Total 1,01.*Saldo 8,99.*101 juegos/);
    chosen().forEach(id => seen.add(id));
  }
  assert.equal(seen.size, 101);
  assert.equal(n.budgetNext.disabled, true);
  n.budgetPrev.onclick();
  assert.match(n.budgetResult.innerHTML, /Mostrando 51–100/);
  n.budgetPanel.open = false;
  n.budgetPanel.ontoggle();
  assert.equal(n.budgetPages.hidden, true);
  assert.equal(n.budgetNext.onclick, null);
  assert.deepEqual(chosen(), []);
});

test('7.3 · el panel muestra el límite de recursos y permite recuperarse cambiando de criterio', async () => {
  const { n, select, chosen, input } = await page([game(1, 9999.99), game(2, 9999.98)], '10000');
  assert.match(n.budgetResult.textContent, /Demasiadas combinaciones.*filtros/);
  select('cantidad');
  assert.deepEqual(chosen(), ['2']);
  assert.match(n.budgetResult.innerHTML, /Saldo 0,02/);
  select('duracion');
  assert.match(n.budgetResult.textContent, /Demasiadas combinaciones/);
  input('9999,98');
  assert.deepEqual(chosen(), ['2']);
  assert.match(n.budgetResult.innerHTML, /Saldo 0,00/);
});

test('7.7 · el presupuesto de duración indica cuántos juegos filtrados tienen duración conocida', async () => {
  const { n, select, run } = await page([
    game(1, 1, { durationMinutes: 45 }),
    game(2, 1, { durationMinutes: null }),
    game(3, 1, { durationMinutes: 125 }),
    game(4, 1, { durationMinutes: 120 }),
    game(5, 1, { durationMinutes: undefined })
  ], '10');
  select('duracion');
  assert.match(n.budgetHint.textContent, /Suma solo duraciones conocidas/);
  assert.match(n.budgetHint.textContent, / Duración conocida en 3 de 5 juegos filtrados\./);
  run("hidden.add('1'); view()");
  assert.match(n.budgetHint.textContent, / Duración conocida en 2 de 4 juegos filtrados\./);
  select('afinidad');
  assert.doesNotMatch(n.budgetHint.textContent, /Duración conocida/);
});

test('7.7 · la combinación mejor se compara con la opción individual sin enlaces nuevos ni datos sin escapar', async () => {
  const { n, select, chosen } = await page([
    game(1, 1, { s: 0.5, name: '<b>Juego</b>' }),
    game(2, 1, { s: 0.5 })
  ], '2');
  select('afinidad');
  assert.deepEqual(chosen().sort(), ['1', '2']);
  const markup = n.budgetResult.innerHTML;
  const at = markup.indexOf('Mejor opción individual:');
  assert.ok(at >= 0, 'debe mostrar el bloque individual');
  const block = markup.slice(at);
  assert.match(block, /&lt;b&gt;Juego&lt;\/b&gt;/);
  assert.doesNotMatch(markup, /<b>Juego<\/b>/);
  assert.match(block, /1,00\s*€/);
  assert.match(block, /50/);
  assert.match(block, /[Ss]aldo/);
  assert.match(markup, /La combinación consigue \+[\d.,]+ de /);
  assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
});

test('7.7 · misma afinidad con combinación más barata y la individual fuera de la combinación', async () => {
  const { n, select, chosen } = await page([
    game(1, 5, { s: 0.8, name: '<img src=x>' }),
    game(2, 1, { s: 0.4 }),
    game(3, 1, { s: 0.4 })
  ], '5');
  select('afinidad');
  assert.deepEqual(chosen().sort(), ['2', '3']);
  assert.ok(!chosen().includes('1'));
  const markup = n.budgetResult.innerHTML;
  const at = markup.indexOf('Mejor opción individual:');
  assert.ok(at >= 0, 'debe mostrar el bloque individual');
  const block = markup.slice(at);
  assert.match(block, /&lt;img src=x&gt;/);
  assert.doesNotMatch(markup, /<img src=x>/);
  assert.match(block, /5,00\s*€/);
  assert.match(block, /80/);
  assert.match(block, /0,00/);
  assert.match(markup, /Misma [^,\n]+, pero la combinación gasta [^\n]*3,00[^\n]* menos\./);
  assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
});

test('7.7 · con el mismo valor y gasto los seis objetivos muestran el veredicto acordado', async () => {
  for (const objetivo of goals) {
    const extras = objetivo === 'calidad' ? [{ off: '-40%' }, { off: '-40%' }] : [{}, {}];
    const { n, select, chosen } = await page([game(1, 2, extras[0]), game(2, 3, extras[1])], '2');
    select(objetivo);
    assert.deepEqual(chosen(), ['1'], objetivo);
    const markup = n.budgetResult.innerHTML;
    assert.match(markup, /Mejor opción individual:/, objetivo);
    assert.match(markup, /Misma [^\n]+ y el mismo gasto\./, objetivo);
    assert.doesNotMatch(markup, /NaN|undefined|Infinity/, objetivo);
  }
});

test('7.7 · sin opción individual válida no aparece el bloque y se conserva el mensaje de vacío', async () => {
  const empty = await page([game(1, 3.99, { durationMinutes: null })], '10');
  empty.select('duracion');
  assert.match(empty.n.budgetResult.textContent, /Ningún juego/);
  assert.doesNotMatch(empty.n.budgetResult.innerHTML, /Mejor opción individual:/);
  const valid = await page([game(1, 3.99, { durationMinutes: 90 })], '10');
  valid.select('duracion');
  assert.match(valid.n.budgetResult.innerHTML, /Mejor opción individual:/);
  assert.match(valid.n.budgetResult.innerHTML, /Misma [^\n]+ y el mismo gasto\./);
});

test('7.7 · la opción individual no se recalcula al paginar la combinación', async () => {
  const rows = Array.from({ length: 101 }, (_, i) => game(i + 1, 0.01, { s: 0.5 + (i % 2) * 0.1 }));
  const { ctx, n, select, chosen } = await page(rows, '10');
  select('afinidad');
  assert.match(n.budgetResult.innerHTML, /Mejor opción individual:/);
  assert.match(n.budgetResult.innerHTML, /La combinación consigue \+[\d.,]+ de /);
  assert.equal(chosen().length, 50);
  ctx.optimizarPresupuesto = () => { throw Error('No recalcular al paginar'); };
  ctx.mejorOpcionIndividual = () => { throw Error('No recalcular la individual al paginar'); };
  n.budgetNext.onclick();
  assert.equal(chosen().length, 50);
  assert.match(n.budgetResult.innerHTML, /Mejor opción individual:/);
  assert.match(n.budgetResult.innerHTML, /La combinación consigue \+[\d.,]+ de /);
  assert.doesNotMatch(n.budgetResult.innerHTML, /NaN|undefined|Infinity/);
  n.budgetPrev.onclick();
  assert.equal(chosen().length, 50);
});
