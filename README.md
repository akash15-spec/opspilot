# OpsPilot

**Full-Stack Log Ingestion, Error Analytics & Incident Triage Platform**

OpsPilot is a containerized observability platform that ingests raw production log files across multiple formats, normalizes severity levels, deduplicates repeat events, aggregates recurring errors, and automatically triggers high-severity incidents when error spikes occur.

<img width="1065" height="837" alt="dashboard" src="https://github.com/user-attachments/assets/4e7a29f3-f252-4f08-af15-54197a19d4cd" />


## Live Demo
* **Dashboard:** `http://54.91.208.44:3000`
* **API Docs (Swagger):** `http://54.91.208.44:8000/docs`
* **Demo Credentials:** `dev@opspilot.io` / `Password123!`

## Key Features
* **Multi-Format Log Ingestion:** Parses **Apache**, **HDFS**, **Java/Spark/Hadoop**, and **Linux/OpenSSH (Syslog)** logs out of the box, normalizing severity levels (`INFO`, `WARN`, `ERROR`, `FATAL`).
* **Idempotent Deduplication & Validation:** Computes `SHA-256` event hashes per line to prevent duplicate records on re-upload, while safely counting and rejecting malformed lines without crashing the batch.
* **Automated Incident Triage:** Evaluates batch error rates during ingestion and automatically creates high-severity incidents that can be tracked and resolved from the UI.
* **Error Analytics & Log Explorer:** Aggregates top recurring error signatures (click-to-filter) alongside a paginated, searchable, level-filtered Log Explorer.
* **JWT Authentication:** Secures write/ingestion endpoints with Bearer token authentication.

## Tech Stack
* **Frontend:** Next.js (Node 22), TypeScript, Tailwind CSS
* **Backend:** Python, FastAPI, Uvicorn, SQLAlchemy
* **Database:** PostgreSQL 16
* **Infrastructure:** Docker Compose, AWS EC2 (Ubuntu)

## Architecture
```text
Browser (Next.js :3000) ──► FastAPI REST API (:8000) ──► PostgreSQL 16 (:5432)
                                 │
                    Multi-Format Regex Parser
                    + SHA-256 Deduplication
                    + Incident Rule Engine
