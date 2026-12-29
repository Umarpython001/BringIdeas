import pytest

from app.business_logic.agents.in_house_agents.check_idea import (
    IdeaRejectedError,
    check_idea,
)


def make_idea(**changes) -> dict:

    good_idea = {
        "title": "A swap shelf for old textbooks",
        "body": "Put a shelf in every hostel for the 2026-2027 session. Take one, leave one.",
        "tags": ["Campus Life"],
    }

    return {**good_idea, **changes}


def test_good_idea_passes():

    idea = check_idea(make_idea(), old_titles=["Paint the bus timetable on the wall"])

    assert idea.title == "A swap shelf for old textbooks"


def test_same_tag_twice_is_kept_once():

    idea = check_idea(make_idea(tags=["Tech", "Tech"]), old_titles=[])

    assert len(idea.tags) == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"title": "Too short"},
        {"body": "Too short"},
        {"tags": []},
        {"tags": ["Not a real tag"]},
        {"tags": ["Tech", "Business", "Health", "Creative"]},
        {"body": "Read more about this idea at https://example.com today."},
        {"body": "Read more about this idea at example.com today."},
        {"body": "Send a message to someone@school to join the group."},
        {"body": "Message @campusfixer to join the group this week."},
        {"body": "Call 0801 234 5678 to join the group this week."},
        {"body": "Start a small Betting club for the whole hostel."},
    ],
)
def test_bad_idea_is_rejected(changes):

    with pytest.raises(IdeaRejectedError):
        check_idea(make_idea(**changes), old_titles=[])


def test_word_that_only_contains_a_banned_word_passes():

    check_idea(make_idea(body="Abetting each other's bad habits is easy in a hostel."), old_titles=[])


@pytest.mark.parametrize(
    "body",
    [
        "Open a small casino in the common room on Fridays.",
        "Get the leaked questions before the test starts.",
        "Teach students how to trade forex every weekend.",
    ],
)
def test_banned_words_from_different_groups(body):

    with pytest.raises(IdeaRejectedError, match="banned word"):
        check_idea(make_idea(body=body), old_titles=[])


def test_similar_harmless_words_pass():

    body = "A better alphabet game that begins with a skills class and a gunmetal shelf."

    check_idea(make_idea(body=body), old_titles=[])


def test_repeat_is_rejected():

    with pytest.raises(IdeaRejectedError):
        check_idea(make_idea(), old_titles=["A Swap Shelf, for Old Textbooks!"])
