/* Camera mode test (python -I tools/ui_test.py --only cam.js): no real webcam in headless Chrome, so
   SP_TEST.cam = 'fake' makes sp-cam.js skip the camera and the model, and this script feeds it MediaPipe-shaped poses.
   Checks: the get-in-position panel, calibration from a standing pose, a duck moves the view down, both fists up by the
   face = guard, a fast left jab towards the camera is reported once as a left punch, then the test robot wins a
   Training Yard battle in camera mode. Also checks the graphics tier and the post effects ran without errors.
   Resolves to {ok, log}. */
(async function () {
  const log = [], bad = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, what, ms) {
    const end = Date.now() + (ms || 30000);
    while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(100); }
    throw new Error('timed out waiting for: ' + what);
  }
  const $ = (s) => document.querySelector(s);
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  // a standing person, 640x480 picture: nose at the middle, shoulders 0.2 of the width apart, guard up
  function pose(o) {
    o = o || {};
    const lm = [], wl = [];
    for (let i = 0; i < 33; i++) { lm.push({ x: 0.5, y: 0.6, z: 0, visibility: 0.9 }); wl.push({ x: 0, y: 0, z: 0, visibility: 0.9 }); }
    const dy = o.duck || 0;
    // image x is NOT mirrored here: the person's left shoulder appears on the image's right
    lm[0] = { x: 0.5, y: 0.3 + dy, z: 0, visibility: 0.99 };
    lm[11] = { x: 0.575, y: 0.45 + dy, z: 0, visibility: 0.99 }; lm[12] = { x: 0.425, y: 0.45 + dy, z: 0, visibility: 0.99 };
    lm[13] = { x: 0.6, y: 0.6 + dy, z: 0, visibility: 0.99 }; lm[14] = { x: 0.4, y: 0.6 + dy, z: 0, visibility: 0.99 };
    const lw = o.lw || { x: 0.54, y: 0.4 }, rw = o.rw || { x: 0.46, y: 0.4 };
    lm[15] = { x: lw.x, y: lw.y + dy, z: 0, visibility: 0.99 }; lm[16] = { x: rw.x, y: rw.y + dy, z: 0, visibility: 0.99 };
    wl[11] = { x: 0.18, y: -0.45, z: 0 }; wl[12] = { x: -0.18, y: -0.45, z: 0 };
    wl[15] = { x: 0.1, y: -0.5, z: -(o.lext || 0.15) }; wl[16] = { x: -0.1, y: -0.5, z: -(o.rext || 0.15) };
    return [lm, wl];
  }
  let clock = performance.now();
  function feed(o, stepMs) { clock += stepMs || 33; const p = pose(o); window.SP_GAME.cam().feed(p[0], p[1], clock); }
  try {
    window.SP_TEST = { autoplay: false, speed: 1, cam: 'fake', gfx: 'high' };
    window.UI_READY = false; location.hash = '#play/training';
    await until(() => window.UI_READY && $('[data-cam]'), 'the battle menu with the camera button', 60000);
    log.push('ok   menu shows "Box with your camera"');
    log.push('ok   graphics tier: ' + window.SP_GAME.gfx());
    UI.store.set('sp_check', '2020-01-01');
    $('[data-cam]').click();
    await until(() => $('[data-check-go]'), 'the room and shoulder check');
    $('[data-sore="shoulders"]').click(); await until(() => /go easier on your shoulders/.test($('[data-check-panel]').textContent), 'the sore choice'); $('[data-sore=""]').click();
    $('[data-check-go]').click();
    log.push('ok   room and shoulder check opens and closes');
    await until(() => $('[data-camcal]') && window.SP_GAME.cam() && window.SP_GAME.cam().ready, 'the get-in-position panel');
    log.push('ok   get-in-position panel open, fake camera ready');
    // camera tuning: sensitivity + delay, kept in this browser
    $('[data-tune="sens"][data-val="easy"]').click(); $('[data-tune="lag"][data-val="some"]').click();
    const tu = UI.store.get('sp_camtune', {});
    if (tu.sens !== 'easy' || tu.lag !== 'some') bad.push('tuning not saved: ' + JSON.stringify(tu)); else log.push('ok   camera tuning saved (easy, some delay)');
    $('[data-tune="sens"][data-val="normal"]').click(); $('[data-tune="lag"][data-val="none"]').click();
    // stand still ~1.5 s of feed time; the page loop calls calibrate() every frame
    for (let i = 0; i < 60; i++) { feed({}, 33); await sleep(30); }
    await until(() => window.SP_GAME.state() === 'battle', 'calibration to start the battle', 8000);
    if (window.SP_GAME.playMode() !== 'cam' || !window.SP_GAME.battle().cam) bad.push('battle did not start in camera mode');
    else log.push('ok   calibrated, battle started in camera mode');
    // the camera layer over the game: shown, full size, and your arms drawn on it (no torso: the hips stay empty)
    {
      feed({}); await sleep(120);
      const lay = $('[data-camlay]');
      const drawn = (px, py) => { const d = lay.getContext('2d').getImageData(Math.round(px * lay.width), Math.round(py * lay.height), 1, 1).data; return d[3] > 0; };
      if (!lay || lay.hidden || lay.width < 200) bad.push('camera layer not shown over the battle');
      else if (!$('[data-camcal]') && !drawn(0.5, 0.5) && !drawn(0.46, 0.4) && !drawn(0.54, 0.4)) bad.push('camera layer: no fists drawn');
      else if (drawn(0.5, 0.75)) bad.push('camera layer: torso drawn');
      else log.push('ok   camera layer: arms and fists over the game, no torso (' + lay.width + 'x' + lay.height + ')');
    }
    // the layer is in game space: the left fist ball sits where the judge places the left fist; snacks are bigger
    {
      const lay = $('[data-camlay]'), h = window.SP_GAME.cam().hands.L, pt = window.SP_GAME.layProject(h.x, h.y);
      const px = pt && lay.getContext('2d').getImageData(Math.round(pt[0]), Math.round(pt[1]), 1, 1).data;
      if (!px || !(px[1] > 150 && px[0] < 120)) bad.push('camera layer: left fist not drawn where the game puts it (' + (px ? Array.from(px).join(',') : 'off screen') + ')');
      else log.push('ok   camera layer lines up with the game: left fist ball at the judged spot');
      await until(() => window.SP_GAME.battle().live.some((o) => o.food && !o.done), 'a snack in flight', 15000);
      const sn = window.SP_GAME.battle().live.find((o) => o.food && !o.done);
      if (Math.abs(sn.obj.scale.x - 1.6) > 0.01) bad.push('camera mode snack scale ' + sn.obj.scale.x);
      else log.push('ok   camera mode snacks 1.6x bigger');
    }
    const cam = window.SP_GAME.cam();
    // duck 30 cm (in picture units the shoulders are 0.2 apart = 0.38 m)
    feed({ duck: 0.3 * 0.2 / 0.38 });
    const b = cam.body();
    if (!(b.duck > 0.25 && b.duck < 0.35)) bad.push('duck of 30 cm read as ' + b.duck.toFixed(3) + ' m'); else log.push('ok   duck read as ' + b.duck.toFixed(2) + ' m');
    feed({});
    if (!cam.guard()) bad.push('fists by the face should count as a guard'); else log.push('ok   guard (block) recognised');
    cam.punches();
    // a left jab: the fist goes towards the camera fast (world z), then comes back
    [0.15, 0.3, 0.5, 0.62, 0.64, 0.6, 0.45, 0.3, 0.2, 0.15, 0.15, 0.15].forEach((e) => feed({ lext: e }, 33));
    const ps = cam.punches();
    if (ps.length !== 1 || ps[0].hand !== 'L' || ps[0].dir !== null) bad.push('jab reported as ' + JSON.stringify(ps)); else log.push('ok   left jab reported once (power ' + ps[0].power.toFixed(2) + ')');
    // an uppercut with the right fist: lower it calmly first, then the wrist moves up fast in the picture
    for (let i = 0; i <= 20; i++) feed({ rw: { x: 0.46, y: 0.4 + i * 0.01 } }, 33);
    cam.punches();
    [0.6, 0.6, 0.55, 0.47, 0.38, 0.3, 0.27, 0.27, 0.3, 0.4, 0.5, 0.55, 0.55].forEach((y) => feed({ rw: { x: 0.46, y: y } }, 33));
    const up = cam.punches();
    if (!up.length || up[0].hand !== 'R' || up[0].dir !== 'up') bad.push('uppercut reported as ' + JSON.stringify(up)); else log.push('ok   right uppercut reported (dir up)');
    if (!(ps[0] && ps[0].speed > 1)) bad.push('punches carry no speed'); else log.push('ok   jab speed ' + (ps[0].speed * 3.6).toFixed(0) + ' km/h');
    // the speed meter: a jab the battle itself picks up shows km/h on the HUD
    [0.15, 0.3, 0.5, 0.62, 0.64, 0.6, 0.45, 0.3, 0.2, 0.15, 0.15, 0.15].forEach((e) => feed({ lext: e }, 33));
    await until(() => $('[data-speed]') && !$('[data-speed]').hidden && window.SP_GAME.battle().fastest > 0, 'the speed meter', 3000);
    log.push('ok   speed meter shows ' + $('[data-speed-n]').textContent + ' km/h');
    if (!window.SP_GAME.highlight()) log.push('note highlight recorder not available in this browser');
    else log.push('ok   highlight recorder running');
    // let the robot finish this battle in camera mode (keeps feeding a standing pose so it doesn't pause)
    window.SP_TEST.autoplay = true; window.SP_TEST.speed = 10;
    window.SP_GAME.battle().tscale = 10;
    const end = Date.now() + 120000;
    while (Date.now() < end && !/result/.test(String(window.SP_GAME.state()))) { feed({}); await sleep(50); }
    if (!/result/.test(String(window.SP_GAME.state()))) bad.push('camera battle never finished (' + window.SP_GAME.state() + ')');
    else log.push('ok   camera-mode battle finished (' + window.SP_GAME.state() + ')');
    await until(() => $('[data-results]'), 'the results panel', 15000);
    if (!$('[data-speedres]')) bad.push('no fastest-punch summary in the results'); else log.push('ok   results: ' + $('[data-speedres] b').textContent);
    if (!UI.store.get('sp_fastest', null)) bad.push('fastest punch record not kept');
    if (window.SP_GAME.highlight()) {
      await until(() => $('[data-highlight] video, [data-highlight] p:not(:first-child), [data-highlight] p.muted:not(:only-child)') || !/Making/.test($('[data-highlight]').textContent), 'the highlight', 20000);
      log.push('ok   highlight: ' + ($('[data-highlight] video') ? 'clip ready (' + $('[data-highlight] b').textContent + ')' : $('[data-highlight]').textContent.trim()));
    }
    // back to the menu turns the camera off
    const again = $('[data-again]'); if (again) again.click();
    await sleep(400);
    if (window.SP_GAME.cam()) bad.push('camera still on after going back to the menu'); else log.push('ok   camera off again in the menu');
    log.push('ok   graphics tier at the end: ' + window.SP_GAME.gfx());
  } catch (e) { bad.push(String(e && e.message || e)); }
  window.SP_TEST = null;
  if (errors.length) bad.push('page errors: ' + errors.join(' / '));
  bad.forEach((b) => log.push('FAIL ' + b));
  return { ok: !bad.length, log: log };
})();
