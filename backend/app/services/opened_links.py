"""Read-only retained Job Links evidence for one owner (OL-01–06).

No application matching, API serialization or writes belong in this layer.
"""
from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import re
from typing import Literal
from urllib.parse import parse_qsl, urlsplit

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..models import CsvRow, JobLifecycleEvent
from .job_identity import JobIdentityError, canonicalize_job_url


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


# Mirror extension/site-rules.js for unambiguous stored HTTPS detail URLs.
# Do not broaden identity via WHATWG path or authority repairs: if the raw
# URL requires such repairs, preserve it exactly instead.
_GREENHOUSE_PATH = re.compile(r"/[A-Za-z0-9][A-Za-z0-9_-]*/jobs/[A-Za-z0-9][A-Za-z0-9_-]*")
_LEVER_PATH = re.compile(r"/[A-Za-z0-9][A-Za-z0-9_-]*/[A-Za-z0-9][A-Za-z0-9_-]*")
_ATS_PATHS = {
    "boards.greenhouse.io": _GREENHOUSE_PATH,
    "job-boards.greenhouse.io": _GREENHOUSE_PATH,
    "jobs.lever.co": _LEVER_PATH,
}
_SECRET_KEYS = frozenset({
    "token", "access_token", "auth", "authorization", "code", "password",
    "session", "session_token",
})


def is_recognized_detail_url(url: str) -> bool:
    # ECMAScript trim includes BOM (U+FEFF), unlike Python str.strip().
    # Reject the union of both whitespace boundaries, and never canonicalize
    # malformed Unicode that the stored UTF-8 identity cannot represent.
    if not isinstance(url, str) or not url or url != url.strip().strip("\ufeff"):
        return False
    try:
        if len(url.encode("utf-16-le")) // 2 > 2048:
            return False
    except UnicodeError:
        return False
    if re.search(r"[\x00-\x1f\x7f]", url) or "\\" in url:
        return False
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        if parsed.scheme != "https" or host not in _ATS_PATHS:
            return False
        if parsed.username is not None or parsed.password is not None:
            return False
        if parsed.port not in (None, 443):
            return False
        # Reject encoded/ambiguous authority rather than repair it.
        if not re.fullmatch(re.escape(host) + r"(?::[0-9]*)?", parsed.netloc, re.IGNORECASE | re.ASCII):
            return False
        if not _ATS_PATHS[host].fullmatch(parsed.path):
            return False
        return not any(
            key.lower() in _SECRET_KEYS
            for key, _ in parse_qsl(parsed.query, keep_blank_values=True)
        )
    except (ValueError, UnicodeError):
        return False


def opened_job_identity(url: str) -> OpenedJobIdentity:
    """Canonicalize only recognized posting details; otherwise retain exact URL."""
    if is_recognized_detail_url(url):
        try:
            canonical = canonicalize_job_url(url)
        except JobIdentityError:
            pass
        else:
            return OpenedJobIdentity("canonical", canonical.canonical_url)
    return OpenedJobIdentity("exact", url)


@dataclass(frozen=True)
class OpenedJobGroup:
    identity: OpenedJobIdentity
    evidence: tuple[VisitEvidence, ...]

    @property
    def job_key(self) -> str:
        return self.identity.job_key

    @property
    def first_opened_at(self) -> datetime | None:
        """Minimum known instant in the lifecycle service\'s naive UTC convention."""
        return min(
            (_utc_naive(item.occurred_at) for item in self.evidence
             if item.occurred_at is not None),
            default=None,
        )


def group_evidence(
    evidence: Iterable[VisitEvidence], *, user_id: int,
) -> list[OpenedJobGroup]:
    """Group one owner's evidence using full typed identity, never hash alone."""
    grouped: dict[OpenedJobIdentity, list[VisitEvidence]] = {}
    for item in evidence:
        if item.user_id != user_id:
            raise ValueError("Opened links evidence belongs to another owner")
        identity = opened_job_identity(item.url)
        grouped.setdefault(identity, []).append(item)
    return [
        OpenedJobGroup(identity, tuple(sorted(
            items, key=lambda item: (
                item.source, item.event_id or 0, item.csv_row_id or 0,
            ),
        )))
        for identity, items in sorted(
            grouped.items(), key=lambda entry: (entry[0].namespace, entry[0].url),
        )
    ]


def load_opened_groups(db: Session, *, user_id: int) -> list[OpenedJobGroup]:
    """Two owner-scoped projections, no ORM mutations or per-group queries."""
    return group_evidence(
        [*load_event_evidence(db, user_id=user_id),
         *load_csv_evidence(db, user_id=user_id)],
        user_id=user_id,
    )


def _utc_naive(value: datetime) -> datetime:
    # lifecycle._normalize_utc treats stored naive datetimes as UTC.
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)
