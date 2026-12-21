from uuid import UUID

# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


# --- import auth dependency ---
from app.auth.verify_jwt import get_current_user_id

# --- import database session dependency ---
from app.db.session import get_db


# --- import db table schemas ---
from app.db.schemas.users import UserTable
from app.db.schemas.ideas import IdeaTable

# --- import enums ---
from app.enums import (
    IdeaWall, 
    IdeaActorType
)

# --- import idea pydantic models ---
from app.models.idea import (
    IdeaCreate,
    IdeaRead,
)

idea_router = APIRouter(
    prefix="/ideas",
    tags=["ideas"],
)


# -----------------------------------------------
# CREATE IDEA
# POST /api/v1/ideas/new-idea
# -----------------------------------------------

@idea_router.post("/new-idea", response_model=IdeaRead, status_code=status.HTTP_201_CREATED)
def create_idea(
    idea: IdeaCreate, 
    db: Session = Depends(get_db), 
    current_user_id: UUID = Depends(get_current_user_id)
):
    # By the time this function runs, get_current_user_id has already verified
    # the JWT. A missing, fake or expired token gets a 401 and never reaches
    # this code, so current_user_id is trustworthy.

    # 1. Make sure the author has a row in our users table. A valid token only
    #    proves they exist in Supabase's auth.users. Without this check, a
    #    missing row would hit the human_id foreign key and give a 500.
    author = db.get(UserTable, current_user_id)
    if author is None: # This means that the user does not exist in our users table in the database. This should not happen if the user is authenticated, but we handle it gracefully.
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    # 2. Build the row. title/body/tags come from the client;
    #    everything about WHO posted it is decided here on the server.
    new_idea = IdeaTable(
        title=idea.title,
        body=idea.body,
        tags=idea.tags,
        wall=IdeaWall.Hand,              # human posts always go on the Hand wall
        actor_type=IdeaActorType.Human,
        human_id=author.id,
        agent_id=None,
    )
    new_idea.human_author = author       # so the response can include the author

    # 3. Save it.
    db.add(new_idea)
    try:
        db.commit()
    except IntegrityError:
        # A DB constraint rejected the row. Undo the failed transaction so the
        # session is usable again, then tell the client.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The idea could not be saved.",
        )

    # 4. Reload the row to get the values the DATABASE filled in
    #    (created_at / updated_at come from server_default=now()).
    db.refresh(new_idea)

    # 5. Convert to the response schema while the session is still open.
    return IdeaRead.model_validate(new_idea)
