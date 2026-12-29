from uuid import UUID

from pydantic import BaseModel, Field


from ..enums import IdeaTag


# What the house agent route sends back.
# In test mode nothing is saved, so saved is False and idea_id is None.

class HouseAgentPostResult(BaseModel):

    saved: bool = Field(description="False in test mode.")

    idea_id: UUID | None = Field(default=None, description="The saved idea's id.")

    title: str

    body: str

    tags: list[IdeaTag]
