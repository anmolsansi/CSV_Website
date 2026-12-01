export const COUNTRY_FILTER_VERSION = 1

export function hasAdditiveCountryFilter(wire) {
  return Object.prototype.hasOwnProperty.call(wire, 'location_country_mode') ||
    Object.prototype.hasOwnProperty.call(wire, 'location_countries')
}

export function verifyCountryRows(wire, data) {
  if (hasAdditiveCountryFilter(wire) && data?.country_filter_version !== COUNTRY_FILTER_VERSION) {
    throw new Error('Country filtering is unavailable on this backend. Update the backend or clear the country filter.')
  }
  return data
}

export function verifyCountryExport(wire, scope, response) {
  if (scope === 'filtered' && hasAdditiveCountryFilter(wire) &&
      response?.headers?.['x-jobgrid-country-filter-version'] !== String(COUNTRY_FILTER_VERSION)) {
    throw new Error('Filtered country export is unavailable on this backend.')
  }
  return response
}
