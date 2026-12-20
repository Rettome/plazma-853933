import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('Сверка сохраняет найденный товар и фильтр. Неподобранные товары нельзя отметить', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  const search = page.getByRole('textbox', { name: /Поиск/ })
  const matched = page.getByRole('button', { name: /Подобраны/ })
  await matched.click()
  await search.fill('DEMO-008')
  await page.getByTestId('review-toggle').click()
  await expect(search).toHaveValue('DEMO-008')
  await expect(matched).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('[data-review-id="8"]')).toBeEnabled()
  await search.fill('')
  await page.getByRole('button', { name: /В подборе/ }).click()
  await expect(page.locator('[data-review-id]')).toHaveCount(0)
  await expect(page.locator('.review-info')).toContainText('после подбора')
  await page.getByRole('button', { name: 'Показать все позиции' }).click()
  await expect(search).toBeFocused()
  await expect(page.locator('[data-review-id]')).toHaveCount(9)
})

test('Поиск по размерам, частям названия и артикулу не раскрывает будущие предложения', async ({ page }) => {
  await page.goto('./')
  const search = page.getByRole('textbox', { name: /Поиск/ })
  const rows = page.locator('tbody tr')
  for (const [term, id] of [
    ['Тройник 160', '10'], ['DEMO 008', '8'], ['110х3.2', '1'],
    ['110 x 3,2', '1'], ['Труба 2 м', '2'], ['demo‑009', '9'],
  ]) {
    await search.fill(term)
    await expect(rows).toHaveCount(1)
    await expect(rows).toHaveAttribute('data-item-id', id)
  }
  await page.getByTestId('demo-trigger').click()
  await page.locator('[data-stage="B"]').click()
  await expect(page.locator('.total strong')).toHaveText('65 844 ₽')
  await search.fill('DEMO 008')
  await expect(rows).toHaveCount(0)
  await page.getByRole('button', { name: /Сбросить поиск/ }).press('Enter')
  await expect(search).toBeFocused()
  await expect(rows).toHaveCount(10)
})

test('На телефоне от позиции №10 к единственной карточке счёта ведёт «К началу»', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByTestId('jump-pending').click()
  await expect(page.locator('#item-10')).toBeInViewport()
  await expect(page.getByRole('button', { name: /Скачать/ })).toHaveCount(1)
  await expect(page.getByText('131 786 ₽', { exact: true })).toHaveCount(1)
  const back = page.getByRole('button', { name: 'К началу' })
  await expect(back).toBeInViewport()
  await back.click()
  await expect(page.locator('h1')).toBeFocused()
  const download = page.getByRole('button', { name: /Скачать счёт/ })
  await expect(download).toBeInViewport({ ratio: 0.99 })
  const downloading = page.waitForEvent('download')
  await download.click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('invoice-demo.pdf')
  expect(readFileSync(await file.path()).equals(readFileSync('public/materials/invoice-demo.pdf'))).toBe(true)
})

test('Содержимое окон доступно с клавиатуры на коротком экране', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 520 })
  await page.goto('./')
  for (const trigger of [page.locator('.shipment').first(), page.locator('.history-trigger')]) {
    await trigger.press('Enter')
    const body = page.getByRole('dialog').getByRole('region')
    await expect(body).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(body).toBeFocused()
    if (await body.evaluate(el => el.scrollHeight > el.clientHeight)) {
      await page.keyboard.press('PageDown')
      await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    }
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
})
