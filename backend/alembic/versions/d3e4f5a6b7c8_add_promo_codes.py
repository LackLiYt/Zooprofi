"""add promo codes

Revision ID: d3e4f5a6b7c8
Revises: c2d3e4f5a6b7
Create Date: 2026-08-17 16:50:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'd3e4f5a6b7c8'
down_revision: Union[str, None] = 'c2d3e4f5a6b7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "promo_codes",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("code", sa.Text(), nullable=False, unique=True),
        sa.Column("discount_type", sa.Text(), nullable=False, comment="percent | fixed"),
        sa.Column("discount_value", sa.Float(precision=10), nullable=False, comment="NUMERIC(10,2)"),
        sa.Column("min_order_total", sa.Float(precision=10), nullable=True),
        sa.Column("max_uses", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "promo_code_usages",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("promo_code_id", sa.BigInteger(), sa.ForeignKey("promo_codes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), sa.ForeignKey("auth.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=False), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("discount_amount", sa.Float(precision=10), nullable=False, comment="NUMERIC(10,2)"),
        sa.Column("used_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.add_column(
        "orders",
        sa.Column("promo_code_id", sa.BigInteger(), sa.ForeignKey("promo_codes.id", ondelete="SET NULL"), nullable=True),
    )


def downgrade() -> None:
    op.drop_constraint("fk_orders_promo_code_id_promo_codes", "orders", type_="foreignkey")
    op.drop_column("orders", "promo_code_id")
    op.drop_table("promo_code_usages")
    op.drop_table("promo_codes")