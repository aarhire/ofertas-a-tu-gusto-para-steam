'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('app.html');
const tick = () => new Promise(resolve => setImmediate(resolve));
const settle = async (turns = 8) => { for (let i = 0; i < turns; i++) await tick(); };
const Gustos = vm.runInNewContext(read('gustos.js') + '\nGustos;', {});

const tagDefs = [['RPG', 10], ['Story Rich', 11], ['Choices Matter', 12], ['Isometric', 13],
  ['Detective', 14], ['Narrative', 15], ['Action', 16], ['Puzzle', 17]];
const dictionary = Object.fromEntries(tagDefs.map(([name, id]) => [name.toLowerCase(), { name, id }]));
const tagIds = {
  500: [10, 11, 12, 13, 14, 15], 101: [10, 11, 12, 13], 102: [10, 11, 16],
  103: [16, 17], 104: [11, 13, 14, 15], 105: [11, 13, 14, 15]
};
const game = (id, name, price) => ({ id: String(id), name, price, currency: 'EUR', offN: 50, pct: 100,
  url: 'https://store.steampowered.com/app/' + id, img: '', orig: price * 2 });

const style = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
function tagById(id) {
  const match = html.match(new RegExp(`<[a-z][a-z0-9]*\\b[^>]*\\bid="${id}"[^>]*>`, 'i'));
  assert.ok(match, `No existe el elemento #${id} en app.html`);
  return match[0];
}
function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
  return match ? match[1] : undefined;
}
function key(key) {
  return { key, preventDefault() { this.defaultPrevented = true; } };
}

// DOM mínimo para ejecutar la página y el flujo de búsqueda con respuestas ficticias.
async function page(initial = {}) {
  const nodes = {}, events = {};
  let document;
  function makeElement(id, tagName = 'DIV') {
    const classes = new Set();
    let disabledValue = false;
    const el = {
      id, tagName, value: '', style: { setProperty(k, v) { this[k] = v; } }, dataset: {}, attributes: {}, handlers: {}, children: [],
      hidden: false, checked: false, open: false,
      addEventListener(type, fn) { this.handlers[type] = fn; },
      setAttribute(k, v) { this.attributes[k] = v; },
      removeAttribute(k) { delete this.attributes[k]; },
      getAttribute(k) { return this.attributes[k] ?? null; },
      classList: { toggle(k, on) { if (on) classes.add(k); else classes.delete(k); }, contains: k => classes.has(k) },
      focus() { document.activeElement = this; this.handlers.focus?.(); },
      contains(other) { return this.children.includes(other) || other === this; },
      querySelectorAll() { return this.children; },
      closest() { return null; },
      scrollIntoView() {},
      set innerHTML(markup) {
        this.markup = markup;
        this.children = [...markup.matchAll(/<[a-z][a-z0-9]*\b[^>]*?(?:role="option"|data-focus="[^"]+")[^>]*>/gi)].map(([tag]) => {
          const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
          const child = makeElement(attrs.id || '');
          child.attributes = { ...attrs };
          return child;
        });
      },
      get innerHTML() { return this.markup || ''; }
    };
    Object.defineProperty(el, 'disabled', {
      get() { return disabledValue; },
      set(value) { disabledValue = !!value; }
    });
    return el;
  }
  document = {
    body: makeElement('body', 'BODY'),
    activeElement: null,
    getElementById: id => nodes[id],
    addEventListener(type, fn) { events[type] = fn; }
  };
  document.activeElement = document.body;
  for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/gi)) {
    const [, tagName, attrs, id] = match;
    const el = makeElement(id, tagName.toUpperCase());
    if (/\bhidden\b/.test(attrs)) el.hidden = true;
    if (/\bchecked\b/.test(attrs)) el.checked = true;
    if (/\bopen\b/.test(attrs)) el.open = true;
    nodes[id] = el;
  }
  nodes.body = document.body;
  const sortTag = html.match(/<select\b[^>]*\bid="sort"[^>]*>([\s\S]*?)<\/select>/i);
  if (nodes.sort && sortTag) {
    nodes.sort.options = [...sortTag[1].matchAll(/<option\b[^>]*\bvalue="([^"]+)"/gi)]
      .map(([, value]) => ({ value, disabled: false }));
  }
  const state = structuredClone({ max: '10', packs: false, tagids2: dictionary, tags: {}, meta: {}, ...initial });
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
    fetch: async url => { throw Error('Transporte sin simular: ' + url); },
    window: { addEventListener() {}, fetch() { throw Error('consulta inesperada'); } },
    navigator: { userAgent: 'Navegador de prueba', clipboard: { writeText: async () => {} } },
    chrome: { storage: { local }, runtime: { sendMessage: async () => ({}), getManifest: () => ({ version: '7.10-ficticia' }) } },
    DOMParser: class { parseFromString() { return { querySelectorAll: () => [], querySelector: () => null }; } }
  });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  ctx.authInfo = async () => null;
  ctx.owned = async () => [];
  ctx.userdata = async () => null;
  ctx.familyShared = async () => [];
  ctx.getJson = async url => {
    if (!url.includes('/GetItems/')) throw Error('Consulta inesperada: ' + url);
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: tagIds[appid] || [] })) } };
  };
  ctx.parseRows = input => {
    const rows = Array.isArray(input) ? input : JSON.parse(input);
    return { items: rows, count: rows.length };
  };
  const fetchSearch = ctx.fetchSearch;
  ctx.fetchSearch = async url => {
    if (url.includes('term=')) return { html: [game(500, 'Disco Elysium', 5)], total: 1 };
    if (url.includes('category1=996')) return { html: [], total: 0 };
    const rows = [game(500, 'Disco Elysium', 5), game(101, 'Parecido Uno', 6), game(102, 'Parecido Dos', 9),
      game(103, 'Poco Parecido', 3), game(104, 'Muy Parecido', 4), game(105, 'Caro', 15)];
    return { html: rows, total: rows.length };
  };
  return { ctx, nodes, state, run, document, fetchSearch };
}

test('7.10 · el parecido por etiquetas prioriza coincidencias específicas y castiga las genéricas', () => {
  const ref = ['RPG', 'Story Rich', 'Choices Matter', 'Isometric', 'Detective', 'Narrative'];
  const identical = Gustos.similarity(ref, ref);
  assert.ok(identical.score > 0.99);
  assert.equal(identical.shared.length, ref.length);
  const specific = Gustos.similarity(ref, ['Story Rich', 'Isometric', 'Detective', 'Narrative']);
  const generic = Gustos.similarity(ref, ['Action', 'Adventure', 'Indie', 'RPG']);
  assert.ok(specific.score > generic.score);
  const none = Gustos.similarity(ref, ['Action', 'Puzzle']);
  assert.equal(none.score, 0);
  assert.equal(JSON.stringify(none.shared), '[]');
  assert.equal(JSON.stringify(Gustos.similarity([], ref)), JSON.stringify({ score: 0, shared: [] }));
  assert.equal(JSON.stringify(Gustos.similarity(ref, [])), JSON.stringify({ score: 0, shared: [] }));
});

test('7.10 · las etiquetas principales separan secuelas y juegos del mismo género', () => {
  const reference = ['Souls-like', 'Dark Fantasy', 'RPG', 'Difficult', 'Action', 'Dark', 'Fantasy',
    'Atmospheric', 'Great Soundtrack', 'Action RPG', 'Lore-Rich', 'Adventure', 'Exploration',
    'Third Person', 'Multiplayer', 'Story Rich', 'Replay Value', 'Character Customization', 'Soundtrack', 'Co-op'];
  const ds2 = ['Souls-like', 'Dark Fantasy', 'RPG', 'Difficult', 'Action', 'Third Person', 'Atmospheric',
    'Action RPG', 'Character Customization', 'Co-op', 'Multiplayer', 'Fantasy', 'Adventure', 'Medieval',
    'Dark', 'Singleplayer', 'Lore-Rich', 'Story Rich', 'PvP', 'Remake'];
  const ds3 = ['Souls-like', 'Dark Fantasy', 'Difficult', 'RPG', 'Atmospheric', 'Lore-Rich', 'Third Person',
    'Exploration', 'Story Rich', 'Action RPG', 'Co-op', 'Great Soundtrack', 'Adventure', 'Action',
    'Multiplayer', 'PvP', 'Open World', 'Singleplayer', 'Character Customization', 'Replay Value'];
  const elden = ['Souls-like', 'Open World', 'Dark Fantasy', 'RPG', 'Difficult', 'Action RPG', 'Multiplayer',
    'Third Person', 'Fantasy', 'Singleplayer', 'Online Co-Op', 'Action', 'Co-op', 'Atmospheric',
    'Great Soundtrack', 'PvP', 'Violent', '3D', 'Character Customization', 'Family Friendly'];
  const dogma = ['RPG', 'Open World', 'Character Customization', 'Fantasy', 'Action', 'Adventure', 'Action RPG',
    'Singleplayer', 'Dragons', 'Dark Fantasy', 'Third Person', 'Magic', 'Exploration', 'Atmospheric',
    'Great Soundtrack', 'Story Rich', 'Difficult', 'Multiplayer', 'JRPG', 'Hack and Slash'];
  const score = tags => Gustos.similarity(reference, tags).score;
  assert.ok(score(ds2) > score(elden));
  assert.ok(score(ds3) > score(elden));
  assert.ok(score(elden) > score(dogma), 'Elden Ring debe quedar por delante de Dragon\'s Dogma');
});

test('7.10 · la referencia prefiere el juego base o remasterizado frente a una secuela', async () => {
  const { run } = await page();
  await settle();
  const score = name => run(`referenceScore(${JSON.stringify({ name })}, 'dark souls')`);
  assert.equal(score('DARK SOULS™: REMASTERED'), 1);
  assert.equal(score('DARK SOULS™ III'), 4);
  assert.equal(score('DARK SOULS™ II: Scholar of the First Sin'), 4);
  assert.ok(score('DARK FALL: LOST SOULS') > 5, 'Un resultado ajeno no debe tomarse como referencia');
  assert.equal(run("referenceScore({ name: 'DARK SOULS™ III' }, 'dark souls 3')"), 0);
  assert.equal(run("referenceScore({ name: 'Disco Elysium - The Final Cut' }, 'disco elysium')"), 1);
});

test('7.10 · el buscador de parecidos usa el presupuesto por juego y explica las coincidencias', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  const urls = [];
  const base = ctx.fetchSearch;
  ctx.fetchSearch = async url => { urls.push(url); return base(url); };
  n.sim.value = 'Disco Elysium';
  n.max.value = '10';
  await n.simbtn.onclick();
  await settle();
  assert.ok(urls.some(url => url.includes('category1=998') && url.includes('maxprice=10') && !url.includes('specials=1')),
    'Debe consultar también juegos sin descuento dentro del precio máximo');
  assert.equal(run('mode'), 'similar');
  assert.equal(n.sort.value, 'similar');
  assert.equal(run('done.length'), 3);
  assert.deepEqual(Array.from(run('filtered().map(g => g.id)')), ['101', '104', '102']);
  assert.ok(run('done.every(g => g.price <= 10)'));
  assert.ok(!run("done.some(g => g.id === '500')"), 'No debe recomendar el propio juego de referencia');
  assert.ok(!run("done.some(g => g.id === '103')"), 'No debe incluir juegos sin parecido suficiente');
  assert.match(n.list.innerHTML, /Parecido a Disco Elysium: 84 %/);
  assert.match(n.list.innerHTML, /Story Rich, Isometric, Detective, Narrative/);
  assert.match(n.list.innerHTML, /<span class="hint">Parecido<\/span><div class="aff">84%<\/div>/);
  assert.match(n.status.textContent, /3 parecidos con «Disco Elysium»/);
  assert.doesNotMatch(n.status.textContent, /incompleta/i);
});

test('7.10 · el límite de precio se aplica a cada juego y no al presupuesto total', async () => {
  const { nodes: n, run } = await page();
  await settle();
  n.sim.value = 'Disco Elysium';
  n.max.value = '5';
  await n.simbtn.onclick();
  await settle();
  assert.deepEqual(Array.from(run('done.map(g => g.id)')), ['104']);
  assert.equal(run('done[0].price'), 4);
  assert.ok(run('done.every(g => g.price <= 5)'));
});

test('7.10 · ordenar por parecido sigue disponible tras una búsqueda normal', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  n.max.value = '10';
  await ctx.run();
  await settle();
  assert.equal(run('mode'), 'deals');
  const option = () => n.sort.options.find(o => o.value === 'similar');
  assert.equal(option().disabled, false, 'La opción de parecido no debe quedar deshabilitada');
  n.sim.value = 'Disco Elysium';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('mode'), 'similar');
  assert.equal(n.sort.value, 'similar');
  assert.equal(option().disabled, false);
  n.sort.value = 'price';
  n.sort.onchange();
  assert.equal(option().disabled, false);
  n.sort.value = 'similar';
  n.sort.onchange();
  assert.equal(n.sort.value, 'similar');
  assert.equal(option().disabled, false);
});

test('7.10 · quitar o cambiar el juego de referencia limpia los parecidos', async () => {
  const { nodes: n, run } = await page();
  await settle();
  n.sim.value = 'Disco Elysium';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('done.length'), 3);
  n.sim.value = '';
  n.sim.oninput();
  assert.equal(run('done.length'), 0);
  assert.equal(run('mode'), 'similar');
  assert.equal(n.empty.hidden, false);
  assert.match(n.emptyText.textContent, /juego de referencia/);
  assert.match(n.status.textContent, /juego de referencia cambió/);
  n.sim.value = 'Disco Elysium';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('done.length'), 3);
  n.sim.value = 'Otro juego';
  n.sim.oninput();
  assert.equal(run('done.length'), 0);
  n.sim.value = '';
  await n.simbtn.onclick();
  assert.equal(run('done.length'), 0);
  assert.match(n.status.textContent, /Escribe el nombre del juego de referencia/);
  n.sim.value = 'Disco Elysium';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('done.length'), 3);
  n.s.value = '';
  await n.sbtn.onclick();
  assert.equal(run('done.length'), 0);
  assert.equal(run('mode'), 'manual');
  assert.match(n.status.textContent, /Escribe el nombre de un juego o saga/);
});

test('7.10 · tras un intento vacío de parecidos, una búsqueda válida sí se ejecuta', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  n.max.value = '10';
  await ctx.run();
  await settle();
  assert.equal(run('mode'), 'deals');
  assert.equal(run('done.length'), 5);
  n.sim.value = '';
  n.simbtn.onclick({ type: 'click' });
  await settle();
  assert.match(n.status.textContent, /Escribe el nombre del juego de referencia/);
  assert.match(n.similarStatus.textContent, /Escribe el nombre del juego de referencia/);
  n.sim.value = 'Disco Elysium';
  await n.simbtn.onclick({ type: 'click' });
  await settle();
  assert.equal(run('mode'), 'similar');
  assert.equal(run('done.length'), 3);
  assert.deepEqual(Array.from(run('filtered().map(g => g.id)')), ['101', '104', '102']);
  assert.equal(n.empty.hidden, true);
  assert.match(n.similarStatus.textContent, /3 parecidos con «Disco Elysium»/);
});

test('7.10 · los filtros de ofertas y resultado no bloquean el buscador de parecidos', async () => {
  const { nodes: n, run } = await page();
  await settle();
  n.minOff.value = '99';
  n.yFrom.value = '2030';
  n.minUser.value = '99';
  n.kind.value = 'aaa';
  n.sim.value = 'Disco Elysium';
  n.max.value = '10';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('mode'), 'similar');
  assert.equal(n.kind.value, '');
  assert.equal(run('done.length'), 3);
  assert.deepEqual(Array.from(run('filtered().map(g => g.id)')), ['101', '104', '102']);
  assert.match(n.list.innerHTML, /Parecido a Disco Elysium/);
});

test('7.10 · Actualizar datos e Intro en el precio reejecutan la búsqueda de parecidos', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  n.sim.value = 'Disco Elysium';
  n.max.value = '10';
  await n.simbtn.onclick();
  await settle();
  assert.equal(run('done.length'), 3);
  let calls = 0;
  const base = ctx.fetchSearch;
  ctx.fetchSearch = async url => {
    if (url.includes('maxprice=')) calls++;
    return base(url);
  };
  n.max.value = '5';
  await n.fresh.onclick();
  await settle();
  assert.equal(run('mode'), 'similar');
  assert.deepEqual(Array.from(run('done.map(g => g.id)')), ['104']);
  assert.ok(calls > 0, 'Actualizar datos debe volver a consultar las ofertas');
  assert.match(n.status.textContent, /1 parecidos con «Disco Elysium» por hasta/);
  n.max.value = '10';
  await n.max.onkeydown(key('Enter'));
  await settle();
  assert.equal(run('mode'), 'similar');
  assert.equal(run('done.length'), 3);
});

test('7.10 · el buscador de parecidos exige referencia y presupuesto válidos', async () => {
  const { nodes: n, ctx } = await page();
  await settle();
  let searches = 0;
  ctx.fetchSearch = async () => { searches++; return { html: [], total: 0 }; };
  n.sim.value = '';
  await n.simbtn.onclick();
  assert.match(n.status.textContent, /Escribe el nombre del juego de referencia/);
  n.sim.value = 'Disco Elysium';
  n.max.value = '0';
  await n.simbtn.onclick();
  assert.match(n.status.textContent, /precio máximo positivo/);
  assert.equal(searches, 0);
});

test('7.10 · la sección de parecidos y su opción de orden están declaradas', () => {
  const section = tagById('similar');
  assert.equal(attr(section, 'aria-labelledby'), 'similarTitle');
  assert.match(html, /<h2\b[^>]*\bid="similarTitle"[^>]*>/i);
  assert.match(html, /<a href="#similar">Juegos parecidos<\/a>/);
  assert.equal(attr(tagById('sim'), 'aria-errormessage'), 'status');
  assert.match(html, /<option value="similar">Parecido al juego<\/option>/);
});
