"""Phone as a punch sensor (2026-12-18): the TV (or computer) and a phone in your hand talk directly over WebRTC.
The server only passes the two connection notes once (the TV's offer, the phone's answer) through phone_links,
under a 6-character pairing code that lasts 10 minutes. After that the phone's punches go straight to the TV; nothing
about them reaches the server. The phone needn't be signed in: the code is the key, and it works once."""
import datetime as dt
import secrets

import anvil.server
from anvil.tables import app_tables

from . import common as C

CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"   # no 0/O, 1/I/L
CODE_LEN = 6
LIFETIME = dt.timedelta(minutes=10)
MAX_NOTE = 20000   # an SDP note with its ICE candidates is a few KB


def _fresh(row, now):
    return row is not None and row["created"] is not None and now - row["created"] < LIFETIME


def _clean(code):
    code = "".join(ch for ch in str(code or "").upper() if ch.isalnum())
    return code if len(code) == CODE_LEN and all(ch in CODE_CHARS for ch in code) else None


def _note(text):
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_NOTE:
        raise ValueError("That connection note isn't valid.")
    return text


@anvil.server.callable(require_user=True)
def phone_link_open(offer):
    """The TV: start a pairing with its offer note. Returns the code to type on the phone."""
    user = C.require_user()
    try:
        offer = _note(offer)
    except ValueError as e:
        return C.fail(str(e))
    now = C.now()
    for r in app_tables.phone_links.search(user=user):   # one pairing at a time per player
        r.delete()
    for r in app_tables.phone_links.search():            # and tidy up anyone's expired ones
        if not _fresh(r, now):
            r.delete()
    for _ in range(8):
        code = "".join(secrets.choice(CODE_CHARS) for _ in range(CODE_LEN))
        if app_tables.phone_links.get(code=code) is None:
            break
    else:
        return C.fail("Couldn't make a pairing code. Try again.")
    app_tables.phone_links.add_row(code=code, user=user, offer=offer, answer=None, created=now)
    return C.ok(code=code, seconds=int(LIFETIME.total_seconds()))


@anvil.server.callable
def phone_link_offer(code):
    """The phone: the TV's offer note for this code (once the phone has answered, the code is used up)."""
    code = _clean(code)
    row = app_tables.phone_links.get(code=code) if code else None
    if row is None or not _fresh(row, C.now()) or row["answer"]:
        return C.fail("That code isn't valid any more. Ask the TV for a new one.")
    return C.ok(offer=row["offer"])


@anvil.server.callable
def phone_link_answer(code, answer):
    """The phone: hand back its answer note. Works once per code."""
    code = _clean(code)
    row = app_tables.phone_links.get(code=code) if code else None
    if row is None or not _fresh(row, C.now()) or row["answer"]:
        return C.fail("That code isn't valid any more. Ask the TV for a new one.")
    try:
        row["answer"] = _note(answer)
    except ValueError as e:
        return C.fail(str(e))
    return C.ok()


@anvil.server.callable(require_user=True)
def phone_link_poll(code):
    """The TV: has the phone answered yet? Returns {answer} once, then forgets the pairing."""
    user = C.require_user()
    code = _clean(code)
    row = app_tables.phone_links.get(code=code) if code else None
    if row is None or row["user"] != user:
        return C.fail("That pairing has ended. Start a new one.")
    if not _fresh(row, C.now()):
        row.delete()
        return C.fail("The pairing code ran out. Start a new one.")
    if not row["answer"]:
        return C.ok(answer=None)
    answer = row["answer"]
    row.delete()
    return C.ok(answer=answer)
