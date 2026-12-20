import original from './data/order.json'
import full from './data/order-100101.json'
import partial from './data/order-100102.json'
import { buildView, type OrderView, type Stage } from './domain/order'
import { asset } from './ui/format'

export const examples = [
  { data: original, label: 'Исходная заявка' },
  { data: full, label: 'Все товары подобраны' },
  { data: partial, label: 'В счёте 2 из 5' },
]

export const originalNumber = original.number
export const api = document.querySelector<HTMLMetaElement>('meta[name="order-api"]')?.content
export type Selection = { number: string; stage: Stage }
export type Snapshot = { view: OrderView; checkedIds: number[] }

export function initialSelection(): Selection {
  const number = new URLSearchParams(window.location.search).get('order')
  const example = examples.find(item => item.data.number === number)
  return { number: example?.data.number ?? originalNumber, stage: 'D' }
}

function storageKey(number: string) {
  return 'plazma:review:v1:' + number
}

function localMarks(number: string): number[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(number)) ?? '[]')
    if (Array.isArray(saved)) return saved.filter(Number.isSafeInteger)
  } catch {
    // Браузер может запретить чтение localStorage, в том числе для file://.
  }
  return []
}

function visibleMarks(view: OrderView, ids: number[]) {
  return view.items.filter(row => row.status === 'matched' && ids.includes(row.id)).map(row => row.id)
}

export async function loadOrder({ number, stage }: Selection, signal: AbortSignal): Promise<Snapshot> {
  if (api) {
    const response = await fetch(`${api}/orders/${number}?stage=${stage}`, { signal })
    if (!response.ok) throw new Error('Заявка недоступна')
    const data: Snapshot = await response.json()
    if (data.view.number !== number || data.view.stage !== stage) throw new Error('Получена другая заявка')
    const view = buildView(data.view, stage)
    return { view, checkedIds: visibleMarks(view, data.checkedIds) }
  }
  const example = examples.find(item => item.data.number === number)
  const view = buildView(example?.data, stage)
  return { view, checkedIds: visibleMarks(view, localMarks(number)) }
}

export function invoiceURL(view: OrderView) {
  return api
    ? `${api}/orders/${view.number}/invoice?stage=${view.stage}`
    : asset(view.invoice.url)
}

export class SessionRequired extends Error {}

export async function saveReview(view: OrderView, id: number, checked: boolean) {
  if (api) {
    const response = await fetch(`${api}/orders/${view.number}/review/${id}?stage=${view.stage}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checked }),
    })
    if (response.status === 401) throw new SessionRequired()
    if (!response.ok) throw new Error('Отметка не сохранена')
    return visibleMarks(view, (await response.json()).checkedIds)
  }

  // Смена демонстрационного этапа может временно скрыть часть сверенных позиций.
  const marks = new Set(localMarks(view.number))
  if (checked) marks.add(id)
  else marks.delete(id)
  localStorage.setItem(storageKey(view.number), JSON.stringify([...marks]))
  return visibleMarks(view, [...marks])
}
