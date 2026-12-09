# OpsPilot — Product Requirements (v1.0.0 P0)

## Problem
Engineering teams need a centralized way to ingest production logs, filter anomalies, and track incident resolution without silent duplicate data or dropped malformed records.

## Core User Journey (P0)
1. Register an application and receive ingestion credentials.
2. Ingest real log batches (Apache/HDFS from LogHub) with validation and idempotency.
3. Search, filter, and paginate logs in the Log Explorer.
4. Automatically trigger incidents when error-rate thresholds are breached.
5. Acknowledge and resolve incidents in the dashboard.

## Acceptance Criteria
- Malformed log lines are quarantined and counted, never crashing batch ingestion.
- Re-ingesting the same batch does not create duplicate rows (`(application_id, source_event_id)`).
- P95 API latency < 300ms under documented local/cloud workload.
- Public demo mode is read-only for unauthenticated users.