/* sp-cam.js: camera mode, no headset (2026-12-18). The webcam watches you and Google's open-source MediaPipe Pose
   Landmarker (Apache 2.0, loaded from jsDelivr + Google's model storage only when you choose camera mode) finds your
   nose, shoulders and wrists ~30 times a second, on your device. Frames never leave the browser.

   SP.Cam() gives a tracker the battle (sp-play.js) reads:
     start()          ask for the camera, load the model (Promise; rejects with a plain-English message)
     step()           run the detector on the newest frame (call once per animation frame)
     calibrate(ms)    { progress 0..1, done } while you stand still in the frame: neutral head spot + shoulder width
     body()           { duck, lean } in metres from your neutral spot (duck > 0 = lower; lean > 0 = to your right)
     hands.L / .R     { x, y } metres from your neutral head (x right, y up), ext 0..1 (arm straight towards the camera)
     guard()          both fists up by your face (block)
     fistsUp()        both fists above your head (spice rage)
     punches()        the punches thrown since the last call: [{hand, x, y, dir: null|'up'|'down'|'left'|'right', vx, vy, speed (m/s, an estimate), power 0-1}]
     setSensitivity(k) 'firm' | 'normal' | 'easy' (SP.CAM_SENS)
     seen / lostFor   whether a body is in view, and for how long it hasn't been (seconds)
     draw(canvas)     the mirrored camera picture with your skeleton (green = left fist, red = right)
     overlay(canvas, a)  full-screen layer over the game: a faint picture (alpha a) + your arms as lines and balls
     feed(lm, world, tMs)  hand landmarks in directly (tests use this with SP_TEST.cam = 'fake'; no camera, no model)
     stop()           camera off
   Units: image coordinates are made square (x times the aspect), divided by your shoulder width and scaled to an
   average 0.38 m, so distance from the camera doesn't matter. MediaPipe's LEFT_WRIST is your own left hand. */
(function () {
  'use strict';
  var SP = window.SP = window.SP || {};
  var LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';   // same version as ML Showcase
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  var SHOULDER_M = 0.38;
  var NOSE = 0, LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24;
  var BONES = [[LS, RS], [LS, LE], [LE, LW], [RS, RE], [RE, RW], [LS, LH], [RS, RH], [LH, RH]];
  var PUNCH_SPEED = 1.5;      // m/s of the fist (across the picture, or towards the camera) that counts as a punch
  /* Punch sensitivity (the camera panel's setting): the fist speed that counts. Easy suits slow webcams and dim rooms,
     where the picture blurs and the measured speed comes out low. */
  SP.CAM_SENS = { firm: 2.0, normal: 1.5, easy: 1.1 };
  var COOLDOWN = 0.2;         // s between two punches of the same fist
  var taskP = null;

  function loadTask() {
    if (taskP) return taskP;
    taskP = import(LIB + '/vision_bundle.mjs').then(function (V) {
      return V.FilesetResolver.forVisionTasks(LIB + '/wasm').then(function (fs) {
        function opts(delegate) {
          return { baseOptions: { modelAssetPath: MODEL, delegate: delegate }, runningMode: 'VIDEO', numPoses: 1,
            minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 };
        }
        return V.PoseLandmarker.createFromOptions(fs, opts('GPU')).catch(function () { return V.PoseLandmarker.createFromOptions(fs, opts('CPU')); });
      });
    }).catch(function (e) {
      taskP = null;
      console.error('Pose tracker failed to load:', e);
      throw new Error('The body tracker could not be loaded (check your connection, then try again).');
    });
    return taskP;
  }
  function camError(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera permission was refused. Allow the camera for this site (the icon in the address bar), then try again.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera was found on this device.';
    if (n === 'NotReadableError') return 'The camera is busy in another app or tab. Close it there, then try again.';
    return 'The camera could not start' + (e && e.message ? ': ' + e.message : '.');
  }

  SP.Cam = function () {
    var fake = !!(window.SP_TEST && window.SP_TEST.cam === 'fake');
    var video = null, stream = null, task = null, lastVideoT = -1, aspect = 4 / 3;
    var lm = null, wl = null, lastSeen = 0, tNow = 0;
    var cal = null, calBuf = [], swEma = 0;
    var hands = { L: mkHand('L'), R: mkHand('R') };
    var queue = [];
    var tr = { seen: false, lostFor: 0, ready: false, hands: hands, fake: fake };
    var TH = PUNCH_SPEED;
    tr.setSensitivity = function (k) { TH = SP.CAM_SENS[k] || PUNCH_SPEED; };
    function mkHand(h) { return { hand: h, x: 0, y: 0, rx: 0, ry: 0, ext: 0, extI: 0, vx: 0, vy: 0, vext: 0, vextI: 0, t: 0, has: false, armed: true, last: -9, lastDir: null, peak: null }; }

    tr.start = function () {
      if (fake) { tr.ready = true; return Promise.resolve(tr); }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('This browser can\'t use a camera here (it needs a secure https page).'));
      var cam = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false })
        .catch(function (e) { throw new Error(camError(e)); });
      return Promise.all([cam, loadTask()]).then(function (r) {
        stream = r[0]; task = r[1];
        video = document.createElement('video');
        video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
        video.srcObject = stream;
        return video.play().then(function () {
          aspect = (video.videoWidth || 640) / (video.videoHeight || 480);
          tr.ready = true;
          return tr;
        });
      }, function (e) {
        // whichever half worked, let the camera go again
        Promise.resolve(cam).then(function (s) { if (s && !stream) s.getTracks().forEach(function (t) { t.stop(); }); }, function () {});
        throw e;
      });
    };
    tr.stop = function () {
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null; tr.ready = false;
      if (video) { video.srcObject = null; video = null; }
    };

    tr.step = function () {
      if (fake || !video || !task || video.readyState < 2) return;
      if (video.currentTime === lastVideoT) return;
      lastVideoT = video.currentTime;
      var ms = performance.now(), res;
      try { res = task.detectForVideo(video, ms); } catch (e) { console.error('Pose tracker:', e); return; }
      tr.feed(res.landmarks && res.landmarks[0], res.worldLandmarks && res.worldLandmarks[0], ms);
    };

    // image point -> square units (x mirrored, so your right hand is on the right like a mirror)
    function P(i) { var p = lm[i]; return { x: (1 - p.x) * aspect, y: p.y, v: p.visibility == null ? 1 : p.visibility }; }
    function ok(i) { return lm[i] && (lm[i].visibility == null || lm[i].visibility > 0.45); }
    tr.feed = function (landmarks, world, ms) {
      tNow = ms / 1000;
      lm = landmarks || null; wl = world || null;
      if (!lm || !ok(NOSE) || !ok(LS) || !ok(RS)) {
        tr.seen = false; tr.lostFor = lastSeen ? tNow - lastSeen : 99;
        return;
      }
      tr.seen = true; tr.lostFor = 0; lastSeen = tNow;
      var ls = P(LS), rs = P(RS);
      var sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
      if (!swEma) swEma = sw;
      // shoulder width only drifts slowly (you step closer or further); turning for a hook shouldn't change the scale
      if (!cal || Math.abs(tr.headRaw().y - cal.ny) < cal.sw * 0.4) swEma += (sw - swEma) * 0.02;
      if (!cal) return;
      var hn = P(NOSE), hk = SHOULDER_M / swEma, hx = (hn.x - cal.nx) * hk, hy = -(hn.y - cal.ny) * hk;
      ['L', 'R'].forEach(function (h) {
        var wi = h === 'L' ? LW : RW, si = h === 'L' ? LS : RS;
        var g = hands[h];
        if (!ok(wi)) { g.has = false; return; }
        var w = P(wi), k = SHOULDER_M / swEma;
        var x = (w.x - cal.nx) * k, y = -(w.y - cal.ny) * k;
        // how far the fist reaches towards the camera: MediaPipe's world z (metres, smaller = nearer the camera)
        var ext = 0;
        if (wl && wl[wi] && wl[si]) ext = Math.max(0, Math.min(1, ((wl[si].z - wl[wi].z) - 0.1) / 0.38));
        // a second opinion: the picture landmarks' own depth (same scale as x), in shoulder widths. Webcams see a
        // straight jab mostly as depth, which the world z alone often underreads (the user found jabs missed, 2026-12-18)
        var extI = 0;
        if (lm[wi].z != null && lm[si].z != null) extI = Math.max(0, Math.min(1.2, ((lm[si].z - lm[wi].z) * aspect / swEma - 0.25) * 0.6));
        // speed is measured against your head, so ducking, leaning or standing up isn't a punch
        var rx = x - hx, ry = y - hy;
        if (g.has && tNow > g.t) {
          var dt = Math.max(0.016, tNow - g.t), a = 0.55;
          g.vx += ((rx - g.rx) / dt - g.vx) * a; g.vy += ((ry - g.ry) / dt - g.vy) * a;
          g.vext += (((ext - g.ext) * 0.38) / dt - g.vext) * a;
          g.vextI += (((extI - g.extI) * 0.38) / dt - g.vextI) * a;
        }
        g.x = x; g.y = y; g.rx = rx; g.ry = ry; g.ext = ext; g.extI = extI; g.t = tNow; g.has = true;
        detect(g);
      });
    };
    /* A punch = the fist moving fast (across the picture or towards the camera); fires once per punch, at its fastest.
       Pulling the fist back after a swing (the opposite way, within 0.4 s) doesn't count. */
    var OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
    function detect(g) {
      var across = Math.hypot(g.vx, g.vy), fwd = Math.max(g.vext, g.vextI || 0) * 1.8;   // towards the camera counts a little extra
      var power = Math.max(across, fwd);
      if (!g.armed) { if (power < TH * 0.45) g.armed = true; return; }
      if (power >= TH && tNow - g.last > COOLDOWN) {
        if (!g.peak || power > g.peak.power) g.peak = { power: power, across: across, fwd: fwd, x: g.x, y: g.y, vx: g.vx, vy: g.vy };
        return;
      }
      if (g.peak) {   // past the fastest moment: report it
        var p = g.peak; g.peak = null; g.armed = false; g.last = tNow;
        var dir = null;
        if (p.across > TH * 0.8 && p.across > p.fwd * 0.75) dir = Math.abs(p.vx) > Math.abs(p.vy) ? (p.vx > 0 ? 'right' : 'left') : (p.vy > 0 ? 'up' : 'down');
        var pullBack = dir && g.lastDir && OPP[g.lastDir] === dir && tNow - g.lastAt < 0.4;
        g.lastAt = tNow; g.lastDir = pullBack ? null : dir;
        if (pullBack) return;
        queue.push({ hand: g.hand, x: p.x, y: p.y, dir: dir, vx: p.vx, vy: p.vy, speed: p.power,
                     power: Math.min(1, (p.power - TH) / 2.5 + 0.35) });
      }
    }
    tr.punches = function () { var q = queue; queue = []; return q; };
    tr.headRaw = function () { var n = P(NOSE); return { x: n.x, y: n.y }; };

    // stand still for a moment: your neutral head spot and shoulder width
    tr.calibrate = function (needMs) {
      if (!tr.seen || !lm) { calBuf = []; return { progress: 0, done: false, why: 'Step into the picture: head, shoulders and both hands.' }; }
      if (!ok(LW) || !ok(RW)) { calBuf = []; return { progress: 0, done: false, why: 'Both hands need to be in the picture. Step back a little.' }; }
      var n = P(NOSE), ls = P(LS), rs = P(RS);
      calBuf.push({ t: tNow, nx: n.x, ny: n.y, sw: Math.hypot(ls.x - rs.x, ls.y - rs.y) });
      var first = calBuf[0];
      if (calBuf.some(function (c) { return Math.hypot(c.nx - first.nx, c.ny - first.ny) > first.sw * 0.35; })) { calBuf = [calBuf[calBuf.length - 1]]; return { progress: 0, done: false, why: 'Hold still for a moment.' }; }
      if (first.sw < 0.09) return { progress: 0, done: false, why: 'You\'re a little far away. Step closer to the camera.' };
      if (first.sw > 0.5) return { progress: 0, done: false, why: 'You\'re too close. Step back until your hands fit in the picture.' };
      var prog = Math.min(1, (tNow - first.t) * 1000 / (needMs || 1200));
      if (prog >= 1) {
        var m = function (k) { return calBuf.reduce(function (a, c) { return a + c[k]; }, 0) / calBuf.length; };
        cal = { nx: m('nx'), ny: m('ny'), sw: m('sw') }; swEma = cal.sw;
        hands.L = mkHand('L'); hands.R = mkHand('R'); tr.hands = hands; queue = [];
        return { progress: 1, done: true };
      }
      return { progress: prog, done: false, why: 'Hold still…' };
    };
    tr.calibrated = function () { return !!cal; };
    tr.body = function () {
      if (!cal || !tr.seen) return { duck: 0, lean: 0 };
      var n = P(NOSE), k = SHOULDER_M / swEma;
      return { duck: (n.y - cal.ny) * k, lean: (n.x - cal.nx) * k };
    };
    // fists (in metres from your neutral head) relative to where your head is now
    function rel(g) { var b = tr.body(); return { x: g.x - b.lean, y: g.y + b.duck }; }
    tr.guard = function () {
      if (!cal || !tr.seen || !hands.L.has || !hands.R.has) return false;
      var l = rel(hands.L), r = rel(hands.R);
      return [l, r].every(function (p) { return Math.abs(p.x) < 0.26 && p.y > -0.36 && p.y < 0.12; }) && hands.L.ext < 0.55 && hands.R.ext < 0.55;
    };
    tr.fistsUp = function () {
      if (!cal || !tr.seen || !hands.L.has || !hands.R.has) return false;
      return rel(hands.L).y > 0.12 && rel(hands.R).y > 0.12;
    };

    tr.draw = function (cv) {
      var x = cv.getContext('2d'), W = cv.width, H = cv.height;
      x.clearRect(0, 0, W, H);
      if (video && video.readyState >= 2) { x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(video, 0, 0, W, H); x.restore(); }
      else { x.fillStyle = '#1c1610'; x.fillRect(0, 0, W, H); }
      if (!lm) return;
      function pt(i) { return [(1 - lm[i].x) * W, lm[i].y * H]; }
      x.lineCap = 'round'; x.lineWidth = Math.max(2, W / 90); x.strokeStyle = 'rgba(255,250,240,.85)';
      x.beginPath();
      BONES.forEach(function (b) { if (lm[b[0]] && lm[b[1]]) { var a = pt(b[0]), c = pt(b[1]); x.moveTo(a[0], a[1]); x.lineTo(c[0], c[1]); } });
      x.stroke();
      [[LW, '#4fb35f'], [RW, '#e2483a'], [NOSE, '#ffd36a']].forEach(function (d) {
        if (!lm[d[0]]) return;
        var p = pt(d[0]); x.fillStyle = d[1]; x.beginPath(); x.arc(p[0], p[1], Math.max(4, W / 34), 0, 6.2832); x.fill();
      });
    };
    /* For a clip (sn-clip.js): the camera picture itself, and where your head is in the mirrored picture (0..1; r in picture heights), or head null. */
    tr.picture = function () {
      if (!video || video.readyState < 2) return null;
      var n = lm && tr.seen && ok(NOSE) ? P(NOSE) : null;
      return { video: video, w: video.videoWidth || 640, h: video.videoHeight || 480, head: n && swEma ? { x: n.x / aspect, y: n.y - swEma * 0.08, r: swEma * 0.66 } : null };
    };
    /* overlay(canvas, alpha): the full-screen layer over the game (2026-12-18, the user's ask). Your camera picture is
       only a faint ghost (alpha 0 = none) and your arms are drawn as lines with a ball for each fist, no torso, so you
       see your fists among the snacks. The picture covers the screen like the game does, cropping at most a quarter of
       its width so both hands stay in view on a phone held upright.
       project(mx, my) -> [px, py] (optional, from the game): where a point mx metres right / my metres up of your
       neutral head lands on screen at the snacks' hitting distance. Given that (and once calibrated), the picture and
       the arms are placed in the game's own space, so a fist ball covers a snack exactly when the judge counts it as on
       it, instead of wherever the webcam's framing happens to put you. */
    tr.overlay = function (cv, alpha, project) {
      var x = cv.getContext('2d'), W = cv.width, H = cv.height;
      x.clearRect(0, 0, W, H);
      var dw = Math.min(Math.max(W, H * aspect), W * 1.35), dh = dw / aspect;
      if (dh < H) { dh = H; dw = dh * aspect; }
      var ox = (W - dw) / 2, oy = (H - dh) / 2;
      if (project && cal && swEma) {
        // image -> metres is linear (mx = ((1-u)*aspect - nx)*k, my = -(v - ny)*k); the game's projection at one depth
        // is close to linear too, so three projected points give the picture's place and size on screen
        var k = SHOULDER_M / swEma, o0 = project(0, 0), o1 = project(1, 0), o2 = project(0, 1);
        if (o0 && o1 && o2) {
          var ax = o1[0] - o0[0], ay = o0[1] - o2[1];
          dw = ax * aspect * k; dh = ay * k;
          ox = o0[0] - ax * cal.nx * k; oy = o0[1] - ay * cal.ny * k;   // so ox + (1-u)*dw = o0 + ax*mx, as pt() draws it
        }
      }
      if (alpha > 0 && video && video.readyState >= 2) {
        x.save(); x.globalAlpha = alpha; x.translate(ox + dw, oy); x.scale(-1, 1); x.drawImage(video, 0, 0, dw, dh); x.restore();
      }
      if (!lm || !tr.seen) return;
      function pt(i) { return [ox + (1 - lm[i].x) * dw, oy + lm[i].y * dh]; }
      var u = Math.min(W, H);
      [[LS, LE, LW, '#4fb35f', '#c9f2cf', 'L'], [RS, RE, RW, '#e2483a', '#ffd2cc', 'R']].forEach(function (a) {
        if (!ok(a[2]) || !ok(a[1])) return;
        var s = pt(a[0]), e = pt(a[1]), w = pt(a[2]);
        x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath(); x.moveTo(s[0], s[1]); x.lineTo(e[0], e[1]); x.lineTo(w[0], w[1]);
        x.strokeStyle = 'rgba(20,14,8,.55)'; x.lineWidth = u * 0.03; x.stroke();          // a dark edge so it reads on bright skies
        x.strokeStyle = 'rgba(255,250,240,.9)'; x.lineWidth = u * 0.016; x.stroke();
        x.beginPath(); x.arc(e[0], e[1], u * 0.014, 0, 6.2832); x.fillStyle = 'rgba(255,250,240,.9)'; x.fill();
        var r = u * 0.036;
        x.beginPath(); x.arc(w[0], w[1], r * 1.18, 0, 6.2832); x.fillStyle = 'rgba(20,14,8,.5)'; x.fill();
        x.beginPath(); x.arc(w[0], w[1], r, 0, 6.2832); x.fillStyle = a[3]; x.fill();
        x.beginPath(); x.arc(w[0] - r * 0.3, w[1] - r * 0.3, r * 0.35, 0, 6.2832); x.fillStyle = a[4]; x.fill();
        var g = hands[a[5]], since = g && g.last != null ? tNow - g.last : 9;   // a punch just counted: a ring bursts from that fist
        if (since >= 0 && since < 0.3) {
          x.beginPath(); x.arc(w[0], w[1], r * (1.2 + since * 6), 0, 6.2832);
          x.strokeStyle = 'rgba(255,211,106,' + (1 - since / 0.3).toFixed(2) + ')'; x.lineWidth = u * 0.012; x.stroke();
        }
      });
    };
    return tr;
  };
})();
