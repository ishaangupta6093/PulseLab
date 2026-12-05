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

The PostgreSQL image includes the pgvector extension. Redis is used by the future RQ worker; analysis jobs are not part of this milestone. PostgreSQL uses host port `5432` by default. If another local PostgreSQL service already uses that port, set `POSTGRES_PORT=5433` in `.env` and update the port in `DATABASE_URL` to `5433` before starting the containers. The exact frontend API contract is in [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md).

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

## Import customer feedback

With the API and migrated database running, open **Datasets** from the overview.
Choose a UTF-8 CSV with a header row, preview the data, and select the feedback
column. Imports accept up to 5 MB and 10,000 data rows. PulseLab stores the
selected feedback and its original CSV line number, then reports blank,
duplicate, and wrong-width rows that were skipped. Open an import from
**Saved datasets** to review its feedback.

Dataset routes are for a single local workspace. Keep the API bound to
`127.0.0.1` for local use. Set `WEB_ORIGIN` in the repository's `.env` to the
frontend origin. Multiple origins can be comma-separated for local host/port
aliases. The frontend calls `http://127.0.0.1:8000` by default; set
`NEXT_PUBLIC_API_URL` when using another API address.

## Configuration

Copy `.env.example` to `.env`. The API reads configuration from environment variables and the repository `.env` file. The dataset and analysis screens use the API. `EMBEDDING_MODEL` and `EMBEDDING_DIMENSIONS` reserve configurable model settings; the initial database migration creates a 384-dimension vector column, so keep the configured dimension aligned before changing migrations or applying them in a deployment.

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

Start PostgreSQL and apply migrations before running `pytest`; the API tests
exercise the CSV-to-insight workflow and remove the temporary dataset they
create.

```powershell
cd apps/web
npm install
npm run lint
npm run build
```

## Find feedback themes

Open a saved dataset and select **Find themes**. **Shared words** is the
keyword baseline. **Similar meaning** uses an English-language MiniLM model
on your machine. Both methods support 2 to 1,000 comments and save their latest
run separately. Each group includes its comment count and up to three original
quotes. Comments below the matching threshold remain ungrouped.

To enable **Similar meaning**, run these commands from `services/api` using
the API's Python environment:

```powershell
python -m pip install -e ".[semantic]"
New-Item -ItemType Directory -Force .models/onnx
$model = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
curl.exe -fL "$model/tokenizer.json" -o .models/tokenizer.json
curl.exe -fL "$model/onnx/model.onnx" -o .models/onnx/model.onnx
```

Restart the API after setup. The download contains the public model files.
Feedback stays on the local machine during inference. Semantic matching uses
the first 256 tokens of each comment and saves the groups and evidence in
PostgreSQL. The threshold is a starting point for evaluation.

After a theme run, select **Create insights for review**. PulseLab uses an
original comment as each draft headline and shows the supporting sample and
share of the dataset. Reviewers can confirm, dismiss, or return a draft to
review. Drafts and decisions are saved for their specific analysis run.
This uses the existing evidence and runs locally without an LLM provider.
