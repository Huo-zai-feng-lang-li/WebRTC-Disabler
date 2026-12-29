WebRTC Disabler v3.15  浏览器隐私防护扩展
=========================================

【功能】
1. WebRTC 防护（智能分流：国内/本地真实，国外按弹窗所选模式）
   - 智能分流下，国内网站和本地内网使用【真实 WebRTC】：视频/语音通话、
     屏幕共享正常（这些站本就直连，WebRTC 不会新增 IP 泄露）
   - 国外网站按弹窗所选模式（“WebRTC 模式”按应用范围生效；全局模式同样应用）：
     · 伪装（推荐）：接口显示正常但只返回 mDNS 虚拟地址，绝不向 STUN 发包
     · 彻底禁用：页面提示“不支持 WebRTC”，最严格但属少数派特征
     · 关闭：国外站也用原生（会泄露真实 IP，不推荐）
   - 全局伪装模式下，所有网站统一按所选模式（含国内站）
2. 应用范围两档（配合“国内外分流”代理）
   - 智能分流（推荐，默认）：国内网站（.cn/.中国 及 domains.js 中的国内域名）
     和本地内网（192.168/10/172.16-31/127/169.254、localhost、.local、
     裸主机名、私有 IPv6）保持你电脑真实的时区/语言/定位和原生 WebRTC；
     只有国外网站才按出口国伪装。
   - 全局伪装：所有网站统一使用下面的时区/语言/定位（不分国内外）
3. 时区伪装（自动夏令时）、语言伪装（navigator.language / 各 Intl 接口 /
   Accept-Language 请求头，分流模式下国内站自动发中文头）、地理定位伪装
4. 弹窗“按代理出口匹配”：按代理出口识别并填写国外站伪装值；标签与提示随应用范围切换，
   `?` 图标提供悬停说明。未内置语言时需手动选择并保存。
   匹配期间手动编辑或保存，以手动操作为准。
5. 保存后等后台确认脚本与请求头规则均已应用，再刷新当前网页并关闭弹窗。
   浏览器内置页不刷新；出错会保留弹窗并提示是读取、写入、应用还是刷新失败。
6. 弹窗内置“打开伪装检测页”按钮，直达 https://ipip.la/disguise.html
7. 自动排除 Cloudflare 人机验证域名（challenges.cloudflare.com 及其备用域），
   不向其验证 iframe 注入脚本，避免干扰网站的安全验证（v3.10 起）

【安装方法】
1. 打开 chrome://extensions/（豆包浏览器同样地址）
2. 右上角打开“开发者模式”
3. 点“加载未打包的扩展程序”，选择本文件夹（WebRTC-Disabler）
4. 看到 WebRTC Disabler 3.15 且无红色“错误”即成功（需 Chrome/Chromium 119+）
5. 点工具栏扩展图标打开设置面板

【日常使用（分流代理用户）】
- 应用范围保持“智能分流”即可，国内站自动真实、国外站自动伪装
- 开着代理时点一次“按代理出口匹配”，把“国外站伪装值”设成代理出口
  （如美国洛杉矶 / en-US）；之后开关代理一般不用再动
- 国内站永远读取你电脑真实环境，不会被改成美国，可放心访问百度/淘宝等
- 若你不用分流、希望所有网站都伪装成同一个身份，把应用范围改“全局伪装”
- 配置通道：后台注册两段内容脚本。MAIN world 依次执行域名名单、应用范围、
  可选的 WebRTC 模式文件和 `spoof.js`，因此页面初始化就使用已注册的模式。
  隔离世界的 `boot.js` 先向后台确认本页是否需要配置，再读取并传递配置。
  WebRTC 模式发生变化时更新对应接口，未变化时不重复包装。
  其他已打开的页面需手动刷新；已有的连接不会因修改设置而自动切换。
- 域名名单只有一份：domains.js。页面判定与请求头规则共用它；
  没收录的国内网站如需识别，只改 domains.js，然后重载扩展
  （不影响 WebRTC 防护，仅时区/语言暂按国外处理）
- 已知边界：`registerContentScripts` 不支持 `matchAboutBlank`（静态 manifest 字段），
  about:blank 帧由 `matchOriginAsFallback` 覆盖；Cloudflare 挑战域名不注入
- 已知窗口：时区、语言和坐标仍异步读取，配置送达前先用默认值。
  提前创建的 Worker 和模块 Worker 走原生实现。

【文件清单】
  manifest.json   扩展清单 v3.15（无静态 content_scripts，由后台动态注册；声明 WAR）
  domains.js      国内/国际品牌域名名单（唯一来源，同时供页面判定与后台）
  mode-split.js / mode-global.js  注册时选定分流模式
  rtc-off.js / rtc-disable.js     关闭或彻底禁用时注册；默认伪装模式不需要额外文件
  spoof.js        MAIN world 伪装引擎（名单/模式/配置读完即删）
  boot.js         隔离世界配置桥（storage → 一次性令牌 → spoof）
  background.js   注册两段脚本 + 串行同步 DNR 请求头 + 配置变化重注册
  popup.html/css/js  设置弹窗界面
  DESIGN.md       弹窗视觉令牌、组件状态与设计规范
  tests/          Node vm 离线回归（5 套）+ Chrome 扩展态 E2E
  icons/          摄像头+挂锁 单图标 16/48/128
  README.md       本文件

【验证】
  node tests/spoof_regression.test.js   # 31/31，页面基础行为
  node tests/compatibility.test.js      # 19/19，日期、排序、定位、Worker
  node tests/rtc_bridge.test.js         # 39/39，注册、异步配置、WebRTC、IPv6、读取失败
  node tests/background.test.js         # 13/13，同步、失败与并发
  node tests/popup.test.js              # 18/18，保存、刷新、自动匹配、范围提示
  node tests/e2e_chrome.js              # 80/80，需本机 Chrome；独立临时 profile
  默认 E2E 端口为 8765/9333；被占用或受限时可用 WDS_E2E_HTTP_PORT / WDS_E2E_DEBUG_PORT 覆盖。

【本扩展管不了的（需其他手段）】
- IPv6：分流代理下 IPv6 可能绕过代理直连，建议在无线网卡直接禁用 IPv6
  （立即生效、可恢复）；这也能消除“无法获取 IP 归属”提示
- 机房/数据中心 IP 扣分：只能换住宅 IP 代理
- DNS 泄露 / EXE 程序：在代理客户端开启 TUN/全局模式 + 远程 DNS，
  浏览器扩展只保护浏览器，EXE 需 TUN 全局接管；扩展本身不改 DNS
- 字体/Canvas/WebGL/音频指纹：硬件层检测本就 100% 正常，不建议改动
- 国外视频/语音通话网站（如 Google Meet、Zoom 网页版走代理时）：伪装模式下
  无法真正通话（HTTP 代理不转发 UDP，放开即泄露真实 IP），需要通话时把
  “WebRTC 模式”临时切“关闭”，或改用支持 UDP/TURN 的代理；国内会议网页版
  （腾讯会议/飞书/钉钉）在智能分流下走真实 WebRTC，可正常通话
