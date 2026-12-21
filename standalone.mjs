// standalone.mjs — 不进 DSH 也能用的独立看板：起一个只监听 127.0.0.1 的 HTTP 服务。
// 用法：node standalone.mjs [port] [--root <工作区根>]   （默认 port 8765）
//       工作区根也可用环境变量 SIMDESK_ROOT；没给就报错退出（不猜默认目录）。
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createSimdesk } from './core.js'
import { makeHandler } from './routes.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
let rootArg = process.env.SIMDESK_ROOT || ''
const rest = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--root') { rootArg = argv[++i] || ''; continue }
  rest.push(argv[i])
}
if (!rootArg) {
  console.error('[simdesk] 需要工作区根目录：node standalone.mjs [port] --root <dir>（或设环境变量 SIMDESK_ROOT）')
  process.exit(2)
}
const port = Number(rest[0] || 8765)
const core = createSimdesk({ root: rootArg, python: process.env.SIMDESK_PY || undefined })
const handler = makeHandler(core, { appHtmlPath: join(HERE, 'app.html'), appCssPath: join(HERE, 'app.css') })
const server = http.createServer(handler)
server.listen(port, '127.0.0.1', () => {
  console.log('[simdesk] http://127.0.0.1:' + port + '/api/simdesk/app  (root=' + core.root + ')')
})
