"""Validation and normalization for the additive Dashboard country filter."""
from dataclasses import dataclass
from typing import Callable, Literal

from sqlalchemy import not_, or_
from sqlalchemy.sql.elements import ColumnElement


CountryMode = Literal["include", "exclude"]
MAX_COUNTRY_LIST_LENGTH = 4096
MAX_COUNTRY_TOKENS = 250
MAX_COUNTRY_TOKEN_LENGTH = 128


@dataclass(frozen=True)
class CountryFilter:
    """An empty selection is an unrestricted country predicate."""

    mode: CountryMode = "include"
    countries: tuple[str, ...] = ()


def normalize_country_mode(mode: str | None) -> CountryMode:
    if mode is None or mode == "include":
        return "include"
    if mode == "exclude":
        return "exclude"
    raise ValueError("Invalid location_country_mode")


def parse_country_list(value: str | None) -> tuple[str, ...]:
    """Parse the new scalar wire representation without inferring aliases."""
    if value is None:
        return ()
    if not isinstance(value, str):
        raise ValueError("Invalid location_countries")
    if len(value) > MAX_COUNTRY_LIST_LENGTH:
        raise ValueError("location_countries exceeds 4096 characters")
    if any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in value):
        raise ValueError("Invalid control character in location_countries")
    if not value.strip():
        return ()
    countries = tuple(token.strip() for token in value.split(";"))
    if any(not country for country in countries):
        raise ValueError("Empty country token in location_countries")
    if len(countries) > MAX_COUNTRY_TOKENS:
        raise ValueError("location_countries exceeds 250 tokens")
    unique = {}
    for country in countries:
        if len(country) > MAX_COUNTRY_TOKEN_LENGTH:
            raise ValueError("Country token exceeds 128 characters")
        # Match the current location_token_match normalization.
        key = country.casefold().replace(" ", "").replace("\t", "")
        unique.setdefault(key, country)
    return tuple(unique.values())


def resolve_country_filter(
    legacy_country: str | None,
    mode: str | None,
    country_list: str | None,
) -> CountryFilter:
    """Resolve legacy and additive inputs without silently broadening a query."""
    normalized_mode = normalize_country_mode(mode)
    countries = parse_country_list(country_list)
    if legacy_country is not None and not isinstance(legacy_country, str):
        raise ValueError("Invalid location_country")
    if legacy_country:
        if countries or normalized_mode == "exclude":
            raise ValueError("Conflicting legacy and new country filters")
        # Do not reinterpret or normalize the legacy scalar as a new list.
        return CountryFilter("include", (legacy_country,))
    return CountryFilter(normalized_mode, countries)


def country_predicate(
    selection: CountryFilter,
    match_country: Callable[[str], ColumnElement[bool]],
) -> ColumnElement[bool] | None:
    """Compose existing NULL-safe whole-token match expressions."""
    if selection.mode not in ("include", "exclude"):
        raise ValueError("Unsupported country predicate mode")
    if not selection.countries:
        return None
    matches = or_(*(match_country(country) for country in selection.countries))
    return not_(matches) if selection.mode == "exclude" else matches


def normalize_saved_country_filters(filters: dict) -> dict:
    """Validate new saved-view country keys; leave unrelated legacy views untouched."""
    aliases = {
        "locationCountry": "location_country",
        "locationCountryMode": "location_country_mode",
        "locationCountries": "location_countries",
    }
    new_keys = {"locationCountryMode", "locationCountries", "location_country_mode", "location_countries"}
    if not new_keys.intersection(filters):
        return filters
    normalized = dict(filters)
    for alias, canonical in aliases.items():
        if alias in normalized:
            if canonical in normalized:
                raise ValueError("Conflicting saved-view country keys")
            normalized[canonical] = normalized.pop(alias)
    resolve_country_filter(
        normalized.get("location_country"),
        normalized.get("location_country_mode"),
        normalized.get("location_countries"),
    )
    return normalized
