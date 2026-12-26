from anvil import *

from ._anvil_designer import AdminTemplate
from ... import state

TABS = ["overview", "players", "feedback", "users", "demo", "quest", "sales"]


class Admin(AdminTemplate):
    """#admin/<tab>: overview numbers, players (everyone's journey at a glance), the old feedback inbox, users (admin / active switches) and the demo data.
    Each tab is its own address, so the browser's back button works."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.tab = args[0] if args and args[0] in TABS else "overview"
        self._filter = "new"
        parts = {"overview": self.overview_part, "players": self.players_part, "feedback": self.feedback_part,
                 "users": self.users_part, "demo": self.demo_part, "quest": self.quest_part, "sales": self.sales_part}
        tabs = {"overview": self.tab_overview, "players": self.tab_players, "feedback": self.tab_feedback,
                "users": self.tab_users, "demo": self.tab_demo, "quest": self.tab_quest, "sales": self.tab_sales}
        for name in TABS:
            parts[name].visible = name == self.tab
            tabs[name].classes["on"] = name == self.tab
        self.feedback_panel.add_event_handler("x-changed", self._feedback_changed)
        getattr(self, "_" + self.tab)()

    # ---- overview
    def _overview(self):
        d = state.call("admin_overview")
        self.s_users.text, self.s_admins.text = str(d["users"]), str(d["admins"])
        self.s_admins_label.text = "admin" if d["admins"] == 1 else "admins"
        self.s_feedback.text = str(d["feedback_new"])
        self.s_players.text, self.s_battles.text = str(d["players"]), str(d["battles"])
        self.s_kcal.text = "{:,}".format(int(d["kcal"] or 0))
        self.demo_line.text = "Demo data is %s (%d demo people). Manage it in the Demo data tab." % (
            d["demo"]["state"], d["demo"]["counts"].get("users", 0))

    # ---- quest store: the link between the packaged app and this site (server_code/QuestStore.py)
    def _quest(self, change=None):
        r = state.call("admin_quest_package", change)
        if r:
            self.q_package.text, self.q_sha.text = r["package"], r["sha256"]
            self.q_state.text = "Linked. Check it at /.well-known/assetlinks.json." if r["package"] else "Not linked yet."
        return r

    @handle("q_save", "click")
    def q_save_click(self, **event_args):
        if self._quest({"package": (self.q_package.text or "").strip(), "sha256": (self.q_sha.text or "").strip()}):
            state.toast("Saved", "ok")

    def _sales(self):
        """Nothing to load: the list opens in its own dialog."""

    @handle("sales_button", "click")
    def sales_button_click(self, **event_args):
        from ...Dialogs.LifetimeSales import LifetimeSales
        alert(LifetimeSales(), buttons=[], role="app-dialog", large=True)

    # ---- players
    def _players(self, query=None):
        d = state.call("admin_players", query or None)
        rows = [{"name": p["name"], "demo": p["demo"], "email": p["email"] or "",
                 "land": p["land"] + (" ✓" if p["story"] >= 10 else ""), "stars": "★ %d" % p["stars"],
                 "items": "%d/100" % p["items"], "villagers": "%d/41" % p["villagers"],
                 "battles": "%d · %d kcal" % (p["battles"], p["kcal"]), "when": state.ago(p["updated"]) if p["updated"] else ""}
                for p in d["players"]]
        self.players_panel.items = rows
        self.no_players.visible = not rows
        self.players_count.text = state.plural(d["total"], "player")

    @handle("p_search_box", "pressed_enter")
    def p_search_box_pressed_enter(self, **event_args):
        self._players(self.p_search_box.text)

    @handle("p_search_button", "click")
    def p_search_button_click(self, **event_args):
        self._players(self.p_search_box.text)

    # ---- feedback
    def _feedback(self):
        d = state.call("list_feedback", None)
        self._fb = d
        items = [i for i in d["items"] if self._filter == "all" or i["status"] == self._filter]
        self.feedback_panel.items = items
        self.no_feedback.visible = not items
        labels = {"new": "New", "read": "Read", "done": "Done", "all": "All"}
        for key, el in (("new", self.f_new), ("read", self.f_read), ("done", self.f_done), ("all", self.f_all)):
            n = len(d["items"]) if key == "all" else d["counts"].get(key, 0)
            el.text = "%s (%d)" % (labels[key], n)
            el.role = ["seg", "on"] if key == self._filter else ["seg"]

    def _set_filter(self, value):
        self._filter = value
        self._feedback()

    @handle("f_new", "click")
    def f_new_click(self, **event_args):
        self._set_filter("new")

    @handle("f_read", "click")
    def f_read_click(self, **event_args):
        self._set_filter("read")

    @handle("f_done", "click")
    def f_done_click(self, **event_args):
        self._set_filter("done")

    @handle("f_all", "click")
    def f_all_click(self, **event_args):
        self._set_filter("all")

    def _feedback_changed(self, **event_args):
        self._feedback()

    # ---- users
    def _users(self, query=None):
        d = state.call("list_users", query or None)
        self.users_panel.items = d["users"]
        self.users_count.text = state.plural(d["total"], "person", "people")

    @handle("search_box", "pressed_enter")
    def search_box_pressed_enter(self, **event_args):
        self._users(self.search_box.text)

    @handle("search_button", "click")
    def search_button_click(self, **event_args):
        self._users(self.search_box.text)

    # ---- demo data
    def _demo(self):
        d = state.call("admin_overview")["demo"]
        counts = ", ".join("%s %s" % (v, k) for k, v in d["counts"].items())
        self.demo_status.text = "Status: %s · %s" % (d["state"], counts)
        self.demo_load_button.text = "Reload demo data" if d["state"] == "loaded" else "Load demo data"

    @handle("demo_load_button", "click")
    def demo_load_button_click(self, **event_args):
        if confirm("Demo people and content are added (any old demo rows are replaced).", title="Load the demo data?",
                   buttons=[("Cancel", False), ("Load", True)], role="app-dialog"):
            if state.call("demo_load"):
                state.toast("Done", "ok")
                self._demo()

    @handle("demo_remove_button", "click")
    def demo_remove_button_click(self, **event_args):
        if confirm("Every demo row is deleted. Real data stays.", title="Remove the demo data?",
                   buttons=[("Cancel", False), ("Remove", True)], role="app-dialog"):
            if state.call("demo_remove"):
                state.toast("Done", "ok")
                self._demo()
