# OpsPilot — High-Level Design (v1.0.0)

## Data Flow
LogHub Datasets / Demo Services -> FastAPI Ingestion (Validate & Normalize) -> Rule-Based Detection -> PostgreSQL -> FastAPI REST API -> Next.js Dashboard

## Stack (P0)
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL 16
- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **DevOps:** Docker Compose, GitHub Actions (Ruff, Pytest, ESLint, TypeScript), AWS deployment

## Deferred to P1
Redis/Celery workers, AI root-cause assistant, GitHub webhooks, OpenTelemetry, Terraform.