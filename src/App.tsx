import { useState } from 'react'
import { ArrowUp } from 'lucide-react'
import order from './data/order.json'
import { buildView, type OrderView, type Stage } from './domain/order'
import { Header, OrderHeading, steps } from './ui/Header'
import { Overview } from './ui/Overview'
import { Items } from './ui/Items'
import { money } from './ui/format'

function OrderPage({ view }: { view: OrderView }) {
  const [filter, setFilter] = useState<'all' | 'matched' | 'pending'>('all')
  const [search, setSearch] = useState('')

  function reset() {
    setFilter('all')
    setSearch('')
  }

  function jumpToPending() {
    reset()
    const first = view.items.find(item => item.status === 'pending')
    requestAnimationFrame(() => {
      const row = document.getElementById('item-' + first?.id)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <>
      <Overview view={view} onPending={jumpToPending} />
      <Items view={view} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} reset={reset} />
      <footer>
        <span>Заявка №{view.number}</span>
        <button onClick={() => {
          document.getElementById('order-title')?.focus({ preventScroll: true })
          window.scrollTo(0, 0)
        }}>К началу <ArrowUp size={16} /></button>
      </footer>
    </>
  )
}

export default function App() {
  const [stage, setStage] = useState<Stage>('D')
  let view: OrderView
  try {
    view = buildView(order, stage)
  } catch {
    return <main className="container error">
      <h1>Не удалось показать заявку</h1>
      <p>Проверьте данные заявки или попробуйте обновить страницу позже.</p>
      <button onClick={() => window.location.reload()}>Обновить страницу</button>
    </main>
  }

  return (
    <>
      <Header stage={stage} onChange={setStage} />
      <main className="container">
        <OrderHeading view={view} />
        <p role="status" className="sr-only">
          {steps.find(s => s.id === stage)?.title}. Подобрано {view.processedCount} из {view.totalCount}.
          {view.totalKopecks !== null && money(view.totalKopecks)}
        </p>
        <OrderPage key={stage} view={view} />
      </main>
    </>
  )
}
