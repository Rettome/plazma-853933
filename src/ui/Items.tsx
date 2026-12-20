import { useRef, useState } from 'react'
import { Check, ClipboardCheck, Clock3, Search, SearchX, Truck, X } from 'lucide-react'
import { api, saveReview, SessionRequired } from '../orderSource'
import type { Item, OrderView } from '../domain/order'
import { asset, money } from './format'

const productImages: Record<number, string> = {
  1: 'pipe', 2: 'pipe', 3: 'bend45', 4: 'bend87', 5: 'tee',
  6: 'coupling', 7: 'cap', 8: 'pipe', 9: 'valve', 10: 'tee',
}

// Не отрываем единицу длины от числа при переносе длинных названий.
function productName(name: string) {
  return name.replace(/(\d) (мм|м)$/u, '$1\u00a0$2')
}

function normalizeSearch(text: string) {
  return text.toLowerCase()
    .replace(/(\d)\s*[xх×]\s*(?=\d)/g, '$1×')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d)\s+(?=мм?(?:[.,\s]|$))/g, '$1')
    .replace(/[‐‑–—]/g, '-')
    .trim()
}

type Review = {
  checked: number[]
  saving: boolean
  change: (id: number, checked: boolean) => void
}

function ItemRow({ row, issued, review }: { row: Item; issued: boolean; review?: Review }) {
  const image = row.image ?? productImages[row.id]
  const checked = review?.checked.includes(row.id)
  return (
    <tr id={`item-${row.id}`} data-item-id={row.id} className={row.status} tabIndex={-1}>
      <td className="number">
        <span className="mobile">№</span>{row.id}
        {review && row.status === 'matched' && (
          <label className="review-check">
            <input type="checkbox" data-review-id={row.id} aria-label={`Позиция №${row.id} сверена`}
              checked={checked} disabled={review.saving}
              onChange={event => review.change(row.id, event.target.checked)} />
          </label>
        )}
      </td>
      <td className="requested">
        <div>
          {image && <img width="58" height="58" src={asset(`products/${image}.webp`)} alt="" />}
          <div><span className="mobile">В заявке</span>{productName(row.clientName)}</div>
        </div>
      </td>
      <td className="offer">
        <span className="mobile">Предложение поставщика</span>
        {row.status === 'matched'
          ? <>{productName(row.supplierName)}<span className="sku">{row.supplierSku}</span></>
          : <span className="waiting"><Clock3 size={15} /> Ожидает подбора</span>}
      </td>
      <td className="quantity"><span className="mobile">Количество</span>{row.quantity} {row.unit}</td>
      {row.status === 'matched'
        ? <>
          <td className="price"><span className="mobile">Цена за шт.</span>{money(row.unitPriceKopecks)}</td>
          <td className="subtotal"><span className="mobile">Сумма</span>{money(row.lineTotalKopecks)}</td>
          <td className="eta">
            <span className="mobile"><Truck size={16} /> Отгрузка</span>
            <span>{row.shippingEta.replace('-', '–').replace(' после оплаты', '')}</span>
            <span className="after">после оплаты</span>
          </td>
        </>
        : <td className="pending-text" colSpan={3}>
          Цена и срок уточняются.{issued && ' В текущий счёт не входит.'}
        </td>}
    </tr>
  )
}

type Filter = 'all' | Item['status']
type ItemsProps = {
  view: OrderView
  initialChecked: number[]
  filter: Filter
  setFilter: (filter: Filter) => void
  search: string
  setSearch: (value: string) => void
  reset: () => void
}

export function Items({ view, initialChecked, filter, setFilter, search, setSearch, reset }: ItemsProps) {
  const searchField = useRef<HTMLInputElement>(null)
  const [reviewing, setReviewing] = useState(false)
  const [checked, setChecked] = useState(initialChecked)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function change(id: number, value: boolean) {
    setSaving(true)
    setError('')
    const previous = checked
    setChecked(value ? [...checked, id] : checked.filter(itemId => itemId !== id))
    try {
      setChecked(await saveReview(view, id, value))
    } catch (reason) {
      setChecked(previous)
      setError(reason instanceof SessionRequired
        ? 'Сеанс недоступен. Разрешите cookie и обновите страницу.'
        : 'Не удалось сохранить отметку. Повторите попытку.')
    } finally {
      setSaving(false)
    }
  }

  function toggleReview() {
    setReviewing(!reviewing)
    setError('')
  }

  function showAll() {
    reset()
    searchField.current?.focus()
  }

  const { items, processedCount, totalCount, invoiceAvailable } = view
  const filters = [
    { type: 'all', name: 'Все', count: totalCount },
    { type: 'matched', name: 'Подобраны', count: processedCount },
    { type: 'pending', name: 'В подборе', count: totalCount - processedCount },
  ] as const
  const terms = normalizeSearch(search).split(/\s+/)
  const rows = items.filter(row => {
    if (filter !== 'all' && filter !== row.status) return false
    // Используем только данные, доступные на выбранном этапе.
    const text = normalizeSearch([row.clientName, row.supplierName, row.supplierSku].join(' '))
    return terms.every(term => text.includes(term))
  })
  const pendingOnly = rows.length > 0 && rows.every(row => row.status === 'pending')
  return (
    <section className="items panel" aria-labelledby="items-title">
      <div className="toolbar">
        <h2 id="items-title">Состав заявки</h2>
        <div role="group" aria-label="Фильтр по статусу" className="filters">
          {filters.map(({ type, name, count }) => (
            <button key={type} onClick={() => setFilter(type)} aria-pressed={filter === type} disabled={!count}>
              {name} <span>{count}</span>
            </button>
          ))}
        </div>
        {processedCount > 0 && <button className="review-toggle" data-testid="review-toggle"
          aria-pressed={reviewing} onClick={toggleReview} disabled={saving}>
          {reviewing ? <Check size={17} /> : <ClipboardCheck size={17} />}
          {reviewing ? 'Закончить сверку' : 'Сверить товары'}
        </button>}
        <div className="search">
          <Search size={18} />
          <input ref={searchField} type="text" inputMode="search" aria-label="Поиск по названию или артикулу"
            value={search} placeholder="Поиск по товарам" onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setSearch('') }} />
          {search && <button aria-label="Очистить поиск" onClick={() => {
            searchField.current?.focus()
            setSearch('')
          }}><X size={17} /></button>}
        </div>
      </div>
      {reviewing && <div className="review-info">
        <strong role="status">{saving ? 'Сохраняем…' : `Сверено ${checked.length} из ${processedCount}`}</strong>
        {pendingOnly ? <>
          <span>Эти позиции можно будет сверить после подбора.</span>
          <button onClick={showAll}>Показать все позиции</button>
        </> : <span>{checked.length === processedCount ? 'Все предложения сверены.' : 'Отметьте проверенные предложения.'} {api ? 'Личные отметки хранятся на сервере 30 дней.' : 'Отметки сохраняются в этом браузере.'}</span>}
        {error && <span role="alert">{error}</span>}
      </div>}
      <span className="sr-only" role="status">Найдено позиций: {rows.length}</span>
      {rows.length ? (
        <table aria-labelledby="items-title">
          <thead>
            <tr>
              <th className="number">№</th>
              <th className="requested">В заявке</th>
              <th className="offer">Предложение поставщика</th>
              <th className="quantity">Кол-во</th>
              <th className="price">Цена за шт.</th>
              <th className="subtotal">Сумма</th>
              <th className="eta"><Truck size={16} /> Отгрузка</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => <ItemRow key={row.id} row={row} issued={invoiceAvailable}
              review={reviewing ? { checked, saving, change } : undefined} />)}
          </tbody>
        </table>
      ) : <div className="empty">
        <SearchX size={28} />
        <p>По вашему запросу ничего не найдено</p>
        <button onClick={showAll}>Сбросить поиск и фильтр</button>
      </div>}
    </section>
  )
}
