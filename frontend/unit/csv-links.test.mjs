import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCsvLinks, guessUrlColumn, createCsvDataset, filterCsvLinks, csvLinkCandidates, csvLinksStorageKey, saveCsvDataset, loadCsvDataset } from '../src/api/csvLinks.js'

test('arbitrary headers, BOM, CRLF, quotes, commas and multiline fields are preserved', () => {
  const result = parseCsvLinks('\uFEFFFull Name,Class,Link,Marks\r\n"A, B",10A,https://example.test/a,"85\n90"\r\n"C ""D""",10B,https://example.test/b,92\r\n')
  assert.deepEqual(result.headers, ['Full Name', 'Class', 'Link', 'Marks'])
  assert.deepEqual(result.rows, [['A, B', '10A', 'https://example.test/a', '85\n90'], ['C "D"', '10B', 'https://example.test/b', '92']])
  assert.equal(guessUrlColumn(result.headers), 2)
})
test('duplicate headers and reserved object keys use numeric mappings', () => {
  const parsed = parseCsvLinks('__proto__,Link,Link\nname,https://example.test/a,https://example.test/b')
  assert.equal(guessUrlColumn(parsed.headers), null)
  const data = createCsvDataset(parsed, 'test.csv', 2, 0)
  assert.equal(csvLinkCandidates(data, [0])[0].data.url, 'https://example.test/b')
  assert.throws(() => createCsvDataset(parsed, 'x', null), /Select the URL/)
})
test('malformed, ragged and empty inputs fail explicitly', () => {
  for (const csv of ['x,y\n1', 'x,y\n"1,2', 'x,y\n"a"x,b', 'x,y\n1,2,3', 'x,y', 'x\ninvalid\0']) assert.throws(() => parseCsvLinks(csv))
})
test('limit, status, search and unsafe URLs constrain candidate rows', () => {
  const data = createCsvDataset(parseCsvLinks('name,link\n' + Array.from({length: 12}, (_, i) => 'Student ' + i + ',https://example.test/' + i).join('\n') + '\nBad,javascript:alert(1)\nMissing,\nCredentials,https://user:pass@example.test'), 'x', 1)
  data.opened = [0, 1]
  assert.deepEqual(filterCsvLinks(data, '', 'invalid'), [12, 13, 14])
  assert.deepEqual(filterCsvLinks(data, 'student 1'), [1, 10, 11])
  assert.deepEqual(csvLinkCandidates(data, filterCsvLinks(data), 10).map(r => r.id), [2,3,4,5,6,7,8,9,10,11])
  assert.deepEqual(csvLinkCandidates(data, [0, 0, 12, 2], 5, false).map(r => r.id), [0, 2])
})
test('session persistence is scoped to authenticated account and validated', () => {
  const memory = new Map()
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k,v) }
  const a = csvLinksStorageKey({id: 1, email: 'a@example.test'})
  const b = csvLinksStorageKey({id: 1, email: 'b@example.test'})
  const data = createCsvDataset(parseCsvLinks('url\nhttps://example.test'), 'x', 0)
  data.opened = [0]
  saveCsvDataset(storage, a, data)
  assert.deepEqual(loadCsvDataset(storage, a), data)
  assert.equal(loadCsvDataset(storage, b), null)
  storage.setItem(a, '{"version":1}')
  assert.throws(() => loadCsvDataset(storage, a), /invalid/)
})
test('bounded imports reject excessive columns, rows and bytes', () => {
  assert.throws(() => parseCsvLinks(Array(101).fill('c').join(',') + '\n' + Array(101).fill('x').join(',')), /100 columns/)
  assert.throws(() => parseCsvLinks('url\n' + 'https://example.test\n'.repeat(10001)), /10,000/)
  assert.throws(() => parseCsvLinks('x'.repeat(2 * 1024 * 1024 + 1)), /2 MiB/)
})

test('explicit quoted empty single-column row is retained as an invalid link', () => {
  const parsed = parseCsvLinks('URL\n""\n\nhttps://example.test/a\n')
  assert.deepEqual(parsed.rows, [[''], ['https://example.test/a']])
  const data = createCsvDataset(parsed, 'x', 0)
  assert.deepEqual(filterCsvLinks(data, '', 'invalid'), [0])
})
