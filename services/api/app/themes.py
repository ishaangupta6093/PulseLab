import re
from collections import Counter
from datetime import UTC, datetime
from math import sqrt
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.embeddings import MODEL, TOKEN_LIMIT, encode
from app.models import (
    AnalysisRun,
    Cluster,
    ClusterReview,
    Dataset,
    Insight,
    InsightEvidence,
    Review,
    User,
)

STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "could", "did",
    "do", "for", "from", "had", "has", "have", "i", "if", "in", "is", "it", "its", "me",
    "my", "of", "on", "or", "our", "so", "that", "the", "their", "them", "then", "there",
    "they", "this", "to", "too", "up", "us", "was", "we", "were", "what", "when", "where",
    "which", "who", "will", "with", "would", "you", "your",
}
TOKENS = re.compile(r"[^\W\d_]{2,}")
KEYWORD_THRESHOLD = 0.35
SEMANTIC_THRESHOLD = 0.60
MAX_REVIEWS = 1000
Method = Literal["keywords", "semantic"]
PIPELINES = {"keywords": "lexical-v1", "semantic": "minilm-v1"}
LOCAL_EMAIL = "local@pulselab.invalid"


def owned_dataset(session: Session, dataset_id: UUID) -> Dataset:
    dataset = session.scalar(
        select(Dataset).join(User).where(Dataset.id == dataset_id, User.email == LOCAL_EMAIL)
    )
    if dataset is None:
        raise HTTPException(404, "Dataset not found.")
    return dataset


def group_feedback(reviews: list[Review]) -> list[list[tuple[Review, float]]]:
    groups: list[list[tuple[Review, float]]] = []
    anchors: list[set[str]] = []
    for review in reviews:
        words = set(TOKENS.findall(review.text.lower())) - STOP_WORDS
        best_index = None
        best_score = 0.0
        for index, anchor in enumerate(anchors):
            common = len(words & anchor)
            if common < 2:
                continue
            score = common / sqrt(len(words) * len(anchor))
            if score >= KEYWORD_THRESHOLD and score > best_score:
                best_index, best_score = index, score
        if best_index is None:
            anchors.append(words)
            groups.append([(review, 1.0)])
        else:
            groups[best_index].append((review, best_score))
    return [group for group in groups if len(group) >= 2]


def group_semantic(reviews: list[Review]) -> list[list[tuple[Review, float]]]:
    vectors = encode([review.text for review in reviews])
    similarities = vectors @ vectors.T
    anchors: list[int] = []
    groups: list[list[tuple[Review, float]]] = []
    for index, review in enumerate(reviews):
        if anchors:
            scores = similarities[index, anchors]
            best = int(scores.argmax())
            score = float(scores[best])
            if score >= SEMANTIC_THRESHOLD:
                groups[best].append((review, min(1.0, score)))
                continue
        anchors.append(index)
        groups.append([(review, 1.0)])
    return [group for group in groups if len(group) >= 2]


def analyze(dataset_id: UUID, method: Method = "keywords") -> dict:
    with SessionLocal.begin() as session:
        dataset = owned_dataset(session, dataset_id)
        reviews = list(session.scalars(
            select(Review).where(Review.dataset_id == dataset.id)
            .order_by(Review.metadata_json["csv_line"].as_integer(), Review.id)
            .limit(MAX_REVIEWS + 1)
        ))
        if len(reviews) > MAX_REVIEWS:
            raise HTTPException(422, f"Theme analysis supports up to {MAX_REVIEWS:,} feedback rows.")
        if len(reviews) < 2:
            raise HTTPException(422, "Theme analysis needs at least two feedback rows.")
        started = datetime.now(UTC)
        model_config = {"review_count": len(reviews), "threshold": KEYWORD_THRESHOLD}
        if method == "semantic":
            groups = group_semantic(reviews)
            model_config.update(model=MODEL, threshold=SEMANTIC_THRESHOLD, max_tokens=TOKEN_LIMIT)
        else:
            groups = group_feedback(reviews)
        run = AnalysisRun(
            dataset_id=dataset.id, status="completed", pipeline_version=PIPELINES[method],
            model_config_json=model_config,
            started_at=started, finished_at=datetime.now(UTC),
        )
        session.add(run)
        session.flush()
        for group in groups:
            terms = Counter(
                word
                for review, _ in group
                for word in sorted(set(TOKENS.findall(review.text.lower())) - STOP_WORDS)
            )
            label = " / ".join(word for word, count in terms.most_common(3) if count >= 2)
            cluster = Cluster(
                analysis_run_id=run.id, cluster_type=method,
                label=label[:200] or "Related comments",
                review_count=len(group),
            )
            session.add(cluster)
            session.flush()
            evidence = sorted(group, key=lambda item: -item[1])
            session.add_all([
                ClusterReview(cluster_id=cluster.id, review_id=review.id, distance=1 - score,
                              is_representative=index < 3)
                for index, (review, score) in enumerate(evidence)
            ])
        session.flush()
        return serialize_run(session, run)


def latest(dataset_id: UUID, method: Method = "keywords") -> dict | None:
    with SessionLocal() as session:
        dataset = owned_dataset(session, dataset_id)
        run = session.scalar(
            select(AnalysisRun).where(AnalysisRun.dataset_id == dataset.id,
                                      AnalysisRun.pipeline_version == PIPELINES[method])
            .order_by(AnalysisRun.created_at.desc(), AnalysisRun.id).limit(1)
        )
        return serialize_run(session, run) if run else None


def generate_insights(dataset_id: UUID, run_id: UUID) -> dict:
    with SessionLocal.begin() as session:
        owned_dataset(session, dataset_id)
        run = session.scalar(
            select(AnalysisRun)
            .where(AnalysisRun.id == run_id, AnalysisRun.dataset_id == dataset_id,
                   AnalysisRun.status == "completed", AnalysisRun.pipeline_version.in_(PIPELINES.values()))
            .with_for_update()
        )
        if run is None:
            raise HTTPException(404, "Completed theme analysis not found.")
        existing = set(session.scalars(
            select(Insight.cluster_id)
            .where(Insight.analysis_run_id == run.id, Insight.kind == "theme_candidate")
        ))
        members: dict[UUID, list[tuple[UUID, str]]] = {}
        for cluster_id, review_id, quote in session.execute(
            select(ClusterReview.cluster_id, Review.id, Review.text)
            .join(Cluster, Cluster.id == ClusterReview.cluster_id)
            .join(Review, Review.id == ClusterReview.review_id)
            .where(Cluster.analysis_run_id == run.id)
            .order_by(ClusterReview.distance, Review.metadata_json["csv_line"].as_integer(), Review.id)
        ):
            members.setdefault(cluster_id, []).append((review_id, quote))
        total = run.model_config_json["review_count"]
        for cluster_id, comments in members.items():
            if cluster_id in existing:
                continue
            anchor = " ".join(comments[0][1].split())
            title = anchor if len(anchor) <= 120 else anchor[:119].rstrip() + "…"
            insight = Insight(
                analysis_run_id=run.id, cluster_id=cluster_id, kind="theme_candidate",
                title=title, supporting_review_count=len(comments),
                description=f"{len(comments)} of {total} comments were grouped with this example.",
                dataset_percentage=100 * len(comments) / total,
                validation_status="needs_review",
            )
            session.add(insight)
            session.flush()
            session.add_all([
                InsightEvidence(insight_id=insight.id, review_id=review_id)
                for review_id, _ in comments
            ])
        session.flush()
        return serialize_run(session, run)


class ReviewDecision(BaseModel):
    status: Literal["needs_review", "confirmed", "dismissed"]


def review_insight(dataset_id: UUID, run_id: UUID, insight_id: UUID, decision: ReviewDecision) -> dict:
    with SessionLocal.begin() as session:
        owned_dataset(session, dataset_id)
        insight = session.scalar(
            select(Insight).join(AnalysisRun, AnalysisRun.id == Insight.analysis_run_id)
            .where(Insight.id == insight_id, Insight.kind == "theme_candidate",
                   Insight.analysis_run_id == run_id, AnalysisRun.dataset_id == dataset_id)
            .with_for_update(of=Insight)
        )
        if insight is None:
            raise HTTPException(404, "Insight not found.")
        insight.validation_status = decision.status
        return {"id": insight.id, "status": insight.validation_status}


def serialize_run(session: Session, run: AnalysisRun) -> dict:
    clusters = list(session.scalars(
        select(Cluster).where(Cluster.analysis_run_id == run.id)
        .order_by(Cluster.review_count.desc(), Cluster.label, Cluster.id)
    ))
    quotes: dict[UUID, list[dict]] = {cluster.id: [] for cluster in clusters}
    evidence = session.execute(
        select(ClusterReview.cluster_id, Review)
        .join(Review, Review.id == ClusterReview.review_id)
        .join(Cluster, Cluster.id == ClusterReview.cluster_id)
        .where(Cluster.analysis_run_id == run.id, ClusterReview.is_representative)
        .order_by(ClusterReview.distance, Review.metadata_json["csv_line"].as_integer(), Review.id)
    )
    for cluster_id, review in evidence:
        quotes[cluster_id].append({
            "id": review.id, "text": review.text, "line": (review.metadata_json or {}).get("csv_line")
        })
    insights = {
        insight.cluster_id: {
            "id": insight.id, "title": insight.title, "description": insight.description,
            "status": insight.validation_status, "percentage": insight.dataset_percentage,
        }
        for insight in session.scalars(
            select(Insight)
            .where(Insight.analysis_run_id == run.id, Insight.kind == "theme_candidate")
        )
    }
    total = run.model_config_json["review_count"]
    return {
        "id": run.id,
        "review_count": total,
        "ungrouped_count": total - sum(cluster.review_count for cluster in clusters),
        "themes": [
            {"id": cluster.id, "label": cluster.label, "count": cluster.review_count,
             "quotes": quotes[cluster.id], "insight": insights.get(cluster.id)}
            for cluster in clusters
        ],
    }
