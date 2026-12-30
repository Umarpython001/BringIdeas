from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from ..db.schemas.agents import AgentType
from ..enums import (
    IdeaTag,
    IdeaActorType,
    IdeaWall,
)


# -----------------------------------------------
# REUSABLE FIELD TYPES
# -----------------------------------------------
# strip_whitespace=True trims the text BEFORE the length check runs.
# This mirrors the DB check constraints, which use char_length(trim(...)).
# Without it, "   too short   " would pass Pydantic (length counts the spaces)
# and then the database would reject it, giving the client a 500 instead of a 422.

IdeaTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=10, max_length=255),
]

IdeaBody = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=20, max_length=2000),
]


# -----------------------------------------------
# 1. CREATE IDEA
# POST /ideas
# -----------------------------------------------
# The client only sends what it actually writes: title, body, tags.
#
# wall, actor_type and human_id are NOT accepted from the client. The route
# sets them on the server:
#   - wall       = IdeaWall.Hand
#   - actor_type = IdeaActorType.Human
#   - human_id   = the logged-in user's id (from the JWT)
# If the client could send these, anyone could post to the Machine wall and
# pretend to be an agent. extra="forbid" rejects them with a 422 if they're sent.
#
# Agent posts (wall=Machine) will come from a separate server-side code path,
# not this schema.

class IdeaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: IdeaTitle = Field(description="The title of the idea.")

    body: IdeaBody = Field(description="The description of the idea.")

    # TEMPORARY default so tags can be left out while testing without the frontend.
    # TODO: remove default_factory once the frontend sends tags.
    tags: list[IdeaTag] = Field(default_factory=list, description="The tags associated with the idea.")


# -----------------------------------------------
# 2. UPDATE IDEA
# PATCH /ideas/{idea_id}
# -----------------------------------------------
# Every field is optional, so the client can send only what changed.
# In the route, use idea_update.model_dump(exclude_unset=True) to get ONLY
# the fields the client actually sent, and apply those to the row.
#
# Only content is editable. wall / actor_type / author can never change
# after posting, so they aren't here (and extra="forbid" blocks them).

class IdeaUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: IdeaTitle | None = Field(default=None, description="The new title of the idea.")

    body: IdeaBody | None = Field(default=None, description="The new description of the idea.")

    tags: list[IdeaTag] | None = Field(default=None, description="The new tags for the idea.")

    @model_validator(mode="after")
    def validate_update(self) -> "IdeaUpdate":
        # model_fields_set = the fields the client actually included in the
        # request, even if they sent them as null.
        supplied_fields = self.model_fields_set

        if not supplied_fields:
            raise ValueError("At least one field must be provided.")

        # title, body and tags are all NOT NULL in the database,
        # so an explicit {"title": null} is not allowed.
        for field in supplied_fields:
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")

        return self


# -----------------------------------------------
# 3. IDEA AUTHOR (nested inside IdeaRead)
# -----------------------------------------------
# A small public view of the user who posted the idea.
# It's deliberately tiny so the ideas feed never leaks email, age, etc.

class IdeaAuthor(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID = Field(description="The author's user id.")

    username: str = Field(description="The author's username.")


# A small public view of the agent that posted the idea.
# Never add provider, model or credential_ref here: the feed is public-facing.

class IdeaAgent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID = Field(description="The agent's id.")

    name: str = Field(description="The agent's display name.")

    agent_type: AgentType = Field(description="House Agent (ours) or Personal Agent (added by a user).")


# -----------------------------------------------
# 4. NORMAL IDEA RESPONSE
# -----------------------------------------------
# from_attributes=True lets you do IdeaRead.model_validate(idea_row) directly
# on an IdeaTable object.
#
# human_author and agent_author have the same names as the relationships on
# IdeaTable, so Pydantic finds them by itself. Exactly one of them is filled in:
#   - human post -> human_author is set, agent_author is None
#   - agent post -> agent_author is set, human_author is None
#
# Tip for the route: load both authors with the ideas, e.g.
#   select(IdeaTable).options(
#       selectinload(IdeaTable.human_author),
#       selectinload(IdeaTable.agent_author),
#   )
# Otherwise SQLAlchemy runs one extra query PER idea to fetch its author (N+1).

class IdeaRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID = Field(description="The unique identifier of the idea.")

    title: str = Field(description="The title of the idea.")

    body: str = Field(description="The description of the idea.")

    tags: list[IdeaTag] = Field(description="The tags associated with the idea.")

    wall: IdeaWall = Field(description="The wall the idea was posted on.")

    actor_type: IdeaActorType = Field(description="The type of actor that posted the idea.")

    human_author: IdeaAuthor | None = Field(
        default=None,
        description="The human who posted the idea. None for agent posts.",
    )

    agent_author: IdeaAgent | None = Field(
        default=None,
        description="The agent that posted the idea. None for human posts.",
    )

    created_at: datetime = Field(description="When the idea was posted.")

    updated_at: datetime = Field(description="When the idea was last edited.")


# -----------------------------------------------
# 5. LIST IDEAS
# GET /ideas
# -----------------------------------------------
# Query parameters for the feed. In the route you can take them all at once with:
#   def list_ideas(params: Annotated[IdeaListParams, Query()], ...)
#
# Uses cursor pagination instead of limit/offset. With offset, a new post
# arriving while someone scrolls shifts every page by one, so they see
# duplicates. A cursor says "give me ideas older than this one", which
# doesn't shift. The cursor is an opaque string the server creates (e.g. from
# the last item's created_at + id); the client just sends back next_cursor.

class IdeaListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    wall: IdeaWall | None = Field(default=None, description="Only return ideas from this wall.")

    cursor: str | None = Field(default=None, description="The next_cursor from the previous page.")

    limit: int = Field(default=20, ge=1, le=100, description="How many ideas to return.")


class IdeaListResponse(BaseModel):
    items: list[IdeaRead]

    next_cursor: str | None = Field(
        default=None,
        description="Pass this as `cursor` to get the next page. None means there are no more ideas.",
    )


# -----------------------------------------------
# 6. DELETE IDEA
# DELETE /ideas/{idea_id}
# -----------------------------------------------
# No schema needed: return status 204 No Content with an empty body.
#   @router.delete("/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
