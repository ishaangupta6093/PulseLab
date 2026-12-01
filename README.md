# PulseLab

PulseLab turns customer feedback into evidence-backed product insights. This repository contains the web application, API, and local infrastructure for the MVP.

## Repository layout

- `apps/web` — Next.js App Router frontend
- `services/api` — FastAPI service, SQLAlchemy models, and Alembic migrations
- `docker-compose.yml` — local PostgreSQL (pgvector) and Redis services

## Requirements

- Node.js 20.9 or newer and npm
- Python 3.11 or newer
- Docker Desktop with Docker Compose v2

## Start local dependencies

From the repository root:

```powershell
Copy-Item .env.example .env
docker compose up -d postgres redis
```

The PostgreSQL image includes the pgvector extension. Redis is used by the future RQ worker; analysis jobs are not part of this milestone.

## Start the API

```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check: <http://localhost:8000/health>. Interactive API docs: <http://localhost:8000/docs>.

## Start the frontend

In another terminal from the repository root:

```powershell
cd apps/web
npm install
npm run dev
```

Open <http://localhost:3000>.

## Configuration

Copy `.env.example` to `.env`. The API reads configuration from environment variables (and the repository `.env` file). The frontend shell currently has no backend data dependency. `EMBEDDING_MODEL` and `EMBEDDING_DIMENSIONS` reserve the configurable model settings for the analysis milestone; the `reviews.embedding` column uses the configured vector dimension. Keep the dimension aligned with the selected model before applying migrations in a deployment.

Do not commit `.env` or real provider keys. The checked-in values are for local development only.

## Database migrations

The initial migration creates the foundational ownership, dataset, review, analysis-run, cluster, insight, and evidence tables and enables pgvector. Apply migrations after PostgreSQL is healthy:

```powershell
cd services/api
alembic upgrade head
```

Generate a migration after changing SQLAlchemy models:

```powershell
alembic revision --autogenerate -m "describe change"
```

## Verification

```powershell
cd services/api
python -m pip install -e ".[dev]"
pytest
```

```powershell
cd apps/web
npm install
npm run lint
npm run build
```

Milestone 1 provides the project shell, database foundations, and health check. CSV ingestion, RQ job execution, embeddings, clustering, and insight generation are intentionally deferred.
