"""Targeted tests for 8-point risk checks, document analysis OCR/PDF/CSV, and model diagnostics."""

import base64
import zlib

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def _login_senior_auditor() -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "senior.auditor@assam.gov.in", "password": "Auditor@2026"},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_tender_detail_includes_eight_risk_checks():
    headers = _login_senior_auditor()
    tenders_resp = client.get("/api/v1/tenders?page_size=1&sort_by=risk_score&sort_order=desc", headers=headers)
    assert tenders_resp.status_code == 200
    items = tenders_resp.json()["items"]
    assert len(items) == 1
    tender_id = items[0]["tender_id"]

    detail_resp = client.get(f"/api/v1/tenders/{tender_id}", headers=headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    checks = detail.get("risk_checks", [])
    assert len(checks) == 8
    valid_statuses = {"Flagged", "No Flag", "Insufficient Data"}
    for chk in checks:
        assert chk["status"] in valid_statuses
        assert chk["evidence"]


def test_document_analyze_csv_and_digital_pdf():
    headers = _login_senior_auditor()
    csv_bytes = (
        b"vendor_name,invoice_number,invoice_date,gstin,description,quantity,unit_price,total_amount\n"
        b"Assam Infra Pvt Ltd,INV-2026-01,2026-05-01,18AABCU9603R1ZM,Cement Bags,100,450,45000\n"
    )
    resp = client.post(
        "/api/v1/documents/analyze",
        headers=headers,
        json={"filename": "sample_invoice.csv", "content_base64": base64.b64encode(csv_bytes).decode("ascii")},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["extraction_method"] == "csv_parser"
    assert body["extracted_fields"]["gstin"] == "18AABCU9603R1ZM"
    assert body["extracted_fields"]["total_amount"] == 45000.0
    assert any(c["name"] == "Line-Item Arithmetic Check" and c["status"] == "No Flag" for c in body["risk_checks"])

    # Minimal digital PDF with FlateDecode stream
    pdf_stream = zlib.compress(b"BT /F1 12 Tf 72 720 Td (Invoice No: INV-PDF-99 Total Amount: INR 250000) Tj ET")
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Length " + str(len(pdf_stream)).encode() + b" >>\nstream\n" + pdf_stream + b"\nendstream\nendobj\n%%EOF"
    pdf_resp = client.post(
        "/api/v1/documents/analyze",
        headers=headers,
        json={"filename": "digital_invoice.pdf", "content_base64": base64.b64encode(pdf_bytes).decode("ascii")},
    )
    assert pdf_resp.status_code == 200, pdf_resp.text
    pdf_body = pdf_resp.json()
    assert pdf_body["extraction_method"] == "pdf_text_stream"
    assert pdf_body["extracted_fields"]["invoice_number"] == "INV-PDF-99"
    assert pdf_body["extracted_fields"]["total_amount"] == 250000.0


def test_model_diagnostics_and_vendors_network():
    headers = _login_senior_auditor()
    diag = client.get("/api/v1/stats/model-diagnostics", headers=headers)
    assert diag.status_code == 200
    d = diag.json()
    assert d["data_coverage"]["tenders"] == 34232
    assert d["data_coverage"]["vendors"] > 0
    assert d["data_coverage"]["awards"] > 0

    vendors = client.get("/api/v1/vendors?page_size=5", headers=headers)
    assert vendors.status_code == 200
    assert vendors.json()["total"] > 0

    network = client.get("/api/v1/network", headers=headers)
    assert network.status_code == 200
    assert network.json()["status"] == "ready"
    assert network.json()["summary"]["total_nodes"] > 0


def test_end_to_end_smoke_workflow():
    """Smoke-test: login -> dashboard -> select tender -> risk explanation -> document -> auditor review -> report."""
    headers = _login_senior_auditor()

    # 1. Dashboard overview
    ov = client.get("/api/v1/stats/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["kpis"]["total_tenders"] == 34232

    # 2. Select highest-risk tender
    list_resp = client.get("/api/v1/tenders?page_size=5&sort_by=risk_score&sort_order=desc", headers=headers)
    assert list_resp.status_code == 200
    tender_id = list_resp.json()["items"][0]["tender_id"]

    # 3. Risk explanation & 8 checks
    detail = client.get(f"/api/v1/tenders/{tender_id}", headers=headers)
    assert detail.status_code == 200
    d = detail.json()
    assert d["risk_score"] is not None
    assert len(d["risk_checks"]) == 8

    # 4. Document analysis linked to tender
    csv_bytes = b"vendor_name,invoice_number,gstin,total_amount\nTest Supplier,INV-SMK-1,18AABCU9603R1ZM,500000\n"
    doc = client.post(
        "/api/v1/documents/analyze",
        headers=headers,
        json={
            "filename": "smoke_invoice.csv",
            "content_base64": base64.b64encode(csv_bytes).decode("ascii"),
            "tender_id": tender_id,
        },
    )
    assert doc.status_code == 200
    assert len(doc.json()["risk_checks"]) == 4

    # 5. Auditor disposition label
    lbl = client.post(
        "/api/v1/labels",
        headers=headers,
        json={"tender_id": tender_id, "disposition": "Needs Info", "reason": "Smoke test verification"},
    )
    assert lbl.status_code in (200, 201)

    # 6. Open investigation case + attach evidence + add remark + read report
    inv = client.post(
        "/api/v1/investigations",
        headers=headers,
        json={"tender_id": tender_id, "title": "Smoke Test Audit Case", "priority": "High"},
    )
    assert inv.status_code in (200, 201)
    inv_id = inv.json()["investigation_id"]
    assert inv.json()["risk_score"] == d["risk_score"]

    ev = client.post(
        f"/api/v1/investigations/{inv_id}/evidence",
        headers=headers,
        json={"file_name": "smoke_invoice.csv", "file_path": "/uploads/smoke_invoice.csv", "description": "Smoke test"},
    )
    assert ev.status_code in (200, 201)

    note = client.post(
        f"/api/v1/investigations/{inv_id}/notes",
        headers=headers,
        json={"note_text": "Verified tender & invoice in smoke test."},
    )
    assert note.status_code in (200, 201)

    fetched = client.get(f"/api/v1/investigations/{inv_id}", headers=headers)
    assert fetched.status_code == 200
    assert len(fetched.json()["notes"]) >= 1
    assert len(fetched.json()["evidence"]) >= 1

    # Labels export CSV
    csv_export = client.get("/api/v1/labels/export?format=csv", headers=headers)
    assert csv_export.status_code == 200
    assert "disposition" in csv_export.text.lower()
