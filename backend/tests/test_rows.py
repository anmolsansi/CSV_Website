class TestListRows:
    def test_returns_paginated_structure(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows")
        assert resp.status_code == 200
        data = resp.json()
        assert "rows" in data
        assert "columns" in data
        assert "total_count" in data
        assert "page" in data
        assert "page_size" in data
        assert "has_next" in data
        assert "filter_options" in data
        assert "stats" in data

    def test_seeded_data_present(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows")
        data = resp.json()
        assert data["total_count"] >= 20

    def test_row_shape(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows")
        rows = resp.json()["rows"]
        assert len(rows) > 0
        row = rows[0]
        assert "id" in row
        assert "clicked" in row
        assert "data" in row
        assert "app_status" in row
        assert "priority_score" in row
        assert "triage" in row


class TestFilterByAtsGroup:
    def test_filter_greenhouse(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"ats_group": "greenhouse"})
        assert resp.status_code == 200
        for row in resp.json()["rows"]:
            assert row["data"]["ats_group"].lower() == "greenhouse"

    def test_filter_nonexistent(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"ats_group": "nonexistent"})
        assert resp.status_code == 200
        assert resp.json()["total_count"] == 0


class TestFilterByLocationGroup:
    def test_filter_remote(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"location_group": "remote"})
        assert resp.status_code == 200
        for row in resp.json()["rows"]:
            assert row["data"]["location_group"].lower() == "remote"


class TestFilterBySearchBucket:
    def test_filter_ai(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"search_bucket": "ai"})
        assert resp.status_code == 200
        for row in resp.json()["rows"]:
            assert row["data"]["search_bucket"].lower() == "ai"


class TestSortParameters:
    def test_sort_by_title_asc(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"sort_by": "title", "sort_dir": "asc"})
        assert resp.status_code == 200

    def test_sort_by_created_at_desc(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"sort_by": "created_at", "sort_dir": "desc"})
        assert resp.status_code == 200
        rows = resp.json()["rows"]
        if len(rows) >= 2:
            assert rows[0]["id"] >= rows[1]["id"]


class TestSearchQuery:
    def test_search_by_company(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"q": "Acme"})
        assert resp.status_code == 200
        for row in resp.json()["rows"]:
            assert "acme" in row["data"]["company_guess"].lower()


class TestPagination:
    def test_page_size_limits(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/rows", params={"page_size": 5, "page": 1})
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["rows"]) <= 5

    def test_second_page(self, auth_client):
        auth_client.post("/test/seed")
        resp1 = auth_client.get("/rows", params={"page": 1, "page_size": 5})
        resp2 = auth_client.get("/rows", params={"page": 2, "page_size": 5})
        assert resp2.status_code == 200
        if resp1.json()["has_next"]:
            ids1 = [r["id"] for r in resp1.json()["rows"]]
            ids2 = [r["id"] for r in resp2.json()["rows"]]
            assert len(set(ids1) & set(ids2)) == 0


class TestDeleteRows:
    def test_delete_rows(self, auth_client):
        auth_client.post("/test/reset")
        auth_client.post("/test/seed")
        rows = auth_client.get("/rows").json()["rows"]
        row_ids = [rows[0]["id"], rows[1]["id"]]
        resp = auth_client.request("DELETE", "/rows", content='{"row_ids": ' + str(row_ids) + ', "mode": "delete"}', headers={"content-type": "application/json"})
        assert resp.status_code == 200
        assert resp.json()["deleted"] == 2

    def test_archive_rows(self, auth_client):
        auth_client.post("/test/reset")
        auth_client.post("/test/seed")
        rows = auth_client.get("/rows").json()["rows"]
        row_ids = [rows[0]["id"]]
        resp = auth_client.request("DELETE", "/rows", content='{"row_ids": ' + str(row_ids) + ', "mode": "archive"}', headers={"content-type": "application/json"})
        assert resp.status_code == 200
        assert resp.json()["archived"] == 1

    def test_delete_empty_list(self, auth_client):
        auth_client.post("/test/reset")
        auth_client.post("/test/seed")
        resp = auth_client.request("DELETE", "/rows", content='{"row_ids": [], "mode": "delete"}', headers={"content-type": "application/json"})
        assert resp.status_code == 400


class TestClickTracking:
    def test_record_click(self, auth_client):
        auth_client.post("/test/seed")
        rows = auth_client.get("/rows").json()["rows"]
        row_id = rows[0]["id"]
        resp = auth_client.post(f"/rows/{row_id}/click")
        assert resp.status_code == 200
        data = resp.json()
        assert data["clicked"] is True
        assert data["clicked_at"] is not None

    def test_click_idempotent(self, auth_client):
        auth_client.post("/test/seed")
        rows = auth_client.get("/rows").json()["rows"]
        row_id = rows[0]["id"]
        auth_client.post(f"/rows/{row_id}/click")
        resp = auth_client.post(f"/rows/{row_id}/click")
        assert resp.status_code == 200
        assert resp.json()["clicked"] is True


class TestPreferences:
    def test_get_default_preferences(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.get("/preferences")
        assert resp.status_code == 200
        data = resp.json()
        assert "hidden_columns" in data
        assert "column_order" in data

    def test_set_preferences(self, auth_client):
        auth_client.post("/test/seed")
        resp = auth_client.put("/preferences", json={
            "hidden_columns": ["jd_text", "error"],
            "column_order": ["url", "company_guess", "title"],
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "jd_text" in data["hidden_columns"]
        assert data["column_order"] == ["url", "company_guess", "title"]

    def test_preferences_persist(self, auth_client):
        auth_client.post("/test/seed")
        auth_client.put("/preferences", json={"hidden_columns": ["url"], "column_order": ["title"]})
        resp = auth_client.get("/preferences")
        assert "url" in resp.json()["hidden_columns"]


class TestRowGrouping:
    def test_groups_are_contiguous_across_pages_and_counts_are_global(self, auth_client):
        auth_client.post("/test/reset")
        auth_client.post("/test/seed")
        response = auth_client.get("/rows", params={
            "group_by": "ats_group", "sort_by": "title", "page_size": 3,
        })
        assert response.status_code == 200
        data = response.json()
        assert data["group_by"] == "ats_group"
        assert len(data["rows"]) == 3
        assert data["total_count"] >= 20
        assert data["group_counts"]

        full = auth_client.get("/rows", params={
            "group_by": "ats_group", "sort_by": "title", "page_size": 500,
        }).json()
        keys = [(r["data"]["ats_group"] or "").strip().lower() for r in full["rows"]]
        assert keys == sorted(keys)
        for key, total in data["group_counts"].items():
            assert total == keys.count(key)

        second = auth_client.get("/rows", params={
            "group_by": "ats_group", "sort_by": "title", "page_size": 3, "page": 2,
        }).json()
        assert {r["id"] for r in data["rows"]}.isdisjoint({r["id"] for r in second["rows"]})
        assert second["group_counts"]

    def test_grouping_composes_with_filters_and_column_selection(self, auth_client):
        auth_client.post("/test/reset")
        auth_client.post("/test/seed")
        for column in ("company_guess", "ats_group", "is_usa_role", "rejection_reasons"):
            response = auth_client.get("/rows", params={
                "group_by": column,
                "ats_group": "greenhouse",
                "page_size": 500,
            })
            assert response.status_code == 200, column
            data = response.json()
            assert all((r["data"]["ats_group"] or "").lower() == "greenhouse" for r in data["rows"])
            assert sum(data["group_counts"].values()) == data["total_count"]

    def test_invalid_group_is_rejected(self, auth_client):
        response = auth_client.get("/rows", params={"group_by": "url"})
        assert response.status_code == 422

    def test_ungrouped_response_is_backward_compatible(self, auth_client):
        auth_client.post("/test/seed")
        response = auth_client.get("/rows")
        assert response.status_code == 200
        assert response.json()["group_by"] is None
        assert response.json()["group_counts"] == {}


def test_company_resume_score_order_across_api_pages(client):
    login = client.post("/auth/dev-login", json={"email": "company-group-api@jobgrid.test"})
    assert login.status_code == 200
    content = (
        "url,title,company_guess,resume_score,ats_group\n"
        "https://group-order.example/g1,Google best,Google,98,ashby\n"
        "https://group-order.example/g2,Google second,Google,80,ashby\n"
        "https://group-order.example/g3,Google third,Google,30,ashby\n"
        "https://group-order.example/a1,Apple best,Apple,92,ashby\n"
        "https://group-order.example/a2,Apple other,Apple,99,lever\n"
        "https://group-order.example/z1,Zebra best,Zebra,100,ashby\n"
    )
    uploaded = client.post(
        "/upload", files={"file": ("group-order.csv", content.encode(), "text/csv")},
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["inserted"] == 6
    params = dict(group_by="company_guess", sort_by="resume_score",
                  sort_dir="desc", ats_group="ashby", page_size=2)
    expected = [
        (["Zebra best", "Google best"], {"zebra": 1, "google": 3}),
        (["Google second", "Google third"], {"google": 3}),
        (["Apple best"], {"apple": 1}),
    ]
    for page, (titles, counts) in enumerate(expected, start=1):
        response = client.get("/rows", params={**params, "page": page})
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["total_count"] == 5
        assert data["group_counts"] == counts
        assert [row["data"]["title"] for row in data["rows"]] == titles
        assert data["has_next"] == (page < 3)
    # The ungrouped view still ranks individual jobs rather than companies.
    ungrouped = client.get("/rows", params={
        key: value for key, value in {**params, "page_size": 10}.items()
        if key != "group_by"
    })
    assert ungrouped.status_code == 200, ungrouped.text
    assert [row["data"]["title"] for row in ungrouped.json()["rows"]] == [
        "Zebra best", "Google best", "Apple best", "Google second", "Google third",
    ]
