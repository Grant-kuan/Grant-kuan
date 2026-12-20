# 账单页 nvue 并行改造方案（.vue 保留 + 同名 .nvue）

> 目标：仅把账单流水页（`pages/bill/bill`）先做 App 端原生渲染试点，**保留现有 `.vue` 供 H5 / 小程序使用**，验证滑动切 Tab、下拉刷新、长列表滚动等交互在 nvue 下是否成立，再决定是否铺开第二批页面。
> 本文是改造前的方案与改动清单，不含已落地代码。

## 一、并行机制与路由规则

- 现状：`src/pages/bill/bill.vue` 一套代码三端共用，App 端由 WebView 渲染。
- 改造后：新增同名 `src/pages/bill/bill.nvue`。
- `pages.json` 路由 **不改动**（仍为 `pages/bill/bill`，不写后缀）。
- 同名优先级（官方规则）：**非 App 平台（H5/小程序）先用 `.vue`，忽略 `.nvue`；App 平台用 `.nvue`，忽略 `.vue`**。
- 回滚方式：直接删除 `bill.nvue`，App 端即回退 `.vue`，H5/小程序全程不受影响。

> 注意：nvue 页面不能依赖全局 `theme.css` 的 CSS 变量与受限选择器，样式需在 nvue 文件内自带（写死值）。

## 二、文件清单

| 操作 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `src/pages/bill/bill.nvue` | App 端原生渲染页面 |
| 新增（第二步） | `src/components/record-row/record-row.nvue` | 流水行共用组件，供 `category/detail` 复用 |
| 不改 | `src/pages/bill/bill.vue`、`bill.css` | H5/小程序继续使用，行为零变化 |
| 不改 | `pages.json`、后端、`utils/*` 工具层 | 路由与数据逻辑复用 |
| 待核验 | `components/nav-bar`、`empty`、`tab-bar` | 先在 nvue 页内复用，视觉降级则再出 nvue 精简版 |

## 三、脚本层（逻辑照搬，尽量不动）

nvue 直接复用现有工具与数据层，import 路径不变：

- 数据：`store`、`recordsOfMonth`、`groupRecordsByDay`、`monthIncome/Expense/Balance`、`selectMonth`、`deleteRecord`、`importBills`、`refreshFromCloud`
- 格式化：`money`、`monthLabel`、`dateLabelWithWeek`、`currentMonth`
- 系统：`safeAreaBottom`
- 导入：`parseCsvText`（CSV 纯解析）、`pickTextFileText`（App 原生文件选择）
- 手势：`useSwipeTabs('bill')`

照搬的页面状态与方法：

- `filterType`、`PAGE_SIZE=5`、`currentPage`、`totalPages`、`pagedRecords`、`groups`
- `onPullDownRefresh`、`changeMonth`、`backThisMonth`、`goPreviousPage`、`goNextPage`、`goAdd`、`onRecordTap`
- 条件编译分支 `#ifdef APP-PLUS`（App 导入）/ `#ifdef H5`（H5 导入导出）在 nvue 同样生效。

## 四、模板结构映射

| 账单页区块 | 现有实现 | nvue 处理 |
| --- | --- | --- |
| 顶部导航 | `<nav-bar title="账单" />` | 保留组件；核验 fixed 占位与状态栏高度 |
| 月度汇总卡 | `summary-card` 渐变背景 + 阴影 | 纯色 `#4b79ff`（或 `<image>` 底图）；移除阴影 |
| 账户资产条 | 横向 `scroll-view` | nvue 横向滚动受限；账户通常 ≤5 个，改横向 `flex` 等宽排列；超量再评估 |
| 收支筛选 | `filter-tabs` 横排三段 | `view` 横排，选中态用背景色 + 文字色 |
| 按日分组流水 | 普通 `view` 双层 `v-for` | 改用 nvue `list` + `cell`；分组标题做 sticky 分区，避免整页滚动卡顿 |
| 分页 | `pagination` 上一页/下一页 | `view` 横排按钮 |
| 空态 | `<empty />` | 保留组件；核验按钮在 nvue 的样式 |
| 底部导航 | `<tab-bar current="bill" />` | 保留组件；核验 fixed 底部与安全区 |

## 五、样式重写对照表（bill.css 受限项）

| 现写法（vue/H5） | nvue 替代方案 | 备注 |
| --- | --- | --- |
| `linear-gradient(...)` 渐变背景 | 纯色 `#4b79ff` / `#739bff`，或 `<image>` 铺底 | nvue 不支持 CSS 渐变 |
| `box-shadow`（汇总卡、账户卡、日卡、分页按钮） | 移除，靠底色/边框区分层级 | nvue 不支持投影 |
| `var(--app-radius-pill)` 等变量 | 写死圆角值 `8px` | nvue 不支持 CSS 变量 |
| `gap: 12rpx/16rpx` | 改为子元素 `margin` | nvue 对 flex gap 支持有限 |
| `white-space:nowrap` + `text-overflow:ellipsis` | `<text>` 加 `lines="1"` | 多行截断用 `lines` 属性 |
| `.record-row:last-child` 伪类 | 去掉伪类，每行带下边框，末行去边框用条件判断 | nvue 不支持伪类选择器 |
| `transition: all 0.18s ease` | 先移除；需要动效再用 nvue 动画 API | 本页交互可不要过渡 |
| `calc(28rpx + 3px)` 混算字号 | 写死单一单位字号（rpx 或 px） | nvue 字号计算支持有限 |
| `min-width:0`、`flex-shrink:0` | 核对 flex 压缩；必要时给固定宽/高 | 防止文字挤压 |
| `min-height:100vh` | `100%` 或不写 | nvue 视口高度语义不同 |
| 横向 `scroll-view` | 横向 flex 布局 | 见结构映射 |
| `font-family` 楷体 | 保留系统默认字族即可 | nvue 字体栈需真机核对 |

## 六、交互风险点（优先真机验证）

1. **左右滑动切 Tab**：`swipeTabs.js` 依赖 `touchstart/touchmove/touchend` 与 `clientX/Y`，nvue 事件对象坐标与 vue 有差异；需确认手势不与列表纵向滚动/下拉刷新冲突，一次手势只切一次。
2. **下拉刷新**：`onPullDownRefresh` 在 nvue 页面是否正常触发、`uni.stopPullDownRefresh` 能否收起。
3. **月度 `picker`**：`mode="date" fields="month"` 在 nvue 可用，核对回显值。
4. **删除链路**：`uni.showActionSheet` → `uni.showModal` 确认 → `deleteRecord`，原生 API，预期可用。
5. **App 导入账单**：nvue 内 `plus.android` / `Intent` / `ContentResolver` 调用仍应可用；核对取消选择不报错、解析失败有 toast。
6. **分页与跳转**：记录行点击跳详情、空态按钮去记一笔、底部 tab-bar `reLaunch` 切换。
7. **组件复用降级**：`nav-bar/empty/tab-bar` 内部含渐变、阴影、`::after`、截断等受限 CSS，先观察 nvue 渲染降级程度，必要时复制一份 nvue 精简组件。

## 七、落地步骤

1. 复制 `bill.vue` → `bill.nvue`，移除外部 `bill.css` 引用，样式内联到 nvue 文件。
2. 按第四节把流水区改为 `list`/`cell`，账户条改横向 flex。
3. 按第五节逐项替换受限样式；脚本 import 与方法保持不变。
4. HBuilderX 运行到 App 基座（真机优先，模拟器次之），按第六节逐项验证。
5. 回归 H5 与小程序：确认仍编译 `.vue`，界面与改造前一致。
6. 抽出 `record-row.nvue`，把 `category/detail` 的流水行接入，复用同一组件。
7. 对比长列表滚动帧率、内存占用；确认收益后再评估第二批（首页）。

## 八、验收标准

- **App**：账单分组/分页/删除/跳转/导入/下拉刷新/滑动切 Tab 全部正常；长列表滚动不卡顿；无阴影、无渐变属预期视觉降级。
- **H5 / 小程序**：与改造前完全一致，仍走 `.vue`，未被 nvue 影响。
- **包体**：nvue 包内不得引入 `xlsx`、`document`/`window`/`navigator` 等浏览器 DOM 依赖。
- **可回滚**：删除 `.nvue` 即恢复原状，无需改动其他文件。

## 九、暂不纳入本次范围

- 不改 `stats / budget / notes / category / profile / add / edit / auth / welcome`。
- 不动原生层、权限、SDK 与后端接口。
- 不做 uni-app x（.uvue）迁移；那是整体重构，另立方案。

## 十、落地记录（2026-12-20）

### 实际决策（与原方案的偏差）

1. **页面自包含，不引用 vue 组件**：`nav-bar / empty / tab-bar` 内部含渐变、阴影、`::after`、后代选择器、`absolute + transform` 居中、`calc`、CSS 变量等受限项，在 nvue 会降级且不可控。`bill.nvue` 内联精简版导航、空态、底部导航，未复用这三个组件。
2. **流水区第一版用普通 `view` 纵向布局**，未上 `list`/`cell`。本页分页 `PAGE_SIZE=5`，单页数据量可控；`list`/`cell` 与 sticky 分组留待真机长列表滚动验证后再优化。
3. **脚本层全部复用**：`store / format / system / importBillRows / appFilePicker / swipeTabs` 静态引入，无改动；H5 专属的 `onImportBill / onExportBill`（DOM 动态 input、xlsx 懒加载）不进 nvue。

### 样式落地处理

- 渐变/阴影 → 纯色 `#4b79ff` 系；汇总卡内半透明块改 `#6d94ff`、浅字 `#dbe7ff`。
- 去掉 `:last-child` 伪类、后代选择器；禁用态字色改为并列类 `.pagination__btn-text.is-disabled`。
- `min-height/min-width` → 固定高/宽；`border-radius:50%` → 固定 `35rpx/48rpx`；`rgba` → hex。
- `text` 内容写单行，不换行写内容；多行截断用 `lines="1"`；class 绑定用数组语法。
- 账户资产条由横向 `scroll-view` 改为横向 `flex` 等宽排列。

### 三端编译验证（本地 CLI 构建）

| 端 | 产物 | 结论 |
| --- | --- | --- |
| App (`build:app`) | `pages/bill/bill.js` 头部 `"use weex:vue"`，样式类 `nav-bar/summary-card/record-sub` 在 | nvue 被原生编译，符合预期 |
| H5 (`build:h5`) | `assets/pages-bill-bill.*.js` 含「商品单号」明文；无 `weex:vue` 混入 | 仍走 `bill.vue` |
| 小程序 (`build:mp-weixin`) | `bill.wxml` 含「商品单号」；`bill.json` 的 `usingComponents` 仍引用 nav-bar/empty/tab-bar | 仍走 `bill.vue` |

### 遗留与待办

- **真机视觉/交互未验证**：受 DCloud 当日打包配额限制未出 APK；待配额恢复打包后，按第六节风险点逐项核验（滑动切 Tab、下拉刷新、月度 picker、删除链路、App 导入、分页跳转、字体/emoji 渲染）。
- 第二步 `record-row.nvue` 流水行共用组件未做；`category/detail` 复用待第一批真机验收后再启动。
- 回滚方式不变：删除 `src/pages/bill/bill.nvue` 即恢复 App 端 `.vue`，H5/小程序不受影响。

## 十一、第二批：detail.nvue 落地记录（2026-12-20）

### 页面取舍

| 页面 | 决策 | 理由 |
| --- | --- | --- |
| `category/detail.vue` → `detail.nvue` | **已落地** | 分类明细流水页，结构与 bill 同属流水场景，长列表收益明显；无弹窗/输入框，受限项可控 |
| `category/category.vue` | **暂缓** | 分类管理页含新增弹窗（`<input>`、emoji 网格 `flex-wrap` 换行、`<button>` 浮层）、`:nth-child(8n)` 网格对齐、`calc` 网格宽度、`max-height:82vh` 滚动，nvue 适配风险高；且分类列表非长列表，收益低。待 detail 真机验收后再评估 |

### 与原方案的偏差

1. **未抽 `record-row.nvue` 共用组件**：bill 流水行（图标 + 分类名 + 子信息 + 金额）与 detail 流水行（日期/备注/账户 + 金额，无图标）结构不一致；nvue 插槽能力有限，第一版各自内联，不强抽条件组件。待两页真机验收后再评估抽象。
2. **导航内联带返回**：detail 为二级页，内联导航左侧返回箭头，`getCurrentPages().length > 1` 走 `navigateBack`，否则 `reLaunch` 首页，逻辑与原 `nav-bar` 组件一致。
3. **脚本层复用**：`getCategory / recordsOfMonth / selectMonth / money / monthLabel / dateLabelWithWeek / currentMonth / system 常量` 静态引入；`onLoad` 取参逻辑照搬，未改动。

### 样式落地处理

- hero 卡渐变/阴影 → 纯色 `#4b79ff`；图标块 `#6d94ff`；半透明白字 → `#dbe7ff`；收入金额 `#d9ffe9`。
- 去掉 `calc` 混算字号、`min-width`、`flex-shrink`、`:last-child` 边框、`white-space/ellipsis`（备注改 `lines="1"`）。
- 导航标题用中间 `view` 容器 `justify-content:center` 居中，不依赖 `text-align`；左右侧栏固定宽度。

### 三端编译验证（本地 CLI 构建）

| 端 | 产物 | 结论 |
| --- | --- | --- |
| App (`build:app`) | `pages/category/detail.js` 20,089 字节，`use weex:vue` 为真；`category.css` 仍为 vue 产物 | detail 原生编译；category 未改 |
| H5 (`build:h5`) | 全产物无 `weex:vue` 混入 | 仍走 `detail.vue` |
| 小程序 (`build:mp-weixin`) | `detail.json` 的 `usingComponents` 仍引用 nav-bar/empty | 仍走 `detail.vue` |

### 第二批遗留

- detail 真机验收点：二级页返回、月份 picker 切换、金额合计、备注单行截断、空态「去记账」跳转、收支金额配色。
- `category.vue` 暂缓项未落地，不产生 nvue 文件；回滚同样为删除 `detail.nvue`。

## 十二、账单页流水行点击明细弹窗（2026-12-20）

### 需求

账单页点击流水行，先弹出该笔记录填写的明细弹窗；弹窗内再做删除（替换原先 `showActionSheet` 的删除入口）。`bill.vue`（H5/小程序）与 `bill.nvue`（App）两端同步。

### 弹窗字段与交互

- 头部：类型标签（收入/支出）+ 金额（收入 `+`、支出 `-`，收入绿 `#26a16d`，支出 `#3d4c61`）。
- 明细行：分类（图标 + 名）、账户、日期（`dateLabelWithWeek`）；有值才显示：商品单号（`barcode`）、备注（`note`）、记录时间（`noteTime(createdAt)`）。
- 底部：「关闭」（灰 `#f1f3f7`）+「删除」（红 `#f5483b`）。
- 交互：点流水行 → `detailRecord = record` 打开；点遮罩/关闭收起；弹窗内删除 → `showModal` 二次确认 → `deleteRecord` → 清空弹窗 → toast。

### 两端实现

| 文件 | 改动 |
| --- | --- |
| `src/pages/bill/bill.vue` | import 补 `noteTime`；新增 `detailRecord` ref；`onRecordTap` 改为赋值开弹窗；新增 `closeDetail / onDeleteRecord`；模板在 `<tab-bar>` 后插入 `.detail-mask/.detail-modal`；`bill.css` 末尾追加弹窗样式 |
| `src/pages/bill/bill.nvue` | 同上脚本与方法；模板弹窗全部文字包 `<text>`；分类行内联图标 `text`；条件行 `v-if` 商品单号/备注/记录时间；样式内联 nvue 合规写法 |

### nvue 合规点

- 遮罩 `position:fixed` 全屏 + `align-items/justify-content:center`；半透明遮罩用 `rgba(20,29,45,0.45)`（唯一保留的 rgba 场景，遮罩必须半透明）。
- 卡片**不用 `flex:1`**（会撑满遮罩、破坏居中），改固定 `width:620rpx`，高度由内容撑开。
- 按钮行两个 `flex:1` 等分；间距用 `margin-right:18rpx`，不用 `gap`。
- 不用 `:last-child`/后代选择器/百分比宽度/渐变/阴影/calc；金额收支配色沿用设计令牌。
- 遮罩点击关闭、卡片 `@click.stop` 阻止冒泡，点卡片不关弹窗。

### 三端编译验证（本地 CLI 构建）

| 端 | 产物 | 结论 |
| --- | --- | --- |
| App (`build:app`) | `pages/bill/bill.js` 头部 `"use weex:vue"`；`detail-mask/detail-modal` 样式对象在，卡片 `width:620rpx`；遮罩 `closeDetail`、卡片 stop、条件行与关闭/删除均编译入 | nvue 原生编译，符合预期 |
| H5 (`build:h5`) | `assets/pages-bill-bill.*.js` + `bill-*.css` 含弹窗类名；无 `weex:vue` 混入 | 仍走 `bill.vue` |
| 小程序 (`build:mp-weixin`) | `bill.wxml` 含完整弹窗结构（遮罩 `bindtap`、分类/账户/日期/商品单号/备注/记录时间条件行、关闭/删除）；`bill.json` 仍引用 nav-bar/empty/tab-bar | 仍走 `bill.vue` |

### 遗留

- 弹窗真机视觉/交互待 APK 打包后验收：遮罩半透明层级、卡片居中不撑满、长备注/长单号换行、删除确认与回滚后弹窗自动关闭。
- 本改动与此前 nvue 试点代码均未提交、未推送，保留在工作区待用户指令。

## 十三、全局 store / auth 改为宿主级单例（修复上月账单 App 端不渲染）

### 根因

App 端打包后，普通 vue 页面打进 `app-service.js`，每个 nvue 页面独立成包（`pages/bill/bill.js`、`pages/category/detail.js`）。被两者静态 import 的 ESM 模块（`store.js` / `auth.js`）被各自内联一份，模块顶层 `reactive({...})` 各建一个实例：

- 记一笔 `add.vue`（app-service 副本）写入上月记录；
- 账单 `bill.nvue`（bill.js 副本）读自己那份旧实例，汇总与列表都不变。

产物证据：`bill.js` 内曾自包含完整 `reactive` 状态与默认分类/账户，末尾框架 `Vue.createPageApp(H, { $store: getApp(...).$store, ... })` 已表明 nvue 与 app-service 经同一 `getApp()` 宿主通信。

### 方案（不引入 vuex / 新依赖）

沿用官方 globalData 同源思路：把 reactive 实例挂到 `getApp().globalData`，vue 包与 nvue 包经同一宿主取同一份实例；宿主未就绪时回退 `globalThis` 兜底。

| 文件 | 改动 |
| --- | --- |
| `src/utils/global.js`（新增） | `getGlobal(key, factory)`：优先 `getApp().globalData[key]`，不存在则 `factory()` 创建挂上；`getApp` 不可用时落 `globalThis.__grantGlobal` |
| `src/utils/store.js` | 顶层 `reactive` 实例改为 `createStoreState()` 工厂 + `getStore()`；导出 `store` 为转发代理（get/set/has 落到宿主实例）；函数体内部经 `getStore()`/代理访问，页面层 import 与选择器签名不变 |
| `src/utils/auth.js` | 同构：`createAuthState()` + `getAuth()` + `auth` 代理，会话实例同样挂宿主 globalData |
| `src/utils/api.js` | `getToken(userId)` 内存不匹配时回读 `uni.storage` 兜底，避免 nvue 副本尚未 `restoreToken` 的时序竞态；token 本身已持久化到本地存储，各包启动时恢复 |

### 产物核对（三端 CLI 构建）

- App `app-service.js`：`r("grantStore", factory)` / `r("grantAuth", factory)`，代理 `le` 转发；`globalData` ×5、`__grantGlobal` ×2。
- App `bill.js`：`Te("grantStore", Nt)` / `Te("grantAuth", Tt)`，代理 `d`/`E` 转发；两包经同一 `getApp().globalData` 取实例。
- H5 / 小程序：单包无副本分裂，`getApp` 不存在时走 `globalThis` 兜底单例，行为不回归。

### 未决 / 待真机验收

- 需真机 APK 验证：nvue 页面 setup 时 `getApp()` 宿主已就绪、`globalData` 实例在两包一致；记一笔选上月日期保存后，账单页汇总与列表即时更新。
- `initialized` / `bootstraping` / `authExpiredHandler` 仍为模块级副本标志/回调，重复初始化在「云端为准覆盖」下幂等；若真机观察到重复拉取或 401 不跳转，再下沉到共享实例。
- 本改造与 nvue 试点、明细弹窗一并保留在工作区，尚未提交、推送、打包上线。

## 十四、账户卡片按月支出汇总 + 点击弹窗只读流水

### 口径（已确认）

- 账户卡片金额由原「累计余额 `account.balance`」改为**该账户本月支出合计**，卡片标注「本月支出」。
- 点击账户卡片弹出该账户**本月全部流水**（含收入与支出，按日期倒序），为**只读列表**：头部账户名 + 本月支出合计，列表展示分类/日期/备注/金额，底部仅「关闭」，不提供单条详情或删除。

### 两端实现

| 文件 | 改动 |
| --- | --- |
| `src/pages/bill/bill.vue` | 新增 `activeAccount` ref；`accountExpenseOf(accountId)` 算本月支出；`accountMonthRecords`（过滤 + 倒序排序）、`accountMonthExpense` computed；`onAccountTap/closeAccountModal`；卡片加点击与「本月支出」小标签；新增 `.account-mask/.account-modal` 只读弹窗，`bill.css` 追加对应样式 |
| `src/pages/bill/bill.nvue` | 同构脚本与方法；弹窗文字包 `<text>`；列表 `scroll-view` 固定高度 `560rpx`；卡片固定 `width:620rpx`；样式内联 nvue 合规写法，复用既有 `record-icon/record-main/record-amount` |

### 编译验证

- App `build:app`、H5 `build:h5` 均 `DONE Build complete`；产物核对 `account-mask/account-modal/account-record` 类名编入 JS 与 CSS。
- 按用户要求，**本轮暂不构建微信小程序**，待全部修改完成后统一 `build:mp-weixin`。
- 待真机验收：卡片本月支出口径、弹窗流水排序与滚动、空态文案、遮罩关闭。

## 十五、分类管理三项改造（2026-12-20）

### 需求与口径

1. 分类明细页记录行可点击弹出该笔详情弹窗，并支持删除（字段与账单页明细弹窗一致）。
2. 删除被历史账目使用中的分类前二次提醒：提示引用笔数；未被引用的分类走原「删除分类」确认。
3. 分类列表补充本月金额（该分类本月收支合计，按类型配色，支出前缀 `-`、收入前缀 `+`）。
4. **未做**「编辑分类（改名/换图标）」，store 未补 `updateCategory`。

### 实现

| 文件 | 改动 |
| --- | --- |
| `src/utils/store.js` | 新增 `categoryUsageCount(categoryId)`：返回全量历史 `records` 中引用该分类的条数（非仅本月）；删除分类仍只移除 `categories` 项，账目保留原 `categoryName` |
| `src/pages/category/category.vue` | import 补 `categoryUsageCount`、`money`、`round2`；新增 `amountOf(categoryId)` 本月金额合计；`remove()` 先取引用计数，>0 时标题「删除使用中的分类」并提示 N 笔历史记录，否则原确认文案；模板 `cat-main` 内补 `.cat-count-row`（笔数 + `.cat-amount` 金额）；`category.css` 追加行布局与 `.cat-amount.expense/.income` 配色 |
| `src/pages/category/detail.vue` | import 补 `deleteRecord`、`noteTime`；新增 `detailRecord` ref；`onRecordTap/closeDetail/onDeleteRecord`；记录行加点击；末尾插入 `.detail-mask/.detail-modal` 详情弹窗（类型+金额、分类/账户/日期、条件行商品单号/备注/记录时间、关闭+删除）；`detail.css` 追加弹窗样式 |
| `src/pages/category/detail.nvue` | 同构脚本与方法；弹窗文字包 `<text>`；卡片固定 `width:620rpx`；行 `flex-direction:row` + `space-between`；按钮间距 `margin-right`；样式内联 nvue 合规写法 |

### 编译验证

- App `build:app`、H5 `build:h5` 均 `DONE Build complete`；产物核对 `detail-modal/onRecordTap/onDeleteRecord` 编入 App `detail.js`。
- 按用户要求，**本轮暂不构建微信小程序**，待全部修改完成后统一 `build:mp-weixin`。
- 待真机验收：列表本月金额与配色、使用中分类提醒文案、明细弹窗字段完整度、删除后账户余额回滚且弹窗自动关闭。

## 十六、App 端全量页面 nvue 批量迁移（2026-12-20）

### 口径

- 12 个路由全部补齐同名 `.nvue`，App 端走原生渲染；同名 `.vue` + `.css` 保留给 H5 / 小程序，行为零变化。
- 路由表 `pages.json` 不改；同名优先级规则见第一节。
- 本轮只做批量落地，**视觉细节（渐变/阴影/背景图/间距/对齐/长文本换行）留待后续调整**。

### nvue 文件清单（与 `pages.json` 12 路由一一对应）

| 路由 | nvue 文件 | 说明 |
| --- | --- | --- |
| welcome/welcome | `welcome.nvue` | 启动页，纯色底，已登录 reLaunch 首页 |
| auth/auth | `auth.nvue` | 登录/注册，会话恢复、微信一键登录分支保留 |
| index/index | `index.nvue` | 首页：问候、资产卡、四宫格、记事入口、预算迷你卡、最近账单、自包含 tab-bar |
| bill/bill | `bill.nvue` | 账单流水（试点页，已存在） |
| stats/stats | `stats.nvue` | 月度总览、分类占比、近 6 月趋势柱图、图例 |
| profile/profile | `profile.nvue` | 用户卡、退出、统计四格、账户列表/新增/编辑弹窗、昵称弹窗、版本检测更新 |
| add/add | `add.nvue` | 记一笔：类型切换、金额、分类/账户下拉、日期、商品号扫码+手填、备注、保存 |
| budget/budget | `budget.nvue` | 月份切换、执行概览、进度条、历史预算列表 |
| category/category | `category.nvue` | 支出/收入切换、列表（笔数+本月金额）、使用中删除提醒、新增分类弹窗 |
| category/detail | `detail.nvue` | 分类明细流水 + 详情弹窗（已存在） |
| notes/notes | `notes.nvue` | 搜索、横向分类 chips、置顶/普通分组、长按操作、悬浮新建、分类管理弹窗 |
| notes/edit | `edit.nvue` | 标题、分类 chips、正文、字数、置顶 switch、颜色圆点、底部保存、右侧删除 |

### 统一模式

- 自包含导航：`nav-placeholder` 占位（`navBarTotalHeight + 'px'`）+ `fixed nav-bar`（`paddingTop: statusBarHeight + 'px'`，`nav-inner` 高 `navBarContentHeight + 'px'`）；二级页左侧返回箭头 `‹`，左右 `.nav-side` 宽 `120rpx`，中间 `.nav-title-wrap` flex:1 居中。
- 自包含底部五入口 tab-bar：首页 🏠 / 账单 📒 / 中间 `+` 记账（`goAdd` → `/pages/add/add`）/ 统计 📊 / 我的 👤；主 tab 间 `uni.reLaunch`。
- 脚本逻辑从同名 `.vue` 原样照搬：store/auth/format/system/version 选择器签名不变；条件编译 `#ifdef APP-PLUS` / `#ifndef H5` / `#ifdef H5` 在 nvue 同样生效。
- 样式全部内联 `<style scoped>`，按 nvue 合规写法重写。

### 本轮确认的 nvue 硬约束（实践）

- 仅 flex 布局（默认 column）；文字必须在 `<text>` 内，只有 text 能设字号/颜色。
- 禁用百分比宽度（`flex:1` 可用）；禁用 `margin-left/right: auto`（改用 `flex:1` 包裹左侧内容 + 固定 `margin-left`）；不支持后代选择器（给图标 `<text>` 挂独立 class）。
- 不支持媒体查询/背景图/渐变/阴影/`backdrop-filter`/`letter-spacing`/`:last-child`/`/deep/`/字体文件；先退化为纯色（主色 `#4b79ff`、软底 `#e8f0ff` 等设计令牌）。
- 横向 chips 用 `scroll-view scroll-x`；弹窗内长列表 `scroll-view scroll-y` 固定高度；正文 `textarea` 固定高度。
- 弹窗卡片不用 `flex:1`（固定 `width:620rpx`）；间距用 `margin-right` 不用 `gap`；动态 style 支持 `backgroundColor/borderColor/background`。

### 编译验证

- App `build:app`、H5 `build:h5` 均 `DONE Build complete`，无 ERROR。
- 已修复：`add.nvue` 下拉选项勾选 `margin-left: auto` 不支持 → 左侧内容包 `flex:1` view，勾选改固定 `margin-left:16rpx`。
- 待清理 WARNING（不阻塞，细节阶段处理）：`welcome.nvue` 的 `letter-spacing`；`index.nvue` 两处 `min-height`；`add.nvue` 三处 `min-height`；`notes.nvue` `min-width`；`edit.nvue` `align-self` + `min-height`；`category.nvue` `min-height`。
- 按用户要求，**本轮暂不构建微信小程序**，待全部修改完成后统一 `build:mp-weixin`。

### 待真机验收 / 遗留

- 真机视觉：间距、对齐、长文本换行、弹窗居中不撑满、长列表滚动、下拉刷新、左右滑动切 Tab、扫码相机权限与结果回填。
- 渐变/阴影/背景图先退化纯色，细节阶段再恢复或找 nvue 等价方案。
- 本轮全部改动（全局单例、账单账户弹窗、分类改造、12 个 nvue）均**未提交、未推送、未上线**。

## 十七、更新提示迁移到首页弹窗 + 分类列表按数据过滤（2026-12-20）

### 1. 版本更新提示由「我的页」迁移到首页弹窗

- **首页 `index.vue` / `index.nvue`**：接入版本检测与更新全链路——`getCurrentVersion` / `fetchLatestVersion` / `hasUpdate` / `downloadAndInstallApk`；`onShow` 与下拉刷新时 `refreshVersion()`，App 端检测到新版本本次会话弹一次 `uni.showModal`；强更 `maskClose:false`、无取消按钮、拒绝后重弹；下载进度用 `plus.nativeUI` waitingBox；内下载失败走 `plus.runtime.openURL` 浏览器兜底。
- **我的页 `profile.vue` / `profile.nvue`**：移除自动弹窗、App 端「新版本 v…」入口、`refreshVersion/promptUpdate/startUpdate/offerBrowserDownload` 及相关状态；仅保留本机版本号 `displayVersion` 展示；H5 下载安卓版链接保留；退出登录不再做强更拦截（强更由首页弹窗强制，未更新无法离开首页弹窗）。
- 口径不变：最新版本号以后端返回为准；H5 首页不弹安装窗（`#ifdef APP-PLUS` 才弹窗）。

### 2. 分类管理列表：有数据显示、无数据隐藏

- `category.vue` / `category.nvue` 的 `list` 在原 `type === activeType` 基础上追加 `categoryUsageCount(c.id) > 0`（全量历史引用计数），无任何账目记录的分类不在管理页显示。
- 记一笔页的分类选择仍用全量 `store.categories`，不受此过滤影响；新分类保存后在被引用前不出现在管理页。
- 两端补空态：当前类型无有数据分类时显示「当前支出/收入分类暂无账目记录」。

### 编译验证

- App `build:app`、H5 `build:h5` 均 `DONE Build complete`，无 ERROR；小程序按要求暂缓。
- 待真机验收：首页进入弹版本窗时机与文案、强更不可跳过、下载进度不闪烁、浏览器兜底；分类过滤后空态文案与新增分类被记账后出现。

## 十八、口径改本月 + 最近账单按月 + nvue 视觉退化复核（2026-12-20）

### 1. 分类过滤口径由全量历史改为本月

- `category.vue` / `category.nvue` 的 `list` 过滤条件由 `categoryUsageCount(c.id) > 0`（全量历史）改为 `countOf(c.id) > 0`（当前所选月份笔数）；本月无记录的分类不在管理页显示。
- `categoryUsageCount` 仍用于删除分类前的「使用中」全量历史引用提醒，import 保留。

### 2. 首页最近账单按月显示

- `index.vue` / `index.nvue` 的 `recentRecords` 由全量 `store.records` 改为 `recordsOfMonth(store.selectedMonth)`，再按日期/创建时间倒序取最近一条；当月无记录走空态。

### 3. nvue 渐变/阴影/背景图退化复核

- 扫描全部 `.nvue`：无 `linear-gradient`、`box-shadow`、`background-image`、`url()`、`text-shadow`、`backdrop-filter`、`var(--*)`、`calc()`、`gap`、伪元素/后代选择器残留；背景均为纯色或半透纯色（`rgba(255,255,255,0.96)` 保存栏）。
- 未使用 `<image>`/svg/png 背景图；颜色圆点动态 `background: color.dot` 为纯色，合法保留。

### 编译验证

- App `build:app`、H5 `build:h5` 均 `DONE Build complete`，无 ERROR；小程序暂缓。
- 待真机验收（细节阶段）：间距/对齐、长文本换行不溢出、弹窗居中不撑满、长列表滚动、扫码回填、左右滑动切 Tab。

## 十九、修复 nvue 左右滑动切 Tab 失效（2026-12-20）

### 现象

App 端 nvue 四个主 Tab（首页/账单/统计/我的）左右滑动无法切换；H5 正常。

### 根因（两层）

1. **坐标字段不兼容（确定 bug）**：`swipeTabs.js` 的 `pickPoint` 只读 `clientX/clientY`；nvue/weex 原生触摸事件只给 `pageX/pageY/screenX/screenY`，`clientX` 为 undefined → 坐标恒 0 → `dx` 恒 0 → 永不触发切换。产物中手势函数压缩名为 `Ve`，坐标读取在 `pickPoint`。
2. **自动 scroller 拦截（平台限制）**：uni-app 编译模式给 nvue 页面外层自动嵌套一个 `scroll-view/scroller` 实现整页滚动；Weex 官方与 DCloud 答复均指出 Android 不在 scroller/list 上监听 touch，根 view 的 touchmove 易被滚动容器消费。

### 修复

- `src/utils/swipeTabs.js` 重写：
  - `pickPoint` 坐标兼容 `clientX ?? pageX ?? screenX ?? x`（y 同理 `clientY ?? pageY ?? screenY ?? y`）。
  - 新增 `resolveTarget(currentKey, direction)`：按 TABS 顺序解析相邻页；`onSwipe(event)` 读取 weex 原生 swipe 事件 `e.direction`（left/right/up/down），非左右忽略；`useSwipeTabs` 返回值增加 `onSwipe`。
  - touch 切页与 onSwipe 切页均包 `#ifdef APP-PLUS`；阈值 `SWIPE_THRESHOLD=50`、`HORIZONTAL_RATIO=1.1` 不变。
- 四个主 Tab 两端（`.vue` + `.nvue`）共 8 个文件：解构补 `onSwipe`，根节点补 `@swipe="onSwipe"`：
  - index（`home`）、bill（`bill`）、stats（`stats`）、profile（`mine`）。
- 双保险：touch 方案兜底 H5/WebView 与普通场景；weex 原生 `@swipe` 手势识别器在 scroller 消费 touch 时仍可触发。

### 产物核对

- `dist/build/app/pages/index/index.js`：坐标兼容已编译（`clientX ?? pageX ?? screenX ?? x`）；`onSwipe` 已进入返回对象并绑到根 view（`onSwipe:c[8]`）。

### 复核结论（2026-12-20 补充）

- 查 uni-app 官方事件映射表，公共/组件事件仅 `touchstart/touchmove/touchend/touchcancel/tap/longpress/transitionend`，**没有 `swipe` 事件**。因此模板上挂的 `@swipe` 兜底在原生层不被识别，属无效绑定（编译产物里虽保留为 `onSwipe` prop，但运行时不会触发）。
- 真机现象：首页（内容一屏内、滚动竞争弱）可滑到账单页；账单页是可滚动长列表，外层默认 scroller 抢先消费横向手势 → 卡在账单页无法再滑到统计/我的。
- 结论：根 view 上的 touch/swipe 在被默认 scroller 包裹的长列表页不可靠，彻底解决需改为 `swiper` 容器架构（见第二十节）。

### 未决 / 待真机验收

- 真机重点看：垂直滚动/下拉刷新是否被误判为横向滑动；根 view touch 在短页面是否仍可切 Tab。

## 二十、底部「＋」按钮居中修复 + swiper 容器重构方案（2026-12-20）

### 1. 已完成：记一笔圆形按钮垂直居中

- 现象：底部中间 `＋` 圆形按钮相对其他 Tab 图标偏上、未垂直居中。
- 根因：`.tab-add` 用了 `align-items: flex-start`（row 容器交叉轴=垂直方向，按钮靠上）。
- 修复：改为 `align-items: center`，与 `.tab-item` 垂直居中对齐。覆盖文件：
  - `src/components/tab-bar/tab-bar.css`（H5/小程序复用组件）
  - `src/pages/index/index.nvue`、`bill/bill.nvue`、`stats/stats.nvue`、`profile/profile.nvue`
- 编译：`build:app`、`build:h5` 均 `DONE Build complete`，无 ERROR。

### 2. 滑动切 Tab 重构目标

- App 端四个主 Tab 由「独立路由页 + 根 view 手势」改为「单容器页 `<swiper>` + 4 个 `<swiper-item>`」，横向切换由 swiper 原生手势接管，不再受默认 scroller 手势竞争影响。
- H5 / 小程序 **保持现有独立 `.vue` 页面与 reLaunch 跳转不变**，不引入 swiper。

### 3. 目标架构（App nvue）

```
pages/tabs/tabs.nvue（容器页，新增路由）
├─ <swiper :current="current" @change="onChange" :style="{height: 100%}">
│   ├─ <swiper-item><home-panel /></swiper-item>
│   ├─ <swiper-item><bill-panel /></swiper-item>
│   ├─ <swiper-item><stats-panel /></swiper-item>
│   └─ <swiper-item><mine-panel /></swiper-item>
├─ 统一底部 tab-bar（点击切 current；中间 ＋ 跳 add 二级页）
└─ 版本检测弹窗、onShow、下拉刷新放容器层
```

- 每个 panel 内部用 `<scroll-view scroll-y>` 做区域滚动（swiper-item 宽高 100%，不能被子组件撑开）。
- 组件目录建议：`src/components/panels/home-panel.nvue`、`bill-panel.nvue`、`stats-panel.nvue`、`mine-panel.nvue`。

### 4. 各 panel 迁移边界（从现有 nvue 主体剥离）

| panel | 来源 | 需迁移的状态/逻辑 | 留在容器层 |
| --- | --- | --- | --- |
| home-panel | `index/index.nvue` | 问候/资产卡/快捷入口/记事入口/预算迷你卡/最近账单；本月收支结余、预算、最近账单 computed | 版本检测弹窗、onShow/下拉刷新 |
| bill-panel | `bill/bill.nvue` | 月度汇总、账户卡、筛选、分页、按日分组、明细弹窗、账户弹窗、删除、App CSV 导入 | 下拉刷新 |
| stats-panel | `stats/stats.nvue` | 收支结余、分类占比、近 6 月趋势柱状/条形、月份切换 | 下拉刷新 |
| mine-panel | `profile/profile.nvue` | 昵称编辑、账户增删改、账户详情、统计入口、记事入口、退出登录、本机版本号展示 | 退出登录回登录页 |

### 5. 路由与跳转接线

- `pages.json` 新增 `pages/tabs/tabs`（三端共用路由表，H5/小程序不主动进入即可）。
- App 端落地页由 `/pages/index/index` 改为 `/pages/tabs/tabs`；跳转用条件编译：`#ifdef APP-PLUS` 跳 tabs，其余端跳 index。
- 接入点：`welcome.nvue`、`auth.nvue` 登录成功；`add/budget/category/notes` 等二级页返回 `reLaunch` 目标在 App 端改为 tabs。
- panel 内跨 Tab 跳转（首页→账单/统计/我的）不再 `reLaunch`，改为向容器 `emit('switch', index)` 或调用容器注入的切换方法；跳二级页（add/budget/notes/category）仍 `navigateTo`。
- 旧四个 `.nvue` 页面文件保留作回退，App 不再直达；`.vue` 页面继续供 H5/小程序。

### 6. 分步实施与验收

1. 先搭容器页骨架：swiper + 4 占位 item + 统一 tab-bar，编译 `build:app` 验证容器可构建、swiper 可左右滑动、点击 tab 切 current。
2. 迁 home-panel（默认首屏），接通容器 onShow/版本弹窗/下拉刷新，编译验证。
3. 依次迁 bill-panel、stats-panel、mine-panel；账单长列表重点验 swiper-item 内 `scroll-view` 纵向滚动与横向滑动互不冲突。
4. 两端编译 `build:app` / `build:h5` 无 ERROR；小程序暂缓。
5. 真机验收：左右滑动流畅切四 Tab、纵向滚动正常、下拉刷新生效、二级页返回正确、弹窗层级正常。

### 7. 风险与注意

- swiper 做复杂长列表有官方提示的性能限制；账单列表数据量不大，`scroll-view` 区域滚动可接受；若后续流水量很大再评估 `list`/`recycle-list`。
- swiper-item 高度必须由 swiper 固定高度决定，panel 根节点不要自带 `flex:1` 撑高，避免内部滚动失效。
- 非当前 panel 可不渲染/不轮询（`active` prop 控制），减少无用计算。

### 8. 第①步骨架落地记录（已完成，待真机验证）

- 新增 `src/pages/tabs/tabs.nvue`：根 view flex column；`<swiper>` 固定高（`windowHeight - 底部导航 104rpx 换算 px - safeAreaBottom`，兜底 200），`:current="current"` + `@change="onChange"` 双向同步；4 个 `<swiper-item>` 占位面板；底部统一 tab-bar 五槽位（首页/账单/＋/统计/我的），中间「＋」`navigateTo` 到 `add`。
- `pages.json` 已注册 `pages/tabs/tabs`（custom 导航，背景 `#f5f6f8`，未开页面级下拉刷新）。
- 骨架阶段 item 内仅占位文字；`src/components/panels/` 目录与四个 panel 尚未创建（第②③步）。
- 编译：`build:app` DONE、`build:h5` DONE，无 ERROR；产物 `dist/build/app/pages/tabs/tabs.js` 已生成。H5 端忽略该 nvue-only 路由，未报错。
- 首页口径同步改动：`index/index.vue` 与 `index/index.nvue` 的 `recentRecords` 先 `filter(r => r.type === 'expense')`，再按日期/创建时间倒序，`slice(0, 3)`；收入流水不在首页最近账单出现（仅账单页可见）。统计/记一笔/分类管理的收入展示保持不变。
- 待办：第②步迁 home-panel；之后依次 bill/stats/mine；panel 迁入后再做 App 落地跳转条件编译接线（welcome/auth/二级页返回）；旧四页保留回退。

### 9. 我的页退出登录位置调整（已完成）

- `profile/profile.nvue`：退出登录不再是用户卡下方的独立白卡行（原 `.logout-row`），改为用户卡右侧竖向操作区 `.user-actions`：上「编辑」按钮、下「退出登录」按钮（半透红底白字）；已删除 `.logout-row/.logout-row__label/.logout-row__arrow` 样式。
- `profile/profile.vue` + `profile.css` 同步：退出按钮从与编辑并列的横向 danger 行改为 `.user-actions` 竖向列内的 `.user-logout`；模板不再引用 `menu-row--danger/menu-label--danger`（css 残留定义未删，不影响渲染）。
- 编译：`build:app` DONE、`build:h5` DONE，无 ERROR。


### 10. Panel 抽取与 swiper 容器接线（已完成，待真机验证）

**抽取的四个 panel（`src/components/panels/`，均 `.nvue`）**
- `home-panel.nvue`：props `active`，emits `switch`；问候/资产卡/快捷入口/记事/预算迷你卡/最近账单；跨 Tab：头像→3、资产卡/账单快捷/查看全部/记录行→1、统计快捷→2；`goAdd/goBudget/goNotes` 为 `navigateTo` 二级页。
- `bill-panel.nvue`：无 emits；月度汇总、账户卡、筛选(all/expense/income)、分页 PAGE_SIZE=5、按日分组、明细弹窗、账户只读流水弹窗、删除记录、App CSV 导入；`goAdd` navigateTo。
- `stats-panel.nvue`：无 emits；收支结余、分类占比、近 6 月趋势、月份切换；无记一笔入口。
- `mine-panel.nvue`：emits `logout`、`switch`；昵称编辑、账户增删改/详情、统计入口、记事入口、退出登录、本机版本号展示。

**容器 `src/pages/tabs/tabs.nvue`**
- 四个 swiper-item 分别挂 home/bill/stats/mine panel，`:active="current===n"`，`@switch="switchTo"`、`@logout="onLogout"`。
- 版本检测链路（refreshVersion/promptUpdate/startUpdate/offerBrowserDownload）、`onShow` 版本检测、`onPullDownRefresh`（先 refreshFromCloud 再 refreshVersion）、退出登录回登录页，全部上移到容器层。
- 旧四页 `.nvue`（index/bill/stats/profile）保留作回退，App 不再直达。

**落地跳转条件编译接线**
- 新增 `src/utils/route.js`：`homeUrl()` 在 `APP-PLUS` 返回 `/pages/tabs/tabs`，否则返回 `/pages/index/index`。
- 已接入：`welcome.nvue`、`auth.nvue`(116/125)、`category.nvue:198`、`budget.nvue:209`、`add.nvue`(317/325)、`category/detail.nvue:210`、`notes.nvue:320`；各页均 `import { homeUrl } from '@/utils/route.js'`。
- mine-panel「流水笔数」不再 navigateTo 旧 bill 页，改为 `emit('switch', 1)` 容器内切到账单 Tab；categories/budget 仍 navigateTo 二级页。
- 编译验证：`build:app` DONE、`build:h5` DONE，无 ERROR；App 产物 `welcome.js` 内 `homeUrl` 已编译为 `/pages/tabs/tabs`。

**待真机复验**
- swiper-item 内 `scroll-view` 纵向滚动与横向滑动是否冲突；组件内 fixed nav-bar 定位；bill-panel 记录行嵌套 `<text v-if>` 是否被编译丢弃。
- 二级页返回：save/onBack 失败兜底 reLaunch 到容器页；H5/小程序仍走旧 index 路由（`homeUrl` 条件编译）。
