importScripts('gustos.js');
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: chrome.runtime.getURL("app.html") }));

const REG = { ES: "EUR", DE: "EUR", FR: "EUR", IT: "EUR", US: "USD", GB: "GBP", MX: "MXN", BR: "BRL" };
const money = (n, cc) => new Intl.NumberFormat("es-ES", { style: "currency", currency: REG[cc] || "EUR" }).format(n);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ensureAlarms = () => {
  chrome.alarms.create("wish", { periodInMinutes: 180 });
  chrome.alarms.create("daily", { periodInMinutes: 1440 });
};
chrome.runtime.onInstalled.addListener(() => { ensureAlarms(); checkWish(); });
chrome.runtime.onStartup.addListener(() => { ensureAlarms(); checkWish(); });
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === "wish") checkWish();
  if (a.name === "daily") checkAlerts(false);
});
chrome.notifications.onClicked.addListener(id => {
  if (id.startsWith("w")) chrome.tabs.create({ url: `https://store.steampowered.com/app/${id.slice(1)}` });
  if (id === "alert") chrome.tabs.create({ url: chrome.runtime.getURL("app.html") });
});
chrome.runtime.onMessage.addListener((m, s, send) => {
  if (m && m.type === "check") { checkWish().then(send).catch(() => send({})); return true; }
  if (m && m.type === "alert-now") { checkAlerts(true).then(send).catch(e => send({ error: String(e.message || e) })); return true; }
});

// ---------- Lista de vigilancia: avisa una sola vez por cada bajada ----------
async function checkWish() {
  const { wish = [], notified = {}, cc = "ES" } = await chrome.storage.local.get(["wish", "notified", "cc"]);
  const prices = {};
  for (const region of new Set(wish.map(w => w.cc || cc))) {
    const ids = wish.filter(w => (w.cc || cc) === region).map(w => w.id);
    await fetchPrices(ids, region, prices);
  }
  for (const id of Object.keys(notified)) {
    if (!wish.some(w => w.id === id)) delete notified[id];
  }
  for (const w of wish) {
    const p = prices[w.id];
    if (!p) continue;
    const region = w.cc || cc;
    const last = notified[w.id];
    if (p.price > w.target) {
      delete notified[w.id];
      continue;
    }
    if (last === p.price || (last?.cc === region && last.price <= p.price)) continue;
    try {
      await chrome.notifications.create("w" + w.id, {
        type: "basic", iconUrl: "icons/icon128.png",
        title: "¡Oferta en tu lista!",
        message: `${w.name} está a ${money(p.price, region)} (${p.off ? "-" + p.off + "%, " : ""}tu límite: ${money(w.target, region)})`
      });
      notified[w.id] = { cc: region, price: p.price };
    } catch (e) { /* Reintentar en la siguiente comprobación. */ }
  }
  await chrome.storage.local.set({ notified });
  return prices;
}

async function fetchPrices(allIds, cc, prices) {
  for (let i = 0; i < allIds.length; i += 20) {
    const ids = allIds.slice(i, i + 20);
    try {
      const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${ids.join(",")}&filters=price_overview&cc=${cc.toLowerCase()}`, { credentials: "include" });
      const j = await r.json();
      for (const id of ids) {
        const p = j[id] && j[id].data && j[id].data.price_overview;
        if (p && p.currency === REG[cc] && Number.isFinite(p.final) && p.final >= 0)
          prices[id] = { price: p.final / 100, off: p.discount_percent };
      }
    } catch (e) {}
  }
}

// ---------- Aviso diario de ofertas nuevas que encajan con tus gustos ----------
// El service worker no tiene DOMParser, así que las filas de la búsqueda se leen con expresiones regulares
const decode = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function parseRows(html) {
  const rows = [];
  for (const ch of html.split("<a ").slice(1)) {
    if (!ch.includes("search_result_row") || ch.includes("data-ds-bundleid")) continue;
    const id = (ch.match(/data-ds-appid="(\d+)"/) || [])[1];
    const pr = (ch.match(/data-price-final="(\d+)"/) || [])[1];
    if (!id || !pr) continue;
    const name = decode((ch.match(/class="title">([^<]*)</) || [])[1] || id);
    const rv = (ch.match(/search_review_summary[^>]*data-tooltip-html="([^"]*)"/) || [])[1] || "";
    const pc = (rv.match(/(\d{1,3})\s*%/) || [])[1];
    rows.push({ id, name, price: +pr / 100, pct: pc ? +pc : null });
  }
  return rows;
}
async function fetchRows(u) {
  const t = await (await fetch(u, { credentials: "include" })).text();
  let html = t, total = null;
  try { const j = JSON.parse(t); html = j.results_html || ""; total = j.total_count || 0; } catch (e) {}
  const rows = parseRows(html);
  if (!rows.length && /access denied/i.test(t.slice(0, 300))) throw new Error("Steam ha rechazado la consulta");
  return { rows, total };
}
async function pages(base, extra) {
  const out = new Map();
  let start = 0, total = null, first = true;
  while (start < 4000) {
    const r = await fetchRows(`https://store.steampowered.com/search/results/?query&start=${start}&count=200${base}${extra}`);
    if (first) { first = false; total = r.total; }
    const before = out.size;
    r.rows.forEach(x => out.set(x.id, x));
    start += r.rows.length;
    if (!r.rows.length || (total !== null && start >= total) || out.size === before) break;
    await sleep(300);
  }
  return out;
}

async function checkAlerts(force) {
  const st = await chrome.storage.local.get(["alert", "profP", "profWish", "ownedArr", "lastMax", "lastCC", "hidden", "tagids2", "alertSeen", "votes"]);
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
    const all = await pages(base, "");
    const owned = new Set(st.ownedArr || []), hid = new Set(st.hidden || []), seen = new Set(st.alertSeen || []);
    const candidates = [...all.values()].filter(g => g.price <= st.lastMax && g.price > 0 && !owned.has(g.id) && !hid.has(g.id));
    const ids = candidates.map(g => g.id);
    const needTags = st.tagids2 && (model.denom || model.queries.length);
    const tags = needTags ? await Gustos.bulk(ids, st.tagids2, cc, async url => (await fetch(url)).json()) : {};
    const fallback = {};
    if (Gustos.coverage(ids, tags).needsFallback) {
      for (const name of model.queries) {
        const tag = st.tagids2?.[name.toLowerCase()];
        if (!tag?.id) continue;
        try {
          const rows = await pages(base, `&tags=${tag.id}`);
          for (const id of rows.keys()) (fallback[id] ||= []).push(name);
        } catch { /* No descartar las etiquetas y los votos que sí están disponibles. */ }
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
    if (ids.length && !scored) return { error: "Sin afinidad calculable. Revisa tus valoraciones o vuelve a buscar para actualizar las etiquetas." };
    matches.sort((a, b) => b.aff - a.aff);
    const fresh = matches.filter(g => !seen.has(g.id));
    if (fresh.length) {
      await chrome.notifications.create("alert", {
        type: "basic", iconUrl: "icons/icon128.png",
        title: `${fresh.length} ofertas nuevas que te pueden gustar`,
        message: fresh.slice(0, 3).map(g => `${g.name} (${g.aff} %, ${money(g.price, cc)})`).join(", ") + (fresh.length > 3 ? "…" : "")
      });
    }
    await chrome.storage.local.set({ alertSeen: [...new Set([...seen, ...matches.map(g => g.id)])].slice(-6000) });
    return { count: fresh.length, matches: matches.length, unscored: ids.length - scored };
  } catch (e) {
    return { error: "No se pudo completar el aviso: " + (e.message || e) };
  } finally { clearInterval(ka); }
}
