import anvil.js
import anvil.server
from anvil import *
from anvil.js import window

from ._anvil_designer import CombosTemplate
from ... import lifetime, router, sp, state

NULL = anvil.js.call(window.Function("return null"))  # "no JS object yet", typed for the validator
NAMES = {("jab", "lead"): "Jab", ("jab", "rear"): "Cross", ("hook", "lead"): "Lead hook", ("hook", "rear"): "Rear hook",
         ("uppercut", "lead"): "Lead uppercut", ("uppercut", "rear"): "Rear uppercut", ("hammer", "lead"): "Lead hammer fist",
         ("hammer", "rear"): "Hammer fist", ("lean", "lead"): "Slip", ("lean", "rear"): "Slip", ("block", "lead"): "Block",
         ("block", "rear"): "Block"}


def words(steps):
    return ", ".join(NAMES.get((s[0], s[1]), s[0]) for s in steps)


class Combos(CombosTemplate):
    """#combos (open to everyone): Big Bun's combinations (drills.COMBOS), shown by the figure, and a maker for your own.
    The first one is free for everybody; the rest and your own are part of the one-time unlock (Lifetime)."""

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.fig = NULL
        self.sel = args[0] if args else "one-two-hook"
        self.seq = []
        self.dom_nodes["list"].addEventListener("click", anvil.js.report_exceptions(self._list_click))
        self.dom_nodes["pads"].addEventListener("click", anvil.js.report_exceptions(self._pad_click))
        self._load()
        self._draw_seq()

    def _load(self, force=False):
        g = sp.game(force=force)
        self.settings = (g.get("progress") or {}).get("settings") or {}
        self.combos = list(g["content"]["combos"]) + list((g.get("progress") or {}).get("combos") or [])
        if not any(c["key"] == self.sel for c in self.combos):
            self.sel = "one-two-hook"
        self._draw()

    def _now(self):
        return next(c for c in self.combos if c["key"] == self.sel)

    def _draw(self):
        done = ((sp.game().get("progress") or {}).get("extras")) or []
        esc = window.UI.esc
        rows = []
        for c in self.combos:
            on = c["key"] == self.sel
            tag = "Lifetime" if c.get("locked") else "learned" if "combo:" + c["key"] in done else "yours" if c.get("own") else "free" if c.get("free") else ""
            rows.append('<button type="button" class="sn-combo%s" data-c="%s" aria-pressed="%s"><b>%s</b><span>%s</span><i>%s</i></button>' % (
                " on" if on else "", esc(c["key"]), "true" if on else "false", esc(c["name"]),
                esc(c.get("blurb") or words(c.get("steps") or [])), tag))
        self.dom_nodes["list"].innerHTML = "".join(rows)
        c = self._now()
        self.now_num.text = c.get("num") or "Yours"
        self.now_steps.text = "Part of lifetime access" if c.get("locked") else words(c["steps"])
        self.learn.text = "See lifetime access" if c.get("locked") else "Learn it with Big Bun"
        self.drop.visible = bool(c.get("own"))
        self._show()

    def _steps(self, c):
        return window.SP.comboSteps(sp.js_value({"steps": c.get("steps") or []}), self.settings.get("lead") or "L")

    def _show(self):
        if self.fig is None:
            return
        c = self._now()
        if not c.get("locked"):
            self.fig.play(self._steps(c))

    @handle("", "show")
    def form_show(self, **event_args):
        if self.fig is None:
            self.fig = window.SP.figStage(self.dom_nodes["stage"], sp.js_value({"kind": "bun"}))
            self.fig.speed(1.15)
            self._show()

    @handle("", "hide")
    def form_hide(self, **event_args):
        if self.fig is not None:
            self.fig.dispose()
            self.fig = NULL

    def _list_click(self, event):
        b = event.target.closest("[data-c]") if event.target else None
        if b:
            self.sel = str(b.getAttribute("data-c"))
            self._draw()
            anvil.js.call(window.Function("host", "key", "const b = host.querySelector('[data-c=\"' + key + '\"]'); if (b) b.focus();"),
                          self.dom_nodes["list"], self.sel)

    @handle("learn", "click")
    def learn_click(self, **event_args):
        if self._now().get("locked"):
            lifetime.gate("Big Bun's combo book")
            return
        router.go("play", "combo", self.sel)

    @handle("drop", "click")
    def drop_click(self, **event_args):
        r = state.call("delete_combo", self.sel)
        if r:
            sp.set_progress(r["progress"])
            self.sel = "one-two-hook"
            self._load()
            state.toast("Combination deleted", "ok")

    # ---- your own
    def _pad_click(self, event):
        b = event.target.closest("[data-m]") if event.target else None
        if b and len(self.seq) < 6:
            m, h = str(b.getAttribute("data-m")).split(":")
            self.seq.append([m, h])
            self._draw_seq()

    @handle("undo", "click")
    def undo_click(self, **event_args):
        self.seq = self.seq[:-1]
        self._draw_seq()

    def _draw_seq(self):
        self.dom_nodes["seq"].innerHTML = "".join("<li>%s</li>" % NAMES[(s[0], s[1])] for s in self.seq) or "<li class=\"none\">Nothing yet</li>"
        self.undo.enabled = bool(self.seq)
        self.save.enabled = len(self.seq) >= 2
        self.make_note.text = ("Up to 12 of your own, kept in your account." if lifetime.unlocked() else
                               "Try it out here for free. Saving your own is part of lifetime access.")
        if self.fig is not None and self.seq:
            beat, steps = 0, []
            for s in self.seq:
                steps.append([s[0], s[1], beat])
                beat += 1.5 if s[0] in ("lean", "block") else 1
            self.fig.play(self._steps({"steps": steps}))
            self.now_num.text, self.now_steps.text = "Yours", words(steps)

    @handle("save", "click")
    def save_click(self, **event_args):
        if not state.me():
            router.remember_after("#combos")
            state.toast("Sign up to keep your own combinations.")
            router.go("auth", "signup")
            return
        if not lifetime.gate("Your own combinations"):
            return
        r = state.call("save_combo", (self.name_box.text or "").strip(), self.seq)
        if r:
            sp.set_progress(r["progress"])
            self.sel, self.seq, self.name_box.text = r["key"], [], ""
            self._load()
            self._draw_seq()
            state.toast("Big Bun knows it now", "ok")
