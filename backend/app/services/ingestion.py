import hashlib
import re
from datetime import datetime, timezone

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.models import ImportJob, Incident, LogEntry

APACHE_RE = re.compile(r"^\[(?P<ts>[^\]]+)\]\s+\[(?P<level>\w+)\]\s+(?P<msg>.+)$")
HDFS_RE = re.compile(r"^(?P<ts>\d{6}\s+\d{6})\s+\d+\s+(?P<level>INFO|WARN|WARNING|ERROR|FATAL|DEBUG)\s+(?P<msg>.+)$")
JAVA_RE = re.compile(r"^(?P<ts>(?:\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{2})\s+\d{2}:\d{2}:\d{2})(?:[,\.]\d+)?\s+(?P<level>INFO|WARN|WARNING|ERROR|FATAL|DEBUG)\s+(?P<msg>.+)$")
SYSLOG_RE = re.compile(r"^(?P<ts>[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+\S+\s+(?P<msg>.+)$")

LEVEL_MAP = {
    "notice": "INFO",
    "info": "INFO",
    "debug": "INFO",
    "warn": "WARN",
    "warning": "WARN",
    "error": "ERROR",
    "err": "ERROR",
    "crit": "FATAL",
    "critical": "FATAL",
    "alert": "FATAL",
    "emerg": "FATAL",
    "fatal": "FATAL",
}


def _infer_syslog_level(msg: str) -> str:
    lower = msg.lower()
    if any(k in lower for k in ("fatal", "panic", "segfault", "out of memory")):
        return "FATAL"
    if any(k in lower for k in ("error", "failed", "failure", "invalid", "denied", "refused")):
        return "ERROR"
    if any(k in lower for k in ("warn", "timeout", "retry")):
        return "WARN"
    return "INFO"


def parse_log_line(line: str, line_num: int) -> dict | None:
    text = line.strip()
    if not text:
        return None

    raw_ts = level = msg = None
    ts = None

    if m := APACHE_RE.match(text):
        raw_ts, msg = m.group("ts"), m.group("msg").strip()
        level = LEVEL_MAP.get(m.group("level").lower(), "INFO")
        try:
            ts = datetime.strptime(raw_ts, "%a %b %d %H:%M:%S %Y").replace(tzinfo=timezone.utc)
        except ValueError:
            ts = datetime.now(timezone.utc)
    elif m := HDFS_RE.match(text):
        raw_ts, msg = m.group("ts"), m.group("msg").strip()
        level = LEVEL_MAP.get(m.group("level").lower(), "INFO")
        ts = datetime.strptime(raw_ts, "%y%m%d %H%M%S").replace(tzinfo=timezone.utc)
    elif m := JAVA_RE.match(text):
        raw_ts, msg = m.group("ts"), m.group("msg").strip()
        level = LEVEL_MAP.get(m.group("level").lower(), "INFO")
        fmt = "%Y-%m-%d %H:%M:%S" if "-" in raw_ts else "%y/%m/%d %H:%M:%S"
        ts = datetime.strptime(raw_ts, fmt).replace(tzinfo=timezone.utc)
    elif m := SYSLOG_RE.match(text):
        raw_ts, msg = m.group("ts"), m.group("msg").strip()
        level = _infer_syslog_level(msg)
        year = datetime.now(timezone.utc).year
        ts = datetime.strptime(f"{year} {raw_ts}", "%Y %b %d %H:%M:%S").replace(tzinfo=timezone.utc)
    else:
        return None

    event_id = hashlib.sha256(f"{line_num}:{raw_ts}:{msg}".encode()).hexdigest()[:32]
    return {"level": level, "message": msg, "timestamp": ts, "source_event_id": event_id}


def ingest_batch(db: Session, application_id: str, dataset_name: str, lines: list[str]) -> dict:
    valid_rows = []
    rejected = 0

    for idx, line in enumerate(lines, start=1):
        parsed = parse_log_line(line, idx)
        if not parsed:
            rejected += 1
            continue
        parsed["application_id"] = application_id
        valid_rows.append(parsed)

    accepted = 0
    if valid_rows:
        stmt = (
            insert(LogEntry)
            .values(valid_rows)
            .on_conflict_do_nothing(index_elements=["application_id", "source_event_id"])
            .returning(LogEntry.log_id)
        )
        result = db.execute(stmt)
        accepted = len(result.scalars().all())

    duplicates = len(valid_rows) - accepted
    error_count = sum(1 for r in valid_rows if r["level"] in ("ERROR", "FATAL"))

    incident_created = False
    if accepted > 0 and error_count >= 5 and (error_count / len(valid_rows)) >= 0.05:
        db.add(
            Incident(
                application_id=application_id,
                title=f"High error rate in {dataset_name} ({error_count}/{len(valid_rows)} errors)",
                severity="HIGH" if error_count >= 20 else "MEDIUM",
                status="OPEN",
            )
        )
        incident_created = True

    db.add(
        ImportJob(
            application_id=application_id,
            dataset_name=dataset_name,
            status="COMPLETED",
            accepted_count=accepted,
            rejected_count=rejected,
            duplicate_count=duplicates,
        )
    )
    db.commit()

    return {
        "accepted": accepted,
        "rejected": rejected,
        "duplicates": duplicates,
        "incident_created": incident_created,
    }