# Opened Links frontend foundation (OL-31–36)

**Status:** corrective candidate pending independent acceptance. Owner-approved fixture scope and dispatch are recorded in [#229](https://github.com/anmolsansi/CSV_Website/issues/229). The corrective branch integrates DEV `cb00245bb616b4b4c4aac0263d1be1b7a903b003`. The synthetic acceptance suite runs without Intern A's backend.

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
PLAYWRIGHT_JUNIT_OUTPUT_FILE=opened-links-preview.xml \
  npx playwright test -c playwright.opened-links.config.ts --reporter=list,junit
python3 ../scripts/verify_junit.py opened-links-preview.xml \
  --label "Opened Links production preview" --min-tests 12 --max-skips 0
PLAYWRIGHT_JUNIT_OUTPUT_FILE=opened-links-strict-mode.xml \
  npx playwright test -c playwright.opened-links.strict-mode.config.ts --reporter=list,junit
python3 ../scripts/verify_junit.py opened-links-strict-mode.xml \
  --label "Opened Links development Strict Mode" --min-tests 4 --max-skips 0
```

Set `VITE_API_URL=/api` and `VITE_ENABLE_DEV_LOGIN=false` for the production-build check. Each fixture configuration sets `VITE_API_URL=/api` for its server. The preview suite serves the isolated fixture on loopback port 5183 after a Vite build. The Strict Mode suite starts the Vite development server on loopback port 5184. Playwright intercepts the GET with synthetic responses. To check production bundle isolation, search `frontend/dist` for `Fixture query`, `fixture:read-settled`, `reads-settled`, `panel-effects`, and `state-publications`. The search should return zero matches. The authenticated client wrapper remains part of the application bundle.

## Independent review findings

| Finding | Corrective evidence or disposition |
| --- | --- |
| IR-01 | Real React development Strict Mode observes setup, cleanup and setup on each mount. Exactly one GET reaches the synthetic route per mount. The actual panel renders fresh data on initial mount and remount. A fixture-only observer of the read helper verifies zero terminal publication callbacks after unmount for HTTP 200 and 500, and exactly one terminal publication on remount. |
| IR-02 | A fixture-only marker commits after Axios settlement and any ensuing state update. Preview tests wait for it before asserting newer data or pending state after stale success, stale failure, unmount/remount and retry. The A → B → A cases exercise distinct generations with identical query keys. The retry case settles one obsolete request while Retry is pending, then another after Retry has rendered. |
| IR-03 | The dedicated DEV pull request workflow runs both commands on one standard public-repository Linux runner with one dependency and browser installation. It records source, base and tested merge SHAs, runs both unit suites, checks the build for fixture markers, and requires separate JUnit reports with at least 12 preview cases and 4 development cases, zero skips and zero failures. |
| IR-04 | After a newer result renders, stale 429 and 500 responses still dispatch shared availability notices while the panel retains the newer result. Both current and stale 401 responses redirect to login. Architect approval is required for any proposal to cancel obsolete transport or alter shared interceptor behavior before route integration. |
| IR-05 | A 429 with `Retry-After: 30` reports 30 seconds through the existing availability event. The controlled browser clock crosses that window with no extra client read or GET. The Retry button is immediately enabled and a manual click sends the same query. Enforcing a cooldown would require an architect-approved recovery policy. |

## Corrective validation (2026-12-03)

In a disposable repository snapshot, Node 20.20.0 and npm 10.8.2 installed the locked packages from the local npm cache. The focused suite passed 10/10, the full frontend unit regression passed 60/60, and Playwright 1.61.0 with Chromium 149.0.7827.55 passed 12/12 cases (11 preview, one development Strict Mode). JUnit reported zero failures, errors and skips. The production Vite build passed with the same over-500 kB chunk warning observed on DEV. The fixture marker search returned zero matches.

In separate disposable mutation runs, removing stale success and failure publication guards failed both same-query ABA tests. Removing the guard before request dispatch failed the development Strict Mode test.

See [PR #231](https://github.com/anmolsansi/CSV_Website/pull/231) for the pinned corrective head, hosted CI outcome and independent acceptance handoff. Product route integration, the later tickets and independent acceptance have separate gates.

Rollback: revert this feature slice's commits or discard the unmerged branch. No schema, data, endpoint, production deployment or provider changes. The canonical roadmap checkboxes remain unchanged until acceptance.
