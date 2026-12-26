from anvil import *

from ._anvil_designer import QuestTemplate


class Quest(QuestTemplate):
    """#quest: where the installed Quest app starts (server_code/QuestStore.py: start_url). The battle engine with its menu
    inside the headset: journey, daily, a 5-minute session, Big Bun. Works in any browser too."""

    waits = True  # router: the engine sets UI_READY itself

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.battle.mount(["quest"])

    def leave(self):
        self.battle.destroy()
