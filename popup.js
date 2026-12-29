// ============================================================================
// popup.js — 设置面板逻辑（v3.15）
//   修复点：预设外时区不再丢失；保存前校验时区/经纬度；未内置语言的国家不静默保存。
// ============================================================================
(function () {
  'use strict';

  // 常用时区预设
  var TIMEZONES = [
    ['America/Los_Angeles', '洛杉矶 UTC-8/-7'],
    ['America/Denver', '丹佛 UTC-7/-6'],
    ['America/Chicago', '芝加哥 UTC-6/-5'],
    ['America/New_York', '纽约 UTC-5/-4'],
    ['America/Toronto', '多伦多 UTC-5/-4'],
    ['America/Sao_Paulo', '圣保罗 UTC-3'],
    ['Europe/London', '伦敦 UTC+0/+1'],
    ['Europe/Paris', '巴黎 UTC+1/+2'],
    ['Europe/Berlin', '柏林 UTC+1/+2'],
    ['Europe/Moscow', '莫斯科 UTC+3'],
    ['Asia/Dubai', '迪拜 UTC+4'],
    ['Asia/Kolkata', '新德里 UTC+5:30'],
    ['Asia/Bangkok', '曼谷 UTC+7'],
    ['Asia/Singapore', '新加坡 UTC+8'],
    ['Asia/Hong_Kong', '香港 UTC+8'],
    ['Asia/Taipei', '台北 UTC+8'],
    ['Asia/Shanghai', '上海/北京 UTC+8'],
    ['Asia/Tokyo', '东京 UTC+9'],
    ['Asia/Seoul', '首尔 UTC+9'],
    ['Australia/Sydney', '悉尼 UTC+10/+11'],
    ['Pacific/Auckland', '奥克兰 UTC+12/+13']
  ];

  // 语言预设：[值, 显示名, Accept-Language头, 语言列表]
  var LANGS = [
    ['en-US', 'English (United States)', 'en-US,en;q=0.9', ['en-US', 'en']],
    ['en-GB', 'English (United Kingdom)', 'en-GB,en;q=0.9', ['en-GB', 'en']],
    ['en-CA', 'English (Canada)', 'en-CA,en;q=0.9', ['en-CA', 'en']],
    ['en-AU', 'English (Australia)', 'en-AU,en;q=0.9', ['en-AU', 'en']],
    ['en-SG', 'English (Singapore)', 'en-SG,en;q=0.9', ['en-SG', 'en']],
    ['ja-JP', '日本語', 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7', ['ja-JP', 'ja']],
    ['ko-KR', '한국어', 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7', ['ko-KR', 'ko']],
    ['zh-CN', '简体中文', 'zh-CN,zh;q=0.9,en;q=0.8', ['zh-CN', 'zh']],
    ['zh-TW', '繁體中文（台灣）', 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7', ['zh-TW', 'zh']],
    ['zh-HK', '繁體中文（香港）', 'zh-HK,zh;q=0.9,en-US;q=0.8,en;q=0.7', ['zh-HK', 'zh']],
    ['de-DE', 'Deutsch', 'de-DE,de;q=0.9,en;q=0.8', ['de-DE', 'de']],
    ['fr-FR', 'Français', 'fr-FR,fr;q=0.9,en;q=0.8', ['fr-FR', 'fr']],
    ['es-ES', 'Español (España)', 'es-ES,es;q=0.9,en;q=0.8', ['es-ES', 'es']],
    ['es-MX', 'Español (México)', 'es-MX,es;q=0.9,en;q=0.8', ['es-MX', 'es']],
    ['ru-RU', 'Русский', 'ru-RU,ru;q=0.9,en;q=0.8', ['ru-RU', 'ru']],
    ['pt-BR', 'Português (Brasil)', 'pt-BR,pt;q=0.9,en;q=0.8', ['pt-BR', 'pt']],
    ['it-IT', 'Italiano', 'it-IT,it;q=0.9,en;q=0.8', ['it-IT', 'it']],
    ['nl-NL', 'Nederlands', 'nl-NL,nl;q=0.9,en;q=0.8', ['nl-NL', 'nl']],
    ['th-TH', 'ไทย', 'th-TH,th;q=0.9,en;q=0.8', ['th-TH', 'th']],
    ['vi-VN', 'Tiếng Việt', 'vi-VN,vi;q=0.9,en;q=0.8', ['vi-VN', 'vi']],
    ['id-ID', 'Bahasa Indonesia', 'id-ID,id;q=0.9,en;q=0.8', ['id-ID', 'id']],
    ['ms-MY', 'Bahasa Melayu', 'ms-MY,ms;q=0.9,en;q=0.8', ['ms-MY', 'ms']],
    ['tr-TR', 'Türkçe', 'tr-TR,tr;q=0.9,en;q=0.8', ['tr-TR', 'tr']],
    ['ar-SA', 'العربية', 'ar-SA,ar;q=0.9,en;q=0.8', ['ar-SA', 'ar']]
  ];

  // 国家代码 -> 语言值（IP 自动匹配用）
  var COUNTRY_LANG = {
    US: 'en-US', GB: 'en-GB', CA: 'en-CA', AU: 'en-AU', SG: 'en-SG',
    JP: 'ja-JP', KR: 'ko-KR', CN: 'zh-CN', TW: 'zh-TW', HK: 'zh-HK',
    DE: 'de-DE', FR: 'fr-FR', ES: 'es-ES', MX: 'es-MX', RU: 'ru-RU',
    BR: 'pt-BR', PT: 'pt-BR', IT: 'it-IT', NL: 'nl-NL', TH: 'th-TH',
    VN: 'vi-VN', ID: 'id-ID', MY: 'ms-MY', TR: 'tr-TR', SA: 'ar-SA',
    AE: 'ar-SA', PH: 'en-US', IN: 'en-US', IE: 'en-GB', NZ: 'en-AU',
    PL: 'en-US', CZ: 'en-US', SE: 'en-US', NO: 'en-US', DK: 'en-US',
    FI: 'en-US', IL: 'en-US', GR: 'en-US', HU: 'en-US', RO: 'en-US',
    UA: 'ru-RU', ZA: 'en-GB', EG: 'ar-SA', NG: 'en-GB', KE: 'en-GB',
    AR: 'es-ES', CL: 'es-ES', CO: 'es-ES', PE: 'es-ES'
  };

  var DEFAULTS = {
    mode: 'split',
    webrtcMode: 'spoof',
    tz: 'America/Los_Angeles',
    lang: 'en-US',
    langList: ['en-US', 'en'],
    geoLat: 34.0522,
    geoLng: -118.2437
  };

  var $ = function (id) { return document.getElementById(id); };

  function fillSelects() {
    var tzSel = $('tz');
    TIMEZONES.forEach(function (t) { tzSel.add(new Option(t[1], t[0])); });
    var langSel = $('lang');
    LANGS.forEach(function (l) { langSel.add(new Option(l[1], l[0])); });
  }

  /** 存储里可能出现预设外的时区/语言：先补 option 再赋值，避免 select.value 变成空串。 */
  function ensureOption(sel, value) {
    if (!value) return;
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value === value) return;
    }
    sel.add(new Option(value, value));
  }

  function langMeta(langVal) {
    for (var i = 0; i < LANGS.length; i++) {
      if (LANGS[i][0] === langVal) return { header: LANGS[i][2], list: LANGS[i][3] };
    }
    var base = langVal.split('-')[0];
    return { header: langVal + ',' + base + ';q=0.9,en;q=0.8', list: [langVal, base] };
  }

  var fields = ['mode', 'webrtcMode', 'tz', 'lang', 'geoLat', 'geoLng'];
  var loaded = false;
  var pendingMatch = null;

  function lockForm(locked) {
    fields.forEach(function (id) { $(id).disabled = locked; });
    $('saveBtn').disabled = $('autoBtn').disabled = locked;
  }

  // lastError 仅在 Chrome 回调内有效；同步抛错也交给同一阶段处理。
  function chromeCall(start) {
    return new Promise(function (resolve, reject) {
      start(function (value) {
        if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
        else resolve(value);
      });
    });
  }

  async function load() {
    lockForm(true);
    setStatus('正在读取设置…');
    try {
      var cfg = await chromeCall(function (cb) { chrome.storage.local.get(null, cb); });
      if (!cfg || typeof cfg !== 'object') throw new Error('invalid settings');
      $('webrtcMode').value = cfg.webrtcMode || DEFAULTS.webrtcMode;
      $('mode').value = cfg.mode || DEFAULTS.mode;
      updateScopeUI();
      var tz = cfg.tz || DEFAULTS.tz;
      ensureOption($('tz'), tz);
      $('tz').value = tz;
      var lang = cfg.lang || DEFAULTS.lang;
      ensureOption($('lang'), lang);
      $('lang').value = lang;
      $('geoLat').value = cfg.geoLat !== undefined ? cfg.geoLat : DEFAULTS.geoLat;
      $('geoLng').value = cfg.geoLng !== undefined ? cfg.geoLng : DEFAULTS.geoLng;
      loaded = true;
      $('saveBtn').textContent = '保存设置';
      lockForm(false);
      setStatus('');
    } catch (e) {
      setStatus('读取设置失败，请重试', true);
      $('saveBtn').textContent = '重新读取设置';
      $('saveBtn').disabled = false;
    }
  }

  function setStatus(msg, isErr) {
    var el = $('status');
    el.textContent = msg;
    el.className = 'status' + (isErr ? ' err' : '');
  }

  async function reloadActiveTab() {
    var tabs = await chromeCall(function (cb) {
      chrome.tabs.query({ active: true, currentWindow: true }, cb);
    });
    var tab = tabs && tabs[0];
    if (!tab || !Number.isInteger(tab.id) || tab.id < 0) throw new Error('no active tab');
    if (!/^https?:/.test(tab.url)) return false;
    await chromeCall(function (cb) { chrome.tabs.reload(tab.id, cb); });
    return true;
  }

  async function persist(cfg, msg) {
    lockForm(true);
    setStatus('正在保存…');
    var failure = '设置未保存，请重试';
    try {
      await chromeCall(function (cb) { chrome.storage.local.set(cfg, cb); });
      failure = '设置已保存但未应用，请重试';
      setStatus('已保存，正在应用…');
      var result = await chromeCall(function (cb) {
        chrome.runtime.sendMessage({ type: 'wds-apply', cfg: cfg }, cb);
      });
      if (!result || result.ok !== true) throw new Error('apply failed');
      failure = '设置已应用但页面未刷新，请重试';
      var refreshed = await reloadActiveTab();
      setStatus((msg || '已保存并应用') + (refreshed ? '，页面已刷新' : '，当前页无需刷新'));
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, 500);
    } catch (e) {
      lockForm(false);
      setStatus(failure, true);
    }
  }

  function validTimeZone(tz) {
    if (typeof tz !== 'string' || !tz) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return true;
    } catch (e) { return false; }
  }

  function coordinate(value, limit) {
    if (typeof value === 'string' && value.trim()) value = Number(value);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
  }

  function updateScopeUI() {
    var isGlobal = $('mode').value === 'global';
    $('modeBadge').className = isGlobal ? 'mode-pill is-global' : 'mode-pill';
    $('modeBadgeText').textContent = isGlobal ? '全局伪装中' : '智能分流中';
    $('rtcLabel').textContent = isGlobal ? 'WebRTC 模式（所有网站）' : 'WebRTC 模式（仅国外站）';
    $('tzLabel').textContent = isGlobal ? '时区（所有网站）' : '时区（国外站）';
    $('langLabel').textContent = isGlobal ? '语言（所有网站）' : '语言（国外站）';
    $('scopeHint').textContent = isGlobal
      ? '所有网站（包括百度等国内站）都会使用下方配置。'
      : '百度等国内站保持真实环境；下方配置只用于国外站。';
    $('rtcHint').textContent = isGlobal
      ? '所有网站（含国内站）使用上方所选 WebRTC 模式。'
      : '国内站与内网保持真实 WebRTC，通话正常。';
  }

  function save(msg) {
    if ($('saveBtn').disabled) return;
    if (!loaded) return load();
    cancelMatch();
    var langVal = $('lang').value;
    if (!langVal) {
      setStatus('请选择语言', true);
      return false;
    }
    var tz = $('tz').value;
    if (!validTimeZone(tz)) {
      setStatus('请选择有效时区', true);
      return false;
    }
    var lat = coordinate($('geoLat').value, 90);
    var lng = coordinate($('geoLng').value, 180);
    if (lat === null) {
      setStatus('纬度需在 -90 ~ 90 之间', true);
      return false;
    }
    if (lng === null) {
      setStatus('经度需在 -180 ~ 180 之间', true);
      return false;
    }
    var meta = langMeta(langVal);
    return persist({
      mode: $('mode').value,
      webrtcMode: $('webrtcMode').value,
      tz: tz,
      lang: langVal,
      langList: meta.list,
      langHeader: meta.header,
      geoLat: lat,
      geoLng: lng
    }, msg);
  }

  function geoResult(ip, cc, tz, lat, lng, city) {
    lat = coordinate(lat, 90);
    lng = coordinate(lng, 180);
    if (!validTimeZone(tz) || lat === null || lng === null) return null;
    return { ip: ip, cc: cc, tz: tz, lat: lat, lng: lng, city: city };
  }

  // 每个来源单独校验，不用表单旧值补全残缺结果。
  async function lookup(backup) {
    var url = backup
      ? 'http://ip-api.com/json/?fields=status,countryCode,timezone,lat,lon,query,city'
      : 'https://ipwho.is/';
    try {
      var response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) return null;
      var data = await response.json();
      if (!data) return null;
      if (backup) {
        if (data.status !== 'success') return null;
        return geoResult(data.query, data.countryCode, data.timezone, data.lat, data.lon, data.city);
      }
      if (data.success === false) return null;
      return geoResult(data.ip, data.country_code, data.timezone && data.timezone.id,
        data.latitude, data.longitude, data.city);
    } catch (e) { return null; }
  }

  function cancelMatch() {
    if (!pendingMatch) return;
    pendingMatch = null;
    $('autoBtn').disabled = false;
    setStatus('已取消自动匹配');
  }

  async function autoMatch() {
    var btn = $('autoBtn');
    if (btn.disabled) return;
    btn.disabled = true;
    var request = pendingMatch = {};
    setStatus('正在识别出口 IP…');
    var geo = await lookup(false);
    if (request !== pendingMatch) return;
    if (!geo) geo = await lookup(true);
    if (request !== pendingMatch) return;
    pendingMatch = null;
    btn.disabled = false;
    if (!geo) {
      setStatus('识别失败，请手动填写或重试', true);
      return;
    }
    $('ipVal').textContent = [geo.ip, geo.city, geo.cc].filter(Boolean).join(' · ');
    ensureOption($('tz'), geo.tz);
    $('tz').value = geo.tz;
    $('geoLat').value = geo.lat;
    $('geoLng').value = geo.lng;

    var lang = Object.hasOwn(COUNTRY_LANG, geo.cc) ? COUNTRY_LANG[geo.cc] : '';
    $('lang').value = lang;
    if (!lang) {
      setStatus('已匹配时区/坐标，但该国家语言未内置，请手动选择语言后保存', true);
      return;
    }
    return save('已按代理出口匹配并应用（' + ($('mode').value === 'global' ? '所有网站配置' : '国外站配置') + '）');
  }

  // 事件绑定
  document.addEventListener('DOMContentLoaded', function () {
    fillSelects();
    updateScopeUI();
    fields.forEach(function (id) {
      $(id).addEventListener('input', cancelMatch);
      $(id).addEventListener('change', cancelMatch);
    });
    $('mode').addEventListener('change', updateScopeUI);
    $('saveBtn').addEventListener('click', function () { return save(); });
    $('autoBtn').addEventListener('click', autoMatch);
    $('testBtn').addEventListener('click', function () {
      chrome.tabs.create({ url: 'https://ipip.la/disguise.html' });
    });
    return load();
  });
})();
