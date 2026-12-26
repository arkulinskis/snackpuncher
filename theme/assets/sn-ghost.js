/* sn-ghost.js: a friend's ghost (2026-12-26). SP.GhostRec records one battle: which snacks were hit and when, and where the head and the two
   fists were, five times a second, in centimetres. No picture, no sound, no name. SP.GhostShow draws a recording as a see-through
   boxer beside you with its score so far. server_code/Ghosts.py checks and keeps what the player decides to share.
     rec = {v, hits: [[beat x 100, 0 miss | 1 weak | 2 hit, ms early(-)/late(+), points so far]], track: base64 of signed bytes
            (head x y z, left x y z, right x y z), score, acc, secs, combo, pace, mode, intensity} */
(function () {
  'use strict';
  var SP = window.SP, STEP = 0.2;
  SP.ghost = null; SP.ghostPace = null;   // the ghost being fought: {token, tid, name, rec} (set by the ghost page)
  SP.setGhost = function (g) { SP.ghost = g || null; SP.ghostPace = g ? g.rec.pace || 0 : null; };
  function byte(m, mid) { return Math.max(-127, Math.min(127, Math.round((m - mid) * 100))) & 255; }
  var MID = [0, 0, 0, 0, -0.3, -0.4, 0, -0.3, -0.4];   // the middle of each number's range, metres from your neutral head

  SP.GhostRec = function (cal) {
    var hits = [], bytes = [], next = 0;
    return {
      hits: hits,
      move: function (t, head, L, R) {     // t = seconds since the battle began
        if (t < next || bytes.length > 29000) return;
        while (next <= t) next += STEP;
        [head, L, R].forEach(function (p, i) {
          bytes.push(byte(p ? p.x - cal.x : 0, MID[i * 3]), byte(p ? p.y - cal.h : MID[i * 3 + 1], MID[i * 3 + 1]), byte(p ? p.z - cal.z : MID[i * 3 + 2], MID[i * 3 + 2]));
        });
      },
      hit: function (b, r, ms, score) { if (hits.length < 690) hits.push([Math.round(b * 100), r, Math.round(ms), score]); },
      done: function (o) {
        if (!hits.length) return null;
        var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
        return Object.assign({ v: 1, hits: hits, track: btoa(s) }, o);
      }
    };
  };

  SP.GhostShow = function (T, kit, scene, rec, cal, side) {
    var raw = atob(rec.track || ''), n = Math.floor(raw.length / 9), g = new T.Group(), i = 0, score = 0, flash = 0;
    var mat = new T.MeshBasicMaterial({ color: '#3f86c9', transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    function part(geo, s) { var m = new T.Mesh(geo, mat); if (s) m.scale.set(s[0], s[1], s[2]); m.renderOrder = 3; g.add(m); return m; }
    var head = part(kit.G.sph(0.12, 14, 10), [0.9, 1.15, 1]), body = part(kit.G.cap(0.15, 0.32), [1.15, 1, 0.7]), L = part(kit.G.sph(0.085, 12, 9)), R = part(kit.G.sph(0.085, 12, 9)), aL = part(kit.G.cyl(0.035, 0.045, 1, 8)), aR = part(kit.G.cyl(0.035, 0.045, 1, 8));
    var UP = new T.Vector3(0, 1, 0), S = new T.Vector3(), D = new T.Vector3();
    function arm(m, s, fist) {   // one straight line from the shoulder to the fist
      S.set(body.position.x + s * 0.17, body.position.y + 0.2, body.position.z); D.copy(fist.position).sub(S); var l = D.length() || 0.01;
      m.position.copy(S).addScaledVector(D, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, D.multiplyScalar(1 / l));
    }
    function at(f, k) { var v = raw.charCodeAt(f * 9 + k); return (v > 127 ? v - 256 : v) / 100 + MID[k]; }
    g.position.set(cal.x + (side || 1.15), 0, cal.z - 1.5);
    scene.add(g);
    return {
      group: g,
      score: function () { return score; },
      update: function (t, b, dt) {        // t seconds, b beats since the battle began
        while (i < rec.hits.length && rec.hits[i][0] / 100 <= b) { score = rec.hits[i][3]; if (rec.hits[i][1]) flash = 1; i++; }
        flash = Math.max(0, flash - dt * 4); mat.opacity = 0.5 + flash * 0.35;
        if (!n || t < 0) return;
        var f = Math.min(n - 1, t / STEP), a = Math.floor(f), z = Math.min(n - 1, a + 1), w = f - a, p = [];
        for (var k = 0; k < 9; k++) p.push(at(a, k) * (1 - w) + at(z, k) * w);
        head.position.set(p[0], cal.h + p[1], p[2]); body.position.set(p[0] * 0.7, cal.h + p[1] * 0.85 - 0.45, p[2]);
        L.position.set(p[3], cal.h + p[4], p[5]); R.position.set(p[6], cal.h + p[7], p[8]); arm(aL, -1, L); arm(aR, 1, R);
      },
      dispose: function () { scene.remove(g); mat.dispose(); }
    };
  };
})();
