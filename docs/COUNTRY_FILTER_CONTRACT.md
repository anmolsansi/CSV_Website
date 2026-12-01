# Country filtering contract — issue #219

Status: implemented on the feature branch; production rollout is not authorized. Baseline: 2b2f39f66e7a62f8c9c0388589fc8227c4cac088.

## Decision
Extend the existing account-scoped RowQuery and build_row_query, not a separate endpoint or client-side filter. Keep the existing location_token_match SQL semantics (case/space/tab normalization, semicolon boundaries, escaped LIKE patterns, coalesced NULL). Inclusion is OR across selected tokens; exclusion is NOT of the OR. Empty selection applies no predicate. A row mentioning any excluded country is excluded, even if it mentions an allowed country. Missing country values survive exclusion. City and other filters are unchanged; country selection precedes company deduplication, grouping and pagination.

## Additive request contract
GET /rows and GET /crm/export/dashboard retain location_country (legacy scalar inclusion). Add optional location_country_mode (include/exclude; absent means include) and location_countries (semicolon-delimited scalar). No new response envelope or database column. GET /rows advertises country_filter_version=1; dashboard export advertises X-JobGrid-Country-Filter-Version: 1. UI owns a selection array; queryParams.js explicitly encodes it as a scalar for Axios, URLSearchParams and saved views. Use wire keys in persisted job_links saved views.

For new values: max 4096 decoded characters, 250 tokens before deduplication, 128 characters per trimmed token; reject control characters and empty internal tokens. Entirely empty or space-only lists are unrestricted. Reject invalid modes and simultaneous nonempty legacy and new lists; explicit exclude with nonempty legacy country and no new list is ambiguous and must be rejected rather than reinterpreted. Preserve legacy behavior for old requests. Reject duplicate conflicting new query keys rather than dropping a value. Malformed new input: HTTP 422; Today uses its existing invalid_view_filters error contract. Keep application/pipeline view contracts unchanged.

## Boundaries and risks
- rows.py: accept and validate new request keys, preserve user/archive scope and independent option enumeration.
- row_queries.py: shared SQL predicate, no schema change.
- crm.py: preserve all/selected export semantics, apply same RowQuery to filtered export and legacy filtered scope. Filtered exports now forward archive scope, unique-company and confirmed-USA alongside the country fields; all and selected retain their existing scope.
- SavedViewIn and CRM create/update: validate new job_links fields at persistence; inspect backup restore and duplicate paths. Today must validate again before generating actions. Dataclass annotations alone do not validate.
- queryParams.js: explicitly normalize new scalar/array values; never silently drop an invalid exclusion.
- Dashboard.jsx and SavedViews.jsx: accessible mode/selection, preserve stale selections, reset page, prevent stale bulk/export actions, handle invalid saved-view errors. Inspect openJobs.js and archive consumers.
- Deployment: backend before frontend; capability gate if ordering cannot be guaranteed. Old backend ignores unknown query parameters, so never allow silent broadening. Roll back UI first; retain/reject new saved views safely. No production operations authorized.

## Verification
Existing source contracts and historical baseline CI (runs 44328924726, 44328924574, 44328924793) checked. Local full checkout unavailable due to github.com DNS resolution failure; isolated unit tests may validate pure helpers but are not full repository test evidence. Remote GitHub Actions checks on the actual PR provide full-repository integration validation; local isolated benchmark is not production evidence. Check SQL on SQLite and PostgreSQL, ownership, multi-location rows, wildcard escaping, limits, groups, pagination, export/top-five/saved-view/Today parity, and browser build/E2E. Record actual test commands/results in issue #219. No merge, deployment or new paid infrastructure.

## Alternatives
Client-side filtering breaks server pagination and exports. New tables/endpoints add migration and maintenance burden. Shared additive scalar contract is the smallest compatible approach; The version marker prevents older backends silently broadening new filters; verify encoded URL sizes through the deployment proxy during an authorized release.
