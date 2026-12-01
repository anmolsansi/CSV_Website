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
