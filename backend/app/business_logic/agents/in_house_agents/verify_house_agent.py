# =============================================================================
# verify_house_agent.py: the security guard (steps 2 and 3 in the diagram)
# =============================================================================
# Step 2: is the CALLER allowed in?      -> require_house_agent_key
# Step 3: is this AGENT allowed to post? -> get_house_agent
#                                           check_agent_can_post
#
# The caller is the timer (or you, in Swagger). It proves itself with one
# secret key. The agent is only a row in the agents table, so it has no key.
# =============================================================================

import secrets
from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID


# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import Depends, HTTPException, status
from fastapi.security import APIKeyHeader
from sqlalchemy import func, select
from sqlalchemy.orm import Session


from app.core.settings import settings


# --- import db table schemas ---
from app.db.schemas.agents import AgentStatus, AgentTable, AgentType
from app.db.schemas.ideas import IdeaTable


# Reads the key from the "X-House-Agent-Key" header.
# auto_error=False means a missing key gives us None, so we choose the error.
house_agent_key_header = APIKeyHeader(name="X-House-Agent-Key", auto_error=False)


# -----------------------------------------------
# STEP 2: IS THE KEY RIGHT?
# -----------------------------------------------
# FastAPI runs this before the route, because the route will use
# Depends(require_house_agent_key). A wrong key never reaches the route.

def require_house_agent_key(
    sent_key: Annotated[str | None, Depends(house_agent_key_header)],
) -> None:

    # We forgot to put the key in .env. Let nobody in.
    if settings.HOUSE_AGENT_KEY is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="House agents are not set up.",
        )

    real_key = settings.HOUSE_AGENT_KEY.get_secret_value()

    # compare_digest takes the same time whether the first or the last letter
    # is wrong. With ==, an attacker could time the replies to guess the key.
    # .encode() is there because compare_digest can't handle every character
    # as text, but it can always handle bytes.
    if sent_key is None or not secrets.compare_digest(
        sent_key.encode(),
        real_key.encode(),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing house agent key.",
        )


# -----------------------------------------------
# STEP 3a: FIND THE AGENT
# -----------------------------------------------
# lock=True is for the moment just before we save. It makes a second request
# for the same agent wait its turn, so two requests can't both post.

def get_house_agent(
    agent_id: UUID,
    db: Session,
    lock: bool = False,
) -> AgentTable:

    query = select(AgentTable).where(
        AgentTable.id == agent_id,
        AgentTable.agent_type == AgentType.HouseAgent,
    )

    if lock:
        # populate_existing re-reads the row, in case the agent was paused
        # while we were waiting for the AI.
        query = query.with_for_update().execution_options(populate_existing=True)

    agent = db.scalar(query)

    # A personal agent gives the same 404, because it isn't a house agent.
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="House agent not found.",
        )

    return agent


# -----------------------------------------------
# STEP 3b: CAN IT POST RIGHT NOW?
# -----------------------------------------------

def check_agent_can_post(agent: AgentTable, db: Session) -> None:

    if agent.status != AgentStatus.Active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This house agent is not active.",
        )

    # Midnight today, in UTC.
    start_of_today = datetime.now(timezone.utc).replace(
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )

    posts_today = db.scalar(
        select(func.count())
        .select_from(IdeaTable)
        .where(
            IdeaTable.agent_id == agent.id,
            IdeaTable.created_at >= start_of_today,
        )
    )

    if posts_today >= settings.HOUSE_AGENT_DAILY_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="This house agent has reached its daily limit.",
        )
