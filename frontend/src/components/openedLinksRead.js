// Each effect owns its query snapshot and invalidates its authority on cleanup.
export function beginOpenedLinksRead(read, query, publish) {
  const snapshot = Object.freeze({ ...query })
  let active = true
  publish({ status: 'pending', query: snapshot })
  const settled = Promise.resolve()
    .then(() => active ? read(snapshot) : undefined)
    .then(result => {
      if (active) publish({ status: 'success', query: snapshot, result })
    }, error => {
      if (active) publish({ status: 'error', query: snapshot, error })
    })
  return { settled, cancel() { active = false } }
}

// Only successful responses are classified; positive total is never empty history.
export function openedLinksResultKind(result, query) {
  if (result.items.length > 0) return 'populated'
  if (result.total > 0) return 'out-of-range'
  return query.q.trim() || query.application_state !== 'all' ? 'filtered-empty' : 'history-empty'
}
