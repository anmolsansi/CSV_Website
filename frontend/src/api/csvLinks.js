import { webUrl } from './openJobs.js'

export const CSV_LIMITS = Object.freeze({ bytes: 2 * 1024 * 1024, rows: 10000, columns: 100, storage: 3 * 1024 * 1024 })

// RFC-style quoted fields, escaped quotes, multiline cells, CRLF/LF and BOM.
// Use numeric column indices, not object keys: duplicate/hostile headers are safe.
export function parseCsvLinks(source) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > CSV_LIMITS.bytes) {
    throw new Error('Choose a UTF-8 CSV file no larger than 2 MiB.')
  }
  const text = source.replace(/^\uFEFF/, '')
  if (text.includes('\0')) throw new Error('CSV contains an invalid null character.')
  const records = []
  let row = [], cell = '', mode = 'start'
  const finishCell = () => {
    row.push(cell)
    if (row.length > CSV_LIMITS.columns) throw new Error('CSV exceeds 100 columns.')
    cell = ''
    mode = 'start'
  }
  const finishRow = () => {
    const hasField = row.length > 0 || cell.length > 0 || mode !== 'start'
    finishCell()
    if (hasField) records.push(row)
    if (records.length > CSV_LIMITS.rows + 1) throw new Error('CSV exceeds 10,000 data rows.')
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (mode === 'quoted') {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ }
        else mode = 'closed'
      } else cell += ch
      continue
    }
    if (ch === ',') { finishCell(); continue }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      finishRow()
      continue
    }
    if (mode === 'closed') throw new Error('Unexpected text after a quoted CSV field.')
    if (ch === '"') {
      if (mode !== 'start') throw new Error('Unexpected quote in a CSV field.')
      mode = 'quoted'
    } else { cell += ch; mode = 'plain' }
  }
  if (mode === 'quoted') throw new Error('CSV contains an unclosed quoted field.')
  if (row.length || cell.length || mode !== 'start') finishRow()
  const [headers, ...rows] = records
  if (!headers || !headers.some(h => h.trim()) || !rows.length) throw new Error('CSV needs a header and at least one data row.')
  if (rows.some(r => r.length !== headers.length)) throw new Error('Every data row must have the same number of columns as the header.')
  return { headers, rows }
}

export function guessUrlColumn(headers) {
  const matches = headers.flatMap((h, i) => /^(url|link|website|web[ _-]?url|job[ _-]?url|application[ _-]?url)$/i.test(h.trim()) ? [i] : [])
  return matches.length === 1 ? matches[0] : null
}

export function validColumn(index, headers) {
  return Number.isInteger(index) && index >= 0 && index < headers.length
}

export function createCsvDataset(parsed, filename, urlColumn, nameColumn = null) {
  if (!validColumn(urlColumn, parsed.headers)) throw new Error('Select the URL column.')
  if (nameColumn !== null && !validColumn(nameColumn, parsed.headers)) throw new Error('Select a valid display name column.')
  return { version: 1, filename: String(filename).slice(0, 255), headers: parsed.headers, rows: parsed.rows, urlColumn, nameColumn, opened: [] }
}

export function csvLinkStatus(dataset, index, opened = new Set(dataset.opened)) {
  if (!webUrl(dataset.rows[index][dataset.urlColumn])) return 'invalid'
  return opened.has(index) ? 'opened' : 'unopened'
}

export function filterCsvLinks(dataset, search = '', status = 'all') {
  const query = search.trim().toLowerCase()
  const opened = new Set(dataset.opened)
  return dataset.rows.flatMap((row, index) => {
    if (status !== 'all' && csvLinkStatus(dataset, index, opened) !== status) return []
    return !query || row.some(value => value.toLowerCase().includes(query)) ? [index] : []
  })
}

export function csvLinkCandidates(dataset, indices, limit = 10, unopenedOnly = true) {
  const opened = new Set(dataset.opened), seen = new Set(), candidates = []
  for (const index of indices) {
    if (!validColumn(index, dataset.rows) || seen.has(index)) continue
    seen.add(index)
    const status = csvLinkStatus(dataset, index, opened)
    if (status === 'invalid' || (unopenedOnly && status !== 'unopened')) continue
    candidates.push({ id: index, data: { url: dataset.rows[index][dataset.urlColumn] } })
    if (candidates.length >= limit) break
  }
  return candidates
}

export function csvLinksStorageKey(user) {
  if (!Number.isInteger(user?.id) || typeof user.email !== 'string' || !user.email) throw new Error('Sign in to use CSV Links.')
  return 'jobgrid-csv-links-v1:' + user.id + ':' + encodeURIComponent(user.email)
}

export function saveCsvDataset(storage, key, dataset) {
  const json = JSON.stringify(dataset)
  if (json.length > CSV_LIMITS.storage) throw new Error('CSV exceeds the browser session storage limit.')
  storage.setItem(key, json)
}

export function loadCsvDataset(storage, key) {
  const raw = storage.getItem(key)
  if (raw === null) return null
  if (raw.length > CSV_LIMITS.storage) throw new Error('Stored CSV exceeds the session limit.')
  const d = JSON.parse(raw)
  if (!d || d.version !== 1 || typeof d.filename !== 'string' || !Array.isArray(d.headers) ||
    !d.headers.length || d.headers.length > CSV_LIMITS.columns || !d.headers.every(v => typeof v === 'string') ||
    !Array.isArray(d.rows) || !d.rows.length || d.rows.length > CSV_LIMITS.rows ||
    !d.rows.every(row => Array.isArray(row) && row.length === d.headers.length && row.every(v => typeof v === 'string')) ||
    !validColumn(d.urlColumn, d.headers) || (d.nameColumn !== null && !validColumn(d.nameColumn, d.headers)) ||
    !Array.isArray(d.opened) || d.opened.length > d.rows.length || !d.opened.every(i => validColumn(i, d.rows))) {
    throw new Error('Stored CSV is invalid. Clear it before importing again.')
  }
  return { ...d, opened: [...new Set(d.opened)] }
}
