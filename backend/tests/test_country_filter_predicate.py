import pytest
from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine, func, select

from app.services.country_filters import CountryFilter, country_predicate


@pytest.fixture
def countries_table():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    rows = Table("country_rows", metadata, Column("id", Integer, primary_key=True), Column("country", String))
    metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(rows.insert(), [{"id": 1, "country": "India"}, {"id": 2, "country": "Canada"}, {"id": 3, "country": "Germany"}, {"id": 4, "country": None}])
        yield conn, rows
    engine.dispose()


def test_inclusion_combines_selected_matches_with_or(countries_table):
    conn, rows = countries_table
    predicate = country_predicate(CountryFilter("include", ("India", "Canada")), lambda country: func.coalesce(rows.c.country, "") == country)
    assert conn.execute(select(rows.c.id).where(predicate).order_by(rows.c.id)).scalars().all() == [1, 2]


def test_empty_inclusion_adds_no_predicate():
    assert country_predicate(CountryFilter(), lambda country: pytest.fail("Unexpected match")) is None


def test_exclusion_rejects_any_selected_match(countries_table):
    conn, rows = countries_table
    predicate = country_predicate(CountryFilter("exclude", ("India", "Canada")), lambda country: func.coalesce(rows.c.country, "") == country)
    assert conn.execute(select(rows.c.id).where(predicate).order_by(rows.c.id)).scalars().all() == [3, 4]


def test_empty_exclusion_adds_no_predicate():
    assert country_predicate(CountryFilter("exclude"), lambda country: pytest.fail("Unexpected match")) is None


def test_invalid_predicate_mode_fails_closed():
    with pytest.raises(ValueError):
        country_predicate(CountryFilter("invalid"), lambda country: pytest.fail("Unexpected match"))
