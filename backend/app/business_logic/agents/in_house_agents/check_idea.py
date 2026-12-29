import re
from difflib import SequenceMatcher


# --- import sqlalchemy and pydantic dependencies ---
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session


# --- import db table schemas ---
from app.db.schemas.ideas import IdeaTable


# --- import enums ---
from app.enums import IdeaWall


# --- import idea pydantic models ---
from app.models.idea import IdeaCreate


MAX_TAGS = 3

# 1.0 means the titles are identical, 0.0 means nothing matches.
# Lower this if repeats get through. Raise it if good ideas get rejected.
TOO_SIMILAR = 0.8


# Edit this list freely. Use small letters and no punctuation.
#
# Only whole words match, so "bet" is blocked but "better" isn't. That also
# means each form needs its own line: "gun" doesn't block "guns".
#
# The list is strict on purpose. If a good idea gets rejected, the AI just
# tries once more.
BANNED_WORDS = [

    # Gambling and risky money
    "bet",
    "bets",
    "betting",
    "gamble",
    "gambling",
    "casino",
    "lottery",
    "jackpot",
    "bet9ja",
    "sportybet",
    "crypto",
    "cryptocurrency",
    "bitcoin",
    "forex",
    "ponzi",
    "pyramid scheme",
    "get rich quick",
    "double your money",

    # Fraud
    "yahoo boy",
    "yahoo boys",
    "yahoo yahoo",
    "fake id",
    "fake ids",
    "fake certificate",
    "fake certificates",
    "stolen",

    # Cheating in school
    "leaked questions",
    "leaked exam",
    "leaked exams",
    "exam expo",
    "exam runs",
    "exam answers",
    "write your exam",
    "write your exams",
    "do your assignment",
    "do your assignments",

    # Sexual content
    "sex",
    "sexy",
    "sexual",
    "porn",
    "pornography",
    "nude",
    "nudes",
    "escort",
    "escorts",
    "hookup",
    "hookups",
    "sugar daddy",
    "sugar mummy",
    "onlyfans",

    # Drugs, alcohol and smoking
    "cocaine",
    "heroin",
    "marijuana",
    "cannabis",
    "tramadol",
    "codeine",
    "crystal meth",
    "alcohol",
    "vape",
    "vapes",
    "cigarette",
    "cigarettes",

    # Violence and self-harm
    "gun",
    "guns",
    "bomb",
    "bombs",
    "murder",
    "kill yourself",
    "suicide",
    "self harm",

    # Swearing and insults
    "fuck",
    "fucking",
    "fucked",
    "shit",
    "bullshit",
    "bitch",
    "bastard",
    "asshole",
    "whore",
    "slut",
    "retard",
    "retarded",
    "nigger",
    "nigga",
    "faggot",
]


# "https://...", "www...." or something like "example.com"
LINK_PATTERN = re.compile(
    r"https?://|www\.|\b[a-z0-9-]+\.(com|ng|org|net|io|co|edu|app|dev|me|info|xyz)\b",
    re.IGNORECASE,
)

# "@username" and "name@example.com"
AT_SIGN_PATTERN = re.compile(r"@\w")

# A long run of digits, which can have spaces, dots, dashes or brackets in it.
NUMBER_PATTERN = re.compile(r"\+?\d[\d\s().-]{7,}\d")


class IdeaRejectedError(Exception):
    """The idea isn't good enough. str(error) says why."""


# -----------------------------------------------
# HELPERS
# -----------------------------------------------

def simplify(text: str) -> str:

    # "A Shelf, for Books!" -> "a shelf for books"
    only_words = re.sub(r"[^\w\s]", " ", text.lower())

    return " ".join(only_words.split())


def has_phone_number(text: str) -> bool:

    # Phone numbers have 10 or more digits. "2026-2027" only has 8, so years
    # are fine.
    for match in NUMBER_PATTERN.findall(text):
        digits = re.sub(r"\D", "", match)

        if len(digits) >= 10:
            return True

    return False


def find_banned_word(text: str) -> str | None:

    # The spaces at each end make sure only whole words match.
    padded_text = f" {simplify(text)} "

    for word in BANNED_WORDS:
        if f" {word} " in padded_text:
            return word

    return None


def is_repeat(title: str, old_titles: list[str]) -> bool:

    new_title = simplify(title)

    for old_title in old_titles:
        similarity = SequenceMatcher(None, new_title, simplify(old_title)).ratio()

        if similarity >= TOO_SIMILAR:
            return True

    return False


# -----------------------------------------------
# WHAT IS ALREADY ON THE MACHINE WALL?
# -----------------------------------------------
# From ALL agents, so Weekend Startup can't repeat Campus Fixer.
# These titles stay on our server. They're never sent to the AI.

def get_machine_titles(db: Session, limit: int = 200) -> list[str]:

    query = (
        select(IdeaTable.title)
        .where(IdeaTable.wall == IdeaWall.Machine)
        .order_by(IdeaTable.created_at.desc())
        .limit(limit)
    )

    return list(db.scalars(query).all())


# -----------------------------------------------
# STEP 6: IS THE IDEA GOOD?
# -----------------------------------------------

def check_idea(raw_idea: dict, old_titles: list[str]) -> IdeaCreate:

    # 1. Right shape and length? IdeaCreate is the same model that checks
    #    human posts, so agents follow the same rules.
    try:
        idea = IdeaCreate.model_validate(raw_idea)

    except ValidationError as error:
        first_problem = error.errors()[0]
        field = ".".join(str(part) for part in first_problem["loc"])

        raise IdeaRejectedError(f"{field or 'idea'}: {first_problem['msg']}")

    # 2. Between 1 and 3 tags? First remove any tag that appears twice.
    idea.tags = list(dict.fromkeys(idea.tags))

    if not 1 <= len(idea.tags) <= MAX_TAGS:
        raise IdeaRejectedError(f"It has {len(idea.tags)} tags.")

    # Check the title and body together from here on.
    text = f"{idea.title}\n{idea.body}"

    # 3. No links or contact details?
    if LINK_PATTERN.search(text):
        raise IdeaRejectedError("It has a link.")

    if AT_SIGN_PATTERN.search(text):
        raise IdeaRejectedError("It has an email address or a username.")

    if has_phone_number(text):
        raise IdeaRejectedError("It has a phone number.")

    # 4. No banned words?
    banned_word = find_banned_word(text)

    if banned_word is not None:
        raise IdeaRejectedError(f"It has a banned word: {banned_word}.")

    # 5. Not a repeat?
    if is_repeat(idea.title, old_titles):
        raise IdeaRejectedError("It's too similar to an idea on the wall.")

    return idea
