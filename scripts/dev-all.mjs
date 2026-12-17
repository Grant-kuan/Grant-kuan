import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')

function getLanIpv4() {
  const addresses = []
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const item of interfaces || []) {
      if (item.family === 'IPv4' && !item.internal) addresses.push(item.address)
    }
  }
  return addresses[0] || '127.0.0.1'
}

const host = process.env.APP_HOST || getLanIpv4()
const backendPort = process.env.BACKEND_PORT || '8000'
const frontendPort = process.env.FRONTEND_PORT || '5173'
const apiUrl = process.env.VITE_API_BASE_URL || `http://${host}:${backendPort}/api/v1`
const children = []

function start(command, args, env) {
  const child = spawn(command, args, {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  children.push(child)
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`${command} 已退出，退出码：${code}`)
      stopAll()
    }
  })
}

function stopAll() {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
}

process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)

console.log(`前后端使用同一 IP：${host}`)
console.log(`云服务地址：${apiUrl}`)

start(
  process.env.PYTHON || 'python',
  ['backend/run_dev.py', '--host', '0.0.0.0', '--port', backendPort],
  {
    ...process.env,
    HOST: '0.0.0.0',
    PORT: backendPort,
    DJANGO_ALLOWED_HOSTS: process.env.DJANGO_ALLOWED_HOSTS || '*',
    FRONTEND_URL: process.env.FRONTEND_URL || `http://${host}:${frontendPort}`,
    FRONTEND_PORT: frontendPort,
  },
)

start(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'dev:h5', '--', '--host', host],
  {
    ...process.env,
    VITE_API_BASE_URL: apiUrl,
  },
)
