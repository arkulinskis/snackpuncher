# Snackpuncher

A single-player VR punching quest: the Greasy Horde (cartoon fast food with googly eyes) has overrun the realm of Nourra,
and you punch your way across ten lands, free 41 villagers, collect 100 treasures and restore the Everpot. It plays in
a VR headset through WebXR (Meta Quest Browser and other WebXR browsers), with an optional passthrough mode, in front
of a webcam (camera mode: your real punches, ducks, leans and blocks are tracked in the browser), and on an ordinary
screen with mouse, touch or keyboard. Every battle is a workout: the moves rotate between muscle groups and a
workout ledger keeps score. Built on [Anvil](https://anvil.works) and three.js.

- **App repo:** github.com/arkulinskis/snackpuncher (branch `master`). Anvil pulls `master`.
- **Live:** https://snackpuncher.arvifun.com

## What it does

**For everyone (no account needed):**
- **Landing page:** the promise, a storybook hero picture, realm-wide counters (heroes, snacks punched, villagers freed,
  calories), how it works, the ten lands, every move and the muscles it works, the companions, features, FAQ.
- **The Training Yard** (`#play/training`): a scripted lesson teaching every move one at a time, playable as a guest
  (nothing is saved; the results invite you to sign up).
- Sign-up / sign-in, feedback form, Privacy & Terms.

**For players:**
- **Journey** (`#journey`, home): the current quest objective, a quip from Pickles or Sir Broccolot, quest items, a
  parchment map of the ten lands (locked lands are clouded), the chosen land's five territories (stars, villager to
  rescue, the two treasures, best score, Fight / Go for ★★★ / locked), the daily bounty, the Chronicle (every story scene seen).
- **Battles** (`#play/<land>-<1..5>`): pre-battle panel (arrival scene for a land's first territory, moves in this
  battle, intensity, seated mode) then **Enter VR**, **VR with passthrough** (when the headset supports it) or
  **Play on this screen**. Snacks march down a path to the land's own procedural music; you punch (jab, hook,
  uppercut, hammer fist, lunge punch), duck breadstick logs, lean away from soda splashes and block sauce balls.
  Green ring = left fist, red = right, gold = either; arrows show hooks, uppercuts and hammer fists. Combos, multiplier,
  vigor, Spice Rage. Territories 1-4 end with a cage flurry that frees a villager; territory 5 is the land's boss
  (with a health bar). Results: stars, score, accuracy, best combo, estimated kcal, rewards, story scene, muscles worked,
  next / again / map. In VR the whole loop (start card, story, results, next territory) happens on punchable cards.
- **Box with your camera (no headset)** (2026-12-18, `theme/assets/sp-cam.js`): the webcam + Google's MediaPipe Pose
  Landmarker (loaded from jsDelivr/Google only when chosen; frames never leave the browser) track your nose, shoulders
  and wrists. A small get-in-position card (a progress ring, you already in the arena behind it) learns your neutral spot and
  shoulder width; then a real jab towards the camera, a swing up/down/sideways (uppercut, hammer fist, hook), ducking,
  leaning, both fists by the face (block) and both fists above the head (Spice Rage) play the battle. A full-screen
  **camera layer** over the game shows your camera picture as a faint ghost (Hidden/Faint/Clear in camera tuning) and
  your arms as lines with a green ball for the left fist and a red one for the right (no torso; a gold ring bursts
  from a fist when its punch counts), so you see your fists among the snacks. Once you're calibrated the layer is
  placed in the game's own space, so a fist ball covers a snack exactly when the game counts it as on it. Camera mode
  is forgiving: snacks are 1.6x bigger, the timing and reach windows are wider, a swing read the wrong way still
  counts, and straight jabs towards the camera are read from two depth estimates; "Can't see you" appears when you leave the frame
  (pauses after 4 s). Counts as a real fight (stars, treasures). Workout runs continue in camera mode.
  Extras (2026-12-18): a **hand-speed meter** (each punch in km/h on the HUD, the battle's fastest and average in the
  results, your record kept in this browser), **camera tuning** in the get-in-position panel (punch sensitivity
  Firm/Normal/Easy, camera delay None/Some/Lots for slow webcams and dim rooms) and a **highlight replay** (a clip of
  your best combo, the game with your camera layer over it, made in the browser, shown in the results with
  Save video; never uploaded).
- **Daily Gauntlet** (2026-12-18, Journey card): one battle a day (UTC), the same land and territory for every player
  and open whatever your progress (never a boss). The first clear of the day pays 40 sprouts plus 10 per streak day
  (up to +70); replays only improve today's best. A 14-day calendar shows your streak.
- **The boss round** (2027-01-02): every battle has three rounds with a bell and a word from the corner (Pickles and Sir Broccolot
  sit beside the path). Each of the ten bosses is a sculpted character with his own body, voice and lines: he enters as a giant,
  ends every round with a three-part attack you can learn to read (a white ring closes when it is time to dodge), then stands right in
  front of you with gold rings on his weak spots. Dodge the whole attack and your punches count double; miss one and he guards, but
  the next time he opens by himself. At zero you get a five-second finish, then the knock-out. The fourth territory of a land has a
  champion (a three-metre snack) who does this once.
- **Snacks with habits**: all 28 kinds are sculpted with faces, arms and legs; they march, roll, hop, spin, weave or flutter down the
  path and leap at you, and fly off when hit (into the boss, if there is one). New kinds come one at a time. One golden snack a battle.
- **Chef's orders, Snackdex, belts**: three orders per territory (combo, perfect timing, clean hooks, flawless dodging...), counted live and
  paid once; every kind of snack has a card in the Satchel with medals at 10, 50 and 150; stars, orders and medals together
  earn one of ten belts (Journey). Rules: `server_code/goals.py`.
- **PERFECT** hits on the beat, music that builds with your combo, a boss theme, crunches that fit the food, recorded voices
  (`tools/voice_boss.py`), a vegetable crowd and the land's colour that come back while you win.
- **Hit feedback** (2026-12-18): crumbs fly on in the punch's direction (further for harder punches); combo milestones
  (10, 25, 50, 100, then every 50) give a golden flash, a quick camera punch-in and a moment of slow-motion crumbs
  (only the effects slow; the music and judging don't).
- **Coach voice** (2026-12-18, battle menu checkbox, on by default): spoken callouts ("Left jab", "Duck", "Lean left")
  in follow-along and camera mode, plus combo milestones and boss damage, with the browser's own voices.
- **Phone as a punch sensor** (2026-12-18, battle menu, signed in): the screen shows a 6-character code; on the phone
  open `#remote` and type it. The phone's motion sensors feel each punch and send it straight to the screen over WebRTC
  (Google/Cloudflare STUN only; the server passes the two connection notes once through `phone_links`, deleted on
  connect or after 10 minutes). A phone punch lands on the punch snack due nearest in time (no hand or direction check);
  body moves stay on the keys, pad or camera. Hits buzz the phone.
- **Graphics** (2026-12-18): physically based materials with sky reflections, sun shadows, a shader sky per land (sun or
  moon, drifting clouds, stars in the Gloomfry Woods), height haze (exponential fog), drifting ground mist, soft glowing
  particles, a warm light flash where punches land. Computers also get bloom, light shafts from the sun, a wet path that
  mirrors the snacks and sky, softer 2048 shadows and a vignette ("high" tier; drops to "med" by itself if the frame
  rate sinks; phones and the headset use "med", the headset without prop shadows).
- **Follow along (no headset)** (button beside Play on this screen): the snacks play themselves on the beat with the
  music on, and big callouts a beat early (LEFT JAB, DUCK, LEAN LEFT) tell you what to shadowbox in front of a TV or
  laptop. It logs minutes, kcal and muscles to the workout log (shown as Follow-along) but never stars, treasures,
  unlocks or the realm counters. Guests can follow the Training Yard (nothing saved).
- **Workout runs** (Journey card, Workout page): pick 10, 20 or 30 minutes and see the planned battles: your next
  territory, today's bounty, cleared territories of the land for your least-worked muscle, then other cleared ones (new
  players: the Training Yard + Meadowmere). On a screen a 20-second Breathe countdown (pause / start now) starts the
  next battle by itself; about every ten minutes it is a 45-second sweat break (wipe the face pad). In VR, punch NEXT.
  The end shows a run summary (minutes, kcal, snacks, muscles, every battle logged since the run began).
- **Send it to your Quest**: without a headset on, the landing hero and the pre-battle panel show the address in big
  letters, "Send to my Quest" (Meta's Web Launch link with the page to open) and Copy link. Hidden where WebXR works.
- **Village** (`#village`): Hearthstead grows with every rescue (a little diorama and village level); Pickles' Market
  (Hearty Stew, Sprout Pouch, Bounce Boots) and Granny Marrow's Forge (Gauntlets x5 tiers, Pot-Lid Guard, Combo Charm,
  Spice Rage), which opens once Granny is freed in Frostfjord; glove trims; every villager's card.
- **Satchel** (`#satchel`): 10 collections x 10 treasures (one per land), quest items, a card per treasure; a finished
  collection unlocks a glove trim.
- **Workout** (`#workout`): totals, streak, minutes per day (14 days), muscle balance with a tip for the least-worked
  muscle, move counts, recent battles, battle settings (intensity, seated, no-fail, optional body weight, volumes),
  start a new journey.

**The story:** Pickles (a pickle who escaped a burger) and Sir Broccolot (a four-inch knight) guide you. You find the
broken Ladle of Plenty (Meadowmere) and the Everburning Coal (Ember Hollow), free Granny Marrow the smith (Frostfjord),
gather Tidal Sea Salt, Storm Honey and Cheddar Iron so she can mend it, find Olive the Bard's fiddle (Sugarspire), free
Olive (Grease Bog), fetch a Moonlemon to restore her voice (Gloomfry), wake the Ladle with her song and beat the
Deep-Fried King (the Drive-Thru Citadel).

**For admins** (`#admin`; your admin email (App Secret `admin_emails`) becomes an admin on first sign-in):
- **Overview:** people, players, battles, kcal, new feedback.
- **Players:** everyone's journey at a glance (land reached, stars, treasures, villagers, battles, last played).
- **Feedback inbox**, **Users** (make admin, disable), **Demo data** (five demo heroes at different stages, which feed
  the realm counters; remove or reload).

**New Dawn (2026-12-26), all in `theme/assets/sn-*.js`, `sp.js`, `sp-play.js`:**
- **First screen**: a burger on a stump and flying snacks you can punch right away (click, drag, tap, arrow keys or the two
  buttons). `SP.heroStage` in `sn-nd.js`; the journey map is `SP.mapStage`; the still pictures are `sn-hero/bun/move.webp`.
- **Battle menu in three choices**: how long (this battle, 5, 12, 20 minutes), how you play (standing, low impact, seated),
  how hard. One list of ways to play under it, first one green. Everything else is folded.
- **Sessions** have a warm-up and a cool-down shown by a jointed figure (`sn-figure.js`, exercises in `server_code/drills.py`).
- **Low impact** has no ducks and no lunges; **seated** also has nothing low or far. Same rewards; the log says which.
- **Difficulty that listens** (`SP.listen`): after a battle the next one gets 5 or 10% quicker or slower, says why, one
  tap undoes it. Never during a battle, never the Daily.
- **Big Bun** (`#play/combo`, `#combos`): teaches a real combination one punch at a time. The first is free, the other six and
  your own (up to 12) are lifetime access.
- **Move of the week** (`#move`, `#play/weekly`): by date, no background job.
- **A friend's ghost**: `server_code/Ghosts.py`, table `ghosts`; moves and timing only, 30 days, deletable on the Workout page.
- **Clip of the battle** (`sn-clip.js`): recorded in the browser, never uploaded; arms only, a burger over your head, or your face.
- **Room and shoulder check** once a day before headset, camera or follow-along battles; a sore spot makes that day easier on it.
- **In the headset**: a menu to punch, pause when it comes off, controllers and hands can be swapped. Store steps: `docs/QUEST_STORE.md`.

## Setting it up in Anvil (once)

1. In the Anvil editor: **Create app → Clone from GitHub**, and paste `https://github.com/arkulinskis/snackpuncher`.
2. **Users** service: email + password and "Continue with Google", sign-up allowed (already set in `anvil.yaml`; check it).
3. Open the app in the editor. If it shows a **Schema Mismatch** alert, choose **"The schema of the source code is correct"** so Anvil creates the tables.
4. **Run** it and sign up with **your admin email** (App Secret `admin_emails`) straight away (that account becomes the admin).
5. **Publish** (Publish → public URL, or your own domain). VR needs HTTPS, which Anvil provides.

<!-- libraries:start -->
## Libraries and outside services

What this project uses besides its own code. Generated by `APP_MAKER/tools/libraries.py`; to change it, edit `APP_MAKER/libraries/catalog.py` and re-run the script.

| Name | How it gets in | Used here for |
|---|---|---|
| [three.js](https://threejs.org) r158 | Copied into the app | Draws 3D scenes in the browser: shapes, lights, cameras, textures and VR. |
| [MediaPipe vision tasks](https://ai.google.dev/edge/mediapipe/solutions/guide) 0.10.14 | Loaded from a CDN | Google's small vision models for the browser: finding hands (21 points each), cutting a person out of a picture, and more. |
| [Arkvital music library (ArkMusic)](https://arkvital-media.addanapp.workers.dev) | Outside web service | Background music: the user's licensed Audiio tracks, streamed from our own Cloudflare R2 bucket by a small shared player. |
| [YouTube embeds](https://developers.google.com/youtube/player_parameters) | Outside web service | Plays a YouTube video inside the page (the privacy-friendlier youtube-nocookie address). |
| [Google Fonts](https://fonts.google.com) | Loaded from a CDN | Alegreya Sans, Cinzel |

**Built into the browser:** Canvas 2D, WebGL, WebXR, Speech synthesis, Web Audio API, Camera, microphone and screen, MediaRecorder, WebRTC, Device motion and orientation, Screen Wake Lock, Vibration, localStorage, Clipboard, File downloads (Blob).

**Anvil platform:** Anvil, Anvil Data Tables, Anvil Email, Anvil JS bridge (anvil.js), Anvil Secrets, Anvil Users, Anvil Google service, Anvil HTTP, Anvil timezones (anvil.tz).

**Build and test tools (not shipped):** axe-core, Node.js, Headless Chrome (DevTools Protocol), PyYAML.

<!-- libraries:end -->

## Working on it

See `.claude/skills/snackpuncher/SKILL.md`. In short:

```
python -I tools/check.py --ui                    # syntax, server tests, headless UI tests → ALL CHECKS PASSED
python -I tools/preview/devserver.py 8765        # the app on in-memory data: http://localhost:8765/  (?as=ana#journey, ?as=admin#admin)
python tools/deploy.py                           # dry run (needs PyYAML, so no -I)
python tools/deploy.py --push "Message"          # deploy: commit + push to GitHub, Anvil pulls it
```

## Project layout

```
web/            the interface: core.js/core.css (shared engine + design tokens), app.js (header, footer), pages/*.html
                pages/_sp.html = the game kit (data, battle patterns, 3D snacks, lands, music); pages/play.html = the battle + VR
client_code/    Main.py (the only Anvil form: bridge to the server, sign-in), legal.py
server_code/    content.py (the whole world: lands, items, story, upgrades), Game.py (progress + rewards), common.py,
                Accounts.py, Feedback.py, Admin.py, DemoData.py, legal_server.py
assets/         icon.svg + generated PNG icons, three.min.js (r158, served at _/theme/three.min.js)
tools/          sync_to_anvil.py (settings + table schema), deploy.py, check.py, preview/ (dev server, UI tests, screenshots), testing/
```
