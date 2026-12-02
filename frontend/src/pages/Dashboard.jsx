import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { api } from '../api/client'
import { dashboardNavigationState, dashboardStateQuery, queryValidationMessage, serializeDashboardQuery } from '../api/queryParams'
import { reserveTabs, openJobs } from '../api/openJobs'
import { useToast } from '../App'
import CsvUpload from '../components/CsvUpload'
import DataTable from '../components/DataTable'
import RowDrawer from '../components/RowDrawer'
import BackupRestore from '../components/BackupRestore'
import RetentionSettings from '../components/RetentionSettings'
import CountryFilter from '../components/CountryFilter'
import { EMPTY_COUNTRY_FILTER } from '../api/countryFilterState'
import { COUNTRY_FILTER_VERSION } from '../api/countryFilterCapability'

const DEFAULT_SORT = { sortBy: 'created_at', sortDir: 'desc' }
const DEFAULT_FILTERS = { groupBy: '', atsGroup: '', locationGroup: '', ...EMPTY_COUNTRY_FILTER, locationCity: '', searchBucket: '', decision: '', sponsorshipStatus: '', q: '', openedOnly: false, unopenedOnly: false, hasError: false, jdMissing: false, uniqueCompany: false, confirmedUsa: false }
const EMPTY_STATS = { totalUrls: 0, greenUrls: 0, greenToday: 0 }
const DEFAULT_PAGINATION = { page: 1, pageSize: 50, totalCount: 0, hasNext: false }
const DENSITY_OPTIONS = ['comfortable', 'compact', 'dense']
const EMPTY_FILTER_OPTIONS = {
  atsGroups: [],
  locationGroups: [],
  locationCountries: [],
  locationCities: [],
  searchBuckets: [],
  decisions: [],
  sponsorshipStatuses: [],
}

const ANMOL_VIEW_COLUMNS = [
  'ats_group',
  'title',
  'url',
  'display_domain',
  'company_guess',
  'decision',
  'rejection_reasons',
  'location_status',
  'is_usa_role',
  'location_country',
  'location_city',
  'location_state',
  'sponsorship_status',
  'error',
  'salary_min_extracted',
  'salary_max_extracted',
  'resume_match_score',
  'resume_score',
  'fit_category',
  'score_confidence',
  'seniority_level',
  'score_reason',
  'closed_or_unusable_reason',
]

const COLUMN_PRESETS = {
  anmol_view: ANMOL_VIEW_COLUMNS,
  essentials: ['url', 'company_guess', 'title', 'ats_group', 'search_bucket', 'location_group', 'location_country', 'location_city', 'decision', 'sponsorship_status', 'resume_match_score', 'posted_age_days', 'error'],
  scoring: ['url', 'company_guess', 'title', 'resume_match_score', 'fit_category', 'score_confidence', 'seniority_level', 'role_family', 'required_years_min', 'core_languages_extracted', 'core_frameworks_extracted', 'matched_resume_skills', 'missing_or_weaker_skills', 'score_reason'],
  location_salary: ['url', 'company_guess', 'title', 'is_usa_role', 'location_country', 'location_city', 'location_state', 'work_model_extracted', 'salary_min_extracted', 'salary_max_extracted', 'salary_currency_extracted'],
  all: null,
}

const COLUMN_PRESET_LABELS = {
  anmol_view: "Anmol's View",
  essentials: 'Essentials',
  scoring: 'Scoring',
  location_salary: 'Location & Salary',
  all: 'All',
}

function mergeColumnOrder(savedOrder, columns) {
  const validSaved = savedOrder.filter((col) => columns.includes(col))
  const missing = columns.filter((col) => !validSaved.includes(col))
  return [...validSaved, ...missing]
}

function parseClickedAt(clickedAt) {
  if (!clickedAt) {
    return null
  }

  const hasTimezone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(clickedAt)
  const normalized = hasTimezone ? clickedAt : `${clickedAt}Z`
  const parsed = new Date(normalized)

  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function isSameLocalDay(dateA, dateB) {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  )
}

function calculateRowStats(rows) {
  const today = new Date()
  const totalUrls = rows.filter((row) => row.data?.url).length
  const greenUrls = rows.filter((row) => row.clicked).length
  const greenToday = rows.filter((row) => {
    if (!row.clicked) {
      return false
    }
    const clickedAt = parseClickedAt(row.clicked_at)
    return clickedAt ? isSameLocalDay(clickedAt, today) : false
  }).length

  return { totalUrls, greenUrls, greenToday }
}

function normalizeStats(stats) {
  if (!stats) {
    return EMPTY_STATS
  }

  return {
    totalUrls: stats.total_urls || 0,
    greenUrls: stats.green_urls || 0,
    greenToday: stats.green_today || 0,
  }
}

function normalizeFilterOptions(options) {
  if (!options) {
    return EMPTY_FILTER_OPTIONS
  }

  return {
    atsGroups: options.atsGroups || options.ats_groups || [],
    locationGroups: options.locationGroups || options.location_groups || [],
    locationCountries: options.locationCountries || options.location_countries || [],
    locationCities: options.locationCities || options.location_cities || [],
    searchBuckets: options.searchBuckets || options.search_buckets || [],
    decisions: options.decisions || [],
    sponsorshipStatuses: options.sponsorshipStatuses || options.sponsorship_statuses || [],
  }
}

function subtractStats(baseStats, removedStats) {
  return {
    totalUrls: Math.max(0, baseStats.totalUrls - removedStats.totalUrls),
    greenUrls: Math.max(0, baseStats.greenUrls - removedStats.greenUrls),
    greenToday: Math.max(0, baseStats.greenToday - removedStats.greenToday),
  }
}

function buildDeleteConfirmation({ currentStats, rowsToDelete, label, mode }) {
  const removedStats = calculateRowStats(rowsToDelete)
  const after = mode === 'archive' ? currentStats : subtractStats(currentStats, removedStats)
  const actionText = mode === 'archive'
    ? 'Clean from table only. Numbers will stay the same.'
    : 'Delete from database. Numbers will update.'

  return [
    `Remove ${label}?`,
    '',
    actionText,
    '',
    `Rows being removed: ${rowsToDelete.length}`,
    '',
    'Numbers will look like this:',
    `Total URLs: ${currentStats.totalUrls} -> ${after.totalUrls}`,
    `Green URLs: ${currentStats.greenUrls} -> ${after.greenUrls}`,
    `Green today: ${currentStats.greenToday} -> ${after.greenToday}`,
    '',
    mode === 'archive'
      ? 'These rows will disappear from the table, but stay counted in your totals.'
      : 'This permanently deletes the rows and cannot be undone.',
  ].join('\n')
}

function CollapsibleDashboardSection({ sectionKey, title, collapsed, onToggle, children }) {
  const contentId = `dashboard-section-${sectionKey}`
  return (
    <section className={`dashboard-collapsible ${collapsed ? 'dashboard-collapsible-collapsed' : ''}`}>
      <button
        type="button"
        className="dashboard-collapsible-toggle"
        onClick={() => onToggle(sectionKey)}
        aria-expanded={!collapsed}
        aria-controls={contentId}
      >
        <span aria-hidden="true">{collapsed ? '▶' : '▼'}</span>
        <span>{title}</span>
      </button>
      {!collapsed && (
        <div id={contentId} className="dashboard-collapsible-body">
          {children}
        </div>
      )}
    </section>
  )
}

function getDeleteModeFromUser() {
  const answer = window.prompt(
    [
      'How should these rows be removed?',
      '',
      '1 = Clean table only, numbers stay the same',
      '2 = Delete rows, numbers update',
      '',
      'Enter 1 or 2:',
    ].join('\n')
  )

  if (answer === null) {
    return null
  }

  const trimmed = answer.trim()
  if (trimmed === '1') {
    return 'archive'
  }
  if (trimmed === '2') {
    return 'delete'
  }

  window.alert('Invalid choice. Please enter 1 or 2.')
  return null
}

export default function Dashboard() {
  const initialNavigation = useMemo(
    () => dashboardNavigationState(window.location.search, { ...DEFAULT_SORT, ...DEFAULT_FILTERS, page: 1, pageSize: 50 }),
    []
  )
  const initialFilters = { ...DEFAULT_FILTERS, ...initialNavigation.filters }
  const [columns, setColumns] = useState([])
  const [rows, setRows] = useState([])
  const [stats, setStats] = useState(EMPTY_STATS)
  const [hidden, setHidden] = useState([])
  const [columnOrder, setColumnOrder] = useState([])
  const [sort, setSort] = useState(initialNavigation.sort)
  const [filters, setFilters] = useState(initialFilters)
  const [filterOptions, setFilterOptions] = useState(EMPTY_FILTER_OPTIONS)
  const [countryFilterSupported, setCountryFilterSupported] = useState(false)
  const [groupCounts, setGroupCounts] = useState({})
  const [selectedRowIds, setSelectedRowIds] = useState(new Set())
  const [columnsCollapsed, setColumnsCollapsed] = useState(true)
  const [collapsedSections, setCollapsedSections] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('dashboardCollapsedSections') || '{}')
    } catch {
      return {}
    }
  })
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ ...DEFAULT_PAGINATION, page: initialNavigation.page, pageSize: initialNavigation.pageSize })
  const [drawerRow, setDrawerRow] = useState(null)
  const [density, setDensity] = useState(() => localStorage.getItem('density') || 'comfortable')
  const [pinnedColumns, setPinnedColumns] = useState(() => {
    try { return JSON.parse(localStorage.getItem('pinnedColumns') || '[]') } catch { return [] }
  })
  const [columnSearch, setColumnSearch] = useState('')
  const [activePreset, setActivePreset] = useState(null)
  const toast = useToast()
  const batchLock = useRef(false)
  const [openingBatchSize, setOpeningBatchSize] = useState(null)
  const openingBatch = openingBatchSize !== null
  const settledQueryRef = useRef(null)
  const requestSequenceRef = useRef(0)
  const latestRequestRef = useRef({ sort: initialNavigation.sort, filters: initialFilters, page: initialNavigation.page, pageSize: initialNavigation.pageSize })
  const [queryError, setQueryError] = useState(() => queryValidationMessage(initialNavigation))
  const navigationBlockedRef = useRef(Boolean(queryValidationMessage(initialNavigation)))
  const [loadError, setLoadError] = useState('')

  const orderedColumns = useMemo(
    () => mergeColumnOrder(columnOrder, columns),
    [columnOrder, columns]
  )

  const toggleDashboardSection = (sectionKey) => {
    setCollapsedSections((previous) => {
      const next = { ...previous, [sectionKey]: !previous[sectionKey] }
      localStorage.setItem('dashboardCollapsedSections', JSON.stringify(next))
      return next
    })
  }

  const savePreferences = async (nextHidden, nextOrder) => {
    await api.setPreferences({
      hiddenColumns: nextHidden,
      columnOrder: nextOrder,
    })
  }

  const loadRows = (nextSort = latestRequestRef.current.sort, nextFilters = latestRequestRef.current.filters, nextPage = latestRequestRef.current.page, nextPageSize = latestRequestRef.current.pageSize) => {
    if (navigationBlockedRef.current) return Promise.resolve()
    const requestId = ++requestSequenceRef.current
    latestRequestRef.current = { sort: nextSort, filters: nextFilters, page: nextPage, pageSize: nextPageSize }
    const requestQuery = dashboardStateQuery(nextSort, nextFilters, nextPage, nextPageSize)
    settledQueryRef.current = null
    setSelectedRowIds(new Set())
    setDrawerRow(null)
    setLoadError('')
    setLoading(true)
    return api.getRows(requestQuery).then((d) => {
      if (requestId !== requestSequenceRef.current) return
      setColumns(d.columns)
      setRows(d.rows)
      setGroupCounts(d.group_counts || {})
      setStats(normalizeStats(d.stats))
      setFilterOptions(normalizeFilterOptions(d.filter_options))
      setCountryFilterSupported(d.country_filter_version === COUNTRY_FILTER_VERSION)
      setColumnOrder((prev) => mergeColumnOrder(prev, d.columns))
      setSelectedRowIds(new Set())
      setPagination({ page: d.page || nextPage, pageSize: d.page_size || nextPageSize, totalCount: d.total_count ?? d.rows.length, hasNext: d.has_next || false })
      settledQueryRef.current = requestQuery
    }).catch((err) => {
      if (requestId !== requestSequenceRef.current) return
      setRows([])
      setGroupCounts({})
      setPagination({ ...DEFAULT_PAGINATION, page: nextPage, pageSize: nextPageSize })
      const message = err?.message?.startsWith('Country filtering is unavailable') ? err.message : 'Could not load jobs. Please retry.'
      if (message.startsWith('Country filtering is unavailable')) setCountryFilterSupported(false)
      setLoadError(message)
      toast(message, 'error')
    }).finally(() => {
      if (requestId === requestSequenceRef.current) setLoading(false)
    })
  }

  useEffect(() => {
    if (navigationBlockedRef.current) {
      setLoading(false)
      api.getPreferences().then(preferences => {
        setHidden(preferences.hidden_columns || [])
        setColumnOrder(preferences.column_order || [])
      }).catch(() => {})
      return
    }
    const requestId = ++requestSequenceRef.current
    setLoading(true)
    Promise.all([
      api.getRows(dashboardStateQuery(initialNavigation.sort, initialFilters, initialNavigation.page, initialNavigation.pageSize)),
      api.getPreferences(),
    ]).then(([rowData, preferences]) => {
      if (requestId !== requestSequenceRef.current) return
      const savedHidden = preferences.hidden_columns || []
      const savedOrder = preferences.column_order || []
      const nextOrder = mergeColumnOrder(savedOrder, rowData.columns)

      setColumns(rowData.columns)
      setRows(rowData.rows)
      setGroupCounts(rowData.group_counts || {})
      setStats(normalizeStats(rowData.stats))
      setFilterOptions(normalizeFilterOptions(rowData.filter_options))
      setCountryFilterSupported(rowData.country_filter_version === COUNTRY_FILTER_VERSION)
      setHidden(savedHidden)
      setColumnOrder(nextOrder)
      setSelectedRowIds(new Set())
      setPagination({ page: rowData.page || initialNavigation.page, pageSize: rowData.page_size || initialNavigation.pageSize, totalCount: rowData.total_count ?? rowData.rows.length, hasNext: rowData.has_next || false })
      settledQueryRef.current = dashboardStateQuery(initialNavigation.sort, initialFilters, initialNavigation.page, initialNavigation.pageSize)
    }).catch((err) => {
      if (requestId !== requestSequenceRef.current) return
      setRows([])
      setGroupCounts({})
      const message = err?.message?.startsWith('Country filtering is unavailable') ? err.message : 'Could not load jobs. Please retry.'
      if (message.startsWith('Country filtering is unavailable')) setCountryFilterSupported(false)
      setLoadError(message)
      toast(message, 'error')
    }).finally(() => {
      if (requestId === requestSequenceRef.current) setLoading(false)
    })
    return () => { requestSequenceRef.current += 1 }
  }, [])

  const toggleColumn = async (col) => {
    const nextHidden = hidden.includes(col)
      ? hidden.filter((c) => c !== col)
      : [...hidden, col]
    setHidden(nextHidden)
    setActivePreset(null)
    await savePreferences(nextHidden, columnOrder)
  }

  const moveColumn = async (col, direction) => {
    const currentOrder = mergeColumnOrder(columnOrder, columns)
    const index = currentOrder.indexOf(col)
    const nextIndex = index + direction

    if (index === -1 || nextIndex < 0 || nextIndex >= currentOrder.length) {
      return
    }

    const nextOrder = [...currentOrder]
    const [removed] = nextOrder.splice(index, 1)
    nextOrder.splice(nextIndex, 0, removed)

    setColumnOrder(nextOrder)
    await savePreferences(hidden, nextOrder)
  }

  const resetColumnOrder = async () => {
    const nextOrder = [...columns]
    setColumnOrder(nextOrder)
    await savePreferences(hidden, nextOrder)
  }

  const updateSort = async (sortBy, sortDir) => {
    const nextSort = { sortBy, sortDir }
    setSort(nextSort)
    await loadRows(nextSort, filters, 1)
  }

  const updateAtsGroupFilter = async (atsGroup) => {
    const nextFilters = { ...filters, atsGroup }
    setFilters(nextFilters)
    await loadRows(sort, nextFilters, 1)
  }

  const updateFilter = async (key, value) => {
    const nextFilters = { ...filters, [key]: value }
    if (key === 'openedOnly' && value) nextFilters.unopenedOnly = false
    if (key === 'unopenedOnly' && value) nextFilters.openedOnly = false
    setFilters(nextFilters)
    await loadRows(sort, nextFilters, 1)
  }

  const updateCountryFilter = async (patch) => {
    const nextFilters = { ...filters, ...patch }
    setFilters(nextFilters)
    await loadRows(sort, nextFilters, 1)
  }

  const clearFilters = async () => {
    if (navigationBlockedRef.current) {
      navigationBlockedRef.current = false
      setQueryError('')
      window.history.replaceState({}, '', window.location.pathname)
    }
    const nextFilters = DEFAULT_FILTERS
    setFilters(nextFilters)
    await loadRows(sort, nextFilters, 1)
  }

  const goToPage = async (newPage) => {
    await loadRows(sort, filters, newPage)
  }

  const bulkStatusAction = async (status) => {
    if (selectedRowIds.size === 0) return
    const ids = [...selectedRowIds]
    try {
      await api.bulkCreateApplicationsFromRows(ids, status)
    } catch {
      toast('Could not save application status. Please retry.', 'error')
      return
    }
    toast(`Marked ${ids.length} as ${status}`, 'success')
    setSelectedRowIds(new Set())
    await loadRows()
  }

  const bulkFollowUp = async (preset) => {
    if (selectedRowIds.size === 0) return
    const ids = [...selectedRowIds]
    try {
      const result = await api.bulkCreateApplicationsFromRows(ids)
      await Promise.all(result.application_ids.map((id) => api.setFollowUpPreset(id, preset)))
    } catch {
      toast('Could not save all follow-ups. Please retry.', 'error')
      return
    }
    toast(`Set follow-up for ${ids.length} applications`, 'success')
    setSelectedRowIds(new Set())
    await loadRows()
  }

  const toggleRowSelection = (rowId) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev)
      if (next.has(rowId)) {
        next.delete(rowId)
      } else {
        next.add(rowId)
      }
      return next
    })
  }

  const toggleAllRows = () => {
    setSelectedRowIds((prev) => {
      if (rows.length > 0 && prev.size === rows.length) {
        return new Set()
      }
      return new Set(rows.map((row) => row.id))
    })
  }

  const deleteRows = async (rowsToRemove, label) => {
    if (loading || !settledQueryRef.current || navigationBlockedRef.current) return
    if (rowsToRemove.length === 0) {
      return
    }

    const mode = getDeleteModeFromUser()
    if (!mode) {
      return
    }

    const confirmed = window.confirm(
      buildDeleteConfirmation({
        currentStats: stats,
        rowsToDelete: rowsToRemove,
        label,
        mode,
      })
    )

    if (!confirmed) {
      return
    }

    await api.deleteRows(rowsToRemove.map((row) => row.id), mode)
    await loadRows()
  }

  const deleteSelectedRows = () => {
    const rowsToRemove = rows.filter((row) => selectedRowIds.has(row.id))
    deleteRows(rowsToRemove, `${rowsToRemove.length} selected row${rowsToRemove.length === 1 ? '' : 's'}`)
  }

  const deleteAllShownRows = () => {
    deleteRows(rows, `all ${rows.length} row${rows.length === 1 ? '' : 's'} currently shown`)
  }

  const sendToApplications = async () => {
    if (selectedRowIds.size === 0) return
    const ids = [...selectedRowIds]
    const result = await api.bulkCreateApplicationsFromRows(ids)
    toast(`Created: ${result.created}, Updated: ${result.updated}`, 'success')
    await loadRows()
  }

  const openBatch = async (selectedRows = null, limit = 5) => {
    if (batchLock.current || loading || navigationBlockedRef.current || !settledQueryRef.current) return
    const requestId = requestSequenceRef.current
    batchLock.current = true
    setOpeningBatchSize(selectedRows ? 'selected' : limit)
    let tabs = []
    try {
      tabs = reserveTabs(selectedRows ? selectedRows.length : limit)
      if (!tabs.length) {
        toast('Allow pop-ups for JobGrid in Chrome, then retry.', 'warning')
        return
      }
      const candidates = selectedRows || (await api.getRows({
        ...sort, ...filters, unopenedOnly: true, openableOnly: true, page: 1, pageSize: limit,
      })).rows
      if (requestId !== requestSequenceRef.current || !settledQueryRef.current) {
        tabs.forEach(tab => { try { tab.close() } catch { /* Already closed. */ } })
        toast('Filters changed before the jobs could be opened. Retry with the current filters.', 'warning')
        return
      }
      const result = await openJobs(tabs, candidates, api.openRow)
      if (!candidates.length) toast('No unopened links match the current filters.', 'warning')
      else if (result.failed) toast(`Opened ${result.opened} tabs, but ${result.failed} visits could not be saved. Refresh before retrying.`, 'error')
      else toast(`Opened ${result.opened} links.`, 'success')
      if (candidates.length > tabs.length) toast('Some tabs were blocked. Allow pop-ups for JobGrid, then retry.', 'warning')
      if (result.invalid) toast('Skipped an invalid or unavailable link.', 'warning')
      if (requestId === requestSequenceRef.current) await loadRows()
    } catch {
      tabs.forEach((tab) => { try { if (tab.location.href === 'about:blank') tab.close() } catch { /* Already navigated. */ } })
      toast('Could not load or refresh jobs. Please retry.', 'error')
    } finally {
      batchLock.current = false
      setOpeningBatchSize(null)
    }
  }

  const openSelected = () => {
    if (selectedRowIds.size) return openBatch(rows.filter((row) => selectedRowIds.has(row.id)))
  }
  const openNext5 = () => openBatch(null, 5)
  const openNext10 = () => openBatch(null, 10)

  const toggleDensity = () => {
    const idx = DENSITY_OPTIONS.indexOf(density)
    const next = DENSITY_OPTIONS[(idx + 1) % DENSITY_OPTIONS.length]
    setDensity(next)
    localStorage.setItem('density', next)
  }

  const togglePinColumn = (col) => {
    setPinnedColumns((prev) => {
      const next = prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]
      localStorage.setItem('pinnedColumns', JSON.stringify(next))
      return next
    })
  }

  const applyPreset = async (presetName) => {
    const presetColumns = COLUMN_PRESETS[presetName]
    let nextHidden
    let nextOrder = columnOrder
    if (presetColumns === null) {
      nextHidden = []
    } else {
      nextHidden = columns.filter((col) => !presetColumns.includes(col))
      if (presetName === 'anmol_view') {
        const currentOrder = mergeColumnOrder(columnOrder, columns)
        const availablePresetColumns = presetColumns.filter((col) => columns.includes(col))
        nextOrder = [
          ...availablePresetColumns,
          ...currentOrder.filter((col) => !availablePresetColumns.includes(col)),
        ]
      }
    }
    setActivePreset(presetName)
    setHidden(nextHidden)
    setColumnOrder(nextOrder)
    await savePreferences(nextHidden, nextOrder)
  }

  const sendNext5ToApplications = async () => {
    if (loading || !settledQueryRef.current || navigationBlockedRef.current) return
    const unclicked = rows.filter((r) => !r.clicked).slice(0, 5)
    if (unclicked.length === 0) { toast('No unclicked rows remaining', 'warning'); return }
    const result = await api.bulkCreateApplicationsFromRows(unclicked.map((r) => r.id))
    toast(`Sent ${unclicked.length} to Applications: ${result.created} created, ${result.updated} updated`, 'success')
    await loadRows()
  }

  const exportApplyPilot = () => {
    if (selectedRowIds.size === 0) return
    if (selectedRowIds.size > 5) {
      window.alert('ApplyPilot V1 supports max 5 jobs per batch. Please select 5 or fewer.')
      return
    }
    const toExport = rows.filter((r) => selectedRowIds.has(r.id))
    const payload = toExport.map((r) => ({
      job_id: r.data.job_id_guess || '',
      company: r.data.company_guess || '',
      title: r.data.title || '',
      url: r.data.url || '',
      ats_group: r.data.ats_group || '',
      search_bucket: r.data.search_bucket || '',
      resume_match_score: r.data.resume_match_score || '',
      jd_text: r.data.jd_text || '',
      sponsorship_status: r.data.sponsorship_status || '',
      location_group: r.data.location_group || '',
      posted_age_days: r.data.posted_age_days || '',
    }))
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'applypilot_batch.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const [exportFormat, setExportFormat] = useState('csv')
  const [exportScope, setExportScope] = useState('all')

  const handleExport = async () => {
    if (loading || !settledQueryRef.current || navigationBlockedRef.current) {
      toast('Wait for the current filters to finish loading before exporting.', 'warning')
      return
    }
    const querySnapshot = dashboardStateQuery(sort, filters, pagination.page, pagination.pageSize)
    const currentSignature = JSON.stringify(serializeDashboardQuery(querySnapshot, { includePagination: false, includeFalse: true }))
    const settledSignature = JSON.stringify(serializeDashboardQuery(settledQueryRef.current, { includePagination: false, includeFalse: true }))
    if (currentSignature !== settledSignature) {
      toast('Filters changed before the matching results settled. Retry after loading finishes.', 'warning')
      return
    }
    const params = { ...querySnapshot, format: exportFormat, scope: exportScope }
    if (exportScope === 'selected') {
      if (selectedRowIds.size === 0) { toast('No rows selected', 'warning'); return }
      params.rowIds = [...selectedRowIds]
    }
    const visibleCols = orderedColumns.filter((col) => !hidden.includes(col))
    if (visibleCols.length > 0 && visibleCols.length < orderedColumns.length) params.columns = visibleCols.join(',')
    const requestId = requestSequenceRef.current
    try {
      const res = await api.exportDashboard(params)
      if (requestId !== requestSequenceRef.current || !settledQueryRef.current) {
        toast('Filters changed before the export completed. No file was downloaded.', 'warning')
        return
      }
      const ext = exportFormat === 'json' ? 'json' : 'csv'
      const blob = new Blob([res.data], { type: ext === 'json' ? 'application/json' : 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `dashboard_export.${ext}`
      a.click()
      URL.revokeObjectURL(url)
      toast('Export downloaded', 'success')
    } catch {
      toast('Export failed. No file was downloaded. Please retry.', 'error')
    }
  }

  const handleClick = (row) => openBatch([row])

  const handleKeyDown = useCallback((e) => {
    if (e.target.closest?.('.country-filter-control') || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
      return
    }
    switch (e.key.toLowerCase()) {
      case 'o':
        e.preventDefault()
        if (selectedRowIds.size > 0) openSelected()
        break
      case 'a':
        e.preventDefault()
        if (selectedRowIds.size > 0) sendToApplications()
        break
      case 's':
        e.preventDefault()
        if (selectedRowIds.size > 0) exportApplyPilot()
        break
      case 'x':
        e.preventDefault()
        if (selectedRowIds.size > 0) deleteSelectedRows()
        break
      case 'f':
        e.preventDefault()
        if (selectedRowIds.size > 0) bulkFollowUp('3_days')
        break
      case 'n':
        e.preventDefault()
        if (selectedRowIds.size > 0) bulkStatusAction('not_applying')
        break
      case 'r':
        e.preventDefault()
        if (selectedRowIds.size > 0) bulkStatusAction('applied')
        break
      default:
        break
    }
  }, [selectedRowIds.size, openSelected, sendToApplications, exportApplyPilot, deleteSelectedRows, bulkFollowUp, bulkStatusAction])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const clearNavigationError = () => {
    navigationBlockedRef.current = false
    window.history.replaceState({}, '', window.location.pathname)
    setQueryError('')
    setSort(DEFAULT_SORT)
    setFilters(DEFAULT_FILTERS)
    setPagination(DEFAULT_PAGINATION)
    loadRows(DEFAULT_SORT, DEFAULT_FILTERS, 1, DEFAULT_PAGINATION.pageSize)
  }

  return (
    <div className="container">
        {queryError && <div className="error-msg" role="alert">{queryError} <button className="btn btn-grey btn-sm" onClick={clearNavigationError}>Clear saved-view filters</button></div>}
        <CollapsibleDashboardSection
          sectionKey="upload"
          title="CSV upload"
          collapsed={Boolean(collapsedSections.upload)}
          onToggle={toggleDashboardSection}
        >
          <CsvUpload onUploaded={() => loadRows()} />
        </CollapsibleDashboardSection>

        <CollapsibleDashboardSection
          sectionKey="stats"
          title="Dashboard stats"
          collapsed={Boolean(collapsedSections.stats)}
          onToggle={toggleDashboardSection}
        >
          <div className="stats-grid">
            <div className="stat-card">
              <span>Total URLs counted</span>
              <strong>{stats.totalUrls}</strong>
            </div>
            <div className="stat-card">
              <span>Green URLs</span>
              <strong>{stats.greenUrls}</strong>
            </div>
            <div className="stat-card">
              <span>Green today</span>
              <strong>{stats.greenToday}</strong>
            </div>
          </div>
        </CollapsibleDashboardSection>

        <CollapsibleDashboardSection
          sectionKey="retention"
          title="Retention & maintenance"
          collapsed={Boolean(collapsedSections.retention)}
          onToggle={toggleDashboardSection}
        >
          <RetentionSettings />
        </CollapsibleDashboardSection>

        <CollapsibleDashboardSection
          sectionKey="export"
          title="Export & backup"
          collapsed={Boolean(collapsedSections.export)}
          onToggle={toggleDashboardSection}
        >
        <div className="export-bar">
          <label>Export</label>
          <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value)}>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
          <select value={exportScope} onChange={(e) => setExportScope(e.target.value)}>
            <option value="all">All rows</option>
            <option value="filtered">Filtered rows</option>
            <option value="selected">Selected rows</option>
          </select>
          <button className="btn btn-grey" onClick={handleExport} disabled={loading || Boolean(queryError || loadError)}>Download</button>
          <span style={{ borderLeft: '1px solid #d1d5db', height: 20, margin: '0 4px' }} />
          <BackupRestore
  onRestored={() => Promise.all([
    loadRows(undefined, undefined, 1),
    api.getApplications({ page: 1, page_size: 1 }),
    api.getCompanies({ page: 1, page_size: 1 }),
  ])}
  toast={toast}
/>
          <span style={{ borderLeft: '1px solid #d1d5db', height: 20, margin: '0 4px' }} />
          <button className="btn btn-grey btn-sm" onClick={toggleDensity} title="Toggle density">
            {density === 'comfortable' ? 'Comfortable' : density === 'compact' ? 'Compact' : 'Dense'}
          </button>
        </div>
        </CollapsibleDashboardSection>

        <CollapsibleDashboardSection
          sectionKey="filters"
          title="Sort & filters"
          collapsed={Boolean(collapsedSections.filters)}
          onToggle={toggleDashboardSection}
        >
        <div className="table-controls">
          <div>
            <label htmlFor="sort-column">Sort by</label>
            <select
              id="sort-column"
              value={sort.sortBy}
              onChange={(e) => updateSort(e.target.value, sort.sortDir)}
            >
              <option value="created_at">Upload date</option>
              <option value="clicked_at">Click date</option>
              {columns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sort-direction">Direction</label>
            <select
              id="sort-direction"
              value={sort.sortDir}
              onChange={(e) => updateSort(sort.sortBy, e.target.value)}
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>

          <div>
            <label htmlFor="group-by">Group by</label>
            <select
              id="group-by"
              value={filters.groupBy || ''}
              onChange={(e) => updateFilter('groupBy', e.target.value)}
            >
              <option value="">No grouping</option>
              <option value="company_guess">Company</option>
              <option value="ats_group">ATS group</option>
              <option value="location_country">Country</option>
              <option value="location_city">City</option>
              <option value="is_usa_role">USA status</option>
              <option value="rejection_reasons">Rejection reason</option>
            </select>
          </div>

          <div>
            <label htmlFor="ats-group-filter">ATS group</label>
            <select
              id="ats-group-filter"
              value={filters.atsGroup}
              onChange={(e) => updateFilter('atsGroup', e.target.value)}
            >
              <option value="">All ATS groups</option>
              {filterOptions.atsGroups?.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="location-group-filter">Work arrangement</label>
            <select
              id="location-group-filter"
              value={filters.locationGroup}
              onChange={(e) => updateFilter('locationGroup', e.target.value)}
            >
              <option value="">All work arrangements</option>
              {filterOptions.locationGroups?.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <CountryFilter
            filters={filters}
            options={filterOptions.locationCountries}
            supported={countryFilterSupported}
            loading={loading}
            disabled={openingBatch || Boolean(queryError)}
            onChange={updateCountryFilter}
          />

          <div>
            <label htmlFor="city-filter">City</label>
            <select
              id="city-filter"
              value={filters.locationCity}
              onChange={(e) => updateFilter('locationCity', e.target.value)}
            >
              <option value="">All cities</option>
              {filterOptions.locationCities?.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="search-bucket-filter">Bucket</label>
            <select
              id="search-bucket-filter"
              value={filters.searchBucket}
              onChange={(e) => updateFilter('searchBucket', e.target.value)}
            >
              <option value="">All buckets</option>
              {filterOptions.searchBuckets?.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="decision-filter">Decision</label>
            <select
              id="decision-filter"
              value={filters.decision}
              onChange={(e) => updateFilter('decision', e.target.value)}
            >
              <option value="">All</option>
              {filterOptions.decisions?.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sponsorship-filter">Sponsorship</label>
            <select
              id="sponsorship-filter"
              value={filters.sponsorshipStatus}
              onChange={(e) => updateFilter('sponsorshipStatus', e.target.value)}
            >
              <option value="">All</option>
              {filterOptions.sponsorshipStatuses?.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="search-filter">Search</label>
            <input
              id="search-filter"
              type="text"
              value={filters.q}
              onChange={(e) => updateFilter('q', e.target.value)}
              placeholder="Company, title, URL"
            />
          </div>

          <div className="checkbox-filter">
            <label><input type="checkbox" checked={filters.openedOnly} onChange={(e) => updateFilter('openedOnly', e.target.checked)} /> Opened only</label>
            <label><input type="checkbox" checked={filters.unopenedOnly} onChange={(e) => updateFilter('unopenedOnly', e.target.checked)} /> Unopened only</label>
            <label><input type="checkbox" checked={filters.hasError} onChange={(e) => updateFilter('hasError', e.target.checked)} /> Has error</label>
            <label><input type="checkbox" checked={filters.jdMissing} onChange={(e) => updateFilter('jdMissing', e.target.checked)} /> JD missing</label>
            <label><input type="checkbox" checked={filters.uniqueCompany} onChange={(e) => updateFilter('uniqueCompany', e.target.checked)} /> Unique company</label>
            <label><input type="checkbox" checked={filters.confirmedUsa} onChange={(e) => updateFilter('confirmedUsa', e.target.checked)} /> Confirmed USA</label>
          </div>

          <div className="table-control-actions">
            <label>Rows shown</label>
            <span>{rows.length} of {pagination.totalCount}</span>
            <button className="btn btn-grey" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        </div>

        {pagination.totalCount > pagination.pageSize && (
          <div className="pagination-controls">
            <button className="btn btn-grey btn-sm" disabled={pagination.page <= 1} onClick={() => goToPage(1)}>First</button>
            <button className="btn btn-grey btn-sm" disabled={pagination.page <= 1} onClick={() => goToPage(pagination.page - 1)}>Prev</button>
            <span className="pagination-info">Page {pagination.page} of {Math.ceil(pagination.totalCount / pagination.pageSize)}</span>
            <button className="btn btn-grey btn-sm" disabled={!pagination.hasNext} onClick={() => goToPage(pagination.page + 1)}>Next</button>
            <button className="btn btn-grey btn-sm" disabled={!pagination.hasNext} onClick={() => goToPage(Math.ceil(pagination.totalCount / pagination.pageSize))}>Last</button>
          </div>
        )}
        </CollapsibleDashboardSection>

        {selectedRowIds.size > 0 && (
          <div className="sticky-toolbar">
            <span className="toolbar-count"><strong>{selectedRowIds.size}</strong> selected</span>
            <button className="btn btn-blue" onClick={openSelected}>Open selected</button>
            <button className="btn btn-blue" onClick={sendToApplications} title="Track selected jobs without confirming submission">Send to Applications</button>
            <button className="btn btn-green" onClick={() => bulkStatusAction('applied')} title="Confirm submission of selected jobs">Mark applied</button>
            <button className="btn btn-grey" onClick={() => bulkStatusAction('not_applying')}>Not applying</button>
            <button className="btn btn-grey" onClick={() => bulkStatusAction('follow_up')}>Follow-up</button>
            <button className="btn btn-grey" onClick={() => bulkStatusAction('rejected')}>Rejected</button>
            <button className="btn btn-grey" onClick={() => bulkFollowUp('3_days')}>+3d follow-up</button>
            <button className="btn btn-grey" onClick={() => bulkFollowUp('7_days')}>+7d follow-up</button>
            <button className="btn btn-grey" onClick={() => bulkFollowUp('next_monday')}>Monday</button>
            <button className="btn btn-grey" onClick={() => bulkFollowUp('clear')}>Clear follow-up</button>
            <button className="btn btn-green" onClick={exportApplyPilot} disabled={selectedRowIds.size > 5}>
              Send 5 to ApplyPilot
            </button>
            <button className="btn btn-danger" onClick={deleteSelectedRows}>Remove selected</button>
            <button className="btn btn-grey" onClick={() => setSelectedRowIds(new Set())}>Clear selection</button>
          </div>
        )}

        <CollapsibleDashboardSection
          sectionKey="actions"
          title="Job actions"
          collapsed={Boolean(collapsedSections.actions)}
          onToggle={toggleDashboardSection}
        >
          <div className="delete-actions">
            <div>
              <strong>{selectedRowIds.size}</strong> selected
            </div>
            <button className="btn btn-blue" onClick={openSelected} disabled={selectedRowIds.size === 0}>Open selected</button>
            <button className="btn btn-blue" onClick={openNext5} disabled={openingBatch || loading || Boolean(queryError || loadError)}>{openingBatchSize === 5 ? 'Opening…' : 'Open top 5 unopened'}</button>
            <button className="btn btn-blue" onClick={openNext10} disabled={openingBatch || loading || Boolean(queryError || loadError)}>{openingBatchSize === 10 ? 'Opening…' : 'Open top 10 unopened'}</button>
            <button className="btn btn-blue" onClick={sendToApplications} disabled={selectedRowIds.size === 0} title="Track selected jobs without confirming submission">Send selected to Applications</button>
            <button className="btn btn-green" onClick={() => bulkStatusAction('applied')} disabled={selectedRowIds.size === 0} title="Confirm submission of selected jobs">Mark selected as applied</button>
            <button className="btn btn-blue" onClick={sendNext5ToApplications}>Send next 5 to Applications</button>
            <button className="btn btn-green" onClick={exportApplyPilot} disabled={selectedRowIds.size === 0}>Send 5 to ApplyPilot</button>
            <button className="btn btn-danger" onClick={deleteSelectedRows} disabled={selectedRowIds.size === 0}>Remove selected</button>
            <button className="btn btn-danger-outline" onClick={deleteAllShownRows} disabled={rows.length === 0}>Remove all shown rows</button>
          </div>
        </CollapsibleDashboardSection>

        <div className="col-toggles">
          <div className="col-toggles-header">
            <button
              className="col-collapse-toggle"
              onClick={() => setColumnsCollapsed(!columnsCollapsed)}
            >
              {columnsCollapsed ? '▶' : '▼'} Show, hide, and rearrange columns
            </button>
            {!columnsCollapsed && (
              <button className="btn btn-grey" onClick={resetColumnOrder}>
                Reset order
              </button>
            )}
          </div>

          {!columnsCollapsed && (
            <>
              <div className="col-presets">
                <span className="col-presets-label">Presets:</span>
                <div className="col-presets-group">
                  {Object.keys(COLUMN_PRESETS).map((name) => (
                    <button
                      key={name}
                      className={`btn btn-sm ${activePreset === name ? 'btn-blue' : 'btn-grey'}`}
                      onClick={() => applyPreset(name)}
                    >
                      {COLUMN_PRESET_LABELS[name] || name}
                    </button>
                  ))}
                </div>
                <span style={{ borderLeft: '1px solid #d1d5db', height: 20, margin: '0 8px' }} />
                <button className="btn btn-sm btn-grey" onClick={() => { setHidden([]); setActivePreset(null); savePreferences([], columnOrder) }}>Show All</button>
                <button className="btn btn-sm btn-grey" onClick={() => { setHidden([...columns]); setActivePreset(null); savePreferences([...columns], columnOrder) }}>Hide All</button>
              </div>
              <div className="col-search">
                <input
                  type="text"
                  placeholder="Search columns..."
                  value={columnSearch}
                  onChange={(e) => setColumnSearch(e.target.value)}
                  style={{ width: '100%', padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 13 }}
                />
              </div>
            </>
          )}

          {!columnsCollapsed && orderedColumns
            .filter((col) => !columnSearch || col.toLowerCase().includes(columnSearch.toLowerCase()))
            .map((col, index) => (
            <div className="column-control" key={col}>
              <label>
                <input
                  type="checkbox"
                  checked={!hidden.includes(col)}
                  onChange={() => toggleColumn(col)}
                />{' '}
                {col === 'location_country' ? 'Country' : col === 'location_city' ? 'City' : col}
              </label>
              <div className="column-move-actions">
                <button type="button" onClick={() => togglePinColumn(col)} title={pinnedColumns.includes(col) ? 'Unpin' : 'Pin left'} style={{ background: pinnedColumns.includes(col) ? '#dbeafe' : undefined }}>
                  📌
                </button>
                <button type="button" onClick={() => moveColumn(col, -1)} disabled={index === 0}>↑</button>
                <button type="button" onClick={() => moveColumn(col, 1)} disabled={index === orderedColumns.length - 1}>↓</button>
              </div>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="empty-state">
            <div className="loading-spinner" />
            <p>Loading job links...</p>
          </div>
        ) : queryError ? (
          <div className="empty-state"><p>Clear invalid saved-view filters to load jobs.</p></div>
        ) : loadError ? (
          <div className="empty-state" role="alert">
            <p>{loadError}</p>
            <button type="button" className="btn btn-grey" onClick={() => loadRows()}>Retry jobs</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <h3>{filters.locationCountry || filters.locationCountries ? 'No jobs match the country filter' : 'No job links yet'}</h3>
            <p>{filters.locationCountry || filters.locationCountries ? 'Change or clear the country filter to see other jobs.' : 'Upload a CSV file with job URLs to get started.'}</p>
          </div>
        ) : (
          <DataTable
            columns={orderedColumns}
            rows={rows}
            hidden={hidden}
            sort={sort}
            selectedRowIds={selectedRowIds}
            onToggleRowSelection={toggleRowSelection}
            onToggleAllRows={toggleAllRows}
            onSortChange={updateSort}
            onUrlClick={handleClick}
            onRowClick={(row) => setDrawerRow(row)}
            pinnedColumns={pinnedColumns}
            density={density}
            showAppStatus
            groupBy={filters.groupBy}
            groupCounts={groupCounts}
          />
        )}
        {drawerRow && <RowDrawer row={drawerRow} onClose={() => setDrawerRow(null)} />}
    </div>
  )
}