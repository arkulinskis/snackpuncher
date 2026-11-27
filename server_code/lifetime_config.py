"""What lifetime access means in THIS app (Lifetime.py is the same in every app; this file is the app's own).

    APP_NAME   shown on the offer and on the Stripe receipt
    FREE       what everyone gets (shown on the offer, so people see what they keep)
    PAID       what $34 unlocks (shown on the offer); keep each line short
    CAPS       fair-use limits for lifetime buyers per month, e.g. {"scans": 20} (check with Lifetime.within_cap)
    FREE_CAPS  the same limits for free users, e.g. {"scans": 3}
Written by tools/lifetime_rollout.py from APP_MAKER/money/lifetime/plan.json; edit freely afterwards.
"""
APP_NAME = "Snackpuncher"
FREE = [
    "The Training Yard and the first land, Meadowmere",
    "Follow-along mode and workout runs on what you can play",
    "The workout log",
]
PAID = [
    "Lands 2 to 10 and the rest of the story",
    "Their villagers and treasures",
    "Upgrades at the market and the forge",
]
CAPS = {}
FREE_CAPS = {}
