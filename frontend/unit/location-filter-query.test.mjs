import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboardNavigationState, serializeDashboardQuery, savedViewSearch } from '../src/api/queryParams.js'

test('country and city survive URL, saved-view and export query serialization', () => {
  const initial = dashboardNavigationState(
    '?location_country=United%20States&location_city=New%20York%20City&group_by=location_country',
    { sortBy: 'created_at', sortDir: 'desc', page: 1, pageSize: 50 }
  )
  assert.equal(initial.filters.locationCountry, 'United States')
  assert.equal(initial.filters.locationCity, 'New York City')
  assert.equal(initial.filters.groupBy, 'location_country')
  const serialized = serializeDashboardQuery({ ...initial.sort, ...initial.filters })
  assert.equal(serialized.location_country, 'United States')
  assert.equal(serialized.location_city, 'New York City')
  assert.equal(serialized.group_by, 'location_country')
  const saved = savedViewSearch('job_links', { ...initial.sort, ...initial.filters })
  assert.equal(saved.get('location_country'), 'United States')
  assert.equal(saved.get('location_city'), 'New York City')
})



test('new country filters round-trip through saved-view URLs and wire serialization', () => {
  const state = dashboardNavigationState('?location_country_mode=exclude&location_countries=India%3BUnited%20States')
  assert.deepEqual(state.errors, [])
  assert.equal(state.filters.locationCountryMode, 'exclude')
  assert.equal(state.filters.locationCountries, 'India;United States')
  const wire = serializeDashboardQuery(state.filters)
  assert.deepEqual(wire, { location_country_mode: 'exclude', location_countries: 'India;United States' })
  const saved = savedViewSearch('job_links', state.filters, 9)
  assert.equal(saved.get('location_country_mode'), 'exclude')
  assert.equal(saved.get('location_countries'), 'India;United States')
  assert.equal(saved.get('view'), '9')
  assert.deepEqual(serializeDashboardQuery({locationCountry: '', locationCountryMode: null, locationCountries: ''}), {})
  assert.deepEqual(serializeDashboardQuery({locationCountries: ' India ; Canada '}), {location_countries: 'India;Canada'})
})

test('new country filters fail closed on invalid, conflicting or repeated values', () => {
  for (const filters of [
    {locationCountryMode: 'all'},
    {locationCountries: ['India', 'Canada']},
    {locationCountries: 'India;;Canada'},
    {locationCountries: 'India;'},
    {locationCountries: 'a'.repeat(129)},
    {locationCountries: 'x'.repeat(4097)},
    {locationCountries: Array(251).fill('India').join(';')},
    {locationCountries: 'India\n'},
    {locationCountry: 'India', locationCountries: 'Canada'},
    {locationCountry: 'India', locationCountryMode: 'exclude'},
    {locationCountryMode: 'exclude', location_country_mode: 'include'},
  ]) assert.throws(() => serializeDashboardQuery(filters))
  for (const query of [
    '?location_countries=India&location_countries=Canada',
    '?location_country_mode=exclude&location_country_mode=include',
    '?location_country_mode=bad&location_countries=India',
    '?locationCountryMode=exclude&location_country_mode=include',
  ]) assert.ok(dashboardNavigationState(query).errors.length)
})
