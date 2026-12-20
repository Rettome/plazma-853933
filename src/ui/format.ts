const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export const money = (kopecks: number) => rubles.format(kopecks / 100)

// В автономном HTML те же файлы встроены как data URL.
const embedded: Record<string, string> = JSON.parse(
  document.getElementById('bundled-files')?.textContent || '{}',
)

export function asset(path: string) {
  const relative = path.replace(/^\/+/, '')
  return embedded[relative] ?? import.meta.env.BASE_URL + relative
}
