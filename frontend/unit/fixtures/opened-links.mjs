import { createHash } from 'node:crypto'

export function posting(id = 17, overrides = {}) {
  const url = `https://example.org/jobs/${id}`
  return { job_key: 'exact-' + createHash('sha256').update(url).digest('hex'), url,
    title: null, company: null, first_opened_at: null, application_state: 'opened',
    application_id: null, current_stage: null, needs_review: false, review_track_ids: [], ...overrides }
}
export function envelope(items = [], total = items.length, page = 1, page_size = 50) {
  return { items, total, page, page_size }
}
export function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
export function failure(status = 500) {
  return Object.assign(new Error('Synthetic request failure'), { response: { status } })
}
