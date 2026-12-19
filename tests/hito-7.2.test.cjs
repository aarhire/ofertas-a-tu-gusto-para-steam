'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Ofertas = require('../ofertas.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('app.html');
const game = (id, fields = {}) => ({ id: String(id), name: 'Juego ' + id, tagList: ['RPG'],
  price: 4, currency: 'EUR', off: '-50%', s: 0.8, url: 'https://store.steampowered.com/app/' + id, ...fields });
const low = (amount, currency = 'EUR', extra = {}) => ({ price: { amount, currency }, ...extra });
const history = data => Ofertas.history(data, 'ES', 'EUR');
const evaluate = (fields, data) => Ofertas.evaluate(game(1, fields), history(data), 'ES', 'EUR');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('la calidad solo depende del precio, la recomendación cambia con los gustos y no modifica la afinidad', () => {
  const row = Object.freeze(game(1, { price: 8, off: '-40%' }));
  const known = history(low(2));
  const result = Ofertas.evaluate(row, known, 'ES', 'EUR');
  assert.equal(result.differenceCents, 600);
  assert.equal(result.quality, 33); // (40 + 25) / 2
  assert.equal(result.affinity, 80);
  assert.equal(result.recommendation, 57);
  const other = Ofertas.evaluate({ ...row, s: 0 }, known, 'ES', 'EUR');
  assert.equal(other.quality, 33);
  assert.equal(other.recommendation, 17);
  assert.equal(Ofertas.evaluate(row, history(low(8)), 'ES', 'EUR').quality, 70);
  assert.equal(Ofertas.evaluate({ ...row, off: '-60%' }, known, 'ES', 'EUR').quality, 43);
  assert.equal(row.s, 0.8);
});

test('sin datos usa solo la señal conocida, conserva el cero y evita una recomendación ficticia', () => {
  assert.equal(evaluate({}).quality, 50);
  assert.equal(evaluate({ off: '', offN: 0 }, low(1)).quality, 25);
  assert.equal(evaluate({ off: '', offN: 0 }).quality, null);
  assert.equal(evaluate({ off: '0%', s: 0 }).recommendation, 0);
  assert.equal(evaluate({ off: '−100 %' }).quality, 100);
  assert.equal(evaluate({ off: '-101%' }).quality, null);
  assert.equal(evaluate({ off: '-35%?' }).quality, null);
  assert.equal(evaluate({ bundle: true }, low(4)).quality, 50);
  assert.equal(evaluate({ bundle: true }, low(4)).isLow, false);
  for (const fields of [{ noData: true }, { s: -1 }, { s: undefined }, { s: NaN }, { pending: true }]) {
    const result = evaluate(fields, low(4));
    assert.equal(result.quality, 75);
    assert.equal(result.affinity, null);
    assert.equal(result.recommendation, null);
  }
  for (const price of [null, undefined, '', '2', -2, Infinity, NaN, 1.005]) {
    const result = evaluate({ price }, low(1));
    assert.equal(result.quality, null);
    assert.equal(result.recommendation, null);
    assert.equal(result.isLow, false);
  }
});

test('los mínimos se comparan en céntimos incluso cerca de cero, sin usar el redondeo de la nota', () => {
  for (const [price, min, difference, isLow] of [
    [4.1, 4.1, 0, true], [4.09, 4.1, -1, true], [4.11, 4.1, 1, false],
    [0, 0, 0, true], [0, 0.01, -1, true], [0.01, 0, 1, false], [99.99, 99.98, 1, false]
  ]) {
    const result = evaluate({ price, off: '' }, low(min));
    assert.equal(result.differenceCents, difference);
    assert.equal(result.isLow, isLow);
    assert.equal(result.quality, min === 0 && price > 0 ? 0 : 100);
  }
});

test('descarta importes inválidos, monedas distintas y mínimos de otro país incluso con moneda común', () => {
  for (const data of [null, {}, low(1, 'USD'), low(1, ''), low('1'), low(null), low(NaN),
    low(-0.1), low(2.005), low(Infinity), low(Number.MAX_SAFE_INTEGER)]) assert.equal(history(data), null);
  const known = history(low(4, 'EUR', { cut: -1, timestamp: '2026-02-31', shop: { name: 61 } }));
  assert.deepEqual([known.date, known.cut, known.shop], [null, null, '']);
  assert.equal(Ofertas.evaluate(game(1), known, 'FR', 'EUR').low, null);
  assert.equal(Ofertas.evaluate(game(1), known, 'US', 'USD').low, null);
  assert.equal(evaluate({ currency: 'USD' }, low(4)).priceCents, null);
  assert.equal(history(low(4, 'EUR', { regular: { amount: 8, currency: 'USD' } })).regularCents, null);
  assert.equal(history(low(4, 'EUR', { regular: { amount: 3, currency: 'EUR' } })).regularCents, null);
});

// Ejecutar los scripts y eventos reales de la extensión con DOM, almacenamiento y transporte locales.
async function page(rows, initial = {}) {
  const nodes = {}, calls = [], copies = [];
  const document = { getElementById: id => nodes[id], addEventListener() {} };
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) nodes[id] = {
    style: {}, value: '', checked: false, classList: { toggle() {} }, addEventListener() {},
    focus() { document.activeElement = this; }, scrollIntoView() {}
  };
  const state = { max: '10', ...initial };
  const local = {
    get(keys, cb) {
      cb(structuredClone(Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]]))));
    },
    async set(values, cb) { Object.assign(state, structuredClone(values)); cb?.(); }
  };
  const context = vm.createContext({
    document, AbortController, AbortSignal, URLSearchParams, TextEncoder,
    chrome: { storage: { local }, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } },
    window: { addEventListener() {}, fetch() { throw Error('Transporte no simulado'); } },
    navigator: { clipboard: { async writeText(text) { copies.push(text); } } },
    prompt: () => 'Favoritas'
  });
  const run = script => vm.runInContext(script, context);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  context.rows = structuredClone(rows);
  run('done = rows; searchBudget = 10');
  const api = {
    lookup: ids => Object.fromEntries(ids.map(id => [id, 'u' + id.slice(4)])),
    history: ids => ids.map(id => ({ id, low: low(4) }))
  };
  context.fetch = async (url, options) => {
    const { pathname, searchParams, origin } = new URL(url);
    const body = JSON.parse(options.body);
    calls.push({ pathname, origin, body, searchParams, signal: options.signal, credentials: options.credentials });
    const fn = pathname.includes('/lookup/') ? api.lookup : api.history;
    return { ok: true, json: () => fn(body) };
  };
  const toggle = checked => { nodes.onlyLows.checked = checked; nodes.onlyLows.onchange(); };
  const sort = value => { nodes.sort.value = value; nodes.sort.onchange(); };
  const ids = () => Array.from(run('filtered()'), row => row.id);
  return { ctx: context, n: nodes, copies, state, run, api, calls, toggle, sort, ids };
}

test('Steam distingue gratis de precio vacío, ilegible o en otra moneda y no inventa descuentos', async () => {
  const { ctx } = await page([]);
  const rows = ['0', '', '—', '-1', '123', '819', '489', '455'].map((priceFinal, i) => ({
    dataset: { dsAppid: String(i + 1) },
    querySelector(selector) {
      if (selector === '[data-price-final]') return { dataset: { priceFinal,
        currency: i === 4 ? 'USD' : 'EUR', discount: i === 7 ? '20' : undefined } };
      if (selector === '.discount_final_price' && i === 6) return { textContent: 'US$4.89' };
      if (selector === '.discount_pct' && i === 5) return { textContent: '-45%' };
      return null;
    }
  }));
  ctx.DOMParser = class { parseFromString() { return { querySelectorAll: () => rows }; } };
  const { items } = ctx.parseRows('');
  assert.deepEqual(Array.from(items, item => item.price), [0, null, null, null, null, 8.19, null, 4.55]);
  assert.equal(items[0].offN, null);
  assert.equal(items[5].offN, 45);
  assert.equal(items[7].offN, 20);
  assert.equal(ctx.passes(items[0], { minOff: 1 }), false);
});

test('la divisa visible debe ser compatible con la región, incluidos los distintos símbolos de dólar', () => {
  for (const [label, expected] of [['1,39 €', 'EUR'], ['£1.39', 'GBP'], ['R$ 4,75', 'BRL'],
    ['US$ 4.75', 'USD'], ['Mex$ 24.00', 'MXN'], ['MEX$ 24.00', 'MXN'], ['24.00MXN', 'MXN']]) {
    for (const currency of ['EUR', 'GBP', 'BRL', 'USD', 'MXN'])
      assert.equal(Ofertas.matchesCurrency(label, currency), currency === expected, label + ' en ' + currency);
  }
  // Desde 7.6 el símbolo sin corroboración no acredita ninguna de las dos monedas.
  assert.equal(Ofertas.matchesCurrency('$4.75', 'MXN'), false);
  assert.equal(Ofertas.matchesCurrency('$4.75', 'USD'), false);
  assert.equal(Ofertas.matchesCurrency('4.75 CAD', 'USD'), false);
});

test('sin clave no se consulta nada, el filtro vacío se explica y puede retirarse', async () => {
  const { n, ctx, toggle, calls, ids } = await page([
    game(1, { off: '', offN: 0, noData: true }), game(2, { s: 0, off: '-0%' }), game(3, { price: null })
  ]);
  ctx.view();
  assert.match(n.list.innerHTML, /Calidad del precio <b>—<\/b>/);
  assert.match(n.list.innerHTML, /Recomendación <b>—<\/b>/);
  assert.match(n.list.innerHTML, /0\/100<\/b> \(solo descuento\)/);
  assert.match(n.list.innerHTML, /Precio de Steam no disponible/);
  assert.doesNotMatch(n.list.innerHTML, /Gratis|NaN|undefined|Infinity/);
  toggle(true);
  assert.deepEqual(ids(), []);
  assert.equal(n.copy.disabled, true);
  assert.equal(n.clearFilters.hidden, false);
  assert.match(n.historyStatus.textContent, /clave opcional/);
  assert.match(n.emptyText.textContent, /Sin mínimos confirmados/);
  n.clearFilters.onclick();
  assert.equal(n.onlyLows.checked, false);
  assert.equal(ids().length, 3);
  assert.equal(calls.length, 0);
});

test('la ficha atribuye el mínimo a ITAD y su tienda, en el país y moneda correctos, con metadatos opcionales', async () => {
  const { ctx, n, api, calls, ids, toggle, copies } = await page([
    game(1), game(2), game(3), game(4), game(5), game(6, { price: null }), game('b1', { bundle: true })
  ].map(g => ({ ...g, currency: 'USD' })), { cc: 'US', itad: 'prueba&local' });
  api.lookup = () => ({ 'app/1': 'uno', 'app/2': 'dos', 'app/3': 'tres', 'app/4': 'cuatro', 'app/99': 'ajeno' });
  api.history = () => [
    { id: 'ajeno', low: low(9, 'USD') }, { id: 'dos', low: low(4, 'EUR') }, null,
    { id: 'tres', low: low(3.99, 'USD', { regular: { amount: 7.98, currency: 'USD' } }) },
    { id: 'tres', low: low(5, 'USD') }, { id: 'cuatro', low: low(-2, 'USD') },
    { id: 'uno', low: low(4, 'USD', { shop: { name: '<Tienda & local>' }, timestamp: '2025-11-09T18:12:00Z', cut: 75 }) }
  ];
  ctx.view();
  await tick();
  assert.deepEqual(calls.map(c => c.pathname), ['/lookup/id/shop/61/v1', '/games/historylow/v1']);
  assert.deepEqual(calls[0].body, ['app/1', 'app/2', 'app/3', 'app/4', 'app/5']);
  assert.deepEqual(calls[1].body, ['uno', 'dos', 'tres', 'cuatro']);
  assert.equal(calls[1].searchParams.get('country'), 'US');
  for (const call of calls) {
    assert.equal(call.origin, 'https://api.isthereanydeal.com');
    assert.equal(call.credentials, 'omit');
    assert.equal(call.searchParams.get('key'), 'prueba&local');
  }
  assert.match(n.list.innerHTML, /IsThereAnyDeal \(US, USD\) · mínimo histórico entre tiendas 4,00/);
  assert.match(n.list.innerHTML, /&lt;Tienda &amp; local&gt; · 2025-11-09 · descuento entonces 75 %/);
  assert.match(n.list.innerHTML, /Steam está 0,01.*por encima/);
  assert.match(n.list.innerHTML, /precio de lista entonces 7,98/);
  assert.match(n.list.innerHTML, /Iguala el mínimo histórico/);
  assert.match(n.list.innerHTML, /Sin historial de packs/);
  assert.doesNotMatch(n.list.innerHTML, /<Tienda|€|prueba&local|9,00/);
  assert.match(n.historyStatus.textContent, /2 de 5/);
  toggle(true);
  assert.deepEqual(ids(), ['1']);
  await n.copy.onclick();
  assert.match(copies[0], /Juego 1.*Afinidad 80%.*Calidad del precio 75\/100.*Recomendación 78\/100.*IsThereAnyDeal/);
  assert.doesNotMatch(copies[0], /Juego 2|prueba&local/);
  assert.equal(calls.length, 2, 'los huecos de una respuesta válida no disparan consultas en bucle');
});

test('el filtro busca más allá de la página visible, respeta etiquetas, ocultos y presupuesto, y reutiliza datos', async () => {
  const { n, ctx, run, api, calls, ids, toggle } = await page([
    game(1), game(2, { tagList: ['Acción'] }), game(3), game(4), game(5, { price: 3.99 })
  ], { itad: 'simulada', hidden: ['3'] });
  run("PAGE = 1; sel = ['RPG']");
  api.history = uuids => uuids.map(id => ({ id, low: low(id === 'u1' ? 3.99 : 4) }));
  ctx.view();
  await tick();
  assert.deepEqual(calls[0].body, ['app/1']);
  assert.match(n.historyStatus.textContent, /esta página/);
  n.budgetPanel.open = true;
  toggle(true);
  assert.match(n.emptyText.textContent, /Buscando mínimos/);
  assert.deepEqual(calls[2].body, ['app/4', 'app/5']);
  await tick();
  assert.deepEqual(ids(), ['4', '5']);
  assert.match(n.count.textContent, /Mostrando 2 de 5. Página 1 de 2/);
  assert.match(n.budgetResult.innerHTML, /Total 7,99.*Saldo 2,01/);
  assert.doesNotMatch(n.budgetResult.innerHTML, /Juego [123]/);
  n.pager.onclick({ target: { dataset: { p: '2' } } });
  assert.match(n.list.innerHTML, /Juego 5/);
  assert.match(n.list.innerHTML, /Mejora el mínimo histórico/);
  assert.match(n.list.innerHTML, /0,01.*por debajo/);
  toggle(false);
  assert.deepEqual(ids(), ['1', '4', '5']);
  assert.equal(calls.length, 4);
});

test('orden global por calidad y recomendación, desconocidos al final y recálculo tras votar', async () => {
  const { run, api, calls, ids, sort, ctx, n } = await page([
    game(1, { s: 0.7, off: '-60%' }), game(2, { s: 0.3, off: '-50%' }),
    game(3, { s: -1, noData: true, off: '-90%' }), game(4, { s: 1, off: '' }), game(5, { s: 0, off: '0%' })
  ], { itad: 'simulada' });
  run('PAGE = 1');
  api.history = () => [{ id: 'u1', low: low(1) }, { id: 'u2', low: low(4) }];
  sort('quality');
  await tick();
  assert.equal(calls[0].body.length, 5);
  assert.deepEqual(ids(), ['3', '2', '1', '5', '4']);
  sort('recommendation');
  assert.deepEqual(ids(), ['1', '2', '5', '3', '4']);
  assert.match(n.list.innerHTML, /Calidad del precio <b>43\/100/);
  await ctx.saveVotes({ 2: { sign: 1, tags: [] } });
  assert.deepEqual(ids(), ['2', '1', '5', '3', '4']);
  assert.match(n.list.innerHTML, /Recomendación <b>62\/100/);
  assert.equal(calls.length, 2);
  sort('aff');
  assert.equal(ids()[0], '4');
});

test('un fallo de lote conserva los mínimos previos, evita bucles y permite reintentar solo los pendientes', async () => {
  const { n, ctx, api, calls, ids, toggle, state } = await page(
    Array.from({ length: 101 }, (_, i) => game(i + 1)), { itad: 'simulada' });
  const response = api.history;
  const before = structuredClone(state);
  api.history = batch => {
    if (batch.length === 1) throw Error('fallo con key=simulada');
    return response(batch);
  };
  toggle(true);
  ctx.view();
  await tick();
  assert.deepEqual(calls.map(call => call.body.length), [100, 100, 1, 1]);
  assert.equal(ids().length, 100);
  assert.match(n.historyStatus.textContent, /Consulta incompleta/);
  assert.doesNotMatch(n.historyStatus.textContent + n.list.innerHTML, /simulada/);
  assert.deepEqual(state, before, 'el error de la API no añade registros ni altera las preferencias');
  assert.equal(n.retryHistory.hidden, false);
  ctx.view();
  assert.equal(calls.length, 4);
  api.history = response;
  n.retryHistory.onclick();
  await tick();
  assert.deepEqual(calls[4].body, ['app/101']);
  assert.equal(ids().length, 101);
  assert.equal(n.retryHistory.hidden, true);
  assert.match(n.historyStatus.textContent, /101 de 101/);
  assert.equal(state.lows, undefined);
});

test('el filtro muestra avances y al desmarcarlo detiene las consultas innecesarias de las siguientes páginas', async () => {
  const { n, api, calls, toggle, run } = await page(
    Array.from({ length: 201 }, (_, i) => game(i + 1)), { itad: 'simulada' });
  const delayed = Promise.withResolvers();
  api.history = batch => batch.includes('u1') ? [{ id: 'u1', low: low(4) }] : delayed.promise;
  toggle(true);
  await tick();
  assert.match(n.historyStatus.textContent, /100 de 201 comprobados/);
  assert.match(n.list.innerHTML, /Iguala el mínimo histórico/);
  assert.match(n.count.textContent, /Mostrando 1 de 201/);
  toggle(false);
  assert.equal(calls[3].signal.aborted, true);
  delayed.resolve([{ id: 'u101', low: low(4) }]);
  await tick();
  assert.equal(run('lows[101]'), undefined);
  assert.equal(calls.length, 4);
  assert.match(n.count.textContent, /Mostrando 201 de 201/);
  assert.match(n.historyStatus.textContent, /esta página/);
});

test('respuesta HTTP no válida y formato inesperado no acreditan mínimos ni se registran como cobertura', async () => {
  const { ctx, n, api, toggle, ids } = await page([game(1)], { itad: 'simulada' });
  const original = ctx.fetch;
  ctx.fetch = async () => ({ ok: false, json: () => ({ 'app/1': 'u1' }) });
  toggle(true);
  await tick();
  assert.equal(n.retryHistory.hidden, false);
  assert.deepEqual(ids(), []);
  ctx.fetch = original;
  api.history = () => ({ error: 'indisponible' });
  n.retryHistory.onclick();
  await tick();
  assert.equal(n.retryHistory.hidden, false);
  assert.deepEqual(ids(), []);
  api.history = () => [];
  n.retryHistory.onclick();
  await tick();
  assert.equal(n.retryHistory.hidden, true);
  assert.deepEqual(ids(), []);
  assert.match(n.historyStatus.textContent, /0 de 1/);
});

test('cambiar o retirar la clave invalida el lote y la comparación anterior sin enviar cada pulsación', async () => {
  const { ctx, n, api, calls, run } = await page([game(1)], { itad: 'primera' });
  const delayed = Promise.withResolvers();
  api.lookup = () => delayed.promise;
  ctx.view();
  n.itad.value = 'segunda';
  n.itad.oninput();
  assert.equal(calls[0].signal.aborted, true);
  delayed.resolve({ 'app/1': 'anterior' });
  await tick();
  assert.equal(calls.length, 1);
  api.lookup = () => ({ 'app/1': 'nuevo' });
  n.itad.onchange();
  await tick();
  assert.equal(calls[2].searchParams.get('key'), 'segunda');
  assert.deepEqual(calls[2].body, ['nuevo']);
  assert.match(n.list.innerHTML, /Iguala el mínimo/);
  n.itad.value = '';
  n.itad.oninput();
  n.itad.onchange();
  assert.equal(run('lows[1]'), undefined);
  assert.equal(calls.length, 3);
  assert.doesNotMatch(n.list.innerHTML, /Iguala el mínimo/);
  assert.match(n.list.innerHTML, /solo descuento/);
});

test('una respuesta de otra búsqueda no se aplica al volver al mismo país, juego y clave', async () => {
  const { ctx, run, api, calls, n } = await page([game(1)], { itad: 'simulada' });
  const delayed = Promise.withResolvers();
  api.history = () => delayed.promise;
  ctx.view();
  await tick();
  assert.equal(calls.length, 2);
  ctx.startSearch('manual');
  assert.equal(calls[1].signal.aborted, true);
  api.history = () => [{ id: 'u1', low: low(1) }];
  ctx.cancelSearch();
  await tick();
  assert.equal(run('lows[1].amountCents'), 100);
  delayed.resolve([{ id: 'u1', low: low(4) }]);
  await tick();
  assert.equal(run('lows[1].amountCents'), 100);
  assert.doesNotMatch(n.list.innerHTML, /Iguala el mínimo/);
});

test('la búsqueda guardada recupera el filtro, la lupa puede usarse sin él y cancelar restaura la lista', async () => {
  const rows = [game(1), game(2)];
  const { ctx, toggle, ids, api, n, state, calls } = await page(rows, { itad: 'simulada' });
  ctx.buildContext = async () => ({
    p: { RPG: 1 }, lib: [], topTags: ['RPG'], ownedIds: new Set(), wishIds: new Set(), famMsg: ''
  });
  ctx.bulkTags = async () => ({ 1: ['RPG'], 2: ['RPG'] });
  ctx.loadDeals = async () => structuredClone(rows);
  ctx.searchStore = async query => query.includes('category1=998') ? structuredClone(rows) : [];
  api.history = () => [{ id: 'u2', low: low(5) }];
  toggle(true);
  await tick();
  await n.ssave.onclick();
  assert.equal(state.saved[0].onlyLows, true);
  assert.equal(state.saved[0].itad, undefined);
  assert.throws(() => ctx.readBackup({ saved: [{ name: 'Inválida', onlyLows: 'true' }] }), /no válida/);
  assert.equal(ctx.readBackup({ saved: [{ name: 'Anterior' }] }).saved.length, 1);
  toggle(false);
  n.saved.value = '0';
  await n.saved.onchange();
  await tick();
  assert.match(n.status.textContent, /^Listo/);
  assert.equal(n.onlyLows.checked, true);
  assert.deepEqual(ids(), ['2']);
  const count = calls.length;
  ctx.startSearch('manual');
  ctx.cancelSearch();
  assert.equal(n.onlyLows.checked, true);
  assert.deepEqual(ids(), ['2']);
  assert.equal(calls.length, count);
  n.s.value = 'Juego';
  await ctx.manual();
  await tick();
  assert.match(n.status.textContent, /2 resultados para/);
  assert.equal(n.onlyLows.checked, false);
  assert.deepEqual(ids(), ['1', '2']);
  toggle(true);
  assert.deepEqual(ids(), ['2']);
});
