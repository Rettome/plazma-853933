import { buildView, type Item, type OrderView, type Stage } from './order.ts'

export type UnitTotal = { unit: string; quantity: number }

export type ShippingGroup = {
  shippingEta: string | null
  count: number
  units: UnitTotal[]
  totalKopecks: number | null
  ids: number[]
}

export type HistoryEntry = Pick<OrderView,
  'stage' | 'processedCount' | 'totalCount' | 'totalKopecks' | 'invoiceAvailable'
>

export function totalUnits(items: readonly Item[]): UnitTotal[] {
  const totals = new Map<string, number>()
  for (const { unit, quantity } of items) {
    const total = (totals.get(unit) ?? 0) + quantity
    if (!Number.isSafeInteger(total)) throw new Error('Некорректное количество товаров')
    totals.set(unit, total)
  }
  return Array.from(totals, ([unit, quantity]) => ({ unit, quantity }))
}

function groupDetails(rows: Item[]) {
  return { count: rows.length, units: totalUnits(rows), ids: rows.map(row => row.id) }
}

export function shippingGroups(items: readonly Item[]): ShippingGroup[] {
  // Условие «после оплаты» входит в срок. Объединяем только полностью совпадающие формулировки.
  const scheduled = new Map<string, Extract<Item, { status: 'matched' }>[]>()
  const pending: Item[] = []
  for (const row of items) {
    if (row.status === 'pending') {
      pending.push(row)
      continue
    }
    const group = scheduled.get(row.shippingEta)
    if (group) group.push(row)
    else scheduled.set(row.shippingEta, [row])
  }

  const groups: ShippingGroup[] = Array.from(scheduled, ([shippingEta, rows]) => ({
    ...groupDetails(rows),
    shippingEta,
    totalKopecks: rows.reduce((sum, row) => sum + row.lineTotalKopecks, 0),
  }))
  if (pending.length) {
    groups.push({ ...groupDetails(pending), shippingEta: null, totalKopecks: null })
  }
  return groups
}

const stages: Stage[] = ['A', 'B', 'C', 'D']

export function stageHistory(view: OrderView): HistoryEntry[] {
  // Достаточно текущего снимка, даже если API уже скрыл будущие предложения.
  return stages.slice(0, stages.indexOf(view.stage) + 1).map(stage => {
    const { processedCount, totalCount, totalKopecks, invoiceAvailable } = buildView(view, stage)
    return { stage, processedCount, totalCount, totalKopecks, invoiceAvailable }
  })
}
