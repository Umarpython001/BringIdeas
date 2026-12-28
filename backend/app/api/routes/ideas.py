from typing import Annotated, Literal
from uuid import UUID

# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import select, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload


# --- import auth dependency ---
from app.auth.verify_jwt import get_current_user_id

# --- import cursor helpers ---
from app.api.cursor import make_cursor, read_cursor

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
    IdeaListResponse,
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
    # By the time this function runs, get_current_user_id has already verified the JWT. 
    # A missing, fake or expired token gets a 401 and never reaches this code, so current_user_id is trustworthy.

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


# -----------------------------------------------
# GET IDEAS (the feed)
# GET /api/v1/ideas
# -----------------------------------------------

@idea_router.get("", response_model=IdeaListResponse)
def get_ideas(
    db: Session = Depends(get_db),

    # Login check. No valid token -> 401, and nothing below ever runs.
    # current_user_id: UUID = Depends(get_current_user_id),

    wall: Annotated[Literal["Hand", "Machine", "Both"], Query()] = "Both",
    sort: Annotated[Literal["newest", "oldest"], Query()] = "newest",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,

    # The next_cursor from the previous page. Left out on the first page.
    cursor: Annotated[str | None, Query(max_length=200)] = None,
):

    
    # 1. Start with "select all ideas". selectinload fetches all the human
    #    authors in one extra query and all the agents in another, instead of
    #    one extra query per idea.
    query = select(IdeaTable).options(
        selectinload(IdeaTable.human_author),
        selectinload(IdeaTable.agent_author),
    )

    # 2. Only filter by wall if the client asked for a specific one.
    if wall != "Both":
        query = query.where(IdeaTable.wall == IdeaWall(wall))

    # 3. Sort by date. id is the tie-breaker, so ideas with the same created_at
    #    always come back in the same order.
    if sort == "newest":
        query = query.order_by(IdeaTable.created_at.desc(), IdeaTable.id.desc())
    else:
        query = query.order_by(IdeaTable.created_at.asc(), IdeaTable.id.asc())

    # 4. If we got a cursor, continue from where the last page stopped.
    #    tuple_ compares created_at first, and uses id only to break a tie.
    if cursor is not None:
        try:
            last_created_at, last_id = read_cursor(cursor)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid cursor.",
            )

        position = tuple_(IdeaTable.created_at, IdeaTable.id)
        last_position = tuple_(last_created_at, last_id)

        if sort == "newest":
            query = query.where(position < last_position)   # older than the last one
        else:
            query = query.where(position > last_position)   # newer than the last one

    # 5. Nothing has hit the database until this line runs the query.
    #    Ask for ONE extra idea. If it comes back, there is another page.
    ideas = db.scalars(query.limit(limit + 1)).all()

    has_more = len(ideas) > limit
    ideas = ideas[:limit]   # drop the extra one

    # 6. Bookmark the last idea on this page. None means "no more pages".
    next_cursor = None
    if has_more:
        last_idea = ideas[-1]
        next_cursor = make_cursor(last_idea.created_at, last_idea.id)

    return IdeaListResponse(
        items=[IdeaRead.model_validate(idea) for idea in ideas],
        next_cursor=next_cursor,
    )
