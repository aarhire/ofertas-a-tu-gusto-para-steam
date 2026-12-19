const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');

test('combinación de todas las páginas, filtros, votos, presupuesto y búsqueda manual', async () => {
  const html = read('app.html');
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) =>
    [id, { value: '', style: {}, classList: { toggle() {} }, addEventListener(event, fn) {
      const previous = this[event];
      this[event] = () => { previous?.(); fn(); };
    } }]));
  const ctx = vm.createContext({
    window: { fetch() {}, addEventListener() {} },
    document: { getElementById: id => nodes[id], addEventListener() {} },
    chrome: {
      storage: { local: { get(k, cb) { cb({}); }, async set() {} } },
      runtime: { getManifest: () => ({}), sendMessage: async () => ({}) }
    }
  });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  nodes.max.value = '10,00';
  run(`PAGE = 1; searchBudget = 10;
    done = [
      { id: '1', name: 'Primero', currency: 'EUR', price: 9.99, s: .9, tagList: ['RPG'] },
      { id: '2', name: '<Otro>', currency: 'EUR', price: 9.50, s: .85, tagList: ['Indie'] }
    ];`);
  nodes.budgetPanel.open = true;
  nodes.budgetPanel.ontoggle();
  assert.match(nodes.budgetResult.innerHTML, /app\/1"/);
  assert.match(nodes.budgetResult.innerHTML, /9,99.*Saldo 0,01/);
  await run('saveVotes(Gustos.vote({}, done[1], 1))');
  assert.match(nodes.budgetResult.innerHTML, /&lt;Otro&gt;/);
  assert.match(nodes.budgetResult.innerHTML, /Saldo 0,50/);
  run("sel = ['RPG']; view()");
  assert.match(nodes.budgetResult.innerHTML, /Primero/);
  nodes.max.value = '8';
  nodes.max.input();
  assert.match(nodes.budgetResult.textContent, /Ningún juego/);
  nodes.max.value = '11';
  nodes.max.input();
  assert.match(nodes.budgetResult.textContent, /Vuelve a buscar/);
  nodes.max.value = '1,123';
  nodes.max.input();
  assert.match(nodes.budgetResult.textContent, /dos decimales/);
  run("mode = 'manual'; view()");
  assert.equal(nodes.budgetPanel.hidden, true);
  let stored = { votes: { 3: { sign: 1, tags: ['Estrategia'] } } };
  ctx.chrome.storage.local.get = (_, cb) => cb(structuredClone(stored));
  ctx.chrome.storage.local.set = async data => { stored = structuredClone(data); };
  await run('saveVotes(current => Gustos.vote(current, done[0], -1))');
  assert.equal(stored.votes[3].sign, 1, 'se conserva el voto de otra pestaña');
  assert.equal(stored.votes[1].sign, -1);
});
