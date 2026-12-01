import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.routers.country_filters import validate_country_filter_request


def request_for(query):
    return Request({"type": "http", "query_string": query.encode("ascii")})


@pytest.mark.parametrize("query, legacy, mode, countries", [
    ("location_country=India", "India", None, None),
    ("location_country_mode=exclude&location_countries=India%3BCanada", None, "exclude", "India;Canada"),
    ("location_countries=", None, None, ""),
])
def test_valid_country_query(query, legacy, mode, countries):
    validate_country_filter_request(request_for(query), legacy, mode, countries)


@pytest.mark.parametrize("query, legacy, mode, countries", [
    ("location_countries=India&location_countries=Canada", None, None, "Canada"),
    ("location_country_mode=exclude&location_country_mode=include", None, "include", None),
    ("location_country=India&location_country=Canada&location_country_mode=include", "Canada", "include", None),
    ("location_country=India&location_countries=Canada", "India", None, "Canada"),
    ("location_country_mode=bad", None, "bad", None),
    ("location_countries=India%3B%3BCanada", None, None, "India;;Canada"),
])
def test_invalid_country_query_is_rejected(query, legacy, mode, countries):
    with pytest.raises(HTTPException) as error:
        validate_country_filter_request(request_for(query), legacy, mode, countries)
    assert error.value.status_code == 422
