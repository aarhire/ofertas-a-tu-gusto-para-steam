const test = require('node:test');
const assert = require('node:assert/strict');
const gustos = require('../gustos.js');

const game = (id, tagList, s = 0.5) => ({ id, tagList, s });
test('incorpora etiquetas obtenidas después de la búsqueda', () => {
  const g = game('2', []);
  const votes = gustos.vote({}, game('1', ['RPG']), 1);
  apply(votes, g);
  g.tagList.push('RPG');
  apply(votes, g);
  assert.equal(g.s, 0.53);
});
function apply(votes, ...games) {
  const weights = gustos.profile(votes);
  games.forEach(g => gustos.apply(g, votes, weights));
}

test('valoración positiva, cambio de signo y retirada sin acumular efectos', () => {
  const a = game('1', ['RPG', 'Terror']), b = game('2', ['RPG']), c = game('3', ['Otros']);
  let votes = gustos.vote({}, a, 1);
  apply(votes, a, b, c);
  assert.ok(a.s > b.s && b.s > c.s);
  assert.match(b.adjustment, /RPG/);
  const first = b.s;
  apply(JSON.parse(JSON.stringify(votes)), a, b, c);
  assert.equal(b.s, first);
  votes = gustos.vote(votes, a, -1);
  apply(votes, a, b, c);
  assert.ok(a.s < b.s && b.s < c.s);
  votes = gustos.vote(votes, a, -1);
  apply(votes, a, b, c);
  assert.deepEqual(votes, {});
  assert.equal(a.s, 0.5);
  assert.equal(b.s, 0.5);
  assert.equal(b.adjustment, '');
});

test('los votos opuestos se compensan y los porcentajes quedan acotados', () => {
  const a = game('1', ['RPG'], 0.95), b = game('2', ['RPG'], 0.01), c = game('3', ['RPG']);
  const votes = gustos.vote(gustos.vote({}, a, 1), b, -1);
  apply(votes, a, b, c);
  assert.deepEqual([a.s, b.s, c.s], [1, 0, 0.5]);
});
