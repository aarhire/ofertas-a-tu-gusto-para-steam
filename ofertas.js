// Las monedas admitidas por la extensión tienen dos decimales.
const Ofertas = (() => {
  function cents(amount) {
    if (!Number.isFinite(amount) || amount < 0) return null;
    const value = Math.round(amount * 100);
    return Number.isSafeInteger(value) && value / 100 === amount ? value : null;
  }

  function currentCents(game, currency) {
    return game.currency && game.currency !== currency ? null : cents(game.price);
  }

  // El símbolo $ por sí solo no distingue EE. UU. de México.
  function matchesCurrency(label, currency) {
    if (!label) return true;
    const code = label.match(/(?:^|[^A-Z])([A-Z]{3})(?![A-Z$])/)?.[1];
    if (code && code !== currency) return false;
    if (label.includes('€')) return currency === 'EUR';
    if (label.includes('£')) return currency === 'GBP';
    if (/R\$/i.test(label)) return currency === 'BRL';
    if (/US\$/i.test(label)) return currency === 'USD';
    if (/ME?X\$/i.test(label)) return currency === 'MXN';
    return !label.includes('$') || currency === 'USD' || currency === 'MXN';
  }

  // Precio tachado de la misma fila de Steam. Evitar parseFloat, que aceptaría
  // importes incompletos y perdería los céntimos tras una coma.
  function originalCents(raw, label, currency) {
    const text = (label || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!matchesCurrency(text, currency)) return null;
    if (raw != null) return /^\d+$/.test(raw) && Number.isSafeInteger(+raw) ? +raw : null;
    const parts = /^([^\d ]*) *(\d[\d., ]*?) *([^\d ]*)$/.exec(text);
    if (!parts || (parts[1] && parts[3])) return null;
    const symbol = parts[1] || parts[3];
    if (symbol && symbol !== currency && !/^(?:€|£|\$|US\$|ME?X\$|R\$)$/.test(symbol)) return null;
    const amount = parts[2];
    if (/^\d+$/.test(amount)) return cents(Number(amount));
    const match = /^(\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)([.,])(\d{2})$/.exec(amount);
    if (!match || match[1].includes(match[2])) return null;
    const value = Number(match[1].replace(/\D/g, '') + match[3]);
    return Number.isSafeInteger(value) ? value : null;
  }

  const percent = n => Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
  function discount(game) {
    // La caché anterior guardaba offN = 0 incluso sin texto de descuento.
    if (game.off == null) return percent(game.offN);
    const match = /^[-−]?(\d{1,3})\s*%$/.exec(String(game.off).trim());
    return match ? percent(Number(match[1])) : null;
  }

  function history(low, region, currency) {
    const amountCents = cents(low?.price?.amount);
    if (amountCents === null || low.price.currency !== currency) return null;
    const shop = typeof low.shop?.name === 'string' ? low.shop.name.trim().replace(/\s+/g, ' ') : '';
    const regular = low.regular?.currency === currency ? cents(low.regular.amount) : null;
    const stamp = low.timestamp;
    const date = typeof stamp === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(stamp) &&
      Number.isFinite(Date.parse(stamp)) && new Date(stamp.slice(0, 10)).toISOString().slice(0, 10) === stamp.slice(0, 10)
      ? stamp.slice(0, 10) : null;
    return { region, currency, amountCents, shop, date, cut: percent(low.cut),
      regularCents: regular !== null && regular >= amountCents ? regular : null };
  }

  // Solo se combinan señales observadas. Un cero explícito sí cuenta.
  function evaluate(game, low, region, currency) {
    const priceCents = currentCents(game, currency);
    const comparable = !game.bundle && priceCents !== null && low?.region === region && low?.currency === currency &&
      Number.isSafeInteger(low?.amountCents) && low.amountCents >= 0;
    const differenceCents = comparable ? priceCents - low.amountCents : null;
    const proximity = comparable ? (differenceCents <= 0 ? 100 : 100 * low.amountCents / priceCents) : null;
    const off = discount(game);
    const signals = priceCents === null ? [] : [off, proximity].filter(n => n !== null);
    const quality = signals.length ? Math.round(signals.reduce((a, b) => a + b) / signals.length) : null;
    const affinity = !game.pending && !game.noData && Number.isFinite(game.s) && game.s >= 0 && game.s <= 1
      ? Math.round(100 * game.s) : null;
    const recommendation = affinity !== null && quality !== null ? Math.round((affinity + quality) / 2) : null;
    return { priceCents, off, affinity, quality, recommendation, low: comparable ? low : null,
      differenceCents, isLow: comparable && differenceCents <= 0 };
  }

  return { currentCents, matchesCurrency, originalCents, discount, history, evaluate };
})();

if (typeof module !== 'undefined') module.exports = Ofertas;
