import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { OrderView } from '../domain/order'

export function CopyPayer({ payer }: { payer: OrderView['payer'] }) {
  const [state, setState] = useState<'idle' | 'copying' | 'success' | 'manual'>('idle')
  const manual = useRef<HTMLTextAreaElement>(null)
  const text = [
    payer.name, 'ИНН ' + payer.inn, 'КПП ' + payer.kpp,
    'Адрес — ' + payer.address, 'Электронная почта — ' + payer.email,
  ].join('\n')

  async function copy() {
    setState('copying')
    try {
      await navigator.clipboard.writeText(text)
      setState('success')
    } catch {
      setState('manual')
    }
  }

  useEffect(() => {
    if (state === 'manual') {
      manual.current?.focus()
      manual.current?.select()
    }
    if (state === 'success') {
      const timer = window.setTimeout(() => setState('idle'), 3000)
      return () => clearTimeout(timer)
    }
  }, [state])

  return <div className="payer-actions">
    <p>{payer.note}</p>
    <button onClick={copy} disabled={state === 'copying'}>
      {state === 'success' ? <Check size={16} /> : <Copy size={16} />}
      <span aria-live="polite">{state === 'success' ? 'Скопировано' : 'Скопировать реквизиты'}</span>
    </button>
    {state === 'manual' && <label>
      Браузер ограничил доступ к буферу. Скопируйте выделенный текст через меню или Ctrl+C.
      <textarea ref={manual} aria-label="Реквизиты для копирования" readOnly rows={5} value={text} />
    </label>}
  </div>
}
