'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { optimizarPresupuesto } = require('../optimizador.js');

// Nueva serie equivalente. El código y la semilla de la auditoría no se conservaron.
// El oráculo trabaja en enteros y compara las 512 cestas de cada catálogo.
test('7.5 · 500 catálogos de nueve juegos frente a enumeración exhaustiva en los seis objetivos', () => {
  let seed = 7501;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  const goals = ['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion'];
  for (let trial = 1; trial <= 500; trial++) {
    const budget = random(2501);
    const rows = Array.from({ length: 9 }, (_, i) => ({
      id: String(i + 1), cost: 1 + random(800), affinity: random(21) * 5,
      saving: random(31) * 10, tag: 'T' + random(5), quality: random(101), minutes: random(12) * 60
    }));
    const games = rows.map(r => Object.freeze({
      id: r.id, price: r.cost / 100, currency: 'EUR', s: r.affinity / 100,
      originalCents: r.cost + r.saving, tagList: [r.tag], quality: r.quality, durationMinutes: r.minutes
    }));
    function evaluate(indices) {
      const sum = key => indices.reduce((total, i) => total + rows[i][key], 0);
      return {
        cost: sum('cost'), afinidad: sum('affinity') / 100, ahorro: sum('saving'), cantidad: indices.length,
        variedad: new Set(indices.map(i => rows[i].tag)).size, calidad: sum('quality'), duracion: sum('minutes')
      };
    }
    const best = Object.fromEntries(goals.map(goal => [goal, evaluate([])]));
    for (let mask = 1; mask < 512; mask++) {
      const indices = [];
      for (let i = 0; i < 9; i++) if (mask & (1 << i)) indices.push(i);
      const basket = evaluate(indices);
      if (basket.cost > budget) continue;
      for (const goal of goals) {
        const prev = best[goal];
        if (basket[goal] > prev[goal] || (basket[goal] === prev[goal] && basket.cost < prev.cost))
          best[goal] = basket;
      }
    }
    for (const objetivo of goals) {
      const msg = 'Catálogo ' + trial + ', ' + objetivo;
      const result = optimizarPresupuesto(games, budget / 100, { objetivo, moneda: 'EUR' });
      const indices = result.juegos.map(game => games.indexOf(game));
      assert.ok(!indices.includes(-1), msg);
      assert.equal(new Set(indices).size, indices.length, msg);
      const actual = evaluate(indices);
      assert.equal(actual[objetivo], best[objetivo][objetivo], msg);
      assert.equal(actual.cost, best[objetivo].cost, msg);
      assert.equal(result.valorTotal, actual[objetivo], msg);
      assert.equal(result.totalCentimos, actual.cost, msg);
      assert.equal(result.saldoCentimos, budget - actual.cost, msg);
    }
  }
});
