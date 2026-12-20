import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const preview = (page: Page) =>
  page.getByRole('button', { name: /Предпросмотр счёта/i, disabled: false })

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready
    const parts = document.querySelectorAll<HTMLElement>(
      'dialog[open], [data-testid="shipping-summary"], [data-shipping-group]',
    )
    return [document.documentElement, ...parts].filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => el.dataset.testid ?? el.tagName)
  })
  expect(overflow, 'Горизонтальное переполнение').toEqual([])
}

const fast = /2\s*[-–—]\s*3/
const slow = /5\s*[-–—]\s*7/

type Shipping = { fast?: number; slow?: number; pending?: number }

async function checkSummary(page: Page, units: number, quantities: Shipping) {
  await expect(page.getByTestId('unit-count')).toContainText(units + ' шт.')
  const groups = page.getByTestId('shipping-summary').locator('[data-shipping-group]')
  await expect(groups).toHaveCount(Object.keys(quantities).length)
  for (const [group, count] of Object.entries(quantities)) {
    const row = groups.filter({ hasText: new RegExp('(?:^|\\D)' + count + '\\s*шт\\.') })
    await expect(row).toBeVisible()
    if (group === 'fast') await expect(row).toContainText(fast)
    else if (group === 'slow') await expect(row).toContainText(slow)
    else {
      await expect(row).not.toContainText(fast)
      await expect(row).not.toContainText(slow)
    }
  }
  await checkWidth(page)
}

async function downloadDialogPdf(page: Page, name: string) {
  const pending = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button', { name: /Скачать счёт/ }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe(name)
  expect(readFileSync(await file.path()).equals(readFileSync('public/materials/' + name))).toBe(true)
}

for (const order of [
  { number: '853933', stem: 'invoice-demo', width: 360, units: 106, groups: { fast: 90, slow: 12, pending: 4 } },
  { number: '100101', stem: 'invoice-100101', width: 1440, units: 13, groups: { fast: 13 } },
  { number: '100102', stem: 'invoice-100102', width: 390, units: 15, groups: { fast: 7, pending: 8 } },
]) {
  test('Предпросмотр, масштаб и скачивание счёта №' + order.number, async ({ page }) => {
    await page.setViewportSize({ width: order.width, height: 800 })
    await page.goto('./?order=' + order.number)
    await checkSummary(page, order.units, order.groups)
    const trigger = preview(page)
    await trigger.press('Enter')
    const dialog = page.getByRole('dialog', { name: /Счёт/i })
    await expect(dialog).toBeVisible()
    const image = dialog.locator('img')
    await expect(image).toHaveAttribute('src', new RegExp('previews/' + order.stem + '\\.webp$'))
    await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await checkWidth(page)

    const width = () => image.evaluate(node => node.getBoundingClientRect().width)
    const initial = await width()
    expect(initial).toBeGreaterThan(0)
    await dialog.getByRole('button', { name: /Увеличить/ }).click()
    await expect.poll(width).toBeGreaterThan(initial)
    await dialog.getByRole('button', { name: /Уменьшить/ }).click()
    await expect.poll(width).toBeCloseTo(initial, 0)

    await downloadDialogPdf(page, order.stem + '.pdf')
    if (order.number === '853933') await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: /Закрыть/ }).click()
    await expect(dialog).not.toBeVisible()
    await expect(trigger).toBeFocused()
  })
}

for (const width of [360, 1440]) {
  test('История и сроки учитывают только текущий этап и пройденные, ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('./')
    const history = page.getByRole('button', { name: /История статусов/ })
    const seen: string[] = []
    for (const stage of [
      { id: 'A', label: 'Получена', groups: { pending: 106 } },
      { id: 'B', label: 'Подбор товаров', groups: { fast: 90, pending: 16 } },
      { id: 'C', label: 'Подготовка счёта', groups: { fast: 90, slow: 12, pending: 4 } },
      { id: 'D', label: 'Счёт готов', groups: { fast: 90, slow: 12, pending: 4 } },
    ]) {
      await page.getByTestId('demo-trigger').click()
      await page.locator('[data-stage="' + stage.id + '"]').click()
      await expect(page.locator('[aria-current="step"]')).toContainText(stage.label)
      await checkSummary(page, 106, stage.groups)
      if (stage.id === 'D') await expect(preview(page)).toBeVisible()
      else await expect(preview(page)).toHaveCount(0)

      await history.click()
      const dialog = page.getByRole('dialog')
      seen.push(stage.id)
      await expect(dialog.locator('[data-history-stage]')).toHaveCount(seen.length)
      for (const id of seen) await expect(dialog.locator('[data-history-stage="' + id + '"]')).toBeVisible()
      await checkWidth(page)
      await page.keyboard.press('Escape')
      await expect(dialog).not.toBeVisible()
      await expect(history).toBeFocused()
    }
  })
}

for (const available of [true, false]) {
  const scenario = available ? 'Копирование реквизитов' : 'Ручное копирование при недоступном буфере'
  test(scenario + ' сохраняет ведущие нули', async ({ page }) => {
    // Изолируем системный буфер обмена от тестов.
    await page.addInitScript(enabled => {
      Object.defineProperty(navigator, 'clipboard', {
        value: enabled ? {
          async writeText(text: string) { sessionStorage.setItem('test:clipboard', text) },
        } : undefined,
      })
    }, available)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('./')
    await page.getByRole('button', { name: 'Реквизиты', exact: true }).click()
    await page.getByRole('button', { name: /Скопировать реквизиты/ }).click()
    const fallback = page.locator('textarea[readonly]')
    let text: string | null
    if (available) {
      await expect(page.getByText(/Скопировано/i).first()).toBeVisible()
      await expect(fallback).not.toBeVisible()
      text = await page.evaluate(() => sessionStorage.getItem('test:clipboard'))
    } else {
      await expect(fallback).toBeFocused()
      text = await fallback.inputValue()
    }
    expect(text).toContain('ООО Учебный покупатель')
    expect(text).toMatch(/ИНН\D*0{10}(?!\d)/i)
    expect(text).toMatch(/КПП\D*0{9}(?!\d)/i)
    expect(text).toContain('Учебный адрес, дом 0')
    expect(text).toContain('buyer@example.com')
    await checkWidth(page)
  })
}

test('При недоступности предпросмотра в окне можно скачать оригинал PDF', async ({ page }) => {
  await page.route('**/previews/invoice-demo.webp', route => route.abort())
  await page.goto('./')
  await preview(page).click()
  const dialog = page.getByRole('dialog', { name: /Счёт/i })
  await expect(dialog.getByRole('alert')).toBeVisible()
  await downloadDialogPdf(page, 'invoice-demo.pdf')
})

test('У каждой группы отгрузки свой состав, фильтры и поиск не меняют итог', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./')
  const total = page.locator('.total strong')
  const summary = page.getByTestId('shipping-summary')
  const dialog = page.getByRole('dialog')
  for (const [label, ids] of [
    [fast, [1, 2, 3, 4, 5, 6, 7]],
    [slow, [8, 9]],
    [/Срок уточняется/i, [10]],
  ] as const) {
    const trigger = summary.getByRole('button', { name: label })
    await trigger.click()
    const rows = dialog.locator('.shipment-items li')
    await expect(rows).toHaveCount(ids.length)
    await expect(rows.locator('span:first-child')).toHaveText(ids.map(id => '№' + id))
    if (ids[0] === 10) await expect(rows).not.toContainText('₽')
    await checkWidth(page)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await expect(total).toHaveText('131 786 ₽')
  }

  const search = page.getByRole('textbox', { name: /Поиск/ })
  await search.fill('DEMO-009')
  await expect(page.locator('[data-item-id]')).toHaveAttribute('data-item-id', '9')
  await expect(total).toHaveText('131 786 ₽')
  await search.clear()
  const filters = page.getByRole('group', { name: 'Фильтр по статусу' })
  await filters.getByRole('button', { name: /В подборе/ }).click()
  await expect(page.locator('[data-item-id]')).toHaveAttribute('data-item-id', '10')
  await expect(total).toHaveText('131 786 ₽')
  await checkSummary(page, 106, { fast: 90, slow: 12, pending: 4 })
})
