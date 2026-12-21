'use strict';
// Regresiones de la revisión 7.6. Cada prueba fija el comportamiento corregido:
// falla mientras el defecto siga en producción y no depende de la red ni del reloj.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Ofertas = require('../ofertas.js');
const Filtros = require('../filtros.js');
const Gustos = require('../gustos.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const appCode = read('app.js'), backgroundCode = read('background.js');
const appBase = appCode.slice(0, appCode.indexOf('\n(async () => {'));
// El servicio de fondo no tiene DOMParser: sus filas se leen con expresiones regulares.
const backgroundParseRows = vm.runInNewContext(backgroundCode.slice(backgroundCode.indexOf('const decode ='),
  backgroundCode.indexOf('async function fetchRows')) + '\nparseRows', { Ofertas });

/* ---------- dobles de prueba ---------- */
function worker(state = {}, { fetchImpl, timers = 'rapidos' } = {}) {
  const notices = [], ops = [];
  const event = { addListener() {} };
  const chrome = {
    action: { onClicked: event }, alarms: { onAlarm: event },
    runtime: { onStartup: event, onInstalled: event, onMessage: event, getURL: file => file },
    notifications: { onClicked: event, async create(id, opts) {
      notices.push({ id, opts });
      ops.push({ type: 'aviso', id });
    } },
    storage: { local: {
      get: async keys => structuredClone(Object.fromEntries([keys].flat().map(k => [k, state[k]]))),
      set: async patch => {
        ops.push({ type: 'guardar', patch: structuredClone(patch) });
        Object.assign(state, structuredClone(patch));
      }
    } }
  };
  const ctx = vm.createContext({ chrome, AbortController, URL, console, setInterval, clearInterval, clearTimeout,
    setTimeout: timers === 'rapidos' ? (fn, ms) => setTimeout(fn, ms === 15000 ? 50 : 0) : setTimeout,
    fetch: fetchImpl || (async () => { throw Error('Petición inesperada'); }) });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  vm.runInContext(backgroundCode, ctx);
  return { ctx, state, notices, ops, lote: vm.runInContext('ConfirmarPrecios.lote', ctx) };
}

function appVm({ fetchImpl, sendMessage } = {}) {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {
      value: '', textContent: '', innerHTML: '', checked: false, hidden: false, disabled: false,
      style: {}, dataset: {}, classList: { toggle() {}, contains: () => false },
      addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {}, contains: () => false
    });
    return nodes.get(id);
  };
  const fetches = [];
  const fetchStub = async (url, opts) => {
    fetches.push({ url: String(url), opts: opts || {} });
    if (!fetchImpl) return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) };
    return fetchImpl(String(url), opts || {});
  };
  const ctx = vm.createContext({
    TextEncoder, URL, Ofertas, Filtros, Gustos, fetch: fetchStub,
    window: { fetch: fetchStub, addEventListener() {} },
    document: { activeElement: null, addEventListener() {}, getElementById: node },
    chrome: {
      storage: { onChanged: { addListener() {} },
        local: { get(keys, cb) { cb({}); }, set(data, cb) { cb?.(); } } },
      runtime: { getManifest: () => ({ version: '7.6' }), sendMessage: sendMessage || (async () => ({})) }
    },
    setTimeout: fn => { Promise.resolve().then(fn); return 0; }, clearTimeout() {},
    DOMParser: class { parseFromString() { return { querySelector: () => null, querySelectorAll: () => [] }; } }
  });
  // Solo las funciones: la interfaz se inicia en appPage.
  vm.runInContext(appBase, ctx);
  return { ctx, node, fetches, fetchStub, run: code => vm.runInContext(code, ctx) };
}

function appPage(state) {
  const listeners = [];
  const nodes = Object.fromEntries(Array.from(read('app.html').matchAll(/\bid="([^"]+)"/g), m => [m[1], {
    value: '', textContent: '', innerHTML: '', checked: false, hidden: false, style: {}, dataset: {},
    classList: { toggle() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {}, contains: () => false
  }]));
  const chrome = {
    storage: { onChanged: { addListener: fn => listeners.push(fn) },
      local: {
        get(keys, cb) {
          cb(structuredClone(Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]]))));
        },
        set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
      } },
    runtime: { getManifest: () => ({ version: '7.6' }), sendMessage: async () => ({}) }
  };
  const ctx = vm.createContext({ TextEncoder, URL, Ofertas, Filtros, Gustos, chrome,
    window: { fetch: async () => { throw Error('Sin red'); }, addEventListener() {} },
    document: { activeElement: null, addEventListener() {}, getElementById: id => nodes[id],
      createElement: () => ({ click() {} }) },
    setTimeout: () => 0, clearTimeout() {} });
  return { ctx, nodes, listeners, loaded: vm.runInContext(appCode, ctx) };
}

function appParseRows(cc, rows) {
  class DOMParser { parseFromString() { return { querySelectorAll: () => rows }; } }
  return vm.runInNewContext(appCode.slice(appCode.indexOf('function parseRows('), appCode.indexOf('let partialSearch')) +
    '\nparseRows("")', { cc, DOMParser, clean: s => s, Ofertas, Filtros });
}
function rowStub(appid, { priceFinal, label, currency, country, title = 'Juego' } = {}) {
  const price = priceFinal === undefined ? null : {
    dataset: { priceFinal, ...(currency ? { currency } : {}), ...(country ? { country } : {}) }
  };
  return {
    dataset: { dsAppid: appid },
    querySelector(selector) {
      if (selector === '[data-price-final]') return price;
      if (selector === '.discount_final_price') return label === undefined ? null : { textContent: label };
      if (selector === '.title') return { textContent: title };
      return null;
    }
  };
}
const queued = replies => async () => {
  const next = replies.shift();
  assert.ok(next, 'Petición inesperada');
  return next;
};
const catalog = (html, total) => ({ ok: true, status: 200,
  text: async () => JSON.stringify({ results_html: html, total_count: total, success: 1 }) });
const unavailable = () => ({ ok: false, status: 503, headers: { get: () => null } });
const priceReply = entries => ({ json: async () => Object.fromEntries(entries.map(([id, final]) => [id,
  { success: true, data: { price_overview: { currency: 'EUR', final, initial: final * 2, discount_percent: 0 } } }])) });

/* ---------- 1. credenciales en las lecturas ---------- */
test('7.6 · las lecturas públicas omiten credenciales y solo la sesión usa cookies', async () => {
  const fetchImpl = async url => {
    if (url.includes('pointssummary')) return { ok: true, status: 200, text: async () => '{}',
      json: async () => ({ data: { steamid: '76561190000000000', webapi_token: 'ficticio' } }) };
    if (url.includes('dynamicstore')) return { ok: true, status: 200, text: async () => '{}',
      json: async () => ({ rgOwnedApps: ['10'], rgWishlist: ['20'] }) };
    if (url.includes('appdetails')) return { ok: true, status: 200, text: async () => '{}',
      json: async () => ({ 1086940: { data: { metacritic: { score: 80 } } } }) };
    if (url.includes('apphoverpublic')) return { ok: true, status: 200,
      text: async () => '<div class="hover_title">Ficticio</div>', json: async () => ({}) };
    return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) };
  };
  const page = appVm({ fetchImpl });
  const record = async job => { page.fetches.length = 0; await job(); return [...page.fetches]; };
  assert.equal(page.ctx.window.fetch, page.fetchStub, 'no debe sobrescribirse window.fetch');
  const job = page.run('searchJob = {}');
  assert.equal(page.ctx.request(job).credentials, 'omit');
  const hover = await record(() => page.ctx.hoverInfo('1086940'));
  assert.equal(hover.length, 1);
  assert.equal(hover[0].opts.credentials, 'omit');
  const meta = await record(() => page.ctx.metaOf('1086940'));
  assert.equal(meta[0].opts.credentials, 'omit');
  assert.equal(page.run('meta[1086940]'), 80);
  const diag = await record(() => page.ctx.diag());
  assert.equal(diag.length, 6);
  assert.ok(diag.every(call => call.opts.credentials === 'omit'), 'el diagnóstico es público');
  const session = await record(() => page.ctx.authInfo());
  assert.equal(session[0].opts.credentials, 'include');
  const userdata = await record(() => page.ctx.userdata());
  assert.equal(userdata.length, 1);
  assert.equal(userdata[0].opts.credentials, 'include');
  assert.deepEqual([...(await page.ctx.userdata()).wish], ['20']);
});

/* ---------- 2. precios gratuitos y desconocidos ---------- */
test('7.6 · un precio cero es gratuito y no un dato desconocido', () => {
  assert.deepEqual({ ...Ofertas.steamPrice('ES', '0', 'Gratis', ['EUR'], []) }, { price: 0, currency: 'EUR' });
  assert.deepEqual({ ...Ofertas.steamPrice('US', '0', 'Free', [], []) }, { price: 0, currency: 'USD' });
  assert.deepEqual({ ...Ofertas.steamPrice('US', '0', '', [], []) }, { price: 0, currency: 'USD' });
  assert.deepEqual({ ...Ofertas.steamPrice('MX', '0', 'Gratis', ['MXN'], []) }, { price: 0, currency: 'MXN' });
  // Un importe contradictorio sigue invalidando la fila, aunque el precio sea cero.
  for (const label of ['$1.00', '1,00€', 'US$1.00'])
    assert.deepEqual({ ...Ofertas.steamPrice('US', '0', label, ['USD'], []) }, { price: null, currency: null }, label);
  assert.deepEqual({ ...Ofertas.steamPrice('XX', '0', 'Gratis', [], []) }, { price: null, currency: null });
  assert.equal(Ofertas.steamPrice('ES', '0', '0,00€').price, 0);
});

test('7.6 · la interfaz no cuenta filas gratuitas ni sin precio como rechazadas', () => {
  const es = appParseRows('ES', [
    rowStub('11', { priceFinal: '0', label: 'Gratis' }),
    rowStub('12', { label: '—' }),
    rowStub('13', { priceFinal: '', label: '—' }),
    rowStub('14', { priceFinal: '-1', label: '3,00€', currency: 'EUR' }),
    rowStub('15', { priceFinal: '300', label: 'US$3.00', currency: 'USD' })
  ]);
  assert.equal(es.count, 5);
  assert.equal(es.rejected, 2, 'solo son rechazadas las filas con precio reclamado contradictorio');
  const free = [...es.items].find(item => item.id === '11');
  assert.equal(free.price, 0);
  assert.equal(free.currency, 'EUR');
  // Un dato ausente nunca se convierte en cero.
  assert.deepEqual([...es.items].filter(item => item.price === 0).map(item => item.id), ['11']);
  const us = appParseRows('US', [
    rowStub('21', { priceFinal: '0', label: 'Free' }),
    rowStub('22', { priceFinal: '300', label: '$3.00' })
  ]);
  assert.equal(us.rejected, 0);
  assert.equal([...us.items].find(item => item.id === '21').price, 0);
  assert.equal([...us.items].find(item => item.id === '21').currency, 'USD');
  assert.equal([...us.items].find(item => item.id === '22').pendingCents, 300);
});

test('7.6 · el servicio de fondo no cuenta filas gratuitas ni sin precio como rechazadas', () => {
  const html = [
    '<a class="search_result_row" data-ds-appid="11"><div data-price-final="0" data-currency="EUR">' +
      '<div class="discount_final_price">Gratis</div></div></a>',
    '<a class="search_result_row" data-ds-appid="12"><div class="discount_final_price">—</div></a>',
    '<a class="search_result_row" data-ds-appid="13"><div data-price-final="300" data-currency="USD">' +
      '<div class="discount_final_price">$3.00</div></div></a>',
    '<a class="search_result_row" data-ds-appid="14"><div data-price-final="-1">' +
      '<div class="discount_final_price">3,00€</div></div></a>'
  ].join('');
  const rows = backgroundParseRows(html, 'ES');
  assert.equal(rows.rawCount, 4);
  assert.equal(rows.rejected, 2);
  assert.deepEqual([...rows].map(row => row.id), ['11']);
  assert.equal(rows[0].price, 0);
  assert.equal(rows[0].currency, 'EUR');
});

/* ---------- 3 y 4. confirmación de importes en dólares ---------- */
test('7.6 · un descuento confirmado del cero por ciento no se anuncia como negativo', async () => {
  const rows = [{ id: '1', price: null, currency: null, pendingCents: 975 }];
  const { lote } = worker({}, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({
    1: { success: true, data: { price_overview: { currency: 'USD', final: 975, initial: 1950, discount_percent: 0 } } }
  }) }) });
  assert.equal(await lote(rows, 'US'), 0);
  assert.equal(rows[0].price, 9.75);
  assert.equal(rows[0].currency, 'USD');
  assert.equal(rows[0].offN, 0);
  assert.equal(rows[0].off, '');
});

/* ---------- 5. marca de comprobación en curso ---------- */
test('7.6 · una comprobación que falla libera su marca en el almacenamiento', async () => {
  const state = {};
  const { ctx } = worker(state);
  ctx.runWish = async () => { throw Error('fallo simulado'); };
  const result = await ctx.checkWish();
  assert.ok(result.error);
  assert.equal(state.wishRunning, false);
  assert.equal(state.wishCheckedAt, undefined);
});

/* ---------- 6. avisos parciales del catálogo ---------- */
test('7.6 · los avisos parciales de varias páginas se acumulan sin sobrescribirse', async () => {
  const refused = '<a class="search_result_row" data-ds-appid="1"><div data-price-final="300" data-currency="USD"' +
    ' data-country="US"><div class="discount_final_price">$3.00</div></div></a>';
  const valid = id => '<a class="search_result_row" data-ds-appid="' + id + '"><div data-price-final="3000"' +
    ' data-currency="MXN"><div class="discount_final_price">MX$ 30.00</div></div></a>';
  const rejectedPage = worker({}, { fetchImpl: queued([catalog(refused, 1000), unavailable(), unavailable()]) });
  const first = await rejectedPage.ctx.pages('&cc=mx', '', 'MX');
  assert.equal(first.size, 0);
  assert.match(first.warning, /sin confirmar/);
  assert.match(first.warning, /503/);
  const mismatchedPage = worker({}, { fetchImpl: queued([catalog(valid(1), 1000),
    catalog(valid(2), 5), unavailable(), unavailable()]) });
  const second = await mismatchedPage.ctx.pages('&cc=mx', '', 'MX');
  assert.equal(second.size, 2);
  assert.match(second.warning, /total del catálogo/);
  assert.match(second.warning, /503/);
});

/* ---------- 7. retiradas de avisos en la vigilancia ---------- */
test('7.6 · la vigilancia persiste las retiradas de avisos antes de notificar de nuevo', async () => {
  const cases = [
    { name: 'juego retirado de la wishlist', removed: '9', prices: [['2', 500]],
      state: { cc: 'ES', wish: [{ cc: 'ES', id: '2', name: 'Juego 2', target: 10 }],
        notified: { 9: { cc: 'ES', price: 5 } } } },
    { name: 'precio por encima del objetivo', removed: '1', prices: [['1', 800], ['2', 500]],
      state: { cc: 'ES', notified: { 1: { cc: 'ES', price: 4 } },
        wish: [{ cc: 'ES', id: '1', name: 'Juego 1', target: 5 }, { cc: 'ES', id: '2', name: 'Juego 2', target: 10 }] } }
  ];
  for (const { name, removed, prices, state } of cases) {
    const { ctx, ops, notices } = worker(state, { fetchImpl: async () => priceReply(prices) });
    const result = await ctx.checkWish();
    assert.equal(result.partial, false, name);
    assert.deepEqual(notices.map(notice => notice.id), ['w2'], name);
    const notifiedAt = ops.findIndex(op => op.type === 'aviso' && op.id === 'w2');
    const persistedAt = ops.findIndex(op => op.type === 'guardar' && op.patch.notified &&
      !(removed in op.patch.notified));
    assert.ok(persistedAt >= 0, name + ': debe guardarse la retirada');
    assert.ok(persistedAt < notifiedAt, name + ': la retirada debe persistirse antes del aviso siguiente');
    assert.equal(state.notified[removed], undefined, name);
    assert.deepEqual({ ...state.notified['2'] }, { cc: 'ES', price: 5 }, name);
  }
});

/* ---------- 8. precios de vigilancia obsoletos ---------- */
test('7.6 · una vigilancia sin precios o fallida descarta los precios anteriores', async () => {
  const stale = { 1: { cc: 'ES', currency: 'EUR', price: 1.23, off: 0 } };
  for (const [name, sendMessage] of [
    ['sin respuesta del servicio', async () => undefined],
    ['error del servicio', async () => { throw Error('fallo simulado'); }]
  ]) {
    const page = appVm({ sendMessage });
    page.run(`wish = [{ id: '1', cc: 'ES', name: 'Juego ficticio', target: 5 }];
      wishPrices = ${JSON.stringify(stale)};`);
    await page.run('refreshWish()');
    assert.deepEqual({ ...page.run('wishPrices') }, {}, name + ': no debe conservar precios obsoletos');
    assert.ok(page.node('wishStatus').textContent.length > 0, name + ': debe mostrar un aviso');
    assert.match(page.node('wish').innerHTML, /Precio no disponible/, name);
  }
  const healthy = appVm({ sendMessage: async () =>
    ({ prices: { 1: { cc: 'ES', currency: 'EUR', price: 3, off: 10 } } }) });
  healthy.run("wish = [{ id: '1', cc: 'ES', name: 'Juego ficticio', target: 5 }];");
  await healthy.run('refreshWish()');
  assert.deepEqual(JSON.parse(JSON.stringify(healthy.run('wishPrices'))),
    { 1: { cc: 'ES', currency: 'EUR', price: 3, off: 10 } });
  assert.doesNotMatch(healthy.node('wishStatus').textContent, /No se pudo/);
  assert.match(healthy.node('wish').innerHTML, /Precio consultado/);
});

/* ---------- 9. ajustes corruptos de vigilancia ---------- */
test('7.6 · una vigilancia con país o límite corruptos no rompe el panel', () => {
  const page = appVm();
  page.run(`wish = [
    { id: '123', cc: 'ES', name: 'Válido', target: 9.75 },
    { id: '456', cc: 'XX', name: 'País inexistente', target: 5 },
    { id: '789', cc: 'ES', name: 'Límite negativo', target: -1 }
  ];`);
  assert.doesNotThrow(() => page.run('renderWish()'));
  const html = page.node('wish').innerHTML;
  assert.match(html, /Válido/);
  assert.doesNotMatch(html, /País inexistente|Límite negativo/);
});

test('7.6 · la carga y la actualización de ajustes filtran entradas corruptas de vigilancia', async () => {
  const state = { cc: 'ES', wish: [
    { id: '123', cc: 'ES', name: 'Válido', target: 9.75,
      img: 'https://cdn.cloudflare.steamstatic.com/steam/apps/123/header.jpg' },
    { id: '456', cc: 'XX', name: 'País inexistente', target: 5 },
    { id: '789', cc: 'ES', name: 'Límite negativo', target: -1 },
    { id: '791', cc: 'ES', name: 'Límite impreciso', target: 1.999 }
  ] };
  const { nodes, listeners, loaded } = appPage(state);
  const error = await loaded.then(() => null, failure => failure);
  assert.equal(error, null, 'La carga con vigilancia corrupta no debe fallar: ' + (error && error.message));
  assert.match(nodes.wish.innerHTML, /Válido/);
  assert.doesNotMatch(nodes.wish.innerHTML, /País inexistente|Límite negativo|Límite impreciso/);
  for (const listener of listeners) {
    assert.doesNotThrow(() => listener({ wish: { newValue: [
      { id: '456', cc: 'XX', name: 'País inexistente', target: 5 },
      { id: '123', cc: 'ES', name: 'Válido', target: 9.75 }
    ] } }, 'local'));
  }
  assert.match(nodes.wish.innerHTML, /Válido/);
  assert.doesNotMatch(nodes.wish.innerHTML, /País inexistente/);
});

/* ---------- 10. imágenes y identificadores de aplicación ---------- */
test('7.6 · solo se muestran imágenes https de dominios de Steam', () => {
  const safeImg = appVm().run('safeImg');
  for (const url of ['https://cdn.cloudflare.steamstatic.com/steam/apps/1/header.jpg',
    'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/1/header.jpg',
    'https://store.steampowered.com/public/x.jpg']) assert.equal(safeImg(url), url);
  for (const url of ['http://cdn.cloudflare.steamstatic.com/steam/apps/1/header.jpg',
    'https://ejemplo.invalido/header.jpg', 'https://cdn.cloudflare.steamstatic.com.ejemplo.invalido/x.jpg',
    'https://evilsteamstatic.com/header.jpg', 'https://store.steampowered.com.ejemplo.invalido/x.jpg',
    'https://store.steampowered.com@ejemplo.invalido/x.jpg', 'javascript:alert(1)',
    'cdn.cloudflare.steamstatic.com/header.jpg', '', null, undefined])
    assert.equal(safeImg(url), '', String(url));
});

test('7.6 · las filas con identificadores de aplicación ajenos a Steam se descartan', () => {
  const page = appParseRows('ES', [
    rowStub('1234', { priceFinal: '300', label: '3,00€', currency: 'EUR' }),
    rowStub('../x', { priceFinal: '300', label: '3,00€', currency: 'EUR' }),
    rowStub('0', { priceFinal: '300', label: '3,00€', currency: 'EUR' }),
    rowStub('12345678901', { priceFinal: '300', label: '3,00€', currency: 'EUR' }),
    rowStub('b1', { priceFinal: '300', label: '3,00€', currency: 'EUR' })
  ]);
  assert.equal(page.count, 5);
  assert.deepEqual([...page.items].map(item => item.id), ['1234']);
});

/* ---------- 11. mensaje al importar la wishlist ---------- */
test('7.6 · importar la wishlist distingue su aviso del de guardar la vigilancia', () => {
  const page = appVm();
  page.node('max').value = '0';
  assert.equal(page.ctx.watchTarget('No se importó la wishlist.'), null);
  assert.ok(page.node('status').textContent.startsWith('No se importó la wishlist.'),
    page.node('status').textContent);
  page.node('max').value = '-1';
  assert.equal(page.ctx.watchTarget(), null);
  assert.ok(page.node('status').textContent.startsWith('No se guardó la vigilancia.'),
    page.node('status').textContent);
  page.node('max').value = '19,90';
  assert.equal(page.ctx.watchTarget(), 19.9);
  assert.equal(page.ctx.watchTarget('No se importó la wishlist.'), 19.9);
});
