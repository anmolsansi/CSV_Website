import pytest

from app.services.country_filters import CountryFilter, normalize_country_mode, parse_country_list


def test_default_country_filter_is_unrestricted():
    assert CountryFilter().mode == "include"
    assert CountryFilter().countries == ()


@pytest.mark.parametrize("mode, expected", [(None, "include"), ("include", "include"), ("exclude", "exclude")])
def test_country_filter_mode(mode, expected):
    assert normalize_country_mode(mode) == expected


@pytest.mark.parametrize("mode", ["", "all", "EXCLUDE", "invalid", 1, [], {}])
def test_invalid_country_filter_mode(mode):
    with pytest.raises(ValueError, match="Invalid location_country_mode"):
        normalize_country_mode(mode)


@pytest.mark.parametrize("value", [None, "", "   "])
def test_empty_country_list(value):
    assert parse_country_list(value) == ()


def test_parse_country_list_preserves_whole_tokens():
    assert parse_country_list(" India ; United States ; Canada ") == ("India", "United States", "Canada")


@pytest.mark.parametrize("value", ["India;;Canada", ";India", "India; ", "India\n", "India\x00", "India\x85", [], 123])
def test_malformed_country_list(value):
    with pytest.raises(ValueError):
        parse_country_list(value)


def test_deduplicate_country_tokens_in_first_seen_order():
    assert parse_country_list("India; india ;United States;UNITEDSTATES;Canada") == ("India", "United States", "Canada")


@pytest.mark.parametrize("value", [" " * 4097, "a" * 129, ";".join(["India"] * 251)])
def test_country_list_bounds_before_deduplication(value):
    with pytest.raises(ValueError):
        parse_country_list(value)


def test_country_list_accepts_boundaries():
    assert parse_country_list("a" * 128) == ("a" * 128,)
    assert parse_country_list(";".join(["India"] * 250)) == ("India",)
