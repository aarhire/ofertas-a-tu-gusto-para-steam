'use strict';

/**
 * Mochila 0/1 para filas de ofertas de app.js, en una sola moneda.
 * price y presupuesto se expresan en unidades, con hasta dos decimales.
 * Con { objetivo, moneda } devuelve saldoCentimos y valorTotal en las unidades
 * del criterio (afinidad 0..1 por juego, céntimos, juegos, etiquetas, puntos
 * o minutos). Sin opciones conserva el contrato original de afinidad.
 * A igualdad de valor minimiza el gasto.
 * Devuelve referencias a las filas seleccionadas, sin modificarlas.
 */
function optimizarPresupuesto(juegos, presupuesto, opciones) {
  const { objetivo = 'afinidad', moneda } = opciones ?? {};
  if (!['afinidad', 'ahorro', 'cantidad', 'variedad', 'calidad', 'duracion'].includes(objetivo))
    throw new RangeError('Criterio de presupuesto no válido.');
  const escala = 1e9;
  function centimos(valor) {
    if (!Number.isFinite(valor) || valor < 0 || valor > 1e9) return null;
    const n = Math.round(valor * 100);
    return Math.abs(valor * 100 - n) <= Number.EPSILON * n * 2 ? n : null;
  }
  const limite = centimos(presupuesto);
  if (limite === null) throw new RangeError('Presupuesto no válido. Usa como máximo dos decimales.');
  if (!Array.isArray(juegos)) throw new TypeError('Se esperaba una lista de juegos.');
  if (!limite || !juegos.length) return resultado([]);
  if (juegos.length > 20000) throw new RangeError('Reduce la lista a 20 000 ofertas o menos.');

  function valor(juego, precio) {
    switch (objetivo) {
      case 'afinidad':
        return !juego.noData && Number.isFinite(juego.s) && juego.s > 0 && juego.s <= 1
          ? Math.round(juego.s * escala) : 0;
      case 'ahorro':
        // orig se estima a partir de un porcentaje redondeado. Solo vale el precio observado.
        return Number.isSafeInteger(juego.originalCents) && juego.originalCents <= 1e11
          ? juego.originalCents - precio : 0;
      case 'cantidad': return 1;
      case 'variedad': return Array.isArray(juego.tagList) && typeof juego.tagList[0] === 'string' &&
        juego.tagList[0].trim() ? 1 : 0;
      case 'calidad': return Number.isInteger(juego.quality) && juego.quality <= 100 ? juego.quality : 0;
      case 'duracion':
        return Number.isSafeInteger(juego.durationMinutes) && juego.durationMinutes <= 1e11
          ? juego.durationMinutes : 0;
    }
  }
  function resultado(seleccion) {
    const juegos = seleccion.map(f => f.juego);
    const totalCentimos = seleccion.reduce((s, f) => s + f.precio, 0);
    const puntos = seleccion.reduce((s, f) => s + f.puntos, 0);
    const valorTotal = objetivo === 'afinidad' ? puntos / escala : puntos;
    if (!opciones) return { juegos, totalCentimos, afinidadTotal: valorTotal };
    return { juegos, totalCentimos, saldoCentimos: limite - totalCentimos, valorTotal };
  }

  const excluidos = new Set(), ofertas = new Map();
  let divisa = moneda;
  for (const juego of juegos) {
    if (!juego || juego.bundle || !['string', 'number'].includes(typeof juego.id) ||
        !/^[1-9]\d*$/.test(String(juego.id))) continue;
    const id = String(juego.id);
    if (juego.owned || juego.badge === 'En tu biblioteca') {
      excluidos.add(id);
      ofertas.delete(id);
      continue;
    }
    if (excluidos.has(id) || juego.pending || juego.available === false) continue;
    if (moneda && juego.currency !== moneda) continue;
    const precio = centimos(juego.price);
    if (!precio || precio > limite) continue;
    const puntos = valor(juego, precio);
    if (!(puntos > 0)) continue;
    if (juego.currency) {
      divisa ??= juego.currency;
      if (juego.currency !== divisa) {
        if (!moneda) throw new RangeError('Selecciona una sola moneda para el presupuesto.');
        continue;
      }
    }
    const anterior = ofertas.get(id);
    // Una misma app puede aparecer varias veces. Usar su mejor precio disponible.
    if (!anterior || precio < anterior.precio || (precio === anterior.precio && puntos > anterior.puntos)) {
      ofertas.set(id, { juego, precio, puntos, id });
    }
  }
  const filas = [...ofertas.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // Con valor unitario, los más baratos dan el máximo número al menor coste.
  // Para variedad basta el más barato de cada primera etiqueta disponible.
  if (objetivo === 'cantidad' || objetivo === 'variedad') {
    const seleccion = [], etiquetas = new Set();
    let saldo = limite;
    for (const fila of filas.sort((a, b) => a.precio - b.precio)) {
      if (fila.precio > saldo) break;
      if (objetivo === 'variedad') {
        const etiqueta = fila.juego.tagList[0].trim().toLowerCase();
        if (etiquetas.has(etiqueta)) continue;
        etiquetas.add(etiqueta);
      }
      seleccion.push(fila);
      saldo -= fila.precio;
    }
    return resultado(seleccion);
  }
  if (filas.reduce((s, f) => s + f.precio, 0) <= limite) return resultado(filas);

  // Dividir por el máximo común divisor reduce la tabla sin perder precisión.
  function mcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
  }
  const unidad = filas.reduce((d, f) => mcd(d, f.precio), 0);
  const ancho = Math.floor(limite / unidad) + 1;
  const celdas = ancho * filas.length;
  if (ancho > 1000000 || celdas > 25000000) {
    throw new RangeError('Demasiadas combinaciones. Reduce el presupuesto o aplica más filtros.');
  }
  // Gasto exacto por columna y un bit por decisión para reconstruir la cesta.
  const mejor = new Float64Array(ancho).fill(-1);
  const elegidas = new Uint8Array(Math.ceil(celdas / 8));
  mejor[0] = 0;
  for (let i = 0; i < filas.length; i++) {
    const coste = filas[i].precio / unidad;
    for (let j = ancho - 1; j >= coste; j--) {
      if (mejor[j - coste] < 0) continue;
      const suma = mejor[j - coste] + filas[i].puntos;
      if (suma <= mejor[j]) continue;
      mejor[j] = suma;
      const bit = i * ancho + j;
      elegidas[bit >> 3] |= 1 << (bit & 7);
    }
  }
  let gasto = 0;
  for (let j = 1; j < ancho; j++) if (mejor[j] > mejor[gasto]) gasto = j;
  const seleccion = [];
  for (let i = filas.length - 1; i >= 0 && gasto; i--) {
    const bit = i * ancho + gasto;
    if (!(elegidas[bit >> 3] & (1 << (bit & 7)))) continue;
    seleccion.push(filas[i]);
    gasto -= filas[i].precio / unidad;
  }
  return resultado(seleccion.reverse());
}

if (typeof module !== 'undefined' && module.exports) module.exports = { optimizarPresupuesto };
