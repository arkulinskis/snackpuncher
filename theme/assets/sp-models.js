/* sp-models.js: the sculpted models of the boss round (2027-01-02), loaded after sp.js.

   SP.Sculpt(T)            the sculpting tools, one per three.js: shapes (rounded box, lathe, tube, crusty skin), and
                           sc.pile(), which collects coloured parts and bakes them into at most four meshes
   SP.Snacks(T, kit)       the 28 snacks for kit.food(): smooth, with a face, arms with small gloves and legs that walk (the
                           limbs swing in the vertex shader, so a snack is still about four draw calls)
   SP.Scenery(T, kit, ..)  grass, flowers, the veggie crowd that comes back as you win, splats on the path
   SP.CornerCrew(T, kit)   Pickles and Sir Broccolot beside the lane
   Colours are sRGB hex; shading comes from vertex colours (light from above is painted in), a thin rim of sky light and, on
   computers, a fine grain. No textures. */
(function () {
  'use strict';
  var SP = window.SP;
  var NOISE3 = 'float spH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
    'float spN3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);\n' +
    ' return mix(mix(mix(spH3(i), spH3(i + vec3(1,0,0)), f.x), mix(spH3(i + vec3(0,1,0)), spH3(i + vec3(1,1,0)), f.x), f.y),\n' +
    '  mix(mix(spH3(i + vec3(0,0,1)), spH3(i + vec3(1,0,1)), f.x), mix(spH3(i + vec3(0,1,1)), spH3(i + vec3(1,1,1)), f.x), f.y), f.z); }\n';
  function h3(x, y, z) { var s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
  function n3(x, y, z) {
    var i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
    function L(p, q, t) { return p + (q - p) * t; }
    return L(L(L(h3(i, j, k), h3(i + 1, j, k), a), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b),
      L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c);
  }

  SP.Sculpt = function (T) {
    if (T._spSculpt) return T._spSculpt;
    var sc = T._spSculpt = { time: { value: 0 }, grain: { value: 0 }, grain2: { value: 0 }, rim: { value: new T.Color('#fff2d8') }, n3: n3 };
    var geos = {};
    function keep(k, make) { return geos[k] || (geos[k] = make()); }
    /* ---- shapes */
    sc.box = function (w, h, d, r, s) {   // rounded box
      return keep('rb' + [w, h, d, r, s], function () {
        s = s || 3; r = Math.min(r == null ? 0.02 : r, w / 2, h / 2, d / 2);
        var g = new T.BoxGeometry(w, h, d, s * 2, s * 2, s * 2), p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3(), q = new T.Vector3();
        // pull the grid lines into the rounded corners first, so the curve is drawn by several of them
        function pull(x, half) { var u = x / half, a = Math.abs(u), e = 1 - r / half; var t = s < 2 ? a : a < 1 / s ? a * s * e : e + (a - 1 / s) / (1 - 1 / s) * (1 - e); return Math.sign(u) * t * half; }
        for (var i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i); v.set(pull(v.x, w / 2), pull(v.y, h / 2), pull(v.z, d / 2));
          q.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)));
          v.sub(q); if (v.lengthSq() < 1e-12) v.fromBufferAttribute(n, i);
          v.normalize(); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r);
        }
        return g;
      });
    };
    sc.sph = function (r, a, b) { return keep('s' + [r, a, b], function () { return new T.SphereGeometry(r, a || 20, b || 14); }); };
    sc.dome = function (r, a, b) { return keep('d' + [r, a, b], function () { return new T.SphereGeometry(r, a || 24, b || 10, 0, Math.PI * 2, 0, Math.PI / 2); }); };
    sc.cyl = function (a, b, h, s) { return keep('c' + [a, b, h, s], function () { return new T.CylinderGeometry(a, b, h, s || 20); }); };
    sc.cone = function (r, h, s) { return keep('k' + [r, h, s], function () { return new T.ConeGeometry(r, h, s || 16); }); };
    sc.cap = function (r, l, s) { return keep('p' + [r, l, s], function () { return new T.CapsuleGeometry(r, l, 6, s || 14); }); };
    sc.tor = function (r, t, arc, s) { return keep('t' + [r, t, arc, s], function () { return new T.TorusGeometry(r, t, 12, s || 32, arc || Math.PI * 2); }); };
    sc.lathe = function (pts, s) { return keep('l' + pts + s, function () { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), s || 24); }); };
    sc.tube = function (pts, r, n, s, closed) {
      return keep('u' + pts + r + n + s, function () { return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), !!closed), n || 24, r, s || 8, !!closed); });
    };
    sc.plate = function (pts, d, bev) {   // a flat shape with rounded rims (pizza, nacho, tortilla), centred in depth
      return keep('e' + pts + d + bev, function () {
        var sh = new T.Shape(); pts.forEach(function (p, i) { if (i) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0], p[1]); });
        bev = bev == null ? 0.01 : bev;
        var g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 12 });
        g.translate(0, 0, -d / 2); return g;
      });
    };
    sc.round = function (pts, r, n) {   // round the corners of a polygon
      var out = [];
      pts.forEach(function (p, i) {
        var a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
        function to(q) { var dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [p[0] + dx / l * r, p[1] + dy / l * r]; }
        var s = to(a), e = to(b);
        for (var k = 0; k <= (n || 5); k++) { var t = k / (n || 5), u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
      });
      return out;
    };
    sc.crust = function (g, amp, freq, seed) {   // push the surface in and out a little (batter, bread, foliage)
      return keep('x' + g.uuid + [amp, freq, seed], function () {
        g = g.clone(); var p = g.attributes.position, n = g.attributes.normal; seed = seed || 0;
        for (var i = 0; i < p.count; i++) {
          var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (n3(x * freq + seed, y * freq + 9, z * freq + 4) - 0.5) * 2 + (n3(x * freq * 2.7, y * freq * 2.7 + seed, z * freq * 2.7) - 0.5) * 0.8;
          p.setXYZ(i, x + n.getX(i) * k * amp, y + n.getY(i) * k * amp, z + n.getZ(i) * k * amp);
        }
        g.computeVertexNormals(); weld(g); return g;
      });
    };
    function weld(g) {   // the same point on two sides of a seam gets the same normal
      var p = g.attributes.position, n = g.attributes.normal, m = {}, i, k, a;
      for (i = 0; i < p.count; i++) { k = Math.round(p.getX(i) * 4000) + ',' + Math.round(p.getY(i) * 4000) + ',' + Math.round(p.getZ(i) * 4000); a = m[k] || (m[k] = [0, 0, 0, []]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); }
      Object.keys(m).forEach(function (q) { var b = m[q], l = Math.hypot(b[0], b[1], b[2]) || 1; b[3].forEach(function (j) { n.setXYZ(j, b[0] / l, b[1] / l, b[2] / l); }); });
    }
    /* ---- the one material behind everything sculpted. kind: m matt, g glossy, x metal, e glowing */
    var mats = {};
    sc.mat = function (kind, o) {
      o = o || {};
      var key = kind + (o.limb ? 'L' : '') + (o.sway ? 'S' : '') + (o.tint || '') + (o.own || '');
      if (mats[key]) return mats[key];
      var m = new T.MeshStandardMaterial({ vertexColors: true, roughness: { m: 0.68, g: 0.2, x: 0.3, e: 0.5 }[kind], metalness: kind === 'x' ? 0.85 : 0, envMapIntensity: { g: 0.75, x: 1.1 }[kind] || 0.5 });
      if (o.tint) m.color.set(o.tint);
      if (kind === 'e') { m.emissive.set('#ffffff'); m.emissiveIntensity = 1.9; }
      m.userData.u = { flash: { value: 0 } };
      m.onBeforeCompile = function (sh) {
        sh.uniforms.spTime = sc.time; sh.uniforms.spGrain = o.own ? sc.grain2 : sc.grain; sh.uniforms.spRim = sc.rim; sh.uniforms.spFlash = m.userData.u.flash;
        if (o.sway) { sh.uniforms.spCheer = o.sway.cheer; sh.uniforms.spFill = o.sway.fill; sh.uniforms.spBeat = o.sway.beat; }
        var head = 'varying vec3 vSpO;\nuniform float spTime;\n', move = '#include <begin_vertex>\n  vSpO = position;\n';
        if (o.limb) {
          head += 'attribute vec4 aLimb;\n';
          move += '  if (aLimb.w != 0.0) { float ph = spTime * 11.0 + modelMatrix[3].x * 7.0; float s = aLimb.w > 0.0 ? 1.0 : -1.0; float arm = step(1.5, abs(aLimb.w));\n' +
            '    float a = sin(ph + (s > 0.0 ? 0.0 : 3.14159)) * mix(0.85, 0.35, arm) - arm * 0.25; vec3 q = transformed - aLimb.xyz; float c = cos(a), sn = sin(a);\n' +
            '    transformed = aLimb.xyz + vec3(q.x, q.y * c - q.z * sn, q.y * sn + q.z * c); }\n';
        }
        if (o.sway) {   // the crowd: each fan pops up in its turn, bounces on the beat, jumps when you're on a streak
          head += 'uniform float spCheer, spFill, spBeat;\nattribute float aSeed;\n';
          move += '  { float up = smoothstep(aSeed, aSeed + 0.06, spFill * 1.06); float j = abs(sin(spBeat * 3.14159 + aSeed * 21.0));\n' +
            '    transformed *= up; transformed.y += up * j * (0.07 + 0.38 * spCheer); transformed.x += transformed.y * sin(spBeat * 3.14159 * 0.5 + aSeed * 40.0) * 0.16; transformed.y *= 1.0 - 0.1 * (1.0 - j); }\n';
        }
        sh.vertexShader = head + sh.vertexShader.replace('#include <begin_vertex>', move);
        sh.fragmentShader = 'varying vec3 vSpO;\nuniform float spGrain, spFlash;\nuniform vec3 spRim;\n' + NOISE3 + sh.fragmentShader
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (kind === 'm' ?
            '  if (spGrain > 0.0) { vec3 q = vSpO * spGrain; float a = spN3(q); vec3 g = vec3(spN3(q + vec3(0.35,0,0)) - a, spN3(q + vec3(0,0.35,0)) - a, spN3(q + vec3(0,0,0.35)) - a); normal = normalize(normal - g * 0.55); diffuseColor.rgb *= 0.9 + 0.2 * a; }\n' : ''))
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (kind === 'e' ? '  totalEmissiveRadiance *= vColor;\n' : ''))
          .replace('#include <opaque_fragment>', '  float spF = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);\n  outgoingLight += spRim * spF * 0.22 * (0.35 + 0.65 * diffuseColor.rgb);\n  outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.3);\n  outgoingLight = mix(outgoingLight, vec3(1.6, 1.45, 1.1), spFlash);\n  #include <opaque_fragment>');
      };
      m.customProgramCacheKey = function () { return 'sp-sc-' + kind + (o.limb ? 'L' : '') + (o.sway ? 'S' : ''); };
      return (mats[key] = m);
    };
    /* ---- a pile of parts. add(geometry, colour or [light, dark], position, rotation, scale, {k: kind, limb: [x, y, z, w]}) */
    sc.pile = function () {
      var P = { m: [], g: [], x: [], e: [] }, m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), colors = [], base = null, stack = [];
      var pile = {
        add: function (geo, col, p, r, s, o) {
          o = o || {}; s = s == null ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s; p = p || [0, 0, 0]; r = r || [0, 0, 0];
          m4.compose(new T.Vector3(p[0], p[1], p[2]), q.setFromEuler(e.set(r[0], r[1], r[2])), new T.Vector3(s[0], s[1], s[2]));
          if (base) m4.premultiply(base);
          var g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m4);
          P[o.k || 'm'].push({ g: g, c: Array.isArray(col) ? col : [col, null], limb: o.limb, flat: o.flat });
          var hx = Array.isArray(col) ? col[0] : col; if (!o.quiet && colors.length < 4 && colors.indexOf(hx) < 0 && hx !== '#ffffff') colors.push(hx);
          return pile;
        },
        at: function (p, r, s, fn) {   // draw a group of parts somewhere else
          var b = new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), new T.Quaternion().setFromEuler(new T.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)), new T.Vector3().setScalar(s || 1));
          stack.push(base); base = base ? base.clone().multiply(b) : b; fn(); base = stack.pop(); return pile;
        },
        colors: colors,
        geos: function () { var out = {}; Object.keys(P).forEach(function (k) { if (P[k].length) out[k] = melt(P[k]); }); return out; },
        meshes: function (o) { var g = pile.geos(); return Object.keys(g).map(function (k) { var m = new T.Mesh(g[k], sc.mat(k, o)); m.castShadow = k !== 'e'; return m; }); }
      };
      return pile;
    };
    var c1 = new T.Color(), c2 = new T.Color();
    function melt(list) {
      var n = list.reduce(function (a, l) { return a + l.g.attributes.position.count; }, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), lim = new Float32Array(n * 4), at = 0;
      list.forEach(function (l) {
        var p = l.g.attributes.position, N = l.g.attributes.normal, c = p.count; c1.set(l.c[0]); c2.set(l.c[1] || l.c[0]);
        pos.set(p.array, at * 3); nor.set(N.array, at * 3);
        for (var v = 0; v < c; v++) {
          var t = l.c[1] ? Math.max(0, Math.min(1, (n3(p.getX(v) * 19, p.getY(v) * 19, p.getZ(v) * 19) - 0.3) * 2)) : 0, up = l.flat ? 1 : 0.74 + 0.26 * (N.getY(v) * 0.5 + 0.5), j = at + v;
          col[j * 3] = (c1.r + (c2.r - c1.r) * t) * up; col[j * 3 + 1] = (c1.g + (c2.g - c1.g) * t) * up; col[j * 3 + 2] = (c1.b + (c2.b - c1.b) * t) * up;
          if (l.limb) lim.set(l.limb, j * 4);
        }
        at += c; l.g.dispose();
      });
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aLimb', new T.BufferAttribute(lim, 4));
      g.computeBoundingSphere(); return g;
    }
    /* ---- a face: white eyes, brows, an open mouth with teeth. mood 0 cross, 1 worried. Pupils come separately (they roll). */
    sc.face = function (b, y, z, sp, s, o) {
      o = o || {}; var mood = o.worried ? -1 : 1;
      [-1, 1].forEach(function (i) {
        var k = o.odd && i > 0 ? 1.35 : 1;
        b.add(sc.sph(s * k, 18, 14), '#ffffff', [i * sp, y, z], null, [1, 1.12, 0.55], { k: 'g', flat: 1, quiet: 1 });
        b.add(sc.cap(s * 0.24, s * 1.5, 8), o.brow || '#2b1d12', [i * sp * 1.04, y + s * 1.38 * k, z + s * 0.34], [0, 0, Math.PI / 2 - i * mood * -0.42], null, { quiet: 1 });
      });
      if (o.mouth !== false) {
        var my = y - s * (o.my || 2.1), w = s * (o.mw || 1.25), mz = z + (o.mz || 0);
        b.add(sc.sph(1, 18, 12), '#4a1414', [0, my, mz - s * 0.1], null, [w, s * 0.62, s * 0.42], { k: 'g', quiet: 1 });
        b.add(sc.box(w * 1.3, s * 0.3, s * 0.2, s * 0.08), '#fffdf4', [0, my + s * 0.34, mz + s * 0.2], null, null, { quiet: 1, flat: 1 });
        b.add(sc.sph(1, 12, 8), '#e2605a', [0, my - s * 0.3, mz + s * 0.12], null, [w * 0.55, s * 0.2, s * 0.22], { k: 'g', quiet: 1 });
      }
      return { y: y - s * 0.06, z: z + s * 0.42, sp: sp * 0.92, r: s * 0.5, odd: o.odd };
    };
    /* ---- arms with little gloves and legs with shoes. a = [x, y, z] shoulder, l = [x, y, z] hip, k = size */
    sc.limbs = function (b, a, l, k, col, glove) {
      if (sc.bare) return;
      [-1, 1].forEach(function (i) {
        var A = [i * a[0], a[1], a[2] || 0], la = A.concat([i * 2]), L = l && [i * l[0], l[1], l[2] || 0], ll = L && L.concat([i]);
        b.add(sc.tube([[0, 0, 0], [i * 0.045, -0.035, 0.012], [i * 0.05, -0.01, 0.062]].map(function (p) { return p.map(function (v) { return v * k; }); }), 0.0105 * k, 8, 7), col, A, null, null, { limb: la, quiet: 1 });
        b.add(sc.sph(0.031 * k, 12, 9), glove || '#d23a2a', [A[0] + i * 0.05 * k, A[1], A[2] + 0.078 * k], null, [1, 0.95, 1.15], { k: 'g', limb: la, quiet: 1 });
        b.add(sc.tor(0.018 * k, 0.007 * k, 0, 14), '#fffaf0', [A[0] + i * 0.05 * k, A[1] - 0.006 * k, A[2] + 0.05 * k], null, null, { limb: la, quiet: 1 });
        if (!L) return;
        b.add(sc.cap(0.0115 * k, 0.055 * k, 8), col, [L[0], L[1] - 0.034 * k, L[2]], null, null, { limb: ll, quiet: 1 });
        b.add(sc.sph(0.026 * k, 12, 8), '#3a2a1e', [L[0], L[1] - 0.074 * k, L[2] + 0.012 * k], null, [0.85, 0.62, 1.4], { k: 'g', limb: ll, quiet: 1 });
      });
    };
    sc.lump = function (k, r, seed) { return sc.crust(sc.sph(r, 22, 16), r * 0.16 * (k || 1), 2.6 / r, seed || 3); };
    return sc;
  };

  /* ================================================================ the snacks. Each fills a pile and returns its face (or several calls) */
  var PI = Math.PI;
  function defs(sc) {
    var F = {
      fries: function (b) {
        b.add(sc.lathe([[0, -0.15], [0.078, -0.15], [0.092, -0.1], [0.108, -0.02], [0.118, 0.035], [0.112, 0.036], [0.1, -0.02], [0, -0.05]], 4), '#d8342a', [0, 0, 0], [0, PI / 4, 0], [1.15, 1, 0.86], { k: 'g' });
        b.add(sc.box(0.15, 0.022, 0.012, 0.005), '#ffd36a', [0, 0.012, 0.075]);
        for (var i = 0; i < 13; i++) { var c = i % 5, r = Math.floor(i / 5); b.add(sc.box(0.024, 0.2 + (i * 7 % 5) * 0.012, 0.024, 0.005, 2), ['#ffd15a', '#e9a93a'], [-0.072 + c * 0.036 + r * 0.008, 0.068 + (i * 3 % 4) * 0.011, -0.046 + r * 0.04], [(r - 1) * -0.12, 0, (c - 2) * -0.085]); }
        sc.limbs(b, [0.1, -0.03, 0.01], [0.04, -0.14], 1, '#e9b23a');
        return sc.face(b, -0.035, 0.079, 0.038, 0.03);
      },
      burger: function (b, dark) {
        var bun = dark ? ['#4c3322', '#2a1b12'] : ['#eab062', '#c9823a'];
        b.add(sc.lathe([[0, -0.125], [0.1, -0.125], [0.138, -0.112], [0.148, -0.085], [0.138, -0.064], [0, -0.062]]), bun);
        b.add(sc.crust(sc.lathe([[0, -0.062], [0.14, -0.06], [0.158, -0.04], [0.14, -0.018], [0, -0.016]], 32), 0.008, 30), dark ? '#1c120c' : ['#7a4323', '#532a14'], null, null, null, {});
        b.add(sc.plate(sc.round([[-0.125, -0.125], [0.125, -0.125], [0.125, 0.125], [-0.125, 0.125]], 0.02), 0.006, 0.005), dark ? '#7a6a2a' : '#ffc42e', [0, -0.012, 0], [PI / 2, 0, PI / 4], null, { k: 'g' });
        for (var i = 0; i < 16; i++) { var a = i / 16 * PI * 2; b.add(sc.sph(0.032, 10, 7), dark ? '#3a4a20' : ['#86cf52', '#4f9a35'], [Math.cos(a) * 0.137, 0.002 + (i % 2) * 0.007, Math.sin(a) * 0.137], [0, -a, (i % 3 - 1) * 0.35], [1.25, 0.26, 1.1]); }
        b.add(sc.cyl(0.142, 0.142, 0.018, 28), '#dd3b2c', [0, 0.013, 0], null, null, { k: 'g' });
        b.add(sc.lathe([[0.15, 0.022], [0.157, 0.04], [0.152, 0.07], [0.128, 0.104], [0.085, 0.13], [0.04, 0.141], [0, 0.143]], 30), bun, null, null, null, { k: dark ? 'm' : 'g' });
        for (var s = 0; s < 22; s++) { var t = s * 2.4, r = 0.022 + s * 0.0052; b.add(sc.sph(0.0078, 8, 6), '#fff3d6', [Math.cos(t) * r, 0.143 - r * r * 4.1, Math.sin(t) * r - 0.01], [0, -t, 0], [1.5, 0.6, 0.9], { quiet: 1 }); }
        sc.limbs(b, [0.148, -0.03], [0.055, -0.12], 1.1, dark ? '#3a281c' : '#d99a4c');
        return sc.face(b, 0.073, 0.13, 0.048, 0.034, { my: 1.95, mz: 0.018, brow: dark ? '#c8492a' : null });
      },
      nugget: function (b) {
        b.add(sc.crust(sc.sph(0.13, 30, 22), 0.016, 17, 2), ['#e9ae45', '#b5711f'], null, [0.2, 0, 0.2], [1.16, 0.92, 0.72]);
        sc.limbs(b, [0.125, -0.02], [0.05, -0.1], 1, '#c98a30'); return sc.face(b, 0.03, 0.088, 0.046, 0.033);
      },
      wing: function (b) {
        b.add(sc.crust(sc.sph(0.115, 28, 20), 0.014, 15, 5), ['#dd6a2c', '#9a3a14'], [-0.02, 0, 0], null, [1.12, 0.92, 0.82], { k: 'g' });
        b.add(sc.cap(0.019, 0.1), '#fff3e0', [0.12, 0.025, 0], [0, 0, -1.2]); b.add(sc.sph(0.028), '#fff3e0', [0.175, 0.065, 0]); b.add(sc.sph(0.028), '#fff3e0', [0.185, 0.025, 0]);
        b.add(sc.sph(0.04, 14, 10), '#ff9a3c', [-0.06, 0.07, 0.03], null, [1.5, 0.5, 1], { k: 'g' });
        sc.limbs(b, [0.11, -0.035], [0.045, -0.095], 1, '#b5521f'); return sc.face(b, 0.03, 0.084, 0.044, 0.032);
      },
      hotdog: function (b) {
        b.add(sc.crust(sc.cap(0.068, 0.2, 20), 0.004, 20), ['#edb668', '#c98a3c'], [0, -0.03, -0.012], [0, 0, PI / 2], [1, 1, 0.9]);
        b.add(sc.cap(0.046, 0.29, 18), ['#c9482c', '#96301a'], [0, 0.028, 0.012], [0, 0, PI / 2], null, { k: 'g' });
        var z = []; for (var i = 0; i < 9; i++) z.push([-0.14 + i * 0.035, 0.071 + (i % 2 ? 0.006 : 0), 0.012 + (i % 2 ? 0.02 : -0.016)]);
        b.add(sc.tube(z, 0.0085, 48, 8), '#ffd02e', null, null, null, { k: 'g' });
        sc.limbs(b, [0.165, -0.02], [0.07, -0.09], 1, '#d39a50'); return sc.face(b, 0.012, 0.062, 0.042, 0.029, { my: 1.95 });
      },
      chip: function (b) {
        var g = sc.crust(sc.plate(sc.round([[-0.15, 0.1], [0.15, 0.1], [0, -0.155]], 0.045), 0.012, 0.007), 0.005, 24);
        b.add(g, ['#f6c247', '#cf8a22'], null, [0.1, 0, 0]);
        for (var i = 0; i < 9; i++) b.add(sc.box(0.008, 0.008, 0.006, 0.002, 1), '#fffaf0', [Math.sin(i * 2.3) * 0.08, 0.02 + Math.cos(i * 1.7) * 0.06, 0.016], [0, 0, i], null, { quiet: 1 });
        sc.limbs(b, [0.11, 0.0], [0.035, -0.105], 1, '#d99a2e'); return sc.face(b, 0.035, 0.018, 0.045, 0.032);
      },
      shake: function (b, c) {
        c = c || ['#f7a9c6', '#fff6f8', '#d2232a'];
        b.add(sc.lathe([[0, -0.155], [0.07, -0.155], [0.078, -0.145], [0.102, 0.055], [0.109, 0.06], [0.109, 0.07], [0, 0.07]], 28), c[0], null, null, null, { k: 'g' });
        b.add(sc.tor(0.1045, 0.008), '#ffffff', [0, 0.066, 0], [PI / 2, 0, 0], null, { k: 'g', quiet: 1 });
        var sw = []; for (var i = 0; i <= 26; i++) { var a = i / 26 * PI * 5, r = 0.072 * (1 - i / 27); sw.push([Math.cos(a) * r, 0.085 + i * 0.0036, Math.sin(a) * r]); }
        b.add(sc.tube(sw, 0.032, 70, 10), c[1], null, null, null, { k: 'g' });
        b.add(sc.sph(0.026), c[2], [0.005, 0.212, 0], null, null, { k: 'g' }); b.add(sc.tube([[0.005, 0.23, 0], [0.012, 0.25, 0], [0.035, 0.265, 0]], 0.003, 8, 5), '#3f7a2c', null, null, null, { quiet: 1 });
        b.add(sc.cyl(0.011, 0.011, 0.2, 12), '#e94b4b', [0.055, 0.17, -0.03], [-0.1, 0, -0.28], null, { k: 'g' });
        sc.limbs(b, [0.098, -0.02], [0.04, -0.148], 1.05, '#e889ae'); return sc.face(b, 0.01, 0.094, 0.042, 0.031);
      },
      cone: function (b) {
        b.add(sc.cone(0.082, 0.2, 20), ['#e3ad62', '#b9793a'], [0, -0.09, 0], [PI, 0, 0]);
        for (var i = 0; i < 4; i++) b.add(sc.tor(0.068 - i * 0.017, 0.004, 0, 22), '#a86a2e', [0, -0.03 - i * 0.042, 0], [PI / 2, 0, 0], null, { quiet: 1 });
        b.add(sc.crust(sc.sph(0.106, 28, 20), 0.006, 14), '#9fe6cb', [0, 0.06, 0], null, null, { k: 'g' });
        for (var k = 0; k < 9; k++) { var a = k / 9 * PI * 2; b.add(sc.sph(0.027, 12, 8), '#9fe6cb', [Math.cos(a) * 0.088, -0.006 - (k % 3) * 0.012, Math.sin(a) * 0.088], null, [1, 1.35, 1], { k: 'g' }); }
        b.add(sc.crust(sc.sph(0.055), 0.004, 20), '#ffe3ee', [0.015, 0.163, 0], null, null, { k: 'g' }); b.add(sc.sph(0.022), '#d2232a', [0.02, 0.222, 0], null, null, { k: 'g' });
        for (var s = 0; s < 12; s++) b.add(sc.cap(0.0045, 0.014, 6), ['#ff6b8a', '#ffd23f', '#5ab4ff', '#fffaf0'][s % 4], [Math.cos(s * 2.1) * 0.085, 0.1 + (s % 4) * 0.012, Math.sin(s * 2.1) * 0.08], [s, s * 2, 0], null, { quiet: 1 });
        sc.limbs(b, [0.1, 0.02], [0.028, -0.14], 1, '#c98a45'); return sc.face(b, 0.07, 0.094, 0.042, 0.032);
      },
      slush: function (b) {
        b.add(sc.lathe([[0, -0.155], [0.066, -0.155], [0.074, -0.145], [0.1, 0.05], [0, 0.05]], 28), '#4f9df0', null, null, null, { k: 'g' });
        b.add(sc.crust(sc.dome(0.1, 28, 12), 0.008, 34), ['#eaf7ff', '#9ad0ff'], [0, 0.05, 0], null, [1, 0.85, 1], { k: 'g' });
        b.add(sc.tor(0.1, 0.008), '#ffffff', [0, 0.05, 0], [PI / 2, 0, 0], null, { k: 'g', quiet: 1 });
        b.add(sc.tube([[-0.02, 0.05, 0], [-0.035, 0.17, 0], [-0.045, 0.215, 0], [-0.085, 0.235, 0]], 0.0105, 20, 10), '#ff4f6d', null, null, null, { k: 'g' });
        sc.limbs(b, [0.096, -0.02], [0.038, -0.148], 1.05, '#3f86d6'); return sc.face(b, 0.0, 0.088, 0.04, 0.03);
      },
      fishstick: function (b) {
        b.add(sc.crust(sc.box(0.27, 0.11, 0.085, 0.028, 6), 0.006, 40), ['#e6a446', '#b56c22'], null, null, null);
        b.add(sc.lathe([[0, 0.05], [0.032, 0.05], [0.036, 0.03], [0.07, 0.02], [0.074, 0.008], [0, 0]].reverse(), 24), '#26407a', [0, 0.055, 0.005]); b.add(sc.sph(0.011), '#ffd36a', [0, 0.08, 0.04], null, null, { k: 'x', quiet: 1 });
        sc.limbs(b, [0.135, 0], [0.06, -0.052], 1.05, '#c98a35'); return sc.face(b, 0.012, 0.046, 0.045, 0.028, { my: 1.8 });
      },
      shrimp: function (b) {
        for (var i = 0; i < 8; i++) { var a = 2.2 - i * 0.48, r = 0.052 - i * 0.0042; b.add(sc.sph(r, 18, 12), i % 2 ? '#ff9a6b' : '#f47f52', [Math.cos(a) * 0.07 + 0.005, Math.sin(a) * 0.085, 0], [0, 0, a], [0.8, 1, 1], { k: 'g' }); }
        [-0.35, 0, 0.35].forEach(function (t) { b.add(sc.sph(0.034, 12, 8), '#e0603a', [-0.055, -0.115, 0], [0, 0, 1.2 + t], [0.38, 1.2, 0.5], { k: 'g' }); });
        [-1, 1].forEach(function (s) { b.add(sc.tube([[-0.02, 0.11, s * 0.02], [0.03, 0.19, s * 0.05], [0.1, 0.2, s * 0.09]], 0.0038, 18, 5), '#d2552f', null, null, null, { quiet: 1 }); });
        sc.limbs(b, [0.05, 0.02, 0.02], [0.03, -0.085], 0.95, '#e0703f'); return sc.face(b, 0.085, 0.046, 0.036, 0.029, { my: 1.9 });
      },
      pretzel: function (b) {
        var p = []; for (var i = 0; i < 40; i++) { var t = i / 40 * PI * 2; p.push([(Math.sin(t) + 2 * Math.sin(2 * t)) * 0.048, (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.045 - 0.005, -Math.sin(3 * t) * 0.022]); }
        b.add(sc.tube(p, 0.027, 130, 12, true), ['#a86a30', '#6d3c16'], null, null, null, { k: 'g' });
        for (var k = 0; k < 18; k++) { var q = p[k * 2 + 1]; b.add(sc.box(0.011, 0.011, 0.011, 0.002, 1), '#ffffff', [q[0] + Math.sin(k) * 0.008, q[1] + Math.cos(k * 3) * 0.008, q[2] + 0.027], [k, k, 0], null, { quiet: 1 }); }
        sc.limbs(b, [0.12, -0.02], [0.05, -0.11], 1, '#8a5222'); return sc.face(b, 0.02, 0.052, 0.042, 0.032);
      },
      can: function (b) {
        b.add(sc.lathe([[0, -0.145], [0.055, -0.145], [0.062, -0.138], [0.08, -0.118], [0.082, 0.098], [0.062, 0.13], [0, 0.13]], 32), '#2f86dd', null, null, null, { k: 'x' });
        b.add(sc.cyl(0.0832, 0.0832, 0.05, 32), '#ffd23f', [0, -0.068, 0], null, null, { k: 'x' });
        [0.132, -0.143].forEach(function (y) { b.add(sc.tor(0.06, 0.006), '#e2e7ec', [0, y, 0], [PI / 2, 0, 0], null, { k: 'x', quiet: 1 }); });
        b.add(sc.tor(0.018, 0.005, 0, 14), '#c5ccd4', [0.012, 0.139, 0.012], [PI / 2 - 0.25, 0, 0], [1, 1.4, 1], { k: 'x', quiet: 1 });
        sc.limbs(b, [0.08, -0.01], [0.034, -0.138], 1.05, '#9fb0c0'); return sc.face(b, 0.055, 0.074, 0.036, 0.028, { my: 2 });
      },
      cola: function (b) {
        b.add(sc.lathe([[0, -0.155], [0.07, -0.155], [0.078, -0.145], [0.104, 0.075], [0, 0.075]], 28), '#d8302a', null, null, null, { k: 'g' });
        b.add(sc.lathe([[0.11, 0.07], [0.112, 0.085], [0.096, 0.09], [0.088, 0.108], [0, 0.108]], 28), '#fffaf3', null, null, null, { k: 'g' });
        b.add(sc.tube([[0.02, 0.1, 0], [0.03, 0.19, 0], [0.042, 0.22, 0], [0.09, 0.24, 0]], 0.0105, 20, 10), '#ffffff', null, null, null, { k: 'g' });
        var w = []; for (var i = 0; i <= 20; i++) { var a = i / 20 * PI * 2; w.push([Math.cos(a) * 0.091, -0.095 + Math.sin(a * 3) * 0.009, Math.sin(a) * 0.091]); }
        b.add(sc.tube(w, 0.0085, 64, 6), '#ffffff', null, null, null, { quiet: 1 });
        sc.limbs(b, [0.1, -0.02], [0.04, -0.148], 1.05, '#b3241f'); return sc.face(b, 0.025, 0.092, 0.043, 0.032);
      },
      popcorn: function (b) {
        for (var i = 0; i < 12; i++) { var a = i / 12 * PI * 2; b.add(sc.box(0.047, 0.19, 0.014, 0.004, 2), i % 2 ? '#fffaf3' : '#dc322b', [Math.cos(a) * 0.084, -0.06, Math.sin(a) * 0.084], [0, PI / 2 - a, 0], null, { k: 'g' }); }
        b.add(sc.cyl(0.08, 0.072, 0.18, 20), '#dc322b', [0, -0.06, 0], null, null, { quiet: 1 });
        for (var k = 0; k < 22; k++) { var t = k * 2.4, r = Math.sqrt(k / 22) * 0.088; b.add(sc.crust(sc.sph(0.036, 12, 9), 0.011, 45, k % 4), ['#fffbee', '#ffe08a'], [Math.cos(t) * r, 0.075 - r * 0.45 + (k % 3) * 0.014, Math.sin(t) * r], [k, k * 2, 0]); }
        sc.limbs(b, [0.094, -0.03], [0.038, -0.148], 1.05, '#c9302a'); return sc.face(b, -0.025, 0.094, 0.04, 0.031);
      },
      nacho: function (b) {
        b.add(sc.crust(sc.plate(sc.round([[-0.16, -0.1], [0.16, -0.1], [0, 0.165]], 0.05), 0.014, 0.008), 0.006, 22), ['#f9bf3a', '#cf7f1c']);
        b.add(sc.sph(0.055), '#ff9c17', [0, 0.085, 0.005], null, [1.25, 0.8, 0.55], { k: 'g' });
        [[-0.05, 0.055, 0.05], [0.052, 0.045, 0.065], [0.008, 0.045, 0.045]].forEach(function (d) { b.add(sc.cap(0.0165, d[2]), '#ff9c17', [d[0], d[1], 0.014], null, [1, 1, 0.7], { k: 'g' }); });
        b.add(sc.tor(0.017, 0.007, 0, 16), '#3f8a3a', [-0.085, -0.055, 0.018], null, null, { k: 'g', quiet: 1 });
        sc.limbs(b, [0.115, -0.03], [0.055, -0.098], 1, '#d99a2e'); return sc.face(b, 0.0, 0.022, 0.045, 0.034);
      },
      cheesewheel: function (b) {
        b.add(sc.lathe([[0, -0.05], [0.132, -0.05], [0.148, -0.04], [0.152, 0], [0.148, 0.04], [0.132, 0.05], [0, 0.05]], 36), ['#ffce52', '#f0b43a'], null, [PI / 2, 0, 0], null, { k: 'g' });
        b.add(sc.tor(0.15, 0.011, 0, 40), '#c9302a', null, null, [1, 1, 3.2], { k: 'g' });
        [[-0.09, 0.06, 0.02], [0.095, 0.045, 0.024], [0.07, -0.09, 0.018], [-0.085, -0.075, 0.026], [0.01, 0.112, 0.014]].forEach(function (h) { b.add(sc.sph(h[2], 14, 10), '#cf9020', [h[0], h[1], 0.047], null, [1, 1, 0.35]); });
        sc.limbs(b, [0.145, -0.01], [0.055, -0.135], 1.05, '#d9a032'); return sc.face(b, 0.022, 0.052, 0.046, 0.034);
      },
      quesadilla: function (b) {
        var half = []; for (var i = 0; i <= 18; i++) half.push([Math.cos(i / 18 * PI) * 0.165, -0.07 + Math.sin(i / 18 * PI) * 0.165]);
        half = half.concat([[-0.1, -0.078], [0.1, -0.078]]);
        [-0.016, 0.016].forEach(function (z) { b.add(sc.crust(sc.plate(half, 0.008, 0.007), 0.004, 26, z), ['#f2cd86', '#c98a3c'], [0, 0, z]); });
        b.add(sc.plate(half, 0.012, 0.004), '#ffae1a', null, null, [1.02, 1.02, 1], { k: 'g' });
        [-0.11, -0.03, 0.06, 0.12].forEach(function (x, n) { b.add(sc.cap(0.012, 0.03 + n % 2 * 0.02), '#ffae1a', [x, -0.088 - n % 2 * 0.01, 0], null, null, { k: 'g' }); });
        sc.limbs(b, [0.14, -0.01], [0.055, -0.07], 1.05, '#cf9a4c'); return sc.face(b, 0.02, 0.034, 0.045, 0.032);
      },
      donut: function (b) {
        b.add(sc.crust(sc.tor(0.098, 0.052, 0, 44), 0.003, 20), ['#e5aa5c', '#bb7630']);
        b.add(sc.crust(sc.tor(0.098, 0.054, 0, 44), 0.007, 26, 8), '#f77fb4', [0, 0, 0.011], null, [1, 1, 0.84], { k: 'g' });
        for (var i = 0; i < 34; i++) { var a = i * 2.39, r = 0.098 + Math.sin(i * 5.1) * 0.032; b.add(sc.cap(0.0045, 0.015, 6), ['#ffffff', '#5ad1ff', '#ffe04a', '#7ce06a'][i % 4], [Math.cos(a) * r, Math.sin(a) * r, 0.054 - Math.abs(r - 0.098) * 0.35], [0, 0, i * 1.3], null, { quiet: 1 }); }
        sc.limbs(b, [0.145, -0.01], [0.06, -0.135], 1.05, '#cf8f45'); return sc.face(b, 0.102, 0.056, 0.044, 0.031, { my: 6.1, mw: 1.1 });
      },
      churro: function (b) {
        for (var i = 0; i < 7; i++) { var a = i / 7 * PI * 2; b.add(sc.cap(0.018, 0.3, 8), ['#d9964a', '#a8642a'], [Math.cos(a) * 0.026, 0, Math.sin(a) * 0.026], [0.06, 0, 0.06]); }
        b.add(sc.cap(0.03, 0.3, 12), '#b87434'); b.add(sc.sph(0.045, 18, 12), '#4a2412', [0, 0.165, 0], null, [1, 0.8, 1], { k: 'g' });
        for (var k = 0; k < 24; k++) b.add(sc.box(0.006, 0.006, 0.006, 0.001, 1), '#fffaf0', [Math.cos(k * 2.4) * 0.044, -0.15 + k * 0.011, Math.sin(k * 2.4) * 0.044], [k, 0, k], null, { quiet: 1 });
        sc.limbs(b, [0.04, 0.01], [0.022, -0.155], 1.1, '#b87434'); return sc.face(b, 0.075, 0.04, 0.032, 0.027);
      },
      cotton: function (b) {
        b.add(sc.cyl(0.009, 0.009, 0.2, 10), '#ffffff', [0, -0.17, 0]);
        [[0, 0.03, 0, 0.105, 0], [0.075, 0.065, -0.02, 0.07, 1], [-0.078, 0.058, -0.01, 0.072, 0], [0.01, 0.125, -0.01, 0.075, 1], [0.05, -0.02, 0.01, 0.065, 0], [-0.05, -0.022, 0.005, 0.062, 1]].forEach(function (p, i) { b.add(sc.crust(sc.sph(p[3], 22, 16), 0.012, 24, i), p[4] ? ['#cfeaff', '#a6d3ff'] : ['#ffc0e0', '#f592c6'], [p[0], p[1], p[2]]); });
        sc.limbs(b, [0.11, 0], null, 1, '#f5a3cf'); return sc.face(b, 0.045, 0.1, 0.043, 0.032);
      },
      corndog: function (b) {
        b.add(sc.crust(sc.cap(0.07, 0.15, 22), 0.007, 22), ['#e5a63e', '#b0701c'], [0, 0.02, 0]);
        b.add(sc.cyl(0.0095, 0.0095, 0.13, 10), '#e9d4a8', [0, -0.18, 0]);
        b.add(sc.tube([[-0.03, 0.14, 0.045], [0.025, 0.115, 0.066], [-0.02, 0.092, 0.072], [0.03, 0.078, 0.068]], 0.0085, 30, 8), '#ffd02e', null, null, null, { k: 'g' });
        sc.limbs(b, [0.07, 0], [0.028, -0.115], 1.05, '#c98a2e'); return sc.face(b, 0.03, 0.062, 0.038, 0.03);
      },
      onionring: function (b) {
        b.add(sc.crust(sc.tor(0.1, 0.044, 0, 44), 0.009, 26), ['#edb94c', '#bb7a22']);
        b.add(sc.tor(0.072, 0.016, 0, 40), '#fff8e4', null, null, [1, 1, 2.2], { k: 'g' });
        sc.limbs(b, [0.14, -0.01], [0.055, -0.13], 1.05, '#c98f35'); return sc.face(b, 0.104, 0.046, 0.044, 0.031, { my: 6.1, mw: 1.1 });
      },
      mozz: function (b) {
        b.add(sc.crust(sc.box(0.1, 0.24, 0.09, 0.035, 6), 0.006, 30), ['#e3a441', '#b36d20']);
        b.add(sc.sph(0.045), '#fffdf2', [0, 0.118, 0], null, [1.05, 0.6, 1], { k: 'g' });
        [[-0.03, 0.06], [0.025, 0.085], [0.045, 0.045]].forEach(function (d) { b.add(sc.cap(0.0115, d[1]), '#fffdf2', [d[0], 0.115 - d[1] / 2, 0.046], null, null, { k: 'g', quiet: 1 }); });
        sc.limbs(b, [0.052, 0], [0.028, -0.115], 1.1, '#c98a35'); return sc.face(b, 0.022, 0.047, 0.032, 0.026);
      },
      burnt: function (b) { var f = F.burger(b, true); for (var i = 0; i < 5; i++) b.add(sc.sph(0.012, 8, 6), '#ff6a1a', [Math.cos(i * 1.9) * 0.145, -0.04 + (i % 2) * 0.05, Math.sin(i * 1.9) * 0.145], null, null, { k: 'e', quiet: 1 }); f.glow = 1; return f; },
      mystery: function (b) {
        b.add(sc.crust(sc.sph(0.125, 30, 22), 0.03, 11, 7), ['#a98a78', '#6f5043'], null, null, [1.12, 0.94, 0.84], { k: 'g' });
        b.add(sc.crust(sc.sph(0.05), 0.012, 24), ['#8ea37a', '#566b48'], [0.085, 0.075, 0.02], null, null, { k: 'g' }); b.add(sc.tube([[-0.08, 0.06, 0], [-0.12, 0.12, 0.01], [-0.09, 0.165, 0.02]], 0.01, 16, 8), '#c9b4a0', null, null, null, { k: 'g', quiet: 1 });
        sc.limbs(b, [0.125, -0.02], [0.05, -0.1], 1.05, '#7a5c4d'); var f = sc.face(b, 0.035, 0.105, 0.05, 0.032, { odd: true, mw: 1.5 }); f.glow = 1; return f;
      },
      taco: function (b) {
        var half = []; for (var i = 0; i <= 18; i++) half.push([Math.cos(PI + i / 18 * PI) * 0.16, 0.075 + Math.sin(PI + i / 18 * PI) * 0.16]);
        [-1, 1].forEach(function (s) { b.add(sc.crust(sc.plate(half, 0.008, 0.006), 0.004, 26, s), ['#ffcf56', '#dd9a2a'], [0, 0, s * 0.036], [s * 0.2, 0, 0]); });
        for (var k = 0; k < 14; k++) { var x = -0.13 + k * 0.02; b.add(sc.sph(0.028, 10, 8), [['#86cf52', '#4f9a35'], ['#7a4323', '#532a14'], '#e03a2c'][k % 3], [x, 0.07 + Math.cos(x * 10) * 0.016 + (k % 2) * 0.012, (k % 3 - 1) * 0.014], [k, 0, k], [1, 0.75, 1]); }
        sc.limbs(b, [0.13, 0.03], [0.04, -0.075], 1.05, '#dd9f38'); return sc.face(b, 0.018, 0.05, 0.044, 0.031);
      },
      pizza: function (b) {
        b.add(sc.crust(sc.plate(sc.round([[-0.135, 0.085], [0.135, 0.085], [0, -0.17]], 0.03), 0.014, 0.007), 0.003, 20), ['#ffd067', '#f0a53a'], null, null, null, { k: 'g' });
        b.add(sc.crust(sc.cap(0.031, 0.24, 14), 0.006, 24), ['#dfa04e', '#a86426'], [0, 0.1, -0.002], [0, 0, PI / 2]);
        [[-0.075, 0.05], [0.082, 0.042], [0.018, -0.108]].forEach(function (p) { b.add(sc.sph(0.027, 18, 10), ['#cf3a26', '#a3261a'], [p[0], p[1], 0.014], null, [1, 1, 0.32], { k: 'g' }); });
        b.add(sc.sph(0.018, 10, 8), '#4f9a35', [-0.03, -0.062, 0.017], [0, 0, 0.6], [1.4, 0.6, 0.3], { quiet: 1 });
        [[-0.035, -0.11, 0.04], [0.05, -0.075, 0.05]].forEach(function (d) { b.add(sc.cap(0.0085, d[2]), '#ffd067', [d[0], d[1], 0.01], null, null, { k: 'g', quiet: 1 }); });
        sc.limbs(b, [0.105, 0.01], [0.025, -0.13], 1.05, '#d9a04e'); return sc.face(b, 0.022, 0.018, 0.042, 0.031);
      }
    };
    return F;
  }

  /* The snacks as kit.food(kind, variant) needs them. variant: {tint, gold}. Every kind is baked once. */
  SP.Snacks = function (T, kit) {
    var sc = SP.Sculpt(T), F = defs(sc), baked = {};
    function bake(kind, bare) {
      sc.bare = bare; var b = sc.pile(), f = (F[kind] || F.burger)(b), pup = []; sc.bare = false;
      [-1, 1].forEach(function (i) { var r = f.r * (f.odd && i > 0 ? 1.35 : 1); var q = sc.pile(); q.add(sc.sph(r, 12, 9), f.glow ? '#ff3b1f' : '#17100a', [0, 0, 0], null, [1, 1.1, 0.5], { k: f.glow ? 'e' : 'g', flat: 1 }); q.add(sc.sph(r * 0.3, 8, 6), '#ffffff', [-r * 0.3, r * 0.4, r * 0.42], null, null, { k: f.glow ? 'e' : 'g', flat: 1 });
        pup.push({ g: q.geos(), at: [i * f.sp, f.y, f.z] }); });
      return { geos: b.geos(), colors: b.colors.slice(0, 4), pup: pup };
    }
    SP.FOODS = Object.keys(F);
    return function (kind, v) {
      var bare = !!(v && v.bare), id = kind + (bare ? '|' : ''), k = baked[id] || (baked[id] = bake(kind, bare)), g = new T.Group(), tint = v && v.tint, gold = v && v.gold;
      function put(geos, limb) { return Object.keys(geos).map(function (n) { var m = new T.Mesh(geos[n], sc.mat(gold && limb ? 'x' : n, { limb: limb, tint: gold && limb ? '#ffcf3a' : limb ? tint : null })); m.castShadow = kit.shadows && n !== 'e'; return m; }); }
      put(k.geos, true).forEach(function (m) { g.add(m); });
      g.userData.pupils = k.pup.map(function (p) { var h = new T.Group(); put(p.g, false).forEach(function (m) { m.castShadow = false; h.add(m); }); h.position.set(p.at[0], p.at[1], p.at[2]); h.userData.base = h.position.clone(); g.add(h); return h; });
      g.userData.colors = gold ? ['#ffe27a', '#ffcf3a', '#fff6d0'] : k.colors; g.userData.kind = kind;
      return g;
    };
  };

  /* A boxing glove with a thumb, padding, a laced cuff and the trim of your skin. The fist points to -z. */
  SP.GloveModel = function (T, kit) {
    var sc = SP.Sculpt(T);
    return function (color, trim) {
      var b = sc.pile(), dark = '#' + new T.Color(color).multiplyScalar(0.72).getHexString();
      b.add(sc.sph(0.062, 28, 20), color, [0, 0.004, -0.03], null, [1.02, 0.94, 1.12], { k: 'g' });
      b.add(sc.sph(0.05, 24, 16), color, [0, -0.004, 0.018], null, [1.02, 0.9, 1.25], { k: 'g' });
      [-0.03, -0.01, 0.01, 0.03].forEach(function (x) { b.add(sc.sph(0.02, 14, 10), color, [x, 0.02, -0.078], null, [0.72, 1.5, 0.9], { k: 'g' }); });
      b.add(sc.cap(0.021, 0.045, 14), color, [0.047, 0.012, -0.022], [PI / 2, 0, 0.1], null, { k: 'g' });
      b.add(sc.tor(0.051, 0.004, 0, 30), dark, [0, 0.0, 0.05], null, [1, 0.94, 1], { quiet: 1 });
      b.add(sc.lathe([[0.046, 0], [0.05, 0.008], [0.049, 0.05], [0.045, 0.056], [0, 0.057]], 26), '#fffaf0', [0, 0, 0.05], [PI / 2, 0, 0]); b.add(sc.cap(0.036, 0.16, 18), trim && trim !== color ? dark : '#8a5a3c', [0, 0, 0.17], [PI / 2, 0, 0]);
      b.add(sc.tor(0.047, 0.009, 0, 30), trim || color, [0, 0, 0.098], null, null, { k: 'g' });
      for (var i = 0; i < 4; i++) b.add(sc.cap(0.0028, 0.03, 5), '#8a6a3c', [0, -0.052, 0.063 + i * 0.013], [0, 0, PI / 2 + (i % 2 ? 0.35 : -0.35)], null, { quiet: 1 });
      var g = new T.Group(); b.meshes().forEach(function (m) { m.castShadow = kit.shadows; g.add(m); });
      var tip = new T.Object3D(); tip.position.set(0, 0, -0.06); g.add(tip); g.userData.tip = tip;
      return g;
    };
  };

  /* Which fist, which way: a ring in the colour of the fist with its letter, and chevrons for a swing. gold: an opening on a boss. */
  SP.MarkerModel = function (T, kit) {
    var sc = SP.Sculpt(T), glow = {}, tex = {};
    function lit(c, k) { return glow[c + k] || (glow[c + k] = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k || 1.7), fog: false })); }
    function letter(ch, c) {
      if (!tex[ch]) { var cv = document.createElement('canvas'); cv.width = cv.height = 96; var x = cv.getContext('2d'); x.fillStyle = c; x.beginPath(); x.arc(48, 48, 44, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = '#fffaf0'; x.stroke(); x.font = '900 62px "Alegreya Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText(ch, 48, 52);
        var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; tex[ch] = new T.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false }); }
      return tex[ch];
    }
    var chev = [[-0.055, -0.03], [0, 0.025], [0.055, -0.03], [0.055, 0.005], [0, 0.06], [-0.055, 0.005]];
    return function (move, hand, dir, gold) {
      var g = new T.Group(), c = kit.HAND[hand] || kit.HAND.A, R = move === 'lunge' ? 0.25 : 0.205;
      g.add(new T.Mesh(sc.tor(R, gold ? 0.021 : 0.0135, 0, 56), lit(c)));
      if (gold) g.add(new T.Mesh(sc.tor(R - 0.045, 0.011, 0, 48), lit(gold === 'grey' ? '#8f969e' : '#ffcf3a', gold === 'grey' ? 1 : 2)));
      if (dir) {
        var rz = { up: 0, down: Math.PI, right: -Math.PI / 2, left: Math.PI / 2 }[dir], a = new T.Group();
        [0, 0.07].forEach(function (y) { var m = new T.Mesh(sc.plate(chev, 0.014, 0.005), lit('#fffaf0', 1.4)); m.position.y = -R - 0.13 + y; a.add(m); }); a.rotation.z = rz; a.position.z = 0.05; g.add(a);
      }
      if (hand === 'L' || hand === 'R') { var l = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), letter(hand, c)), s = hand === 'L' ? -1 : 1; l.position.set(s * R * 0.72, R * 0.72, 0.03); g.add(l); }
      return g;
    };
  };
  SP.CageModel = function (T) {
    var sc = SP.Sculpt(T);
    return function () {
      var b = sc.pile(); [-0.3, 0.27].forEach(function (y) { b.add(sc.lathe([[0, 0], [0.3, 0], [0.325, 0.014], [0.325, 0.036], [0.3, 0.05], [0, 0.05]], 36), ['#8a5a30', '#5f3c1e'], [0, y, 0]); b.add(sc.tor(0.322, 0.012, 0, 40), '#d9b25a', [0, y + 0.025, 0], [Math.PI / 2, 0, 0], null, { k: 'x' }); });
      for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; b.add(sc.cyl(0.011, 0.011, 0.56, 10), '#a9b0b8', [Math.cos(a) * 0.285, 0, Math.sin(a) * 0.285], null, null, { k: 'x' }); }
      b.add(sc.lathe([[0.34, 0], [0.3, 0.07], [0.16, 0.16], [0.05, 0.22], [0, 0.23]], 32), '#d8302a', [0, 0.32, 0], null, null, { k: 'g' }); b.add(sc.tor(0.045, 0.011, 0, 20), '#d9b25a', [0, 0.59, 0], null, null, { k: 'x' });
      b.add(sc.box(0.09, 0.1, 0.04, 0.015), '#d9b25a', [0, 0, 0.3], null, null, { k: 'x' }); b.add(sc.sph(0.014, 10, 8), '#2b1d12', [0, 0.005, 0.322]);
      var g = new T.Group(); b.meshes().forEach(function (m) { g.add(m); }); return g;
    };
  };

  /* ================================================================ trees and bushes for SP.World (rounded, painted from light to dark) */
  SP.softProps = function (T, P) {
    var sc = SP.Sculpt(T);
    function leaf(list, c) { var b = sc.pile(); list.forEach(function (p, i) { b.add(sc.crust(sc.sph(p[3], 16, 12), p[3] * 0.14, 2.4 / p[3], i), c, [p[0], p[1], p[2]], null, [1, 0.88, 1]); }); return b.geos().m; }
    function tiers(list, c) { var b = sc.pile(); list.forEach(function (p, i) { b.add(sc.crust(sc.lathe([[0, p[2]], [p[1] * 0.42, p[2] * 0.5], [p[1], 0.05], [p[1] * 0.94, -0.06], [p[1] * 0.3, 0.02]].reverse(), 16), 0.07, 3, i), c[i] || c[0], [0, p[0], 0]); }); return b.geos().m; }
    var V = { vertexColors: true, flatShading: false }, trunk = function (c, h, r) { var b = sc.pile(); b.add(sc.crust(sc.lathe([[r * 1.7, 0], [r, h * 0.25], [r * 0.8, h]], 10), 0.03, 4), c); return b.geos().m; };
    P.tree = [[trunk(['#8a6038', '#5c3c20'], 1.5, 0.15), '#ffffff', 0, V], [leaf([[0, 2.1, 0, 0.85], [0.62, 1.75, 0.1, 0.58], [-0.6, 1.8, -0.1, 0.6], [0.05, 2.75, 0, 0.6], [0.1, 1.8, 0.6, 0.55], [-0.1, 1.85, -0.6, 0.55]], ['#7cc04a', '#3f8a35']), '#ffffff', 0, V]];
    P.bush = [[leaf([[0, 0.3, 0, 0.5], [0.45, 0.22, 0.1, 0.36], [-0.42, 0.24, 0, 0.38], [0.05, 0.25, 0.42, 0.34]], ['#84c455', '#47903c']), '#ffffff', 0, V]];
    P.pine = [[trunk(['#7a5230', '#4c321c'], 1, 0.12), '#ffffff', 0, V], [tiers([[0.7, 1.0, 1.5], [1.5, 0.78, 1.3], [2.3, 0.52, 1.2]], [['#3f8a5a', '#256044'], ['#4b9a66', '#2f6d4a'], ['#f4fbff', '#9ccbb5']]), '#ffffff', 0, V]];
    P.snowpine = [[P.pine[0][0], '#ffffff', 0, V], [tiers([[0.7, 1.0, 1.5], [1.5, 0.78, 1.3], [2.3, 0.52, 1.2]], [['#f6fbff', '#a9cddd'], ['#ffffff', '#bcdbe8'], ['#ffffff', '#d4e9f2']]), '#ffffff', 0, V]];
    P.candytree = [[trunk(['#fff0f6', '#f0c4da'], 1.5, 0.07), '#ffffff', 0, V], [leaf([[0, 2.15, 0, 0.72], [0.5, 1.9, 0, 0.5], [-0.48, 1.95, 0.1, 0.52], [0, 2.7, 0, 0.5]], ['#ffc2df', '#f48cbe']), '#ffffff', 0, V]];
    P.gloomtree = [[trunk(['#3a2e46', '#1d1726'], 2.4, 0.16), '#ffffff', 0, V], [tiers([[1.5, 1.1, 1.7], [2.5, 0.8, 1.6]], [['#54447a', '#2c2344'], ['#64528e', '#352a52']]), '#ffffff', 0, V]];
    P.hill = [[sc.crust(sc.sph(7, 32, 18), 0.5, 0.35), '#79ab55', -2.5, { flatShading: false }]];
    P.mound = [[sc.crust(sc.sph(1.4, 18, 12), 0.1, 1.5), '#f4fbff', -0.6, { flatShading: false }]];
    P.dune = [[sc.crust(sc.sph(5, 28, 16), 0.35, 0.5), '#e9d5a4', -3.2, { flatShading: false }]];
    function peak(rock, snow, h) {
      var b = sc.pile(), up = [], lo = [], i; for (i = 0; i <= 8; i++) { var t = i / 8; lo.push([12.5 * Math.pow(1 - t * 0.62, 1.25), t * h * 0.62]); up.push([12.5 * Math.pow(0.38 * (1 - t), 1.25) + (t < 1 ? 0.25 : 0), h * (0.62 + 0.38 * t)]); }
      b.add(sc.crust(sc.lathe(lo, 30), 1.5, 0.16), rock); b.add(sc.crust(sc.lathe(up, 30), 1.5, 0.16), snow); return b.geos().m;
    }
    P.mountain = [[peak(['#8b97a6', '#5f6b7a'], ['#a9b4c0', '#7d8a99'], 24), '#ffffff', -0.6, V]]; P.snowmount = [[peak(['#b5cadb', '#7f9ab0'], ['#ffffff', '#dcebf5'], 24), '#ffffff', -0.6, V]];
    P.cloud[0][0] = P.pinkcloud[0][0] = P.stormcloud[0][0] = leaf([[0, 0, 0, 2.4], [2.2, -0.3, 0, 1.6], [-2.1, -0.4, 0.3, 1.7], [0.7, 0.9, -0.2, 1.7], [-0.9, 0.6, 0.4, 1.5]], ['#ffffff', '#f2f4ff']);
    [P.cloud, P.pinkcloud, P.stormcloud].forEach(function (c) { c[0][3] = Object.assign({}, c[0][3], { transparent: false, opacity: 1, flatShading: false }); c[0][5] = [1.3, 0.75, 1]; });
    return P;
  };

  /* ================================================================ around the lane: grass, the crowd, splats, confetti */
  SP.Scenery = function (T, kit, land, tier) {
    var sc = SP.Sculpt(T), group = new T.Group(), rnd = SP.rng(SP.hash(land.key + '#scene')), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), one = new T.Vector3();
    var U = { time: { value: 0 }, cheer: { value: 0 }, fill: { value: 0 }, beat: { value: 0 } };
    /* grass that bends in the wind (one draw call); the colour of the land, darker at the root */
    var GR = { meadow: [2600, '#8cc458', '#d8e070', 0.34], storm: [2000, '#a6b06a', '#d9d69a', 0.5], bog: [1300, '#6f7a3a', '#b6c25a', 0.42], salt: [700, '#b5b070', '#e6dca0', 0.36], sugar: [1100, '#f3b4d4', '#fff0f8', 0.26], gloom: [1300, '#3a3358', '#7f6fb8', 0.34], frost: [500, '#a9cfe0', '#ffffff', 0.24] }[land.props];
    if (GR) {
      var n = Math.round(GR[0] * (tier === 'high' ? 1 : 0.5)), bl = new T.BufferGeometry();
      bl.setAttribute('position', new T.Float32BufferAttribute([-0.028, 0, 0, 0.028, 0, 0, -0.017, 0.55, 0, 0.017, 0.55, 0, 0, 1, 0], 3)); bl.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
      bl.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      var gm = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: T.DoubleSide });
      gm.onBeforeCompile = function (s) {
        s.uniforms.spTime = U.time; s.uniforms.cA = { value: new T.Color(GR[1]).multiplyScalar(0.62) }; s.uniforms.cB = { value: new T.Color(GR[2]) };
        s.vertexShader = 'uniform float spTime; varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vH = position.y; { vec3 w = instanceMatrix[3].xyz; float g = sin(spTime * 1.6 + w.x * 0.35 + w.z * 0.22) * 0.5 + sin(spTime * 3.1 + w.x * 1.7) * 0.18; transformed.x += g * vH * vH * 0.5; transformed.z += g * vH * vH * 0.22; }');
        s.fragmentShader = 'uniform vec3 cA, cB; varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(cA, cB, vH);');
      };
      var grass = new T.InstancedMesh(bl, gm, n);
      for (var i = 0; i < n; i++) {
        var far = Math.pow(rnd(), 1.5) * 26, side = rnd() < 0.5 ? -1 : 1, x = side * (1.55 + far * (0.25 + rnd() * 0.75)), z = 3 - rnd() * 34, h = GR[3] * (0.5 + rnd() * 0.9);
        m4.compose(v.set(x, 0, z), q.setFromEuler(e.set((rnd() - 0.5) * 0.4, rnd() * PI, (rnd() - 0.5) * 0.4)), one.set(1 + rnd() * 0.6, h, 1)); grass.setMatrixAt(i, m4);
      }
      grass.receiveShadow = tier === 'high'; grass.frustumCulled = false; group.add(grass);
    }
    if (land.props === 'meadow' || land.props === 'sugar') {   // flowers
      var fb = sc.pile(); fb.add(sc.cyl(0.008, 0.01, 0.26, 5), '#4f9a35', [0, 0.13, 0]);
      for (var p = 0; p < 6; p++) fb.add(sc.sph(0.032, 8, 6), '#ffffff', [Math.cos(p * 1.047) * 0.042, 0.27, Math.sin(p * 1.047) * 0.042], null, [1, 0.4, 1], { flat: 1 });
      fb.add(sc.sph(0.025, 8, 6), '#ffc42e', [0, 0.28, 0], null, [1, 0.7, 1], { flat: 1 });
      var fl = new T.InstancedMesh(fb.geos().m, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 110), fc = new T.Color();
      for (var f = 0; f < 110; f++) { var sx = rnd() < 0.5 ? -1 : 1; m4.compose(v.set(sx * (1.7 + rnd() * 7), 0, 2 - rnd() * 22), q.setFromEuler(e.set(0, rnd() * 6, 0)), one.setScalar(0.8 + rnd() * 0.7)); fl.setMatrixAt(f, m4); fl.setColorAt(f, fc.set(['#ffffff', '#ffd9ec', '#ffe98a', '#d9c8ff'][f % 4])); }
      group.add(fl);
    }
    /* the crowd: real food, back on the field. They come out as the battle turns your way and jump with your streak */
    var FAN = {
      carrot: function (b) { b.add(sc.crust(sc.lathe([[0, 0], [0.09, 0.05], [0.17, 0.34], [0.18, 0.5], [0.1, 0.6], [0, 0.62]], 16), 0.01, 12), ['#ff9a3c', '#ea7420'], [0, 0.04, 0]); for (var i = 0; i < 5; i++) b.add(sc.sph(0.05, 8, 6), ['#6fc04a', '#3f8a35'], [Math.cos(i * 1.26) * 0.06, 0.78, Math.sin(i * 1.26) * 0.06], [Math.sin(i * 1.26) * 0.3, 0, -Math.cos(i * 1.26) * 0.3], [0.6, 2.9, 0.6]); return [0.46, 0.155]; },
      tomato: function (b) { b.add(sc.sph(0.25, 22, 16), '#e63c2c', [0, 0.26, 0], null, [1.1, 0.92, 1.05], { k: 'm' }); for (var i = 0; i < 5; i++) b.add(sc.cone(0.045, 0.16, 6), '#4f9a35', [Math.cos(i * 1.26) * 0.08, 0.49, Math.sin(i * 1.26) * 0.08], [Math.sin(i * 1.26) * 1.2, 0, -Math.cos(i * 1.26) * 1.2]); return [0.32, 0.24]; },
      broccoli: function (b) { b.add(sc.lathe([[0, 0], [0.1, 0], [0.09, 0.2], [0.13, 0.4], [0, 0.42]], 12), ['#b5d98a', '#8fbf60']); [[0, 0.58, 0, 0.19], [0.17, 0.49, 0, 0.15], [-0.17, 0.5, 0.02, 0.15], [0.03, 0.5, 0.14, 0.12], [0, 0.5, -0.15, 0.15]].forEach(function (p, i) { b.add(sc.crust(sc.sph(p[3], 14, 10), 0.025, 15, i), ['#5aa845', '#2f7a34'], [p[0], p[1], p[2]]); }); return [0.3, 0.1]; },
      corn: function (b) { b.add(sc.crust(sc.cap(0.13, 0.36, 18), 0.014, 34), ['#ffdf55', '#f2b92a'], [0, 0.36, 0]); [-1, 1].forEach(function (s) { b.add(sc.sph(0.13, 12, 10), ['#8fcf5a', '#5a9b3c'], [s * 0.11, 0.24, -0.02], [0, 0, s * -0.28], [0.5, 2.0, 0.8]); }); return [0.46, 0.115]; },
      aubergine: function (b) { b.add(sc.lathe([[0, 0], [0.15, 0.03], [0.21, 0.18], [0.16, 0.4], [0.1, 0.54], [0, 0.58]], 18), ['#6b3fa0', '#45246e'], null, null, null); b.add(sc.cone(0.12, 0.12, 6), '#4f9a35', [0, 0.58, 0]); return [0.3, 0.17]; }
    };
    var spots = [], rows = tier === 'high' ? 46 : 30;
    for (var c = 0; c < rows; c++) { var sd = c % 2 ? 1 : -1, zz = -2.6 - (c >> 1) * 0.62 - rnd() * 0.3; spots.push([sd * (2.35 + rnd() * 1.5 + Math.max(0, -zz - 6) * 0.05), zz, 0.85 + rnd() * 0.5, sd]); }
    Object.keys(FAN).forEach(function (k, ki, all) {
      var mine = spots.filter(function (s, i) { return i % all.length === ki; }); if (!mine.length) return;
      var b = sc.pile(), fc2 = FAN[k](b), w = fc2[1] * 0.42;
      [-1, 1].forEach(function (s) { b.add(sc.sph(0.04, 10, 8), '#ffffff', [s * w, fc2[0], fc2[1]], null, [1, 1.1, 0.5], { flat: 1 }); b.add(sc.sph(0.021, 8, 6), '#17100a', [s * w, fc2[0] + 0.004, fc2[1] + 0.02], null, [1, 1.1, 0.5], { flat: 1 }); b.add(sc.cap(0.02, 0.16, 6), '#3a2a1e', [s * (fc2[1] + 0.06), fc2[0] + 0.02, 0.02], [0, 0, s * -0.7]); });
      b.add(sc.sph(0.04, 12, 8), '#5a1a14', [0, fc2[0] - 0.085, fc2[1] + 0.004], null, [1.2, 0.75, 0.4]);
      var geo = b.geos().m, im = new T.InstancedMesh(geo, sc.mat('m', { sway: U, own: land.key }), mine.length), seed = new Float32Array(mine.length);
      mine.forEach(function (s, i) { m4.compose(v.set(s[0], 0, s[1]), q.setFromEuler(e.set(0, s[3] > 0 ? -0.9 : 0.9, 0)), one.setScalar(s[2])); im.setMatrixAt(i, m4); seed[i] = 0.06 + 0.9 * ((i * all.length + ki) % spots.length) / spots.length; });
      geo.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 1)); im.castShadow = false; im.frustumCulled = false; group.add(im);
    });
    /* splats: what is left of them on the path. 26 at most, the oldest goes first */
    var SN = 26, sg = new T.CircleGeometry(1, 22), sp0 = sg.attributes.position; for (var s1 = 1; s1 < sp0.count; s1++) { var r1 = 0.66 + 0.34 * Math.abs(Math.sin(s1 * 2.7)); sp0.setXY(s1, sp0.getX(s1) * r1, sp0.getY(s1) * r1); } sp0.setXY(sp0.count - 1, sp0.getX(1), sp0.getY(1));
    var splat = new T.InstancedMesh(sg, new T.MeshStandardMaterial({ roughness: 0.14, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), SN), sAt = 0, sCol = new T.Color(), sLife = new Float32Array(SN), sP = [];
    for (var s2 = 0; s2 < SN; s2++) { sP.push([0, 0, 1, 0]); m4.makeScale(0, 0, 0); splat.setMatrixAt(s2, m4); splat.setColorAt(s2, sCol); } splat.receiveShadow = true; splat.frustumCulled = false; group.add(splat);
    /* confetti for the big moments */
    var CN = 240, conf = new T.InstancedMesh(new T.PlaneGeometry(0.035, 0.055), new T.MeshBasicMaterial({ side: T.DoubleSide }), CN), cP = []; conf.frustumCulled = false; conf.visible = false;
    for (var ci = 0; ci < CN; ci++) { cP.push({ p: new T.Vector3(), v: new T.Vector3(), l: 0, r: rnd() * 9 }); conf.setMatrixAt(ci, m4.makeScale(0, 0, 0)); conf.setColorAt(ci, sCol.set(['#e2483a', '#ffd36a', '#4fb35f', '#5ab4ff', '#fffaf0', '#f77fb4'][ci % 6])); } group.add(conf);
    var want = 0, cheer = 0, time = 0;
    return {
      group: group,
      fill: function (f, now) { want = f; if (now) U.fill.value = f; },
      cheer: function (k) { cheer = Math.max(cheer, k); },
      beat: function (b) { U.beat.value = b; },
      splat: function (x, z, color, size) { var i = sAt; sAt = (sAt + 1) % SN; sLife[i] = 1; sP[i] = [x, z, size || 0.22, Math.random() * 6]; splat.setColorAt(i, sCol.set(color)); splat.instanceColor.needsUpdate = true; },
      confetti: function (x, y, z) { conf.visible = true; cP.forEach(function (o) { o.p.set(x + (Math.random() - 0.5) * 2.4, y + Math.random() * 0.6, z + (Math.random() - 0.5)); o.v.set((Math.random() - 0.5) * 3.4, 2.4 + Math.random() * 3.2, (Math.random() - 0.2) * 2.2); o.l = 2.6 + Math.random() * 1.6; }); },
      xr: function (on) { group.children.forEach(function (o) { if (o.isInstancedMesh && o !== splat && o !== conf) { if (!o.userData.n) o.userData.n = o.count; o.count = on ? Math.ceil(o.userData.n * 0.45) : o.userData.n; } }); },
      ar: function (on) { group.visible = !on; },
      update: function (dt) {
        time += dt; U.time.value = time; U.fill.value += (want - U.fill.value) * Math.min(1, dt * 1.4); cheer = Math.max(0, cheer - dt * 0.45); U.cheer.value += (Math.min(1, cheer) - U.cheer.value) * Math.min(1, dt * 6);
        var ch = false;
        for (var i = 0; i < SN; i++) { if (sLife[i] <= 0) continue; ch = true; sLife[i] -= dt * 0.055; var o = sP[i], k = o[2] * Math.min(1, (1 - sLife[i]) * 90 + 0.3) * Math.min(1, sLife[i] * 4); m4.compose(v.set(o[0], 0.014 + i * 0.0003, o[1]), q.setFromEuler(e.set(-PI / 2, 0, o[3])), one.set(Math.max(0.0001, k), Math.max(0.0001, k), 1)); splat.setMatrixAt(i, m4); }
        if (ch) splat.instanceMatrix.needsUpdate = true;
        if (conf.visible) { var live = false; cP.forEach(function (o, i) { if (o.l <= 0) { conf.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; } live = true; o.l -= dt; o.v.y = Math.max(-0.75, o.v.y - 5 * dt); o.v.x *= 1 - dt; o.v.z *= 1 - dt; o.p.addScaledVector(o.v, dt); o.r += dt * 7; m4.compose(o.p, q.setFromEuler(e.set(o.r, o.r * 0.7, o.r * 0.3)), one.setScalar(Math.min(1, o.l * 2))); conf.setMatrixAt(i, m4); }); conf.instanceMatrix.needsUpdate = true; conf.visible = live; }
      },
      dispose: function () { group.children.forEach(function (o) { if (o.material && o.material.dispose && !o.material.userData.u) o.material.dispose(); }); }
    };
  };

  /* ================================================================ the corner crew: Pickles left, Sir Broccolot right, on their stools */
  SP.CornerCrew = function (T, kit) {
    var sc = SP.Sculpt(T), group = new T.Group(), list = {};
    function make(key, x, build) {
      var g = new T.Group(), body = new T.Group(), b = sc.pile(), s = sc.pile();
      s.add(sc.cyl(0.19, 0.16, 0.05, 20), ['#b07a42', '#8a5a2b'], [0, 0.42, 0]); [0, 1, 2].forEach(function (i) { s.add(sc.cyl(0.02, 0.026, 0.42, 8), '#7a4e26', [Math.cos(i * 2.1) * 0.11, 0.21, Math.sin(i * 2.1) * 0.11]); });
      s.meshes().forEach(function (m) { g.add(m); }); var f = build(b); b.meshes({ limb: true }).forEach(function (m) { body.add(m); });
      var pu = sc.pile(); [-1, 1].forEach(function (i) { pu.add(sc.sph(f.r, 12, 9), '#17100a', [i * f.sp, f.y, f.z], null, [1, 1.1, 0.5], { k: 'g', flat: 1 }); pu.add(sc.sph(f.r * 0.3, 8, 6), '#ffffff', [i * f.sp - f.r * 0.3, f.y + f.r * 0.4, f.z + f.r * 0.42], null, null, { k: 'g', flat: 1 }); });
      var eyes = pu.meshes()[0]; eyes.castShadow = false; body.add(eyes); body.position.y = 0.445; g.add(body); g.position.set(x, 0, -2.15); g.rotation.y = x < 0 ? 0.75 : -0.75; group.add(g);
      list[key] = { g: g, body: body, eyes: eyes, v: 0, y: 0, talk: 0, ph: x };
    }
    make('pickles', -1.95, function (b) {
      b.at([0, 0.26, 0], null, 2.1, function () {
        b.add(sc.crust(sc.cap(0.062, 0.12, 20), 0.006, 26), ['#7fae3c', '#4f7d25'], [0, 0, 0], null, null, { k: 'g' });
        for (var i = 0; i < 16; i++) b.add(sc.sph(0.0085, 8, 6), '#9cc458', [Math.cos(i * 2.4) * 0.06, -0.075 + i * 0.01, Math.sin(i * 2.4) * 0.06], null, null, { k: 'g', quiet: 1 });
        sc.limbs(b, [0.062, -0.005], [0.026, -0.1], 1.1, '#5f8f2e', '#fffaf0');
      });
      var f; b.at([0, 0.26, 0], null, 2.1, function () { f = sc.face(b, 0.035, 0.054, 0.028, 0.024, { worried: true, my: 2 }); }); return { y: 0.26 + f.y * 2.1, z: f.z * 2.1, sp: f.sp * 2.1, r: f.r * 2.1 };
    });
    make('brocco', 1.95, function (b) {
      var f; b.at([0, 0.26, 0], null, 2.1, function () {
        b.add(sc.lathe([[0, -0.1], [0.05, -0.1], [0.047, 0], [0.06, 0.06], [0, 0.07]], 18), ['#b9dc8e', '#93c166']);
        b.add(sc.lathe([[0.056, -0.085], [0.066, -0.06], [0.064, -0.012], [0.05, 0.0]], 22), '#cfd8e0', null, null, null, { k: 'x' }); b.add(sc.tor(0.059, 0.007, 0, 24), '#8a5a2b', [0, -0.078, 0], [PI / 2, 0, 0]);
        [[0, 0.12, 0, 0.062], [0.055, 0.1, 0, 0.046], [-0.055, 0.1, 0.005, 0.047], [0.02, 0.1, -0.045, 0.05], [-0.02, 0.15, 0.005, 0.045], [0.03, 0.145, 0.012, 0.04]].forEach(function (p, i) { b.add(sc.crust(sc.sph(p[3], 16, 12), 0.008, 48, i), ['#57a743', '#2c7432'], [p[0], p[1], p[2]]); });
        b.add(sc.tube([[0, 0.175, -0.01], [0.01, 0.23, -0.03], [0.02, 0.24, -0.075]], 0.014, 14, 8), '#d8342a'); sc.limbs(b, [0.062, -0.02], [0.026, -0.095], 1.1, '#aeb9c4', '#d23a2a');
        b.add(sc.box(0.012, 0.13, 0.005, 0.002, 1), '#e6ecf2', [0.125, 0.035, 0.085], null, null, { k: 'x', quiet: 1 }); b.add(sc.box(0.045, 0.01, 0.014, 0.003, 1), '#ffd36a', [0.125, -0.03, 0.085], null, null, { k: 'x', quiet: 1 });
        f = sc.face(b, 0.038, 0.05, 0.027, 0.023, { my: 1.9, brow: '#2f5a22' });
      }); return { y: 0.26 + f.y * 2.1, z: f.z * 2.1, sp: f.sp * 2.1, r: f.r * 2.1 };
    });
    var time = 0;
    return {
      group: group, who: function (k) { return list[k]; },
      jump: function (k) { Object.keys(list).forEach(function (n) { if (!k || k === n) { var c = list[n]; if (c.y < 0.02) c.v = 2.1 + Math.random() * 0.6; } }); },
      talk: function (k, secs) { if (list[k]) { list[k].talk = secs || 2; if (list[k].y < 0.02) list[k].v = 1.3; } },
      update: function (dt, beat) {
        time += dt;
        Object.keys(list).forEach(function (n) {
          var c = list[n]; c.v -= 9 * dt; c.y = Math.max(0, c.y + c.v * dt); if (c.y === 0 && c.v < 0) c.v = 0; c.talk = Math.max(0, c.talk - dt);
          var b = Math.abs(Math.sin(beat * PI)), k = c.talk > 0 ? Math.sin(time * 17) * 0.045 : 0, sq = c.y > 0 ? 0.06 : -0.05 * (1 - b) + k;
          c.body.position.y = 0.445 + c.y; c.body.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5); c.body.rotation.z = Math.sin(beat * PI * 0.5 + c.ph) * 0.07; c.body.rotation.y = Math.sin(time * 0.6 + c.ph) * 0.18; c.eyes.position.x = Math.sin(time * 0.9 + c.ph) * 0.007;
        });
      }
    };
  };
})();
