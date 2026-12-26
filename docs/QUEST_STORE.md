# Snackpuncher on the Meta Horizon Store: the release file

Snackpuncher is **not** in the store. This file is the way there: what is ready, what only you can do, and every text and
size the form asks for. Checked against Meta's own pages on 2026-12-26 (links at the end). Meta changes these pages, so
look again on the day you submit.

The packaged app is this website inside a small Android shell made by Meta's Bubblewrap tool. Updates to the game go live
with the website; you only build and upload again when the shell changes (name, icon, start address, version).

## What the website already does for it

| Needed | Where |
|---|---|
| Web app manifest with name, colours, 192 and 512 icons, a maskable icon and a start address | `/_/api/manifest.json` (`server_code/QuestStore.py`) |
| The start page is the game, not marketing | `/?app=1#quest`: one "Enter VR" card; inside the packaged app it goes into VR by itself |
| Proof that the app and the site belong together | `/.well-known/assetlinks.json`, filled in on **Admin, Quest store** |
| Opens without internet after the first visit | the service worker plus the last known world; Training Yard, Big Bun and the weekly fight work, results of an account need internet |
| Controllers and bare hands, and switching between them | `theme/assets/sp-play.js` |
| Pause when the headset comes off or the Meta menu opens; the picture keeps drawing, hands are hidden, nothing can hit you | `vrPause` / `vrResume` in `sp-play.js` |
| Comfort: you never move, no camera shake, snacks come from the front only | design of the game |
| Standing, low impact and seated play, left- or right-handed | the battle menu and the in-headset menu |
| Room and shoulder check once a day | the headset's own boundary stays the safety system |

## What you need first (only you can do this)

1. A Meta developer account with a verified organisation at developers.meta.com. You sign the agreements yourself.
2. A Quest with developer mode on, a USB-C cable and Meta Quest Developer Hub on the computer.
3. The New Dawn version published at https://snackpuncher.arvifun.com (the tool reads the live manifest).
4. Node 18 or newer. Bubblewrap offers to download the right Java and Android tools itself: say yes.

## Build it (about an hour the first time)

1. In an empty folder **outside** this repository:
   `npm i -g @meta-quest/bubblewrap-cli`
2. `bubblewrap init --manifest="https://snackpuncher.arvifun.com/_/api/manifest.json" --metaquest`
   - Application ID: `com.arvifun.snackpuncher` (can never change once it is in the store)
   - App mode: **immersive**
   - Start address: keep `/?app=1#quest`
   - It makes a **signing key** and asks for two passwords. Keep the key file and passwords in your password manager.
     Without them you can never update the app. Never put them in a repository.
3. Print the fingerprint: `keytool -list -v -keystore android.keystore -alias android`. Copy the SHA-256 line.
4. On the website: **Admin, Quest store**. Type the application ID and the fingerprint, save, and open
   https://snackpuncher.arvifun.com/.well-known/assetlinks.json: both must be there. (If this is wrong the app shows an address bar.)
5. In the made project, `app/build.gradle`: `targetSdk` as the current requirements page says (34 on the day this was
   written); replace `jcenter()` with `mavenCentral()` if it is still there.
6. `bubblewrap build` makes `app-release-signed.apk`.
7. Try it: headset on the cable, `adb install app-release-signed.apk`, then Library, Unknown sources, Snackpuncher.

For every later upload raise the version code in `twa-manifest.json`, then `bubblewrap update` and `bubblewrap build`.

## Send it in

1. developers.meta.com, My Apps, Create new app, platform Meta Horizon Store.
2. Upload the APK with Quest Developer Hub to the **alpha** channel. Invite yourself and two or three friends; play a week.
3. Fill in the listing (texts below), the pictures, the age-rating questions and the data-use form.
4. Submit at least two weeks before the day you want it out. Leave the date open until it is approved.

## Listing texts

**Name:** Snackpuncher

**Short description:** Punch the fast food. Save the realm. A boxing workout dressed as a quest.

**Long description:**
Burgers, fries and milkshakes march at you to the beat. Jab them, hook them, duck the breadstick logs and lean away from
the soda. Free 41 villagers across ten lands, collect 100 treasures and face ten bosses.

Learn real combinations with Big Bun: he shows a jab, you give it back, he adds a cross, then a hook, until you can box the
whole thing by yourself.

Pick 5, 12 or 20 minutes with a warm-up and a cool-down. Play standing, low impact without squats and lunges, or sitting on
a chair. The game can follow your pace between battles and always tells you what it changed.

Send a friend a link and let them box beside your see-through ghost, move for move.

No ads. All ten lands and the Daily Gauntlet are free.

**Category:** Games; genres: Fitness, Rhythm, Action. **Players:** single player. **Modes:** sitting, standing, stationary boundary
(about 2 by 2 metres). **Input:** Touch controllers, hand tracking. **Comfort:** Comfortable (you never move).
**Internet:** needed for the first start and for saving; training works offline. **Language:** English.
**Website:** https://snackpuncher.arvifun.com **Support:** support@addanapp.com **Privacy:** the Privacy page of the website.

Do not write "lose weight", "burn X calories" or anything medical: calories are an estimate everywhere in the game.

**Age rating (the IARC questions):** cartoon violence against food, no blood, no chat, no user pictures, a shared link with a
nickname, one optional purchase on the website. Quest accounts can belong to children from 10 up; answer the target-age
question deliberately.

**Data use:** e-mail and name of an account, game progress, an optional body weight (only for the estimate). Headset movement
is used on the device; a ghost link stores hand moves and timing of one battle for up to 30 days, only when the player makes it.

## Pictures the form wants

| Picture | Size in pixels |
|---|---|
| Hero cover | 3000 x 900 |
| Landscape cover | 2560 x 1440 |
| Square cover | 1440 x 1440 |
| Portrait cover | 1008 x 1440 |
| Small landscape | 1080 x 360 |
| Logo, transparent | up to 9000 x 1440 |
| Icon, no transparency | 512 x 512 (`theme/assets/icon-512.png`) |
| Icon in two layers, back and front | 512 x 512 each, the front inside the middle 392 |
| Five screenshots, unedited and without added text | 2560 x 1440 |
| Trailer (optional) | 30 seconds to 2 minutes, 1080p or higher, MP4, plus a 2560 x 1440 cover |

Take the screenshots in the headset (Quest Developer Hub, Capture): they must show what the player sees. Good five: a
burger bursting in Meadowmere, Big Bun in the middle of a combination, a boss, the map cards, a passthrough battle in a room.
The covers may use no other brand, no price and no "best" or award words.

## The money question

The website sells one extra once (Big Bun's other combinations and your own ones). Apps in the store may have to use Meta's
own payments for things sold inside them. So the packaged app shows **no price and no buy button**; an account that already
has the extra keeps it. Read Meta's current payment rules before changing that.

## Honest list: what nobody has tested yet

These need a real headset. The code is there and was tried with pretend input on a computer only.

- [ ] Steady 72 frames a second in a full battle and a boss, on a Quest 2 if you can borrow one (Performance rules)
- [ ] Something visible within 4 seconds of the start
- [ ] The packaged app goes into VR by itself (it needs the installed app, not the browser)
- [ ] Taking the headset off and on, and the Meta button, pause and come back with a 3-second count
- [ ] Holding the Meta button puts you back in the middle
- [ ] Put the controllers down and carry on with bare hands, and back again, in the middle of a battle
- [ ] Passthrough battle in a real room
- [ ] A whole seated battle and a whole low-impact battle: every snack within reach, nothing asks for a squat
- [ ] Aeroplane mode, then start: training and Big Bun open
- [ ] Sound level against the headset's own volume; text readable at arm's length
- [ ] The daily room and shoulder check card can be read and punched away

## Meta's pages this was checked against

- https://developers.meta.com/vr/documentation/web/pwa-overview
- https://developers.meta.com/vr/documentation/web/pwa-packaging
- https://developers.meta.com/vr/documentation/web/pwa-webxr-gs
- https://developers.meta.com/horizon/resources/publish-quest-req
- https://developers.meta.com/horizon/resources/asset-guidelines
- https://developers.meta.com/horizon/documentation/web/pwa-submit-app
