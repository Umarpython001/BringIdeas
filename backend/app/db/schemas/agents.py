from typing import TYPE_CHECKING
from datetime import datetime
import uuid as UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum as SQLAlchemyEnum,
    String,
    func,
    ForeignKey,
    Text
)
from sqlalchemy.dialects.postgresql import (
    UUID as PostgreSQLUUID,
    ARRAY
)
from sqlalchemy.orm import Mapped, mapped_column, relationship


from app.db.base import Base
from app.enums import IdeaTag, IdeaActorType, IdeaWall, IdeaStatus


if TYPE_CHECKING:
    from app.db.schemas.users import UserTable


class AgentTable(Base):
    __tablename__ = "agents"

    # We'll come to table constraints later, but for now, let's focus on the columns and their types.
    __table_args__ = (

        CheckConstraint(
            "char_length(trim(name)) BETWEEN 2 AND 255",
            name="ck_agents_name_length",
        ),

        CheckConstraint(
            "char_length(trim(description)) BETWEEN 10 AND 2000",
            name="ck_agents_description_length",
        ),

        CheckConstraint(
            """
            (
                wall = 'Hand'
                AND actor_type = 'Human'
                AND human_id IS NOT NULL
                AND agent_id IS NULL
            )
            OR
            (
                wall = 'Machine'
                AND actor_type IN ('House Agent', 'Personal Agent')
                AND human_id IS NULL
                AND agent_id IS NOT NULL
            )
            """,
            name="ck_agents_wall_actor_identity",
        ),

    )

    id: Mapped[UUID.UUID] = mapped_column(
        default=UUID.uuid4,
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment = "The name of the agent."
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment = "A brief description of the agent and it's purpose."
    )

    agent_type : Mapped[IdeaActorType] = mapped_column(
        SQLAlchemyEnum(
            IdeaActorType,
            name="idea_actor_type_enum",
            values_callable=lambda enum_cls: [
                item.value for item in enum_cls
            ],
        ),
        nullable=False,
        comment = "The type of agent (House Agent or Personal Agent)."
    )

    provider: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment = "The provider of the agent(Anthropic, OpenAI, etc.)."
    )

    owner_id: Mapped[UUID.UUID | None] = mapped_column(
        PostgreSQLUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        default=None
    )

    tags: Mapped[list[IdeaTag]] = mapped_column(
        ARRAY(
            SQLAlchemyEnum(
                IdeaTag,
                name="idea_tag_enum",
                values_callable=lambda enum_cls: [
                    item.value for item in enum_cls
                ],
            )
        ),
        nullable=False,
        default=list,

    )

    wall: Mapped[IdeaWall] = mapped_column(
        SQLAlchemyEnum(
            IdeaWall,
            name="idea_wall_enum",
            values_callable=lambda enum_cls: [
                item.value for item in enum_cls
            ],
        ),
        nullable=False,
    )

    actor_type: Mapped[IdeaActorType] = mapped_column(
        SQLAlchemyEnum(
            IdeaActorType,
            name="idea_actor_type_enum",
            values_callable=lambda enum_cls: [
                item.value for item in enum_cls
            ],
        ),
        nullable=False,
    )

    human_id: Mapped[UUID.UUID | None] = mapped_column( #Can be null if the actor_type is not Human
        PostgreSQLUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        default=None
    )

    agent_id: Mapped[UUID.UUID | None] = mapped_column( # Can be null if the actor_type is not HouseAgent or PersonalAgent
        PostgreSQLUUID(as_uuid=True),              # If the actor_type is HouseAgent or PersonalAgent, this field should contain the ID of the agent.
        nullable=True,
        default=None
    )


    human_author: Mapped["UserTable | None"] = relationship(
        back_populates="idea_posts",
        foreign_keys=[human_id],
        passive_deletes=True,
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
