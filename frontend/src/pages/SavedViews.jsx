import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { savedViewSearch, serializeDashboardQuery } from '../api/queryParams'

export default function SavedViews() {
  const [views, setViews] = useState([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [viewType, setViewType] = useState('job_links')
  const [filterJson, setFilterJson] = useState('{}')
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [todayPreview, setTodayPreview] = useState(null)
  const [todayBusy, setTodayBusy] = useState(false)
  const navigate = useNavigate()

  const refresh = () => {
    setLoading(true)
    api.getViews()
      .then(setViews)
      .finally(() => setLoading(false))
  }

  useEffect(() => { refresh() }, [])

  const saveView = async () => {
    setError('')
    if (!name.trim()) { setError('Name is required'); return }
    let filters
    try { filters = JSON.parse(filterJson) }
    catch { setError('Invalid JSON in filters'); return }
    if (!filters || typeof filters !== 'object' || Array.isArray(filters)) {
      setError('Filters must be a JSON object')
      return
    }
    try {
      if (viewType === 'job_links' && ['location_country_mode', 'location_countries', 'locationCountryMode', 'locationCountries'].some(key => Object.prototype.hasOwnProperty.call(filters, key))) {
        filters = serializeDashboardQuery(filters, { includePagination: false, includeFalse: true })
        // Verify that the backend can apply the filter before persisting a new view.
        await api.getRows({ ...filters, page: 1, pageSize: 1 })
      }
      await api.saveView({ name: name.trim(), view_type: viewType, filters })
      setEditingId(null)
      setName('')
      setFilterJson('{}')
      refresh()
    } catch (err) {
      const detail = err?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : err?.message || 'Could not save this view. Please retry.')
    }
  }

  const deleteView = async (id) => {
    if (!window.confirm('Delete this saved view?')) return
    await api.deleteView(id)
    refresh()
  }

  const applyView = (view) => {
    setError('')
    try {
      const query = savedViewSearch(view.view_type, view.filters || {}, view.id).toString()
      if (view.view_type === 'job_links') {
        navigate(`/?${query}`)
      } else if (view.view_type === 'applications') {
        navigate(`/applications?${query}`)
      } else if (view.view_type === 'pipeline') {
        navigate(`/pipeline?view=${view.id}`)
      }
    } catch (err) {
      setError(`Saved view cannot be applied: ${err.message}`)
    }
  }

  const editView = (view) => {
    setEditingId(view.id)
    setName(view.name)
    setViewType(view.view_type)
    setFilterJson(JSON.stringify(view.filters, null, 2))
  }

  const duplicateView = async (id) => {
    setError('')
    try {
      await api.duplicateView(id)
      refresh()
    } catch (err) {
      const detail = err?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Could not duplicate this saved view.')
    }
  }

  const togglePin = async (id) => {
    await api.pinView(id)
    refresh()
  }

  const previewAddToToday = async (view) => {
    setError('')
    if (view.view_type !== 'job_links') {
      setError('Add to Today is available for Job Links saved views only.')
      return
    }
    setTodayPreview(null)
    setTodayBusy(true)
    try {
      const result = await api.getRows({ ...(view.filters || {}), page: 1, pageSize: 1 })
      const total = Number(result.total_count ?? (result.rows || []).length)
      setTodayPreview({ view, total, limit: Math.min(total, 20), result: null })
    } catch (err) {
      setError('Could not count this saved view. Please retry.')
    } finally {
      setTodayBusy(false)
    }
  }

  const confirmAddToToday = async () => {
    if (!todayPreview || todayPreview.limit < 1 || todayBusy) return
    setTodayBusy(true)
    setError('')
    try {
      const result = await api.addViewToToday(todayPreview.view.id, todayPreview.limit)
      setTodayPreview((prev) => ({ ...prev, result }))
    } catch (err) {
      setError('Could not add this saved view to Today. Please retry.')
    } finally {
      setTodayBusy(false)
    }
  }

  const createDefaults = async () => {
    const result = await api.createDefaultViews()
    alert(`Created ${result.created} default views`)
    refresh()
  }

  return (
    <div className="container">
      <div className="page-header-row">
        <div>
          <h2>Saved Views</h2>
          <p>Save and recall filter combinations for quick access.</p>
        </div>
        <button className="btn btn-blue" onClick={createDefaults}>Create default views</button>
      </div>

      {todayPreview && (
        <div className="saved-view-form" data-testid="today-view-preview" role="region" aria-label="Add saved view to Today preview">
          <div className="table-controls">
            <div>
              <strong>Origin: {todayPreview.view.name}</strong>
              <p style={{ margin: '6px 0 0' }}>
                Exact matches: {todayPreview.total}. {todayPreview.limit > 0
                  ? `Add the first ${todayPreview.limit} action${todayPreview.limit === 1 ? '' : 's'} to Today (maximum 20).`
                  : 'There are no matching rows to add.'}
              </p>
              {todayPreview.result && (
                <p role="status" style={{ margin: '6px 0 0' }}>
                  Created {todayPreview.result.created}, already pending {todayPreview.result.existing}, completed {todayPreview.result.completed}.
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {!todayPreview.result && (
                <button className="btn btn-green" disabled={todayBusy || todayPreview.limit < 1} onClick={confirmAddToToday}>
                  {todayBusy ? 'Adding...' : `Add ${todayPreview.limit} to Today`}
                </button>
              )}
              <button className="btn btn-grey" disabled={todayBusy} onClick={() => setTodayPreview(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      <div className="saved-view-form">
        <div className="table-controls">
          <div><label>View name</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. High score remote jobs" /></div>
          <div><label>Page</label><select value={viewType} onChange={(e) => setViewType(e.target.value)}>
            <option value="job_links">Job Links</option>
            <option value="applications">Applications</option>
            <option value="pipeline">Pipeline</option>
          </select></div>
          <div><label htmlFor="saved-view-filters">Filters (JSON)</label><textarea id="saved-view-filters" className="filter-json-input" value={filterJson} onChange={(e) => setFilterJson(e.target.value)} rows={3} />
            {viewType === 'job_links' && <small>Country example: {'{"location_country_mode":"exclude","location_countries":"India;United States"}'}. Use include or exclude with a semicolon-separated list.</small>}
          </div>
          <div>
            <button className="btn btn-green" onClick={saveView}>{editingId ? 'Update view' : 'Save view'}</button>
            {editingId && <button className="btn btn-grey" style={{ marginLeft: 8 }} onClick={() => { setEditingId(null); setName(''); setFilterJson('{}') }}>Cancel</button>}
          </div>
          {error && <div className="error-msg">{error}</div>}
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <div className="loading-spinner" />
          <p>Loading saved views...</p>
        </div>
      ) : views.length === 0 ? (
        <div className="empty-state">
          <h3>No saved views yet</h3>
          <p>Save filter combinations above to quickly access your most-used searches. Or click "Create default views" for pre-built filters.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Page</th><th>Filters</th><th>Pinned</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              {views.map((v) => (
                <tr key={v.id} className={v.is_pinned ? 'selected-row' : ''}>
                  <td>{v.name}</td>
                  <td>{v.view_type}</td>
                  <td><code style={{ fontSize: 12 }}>{JSON.stringify(v.filters)}</code></td>
                  <td>{v.is_pinned ? 'Yes' : ''}</td>
                  <td>{new Date(v.created_at).toLocaleDateString()}</td>
                  <td>
                    <button className="btn btn-blue" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} onClick={() => applyView(v)}>Apply</button>
                    {v.view_type === 'job_links' && <button className="btn btn-green" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} disabled={todayBusy} onClick={() => previewAddToToday(v)}>Add to Today</button>}
                    <button className="btn btn-grey" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} onClick={() => editView(v)}>Edit</button>
                    <button className="btn btn-grey" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} onClick={() => duplicateView(v.id)}>Duplicate</button>
                    <button className="btn btn-grey" style={{ padding: '4px 8px', fontSize: 12, marginRight: 4 }} onClick={() => togglePin(v.id)}>{v.is_pinned ? 'Unpin' : 'Pin'}</button>
                    <button className="btn btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => deleteView(v.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
