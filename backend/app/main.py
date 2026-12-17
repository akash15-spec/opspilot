import os
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, func, text
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.core.security import (
    create_access_token,
    generate_api_key,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.models import Application, Incident, LogEntry, User
from app.schemas.schemas import ApplicationCreate, AuthRequest, ImportBatchRequest, IncidentUpdate
from app.services.ingestion import ingest_batch

app = FastAPI(title="OpsPilot API", version="1.0.0")

cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")


@app.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: AuthRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(str(user.user_id), user.role)
    return {"access_token": token, "token_type": "bearer", "user_id": str(user.user_id)}


@app.post("/auth/login")
def login(payload: AuthRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(str(user.user_id), user.role)
    return {"access_token": token, "token_type": "bearer"}


@app.post("/applications", status_code=status.HTTP_201_CREATED)
def create_application(
    payload: ApplicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    raw_key, key_hash = generate_api_key()
    app_obj = Application(
        owner_id=current_user.user_id,
        name=payload.name,
        environment=payload.environment,
        api_key_hash=key_hash,
    )
    db.add(app_obj)
    db.commit()
    db.refresh(app_obj)
    return {
        "application_id": str(app_obj.application_id),
        "name": app_obj.name,
        "environment": app_obj.environment,
        "api_key": raw_key,
    }


@app.get("/applications")
def list_applications(db: Session = Depends(get_db)):
    apps = db.query(Application).order_by(Application.created_at.desc()).all()
    return [
        {"application_id": str(a.application_id), "name": a.name, "environment": a.environment}
        for a in apps
    ]


@app.post("/imports")
def import_logs(
    payload: ImportBatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    app_obj = (
        db.query(Application).filter(Application.application_id == payload.application_id).first()
    )
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")
    return ingest_batch(db, payload.application_id, payload.dataset_name, payload.lines)


@app.get("/logs")
def get_logs(
    level: str | None = None,
    search: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(LogEntry)
    if level:
        query = query.filter(LogEntry.level == level.upper())
    if search:
        query = query.filter(LogEntry.message.ilike(f"%{search}%"))
    total = query.count()
    items = query.order_by(LogEntry.timestamp.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [
            {
                "log_id": str(i.log_id),
                "level": i.level,
                "message": i.message,
                "timestamp": i.timestamp.isoformat(),
            }
            for i in items
        ],
    }


@app.get("/incidents")
def list_incidents(db: Session = Depends(get_db)):
    incidents = db.query(Incident).order_by(Incident.created_at.desc()).all()
    return [
        {
            "incident_id": str(i.incident_id),
            "title": i.title,
            "severity": i.severity,
            "status": i.status,
            "created_at": i.created_at.isoformat(),
        }
        for i in incidents
    ]


@app.patch("/incidents/{incident_id}")
def update_incident(
    incident_id: str,
    payload: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inc = db.query(Incident).filter(Incident.incident_id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    inc.status = payload.status.upper()
    if inc.status == "RESOLVED":
        inc.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return {"incident_id": str(inc.incident_id), "status": inc.status}


@app.get("/analytics")
def get_analytics(db: Session = Depends(get_db)):
    rows = db.query(LogEntry.level, func.count(LogEntry.log_id)).group_by(LogEntry.level).all()
    counts = {level: count for level, count in rows}
    open_incidents = db.query(Incident).filter(Incident.status != "RESOLVED").count()
    return {"logs_by_level": counts, "open_incidents": open_incidents}


@app.get("/analytics/top-errors")
def get_top_errors(limit: int = Query(5, ge=1, le=20), db: Session = Depends(get_db)):
    rows = (
        db.query(LogEntry.message, func.count(LogEntry.log_id).label("occurrences"))
        .filter(LogEntry.level.in_(["ERROR", "FATAL"]))
        .group_by(LogEntry.message)
        .order_by(desc("occurrences"))
        .limit(limit)
        .all()
    )
    return [{"message": msg, "occurrences": count} for msg, count in rows]
