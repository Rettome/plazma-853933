import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { createApp } from './app.ts'

const order = '/api/orders/853933'
const servers = new Set<ReturnType<typeof createApp>>()
const dirs: string[] = []

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'plazma-orders-'))
  dirs.push(dir)
  return dir
}

function start(dbPath = ':memory:', distDir?: string) {
  const app = createApp({ dbPath, distDir })
  servers.add(app)
  return app
}

afterEach(async () => {
  for (const app of servers) await app.close()
  servers.clear()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('показывает три примера и открывает исходное состояние по умолчанию', async () => {
  const app = start()
  expect((await app.inject('/api/health')).json()).toEqual({ ok: true })
  expect((await app.inject('/api/orders')).json()).toEqual([
    { number: '853933', processedCount: 9, totalCount: 10 },
    { number: '100101', processedCount: 3, totalCount: 3 },
    { number: '100102', processedCount: 2, totalCount: 5 },
  ])
  const response = await app.inject(order)
  expect(response.headers['cache-control']).toBe('no-store')
  expect(response.json()).toMatchObject({
    checkedIds: [],
    view: {
      number: '853933', stage: 'D', totalKopecks: 13_178_600, invoiceAvailable: true,
      paymentStatus: 'unpaid', payer: { inn: '0000000000', kpp: '000000000' },
    },
  })
})

it.each([
  ['853933', 7, 6_584_400, 13_178_600],
  ['100101', 2, 1_011_255, 1_119_015],
  ['100102', 1, 1_630_000, 1_999_000],
] as const)('формирует ранние этапы заявки №%s на сервере', async (number, count, partial, total) => {
  const app = start()
  const path = '/api/orders/' + number
  const get = async (stage: string) => (await app.inject(path + '?stage=' + stage)).json().view
  const received = await get('A')
  expect(received).toMatchObject({ processedCount: 0, totalKopecks: null, invoiceAvailable: false })
  expect(received.items[0]).toMatchObject({ supplierSku: null, unitPriceKopecks: null })
  const picking = await get('B')
  expect(picking).toMatchObject({ processedCount: count, totalKopecks: partial, invoiceAvailable: false })
  expect(picking.items[count]).toMatchObject({ status: 'pending', supplierName: null, shippingEta: null })
  expect(await get('C')).toMatchObject({ totalKopecks: total, invoiceAvailable: false })
  expect(await get('D')).toMatchObject({ totalKopecks: total, invoiceAvailable: true })
})

it('сохраняет отметки после перезапуска, изолирует сессии, заявки и этапы', async () => {
  const db = join(tempDir(), 'db', 'orders.sqlite')
  let app = start(db)
  const first = await app.inject(order)
  expect(first.headers['set-cookie']).toMatch(/HttpOnly; SameSite=Strict/)
  const cookies = { order_session: first.cookies[0].value }
  const check = async (id: number, checked: boolean) => {
    const response = await app.inject({
      method: 'PUT', url: order + '/review/' + id, cookies, payload: { checked },
    })
    expect(response.statusCode).toBe(200)
    return response.json().checkedIds
  }
  const ids = async (url: string) => (await app.inject({ url, cookies })).json().checkedIds
  expect(await check(9, true)).toEqual([9])
  expect(await check(1, true)).toEqual([1, 9])
  expect(await check(1, true)).toEqual([1, 9])
  expect(await ids(order + '?stage=A')).toEqual([])
  expect(await ids(order + '?stage=B')).toEqual([1])
  expect(await ids('/api/orders/100101')).toEqual([])
  const other = await app.inject(order)
  expect(other.json().checkedIds).toEqual([])
  expect(other.cookies[0].value).not.toBe(cookies.order_session)

  await app.close()
  servers.delete(app)
  app = start(db)
  expect(await ids(order)).toEqual([1, 9])
  expect(await check(1, false)).toEqual([9])
  expect(await check(1, false)).toEqual([9])
  expect(await check(9, false)).toEqual([])
  expect((await app.inject(order)).json().view).toEqual(first.json().view)
})

it('отклоняет неизвестные заявки, этапы, строки и некорректные отметки', async () => {
  const app = start()
  expect((await app.inject('/api/orders/123456')).statusCode).toBe(404)
  expect((await app.inject(order + '?stage=X')).statusCode).toBe(400)
  expect((await app.inject(order + '?stage=A&stage=D')).statusCode).toBe(400)
  const put = async (id: string, payload: object) =>
    (await app.inject({ method: 'PUT', url: order + '/review/' + id, payload })).statusCode
  expect(await put('1', { checked: true })).toBe(401)
  expect(await put('999', { checked: true })).toBe(404)
  expect(await put('10', { checked: true })).toBe(409)
  expect(await put('8?stage=B', { checked: true })).toBe(409)
  for (const payload of [{}, { checked: 'false' }, { checked: 1 }, { checked: true, price: 42 }]) {
    expect(await put('1', payload)).toBe(400)
  }
})

it.each([
  ['853933', 'invoice-demo.pdf'],
  ['100101', 'invoice-100101.pdf'],
  ['100102', 'invoice-100102.pdf'],
])('отдаёт исходный PDF заявки №%s только на этапе D', async (number, filename) => {
  const app = start()
  const url = '/api/orders/' + number + '/invoice'
  for (const stage of ['A', 'B', 'C']) {
    expect((await app.inject(url + '?stage=' + stage)).statusCode).toBe(409)
  }
  const response = await app.inject(url + '?stage=D')
  expect(response.statusCode).toBe(200)
  expect(response.headers['content-type']).toBe('application/pdf')
  expect(response.headers['content-disposition']).toBe('attachment; filename="' + filename + '"')
  const original = readFileSync(resolve(import.meta.dirname, '../public/materials', filename))
  expect(response.rawPayload.equals(original)).toBe(true)
})

it('добавляет признак API и раздаёт только публичные ресурсы интерфейса', async () => {
  const root = tempDir()
  for (const folder of ['assets', 'products', 'previews', 'materials']) mkdirSync(join(root, folder))
  writeFileSync(join(root, 'index.html'), '<html><head></head><body></body></html>')
  const allowed = [
    'assets/app.js', 'assets/site.css', 'assets/font.woff2', 'products/pipe.webp', 'plazma.svg', 'licenses.txt',
    'previews/invoice-demo.webp', 'previews/invoice-100101.webp', 'previews/invoice-100102.webp',
  ]
  const hidden = ['materials/invoice-demo.pdf', 'other.txt', 'assets/data.json', 'previews/other.webp']
  for (const file of [...allowed, ...hidden]) writeFileSync(join(root, file), 'fixture')
  const app = start(':memory:', root)
  for (const route of ['/', '/index.html']) {
    const response = await app.inject(route)
    expect(response.body).toContain('<head><meta name="order-api" content="/api">')
  }
  for (const file of allowed) expect((await app.inject('/' + file)).body).toBe('fixture')
  for (const file of hidden) expect((await app.inject('/' + file)).statusCode).toBe(404)
})
