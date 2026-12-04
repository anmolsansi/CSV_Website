# Dashboard filters

The Dashboard sends filter state to `GET /rows`. Filtering happens on the server before pagination, so the table, result count, and both **Open top 5 unopened** and **Open top 10 unopened** use the same filtered result.

## ATS group

`ats_group` limits rows to the selected ATS group, such as Ashby, Greenhouse, or Lever. Matching is case-insensitive.

## Unique company

Enable **Unique company** to keep at most one row for each known company in the current filtered result.

Company identity for this filter is intentionally simple and deterministic:

- `company_guess` is trimmed and compared case-insensitively.
- `Acme`, `ACME`, and ` acme ` are treated as the same company.
- The retained row is the first row for that company in the active Dashboard sort order.
- Rows with a blank or missing `company_guess` are not collapsed together because JobGrid cannot safely prove they belong to the same company.
- Deduplication runs after ordinary filters. For example, `ATS group = ashby` plus **Unique company** chooses one row per company from the Ashby matches, not from the full account dataset.

Wire parameter: `unique_company=true`.

## Company grouping and resume score

With **Group by → Company** and **Sort by → resume_score** or **resume_match_score**, the server ranks each company by its best valid score in the current filtered result. Descending uses the highest score per company; ascending uses the lowest. For example, a company with scores 98, 80 and 30 appears before one with 92 in descending order, and its jobs appear in score order.

Both score columns use the shared numeric text parser, so 100 ranks above 98 rather than being compared as text. Missing or invalid scores sort last within companies, and companies with no valid score sort last overall. Equal company scores are ordered by the normalized company name; equal job scores use descending row ID. Company names keep the existing case/whitespace normalization and blank names remain in the existing Unknown group.

Ranking uses the complete account-scoped, filtered result before row pagination, not just the visible page. A company can span pages, with the same global group count shown on each page where it appears. With Unique company enabled, the existing deduplication runs first. Other group and sort combinations keep their existing ordering.

Both batch-opening controls continue to use the server's active sort/group order after adding their unopened/openable filters. Filtered CSV/JSON exports retain their separate ungrouped display contract. No API shape, schema, dependency or frontend change is required.

Implementation: `backend/app/services/row_queries.py` uses a partitioned SQL min/max window on the filtered rows. Regression coverage: `backend/tests/test_numeric_sort.py`, `backend/tests/test_query_contracts.py` and `backend/tests/test_rows.py`.

## Confirmed USA

Enable **Confirmed USA** to keep only rows whose existing `is_usa_role` value is explicitly affirmative.

The accepted affirmative values are `true`, `yes`, and `1`, with surrounding whitespace and letter case ignored. Blank, missing, negative, or unknown values are excluded.

Wire parameter: `confirmed_usa=true`.

## Combining filters

The filters compose. For example, selecting:

- ATS group: `ashby`
- Unique company: enabled
- Confirmed USA: enabled

shows only USA-confirmed Ashby jobs, with at most one known-company row in the active sort order.

## Open top 5 or top 10 unopened

Choose **Open top 5 unopened** or **Open top 10 unopened** to open up to five or ten matching jobs. Both actions request page one from the server using the selected batch size, the current Dashboard sort and filters, plus `unopened_only=true` and `openable_only=true`. They do not limit the results to the current visible page.

ATS, Unique company, Confirmed USA, search, country inclusion/exclusion, city, sponsorship and other active Dashboard filters constrain both actions. If fewer jobs match, only those jobs are opened. Unused tabs close, successfully opened jobs are recorded, and the next batch requests remaining unopened matches. Allow browser pop-ups for JobGrid. Both controls share the existing in-flight lock and stale-query protections. Neither action submits applications.

## Implementation boundaries

- `frontend/src/pages/Dashboard.jsx` owns the controls and passes the active filter state to normal row loading and both batch-opening actions.
- `frontend/src/api/queryParams.js` maps `uniqueCompany` to `unique_company` and `confirmedUsa` to `confirmed_usa`.
- `backend/app/routers/rows.py` exposes the two query parameters.
- `backend/app/services/row_queries.py` is the shared server-side row filtering implementation.

No database migration or new dependency is required. Both filters use existing `CsvRow` data.

## Verification

Focused backend coverage lives in `backend/tests/test_query_contracts.py`. Browser coverage for URL restoration, control state, and batch-query forwarding lives in `frontend/tests/filter-export-parity.spec.ts`.

## Country and city

Country and City columns are stored as `location_country` and `location_city` (no new database migration). The import preview maps source headers `country`, `city`, and `job_location` to the existing fields automatically. The classic CSV upload also recognizes these aliases.

Dashboard Country and City dropdowns are independent, composable filters. Values are case-insensitive whole tokens separated by semicolons. For example, Country = United States matches `United States` and `Canada; United States` but not a partial country name. The option menus split multi-location fields so each individual choice appears once.

Use Group by → Country or City to group by the **full original field**. A job with multiple countries appears once under its combined label (for example, `Canada; United States`), and group totals reflect unique jobs rather than counting that job twice. Blank locations group as Unknown. Group counts, pagination, top-five and top-ten actions, saved-view URLs, and filtered CSV/JSON exports share the same country/city filters.

Wire parameters: `location_country`, `location_city`, and `group_by=location_country|location_city`. Grouping is a dashboard display choice, not an exported CSV grouping operation.

## Multiple-country inclusion and exclusion (issue #219)

Use **Country mode** to choose All countries, Include countries, or Exclude countries. Search the account's available countries, choose one at a time, and remove any selected-country chip. Switching between Include and Exclude keeps the selections; All countries and Clear country filter remove them. An empty selection is unrestricted. A filter change resets pagination to page one.

Inclusion matches any selected whole country token; exclusion removes a job if any stored token is selected. For example, excluding India removes both India and India; Germany, but retains Canada and rows with no country. A combined country field still produces one job row and one grouping key. City and other filters remain independent and compose with AND semantics. There is no country alias inference, new table, or migration.

Examples (URL encode the semicolon and spaces):

- Legacy: `GET /rows?location_country=India`
- Include: `GET /rows?location_country_mode=include&location_countries=India%3BCanada`
- Exclude: `GET /rows?location_country_mode=exclude&location_countries=India%3BUnited%20States`
- Filtered export: pass the same parameters to `GET /crm/export/dashboard?scope=filtered&format=csv` (or json).
- Saved view JSON for Job Links: `{"location_country_mode":"exclude","location_countries":"India;United States"}`.

New lists accept up to 250 tokens, 128 characters per trimmed token, and 4096 decoded characters. Invalid modes, repeated new query keys, malformed lists and conflicting legacy/new fields return 422 rather than falling back to all jobs. Saved-view creation and Today use shared validation. Backup/restore retains the saved filter dictionary. All and selected exports retain their explicit semantics.

The server provides a country-filter capability marker for rows and filtered exports. The client rejects missing or incompatible markers for new queries, clears stale rows after failed requests, and prevents stale batch-opening and export actions. Deploy the compatible backend before the frontend; roll back the frontend first, and preserve or reject new saved-view filters safely. See [COUNTRY_FILTER_CONTRACT.md](COUNTRY_FILTER_CONTRACT.md).

Regression coverage: backend/tests/test_country_filter_contract.py, test_country_filter_predicate.py, test_country_filter_request.py, test_country_city_filters.py, test_query_contracts.py, test_filtered_exports.py, test_today_api.py and test_backup_restore.py; frontend/unit country-filter tests and frontend/tests/filter-export-parity.spec.ts.
