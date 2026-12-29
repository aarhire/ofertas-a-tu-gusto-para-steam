'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Ofertas = require('../ofertas.js');
const Filtros = require('../filtros.js');
const { optimizarPresupuesto } = require('../optimizador.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js'), background = read('background.js');
const parseWorker = vm.runInNewContext(background.slice(background.indexOf('const decode ='),
  background.indexOf('async function fetchRows')) + '\nparseRows', { Ofertas });
function parsePage(cc, dataset, textContent, discount) {
  const row = {
    dataset: { dsAppid: '8' },
    querySelector(selector) {
      if (selector === '[data-price-final]') return { dataset };
      if (selector === '.discount_final_price') return { textContent };
      if (selector === '.discount_pct' && discount) return { textContent: discount };
    }
  };
  class DOMParser {
    parseFromString() { return { querySelectorAll: () => [row] }; }
  }
  return vm.runInNewContext(app.slice(app.indexOf('function parseRows('), app.indexOf('let partialSearch')) +
    '\nparseRows("")', { cc, DOMParser, clean: s => s, Ofertas, Filtros });
}
const markup = (raw, label, attrs = '') => '<a class="search_result_row" data-ds-appid="8">' +
  '<div data-price-final="' + raw + '" ' + attrs + '><div class="discount_final_price">' + label + '</div></div></a>';

test('7.6 · interfaz y servicio coinciden en cinco regiones, sin atribuir $ a EE. UU.', () => {
  for (const [region, raw, label, price, currency] of [
    ['ES', '1799', '17,99€', 17.99, 'EUR'], ['GB', '1499', '£14.99', 14.99, 'GBP'],
    ['BR', '1674', 'R$16,74', 16.74, 'BRL'], ['MX', '29970', 'Mex$ 299.70', 299.70, 'MXN'],
    ['US', '1799', '$17.99', null, null], ['MX', '1799', '$17.99', null, null]
  ]) {
    const page = parsePage(region, { priceFinal: raw }, label);
    const worker = parseWorker(markup(raw, label), region);
    assert.equal(page.rejected + worker.rejected, 0);
    for (const row of [page.items[0], worker[0]]) {
      assert.equal(row.price, price);
      assert.equal(row.currency, currency);
      assert.equal(row.pendingCents, currency ? undefined : 1799);
    }
  }
});

test('7.6 · contradicciones de país, símbolo, código o importe no admiten confirmación posterior', () => {
  for (const [label, currency, country] of [
    ['$3.00', 'USD', 'MX'], ['$3.00', 'MXN', 'US'], ['US$3.00', 'MXN', 'MX'],
    ['R$3.00', 'MXN', 'MX'], ['$3.01', 'MXN', 'MX'], ['£3.00', 'MXN', 'MX']
  ]) {
    const page = parsePage('MX', { priceFinal: '300', currency, country }, label);
    const worker = parseWorker(markup('300', label, 'data-country="' + country + '" data-currency="' + currency + '"'), 'MX');
    assert.equal(worker.rawCount, 1);
    assert.equal(worker.rejected, 1);
    assert.equal(worker.length, 0);
    assert.equal(page.rejected, 1);
    assert.equal(page.items[0].pendingCents, undefined);
    assert.equal(page.items[0].price, null);
  }
  for (const raw of [null, '', '-1', '1.2', '1e2', '9007199254740992'])
    assert.equal(Ofertas.steamPrice('US', raw, '$1.00', ['USD']).price, null);
  assert.equal(Ofertas.steamPrice('US', '300', '$3.00', ['USD', 'MXN']).price, null);
  assert.equal(Ofertas.steamPrice('ES', '300', '3,00').price, null);
  assert.equal(Ofertas.steamPrice('MX', '300', '$3.00', ['MXN']).price, 3);
  assert.equal(Ofertas.steamPrice('US', '300', '$3.00', ['USD']).price, 3);
  assert.equal(Ofertas.steamPrice('ES', '0', '0,00€').price, 0);
  assert.equal(Ofertas.originalCents('300', '2,00€', 'EUR'), null);
  assert.equal(Ofertas.originalCents('300', '3,00€', 'EUR'), 300);
});

test('7.6 · cruce de etiquetas sin precio conserva solo el identificador de aplicación', () => {
  const rows = parseWorker(markup('', '') + '<a class="search_result_row" data-ds-bundleid="4"></a>', 'ES', true);
  assert.equal(rows.rawCount, 2);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0] }, { id: '8' });
});

test('7.6 · descuentos imposibles o contradictorios no suman calidad', () => {
  for (const [discount, text, expected] of [['45', '-44%', null], ['110', '-110%', null], ['0', '0%', 0], ['50', '-50%', 50]]) {
    const game = parsePage('ES', { priceFinal: '300', discount }, '3,00€', text).items[0];
    assert.equal(game.offN, expected);
    assert.equal(Ofertas.evaluate(game, null, 'ES', 'EUR').quality, expected);
  }
});

test('7.6 · historial y caché rechazan otra región con la misma moneda y precios heredados sin verificar', () => {
  const low = { price: { currency: 'EUR', amount: 1.99 }, country: 'FR' };
  assert.equal(Ofertas.history(low, 'ES', 'EUR'), null);
  assert.equal(Ofertas.history(low, 'FR', 'EUR').amountCents, 199);
  assert.equal(Ofertas.history(low, 'FR', 'GBP'), null);
  const cached = vm.runInNewContext(app.slice(app.indexOf('function cachedOffers('), app.indexOf('function updateCache(')) +
    '\ncachedOffers', { Ofertas, CACHE_MS: 1000 });
  const entry = { items: [{ price: 4, currency: 'EUR' }], region: 'ES', ceiling: 5, packs: false, t: 1 };
  const hit = () => cached([entry], 'ES', 4, false, 2);
  assert.equal(hit(), undefined);
  entry.pricesVerified = true;
  assert.equal(hit(), entry);
  entry.region = 'FR';
  assert.equal(hit(), undefined);
  entry.region = 'ES';
  entry.items[0].country = 'FR';
  assert.equal(hit(), undefined);
  entry.items[0].country = 'ES';
  entry.items[0].currency = 'USD';
  assert.equal(hit(), undefined);
});

test('7.6 · presupuesto decimal en euros excluye moneda desconocida e incompatible', () => {
  const games = [0.1, 0.2, 0.01, 0.01].map((price, i) => ({ id: i + 1, price, currency: ['EUR', 'EUR', undefined, 'USD'][i] }));
  const result = optimizarPresupuesto(games, 0.30, { objetivo: 'cantidad', moneda: 'EUR' });
  assert.equal(result.saldoCentimos, 0);
  assert.equal(result.totalCentimos, 30);
  assert.deepEqual(result.juegos.map(g => g.id).sort(), [1, 2]);
});
