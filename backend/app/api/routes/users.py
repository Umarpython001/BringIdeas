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
from app.models.user import (
    UserMe,
    UserPublic,
    UserUpdate,
    UserListResponse,
)

user_router = APIRouter(
    prefix="/users",
    tags=["users"],
)


@user_router.get("/all-users")
def all_users(db: Session = Depends(get_db)):

    # I want to get all users. just their ids and usernames

    stmt = select(UserTable.id, UserTable.username)

    all_users = db.execute(stmt).all()

    return all_users

    print("\n\n\n\n\n\n")
    print(type(users))
    # return {"users": users}
    print("\n\n\n\n\n\n")

    return "all users have been returned"

@user_router.get("/{user_name}")
def get_user(user_name: str, db: Session = Depends(get_db)):
    
    return {"user_name": user_name}