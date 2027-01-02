"""What there is to aim for (the boss round, 2027-01-02). Plain data plus pure helpers; no table access.

    SNACKS     every kind of snack: its name, its habit (how it moves, drawn by the browser) and a line for the Snackdex
    ladder     which kinds walk in which territory: one new kind at a time, never everything at once
    GOALS      three chef's orders per territory (order 1 to 3). Worked out from the territory, never stored as text
    TIERS      the Snackdex: flatten 10, 50, 150 of a kind
    BELTS      ten belts for orders + stars + Snackdex tiers together
    BOSS       what each boss says (spoken from sp-vo.mp3 too) and what gives him away

The browser shows an order's progress live with the same rule (SP.orderValue in sp-fight.js); what counts is measure() here.
"""
from . import content as W

# key: name, habit (walk), crunch (sound), the line in the Snackdex
SNACKS: dict = {
    "fries": ("Private Fry", "march", "crisp", "Marches in step. Salutes the salt shaker."),
    "nugget": ("Nugget", "roll", "crisp", "Nobody knows which part it is. It doesn't either."),
    "burger": ("Sir Loin", "hop", "wet", "Wears a bun for a helmet and lettuce for no reason."),
    "wing": ("Hot Wing", "flutter", "wet", "Half a bird's worth of courage, twice the sauce."),
    "hotdog": ("Frank", "roll", "wet", "Honest to a fault. That's why they call him Frank."),
    "chip": ("Chip", "spin", "crisp", "Has one on his shoulder. Is one."),
    "shake": ("Shaky", "weave", "slosh", "Trembles before every fight. And during."),
    "cone": ("Coney", "hop", "wet", "Drips when nervous. You make it nervous."),
    "slush": ("Slushy", "weave", "slosh", "Gives other people headaches for a living."),
    "fishstick": ("Ensign Stick", "march", "crisp", "Claims to have been a fish. No papers."),
    "shrimp": ("Shrimp", "hop", "wet", "Small. Loud. Never stops yelling about both."),
    "pretzel": ("Twist", "spin", "crisp", "You never see his next move. Nor does he."),
    "can": ("Can Do", "roll", "tin", "All attitude and carbon dioxide."),
    "cola": ("Big Gulp", "weave", "slosh", "Free refills. Of punching."),
    "popcorn": ("Popsy", "hop", "crisp", "Jumps at every noise. Is every noise."),
    "nacho": ("Nacho Man", "spin", "crisp", "Not your cheese. Says so all the time."),
    "cheesewheel": ("Wheelie", "roll", "wet", "Rolls in, rolls out. Mostly out."),
    "quesadilla": ("Dilla", "flutter", "crisp", "Folds under pressure. Every time."),
    "donut": ("Glazey", "roll", "wet", "Has a hole where the plan should be."),
    "churro": ("Churrito", "spin", "crisp", "Thinks he's a sword. Leaves sugar on everything."),
    "cotton": ("Fluff", "flutter", "soft", "Gone if it rains. Gone if you punch, too."),
    "corndog": ("Corny", "march", "crisp", "Tells one joke. It's on the stick."),
    "onionring": ("Ringo", "roll", "crisp", "Makes people cry, then denies it."),
    "mozz": ("Stretch", "march", "wet", "Long goodbyes. Very, very long."),
    "burnt": ("Charlie Coal", "hop", "crisp", "Was fine five minutes ago. Ask anyone."),
    "mystery": ("???", "weave", "wet", "The label says 'contains'. Then it stops."),
    "taco": ("Shelly", "flutter", "crisp", "Falls apart if you look at her from the side."),
    "pizza": ("Slice", "spin", "wet", "One eighth of a very large problem."),
}
# the cells of theme/assets/sp-dex.webp, 7 a row (made by tools/bench/sheet.html dex())
PICS = ("fries burger nugget wing hotdog chip shake cone slush fishstick shrimp pretzel can cola popcorn nacho cheesewheel quesadilla donut churro "
        "cotton corndog onionring mozz burnt mystery taco pizza").split()
TIERS = [10, 50, 150]
TIER_PAY = [10, 25, 60]

BOSS: dict = {
    "meadow": {"enter": "I see you. You want fries with that?", "sig": "Order up!", "open": "My salt! Where is my salt?",
               "hurt": "I am going soggy!", "low": "Not the basket!", "down": "I was... crispy... once.",
               "tell": "Both arms up means a log is coming: duck."},
    "ember": {"enter": "You smell like someone who asks for mild.", "sig": "Taste the heat!", "open": "My wing! My good wing!",
              "hurt": "That was my flapping side!", "low": "I need ranch. Now!", "down": "Tell them... I was spicy.",
              "tell": "One arm goes back: it comes from that side. Lean the other way."},
    "frost": {"enter": "Chill. You will.", "sig": "Brain freeze!", "open": "My head! Oh, my own head!",
              "hurt": "I'm dripping!", "low": "Somebody close the freezer door!", "down": "So... warm...",
              "tell": "Two low ones, then a heavy one: duck, duck, guard."},
    "salt": {"enter": "Admiral Fishstick. No relation to fish.", "sig": "Fire all rectangles!", "open": "Man overboard! It's me!",
             "hurt": "My coating!", "low": "Women, children and breadcrumbs first!", "down": "I go down... with the dip.",
             "tell": "He fires from the hand he lifts. Lean away from it."},
    "storm": {"enter": "Do not shake me. Everyone shakes me.", "sig": "Contents under pressure!", "open": "Going... flat...",
              "hurt": "Psssssht!", "low": "I'm all out of bubbles!", "down": "Best before... today.",
              "tell": "He swings like a pendulum: left, right, left."},
    "cheddar": {"enter": "I am Nacho. Nacho problem. Nacho friend.", "sig": "Cheese slide!", "open": "I'm stuck to myself!",
                "hurt": "My crunchy corner!", "low": "Everything is melting!", "down": "That was... nacho best fight.",
                "tell": "Both fists up means the mountain is coming down: guard."},
    "sugar": {"enter": "Darling. You are not on the guest list.", "sig": "Let them eat me!", "open": "My glaze is running!",
              "hurt": "Not the sprinkles!", "low": "Fetch my sugar! All of it!", "down": "I was... delicious.",
              "tell": "She spins once before she throws."},
    "bog": {"enter": "Come closer, dearie. Mind the batter.", "sig": "Into the pot!", "open": "Who turned off my fryer?",
            "hurt": "My crust, you brute!", "low": "I'm coming off my stick!", "down": "Undercooked... after all these years.",
            "tell": "Her arm goes up on the side it comes from. Lean away."},
    "gloom": {"enter": "Guess. What. I. Am.", "sig": "Surprise ingredient!", "open": "Is it... chicken? Am I chicken?",
              "hurt": "That was possibly my elbow!", "low": "Please. Read the label.", "down": "I never... found out.",
              "tell": "Both fists up first: guard. Then one side, then the other."},
    "citadel": {"enter": "Welcome. May I take your teeth?", "sig": "Supersize!", "open": "My crown! It's just cardboard!",
                "hurt": "You can't return that!", "low": "I want to speak to MY manager!", "down": "Have... a nice... day.",
                "tell": "He does everything the others did. You've beaten all of it."},
}
CHAMPION = {"enter": "Extra large. Extra angry.", "open": "Who moved the floor?", "down": "To go... please."}

# the corner crew between rounds and when something goes right (also spoken)
CREW = {
    "corner1": ["pickles", "Good round. Breathe out. Shoulders down."],
    "corner2": ["brocco", "Last round! I shall guard your water bottle with my life."],
    "corner3": ["pickles", "Sip of air. They look more nervous than you do."],
    "corner4": ["brocco", "You are doing splendidly. I taught you that."],
    "warm": ["brocco", "Round one! Find your rhythm."],
    "guard1": ["pickles", "You read that like a menu."],
    "guard2": ["brocco", "Not a scratch! On me, I mean. But also on you!"],
    "combo1": ["pickles", "Look at those hands go!"],
    "combo2": ["brocco", "I have run out of fingers to count on!"],
    "perfect": ["pickles", "Right on the beat. Right on the nose."],
    "gold": ["brocco", "The golden one! You got the golden one!"],
    "down": ["pickles", "Shake it off. I've been in a jar. You'll be fine."],
    "order": ["pickles", "Order complete. Chef's kiss."],
    "free": ["brocco", "Free! They are free! Somebody hug the knight!"],
}
CALLS = {"round1": "Round one!", "round2": "Round two!", "round3": "Final round!", "open": "Wide open! Hit the gold!",
         "finish": "Finish it!", "ko": "Knock-out!", "champ": "Champion coming in!", "new": "New snack!"}


def first_seen():
    """kind -> the territory where it walks in for the first time."""
    out: dict = {}
    for L in W.LANDS:
        for n in range(1, 6):
            kind = L["enemies"][min(n, len(L["enemies"])) - 1] if n <= 4 else None
            if kind and kind not in out:
                out[kind] = "%s-%d" % (L["key"], n)
    return out


FIRST = first_seen()


def ladder(tid):
    """The snacks of a territory: the land's kinds one at a time, with the last land's kinds for company at the start."""
    li, n = W.split_tid(tid)
    own = W.LANDS[li]["enemies"]
    have = list(own) if n >= 4 else list(own[:n])
    if n <= 2 and li:
        have += [k for k in W.LANDS[li - 1]["enemies"][-2:] if k not in have]
    return have


def new_kind(tid):
    return next((k for k, t in FIRST.items() if t == tid), None)


def orders(tid):
    """The three chef's orders of a territory: [{"k", "n", "what", "text"}]."""
    li, n = W.split_tid(tid)
    L = W.LANDS[li]
    step = li // 2
    punch = next((m for m in L["emphasis"] if m in ("jab", "hook", "uppercut", "hammer")), "jab" if li < 1 else "uppercut")
    kind = L["enemies"][min(n, len(L["enemies"])) - 1]
    if n == 1:
        rows = [("combo", 12 + 2 * step, None), ("gold", 1, None), ("vigor", 70, None)]
    elif n == 2:
        rows = [("clean", 8 + step, punch), ("flurry", 12, None), ("perfect", 8 + 2 * step, None)]
    elif n == 3:
        rows = [("kinds", 10 + step, kind), ("dodge", 1, None), ("combo", 18 + 2 * step, None)]
    elif n == 4:
        rows = [("guard", 1, None), ("perfect", 12 + 2 * step, None), ("gold", 1, None)]
    else:
        rows = [("guard", 2, None), ("finish", 12, None), ("vigor", 50, None)]
    return [{"k": k, "n": num, "what": what, "text": order_text(k, num, what, L)} for k, num, what in rows]


def order_text(k, n, what, L):
    if k == "clean":
        return "Land %d clean %s" % (n, {"jab": "jabs", "hook": "hooks", "uppercut": "uppercuts", "hammer": "hammer fists"}[what])
    if k == "kinds":
        return "Flatten %d of %s" % (n, SNACKS[what][0])
    return {"combo": "Reach a combo of %d" % n, "gold": "Smash the golden snack", "vigor": "Finish with %d%% vigor or more" % n,
            "flurry": "%d punches on the cage" % n, "perfect": "%d hits right on the beat" % n, "dodge": "Don't let one attack touch you",
            "guard": "Dodge a whole attack to break the guard" + (", twice" if n > 1 else ""),
            "finish": "%d punches in the finish" % n}[k]


def measure(order, st):
    """How far a finished battle got with an order."""
    k, f = order["k"], st["facts"]
    if k == "combo":
        return st["max_combo"]
    if k == "flurry":
        return st["flurry"]
    if k == "clean":
        return f["clean"].get(order["what"], 0)
    if k == "kinds":
        return f["kinds"].get(order["what"], 0)
    if k == "dodge":
        return 1 if f["body"] > 0 and f["body_miss"] == 0 else 0
    return f[k]


def clean_facts(raw, landed):
    """What the browser says happened, bounded by what can have happened (landed = hits + weak hits)."""
    raw = raw if isinstance(raw, dict) else {}

    def num(v, hi):
        try:
            return max(0, min(hi, int(v or 0)))
        except (TypeError, ValueError, OverflowError):
            return 0

    def table(name, allowed):
        t = raw.get(name)
        out: dict = {}
        left = landed
        for k, v in (t.items() if isinstance(t, dict) else []):
            if k in allowed and left > 0:
                out[k] = num(v, left)
                left -= out[k]
        return {k: v for k, v in out.items() if v}
    return {"perfect": num(raw.get("perfect"), landed), "gold": num(raw.get("gold"), 3), "vigor": num(raw.get("vigor"), 100),
            "guard": num(raw.get("guard"), 3), "finish": num(raw.get("finish"), 200), "body": num(raw.get("body"), 2000),
            "body_miss": num(raw.get("body_miss"), 2000), "clean": table("clean", W.MOVES), "kinds": table("kinds", SNACKS)}


def apply_orders(save, tid, st, cleared):
    """Orders filled for the first time in this battle. They only count when the territory is won. Returns rewards."""
    if not cleared:
        return []
    done = list((save["terr"].get(tid) or {}).get("orders") or [])
    out = []
    for i, o in enumerate(orders(tid)):
        if i not in done and measure(o, st) >= o["n"]:
            done.append(i)
            out.append({"kind": "order", "text": o["text"]})
    if out:
        save["terr"] = dict(save["terr"], **{tid: dict(save["terr"][tid], orders=sorted(done))})
    return out


def tier_of(n):
    return sum(1 for t in TIERS if n >= t)


def apply_dex(save, st):
    """Count the flattened snacks; a new tier is a reward with its own sprouts. Returns (rewards, sprouts)."""
    dex = dict(save.get("dex") or {})
    out, pay = [], 0
    for k, v in st["facts"]["kinds"].items():
        was = int(dex.get(k) or 0)
        dex[k] = min(10 ** 6, was + v)
        for t in range(tier_of(was), tier_of(dex[k])):
            out.append({"kind": "dex", "id": k, "tier": t + 1})
            pay += TIER_PAY[t]
        if not was:
            out.append({"kind": "met", "id": k})
    save["dex"] = dex
    return out, pay


BELTS = [(0, "Paper napkin"), (6, "Tea towel"), (18, "Oven mitt"), (36, "Checked apron"), (60, "Rolling pin belt"), (90, "Copper pan belt"),
         (130, "Cast iron belt"), (180, "Chef's whites"), (240, "Silver whisk belt"), (310, "Golden ladle belt")]


def belt_points(save):
    return sum(int(t.get("stars") or 0) + len(t.get("orders") or []) for t in save["terr"].values()) + \
        sum(tier_of(int(v or 0)) for v in (save.get("dex") or {}).values())


def belt(save):
    """The belt you wear, and how far it is to the next one."""
    pts = belt_points(save)
    i = max(n for n, (need, _) in enumerate(BELTS) if pts >= need)
    nxt = BELTS[i + 1] if i + 1 < len(BELTS) else None
    return {"n": i, "name": BELTS[i][1], "points": pts, "from": BELTS[i][0], "next": nxt[1] if nxt else None, "need": nxt[0] if nxt else pts}


def public():
    return {"snacks": {k: {"name": v[0], "walk": v[1], "crunch": v[2], "line": v[3], "pic": PICS.index(k), "first": FIRST.get(k)} for k, v in SNACKS.items()},
            "tiers": TIERS, "boss_says": BOSS, "champion": CHAMPION, "crew": CREW, "calls": CALLS, "belts": [list(b) for b in BELTS]}


def decorate(lands):
    """Put the ladder, the newcomer and the orders on the territories that get_game sends."""
    for L in lands:
        for t in L["territories"]:
            t.update(enemies=ladder(t["id"]), new=new_kind(t["id"]), orders=orders(t["id"]))
    return lands
