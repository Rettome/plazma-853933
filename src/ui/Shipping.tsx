import { ChevronRight, Clock3, Truck } from 'lucide-react'
import type { OrderView } from '../domain/order'
import { shippingGroups, totalUnits, type UnitTotal } from '../domain/summary'
import { money, positions } from './format'
import { Modal } from './Modal'

function formatUnits(units: UnitTotal[]) {
  return units.map(({ unit, quantity }) => `${quantity} ${unit}`).join(', ')
}

export function Shipping({ view }: { view: OrderView }) {
  const groups = shippingGroups(view.items)
  const matched = view.items.filter(row => row.status === 'matched')
  const commonCondition = groups.every(group => !group.shippingEta || group.shippingEta.endsWith(' после оплаты'))
  return (
    <section className="shipping panel" aria-labelledby="shipping-title" data-testid="shipping-summary">
      <div className="shipment-overview">
        <Truck size={23} />
        <div>
          <h2 id="shipping-title">Отгрузка{commonCondition && matched.length > 0 && ' после оплаты'}</h2>
          <p>Всего <strong data-testid="unit-count">{formatUnits(totalUnits(view.items))}</strong>
            {matched.length > 0 && <> · {view.invoiceAvailable ? 'В счёте' : 'Подобрано'} {formatUnits(totalUnits(matched))}</>}
          </p>
        </div>
      </div>
      <div className="shipment-groups">
        {groups.map(({ shippingEta, units, count, ids, totalKopecks }) => {
          const period = shippingEta?.replace('-', '–')
          const short = commonCondition ? period?.replace(' после оплаты', '') : period
          const title = short ?? 'Срок уточняется'
          const quantity = formatUnits(units)
          return <div key={shippingEta ?? 'pending'} data-shipping-group="">
            <Modal title={period ? 'Отгрузка через ' + period.replace('–', '\u2060–\u2060') : 'В ожидании подбора'}
              buttonClass={shippingEta ? 'shipment' : 'shipment waiting-shipment'}
              trigger={<>
                <span>
                  <strong>{!period && <Clock3 size={15} />}{title}</strong>
                  <span>{quantity} · {totalKopecks === null ? `${count} ${positions(count, true)}` : money(totalKopecks)}</span>
                </span>
                <ChevronRight size={17} />
              </>}>
              <div className="modal-content" tabIndex={0} role="region" aria-label="Состав группы отгрузки">
                <p>Позиций в группе — {count} · {quantity}{totalKopecks !== null && <> · {money(totalKopecks)}</>}</p>
                <ul className="shipment-items">
                  {view.items.filter(item => ids.includes(item.id)).map(row => (
                    <li key={row.id}><span>№{row.id}</span><strong>{row.clientName}</strong>
                      <span>{row.quantity} {row.unit}</span>
                      {row.status === 'matched' && <strong>{money(row.lineTotalKopecks)}</strong>}
                    </li>
                  ))}
                </ul>
                <p className="modal-note">{period
                  ? 'Это срок отгрузки. Дата доставки покупателю пока неизвестна.'
                  : 'Цена и срок отгрузки появятся после подбора. Эти товары пока не входят в сумму.'}</p>
              </div>
            </Modal>
          </div>
        })}
      </div>
    </section>
  )
}
