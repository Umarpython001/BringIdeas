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

from ..enums import Occupation


# -----------------------------------------------
# NOTE: there is no UserCreate schema.
# -----------------------------------------------
# Signup does NOT go through this API:
#   frontend -> supabase.auth.signUp() -> auth.users
#            -> make_public_user() trigger -> public.users
# Supabase owns passwords, so the backend never sees one. At signup the only
# validation is the DB CHECK constraints on the users table.


# -----------------------------------------------
# SHARED FIELD TYPES (used for INPUT only)
# -----------------------------------------------
# Each one matches the users table exactly:
#   - strip_whitespace mirrors char_length(trim(...)) in the CHECK constraints
#   - min_length mirrors the CHECK constraint minimum
#   - max_length mirrors the String(n) column size
# If you change a column or constraint, change the matching type here too.
#
# Response schemas (UserMe / UserPublic) use plain `str` on purpose: data that
# already exists in the DB (e.g. created by the signup trigger) must never
# fail validation just because an input rule got stricter later.

FirstName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=100),
]

LastName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=100),
]

# Letters, numbers, underscores and dots only: no spaces, @, emoji, etc.
Username = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=3,
        max_length=100,
        pattern=r"^[A-Za-z0-9_.]+$",
    ),
]

Age = Annotated[int, Field(ge=3, le=120)]

University = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=5, max_length=255),
]

OccupationOther = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=5, max_length=255),
]


# -----------------------------------------------
# 1. MY OWN PROFILE (private)
# GET /users/me
# -----------------------------------------------
# Everything about the logged-in user, including private fields (email, age).
# Only ever return this to the user it belongs to.

class UserMe(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID = Field(description="The unique identifier of the user.")

    first_name: str = Field(description="The user's first name.")

    last_name: str = Field(description="The user's last name.")

    username: str = Field(description="The user's username.")

    email: str = Field(description="The user's email address.")

    age: int = Field(description="The user's age.")

    university: str | None = Field(description="The user's university, if applicable.")

    occupation: Occupation = Field(description="The user's occupation.")

    occupation_other: str | None = Field(description="Details about the user's occupation, if applicable.")

    created_at: datetime = Field(description="When the user joined.")


# -----------------------------------------------
# 2. SOMEONE ELSE'S PROFILE (public)
# GET /users/{username}
# -----------------------------------------------
# What anyone is allowed to see. No email, no age.

class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID = Field(description="The unique identifier of the user.")

    first_name: str = Field(description="The user's first name.")

    last_name: str = Field(description="The user's last name.")

    username: str = Field(description="The user's username.")

    university: str | None = Field(description="The user's university, if applicable.")

    occupation: Occupation = Field(description="The user's occupation.")

    occupation_other: str | None = Field(description="Details about the user's occupation, if applicable.")

    created_at: datetime = Field(description="When the user joined.")


# -----------------------------------------------
# 3. UPDATE MY PROFILE
# PATCH /users/me
# -----------------------------------------------
# Every field is optional. In the route, use
#   user_update.model_dump(exclude_unset=True)
# to get ONLY the fields that should change.
#
# email is deliberately NOT here: email belongs to Supabase Auth. Changing it
# here would make public.users disagree with the login email. Email changes
# go through supabase.auth.updateUser() on the frontend.
#
# Occupation rules (mirrors the ck_profiles_other_occupation DB check):
#   - occupation = Other     -> occupation_other must be sent in the SAME request
#   - occupation = not Other -> occupation_other is cleared to None automatically
#
# What this schema CAN'T know is the user's current row. So one case still
# needs a check in the route: sending only {"occupation_other": null} while the
# user's saved occupation is Other. Check the merged values before committing
# (or catch the IntegrityError and return a 422).

class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_name: FirstName | None = Field(default=None, description="The user's first name.")

    last_name: LastName | None = Field(default=None, description="The user's last name.")

    username: Username | None = Field(default=None, description="The user's username.")

    age: Age | None = Field(default=None, description="The user's age.")

    university: University | None = Field(default=None, description="The user's university, or null to remove it.")

    occupation: Occupation | None = Field(default=None, description="The user's occupation.")

    occupation_other: OccupationOther | None = Field(default=None, description="Details about the user's occupation, if it is Other.")

    @model_validator(mode="after")
    def validate_update(self) -> "UserUpdate":
        # model_fields_set = the fields the client actually included in the
        # request, even if they sent them as null.
        supplied_fields = self.model_fields_set

        if not supplied_fields:
            raise ValueError("At least one field must be provided.")

        # These columns can be cleared with null. Everything else is NOT NULL.
        nullable_fields = {"university", "occupation_other"}

        for field in supplied_fields - nullable_fields:
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")

        if "occupation" in supplied_fields:
            if self.occupation == Occupation.Other:
                if self.occupation_other is None:
                    raise ValueError("Please specify your occupation in occupation_other.")
            else:
                # Not Other -> the details field no longer applies.
                # Assigning it also adds it to model_fields_set, so
                # model_dump(exclude_unset=True) will include occupation_other=None
                # and the route clears the old value in the DB.
                self.occupation_other = None

        return self


# -----------------------------------------------
# 4. GET ALL USERS
# GET /users
# -----------------------------------------------
# A list of OTHER people, so it uses UserPublic (never UserMe).

class UserListResponse(BaseModel):
    items: list[UserPublic]
    total: int = Field(ge=0)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)


# -----------------------------------------------
# 5. DELETE MY ACCOUNT
# DELETE /users/me
# -----------------------------------------------
# No schema needed: return status 204 No Content with an empty body.
#   @router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
#
# Delete the user from auth.users (Supabase admin API), not just public.users.
# Deleting only public.users leaves a working login with no profile.
