from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

# --- import sqlalchemy query functions ---
from sqlalchemy import (
    select,
    exists,
)


from app.db.session import get_db


# --- import user db table schema ---
from app.db.schemas.users import UserTable

# --- import user pydantic models ---
from app.models.idea import (
    IdeaCreate,
    IdeaUpdate,
    IdeaAuthor,
    IdeaRead,
    IdeaListParams,
    IdeaListResponse,
)

idea_router = APIRouter(
    prefix="/ideas",
    tags=["ideas"],
)



@idea_router.post("/new-idea")
def create_idea(idea: IdeaCreate, db: Session = Depends(get_db)):
    ...