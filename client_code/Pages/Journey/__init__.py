import datetime

from anvil import *
import anvil.js

from ._anvil_designer import JourneyTemplate
from ... import router, sp, state

BANTER = [
    ("pickles", "Remember: green ring, left fist. Red ring, right fist. Gold, whatever you like."),
    ("brocco", "Today I shall be extremely brave. From back here."),
    ("pickles", "Duck with your back straight. Your knees will thank you. Mine would, if I had knees."),
    ("brocco", "A true knight stretches before battle. I have stretched. I am now four and a quarter inches."),
    ("pickles", "If your arms are tired, pick a land with more ducking. Variety, hero. Variety."),
    ("brocco", "Have you considered a bigger sword? No? Just fists? Bold."),
    ("pickles", "Water. Drink some. I am mostly brine, so I know these things."),
    ("brocco", "I have composed a ballad about our victories. It is mostly about me."),
]


class Journey(JourneyTemplate):
    """#journey, #journey/<land> (Operate; the home page for players): the current quest + Continue, the party's
    quip, quest items, the map of the ten lands (Components/LandMap), the chosen land's five territories, the
    Training Yard and the village, and the Chronicle (every story scene seen so far)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.sel = args[0] if args else None
        state.heading(self.title, 1)
        self.land_map.add_event_handler("land_picked", self._picked)
        self.g = sp.game(force=True)
        self._draw()

    def _draw(self):
        g = self.g
        c, p = g["content"], g["progress"]
        me = state.me() or {}
        cur_land = p["current"].split("-")[0] if p.get("current") else "citadel"
        if not self.sel or not sp.land(g, self.sel):
            self.sel = cur_land
        L = sp.land(g, self.sel)
        is_open = L["territories"][0]["id"] in p["unlocked"]

        self.title.text = "%s's journey" % ((me.get("name") or "Hero").split(" ")[0])
        self.sprouts.text = sp.sprouts_text(p["sprouts"])
        self.c_stars.text = "★ %d / 150" % p["stars_total"]
        self.c_items.text = "🎒 %d / 100" % len(p["items"])
        self.c_people.text = "🏘️ %d / 41" % len(p["villagers"])

        b = p.get("belt")
        if b:
            self.belt_text.text = "🥋 %s%s" % (b["name"], ". %d more for the %s: stars, chef's orders and Snackdex medals count" % (b["need"] - b["points"], b["next"].lower()) if b["next"] else ", the highest there is")
            self.belt_bar.style["width"] = "%d%%" % (100 * (b["points"] - b["from"]) / max(1, b["need"] - b["from"]) if b["next"] else 100)
            state.set_attr(self.belt_meter, "aria-label", "%d of %d points" % (b["points"], b["need"]))

        # the quest
        self.objective.text = p["objective"]
        b = BANTER[(datetime.date.today().day + p["stars_total"]) % len(BANTER)]
        w = sp.who(g, b[0])
        self.who_emoji.text, self.who_name.text, self.who_line.text = w["emoji"], w["name"], b[1]
        self.keys_box.visible = bool(p["keys"])
        self.keys_panel.items = [{"text": c["key_items"][k]["emoji"] + " " + c["key_items"][k]["name"],
                                  "title": c["key_items"][k]["blurb"]} for k in p["keys"]]
        cur_t, _ = sp.terr(g, p["current"]) if p.get("current") else (None, None)
        if not p.get("training"):
            self.quest_go_text.text, href = "Start with training", router.href("play", "training")
        elif cur_t:
            self.quest_go_text.text, href = "Fight on: " + cur_t["name"], router.href("play", p["current"])
        else:
            self.quest_go_text.text, href = "Chase the last treasures", "#satchel"
        state.set_attr(self.quest_go, "href", href)

        # the map + the chosen land
        self.land_map.draw(c, p, self.sel)
        self.land_emoji.text = L["emoji"]
        self.land_name.text = L["name"]
        self.land_meta.text = "Land %d of 10 · %s" % (L["index"] + 1, L["element"])
        self.moves_panel.items = [{"text": c["moves"][m]["icon"] + " " + c["moves"][m]["name"], "title": c["moves"][m]["how"],
                                   "gold": m in L["emphasis"]} for m in L["moves"]]
        self.land_blurb.text = L["blurb"]
        self.terrs_box.visible = is_open
        self.shroud.visible = not is_open
        if is_open:
            self.terrs_panel.items = [self._row(t, L, p, c) for t in L["territories"]]
        elif L["index"] > 0:
            prev = c["lands"][L["index"] - 1]
            self.shroud_text.text = "Defeat %s to open %s." % (prev["boss"]["name"], L["name"])

        self.village_text.text = "%s home. Spend sprouts at the market%s" % (
            state.plural(len(p["villagers"]), "villager is", "villagers are"),
            " and Granny's forge." if p.get("forge") else ". The forge opens once Granny Marrow is free.")

        seen = [k for k in c["scenes"] if k in p["scenes"]]
        self.scenes_panel.items = [{"title": c["scenes"][k]["title"], "lines": sp.scene_lines(g, k)} for k in seen]
        self.no_scenes.visible = not seen
        self._draw_run()
        self._draw_daily(p.get("daily"))

    def _draw_daily(self, d):
        """The Daily Gauntlet card: today's battle (the same for everyone), your streak and the last 14 days."""
        self.daily_card.visible = bool(d)
        if not d:
            return
        where = "%s %s, territory %d" % (d["emoji"], d["land_name"], d["n"])
        if d["done"]:
            self.daily_text.text = "Done for today: %s. Replay it to beat your score%s; a new one opens at midnight UTC." % (
                where, " (%s)" % sp.number(d["best"]) if d.get("best") else "")
            self.daily_go_text.text = "↻ Replay today's gauntlet"
        else:
            self.daily_text.text = ("Today: %s. One battle a day, the same for every player, open whatever your progress. "
                                    "Clear it for bonus sprouts; keep a streak for more." % where)
            self.daily_go_text.text = "Fight today's gauntlet"
        s = int(d.get("streak") or 0)
        self.daily_streak.text = "🔥 %d-day streak" % s if s else "No streak yet"
        self.days_panel.items = d["cal"]
        self.daily_cal_note.text = "Last 14 days · %s in all" % state.plural(int(d.get("total") or 0), "gauntlet", "gauntlets")
        state.set_attr(self.daily_go, "href", router.href("play", "daily"))

    def _draw_run(self):
        """The Workout run card: carry on with the run in progress, or start a new one (Dialogs/RunPicker)."""
        run = sp.run()
        live = bool(run) and int(run.get("i") or 0) < len(run.get("steps") or [])
        self.run_go.visible = self.run_end.visible = live
        self.run_start.visible = not live
        if live:
            steps, i = run["steps"], int(run["i"])
            nxt = steps[i]
            self.run_text.text = "Battle %d of %d is next: %s %s." % (i + 1, len(steps), nxt["emoji"], nxt["name"])
            self.run_go_text.text = "▶ Carry on"
            state.set_attr(self.run_go, "href", router.href("play", nxt["tid"]))
        else:
            self.run_text.text = ("A warm-up, battles from your journey back to back with breathers in between, "
                                  "and a cool-down.")

    @handle("run_start", "click")
    def run_start_click(self, **event_args):
        from ...Dialogs.RunPicker import open_picker
        open_picker()

    @handle("run_end", "click")
    def run_end_click(self, **event_args):
        sp.end_run()
        state.toast("Run ended. Every battle you fought is in your workout log.", "ok")
        self._draw_run()

    def _row(self, t, L, p, c):
        vil = c["villagers"].get(t["villager"]) if t.get("villager") else None
        loot = []
        for n, item_id in enumerate(t["items"]):
            it, has = c["items"][item_id], item_id in p["items"]
            loot.append({"emoji": it["emoji"], "has": has,
                         "title": (it["name"] if has else "???") + (" (3 stars)" if n else " (first clear)")})
        e = p["terr"].get(t["id"]) or {}
        return {"t": t, "land": L, "unlocked": t["id"] in p["unlocked"], "stars": sp.stars_of(p, t["id"]),
                "current": p.get("current") == t["id"], "bounty": p.get("bounty") == t["id"] and not p.get("bounty_claimed"),
                "villager": vil, "saved": bool(vil) and t["villager"] in p["villagers"], "loot": loot, "best": e.get("best") or 0, "orders": e.get("orders") or []}

    def _picked(self, key, **event_args):
        self.sel = key
        router.replace("journey", key)
        self._draw()
        node = anvil.js.get_dom_node(self.land_card)
        if node.scrollIntoView:
            node.scrollIntoView({"behavior": "smooth", "block": "start"})
