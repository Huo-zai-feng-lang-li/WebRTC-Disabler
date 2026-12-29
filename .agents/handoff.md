# 最新接续状态 (2026-12-29 · v3.15)

## 核心进展
- **v3.13、v3.14 与 v3.15 视觉重构均已提交并随当前分支推送**。
- 功能基线：13 项审计问题 + 配置读取失败回退均已修复（单测基线 + Chrome E2E 验证通过）。

## v3.15 视觉重构（本次）
- 新增 `DESIGN.md`，弹窗改为 360px 宽“深海安全控制台”：实时模式胶囊、应用范围主卡片、深色辉光胶囊按钮、SVG 下拉箭头、键盘/鼠标双可达问号气泡。
- 时区与语言并排（短标签显示完整），时区标签/语言标签/WebRTC 标签随智能分流与全局伪装切换；时区选项精简为“城市 + UTC 偏移”。
- 版本升 3.15（manifest/README/CHANGELOG/E2E/源码头注释同步）。
- 验证：Node 离线 120/120，独立 Chrome E2E 80/80；主体高 539px（错误态 561px），对比度 6.77–16.66:1，360/390 无溢出，减少动态、键盘焦点、关 JS 静态可见、控制台 0 错误均通过。截图在本地 `.tmp_qwen/research/`（已加入 `.gitignore`，不推送）。
- 版本 3.15 已提交并推送至 `origin/main`。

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
