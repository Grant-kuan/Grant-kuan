// Node 环境下模拟 uni.storage，供数据层冒烟测试使用
const memory = new Map()

globalThis.uni = {
  getStorageSync(key) {
    return memory.has(key) ? memory.get(key) : ''
  },
  setStorageSync(key, value) {
    memory.set(key, value)
  },
  removeStorageSync(key) {
    memory.delete(key)
  },
  clearStorageSync() {
    memory.clear()
  },
  request(options) {
    const url = options.url || ''
    const isRegister = url.includes('/auth/register/')
    const data = isRegister
      ? {
          ok: true,
          user: {
            id: `server-${options.data.phone}`,
            phone: options.data.phone,
          },
          token: 'server-registration-token',
        }
      : options.method === 'GET'
        ? { ok: true, snapshot: null }
        : { ok: true }
    if (typeof options.success === 'function') {
      options.success({ statusCode: isRegister ? 201 : 200, data })
    }
  },
}
