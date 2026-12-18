const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { optimizarPresupuesto: optimizar } = require('../optimizador.js');
const fila = (id, price, s, extra) => ({ id, price, s, ...extra });

test('elige una combinación superior al juego más afín y respeta céntimos', () => {
  const filas = Object.freeze([
    fila('1', 0.3, 0.9), fila('2', 0.1, 0.65), fila('3', 0.2, 0.6)
  ].map(Object.freeze));
  assert.deepEqual(optimizar(filas, 0.1 + 0.2), {
    juegos: filas.slice(1), totalCentimos: 30, afinidadTotal: 1.25
  });
  assert.equal(optimizar(filas, 0.29).totalCentimos, 10);
});

test('excluye packs, poseídos incluso duplicados, filas inválidas y juegos repetidos', () => {
  const juegos = [
    fila(1, 2, 0.8), fila('1', 1, 0.8), fila(2, 1, 1, { bundle: true }),
    fila(3, 1, 1), fila('3', 1, 1, { owned: true }),
    fila(4, 1, 1, { badge: 'En tu biblioteca' }), fila(4, 2, 1),
    fila(5, 0, 1), fila(6, 1.001, 1), fila(7, 1, -1), fila('b8', 1, 1), null
  ];
  assert.deepEqual(optimizar(juegos, 20).juegos, [juegos[1]]);
});

test('prioriza gastar menos y desempata por identificador estable', () => {
  const juegos = [fila(3, 4, 0.8), fila(2, 3, 0.8), fila(1, 3, 0.8)];
  assert.equal(optimizar(juegos, 5).juegos[0].id, 1);
  assert.equal(optimizar(juegos.reverse(), 5).juegos[0].id, 1);
});

test('rechaza presupuestos inválidos y limita trabajo antes de reservar memoria', () => {
  for (const p of [-1, 0.123, Infinity, NaN, '10']) assert.throws(() => optimizar([], p), RangeError);
  assert.deepEqual(optimizar([fila(1, 1, 1)], 0).juegos, []);
  assert.throws(() => optimizar([fila(1, 9999.99, 1), fila(2, 9999.98, 1)], 10000), RangeError);
  assert.throws(() => optimizar(Array(20001), 20), RangeError);
});

test('coincide con la enumeración exhaustiva en 100 casos pequeños reproducibles', () => {
  let semilla = 17;
  const siguiente = n => (semilla = semilla * 48271 % 2147483647) % n;
  for (let t = 0; t < 100; t++) {
    const precios = Array.from({ length: 8 }, () => siguiente(60) + 1);
    const puntos = precios.map(() => siguiente(100) + 1);
    const juegos = precios.map((p, i) => fila(i + 1, p / 100, puntos[i] / 100));
    const limite = siguiente(250);
    let mejor = 0, coste = 0;
    for (let mascara = 0; mascara < 256; mascara++) {
      let total = 0, suma = 0;
      for (let i = 0; i < juegos.length; i++) {
        if (mascara & (1 << i)) { total += precios[i]; suma += puntos[i]; }
      }
      if (total <= limite && (suma > mejor || (suma === mejor && total < coste))) {
        mejor = suma;
        coste = total;
      }
    }
    const r = optimizar(juegos, limite / 100);
    assert.equal(r.totalCentimos, coste);
    assert.equal(r.afinidadTotal, mejor / 100);
    assert.equal(new Set(r.juegos).size, r.juegos.length);
  }
});

test('se carga como script clásico de extensión sin CommonJS', () => {
  const contexto = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../optimizador.js'), 'utf8'), contexto);
  assert.equal(contexto.optimizarPresupuesto([fila(1, 3.99, 0.9)], 4).totalCentimos, 399);
});
