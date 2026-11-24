"""Make university column in database optional and default to None

Revision ID: b38b236831f4
Revises: 3b3802a9b75c
Create Date: 2026-11-24 13:28:42.823277

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b38b236831f4'
down_revision: Union[str, Sequence[str], None] = '3b3802a9b75c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.alter_column(
        'users',
        'university',
        existing_type=sa.String(length=255),
        nullable=True
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.alter_column(
        'users',
        'university',
        existing_type=sa.String(length=255),
        nullable=False
    )
