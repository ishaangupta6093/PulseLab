# Frontend handoff for Person 2

Person 1 owns `services/api/**`, database migrations, and Docker configuration.
Person 2 owns `apps/web/**`. Keep the API contract below stable; if the frontend
needs a different field or behavior, agree on it before changing either side.

## Local URLs and settings

- Web app: `http://localhost:3000` (Next.js may use 3001 if 3000 is occupied).
- API base URL: `http://127.0.0.1:8000`.
- API docs: `http://127.0.0.1:8000/docs`.
- PostgreSQL for this checkout: port `5433`; Redis: port `6379`.
- In the repo-root `.env`, set `WEB_ORIGIN` to the exact browser origin. The API
  accepts comma-separated origins, for example:
  `http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001`.
- `NEXT_PUBLIC_API_URL` is optional; the frontend defaults to
  `http://127.0.0.1:8000`.

Do not default the analysis selector to `semantic`: the local model is optional
and is not installed in a fresh checkout. Default to `keywords` (the UI label is
**Shared words**). If a user selects `semantic` without its model installed,
the API returns HTTP 503 with a message to try Shared words.

## API contract

CSV upload endpoints receive the file bytes as the raw request body. Do not send
`multipart/form-data` unless both sides first agree to change the contract.

### Preview a CSV

`POST /datasets/preview` with raw UTF-8 CSV bytes.

```json
{
  "headers": ["review", "rating"],
  "rows": [["The app is easy to use", "5"]],
  "total": 1
}
```

The preview includes at most the first five data rows. A header and at least one
data row are required. Limits: 5 MB and 10,000 rows.

### Import a dataset

`POST /datasets?name=<dataset-name>&filename=<original-filename>&column=<zero-based-index>`
with the same raw CSV bytes.

```json
{
  "id": "<dataset-uuid>",
  "accepted": 1,
  "skipped": {
    "column_count": 0,
    "empty_feedback": 0,
    "duplicate_feedback": 0
  }
}
```

The selected feedback text is trimmed. Empty, duplicate, and wrong-width rows
are skipped. Original CSV line numbers are kept for display. A dataset with no
importable feedback returns HTTP 422 and `detail` contains `message` and
`skipped`.

### List and view datasets

- `GET /datasets` returns `[{"id":"<uuid>","name":"...","filename":"...","count":1}]`.
- `GET /datasets/{datasetId}?offset=0` returns dataset metadata, up to 50
  feedback rows, and `has_more`. Use offsets `0`, `50`, `100`, etc.
- Dataset IDs are UUID strings.

### Find themes

- `GET /datasets/{datasetId}/themes?method=keywords` loads the latest run or
  returns JSON `null` if none exists.
- `POST /datasets/{datasetId}/themes?method=keywords` creates a run.
- `method` is `keywords` or `semantic`. The UI labels are **Shared words** and
  **Similar meaning**, respectively.
- Analysis needs 2–1,000 feedback rows. Each result has `id`, `review_count`,
  `ungrouped_count`, and `themes`. A theme has `id`, `label`, `count`, up to
  three source `quotes`, and `insight` (initially `null`).
- Runs are saved separately by method. Theme output with no recurring groups
  is a successful run with an empty `themes` array.

### Create and review insights

- `POST /datasets/{datasetId}/runs/{runId}/insights` creates draft insights
  from the saved theme run and returns the same analysis shape. Draft status is
  `needs_review`.
- `PATCH /datasets/{datasetId}/runs/{runId}/insights/{insightId}` with JSON
  `{"status":"confirmed"}`, `{"status":"dismissed"}`, or
  `{"status":"needs_review"}` updates the decision. It returns
  `{"id":"<uuid>","status":"confirmed"}`.
- Draft headlines use source feedback; descriptions include the supporting
  count, and `percentage` is the share of the full dataset.

### Errors

FastAPI errors use `{ "detail": "message" }` for ordinary validation and
not-found errors. Import-with-no-valid-rows uses
`{ "detail": { "message": "...", "skipped": { ... } } }`. Semantic model
unavailable is HTTP 503. Show the API's message in the UI and leave the current
dataset state intact when an action fails.

## Frontend completion checklist

1. Make Shared words the initial method and load its saved run when opening a
   dataset.
2. Keep preview, import, list, detail, analysis, insight creation, and decision
   updates on the routes and payloads above.
3. Show loading, empty, success, and error states. Do not treat an empty theme
   list as an API failure.
4. Check the full flow with a small CSV, including skipped rows and saved
   insight decisions after refresh.
5. From `apps/web`, run `npm run lint` and `npm run build` before handing back.
