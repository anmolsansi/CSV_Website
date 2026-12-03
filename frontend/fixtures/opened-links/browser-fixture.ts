import { expect, type Page, type Route } from '@playwright/test'

const endpoint = /\/api\/crm\/opened-links(?:\?|$)/

export async function capture(page: Page) {
  const requests: Route[] = []
  await page.route(endpoint, route => { requests.push(route) })
  const at = async (index: number) => {
    await expect.poll(() => requests.length).toBeGreaterThan(index)
    return requests[index]
  }
  const answer = async (index: number, body: unknown, status = 200, headers?: Record<string, string>) =>
    (await at(index)).fulfill({ status, json: body, headers })
  const settled = async (index: number) => {
    await expect(page.getByTestId('reads-settled')).toHaveText(new RegExp(`\\b${index + 1}\\b`))
  }
  return { requests, at, answer, settled }
}

export function params(route: Route) {
  return Object.fromEntries(new URL(route.request().url()).searchParams)
}
