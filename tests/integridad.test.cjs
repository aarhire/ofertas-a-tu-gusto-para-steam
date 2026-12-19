const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');

async function page() {
  const state = { key: 'local', itad: 'local', max: '20' };
  const nodes = Object.fromEntries(Array.from(read('app.html').matchAll(/\bid="([^"]+)"/g), m =>
    [m[1], { value: '', checked: false, style: {}, classList: { toggle() {} }, addEventListener() {} }]));
  const runtime = { getManifest: () => ({}), sendMessage: async () => ({}) };
  let failure, reloads = 0, download;
  const fail = cb => {
    runtime.lastError = { message: 'QUOTA_BYTES secreto' };
    cb();
    delete runtime.lastError;
  };
  const local = {
    get(keys, cb) {
      if (failure === 'get') return fail(cb);
      cb(structuredClone(Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]]))));
    },
    set(data, cb) {
      if (failure === 'set') return fail(cb);
      Object.assign(state, structuredClone(data));
      cb?.();
    }
  };
  const ctx = vm.createContext({
    TextEncoder, Blob, prompt: () => 'Mi búsqueda', setTimeout() {}, URL: { createObjectURL(blob) { download = blob; } },
    chrome: { storage: { local }, runtime }, location: { reload() { reloads++; } },
    window: { fetch() {}, addEventListener() {} },
    document: { addEventListener() {}, getElementById: id => nodes[id], createElement: () => ({ click() {} }) }
  });
  await vm.runInContext(read('app.js'), ctx);
  return {
    state, nodes, ctx, store: vm.runInContext('store', ctx),
    fail: op => { failure = op; }, reloads: () => reloads,
    restore: text => nodes.impfile.onchange({ target: { files: [{ text: async () => text }] } }),
    export: async () => { await nodes.bexp.onclick(); return download?.text(); }
  };
}

test('7.5 · errores de lectura y cuota rechazan y permiten reintentar sin exponer detalles', async () => {
  const p = await page();
  for (const op of ['get', 'set']) {
    p.fail(op);
    await assert.rejects(p.store[op](op === 'get' ? 'max' : { max: '5' }), /No se pudo/);
    assert.doesNotMatch(p.nodes.status.textContent, /secreto/);
    assert.equal(p.state.max, '20');
  }
  p.fail(null);
  await p.store.set({ max: '10' });
  assert.equal((await p.store.get('max')).max, '10');
});

test('7.5 · el estado solo confirma una búsqueda cuando el navegador la guarda', async () => {
  const p = await page();
  p.fail('set');
  try { await p.nodes.ssave.onclick(); }
  catch (error) { assert.match(error.message, /No se pudo guardar/); }
  assert.equal(p.state.saved, undefined);
  assert.match(p.nodes.status.textContent, /No se pudo guardar/);
  p.fail(null);
  await p.nodes.ssave.onclick();
  assert.equal(p.state.saved.length, 1);
  assert.match(p.nodes.status.textContent, /guardada/);
});

test('7.5 · los porcentajes inválidos no dejan búsquedas y avisos imposibles de exportar', async () => {
  const p = await page();
  p.nodes.minOff.value = '101';
  await p.nodes.ssave.onclick();
  assert.equal(p.state.saved, undefined);
  p.nodes.alertAff.value = '-2';
  await p.nodes.alertAff.onchange();
  assert.equal(p.state.alert, undefined);
  p.nodes.minOff.value = '10';
  await p.nodes.ssave.onclick();
  assert.equal(JSON.parse(await p.export()).saved[0].minOff, '10');
});

test('7.5 · exportación interrumpida por fallo de lectura o datos corruptos', async () => {
  const p = await page();
  p.fail('get');
  assert.equal(await p.export(), undefined);
  assert.match(p.nodes.status.textContent, /No se pudo leer/);
  p.fail(null);
  p.state.saved = [{ name: 'secreto', features: null }];
  assert.equal(await p.export(), undefined);
  assert.match(p.nodes.status.textContent, /No se pudo exportar/);
  assert.doesNotMatch(p.nodes.status.textContent, /secreto/);
});

test('7.5 · importación incompleta o corrupta no sobrescribe ajustes ni recarga', async () => {
  const p = await page();
  const before = structuredClone(p.state);
  const invalid = [null, [], {}, { key: 'secreto' }, ...[
    { saved: [{ name: 'Mal', minOff: 101 }] }, { alert: { on: true, aff: -1 } },
    { hidden: ['abc'] }, { sid: 123 }, { fam: 'abc' }, { psize: [20] },
    { minPress: '101' }, { max: '12abc' }, { yFrom: 'ayer' }, { wish: [{}] },
    { saved: [{ name: 'Mal', kind: 'inexistente' }] }, { minUser: false }
  ].map(data => ({ cc: 'GB', ...data }))];
  for (const text of ['{secreto', ...invalid.map(data => JSON.stringify(data))]) {
    await p.restore(text);
    assert.deepEqual(p.state, before, text);
    assert.equal(p.reloads(), 0);
    assert.doesNotMatch(p.nodes.status.textContent, /secreto/);
  }
  p.fail('set');
  await p.restore('{"max":"10","cc":"GB"}');
  assert.deepEqual(p.state, before);
  assert.equal(p.reloads(), 0);
  assert.match(p.nodes.status.textContent, /guardar/);
});

test('7.5 · copias antiguas y ciclo de exportación sin credenciales anidadas', async () => {
  const p = await page();
  const data = {
    key: 'secreto', itad: 'secreto', desconocido: 'secreto', cc: 'GB', max: '9,50',
    saved: [{ name: 'Anterior', key: 'secreto' }], alert: { on: true, aff: 80, token: 'secreto' },
    wish: [{ name: 'Juego', id: '2', target: 3, cookie: 'secreto', img: 'secreto' }]
  };
  await p.restore(JSON.stringify(data));
  assert.equal(p.reloads(), 1);
  assert.equal(p.state.key, 'local');
  assert.equal(p.state.itad, 'local');
  assert.doesNotMatch(JSON.stringify(p.state), /secreto/);
  p.state.saved[0].key = 'secreto';
  const text = await p.export();
  assert.doesNotMatch(text, /secreto|local/);
  p.state.max = '20';
  await p.restore(text);
  assert.equal(p.state.max, '9,50');
  assert.equal(p.reloads(), 2);
  assert.deepEqual(p.state.saved, [{ name: 'Anterior' }]);
});
