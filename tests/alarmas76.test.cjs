const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

function worker(state = {}, alarms = new Map()) {
  const notices = [], creates = [];
  const event = () => ({ addListener(fn) { this.call = fn; } });
  const chrome = {
    action: { onClicked: event() }, runtime: { onStartup: event(), onInstalled: event(), onMessage: event() },
    alarms: { onAlarm: event(), get: async name => alarms.get(name),
      async create(name, opts) { creates.push(name); alarms.set(name, opts); } },
    notifications: { onClicked: event(), async create(id, msg) { notices.push({ id, msg }); } },
    storage: { local: { get: async keys => structuredClone(Object.fromEntries(keys.map(k => [k, state[k]]))),
      set: async patch => Object.assign(state, structuredClone(patch)) } }
  };
  const ctx = vm.createContext({ chrome, setInterval, clearInterval, setTimeout, clearTimeout, AbortController,
    fetch: async () => { throw Error('sin red'); } });
  ctx.importScripts = name => vm.runInContext(read(name), ctx);
  vm.runInContext(read('background.js'), ctx);
  const price = { final: 1000, currency: 'EUR', discount_percent: 0 };
  ctx.fetch = async () => ({ ok: true, status: 200, json: async () => ({ 1: { success: true, data: { price_overview: price } } }) });
  return { ctx, state, chrome, alarms, creates, notices, price };
}
const wish = () => ({ cc: 'US', wish: [{ cc: 'ES', id: '1', name: 'Juego', target: 10 }] });

test('7.6 · appdetails sin éxito explícito no permite notificar', async () => {
  const { ctx, notices, price } = worker(wish());
  ctx.fetch = async () => ({ ok: true, json: async () => ({ 1: { data: { price_overview: price } } }) });
  assert.equal((await ctx.checkWish()).partial, true);
  assert.equal(notices.length, 0);
});

test('7.6 · una descarga diaria obsoleta no envía ni consume coincidencias', async () => {
  for (const change of [{ alert: { on: false } }, { lastCC: 'US' }, { lastMax: 1 }, { cc: 'MX' }]) {
    const state = { alert: { on: true, aff: 10 }, cc: 'ES', lastCC: 'ES', lastMax: 10, profP: {}, profWish: ['1'] };
    const { ctx, notices } = worker(state);
    ctx.pages = async () => {
      Object.assign(state, change);
      return new Map([['1', { id: '1', name: 'Prueba', price: 4, currency: 'EUR' }]]);
    };
    const result = await ctx.checkAlerts(false);
    assert.ok(result.error);
    assert.equal(notices.length, 0);
    assert.equal(state.alertSeen, undefined);
    assert.equal(state.dailyCheckedAt, undefined);
  }
});

test('7.6 · arranques repetidos mantienen fechas y solo reponen la alarma perdida', async () => {
  const { alarms, creates, chrome, state } = worker();
  await chrome.runtime.onInstalled.call();
  const dates = structuredClone(alarms);
  await chrome.runtime.onStartup.call();
  await chrome.runtime.onStartup.call();
  assert.deepEqual(creates.sort(), ['daily', 'wish']);
  assert.deepEqual(structuredClone(alarms), dates);
  alarms.delete('daily');
  state.dailyCheckedAt = Date.now() - 3600000;
  const restarted = worker(state, alarms);
  await restarted.chrome.runtime.onStartup.call();
  assert.deepEqual(restarted.creates, ['daily']);
  assert.equal(alarms.get('daily').when, state.dailyCheckedAt + 86400000);
});

test('7.6 · la comprobación al arrancar no aplaza vigilancia al perder la alarma dos veces', async () => {
  const state = {};
  const due = Date.now() + 7200000;
  const alarms = new Map([['wish', { scheduledTime: due }]]);
  for (let i = 0; i < 3; i++) {
    await worker(state, alarms).chrome.runtime.onStartup.call();
    assert.equal(alarms.get('wish').scheduledTime ?? alarms.get('wish').when, due);
    alarms.delete('wish');
  }
});

test('7.6 · perder la alarma antes del primer éxito conserva su vencimiento', async () => {
  const state = {};
  const alarms = new Map([['daily', { scheduledTime: Date.now() + 7200000 }]]);
  const due = alarms.get('daily').scheduledTime;
  await worker(state, alarms).chrome.runtime.onStartup.call();
  for (let i = 0; i < 2; i++) {
    alarms.delete('daily');
    await worker(state, alarms).chrome.runtime.onStartup.call();
    assert.equal(alarms.get('daily').when, due);
  }
});

test('7.6 · aviso diario interrumpido se recupera una vez y comparte consulta manual', async () => {
  const state = { dailyRunning: true };
  const { ctx, chrome } = worker(state);
  let count = 0;
  ctx.runAlerts = async () => { count++; return { count: 0 }; };
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(count, 1);
  assert.equal(state.dailyRunning, false);
  assert.ok(state.dailyCheckedAt > 0);
  await Promise.all([ctx.checkAlerts(true), chrome.alarms.onAlarm.call({ name: 'daily' })]);
  assert.equal(count, 2);
  const last = state.dailyCheckedAt;
  ctx.runAlerts = async () => ({ partial: true });
  await ctx.checkAlerts(true);
  assert.equal(state.dailyCheckedAt, last);
});

test('7.6 · comprobaciones concurrentes comparten trabajo y una recuperación no repite avisos', async () => {
  const state = wish();
  const { ctx, notices, chrome } = worker(state);
  await Promise.all([ctx.checkWish(), chrome.alarms.onAlarm.call({ name: 'wish' }), ctx.checkWish()]);
  assert.equal(notices.length, 1);
  assert.ok(state.wishCheckedAt > 0);
  state.wishRunning = true;
  const next = worker(state);
  await next.chrome.runtime.onStartup.call();
  assert.equal(next.notices.length, 0);
  assert.equal(state.wishRunning, false);
});

test('7.6 · un error de notificación permite reintentar sin falso éxito', async () => {
  const { ctx, notices, chrome, state } = worker(wish());
  const create = chrome.notifications.create;
  chrome.notifications.create = async () => { throw Error('temporal'); };
  assert.equal((await ctx.checkWish()).partial, true);
  assert.equal(state.wishCheckedAt, undefined);
  assert.equal(state.notified['1'], undefined);
  chrome.notifications.create = create;
  await ctx.checkWish();
  await ctx.checkWish();
  assert.equal(notices.length, 1);
  assert.ok(state.wishCheckedAt > 0);
});

test('7.6 · vigilancia rechaza precio inválido y moneda ajena y respeta umbral y reentrada', async () => {
  const { ctx, notices, price, state } = worker(wish());
  for (const final of [-1, 0.1, '500', null, 2 ** 54]) {
    price.final = final;
    assert.equal((await ctx.checkWish()).partial, true);
  }
  price.final = 500;
  price.currency = 'USD';
  assert.equal((await ctx.checkWish()).partial, true);
  assert.equal(notices.length, 0);
  price.currency = 'EUR';
  for (const n of [1001, 1000, 1000, 990, 995, 1100, 999]) {
    price.final = n;
    await ctx.checkWish();
  }
  assert.equal(notices.length, 3);
  assert.ok(notices.every(n => n.msg.message.includes('€')));
  assert.equal(state.notified['1'].cc, 'ES');
});

test('7.6 · vigilancia y copia rechazan valores vacíos, negativos, sufijos y precisión excesiva', () => {
  const fields = {};
  const ctx = vm.createContext({ window: { fetch() {}, addEventListener() {} },
    document: { getElementById: k => fields[k] ||= { value: '' }, addEventListener() {} } });
  const app = read('app.js');
  vm.runInContext(app.slice(0, app.lastIndexOf('\n(async () => {')), ctx);
  for (const raw of ['', ' ', '-2', '0', '20abc', '1.999', '1,2.3', '1e2']) {
    fields.max = { value: raw };
    assert.equal(ctx.watchTarget(), null, raw);
  }
  fields.max.value = '19,90';
  assert.equal(ctx.watchTarget(), 19.9);
  assert.throws(() => ctx.readBackup({ wish: [{ id: '1', name: 'Juego', target: 1.999 }] }));
});
