import { useEffect, useRef, useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import type { OrderView } from '../domain/order'
import { invoiceURL } from '../orderSource'

export function DownloadInvoice({ view }: { view: OrderView }) {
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
