# 1.1.8 从云打包到上线部署 · 端到端步骤备忘

> 适用：uni-app Vue3 三端 + Django/MySQL 记账本。基线本地提交 `c25ea33`，版本 **1.1.8 / 118**。
> 纪律顺序：**APK 先上传就位、HEAD 200，再切后端版本号**；代码与迁移先于 H5/APK 切换上线。
> 本文所有路径、端口、账号均按 2026-12-21 线上真实环境核对。

## 〇、环境速查表（真实值）

| 项 | 值 |
| --- | --- |
| 本地项目根（Windows） | `C:\APP小程序\Grant` |
| HBuilderX CLI | `D:\HBuilderX\cli.exe` |
| DCloud 账号 | `jkuanh@163.com` |
| HBuilderX 项目名 | `Grant(UniApp_VUE)` |
| 安卓包名 | `com.grant.jizhang`（minSdk 21 / targetSdk 30） |
| uni appid | `__UNI__B3C3B1F` |
| 服务器 SSH | `root@120.55.12.171`，私钥 `C:\Users\jkuan\.ssh\blog_deploy`（BatchMode 免密） |
| 服务器代码仓 | `/opt/Grant/Grant-kuan` |
| 后端目录 | `/opt/Grant/Grant-kuan/backend`（`manage.py` 在这一层） |
| 后端 venv | `/opt/Grant/Grant-kuan/.venv/bin/python`（python3.11） |
| 后端环境文件 | `/opt/Grant/Grant-kuan/.env`（600 root:root） |
| H5 静态目录 | `/opt/Grant/h5/`（`index.html` + `assets/` + `static/`） |
| APK 目录 | `/opt/Grant/apk/` |
| systemd 服务 | `Grant.service`（User=root，gunicorn `127.0.0.1:8002`，3 worker，timeout 60） |
| nginx 站点配置 | `/etc/nginx/conf.d/moneyledger.conf` |
| API 基址 | `https://api.zxtselect.com/api/v1` |
| 健康检查 | `https://api.zxtselect.com/api/v1/health` |
| 版本接口 | `https://api.zxtselect.com/api/v1/app-version/` |
| 目标 APK 文件名 | `grant-jizhang-1.1.8.apk` |
| 目标下载链接 | `https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk` |
| 数据库 | 库名 `backend`；业务账号 `grant_app`（**仅 DML，无 DDL**）；本地经 SSH 隧道 13306，服务器本机 3306 |

> 服务器不能直连 GitHub 443（`github.com` 出口阻断），代码同步一律走 **本地 `git bundle` 上传 → 服务器 `git fetch` bundle**，不要在服务器上 `git pull`。

---

## 阶段 A · 打包前本地检查

### A1. 确认源码基线干净、版本一致

PowerShell（`C:\APP小程序\Grant`）：

```powershell
cd C:\APP小程序\Grant
git status -s            # 应为空；若有未提交改动先确认
git log --oneline -1     # 应为 c25ea33
```

版本口径核对（三处应一致 1.1.8 / 118）：

```powershell
# src/manifest.json
$m = Get-Content src\manifest.json -Raw | ConvertFrom-Json
"versionName=$($m.versionName) versionCode=$($m.versionCode) packagename=$($m.'app-plus'.distribute.android.packagename)"
# package.json version
(Get-Content package.json -Raw | ConvertFrom-Json).version
```

### A2. 重建 App 与 H5 产物

```powershell
npm run build:app        # 产物 dist\build\app（CLI 只出 JS 资源，不产 APK）
npm run build:h5         # 产物 dist\build\h5
```

- 两者均应看到 `DONE Build complete`，无 ERROR。
- 已知不阻塞 WARNING：nvue `min-height / min-width / align-self / letter-spacing`，可忽略。
- 微信小程序 **暂缓**：本轮不跑 `build:mp-weixin`，全部修改完成后再统一构建。

### A3. CLI 登录态与项目导入

```powershell
& 'D:\HBuilderX\cli.exe' user info        # 应输出 jkuanh@163.com
& 'D:\HBuilderX\cli.exe' project list      # 应看到 Grant(UniApp_VUE)
```

- HBuilderX 主进程须在运行（CLI 依赖已打开的主进程）。若 CLI 无响应，先启动 HBuilderX，等 10–20s 插件加载再继续。

---

## 阶段 B · 提交 Android 云打包

### B1. 提交任务（云端证书，传统打包）

```powershell
& 'D:\HBuilderX\cli.exe' pack `
  --project "C:\APP小程序\Grant" `
  --platform android `
  --android.packagename com.grant.jizhang `
  --android.androidpacktype 3 `
  --json true
```

参数说明：

- `--android.androidpacktype 3`：DCloud 云端证书（非自定义基座、非离线 SDK）。
- `--json true` / `--safemode true` 等布尔参数**必须显式写 `true`/`false`**，只写参数名会报「类型为 boolean 值必须为 true 或 false」。
- 本次改动含原生/模块层接线，用**传统打包**；未改 manifest 原生模块/SDK 时，下次可加 `--safemode true` 安心打包（速度更快，但同样消耗 1 个打包个数）。

### B2. 轮询打包状态

```powershell
# 按时间倒序列历次任务，最新一条即本次；状态：准备打包 / 正在云端打包 / 打包成功 / 失败
& 'D:\HBuilderX\cli.exe' pack status --project "C:\APP小程序\Grant" --json true
```

成功行带临时下载地址：`https://app.liuyingyong.cn/build/download/<uuid>`（**限下载 5 次**，不要反复重试）。

### B3. 按 ticket 取单个任务产物

```powershell
& 'D:\HBuilderX\cli.exe' pack artifact --project "C:\APP小程序\Grant" --ticket <uuid> --json true
```

### B4. 配额耗尽的判定

若返回「你今天已打包很多次了……」：说明当日免费打包次数未恢复，**停止重试**，安心打包同样会被拦。线上维持上一在位版本自洽状态，待次日配额重置或充值打包个数后再从阶段 B 接续。

---

## 阶段 C · 下载 APK 并本地校验

### C1. 落地本地正式包

```powershell
cd C:\APP小程序\Grant
$url = '<阶段 B2 得到的临时下载地址>'
$apk = 'dist\release\apk\grant-jizhang-1.1.8.apk'
& C:\Windows\System32\curl.exe -L --connect-timeout 20 -s -o $apk $url
Get-Item $apk | Select-Object Name,@{N='MB';E={[math]::Round($_.Length/1MB,2)}},LastWriteTime
```

### C2. 文件头与完整性

```powershell
# 前 4 字节应为 50 4B 03 04（APK 本质是 ZIP）
$b = [System.IO.File]::ReadAllBytes($apk)[0..3]
($b | ForEach-Object { $_.ToString('X2') }) -join ' '
# 记录大小与 MD5（留档，便于与服务器端比对）
(Get-FileHash $apk -Algorithm MD5).Hash
```

### C3. 解包核验业务 JS

```powershell
$ex = 'dist\cache\_apk_check_118'
Remove-Item $ex -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $ex | Out-Null
& C:\Windows\System32\tar.exe -xf $apk -C $ex 'assets/apps/__UNI__B3C3B1F/www/'
$svc = Get-ChildItem -Recurse $ex -Filter 'app-service.js' | Select-Object -First 1
```

全包 JS 汇总后核验（业务代码在 `pages/**/*.js` 分包，`app-service.js` 仅外壳）：

```powershell
$root = "$ex\assets\apps\__UNI__B3C3B1F\www"
$blob = (Get-ChildItem -Recurse $root -Filter *.js | ForEach-Object { Get-Content $_.FullName -Raw }) -join "`n"
foreach ($k in @('api.zxtselect.com','vibrate','beep','RingtoneManager','127.0.0.1:8000','192.168','xlsx','chooseFile')) {
  "{0,-22} {1}" -f $k, ([regex]::Matches($blob,[regex]::Escape($k))).Count
}
```

| 检查项 | 期望 | 说明 |
| --- | --- | --- |
| `api.zxtselect.com` | ≥1 | 生产域名在位 |
| `vibrate` / `beep` / `RingtoneManager` | ≥1 | 提醒振动 + 铃声原生通道进包 |
| `127.0.0.1:8000` / `localhost:8000` | 0 | 旧缺陷回退已消除 |
| `192.168.*` | 0 | 无内网地址 |
| `xlsx` / `XLSX` | 0 | App 包体不含 SheetJS（仅 H5 懒加载） |
| `chooseFile` | 0 | App 端已改 Native.js 原生文件选择 |

> 版本号 `1.1.8` / `118` 由原生层 manifest 提供，前端 JS 内不硬编码，在产物里搜不到属正常。
> 函数名经压缩混淆后 grep 为 0 不代表缺失；以上 ASCII 标识为进包判定锚点。

### C4. 清理临时解压

```powershell
Remove-Item $ex -Recurse -Force
```

---

## 阶段 D · 代码同步到服务器（git bundle）

> 服务器工作区当前干净，落后在旧提交 `a9fd5f8`，需快进到 `c25ea33`。

### D1. 本地生成 bundle

```powershell
cd C:\APP小程序\Grant
git bundle create deploy\grant-main.bundle main
```

### D2. 上传 bundle 到服务器临时目录

```powershell
$scp = 'C:\Windows\System32\OpenSSH\scp.exe'
& $scp -i C:\Users\jkuan\.ssh\blog_deploy -o BatchMode=yes `
  "C:\APP小程序\Grant\deploy\grant-main.bundle" `
  root@120.55.12.171:/tmp/grant-main.bundle
```

### D3. 服务器 fetch 并快进合并

```bash
ssh -i C:\Users\jkuan\.ssh\blog_deploy root@120.55.12.171
cd /opt/Grant/Grant-kuan
git fetch /tmp/grant-main.bundle main
git merge --ff-only FETCH_HEAD
git log --oneline -1        # 应为 c25ea33
git status -s              # 工作区应干净
```

- 若 `merge --ff-only` 报非快进：先核对服务器是否有本地未提交改动，**不要**强制覆盖；确认后再处理。
- 同步完成后删除临时 bundle：`rm -f /tmp/grant-main.bundle`。

---

## 阶段 E · 后端迁移（0006 nickname 字段）

### E1. 迁移现状

```bash
cd /opt/Grant/Grant-kuan
.venv/bin/python backend/manage.py showmigrations backend_api
```

当前应停在 `0005`，`0006_account_nickname` 未应用；0006 为 `Account` 加 `nickname CharField(32, blank, default='')`。

### E2. 用高权账号跑迁移（业务账号无 DDL）

业务账号 `grant_app` 仅有 DML，直接迁移会报 `(1142, "ALTER command denied to user ...")`。临时用高权账号覆盖数据库连接跑迁移（命令行环境变量优先于 `.env`，`load_dotenv` 不覆盖已存在变量）：

```bash
cd /opt/Grant/Grant-kuan/backend
# 方式一：root 高权账号覆盖（密码按实际填写；若本机 auth_socket 免密可不带 DB_PASSWORD）
DB_USER=root DB_PASSWORD='<MySQL root 密码>' ../.venv/bin/python manage.py migrate backend_api --noinput
```

备选：临时给业务账号授 DDL，跑完回收（SQL 写成 `.sql` 文件再 `mysql < file`，避免多层 SSH 引号嵌套）：

```sql
-- 授权（高权账号执行）
GRANT ALTER, CREATE, INDEX, DROP, REFERENCES ON backend.* TO 'grant_app'@'localhost';
FLUSH PRIVILEGES;
-- 迁移完成后回收
REVOKE ALTER, CREATE, INDEX, DROP, REFERENCES ON backend.* FROM 'grant_app'@'localhost';
FLUSH PRIVILEGES;
```

### E3. 核对迁移结果

```bash
cd /opt/Grant/Grant-kuan
.venv/bin/python backend/manage.py showmigrations backend_api | tail -4
# 0006 应为 [X]
.venv/bin/python backend/manage.py makemigrations --check --dry-run   # 无未生成迁移漂移
```

> 注意：模型已含新字段而表缺列时，读该表的接口会 500（不止新功能接口）。迁移落地后必须做阶段 H 的接口复验。

---

## 阶段 F · 部署 H5 静态产物

### F1. 本地产物确认

`dist\build\h5` 应为：`index.html` + `assets/`（hash 命名 JS/CSS，48 个文件）+ `static/`（6 个图片/图标）。

### F2. 服务器备份旧 H5

```bash
ssh -i C:\Users\jkuan\.ssh\blog_deploy root@120.55.12.171
mv /opt/Grant/h5 /opt/Grant/h5.bak-$(date +%Y%m%d%H%M)
mkdir -p /opt/Grant/h5
```

### F3. 上传新 H5 产物（本地 PowerShell）

```powershell
cd C:\APP小程序\Grant
$scp = 'C:\Windows\System32\OpenSSH\scp.exe'
$key = 'C:\Users\jkuan\.ssh\blog_deploy'
& $scp -i $key -o BatchMode=yes -r dist\build\h5\assets root@120.55.12.171:/opt/Grant/h5/
& $scp -i $key -o BatchMode=yes -r dist\build\h5\static root@120.55.12.171:/opt/Grant/h5/
& $scp -i $key -o BatchMode=yes dist\build\h5\index.html root@120.55.12.171:/opt/Grant/h5/
```

### F4. 服务器校正属主权限

```bash
chown -R root:root /opt/Grant/h5
find /opt/Grant/h5 -type d -exec chmod 755 {} \;
find /opt/Grant/h5 -type f -exec chmod 644 {} \;
ls -l /opt/Grant/h5 /opt/Grant/h5/assets | head
```

> H5 与 API 同源部署，前端走 `/api/v1` 由 nginx 反代后端，无需在产物里注入生产域名；`api.js` 兜底链：`VITE_API_BASE_URL` > H5 同源 `/api/v1` > 内置生产地址。

---

## 阶段 G · 上传 APK 就位（先就位，再切版本）

### G1. 上传本地已校验的 APK

```powershell
cd C:\APP小程序\Grant
$scp = 'C:\Windows\System32\OpenSSH\scp.exe'
& $scp -i C:\Users\jkuan\.ssh\blog_deploy -o BatchMode=yes `
  "dist\release\apk\grant-jizhang-1.1.8.apk" `
  root@120.55.12.171:/opt/Grant/apk/grant-jizhang-1.1.8.apk
```

### G2. 服务器权限与在位校验

```bash
ssh -i C:\Users\jkuan\.ssh\blog_deploy root@120.55.12.171
chown root:root /opt/Grant/apk/grant-jizhang-1.1.8.apk
chmod 644 /opt/Grant/apk/grant-jizhang-1.1.8.apk
ls -l /opt/Grant/apk/grant-jizhang-1.1.8.apk
md5sum /opt/Grant/apk/grant-jizhang-1.1.8.apk   # 与本地 C 阶段 MD5 比对一致
```

### G3. 下载链路 HEAD 200 确认（切版本前必须通过）

```bash
curl -sI https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk
# 期望 HTTP/1.1 200 OK；支持 Range 下载应为 206
```

> **此步未 200 之前，不要进入阶段 H 切版本号**：否则手机端检测到新版本却下载到 404 包。

---

## 阶段 H · 切版本口径并重启服务

### H1. 备份线上 `.env`

```bash
ssh -i C:\Users\jkuan\.ssh\blog_deploy root@120.55.12.171
cp /opt/Grant/Grant-kuan/.env /opt/Grant/Grant-kuan/.env.bak-$(date +%Y%m%d%H%M)
```

### H2. 修改版本相关键（其余保持不动）

编辑 `/opt/Grant/Grant-kuan/.env`：

```ini
APP_VERSION_NAME=1.1.8
APP_VERSION_CODE=118
APP_APK_URL=https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk
APP_RELEASE_NOTES=容器化四面板与滑动切Tab；统计页月度日历与当日明细；记事提醒振动铃声；注册昵称字段；账单/分类明细可点详情
APP_FORCE_UPDATE=0
APP_WGT_URL=
APP_WGT_VERSION=
```

- `APP_FORCE_UPDATE=0`：非强制；`=1` 时更新弹窗不可取消。
- `APP_WGT_URL / APP_WGT_VERSION` 留空：当前只走 APK 全量更新，不下发热更新包。
- 后端 `views.py` 默认回退值已是 1.1.8/118，`.env` 显式覆盖即可。

### H3. 重启后端服务

```bash
systemctl restart Grant.service
systemctl is-active Grant.service        # 应为 active
journalctl -u Grant.service -n 30 --no-pager   # 无启动报错、无 traceback
```

---

## 阶段 I · 上线复验

### I1. 健康检查

```bash
curl -s https://api.zxtselect.com/api/v1/health
# 期望 {"ok": true, "service": "grant-django-backend"}
```

### I2. 版本接口

```bash
curl -s https://api.zxtselect.com/api/v1/app-version/
```

期望：

```json
{
  "versionName": "1.1.8",
  "versionCode": 118,
  "apkUrl": "https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk",
  "releaseNotes": "容器化四面板与滑动切Tab；……",
  "forceUpdate": false,
  "wgtUrl": "",
  "wgtVersion": ""
}
```

### I3. APK 下载链路

```bash
curl -sI https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk   # 200
```

### I4. 业务接口抽查（避免迁移缺列导致 500）

- 浏览器/H5 打开 `https://api.zxtselect.com/`，登录、记一笔、账单列表、统计日历、记事提醒入口各走一遍。
- 后端日志：`journalctl -u Grant.service -f` 期间无 500、无 `Unknown column 'nickname'`。

### I5. 真机抽查（App）

- 安装 1.1.8 包：首页/账单/统计/我的左右滑动切 Tab、账单长列表纵向滚动、明细弹窗、日历当日明细、记事提醒振动 + 铃声、扫码回填。
- 旧 1.1.7 客户端进入应弹 1.1.8 更新提示，下载安装正常。

---

## 阶段 J · 回滚方案

| 层级 | 回滚动作 |
| --- | --- |
| APK / 版本号 | 删 1.1.8 包；`.env` 回退到 1.1.7/117、`APK_URL` 指向 `grant-jizhang-1.1.7.apk`；`systemctl restart Grant.service` |
| H5 | `rm -rf /opt/Grant/h5 && mv /opt/Grant/h5.bak-<时间戳> /opt/Grant/h5`，校正属主 |
| 后端代码 | 服务器 `cd /opt/Grant/Grant-kuan && git reset --hard <旧提交>`，重启服务 |
| 数据库迁移 | 一般不需回滚；确需回退 nickname 列：`.venv/bin/python backend/manage.py migrate backend_api 0005`（高权账号） |
| 后端配置 | 还原 `.env.bak-<时间戳>` 后重启 |

---

## 附 · 既往踩坑清单

- **CLI 只出 JS 资源**：`npm run build:app` 不产 APK；APK 必须走 HBuilderX 云打包或离线 SDK。
- **App 端文件选择**：`uni.chooseFile` 兼容性差、点击静默失败；现方案 Native.js `Intent` + `onActivityResult` + `ContentResolver` 读流，不解析 `_data` 绝对路径。
- **App 分支禁止动态 import**：iife 构建不支持 code-splitting；xlsx 仅 H5 懒加载，不得进 App 包。
- **相机权限**：不手写 `<uses-feature>` 相机声明（与 Camera 模块内置声明重复会 merger 失败）；走 manifest 的 `Camera` 模块与 permissions 列表。
- **H5 文件选择**：`<input>` 会被编译成 uni-input 组件、`.click()` 弹不出选择器；须脚本里 `document.createElement('input')` 动态创建原生 file input。
- **服务器不能直连 GitHub 443**：代码同步走 `git bundle`；不要在服务器 `git pull`。
- **迁移 DDL 权限**：业务账号仅 DML，加列/建表必须用高权账号跑 `migrate`，跑完不长期授 DDL。
- **版本号一致性**：以后端返回为准；改版本号需同步 `src/manifest.json`、`package.json`、`.env.example`、`views.py` 默认回退、测试断言与 README；`versionCode` 每次发版递增。
- **临时下载链接**：`app.liuyingyong.cn/build/download/<uuid>` 限 5 次，落地后先校验再解包，不要硬抄重试。
- **微信小程序**：本轮暂缓构建；全部修改完成后再 `npm run build:mp-weixin`，在微信开发者工具登录上传发布。
