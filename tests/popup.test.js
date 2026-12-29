'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRunner, assert, eq } = require('./helpers');

const { test, run } = createRunner();
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
const popupSrc = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');

function optionsFor(id) {
  const m = new RegExp('<select[^>]*id="' + id + '"[\\s\\S]*?</select>').exec(html);
  if (!m) return [];
  return [...m[0].matchAll(/<option value="([^"]+)"/g)].map(x => ({ value: x[1], text: x[1] }));
}

function makeSelect(id) {
  return {
    id,
    options: optionsFor(id),
    _value: '',
    listeners: {},
    add(o) { this.options.push(o); },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    get value() { return this._value; },
    // 与浏览器一致：赋予不在 options 中的值会选中失败、value 变空串
    set value(v) { this._value = this.options.some(o => o.value === v) ? v : ''; }
  };
}

function makeEnv(stored = {}, ipResponse = null) {
  const ids = ['mode', 'webrtcMode', 'tz', 'geoLat', 'geoLng', 'lang', 'ipVal', 'ipFlag', 'tzAuto',
    'cityVal', 'latVal', 'lngVal', 'langAuto', 'status', 'saveBtn', 'autoBtn', 'testBtn',
    'rtcLabel', 'tzLabel', 'langLabel', 'scopeHint', 'rtcHint', 'modeBadge', 'modeBadgeText'];
  const els = {};
  ids.forEach(id => {
    els[id] = (id === 'tz' || id === 'lang') ? makeSelect(id) : {
      id, value: '', textContent: '', className: '', disabled: false, listeners: {},
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
    };
  });
  const saved = [];
  const state = { closed: 0, reloaded: 0, ready: null, messages: [], timers: [] };
  const chrome = {
    runtime: {
      sendMessage(msg, cb) { state.messages.push(msg); cb({ ok: true }); }
    },
    storage: {
      local: {
        get(arg, cb) { cb(Object.assign({}, stored)); },
        set(obj, cb) { saved.push(obj); if (cb) cb(); }
      }
    },
    tabs: {
      query(opts, cb) { cb([{ id: 1, url: 'https://example.com/' }]); },
      reload(id, cb) { state.reloaded++; if (cb) cb(); },
      create(opts, cb) { state.created = opts.url; if (cb) cb(); }
    }
  };
  const document = {
    getElementById: id => els[id],
    addEventListener(type, fn) { if (type === 'DOMContentLoaded') state.ready = fn; }
  };
  const sandbox = {
    document, chrome, console, setTimeout(fn) { state.timers.push(fn); },
    window: { close() { state.closed++; } },
    Option: function Option(text, value) { this.text = text; this.value = value; },
    fetch: async () => ({
      ok: true,
      json: async () => ipResponse || {
        success: true, country: 'United States', country_code: 'US',
        timezone: { id: 'America/Chicago' }, city: 'Chicago',
        latitude: 41.8781, longitude: -87.6298,
        connection: { asn: 123, org: 'Test ISP' }, flag: { emoji: '🇺🇸' }
      }
    })
  };
  vm.createContext(sandbox);
  vm.runInContext(popupSrc, sandbox, { filename: 'popup.js' });
  return { els, saved, state, sandbox, chrome, click: id => els[id].listeners.click[0]() };
}

function fail(chrome, cb, result) {
  chrome.runtime.lastError = { message: 'synthetic failure' };
  try { cb(result); } finally { delete chrome.runtime.lastError; }
}

function expectFailure(env, pattern) {
  assert(pattern.test(env.els.status.textContent), env.els.status.textContent);
  eq(env.els.status.className, 'status err');
  eq(env.state.closed, 0);
  eq(env.state.timers.length, 0);
  eq(env.els.saveBtn.disabled, false, '应能重试');
}

// 等待本轮 Promise 完成，不依赖定时器延迟。
const flush = () => new Promise(resolve => setImmediate(resolve));

const NL = {
  mode: 'split', webrtcMode: 'spoof', tz: 'Europe/Amsterdam',
  lang: 'nl-NL', langList: ['nl-NL', 'nl'], geoLat: 52.3676, geoLng: 4.9041
};

test('P1 预设外时区：重开弹窗不丢、再保存不回退洛杉矶', async () => {
  const env = makeEnv(NL);
  await env.state.ready();
  eq(env.els.tz.value, 'Europe/Amsterdam', 'load 后 select 应保留预设外时区');
  eq(env.els.lang.value, 'nl-NL');
  await env.click('saveBtn');
  eq(env.saved.length, 1, '保存一次');
  eq(env.saved[0].tz, 'Europe/Amsterdam', 'tz 不得被静默改写');
  eq(env.saved[0].lang, 'nl-NL');
  eq(env.saved[0].geoLat, 52.3676);
});

test('P2 时区为空时禁止静默保存', async () => {
  const env = makeEnv(NL);
  await env.state.ready();
  env.els.tz.options = [];        // 模拟选项被外部清空
  env.els.tz.value = 'X';         // 选中失败 → value=''
  await env.click('saveBtn');
  eq(env.saved.length, 0, '空 tz 不应落盘');
  assert(/时区/.test(env.els.status.textContent), '应提示时区错误: ' + env.els.status.textContent);
});

test('P3 经纬度超范围禁止保存', async () => {
  const env = makeEnv(NL);
  await env.state.ready();
  env.els.geoLat.value = '999';
  await env.click('saveBtn');
  eq(env.saved.length, 0);
  assert(/纬度|经纬度/.test(env.els.status.textContent), '提示: ' + env.els.status.textContent);
});

test('P4 自动匹配美国：语言/时区/经纬度一致落盘', async () => {
  const env = makeEnv({});
  await env.state.ready();
  await env.click('autoBtn');
  eq(env.saved.length, 1);
  eq(env.saved[0].tz, 'America/Chicago');
  eq(env.saved[0].lang, 'en-US');
  eq(env.saved[0].geoLat, 41.8781);
  eq(env.saved[0].geoLng, -87.6298);
  assert(env.state.reloaded > 0, '保存后刷新当前页');
});

test('P5 未内置语言的国家：不静默保存，提示确认语言', async () => {
  const env = makeEnv({}, {
    success: true, country: 'Nowhere', country_code: 'XX',
    timezone: { id: 'Europe/Zurich' }, city: 'X', latitude: 1, longitude: 2,
    connection: { asn: 1, org: 'x' }, flag: { emoji: '🏳️' }
  });
  await env.state.ready();
  await env.click('autoBtn');
  eq(env.saved.length, 0, '语言不确定时不应静默落盘');
  assert(/语言/.test(env.els.status.textContent), '应提示语言确认: ' + env.els.status.textContent);
  eq(env.els.tz.value, 'Europe/Zurich');
  await env.click('saveBtn');
  eq(env.saved.length, 0, '未手选时不能沿用旧语言');
  env.els.lang.value = 'fr-FR';
  await env.click('saveBtn');
  eq(env.saved[0].tz, 'Europe/Zurich');
  eq(env.saved[0].lang, 'fr-FR');
});

test('P6 延迟写入、后台确认和刷新：按顺序等回调，不重复提交', async () => {
  const env = makeEnv(NL);
  const { chrome, state, els, saved, click } = env;
  let written, applied, refreshed;
  chrome.storage.local.set = (cfg, cb) => { saved.push(cfg); written = cb; };
  chrome.runtime.sendMessage = (msg, cb) => { state.messages.push(msg); applied = cb; };
  chrome.tabs.reload = (id, cb) => { state.reloaded++; refreshed = cb; };
  await state.ready();
  els.mode.value = 'global';
  const pending = click('saveBtn');
  click('saveBtn');
  click('autoBtn');
  await flush();
  eq(saved.length, 1);
  eq(state.messages.length, 0);
  eq(state.reloaded, 0);
  written();
  await flush();
  eq(state.messages.length, 1);
  eq(state.messages[0].type, 'wds-apply');
  eq(state.messages[0].cfg, saved[0]);
  eq(state.messages[0].cfg.mode, 'global');
  eq(state.reloaded, 0);
  eq(state.timers.length, 0);
  applied({ ok: true });
  await flush();
  eq(state.reloaded, 1);
  eq(state.timers.length, 0);
  assert(!/已刷新/.test(els.status.textContent));
  refreshed();
  await pending;
  assert(/已刷新/.test(els.status.textContent));
  eq(state.timers.length, 1);
  state.timers[0]();
  eq(state.closed, 1);
});

test('P7 读取中和失败后不允许用默认值覆盖，重试先重读', async () => {
  const env = makeEnv(NL);
  const { chrome, els, state, click } = env;
  const get = chrome.storage.local.get;
  let reply;
  chrome.storage.local.get = (_, cb) => { reply = cb; };
  const loading = state.ready();
  assert(els.saveBtn.disabled && els.autoBtn.disabled && els.tz.disabled);
  click('saveBtn');
  click('autoBtn');
  await flush();
  fail(chrome, reply);
  await loading;
  expectFailure(env, /读取/);
  assert(els.autoBtn.disabled && els.tz.disabled);
  chrome.storage.local.get = get;
  await click('saveBtn');
  eq(env.saved.length, 0);
  eq(els.tz.value, NL.tz);
  assert(!els.saveBtn.disabled && !els.autoBtn.disabled && !els.tz.disabled);
});

test('P8 写入失败保留输入，不申请应用或刷新；可以重试', async () => {
  const env = makeEnv(NL);
  const { chrome, els, state, click } = env;
  const set = chrome.storage.local.set;
  chrome.storage.local.set = (_, cb) => fail(chrome, cb);
  await state.ready();
  els.tz.value = 'Europe/Paris';
  await click('saveBtn');
  expectFailure(env, /未保存/);
  eq(state.messages.length, 0);
  eq(state.reloaded, 0);
  eq(els.tz.value, 'Europe/Paris');
  chrome.storage.local.set = set;
  await click('saveBtn');
  eq(env.saved[0].tz, 'Europe/Paris');
  eq(state.reloaded, 1);
});

test('P9 应用失败、无回复或错误回复：已保存但不刷新，可重试', async () => {
  for (const respond of [cb => cb({ ok: false }), cb => cb(), cb => cb({ ok: 1 }),
    (cb, chrome) => fail(chrome, cb, { ok: true }), () => { throw new Error('offline'); }]) {
    const env = makeEnv(NL);
    const { chrome, state, click } = env;
    const send = chrome.runtime.sendMessage;
    chrome.runtime.sendMessage = (_, cb) => respond(cb, chrome);
    await state.ready();
    await click('autoBtn');
    eq(env.saved.length, 1);
    expectFailure(env, /已保存.*未应用/);
    eq(state.reloaded, 0);
    chrome.runtime.sendMessage = send;
    await click('saveBtn');
    eq(state.reloaded, 1);
  }
});

test('P10 查询或刷新失败：已应用但未刷新，不关窗，可重试', async () => {
  for (const override of [
    chrome => { chrome.tabs.query = (_, cb) => cb([]); },
    chrome => { chrome.tabs.query = (_, cb) => fail(chrome, cb); },
    chrome => { chrome.tabs.reload = (_, cb) => fail(chrome, cb); },
    chrome => { chrome.tabs.reload = () => { throw new Error('offline'); }; }
  ]) {
    const env = makeEnv(NL);
    const tabs = { ...env.chrome.tabs };
    override(env.chrome);
    await env.state.ready();
    await env.click('saveBtn');
    expectFailure(env, /已应用.*未刷新/);
    eq(env.state.messages.length, 1);
    env.chrome.tabs = tabs;
    await env.click('saveBtn');
    eq(env.state.reloaded, 1);
  }
});

test('P11 内置页不刷新，自动匹配也不显示已刷新', async () => {
  const env = makeEnv(NL);
  env.chrome.tabs.query = (_, cb) => cb([{ id: 1, url: 'chrome://newtab/' }]);
  await env.state.ready();
  await env.click('autoBtn');
  eq(env.state.messages.length, 1);
  eq(env.state.reloaded, 0);
  assert(/应用/.test(env.els.status.textContent));
  assert(!/已刷新/.test(env.els.status.textContent));
});

const JP = { success: true, country_code: 'JP', timezone: { id: 'Asia/Tokyo' }, latitude: 35, longitude: 139 };
const backup = { status: 'success', countryCode: 'FR', timezone: 'Europe/Paris', lat: 0, lon: 0 };
const response = data => ({ ok: true, json: async () => data });

test('P12 非空但无效的存储时区也不能保存', async () => {
  const env = makeEnv({ ...NL, tz: 'Etc/Unknown' });
  await env.state.ready();
  await env.click('saveBtn');
  expectFailure(env, /时区/);
  eq(env.saved.length, 0);
});

test('P13 主来源缺字段、值无效或请求失败：整体采用备用结果，允许零坐标', async () => {
  for (const bad of [
    { timezone: undefined, longitude: undefined }, { latitude: 91 }, { longitude: -181 },
    { timezone: { id: 'Etc/Unknown' } }, { longitude: null }, { latitude: '' },
    { latitude: '2x' }, { latitude: false }, { success: false }, null
  ]) {
    const env = makeEnv(NL);
    let requests = 0;
    env.sandbox.fetch = async () => {
      if (++requests > 1) return response(backup);
      return bad ? response({ ...JP, ...bad }) : { ...response(JP), ok: false };
    };
    await env.state.ready();
    await env.click('autoBtn');
    eq(requests, 2);
    eq(env.saved.length, 1);
    eq(env.saved[0].tz, backup.timezone);
    eq(env.saved[0].lang, 'fr-FR');
    eq(env.saved[0].geoLat, 0);
    eq(env.saved[0].geoLng, 0);
  }
});

test('P14 两来源均不完整或无效：表单、IP 提示与存储不变', async () => {
  for (const bad of [{ lat: undefined }, { lon: null }, { lat: -91 }, { lon: 181 },
    { timezone: '' }, { timezone: 'Etc/Unknown' }, { lat: ' ' }, { lon: Infinity }]) {
    const env = makeEnv(NL);
    const { els } = env;
    let requests = 0;
    env.sandbox.fetch = async () => response(++requests === 1 ? { ...JP, longitude: undefined } : { ...backup, ...bad });
    await env.state.ready();
    els.ipVal.textContent = 'unchanged';
    await env.click('autoBtn');
    eq(requests, 2);
    expectFailure(env, /失败/);
    eq(env.saved.length, 0);
    eq(els.tz.value, NL.tz);
    eq(els.lang.value, NL.lang);
    eq(els.geoLat.value, NL.geoLat);
    eq(els.geoLng.value, NL.geoLng);
    eq(els.ipVal.textContent, 'unchanged');
  }
});

test('P15 匹配中手动保存优先，晚到的结果不改表单、状态或存储', async () => {
  const env = makeEnv(NL);
  const { els, state, saved, click } = env;
  let release;
  env.sandbox.fetch = () => new Promise(resolve => { release = resolve; });
  await state.ready();
  const pending = click('autoBtn');
  els.tz.value = 'Europe/Paris';
  await click('saveBtn');
  const status = els.status.textContent;
  release(response(JP));
  await pending;
  eq(saved.length, 1);
  eq(saved[0].tz, 'Europe/Paris');
  eq(els.tz.value, saved[0].tz);
  eq(els.status.textContent, status);
  eq(state.reloaded, 1);
});

test('P16 手动输入或选择使旧匹配失效，不触发备用请求或覆盖新匹配', async () => {
  for (const [id, event, value] of [['geoLng', 'input', '1'], ['mode', 'change', 'global']]) {
    const env = makeEnv(NL);
    const { els, state, click } = env;
    const releases = [];
    env.sandbox.fetch = () => new Promise(resolve => { releases.push(resolve); });
    await state.ready();
    const old = click('autoBtn');
    els[id].value = value;
    els[id].listeners[event][0]();
    assert(!els.autoBtn.disabled);
    const current = click('autoBtn');
    releases[0](response(null));
    await flush();
    eq(releases.length, 2);
    await old;
    eq(els[id].value, value);
    assert(els.autoBtn.disabled);
    eq(env.saved.length, 0);
    releases[1](response(JP));
    await current;
    eq(env.saved.length, 1);
    eq(env.saved[0].tz, JP.timezone.id);
  }
});

test('P17 备用来源晚到也不会覆盖尚未保存的手动输入', async () => {
  const env = makeEnv(NL);
  let release;
  let requests = 0;
  env.sandbox.fetch = () => ++requests === 1 ? response(null) : new Promise(resolve => { release = resolve; });
  await env.state.ready();
  const pending = env.click('autoBtn');
  await flush();
  eq(requests, 2);
  env.els.geoLat.value = '12';
  env.els.geoLat.listeners.input[0]();
  release(response(backup));
  await pending;
  eq(env.els.geoLat.value, '12');
  eq(env.els.tz.value, NL.tz);
  eq(env.saved.length, 0);
  eq(env.state.reloaded, 0);
});

test('P18 标签与说明随应用范围切换，明确区分国外站配置与所有网站配置', async () => {
  const env = makeEnv();
  await env.state.ready();
  eq(env.els.tzLabel.textContent, '时区（国外站）');
  assert(env.els.scopeHint.textContent.includes('只用于国外站'));
  eq(env.els.langLabel.textContent, '语言（国外站）');
  eq(env.els.modeBadgeText.textContent, '智能分流中');
  eq(env.els.modeBadge.className, 'mode-pill');
  env.els.mode.value = 'global';
  env.els.mode.listeners.change.forEach(fn => fn());
  eq(env.els.tzLabel.textContent, '时区（所有网站）');
  assert(env.els.scopeHint.textContent.includes('都会使用下方配置'));
  eq(env.els.langLabel.textContent, '语言（所有网站）');
  eq(env.els.modeBadgeText.textContent, '全局伪装中');
  eq(env.els.modeBadge.className, 'mode-pill is-global');
});

run();
