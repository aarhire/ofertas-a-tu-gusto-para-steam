'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Filtros = require('../filtros.js');
const Gustos = require('../gustos.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('app.html');
const now = Date.UTC(2026, 11, 16, 20);
const match = (game, filters) => Filtros.match(game, Object.entries(filters), now);
const row = id => ({ id: String(id), name: 'Juego ' + id, price: 4, off: '-50%', currency: 'EUR',
  url: 'https://store.steampowered.com/app/' + id, img: '', orig: 8 });
function enriched(item, fields = {}) {
  const game = { ...row(1), tagList: [], ...fields };
  Filtros.enrich(game, Filtros.details(item));
  return game;
}

test('7.4 · textos, subtítulos y voces distinguen inglés, castellano y español latinoamericano', () => {
  const g = enriched({ supported_languages: [
    { elanguage: 5, supported: false, subtitles: true, full_audio: false },
    { elanguage: 0, supported: true, full_audio: true },
    { elanguage: 26, supported: false, subtitles: false, full_audio: true },
    null, { elanguage: '1', full_audio: true }
  ] });
  assert.equal(match(g, { text: '5', voice: '0' }), true);
  assert.equal(match(g, { text: '0', voice: '26' }), true);
  assert.equal(match(g, { voice: '5' }), false);
  assert.equal(match(g, { text: '26' }), false);
  assert.equal(match(g, { text: '1' }), null);
  assert.equal(match(g, { voice: '1', text: '26' }), false);
  assert.equal(match(g, { text: '26', voice: '1' }), false);
});

test('7.4 · cooperativo local, en línea y multijugador son condiciones distintas', () => {
  for (const [ids, local, online, multi] of [
    [[39], true, null, true], [[38], null, true, true], [[1], null, null, true],
    [[9], null, null, true], [[39, 38], true, true, true], [[24], null, null, null]
  ]) {
    const g = enriched({ categories: { supported_player_categoryids: ids } });
    assert.equal(match(g, { localCoop: 'yes' }), local);
    assert.equal(match(g, { onlineCoop: 'yes' }), online);
    assert.equal(match(g, { multi: 'yes' }), multi);
  }
  const tags = { tagList: ['Online Co-Op', 'Local Co-Op', 'Early Access', 'Controller'] };
  const g = enriched({}, tags);
  assert.equal(match(g, { onlineCoop: 'yes', localCoop: 'yes', early: 'yes', pad: 'any' }), true);
  assert.equal(match(g, { pad: 'full' }), null);
  assert.equal(match(enriched({ online_coop: false }, tags), { onlineCoop: 'yes' }), false);
});

test('7.4 · mando parcial, total y los cuatro estados de Steam Deck no se confunden con Linux', () => {
  for (const [category, playable, verified] of [[0, null, null], [1, false, false], [2, true, false],
    [3, true, true], [4, null, null], ['3', null, null], [undefined, null, null]]) {
    const g = enriched({ platforms: { steam_deck_compat_category: category, steamos_linux: false } });
    assert.equal(match(g, { deck: 'playable' }), playable);
    assert.equal(match(g, { deck: 'verified' }), verified);
    assert.equal(match(g, { linux: 'yes' }), false);
  }
  for (const [ids, any, full] of [[[18], true, false], [[18, 28], true, true], [[], null, null]]) {
    const g = enriched({ categories: { controller_categoryids: ids } });
    assert.equal(match(g, { pad: 'any' }), any);
    assert.equal(match(g, { pad: 'full' }), full);
  }
});

test('7.4 · compras internas, DRM y acceso anticipado requieren datos para afirmar sí o no', () => {
  const positive = enriched({ categories: { feature_categoryids: [35] }, drm_notice: 'Aviso', release: { is_early_access: true } });
  const negative = enriched({ has_in_app_purchases: false, has_third_party_drm: false, is_early_access: false });
  const missing = enriched({ categories: { feature_categoryids: [22] }, drm_notice: '', is_early_access: 'false' });
  for (const key of ['purchases', 'drm', 'early']) {
    assert.equal(match(positive, { [key]: 'yes' }), true);
    assert.equal(match(positive, { [key]: 'no' }), false);
    assert.equal(match(negative, { [key]: 'no' }), true);
    assert.equal(match(negative, { [key]: 'yes' }), false);
    assert.equal(match(missing, { [key]: 'no' }), null);
    assert.equal(match(missing, { [key]: 'yes' }), null);
  }
});

test('7.4 · recuento de reseñas separado del porcentaje, también con HTML y miles', () => {
  for (const [tooltip, pct, votes] of [
    ['Muy positivas<br>El 94 % de las 12.345 reseñas son positivas.', 94, 12345],
    ['89% of the 1,509 user reviews are positive.', 89, 1509],
    ['2&nbsp;045 reseñas', null, 2045], ['0 % de 10 reseñas', 0, 10],
    ['100 % de los usuarios en 2025', 100, null], ['110 % de las 12 reseñas', null, 12],
    ['', null, null]
  ]) assert.deepEqual(Filtros.reviews(tooltip), { pct, votes }, tooltip);
  const g = enriched({ reviews: { summary_filtered: { review_count: 100, percent_positive: 78 } } });
  assert.equal(g.pct, 78);
  assert.equal(match(g, { minReviews: '100' }), true);
  assert.equal(match(g, { minReviews: '500' }), false);
  assert.equal(match(enriched({}, { pct: 99 }), { minReviews: '10' }), null);
  assert.equal(match(enriched({}, { votes: 0 }), { minReviews: '10' }), false);
});

test('7.4 · duración explícita y fin de oferta respetan límites y unidades', () => {
  const g = enriched({ duration_minutes: 600, best_purchase_option: { active_discounts: [
    { discount_end_date: now / 1000 + 2 * 86400 }, { discount_end_date: String(now / 1000 + 86400) }
  ] } });
  assert.equal(match(g, { duration: '600', ends: '24' }), true);
  assert.equal(match(g, { duration: '-600' }), true);
  assert.equal(match(g, { duration: '-300' }), false);
  assert.equal(match(g, { duration: '1200' }), false);
  for (const delta of [0, -1, 86400001]) assert.equal(match({ endsAt: now + delta }, { ends: '24' }), false);
  for (const duration_minutes of [0, -1, '120', 2.5, Infinity, null]) {
    assert.equal(match(enriched({ duration_minutes, playtime_forever: 900 }), { duration: '-120' }), null);
  }
  for (const stamp of [0, -1, '2026-12-17', now, null, true]) assert.equal(Filtros.endTime(stamp), null);
  assert.equal(match({ bundle: true, votes: 999 }, { minReviews: '100' }), false);
});

test('7.4 · los lotes conservan etiquetas y características independientes, aislando fallos e ID ajenos', async () => {
  const ids = Array.from({ length: 201 }, (_, i) => String(i + 1));
  const found = new Map(), requests = [];
  const map = await Gustos.bulk(ids, { puzzle: { id: 2, name: 'Puzzle' } }, 'ES', async url => {
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    requests.push(input);
    if (input.ids[0].appid === 101) throw Error('fallo simulado');
    if (input.ids.length === 1) return { response: { store_items: [{ appid: 201, tagids: [2] }] } };
    return { response: { store_items: [
      { appid: 1, platforms: { steamos_linux: true } }, { appid: 2, success: 2, tagids: [2] },
      { appid: 123, tagids: [2] }, { appid: 300, tagids: [2] }
    ] } };
  }, null, null, (id, item) => found.set(id, Filtros.details(item)));
  assert.equal(requests.length, 3);
  assert.ok(requests.every(input => input.data_request.include_supported_languages && input.data_request.include_platforms &&
    input.data_request.include_reviews && input.data_request.include_categories && input.data_request.include_release));
  assert.deepEqual(map, { 201: ['Puzzle'] });
  assert.equal(found.get('1').linux, true);
  assert.deepEqual([...found.keys()].sort(), ['1', '201']);
});

test('7.4 · intersección por appid sin duplicados, coincidencias por nombre ni bibliotecas ficticias', () => {
  const lib = [1, '2', '2', 3, 0, 'abc', '4"><img'].map(appid => ({ appid, name: 'Mismo' }));
  const others = [new Set(['1', '2']), new Set(['2', '3'])];
  assert.deepEqual(Filtros.common(lib, others, false).map(g => g.id), ['1', '2', '3']);
  assert.deepEqual(Filtros.common(lib, others, true).map(g => g.id), ['2']);
  assert.deepEqual(Filtros.common(lib, [], true), []);
  assert.deepEqual(Filtros.common(lib, [...others, new Set()], true), []);
});

// Página real con DOM mínimo. Todos los transportes son locales y fallan ante rutas imprevistas.
const me = '10000000000000001', a = '10000000000000002', b = '10000000000000003', c = '10000000000000004';
const library = (...ids) => ids.map(appid => ({ appid, name: 'Propio ' + appid, playtime_forever: 0 }));
async function page(initial = {}) {
  const n = {}, calls = [], copies = [], requested = [];
  const document = { getElementById: id => n[id], addEventListener() {} };
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    n[id] = { value: '', style: {}, checked: false, classList: { toggle() {} }, addEventListener() {},
      focus() { document.activeElement = this; }, scrollIntoView() {} };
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
    window: { fetch, addEventListener() {} }, navigator: { clipboard: { writeText: async t => copies.push(t) } },
    chrome: { storage: { local }, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } } });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  const libraries = new Map([[me, []]]);
  const data = {
    rows: [1, 2, 3].map(row), shared: [], session: [],
    items: {
      1: { categories: { supported_player_categoryids: [39] }, platforms: { steam_deck_compat_category: 3 },
        supported_languages: [{ elanguage: 5, supported: true, full_audio: false }], has_third_party_drm: false },
      2: { tagids: [3], supported_languages: [{ elanguage: 5, supported: true, full_audio: true }],
        platforms: { steam_deck_compat_category: 2 }, has_third_party_drm: true }, 3: {}
    }
  };
  ctx.authInfo = async () => ({ steamid: me, token: 'simulado' });
  ctx.userdata = async () => ({ owned: data.session, wish: [] });
  const realOwned = ctx.owned;
  ctx.owned = async id => {
    requested.push(id);
    if (!libraries.has(id)) throw Error('privada');
    return structuredClone(libraries.get(id));
  };
  ctx.getJson = async url => {
    if (url.includes('/GetFamilyGroupForUser/')) return { response: { family_groupid: '7' } };
    if (url.includes('/GetSharedLibraryApps/')) return { response: { apps: data.shared } };
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    calls.push(input);
    return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: [2], ...data.items[appid] })) } };
  };
  ctx.searchStore = async query => {
    if (!query.includes('category1=998')) return [];
    const tag = /[?&]tags=(\d+)/.exec(query)?.[1];
    if (!tag) return structuredClone(data.rows);
    const wanted = Number(tag);
    return structuredClone(data.rows.filter(row => (data.items[row.id]?.tagids || [2]).includes(wanted)));
  };
  const change = async (id, value) => {
    if (typeof value === 'boolean') n[id].checked = value;
    else n[id].value = value;
    return n[id].onchange();
  };
  const ids = () => Array.from(run('filtered()'), g => g.id);
  return { ctx, n, data, run, state, libraries, requested, calls, copies, change, ids, realOwned };
}

test('7.4 · las filas de búsqueda conservan datos explícitos y no deducen ausencias del HTML', async () => {
  const { ctx } = await page();
  const rows = ['1', '2'].map(id => ({
    dataset: id === '1' ? { dsAppid: id, thirdPartyDrm: 'false', inAppPurchases: 'true', durationMinutes: '60' } :
      { dsAppid: id, thirdPartyDrm: 'no', inAppPurchases: '0' },
    querySelector(selector) {
      if (selector === '[data-price-final]') return { dataset: { priceFinal: '100', discountEndDate: id === '1' ? String(now / 1000 + 500) : '' } };
      if (id === '2') return null;
      if (selector === '.platform_img.linux') return {};
      if (selector === '.search_review_summary') return { dataset: { tooltipHtml: 'El 82 % de las 1.245 reseñas' } };
      return null;
    }
  }));
  ctx.DOMParser = class { parseFromString() { return { querySelectorAll: () => rows }; } };
  const { items } = ctx.parseRows('');
  items.forEach(g => Filtros.enrich(g));
  const filters = { drm: 'no', purchases: 'yes', linux: 'yes', minReviews: '1000', duration: '-120', ends: '24' };
  assert.equal(match(items[0], filters), true);
  assert.equal(items[0].pct, 82);
  assert.equal(match(items[1], filters), null);
  assert.equal(items[1].votes, null);
});

test('7.4 · ofertas, lupa y caché comparten filtros sin consultas por cada cambio', async () => {
  const { n, state, calls, change, ids, run } = await page();
  assert.match(n.text.innerHTML, /value="0">Inglés/);
  assert.match(n.voice.innerHTML, /value="26">Español de Latinoamérica/);
  await n.go.onclick();
  assert.equal(calls.length, 1);
  assert.deepEqual(ids(), ['1', '2', '3']);
  assert.match(n.list.innerHTML, /Cooperativo local · Sí/);
  assert.match(n.list.innerHTML, /Voces · Español de España/);
  assert.match(n.list.innerHTML, /Steam Deck · —/);
  assert.ok(state.dc[0].items.every(g => !g.features && !g.tagList));
  await change('text', '5');
  await change('voice', '5');
  assert.deepEqual(ids(), ['2']);
  assert.match(n.featureStatus.textContent, /1 con datos insuficientes excluidos/);
  await change('allowUnknown', true);
  assert.deepEqual(ids(), ['2', '3']);
  assert.match(n.list.innerHTML, /Coincidencia sin confirmar/);
  assert.doesNotMatch(n.list.innerHTML, /Juego 1</);
  await change('deck', 'verified');
  assert.deepEqual(ids(), ['3']);
  await change('allowUnknown', false);
  assert.deepEqual(ids(), []);
  assert.equal(n.clearFilters.hidden, false);
  assert.match(n.emptyText.textContent, /características/);
  n.clearFilters.onclick();
  assert.deepEqual(ids(), ['1', '2', '3']);
  assert.deepEqual(state.features, {});
  assert.equal(calls.length, 1);
  await change('onlineCoop', 'yes');
  n.s.value = 'Juego';
  await n.sbtn.onclick();
  assert.equal(run('mode'), 'manual');
  assert.deepEqual(ids(), ['2']);
  assert.equal(calls.length, 2);
  await n.go.onclick();
  assert.deepEqual(ids(), ['2']);
  assert.equal(calls.length, 3);
  assert.equal(state.lastReport.filtros.onlineCoop, 'yes');
});

test('7.4 · se filtran todas las páginas antes de copiar, buscar mínimos y optimizar', async () => {
  const { n, run, change, copies, ids } = await page();
  run('PAGE = 1');
  await n.go.onclick();
  n.budgetPanel.open = true;
  n.budgetGoal.value = 'cantidad';
  await change('deck', 'playable');
  assert.deepEqual(ids(), ['1', '2']);
  assert.match(n.list.innerHTML, /Juego 1</);
  assert.doesNotMatch(n.list.innerHTML, /Juego 2</);
  assert.match(n.budgetResult.innerHTML, /Juego 1.*Juego 2/s);
  assert.doesNotMatch(n.budgetResult.innerHTML, /Juego 3/);
  await n.copy.onclick();
  assert.match(copies[0], /Juego 1.*Juego 2/s);
  assert.doesNotMatch(copies[0], /Juego 3/);
  run("lows = { 2: { region:'ES', currency:'EUR', amountCents:400 }, 3: { region:'ES', currency:'EUR', amountCents:500 } }");
  await change('onlyLows', true);
  assert.deepEqual(ids(), ['2']);
  await change('deck', 'verified');
  assert.deepEqual(ids(), []);
  assert.equal(n.copy.disabled, true);
});

test('7.4 · búsqueda guardada y copia de ajustes recuperan todos los campos y aceptan búsquedas antiguas', async () => {
  const previous = { name: 'Anterior', max: '10', minOff: '40', sel: ['Puzzle'], excl: [] };
  const { n, state, change, ctx, ids } = await page({ saved: [previous] });
  const features = {
    text: '5', voice: '0', localCoop: 'yes', onlineCoop: 'yes', multi: 'yes', pad: 'full',
    deck: 'verified', linux: 'yes', minReviews: '100', early: 'no', duration: '-120',
    purchases: 'no', drm: 'no', ends: '48', allowUnknown: true
  };
  for (const [k, v] of Object.entries(features)) await change(k, v);
  await n.ssave.onclick();
  assert.deepEqual(state.saved[0], previous);
  assert.deepEqual(state.saved[1].features, features);
  const copy = structuredClone(ctx.readBackup({ ...state, key: 'omitida', itad: 'omitida' }));
  assert.equal(copy.key, undefined);
  assert.equal(copy.itad, undefined);
  const reopened = await page(copy);
  assert.deepEqual(structuredClone(reopened.ctx.readFeatures()), features);
  await change('saved', '0');
  assert.deepEqual(state.features, {});
  assert.equal(n.allowUnknown.checked, false);
  assert.equal(n.minOff.value, '40');
  assert.deepEqual(ids(), ['1', '3']);
  await change('saved', '1');
  assert.deepEqual(state.features, features);
  assert.deepEqual(structuredClone(ctx.readFeatures()), features);
  for (const invalid of [null, [], { text: 'length' }, { voice: 0 }, { drm: 'maybe' }, { allowUnknown: 'true' },
    { duration: '-1' }, { key: 'ajeno' }, JSON.parse('{"__proto__":{}}')]) {
    assert.throws(() => ctx.readBackup({ features: invalid }), /no válida/);
    assert.throws(() => ctx.readBackup({ saved: [{ name: 'Mal', features: invalid }] }), /no válida/);
  }
});

test('7.4 · cancelar una búsqueda guardada restaura filtros y descarta datos tardíos', async () => {
  const { ctx, n, change, ids, state } = await page({
    features: { localCoop: 'yes' }, saved: [{ name: 'Online', max: '10', features: { onlineCoop: 'yes' } }]
  });
  await n.go.onclick();
  const markup = n.list.innerHTML;
  assert.deepEqual(ids(), ['1']);
  const wait = Promise.withResolvers(), reached = Promise.withResolvers(), get = ctx.getJson;
  ctx.getJson = async (url, opts) => {
    if (!url.includes('/GetItems/')) return get(url);
    reached.resolve(opts.signal);
    return wait.promise;
  };
  const pending = change('saved', '0');
  const signal = await reached.promise;
  assert.equal(n.featureFields.disabled, true);
  assert.equal(n.list.innerHTML, '');
  n.cancel.onclick();
  assert.equal(signal.aborted, true);
  assert.equal(n.featureFields.disabled, false);
  assert.equal(n.localCoop.value, 'yes');
  assert.equal(n.onlineCoop.value, '');
  assert.deepEqual(state.features, { localCoop: 'yes' });
  wait.resolve({ response: { store_items: [{ appid: 1, online_coop: true }] } });
  await pending;
  assert.equal(n.list.innerHTML, markup);
  assert.deepEqual(ids(), ['1']);
});

test('7.4 · comparar una o todas las bibliotecas legibles mantiene los juegos propios separados de los prestados', async () => {
  const { n, requested, libraries, data, ids, change, state, copies, calls } = await page({
    fam: [a, me, a, b, c].join(', '), lastIds: ['90'], profP: { Puzzle: 1 }, profileAt: 42, ownedArr: ['20']
  });
  libraries.set(me, [...library(1, 2, 2, 3), { appid: 4, name: '<img onerror=alert()>' }]);
  libraries.set(a, library(1, 2, 4, 8));
  libraries.set(b, library(2, 3, 8));
  data.session = ['8'];
  data.shared = [{ appid: 8, owner_steamids: [a, b] }, { appid: 3, owner_steamids: [a] }];
  await n.common.onclick();
  assert.deepEqual(requested, [me, a, b, c]);
  assert.deepEqual(ids(), ['1', '2', '3', '4']);
  assert.match(n.list.innerHTML, /&lt;img onerror=alert\(\)&gt;/);
  assert.doesNotMatch(n.list.innerHTML, /<img onerror|Vigilar|A mi wishlist|Calidad del precio|Gratis/);
  assert.equal(n.budgetPanel.hidden, true);
  assert.equal(n.onlyLows.disabled, true);
  assert.match(n.status.textContent, /No se pudo leer 1 de 3/);
  assert.doesNotMatch(n.status.textContent, /\d{17}/);
  assert.deepEqual(calls[0].ids.map(x => x.appid), [1, 2, 3, 4]);
  n.commonScope.value = 'all';
  await n.common.onclick();
  assert.deepEqual(ids(), ['2']);
  assert.match(n.list.innerHTML, /2 de 2 bibliotecas/);
  await change('onlineCoop', 'yes');
  assert.deepEqual(ids(), ['2']);
  await n.copy.onclick();
  assert.match(copies[0], /Propio 2.*2 de 2 bibliotecas.*\/app\/2/);
  assert.doesNotMatch(copies[0], /Precio|Afinidad|€|\d{17}/);
  assert.deepEqual(state.lastIds, ['90']);
  assert.deepEqual(state.ownedArr, ['20']);
  assert.deepEqual(state.profP, { Puzzle: 1 });
  assert.equal(state.profileAt, 42);
  assert.equal(state.dc, undefined);
  assert.equal(state.lastReport, undefined);
  await change('localCoop', 'yes');
  assert.deepEqual(ids(), []);
  await n.clearFeatures.onclick();
  assert.deepEqual(ids(), ['2']);
});

test('7.4 · detección automática exige un propietario distinto identificado, incluso con una copia compartida', async () => {
  const { n, libraries, data, ids, requested, state } = await page();
  libraries.set(me, library(1, 2, 3, 4));
  data.shared = [
    { appid: 1, owner_steamids: [me] }, { appid: 2, owner_steamids: [me, a, a] },
    { appid: 3 }, { appid: 4, owner_steamids: ['invalid', Number(a)] }, { appid: 5, owner_steamids: [a] }
  ];
  await n.common.onclick();
  assert.deepEqual(requested, [me]);
  assert.deepEqual(ids(), ['2']);
  assert.match(n.status.textContent, /propietarios/);
  assert.ok(!JSON.stringify(state).includes(a));
  data.shared = [{ appid: 1 }, { appid: 2, owner_steamids: [me] }];
  await n.common.onclick();
  assert.deepEqual(ids(), []);
  assert.match(n.emptyText.textContent, /Sin otras bibliotecas accesibles/);
  assert.equal(n.retry.href, '#together');
});

test('7.4 · biblioteca privada, familia ilegible y ausencia de sesión no producen falsos positivos', async () => {
  const { n, libraries, data, ctx, ids, calls, requested } = await page({ fam: a });
  libraries.set(a, library(2));
  libraries.delete(me);
  data.session = ['2'];
  await n.common.onclick();
  assert.deepEqual(ids(), []);
  assert.match(n.emptyText.textContent, /No se pudo confirmar tu biblioteca/);
  libraries.set(me, library(2));
  libraries.delete(a);
  await n.common.onclick();
  assert.deepEqual(ids(), []);
  assert.match(n.emptyText.textContent, /Sin otras bibliotecas accesibles/);
  const count = requested.length;
  ctx.authInfo = async () => null;
  await n.common.onclick();
  assert.equal(requested.length, count);
  assert.deepEqual(ids(), []);
  assert.equal(calls.length, 0);
  assert.match(n.status.textContent, /sesión/);
});

test('7.4 · comparar no altera la exclusión habitual de ofertas propias, familiares o compartidas', async () => {
  const { n, libraries, data, ids, state } = await page({ fam: a });
  libraries.set(me, library(1, 2));
  libraries.set(a, library(2, 3));
  data.shared = [{ appid: 4 }];
  data.session = ['5'];
  data.rows = [1, 2, 3, 4, 5, 6].map(row);
  await n.common.onclick();
  assert.deepEqual(ids(), ['2']);
  await n.go.onclick();
  assert.deepEqual(ids(), ['6']);
  assert.deepEqual(state.ownedArr.sort(), ['1', '2', '3', '4', '5']);
  assert.equal(n.onlyLows.disabled, false);
  assert.equal(n.budgetPanel.hidden, false);
});

test('7.4 · cancelar una comparación impide que una biblioteca tardía sustituya ofertas o consulte más perfiles', async () => {
  const { n, ctx, libraries, requested, ids, state } = await page();
  libraries.set(me, library(9));
  await n.go.onclick();
  const previous = structuredClone(state.lastReport);
  const wait = Promise.withResolvers(), reached = Promise.withResolvers(), owned = ctx.owned;
  n.fam.value = a + ',' + b;
  ctx.owned = async id => {
    if (id !== a) return owned(id);
    reached.resolve();
    return wait.promise;
  };
  const pending = n.common.onclick();
  await reached.promise;
  n.cancel.onclick();
  wait.resolve(library(9));
  await pending;
  assert.ok(!requested.includes(b));
  assert.deepEqual(ids(), ['1', '2', '3']);
  assert.deepEqual(state.lastReport, previous);
  assert.equal(n.retry.href, '#search');
  assert.equal(n.common.disabled, false);
  assert.match(n.status.textContent, /cancelada/);
});

test('7.4 · precio, packs y filtros numéricos de una búsqueda guardada se confirman juntos al finalizar', async () => {
  const saved = [{ name: 'Baratos', max: '7.99', minOff: '40', packs: true, features: { deck: 'verified' } }];
  const { ctx, n, state, change, ids } = await page({ saved, minOff: '20', features: { text: '5' } });
  await n.go.onclick();
  n.featuresPanel.open = false;
  const wait = Promise.withResolvers(), reached = Promise.withResolvers(), load = ctx.loadDeals;
  ctx.loadDeals = async () => { reached.resolve(); return wait.promise; };
  const pending = change('saved', '0');
  await reached.promise;
  assert.equal(n.max.value, '7.99');
  assert.equal(n.packs.checked, true);
  assert.equal(n.minOff.value, '40');
  assert.equal(state.minOff, '20');
  n.cancel.onclick();
  wait.resolve([]);
  await pending;
  assert.equal(n.featuresPanel.open, false);
  assert.equal(n.max.value, '10');
  assert.equal(n.packs.checked, false);
  assert.equal(n.minOff.value, '20');
  assert.equal(state.max, '10');
  assert.equal(state.packs, false);
  assert.equal(state.minOff, '20');
  assert.deepEqual(ids(), ['1', '2']);
  ctx.loadDeals = load;
  await change('saved', '0');
  assert.equal(state.max, '7.99');
  assert.equal(state.packs, true);
  assert.equal(state.minOff, '40');
  assert.deepEqual(state.features, saved[0].features);
  assert.deepEqual(ids(), ['1']);
  assert.throws(() => ctx.readBackup({ saved: [{ name: 'Mal', packs: 'true' }] }), /no válida/);
});

test('7.4 · resultados progresivos solo tras confirmar y datos ausentes solo al completar el análisis', async () => {
  const { n, ctx, data, ids, state } = await page({ features: { deck: 'verified', allowUnknown: true } });
  data.rows = Array.from({ length: 101 }, (_, i) => row(i + 1));
  const next = Promise.withResolvers(), reached = Promise.withResolvers(), get = ctx.getJson;
  ctx.getJson = async url => {
    if (url.includes('/GetItems/') && JSON.parse(new URL(url).searchParams.get('input_json')).ids.length === 1) {
      reached.resolve();
      await next.promise;
      throw Error('fallo de lote');
    }
    return get(url);
  };
  const pending = n.go.onclick();
  await reached.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(n.previewNote.hidden, false);
  assert.match(n.list.innerHTML, /Juego 1</);
  assert.doesNotMatch(n.list.innerHTML, /Juego (?:2|3|101)<|Vigilar/);
  next.resolve();
  await pending;
  assert.equal(ids().length, 100);
  assert.ok(ids().includes('101'));
  assert.ok(!ids().includes('2'));
  assert.match(n.featureStatus.textContent, /99 con datos insuficientes admitidos/);
  assert.equal(state.lastReport.shown, 100);
});

test('7.4 · la comparación distingue una biblioteca explícitamente vacía de una respuesta sin acceso', async () => {
  const { ctx, realOwned: owned } = await page();
  ctx.fetch = async () => ({ ok: true, json: async () => ({ response: { game_count: 0 } }) });
  assert.deepEqual(Array.from(await owned(me, {})), []);
  ctx.fetch = async () => ({ ok: true, json: async () => ({ response: {} }) });
  await assert.rejects(owned(me, {}), /privada/);
});

test('7.4 · cero antiguo sin recuento admite completar reseñas sin modificar la caché', async () => {
  const dc = [{ region: 'ES', pricesVerified: true, ceiling: 10, packs: false, t: Date.now(),
    items: [{ ...row(1), votes: 0 }, { ...row(2), votes: 0 }, { ...row(3), votes: 12 }] }];
  const { ctx, n, data, ids, state, change } = await page({ dc, features: { minReviews: '10' } });
  ctx.searchStore = async () => { throw Error('Se esperaba la caché'); };
  data.items[1].reviews = { summary_filtered: { review_count: 70, percent_positive: 80 } };
  await n.go.onclick();
  assert.deepEqual(ids(), ['1', '3']);
  assert.match(n.featureStatus.textContent, /1 con datos insuficientes/);
  await change('allowUnknown', true);
  assert.deepEqual(ids(), ['1', '2', '3']);
  assert.deepEqual(state.dc, dc);
});

test('7.4 · una coincidencia incierta se marca también en la copia y el presupuesto y nunca incorpora packs', async () => {
  const { ctx, n, copies, ids, data } = await page({ packs: true, features: { deck: 'verified', allowUnknown: true } });
  const pack = { ...row('b1'), bundle: true, apps: ['1', '2'] };
  ctx.loadDeals = async () => structuredClone([...data.rows, pack]);
  n.budgetPanel.open = true;
  n.budgetGoal.value = 'cantidad';
  await n.go.onclick();
  assert.deepEqual(ids(), ['1', '3']);
  assert.match(n.budgetResult.innerHTML, /Juego 3.*Coincidencia sin confirmar/);
  await n.copy.onclick();
  assert.doesNotMatch(copies[0].split('\n')[0], /sin confirmar/);
  assert.match(copies[0].split('\n')[1], /Juego 3.*Coincidencia sin confirmar/);
  await n.clearFeatures.onclick();
  assert.ok(ids().includes('b1'));
});

test('7.4 · los filtros de precio y tipo de ofertas no ocultan juegos en común y se conservan al regresar', async () => {
  const { n, libraries, ids } = await page({ fam: a });
  n.sort.options = ['price', 'aff', 'user', 'quality'].map(value => ({ value }));
  n.kind.value = 'indie';
  libraries.set(me, library(1));
  libraries.set(a, library(1));
  await n.common.onclick();
  assert.deepEqual(ids(), ['1']);
  assert.equal(n.kindLabel.hidden, true);
  assert.deepEqual(n.sort.options.map(o => o.disabled), [true, false, false, true]);
  await n.go.onclick();
  assert.deepEqual(ids(), ['2', '3']);
  assert.equal(n.kindLabel.hidden, false);
  assert.equal(n.kind.value, 'indie');
  assert.ok(n.sort.options.every(o => o.disabled === false));
});

test('7.4 · indicar solo mi SteamID no sustituye la selección por otros propietarios de la familia', async () => {
  const { n, libraries, data, ids, requested } = await page({ fam: me + ', ' + me });
  libraries.set(me, library(1, 2));
  data.shared = [{ appid: 2, owner_steamids: [a] }];
  await n.common.onclick();
  assert.deepEqual(requested, [me]);
  assert.deepEqual(ids(), []);
  assert.match(n.emptyText.textContent, /distintos del tuyo/);
});
