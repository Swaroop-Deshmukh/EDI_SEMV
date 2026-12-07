"""Vendor registry API: listing, search, sorting, detail, auth and masking."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def _token(email: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "Auditor@2026"})
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.fixture(scope="module")
def auditor_headers():
    return {"Authorization": f"Bearer {_token('auditor@assam.gov.in')}"}


@pytest.fixture(scope="module")
def public_headers():
    return {"Authorization": f"Bearer {_token('public@assam.gov.in')}"}


def test_vendors_require_authentication():
    assert client.get("/api/v1/vendors").status_code == 401


def test_vendors_forbidden_for_public_role(public_headers):
    assert client.get("/api/v1/vendors", headers=public_headers).status_code == 403


def test_vendor_list_shape_and_pagination(auditor_headers):
    res = client.get("/api/v1/vendors", params={"page_size": 5}, headers=auditor_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["page_size"] == 5
    assert len(body["items"]) <= 5
    if body["total"] == 0:
        pytest.skip("No vendors loaded in this database")
    item = body["items"][0]
    for key in ("vendor_id", "vendor_name", "raw_name", "source", "stats"):
        assert key in item
    assert item["stats"]["total_awards"] >= 0


def test_vendor_list_sorted_by_value_desc(auditor_headers):
    res = client.get("/api/v1/vendors", params={"page_size": 10, "sort_by": "total_value"}, headers=auditor_headers)
    values = [v["stats"]["total_award_value_inr"] for v in res.json()["items"]]
    assert values == sorted(values, reverse=True)


def test_vendor_list_rejects_unknown_sort(auditor_headers):
    res = client.get("/api/v1/vendors", params={"sort_by": "drop_table"}, headers=auditor_headers)
    assert res.status_code == 422


def test_vendor_search_filters_by_name(auditor_headers):
    first = client.get("/api/v1/vendors", params={"page_size": 1}, headers=auditor_headers).json()
    if first["total"] == 0:
        pytest.skip("No vendors loaded in this database")
    name = first["items"][0]["vendor_name"]
    term = name.split()[0]
    res = client.get("/api/v1/vendors", params={"search": term, "page_size": 50}, headers=auditor_headers)
    assert res.status_code == 200
    for v in res.json()["items"]:
        assert term.lower() in v["vendor_name"].lower() or term.lower() in v["raw_name"].lower()


def test_vendor_detail_and_not_found(auditor_headers):
    first = client.get("/api/v1/vendors", params={"page_size": 1}, headers=auditor_headers).json()
    if first["total"] == 0:
        pytest.skip("No vendors loaded in this database")
    vendor_id = first["items"][0]["vendor_id"]
    res = client.get(f"/api/v1/vendors/{vendor_id}", headers=auditor_headers)
    assert res.status_code == 200
    detail = res.json()
    assert detail["vendor_id"] == vendor_id
    assert len(detail["awards"]) == min(detail["stats"]["total_awards"], 100)

    assert client.get(f"/api/v1/vendors/{uuid4()}", headers=auditor_headers).status_code == 404
