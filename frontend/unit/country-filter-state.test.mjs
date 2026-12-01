import test from 'node:test'
import assert from 'node:assert/strict'
import { countrySelection, countryFilterPatch, countryOptions } from '../src/api/countryFilterState.js'

test('legacy selection is included and can switch to exclusion', () => {
  const selection = countrySelection({locationCountry: 'India'})
  assert.deepEqual(selection, {mode: 'include', countries: ['India']})
  assert.deepEqual(countryFilterPatch('exclude', selection.countries), {locationCountry: '', locationCountryMode: 'exclude', locationCountries: 'India'})
})

test('mode transitions retain selected tokens and all clears them', () => {
  const patch = countryFilterPatch('exclude', ['India', 'Canada'])
  assert.deepEqual(countrySelection(patch), {mode: 'exclude', countries: ['India', 'Canada']})
  assert.equal(countryFilterPatch('include', countrySelection(patch).countries).locationCountries, 'India;Canada')
  assert.deepEqual(countrySelection(countryFilterPatch('all', ['India'])), {mode: 'all', countries: []})
  assert.deepEqual(countrySelection(countryFilterPatch('exclude', [])), {mode: 'exclude', countries: []})
})

test('country options retain missing selections and support search', () => {
  assert.deepEqual(countryOptions(['Canada', 'India', 'india', 'Germany'], ['United States'], 'can'), ['Canada', 'United States'])
  assert.deepEqual(countryOptions(['India', 'india'], ['INDIA']), ['INDIA'])
})

test('ambiguous legacy values cannot silently become multiple tokens', () => {
  assert.throws(() => countryFilterPatch('exclude', ['India;Canada']))
  assert.throws(() => countryFilterPatch('include', ['']))
})


test('restored duplicate selections retain the first display value', () => {
  assert.deepEqual(countrySelection({locationCountries: 'India;INDIA;Canada'}).countries, ['India', 'Canada'])
})
