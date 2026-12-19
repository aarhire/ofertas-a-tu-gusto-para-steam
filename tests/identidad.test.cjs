const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const A = '1'.repeat(17), B = '2'.repeat(17);

function page() {
  const fields = { sid: { value: A }, key: { value: 'simulada' }, fam: { value: '' } };
  const state = { active: A, posts: [], cookie: 'simulada', configs: [], reads: 0 };
  const listeners = new Set();
  state.listeners = listeners;
  state.rotate = () => listeners.forEach(fn => fn({ cookie: { name: 'sessionid', domain: '.steampowered.com' } }));
  const c = vm.createContext({
    window: { fetch() {}, addEventListener() {} }, URLSearchParams, Gustos: require('../gustos.js'),
    document: { getElementById: id => fields[id] ||= { value: '', style: {} }, addEventListener() {} },
    chrome: { cookies: {
      get: async () => ({ value: state.cookie }),
      onChanged: { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn) }
    } },
    async fetch(url, opts) {
      if (url.includes('ajaxgetasyncconfig')) {
        state.configs.push(opts);
        state.onVerify?.();
        if (state.offline) throw Error('fallo privado');
        const data = state.partial ?? { steamid: state.active, webapi_token: 'simulado' };
        return { ok: !state.rejected, json: async () => ({ data }), text: async () => JSON.stringify({ data }) };
      }
      if (opts?.method === 'POST') {
        state.posts.push(url);
        state.onPost?.();
        return { ok: true, json: async () => ({ success: state.success ?? true }) };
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
  return { c, fields, state, search, readSession, toggle: () => c.toggleSteamWish('3', {}) };
}

test('7.5 · una lectura incompleta no acredita una wishlist vacía', async () => {
  const { c, readSession, search, toggle, state } = page();
  const fetch = c.fetch;
  c.userdata = readSession;
  for (const data of [{}, { rgOwnedApps: [] }, null]) {
    c.fetch = async (url, opts) => url.includes('userdata') ?
      { ok: true, json: async () => data, text: async () => JSON.stringify(data) } : fetch(url, opts);
    await search();
    await toggle();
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
  const { c, state, search, toggle } = page();
  state.active = B;
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1']);
  assert.equal(profile.wishIds.size, 0);
  await toggle();
  await c.importWishlist();
  assert.equal(state.reads, 0);
  assert.equal(state.posts.length, 0);
});

for (const [label, change] of [
  ['sesión cambiada', s => s.active = B],
  ['sesión cerrada', s => s.cookie = ''],
  ['identidad ausente', s => s.active = null],
  ['token ausente', s => s.partial = { steamid: A }],
  ['identificador numérico impreciso', s => s.active = Number(A)],
  ['respuesta rechazada', s => s.rejected = true],
  ['error de red', s => s.offline = true],
  ['cuenta configurada modificada', (_, f) => f.sid.value = B]
]) test('7.5 · bloqueo de escritura por ' + label, async () => {
  const { state, search, toggle, fields } = page();
  await search();
  change(state, fields);
  await toggle();
  assert.equal(state.posts.length, 0);
  assert.match(state.message, /sesión|cuenta/);
  assert.doesNotMatch(state.message, /privado|simulad|\d{17}/);
});

test('7.5 · cambios durante la lectura descartan datos de tienda', async () => {
  const { state, search } = page();
  state.onRead = () => state.active = B;
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1']);
  assert.equal(profile.wishIds.size, 0);
});

test('7.5 · sin contexto no se escribe y un cambio durante el POST deja resultado incierto', async () => {
  const { state, search, toggle } = page();
  await toggle();
  assert.equal(state.posts.length, 0);
  const profile = await search();
  state.onPost = () => state.active = B;
  await toggle();
  assert.equal(state.posts.length, 1);
  assert.equal(profile.wishIds.has('3'), false);
  assert.match(state.message, /comprueba/i);
});

for (const transient of [true, false]) test('7.5 · rotación de sessionid durante la verificación ' +
  (transient ? 'con retorno al valor inicial' : 'sin evento'), async () => {
  const { state, search, toggle } = page();
  await search();
  state.onVerify = () => { if (transient) state.rotate(); else state.cookie = 'otra'; };
  await toggle();
  assert.equal(state.posts.length, 0);
  assert.equal(state.listeners.size, 0);
  assert.match(state.message, /sesión/);
});

test('7.5 · rotación durante el envío invalida el contexto incluso si vuelve la misma cuenta', async () => {
  const { state, search, toggle } = page();
  const profile = await search();
  state.onPost = state.rotate;
  await toggle();
  assert.match(state.message, /Comprueba/);
  assert.equal(profile.wishIds.has('3'), false);
  await toggle();
  assert.equal(state.posts.length, 1);
  assert.equal(state.listeners.size, 0);
});

test('7.5 · dos acciones solapadas en la misma ficha no duplican el envío', async () => {
  const { state, search, toggle } = page();
  await search();
  await Promise.all([toggle(), toggle()]);
  assert.equal(state.posts.length, 1);
  assert.equal(state.listeners.size, 0);
});

test('7.5 · una respuesta ambigua no confirma el envío ni permite repetirlo con el mismo contexto', async () => {
  for (const success of ['false', '0', {}, 2, false]) {
    const { state, search, toggle } = page();
    const profile = await search();
    state.success = success;
    await toggle();
    assert.match(state.message, /Comprueba/);
    assert.equal(profile.wishIds.has('3'), false);
    await toggle();
    assert.equal(state.posts.length, 1);
    assert.equal(state.listeners.size, 0);
  }
});

for (const manual of [true, false]) test('7.5 · sesión verificada permite añadir y quitar ' + (manual ? 'con clave' : 'sin clave'), async () => {
  const { fields, state, search, toggle } = page();
  if (!manual) fields.sid.value = fields.key.value = '';
  const profile = await search();
  assert.deepEqual([...profile.ownedIds], ['1', '2']);
  assert.ok(profile.wishIds.has('4'));
  state.success = manual ? true : 1;
  await toggle();
  assert.ok(profile.wishIds.has('3'));
  await toggle();
  assert.equal(profile.wishIds.has('3'), false);
  assert.match(state.posts[0], /addtowishlist$/);
  assert.match(state.posts[1], /removefromwishlist$/);
  assert.ok(state.configs.length >= 6 && state.configs.every(o => o.cache === 'no-store'));
});
