from fastapi.testclient import TestClient


def test_full_supplier_invoice_lifecycle_with_approval_and_metrics(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # 1. Ingest a high-value supplier invoice (> 1,000 EUR triggers human approval)
    invoice_text = (
        "INVOICE\n"
        "Invoice Number: INV-2027-777\n"
        "Supplier Name: Nordisk Industrial GmbH\n"
        "Invoice Date: 2026-12-01\n"
        "Due Date: 2027-01-01\n"
        "Total Amount: 2450.00\n"
        "Currency: EUR\n"
    )
    ingest_resp = client.post(
        "/api/v1/documents/text",
        headers=admin_headers,
        json={"title": "nordisk-invoice.txt", "content": invoice_text},
    )
    assert ingest_resp.status_code == 202, ingest_resp.text
    doc_id = ingest_resp.json()["document_id"]
    assert ingest_resp.json()["is_duplicate"] is False

    # 2. Verify duplicate SHA-256 detection on identical re-submission
    dup_resp = client.post(
        "/api/v1/documents/text",
        headers=admin_headers,
        json={"title": "nordisk-invoice-copy.txt", "content": invoice_text},
    )
    assert dup_resp.status_code == 202
    assert dup_resp.json()["is_duplicate"] is True

    # 3. Inspect Document Detail: extracted fields, source evidence, classification & execution
    detail_resp = client.get(f"/api/v1/documents/{doc_id}", headers=admin_headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["structured_data"]["invoice_number"] == "INV-2027-777"
    assert float(detail["structured_data"]["total_amount"]) == 2450.0
    assert detail["predictions"][0]["predicted_label"] == "supplier-invoice"
    assert len(detail["executions"]) >= 1
    assert detail["executions"][0]["status"] == "awaiting_approval"

    # 4. Reviewer edits a field -> creates v2
    edit_resp = client.patch(
        f"/api/v1/documents/{doc_id}/fields",
        headers=admin_headers,
        json={"fields": {"supplier_name": "Nordisk Industrial GmbH (Verified)"}},
    )
    assert edit_resp.status_code == 200
    assert edit_resp.json()["current_version"] == 2

    # 5. Approve pending approval -> workflow resumes & invokes Power Automate -> completed
    approvals_resp = client.get("/api/v1/approvals?status=pending", headers=admin_headers)
    assert approvals_resp.status_code == 200
    pending = [a for a in approvals_resp.json() if a["document_id"] == doc_id]
    assert len(pending) == 1
    approval_id = pending[0]["id"]

    approve_resp = client.post(
        f"/api/v1/approvals/{approval_id}/approve",
        headers=admin_headers,
        json={"comment": "Verified against PO-882"},
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved"
    assert approve_resp.json()["reviewed_document_version"] == 2

    exec_id = pending[0]["execution_id"]
    exec_detail = client.get(f"/api/v1/executions/{exec_id}", headers=admin_headers).json()
    assert exec_detail["status"] == "completed"
    assert any(s["node_type"] == "power_automate" and s["status"] == "completed" for s in exec_detail["steps"])

    # 6. Verify Overview Metrics & Audit Logs reflect real persisted data
    metrics = client.get("/api/v1/metrics", headers=admin_headers).json()
    assert metrics["documents_processed"] >= 2
    assert metrics["executions_succeeded"] >= 1

    audit = client.get("/api/v1/audit-events", headers=admin_headers).json()
    actions = {ev["action"] for ev in audit["items"]}
    assert "document.ingested" in actions
    assert "approval.approved" in actions
    assert "execution.completed" in actions


def test_malicious_upload_and_invalid_pdf_signature_rejected(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Fake PDF magic bytes
    bad_pdf = client.post(
        "/api/v1/documents",
        headers=admin_headers,
        files={"file": ("fake.pdf", b"NOT_A_PDF_HEADER", "application/pdf")},
    )
    assert bad_pdf.status_code == 400

    # Malicious script payload
    xss_txt = client.post(
        "/api/v1/documents",
        headers=admin_headers,
        files={"file": ("evil.txt", b"<script>alert(1)</script>", "text/plain")},
    )
    assert xss_txt.status_code == 400


def test_ml_training_quality_gated_promotion_and_evaluation(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    datasets = client.get("/api/v1/datasets", headers=admin_headers).json()
    assert len(datasets) >= 1
    ds_id = datasets[0]["id"]

    # Train TF-IDF + LogisticRegression classifier
    train_resp = client.post(
        "/api/v1/models/train",
        headers=admin_headers,
        json={
            "dataset_id": ds_id,
            "name": "dispatch-clf-test",
            "algorithm": "tfidf_logreg",
            "min_macro_f1_gate": 0.50,
        },
    )
    assert train_resp.status_code == 201, train_resp.text
    mv = train_resp.json()
    assert mv["stage"] == "staging"
    assert mv["quality_gate_passed"] is True

    # Promote to production
    promote_resp = client.post(
        f"/api/v1/models/{mv['id']}/promote", headers=admin_headers
    )
    assert promote_resp.status_code == 200
    assert promote_resp.json()["stage"] == "production"

    # Run real end-to-end evaluation
    eval_resp = client.post(
        "/api/v1/evaluations",
        headers=admin_headers,
        json={
            "name": "CI Regression Eval",
            "dataset_id": ds_id,
            "model_version_id": mv["id"],
            "evaluation_type": "end_to_end",
        },
    )
    assert eval_resp.status_code == 201, eval_resp.text
    metrics = eval_resp.json()["metrics_json"]
    assert "accuracy" in metrics
    assert "macro_f1" in metrics
    assert "p95_latency_ms" in metrics
