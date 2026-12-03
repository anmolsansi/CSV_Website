# Opened Links frontend foundation (OL-31–36)

**Status:** implementation candidate; independent review and full React/Vite browser acceptance pending. Owner-approved fixture scope and dispatch recorded in [#229](https://github.com/anmolsansi/CSV_Website/issues/229). Base DEV `601c6eea60a6f6e32e43a98fd001d56ac1e6f120`. Intern A's backend foundation is independent (#228 / PR #230).

## Contract and scope

- `frontend/src/api/client.js` exports `api.listOpenedLinks(params)` using the existing authenticated Axios instance. `src/api/openedLinks.js` explicitly whitelists q, application_state, page and page_size; returns response.data unchanged and propagates errors. Existing credentials, redirects, diagnostics and interceptors are unchanged.
- `src/components/OpenedLinks.jsx` starts at empty search, all states, page 1 and size 50. Every mount reads fresh data. It also accepts a controlled query and onQueryChange for the isolated fixture and future integration. No local storage, caching or server-side filtering changes.
- `src/components/openedLinksRead.js` freezes each query snapshot and creates a per-effect authority token. Cleanup invalidates the token; late success and failure cannot publish state. A query/attempt key prevents a previous result from being displayed for another query. Cancellation here invalidates callbacks; it does not abort an already-issued HTTP request. There is no automatic retry.
- Initial pending has a status announcement. Current errors use shared safe failure classification with an accessible Retry button. Retry runs the same current query/page; it disappears while pending. Successful zero total with no active filter shows no history; active search or state filter shows no matching links. Positive total with zero rows preserves total and permits first-page recovery. The server still owns filtering and ordering.
- Rows show plain text only. No clickable anchors, missing-label/date formatting, applied-entry navigation, full search/filter/pagination controls, focus refresh, application mutations or production route wiring are implemented. OL-37 onward and OL-46 route integration remain separate.

Example request: GET /crm/opened-links?q=Engineer&application_state=all&page=2&page_size=50. Expected response: `{items, total, page, page_size}` with the exact row fields in development.md. The fixture computes SHA-256 keys for example.org URLs and supports deferred successes, failures and positive-total empty pages. Never substitute fixture data in production.

## Run and verify from a real checkout

From frontend/ using Node 20 and the checked-in lockfile:

```sh
npm ci
node --test unit/opened-links.test.mjs
node --test unit/*.test.mjs
npm run build
npx playwright install chromium
npx playwright test -c playwright.opened-links.config.ts
```

The dedicated Playwright config builds a separate Vite entry under fixtures/opened-links and previews it on loopback port 5183. It overrides VITE_API_URL to /api and intercepts the read endpoint with synthetic responses. It does not use backend credentials or the normal route. The fixture controls are test-only; the main production Vite build does not use this entry. The dist directory is ignored by the existing .gitignore. No paid service or hosted database is required.

## Evidence and review boundary (2026-12-03)

Node 22.16.0 in a reduced local directory: all 10 tests in unit/opened-links.test.mjs passed (zero failures/skips). The four participating source/fixture/test blobs were copied from the candidate and verified via git hash-object against the GitHub blob SHAs: wire helper fc5d96235cd72f66a33376bb4ac8296f9ce6c9ae; lifecycle b0ae212ab7e461c98fce63aabace9be6a2ec552b; fixture de6928f5dc167aedad37aa6fd66b87e7d6ae8081; tests 092f3231e9dee8fb0573e5efa84107a8cdb79f7a.

The local environment cannot resolve github.com or registry.npmjs.org, so the complete checkout, Node 20, npm ci, Vite production build, React 18/browser specs and existing full regression suite were not run. The five browser scenarios are committed but not claimed as passing. The production build and browser verification are required before acceptance, including real React effect cleanup/Strict Mode behavior and actual Axios transport/redirects. Standard CI targets main/master; DEV PR checks must be verified separately. Independent reviewer acceptance is pending and not fabricated.

Rollback: revert this feature slice's commits or discard the unmerged branch. No schema, data, endpoint, production deployment or provider changes. The canonical roadmap checkboxes remain unchanged until acceptance.
