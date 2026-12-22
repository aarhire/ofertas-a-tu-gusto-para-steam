'use strict';
// Mide tiempos y memoria de los motores locales con catálogos sintéticos.
// Uso: node scripts/medir-rendimiento.cjs
const path = require('node:path');
const root = path.join(__dirname, '..');
const Gustos = require(path.join(root, 'gustos.js'));
const Ofertas = require(path.join(root, 'ofertas.js'));
const Filtros = require(path.join(root, 'filtros.js'));
const { optimizarPresupuesto, mejorOpcionIndividual } = require(path.join(root, 'optimizador.js'));

const TOTAL = 2000;
const ETIQUETAS = 40;
const seed = 7801;
let estado = seed >>> 0;
const rand = () => {
  estado = (estado * 1664525 + 1013904223) >>> 0;
  return estado / 4294967296;
};
const entero = (min, max) => min + Math.floor(rand() * (max - min + 1));
const etiqueta = i => 'Etiqueta ' + (i + 1);

const catalogo = Array.from({ length: TOTAL }, (_, i) => {
  const id = String(1000 + i);
  const price = entero(49, 2999) / 100;
  const originalCents = Math.round(price * 100) + entero(0, 3000);
  const tags = Array.from({ length: 8 }, (_, j) => etiqueta((i * 7 + j * 11) % ETIQUETAS));
  const list = [...new Set(tags)];
  return {
    id, name: 'Juego ' + id, price, currency: 'EUR', originalCents,
    offN: Math.min(90, Math.round((1 - price / (originalCents / 100)) * 100)),
    pct: entero(50, 100), votes: entero(50, 50000), quality: entero(20, 95),
    durationMinutes: entero(1, 6000), tagList: list, s: 0.35 + rand() * 0.6
  };
});
const biblioteca = catalogo.slice(0, 500).map((g, i) => ({
  appid: +g.id, name: g.name, playtime_forever: entero(0, 6000),
  playtime_2weeks: i < 40 ? entero(0, 600) : 0, rtime_last_played: 0
}));
const etiquetas = Object.fromEntries(catalogo.map(g => [g.id, g.tagList]));
const cacheGustos = Object.fromEntries(catalogo.slice(0, 500).map(g => [g.id, { tags: Object.fromEntries(g.tagList.map((t, j) => [t, 1 - j * 0.08])) }]));
const diccionario = Object.fromEntries(Array.from({ length: ETIQUETAS }, (_, i) => [etiqueta(i).toLowerCase(), { id: i + 1, name: etiqueta(i) }]));

function medir(nombre, fn) {
  const antes = process.hrtime.bigint();
  const heapAntes = process.memoryUsage().heapUsed;
  const resultado = fn();
  const ms = Number(process.hrtime.bigint() - antes) / 1e6;
  const mb = (process.memoryUsage().heapUsed - heapAntes) / 1048576;
  console.log(`${nombre.padEnd(38)} ${ms.toFixed(2).padStart(8)} ms  ${mb >= 0 ? '+' : ''}${mb.toFixed(1)} MB heap`);
  return resultado;
}

async function medirAsync(nombre, fn) {
  const antes = process.hrtime.bigint();
  const heapAntes = process.memoryUsage().heapUsed;
  const resultado = await fn();
  const ms = Number(process.hrtime.bigint() - antes) / 1e6;
  const mb = (process.memoryUsage().heapUsed - heapAntes) / 1048576;
  console.log(`${nombre.padEnd(38)} ${ms.toFixed(2).padStart(8)} ms  ${mb >= 0 ? '+' : ''}${mb.toFixed(1)} MB heap`);
  return resultado;
}

(async () => {
  console.log(`Rendimiento local · Node ${process.version} · catálogo sintético ${TOTAL} juegos y ${ETIQUETAS} etiquetas`);
  const sample = medir('Gustos.sample (500 juegos)', () => Gustos.sample(biblioteca, new Set(catalogo.slice(0, 20).map(g => g.id))));
  const learned = medir('Gustos.learn (perfil)', () => Gustos.learn(sample, cacheGustos));
  const model = Gustos.model(learned.p, {}, new Set());
  medir('Gustos.rate (2000 juegos)', () => catalogo.forEach(g => Gustos.rate({ ...g }, model)));
  medir('Filtros.details/enrich/match (2000)', () => catalogo.forEach(g => {
    const item = g.durationMinutes > 2000 ? { duration_minutes: g.durationMinutes } : {};
    const game = { ...g, features: Filtros.details(item) };
    Filtros.enrich(game, game.features);
    Filtros.match(game, [['duration', '1200'], ['deck', 'playable']], Date.now());
  }));
  medir('Ofertas.evaluate (2000)', () => catalogo.forEach(g => Ofertas.evaluate(g, null, 'ES', 'EUR')));
  for (const objetivo of ['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion']) {
    medir(`Optimizador · ${objetivo}`, () => optimizarPresupuesto(catalogo, 50, { objetivo, moneda: 'EUR' }));
  }
  medir('Mejor opción individual', () => mejorOpcionIndividual(catalogo, 50, { objetivo: 'afinidad', moneda: 'EUR' }));
  await medirAsync('Gustos.bulk (2000 ids, 4 workers)', async () => {
    const ids = catalogo.slice(0, 2000).map(g => g.id);
    return Gustos.bulk(ids, diccionario, 'ES', async url => {
      const input = JSON.parse(new URL(url).searchParams.get('input_json'));
      return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: (etiquetas[appid] || []).map(t => diccionario[t.toLowerCase()]?.id).filter(Boolean) })) } };
    });
  });
  console.log(`Memoria actual: ${Math.round(process.memoryUsage().heapUsed / 1048576)} MB heap · ${Math.round(process.memoryUsage().rss / 1048576)} MB RSS`);
})();
