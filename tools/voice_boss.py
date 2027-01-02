"""The voices of the boss round: one small mp3 per boss and one for the corner crew, from the lines in server_code/goals.py.

    "C:/Program Files/Python311/python.exe" tools/voice_boss.py [land ...] [crew]     (no names = all of them)

Kokoro on the CPU (the graphics card stays free). Writes theme/assets/sp-vo-<key>.mp3 and the offsets into theme/assets/sp-vo.js
(window.SP.VO = {v, key: {line: [start, seconds]}}). Run tools/assets.py afterwards.
"""
import hashlib
import importlib.util
import json
import os
import pathlib
import re
import subprocess
import sys
import types

os.environ["CUDA_VISIBLE_DEVICES"] = ""
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "theme" / "assets"
pkg = types.ModuleType("game")
pkg.__path__ = [str(ROOT / "server_code")]
sys.modules["game"] = pkg
G = importlib.import_module("game.goals")
#        voice, speed, pitch (1 = as it is; lower = bigger)
CAST = {"meadow": ("am_fenrir", 1.0, .8), "ember": ("am_onyx", 1.05, .84), "frost": ("bm_lewis", .95, .86), "salt": ("bm_george", 1.05, .92), "storm": ("am_puck", 1.15, 1.06),
        "cheddar": ("am_michael", .95, .78), "sugar": ("bf_isabella", 1.0, 1.0), "bog": ("bf_emma", .95, .88), "gloom": ("am_echo", .85, .76), "citadel": ("am_onyx", .95, .8)}
CREW = {"pickles": ("am_puck", 1.05, 1.16), "brocco": ("bm_george", 1.08, 1.05), "call": ("am_michael", 1.1, 1.0), "champ": ("am_fenrir", 1.0, .78)}


def lines(key):
    if key != "crew":
        return [(k, t, CAST[key]) for k, t in G.BOSS[key].items() if k != "tell"]
    return [(k, t, CREW[w]) for k, (w, t) in G.CREW.items()] + [(k, t, CREW["call"]) for k, t in G.CALLS.items()] + [("champ_" + k, t, CREW["champ"]) for k, t in G.CHAMPION.items()]


def main():
    import numpy as np
    import torch
    from kokoro import KPipeline
    torch.set_num_threads(6)
    keys = sys.argv[1:] or list(G.BOSS) + ["crew"]
    js = OUT / "sp-vo.js"
    table = json.loads(re.search(r"SP\.VO = (.*);", js.read_text(encoding="utf-8")).group(1)) if js.exists() else {}
    pipes = {}
    for key in keys:
        track, at, off = [], 0.0, {}
        for lid, text, (voice, speed, pitch) in lines(key):
            p = pipes.setdefault(voice[0], KPipeline(lang_code=voice[0], repo_id="hexgrad/Kokoro-82M", device="cpu"))
            wav = np.concatenate([np.asarray(r.audio) for r in p(text, voice=voice, speed=speed / pitch)])
            loud = np.where(np.abs(wav) > .012)[0]
            wav = wav[max(0, loud[0] - 500):loud[-1] + 2200]
            n = int(len(wav) / pitch)   # played slower = deeper; the speed above makes up for it
            wav = np.interp(np.linspace(0, len(wav) - 1, n), np.arange(len(wav)), wav)
            wav = wav / max(.05, np.abs(wav).max()) * .85
            off[lid] = [round(at, 3), round(len(wav) / 24000, 3)]
            track += [wav, np.zeros(2400)]
            at += len(wav) / 24000 + .1
        raw = (np.concatenate(track) * 32767).astype("<i2").tobytes()
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "-", "-b:a", "56k", str(OUT / ("sp-vo-%s.mp3" % key))], input=raw, check=True)
        table[key] = off
        print(key, len(off), "lines", round(at, 1), "s", flush=True)
    table.pop("v", None)
    table["v"] = hashlib.md5(b"".join((OUT / ("sp-vo-%s.mp3" % k)).read_bytes() for k in sorted(table))).hexdigest()[:8]
    js.write_bytes(("/* made by tools/voice_boss.py: where each spoken line starts in its mp3, and how long it is */\nwindow.SP.VO = %s;\n" % json.dumps(table, separators=(",", ":"))).encode())


main()
