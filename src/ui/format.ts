function rubles(fraction: number) {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  })
}

const whole = rubles(0)
const withKopecks = rubles(2)
export const money = (kopecks: number) => (kopecks % 100 ? withKopecks : whole).format(kopecks / 100)

export function positions(n: number, nominative = false) {
  if (n % 100 >= 11 && n % 100 <= 14) return 'позиций'
  if (n % 10 === 1) return nominative ? 'позиция' : 'позицию'
  return [2, 3, 4].includes(n % 10) ? 'позиции' : 'позиций'
}

// В автономном HTML те же файлы встроены как data URL.
const embedded: Record<string, string> = JSON.parse(
  document.getElementById('bundled-files')?.textContent || '{}',
)

export function asset(path: string) {
  const relative = path.replace(/^\/+/, '')
  return embedded[relative] ?? import.meta.env.BASE_URL + relative
}
