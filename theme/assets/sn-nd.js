/* sn-nd.js: the 3D parts of the pages (2026-12-26), all with the game's own models and three.js (SP.three, SP.Kit), drawn through ND.stage:
     SP.heroStage(el)              the first screen: a burger you can punch and snacks flying past
     SP.figStage(el, {kind})       a figure that shows a move slowly (Pages/Move, Pages/Combos): play, view, speed, scrub
     SP.mapStage(el, data)         the realm as a landscape of ten lands with your progress (Components/LandMap); set(data) updates it
   Each element holds its still version (.nd-still); without WebGL that stays. Reduced motion: one frame, changed only by the player. */
(function () {
  'use strict';
  var SP = window.SP;
  function staged(el, opt, later) {   // our own three.js first, so ND.stage never looks for a second copy
    var h = { stage: null, dead: false, redraw: function () { if (h.stage) h.stage.redraw(); }, dispose: function () { h.dead = true; if (h.stage) h.stage.dispose(); } };
    SP.three().then(function () { if (!h.dead && el.isConnected && window.ND) { h.stage = ND.stage(el, opt); if (later) later(h); } }, function (e) { console.warn('3D is off:', e.message); });
    return h;
  }

  /* ================================================================ the first screen */
  SP.heroStage = function (el) {
    var api = { punch: function () {}, count: 0 }, audio = null, h;
    var root = el.closest('[data-hero]') || el;
    function sound(power) {
      try { if (!audio) { audio = new SP.Audio(); } audio.init(); audio.volumes(0, 0.7); audio.hit(power, false); } catch (e) {}
    }
    h = staged(el, {
      fov: 40, camera: [0, 1.6, 3.9], look: [0, 1.0, -1],
      build: function (ctx) {
        var T = ctx.THREE, R = ctx.renderer, S = ctx.scene, cam = ctx.camera, kit = SP.Kit(T), cv = R.domElement, calm = ctx.still;
        SP.tone(T, R); R.shadowMap.enabled = !ctx.small; R.shadowMap.type = T.PCFShadowMap;
        var world = SP.World(T, kit, SP.land('meadow'), { renderer: R, tier: 'med' });
        world.group.children.forEach(function (m) { if (m.renderOrder === 2 || (m.geometry && m.geometry.type === 'RingGeometry')) m.visible = false; });   // no mist and no ring: the scene stays clear
        S.add(world.group); S.environment = world.env; var face = new T.DirectionalLight('#fff4e0', 2.2); face.position.set(1.5, 2.6, 5); S.add(face); R.toneMappingExposure = world.look.exp; S.fog = new T.FogExp2(SP.land('meadow').fog, 0.008);
        // the burger, on a stump
        var stump = new T.Group(); S.add(stump);
        kit.add(stump, kit.G.cyl(0.42, 0.54, 0.72, 11), '#7a5230', [0, 0.36, -0.7]); kit.add(stump, kit.G.cyl(0.41, 0.41, 0.03, 11), '#d9b98a', [0, 0.73, -0.7]);
        var big = kit.food('burger', true); big.scale.setScalar(3); S.add(big);
        var BIG = 3, HOME = new T.Vector3(0, 1.1, -0.7), off = new T.Vector3(), vel = new T.Vector3(), sq = 0, sqv = 0, spin = 0, spinV = 0;
        // the others fly past in arcs, each at its own time
        var kinds = ['fries', 'donut', 'nugget', 'fries', 'shake', 'onionring'], fly = kinds.slice(0, ctx.small ? 4 : 6).map(function (k, i) {
          var f = kit.food(k); f.scale.setScalar(1.75); S.add(f); f.userData.i = i;
          var o = { obj: f, k: k, t: i / 6, side: i % 2 ? 1 : -1, hit: 0, v: new T.Vector3(), i: i }; f.userData.o = o; return o;
        });
        var gloves = ['L', 'R'].map(function (hd, i) { var g = kit.glove(kit.HAND[hd], '#d23a2a'); g.scale.setScalar(1.5); S.add(g); return { m: g, rest: new T.Vector3(i ? 0.75 : -0.75, 0.62, 2.0), a: 0, to: new T.Vector3() }; });
        // crumbs
        var N = 90, mesh = new T.InstancedMesh(kit.G.ico(0.03, 0), new T.MeshStandardMaterial({ roughness: 0.7 }), N), P = [], m4 = new T.Matrix4(), col = new T.Color(), nx = 0;
        for (var n = 0; n < N; n++) { P.push({ life: 0, p: new T.Vector3(), v: new T.Vector3() }); m4.makeScale(0, 0, 0); mesh.setMatrixAt(n, m4); mesh.setColorAt(n, col.set('#fff')); }
        mesh.frustumCulled = false; S.add(mesh);
        function crumbs(at, colors, dir, c) {
          for (var i = 0; i < c; i++) { var q = P[nx]; q.life = 0.7 + Math.random() * 0.5; q.p.copy(at); q.v.set((Math.random() - 0.5) * 3 + dir.x * 2, 1 + Math.random() * 2.6, (Math.random() - 0.5) * 3 + dir.z * 1.5); mesh.setColorAt(nx, col.set(colors[i % colors.length])); nx = (nx + 1) % N; }
          mesh.instanceColor.needsUpdate = true;
        }
        var v = new T.Vector3(), ray = new T.Raycaster(), lastHit = 0, hand = 0;
        function word(at, text) {
          v.copy(at).project(cam);
          var s = document.createElement('span'); s.className = 'sn-pow'; s.textContent = text; s.setAttribute('aria-hidden', 'true');
          s.style.left = (v.x + 1) / 2 * el.clientWidth + 'px'; s.style.top = (1 - v.y) / 2 * el.clientHeight + 'px';
          el.appendChild(s); setTimeout(function () { s.remove(); }, 700);
        }
        function count() { api.count++; var c = root.querySelector('[data-hero-n]'); if (c) c.textContent = api.count + (api.count === 1 ? ' punch landed' : ' punches landed'); }
        /* side -1 left, 1 right; dir = where the punch goes; o = a flying snack or null for the burger */
        function hit(side, dir, o) {
          var now = performance.now(); if (now - lastHit < 90) return; lastHit = now;
          var at = o ? o.obj.position.clone() : big.position.clone().add(v.set(side * 0.35, 0.05, 0.5)), g = gloves[side < 0 ? 0 : 1];
          g.a = 1; g.to.copy(at); count(); sound(o ? 0.5 : 0.9);
          if (o) { o.hit = 1; o.v.set(dir.x * 5 + side * -1, 3 + Math.random() * 1.5, -5); crumbs(at, o.obj.userData.colors, dir, 14); word(at, 'POP!'); }
          else {
            vel.x += dir.x * 3.4; vel.y += 0.9 + Math.max(0, dir.y) * 2.4; vel.z -= 3; sqv -= 5.5; spinV += dir.x * 3.2;
            if (api.count % 8 === 0) spinV += 13 * (dir.x < 0 ? -1 : 1);
            crumbs(at, ['#e0a458', '#fff6dc', '#6fbf4a', '#ffc93c'], dir, 18); word(at, api.count % 8 === 0 ? 'SMASH!' : ['HIT!', 'WHAM!', 'OOF!'][api.count % 3]);
          }
          if (calm) { sq = -0.22; big.rotation.z = dir.x * -0.18; frame(0, 0); h.redraw(); clearTimeout(hit.t); hit.t = setTimeout(function () { sq = 0; sqv = 0; vel.set(0, 0, 0); off.set(0, 0, 0); spin = 0; spinV = 0; big.rotation.z = 0; fly.forEach(function (x) { x.hit = 0; }); gloves.forEach(function (x) { x.a = 0; }); frame(0, 0); h.redraw(); }, 260); }
        }
        api.punch = function (side) { hit(side, v.set(-side * 0.8, 0.2, -1).clone(), null); };
        function target(e) {
          var b = cv.getBoundingClientRect();
          ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), cam);
          var x = ray.intersectObjects([big].concat(fly.filter(function (f) { return !f.hit; }).map(function (f) { return f.obj; })), true)[0];
          if (!x) { // a near miss on a flying snack still counts
            var best = null, bd = 60;
            fly.forEach(function (f) { if (f.hit) return; v.copy(f.obj.position).project(cam); var d = Math.hypot((v.x + 1) / 2 * b.width + b.left - e.clientX, (1 - v.y) / 2 * b.height + b.top - e.clientY); if (v.z < 1 && d < bd) { bd = d; best = f; } });
            return best ? { o: best } : null;
          }
          var p = x.object; while (p.parent && p.parent !== S) p = p.parent;
          return { o: p.userData.o || null, at: x.point };
        }
        var press = null;
        cv.addEventListener('pointerdown', function (e) {
          press = { x: e.clientX, y: e.clientY };
          var t = target(e), b = cv.getBoundingClientRect(), side = e.clientX - b.left < b.width / 2 ? -1 : 1;
          if (t) hit(side, new T.Vector3(t.at ? Math.max(-1, Math.min(1, -(t.at.x - big.position.x) * 1.6)) : -side * 0.5, 0.2, -1), t.o);
          else { gloves[side < 0 ? 0 : 1].a = 1; ray.ray.at(3, gloves[side < 0 ? 0 : 1].to); }
        });
        cv.addEventListener('pointermove', function (e) {   // drag through a snack: the swing decides which way it goes
          cv.style.cursor = e.pointerType === 'mouse' && target(e) ? 'pointer' : '';
          if (!press || !(e.buttons || e.pointerType === 'touch')) return;
          var dx = e.clientX - press.x, dy = e.clientY - press.y; if (Math.hypot(dx, dy) < 38) return;
          press = { x: e.clientX, y: e.clientY };
          var t = target(e); if (t) hit(dx > 0 ? -1 : 1, new T.Vector3(Math.max(-1, Math.min(1, dx / 60)), Math.max(-1, Math.min(1, -dy / 60)), -0.7), t.o);
        });
        function up() { press = null; }
        window.addEventListener('pointerup', up);
        function frame(t, dt) {
          world.update(dt, t);
          vel.addScaledVector(off, -34 * dt).multiplyScalar(Math.exp(-3.2 * dt)); off.addScaledVector(vel, dt); off.y = Math.max(-0.12, off.y);
          sqv += (-sq * 190 - sqv * 9) * dt; sq = Math.max(-0.4, Math.min(0.4, sq + sqv * dt)); spinV += (-Math.sin(spin) * 26 - spinV * 2.4) * dt; spin += spinV * dt;
          big.position.copy(HOME).add(off); big.position.y += Math.sin(t * 2) * 0.03;
          big.scale.set(BIG * (1 - sq * 0.5), BIG * (1 + sq), BIG * (1 - sq * 0.5)); big.rotation.y = spin + Math.sin(t * 0.7) * 0.18; if (!calm) big.rotation.z = -off.x * 0.35; big.rotation.x = off.z * 0.35;
          (big.userData.pupils || []).forEach(function (q, i) { q.position.x = q.userData.base.x + Math.sin(t * 1.3 + i) * 0.006; });
          fly.forEach(function (o) {
            var f = o.obj;
            if (o.hit) { o.v.y -= 9 * dt; f.position.addScaledVector(o.v, dt); f.rotation.x += dt * 9; f.rotation.z += dt * 7; o.hit += dt; if (o.hit > 2) { o.hit = 0; o.t = 0; o.side = -o.side; } return; }
            o.t += dt / (7 + o.i * 0.7); if (o.t > 1) { o.t = 0; }
            var k = calm ? 0.5 + o.i * 0.06 : o.t;
            f.position.set(o.side * (0.75 + o.i * 0.26 + k * 0.5) * (ctx.small ? 0.7 : 1), 1.1 + (o.i % 3) * 0.42 + Math.sin(k * Math.PI) * 0.55, -9 + k * 11.4);
            f.rotation.set(Math.sin(t * 2 + o.i) * 0.2, Math.sin(t + o.i) * 0.5, 0);
          });
          gloves.forEach(function (g, i) {
            if (!calm) g.a = Math.max(0, g.a - dt * 4.2);
            var a = Math.sin(Math.min(1, g.a) * Math.PI); if (calm) a = g.a;
            g.m.position.copy(g.rest); g.m.position.y += Math.sin(t * 2.4 + i) * 0.02; g.m.position.lerp(v.copy(g.to).setZ(g.to.z + 0.35), a);
            g.m.rotation.set(0.35 * (1 - a), (i ? 0.25 : -0.25) * (1 - a), 0);
          });
          var live = false;
          P.forEach(function (q, i) { if (q.life <= 0) return; live = true; q.life -= dt; q.v.y -= 7 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.03) { q.p.y = 0.03; q.v.multiplyScalar(0.4); q.v.y = Math.abs(q.v.y); } var s = Math.max(0, Math.min(1, q.life * 2)); m4.makeScale(s, s, s); m4.setPosition(q.p); mesh.setMatrixAt(i, m4); });
          if (live) mesh.instanceMatrix.needsUpdate = true;
        }
        frame(0, 0.016);
        return { frame: frame,
          resize: function (w, hh) { cam.fov = w / hh < 0.9 ? 50 : 40; if (w > 860) cam.setViewOffset(w, hh, -w * 0.2, 0, w, hh); else cam.clearViewOffset(); cam.updateProjectionMatrix(); },
          dispose: function () { window.removeEventListener('pointerup', up); world.dispose(); if (audio) audio.close(); } };
      }
    });
    function key(e) {
      if (!el.isConnected) return window.removeEventListener('keydown', key);
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '') || document.querySelector('.modal.in, .modal.show')) return;
      var side = { ArrowLeft: -1, f: -1, ArrowRight: 1, j: 1 }[e.key], r = el.getBoundingClientRect();
      if (!side || r.bottom < 80 || r.top > innerHeight - 80) return;
      e.preventDefault(); api.punch(side);
    }
    window.addEventListener('keydown', key);
    root.querySelectorAll('[data-hero-punch]').forEach(function (b) { b.addEventListener('click', function () { api.punch(b.getAttribute('data-hero-punch') === 'L' ? -1 : 1); }); });
    api.stage = h; el.__hero = api;
    return api;
  };

  /* ================================================================ a figure that shows a move */
  SP.figStage = function (el, o) {
    o = o || {};
    var st = { steps: [], beat: 1.9, x: 0, run: true, yaw: 0.35, aim: 0.35, seat: false, step: -2 }, fig = null, h, bun = o.kind === 'bun';
    function len() { return st.steps.length ? st.steps[st.steps.length - 1].b + 2 : 1; }
    function pose(x) {
      if (!fig || !st.steps.length) return;
      var i = SP.showCombo(fig, st.steps, x - 0.5);
      if (i !== st.step) { st.step = i; if (api.onstep) api.onstep(i); }
    }
    var api = {
      onstep: null, onx: null,
      play: function (steps) { st.steps = steps; st.x = 0; st.step = -2; pose(calm() ? steps[0].b + 0.5 : 0); h.redraw(); },
      speed: function (beat) { st.beat = beat; },
      view: function (v) { st.aim = v === 'side' ? 1.35 : 0.35; if (calm()) { st.yaw = st.aim; turn(); h.redraw(); } },
      run: function (on) { st.run = !!on; },
      running: function () { return st.run; },
      seat: function (on) { st.seat = !!on; if (fig) fig.seat(st.seat); h.redraw(); },
      scrub: function (k) { st.run = false; st.x = k * len(); pose(st.x); h.redraw(); },
      dispose: function () { h.dispose(); }
    };
    function calm() { return !window.ND || ND.calm(); }
    function turn() { if (fig) fig.group.rotation.y = st.yaw; }
    h = staged(el, {
      fov: 30, camera: bun ? [0, 1.5, 5.6] : [0, 1.35, 4.7], look: bun ? [0, 0.98, 0] : [0, 0.94, 0],
      build: function (ctx) {
        var T = ctx.THREE, kit = SP.Kit(T), S = ctx.scene;
        ctx.renderer.shadowMap.enabled = true;
        S.add(new T.HemisphereLight('#fff6e2', '#8a7a5c', 1.7));
        var d = new T.DirectionalLight('#fff1d2', 2.4); d.position.set(2.5, 5, 4); d.castShadow = true; d.shadow.mapSize.set(1024, 1024);
        d.shadow.camera.left = d.shadow.camera.bottom = -2.2; d.shadow.camera.right = d.shadow.camera.top = 2.2; S.add(d);
        var floor = new T.Mesh(new T.CircleGeometry(bun ? 1.05 : 0.8, 64), new T.MeshStandardMaterial({ color: '#a9c48a', roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
        fig = SP.Figure(T, kit, { kind: o.kind || 'brocco' }); fig.seat(st.seat); S.add(fig.group); turn();
        pose(ctx.still && st.steps.length ? st.steps[0].b + 0.5 : st.x);
        return { frame: function (t, dt) {
            fig.update(dt); st.yaw += (st.aim - st.yaw) * Math.min(1, dt * 5); turn();
            if (st.run && st.steps.length) { st.x += dt / st.beat; if (st.x > len()) st.x = 0; if (!ctx.still) pose(st.x); if (api.onx) api.onx(st.x / len()); }
          },
          resize: function (w, hh) { ctx.camera.fov = w / hh < 0.75 ? 38 : 30; ctx.camera.updateProjectionMatrix(); } };
      }
    });
    return api;
  };

  /* ================================================================ the realm: ten lands as one landscape */
  var PTS = [[90, 470], [230, 520], [380, 445], [520, 520], [660, 440], [810, 505], [895, 370], [740, 250], [540, 215], [320, 150]];   // the same places as Components/LandMap
  var AT = PTS.map(function (p) { return [p[0] / 1000 * 18 - 9, p[1] / 600 * 11 - 6.1]; });
  SP.mapStage = function (el, data) {
    var h, live = null, over = document.createElement('div'); over.className = 'sn-map-over';
    function label(L, i) {
      return '<button type="button" class="sn-mapbtn' + (L.open ? '' : ' locked') + (L.cur ? ' cur' : '') + (L.sel ? ' sel' : '') + '" data-land="' + UI.esc(L.key) + '" aria-pressed="' + !!L.sel + '" aria-label="' + UI.esc(L.label) + '">' +
        '<b><span aria-hidden="true">' + L.emoji + '</span><i>' + UI.esc(L.name) + '</i></b>' + (L.open ? '<small>★ ' + L.stars + '/15</small>' : '') + '</button>';
    }
    function labels() {
      var had = document.activeElement && over.contains(document.activeElement) ? document.activeElement.getAttribute('data-land') : null;
      over.innerHTML = data.map(label).join(''); if (live) live.place();
      if (had) { var b = over.querySelector('[data-land="' + had + '"]'); if (b) b.focus({ preventScroll: true }); }
    }
    h = staged(el, {
      fov: 30, camera: [0, 13.2, 14.6], look: [0, 0, 0.35],
      build: function (ctx) {
        var T = ctx.THREE, kit = SP.Kit(T), G = kit.G, S = ctx.scene, cam = ctx.camera, rnd = SP.rng(77), bg = ctx.color('--c-bg', '#f6ecd6'), night = bg.r + bg.g + bg.b < 0.6;
        ctx.renderer.shadowMap.enabled = !ctx.small;
        S.add(new T.HemisphereLight(night ? '#c3d0ee' : '#fff6e2', night ? '#4a4a5a' : '#8a7a5c', night ? 1.7 : 1.5));
        var sun = new T.DirectionalLight(night ? '#ffe2b8' : '#fff0d0', night ? 2.1 : 2.5); sun.position.set(-7, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
        var sc = sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 9; sc.bottom = -9; sc.far = 40; sun.shadow.normalBias = 0.04; S.add(sun);
        // the ground: every point takes the colour of the lands around it; the edge sinks into the sea
        var cols = data.map(function (L) { return new T.Color(L.ground); }), geo = new T.PlaneGeometry(21, 13, 84, 52); geo.rotateX(-Math.PI / 2);
        var pos = geo.attributes.position, c = new T.Color(), arr = new Float32Array(pos.count * 3), sand = new T.Color('#e3cf9b');
        function noise(x, z) { return Math.sin(x * 1.3 + z * 0.7) * 0.5 + Math.sin(x * 0.6 - z * 1.7 + 2) * 0.5; }
        function heightAt(x, z) {
          var ex = Math.abs(x) / 10.1, ez = Math.abs(z) / 6.1, e = Math.pow(Math.pow(ex, 4) + Math.pow(ez, 4), 0.25) + noise(x * 0.9, z * 0.9) * 0.05;
          var near = 9; AT.forEach(function (p) { near = Math.min(near, Math.hypot(p[0] - x, p[1] - z)); });
          var bump = (0.16 + noise(x * 1.7, z * 1.7) * 0.13) * Math.min(1, Math.max(0, near - 0.7));
          return e > 1 ? -1 : 0.05 + bump * Math.min(1, (1 - e) * 6) - Math.max(0, e - 0.93) * 6;
        }
        for (var i = 0; i < pos.count; i++) {
          var x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z), w = 0; c.setRGB(0, 0, 0); pos.setY(i, y);
          AT.forEach(function (p, k) { var q = 1 / Math.pow(0.35 + Math.hypot(p[0] - x, p[1] - z), 5); w += q; c.r += cols[k].r * q; c.g += cols[k].g * q; c.b += cols[k].b * q; });
          c.multiplyScalar(1 / w); if (y < 0.02) c.lerp(sand, 0.8);
          arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
        }
        geo.setAttribute('color', new T.BufferAttribute(arr, 3)); geo.computeVertexNormals();
        ctx.renderer.localClippingEnabled = true;   // nothing of the ground shows below the water, so the shore is one clean line
        var ground = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 0.1)] })); ground.receiveShadow = true; S.add(ground);
        // the sea fades into the page, so there is no hard edge and no box
        var sg = new T.CircleGeometry(1, 72, 0, 6.2832), fade = document.createElement('canvas').getContext('2d'); fade.canvas.width = fade.canvas.height = 128;
        var gr = fade.createRadialGradient(64, 64, 34, 64, 64, 63); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); fade.fillStyle = gr; fade.fillRect(0, 0, 128, 128);
        var sea = new T.Mesh(sg, new T.MeshBasicMaterial({ color: night ? '#2c5a72' : '#8cc3c6', transparent: true, alphaMap: new T.CanvasTexture(fade.canvas), depthWrite: false })); sea.rotation.x = -Math.PI / 2; sea.scale.set(14.2, 8.2, 1); sea.position.y = -0.1; S.add(sea);
        // props and road stones: gathered first, then one instanced mesh per shape and colour
        var bag = {}, m = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), O = { roughness: 0.8 };
        function put(g, color, x, y, z, s, ry, opt) { var k = g.uuid + color + (opt ? 'e' : ''); (bag[k] = bag[k] || { g: g, c: color, o: opt || O, l: [] }).l.push(m.compose(new T.Vector3(x, y, z), q.setFromEuler(eu.set(0, ry || 0, 0)), Array.isArray(s) ? new T.Vector3(s[0], s[1], s[2]) : new T.Vector3(s, s, s)).clone()); }
        var KIT = {
          meadow: function (x, z, s) { put(G.cyl(0.05, 0.07, 0.3, 5), '#7a5230', x, 0.15, z, s); put(G.ico(0.26, 0), '#5f9e45', x, 0.45 * s, z, s, x); },
          ember: function (x, z, s, i) { if (!i) { put(G.cone(0.75, 1.1, 8), '#5a3328', x, 0.5, z, 1); put(G.cyl(0.2, 0.26, 0.1, 8), '#ff6a1a', x, 0.97, z, 1, 0, { emissive: '#ff4a00', emissiveIntensity: 1.6 }); } else put(G.dod(0.2), '#6b3a2a', x, 0.1, z, s, i); },
          frost: function (x, z, s) { put(G.cone(0.24, 0.5, 6), '#e8f4fb', x, 0.32, z, s); put(G.cone(0.17, 0.4, 6), '#cfe6f2', x, 0.58 * s, z, s); },
          salt: function (x, z, s, i) { if (i % 3) put(G.sph(0.24, 8, 5), '#f4e4b8', x, 0.02, z, [s * 1.5, s * 0.6, s]); else { put(G.cyl(0.03, 0.05, 0.7, 5), '#a8743a', x, 0.35, z, s); put(G.cone(0.32, 0.14, 5), '#5f9e45', x, 0.72 * s, z, s); } },
          storm: function (x, z, s, i) { put(G.cone(0.2, i % 3 ? 0.5 : 1.0, 5), i % 2 ? '#5b5f78' : '#494d66', x, i % 3 ? 0.2 : 0.45, z, s, i); },
          cheddar: function (x, z, s, i) { put(G.cyl(0.3, 0.3, 0.22, 9), i % 2 ? '#f2b632' : '#e79a1c', x, 0.12, z, s, i); if (i % 3 === 0) put(G.cyl(0.2, 0.2, 0.18, 9), '#ffd257', x, 0.31 * s, z, s); },
          sugar: function (x, z, s, i) { put(G.cyl(0.025, 0.025, 0.45, 5), '#ffffff', x, 0.22, z, s); put(G.sph(0.17, 9, 7), ['#f48cb6', '#8fd8f0', '#ffd257'][i % 3], x, 0.5 * s, z, s); },
          bog: function (x, z, s, i) { put(G.cyl(0.05, 0.07, 0.24, 6), '#e6dcc0', x, 0.12, z, s); put(G.hemi(0.2), i % 2 ? '#7a5aa0' : '#9a4a5a', x, 0.22 * s, z, s); },
          gloom: function (x, z, s, i) { put(G.cyl(0.03, 0.07, 0.6, 5), '#2f2838', x, 0.3, z, s); put(G.cone(0.2, 0.5, 5), '#3f3550', x, 0.6 * s, z, s, i); },
          citadel: function (x, z, s, i) { var hh = i ? 0.55 : 1.1; put(G.cyl(0.17, 0.2, 1, 8), '#8a4a3a', x, hh / 2, z, [i ? 1 : 1.7, hh, i ? 1 : 1.7]); put(G.cone(0.26, 0.34, 8), '#d23a2a', x, hh + (i ? 0.16 : 0.26), z, i ? 1 : 1.7); }
        };
        data.forEach(function (L, k) {
          var p = AT[k], f = KIT[L.key] || KIT.meadow, n = ctx.small ? 6 : 10;
          for (var i = 0; i < n; i++) { var a = i ? i * 2.4 + rnd() * 0.5 : -1.2, r = i ? 0.85 + rnd() * 0.5 : 0.75; f(p[0] + Math.cos(a) * r * 1.1, p[1] - 0.12 + Math.sin(a) * r * 0.85, 0.75 + rnd() * 0.45, i); }
        });
        var curve = new T.CatmullRomCurve3(AT.map(function (p) { return new T.Vector3(p[0], 0.09, p[1]); }));
        curve.getSpacedPoints(ctx.small ? 70 : 110).forEach(function (p, i) { put(G.cyl(0.09, 0.1, 0.05, 6), '#f0dfb4', p.x, heightAt(p.x, p.z) + 0.02, p.z, 0.8 + (i % 3) * 0.15, i); });
        Object.keys(bag).forEach(function (k) { var b = bag[k], im = new T.InstancedMesh(b.g, kit.mat(b.c, b.o), b.l.length); b.l.forEach(function (mm, i) { im.setMatrixAt(i, mm); }); im.castShadow = im.receiveShadow = true; S.add(im); });
        // what changes with your progress: flags, clouds, your glove, the chosen ring
        var state = new T.Group(), clouds = [], glove = kit.glove('#d23a2a', '#d23a2a'); S.add(state); glove.scale.setScalar(3.1); glove.rotation.x = -Math.PI / 2; S.add(glove);
        var ring = new T.Mesh(new T.TorusGeometry(0.78, 0.05, 6, 40), kit.mat('#2f6d3a', { roughness: 0.5 })); ring.rotation.x = Math.PI / 2; S.add(ring);
        var cur = 0;
        function progress() {
          while (state.children.length) state.remove(state.children[0]);
          clouds = []; glove.visible = false; ring.visible = false;
          data.forEach(function (L, k) {
            var p = AT[k];
            if (!L.open) { var g = new T.Group(); [[0, 0, 0.42], [-0.45, -0.05, 0.3], [0.45, -0.03, 0.32], [0.1, 0.18, 0.3]].forEach(function (q) { kit.add(g, G.sph(q[2], 9, 7), '#f3f0ea', [q[0], q[1], 0.1 * q[0]], null, [1, 0.6, 0.8], { transparent: true, opacity: night ? 0.55 : 0.85, roughness: 1 }); }); g.position.set(p[0], 1.0, p[1]); state.add(g); clouds.push(g); }
            for (var i = 0; i < 5; i++) if (L.flags[i]) { var x = p[0] - 0.44 + i * 0.22, z = p[1] + 0.28; kit.add(state, G.cyl(0.012, 0.012, 0.42, 5), '#6b4a2b', [x, 0.28, z]); kit.add(state, G.box(0.15, 0.09, 0.012), L.flags[i] >= 3 ? '#f2c14e' : '#2f8a45', [x + 0.08, 0.43, z]); }
            if (L.cur) { cur = k; glove.visible = true; }
            if (L.sel) { ring.visible = true; ring.position.set(p[0], 0.12, p[1]); }
          });
        }
        el.appendChild(over);
        var v = new T.Vector3();
        live = { set: function () { progress(); h.redraw(); }, place: function () {
          var W = el.clientWidth, H = el.clientHeight; cam.updateMatrixWorld();
          Array.prototype.forEach.call(over.children, function (b, i) { v.set(AT[i][0], 0, AT[i][1] + 0.72).project(cam); b._x = (v.x + 1) / 2 * W; b._y = (1 - v.y) / 2 * H; });
          // room for every name: from the back to the front, a label that would touch another one moves down below it
          var done = [], gap = W < 600 ? 3 : 8;
          Array.prototype.slice.call(over.children).sort(function (a, b) { return a._y - b._y; }).forEach(function (b) {
            var w = b.offsetWidth, h = b.offsetHeight, y = b._y, x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, b._x));
            for (var n = 0; n < 9; n++) { var hit = done.filter(function (o) { return Math.abs(o.x - x) < (o.w + w) / 2 + gap && y < o.y + o.h + gap && y + h + gap > o.y; })[0]; if (!hit) break; y = hit.y + hit.h + gap; }
            y = Math.min(y, H - h - 2); done.push({ x: x, y: y, w: w, h: h }); b.style.left = x.toFixed(1) + 'px'; b.style.top = y.toFixed(1) + 'px';
          });
        } };
        progress(); labels();
        var still = el.querySelector('.nd-still'); if (still) still.inert = true;
        return { frame: function (t, dt) { clouds.forEach(function (g, i) { g.position.y = 1.0 + Math.sin(t * 0.8 + i) * 0.06; }); glove.position.set(AT[cur][0], 1.45 + Math.abs(Math.sin(t * 2.2)) * 0.22, AT[cur][1]); },
          resize: function (w, hh) { var a = w / hh, d = a < 1.75 ? 1.95 / a : 1.12; cam.position.set(0, 13.2 * d, 14.6 * d); cam.lookAt(0, 0, 0.6); cam.updateProjectionMatrix(); live.place(); },
          dispose: function () { if (still) still.inert = false; over.remove(); live = null; } };
      }
    });
    return { set: function (d) { data = d; if (live) { live.set(); labels(); } }, dispose: function () { h.dispose(); } };
  };
})();
