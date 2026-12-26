"""The teaching side of the game (2026-12-26): ways to play with your body, the warm-up and cool-down of a session, Big Bun's
real boxing combinations, and the Move of the week. Plain data plus a few pure helpers; Game.py sends it to the browser
(get_game -> content) and checks results against it.

    BODY        standing / low impact / seated: what each one takes out of a battle (the browser's SP.chart does it)
    WARMUP / COOLDOWN   (pose key, name, what to do, body modes it suits) ; the figure (sn-figure.js) shows each one
    COMBOS      Big Bun's combinations. steps = [move, "lead" | "rear", beat]. free = open to everybody
    WEEKLY      one technique a week, the same for everyone: weekly(day) picks it from the date, no background job
Everything here is general exercise information, not medical advice.
"""
import datetime as dt

BODY = {
    "stand": {"name": "Standing", "removed": "Everything is in: punches, ducks, leans, lunges and blocks.", "met": 1.0},
    "low": {"name": "Low impact", "met": .85,
            "removed": "Taken out: ducks (squats) and lunges. Leans shrink to a small tilt and the cage flurry is short. No battle has jumps."},
    "seated": {"name": "Seated", "met": .65,
               "removed": "Taken out: ducks, lunges and anything out of arm's reach. Leans are a small tilt of the head. Use a steady chair without wheels."},
}

# pose, name, how, modes
WARMUP = [
    ("shrug", "Shoulder rolls", "Roll both shoulders up, back and down. Slowly.", ("stand", "low", "seated")),
    ("reach", "Easy reaches", "Reach forward at half speed, one arm at a time. Don't lock the elbow.", ("stand", "low", "seated")),
    ("twist", "Turns", "Fists by your chin, turn your chest left and right.", ("stand", "low", "seated")),
    ("march", "March on the spot", "Lift one knee, then the other. Small is fine.", ("stand", "low")),
    ("bend", "Half knee bends", "Sit back a little, back straight, and stand up again.", ("stand",)),
    ("circles", "Wrist and arm circles", "Small circles, then a little bigger.", ("seated", "low")),
]
COOLDOWN = [
    ("breathe", "Slow breaths", "In through the nose while the arms rise, out as they come down.", ("stand", "low", "seated")),
    ("cross", "Shoulder stretch", "Bring one arm across your chest and hold it gently. Swap halfway.", ("stand", "low", "seated")),
    ("open", "Open the chest", "Hands low and wide, shoulders back, chin level.", ("stand", "low", "seated")),
]
SESSION = {5: (40, 30), 10: (60, 45), 12: (60, 45), 20: (75, 60), 30: (90, 60)}   # minutes: (warm-up, cool-down) seconds

COMBO_BPM = 84
COMBOS: list = [
    {"key": "one-two-hook", "free": True, "num": "1 2 3", "name": "Jab, cross, hook",
     "blurb": "The combination boxers learn first: two straight punches, then a hook round the side.",
     "steps": [["jab", "lead", 0], ["jab", "rear", 1], ["hook", "lead", 2]]},
    {"key": "double-jab", "num": "1 1 2", "name": "Double jab, cross",
     "blurb": "Two quick jabs find the distance, the cross does the work.",
     "steps": [["jab", "lead", 0], ["jab", "lead", 1], ["jab", "rear", 2]]},
    {"key": "cross-hook-cross", "num": "2 3 2", "name": "Cross, hook, cross",
     "blurb": "Hips turn one way, then the other, then back again.",
     "steps": [["jab", "rear", 0], ["hook", "lead", 1], ["jab", "rear", 2]]},
    {"key": "one-two-three-two", "num": "1 2 3 2", "name": "Jab, cross, hook, cross",
     "blurb": "The first combination with one more cross to finish.",
     "steps": [["jab", "lead", 0], ["jab", "rear", 1], ["hook", "lead", 2], ["jab", "rear", 3]]},
    {"key": "one-two-slip-two", "num": "1 2 slip 2", "name": "Jab, cross, slip, cross",
     "blurb": "Punch, move your head off the line, and answer.",
     "steps": [["jab", "lead", 0], ["jab", "rear", 1], ["lean", "lead", 2.5], ["jab", "rear", 4]]},
    {"key": "one-two-five-two", "num": "1 2 5 2", "name": "Jab, cross, uppercut, cross",
     "blurb": "The lead uppercut comes up the middle between two crosses.",
     "steps": [["jab", "lead", 0], ["jab", "rear", 1], ["uppercut", "lead", 2], ["jab", "rear", 3]]},
    {"key": "one-six-three-two", "num": "1 6 3 2", "name": "Jab, rear uppercut, hook, cross",
     "blurb": "Straight, up, round and straight again. The hardest one in the book.",
     "steps": [["jab", "lead", 0], ["uppercut", "rear", 1], ["hook", "lead", 2], ["jab", "rear", 3]]},
]
COMBO_MOVES = ("jab", "hook", "uppercut", "hammer", "lean", "block")
MAX_OWN = 12

# key, name, base move, hand, land, three cues, usual mistake, seated note
WEEKLY: list = [
    {"key": "jab", "name": "The jab", "move": "jab", "hand": "lead", "land": "meadow",
     "cues": ["Start with both fists by your chin.", "Send the lead fist straight out and turn the knuckles up at the end.", "Bring it home along the same line."],
     "mistake": "Letting the other hand drop. Keep it on your cheek.", "seated": "Sit tall, away from the backrest."},
    {"key": "cross", "name": "The cross", "move": "jab", "hand": "rear", "land": "salt",
     "cues": ["Rear fist by the chin, elbow down.", "Turn the hip and the shoulder first; the fist follows.", "Stop just before the elbow is straight."],
     "mistake": "Reaching with the arm alone. The turn does the work.", "seated": "Turn from the waist; both feet stay flat."},
    {"key": "hook", "name": "The lead hook", "move": "hook", "hand": "lead", "land": "salt",
     "cues": ["Lift the elbow to shoulder height, arm bent.", "Turn your body and let the arm come with it.", "Finish in front of your nose, not past it."],
     "mistake": "Swinging wide with a straight arm.", "seated": "Keep the turn small and stay in the middle of the seat."},
    {"key": "uppercut", "name": "The uppercut", "move": "uppercut", "hand": "rear", "land": "ember",
     "cues": ["Drop the rear shoulder a little.", "Drive up from the hip, palm towards you.", "Stop at chin height and return to guard."],
     "mistake": "Winding up from behind your back.", "seated": "Drive from the waist instead of the knees."},
    {"key": "hammer", "name": "The hammer fist", "move": "hammer", "hand": "rear", "land": "cheddar",
     "cues": ["Raise the fist to forehead height, no higher.", "Bring it down in front of you, wrist straight.", "Stop at chest height."],
     "mistake": "Throwing the arm down to the floor.", "seated": "Watch out for armrests and the table."},
    {"key": "block", "name": "The high guard", "move": "block", "hand": "both", "land": "frost",
     "cues": ["Fists by your temples.", "Elbows in, chin down.", "Look out between your gloves and breathe."],
     "mistake": "Closing your eyes or lifting the elbows.", "seated": "Exactly the same in a chair."},
    {"key": "slip", "name": "The slip", "move": "lean", "hand": "lead", "land": "storm",
     "cues": ["Guard up.", "Tilt your head and shoulders a hand's width to one side.", "Come straight back to the middle."],
     "mistake": "Leaning so far that you lose your balance.", "seated": "Only the head and shoulders move."},
    {"key": "one-two", "name": "The one-two", "move": "jab", "hand": "both", "land": "meadow",
     "cues": ["Jab first, light and quick.", "As it comes back, the cross goes out.", "Both fists home before you breathe in."],
     "mistake": "Rushing. One, then two.", "seated": "Sit tall and turn with the cross."},
]
_MONDAY = dt.date(2026, 1, 5)


def weekly(day):
    """The Move of the week for an ISO day (weeks start on Monday, UTC)."""
    d = dt.date.fromisoformat(day)
    n = (d - _MONDAY).days // 7
    m = WEEKLY[n % len(WEEKLY)]
    start = _MONDAY + dt.timedelta(days=7 * n)
    return dict(m, week=start.isoformat(), ends=(start + dt.timedelta(days=6)).isoformat())


def combo(key, save=None):
    """A combination by key: one of Big Bun's, or one of the player's own ("own-3")."""
    c = next((c for c in COMBOS if c["key"] == key), None)
    if c is None and save:
        c = next((c for c in save.get("combos") or [] if c.get("key") == key), None)
    return c


def clean_steps(steps):
    """A player's own combination -> steps with beats, or None. 2 to 6 moves; room is left around leans and blocks."""
    if not isinstance(steps, list) or not 2 <= len(steps) <= 6:
        return None
    out: list = []
    beat = 0.0
    for s in steps:
        if not isinstance(s, (list, tuple)) or len(s) < 2 or s[0] not in COMBO_MOVES or s[1] not in ("lead", "rear"):
            return None
        body = s[0] in ("lean", "block")
        if out:
            beat += 1.5 if body or out[-1][0] in ("lean", "block") else 1
        out.append([s[0], s[1], beat])
    return out


def for_mode(rows, mode):
    return [r for r in rows if mode in r[3]]


def public(unlocked):
    """What the browser gets. A locked combination is listed by name only, without its steps."""
    return {"body": BODY, "warmup": [list(w) for w in WARMUP], "cooldown": [list(w) for w in COOLDOWN], "combo_bpm": COMBO_BPM,
            "combos": [dict(c, locked=False) if c.get("free") or unlocked else
                       {"key": c["key"], "num": c["num"], "name": c["name"], "blurb": c["blurb"], "locked": True} for c in COMBOS]}
