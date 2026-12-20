import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Stage } from '../src/domain/order.ts'
import { openStore, sessionSeconds } from './store.ts'

type OrderRequest = { Params: { number: string }; Querystring: { stage?: Stage } }
type ReviewRequest = OrderRequest & { Params: { id: string }; Body: { checked: boolean } }

const querystring = {
  type: 'object',
  properties: { stage: { type: 'string', enum: ['A', 'B', 'C', 'D'] } },
  additionalProperties: false,
}
const reviewBody = {
  type: 'object',
  required: ['checked'],
  properties: { checked: { type: 'boolean' } },
  additionalProperties: false,
}

function serveFrontend(app: FastifyInstance, root: string) {
  const index = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<head>', '<head><meta name="order-api" content="/api">')
  for (const url of ['/', '/index.html']) {
    app.get(url, (_, reply) => reply.type('text/html').send(index))
  }

  // Не открываем dist целиком. В частности, /materials доступен только через API.
  app.register(fastifyStatic, { root, serve: false })
  for (const file of [
    'plazma.svg', 'licenses.txt',
    'previews/invoice-demo.webp', 'previews/invoice-100101.webp', 'previews/invoice-100102.webp',
  ]) {
    app.get('/' + file, (_, reply) => reply.sendFile(file))
  }
  for (const folder of ['assets', 'products']) {
    const allowed = folder === 'assets' ? /^[\w.-]+\.(js|css|woff2)$/ : /^[\w-]+\.webp$/
    app.get<{ Params: { file: string } }>('/' + folder + '/:file', (request, reply) => {
      const { file } = request.params
      if (!allowed.test(file)) return reply.callNotFound()
      return reply.sendFile(folder + '/' + file)
    })
  }
}

export function createApp({ dbPath, distDir }: { dbPath: string; distDir?: string }) {
  const app = Fastify({
    bodyLimit: 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  })
  if (distDir) serveFrontend(app, distDir)
  const store = openStore(dbPath)
  app.addHook('onClose', async () => store.close())
  app.register(cookie)
  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store')
  })

  function session(request: FastifyRequest, reply: FastifyReply) {
    const current = request.cookies.order_session
    if (store.hasSession(current)) return current
    const id = store.createSession()
    reply.setCookie('order_session', id, {
      path: '/api', httpOnly: true, sameSite: 'strict',
      secure: request.protocol === 'https', maxAge: sessionSeconds,
    })
    return id
  }

  app.get('/api/health', () => ({ ok: true }))
  app.get('/api/orders', () => store.orders)

  app.get<OrderRequest>('/api/orders/:number', { schema: { querystring } }, (request, reply) => {
    const view = store.view(request.params.number, request.query.stage ?? 'D')
    if (!view) return reply.callNotFound()
    return { view, checkedIds: store.checkedIds(session(request, reply), view) }
  })

  app.put<ReviewRequest>('/api/orders/:number/review/:id', {
    schema: { querystring, body: reviewBody },
  }, (request, reply) => {
    const { number, id } = request.params
    const view = store.view(number, request.query.stage ?? 'D')
    const item = view?.items.find(row => String(row.id) === id)
    if (!view || !item) return reply.callNotFound()
    if (item.status !== 'matched') {
      return reply.code(409).send({ error: 'Сверить можно только подобранную позицию' })
    }
    const token = request.cookies.order_session
    if (!store.hasSession(token)) {
      return reply.code(401).send({ error: 'Для сверки откройте заявку с включёнными cookie' })
    }
    store.review(token, number, item.id, request.body.checked)
    return { checkedIds: store.checkedIds(token, view) }
  })

  app.get<OrderRequest>('/api/orders/:number/invoice', { schema: { querystring } }, (request, reply) => {
    const view = store.view(request.params.number, request.query.stage ?? 'D')
    if (!view) return reply.callNotFound()
    if (!view.invoiceAvailable) return reply.code(409).send({ error: 'Счёт ещё не готов' })
    return reply.type('application/pdf')
      .header('Content-Disposition', `attachment; filename="${view.invoice.filename}"`)
      .send(store.pdf(view.number))
  })

  return app
}
