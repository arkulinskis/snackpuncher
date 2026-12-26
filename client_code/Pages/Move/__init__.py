import anvil.js
from anvil import *
from anvil.js import window

from ._anvil_designer import MoveTemplate
from ... import sp, state

NULL = anvil.js.call(window.Function("return null"))  # "no JS object yet", typed for the validator


def move_steps(w, lead):
    """The week's technique as steps for the figure: one move, or both hands one after the other."""
    other = "R" if lead == "L" else "L"
    if w["move"] == "block":
        return [{"move": "block", "hand": "L", "b": 0}]
    if w["hand"] == "both":
        return [{"move": w["move"], "hand": lead, "b": 0}, {"move": w["move"], "hand": other, "b": 1}]
    return [{"move": w["move"], "hand": lead if w["hand"] == "lead" else other, "b": 0}]


class Move(MoveTemplate):
    """#move (open to everyone): the Move of the week, the same for all by date (drills.weekly). A figure shows it slowly, from
    the front or the side, and you can drag through it (SP.figStage in sn-nd.js)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.g = sp.game()
        self.w = w = self.g["content"]["weekly"]
        self.fig = NULL
        state.heading(self.title, 1)
        self.title.text = w["name"]
        self.week.text = "The Move of the week until %s. A new one every Monday." % state.short_date(w["ends"])
        self.mistake.text, self.seated.text = w["mistake"], w["seated"]
        ol = self.dom_nodes["cues"]
        for cue in w["cues"]:
            li = window.document.createElement("li")
            li.textContent = cue
            ol.appendChild(li)
        d = self.dom_nodes
        d["play"].addEventListener("click", anvil.js.report_exceptions(self._play))
        d["scrub"].addEventListener("input", anvil.js.report_exceptions(self._scrub))
        for k in ("slow", "real", "front", "side"):
            d[k].addEventListener("click", anvil.js.report_exceptions(self._seg))

    @handle("", "show")
    def form_show(self, **event_args):
        if self.fig is None:
            p = self.g.get("progress") or {}
            st = p.get("settings") or {}
            self.fig = window.SP.figStage(self.dom_nodes["stage"], sp.js_value({"kind": "brocco"}))
            self.fig.seat(bool(st.get("seated")))
            self.fig.play(sp.js_value(move_steps(self.w, st.get("lead") or "L")))
            scrub = self.dom_nodes["scrub"]
            self.fig.onx = lambda k: setattr(scrub, "value", str(int(k * 1000)))
            if window.ND.calm():
                self._paused(True)

    @handle("", "hide")
    def form_hide(self, **event_args):
        if self.fig is not None:
            self.fig.dispose()
            self.fig = NULL

    def _paused(self, on):
        self.fig.run(not on)
        self.dom_nodes["play"].textContent = "Play" if on else "Pause"

    def _play(self, event):
        self._paused(bool(self.fig.running()))

    def _scrub(self, event):
        self.fig.scrub(float(event.target.value) / 1000)
        self.dom_nodes["play"].textContent = "Play"

    def _seg(self, event):
        k = str(event.currentTarget.getAttribute("data-k"))
        if k in ("slow", "real"):
            self.fig.speed(1.9 if k == "slow" else 0.75)
            pair = ("slow", "real")
        else:
            self.fig.view(k)
            pair = ("front", "side")
        for q in pair:
            b = self.dom_nodes[q]
            b.classList.toggle("on", q == k)
            b.setAttribute("aria-pressed", "true" if q == k else "false")
