'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Filtros = require('../filtros.js');
const Ofertas = require('../ofertas.js');
const { optimizarPresupuesto, mejorOpcionIndividual } = require('../optimizador.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const appCode = read('app.js'), backgroundCode = read('background.js'), html = read('app.html');

const me = '10000000000000001', a = '10000000000000002', b = '10000000000000003', c = '10000000000000004';
const library = (...ids) => ids.map(appid => ({ appid, name: 'Propio ' + appid, playtime_forever: 0 }));
const row = id => ({ id: String(id), name: 'Juego ' + id, price: 4, off: '-50%', currency: 'EUR',
  url: 'https://store.steampowered.com/app/' + id, img: '', orig: 8 });

const bgParseRows = vm.runInNewContext(backgroundCode.slice(backgroundCode.indexOf('const decode ='),
  backgroundCode.indexOf('async function fetchRows')) + '\nparseRows', { Ofertas, Filtros });

function appParseRows(cc, rows) {
  class DOMParser { parseFromString() { return { querySelectorAll: () => rows }; } }
  return vm.runInNewContext(appCode.slice(appCode.indexOf('function parseRows('), appCode.indexOf('let partialSearch')) +
    '\nparseRows("")', { cc, DOMParser, clean: s => s, Ofertas, Filtros });
}

function appRow(id, { durationMinutes, priceFinal = '699', label = '6,99€', currency = 'EUR', bundle = false } = {}) {
  return {
    dataset: { ...(bundle ? { dsBundleid: id } : { dsAppid: id }), ...(durationMinutes !== undefined ? { durationMinutes } : {}) },
    querySelector(selector) {
      if (selector === '[data-price-final]') return { dataset: { priceFinal, ...(currency ? { currency } : {}) } };
      if (selector === '.discount_final_price') return { textContent: label };
      if (selector === '.title') return { textContent: 'Juego ' + id };
      return null;
    }
  };
}

// Página real con DOM mínimo y transportes locales; cualquier ruta imprevista falla.
async function page(initial = {}) {
  const n = {}, requested = [];
  const document = { getElementById: id => n[id], addEventListener() {} };
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    n[id] = { value: '', style: {}, checked: false, classList: { toggle() {} }, addEventListener() {},
      setAttribute() {}, removeAttribute() {}, focus() { document.activeElement = this; }, scrollIntoView() {},
      contains() { return false; } };
  }
  const state = structuredClone({ max: '10', packs: false,
    tagids2: { puzzle: { id: 2, name: 'Puzzle' }, 'online co-op': { id: 3, name: 'Online Co-Op' } }, ...initial });
  const local = {
    get(keys, cb) { cb(structuredClone(Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]])))); },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const fetch = url => { throw Error('Transporte sin simular: ' + new URL(url).pathname); };
  const ctx = vm.createContext({ document, AbortController, URL, URLSearchParams, TextEncoder, fetch,
    setTimeout: fn => setImmediate(fn), clearTimeout: clearImmediate, prompt: () => 'En equipo',
    window: { fetch, addEventListener() {} }, navigator: { clipboard: { writeText: async () => {} } },
    chrome: { storage: { local }, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } } });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  const libraries = new Map([[me, []]]);
  const data = {
    rows: [1, 2, 3].map(row), shared: [], session: [],
    items: { 1: { tagids: [3] }, 2: { tagids: [3] }, 3: {} }
  };
  ctx.authInfo = async () => ({ steamid: me, token: 'simulado' });
  ctx.userdata = async () => ({ owned: data.session, wish: [] });
  ctx.owned = async id => {
    requested.push(id);
    if (!libraries.has(id)) throw Error('privada');
    return structuredClone(libraries.get(id));
  };
  ctx.getJson = async url => {
    if (url.includes('/GetFamilyGroupForUser/')) return { response: { family_groupid: '7' } };
    if (url.includes('/GetSharedLibraryApps/')) return { response: { apps: data.shared } };
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: [2], ...data.items[appid] })) } };
  };
  ctx.searchStore = async query => query.includes('category1=998') ? structuredClone(data.rows) : [];
  const ids = () => Array.from(run('filtered()'), g => g.id);
  return { ctx, n, data, run, state, libraries, requested, ids };
}

/* ---------- 1) Cobertura de etiquetas y packs ---------- */

test('7.7 · ensureTag consulta searchStore aunque fullTags esté activo si la etiqueta no se ha cruzado', async () => {
  const { ctx, run } = await page();
  run(`done = [{ id: '1', name: 'Juego 1', price: 4, currency: 'EUR', tagList: [] }];
    fullTags = true; mode = 'deals'; runM = 10; queriedTags = new Set(); sel = []; excl = [];`);
  const queries = [];
  ctx.searchStore = async (query, limit, opts) => { queries.push(query); return [{ id: '1' }]; };
  await ctx.ensureTag('Puzzle');
  assert.equal(queries.length, 1);
  assert.match(queries[0], /&tags=2(?:&|$)/);
  const done = structuredClone(run('done'));
  assert.deepEqual(done[0].tagList, ['Puzzle']);
  assert.ok(run("queriedTags.has('Puzzle')"));
});

test('7.7 · run cruza las etiquetas excluidas aunque fullTags sea true y excluye el juego afectado', async () => {
  const { ctx, n, data, ids } = await page({ excl: ['Puzzle'] });
  data.rows = [row(1), row(2)];
  data.items[1] = { tagids: [3] };
  data.items[2] = { tagids: [3] };
  const queries = [];
  ctx.searchStore = async query => {
    queries.push(query);
    if (query.includes('category1=998') && query.includes('&tags=')) return [{ ...row(2) }];
    if (query.includes('category1=998')) return structuredClone(data.rows);
    return [];
  };
  await n.go.onclick();
  assert.ok(queries.some(query => /&tags=2(?:&|$)/.test(query)), 'debe consultar la etiqueta excluida');
  assert.deepEqual(ids(), ['1']);
  assert.ok(data.rows.length === 2);
});

test('7.7 · ensureTag en packs solo añade etiquetas a las partes analizadas, nunca por c.apps fuera del límite', async () => {
  async function bundleWith(returnedId) {
    const { ctx, run } = await page();
    run(`done = [{ id: 'b1', bundle: true, apps: ['1', '2', '3', '4', '5', '6'],
      parts: [[], [], [], [], []], tagList: [], price: 4, currency: 'EUR' }];
      fullTags = false; mode = 'deals'; runM = 10; queriedTags = new Set(); sel = []; excl = [];`);
    ctx.searchStore = async () => [{ id: returnedId }];
    await ctx.ensureTag('Puzzle');
    return structuredClone(run('done[0]'));
  }
  const inRange = await bundleWith('2');
  assert.ok(inRange.parts[1].includes('Puzzle'));
  assert.ok(inRange.tagList.includes('Puzzle'));
  const outOfRange = await bundleWith('6');
  assert.ok(outOfRange.parts.every(part => !part.includes('Puzzle')));
  assert.ok(!outOfRange.tagList.includes('Puzzle'));
});

test('7.7 · el badge de un pack de seis apps indica que se analizan cinco', () => {
  const pack = appRow('9', { bundle: true });
  pack.dataset.dsAppid = '1,2,3,4,5,6';
  const { items } = appParseRows('ES', [pack]);
  assert.equal(items.length, 1);
  assert.match(items[0].badge, /Pack de 6 juegos.*se analizan 5/);
});

/* ---------- 2) Bibliotecas parciales ---------- */

test('7.7 · familyOwned distingue bibliotecas vacías de fallos de lectura', async () => {
  const { ctx } = await page();
  ctx.owned = async id => {
    if (id === a) return [{ appid: 1 }];
    if (id === b) return [];
    throw Error('privada');
  };
  const result = await ctx.familyOwned([a, b, c], { key: 'x' }, null);
  assert.ok(result.libraries.some(set => set.has('1')));
  assert.deepEqual([...result.fails], [c]);
  const emptyCount = Array.isArray(result.empty) ? result.empty.length : result.empty;
  assert.equal(emptyCount, 1);
});

test('7.7 · buildContext avisa de bibliotecas familiares vacías y marca la comparación parcial', async () => {
  const { ctx, run, libraries, data } = await page({ fam: a + ', ' + b });
  libraries.set(me, library(9));
  libraries.set(a, []);
  libraries.set(b, library(2));
  data.shared = [];
  const job = { type: 'common' };
  ctx.__job = job; run('searchJob = __job');
  const context = await ctx.buildContext(job);
  assert.match(context.famMsg, / 1 de 2 bibliotecas familiares están vacías\./);
  assert.match(job.comparison, /Bibliotecas accesibles · \d de 2 solicitadas\./);
  assert.match(job.comparison, / Comparación parcial: hay bibliotecas familiares no disponibles o vacías\.$/);
});

test('7.7 · en común, una biblioteca propia legible pero vacía se indica en job.comparison', async () => {
  const { ctx, run, libraries, data } = await page({ fam: a });
  libraries.set(me, []);
  libraries.set(a, library(2));
  data.session = [];
  const job = { type: 'common' };
  ctx.__job = job; run('searchJob = __job');
  await ctx.buildContext(job);
  assert.match(job.comparison, /Tu biblioteca está vacía/);
});

test('7.7 · familyShared marca failed al fallar y buildContext lo explica sin anunciar detección', async () => {
  const direct = await page();
  direct.ctx.getJson = async () => { throw Error('familia caída'); };
  const failed = await direct.ctx.familyShared(me, { token: 'x' }, null, null);
  assert.equal(failed.failed, true);
  assert.equal(failed.length, 0);

  const { ctx, run, libraries, data } = await page();
  libraries.set(me, library(1));
  data.shared = [];
  ctx.getJson = async url => {
    if (url.includes('/GetFamilyGroupForUser/')) throw Error('familia caída');
    return { response: { apps: [] } };
  };
  const job = { type: 'deals' };
  ctx.__job = job; run('searchJob = __job');
  const context = await ctx.buildContext(job);
  assert.match(context.famMsg, / No se pudo consultar la biblioteca familiar automática\./);
  assert.doesNotMatch(context.famMsg, /Biblioteca familiar detectada/);
});

test('7.7 · la biblioteca familiar automática cuenta aplicaciones únicas en el mensaje', async () => {
  const { ctx, run, libraries, data } = await page();
  libraries.set(me, library(1));
  data.shared = [
    { appid: 8, owner_steamids: [a] },
    { appid: 8, owner_steamids: [a] },
    { appid: 9, owner_steamids: [b] }
  ];
  const job = { type: 'deals' };
  ctx.__job = job; run('searchJob = __job');
  const context = await ctx.buildContext(job);
  assert.match(context.famMsg, / Biblioteca familiar detectada \(2 juegos\)\./);
});

test('7.7 · la comparación común manual mantiene los textos existentes y añade el aviso parcial', async () => {
  const { ctx, run, libraries, data } = await page({ fam: [a, b, c].join(', ') });
  libraries.set(me, library(9));
  libraries.set(b, library(2));
  libraries.set(c, library(3));
  data.shared = [];
  const job = { type: 'common' };
  ctx.__job = job; run('searchJob = __job');
  const context = await ctx.buildContext(job);
  assert.match(context.famMsg, /No se pudo leer 1 de 3 perfiles familiares/);
  assert.match(job.comparison, /Bibliotecas accesibles · 2 de 3 solicitadas\./);
  assert.match(job.comparison, / Comparación parcial: hay bibliotecas familiares no disponibles o vacías\.$/);

  libraries.set(a, library(1));
  const complete = { type: 'common' };
  ctx.__job = complete; run('searchJob = __job');
  const completeContext = await ctx.buildContext(complete);
  assert.doesNotMatch(completeContext.famMsg, /No se pudo leer/);
  assert.match(complete.comparison, /Bibliotecas accesibles · 3 de 3 solicitadas\./);
  assert.doesNotMatch(complete.comparison, /Comparación parcial/);
});

/* ---------- 3) Duración ---------- */

test('7.7 · Filtros.duration acepta enteros seguros positivos hasta 1e11 y rechaza el resto', () => {
  assert.equal(typeof Filtros.duration, 'function');
  for (const value of [1, 60, '60', 1e11, String(1e11)])
    assert.equal(Filtros.duration(value), Number(value), String(value));
  for (const value of [0, '0', -1, '-1', 1.5, '1.5', '12a', '', ' 12', '12 ', '1e3', '0x10',
    NaN, Infinity, -Infinity, null, undefined, true, false, [], [1], {}, 100000000001, '100000000001'])
    assert.equal(Filtros.duration(value), null, String(value));
});

test('7.7 · Filtros.details y parseRows de la página usan Filtros.duration', () => {
  assert.equal(Filtros.details({ duration_minutes: 100000000001 }).durationMinutes, null);
  assert.equal(Filtros.details({ duration_minutes: 120 }).durationMinutes, 120);
  assert.equal(Filtros.details({ duration_minutes: '600' }).durationMinutes, null);
  assert.equal(Filtros.details({ duration_minutes: 0 }).durationMinutes, null);
  assert.equal(Filtros.details({ duration_minutes: 1.5 }).durationMinutes, null);

  const rows = ['600', '100000000001', '0', '2.5', undefined].map((minutes, i) =>
    appRow(String(i + 1), { durationMinutes: minutes }));
  const { items } = appParseRows('ES', rows);
  assert.deepEqual(Array.from(items, game => game.durationMinutes), [600, null, null, null, null]);
});

test('7.7 · parseRows del servicio lee data-duration-minutes sin alterar idsOnly, rawCount ni rejected', () => {
  const markup = (id, attrs = '', priceFinal = '699') =>
    `<a class="search_result_row" data-ds-appid="${id}" ${attrs}><span class="title">Juego ${id}</span>` +
    `<div data-price-final="${priceFinal}" data-currency="EUR"><div class="discount_final_price">6,99€</div></div></a>`;
  const rows = bgParseRows(
    markup('8', 'data-duration-minutes="600"') +
    markup('9', 'data-duration-minutes="0"') +
    markup('10', 'data-duration-minutes="100000000001"') +
    markup('11', 'data-duration-minutes="2.5"') +
    markup('12', 'data-duration-minutes="abc"') +
    markup('13', 'data-duration-minutes="100000000000"') +
    markup('14'), 'ES');
  assert.equal(rows.rawCount, 7);
  assert.equal(rows.rejected, 0);
  assert.deepEqual([...rows].map(game => game.id), ['8', '9', '10', '11', '12', '13', '14']);
  assert.equal(rows[0].durationMinutes, 600);
  for (const game of [...rows].slice(1, 5)) assert.equal(game.durationMinutes ?? null, null);
  assert.equal(rows[5].durationMinutes, 100000000000);
  assert.equal(rows[6].durationMinutes ?? null, null);

  const withBad = bgParseRows(
    markup('8', 'data-duration-minutes="600"') +
    '<a class="search_result_row" data-ds-bundleid="4" data-ds-appid="77"></a>' +
    markup('9', 'data-duration-minutes="60"', 'x'), 'ES');
  assert.equal(withBad.rawCount, 3);
  assert.equal(withBad.rejected, 1);
  assert.equal(withBad.length, 1);
  assert.equal(withBad[0].durationMinutes, 600);

  const onlyIds = bgParseRows(
    markup('8', 'data-duration-minutes="600"') + markup('9', 'data-duration-minutes="0"'), 'ES', true);
  assert.equal(onlyIds.rawCount, 2);
  assert.equal(onlyIds.rejected, 0);
  assert.deepEqual([...onlyIds].map(game => ({ ...game })), [{ id: '8' }, { id: '9' }]);
});

/* ---------- 4) Mejor opción individual (unidad) ---------- */

const game = (id, price, extra = {}) => ({ id: String(id), name: 'Juego ' + id, price, currency: 'EUR',
  tagList: ['RPG'], s: 0.5, originalCents: 1500, quality: 40, durationMinutes: 45, ...extra });

test('7.7 · mejorOpcionIndividual cubre los seis objetivos con su valor y su saldo', () => {
  const cases = {
    afinidad: { rows: [game(1, 2, { s: 0.6 }), game(2, 3, { s: 0.9 }), game(3, 1, { s: 0.4 })],
      id: '2', cost: 300, value: 0.9 },
    ahorro: { rows: [game(1, 2, { originalCents: 1000 }), game(2, 3, { originalCents: 2000 })],
      id: '2', cost: 300, value: 1700 },
    cantidad: { rows: [game(1, 2), game(2, 1), game(3, 3)], id: '2', cost: 100, value: 1 },
    variedad: { rows: [game(1, 2, { tagList: ['  RPG  '] }), game(2, 1, { tagList: ['Puzzle'] }),
      game(3, 0.5, { tagList: ['   '] })], id: '2', cost: 100, value: 1 },
    calidad: { rows: [game(1, 1, { quality: 80 }), game(2, 2, { quality: 90 }),
      game(3, 1, { quality: 90 }), game(4, 1, { quality: 101 })], id: '3', cost: 100, value: 90 },
    duracion: { rows: [game(1, 1, { durationMinutes: 45 }), game(2, 2, { durationMinutes: 120 }),
      game(3, 1, { durationMinutes: 120 })], id: '3', cost: 100, value: 120 }
  };
  for (const [objetivo, expected] of Object.entries(cases)) {
    const rows = Object.freeze(expected.rows.map(row => Object.freeze(row)));
    const result = mejorOpcionIndividual(rows, 5, { objetivo, moneda: 'EUR' });
    assert.equal(result.juego.id, expected.id, objetivo);
    assert.equal(result.juego, rows.find(row => row.id === expected.id), objetivo);
    assert.equal(result.totalCentimos, expected.cost, objetivo);
    assert.equal(result.saldoCentimos, 500 - expected.cost, objetivo);
    assert.equal(result.valorTotal, expected.value, objetivo);
  }
});

test('7.7 · mejorOpcionIndividual aplica las mismas exclusiones que la combinación', () => {
  const rows = [
    game(1, 1), game(1, 0.89),
    game(2, 0.1), game(2, 0.01, { owned: true }),
    game(3, 0.3, { badge: 'En tu biblioteca' }), game(3, 0.2),
    game(4, 0.1, { bundle: true }),
    game(5, 0.1, { currency: 'USD' }),
    game(6, 0.1, { available: false }),
    game(7, 0.1, { pending: true }),
    game(8, 0), game(9, null), game(10, -1), game(11, 0.123),
    game('b12', 1), game('42"><', 1), null
  ];
  const expected = { afinidad: 0.5, ahorro: 1411, cantidad: 1, variedad: 1, calidad: 40, duracion: 45 };
  for (const [objetivo, valor] of Object.entries(expected)) {
    const result = mejorOpcionIndividual(rows, 10, { objetivo, moneda: 'EUR' });
    assert.equal(result.juego, rows[1], objetivo);
    assert.equal(result.totalCentimos, 89, objetivo);
    assert.equal(result.saldoCentimos, 911, objetivo);
    assert.equal(result.valorTotal, valor, objetivo);
  }
  assert.throws(() => mejorOpcionIndividual([rows[0], rows[7]], 5), /moneda/);
});

test('7.7 · mejorOpcionIndividual desempata por valor, menor gasto e identificador y devuelve null sin filas válidas', () => {
  const same = [game(3, 1, { s: 0.8 }), game(2, 1, { s: 0.8 }), game(1, 1, { s: 0.8 })];
  for (const rows of [same, same.slice().reverse()]) {
    const result = mejorOpcionIndividual(rows, 5, { objetivo: 'afinidad', moneda: 'EUR' });
    assert.equal(result.juego.id, '1');
  }
  const value = [game(1, 1, { s: 0.5 }), game(2, 5, { s: 0.9 })];
  assert.equal(mejorOpcionIndividual(value, 10, { objetivo: 'afinidad', moneda: 'EUR' }).juego.id, '2');
  for (const objetivo of ['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion'])
    assert.equal(mejorOpcionIndividual([], 5, { objetivo, moneda: 'EUR' }), null, objetivo);
  for (const [objetivo, row] of Object.entries({
    afinidad: game(1, 1, { s: -1 }),
    ahorro: game(1, 1, { originalCents: 100 }),
    variedad: game(1, 1, { tagList: [] }),
    calidad: game(1, 1, { quality: null }),
    duracion: game(1, 1, { durationMinutes: null })
  })) assert.equal(mejorOpcionIndividual([row], 5, { objetivo, moneda: 'EUR' }), null, objetivo);
  assert.equal(mejorOpcionIndividual([game(1, 1, { available: false })], 5,
    { objetivo: 'cantidad', moneda: 'EUR' }), null);
  assert.equal(mejorOpcionIndividual([game(1, 1)], 0, { objetivo: 'cantidad', moneda: 'EUR' }), null);
  assert.equal(mejorOpcionIndividual([game(1, 5)], 1, { objetivo: 'cantidad', moneda: 'EUR' }), null);
  assert.throws(() => mejorOpcionIndividual([], 5, { objetivo: 'otro' }), RangeError);
  assert.throws(() => mejorOpcionIndividual(null, 5, { objetivo: 'cantidad' }), TypeError);
  for (const value of [-1, '1.23', 1.234, NaN, Infinity, 1e9 + 1])
    assert.throws(() => mejorOpcionIndividual([], value, { objetivo: 'cantidad' }), RangeError);
  assert.ok(optimizarPresupuesto([game(1, 1)], 5, { objetivo: 'cantidad', moneda: 'EUR' }).juegos.length === 1);
});
