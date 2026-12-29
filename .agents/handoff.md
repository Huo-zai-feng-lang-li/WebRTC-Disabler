# 最新接续状态 (2026-12-29 · v3.13)

## 核心进展
- **WebRTC Disabler v3.14 已提交并推送**，目录 `D:\Desktop\Super-File\浏览器扩展\WebRTC-Disabler\`。
已修复功能审计的 13 项问题，并追加修复配置读取失败时 WebRTC 模式误回退的问题。
- 最终验证：Node 离线回归 119/119；独立 Chrome 159 扩展态 E2E 80/80；额外异常矩阵 168/168。

## 当前未提交改动（v3.14 界面提示）
- 弹窗将“按 IP 自动匹配”改为“按代理出口匹配”，新增 `?` 悬停提示；时区/语言/WebRTC 标签和范围说明随智能分流/全局伪装动态切换。
- manifest/README/CHANGELOG/E2E 版本同步为 3.14；离线测试 120/120，独立 Chrome E2E 80/80，弹窗截图检查排版正常。此改动已提交并推送。

## v3.13 修复（本次）
- WebRTC 三档模式按注册文件和真实异步配置生效，原生构造器及已有别名恢复；新增 `rtc-off.js`、`rtc-disable.js`。
- 后台串行同步 + `wds-apply` 确认；弹窗等脚本与请求头都应用完成后再刷新，各阶段失败提示并可重试。
- 自动匹配校验有效时区与双坐标、手动操作优先；本地 IPv6、夏令时、Date、Intl.Collator、Worker 基址、定位超时均已修复。
- `boot.js` 读取 storage 失败或同步抛错时不再发送空配置，保留已注册模式，清理 boot 临时监听与定时器；spoof 原配置监听保留。
- `tests/e2e_chrome.js` 支持 `WDS_E2E_HTTP_PORT` / `WDS_E2E_DEBUG_PORT` 覆盖默认端口。

## v3.12 修复（历史）
- **品牌站只伪装请求头、不伪装 JS**：11 个域名同时在 `domains.js` 的 CN 与 FOREIGN 名单里（`alibaba.com`/`aliexpress.com`/`wechat.com`/`xiaomi.com`/`huawei.com`/`oppo.com`/`vivo.com`/`oneplus.com`/`realme.com`/`meizu.com`/`tiktok.com`）。
- 根因：DNR 与 `spoof.js#pageIsChina()` 都是 FOREIGN 优先，但 `background.js#isDomesticHost()` 只查 CN → `wds-gate` 回 `{spoof:false}` → `boot.js` 不建通道 → 页面停留在 DEFAULTS/真实环境 → 「请求头 ja-JP / JS 时区真实」矛盾指纹。
- 修复：`background.js` 第 182 行前加 `if (FOREIGN.some(...)) return false;`，与 `pageIsChina()` 顺序对齐。
- 影响面：仅 split 模式下上述 11 个站；其余场景零变化。

## v3.11 架构（当前基线，勿回退）
- **注入**：`chrome.scripting.registerContentScripts` 两段
  - MAIN：`domains.js → mode-split.js|mode-global.js → spoof.js`（文件顺序即执行顺序，读完即删全局）
  - ISOLATED：`boot.js`
  - 公共：`runAt: document_start`、`allFrames`、`matchOriginAsFallback: true`、`persistAcrossSessions`、排除 4 个 CF 挑战域名
- **配置通道**：`boot.js` 先发 `wds-gate` 问后台 → 需要时读 storage + `fetch` 两源码 → `postMessage` 带一次性令牌 → `spoof.js` 校验令牌、应用后立即注销监听。令牌经 DOM 属性 `data-wds-k` rendezvous，页面脚本执行前已被删除。
- **名单单一来源**：`domains.js` 写入 `__WDS_LISTS`，background 用 `importScripts` 读，页面注入也读同一份。
- **模式开关**：`mode-global.js`/`mode-split.js` 各 5 行写 `__WDS_MODE`（`registerContentScripts` 只接受文件、不接受内联代码）。
- **硬约束**：`minimum_chrome_version: 119`（`matchOriginAsFallback` 依赖）；新增 `scripting` 权限；`web_accessible_resources` 声明 `domains.js`/`spoof.js`（配置不在其中，不泄露用户选择）。

## 验证状态
| 测试 | 结果 | 备注 |
|---|---|---|
| `tests/spoof_regression.test.js` | 31/31 | 页面基础行为、日期及 RTC 回归 |
| `tests/compatibility.test.js` | 19/19 | 日期、排序、定位、Worker |
| `tests/rtc_bridge.test.js` | 39/39 | 注册、异步配置、RTC、IPv6、读取失败矩阵 |
| `tests/background.test.js` | 13/13 | 同步、失败、并发 |
| `tests/popup.test.js` | 17/17 | 保存、刷新、自动匹配、异常 |
| `tests/e2e_chrome.js` | 80/80 | 独立 Chrome 159，临时 profile，CDP loadUnpacked 加载 3.13 |
| 额外异常矩阵 | 168/168 | 两种注入顺序 × 范围 × 三档 × 存储异常/成功 |

运行：
```powershell
node tests/spoof_regression.test.js
node tests/compatibility.test.js
node tests/rtc_bridge.test.js
node tests/background.test.js
node tests/popup.test.js
node tests/e2e_chrome.js    # 需本机 Chrome；默认 8765/9333 可被环境变量覆盖
```

## 已知窗口 / 限制
- **配置到达前的时间窗口**：`sendMessage → storage → 2×fetch → postMessage` 链路不是注释里写的 `<1ms`。慢机器 + 大页面上，首帧理论可能被网站抓到 DEFAULTS（洛杉矶/en-US）或真实值。E2E headless 未复现。**未修复，属设计取舍**。
- **未收录的国内 .com**：split 下按国外处理（`.cn` 全自动覆盖，WebRTC 仍保护）。要补只改 `domains.js` 一处，重载扩展即可（v3.11 起不再需要改三处）。
- **popup 自动匹配**：国家语言未内置时只填字段不落盘，用户需手动选语言再保存（README 已说明）。
- **CF 挑战域名**：4 个 `challenges.*` 域名不注入，避免破坏 Turnstile。
- **Function.prototype.toString 深层探测**：显式 `Function.prototype.toString.call(fn)` 仍可绕过方法级伪装，再深入需代理全局 `Function.toString`，风险大于收益，不做。

## 环境与背景
- 代理：点点加速器 dotsvpn，本地 HTTP 代理 `127.0.0.1:51081`（不支持 UDP、自动国内外分流）。
- 用户网络：真实 IPv4 新疆移动 AS9808；WLAN 的 IPv6 已于 2026-10-09 禁用（恢复命令见旧版 handoff 历史）。
- 系统：Windows，pwsh 7，用户简体中文，人在中国（系统真实时区 Asia/Shanghai UTC+8）。
- 本地开发扩展，改代码后在 `chrome://extensions` 点刷新即生效，不维护 zip 交付包。
- 检测页：`https://ipip.la/disguise.html`（综合）、`https://ipip.la/webrtc.html`（专项）。
- Git 历史：`5492cbe`(docs) → `dbcc629`(fix v3.11 全链路) → `5c7b3ec`(v3.10 CF)。

## 待办
- [ ] 如需：推送 v3.13 / 打 tag（本地已提交，确认后再操作）
- [ ] 如需分发：打包 zip（v3.11 起用户未再要求，确认后再做）
- [ ] 若某国内 .com 站仍显示英文/国外时区：只改 `domains.js` 的 CN 名单 → 重载扩展 → 强刷验证
- [ ] 慢网络下「配置到达前窗口」若被证实可观测，需考虑同步注入初始配置（当前未做）
