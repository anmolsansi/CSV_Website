# JobGrid PRD — Job Links history in Applications

**Status** · Draft for review  
**Prepared** · December 2, 2026  
**Baseline** · Local `main` at `517c429`  
**Related** · [Application Ledger 2.0 PRD](PRD_APPLICATION_LEDGER_V2.md)

## Problem and outcome

When a job seeker opens a link from Job Links, JobGrid records the visit, but the job can be missing from Applications unless the user separately tracks it or marks it applied. The user wants a single place in Applications to revisit every job they have opened, including links they opened before this feature exists, and to see which of those jobs they have applied to.

Add **Opened Links** inside Applications. It lists all recoverable Job Links visits for the signed-in account, across CSVs and dates, and includes links with confirmed applications. **Ever Applied** continues to answer which submissions the user confirmed, including jobs whose current stage is Interview, Rejected, or Offer.

## Verified current behavior

| Area | Local implementation |
| --- | --- |
| Job Links opening | Individual, selected, and Top 5/10 opening actions use the dashboard's batch flow. It records visits for tabs that were navigated. [Dashboard](../frontend/src/pages/Dashboard.jsx#L539) · [openJobs](../frontend/src/api/openJobs.js#L25) |
| Visit storage | `POST /rows/{row_id}/click` marks the owner's row clicked and records a `first_visited` lifecycle event on its first open. The event stores the URL even if its CSV row reference is later detached. Legacy rows may have click evidence with no event or known date. [Click endpoint](../backend/app/routers/rows.py#L374) · [Lifecycle service](../backend/app/services/lifecycle.py#L363) · [Legacy scan](../backend/app/services/lifecycle.py#L720) · [Event model](../backend/app/models.py#L1039) |
| Applications | The existing views are Ever Applied, All Tracked, and Follow-ups Due. The list query starts from `JobTrack`, so even its opened filter cannot surface a visit without a track. [View definitions](../frontend/src/utils/applicationLedgerViews.js#L1) · [Applications list endpoint](../backend/app/routers/crm.py#L466) · [Application query](../backend/app/services/row_queries.py#L272) |
| Separate CSV Links tool | The generic CSV Links workspace stores its history in the current browser tab's session storage. Job Links refers here to the account-backed dashboard. [CSV Links storage contract](CSV_LINKS.md#storage-and-privacy) |

The gap above is verified in local source. The deployed version and the amount of recoverable history in the user's account have yet to be verified.

## User experience

1. Open **Applications → Opened Links**, with a shareable URL such as `/applications?tab=opened`. Job Links provides a **View opened links** shortcut to the same view.
2. See all retained visits by default, across imports, including archived rows and visits tied to deleted rows when their event survives. Show job title, company, link, **First opened**, and application state. Use the URL when title or company is unavailable and show **Date unknown** for undated visits. Order by first-open time descending, with unknown dates last and a stable tie-breaker. Search title, company, or URL across all pages.
3. By default, show both **Opened** and **Applied** entries. An **Application state** filter lets the user choose either. An applied entry can also display its current stage and link to the existing application details. A saved or tracked job with no confirmed submission displays **Opened** here if visit evidence exists.
4. Give unconfirmed entries a **Mark applied** action that opens the existing confirmation flow. When the source row is gone, use the existing **Add Application** form with the URL and available metadata filled in. Use the submission date provided through the existing flow and preserve any prior application date and current stage on repeat actions. After a confirmed save, the entry stays in Opened Links and appears in Ever Applied.
5. After an open is recorded successfully, the job appears on the next Opened Links load without another manual step. Refetch on view entry and when returning focus to an already open view. Show a retryable load error separately from empty history or an empty search. If JobGrid opens a tab but fails to record it, the open flow reports that the visit could not be saved.

## Sync and historical coverage

| Evidence retained by JobGrid | Opened Links behavior |
| --- | --- |
| `first_visited` from a Job Links click or its legacy backfill | Include the visit using the event URL and occurrence time. Keep serving it after source deletion when the event remains. |
| Owner's live or archived `CsvRow` with `clicked = true` or a recorded `clicked_at` | Include as historical fallback. Use the recorded timestamp when available. Keep dates null when only the flag survives. A linked row marked visited by browser memory also qualifies through Job Links' existing row state. |
| Existing `JobTrack` or confirmed submission plus visit evidence | Present one history entry with the corresponding application state. Resolve application state through the same confirmed-submission rule used by Ever Applied. |
| Existing `JobTrack` only, including an `opened_at` written by Send to Applications | Eligibility requires visit evidence. Confirmed applications remain available in Ever Applied. |
| External-only browser visit, generic CSV Links session data, or deleted legacy row with no retained visit evidence | Excluded from the account-backed Job Links history. |

Group evidence by owner and the project's recognized canonical job identity where it reliably identifies a posting. For other links use the exact URL. Keep distinct posting IDs separate. For each group use the earliest recorded visit timestamp and prefer metadata from an existing track or retained CSV row. Use only an unambiguous matching application for status and detail links. Where multiple separate tracks remain plausible, let the user review them through the existing duplicate flow before confirming another application. Apply the same safe URL validation as Job Links to links rendered in the view.

## Delivery and interface contract

1. Add an authenticated, read-only list, proposed as `GET /crm/opened-links`. Derive it from existing persisted visit evidence on each request. Apply owner scope to the evidence, metadata, and application joins. Group, filter, and sort before paginating.
2. Accept `q`, `application_state=all|opened|applied`, `page`, and `page_size`. Return `items`, `total`, `page`, and `page_size`. Each item returns a stable job key, URL, nullable title/company, nullable `first_opened_at` in UTC, application state, and nullable application ID/current stage. Serialize unknown dates as null and display valid dates in the user's JobGrid timezone.
3. Wire the view, navigation shortcut, and confirmation actions to the existing Applications and Job Links flows. Use the visit data for Opened Links. Application totals and exports keep their existing submission and tracking definitions. The first release leaves Opened Links export and standalone browser-history import outside scope.
4. Before rollout, reconcile the number of distinct eligible visit groups against Opened Links totals on an approved dataset. Record counts for known-date, unknown-date, detached-source, and duplicate evidence. Target complete coverage of the eligible records. Historical activity whose evidence was never saved or has been lost remains unrecoverable from JobGrid.

The initial design uses existing data and requires no bulk creation of application records. If the read path needs an index at realistic account sizes, measure on PostgreSQL and SQLite first. The feature can roll back by removing its view and read endpoint while preserving visit and submission history.

## Acceptance criteria

| Scenario | Expected result |
| --- | --- |
| Open an individual Job Links row, selected rows, and the Top 5/10 batches | Every successfully recorded link appears in Opened Links on the next load. Blocked, invalid, or failed-to-record opens add no new entry. |
| View history immediately after rollout | Retained historical visits from multiple imports appear, including archived rows, clicked rows without an event, undated clicked rows, and durable events with no remaining source row. Unknown dates are labeled and ordered last. |
| Reopen or reimport the same posting | One history entry remains with the original earliest known visit time. Distinct postings remain separate. The same result holds after retry, reload, and sign-in on another device. |
| Import, capture, or send an unopened job to Applications | It enters Opened Links only after a visit is recorded. An explicitly confirmed submission without a visit appears in Ever Applied. |
| Open but do not apply | The row appears as Opened. Ever Applied counts and exports are unaffected. |
| Confirm a submission from a visited row or from a detached visit | The row appears as Applied and remains in Opened Links. Ever Applied includes it. A later Interview, Rejected, or Offer status preserves the original submission date and membership in both views. |
| Search or filter a multi-page history | Total and rows match the full filtered result. Ties have a stable order, and the same link never appears twice across pages for the same unchanged dataset. |
| Sign in to a second account, call the API while signed out, or encounter a load failure | The second account sees only its own events, metadata, and tracks. Signed-out requests are rejected. Load failures offer retry without displaying an empty history as a successful result. |

Verify eligibility, dates, pagination, and owner isolation in backend tests on SQLite and PostgreSQL. Verify the normal open-to-Applications-to-confirmation journey in Playwright, including popup blocking and a simulated visit-write failure. Use authorized hosted acceptance to verify the deployed build and reconcile retained account history before calling the feature live.
