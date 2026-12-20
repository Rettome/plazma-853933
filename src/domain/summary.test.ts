import { describe, expect, it } from 'vitest'
import original from '../data/order.json'
import complete from '../data/order-100101.json'
import partial from '../data/order-100102.json'
import { buildView } from './order'
import { shippingGroups, stageHistory, totalUnits } from './summary'

const pieces = (quantity: number) => [{ unit: 'шт.', quantity }]

describe('Количество и отгрузка', () => {
  it('учитывает все 106 штук и исключает четыре неподобранных тройника из расчёта', () => {
    const { items } = buildView(original, 'D')
    expect(totalUnits(items)).toEqual(pieces(106))
    expect(shippingGroups(items)).toEqual([
      {
        shippingEta: '2-3 рабочих дня после оплаты', ids: [1, 2, 3, 4, 5, 6, 7],
        count: 7, units: pieces(90), totalKopecks: 6_584_400,
      },
      {
        shippingEta: '5-7 рабочих дней после оплаты', ids: [8, 9],
        count: 2, units: pieces(12), totalKopecks: 6_594_200,
      },
      { shippingEta: null, ids: [10], count: 1, units: pieces(4), totalKopecks: null },
    ])
  })

  it('не складывает разные единицы и не смешивает сроки с разными условиями отсчёта', () => {
    const data = structuredClone(complete)
    data.items[0].unit = 'м'
    data.items[1].shippingEta = '2-3 рабочих дня после согласования'
    const { items } = buildView(data, 'D')
    expect(totalUnits(items)).toEqual([{ unit: 'м', quantity: 6 }, ...pieces(7)])
    expect(shippingGroups(items)).toEqual([
      {
        shippingEta: '2-3 рабочих дня после оплаты', ids: [1, 3], count: 2,
        units: [{ unit: 'м', quantity: 6 }, ...pieces(4)], totalKopecks: 1_001_490,
      },
      {
        shippingEta: '2-3 рабочих дня после согласования', ids: [2], count: 1,
        units: pieces(3), totalKopecks: 117_525,
      },
    ])
  })

  it('не добавляет пустых групп и сохраняет суммы с копейками', () => {
    expect(shippingGroups([])).toEqual([])
    expect(totalUnits([])).toEqual([])
    expect(shippingGroups(buildView(complete, 'D').items)).toEqual([{
      shippingEta: '2-3 рабочих дня после оплаты', ids: [1, 2, 3], count: 3,
      units: pieces(13), totalKopecks: 1_119_015,
    }])
  })

  it('показывает ожидание последним независимо от порядка строк', () => {
    const { items } = buildView(partial, 'D')
    items.reverse()
    expect(totalUnits(items)).toEqual(pieces(15))
    expect(shippingGroups(items)).toEqual([
      {
        shippingEta: '2-3 рабочих дня после оплаты', ids: [2, 1], count: 2,
        units: pieces(7), totalKopecks: 1_999_000,
      },
      { shippingEta: null, ids: [5, 4, 3], count: 3, units: pieces(8), totalKopecks: null },
    ])
  })

  it('не раскрывает сроки и цены товаров из будущих этапов', () => {
    const received = shippingGroups(buildView(original, 'A').items)
    expect(received).toEqual([{
      shippingEta: null, count: 10, units: pieces(106), totalKopecks: null,
      ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    }])
    const picking = shippingGroups(buildView(original, 'B').items)
    expect(picking).toHaveLength(2)
    expect(picking[1]).toEqual({
      shippingEta: null, count: 3, units: pieces(16), totalKopecks: null, ids: [8, 9, 10],
    })
  })
})

describe('История выбранного этапа', () => {
  it.each([
    [original, 7, 6_584_400, 9, 13_178_600],
    [complete, 2, 1_011_255, 3, 1_119_015],
    [partial, 1, 1_630_000, 2, 1_999_000],
  ] as const)('для №$number включает только достигнутые этапы и текущий', (
    data, firstCount, firstSum, endCount, endSum,
  ) => {
    const totalCount = data.items.length
    const history = [
      { stage: 'A', processedCount: 0, totalCount, totalKopecks: null, invoiceAvailable: false },
      { stage: 'B', processedCount: firstCount, totalCount, totalKopecks: firstSum, invoiceAvailable: false },
      { stage: 'C', processedCount: endCount, totalCount, totalKopecks: endSum, invoiceAvailable: false },
      { stage: 'D', processedCount: endCount, totalCount, totalKopecks: endSum, invoiceAvailable: true },
    ] as const
    history.forEach(({ stage }, index) => {
      const view = buildView(data, stage)
      const received = buildView(JSON.parse(JSON.stringify(view)), stage)
      const expected = history.slice(0, index + 1)
      expect(stageHistory(view)).toEqual(expected)
      expect(stageHistory(received)).toEqual(expected)
      expect(received).toEqual(view)
    })
  })
})
