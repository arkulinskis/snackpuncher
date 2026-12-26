"""What lifetime access means in THIS app (Lifetime.py is the same in every app; this file is the app's own).

    APP_NAME   shown on the offer and on the Stripe receipt
    FREE       what everyone gets (shown on the offer, so people see what they keep)
    PAID       what the one-time price unlocks (shown on the offer); keep each line short
    PRICE      the one-time price in US dollars
    CAPS       fair-use limits for lifetime buyers per month, e.g. {"scans": 20} (check with Lifetime.within_cap)
    FREE_CAPS  the same limits for free users, e.g. {"scans": 3}
Written by tools/lifetime_rollout.py from APP_MAKER/money/lifetime/plan.json; edit freely afterwards.
"""
APP_NAME = "Snackpuncher"
FREE = [
    "All ten lands, bosses, treasures and the Daily Gauntlet",
    "Sessions of 5, 12, 20 and 30 minutes",
    "Seated, low impact and every comfort setting",
    "Big Bun's first combination and the Move of the week",
    "Clips, and two ghost links at a time",
]
PAID = [
    "Big Bun's combo book: six more real combinations",
    "Build your own combinations, taught step by step",
    "Twenty ghost links at a time instead of two",
]
PRICE = 9
CAPS = {}
FREE_CAPS = {}
