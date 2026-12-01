"""Validation and normalization for the additive Dashboard country filter."""
from dataclasses import dataclass
from typing import Literal


CountryMode = Literal["include", "exclude"]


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
    if any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in value):
        raise ValueError("Invalid control character in location_countries")
    if not value.strip():
        return ()
    countries = tuple(token.strip() for token in value.split(";"))
    if any(not country for country in countries):
        raise ValueError("Empty country token in location_countries")
    return countries
