import { useEffect, useState } from 'react'
import { api } from '../api/client'

const DEFAULT_QUERY = Object.freeze({ q: '', application_state: 'all', page: 1, page_size: 50 })

export default function OpenedLinks({ query = DEFAULT_QUERY }) {
  const { q = '', application_state = 'all', page = 1, page_size = 50 } = query
  const [result, setResult] = useState(null)

  useEffect(() => {
    api.listOpenedLinks({ q, application_state, page, page_size }).then(setResult).catch(() => setResult(null))
  }, [q, application_state, page, page_size])

  return (
    <section aria-label="Opened Links">
      <h2>Opened Links</h2>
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
