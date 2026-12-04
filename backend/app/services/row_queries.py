from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Callable, Literal

from sqlalchemy import asc, case, desc, func, literal, or_, select
from sqlalchemy.orm import Query, Session

from ..models import CSV_COLUMNS, CsvRow, JobTrack
from .country_filters import CountryFilter, country_predicate, resolve_country_filter
from .numeric_values import numeric_text_expression


@dataclass(frozen=True)
class RowQuery:
    sort_by: str = "created_at"
    sort_dir: Literal["asc", "desc"] = "desc"
    archive_scope: Literal["active", "archived", "all"] = "active"
    ats_group: str | None = None
    location_group: str | None = None
    location_country: str | None = None
    location_city: str | None = None
    search_bucket: str | None = None
    decision: str | None = None
    sponsorship_status: str | None = None
    fit_category: str | None = None
    seniority_level: str | None = None
    work_model: str | None = None
    role_family: str | None = None
    salary_min: float | None = None
    salary_max: float | None = None
    q: str | None = None
    opened_only: bool = False
    unopened_only: bool = False
    has_error: bool = False
    jd_missing: bool = False
    openable_only: bool = False
    unique_company: bool = False
    confirmed_usa: bool = False
    group_by: Literal["company_guess", "ats_group", "is_usa_role", "rejection_reasons", "location_country", "location_city"] | None = None
    location_country_mode: str | None = None
    location_countries: str | None = None

    def country_selection(self) -> CountryFilter:
        return resolve_country_filter(self.location_country, self.location_country_mode, self.location_countries)


@dataclass(frozen=True)
class ApplicationQuery:
    status: str | None = None
    company: str | None = None
    ats_group: str | None = None
    search_bucket: str | None = None
    quick_range: str | None = None
    date_from: str | None = None
    date_to: str | None = None
    min_score: float | None = None
    max_score: float | None = None
    follow_up_due: bool = False
    opened_not_applied: bool = False
    q: str | None = None
    location_group: str | None = None
    decision: str | None = None
    sponsorship_status: str | None = None
    posted_age_min: float | None = None
    posted_age_max: float | None = None
    follow_up_today: bool = False
    follow_up_overdue: bool = False
    follow_up_none: bool = False
    has_error: bool = False
    jd_missing: bool = False
    date_applied_from: str | None = None
    date_applied_to: str | None = None
    applied_only: bool = False
    sort_by: str = "opened_at"
    sort_dir: Literal["asc", "desc"] = "desc"


ROW_NUMERIC_SORT_COLUMNS = frozenset({
    "page_number",
    "posted_age_days",
    "jd_text_length",
    "resume_match_score",
    "resume_score",
})


def resolve_row_sort_column(sort_by: str):
    if sort_by == "created_at":
        return CsvRow.created_at
    if sort_by == "clicked_at":
        return CsvRow.clicked_at
    if sort_by == "archived_at":
        return CsvRow.archived_at
    if sort_by not in CSV_COLUMNS:
        raise ValueError("Invalid sort column")
    column = getattr(CsvRow, sort_by)
    if sort_by in ROW_NUMERIC_SORT_COLUMNS:
        return numeric_text_expression(column)
    return column


def location_token_match(column, value: str):
    """Portable case-insensitive exact token match for semicolon-delimited locations."""
    normalized = func.replace(
        func.replace(func.lower(func.coalesce(column, "")), " ", ""), "\t", ""
    )
    needle = value.strip().casefold().replace(" ", "").replace("\t", "")
    return (literal(";") + normalized + literal(";")).contains(
        f";{needle};", autoescape=True
    )


def build_row_query(db: Session, user_id: int, params: RowQuery) -> Query:
    """Build the account-scoped CsvRow predicate query without pagination."""
    query = db.query(CsvRow).filter(CsvRow.user_id == user_id)
    if params.archive_scope == "active":
        query = query.filter(CsvRow.archived.is_(False))
    elif params.archive_scope == "archived":
        query = query.filter(CsvRow.archived.is_(True))
    elif params.archive_scope != "all":
        raise ValueError("Invalid archive scope")

    # Country and city may contain semicolon-delimited alternatives. Filter by
    # whole tokens so "United States" also matches "Canada; United States",
    # without confusing "York" with "New York".
    country = country_predicate(
        params.country_selection(),
        lambda value: location_token_match(CsvRow.location_country, value),
    )
    if country is not None:
        query = query.filter(country)
    if params.location_city:
        query = query.filter(location_token_match(CsvRow.location_city, params.location_city))

    equality_filters = (
        (params.ats_group, CsvRow.ats_group),
        (params.location_group, CsvRow.location_group),
        (params.search_bucket, CsvRow.search_bucket),
        (params.decision, CsvRow.decision),
        (params.sponsorship_status, CsvRow.sponsorship_status),
        (params.fit_category, CsvRow.fit_category),
        (params.seniority_level, CsvRow.seniority_level),
        (params.work_model, CsvRow.work_model_extracted),
        (params.role_family, CsvRow.role_family),
    )
    for value, column in equality_filters:
        if value:
            query = query.filter(func.lower(column) == value.lower())

    if params.salary_min is not None:
        query = query.filter(
            numeric_text_expression(CsvRow.salary_min_extracted) >= params.salary_min
        )
    if params.salary_max is not None:
        query = query.filter(
            numeric_text_expression(CsvRow.salary_max_extracted) <= params.salary_max
        )
    if params.has_error:
        query = query.filter(CsvRow.error.isnot(None), CsvRow.error != "")
    if params.jd_missing:
        query = query.filter(
            (CsvRow.jd_text_length.is_(None))
            | (CsvRow.jd_text_length == "")
            | (CsvRow.jd_text_length == "0")
        )
    if params.q:
        needle = params.q.lower()
        query = query.filter(
            func.lower(CsvRow.url).contains(needle)
            | func.lower(CsvRow.company_guess).contains(needle)
            | func.lower(CsvRow.title).contains(needle)
        )
    if params.opened_only:
        query = query.filter(CsvRow.clicked.is_(True))
    if params.unopened_only:
        query = query.filter(CsvRow.clicked.is_(False))
    if params.openable_only:
        url = func.lower(func.trim(CsvRow.url))
        query = query.filter(url.like("https://%") | url.like("http://%"))
    if params.confirmed_usa:
        normalized_usa = func.lower(func.trim(CsvRow.is_usa_role))
        query = query.filter(normalized_usa.in_(("true", "yes", "1")))

    if params.unique_company:
        # Deduplicate only after every ordinary predicate has been applied. This
        # makes "unique company" compose with ATS, USA, search, opened state,
        # and the rest of the Dashboard contract instead of selecting a global
        # company representative that may not match the active filters.
        company_key = func.lower(func.trim(CsvRow.company_guess))
        sort_column = resolve_row_sort_column(params.sort_by)
        order_func = asc if params.sort_dir == "asc" else desc
        ranked_companies = (
            query.with_entities(
                CsvRow.id.label("row_id"),
                func.row_number().over(
                    partition_by=company_key,
                    order_by=(
                        order_func(sort_column).nullslast(),
                        CsvRow.id.desc(),
                    ),
                ).label("company_rank"),
            )
            .filter(
                CsvRow.company_guess.isnot(None),
                func.trim(CsvRow.company_guess) != "",
            )
            .subquery()
        )
        selected_company_rows = select(ranked_companies.c.row_id).where(
            ranked_companies.c.company_rank == 1
        )
        query = query.filter(
            or_(
                CsvRow.company_guess.is_(None),
                func.trim(CsvRow.company_guess) == "",
                CsvRow.id.in_(selected_company_rows),
            )
        )

    return query


GROUPABLE_ROW_COLUMNS = frozenset({
    "company_guess", "ats_group", "is_usa_role", "rejection_reasons",
    "location_country", "location_city",
})


def normalize_row_group_value(value: str | None, group_by: str) -> str:
    """Match the SQL group key for headings and counts, including empty values."""
    normalized = (value or "").strip().lower()
    if group_by == "is_usa_role":
        if normalized in ("true", "yes", "1"):
            return "usa"
        if normalized in ("false", "no", "0"):
            return "not usa"
        return ""
    return normalized


def row_group_expression(group_by: str):
    """Use the same normalized key for server-side ordering and total counts."""
    if group_by not in GROUPABLE_ROW_COLUMNS:
        raise ValueError("Invalid group column")
    column = getattr(CsvRow, group_by)
    normalized = func.lower(func.trim(column))
    if group_by == "is_usa_role":
        return case(
            (normalized.in_(("true", "yes", "1")), "usa"),
            (normalized.in_(("false", "no", "0")), "not usa"),
            else_="",
        )
    return func.coalesce(normalized, "")


def order_row_query(
    query: Query,
    params: RowQuery,
    sort_column_resolver: Callable[[str], object] | None = None,
) -> Query:
    resolver = sort_column_resolver or resolve_row_sort_column
    sort_column = resolver(params.sort_by)
    order_func = asc if params.sort_dir == "asc" else desc
    if params.group_by:
        group_key = row_group_expression(params.group_by)
        if params.group_by == "company_guess" and params.sort_by in (
            "resume_score", "resume_match_score",
        ):
            # Window aggregates see only the already-filtered account rows,
            # before LIMIT/OFFSET. The group key breaks score ties and keeps
            # each company contiguous, even when it spans multiple pages.
            aggregate = func.min if params.sort_dir == "asc" else func.max
            group_score = aggregate(sort_column).over(partition_by=group_key)
            return query.order_by(
                order_func(group_score).nullslast(),
                group_key.asc(),
                order_func(sort_column).nullslast(),
                CsvRow.id.desc(),
            )
        return query.order_by(
            group_key.asc(),
            order_func(sort_column).nullslast(),
            CsvRow.id.desc(),
        )
    return query.order_by(order_func(sort_column).nullslast(), CsvRow.id.desc())


def build_application_query(
    db: Session,
    user_id: int,
    params: ApplicationQuery,
    *,
    numeric_expression: Callable[[object], object],
    parse_datetime: Callable[[str | None], datetime | None],
    now: datetime | None = None,
) -> Query:
    query = db.query(JobTrack).filter(JobTrack.user_id == user_id)

    if params.status:
        query = query.filter(JobTrack.status == params.status)
    if params.company:
        query = query.filter(func.lower(JobTrack.company).contains(params.company.lower()))
    if params.ats_group:
        query = query.filter(func.lower(JobTrack.ats_group) == params.ats_group.lower())
    if params.search_bucket:
        query = query.filter(func.lower(JobTrack.search_bucket) == params.search_bucket.lower())

    row_filter_requested = any(
        (
            params.location_group,
            params.decision,
            params.sponsorship_status,
            params.has_error,
            params.jd_missing,
            params.posted_age_min is not None,
            params.posted_age_max is not None,
        )
    )
    if row_filter_requested:
        query = query.join(CsvRow, CsvRow.id == JobTrack.csv_row_id, isouter=True)
    if params.location_group:
        query = query.filter(func.lower(CsvRow.location_group) == params.location_group.lower())
    if params.decision:
        query = query.filter(func.lower(CsvRow.decision) == params.decision.lower())
    if params.sponsorship_status:
        query = query.filter(func.lower(CsvRow.sponsorship_status) == params.sponsorship_status.lower())
    if params.has_error:
        query = query.filter(CsvRow.error.isnot(None), CsvRow.error != "")
    if params.jd_missing:
        query = query.filter(
            (CsvRow.jd_text_length.is_(None))
            | (CsvRow.jd_text_length == "")
            | (CsvRow.jd_text_length == "0")
        )

    if params.q:
        needle = params.q.lower()
        query = query.filter(
            or_(
                func.lower(JobTrack.company).contains(needle),
                func.lower(JobTrack.title).contains(needle),
                func.lower(JobTrack.url).contains(needle),
                func.lower(JobTrack.notes).contains(needle),
            )
        )

    current_time = now or datetime.utcnow()
    start = parse_datetime(params.date_from)
    end = parse_datetime(params.date_to)
    if params.quick_range == "last_24_hours":
        start, end = current_time - timedelta(hours=24), current_time
    elif params.quick_range == "last_7_days":
        start, end = current_time - timedelta(days=7), current_time
    elif params.quick_range == "last_30_days":
        start, end = current_time - timedelta(days=30), current_time
    elif params.quick_range == "today":
        today_start = current_time.replace(hour=0, minute=0, second=0, microsecond=0)
        start, end = today_start, today_start + timedelta(days=1)
    elif params.quick_range == "yesterday":
        today_start = current_time.replace(hour=0, minute=0, second=0, microsecond=0)
        start, end = today_start - timedelta(days=1), today_start

    if start:
        query = query.filter(JobTrack.opened_at >= start)
    if end:
        query = query.filter(JobTrack.opened_at < end)

    if params.posted_age_min is not None:
        query = query.filter(numeric_expression(CsvRow.posted_age_days) >= params.posted_age_min)
    if params.posted_age_max is not None:
        query = query.filter(numeric_expression(CsvRow.posted_age_days) <= params.posted_age_max)

    score = numeric_expression(JobTrack.resume_match_score)
    if params.min_score is not None:
        query = query.filter(score >= params.min_score)
    if params.max_score is not None:
        query = query.filter(score <= params.max_score)

    if params.follow_up_due:
        query = query.filter(
            JobTrack.follow_up_at.isnot(None), JobTrack.follow_up_at <= current_time,
        )
    if params.follow_up_today:
        today_start = current_time.replace(hour=0, minute=0, second=0, microsecond=0)
        today_end = today_start + timedelta(days=1)
        query = query.filter(
            JobTrack.follow_up_at >= today_start, JobTrack.follow_up_at < today_end,
        )
    if params.follow_up_overdue:
        query = query.filter(
            JobTrack.follow_up_at.isnot(None), JobTrack.follow_up_at < current_time,
        )
    if params.follow_up_none:
        query = query.filter(JobTrack.follow_up_at.is_(None))
    if params.opened_not_applied:
        query = query.filter(JobTrack.applied_at.is_(None), JobTrack.status == "opened")
    if params.applied_only:
        query = query.filter(JobTrack.applied_at.isnot(None))
    if params.date_applied_from:
        applied_start = parse_datetime(params.date_applied_from)
        if applied_start:
            query = query.filter(JobTrack.applied_at >= applied_start)
    if params.date_applied_to:
        applied_end = parse_datetime(params.date_applied_to)
        if applied_end:
            query = query.filter(JobTrack.applied_at < applied_end)

    return query


def order_application_query(
    query: Query,
    params: ApplicationQuery,
    numeric_expression: Callable[[object], object],
) -> Query:
    order_func = asc if params.sort_dir == "asc" else desc
    sort_column = (
        numeric_expression(JobTrack.resume_match_score)
        if params.sort_by == "resume_match_score"
        else getattr(JobTrack, params.sort_by)
    )
    return query.order_by(order_func(sort_column).nullslast(), JobTrack.id.desc())