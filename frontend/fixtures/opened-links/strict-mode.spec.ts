import { test, expect } from '@playwright/test'
import { posting, envelope } from '../../unit/fixtures/opened-links.mjs'
import { capture, params } from './browser-fixture'

test('IR-01: initial mount renders its data after a single GET despite effect replay', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await expect(page.getByTestId('panel-effects')).toHaveText('setup cleanup setup')
  expect(params(await mock.at(0))).toEqual({ q: '', application_state: 'all', page: '1', page_size: '50' })
  await mock.answer(0, envelope([posting(17)]))
  await mock.settled(0)
  await expect(page.getByText(posting(17).url)).toHaveCount(1)
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-fixture-reads', '1')
  expect(mock.requests).toHaveLength(1)
})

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

for (const { status, response } of [
  { status: 200, response: envelope([posting(17)]) },
  { status: 500, response: { detail: 'Synthetic failure after cleanup' } },
]) {
  test(`IR-01: HTTP ${status} after unmount makes no publication and remount publishes once`, async ({ page }) => {
    const mock = await capture(page)
    await page.goto('/?observe-publications')
    const publications = page.getByTestId('state-publications')
    const initial = params(await mock.at(0))
    await expect(publications).toHaveText('pending pending')
    await expect(page.locator('html')).toHaveAttribute('data-fixture-reads', '1')

    await page.getByRole('button', { name: 'Unmount panel' }).click()
    await mock.answer(0, response, status)
    await mock.settled(0)
    await expect(publications).toHaveText('pending pending')

    await page.getByRole('button', { name: 'Mount panel' }).click()
    expect(params(await mock.at(1))).toEqual(initial)
    await mock.answer(1, envelope([posting()]))
    await mock.settled(1)
    await expect(publications).toHaveText('pending pending pending pending success')
    await expect(page.locator('html')).toHaveAttribute('data-fixture-reads', '2')
    expect(mock.requests).toHaveLength(2)
  })
}
