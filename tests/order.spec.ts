import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const order: typeof import('../src/data/order.json') = JSON.parse(
  readFileSync('src/data/order.json', 'utf8'),
)
const stages = {
  A: { matched: 0, total: null },
  B: { matched: 7, total: 65844 },
  C: { matched: 9, total: 131786 },
  D: { matched: 9, total: 131786 },
}
type Stage = keyof typeof stages

// Сравниваем видимый текст независимо от переносов и неразрывных пробелов.
const compact = (value: string) => value.replace(/\s+/g, '').replace(/[‑–—]/g, '-')

function action(page: Page, name: RegExp) {
  return page.getByRole('link', { name }).or(page.getByRole('button', { name, disabled: false }))
}

async function selectStage(page: Page, stage: Stage) {
  await page.getByTestId('demo-trigger').press('Enter')
  await page.locator('[data-stage="' + stage + '"]').press('Enter')
  await expect(page.locator('[aria-current="step"]')).toBeVisible()
}

async function checkStage(page: Page, stage: Stage) {
  const { matched, total } = stages[stage]
  const download = action(page, /скачать сч[её]т/i)
  await expect(page.locator('[data-item-id]')).toHaveCount(10)
  await expect(action(page, /оплатить/i)).toHaveCount(0)

  const text = compact(await page.locator('body').innerText())
  expect(text).toMatch(new RegExp(matched + '(из|/)10', 'i'))
  if (total === null) expect(text).not.toContain('₽')
  else expect(text).toContain(total + '₽')
  if (matched > 0) expect(text).toMatch(/послеоплаты/i)

  if (stage === 'D') {
    await expect(download).toBeVisible()
    expect(text).toContain('DEMO-853933')
    expect(text).toMatch(/неоплачено/i)
    expect(text).toMatch(/учебн/i)
  } else {
    await expect(download).toHaveCount(0)
    await expect(page.locator('a[download], a[href*="invoice-demo.pdf"]')).toHaveCount(0)
    expect(text).not.toContain('DEMO-853933')
    expect(text).not.toMatch(/неоплачено/i)
  }

  for (const item of order.items) {
    const row = page.locator('[data-item-id="' + item.id + '"]')
    await expect(row).toBeVisible()
    const value = compact(await row.innerText())
    const check = () => expect(value, 'Этап ' + stage + ', строка №' + item.id)
    check().toContain(compact(item.clientName))
    check().toContain(item.quantity + item.unit)
    if (item.id <= matched) {
      check().toContain(compact(item.supplierName!))
      check().toContain(item.supplierSku!)
      check().toContain(item.unitPriceKopecks! / 100 + '₽')
      check().toContain(item.lineTotalKopecks! / 100 + '₽')
      check().toContain(item.id <= 7 ? '2-3' : '5-7')
    } else {
      check().toMatch(/ожидаетподбора/i)
      check().not.toMatch(/₽|DEMO-|2-3|5-7/)
      if (item.supplierName) check().not.toContain(compact(item.supplierName))
    }
  }
}

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready
    const root = document.documentElement
    const rows = document.querySelectorAll<HTMLElement>('[data-item-id]')
    return [root, ...rows].filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => el.dataset.itemId ?? 'страница')
  })
  expect(overflow, 'Горизонтальное переполнение').toEqual([])
}

for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1440, 900]] as const) {
  test('Заявка и все этапы, ' + width + ' × ' + height, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/№\s*853933/)
    await expect(page.getByText(order.payer.name).first()).toBeVisible()
    await checkStage(page, 'D')
    await checkWidth(page)
    for (const stage of ['A', 'B', 'C', 'D'] as const) {
      await selectStage(page, stage)
      await checkStage(page, stage)
      await checkWidth(page)
    }

    await page.getByTestId('jump-pending').press('Enter')
    const last = page.locator('[data-item-id="10"]')
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport()
    expect(errors).toEqual([])
  })
}

test('Возврат к текущей заявке и обновление страницы', async ({ page }) => {
  await page.goto('./')
  await selectStage(page, 'A')
  await action(page, /к текущей заявке/i).click()
  await checkStage(page, 'D')
  await selectStage(page, 'B')
  await page.reload()
  await checkStage(page, 'D')
})

test('Реквизиты открываются с клавиатуры, в номерах сохранены все нули', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /реквизиты/i }).press('Enter')
  const { address, email } = order.payer
  await expect(page.getByText(email).first()).toBeVisible()
  await expect(page.getByText(address).first()).toBeVisible()
  const details = await page.locator('body').innerText()
  expect(details).toMatch(/ИНН\D*0{10}(?!\d)/i)
  expect(details).toMatch(/КПП\D*0{9}(?!\d)/i)
  await checkWidth(page)
})

test('Скачивается исходный учебный PDF', async ({ page }, testInfo) => {
  await page.goto('./')
  const target = await page.locator('meta[name="order-api"]').count() ? 'api/orders/853933/invoice?stage=D' : 'materials/invoice-demo.pdf'
  const response = await page.request.get(new URL(target, page.url()).href)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^application\/pdf\b/i)

  const pending = page.waitForEvent('download')
  await action(page, /скачать сч[её]т/i).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('invoice-demo.pdf')
  const file = testInfo.outputPath('invoice-demo.pdf')
  await download.saveAs(file)
  const bytes = readFileSync(file)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(
    '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd',
  )
})

test('Фильтр и поиск не меняют счёт, переход к ожидающей строке сбрасывает оба', async ({ page }) => {
  await page.goto('./')
  const rows = page.locator('[data-item-id]')
  const search = page.getByRole('textbox', { name: /Поиск/ })
  await page.getByRole('button', { name: /В подборе/ }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toHaveAttribute('data-item-id', '10')
  await expect(page.locator('.total strong')).toHaveText('131 786 ₽')
  await search.fill('DEMO-009')
  await expect(rows).toHaveCount(0)
  await page.getByRole('button', { name: /Сбросить поиск/ }).click()
  await expect(rows).toHaveCount(10)
  await search.fill('Труба DN160, 3\u00a0м')
  await expect(rows).toHaveAttribute('data-item-id', '8')
  await search.fill('sinikon')
  await expect(rows).toHaveCount(1)
  await expect(rows).toHaveAttribute('data-item-id', '1')
  await search.fill('demo-008')
  await expect(rows).toHaveAttribute('data-item-id', '8')
  await page.getByRole('button', { name: /Подобраны/ }).click()
  await page.getByTestId('jump-pending').click()
  await expect(page.locator('[data-item-id="10"]')).toBeFocused()
  await expect(rows).toHaveCount(10)
  await expect(search).toHaveValue('')
  await page.getByRole('button', { name: 'К началу' }).click()
  await expect(page.locator('h1')).toBeFocused()
})

test('При ответе HTML вместо PDF видна ошибка и можно повторить скачивание', async ({ page }) => {
  await page.goto('./')
  await page.route(/\/(materials\/invoice-demo\.pdf|api\/orders\/853933\/invoice\?stage=D)$/, route => route.fulfill({
    status: 200, contentType: 'text/html', body: '<html></html>',
  }), { times: 1 })
  const downloads: string[] = []
  page.on('download', file => downloads.push(file.suggestedFilename()))
  const button = action(page, /Скачать счёт/)
  await button.click()
  await expect(page.getByRole('alert')).toContainText('Не удалось загрузить PDF')
  expect(downloads).toEqual([])
  const next = page.waitForEvent('download')
  await button.click()
  await next
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(downloads).toEqual(['invoice-demo.pdf'])
})

test('В меню этапов работает Escape, текущий этап обозначен явно', async ({ page }) => {
  await page.goto('./')
  const trigger = page.getByTestId('demo-trigger')
  await trigger.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  const current = page.locator('[aria-current="step"]')
  await expect(current).toContainText('Счёт готов')
  await selectStage(page, 'C')
  await expect(current).toContainText('Подготовка счёта')
  await expect(page.locator('button.download')).toHaveCount(0)
})
