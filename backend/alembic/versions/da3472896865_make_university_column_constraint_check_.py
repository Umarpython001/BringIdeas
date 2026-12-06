"""make university column constraint check for NULL or it should be > 5 if present

Revision ID: da3472896865
Revises: b38b236831f4
Create Date: 2026-11-29 01:00:26.217945

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'da3472896865'
down_revision: Union[str, Sequence[str], None] = 'b38b236831f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema.

    Remove the existing university constraint.
    """
    op.drop_constraint(
        "ck_profiles_university_length",
        "users",
        type_="check",
    )

    op.create_check_constraint(
        "ck_profiles_university_length",
        "users",
        """
        university IS NULL
        OR char_length(trim(university)) >= 5
        """,
    )


def downgrade() -> None:
    """Downgrade schema.
    
    Revert the university constraint to its previous state.
    """
    op.drop_constraint(
        "ck_profiles_university_length",
        "users",
        type_="check",
    )

    op.create_check_constraint(
        "ck_profiles_university_length",
        "users",
        "char_length(trim(university)) >= 5",
    )
