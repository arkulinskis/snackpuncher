/* sn-clip.js: SP.Clip, a video clip of one battle made in this browser (2026-12-26): the game and you in one picture.
   Nothing is uploaded: the clip lives in this page's memory until the player saves or shares it. Its sound is the game's own generated
   music and hits (SP.Audio.tap); the licensed menu tracks and the coach voice are never in it.
     who    'arms'   the game with your arms as lines and fist balls (never the camera picture)
            'burger' your camera picture beside the game, a burger drawn over your head. No tracked head = no picture at all
            'face'   your camera picture as it is (only when the player picks it)
     shape  'wide' 1280 x 720 or 'tall' 720 x 1280
     SP.Clip({game, cam(), project, audio, who, shape}) -> start(), tick(ms) after each render, note(score, combo), pause(on),
     finish() -> Promise<{url, file, seconds} | null>, dispose(). SP.Clip.supported() */
(function () {
  'use strict';
  var SP = window.SP, MAX_S = 180;
  function type() {
    var MR = window.MediaRecorder, t = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    if (!MR || !MR.isTypeSupported) return '';
    for (var i = 0; i < t.length; i++) if (MR.isTypeSupported(t[i])) return t[i];
    return '';
  }
  function cover(x, img, iw, ih, dx, dy, dw, dh, mirror) {
    var s = Math.max(dw / iw, dh / ih), w = iw * s, h = ih * s, ox = dx + (dw - w) / 2, oy = dy + (dh - h) / 2;
    x.save(); x.beginPath(); x.rect(dx, dy, dw, dh); x.clip();
    if (mirror) { x.translate(ox + w, oy); x.scale(-1, 1); x.drawImage(img, 0, 0, w, h); } else x.drawImage(img, ox, oy, w, h);
    x.restore();
    return { x: ox, y: oy, w: w, h: h };
  }
  /* The mask: a round burger, opaque, wider than the head it covers. */
  function burger(x, cx, cy, r) {
    function blob(y, ry, c) { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy + y * r, r, ry * r, 0, 0, 6.2832); x.fill(); }
    x.fillStyle = '#e0a458'; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
    blob(0.52, 0.42, '#d79b52'); blob(0.3, 0.3, '#6b3a1f'); blob(0.16, 0.24, '#ffc93c'); blob(0.06, 0.24, '#6fbf4a');
    x.fillStyle = '#e0a458'; x.beginPath(); x.ellipse(cx, cy - 0.06 * r, r, r * 0.94, 0, Math.PI, 0); x.fill(); blob(-0.06, 0.2, '#e0a458');
    x.fillStyle = '#fff6dc';
    for (var i = 0; i < 7; i++) { x.beginPath(); x.ellipse(cx + Math.cos(i * 2.4) * r * 0.5, cy - r * (0.55 + 0.2 * Math.sin(i * 1.7)), r * 0.06, r * 0.035, i, 0, 6.2832); x.fill(); }
    [-1, 1].forEach(function (s) {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + s * r * 0.32, cy - r * 0.12, r * 0.2, 0, 6.2832); x.fill();
      x.fillStyle = '#1b130c'; x.beginPath(); x.arc(cx + s * r * 0.3, cy - r * 0.08, r * 0.09, 0, 6.2832); x.fill();
    });
  }
  SP.Clip = function (o) {
    var tall = o.shape === 'tall', W = tall ? 720 : 1280, H = tall ? 1280 : 720;
    var cv = document.createElement('canvas'), arms = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d'), mime = type(), rec = null, stream = null, chunks = [], live = false, t0 = 0, last = 0, stopped = null, held = 0, heldAt = 0, score = 0, combo = 0;
    var me = o.who === 'burger' || o.who === 'face';
    function draw() {
      var g = o.game, cam = o.cam && o.cam(), split = me && cam, a = [0, 0, W, H];
      x.fillStyle = '#1c1610'; x.fillRect(0, 0, W, H);
      if (split) a = tall ? [0, 0, W, 700] : [460, 0, W - 460, H];
      var at = cover(x, g, g.width, g.height, a[0], a[1], a[2], a[3]);
      if (cam && !me) {   // arms only: drawn on a canvas of their own with the picture switched off
        if (arms.width !== g.width || arms.height !== g.height) { arms.width = g.width; arms.height = g.height; }
        var pr = o.project && function (mx, my) { var p = o.project(mx, my); return p && [p[0] * arms.width, p[1] * arms.height]; };
        cam.overlay(arms, 0, pr);
        x.drawImage(arms, at.x, at.y, at.w, at.h);
      }
      if (split) {
        var b = tall ? [0, 700, W, H - 700] : [0, 0, 460, H], p = cam.picture(), okHead = p && (o.who === 'face' || p.head);
        if (okHead) {
          var v = cover(x, p.video, p.w, p.h, b[0], b[1], b[2], b[3], true);
          if (o.who === 'burger') { x.save(); x.beginPath(); x.rect(b[0], b[1], b[2], b[3]); x.clip(); burger(x, v.x + p.head.x * v.w, v.y + p.head.y * v.h, p.head.r * v.h); x.restore(); }
        } else { x.fillStyle = '#2f6d3a'; x.fillRect(b[0], b[1], b[2], b[3]); x.fillStyle = '#fffaf0'; x.font = '700 30px sans-serif'; x.textAlign = 'center'; x.fillText('Out of the picture', b[0] + b[2] / 2, b[1] + b[3] / 2); }
      }
      x.textAlign = 'left'; x.font = '800 30px sans-serif'; x.lineWidth = 6; x.strokeStyle = 'rgba(20,14,8,.75)'; x.fillStyle = '#fffaf0';
      [['SNACKPUNCHER', 24, 46], [score.toLocaleString() + (combo > 2 ? '   ' + combo + ' combo' : ''), 24, 86]].forEach(function (t) { x.strokeText(t[0], t[1], t[2]); x.fillText(t[0], t[1], t[2]); });
    }
    var c = {
      who: o.who,
      start: function () {
        if (!mime || !cv.captureStream) return false;
        try {
          stream = cv.captureStream(30);
          var snd = o.audio && o.audio.tap && o.audio.tap();
          if (snd) snd.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
          rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
        } catch (e) { console.error('Clip:', e); return false; }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        stopped = new Promise(function (res) { rec.onstop = res; });
        draw(); rec.start(1000); live = true; t0 = performance.now();
        return true;
      },
      tick: function (now) {
        if (!live || heldAt || now - last < 30) return;
        last = now;
        try { draw(); } catch (e) { console.error('Clip:', e); c.stop(); return; }
        if (now - t0 - held > MAX_S * 1000) c.stop();
      },
      note: function (s, n) { score = s; combo = n; },
      pause: function (on) {
        if (!live) return;
        if (on && !heldAt) { heldAt = performance.now(); try { rec.pause(); } catch (e) {} }
        else if (!on && heldAt) { held += performance.now() - heldAt; heldAt = 0; try { rec.resume(); } catch (e) {} }
      },
      recording: function () { return live; },
      stop: function () {
        if (!live) return; live = false; c.seconds = Math.round((performance.now() - t0 - held) / 1000);
        try { rec.stop(); } catch (e) {}
      },
      finish: function () {
        c.stop();
        return (stopped || Promise.resolve()).then(function () {
          if (!chunks.length) return null;
          var t = (rec.mimeType || mime).split(';')[0], ext = /mp4/.test(t) ? 'mp4' : 'webm';
          var file = new File(chunks, 'snackpuncher-clip.' + ext, { type: t });
          chunks = []; c.url = URL.createObjectURL(file);
          return { url: c.url, file: file, seconds: c.seconds, ext: ext };
        });
      },
      dispose: function () { c.stop(); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); if (c.url) URL.revokeObjectURL(c.url); c.url = null; chunks = []; },
      url: null, seconds: 0
    };
    return c;
  };
  SP.Clip.supported = function () { return !!(type() && document.createElement('canvas').captureStream && window.File); };
})();
