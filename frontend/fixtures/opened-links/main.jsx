import React, { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import OpenedLinks from '../../src/components/OpenedLinks'

function Fixture() {
  const [mounted, setMounted] = useState(true)
  const [query, setQuery] = useState({ q: '', application_state: 'all', page: 1, page_size: 50 })
  return <>
    <label>Fixture query <input value={query.q} onChange={e => setQuery(current => ({ ...current, q: e.target.value }))} /></label>
    <label>Fixture state <select value={query.application_state} onChange={e => setQuery(current => ({ ...current, application_state: e.target.value }))}>
      <option value="all">All</option><option value="opened">Opened</option><option value="applied">Applied</option>
    </select></label>
    <button type="button" onClick={() => setQuery(current => ({ ...current, page: 2 }))}>Fixture page 2</button>
    <button type="button" onClick={() => setQuery(current => ({ ...current, page: 3, page_size: 2 }))}>Fixture page 3 size 2</button>
    <button type="button" onClick={() => setMounted(value => !value)}>{mounted ? 'Unmount panel' : 'Mount panel'}</button>
    {mounted && <OpenedLinks query={query} onQueryChange={setQuery} />}
  </>
}
createRoot(document.getElementById('root')).render(<StrictMode><Fixture /></StrictMode>)
