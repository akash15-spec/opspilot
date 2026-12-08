from app.services.ingestion import parse_log_line


def test_parse_valid_apache_log():
    line = "[Sun Dec 04 04:47:44 2005] [error] mod_jk child workerEnv in error state 6"
    parsed = parse_log_line(line, 1)
    assert parsed is not None
    assert parsed["level"] == "ERROR"
    assert "mod_jk" in parsed["message"]
    assert len(parsed["source_event_id"]) == 32


def test_parse_malformed_log_returns_none():
    assert parse_log_line("this is not a valid log line", 1) is None


def test_event_id_is_deterministic():
    line = "[Sun Dec 04 04:47:44 2005] [notice] workerEnv.init() ok"
    assert parse_log_line(line, 5)["source_event_id"] == parse_log_line(line, 5)["source_event_id"]