# JobGrid development handbook

## OL-01–06 implementation candidate (December 3, 2026)

Scope authorized for OL-01–06 only, base `DEV` at `601c6eea60a6f6e32e43a98fd001d56ac1e6f120`. Tracking: [#228](https://github.com/anmolsansi/CSV_Website/issues/228). Candidate branch `feat/ol-01-06-opened-links-foundation` adds the owner-scoped projections, exact/canonical identity, grouping and earliest known UTC time. All six ticket implementations are proposed for review, not accepted. Focused repository test cases are committed; full repository execution and PostgreSQL evidence remain pending. Follow-up evidence: OL-04 trailing U+FEFF (BOM) eligibility mismatch corrected in `47b7063`; `b5920bd` adds 40 durable boundary vectors. The isolated Python 3.13.5 / Node 22.16.0 run passed 75 tests (20 original repository acceptance cases, 40 new boundary cases, 15 smoke cases) using byte-verified service/test files and the checksum-matched canonicalizer excerpt, but reduced SQLite models and a replacement conftest. The byte-verified JavaScript classifier agrees on 31/40 vectors; the remaining nine are deliberate, stricter exact-URL fallbacks, with zero broader Python classifications. This is not full repository or PostgreSQL validation. Owner approved the nine conservative exact-URL fallbacks on December 3, 2026, accepting possible duplicate history entries rather than uncertain merges. Full regressions and independent acceptance remain pending. No hosted or production work. Reviewer acceptance and full regression, including the approved identity-boundary contract, must precede release of dependent work; no later ticket or milestone is marked complete.

## 1. Start here

**Review draft · December 3, 2026**

Build **Applications → Opened Links** so a signed-in job seeker can revisit every recoverable Job Links posting, including openings recorded before this release. One posting produces one row with its earliest retained visit time. An explicit, dated confirmation changes the row to **Applied** and keeps the same posting in the view. A visit by itself leaves Ever Applied and application exports intact.

| Source | What it governs |
| --- | --- |
| [Opened Links PRD](docs/PRD_APPLICATIONS_JOB_LINKS_SYNC.md) | Product behavior, release boundaries and user acceptance. The source PRD is marked draft. |
| [JobGrid build guide](docs/JOBGRID_BUILD_GUIDE.md) and [Application Ledger requirements](docs/PRD_APPLICATION_LEDGER_V2.md) | Existing conventions, local setup and ledger behavior. |
| [Current roadmap on main](https://github.com/anmolsansi/CSV_Website/blob/main/development.md) | Original OL-01–78 scope and rollout rules. Reviewed file blob `2dc19fcd3db7699ab64364cf1a64514566d0f9ba`. Its documented earlier code baseline is [517c429](https://github.com/anmolsansi/CSV_Website/blob/517c429/development.md). |
| This handbook and the feature issue, once assigned | Execution order in this document. Ticket status, candidate SHAs, evidence and blocker decisions in one feature issue and its linked PR reviews. No issue number or passing evidence is assigned in this draft. |

The repo currently records Job Links opens and supports an explicit manual application review and receipt. Applications lists JobTrack records, which leaves visit-only history outside that list. The opened-links service, panel and dedicated backend/browser specs are proposed paths. At kickoff the manager records the current `origin/main` commit and checks for changes since this draft. The roadmap lists OL-01–78 as unchecked. OL-79 and OL-I01–03 are proposed additions.

**After approval:** Intern A starts [OL-01](#ol-01) with an owned event fixture. Intern B starts [OL-31](#ol-31) with the agreed GET fixture. Both complete local setup first. The manager confirms the API and router-state examples in this handbook, records scope approval and assigns a reviewer.

**Milestone exits.** M1 proves recoverable evidence and identity. M2 proves metadata and confirmed-state rules. M3 proves the authenticated, ordered API with stable pagination. M4 proves real UI entry and recovery. M5 proves explicit confirmation from live and detached evidence. M6 proves both databases, browser journeys, measured read cost, reconciliation, hosted smoke and rollback.

**Scope.** Include archived CSV rows and detached event history when evidence survives. Hosted recoverable volume is unknown pending reconciliation. Keep the separate CSV Links workspace, standalone browser history, new exports, ledger totals, bulk backfill, migrations and background writers outside this release. A read budget miss requires a measured proposal and approval before any new index, persistent store or workload change.

## 2. How the system fits together

1. **Open.** [Dashboard](frontend/src/pages/Dashboard.jsx) reserves tabs for individual, selected and Top 5/10 Job Links actions. [openJobs](frontend/src/api/openJobs.js) validates URLs with `webUrl`, navigates and calls `api.openRow`. [rows.record_click](backend/app/routers/rows.py) checks row ownership and calls [lifecycle.record_visit](backend/app/services/lifecycle.py), which can preserve an event URL after the CSV source is detached. Popup, URL or persistence failures are visible at this boundary.
2. **Read.** Proposed [CRM route](backend/app/routers/crm.py) calls the new opened-links read service with the signed-in owner ID. It projects owned events, CSV rows and candidate tracks from [models.py](backend/app/models.py), groups by posting, uses earliest retained time, enriches, filters, orders and slices. A `JobTrack` is an application ledger record. `applied_at` is the Ever Applied membership signal in [row_queries.py](backend/app/services/row_queries.py).
3. **Browse.** [applicationLedgerViews](frontend/src/utils/applicationLedgerViews.js) and [Applications](frontend/src/pages/Applications.jsx) select a new OpenedLinks panel. The shared [client](frontend/src/api/client.js) owns HTTP behavior. The panel owns query, pending, retry and focus. The Dashboard shortcut points to the same URL. A failed read shows retry and a superseded read cannot replace newer results.
4. **Confirm.** [AddApplication](frontend/src/pages/AddApplication.jsx) receives a prefill, runs the existing duplicate review and collects an actual application date. Explicit confirmation sends the optional history key to [the existing manual endpoint](backend/app/routers/manual_applications.py). [record_manual_application](backend/app/services/manual_applications.py) owns validation, replay, transaction and mutation. A replay returns its saved receipt. A new stale selection produces the existing 409 review response. The receipt returns the user to fresh history.

### Contracts used by both interns

| Boundary | Contract |
| --- | --- |
| Evidence | Owner’s `first_visited` events from `row_click` or `legacy_backfill`, plus owner’s CSV rows with `clicked=true` or a non-null `clicked_at` across imports and archives. An extension-linked row qualifies through the same row state. Tracks, captures and standalone browser events alone contribute no evidence. |
| Identity | Implement a Python eligibility check against the conservative Greenhouse/Lever detail URL rules in [site-rules.js](extension/site-rules.js). Use [canonicalize_job_url](backend/app/services/job_identity.py) for those recognized URLs and preserve path and meaningful query identity. Everything else uses the original URL exactly. Proposed public format is `canonical-<lowercase SHA-256 hex>` or `exact-<lowercase SHA-256 hex>`, with SHA-256 applied to the UTF-8 original or canonical URL in its separate namespace. Internal equality uses the full namespace and URL. Use no row ID or first plausible match to establish identity. |
| Matching | Read owner-filtered projected columns in bulk. Resolve exactly one matching track. A unique track with `applied_at` becomes Applied, including Interview, Rejected and Offer. Ambiguity displays Opened and emits ascending owned review IDs. Prefer nonblank unique-track labels per field, then the first nonblank owned CSV value by ascending row ID. Use the resolved track URL if it matches, else the lexically first evidence URL. |
| Read API | Authenticated `GET /crm/opened-links` accepts `q` as optional text, `application_state=all\|opened\|applied`, `page` ≥ 1 and `page_size` 1–500. Defaults are empty search, all states, page 1, size 50. Trim and match case-insensitive literal substrings over title/company/URL. Filter before sort and slice. Sort first-open time descending, nulls last, then job_key ASC. A filtered-out or out-of-range page returns 200 and full filtered total. Signed out returns 401. Framework validation returns 422. Use existing API errors for internal failures. |
| UI state | Start with all/page 1. Changing q or application_state resets page; focus and retry reuse the current query. Distinguish loading, failure, empty history and a filtered miss. Use `api.getProfileTimezone()` and the [Today](frontend/src/pages/Today.jsx) timezone format pattern. The proposal for an unavailable timezone is a UTC date visibly labeled UTC until profile data loads. Null displays “Date unknown”. Use Dashboard’s `webUrl` for anchors. |
| Router handoff | Proposed state for `/applications/new` is `{ openedLink: { job_key: string, url: string, title: string\|null, company: string\|null, review_track_ids: number[] } }`. Direct entry remains blank. Prefill only URL, title and company. The existing review step collects the date and requires explicit confirmation. Any ambiguous review ID blocks submission while unresolved. |
| Confirmation | Existing `POST /crm/applications` with `Idempotency-Key`, explicit `confirmed: true` and the actual `applied_at`. Add optional `opened_job_key` only for the history-originated draft. Preserve ordinary receipt hash, retry key and expiry behavior. Perform owned revalidation under the existing owner transaction after receipt replay and before application mutation. Stale, existing confirmation or competing candidates return existing owned-safe 409 details and rollback. Applied details use `/applications?tab=applied&track_id=<id>`; duplicate review uses `tab=all` and the candidate ID. |
| Runtime and privacy | Start with scoped read-only bulk queries and in-process grouping/slicing. Measure both engines before release. Evidence shared outside the approved environment contains aggregate counts, sanitized plans/errors, timings and build IDs. Use synthetic URLs and accounts in engineering artifacts. |

```json
{"items":[{"job_key":"exact-<digest>","url":"https://example.org/jobs/17","title":null,"company":null,"first_opened_at":null,"application_state":"opened","application_id":null,"current_stage":null,"needs_review":false,"review_track_ids":[]}],"total":1,"page":1,"page_size":50}
```

Examples use U17, U18 and U19 for `https://example.org/jobs/17`, `/18` and `/19` on that host. GH17 and GH18 are `https://boards.greenhouse.io/example/jobs/17` and `/jobs/18` on that host. T1 and T2 are `2026-12-01T12:00:00Z` and `2026-12-02T12:00:00Z`. These are synthetic. Set explicit IDs through fixtures when assertions use 12 or 41. Use distinct cookie jars per account and real timestamps relative to the current test run for a manual submission date.

## 3. First 30 minutes

| Where | Prerequisites and command or action | Side effect and expected result |
| --- | --- | --- |
| Repo root | `git fetch origin main`, then `git rev-parse origin/main`. For implementation later, `git worktree add -b opened-links/<ticket-or-slice> ../jobgrid-<id> origin/main`. | Records a source SHA and creates a private worktree when authorized. Use separate directories and branches per intern. |
| `backend/` | Python 3.12. `python3.12 -m venv .venv`, `source .venv/bin/activate`, `python -m pip install -r requirements.txt`. | Installs into this worktree’s local environment. |
| `backend/` | For an isolated smoke, use `ENVIRONMENT=development TEST_AUTH=true DATABASE_URL=sqlite:///./dev.db FRONTEND_URL=http://localhost:5173 CORS_ORIGINS=http://localhost:5173 RUN_MAINTENANCE_JOBS=false RUN_REMINDER_WORKER=false REMINDER_EMAIL_DELIVERY_ENABLED=false JOB_URL_CHECKS_ENABLED=false python -m uvicorn app.main:app --reload`. Check `curl -fsS http://localhost:8000/health`. | Uses only the worktree’s local SQLite file. Expect HTTP 200. Check startup logs and existing local env before proceeding if readiness fails. |
| `frontend/` | Node 20 from CI. `npm ci`, then `VITE_API_URL=http://localhost:8000 VITE_ENABLE_DEV_LOGIN=true npm run dev`. | Default URL is `http://localhost:5173`. Open it and select **Continue as local test user**. |
| Browser | Upload a CSV with header `url` and one synthetic value `https://example.org/jobs/17`. In Job Links open that row with popups allowed. Check the row’s click response in Network and open Applications. | Expect the click POST to succeed. Before the feature, Applications still contains the existing ledger tabs. With the candidate, the fourth tab shows the visit. For a rejected record, verify the Network response and inspect the local API log. |
| `backend/` | Run baseline `python -m pytest tests/test_application_ledger_phase1.py -q` with the test shell explicitly pointed at disposable SQLite, e.g. `DATABASE_URL=sqlite:///:memory: ENVIRONMENT=test TEST_AUTH=true` before the command. | Confirms the ledger fixture/test harness. Its fixture creates a disposable database. Avoid leaving local app or hosted DB values exported in the test shell. |
| `frontend/` | Baseline `node --test unit/open-jobs.test.mjs` and `npm run build`. For browser tests run `npx playwright install chromium`, then follow [CI](.github/workflows/ci.yml) for backend preparation. | Unit tests cover the opener, build confirms bundling. Playwright starts or reuses Vite at port 5173 and expects the local API at 8000. Run `npx playwright test tests/manual-applications.spec.ts --project=chromium` against a disposable stack for the existing review flow. |

Keep port 8000/5173 pairs in separate CI jobs, VMs or containers when browser tests run concurrently. The checked-in Playwright config and fixtures assume those ports. The holder of a shared local pair runs one resettable browser session at a time. PostgreSQL release configuration follows the [README](README.md) and [CI workflow](.github/workflows/ci.yml). Its pytest fixture can drop tables in the configured test database. Check the database endpoints and keep the ordinary test DB separate from the schema test DB. Stop processes and remove only the dedicated local DB, accounts, storage and fixtures created for the run.

## 4. How to execute a ticket

1. Claim one eligible ticket. Check its release event and immutable starting base. If the next feature ticket needs a shared file already owned by the other intern, take the highest-priority eligible disjoint ticket. Bring write conflicts and product choices to the manager.
2. Work from an isolated branch/worktree. Read the named incumbent behavior before editing. Keep each micro-ticket reviewable in one small commit when it changes code, and place linked changes under a feature PR or stacked slice. The future integration workflow may use current `main`, feature candidates or the existing `dev` promotion procedure. Protect `main` with reviewed PRs and required checks.
3. Execute the focused check, collect the command or precise action and result, and request review. A companion test can run against a manager-assembled draft candidate when it needs both slices. The reviewer records a cumulative diff and affected suite after each 6–7 completed tickets. This cadence is independent of the numbered combined-behavior checkpoints.
4. Record PASS only for observed results. For a failed check, attach the smallest synthetic reproducer and revision, mark the dependent work blocked and route a separately identified corrective ticket to the owner. Resume at the corrected revision. For missing credentials, candidate or decision, record BLOCKED and the exact release event.

| Ticket | Responsible role | Revision / environment and date | Criterion | Input and command/action | Expected | Actual | Status | Evidence | Blocker / next action and recipient |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OL-xx | Intern / reviewer / operator | SHA, local/CI/hosted, date | Case ID | Synthetic fixture and exact action | Binary result from chapter | Fill during run | Planned / blocked / fail / pass | PR check, artifact or release review | Owner and release event |

**Candidate assembly.** The manager records the current main SHA and composes a throwaway integration worktree from reviewable slice commits. Slice owners handle wiring and resolve conflicts before candidate verification. To avoid a circular gate, the manager may assemble a draft containing the code required for OL-07, OL-61 or OL-62 before those test tickets close. The checkpoint receives the completed compatible candidate, test commands and immutable SHA after the contributed tickets have been reviewed. A draft passing on synthetic data is provisional until the accepted release candidate has the required evidence.

## 5. Execution order, roles and open decisions

| Role | Responsibility |
| --- | --- |
| Intern A or B | Own a ticket end to end, including its data fixtures, code, focused evidence and handoff. Assignments below are provisional and can rotate. |
| Program manager | Maintain readiness and file ownership, publish exact bases and assemble candidates, schedule reviews and update the feature issue. |
| Maintainer or architect | Own the identity/interface review, the competing-writer investigation, performance limits and escalation of any corrective design. |
| Reviewer | Review slices and run or witness the three verification-only checkpoints. Record revision-specific acceptance and findings. |
| Operator | Prepare authorized hosted targets, test-account isolation, datasets, read budgets and rollout or rollback evidence. |
| Owner | Approve the plan, resolve the listed behavior and access decisions and authorize the eventual promotion. |

| Decision | Recommended answer | Decision owner and latest release point | Affected work and independent work |
| --- | --- | --- | --- |
| D1 · Can a single saved canonical variant be confirmed through history? | Yes. Confirm the unique owned unconfirmed track by reusing its stored URL when type/identity and current uniqueness still match. Revalidate under the transaction. A changed identity, already confirmed record or multiple matches stays in review. Keep the existing ordinary manual duplicate flow. | Anmol with maintainer. Sign off before OL-56, including the concurrency finding for writers that can add competing tracks. If a writer can bypass the transaction protection, agree on and complete a corrective ticket before OL-56 is accepted. | OL-56 and live confirmation tests wait. Read/browse and fixture-based form work can continue. |
| D2 · What read budget and sample sizes decide rollout? | Use existing service targets if documented. Otherwise adopt explicit numeric targets for latency, peak memory and query count on both engines, with representative evidence/track volumes and a fixed repeat protocol. | Maintainer and operator. Enter targets and fixture shape before OL-72. | OL-79 synthetic preparation, functional QA and build can proceed. OL-72 blocks release pending limits or measured PASS. |
| D3 · Which stable dataset can establish eligible history coverage? | Use a stable, private, approved account snapshot or tightly controlled quiet window. Reconcile with read-only scoped access and aggregate-only output. If only synthetic data is permitted, record it as synthetic and leave hosted coverage pending. | Anmol and operator. Record dataset authorization, scope, stable cutoff and secure access before OL-76. | Load fixture dry run, local comparisons and full QA can continue. Hosted acceptance waits. |
| D4 · Where can hosted smoke and rollback operate? | Use isolated authorized hosted targets with separate test backend, DB, accounts, storage and workers. Verify effective API origin before any write. The checked-in [Vercel rewrite](frontend/vercel.json) goes to production and ordinary branch deployments are disabled, so record a staging route and how the candidate was deployed. Use a separate target for rollback. | Operator plus Anmol. Supply revisions, targets and permission before OL-77 or OL-78. | All local/CI checks and an authorized offline reconciliation can proceed. Hosted smoke and rollback wait. |

### Schedule by release event

Illustrative effort units give relative sizes. They are planning estimates and carry no date commitment. Inside a row, take the listed tickets in order within each lane unless the prerequisites permit a different assignment. “Available” time covers review, fixture checks or waiting for the next eligible ticket. It is excluded from the active effort shown. Review windows are booked with the same reviewer in both schedule comparisons.

| Elapsed units | Intern A | Intern B | Shared role, pairing and isolation | Release event |
| --- | --- | --- | --- | --- |
| 0–4.5 | [OL-01](#ol-01), [OL-02](#ol-02), [OL-03](#ol-03), [OL-04](#ol-04), [OL-05](#ol-05), [OL-06](#ol-06) (4.5 units) | [OL-31](#ol-31), [OL-32](#ol-32), [OL-33](#ol-33), [OL-34](#ol-34), [OL-35](#ol-35), [OL-36](#ol-36) (3.25 units; available 1.25) | A owns new query service. B owns client, panel and mock envelope. Both use isolated synthetic fixtures. Contract is frozen before either starts. | Accept group helper interface and UI query lifecycle. Review each diff. |
| 4.5–5 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 5–8 | [OL-11](#ol-11), [OL-12](#ol-12), [OL-13](#ol-13), [OL-14](#ol-14), [OL-15](#ol-15), [OL-16](#ol-16) (3 units) | [OL-07](#ol-07), [OL-08](#ol-08), [OL-09](#ol-09), [OL-10](#ol-10) (3 units) | A enriches service. B authors backend tests against the accepted grouping interface and its own DB. Use separate worktrees. | Accept enrichment and evidence regressions. Add later tests to the same test file only after B hands it off. |
| 8–8.5 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 8.5–12.25 | [OL-20](#ol-20), [OL-21](#ol-21), [OL-22](#ol-22), [OL-23](#ol-23), [OL-24](#ol-24), [OL-25](#ol-25) (3.75 units) | [OL-37](#ol-37), [OL-38](#ol-38), [OL-39](#ol-39), [OL-40](#ol-40), [OL-41](#ol-41), [OL-42](#ol-42) (3.25 units; available 0.5) | A owns query and router. B owns panel/client display using a shared mock envelope. API shape and timezone behavior are agreed. | Publish the reviewable endpoint and UI semantics. |
| 12.25–12.75 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 12.75–16.25 | [OL-17](#ol-17), [OL-18](#ol-18), [OL-19](#ol-19), [OL-26](#ol-26), [OL-27](#ol-27), [OL-28](#ol-28) (3.25 units; available 0.25) | [OL-43](#ol-43), [OL-44](#ol-44), [OL-45](#ol-45), [OL-46](#ol-46), [OL-47](#ol-47), [OL-48](#ol-48) (3.5 units) | A owns backend spec after B's handoff. B finishes panel, Applications and Dashboard. B can run the wired UI once the accepted route is in its candidate. | Both backend coverage and normal UI entry points are reviewable. |
| 16.25–16.75 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 16.75–17.75 | [OL-29](#ol-29), [OL-30](#ol-30) (1 units) | [OL-49](#ol-49) (1 units) | A owns read-only regression tests. B owns optional form prefill on an isolated branch. Exclude B's confirmation branch from the first candidate. | Manager assembles read/browse candidate after OL-30 and OL-48. Reviewer runs OL-I01. |
| 17.75–18.25 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 18.25–19.25 | Available for triage | Available for triage | Reviewer runs [OL-I01](#ol-i01) on the pinned candidate. | Release dependent work on PASS. |
| 19.25–22.5 | [OL-51](#ol-51), [OL-55](#ol-55), [OL-56](#ol-56) (3.25 units) | [OL-50](#ol-50), [OL-52](#ol-52), [OL-53](#ol-53), [OL-54](#ol-54), [OL-57](#ol-57) (2.75 units; available 0.5) | A owns query and manual service. B owns panel/form. Both use frozen router state and request fields. B may test on mocks while waiting for the live provider. | Save guard and UI draft behavior are reviewable. Manager assembles a combined draft once OL-58 is reviewable. |
| 22.5–23 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 23–26.5 | [OL-59](#ol-59), [OL-60](#ol-60) (2.5 units; available 1) | [OL-58](#ol-58), [OL-61](#ol-61), [OL-62](#ol-62) (3.5 units) | A writes backend tests. B owns form receipt and new browser spec. Manager overlays the live provider and receipt commits before B needs the candidate to run its spec. | Accept replay and stale tests plus the two confirmation journeys. |
| 26.5–27 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 27–31 | [OL-79](#ol-79) (2.5 units; available 1.5) | [OL-63](#ol-63), [OL-64](#ol-64), [OL-65](#ol-65), [OL-66](#ol-66), [OL-67](#ol-67), [OL-68](#ol-68) (4 units) | A owns fixture and reconciliation tools under scripts/. B owns browser spec and test data reset. Separate load and Playwright DBs. | Review load-tool dry run against known fixture and cumulative browser tests. |
| 31–31.5 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 31.5–32.25 | [OL-73](#ol-73) (0.75 units) | [OL-69](#ol-69) (0.75 units) | A owns build guide. B finishes browser spec. Only B runs against the assigned resettable browser DB. | Manager assembles complete validation candidate. Reviewer runs OL-I02. |
| 32.25–32.75 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 32.75–33.75 | Available for triage | Available for triage | Reviewer runs [OL-I02](#ol-i02) on the pinned candidate. | Release dependent work on PASS. |
| 33.75–36.75 | [OL-70](#ol-70), [OL-71](#ol-71), [OL-72](#ol-72) (3 units) | [OL-74](#ol-74), [OL-75](#ol-75) (2 units; available 1) | A uses SQLite and separate PostgreSQL/read-load DBs. B runs frontend build and CI browser suite against its own browser DB. Operator provides approved resource limits before OL-72. | Capture both engines, measured read budgets, frontend build and full browser results. |
| 36.75–37.25 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 37.25–38.5 | [OL-76](#ol-76) (1.25 units) | [OL-78](#ol-78) (1 units; available 0.25) | A reconciles a frozen approved dataset using read-only access. B works with operator on a separate authorized rollback test instance and isolated data. | Reconciliation and rollback receipts are accepted. Start hosted smoke only when the operator verifies the target. |
| 38.5–39 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 39–40 | [OL-77](#ol-77) (1 units) | Available | A and operator run the hosted smoke. B is available for review or a corrective ticket if a gate fails. Only one person controls the hosted write session. | Reviewer runs OL-I03 with all release receipts. Owner decides promotion. |
| 40–40.5 | Handoff and review | Handoff and review | Manager and reviewer. Cumulative review every 6–7 completed tickets. | Record review before advancing dependent work. |
| 40.5–41 | Available for triage | Available for triage | Reviewer runs [OL-I03](#ol-i03) on the pinned candidate. | Release dependent work on PASS. |

**Same-scope comparison.** One intern has 57.75 units of ticket effort. Both options allocate 6 units to review and 2.5 to verification checkpoints. Serial completion is 66.25 units. Two interns use 32.5 units along the scheduled lane maxima plus 8.5 shared units, for **41 units**, about **38% less elapsed time** in this scenario. Add actual non-overlappable waits for approvals, review availability and hosted access to both estimates. With the same wait W on each, the reduction becomes 25.25 ÷ (66.25 + W). The limiting joins are real route wiring, live confirmation/browser evidence, and hosted release gates. Re-estimate after OL-I01 using actual cycle times.

## 6. Linked ticket index

Hard edges release when the predecessor result is reviewed, the named decision is recorded, or a checkpoint passes. A predecessor marked **reviewable** releases fixture/test execution on a draft candidate before final acceptance. The agreed GET fixture and router-state contract are contract-only dependencies. The schedule deliberately keeps shared-file sequencing and review order even when the code dependency is looser.

| Requirement | Implemented and verified by |
| --- | --- |
| R1 · Recover retained visits across files, dates, archives and detached sources | OL-01–02, OL-05–09, OL-62, OL-76 and OL-I01 |
| R2 · Deduplicate conservatively and preserve earliest known visit | OL-03–06, OL-10–12, OL-16, OL-22, OL-28, OL-67 and OL-I01 |
| R3 · Show owned best labels and confirmed stage; surface ambiguity | OL-11–19, OL-37, OL-40, OL-51–54 and OL-I01/02 |
| R4 · Tenant-scoped read-only API, filters, stable pagination and errors | OL-18, OL-20–30, OL-68 and OL-I01 |
| R5 · Find visits from Dashboard and Applications; safe links, timezone and refresh | OL-31–48, OL-63–69 and OL-I01/02 |
| R6 · Explicit dated confirmation with stale, duplicate and replay protection | OL-49–62 and OL-I02 |
| R7 · Existing ledger and open behavior still work on good and failing paths | OL-26–30, OL-59–69, OL-70–71, OL-75 and OL-78 |
| R8 · Full evidence and safe rollout | OL-70–79 and OL-I03 |

### M1. Recover the visits

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-01](#ol-01) | an event with a null CSV foreign key still appears. | Query | R1, R2 | Baseline |
| [OL-02](#ol-02) | a timestamp-only archived row qualifies. | Query | R1, R2 | OL-01 |
| [OL-03](#ol-03) | two unrecognized URLs differing by even one query value have different keys. | Query | R1, R2 | OL-02 |
| [OL-04](#ol-04) | two tracking-parameter variants of the same recognized posting get one key. | Query | R1, R2 | OL-03 |
| [OL-05](#ol-05) | a clicked row, its event and its reimport produce a single group. | Query | R1, R2 | OL-01–04 |
| [OL-06](#ol-06) | two known dates yield the earlier one, and an all-null group stays null. | Query | R1, R2 | OL-05 |
| [OL-07](#ol-07) | flag-only, timestamp-only and archived clicked rows qualify across imports. | Backend test | R1, R2 | OL-06 reviewable grouping candidate |
| [OL-08](#ol-08) | its surviving event returns the original URL and time. | Backend test | R1, R2 | OL-07 |
| [OL-09](#ol-09) | unopened import, capture, sent track, applied-only track and external-only visit each produce zero groups. | Backend test | R1, R2 | OL-08 |
| [OL-10](#ol-10) | recognized variants collapse, distinct posting IDs and distinct unknown URLs stay separate. | Backend test | R1, R2 | OL-09 |

### M2. Describe each job

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-11](#ol-11) | an old exact URL still matches. | Query | R2, R3 | OL-06 |
| [OL-12](#ol-12) | zero yields no application reference, one yields that track, multiple yield null reference and `needs_review=true`. | Query | R2, R3 | OL-11 |
| [OL-13](#ol-13) | a confirmed Interview is Applied and an unconfirmed saved track is Opened. | Query | R2, R3 | OL-12 |
| [OL-14](#ol-14) | a unique confirmed Rejected entry links to its own record. | Query | R2, R3 | OL-13 |
| [OL-15](#ol-15) | a missing track title can be filled without replacing its company. | Query | R2, R3 | OL-14 |
| [OL-16](#ol-16) | reordering evidence leaves the same link and save target. | Query | R2, R3 | OL-15 |
| [OL-17](#ol-17) | two plausible tracks yield review, null details and no automatic Applied label. | Backend test | R2, R3 | OL-10, OL-16 |
| [OL-18](#ol-18) | another owner's event, CSV labels and track cannot affect items, state or totals. | Backend test | R2, R3 | OL-17 |
| [OL-19](#ol-19) | Interview, Rejected and Offer each preserve Applied membership and the original application date. | Backend test | R2, R3 | OL-18 |

### M3. Serve the list

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-20](#ol-20) | a match beyond the original first page is found. | Query | R4 | OL-16 |
| [OL-21](#ol-21) | all includes both states, each specific value includes just its state. | Query | R4 | OL-20 |
| [OL-22](#ol-22) | ties resolve identically on repeated reads. | Query | R4 | OL-21 |
| [OL-23](#ol-23) | requesting page 3 with 3 matches at size 2 is empty with total 3. | Query | R4 | OL-22 |
| [OL-24](#ol-24) | unknown stays JSON null and the browser never interprets a naive time as local. | Query | R4 | OL-23 |
| [OL-25](#ol-25) | an owned request returns 200 and invalid state or page bounds return 422. | API | R4 | OL-24 |
| [OL-26](#ol-26) | the normal auth dependency rejects it. | Backend test | R4, R7 | OL-19, OL-25 |
| [OL-27](#ol-27) | every invalid request returns 422. | Backend test | R4, R7 | OL-26 |
| [OL-28](#ol-28) | every matching key occurs once and both pages report the same full total. | Backend test | R4, R7 | OL-27 |
| [OL-29](#ol-29) | counts of application tracks, lifecycle facts and receipts remain unchanged. | Backend test | R4, R7 | OL-28 |
| [OL-30](#ol-30) | both contain exactly the prior confirmed set. | Backend test | R4, R7 | OL-29 |

### M4. Browse the history

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-31](#ol-31) | the response exposes items and total. | Client | R5 | Baseline and agreed GET fixture |
| [OL-32](#ol-32) | opening the panel after a successful click reads fresh server data. | Panel | R5 | OL-31 |
| [OL-33](#ol-33) | a delayed earlier response cannot replace the latest list. | Panel | R5 | OL-32 |
| [OL-34](#ol-34) | a slow request never flashes an empty-history message. | Panel | R5 | OL-33 |
| [OL-35](#ol-35) | Retry reruns the current query and a failed request never appears as a successful empty page. | Panel | R5 | OL-34 |
| [OL-36](#ol-36) | the latter tells the user to clear the search or filter. | Panel | R5 | OL-35 |
| [OL-37](#ol-37) | missing labels fall back to readable URL text. | Panel | R5 | OL-36 |
| [OL-38](#ol-38) | credential-bearing and non-HTTP(S) values remain plain text. | Panel | R5 | OL-37 |
| [OL-39](#ol-39) | a near-midnight UTC fixture displays the correct local day and null displays “Date unknown”. | Panel | R5 | OL-38 |
| [OL-40](#ol-40) | the link targets the returned application ID. | Panel | R5 | OL-39 |
| [OL-41](#ol-41) | changing the text resets the page to 1. | Panel | R5 | OL-40 |
| [OL-42](#ol-42) | changing state resets the page to 1 and preserves search. | Panel | R5 | OL-41 |
| [OL-43](#ol-43) | on the final page Next is disabled. | Panel | R5 | OL-42 |
| [OL-44](#ol-44) | an open recorded in a second tab appears on return. | Panel | R5 | OL-43 |
| [OL-45](#ol-45) | parsing `?tab=opened` returns `opened` and the keyboard tab strip exposes its label. | Tabs | R5 | Baseline |
| [OL-46](#ol-46) | the tab controls target its labeled panel and ledger-only filters, totals and export controls stay on the three ledger tabs. | Page | R5 | OL-44–45 |
| [OL-47](#ol-47) | direct entry, tab selection and Back request only the active data source. | Page | R5 | OL-46 |
| [OL-48](#ol-48) | one click lands on the same shareable tab. | Dashboard | R5 | OL-47 |
| [OL-I01](#ol-i01) | Verify read and browse across the API and UI | Verification only | R1–R5, R7 | OL-01–48 |

### M5. Confirm a submission

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-49](#ol-49) | URL/title/company populate when supplied, missing fields and application date remain editable, direct Add Application still opens blank. | Form | R6, R7 | Baseline and agreed router-state contract |
| [OL-50](#ol-50) | a live-row or detached-event URL opens review with zero writes. | Panel | R6, R7 | OL-I01, OL-49 |
| [OL-51](#ol-51) | zero or one candidate returns an empty list. | Query | R6, R7 | OL-I01, OL-12, OL-25 |
| [OL-52](#ol-52) | the user lands in review without submitting. | Panel | R6, R7 | OL-50 and approved review_track_ids fixture |
| [OL-53](#ol-53) | each opens `/applications?tab=all&track_id=<id>` and no candidate is preselected. | Form | R6, R7 | OL-52, OL-49 |
| [OL-54](#ol-54) | the user can inspect existing records and return to refresh the group; the form offers no new submission while ambiguity remains. | Form | R6, R7 | OL-53 |
| [OL-55](#ol-55) | a normal manual request retains its previous fingerprint. | Manual service | R6, R7 | OL-I01 and agreed confirmation contract |
| [OL-56](#ol-56) | a missing group, changed URL identity, existing confirmation or multiple candidates returns a review conflict with no write. Reuse existing 409 detail/matches format and owner lock. | Manual service | R6, R7 | OL-51, OL-55, D1 |
| [OL-57](#ol-57) | the server can detect a stale selection and the existing conflict UI displays its response. | Form | R6, R7 | OL-54 and approved optional request field |
| [OL-58](#ol-58) | after returning, the refetched entry is Applied. | Form | R6, R7 | OL-57 |
| [OL-59](#ol-59) | the original submission date and stage survive and no second track is created. | Backend test | R6, R7 | OL-30, OL-56 |
| [OL-60](#ol-60) | confirmation returns 409 and leaves both tracks unchanged. | Backend test | R6, R7 | OL-59 |
| [OL-61](#ol-61) | the same job remains in Opened Links as Applied and is in Ever Applied. | Browser test | R6, R7 | OL-50, OL-52–54, OL-56–58 reviewable on combined draft |
| [OL-62](#ol-62) | the user supplies missing fields and actual submission date before saving and can reopen the resulting application. | Browser test | R6, R7 | OL-61 |

### M6. Prove coverage and release

| Ticket | Outcome | Type | Requirement | Prerequisites |
| --- | --- | --- | --- | --- |
| [OL-63](#ol-63) | every navigated and recorded URL appears on the next history load. | Browser test | R5, R7 | OL-61–62 |
| [OL-64](#ol-64) | Dashboard explains the block and the blocked candidate has no visit. | Browser test | R5, R7 | OL-63 |
| [OL-65](#ol-65) | Dashboard reports an unsaved visit and the fresh history omits it. | Browser test | R5, R7 | OL-64 |
| [OL-66](#ol-66) | it gets no visit write or clickable history link. | Browser test | R5, R7 | OL-65 |
| [OL-67](#ol-67) | one entry has the original first-open time after reload. | Browser test | R5, R7 | OL-66 |
| [OL-68](#ol-68) | the error is distinguishable from both empty states and the list recovers. | Browser test | R5, R7 | OL-67 |
| [OL-69](#ol-69) | a visit recorded elsewhere appears without changing tabs inside Applications. | Browser test | R5, R7 | OL-68 |
| [OL-70](#ol-70) | record command, revision and passing count. | Release check | R7, R8 | OL-I02 |
| [OL-71](#ol-71) | record matching expectations and passing count. | Release check | R7, R8 | OL-70 |
| [OL-72](#ol-72) | record distinct groups, input sizes, query count, latency, peak memory and query plans. Compare against the existing service budget or have the maintainer set one before accepting results. | Release check | R7, R8 | OL-71, OL-79, D2 |
| [OL-73](#ol-73) | support can explain a missing deleted row, an unknown date and the difference between Saved, Opened and Applied. | Guide | R7, R8 | OL-58, OL-62 and frozen eligibility contract |
| [OL-74](#ol-74) | attach the successful production build result. | Release check | R7, R8 | OL-I02 |
| [OL-75](#ol-75) | attach passing results for the opened flow and existing Applications journeys. | Release check | R7, R8 | OL-74 |
| [OL-76](#ol-76) | zero missing, extra or repeated keys. Record total, known-date, unknown-date, detached-source and duplicate-evidence group counts. Known plus unknown must equal total; detached and duplicate counts may overlap. | Release check | R8 | OL-70–72, OL-75, OL-79, D3 |
| [OL-77](#ol-77) | a recorded Job Links open is visible on the next load and confirming it preserves both views. Record the environment, revision and aggregate results. | Release check | R8 | OL-76, OL-78, D4 |
| [OL-78](#ol-78) | revert the UI first, then the additive read/API changes; verify the original ledger and stored visit/submission counts still match. Keep all historical records. | Release check | R8 | OL-72, OL-75, D4 |
| [OL-79](#ol-79) | the hand-counted fixture and measured commands can be repeated | Harness | R8 | OL-I01 and frozen read/grouping contract |
| [OL-I02](#ol-i02) | Verify the complete feature before release checks | Verification only | R5–R8 | OL-I01, OL-49–69, OL-73, OL-79 |
| [OL-I03](#ol-i03) | Accept release evidence on the pinned candidate | Verification only | R1–R8 | OL-I02, OL-70–78 |


## 7. Ticket chapters

<a id="ol-01"></a>
### OL-01 · Select the signed-in owner's qualifying lifecycle events by kind and source. Read URL and occurrence time directly from the event

#### Start here

M1 · R1 and R2 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** the owner approves the plan, the manager records the dispatch SHA and local setup is complete. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that an event with a null CSV foreign key still appears. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Dashboard persists an owned row click through rows.record_click and lifecycle.record_visit. The history service consumes the stored evidence. Include only first_visited from row_click or legacy_backfill and CSV rows with clicked=true or non-null clicked_at. Archives count. Track or standalone browser evidence alone stays out. An event URL can outlive the CSV row. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Load events with an owner ID, kind first_visited and source row_click or legacy_backfill. Select URL, occurrence time and source link in one projection. Keep rows whose CSV foreign key is null. Make the bounded change and exercise the example below.
3. Execute OL-01-A below. Record the focused diff and result under OL-01 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-01-A | R1 and R2 | Seed a row_click for URL U17 with a cleared CSV reference, a legacy_backfill event for U18 and an unrelated first_applied event. Inspect projected URLs. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | U17 and U18 are returned with their stored times. first_applied is excluded. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-02, OL-05.

<a id="ol-02"></a>
### OL-02 · Select eligible CSV evidence using the click flag OR timestamp, with no archive or import-date filter

#### Start here

M1 · R1 and R2 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-01. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a timestamp-only archived row qualifies. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Dashboard persists an owned row click through rows.record_click and lifecycle.record_visit. The history service consumes the stored evidence. Include only first_visited from row_click or legacy_backfill and CSV rows with clicked=true or non-null clicked_at. Archives count. Track or standalone browser evidence alone stays out. An event URL can outlive the CSV row. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Add a separate owned CsvRow projection with clicked OR clicked_at IS NOT NULL. Leave out archive and import-date restrictions. Return row ID, original URL, timestamp and labels for later grouping. Make the bounded change and exercise the example below.
3. Execute OL-02-A below. Record the focused diff and result under OL-02 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-02-A | R1 and R2 | Use an archived U18 with clicked=false and clicked_at=T1, flag-only U19, and unopened U20. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | U18 and U19 qualify. U20 is absent and U19 has a null timestamp. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-03.

<a id="ol-03"></a>
### OL-03 · Implement the exact-URL identity fallback

#### Start here

M1 · R1 and R2 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-02. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that two unrecognized URLs differing by even one query value have different keys. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Evidence and owned tracks share a full typed URL identity. Apply the existing canonicalizer only to eligible Greenhouse and Lever detail URLs per extension/site-rules.js. Otherwise compare the exact original URL. Use the namespaced lowercase SHA-256 hex public key and retain the full identity internally. Group across imports and take the earliest non-null UTC timestamp. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Implement the proposed identity helper’s exact path using the full original URL. Keep a typed namespace and stable SHA-256 public key derived from the namespace and identity. Make the bounded change and exercise the example below.
3. Execute OL-03-A below. Record the focused diff and result under OL-03 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-03-A | R1 and R2 | Compare U17 with U17 plus ?source=b and compare U17 with itself. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | The variant is distinct on the exact path and the repeated value produces the same key. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-04.

<a id="ol-04"></a>
### OL-04 · Apply canonical identity only to recognized posting URLs using the contract above

#### Start here

M1 · R1 and R2 · Query · 1.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-03. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that two tracking-parameter variants of the same recognized posting get one key. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Evidence and owned tracks share a full typed URL identity. Apply the existing canonicalizer only to eligible Greenhouse and Lever detail URLs per extension/site-rules.js. Otherwise compare the exact original URL. Use the namespaced lowercase SHA-256 hex public key and retain the full identity internally. Group across imports and take the earliest non-null UTC timestamp. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Implement the recognized path using the supported detail URL rules and canonicalize_job_url. Put supported and fallback fixture vectors beside the backend tests. Review parity with extension/site-rules.js, including hostname, detail path and eligibility boundaries. Make the bounded change and exercise the example below.
3. Execute OL-04-A below. Record the focused diff and result under OL-04 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-04-A | R1 and R2 | Compare GH17 with GH17 plus ?utm_source=newsletter, GH18 and an unsupported list URL. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | GH17 variants share a key. GH18 is distinct and the unsupported URL takes the exact path. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-05"></a>
### OL-05 · Accumulate the two evidence streams by identity

#### Start here

M1 · R1 and R2 · Query · 1 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-01–04. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a clicked row, its event and its reimport produce a single group. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Evidence and owned tracks share a full typed URL identity. Apply the existing canonicalizer only to eligible Greenhouse and Lever detail URLs per extension/site-rules.js. Otherwise compare the exact original URL. Use the namespaced lowercase SHA-256 hex public key and retain the full identity internally. Group across imports and take the earliest non-null UTC timestamp. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Build a pure accumulator keyed by full typed identity. Preserve evidence URLs, CSV IDs/labels and timestamps for later tickets. Call it with both loaded projections. Make the bounded change and exercise the example below.
3. Execute OL-05-A below. Record the focused diff and result under OL-05 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-05-A | R1 and R2 | Use U17 from row ID 11, the first-visited event and a second import row ID 31. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | One group contains all three evidence entries. No tracks are loaded for eligibility. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-06.

<a id="ol-06"></a>
### OL-06 · Reduce visit times to the earliest non-null occurrence per group

#### Start here

M1 · R1 and R2 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-05. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that two known dates yield the earlier one, and an all-null group stays null. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-31, OL-32, OL-33, OL-34, OL-35, OL-36. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Evidence and owned tracks share a full typed URL identity. Apply the existing canonicalizer only to eligible Greenhouse and Lever detail URLs per extension/site-rules.js. Otherwise compare the exact original URL. Use the namespaced lowercase SHA-256 hex public key and retain the full identity internally. Group across imports and take the earliest non-null UTC timestamp. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Reduce each group’s non-null times to the minimum. Follow lifecycle’s UTC convention for stored values before comparing. Leave all-null groups null. Make the bounded change and exercise the example below.
3. Execute OL-06-A below. Record the focused diff and result under OL-06 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-06-A | R1 and R2 | Group U17 with T2 and T1, and U19 with a flag-only row. Use a temporary local pytest or Python fixture with model objects and the proposed service helper. Inspect its result before committing. OL-07–10 will add permanent evidence. | U17 returns T1. U19 remains null. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-07, OL-11.

<a id="ol-07"></a>
### OL-07 · Cover legacy row eligibility with a parameterized fixture

#### Start here

M1 · R1 and R2 · Backend test · 1.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-06 reviewable grouping candidate. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that flag-only, timestamp-only and archived clicked rows qualify across imports. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-11, OL-12, OL-13, OL-14, OL-15, OL-16. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Dashboard persists an owned row click through rows.record_click and lifecycle.record_visit. The history service consumes the stored evidence. Include only first_visited from row_click or legacy_backfill and CSV rows with clicked=true or non-null clicked_at. Archives count. Track or standalone browser evidence alone stays out. An event URL can outlive the CSV row.

#### Step-by-step procedure

1. Intern B, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Create the backend spec and private fixture constructors for owners, rows, events and tracks using ledger tests and conftest. Parameterize flag-only, time-only and archived rows across imports. Run on a review candidate containing OL-01–06. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-07-A below. Record the focused diff and result under OL-07 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-07-A | R1 and R2 | Use the three distinct qualifying fixture types and an unopened control. `python -m pytest tests/test_opened_links.py -k ol_07 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Each qualifying fixture returns one group and the unopened control returns zero. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-08.

<a id="ol-08"></a>
### OL-08 · Cover deletion of a visited source row

#### Start here

M1 · R1 and R2 · Backend test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-07. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that its surviving event returns the original URL and time. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-11, OL-12, OL-13, OL-14, OL-15, OL-16. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Dashboard persists an owned row click through rows.record_click and lifecycle.record_visit. The history service consumes the stored evidence. Include only first_visited from row_click or legacy_backfill and CSV rows with clicked=true or non-null clicked_at. Archives count. Track or standalone browser evidence alone stays out. An event URL can outlive the CSV row. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Reuse the event constructor and model a permitted source deletion while retaining its event. Assert grouped output from the real service. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-08-A below. Record the focused diff and result under OL-08 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-08-A | R1 and R2 | Seed U17 at T1, detach the event via the fixture and remove the owning CSV row. `python -m pytest tests/test_opened_links.py -k ol_08 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | History contains U17 at T1 with no live CSV row. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-09.

<a id="ol-09"></a>
### OL-09 · Cover the eligibility boundary with one parameterized test

#### Start here

M1 · R1 and R2 · Backend test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-08. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that unopened import, capture, sent track, applied-only track and external-only visit each produce zero groups. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-11, OL-12, OL-13, OL-14, OL-15, OL-16. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Dashboard persists an owned row click through rows.record_click and lifecycle.record_visit. The history service consumes the stored evidence. Include only first_visited from row_click or legacy_backfill and CSV rows with clicked=true or non-null clicked_at. Archives count. Track or standalone browser evidence alone stays out. An event URL can outlive the CSV row.

#### Step-by-step procedure

1. Intern B, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add parameterized no-evidence fixtures using the existing model patterns. Query results within the seeded owner scope. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-09-A below. Record the focused diff and result under OL-09 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-09-A | R1 and R2 | Try unopened import, capture, sent track, applied-only track and external-only visit in separate cases. `python -m pytest tests/test_opened_links.py -k ol_09 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Every fixture produces zero groups. No fixture accidentally includes a first_visited or qualifying CSV row. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-10.

<a id="ol-10"></a>
### OL-10 · Cover posting identity with URL pairs

#### Start here

M1 · R1 and R2 · Backend test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-09. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that recognized variants collapse, distinct posting IDs and distinct unknown URLs stay separate. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-11, OL-12, OL-13, OL-14, OL-15, OL-16. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Evidence and owned tracks share a full typed URL identity. Apply the existing canonicalizer only to eligible Greenhouse and Lever detail URLs per extension/site-rules.js. Otherwise compare the exact original URL. Use the namespaced lowercase SHA-256 hex public key and retain the full identity internally. Group across imports and take the earliest non-null UTC timestamp. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add parameterized exact and canonical identity cases and assert group keys, including two same-posting variants from different imports. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-10-A below. Record the focused diff and result under OL-10 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-10-A | R1 and R2 | Use GH17 and its tracking variant, GH18, and two unsupported URLs with different query values. `python -m pytest tests/test_opened_links.py -k ol_10 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | GH17 merges, GH18 stays separate, and exact URL variants remain separate. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the fixtures’ owner IDs, source, complete URL identity and persisted timestamp first. Keep the other intern’s disjoint work available. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-17.

<a id="ol-11"></a>
### OL-11 · Find owner-scoped candidate tracks for each group using the same identity rule, including older tracks missing stored hashes

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-06. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that an old exact URL still matches. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Bulk-project owned JobTrack candidates. Reuse the group identity function on track URLs, including rows with missing stored hashes. Compare the full identity and index candidates once by identity. Make the bounded change and exercise the example below.
3. Execute OL-11-A below. Record the focused diff and result under OL-11 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-11-A | R2 and R3 | Seed owned legacy U17 without identity columns and same URL under a second account. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Only the owned legacy track matches. Track lookup does not widen visit eligibility. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-12.

<a id="ol-12"></a>
### OL-12 · Resolve the candidate count

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-11. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that zero yields no application reference, one yields that track, multiple yield null reference and `needs_review=true`. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Resolve candidate counts at the group boundary. Keep the ordered owned candidates available internally for OL-51. Make the bounded change and exercise the example below.
3. Execute OL-12-A below. Record the focused diff and result under OL-12 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-12-A | R2 and R3 | Group U17 with 0, 1 and 2 matching tracks in separate fixtures. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Zero and multiple have no resolved track. Exactly one resolves. Only multiple sets needs_review. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-13, OL-51.

<a id="ol-13"></a>
### OL-13 · Derive application state from the resolved track's Ever Applied predicate

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-12. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a confirmed Interview is Applied and an unconfirmed saved track is Opened. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Reuse the Ever Applied predicate semantics from row_queries.py when setting application_state. Make the bounded change and exercise the example below.
3. Execute OL-13-A below. Record the focused diff and result under OL-13 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-13-A | R2 and R3 | Compare a unique Interview track with applied_at and a saved track with applied_at null. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Interview maps to applied. Saved maps to opened. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-14.

<a id="ol-14"></a>
### OL-14 · Project the confirmed track ID and current stage

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-13. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a unique confirmed Rejected entry links to its own record. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Project application_id and current_stage only from the uniquely resolved confirmed track. Make the bounded change and exercise the example below.
3. Execute OL-14-A below. Record the focused diff and result under OL-14 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-14-A | R2 and R3 | Seed owned application 41 as Rejected with applied_at, plus an unconfirmed comparison group. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | U17 exposes 41 and Rejected. Unconfirmed groups expose null details. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-15.

<a id="ol-15"></a>
### OL-15 · Choose display metadata per field. Take a nonblank value from the unique track first, then the first nonblank matching owned CSV value in row-ID order

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-14. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a missing track title can be filled without replacing its company. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Project title and company independently. Use nonblank track field then the earliest row ID with a nonblank matching value. Keep absent fields null. Make the bounded change and exercise the example below.
3. Execute OL-15-A below. Record the focused diff and result under OL-15 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-15-A | R2 and R3 | Track company Acme, blank track title, row 11 title Platform Engineer, row 31 title Other Engineer. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | The result is Acme / Platform Engineer regardless of input order. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-16.

<a id="ol-16"></a>
### OL-16 · Select a repeatable original URL for each group, preferring the resolved track's matching URL then the lexically first evidence URL

#### Start here

M2 · R2 and R3 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-15. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that reordering evidence leaves the same link and save target. Work from the isolated worktree or environment. In schedule window 2, compatible work is OL-07, OL-08, OL-09, OL-10. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Choose the resolved track’s matching original URL when available. Otherwise choose the lexically first original evidence URL. Keep the original URL spelling. Make the bounded change and exercise the example below.
3. Execute OL-16-A below. Record the focused diff and result under OL-16 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-16-A | R2 and R3 | Reverse GH17 evidence input ordering, then add a uniquely matching track URL. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Reversal preserves the fallback URL. Adding the match picks the track’s original URL and preserves the job key. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-17, OL-20.

<a id="ol-17"></a>
### OL-17 · Cover competing tracks

#### Start here

M2 · R2 and R3 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-10, OL-16. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that two plausible tracks yield review, null details and no automatic Applied label. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add ambiguous-group coverage with two matching canonical variants. Keep fixture construction explicit enough to prove both tracks independently qualify. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-17-A below. Record the focused diff and result under OL-17 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-17-A | R2 and R3 | Seed two owned GH17 tracks, one already confirmed. `python -m pytest tests/test_opened_links.py -k ol_17 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | needs_review is true, state is opened and application_id/current_stage are null. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-18.

<a id="ol-18"></a>
### OL-18 · Cover tenant isolation with the same URL in two accounts

#### Start here

M2 · R2 and R3 · Backend test · 0.75 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-17. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that another owner's event, CSV labels and track cannot affect items, state or totals. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add a two-account query fixture sharing U17, with a foreign-only visit URL as a control. Check group metadata and totals from the signed-in owner’s perspective. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-18-A below. Record the focused diff and result under OL-18 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-18-A | R2 and R3 | Use Owner A U17 at T2 and Owner B U17 at T1 with labels and an applied track, plus foreign-only U18. `python -m pytest tests/test_opened_links.py -k ol_18 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Owner A sees only U17 at T2 with its own labels and state. Its total is one. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-19.

<a id="ol-19"></a>
### OL-19 · Cover stage changes on one confirmed track

#### Start here

M2 · R2 and R3 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-18. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that Interview, Rejected and Offer each preserve Applied membership and the original application date. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The read service enriches visit groups from owned JobTrack and CsvRow data. Exactly one matching track supplies labels and the preferred URL. Pick title/company independently with CSV fallback in row-ID order. Applied means a unique track with applied_at. Multiple candidates keep the group Opened, suppress details and carry review IDs when OL-51 lands.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Parameterize confirmed stage transitions with the lifecycle/ledger fixture pattern. Read Opened Links and existing Ever Applied after each stage update. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-19-A below. Record the focused diff and result under OL-19 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-19-A | R2 and R3 | Set a confirmed track’s stage to Interview, Rejected and Offer in separate cases, keeping applied_at fixed. `python -m pytest tests/test_opened_links.py -k ol_19 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Both views retain membership. The original applied_at stays fixed and current_stage reflects the change. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-26.

<a id="ol-20"></a>
### OL-20 · Filter groups by a trimmed, case-insensitive literal substring in title, company or URL

#### Start here

M3 · R4 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-16. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that a match beyond the original first page is found. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Trim and case-fold q and check literal containment in title, company or original URL before pagination. Treat absent labels as empty strings. Make the bounded change and exercise the example below.
3. Execute OL-20-A below. Record the focused diff and result under OL-20 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-20-A | R4 | Search for '  ENGINEER  ' with the only match outside the first unfiltered page. Repeat with '%' against a URL with literal '%'. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | The remote-page match is found and '%' has literal semantics. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-21.

<a id="ol-21"></a>
### OL-21 · Apply the application-state filter

#### Start here

M3 · R4 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-20. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that all includes both states, each specific value includes just its state. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Implement the three application-state predicates against derived application_state. Keep ambiguity in opened. Make the bounded change and exercise the example below.
3. Execute OL-21-A below. Record the focused diff and result under OL-21 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-21-A | R4 | Seed one opened, one applied and one ambiguous group and query each state. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | all returns three, opened returns two and applied returns one. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-22.

<a id="ol-22"></a>
### OL-22 · Sort by earliest known visit descending, nulls last, then stable job key ascending

#### Start here

M3 · R4 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-21. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that ties resolve identically on repeated reads. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Order by first_opened_at descending, unknown last, then job_key ascending. Compare normalized time values and retain deterministic tie handling. Make the bounded change and exercise the example below.
3. Execute OL-22-A below. Record the focused diff and result under OL-22 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-22-A | R4 | Seed one T2, two T1 and one null group. Shuffle source order and reread. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | T2 is first, T1 ties follow job_key, null is last, every run identical. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-23.

<a id="ol-23"></a>
### OL-23 · Slice the sorted groups for the requested page while returning the filtered count before slicing

#### Start here

M3 · R4 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-22. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that requesting page 3 with 3 matches at size 2 is empty with total 3. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Compute total from filtered groups before slicing. Slice using the validated positive page and bounded page_size. Make the bounded change and exercise the example below.
3. Execute OL-23-A below. Record the focused diff and result under OL-23 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-23-A | R4 | At total 3 and size 2, request pages 1, 2 and 3. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Lengths 2, 1 and 0 with total 3 and requested page/page_size in every envelope. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-24.

<a id="ol-24"></a>
### OL-24 · Serialize a known first-open timestamp as UTC with an explicit offset or Z

#### Start here

M3 · R4 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-23. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that unknown stays JSON null and the browser never interprets a naive time as local. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. At serialization, emit UTC with explicit Z or +00:00. Preserve null. Follow the model’s UTC convention for stored naive timestamps. Make the bounded change and exercise the example below.
3. Execute OL-24-A below. Record the focused diff and result under OL-24 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-24-A | R4 | Serialize T1 and an undated group. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | T1 carries an explicit UTC offset and the unknown value remains JSON null. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-25.

<a id="ol-25"></a>
### OL-25 · Expose the read service at the authenticated GET route with the parameters and envelope above

#### Start here

M3 · R4 · API · 1.25 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-24. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/routers/crm.py` (existing CRM router).

#### Requirement, prerequisites and scope

Expected outcome is that an owned request returns 200 and invalid state or page bounds return 422. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-37, OL-38, OL-39, OL-40, OL-41, OL-42. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [list_apps](backend/app/routers/crm.py) and its existing user/session dependencies.
2. Register the GET in the existing CRM router, with normal current-user and session dependencies. Validate page bounds and the three state strings. Pass caller ID into the read service. Make the bounded change and exercise the example below.
3. Execute OL-25-A below. Record the focused diff and result under OL-25 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-25-A | R4 | Call GET with defaults as Owner A, then use page_size=501 and application_state=sent. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | Owned call returns 200 with the complete envelope. Invalid requests return 422. Keep the API fixture and live shape aligned. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-26, OL-51.

<a id="ol-26"></a>
### OL-26 · Request the list without a session

#### Start here

M3 · R4 and R7 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-19, OL-25. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that the normal auth dependency rejects it. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add an anonymous request using the unauthed client fixture. Do not reuse a cookie from auth_client. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-26-A below. Record the focused diff and result under OL-26 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-26-A | R4 and R7 | GET /crm/opened-links from a fresh anonymous client. `python -m pytest tests/test_opened_links.py -k ol_26 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | 401 through the existing auth path and no response items. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-27.

<a id="ol-27"></a>
### OL-27 · Request invalid pagination or state values in a parameterized test

#### Start here

M3 · R4 and R7 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-26. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that every invalid request returns 422. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Parameterize invalid request cases at the HTTP boundary with the authenticated client. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-27-A below. Record the focused diff and result under OL-27 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-27-A | R4 and R7 | Use page=0, page=abc, page_size=0, page_size=501 and application_state=sent. `python -m pytest tests/test_opened_links.py -k ol_27 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Every request returns 422. A valid page_size=500 is accepted. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-28.

<a id="ol-28"></a>
### OL-28 · Walk a filtered fixture across two pages containing tied and unknown times

#### Start here

M3 · R4 and R7 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-27. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that every matching key occurs once and both pages report the same full total. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-43, OL-44, OL-45, OL-46, OL-47, OL-48. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add an HTTP fixture with tied/null dates and a late unfiltered hit. Assert complete keys, order and total on both pages. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-28-A below. Record the focused diff and result under OL-28 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-28-A | R4 and R7 | Use two T1 ties, one null match and one filtered-out group. Match title with q and page at size 2. `python -m pytest tests/test_opened_links.py -k ol_28 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Expected key order, lengths 2+1, total 3 on both pages and no duplicate keys. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-29.

<a id="ol-29"></a>
### OL-29 · Request the same visit-only list twice

#### Start here

M3 · R4 and R7 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-28. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that counts of application tracks, lifecycle facts and receipts remain unchanged. Work from the isolated worktree or environment. In schedule window 5, compatible work is OL-49. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Count owned tracks, lifecycle facts and manual receipts before and after two identical list calls. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-29-A below. Record the focused diff and result under OL-29 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-29-A | R4 and R7 | GET visit-only U17 twice and compare table counts, then compare the envelopes. `python -m pytest tests/test_opened_links.py -k ol_29 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Both responses agree and counts are unchanged. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-30.

<a id="ol-30"></a>
### OL-30 · Compare Ever Applied list/export membership before and after opening a new job

#### Start here

M3 · R4 and R7 · Backend test · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-29. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that both contain exactly the prior confirmed set. Work from the isolated worktree or environment. In schedule window 5, compatible work is OL-49. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The CRM GET supplies items, total, page and page_size to the panel. Defaults are all, empty q, page 1, size 50. Validate states all/opened/applied, page ≥ 1, size 1–500. Match trimmed q literally and case-insensitively. Filter before sorting earliest visit time DESC, nulls last, key ASC, and then slicing. Use UTC with an explicit offset or null. No application or visit writes.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Use the existing list and export test patterns. Capture the prior confirmed ID set, record a visit via the row click route, then repeat both ledger checks. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-30-A below. Record the focused diff and result under OL-30 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-30-A | R4 and R7 | One already confirmed application and one previously unopened job. POST row click then GET both ledger outputs. `python -m pytest tests/test_opened_links.py -k ol_30 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | The new URL appears as Opened and both Ever Applied surfaces retain the prior confirmed IDs. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-59.

<a id="ol-31"></a>
### OL-31 · Add a GET wrapper that passes only the four supported query parameters

#### Start here

M4 · R5 · Client · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** the owner approves the plan and the manager records the dispatch SHA and signs off on the GET fixture. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/api/client.js` (existing shared client).

#### Requirement, prerequisites and scope

Expected outcome is that the response exposes items and total. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow the current Applications API wrappers.
2. Add api.listOpenedLinks in client.js, returning response data through the existing authenticated client. Allocate one reusable mocked envelope and error fixture for frontend work, using the contract below. Make the bounded change and exercise the example below.
3. Execute OL-31-A below. Record the focused diff and result under OL-31 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-31-A | R5 | Call with q, application_state, page and page_size plus a junk property in a stubbed run. Inspect the request. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Only the four approved keys reach GET. The success envelope contains items and total. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-32.

<a id="ol-32"></a>
### OL-32 · Load page 1 on mount using the client wrapper

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-31. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that opening the panel after a successful click reads fresh server data. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js).
2. Create the panel with initial query all/page 1/size 50 and wire the wrapper. First render in an isolated local fixture until OL-46 provides the normal route. Make the bounded change and exercise the example below.
3. Execute OL-32-A below. Record the focused diff and result under OL-32 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-32-A | R5 | Mount once, change fixture contents to include U17, then remount. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Each entry requests current page 1. The second mount receives fresh data. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-33.

<a id="ol-33"></a>
### OL-33 · Ignore superseded responses and unmounted requests

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-32. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that a delayed earlier response cannot replace the latest list. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Use effect cleanup and request generation or cancellation for list loading. Freeze each request’s query snapshot. Make the bounded change and exercise the example below.
3. Execute OL-33-A below. Record the focused diff and result under OL-33 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-33-A | R5 | Delay q=old, launch q=new, resolve new then old, then unmount during a request. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Only new data renders. The unmounted request cannot update the panel. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-34.

<a id="ol-34"></a>
### OL-34 · Render a loading status while an initial request is pending

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-33. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that a slow request never flashes an empty-history message. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Show accessible pending text for the initial request. Treat pending as its own state in the renderer. Make the bounded change and exercise the example below.
3. Execute OL-34-A below. Record the focused diff and result under OL-34 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-34-A | R5 | Hold the first response until the loading text appears, then resolve one item. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Loading status appears first and no empty-history message flashes. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-35.

<a id="ol-35"></a>
### OL-35 · Render a retryable load failure

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-34. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that Retry reruns the current query and a failed request never appears as a successful empty page. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Keep a load failure state and wire Retry to the current query and page. Preserve authentication/error handling from the shared API client. Make the bounded change and exercise the example below.
3. Execute OL-35-A below. Record the focused diff and result under OL-35 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-35-A | R5 | Return an initial 500 for q=Engineer/page 2, then allow Retry. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | A visible error appears and Retry sends the same query. Success replaces the error. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-36.

<a id="ol-36"></a>
### OL-36 · Distinguish a successful empty history from a successful filtered miss

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-35. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that the latter tells the user to clear the search or filter. Work from the isolated worktree or environment. In schedule window 1, compatible work is OL-01, OL-02, OL-03, OL-04, OL-05, OL-06. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Render separate successful empty-history and filtered-no-match messages using returned total and active filters. Keep an empty out-of-range page distinct when total is positive. Make the bounded change and exercise the example below.
3. Execute OL-36-A below. Record the focused diff and result under OL-36 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-36-A | R5 | Return total=0 with default query and active search, then return total=3 with page 3/size 2. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Default shows no history. Filtered state suggests clearing controls. Positive total keeps page navigation available. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-37.

<a id="ol-37"></a>
### OL-37 · Render one result per job key with title, company, URL and application state

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-36. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that missing labels fall back to readable URL text. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Render item rows keyed by job_key with title/company/URL and readable Opened or Applied state. Use URL text as the fallback for absent title and preserve the available company. Make the bounded change and exercise the example below.
3. Execute OL-37-A below. Record the focused diff and result under OL-37 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-37-A | R5 | Render U17 with both labels and U18 with both null. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Two entries render with correct state and text. U18 remains identifiable by its URL. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-38.

<a id="ol-38"></a>
### OL-38 · Make a displayed URL a link only when Dashboard’s `webUrl` accepts it

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-37. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that credential-bearing and non-HTTP(S) values remain plain text. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Import webUrl from api/openJobs.js and render an anchor only for an accepted URL. Keep anchor behavior consistent with safe external Job Links navigation. Make the bounded change and exercise the example below.
3. Execute OL-38-A below. Record the focused diff and result under OL-38 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-38-A | R5 | Use a normal HTTPS URL, a credential-bearing HTTPS URL and a non-HTTP URL in the stubbed list. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Only the normal HTTPS input is clickable. Others appear as text. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-39.

<a id="ol-39"></a>
### OL-39 · Render First opened in the user's configured JobGrid timezone

#### Start here

M4 · R5 · Panel · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-38. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that a near-midnight UTC fixture displays the correct local day and null displays “Date unknown”. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Use the configured JobGrid timezone path used by Applications or Today. Format the visit day and render Date unknown for null. Make the bounded change and exercise the example below.
3. Execute OL-39-A below. Record the focused diff and result under OL-39 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-39-A | R5 | Use 2026-12-02T01:00:00Z and America/Los_Angeles, plus a null timestamp. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | The date displays December 1 in the configured zone and the null displays Date unknown. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-40.

<a id="ol-40"></a>
### OL-40 · Render the existing detail link for a resolved Applied item with its current stage

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-39. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that the link targets the returned application ID. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Use the existing Applications detail link convention for resolved Applied rows. Display current stage when provided. Make the bounded change and exercise the example below.
3. Execute OL-40-A below. Record the focused diff and result under OL-40 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-40-A | R5 | Render Applied application_id 41/current_stage Interview and an Opened row. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Only the Applied item links to /applications?tab=applied&track_id=41 and shows Interview. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-41.

<a id="ol-41"></a>
### OL-41 · Add the labeled search input to the server query

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-40. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that changing the text resets the page to 1. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Add a labeled search field and connect it to server q. Reset page in the same state change when q changes. Reuse stale-response protection. Make the bounded change and exercise the example below.
3. Execute OL-41-A below. Record the focused diff and result under OL-41 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-41-A | R5 | From page 3 change the search to engineer. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | The next settled request uses q=engineer and page=1, with the current state filter. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-42.

<a id="ol-42"></a>
### OL-42 · Add the Application state control with All, Opened and Applied

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-41. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that changing state resets the page to 1 and preserves search. Work from the isolated worktree or environment. In schedule window 3, compatible work is OL-20, OL-21, OL-22, OL-23, OL-24, OL-25. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Add the Application state control for All, Opened and Applied. Reset pagination on state change while preserving q. Make the bounded change and exercise the example below.
3. Execute OL-42-A below. Record the focused diff and result under OL-42 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-42-A | R5 | At q=engineer/page 2 switch from All to Applied. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Request contains q=engineer, application_state=applied and page=1. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-43.

<a id="ol-43"></a>
### OL-43 · Add page controls based on total and page size

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-42. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that on the final page Next is disabled. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Render Previous and Next with disabled states based on page and filtered total. Use total rather than row length to calculate the last page. Make the bounded change and exercise the example below.
3. Execute OL-43-A below. Record the focused diff and result under OL-43 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-43-A | R5 | At total 3 with size 2, visit page 1, click Next and inspect page 2. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | Previous is disabled on page 1. Next is disabled on page 2 and the earlier page remains reachable. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-44.

<a id="ol-44"></a>
### OL-44 · Refetch the current query when the window regains focus

#### Start here

M4 · R5 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-43. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that an open recorded in a second tab appears on return. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

The panel calls authenticated GET /crm/opened-links. Each item has job_key, original url, nullable title/company/time, application_state opened|applied, nullable application_id/current_stage, needs_review and review_track_ids. The envelope carries items, total, page and page_size. Use the JobGrid profile timezone, with a visibly labeled UTC fallback if unavailable. Use Dashboard’s webUrl for anchors and /applications?tab=applied&track_id=<id> for an Applied entry. Distinguish loading, failure, no history and filtered misses.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Attach a focus listener that requests the current query and uses existing stale-response handling. Clean it up on unmount. Make the bounded change and exercise the example below.
3. Execute OL-44-A below. Record the focused diff and result under OL-44 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-44-A | R5 | Load page 2, add a fixture result in another tab, dispatch focus and then leave the panel. Exercise the named component behavior against OL-31’s deterministic fixture in a local Vite preview, then run `npm run build`. The route-based smoke begins once OL-46 lands. | One refresh reuses the current query, and later focus after unmount makes no panel request. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-46.

<a id="ol-45"></a>
### OL-45 · Register Opened Links in the existing tab definitions

#### Start here

M4 · R5 · Tabs · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** the owner approves the plan, the manager records the dispatch SHA and local setup is complete. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/utils/applicationLedgerViews.js` (existing tab definitions).

#### Requirement, prerequisites and scope

Expected outcome is that parsing `?tab=opened` returns `opened` and the keyboard tab strip exposes its label. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Applications and the Dashboard shortcut both use /applications?tab=opened. Keep /applications?tab=applied&track_id=<id> for Applied details and the three existing ledger views on their current data source. The new panel uses GET /crm/opened-links with q, application_state, page and page_size.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [ApplicationLedgerTabs](frontend/src/components/ApplicationLedgerTabs.jsx).
2. Register opened in applicationLedgerViews.js. Check shared ApplicationLedgerTabs.jsx before editing it and change it here only if its dynamic rendering needs wiring. Make the bounded change and exercise the example below.
3. Execute OL-45-A below. Record the focused diff and result under OL-45 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-45-A | R5 | Directly load ?tab=opened and keyboard through Applications tabs. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | The parser selects opened and keyboard navigation reaches Opened Links. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-46"></a>
### OL-46 · Select the new results panel when the active URL tab is opened

#### Start here

M4 · R5 · Page · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-44–45. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/Applications.jsx` (existing Applications page).

#### Requirement, prerequisites and scope

Expected outcome is that the tab controls target its labeled panel and ledger-only filters, totals and export controls stay on the three ledger tabs. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Applications and the Dashboard shortcut both use /applications?tab=opened. Keep /applications?tab=applied&track_id=<id> for Applied details and the three existing ledger views on their current data source. The new panel uses GET /crm/opened-links with q, application_state, page and page_size.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing tab/detail routing and application fetch effect.
2. Mount OpenedLinks in Applications.jsx for the opened URL tab. Wire tab/panel labels and keep ledger-only filters, totals and exports within the existing views. Make the bounded change and exercise the example below.
3. Execute OL-46-A below. Record the focused diff and result under OL-46 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-46-A | R5 | Switch All Tracked → Opened Links → Ever Applied and inspect controls and labeling. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | The active panel is labeled. Ledger controls appear on existing views and the opened panel owns its controls. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-47.

<a id="ol-47"></a>
### OL-47 · Bypass the ledger list fetch when entering the opened tab

#### Start here

M4 · R5 · Page · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-46. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/Applications.jsx` (existing Applications page).

#### Requirement, prerequisites and scope

Expected outcome is that direct entry, tab selection and Back request only the active data source. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Applications and the Dashboard shortcut both use /applications?tab=opened. Keep /applications?tab=applied&track_id=<id> for Applied details and the three existing ledger views on their current data source. The new panel uses GET /crm/opened-links with q, application_state, page and page_size.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing tab/detail routing and application fetch effect.
2. Gate Applications’ ledger-list fetch on the active tab before issuing a request. Preserve existing detail handling on ledger tabs and route changes. Make the bounded change and exercise the example below.
3. Execute OL-47-A below. Record the focused diff and result under OL-47 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-47-A | R5 | Observe requests on direct ?tab=opened, tab selection, and browser Back. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Each step requests its active data source. Opened Links causes no ledger list request. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-48.

<a id="ol-48"></a>
### OL-48 · Add a “View opened links” navigation link beside Job Links controls

#### Start here

M4 · R5 · Dashboard · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-47. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/Dashboard.jsx` (existing Job Links controls).

#### Requirement, prerequisites and scope

Expected outcome is that one click lands on the same shareable tab. Work from the isolated worktree or environment. In schedule window 4, compatible work is OL-17, OL-18, OL-19, OL-26, OL-27, OL-28. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Applications and the Dashboard shortcut both use /applications?tab=opened. Keep /applications?tab=applied&track_id=<id> for Applied details and the three existing ledger views on their current data source. The new panel uses GET /crm/opened-links with q, application_state, page and page_size.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow Dashboard opener and [openJobs](frontend/src/api/openJobs.js).
2. Place a View opened links shortcut beside Dashboard Job Links controls. After both slices are reviewable, notify the manager to assemble CP-01 from accepted or reviewable heads. Make the bounded change and exercise the example below.
3. Execute OL-48-A below. Record the focused diff and result under OL-48 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-48-A | R5 | Select the shortcut from Dashboard, then reload the landing URL. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Both actions display the same opened view. Existing dashboard opening actions still run. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-49"></a>
### OL-49 · Initialize the existing draft from optional router state

#### Start here

M5 · R6 and R7 · Form · 1 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** the dispatch SHA and router-state contract are recorded. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/AddApplication.jsx` (existing manual form).

#### Requirement, prerequisites and scope

Expected outcome is that URL/title/company populate when supplied, missing fields and application date remain editable, direct Add Application still opens blank. Work from the isolated worktree or environment. In schedule window 5, compatible work is OL-29, OL-30. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing draft, duplicate review, receipt and save functions.
2. Read optional router state in AddApplication.jsx and initialize URL/title/company from it. Keep fresh direct entry blank and leave submission date and missing fields editable. Make the bounded change and exercise the example below.
3. Execute OL-49-A below. Record the focused diff and result under OL-49 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-49-A | R6 and R7 | Load /applications/new directly, then visit it with U17/title and no company in router state. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Direct form is blank. History entry prefills supplied fields, leaves company and date editable, and writes nothing. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-50, OL-53.

<a id="ol-50"></a>
### OL-50 · Route an unconfirmed, unambiguous entry's “Mark applied” action to the prefilled form

#### Start here

M5 · R6 and R7 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I01, OL-49. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that a live-row or detached-event URL opens review with zero writes. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-51, OL-55, OL-56. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Add Mark applied in OpenedLinks for opened, unambiguous, valid form targets. Navigate through /applications/new with the history draft contract. Use the existing submit review step. Make the bounded change and exercise the example below.
3. Execute OL-50-A below. Record the focused diff and result under OL-50 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-50-A | R6 and R7 | Click Mark applied for live U17 and detached U18 and watch mutation traffic. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Both enter the prefilled review-first flow with zero POST confirmations. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-52, OL-61.

<a id="ol-51"></a>
### OL-51 · Return the ambiguous group’s owned candidate IDs in ascending order as `review_track_ids`

#### Start here

M5 · R6 and R7 · Query · 0.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I01, OL-12, OL-25. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/opened_links.py` (new query module).

#### Requirement, prerequisites and scope

Expected outcome is that zero or one candidate returns an empty list. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-50, OL-52, OL-53, OL-54, OL-57. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [models and ORM conventions](backend/app/models.py), [lifecycle](backend/app/services/lifecycle.py), [identity helper](backend/app/services/job_identity.py) and [ledger query](backend/app/services/row_queries.py).
2. Expose the ascending owned track IDs for multiple candidates and an empty array otherwise. Update the read serializer without changing the base envelope. Make the bounded change and exercise the example below.
3. Execute OL-51-A below. Record the focused diff and result under OL-51 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-51-A | R6 and R7 | Seed owned GH17 candidates 41 and 12 and a foreign candidate 99. Test zero and one match too. Exercise the named service or route with a disposable authenticated fixture. Re-run the relevant tests in the existing opened-history spec. | The ambiguous response returns [12,41]. Other groups return []. 99 is absent. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-56.

<a id="ol-52"></a>
### OL-52 · Route an ambiguous group’s “Review matches” action to the existing form with its review IDs in router state

#### Start here

M5 · R6 and R7 · Panel · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-50 and approved review_track_ids fixture. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/components/OpenedLinks.jsx` (proposed Opened Links panel).

#### Requirement, prerequisites and scope

Expected outcome is that the user lands in review without submitting. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-51, OL-55, OL-56. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [Applications](frontend/src/pages/Applications.jsx) and [openJobs](frontend/src/api/openJobs.js). The panel file is created by OL-32.
2. Add Review matches for needs_review=true. Use the same route/state as OL-50 and supply the returned review IDs. Avoid a write or automatic selection. Make the bounded change and exercise the example below.
3. Execute OL-52-A below. Record the focused diff and result under OL-52 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-52-A | R6 and R7 | Open a mock group with review_track_ids=[12,41]. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Form receives ordered IDs and opening it produces no save request. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-53, OL-61.

<a id="ol-53"></a>
### OL-53 · Render the supplied candidate IDs as review choices in the existing duplicate UI

#### Start here

M5 · R6 and R7 · Form · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-52, OL-49. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/AddApplication.jsx` (existing manual form).

#### Requirement, prerequisites and scope

Expected outcome is that each opens `/applications?tab=all&track_id=<id>` and no candidate is preselected. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-51, OL-55, OL-56. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing draft, duplicate review, receipt and save functions.
2. Render the history ID list in the existing duplicate UI. Link each ID to its All Tracked detail URL and use neutral labels when more detail is unavailable. Make the bounded change and exercise the example below.
3. Execute OL-53-A below. Record the focused diff and result under OL-53 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-53-A | R6 and R7 | Load the draft with [12,41] and choose each link in turn. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | Links target /applications?tab=all&track_id=12 and 41. Neither entry starts selected. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-54.

<a id="ol-54"></a>
### OL-54 · Keep a draft with unresolved review IDs in review mode

#### Start here

M5 · R6 and R7 · Form · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-53. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/AddApplication.jsx` (existing manual form).

#### Requirement, prerequisites and scope

Expected outcome is that the user can inspect existing records and return to refresh the group; the form offers no new submission while ambiguity remains. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-51, OL-55, OL-56. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing draft, duplicate review, receipt and save functions.
2. Gate submission while history review IDs remain unresolved. Present a way back to refresh Opened Links. Re-check server-side on the subsequent fresh attempt. Make the bounded change and exercise the example below.
3. Execute OL-54-A below. Record the focused diff and result under OL-54 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-54-A | R6 and R7 | Try button submission and Enter from the unresolved draft. Return and refresh after resolving duplicates through existing controls. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | No confirmation POST while ambiguous. A refreshed unambiguous group can enter normal review. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-57.

<a id="ol-55"></a>
### OL-55 · Accept an optional `opened_job_key` string in the existing manual request schema and include it in the receipt fingerprint when supplied

#### Start here

M5 · R6 and R7 · Manual service · 0.75 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I01 and agreed confirmation contract. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/manual_applications.py` (existing confirmation service).

#### Requirement, prerequisites and scope

Expected outcome is that a normal manual request retains its previous fingerprint. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-50, OL-52, OL-53, OL-54, OL-57. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [manual HTTP mapping](backend/app/routers/manual_applications.py) and existing owner transaction.
2. Add optional opened_job_key to ManualApplicationIn. Exclude only this field when absent from the existing canonical payload hashing, retaining prior behavior for other values. Make the bounded change and exercise the example below.
3. Execute OL-55-A below. Record the focused diff and result under OL-55 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-55-A | R6 and R7 | Compute a digest for the pre-feature manual payload and the same payload after the change. Repeat with two different supplied keys. Check the read/service contract in the local disposable stack. Run `python -m pytest tests/test_manual_applications.py tests/test_opened_links.py -q` in `backend/`. OL-59–60 provide permanent regression evidence. | Absent key gives the original digest. Each supplied key affects the digest. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-56.

<a id="ol-56"></a>
### OL-56 · Recheck a supplied group key under the existing confirmation transaction after receipt replay and before mutation

#### Start here

M5 · R6 and R7 · Manual service · 2 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-51, OL-55, D1. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/app/services/manual_applications.py` (existing confirmation service).

#### Requirement, prerequisites and scope

Expected outcome is that a missing group, changed URL identity, existing confirmation or multiple candidates returns a review conflict with no write. Reuse existing 409 detail/matches format and owner lock. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-50, OL-52, OL-53, OL-54, OL-57. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [manual HTTP mapping](backend/app/routers/manual_applications.py) and existing owner transaction.
2. In record_manual_application, revalidate the owned group and posted URL under the existing owner transaction after successful receipt replay and before application mutation. Reuse shared lookup, existing rollback and safe 409 detail/matches. Check other application writers for consistent locking or equivalent protection before accepting concurrency evidence. Make the bounded change and exercise the example below.
3. Execute OL-56-A below. Record the focused diff and result under OL-56 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-56-A | R6 and R7 | Try missing key target, changed URL identity, now-confirmed group and a new duplicate. Then run a valid history submission and a same-key replay. Check the read/service contract in the local disposable stack. Run `python -m pytest tests/test_manual_applications.py tests/test_opened_links.py -q` in `backend/`. OL-59–60 provide permanent regression evidence. | Each stale case gets 409 with rolled-back state. Valid confirmation persists once. Replay returns before stale revalidation. | Focused local observation plus SHA, Intern A |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-59, OL-61.

<a id="ol-57"></a>
### OL-57 · Include the draft’s `opened_job_key` when confirming from history

#### Start here

M5 · R6 and R7 · Form · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-54 and approved optional request field. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/AddApplication.jsx` (existing manual form).

#### Requirement, prerequisites and scope

Expected outcome is that the server can detect a stale selection and the existing conflict UI displays its response. Work from the isolated worktree or environment. In schedule window 6, compatible work is OL-51, OL-55, OL-56. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing draft, duplicate review, receipt and save functions.
2. Send opened_job_key only for a history draft in the existing confirmation payload. Keep the same idempotency key on retry. Use the existing 409 handler with an actionable route back to refresh. Make the bounded change and exercise the example below.
3. Execute OL-57-A below. Record the focused diff and result under OL-57 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-57-A | R6 and R7 | Intercept the payload and return a stale 409 with an empty matches list. Repeat from the form opened directly. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | History request contains the key and shows a review conflict. Direct request omits the new field. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-58.

<a id="ol-58"></a>
### OL-58 · Add a return link to Opened Links on the existing save receipt for a history-originated draft

#### Start here

M5 · R6 and R7 · Form · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-57. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/src/pages/AddApplication.jsx` (existing manual form).

#### Requirement, prerequisites and scope

Expected outcome is that after returning, the refetched entry is Applied. Work from the isolated worktree or environment. In schedule window 7, compatible work is OL-59, OL-60. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow existing draft, duplicate review, receipt and save functions.
2. Add Return to Opened Links to the saved receipt only when it came from history. Enter the canonical URL so the panel loads fresh data. Make the bounded change and exercise the example below.
3. Execute OL-58-A below. Record the focused diff and result under OL-58 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-58-A | R6 and R7 | Save from history and follow the link. Save from a normal direct draft separately. Use the synthetic fixture and DevTools Network in the real local route when available. For confirmation before the combined draft, mock the agreed response or form input. Run `npm run build`. | History lands back on the same Applied group. Direct receipts retain the existing flow. | Focused local observation plus SHA, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-73.

<a id="ol-59"></a>
### OL-59 · Replay a history confirmation after the job advances to Interview

#### Start here

M5 · R6 and R7 · Backend test · 1 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-30, OL-56. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that the original submission date and stage survive and no second track is created. Work from the isolated worktree or environment. In schedule window 7, compatible work is OL-58, OL-61, OL-62. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Exercise receipt replay using the same payload and idempotency key after advancing the track through the normal stage flow. Check actual persisted state independently of receipt contents. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-59-A below. Record the focused diff and result under OL-59 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-59-A | R6 and R7 | Confirm U17 with a past date, advance to Interview, replay the same request. `python -m pytest tests/test_opened_links.py -k ol_59 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | Original application ID and date remain, persisted stage is Interview and no duplicate track is created. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-60.

<a id="ol-60"></a>
### OL-60 · Introduce a competing track after loading a history draft and before saving it

#### Start here

M5 · R6 and R7 · Backend test · 1.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-59. Use the base SHA recorded at claim time and include any required predecessor revisions. From `backend/`, run `git status --short` and open `backend/tests/test_opened_links.py` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that confirmation returns 409 and leaves both tracks unchanged. Work from the isolated worktree or environment. In schedule window 7, compatible work is OL-58, OL-61, OL-62. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in backend/, edit the named path or fixture owned here. Follow [ledger fixture patterns](backend/tests/test_application_ledger_phase1.py) and [conftest.py](backend/tests/conftest.py).
2. Add history revalidation test cases for competing candidates and malformed, mismatched or stale group selection. Use independent before/after snapshots of tracks, lifecycle and receipts. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-60-A below. Record the focused diff and result under OL-60 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-60-A | R6 and R7 | Load GH17 with one unconfirmed match, insert a second owned variant, send the old draft, then test changed URL, missing group and already confirmed cases. `python -m pytest tests/test_opened_links.py -k ol_60 -q` from `backend/` with a disposable DB. Name the scenario to match this selector. | 409 for stale/competing selections, no application mutation or new event/receipt. Any invalid field shape follows existing validation. | Focused test log or CI artifact, Intern A |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-61"></a>
### OL-61 · Confirm a visited job from a live row through the normal UI

#### Start here

M5 · R6 and R7 · Browser test · 2 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-50, OL-52–54, OL-56–58 reviewable on combined draft. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that the same job remains in Opened Links as Applied and is in Ever Applied. Work from the isolated worktree or environment. In schedule window 7, compatible work is OL-59, OL-60. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Create opened-links.spec.ts and own fixtures for unique test accounts, controlled popup destinations and live/detached seeded history. Assemble a pre-acceptance combined build via the manager so the spec can run before this ticket closes. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-61-A below. Record the focused diff and result under OL-61 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-61-A | R6 and R7 | Open live U17 via Dashboard, enter Opened Links, select Mark applied, fill a past date, review, confirm and follow the return link. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-61"` from `frontend/`. Include OL-61 in the scenario name. | Same key is Applied and links to its owned record. Ever Applied contains it. No submission request occurs before confirmation. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-62, OL-63.

<a id="ol-62"></a>
### OL-62 · Confirm from a detached event with missing metadata

#### Start here

M5 · R6 and R7 · Browser test · 1 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-61. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that the user supplies missing fields and actual submission date before saving and can reopen the resulting application. Work from the isolated worktree or environment. In schedule window 7, compatible work is OL-59, OL-60. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Use /applications/new with router state {openedLink:{job_key,url,title,company,review_track_ids}} and existing editable form fields. On explicit confirmation send confirmed:true, user-entered applied_at and optional opened_job_key with the existing Idempotency-Key. Resolve ownership and full URL identity after receipt replay and within the confirmation transaction. Stale or ambiguous cases return the existing owner-safe 409 review shape. An ambiguous draft has no submit action while unresolved. Success returns to /applications?tab=opened. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Add a detached-history journey using the owned retained-event fixture and the normal form. Seed via existing setup/API where possible and prepare the missing-metadata fixture locally in the OL-61 harness if needed. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-62-A below. Record the focused diff and result under OL-62 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-62-A | R6 and R7 | Start with detached U18 at T1 with missing labels. Fill title, company and a past date, review and save, then open the application details. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-62"` from `frontend/`. Include OL-62 in the scenario name. | The same history group becomes Applied. First opened remains T1 and submission time matches the user input. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect router state or request payload, receipt key and the transaction result. Never retry a changed payload under the same key. Use fixture work if the live path is blocked. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-73.

<a id="ol-63"></a>
### OL-63 · Exercise successful Job Links opens with a parameterized journey for one row, selected rows, Top 5 and Top 10

#### Start here

M6 · R5 and R7 · Browser test · 1.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-61–62. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that every navigated and recorded URL appears on the next history load. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Parameterize Dashboard entry points and use synthetic intercepted destination URLs. Seed enough fresh valid distinct rows for Top 10 and separate fixtures per case. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-63-A below. Record the focused diff and result under OL-63 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-63-A | R5 and R7 | Open one row, selected rows, Top 5 and Top 10. Read history after each. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-63"` from `frontend/`. Include OL-63 in the scenario name. | Each successfully navigated and persisted URL appears once. The number of new groups equals recorded valid opens. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-64.

<a id="ol-64"></a>
### OL-64 · Simulate a blocked popup

#### Start here

M6 · R5 and R7 · Browser test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-63. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that Dashboard explains the block and the blocked candidate has no visit. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Start with a fresh valid row. Simulate window.open returning null at the intended popup and observe pending visit calls. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-64-A below. Record the focused diff and result under OL-64 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-64-A | R5 and R7 | Attempt opening with the popup blocked and load fresh history. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-64"` from `frontend/`. Include OL-64 in the scenario name. | Dashboard reports the block, no visit writes for that row and no history item for it. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-65.

<a id="ol-65"></a>
### OL-65 · Simulate a rejected click POST before persistence

#### Start here

M6 · R5 and R7 · Browser test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-64. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that Dashboard reports an unsaved visit and the fresh history omits it. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Intercept POST /rows/:id/click and fail it before persistence. Keep the allowed popup navigable. Restore the route after the current test. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-65-A below. Record the focused diff and result under OL-65 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-65-A | R5 and R7 | Open U17 and load Opened Links via the normal Tab. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-65"` from `frontend/`. Include OL-65 in the scenario name. | Dashboard explains that the visit was unsaved. The attempted URL is absent from fresh history. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-66.

<a id="ol-66"></a>
### OL-66 · Exercise an invalid job URL

#### Start here

M6 · R5 and R7 · Browser test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-65. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that it gets no visit write or clickable history link. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Use an invalid URL supported by a safe synthetic fixture, and independently stub a historical invalid URL to test rendering. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-66-A below. Record the focused diff and result under OL-66 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-66-A | R5 and R7 | Attempt Job Links open on the invalid row. Open history with the stubbed old invalid evidence. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-66"` from `frontend/`. Include OL-66 in the scenario name. | No attempted visit write. The historical invalid display is plain text. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-67.

<a id="ol-67"></a>
### OL-67 · Sign into a second browser context as the same user after a reimport and reopen

#### Start here

M6 · R5 and R7 · Browser test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-66. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that one entry has the original first-open time after reload. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Use Playwright’s new browser context as the same account with separate cookie storage. Reimport and reopen the same posting using a tracking-parameter variant and reload. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-67-A below. Record the focused diff and result under OL-67 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-67-A | R5 and R7 | Record GH17 once, save its first time, reimport a tracking variant, sign in from the second context and check the list after reopen. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-67"` from `frontend/`. Include OL-67 in the scenario name. | One stable key and the original first-open time remain after reload. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-68.

<a id="ol-68"></a>
### OL-68 · Fail the first list GET then allow Retry

#### Start here

M6 · R5 and R7 · Browser test · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-67. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that the error is distinguishable from both empty states and the list recovers. Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-79. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Intercept the first Opened Links GET to return an error once, then forward Retry to the real candidate. Cover an actually empty account and an actual filtered miss too. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-68-A below. Record the focused diff and result under OL-68 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-68-A | R5 and R7 | Load a seeded account with one deliberate failure, click Retry, then repeat with empty and filter-miss fixtures. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-68"` from `frontend/`. Include OL-68 in the scenario name. | Retry recovers the item. Failure and the two successful empty states have distinguishable UI. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-69.

<a id="ol-69"></a>
### OL-69 · Exercise focus refresh on the already-open panel

#### Start here

M6 · R5 and R7 · Browser test · 0.75 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-68. Use the base SHA recorded at claim time and include any required predecessor revisions. From `frontend/`, run `git status --short` and open `frontend/tests/opened-links.spec.ts` (new opened-history spec).

#### Requirement, prerequisites and scope

Expected outcome is that a visit recorded elsewhere appears without changing tabs inside Applications. Work from the isolated worktree or environment. In schedule window 9, compatible work is OL-73. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Exercise Dashboard’s real Job Links (one, selected, Top 5 or Top 10) and Applications → Opened Links. Clicks persist through POST /rows/{row_id}/click. A fresh history request reflects the successful write, and failed or blocked navigation never creates a new visit entry. Browser fixtures use synthetic accounts and disposable data. Use separate contexts for multiple sessions.

#### Step-by-step procedure

1. Intern B, in frontend/, edit the named path or fixture owned here. Follow [manual applications browser spec](frontend/tests/manual-applications.spec.ts) and [ledger navigation spec](frontend/tests/application-ledger-phase2.spec.ts).
2. Open the Applications panel, record another visit in a second tab capped to separate test data, then trigger focus on the original page. Observe current query and updated table. Add the named scenario and its input fixture, then execute the focused check.
3. Execute OL-69-A below. Record the focused diff and result under OL-69 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-69-A | R5 and R7 | Keep the opened tab unchanged and make a new valid visit in the second page. Return focus. `npx playwright test tests/opened-links.spec.ts --project=chromium -g "OL-69"` from `frontend/`. Include OL-69 in the scenario name. | Expected result appears without changing Applications tab, and the current filter/page is reused. | Focused test log or CI artifact, Intern B |

#### Failure handling and completion handoff

Inspect the active URL and local network/fixture first. Verify the candidate and local isolation before resetting any data. The backend lane can continue when disjoint. **Done when** The named case is present, the focused run passes and the reviewer accepts the fixture and evidence. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-70"></a>
### OL-70 · Run the opened-history backend suite on disposable SQLite

#### Start here

M6 · R7 and R8 · Release verification · 0.75 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I02. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that record command, revision and passing count. Work from the isolated worktree or environment. In schedule window 10, compatible work is OL-74, OL-75. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A, in backend/, read the check inputs and collect results. Follow existing release gate.
2. Pin the combined feature revision and run the prepared opened-history backend suite with SQLite according to the documented fixture path. Run the prepared check and capture the named observations.
3. Execute OL-70-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-70-A | R7 and R8 | Run the full tests/test_opened_links.py using disposable SQLite and record counts and workflow/source SHA. DATABASE_URL=sqlite:///:memory: TEST_AUTH=true ENVIRONMENT=test python -m pytest tests/test_opened_links.py -q | Passing tests include history read and confirmation failures. No required check is skipped. | pytest summary and SQLite workflow, Intern A |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-71, OL-76.

<a id="ol-71"></a>
### OL-71 · Run the same suite on disposable PostgreSQL

#### Start here

M6 · R7 and R8 · Release verification · 0.75 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-70. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that record matching expectations and passing count. Work from the isolated worktree or environment. In schedule window 10, compatible work is OL-74, OL-75. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A, in backend/, read the check inputs and collect results. Follow existing release gate.
2. Use Postgres 16 and the same test contract as OL-70. Use separate disposable regular and schema targets, with CI migration and schema evidence. Run the prepared check and capture the named observations.
3. Execute OL-71-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-71-A | R7 and R8 | Run the opened-links backend suite and collect the PostgreSQL workflow evidence. python -m pytest tests/test_opened_links.py -q | Same functional expectations pass. Record migration and fixture evidence for the exact revision. | pytest summary, PostgreSQL workflow and migration evidence, Intern A |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-72.

<a id="ol-72"></a>
### OL-72 · Measure the read at a realistic approved or synthetic account size on both engines

#### Start here

M6 · R7 and R8 · Release verification · 1.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-71, OL-79, D2. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that record distinct groups, input sizes, query count, latency, peak memory and query plans. Compare against the existing service budget or have the maintainer set one before accepting results. Work from the isolated worktree or environment. In schedule window 10, compatible work is OL-74, OL-75. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A, in repo root, read the check inputs and collect results. Follow existing release gate.
2. Run the prepared OL-79 load fixture for both engines at the approved volumes, with local projected reads and synthetic owner scope. Capture representative plans separately. Run the prepared check and capture the named observations.
3. Execute OL-72-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-72-A | R7 and R8 | Run agreed cold/warm repetitions with engine and row/event/track counts held fixed. Capture query count, latency, peak memory, distinct groups and plans. Use OL-79’s measured commands for both engines at the D2 parameters | All required measurements and plans are recorded against the approved limits. A failing budget is a release hold. | timing, memory, count and sanitized plans, Intern A |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-78.

<a id="ol-73"></a>
### OL-73 · Document the shipped eligibility and recovery rules beside ledger history

#### Start here

M6 · R7 and R8 · Guide · 0.75 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-58, OL-62 and frozen eligibility contract. Use the base SHA recorded at claim time and include any required predecessor revisions. From the repository root, run `git status --short` and open `docs/JOBGRID_BUILD_GUIDE.md` (existing support guide).

#### Requirement, prerequisites and scope

Expected outcome is that support can explain a missing deleted row, an unknown date and the difference between Saved, Opened and Applied. Work from the isolated worktree or environment. In schedule window 9, compatible work is OL-69. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A, in repo root, edit the named path or fixture owned here. Follow the existing ledger-history guidance.
2. Add a support note beside ledger history in the existing JobGrid build guide. Link the PRD and explain active/archived eligibility and detached evidence. Make the bounded change and exercise the example below.
3. Execute OL-73-A below. Record the focused diff and result under OL-73 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-73-A | R7 and R8 | Read the support text for a deleted row without an event, an undated clicked row and Saved vs Applied without a visit. Inspect the existing support section and run `git diff --check`. | Each example predicts the shipped behavior and clearly identifies the recovery boundary. | Reviewed support text and diff check, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-74"></a>
### OL-74 · Run `npm run build` from `frontend/` for the candidate revision

#### Start here

M6 · R7 and R8 · Release verification · 0.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I02. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that attach the successful production build result. Work from the isolated worktree or environment. In schedule window 10, compatible work is OL-70, OL-71, OL-72. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern B, in frontend/, read the check inputs and collect results. Follow existing release gate.
2. Run the production Vite build on the combined candidate using CI’s /api configuration and disabled development login. Run the prepared check and capture the named observations.
3. Execute OL-74-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-74-A | R7 and R8 | From frontend use the CI Node version, npm ci and npm run build with production build variables. VITE_API_URL=/api VITE_ENABLE_DEV_LOGIN=false npm run build | Build exits 0 and outputs dist. Record candidate SHA and tool versions. | build log with candidate SHA, Intern B |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-75.

<a id="ol-75"></a>
### OL-75 · Run the existing Playwright CI suite with the opened-links spec included

#### Start here

M6 · R7 and R8 · Release verification · 1.5 illustrative units. Intern B owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-74. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that attach passing results for the opened flow and existing Applications journeys. Work from the isolated worktree or environment. In schedule window 10, compatible work is OL-70, OL-71, OL-72. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern B, in frontend/, read the check inputs and collect results. Follow existing release gate.
2. Use the repository’s complete Playwright CI invocation with opened-links.spec.ts included. Use the migrated local/CI PostgreSQL workstream and retain reports. Run the prepared check and capture the named observations.
3. Execute OL-75-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-75-A | R7 and R8 | Run the full existing workflow and ensure the opened spec, existing ledger journeys and auth setup ran. npx playwright test --project=chromium | All required scenarios pass and reports identify the candidate and runtime. A skipped required opened-links case blocks release. | complete CI suite report and opened spec collection, Intern B |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-76, OL-78.

<a id="ol-76"></a>
### OL-76 · Reconcile an approved, stable dataset independently of the endpoint. Enumerate expected owner/identity groups from raw evidence and compare keys with every API page

#### Start here

M6 · R8 · Release verification · 1.25 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-70–72, OL-75, OL-79, D3. Use the base SHA recorded at claim time and include any required predecessor revisions. Run `git rev-parse HEAD` and match it to the release candidate.

#### Requirement, prerequisites and scope

Expected outcome is that zero missing, extra or repeated keys. Record total, known-date, unknown-date, detached-source and duplicate-evidence group counts. Known plus unknown must equal total; detached and duplicate counts may overlap. Work from the isolated worktree or environment. In schedule window 11, compatible work is OL-78. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A, in repo root, read the check inputs and collect results. Follow existing release gate.
2. Use the independently prepared inventory procedure from OL-79 and approved stable evidence. Compare expected keys to each authenticated API page at the same snapshot or quiet window. Run the prepared check and capture the named observations.
3. Execute OL-76-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-76-A | R8 | Record total, known, unknown, detached and duplicate counts. Check exact expected/actual set equality and no API repetition. Run the approved independent inventory and enumerate all API pages for the same account/snapshot | Zero missing, extra or repeated keys. Known + unknown equals total. Detached and duplicate may overlap. | aggregate reconciliation report, Intern A |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-77.

<a id="ol-77"></a>
### OL-77 · Smoke-test the authorized hosted candidate on the same revision

#### Start here

M6 · R8 · Release verification · 1 illustrative units. Intern A with operator owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-76, OL-78, D4. Use the base SHA recorded at claim time and include any required predecessor revisions. Open the operator receipt and match the effective API and database to the approved target.

#### Requirement, prerequisites and scope

Expected outcome is that a recorded Job Links open is visible on the next load and confirming it preserves both views. Record the environment, revision and aggregate results. Work from the isolated worktree or environment. In schedule window 12, compatible work is the hosted slot is reserved with the operator. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern A with operator, in authorized hosted test environment, read the check inputs and collect results. Follow existing release gate.
2. Verify the authorized hosted candidate’s backend target, deployed source revisions, DB isolation, test account and approval first. Exercise the complete normal flow. Run the prepared check and capture the named observations.
3. Execute OL-77-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-77-A | R8 | From Dashboard record a synthetic URL, load Opened Links and submit with the existing review and date controls, then verify Ever Applied. Verify source revisions and effective API origin, then run the two-view smoke journey | The next history load contains the visit and confirmation preserves both views. Record sanitized counts and both revisions. | aggregate hosted smoke report, Intern A with operator |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. The manager checks the next schedule release event.

<a id="ol-78"></a>
### OL-78 · Rehearse rollback on an authorized test instance

#### Start here

M6 · R8 · Release verification · 1 illustrative units. Intern B with operator owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-72, OL-75, D4. Use the base SHA recorded at claim time and include any required predecessor revisions. Open the operator receipt and match the effective API and database to the approved target.

#### Requirement, prerequisites and scope

Expected outcome is that revert the UI first, then the additive read/API changes; verify the original ledger and stored visit/submission counts still match. Keep all historical records. Work from the isolated worktree or environment. In schedule window 11, compatible work is OL-76. Use the prepared commands and artifacts with the authorized test resources.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue.

#### Step-by-step procedure

1. Intern B with operator, in authorized rollback test environment, read the check inputs and collect results. Follow existing release gate.
2. On a separate authorized test instance capture the original ledger and count baselines. Rehearse rollback with UI before additive backend and wait for caller compatibility. Run the prepared check and capture the named observations.
3. Execute OL-78-A below. Leave the result with the release reviewer.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-78-A | R8 | After successful synthetic confirmation, roll back UI, verify existing ledger, then roll back backend and recount. Verify target isolation and capture counts before rolling back the UI then the API | Prior ledger works and stored visit/submission counts match the pre-rollback baseline throughout. No historical rows are deleted. | rollback test report with before/after counts and source revisions, Intern B with operator |

#### Failure handling and completion handoff

Check candidate revision, authorization, environment isolation and complete output. Pause any affected release gate and route failures to the maintainer or operator. **Done when** The check matches the expected observation on the pinned candidate and the reviewer accepts the recorded evidence. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-77.

<a id="ol-79"></a>
### OL-79 · Prepare synthetic load and independent reconciliation tools

#### Start here

M6 · R8 · Harness · 2.5 illustrative units. Intern A owns the next action. The assigned reviewer accepts the result.

**Ready when** OL-I01 and frozen read/grouping contract. Use the base SHA recorded at claim time and include any required predecessor revisions. From the repository root, run `git status --short` and open `scripts/opened_links_acceptance.py` (proposed synthetic seed and independent inventory tool).

#### Requirement, prerequisites and scope

Expected outcome is that the hand-counted fixture and measured commands can be repeated Work from the isolated worktree or environment. In schedule window 8, compatible work is OL-63, OL-64, OL-65, OL-66, OL-67, OL-68. This ticket owns the named change and uses only local or CI test data.

#### How this connects to the system

Pin the candidate SHA and environment before executing. Use synthetic data for routine checks and process any owner-approved history only inside its authorized environment. Report sanitized aggregates and no job URLs, metadata, credentials or query text. Track any release hold in the feature issue. Fixture shorthand here uses U17/18/19 = https://example.org/jobs/17, /18, /19; GH17/18 = https://boards.greenhouse.io/example/jobs/17, /18; T1 = 2026-12-01T12:00:00Z and T2 = 2026-12-02T12:00:00Z.

#### Step-by-step procedure

1. Intern A, in repo root, edit the named path or fixture owned here. Follow [smoke script conventions](scripts/smoke_jobgrid.py), [models](backend/app/models.py) and CI fixture guards.
2. Prepare synthetic load and independent reconciliation fixtures and a runbook. Keep read-only expected inventory independent of opened_links.py. Assign one owner for reproducible fixtures and commands. Include a tiny manually enumerated cross-check and private output handling. Make the bounded change and exercise the example below.
3. Execute OL-79-A below. Record the focused diff and result under OL-79 and send it to review.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-79-A | R8 | Use U17 repeated in two imports with T1/T2, U18 detached at T1, U19 undated, and one excluded track-only URL. Run `python scripts/opened_links_acceptance.py --help` and the local tiny fixture examples that this ticket documents. | Independent expected counts are total 3, known 2, unknown 1, detached 1 and duplicate 1. Publish exact local commands, assigned fixture/database paths and aggregate-only output. | Sanitized count report and runnable commands, Intern A |

#### Failure handling and completion handoff

Inspect the test fixture, authenticated account, expected query and owning layer before opening a correction. The UI fixture lane can continue independently. **Done when** The bounded diff and observed expected result are recorded and the reviewer accepts the slice. The feature issue records actual result, candidate, status and next owner. Review acceptance releases the remaining dependency for OL-72, OL-76.

<a id="ol-i01"></a>
### OL-I01 · Verify read and browse across the API and UI

#### Start here

M4 · R1–R5 and R7 · Verification only · 1 unit. Reviewer owns the check. Manager assembles one disposable candidate from reviewed OL-01–48 using the compatible query, API and UI commits. OL-49 and later form changes stay on their separate slice for this check. Open the candidate manifest, run `git rev-parse HEAD` and record the SHA, database, fixture account IDs and evidence destination.

#### Requirement, prerequisites and scope

OL-01–48 must be accepted for this candidate. Both interns finish any required wiring in their build tickets before this check. Use reviewed pytest data and a fresh local account with synthetic CSV rows. The manager can keep independent fixture-based form work available during review.

#### How this connects to the system

A Dashboard click persists a first visit. The CRM GET groups and orders owner records and the Applications panel loads them at `?tab=opened`. Same URL from another account has no effect. A failed GET presents Retry while an empty result presents the appropriate empty message.

#### Step-by-step procedure

1. Reviewer starts the candidate against isolated SQLite, verifies `/health` and the browser’s actual request target, then runs the prepared backend suite.
2. Reviewer seeds one live U17 visit and one detached U18 event at T1 using the prepared fixtures. Open Dashboard → View opened links. Observe read response and view, then switch tab and use Back.
3. Reviewer attempts a failed list read using existing browser interception or a temporary local network stub, restores the path and selects Retry. Check counts and existing Ever Applied behavior.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-I01-A | R1–R4 and R7 | From backend run `DATABASE_URL=sqlite:///:memory: ENVIRONMENT=test TEST_AUTH=true python -m pytest tests/test_opened_links.py -q` on the read candidate. | Prepared evidence, identity, tenant, pagination and read-only cases pass. | Candidate SHA and suite result, reviewer |
| OL-I01-B | R1, R3–R5 | Open a new synthetic Job Links row, use the shortcut, group a repeated import, then search and filter with a detached visit also present. | Fresh view shows one row per posting, retained time/metadata where present, and correct filtered total and tab state. | Sanitized observations and candidate SHA, reviewer |
| OL-I01-C | R4, R5 and R7 | Fail the first list read and retry. Check independent anonymous and second-account sessions using the prepared cases. | Recoverable error, signed-out 401, no foreign items and no ledger change after opening. | Error/retry and isolation results, reviewer |

#### Failure handling and completion handoff

If a route or fixture is missing, mark BLOCKED and return it to the manager. If a result differs, record the reproducer, assign a corrective ticket to the responsible query, API or UI owner and rerun on a corrected SHA. Tear down the disposable app and DB. Record PASS only after all three checks agree on one candidate. Released work includes live confirmation integration and OL-79.

<a id="ol-i02"></a>
### OL-I02 · Verify the complete feature before release checks

#### Start here

M6 · R5–R8 · Verification only · 1 unit. Reviewer pin-checks the manifest produced by the manager from accepted OL-49–69, OL-73 and OL-79 plus the read/browse set. Provider, UI, browser fixtures and support note must all exist in the candidate. The manager assembled an earlier draft for browser test authoring and now records the complete SHA.

#### Requirement, prerequisites and scope

OL-I01 has passed. Both known visit sources feed the same real confirmation flow, and the existing application detail opens correctly. Run against an isolated migrated PostgreSQL browser/test stack with prepared tests and distinct cookies. Separate the backend pytest DB from the live browser DB.

#### How this connects to the system

Browser flow hands the history job key and optional labels to Add Application. The normal confirmation request and receipt create one dated entry, and fresh Opened Links and Ever Applied both resolve it. During a competing write, the server refuses stale selection and rolls back changes. Replaying a receipt returns the saved outcome.

#### Step-by-step procedure

1. Reviewer opens the test matrix and checks that both live and detached fixtures, failure-path cases and reconciliation dry run have focused evidence.
2. Run the selected backend replay/stale tests and the prepared browser spec on the same candidate.
3. Compare the actual cross-layer journeys and failure results with the matrix, then record acceptance or linked corrective work.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-I02-A | R6 | From backend run `python -m pytest tests/test_opened_links.py -k "ol_59 or ol_60" -q` on its disposable DB. | Replay retains persisted date and stage. Competing/stale cases return 409 with no new write. | Backend result, reviewer |
| OL-I02-B | R5–R7 | From frontend run `npx playwright test tests/opened-links.spec.ts --project=chromium` with the prepared browser fixture. | Live and detached confirmation, all Dashboard modes, failure handling, fresh loads and focus refresh pass. | Browser report, reviewer |
| OL-I02-C | R8 | Inspect OL-73 support note and OL-79 dry-run receipt on this candidate. | The document predicts eligibility/unknown dates, and the hand-counted independent fixture has expected counts 3/2/1/1/1. | Candidate evidence review, reviewer |

#### Failure handling and completion handoff

If required inputs or candidate commits are missing, mark BLOCKED. For unexpected saves or results, open a corrective ticket with candidate, case and synthetic reproducer. The implementation owner fixes the relevant slice and the manager assembles a corrected revision for the rerun. Clean up the assigned test stack. All three checks passing releases OL-70–72 and OL-74–75.

<a id="ol-i03"></a>
### OL-I03 · Accept release evidence on the pinned candidate

#### Start here

M6 · R1–R8 · Verification only · 0.5 units. Reviewer opens the release evidence with the manager’s exact combined tree SHA, the operator’s hosted frontend and backend revisions and the rollback target revisions.

#### Requirement, prerequisites and scope

OL-I02 has passed. OL-70–78 have reviewed evidence, with D2/D3/D4 recorded. Inspect the prepared artifacts and perform verification only. A missing required result blocks release even when other checks pass.

#### How this connects to the system

The combined candidate is the complete release behavior. Release promotion deploys the additive backend before the UI, with a new smoke on the actual deployed revisions. The prior ledger and visit/submission data survive the rollback order.

#### Step-by-step procedure

1. Reviewer maps each backend engine, browser build and CI report to the same feature candidate. Confirm authorization and revision linkage for hosted and rollback targets.
2. Compare aggregate expected vs API history counts and review resource limits, rolled-back state and outcomes at the real UI entry point.
3. Record approval or hold and hand the signed result to the owner and operator. Production promotion follows the release order below after owner authorization.

#### Testing and expected results

| Case | Requirement | Input and action | Expected | Evidence and role |
| --- | --- | --- | --- | --- |
| OL-I03-A | R7, R8 | Review OL-70–75, exact SHA, both engines, approved read thresholds, CI build and complete browser report. | Both database checks and required browser cases pass, no required skips, and read cost is within budget. | Workflow/run IDs and measurement receipt, reviewer |
| OL-I03-B | R1, R2, R8 | Review OL-76 under the approved read scope and stable cutoff. | Zero missing/extra/repeated groups. Known plus unknown equals total. Detached and duplicate counts are reported. | Aggregate report, reviewer |
| OL-I03-C | R6–R8 | Review operator and OL-77/78 evidence for authorized hosted smoke and separate rollback test. | Both views agree after confirmation. UI-first rollback is demonstrated and stored counts remain stable. | Sanitized hosted/rollback receipts, reviewer |

#### Failure handling and completion handoff

Hold release for missing evidence, cross-owner results, incorrect grouping/date, unsafe confirmation, unexplained reconciliation difference or read budget failure. Send a corrective ticket to the owner of the failing layer and rerun the affected checks and OL-I03 on the corrected candidate. Owner receives the signed check and operator performs the authorized promotion. Clean up only dedicated test resources after retaining aggregate evidence.

## 8. Appendices

### Shared contract change checklist

1. Document the change with a concrete fixture, ownership and expected output, including invalid and stale inputs.
2. Update the provider, consumer fixture and relevant ticket copies together. Get a maintainer decision before dispatch if the change affects user behavior.
3. Check that the existing ordinary manual flow still accepts older clients and stored receipt fingerprints.
4. Rerun the affected menu/list/confirmation and regression gates on the exact candidate.

### Release and rollback procedure

1. Test the combined candidate away from production. On a hosted candidate, verify routing explicitly before exercising writes. If several changes use the repository’s optional `dev` branch, start it from main, enable the same checks for PRs and pushes, point hosting at isolated staging and promote through a reviewed dev-to-main PR. Bring production hotfixes back to dev promptly. The default is an Opened Links feature branch.
2. Use two reviewed production PRs. First merge the additive read API and confirmation safeguards, including backend tests, against current main. Verify the deployed backend SHA, readiness and authenticated list read with an authorized test account. Confirm that ordinary Add Application and the existing UI continue to work.
3. Rebase or update the frontend branch from main, rerun required checks and merge the Opened Links tab, form wiring and Dashboard shortcut. Verify the deployed frontend SHA and smoke-test Opened Links and Ever Applied. Track list error rate and latency using existing request metrics.
4. If rollout fails, roll back the UI first. Roll back the additive backend after callers are compatible. Preserve visit and submission records. Capture deployment revisions and aggregate receipts before declaring rollout complete.

### Final reviewer checklist

- [ ] One posting groups multiple imports and retained events, with correct earliest known or unknown date.
- [ ] Owner boundaries hold in evidence, metadata, track matching, error responses and reconciliation.
- [ ] GET is read-only. Ledger membership, counts and exports still follow the original confirmation rule.
- [ ] All Dashboard paths, error recovery, time zone display, live/detached confirmation, duplicate/stale handling and replay have observed evidence.
- [ ] Both databases, browser CI, read budget, reconciliation, hosted smoke and rollback have acceptable revision-specific results.
- [ ] Support guide matches shipped behavior. The owner has a release decision and the operator has the authorized deployment order.

