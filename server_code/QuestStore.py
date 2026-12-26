"""What a packaged Quest app needs from the website (docs/QUEST_STORE.md has the steps, checked against Meta's pages 2026-12-26):

    /_/api/manifest.json            our own web app manifest (Anvil's has its own colours and icon sizes)
    /.well-known/assetlinks.json    proves that the packaged app and this site belong together. Empty until an admin types the
                                    package name and the signing certificate's SHA-256 fingerprint (Admin -> Quest store)
"""
import json
import re

import anvil.server

from . import common as C

COLOR = "#1c1610"
KEY = "quest_package"


def _icon(name, size, purpose="any"):
    return {"src": "/_/theme/" + name, "sizes": "%dx%d" % (size, size), "type": "image/png", "purpose": purpose}


def manifest_data():
    icon = _icon("icon-192.png", 192)
    return {
        "id": "/", "start_url": "/?app=1#quest", "scope": "/", "name": "Snackpuncher", "short_name": "Snackpuncher", "lang": "en", "dir": "ltr",
        "description": "A boxing workout against cartoon fast food, in VR or on a screen.", "categories": ["games", "fitness", "sports"],
        "display": "standalone", "orientation": "any", "background_color": COLOR, "theme_color": COLOR,
        "icons": [icon, _icon("icon-512.png", 512), _icon("icon-maskable-512.png", 512, "maskable")],
        "shortcuts": [{"name": "Fight Big Bun", "url": "/#play/combo", "icons": [icon]}, {"name": "Move of the week", "url": "/#move", "icons": [icon]}],
    }


def _json(data, seconds):
    return anvil.server.HttpResponse(200, json.dumps(data), headers={"Content-Type": "application/json", "Cache-Control": "public, max-age=%d" % seconds})


@anvil.server.http_endpoint("/manifest.json")
def quest_manifest(**kw):
    r = _json(manifest_data(), 3600)
    r.headers["Content-Type"] = "application/manifest+json"
    return r


def assetlinks_data():
    s = C.get_setting(KEY) or {}
    if not s.get("package") or not s.get("sha256"):
        return []
    return [{"relation": ["delegate_permission/common.handle_all_urls"],
             "target": {"namespace": "android_app", "package_name": s["package"], "sha256_cert_fingerprints": [s["sha256"]]}}]


_route = getattr(anvil.server, "route", None)
if _route is not None:
    @_route("/.well-known/assetlinks.json")
    def quest_assetlinks(**kw):
        return _json(assetlinks_data(), 300)


@anvil.server.callable(require_user=True)
def admin_quest_package(change=None):
    """Read (no argument) or save {package, sha256}. Two empty fields take the link away again."""
    C.require_admin()
    if change is not None:
        pkg, sha = C.text((change or {}).get("package"), 120), C.text((change or {}).get("sha256"), 120).upper()
        if pkg or sha:
            if not re.fullmatch(r"[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+", pkg):
                return C.fail("The package name looks like com.arvifun.snackpuncher.")
            if not re.fullmatch(r"([0-9A-F]{2}:){31}[0-9A-F]{2}", sha):
                return C.fail("The SHA-256 fingerprint is 32 pairs with colons between them (keytool prints it).")
        C.set_setting(KEY, {"package": pkg, "sha256": sha})
    s = C.get_setting(KEY) or {}
    return C.ok(package=s.get("package") or "", sha256=s.get("sha256") or "")
