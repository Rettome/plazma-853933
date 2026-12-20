import { useEffect, useRef, useState } from 'react'
import { Building2, Check, ChevronDown, FlaskConical, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { OrderView, Stage } from '../domain/order'
import { asset } from './format'

export const steps = [
  { id: 'A', label: 'Получена', title: 'Заявка получена' },
  { id: 'B', label: 'Подбор товаров', title: 'Подбираем товары' },
  { id: 'C', label: 'Подготовка счёта', title: 'Готовим счёт' },
  { id: 'D', label: 'Счёт готов', title: 'Счёт готов' },
] as const

type HeaderProps = {
  stage: Stage
  onChange: (stage: Stage) => void
}

export function Header({ stage, onChange }: HeaderProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const control = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function closeOutside(event: Event) {
      if (!control.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])

  function choose(next: Stage) {
    onChange(next)
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <header>
      <div className="container bar">
        <div className="branding">
          <div className="wordmark"><img width="37" height="36" src={asset('plazma.svg')} alt="" />Plazma<span>Online</span></div>
          <span className="cabinet">Кабинет покупателя</span>
        </div>
        <div className="demo" ref={control} onKeyDown={e => {
          if (e.key === 'Escape' && open) {
            setOpen(false)
            trigger.current?.focus()
          }
        }}>
          <button className="demo-trigger" data-testid="demo-trigger" ref={trigger}
            aria-expanded={open} aria-controls="stage-list" onClick={() => setOpen(!open)}>
            <SlidersHorizontal size={17} /> <span>Демо<span className="demo-detail"> · этап заявки</span></span>
            <ChevronDown className="chevron" size={16} />
          </button>
          <div hidden={!open} id="stage-list" className="menu">
            <p>Пример этапов одной заявки</p>
            {steps.map(({ id, title }, i) => (
              <button key={id} data-stage={id} aria-pressed={stage === id} onClick={() => choose(id)}>
                <span>{i + 1}</span> {title} {stage === id && <Check size={18} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {stage !== 'D' && <div className="demo-banner">
        <div className="container">
          <span>Демо · {steps.find(s => s.id === stage)?.title}</span>
          <button onClick={() => choose('D')}><RotateCcw size={15} /> К текущей заявке</button>
        </div>
      </div>}
    </header>
  )
}

export function OrderHeading({ view: { payer, number } }: { view: OrderView }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="heading">
      <div className="title-line">
        <h1 tabIndex={-1} id="order-title">Заявка №{number}</h1>
        <span className="training"><FlaskConical size={14} /> Учебные данные</span>
      </div>
      <div className="payer">
        <span><Building2 size={18} /> {payer.name}</span>
        <button aria-expanded={open} aria-controls="payer-details" onClick={() => setOpen(!open)}>
          Реквизиты <ChevronDown className="chevron" size={16} />
        </button>
      </div>
      <div id="payer-details" className="panel details" hidden={!open}>
        <dl>
          <div><dt>ИНН</dt><dd>{payer.inn}</dd></div>
          <div><dt>КПП</dt><dd>{payer.kpp}</dd></div>
          <div><dt>Адрес</dt><dd>{payer.address}</dd></div>
          <div><dt>Электронная почта</dt><dd>{payer.email}</dd></div>
        </dl>
        <p>{payer.note}</p>
      </div>
    </div>
  )
}
