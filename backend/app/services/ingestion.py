import hashlib
import re
from datetime import datetime, timezone

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.models import ImportJob, Incident, LogEntry

LOG_PATTERN = re.compile(r"^\[(?P<ts>[^\]]+)\]\s+\[(?P<level>\w+)\]\s+(?P<msg>.+)$")
LEVEL_MAP = {
    "notice": "INFO",
    "info": "INFO",
    "warn": "WARN",
    "error": "ERROR",
    "crit": "FATAL",
    "fatal": "FATAL",
}


def parse_log_line(line: str, line_num: int) -> dict | None:
    match = LOG_PATTERN.match(line.strip())
    if not match:
        return None

    raw_level = match.group("level").lower()
    level = LEVEL_MAP.get(raw_level, "INFO")
    try:
        ts = datetime.strptime(match.group("ts"), "%a %b %d %H:%M:%S %Y").replace(
            tzinfo=timezone.utc
        )
    except ValueError:
        ts = datetime.now(timezone.utc)

    msg = match.group("msg").strip()
    event_id = hashlib.sha256(f"{line_num}:{match.group('ts')}:{msg}".encode()).hexdigest()[:32]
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