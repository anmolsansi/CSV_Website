import React, { StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from '../../src/api/client'
import OpenedLinks from '../../src/components/OpenedLinks'
import { beginOpenedLinksRead } from '../../src/components/openedLinksRead'

let readCount = 0
const listOpenedLinks = api.listOpenedLinks
api.listOpenedLinks = (query) => {
  const id = ++readCount
  document.documentElement.dataset.fixtureReads = String(id)
  return listOpenedLinks(query).finally(() => {
    // The next task runs after the component's promise handlers. The marker
    // then joins React's default-priority queue, behind any update from this read.
    setTimeout(() => window.dispatchEvent(new CustomEvent('fixture:read-settled', { detail: id })), 0)
  })
}

function TracedPanel({ recordEffect, ...props }) {
  useEffect(() => {
    recordEffect(effects => effects + ' setup')
    return () => recordEffect(effects => effects + ' cleanup')
  }, [recordEffect])
  return <OpenedLinks {...props} />
}

const observePublications = import.meta.env.DEV && new URLSearchParams(window.location.search).has('observe-publications')

// Observe callback attempts directly. After unmount React may discard an update
// silently, so looking at the panel DOM alone cannot prove it was never attempted.
function PublicationProbe({ query, recordPublication }) {
  useEffect(() => {
    const read = beginOpenedLinksRead(api.listOpenedLinks, query, ({ status }) => {
      recordPublication(entries => [...entries, status])
    })
    return read.cancel
  }, [query, recordPublication])
  return null
}

function Fixture() {
  const [mounted, setMounted] = useState(true)
  const [query, setQuery] = useState({ q: '', application_state: 'all', page: 1, page_size: 50 })
  const [settled, setSettled] = useState([])
  const [effects, setEffects] = useState('')
  const [publications, setPublications] = useState([])

  useLayoutEffect(() => {
    const recordSettlement = ({ detail }) => setSettled(reads => [...reads, detail])
    window.addEventListener('fixture:read-settled', recordSettlement)
    return () => window.removeEventListener('fixture:read-settled', recordSettlement)
  }, [])

  return <>
    <label>Fixture query <input value={query.q} onChange={e => setQuery(current => ({ ...current, q: e.target.value }))} /></label>
    <label>Fixture state <select value={query.application_state} onChange={e => setQuery(current => ({ ...current, application_state: e.target.value }))}>
      <option value="all">All</option><option value="opened">Opened</option><option value="applied">Applied</option>
    </select></label>
    <button type="button" onClick={() => setQuery(current => ({ ...current, page: 2 }))}>Fixture page 2</button>
    <button type="button" onClick={() => setQuery(current => ({ ...current, page: 3, page_size: 2 }))}>Fixture page 3 size 2</button>
    <button type="button" onClick={() => setMounted(value => !value)}>{mounted ? 'Unmount panel' : 'Mount panel'}</button>
    <span hidden data-testid="reads-settled">{settled.join(' ')}</span>
    <span hidden data-testid="panel-effects">{effects.trim()}</span>
    {observePublications && <span hidden data-testid="state-publications">{publications.join(' ')}</span>}
    {mounted && (observePublications
      ? <PublicationProbe query={query} recordPublication={setPublications} />
      : <TracedPanel query={query} onQueryChange={setQuery} recordEffect={setEffects} />)}
  </>
}
createRoot(document.getElementById('root')).render(<StrictMode><Fixture /></StrictMode>)
