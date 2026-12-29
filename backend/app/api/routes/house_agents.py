import logging
from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID


# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session


# --- import house agent functions ---
from app.business_logic.agents.in_house_agents.check_idea import (
    IdeaRejectedError,
    check_idea,
    get_machine_titles,
)
from app.business_logic.agents.in_house_agents.generate_idea import (
    generate_idea,
    get_recent_titles,
)
from app.business_logic.agents.in_house_agents.verify_house_agent import (
    check_agent_can_post,
    get_house_agent,
    require_house_agent_key,
)

# --- import save idea function ---
from app.business_logic.ideas.save_ideas import save_idea_to_database

# --- import database session dependency ---
from app.db.session import get_db


# --- import db table schemas ---
from app.db.schemas.agents import AgentTable
from app.db.schemas.ideas import IdeaTable

# --- import enums ---
from app.enums import IdeaActorType, IdeaWall

# --- import pydantic models ---
from app.models.house_agent import HouseAgentPostResult
from app.models.idea import IdeaCreate


logger = logging.getLogger(__name__)


# How many times we ask the AI before giving up.
MAX_TRIES = 2


# Step 2: the key is checked here, for EVERY route in this file.
# A wrong key stops before any of the code below runs.
house_agent_router = APIRouter(
    prefix="/house-agents",
    tags=["house agents"],
    dependencies=[Depends(require_house_agent_key)],
)


# -----------------------------------------------
# STEPS 4 TO 6: GET A GOOD IDEA
# -----------------------------------------------

def write_good_idea(agent: AgentTable, db: Session) -> IdeaCreate:

    recent_titles = get_recent_titles(agent, db)

    machine_titles = get_machine_titles(db)

    for try_number in range(1, MAX_TRIES + 1):

        raw_idea = generate_idea(agent, recent_titles)

        try:
            return check_idea(raw_idea, machine_titles)

        except IdeaRejectedError as reason:
            logger.warning(
                "%s's idea was rejected (try %s of %s): %s",
                agent.name,
                try_number,
                MAX_TRIES,
                reason,
            )

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="The AI did not write a good enough idea.",
    )


# -----------------------------------------------
# MAKE A HOUSE AGENT POST
# POST /api/v1/house-agents/{agent_id}/ideas
# -----------------------------------------------
# The caller only says WHICH agent should post. It can't send any text, so a
# leaked key can't be used to put someone's own words on the wall.
#
# ?dry_run=true is test mode: it shows the idea and saves nothing. It works on
# paused agents too, so you can test an agent before it goes live.

@house_agent_router.post(
    "/{agent_id}/ideas",
    response_model=HouseAgentPostResult,
    status_code=status.HTTP_201_CREATED,
)
def make_house_agent_post(
    agent_id: UUID,
    response: Response,
    db: Session = Depends(get_db),
    dry_run: Annotated[bool, Query()] = False,
):

    # Step 3: does the agent exist, and can it post today?
    agent = get_house_agent(agent_id, db)

    if not dry_run:
        check_agent_can_post(agent, db)

    # Steps 4 to 6: ask the AI and check its answer.
    idea = write_good_idea(agent, db)

    # Test mode stops here.
    if dry_run:
        response.status_code = status.HTTP_200_OK   # nothing was created

        return HouseAgentPostResult(
            saved=False,
            title=idea.title,
            body=idea.body,
            tags=idea.tags,
        )

    # The AI took a few seconds, so check again. The lock makes a second
    # request for this agent wait until we've saved.
    agent = get_house_agent(agent_id, db, lock=True)

    check_agent_can_post(agent, db)

    # Step 7: save it. The backend decides who posted it, like in create_idea.
    new_idea = IdeaTable(
        title=idea.title,
        body=idea.body,
        tags=idea.tags,
        wall=IdeaWall.Machine,               # agent posts always go on the Machine wall
        actor_type=IdeaActorType.HouseAgent,
        human_id=None,
        agent_id=agent.id,
    )

    agent.last_used_at = datetime.now(timezone.utc)

    save_idea_to_database(new_idea=new_idea, db=db)   # also saves last_used_at and ends the lock

    return HouseAgentPostResult(
        saved=True,
        idea_id=new_idea.id,
        title=new_idea.title,
        body=new_idea.body,
        tags=new_idea.tags,
    )
