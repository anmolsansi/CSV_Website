# Opened Links in Applications · implementation roadmap

A job seeker opens a posting on Monday, returns on Friday, and wants to find it even if they never tracked it. **Opened Links** should show the first recorded visit. If they later confirm a submission, the same entry should say **Applied** and lead to its application. Opening the page must never create a submission.

[Feature PRD](docs/PRD_APPLICATIONS_JOB_LINKS_SYNC.md) · [JobGrid build guide](docs/JOBGRID_BUILD_GUIDE.md) · [Earlier Application Ledger requirements](docs/PRD_APPLICATION_LEDGER_V2.md) · [Previous development plan at the inspected revision](https://github.com/anmolsansi/CSV_Website/blob/517c429/development.md)

## Branch and release workflow

1. **Keep `main` ready for production.** Start each change from current `origin/main` on a dedicated branch. Open a draft PR against `main` for work in progress. Merge production changes through a reviewed PR after required checks pass. Keep direct pushes to `main` blocked through branch protection.
2. **Develop and test away from production.** Use disposable local databases and seeded test accounts for development and CI. For hosted acceptance, verify that the preview uses a separate backend, database and test account before exercising any write flow. Isolate any storage or workers the test uses. The checked-in Vercel `/api` rewrite targets production, so a hosted preview needs an explicit staging API route. [Vercel config](frontend/vercel.json) · [Deployment runbook](docs/CLOUD_DEPLOYMENT_VERCEL_RENDER_SUPABASE.md)
3. **Test what will ship.** Bring the candidate up to date with `main`, then run required CI and feature acceptance against that revision. Record the commit, environment and observed results. Merge only after the relevant gates pass. Confirm the deployed revision and smoke-test the affected production path after rollout. For changes spanning frontend and backend, keep versions compatible during deployment and verify the backend before exposing UI that depends on it.
4. **Use `dev` when several changes need a shared integration branch.** Start it from current `main`, make required checks run on PRs and pushes to `dev`, and point any `dev` deployment to isolated staging. Merge feature PRs into `dev`, then promote a tested set through a reviewed `dev` → `main` PR with the same production checks. Merge production hotfixes back into `dev` promptly. A dedicated feature branch is the default for Opened Links.

## Starting point

Inspected local main at `517c429`. Dashboard already reserves tabs, skips invalid URLs and reports failed visit writes. The click endpoint records the first visit. Applications currently lists `JobTrack` records. Filtering that list for opened jobs misses visits with no track. Its Ever Applied predicate is `JobTrack.applied_at IS NOT NULL`. The existing Add Application screen already has an explicit review step, duplicate handling, a user-entered submission date and retry receipts.

Work below adds a fourth view. The separate CSV Links browser tool, standalone browser history, application exports, ledger totals and bulk backfill stay outside this release. Archived rows qualify. A deleted row is recoverable only through retained evidence. The amount of recoverable hosted history is unknown until reconciliation.

## Roadmap

| Milestone | Tickets | What you can demonstrate at the exit |
|---|---|---|
| 1. Recover the visits | OL-01–10 | Two imports and a surviving event yield one row per distinct posting, including undated history. |
| 2. Describe each job | OL-11–19 | An owner sees the best available labels and only unambiguous application details. |
| 3. Serve the list | OL-20–30 | A signed-in request returns the right slice of a fully filtered, ordered result. |
| 4. Browse the history | OL-31–48 | A user can reach the view, search across pages, return to it, and retry a failed load. |
| 5. Confirm a submission | OL-49–62 | A user reviews a live or detached visit and can return to the same entry after saving. |
| 6. Prove coverage and release | OL-63–78 | Both databases pass, browser journeys pass, and authorized hosted evidence accounts for every eligible group. |

## How to take one ticket

Start at the first unchecked ticket in roadmap order. Earlier tickets are the default prerequisites. Use one row of the checklist as the work order. Its bold file label is the edit location in the file map below. Read the linked source and contract first, make the single change before the arrow, then demonstrate the result after the arrow. Test tickets add one named scenario and can use parameterized inputs. A passing check on an existing behavior can close a verification ticket with evidence alone.

Keep one reviewable diff per change. Record the ticket ID, command, observed result and documentation impact in the implementation review. When using issue tracking, keep the checklist under one feature issue. Every six or seven tickets, review the cumulative diff and run the affected suite. Keep the release gates open until someone records their results. If a check exposes a separate defect, give that fix its own ticket before continuing dependent work.

### File map

| Label | File to edit or inspect |
|---|---|
| Query | New `backend/app/services/opened_links.py`. Read [models](backend/app/models.py), [visit recording and backfill](backend/app/services/lifecycle.py), [job identity](backend/app/services/job_identity.py) and the [Ever Applied predicate](backend/app/services/row_queries.py). |
| API | [CRM router](backend/app/routers/crm.py). Use the existing session and current-user dependencies. |
| Backend test | New `backend/tests/test_opened_links.py`. Use [ledger test fixtures and assertions](backend/tests/test_application_ledger_phase1.py) as examples. |
| Tabs / Page | [Tab definitions](frontend/src/utils/applicationLedgerViews.js), [tab buttons](frontend/src/components/ApplicationLedgerTabs.jsx), [Applications](frontend/src/pages/Applications.jsx). |
| Client / Panel | [API client](frontend/src/api/client.js) and new `frontend/src/components/OpenedLinks.jsx`. |
| Dashboard / Form | [Job Links](frontend/src/pages/Dashboard.jsx), [open and URL helper](frontend/src/api/openJobs.js), [Add Application](frontend/src/pages/AddApplication.jsx). For write-side tickets use the [manual write service](backend/app/services/manual_applications.py). |
| Manual service | [Manual request schema, receipt and transaction](backend/app/services/manual_applications.py). Read the [HTTP error mapping](backend/app/routers/manual_applications.py). |
| Browser test | New `frontend/tests/opened-links.spec.ts`. See [ledger navigation tests](frontend/tests/application-ledger-phase2.spec.ts) and [submission tests](frontend/tests/manual-applications.spec.ts). |
| Guide | [JobGrid build guide](docs/JOBGRID_BUILD_GUIDE.md). For a release check, put observations and build revision in the release review. |

### Contract to use throughout

- **Evidence.** Read the owner's `first_visited` events from `row_click` or `legacy_backfill` and the owner's CSV rows where `clicked` is true or `clicked_at` exists. Read archived rows too. An extension-linked CSV row can qualify on its own persisted click state. A track, a first-applied event, a standalone browser visit or a company's name cannot establish a visit.
- **Identity.** For recognized posting URLs, use the existing conservative URL canonicalizer after checking the [supported detail URL rules](extension/site-rules.js). Keep meaningful path and query identity, including distinct posting IDs. Use the original URL exactly for any other link. Compare the complete identity value when matching. For a stable public key, hash the identity with a canonical/exact prefix. Do not key on a CSV row ID or choose the first plausible track.
- **Read strategy.** Start with owner-filtered, projected columns, bulk lookups and one pure grouping step. Event URLs survive row deletion and may lack a stored canonical key. For the first implementation, grouping and pagination may run in the service after the scoped reads. Measure memory and latency at realistic sizes before release. Escalate a failing read budget to the reviewer with both database measurements before designing an index or materialized history. No migration or background writes are planned.
- **API.** `GET /crm/opened-links?q=engineer&application_state=all&page=1&page_size=50`. Defaults are empty search, all states, page 1, 50 items. Follow CRM bounds of page ≥ 1 and page size 1–500. Return 200 for empty results and out-of-range pages, 401 for a signed-out request and FastAPI's 422 validation response for invalid parameters. An internal failure follows the existing API error path. The client offers Retry.
- **Example response.** Title, company, timestamp, application ID and current stage may be null. Proposed additive fields `needs_review` (boolean) and `review_track_ids` (ordered owner-scoped integer IDs, empty for unambiguous groups) support duplicate review. An unresolved group uses the Opened state until a confirmed track can be attributed to it.

```json
{"items":[{"job_key":"exact-<digest>","url":"https://example.org/jobs/17","title":null,"company":null,"first_opened_at":null,"application_state":"opened","application_id":null,"current_stage":null,"needs_review":false,"review_track_ids":[]}],"total":1,"page":1,"page_size":50}
```

- **Confirmation design.** Use the existing review-first Add Application form for both retained and detached visits. This gives both paths the same date, duplicate and receipt semantics. The dashboard row bulk action sets a status by exact URL and can change an existing stage. Prefill only URL, title and company using router state, alongside the group key and any review IDs. A confirmed group's detail link uses `/applications?tab=applied&track_id=<id>`. An ambiguous group opens duplicate review. Validate identity again at save time because another tab may have confirmed the job since the list loaded.
- **Verification commands.** Use the repository's test environment from [PostgreSQL CI](.github/workflows/ci.yml) or [SQLite CI](.github/workflows/c07-sqlite.yml) with a disposable database. From `backend/` run `python -m pytest tests/test_opened_links.py -k <scenario>`, substituting the test name. From `frontend/` run `node --test unit/open-jobs.test.mjs`, `npm run build`, or `npx playwright test tests/opened-links.spec.ts --project=chromium -g "<scenario>"`. Use the existing tests until the named new file exists.

## 1 · Recover the visits

- [ ] **OL-01 · Query** — Select the signed-in owner's qualifying lifecycle events by kind and source. Read URL and occurrence time directly from the event → an event with a null CSV foreign key still appears.
- [ ] **OL-02 · Query** — Select eligible CSV evidence using the click flag OR timestamp, with no archive or import-date filter → a timestamp-only archived row qualifies.
- [ ] **OL-03 · Query** — Implement the exact-URL identity fallback → two unrecognized URLs differing by even one query value have different keys.
- [ ] **OL-04 · Query** — Apply canonical identity only to recognized posting URLs using the contract above → two tracking-parameter variants of the same recognized posting get one key.
- [ ] **OL-05 · Query** — Accumulate the two evidence streams by identity → a clicked row, its event and its reimport produce a single group.
- [ ] **OL-06 · Query** — Reduce visit times to the earliest non-null occurrence per group → two known dates yield the earlier one, and an all-null group stays null.
- [ ] **OL-07 · Backend test** — Cover legacy row eligibility with a parameterized fixture → flag-only, timestamp-only and archived clicked rows qualify across imports.
- [ ] **OL-08 · Backend test** — Cover deletion of a visited source row → its surviving event returns the original URL and time.
- [ ] **OL-09 · Backend test** — Cover the eligibility boundary with one parameterized test → unopened import, capture, sent track, applied-only track and external-only visit each produce zero groups.
- [ ] **OL-10 · Backend test** — Cover posting identity with URL pairs → recognized variants collapse, distinct posting IDs and distinct unknown URLs stay separate.

## 2 · Describe each job

- [ ] **OL-11 · Query** — Find owner-scoped candidate tracks for each group using the same identity rule, including older tracks missing stored hashes → an old exact URL still matches.
- [ ] **OL-12 · Query** — Resolve the candidate count → zero yields no application reference, one yields that track, multiple yield null reference and `needs_review=true`.
- [ ] **OL-13 · Query** — Derive application state from the resolved track's Ever Applied predicate → a confirmed Interview is Applied and an unconfirmed saved track is Opened.
- [ ] **OL-14 · Query** — Project the confirmed track ID and current stage → a unique confirmed Rejected entry links to its own record.
- [ ] **OL-15 · Query** — Choose display metadata per field. Take a nonblank value from the unique track first, then the first nonblank matching owned CSV value in row-ID order → a missing track title can be filled without replacing its company.
- [ ] **OL-16 · Query** — Select a repeatable original URL for each group, preferring the resolved track's matching URL then the lexically first evidence URL → reordering evidence leaves the same link and save target.
- [ ] **OL-17 · Backend test** — Cover competing tracks → two plausible tracks yield review, null details and no automatic Applied label.
- [ ] **OL-18 · Backend test** — Cover tenant isolation with the same URL in two accounts → another owner's event, CSV labels and track cannot affect items, state or totals.
- [ ] **OL-19 · Backend test** — Cover stage changes on one confirmed track → Interview, Rejected and Offer each preserve Applied membership and the original application date.

## 3 · Serve the list

- [ ] **OL-20 · Query** — Filter groups by a trimmed, case-insensitive literal substring in title, company or URL → a match beyond the original first page is found.
- [ ] **OL-21 · Query** — Apply the application-state filter → all includes both states, each specific value includes just its state.
- [ ] **OL-22 · Query** — Sort by earliest known visit descending, nulls last, then stable job key ascending → ties resolve identically on repeated reads.
- [ ] **OL-23 · Query** — Slice the sorted groups for the requested page while returning the filtered count before slicing → requesting page 3 with 3 matches at size 2 is empty with total 3.
- [ ] **OL-24 · Query** — Serialize a known first-open timestamp as UTC with an explicit offset or Z → unknown stays JSON null and the browser never interprets a naive time as local.
- [ ] **OL-25 · API** — Expose the read service at the authenticated GET route with the parameters and envelope above → an owned request returns 200 and invalid state or page bounds return 422.
- [ ] **OL-26 · Backend test** — Request the list without a session → the normal auth dependency rejects it.
- [ ] **OL-27 · Backend test** — Request invalid pagination or state values in a parameterized test → every invalid request returns 422.
- [ ] **OL-28 · Backend test** — Walk a filtered fixture across two pages containing tied and unknown times → every matching key occurs once and both pages report the same full total.
- [ ] **OL-29 · Backend test** — Request the same visit-only list twice → counts of application tracks, lifecycle facts and receipts remain unchanged.
- [ ] **OL-30 · Backend test** — Compare Ever Applied list/export membership before and after opening a new job → both contain exactly the prior confirmed set.

## 4 · Browse the history

- [ ] **OL-31 · Client** — Add a GET wrapper that passes only the four supported query parameters → the response exposes items and total.
- [ ] **OL-32 · Panel** — Load page 1 on mount using the client wrapper → opening the panel after a successful click reads fresh server data.
- [ ] **OL-33 · Panel** — Ignore superseded responses and unmounted requests → a delayed earlier response cannot replace the latest list.
- [ ] **OL-34 · Panel** — Render a loading status while an initial request is pending → a slow request never flashes an empty-history message.
- [ ] **OL-35 · Panel** — Render a retryable load failure → Retry reruns the current query and a failed request never appears as a successful empty page.
- [ ] **OL-36 · Panel** — Distinguish a successful empty history from a successful filtered miss → the latter tells the user to clear the search or filter.
- [ ] **OL-37 · Panel** — Render one result per job key with title, company, URL and application state → missing labels fall back to readable URL text.
- [ ] **OL-38 · Panel** — Make a displayed URL a link only when Dashboard’s `webUrl` accepts it → credential-bearing and non-HTTP(S) values remain plain text.
- [ ] **OL-39 · Panel** — Render First opened in the user's configured JobGrid timezone → a near-midnight UTC fixture displays the correct local day and null displays “Date unknown”.
- [ ] **OL-40 · Panel** — Render the existing detail link for a resolved Applied item with its current stage → the link targets the returned application ID.
- [ ] **OL-41 · Panel** — Add the labeled search input to the server query → changing the text resets the page to 1.
- [ ] **OL-42 · Panel** — Add the Application state control with All, Opened and Applied → changing state resets the page to 1 and preserves search.
- [ ] **OL-43 · Panel** — Add page controls based on total and page size → on the final page Next is disabled.
- [ ] **OL-44 · Panel** — Refetch the current query when the window regains focus → an open recorded in a second tab appears on return.
- [ ] **OL-45 · Tabs** — Register Opened Links in the existing tab definitions → parsing `?tab=opened` returns `opened` and the keyboard tab strip exposes its label.
- [ ] **OL-46 · Page** — Select the new results panel when the active URL tab is opened → the tab controls target its labeled panel and ledger-only filters, totals and export controls stay on the three ledger tabs.
- [ ] **OL-47 · Page** — Bypass the ledger list fetch when entering the opened tab → direct entry, tab selection and Back request only the active data source.
- [ ] **OL-48 · Dashboard** — Add a “View opened links” navigation link beside Job Links controls → one click lands on the same shareable tab.

## 5 · Confirm a submission

- [ ] **OL-49 · Form** — Initialize the existing draft from optional router state → URL/title/company populate when supplied, missing fields and application date remain editable, direct Add Application still opens blank.
- [ ] **OL-50 · Panel** — Route an unconfirmed, unambiguous entry's “Mark applied” action to the prefilled form → a live-row or detached-event URL opens review with zero writes.
- [ ] **OL-51 · Query** — Return the ambiguous group’s owned candidate IDs in ascending order as `review_track_ids` → zero or one candidate returns an empty list.
- [ ] **OL-52 · Panel** — Route an ambiguous group’s “Review matches” action to the existing form with its review IDs in router state → the user lands in review without submitting.
- [ ] **OL-53 · Form** — Render the supplied candidate IDs as review choices in the existing duplicate UI → each opens `/applications?tab=all&track_id=<id>` and no candidate is preselected.
- [ ] **OL-54 · Form** — Keep a draft with unresolved review IDs in review mode → the user can inspect existing records and return to refresh the group; the form offers no new submission while ambiguity remains.
- [ ] **OL-55 · Manual service** — Accept an optional `opened_job_key` string in the existing manual request schema and include it in the receipt fingerprint when supplied → a normal manual request retains its previous fingerprint.
- [ ] **OL-56 · Manual service** — Recheck a supplied group key under the existing confirmation transaction after receipt replay and before mutation → a missing group, changed URL identity, existing confirmation or multiple candidates returns a review conflict with no write. Reuse existing 409 detail/matches format and owner lock.
- [ ] **OL-57 · Form** — Include the draft’s `opened_job_key` when confirming from history → the server can detect a stale selection and the existing conflict UI displays its response.
- [ ] **OL-58 · Form** — Add a return link to Opened Links on the existing save receipt for a history-originated draft → after returning, the refetched entry is Applied.
- [ ] **OL-59 · Backend test** — Replay a history confirmation after the job advances to Interview → the original submission date and stage survive and no second track is created.
- [ ] **OL-60 · Backend test** — Introduce a competing track after loading a history draft and before saving it → confirmation returns 409 and leaves both tracks unchanged.
- [ ] **OL-61 · Browser test** — Confirm a visited job from a live row through the normal UI → the same job remains in Opened Links as Applied and is in Ever Applied.
- [ ] **OL-62 · Browser test** — Confirm from a detached event with missing metadata → the user supplies missing fields and actual submission date before saving and can reopen the resulting application.

## 6 · Prove coverage and release

- [ ] **OL-63 · Browser test** — Exercise successful Job Links opens with a parameterized journey for one row, selected rows, Top 5 and Top 10 → every navigated and recorded URL appears on the next history load.
- [ ] **OL-64 · Browser test** — Simulate a blocked popup → Dashboard explains the block and the blocked candidate has no visit.
- [ ] **OL-65 · Browser test** — Simulate a rejected click POST before persistence → Dashboard reports an unsaved visit and the fresh history omits it.
- [ ] **OL-66 · Browser test** — Exercise an invalid job URL → it gets no visit write or clickable history link.
- [ ] **OL-67 · Browser test** — Sign into a second browser context as the same user after a reimport and reopen → one entry has the original first-open time after reload.
- [ ] **OL-68 · Browser test** — Fail the first list GET then allow Retry → the error is distinguishable from both empty states and the list recovers.
- [ ] **OL-69 · Browser test** — Exercise focus refresh on the already-open panel → a visit recorded elsewhere appears without changing tabs inside Applications.
- [ ] **OL-70 · Release check** — Run the opened-history backend suite on disposable SQLite → record command, revision and passing count.
- [ ] **OL-71 · Release check** — Run the same suite on disposable PostgreSQL → record matching expectations and passing count.
- [ ] **OL-72 · Release check** — Measure the read at a realistic approved or synthetic account size on both engines → record distinct groups, input sizes, query count, latency, peak memory and query plans. Compare against the existing service budget or have the maintainer set one before accepting results.
- [ ] **OL-73 · Guide** — Document the shipped eligibility and recovery rules beside ledger history → support can explain a missing deleted row, an unknown date and the difference between Saved, Opened and Applied.
- [ ] **OL-74 · Release check** — Run `npm run build` from `frontend/` for the candidate revision → attach the successful production build result.
- [ ] **OL-75 · Release check** — Run the existing Playwright CI suite with the opened-links spec included → attach passing results for the opened flow and existing Applications journeys.
- [ ] **OL-76 · Release check** — Reconcile an approved, stable dataset independently of the endpoint. Enumerate expected owner/identity groups from raw evidence and compare keys with every API page → zero missing, extra or repeated keys. Record total, known-date, unknown-date, detached-source and duplicate-evidence group counts. Known plus unknown must equal total; detached and duplicate counts may overlap.
- [ ] **OL-77 · Release check** — Smoke-test the authorized hosted candidate on the same revision → a recorded Job Links open is visible on the next load and confirming it preserves both views. Record the environment, revision and aggregate results.
- [ ] **OL-78 · Release check** — Rehearse rollback on an authorized test instance → revert the UI first, then the additive read/API changes; verify the original ledger and stored visit/submission counts still match. Keep all historical records.

**Release order.** Test the complete Opened Links candidate away from production before promotion. Use two production PRs. First, merge the backward-compatible list API and confirmation safeguards with their backend tests. Verify the deployed backend revision, readiness and authenticated list response using an authorized account. Then update the UI branch from `main`, rerun required checks on that revision, and merge the tab and Job Links shortcut. After the UI deploys, verify the deployed frontend revision and smoke-test Opened Links and Ever Applied. If the UI rollout fails, revert or roll back the UI first. Roll back the API only after its callers are compatible.

Hold rollout for cross-owner results, incorrect groups or dates, unsafe confirmation, an unexplained reconciliation difference, or an unacceptable measured read cost. Use existing request metrics for list errors and latency. Keep job URLs, search text and user metadata out of release evidence. Hosted acceptance requires the deployed candidate revision, the approved comparison and the hosted smoke result.
