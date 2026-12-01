import { serializeDashboardQuery } from './queryParams.js'

export const EMPTY_COUNTRY_FILTER = Object.freeze({
  locationCountry: '',
  locationCountryMode: null,
  locationCountries: '',
})

export function countryKey(country) {
  return country.trim().toLowerCase().replace(/[ \t]/g, '')
}

export function countrySelection(filters) {
  const selected = filters.locationCountries
    ? filters.locationCountries.split(';').map(value => value.trim()).filter(Boolean)
    : filters.locationCountry ? [filters.locationCountry] : []
  const unique = new Map()
  for (const value of selected) if (!unique.has(countryKey(value))) unique.set(countryKey(value), value)
  const countries = [...unique.values()]
  return {
    mode: filters.locationCountryMode || (countries.length ? 'include' : 'all'),
    countries,
  }
}

export function countryFilterPatch(mode, countries) {
  if (mode === 'all') return {...EMPTY_COUNTRY_FILTER}
  if (mode !== 'include' && mode !== 'exclude') throw new Error('Invalid country filter mode')
  if (countries.some(value => typeof value !== 'string' || !value.trim() || value.includes(';'))) {
    throw new Error('Clear the legacy country value before selecting multiple countries.')
  }
  const patch = {
    locationCountry: '',
    locationCountryMode: mode,
    locationCountries: countries.join(';'),
  }
  serializeDashboardQuery(patch)
  return patch
}

export function countryOptions(available, selected, search = '') {
  const unique = new Map()
  for (const value of [...selected, ...available]) {
    if (typeof value !== 'string' || !value.trim()) continue
    if (!unique.has(countryKey(value))) unique.set(countryKey(value), value)
  }
  const query = search.trim().toLowerCase()
  return [...unique.values()].filter(value =>
    selected.some(country => countryKey(country) === countryKey(value)) || value.toLowerCase().includes(query)
  ).sort((a, b) => a.localeCompare(b))
}
