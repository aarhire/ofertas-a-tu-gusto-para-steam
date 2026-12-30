const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');

function app() {
  const state = {};
  const local = {
    get(key, cb) { cb(structuredClone(state)); },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const ctx = vm.createContext({
    TextEncoder, Ofertas: require('../ofertas.js'), chrome: { storage: { local } },
    window: { fetch() {}, addEventListener() {} },
    document: { addEventListener() {}, getElementById() { return { style: {} }; } }
  });
  // Ejecutar las funciones de producción sin iniciar la interfaz.
  vm.runInContext(read('app.js').split('\n(async () => {')[0], ctx);
  vm.runInContext('paced = fn => fn(); parseRows = rows => ({ items: rows, count: rows.length });', ctx);
  return { ctx, state };
}

test('inicio de la interfaz y migración de avisos de 6.8', async () => {
  const { ctx, state } = app();
  state.cc = 'GB';
  state.wish = [{ id: '32', name: 'Juego', target: 7 }];
  const nodes = new Map(Array.from(read('app.html').matchAll(/\bid="([^"]+)"/g), m =>
    [m[1], { value: '', style: {}, classList: { toggle() {} }, addEventListener() {} }]));
  ctx.document.getElementById = id => nodes.get(id);
  ctx.chrome.runtime = {
    getManifest: () => JSON.parse(read('manifest.json')),
    sendMessage: async () => ({})
  };
  await vm.runInContext(read('app.js').slice(read('app.js').indexOf('\n(async () => {')), ctx);
  assert.equal(state.wish[0].cc, 'GB');
  assert.match(nodes.get('wish').innerHTML, /GBP/);
  assert.equal(nodes.get('ver').textContent, '8.0.1');
});

test('presupuestos decimales, reutilización, región y packs', async () => {
  const { ctx } = app();
  let calls = 0;
  ctx.fetchSearch = async () => {
    calls++;
    return { html: [{ id: '1', currency: 'EUR', price: 9.5 }], total: 1 };
  };
  const search = async max => (await ctx.loadDeals(Math.ceil(max), false)).filter(c => c.price <= max);
  assert.equal((await search(9.1)).length, 0);
  assert.equal((await search(9.9)).length, 1);
  assert.equal((await search(8)).length, 0);
  assert.equal(calls, 1);
  await ctx.loadDeals(10, true);
  assert.equal(calls, 2);
  vm.runInContext("cc = 'US'", ctx);
  await search(10);
  vm.runInContext("cc = 'ES'", ctx);
  await search(10);
  assert.equal(calls, 3);
});

test('una página fallida se vuelve a descargar y los packs completos se conservan', async () => {
  const { ctx, state } = app();
  let packs = 0;
  ctx.fetchSearch = async url => {
    if (url.includes('996')) { packs++; return { html: [], total: 0 }; }
    if (url.includes('start=1')) throw Error('error simulado');
    return { html: [{ id: '1', currency: 'EUR', price: 1 }], total: 2 };
  };
  await ctx.loadDeals(10, true);
  assert.equal(state.dc.length, 1);
  assert.equal(state.dc[0].packs, true);
  ctx.fetchSearch = async () => ({ html: [], total: 0 });
  await ctx.loadDeals(10, true);
  assert.equal(packs, 1);
  assert.equal(state.dc.length, 2);
});

test('caducidad a las tres horas, tamaño y formato antiguo', () => {
  const { ctx } = app();
  const e = { t: 1, ceiling: 25, region: 'ES', packs: false, items: [] };
  const entries = ctx.updateCache({ viejo: true }, e);
  assert.ok(ctx.cachedOffers(entries, 'ES', 20, false, 2));
  assert.ok(!ctx.cachedOffers(entries, 'ES', 20, false, 10800001));
  assert.equal(ctx.updateCache([], { ...e, items: ['x'.repeat(4194304)] }).length, 0);
});

test('las claves se excluyen al exportar e importar, y se ocultan en errores', () => {
  const { ctx } = app();
  const keys = vm.runInContext('BACKUP', ctx);
  assert.ok(!keys.includes('itad') && !keys.includes('key'));
  const d = ctx.readBackup({ key: 'a', itad: 'b', cc: 'ES', wish: [{ name: 'Juego', id: '12', target: 3 }] });
  assert.equal(d.key, undefined);
  assert.equal(d.itad, undefined);
  assert.equal(d.wish.length, 1);
  assert.throws(() => ctx.readBackup({ wish: [{}] }));
  assert.throws(() => ctx.readBackup({ cc: 'constructor' }));
  assert.doesNotMatch(ctx.redact('?access_token=privado&key=privado'), /privado/);
  const account = '1'.repeat(17);
  const report = ctx.redact(['Cookie: sessionid=privado; otro=privado', 'Authorization: Bearer privado',
    '{"webapi_token":"privado con espacios","itad":"privado"}', 'Steam ' + account].join('\n'));
  assert.doesNotMatch(report, /privado|\d{17}/);
});

test('vigilancia por país, moneda incorrecta, rebajas y repetición', async () => {
  const event = { addListener() {} };
  const st = { cc: 'US', wish: [{ cc: 'ES', id: '1', name: 'Juego', target: 10 }] };
  const notices = [];
  const chrome = {
    action: { onClicked: event }, alarms: { onAlarm: event },
    runtime: { onStartup: event, onInstalled: event, onMessage: event },
    notifications: { onClicked: event, create(id, msg) { notices.push(msg); } },
    storage: { local: { get: () => st, set: v => Object.assign(st, v) } }
  };
  const price = { currency: 'USD', final: 900 };
  let url;
  const ctx = vm.createContext({ chrome, fetch: async u => {
    url = u;
    return { json: async () => ({ 1: { success: true, data: { price_overview: price } } }) };
  } });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  vm.runInContext(read('background.js'), ctx);
  await ctx.checkWish();
  assert.match(url, /cc=es/);
  assert.equal(notices.length, 0);
  price.currency = 'EUR';
  for (const n of [900, 900, 950, 800, 1100, 900]) {
    price.final = n;
    await ctx.checkWish();
  }
  assert.equal(notices.length, 3);
});

test('el aviso diario aplica los votos antes del umbral', async () => {
  const event = { addListener() {} };
  const st = { lastMax: 10, profP: { RPG: 1 }, tagids2: { rpg: { id: 2 } },
    alert: { aff: 90 }, votes: { 1: { sign: -1, tags: ['RPG'] } } };
  const chrome = {
    action: { onClicked: event }, alarms: { onAlarm: event },
    runtime: { onStartup: event, onInstalled: event, onMessage: event },
    notifications: { onClicked: event, create() {} },
    storage: { local: { get: () => st, set: v => Object.assign(st, v) } }
  };
  const ctx = vm.createContext({ chrome, setInterval, clearInterval, setTimeout: fn => fn() });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  vm.runInContext(read('background.js'), ctx);
  ctx.pages = async () => new Map([['1', { id: '1', name: 'Juego', price: 4, pct: 100 }]]);
  assert.equal((await ctx.checkAlerts(true)).count, 0);
  st.votes = {};
  assert.equal((await ctx.checkAlerts(true)).count, 1);
});
