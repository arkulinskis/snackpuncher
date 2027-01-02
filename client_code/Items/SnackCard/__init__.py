from anvil import *

from ._anvil_designer import SnackCardTemplate


class SnackCard(SnackCardTemplate):
    """Satchel: one kind of snack in the Snackdex. Not met yet = a dark shape without a name.
    item = {name, count, line, met, tier (0 to 3), part (0 to 1, the way to the next medal), pic (its cell in sp-dex.webp, 7 a row)}."""

    def __init__(self, **properties):
        super().__init__(**properties)
        i = self.item
        self.card.classes.update({"unmet": not i["met"], "t1": i["tier"] == 1, "t2": i["tier"] == 2, "t3": i["tier"] == 3})
        self.pic.style["backgroundPosition"] = "%.3f%% %.3f%%" % (i["pic"] % 7 * 100 / 6, i["pic"] // 7 * 100 / 3)
        self.bar.style["width"] = "%d%%" % round(100 * i["part"])
        self.meter.style["visibility"] = "visible" if i["met"] else "hidden"
