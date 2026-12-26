"""The app starts here (anvil.yaml: startup module). One server call to learn who is signed in (Anvil's loading
spinner shows meanwhile), the Privacy & Terms kit, the engines' bridge (sp.setup), then the page for the address in the browser bar.

Offline (Anvil's service worker serves the app from the device's cache) that call fails: the game opens as a guest from the
world kept on the device (sp.game), so the Training Yard, the Move of the week and Big Bun still work."""
import anvil.server

from . import legal, router, sp, state
from . import session_guard

session_guard.start()  # an expired server session reloads quietly instead of "Session expired, refresh now"

LEGAL_THEME = {"accent": "#2f6d3a"}  # colours for the Privacy & Terms page (match --c-brand in app.css)

legal.setup(LEGAL_THEME)
sp.setup()  # the engines' server bridge (UI.api) and SP.host
_online = True
try:
    state.set_me(anvil.server.call("get_me"))
except anvil.server.AppOfflineError:
    _online = False
    state.set_me(None)
if state.me():
    legal.refresh_soon()
from . import lifetime  # one-time unlock: free until the App Secret stripe_secret_key is set
if _online:
    lifetime.handle_return()
router.start()
if not _online:
    state.toast("You're offline. The Training Yard, the Move of the week and Big Bun work; results aren't saved.")
