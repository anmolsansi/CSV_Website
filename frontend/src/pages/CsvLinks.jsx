import { useMemo, useRef, useState } from 'react'
import { openJobs, reserveTabs } from '../api/openJobs'
import { CSV_LIMITS, parseCsvLinks, guessUrlColumn, createCsvDataset, csvLinkStatus, filterCsvLinks, csvLinkCandidates, csvLinksStorageKey, saveCsvDataset, loadCsvDataset } from '../api/csvLinks'

const PAGE_SIZE = 50
const headerLabel = (header, index) => (header.trim() || '(blank header)') + ' · Column ' + (index + 1)

function restore(key) {
  try { return { data: loadCsvDataset(window.sessionStorage, key), error: '' } }
  catch { return { data: null, error: 'Could not read saved CSV data. Clear the session data or import a new file.' } }
}

export default function CsvLinks({ user }) {
  const key = csvLinksStorageKey(user)
  const [initial] = useState(() => restore(key))
  const [data, setData] = useState(initial.data)
  const [pending, setPending] = useState(null)
  const [urlColumn, setUrlColumn] = useState('')
  const [nameColumn, setNameColumn] = useState('')
  const [error, setError] = useState(initial.error)
  const [message, setMessage] = useState('')
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState([])
  const lock = useRef(false)
  const input = useRef(null)
  const filtered = useMemo(() => data ? filterCsvLinks(data, search, status) : [], [data, search, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const shownPage = Math.min(page, pageCount)
  const visible = filtered.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE)
  const opened = useMemo(() => new Set(data?.opened || []), [data])
  const top = useMemo(() => data ? csvLinkCandidates(data, filtered, 10) : [], [data, filtered])
  const selection = useMemo(() => data ? csvLinkCandidates(data, filtered.filter(i => selected.includes(i)), 10, false) : [], [data, filtered, selected])

  const resetBrowse = () => { setSearch(''); setStatus('all'); setPage(1); setSelected([]) }
  const chooseFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || lock.current) return
    setReading(true); setPending(null); setError(''); setMessage('')
    try {
      if (file.size > CSV_LIMITS.bytes) throw new Error('Choose a UTF-8 CSV file no larger than 2 MiB.')
      let source
      try { source = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()) }
      catch { throw new Error('Choose a valid UTF-8 CSV file.') }
      const parsed = parseCsvLinks(source)
      const guessed = guessUrlColumn(parsed.headers)
      setUrlColumn(guessed === null ? '' : String(guessed))
      setNameColumn('')
      setPending({ ...parsed, filename: file.name })
    } catch (e) { setError(e.message || 'Could not read CSV.') }
    finally { setReading(false) }
  }

  const importFile = () => {
    if (!pending || urlColumn === '' || reading || lock.current) return
    if (data && !window.confirm('Replace the current CSV and its opened-link history?')) return
    try {
      const next = createCsvDataset(pending, pending.filename, Number(urlColumn), nameColumn === '' ? null : Number(nameColumn))
      saveCsvDataset(window.sessionStorage, key, next)
      setData(next); setPending(null); resetBrowse(); setError('')
      setMessage('Imported ' + next.rows.length + ' rows.')
    } catch (e) { setError(e.message || 'Could not save CSV in this browser session.') }
  }

  const clearFile = () => {
    if (lock.current || !window.confirm('Clear CSV data and opened-link history from this browser tab?')) return
    try {
      window.sessionStorage.removeItem(key)
      setData(null); setPending(null); resetBrowse(); setError(''); setMessage('CSV session data cleared.')
    } catch { setError('Could not clear browser session data.') }
  }

  const open = async (candidates) => {
    if (!data || !candidates.length || lock.current || reading) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    let tabs = []
    const visited = new Set(data.opened)
    try {
      tabs = reserveTabs(candidates.length)
      if (!tabs.length) { setError('Allow pop-ups for JobGrid, then retry.'); return }
      const result = await openJobs(tabs, candidates, id => { visited.add(id) })
      const next = { ...data, opened: [...visited] }
      setData(next)
      try { saveCsvDataset(window.sessionStorage, key, next) }
      catch { setError('Links opened, but their status could not be saved to this browser session.') }
      setSelected([])
      setMessage('Opened ' + result.opened + ' links.' + (result.opened < candidates.length ? ' Some links could not be opened. Check pop-up settings and retry.' : ''))
    } catch {
      tabs.forEach(tab => { try { if (tab.location.href === 'about:blank') tab.close() } catch {} })
      setError('Could not open links. Check browser pop-up settings.')
    } finally { lock.current = false; setBusy(false) }
  }

  return (
    <section className="csv-links-page" aria-labelledby="csv-links-title">
      <div className="page-header-row"><div><h2 id="csv-links-title">CSV Links</h2><p>Open URLs from any header-based CSV without importing jobs or applications.</p></div></div>
      <p>Data stays in this browser tab for the current session. It is not uploaded, synced or included in JobGrid backups. Clear data before sharing the browser.</p>
      <div className="csv-links-panel">
        <label htmlFor="csv-links-file">Choose CSV file (UTF-8, up to 2 MiB)</label>
        <input ref={input} id="csv-links-file" type="file" accept=".csv,text/csv" onChange={chooseFile} disabled={reading || busy} />
        {reading && <p role="status">Reading CSV…</p>}
        {pending && (
          <>
            <h3>Map columns</h3>
            <p>{pending.filename} · {pending.rows.length} rows · {pending.headers.length} columns</p>
            <div className="csv-links-controls">
              <label>URL column (required)
                <select value={urlColumn} onChange={e => setUrlColumn(e.target.value)} disabled={busy || reading}>
                  <option value="">Choose URL column</option>
                  {pending.headers.map((h, i) => <option key={i} value={i}>{headerLabel(h, i)}</option>)}
                </select>
              </label>
              <label>Display name column (optional)
                <select value={nameColumn} onChange={e => setNameColumn(e.target.value)} disabled={busy || reading}>
                  <option value="">Keep original columns</option>
                  {pending.headers.map((h, i) => <option key={i} value={i}>{headerLabel(h, i)}</option>)}
                </select>
              </label>
            </div>
            <p>Only absolute HTTP and HTTPS URLs without credentials can be opened. Other values remain visible as invalid links.</p>
            <div className="table-wrap csv-links-table">
              <table aria-label="CSV import preview">
                <thead><tr>{pending.headers.map((h, i) => <th key={i} scope="col">{headerLabel(h, i)}</th>)}</tr></thead>
                <tbody>{pending.rows.slice(0, 5).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="csv-links-actions">
              <button type="button" className="btn btn-blue" disabled={urlColumn === '' || reading || busy} onClick={importFile}>{data ? 'Replace CSV' : 'Import CSV'}</button>
              <button type="button" className="btn btn-grey" onClick={() => setPending(null)} disabled={busy || reading}>Cancel import</button>
            </div>
          </>
        )}
      </div>
      {error && <p role="alert" className="error-msg">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!data && <div className="csv-links-panel"><p>No CSV imported yet.</p>{initial.error && <button type="button" className="btn btn-grey" disabled={reading || busy} onClick={clearFile}>Clear session data</button>}</div>}
      {data && (
        <div className="csv-links-panel">
          <h3>{data.filename}</h3>
          <p>{data.rows.length} rows · {opened.size} opened · URL: {headerLabel(data.headers[data.urlColumn], data.urlColumn)}</p>
          <div className="csv-links-controls">
            <label>Search CSV<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); setSelected([]) }} disabled={busy} /></label>
            <label>Link status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); setSelected([]) }} disabled={busy}>
              <option value="all">All</option><option value="unopened">Unopened</option><option value="opened">Opened</option><option value="invalid">Invalid</option>
            </select></label>
          </div>
          <div className="csv-links-actions">
            <button type="button" className="btn btn-blue" disabled={busy || reading || !selection.length} onClick={() => open(selection)}>Open selected ({selection.length}/10)</button>
            <button type="button" className="btn btn-blue" disabled={busy || reading || !top.length} onClick={() => open(top.slice(0, 5))}>Open top 5 unopened</button>
            <button type="button" className="btn btn-blue" disabled={busy || reading || !top.length} onClick={() => open(top)}>Open top 10 unopened</button>
            <button type="button" className="btn btn-grey" disabled={busy || reading} onClick={clearFile}>Clear CSV</button>
          </div>
          <p>{busy ? 'Opening links…' : filtered.length + ' matching rows. Select up to 10 rows per batch. Top links follow original CSV order.'}</p>
          <div className="table-wrap csv-links-table">
            <table aria-label="CSV links">
              <thead><tr><th scope="col">Select</th><th scope="col">Status</th><th scope="col">Action</th>{data.headers.map((h, i) => <th key={i} scope="col">{headerLabel(h, i)}{i === data.urlColumn ? ' (URL)' : ''}{i === data.nameColumn ? ' (Name)' : ''}</th>)}</tr></thead>
              <tbody>
                {visible.map(i => {
                  const row = data.rows[i], state = csvLinkStatus(data, i, opened), label = data.nameColumn === null ? 'row ' + (i + 1) : (row[data.nameColumn] || 'row ' + (i + 1))
                  return <tr key={i}>
                    <td><input type="checkbox" aria-label={'Select row ' + (i + 1)} checked={selected.includes(i)} disabled={busy || state === 'invalid' || (!selected.includes(i) && selected.length >= 10)} onChange={e => setSelected(prev => e.target.checked ? [...prev, i] : prev.filter(n => n !== i))} /></td>
                    <td>{state === 'invalid' ? 'Invalid URL' : state === 'opened' ? 'Opened' : 'Unopened'}</td>
                    <td><button type="button" className="btn btn-grey btn-sm" aria-label={'Open ' + label + ' (row ' + (i + 1) + ')'} disabled={busy || reading || state === 'invalid'} onClick={() => open(csvLinkCandidates(data, [i], 1, false))}>Open</button></td>
                    {row.map((v, j) => <td key={j}>{v}</td>)}
                  </tr>
                })}
                {!visible.length && <tr><td colSpan={data.headers.length + 3}>No matching rows.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="csv-links-actions">
            <button type="button" className="btn btn-grey" disabled={busy || shownPage <= 1} onClick={() => { setPage(shownPage - 1); setSelected([]) }}>Previous</button>
            <span>Page {shownPage} of {pageCount}</span>
            <button type="button" className="btn btn-grey" disabled={busy || shownPage >= pageCount} onClick={() => { setPage(shownPage + 1); setSelected([]) }}>Next</button>
          </div>
        </div>
      )}
    </section>
  )
}
