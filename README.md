# 记账本（Grant）

Grant 是一个基于 uni-app、Vue 3 和 Django 的记账与记事应用，支持微信小程序和 H5。前端以本地数据为基础，登录后与 Django API 同步；后端使用 MySQL 保存账号、令牌、记账快照及后台管理数据。

## 功能

- **首页**：总资产、本月收入/支出/结余、预算进度、最近账单和记事本入口；问候语及颜色随时间段变化。
- **记账与账单**：记录支出/收入、分类、账户、日期、商品号（条码，可扫码回填）和备注；按月筛选流水，删除支出时同步回滚账户余额；H5 支持按当前选中年月导出账单明细 Excel（含明细流水与收入/支出/结余汇总），并可从 Excel / CSV 导入账单明细、自动匹配归类；App 端可选择手机里的微信 / 支付宝账单 CSV 导入。
- **预算与统计**：按月增加预算（同月金额累加），展示执行进度、预警和历史预算；查看分类汇总及近 6 个月趋势。
- **分类与账户**：管理收支分类和资金账户；账户支持新增、编辑、删除及余额查看。
- **记事本**：新增、编辑、删除、置顶、分类、卡片颜色及关键词搜索。
- **账号**：前端支持手机号注册/登录，以及微信小程序静默授权（openid）登录；各账号数据按用户 ID 隔离。后端 Django Admin 使用独立用户名登录，手机号作为单独字段。
- **云端同步**：本地保存后同步到后端，离线时保留本地数据；后端拒绝失效令牌时，前端清理登录状态并返回登录页。
- **单会话互斥**：同一账号同一时刻只保留一个有效登录态；后登录的端（H5/PC、App、小程序）会踢掉先登录的端，被踢端下次请求收到 401 后自动退出到登录页，PC 与 App 不可同时在线。
- **管理后台**：管理用户、API 令牌、MySQL 中的记账快照和系统设置；密码重置会撤销该用户的 API 令牌。快照按区块预览，每页最多显示 5 条。

> 前端代码有数据导入/导出等数据层能力；当前「我的」页面不提供全部数据维护操作入口。微信小程序登录通过 `uni.login` 取 code 上报后端，后端调用微信 `jscode2session` 换取 openid 并签发 API Token；H5 手机号密码登录与小程序微信登录两条入口均已打通。
>
> 账单 Excel 导入 / 导出在 **H5** 浏览器可用：账单页月份旁的「导入 Excel」「导出 Excel」按钮通过条件编译在小程序 / App 端剔除；`xlsx`（SheetJS）依赖由 H5 动态懒加载，不进入小程序 / App 包体。导出内容为当前选中年月的本地快照流水，收入记正数、支出记负数，末尾附收入合计、支出合计与结余，文件名 `账单明细-YYYY-MM.xlsx`。
>
> **App 端 CSV 导入**：账单页「导入账单」通过 `uni.chooseFile` 选择手机里的 `.csv`（微信 / 支付宝账单导出件），纯手写 CSV 解析、不引入 xlsx；解析与归类规则与 H5 一致。小程序端暂不提供导入入口。
>
> 导入兼容与导出相同的表头（日期 / 类型 / 分类 / 账户 / 金额（元）/ 商品号 / 备注），H5 支持 `.xlsx / .xls / .csv`，App 端支持 `.csv`：按分类名、账户名匹配现有分类与账户，匹配不到时支出归入「其他支出」、收入归入「其他收入」，账户缺省取第一个账户；类型缺省时按金额正负判定收支；同日期 + 类型 + 金额 + 分类 + 备注 + 条码视为重复，自动去重，汇总合计行与空金额行会跳过。记一笔时可手填商品号（条码），App / 小程序端也可调用扫码枪回填，H5 仅支持手动输入。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | uni-app、Vue 3、Vite |
| 前端数据 | Vue `reactive` 单例数据仓库、`uni.storage` |
| 后端 | Django 4.2、Django Admin、JSON API |
| 数据库 | MySQL（`mysqlclient` 驱动，`utf8mb4`） |
| 自动化检查 | Django 后端测试、Node 数据层冒烟测试、uni-app 多端构建 |

## 目录结构

```text
Grant/
├── backend/
│   ├── config/                  # Django 设置、URL、WSGI/ASGI
│   ├── backend_api/             # 模型、API、Admin、迁移和测试
│   ├── requirements.txt         # Python 依赖
│   ├── manage.py
│   └── run_dev.py               # 迁移、旧数据导入、启动开发服务
├── scripts/
│   ├── dev-all.mjs              # 同时启动前后端
│   ├── smoke-test.mjs           # 前端数据层冒烟测试
│   └── uni-mock.mjs             # Node 测试用 uni API mock
├── deploy/
│   ├── grant.service            # gunicorn systemd 单元样例
│   └── nginx-grant.conf         # Nginx HTTPS 反代与静态文件样例
├── src/
│   ├── pages/                   # 欢迎、登录、首页、账单、统计等页面
│   ├── components/              # 导航栏、底部栏、空状态组件
│   ├── styles/theme.css         # 全局设计令牌和通用样式
│   ├── utils/                   # API、账号、数据仓库、格式化和系统信息
│   ├── App.vue
│   ├── manifest.json            # uni-app 与各平台配置
│   └── pages.json               # 页面路由和导航配置
├── .env.example                 # 本地环境变量模板
├── package.json
└── README.md
```

页面和组件的 CSS 通常与 Vue 文件分开存放，并通过 `<style src="./name.css">` 引入；全局样式由 `src/main.js` 加载。

## 环境准备

- Node.js 18 或更高版本及 npm。
- Python 3.9 或更高版本。
- MySQL 服务；开发环境建议准备独立数据库和专用数据库用户。
- 微信开发者工具（开发或预览微信小程序时需要）。

安装前端依赖：

```powershell
npm install
```

安装后端依赖：

```powershell
python -m pip install -r backend/requirements.txt
```

## 配置环境变量

将项目根目录的 `.env.example` 复制为 `.env`，填入本机或部署环境的实际值。`.env` 不要提交到版本控制。

```powershell
Copy-Item .env.example .env
```

主要配置项：

| 变量 | 用途 |
| --- | --- |
| `VITE_API_BASE_URL` | 前端 API 根地址，例如 `https://api.zxtselect.com/api/v1`；可选，H5 同源部署时默认走相对路径 `/api/v1`，仅独立域名或本地开发时需要覆盖 |
| `DJANGO_SECRET_KEY` | Django 密钥；生产环境必须换成随机值 |
| `DJANGO_DEBUG` | Django 调试模式，生产环境设为 `0` |
| `DJANGO_ALLOWED_HOSTS` | 允许访问后端的主机名/IP，以逗号分隔 |
| `FRONTEND_URL` | 后台「查看站点」和后端根地址跳转目标 |
| `CORS_ALLOWED_ORIGINS` | H5 浏览器跨域白名单，逗号分隔的来源（协议+域名，不带路径）；小程序请求不带 Origin |
| `WECHAT_APPID` | 微信小程序 AppID，与 `src/manifest.json` 的 `mp-weixin.appid` 一致 |
| `WECHAT_APPSECRET` | 微信小程序 AppSecret，服务端敏感凭证，禁止入库或下发前端 |
| `DB_NAME` | MySQL 数据库名 |
| `DB_USER` / `DB_PASSWORD` | MySQL 专用用户和密码 |
| `DB_HOST` / `DB_PORT` | MySQL 地址和端口，端口通常为 `3306` |
| `DB_CONN_MAX_AGE` | Django 持久连接秒数 |
| `SESSION_TTL_DAYS` | 登录态有效期（天），默认 3；滑动续期，每次有效请求刷新最后活跃时间，长期不活跃才过期需重新登录 |

先在 MySQL 中创建数据库及专用用户，并授予该用户访问数据库的权限。推荐数据库字符集为 `utf8mb4`。运行配置使用 MySQL；数据库不可连接或配置错误时，Django 不会切换到 SQLite。

> **凭据安全：** 不要把数据库密码、`DJANGO_SECRET_KEY` 或微信 `AppSecret` 写入前端源码、`manifest.json`、小程序构建产物或提交到 Git。微信 `AppSecret` 由后端从环境变量 `WECHAT_APPSECRET` 读取，仅用于服务端 `jscode2session` 交换，不会下发到前端。若凭据曾提交或公开，请立即轮换。

## 本地开发

### 同时启动 H5 和 Django

在项目根目录运行：

```powershell
npm run dev:all
```

脚本会启动 Django 和 H5 开发服务，默认端口分别为 `8000` 和 `5173`。后端启动时会执行数据库迁移，并尝试导入旧版 Node 后端 JSON 数据。

指定局域网地址或 API 地址：

```powershell
$env:APP_HOST="192.168.1.10"
$env:VITE_API_BASE_URL="http://192.168.1.10:8000/api/v1"
npm run dev:all
```

手机调试时，手机和电脑应在同一网络；使用电脑局域网 IP，而不是手机无法访问的 `127.0.0.1`。同时检查防火墙和 MySQL 网络访问规则。

连接部署好的远端 API 时，在 PowerShell 中设置：

```powershell
$env:VITE_API_BASE_URL="https://api.zxtselect.com/api/v1"
npm run dev:all
```

该环境变量对当前 PowerShell 窗口及其启动的进程生效。

### 单独启动后端

```powershell
python backend\run_dev.py --host 0.0.0.0 --port 8000
```

该脚本会依次执行 Django 数据库迁移、尝试导入旧数据，然后启动开发服务器。健康检查地址为：

```text
http://127.0.0.1:8000/api/v1/health
```

也可以使用：

```powershell
npm run dev:backend
```

### 单独启动 H5

```powershell
npm run dev:h5
```

按终端输出打开 H5 地址。需要连接后端时，设置 `VITE_API_BASE_URL`；在没有后端连接时，前端仍可在本地存储数据，但登录及云端同步不可用。

### 微信小程序

开发构建（监听文件变化）：

```powershell
npm run dev:mp-weixin
```

然后用微信开发者工具导入 `dist/dev/mp-weixin`。正式构建：

```powershell
npm run build:mp-weixin
```

构建产物位于 `dist/build/mp-weixin`。微信小程序 AppID 配置在 `src/manifest.json` 的 `mp-weixin.appid`；修改后重新构建。AppSecret 是服务端凭据，不应添加到该文件或生成产物。

本地开发时，如需小程序访问本地后端，可按微信开发者工具版本在「详情 → 本地设置」启用开发环境的域名校验豁免。生产环境必须使用已配置合法域名的 HTTPS API。

## 构建命令

```powershell
npm run build:h5
npm run build:mp-weixin
npm run build:app
```

项目还提供支付宝、百度、QQ、抖音、小红书、快手、京东、飞书和鸿蒙等平台的 dev/build 脚本；实际支持能力以当前 uni-app 插件及平台审核要求为准。

### Android App（APK）

> CLI 只编译 App 端 JS 资源（`dist/build/app`），**不直接产出 APK**。APK 需经 HBuilderX 云打包或 DCloud 离线 SDK 工程编译，当前采用 HBuilderX 云打包。

云打包前置与步骤：

1. 安装 HBuilderX，登录 DCloud 账号；用 HBuilderX 导入本项目根目录。
2. 在 `src/manifest.json` 顶层填入 DCloud uni `appid`（首次在 HBuilderX 的 manifest 可视化界面重新获取/绑定）。安卓包名已配置为 `com.grant.jizhang`，版本 `1.1.25`（versionCode 125）。
3. 菜单「发行 → 原生 App-云打包」，平台选 Android；测试包使用 HBuilderX **公用证书**（免自备 keystore，不可用于正式上架）。正式上架再替换为自有证书（`packagename`/`keystore`/`password`/`aliasname`）。
4. 打包完成后在 HBuilderX 下载 APK，命名建议 `grant-jizhang-1.1.25.apk`。

APK 上架下载：

- 上传到服务器 `/opt/Grant/apk/`，Nginx 已配置 `/apk/` 目录直出（关闭目录列表）。
- 下载链接：`https://api.zxtselect.com/apk/<文件名>.apk`。
- 换版本时保持包名 `com.grant.jizhang` 与签名证书一致；升级需递增 `versionCode`。

### 应用内版本检测与更新

- 后端 `GET /api/v1/app-version/`（公开）返回当前发布的最新版本：`versionName`、`versionCode`、`apkUrl`、`releaseNotes`、`forceUpdate`、`wgtUrl`、`wgtVersion`；版本值由环境变量 `APP_VERSION_NAME / APP_VERSION_CODE / APP_APK_URL / APP_RELEASE_NOTES / APP_FORCE_UPDATE / APP_WGT_URL / APP_WGT_VERSION` 配置，缺省回退当前线上版本。
- **全量更新（APK）**：「我的」页进入时拉取最新版本，App 端按 `versionCode` 比对，发现新版本弹窗下载 APK 并调起安装，**无需卸载旧版**；原生层、权限、SDK 变更必须走 APK 全量安装。H5 / 小程序无安装能力，仅展示后端最新版本号。三端展示的版本号以后端返回为准，保持一致。
- **热更新（wgt）**：App 启动时静默检查 `wgtVersion`，有更新的资源包则下载 wgt、`plus.runtime.install` 安装并重启生效，无需重装 APK；wgt 只含 JS/UI 资源，不能更新原生层。`wgtUrl`/`wgtVersion` 留空表示当前没有可下发的热更新包。
- **强制更新**：`APP_FORCE_UPDATE=1`（接口 `forceUpdate=true`）时，更新弹窗不显示取消按钮、不可遮罩关闭，下载失败的浏览器兜底也不可跳过，强更状态下禁止退出登录，必须完成升级。
- 发版流程：纯前端（JS/UI）改动可只上传 wgt 包并更新 `APP_WGT_URL / APP_WGT_VERSION`；涉及原生层、权限、SDK 或版本号变更时，先递增 `src/manifest.json` 的 `versionName`/`versionCode` 云打包出新 APK 上传 `/opt/Grant/apk/`，再在后端环境变量更新 `APP_VERSION_*` 与 `APP_APK_URL`，App 端下次进入「我的」页即可检测到更新。
- 数据同步护栏：初始化（云端快照拉取确认）完成前，本地空 / 半成品快照只写本地、不上云；被动产生的空快照不会覆盖云端已有数据，避免覆盖安装、清缓存后把云端旧数据清空。仅用户主动清空 / 导入时允许同步空结构。

## 后端与账号

### Django Admin

- 后台地址：`http://127.0.0.1:8000/admin/`
- Django Admin 使用独立 `username` 登录，手机号保留为用户联系字段。
- 创建后台管理员：

  ```powershell
  python backend\manage.py createsuperuser
  ```

  按提示输入用户名、手机号和密码。不要将密码发送到聊天或写入 README。

- 修改当前管理员密码：后台登录后点击右上方「修改密码」。
- 忘记密码：在后端主机上运行 `python backend\manage.py changepassword <username>`，按提示输入新密码。
- 前端用户详情页的密码重置会撤销该用户已有 API Token；前端在识别到 401 后会退出到登录页。

### 登录方式

- H5/前端账号注册和登录 API 使用手机号及密码。
- 微信小程序通过静默授权登录：前端 `uni.login` 取临时 code，上报 `POST /api/v1/auth/wechat/login/`，后端换取 openid 后按 openid 查找或创建账号并签发 Token；该类账号不设置密码。
- Django Admin 使用独立用户名及密码。
- 两者共用 Django 账号记录，但认证入口不同；更新后台用户名不会改变前端登录方式。
- 账号级单会话：每次登录签发新 Token 前会作废该账号已有 Token，后登录的端顶掉先登录的端，不支持 PC 与 App 同时在线。

### 主要 API

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/v1/health` | 后端健康检查 |
| `GET` | `/api/v1/app-version/` | 最新客户端版本信息（公开，用于应用内更新检测） |
| `POST` | `/api/v1/auth/register/` | 前端手机号注册 |
| `POST` | `/api/v1/auth/login/` | 前端手机号登录 |
| `POST` | `/api/v1/auth/wechat/login/` | 微信小程序静默登录（body `{code}`） |
| `GET` / `PUT` / `DELETE` | `/api/v1/finance/sync/` | 当前账号的云端记账快照 |
| `GET` | `/api/v1/admin/overview/` | 管理概览（管理员 Token） |
| `POST` | `/api/v1/admin/users/` | 创建后端用户（管理员 Token） |
| `PUT` / `DELETE` | `/api/v1/admin/users/<id>/` | 更新或删除后端用户 |
| `PUT` | `/api/v1/admin/primary/` | 设置主账号 |

受保护 API 使用 `Authorization: Token <token>` 请求头。管理员 API 还会检查用户的管理员权限。

## 数据、备份与迁移

- 前端本地数据以 `grant_finance_v1:<userId>` 为键按账号隔离；API Token 也按账号保存。
- 前端先保存本地数据，再尝试同步后端；网络故障时，本地数据仍保留。
- 后端 MySQL 保存 Django 用户、API Token、登录会话、系统设置及每位用户的 `FinanceSnapshot`。
- 前端可通过数据层 JSON 导入/导出能力备份；跨设备恢复时请妥善保管备份文件。
- `backend/run_dev.py` 会调用 `import_node_data` 导入旧文件 `backend/data/grant-backend.json`。只在 Django 中还没有账号、快照或前端用户数据时导入；文件不存在时会跳过。
- 从旧 SQLite 数据库切换到 MySQL 不会自动复制 SQLite 内容。迁移前请备份数据，制定并验证单独的数据迁移方案；不要把 SQLite 文件直接当作 MySQL 数据库。

## 测试与检查

### Django 后端测试

仓库提供隔离的测试设置，使用内存 SQLite，不连接或修改配置中的运行 MySQL：

```powershell
python backend\manage.py test backend_api --settings=config.test_settings
```

需要隔离数据库时使用上述命令；`npm run test:backend` 未指定该测试设置，会根据运行环境尝试使用 MySQL 创建测试数据库。

### 前端数据层冒烟测试

在项目根目录运行：

```powershell
node node_modules\esbuild\bin\esbuild scripts\smoke-test.mjs --bundle --platform=node --format=esm --outfile=scripts\.smoke-bundle.mjs
node scripts\.smoke-bundle.mjs
Remove-Item scripts\.smoke-bundle.mjs
```

冒烟测试覆盖登录态隔离、失效 Token 退出、记账及账户余额、预算累加、分类统计、记事本、导入导出等数据层行为。

## 部署上线前检查清单

以下清单针对生产环境。不要把本机开发配置或 `.env.example` 原样用于线上。

### 1. Django 与密钥

- [ ] 在部署平台的**后端服务**配置环境变量；不要把线上 `.env` 提交到 Git。
- [ ] 设置随机且唯一的 `DJANGO_SECRET_KEY`，`DJANGO_DEBUG=0`。
- [ ] 将 `DJANGO_ALLOWED_HOSTS` 设置为实际 API 主机名（只填主机名，不带协议或路径）。
- [ ] 设置 `FRONTEND_URL` 为实际 H5 网站的 HTTPS 地址。
- [x] 数据库凭据不再内置默认值：`DB_NAME`/`DB_USER`/`DB_PASSWORD` 均由环境变量注入，缺少必需项时直接拒绝启动；上线前仍需轮换可能已暴露的数据库凭据。
- [x] 密码策略已启用 Django 内置校验器（用户相似度、最小长度 8、常见弱密码、纯数字），在后台创建用户/修改密码时生效。
- [ ] 生产安全项已在 `settings.py` 按 `DJANGO_DEBUG=0` 自动启用：HTTPS 跳转、HSTS、安全 Cookie（`SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE`）、`X-Content-Type-Options`、`Referrer-Policy`，并通过 `SECURE_PROXY_SSL_HEADER` 识别反向代理转发的 `X-Forwarded-Proto`。上线前确认反代确实转发该头、未在公网暴露 HTTP；不要盲目信任其他代理头。
- [ ] `CorsMiddleware` 已改为来源白名单：只有 `CORS_ALLOWED_ORIGINS` 内的来源才回显 `Access-Control-Allow-Origin`，陌生来源不下发跨域头。生产须把实际 H5 站点 HTTPS 地址写入 `CORS_ALLOWED_ORIGINS`，并用浏览器验证预检请求和 API 请求；小程序不带 Origin，不受此限制。

### 2. API 域名与 HTTPS

- [ ] 将 `api.zxtselect.com` 的 DNS 指向后端入口，部署有效 TLS 证书，并从公网验证证书链和续期方式。
- [ ] 反向代理只向公网开放 HTTPS；按平台需要代理到 Django WSGI 服务，不要在线上使用 `runserver` 或 `backend/run_dev.py` 作为生产进程。生产 WSGI 使用 `gunicorn`（已列入 `requirements.txt`），由 systemd 守护；仓库提供 `deploy/grant.service`（gunicorn 单元样例）与 `deploy/nginx-grant.conf`（Nginx 反代、`/static/` 直出与 HTTPS 样例），部署时按实际项目路径、用户与证书路径调整。
- [ ] 防火墙仅开放必要端口；MySQL 端口不应对公网开放，只允许应用服务连接。
- [ ] 配置日志、进程守护/自动重启、健康检查和数据库备份，并实际验证恢复流程。
- [ ] `STATIC_ROOT` 已设为 `backend/staticfiles`；部署 Django Admin 前运行 `python backend\manage.py collectstatic --noinput` 收集静态文件，并由 Web 服务器/CDN 直接提供 `STATIC_ROOT` 下的文件。

### 3. MySQL 与数据

- [ ] 创建生产专用数据库和最小权限账号，设置 `DB_NAME`、`DB_USER`、`DB_PASSWORD`、`DB_HOST`、`DB_PORT`、`DB_CONN_MAX_AGE`；使用 `utf8mb4`。
- [ ] 将 `DB_HOST` 限制为私网或受控数据库地址，并启用平台提供的网络访问控制、备份和监控。
- [ ] 迁移前确认当前数据库目标及备份；部署前运行 `python backend\manage.py migrate --plan` 检查计划，部署时运行 `python backend\manage.py migrate --noinput`。
- [ ] SQLite 到 MySQL 不会自动迁移数据；若需保留旧库，先单独制定、备份并验证数据迁移方案。
- [ ] 不要在生产环境运行测试设置或测试命令；上线测试应使用独立测试数据库。

### 4. 前端生产 API 与构建

- [ ] H5 与 API 同源部署时，前端默认用相对路径 `/api/v1`（经 Nginx `/api/` 反代），无需构建期注入；若 H5 使用独立域名，才需在构建前设置 `VITE_API_BASE_URL`（构建时变量，写入产物，不含密钥）：

  ```powershell
  $env:VITE_API_BASE_URL="https://api.zxtselect.com/api/v1"
  npm run build:h5
  npm run build:mp-weixin
  ```

- [ ] 检查构建产物没有 `localhost`、开发机局域网 IP、调试 API 地址或服务端密钥。
- [ ] 部署 H5 静态站点：把 `dist/build/h5` 上传到服务器目录（如 `/opt/grant/h5`），Nginx 用 `root` 托管 `/`（`try_files $uri $uri/ /index.html`，hash 路由兜底）、`/assets/` 直出 JS/CSS；H5 图片随 `collectstatic` 一并由 `/static/` 提供。同源部署（H5 与 API 同域）时前端不带跨域 Origin，无需额外 CORS 放行；若使用独立 H5 域名，需把该 Origin 加入 `CORS_ALLOWED_ORIGINS`。
- [ ] 微信公众平台配置与生产 API 一致的 HTTPS 服务器域名；生产构建前确认 `src/manifest.json` 中的 AppID 属于目标小程序，并关闭开发用 URL 校验豁免设置。
- [ ] 从真实网络环境分别验证 H5、微信开发者工具和已发布小程序的注册、登录、快照读取/写入及登出行为。

### 5. 微信密钥与认证

- [ ] `AppSecret` 只能保存在受控的后端环境变量/密钥管理服务（`WECHAT_APPSECRET`），绝不能放入前端源码、`manifest.json`、小程序构建产物或 Git。
- [ ] 微信小程序静默登录已实现：后端 `jscode2session` 用 code 换 openid、按 openid 找/建号并签发 Token。上线前在微信公众平台配置与生产 API 一致的服务器域名，并确认 `WECHAT_APPID`/`WECHAT_APPSECRET` 与目标小程序一致、接口错误处理（401/403）已验证。
- [ ] 若 AppSecret 曾进入 Git 或构建产物，立即在微信公众平台轮换，并检查旧密钥是否仍有效。

### 6. 管理员、发布与验收

- [ ] 使用独立、强密码的后台用户名创建管理员：`python backend\manage.py createsuperuser`；不要使用面向公众的手机号账号作为管理员。
- [ ] 确认 Admin 只可通过 HTTPS 访问；限制后台网络/账号权限，并验证密码重置后旧 API Token 失效。
- [ ] 确认生产服务由 WSGI 服务器和反向代理运行，环境变量由服务管理器注入；不要通过 `npm run dev:all` 启动线上服务。
- [ ] 部署后检查 `/api/v1/health`、Django 系统检查、日志、数据库连通性和核心登录/同步流程；确认没有待应用迁移。
- [ ] 确认备份定期执行、告警可达，并完成一次恢复演练后再宣布上线。

## 常见问题

1. **无法连接 MySQL**：确认 MySQL 服务运行、`DB_HOST`/`DB_PORT` 可达、数据库和用户已创建，且用户对该库有权限。
2. **迁移失败**：执行 `python backend\manage.py migrate --plan` 查看待迁移项和错误；先确认连接的是正确的开发/生产数据库。
3. **忘记后台用户名或密码**：用户名可由数据库管理员查找；密码通过 `changepassword <username>` 重置。
4. **手机无法连接开发机后端**：将 `VITE_API_BASE_URL` 指向电脑局域网 IP，并检查电脑防火墙与网络隔离。
5. **小程序无法访问线上 API**：确认服务为 HTTPS，且域名已加入微信公众平台的服务器域名白名单；开发模式的校验豁免不适用于生产。
6. **AppID 无效**：检查 `src/manifest.json` 的 `mp-weixin.appid`，并确认微信开发者工具使用了对应小程序账号。
7. **页面样式没有更新**：确认页面 Vue 文件通过正确的相对路径引入同名 CSS；重新运行对应构建命令并在开发者工具重新编译。
8. **健康检查返回 404**：使用 `/api/v1/health`，该路由没有末尾斜杠。
