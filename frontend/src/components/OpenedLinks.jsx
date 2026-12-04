import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { classifyRequestFailure } from '../api/authAvailability'
import { beginOpenedLinksRead, openedLinksResultKind } from './openedLinksRead'

const DEFAULT_QUERY = Object.freeze({ q: '', application_state: 'all', page: 1, page_size: 50 })

export default function OpenedLinks({ query: controlledQuery, onQueryChange } = {}) {
  const [localQuery, setLocalQuery] = useState(DEFAULT_QUERY)
  const query = controlledQuery ?? localQuery
  const { q = '', application_state = 'all', page = 1, page_size = 50 } = query
  const [state, setState] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const requestKey = JSON.stringify([q, application_state, page, page_size, attempt])
  const current = state?.key === requestKey ? state : null
  const result = current?.status === 'success' ? current.result : null
  const kind = result ? openedLinksResultKind(result, current.query) : null
  const recoverPage = () => {
    const next = { q, application_state, page: 1, page_size }
    if (controlledQuery) onQueryChange?.(next)
    else setLocalQuery(next)
  }

  useEffect(() => {
    const request = beginOpenedLinksRead(api.listOpenedLinks, { q, application_state, page, page_size },
      next => setState({ ...next, key: requestKey }))
    return request.cancel
  }, [q, application_state, page, page_size, requestKey])

  return (
    <section aria-label="Opened Links">
      <h2>Opened Links</h2>
      {(!current || current.status === 'pending') && <p role="status">Loading opened links…</p>}
      {current?.status === 'error' && (
        <div>
          <p role="alert">{classifyRequestFailure(current.error)?.message || 'Could not load opened links. Please retry.'}</p>
          <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button>
        </div>
      )}
      {kind === 'history-empty' && <p>No opened links yet.</p>}
      {kind === 'filtered-empty' && <p>No matching opened links. Clear or adjust the search or filter.</p>}
      {kind === 'out-of-range' && (
        <div>
          <p>No results on this page. {result.total} matching links.</p>
          {(!controlledQuery || onQueryChange) && <button type="button" onClick={recoverPage}>Back to first page</button>}
        </div>
      )}
      {kind === 'populated' && (
        <ul>
          {result.items.map(item => (
            <li key={item.job_key}>
              <span>{item.title}</span> <span>{item.company}</span> <span>{item.url}</span>
              {' '}<span>{item.application_state === 'applied' ? 'Applied' : 'Opened'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
