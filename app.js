// Las lecturas de sesión piden cookies explícitamente; el resto omite credenciales.
const $ = id => document.getElementById(id);
function sleep(ms, job) {
  check(job);
  return new Promise((resolve, reject) => {
    const signal = job?.signal;
    const cancel = () => { clearTimeout(timer); reject(signal.reason); };
    signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
  });
}
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
const REGIONS = { ES: ['España', 'EUR', [25, 50]], DE: ['Alemania', 'EUR', [25, 50]], FR: ['Francia', 'EUR', [25, 50]], IT: ['Italia', 'EUR', [25, 50]], US: ['EE. UU.', 'USD', [30, 55]], GB: ['Reino Unido', 'GBP', [25, 50]], MX: ['México', 'MXN', [500, 1000]], BR: ['Brasil', 'BRL', [120, 220]] };
let cc = 'ES';
const eur = n => new Intl.NumberFormat('es-ES', { style: 'currency', currency: REGIONS[cc][1] }).format(n);
const curSym = () => new Intl.NumberFormat('es-ES', { style: 'currency', currency: REGIONS[cc][1] }).formatToParts(0).find(p => p.type === 'currency').value;
const setCur = () => { $('cursym').textContent = curSym(); renderWish(); };
const secs = x => Math.round((x || 0) / 1000) + ' s';
const num = s => parseFloat(String(s).replace(',', '.'));
const safeImg = u => {
  if (typeof u !== 'string') return '';
  try {
    const url = new URL(u);
    return url.protocol === 'https:' &&
      (/(^|\.)steamstatic\.com$/i.test(url.hostname) || url.hostname.toLowerCase() === 'store.steampowered.com')
      ? u : '';
  } catch { return ''; }
};
// Steam mete manejadores inline (onmouseover…) en su HTML; Chrome los bloquea en extensiones, así que se quitan
const clean = h => String(h || '').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

// Lee JSON; si Steam devuelve su página de "Access Denied" lo explica en vez de dar un error críptico
const denied = t => /access denied|^\s*<html/i.test(String(t).slice(0, 300));
function blockError(url, status) {
  const host = new URL(url).hostname;
  return new Error(`${host} ha rechazado una consulta (código ${status || '?'}). Suele ser un límite temporal de ritmo: espera unos minutos y vuelve a probar.`);
}
async function getJson(url, opts) {
  const r = await fetch(url, opts), t = await r.text();
  try { return JSON.parse(t); } catch (e) { throw blockError(url, r.status); }
}

let PAGE = 20;
let saved = [];
const CONC = 5, CACHE_MS = 3 * 3600 * 1000, BUNDLE_APPS = 5, META_CAP = 60;
let fullTags = false;   // true cuando cada juego trae todas sus etiquetas
let allTagNames = [], queriedTags = new Set(), runM = 0;   // etiquetas de Steam, las ya cruzadas y el precio de la última búsqueda
let blocked = 0;   // peticiones seguidas rechazadas por Steam (403/429)
let cache = {}, meta = {}, done = [], sel = [], page = 1, ctx = null, wish = [], wishPrices = {}, excl = [], hidden = new Set(), mode = 'deals', lows = {}, similarQuery = '';
// lastError solo está disponible dentro del callback. No propagar su contenido.
class StorageError extends Error {}
async function localOperation(method, data) {
  try {
    return await new Promise((resolve, reject) => {
      chrome.storage.local[method](data, value => {
        if (chrome.runtime?.lastError || (method === 'get' &&
            (!value || typeof value !== 'object' || Array.isArray(value)))) reject();
        else resolve(value);
      });
    });
  } catch {
    const message = method === 'get' ? 'No se pudo leer el almacenamiento local. Vuelve a abrir la extensión.' :
      'No se pudo guardar en el navegador. Comprueba el espacio disponible e inténtalo de nuevo.';
    status(message);
    throw new StorageError(message);
  }
}
const store = {
  get: keys => localOperation('get', keys),
  set: data => localOperation('set', data)
};
async function logErr(e, where = '') {   // guarda los últimos errores para el informe (nunca claves)
  try {
    const { errlog = [] } = await store.get('errlog');
    errlog.push({ t: new Date().toISOString(), w: where, m: redact(String((e && e.message) || e)).slice(0, 300) });
    await store.set({ errlog: errlog.slice(-30) });
  } catch (x) {}
}
window.addEventListener('error', ev => logErr(ev.error || ev.message, 'error'));
window.addEventListener('unhandledrejection', ev => {
  if (ev.reason instanceof StorageError) ev.preventDefault();
  else logErr(ev.reason, 'promesa');
});
const status = t => $('status').textContent = t;
let barNow = 0, DP = { done: 0, planned: 0 }, TP = { done: 0, planned: 0 };
const CAMEOS = ['caballero', 'exploradora', 'robot', 'criatura'].map(name => ({
  name, url: 'sprites/' + name + '.svg'
}));
let cameoLast = -1;
const pickCameo = () => {
  let i = Math.min(CAMEOS.length - 1, Math.max(0, Math.floor(Math.random() * CAMEOS.length)));
  if (i === cameoLast) i = (i + 1) % CAMEOS.length;
  cameoLast = i;
  return CAMEOS[i];
};
const setBar = p => {
  barNow = p;
  const percent = Math.round(Math.min(100, p));
  $('barfill').style.width = Math.max(2, Math.min(100, p)) + '%';
  $('pct').textContent = percent + '%';
  $('progress').setAttribute?.('aria-valuenow', String(percent));
  $('cameo')?.style?.setProperty?.('--p', String(percent));
};
const setBarMax = p => { if (p > barNow) setBar(p); };   // la barra nunca retrocede
const loader = on => {
  $('loader').hidden = !on;
  if (!on) return;
  setBar(0);
  const cameo = $('cameo');
  if (!cameo) return;
  const choice = pickCameo();
  cameo.setAttribute?.('data-personaje', choice.name);
  if (!cameo.style) return;
  cameo.style.backgroundImage = `url("${choice.url}")`;
  cameo.style.animation = 'none';
  void cameo.offsetWidth;
  cameo.style.animation = '';
};
const setBusy = b => {
  for (const id of ['go', 'sbtn', 'imp', 'fresh', 'cc', 'packs', 'saved', 'ssave', 'sdel',
    'profile', 'profileEditor', 'newProfile', 'diag', 'bimp', 'kind', 'q', 'qx', 'resetVotes',
    'common', 'commonScope', 'featureFields', 'emptyGo', 'sim', 'simbtn',
    'sid', 'key', 'fam', 'itad', 'max', 'minUser', 'minOff', 'minPress', 'yFrom', 'yTo', 's']) $(id).disabled = b;
};

// Cada búsqueda conserva su identidad incluso si una respuesta ignora AbortSignal.
let searchJob = null;
function check(job) {
  if (job && searchJob !== job) throw new Error('Búsqueda cancelada');
  job?.signal?.throwIfAborted();
}
function request(job) {
  check(job);
  return { credentials: 'omit', ...(job?.signal ? { signal: job.signal } : {}) };
}
function startSearch(type) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const job = { controller, signal: controller?.signal, type, selected: [], staged: {}, details: new Map(),
    stats: { requests: 0, cacheHits: 0, bulkBatches: 0 } };
  if (done.length || ctx) {
    job.previous = { ctx, mode, done, cache, meta, sel, page, runM, searchBudget, autoSort,
      fullTags, queriedTags, partialSearch, lows, historyFailed, similarQuery,
      onlyLows: $('onlyLows').checked, sort: $('sort').value, q: $('q').value, qx: $('qx').value };
  }
  searchJob = job;
  mode = type;
  partialSearch = false;
  fullTags = false;
  queriedTags = new Set();
  gap = 200; lanes = 3; blocked = 0; searchCount = 500;
  if (type === 'deals') ctx = null;
  reset();
  setBusy(true);
  loader(true);
  $('list').setAttribute?.('aria-busy', 'true');
  $('cancel').disabled = false;
  $('empty').hidden = true;
  $('cancel').focus?.();
  return job;
}
function endSearch(job) {
  if (job !== searchJob) return;
  const returnFocus = document.activeElement === $('cancel');
  if (job.previousFilters && !job.committed) {
    const previous = job.previousFilters;
    excl = previous.excl;
    $('kind').value = previous.kind;
    $('onlyLows').checked = previous.onlyLows;
    setDealInputs(previous);
    setFeatures(previous.features);
    $('advanced').open = previous.advanced;
    $('featuresPanel').open = previous.panel;
  }
  searchJob = null;
  job.applyChanges?.();
  job.controller?.abort();
  job.queue?.waiters.splice(0).forEach(wake => wake());
  loader(false);
  $('list').setAttribute?.('aria-busy', 'false');
  setBusy(false);
  $('previewNote').hidden = true;
  if (!done.length) {
    $('list').innerHTML = '';
    $('empty').hidden = false;
  }
  refreshAnalysis();
  if (returnFocus) $('results').focus?.();
}
function cancelSearch() {
  const job = searchJob;
  if (!job || job.committing) return;
  const previous = job.previous;
  reset();
  ctx = null;
  if (previous) {
    ({ ctx, mode, done, cache, meta, sel, page, runM, searchBudget, autoSort,
      fullTags, queriedTags, partialSearch, lows, historyFailed, similarQuery } = previous);
    for (const id of ['sort', 'q', 'qx']) $(id).value = previous[id];
    $('onlyLows').checked = previous.onlyLows;
    $('retry').href = searchAnchor();
    applyVotes();
  }
  endSearch(job);
  if (done.length) view();
  status(done.length ? 'Búsqueda cancelada. Se muestran los resultados anteriores.' :
    'Búsqueda cancelada. Puedes iniciar otra búsqueda.');
  $(job.type === 'deals' ? 'go' : job.type === 'common' ? 'common' : job.type === 'similar' ? 'sim' : 's').focus?.();
}
async function commitSearch(job, data) {
  check(job);
  job.committing = true;
  if (document.activeElement === $('cancel')) $('results').focus();
  $('cancel').disabled = true;
  const { tags, ...report } = data;
  const writeReport = () => withProfileLock(() => chrome.storage.local.set(report));
  if (job.previousFilters) {
    await withSettingsLock(() => {
      const filters = { ...readDealInputs(), excl, features: readFeatures(), packs: $('packs').checked };
      for (const k of Object.keys(filters)) if (!job.pendingSettings?.[k]) report[k] = filters[k];
      return writeReport();
    });
  } else if (Object.keys(report).length) await writeReport();
  job.committed = true;
  try { await chrome.storage.local.set({ ...job.staged, tags }); }
  catch (error) { await logErr(error, 'caché de la búsqueda'); }
}
async function pool(items, n, fn, job) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { check(job); await fn(items[i++]); }
  }));
}

/* ---------- etiquetas ---------- */
async function hoverInfo(id, job) {
  const r = await fetch(`https://store.steampowered.com/apphoverpublic/${id}?l=english&cc=${cc.toLowerCase()}`, request(job));
  check(job);
  if (r.status === 403 || r.status === 429) { blocked++; throw new Error('bloqueo ' + r.status); }
  if (!r.ok) throw new Error('hover ' + r.status);
  blocked = 0;
  await sleep(150, job);
  const doc = new DOMParser().parseFromString(clean(await r.text()), 'text/html');
  return {
    name: doc.querySelector('.hover_title')?.textContent.trim() || '',
    tags: [...doc.querySelectorAll('.app_tag')].map(e => e.textContent.trim()).filter(t => t && t !== '+')
  };
}
let spyChain = Promise.resolve();
function spyTags(id, job) {   // plan B, limitado a 1 consulta por segundo
  const p = spyChain.then(async () => {
    check(job);
    try {
      const d = await getJson(`https://steamspy.com/api.php?request=appdetails&appid=${id}`, request(job));
      return Object.entries(d.tags || {}).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    } finally { await sleep(1100); }
  });
  spyChain = p.catch(() => {});
  return p;
}
async function tagsOf(id, spyFirst = false, job) {
  check(job);
  if (cache[id]) return cache[id];
  const tryHover = async () => {
    for (const wait of [0, 1500]) {
      if (wait) await sleep(wait, job);
      try { return (await hoverInfo(id, job)).tags; } catch (e) { check(job); if (blocked >= 8) break; }
    }
    return [];
  };
  const trySpy = async () => { try { return await spyTags(id, job); } catch (e) { check(job); return []; } };
  let tags = spyFirst ? await trySpy() : await tryHover();
  if (tags.length < 2) {
    const extra = spyFirst ? await tryHover() : await trySpy();
    if (extra.length > tags.length) tags = extra;
  }
  check(job);
  if (!tags.length) return { tags: {} };
  return cache[id] = tagInfo(tags);
}
function tagInfo(tags) {
  return { tags: Object.fromEntries(tags.slice(0, 10).map((tag, i) => [tag, Math.max(0.2, 1 - i * 0.08)])) };
}
async function metaOf(id, job) {
  if (meta[id] !== undefined) return meta[id];
  const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=metacritic&cc=${cc.toLowerCase()}`, request(job));
  if (!r.ok) throw new Error('meta ' + r.status);
  const j = await r.json();
  check(job);
  return meta[id] = j[id]?.data?.metacritic?.score ?? null;
}

/* ---------- Steam ---------- */
const credQ = c => c.key ? `key=${encodeURIComponent(c.key)}` : `access_token=${encodeURIComponent(c.token)}`;
async function owned(sid, cred, job) {
  const r = await fetch(`https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?${credQ(cred)}&steamid=${sid}&include_appinfo=1&format=json`, request(job));
  if (!r.ok) throw new Error('No se pudo leer tu biblioteca. Revisa la API key y el SteamID64, o vuelve a iniciar sesión en Steam.');
  const { games, game_count } = (await r.json()).response;
  if (!games && game_count === 0) return [];
  if (!Array.isArray(games)) throw new Error('Biblioteca vacía o privada. Pon en público los detalles del juego.');
  return games;
}
async function familyOwned(ids, cred, job) {
  const libraries = [], fails = [], empty = [];
  for (const id of ids) {
    check(job);
    try {
      const games = await owned(id, cred, job);
      libraries.push(new Set(games.map(g => String(g.appid))));
      if (!games.length) empty.push(id);
    } catch (e) { check(job); fails.push(id); }
  }
  return { libraries, fails, empty };
}
// Con la sesión de Steam abierta en el navegador no hace falta API key: Steam da un token temporal
async function authInfo(job) {
  try {
    const r = await fetch('https://store.steampowered.com/pointssummary/ajaxgetasyncconfig',
      { ...request(job), cache: 'no-store', credentials: 'include', redirect: 'error' });
    if (!r.ok) return null;
    const d = (await r.json()).data || {};
    // Un SteamID64 convertido a Number puede haber perdido precisión.
    if (typeof d.steamid === 'string' && /^\d{17}$/.test(d.steamid) &&
        typeof d.webapi_token === 'string' && d.webapi_token.trim())
      return { token: d.webapi_token, steamid: d.steamid };
  } catch (e) {}
  return null;
}
async function userdata(job) {   // juegos que tienes y lista de deseados, con tu sesión
  try {
    const r = await fetch('https://store.steampowered.com/dynamicstore/userdata/',
      { ...request(job), credentials: 'include', redirect: 'error', cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    if (!Array.isArray(j?.rgOwnedApps) || !Array.isArray(j.rgWishlist)) return null;
    return { owned: j.rgOwnedApps.map(String), wish: j.rgWishlist.map(String) };
  } catch { return null; }
}
// userdata depende de la cookie y puede cambiar de cuenta mientras llega la respuesta.
async function sessionData(sid, session, job) {
  if (!session || session.steamid !== sid) return null;
  const data = await userdata(job);
  return (await authInfo(job))?.steamid === sid ? data : null;
}
async function accountSteamId(job) {
  try {
    const r = await fetch('https://store.steampowered.com/account/',
      { ...request(job), credentials: 'include', redirect: 'error', cache: 'no-store' });
    if (!r.ok) return null;
    const html = await r.text();
    const m = /\/profiles\/(\d{17})(?=[/?"']|$)/.exec(html) || /"steamid"\s*:\s*"(\d{17})"/i.exec(html);
    return m ? m[1] : null;
  } catch (e) {
    return null;
  }
}
// Algunas cuentas no reciben webapi_token, pero userdata y la página de cuenta siguen usando la sesión.
async function sessionInfo(job) {
  const data = await userdata(job);
  if (!data) return null;
  const sid = await accountSteamId(job);
  return sid ? { data, sid } : null;
}
async function familyShared(sid, cred, job, owners) {   // biblioteca familiar detectada sola
  if (!cred.token) return [];
  try {
    const token = encodeURIComponent(cred.token);
    const g = await getJson(`https://api.steampowered.com/IFamilyGroupsService/GetFamilyGroupForUser/v1/?access_token=${token}&steamid=${encodeURIComponent(sid)}`, request(job));
    const gid = g.response && g.response.family_groupid;
    if (!gid) return [];
    const s = await getJson(`https://api.steampowered.com/IFamilyGroupsService/GetSharedLibraryApps/v1/?access_token=${token}&family_groupid=${encodeURIComponent(gid)}&steamid=${encodeURIComponent(sid)}&include_own=true`, request(job));
    const apps = s.response?.apps || [];
    if (owners) for (const app of apps) {
      if (!Array.isArray(app?.owner_steamids)) continue;
      for (const owner of app.owner_steamids) {
        if (typeof owner !== 'string' || !/^\d{17}$/.test(owner) || owner === sid) continue;
        if (!owners.has(owner)) owners.set(owner, new Set());
        owners.get(owner).add(String(app.appid));
      }
    }
    return apps.map(x => String(x.appid));
  } catch (e) {
    if (job?.signal?.aborted) throw e;
    return Object.assign([], { failed: true });
  }
}

function parseRows(html) {
  const packLimit = typeof BUNDLE_APPS === 'number' ? BUNDLE_APPS : 5;
  const doc = new DOMParser().parseFromString(clean(html), 'text/html');
  const rows = [...doc.querySelectorAll('a.search_result_row')];
  let rejected = 0;
  const items = rows.map(a => {
    const bid = a.dataset.dsBundleid;
    const tokens = (a.dataset.dsAppid || '').split(',').filter(Boolean);
    const ids = tokens.filter(id => /^[1-9]\d{0,9}$/.test(id));
    const p = a.querySelector('[data-price-final]');
    const rawPrice = p?.dataset.priceFinal;
    const label = a.querySelector('.discount_final_price')?.textContent;
    const money = Ofertas.steamPrice(cc, rawPrice, label,
      [p?.dataset.priceCurrency, p?.dataset.currency, a.dataset.priceCurrency, a.dataset.currency],
      [p?.dataset.country, p?.dataset.cc, p?.dataset.region, a.dataset.country, a.dataset.cc, a.dataset.region]);
    const rawText = typeof rawPrice === 'string' ? rawPrice.trim() : '';
    const claimed = (rawText !== '' && rawText !== '—' && rawText !== '-') || /\d/.test(label || '');
    const invalidPrice = money.price === null && money.pendingCents == null && claimed;
    const discount = p?.dataset.discount;
    const minutes = a.dataset.durationMinutes;
    const rev = (a.querySelector('.search_review_summary')?.dataset.tooltipHtml || '');
    const y = (a.querySelector('.search_released')?.textContent || '').match(/\b(?:19|20)\d{2}\b/);
    const it = {
      ...money,
      originalCents: money.currency ? Ofertas.originalCents(p.dataset.priceOriginal,
        a.querySelector('.discount_original_price')?.textContent, money.currency) : null,
      durationMinutes: Filtros.duration(minutes),
      name: a.querySelector('.title')?.textContent.trim() || '',
      off: a.querySelector('.discount_pct')?.textContent.trim() || (/^\d{1,3}$/.test(discount) ? `${discount}%` : ''),
      ...Filtros.reviews(rev),
      year: y ? +y[0] : null
    };
    if (a.querySelector('.platform_img.linux')) it.linux = true;
    const end = Filtros.endTime(p?.dataset.discountEndDate ?? a.dataset.discountEndDate);
    if (end) it.endsAt = end;
    for (const key of ['drm', 'purchases']) {
      const value = key === 'drm' ? a.dataset.thirdPartyDrm : a.dataset.inAppPurchases;
      if (value === 'true' || value === 'false') it[key] = value === 'true';
    }
    it.offN = Ofertas.discount(it);
    if (it.offN === null || (discount != null && (!/^\d{1,3}$/.test(discount) || it.offN !== Number(discount)))) {
      it.off = '';
      it.offN = null;
    }
    it.orig = it.price != null ? (it.offN > 0 && it.offN < 100 ? it.price / (1 - it.offN / 100) : it.price) : null;
    if (bid) {
      if (invalidPrice) rejected++;
      return Object.assign(it, {
        id: 'b' + bid, bundle: true, apps: ids, url: `https://store.steampowered.com/bundle/${bid}`,
        img: a.querySelector('.search_capsule img')?.getAttribute('src') || a.querySelector('img')?.getAttribute('src') || '',
        badge: ids.length ? `Pack de ${ids.length} juegos${ids.length > packLimit ? ` · se analizan ${packLimit}` : ''}` : 'Pack'
      });
    }
    if (ids.length !== 1 || ids.length !== tokens.length) return null;
    if (invalidPrice) rejected++;
    return Object.assign(it, {
      id: ids[0], url: `https://store.steampowered.com/app/${ids[0]}`,
      img: a.querySelector('.search_capsule img')?.getAttribute('src') || `https://cdn.cloudflare.steamstatic.com/steam/apps/${ids[0]}/header.jpg`
    });
  }).filter(Boolean);
  return { items, count: rows.length, rejected };
}

let partialSearch = false, gap = 200, lanes = 3, searchCount = 500;
const defaultQueue = { active: 0, waiters: [] };
async function paced(fn, job) {
  const queue = job ? (job.queue ??= { active: 0, waiters: [] }) : defaultQueue;
  check(job);
  while (queue.active >= lanes) {
    await new Promise(r => queue.waiters.push(r));
    check(job);
  }
  queue.active++;
  try { return await fn(); }
  finally {
    try { await sleep(gap, job); }
    finally { queue.active--; queue.waiters.shift()?.(); }
  }
}

async function fetchSearch(u, job) {
  check(job);
  if (job?.stats) job.stats.requests++;
  try {
    return await Red.catalog(u, job?.signal);
  } catch (e) {
    check(job);
    gap = Math.min(2000, gap * 2); lanes = 1;
    throw e;
  }
}

async function searchStore(extra, limit = 10000, opts = {}) {
  const { job } = opts;
  check(job);
  let stopped = false;
  const incomplete = message => {
    check(job);
    if (opts.silentLimit) return;
    opts.partial = true;
    partialSearch = true;
    if (job && message) job.warning ||= message;
  };
  const P = opts.prog, tick = () => { if (P && (!job || job === searchJob)) { P.done++; if (opts.onPage) opts.onPage(); } };
  const get = async (start, strict) => {
    const u = `https://store.steampowered.com/search/results/?query&start=${start}&count=${searchCount}&cc=${cc.toLowerCase()}&l=spanish&infinite=1${extra}`;
    try {
      if (stopped) return { items: [], count: 0 };
      const { html, total } = await paced(() => fetchSearch(u, job), job);
      check(job);
      const page = Object.assign(parseRows(html), { total });
      if ((!page.count && total !== 0) || (page.count && total === 0))
        throw new Error('Steam devolvió un catálogo incoherente.');
      const needsPrices = !extra.includes('&tags=');
      const missing = needsPrices && page.items.some(g => g.pendingCents != null)
        ? await ConfirmarPrecios.lote(page.items, cc, job?.signal) : 0;
      check(job);
      if (needsPrices && (missing || page.rejected)) incomplete('Hay precios sin confirmar para esta región.');
      opts.onRows?.(page.items);
      return page;
    } catch (e) {
      if (strict) throw e;
      stopped = true;
      incomplete(e.message);
      return { items: [], count: 0, total: null };
    } finally { tick(); }
  };
  if (P && !opts.estimated) P.planned += 1;
  // se pide una página grande; si Steam no la admite, se vuelve a 100
  const first = await get(0, true).catch(async e => {
    check(job);
    if (!e.limited && [400, 413].includes(e.http) && searchCount > 100) {
      searchCount = 100;
      return get(0, true);
    }
    throw e;
  });
  check(job);
  const out = new Map();
  first.items.forEach(i => out.set(i.id, i));
  if (!first.count) {
    if (first.total !== 0) incomplete();
    return [];
  }
  if (opts.skipOver && first.total !== null && first.total > opts.skipOver) {   // etiqueta demasiado común: no aporta
    if (P && opts.estimated) P.planned -= 1;
    return null;
  }
  const step = first.count;
  if (first.total === null) {   // sin total: se pagina hasta que no salgan juegos nuevos
    incomplete();
    for (let s = step; s < limit; s += step) {
      if (P && !opts.estimated) P.planned += 1;
      const p = await get(s), before = out.size;
      p.items.forEach(i => out.set(i.id, i));
      if (!p.count || out.size === before) break;
    }
  } else {
    const starts = [];
    for (let s = step; s < Math.min(first.total, limit); s += step) starts.push(s);
    if (P) P.planned += opts.estimated ? starts.length - 1 : starts.length;
    if (first.total > limit && first.count < first.total) incomplete();
    const pages = new Array(starts.length);
    await pool([...starts.keys()], 3, async i => { pages[i] = await get(starts[i]); }, job);
    check(job);
    pages.forEach((p, i) => {
      if (p.total !== first.total || p.count < Math.min(step, first.total - starts[i])) incomplete();
      const before = out.size;
      p.items.forEach(item => out.set(item.id, item));
      if (p.count && out.size === before) incomplete();
    });
  }
  return [...out.values()];
}

function cachedOffers(entries, region, ceiling, packs, now) {
  // Las entradas anteriores al 7.6 inferían la moneda a partir del país.
  const currency = Ofertas.currencyFor(region);
  return Array.isArray(entries) && entries.find(e => e?.pricesVerified === true && e.region === region && e.packs === packs &&
    e.ceiling >= ceiling && e.t <= now && now - e.t < CACHE_MS && Array.isArray(e.items) &&
    e.items.every(item => item && (item.region == null || item.region === region) &&
      (item.country == null || item.country === region) && Ofertas.currentCents(item, currency) > 0));
}

function updateCache(entries, next) {
  const kept = [], encoder = new TextEncoder();
  let bytes = 0;
  for (const e of [{ ...next, pricesVerified: true }, ...(Array.isArray(entries) ? entries : [])]) {
    if (!e?.pricesVerified) continue;
    if (next.t - e.t >= CACHE_MS || cachedOffers(kept, e.region, e.ceiling, e.packs, next.t)) continue;
    const size = encoder.encode(JSON.stringify(e)).length;
    if (bytes + size > 4 * 1024 * 1024) continue;
    kept.push(e);
    bytes += size;
    if (kept.length === 6) break;
  }
  return kept;
}

async function loadDeals(ceiling, withPacks, job) {
  const region = cc;
  let { dc } = await store.get('dc');
  check(job);
  let changed = false;
  // Las páginas de packs pueden estar limitadas aunque los juegos estén completos.
  async function category(packs) {
    const hit = !job?.refresh && cachedOffers(dc, region, ceiling, packs, Date.now());
    if (hit) {
      if (job?.stats) job.stats.cacheHits++;
      // Antes de 7.4 se guardaba cero también cuando faltaba el recuento.
      const items = hit.reviewCounts ? hit.items : hit.items.map(g => g.votes === 0 ? { ...g, votes: null } : g);
      job?.onRows?.(items);
      return items;
    }
    const opts = { job, prog: DP, onRows: job?.onRows, onPage: () => setBarMax(35 * DP.done / Math.max(1, DP.planned)) };
    const query = packs ? '&category1=996' : '&specials=1&category1=998';
    const rows = await searchStore(query + '&maxprice=' + ceiling, packs ? 400 : 10000, opts);
    check(job);
    const items = rows.filter(c => Ofertas.currentCents(c, Ofertas.currencyFor(region)) > 0 &&
      c.price <= ceiling && (!c.bundle || Ofertas.discount(c) > 0));
    if (!opts.partial) {
      dc = updateCache(dc, { region, ceiling, packs, items, reviewCounts: true, t: Date.now() });
      changed = true;
    }
    return items;
  }
  const [games, packs] = await Promise.allSettled([category(false), withPacks ? category(true) : []]);
  check(job);
  if (changed && job) job.staged.dc = dc;
  else if (changed) {
    try { await chrome.storage.local.set({ dc }); }
    catch (err) { check(job); await logErr(err, 'caché de ofertas'); }
  }
  check(job);
  if (games.status === 'rejected' && !packs.value?.length) throw games.reason;
  for (const result of [games, packs]) {
    if (result.status !== 'rejected') continue;
    partialSearch = true;
    if (job) job.warning ||= result.reason?.message;
  }
  // La caché se escribe al confirmar la búsqueda. Las anotaciones de cuenta,
  // afinidad y biblioteca pertenecen solo a las tarjetas de esta página.
  return (games.value || []).concat(packs.value || []).map(row => ({ ...row }));
}

const SIMILAR_BROAD = new Set(['action', 'adventure', 'casual', 'indie', 'multiplayer',
  'singleplayer', 'simulation', 'strategy', 'rpg', 'free to play']);
async function similarCandidatesByTags(refTags, max, job) {
  const dict = await tagIds(job);
  const specific = refTags.filter(t => !SIMILAR_BROAD.has(t.toLowerCase()));
  const names = [...new Set(specific.length ? specific : refTags)].slice(0, 3);
  const ids = [...new Set(names.map(name => dict[name.toLowerCase()]?.id).filter(Boolean))];
  const rows = [];
  for (const id of ids) {
    check(job);
    try {
      const found = await searchStore(`&category1=998&maxprice=${Math.ceil(max)}&tags=${id}`, 100,
        { job, silentLimit: true });
      check(job);
      rows.push(...found);
    } catch (error) { check(job); }
  }
  if (!ids.length) {
    const fallback = await searchStore(`&category1=998&maxprice=${Math.ceil(max)}`, 100,
      { job, silentLimit: true }).catch(error => { check(job); return []; });
    check(job);
    rows.push(...fallback);
  }
  const unique = dedupe(rows);
  const pending = unique.filter(c => c.pendingCents != null);
  if (pending.length) {
    try { await ConfirmarPrecios.lote(pending, cc, job?.signal); }
    catch (error) { check(job); logErr(error); }
  }
  check(job);
  return unique;
}

/* ---------- puntuación y filtros ---------- */
function setTags(c, tags) {
  c.tagList = [...new Set(tags)];
  c.top = c.tagList.slice(0, 6).join(', ') || 'Sin etiquetas disponibles';
  c.like = likeOf(c.tagList);
  if (c.features) Filtros.enrich(c, c.features);
}
const packApps = c => Array.isArray(c.apps) ? c.apps.slice(0, BUNDLE_APPS) : [];
const appIds = c => c.bundle ? packApps(c) : [c.id];
async function loadItemTags(c, map, allowLookup, job) {
  const parts = [];
  for (const id of appIds(c)) {
    check(job);
    let tags = map[id];
    if (!tags?.length && allowLookup()) {
      try { tags = Object.keys((await tagsOf(id, false, job)).tags); } catch { check(job); }
    }
    parts.push(tags || []);
  }
  check(job);
  if (c.bundle) c.parts = parts;
  setTags(c, parts.flat());
}
function currentModel() {
  return Gustos.model(ctx.p, votes, ctx.wishIds, ctx.sources);
}
function markOwned(c) {
  if (!c.bundle) { if (ctx.ownedIds.has(c.id)) c.badge = 'En tu biblioteca'; return !ctx.ownedIds.has(c.id); }
  const n = c.apps.filter(id => ctx.ownedIds.has(id)).length;
  if (c.apps.length && n === c.apps.length) { c.badge = 'Ya tienes todo el pack'; return false; }
  if (n) c.badge += ` · ya tienes ${n}`;
  return true;
}
// Índices de ELanguage de Steam. El cero corresponde al inglés.
const languageNames = ['Inglés', 'Alemán', 'Francés', 'Italiano', 'Coreano', 'Español de España',
  'Chino simplificado', 'Chino tradicional', 'Ruso', 'Tailandés', 'Japonés', 'Portugués de Portugal',
  'Polaco', 'Danés', 'Neerlandés', 'Finés', 'Noruego', 'Sueco', 'Rumano', 'Turco', 'Húngaro',
  'Checo', 'Portugués de Brasil', 'Búlgaro', 'Griego', 'Ucraniano', 'Español de Latinoamérica',
  'Vietnamita', 'Indonesio'];
const yes = { yes: 'Sí' }, yesNo = { ...yes, no: 'No' };
const featureChoices = {
  text: languageNames, voice: languageNames, localCoop: yes, onlineCoop: yes, multi: yes,
  pad: { any: 'Compatible', full: 'Compatibilidad total' },
  deck: { playable: 'Jugable o verificado', verified: 'Verificado' },
  linux: yes, early: yesNo, purchases: yesNo, drm: yesNo,
  minReviews: { 10: '10', 50: '50', 100: '100', 500: '500', 1000: '1.000', 5000: '5.000', 10000: '10.000', 100000: '100.000' },
  duration: { '-120': 'Hasta 2 h', '-300': 'Hasta 5 h', '-600': 'Hasta 10 h', '-1200': 'Hasta 20 h',
    600: 'Desde 10 h', 1200: 'Desde 20 h', 3000: 'Desde 50 h', 6000: 'Desde 100 h' },
  ends: { 24: 'En las próximas 24 h', 48: 'En las próximas 48 h', 72: 'En las próximas 72 h', 168: 'En los próximos 7 días' }
};
const featureKeys = Object.keys(featureChoices);
function validFeatures(data) {
  return data && typeof data === 'object' && !Array.isArray(data) &&
    Object.entries(data).every(([k, v]) => k === 'allowUnknown' ? typeof v === 'boolean' :
      featureKeys.includes(k) && typeof v === 'string' && Object.keys(featureChoices[k]).includes(v));
}
function readFeatures() {
  const data = Object.fromEntries(featureEntries());
  if ($('allowUnknown').checked) data.allowUnknown = true;
  return data;
}
function featureEntries() {
  return featureKeys.filter(k => $(k).value).map(k => [k, $(k).value]);
}
function setFeatures(data = {}) {
  for (const k of featureKeys) $(k).value = data[k] ?? '';
  $('allowUnknown').checked = data.allowUnknown === true;
  const count = featureEntries().length;
  $('featureCount').textContent = count ? '(' + count + ')' : '';
  if (count) $('featuresPanel').open = true;
}
// Las pestañas comparten la misma zona local. Leer dentro del bloqueo y
// aplicar la operación al último valor evita sustituir una lista por una copia antigua.
const withSettingsLock = write => globalThis.navigator?.locks
  ? navigator.locks.request('steam-ofertas-settings', write) : write();
const saveSettings = data => withSettingsLock(() => store.set(data));
function updateSetting(key, fallback, update) {
  return withSettingsLock(async () => {
    const current = (await store.get(key))[key] ?? fallback;
    const next = update(current);
    await store.set({ [key]: next });
    return next;
  });
}
function setupFeatures(data) {
  function change(key) {
    const features = readFeatures();
    setFeatures(features);
    page = 1;
    if (done.length) view();
    if (!key) return saveSettings({ features });
    return updateSetting('features', {}, current => {
      if (key in features) current[key] = features[key];
      else delete current[key];
      return current;
    });
  }
  for (const [k, choices] of Object.entries(featureChoices)) {
    const entries = Object.entries(choices);
    if (choices === languageNames) entries.sort((a, b) => a[1].localeCompare(b[1], 'es'));
    if (k === 'duration') entries.sort((a, b) => (a[0] > 0) - (b[0] > 0) || Math.abs(a[0]) - Math.abs(b[0]));
    $(k).innerHTML = '<option value="">Sin filtro</option>' +
      entries.map(([value, name]) => '<option value="' + value + '">' + esc(name) + '</option>').join('');
    $(k).onchange = () => change(k);
  }
  $('allowUnknown').onchange = () => change('allowUnknown');
  $('clearFeatures').onclick = () => { setFeatures(); return change(); };
  $('editFeatures').onclick = e => {
    e?.preventDefault?.();
    $('featuresPanel').open = true;
    $('featuresPanel').querySelector?.('summary')?.focus?.();
  };
  setFeatures(validFeatures(data) ? data : {});
}
const dealInputs = ['max', 'minUser', 'minPress', 'yFrom', 'yTo', 'minOff'];
const readDealInputs = () => Object.fromEntries(dealInputs.map(k => [k, $(k).value]));
const hasFilters = () => dealInputs.some(k => k !== 'max' && $(k).value);
function setDealInputs(values) {
  for (const k of dealInputs) $(k).value = String(values[k] ?? (k === 'max' ? $('max').value : ''));
  if (typeof values.packs === 'boolean') $('packs').checked = values.packs;
  $('advanced').open = hasFilters();
}
const readFilters = () => ({
  minOff: num($('minOff').value) || 0, minUser: num($('minUser').value) || 0, minPress: num($('minPress').value) || 0,
  yFrom: parseInt($('yFrom').value) || 0, yTo: parseInt($('yTo').value) || 9999
});
function passes(c, f) {
  if (f.minOff && !(Ofertas.discount(c) >= f.minOff)) return false;
  if (c.bundle) return true;
  if (f.minUser && (c.pct == null || c.pct < f.minUser)) return false;
  if ((f.yFrom > 0 || f.yTo < 9999) && (!c.year || c.year < f.yFrom || c.year > f.yTo)) return false;
  return true;
}
// Quita repetidos: mismo nombre y mismo precio (a igualdad, se queda el juego suelto antes que el pack)
const normName = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const ROMAN_END = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const normSequel = s => s.replace(/(viii|vii|iii|ii|iv|vi|ix|x|v)$/, m => ROMAN_END[m] || m);
const REFERENCE_EDITION = /^(?:the)?(?:finalcut|remastered|remake|definitive|complete|goty|gameoftheyear|deluxe|ultimate|enhanced|edition|hd|collection|directorscut|preparetodieedition)/;
function referenceScore(candidate, query) {
  const target = normName(query), targetSeq = normSequel(target);
  const name = normName(candidate.name), seq = normSequel(name);
  if (name === target || seq === targetSeq) return 0;
  const base = seq.startsWith(targetSeq) ? [seq, targetSeq] :
    name.startsWith(target) ? [name, target] : null;
  if (!base) return seq.includes(targetSeq) || name.includes(target) ? 5 : 10;
  const rest = base[0].slice(base[1].length);
  if (!rest) return 0;
  if (REFERENCE_EDITION.test(rest)) return 1;
  if (/^(?:viii|vii|iii|ii|iv|vi|ix|x|v|\d)/.test(rest)) return 4;
  return 2;
}
function dedupe(list) {
  const seen = new Map();
  for (const c of list) {
    const k = normName(c.name) + '|' + c.price;
    const old = seen.get(k);
    if (!old || (old.bundle && !c.bundle)) seen.set(k, c);
  }
  return [...seen.values()];
}
const sortDone = () => done.sort((a, b) => b.s - a.s);

let votes = {}, autoSort = true;
function applyVotes() {
  if (!done.length) return;
  if (ctx) {
    const model = currentModel();
    done.forEach(g => Gustos.rate(g, model));
    if (mode === 'deals' && autoSort) $('sort').value = done.every(g => g.noData) ? 'off' : 'aff';
  } else {
    const weights = Gustos.profile(votes);
    done.forEach(g => Gustos.apply(g, votes, weights));
  }
}
function showVotes(next) {
  votes = next;
  $('resetVotes').hidden = !Object.keys(votes).length;
  summarizeProfile();
  if (searchJob) return;
  applyVotes();
  view();
}
async function saveVotes(update) {
  const write = async () => {
    const current = (await store.get('votes')).votes || {};
    const next = typeof update === 'function' ? update(current) : update;
    await chrome.storage.local.set({ votes: next });
    showVotes(next);
  };
  try {
    if (globalThis.navigator?.locks) await navigator.locks.request('steam-ofertas-votes', write);
    else await write();
  } catch (error) { status('No se pudo guardar tu valoración.'); return; }
  status($('resetVotes').hidden ? 'Valoraciones restablecidas.' :
    'Afinidad actualizada. Pulsa de nuevo la opción marcada para quitar tu valoración.');
}

/* ---------- perfiles locales: solo se guardan los ajustes explícitos ---------- */
const sourceFields = ['history', 'recent', 'desired'];
const defaults = name => ({ name, history: 55, recent: 30, desired: 15, factors: [] });
let profiles = { active: 0, items: [defaults('Principal')] };
let profileDraft, creatingProfile = false;
const selectedProfile = () => profiles.items[profiles.active];
const withProfileLock = write => globalThis.navigator?.locks
  ? navigator.locks.request('steam-ofertas-profiles', write) : write();

function parseProfiles(data) {
  const invalid = () => { throw new Error('Revisa el nombre, las etiquetas y los pesos enteros entre 0 y 100.'); };
  if (!Array.isArray(data?.items) || !Number.isInteger(data.active) || !data.items[data.active]) invalid();
  const names = new Set();
  const items = data.items.map(item => {
    if (typeof item?.name !== 'string' || !item.name.trim() || item.name.length > 40 ||
        names.has(item.name.trim().toLowerCase()) || !Array.isArray(item.factors)) invalid();
    names.add(item.name.trim().toLowerCase());
    const result = defaults(item.name.trim());
    for (const field of sourceFields) {
      const n = item[field];
      if (!Number.isInteger(n) || n < 0 || n > 100) invalid();
      result[field] = n;
    }
    const seen = new Set();
    for (const pair of item.factors) {
      if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' ||
          !pair[0].trim() || seen.has(pair[0]) || ![0, 0.5, 2].includes(pair[1])) invalid();
      seen.add(pair[0]);
      result.factors.push([pair[0], pair[1]]);
    }
    return result;
  });
  return { active: data.active, items };
}
function summarizeProfile() {
  const signs = Object.values(votes).map(v => v.sign);
  const counts = `Votos locales · ${signs.filter(s => s > 0).length} a favor, ${signs.filter(s => s < 0).length} en contra.`;
  const sample = ctx?.sample;
  $('profileSummary').textContent = sample
    ? `Muestra · ${sample.history.length} del historial, ${sample.recent.length} recientes y ${sample.desired.length} de la wishlist. ${counts}` + profileHint()
    : `${counts} Busca ofertas o un juego para analizar tu biblioteca.`;
}
function editProfile(profile = selectedProfile(), create = false) {
  creatingProfile = create;
  profileDraft = new Map(profile.factors);
  $('profileName').value = profile.name;
  for (const field of sourceFields) $(field).value = String(profile[field]);
  refreshAnalysis();
}
function refreshAnalysis() {
  summarizeProfile();
  // Mantener editables las etiquetas a las que se haya dado peso cero.
  const learned = ctx?.sample ? Gustos.learn(ctx.sample, cache) : { p: {}, sources: {} };
  const tags = [...new Set([...Object.keys(learned.p), ...profileDraft.keys()])];
  const choices = [[1, 'Normal'], [2, 'Doble'], [0.5, 'Mitad'], [0, 'Ignorar']];
  $('profileTags').innerHTML = tags.map(tag => {
    const sources = Object.hasOwn(learned.sources, tag) ? learned.sources[tag].join(', ') : 'Sin datos en la muestra';
    const value = !creatingProfile && ctx && Object.hasOwn(ctx.p, tag) ? Math.round(ctx.p[tag] * 100) + ' %' : '—';
    return `<label class="tagWeight"><span>${esc(tag)} · ${value}<small>${esc(sources)}</small></span>
      <select data-tag="${esc(tag)}">${choices.map(([factor, name]) =>
        `<option value="${factor}"${factor === (profileDraft.get(tag) ?? 1) ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
  }).join('') || '<p class="hint">Aún no hay etiquetas en la muestra. Puedes ajustar los pesos de las fuentes y valorar juegos.</p>';
}
function renderProfile() {
  $('profile').innerHTML = profiles.items.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('');
  $('profile').value = String(profiles.active);
  editProfile();
}
function hasProfileDraft() {
  const active = selectedProfile();
  return creatingProfile || $('profileName').value !== active.name ||
    sourceFields.some(k => $(k).value !== String(active[k])) ||
    JSON.stringify([...profileDraft]) !== JSON.stringify(active.factors);
}
async function changeProfile(next) {
  if (searchJob || $('profile').disabled) return;
  const message = $('profileStatus');
  let valid;
  try { valid = parseProfiles(next); }
  catch (error) {
    message.textContent = 'Usa un nombre único de hasta 40 caracteres y pesos enteros entre 0 y 100.';
    return;
  }
  const focus = document.activeElement;
  setBusy(true);
  try {
    const learned = ctx?.sample && Gustos.learn(ctx.sample, cache, valid.items[valid.active]);
    const data = { profiles: valid };
    // onChanged puede actualizar profiles mientras esperamos el bloqueo.
    const expectedItems = JSON.stringify(profiles.items);
    const written = await withProfileLock(async () => {
      const current = await store.get(['profiles', 'profileAt']);
      if (current.profiles && JSON.stringify(parseProfiles(current.profiles).items) !== expectedItems) {
        $('profile').value = String(profiles.active);
        message.textContent = 'Los perfiles han cambiado en otra pestaña. Recarga la página para verlos antes de guardar.';
        return false;
      }
      if (learned && ctx.searchAt && current.profileAt === ctx.searchAt) {
        data.profP = learned.p;
        data.profDenom = Gustos.model(learned.p, votes, ctx.wishIds).denom;
      }
      await chrome.storage.local.set(data);
      return true;
    });
    if (!written) return;
    profiles = valid;
    if (learned) Object.assign(ctx, learned);
    renderProfile();
    applyVotes();
    page = 1;
    if (done.length) {
      view();
      status(`Afinidad recalculada con el perfil «${selectedProfile().name}».` + profileHint());
    }
    message.textContent = `Perfil «${selectedProfile().name}» activo. ` +
      (data.profP ? 'Aviso diario actualizado.' : 'Busca ofertas para actualizar el aviso diario.');
  } catch {
    $('profile').value = String(profiles.active);
    message.textContent = 'No se pudo guardar el perfil. Inténtalo de nuevo.';
  } finally {
    setBusy(false);
    if (document.activeElement === document.body && focus) focus.focus();
  }
}
function setupProfiles(savedProfiles) {
  if (savedProfiles) {
    try { profiles = parseProfiles(savedProfiles); }
    catch { $('profileStatus').textContent = 'No se pudieron leer los perfiles. Se usan los pesos iniciales.'; }
  }
  renderProfile();
  $('profile').onchange = () => changeProfile({ ...profiles, active: Number($('profile').value) });
  $('newProfile').onclick = () => {
    editProfile(defaults(''), true);
    $('analysis').open = true;
    $('profileStatus').textContent = 'Escribe un nombre nuevo y guarda el perfil para activarlo.';
    $('profileName').focus();
  };
  $('profileTags').onchange = e => {
    const { tag } = e.target.dataset, factor = Number(e.target.value);
    if (factor === 1) profileDraft.delete(tag);
    else profileDraft.set(tag, factor);
  };
  $('defaultProfile').onclick = () => {
    editProfile(defaults($('profileName').value), creatingProfile);
    $('profileStatus').textContent = 'Pesos iniciales recuperados. Guarda el perfil para aplicarlos.';
  };
  $('undoProfile').onclick = () => { renderProfile(); $('profileStatus').textContent = 'Cambios descartados.'; };
  $('saveProfile').onclick = () => {
    const items = [...profiles.items], active = creatingProfile ? items.length : profiles.active;
    const item = { name: $('profileName').value, factors: [...profileDraft] };
    for (const field of sourceFields) item[field] = $(field).value.trim() ? Number($(field).value) : NaN;
    items[active] = item;
    return changeProfile({ active, items });
  };
}

/* ---------- pintar ---------- */
const offerFor = game => Ofertas.evaluate(game, lows[game.id], cc, REGIONS[cc][1]);
const scoreText = score => score === null ? '—' : score + '/100';
const discountText = off => off === null ? '' : off === 0 ? '0%' : `−${off}%`;
function qualitySource(offer) {
  if (offer.quality === null) return '';
  if (!offer.low) return ' (solo descuento)';
  return offer.off === null ? ' (solo mínimo)' : '';
}
function historyText(game, offer) {
  const { low, differenceCents } = offer;
  if (!low) {
    if (game.bundle) return 'Sin historial de packs';
    if (offer.priceCents === null) return 'Precio de Steam no disponible';
    if (historyJob?.ids.has(String(game.id)) && lows[game.id] === undefined) return 'Consultando el mínimo histórico…';
    return 'Sin mínimo histórico comparable';
  }
  const info = [`IsThereAnyDeal (${low.region}, ${low.currency}) · mínimo histórico entre tiendas ${eur(low.amountCents / 100)}`];
  if (low.shop) info.push(low.shop);
  if (low.date) info.push(low.date);
  if (low.regularCents !== null) info.push(`precio de lista entonces ${eur(low.regularCents / 100)}`);
  if (low.cut !== null) info.push(`descuento entonces ${low.cut} %`);
  if (differenceCents) info.push(`Steam está ${eur(Math.abs(differenceCents) / 100)} ${differenceCents > 0 ? 'por encima' : 'por debajo'}`);
  return info.join(' · ');
}

function featureWarning(g, filters, now) {
  return filters.length && Filtros.match(g, filters, now) === null ? 'Coincidencia sin confirmar' : '';
}
function featureCard(g, filters, now) {
  if (g.bundle) return '';
  const f = g.features || {};
  const yesNoText = value => value == null ? '—' : value ? 'Sí' : 'No';
  const languages = kind => Object.entries(f.languages || {}).filter(([, v]) => v[kind] === true)
    .map(([code]) => languageNames[code]).filter(Boolean).join(', ') || '—';
  const end = g.endsAt ? new Date(g.endsAt).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const rows = [
    ['Textos o subtítulos', languages('text')], ['Voces', languages('voice')],
    ['Cooperativo local', yesNoText(f.localCoop)], ['Cooperativo en línea', yesNoText(f.onlineCoop)],
    ['Multijugador', yesNoText(f.multi)], ['Mando', { full: 'Total', partial: 'Parcial', supported: 'Compatible' }[f.pad] || '—'],
    ['Steam Deck', { verified: 'Verificado', playable: 'Jugable', unsupported: 'No compatible' }[f.deck] || '—'],
    ['Linux', yesNoText(f.linux)], ['Reseñas', g.votes?.toLocaleString('es-ES') ?? '—'],
    ['Acceso anticipado', yesNoText(f.early)], ['Duración', g.durationMinutes ? durationText(g.durationMinutes) : '—'],
    ['Compras internas', yesNoText(f.purchases)], ['DRM de terceros', yesNoText(f.drm)],
    ['Fin de oferta (hora local)', end]
  ];
  const warning = featureWarning(g, filters, now);
  return `<details class="features"><summary data-focus="features-${esc(g.id)}">Características${warning ? ' · ' + warning : ''}</summary>
    <ul>${rows.map(([label, value]) => `<li>${label} · ${esc(value)}</li>`).join('')}</ul>
    <span>— Dato desconocido. Los modos de juego también pueden proceder de etiquetas.</span></details>`;
}
function render(items, preview = false) {
  const filters = featureEntries(), now = Date.now(), common = mode === 'common';
  const active = document.activeElement;
  const focusKey = $('list').contains?.(active) && active?.dataset?.focus;
  const watching = new Set(wish.map(w => w.id));
  const priceHtml = offer => offer.priceCents === null ? '—' : offer.priceCents === 0 ? '<b>Gratis</b>' : `<b>${eur(offer.priceCents / 100)}</b>`;
  $('list').innerHTML = items.map(g => {
    const bits = [];
    if (g.year) bits.push(g.year);
    const kl = (mode === 'manual' || mode === 'similar' || fullTags || $('kind').value || queriedTags.has('Indie')) && kindOf(g);
    if (kl) bits.push(KIND_LABEL[kl]);
    if (g.pct != null) bits.push(`${g.pct}% usuarios${g.votes ? ` (${g.votes.toLocaleString('es-ES')})` : ''}`);
    if (g.press != null) bits.push(`Metacritic ${g.press}`);
    const offer = offerFor(g);
    const metric = mode === 'similar'
      ? { label: 'Parecido', value: g.similar ? g.similar.percent + '%' : '—' }
      : { label: 'Afinidad', value: g.pending ? '…' : offer.affinity === null ? '—' : offer.affinity + '%' };
    const w = preview || common || g.bundle ? '' : watching.has(g.id)
      ? '<button class="wbtn" disabled>✓ Vigilando</button>'
      : `<button class="wbtn" data-focus="watch-${esc(g.id)}" aria-label="Vigilar ${esc(g.name)}" title="Avisarme cuando baje de precio" data-id="${esc(g.id)}" data-name="${esc(g.name)}" data-img="${esc(safeImg(g.img))}">★ Vigilar</button>`;
    const sw = preview || common ? '' : steamWishLink(g);
    const hide = !preview && mode === 'deals' ? `<button class="hbtn" data-focus="hide-${esc(g.id)}" aria-label="Ocultar ${esc(g.name)}" data-hide="${esc(g.id)}">✕ Ocultar</button>` : '';
    const pref = preview || g.bundle ? '' : [1, -1].map(sign =>
      `<button class="sec pref" data-focus="vote-${esc(g.id)}-${sign}" aria-label="${sign > 0 ? 'Más como este' : 'Menos como este'} · ${esc(g.name)}" data-game="${esc(g.id)}" data-sign="${sign}" aria-pressed="${votes[g.id]?.sign === sign}">${sign > 0 ? 'Más como este' : 'Menos como este'}</button>`).join('');
    return `<article class="game" aria-label="${esc(g.name)}">
      <a class="thumb" tabindex="-1" aria-label="Abrir ${esc(g.name)} en Steam" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><img src="${esc(safeImg(g.img))}" data-id="${g.bundle ? '' : esc(g.id)}" alt="" loading="lazy"></a>
      <div><a class="name" data-focus="name-${esc(g.id)}" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><b>${esc(g.name)}</b></a>${g.isNew ? ' <span class="newb">Nuevo</span>' : ''}${g.wished ? ' <span class="wishb">♥ En tu wishlist</span>' : ''}
        ${g.badge ? `<div class="meta">${esc(g.badge)}</div>` : ''}
        <div class="tags">${esc(g.top)}</div>
        ${g.similar ? `<div class="why">Parecido a ${esc(g.similar.name)}: ${g.similar.percent} %${g.similar.shared.length ? ` · ${esc(g.similar.shared.join(', '))}` : ''}</div>` : ''}
        ${g.why && g.why.length ? `<div class="why">Encaja por: ${esc(g.why.join(', '))}</div>` : ''}
        ${g.like ? `<div class="why">Se parece a ${esc(g.like.name)} (${g.like.hours} h)</div>` : ''}
        ${g.adjustment ? `<div class="why">${esc(g.adjustment)}</div>` : ''}
        <div class="meta">${esc(bits.join(' · '))}</div>
        ${preview ? '' : featureCard(g, filters, now)}
        ${common ? '' : `<div class="scores"><span>Calidad del precio <b>${scoreText(offer.quality)}</b>${qualitySource(offer)}</span>
          <span>Recomendación <b>${g.pending ? '…' : scoreText(offer.recommendation)}</b></span></div>`}
        ${preview || common ? '' : `<div class="meta">${esc(historyText(g, offer))}</div>`}${pref}</div>
      <div class="right"><span class="hint">${metric.label}</span><div class="aff">${metric.value}</div>
        ${common ? '' : `<div class="pr">${offer.off !== null ? `<span class="off">${discountText(offer.off)}</span>` : ''}${priceHtml(offer)}</div>`}
        ${offer.isLow ? `<div class="low">★ ${offer.differenceCents === 0 ? 'Iguala el mínimo histórico' : 'Mejora el mínimo histórico'}</div>` : ''}${w}${sw}${hide}</div>
    </article>`;
  }).join('');
  if (focusKey) restoreFocus($('list'), focusKey, items.length ? $('list') : $('results'));
}
function restoreFocus(container, key, fallback) {
  const match = [...container.querySelectorAll('[data-focus]')].find(el => el.dataset.focus === key);
  (match || fallback).focus();
  return match;
}
function pagerHtml(n) {
  if (n <= 1) return '';
  const ps = [...new Set([1, n, page - 1, page, page + 1].filter(p => p >= 1 && p <= n))].sort((a, b) => a - b);
  let h = '', prev = 0;
  for (const p of ps) {
    if (p - prev > 1) h += '<span>…</span>';
    h += `<button class="pg${p === page ? ' on' : ''}" data-p="${p}" aria-label="Página ${p}"${p === page ? ' aria-current="page"' : ''}>${p}</button>`;
    prev = p;
  }
  return h;
}
// Steam no clasifica indie / AA / AAA: se estima con las etiquetas «Indie» y «AAA» y con el precio original de salida
function kindOf(g) {
  if (g.bundle || g.orig == null) return null;
  const [aa, aaa] = REGIONS[cc][2], tl = g.tagList || [];
  if (tl.includes('Indie')) return 'indie';
  if (tl.includes('AAA') || g.orig >= aaa) return 'aaa';
  if (g.orig >= aa) return 'aa';
  return 'indie';
}
const KIND_LABEL = { indie: 'Indie', aa: 'AA', aaa: 'AAA' };
function matchKind(g, v) {
  const k = kindOf(g);
  if (!v) return true;
  if (!k) return false;
  return v === 'noindie' ? k !== 'indie' : k === v;
}
const SORTS = {
  aff: g => -g.s, similar: g => -(g.similarity ?? -1), rel: g => g.idx ?? 0,
  price: g => Ofertas.currentCents(g, REGIONS[cc][1]) ?? Infinity,
  quality: g => -(offerFor(g).quality ?? -1), recommendation: g => -(offerFor(g).recommendation ?? -1),
  off: g => -(Ofertas.discount(g) ?? -1), user: g => -(g.pct ?? -1), year: g => -(g.year ?? 0)
};
function candidates(stats = {}) {
  const q = $('q').value.trim().toLowerCase();
  const filters = featureEntries(), now = Date.now();
  stats.active = filters.length;
  stats.unknown = 0;
  const matches = g => {
    if (!filters.length) return true;
    const result = Filtros.match(g, filters, now);
    if (result !== null) return result;
    stats.unknown++;
    return $('allowUnknown').checked;
  };
  return done.filter(g => !(mode === 'deals' && hidden.has(g.id)) &&
    sel.every(s => g.tagList.includes(s)) && !excl.some(x => g.tagList.includes(x)) &&
    (mode === 'common' || matchKind(g, $('kind').value)) &&
    (!q || g.tagList.some(t => t.toLowerCase().includes(q))) && matches(g));
}
function filtered(games = candidates()) {
  const k = SORTS[$('sort').value] || SORTS.aff, wf = mode !== 'common' && $('wishfirst').checked;
  const items = $('onlyLows').checked ? games.filter(g => offerFor(g).isLow) : games;
  // Calcular cada puntuación una sola vez al ordenar, también tras cambiar los votos.
  return items.map(g => ({ g, rank: k(g), wished: wf && g.wished ? 1 : 0 }))
    .sort((a, b) => b.wished - a.wished || a.rank - b.rank).map(item => item.g);
}
let searchBudget = 0;
function readBudget(raw = $('max').value) {
  const value = String(raw).trim().replace(',', '.');
  const limit = Number(value);
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(value) || !(limit > 0) || !Number.isFinite(limit))
    return { error: 'Escribe un precio máximo positivo con hasta dos decimales.' };
  if (limit > 1e9) return { error: 'El presupuesto máximo admitido es ' + eur(1e9) + '.' };
  return { limit };
}
const budgetGoals = {
  afinidad: {
    hint: 'Suma las afinidades positivas de los juegos que encajan contigo.',
    requirement: 'con afinidad positiva',
    total: n => `${(n * 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} puntos de afinidad`,
    detail: g => `${Math.round(g.s * 100)}% de afinidad`
  },
  ahorro: {
    hint: 'Suma la diferencia entre el precio tachado de Steam y el actual. Requiere ambos precios en la misma moneda. Si faltan precios, prueba a actualizar los datos.',
    requirement: 'con ahorro comprobable',
    total: n => `Ahorro ${eur(n / 100)}`,
    detail: g => `antes ${eur(g.originalCents / 100)}`
  },
  cantidad: {
    hint: 'Elige el mayor número de juegos que caben, aunque falten datos de afinidad.'
  },
  variedad: {
    hint: 'Elige un juego por cada primera etiqueta distinta disponible. Las etiquetas pueden estar incompletas.',
    requirement: 'con etiquetas disponibles',
    detail: g => g.tagList[0]
  },
  calidad: {
    hint: 'Suma los puntos de calidad del precio de las tarjetas. Usa descuentos y mínimos disponibles. La combinación puede cambiar al recibir más datos.',
    requirement: 'con puntos de calidad del precio',
    total: n => `${n} puntos de calidad del precio`,
    detail: g => `Calidad del precio ${scoreText(g.quality)}`
  },
  duracion: {
    hint: 'Suma solo duraciones conocidas. Las horas de tu biblioteca no indican la duración de un juego.',
    requirement: 'con duración conocida',
    total: n => `Duración ${durationText(n)}`,
    detail: g => durationText(g.durationMinutes)
  }
};
function durationText(minutes) {
  return [minutes >= 60 && Math.floor(minutes / 60) + ' h', minutes % 60 && minutes % 60 + ' min'].filter(Boolean).join(' ');
}
function resetBudgetPages() {
  $('budgetPages').hidden = true;
  $('budgetPrev').onclick = $('budgetNext').onclick = null;
}
const budgetMetrics = {
  afinidad: 'afinidad', ahorro: 'ahorro', cantidad: 'juegos', variedad: 'etiquetas',
  calidad: 'puntos de calidad', duracion: 'duración'
};
function budgetDelta(objetivo, diff) {
  if (objetivo === 'afinidad') {
    const points = diff * 100;
    return points.toLocaleString('es-ES', { maximumFractionDigits: Math.abs(points) < 0.01 ? 6 : 2 });
  }
  if (objetivo === 'ahorro') return eur(diff / 100);
  if (objetivo === 'duracion') return durationText(Math.round(diff));
  return String(Math.round(diff));
}
function budgetGain(objetivo, diff) {
  if (objetivo === 'cantidad') {
    const n = Math.round(diff);
    return `${n} juego${n === 1 ? '' : 's'}`;
  }
  if (objetivo === 'variedad') {
    const n = Math.round(diff);
    return `${n} etiqueta${n === 1 ? '' : 's'}`;
  }
  return `${budgetDelta(objetivo, diff)} de ${budgetMetrics[objetivo] || 'valor'}`;
}
function showCombination({ juegos, totalCentimos, saldoCentimos, valorTotal }, goal, individual, objetivo) {
  const output = $('budgetResult');
  const totals = `Total ${eur(totalCentimos / 100)} · Saldo ${eur(saldoCentimos / 100)}`;
  if (!juegos.length) {
    const tip = goal.requirement ? 'Prueba «Cantidad de juegos» o cambia los filtros.' : 'Revisa el precio máximo o los filtros.';
    output.textContent = `Ningún juego ${goal.requirement || 'disponible'} cabe en el presupuesto con estos filtros. ${tip} ${totals}`;
    return;
  }
  const count = juegos.length === 1 ? '1 juego' : `${juegos.length} juegos`;
  const summary = goal.total ? `${count} · ${goal.total(valorTotal)}` : count;
  const goalKey = objetivo || $('budgetGoal').value || 'afinidad';
  let comparison = '';
  if (individual) {
    const metric = budgetMetrics[goalKey] || 'valor';
    const individualValue = goal.total ? goal.total(individual.valorTotal) :
      goalKey === 'cantidad' ? '1 juego' :
      goalKey === 'variedad' ? (goal.detail?.(individual.juego) || '1 etiqueta') : '';
    const parts = [`Mejor opción individual: <strong>${esc(individual.juego.name)}</strong> · ${eur(individual.totalCentimos / 100)}`];
    if (individualValue) parts.push(esc(individualValue));
    parts.push(`Saldo ${eur(individual.saldoCentimos / 100)}`);
    const diff = valorTotal - individual.valorTotal;
    const spendDiff = totalCentimos - individual.totalCentimos;
    let verdict;
    if (diff > 1e-12) {
      const spend = spendDiff > 0 ? ` por ${eur(spendDiff / 100)} más` :
        spendDiff < 0 ? ` y gasta ${eur(-spendDiff / 100)} menos` : ' al mismo gasto';
      verdict = `La combinación consigue +${budgetGain(goalKey, diff)}${spend}.`;
    } else if (Math.abs(diff) <= 1e-12) {
      if (spendDiff < 0) verdict = `Misma ${metric}, pero la combinación gasta ${eur(-spendDiff / 100)} menos.`;
      else if (spendDiff > 0) verdict = `Misma ${metric}, pero la combinación gasta ${eur(spendDiff / 100)} más.`;
      else verdict = `Misma ${metric} y el mismo gasto.`;
    } else {
      verdict = `La mejor opción individual consigue +${budgetGain(goalKey, -diff)}.`;
    }
    comparison = `<div class="compare">${parts.join(' · ')}. ${verdict}</div>`;
  }
  // Mantener acotado el DOM incluso cuando el presupuesto permite miles de juegos.
  const size = 50;
  let start = 0;
  const prev = $('budgetPrev'), next = $('budgetNext');
  const filters = featureEntries(), now = Date.now();
  function draw() {
    const end = Math.min(start + size, juegos.length);
    const range = juegos.length > size ? ` · Mostrando ${start + 1}–${end}` : '';
    const rows = juegos.slice(start, end).map(g => {
      const detail = [goal.detail?.(g), featureWarning(g, filters, now)].filter(Boolean).map(s => ' · ' + esc(s)).join('');
      return `<li><a href="https://store.steampowered.com/app/${esc(g.id)}" target="_blank" rel="noopener noreferrer">${esc(g.name)}</a> · ${eur(g.price)}${detail}</li>`;
    });
    output.innerHTML = `<strong>${totals}</strong><div>${summary}${range}</div><ul>${rows.join('')}</ul>${comparison}`;
    prev.disabled = start === 0;
    next.disabled = end === juegos.length;
  }
  if (juegos.length > size) {
    $('budgetPages').hidden = false;
    prev.onclick = () => { start -= size; draw(); if (prev.disabled) next.focus(); };
    next.onclick = () => { start += size; draw(); if (next.disabled) prev.focus(); };
  }
  draw();
}
function renderBudget(items) {
  const panel = $('budgetPanel'), output = $('budgetResult');
  resetBudgetPages();
  panel.hidden = mode !== 'deals' || !done.length || !!(searchJob && !searchJob.committing);
  if (panel.hidden || !panel.open) { output.textContent = ''; return; }
  const objetivo = $('budgetGoal').value || 'afinidad';
  const goal = budgetGoals[objetivo];
  const singles = objetivo === 'duracion' ? items.filter(g => !g.bundle) : [];
  $('budgetHint').textContent = objetivo === 'duracion'
    ? `${goal.hint} Duración conocida en ${singles.filter(g => Filtros.duration(g.durationMinutes) != null).length} de ${singles.length} juegos filtrados.`
    : goal.hint;
  const { limit, error } = readBudget();
  if (error) {
    output.textContent = error;
    return;
  }
  if (limit > searchBudget) {
    output.textContent = 'Vuelve a buscar ofertas para incluir juegos hasta el nuevo precio máximo.';
    return;
  }
  try {
    const rows = objetivo === 'calidad' ? items.map(g => ({ ...g, quality: offerFor(g).quality })) : items;
    const options = { objetivo, moneda: REGIONS[cc][1] };
    const combination = optimizarPresupuesto(rows, limit, options);
    const individual = mejorOpcionIndividual(rows, limit, options);
    showCombination(combination, goal, individual, objetivo);
  } catch (error) {
    output.textContent = error instanceof RangeError ? error.message : 'No se pudo calcular la combinación.';
  }
}
function view(fetchHistory = true) {
  if (searchJob && !searchJob.committing) return;
  const stats = {}, games = candidates(stats), items = filtered(games);
  const onlyLows = $('onlyLows').checked;
  const common = mode === 'common';
  $('onlyLows').disabled = common;
  for (const id of ['kindLabel', 'onlyLowsLabel', 'historyStatus', 'scoreHelp', 'wishfirstLabel']) $(id).hidden = common;
  for (const option of $('sort').options || []) {
    option.disabled = common && !['aff', 'user'].includes(option.value);
  }
  $('featureStatus').hidden = !stats.active;
  $('featureStatus').textContent = stats.active ? `Filtros de características activos · ${stats.active}. Solo juegos sueltos. ${stats.unknown} con datos insuficientes ${$('allowUnknown').checked ? 'admitidos' : 'excluidos'}${onlyLows ? ' antes de comprobar mínimos' : ''}.` : '';
  renderBudget(items);
  $('chips').innerHTML = sel.map(t => `<button class="chip" data-t="${esc(t)}" aria-label="Quitar filtro ${esc(t)}">${esc(t)} ×</button>`).join('') +
    excl.map(t => `<button class="chip x" data-x="${esc(t)}" aria-label="Quitar exclusión sin ${esc(t)}">sin ${esc(t)} ×</button>`).join('');
  $('filters').hidden = !done.length && !hidden.size && !excl.length && !sel.length && !$('kind').value;
  $('copy').disabled = !items.length;
  $('empty').hidden = !!items.length;
  $('clearFilters').hidden = !(stats.active || onlyLows || sel.length || excl.length || $('kind').value || $('q').value);
  if (!items.length && done.length) $('emptyText').textContent =
    stats.active ? 'Ningún juego visible. Revisa las características o admite datos desconocidos.' :
      'Ningún resultado visible. Quita alguna etiqueta, cambia el tipo o restaura los juegos ocultos.';
  $('kindhint').hidden = common || !$('kind').value;
  $('unhide').hidden = !hidden.size;
  $('unhide').textContent = `Restaurar ${hidden.size} oculto${hidden.size === 1 ? '' : 's'}`;
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  page = Math.min(Math.max(1, page), pages);
  const missing = items.filter(g => g.noData).length;
  const hint = missing ? ` Sin afinidad calculable (—) en ${missing} resultados.` +
    (mode === 'common' ? '' : ' Puedes ordenarlos por descuento o precio.') : '';
  $('count').textContent = `Mostrando ${items.length} de ${done.length}. Página ${page} de ${pages}.${hint} Las etiquetas incluidas se combinan (deben cumplirse todas). Puedes escribir cualquier etiqueta de Steam.`;
  const pageItems = items.slice((page - 1) * PAGE, page * PAGE);
  // Consultar todos los candidatos al filtrar por mínimos, incluso si la lista queda vacía.
  const allPages = onlyLows || ['quality', 'recommendation'].includes($('sort').value);
  const scope = allPages ? games : pageItems;
  if (fetchHistory) loadLows(scope, allPages);
  showHistory(scope, allPages);
  if (onlyLows && games.length && !items.length) $('emptyText').textContent = historyJob
    ? 'Buscando mínimos históricos en todas las páginas…'
    : 'Sin mínimos confirmados con estos filtros. Revisa la cobertura del historial o desmarca «Solo mínimos históricos».';
  render(pageItems);
  $('pager').innerHTML = $('pager2').innerHTML = pagerHtml(pages);
  $('pager').hidden = $('pager2').hidden = pages <= 1;
  $('emptyGo').hidden = mode !== 'deals' || !!done.length;
}
function findTag(text) {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const pool = [...new Set([...done.flatMap(g => g.tagList), ...allTagNames])];
  return pool.find(x => x.toLowerCase() === t) || pool.find(x => x.toLowerCase().includes(t)) || null;
}
// Si la etiqueta no estaba entre las cruzadas, se buscan ahora las ofertas que la tienen
async function ensureTag(name, job) {
  check(job);
  if (mode !== 'deals' || !runM) return;
  const previous = document.activeElement;
  if (!job) setBusy(true);
  try {
    const ids = await tagIds(job), info = ids[name.toLowerCase()];
    check(job);
    if (!info) return;
    const key = `69:${cc}:${runM}:${name}`;
    const tm = { ...(job?.staged.tm || (await store.get('tm')).tm || {}) };
    check(job);
    let e = tm[key];
    const opts = { job };
    if (job?.refresh || !e || e.skip || Date.now() - e.t >= CACHE_MS) {
      status(`Buscando ofertas con la etiqueta «${name}»…`);
      const items = await searchStore(`&specials=1&category1=998&maxprice=${runM}&tags=${info.id}`, 10000, opts);
      check(job);
      e = tm[key] = { t: Date.now(), ids: items.map(i => i.id) };
      if (!opts.partial && !partialSearch) {
        if (job) job.staged.tm = tm;
        else await store.set({ tm });
      }
    }
    const set = new Set(e.ids);
    done.forEach(c => {
      if (c.bundle) {
        const parts = Array.isArray(c.parts) ? c.parts : [];
        let changed = false;
        appIds(c).forEach((id, i) => {
          if (set.has(id) && parts[i] && !parts[i].includes(name)) {
            parts[i] = [...parts[i], name];
            changed = true;
          }
        });
        if (changed) { c.parts = parts; setTags(c, parts.flat()); }
      } else if (set.has(c.id) && !c.tagList.includes(name)) setTags(c, [...c.tagList, name]);
    });
    if (!opts.partial) queriedTags.add(name);
    applyVotes();
    status(opts.partial ? `Etiqueta «${name}» incompleta.` : `Etiqueta «${name}» lista.`);
  } catch (err) { check(job); logErr(err); status(redact(err.message)); }
  finally {
    if (!job) {
      setBusy(false);
      if (previous && document.activeElement !== previous &&
          (!document.activeElement || document.activeElement === document.body)) previous.focus?.();
    }
  }
}
async function addTag(text) {
  const hit = findTag(text);
  if (!hit || sel.includes(hit)) return;
  await ensureTag(hit);
  sel.push(hit); page = 1; $('q').value = ''; view();
}
async function addExcl(text) {
  const hit = findTag(text);
  if (!hit || excl.includes(hit)) return;
  await ensureTag(hit);
  excl = await updateSetting('excl', [], list => [...new Set([...list, hit])]);
  page = 1; $('qx').value = ''; view();
}
// Desplegable propio de etiquetas: lista completa con scroll, recuento y manejo con teclado
function setupAC(input, box, onPick) {
  let items = [], idx = -1;
  const hide = () => {
    box.hidden = true; idx = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    [...box.children].forEach(el => el.setAttribute?.('aria-selected', 'false'));
  };
  const paint = () => {
    const t = input.value.trim().toLowerCase();
    const cnt = Object.create(null);
    done.forEach(g => g.tagList.forEach(x => cnt[x] = (cnt[x] || 0) + 1));
    const used = new Set([...sel, ...excl]);
    const pool = [...new Set([...Object.keys(cnt), ...allTagNames])].filter(x => !used.has(x));
    items = (t ? pool.filter(x => x.toLowerCase().includes(t)) : pool)
      .sort((a, b) => (cnt[b] || 0) - (cnt[a] || 0) || a.localeCompare(b));
    if (t) items.sort((a, b) => b.toLowerCase().startsWith(t) - a.toLowerCase().startsWith(t));
    box.innerHTML = items.map((x, i) => `<div role="option" id="${box.id}-${i}" aria-selected="${i === idx}" class="aci${i === idx ? ' on' : ''}" data-v="${esc(x)}"><span>${esc(x)}</span>${cnt[x] ? `<small>${cnt[x]}</small>` : ''}</div>`).join('');
    box.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!box.hidden));
    input.removeAttribute('aria-activedescendant');
  };
  const highlight = () => {   // solo cambia la marca, sin repintar, para no perder la posición del scroll
    [...box.children].forEach((el, i) => {
      el.classList.toggle('on', i === idx);
      el.setAttribute('aria-selected', String(i === idx));
    });
    input.setAttribute('aria-activedescendant', box.id + '-' + idx);
    if (box.children[idx]) box.children[idx].scrollIntoView({ block: 'nearest' });
  };
  const pick = async v => {
    hide();
    const hit = findTag(v);
    if (!hit || sel.includes(hit) || excl.includes(hit)) {
      if (v.trim()) status('Elige una etiqueta disponible de la lista.');
      return;
    }
    await onPick(hit);
    if (document.activeElement === document.body) input.focus();
    hide();
  };
  input.addEventListener('focus', paint);
  input.addEventListener('input', () => { idx = -1; paint(); });
  input.addEventListener('blur', hide);
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' ||
        ((e.key === 'Home' || e.key === 'End') && !box.hidden)) {
      e.preventDefault();
      if (box.hidden) paint();
      if (!items.length) return;
      idx = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 :
        e.key === 'ArrowDown' ? (idx + 1) % items.length : (idx <= 0 ? items.length : idx) - 1;
      highlight();
    } else if (e.key === 'Enter') { e.preventDefault(); pick(idx >= 0 ? items[idx] : input.value); }
    else if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); hide(); }
  });
  box.addEventListener('mousedown', e => {
    e.preventDefault();
    const it = e.target.closest('.aci');
    if (it) pick(it.dataset.v);
  });
}

function searchAnchor() {
  return mode === 'common' ? '#together' : mode === 'manual' ? '#lookup' : mode === 'similar' ? '#similar' : '#search';
}
function reset() {
  done = []; sel = []; page = 1; runM = 0; searchBudget = 0; similarQuery = '';
  $('q').value = $('qx').value = '';
  $('list').innerHTML = $('chips').innerHTML = $('pager').innerHTML = $('pager2').innerHTML = '';
  $('pager').hidden = $('pager2').hidden = true;
  $('filters').hidden = $('budgetPanel').hidden = $('previewNote').hidden = $('clearFilters').hidden = true;
  $('emptyGo').hidden = mode !== 'deals';
  $('budgetResult').textContent = $('count').textContent = '';
  resetBudgetPages();
  $('empty').hidden = false;
  $('emptyText').textContent = 'Elige un precio máximo o busca un juego por nombre para empezar.';
  $('retry').href = searchAnchor();
  $('featureStatus').hidden = true;
  $('onlyLows').checked = false;
  resetHistory();
}

// Las vistas previas no alimentan la paginación, los avisos ni el optimizador.
// Actualizar como máximo una página y sin perder el foco de quien la esté leyendo.
function preview(job, items, ready = false) {
  check(job);
  const filters = featureEntries(), now = Date.now();
  // No adelantar coincidencias inciertas mientras aún puedan llegar datos del lote.
  if (filters.length && !ready) return;
  if (!items.length || $('onlyLows').checked || $('list').contains?.(document.activeElement)) return;
  const tagsRequired = job.selected.length || excl.length || $('kind').value;
  if (!ready && tagsRequired) return;
  const visible = [];
  for (const g of items) {
    if (filters.length && Filtros.match(g, filters, now) !== true) continue;
    if (job.minPress && !g.bundle && !(g.press >= job.minPress)) continue;
    if (tagsRequired && (!job.selected.every(t => g.tagList.includes(t)) ||
        excl.some(t => g.tagList.includes(t)) || !matchKind(g, $('kind').value))) continue;
    visible.push(ready ? g : { ...g, pending: true });
    if (visible.length >= Math.min(PAGE, 20)) break;
  }
  if (!visible.length) return;
  const signature = JSON.stringify(visible.map(g => [g.id, g.pending, g.s, g.press]));
  if (signature === job.lastPreview) return;
  job.lastPreview = signature;
  $('previewNote').hidden = false;
  $('previewNote').textContent = `Vista previa · ${visible.length} resultados. El orden y la afinidad pueden cambiar durante el análisis.`;
  render(visible, true);
}

// IsThereAnyDeal identifica cada app por su tienda de origen (61 = Steam).
// El mínimo devuelto abarca las tiendas con historial para ese país.
let historyJob = null, historyFailed = false;
function stopHistory() {
  historyJob?.controller?.abort();
  historyJob = null;
}
function resetHistory() {
  stopHistory();
  lows = {};
  historyFailed = false;
  $('historyStatus').textContent = '';
  $('retryHistory').hidden = true;
}
function historyIds(items) {
  return new Set(items.filter(g => !g.bundle && /^[1-9]\d*$/.test(g.id) &&
    Ofertas.currentCents(g, REGIONS[cc][1]) !== null).map(g => String(g.id)));
}
function showHistory(items, allPages) {
  const ids = historyIds(items);
  let available = 0, checked = 0;
  for (const id of ids) {
    if (lows[id] !== undefined) checked++;
    if (lows[id]) available++;
  }
  const scope = allPages ? 'todas las páginas filtradas' : 'esta página';
  const retry = historyFailed && checked < ids.size;
  $('retryHistory').hidden = !retry;
  let note;
  if (!$('itad').value.trim()) note = 'Añade la clave opcional en Cuenta y biblioteca familiar para consultar mínimos.';
  else if (!ids.size) note = 'Sin juegos con precio comparable.';
  else if (retry) note = `Consulta incompleta. ${checked} de ${ids.size} comprobados, ${available} con mínimo. Revisa la clave o reinténtalo más tarde.`;
  else if (historyJob) note = `Consultando… ${checked} de ${ids.size} comprobados. Los resultados pueden cambiar.`;
  else if (checked < ids.size) note = 'Termina de introducir la clave para consultar mínimos.';
  else note = `Mínimos disponibles para ${available} de ${ids.size} juegos con precio.`;
  $('historyStatus').textContent = `IsThereAnyDeal · ${cc}/${REGIONS[cc][1]} · ${scope}. ${note}`;
}

async function loadLows(items, allPages = false) {
  const key = $('itad').value.trim(), region = cc, origin = lows;
  if (!key || historyFailed) return stopHistory();
  const ids = [...historyIds(items)].filter(id => lows[id] === undefined);
  if (!ids.length) return stopHistory();
  if (historyJob && historyJob.key === key && historyJob.region === region &&
      historyJob.remaining === ids.length && ids.every(id => historyJob.ids.has(id))) return;
  stopHistory();
  const job = historyJob = { key, region, ids: new Set(ids), remaining: ids.length,
    controller: typeof AbortController === 'function' ? new AbortController() : null };
  const current = () => historyJob === job && origin === lows && cc === region && $('itad').value.trim() === key;
  async function post(path, body) {
    const url = `https://api.isthereanydeal.com/${path}?key=${encodeURIComponent(key)}` +
      (path === 'games/historylow/v1' ? '&country=' + region : '');
    let signal = job.controller?.signal;
    if (signal && globalThis.AbortSignal?.any && AbortSignal.timeout)
      signal = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
    const response = await fetch(url, { method: 'POST', credentials: 'omit', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok === false) throw new Error('Historial no disponible');
    return response.json();
  }
  try {
    // Un lote en vuelo. null = consultado sin dato válido, undefined = pendiente.
    let nextRender = 0;
    for (let start = 0; start < ids.length; start += 100) {
      const batch = ids.slice(start, start + 100);
      const map = await post('lookup/id/shop/61/v1', batch.map(id => 'app/' + id));
      if (!current()) return;
      if (!map || typeof map !== 'object' || Array.isArray(map) || map.error) throw new Error('Índice no válido');
      const uuids = new Set(batch.map(id => map['app/' + id]).filter(id => typeof id === 'string' && id.trim()));
      const rows = uuids.size ? await post('games/historylow/v1', [...uuids]) : [];
      if (!current()) return;
      if (!Array.isArray(rows)) throw new Error('Historial no válido');
      const byId = new Map();
      for (const row of rows) {
        if (!uuids.has(row?.id)) continue;
        const low = Ofertas.history(row.low, region, REGIONS[region][1]);
        if (low && low.amountCents < (byId.get(row.id)?.amountCents ?? Infinity)) byId.set(row.id, low);
      }
      for (const id of batch) lows[id] = byId.get(map['app/' + id]) ?? null;
      job.remaining -= batch.length;
      if (job.remaining) {
        // Mostrar los primeros mínimos sin esperar a todas las páginas ni mover el foco al leer.
        if (Date.now() >= nextRender && !$('list').contains?.(document.activeElement)) {
          view(false);
          nextRender = Date.now() + 1500;
        } else showHistory(items, allPages);
      }
    }
  } catch {
    // No exponer la URL con la clave ni reintentar en bucle tras un fallo de la API.
    if (current()) historyFailed = true;
  } finally {
    const refresh = current();
    if (historyJob === job) historyJob = null;
    if (refresh) view(false);
  }
}

/* ---------- contexto (biblioteca + gustos) ---------- */
async function buildContext(job) {
  let sid = $('sid').value.trim(), key = $('key').value.trim(), cred;
  status('Detectando tu sesión de Steam…');
  const au = await authInfo(job);
  check(job);
  if (sid !== $('sid').value.trim()) throw new Error('Cambió la cuenta configurada. Vuelve a buscar.');
  if (key && /^\d{17}$/.test(sid)) cred = { key };
  else if (au && (!sid || sid === au.steamid)) {
    sid = au.steamid;
    cred = { token: au.token };
    $('sid').value = sid;
  }
  if (!cred) {
    const fallback = await sessionInfo(job);
    check(job);
    if (fallback && (!sid || sid === fallback.sid)) {
      sid = fallback.sid;
      cred = { session: true, data: fallback.data };
      $('sid').value = sid;
    }
  }
  const configured = $('fam').value.split(/[\s,;]+/).filter(Boolean);
  const fam = [...new Set(configured.filter(f => f !== sid))];
  if (fam.some(f => !/^\d{17}$/.test(f))) throw new Error('Los SteamID64 de la familia deben tener 17 dígitos y separarse con comas.');
  const st = await store.get(['tags', 'meta']);
  check(job);
  cache = st.tags || {}; meta = st.meta || {};
  status('Leyendo tu biblioteca…'); setBarMax(3);
  let unavailable = false;
  const compare = job?.type === 'common';
  const owners = compare && !configured.length ? new Map() : null;
  let lib = [], session = null, shared = [];
  if (cred?.session) session = cred.data;
  else if (cred) {
    [lib, session, shared] = await Promise.all([
      owned(sid, cred, job).catch(() => { unavailable = true; return []; }), sessionData(sid, au, job), familyShared(sid, cred, job, owners)
    ]);
  }
  check(job);
  const ud = session || { owned: [], wish: [] };
  const ownedIds = new Set(lib.map(g => String(g.appid)));
  ud.owned.forEach(id => ownedIds.add(id));
  let famMsg = unavailable ? ' No se pudo leer la biblioteca. Revisa la sesión, la clave o la privacidad. Pueden aparecer juegos que ya tienes.' : '';
  if (cred?.session) famMsg = ' Sesión de Steam detectada. Puedes excluir juegos poseídos y usar tu wishlist; para leer horas e historial completo añade tu API key.';
  if (!cred) famMsg = ' No he podido detectar tu cuenta. Puedes explorar con valoraciones locales. Inicia sesión en Steam y vuelve a buscar para excluir juegos que ya tienes.';
  if (sid && !session) famMsg += ' Sesión sin verificar para esta cuenta. Se han omitido los datos de la tienda. Revisa el SteamID y vuelve a buscar.';
  const sharedIds = [...new Set((Array.isArray(shared) ? shared : []).map(String))]
    .filter(id => /^[1-9]\d{0,9}$/.test(id));
  if (sharedIds.length) { sharedIds.forEach(id => ownedIds.add(id)); famMsg += ` Biblioteca familiar detectada (${sharedIds.length} juegos).`; }
  else if (shared?.failed) famMsg += ' No se pudo consultar la biblioteca familiar automática.';
  let others = owners ? [...owners.values()] : [];
  let familyFails = 0, familyEmpty = 0;
  if (cred && !cred.session && fam.length && !(compare && unavailable)) {
    status('Leyendo bibliotecas de tu familia…');
    const f = await familyOwned(fam, cred, job);
    check(job);
    others = f.libraries;
    for (const library of others) library.forEach(id => ownedIds.add(id));
    familyFails = f.fails.length;
    familyEmpty = f.empty?.length || 0;
    if (familyFails) famMsg += ` No se pudo leer ${familyFails} de ${fam.length} perfiles familiares (¿privados?).`;
    if (familyEmpty) famMsg += ` ${familyEmpty} de ${fam.length} bibliotecas familiares están vacías.`;
  }
  // La unión usada para ocultar juegos incluye préstamos y datos de sesión.
  // Solo GetOwnedGames de la cuenta seleccionada acredita propiedad para comparar.
  if (compare) {
    job.commonGames = Filtros.common(lib, others, $('commonScope').value === 'all');
    if (!cred || unavailable) {
      job.comparison = 'No se pudo confirmar tu biblioteca. Revisa la sesión o la privacidad.';
      famMsg = '';
    }
    else if (!lib.length) job.comparison = 'Tu biblioteca está vacía. Añade juegos o revisa la privacidad.';
    else if (!others.length) job.comparison = 'Sin otras bibliotecas accesibles. Añade SteamID64 distintos del tuyo y revisa la privacidad.';
    else {
      job.comparison = owners
        ? `Otros propietarios identificados en las copias compartidas de la familia · ${others.length}.`
        : `Bibliotecas accesibles · ${others.length} de ${fam.length} solicitadas.`;
      if (!owners && (familyFails || familyEmpty))
        job.comparison += ' Comparación parcial: hay bibliotecas familiares no disponibles o vacías.';
    }
  }
  const wishIds = new Set(ud.wish.filter(id => /^\d+$/.test(id)));
  const sample = Gustos.sample(lib, wishIds);
  const played = [...new Map([...sample.history, ...sample.recent].map(g => [g.appid, g])).values()];
  const playedIds = new Set(played.map(g => String(g.appid)));
  const ids = [...new Set([...playedIds, ...sample.desired.map(g => g.appid)])];
  const missing = ids.filter(id => !cache[id]);
  if (missing.length) {
    const bulk = await bulkTags(missing, null, job);
    check(job);
    for (const id of missing) {
      if (bulk?.[id]?.length) cache[id] = tagInfo(bulk[id]);
    }
  }
  let i = 0;
  await pool(ids, CONC, async id => {
    // Los deseados por sí solos no generan consultas individuales a SteamSpy.
    if (!cache[id] && playedIds.has(id)) await tagsOf(id, false, job);
    check(job);
    setBarMax(4 + 11 * ++i / ids.length);
    status(`Aprendiendo tus gustos (${i}/${ids.length})…`);
  }, job);
  check(job);
  const libTop = played.filter(g => g.name && Number.isFinite(g.playtime_forever))
    .map(g => ({ name: g.name, hours: Math.round(g.playtime_forever / 60), tags: cache[g.appid]?.tags || {} }));
  const auth = !cred ? 'sin sesión' : cred.session ? 'sesión de Steam (sin token)' : cred.token ? 'sesión de Steam (sin API key)' : 'API key';
  return { auth, accountId: session ? sid : null, lib: libTop, wishIds,
    sample, ...Gustos.learn(sample, cache, selectedProfile()), ownedIds, famMsg };
}

function profileHint() {
  if (!ctx.topTags.length) return ' Sin perfil de etiquetas. Puedes valorar juegos, usar tu wishlist u ordenar por descuento o precio.';
  return ' Tus etiquetas principales son ' + ctx.topTags.join(', ') + '.';
}

function alertProfile() {
  return { profP: ctx.p, profDenom: currentModel().denom, profWish: [...ctx.wishIds] };
}

/* ---------- búsqueda de ofertas (un solo clic) ---------- */
async function tagIds(job) {
  let t = (await store.get('tagids2')).tagids2;
  check(job);
  if (!t) {
    const arr = await getJson('https://store.steampowered.com/tagdata/populartags/english', request(job));
    check(job);
    if (!Array.isArray(arr)) throw new Error('No pude leer la lista de etiquetas de Steam.');
    t = {}; arr.forEach(x => t[String(x.name).toLowerCase()] = { id: x.tagid, name: String(x.name) });
    await store.set({ tagids2: t });
    check(job);
  }
  allTagNames = Object.values(t).map(v => v.name).sort((a, b) => a.localeCompare(b));
  return t;
}

// Vía rápida: Steam devuelve las etiquetas de hasta 100 juegos en una sola consulta
async function bulkTags(ids, onProgress, job, details) {
  if (!ids.length) return {};
  try {
    const dictionary = await tagIds(job).catch(error => {
      check(job);
      if (!details) throw error;
      return {};
    });
    check(job);
    if (job?.stats) job.stats.bulkBatches = (job.stats.bulkBatches || 0) + Math.ceil(ids.length / 100);
    const onItem = details && ((id, item) => {
      check(job);
      details.set(id, Filtros.details(item));
    });
    return await Gustos.bulk(ids, dictionary, cc, url => getJson(url, request(job)), onProgress, job?.signal, onItem);
  } catch { check(job); return {}; }
}

// Si faltan resultados, cruzar las etiquetas del perfil, las valoraciones y las exclusiones.
async function tagMembership(max, map, queries, job, exclusions = excl) {
  const ids = await tagIds(job), m = Math.ceil(max), now = Date.now();
  const tm = { ...(job?.staged.tm || (await store.get('tm')).tm || {}) };
  check(job);
  Object.keys(tm).forEach(k => { if (now - tm[k].t > CACHE_MS) delete tm[k]; });
  const names = [...new Set([...queries, ...exclusions])].filter(n => ids[n.toLowerCase()]?.id);
  let k = 0, failed = 0;
  const used = [];
  TP = { done: 0, planned: names.length * 2 };   // estimación inicial: ~2 páginas por etiqueta
  const tick = () => setBarMax(35 + 57 * Math.min(1, TP.done / Math.max(1, TP.planned)));
  await pool(names, 4, async name => {
    const key = `69:${cc}:${m}:${name}`;
    try {
      let e = tm[key];
      const opts = { job, prog: TP, onPage: tick, estimated: true };
      if (job?.refresh || !e || e.skip) {
        const items = await searchStore(`&specials=1&category1=998&maxprice=${m}&tags=${ids[name.toLowerCase()].id}`, 10000, opts);
        check(job);
        e = { t: now, ids: items.map(i => i.id) };
        if (!opts.partial) tm[key] = e;
      } else { TP.done += 2; tick(); }
      if (opts.partial) failed++;
      else used.push(name);
      e.ids.forEach(id => (map[id] = map[id] || []).push(name));
    } catch (err) {
      check(job);
      failed++;
      if (job) job.warning ||= err.message;
    }
    ++k;
    status(`Cruzando tus etiquetas con las ofertas… ${k}/${names.length}`);
  }, job);
  check(job);
  if (failed) partialSearch = true;
  if (!partialSearch) {
    if (job) job.staged.tm = tm;
    else await store.set({ tm });
  }
  return { failed, used };
}

function likeOf(tl) {   // el juego de tu biblioteca con el que más etiquetas comparte
  if (!ctx || !ctx.lib || !tl.length) return null;
  let best = null, bs = 0;
  for (const g of ctx.lib) {
    let s = 0, n = 0;
    for (const t of tl) { const w = g.tags[t]; if (w) { s += w; n++; } }
    s *= 1 + 0.1 * Math.log(1 + g.hours);
    if (n >= 2 && s > bs) { bs = s; best = g; }
  }
  return best ? { name: best.name, hours: best.hours } : null;
}
async function countOf(m) {
  const u = `https://store.steampowered.com/search/results/?query&start=0&count=1&cc=${cc.toLowerCase()}&l=spanish&infinite=1&specials=1&category1=998&maxprice=${m}`;
  const { total } = await paced(() => fetchSearch(u));
  return total ?? 1e9;
}

function failSearch(job, error) {
  if (job !== searchJob) return;
  if (job.previous?.done.length && !job.committing) {
    cancelSearch();
    status(redact(error.message || 'No se pudo completar la búsqueda.') + ' Se muestran los resultados anteriores.');
    return;
  }
  reset();
  ctx = null;
  logErr(error);
  status(redact(error.message || 'No se pudo completar la búsqueda.'));
  $('emptyText').textContent = 'Comprueba los datos de búsqueda y vuelve a intentarlo.';
}
function fieldError(id, message) {
  status(message);
  $(id).setAttribute?.('aria-invalid', 'true');
  $(id).focus?.();
}
async function run(refresh = false, savedSearch = null) {
  if ($('go').disabled) return;
  const { limit: max, error } = readBudget(savedSearch?.max);
  if (error) {
    if (mode === 'similar' && done.length && !searchJob) { reset(); mode = 'deals'; }
    return fieldError('max', error);
  }
  $('max').removeAttribute?.('aria-invalid');
  const previousFilters = savedSearch && { ...readDealInputs(), excl, kind: $('kind').value, features: readFeatures(),
    packs: $('packs').checked, onlyLows: $('onlyLows').checked, advanced: $('advanced').open, panel: $('featuresPanel').open };
  const job = startSearch('deals');
  $('onlyLows').checked = savedSearch ? savedSearch.onlyLows === true : !!job.previous?.onlyLows;
  if (savedSearch) {
    job.previousFilters = previousFilters;
    setDealInputs(savedSearch);
    setFeatures(savedSearch.features);
    job.selected = [...(savedSearch.sel || [])];
    excl = [...(savedSearch.excl || [])];
    $('kind').value = savedSearch.kind || '';
  }
  const f = readFilters();
  job.minPress = f.minPress;
  try {
    job.refresh = refresh === true;
    const t0 = Date.now(), ms = {};
    const m = Math.ceil(max), withPacks = $('packs').checked;
    DP = { done: 0, planned: 0 };
    // las ofertas se descargan a la vez que se lee tu biblioteca y se aprenden tus gustos
    const early = [];
    job.onRows = rows => {
      check(job);
      if (early.length >= 20) return;
      for (const c of rows) {
        if (c.price > 0 && c.price <= max && (!c.bundle || (withPacks && Ofertas.discount(c) > 0)) && passes(c, f) && !hidden.has(c.id))
          early.push({ ...c });
        if (early.length >= 20) break;
      }
      if (ctx) preview(job, dedupe(early.map(c => ({ ...c })).filter(markOwned)));
    };
    status('Leyendo tu biblioteca y descargando ofertas…');
    const [raw] = await Promise.all([
      loadDeals(m, withPacks, job).then(rows => { ms.deals = Date.now() - t0; return rows; }),
      buildContext(job).then(c => {
        check(job);
        ctx = c; ms.ctx = Date.now() - t0;
        summarizeProfile();
        if (early.length) preview(job, dedupe(early.map(row => ({ ...row })).filter(markOwned)));
        status('Descargando ofertas…');
      })
    ]);
    check(job);
    setBarMax(35);
    const all = raw.filter(c => c.price <= max), found = all.length;
    const mine = all.filter(markOwned);
    const cands = dedupe(mine.filter(c => ($('packs').checked || !c.bundle) && passes(c, f) && !hidden.has(c.id)));
    if (!cands.length && partialSearch) {
      if (job.previous?.done.length) return failSearch(job, new Error('Búsqueda incompleta. ' + (job.warning || '')));
      $('emptyText').textContent = 'Búsqueda incompleta. ' + (job.warning || 'Repite la búsqueda o reduce el presupuesto.');
      return status($('emptyText').textContent);
    }
    const profileData = { ...alertProfile(), profileAt: t0, ownedArr: [...ctx.ownedIds], lastMax: max, lastCC: cc };
    if (!cands.length) {
      await commitSearch(job, { ...profileData, tags: cache });
      ctx.searchAt = t0;
      $('emptyText').textContent = 'Prueba a subir el precio máximo, ampliar el intervalo de años o restaurar los juegos ocultos.';
      view();
      return status(`${found} ofertas encontradas, pero ninguna cumple tus filtros (o ya las tienes).` + ctx.famMsg);
    }
    preview(job, cands);
    cands.forEach((c, i) => c.idx = i);
    const prevIds = new Set((await store.get('lastIds')).lastIds || []);
    check(job);
    cands.forEach(c => { c.isNew = prevIds.size > 0 && !prevIds.has(c.id); });
    mode = 'deals'; autoSort = true; $('sort').value = 'aff'; runM = m;

    status('Obteniendo las etiquetas de las ofertas…');
    const singles = cands.filter(c => !c.bundle);
    const requested = [...new Set(cands.flatMap(appIds))];
    const byId = new Map(singles.map(c => [c.id, c]));
    const scored = [];
    const model = currentModel();
    const filters = featureEntries();
    const map = await bulkTags(requested, (p, batch, known) => {
      check(job);
      setBarMax(35 + 57 * p); status(`Obteniendo las etiquetas de las ofertas… ${Math.round(p * 100)} %`);
      if (!batch || excl.length) return;
      for (const id of batch) {
        if (!byId.has(id) || !known[id]?.length) continue;
        const g = { ...byId.get(id), press: meta[id], tagList: known[id], top: known[id].slice(0, 6).join(', ') };
        if (filters.length) {
          Filtros.enrich(g, job.details.get(id));
          if (Filtros.match(g, filters, Date.now()) !== true) continue;
        }
        scored.push(Gustos.rate(g, model));
      }
      scored.sort((a, b) => b.s - a.s);
      scored.length = Math.min(20, scored.length);
      preview(job, scored, true);
    }, job, job.details) || {};
    check(job);
    const { covered, complete, needsFallback } = Gustos.coverage(requested, map);
    singles.forEach(c => { c.hasBulkTags = !!map[c.id]?.length; });
    fullTags = complete;
    queriedTags = new Set();
    let coverage = fullTags ? ' Etiquetas principales de cada juego (hasta 20).' :
      ` Etiquetas por lote para ${covered} de ${requested.length} juegos.`;
    if (needsFallback || excl.length) {
      status('Cruzando tus etiquetas con las ofertas…');
      const fallback = {};
      try {
        const order = needsFallback ? currentModel().queries : [];
        const { used, failed } = await tagMembership(max, fallback, order, job);
        check(job);
        queriedTags = new Set(used);
        for (const [id, tags] of Object.entries(fallback)) {
          // Mantener el orden de Steam cuando lo tenemos. Las exclusiones también
          // pueden estar fuera de las primeras 20 etiquetas de una ficha.
          const known = map[id] || [];
          const extra = known.length ? tags.filter(t => excl.includes(t)) : tags;
          map[id] = [...new Set([...known, ...extra.sort((a, b) => order.indexOf(a) - order.indexOf(b))])];
        }
        coverage += ` Cruzadas ${used.length} de tus etiquetas.` + (failed ? ` Fallaron ${failed} consultas.` : '');
      } catch { check(job); coverage += ' Steam no ha facilitado el índice de etiquetas.'; }
    }
    ms.tags = Date.now() - t0;
    const lastIds = cands.map(c => c.id).slice(0, 4000);
    singles.forEach(c => {
      setTags(c, map[c.id] || []);
      Filtros.enrich(c, job.details.get(c.id));
    });

    // Packs: media de sus juegos. Si un juego del pack no está en oferta suelta, se consulta aparte (si Steam lo permite)
    let k = 0;
    const packs = cands.filter(c => c.bundle);
    const analyzed = [];
    if (packs.length) {
      for (const c of singles.slice(0, PAGE)) analyzed.push(Gustos.rate({ ...c, press: meta[c.id] }, model));
      preview(job, analyzed, true);
    }
    let fb = 0;
    await pool(packs, 5, async c => {
      await loadItemTags(c, map, () => blocked < 8 && fb++ < 40, job);
      check(job);
      ++k; setBar(92 + 6 * k / packs.length);
      status(`Analizando packs ${k}/${packs.length}…`);
      if (analyzed.length < 20) {
        analyzed.push(Gustos.rate({ ...c }, model));
        preview(job, analyzed, true);
      }
    }, job);
    check(job);
    searchBudget = max;
    done = cands;

    done.forEach(c => { if (!c.bundle) c.press = meta[c.id] ?? null; });
    let pressMsg = '';
    if (f.minPress) {
      applyVotes();
      sortDone();
      preview(job, done, true);
      let fetched = 0;
      for (const c of done) {
        if (c.bundle || meta[c.id] !== undefined) continue;
        if (fetched >= META_CAP) break;
        status(`Comprobando nota de prensa (${fetched + 1}/${META_CAP})…`);
        setBar(98 + 2 * fetched / META_CAP);
        try {
          await metaOf(c.id, job);
          check(job);
          fetched++; c.press = meta[c.id];
          if (c.press >= f.minPress) preview(job, done, true);
          await sleep(900, job);
        } catch (e) { check(job); break; }
      }
      job.staged.meta = meta;
      done = done.filter(c => c.bundle || (c.press != null && c.press >= f.minPress));
      pressMsg = ' Nota de prensa: solo los juegos con Metacritic y comprobados (60 por búsqueda; repite para ampliar).';
    }
    for (const t of job.selected) {
      await ensureTag(t, job);
      check(job);
      if (!sel.includes(t)) sel.push(t);
    }
    applyVotes();
    sortDone();
    const fl = readFeatures();
    ['minUser', 'minPress', 'yFrom', 'yTo', 'minOff'].forEach(k => {
      const value = $(k).value.replace(/\D/g, '').slice(0, 7);
      if (value) fl[k] = value;
    });
    if ($('kind').value) fl.kind = $('kind').value;
    const shown = filters.length ? candidates().length : done.length;
    const stats = { ...(job.stats || {}) };
    const heap = globalThis.performance?.memory?.usedJSHeapSize;
    if (Number.isFinite(heap)) stats.heapMB = Math.round(heap / 1048576 * 10) / 10;
    await commitSearch(job, { ...profileData, tags: cache, ...(partialSearch ? {} : { lastIds }), lastReport: { at: Date.now(), auth: ctx.auth, cc, max, packs: withPacks, found, shown, fullTags, coverage, partial: partialSearch, filtros: fl, stats,
      ms: { ctx: ms.ctx, deals: ms.deals, tags: ms.tags, total: Date.now() - t0 } } });
    ctx.searchAt = t0;
    setBar(100);
    if (!done.length) $('emptyText').textContent = 'Ningún resultado cumple la nota de prensa. Reduce el mínimo o repite para comprobar más juegos.';
    view();
    status(`Listo: ${done.length} ofertas y packs analizados (${found} encontrados, ${found - mine.length} ya los tienes).` + ctx.famMsg + pressMsg +
      coverage + profileHint() + (partialSearch ? ' Búsqueda incompleta. ' + (job.warning || 'Hay límites de consulta o páginas sin verificar.') : '') +
      ` Tiempos: tus gustos ${secs(ms.ctx)}, ofertas ${secs(ms.deals)}, etiquetas hasta ${secs(ms.tags)}, total ${secs(Date.now() - t0)}.`);
  } catch (e) { failSearch(job, e); }
  finally { endSearch(job); }
}

/* ---------- lupa: cualquier juego o pack ---------- */
async function manual() {
  if ($('go').disabled) return;
  const q = $('s').value.trim();
  if (!q) {
    if (mode === 'similar' && done.length && !searchJob) { reset(); mode = 'manual'; }
    return fieldError('s', 'Escribe el nombre de un juego o saga.');
  }
  $('s').removeAttribute?.('aria-invalid');
  const job = startSearch('manual');
  try {
    const context = await buildContext(job);
    check(job);
    if (context.accountId && context.accountId === ctx?.accountId) context.searchAt = ctx.searchAt;
    ctx = context;
    status(`Buscando «${q}»…`);
    const t = encodeURIComponent(q);
    const [games, packs] = await Promise.allSettled([
      searchStore(`&term=${t}&category1=998`, 100, { job, onRows: rows => preview(job, dedupe(rows)) }),
      searchStore(`&term=${t}&category1=996`, 100, { job })
    ]);
    check(job);
    for (const result of [games, packs]) {
      if (result.status !== 'rejected') continue;
      partialSearch = true;
      job.warning ||= result.reason?.message;
    }
    const warning = partialSearch ? 'Búsqueda incompleta. ' + (job.warning || 'Solo se pudo revisar parte del catálogo.') : '';
    const items = dedupe([...(games.value || []).slice(0, 40), ...(packs.value || []).slice(0, 10)]);
    if (!items.length) {
      if (warning) return failSearch(job, new Error(warning));
      $('emptyText').textContent = 'Prueba con un nombre más corto o revisa la ortografía.';
      return status(`Sin resultados para «${q}».`);
    }
    items.forEach(markOwned);
    items.forEach((c, i) => c.idx = i);
    mode = 'manual'; $('sort').value = 'rel';
    preview(job, items);
    const map = await bulkTags([...new Set(items.flatMap(appIds))], null, job, job.details) || {};
    check(job);
    const model = currentModel(), analyzed = [];
    let k = 0;
    await pool(items, CONC, async c => {
      await loadItemTags(c, map, () => true, job);
      check(job);
      Filtros.enrich(c, job.details.get(c.id));
      ++k; setBar(20 + 80 * k / items.length);
      status(`Analizando resultados ${k}/${items.length}…`);
      analyzed.push(Gustos.rate({ ...c }, model));
      if (k <= 5 || k % 5 === 0) preview(job, analyzed.sort((a, b) => a.idx - b.idx), true);
    }, job);
    check(job);
    await commitSearch(job, { tags: cache });
    done = items.map(c => (c.press = meta[c.id] ?? null, c));   // orden de relevancia de Steam
    applyVotes();
    view();
    status(`${items.length} resultados para «${q}», en el orden de relevancia de Steam.` + ctx.famMsg + profileHint() +
      (warning ? ' ' + warning : ''));
  } catch (e) { failSearch(job, e); }
  finally { endSearch(job); }
}

/* ---------- juegos parecidos a una referencia ---------- */
function similarStatus(text) {
  if ($('similarStatus')) $('similarStatus').textContent = text;
}
function clearSimilarResults(message) {
  reset();
  const text = message || 'Escribe un juego de referencia y pulsa «Buscar parecidos».';
  $('emptyText').textContent = text;
  similarStatus(text);
}
async function similarSearch(refresh = false) {
  if (searchJob) return;
  const q = $('sim').value.trim();
  if (!q) {
    if (mode === 'similar' && done.length && !searchJob) clearSimilarResults();
    similarStatus('Escribe el nombre del juego de referencia.');
    return fieldError('sim', 'Escribe el nombre del juego de referencia.');
  }
  const { limit: max, error } = readBudget();
  if (error) {
    similarStatus(error);
    return fieldError('max', error);
  }
  $('sim').removeAttribute?.('aria-invalid');
  $('max').removeAttribute?.('aria-invalid');
  const job = startSearch('similar');
  const m = Math.ceil(max);
  try {
    job.refresh = refresh === true;
    searchBudget = max; runM = m;
    $('kind').value = '';
    setFeatures();
    const startText = `Buscando «${q}» y juegos hasta ${eur(max)}…`;
    similarStatus(startText);
    status(startText);
    const refUrl = `https://store.steampowered.com/search/results/?query&start=0&count=100&cc=${cc.toLowerCase()}` +
      `&l=spanish&infinite=1&term=${encodeURIComponent(q)}&category1=998`;
    const [refRows, context] = await Promise.all([
      paced(() => fetchSearch(refUrl, job), job).then(({ html: refHtml }) => parseRows(refHtml).items),
      buildContext(job)
    ]);
    check(job);
    if (context.accountId && context.accountId === ctx?.accountId) context.searchAt = ctx.searchAt;
    ctx = context;
    const list = (refRows || []).filter(c => !c.bundle && c.id);
    if (!list.length) throw new Error(`No he encontrado «${q}» en Steam. Prueba con otro nombre.`);
    const rankedRefs = list.map((c, idx) => ({ c, idx, score: referenceScore(c, q) }))
      .sort((a, b) => a.score - b.score || a.idx - b.idx);
    if (rankedRefs[0].score >= 10)
      throw new Error(`No he encontrado un juego que coincida con «${q}» en Steam. Prueba con otro nombre.`);
    const ref = rankedRefs[0].c;
    status(`Buscando juegos parecidos a «${ref.name}»…`);
    const refMap = await bulkTags([ref.id], null, job, job.details) || {};
    let refTags = refMap[ref.id] || [];
    if (!refTags.length) {
      const info = await tagsOf(ref.id, false, job).catch(() => null);
      if (info?.tags) refTags = Object.keys(info.tags);
    }
    if (!refTags.length) throw new Error(`Steam no ha devuelto suficientes etiquetas para «${ref.name}».`);
    setBarMax(35);
    const raw = await similarCandidatesByTags(refTags, max, job);
    const currency = Ofertas.currencyFor(cc);
    const all = raw.filter(c => Ofertas.currentCents(c, currency) > 0 && c.price != null && c.price <= max);
    const mine = all.filter(markOwned);
    const candidates = dedupe(mine.filter(c => !c.bundle && c.id !== ref.id && !hidden.has(c.id)));
    if (!candidates.length) {
      await commitSearch(job, { tags: cache });
      $('emptyText').textContent = 'No hay juegos dentro de tu precio máximo con etiquetas suficientes. Sube el precio máximo.';
      similarStatus($('emptyText').textContent);
      return status($('emptyText').textContent);
    }
    candidates.forEach((c, i) => c.idx = i);
    const map = await bulkTags(candidates.map(c => c.id), p => {
      check(job);
      setBarMax(35 + 57 * p);
      status(`Comparando etiquetas con «${ref.name}»… ${Math.round(p * 100)} %`);
    }, job, job.details) || {};
    check(job);
    const found = [];
    for (const c of candidates) {
      setTags(c, map[c.id] || []);
      Filtros.enrich(c, job.details.get(c.id));
      const sim = Gustos.similarity(refTags, c.tagList);
      if (sim.score < 0.12 || sim.shared.length < 2) continue;
      c.similarity = sim.score;
      c.similar = { name: ref.name, percent: Math.round(sim.score * 100), shared: sim.shared.slice(0, 4) };
      c.press = meta[c.id] ?? null;
      found.push(c);
    }
    mode = 'similar';
    if (!found.length) {
      await commitSearch(job, { tags: cache });
      $('emptyText').textContent = `No encontré parecidos claros a «${ref.name}» dentro de ${eur(max)}. Prueba a subir el presupuesto.`;
      similarStatus($('emptyText').textContent);
      return status($('emptyText').textContent);
    }
    done = found;
    similarQuery = q;
    applyVotes();
    for (const option of $('sort').options || []) {
      if (option.value === 'similar') option.disabled = false;
    }
    $('sort').value = 'similar';
    page = 1;
    await commitSearch(job, { tags: cache });
    view();
    const doneText = `${done.length} parecidos con «${ref.name}» por hasta ${eur(max)}. Ordenados por etiquetas compartidas.`;
    similarStatus(doneText);
    status(doneText + ctx.famMsg + (partialSearch ? ' Búsqueda incompleta. ' + (job.warning || '') : ''));
  } catch (e) {
    similarStatus(redact(e.message || 'No se pudo completar la búsqueda de parecidos.'));
    job.previous = null;
    failSearch(job, e);
  }
  finally { endSearch(job); }
}

async function findCommon() {
  if ($('go').disabled) return;
  const job = startSearch('common');
  try {
    const context = await buildContext(job);
    check(job);
    ctx = context;
    const items = job.commonGames;
    const map = await bulkTags(items.map(g => g.id), progress => {
      check(job);
      setBarMax(15 + 84 * progress);
      status(`Comprobando características de ${items.length} juegos en común… ${Math.round(progress * 100)} %`);
    }, job, job.details);
    check(job);
    items.forEach((g, i) => {
      g.idx = i;
      setTags(g, map[g.id] || []);
      Filtros.enrich(g, job.details.get(g.id));
    });
    await commitSearch(job, { tags: cache });
    done = items;
    $('sort').value = 'aff';
    applyVotes();
    setBar(100);
    if (!items.length) $('emptyText').textContent = 'Sin juegos en común confirmados. ' + job.comparison;
    view();
    status(`${items.length} juegos en común confirmados. ${job.comparison}${ctx.famMsg}`);
  } catch (error) { failSearch(job, error); }
  finally { endSearch(job); }
}

/* ---------- lista de vigilancia ---------- */
function normalizeWish(list) {
  return (Array.isArray(list) ? list : []).filter(w => w && typeof w === 'object' &&
    typeof w.id === 'string' && /^[1-9]\d*$/.test(w.id) &&
    Number.isFinite(w.target) && w.target > 0 && w.target <= 1e9 &&
    Math.round(w.target * 100) / 100 === w.target &&
    Object.hasOwn(REGIONS, w.cc || cc)).map(w => ({
      ...w, name: typeof w.name === 'string' ? w.name : 'Juego ' + w.id, cc: w.cc || cc
    }));
}
function renderWish() {
  wish = normalizeWish(wish);
  const active = document.activeElement;
  const focusKey = $('wish').contains?.(active) && active?.dataset?.focus;
  $('wish').innerHTML = wish.length ? wish.map(w => {
    const cached = wishPrices[w.id];
    const p = cached?.cc === w.cc && cached.currency === REGIONS[w.cc][1] ? cached : null;
    const hit = p && p.price <= w.target;
    return `<div class="wrow${hit ? ' hit' : ''}">
      <img src="${esc(safeImg(w.img))}" data-id="${esc(w.id)}" alt="">
      <div><a class="name" data-focus="name-${esc(w.id)}" href="https://store.steampowered.com/app/${esc(w.id)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><b>${esc(w.name)}</b></a>
        <div class="cur">${p ? `Precio consultado: ${new Intl.NumberFormat("es-ES", { style: "currency", currency: REGIONS[w.cc][1] }).format(p.price)}${p.off ? ` (-${esc(p.off)}%)` : ''}${hit ? ' · Dentro de tu límite' : ''}` : 'Precio no disponible'}</div></div>
      <label class="wt">${w.cc} · Avisar si ≤ (${REGIONS[w.cc][1]})<input class="wt-in" data-focus="limit-${esc(w.id)}" aria-label="Límite de ${esc(w.name)} en ${REGIONS[w.cc][1]}" data-id="${esc(w.id)}" value="${esc(String(w.target).replace('.', ','))}" inputmode="decimal"></label>
      <button class="del" data-focus="remove-${esc(w.id)}" aria-label="Quitar ${esc(w.name)} de vigilancia" data-id="${esc(w.id)}">Quitar</button></div>`;
  }).join('') : '<p class="hint">Todavía no vigilas ningún juego.</p>';
  if (focusKey) {
    const match = restoreFocus($('wish'), focusKey, $('wishpanel'));
    if (match && active.tagName === 'INPUT') {
      match.value = active.value;
      match.setSelectionRange(active.selectionStart, active.selectionEnd);
    }
  }
}
async function refreshWish() {
  try {
    const result = await chrome.runtime.sendMessage({ type: 'check' });
    if (result?.prices) {
      wishPrices = result.prices;
      $('wishStatus').textContent = result.error || result.warning || '';
    } else {
      wishPrices = {};
      $('wishStatus').textContent = result?.error || result?.warning ||
        'No se pudo actualizar la vigilancia. Los precios pueden no estar actualizados.';
    }
  } catch {
    wishPrices = {};
    $('wishStatus').textContent = 'No se pudo actualizar la vigilancia. Los precios pueden no estar actualizados.';
  }
  renderWish();
}
async function saveWish(update) {
  wish = await updateSetting('wish', [], update);
  renderWish();
  view();
}
function addWatched(items) {
  return saveWish(list => {
    const known = new Set(list.map(w => w.id));
    for (const item of items) {
      if (known.has(item.id)) continue;
      known.add(item.id);
      list.push(item);
    }
    return list;
  });
}

// Prueba una petición a cada servicio y dice cuál deniega el acceso
// Si una imagen no carga, prueba otras rutas conocidas y, si ninguna sirve, la oculta
const IMG_FALLBACKS = id => [
  `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg`,
  `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`,
  `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/capsule_184x69.jpg`
];
document.addEventListener('error', e => {
  const i = e.target;
  if (!i || i.tagName !== 'IMG') return;
  const fb = i.dataset.id ? IMG_FALLBACKS(i.dataset.id) : [], n = +(i.dataset.n || 0);
  if (n < fb.length) { i.dataset.n = n + 1; i.src = fb[n]; } else i.style.visibility = 'hidden';
}, true);

async function diag() {
  $('diag').disabled = true;
  const tests = [
    ['Búsqueda de ofertas', 'https://store.steampowered.com/search/results/?query&start=0&count=5&specials=1&infinite=1&cc=es'],
    ['Lista de etiquetas', 'https://store.steampowered.com/tagdata/populartags/english'],
    ['Ficha rápida de juego', 'https://store.steampowered.com/apphoverpublic/1086940?l=english'],
    ['Precios de la tienda', 'https://store.steampowered.com/api/appdetails?appids=1086940&filters=price_overview&cc=es'],
    ['SteamSpy', 'https://steamspy.com/api.php?request=appdetails&appid=1086940'],
    ['API de Steam (biblioteca)', 'https://api.steampowered.com/ISteamWebAPIUtil/GetServerInfo/v1/']
  ];
  const out = [];
  for (const [name, u] of tests) {
    status('Diagnóstico… ' + name);
    try {
      const r = await fetch(u, { credentials: 'omit' }), t = await r.text();
      out.push(`${name}: ${r.status === 403 || denied(t) ? 'DENEGADO' : r.ok ? 'OK' : 'error ' + r.status}`);
    } catch (e) { out.push(`${name}: sin respuesta`); }
    await sleep(500);
  }
  status(out.join('\n'));
  $('diag').disabled = false;
}

async function copyReport() {
  const s = await store.get(['errlog', 'lastReport', 'cc', 'wish', 'hidden', 'saved', 'alert', 'fam']);
  const r = s.lastReport || {}, sx = x => (x == null ? '?' : Math.round(x / 1000) + ' s');
  const lines = [
    `Informe de Ofertas a tu gusto v${chrome.runtime.getManifest().version}`,
    `Fecha: ${new Date().toLocaleString('es-ES')}`,
    `Navegador: ${navigator.userAgent}`,
    `País: ${s.cc || 'ES'} · Acceso a la cuenta: ${r.auth || 'sin datos'} · Familia manual: ${String(s.fam || '').split(/[\s,;]+/).filter(Boolean).length}`,
    `Vigilados: ${(s.wish || []).length} · Ocultos: ${(s.hidden || []).length} · Búsquedas guardadas: ${(s.saved || []).length} · Aviso diario: ${s.alert && s.alert.on ? 'sí' : 'no'}`,
    r.at ? `Última búsqueda (${new Date(r.at).toLocaleString('es-ES')}): precio máx. ${r.max}, packs ${r.packs ? 'sí' : 'no'}, ${r.found} encontradas, ${r.shown} mostradas, ${r.coverage?.trim() || (r.fullTags ? 'etiquetas por lote' : 'etiquetas por cruce')}${r.partial ? ', resultados parciales' : ''}`
      : 'Todavía no ha hecho ninguna búsqueda.',
    r.at ? `Tiempos: gustos ${sx(r.ms && r.ms.ctx)}, ofertas ${sx(r.ms && r.ms.deals)}, etiquetas hasta ${sx(r.ms && r.ms.tags)}, total ${sx(r.ms && r.ms.total)}` : '',
    r.at && r.stats ? `Rendimiento: ${r.stats.requests ?? 0} consultas de catálogo · ${r.stats.cacheHits ?? 0} aciertos de caché · ${r.stats.bulkBatches ?? 0} lotes de etiquetas${Number.isFinite(r.stats.heapMB) ? ` · memoria ${r.stats.heapMB} MB` : ''}` : '',
    r.at && Object.keys(r.filtros || {}).length ? `Filtros usados: ${JSON.stringify(r.filtros)}` : '',
    'Errores recientes:',
    ...((s.errlog || []).slice(-10).map(x => `  ${x.t.slice(0, 19).replace('T', ' ')} ${x.w ? '[' + x.w + '] ' : ''}${x.m}`)),
    (s.errlog || []).length ? '' : '  ninguno'
  ].filter(l => l !== '');
  try { await navigator.clipboard.writeText(redact(lines.join('\n'))); status('Informe copiado. Revisa los datos antes de compartirlo.'); }
  catch (e) { status('No se pudo copiar el informe.'); }
}

function watchTarget(prefix = 'No se guardó la vigilancia.') {
  const { limit, error } = readBudget();
  if (!error) return limit;
  status(prefix + ' ' + error);
  return null;
}

async function importWishlist() {
  const region = cc, target = watchTarget('No se importó la wishlist.');
  if (target === null) return;
  setBusy(true);
  try {
    status('Leyendo tu wishlist de Steam…');
    const configured = $('sid').value.trim(), key = $('key').value.trim();
    const au = await authInfo();
    let sid = configured || au?.steamid;
    let ids = (await sessionData(sid, au))?.wish || [];
    let fromSession = ids.length > 0;
    if (!ids.length && !key && !au) {
      const fallback = await sessionInfo();
      if (fallback && (!sid || sid === fallback.sid) && (!configured || configured === fallback.sid)) {
        sid = fallback.sid;
        ids = fallback.data.wish;
        fromSession = ids.length > 0;
      }
    }
    if (!ids.length) {
      if (configured && /^\d{17}$/.test(sid)) {
        try {
          const r = await fetch(`https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${sid}${key ? '&key=' + encodeURIComponent(key) : ''}`,
            { credentials: 'omit', cache: 'no-store', redirect: 'error' });
          if (r.ok) ids = (((await r.json()).response || {}).items || []).map(i => String(i.appid)).filter(id => /^\d+$/.test(id));
        } catch { throw new Error('No se pudo consultar la wishlist de la cuenta configurada.'); }
      }
    }
    if (configured !== $('sid').value.trim()) throw new Error('Cambió la cuenta configurada. Vuelve a importar.');
    if (!ids.length) throw new Error('No he encontrado tu wishlist. Inicia sesión en Steam en este navegador o comprueba que tu lista de deseados sea pública.');
    const have = new Set(wish.map(w => w.id));
    const fresh = ids.filter(id => !have.has(id));
    if (!fresh.length) return status('Tu wishlist ya está toda en la lista de vigilancia.');
    const additions = [];
    let k = 0;
    await pool(fresh, 4, async id => {
      let name = '';
      try { name = (await hoverInfo(id)).name; } catch (e) {}
      additions.push({ cc: region, id, name: name || `Juego ${id}`, img: `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/capsule_184x69.jpg`, target });
      status(`Importando wishlist… ${++k}/${fresh.length}`);
    });
    if ((fromSession && au && (await authInfo())?.steamid !== sid) ||
        (fromSession && !au && sid && (await accountSteamId()) !== sid) ||
        configured !== $('sid').value.trim())
      throw new Error('Cambió la cuenta o la sesión. Vuelve a importar.');
    if (cc !== region) throw new Error('Cambió el país. Comprueba el límite y vuelve a importar.');
    await addWatched(additions); await refreshWish();
    const limit = new Intl.NumberFormat('es-ES', { style: 'currency', currency: REGIONS[region][1] }).format(target);
    status(`Importados ${fresh.length} juegos con límite de ${limit}. Ajusta el límite de cada uno en la lista.`);
  } catch (e) { logErr(e); status(redact(e.message)); }
  finally { setBusy(false); }
}

// La decisión final y la identificación de la cuenta corresponden a Steam.
function steamWishLink(g) {
  if (g.bundle || !/^[1-9]\d*$/.test(g.id) || !Number.isSafeInteger(Number(g.id))) return '';
  const label = g.wished ? 'En tu wishlist · Ver en Steam' : 'Gestionar wishlist en Steam';
  return `<a class="swbtn" data-focus="wish-${g.id}" aria-label="${label} · ${esc(g.name)} (nueva pestaña)" href="https://store.steampowered.com/app/${g.id}" target="_blank" rel="noopener noreferrer" title="Revisa tu cuenta en Steam y vuelve a buscar tras cambiar tus deseados">${g.wished ? '♥' : '♡'} ${label}</a>`;
}

function renderSaved() {
  $('saved').innerHTML = '<option value="">Búsquedas guardadas…</option>' + saved.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('');
}
const BACKUP = ['sid', 'fam', 'max', 'minUser', 'minPress', 'yFrom', 'yTo', 'minOff', 'cc', 'psize', 'compact', 'grid', 'wishfirst', 'packs', 'alert', 'wish', 'hidden', 'excl', 'saved', 'votes', 'profiles', 'features'];

function redact(message) {
  // También se aplica al copiar diagnósticos generados por versiones anteriores.
  return message
    .replace(/\b(?:cookie|authorization)\s*:[^\r\n]*/gi, '[cabecera oculta]')
    .replace(/((?:key|itad|access_token|webapi_token|sessionid|steamid)["']?\s*[:=]\s*)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^&\s]+)/gi, '$1[oculto]')
    .replace(/\b\d{17}\b/g, '[cuenta oculta]');
}

function readBackup(data) {
  const invalid = () => { throw new Error('Copia de ajustes no válida'); };
  const record = x => x && typeof x === 'object' && !Array.isArray(x);
  const strings = x => Array.isArray(x) && x.every(v => typeof v === 'string');
  const pick = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => keys.includes(k)));
  function validateInput(k, value) {
    if (typeof value !== 'string' && typeof value !== 'number') invalid();
    const text = String(value).trim();
    if (!text) return;
    if (k === 'max') {
      if (readBudget(text).error) invalid();
    } else if (k === 'yFrom' || k === 'yTo') {
      if (!/^[1-9]\d{3}$/.test(text)) invalid();
    } else if (!/^\d{1,3}$/.test(text) || +text > 100) invalid();
  }
  if (!record(data)) invalid();
  const out = pick(data, BACKUP);
  if (!Object.keys(out).length) invalid();
  for (const [k, value] of Object.entries(out)) {
    if (k === 'cc') {
      if (typeof value !== 'string' || !Object.hasOwn(REGIONS, value)) invalid();
    } else if (k === 'sid' || k === 'fam') {
      if (typeof value !== 'string') invalid();
      const ids = k === 'sid' ? [value.trim()] : value.split(/[\s,;]+/);
      if (ids.some(id => id && !/^\d{17}$/.test(id))) invalid();
    } else if (k === 'profiles') {
      try { out.profiles = parseProfiles(value); } catch { invalid(); }
    } else if (k === 'votes') {
      if (!record(value)) invalid();
      out.votes = {};
      for (const [id, vote] of Object.entries(value)) {
        if (!/^\d+$/.test(id) || !record(vote) || ![1, -1].includes(vote.sign) ||
            !strings(vote.tags) || vote.tags.length > 6 || new Set(vote.tags).size !== vote.tags.length) invalid();
        out.votes[id] = { sign: vote.sign, tags: vote.tags };
      }
    } else if (k === 'wish') {
      const seen = new Set();
      if (!Array.isArray(value)) invalid();
      out.wish = value.map(w => {
        if (!record(w) || typeof w.id !== 'string' || !/^\d+$/.test(w.id) || seen.has(w.id) ||
            typeof w.name !== 'string' || !Number.isFinite(w.target) || readBudget(w.target).error ||
            ('cc' in w && (typeof w.cc !== 'string' || !Object.hasOwn(REGIONS, w.cc)))) invalid();
        seen.add(w.id);
        return { ...pick(w, ['name', 'id', 'target', 'cc']),
          img: 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + w.id + '/capsule_184x69.jpg' };
      });
    } else if (k === 'features') {
      if (!validFeatures(value)) invalid();
    } else if (k === 'saved') {
      if (!Array.isArray(value)) invalid();
      out.saved = value.map(v => {
        if (!record(v) || typeof v.name !== 'string' || !v.name.trim() ||
            ('sel' in v && !strings(v.sel)) || ('excl' in v && !strings(v.excl)) ||
            ('kind' in v && !['', 'indie', 'aa', 'aaa', 'noindie'].includes(v.kind)) ||
            ('packs' in v && typeof v.packs !== 'boolean') ||
            ('features' in v && !validFeatures(v.features)) ||
            ('onlyLows' in v && typeof v.onlyLows !== 'boolean')) invalid();
        for (const field of dealInputs) if (field in v) validateInput(field, v[field]);
        return pick(v, ['name', ...dealInputs, 'sel', 'excl', 'kind', 'packs', 'features', 'onlyLows']);
      });
    } else if (k === 'alert') {
      if (!record(value) || typeof value.on !== 'boolean' || !Number.isFinite(value.aff) ||
          value.aff < 1 || value.aff > 100) invalid();
      out.alert = { on: value.on, aff: value.aff };
    } else if (k === 'hidden' || k === 'excl') {
      if (!strings(value) || (k === 'hidden' && value.some(id => !/^b?\d+$/.test(id)))) invalid();
    } else if (['compact', 'grid', 'wishfirst', 'packs'].includes(k)) {
      if (typeof value !== 'boolean') invalid();
    } else if (k === 'psize') {
      if (![20, 50, 100, '20', '50', '100'].includes(value)) invalid();
    } else validateInput(k, value);
  }
  return out;
}

(async () => {
  $('budgetPanel').ontoggle = $('budgetGoal').onchange = () => renderBudget(filtered());
  $('max').addEventListener('input', () => {
    if ($('budgetPanel').open && done.length) renderBudget(filtered());
  });
  votes = (await store.get('votes')).votes || {};
  $('resetVotes').hidden = !Object.keys(votes).length;
  $('resetVotes').onclick = () => {
    if (confirm('¿Restablecer tus valoraciones locales? Se conservan tu historial y tu wishlist.')) return saveVotes({});
  };
  const s = await store.get(['sid', 'key', 'max', 'fam', 'minUser', 'minPress', 'yFrom', 'yTo', 'minOff', 'itad', 'wish', 'meta', 'excl', 'hidden', 'tagids2', 'cc', 'psize', 'compact', 'grid', 'wishfirst', 'packs', 'alert', 'saved', 'welcomed', 'profiles', 'features']);
  setupFeatures(s.features);
  setupProfiles(s.profiles);
  ['sid', 'key', 'max', 'fam', 'minUser', 'minPress', 'yFrom', 'yTo', 'minOff', 'itad'].forEach(k => { if (s[k]) $(k).value = s[k]; });
  const FIELDS = ['sid', 'key', 'max', 'fam', 'minUser', 'minPress', 'yFrom', 'yTo', 'minOff', 'itad'];
  $('advanced').open = hasFilters();
  // Se guarda al escribir (no hace falta buscar antes)
  FIELDS.forEach(k => $(k).addEventListener('input', () => saveSettings({ [k]: $(k).value })));
  $('itad').oninput = () => { resetHistory(); if (done.length) view(false); };
  $('itad').onchange = () => { if (done.length) view(); };
  $('retryHistory').onclick = () => { historyFailed = false; view(); $('results').focus(); };
  if (s.tagids2) allTagNames = Object.values(s.tagids2).map(v => v.name).sort((a, b) => a.localeCompare(b));
  $('cc').innerHTML = Object.entries(REGIONS).map(([k, v]) => `<option value="${k}">${v[0]} (${v[1]})</option>`).join('');
  cc = s.cc && Object.hasOwn(REGIONS, s.cc) ? s.cc : 'ES'; $('cc').value = cc;
  PAGE = +s.psize || 20; $('psize').value = String(PAGE);
  const layout = id => {
    for (const key of ['listView', 'compact', 'grid']) $(key).checked = key === id;
    for (const key of ['compact', 'grid']) $('list').classList.toggle(key, key === id);
  };
  layout(s.compact ? 'compact' : s.grid ? 'grid' : 'listView');
  $('wishfirst').checked = !!s.wishfirst; $('packs').checked = s.packs !== false;
  const al = s.alert || {}; $('alertOn').checked = !!al.on; $('alertAff').value = al.aff || 80;
  saved = s.saved || []; renderSaved();
  wish = normalizeWish(s.wish);
  meta = s.meta || {}; excl = s.excl || []; hidden = new Set(s.hidden || []);
  function applySettings(changes) {
    const value = k => changes[k]?.newValue;
    for (const k of FIELDS) {
      if (!changes[k] || $(k).value === value(k)) continue;
      $(k).value = value(k) ?? '';
      if (k === 'itad') resetHistory();
    }
    if (changes.cc && Object.hasOwn(REGIONS, value('cc')) && cc !== value('cc')) {
      cc = $('cc').value = value('cc');
      reset(); ctx = null; refreshAnalysis(); setCur();
      status('País cambiado en otra pestaña. Busca de nuevo para ver los precios locales.');
    }
    if (changes.psize) { PAGE = +value('psize') || 20; $('psize').value = String(PAGE); page = 1; }
    if (changes.compact || changes.grid) {
      for (const k of ['compact', 'grid']) if (changes[k]) $(k).checked = !!value(k);
      layout($('compact').checked ? 'compact' : $('grid').checked ? 'grid' : 'listView');
    }
    for (const k of ['packs', 'wishfirst']) if (changes[k]) $(k).checked = !!value(k);
    if (changes.alert) {
      $('alertOn').checked = !!value('alert')?.on;
      $('alertAff').value = value('alert')?.aff || 80;
    }
    if (changes.saved) { saved = value('saved') || []; renderSaved(); }
    if (changes.wish) {
      wish = normalizeWish(value('wish'));
      renderWish();
    }
    if (changes.hidden) hidden = new Set(value('hidden') || []);
    if (changes.excl) excl = value('excl') || [];
    if (changes.features) setFeatures(value('features'));
    if (changes.profiles && value('profiles') && hasProfileDraft()) {
      $('profileStatus').textContent = 'El perfil cambió en otra pestaña. Conservamos tu borrador. Copia tus cambios antes de recargar.';
    } else if (changes.profiles && value('profiles')) {
      profiles = parseProfiles(value('profiles'));
      if (ctx?.sample) Object.assign(ctx, Gustos.learn(ctx.sample, cache, selectedProfile()));
      renderProfile();
      applyVotes();
    }
    if (done.length) view(false);
  }
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.votes) showVotes(changes.votes.newValue || {});
    const settings = Object.fromEntries(Object.entries(changes).filter(([k]) =>
      k !== 'votes' && (BACKUP.includes(k) || FIELDS.includes(k))));
    if (!Object.keys(settings).length) return;
    if (!searchJob) return applySettings(settings);
    // No mezclar criterios ni regiones durante una descarga.
    const job = searchJob;
    Object.assign(job.pendingSettings ||= {}, settings);
    job.applyChanges = () => applySettings(job.pendingSettings);
  });
  if (s.wish?.some(w => !w.cc)) {
    wish = normalizeWish(await updateSetting('wish', [], list => normalizeWish(list)));
  }
  renderWish(); refreshWish();
  setCur();
  $('ver').textContent = chrome.runtime.getManifest().version;
  $('welcome').hidden = !!s.welcomed;
  const closeWelcome = () => {
    $('welcome').hidden = true;
    $('max').focus?.();
    return store.set({ welcomed: true });
  };
  $('welcomeGo').onclick = closeWelcome;
  $('wok').onclick = closeWelcome;
  $('helpbtn').onclick = () => { $('welcome').hidden = false; $('welcomeGo').focus?.(); $('welcome').scrollIntoView?.(); };
  if (typeof document.querySelectorAll === 'function') {
    const links = [...document.querySelectorAll('.nav a[href^="#"]')];
    const mark = id => links.forEach(a => {
      if (a.hash === '#' + id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    for (const a of links) a.addEventListener('click', () => mark(a.hash.slice(1)));
    if (links.length && typeof window.scrollY === 'number' && typeof window.addEventListener === 'function') {
      let pending = false;
      const update = () => {
        pending = false;
        const y = window.scrollY + Math.min(180, window.innerHeight * .25);
        let current = links[0].hash.slice(1);
        for (const a of links) {
          const el = document.getElementById(a.hash.slice(1));
          if (el && el.getBoundingClientRect().top <= y) current = a.hash.slice(1);
        }
        mark(current);
      };
      window.addEventListener('scroll', () => {
        if (pending) return;
        pending = true;
        setTimeout(update, 80);
      }, { passive: true });
      update();
    }
  }
  $('report').onclick = copyReport;
  $('cc').onchange = () => { cc = $('cc').value; reset(); ctx = null; refreshAnalysis(); setCur(); status('País cambiado. Busca de nuevo para ver los precios locales.'); return saveSettings({ cc }); };
  $('psize').onchange = () => { PAGE = +$('psize').value; page = 1; view(); return saveSettings({ psize: PAGE }); };
  for (const id of ['listView', 'compact', 'grid']) {
    $(id).onchange = () => {
      layout($(id).checked ? id : 'listView');
      return saveSettings({ compact: $('compact').checked, grid: $('grid').checked });
    };
  }
  $('wishfirst').onchange = () => { view(); return saveSettings({ wishfirst: $('wishfirst').checked }); };
  $('packs').onchange = () => saveSettings({ packs: $('packs').checked });
  const saveAlert = patch => updateSetting('alert', { on: false, aff: 80 }, current => ({ ...current, ...patch }));
  $('alertOn').onchange = () => saveAlert({ on: $('alertOn').checked });
  $('alertAff').onchange = async () => {
    const aff = Number($('alertAff').value.trim().replace(',', '.'));
    if (aff >= 1 && aff <= 100) return saveAlert({ aff });
    $('alertAff').value = (await store.get('alert')).alert?.aff || 80;
    status('Usa un umbral entre 1 y 100. Se conserva el valor anterior.');
  };
  $('alertNow').onclick = async () => {
    await withSettingsLock(() => store.get('alert'));
    status('Comprobando ofertas nuevas… (puede tardar un par de minutos)');
    try {
      const r = await chrome.runtime.sendMessage({ type: 'alert-now' });
      const missing = r.unscored ? ` Sin afinidad calculable para ${r.unscored} juegos.` : '';
      const result = r.count ? `Aviso enviado: ${r.count} ofertas nuevas (${r.matches} encajan con tu umbral).` :
        r.partial ? 'Comprobación incompleta.' : `Sin ofertas nuevas que alcancen tu umbral (${r.matches} coincidencias).`;
      status(r.error || [result, r.warning, missing].filter(Boolean).join(' '));
    } catch (e) { status('No se pudo comprobar ahora. Inténtalo de nuevo.'); }
  };
  $('ssave').onclick = async () => {
    const name = (prompt('Nombre de la búsqueda:') || '').trim();
    if (!name) return;
    const snap = { name, ...readDealInputs(), kind: $('kind').value, packs: $('packs').checked,
      excl: [...excl], sel: [...sel], onlyLows: $('onlyLows').checked, features: readFeatures() };
    try { readBackup({ saved: [snap] }); }
    catch { return status('Revisa el presupuesto, los porcentajes y los años antes de guardar la búsqueda.'); }
    saved = await updateSetting('saved', [], list => list.filter(x => x.name !== name).concat(snap));
    renderSaved(); status(`Búsqueda «${name}» guardada.`);
  };
  $('saved').onchange = () => {
    if (!$('saved').value) return;
    const sv = saved[+$('saved').value];
    if (!sv) return;
    return run(false, sv);
  };
  $('sdel').onclick = async () => {
    if (!$('saved').value) return;
    const i = +$('saved').value;
    if (!saved[i]) return;
    const name = saved[i].name;
    saved = await updateSetting('saved', [], list => list.filter(x => x.name !== name));
    renderSaved(); status('Búsqueda borrada.');
  };
  $('bexp').onclick = async () => {
    let d;
    try { d = readBackup(await store.get(BACKUP)); }
    catch (error) {
      if (!(error instanceof StorageError)) status('No se pudo exportar. Revisa los ajustes guardados y los campos incompletos.');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    a.download = 'steam-ofertas-ajustes.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status('Ajustes exportados. La copia contiene datos personales y excluye las claves API.');
  };
  $('bimp').onclick = () => $('impfile').click();
  $('impfile').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    let data;
    try { data = readBackup(JSON.parse(await f.text())); }
    catch { return status('El archivo no es válido. Revisa la copia de ajustes.'); }
    // Validar antes de escribir todos los campos juntos y respetar los editores concurrentes.
    const write = () => store.set(data);
    try {
      await withSettingsLock(() => withProfileLock(() => globalThis.navigator?.locks
        ? navigator.locks.request('steam-ofertas-votes', write) : write()));
    } catch { return status('No se pudo guardar la copia. Comprueba el espacio disponible y vuelve a intentarlo.'); }
    location.reload();
  };
  $('go').onclick = () => run();
  $('emptyGo').onclick = () => run();
  $('sbtn').onclick = manual;
  $('simbtn').onclick = similarSearch;
  $('common').onclick = findCommon;
  $('cancel').onclick = cancelSearch;
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && searchJob) {
      e.preventDefault();
      cancelSearch();
    }
  });
  $('max').onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    return mode === 'similar' ? similarSearch() : run();
  };
  for (const id of ['minUser', 'minPress', 'minOff', 'yFrom', 'yTo'])
    $(id).onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) run(); };
  $('s').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) manual(); };
  $('sim').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) similarSearch(); };
  $('sim').oninput = () => {
    if (mode !== 'similar' || searchJob || !done.length || $('sim').value.trim() === similarQuery) return;
    const text = 'El juego de referencia cambió. Pulsa «Buscar parecidos» para actualizar.';
    clearSimilarResults(text);
    status(text);
  };
  $('q').oninput = () => { page = 1; view(); };
  setupAC($('q'), $('acq'), addTag);
  setupAC($('qx'), $('acx'), addExcl);
  $('sort').onchange = () => { autoSort = false; page = 1; view(); };
  $('onlyLows').onchange = () => { page = 1; view(); };
  $('kind').onchange = () => { page = 1; view(); };
  $('imp').onclick = importWishlist;
  $('diag').onclick = diag;
  $('fresh').onclick = () => mode === 'similar' && $('sim').value.trim() ? similarSearch(true) : run(true);
  $('clearFilters').onclick = () => {
    sel = []; excl = []; page = 1;
    $('onlyLows').checked = false;
    $('kind').value = $('q').value = $('qx').value = '';
    setFeatures();
    saveSettings({ excl, features: {} }); view(); $('results').focus();
  };
  $('unhide').onclick = async () => {
    await saveSettings({ hidden: [] });
    hidden.clear(); view(); $('results').focus();
    status('Juegos ocultos restaurados. Vuelve a buscar para incluir los que se omitieron al descargar ofertas.');
  };
  $('copy').onclick = async () => {
    const items = filtered();
    const filters = featureEntries(), now = Date.now();
    const txt = items.map(g => {
      const offer = offerFor(g);
      const warning = featureWarning(g, filters, now);
      if (mode === 'common') return [g.name, g.badge, warning, g.url].filter(Boolean).join(' — ');
      return [g.name, warning, offer.priceCents === null ? 'Precio no disponible' : eur(offer.priceCents / 100),
        discountText(offer.off), g.pct != null ? `${g.pct}% usuarios` : '',
        g.similar ? `Parecido a ${g.similar.name}: ${g.similar.percent} % (${g.similar.shared.join(', ')})` : '',
        `Afinidad ${offer.affinity === null ? '—' : offer.affinity + '%'}`,
        `Calidad del precio ${scoreText(offer.quality)}${qualitySource(offer)}`, `Recomendación ${scoreText(offer.recommendation)}`,
        offer.low ? historyText(g, offer) : '', g.url].filter(Boolean).join(' — ');
    }).join('\n');
    try { await navigator.clipboard.writeText(txt); status(`Copiadas ${items.length} líneas al portapapeles.`); }
    catch (e) { status('No se pudo copiar al portapapeles.'); }
  };
  $('chips').onclick = e => {
    const t = e.target.dataset.t, x = e.target.dataset.x;
    if (t) { sel = sel.filter(v => v !== t); page = 1; view(); $('q').focus(); }
    if (x) return updateSetting('excl', [], list => list.filter(v => v !== x)).then(list => {
      excl = list; page = 1; view(); $('qx').focus();
    });
  };
  const goPage = e => {
    const p = +e.target.dataset.p;
    if (p) { page = p; view(); $('list').focus(); $('list').scrollIntoView({ block: 'start' }); }
  };
  $('pager').onclick = goPage; $('pager2').onclick = goPage;
  $('list').onclick = e => {
    const pref = e.target.closest('.pref');
    if (pref) {
      const game = done.find(g => g.id === pref.dataset.game);
      if (game) return saveVotes(current => Gustos.vote(current, game, Number(pref.dataset.sign)));
      return;
    }
    const hb = e.target.closest('.hbtn');
    if (hb) return updateSetting('hidden', [], list => [...new Set([...list, hb.dataset.hide])]).then(list => {
      hidden = new Set(list); view();
    });
    const b = e.target.closest('.wbtn');
    if (!b || !b.dataset.id) return;
    const target = watchTarget();
    if (target === null) return;
    return addWatched([{ cc, id: b.dataset.id, name: b.dataset.name, img: b.dataset.img, target }]).then(refreshWish);
  };
  $('wish').onchange = e => {
    const el = e.target;
    if (!el.classList.contains('wt-in')) return;
    const w = wish.find(x => x.id === el.dataset.id);
    const { limit, error } = readBudget(el.value);
    if (!w) return renderWish();
    if (error) {
      el.value = String(w.target).replace('.', ',');
      $('wishStatus').textContent = 'Se conserva el límite anterior. ' + error;
      return;
    }
    return saveWish(list =>
      list.map(item => item.id === w.id && item.cc === w.cc ? { ...item, target: limit } : item)).then(refreshWish);
  };
  $('wish').onclick = e => {
    const id = e.target.classList.contains('del') && e.target.dataset.id;
    if (id) return saveWish(list => list.filter(w => w.id !== id));
  };
})();
