const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// Dos contextos VM, una sola zona local y una cola por nombre de Web Lock.
function browser() {
  const state = { key: 'ficticia', itad: 'ejemplo', max: '10' };
  const listeners = [], writes = [], queues = new Map();
  const locks = { request(name, fn) {
    const result = (queues.get(name) || Promise.resolve()).then(fn);
    queues.set(name, result.catch(() => {}));
    return result;
  } };
  const storage = {
    onChanged: { addListener(fn) { listeners.push(fn); } },
    local: {
      get(keys, cb) {
        cb(structuredClone(Object.fromEntries([].concat(keys).filter(k => k in state).map(k => [k, state[k]]))));
      },
      async set(data, cb) {
        const changes = {};
        for (const [k, value] of Object.entries(structuredClone(data))) {
          changes[k] = { oldValue: state[k], newValue: value };
          state[k] = value;
        }
        writes.push(Object.keys(data));
        if (writes.length > 50) throw Error('Bucle de sincronización');
        for (const fn of listeners) fn(structuredClone(changes), 'local');
        cb?.();
      }
    }
  };
  async function tab() {
    const nodes = {};
    for (const [, id] of read('app.html').matchAll(/\bid="([^"]+)"/g)) {
      nodes[id] = { id, value: '', style: {}, dataset: {}, handlers: {},
        classList: { toggle() {}, contains() { return false; } },
        addEventListener(type, fn) { this.handlers[type] = fn; },
        setAttribute() {}, removeAttribute() {}, querySelectorAll: () => [], focus() {} };
    }
    const ctx = vm.createContext({ navigator: { locks }, window: { addEventListener() {}, fetch() { throw Error('Sin red'); } },
      chrome: { storage, runtime: { getManifest: () => ({}), sendMessage: async () => ({}) } },
      document: { getElementById: id => nodes[id], addEventListener() {} } });
    const run = script => vm.runInContext(script, ctx);
    for (const [, file] of read('app.html').matchAll(/<script src="([^"]+)"/g)) await run(read(file));
    return { nodes, run, ctx, input(k, value) { nodes[k].value = value; return nodes[k].handlers.input(); },
      watch(id) { return nodes.list.onclick({ target: { closest: s => s === '.wbtn' && { dataset: { id, name: 'Juego ' + id, img: '' } } } }); } };
  }
  return { tab, state, writes };
}

test('7.5 · borrar claves, editar presupuesto desde otra pestaña y reabrir sin restaurar secretos', async () => {
  const { tab, state, writes } = browser();
  const a = await tab(), b = await tab();
  await a.input('key', '');
  await a.input('itad', '');
  await b.input('max', '20,25');
  assert.equal(state.key, '');
  assert.equal(state.itad, '');
  assert.equal(a.nodes.max.value, '20,25');
  assert.equal(b.nodes.key.value, '');
  assert.deepEqual(writes, [['key'], ['itad'], ['max']]);
  const reopened = await tab();
  assert.equal(reopened.nodes.max.value, '20,25');
  assert.equal(reopened.nodes.itad.value, '');
});

test('7.5 · vigilancia concurrente, alta repetida y eliminación frente a edición obsoleta', async () => {
  const { tab, state } = browser();
  const a = await tab(), b = await tab();
  await Promise.all([a.watch('1'), b.watch('2'), b.watch('1')]);
  assert.deepEqual(state.wish.map(w => w.id), ['1', '2']);
  const target = { classList: { contains: () => true }, dataset: { id: '1' }, value: '12' };
  await Promise.all([a.nodes.wish.onclick({ target }), b.nodes.wish.onchange({ target })]);
  assert.deepEqual(state.wish.map(w => w.id), ['2']);
  for (const t of [a, b]) assert.equal(t.run('wish.map(w=>w.id).join()'), '2');
});

test('7.5 · preferencias y votos concurrentes se combinan sin bucles', async () => {
  const { tab, state, writes } = browser();
  const a = await tab(), b = await tab();
  a.nodes.onlineCoop.value = 'yes';
  b.nodes.multi.value = 'yes';
  a.nodes.alertOn.checked = true;
  b.nodes.alertAff.value = '90';
  await Promise.all([a.nodes.onlineCoop.onchange(), b.nodes.multi.onchange(),
    a.nodes.alertOn.onchange(), b.nodes.alertAff.onchange(),
    a.ctx.saveVotes(v => ({ ...v, 1: { sign: 1, tags: [] } })),
    b.ctx.saveVotes(v => ({ ...v, 2: { sign: -1, tags: [] } }))]);
  assert.deepEqual(state.features, { onlineCoop: 'yes', multi: 'yes' });
  assert.deepEqual(state.alert, { on: true, aff: 90 });
  assert.equal(a.nodes.multi.value, 'yes');
  assert.equal(b.nodes.alertOn.checked, true);
  for (const t of [a, b]) assert.equal(t.run('Object.keys(votes).join()'), '1,2');
  assert.equal(writes.length, 6);
});

test('7.5 · una edición de perfil en espera no pisa cambios de otra pestaña', async () => {
  const { tab, state } = browser();
  const a = await tab(), b = await tab();
  const edit = (t, name) => t.run(`changeProfile({ active: 0, items: [defaults("${name}")] })`);
  await Promise.all([edit(a, 'Primero'), edit(b, 'Segundo')]);
  assert.equal(state.profiles.items[0].name, 'Primero');
  assert.match(b.nodes.profileStatus.textContent, /otra pestaña/);
});

test('7.5 · otra pestaña recibe vigilancia antigua sin país con la región importada', async () => {
  const { tab } = browser();
  const a = await tab(), b = await tab();
  await a.ctx.chrome.storage.local.set({ cc: 'GB', wish: [{ id: '1', name: 'Juego', target: 10 }] });
  assert.equal(b.run('wish[0].cc'), 'GB');
});

test('7.5 · conservar un borrador local sin sobrescribir el perfil remoto', async () => {
  const { tab, state } = browser();
  const a = await tab(), b = await tab();
  a.nodes.profileName.value = 'En edición';
  await b.run('changeProfile({active:0, items:[defaults("Perfil B")]})');
  assert.equal(a.nodes.profileName.value, 'En edición');
  assert.match(a.nodes.profileStatus.textContent, /borrador/);
  await a.nodes.saveProfile.onclick();
  assert.equal(state.profiles.items[0].name, 'Perfil B');
});
