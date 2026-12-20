import { Clock3, Search, SearchX, Truck, X } from 'lucide-react'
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
  return text.toLowerCase().trim().replace(/\s+/g, ' ')
}

function ItemRow({ row, issued }: { row: Item; issued: boolean }) {
  const image = productImages[row.id]
  return (
    <tr id={`item-${row.id}`} data-item-id={row.id} className={row.status} tabIndex={-1}>
      <td className="number"><span className="mobile">№</span>{row.id}</td>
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
  filter: Filter
  setFilter: (filter: Filter) => void
  search: string
  setSearch: (value: string) => void
  reset: () => void
}

export function Items({ view, filter, setFilter, search, setSearch, reset }: ItemsProps) {
  const { items, processedCount, totalCount, invoiceAvailable } = view
  const filters = [
    { type: 'all', name: 'Все', count: totalCount },
    { type: 'matched', name: 'Подобраны', count: processedCount },
    { type: 'pending', name: 'В подборе', count: totalCount - processedCount },
  ] as const
  const query = normalizeSearch(search)
  const rows = items.filter(row =>
    (filter === 'all' || filter === row.status) &&
    [row.clientName, row.supplierName, row.supplierSku].some(text => text && normalizeSearch(text).includes(query)),
  )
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
        <div className="search">
          <Search size={18} />
          <input type="text" inputMode="search" aria-label="Поиск по названию или артикулу"
            value={search} placeholder="Поиск по товарам" onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setSearch('') }} />
          {search && <button aria-label="Очистить поиск" onClick={e => {
            e.currentTarget.parentElement?.querySelector('input')?.focus()
            setSearch('')
          }}><X size={17} /></button>}
        </div>
      </div>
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
            {rows.map(row => <ItemRow key={row.id} row={row} issued={invoiceAvailable} />)}
          </tbody>
        </table>
      ) : <div className="empty">
        <SearchX size={28} />
        <p>По вашему запросу ничего не найдено</p>
        <button onClick={reset}>Сбросить поиск и фильтр</button>
      </div>}
    </section>
  )
}
