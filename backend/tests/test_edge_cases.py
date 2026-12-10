from fastapi.testclient import TestClient

from app.main import app
from app.services.ingestion import parse_log_line

client = TestClient(app)


def test_create_application_requires_auth():
    res = client.post("/applications", json={"name": "Unauthorized App", "environment": "prod"})
    assert res.status_code in (401, 403)


def test_update_incident_requires_auth():
    res = client.patch(
        "/incidents/00000000-0000-0000-0000-000000000000",
        json={"status": "RESOLVED"},
    )
    assert res.status_code in (401, 403)


def test_parse_empty_and_whitespace_lines():
    assert parse_log_line("", 1) is None
    assert parse_log_line("   \t\n  ", 2) is None


def test_parse_unknown_level_defaults_to_info():
    line = "[Sun Dec 04 04:47:44 2005] [customlevel] service started"
    parsed = parse_log_line(line, 1)
    assert parsed is not None
    assert parsed["level"] == "INFO"