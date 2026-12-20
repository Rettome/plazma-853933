import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const examples = [
  {
    number: '100101', payer: 'ООО «Демо-Монтаж»', count: 3, matched: 3, total: '11 190,15 ₽',
    firstPrice: '1 489,55 ₽', partial: 2, subtotal: '10 112,55 ₽',
  },
  {
    number: '100102', payer: 'ООО «Демо-Снаб»', count: 5, matched: 2, total: '19 990 ₽',
    firstPrice: '3 260 ₽', partial: 1, subtotal: '16 300 ₽',
  },
]

const download = (page: Page) => page.getByRole('button', { name: /Скачать счёт/i })

async function chooseOrder(page: Page, number: string) {
  const menu = page.getByTestId('demo-trigger')
  await menu.click()
  await page.locator('[data-order="' + number + '"]').click()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('h1')).toContainText(number)
  await expect(page.locator('main')).toContainText('DEMO-' + number)
  await expect(download(page)).toBeVisible()
}

async function checkLayout(page: Page) {
  await expect(page.locator('main')).not.toContainText(/undefined|NaN|null/)
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready
    const rows = document.querySelectorAll<HTMLElement>('[data-item-id]')
    return [document.documentElement, ...rows]
      .filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => el.dataset.itemId ?? 'страница')
  })
  expect(overflow, 'Горизонтальное переполнение').toEqual([])
}

async function jumpToPending(page: Page, id: number) {
  await page.getByTestId('jump-pending').click()
  const row = page.locator('[data-item-id="' + id + '"]')
  await expect(row).toBeFocused()
  await expect(row).toBeInViewport()
  await expect(row).toContainText('Ожидает подбора')
  await expect(row).not.toContainText(/₽|DEMO-/)
}

for (const example of examples) {
  for (const width of [360, 1440]) {
    test('Пример №' + example.number + ', готовый счёт и подбор, ' + width + ' px', async ({ page }) => {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 })
      await page.goto('./')
      await chooseOrder(page, example.number)
      const main = page.locator('main')
      const total = page.locator('.total strong')
      const back = page.getByRole('button', { name: /К текущей заявке/i })
      await expect(back).toBeVisible()
      await expect(main).toContainText(example.payer)
      await expect(main).toContainText(example.matched + ' из ' + example.count)
      await expect(page.locator('[data-item-id]')).toHaveCount(example.count)
      await expect(page.locator('[data-item-id="1"]')).toContainText(example.firstPrice)
      await expect(total).toHaveText(example.total)
      await checkLayout(page)
      if (example.matched === example.count) {
        await expect(page.getByTestId('jump-pending')).toHaveCount(0)
      } else {
        await jumpToPending(page, example.matched + 1)
      }

      await page.getByTestId('demo-trigger').click()
      await page.locator('[data-stage="B"]').click()
      await expect(page.locator('h1')).toContainText(example.number)
      await expect(main).toContainText(example.partial + ' из ' + example.count)
      await expect(total).toHaveText(example.subtotal)
      await expect(download(page)).toHaveCount(0)
      await checkLayout(page)
      await jumpToPending(page, example.partial + 1)

      await back.click()
      await expect(page.locator('h1')).toContainText('853933')
      await expect(total).toHaveText('131 786 ₽')
      await expect(download(page)).toBeVisible()
    })
  }
}

test('Скачанный счёт соответствует выбранной заявке побайтно', async ({ page }, testInfo) => {
  await page.goto('./')
  for (const { number } of examples) {
    await chooseOrder(page, number)
    const pending = page.waitForEvent('download')
    await download(page).click()
    const file = await pending
    const name = 'invoice-' + number + '.pdf'
    expect(file.suggestedFilename()).toBe(name)
    const path = testInfo.outputPath(name)
    await file.saveAs(path)
    expect(readFileSync(path).equals(readFileSync('public/materials/' + name)), name).toBe(true)
  }
  await chooseOrder(page, '853933')
})

test('Сверка сохраняется после перезагрузки и разделена по заявкам', async ({ page }) => {
  const toggle = page.getByTestId('review-toggle')
  const first = page.locator('[data-review-id="1"]')
  async function openReview(number: string, count: number) {
    await chooseOrder(page, number)
    await toggle.click()
    await expect(page.locator('[data-review-id]')).toHaveCount(count)
    await expect(first).toBeEnabled()
  }

  await page.goto('./')
  await openReview('100101', 3)
  const other = await first.isChecked()
  await toggle.click()

  await openReview('100102', 2)
  await expect(page.locator('[data-review-id="2"]')).toBeEnabled()
  const initial = await first.isChecked()
  await first.click()
  // В режиме API поле снова доступно только после успешного PUT.
  await expect(first).toBeEnabled()
  await expect(first).toBeChecked({ checked: !initial })
  await checkLayout(page)

  await page.reload()
  await openReview('100102', 2)
  await expect(first).toBeChecked({ checked: !initial })
  await toggle.click()
  await openReview('100101', 3)
  await expect(first).toBeChecked({ checked: other })
  await toggle.click()

  // Восстанавливаем исходное состояние для повторного прогона на том же сервере.
  await openReview('100102', 2)
  await first.setChecked(initial)
  await expect(first).toBeEnabled()
  await expect(first).toBeChecked({ checked: initial })
})

test('Прямая ссылка открывает свой пример, неизвестная заявка возвращает исходную', async ({ page }) => {
  await page.goto('./?order=100101')
  await expect(page.locator('h1')).toContainText('100101')
  await expect(page.locator('.total strong')).toHaveText('11 190,15 ₽')
  await page.getByRole('button', { name: /К текущей заявке/ }).click()
  await expect(page.locator('h1')).toContainText('853933')
  expect(new URL(page.url()).searchParams.has('order')).toBe(false)
  await page.goto('./?order=000000')
  await expect(page.locator('h1')).toContainText('853933')
})

test('Сверка не меняет счёт и не теряет скрытые на ранних этапах отметки', async ({ page }) => {
  await page.goto('./')
  const toggle = page.getByTestId('review-toggle')
  const last = page.locator('[data-review-id="9"]')
  await toggle.click()
  await expect(page.locator('[data-review-id="10"]')).toHaveCount(0)
  await last.check()
  await expect(last).toBeEnabled()
  await expect(last).toBeChecked()
  await expect(page.locator('.total strong')).toHaveText('131 786 ₽')
  if (await page.locator('meta[name="order-api"]').count()) {
    const response = await page.request.get('/api/orders/853933')
    expect((await response.json()).checkedIds).toEqual([9])
  }
  await page.getByTestId('demo-trigger').click()
  await page.locator('[data-stage="B"]').click()
  await toggle.click()
  await expect(page.locator('[data-review-id]')).toHaveCount(7)
  await expect(last).toHaveCount(0)
  await page.getByRole('button', { name: /К текущей заявке/ }).click()
  await toggle.click()
  await expect(last).toBeChecked()
  await last.uncheck()
  await expect(last).toBeEnabled()
  await expect(last).not.toBeChecked()
})
