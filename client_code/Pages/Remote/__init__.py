from anvil import *

from ._anvil_designer import RemoteTemplate


class Remote(RemoteTemplate):
    """#remote, #remote/<code>: the phone as a punch sensor. Type the TV's pairing code, allow motion, and box with the
    phone in your hand; its punches go straight to the TV over WebRTC (theme/assets/sp-phone.js, server_code/Phone.py)."""

    waits = True  # router: the engine sets UI_READY itself

    def __init__(self, args=(), **properties):
        super().__init__(**properties)
        self.sensor.mount(list(args), "remote")

    def leave(self):
        self.sensor.destroy()
