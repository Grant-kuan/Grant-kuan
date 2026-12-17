#  Grant 项目 - MySQL SSH 隧道（本地开发用）
#
#  安全组已关闭 3306 公网入方向，本地开发通过 SSH 隧道访问服务器 MySQL：
#    本地 127.0.0.1:13306  ->  服务器 127.0.0.1:3306
#  后端 .env 中 DB_HOST=127.0.0.1 DB_PORT=13306 DB_USER=grant_app。
#
#  用法：
#    1. 直接运行：  powershell -ExecutionPolicy Bypass -File scripts\db-tunnel.ps1
#    2. 或在 VS Code 终端：  .\scripts\db-tunnel.ps1
#  保持窗口开启，后端即可连库；Ctrl+C 关闭隧道。
#
#  前提：已配置 ~/.ssh/blog_deploy 密钥（与服务器 root 登录）。

$ErrorActionPreference = "Stop"

$Server   = "root@120.55.12.171"
$LocalPort  = 13306
$RemoteHost = "127.0.0.1"
$RemotePort = 3306
$Key = Join-Path $env:USERPROFILE ".ssh\blog_deploy"

if (-not (Test-Path $Key)) {
    Write-Host "[错误] 未找到 SSH 私钥：$Key" -ForegroundColor Red
    Write-Host "请确认密钥路径，或修改本脚本顶部的 `$Key。" -ForegroundColor Yellow
    exit 1
}

# 端口已被占用时给出提示（可能隧道已在运行）
$inUse = Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue
if ($inUse) {
    Write-Host "[提示] 本地端口 $LocalPort 已在监听（PID $($inUse[0].OwningProcess)），隧道可能已在运行。" -ForegroundColor Yellow
    Write-Host "       如连接异常，请先结束该进程后重试。" -ForegroundColor Yellow
    exit 0
}

Write-Host "建立 SSH 隧道：127.0.0.1:$LocalPort -> $Server`:$RemoteHost`:$RemotePort" -ForegroundColor Cyan
Write-Host "隧道运行中，请勿关闭本窗口；Ctrl+C 退出。" -ForegroundColor Green

& ssh -i $Key -N `
    -o BatchMode=yes `
    -o ExitOnForwardFailure=yes `
    -o ServerAliveInterval=30 `
    -o ServerAliveCountMax=3 `
    -o IdentitiesOnly=yes `
    -L "${LocalPort}:${RemoteHost}:${RemotePort}" `
    $Server
