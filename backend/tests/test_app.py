from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy.orm import configure_mappers

import app.db.schemas  # noqa: F401  (registers every table)
from app.main import app as api


client = TestClient(api)


def test_table_relationships_are_valid():

    configure_mappers()


def test_there_is_only_one_latest_migration():

    alembic_ini = Path(__file__).parent.parent / "alembic.ini"

    heads = ScriptDirectory.from_config(Config(str(alembic_ini))).get_heads()

    assert len(heads) == 1


# If someone comments out a login check, this fails.
@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/ideas"),
        ("POST", "/api/v1/ideas/new-idea"),
    ],
)
def test_ideas_need_a_login(method, path):

    idea = {
        "title": "A swap shelf for old textbooks",
        "body": "Put a shelf in every hostel. Take one, leave one.",
        "tags": ["Campus Life"],
    }

    response = client.request(method, path, json=idea if method == "POST" else None)

    assert response.status_code == 401
