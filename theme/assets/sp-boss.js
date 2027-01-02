/* sp-boss.js: the ten bosses (and the champion of every fourth territory) as real characters (2027-01-02).

   SP.BossRig(T, kit, key, opts) -> rig. A body sculpted for that boss (SP.Sculpt), arms with elbows and fists, legs, eyes that look at
   you, lids, brows and a mouth that talks. Everything moves on springs: acts only set targets, so moves overshoot and settle.
     rig.act(name, secs)   enter, taunt, windup (+ rig.side), throw, slam, dizzy, guard, hurt, laugh, down; falls back to idle
     rig.to(x, z, scale, speed)   walk there; rig.say(secs) moves the mouth; rig.hit(power, side) flinch and flash
     rig.crack(stage)      visible damage at two thirds and one third
     rig.ball(move)        what he throws for a duck, a lean or a block
     rig.update(dt, beat)
   Scale 1 is about 3 m tall with the face near 2.05 m. Fists always follow the forearm. */
(function () {
  'use strict';
  var SP = window.SP, PI = Math.PI;
  function ring(n, fn) { for (var i = 0; i < n; i++) fn(i / n * PI * 2, i); }

  /* body(b, sc): the sculpture around [0, 1.75, 0] (b is a pile). face: [y, z, spread, size, mouth width]. arm: [x, y, colour, thickness, length].
     leg: [x, length, colour] or null. move: how he stands around. */
  var DEF = {
    meadow: { arm: [1.0, 1.72, ['#f4c34a', '#c98a24'], 0.12, 0.62], leg: [0.42, 0.66, '#f0bb42'], face: [1.68, 0.83, 0.27, 0.19, 1.5], fist: '#f0b93e', body: function (b, sc) {
      b.add(sc.lathe([[0, 0.72], [0.74, 0.72], [0.8, 0.8], [1.02, 1.7], [1.1, 2.16], [1.06, 2.18], [0.94, 1.95], [0, 1.9]], 4), '#d8302a', null, [0, PI / 4, 0], [1.1, 1, 0.98], { k: 'g' });
      b.add(sc.box(1.5, 0.15, 0.06, 0.03), '#ffd36a', [0, 2.06, 0.77], [0.07, 0, 0]); b.add(sc.box(1.1, 0.1, 0.05, 0.02), '#fff6e0', [0, 0.95, 0.63], [0.1, 0, 0]);
      for (var i = 0; i < 34; i++) { var c = i % 7, r = Math.floor(i / 7); b.add(sc.crust(sc.box(0.17, 1.15 + (i * 5 % 6) * 0.11, 0.17, 0.035, 3), 0.012, 9), ['#ffd35e', '#dd9a30'], [-0.72 + c * 0.24, 2.36 + (i * 3 % 5) * 0.07, -0.55 + r * 0.27], [(r - 2) * -0.11, 0, (c - 3) * -0.09]); }
      for (var s = 0; s < 40; s++) b.add(sc.box(0.035, 0.035, 0.035, 0.008, 1), '#ffffff', [Math.sin(s * 2.4) * 0.8, 2.2 + (s % 9) * 0.1, Math.cos(s * 1.7) * 0.6], [s, s, 0], null, { quiet: 1 });
    } },
    ember: { arm: [0.8, 1.9, ['#d8612a', '#8f3412'], 0.13, 0.6], leg: [0.36, 0.72, '#ffb03a'], wings: '#c9481c', face: [2.16, 0.74, 0.25, 0.18, 1.3], fist: '#ffb03a', move: 'fly', body: function (b, sc) {
      b.add(sc.crust(sc.sph(0.9, 40, 30), 0.1, 2.3, 4), ['#e4702c', '#9a3a12'], [0, 1.72, 0], [0.15, 0, 0], [1, 1.12, 0.88], { k: 'g' });
      b.add(sc.crust(sc.sph(0.6, 28, 20), 0.03, 4), ['#ffb95a', '#e88a2e'], [0, 1.12, 0.3], null, [0.92, 0.72, 0.9], { k: 'g' });
      [-1, 1].forEach(function (s) { b.add(sc.tube([[s * 0.34, 2.5, 0], [s * 0.55, 2.85, -0.05], [s * 0.42, 3.15, -0.1]], 0.09, 18, 10), ['#4a2214', '#2b120a']); });
      for (var i = 0; i < 7; i++) b.add(sc.cone(0.13 - i * 0.008, 0.36, 8), i % 2 ? '#ff8a1f' : '#ffc23a', [0, 2.72 - i * 0.24, -0.34 - Math.sin(i / 6 * PI) * 0.56], [-0.5 - i * 0.28, 0, 0], null, { k: 'e' });
      b.add(sc.tube([[0, 1.15, -0.6], [0, 0.95, -1.1], [0.15, 1.15, -1.5], [0.1, 1.45, -1.75]], 0.14, 26, 12), ['#d8612a', '#8f3412']); b.add(sc.sph(0.2, 18, 14), '#fff3e0', [0.1, 1.5, -1.8], null, [1, 1.4, 1]);
    } },
    frost: { arm: [0.98, 1.72, ['#ffd0e2', '#f29ac0'], 0.14, 0.62], leg: [0.42, 0.62, '#f7b3cd'], face: [1.68, 0.86, 0.27, 0.19, 1.6], fist: '#fff6fa', move: 'heavy', body: function (b, sc) {
      b.add(sc.lathe([[0, 0.7], [0.66, 0.7], [0.72, 0.78], [0.98, 2.1], [1.06, 2.14], [1.06, 2.24], [0, 2.24]], 40), '#f9aecb', null, null, null, { k: 'g' });
      var sw = []; for (var i = 0; i <= 44; i++) { var a = i / 44 * PI * 6, r = 0.72 * (1 - i / 46); sw.push([Math.cos(a) * r, 2.38 + i * 0.019, Math.sin(a) * r]); }
      b.add(sc.tube(sw, 0.27, 120, 14), ['#ffffff', '#f2e6f4'], null, null, null, { k: 'g' }); b.add(sc.sph(0.23, 24, 18), '#d61f2c', [0, 3.38, 0], null, null, { k: 'g' }); b.add(sc.tube([[0, 3.55, 0], [0.05, 3.75, 0], [0.2, 3.9, 0]], 0.02, 12, 6), '#3f7a2c');
      b.add(sc.cyl(0.085, 0.085, 1.7, 16), '#e94b4b', [0.5, 3.0, -0.2], [-0.1, 0, -0.26], null, { k: 'g' });
      ring(9, function (a, i) { b.add(sc.cone(0.09, 0.42 + (i % 3) * 0.16, 7), '#d8f2ff', [Math.cos(a) * 1.0, 1.95, Math.sin(a) * 1.0], [PI, 0, 0], null, { k: 'g' }); });
      ring(26, function (a, i) { b.add(sc.cap(0.022, 0.09, 6), ['#ff6b8a', '#ffd23f', '#5ab4ff', '#7ce06a'][i % 4], [Math.cos(a * 3) * 0.78, 2.5 + (i % 5) * 0.11, Math.sin(a * 3) * 0.78], [i, i, 0], null, { quiet: 1 }); });
    } },
    salt: { arm: [1.02, 1.78, ['#2b4a8c', '#1d3468'], 0.13, 0.62], leg: [0.4, 0.68, '#f4f1e4'], face: [1.92, 0.5, 0.26, 0.18, 1.4], fist: '#fffdf4', body: function (b, sc) {
      b.add(sc.crust(sc.box(1.8, 2.05, 0.92, 0.24, 10), 0.035, 7), ['#eab04c', '#b57022'], [0, 1.78, 0]);
      b.add(sc.box(1.88, 0.95, 1.0, 0.24, 6), '#2b4a8c', [0, 1.12, 0]); [-1, 1].forEach(function (s) { b.add(sc.plate([[0, 0], [0.42, 0.5], [0.1, 0.55], [0, 0.4]], 0.05, 0.02), '#fffdf4', [s * 0.02, 1.15, 0.5], [0, s < 0 ? PI : 0, 0]); [0, 1, 2].forEach(function (i) { b.add(sc.sph(0.055, 14, 10), '#ffd36a', [s * 0.3, 0.86 + i * 0.22, 0.52], null, [1, 1, 0.5], { k: 'x' }); });
        b.add(sc.cap(0.13, 0.28, 12), '#ffd36a', [s * 0.92, 2.12, 0], [0, 0, PI / 2 - s * 0.25], [1, 1, 1.5], { k: 'x' }); ring(7, function (a, i) { b.add(sc.cap(0.022, 0.14, 6), '#ffd36a', [s * (0.95 + i * 0.03), 1.94, -0.2 + i * 0.07], null, null, { k: 'x', quiet: 1 }); }); });
      b.add(sc.lathe([[0.62, 0], [0.66, 0.05], [0.6, 0.18], [0.68, 0.34], [0.62, 0.44], [0, 0.48]], 32), '#26407a', [0, 2.72, 0], null, [1.15, 1, 0.8]); b.add(sc.sph(0.13, 16, 12), '#ffd36a', [0, 2.96, 0.52], null, [1, 1.2, 0.5], { k: 'x' }); b.add(sc.sph(0.5, 24, 10), '#14203c', [0, 2.72, 0.42], null, [1.1, 0.1, 0.6], { k: 'g' });
      [-1, 1].forEach(function (s) { b.add(sc.tube([[0.02 * s, 1.72, 0.5], [0.2 * s, 1.74, 0.56], [0.42 * s, 1.68, 0.52], [0.5 * s, 1.8, 0.46]], 0.045, 20, 8), '#fff6e0'); });
    } },
    storm: { arm: [0.86, 1.95, ['#dfe6ec', '#aab6c2'], 0.1, 0.66], leg: [0.34, 0.6, '#c8d1da'], face: [2.02, 0.74, 0.24, 0.17, 1.3], fist: '#ffd23f', move: 'shake', body: function (b, sc) {
      b.add(sc.lathe([[0, 0.66], [0.55, 0.66], [0.6, 0.72], [0.78, 0.92], [0.8, 2.62], [0.62, 2.9], [0, 2.9]], 48), '#2877d6', null, null, null, { k: 'x' });
      b.add(sc.cyl(0.806, 0.806, 0.5, 48), '#ffd23f', [0, 1.28, 0], null, null, { k: 'x' }); [0.68, 2.92].forEach(function (y) { b.add(sc.tor(0.58, 0.05, 0, 44), '#e6ebf0', [0, y, 0], [PI / 2, 0, 0], null, { k: 'x' }); });
      b.add(sc.plate([[-0.1, 0.3], [0.16, 0.3], [0.04, 0.05], [0.2, 0.05], [-0.14, -0.34], [-0.02, -0.05], [-0.18, -0.05]], 0.03, 0.012), '#ffffff', [0, 1.3, 0.81], null, 0.72, { k: 'e' });
      b.add(sc.tor(0.17, 0.045, 0, 22), '#d3dae1', [0.1, 3.0, 0.1], [PI / 2 - 0.7, 0, 0], [1, 1.5, 1], { k: 'x' });
      for (var i = 0; i < 9; i++) b.add(sc.crust(sc.sph(0.2 + (i % 3) * 0.05, 14, 10), 0.03, 5, i), ['#ffffff', '#dff0ff'], [Math.cos(i * 2.2) * 0.28, 3.0 + (i % 4) * 0.13, Math.sin(i * 2.2) * 0.28], null, null, { k: 'g' });
    } },
    cheddar: { arm: [1.05, 1.6, ['#ffb52a', '#cf7714'], 0.17, 0.62], leg: [0.5, 0.58, '#e9a02a'], face: [1.5, 0.66, 0.29, 0.2, 1.7], fist: '#ff9c17', move: 'heavy', body: function (b, sc) {
      var tri = sc.round([[-1.25, -0.8], [1.25, -0.8], [0, 1.3]], 0.3);
      [[0, 1.66, 0, 0, 1], [-0.28, 1.5, -0.3, 0.3, 0.95], [0.3, 1.58, -0.34, -0.32, 0.98], [0, 1.95, -0.52, 0.06, 0.92], [0.02, 1.42, 0.27, 0.02, 0.78]].forEach(function (p, i) { b.add(sc.crust(sc.plate(tri, 0.1, 0.05), 0.045, 2.6, i), ['#ffc640', '#cf7f1c'], [p[0], p[1], p[2]], [(i - 2) * 0.05, 0, p[3]], [p[4], p[4], 1.3]); });
      b.add(sc.crust(sc.sph(0.55, 28, 18), 0.05, 3), '#ff9c17', [0, 2.42, 0.06], null, [1.15, 0.75, 0.7], { k: 'g' });
      [[-0.55, 0.9], [-0.28, 0.5], [0.35, 0.62], [0.62, 0.95], [0.06, 0.36]].forEach(function (d, i) { b.add(sc.cap(0.12 - i * 0.008, d[1], 14), '#ff9c17', [d[0], 2.3 - d[1] / 2 - Math.abs(d[0]) * 0.3, 0.36 - Math.abs(d[0]) * 0.18], [0, 0, d[0] * 0.3], [1, 1, 0.75], { k: 'g' }); });
      [[-0.75, 1.05], [0.78, 1.15], [0.4, 2.05], [-0.38, 2.2]].forEach(function (p) { b.add(sc.tor(0.13, 0.05, 0, 22), '#3f8a3a', [p[0], p[1], 0.42], [0.1, 0.1, 0], null, { k: 'g' }); }); b.add(sc.sph(0.2, 18, 14), '#e23a2a', [-0.02, 2.86, 0.1], null, [1.2, 0.8, 1], { k: 'g' });
    } },
    sugar: { arm: [1.06, 1.66, ['#ffe6f0', '#f6b3d0'], 0.09, 0.64], leg: [0.3, 0.6, '#fff0f6'], face: [2.42, 0.42, 0.25, 0.17, 1.2], jaw: 1.02, fist: '#ffffff', move: 'twirl', lash: 1, body: function (b, sc) {
      b.add(sc.crust(sc.tor(0.8, 0.43, 0, 64), 0.02, 2.5), ['#e9b066', '#b9722c'], [0, 1.72, 0]); b.add(sc.crust(sc.tor(0.8, 0.445, 0, 64), 0.05, 2.8, 8), '#fb7db6', [0, 1.72, 0.08], null, [1, 1, 0.86], { k: 'g' });
      for (var i = 0; i < 70; i++) { var a = i * 2.39, r = 0.8 + Math.sin(i * 5.1) * 0.28; b.add(sc.cap(0.03, 0.11, 7), ['#ffffff', '#5ad1ff', '#ffe04a', '#7ce06a'][i % 4], [Math.cos(a) * r, 1.72 + Math.sin(a) * r, 0.46 - Math.abs(r - 0.8) * 0.38], [0, 0, i * 1.3], null, { quiet: 1 }); }
      b.add(sc.tor(0.25, 0.06, 0, 30), '#ffd36a', [0, 2.88, 0], [PI / 2, 0, 0], null, { k: 'x' }); ring(7, function (a) { b.add(sc.cone(0.07, 0.28, 8), '#ffd36a', [Math.cos(a) * 0.25, 3.03, Math.sin(a) * 0.25], null, null, { k: 'x' }); b.add(sc.sph(0.045, 12, 8), '#ff4f8e', [Math.cos(a) * 0.25, 3.19, Math.sin(a) * 0.25], null, null, { k: 'g' }); });
      ring(18, function (a) { b.add(sc.sph(0.2, 14, 10), '#fff6fb', [Math.cos(a) * 0.55, 0.78, Math.sin(a) * 0.5], null, [1, 0.7, 1]); }); 
    } },
    bog: { arm: [0.72, 1.85, ['#c98a2e', '#8a5a16'], 0.1, 0.7], leg: [0.3, 0.6, '#a87424'], face: [2.12, 0.62, 0.22, 0.17, 1.5], fist: '#b6d14a', move: 'hunch', ladle: 1, body: function (b, sc) {
      b.add(sc.crust(sc.cap(0.66, 1.15, 36), 0.06, 4), ['#dfa03a', '#935a14'], [0, 1.84, 0]); b.add(sc.crust(sc.lathe([[0.5, 0], [1.0, 0.02], [0.9, 0.3], [0.7, 0.75], [0, 0.8]], 30), 0.06, 4), ['#5a4a7a', '#33274c'], [0, 0.62, 0]);
      b.add(sc.lathe([[0, 0.02], [1.02, 0], [1.02, 0.07], [0.56, 0.12], [0.42, 0.55], [0.2, 1.0], [0, 1.05]], 34), ['#4a3c66', '#2a2040'], [0, 2.72, -0.04], [-0.06, 0, 0.1]); b.add(sc.tor(0.5, 0.07, 0, 30), '#b6d14a', [-0.01, 2.88, -0.04], [PI / 2 - 0.06, 0.1, 0]);
      b.add(sc.sph(0.16, 20, 14), ['#dfa03a', '#935a14'], [0, 1.98, 0.74], [0.3, 0, 0], [0.8, 0.9, 1.9]); b.add(sc.sph(0.06, 12, 8), '#8fae3a', [0.09, 2.02, 0.95]);
      ring(13, function (a, i) { b.add(sc.sph(0.05 + (i % 3) * 0.025, 12, 8), '#c9e05a', [Math.cos(a) * 0.68, 1.3 + (i * 5 % 7) * 0.15, Math.sin(a) * 0.68], null, null, { k: 'g', quiet: 1 }); });
      [-1, 1].forEach(function (s) { for (var i = 0; i < 4; i++) b.add(sc.tube([[s * 0.5, 2.7, 0.1 - i * 0.14], [s * 0.74, 2.3, 0.14 - i * 0.16], [s * 0.64, 1.9 - i * 0.06, 0.16 - i * 0.18]], 0.05, 16, 7), ['#e9e4d0', '#b5ae94']); });
    } },
    gloom: { arm: [0.98, 1.8, ['#8a6a78', '#54404e'], 0.13, 0.7], leg: null, face: [1.92, 0.78, 0.29, 0.19, 1.8], fist: '#a2839a', move: 'float', glow: 1, body: function (b, sc) {
      b.add(sc.crust(sc.sph(0.96, 44, 32), 0.2, 1.7, 7), ['#9a7a86', '#5a4350'], [0, 1.8, 0], null, [1.05, 1, 0.86], { k: 'g' });
      b.add(sc.crust(sc.lathe([[0, -0.1], [0.12, 0], [0.4, 0.4], [0.7, 0.8], [0, 1]], 28), 0.12, 2.6), ['#7a5f70', '#3a2c3c'], [0, 0.45, 0], [0, 0, 0.1], null, { k: 'g' });
      [[0.55, 2.5, 0.2, 0.3], [-0.62, 2.35, 0.1, 0.34], [-0.15, 2.72, -0.1, 0.28], [0.75, 1.35, 0.3, 0.24]].forEach(function (p, i) { b.add(sc.crust(sc.sph(p[3], 20, 14), 0.06, 4, i), [['#8ea37a', '#566b48'], ['#c98a72', '#8a4f3c'], ['#b7a2c9', '#76608a'], ['#a98a5a', '#6a5230']][i], [p[0], p[1], p[2]], null, null, { k: 'g' }); });
      b.add(sc.tube([[-0.2, 2.6, 0], [-0.42, 3.0, 0.05], [-0.2, 3.3, 0.1], [-0.05, 3.15, 0.1]], 0.06, 22, 10), '#d9c4b0', null, null, null, { k: 'g' }); b.add(sc.sph(0.12, 16, 12), '#b58cff', [-0.05, 3.1, 0.1], null, null, { k: 'e' });
      [[0.62, 1.95, 0.72], [-0.68, 1.5, 0.66]].forEach(function (p) { b.add(sc.sph(0.1, 14, 10), '#ffffff', p, null, [1, 1, 0.6], { k: 'g' }); b.add(sc.sph(0.05, 10, 8), '#ff3b1f', [p[0], p[1], p[2] + 0.06], null, null, { k: 'e' }); });
    } },
    citadel: { arm: [1.14, 1.72, ['#e9a84e', '#b97a2c'], 0.16, 0.64], leg: [0.46, 0.6, '#d9983e'], face: [2.34, 1.05, 0.3, 0.2, 1.6], fist: '#d8302a', move: 'heavy', body: function (b, sc) {
      b.add(sc.lathe([[0, 0.7], [0.72, 0.7], [1.0, 0.8], [1.08, 1.0], [1.0, 1.16], [0, 1.18]], 44), ['#efb562', '#c07a30']);
      [1.3, 1.72].forEach(function (y, i) { b.add(sc.crust(sc.lathe([[0, -0.13], [0.98, -0.12], [1.12, 0], [0.98, 0.12], [0, 0.13]], 44), 0.05, 4, i), ['#7d4524', '#4a2210'], [0, y, 0]); b.add(sc.plate(sc.round([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]], 0.15), 0.045, 0.03), '#ffc42e', [0, y + 0.17, 0], [PI / 2, 0, 0.5 + i * 0.5], null, { k: 'g' }); });
      ring(22, function (a, i) { b.add(sc.sph(0.25, 14, 9), ['#86cf52', '#4f9a35'], [Math.cos(a) * 0.98, 1.5 + (i % 2) * 0.04, Math.sin(a) * 0.98], [0, -a, (i % 3 - 1) * 0.3], [1.1, 0.24, 1.05]); }); b.add(sc.cyl(1.03, 1.03, 0.1, 40), '#dd3b2c', [0, 1.96, 0], null, null, { k: 'g' });
      b.add(sc.lathe([[1.08, 2.0], [1.14, 2.14], [1.1, 2.38], [0.92, 2.66], [0.6, 2.85], [0.28, 2.93], [0, 2.94]], 48), ['#f2b866', '#cc863a'], null, null, null, { k: 'g' });
      for (var s = 0; s < 50; s++) { var t = s * 2.4, r = 0.3 + s * 0.0145; b.add(sc.sph(0.05, 10, 7), '#fff3d6', [Math.cos(t) * r, 2.95 - r * r * 0.52, Math.sin(t) * r], [0, -t, 0], [1.5, 0.6, 0.9], { quiet: 1 }); }
      b.add(sc.lathe([[0.5, 0], [0.56, 0.02], [0.55, 0.3], [0.5, 0.3]], 30), '#ffcc33', [0, 2.86, 0], null, null, { k: 'x' }); ring(8, function (a, i) { b.add(sc.cone(0.12, 0.38, 4), '#ffcc33', [Math.cos(a) * 0.53, 3.32, Math.sin(a) * 0.53], null, null, { k: 'x' }); b.add(sc.sph(0.065, 14, 10), ['#e2302a', '#2f86dd', '#3fa04a'][i % 3], [Math.cos(a) * 0.57, 3.02, Math.sin(a) * 0.57], null, null, { k: 'g' }); });
      b.add(sc.crust(sc.lathe([[0.5, 2.1], [1.2, 1.6], [1.32, 0.45], [1.24, 0.4], [1.05, 1.5], [0.4, 2.05]].reverse(), 30), 0.05, 2), ['#b3241f', '#7a130f'], [0, 0, -0.3], null, [1, 1, 0.9]);
    } }
  };

  SP.BossRig = function (T, kit, key, opts) {
    opts = opts || {};
    var sc = SP.Sculpt(T), D = DEF[key], champ = !D, own = 'boss' + (SP.BossRig.n = (SP.BossRig.n || 0) + 1);
    if (champ) D = { arm: [0.95, 1.7, '#d9a04e', 0.12, 0.62], leg: [0.4, 0.66, '#d9a04e'], fist: '#d8302a', food: key };
    var root = new T.Group(), hip = new T.Group(), body = new T.Group(); root.add(hip); hip.add(body);
    var mats = {}, flashU = [], colors;
    function mat(k) { if (!mats[k]) { mats[k] = sc.mat(k, { own: own }); flashU.push(mats[k].userData.u.flash); } return mats[k]; }
    function put(pile, parent) { var g = pile.geos(); return Object.keys(g).map(function (k) { var m = new T.Mesh(g[k], mat(k)); m.castShadow = true; m.userData.mine = true; parent.add(m); return m; }); }
    var face = null, pupils = [], lids = [], brows = [], jaw = null, fb;
    if (champ) {   // a snack of the land, three metres of it
      var f = kit.food(key, { bare: true }); f.scale.setScalar(8.2); f.position.y = 1.72; body.add(f); pupils = f.userData.pupils; colors = f.userData.colors; fb = 0.032 * 8.2;
      var cr = sc.pile(); cr.add(sc.tor(0.86, 0.11, 0, 44), '#b3241f', [0, 0.8, 0], [PI / 2, 0, 0], [0.92, 0.92, 1.3], { k: 'g' }); cr.add(sc.cyl(0.22, 0.22, 0.12, 30), '#ffd36a', [0, 0.8, 0.86], [PI / 2, 0, 0], null, { k: 'x' }); put(cr, body);
    } else {
      var b = sc.pile(); D.body(b, sc); put(b, body); colors = b.colors;
      var F = D.face; fb = F[3]; face = new T.Group(); face.position.set(0, F[0], F[1]); face.scale.setScalar(1.32); body.add(face);
      [-1, 1].forEach(function (i) {
        var odd = D.glow && i > 0 ? 1.3 : 1, e = sc.pile(); e.add(sc.sph(fb * odd, 30, 22), D.glow ? '#fff0d8' : '#ffffff', [i * F[2], 0, 0], null, [1, 1.12, 0.6], { k: 'g', flat: 1 }); put(e, face);
        var p = new T.Group(), pp = sc.pile(); pp.add(sc.sph(fb * 0.5, 22, 16), D.glow ? '#ff3b1f' : '#b5611c', [0, 0, 0], null, [1, 1.08, 0.42], { k: D.glow ? 'e' : 'g', flat: 1 }); pp.add(sc.sph(fb * 0.29, 16, 12), '#0d0805', [0, 0, fb * 0.14], null, [1, 1.1, 0.4], { k: 'g', flat: 1 }); pp.add(sc.sph(fb * 0.11, 10, 8), '#ffffff', [-fb * 0.16, fb * 0.18, fb * 0.25], null, null, { k: 'g', flat: 1 });
        put(pp, p); p.position.set(i * F[2], 0, fb * 0.42); p.userData.base = p.position.clone(); face.add(p); pupils.push(p);
        var lg = new T.Group(), lp = sc.pile(); lp.add(sc.dome(fb * 1.1 * odd, 26, 12), colors[0], [0, 0, 0], null, [1, 1.1, 0.72], {}); if (D.lash) [-0.5, 0, 0.5].forEach(function (a) { lp.add(sc.cap(0.014, 0.1, 6), '#2b1d12', [Math.sin(a) * fb * 0.9, 0.03, fb * 0.72], [0.9, 0, -a], null, {}); });
        put(lp, lg); lg.position.set(i * F[2], 0, 0); face.add(lg); lids.push(lg);
        var bg = new T.Group(), bp = sc.pile(); bp.add(sc.cap(fb * 0.26, fb * 1.6, 12), key === 'salt' ? '#fff6e0' : '#2b1712', [0, 0, 0], [0, 0, PI / 2], null, {}); put(bp, bg); bg.position.set(i * F[2] * 1.05, fb * 1.5, fb * 0.5); face.add(bg); brows.push(bg);
      });
      jaw = new T.Group(); var mw = fb * F[4], j = sc.pile();
      j.add(sc.sph(1, 30, 20), '#3f0e10', [0, 0, 0], null, [mw, fb * 0.95, fb * 0.5], { k: 'g' }); j.add(sc.tor(1, 0.13, 0, 40), colors[1] || colors[0], [0, 0, fb * 0.12], null, [mw * 0.98, fb * 0.93, fb * 0.9], { k: 'g' });
      [-1.5, -0.5, 0.5, 1.5].forEach(function (i) { j.add(sc.box(mw * 0.36, fb * 0.42, fb * 0.2, fb * 0.07), '#fffdf0', [i * mw * 0.37, fb * 0.6 - Math.abs(i) * fb * 0.08, fb * 0.36], [0, 0, i * -0.05], null, { k: 'g', flat: 1 }); });
      [-0.9, 0.9].forEach(function (i) { j.add(sc.box(mw * 0.3, fb * 0.34, fb * 0.2, fb * 0.07), '#fffdf0', [i * mw * 0.45, -fb * 0.58, fb * 0.34], null, null, { k: 'g', flat: 1 }); });
      put(j, jaw); var tg = new T.Group(), tp = sc.pile(); tp.add(sc.sph(1, 20, 14), '#ec6a72', [0, 0, 0], null, [mw * 0.5, fb * 0.2, fb * 0.62], { k: 'g' }); put(tp, tg); tg.position.set(0, -fb * 0.35, fb * 0.26); jaw.add(tg); jaw.tongue = tg;
      jaw.position.set(0, -fb * 2.15, D.jaw ? 0.06 : 0.02); face.add(jaw);
    }
    /* limbs: shoulder -> elbow -> fist. The fist is part of the forearm, so it always follows it. */
    var arms = [], legs = [], A = D.arm, L = A[4];
    [-1, 1].forEach(function (i) {
      var s = new T.Group(), el = new T.Group(), u = sc.pile(), fo = sc.pile();
      u.add(sc.sph(A[3] * 1.45, 20, 14), A[2], [0, 0, 0]); u.add(sc.cap(A[3], L, 16), A[2], [0, -L / 2, 0]);
      fo.add(sc.sph(A[3] * 1.08, 18, 12), A[2], [0, 0, 0]); fo.add(sc.cap(A[3] * 0.95, L * 0.7, 16), A[2], [0, -L * 0.42, 0]);
      fo.add(sc.tor(A[3] * 1.2, A[3] * 0.34, 0, 24), '#fffaf0', [0, -L * 0.8, 0], [PI / 2, 0, 0]); var fs = 0.29;
      fo.add(sc.sph(fs, 28, 20), D.fist, [0, -L * 0.8 - fs * 0.82, 0.02], null, [1, 1.08, 1.02], { k: 'g' }); for (var k = 0; k < 4; k++) fo.add(sc.sph(fs * 0.34, 16, 12), D.fist, [(k - 1.5) * fs * 0.46, -L * 0.8 - fs * 1.5, fs * 0.42], null, [0.72, 1, 1.15], { k: 'g' });
      fo.add(sc.cap(fs * 0.33, fs * 0.6, 14), D.fist, [-i * fs * 0.9, -L * 0.8 - fs * 0.75, fs * 0.35], [0, 0, i * 0.35], null, { k: 'g' });
      if (D.ladle && i > 0) { fo.add(sc.cyl(0.045, 0.045, 2.0, 12), '#8a5a2b', [0, -L * 0.8 - 0.2, 0.5], [PI / 2 - 0.2, 0, 0]); fo.add(sc.sph(0.26, 22, 14), '#9aa4ae', [0, -L * 0.8 + 0.04, 1.5], null, [1, 0.7, 1], { k: 'x' }); }
      put(u, s); put(fo, el); el.position.y = -L; s.add(el); s.position.set(i * A[0], A[1], 0); body.add(s); arms.push({ s: s, e: el, i: i });
      if (D.leg) { var lg = new T.Group(), lp = sc.pile(), H = D.leg[1]; lp.add(sc.cap(0.13, H * 0.75, 14), D.leg[2], [0, -H * 0.5, 0]); lp.add(sc.sph(0.24, 24, 16), '#3a2418', [0, -H + 0.1, 0.1], null, [0.85, 0.6, 1.45], { k: 'g' }); lp.add(sc.box(0.35, 0.07, 0.6, 0.03), '#fffaf0', [0, -H + 0.005, 0.11]); put(lp, lg); lg.position.set(i * D.leg[0], H + 0.03, 0); (D.move === 'fly' ? body : root).add(lg); legs.push(lg); }
    });
    if (D.wings) [-1, 1].forEach(function (i) {
      var w = new T.Group(), p = sc.pile(); [0, 1, 2, 3].forEach(function (k) { p.add(sc.crust(sc.sph(0.5, 22, 14), 0.04, 3, k), ['#e4702c', D.wings], [i * (0.45 + k * 0.36), 0.3 - k * 0.14, -k * 0.05], [0, 0, i * (0.5 - k * 0.3)], [1.15 - k * 0.14, 0.42 + (k < 2 ? 0.1 : 0), 0.16]); }); p.add(sc.tube([[0, 0, 0], [i * 0.7, 0.62, 0], [i * 1.6, 0.34, 0]], 0.08, 20, 10), ['#a8421a', '#6a230a']);
      put(p, w); w.position.set(i * 0.55, 2.1, -0.45); body.add(w); (arms.w = arms.w || []).push({ g: w, i: i });
    });
    // stars round his head when he is open
    var starsG = new T.Group(), stp = sc.pile(), sp5 = []; for (var z = 0; z < 10; z++) { var rr = z % 2 ? 0.06 : 0.14; sp5.push([Math.sin(z * PI / 5) * rr, Math.cos(z * PI / 5) * rr]); }
    ring(5, function (a) { stp.add(sc.plate(sp5, 0.03, 0.012), '#ffdf4a', [Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [0, -a + PI / 2, 0], null, { k: 'e' }); }); stp.meshes().forEach(function (m) { starsG.add(m); }); starsG.position.y = 3.15; starsG.visible = false; body.add(starsG);

    /* springs: name -> [now, speed, target, stiffness, damping] */
    var S = {};
    [['lx', 60, 9], ['lz', 55, 7], ['tw', 60, 9], ['sq', 150, 10], ['y', 70, 9], ['aLx', 75, 10], ['aLz', 75, 10], ['eL', 85, 11], ['aRx', 75, 10], ['aRz', 75, 10], ['eR', 85, 11], ['jaw', 240, 20], ['lid', 190, 22], ['brow', 130, 16], ['wing', 60, 9]].forEach(function (d) { S[d[0]] = [0, 0, 0, d[1], d[2]]; });
    function set(o) { Object.keys(o).forEach(function (k) { S[k][2] = o[k]; }); }
    var POSE = {
      idle: { lx: 0.05, lz: 0, tw: 0, sq: 0, y: 0, aLx: -0.75, aLz: 0.28, eL: -1.75, aRx: -0.75, aRz: 0.28, eR: -1.75, jaw: 0.55, lid: 0.26, brow: 0.35, wing: 0.1 },
      guard: { lx: 0.2, sq: -0.1, aLx: -1.55, aLz: -0.28, eL: -1.55, aRx: -1.55, aRz: -0.28, eR: -1.55, jaw: 0.1, lid: 0.42, brow: 0.45 },
      taunt: { lx: -0.14, sq: 0.06, aLx: -0.15, aLz: 1.35, eL: -2.2, aRx: -0.15, aRz: 1.35, eR: -2.2, jaw: 0.8, lid: 0.15, brow: 0.1, wing: 0.9 },
      point: { lx: 0.16, tw: -0.25, aRx: -1.5, aRz: 0, eR: -0.06, aLx: -0.2, aLz: 0.75, eL: -1.9, jaw: 0.7, lid: 0.35, brow: 0.45 },
      windup: { lx: -0.34, tw: 0.55, sq: 0.1, aRx: -2.9, aRz: 0.2, eR: -0.7, aLx: -1.2, aLz: 0.3, eL: -0.9, jaw: 0.95, lid: 0.05, brow: 0.5, wing: 1 },
      throw: { lx: 0.5, tw: -0.5, sq: -0.08, aRx: -1.05, aRz: 0.05, eR: -0.1, aLx: 0.3, aLz: 0.5, eL: -0.9, jaw: 1, lid: 0.2, brow: 0.5, wing: -0.6 },
      raise: { lx: -0.3, tw: 0, sq: 0.16, aLx: -3.0, aLz: 0.22, eL: -0.35, aRx: -3.0, aRz: 0.22, eR: -0.35, jaw: 1, lid: 0.05, brow: 0.5, wing: 1 },
      slam: { lx: 0.55, sq: -0.2, aLx: -1.0, aLz: 0.05, eL: -0.05, aRx: -1.0, aRz: 0.05, eR: -0.05, jaw: 1, lid: 0.25, brow: 0.5, wing: -0.7 },
      dizzy: { lx: 0.1, tw: 0, sq: -0.05, aLx: -0.05, aLz: 0.42, eL: -0.25, aRx: -0.05, aRz: 0.42, eR: -0.25, jaw: 0.85, lid: 0.55, brow: -0.5, wing: -0.9 },
      laugh: { lx: -0.2, aLx: -0.5, aLz: 0.1, eL: -2.0, aRx: -0.5, aRz: 0.1, eR: -2.0, jaw: 1, lid: 0.7, brow: 0.05 },
      plead: { lx: 0.16, sq: -0.16, aLx: -1.3, aLz: -0.2, eL: -1.0, aRx: -1.3, aRz: -0.2, eR: -1.0, jaw: 0.5, lid: 0.1, brow: -0.6 },
      down: { lx: -0.2, aLx: -2.4, aLz: 0.9, eL: -0.3, aRx: -2.2, aRz: 1.0, eR: -0.2, jaw: 1, lid: 0.0, brow: -0.7 }
    };
    var now = { name: 'idle', t: 0, len: 0 }, clock = 0, flash = 0, talk = 0, blink = 2, pos = { x: 0, z: -14, s: 1.7, tx: 0, tz: -14, ts: 1.7, sp: 3 }, step = 0, drop = 0, fall = null, look = new T.Vector3(), rolls = 0;
    function pose(n) { set(POSE.idle); set(POSE[n] || POSE.idle); now.name = n; }
    function mirror() { [['aLx', 'aRx'], ['aLz', 'aRz'], ['eL', 'eR']].forEach(function (p) { var a = S[p[0]][2]; S[p[0]][2] = S[p[1]][2]; S[p[1]][2] = a; }); S.tw[2] *= -1; }   // the arm on the side it comes from
    pose('idle'); Object.keys(S).forEach(function (k) { S[k][0] = S[k][2]; });
    var rig = {
      group: root, key: key, champ: champ, colors: colors, pos: pos, size: 1,
      act: function (n, secs) { pose(n); now.t = 0; now.len = secs || 0; starsG.visible = n === 'dizzy'; if (n === 'laugh') talk = secs || 1; if (n === 'twirl') { pose('taunt'); rolls = PI * 2; } return rig; },
      is: function () { return now.name; },
      /* an attack: he winds up, and lets go after `lead` seconds (what flies is rig.ball) */
      attack: function (move, side, lead) { var high = move === 'block' || (move === 'duck' && key === 'meadow'); rig.act(high ? 'raise' : 'windup', 0); rig.side = side; if (!high && side < 0) mirror(); now.then = { at: lead || 0.45, n: high ? 'slam' : 'throw' }; if (D.move === 'twirl') rolls = PI * 2; },
      to: function (x, z, s, sp) { pos.tx = x; pos.tz = z; pos.ts = s == null ? pos.ts : s; pos.sp = sp || 4; },
      put: function (x, z, s) { pos.x = pos.tx = x; pos.z = pos.tz = z; pos.s = pos.ts = s; },
      dropIn: function () { drop = 9; },
      say: function (secs) { talk = Math.max(talk, secs); },
      hit: function (power, side) { flash = 0.55 + 0.45 * power; S.sq[1] -= 2.4 + power * 2.6; S.lx[1] -= 2 + power * 3; S.tw[1] += (side || 0) * (2 + power * 3); S.lz[1] += (side || 0) * -2.2; S.jaw[1] += 9; },
      crack: function (stage) {
        Object.keys(mats).forEach(function (k) { mats[k].color.multiplyScalar(0.88); });
        var p = sc.pile(), n = 4 + stage * 3, ray = new T.Raycaster(), dir = new T.Vector3(0, 0, -1), o = new T.Vector3(), inv = new T.Matrix4(); root.updateMatrixWorld(true); inv.copy(body.matrixWorld).invert();
        for (var i = 0; i < n; i++) {
          o.set((Math.random() - 0.5) * 1.3, 1.05 + Math.random() * 1.5, 3).applyMatrix4(body.matrixWorld); dir.set(0, 0, -1).transformDirection(body.matrixWorld); ray.set(o, dir);
          var h = ray.intersectObjects(body.children.filter(function (c) { return c.isMesh && c !== starsG; }), false)[0]; if (!h) continue; h.point.applyMatrix4(inv);
          var pts = [[0, 0, 0]], a = Math.random() * 6; for (var q = 1; q < 5; q++) pts.push([pts[q - 1][0] + Math.cos(a) * 0.11, pts[q - 1][1] + Math.sin(a) * 0.11, 0.008]), a += (Math.random() - 0.5) * 2;
          p.add(sc.tube(pts, 0.016, 14, 5), '#1a0d08', [h.point.x, h.point.y, h.point.z + 0.005]);
        }
        p.meshes().forEach(function (m) { m.castShadow = false; body.add(m); });
      },
      down: function () { rig.act('down', 0); fall = { t: 0, vx: (Math.random() - 0.5) * 0.6 }; starsG.visible = true; },
      gone: function () { return !!fall && fall.t > 1.5; },
      face: function () { return body.localToWorld(look.set(0, champ ? 1.9 : D.face[0], champ ? 0.9 : D.face[1] + 0.2)); },
      height: function () { return 3.3 * pos.s; },
      ball: function (move) { return SP.hazard(T, key, move, colors); },
      update: function (dt, beat) {
        if (dt <= 0) return; clock += dt; now.t += dt;
        if (now.then && now.t >= now.then.at) { var n = now.then.n; now.then = null; pose(n); if (n === 'throw' && rig.side < 0) mirror(); now.len = now.t + 0.5; }
        if (now.len && now.t > now.len && !fall) { now.len = 0; pose('idle'); starsG.visible = false; }
        var b = Math.abs(Math.sin(beat * PI)), idle = now.name === 'idle' || now.name === 'guard', sw = Math.sin(beat * PI * 0.5);
        if (idle) { S.sq[2] = (b - 0.5) * 0.07; S.lz[2] = sw * 0.09; S.tw[2] = sw * 0.14; }
        if (D.move === 'shake' && idle) S.lz[2] = Math.sin(clock * 19) * 0.03 + sw * 0.2;
        if (now.name === 'dizzy') { S.lz[2] = Math.sin(clock * 2.6) * 0.22; S.tw[2] = Math.sin(clock * 1.9) * 0.28; S.lx[2] = 0.1 + Math.sin(clock * 3.3) * 0.08; }
        if (now.name === 'laugh') S.sq[2] = Math.sin(clock * 22) * 0.07;
        talk = Math.max(0, talk - dt); if (talk > 0) S.jaw[2] = 0.3 + Math.abs(Math.sin(clock * 13)) * 0.55 + Math.sin(clock * 31) * 0.14; else S.jaw[2] = (POSE[now.name] || POSE.idle).jaw == null ? 0.55 : (POSE[now.name] || POSE.idle).jaw;
        var k = Math.max(1, Math.ceil(dt / 0.012)), h = dt / k;
        for (var q = 0; q < k; q++) for (var nm in S) { var s = S[nm]; s[1] += (s[3] * (s[2] - s[0]) - s[4] * s[1]) * h; s[0] += s[1] * h; }
        // walking: the feet only swing while he is on his way
        var dx = pos.tx - pos.x, dz = pos.tz - pos.z, d = Math.hypot(dx, dz), mv = Math.min(d, pos.sp * dt); if (d > 1e-4) { pos.x += dx / d * mv; pos.z += dz / d * mv; }
        pos.s += (pos.ts - pos.s) * Math.min(1, dt * 3.2); var run = d > 0.03 ? 1 : 0; step += dt * pos.sp * 2.3 * run / Math.max(0.4, pos.s);
        drop = Math.max(0, drop - dt * (11 + (9 - drop) * 3)); if (drop === 0 && rig._drop) { S.sq[1] -= 7; if (rig.onland) rig.onland(); } rig._drop = drop > 0;
        root.position.set(pos.x, drop, pos.z); root.scale.setScalar(pos.s * rig.size);
        legs.forEach(function (l, i) { l.rotation.x = Math.sin(step + i * PI) * 0.75 * run; });
        var fly = D.move === 'fly' ? 0.35 + Math.sin(clock * 2.1) * 0.16 : D.move === 'float' ? 0.22 + Math.sin(clock * 1.7) * 0.14 : 0;
        body.position.y = S.y[0] + fly * (now.name === 'dizzy' ? 0.2 : 1) + Math.abs(Math.sin(step)) * 0.14 * run;
        rolls = Math.max(0, rolls - dt * 11); hip.rotation.set(S.lx[0] + (D.move === 'hunch' ? 0.12 : 0), S.tw[0] + rolls, S.lz[0]); var sq = Math.max(-0.35, Math.min(0.4, S.sq[0])); body.scale.set(1 - sq * 0.45, 1 + sq, 1 - sq * 0.45);
        arms.forEach(function (a) { var R = a.i > 0; a.s.rotation.set(S[R ? 'aRx' : 'aLx'][0] + (idle ? Math.sin(beat * PI + a.i) * 0.07 : 0), 0, a.i * S[R ? 'aRz' : 'aLz'][0]); a.e.rotation.x = Math.min(0.02, S[R ? 'eR' : 'eL'][0]); });
        (arms.w || []).forEach(function (w) { w.g.rotation.z = w.i * (S.wing[0] * 0.5 + Math.sin(clock * (now.name === 'dizzy' ? 2 : 7)) * 0.4); w.g.rotation.y = w.i * -0.25; w.g.scale.setScalar(1.35); });
        starsG.rotation.y = clock * 3.2; starsG.position.y = (champ ? 3.2 : 3.35) + Math.sin(clock * 5) * 0.06;
        // the face
        blink -= dt; var bl = blink < 0.12 ? 1 : 0; if (blink < 0) blink = 1.6 + Math.random() * 2.6;
        pupils.forEach(function (p, i) { var diz = now.name === 'dizzy' || fall, ex = diz ? Math.cos(clock * 7 + i * 2) * 0.3 : Math.sin(clock * 0.9) * 0.1, ey = diz ? Math.sin(clock * 7 + i * 2) * 0.3 : -0.14 * Math.min(1, pos.s / 1.6); var r = champ ? 0.03 : fb; p.position.x = p.userData.base.x + ex * r; p.position.y = p.userData.base.y + ey * r; });
        if (!champ) {
          lids.forEach(function (l, i) { var c = Math.max(bl, Math.max(0, Math.min(1, S.lid[0]))); l.rotation.x = -1.15 + c * 1.5; });
          brows.forEach(function (w, i) { var s = i ? 1 : -1; w.rotation.z = s * -S.brow[0] * -1; w.position.y = fb * (1.55 - S.brow[0] * 0.35); });
          var jw = Math.max(0.1, Math.min(1.35, S.jaw[0])); jaw.scale.y = jw; jaw.scale.x = 1.12 - jw * 0.12; jaw.position.y = D.jaw ? (D.jaw - D.face[0]) / 1.32 : -fb * (1.8 + jw * 0.5); jaw.tongue.position.z = fb * (now.name === 'dizzy' ? 0.62 : 0.26); jaw.tongue.rotation.x = now.name === 'dizzy' ? 0.5 : 0;
        }
        flash = Math.max(0, flash - dt * 6); flashU.forEach(function (u) { u.value = flash * 0.2; });
        if (fall) { fall.t += dt; var ft = fall.t, e = Math.min(1, Math.max(0, (ft - 0.35) / 0.65)); root.rotation.x = -1.5 * e * e; root.rotation.y = Math.sin(ft * 9) * 0.25 * (1 - e); if (ft > 0.95 && !fall.b) { fall.b = true; S.sq[1] -= 6; if (rig.onfall) rig.onfall(); } if (ft > 1.05) root.scale.multiplyScalar(Math.max(0.001, 1 - (ft - 1.05) * 2.2)); root.visible = ft < 1.5; }
      },
      dispose: function () { root.traverse(function (m) { if (m.isMesh && m.userData.mine) m.geometry.dispose(); }); }
    };
    return rig;
  };
  /* What comes flying: a log to duck, a ball to lean from, a boulder to block. key = the land (or a snack), colors = its own. */
  SP.hazard = function (T, key, move, colors) {
        var sc = SP.Sculpt(T);
        var b = sc.pile(), c = colors, g = new T.Group();
        if (move === 'duck') {
          var bar = { meadow: ['#ffd35e', '#dd9a30'], sugar: ['#d9964a', '#a8642a'], bog: ['#e5a63e', '#b0701c'], storm: '#2877d6', frost: ['#eafaff', '#9fd8f5'], salt: ['#e6a446', '#b56c22'], cheddar: '#ffae1a', gloom: ['#8a6a78', '#54404e'], ember: ['#dd6a2c', '#9a3a14'], citadel: ['#e4c07a', '#b5802e'] }[key] || [c[0], c[1] || c[0]];
          b.add(sc.crust(sc.cap(0.082, 3.0, 18), 0.012, 9), bar, null, [0, 0, PI / 2], null, { k: key === 'storm' || key === 'cheddar' ? 'g' : 'm' }); [-1.2, -0.6, 0, 0.6, 1.2].forEach(function (x) { b.add(sc.tor(0.085, 0.014, 0, 18), '#fffaf0', [x, 0, 0], [0, PI / 2, 0], null, { quiet: 1 }); });
        } else if (move === 'lean') {
          b.add(sc.crust(sc.sph(0.17, 26, 18), 0.016, 12), [c[0], c[1] || c[0]], null, null, null, { k: 'g' }); for (var i = 0; i < 6; i++) b.add(sc.sph(0.05 - i * 0.005, 12, 8), c[0], [Math.sin(i * 2.2) * 0.07, Math.cos(i * 2.2) * 0.07, -0.17 - i * 0.07], null, null, { k: 'g', quiet: 1 });
        } else {
          b.add(sc.crust(sc.sph(0.24, 30, 22), 0.035, 8), ['#d8302a', '#7a130f'], null, null, null, { k: 'g' }); ring(6, function (a) { b.add(sc.cone(0.05, 0.13, 8), '#ffd36a', [Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.04], [0, 0, a - PI / 2], null, { k: 'x' }); });
        }
        b.meshes().forEach(function (m) { g.add(m); }); return g;
  };
  SP.BossRig.keys = Object.keys(DEF);

  /* What each boss does before he is open (three body moves, 3 beats apart). L / R = the side it comes from. Sitting or low impact: every
     duck becomes a lean. The order repeats each round, so you can learn to read him. */
  SP.SIGNATURE = { meadow: ['duck', 'lean:R', 'duck'], ember: ['lean:R', 'lean:L', 'duck'], frost: ['duck', 'duck', 'block'], salt: ['lean:L', 'block', 'lean:R'], storm: ['lean:L', 'lean:R', 'lean:L'],
    cheddar: ['block', 'duck', 'block'], sugar: ['lean:R', 'block', 'duck'], bog: ['lean:L', 'duck', 'lean:R'], gloom: ['block', 'lean:R', 'lean:L'], citadel: ['duck', 'lean:L', 'block'] };
})();
