const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('app.html');
const tick = () => new Promise(resolve => setImmediate(resolve));
const game = id => ({ id: String(id), name: 'Juego ' + id, price: 4, currency: 'EUR', offN: 50, pct: 100,
  url: 'https://store.steampowered.com/app/' + id, img: '', orig: 8 });
const dictionary = { puzzle: { id: 1, name: 'Puzzle' }, stealth: { id: 2, name: 'Stealth' } };
const library = [{ appid: 11, name: 'Uno', playtime_forever: 600 },
  { appid: 12, name: 'Dos', playtime_forever: 25, playtime_2weeks: 15 }];
function reply(url) {
  const input = JSON.parse(new URL(url).searchParams.get('input_json'));
  return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: [appid % 2 ? 1 : 2] })) } };
}
function key(key) {
  return { key, preventDefault() { this.defaultPrevented = true; } };
}

// DOM mínimo para los eventos de la página. Las respuestas de Steam y el almacenamiento
// son locales. No se sustituye el motor de afinidad, la paginación ni el ciclo de búsqueda.
async function page(initial = {}) {
  const nodes = {}, events = {};
  const document = { getElementById: id => nodes[id], addEventListener(type, fn) { events[type] = fn; } };
  function element(id) {
    const classes = new Set();
    return {
      id, value: '', style: {}, dataset: {}, attributes: {}, handlers: {}, children: [],
      addEventListener(type, fn) { this.handlers[type] = fn; },
      setAttribute(k, v) { this.attributes[k] = v; },
      removeAttribute(k) { delete this.attributes[k]; },
      classList: { toggle(k, on) { if (on) classes.add(k); else classes.delete(k); }, contains: k => classes.has(k) },
      focus() { document.activeElement = this; },
      contains(el) { return this.children.includes(el) || el === this; },
      querySelectorAll() { return this.children; },
      scrollIntoView(options) { this.scrolled = options; },
      set innerHTML(markup) {
        this.markup = markup;
        this.children = [...markup.matchAll(/role="option" id="([^"]+)"|data-focus="([^"]+)"/g)].map(([, option, focus]) => {
          const child = element(option);
          child.dataset.focus = focus;
          return child;
        });
      },
      get innerHTML() { return this.markup || ''; }
    };
  }
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) nodes[id] = element(id);
  const state = structuredClone({ max: '10', packs: false, tagids2: dictionary,
    tags: { 11: { tags: { Puzzle: 1 } }, 12: { tags: { Stealth: 1 } } }, ...initial });
  const local = {
    get(keys, cb) {
      const chosen = Array.isArray(keys) ? keys : [keys];
      cb(structuredClone(Object.fromEntries(chosen.filter(k => k in state).map(k => [k, state[k]]))));
    },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const ctx = vm.createContext({
    AbortController, URL, URLSearchParams, TextEncoder, document,
    setTimeout: fn => setImmediate(fn), clearTimeout: clearImmediate,
    window: { addEventListener() {}, fetch() { throw Error('consulta inesperada'); } },
    chrome: { storage: { local }, runtime: { sendMessage: async () => ({}), getManifest: () => ({}) } }
  });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  ctx.authInfo = async () => ({ steamid: '1' });
  ctx.owned = async () => structuredClone(library);
  ctx.userdata = async () => ({ owned: [], wish: [] });
  ctx.familyShared = async () => [];
  ctx.getJson = async url => reply(url);
  ctx.parseRows = rows => ({ items: rows, count: rows.length });
  const fetchSearch = ctx.fetchSearch;
  ctx.fetchSearch = async url => {
    let rows = url.includes('category1=996') ? [] : [game(1), game(2)];
    const tag = /[?&]tags=(\d+)/.exec(url)?.[1];
    if (tag === '1') rows = rows.filter(g => g.id === '1');
    else if (tag === '2') rows = rows.filter(g => g.id === '2');
    return { html: rows, total: rows.length };
  };
  return { ctx, nodes, state, run, document, events, fetchSearch };
}

test('la navegación interna tiene destinos únicos, salto directo, regiones y controles nativos', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  const hrefs = [...html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
  assert.ok(hrefs.length >= 7);
  for (const id of hrefs) assert.ok(ids.includes(id), id);
  assert.match(html, /class="skip" href="#results"/);
  assert.match(html, /name="viewport" content="width=device-width/);
  assert.match(html, /role="progressbar"[^>]+aria-valuemax="100"/);
  assert.match(html, /:focus-visible\{outline:[^}]+solid/);
  assert.match(html, /prefers-reduced-motion:reduce/);
  assert.match(html, /repeat\(auto-fill,minmax\(min\(100%,290px\),1fr\)\)/);
  assert.match(html, /@media\(max-width:760px\)[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
  assert.doesNotMatch(html, /\.compact [^{]*(?:\.pref|\.swbtn|\.wbtn|\.hbtn)[^{]*\{display:none/);
});

test('la vista compacta antigua se conserva y cuadrícula, lista y copia son coherentes', async () => {
  const { nodes: n, ctx, state } = await page({ compact: true });
  assert.equal(n.list.classList.contains('compact'), true);
  await ctx.run();
  const results = n.list.innerHTML;
  assert.match(results, /Más como este/);
  assert.match(results, /Vigilar/);
  n.grid.checked = true;
  await n.grid.onchange();
  assert.equal(n.list.innerHTML, results);
  assert.equal(n.compact.checked, false);
  assert.equal(n.list.classList.contains('grid'), true);
  assert.equal(state.grid, true);
  assert.equal(state.compact, false);
  const reopened = await page(state);
  assert.equal(reopened.nodes.grid.checked, true);
  reopened.nodes.listView.checked = true;
  await reopened.nodes.listView.onchange();
  assert.equal(reopened.nodes.list.classList.contains('grid'), false);
  assert.equal(reopened.state.compact, false);
  assert.throws(() => ctx.readBackup({ grid: 'sí' }), /no válida/);
});

test('dos perfiles editables recalculan sin consultar de nuevo y conservan historial, votos y avisos', async () => {
  const { ctx, nodes: n, state, run } = await page({ votes: { 7: { sign: 1, tags: [] } } });
  await ctx.run();
  assert.match(n.profileSummary.textContent, /1 del historial, 1 recientes/);
  assert.match(n.profileTags.innerHTML, /Puzzle · 100 %/);
  assert.match(n.profileTags.innerHTML, /Stealth.*últimas 2 semanas/);
  const original = structuredClone(state.profP);
  assert.equal(run('filtered()[0].id'), '1');
  let calls = 0;
  ctx.getJson = ctx.fetchSearch = () => { calls++; throw Error('inesperado'); };
  n.newProfile.onclick();
  n.profileName.value = 'Reciente <b>';
  n.history.value = '0';
  await n.saveProfile.onclick();
  assert.equal(run('filtered()[0].id'), '2');
  assert.deepEqual(state.profP, { Stealth: 1 });
  assert.equal(state.profiles.active, 1);
  assert.equal(state.profiles.items[0].history, 55);
  assert.match(n.profile.innerHTML, /Reciente &lt;b&gt;/);
  assert.match(n.profileTags.innerHTML, /Puzzle/);
  n.profile.value = '0';
  await n.profile.onchange();
  assert.deepEqual(state.profP, original);
  assert.equal(run('filtered()[0].id'), '1');
  n.profileTags.onchange({ target: { value: '2', dataset: { tag: 'Stealth' } } });
  await n.saveProfile.onclick();
  assert.equal(run('filtered()[0].id'), '2');
  assert.deepEqual(state.profiles.items[0].factors, [['Stealth', 2]]);
  n.profileTags.onchange({ target: { value: '0', dataset: { tag: 'Stealth' } } });
  await n.saveProfile.onclick();
  assert.deepEqual(state.profP, { Puzzle: 1 });
  assert.match(n.profileTags.innerHTML, /value="0" selected>Ignorar/);
  n.defaultProfile.onclick();
  assert.deepEqual(state.profP, { Puzzle: 1 }, 'restablecer solo modifica el borrador');
  await n.saveProfile.onclick();
  assert.deepEqual(state.profP, original);
  assert.equal(state.votes[7].sign, 1);
  assert.equal(calls, 0);
  const reopened = await page(state);
  assert.equal(reopened.nodes.profileName.value, 'Principal');
  reopened.nodes.profile.value = '1';
  await reopened.nodes.profile.onchange();
  assert.equal(reopened.nodes.history.value, '0');
  await reopened.ctx.run();
  assert.deepEqual(reopened.state.profP, { Stealth: 1 });
});

test('validar perfiles impide pesos inválidos, nombres duplicados y datos ajenos en la copia', async () => {
  const { ctx, nodes: n, state } = await page();
  assert.match(n.profileSummary.textContent, /Busca ofertas/);
  n.newProfile.onclick();
  n.profileName.value = ' principal ';
  await n.saveProfile.onclick();
  assert.equal(state.profiles, undefined);
  assert.match(n.profileStatus.textContent, /nombre único/);
  n.profileName.value = 'Solo votos';
  for (const value of ['-2', '1.2', '', '101']) {
    n.recent.value = value;
    await n.saveProfile.onclick();
    assert.equal(state.profiles, undefined);
  }
  n.history.value = n.recent.value = n.desired.value = '0';
  await n.saveProfile.onclick();
  await ctx.run();
  assert.equal(n.sort.value, 'off');
  assert.deepEqual(state.profP, {});
  const profiles = structuredClone(state.profiles);
  const imported = structuredClone(profiles);
  imported.items[0].unknown = 'campo ajeno';
  assert.deepEqual(structuredClone(ctx.readBackup({ profiles: imported, profP: { Puzzle: 1 } })), { profiles });
  for (const value of [null, {}, { ...profiles, active: 3 },
    ...[[['RPG', 7]], [['RPG', 2], ['RPG', 0]], [[{}, 0]], [null]].map(factors =>
      ({ active: 0, items: [{ ...profiles.items[0], factors }] }))])
    assert.throws(() => ctx.readBackup({ profiles: value }), /no válida/);
});

test('teclado de etiquetas, estado vacío, foco al paginar y tras recalcular votos', async () => {
  const { ctx, nodes: n, run, document } = await page();
  await ctx.run();
  n.q.handlers.focus();
  assert.equal(n.q.attributes['aria-expanded'], 'true');
  n.q.handlers.keydown(key('ArrowUp'));
  assert.equal(n.q.attributes['aria-activedescendant'], 'acq-1');
  assert.equal(n.acq.children[1].attributes['aria-selected'], 'true');
  n.q.handlers.keydown(key('ArrowDown'));
  assert.equal(n.q.attributes['aria-activedescendant'], 'acq-0');
  n.q.handlers.keydown(key('Escape'));
  assert.equal(n.q.attributes['aria-expanded'], 'false');
  assert.equal(n.q.attributes['aria-activedescendant'], undefined);
  n.q.handlers.keydown(key('ArrowDown'));
  n.q.handlers.keydown(key('Enter'));
  for (let i = 0; i < 10 && run('filtered().length') !== 1; i++) await tick();
  assert.equal(run('filtered().length'), 1);
  n.q.value = 'nada';
  n.q.oninput();
  assert.equal(n.empty.hidden, false);
  assert.equal(n.copy.disabled, true);
  assert.match(n.emptyText.textContent, /Quita alguna etiqueta/);
  n.clearFilters.onclick();
  assert.equal(n.empty.hidden, true);
  assert.equal(run('filtered().length'), 2);
  run('PAGE = 1; view()');
  n.pager2.onclick({ target: { dataset: { p: '2' } } });
  assert.match(n.pager.innerHTML, /Página 2" aria-current="page"/);
  assert.match(n.list.innerHTML, /Juego 2/);
  assert.equal(document.activeElement, n.list);
  assert.equal(n.list.scrolled.block, 'start');
  n.list.children.find(el => el.dataset.focus === 'vote-2-1').focus();
  await ctx.saveVotes({ 2: { sign: 1, tags: ['Stealth'] } });
  assert.equal(document.activeElement.dataset.focus, 'vote-2-1');
  assert.ok(n.list.contains(document.activeElement));
});

test('las primeras ofertas se ven mientras faltan páginas, sin exponer ocultos, poseídos ni acciones', async () => {
  const { ctx, nodes: n, run, state } = await page({ hidden: ['3'] });
  const wait = Promise.withResolvers(), reached = Promise.withResolvers();
  ctx.fetchSearch = async url => {
    if (url.includes('start=3')) { reached.resolve(); return wait.promise; }
    return { html: [game(1), game(3), game(11)], total: 4 };
  };
  const result = ctx.run();
  await reached.promise;
  assert.equal(n.previewNote.hidden, false);
  assert.match(n.list.innerHTML, /Juego 1</);
  assert.doesNotMatch(n.list.innerHTML, /Juego 3<|Juego 11<|Vigilar|Más como este|NaN/);
  assert.equal(run('done.length'), 0);
  assert.equal(state.lastIds, undefined);
  assert.equal(n.go.disabled, true);
  wait.resolve({ html: [game(2)], total: 4 });
  await result;
  assert.equal(n.previewNote.hidden, true);
  assert.equal(n.progress.attributes['aria-valuenow'], '100');
  assert.equal(n.go.disabled, false);
  assert.deepEqual(state.lastIds, ['1', '2']);
  assert.match(n.list.innerHTML, /Juego 2/);
  assert.match(n.list.innerHTML, /Vigilar/);
  assert.equal(run('done.length'), 2);
});

test('la cancelación aborta el lote y una respuesta tardía no modifica la búsqueda siguiente', async () => {
  const previous = { lastIds: ['90'], profP: { Anterior: 1 }, profileAt: 12, lastReport: { found: 5 } };
  const { ctx, nodes: n, state, run, document } = await page(previous);
  const wait = Promise.withResolvers(), reached = Promise.withResolvers();
  ctx.getJson = (url, opts) => { reached.resolve(opts.signal); return wait.promise; };
  const pending = ctx.run();
  const signal = await reached.promise;
  assert.equal(signal.aborted, false);
  assert.equal(document.activeElement, n.cancel);
  n.cancel.onclick();
  assert.equal(signal.aborted, true);
  assert.equal(n.go.disabled, false);
  assert.equal(n.loader.hidden, true);
  assert.equal(document.activeElement, n.go);
  assert.equal(n.list.innerHTML, '');
  assert.match(n.status.textContent, /cancelada/);
  for (const [k, v] of Object.entries(previous)) assert.deepEqual(state[k], v);
  assert.equal(state.dc, undefined);
  ctx.getJson = async url => reply(url);
  ctx.fetchSearch = async () => ({ html: [game(9)], total: 1 });
  await ctx.run();
  const final = structuredClone(state), text = n.status.textContent;
  assert.match(text, /^Listo:/);
  wait.resolve({ response: { store_items: [{ appid: 1, tagids: [1] }] } });
  await pending;
  assert.deepEqual(state, final);
  assert.equal(n.status.textContent, text);
  assert.equal(run('done[0].id'), '9');
  assert.doesNotMatch(n.list.innerHTML, /Juego 1</);
  assert.equal(state.errlog, undefined);
});

test('Escape cancela la lupa y su finally tardío no desbloquea otra búsqueda en curso', async () => {
  const { ctx, nodes: n, events, document } = await page();
  const first = Promise.withResolvers(), ready = Promise.withResolvers();
  ctx.getJson = async () => { ready.resolve(); return first.promise; };
  n.s.value = 'Juego';
  const manual = n.sbtn.onclick();
  await ready.promise;
  assert.match(n.list.innerHTML, /Juego 1/);
  const event = key('Escape');
  events.keydown(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(document.activeElement, n.s);
  assert.equal(n.previewNote.hidden, true);
  const next = Promise.withResolvers();
  ctx.loadDeals = () => next.promise;
  const search = n.go.onclick();
  first.resolve({});
  await manual;
  assert.equal(n.loader.hidden, false);
  assert.equal(n.sbtn.disabled, true);
  assert.equal(n.go.disabled, true);
  next.resolve([]);
  await search;
  assert.equal(n.go.disabled, false);
  assert.equal(n.empty.hidden, false);
  assert.match(n.emptyText.textContent, /precio máximo/);
});

test('cancelar durante el análisis de prensa conserva el informe y evita consultas duplicadas', async () => {
  const { ctx, nodes: n, state, run } = await page({ minPress: '70', lastIds: ['88'] });
  const waiting = Promise.withResolvers(), ready = Promise.withResolvers();
  let requests = 0;
  ctx.fetch = async (url, opts) => {
    requests++;
    return { ok: true, json: () => { ready.resolve(opts.signal); return waiting.promise; } };
  };
  const result = ctx.run();
  const signal = await ready.promise;
  assert.equal(n.list.innerHTML, '', 'sin nota verificada no se incluye en la vista previa');
  n.cancel.onclick();
  waiting.resolve({ 1: { data: { metacritic: { score: 97 } } } });
  await result;
  assert.equal(signal.aborted, true);
  assert.equal(requests, 1);
  assert.deepEqual(state.lastIds, ['88']);
  assert.equal(state.meta, undefined);
  assert.equal(run('done.length'), 0);
  assert.equal(run('meta[1]'), undefined);
  assert.equal(n.loader.hidden, true);
});

test('una consulta de precios de otra región no escribe en la nueva página', async () => {
  const { ctx, nodes: n, run } = await page();
  n.itad.value = 'simulada';
  const wait = Promise.withResolvers(), started = Promise.withResolvers();
  ctx.fetch = async url => ({ json: async () => {
    if (url.includes('/lookup/')) return { 'app/1': 'uno' };
    started.resolve(new URL(url).searchParams.get('country'));
    return wait.promise;
  } });
  const loading = ctx.loadLows([game(1)]);
  assert.equal(await started.promise, 'ES');
  n.cc.value = 'US';
  n.cc.onchange();
  wait.resolve([{ id: 'uno', low: { price: { currency: 'EUR', amount: 4 } } }]);
  await loading;
  assert.equal(run('lows[1]'), undefined);
  assert.equal(n.list.innerHTML, '');
  assert.match(n.status.textContent, /País cambiado/);
});

test('cancelar Actualizar datos recupera la página, el orden, la caché y el borrador anterior', async () => {
  const { ctx, nodes: n, state, run } = await page();
  await ctx.run();
  n.sort.value = 'price';
  n.sort.onchange();
  run('PAGE = 1; page = 2; view()');
  n.newProfile.onclick();
  n.profileName.value = 'Fin de semana';
  n.history.value = '20';
  n.profileTags.onchange({ target: { value: '2', dataset: { tag: 'Stealth' } } });
  const previous = structuredClone(state), markup = n.list.innerHTML;
  const wait = Promise.withResolvers(), ready = Promise.withResolvers();
  let requests = 0;
  ctx.fetchSearch = async () => { requests++; ready.resolve(); return wait.promise; };
  const pending = n.fresh.onclick();
  await ready.promise;
  n.cancel.onclick();
  assert.equal(n.sort.value, 'price');
  assert.equal(run('page'), 2);
  assert.equal(n.list.innerHTML, markup);
  assert.match(n.status.textContent, /resultados anteriores/);
  assert.equal(n.profileName.value, 'Fin de semana');
  assert.equal(n.history.value, '20');
  assert.match(n.profileTags.innerHTML, /value="2" selected>Doble/);
  wait.resolve({ html: [game(99)], total: 1 });
  await pending;
  assert.equal(requests, 1);
  assert.deepEqual(state.dc, previous.dc);
  assert.deepEqual(state.lastReport, previous.lastReport);
  assert.deepEqual(state.profP, previous.profP);
  assert.equal(n.list.innerHTML, markup);
  await n.saveProfile.onclick();
  assert.equal(state.profiles.items[1].history, 20);
  assert.deepEqual(state.profiles.items[1].factors, [['Stealth', 2]]);
});

test('AbortSignal llega al transporte y detiene los reintentos de paginación', async () => {
  const { ctx, nodes: n, state, fetchSearch } = await page();
  ctx.fetchSearch = fetchSearch;
  const started = Promise.withResolvers();
  const calls = [];
  ctx.fetch = (url, opts) => new Promise((resolve, reject) => {
    calls.push(url);
    opts.signal.addEventListener('abort', () => reject(opts.signal.reason), { once: true });
    started.resolve(opts.signal);
  });
  const pending = ctx.run();
  const signal = await started.promise;
  n.cancel.onclick();
  await pending;
  assert.equal(signal.aborted, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /count=500/);
  assert.equal(state.errlog, undefined);
  assert.equal(state.dc, undefined);
  assert.equal(n.list.attributes['aria-busy'], 'false');
  assert.match(n.status.textContent, /cancelada/);
});

test('los lotes progresivos muestran puntuaciones reales antes del último lote y paran al cancelar', async () => {
  const { ctx, nodes: n, state } = await page();
  ctx.loadDeals = async () => Array.from({ length: 501 }, (_, i) => game(i + 100));
  const pending = Promise.withResolvers(), reached = Promise.withResolvers();
  const calls = [];
  ctx.getJson = async url => {
    const start = JSON.parse(new URL(url).searchParams.get('input_json')).ids[0].appid;
    calls.push(start);
    if (start === 100) return reply(url);
    if (start === 500) reached.resolve();
    await pending.promise;
    return reply(url);
  };
  const result = ctx.run();
  await reached.promise;
  assert.equal(n.previewNote.hidden, false);
  assert.equal(n.list.attributes['aria-busy'], 'true');
  assert.match(n.list.innerHTML, /class="aff">65%/);
  assert.match(n.list.innerHTML, /Puzzle \(historial\)/);
  assert.ok(Number(n.progress.attributes['aria-valuenow']) < 100);
  assert.equal(state.lastReport, undefined);
  n.cancel.onclick();
  pending.resolve();
  await result;
  assert.deepEqual(calls, [100, 200, 300, 400, 500]);
  assert.equal(n.list.innerHTML, '');
  assert.equal(state.lastReport, undefined);
  assert.equal(state.profP, undefined);
});

test('un fallo temprano de biblioteca interrumpe las descargas sin reactivar la interfaz antigua', async () => {
  const { ctx, nodes: n, state, document } = await page();
  n.max.value = '0';
  await n.go.onclick();
  assert.equal(document.activeElement, n.max);
  assert.equal(n.max.attributes['aria-invalid'], 'true');
  n.max.value = '5';
  n.fam.value = 'inválido';
  const wait = Promise.withResolvers();
  let signal;
  ctx.loadDeals = (ceiling, packs, job) => { signal = job.signal; return wait.promise; };
  await n.go.onclick();
  assert.equal(signal.aborted, true);
  assert.equal(n.max.attributes['aria-invalid'], undefined);
  assert.equal(n.go.disabled, false);
  assert.equal(n.empty.hidden, false);
  assert.match(n.status.textContent, /17 dígitos/);
  n.fam.value = '';
  n.s.value = '';
  await n.sbtn.onclick();
  assert.equal(document.activeElement, n.s);
  n.s.value = 'Sin coincidencia';
  ctx.fetchSearch = async () => ({ html: [], total: 0 });
  await n.sbtn.onclick();
  wait.resolve([game(99)]);
  await tick();
  assert.equal(n.s.attributes['aria-invalid'], undefined);
  assert.match(n.status.textContent, /Sin resultados/);
  assert.match(n.emptyText.textContent, /nombre más corto/);
  assert.equal(n.retry.href, '#lookup');
  assert.equal(n.list.innerHTML, '');
  assert.equal(state.lastIds, undefined);
});

test('una respuesta de sesión tardía no modifica la identidad ni el perfil de otra búsqueda', async () => {
  const { ctx, state, nodes: n } = await page();
  const slow = Promise.withResolvers(), started = Promise.withResolvers();
  ctx.authInfo = () => { started.resolve(); return slow.promise; };
  const old = ctx.run();
  await started.promise;
  n.cancel.onclick();
  ctx.authInfo = async () => ({ steamid: '2' });
  await ctx.run();
  const saved = structuredClone(state);
  slow.resolve({ steamid: '3' });
  await old;
  assert.equal(n.sid.value, '2');
  assert.deepEqual(state, saved);
  assert.match(n.status.textContent, /^Listo:/);
});

test('ignorar una fuente no sobrescribe el aviso calculado desde otra pestaña', async () => {
  const { ctx, nodes: n, state } = await page();
  await ctx.run();
  state.profileAt++;
  state.profP = { Otro: 1 };
  n.history.value = '0';
  await n.saveProfile.onclick();
  assert.deepEqual(state.profP, { Otro: 1 });
  assert.match(n.profileStatus.textContent, /Busca ofertas/);
  assert.equal(state.profiles.items[0].history, 0);
  assert.match(n.list.innerHTML, /Stealth \(últimas 2 semanas\)/);
});

test('la caché regional solo contiene los datos de tienda, sin personalización de juegos ni packs', async () => {
  const { ctx, nodes: n, state } = await page({ packs: true });
  const pack = { ...game('b3'), bundle: true, apps: ['11', '1'], off: '-25%', badge: 'Pack de 2 juegos' };
  const singles = [game(1), game(11)];
  ctx.fetchSearch = async url => {
    const rows = url.includes('category1=996') ? [pack] : singles;
    return { html: structuredClone(rows), total: rows.length };
  };
  await ctx.run();
  assert.match(n.list.innerHTML, /ya tienes 1/);
  assert.deepEqual(state.dc.find(e => e.packs).items, [pack]);
  assert.deepEqual(state.dc.find(e => !e.packs).items, singles);
  ctx.owned = async () => [];
  ctx.fetchSearch = () => { throw Error('Se debería reutilizar la caché'); };
  await ctx.run();
  assert.match(n.status.textContent, /^Listo:/);
  assert.doesNotMatch(n.list.innerHTML, /ya tienes 1|En tu biblioteca|Encaja por/);
  assert.match(n.list.innerHTML, /Juego 11/);
});

test('una búsqueda guardada cancelada no deja etiquetas o exclusiones en la siguiente', async () => {
  const saved = [{ name: 'Sigilo', max: '10', sel: ['Stealth'], excl: ['Puzzle'], kind: 'indie' }];
  const { ctx, state, nodes: n, run } = await page({ saved, excl: [] });
  await ctx.run();
  const first = n.list.innerHTML;
  const wait = Promise.withResolvers(), started = Promise.withResolvers();
  ctx.getJson = async url => { started.resolve(); await wait.promise; return reply(url); };
  n.saved.value = '0';
  const pending = n.saved.onchange();
  await started.promise;
  assert.equal(n.previewNote.hidden, true, 'no adelantar juegos antes de verificar sus etiquetas');
  n.cancel.onclick();
  wait.resolve();
  await pending;
  assert.equal(n.list.innerHTML, first);
  assert.equal(n.kind.value, '');
  assert.deepEqual(state.excl, []);
  assert.equal(run('sel.length + excl.length'), 0);
  await ctx.run();
  assert.equal(run('filtered().length'), 2);
  await n.saved.onchange();
  assert.deepEqual(state.excl, ['Puzzle']);
  assert.equal(run('filtered().length'), 1);
  assert.equal(run('filtered()[0].id'), '2');
});

test('una pestaña con datos antiguos no puede sobrescribir los perfiles de otra', async () => {
  const { nodes: n, state, ctx } = await page();
  const locks = [];
  ctx.navigator = { locks: { request: async (name, fn) => { locks.push(name); return fn(); } } };
  await n.saveProfile.onclick();
  state.profiles.items[0].name = 'Guardado en otra pestaña';
  n.profileName.value = 'Borrador local';
  await n.saveProfile.onclick();
  assert.equal(state.profiles.items[0].name, 'Guardado en otra pestaña');
  assert.equal(n.profileName.value, 'Borrador local');
  assert.match(n.profileStatus.textContent, /otra pestaña/);
  assert.equal(n.profile.disabled, false);
  assert.deepEqual(locks, ['steam-ofertas-profiles', 'steam-ofertas-profiles']);
});
