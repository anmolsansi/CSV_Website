import pytest

from app.services.country_filters import CountryFilter, normalize_country_mode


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
