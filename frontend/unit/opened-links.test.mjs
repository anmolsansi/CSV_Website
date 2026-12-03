import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listOpenedLinks, openedLinksParams } from '../src/api/openedLinks.js'
import { beginOpenedLinksRead, openedLinksResultKind } from '../src/components/openedLinksRead.js'
import { posting, envelope, deferred, failure } from './fixtures/opened-links.mjs'

const query = { q: '', application_state: 'all', page: 1, page_size: 50 }
const tick = () => Promise.resolve()

test('OL-31-A: whitelist exactly four wire keys, GET path and untouched envelope', async () => {
  const expected = { ...query, q: 'Engineer', application_state: 'opened', page: 2 }
  const response = envelope([posting()], 1, 2)
  const calls = []
  const client = { get: async (path, config) => { calls.push([path, config]); return { data: response } } }
  assert.strictEqual(await listOpenedLinks(client, { ...expected, junk: 'ignore', user_id: 123 }), response)
  assert.deepEqual(calls, [['/crm/opened-links', { params: expected }]])
  assert.deepEqual(openedLinksParams(), {})
  assert.deepEqual(openedLinksParams({ q: '', page: 1, junk: true }), { q: '', page: 1 })
})

test('OL-31: shared request failures are not swallowed', async () => {
  for (const error of [failure(401), failure(429), failure(), new Error('offline')]) {
    await assert.rejects(listOpenedLinks({ get: () => Promise.reject(error) }, query), e => e === error)
  }
})

test('OL-32-A: each lifecycle reads current page one, no persistent cache', async () => {
  let current = envelope()
  const calls = []
  const read = async q => { calls.push(q); return current }
  const states = []
  const first = beginOpenedLinksRead(read, query, s => states.push(s))
  await first.settled
  first.cancel()
  current = envelope([posting()])
  const next = beginOpenedLinksRead(read, query, s => states.push(s))
  await next.settled
  assert.deepEqual(calls, [query, query])
  assert.strictEqual(states.at(-1).result, current)
})

test('OL-33-A: immutable query and late successful response are isolated', async () => {
  const old = deferred(), fresh = deferred(), states = []
  const mutable = { ...query, q: 'old' }
  let observed
  const first = beginOpenedLinksRead(q => { observed = q; return old.promise }, mutable, s => states.push(s))
  mutable.q = 'changed'
  await tick()
  assert.equal(observed.q, 'old')
  assert.ok(Object.isFrozen(observed))
  first.cancel()
  const second = beginOpenedLinksRead(() => fresh.promise, { ...query, q: 'new' }, s => states.push(s))
  await tick()
  fresh.resolve(envelope([posting(18)]))
  await second.settled
  old.resolve(envelope([posting(17)]))
  await first.settled
  assert.equal(states.at(-1).query.q, 'new')
  assert.deepEqual(states.filter(s => s.status === 'success').map(s => s.result.items[0].url), [posting(18).url])
})

test('OL-33: stale rejection cannot overwrite success or clear current pending', async () => {
  for (const settleNewFirst of [false, true]) {
    const old = deferred(), fresh = deferred(), states = []
    const first = beginOpenedLinksRead(() => old.promise, { ...query, q: 'old' }, s => states.push(s))
    await tick()
    first.cancel()
    const second = beginOpenedLinksRead(() => fresh.promise, { ...query, q: 'new' }, s => states.push(s))
    await tick()
    if (settleNewFirst) { fresh.resolve(envelope()); await second.settled }
    const before = states.length
    old.reject(failure())
    await first.settled
    assert.equal(states.length, before)
    assert.equal(states.at(-1).status, settleNewFirst ? 'success' : 'pending')
    if (!settleNewFirst) { fresh.resolve(envelope()); await second.settled }
  }
})

test('OL-33: cleanup before start suppresses network work; cleanup during read suppresses both outcomes', async () => {
  let calls = 0
  const states = []
  const first = beginOpenedLinksRead(() => { calls++; return envelope() }, query, s => states.push(s))
  first.cancel()
  await first.settled
  assert.equal(calls, 0)
  for (const reject of [false, true]) {
    const delayed = deferred()
    const run = beginOpenedLinksRead(() => delayed.promise, query, s => states.push(s))
    await tick()
    run.cancel()
    const before = states.length
    if (reject) delayed.reject(failure()); else delayed.resolve(envelope())
    await run.settled
    assert.equal(states.length, before)
  }
})

test('OL-34-A: initial pending is separate from success, no empty response fabricated', async () => {
  const delayed = deferred(), states = []
  const run = beginOpenedLinksRead(() => delayed.promise, query, s => states.push(s))
  assert.equal(states[0].status, 'pending')
  assert.equal(states[0].result, undefined)
  delayed.resolve(envelope([posting()]))
  await run.settled
  assert.deepEqual(states.map(s => s.status), ['pending', 'success'])
})

test('OL-35-A: failure and repeated retry preserve query and page', async () => {
  const current = { ...query, q: 'Engineer', page: 2 }
  const calls = [], states = []
  const read = async q => { calls.push(q); if (calls.length < 3) throw failure(); return envelope([posting()], 1, 2) }
  for (let i = 0; i < 3; i++) {
    const run = beginOpenedLinksRead(read, current, s => states.push(s))
    await run.settled
    run.cancel()
  }
  assert.deepEqual(calls, [current, current, current])
  assert.deepEqual(states.map(s => s.status), ['pending', 'error', 'pending', 'error', 'pending', 'success'])
  assert.equal(states[1].result, undefined)
})

test('OL-35: sync throw and network error remain failure, not an empty result', async () => {
  for (const read of [() => { throw Error('sync') }, () => Promise.reject(Error('offline'))]) {
    const states = []
    const run = beginOpenedLinksRead(read, query, s => states.push(s))
    await run.settled
    assert.equal(states.at(-1).status, 'error')
    assert.equal(states.at(-1).result, undefined)
  }
})

test('OL-36-A: history, search, state filter, whitespace, positive total and populated states', () => {
  assert.equal(openedLinksResultKind(envelope(), query), 'history-empty')
  assert.equal(openedLinksResultKind(envelope(), { ...query, q: 'Engineer' }), 'filtered-empty')
  assert.equal(openedLinksResultKind(envelope(), { ...query, application_state: 'applied' }), 'filtered-empty')
  assert.equal(openedLinksResultKind(envelope(), { ...query, q: '  ' }), 'history-empty')
  assert.equal(openedLinksResultKind(envelope([], 3, 3, 2), { ...query, page: 3, page_size: 2 }), 'out-of-range')
  assert.equal(openedLinksResultKind(envelope([posting()]), query), 'populated')
})
