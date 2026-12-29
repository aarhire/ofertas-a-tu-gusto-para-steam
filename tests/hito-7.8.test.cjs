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

/* ---------- utilidades estáticas sobre app.html ---------- */
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function tagById(id) {
  const match = html.match(new RegExp(`<[a-z][a-z0-9]*\\b[^>]*\\bid="${escapeRe(id)}"[^>]*>`, 'i'));
  assert.ok(match, `No existe el elemento #${id} en app.html`);
  return match[0];
}
function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${escapeRe(name)}="([^"]*)"`, 'i'));
  return match ? match[1] : undefined;
}
function elementWithText(id) {
  const match = html.match(new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\bid="${escapeRe(id)}"[^>]*>([\\s\\S]*?)<\\/\\1>`, 'i'));
  assert.ok(match, `No existe el elemento #${id} en app.html`);
  return { tag: match[0], text: match[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() };
}

const style = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
function cssRules(source = style) {
  const rules = [];
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    if (open === -1) break;
    const selector = source.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < source.length && depth) {
      if (source[j] === '{') depth++;
      else if (source[j] === '}') depth--;
      j++;
    }
    rules.push({ selector, body: source.slice(open + 1, j - 1) });
    i = j;
  }
  return rules;
}
function selectorMatches(selectorList, target) {
  return selectorList.split(',').map(s => s.trim()).some(s => s === target || s.endsWith(target));
}
function declarations(body) {
  return body.split(';').map(part => {
    const i = part.indexOf(':');
    if (i === -1) return null;
    return { prop: part.slice(0, i).trim().toLowerCase(), value: part.slice(i + 1).trim() };
  }).filter(Boolean);
}
function declaredValues(target, props) {
  const values = [];
  for (const rule of cssRules()) {
    if (rule.selector.startsWith('@') || !selectorMatches(rule.selector, target)) continue;
    for (const decl of declarations(rule.body)) {
      if (props.includes(decl.prop)) values.push(decl.value.replace(/\s*!important\s*$/i, '').trim());
    }
  }
  return values;
}

// DOM mínimo para los eventos de la página. Las respuestas de Steam y el almacenamiento
// son locales. No se sustituye el motor de afinidad, la paginación ni el ciclo de búsqueda.
async function page(initial = {}) {
  const nodes = {}, events = {};
  let document;
  function makeElement(id, tagName = 'DIV') {
    const classes = new Set();
    let disabledValue = false;
    const el = {
      id, tagName, value: '', style: { setProperty(k, v) { this[k] = v; } }, dataset: {}, attributes: {}, handlers: {}, children: [],
      hidden: false, checked: false, open: false, lostFocusToBody: false,
      addEventListener(type, fn) { this.handlers[type] = fn; },
      setAttribute(k, v) { this.attributes[k] = v; },
      removeAttribute(k) { delete this.attributes[k]; },
      getAttribute(k) { return this.attributes[k] ?? null; },
      classList: { toggle(k, on) { if (on) classes.add(k); else classes.delete(k); }, contains: k => classes.has(k) },
      focus() { document.activeElement = this; this.handlers.focus?.(); },
      contains(other) { return this.children.includes(other) || other === this; },
      querySelectorAll() { return this.children; },
      closest() { return null; },
      scrollIntoView(options) { this.scrolled = options; },
      set innerHTML(markup) {
        this.markup = markup;
        this.children = [...markup.matchAll(/<[a-z][a-z0-9]*\b[^>]*?(?:role="option"|data-focus="[^"]+")[^>]*>/gi)].map(([tag]) => {
          const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
          const child = makeElement(attrs.id || '');
          child.attributes = { ...attrs };
          child.dataset = {};
          for (const [k, v] of Object.entries(attrs)) {
            if (k.startsWith('data-')) {
              const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
              child.dataset[camel] = v;
            }
          }
          return child;
        });
      },
      get innerHTML() { return this.markup || ''; }
    };
    Object.defineProperty(el, 'disabled', {
      get() { return disabledValue; },
      set(value) {
        const wasFocused = document?.activeElement === el;
        disabledValue = !!value;
        if (disabledValue && wasFocused && document?.body) {
          el.lostFocusToBody = true;
          document.activeElement = document.body;
        }
      }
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
  const state = structuredClone({ max: '10', packs: false, tagids2: dictionary,
    tags: { 11: { tags: { Puzzle: 1 } }, 12: { tags: { Stealth: 1 } } }, ...initial });
  const local = {
    get(keys, cb) {
      const chosen = Array.isArray(keys) ? keys : [keys];
      cb(structuredClone(Object.fromEntries(chosen.filter(k => k in state).map(k => [k, state[k]]))));
    },
    async set(data, cb) { Object.assign(state, structuredClone(data)); cb?.(); }
  };
  const copied = { text: '' };
  const ctx = vm.createContext({
    AbortController, URL, URLSearchParams, TextEncoder, document,
    setTimeout: fn => setImmediate(fn), clearTimeout: clearImmediate,
    fetch: async url => { throw Error('Transporte sin simular: ' + url); },
    window: { addEventListener() {}, fetch() { throw Error('consulta inesperada'); } },
    navigator: { userAgent: 'Navegador de prueba', clipboard: { writeText: async text => { copied.text = text; } } },
    chrome: { storage: { local }, runtime: { sendMessage: async () => ({}), getManifest: () => ({ version: '7.8-ficticia' }) } }
  });
  const run = script => vm.runInContext(script, ctx);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) await run(read(file));
  ctx.authInfo = async () => ({ steamid: '1' });
  ctx.owned = async () => structuredClone(library);
  ctx.userdata = async () => ({ owned: [], wish: [] });
  ctx.familyShared = async () => [];
  ctx.getJson = async url => reply(url);
  ctx.parseRows = input => {
    const rows = Array.isArray(input) ? input : JSON.parse(input);
    return { items: rows, count: rows.length };
  };
  const fetchSearch = ctx.fetchSearch;
  ctx.fetchSearch = async url => {
    let rows = url.includes('category1=996') ? [] : [game(1), game(2)];
    const tag = /[?&]tags=(\d+)/.exec(url)?.[1];
    if (tag === '1') rows = rows.filter(g => g.id === '1');
    else if (tag === '2') rows = rows.filter(g => g.id === '2');
    return { html: rows, total: rows.length };
  };
  return { ctx, nodes, state, run, document, events, fetchSearch, copied };
}

/* ---------- 1) Primera búsqueda y bienvenida ---------- */

test('7.8 · bienvenida con región, enlace sin sesión y botones nuevos', () => {
  const welcome = tagById('welcome');
  assert.equal(attr(welcome, 'role'), 'region');
  assert.equal(attr(welcome, 'aria-labelledby'), 'welcomeTitle');
  assert.match(html, /<h2\b[^>]*\bid="welcomeTitle"[^>]*>\s*Bienvenido\s*<\/h2>/);
  const link = html.match(/<a\b[^>]*\bhref="https:\/\/store\.steampowered\.com\/"[^>]*>([\s\S]*?)<\/a>/i);
  assert.ok(link, 'Falta el enlace externo a la tienda de Steam');
  assert.match(link[0], /\btarget="_blank"/);
  assert.match(link[0], /\brel="[^"]*noopener/);
  assert.match(link[1].replace(/<[^>]*>/g, ''), /sin\s+(?:iniciar\s+)?(?:una\s+)?sesi[oó]n/i);
  assert.match(elementWithText('welcomeGo').text, /Empezar: buscar ofertas/);
  assert.match(elementWithText('emptyGo').text, /Buscar ofertas/);
  const emptyBlock = html.match(/<div\b[^>]*\bid="empty"[^>]*>([\s\S]*?)<p\b[^>]*\bid="previewNote"/i);
  assert.ok(emptyBlock, 'No se encontró el bloque #empty');
  assert.match(emptyBlock[1], /\bid="emptyGo"/);
  assert.match(emptyBlock[1], /\bid="retry"[^>]*\bhref="#search"|\bhref="#search"[^>]*\bid="retry"/);
});

test('7.8 · welcomeGo guarda la bienvenida, enfoca el precio y no consulta', async () => {
  const { ctx, nodes: n, state, document } = await page();
  await settle();
  assert.ok(n.welcomeGo, 'Falta el botón #welcomeGo');
  assert.equal(typeof n.welcomeGo.onclick, 'function');
  assert.equal(n.welcome.hidden, false, 'Con almacenamiento vacío la bienvenida debe estar visible');
  assert.equal(state.welcomed, undefined);
  let runCalls = 0, searchCalls = 0, fetchCalls = 0;
  ctx.run = () => { runCalls++; };
  ctx.fetchSearch = async () => { searchCalls++; return { html: [], total: 0 }; };
  ctx.fetch = async () => { fetchCalls++; throw Error('No debe consultar'); };
  await n.welcomeGo.onclick();
  await settle();
  assert.equal(state.welcomed, true);
  assert.equal(n.welcome.hidden, true);
  assert.equal(document.activeElement, n.max);
  assert.equal(runCalls, 0, 'No debe iniciar una búsqueda');
  assert.equal(searchCalls, 0);
  assert.equal(fetchCalls, 0);
});

test('7.8 · wok continúa cerrando la bienvenida', async () => {
  const { nodes: n, state } = await page();
  await settle();
  assert.ok(n.wok, 'Falta el botón #wok');
  assert.equal(typeof n.wok.onclick, 'function');
  await n.wok.onclick();
  await settle();
  assert.equal(n.welcome.hidden, true);
  assert.equal(state.welcomed, true);
});

test('7.8 · emptyText anuncia el estado vacío con role status y aria-live', () => {
  const match = html.match(/<p\b[^>]*\bid="emptyText"[^>]*>([\s\S]*?)<\/p>/i);
  assert.ok(match, 'No existe #emptyText');
  assert.equal(attr(match[0], 'role'), 'status');
  assert.equal(attr(match[0], 'aria-live'), 'polite');
  assert.match(match[1], /precio máximo/);
});

test('7.8 · emptyGo inicia la búsqueda de ofertas', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  assert.ok(n.emptyGo, 'Falta el botón #emptyGo');
  assert.equal(typeof n.emptyGo.onclick, 'function');
  let searches = 0;
  ctx.fetchSearch = async () => { searches++; return { html: [], total: 0 }; };
  await n.emptyGo.onclick();
  for (let i = 0; i < 60 && !searches; i++) await tick();
  assert.ok(searches > 0, '#emptyGo debe llamar a run() y consultar el catálogo');
  for (let i = 0; i < 60 && run('!!searchJob'); i++) await tick();
});

test('7.8 · Enter en los filtros inicia la búsqueda y respeta la composición', async () => {
  const { ctx, nodes: n } = await page();
  await settle();
  let runs = 0;
  ctx.run = () => { runs++; };
  for (const id of ['minUser', 'minPress', 'minOff', 'yFrom', 'yTo']) {
    const handler = n[id].onkeydown || n[id].handlers.keydown;
    assert.equal(typeof handler, 'function', `#${id} debe iniciar la búsqueda con Enter`);
    const before = runs;
    handler.call(n[id], { ...key('Enter'), isComposing: true });
    assert.equal(runs, before, `#${id} no debe buscar mientras se compone`);
    handler.call(n[id], key('Enter'));
    assert.equal(runs, before + 1, `#${id} debe buscar con Enter`);
  }
});

test('7.8 · excluir y quitar una etiqueta actualiza los resultados sin recargar', async () => {
  const { ctx, nodes: n, state, run } = await page();
  await settle();
  await ctx.run();
  assert.equal(run('filtered().length'), 2);
  await ctx.addExcl('Puzzle');
  assert.deepEqual(state.excl, ['Puzzle']);
  assert.equal(run('filtered().length'), 1);
  assert.equal(run('filtered()[0].id'), '2');
  assert.match(n.chips.innerHTML, /data-x="Puzzle"/);
  await n.chips.onclick({ target: { dataset: { x: 'Puzzle' } } });
  for (let i = 0; i < 20 && state.excl.length; i++) await tick();
  assert.deepEqual(state.excl, []);
  assert.equal(run('filtered().length'), 2);
});

test('7.8 · excluir una etiqueta ya cruzada en el perfil se aplica sin recargar', async () => {
  const { ctx, state, run } = await page();
  await settle();
  await ctx.run();
  run("queriedTags = new Set(['Puzzle'])");
  await ctx.addExcl('Puzzle');
  assert.deepEqual(state.excl, ['Puzzle']);
  assert.equal(run('filtered().length'), 1);
  assert.equal(run('filtered()[0].id'), '2');
});

test('7.8 · cambiar el tipo de juego se aplica al instante sin bloquear ni consultar etiquetas', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  await ctx.run();
  ctx.searchStore = () => { throw Error('No debe consultar etiquetas al cambiar el tipo'); };
  for (const [value, expected] of [['indie', 2], ['aaa', 0], ['', 2]]) {
    n.kind.value = value;
    await n.kind.onchange();
    assert.equal(run('filtered().length'), expected, value || 'cualquiera');
    assert.equal(n.kind.disabled, false);
    assert.equal(n.q.disabled, false);
    assert.equal(n.qx.disabled, false);
  }
});

test('7.8 · la barra de carga elige un personaje original al azar sin repetir', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  assert.equal(attr(tagById('cameo'), 'aria-hidden'), 'true');
  const names = run('CAMEOS.map(c => c.name)');
  assert.ok(names.length >= 4);
  for (const name of names) {
    const svg = read(`sprites/${name}.svg`);
    assert.match(svg, /^<svg\b[^>]*viewBox="0 0 32 16"/);
    assert.doesNotMatch(svg, /<script|<image\b|href="https?:/i);
  }
  const disabled = cssRules().filter(rule =>
    rule.selector.includes('prefers-reduced-motion:reduce')).flatMap(rule => cssRules(rule.body))
    .some(rule => selectorMatches(rule.selector, '.cameo') &&
      declarations(rule.body).some(decl => decl.prop === 'display' && decl.value === 'none'));
  assert.ok(disabled, 'prefers-reduced-motion:reduce debe ocultar el personaje');
  run('Math.random = () => 0');
  run('loader(true)');
  const first = n.cameo.attributes['data-personaje'];
  assert.ok(names.includes(first));
  assert.match(n.cameo.style.backgroundImage, new RegExp(`sprites/${first}\\.svg`));
  run('setBar(50)');
  assert.equal(n.cameo.style['--p'], '50');
  run('loader(false)');
  run('loader(true)');
  assert.notEqual(n.cameo.attributes['data-personaje'], first, 'No debe repetir el personaje inmediatamente');
});

/* ---------- 2) Accesibilidad y estructura ---------- */

test('7.8 · secciones con aria-labelledby, regiones y combobox declarados', () => {
  const labelled = { search: 'searchTitle', lookup: 'lookupTitle', together: 'togetherTitle',
    taste: 'tasteTitle', results: 'resultsTitle' };
  for (const [id, titleId] of Object.entries(labelled)) {
    assert.equal(attr(tagById(id), 'aria-labelledby'), titleId, `#${id} debe apuntar a #${titleId}`);
    assert.match(html, new RegExp(`<h2\\b[^>]*\\bid="${titleId}"[^>]*>`, 'i'), `Falta el título #${titleId}`);
  }
  for (const id of ['settings', 'wishpanel']) {
    const tag = tagById(id);
    assert.equal(attr(tag, 'role'), 'region', `#${id} debe ser una región`);
    assert.ok((attr(tag, 'aria-label') || '').trim(), `#${id} necesita aria-label`);
  }
  assert.ok((attr(tagById('profileEditor'), 'aria-label') || '').trim(), '#profileEditor necesita aria-label');
  for (const id of ['q', 'qx']) assert.equal(attr(tagById(id), 'aria-haspopup'), 'listbox', `#${id}`);
});

test('7.8 · los estados visibles son atómicos y conservan role status', () => {
  for (const id of ['featureStatus', 'historyStatus', 'count', 'profileStatus', 'wishStatus', 'previewNote']) {
    const tag = tagById(id);
    assert.equal(attr(tag, 'role'), 'status', `#${id} debe conservar role="status"`);
    assert.equal(attr(tag, 'aria-atomic'), 'true', `#${id} debe tener aria-atomic="true"`);
  }
});

test('7.8 · la lista mantiene un rol semántico válido', () => {
  assert.ok(['region', 'list'].includes(attr(tagById('list'), 'role')));
});

test('7.8 · #wish y #profileTags incluyen padding para no recortar el foco', () => {
  for (const selector of ['#wish', '#profileTags']) {
    const values = declaredValues(selector, ['padding', 'padding-inline', 'padding-block',
      'padding-top', 'padding-right', 'padding-bottom', 'padding-left']);
    assert.ok(values.length > 0, `${selector} debe declarar padding`);
    assert.ok(values.some(value => !/^0(?:px|em|rem)?(?:\s+0(?:px|em|rem)?)*$/.test(value)),
      `${selector} debe tener padding efectivo`);
  }
});

test('7.8 · los botones secundarios tienen altura mínima de 24px', () => {
  for (const selector of ['.hbtn', '.skip-editor', '#retry']) {
    const values = declaredValues(selector, ['min-height', 'min-block-size']);
    assert.ok(values.length > 0, `${selector} debe declarar min-height`);
    for (const value of values) {
      const match = /^([\d.]+)(px|rem)$/.exec(value);
      assert.ok(match, `${selector} usa una altura mínima no reconocida: ${value}`);
      const pixels = Number(match[1]) * (match[2] === 'rem' ? 16 : 1);
      assert.ok(pixels >= 24, `${selector} debe tener al menos 24px (tiene ${value})`);
    }
  }
});

test('7.8 · reducir movimiento desactiva la transición de .pill', () => {
  const media = cssRules().filter(rule =>
    rule.selector.startsWith('@media') && /prefers-reduced-motion\s*:\s*reduce/.test(rule.selector));
  assert.ok(media.length > 0, 'Falta la consulta prefers-reduced-motion:reduce');
  const inner = media.flatMap(rule => cssRules(rule.body));
  const pillRules = inner.filter(rule => selectorMatches(rule.selector, '.pill'));
  const disabled = pillRules.some(rule => declarations(rule.body).some(decl => {
    const value = decl.value.replace(/\s*!important\s*$/i, '').trim().toLowerCase();
    if (decl.prop === 'transition') return /^(?:none|0s|0ms)$/.test(value) || /\b(?:none|0s|0ms)\b/.test(value);
    if (decl.prop === 'transition-duration' || decl.prop === 'transition-property')
      return /^(?:none|0s|0ms)$/.test(value) || /\b(?:0s|0ms)\b/.test(value);
    return false;
  }));
  assert.ok(disabled, 'prefers-reduced-motion:reduce debe desactivar la transición de .pill');
});

/* ---------- 3) Teclado y foco ---------- */

test('7.8 · el combobox lleva Inicio a la primera opción y Fin a la última', async () => {
  const { ctx, nodes: n } = await page();
  await settle();
  await ctx.run();
  for (const [input, box] of [[n.q, n.acq], [n.qx, n.acx]]) {
    input.handlers.focus();
    assert.equal(input.attributes['aria-expanded'], 'true');
    assert.ok(box.children.length >= 2, 'Se necesitan al menos dos opciones');
    input.handlers.keydown(key('ArrowDown'));
    assert.equal(input.attributes['aria-activedescendant'], box.id + '-0');
    input.handlers.keydown(key('End'));
    assert.equal(input.attributes['aria-activedescendant'], box.id + '-' + (box.children.length - 1));
    input.handlers.keydown(key('Home'));
    assert.equal(input.attributes['aria-activedescendant'], box.id + '-0');
    input.handlers.keydown(key('Escape'));
  }
});

test('7.8 · al cerrar el combobox ninguna opción queda seleccionada', async () => {
  const { ctx, nodes: n } = await page();
  await settle();
  await ctx.run();
  for (const [input, box] of [[n.q, n.acq], [n.qx, n.acx]]) {
    input.handlers.focus();
    input.handlers.keydown(key('ArrowDown'));
    assert.equal(box.children[0].attributes['aria-selected'], 'true');
    input.handlers.keydown(key('Escape'));
    assert.equal(input.attributes['aria-expanded'], 'false');
    assert.equal(box.hidden, true);
    assert.ok(box.children.every(child => child.attributes['aria-selected'] === 'false'),
      'Todas las opciones deben quedar con aria-selected="false"');
  }
});

test('7.8 · al elegir una etiqueta el combobox se cierra aunque ensureTag devuelva el foco', async () => {
  const { ctx, nodes: n } = await page();
  await settle();
  await ctx.run();
  n.q.focus();
  assert.equal(n.q.attributes['aria-expanded'], 'true');
  n.q.handlers.keydown(key('ArrowDown'));
  n.q.handlers.keydown(key('Enter'));
  for (let i = 0; i < 60 && n.q.attributes['aria-expanded'] !== 'false'; i++) await tick();
  assert.equal(n.q.attributes['aria-expanded'], 'false');
  assert.equal(n.acq.hidden, true);
  assert.equal(n.q.attributes['aria-activedescendant'], undefined);
});

test('7.8 · ensureTag devuelve el foco al control que deshabilitó setBusy', async () => {
  const { ctx, nodes: n, document, run } = await page();
  await settle();
  run(`done = [{ id: '1', name: 'Juego 1', price: 4, currency: 'EUR', tagList: [] }];
    fullTags = true; mode = 'deals'; runM = 10; queriedTags = new Set(); sel = []; excl = [];`);
  n.kind.focus();
  assert.equal(document.activeElement, n.kind);
  ctx.searchStore = async () => [{ id: '1' }];
  await ctx.ensureTag('Puzzle');
  assert.equal(n.kind.lostFocusToBody, true, 'setBusy(true) debe haber deshabilitado el control enfocado');
  assert.equal(document.activeElement, n.kind, 'El foco debe volver a #kind al terminar');
});

test('7.8 · editFeatures abre el panel y enfoca su summary si existe', async () => {
  const { ctx, nodes: n, document } = await page();
  await settle();
  const summary = { focus() { document.activeElement = summary; } };
  n.featuresPanel.querySelector = selector => /summary/i.test(selector) ? summary : null;
  n.editFeatures.onclick({ preventDefault() {} });
  assert.equal(n.featuresPanel.open, true);
  assert.equal(document.activeElement, summary);
  n.featuresPanel.querySelector = () => null;
  assert.doesNotThrow(() => n.editFeatures.onclick({ preventDefault() {} }));
});

test('7.8 · los paginadores se ocultan con una sola página y se muestran con varias', async () => {
  const { ctx, nodes: n, run } = await page();
  await settle();
  await ctx.run();
  assert.equal(run('done.length'), 2);
  assert.equal(n.pager.hidden, true, 'Con 2 resultados y PAGE=20 sobra una sola página');
  assert.equal(n.pager2.hidden, true);
  run('PAGE = 1; page = 1; view(false)');
  assert.equal(n.pager.hidden, false, 'Con PAGE=1 y 2 resultados hay dos páginas');
  assert.equal(n.pager2.hidden, false);
});

/* ---------- 4) Rendimiento y métricas ---------- */

test('7.8 · startSearch inicializa los contadores y bulkTags suma lotes de 100', async () => {
  const { ctx, run } = await page();
  await settle();
  const job = ctx.startSearch('manual');
  assert.ok(job.stats && typeof job.stats === 'object', 'startSearch debe crear job.stats');
  for (const name of ['requests', 'cacheHits', 'bulkBatches']) assert.equal(job.stats[name], 0, name);
  ctx.endSearch(job);
  const sizes = [];
  ctx.getJson = async url => {
    const input = JSON.parse(new URL(url).searchParams.get('input_json'));
    sizes.push(input.ids.length);
    return { response: { store_items: input.ids.map(({ appid }) => ({ appid, tagids: [1] })) } };
  };
  const bulkJob = { stats: { requests: 0, cacheHits: 0, bulkBatches: 0 } };
  ctx.__job = bulkJob;
  run('searchJob = __job');
  try {
    const ids = Array.from({ length: 250 }, (_, i) => String(i + 1));
    await ctx.bulkTags(ids, null, bulkJob);
    assert.equal(sizes.length, 3);
    assert.equal(bulkJob.stats.bulkBatches, 3);
  } finally {
    run('searchJob = null');
  }
});

test('7.8 · la primera búsqueda registra peticiones y lotes, y la caché registra aciertos', async () => {
  const { ctx, state, fetchSearch } = await page();
  await settle();
  const catalog = [];
  ctx.fetchSearch = fetchSearch;
  ctx.fetch = async url => {
    catalog.push(url);
    const rows = url.includes('category1=996') ? [] :
      /[?&]tags=1(?:&|$)/.test(url) ? [game(1)] :
      /[?&]tags=2(?:&|$)/.test(url) ? [game(2)] : [game(1), game(2)];
    return { ok: true, status: 200,
      text: async () => JSON.stringify({ results_html: JSON.stringify(rows), total_count: rows.length }) };
  };
  await ctx.run();
  assert.ok(state.lastReport, 'La búsqueda debe persistir lastReport');
  const first = state.lastReport.stats;
  assert.ok(first && typeof first === 'object', 'lastReport debe incluir stats');
  assert.ok(first.requests > 0, 'La primera búsqueda debe contar peticiones de catálogo');
  assert.equal(first.cacheHits, 0);
  assert.ok(first.bulkBatches > 0, 'La primera búsqueda debe contar lotes de etiquetas');
  assert.ok(catalog.length >= first.requests);
  await ctx.run();
  const second = state.lastReport.stats;
  assert.ok(second, 'La segunda búsqueda debe persistir stats');
  assert.ok(second.cacheHits >= 1, 'La reutilización de caché debe contarse');
  assert.ok(second.requests === 0 || second.requests < first.requests,
    'La segunda búsqueda no debe repetir las peticiones de catálogo');
  if ('heapMB' in state.lastReport)
    assert.ok(Number.isFinite(state.lastReport.heapMB) && state.lastReport.heapMB >= 0);
});

test('7.8 · copyReport añade Rendimiento sin romper redact ni filtrar secretos', async () => {
  const { ctx, state, copied } = await page({
    sid: '76561198000000000', key: 'claveFicticia123', fam: '76561198000000000',
    errlog: [{ t: '2026-01-01T00:00:00.000Z', w: 'prueba', m: 'key=claveFicticia123 steamid=76561198000000000' }]
  });
  await settle();
  state.lastReport = { at: Date.now(), auth: 'sin sesión', max: 10, packs: false, found: 2, shown: 2,
    coverage: ' Etiquetas.', ms: { ctx: 10, deals: 20, tags: 30, total: 60 },
    stats: { requests: 7, cacheHits: 3, bulkBatches: 2 } };
  await ctx.copyReport();
  const text = copied.text;
  const line = text.split('\n').find(item => /^\s*Rendimiento:/.test(item));
  assert.ok(line, 'El informe debe incluir una línea "Rendimiento:"');
  assert.match(line, /\b7\b/);
  assert.match(line, /\b3\b/);
  assert.match(line, /\b2\b/);
  assert.doesNotMatch(text, /claveFicticia123/);
  assert.doesNotMatch(text, /76561198000000000/);
  assert.doesNotMatch(ctx.redact('key=claveFicticia123 steamid=76561198000000000'),
    /claveFicticia123|76561198000000000/);
});

test('7.8 · cachedOffers conserva su contrato sin cambios', async () => {
  const { ctx } = await page();
  await settle();
  const now = 1e12;
  const entry = { pricesVerified: true, region: 'ES', packs: false, ceiling: 10, t: now - 1000,
    items: [{ id: '1', name: 'Juego 1', price: 4, currency: 'EUR' }] };
  const entries = [entry];
  assert.equal(ctx.cachedOffers(entries, 'ES', 10, false, now), entry);
  assert.equal(ctx.cachedOffers(entries, 'ES', 8, false, now), entry);
  assert.equal(ctx.cachedOffers(entries, 'ES', 11, false, now), undefined);
  assert.equal(ctx.cachedOffers(entries, 'ES', 10, true, now), undefined);
  assert.equal(ctx.cachedOffers(entries, 'US', 10, false, now), undefined);
  assert.equal(ctx.cachedOffers(entries, 'ES', 10, false, now + 4 * 3600 * 1000), undefined);
});
