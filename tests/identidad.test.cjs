const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const A = '1'.repeat(17), B = '2'.repeat(17);

function page() {
  const fields = { sid: { value: A }, key: { value: 'simulada' }, fam: { value: '' }, max: { value: '20' } };
  const state = { active: A, posts: [], configs: [], reads: 0 };
  const c = vm.createContext({
    window: { fetch() {}, addEventListener() {} }, URLSearchParams, Gustos: require('../gustos.js'),
    document: { getElementById: id => fields[id] ||= { value: '', style: {} }, addEventListener() {} },
    chrome: {},
    async fetch(url, opts) {
      if (opts?.method && opts.method !== 'GET') {
        state.posts.push(url);
        throw Error('operación no autorizada');
      }
      if (url.includes('ajaxgetasyncconfig')) {
        state.configs.push(opts);
        if (state.offline) throw Error('fallo privado');
        const data = state.partial ?? { steamid: state.active, webapi_token: 'simulado' };
        return { ok: !state.rejected, json: async () => ({ data }), text: async () => JSON.stringify({ data }) };
      }
      if (url.includes('/account/')) {
        state.accountFetches = (state.accountFetches || 0) + 1;
        if (state.offline) throw Error('fallo privado');
        return { ok: !state.accountRejected, text: async () => state.accountHtml || '' };
      }
      throw Error('consulta inesperada');
    }
  });
  const run = script => vm.runInContext(script, c);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  run(app.slice(0, app.lastIndexOf('\n(async () => {')));
  run('store.get = async () => ({}); store.set = async () => {}; done = [{ id: "3", tagList: [] }]');
  c.owned = async () => [{ appid: 1, playtime_forever: 0 }];
  const readSession = c.userdata;
  c.userdata = async () => {
    state.reads++;
    state.onRead?.();
    return { owned: ['2'], wish: ['4'] };
  };
  c.familyShared = async () => [];
  c.bulkTags = async () => ({});
  c.selectedProfile = () => ({});
  Object.defineProperty(state, 'message', { get: () => fields.status?.textContent });
  for (const f of ['setBarMax', 'refreshAnalysis', 'applyVotes', 'view', 'logErr', 'setBusy']) c[f] = () => {};
  const search = async () => {
    c.result = await c.buildContext();
    run('ctx = result');
    return c.result;
  };
  return { c, fields, state, search, readSession };
}

test('7.6 · importar deseados no cambia la divisa del límite durante la lectura', async () => {
  const { c, state } = page();
  state.onRead = () => vm.runInContext("cc = 'MX'", c);
  let written = 0;
  c.hoverInfo = async () => ({ name: 'Juego' });
  c.addWatched = async rows => { written += rows.length; };
  c.refreshWish = async () => {};
  await c.importWishlist();
  assert.equal(written, 0);
  assert.match(state.message, /país/);
});

test('7.5 · una lectura incompleta no acredita una wishlist vacía', async () => {
  const { c, readSession, search, state } = page();
  const fetch = c.fetch;
  c.userdata = readSession;
  for (const data of [{}, { rgOwnedApps: [] }, null]) {
    c.fetch = async (url, opts) => url.includes('userdata') ?
      { ok: true, json: async () => data, text: async () => JSON.stringify(data) } : fetch(url, opts);
    const profile = await search();
    assert.equal(profile.wishIds.size, 0);
    assert.deepEqual([...profile.ownedIds], ['1']);
    assert.equal(state.posts.length, 0);
  }
});

for (const source of ['sesión', 'configuración', 'sin cambios']) test('7.5 · importar durante la descarga de nombres · ' + source, async () => {
  const { c, state, fields } = page();
  let written = 0;
  c.hoverInfo = async () => {
    if (source === 'sesión') state.active = B;
    if (source === 'configuración') fields.sid.value = B;
    return { name: 'Juego' };
  };
  c.addWatched = async rows => { written += rows.length; };
  c.refreshWish = async () => {};
  await c.importWishlist();
  assert.equal(written, source === 'sin cambios' ? 1 : 0);
  if (!written) assert.match(state.message, /cuenta|sesión/);
});

test('7.5 · biblioteca manual A y sesión B quedan aisladas incluso al importar deseados', async () => {
  const { c, state, search } = page();
  state.active = B;
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1']);
  assert.equal(profile.wishIds.size, 0);
  await c.importWishlist();
  assert.equal(state.reads, 0);
  assert.equal(state.posts.length, 0);
});

for (const [label, change] of [
  ['sesión cambiada', s => s.active = B],
  ['sesión cerrada', s => s.partial = {}],
  ['identidad ausente', s => s.active = null],
  ['token ausente', s => s.partial = { steamid: A }],
  ['identificador numérico impreciso', s => s.active = Number(A)],
  ['respuesta rechazada', s => s.rejected = true],
  ['error de red', s => s.offline = true],
  ['cuenta configurada modificada', (_, f) => f.sid.value = B]
]) test('7.5 · actualización de solo lectura tras ' + label, async () => {
  const { state, search, c, fields } = page();
  const first = await search();
  assert.ok(first.wishIds.has('4'));
  change(state, fields);
  const html = c.steamWishLink({ id: '4', name: 'Juego', wished: true });
  assert.match(html, /href="https:\/\/store\.steampowered\.com\/app\/4"/);
  assert.doesNotMatch(html, /privado|simulad|\d{17}|token|sessionid/i);
  const second = await search();
  assert.equal(second.wishIds.size, 0);
  assert.equal(state.reads, 1);
  assert.equal(state.posts.length, 0);
});

test('7.5 · cambios durante la lectura descartan datos de tienda', async () => {
  const { state, search } = page();
  state.onRead = () => state.active = B;
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1']);
  assert.equal(profile.wishIds.size, 0);
});

test('sesión sin webapi_token usa userdata y el SteamID de la página de cuenta', async () => {
  const { c, fields, state, search } = page();
  fields.sid.value = '';
  fields.key.value = '';
  fields.fam.value = '';
  state.partial = {};
  state.accountHtml = `<a href="https://steamcommunity.com/profiles/${A}/">perfil</a>`;
  c.userdata = async () => { state.reads++; return { owned: ['2'], wish: ['4'] }; };
  let ownedCalls = 0;
  c.owned = async () => { ownedCalls++; return []; };
  const profile = await search();
  assert.equal(profile.auth, 'sesión de Steam (sin token)');
  assert.equal(profile.accountId, A);
  assert.deepEqual([...profile.ownedIds].sort(), ['2']);
  assert.equal(profile.wishIds.has('4'), true);
  assert.equal(fields.sid.value, A);
  assert.match(profile.famMsg, /Sesión de Steam detectada/);
  assert.equal(state.reads, 1);
  assert.equal(ownedCalls, 0);
});

test('sesión sin token importa la wishlist de userdata sin API key', async () => {
  const { c, fields, state } = page();
  fields.sid.value = '';
  fields.key.value = '';
  fields.fam.value = '';
  state.partial = {};
  state.accountHtml = `<a href="https://steamcommunity.com/profiles/${A}/">perfil</a>`;
  c.userdata = async () => ({ owned: ['2'], wish: ['4'] });
  c.hoverInfo = async () => ({ name: 'Juego' });
  let written = 0;
  c.addWatched = async rows => { written = rows.length; };
  c.refreshWish = async () => {};
  await c.importWishlist();
  assert.equal(written, 1);
  assert.match(state.message, /Importados 1 juegos/);
  assert.equal(state.posts.length, 0);
});

// La acción final pertenece a Steam. Ninguna variante de sesión debe habilitar escrituras.
test('7.5 · la extensión carece de rutas de escritura de wishlist y permiso de cookies', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.ok(!JSON.parse(read('manifest.json')).permissions.includes('cookies'));
  for (const file of ['app.js', 'app.html', 'background.js']) {
    assert.doesNotMatch(read(file), /(?:addto|removefrom)wishlist|toggleSteamWish|chrome\.cookies|data-sw=/i);
  }
});

test('7.5 · la ficha no hereda URLs externas, credenciales ni datos de cuenta', () => {
  const { c, state } = page();
  const link = c.steamWishLink({ id: '10', name: 'Juego', url: 'https://example.com/?key=ajena' });
  assert.match(link, /^<a class="swbtn"/);
  assert.match(link, /href="https:\/\/store\.steampowered\.com\/app\/10"/);
  assert.match(link, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(link, /example|ajena|sessionid|access_token|onclick|formaction/i);
  assert.equal(state.configs.length, 0);
});

test('7.5 · no genera enlaces de gestión para packs', () => {
  const { c } = page();
  assert.equal(c.steamWishLink({ id: '42', bundle: true }), '');
});

test('7.5 · identificadores incompletos, imprecisos o ajenos a Steam no generan enlaces', () => {
  const { c } = page();
  for (const id of ['', undefined, '0', '-1', '123?key=ajena', '1/2', '1.2', '1e3', '2'.repeat(20)])
    assert.equal(c.steamWishLink({ id }), '');
});

test('7.5 · se escapa el nombre del juego en el enlace de gestión', () => {
  const { c } = page();
  const html = c.steamWishLink({ id: '3', name: 'Juego "Especial" <oferta>' });
  assert.match(html, /Juego &quot;Especial&quot; &lt;oferta&gt;/);
  assert.doesNotMatch(html, /<oferta>/);
});

test('7.5 · abrir de nuevo la ficha no confirma ni guarda un cambio en Steam', async () => {
  const { c, state, search } = page();
  const profile = await search();
  const item = Object.freeze({ id: '4', wished: true, name: 'Juego' });
  const first = c.steamWishLink(item);
  state.active = B;
  assert.equal(c.steamWishLink(item), first);
  assert.deepEqual([...profile.wishIds], ['4']);
  assert.equal(state.posts.length, 0);
  assert.doesNotMatch(state.message, /añadido|quitado/);
});

for (const manual of [true, false]) test('7.5 · sesión verificada identifica deseados ' + (manual ? 'con clave' : 'sin clave'), async () => {
  const { fields, state, search, c } = page();
  if (!manual) fields.sid.value = fields.key.value = '';
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1', '2']);
  assert.ok(profile.wishIds.has('4'));
  for (const id of ['3', '4']) {
    const html = c.steamWishLink({ id, name: 'Juego', wished: profile.wishIds.has(id) });
    assert.ok(html.includes('https://store.steampowered.com/app/' + id + '"'));
    assert.ok(html.includes(id === '3' ? 'Gestionar wishlist en Steam' : 'En tu wishlist · Ver en Steam'));
  }
  assert.equal(state.posts.length, 0);
  assert.ok(state.configs.length >= 2 && state.configs.every(o => o.cache === 'no-store'));
});
