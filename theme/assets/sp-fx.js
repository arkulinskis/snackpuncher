/* sp-fx.js: the "high" graphics tier for flat screens (2026-12-18). Two pieces, both off in the headset:
   - SP.Mirror(T, renderer, mesh, U): a planar reflection for the wet path (the three.js Reflector idea, written for
     the bundled r158 core build, which has no examples/ folder). Renders the scene from a mirrored camera into a
     half-size texture and hands it to the path's shader (U = world.refl: tReflect, reflMatrix, reflAmt).
   - SP.Post(T, renderer): bloom (glowing lava, lanterns, target rings, the sun), light shafts from the sun through the
     trees, and a soft vignette; tone mapping (ACES) happens in the last pass.
   sp-play.js decides the tier (quality()) and drops to "med" by itself when the frame rate sinks. */
(function () {
  'use strict';
  var SP = window.SP = window.SP || {};

  /* ------------------------------------------------------------------ the mirror */
  SP.Mirror = function (T, renderer, mesh, U, strength) {
    var rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
    var vcam = new T.PerspectiveCamera();
    var plane = new T.Plane(), normal = new T.Vector3(), mpos = new T.Vector3(), cpos = new T.Vector3(), rot = new T.Matrix4();
    var look = new T.Vector3(), view = new T.Vector3(), target = new T.Vector3(), clip = new T.Vector4(), q = new T.Vector4();
    var size = new T.Vector2();
    var on = true, busy = false;
    U.tReflect.value = rt.texture;
    U.reflAmt.value = strength;
    mesh.onBeforeRender = function (r, scene, camera) {
      if (!on || busy || renderer.xr.isPresenting) return;
      mpos.setFromMatrixPosition(mesh.matrixWorld);
      cpos.setFromMatrixPosition(camera.matrixWorld);
      rot.extractRotation(mesh.matrixWorld);
      normal.set(0, 0, 1).applyMatrix4(rot);
      view.subVectors(mpos, cpos);
      if (view.dot(normal) > 0) return;   // looking at the back of it
      view.reflect(normal).negate().add(mpos);
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(cpos);
      target.subVectors(mpos, look).reflect(normal).negate().add(mpos);
      vcam.position.copy(view);
      vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
      vcam.lookAt(target);
      vcam.far = camera.far; vcam.near = camera.near;
      vcam.updateMatrixWorld();
      vcam.projectionMatrix.copy(camera.projectionMatrix);
      U.reflMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse).multiply(mesh.matrixWorld);
      // oblique near plane = the mirror, so nothing under the path shows up in it
      plane.setFromNormalAndCoplanarPoint(normal, mpos).applyMatrix4(vcam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      var pm = vcam.projectionMatrix.elements;
      q.x = (Math.sign(clip.x) + pm[8]) / pm[0];
      q.y = (Math.sign(clip.y) + pm[9]) / pm[5];
      q.z = -1.0;
      q.w = (1.0 + pm[10]) / pm[14];
      clip.multiplyScalar(2.0 / clip.dot(q));
      pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1.0 - 0.003; pm[14] = clip.w;
      renderer.getDrawingBufferSize(size);
      var w = Math.max(2, Math.round(size.x / 2)), h = Math.max(2, Math.round(size.y / 2));
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      busy = true;
      mesh.visible = false;
      var was = renderer.getRenderTarget(), shadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt);
      renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, vcam);
      renderer.shadowMap.autoUpdate = shadowAuto;
      renderer.setRenderTarget(was);
      mesh.visible = true;
      busy = false;
    };
    return {
      set: function (v) { on = !!v; U.reflAmt.value = on ? strength : 0; },
      dispose: function () { on = false; mesh.onBeforeRender = function () {}; U.reflAmt.value = 0; U.tReflect.value = null; rt.dispose(); }
    };
  };

  /* ------------------------------------------------------------------ bloom + light shafts + vignette */
  var V = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var BRIGHT = 'uniform sampler2D src; uniform float thr; varying vec2 vUv;\n' +
    'void main() { vec3 c = texture2D(src, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(thr, thr + 0.6, l), 1.0); }';
  var BLUR = 'uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;\n' +
    'void main() { vec3 c = texture2D(src, vUv).rgb * 0.227;\n' +
    '  c += (texture2D(src, vUv + dir * 1.385).rgb + texture2D(src, vUv - dir * 1.385).rgb) * 0.316;\n' +
    '  c += (texture2D(src, vUv + dir * 3.231).rgb + texture2D(src, vUv - dir * 3.231).rgb) * 0.070;\n' +
    '  gl_FragColor = vec4(c, 1.0); }';
  // light shafts: the bright sky around the sun, smeared towards the sun's spot on screen (things in front block it)
  var RAYMASK = 'uniform sampler2D src; uniform vec2 sun; uniform float aspect; varying vec2 vUv;\n' +
    'void main() { vec3 c = texture2D(src, vUv).rgb; float l = max(c.r, max(c.g, c.b));\n' +
    '  vec2 d = (vUv - sun) * vec2(aspect, 1.0); float k = 1.0 - smoothstep(0.0, 0.55, length(d));\n' +
    '  gl_FragColor = vec4(c * smoothstep(0.55, 1.4, l) * k, 1.0); }';
  var RAYS = 'uniform sampler2D src; uniform vec2 sun; varying vec2 vUv;\n' +
    'void main() { vec2 uv = vUv; vec2 st = (vUv - sun) / 44.0 * 0.92; vec3 acc = vec3(0.0); float w = 1.0;\n' +
    '  for (int i = 0; i < 44; i++) { uv -= st; acc += texture2D(src, uv).rgb * w; w *= 0.962; }\n' +
    '  gl_FragColor = vec4(acc / 44.0 * 2.2, 1.0); }';
  var COMP = 'uniform sampler2D scene, b1, b2, b3, rays; uniform float bloom, rayAmt, vign; varying vec2 vUv;\n' +
    'void main() { vec3 c = texture2D(scene, vUv).rgb;\n' +
    '  c += (texture2D(b1, vUv).rgb * 0.55 + texture2D(b2, vUv).rgb * 0.8 + texture2D(b3, vUv).rgb * 1.1) * bloom;\n' +
    '  c += texture2D(rays, vUv).rgb * rayAmt;\n' +
    '  float v = 1.0 - smoothstep(0.35, 1.05, length((vUv - 0.5) * vec2(1.25, 1.0)) * 1.2);\n' +
    '  c *= mix(1.0, v, vign);\n' +
    '  gl_FragColor = vec4(c, 1.0);\n' +
    '  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}';

  SP.Post = function (T, renderer) {
    var cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    var quad = new T.Mesh(geo); quad.frustumCulled = false;
    var qs = new T.Scene(); qs.add(quad);
    function M(frag, uniforms) { return new T.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms: uniforms, depthTest: false, depthWrite: false }); }
    var mBright = M(BRIGHT, { src: { value: null }, thr: { value: 1.3 } });
    var mBlur = M(BLUR, { src: { value: null }, dir: { value: new T.Vector2() } });
    var mMask = M(RAYMASK, { src: { value: null }, sun: { value: new T.Vector2() }, aspect: { value: 1 } });
    var mRays = M(RAYS, { src: { value: null }, sun: { value: new T.Vector2() } });
    var mComp = M(COMP, { scene: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, rays: { value: null },
      bloom: { value: 0.5 }, rayAmt: { value: 0 }, vign: { value: 0.5 } });
    var opt = { type: T.HalfFloatType, depthBuffer: false };
    var sceneRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
    var L = [0, 1, 2].map(function () { return [new T.WebGLRenderTarget(2, 2, opt), new T.WebGLRenderTarget(2, 2, opt)]; });
    var rayA = new T.WebGLRenderTarget(2, 2, opt), rayB = new T.WebGLRenderTarget(2, 2, opt);
    var black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    var size = new T.Vector2(), sunV = new T.Vector3();
    var state = { rays: 0, sunDir: null };
    function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam); }
    function fit(w, h) {
      if (sceneRT.width === w && sceneRT.height === h) return;
      sceneRT.setSize(w, h);
      L.forEach(function (pair, i) { var d = 2 << i; pair[0].setSize(Math.max(1, w / d | 0), Math.max(1, h / d | 0)); pair[1].setSize(Math.max(1, w / d | 0), Math.max(1, h / d | 0)); });
      rayA.setSize(Math.max(1, w / 4 | 0), Math.max(1, h / 4 | 0)); rayB.setSize(Math.max(1, w / 4 | 0), Math.max(1, h / 4 | 0));
    }
    return {
      // per land: how much light shafts and the sun's direction
      setLook: function (look, sunDir) { state.rays = look.rays || 0; state.sunDir = sunDir; },
      render: function (scene, camera) {
        renderer.getDrawingBufferSize(size);
        fit(size.x, size.y);
        renderer.setRenderTarget(sceneRT);
        renderer.render(scene, camera);
        // bloom: bright parts at 1/2, 1/4, 1/8 size, each blurred
        mBright.uniforms.src.value = sceneRT.texture; pass(mBright, L[0][0]);
        for (var i = 0; i < 3; i++) {
          if (i > 0) { mBlur.uniforms.src.value = L[i - 1][0].texture; mBlur.uniforms.dir.value.set(0, 0); pass(mBlur, L[i][0]); }
          var a = L[i][0], b = L[i][1];
          mBlur.uniforms.src.value = a.texture; mBlur.uniforms.dir.value.set(1 / a.width, 0); pass(mBlur, b);
          mBlur.uniforms.src.value = b.texture; mBlur.uniforms.dir.value.set(0, 1 / a.height); pass(mBlur, a);
        }
        // light shafts, when the sun is in front of you
        var ray = 0;
        if (state.rays > 0 && state.sunDir) {
          sunV.copy(state.sunDir).multiplyScalar(100).add(camera.position).project(camera);
          var facing = sunV.z < 1 ? 1 - Math.min(1, Math.max(Math.abs(sunV.x), Math.abs(sunV.y)) - 0.6) : 0;
          if (facing > 0) {
            var su = new T.Vector2((sunV.x + 1) / 2, (sunV.y + 1) / 2);
            mMask.uniforms.src.value = sceneRT.texture; mMask.uniforms.sun.value.copy(su); mMask.uniforms.aspect.value = size.x / Math.max(1, size.y);
            pass(mMask, rayA);
            mRays.uniforms.src.value = rayA.texture; mRays.uniforms.sun.value.copy(su); pass(mRays, rayB);
            ray = state.rays * Math.min(1, facing);
          }
        }
        mComp.uniforms.scene.value = sceneRT.texture;
        mComp.uniforms.b1.value = L[0][0].texture; mComp.uniforms.b2.value = L[1][0].texture; mComp.uniforms.b3.value = L[2][0].texture;
        mComp.uniforms.rays.value = ray > 0 ? rayB.texture : black; mComp.uniforms.rayAmt.value = ray;
        pass(mComp, null);
      },
      dispose: function () {
        sceneRT.dispose(); rayA.dispose(); rayB.dispose(); black.dispose();
        L.forEach(function (p) { p[0].dispose(); p[1].dispose(); });
        [mBright, mBlur, mMask, mRays, mComp].forEach(function (m) { m.dispose(); });
        geo.dispose();
      }
    };
  };
})();
