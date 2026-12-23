import base64
from datetime import datetime
from uuid import UUID


# =============================================================================
# cursor.py: a bookmark for the ideas feed
# =============================================================================
# A cursor means "I stopped at this idea". It holds two things about the last
# idea on a page:
#
#     created_at  -> where we are in time
#     id          -> the tie-breaker, if two ideas have the same created_at
#
# We join them into one string and base64-encode it, so it is safe in a URL:
#
#     "2026-12-22T22:47:58+00:00|6488d1db-..."   ->   "MjAyNi0xMi0yMlQ..."
#
# base64 is NOT encryption. Anyone can decode it, so never put a secret in it.
# =============================================================================


def make_cursor(created_at: datetime, idea_id: UUID) -> str:

    text = f"{created_at.isoformat()}|{idea_id}"

    return base64.urlsafe_b64encode(text.encode()).decode()


def read_cursor(cursor: str) -> tuple[datetime, UUID]:
    # Raises ValueError if the cursor is broken or someone made it up.

    text = base64.urlsafe_b64decode(cursor.encode()).decode()

    created_at_text, id_text = text.split("|")

    created_at = datetime.fromisoformat(created_at_text)

    if created_at.tzinfo is None:
        raise ValueError("The cursor's date has no timezone.")

    return created_at, UUID(id_text)
