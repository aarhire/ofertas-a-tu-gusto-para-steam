const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const Gustos = require('../gustos.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const item = (id, tagList, pct = 100) => ({ id, tagList, pct });
const deal = (id, offN = 50) => ({ id, name: 'Juego ' + id, price: 4, currency: 'EUR', pct: 90, offN });
const tags = ['Indie', 'City Builder', 'Puzzle', 'Stealth', 'RPG', 'Action', 'Horror'];
const dictionary = Object.fromEntries(tags.map((name, i) => [name.toLowerCase(), { name, id: i + 1 }]));

test('historial, actividad reciente y wishlist aportan señales independientes y explicables', () => {
  const library = [
    { appid: 1, playtime_forever: 60000 },
    { appid: 2, playtime_forever: 60, playtime_2weeks: 40 },
    { appid: 3, playtime_forever: 30, playtime_2weeks: 5 }
  ];
  const sample = Gustos.sample(library, ['4', '4']);
  assert.deepEqual(sample.history.map(g => g.appid), [1]);
  assert.deepEqual(sample.recent.map(g => g.appid), [2, 3]);
  assert.equal(sample.desired.length, 1);
  const cache = { 1: { tags: { Indie: 1, 'City Builder': 1 } },
    2: { tags: { Puzzle: 1 } }, 3: { tags: { Stealth: 1 } }, 4: { tags: { Horror: 1 } } };
  const { p, sources } = Gustos.learn(sample, cache);
  assert.ok(p['City Builder'] > p.Puzzle && p.Puzzle > p.Horror);
  assert.ok(p.Puzzle > p.Stealth);
  assert.ok(p.Indie < p['City Builder']);
  const model = Gustos.model(p, {}, new Set(['4']), sources);
  const game = Gustos.rate(item('5', ['Puzzle', 'Horror', 'City Builder']), model);
  assert.deepEqual(game.why, ['City Builder (historial)', 'Puzzle (últimas 2 semanas)', 'Horror (wishlist)']);
  assert.ok(Gustos.rate(item('6', ['City Builder']), model).s > Gustos.rate(item('7', ['Indie']), model).s);
  assert.ok(Gustos.rate(item('4', ['Horror']), model).s > Gustos.rate(item('5', ['Horror']), model).s);
  assert.deepEqual(library.map(g => g.appid), [1, 2, 3]);
});

test('la fecha reciente es un respaldo acotado y no sustituye un cero explícito', () => {
  const now = 1800000000000;
  const library = [1, 14, -1, 2].map((days, appid) =>
    ({ appid, rtime_last_played: now / 1000 - days * 86400 }));
  library[3].playtime_2weeks = 0;
  const sample = Gustos.sample(library, [], now);
  assert.deepEqual(sample.recent.map(g => g.appid), [0]);
  assert.deepEqual(Gustos.learn(sample, { 0: { tags: { Puzzle: 1 } } }).p, { Puzzle: 1 });
  const many = Array.from({ length: 60 }, (_, i) => ({ appid: i, playtime_forever: 100 + i, playtime_2weeks: 60 - i }));
  const limited = Gustos.sample(many, many.map(g => String(g.appid)));
  assert.deepEqual([limited.history.length, limited.recent.length, limited.desired.length], [25, 10, 12]);
  assert.equal(limited.history[0].appid, 59);
  assert.equal(limited.recent[0].appid, 0);
});

test('un cero con etiquetas no equivale a datos ausentes y los packs promedian solo datos conocidos', () => {
  const model = Gustos.model({ Puzzle: 1 }, { 1: { sign: -1, tags: ['Puzzle'] } }, new Set());
  const unknown = Gustos.rate(item('2', []), model);
  assert.equal(unknown.noData, true);
  assert.equal(unknown.s, -1);
  const zero = Gustos.rate(item('3', ['Stealth']), model);
  assert.equal(zero.noData, false);
  assert.equal(zero.s, 0);
  const pack = Gustos.rate({ ...item('b4', ['Puzzle', 'Stealth']), bundle: true,
    parts: [['Puzzle'], ['Stealth'], []] }, model);
  assert.equal(pack.s, 0.5);
  assert.equal(pack.adjustment, '');
  assert.equal(Gustos.rate({ ...item('b5', []), bundle: true, parts: [[]] }, model).noData, true);
});

test('un lote fallido conserva las etiquetas de los demás y descarta duplicados e IDs ajenos', async () => {
  const ids = Array.from({ length: 101 }, (_, i) => String(i + 1));
  const map = await Gustos.bulk(ids, dictionary, 'ES', async url => {
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    assert.equal(input.context.country_code, 'ES');
    if (input.ids.length === 100) throw Error('lote no disponible');
    return { response: { store_items: [{ appid: 101, tagids: [2, 2, 700] }, { appid: 3, tagids: [1] }] } };
  });
  assert.deepEqual(map, { 101: ['City Builder'] });
});

// Carga la página y el service worker reales. Las únicas respuestas proceden de estas tablas locales.
function reply(url, byId) {
  const input = JSON.parse(new URL(url).searchParams.get('input_json'));
  return { response: { store_items: input.ids.map(({ appid }) => ({ appid,
    tags: (byId[appid] || []).map(name => ({ tagid: dictionary[name.toLowerCase()].id })) })) } };
}

async function page({ library = [], wishIds = [], rows = [], byId = {}, votes = {}, unavailable = false } = {}) {
  const html = read('app.html');
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) =>
    [id, { style: {}, value: '', classList: { toggle() {} }, addEventListener() {} }]));
  const state = { votes, tagids2: dictionary, max: '10' };
  const local = {
    get(keys, cb) {
      const names = Array.isArray(keys) ? keys : [keys];
      cb(structuredClone(Object.fromEntries(names.filter(k => k in state).map(k => [k, state[k]]))));
    },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const ctx = vm.createContext({
    document: { getElementById: id => nodes[id], addEventListener() {} },
    window: { fetch() { throw Error('consulta inesperada'); }, addEventListener() {} },
    chrome: { storage: { local }, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } },
    confirm: () => true, URLSearchParams, setTimeout: fn => fn()
  });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  ctx.authInfo = async () => ({ steamid: '1'.repeat(17), token: 'simulado' });
  ctx.owned = async () => {
    if (unavailable) throw Error('biblioteca privada');
    return library;
  };
  ctx.familyShared = async () => [];
  ctx.userdata = async () => ({ owned: [], wish: wishIds });
  ctx.loadDeals = async () => structuredClone(rows);
  ctx.searchStore = async query => query.includes('category1=998') ? structuredClone(rows) : [];
  ctx.getJson = async url => reply(url, byId);
  ctx.hoverInfo = async () => ({ tags: [] });
  ctx.spyTags = async () => [];
  await ctx.run();
  assert.match(nodes.status.textContent, /^Listo:/);
  return { ctx, nodes, state, run, games: () => structuredClone(run('done')) };
}

function worker(state, rows, byId) {
  const notices = [], event = { addListener() {} };
  const chrome = {
    action: { onClicked: event }, alarms: { onAlarm: event },
    runtime: { onStartup: event, onInstalled: event, onMessage: event },
    notifications: { onClicked: event, async create(id, message) { notices.push(message); } },
    storage: { local: { get: keys => structuredClone(Object.fromEntries(keys.map(k => [k, state[k]]))),
      set: data => Object.assign(state, structuredClone(data)) } }
  };
  const ctx = vm.createContext({ chrome, setInterval, clearInterval, setTimeout: fn => fn(),
    fetch: async url => ({ json: async () => reply(url, byId) }) });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  vm.runInContext(read('background.js'), ctx);
  ctx.pages = async (_, extra) => {
    const id = Number(extra.split('=')[1]);
    return new Map(rows.filter(r => !extra || byId[r.id]?.includes(tags[id - 1])).map(r => [r.id, r]));
  };
  return { ctx, notices, check: () => ctx.checkAlerts(true) };
}

test('3 de 10 respuestas no se anuncian como cobertura completa, una etiqueta tardía recupera la afinidad', async () => {
  const rows = Array.from({ length: 10 }, (_, i) => deal(String(i + 1)));
  const byId = { 30: ['Puzzle'], 1: ['Puzzle'], 2: ['Indie'], 3: ['Stealth'] };
  const pageData = await page({ rows, byId, library: [{ appid: 30, playtime_forever: 600 }] });
  const { ctx, nodes, state, games } = pageData;
  assert.equal(state.lastReport.fullTags, false);
  assert.match(nodes.status.textContent, /3 de 10 juegos/);
  assert.doesNotMatch(nodes.status.textContent, /Etiquetas completas/);
  assert.equal(games().filter(g => g.noData).length, 7);
  assert.equal((nodes.list.innerHTML.match(/class="aff">—/g) || []).length, 7);
  assert.equal(games().find(g => g.id === '2').s, 0);
  state.alert = { aff: 99 };
  const alerts = worker(state, rows, byId);
  const result = await alerts.check();
  assert.equal(result.unscored, 7);
  assert.equal(result.count, 1, '98,5 % redondea al mismo 99 % que la página');
  assert.match(alerts.notices[0].message, /Juego 1 \(99 %/);
  ctx.searchStore = async () => [deal('4')];
  await ctx.ensureTag('Puzzle');
  const recovered = games().find(g => g.id === '4');
  assert.equal(recovered.noData, false);
  assert.equal(recovered.s, games()[0].s);
  assert.match(recovered.why[0], /historial/);
});

test('biblioteca de 60 minutos, wishlist y voto se reflejan en ofertas, lupa y umbral del aviso', async () => {
  const rows = [deal('1'), deal('2'), deal('3')];
  const byId = { 1: ['Puzzle'], 2: ['Puzzle'], 3: ['Action'], 40: ['Puzzle', 'Stealth'] };
  const { ctx, state, nodes, games } = await page({ library: [{ appid: 30, playtime_forever: 60 }],
    rows, byId, wishIds: ['40', '1'], votes: { 3: { sign: -1, tags: ['Action'] } } });
  assert.deepEqual(state.profWish, ['40', '1']);
  assert.match(nodes.list.innerHTML, /Puzzle \(wishlist\)/);
  const before = games().find(g => g.id === '1');
  const other = games().find(g => g.id === '2');
  assert.ok(before.s > other.s);
  assert.match(before.adjustment, /Wishlist \(\+10 puntos\)/);
  nodes.s.value = 'Juego';
  await ctx.manual();
  assert.equal(games().find(g => g.id === '1').s, before.s);
  const alerts = worker(state, rows, byId);
  state.alert = { aff: Math.round(before.s * 100) };
  await ctx.saveVotes(current => Gustos.vote(current, before, -1));
  assert.equal((await alerts.check()).count, 0);
  assert.equal(games()[0].s, before.s - 0.18);
  assert.match(nodes.list.innerHTML, /Tu valoración \(-18 puntos\)/);
  ctx.confirm = () => false;
  await nodes.resetVotes.onclick();
  assert.equal(state.votes[1].sign, -1);
  ctx.confirm = () => true;
  await nodes.resetVotes.onclick();
  assert.deepEqual(state.votes, {});
  assert.equal(nodes.resetVotes.hidden, true);
  assert.equal(games()[0].s, before.s);
  assert.deepEqual(state.profWish, ['40', '1']);
  assert.equal((await alerts.check()).count, 1);
  assert.match(alerts.notices[0].message, /Juego 1/);
  assert.equal((await alerts.check()).count, 0);
});

test('sin biblioteca ni perfil se puede explorar, valorar, cambiar de signo y retirar sin inventar coincidencias', async () => {
  const rows = [deal('1', 20), deal('2', 75), deal('3', 40)];
  const byId = { 1: ['Puzzle'], 2: ['Puzzle'] };
  const { state, run, games, nodes } = await page({ rows, byId, unavailable: true });
  assert.match(nodes.status.textContent, /No se pudo leer la biblioteca/);
  assert.match(nodes.status.textContent, /ordenar por descuento o precio/);
  assert.equal(nodes.sort.value, 'off');
  assert.equal(run('filtered()[0].id'), '2');
  assert.ok(games().every(g => g.noData));
  assert.match(nodes.list.innerHTML, /Más como este/);
  const alert = worker(state, rows, byId);
  assert.match((await alert.check()).error, /Valora/);
  const vote = sign => nodes.list.onclick({ target: {
    closest: selector => selector === '.pref' && { dataset: { game: '1', sign: String(sign) } }
  } });
  await vote(1);
  assert.match(nodes.list.innerHTML, /data-game="1" data-sign="1" aria-pressed="true"/);
  assert.equal(nodes.sort.value, 'aff');
  assert.deepEqual(games().map(g => Math.round(g.s * 100)), [68, 53, -100]);
  assert.match(nodes.list.innerHTML, /base neutral/);
  assert.match(nodes.list.innerHTML, /Tus preferencias por Puzzle/);
  state.alert = { aff: 53 };
  assert.equal((await alert.check()).count, 2);
  nodes.sort.value = 'price';
  nodes.sort.onchange();
  await vote(-1);
  assert.match(nodes.list.innerHTML, /data-game="1" data-sign="-1" aria-pressed="true"/);
  assert.equal(nodes.sort.value, 'price', 'se respeta la selección manual');
  assert.deepEqual(games().map(g => Math.round(g.s * 100)), [32, 47, -100]);
  await vote(-1);
  assert.doesNotMatch(nodes.list.innerHTML, /aria-pressed="true"/);
  assert.ok(games().every(g => g.noData && !g.adjustment));
  assert.deepEqual(state.votes, {});
});

test('un fallo de notificación permite reintentar y el aviso descarta ocultos, poseídos y precios fuera del límite', async () => {
  const rows = [deal('1'), deal('2'), deal('3'), { ...deal('4'), price: 10.01 }];
  const state = { lastMax: 10, profP: {}, profWish: ['1', '2', '3', '4'], alert: { aff: 60 },
    ownedArr: ['2'], hidden: ['3'] };
  const alerts = worker(state, rows, {});
  const create = alerts.ctx.chrome.notifications.create;
  alerts.ctx.chrome.notifications.create = async () => { throw Error('rechazada'); };
  assert.match((await alerts.check()).error, /rechazada/);
  assert.equal(state.alertSeen, undefined);
  alerts.ctx.chrome.notifications.create = create;
  assert.equal((await alerts.check()).count, 1);
  assert.deepEqual(state.alertSeen, ['1']);
  assert.equal((await alerts.check()).count, 0);
  assert.equal(alerts.notices.length, 1);
});

test('sin índice de etiquetas la página conserva votos directos y deseados y omite el resto', async () => {
  const rows = [deal('1'), deal('2'), deal('3')];
  const { ctx, nodes, state, games } = await page({ rows, wishIds: ['2'], votes: { 1: { sign: 1, tags: [] } } });
  state.tagids2 = undefined;
  ctx.getJson = async () => { throw Error('sin etiquetas'); };
  await ctx.run();
  assert.match(nodes.status.textContent, /índice de etiquetas/);
  assert.deepEqual(games().map(g => Math.round(g.s * 100)), [68, 60, -100]);
  state.alert = { aff: 60 };
  const result = await worker(state, rows, {}).check();
  assert.equal(result.count, 2);
  assert.equal(result.unscored, 1);
});

test('los cambios simulados de wishlist recalculan juegos parecidos y el perfil de avisos sin dejar pesos residuales', async () => {
  const rows = [deal('1'), deal('2')], byId = { 1: ['Puzzle'], 2: ['Puzzle'] };
  const wishIds = [];
  const { ctx, games, state, nodes } = await page({ rows, byId, wishIds });
  assert.match(nodes.list.innerHTML, /Gestionar wishlist en Steam/);
  // Solo Steam modifica la lista. La extensión vuelve a leerla en la búsqueda siguiente.
  wishIds.push('1');
  await ctx.run();
  assert.match(nodes.list.innerHTML, /En tu wishlist · Ver en Steam/);
  assert.ok(games().every(g => g.s > 0));
  assert.deepEqual(state.profWish, ['1']);
  assert.equal(state.profP.Puzzle, 1);
  wishIds.pop();
  await ctx.run();
  assert.doesNotMatch(nodes.list.innerHTML, /En tu wishlist · Ver en Steam/);
  assert.deepEqual(state.profWish, []);
  assert.deepEqual(state.profP, {});
  assert.ok(games().every(g => g.noData));
});

test('la copia admite solo votos reversibles y excluye el perfil inferido y los deseados de Steam', async () => {
  const { ctx, run } = await page({ rows: [deal('1')], byId: { 1: ['Puzzle'] } });
  const votes = { 1: { sign: 1, tags: ['Puzzle'] } };
  const copy = ctx.readBackup({ votes: structuredClone(votes), profP: { Puzzle: 1 }, profWish: ['1'] });
  assert.deepEqual(structuredClone(copy), { votes });
  assert.equal(run("BACKUP.includes('votes') && !BACKUP.includes('profWish') && !BACKUP.includes('profP')"), true);
  for (const bad of [{ sign: 2, tags: [] }, { sign: -1, tags: ['RPG', 'RPG'] }, { sign: 1, tags: [1] }])
    assert.throws(() => ctx.readBackup({ votes: { 1: bad } }), /no válida/);
});

test('sin sesión se muestran ofertas públicas y votos locales sin reutilizar el perfil anterior', async () => {
  const rows = [deal('1'), deal('2')];
  const { ctx, nodes, state, games } = await page({ rows, byId: { 1: ['Puzzle'], 2: ['Indie'], 20: ['Puzzle'] },
    library: [{ appid: 20, playtime_forever: 300 }], wishIds: ['2'] });
  assert.ok(state.profP.Puzzle > 0);
  ctx.authInfo = async () => null;
  let privateCalls = 0, sessionChecks = 0;
  ctx.owned = ctx.familyShared = async () => { privateCalls++; };
  ctx.userdata = async () => { sessionChecks++; return { owned: [], wish: [] }; };
  ctx.accountSteamId = async () => null;
  await ctx.run();
  assert.equal(privateCalls, 0);
  assert.equal(sessionChecks, 1);
  assert.match(nodes.status.textContent, /No he podido detectar tu cuenta/);
  assert.deepEqual(state.profWish, []);
  assert.deepEqual(state.profP, {});
  assert.ok(games().every(g => g.noData));
  await ctx.saveVotes(current => Gustos.vote(current, games()[1], 1));
  assert.equal(Math.round(games()[1].s * 100), 68);
});

test('una partida reciente de menos de una hora cambia el orden y se explica en las tarjetas', async () => {
  const rows = [deal('1'), deal('2')];
  const byId = { 1: ['Puzzle'], 2: ['Stealth'], 11: ['Puzzle'], 12: ['Stealth'], 13: ['Stealth'] };
  const library = [{ appid: 11, playtime_forever: 500 }, { appid: 12, playtime_forever: 300 },
    { appid: 13, playtime_forever: 20 }];
  const { games, ctx, nodes, state } = await page({ rows, byId, library });
  assert.equal(games()[0].id, '1');
  library[2].playtime_2weeks = 20;
  await ctx.run();
  assert.equal(games()[0].id, '2');
  assert.match(nodes.list.innerHTML, /Stealth \(historial, últimas 2 semanas\)/);
  assert.ok(state.profP.Stealth > state.profP.Puzzle);
  state.alert = { aff: Math.round(games()[0].s * 100) };
  const alerts = worker(state, rows, byId);
  assert.equal((await alerts.check()).count, 1);
  assert.match(alerts.notices[0].message, /Juego 2/);
});

test('el cruce de respaldo incluye etiquetas votadas fuera del historial tanto en la página como en el aviso', async () => {
  const rows = [deal('1'), deal('2')];
  const { state, ctx, games, nodes } = await page({ rows, byId: { 1: ['Stealth'], 2: ['Puzzle'] },
    votes: { 40: { sign: 1, tags: ['Stealth'] } } });
  ctx.getJson = async () => ({ response: { store_items: [] } });
  ctx.searchStore = async query => query.endsWith('&tags=4') ? [rows[0]] : [];
  await ctx.run();
  assert.match(nodes.status.textContent, /Cruzadas 1/);
  assert.equal(Math.round(games()[0].s * 100), 53);
  assert.equal(games()[1].noData, true);
  state.alert = { aff: 53 };
  const alerts = worker(state, rows, { 1: ['Stealth'], 2: ['Puzzle'] });
  alerts.ctx.fetch = async () => { throw Error('lote no disponible'); };
  const result = await alerts.check();
  assert.equal(result.count, 1);
  assert.equal(result.unscored, 1);
  assert.match(alerts.notices[0].message, /Juego 1 \(53 %/);
});
