import { useState } from 'react'
import { countryKey, countryOptions, countrySelection, countryFilterPatch, EMPTY_COUNTRY_FILTER } from '../api/countryFilterState'

export default function CountryFilter({ filters, options = [], supported, loading, disabled, onChange }) {
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const { mode, countries } = countrySelection(filters)
  const available = countryOptions(options, countries, search)
  const selected = new Set(countries.map(countryKey))
  const choices = available.filter(country => !selected.has(countryKey(country)))
  const change = (nextMode, nextCountries) => {
    try {
      const patch = countryFilterPatch(nextMode, nextCountries)
      setError('')
      onChange(patch)
      if (nextMode === 'all') setSearch('')
    } catch (err) {
      setError(err.message)
    }
  }

  if (!supported) {
    const hasNew = Boolean(filters.locationCountryMode || filters.locationCountries)
    return (
      <div key="legacy-country-filter" className="country-filter-control">
        <label htmlFor="country-filter">Country</label>
        <select id="country-filter" value={filters.locationCountry || ''} disabled={disabled || loading || hasNew}
          onChange={event => onChange({ ...EMPTY_COUNTRY_FILTER, locationCountry: event.target.value })}>
          <option value="">All countries</option>
          {countryOptions(options, filters.locationCountry ? [filters.locationCountry] : []).map(country => (
            <option key={country} value={country}>{country}</option>
          ))}
        </select>
        {hasNew && !loading && <p role="alert">Multi-country filtering is unavailable on this backend.</p>}
        {hasNew && <button type="button" className="btn btn-grey btn-sm" disabled={disabled} onClick={() => change('all', [])}>Clear country filter</button>}
      </div>
    )
  }

  return (
    <div key="multi-country-filter" className="country-filter-control">
      <label htmlFor="country-filter-mode">Country mode</label>
      <select id="country-filter-mode" value={mode} disabled={disabled}
        onChange={event => change(event.target.value, countries)}>
        <option value="all">All countries</option>
        <option value="include">Include countries</option>
        <option value="exclude">Exclude countries</option>
      </select>
      <label htmlFor="country-search">Search countries</label>
      <input id="country-search" type="search" placeholder="Search countries" value={search}
        disabled={disabled} onChange={event => setSearch(event.target.value)} />
      <label htmlFor="country-filter">Country</label>
      <select id="country-filter" value="" disabled={disabled || choices.length === 0}
        onChange={event => {
          if (event.target.value) {
            change(mode === 'all' ? 'include' : mode, [...countries, event.target.value])
            setSearch('')
          }
        }}>
        <option value="">{choices.length ? 'Add a country' : 'No available countries'}</option>
        {choices.map(country => <option key={country} value={country}>{country}</option>)}
      </select>
      {countries.length > 0 && (
        <div className="country-filter-chips" aria-label="Selected countries">
          {countries.map(country => (
            <button key={countryKey(country)} type="button" className="country-filter-chip" disabled={disabled}
              aria-label={`Remove ${country}`}
              onClick={() => change(mode, countries.filter(value => countryKey(value) !== countryKey(country)))}>
              {country} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <p className="country-filter-summary" role="status">
        {countries.length === 0 ? 'Showing all countries' :
          `${mode === 'exclude' ? 'Excluding' : 'Including'} ${countries.length} ${countries.length === 1 ? 'country' : 'countries'}`}
      </p>
      {mode === 'exclude' && countries.length > 0 && <p className="country-filter-summary">Jobs with unknown countries remain visible.</p>}
      {error && <p role="alert" className="error-msg">{error}</p>}
      {(mode !== 'all' || countries.length > 0) && <button type="button" className="btn btn-grey btn-sm" disabled={disabled} onClick={() => change('all', [])}>Clear country filter</button>}
    </div>
  )
}
