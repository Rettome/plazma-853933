export type Stage = 'A' | 'B' | 'C' | 'D'

const pendingOffer = {
  status: 'pending',
  supplierName: null,
  supplierSku: null,
  unitPriceKopecks: null,
  lineTotalKopecks: null,
  shippingEta: null,
} as const

type Offer = {
  status: 'matched'
  supplierName: string
  supplierSku: string
  unitPriceKopecks: number
  lineTotalKopecks: number
  shippingEta: string
}

export type Item = {
  id: number
  clientName: string
  image?: string
  quantity: number
  unit: string
} & (Offer | typeof pendingOffer)

export type OrderView = {
  number: string
  stage: Stage
  payer: ReturnType<typeof readPayer>
  invoice: ReturnType<typeof readInvoice>
  invoiceAvailable: boolean
  paymentStatus: 'unpaid'
  currency: 'RUB'
  items: Item[]
  processedCount: number
  totalCount: number
  totalKopecks: number | null
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('В заявке отсутствуют обязательные данные')
  }
  return value as Record<string, unknown>
}

function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Пустое поле заявки')
  return value
}

function positiveInteger(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error('Некорректное число в заявке')
  }
  return value
}

function readPayer(value: unknown) {
  const payer = record(value)
  const inn = text(payer.inn)
  const kpp = text(payer.kpp)
  if (payer.isFictional !== true || !/^\d{10}$/.test(inn) || !/^\d{9}$/.test(kpp)) {
    throw new Error('Проверьте реквизиты учебного плательщика')
  }
  return {
    name: text(payer.name),
    inn,
    kpp,
    address: text(payer.address),
    email: text(payer.email),
    isFictional: payer.isFictional,
    note: text(payer.note),
  }
}

function readInvoice(value: unknown) {
  const invoice = record(value)
  const filename = text(invoice.filename)
  const url = text(invoice.url)
  if (invoice.isTraining !== true || !/^[\w-]+\.pdf$/.test(filename) || url !== '/materials/' + filename) {
    throw new Error('Проверьте данные учебного счёта')
  }
  return {
    number: text(invoice.number),
    filename,
    url,
    isTraining: invoice.isTraining,
    note: text(invoice.note),
  }
}

function readItem(value: unknown): Item {
  const item = record(value)
  const request = {
    id: positiveInteger(item.id),
    ...(typeof item.image === 'string' && /^[a-z0-9]+$/i.test(item.image) ? { image: item.image } : {}),
    clientName: text(item.clientName),
    quantity: positiveInteger(item.quantity),
    unit: text(item.unit),
  }

  if (item.status === 'pending') {
    for (const [field, expected] of Object.entries(pendingOffer)) {
      if (item[field] !== expected) throw new Error('У неподобранной позиции есть предложение')
    }
    return { ...request, ...pendingOffer }
  }
  if (item.status !== 'matched') throw new Error('Неизвестный статус позиции')

  const unitPriceKopecks = positiveInteger(item.unitPriceKopecks)
  const lineTotalKopecks = positiveInteger(item.lineTotalKopecks)
  if (request.quantity * unitPriceKopecks !== lineTotalKopecks) {
    throw new Error('Неверная сумма по позиции №' + request.id)
  }
  return {
    ...request,
    status: item.status,
    supplierName: text(item.supplierName),
    supplierSku: text(item.supplierSku),
    shippingEta: text(item.shippingEta),
    unitPriceKopecks,
    lineTotalKopecks,
  }
}

function summarize(items: Item[]) {
  let processedCount = 0
  let sum = 0
  for (const item of items) {
    if (item.status === 'matched') {
      processedCount++
      sum += item.lineTotalKopecks
    }
  }
  if (!Number.isSafeInteger(sum)) throw new Error('Сумма заявки слишком велика')
  return { processedCount, totalCount: items.length, totalKopecks: processedCount ? sum : null }
}

// Снимки промежуточного подбора привязаны к номерам позиций, а не порядку в таблице.
const selectionLimit: Record<string, number> = { '853933': 7, '100101': 2, '100102': 1 }

export function buildView(input: unknown, stage: Stage): OrderView {
  const order = record(input)
  if (!['A', 'B', 'C', 'D'].includes(stage)) throw new Error('Неизвестный этап заявки')
  if (order.currency !== 'RUB' || order.paymentStatus !== 'unpaid') {
    throw new Error('Неподдерживаемые параметры оплаты')
  }
  if (!Array.isArray(order.items) || !order.items.length) throw new Error('В заявке нет позиций')

  // Сверяем полный расчёт до скрытия предложений, в том числе при просмотре ранних этапов.
  const source = Array.from(order.items, readItem)
  if (new Set(source.map(item => item.id)).size !== source.length) {
    throw new Error('Номера позиций повторяются')
  }
  const totals = summarize(source)
  if (
    totals.totalCount !== order.totalCount ||
    totals.processedCount !== order.processedCount ||
    totals.totalKopecks !== order.totalKopecks
  ) {
    throw new Error('Расчёт по позициям расходится с итогами заявки')
  }

  const number = text(order.number)
  const lastMatchedIdAtSelection = selectionLimit[number] ?? 0
  const items = source.map(item =>
    stage === 'A' || (stage === 'B' && item.id > lastMatchedIdAtSelection)
      ? { ...item, ...pendingOffer }
      : item,
  )
  return {
    number,
    stage,
    payer: readPayer(order.payer),
    invoice: readInvoice(order.invoice),
    invoiceAvailable: stage === 'D',
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    items,
    ...summarize(items),
  }
}
