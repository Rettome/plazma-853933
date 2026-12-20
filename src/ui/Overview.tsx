import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Check, Clock3, Download, Eye, FileText, History, Info, LoaderCircle, ZoomIn, ZoomOut } from 'lucide-react'
import type { OrderView, Stage } from '../domain/order'
import { DocumentArt } from './DocumentArt'
import { steps } from './Header'
import { Modal } from './Modal'
import { stageHistory } from '../domain/summary'
import { asset, money, positions } from './format'
import { invoiceURL } from '../orderSource'

function Timeline({ stage }: { stage: Stage }) {
  const current = steps.findIndex(step => step.id === stage)
  return (
    <ol className="timeline" aria-label="Обработка заявки">
      {steps.map(({ id, label }, i) => (
        <li key={id} className={i < current ? 'done' : ''} aria-current={i === current ? 'step' : undefined}>
          <span className="point">{i < current ? <Check size={14} strokeWidth={3.2} /> : i > current ? i + 1 : null}</span>
          <span>{i < current && <span className="sr-only">Пройдено. </span>}{label}</span>
        </li>
      ))}
    </ol>
  )
}

function DownloadInvoice({ view }: { view: OrderView }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function download() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setStatus('loading')
    const timer = window.setTimeout(() => controller.abort(), 15000)
    try {
      const response = await fetch(invoiceURL(view), { signal: controller.signal })
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
        throw new Error('Счёт недоступен')
      }
      const pdf = await response.blob()
      if (await pdf.slice(0, 5).text() !== '%PDF-') throw new Error('Неверный формат счёта')
      controller.signal.throwIfAborted()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(pdf)
      link.download = view.invoice.filename
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      setStatus('idle')
    } catch {
      setStatus('error')
    } finally {
      clearTimeout(timer)
      active.current = null
    }
  }

  return (
    <>
      <button className="download" onClick={download} disabled={status === 'loading'}>
        {status === 'loading' ? <LoaderCircle className="spinner" size={20} /> : <Download size={20} />}
        {status === 'loading' ? 'Загружаем счёт…' : 'Скачать счёт'} <span>PDF</span>
      </button>
      {status === 'error' && <p role="alert">Не удалось загрузить PDF. Попробуйте скачать ещё раз.</p>}
    </>
  )
}

function InvoicePreview({ view }: { view: OrderView }) {
  const [zoomed, setZoomed] = useState(false)
  const [failed, setFailed] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  const src = asset('previews/' + view.invoice.filename.replace(/\.pdf$/, '.webp'))
  const description = `Учебный счёт для ${view.payer.name}. Позиций — ${view.processedCount}. Итого ${view.totalKopecks === null ? 'уточняется' : money(view.totalKopecks)}.`

  return <>
    <div className="preview-page" ref={page} tabIndex={0} role="region" aria-label="Страница счёта">
      {failed
        ? <p role="alert">Не удалось открыть предпросмотр. Скачайте PDF, чтобы посмотреть счёт.</p>
        : <img alt={description} src={src} className={zoomed ? 'enlarged' : ''}
            onError={() => setFailed(true)} />}
    </div>
    <div className="preview-actions">
      {!failed && <button className="secondary-button" onClick={() => {
        setZoomed(!zoomed)
        page.current?.scrollTo(0, 0)
      }}>
        {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
        {zoomed ? 'Уменьшить' : 'Увеличить'}
      </button>}
      <DownloadInvoice view={view} />
    </div>
  </>
}

function StatusHistory({ view }: { view: OrderView }) {
  return <div className="modal-content">
    <p>Заявка №{view.number}</p>
    <ol className="history-list">
      {stageHistory(view).reverse().map(entry => {
        const current = entry.stage === view.stage
        const title = steps.find(step => step.id === entry.stage)?.title
        return <li key={entry.stage} data-history-stage={entry.stage} aria-current={current || undefined}>
          <div className="history-point">{!current && <Check size={14} strokeWidth={3} />}</div>
          <div>
            <strong>{title}</strong>{current && <span>Сейчас</span>}
            <p>Подобрано {entry.processedCount} из {entry.totalCount}
              {entry.totalKopecks !== null && <> · {money(entry.totalKopecks)}</>}
            </p>
            {entry.invoiceAvailable && <p>Счёт {view.invoice.number} доступен для скачивания.</p>}
          </div>
        </li>
      })}
    </ol>
    <p className="modal-note">Этапы смоделированы по учебной заявке. Время изменений не указано.</p>
  </div>
}

function Invoice({ view }: { view: OrderView }) {
  const { stage, invoiceAvailable, invoice, processedCount, totalKopecks, paymentStatus } = view
  const pending = view.items.filter(item => item.status === 'pending')
  const remaining = pending.length === 1 ? `позиции №${pending[0].id}` : 'остальных товаров'
  return (
    <section className="invoice panel" aria-label="Сумма и оплата">
      <div className="invoice-header">
        <h2><FileText size={18} /> {invoiceAvailable ? `Счёт ${invoice.number}` : 'Сумма заявки'}</h2>
        {invoiceAvailable && paymentStatus === 'unpaid' && <span className="unpaid">Не оплачено</span>}
      </div>
      {totalKopecks === null
        ? <p className="no-total">Цены пока уточняются</p>
        : <p className="total"><strong>{money(totalKopecks)}</strong> за {processedCount} {positions(processedCount)}</p>}
      <p className="amount-note">
        {stage === 'A' ? 'Сумма появится, когда подберём первые товары.'
          : pending.length === 0 ? 'В расчёт включены все товары из заявки.'
          : `После подбора ${remaining} сумма заявки может измениться.`}
      </p>
      {invoiceAvailable
        ? <div className="invoice-actions">
          <DownloadInvoice view={view} />
          <Modal title={`Счёт ${invoice.number}`} wide label="Предпросмотр счёта"
            buttonClass="secondary-button" trigger={<><Eye size={19} />Предпросмотр</>}>
            <InvoicePreview view={view} />
          </Modal>
        </div>
        : <div className="not-ready"><Clock3 size={18} /> {stage === 'C' ? 'Готовим PDF' : 'Счёт ещё не сформирован'}</div>}
      <p className="notice"><Info size={15} />{invoiceAvailable ? invoice.note : 'Оплата пока не требуется'}</p>
    </section>
  )
}

type OverviewProps = { view: OrderView; onPending: () => void }

export function Overview({ view, onPending }: OverviewProps) {
  const { stage, processedCount, totalCount, items } = view
  const pending = totalCount - processedCount
  const firstPending = items.find(row => row.status === 'pending')
  const scope = `на ${processedCount} ${positions(processedCount)}`
  const next = pending === 1 ? `Для позиции №${firstPending?.id} мы ещё ищем предложение.`
    : pending > 1 ? 'По остальным позициям подбор продолжается.' : 'Все товары подобраны.'
  const summary = {
    A: ['Заявка получена', 'Сверим наименования и начнём подбор товаров. От вас пока ничего не требуется.'],
    B: ['Подбираем товары', 'Уже можно проверить первые предложения. Уточним цены и сроки по остальным позициям.'],
    C: [`Готовим счёт ${scope}`, `Проверьте товары. Скоро здесь появится PDF. ${next}`],
    D: [`Счёт ${scope} готов`, `Проверьте товары и скачайте счёт. ${next}`],
  }[stage]

  return (
    <div className="overview">
      <section className="progress panel" aria-label="Статус заявки">
        <DocumentArt stage={stage} />
        <div className="progress-copy">
          <div className="counts">
            <span>Подобрано {processedCount} из {totalCount}</span>
            {pending > 0 && <button data-testid="jump-pending" onClick={onPending}>
              <Clock3 size={15} /> {pending === 1 ? 'Ожидает' : 'Ожидают'} подбора · {pending} <ArrowDown size={14} />
            </button>}
          </div>
          <h2>{summary[0]}</h2>
          <p>{summary[1]}</p>
          <Modal title="История статусов" buttonClass="history-trigger"
            trigger={<><History size={16} /> История статусов</>}>
            <StatusHistory view={view} />
          </Modal>
        </div>
        <Timeline stage={stage} />
      </section>
      <Invoice view={view} />
    </div>
  )
}
