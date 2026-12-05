import csv
import hashlib
import io
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.db.session import SessionLocal
from app.models import Dataset, Review, User
from app.themes import (
    LOCAL_EMAIL,
    analyze,
    generate_insights,
    latest,
    owned_dataset,
    review_insight,
)

router = APIRouter(prefix="/datasets", tags=["datasets"])
MAX_BYTES = 5 * 1024 * 1024


async def parse_csv(request: Request) -> tuple[list[str], list[tuple[int, list[str]]]]:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "CSV files must be 5 MB or smaller.")
        data.extend(chunk)
    try:
        decoded = data.decode("utf-8-sig")
        if "\x00" in decoded:
            raise ValueError
        reader = csv.reader(io.StringIO(decoded, newline=""), strict=True)
        headers = [header.strip() for header in next(reader, [])]
        if not headers or any(not header for header in headers):
            raise HTTPException(422, "Give each CSV column a header.")
        rows = []
        line = reader.line_num + 1
        for row in reader:
            rows.append((line, row))
            line = reader.line_num + 1
            if len(rows) > 10_000:
                raise HTTPException(413, "CSV files must contain at most 10,000 rows.")
    except (ValueError, csv.Error) as error:
        raise HTTPException(422, "Use a valid UTF-8, comma-separated CSV.") from error
    if not rows:
        raise HTTPException(422, "The CSV must contain at least one data row.")
    return headers, rows


@router.post("/preview")
async def preview(request: Request) -> dict:
    headers, rows = await parse_csv(request)
    return {"headers": headers, "rows": [row for _, row in rows[:5]], "total": len(rows)}


@router.post("", status_code=201)
def import_dataset(
    parsed: Annotated[tuple[list[str], list[tuple[int, list[str]]]], Depends(parse_csv)],
    name: str = Query(min_length=1, max_length=200),
    filename: str = Query(min_length=1, max_length=255),
    column: int = Query(ge=0),
) -> dict:
    headers, rows = parsed
    if column >= len(headers) or not name.strip() or "\x00" in name + filename:
        raise HTTPException(422, "Enter a dataset name and select a feedback column.")
    reviews = []
    skipped = {"column_count": 0, "empty_feedback": 0, "duplicate_feedback": 0}
    seen = set()
    for line, row in rows:
        if len(row) != len(headers):
            skipped["column_count"] += 1
            continue
        feedback = row[column].strip()
        if not feedback:
            skipped["empty_feedback"] += 1
            continue
        content_hash = hashlib.sha256(feedback.encode()).hexdigest()
        if content_hash in seen:
            skipped["duplicate_feedback"] += 1
            continue
        seen.add(content_hash)
        reviews.append(Review(text=feedback, content_hash=content_hash,
                              metadata_json={"csv_line": line}))
    if not reviews:
        raise HTTPException(422, detail={"message": "The CSV has no importable feedback.",
                                         "skipped": skipped})
    with SessionLocal.begin() as session:
        session.execute(insert(User).values(email=LOCAL_EMAIL).on_conflict_do_nothing(
            index_elements=[User.email]
        ))
        owner = session.scalar(select(User.id).where(User.email == LOCAL_EMAIL))
        dataset = Dataset(user_id=owner, name=name.strip(), source_filename=filename,
                          status="imported")
        session.add(dataset)
        session.flush()
        for review in reviews:
            review.dataset_id = dataset.id
        session.add_all(reviews)
        dataset_id = dataset.id
    return {"id": dataset_id, "accepted": len(reviews), "skipped": skipped}


@router.get("")
def list_datasets() -> list[dict]:
    with SessionLocal() as session:
        results = session.execute(
            select(Dataset, func.count(Review.id))
            .join(User, Dataset.user_id == User.id)
            .outerjoin(Review, Review.dataset_id == Dataset.id)
            .where(User.email == LOCAL_EMAIL)
            .group_by(Dataset.id)
            .order_by(Dataset.created_at.desc(), Dataset.id)
        )
        return [
            {"id": dataset.id, "name": dataset.name, "filename": dataset.source_filename,
             "count": count}
            for dataset, count in results
        ]


@router.get("/{dataset_id}")
def get_dataset(dataset_id: UUID, offset: int = Query(0, ge=0)) -> dict:
    with SessionLocal() as session:
        dataset = owned_dataset(session, dataset_id)
        feedback = list(session.scalars(
            select(Review).where(Review.dataset_id == dataset_id)
            .order_by(Review.metadata_json["csv_line"].as_integer(), Review.id)
            .offset(offset).limit(51)
        ))
        return {"id": dataset.id, "name": dataset.name, "filename": dataset.source_filename,
                "rows": [{"id": review.id, "text": review.text,
                          "line": (review.metadata_json or {}).get("csv_line")}
                         for review in feedback[:50]],
                "has_more": len(feedback) > 50}


router.add_api_route("/{dataset_id}/themes", analyze, methods=["POST"], status_code=201)
router.add_api_route("/{dataset_id}/themes", latest, methods=["GET"])
router.add_api_route("/{dataset_id}/runs/{run_id}/insights", generate_insights, methods=["POST"])
router.add_api_route(
    "/{dataset_id}/runs/{run_id}/insights/{insight_id}", review_insight, methods=["PATCH"]
)
