import { test, expect } from '@playwright/test'
import { posting, envelope } from '../../unit/fixtures/opened-links.mjs'
import { capture, params } from './browser-fixture'

test('OL-33: development Strict Mode replays effects with one GET per mount', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  const effects = page.getByTestId('panel-effects')
  await expect(effects).toHaveText('setup cleanup setup')
  const query = params(await mock.at(0))
  expect(query).toEqual({ q: '', application_state: 'all', page: '1', page_size: '50' })
  await expect(page.getByRole('status')).toBeVisible()

  await page.getByRole('button', { name: 'Unmount panel' }).click()
  await expect(effects).toHaveText('setup cleanup setup cleanup')
  await expect(page.getByRole('region', { name: 'Opened Links' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mount panel' }).click()
  await expect(effects).toHaveText('setup cleanup setup cleanup setup cleanup setup')
  expect(params(await mock.at(1))).toEqual(query)

  await mock.answer(0, envelope([posting(17)]))
  await mock.settled(0)
  await expect(page.getByRole('status')).toBeVisible()
  await expect(page.getByText(posting(17).url)).toHaveCount(0)
  await expect(page.getByText('No opened links yet.')).toHaveCount(0)
  await mock.answer(1, envelope([posting(18)]))
  await mock.settled(1)
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-fixture-reads', '2')
  expect(mock.requests).toHaveLength(2)
})
