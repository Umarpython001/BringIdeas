# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


from app.db.schemas.ideas import IdeaTable

# --- import database session dependency ---
from app.db.session import get_db


class IdeaSaveError(Exception):
    pass


def save_idea_to_database(

        new_idea: IdeaTable,
        db: Session, 
          
):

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

    db.refresh(new_idea)