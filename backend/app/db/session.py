import os

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker, declarative_base

from ..core.settings import settings

from . import schemas


engine = create_engine(
    settings.database_url.get_secret_value(),
    echo=True,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=15,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()