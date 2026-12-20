import { useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

type ModalProps = {
  title: string
  trigger: ReactNode
  buttonClass: string
  label?: string
  wide?: boolean
  children: ReactNode
}

// Нативный dialog управляет фокусом и Escape. Содержимое монтируется при открытии,
// поэтому картинки счетов не запрашиваются до нажатия кнопки.
export function Modal({ title, trigger, buttonClass, label, wide, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const heading = useId()
  return <>
    <button className={buttonClass} aria-label={label} aria-haspopup="dialog" onClick={() => {
      setOpen(true)
      ref.current?.showModal()
    }}>{trigger}</button>
    {createPortal(
      <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-labelledby={heading}
        onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) ref.current?.close()
        }}>
        <div className="modal-layout">
          <div className="modal-title">
            <h2 id={heading}>{title}</h2>
            <button aria-label="Закрыть" onClick={() => ref.current?.close()}><X size={21} /></button>
          </div>
          {open && children}
        </div>
      </dialog>,
      document.body,
    )}
  </>
}
