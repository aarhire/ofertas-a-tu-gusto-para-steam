importScripts('gustos.js');
importScripts('ofertas.js');
importScripts('red.js');
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: chrome.runtime.getURL("app.html") }));

const money = (n, cc) => new Intl.NumberFormat("es-ES", { style: "currency", currency: Ofertas.currencyFor(cc) }).format(n);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const intervals = { wish: 180, daily: 1440 };
const running = new Map();
let scheduling;
function ensureAlarms() {
  if (!scheduling) scheduling = (async () => {
    const state = await chrome.storage.local.get(['wishCheckedAt', 'dailyCheckedAt', 'wishFirstDue', 'dailyFirstDue',
      'wishNextDue', 'dailyNextDue']);
    for (const [name, periodInMinutes] of Object.entries(intervals)) {
      const alarm = await chrome.alarms.get(name);
      const last = state[name + 'CheckedAt'];
      const period = periodInMinutes * 60000;
      const first = name + 'FirstDue';
      // Si desaparece incluso antes del primer éxito, no volver a empezar el plazo.
      let due = state[first];
      const next = state[name + 'NextDue'];
      if (Number.isFinite(next) && next > last && next <= Date.now() + period) due = next;
      else if (Number.isFinite(last) && last > 0 && last <= Date.now()) due = last + period;
      else if (!Number.isFinite(due)) {
        due = alarm?.scheduledTime || Date.now() + period;
        await chrome.storage.local.set({ [first]: due });
      }
      if (!alarm) await chrome.alarms.create(name, { periodInMinutes, when: Math.max(Date.now() + 60000, due) });
    }
  })().finally(() => { scheduling = null; });
  return scheduling;
}

// Un mismo worker comparte el trabajo manual y programado de cada categoría.
function checkOnce(name, task) {
  if (running.has(name)) return running.get(name);
  const marker = name + 'Running';
  const promise = (async () => {
    let marked = false;
    try {
      await chrome.storage.local.set({ [marker]: true });
      marked = true;
      const result = await task();
      const state = { [marker]: false };
      if (!result.error && !result.partial && !result.skipped) {
        state[name + 'CheckedAt'] = Date.now();
        // Una consulta manual o de arranque no debe reiniciar el intervalo periódico.
        const alarm = await chrome.alarms.get?.(name);
        if (alarm?.scheduledTime) state[name + 'NextDue'] = alarm.scheduledTime;
      }
      await chrome.storage.local.set(state);
      marked = false;
      return result;
    } catch {
      if (marked) {
        try { await chrome.storage.local.set({ [marker]: false }); } catch {}
      }
      return { error: 'No se pudo completar o guardar la comprobación.' };
    }
  })().finally(() => running.delete(name));
  running.set(name, promise);
  return promise;
}
function checkWish() { return checkOnce('wish', runWish); }
async function checkAlerts(force) {
  const result = await checkOnce('daily', () => runAlerts(force));
  // El usuario puede forzar una consulta mientras se omite una alarma desactivada.
  return force && result.skipped ? checkOnce('daily', () => runAlerts(true)) : result;
}
async function startChecks() {
  await ensureAlarms();
  await checkWish();
}
chrome.runtime.onInstalled.addListener(startChecks);
chrome.runtime.onStartup.addListener(startChecks);
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === "wish") return checkWish();
  if (a.name === "daily") return checkAlerts(false);
});
// La reactivación de un worker no siempre dispara onStartup.
if (chrome.alarms.get) {
  chrome.storage.local.get(['wishRunning', 'dailyRunning']).then(async previous => {
    await ensureAlarms();
    if (previous.wishRunning) await checkWish();
    if (previous.dailyRunning) await checkAlerts(false);
  }).catch(() => console.warn('No se pudieron recuperar las comprobaciones pendientes.'));
}
chrome.notifications.onClicked.addListener(id => {
  if (id.startsWith("w")) chrome.tabs.create({ url: `https://store.steampowered.com/app/${id.slice(1)}` });
  if (id === "alert") chrome.tabs.create({ url: chrome.runtime.getURL("app.html") });
});
chrome.runtime.onMessage.addListener((m, s, send) => {
  if (m && m.type === "check") { checkWish().then(send); return true; }
  if (m && m.type === "alert-now") { checkAlerts(true).then(send); return true; }
});

// ---------- Lista de vigilancia: avisa una sola vez por cada bajada ----------
async function runWish() {
  const { wish = [], notified = {}, cc = "ES" } = await chrome.storage.local.get(["wish", "notified", "cc"]);
  const prices = {}, warnings = new Set();
  const valid = wish.filter(w => /^[1-9]\d*$/.test(w?.id) && Ofertas.currencyFor(w.cc || cc) &&
    Number.isFinite(w.target) && w.target > 0 && w.target <= 1e9 && Math.round(w.target * 100) / 100 === w.target);
  if (valid.length !== wish.length) warnings.add('Revisa los límites y países de vigilancia.');
  for (const region of new Set(valid.map(w => w.cc || cc))) {
    const ids = valid.filter(w => (w.cc || cc) === region).map(w => w.id);
    if (!await fetchPrices(ids, region, prices, warnings)) break;
  }
  let cleaned = false;
  for (const id of Object.keys(notified)) {
    if (!wish.some(w => w.id === id)) { delete notified[id]; cleaned = true; }
  }
  if (cleaned) await chrome.storage.local.set({ notified });
  const latest = await chrome.storage.local.get(['wish', 'cc']);
  for (const w of valid) {
    const p = prices[w.id];
    if (!p) continue;
    const region = w.cc || cc;
    if (p.cc !== region || !latest.wish?.some(item => item.id === w.id && item.target === w.target &&
      (item.cc || latest.cc || 'ES') === region)) continue;
    const last = notified[w.id];
    if (p.price > w.target) {
      if (notified[w.id] !== undefined) {
        delete notified[w.id];
        await chrome.storage.local.set({ notified });
      }
      continue;
    }
    if (last === p.price || (last?.cc === region && last.price <= p.price)) continue;
    try {
      await chrome.notifications.create("w" + w.id, {
        type: "basic", iconUrl: chrome.runtime.getURL?.('icons/icon128.png') || 'icons/icon128.png',
        title: "¡Oferta en tu lista!",
        message: `${w.name} está a ${money(p.price, region)} (${p.off ? "-" + p.off + "%, " : ""}tu límite: ${money(w.target, region)})`
      });
      notified[w.id] = { cc: region, price: p.price };
    } catch {
      warnings.add('No se pudo enviar un aviso. Revisa los permisos de notificación.');
      continue;
    }
    // Conservar los avisos ya enviados si se interrumpe el resto del recorrido.
    await chrome.storage.local.set({ notified });
  }
  await chrome.storage.local.set({ notified });
  return { prices, partial: warnings.size > 0, warning: [...warnings].join(' ') };
}

async function fetchPrices(allIds, cc, prices, warnings) {
  for (let i = 0; i < allIds.length; i += 20) {
    const ids = allIds.slice(i, i + 20);
    try {
      const j = await Red.json(`https://store.steampowered.com/api/appdetails?appids=${ids.join(",")}&filters=price_overview&cc=${cc.toLowerCase()}`);
      for (const id of ids) {
        const row = j?.[id], p = row?.data?.price_overview;
        if (!p || row.success !== true || p.currency !== Ofertas.currencyFor(cc) ||
            [row.country, p.country, p.region].some(v => v != null && String(v).toUpperCase() !== cc) ||
            !Number.isSafeInteger(p.final) || p.final < 0) {
          warnings.add('Hay juegos sin un precio confirmado en su moneda.');
          continue;
        }
        const cut = p.discount_percent;
        prices[id] = { cc, currency: p.currency, price: p.final / 100,
          off: Number.isInteger(cut) && cut >= 0 && cut <= 100 ? cut : null };
      }
    } catch (error) {
      warnings.add(error.http === 429 || error.http === 503 ? error.message :
        'No se han podido consultar todos los precios de Steam. Vuelve a intentarlo más tarde.');
      return false;
    }
  }
  return true;
}

// ---------- Aviso diario de ofertas nuevas que encajan con tus gustos ----------
// El service worker no tiene DOMParser, así que las filas de la búsqueda se leen con expresiones regulares
const decode = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function parseRows(html, cc, idsOnly = false) {
  const rows = [];
  rows.rawCount = 0;
  rows.rejected = 0;
  for (const ch of html.split(/<a\s+/i).slice(1)) {
    if (!ch.includes("search_result_row")) continue;
    rows.rawCount++;
    if (ch.includes("data-ds-bundleid")) continue;
    const id = (ch.match(/data-ds-appid="(\d+)"/) || [])[1];
    const pr = (ch.match(/data-price-final="([^"]*)"/) || [])[1];
    const duration = (ch.match(/data-duration-minutes="([^"]*)"/) || [])[1];
    if (!id) continue;
    if (idsOnly) { rows.push({ id }); continue; }
    const label = ch.match(/class="[^"]*\bdiscount_final_price\b[^"]*"[^>]*>([^<]*)/i)?.[1];
    const text = label?.replace(/&nbsp;/g, ' ') || '';
    const codes = [...ch.matchAll(/data-(?:price-)?currency="([^"]*)"/gi)].map(m => m[1]);
    const countries = [...ch.matchAll(/data-(?:country|cc|region)="([^"]*)"/gi)].map(m => m[1]);
    const money = Ofertas.steamPrice(cc, pr, text, codes, countries);
    const rawText = typeof pr === 'string' ? pr.trim() : '';
    const claimed = (rawText !== '' && rawText !== '—' && rawText !== '-') || /\d/.test(text);
    if (money.price === null && money.pendingCents == null) {
      if (claimed) rows.rejected++;
      continue;
    }
    const name = decode((ch.match(/class="title">([^<]*)</) || [])[1] || id);
    const rv = (ch.match(/search_review_summary[^>]*data-tooltip-html="([^"]*)"/) || [])[1] || "";
    const pc = (rv.match(/(\d{1,3})\s*%/) || [])[1];
    const minutes = /^\d+$/.test(duration || '') && Number.isSafeInteger(+duration) &&
      +duration > 0 && +duration <= 1e11 ? +duration : null;
    rows.push({ id, name, ...money, pct: pc ? +pc : null, ...(minutes ? { durationMinutes: minutes } : {}) });
  }
  return rows;
}
async function fetchRows(u, cc, idsOnly = false) {
  const { html, total } = await Red.catalog(u);
  const rows = parseRows(html, cc, idsOnly);
  const count = rows.rawCount ?? rows.length;
  if ((!count && total !== 0) || (count && total === 0)) throw new Error('Steam devolvió un catálogo incoherente.');
  const missing = !idsOnly && rows.some(g => g.pendingCents != null)
    ? await ConfirmarPrecios.lote(rows, cc) : 0;
  const warning = !idsOnly && (missing || rows.rejected) ? 'Hay precios sin confirmar para esta región.' : '';
  return { rows: idsOnly ? rows : rows.filter(g => g.price > 0), count, total, warning };
}
async function pages(base, extra, cc) {
  const out = new Map();
  const note = message => {
    if (!message || out.warning?.includes(message)) return;
    out.warning = out.warning ? out.warning + ' ' + message : message;
  };
  let start = 0, total = null;
  while (start < 4000) {
    let r;
    try {
      r = await fetchRows(`https://store.steampowered.com/search/results/?query&start=${start}&count=200${base}${extra}`, cc, extra.includes('&tags='));
    } catch (e) {
      if (!start) throw e;
      note(e.message);
      break;
    }
    if (!start) total = r.total;
    if (r.warning) note(r.warning);
    if (r.total === null || r.total !== total) note('Steam no confirmó el total del catálogo.');
    const before = out.size;
    r.rows.forEach(x => out.set(x.id, x));
    start += r.count;
    if (r.rows.length && out.size === before) {
      note('Steam repitió una página del catálogo.');
      break;
    }
    if (total !== null && start >= total) break;
    if (!r.count || start >= 4000) {
      note('No se pudo revisar todo el catálogo.');
      break;
    }
    await sleep(300);
  }
  return out;
}

async function runAlerts(force) {
  const st = await chrome.storage.local.get(["cc", "profileAt", "alert", "profP", "profWish", "ownedArr", "lastMax", "lastCC", "hidden", "tagids2", "alertSeen", "votes"]);
  const al = st.alert || {};
  if (!force && !al.on) return { skipped: true };
  if (!st.profP || !st.lastMax) return { error: "Haz primero una búsqueda de ofertas para calcular tus gustos." };
  const model = Gustos.model(st.profP, st.votes || {}, new Set(st.profWish || []));
  if (!model.denom && !model.wishIds.size && !Object.keys(model.votes).length)
    return { error: "Aún no hay preferencias. Valora algún juego o vuelve a buscar con tu wishlist o biblioteca." };
  const ka = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);   // mantiene vivo el service worker
  try {
    const cc = st.lastCC || "ES", m = Math.ceil(st.lastMax);
    const base = `&cc=${cc.toLowerCase()}&l=spanish&infinite=1&specials=1&category1=998&maxprice=${m}`;
    const all = await pages(base, "", cc);
    let warning = all.warning;
    const owned = new Set(st.ownedArr || []), hid = new Set(st.hidden || []), seen = new Set(st.alertSeen || []);
    const candidates = [...all.values()].filter(g => g.price <= st.lastMax && g.price > 0 && !owned.has(g.id) && !hid.has(g.id));
    const ids = candidates.map(g => g.id);
    const needTags = st.tagids2 && (model.denom || model.queries.length);
    const tags = needTags ? await Gustos.bulk(ids, st.tagids2, cc, async url => {
      try { return await Red.json(url); }
      catch (e) { warning ||= e.message; throw e; }
    }) : {};
    const fallback = {};
    if (Gustos.coverage(ids, tags).needsFallback) {
      for (const name of model.queries) {
        const tag = st.tagids2?.[name.toLowerCase()];
        if (!tag?.id) continue;
        try {
          const rows = await pages(base, `&tags=${tag.id}`, cc);
          warning ||= rows.warning;
          for (const id of rows.keys()) (fallback[id] ||= []).push(name);
        } catch (e) {
          warning ||= e.message;
          if (e.limited) break;
        }
        await sleep(300);
      }
    }
    const min = al.aff || 80, matches = [];
    let scored = 0;
    for (const g of candidates) {
      const game = Gustos.rate({ ...g, tagList: tags[g.id] || fallback[g.id] || [] }, model);
      if (game.noData) continue;
      scored++;
      const aff = Math.round(game.s * 100);
      if (aff >= min) matches.push({ ...g, aff });
    }
    if (ids.length && !scored) return { error: warning || "Sin afinidad calculable. Revisa tus valoraciones o vuelve a buscar para actualizar las etiquetas." };
    matches.sort((a, b) => b.aff - a.aff);
    const fresh = matches.filter(g => !seen.has(g.id));
    // La descarga puede durar varias páginas y otra pestaña puede cambiar la búsqueda.
    const latest = await chrome.storage.local.get(['cc', 'profileAt', 'lastCC', 'lastMax', 'alert']);
    if (['cc', 'profileAt', 'lastCC', 'lastMax'].some(k => latest[k] !== st[k]) ||
        latest.alert?.on !== al.on || latest.alert?.aff !== al.aff) {
      return { error: 'Los ajustes cambiaron durante la consulta. Vuelve a comprobar los avisos.' };
    }
    if (fresh.length) {
      await chrome.notifications.create("alert", {
        type: "basic", iconUrl: chrome.runtime.getURL?.('icons/icon128.png') || 'icons/icon128.png',
        title: (warning ? 'Parcial · ' : '') + `${fresh.length} ofertas nuevas que te pueden gustar`,
        message: fresh.slice(0, 3).map(g => `${g.name} (${g.aff} %, ${money(g.price, cc)})`).join(", ") + (fresh.length > 3 ? "…" : "")
      });
    }
    await chrome.storage.local.set({ alertSeen: [...new Set([...seen, ...matches.map(g => g.id)])].slice(-6000) });
    return { count: fresh.length, matches: matches.length, unscored: ids.length - scored,
      ...(warning ? { partial: true, warning } : {}) };
  } catch (e) {
    return { error: "No se pudo completar el aviso: " + (e.message || e) };
  } finally { clearInterval(ka); }
}
