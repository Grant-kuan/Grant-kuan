# 1.1.8 APK 发版接续备忘

> 起因：2026-12-20 打包 1.1.8 时，DCloud 账号当日免费打包次数耗尽（传统打包、安心打包均被拦），APK 未出包。
> 本备忘记录**配额恢复后**如何从当前状态一次性完成打包、上传、切版本、复验。代码与 H5 已上线，无需再同步代码。

## 一、当前状态快照（接续前先核对）

| 项 | 状态 |
| --- | --- |
| Git 提交 | `a9fd5f8`（feat: 修复 App/H5 账单导入失效并加商品单号前缀，版本 1.1.8/118），已推 main，服务器仓库已快进到同一提交 |
| 后端代码 | 服务器 `/opt/Grant/Grant-kuan` 已是 `a9fd5f8`；`Grant.service` active；`/api/v1/health` ok |
| H5 / PC 端 | 线上已是最新产物（首页标题「记账本」、账单 chunk 含「商品单号:」前缀、动态 file 输入、无 `:8000` 回退） |
| 本地 App 产物 | `dist/build/app/app-service.js` 已保留（109,033 字节，构建于 2026-12-20 04:56），已核验通过 |
| 线上版本口径 | **保护性回退到 1.1.7/117**，APK 链接指向在位的 `grant-jizhang-1.1.7.apk`（HEAD 200）；1.1.8 包尚未上传，链接当前 404 |
| 本地工作区 | 源码基线 = `a9fd5f8`；4 个本地 IDE 定制文件未恢复（备份在会话工作区 `local-backup-118/`，收尾再还原） |

> 关键纪律：**APK 先上传就位、再切后端版本号**。顺序反了会让手机端检测到新版本却下载到 404 包。

## 二、关键路径 / 账号 / 地址速查

| 项 | 值 |
| --- | --- |
| 项目根（Windows） | `C:\APP小程序\Grant` |
| HBuilderX CLI | `D:\HBuilderX\cli.exe` |
| DCloud 账号 | `jkuanh@163.com` |
| SSH 私钥 | `C:\Users\jkuan\.ssh\blog_deploy`（BatchMode 免密） |
| 服务器 | `root@120.55.12.171` |
| 代码仓 | `/opt/Grant/Grant-kuan` |
| 后端 venv | `/opt/Grant/Grant-kuan/.venv`（python3.11） |
| 后端环境文件 | `/opt/Grant/Grant-kuan/.env`（600 root:root） |
| H5 目录 | `/opt/Grant/h5/` |
| APK 目录 | `/opt/Grant/apk/` |
| 后端服务 | `Grant.service`（gunicorn `127.0.0.1:8002`，3 worker） |
| API 基址 | `https://api.zxtselect.com/api/v1` |
| 健康检查 | `https://api.zxtselect.com/api/v1/health` |
| 版本接口 | `https://api.zxtselect.com/api/v1/app-version/` |
| uni appid | `__UNI__B3C3B1F` |
| 安卓包名 | `com.grant.jizhang`（minSdk 21 / targetSdk 30） |
| 目标 APK 文件名 | `grant-jizhang-1.1.8.apk` |
| 目标下载链接 | `https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk` |

## 三、接续步骤（配额恢复后）

### 1. 打包前检查

- HBuilderX 主进程已启动；CLI 登录态有效：

```powershell
& 'D:\HBuilderX\cli.exe' user info
& 'D:\HBuilderX\cli.exe' project list
```

应看到 `jkuanh@163.com` 与项目 `Grant(UniApp_VUE)`。

- 确认源码基线干净（无未提交定制）：

```powershell
cd 'C:\APP小程序\Grant'
& 'C:\Program Files\Git\cmd\git.exe' status --short
& 'C:\Program Files\Git\cmd\git.exe' rev-parse --short HEAD   # 应为 a9fd5f8
```

- 确认 App 产物在位且含本次改动（应见 `1.1.8`、`商品单号:`、`startActivityForResult`，且 `127.0.0.1:8000`、`chooseFile` 为 0）：

```powershell
$f = Get-ChildItem -Recurse -Filter app-service.js 'dist\build\app' | Select-Object -First 1
$t = Get-Content $f.FullName -Raw
foreach ($k in @('1.1.8','商品单号:','startActivityForResult','api.zxtselect.com','127.0.0.1:8000','chooseFile')) {
  "$k = $(([regex]::Matches($t,[regex]::Escape($k))).Count)"
}
```

> 若源码有新改动，先重新构建：`npm run build:app`。

### 2. 提交云打包（云端证书，传统打包）

```powershell
& 'D:\HBuilderX\cli.exe' pack `
  --project "C:\APP小程序\Grant" `
  --platform android `
  --android.packagename com.grant.jizhang `
  --android.androidpacktype 3 `
  --json true
```

- `--android.androidpacktype 3`：DCloud 云端证书（非自定义基座、非离线 SDK）。
- `--json` 布尔参数必须显式写 `true` / `false`，只写 `--json` 会报类型错误。
- 若仍返回「今天已打包很多次」，说明配额未恢复，**停止重试**，回到本备忘等下次；线上维持 1.1.7 自洽状态。

### 3. 轮询状态并取回产物

```powershell
# 查询打包历史与状态
& 'D:\HBuilderX\cli.exe' pack status --project "C:\APP小程序\Grant" --json true

# 成功后按 ticket 取产物（<uuid> 为状态里的任务标识）
& 'D:\HBuilderX\cli.exe' pack artifact --project "C:\APP小程序\Grant" --ticket <uuid> --json true
```

成功行带临时下载地址 `https://app.liuyingyong.cn/build/download/<uuid>`，**该地址限下载 5 次**，不要硬抄重试。

### 4. 下载后校验

落地到本地：`C:\APP小程序\Grant\dist\release\apk\grant-jizhang-1.1.8.apk`。

- 校验 ZIP 头（APK 本质是 ZIP）：前 4 字节应为 `50 4B 03 04`；记录大小与 MD5。
- 解包核验包内 `assets/apps/__UNI__B3C3B1F/www/app-service.js`：

| 检查项 | 期望值 |
| --- | --- |
| `1.1.8` | ≥1 |
| `记账本` | ≥1 |
| `商品单号:` | 1 |
| `startActivityForResult` / `ACTION_GET_CONTENT` / `openInputStream` / `BufferedReader` / `onActivityResult` / `getContentResolver` / `CATEGORY_OPENABLE` | 各 1 |
| `api.zxtselect.com` | 1 |
| `127.0.0.1:8000`、`localhost:8000` | 0 |
| `XLSX` / `xlsx` | 0（App 包体不含 SheetJS） |
| `chooseFile` | 0（已改 Native.js 原生选择） |
| `type="file"` | 0 |

### 5. 上传 APK 到服务器

```powershell
$scp = 'C:\Windows\System32\OpenSSH\scp.exe'
& $scp -i C:\Users\jkuan\.ssh\blog_deploy -o BatchMode=yes `
  "C:\APP小程序\Grant\dist\release\apk\grant-jizhang-1.1.8.apk" `
  root@120.55.12.171:/opt/Grant/apk/grant-jizhang-1.1.8.apk
```

服务器侧修正属主权限并确认可下载：

```bash
ssh -i C:\Users\jkuan\.ssh\blog_deploy root@120.55.12.171
chown root:root /opt/Grant/apk/grant-jizhang-1.1.8.apk
chmod 644 /opt/Grant/apk/grant-jizhang-1.1.8.apk
ls -l /opt/Grant/apk/grant-jizhang-1.1.8.apk
```

### 6. 切后端版本配置并重启

先备份 `.env`，再改以下键值（其余保持不动）：

```ini
APP_VERSION_NAME=1.1.8
APP_VERSION_CODE=118
APP_APK_URL=https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk
APP_RELEASE_NOTES=修复 App/H5 账单导入失效；流水商品号显示商品单号前缀；App 端原生文件选择
APP_FORCE_UPDATE=0
APP_WGT_URL=
APP_WGT_VERSION=
```

重启服务：

```bash
systemctl restart Grant.service
systemctl is-active Grant.service
```

### 7. 上线复验

```bash
# 健康检查
curl -s https://api.zxtselect.com/api/v1/health

# 版本接口应返回 1.1.8 / 118 / 1.1.8.apk
curl -s https://api.zxtselect.com/api/v1/app-version/

# APK 可下载（HEAD 200，支持 Range 206）
curl -s -I https://api.zxtselect.com/apk/grant-jizhang-1.1.8.apk
```

预期：`versionName=1.1.8`、`versionCode=118`、`apkUrl` 指向 1.1.8 包、`forceUpdate=false`、`wgtUrl/wgtVersion` 为空；APK HEAD `200`。

### 8. 收尾

- 把本地 IDE 定制文件从会话备份 `local-backup-118/` 还原回工作区（`src/manifest.json`、`src/pages/index/index.vue`、`src/pages/profile/profile.css`、`src/pages/profile/profile.vue`）；还原后 `git status` 应只剩这 4 个定制改动，不入库。
- 清理服务器 `/tmp/` 下打包临时文件（若有 bundle / tar.gz / 脚本）。
- 微信小程序产物 `dist/build/mp-weixin` 需另在微信开发者工具登录上传发布，不在本次 APK 流程内。

## 四、既往踩坑备忘（避免重蹈）

- **CLI 只出 JS 资源**：APK 必须走 HBuilderX 云打包或离线 SDK 工程；不要以为 `npm run build:app` 会直接产出 APK。
- **App 端文件选择**：`uni.chooseFile` 在 App 端兼容性为否，点击静默失败；参数名是单数 `extension`（不是 `extensions`），`type` 合法值仅 `all/video/image`。现方案为 Native.js `Intent` + `onActivityResult` + `ContentResolver` 读流。
- **分区存储**：不要解析 `_data` 绝对路径（常为 null），用 `openInputStream(uri)` 读流，`InputStreamReader(..., 'UTF-8')` + `BufferedReader` 按行读。
- **App 分支禁止动态 import**：iife 构建不支持 code-splitting，纯函数模块必须静态引入；xlsx 只在 H5 懒加载，不得进 App 包。
- **相机权限**：不要手写 `<uses-feature>` 相机声明（与 Camera 模块内置声明重复会导致 merger 失败）；权限走 `manifest.json` 的 modules `Camera` 与 permissions 列表。
- **H5 文件选择**：模板内 `<input>` 会被编译成 uni-input 组件，`.click()` 弹不出系统选择器；须在脚本里 `document.createElement('input')` 动态创建原生 file input。
- **服务器不能直连 GitHub 443**：代码同步走本地 `git bundle` 上传、服务器 `git fetch <bundle>` 后 `merge --ff-only`。本次代码已同步，正常无需再做。
- **版本号一致性**：三端展示版本号以后端返回为准；改版本号需同步 `src/manifest.json`、`package.json`、`.env.example`、后端 `views.py` 默认回退值、测试断言与 README。
