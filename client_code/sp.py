"""Snackpuncher's game, seen from Python: the world + your progress (one get_game call, cached), lookups the pages use,
and the bridge to the JavaScript engines (theme/assets/sp.js = window.SP, sp-play.js = the battle screen).

    sp.setup()               once at start-up: UI.api for the engines (window.SP_BRIDGE) and SP.host (toast, go)
    sp.game(force=False)     {"content": the world, "progress": your save or None}; also handed to the engines (SP.prime)
    sp.land(g, key)          a land dict;  sp.terr(g, tid) -> (territory, land) or (None, None)
    sp.stars_of(p, tid)      your stars on a territory (0-3)
    sp.set_progress(p)       after a server call returned a new save (buy_upgrade)
    sp.forget()              after reset_progress / sign-in changes
    sp.stars_text(n)         '★★☆' for Labels;  sp.sprouts_text(n) '🌱 1,234'
    sp.start_run(plan) / sp.run() / sp.run_all() / sp.end_run()   the workout run (Dialogs/RunPicker, RunSummary)
"""
import json

import anvil.js
import anvil.server
from anvil.js import window

from . import state

_cache: dict = {"game": None, "who": None}


def js_value(x):
    """Python -> a real JS object (not a proxy of a Python dict)."""
    return window.JSON.parse(json.dumps(x))


def _who():
    me = state.me()
    return me["id"] if me else "guest"


def _fetch():
    """The world and your save. The world alone is kept on the device, so the game also starts without a connection
    (as a guest, with what guests may play)."""
    store = window.localStorage
    try:
        g = anvil.server.call("get_game")
    except anvil.server.AppOfflineError:
        kept = store.getItem("sp_world")
        if not kept:
            raise
        return {"content": json.loads(kept), "progress": None}
    try:
        store.setItem("sp_world", json.dumps(g["content"]))
    except Exception as e:   # a full or blocked store: only the offline start is lost
        print("world not kept for offline: %r" % e)
    return g


def game(force=False):
    if force or _cache["game"] is None or _cache["who"] != _who():
        g = _fetch()
        _cache["game"], _cache["who"] = g, _who()
        window.SP.prime(js_value(g))
    return _cache["game"]


def forget():
    _cache["game"] = None
    window.SP.forget()


def set_progress(p):
    g = _cache["game"]
    if g is not None and p:
        g["progress"] = p
        window.SP.setProgress(js_value(p))


def set_settings(settings):
    g = _cache["game"]
    if g is not None and g.get("progress") and settings:
        g["progress"]["settings"] = settings
        window.SP.setProgress(js_value(g["progress"]))


# ---------------------------------------------------------------- workout runs (kept in the browser by sp.js: SP.run)
def start_run(plan):
    """Keep a plan from Game.plan_run as the current run (the battle engine follows it)."""
    keep = {k: plan.get(k) for k in ("started", "minutes", "seconds", "breaks", "warm", "cool", "steps")}
    keep["i"] = 0
    window.SP.setRun(js_value(keep))


def _py(js_obj):
    return json.loads(window.JSON.stringify(js_obj)) if js_obj else None


def run():
    """The run in progress (dict) or None."""
    return _py(window.SP.run())


def run_all():
    """The current run, finished or not (for the summary), or None."""
    return _py(window.SP.runAll())


def end_run():
    window.SP.endRun()


BODY = {"stand": "", "low": " · low impact", "seated": " · seated"}


def extra_name(g, tid):
    """The battles that are not on the map: training, the Daily, the Move of the week, Big Bun."""
    if tid.startswith("combo:"):
        own = (g.get("progress") or {}).get("combos") or []
        c = next((c for c in list(g["content"].get("combos") or []) + list(own) if c["key"] == tid[6:]), None)
        return "🍔 Big Bun: " + (c["name"] if c else "a combination")
    return {"training": "The Training Yard", "daily": "⚡ Daily Gauntlet", "weekly": "🥊 Move of the week"}.get(tid) or tid


def battle_row(g, r):
    """A logged battle (workout_stats "recent", run_summary "list") -> an Items/BattleRow item."""
    tt, _ = terr(g, r["territory"])
    name = tt["name"] if tt else extra_name(g, r["territory"])
    mins = round((r["seconds"] or 0) / 6) / 10
    if r.get("intensity") == "follow":
        meta = "%s · %s min · %d kcal · 🧍 Follow-along" % (state.ago(r["when"]), mins, round(r["kcal"] or 0))
        return {"name": name, "meta": meta, "stars": "", "n": 0}
    how = BODY.get(r.get("mode") or "stand", "")   # stars and records say which way they were won
    meta = "%s · %s min · %d kcal · %d%% · %s%s" % (state.ago(r["when"]), mins, round(r["kcal"] or 0),
                                                  round((r["accuracy"] or 0) * 100), r["intensity"], how)
    return {"name": name, "meta": meta, "stars": stars_text(r["stars"]), "n": int(r["stars"] or 0)}


def land(g, key):
    for L in g["content"]["lands"]:
        if L["key"] == key:
            return L
    return None


def terr(g, tid):
    for L in g["content"]["lands"]:
        for t in L["territories"]:
            if t["id"] == tid:
                return t, L
    return None, None


def stars_of(p, tid):
    e = (p or {}).get("terr", {}).get(tid)
    return (e or {}).get("stars", 0) or 0


def stars_text(n, most=3):
    n = int(n or 0)
    return "★" * n + "☆" * max(0, most - n)


def number(n):
    """1234 -> '1,234'."""
    return "{:,}".format(int(round(n or 0)))


def sprouts_text(n):
    return "🌱 " + number(n)


def who(g, key):
    return g["content"]["cast"].get(key) or {"name": key, "emoji": "❔"}


def scene_lines(g, key):
    """A story scene as rows for Items/SceneLine."""
    s = g["content"]["scenes"].get(key)
    if not s:
        return []
    out = []
    for speaker, text in s["lines"]:
        c = who(g, speaker)
        out.append({"emoji": c["emoji"], "name": "" if speaker == "narrator" else c["name"], "text": text,
                    "kind": "narrator" if speaker == "narrator" else "villain" if speaker == "king" else ""})
    return out


# ---------------------------------------------------------------- server calls for the engines (UI.api)
def _bridge(payload_json):
    """Called from JS. Always returns a JSON string: {"result": ...} or {"error": ...}."""
    p = json.loads(payload_json) if payload_json else {}
    try:
        call = anvil.server.call_s if p.get("quiet") else anvil.server.call
        result = _fetch() if p["fn"] == "get_game" else call(p["fn"], *(p.get("args") or []))
        if p["fn"] in ("finish_battle", "save_settings", "mark_scene"):
            _cache["game"] = None  # the battle changed your save: pages load it again
        return json.dumps({"result": result})
    except Exception as e:
        kind_of = type(e).__name__  # (some of Anvil's exception classes aren't in the validator's stubs)
        if kind_of == "SessionExpiredError":
            return json.dumps({"error": "Your session expired. Reload the page and sign in again.", "reload": True})
        if kind_of == "AppOfflineError":
            return json.dumps({"error": "You seem to be offline. Check your connection and try again."})
        if kind_of == "PermissionDenied":
            return json.dumps({"error": str(e) or "You don't have access to that."})
        print("bridge %s failed: %r" % (p.get("fn", ""), e))
        return json.dumps({"error": "Something went wrong. Please try again.", "detail": repr(e)[:300]})


def _toast(message, kind=""):
    state.toast(message, kind or None)


def _go(target_hash):
    """UI.go from an engine: the same address again reopens the page."""
    if window.location.hash == target_hash:
        from . import router  # (router imports this module)
        router.show()
    else:
        window.location.hash = target_hash


def _lifetime(feature=None):
    """The one-time offer, opened from the battle screen (more ghost links, the combo book)."""
    from . import lifetime
    lifetime.offer(feature)


def setup():
    window.SP_BRIDGE = _bridge
    window.SP.host = js_value({})
    window.SP.host["toast"] = _toast
    window.SP.host["go"] = _go
    window.SP.host["lifetime"] = _lifetime


def sync_me():
    """The engines read UI.me (who is playing): kept in step on every page change."""
    window.UI.me = js_value(state.me()) if state.me() else None
