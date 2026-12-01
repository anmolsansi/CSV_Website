"""Shared HTTP validation for the additive country filter contract."""
from fastapi import HTTPException, Request

from ..services.country_filters import resolve_country_filter


COUNTRY_FILTER_VERSION = 1
COUNTRY_FILTER_HEADER = "X-JobGrid-Country-Filter-Version"


def validate_country_filter_request(
    request: Request,
    legacy_country: str | None,
    mode: str | None,
    country_list: str | None,
) -> None:
    """Reject ambiguous wire inputs before a query can broaden its results."""
    params = request.query_params
    new_keys = ("location_country_mode", "location_countries")
    keys = (*new_keys, "location_country") if any(key in params for key in new_keys) else new_keys
    if any(len(params.getlist(key)) > 1 for key in keys):
        raise HTTPException(422, "Repeated country filter parameter")
    try:
        resolve_country_filter(legacy_country, mode, country_list)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
