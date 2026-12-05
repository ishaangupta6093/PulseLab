from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.main import app
from app.models import Dataset

client = TestClient(app)


def test_csv_preview_returns_headers_sample_and_total() -> None:
    csv_data = "feedback,rating\n\"Battery, great\",5\nFast,4\nEasy,5\nClear,3\nUseful,4\nExtra,2\n"

    response = client.post(
        "/datasets/preview", content=csv_data.encode(), headers={"Content-Type": "text/csv"}
    )

    assert response.status_code == 200
    assert response.json() == {
        "headers": ["feedback", "rating"],
        "rows": [["Battery, great", "5"], ["Fast", "4"], ["Easy", "5"], ["Clear", "3"], ["Useful", "4"]],
        "total": 6,
    }


@pytest.mark.parametrize(
    ("csv_data", "message"),
    [
        (b"feedback\n\xff", "Use a valid UTF-8, comma-separated CSV."),
        (b"feedback\n\"unfinished", "Use a valid UTF-8, comma-separated CSV."),
        (b"\nhello\n", "Give each CSV column a header."),
        (b"feedback\n", "The CSV must contain at least one data row."),
    ],
)
def test_csv_preview_rejects_invalid_input(csv_data: bytes, message: str) -> None:
    response = client.post(
        "/datasets/preview", content=csv_data, headers={"Content-Type": "text/csv"}
    )

    assert response.status_code == 422
    assert response.json()["detail"] == message


def test_import_analyze_and_review_saved_insight() -> None:
    csv_data = (
        "feedback,rating\n"
        "Battery life is great,5\n"
        ",3\n"
        "Battery life is great,4\n"
        "wrong,width,extra\n"
        "Battery life is poor,2\n"
    )
    dataset_id: UUID | None = None
    try:
        imported = client.post(
            "/datasets",
            params={"name": "API workflow test", "filename": "sample.csv", "column": 0},
            content=csv_data.encode(),
            headers={"Content-Type": "text/csv"},
        )

        assert imported.status_code == 201
        import_result = imported.json()
        dataset_id = UUID(import_result["id"])
        assert import_result["accepted"] == 2
        assert import_result["skipped"] == {
            "column_count": 1,
            "empty_feedback": 1,
            "duplicate_feedback": 1,
        }

        listed = client.get("/datasets")
        assert listed.status_code == 200
        assert any(row["id"] == str(dataset_id) and row["count"] == 2 for row in listed.json())

        detail = client.get(f"/datasets/{dataset_id}")
        assert detail.status_code == 200
        assert [row["line"] for row in detail.json()["rows"]] == [2, 6]

        analysis = client.post(f"/datasets/{dataset_id}/themes", params={"method": "keywords"})
        assert analysis.status_code == 201
        analysis_result = analysis.json()
        assert analysis_result["review_count"] == 2
        assert analysis_result["ungrouped_count"] == 0
        assert len(analysis_result["themes"]) == 1
        assert analysis_result["themes"][0]["count"] == 2
        assert len(analysis_result["themes"][0]["quotes"]) == 2

        run_id = analysis_result["id"]
        generated = client.post(f"/datasets/{dataset_id}/runs/{run_id}/insights")
        assert generated.status_code == 200
        insight = generated.json()["themes"][0]["insight"]
        assert insight["status"] == "needs_review"
        assert insight["percentage"] == 100

        decision_path = f"/datasets/{dataset_id}/runs/{run_id}/insights/{insight['id']}"
        for status in ("confirmed", "dismissed", "needs_review"):
            decision = client.patch(decision_path, json={"status": status})
            assert decision.status_code == 200
            assert decision.json()["status"] == status

        saved = client.get(f"/datasets/{dataset_id}/themes", params={"method": "keywords"})
        assert saved.status_code == 200
        assert saved.json()["themes"][0]["insight"]["status"] == "needs_review"
    finally:
        if dataset_id is not None:
            with SessionLocal.begin() as session:
                session.execute(delete(Dataset).where(Dataset.id == dataset_id))
