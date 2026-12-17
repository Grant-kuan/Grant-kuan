# 记账备忘录（Grant）

一套基于 **uni-app + Vue 3 + Vite** 的轻量「记账 + 记事本」小程序，一套代码可编译到 **微信小程序 / H5 / App**。
本地存储优先、离线可用，预留后端同步接口，可平滑接入 Django / Node 等服务端。

---

## 一、功能特性

- **首页**：总资产、本月收入 / 支出 / 结余、本月预算进度、快捷入口、记事本入口卡、最近账单。
- **记一笔**：支出 / 收入切换、分类网格（Emoji 图标）、账户选择、记账日期、备注、金额校验与两位小数限制。
- **账单**：按月切换、月度收支汇总、账户资产、全部 / 支出 / 收入筛选、按日分组（含当日收支小计）、点击删除并自动回滚账户余额。
- **统计**：月度收支总览、分类占比条形图（支出 / 收入切换）、近 6 个月收支柱状趋势（点击柱体切换月份）。
- **预算**：月度预算设置、使用率进度条、70% 预警 / 超支红色告警、各月预算历史。
- **分类管理**：支出 / 收入分类的新增（含图标选择）、删除、点击查看分类明细。
- **记事本**：标题 + 正文的备忘录，支持分类标签（内置 5 类、可增删）、关键词搜索（标题 + 正文）、置顶分组、5 色卡片、新建 / 编辑 / 删除；入口在首页快捷区下方卡片与「我的 → 常用功能 → 记事本」。
- **我的**：数据统计、账户余额、昵称编辑、记事本入口、数据导出（复制 JSON）/ 导入（剪贴板）、恢复示例数据、清空数据。
- **账号与上下文**：登录 / 注册、多个账号独立存储、退出后可切换账号；每个账号的账目、预算、账户、分类与记事本互不混用。
- **开始页背景**：登录页可选择本地图片作为背景，也可在「我的 → 常用功能」中更换或恢复默认。
- **数据安全**：所有数据保存在本机 `uni.storage`，删除账目会同步回滚账户余额；记事本与账目统一纳入 JSON 备份与迁移。

---

## 二、技术栈

| 类别 | 选型 |
| --- | --- |
| 跨端框架 | uni-app `3.0.0-alpha-5030820261124002`（Vue 3 版） |
| 视图框架 | Vue `^3.4.21`（`<script setup>` 组合式 API） |
| 构建工具 | Vite `5.2.8` + `@dcloudio/vite-plugin-uni` |
| 状态管理 | Vue `reactive` 单例仓库（`src/utils/store.js`），无需 Pinia/Vuex |
| 样式 | 原生 CSS + CSS 变量设计令牌（`src/styles/theme.css`），全部使用 `rpx` 适配；页面 / 组件样式与 `.vue` 分离为同目录同名 `.css`，经 `<style src="./xxx.css">` 引入 |
| 数据存储 | `uni.storage`（本地），`src/utils/api.js` 预留后端请求封装 |

> 依赖版本与同机已验证的 `app-vue3` 工程保持一致，避免 alpha 版本差异导致的编译问题。

---

## 三、目录结构

```
Grant/
├── index.html                  # H5 入口模板
├── package.json                # 依赖与脚本
├── package-lock.json
├── vite.config.js              # Vite + uni 插件 + @ 别名
├── manifest.json               # uni-app 应用配置（appid、各端配置）
├── pages.json                  # 页面路由、导航栏、全局样式
├── scripts/
│   ├── uni-mock.mjs            # Node 测试用 uni.storage mock
│   └── smoke-test.mjs          # 数据层冒烟测试（53 项断言）
└── src/
    ├── main.js                 # 应用入口（createSSRApp，引入全局 theme.css）
    ├── App.vue                 # 应用生命周期 + 全局 page 底色（内联）
    ├── uni.scss                # uni 内置样式变量
    ├── static/
    │   └── favicon.svg
    ├── styles/
    │   └── theme.css           # 全局设计令牌（颜色/圆角/阴影/通用类）
    ├── components/
    │   ├── nav-bar/
    │   │   ├── nav-bar.vue      # 自定义导航栏（状态栏 + 微信胶囊适配）
    │   │   └── nav-bar.css      # 导航栏样式
    │   ├── tab-bar/
    │   │   ├── tab-bar.vue      # 底部导航（首页/账单/[+]/统计/我的）
    │   │   └── tab-bar.css      # 底部导航样式
    │   └── empty/
    │       ├── empty.vue        # 空状态组件
    │       └── empty.css        # 空状态样式
    ├── utils/
    │   ├── system.js           # 状态栏高度、安全区、微信胶囊位置
    │   ├── format.js           # 金额/日期/月份/记事时间/问候语格式化
    │   ├── store.js            # 核心数据仓库（账目 + 记事本：状态/持久化/CRUD/统计）
    │   └── api.js              # 后端 API 预留封装（默认本地，不强制联网）
    └── pages/
        ├── index/
        │   ├── index.vue       # 首页（含记事本入口卡）
        │   └── index.css       # 首页样式
        ├── add/
        │   ├── add.vue         # 记一笔
        │   └── add.css
        ├── bill/
        │   ├── bill.vue        # 账单
        │   └── bill.css
        ├── stats/
        │   ├── stats.vue       # 统计
        │   └── stats.css
        ├── budget/
        │   ├── budget.vue      # 预算
        │   └── budget.css
        ├── category/
        │   ├── category.vue     # 收支分类管理
        │   ├── category.css
        │   ├── detail.vue      # 分类明细
        │   └── detail.css
        ├── notes/
        │   ├── notes.vue       # 记事本列表（搜索/筛选/置顶/分类管理）
        │   ├── notes.css
        │   ├── edit.vue        # 记事新建 / 编辑
        │   └── edit.css
        └── profile/
            ├── profile.vue      # 我的（含记事本入口）
            └── profile.css
```

> **样式组织约定（结构 / 逻辑 / 样式分离）**：每个页面或组件目录下都有与 `.vue` 同名的 `.css`，`.vue` 末尾通过 `<style src="./xxx.css"></style>` 引入，模板（template）、逻辑（`<script setup>`）、样式（css）三者各自独立；全局设计令牌与通用类集中在 `src/styles/theme.css`（由 `main.js` 引入），`App.vue` 仅保留全局 `page` 底色。该约定与同机 `app-vue3` 工程一致。新增页面时，新建同名 `.css` 并在 `.vue` 末尾加一行 `<style src="./页面名.css"></style>` 即可。

---

## 四、环境要求

- **Node.js**：建议 18 及以上（本机已验证 `v22.23.2` + npm `10.9.8`）。
- **微信开发者工具**：预览 / 真机调试微信小程序必需，下载地址：<https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html>
- 依赖已安装完成（`node_modules` 已存在）。如在新机器拉取代码，先执行 `npm install`。

---

## 五、快速开始

> 推荐使用 **Visual Studio Code** 打开项目根目录 `C:\APP小程序\Grant` 进行开发（本机已用 VS Code 打开该目录），再配合微信开发者工具预览调试。

### 1. 开发微信小程序（推荐日常开发）

```powershell
# 在项目根目录 C:\APP小程序\Grant 下
npm run dev:mp-weixin
```

该命令会以 watch 模式编译，产物输出到 **`dist/dev/mp-weixin`**，修改源码（含 `.css`）后自动重新编译。

然后打开 **微信开发者工具** → 导入项目 → 目录选择：

```
C:\APP小程序\Grant\dist\dev\mp-weixin
```

- **AppID**：可先选择「测试号 / 游客模式」（`manifest.json` 中 `mp-weixin.appid` 为空时 uni 会生成 `touristappid`）；正式真机预览 / 上传时，把 `src/manifest.json` 里的 `mp-weixin.appid` 改成你自己的小程序 AppID。
- **本地设置**：详情 → 本地设置 → 勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」（对接本地后端时需要）。

### 2. 生产构建微信小程序

```powershell
npm run build:mp-weixin
```

产物在 **`dist/build/mp-weixin`**，可直接用微信开发者工具导入该目录，或用于上传体验版 / 审核。

### 3. 前后端同 IP 启动（推荐）

```powershell
npm run dev:all
```

该命令会自动检测局域网 IPv4，并让前端与后端使用同一个 IP：

- 前端：`http://<局域网IP>:5173`
- 后端：`http://<局域网IP>:8000/api/v1`
- 前端 API 地址会自动设置为 `http://<局域网IP>:8000/api/v1`
- 后端监听所有网络接口，确保同一局域网中的手机或其他设备可以访问；如无法连接，请检查系统防火墙是否允许 8000 端口。

若要指定固定 IP：

```powershell
$env:APP_HOST="192.168.1.10"
npm run dev:all
```

若要使用云服务地址，设置：

```powershell
$env:VITE_API_BASE_URL="https://你的云服务域名/api/v1"
npm run dev:all
```

### 4. 运行 H5 版本（浏览器预览）

```powershell
npm run dev:h5
```

启动后按终端提示打开本地地址（默认 `http://localhost:5173` 左右）。H5 端同样使用本地存储。

首次进入会显示登录 / 注册页。已有账号数据会保留在各自账号上下文中；可在「我的 → 账号与上下文」退出并切换账号。

### 5. 其他平台

```powershell
npm run dev:mp-alipay      # 支付宝小程序
npm run dev:mp-baidu       # 百度小程序
npm run dev:mp-qq           # QQ 小程序
npm run dev:mp-toutiao     # 抖音小程序
npm run build:h5           # H5 生产构建
```

---

## 六、数据存储与备份

- 存储键：`grant_finance_v1:<userId>`，每个账号独立保存账户、收支分类、账目、预算、笔记分类、记事、资料和当前月份。
- 每个新账号使用独立空数据（余额为 0，不复制示例账目）；旧的无账号归属数据不会自动分配给当前账号。可在「我的 → 恢复示例数据」按需添加演示内容，或清空当前账号数据。
- 「我的 → 导出数据」会把完整 JSON（含记事本）复制到剪贴板，可粘贴保存为 `.json` 文件；换设备时「导入数据」粘贴该 JSON 即可恢复。

---

## 七、云端后端与数据隔离

项目后端已迁移到 Django，前端注册 / 登录、云端快照同步，以及管理页的用户、前端数据和主账号操作均通过 Django API 完成。前端本地数据键及 Token 均按用户 ID 隔离，云端快照也按用户 ID 单独保存；新账号不会继承未归属用户的旧全局数据。管理 API 仅允许管理员 Token 访问。删除用户时同步删除其快照、API 令牌、登录会话、按手机号关联的前端注册镜像及该用户的管理记录，不影响其他账号：

1. Django 项目：`backend/config/`
2. API 与数据模型：`backend/backend_api/`
3. SQLite 数据库：`backend/grant.sqlite3`（启动时自动迁移数据库）
4. 账号接口：`POST /api/v1/auth/register/`、`POST /api/v1/auth/login/`
5. 数据接口：`GET / PUT / DELETE /api/v1/finance/sync/`
6. 前端登录后保存 Token，并在本地保存后自动同步云端快照
7. 登录时会读取当前账号的云端快照；不同账号只能读取自己的数据
8. 旧 Node 后端数据文件 `backend/data/grant-backend.json` 会在首次启动时导入 Django 数据库；数据库已有数据时会跳过导入，不会覆盖。

可在项目根目录创建 `.env`：

   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
   DJANGO_SECRET_KEY=change-this-before-deploy
   DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost,192.168.1.10
   DJANGO_DEBUG=1
   ```

本地启动会自动执行数据库迁移并尝试导入旧数据：

```powershell
npm.cmd run dev:all
```

也可只启动后端（需先安装 Django）：

```powershell
python -m pip install -r backend/requirements.txt
npm.cmd run dev:backend
```

后端管理页使用 Django 自带 Admin。访问 `/admin/`，旧入口 `/login` 会跳转到 Django 登录页；管理页右上角“查看站点”及根地址会打开前端（默认 `http://<当前主机>:5173`，可通过 `FRONTEND_URL` 配置）。后台以独立 `username` 登录，手机号作为单独的联系字段；前端注册和登录 API 仍使用手机号。已有账号迁移时会先以原手机号填充 `username`，管理员可在用户编辑页修改。密码可从用户详情页的 Django 密码修改入口重置；独立的“注册用户”导航仅隐藏，底层同步数据仍保留。创建管理员账号时会分别提示输入用户名、手机号和密码：

```powershell
python backend/manage.py createsuperuser
```

Django 后端测试：

```powershell
npm.cmd run test:backend
```

### 微信扫码 / 自动识别接口

- `src/utils/api.js` 已提供 `wechatScanAuth(ticket)` 与 `wechatAutoAuth(code)`。
- 微信扫码与自动识别需要配置微信开放平台 / 小程序凭证；未配置时暂不支持微信认证，手机号注册登录与全部记账数据交互由 Django 提供。
- 登录页会自动识别微信环境，并仅在微信环境中显示扫码 / 自动识别按钮。
- 后端校验成功后，前端会把账号写入独立账号上下文，并保存返回的 token。

> 同机 `C:\APP小程序\app-vue3\backend` 是一套可参考的 Django + SQLite 后端（含 accounts / finance 应用），可作为接口设计与部署参考。

---

## 八、数据层冒烟测试

`src/utils/store.js` 是纯逻辑数据层，可用 Node 直接跑断言（无需微信开发者工具）：

```powershell
# 在项目根目录 C:\APP小程序\Grant 下（PowerShell）
node node_modules/esbuild/bin/esbuild scripts/smoke-test.mjs --bundle --platform=node --format=esm --outfile=scripts/.smoke-bundle.mjs
node scripts/.smoke-bundle.mjs
# 跑完可删除临时产物 scripts/.smoke-bundle.mjs
```

> 注意：bundle 输出路径请使用项目内相对路径（如 `scripts/.smoke-bundle.mjs`）；输出到系统临时目录的绝对路径在本机曾出现打包失败。

覆盖：示例数据初始化、记账 / 余额联动、非法输入拦截、删除回滚、预算、分类占比、近 6 月趋势、按日分组、收支分类增删、记事本（增删改查 / 置顶 / 关键词搜索 / 分类筛选 / 排序 / 笔记分类增删 / 导入导出 / 清空）、JSON 导入导出、清空。当前共 **53 项断言全部通过**。

---

## 九、常见问题

1. **微信开发者工具提示 AppID 无效**：使用测试号，或在 `src/manifest.json` 的 `mp-weixin.appid` 填入真实 AppID 后重新 `npm run dev:mp-weixin`。
2. **真机无法请求本地后端**：手机与电脑需同一局域网，`VITE_API_BASE_URL` 用电脑局域网 IP（如 `http://192.168.x.x:8000`），并在开发者工具勾选「不校验合法域名」。
3. **修改代码后小程序没更新**：确认 `npm run dev:mp-weixin` 处于 watch 运行状态；微信开发者工具点击「编译」或开启「自动预览」。
4. **依赖安装慢 / 失败**：可切换 npm 镜像 `npm config set registry https://registry.npmmirror.com` 后重新 `npm install`。
5. **底部导航遮挡内容**：主页面根节点已按 `safeAreaBottom` 预留底部高度；自定义导航栏已适配状态栏与微信右上角胶囊按钮。
6. **记事本入口在哪**：首页快捷宫格下方的「记事本」入口卡，或「我的 → 常用功能 → 记事本」；记事本为二级页面，不占用底部导航。
7. **改了 `.css` 没生效**：确认 `.vue` 末尾是 `<style src="./同名.css"></style>` 且文件名 / 相对路径一致；重新执行 `npm run dev:mp-weixin`（watch 会自动重编译），并在微信开发者工具点「编译」。
#   G r a n t - b l o g  
 #   G r a n t - b l o g  
 # Grant-kuan
#   G r a n t - b l o g  
 