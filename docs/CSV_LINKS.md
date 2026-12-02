# CSV Links (generic CSV workspace)

Open **CSV Links** in the authenticated JobGrid navigation to browse links from a CSV unrelated to job applications. This workspace is intentionally separate from Job Links, Applications, CRM, analytics, imports and server backups.

## Import and open

1. Select a UTF-8, comma-delimited CSV with a header row. Standard quoted fields, escaped quotes, embedded commas/newlines, BOM, CRLF and LF are supported. Maximum 2 MiB, 10,000 data rows and 100 columns. Malformed and ragged CSVs are rejected without replacing the current dataset.
2. Confirm the required URL column. A unique recognizable URL/Link/Website header is suggested, but you can map any column by position. Duplicate headers are distinguishable. Optionally choose a display-name column; every original cell and column remains visible as read-only text.
3. Review the first five rows, then import. Replacing an existing dataset requires confirmation.
4. Search all original columns or filter by opened, unopened or invalid. Top 5/10 opens up to the requested number of matching unopened URLs in original CSV order, independent of the current page. Open selected supports up to ten rows; individual and selected actions may intentionally reopen a link.
5. Blank, malformed, credential-bearing or non-HTTP(S) URLs remain visible but cannot open. Pop-up blocking does not mark unopened links as opened. Only successfully navigated links are marked opened; opening is not evidence that the destination loaded successfully.

## Storage and privacy

One dataset and its opened-link history are stored in the current browser tab's sessionStorage under an account-specific key. Data survives navigation and refresh in that tab, but is not uploaded, synced across devices/tabs, encrypted, or included in backups. Browser session restoration may retain it; use Clear CSV to explicitly remove the dataset, especially on shared browsers. Storage quotas may be lower than the input size limit; oversized session payloads are rejected. A storage failure after opening is shown as a warning rather than pretending status was persisted.

No new backend endpoint, database model, dependency, infrastructure or job-record writes are introduced. Reuse the existing popup reservation and safe URL validation. This MVP does not provide a cloud-synced multi-file library or arbitrary column-specific editing/sorting.

## Verification

- `frontend/unit/csv-links.test.mjs`: parsing, mapping, bounded inputs, status, filtering, URL safety and session scope.
- `frontend/tests/csv-links.spec.ts`: navigation, preview, mapping, arbitrary columns, filtered ten/five batches, session restoration, invalid links, blocked popups and clear.
