import csv
import io

from app.models import CSV_COLUMNS


def test_country_city_filters_groups_and_export_share_one_contract(client):
    login = client.post("/auth/dev-login", json={"email": "location-filter-contract@jobgrid.test"})
    assert login.status_code == 200

    # Use the raw Serper column names to verify the classic upload aliases.
    content = (
        "url,title,location_group,country,city,job_location\n"
        "https://locations.example/us-ny,Engineer A,remote,United States,New York City,New York\n"
        'https://locations.example/multi,Engineer B,hybrid,"Canada; United States","New York City; Austin",Multiple offices\n'
        "https://locations.example/ca,Engineer C,onsite,Canada,Toronto,Toronto\n"
        "https://locations.example/in,Engineer D,remote,India,Bengaluru,Bengaluru\n"
        "https://locations.example/us-york,Engineer E,onsite,United States,York,York\n"
        "https://locations.example/unknown,Engineer F,remote,,,Not stated\n"
    )
    uploaded = client.post(
        "/upload",
        files={"file": ("serper-locations.csv", content.encode(), "text/csv")},
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["inserted"] == 6
    assert "country" not in uploaded.json()["unknown_extra_columns"]
    assert "city" not in uploaded.json()["unknown_extra_columns"]

    all_rows = client.get("/rows", params={"page_size": 100})
    assert all_rows.status_code == 200
    assert "location_country" in all_rows.json()["columns"]
    assert "location_city" in all_rows.json()["columns"]
    options = all_rows.json()["filter_options"]
    assert {"Canada", "United States", "India"} <= set(options["location_countries"])
    assert {"New York City", "Austin", "Toronto", "Bengaluru"} <= set(options["location_cities"])
    assert "Canada; United States" not in options["location_countries"]
    assert "New York City; Austin" not in options["location_cities"]

    usa = client.get("/rows", params={"location_country": "uNiTeD sTaTeS"})
    assert usa.status_code == 200
    assert {row["data"]["url"].split("/")[-1] for row in usa.json()["rows"]} == {"us-ny", "multi", "us-york"}

    ny = client.get("/rows", params={"location_city": "new york city"})
    assert ny.status_code == 200
    assert {row["data"]["url"].split("/")[-1] for row in ny.json()["rows"]} == {"us-ny", "multi"}

    assert client.get("/rows", params={"location_city": "york"}).json()["total_count"] == 1

    selected = client.get("/rows", params={
        "location_country": "United States",
        "location_city": "New York City",
        "location_group": "remote",
    })
    assert selected.status_code == 200
    assert [row["data"]["title"] for row in selected.json()["rows"]] == ["Engineer A"]

    for field, expected in (
        ("location_country", {"united states": 2, "canada; united states": 1, "canada": 1, "india": 1, "": 1}),
        ("location_city", {"new york city": 1, "new york city; austin": 1, "toronto": 1, "bengaluru": 1, "york": 1, "": 1}),
    ):
        grouped = client.get("/rows", params={"group_by": field, "page_size": 100})
        assert grouped.status_code == 200
        assert grouped.json()["group_counts"] == expected
        assert sum(grouped.json()["group_counts"].values()) == grouped.json()["total_count"] == 6

    filtered = {
        "location_country": "United States",
        "location_city": "New York City",
    }
    listed = client.get("/rows", params={**filtered, "page_size": 100}).json()
    exported = client.get("/crm/export/dashboard", params={
        **filtered, "format": "json", "scope": "filtered",
    })
    assert exported.status_code == 200, exported.text
    assert {row["url"] for row in exported.json()} == {
        row["data"]["url"] for row in listed["rows"]
    }
    assert len(exported.json()) == 2

    exported_csv = client.get("/crm/export/dashboard", params={
        **filtered, "format": "csv", "scope": "filtered",
    })
    assert exported_csv.status_code == 200
    reader = csv.DictReader(io.StringIO(exported_csv.text))
    assert set(CSV_COLUMNS).issubset(set(reader.fieldnames))
    assert len(list(reader)) == 2


def test_country_mode_rows_api_applies_before_pagination(client):
    login = client.post("/auth/dev-login", json={"email": "country-mode-rows@jobgrid.test"})
    assert login.status_code == 200
    content = (
        "url,title,country,city\n"
        "https://country-mode.example/in,A,India,Delhi\n"
        'https://country-mode.example/multi,B,"Canada; India",Toronto\n'
        "https://country-mode.example/ca,C,Canada,Toronto\n"
        "https://country-mode.example/de,D,Germany,Berlin\n"
        "https://country-mode.example/unknown,E,,Toronto\n"
    )
    upload = client.post("/upload", files={"file": ("countries.csv", content.encode(), "text/csv")})
    assert upload.status_code == 200, upload.text
    params = {"location_country_mode": "exclude", "location_countries": "India;Germany", "sort_by": "title", "sort_dir": "asc", "page_size": 1}
    first = client.get("/rows", params=params)
    assert first.status_code == 200, first.text
    assert first.json()["country_filter_version"] == 1
    assert first.json()["total_count"] == 2
    assert first.json()["rows"][0]["data"]["url"].endswith("/ca")
    assert {"India", "Canada", "Germany"} <= set(first.json()["filter_options"]["location_countries"])
    second = client.get("/rows", params={**params, "page": 2})
    assert second.json()["rows"][0]["data"]["url"].endswith("/unknown")
    included = client.get("/rows", params={"location_country_mode": "include", "location_countries": "India;Canada"})
    assert included.json()["total_count"] == 3
    assert client.get("/rows", params={"location_country": "India", "location_countries": "Canada"}).status_code == 422
    assert client.get("/rows?location_country_mode=exclude&location_countries=India&location_countries=Canada").status_code == 422


def test_country_mode_exports_match_rows_and_preserve_explicit_scopes(client):
    assert client.post("/auth/dev-login", json={"email": "country-mode-export@jobgrid.test"}).status_code == 200
    content = (
        "url,title,country,city\n"
        "https://country-export.example/in,A,India,Delhi\n"
        'https://country-export.example/multi,B,"Canada; India",Toronto\n'
        "https://country-export.example/ca,C,Canada,Toronto\n"
        "https://country-export.example/de,D,Germany,Berlin\n"
        "https://country-export.example/unknown,E,,Toronto\n"
    )
    upload = client.post("/upload", files={"file": ("countries.csv", content.encode(), "text/csv")})
    assert upload.status_code == 200, upload.text
    params = {"location_country_mode": "exclude", "location_countries": "India;Germany", "sort_by": "title", "sort_dir": "asc"}
    listed = client.get("/rows", params=params).json()
    expected = [row["data"]["url"] for row in listed["rows"]]
    assert len(expected) == 2
    for format in ("csv", "json"):
        result = client.get("/crm/export/dashboard", params={**params, "format": format, "scope": "filtered"})
        assert result.status_code == 200, result.text
        assert result.headers["X-JobGrid-Country-Filter-Version"] == "1"
        rows = result.json() if format == "json" else list(csv.DictReader(io.StringIO(result.text)))
        assert [row["url"] for row in rows] == expected
    legacy_scope = client.get("/crm/export/dashboard", params={**params, "format": "json"})
    assert [row["url"] for row in legacy_scope.json()] == expected
    all_rows = client.get("/rows").json()["rows"]
    all_export = client.get("/crm/export/dashboard", params={**params, "format": "json", "scope": "all"})
    assert len(all_export.json()) == 5
    india = next(row for row in all_rows if row["data"]["url"].endswith("/in"))
    selected = client.get("/crm/export/dashboard", params={**params, "format": "json", "scope": "selected", "row_ids": str(india["id"])})
    assert [row["url"] for row in selected.json()] == [india["data"]["url"]]
    assert client.get("/crm/export/dashboard", params={"location_country_mode": "bad", "location_countries": "India"}).status_code == 422
