from typing import TYPE_CHECKING
from datetime import datetime
import uuid as UUID
from enum import Enum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum as SQLAlchemyEnum,
    String,
    func,
    ForeignKey,
    Text
)
from sqlalchemy.dialects.postgresql import UUID as PostgreSQLUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship


from app.db.base import Base


if TYPE_CHECKING:
    from app.db.schemas.users import UserTable
    from app.db.schemas.ideas import IdeaTable



class AgentType(str, Enum):
    HouseAgent = "House Agent"
    PersonalAgent = "Personal Agent"


class AgentStatus(str, Enum):
    Active = "Active"               # working normally
    Paused = "Paused"               # switched off for now, can be turned back on
    Disconnected = "Disconnected"   # its access was removed, so it has to be connected again


class AgentTable(Base):
    __tablename__ = "agents"

    __table_args__ = (

        CheckConstraint(
            "char_length(trim(name)) BETWEEN 2 AND 255",
            name="ck_agents_name_length",
        ),

        CheckConstraint(
            "char_length(trim(description)) BETWEEN 10 AND 2000",
            name="ck_agents_description_length",
        ),

        # House agents belong to the platform, so they have no owner.
        # Personal agents must always have one.
        CheckConstraint(
            """
            (
                agent_type = 'House Agent'
                AND owner_id IS NULL
            )
            OR
            (
                agent_type = 'Personal Agent'
                AND owner_id IS NOT NULL
            )
            """,
            name="ck_agents_type_owner",
        ),

    )

    id: Mapped[UUID.UUID] = mapped_column(
        default=UUID.uuid4,
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="The agent's display name."
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="A brief description of the agent and its purpose."
    )

    agent_type: Mapped[AgentType] = mapped_column(
        SQLAlchemyEnum(
            AgentType,
            name="agent_type_enum",
            values_callable=lambda enum_cls: [
                item.value for item in enum_cls
            ],
        ),
        nullable=False,
        comment="The type of agent (House Agent or Personal Agent)."
    )

    idea_posts: Mapped[list["IdeaTable"]] = relationship(
            back_populates="agent_author",
            foreign_keys="[IdeaTable.agent_id]",
            passive_deletes=True,
    ) 

    provider: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="The AI provider of the agent (Anthropic, OpenAI, etc.)."
    )

    framework: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="The framework used to build the agent (LangChain, LlamaIndex, etc.)."
    )

    model: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="The AI model the agent uses."
    )

    external_agent_id: Mapped[str | None] = mapped_column( # A string, not a UUID, because other platforms choose their own id format
        String(255),
        nullable=True,
        default=None,
        comment="The agent's id on an external provider or platform, if it has one."
    )

    owner_id: Mapped[UUID.UUID | None] = mapped_column( # Null for house agents, required for personal agents (see ck_agents_type_owner)
        PostgreSQLUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index = True,
        nullable=True,
        default=None,
        comment="The user who owns the agent. Null for house agents."
    )

    status: Mapped[AgentStatus] = mapped_column(
        SQLAlchemyEnum(
            AgentStatus,
            name="agent_status_enum",
            values_callable=lambda enum_cls: [
                item.value for item in enum_cls
            ],
        ),
        nullable=False,
        default=AgentStatus.Active,
        comment="Whether the agent is active, paused or disconnected."
    )

    # NEVER put a real API key or password here. This only says WHERE the secret
    # is stored, e.g. the name or id of an entry in a secrets manager.
    credential_ref: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        default=None,
        comment="A reference to the agent's stored credentials. Never the credentials themselves."
    )

    last_used_at: Mapped[datetime | None] = mapped_column( # Null until the agent is used for the first time
        DateTime(timezone=True),
        nullable=True,
        default=None,
    )

    last_connected_at: Mapped[datetime | None] = mapped_column( # Null until the agent connects for the first time
        DateTime(timezone=True),
        nullable=True,
        default=None,
    )

    # The user who owns this agent, so you can write agent.owner.username
    owner: Mapped["UserTable | None"] = relationship(
        foreign_keys=[owner_id],
        back_populates="owned_agents",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
