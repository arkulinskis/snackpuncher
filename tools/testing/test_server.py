"""Server tests against the strict mock of Anvil (tools/testing/mock).

    python tools/testing/test_server.py          -> prints ALL OK, or the first failure

call(name, ...) runs a server function the way the browser does: by name, with require_user enforced,
and the reply must be JSON (a datetime or a row in a reply fails here, like it would break the page).
Add tests for every new server function: the happy path, bad input, and someone who isn't allowed.
"""
import datetime as dt
import importlib
import json
import os
import pathlib
import shutil
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
_tmp = pathlib.Path(tempfile.mkdtemp())
shutil.copytree(PROJECT / "server_code", _tmp / "app")
(_tmp / "app" / "__init__.py").write_text("")
os.environ["ANVIL_APP_YAML"] = str(PROJECT / "anvil.yaml")  # the mock's tables follow the app's own schema
sys.path[:0] = [str(HERE / "mock"), str(_tmp)]
import anvil.server  # noqa: E402
import anvil.users  # noqa: E402
import anvil.secrets  # noqa: E402
anvil.secrets.SECRETS["admin_emails"] = "admin@example.com"  # the App Secret, faked
from anvil.tables import app_tables as T  # noqa: E402

M = {p.stem: importlib.import_module("app." + p.stem) for p in sorted((PROJECT / "server_code").glob("*.py"))}
now = dt.datetime.now(dt.timezone.utc)


def call(name, *args):
    r = anvil.server.call(name, *args)
    json.dumps(r)  # strict: must be JSON-able
    return r


def as_user(row):
    anvil.users.CURRENT[0] = row
    anvil.server.session.use(row.get_id() if row is not None else None)


def denied(name, *args):
    try:
        call(name, *args)
    except anvil.server.PermissionDenied:
        return True
    return False


def ok(r, msg=""):
    assert isinstance(r, dict) and r.get("ok"), (msg, r)
    return r


def bad(r, msg=""):
    assert isinstance(r, dict) and r.get("ok") is False and r.get("error"), (msg, r)
    return r


def person(email, name=None, **kw):
    return T.users.add_row(email=email, enabled=True, signed_up=now, display_name=name, **kw)


# ---------------------------------------------------------------------------------- accounts
admin = person("admin@example.com", "The Admin")
ana = person("ana@example.com", "Ana")
bob = person("bob@example.com")

as_user(None)
assert call("get_me") is None
assert denied("update_profile", "X")
as_user(admin)
assert call("get_me")["is_admin"] is True, "ADMIN_EMAILS become admins on first sign-in"
as_user(ana)
me = call("get_me")
assert me["name"] == "Ana" and me["is_admin"] is False
assert ana["last_seen"] is not None
as_user(bob)
assert call("get_me")["name"] == "Bob", "a name comes from the email when none is set"
bad(call("update_profile", " x "))
assert ok(call("update_profile", "  Bob   Stone "))["me"]["name"] == "Bob Stone"

# ---------------------------------------------------------------------------------- feedback
as_user(None)
bad(call("submit_feedback", "bug", "hi"))
ok(call("submit_feedback", "bug", "The button is broken", "guest@example.com", {"page": "#home", "evil": "x" * 9999}))
fb = T.feedback.search()[0]
assert fb["name"] == "Guest" and fb["email"] == "guest@example.com" and "evil" not in fb["context"] and fb["status"] == "new"
for i in range(4):
    ok(call("submit_feedback", "idea", "Idea number %d" % i))
bad(call("submit_feedback", "idea", "One too many this hour"), "rate limit")
as_user(ana)
ok(call("submit_feedback", "nonsense-kind", "Signed-in feedback"))
assert T.feedback.get(message="Signed-in feedback")["kind"] == "other"
assert denied("list_feedback")
as_user(admin)
lst = call("list_feedback")
assert lst["counts"]["new"] == 6 and len(lst["items"]) == 6
fid = lst["items"][0]["id"]
ok(call("set_feedback_status", fid, "done", "Fixed it"))
assert call("list_feedback", "done")["items"][0]["note"] == "Fixed it"
bad(call("set_feedback_status", fid, "weird"))
bad(call("set_feedback_status", "nope", "done"))
ok(call("delete_feedback", fid))
assert len(call("list_feedback")["items"]) == 5

# ---------------------------------------------------------------------------------- admin
as_user(ana)
for fn, args in [("admin_overview", ()), ("list_users", ()), ("set_admin", (bob.get_id(), True)), ("demo_load", ()), ("demo_remove", ())]:
    assert denied(fn, *args), fn
as_user(admin)
ov = call("admin_overview")
assert ov["users"] == 3 and ov["admins"] == 1 and ov["feedback_new"] == 5
assert len(call("list_users")["users"]) == 3 and len(call("list_users", "bob")["users"]) == 1
ok(call("set_admin", bob.get_id(), True))
assert bob["is_admin"] is True
bad(call("set_admin", admin.get_id(), False), "can't remove your own admin")
ok(call("set_enabled", bob.get_id(), False))
assert bob["enabled"] is False
bad(call("set_enabled", admin.get_id(), False))
ok(call("set_enabled", bob.get_id(), True))
ok(call("set_admin", bob.get_id(), False))
assert bob["is_admin"] is False

# ---------------------------------------------------------------------------------- demo data
as_user(None)
g = call("get_game")
assert M["DemoData"].state() == "loaded" and g["progress"] is None, "demo loads on first visit; guests have no progress"
W = M["content"]
assert len(g["content"]["lands"]) == 10 and len(g["content"]["items"]) == 100 and len(g["content"]["categories"]) == 10
assert len(W.territory_ids()) == 50 and len(W.VILLAGERS) == 41
assert all(it["from"] in W.territory_ids() for it in W.ITEMS.values())
assert all(len(L["items"]) == 10 and len(L["territories"]) == 5 for L in W.LANDS)
assert all(set(L["moves"]) <= set(W.MOVES) and set(L["emphasis"]) <= set(L["moves"]) for L in W.LANDS)
assert all(k in W.SCENES for L in W.LAND_KEYS for k in ("arrive-" + L, "boss-" + L))
assert all(sp in W.CAST for s in W.SCENES.values() for sp, _ in s["lines"])
lena = T.users.get(email="lena.demo@example.com")
lena_save = T.saves.get(user=lena)["data"]
assert lena_save["story"] == 10 and len(lena_save["villagers"]) == 41 and "everpot" in lena_save["keys"], "a demo hero finished the journey"
rs = call("realm_stats")
assert rs["heroes"] == 0 and rs["rescued"] == 0   # example heroes don't count as real players
as_user(admin)
ok(call("demo_remove"))
assert M["DemoData"].state() == "removed" and not T.users.search(is_demo=True) and not T.saves.search() and not T.battles.search()
as_user(None)
call("get_game")
assert M["DemoData"].state() == "removed", "removed demo data doesn't come back by itself"
as_user(admin)
ok(call("demo_load"))
ok(call("demo_load"))
assert len(T.saves.search(is_demo=True)) == 5, "reloading replaces the demo instead of doubling it"


# ---------------------------------------------------------------------------------- the game
def battle(tid, hits=95, total=100, **kw):
    st = {"total": total, "hits": hits, "weak": 0, "max_combo": 30, "score": hits * 140, "seconds": 120, "flurry": 22,
          "moves": {"jab": 40, "duck": 20, "lean": 15, "uppercut": 20, "bogus": 99}, "intensity": "steady"}
    st.update(kw)
    return call("finish_battle", tid, st)


# guests: the Training Yard only, nothing stored
as_user(None)
r = ok(battle("training"))
assert r["guest"] and r["stars"] == 3 and r["progress"] is None
assert denied("finish_battle", "meadow-1", {})
bad(call("finish_battle", "nowhere-9", {}))
for fn, args in [("buy_upgrade", ("stew",)), ("save_settings", ({},)), ("mark_scene", ("arrive-meadow",)), ("workout_stats", ()),
                 ("reset_progress", ("NEW JOURNEY",))]:
    assert denied(fn, *args), fn

as_user(ana)
g = call("get_game")
p = g["progress"]
assert p["current"] == "meadow-1" and p["unlocked"] == ["meadow-1"] and p["sprouts"] == 0 and not p["forge"]
bad(battle("meadow-2"), "locked territory")
r = ok(battle("training"))
assert r["rewards"][0] == {"kind": "sprouts", "n": 30} and r["progress"]["training"] == 1
r = ok(battle("meadow-1", hits=80))
assert r["stars"] == 2 and r["cleared"] and r["first"]
kinds = [x["kind"] for x in r["rewards"]]
assert "villager" in kinds and {"kind": "item", "id": "meadow-seeds"} in r["rewards"] and {"kind": "item", "id": "meadow-herbs"} not in r["rewards"]
assert "meadow-2" in r["progress"]["unlocked"] and r["progress"]["current"] == "meadow-2"
first_sprouts = r["rewards"][0]["n"]
r = ok(battle("meadow-1", hits=98))
assert r["stars"] == 3 and {"kind": "item", "id": "meadow-herbs"} in r["rewards"] and "villager" not in [x["kind"] for x in r["rewards"]]
assert r["rewards"][0]["n"] < first_sprouts + 10, "replays pay about half"
r = ok(battle("meadow-2", hits=30))
assert r["stars"] == 0 and not r["cleared"] and "meadow-3" not in r["progress"]["unlocked"], "missing too much doesn't clear"
r = ok(battle("meadow-2", hits=90, failed=True))
assert not r["cleared"], "running out of vigor doesn't clear"
for t in ["meadow-2", "meadow-3", "meadow-4"]:
    ok(battle(t))
r = ok(battle("meadow-5", boss_down=False))
assert not r["cleared"], "a boss must go down"
r = ok(battle("meadow-5", boss_down=True))
assert r["cleared"] and {"kind": "key", "id": "ladle_broken"} in r["rewards"] and {"kind": "scene", "id": "boss-meadow"} in r["rewards"]
assert {"kind": "land", "id": "ember"} in r["rewards"] and r["progress"]["story"] == 1 and "ember-1" in r["progress"]["unlocked"]
assert r["progress"]["objective"] == W.OBJECTIVES[1]
assert len(T.battles.search(user=ana)) == 10, "every battle is logged"

# market + forge
bad(call("buy_upgrade", "nope"))
bad(call("buy_upgrade", "gauntlets"), "forge is cold before Granny")
sp = call("get_game")["progress"]["sprouts"]
r = ok(call("buy_upgrade", "stew"))
assert r["level"] == 1 and r["progress"]["sprouts"] == sp - 60 and r["progress"]["upgrades"]["stew"] == 1
save = T.saves.get(user=ana)["data"]
save["sprouts"] = 5
T.saves.get(user=ana)["data"] = save
bad(call("buy_upgrade", "pouch"), "not enough sprouts")

# settings
bad(call("save_settings", "x"))
bad(call("save_settings", {"weight": "heavy"}))
bad(call("save_settings", {"weight": 10}))
bad(call("save_settings", {"skin": "seeds"}), "skin not unlocked yet")
s = ok(call("save_settings", {"intensity": "beast", "seated": 1, "music": 3, "weight": "72.5", "evil": "x"}))["settings"]
assert s["intensity"] == "beast" and s["seated"] is True and s["music"] == 1.0 and s["weight"] == 72.5 and "evil" not in s
assert ok(call("save_settings", {"weight": ""}))["settings"]["weight"] is None

# scenes
bad(call("mark_scene", "nope"))
ok(call("mark_scene", "arrive-meadow"))
ok(call("mark_scene", "arrive-meadow"))
assert call("get_game")["progress"]["scenes"] == ["arrive-meadow"]

# a long way further: play out the journey with the real rules, then check the forge, skins and the ending
save = T.saves.get(user=ana)["data"]
import random as _r  # noqa: E402
M["DemoData"].play_out(save, 50, "steady", _r.Random(1), ana.get_id())
assert save["story"] == 10 and len(save["villagers"]) == 41 and "frost-5" in save["villagers"] and "everpot" in save["keys"]
for tid in W.territory_ids():  # three stars everywhere fills every collection
    M["Game"].apply_result(save, tid, M["Game"].clean_stats({"total": 100, "hits": 100, "seconds": 100, "boss_down": True}), ana.get_id())
assert len(save["items"]) == 100 and len(save["skins"]) == 11
save["sprouts"] = 5000
T.saves.get(user=ana)["data"] = save
assert ok(call("buy_upgrade", "gauntlets"))["level"] == 1, "the forge opens once Granny is free"
assert ok(call("save_settings", {"skin": "seeds"}))["settings"]["skin"] == "seeds"
p = call("get_game")["progress"]
assert p["current"] is None and p["forge"] and p["objective"] == W.OBJECTIVES[10] and p["stars_total"] == 150
assert p["bounty"] and not p["bounty"].endswith("-5")

# workout log
ws = call("workout_stats")
assert ws["totals"]["battles"] == 10 and ws["streak"] == 1 and len(ws["days"]) == 14 and abs(sum(ws["muscles"].values()) - 1) < 0.01
assert ws["tip"]["muscle"] in dict(W.MUSCLES) and len(ws["recent"]) == 10 and "bogus" not in ws["moves"]

# reset
bad(call("reset_progress", "yes"))
p = ok(call("reset_progress", "NEW JOURNEY"))["progress"]
assert p["story"] == 0 and p["unlocked"] == ["meadow-1"] and p["settings"]["intensity"] == "beast" and p["settings"]["skin"] == "classic"
assert call("workout_stats")["totals"]["battles"] == 10, "the workout log survives a new journey"

# the Daily Gauntlet: open to everyone signed in, first clear of the day pays and builds a streak
G = M["Game"]
as_user(None)
assert denied("finish_battle", "daily", {})
as_user(ana)
d = call("get_game")["progress"]["daily"]
assert d["land"] in W.LAND_KEYS and 1 <= d["n"] <= 4 and not d["done"] and d["streak"] == 0 and len(d["cal"]) == 14
assert G.daily_info(d["day"]) == G.daily_info(d["day"]), "the same battle for everyone today"
r = ok(battle("daily", hits=40))
assert not r["cleared"] and not r["progress"]["daily"]["done"], "a lost gauntlet doesn't count"
r = ok(battle("daily", hits=92))
assert r["cleared"] and r["first"] and {"kind": "daily", "streak": 1} in r["rewards"] and r["progress"]["daily"]["done"]
assert r["progress"]["daily"]["streak"] == 1 and r["progress"]["daily"]["cal"][-1]["done"]
paid = r["rewards"][0]["n"]
r = ok(battle("daily", hits=99, score=99999))
assert r["rewards"] == [{"kind": "sprouts", "n": 5}] and r["progress"]["daily"]["best"] == 99999, "replays: small pay, best score"
assert paid >= 40
assert T.battles.search(user=ana, territory="daily"), "the gauntlet is in the workout log"
save = {"daily": {"days": ["2026-01-01", "2026-01-02"], "best": {}}, "settings": {"weight": None}, "upgrades": {}, "sprouts": 0,
        "totals": {"battles": 0, "punches": 0, "kcal": 0.0, "seconds": 0}}
st = G.clean_stats({"total": 10, "hits": 10, "seconds": 60, "moves": {"jab": 10}})
rw, g2 = G.apply_daily(save, st, "2026-01-03")
assert {"kind": "daily", "streak": 3} in rw and rw[0]["n"] == 60, "the streak raises the pay"
assert G.daily_streak(["2026-01-01", "2026-01-02"], "2026-01-03") == 2, "yesterday's streak is still alive today"
assert G.daily_streak(["2026-01-01"], "2026-01-03") == 0, "a missed day ends it"


# ---------------------------------------------------------------------------------- phone as a punch sensor (pairing)
as_user(None)
assert denied("phone_link_open", "v=0 offer")
as_user(ana)
bad(call("phone_link_open", ""))
r = ok(call("phone_link_open", "v=0 offer-1"))
code = r["code"]
assert len(code) == 6 and r["seconds"] == 600
code2 = ok(call("phone_link_open", "v=0 offer-2"))["code"]
assert T.phone_links.get(code=code) is None and len(T.phone_links.search(user=ana)) == 1, "one pairing at a time"
code = code2
assert ok(call("phone_link_poll", code))["answer"] is None, "no answer yet"
as_user(None)   # the phone needn't sign in: the code is the key
bad(call("phone_link_offer", "ZZZZZZ"))
assert ok(call("phone_link_offer", code.lower()))["offer"] == "v=0 offer-2", "codes aren't case-sensitive"
ok(call("phone_link_answer", code, "v=0 answer"))
bad(call("phone_link_answer", code, "v=0 again"), "a code answers once")
bad(call("phone_link_offer", code), "an answered code is used up")
as_user(bob)
bad(call("phone_link_poll", code), "someone else's pairing")
as_user(ana)
assert ok(call("phone_link_poll", code))["answer"] == "v=0 answer"
bad(call("phone_link_poll", code), "the pairing is forgotten once picked up")
code3 = ok(call("phone_link_open", "v=0 offer-3"))["code"]
row = T.phone_links.get(code=code3)
row["created"] = row["created"] - __import__("datetime").timedelta(minutes=11)
as_user(None)
bad(call("phone_link_offer", code3), "codes run out after 10 minutes")

# ---------------------------------------------------------------------------------- admin: players
as_user(bob)
assert denied("admin_players")
as_user(admin)
pl = call("admin_players")
assert pl["total"] == 6 and any(x["email"] == "ana@example.com" for x in pl["players"])
assert call("admin_players", "lena")["players"][0]["story"] == 10
ov = call("admin_overview")
assert ov["players"] == 6 and ov["battles"] > 10

# ---------------------------------------------------------------------------------- 2026-12-26: body modes, sessions, Big Bun, ghosts
import base64  # noqa: E402
G, D, W2 = M["Game"], M["drills"], M["content"]
kim = person("kim@example.com", "Kim")
old = G.new_save()                       # a save from before this round has none of the new keys
old["settings"] = {"intensity": "beast", "seated": True, "nofail": False, "weight": 80, "music": 0.5, "sfx": 0.5, "skin": "classic", "passthrough": False}
old["terr"] = {"meadow-1": {"stars": 2, "best": 5000, "acc": .8, "plays": 3, "cleared_at": "2026-11-01T00:00:00+00:00"}}
old["villagers"], old["sprouts"], old["daily"] = ["meadow-1"], 77, {"days": ["2026-11-02"], "best": {}}
T.saves.add_row(user=kim, data=json.loads(json.dumps(old)), updated=now, is_demo=False)
as_user(kim)
g = call("get_game")
assert g["progress"]["terr"] == old["terr"] and g["progress"]["sprouts"] == 77 and g["progress"]["settings"]["seated"] is True
assert g["progress"]["settings"]["pace"] == 0 and g["progress"]["daily"]["total"] == 1
assert g["content"]["weekly"]["key"] and D.weekly("2026-12-26")["week"] == "2026-12-21" and D.weekly("2026-12-28")["key"] != D.weekly("2026-12-27")["key"]
ok(call("save_settings", {"seated": False, "low": True, "pace": 99, "lead": "R", "listen": False}))
s = call("get_game")["progress"]["settings"]
assert s["low"] and not s["seated"] and s["pace"] == 4 and s["lead"] == "R" and s["listen"] is False
assert call("save_settings", {"seated": True})["settings"]["low"] is False
stt = {"total": 40, "hits": 38, "weak": 0, "score": 9000, "seconds": 90, "moves": {"jab": 38}, "intensity": "steady", "mode": "seated"}
r = ok(call("finish_battle", "meadow-1", stt))
assert r["stars"] == 3 and r["progress"]["terr"]["meadow-1"]["stars_mode"] == "seated" and r["rewards"], "seated earns the same"
assert r["kcal"] < G.kcal_of(dict(G.clean_stats(stt), mode="stand"), 80)
assert call("workout_stats")["recent"][0]["mode"] == "seated"
for mins, lo, hi in ((5, 4, 6), (12, 10.5, 13.5), (20, 18, 22), (30, 28, 32)):      # sessions add up, for beginners and for finished heroes
    for cleared in (0, 1, 7, 23, 50):
        sv = G.new_save()
        for tid in W2.territory_ids()[:cleared]:
            sv["terr"][tid] = {"stars": 1}
        sv["training"] = 1 if cleared else 0
        pl = G.plan_steps(sv, "u", [], mins, "2026-12-26")
        assert lo <= pl["seconds"] / 60 <= hi and pl["warm"] and pl["cool"], (mins, cleared, pl["seconds"] / 60)
        assert all(G.is_unlocked(sv, x["tid"]) for x in pl["steps"])
# Big Bun and the Move of the week: rewards once, locked combinations stay locked while payments are on
won = dict(stt, boss_down=True)
assert ok(call("finish_battle", "combo:one-two-hook", won))["first"] and not call("finish_battle", "combo:one-two-hook", won)["first"]
assert ok(call("finish_battle", "weekly", stt))["first"] and call("finish_battle", "weekly", stt)["rewards"][0]["n"] == 6
bad(call("finish_battle", "combo:nope", won))
_was = M["Lifetime"].unlocked
M["Lifetime"].unlocked = lambda *a, **k: False
assert bad(call("finish_battle", "combo:double-jab", won))["lifetime"] and bad(call("save_combo", "x", [["jab", "lead"], ["hook", "rear"]]))["lifetime"]
lk = [c for c in call("get_game")["content"]["combos"] if c["locked"]]
assert len(lk) == 6 and all("steps" not in c for c in lk)
M["Lifetime"].unlocked = lambda *a, **k: True
assert not [c for c in call("get_game")["content"]["combos"] if c["locked"]]
own = ok(call("save_combo", "Mine", [["jab", "lead"], ["lean", "lead"], ["hook", "rear"]]))
assert own["progress"]["combos"][0]["steps"][2][2] == 3
bad(call("save_combo", "x", [["duck", "lead"], ["jab", "rear"]])), bad(call("save_combo", "x", "nope"))
ok(call("finish_battle", "combo:" + own["key"], won))
assert ok(call("delete_combo", own["key"]))["progress"]["combos"] == []
M["Lifetime"].unlocked = lambda *a, **k: False
# ghosts
rec = {"hits": [[1200, 2, -40, 100], [1300, 0, 0, 100]], "track": base64.b64encode(bytes(90)).decode(), "score": 9000, "acc": 95, "secs": 90,
       "combo": 20, "pace": 1, "mode": "seated", "intensity": "steady", "extra": "dropped"}
gh = ok(call("ghost_save", "meadow-1", rec, "Kim kim@example.com <b>"))["ghost"]
assert "@" not in gh["name"] and "<" not in gh["name"] and "extra" not in T.ghosts.get(token=gh["token"])["data"]
bad(call("ghost_save", "meadow-1", dict(rec, score=1)), "only a battle you just fought")
bad(call("ghost_save", "meadow-1", dict(rec, track="###"))), bad(call("ghost_save", "meadow-1", dict(rec, hits=[["a", 1, 1, 1]])))
bad(call("ghost_save", "meadow-1", dict(rec, hits=[[1, 1, 1, 1]] * 9000))), bad(call("ghost_save", "training", rec))
ok(call("ghost_save", "meadow-1", rec))
assert bad(call("ghost_save", "meadow-1", rec), "two at a time")["lifetime"]
as_user(None)
o = ok(call("ghost_open", gh["token"]))
assert "email" not in json.dumps(o) and "example.com" not in json.dumps(o) and o["rec"]["pace"] == 1
bad(call("ghost_open", "x" * 16)), bad(call("ghost_open", None))
assert denied("my_ghosts") and denied("ghost_delete", gh["token"]) and denied("ghost_save", "meadow-1", rec)
assert ok(call("finish_battle", "meadow-1", dict(stt, ghost=gh["token"])))["guest"]
assert denied("finish_battle", "meadow-2", dict(stt, ghost=gh["token"])), "a ghost opens only its own battle"
as_user(ana)
bad(call("ghost_delete", gh["token"]))
T.ghosts.get(token=gh["token"])["territory"] = "citadel-5"
v = ok(call("finish_battle", "citadel-5", dict(stt, ghost=gh["token"], boss_down=True)))
assert v["visiting"] and v["rewards"] == [] and "citadel-5" not in v["progress"]["terr"], "a friend's battle doesn't open the journey"
as_user(kim)
mg = call("my_ghosts")
assert len(mg["ghosts"]) == 2 and mg["limit"] == 2 and [x for x in mg["ghosts"] if x["token"] == gh["token"]][0]["fights"] == 2
T.ghosts.get(token=gh["token"])["expires"] = now - dt.timedelta(minutes=1)
bad(call("ghost_open", gh["token"]))
assert T.ghosts.get(token=gh["token"]) is None
ok(call("ghost_delete", mg["ghosts"][0]["token"] if mg["ghosts"][0]["token"] != gh["token"] else mg["ghosts"][1]["token"]))
M["Lifetime"].unlocked = _was
# the packaged Quest app
assert denied("admin_quest_package")
as_user(admin)
assert M["QuestStore"].assetlinks_data() == []
bad(call("admin_quest_package", {"package": "nope", "sha256": "x"}))
ok(call("admin_quest_package", {"package": "com.arvifun.snackpuncher", "sha256": ":".join(["AB"] * 32)}))
assert M["QuestStore"].assetlinks_data()[0]["target"]["package_name"] == "com.arvifun.snackpuncher"
ok(call("admin_quest_package", {"package": "", "sha256": ""}))
assert M["QuestStore"].assetlinks_data() == []

# ---------------------------------------------------------------------------------- Privacy & Terms
if "legal_server" in M:
    as_user(ana)
    st = call("legal_state")
    assert st["signedIn"] and st["accepted_version"] is None
    ok(call("legal_accept", st["version"], "signup"))
    assert ana["legal_source"] == "signup" and call("legal_state")["accepted_version"] == st["version"]

# ---------------------------------------------------------------------------------- orders, Snackdex and belts (goals.py)
R, GW = M["goals"], M["content"]
seen = []
for L in GW.LANDS:
    for k in L["enemies"]:
        assert k in R.SNACKS and k in R.PICS, k
        seen.append(k)
    assert set(R.BOSS[L["key"]]) == {"enter", "sig", "open", "hurt", "low", "down", "tell"}
for tid in GW.territory_ids():
    rows, walk = R.orders(tid), R.ladder(tid)
    assert len(rows) == 3 and walk and len(set(walk)) == len(walk), tid
    for o in rows:
        assert o["k"] != "kinds" or o["what"] in walk, (tid, "an order for a snack that doesn't walk there")
        assert o["k"] != "clean" or o["what"] in GW.LANDS[GW.split_tid(tid)[0]]["moves"], (tid, "an order for a move the land doesn't have")
    assert R.new_kind(tid) is None or R.new_kind(tid) in walk
assert sorted(R.FIRST) == sorted(set(seen)), "every snack is introduced somewhere"
eve = person("eve-orders@example.com")
as_user(eve)
g = call("get_game")
t1 = g["content"]["lands"][0]["territories"][0]
assert t1["orders"][0]["k"] == "combo" and g["progress"]["belt"]["n"] == 0 and g["progress"]["dex"] == {}
fought = {"total": 60, "hits": 55, "weak": 2, "max_combo": 30, "score": 9000, "seconds": 90, "moves": {"jab": 57}, "intensity": "steady",
          "facts": {"gold": 1, "vigor": 90, "perfect": 999, "kinds": {"fries": 12, "nope": 5}, "clean": {"jab": 9999}}}
r = ok(call("finish_battle", "meadow-1", fought))
kinds = [w["kind"] for w in r["rewards"]]
assert kinds.count("order") == 3 and "met" in kinds and "dex" in kinds, kinds
assert r["progress"]["dex"] == {"fries": 12} and sorted(r["progress"]["terr"]["meadow-1"]["orders"]) == [0, 1, 2]
money = r["progress"]["sprouts"]
r = ok(call("finish_battle", "meadow-1", fought))
assert "order" not in [w["kind"] for w in r["rewards"]] and r["progress"]["terr"]["meadow-1"]["orders"] == [0, 1, 2], "an order pays once"
lost = ok(call("finish_battle", "meadow-2", dict(fought, hits=5, weak=0, failed=True)))
assert not (lost["progress"]["terr"].get("meadow-2") or {}).get("orders"), "orders only count when the territory is won"
for junk in (None, [], {"kinds": [1], "clean": None, "vigor": "x", "gold": 1e400}):
    ok(call("finish_battle", "meadow-1", dict(fought, facts=junk)))

# ---------------------------------------------------------------------------------- every callable is covered by a permission check
# A callable that changes data without require_user / a C.require_* check is a security hole. List the public ones here.
PUBLIC = {"ghost_open", "log_client_error", "session_ping", "get_me", "submit_feedback", "get_game", "finish_battle", "realm_stats", "legal_state", "legal_accept", "phone_link_offer", "phone_link_answer", "lifetime_status", "lifetime_confirm"}
for name, (f, need) in sorted(anvil.server.CALLABLES.items()):
    if name in PUBLIC:
        continue
    assert need, "%s is callable by anyone: add require_user=True (or list it in PUBLIC in test_server.py)" % name

print("ALL OK (%d server functions)" % len(anvil.server.CALLABLES))
