import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { beginOpenedLinksRead } from './openedLinksRead'

const DEFAULT_QUERY = Object.freeze({ q: '', application_state: 'all', page: 1, page_size: 50 })

export default function OpenedLinks({ query = DEFAULT_QUERY }) {
  const { q = '', application_state = 'all', page = 1, page_size = 50 } = query
  const [state, setState] = useState(null)
  const requestKey = JSON.stringify([q, application_state, page, page_size])
  const current = state?.key === requestKey ? state : null
  const result = current?.status === 'success' ? current.result : null

  useEffect(() => {
    const request = beginOpenedLinksRead(api.listOpenedLinks, { q, application_state, page, page_size },
      next => setState({ ...next, key: requestKey }))
    return request.cancel
  }, [q, application_state, page, page_size, requestKey])

  return (
    <section aria-label="Opened Links">
      <h2>Opened Links</h2>
      {(!current || current.status === 'pending') && <p role="status">Loading opened links…</p>}
      {result?.items?.length > 0 && (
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
