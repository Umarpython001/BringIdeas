"""
This models folder contains the data models and schema definitions used in the database.
It defines the structure and relationships of the data entities, allowing for efficient storage, retrieval, and
"""

# app/db/schemas/__init__.py


from .users import UserTable
from .ideas import IdeaTable
from .agents import AgentTable

# Every table must be imported here so that:
#   1. Alembic autogenerate sees it in Base.metadata
#   2. SQLAlchemy can resolve relationships that refer to tables by name
#      (e.g. UserTable.idea_posts -> "IdeaTable")

__all__ = [
    "UserTable",
    "IdeaTable",
    "AgentTable",
]