'use strict';
// Windows, Node 26 y Git en PATH. Desde la raíz, node scripts/validar-navegadores.cjs
// CHROME_BIN y EDGE_BIN permiten indicar otras instalaciones. El ZIP 6.9 es opcional.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: wait } = require('node:timers/promises');

const browsers = {
  Chrome: process.env.CHROME_BIN || path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  Edge: process.env.EDGE_BIN || path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe')
};
const zip = 'steam-ofertas-6.9.zip';
const legacy = ['manifest.json', 'app.html', 'app.js', 'background.js', 'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png'];
const baseline = [...legacy, 'gustos.js', 'ofertas.js', 'optimizador.js', 'filtros.js'];
const current = [...baseline, 'red.js'];
const digest = data => createHash('sha256').update(data).digest('hex');

function install(dir, source) {
  for (const file of source === zip ? legacy : source ? baseline : current) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const bytes = source === zip ? execFileSync('tar', ['-xOf', zip, file]) :
      source ? execFileSync('git', ['show', source + ':' + file]) : fs.readFileSync(file);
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
  const pending = new Map();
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
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    async function evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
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
      const r = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')()', returnByValue: true,
        awaitPromise: true }, target.sessionId);
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    return await check(evaluate, id, worker);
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
    if (options?.method === 'POST') writes++;
    throw Error('Sin red');
  };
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
  return { links, writes, cookies: chrome.runtime.getManifest().permissions.includes('cookies') };
}

async function migration(name, source) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ofertas-validacion-'));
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
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ofertas-avisos-'));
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
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ofertas-precios-'));
  const dir = path.join(temp, 'extension');
  install(dir);
  await open('Edge', dir, path.join(temp, 'perfil'), async evaluate => {
    const rows = await evaluate('(' + checkPrices.toString() + ')()');
    console.table(rows);
    for (const g of rows) {
      assert.equal(g.currency, { ES: 'EUR', US: 'USD', MX: 'MXN', BR: 'BRL', GB: 'GBP' }[g.region]);
      assert.ok(g.price > 0 && g.cut > 0);
      assert.deepEqual([g.currency, Math.round(g.price * 100), g.cut], g.expected);
    }
  }, true);
}

async function main() {
  if (process.argv.includes('--precios')) return prices();
  if (process.argv.includes('--avisos')) return Promise.all(Object.keys(browsers).map(notifications));
  const sources = ['v7.4-baseline'];
  if (fs.existsSync(zip)) sources.push(zip);
  else console.log('Sin ZIP histórico. Se omite la migración de 6.9.');
  for (const source of sources) await Promise.all(Object.keys(browsers).map(name => migration(name, source)));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
