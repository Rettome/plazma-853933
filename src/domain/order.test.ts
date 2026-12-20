import { describe, expect, it } from 'vitest'
import order from '../data/order.json'
import { buildView } from './order'

describe('Заявка покупателя', () => {
  it.each([
    ['A', 0, null, false],
    ['B', 7, 6_584_400, false],
    ['C', 9, 13_178_600, false],
    ['D', 9, 13_178_600, true],
  ] as const)('этап %s сохраняет запросы и открывает только готовые предложения', (
    stage, count, totalKopecks, invoiceAvailable,
  ) => {
    const view = buildView(order, stage)
    expect(view).toMatchObject({
      stage,
      number: '853933',
      totalCount: 10,
      processedCount: count,
      totalKopecks,
      invoiceAvailable,
      paymentStatus: 'unpaid',
    })
    expect(view.items).toHaveLength(10)
    for (const { id, clientName, quantity, unit, ...offer } of order.items) {
      const expected = id <= count ? offer : {
        status: 'pending',
        supplierName: null,
        supplierSku: null,
        unitPriceKopecks: null,
        lineTotalKopecks: null,
        shippingEta: null,
      }
      expect(view.items.find(item => item.id === id)).toEqual({
        id, clientName, quantity, unit, ...expected,
      })
    }
  })

  it('сохраняет реквизиты и выдаёт готовый документ на этапе D', () => {
    const view = buildView(order, 'D')
    expect(view.payer).toMatchObject({
      inn: '0000000000',
      kpp: '000000000',
      email: 'buyer@example.com',
      isFictional: true,
    })
    expect(view.invoice).toMatchObject({
      number: 'DEMO-853933',
      filename: 'invoice-demo.pdf',
      url: '/materials/invoice-demo.pdf',
      isTraining: true,
    })
    expect(view.items.at(-1)).toMatchObject({
      id: 10, clientName: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт.', status: 'pending',
    })
  })

  it('связывает предложения по номеру строки независимо от сортировки', () => {
    const items = [...order.items].reverse()
    const { items: projected, totalKopecks } = buildView({ ...order, items }, 'B')
    expect(projected.filter(row => row.status === 'matched').map(row => row.id))
      .toEqual([7, 6, 5, 4, 3, 2, 1])
    expect(totalKopecks).toBe(6_584_400)
  })

  it('не изменяет исходные данные при смене этапов', () => {
    const source = structuredClone(order)
    const current = buildView(source, 'D')
    buildView(source, 'A')
    buildView(source, 'B')
    const preparing = buildView(source, 'C')
    expect(preparing.items).toEqual(current.items)
    expect(buildView(source, 'D')).toEqual(current)
    expect(source).toEqual(order)
    expect(current.items[0]).not.toBe(source.items[0])
  })

  it('учитывает каждую копейку в ценах, суммах строк и итоге', () => {
    const source = structuredClone(order)
    const first = source.items[0]!
    first.unitPriceKopecks = 203_801
    first.lineTotalKopecks = 1_630_408
    source.totalKopecks = 13_178_608
    expect(buildView(source, 'B').totalKopecks).toBe(6_584_408)
    expect(buildView(source, 'D').totalKopecks).toBe(13_178_608)
  })
})

describe('Проверка исходных данных', () => {
  it.each([
    null,
    {},
    { ...order, items: [] },
    { ...order, currency: 'USD' },
    { ...order, paymentStatus: null },
    { ...order, totalCount: 9 },
    { ...order, processedCount: 10 },
    { ...order, totalKopecks: 13_178_601 },
    { ...order, invoice: { ...order.invoice, url: '/other.pdf' } },
    { ...order, payer: { ...order.payer, inn: 0 } },
  ])('отклоняет неполную или несогласованную заявку (случай %#)', input => {
    expect(() => buildView(input, 'D')).toThrow()
  })

  it.each([
    [1, { quantity: 0 }],
    [1, { supplierName: '' }],
    [1, { unitPriceKopecks: null }],
    [2, { id: 1 }],
    [3, { unitPriceKopecks: 41_000.1, lineTotalKopecks: 492_001.2 }],
    [7, { status: 'unknown' }],
    [8, { lineTotalKopecks: 4_870_001 }],
    [9, { shippingEta: null }],
    [10, { unitPriceKopecks: 0 }],
    [10, { supplierSku: 'DEMO-010' }],
  ] as const)('отклоняет повреждённую строку №%i даже до показа цен (%o)', (id, patch) => {
    const items = order.items.map(row => row.id === id ? { ...row, ...patch } : row)
    expect(() => buildView({ ...order, items }, 'A')).toThrow()
  })
})
