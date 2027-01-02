/* sn-figure.js: SP.Figure(T, kit, {kind}): the jointed figures that show a move (2026-12-26). 'brocco' = a grown-up Sir Broccolot, the
   trainer of the warm-up, cool-down and Move of the week; 'bun' = Big Bun, the burger who teaches a real combination.
   The figure stands at its group's origin and faces +z (towards the player). It works like a mirror: hand 'L' is YOUR left, drawn on
   your left (-x) with a green cuff; 'R' has a red one. Arms and legs are two bones each, and the glove always lies along the
   forearm, so the wrist is straight in every pose.
     fig.guard()                       stand ready
     fig.show(move, hand, k)           k 0..1 through one move: guard, the way there, contact (k = .5), back to guard
     fig.drill(name, seconds)          a warm-up or cool-down exercise (drills.py pose keys), looping
     fig.seat(on)                      on a stool: hips and feet stay where they are
     fig.hit(force)                    knocked back a little (springs home);  fig.update(dt) once a frame */
(function () {
  'use strict';
  var SP = window.SP;
  var KIND = {
    brocco: { sh: 0.2, chest: 1.36, hip: 0.86, hx: 0.11, up: 0.29, fo: 0.27, k: 1, z: 0, glove: 1.35, limb: 0.045 },
    bun: { sh: 0.52, chest: 1.3, hip: 0.72, hx: 0.24, up: 0.46, fo: 0.44, k: 1.35, z: 0.3, glove: 2.3, limb: 0.065 }
  };
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  SP.Figure = function (T, kit, opts) {
    opts = opts || {};
    var bun = opts.kind === 'bun', K = KIND[bun ? 'bun' : 'brocco'], G = kit.G;
    var root = new T.Group(), up = new T.Group();   // up = everything above the hips (leans and turns)
    root.add(up);
    var skin = bun ? '#d79b52' : '#7fb75a', cloth = bun ? '#2b1d12' : '#8f9aa6';
    var seated = false, stool = null, kick = 0, kickV = 0, wob = 0;
    /* ---- body */
    if (bun) {
      var b = kit.food('burger', { bare: true }); b.scale.setScalar(3.5); b.position.y = K.chest + 0.02; up.add(b); root.userData.food = b;
      kit.add(up, G.tor(0.5, 0.045), '#d23a2a', [0, K.chest - 0.32, 0], [Math.PI / 2, 0, 0]);    // a champion's belt
      kit.add(up, G.cyl(0.11, 0.11, 0.05, 14), '#f2c14e', [0, K.chest - 0.32, 0.53], [Math.PI / 2, 0, 0], null, { roughness: 0.25, metalness: 0.8 });
    } else {
      kit.add(up, G.cap(0.155, 0.3), '#c9d2da', [0, 1.17, 0], null, [1.08, 1, 0.78], { roughness: 0.35, metalness: 0.55 });
      kit.add(up, G.box(0.05, 0.4, 0.02), '#2f6d3a', [0, 1.18, 0.12]);
      kit.add(up, G.cyl(0.165, 0.15, 0.07, 12), '#6b4a2b', [0, 0.93, 0], null, [1, 1, 0.8]);
      kit.add(up, G.sph(0.15, 12, 8), cloth, [0, 0.87, 0], null, [1.05, 0.55, 0.8]);
      kit.add(up, G.cyl(0.075, 0.085, 0.2, 9), '#a9cf7c', [0, 1.52, 0]);
      kit.add(up, G.sph(0.115, 12, 10), '#a9cf7c', [0, 1.62, 0.01], null, [1, 1.05, 0.95]);
      [[0, 1.8, 0, 0.13], [-0.11, 1.73, 0.01, 0.1], [0.11, 1.74, 0, 0.1], [0, 1.74, -0.09, 0.11], [0.05, 1.79, 0.07, 0.08], [-0.07, 1.8, 0.05, 0.08]].forEach(function (p, i) {
        kit.add(up, G.ico(p[3], 1), i % 2 ? '#3f8a43' : '#2f7a3a', [p[0], p[1], p[2]]);
      });
      kit.eyes(up, 1.635, 0.1, 0.045, 0.027);
    }
    /* ---- limbs: unit cylinders stretched between two joints */
    function limb(color, r) { return kit.add(root, G.cyl(r * 0.86, r, 1, 9), color); }
    function ball(color, r) { return kit.add(root, G.sph(r, 10, 8), color); }
    var H = {};
    ['L', 'R'].forEach(function (h) {
      var g = kit.glove(kit.HAND[h], kit.HAND[h]); g.scale.setScalar(K.glove); root.add(g);
      H[h] = { s: h === 'L' ? -1 : 1, a: limb(skin, K.limb), b: limb(skin, K.limb * 0.92), e: ball(skin, K.limb * 0.95), sh: ball(cloth, K.limb * 1.5), glove: g,
        t: limb(cloth, K.limb * 1.35), c: limb(cloth, K.limb * 1.1), kn: ball(cloth, K.limb * 1.2), foot: kit.add(root, G.sph(0.07, 10, 8), bun ? '#d23a2a' : '#6b4a2b', null, null, [0.8, 0.6, 1.5]) };
    });
    var UP = new T.Vector3(0, 1, 0), FWD = new T.Vector3(0, 0, -1), v1 = new T.Vector3(), q1 = new T.Quaternion();
    function between(m, p, q) {
      v1.copy(q).sub(p); var L = v1.length() || 0.001;
      m.position.copy(p).addScaledVector(v1, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, v1.multiplyScalar(1 / L));
    }
    function joint(S, W, la, lb, pole) {   // two bones: where the elbow or knee goes. W is pulled in so the joint never locks
      var d = W.clone().sub(S), L = d.length(), most = (la + lb) * 0.965;
      if (L > most) { W.copy(S).addScaledVector(d, most / L); d.copy(W).sub(S); L = most; }
      d.normalize();
      var c = Math.max(-1, Math.min(1, (la * la + L * L - lb * lb) / (2 * la * L))), p = pole.clone().addScaledVector(d, -pole.dot(d));
      if (p.lengthSq() < 1e-5) p.set(0, -1, 0); p.normalize();
      return S.clone().addScaledVector(d, la * c).addScaledVector(p, la * Math.sqrt(1 - c * c));
    }
    /* ---- one pose. L, R = fists from the middle of the chest line (metres at trainer size), turn, lean, crouch, lift, elbow 0 down..1 out */
    var REST = { L: bun ? [-0.3, -0.1, 0.3] : [-0.15, 0.02, 0.26], R: bun ? [0.3, -0.12, 0.27] : [0.15, 0, 0.23], turn: 0, lean: 0, crouch: 0, kneeL: 0, kneeR: 0, shy: 0, shz: 0, eL: 0, eR: 0, dz: 0 };
    function pose(o) {
      var p = {}; for (var k in REST) p[k] = o && o[k] != null ? o[k] : REST[k];
      var crouch = seated ? 0 : p.crouch, drop = seated ? (bun ? 0.1 : 0.38) : crouch;
      up.position.set(p.lean * 0.55, -drop, kick * -0.35); up.rotation.set(kick * -0.35 + crouch * 0.5, p.turn, -p.lean * 0.9);
      root.updateMatrixWorld(true);
      var inv = root.matrixWorld.clone().invert();
      ['L', 'R'].forEach(function (h) {
        var a = H[h], s = a.s, w = p[h];
        var S = new T.Vector3(s * K.sh, K.chest + p.shy, p.shz + (bun ? 0.08 : 0)).applyMatrix4(up.matrixWorld).applyMatrix4(inv);
        // fists are placed from the upright chest, so a turn of the body carries the shoulder and the fist still goes where it should
        var W = new T.Vector3(w[0] * K.k + p.lean * 0.62, K.chest - drop + w[1] * K.k, w[2] * K.k + K.z + p.dz + kick * -0.5);
        var out = p['e' + h], E = joint(S, W, K.up, K.fo, new T.Vector3(s * (0.35 + out), -1 + out * 1.15, -0.25));
        between(a.a, S, E); between(a.b, E, W); a.e.position.copy(E); a.sh.position.copy(S);
        v1.copy(W).sub(E).normalize(); a.glove.quaternion.setFromUnitVectors(FWD, v1); a.glove.position.copy(W).addScaledVector(v1, 0.045 * K.glove);
        // legs: feet stay planted; the knee bends forward
        var hip = new T.Vector3(s * K.hx, K.hip, 0).applyMatrix4(up.matrixWorld).applyMatrix4(inv), lift = p['knee' + h];
        var foot = seated ? new T.Vector3(s * (K.hx + 0.05), 0.05, 0.42) : new T.Vector3(s * (K.hx + 0.07), 0.05 + lift * 0.3, (h === 'L' ? 0.1 : -0.1) + lift * 0.12);
        var leg = K.hip * 0.52, F = foot.clone(), N = joint(hip, F, leg, leg, new T.Vector3(s * 0.15, 0.1, 1));
        between(a.t, hip, N); between(a.c, N, F); a.kn.position.copy(N); a.foot.position.set(F.x, F.y, F.z + 0.05);
      });
      root.userData.pose = p;
    }
    /* ---- the moves: three keys (ready, on the way, contact), eased; the other hand stays home */
    function keys(move, s) {
      if (move === 'hook') return { a: [s * 0.4, 0.07, 0.16], b: [s * -0.03, 0.09, 0.4], turn: -s * 0.75, out: 1 };
      if (move === 'uppercut') return { a: [s * 0.18, -0.24, 0.2], b: [s * 0.05, 0.15, 0.4], turn: -s * 0.5, out: 0, crouch: 0.06 };
      if (move === 'hammer') return { a: [s * 0.13, 0.32, 0.2], b: [s * 0.08, -0.08, 0.43], turn: -s * 0.3, out: 0.25 };
      if (move === 'lunge') return { a: [s * 0.2, -0.05, 0.2], b: [s * 0.25, -0.2, 0.55], turn: -s * 0.5, out: 0, crouch: 0.16 };
      return { a: [s * 0.1, 0.07, 0.2], b: [s * 0.02, 0.1, 0.62], turn: -s * 0.5, out: 0 };
    }
    function show(move, hand, k) {
      var s = hand === 'L' ? -1 : 1, o = {}, there = ease((k - 0.22) / 0.28), back = ease((k - 0.56) / 0.36), w = there * (1 - back);
      if (move === 'lean') { o.lean = -s * 0.28 * w; return pose(o); }     // the way a splash on side s makes you lean
      if (move === 'duck') { o.crouch = 0.26 * w; return pose(o); }
      if (move === 'block') { o.L = mix(REST.L, [-0.085, 0.19, 0.2], w); o.R = mix(REST.R, [0.085, 0.19, 0.2], w); return pose(o); }
      var y = keys(move, s), home = REST[hand], load = ease(k / 0.22) * (1 - back);
      var way = mix(home, y.a, load);
      if (move === 'hook' && w > 0 && w < 1 && !back) { var m = mix(y.a, y.b, w); m[2] += Math.sin(w * Math.PI) * 0.12; o[hand] = m; }
      else o[hand] = back ? mix(y.b, home, back) : mix(way, y.b, there);
      o['e' + hand] = y.out * Math.max(load, 0) * (1 - back); o.turn = y.turn * w - y.turn * 0.25 * load * (1 - there);
      o.crouch = (y.crouch || 0) * load * (1 - w * 0.6);
      pose(o);
    }
    function drill(name, t) {
      var w = Math.sin(t * Math.PI * 2 / 3.4), o = {}, half = (t % 6.8) < 3.4, up1 = ease(Math.max(0, w));
      var low = { L: [-0.27, -0.42, 0.1], R: [0.27, -0.42, 0.1] };
      if (name === 'shrug') { o.L = low.L; o.R = low.R; o.shy = 0.035 + 0.045 * w; o.shz = 0.04 * Math.cos(t * Math.PI * 2 / 3.4); }
      else if (name === 'reach') return show('jab', half ? 'L' : 'R', 0.05 + 0.9 * ((t % 3.4) / 3.4));
      else if (name === 'twist') o.turn = w * 0.6;
      else if (name === 'march') { o.kneeL = half ? up1 : 0; o.kneeR = half ? 0 : up1; }
      else if (name === 'bend') o.crouch = 0.15 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2 / 3.4));
      else if (name === 'circles') { var c = t * Math.PI * 2 / 1.8, r = 0.05 + 0.02 * w; o.L = [-0.3 - r * Math.cos(c), 0.02 + r * Math.sin(c), 0.34]; o.R = [0.3 + r * Math.cos(c), 0.02 + r * Math.sin(c), 0.34]; }
      else if (name === 'breathe') { var a = (0.5 - 0.5 * Math.cos(t * Math.PI * 2 / 7)) * 2.3; o.L = [-0.12 - 0.42 * Math.sin(a), -0.42 * Math.cos(a), 0.14]; o.R = [0.12 + 0.42 * Math.sin(a), -0.42 * Math.cos(a), 0.14]; o.shy = 0.015 * a; }
      else if (name === 'cross') { var L = (t % 16) < 8, s = L ? -1 : 1; o[L ? 'L' : 'R'] = [-s * 0.26, 0.0, 0.3]; o[L ? 'R' : 'L'] = [-s * 0.02, -0.02, 0.4]; o['e' + (L ? 'L' : 'R')] = 0.9; o.turn = s * 0.08; }
      else if (name === 'open') { o.L = [-0.46, -0.3, 0.02 - 0.05 * w]; o.R = [0.46, -0.3, 0.02 - 0.05 * w]; o.shz = -0.03; }
      pose(o);
    }
    pose();
    return {
      group: root, pose: pose, show: show, drill: drill, guard: function () { pose({ dz: 0, lean: Math.sin(wob * 1.6) * 0.025, crouch: 0.015 + 0.012 * Math.sin(wob * 3.2) }); },
      seat: function (on) {
        seated = !!on;
        if (on && !stool) { stool = new T.Group(); kit.add(stool, G.cyl(0.2, 0.2, 0.05, 14), '#8a5a2b', [0, K.hip - 0.38 - 0.09, -0.02]); [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { kit.add(stool, G.cyl(0.02, 0.025, 0.4, 6), '#6b4a2b', [x * 0.13, 0.2, z * 0.13 - 0.02]); }); }); root.add(stool); }
        if (stool) stool.visible = seated && !bun;
        pose();
      },
      hit: function (f) { kickV += 2.2 * (f == null ? 1 : f); },
      update: function (dt) { wob += dt; kickV += (-kick * 90 - kickV * 11) * dt; kick += kickV * dt; }
    };
  };

  /* A combination as timed moves for both hands: steps [[move, 'lead'|'rear', beat]] and the leading hand -> [{move, hand, b}]. */
  SP.comboSteps = function (combo, lead) {
    lead = lead === 'R' ? 'R' : 'L';
    return (combo.steps || []).map(function (s) { return { move: s[0], hand: s[1] === 'lead' ? lead : lead === 'L' ? 'R' : 'L', b: s[2] }; });
  };
  /* Show a combination on a figure at beat x (one beat per move; between moves it stands guard). Returns the running step or -1. */
  SP.showCombo = function (fig, steps, x) {
    for (var i = 0; i < steps.length; i++) {
      var k = x - steps[i].b + 0.5;
      if (k >= 0 && k < 1) { fig.show(steps[i].move, steps[i].hand, k); return i; }
    }
    fig.guard(); return -1;
  };
})();
