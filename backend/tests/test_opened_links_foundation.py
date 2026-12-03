"""Focused OL-01–06 acceptance checks; not the OL-07–10 permanent suite."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from uuid import uuid4

import pytest
from sqlalchemy import event

from app.models import CsvRow, JobLifecycleEvent, User
from app.services.opened_links import (
    VisitEvidence,
    group_evidence,
    is_recognized_detail_url,
    load_csv_evidence,
    load_event_evidence,
    load_opened_groups,
    opened_job_identity,
)

U17 = "https://example.test/jobs/17"
U18 = "https://example.test/jobs/18"
U19 = "https://example.test/jobs/19"
T1 = datetime(2026, 12, 1, 12)
T2 = datetime(2026, 12, 2, 12)
GH = "https://boards.greenhouse.io/example/jobs/17"
LEVER = "https://jobs.lever.co/example/job-17"


def _owner(db):
    obj = User(email=f"ol-foundation-{uuid4()}@example.test")
    db.add(obj)
    db.flush()
    return obj.id


def _event(db, owner, url, *, kind="first_visited", source="row_click", at=T1):
    obj = JobLifecycleEvent(
        user_id=owner, job_url=url, event_key=str(uuid4()),
        kind=kind, source=source, occurred_at=at, payload={},
    )
    db.add(obj)
    return obj


def _row(db, owner, url, *, clicked=False, at=None, archived=False):
    obj = CsvRow(
        user_id=owner, upload_batch_id=str(uuid4()), url=url,
        clicked=clicked, clicked_at=at, archived=archived,
        title="Synthetic title", company_guess="Synthetic company",
    )
    db.add(obj)
    return obj


def test_ol_01_a_event_projection(db_session):
    owner, foreign = _owner(db_session), _owner(db_session)
    detached = _event(db_session, owner, U17)
    _event(db_session, owner, U18, source="legacy_backfill", at=T2)
    _event(db_session, owner, U19, kind="first_applied")
    _event(db_session, owner, U19, source="external_only")
    _event(db_session, foreign, U19)
    db_session.flush()
    evidence = load_event_evidence(db_session, user_id=owner)
    assert {(item.url, item.occurred_at) for item in evidence} == {(U17, T1), (U18, T2)}
    assert next(item for item in evidence if item.url == U17).csv_row_id is None
    assert next(item for item in evidence if item.url == U17).event_id == detached.id


def test_ol_02_a_csv_projection(db_session):
    owner, foreign = _owner(db_session), _owner(db_session)
    archived = _row(db_session, owner, U18, at=T1, archived=True)
    flagged = _row(db_session, owner, U19, clicked=True)
    _row(db_session, owner, U17)
    _row(db_session, foreign, U17, clicked=True)
    db_session.flush()
    evidence = load_csv_evidence(db_session, user_id=owner)
    assert {item.csv_row_id for item in evidence} == {archived.id, flagged.id}
    assert {(item.url, item.occurred_at) for item in evidence} == {(U18, T1), (U19, None)}
    assert all(item.title == "Synthetic title" and item.company == "Synthetic company" for item in evidence)


def test_ol_03_a_exact_identity():
    identity = opened_job_identity(U17)
    assert identity.namespace == "exact"
    assert identity.job_key == "exact-" + sha256(U17.encode("utf-8")).hexdigest()
    assert identity == opened_job_identity(U17)
    variants = [U17 + "?source=b", U17 + "/", U17 + "?a=1&b=2", U17 + "?b=2&a=1"]
    assert len({opened_job_identity(url) for url in [U17, *variants]}) == 5


@pytest.mark.parametrize("url", [GH, LEVER, "https://job-boards.greenhouse.io/example/jobs/17"])
def test_ol_04_a_tracking_variants(url):
    identity = opened_job_identity(url)
    assert identity.namespace == "canonical"
    assert identity.job_key == "canonical-" + sha256(url.encode("utf-8")).hexdigest()
    assert identity == opened_job_identity(url + "?utm_source=newsletter&gclid=x")
    assert identity != opened_job_identity(url + "8")
    assert opened_job_identity(url + "?job=1") != opened_job_identity(url + "?job=2")


@pytest.mark.parametrize("url", [
    "http://boards.greenhouse.io/example/jobs/17",
    "https://boards.greenhouse.io/example/jobs",
    "https://boards.greenhouse.io.example.test/example/jobs/17",
    "https://boards.greenhouse.io./example/jobs/17",
    "https://user:password@boards.greenhouse.io/example/jobs/17",
    GH + "?%74oken=synthetic",
    GH + "?CODE=",
    GH.replace(".io/", ".io:444/"),
    GH + "/",
    GH + "\n",
    GH + "?x=" + "x" * 2048,
])
def test_ol_04_unsupported_urls_remain_exact(url):
    assert not is_recognized_detail_url(url)
    identity = opened_job_identity(url)
    assert identity.namespace == "exact"
    assert identity.url == url


def test_ol_05_a_combined_read(db_session):
    owner, foreign = _owner(db_session), _owner(db_session)
    # The real schema enforces unique (user_id, url). Distinct stored
    # tracking variants can coexist, whereas identical URLs cannot.
    first = _row(db_session, owner, GH, clicked=True, at=T2)
    second = _row(db_session, owner, GH + "?utm_source=reimport", clicked=True, at=T1, archived=True)
    visit = _event(db_session, owner, GH, at=T1)
    _row(db_session, foreign, GH, clicked=True, at=T1 - timedelta(days=1))
    db_session.flush()
    # An unrelated unflushed ORM mutation must not be flushed by the read.
    pending = _row(db_session, owner, U19, clicked=True, at=T2)
    statements = []

    def capture(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement)

    connection = db_session.connection()
    event.listen(connection, "before_cursor_execute", capture)
    try:
        groups = load_opened_groups(db_session, user_id=owner)
    finally:
        event.remove(connection, "before_cursor_execute", capture)
    assert len(statements) == 2
    assert all(statement.lstrip().upper().startswith("SELECT") for statement in statements)
    assert pending in db_session.new
    assert len(groups) == 1
    assert len(groups[0].evidence) == 3
    assert {item.csv_row_id for item in groups[0].evidence if item.source == "csv_row"} == {first.id, second.id}
    assert {item.event_id for item in groups[0].evidence if item.event_id is not None} == {visit.id}
    assert groups[0].first_opened_at == T1


def test_ol_05_exact_reimport_after_source_deletion(db_session):
    owner = _owner(db_session)
    original = _row(db_session, owner, U17, clicked=True, at=T1)
    db_session.flush()
    visit = _event(db_session, owner, U17, at=T1)
    visit.csv_row_id = original.id
    db_session.flush()
    event_id = visit.id

    # Retained visit evidence survives deletion through ON DELETE SET NULL.
    db_session.delete(original)
    db_session.flush()
    reimported = _row(db_session, owner, U17, clicked=True, at=T2)
    db_session.flush()
    groups = load_opened_groups(db_session, user_id=owner)
    assert len(groups) == 1
    group = groups[0]
    assert group.identity.namespace == "exact"
    assert group.identity.url == U17
    assert group.first_opened_at == T1
    assert len(group.evidence) == 2
    assert {(item.event_id, item.csv_row_id) for item in group.evidence} == {
        (event_id, None), (None, reimported.id),
    }


def test_ol_05_synthetic_exact_reimport_grouping():
    evidence = [
        VisitEvidence(1, U17, T2, "csv_row", csv_row_id=11),
        VisitEvidence(1, U17, T1, "row_click", event_id=17, csv_row_id=11),
        VisitEvidence(1, U17, T1, "csv_row", csv_row_id=31),
    ]
    groups = group_evidence(evidence, user_id=1)
    assert len(groups) == 1
    assert len(groups[0].evidence) == 3
    assert groups[0].first_opened_at == T1
    assert groups == group_evidence(reversed(evidence), user_id=1)


def test_ol_05_identity_grouping_and_owner_guard():
    evidence = [
        VisitEvidence(1, GH, T1, "row_click", event_id=1),
        VisitEvidence(1, GH + "?utm_source=x", T2, "csv_row", csv_row_id=2),
        VisitEvidence(1, U17, T1, "csv_row", csv_row_id=3),
        VisitEvidence(1, U17 + "?source=x", T2, "csv_row", csv_row_id=4),
    ]
    groups = group_evidence(evidence, user_id=1)
    assert len(groups) == 3
    assert sorted(len(group.evidence) for group in groups) == [1, 1, 2]
    assert groups == group_evidence(reversed(evidence), user_id=1)
    assert group_evidence([], user_id=1) == []
    with pytest.raises(ValueError, match="another owner"):
        group_evidence(evidence + [VisitEvidence(2, U17, T1, "csv_row")], user_id=1)


def test_ol_06_a_earliest_known_utc():
    equivalent = T1.replace(tzinfo=timezone.utc).astimezone(timezone(timedelta(hours=5, minutes=30)))
    evidence = [
        VisitEvidence(1, U17, T2, "csv_row", csv_row_id=1),
        VisitEvidence(1, U17, None, "csv_row", csv_row_id=2),
        VisitEvidence(1, U17, equivalent, "row_click", event_id=3),
        VisitEvidence(1, U17, T1, "csv_row", csv_row_id=4),
        VisitEvidence(1, U19, None, "csv_row", csv_row_id=5),
    ]
    groups = {group.identity.url: group for group in group_evidence(evidence, user_id=1)}
    assert groups[U17].first_opened_at == T1
    assert groups[U19].first_opened_at is None
    assert group_evidence(evidence, user_id=1) == group_evidence(reversed(evidence), user_id=1)
