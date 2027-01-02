"""The battle engine on its own, in headless Chrome, against the real server code (the strict Anvil mock): no Docker.

    python tools/bench/bench.py <steps.json> <outdir> [page] [--won <tid>]
      steps   the steps of tools/live/drive.mjs (wait, eval, waitFor, shot)
      page    play/meadow-5 (a battle screen; the default is play/meadow-1) or sheet (every model, see sheet.html)
      --won   the player has won everything before this territory (default: everything)
    env WINDOW="1280,800", MOBILE="390,844" and GPU=1 as for drive.mjs

Everything it starts (a local server on a free port, Chrome) ends with it. It tests the engine and its server functions,
not the Anvil pages around them: those need tools/ui_test.py.
"""
import datetime as dt
import functools
import http.server
import importlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
tmp = pathlib.Path(tempfile.mkdtemp())
shutil.copytree(ROOT / "server_code", tmp / "app")
(tmp / "app" / "__init__.py").write_text("")
os.environ["ANVIL_APP_YAML"] = str(ROOT / "anvil.yaml")
sys.path[:0] = [str(ROOT / "tools" / "testing" / "mock"), str(tmp)]
import anvil.server  # noqa: E402
import anvil.users  # noqa: E402
import anvil.secrets  # noqa: E402
anvil.secrets.SECRETS["admin_emails"] = "admin@example.com"
from anvil.tables import app_tables as T  # noqa: E402

for p in sorted((ROOT / "server_code").glob("*.py")):
    importlib.import_module("app." + p.stem)
Game, W = sys.modules["app.Game"], sys.modules["app.content"]

args = sys.argv[1:]
won = args.pop(args.index("--won") + 1) if "--won" in args else None
args = [a for a in args if a != "--won"]
steps, out = args[0], args[1]
page = args[2] if len(args) > 2 else "play/meadow-1"

ana = T.users.add_row(email="ana@example.com", enabled=True, signed_up=dt.datetime.now(dt.timezone.utc), display_name="Ana")
save = Game.new_save()
for tid in W.territory_ids():
    if tid == won:
        break
    save["terr"][tid] = {"stars": 2, "best": 1000}
save["dex"] = {"fries": 60, "nugget": 12}
T.saves.add_row(user=ana, data=save, updated=dt.datetime.now(dt.timezone.utc), is_demo=False)
lock = threading.Lock()

head = (ROOT / "anvil.yaml").read_text(encoding="utf-8")
tags = re.findall(r'<(?:script|link)[^>]*_/theme/[^>]*>(?:</script>)?', head)
HTML = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0}[hidden]{display:none!important}</style>%s
<div id=host style="position:relative;min-height:100vh"></div><script>
UI.me={id:'ana',name:'Ana'};
window.SP_BRIDGE=function(p){return fetch('/rpc',{method:'POST',body:p}).then(function(r){return r.text()})};
try{localStorage.setItem('__t','1')}catch(e){} UI.store.set('sp_check',new Date().toISOString().slice(0,10));
%s</script>"""


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, path):
        path = path.split("?")[0]
        return str(ROOT / "theme" / "assets" / path[len("/_/theme/"):]) if path.startswith("/_/theme/") else str(ROOT / "nothing")

    def do_GET(self):
        if self.path.split("?")[0] not in ("/", "/sheet"):
            return super().do_GET()
        if page == "sheet":
            body = (HERE / "sheet.html").read_text(encoding="utf-8").replace("<!--tags-->", "\n".join(tags))
        else:
            a = page.split("/")
            body = HTML % ("\n".join(tags), "SP.today&&UI.store.set('sp_check',SP.today());addEventListener('load',function(){window.SCREEN=UI.mountScreen('play',document.getElementById('host'),%s)})" % json.dumps(a[1:]))
        b = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path.startswith("/save/"):   # a picture the page made (sheet.html dex())
            import base64
            pathlib.Path(out, os.path.basename(self.path)).write_bytes(base64.b64decode(raw.split(b",", 1)[1]))
            self.send_response(204)
            self.end_headers()
            return
        req = json.loads(raw)
        with lock:
            anvil.users.CURRENT[0] = ana
            anvil.server.session.use(ana.get_id())
            try:
                r = {"result": anvil.server.call(req["fn"], *req.get("args", []))}
                if req["fn"] == "finish_battle":
                    print("[server] finish", json.dumps(req["args"][1]), "->", json.dumps({k: v for k, v in r["result"].items() if k != "progress"}))
            except Exception as e:  # shown to the page like a server error
                r = {"error": str(e)}
                print("[server error]", req["fn"], repr(e))
        b = json.dumps(r).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H))
threading.Thread(target=srv.serve_forever, daemon=True).start()
try:
    subprocess.run(["node", str(ROOT / "tools" / "live" / "drive.mjs"), "http://127.0.0.1:%d/" % srv.server_port, steps, out], check=False,
                   timeout=int(os.environ.get("BENCH_SECS", "60")), env=dict(os.environ, FAILFAST="1"))
finally:
    srv.shutdown()
    shutil.rmtree(tmp, ignore_errors=True)
