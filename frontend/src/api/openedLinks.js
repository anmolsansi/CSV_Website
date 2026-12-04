// OL-31: isolate the four supported wire parameters without changing the shared client.
export function openedLinksParams({ q, application_state, page, page_size } = {}) {
  return Object.fromEntries(
    Object.entries({ q, application_state, page, page_size }).filter(([, value]) => value !== undefined)
  )
}

export function listOpenedLinks(client, params = {}) {
  return client.get('/crm/opened-links', { params: openedLinksParams(params) }).then(response => response.data)
}
