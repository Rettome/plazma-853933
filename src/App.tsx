import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { initialSelection, loadOrder, originalNumber, type Selection, type Snapshot } from './orderSource'
import { Header, OrderHeading, steps } from './ui/Header'
import { Overview } from './ui/Overview'
import { Shipping } from './ui/Shipping'
import { Items } from './ui/Items'
import { money } from './ui/format'

function OrderPage({ view, checkedIds }: Snapshot) {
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
      <OrderHeading view={view} />
      <Overview view={view} onPending={jumpToPending} />
      <Shipping view={view} />
      <Items view={view} initialChecked={checkedIds} filter={filter} setFilter={setFilter}
        search={search} setSearch={setSearch} reset={reset} />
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
  const [selection, setSelection] = useState(initialSelection)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    loadOrder(selection, controller.signal).then(result => {
      if (controller.signal.aborted) return
      document.title = `Заявка №${result.view.number} · Plazma Online`
      setSnapshot(result)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [selection])

  function choose(next: Selection) {
    if (next.number !== selection.number && window.location.protocol !== 'file:') {
      const url = new URL(window.location.href)
      if (next.number === originalNumber) url.searchParams.delete('order')
      else url.searchParams.set('order', next.number)
      window.history.replaceState(null, '', url)
    }
    setFailed(false)
    setSnapshot(null)
    setSelection({ ...next })
  }

  const view = snapshot?.view
  return (
    <>
      <Header selection={selection} onChange={choose} />
      <main className="container">
        <p role="status" className="sr-only">
          {view && <>Заявка №{view.number}. {steps.find(s => s.id === view.stage)?.title}.
            Подобрано {view.processedCount} из {view.totalCount}.
            {view.totalKopecks !== null && money(view.totalKopecks)}</>}
        </p>
        {failed ? <div className="error" role="alert">
          <h1>Не удалось открыть заявку</h1>
          <p>Проверьте подключение и повторите попытку.</p>
          <button onClick={() => choose(selection)}>Попробовать снова</button>
        </div> : snapshot
          ? <OrderPage key={snapshot.view.number + snapshot.view.stage} {...snapshot} />
          : <p className="loading" role="status">Загружаем заявку…</p>}
      </main>
    </>
  )
}
