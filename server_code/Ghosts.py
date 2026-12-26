"""A friend's ghost (2026-12-26): a recording of one battle's moves and timing (never a picture or a voice), shared by a link the
player makes. The link opens it for anyone who has it; there is no public list. A link ends after 30 days (a Daily Gauntlet
ghost at midnight UTC, when the battle changes) and can be deleted at any time.

Table `ghosts`: token, user, territory, name (only what the player typed), data (see clean), created, expires, fights.
"""
import base64
import binascii
import datetime as dt
import re
import secrets

import anvil.server
from anvil.tables import app_tables

from . import Lifetime
from . import common as C
from . import content as W

DAYS = 30
FREE_LINKS, PAID_LINKS = 2, 20
MAX_HITS, MAX_TRACK = 700, 30000    # moves in a battle; bytes of movement (5 times a second, 9 numbers of one byte)


def _int(v, lo, hi):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v:
        raise ValueError("number")
    return int(max(lo, min(hi, v)))


def clean(rec):
    """The recording, checked number by number. Raises ValueError when it isn't one."""
    if not isinstance(rec, dict):
        raise ValueError("shape")
    hits, track = rec.get("hits"), rec.get("track")
    if not isinstance(hits, list) or not 1 <= len(hits) <= MAX_HITS or not isinstance(track, str) or len(track) > MAX_TRACK * 4 // 3 + 4:
        raise ValueError("size")
    out = []
    for h in hits:     # [beat x 100, 0 miss / 1 weak / 2 hit, milliseconds early or late, points so far]
        if not isinstance(h, list) or len(h) != 4:
            raise ValueError("hit")
        out.append([_int(h[0], 0, 10 ** 6), _int(h[1], 0, 2), _int(h[2], -2000, 2000), _int(h[3], 0, 10 ** 7)])
    try:
        raw = base64.b64decode(track, validate=True)
    except (binascii.Error, ValueError):
        raise ValueError("track")
    if len(raw) % 9 or len(raw) > MAX_TRACK:
        raise ValueError("track")
    from . import drills
    return {"v": 1, "hits": out, "track": track, "score": _int(rec.get("score"), 0, 10 ** 7), "acc": _int(rec.get("acc"), 0, 100),
            "secs": _int(rec.get("secs"), 1, 1500), "combo": _int(rec.get("combo"), 0, 2000), "pace": _int(rec.get("pace") or 0, -4, 4),
            "mode": rec.get("mode") if rec.get("mode") in drills.BODY else "stand",
            "intensity": rec.get("intensity") if rec.get("intensity") in W.INTENSITY else "steady"}


def nickname(text):
    """Only what the player typed, short, without addresses or links."""
    s = re.sub(r"\S*(@|://|www\.|\.com)\S*", "", C.text(text, 60))
    return C.text(re.sub(r"[<>]", "", s), 20)


def find(token):
    if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{16}", token):
        return None
    r = app_tables.ghosts.get(token=token)
    if r is not None and (r["expires"] is None or r["expires"] <= C.now()):
        r.delete()
        return None
    return r


def _limit(user):
    return PAID_LINKS if Lifetime.unlocked(user) else FREE_LINKS


def _mine(user):
    now, out = C.now(), []
    for r in app_tables.ghosts.search(user=user):
        if r["expires"] is None or r["expires"] <= now:
            r.delete()
        else:
            out.append(r)
    return sorted(out, key=lambda r: r["created"], reverse=True)


def _public(r):
    d = r["data"]
    return {"token": r["token"], "territory": r["territory"], "name": r["name"] or "", "score": d["score"], "acc": d["acc"],
            "mode": d["mode"], "intensity": d["intensity"], "created": C.iso(r["created"]), "expires": C.iso(r["expires"]),
            "fights": int(r["fights"] or 0)}


@anvil.server.callable(require_user=True)
def ghost_save(tid, rec, name=""):
    """Make a link from the battle you've just finished."""
    user = C.require_user()
    if tid != "daily" and W.split_tid(tid) is None:
        return C.fail("Ghosts work for territories, bosses and the Daily Gauntlet.")
    try:
        data = clean(rec)
    except ValueError:
        return C.fail("That recording isn't complete. Fight the battle again and make the link right after it.")
    now = C.now()
    if not any(r["score"] == data["score"] and r["created"] and now - r["created"] < dt.timedelta(hours=2)
               for r in app_tables.battles.search(user=user, territory=tid)):
        return C.fail("Make the link right after the battle it belongs to.")
    if C.rate_limited("ghost", 20, 3600):
        return C.fail("That's a lot of links for one hour. Try again later.")
    mine, limit = _mine(user), _limit(user)
    if len(mine) >= limit:
        out = C.fail("You have %d ghost links, which is the most at once. Delete one on the Workout page first." % limit)
        return dict(out, lifetime="More ghost links") if limit < PAID_LINKS else out
    expires = now + dt.timedelta(days=DAYS)
    if tid == "daily":
        expires = dt.datetime.combine(now.date() + dt.timedelta(days=1), dt.time(0), tzinfo=dt.timezone.utc)
    r = app_tables.ghosts.add_row(token=secrets.token_urlsafe(12), user=user, territory=tid, name=nickname(name), data=data,
                                  created=now, expires=expires, fights=0)
    return C.ok(ghost=_public(r))


@anvil.server.callable
def ghost_open(token):
    """Anyone with the link: the recording, the name the maker typed, and when it ends."""
    if C.rate_limited("ghost_open", 120, 3600):
        return C.fail("Too many tries. Wait a little.")
    r = find(token)
    if r is None:
        return C.fail("This ghost has gone. Its link was deleted or has run out.")
    from . import Game
    return C.ok(ghost=_public(r), rec=r["data"],
                daily=Game.daily_info(C.now().date().isoformat()) if r["territory"] == "daily" else None)


@anvil.server.callable(require_user=True)
def my_ghosts():
    user = C.require_user()
    return {"ghosts": [_public(r) for r in _mine(user)], "limit": _limit(user)}


@anvil.server.callable(require_user=True)
def ghost_delete(token):
    user = C.require_user()
    r = find(token)
    if r is None or r["user"] != user:
        return C.fail("That link is already gone.")
    r.delete()
    return C.ok()
