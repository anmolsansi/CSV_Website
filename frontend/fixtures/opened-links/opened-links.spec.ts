import { test, expect } from '@playwright/test'
import { posting, envelope } from '../../unit/fixtures/opened-links.mjs'

const endpoint = /\/api\/crm\/opened-links(?:\?|$)/
async function capture(page) {
  const requests = []
  await page.route(endpoint, route => { requests.push(route) })
  const at = async (index) => {
    await expect.poll(() => requests.length).toBeGreaterThan(index)
    return requests[index]
  }
  const answer = async (index, body, status = 200) => (await at(index)).fulfill({ status, json: body })
  return { requests, at, answer }
}
function params(route) {
  return Object.fromEntries(new URL(route.request().url()).searchParams)
}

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

test('OL-33: newer result survives late success, late failure and unmount', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await mock.answer(0, envelope())
  await expect(page.getByText('No opened links yet.')).toBeVisible()
  await page.getByLabel('Fixture query').fill('old')
  expect(params(await mock.at(1)).q).toBe('old')
  await page.getByLabel('Fixture query').fill('new')
  expect(params(await mock.at(2)).q).toBe('new')
  await mock.answer(2, envelope([posting(18)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await mock.answer(1, envelope([posting(17)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
  await expect(page.getByText(posting(17).url)).toHaveCount(0)

  await page.getByLabel('Fixture query').fill('old-failure')
  await mock.at(3)
  await page.getByLabel('Fixture query').fill('new-pending')
  await mock.at(4)
  await mock.answer(3, { detail: 'Synthetic error' }, 500)
  await expect(page.getByRole('status')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await mock.answer(4, envelope([posting(19)]))
  await expect(page.getByText(posting(19).url)).toBeVisible()

  await page.getByLabel('Fixture query').fill('unmount')
  await mock.at(5)
  await page.getByRole('button', { name: 'Unmount panel' }).click()
  await mock.answer(5, envelope([posting(17)]))
  await expect(page.getByRole('region', { name: 'Opened Links' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mount panel' }).click()
  await mock.answer(6, envelope([posting(18)]))
  await expect(page.getByText(posting(18).url)).toBeVisible()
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

test('OL-35: shared client preserves 401 redirect and no automatic retry on 429', async ({ page }) => {
  const mock = await capture(page)
  await page.goto('/')
  await mock.answer(0, { detail: 'Too many requests' }, 429)
  await expect(page.getByRole('alert')).toContainText('temporarily limiting requests')
  expect(mock.requests.length).toBe(1)
  await page.getByRole('button', { name: 'Retry' }).click()
  await mock.answer(1, { detail: 'Unauthorized' }, 401)
  await expect(page).toHaveURL(/\/login$/)
})
