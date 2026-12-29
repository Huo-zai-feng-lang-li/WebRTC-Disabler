'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, createPage, createRunner, assert, eq, domainsSrc, spoofSrc } = require('./helpers');

const { test, run } = createRunner();
const JA = 'ja-JP,ja;q=0.9';
const nextTurn = () => new Promise(resolve => setImmediate(resolve));

function inject(context, files) {
  for (const filename of files) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, filename), 'utf8'), context, { filename });
  }
}

async function register(cfg) {
  const scripts = {}, handlers = [];
  let startup, rules, gate;
  const save = async items => items.forEach(item => { scripts[item.id] = item.js; });
  const chrome = {
    storage: {
      onChanged: { addListener() {} },
      local: {
        get(_, cb) {
          const data = { ...cfg };
          if (cb) return queueMicrotask(() => cb(data));
          return Promise.resolve(data);
        }
      }
    },
    scripting: { updateContentScripts: save, registerContentScripts: save },
    declarativeNetRequest: { updateDynamicRules: async opts => { rules = opts.addRules; } },
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener(fn) { startup = fn; } },
      onMessage: { addListener: fn => handlers.push(fn) },
      getURL: file => file,
      sendMessage(msg, cb) {
        handlers.forEach(fn => fn(msg, {}, resp => { gate = resp.spoof; cb(resp); }));
      }
    }
  };
  const bg = vm.createContext({ chrome, console, setTimeout: queueMicrotask, clearTimeout() {} });
  inject(bg, ['domains.js', 'background.js']);
  startup();
  await nextTurn();
  return { chrome, scripts, rules, get gate() { return gate; } };
}

async function launch(mode, initial, stored, hostname, local = false) {
  const cfg = { mode, webrtcMode: initial, lang: 'ja-JP', langList: ['ja-JP', 'ja'], langHeader: JA };
  const bg = await register(cfg);
  const page = createPage({ hostname, rtc: true });
  delete page.CFG;
  const native = page.RTCPeerConnection;
  const aliases = {
    webkitRTCPeerConnection: class extends native {},
    mozRTCPeerConnection: class extends native {}
  };
  Object.assign(page, aliases);
  const timers = new Set();
  page.setTimeout = fn => { timers.add(fn); return fn; };
  page.clearTimeout = fn => timers.delete(fn);
  const messages = [];
  page.postMessage = data => messages.push(data);

  function checkRtc(expected, phase) {
    const rtc = page.RTCPeerConnection;
    if (expected === 'spoof') {
      assert(typeof rtc === 'function' && rtc !== native, phase + ' 应使用包装器');
    } else {
      assert(rtc === (expected === 'off' ? native : undefined), phase + ' 主构造器: ' + expected);
    }
    for (const [name, alias] of Object.entries(aliases)) {
      assert(page[name] === (expected === 'off' ? alias : rtc), phase + ' ' + name);
    }
  }

  inject(page, bg.scripts['spoof-main']);
  checkRtc(local ? 'off' : initial, '同步');
  assert(!('__WDS_RTC_MODE' in page), '启动模式应已清理');
  const first = page.RTCPeerConnection;

  // 注册快照可以早于本次导航读到的存储；两个世界只共享 DOM 和消息队列。
  cfg.webrtcMode = stored;
  const isolated = createPage({ hostname });
  Object.assign(isolated, {
    chrome: bg.chrome, document: page.document, listeners: page.listeners, postMessage: page.postMessage,
    setInterval() {}, clearInterval() {},
    fetch: async file => ({ text: async () => file === 'domains.js' ? domainsSrc : spoofSrc })
  });
  inject(isolated, bg.scripts['spoof-boot']);
  await nextTurn();
  for (const data of messages) {
    for (const fn of (page.listeners.message || []).slice()) fn({ data, source: page.window });
  }
  eq(bg.gate, !local, hostname + ' 后台判定');
  eq(page.navigator.language, local ? 'zh-CN' : cfg.lang, hostname + ' 配置送达');
  checkRtc(local ? 'off' : stored, '异步');
  if (stored === initial) assert(page.RTCPeerConnection === first, '同模式不重复包装');
  return { page, timers, rules: bg.rules };
}

const modes = ['spoof', 'off', 'disable'];
for (const scope of ['split', 'global']) {
  const host = scope === 'split' ? 'example.com' : 'example.cn';
  for (const initial of modes) {
    for (const stored of modes) {
      test(`RTC ${scope} 注册 ${initial} → 存储 ${stored}`, () => launch(scope, initial, stored, host));
    }
  }
}

for (const host of ['[fe80::1]', '[febf::1]', '[fd00::1]', '[::1]', '[2001:db8::1]']) {
  test(`IPv6 ${host} 后台、请求头和页面一致`, async () => {
    const local = host !== '[2001:db8::1]';
    const { page, rules } = await launch('split', 'spoof', 'spoof', host, local);
    // 这些 IPv6 字面量只命中通配或正则规则。
    const hit = rules.filter(({ condition: c }) =>
      c.urlFilter === '*' || (c.regexFilter && new RegExp(c.regexFilter).test(page.location.href))
    ).sort((a, b) => b.priority - a.priority)[0];
    const header = hit.action.requestHeaders.find(h => h.header === 'Accept-Language');
    eq(header.value, local ? 'zh-CN,zh;q=0.9' : JA);
  });
}

for (const action of ['等待', '关闭通道', '关闭连接']) {
  test(`未协商数据通道：${action}后不打开、不报错`, async () => {
    const { page, timers } = await launch('split', 'spoof', 'spoof', 'example.com');
    const pc = new page.RTCPeerConnection({ iceServers: [] });
    let events = 0;
    pc.ondatachannel = () => events++;
    const channel = pc.createDataChannel('test');
    channel.onopen = channel.onerror = () => events++;
    eq(channel.readyState, 'connecting');
    if (action === '关闭通道') channel.close();
    if (action === '关闭连接') pc.close();
    for (const fn of timers) fn();
    eq(channel.readyState, action === '等待' ? 'connecting' : 'closed');
    eq(events, 0, '未连接不能触发 open、error 或 datachannel');
  });
}


async function launchReadFailure(mode, initial, failure) {
  const cfg = { mode, webrtcMode: initial, lang: 'ja-JP', langList: ['ja-JP', 'ja'], langHeader: JA };
  const bg = await register(cfg);
  const chrome = bg.chrome;
  const stats = { getCalls: 0, callbacks: 0, fetches: 0, intervals: 0 };
  const originalGet = chrome.storage.local.get;
  chrome.storage.local.get = function (keys, cb) {
    if (typeof cb !== 'function') return originalGet(keys);
    stats.getCalls++;
    if (failure === 'throw') throw new Error('synthetic read throw');
    if (failure === 'errorUndefined' || failure === 'errorObject') {
      chrome.runtime.lastError = { message: 'synthetic read failure' };
      stats.callbacks++;
      try { cb(failure === 'errorObject' ? {} : undefined); } finally { delete chrome.runtime.lastError; }
      return;
    }
    queueMicrotask(function () { stats.callbacks++; cb(failure === 'empty' ? {} : Object.assign({}, cfg)); });
  };
  const page = createPage({ hostname: 'example.com', rtc: true });
  delete page.CFG;
  const native = page.RTCPeerConnection;
  const alias = page.webkitRTCPeerConnection = class extends native {};
  const messages = [];
  page.postMessage = function (data) { messages.push(data); };
  inject(page, bg.scripts['spoof-main']);
  const initialListeners = (page.listeners.message || []).length;
  if (initial === 'off') {
    assert(page.RTCPeerConnection === native && page.webkitRTCPeerConnection === alias, initial + ' 同步原生');
  } else {
    assert(page.RTCPeerConnection === undefined && page.webkitRTCPeerConnection === undefined, initial + ' 同步禁用');
  }
  const isolated = createPage({ hostname: 'example.com' });
  Object.assign(isolated, {
    chrome, document: page.document, listeners: page.listeners, postMessage: page.postMessage,
    setInterval() { stats.intervals++; return 1; }, clearInterval() {},
    fetch: async function (url) {
      stats.fetches++;
      return { text: async function () { return url.endsWith('domains.js') ? domainsSrc : spoofSrc; } };
    }
  });
  inject(isolated, bg.scripts['spoof-boot']);
  for (let i = 0; i < 4; i++) await nextTurn();
  for (const data of messages) {
    for (const fn of (page.listeners.message || []).slice()) fn({ data, source: page.window });
  }
  return { page, stats, native, alias, initialListeners };
}

for (const mode of ['split', 'global']) {
  for (const initial of ['off', 'disable']) {
    for (const failure of ['errorUndefined', 'errorObject']) {
      test(`读取失败保持注册模式：${mode} ${initial} ${failure}`, async () => {
        const { page, stats, native, alias, initialListeners } = await launchReadFailure(mode, initial, failure);
        eq(stats.callbacks, 1, 'boot 收到一次回调');
        eq(stats.fetches, 0, '读取失败不拉源码');
        eq(stats.intervals, 0, '读取失败不启动重试定时器');
        assert(page.RTCPeerConnection === (initial === 'off' ? native : undefined), initial + ' 主构造器未变');
        assert(page.webkitRTCPeerConnection === (initial === 'off' ? alias : undefined), initial + ' 别名未变');
        eq(stats.getCalls, 1, 'boot 发起一次读取');
        eq((page.listeners.message || []).length, initialListeners, '只保留 spoof 原有监听，boot 监听已清理');
        eq(page.document.documentElement.getAttribute('data-wds-k'), null, '清理握手令牌');
      });
    }
    test(`读取同步抛错不泄漏监听：${mode} ${initial}`, async () => {
      const { page, stats, native, initialListeners } = await launchReadFailure(mode, initial, 'throw');
      eq(stats.getCalls, 1, 'boot 发起一次读取');
      eq(stats.callbacks, 0, '未收到虚假回调');
      assert(page.RTCPeerConnection === (initial === 'off' ? native : undefined), initial + ' 主构造器未变');
      eq((page.listeners.message || []).length, initialListeners, '只保留 spoof 原有监听，boot 监听已清理');
      eq(page.document.documentElement.getAttribute('data-wds-k'), null, '清理握手令牌');
    });
  }
}
test('读取成功但为空对象时使用默认模式，且配置可送达', async () => {
  const { page, stats, native } = await launchReadFailure('split', 'off', 'empty');
  eq(stats.fetches, 2, '读取成功后获取两份源码');
  assert(typeof page.RTCPeerConnection === 'function' && page.RTCPeerConnection !== native, '空配置按默认伪装初始化');
  eq((page.listeners.message || []).length, 0, '配置送达后注销监听');
  eq(page.document.documentElement.getAttribute('data-wds-k'), null, '握手完成清理令牌');
});

run();
