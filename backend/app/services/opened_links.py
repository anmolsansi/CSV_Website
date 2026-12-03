"""Read-only retained Job Links evidence for one owner (OL-01–06).

No application matching, API serialization or writes belong in this layer.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy.orm import Session

from ..models import JobLifecycleEvent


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
