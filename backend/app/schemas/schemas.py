from pydantic import BaseModel, EmailStr


class AuthRequest(BaseModel):
    email: EmailStr
    password: str


class ApplicationCreate(BaseModel):
    name: str
    environment: str = "production"


class ImportBatchRequest(BaseModel):
    application_id: str
    dataset_name: str
    lines: list[str]


class IncidentUpdate(BaseModel):
    status: str  # OPEN, ACKNOWLEDGED, RESOLVED