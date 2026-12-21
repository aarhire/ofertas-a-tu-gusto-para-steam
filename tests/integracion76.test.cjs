'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { optimizarPresupuesto } = require('../optimizador.js');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');

function worker(fetch, state = {}) {
  const notices = [];
  const event = { addListener() {} };
  const chrome = {
    action: { onClicked: event }, alarms: { onAlarm: event },
    runtime: { onStartup: event, onInstalled: event, onMessage: event, getURL: path => path },
    storage: { local: { get: async () => structuredClone(state),
      set: async patch => Object.assign(state, structuredClone(patch)) } },
    notifications: { onClicked: event, create: async (id, opts) => notices.push({ id, opts }) }
  };
  const ctx = vm.createContext({ chrome, fetch, setInterval, clearInterval, setTimeout, clearTimeout, AbortController });
  ctx.importScripts = path => vm.runInContext(read(path), ctx);
  vm.runInContext(read('background.js'), ctx);
  return { ctx, notices, lote: vm.runInContext('ConfirmarPrecios.lote', ctx) };
}
const detail = (currency, final, extra = {}) => ({ success: true, data: {
  price_overview: { currency, final, initial: final * 2, discount_percent: 50, ...extra }
} });
const pending = (id, cents = 975) => ({ id: String(id), price: null, currency: null, pendingCents: cents });

test('7.6 · el símbolo $ requiere confirmar cada aplicación, país, divisa e importe exacto', async () => {
  for (const [region, currency, other] of [['US', 'USD', 'MXN'], ['MX', 'MXN', 'USD']]) {
    const calls = [];
    const { lote } = worker(async (url, opts) => {
      calls.push([new URL(url).searchParams, opts.credentials]);
      return { ok: true, json: async () => ({
        1: detail(currency, 975), 2: detail(other, 975), 3: detail(currency, 976),
        4: detail(currency, 975, { country: 'GB' }), 5: detail(currency, '975'),
        6: { ...detail(currency, 975), success: false }
      }) };
    });
    const rows = Array.from({ length: 7 }, (_, i) => pending(i + 1));
    rows.push(pending(1, 980), { ...pending(8), bundle: true }, pending('a&cc=es'));
    const before = structuredClone(rows);
    // 8 pendientes confirmables (el pack y el id inválido no cuentan) y 1 confirmado.
    assert.equal(await lote(rows, region), 7);
    assert.equal(calls.length, 1);
    const [[params, credentials]] = calls;
    assert.equal(credentials, 'omit');
    assert.equal(params.get('appids'), '1,2,3,4,5,6,7');
    assert.equal(params.get('cc'), region.toLowerCase());
    assert.equal(params.get('filters'), 'price_overview');
    assert.equal(rows[0].currency, currency);
    assert.equal(rows[0].price, 9.75);
    assert.equal(rows[0].originalCents, 1950);
    assert.equal(rows[0].pendingCents, undefined);
    assert.deepEqual(rows.slice(1), before.slice(1));
  }
});

test('7.6 · un pack pendiente o un identificador inválido no son importes por confirmar', async () => {
  const calls = [];
  const { lote } = worker(async url => {
    calls.push(url);
    return { ok: true, json: async () => ({}) };
  });
  const rows = [{ id: 'b1', price: null, currency: null, pendingCents: 975, bundle: true },
    { id: 'a&cc=es', price: null, currency: null, pendingCents: 975 },
    { id: '2', price: null, currency: null, pendingCents: -1 }];
  const before = structuredClone(rows);
  assert.equal(await lote(rows, 'US'), 0);
  assert.equal(calls.length, 0);
  assert.deepEqual(rows, before);
});

test('7.6 · un 429 conserva el lote confirmado y detiene las siguientes peticiones', async () => {
  let calls = 0;
  const { lote } = worker(async url => {
    if (++calls > 1) return { ok: false, status: 429 };
    const ids = new URL(url).searchParams.get('appids').split(',');
    return { ok: true, json: async () => Object.fromEntries(ids.map(id => [id, detail('USD', 975)])) };
  });
  const rows = Array.from({ length: 201 }, (_, i) => pending(i + 1));
  assert.equal(await lote(rows, 'US'), 101);
  assert.equal(calls, 2);
  assert.ok(rows.slice(0, 100).every(row => row.price === 9.75 && row.currency === 'USD'));
  assert.ok(rows.slice(100).every(row => row.price === null && row.currency === null));
});

test('7.6 · cancelar la confirmación impide aplicar incluso una respuesta tardía correcta', async () => {
  const controller = new AbortController();
  const { lote } = worker(async () => ({ ok: true, json: async () => {
    controller.abort();
    return { 1: detail('USD', 975) };
  } }));
  const rows = [pending(1)];
  await assert.rejects(lote(rows, 'US', controller.signal), { name: 'AbortError' });
  assert.deepEqual(rows, [pending(1)]);
});

test('7.6 · aviso diario y vigilancia concurrentes descartan el mismo precio incompatible y recuperan solo el pendiente', async () => {
  const ids = ['1', '2'];
  const state = { lastCC: 'US', cc: 'ES', lastMax: 9.75, profP: {}, profWish: ids, alert: { aff: 1 },
    wish: ids.map(id => ({ id, cc: 'US', target: 9.75, name: 'Juego' + id })) };
  const results_html = ids.map(id => '<a class="search_result_row" data-ds-appid="' + id + '">' +
    '<span class="title">Juego' + id + '</span><div data-price-final="975">' +
    '<div class="discount_final_price">$9.75</div></div></a>').join('');
  const details = { 1: detail('USD', 975), 2: detail('MXN', 975) };
  const { ctx, notices } = worker(async url => url.includes('/search/results/')
    ? { ok: true, text: async () => JSON.stringify({ results_html, total_count: 2 }) }
    : { ok: true, json: async () => details }, state);
  const check = () => Promise.all([ctx.checkAlerts(true), ctx.checkWish()]);
  const [daily, wish] = await check();
  assert.equal(daily.count, 1);
  assert.equal(daily.partial, true);
  assert.equal(wish.partial, true);
  assert.deepEqual(state.alertSeen, ['1']);
  assert.deepEqual(Object.keys(state.notified), ['1']);
  assert.deepEqual(notices.map(n => n.id).sort(), ['alert', 'w1']);
  assert.ok(notices.every(n => !n.opts.message.includes('Juego2')));
  details[2] = detail('USD', 975);
  await check();
  await check();
  assert.deepEqual(notices.slice(2).map(n => n.id).sort(), ['alert', 'w2']);
  assert.ok(state.dailyCheckedAt && state.wishCheckedAt);
});

test('7.6 · los seis objetivos usan céntimos confirmados sin incluir importes desconocidos ni otra divisa', async () => {
  const rows = [pending(1, 10), pending(2, 20), pending(3, 1)];
  const { lote } = worker(async () => ({ ok: true, json: async () => ({
    1: detail('USD', 10), 2: detail('USD', 20), 3: detail('MXN', 1)
  }) }));
  assert.equal(await lote(rows, 'US'), 1);
  rows.push({ id: '4', price: 0.01, currency: 'MXN', originalCents: 500 });
  const games = rows.map(row => ({ ...row, s: 0.8, quality: 80, durationMinutes: 60, tagList: ['T' + row.id] }));
  for (const objetivo of ['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion']) {
    const result = optimizarPresupuesto(games, 0.30, { objetivo, moneda: 'USD' });
    assert.deepEqual(result.juegos.map(g => g.id).sort(), ['1', '2'], objetivo);
    assert.equal(result.totalCentimos, 30, objetivo);
    assert.equal(result.saldoCentimos, 0, objetivo);
  }
});
