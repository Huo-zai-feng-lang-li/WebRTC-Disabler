# WebRTC Disabler 3.12｜功能审计与验收清单

2026-12-29 · 审查对象：[manifest.json:1–18](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/manifest.json#L1-L18>) 声明的工作区版本。按一位用户、多标签页、偶尔切换模式和自动匹配的正常用法检查。

## 修复验收｜2026-12-29 · v3.13

**功能审计的 13 项及后续新增的配置读取失败问题均已在工作区修复。** 正式版本号同步为 **3.13**。

| 编号 | 修复后的验收结果 | 当前实现 |
|---|---|---|
| #1 | 三档在脚本启动时按注册模式生效；分流/全局 18 组组合通过，原生引用、别名、异步切换均覆盖。 | [background.js:111](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L111>)、[spoof.js:650](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L650>) |
| #2、#3 | 写入 → 后台主脚本 → 启动桥 → 请求头 → 确认 → 刷新顺序通过；失败不刷新、不报成功，允许重试。 | [popup.js:174](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L174>)、[background.js:146](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L146>) |
| #4 | 未协商时不宣告打开，关闭通道或连接后保持关闭。 | [spoof.js:838](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L838>) |
| #5 | 省略 `new` 的 `Intl.Collator()` 排序调用恢复正常。 | [spoof.js:493](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L493>) |
| #6、#7 | 每个自动匹配来源独立校验，旧配置非法时区有回退，迟到响应不覆盖手动修改。 | [popup.js:248](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L248>)、[spoof.js:47](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L47>) |
| #8 | 本地与非本地 IPv6 五组后台、请求头、页面判定一致。 | [spoof.js:109](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L109>) |
| #9、#10 | 夏令时跳变、纯年月日期、显式缺值与日期子类原型用例通过。 | [spoof.js:293](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L293>)、[spoof.js:353](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L353>)、[spoof.js:447](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L447>) |
| #11、#12 | 带文档基础路径的 Worker 实际加载通过；定位超时、成功、取消由合成计时器验证。 | [spoof.js:893](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L893>)、[spoof.js:542](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L542>) |
| #13 | 同一时间戳、独立环境计算预期值；一月/七月浏览器断言函数共 38 项合成断言通过。 | [e2e_chrome.js:126](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/e2e_chrome.js#L126>) |
| #14（后续） | 配置读取返回 `lastError`、`undefined`/`{}` 或同步抛错时保留已注册模式，不发送空配置；boot 临时监听和定时器清理，spoof 原配置监听保留。 | [boot.js:84](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/boot.js#L84>) |

### 测试与启用

- **Node 离线回归：119/119** —— 页面基础 31、兼容性 19、异步桥 39、后台 13、弹窗 17；16 个 JavaScript 文件语法检查通过。
- **独立 Chrome 159 扩展态 E2E：80/80** —— 使用临时 profile、回环测试服务和 CDP `Extensions.loadUnpacked` 加载版本 3.13；验证扩展加载、国外/国内/本地分流、品牌站、特殊帧、Worker、RTC 表面、定位、请求头及 global 热切换/还原。运行端口 10964/10965，测试结束已清理临时 Chrome 进程与 profile。
- **异常矩阵：168/168** —— 独立复核两种注入顺序、两种范围、三档 RTC、源码读取成功/失败及 7 种存储返回；120 个异常保留注册模式，48 个成功对照正常切换或空对象回默认。
- 此前 Chrome 隔离页 28 项布尔断言及 4 个弹窗联动场景通过。
- 启用方法：在 `chrome://extensions` 重新加载 WebRTC Disabler，确认版本显示 **3.13**，再刷新已打开的网页。无需卸载、重装或重新配置。
- 验证边界：没有操作日常浏览器已安装扩展的配置；没有真实通话、真实 IP 泄露或网络抓包测试。`cdp-bridge` MCP 因 `TMWebDriver master未运行` 不可用，最终浏览器验收由独立 Chrome 的 CDP 进程直接完成。

---
---

**以下是修复前的审计快照。** 原始行号、状态和测试计数对应当时的源码，当前状态以上方验收表为准。

## 1. 修复前结论：暂不建议发布

**优先修 #1，再一起修 #2、#3。** 当前界面可以保存模式，但新页面不一定执行对应的 WebRTC 行为。写入存储、更新后台规则和刷新网页是三个不同的完成点，现在弹窗只等第一个的回调。

- 起点：[popup.html:24–42](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.html#L24-L42>) → [popup.js:153–186](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L153-L186>)。后台入口：[background.js:195–211](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L195-L211>)。页面执行：[boot.js:75–105](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/boot.js#L75-L105>) → [spoof.js:157–179](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L157-L179>) → [spoof.js:898–904](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L898-L904>)。最后一处是启动时调用，不是配置回调。
- 审查前暂存区、工作区均无差异，也无未跟踪文件。检查了清单、运行脚本、弹窗、说明和测试；新增本报告，不改产品代码、配置或测试。
- 已执行：页面 31/31、后台 8/8、弹窗 5/5。另做 Chrome CDP 对照及 Node 内存复现；额外复现不计入 44 项通过数。
- 浏览器只在专用示例页和临时回环对照页运行断言；没有切换已安装扩展的配置，没有调用真实定位或建立通话。未独立确认浏览器安装包与工作区逐字一致。

## 2. 浏览器对照结果

相同 Chrome、相同断言。示例页为 [Example Domain](https://example.com/)，对照页是仅本次运行的回环地址静态页。下列差异也能从本地源码解释。

| 断言 | 示例页 | 本地对照页 |
|---|---|---|
| 创建数据通道后立刻关闭，约 180ms 后复查 | `closed → open`，抛 `Illegal invocation` | `closing → closed`，无异常 |
| `Intl.Collator("en-US").compare` 不加 `new` | `TypeError` | 可调用 |
| `class Day extends Date {}`，`new Day(2026,0,5) instanceof Day` | 否 | 是 |
| `new Date(2026, 0, undefined)` 是无效日期 | 否 | 是 |
| 解析 `2026` 和 `2026-07` 是否为相应 UTC 起点 | 两者都否 | 两者都是 |
| 解析 `2026-07-01` 是否为相应 UTC 起点 | 是 | 是 |

数据通道试验使用空服务器列表，未发起协商。这里测试的是网页接口是否正常，不是网络层的 IP 泄露测试。

## 3. 按修复顺序列出的证据与验收条件

### 1 🔴 「关闭」「彻底禁用」收到配置后仍是默认模式｜离线集成，10/10

- **根因**：[spoof.js:22–26](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L22-L26>) 先设默认模式，[spoof.js:902](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L902>) 仅启动时调用 `applyRtc()`。[spoof.js:158–171](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L158-L171>) 收到异步配置只更新数据和日期缓存，没有切换 RTC。[spoof.js:636–643](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L636-L643>) 的 `off` 直接返回，也不会恢复已经替换的构造器。
- **复现**：用实际后台、模式文件、页面脚本和启动桥，模拟浏览器存储、消息队列，不预填 `CFG`。分流下的示例域名和全局下的 `.cn` 域名分别跑三档。语言均按配置更新，但两组的 `off`、`disable` 都仍指向默认包装器，4/6 组合不符。不是只在启动的几毫秒内出错。
- **影响**：选关闭仍可能无法通话；选彻底禁用后页面仍认为有接口。没有证据表明因此发出了真实网络流量。
- **修复与验收**：让初始化和配置生效走同一条可重复执行的模式切换逻辑，关闭要恢复原生构造器及已有别名，禁用要让接口不可用。避免重复包装。若要求页面最早的脚本也能读到正确模式，应在注册阶段就选好初始模式；后改全局引用不改变早已创建的实例。
- **单测漏因**：[spoof_regression.test.js:357–362](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/spoof_regression.test.js#L357-L362>) 先塞好配置，`off` 只断言是函数，没比较原生引用。补上述异步 2×3 组合，检查配置送达后的实际构造器。

### 2 🔴 保存后刷新早于规则更新｜离线联动，10/10

- **证据**：[popup.js:133–151](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L133-L151>) 写完即刷新；[background.js:142–174](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L142-L174>) 和 [background.js:207–211](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L207-L211>) 另行排队同步。人为延迟脚本注册，实际顺序为：写入 → 主脚本开始更新 → **刷新** → 主脚本完成 → 启动桥完成 → 请求头规则完成。
- **影响与修复**：分流切全局，第一次自动刷新可能使用旧范围或旧请求头，真实发生率未测。让后台返回对应配置已应用或失败的结果，再决定刷新。测试用可释放的延迟控制顺序，不要靠增加等待毫秒数。[e2e_chrome.js:245–250](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/e2e_chrome.js#L245-L250>) 直接改存储后固定等 400ms，绕过了真实弹窗流程。

### 3 🔴 写入失败仍提示成功，应用失败也没有反馈｜离线故障模拟，10/10

- **证据**：[popup.js:111–125](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L111-L125>)、[popup.js:143–151](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L143-L151>) 未区分存储错误。模拟写失败，写入 0 次、刷新 1 次，界面仍显示“已保存，页面已刷新”，并安排关闭。[background.js:142–153](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L142-L153>) 将同步异常仅写到日志。
- **影响与修复**：用户可能把旧配置误以为已生效。读失败禁止覆盖，写失败保留输入；区分“未保存”“已保存但未应用”“已应用但未刷新”。后台返回失败并允许重试。内置页按设计不刷新，不应显示已刷新。

### 4 🔴 数据通道关闭后重新打开、异步抛错｜CDP 实测，10/10

- **证据**：[spoof.js:680–683](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L680-L683>) 调 `fn()`，[spoof.js:818–834](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L818-L834>) 却在普通回调中用 `this` 指代原连接，导致状态查找报错。通道关闭也没有取消延迟打开动作。未关闭时同样报错，`onopen` 没有执行。
- **影响与修复**：网页可能卡在连接中或读到错误的打开状态。保留所属连接引用，关闭时取消任务或检查关闭态；未建立连接时不要宣告已打开。验收覆盖立即关闭、正常等待、关闭整个连接，均不得抛异步异常。

### 5 🔴 正常的列表排序调用抛错｜CDP 与离线，10/10

- **证据**：[spoof.js:461–471](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L461-L471>)、[spoof.js:486–495](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L486-L495>) 未允许 `Intl.Collator` 不带 `new` 调用。原生 `Intl.Collator("en", {numeric:true})` 可以排序，受影响页面直接抛 `TypeError`，列表渲染可能中断。
- **修复与验收**：将 `Collator` 纳入允许直接调用的范围。补 [spoof_regression.test.js:253–261](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/spoof_regression.test.js#L253-L261>)，带和不带 `new` 都要把 `file2` 排在 `file10` 前。

### 6 🟡 自动匹配混用新旧数据，接受无效时区｜离线模拟，10/10

- **证据**：[popup.js:154–175](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L154-L175>) 只检查时区非空；[popup.js:190–239](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L190-L239>) 逐项改表单后保存。合成响应只给日本国家码与纬度，最终保存日语、旧的阿姆斯特丹时区和旧经度。传入 `Etc/Unknown` 也能保存，随后 [spoof.js:466–471](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L466-L471>) 创建日期格式化器抛 `RangeError`。
- **修复与验收**：在改表单前校验本次结果的时区、经纬度完整性与范围；无效则换备用来源或提示手动确认。保存前用原生 `Intl.DateTimeFormat` 验证时区，保留有效的预设外时区。失败不得改写旧值。

### 7 🟡 自动匹配晚返回可覆盖手动保存｜离线模拟，10/10

- **证据**：[popup.js:190–218](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L190-L218>) 仅禁用自动匹配按钮，[popup.js:221–246](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/popup.js#L221-L246>) 回包自动保存。挂起匹配、手动保存巴黎，再让东京结果在弹窗关闭前到达，记录到两次写入、两次刷新，最终为东京。
- **修复与验收**：手动编辑或提交时使旧请求失效；初始化、提交期间禁止重复提交。相同操作序列只允许最终手动选择生效一次。

### 8 🟡 本地 IPv6 被错误处理｜离线联动，10/10

- **证据**：[background.js:79–81](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L79-L81>)、[background.js:183–186](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/background.js#L183-L186>) 与 [spoof.js:104–111](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L104-L111>) 对链路本地 IPv6 判断不一致。`[fe80::1]`、`[febf::1]` 后台判本地，页面却替换 RTC；`[fd00::1]` 和 `localhost` 对照正常。
- **影响与修复**：内网设备上的音视频可能异常。页面正则在 `fe[89ab]` 后额外要求两位，首段被误算为五位。修正为再匹配一位；用同组地址同时断言后台、请求头规则和页面实际行为。

### 9 🟡 夏令时切换边界算错｜离线，9/10

- **证据**：[spoof.js:282–289](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L282-L289>) 只按偏移修正一次。洛杉矶 2026-03-08 02:30 不存在，应顺延为 03:30，实际为 01:30；巴黎 2026-10-25 02:30 重复出现，应取 00:30Z，实际为 01:30Z。
- **影响与修复**：预约时刻可能出错。集中处理本地时间到时间戳的转换，回读匹配两个候选值；重复选较早的，缺失按跳变幅度顺延。构造、解析、设置时间都要覆盖切换日。

### 10 🟡 日期构造与解析偏离原生行为｜CDP 与离线，10/10

- **证据**：[spoof.js:339–350](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L339-L350>) 只识别完整年月日为纯日期；[spoof.js:432–446](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L432-L446>) 总是返回普通日期对象，还把明确传入的 `undefined` 当作省略参数。详见上方对照表。
- **影响与修复**：月份筛选可能偏移，日期子类方法会丢失，缺少日期的表单可能被当成有效。保持原生纯日期解析，按参数个数区分缺失和显式值，构造时保留子类原型。

### 11 🟡 设置了网页基础路径时 Worker 地址错误｜离线，9/10

- **证据**：[spoof.js:879–889](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L879-L889>) 用页面地址而非文档基础地址解析相对路径。页面 `/app/index.html` 设置 `<base href="/static/">`，创建 `worker.js`，生成的入口是 `/app/worker.js` 而非 `/static/worker.js`。验证到生成地址，没有发起实际下载。
- **影响与修复**：后台搜索、图像处理可能加载失败。文档环境按 `document.baseURI` 解析，其他环境保留合适的回退。补带 `<base>` 的相对路径测试。

### 12 🟡 定位选项的超时未被处理｜离线，9/10

- **证据**：[spoof.js:528–550](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/spoof.js#L528-L550>) 两个入口都只处理成功回调。无缓存且传入 `{maximumAge:0,timeout:0}` 时仍安排 100ms 后成功，网页的超时降级逻辑不会执行。
- **修复与验收**：处理超时和错误回调。校验超时后不再交付同一次成功回调，取消监听后不再回调。不需要读取真实定位。

### 13 🟡 回归测试在夏季可能误报｜断言函数复现，10/10

- **证据**：[e2e_chrome.js:125–145](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/e2e_chrome.js#L125-L145>)、[e2e_chrome.js:207–218](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/e2e_chrome.js#L207-L218>)、[e2e_chrome.js:331–336](<D:/Desktop/Super-File/浏览器扩展/WebRTC-Disabler/tests/e2e_chrome.js#L331-L336>) 把当前洛杉矶偏移固定为冬季 480 分钟。将正确的七月 420 分钟结果传给现有断言函数，主页面、两个帧和 Worker 共 4 项误报；这不是完整 E2E 的运行结果。
- **修复与验收**：以同一固定时间戳比较，或由独立的原生环境算出该时刻预期值。当前时间、固定冬夏样本、切换边界分开测。

## 4. 复核范围与下一步

| 维度 | 核查结果 |
|---|---|
| 架构契约 | #1、#8。配置的送达和实际应用分离；地址分类不一致。 |
| 端到端 | #1–#3。验证了模拟保存至页面行为的关键路径，没有实改浏览器选项。 |
| 错误和并发 | #2–#4、#6、#7。可控回调、失败与延迟均有复现。 |
| 性能与复杂度 | 已查常见调用路径，原有缓存用例通过。未做长时内存或高负载测试。 |
| 客户端与测试 | #4、#5、#9–#13。无独立后端服务或模型运行时。 |

**回归顺序**：先补真实启动顺序、写入失败和慢注册测试，确认旧实现失败；修复后运行三套单测，再在隔离浏览器中逐档切换并验证第一次刷新。避免在日常浏览环境中改动配置。

```text
node tests/spoof_regression.test.js
node tests/background.test.js
node tests/popup.test.js
```

**未测**：完整 80 项浏览器脚本、外部自动匹配服务、实际通话、网络发包与真实 IP 是否外泄。以上证据不足以判定网络泄露或证明不会泄露。

参考（2026-12-29 核对）：[Chrome 脚本注册接口](https://developer.chrome.com/docs/extensions/reference/api/scripting) · [MDN 日期与时区](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date) · [MDN 排序构造器](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Collator/Collator)。
