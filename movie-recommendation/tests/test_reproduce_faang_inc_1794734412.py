"""Autonomous TDR Reproduction Test for FAANG-INC-1794734412."""
import pytest
from fastapi.testclient import TestClient

def test_incident_reproduction_faang_inc_1794734412():
    """Validates that GET /api/movie/catalog returns 200 OK and does not 500."""
    try:
        from backend.server import app
    except ImportError:
        from server import app

    client = TestClient(app, raise_server_exceptions=False)
    
    headers = {}
    params = {}
    json_data = {}

    method = "GET"
    if method == "GET":
        response = client.get("/api/movie/catalog", params=params, headers=headers)
    elif method == "POST":
        response = client.post("/api/movie/catalog", json=json_data, params=params, headers=headers)
    elif method == "DELETE":
        response = client.delete("/api/movie/catalog", headers=headers)
    else:
        response = client.request(method, "/api/movie/catalog", headers=headers)

    assert response.status_code == 200, (
        f"Expected status 200 but got {response.status_code}: {response.text}"
    )
