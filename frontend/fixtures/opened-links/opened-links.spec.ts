import { test, expect, type Page } from '@playwright/test'
import { posting, envelope } from '../../unit/fixtures/opened-links.mjs'
import { API_AVAILABILITY_EVENT } from '../../src/api/diagnostics'
import { capture, params } from './browser-fixture'

test('OL-31/32/34: GET, initial loading, remount reads fresh page one', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  const first = await mock.at(0)
  expect(first.request().method()).toBe('GET')
  expect(params(first)).toEqual({ q: '', application_state: 'all', page: '1', page_size: '50' })
  await expect(page.getByRole('status')).toHaveText('Loading opened links…')
  await expect(page.getByText('No opened links yet.')).toHaveCount(0)
  await mock.answer(0, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Unmount panel' }).click()
  await page.getByRole('button', { name: 'Mount panel' }).click()
  expect(params(await mock.at(1))).toEqual(params(first))
  await expect(page.getByRole('status')).toBeVisible()
  await mock.answer(1, envelope([posting()]))
  await expect(page.getByText(posting().url)).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('OL-33: same-query ABA ignores a late success', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await mock.answer(0, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByLabel('Fixture query').fill('Engineer')
  const original = params(await mock.at(1))
  expect(original.q).toBe('Engineer')
  await page.getByLabel('Fixture query').fill('Designer')
  expect(params(await mock.at(2)).q).toBe('Designer')
  await page.getByLabel('Fixture query').fill('Engineer')
  expect(params(await mock.at(3))).toEqual(original)
  await mock.answer(3, envelope([posting(18)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await mock.answer(1, envelope([posting(17)]))
  await mock.settled(1)
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await expect(page.getByText(posting(17).url)).toHaveCount(0)
  await mock.answer(2, envelope())
  await mock.settled(2)
})

test('OL-33/34: same-query ABA ignores a late failure while the current read is pending', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  const original = params(await mock.at(0))
  await page.getByLabel('Fixture query').fill('Engineer')
  await mock.answer(1, envelope([posting(18)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await page.getByLabel('Fixture query').fill('')
  expect(params(await mock.at(2))).toEqual(original)

  await mock.answer(0, { detail: 'Synthetic error' }, 500)
  await mock.settled(0)
  await expect(page.getByRole('status')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText(/No opened links yet|No matching opened links/)).toHaveCount(0)
  await mock.answer(2, envelope([posting(19)]))
  await expect(page.getByText(posting(19).url)).toBeVisible()
})

test('OL-33: remount result survives a response from the unmounted panel', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  const original = params(await mock.at(0))
  await page.getByRole('button', { name: 'Unmount panel' }).click()
  await expect(page.getByRole('region', { name: 'Opened Links' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mount panel' }).click()
  expect(params(await mock.at(1))).toEqual(original)
  await mock.answer(1, envelope([posting(18)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await mock.answer(0, envelope([posting(17)]))
  await mock.settled(0)
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await expect(page.getByText(posting(17).url)).toHaveCount(0)
})

test('OL-35: 500 and network failure, Retry keeps Engineer and page 2', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await mock.answer(0, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByLabel('Fixture query').fill('Engineer')
  await mock.answer(1, envelope())
  await expect(page.getByText(/No matching opened links/)).toBeVisible()
  await page.getByRole('button', { name: 'Fixture page 2' }).click()
  const expected = { q: 'Engineer', application_state: 'all', page: '2', page_size: '50' }
  expect(params(await mock.at(2))).toEqual(expected)
  await mock.answer(2, { detail: 'Synthetic failure' }, 500)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText('No opened links yet.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  expect(params(await mock.at(3))).toEqual(expected)
  await (await mock.at(3)).abort('failed')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Retry' }).click()
  expect(params(await mock.at(4))).toEqual(expected)
  await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0)
  await mock.answer(4, envelope([posting()], 1, 2))
  await expect(page.getByText(posting().url)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('OL-36: filtered miss, positive total, first-page recovery', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await mock.answer(0, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByLabel('Fixture query').fill('Engineer')
  await mock.answer(1, envelope())
  await expect(page.getByText(/Clear or adjust the search or filter/)).toBeVisible()
  await page.getByLabel('Fixture query').fill('')
  await mock.answer(2, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByLabel('Fixture state').selectOption('applied')
  await mock.answer(3, envelope())
  await expect(page.getByText(/No matching opened links/)).toBeVisible()
  await page.getByRole('button', { name: 'Fixture page 3 size 2' }).click()
  await mock.answer(4, envelope([], 3, 3, 2))
  await expect(page.getByText('No results on this page. 3 matching links.')).toBeVisible()
  await expect(page.getByText(/No matching opened links/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to first page' }).click()
  expect(params(await mock.at(5))).toEqual({ q: '', application_state: 'applied', page: '1', page_size: '2' })
  await mock.answer(5, envelope([posting(17, { application_state: 'applied' })], 3, 1, 2))
  await expect(page.getByText(posting().url)).toBeVisible()
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript((eventName) => {
    const notices: unknown[] = []
    Object.assign(window, { fixtureAvailabilityNotices: notices })
    window.addEventListener(eventName, (event) => notices.push((event as CustomEvent).detail))
  }, API_AVAILABILITY_EVENT)
})

const readNotices = (page: Page) => page.evaluate(() => Reflect.get(window, 'fixtureAvailabilityNotices'))

test('IR-05: 429 carries Retry-After and only an explicit Retry sends a GET', async ({ page }) => {
  const mock = await capture(page)
  await page.clock.install()
  await page.goto('/')
  const original = params(await mock.at(0))
  await mock.answer(0, { detail: 'Too many requests' }, 429, { 'Retry-After': '30' })
  await mock.settled(0)
  await expect(page.getByRole('alert')).toContainText('temporarily limiting requests')
  expect(await readNotices(page)).toEqual([
    { kind: 'unknown_throttle', message: expect.any(String), retryAfter: 30 },
  ])
  const retry = page.getByRole('button', { name: 'Retry' })
  const document = page.locator('html')
  await expect(retry).toBeEnabled()
  await page.clock.runFor(29_000)
  await expect(document).toHaveAttribute('data-fixture-reads', '1')
  expect(mock.requests).toHaveLength(1)
  await page.clock.runFor(6_000)
  await expect(document).toHaveAttribute('data-fixture-reads', '1')
  expect(mock.requests).toHaveLength(1)
  await retry.click()
  expect(params(await mock.at(1))).toEqual(original)
  await mock.answer(1, envelope([posting()]))
  await expect(page.getByText(posting().url)).toBeVisible()
  expect(mock.requests).toHaveLength(2)
})

for (const { status, kind, retryAfter } of [
  { status: 429, kind: 'unknown_throttle', retryAfter: 30 },
  { status: 500, kind: 'server_failure', retryAfter: null },
]) {
  test(`IR-04: stale ${status} dispatches the shared notice without replacing the panel`, async ({ page }) => {
    const mock = await capture(page)
    await page.goto('/')
    await mock.at(0)
    await page.getByLabel('Fixture query').fill('Engineer')
    await mock.answer(1, envelope([posting(18)]))
    await expect(page.getByText(posting(18).url)).toBeVisible()
    const headers = retryAfter ? { 'Retry-After': String(retryAfter) } : undefined
    await mock.answer(0, { detail: 'Synthetic stale failure' }, status, headers)
    await mock.settled(0)
    expect(await readNotices(page)).toEqual([{ kind, message: expect.any(String), retryAfter }])
    await expect(page.getByText(posting(18).url)).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
}

for (const state of ['current', 'stale']) {
  test(`IR-04: a ${state} 401 triggers the shared login redirect`, async ({ page }) => {
    const mock = await capture(page)
    await page.route('**/login', route => route.fulfill({ contentType: 'text/html', body: '<h1>Fixture login</h1>' }))
    await page.goto('/')
    await mock.at(0)
    if (state === 'stale') {
      await page.getByLabel('Fixture query').fill('Engineer')
      await mock.answer(1, envelope([posting(18)]))
      await expect(page.getByText(posting(18).url)).toBeVisible()
    }
    await mock.answer(0, { detail: 'Unauthorized' }, 401)
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Fixture login' })).toBeVisible()
  })
}
