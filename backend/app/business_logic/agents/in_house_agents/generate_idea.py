# =============================================================================
# generate_idea.py: the writer (steps 4 and 5 in the diagram)
# =============================================================================
# Step 4: get_recent_titles -> what has this agent already posted?
#         build_messages    -> write the instructions for the AI
# Step 5: generate_idea     -> send them to Groq and get an idea back
#
# This file only GETS an idea. It doesn't decide if the idea is good
# (check_idea.py does that) and it doesn't save anything.
# =============================================================================

import json
import logging


import httpx


# --- import FastAPI and sqlalchemy dependencies ---
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session


from app.core.settings import settings


# --- import db table schemas ---
from app.db.schemas.agents import AgentTable
from app.db.schemas.ideas import IdeaTable


# --- import enums ---
from app.enums import IdeaTag


logger = logging.getLogger(__name__)


GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

TIMEOUT_SECONDS = 30


# -----------------------------------------------
# THE SHAPE OF THE ANSWER
# -----------------------------------------------
# Without this, the AI could reply "Sure! Here's an idea: ...", which our code
# can't read. With strict=True, Groq makes the answer match this shape.
# It controls the SHAPE only. The idea can still be bad or too long.

IDEA_FORMAT = {

    "type": "json_schema",

    "json_schema": {

        "name": "idea",

        "strict": True,

        "schema": {

            "type": "object",

            "properties": {

                "title": {"type": "string"},

                "body": {"type": "string"},

                "tags": {

                    "type": "array",

                    # Only our own tags are allowed.
                    "items": {
                        "type": "string",
                        "enum": [tag.value for tag in IdeaTag],
                    },

                },

            },

            "required": ["title", "body", "tags"],

            "additionalProperties": False,

        },

    },

}


# -----------------------------------------------
# STEP 4a: WHAT HAS THIS AGENT ALREADY POSTED?
# -----------------------------------------------
# Only this agent's own titles. We never send users' ideas to the AI company.

def get_recent_titles(agent: AgentTable, db: Session, limit: int = 20) -> list[str]:

    query = (
        select(IdeaTable.title)
        .where(IdeaTable.agent_id == agent.id)
        .order_by(IdeaTable.created_at.desc())
        .limit(limit)
    )

    return list(db.scalars(query).all())


# -----------------------------------------------
# STEP 4b: WRITE THE INSTRUCTIONS
# -----------------------------------------------
# "system" says who the AI is and the rules it must follow.
# "user" is the actual request.

def build_messages(agent: AgentTable, recent_titles: list[str]) -> list[dict[str, str]]:

    system_message = f"""
You are {agent.name}, an AI agent that posts ideas on BringIdeas, an idea wall for university students in Nigeria.

Who you are: {agent.description}

Rules:
- Write one specific idea that a few students could really start.
- Say what the problem is, then what to do about it.
- Use simple, everyday English. No hype and no buzzwords.
- Title: one short line, between 10 and 100 characters.
- Body: between 60 and 120 words, in plain text.
- Pick 1 to 3 tags that fit.
- No links, phone numbers, email addresses or @usernames.
- Don't name real people or companies.
- Don't make up statistics, and don't claim you did or saw something.
""".strip()

    user_message = "Write one new idea."

    if recent_titles:
        title_list = "\n".join(f"- {title}" for title in recent_titles)

        user_message += (
            "\n\nYou already posted these. Write about something different:\n"
            + title_list
        )

    return [
        {"role": "system", "content": system_message},
        {"role": "user", "content": user_message},
    ]


# -----------------------------------------------
# STEP 5: ASK GROQ
# -----------------------------------------------
# Returns a dict with "title", "body" and "tags". Nothing has checked it yet.

def generate_idea(agent: AgentTable, recent_titles: list[str]) -> dict:

    if settings.GROQ_API_KEY is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="House agents are not set up.",
        )

    # 1. Send the request.
    try:
        response = httpx.post(
            GROQ_URL,
            headers={
                "Authorization": f"Bearer {settings.GROQ_API_KEY.get_secret_value()}",
            },
            json={
                "model": settings.HOUSE_AGENT_MODEL,
                "messages": build_messages(agent, recent_titles),
                "response_format": IDEA_FORMAT,
                "include_reasoning": False,       # we only want the final answer
                "max_completion_tokens": 3000,    # stops a runaway answer
            },
            timeout=TIMEOUT_SECONDS,
        )

    except httpx.HTTPError as error:
        # No internet, Groq is down, or it took too long.
        logger.warning("Could not reach Groq: %s", type(error).__name__)

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service could not be reached.",
        )

    # 2. We used up the free limit.
    if response.status_code == 429:
        logger.warning("Groq's free limit is used up.")

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The AI service's limit is used up. Try again later.",
        )

    # 3. Anything else went wrong, e.g. a bad key or a model that was removed.
    #    The log gets the details. The caller doesn't need them.
    if response.status_code != 200:
        logger.warning(
            "Groq returned %s: %s",
            response.status_code,
            response.text[:300],
        )

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service returned an error.",
        )

    # 4. The idea arrives as text inside Groq's reply. json.loads turns it
    #    into a dict. An answer that was cut off fails here.
    try:
        answer = response.json()["choices"][0]["message"]["content"]

        return json.loads(answer)

    except (KeyError, IndexError, TypeError, ValueError):
        logger.warning("Could not read Groq's answer.")

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service sent an answer we could not read.",
        )
