"""Read-only retained Job Links evidence for one owner (OL-01–06).

No application matching, API serialization or writes belong in this layer.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
from typing import Literal

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..models import CsvRow, JobLifecycleEvent


@dataclass(frozen=True)
class VisitEvidence:
    user_id: int
    url: str
    occurred_at: datetime | None
    source: str
    csv_row_id: int | None = None
    event_id: int | None = None
    title: str | None = None
    company: str | None = None


def load_event_evidence(db: Session, *, user_id: int) -> list[VisitEvidence]:
    """Read retained event facts even after their CSV row is detached."""
    with db.no_autoflush:
        rows = db.query(
            JobLifecycleEvent.user_id,
            JobLifecycleEvent.job_url,
            JobLifecycleEvent.occurred_at,
            JobLifecycleEvent.source,
            JobLifecycleEvent.csv_row_id,
            JobLifecycleEvent.id,
        ).filter(
            JobLifecycleEvent.user_id == user_id,
            JobLifecycleEvent.kind == "first_visited",
            JobLifecycleEvent.source.in_(("row_click", "legacy_backfill")),
        ).all()
    return [VisitEvidence(*row) for row in rows]


def load_csv_evidence(db: Session, *, user_id: int) -> list[VisitEvidence]:
    """Read eligible CSV evidence across all imports, including archives."""
    with db.no_autoflush:
        rows = db.query(
            CsvRow.user_id, CsvRow.url, CsvRow.clicked_at, CsvRow.id,
            CsvRow.title, CsvRow.company_guess,
        ).filter(
            CsvRow.user_id == user_id,
            or_(CsvRow.clicked.is_(True), CsvRow.clicked_at.isnot(None)),
        ).all()
    return [
        VisitEvidence(owner, url, occurred_at, "csv_row", csv_row_id=row_id,
                      title=title, company=company)
        for owner, url, occurred_at, row_id, title, company in rows
    ]


@dataclass(frozen=True)
class OpenedJobIdentity:
    namespace: Literal["exact", "canonical"]
    url: str

    @property
    def job_key(self) -> str:
        return f"{self.namespace}-{sha256(self.url.encode('utf-8')).hexdigest()}"


def opened_job_identity(url: str) -> OpenedJobIdentity:
    """Identity equality retains the full namespace and original URL."""
    return OpenedJobIdentity("exact", url)
