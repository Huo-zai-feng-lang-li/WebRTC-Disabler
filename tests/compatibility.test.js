'use strict';

const { createPage, runSpoof, evaluate, createRunner, assert, eq } = require('./helpers');

const { test, run } = createRunner();
const LA = 'America/Los_Angeles';

test('#5 Intl.Collator 带或不带 new 都按数字排序', () => {
  const I = evaluate(runSpoof(createPage()), 'Intl');
  const options = { numeric: true };
  assert(new I.Collator('en', options).compare('file2', 'file10') < 0, 'new Collator');
  assert(I.Collator('en', options).compare('file2', 'file10') < 0, 'Collator()');
});

function pageDate(tz = LA) {
  return evaluate(runSpoof(createPage({ cfg: { tz } })), 'Date');
}

test('#6 旧配置含无效时区时仍能格式化日期，显式参数保持原生校验', () => {
  const sb = runSpoof(createPage({ cfg: { tz: 'Etc/Unknown' } }));
  const I = evaluate(sb, 'Intl');
  eq(I.DateTimeFormat().resolvedOptions().timeZone, LA);
  eq(I.DateTimeFormat('en', { timeZone: 'UTC' }).resolvedOptions().timeZone, 'UTC');
  let error;
  try { new I.DateTimeFormat('en', { timeZone: 'Etc/Unknown' }); } catch (e) { error = e; }
  eq(error && error.name, 'RangeError');
});

for (const [tz, local, month, day, hour, expected] of [
  [LA, '2026-03-08T02:30', 2, 8, 3, Date.UTC(2026, 2, 8, 10, 30)], // 缺失，顺延一小时
  ['Europe/Paris', '2026-10-25T02:30', 9, 25, 2, Date.UTC(2026, 9, 25, 0, 30)] // 重叠，取较早时刻
]) {
  test(`#9 ${tz} ${local} 数字构造`, () => {
    const D = pageDate(tz);
    const d = new D(2026, month, day, 2, 30);
    eq(d.getTime(), expected, '时间戳');
    eq(d.getHours(), hour, '墙钟小时');
    eq(d.getMinutes(), 30, '墙钟分钟');
  });
  test(`#9 ${tz} ${local} 解析与字符串构造`, () => {
    const D = pageDate(tz);
    eq(D.parse(local), expected, 'Date.parse');
    eq(new D(local).getTime(), expected, 'new Date(string)');
  });
  test(`#9 ${tz} ${local} setHours`, () => {
    const D = pageDate(tz);
    const d = new D(2026, month, day, 12);
    eq(d.setHours(2, 30), expected, '返回值');
    eq(d.getTime(), expected, '更新时间戳');
  });
}

test('#10 纯年、年月及完整日期都表示 UTC 起点', () => {
  for (const tz of [LA, 'Europe/Paris']) {
    const D = pageDate(tz);
    for (const [s, month] of [['2026', 0], ['2026-07', 6], ['2026-07-01', 6]]) {
      const expected = Date.UTC(2026, month, 1);
      eq(D.parse(s), expected, `${tz} parse ${s}`);
      eq(new D(s).getTime(), expected, `${tz} new Date ${s}`);
    }
  }
});

test('#10 ISO 日期时间区分本地、Z 和显式偏移', () => {
  const D = pageDate();
  const local = '2026-07-01T12:34:56.789';
  for (const [suffix, hour] of [['', 19], ['Z', 12], ['+02:00', 10]]) {
    const expected = Date.UTC(2026, 6, 1, hour, 34, 56, 789);
    eq(D.parse(local + suffix), expected, `parse ${suffix}`);
    eq(new D(local + suffix).getTime(), expected, `new Date ${suffix}`);
  }
});

test('#10 构造时省略日期默认 1 日，显式 undefined 无效', () => {
  const D = pageDate();
  eq(new D(2026, 0).getTime(), Date.UTC(2026, 0, 1, 8));
  const args = [2026, 0, 1, 2, 3, 4];
  for (let n = 2; n <= args.length; n++) {
    const d = new D(...args.slice(0, n), undefined);
    assert(Number.isNaN(d.getTime()), `第 ${n + 1} 个参数为 undefined`);
  }
});

test('#10 Date 子类的各个构造分支保留原型和日期内部值', () => {
  const D = pageDate();
  class Day extends D {}
  for (const args of [[], [0], ['2026-01-05T00:00'], [2026, 0, 5]]) {
    const d = new Day(...args);
    assert(d instanceof Day && d instanceof D, `new Day(${args}) 应保留子类原型`);
    assert(Number.isFinite(d.getTime()), `new Day(${args}) 应是有效日期`);
  }
  eq(new Day(2026, 0, 5).getTime(), Date.UTC(2026, 0, 5, 8));
});

for (const [noDocument, dir] of [[false, 'static'], [true, 'app']]) {
  test(`#11 相对 Worker 入口按 ${noDocument ? 'location.href 回退' : 'document.baseURI'} 解析`, () => {
    const sb = createPage({
      worker: true, src: '/* test */', href: 'https://example.com/app/index.html',
      noDocument, workerEnv: noDocument
    });
    if (!noDocument) sb.document.baseURI = 'https://example.com/static/';
    runSpoof(sb);
    new sb.Worker('worker.js');
    const expected = `https://example.com/${dir}/worker.js`;
    assert(sb.URL.lastBlob && sb.URL.lastBlob.parts.join('').includes(`importScripts("${expected}")`), expected);
  });
}

function geoPage() {
  const sb = createPage({ cfg: { geoLat: 12, geoLng: 34 } });
  const timers = [];
  sb.setTimeout = (fn, delay = 0) => timers.push({ fn, delay });
  sb.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
  function flush(limit = Infinity) {
    for (const timer of timers.slice().sort((a, b) => a.delay - b.delay)) {
      if (!timer.fn || timer.delay > limit) continue;
      const fn = timer.fn;
      timer.fn = null;
      fn();
    }
  }
  return { geo: runSpoof(sb).navigator.geolocation, flush };
}

const noCache = { maximumAge: 0, timeout: 0 };
for (const method of ['getCurrentPosition', 'watchPosition']) {
  test(`#12 ${method} 无缓存且 timeout:0 只异步报告一次超时`, () => {
    const { geo, flush } = geoPage();
    const calls = [];
    geo[method](() => calls.push('success'), err => calls.push(err.code), noCache);
    eq(calls.length, 0, '不能同步回调');
    flush(0);
    eq(calls[0], 3, 'TIMEOUT');
    flush();
    eq(calls.length, 1, '超时后不能再回调');
  });

  test(`#12 ${method} 普通请求正常返回坐标`, () => {
    const { geo, flush } = geoPage();
    const calls = [];
    geo[method](pos => calls.push(pos.coords), err => calls.push(err));
    eq(calls.length, 0, '不能同步回调');
    flush();
    eq(calls.length, 1);
    eq(calls[0].latitude, 12);
    eq(calls[0].longitude, 34);
  });
}

test('#12 clearWatch 同时取消待交付的成功和超时回调', () => {
  const { geo, flush } = geoPage();
  let count = 0;
  const record = () => count++;
  for (const options of [noCache, undefined]) {
    const id = geo.watchPosition(record, record, options);
    geo.clearWatch(id);
  }
  flush();
  eq(count, 0);
});

run();
