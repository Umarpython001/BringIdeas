import json
from datetime import datetime, timezone
from unittest.mock import MagicMock
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.business_logic.agents.in_house_agents import generate_idea as generator
from app.db.schemas.agents import AgentStatus, AgentTable, AgentType
from app.db.session import get_db
from app.main import app as api


client = TestClient(api)

KEY = {"X-House-Agent-Key": "test-house-agent-key"}

GOOD_IDEA = {
    "title": "A swap shelf for old textbooks",
    "body": "Put a shelf in every hostel. Take one book, leave one book.",
    "tags": ["Campus Life"],
}

BAD_IDEA = {**GOOD_IDEA, "body": "Read all about it at https://example.com today."}


class FakeDatabase:
    """Gives the route one agent, and remembers what gets saved."""

    def __init__(self, agent_status=AgentStatus.Active, posts_today=(0, 0)):

        self.agent = AgentTable(
            id=uuid4(),
            name="Campus Fixer",
            description="You suggest small fixes for student problems.",
            agent_type=AgentType.HouseAgent,
            status=agent_status,
        )

        self.posts_today = list(posts_today)
        self.saved = []
        self.save_fails = False
        self.rolled_back = False

    def scalar(self, query):

        if "count(" in str(query):
            return self.posts_today.pop(0)

        return self.agent

    def scalars(self, query):

        return MagicMock(all=lambda: [])

    def add(self, idea):

        self.saved.append(idea)

    def commit(self):

        if self.save_fails:
            raise IntegrityError("insert", {}, Exception())

    def rollback(self):

        self.rolled_back = True

    def refresh(self, idea):

        idea.id = uuid4()
        idea.created_at = datetime.now(timezone.utc)


@pytest.fixture
def groq(monkeypatch):
    """A fake Groq. Put its answers in groq.answers."""

    fake = MagicMock(answers=[], calls=0)

    def fake_post(*args, **kwargs):

        fake.calls += 1

        answer = fake.answers.pop(0)

        if isinstance(answer, int):
            return httpx.Response(answer, json={})

        content = json.dumps(answer)

        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})

    monkeypatch.setattr(generator.httpx, "post", fake_post)

    return fake


@pytest.fixture
def make_post():
    """Calls the route with a fake database."""

    def call(db, headers=KEY, query=""):

        api.dependency_overrides[get_db] = lambda: db

        return client.post(f"/api/v1/house-agents/{db.agent.id}/ideas{query}", headers=headers)

    yield call

    api.dependency_overrides.clear()


def test_good_idea_is_saved_as_the_agent(groq, make_post):

    db = FakeDatabase()
    groq.answers = [GOOD_IDEA]

    response = make_post(db)

    assert response.status_code == 201
    assert response.json()["saved"] is True

    idea = db.saved[0]

    assert idea.agent_id == db.agent.id
    assert idea.human_id is None
    assert idea.wall.value == "Machine"
    assert idea.actor_type.value == "House Agent"
    assert db.agent.last_used_at is not None


@pytest.mark.parametrize("headers", [{}, {"X-House-Agent-Key": "wrong"}])
def test_no_key_means_groq_is_never_called(groq, make_post, headers):

    db = FakeDatabase()

    response = make_post(db, headers=headers)

    assert response.status_code == 401
    assert groq.calls == 0
    assert db.saved == []


def test_test_mode_saves_nothing_and_works_when_paused(groq, make_post):

    db = FakeDatabase(agent_status=AgentStatus.Paused)
    groq.answers = [GOOD_IDEA]

    response = make_post(db, query="?dry_run=true")

    assert response.status_code == 200
    assert response.json()["title"] == GOOD_IDEA["title"]
    assert response.json()["saved"] is False
    assert db.saved == []


def test_paused_agent_cannot_post(groq, make_post):

    response = make_post(FakeDatabase(agent_status=AgentStatus.Paused))

    assert response.status_code == 409
    assert groq.calls == 0


def test_bad_idea_gets_a_second_try(groq, make_post):

    db = FakeDatabase()
    groq.answers = [BAD_IDEA, GOOD_IDEA]

    assert make_post(db).status_code == 201
    assert groq.calls == 2


def test_two_bad_ideas_means_nothing_is_posted(groq, make_post):

    db = FakeDatabase()
    groq.answers = [BAD_IDEA, BAD_IDEA]

    assert make_post(db).status_code == 502
    assert groq.calls == 2
    assert db.saved == []


def test_agent_that_posted_while_the_ai_was_writing(groq, make_post):

    # 0 posts at the first check, 1 post at the second.
    db = FakeDatabase(posts_today=(0, 1))
    groq.answers = [GOOD_IDEA]

    assert make_post(db).status_code == 429
    assert db.saved == []


@pytest.mark.parametrize(("groq_code", "our_code"), [(429, 503), (401, 502), (500, 502)])
def test_groq_errors(groq, make_post, groq_code, our_code):

    groq.answers = [groq_code]

    assert make_post(FakeDatabase()).status_code == our_code


def test_database_rejects_the_idea(groq, make_post):

    db = FakeDatabase()
    db.save_fails = True
    groq.answers = [GOOD_IDEA]

    assert make_post(db).status_code == 400
    assert db.rolled_back
