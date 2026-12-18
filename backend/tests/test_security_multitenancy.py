from fastapi.testclient import TestClient


def test_strict_cross_tenant_isolation(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Tenant A (seeded admin) uploads a private document
    doc_a = client.post(
        "/api/v1/documents/text",
        headers=admin_headers,
        json={"title": "tenant-a-secret.txt", "content": "Confidential Tenant A contract"},
    )
    assert doc_a.status_code == 202
    doc_a_id = doc_a.json()["document_id"]

    me_a = client.get("/api/v1/auth/me", headers=admin_headers).json()
    tenant_a_id = me_a["memberships"][0]["tenant_id"]

    # Register Tenant B user (independent organisation)
    reg_b = client.post(
        "/api/v1/auth/register",
        json={
            "email": "bob@tenantb.dev",
            "password": "TenantBPassword123!",
            "full_name": "Bob Tenant B",
            "organisation_name": "Tenant B Corp",
        },
    )
    assert reg_b.status_code == 201
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    # 1. Tenant B cannot access Tenant A's document by direct ID
    direct_get = client.get(f"/api/v1/documents/{doc_a_id}", headers=headers_b)
    assert direct_get.status_code == 404

    # 2. Tenant B cannot spoof X-Tenant-ID header to impersonate Tenant A
    spoof_get = client.get(
        "/api/v1/documents",
        headers={**headers_b, "X-Tenant-ID": tenant_a_id},
    )
    assert spoof_get.status_code == 403

    # 3. Tenant B's document list does not contain Tenant A's document
    list_b = client.get("/api/v1/documents", headers=headers_b).json()
    assert all(d["id"] != doc_a_id for d in list_b["items"])


def test_rbac_role_permissions_enforced_on_backend(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Admin adds an Auditor member
    add_auditor = client.post(
        "/api/v1/tenants/current/members",
        headers=admin_headers,
        json={
            "email": "auditor@dispatch.dev",
            "full_name": "Compliance Auditor",
            "role": "auditor",
            "password": "AuditorPassword123!",
        },
    )
    assert add_auditor.status_code == 201

    login_auditor = client.post(
        "/api/v1/auth/login",
        data={"username": "auditor@dispatch.dev", "password": "AuditorPassword123!"},
    )
    assert login_auditor.status_code == 200
    auditor_headers = {"Authorization": f"Bearer {login_auditor.json()['access_token']}"}

    # Auditor CAN read audit logs and documents
    assert client.get("/api/v1/audit-events", headers=auditor_headers).status_code == 200
    assert client.get("/api/v1/documents", headers=auditor_headers).status_code == 200

    # Auditor CANNOT upload documents, create workflows, or manage members
    assert (
        client.post(
            "/api/v1/documents/text",
            headers=auditor_headers,
            json={"title": "blocked.txt", "content": "should fail"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/workflows",
            headers=auditor_headers,
            json={"name": "Unauthorized Flow"},
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/tenants/current/members", headers=auditor_headers).status_code
        == 403
    )
