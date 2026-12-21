// Las monedas admitidas por la extensión tienen dos decimales.
const Ofertas = (() => {
  const currencies = { ES: 'EUR', FR: 'EUR', IT: 'EUR', DE: 'EUR', US: 'USD', MX: 'MXN', GB: 'GBP', BR: 'BRL' };
  const currencyFor = region => Object.hasOwn(currencies, region) ? currencies[region] : null;
  function cents(amount) {
    if (!Number.isFinite(amount) || amount < 0) return null;
    const value = Math.round(amount * 100);
    return Number.isSafeInteger(value) && value / 100 === amount ? value : null;
  }

  function currentCents(game, currency) {
    return currency && game.currency === currency ? cents(game.price) : null;
  }

  // El símbolo $ por sí solo no distingue EE. UU. de México.
  const symbols = { '€': 'EUR', '£': 'GBP', 'R$': 'BRL', 'US$': 'USD', 'MX$': 'MXN', 'MEX$': 'MXN' };
  function markers(label) {
    return String(label || '').toUpperCase().replace(/[\d.,\s]+/g, ' ').trim().split(' ').filter(Boolean);
  }
  function matchesCurrency(label, currency, declared = false) {
    const signs = markers(label);
    const ambiguous = sign => sign === '$' && (currency === 'USD' || currency === 'MXN');
    const explicit = sign => (symbols[sign] || sign) === currency;
    return (declared || signs.some(explicit)) && signs.every(s => ambiguous(s) || explicit(s));
  }
  const freePrice = label => /^(?:gratis|gratuit[oa]?|free(?: to play)?|kostenlos|gr[aá]tis|f2p)$/i
    .test(String(label || '').trim().replace(/\s+/g, ' '));

  // Solo el importe en céntimos de la fila. El país solicitado no prueba la divisa.
  function steamPrice(region, raw, label, codes = [], countries = []) {
    const currency = currencyFor(region);
    const invalid = { price: null, currency: null };
    const declared = codes.filter(c => c != null);
    const same = (v, expected) => typeof v === 'string' && v.trim().toUpperCase() === expected;
    if (!currency || declared.some(c => !same(c, currency)) ||
        countries.some(c => c != null && !same(c, region)) ||
        typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(+raw) || +raw > 1e11)
      return invalid;
    const signs = markers(label);
    if (label && /\d/.test(label)) {
      const amount = String(label).replace(/^[^\d]+|[^\d]+$/g, '').trim();
      if (originalCents(null, amount, currency) !== +raw) return invalid;
    }
    const compatible = signs.every(s => (s === '$' && ['USD', 'MXN'].includes(currency)) || (symbols[s] || s) === currency);
    if (+raw === 0 && (freePrice(label) || !signs.length || compatible))
      return { price: 0, currency };
    if (!declared.length && signs.length === 1 && signs[0] === '$' && ['USD', 'MXN'].includes(currency))
      return { ...invalid, pendingCents: +raw };
    if (!matchesCurrency(label, currency, declared.length > 0)) return invalid;
    return { price: +raw / 100, currency };
  }

  // Precio tachado de la misma fila de Steam. Evitar parseFloat, que aceptaría
  // importes incompletos y perdería los céntimos tras una coma.
  function originalCents(raw, label, currency) {
    const text = String(label ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!matchesCurrency(text, currency, true)) return null;
    if (raw != null) {
      if (typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(+raw)) return null;
      return !text || originalCents(null, text, currency) === +raw ? +raw : null;
    }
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
    if (!currency || currencyFor(region) !== currency ||
        [low?.region, low?.country, low?.price?.country].some(c => c != null && String(c).toUpperCase() !== region)) return null;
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
    const priceCents = currencyFor(region) === currency ? currentCents(game, currency) : null;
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

  return { currencyFor, steamPrice, currentCents, matchesCurrency, originalCents, discount, history, evaluate };
})();

if (typeof module !== 'undefined') module.exports = Ofertas;
