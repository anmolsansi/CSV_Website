import test from 'node:test'
import assert from 'node:assert/strict'
import { hasAdditiveCountryFilter, verifyCountryRows, verifyCountryExport } from '../src/api/countryFilterCapability.js'

const wire = { location_country_mode: 'exclude', location_countries: 'India;Canada' }

test('new country queries require explicit compatible backend evidence', () => {
  assert.equal(hasAdditiveCountryFilter(wire), true)
  assert.equal(hasAdditiveCountryFilter({location_country: 'India'}), false)
  assert.throws(() => verifyCountryRows(wire, {rows: []}), /unavailable/)
  assert.throws(() => verifyCountryRows(wire, {country_filter_version: 2}), /unavailable/)
  assert.deepEqual(verifyCountryRows(wire, {country_filter_version: 1, rows: []}), {country_filter_version: 1, rows: []})
  assert.deepEqual(verifyCountryRows({location_country: 'India'}, {rows: []}), {rows: []})
})

test('filtered exports cannot silently download an older backend response', () => {
  assert.throws(() => verifyCountryExport(wire, 'filtered', {headers: {}}), /unavailable/)
  const result = {headers: {'x-jobgrid-country-filter-version': '1'}, data: 'csv'}
  assert.equal(verifyCountryExport(wire, 'filtered', result), result)
  assert.deepEqual(verifyCountryExport(wire, 'all', {headers: {}}), {headers: {}})
  assert.deepEqual(verifyCountryExport(wire, 'selected', {headers: {}}), {headers: {}})
})
