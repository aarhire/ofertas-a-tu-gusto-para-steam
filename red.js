// GET de Steam. El límite cubre también la lectura del cuerpo.
const Red = (() => {
  const invalid = () => new Error('Steam devolvió datos no válidos. Vuelve a intentarlo.');
  const pauses = new Map();
  const failure = (message, extra) => Object.assign(new Error(message), extra);

  async function request(url, signal, catalog) {
    const service = url.split('?')[0];
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const pause = pauses.get(service);
      if (pause?.until > Date.now()) throw pause.error;
      const controller = globalThis.AbortController && new AbortController();
      const cancel = () => controller.abort(signal.reason);
      let timeout;
      if (controller) {
        signal?.addEventListener('abort', cancel, { once: true });
        timeout = setTimeout(() => controller.abort(), 15000);
      }
      try {
        const r = await fetch(url, { credentials: 'omit', signal: controller?.signal || signal });
        if (r.ok === false || r.status >= 400) {
          const value = r.headers?.get?.('Retry-After');
          const delay = value && (/^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now());
          const limited = r.status === 429 || delay > 0;
          const message = r.status === 429 ? 'Steam limita las consultas (429). Espera antes de repetir.' :
            r.status === 503 ? 'Steam no está disponible temporalmente (503).' : 'Steam rechazó la consulta (HTTP ' + r.status + ').';
          const error = failure(message, { http: r.status, limited });
          if (limited) pauses.set(service, { until: Date.now() + Math.max(1000, delay || 60000), error });
          throw error;
        }
        if (!catalog) return await r.json();
        const text = await r.text();
        if (/^\s*</.test(text) && /<a\b[^>]*search_result_row/i.test(text)) return { html: text, total: null };
        const j = JSON.parse(text);
        const total = j?.total_count ?? null;
        if (typeof j?.results_html !== 'string' || (j.success != null && ![true, 1].includes(j.success)) ||
            (total !== null && (!Number.isSafeInteger(total) || total < 0)) ||
            (!j.results_html.trim() && total !== 0)) throw new SyntaxError();
        return { html: j.results_html, total };
      } catch (e) {
        signal?.throwIfAborted();
        if (e.name === 'SyntaxError') throw invalid();
        // Nunca reintentar un 429 ni adelantar el plazo indicado por el servidor.
        if (e.limited || (e.http && ![502, 503, 504].includes(e.http))) throw e;
        if (attempt) {
          if (e.http) throw e;
          throw new Error(controller?.signal.aborted || e.name === 'TimeoutError' ?
            'Se agotó el tiempo de espera al consultar Steam.' : 'Error de conexión con Steam.');
        }
      } finally {
        if (controller) {
          clearTimeout(timeout);
          signal?.removeEventListener('abort', cancel);
        }
      }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
  }
  return {
    catalog: (url, signal) => request(url, signal, true),
    json: (url, signal) => request(url, signal, false)
  };
})();

// Un dólar sin código puede ser USD o MXN. Corroborar por aplicación, nunca
// extrapolar la moneda de la primera oferta al resto de una página.
const ConfirmarPrecios = (() => {
  async function lote(items, region, signal) {
    // Los packs y los identificadores inválidos no se pueden confirmar por esta vía.
    const pending = items.filter(g => g.pendingCents != null && !g.bundle &&
      /^[1-9]\d*$/.test(String(g.id ?? '')) &&
      Number.isSafeInteger(g.pendingCents) && g.pendingCents >= 0);
    if (!['US', 'MX'].includes(region)) return pending.length;
    const currency = Ofertas.currencyFor(region);
    const groups = new Map();
    for (const g of pending) {
      if (!groups.has(g.id)) groups.set(g.id, []);
      groups.get(g.id).push(g);
    }
    const ids = [...groups.keys()];
    let confirmed = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      const url = 'https://store.steampowered.com/api/appdetails?appids=' + batch.join(',') +
        '&filters=price_overview&cc=' + region.toLowerCase();
      let data;
      try { data = await Red.json(url, signal); }
      catch {
        signal?.throwIfAborted();
        // Dejar de solicitar lotes tras un fallo y conservar lo ya verificado.
        break;
      }
      signal?.throwIfAborted();
      for (const id of batch) {
        const row = data?.[id], p = row?.data?.price_overview;
        if (row?.success !== true || p?.currency !== currency ||
            [row.country, p.country, p.region].some(v => v != null && String(v).toUpperCase() !== region)) continue;
        for (const g of groups.get(id)) {
          if (p.final !== g.pendingCents) continue;
          g.price = p.final / 100;
          g.currency = currency;
          delete g.pendingCents;
          const cut = Ofertas.discount({ offN: p.discount_percent });
          g.offN = cut;
          g.off = cut === null || cut === 0 ? '' : '-' + cut + '%';
          g.originalCents = Number.isSafeInteger(p.initial) && p.initial >= p.final ? p.initial : null;
          g.orig = g.originalCents === null ? null : g.originalCents / 100;
          confirmed++;
        }
      }
    }
    return pending.length - confirmed;
  }
  return { lote };
})();
