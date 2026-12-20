/**
 * App(Android) 端原生文件选择封装。
 *
 * 背景：uni.chooseFile 在 App 端不被兼容（官方平台差异为 x，仅 H5 支持），
 * 点击不会拉起系统选择器。这里走 Native.js 调用系统文件选择 Intent，
 * 通过 onActivityResult 拿到 content URI，再用 ContentResolver 打开输入流读成文本。
 *
 * 仅 Android 生效；iOS 端需要原生插件，本项目暂不打包 iOS。
 */

// #ifdef APP-PLUS

const IMPORT_REQUEST_CODE = 201

/**
 * 读取 content URI 指向的文件为指定编码的文本（按行读取拼接，保留换行）。
 * @param {Object} uri android.net.Uri
 * @param {string} charset 编码名（UTF-8 / GBK）
 * @returns {Promise<string>}
 */
function readUriText(uri, charset) {
  return new Promise((resolve, reject) => {
    let reader = null
    let input = null
    try {
      const main = plus.android.runtimeMainActivity()
      const resolver = main.getContentResolver()
      // 关键：ContentResolver 是原生返回对象，必须再 importClass 代理，
      // 否则实例方法 openInputStream 不存在（报 openInputStream is not a function）。
      plus.android.importClass(resolver)
      const InputStreamReader = plus.android.importClass('java.io.InputStreamReader')
      const BufferedReader = plus.android.importClass('java.io.BufferedReader')
      input = resolver.openInputStream(uri)
      reader = new BufferedReader(new InputStreamReader(input, charset))
      const lines = []
      let line = reader.readLine()
      while (line !== null) {
        lines.push(line)
        line = reader.readLine()
      }
      resolve(lines.join('\n'))
    } catch (error) {
      reject(error instanceof Error ? error : new Error('读取文件内容失败'))
    } finally {
      try {
        if (reader) reader.close()
      } catch (e) {
        /* 忽略关闭异常 */
      }
      try {
        if (input) input.close()
      } catch (e) {
        /* 忽略关闭异常 */
      }
    }
  })
}

/**
 * 读取文件文本并做编码探测：分别按 UTF-8 与 GBK 解码，取“中文表头关键词命中更多”的一份。
 * 不依赖替换字符 � 判定——Java UTF-8 容错解码可能把 GBK 字节拼成合法乱码而不出现 �。
 * 微信/支付宝导出的账单多为 GBK/ANSI，H5 导出的多为 UTF-8。
 * @param {Object} uri android.net.Uri
 * @returns {Promise<string>}
 */
function readBillText(uri) {
  const HEAD_KEYWORDS = ['交易时间', '金额', '支出', '收入', '日期', '交易对方', '商品']
  const score = (text) => HEAD_KEYWORDS.reduce((s, kw) => (text.indexOf(kw) !== -1 ? s + 1 : s), 0)
  return Promise.all([readUriText(uri, 'UTF-8'), readUriText(uri, 'GBK')]).then(([u8, gbk]) =>
    score(gbk) > score(u8) ? gbk : u8,
  )
}

/**
 * 拉起系统文件选择器，选择一个可打开的文本文件并读取为 UTF-8 文本。
 * @returns {Promise<string>} resolve 文件文本；用户取消 / 失败 reject(Error)
 */
export function pickTextFileText() {
  return new Promise((resolve, reject) => {
    if (typeof plus === 'undefined' || !plus.android) {
      reject(new Error('当前环境不支持选择文件'))
      return
    }
    let main
    try {
      main = plus.android.runtimeMainActivity()
      const Intent = plus.android.importClass('android.content.Intent')
      const Activity = plus.android.importClass('android.app.Activity')
      const intent = new Intent(Intent.ACTION_GET_CONTENT)
      intent.addCategory(Intent.CATEGORY_OPENABLE)
      // 限定 */*：部分系统对 text/csv 过滤过窄，导致微信/支付宝导出的账单选不到
      intent.setType('*/*')

      main.onActivityResult = function (requestCode, resultCode, data) {
        if (requestCode !== IMPORT_REQUEST_CODE) return
        if (resultCode !== Activity.RESULT_OK || !data) {
          reject(new Error('已取消选择文件'))
          return
        }
        let uri = null
        try {
          // 回调返回的 Intent 同样需要代理，getData() 才可用
          if (data) plus.android.importClass(data)
          uri = data.getData()
        } catch (e) {
          uri = null
        }
        if (!uri) {
          reject(new Error('未获取到所选文件'))
          return
        }
        readBillText(uri).then(resolve, reject)
      }

      main.startActivityForResult(intent, IMPORT_REQUEST_CODE)
    } catch (error) {
      reject(error instanceof Error ? error : new Error('打开文件选择器失败'))
    }
  })
}

// #endif

// #ifndef APP-PLUS
/**
 * 非 App 端占位实现：bill.vue 仅在 App 分支调用，此处仅为静态导入提供绑定，
 * 避免条件编译掏空模块后出现“未导出”告警。
 */
export function pickTextFileText() {
  return Promise.reject(new Error('当前环境不支持选择文件'))
}
// #endif
