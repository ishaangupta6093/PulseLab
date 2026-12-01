"""Create PulseLab foundation schema.

Revision ID: 0001_initial_schema
Revises:
"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_table(
        "datasets",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("source_filename", sa.String(255)),
        sa.Column("status", sa.String(32), server_default="created", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_datasets_user_id", "datasets", ["user_id"])
    op.create_table(
        "reviews",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "dataset_id",
            sa.Uuid(),
            sa.ForeignKey("datasets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("external_id", sa.String(255)),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("clean_text", sa.Text()),
        sa.Column("rating", sa.Float()),
        sa.Column("review_date", sa.DateTime(timezone=True)),
        sa.Column("metadata_json", sa.JSON()),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("embedding", Vector(384)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("dataset_id", "content_hash", name="uq_review_dataset_hash"),
    )
    op.create_index("ix_reviews_dataset_id", "reviews", ["dataset_id"])
    op.create_table(
        "analysis_runs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "dataset_id",
            sa.Uuid(),
            sa.ForeignKey("datasets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(32), server_default="queued", nullable=False),
        sa.Column("pipeline_version", sa.String(64), server_default="v1", nullable=False),
        sa.Column("model_config_json", sa.JSON()),
        sa.Column("error", sa.Text()),
        sa.Column("started_at", sa.DateTime(timezone=True)),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_analysis_runs_dataset_id", "analysis_runs", ["dataset_id"])
    op.create_table(
        "clusters",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "analysis_run_id",
            sa.Uuid(),
            sa.ForeignKey("analysis_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("label", sa.String(200)),
        sa.Column("cluster_type", sa.String(32)),
        sa.Column("review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("summary", sa.Text()),
    )
    op.create_index("ix_clusters_analysis_run_id", "clusters", ["analysis_run_id"])
    op.create_table(
        "cluster_reviews",
        sa.Column(
            "cluster_id",
            sa.Uuid(),
            sa.ForeignKey("clusters.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "review_id",
            sa.Uuid(),
            sa.ForeignKey("reviews.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("distance", sa.Float()),
        sa.Column("is_representative", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_table(
        "insights",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "analysis_run_id",
            sa.Uuid(),
            sa.ForeignKey("analysis_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("cluster_id", sa.Uuid(), sa.ForeignKey("clusters.id", ondelete="SET NULL")),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("recommendation", sa.Text()),
        sa.Column("supporting_review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("dataset_percentage", sa.Float()),
        sa.Column("representative_quotes", sa.JSON()),
        sa.Column("confidence_score", sa.Float()),
        sa.Column("evidence_quality", sa.String(32)),
        sa.Column(
            "validation_status", sa.String(32), server_default="needs_review", nullable=False
        ),
        sa.Column("lifecycle_status", sa.String(32)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_insights_analysis_run_id", "insights", ["analysis_run_id"])
    op.create_index("ix_insights_cluster_id", "insights", ["cluster_id"])
    op.create_table(
        "insight_evidence",
        sa.Column(
            "insight_id",
            sa.Uuid(),
            sa.ForeignKey("insights.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "review_id",
            sa.Uuid(),
            sa.ForeignKey("reviews.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("relevance", sa.Float()),
    )


def downgrade() -> None:
    for table in (
        "insight_evidence",
        "insights",
        "cluster_reviews",
        "clusters",
        "analysis_runs",
        "reviews",
        "datasets",
        "users",
    ):
        op.drop_table(table)
    op.execute("DROP EXTENSION IF EXISTS vector")
