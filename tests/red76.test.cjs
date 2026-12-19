const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');

const response = (text, status = 200, retry = null) => ({
  status, ok: status === 200, headers: { get: () => retry }, text: async () => text
});
const row = id => '<a class="search_result_row" data-ds-appid="' + id + '">' +
  '<span class="title">Juego</span><div data-price-final="899" data-currency="EUR"></div></a>';
const catalog = (html, total) => response(JSON.stringify({ results_html: html, total_count: total, success: 1 }));

function worker(replies) {
  const calls = [], event = { addListener() {} };
  const chrome = { action: { onClicked: event }, alarms: { onAlarm: event },
    notifications: { onClicked: event }, runtime: { onMessage: event, onInstalled: event, onStartup: event } };
  const ctx = vm.createContext({ chrome, AbortController, clearTimeout,
    setTimeout: (fn, ms) => setTimeout(fn, ms === 15000 ? 50 : 0),
    fetch: async (url, opts) => {
      calls.push(url);
      const item = replies.shift();
      assert.ok(item, 'Petición inesperada');
      return typeof item === 'function' ? item(opts) : item;
    } });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  ctx.importScripts('background.js');
  return { ctx, calls, transport: vm.runInContext('Red', ctx), pages: () => ctx.pages('&cc=es', '', 'ES') };
}

test('7.6 · total cero explícito es distinto de respuesta incompleta o inválida', async () => {
  assert.equal((await worker([catalog('', 0)]).pages()).size, 0);
  for (const r of [response(''), response('{'), response('{"success":false}'), catalog('', 2),
    catalog(row(1), -1), catalog(row(1), 0), catalog('formato distinto', 5)]) {
    const { pages, calls } = worker([r]);
    await assert.rejects(pages(), /válidos|incoherente/);
    assert.equal(calls.length, 1);
  }
});

test('7.6 · respetar 429 y Retry-After sin repetir por etiqueta ni página', async () => {
  for (const status of [429, 503]) {
    const { pages, calls, ctx } = worker([response('', status, '30')]);
    await assert.rejects(pages(), new RegExp(status));
    await assert.rejects(ctx.pages('&cc=es', '&tags=5', 'ES'), new RegExp(status));
    assert.equal(calls.length, 1);
  }
});

test('7.6 · solo un reintento tras 503 o desconexión y recuperación posterior', async () => {
  const offline = () => { throw Error('contenido privado'); };
  for (const fail of [offline, response('', 503)]) {
    const { calls, pages } = worker([fail, fail, catalog(row(8), 1)]);
    await assert.rejects(pages(), fail === offline ? /conexión/ : /503/);
    assert.equal(calls.length, 2);
    assert.equal((await pages()).get('8').price, 8.99);
  }
});

test('7.6 · el timeout alcanza el cuerpo y se distingue de una cancelación', async () => {
  const stalled = ({ signal }) => ({ ok: true, text: () => new Promise((resolve, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason))) });
  const { calls, transport } = worker([stalled, stalled, stalled]);
  await assert.rejects(transport.catalog('catalog'), /tiempo de espera/);
  assert.equal(calls.length, 2);
  const controller = new AbortController();
  const pending = transport.catalog('catalog', controller.signal);
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(calls.length, 3);
});

test('7.6 · paginación diaria conserva ofertas válidas y señala un fallo intermedio', async () => {
  const { pages, calls } = worker([catalog(row(1), 3), response('', 503), response('', 503)]);
  const result = await pages();
  assert.equal(result.size, 1);
  assert.equal(result.get('1').price, 8.99);
  assert.match(result.warning, /503/);
  assert.match(calls[1], /start=1/);
  assert.equal(calls.length, 3);
});

function app(fetch = () => { throw Error('Petición inesperada'); }) {
  const ctx = vm.createContext({ TextEncoder, fetch, Ofertas: require('../ofertas.js'),
    chrome: { storage: { local: {} } }, window: { fetch, addEventListener() {} },
    document: { addEventListener() {}, getElementById() { return { value: 'Juego', style: {} }; } }
  });
  vm.runInContext(read('red.js'), ctx);
  vm.runInContext(read('app.js').split('\n(async () => {')[0], ctx);
  vm.runInContext(`
    paced = fn => fn();
    parseRows = html => html ? {items:[{id:'12', name:'Juego', pendingCents:799, price:null}],count:1} :
      {items:[],count:0};
    cc = 'US';
  `, ctx);
  return ctx;
}

test('7.6 · la lupa distingue un fallo de packs de una búsqueda vacía', async () => {
  const ctx = app(async url => url.includes('category1=996') ? response('', 429) : catalog('', 0));
  let message;
  ctx.status = text => { message = text; };
  ctx.failSearch = (_, error) => { message = error.message; };
  vm.runInContext(`
    startSearch = () => searchJob = {};
    endSearch = preview = () => {};
    buildContext = async () => ({});
  `, ctx);
  await ctx.manual();
  assert.match(message, /incompleta.*429/);
});

test('7.6 · el catálogo confirma dólares por aplicación y omite la consulta para etiquetas', async () => {
  const calls = [];
  const ctx = app(async (url, opts) => {
    calls.push({url, credentials: opts.credentials});
    return url.includes('appdetails') ? { json: async () => ({
      12: { success: true, data: { price_overview: { currency: 'USD', final: 799 } } }
    }) } : catalog(row(12), 1);
  });
  const [game] = await ctx.searchStore('&specials=1');
  assert.equal(calls[0].credentials, 'omit');
  assert.equal(game.price, 7.99);
  assert.equal(game.currency, 'USD');
  assert.match(calls[1].url, /appids=12&filters=price_overview&cc=us/);
  assert.equal(calls[1].credentials, 'omit');
  await ctx.searchStore('&tags=2');
  assert.equal(calls.length, 3);
});

test('7.6 · al actualizar, una búsqueda parcial conserva caché y packs aunque fallen los juegos', async () => {
  const ctx = app();
  vm.runInContext(`
    startSearch = () => searchJob = { staged: {} };
    readBudget = () => ({limit:20});
    endSearch = failSearch = () => {};
    buildContext = async () => { throw Error('Fin de la prueba'); };
    store.get = async () => ({ dc: [{ pricesVerified:true }] });
    searchStore = async (q, limit, opts) => {
      if (q.includes('category1=998')) throw Error('HTTP 503');
      opts.partial = true;
      return [{ id:'b1', currency:'USD', price:8, bundle:true, offN:25 }];
    };
  `, ctx);
  ctx.document.getElementById = () => ({checked:true});
  await ctx.run(true);
  const job = vm.runInContext('searchJob', ctx);
  const deals = await ctx.loadDeals(20, true, job);
  assert.equal(deals[0].id, 'b1');
  assert.match(job.warning, /503/);
  assert.equal('dc' in job.staged, false);
  assert.equal('tm' in job.staged, false);
});

test('7.6 · una etiqueta parcial aporta coincidencias sin reemplazar el índice confirmado', async () => {
  const ctx = app();
  const job = vm.runInContext(`
    tagIds = async () => ({ aventura: {id: 42} });
    store.get = async () => ({tm:{'69:US:20:Aventura':{t:Date.now(),ids:['4']}}});
    searchStore = async (q, limit, opts) => {
      opts.partial = true;
      return [{id:'8'}];
    };
    searchJob = {refresh:true, staged:{}};
  `, ctx);
  const map = {};
  const result = await ctx.tagMembership(20, map, ['Aventura'], job);
  assert.equal(map['8'][0], 'Aventura');
  assert.equal(result.used.length, 0);
  assert.equal(result.failed, 1);
  assert.equal('tm' in job.staged, false);
});
