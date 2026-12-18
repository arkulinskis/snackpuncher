from anvil import *

from ._anvil_designer import DayDotTemplate


class DayDot(DayDotTemplate):
    """Journey's Daily Gauntlet card: one day of the 14-day streak calendar. item = {day, done, today}."""

    def __init__(self, **properties):
        super().__init__(**properties)
        self.classes["on"] = bool(self.item.get("done"))
        self.classes["today"] = bool(self.item.get("today"))
