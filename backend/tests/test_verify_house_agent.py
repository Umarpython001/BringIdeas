from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.business_logic.agents.in_house_agents.verify_house_agent import (
    check_agent_can_post,
    get_house_agent,
    require_house_agent_key,
)
from app.db.schemas.agents import AgentStatus, AgentTable


def test_right_key_is_allowed():

    require_house_agent_key("test-house-agent-key")


@pytest.mark.parametrize("key", [None, "", "wrong-key"])
def test_wrong_or_missing_key_gets_401(key):

    with pytest.raises(HTTPException) as error:
        require_house_agent_key(key)

    assert error.value.status_code == 401


def test_unknown_agent_gets_404():

    db = MagicMock()
    db.scalar.return_value = None

    with pytest.raises(HTTPException) as error:
        get_house_agent(uuid4(), db)

    assert error.value.status_code == 404


def test_active_agent_can_post():

    db = MagicMock()
    db.scalar.return_value = 0   # posts today

    check_agent_can_post(AgentTable(id=uuid4(), status=AgentStatus.Active), db)


@pytest.mark.parametrize(
    ("agent_status", "posts_today", "expected_code"),
    [
        (AgentStatus.Paused, 0, 409),
        (AgentStatus.Disconnected, 0, 409),
        (AgentStatus.Active, 1, 429),
    ],
)
def test_agent_that_cannot_post(agent_status, posts_today, expected_code):

    db = MagicMock()
    db.scalar.return_value = posts_today

    with pytest.raises(HTTPException) as error:
        check_agent_can_post(AgentTable(id=uuid4(), status=agent_status), db)

    assert error.value.status_code == expected_code
