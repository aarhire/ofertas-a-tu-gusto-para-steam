'use strict';
// Windows, Node 26 y Git en PATH. Desde la raíz, node scripts/validar-navegadores.cjs
// Valida migraciones, instalación limpia/interfaz y movimiento reducido en Chrome y Edge.
// --paquete[=archivo.zip] valida un ZIP limpio; CHROME_BIN y EDGE_BIN permiten otras instalaciones.
// El ZIP 6.9 es opcional para la migración histórica.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: wait } = require('node:timers/promises');
const { filesForPackage } = require('./empaquetar.cjs');

const browsers = {
  Chrome: process.env.CHROME_BIN || path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  Edge: process.env.EDGE_BIN || path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe')
};
const root = path.join(__dirname, '..');
const zip = 'steam-ofertas-6.9.zip';
const legacy = ['manifest.json', 'app.html', 'app.js', 'background.js', 'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png'];
const baseline = [...legacy, 'gustos.js', 'ofertas.js', 'optimizador.js', 'filtros.js'];
const sprites = fs.readdirSync(path.join(root, 'sprites'))
  .filter(name => name.endsWith('.svg')).sort().map(name => 'sprites/' + name);
const current = [...baseline, 'red.js', ...sprites];
const digest = data => createHash('sha256').update(data).digest('hex');
const cleanup = dir => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} };
const temps = [];
const tempDir = prefix => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
};
process.on('exit', () => temps.forEach(cleanup));

function install(dir, source) {
  for (const file of source === zip ? legacy : source ? baseline : current) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const bytes = source === zip ? execFileSync('tar', ['-xOf', path.join(root, zip), file]) :
      source ? execFileSync('git', ['show', source + ':' + file], { cwd: root }) : fs.readFileSync(path.join(root, file));
    fs.writeFileSync(target, bytes);
  }
}

// Protocolo de depuración por tubería local. El proceso solo recibe perfiles nuevos.
async function open(name, root, profile, check, live = false) {
  const proc = spawn(browsers[name], [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--disable-background-networking', ...(live ?
      ['--host-resolver-rules=EXCLUDE store.steampowered.com, MAP * ~NOTFOUND'] :
      ['--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=127.0.0.1:1']),
    '--remote-debugging-pipe', '--user-data-dir=' + profile,
    name === 'Chrome' ? '--enable-unsafe-extension-debugging' : '--load-extension=' + root,
    'about:blank'
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const pending = new Map(), exceptions = [];
  const exited = new Promise(resolve => proc.once('close', () => {
    for (const reject of pending.values()) reject({ error: { message: 'Proceso cerrado' } });
    resolve();
  }));
  let buffer = '', seq = 0;
  proc.stdio[4].setEncoding('utf8');
  proc.stdio[4].on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\0')) {
      const end = buffer.indexOf('\0');
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (msg.method === 'Runtime.exceptionThrown') {
        const detail = msg.params?.exceptionDetails || {};
        exceptions.push(detail.exception?.description || detail.text || 'Excepción');
      }
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    }
  });
  async function send(method, params = {}, sessionId) {
    const result = await new Promise(resolve => {
      pending.set(++seq, resolve);
      proc.stdio[3].write(JSON.stringify({ id: seq, method, params, sessionId }) + '\0');
    });
    if (result.error) throw Error(method + ' ' + result.error.message);
    return result.result;
  }
  const timer = setTimeout(() => proc.kill(), live ? 120000 : 30000);
  try {
    const { product } = await send('Browser.getVersion');
    await wait(1200);
    const id = name === 'Chrome' ? (await send('Extensions.loadUnpacked', { path: root })).id :
      digest(Buffer.from(root, 'utf16le')).slice(0, 32).replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));
    await wait(700);
    const url = 'chrome-extension://' + id + '/app.html';
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId);
    await send('Page.enable', {}, sessionId);
    const emulate = features => send('Emulation.setEmulatedMedia', { features }, sessionId);
    const device = (width, height) => send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: false
    }, sessionId);
    async function evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    await send('Page.navigate', { url }, sessionId);
    await wait(900);
    assert.equal(await evaluate('location.href'), url);
    assert.equal(await evaluate('chrome.runtime.id'), id);
    const hash = await evaluate("fetch('app.js').then(r=>r.arrayBuffer()).then(b=>crypto.subtle.digest('SHA-256',b)).then(b=>new Uint8Array(b).toHex())");
    assert.equal(hash, digest(fs.readFileSync(path.join(root, 'app.js'))));
    console.log(product, hash.slice(0, 10));
    async function worker(fn) {
      const { targetInfos } = await send('Target.getTargets');
      const service = targetInfos.find(t => t.url === 'chrome-extension://' + id + '/background.js');
      assert.ok(service, 'Servicio de fondo ausente');
      const target = await send('Target.attachToTarget', { targetId: service.targetId, flatten: true });
      await send('Runtime.enable', {}, target.sessionId);
      const r = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')()', returnByValue: true,
        awaitPromise: true }, target.sessionId);
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    return await check(evaluate, id, worker, exceptions, emulate, device);
  } finally {
    if (proc.exitCode === null && !proc.killed) send('Browser.close').catch(() => {});
    await exited;
    clearTimeout(timer);
  }
}

// Esta función se ejecuta en app.html. Se intercepta la navegación antes de salir de la página.
async function checkLinks() {
  let writes = 0;
  window.fetch = async (_, options) => {
    if (String(options?.method || '').toUpperCase() === 'POST') writes++;
    throw Error('Sin red');
  };
  const xhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, ...args) {
    if (String(method).toUpperCase() === 'POST') writes++;
    return xhrOpen.call(this, method, ...args);
  };
  const beacon = navigator.sendBeacon?.bind(navigator);
  if (beacon) navigator.sendBeacon = () => { writes++; return false; };
  const links = [];
  for (const wished of [false, true]) {
    const game = { id: '620', name: 'Demo', currency: 'GBP', price: 4, tagList: [], wished, noData: true };
    done = [game];
    render(done);
    const a = document.querySelector('#list a.swbtn');
    links.push([a.href, a.target, a.relList.contains('noopener'), a.relList.contains('noreferrer'), a.textContent.includes('♥')]);
    a.addEventListener('click', event => event.preventDefault(), { once: true });
    a.click();
  }
  await new Promise(resolve => setTimeout(resolve, 200));
  return { links, writes, cookies: chrome.runtime.getManifest().permissions.includes('cookies') || typeof chrome.cookies !== 'undefined' };
}

async function migration(name, source) {
  const temp = tempDir('ofertas-validacion-');
  const dir = path.join(temp, 'extension'), profile = path.join(temp, 'perfil');
  const fields = { max: '17.25', minUser: '81', minPress: '60', minOff: '40', yFrom: '2015', yTo: '2025' };
  const snapshot = { name: 'Catálogo', excl: ['Puzzle'], sel: ['Sports'], ...fields, kind: 'indie' };
  const data = {
    ...fields, cc: 'GB', psize: 50, compact: source === zip, packs: false, wishfirst: true,
    alert: { on: false, aff: 87 }, sid: '1'.repeat(17), fam: '2'.repeat(17), key: 'simulada', itad: 'simulada',
    wish: [{ id: '333', name: 'Demo', target: 5.5, cc: 'GB', img: '' }], hidden: ['444'], excl: ['Puzzle'],
    saved: [snapshot], welcomed: true, notified: { 333: { price: 4, cc: 'GB' } }, alertSeen: ['444'],
    profP: { Sports: 1 }, profDenom: 1, ownedArr: ['555'], lastMax: 17.25, lastCC: 'GB', lastIds: ['333'],
    dc: [], tags: {}, meta: { 333: 72 }, tagids2: { sports: { name: 'Sports', id: 10 } }, tm: {}, errlog: [], lastReport: { cc: 'GB', shown: 1 }
  };
  if (source !== zip) {
    Object.assign(data, {
      grid: true, features: { onlineCoop: 'yes', allowUnknown: true }, votes: { 333: { sign: 1, tags: ['Sports'] } },
      profiles: { active: 1, items: ['Inicial', 'Guardado'].map(name => ({ name, history: 58, recent: 25, desired: 17, factors: [] })) },
      profileAt: 100, profWish: ['333']
    });
    Object.assign(snapshot, { features: data.features, packs: false, onlyLows: true });
  }
  install(dir, source);
  const before = await open(name, dir, profile, async (evaluate, id) => {
    await evaluate('chrome.storage.local.set(' + JSON.stringify(data) + ')');
    assert.deepEqual(await evaluate('chrome.storage.local.get(null)'), data);
    return id;
  });
  install(dir);
  await open(name, dir, profile, async (evaluate, id) => {
    assert.equal(id, before);
    const state = await evaluate('chrome.storage.local.get(null)');
    for (const [k, v] of Object.entries(data)) assert.deepEqual(state[k], v, k);
    for (const [k, v] of Object.entries({ ...fields, cc: 'GB', psize: '50', key: data.key, itad: data.itad, alertAff: '87' }))
      assert.equal(await evaluate('$("' + k + '").value'), v, k);
    const copy = await evaluate('chrome.storage.local.get(BACKUP).then(readBackup)');
    assert.ok(!('key' in copy || 'itad' in copy));
    const result = await evaluate('(' + checkLinks.toString() + ')()');
    assert.equal(result.cookies, false);
    assert.equal(result.writes, 0);
    assert.deepEqual(result.links, [false, true].map(wished => ['https://store.steampowered.com/app/620', '_blank', true, true, wished]));
    console.log(name, source, 'OK. Campos conservados', Object.keys(data).length, 'y enlaces verificados');
  });
}

// Solo se sustituye el transporte. Las API de alarmas, almacenamiento y
// notificaciones corresponden al navegador desechable y los datos son ficticios.
async function checkNotifications() {
  const before = await chrome.alarms.get('daily');
  await ensureAlarms();
  const after = await chrome.alarms.get('daily');
  await chrome.alarms.clear('wish');
  await ensureAlarms();
  const recovered = await chrome.alarms.get('wish');
  const store = chrome.storage.local;
  const html = '<a class="search_result_row" data-ds-appid="42"><span class="title">Prueba local</span>' +
    '<div data-price-final="975"><div class="discount_final_price">9,75€</div></div></a>';
  const local = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(chrome.runtime.getURL(''))) return local(url, options);
    if (url.includes('/search/results/')) return new Response(JSON.stringify({ results_html: html, total_count: 1 }));
    if (url.includes('/api/appdetails')) return new Response(JSON.stringify({
      42: { success: true, data: { price_overview: { final: 975, initial: 1950, currency: 'EUR', discount_percent: 50 } } }
    }));
    throw Error('Consulta inesperada');
  };
  await store.set({ wish: [{ name: 'Prueba local', id: '42', cc: 'ES', target: 9.75 }],
    alert: { on: true, aff: 50 }, lastCC: 'ES', lastMax: 9.75, profP: {}, profWish: ['42'] });
  const first = await Promise.all([checkWish(), checkWish(), checkAlerts(true), checkAlerts(false)]);
  const visible = Object.keys(await chrome.notifications.getAll());
  for (const id of visible) await chrome.notifications.clear(id);
  const next = await checkAlerts(true);
  await checkWish();
  const state = await store.get(['wishCheckedAt', 'dailyCheckedAt', 'notified', 'alertSeen']);
  await store.set({ wish: [] });
  return { wishDue: recovered.scheduledTime, due: after.scheduledTime, stable: !!before && before.scheduledTime === after?.scheduledTime, recovered: recovered?.periodInMinutes,
    visible, repeat: Object.keys(await chrome.notifications.getAll()), first, next, state };
}

async function notifications(name) {
  const temp = tempDir('ofertas-avisos-');
  const dir = path.join(temp, 'extension');
  install(dir);
  let baseline;
  await open(name, dir, path.join(temp, 'perfil'), async (_, id, worker) => {
    const r = await worker(checkNotifications);
    baseline = { id, wishDue: r.wishDue, due: r.due, checked: r.state.dailyCheckedAt };
    console.log(name, JSON.stringify(r));
    assert.ok(r.stable);
    assert.deepEqual(r.visible.sort(), ['alert', 'w42']);
    assert.equal(r.recovered, 180);
    assert.equal(r.first[2].count, 1);
    assert.equal(r.next.count, 0);
    assert.equal(r.state.notified['42'].price, 9.75);
    assert.ok(r.state.wishCheckedAt && r.state.dailyCheckedAt);
    assert.deepEqual(r.repeat, []);
  });
  for (let i = 0; i < 2; i++) {
    await open(name, dir, path.join(temp, 'perfil'), async (_, id, worker) => {
      assert.equal(id, baseline.id);
      const state = await worker(async () => ({
        wish: await chrome.alarms.get('wish'), alarm: await chrome.alarms.get('daily'),
        data: await chrome.storage.local.get(['dailyCheckedAt', 'alertSeen'])
      }));
      assert.equal(state.data.dailyCheckedAt, baseline.checked);
      assert.deepEqual(state.data.alertSeen, ['42']);
      console.log(name, 'variación vigilancia', state.wish.scheduledTime - baseline.wishDue);
      assert.equal(state.wish.scheduledTime, baseline.wishDue);
      const delta = state.alarm.scheduledTime - baseline.due;
      console.log(name, 'reinicio', i + 1, 'variación en ms', delta);
      assert.equal(delta, 0);
      baseline.due = state.alarm.scheduledTime;
    });
  }
}

async function checkPrices() {
  const get = window.fetch.bind(window);
  window.fetch = (url, opts) => {
    const u = new URL(url);
    if (u.origin !== 'https://store.steampowered.com' ||
        !['/search/results/', '/api/appdetails'].includes(u.pathname)) throw Error('Origen inesperado');
    return get(url, { method: 'GET', signal: opts.signal, credentials: 'omit', redirect: 'error', cache: 'no-store' });
  };
  const out = [];
  for (const region of ['ES', 'US', 'MX', 'BR', 'GB']) {
    cc = region;
    const base = 'https://store.steampowered.com/';
    const { html } = await Red.catalog(base + 'search/results/?query&start=0&count=25&cc=' +
      cc.toLowerCase() + '&l=spanish&infinite=1&specials=1&category1=998&maxprice=20');
    const game = parseRows(html).items.find(g => !g.bundle);
    if (!game || !/^\d+$/.test(game.id)) throw Error('Falta aplicación en ' + region);
    const confirmed = game.pendingCents != null;
    if (confirmed) await ConfirmarPrecios.lote([game], region);
    const data = await Red.json(base + 'api/appdetails?appids=' + game.id + '&filters=price_overview&cc=' + cc.toLowerCase());
    const p = data[game.id]?.data?.price_overview;
    out.push({ region, id: game.id, confirmed, currency: game.currency, price: game.price, cut: game.offN,
      expected: [p?.currency, p?.final, p?.discount_percent] });
    await new Promise(resolve => setTimeout(resolve, 700));
  }
  return out;
}

async function prices() {
  for (const name of Object.keys(browsers)) {
    const temp = tempDir('ofertas-precios-');
    const dir = path.join(temp, 'extension');
    install(dir);
    await open(name, dir, path.join(temp, 'perfil'), async (evaluate, id) => {
      const rows = await evaluate('(' + checkPrices.toString() + ')()');
      console.table(rows);
      for (const g of rows) {
        assert.equal(g.currency, { ES: 'EUR', US: 'USD', MX: 'MXN', BR: 'BRL', GB: 'GBP' }[g.region]);
        assert.ok(g.price > 0 && g.cut > 0);
        assert.deepEqual([g.currency, Math.round(g.price * 100), g.cut], g.expected);
      }
      console.log(name, 'precios públicos OK', id);
    }, true);
  }
}

// Comprueba la interfaz instalada en un perfil limpio, sin red, con los recursos locales.
async function checkInterface() {
  const version = chrome.runtime.getManifest().version;
  const footer = document.getElementById('ver').textContent;
  const welcome = !document.getElementById('welcome').hidden;
  const progress = document.getElementById('progress');
  const acc = {
    progressRole: progress.getAttribute('role'),
    progressLabel: progress.getAttribute('aria-label'),
    welcomeRole: document.getElementById('welcome').getAttribute('role'),
    cameoHidden: document.getElementById('cameo').getAttribute('aria-hidden')
  };
  loader(true);
  setBar(50);
  const cameo = document.getElementById('cameo');
  const source = /url\("?(.*?)"?\)/.exec(cameo.style.backgroundImage || '');
  const img = new Image();
  const loaded = await new Promise(resolve => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = source ? source[1] : '';
  });
  const rect = cameo.getBoundingClientRect(), bar = progress.getBoundingClientRect();
  const style = getComputedStyle(cameo);
  const loaderVisible = !document.getElementById('loader').hidden;
  const cam = {
    personaje: cameo.getAttribute('data-personaje'), loaded, animation: style.animationName,
    display: style.display, width: rect.width, height: rect.height,
    aboveBar: Math.abs(rect.bottom - bar.top) < 1
  };
  loader(false);
  const kind = document.getElementById('kind'), q = document.getElementById('q'), qx = document.getElementById('qx');
  kind.value = 'indie';
  kind.dispatchEvent(new Event('change', { bubbles: true }));
  const filter = { value: kind.value, disabled: kind.disabled, qDisabled: q.disabled, qxDisabled: qx.disabled };
  kind.value = '';
  kind.dispatchEvent(new Event('change', { bubbles: true }));
  return {
    version, footer, welcome, loaderVisible, loaderHidden: document.getElementById('loader').hidden, cam, acc,
    similar: ['similar', 'sim', 'simbtn'].every(id => document.getElementById(id)) &&
      !!document.querySelector('a[href="#similar"]'),
    overflowX: document.documentElement.scrollWidth > window.innerWidth, filter
  };
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

async function interfaceCheck(name, packageFile = null) {
  const temp = tempDir('ofertas-interfaz-');
  const dir = path.join(temp, 'extension');
  let expected;
  if (packageFile) {
    const absZip = path.resolve(root, packageFile);
    const entries = execFileSync('tar', ['-tf', absZip], { encoding: 'utf8' })
      .split(/\r?\n/).filter(Boolean).sort();
    const wanted = filesForPackage().slice().sort();
    assert.deepEqual(entries, wanted, 'El ZIP debe contener solo los archivos limpios de la extensión');
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('tar', ['-xf', absZip, '-C', dir]);
    assert.deepEqual(listFiles(dir), wanted, 'La extracción del ZIP no coincide con su contenido');
    expected = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version;
    const repoVersion = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;
    assert.equal(expected, repoVersion, 'La versión del ZIP debe coincidir con la del repositorio');
    for (const file of wanted) {
      assert.ok(fs.readFileSync(path.join(dir, file)).equals(fs.readFileSync(path.join(root, file))),
        `El contenido del ZIP no coincide con el repositorio: ${file}`);
    }
  } else {
    install(dir);
    expected = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version;
  }
  await open(name, dir, path.join(temp, 'perfil'), async (evaluate, id, _, exceptions, emulate, device) => {
    await device(800, 600);
    const result = await evaluate('(' + checkInterface.toString() + ')()');
    console.log(name, 'interfaz', JSON.stringify(result));
    assert.equal(result.version, expected);
    assert.equal(result.footer, expected);
    assert.equal(result.welcome, true);
    assert.equal(result.loaderVisible, true);
    assert.equal(result.loaderHidden, true);
    assert.equal(result.similar, true);
    assert.ok(result.cam.personaje);
    assert.equal(result.cam.loaded, true);
    assert.equal(result.cam.animation, 'andar');
    assert.equal(result.cam.display, 'block');
    assert.equal(result.cam.width, 16);
    assert.equal(result.cam.height, 16);
    assert.equal(result.cam.aboveBar, true);
    assert.deepEqual(result.acc, {
      progressRole: 'progressbar', progressLabel: 'Progreso de la búsqueda',
      welcomeRole: 'region', cameoHidden: 'true'
    });
    assert.equal(result.overflowX, false);
    assert.deepEqual(result.filter, { value: 'indie', disabled: false, qDisabled: false, qxDisabled: false });
    await emulate([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const reduced = await evaluate(`(() => {
      const cameo = getComputedStyle(document.getElementById('cameo'));
      const wrap = getComputedStyle(document.querySelector('.barwrap'));
      return { display: cameo.display, padding: wrap.paddingTop };
    })()`);
    assert.deepEqual(reduced, { display: 'none', padding: '0px' });
    await emulate([]);
    await device(320, 800);
    const narrow = await evaluate(`(() => ({
      width: window.innerWidth,
      overflowX: document.documentElement.scrollWidth > window.innerWidth
    }))()`);
    assert.deepEqual(narrow, { width: 320, overflowX: false });
    await device(800, 600);
    await wait(100);
    assert.deepEqual(exceptions, []);
    console.log(name, packageFile ? `paquete ${path.basename(packageFile)} OK` : 'instalación limpia e interfaz OK (800 y 320 px)', id);
  });
}

async function main() {
  if (process.argv.includes('--precios')) return prices();
  if (process.argv.includes('--avisos')) return Promise.all(Object.keys(browsers).map(notifications));
  const packageArg = process.argv.find(a => a === '--paquete' || a.startsWith('--paquete='));
  if (packageArg) {
    const version = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;
    const packageFile = packageArg.startsWith('--paquete=') ? packageArg.slice('--paquete='.length) :
      `steam-ofertas-${version}.zip`;
    if (!fs.existsSync(path.resolve(root, packageFile))) throw Error('No existe el paquete: ' + packageFile);
    return Promise.all(Object.keys(browsers).map(name => interfaceCheck(name, packageFile)));
  }
  const sources = ['v7.4-baseline'];
  if (fs.existsSync(path.join(root, zip))) sources.push(zip);
  else console.log('Sin ZIP histórico. Se omite la migración de 6.9.');
  for (const source of sources) await Promise.all(Object.keys(browsers).map(name => migration(name, source)));
  await Promise.all(Object.keys(browsers).map(name => interfaceCheck(name)));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
