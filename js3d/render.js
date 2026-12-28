// CHAOS 3D - rendu : paliers de qualité, textures PBR, reflets, bloom, volume, étalonnage
window.C = window.C || {};
(function () {
  'use strict';

  var TIERS = {
    low: { post: false, bloom: 0, bloomWide: 0, reflect: false, env: false, pbr: false, vol: 0, grade: 0, pixelRatio: 1.0 },
    normal: { post: true, bloom: 0.55, bloomWide: 0, reflect: true, env: true, pbr: true, vol: 0.0, grade: 1, pixelRatio: 1.25 },
    high: { post: true, bloom: 0.85, bloomWide: 1, reflect: true, env: true, pbr: true, vol: 1.0, grade: 1, pixelRatio: 1.6 }
  };

  var VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  var FRAG_BRIGHT = [
    'uniform sampler2D tDiffuse; uniform float threshold; varying vec2 vUv;',
    'void main(){',
    '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
    '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '  float k = max(0.0, l - threshold) / max(0.0001, 1.0 - threshold);',
    '  gl_FragColor = vec4(c * k, 1.0);',
    '}'
  ].join('\n');

  var FRAG_BLUR = [
    'uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 res; varying vec2 vUv;',
    'void main(){',
    '  vec2 t = dir / res;',
    '  vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;',
    '  s += texture2D(tDiffuse, vUv + t * 1.3846).rgb * 0.316216;',
    '  s += texture2D(tDiffuse, vUv - t * 1.3846).rgb * 0.316216;',
    '  s += texture2D(tDiffuse, vUv + t * 3.2308).rgb * 0.070270;',
    '  s += texture2D(tDiffuse, vUv - t * 3.2308).rgb * 0.070270;',
    '  gl_FragColor = vec4(s, 1.0);',
    '}'
  ].join('\n');

  var FRAG_COMPOSITE = [
    'uniform sampler2D tScene; uniform sampler2D tBloom;',
    'uniform float bloomStrength; uniform float exposure; uniform float contrast;',
    'uniform float saturation; uniform float vignette; uniform float grain;',
    'uniform float time; uniform vec3 tint; uniform float night; uniform float cinema;',
    'uniform sampler2D tDepth; uniform float camNear; uniform float camFar;',
    'uniform float dofFocus; uniform float dofRange; uniform float dofStrength;',
    'uniform vec2 dofPx; uniform vec2 res;',
    'uniform vec2 motionVec; uniform float motionAmt;',
    '#include <packing>',
    'varying vec2 vUv;',
    'vec3 filmic(vec3 x){',
    '  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);',
    '}',
    'void main(){',
    '  vec3 c = texture2D(tScene, vUv).rgb;',
    '  if (cinema > 0.5 && dofStrength > 0.001) {',
    '    float raw = texture2D(tDepth, vUv).x;',
    '    float vz = -perspectiveDepthToViewZ(raw, camNear, camFar);',
    '    float coc = clamp((vz - dofFocus) / dofRange, 0.0, 1.0);',
    '    coc = max(coc, clamp((dofFocus - vz) / (dofRange * 0.6), 0.0, 0.65));',
    '    if (coc > 0.01) {',
    '      vec2 o = dofPx / max(res, vec2(1.0));',
    '      vec3 bl = vec3(0.0);',
    '      bl += texture2D(tScene, vUv + vec2(o.x, 0.0)).rgb;',
    '      bl += texture2D(tScene, vUv - vec2(o.x, 0.0)).rgb;',
    '      bl += texture2D(tScene, vUv + vec2(0.0, o.y)).rgb;',
    '      bl += texture2D(tScene, vUv - vec2(0.0, o.y)).rgb;',
    '      bl += texture2D(tScene, vUv + o * 0.72).rgb;',
    '      bl += texture2D(tScene, vUv - o * 0.72).rgb;',
    '      bl /= 6.0;',
    '      c = mix(c, bl, clamp(coc * dofStrength, 0.0, 0.92));',
    '    }',
    '  }',
    '  if (motionAmt > 0.001) {',
    '    vec2 m = motionVec / max(res, vec2(1.0));',
    '    vec3 ac = c;',
    '    ac += texture2D(tScene, vUv + m * 0.34).rgb;',
    '    ac += texture2D(tScene, vUv + m * 0.67).rgb;',
    '    ac += texture2D(tScene, vUv + m).rgb;',
    '    c = mix(c, ac * 0.25, clamp(motionAmt, 0.0, 0.9));',
    '  }',
    '  vec3 b = texture2D(tBloom, vUv).rgb;',
    '  c += b * bloomStrength;',
    '  c *= exposure;',
    '  if (cinema > 0.5) {',
    '    c = filmic(c * 1.28);',
    '    float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '    vec3 cool = vec3(0.94, 0.99, 1.06);',
    '    vec3 warm = vec3(1.06, 1.00, 0.95);',
    '    c *= mix(cool, warm, smoothstep(0.12, 0.80, l0));',
    '    float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '    c = mix(vec3(l2), c, 1.20);',
    '    c = (c - 0.5) * 1.08 + 0.5;',
    '  } else {',
    '    c = c / (c + vec3(0.62)) * 1.55;',
    '    float l1 = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '    c = mix(vec3(l1), c, saturation);',
    '    c = (c - 0.5) * contrast + 0.5;',
    '    c *= tint;',
    '  }',
    '  float d = distance(vUv, vec2(0.5));',
    '  float vig = cinema > 0.5 ? vignette * 1.12 : vignette;',
    '  c *= 1.0 - vig * smoothstep(cinema > 0.5 ? 0.24 : 0.30, 0.92, d);',
    '  float n = fract(sin(dot(vUv * vec2(1.0, 1.7) + vec2(time * 0.7, time), vec2(12.9898, 78.233))) * 43758.5453);',
    '  c += (n - 0.5) * (cinema > 0.5 ? grain * 1.6 : grain);',
    '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  var VERT_WET = [
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main(){',
    '  vec4 wp = instanceMatrix * vec4(position, 1.0);',
    '  wp = modelMatrix * wp;',
    '  vWorld = wp.xyz;',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  var FRAG_WET = [
    'uniform sampler2D tMirror; uniform vec2 res; uniform float strength;',
    'uniform float night; uniform vec3 wetTint; uniform float time;',
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float vnoise(vec2 p){',
    '  vec2 i = floor(p), f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / res;',
    '  vec2 pix = 1.0 / res;',
    // taches d'humidite stables dans le monde : seules des plaques refletent
    '  float big = vnoise(vWorld.xz * 0.075);',
    '  float small_ = vnoise(vWorld.xz * 0.42);',
    '  float wet = smoothstep(0.40, 0.60, big * 0.62 + small_ * 0.38);',
    '  wet = 0.14 + 0.86 * wet;',
    // flou : 5 prises verticales + une perturbation douce (la route n est pas un miroir)
    '  vec2 jit = vec2((vnoise(vWorld.xz * 2.7 + time * 0.15) - 0.5) * 3.0,',
    '                  (vnoise(vWorld.zx * 1.9 - time * 0.11) - 0.5) * 6.0) * pix;',
    '  vec3 acc = vec3(0.0); float wsum = 0.0;',
    '  for (int i = 0; i < 5; i++) {',
    '    float fi = float(i);',
    '    float w = 1.0 / (1.0 + fi * 1.2);',
    '    acc += texture2D(tMirror, uv + jit + vec2(0.0, fi * 0.0075)).rgb * w;',
    '    wsum += w;',
    '  }',
    '  vec3 r = acc / wsum;',
    '  r = mix(min(r, vec3(0.58)), r, night);',
    '  float lum = dot(r, vec3(0.299, 0.587, 0.114));',
    '  vec3 col = mix(vec3(lum), r, 0.72) * wetTint;',        // pas de teinte ciel
    '  float fres = pow(smoothstep(0.20, 0.99, uv.y), 1.3);',  // fort au loin, rien sous les pieds
    '  float k = strength * fres * wet * (0.45 + 0.55 * lum);',
    '  gl_FragColor = vec4(col, clamp(k, 0.0, 0.55));',
    '}'
  ].join('\n');

  var _dofSize = new THREE.Vector2(1, 1);
  var _e1 = new THREE.Euler(), _e2 = new THREE.Euler();

  function makeRT(w, h, srgb) {
    var rt = new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false
    });
    rt.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return rt;
  }

  // ---------- textures procédurales ----------
  function noiseCanvas(size, base, spread, grain) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var g = cv.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    var img = g.getImageData(0, 0, size, size);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var n = (Math.random() - 0.5) * spread;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (grain) {
      for (var k = 0; k < grain; k++) {
        var x = Math.random() * size, y = Math.random() * size, r = Math.random() * 2 + 0.4;
        g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.10).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
      }
    }
    return cv;
  }

  function texFrom(cv, repeat) {
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat || 1, repeat || 1);
    t.anisotropy = 2;
    return t;
  }

  var R = {
    tier: 'normal',
    cfg: TIERS.normal,
    renderer: null, scene: null,
    rtScene: null, rtBright: null, rtBlurA: null, rtBlurB: null, rtMirror: null,
    quadScene: null, quadCam: null, quadMesh: null,
    matBright: null, matBlur: null, matComposite: null, matWet: null,
    mirrorCam: null, wetLayer: null, mirrorTarget: new THREE.Vector3(),
    envRT: null, cubeCam: null, envT: 0,
    volMesh: null, night: 0,
    textures: {}, ready: false,

    init: function (renderer, scene) {
      this.renderer = renderer;
      this.scene = scene;
      this.quadScene = new THREE.Scene();
      this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
      this.quadMesh.frustumCulled = false;
      this.quadScene.add(this.quadMesh);

      this.matBright = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, threshold: { value: 0.62 } },
        vertexShader: VERT, fragmentShader: FRAG_BRIGHT, depthTest: false, depthWrite: false
      });
      this.matBlur = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(1, 1) } },
        vertexShader: VERT, fragmentShader: FRAG_BLUR, depthTest: false, depthWrite: false
      });
      this.matComposite = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null }, tBloom: { value: null },
          bloomStrength: { value: 0.6 }, exposure: { value: 1.16 },
          contrast: { value: 1.09 }, saturation: { value: 1.14 },
          vignette: { value: 0.26 }, grain: { value: 0.022 }, time: { value: 0 },
          tint: { value: new THREE.Color(1.02, 1.0, 1.05) }, night: { value: 0 },
          cinema: { value: 1 },
          tDepth: { value: null }, camNear: { value: 0.1 }, camFar: { value: 900 },
          dofFocus: { value: 6 }, dofRange: { value: 40 }, dofStrength: { value: 0.0 },
          dofPx: { value: new THREE.Vector2(3.0, 3.0) }, res: { value: new THREE.Vector2(1, 1) },
          motionVec: { value: new THREE.Vector2(0, 0) }, motionAmt: { value: 0 }
        },
        vertexShader: VERT, fragmentShader: FRAG_COMPOSITE, depthTest: false, depthWrite: false
      });
      this.matWet = new THREE.ShaderMaterial({
        uniforms: {
          tMirror: { value: null }, res: { value: new THREE.Vector2(1, 1) },
          strength: { value: 0.30 }, night: { value: 0 }, time: { value: 0 },
          wetTint: { value: new THREE.Color(0.86, 0.87, 0.88) }
        },
        vertexShader: VERT_WET,
        fragmentShader: FRAG_WET,
        transparent: true, depthWrite: false
      });
      this.mirrorCam = new THREE.PerspectiveCamera(60, 1, 0.5, 400);
      this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6);
      renderer.clippingPlanes = [this.clipPlane];
      this.mirrorT = 0;
      // ---------- ciel en degrade (dome) ----------
      var SKY_VERT = 'varying vec3 vDir;\n' +
        'void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
      var SKY_FRAG = 'varying vec3 vDir;\n' +
        'uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunAmt;\n' +
        'void main(){\n' +
        '  vec3 d = normalize(vDir);\n' +
        '  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);\n' +
        '  vec3 col = mix(bot, top, pow(h, 0.75));\n' +
        '  float s = max(dot(d, normalize(sunDir)), 0.0);\n' +
        '  col += sunCol * pow(s, 32.0) * 0.55 * sunAmt;\n' +
        '  col += sunCol * pow(s, 4.0) * 0.09 * sunAmt;\n' +
        '  gl_FragColor = vec4(col, 1.0);\n' +
        '}';
      this.skyMat = new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color(0x4f86c6) }, bot: { value: new THREE.Color(0x9dc0e0) },
          sunDir: { value: new THREE.Vector3(0.5, 0.62, 0.34) },
          sunCol: { value: new THREE.Color(0xfff2cc) }, sunAmt: { value: 1 }
        },
        vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
        side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(560, 20, 12), this.skyMat);
      this.sky.frustumCulled = false;
      this.sky.renderOrder = -10;
      scene.add(this.sky);
      // ---------- tache d'ombre au sol (obscurite de contact) ----------
      var scv = document.createElement('canvas');
      scv.width = scv.height = 64;
      var sg = scv.getContext('2d');
      var grd = sg.createRadialGradient(32, 32, 1, 32, 32, 31);
      grd.addColorStop(0, 'rgba(0,0,0,0.62)');
      grd.addColorStop(0.5, 'rgba(0,0,0,0.30)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      sg.fillStyle = grd;
      sg.fillRect(0, 0, 64, 64);
      this.shadowTex = new THREE.CanvasTexture(scv);
      // ---------- flaque de phares (nuit) ----------
      var hcv = document.createElement('canvas');
      hcv.width = 64; hcv.height = 128;
      var hg = hcv.getContext('2d');
      var hgd = hg.createRadialGradient(32, 30, 2, 32, 30, 62);
      hgd.addColorStop(0, 'rgba(255,246,214,0.80)');
      hgd.addColorStop(0.38, 'rgba(255,240,200,0.34)');
      hgd.addColorStop(1, 'rgba(255,236,190,0)');
      hg.fillStyle = hgd;
      hg.fillRect(0, 0, 64, 128);
      this.headTex = new THREE.CanvasTexture(hcv);
      // lampadaires : quelques lumières ponctuelles autour du joueur, la nuit
      this.lampLights = [];
      for (var li = 0; li < 3; li++) {
        var pl = new THREE.PointLight(0xffca82, 0, 26, 2);
        pl.visible = false;
        scene.add(pl);
        this.lampLights.push(pl);
      }
      this.buildTextures();
      this.ready = true;
      return this;
    },

    buildTextures: function () {
      this.textures.asphalt = texFrom(noiseCanvas(128, '#b9bec8', 34, 260), 1);
      this.textures.asphaltRough = texFrom(noiseCanvas(128, '#5a5a5a', 110, 0), 1);
      this.textures.paving = (function () {
        var cv = document.createElement('canvas');
        cv.width = cv.height = 128;
        var g = cv.getContext('2d');
        g.fillStyle = '#8f939c'; g.fillRect(0, 0, 128, 128);
        for (var y = 0; y < 4; y++) {
          for (var x = 0; x < 4; x++) {
            var v = 132 + Math.random() * 26;
            g.fillStyle = 'rgb(' + (v | 0) + ',' + (v | 0) + ',' + ((v + 6) | 0) + ')';
            g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
          }
        }
        g.strokeStyle = 'rgba(40,44,52,.55)';
        g.lineWidth = 2;
        for (var i = 0; i <= 4; i++) {
          g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.stroke();
          g.beginPath(); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke();
        }
        return texFrom(cv, 1);
      })();

      // façade : fenêtres + émissive (la ville s'allume la nuit)
      var fw = 128, fh = 256;
      var cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
      var g2 = cv.getContext('2d');
      g2.fillStyle = '#d9d2c4'; g2.fillRect(0, 0, fw, fh);
      var em = document.createElement('canvas'); em.width = fw; em.height = fh;
      var ge = em.getContext('2d');
      ge.fillStyle = '#000'; ge.fillRect(0, 0, fw, fh);
      for (var ry = 0; ry < 8; ry++) {
        for (var rx = 0; rx < 4; rx++) {
          var wx = rx * 32 + 8, wy = ry * 32 + 8;
          g2.fillStyle = '#20242c';
          g2.fillRect(wx, wy, 18, 16);
          if (Math.random() < 0.55) {
            ge.fillStyle = Math.random() < 0.25 ? '#ffd79a' : '#ffe9c4';
            ge.fillRect(wx, wy, 18, 16);
          }
        }
      }
      // bandes d'étage
      g2.fillStyle = 'rgba(255,255,255,.10)';
      for (var b = 0; b < 8; b++) g2.fillRect(0, b * 32 + 28, fw, 2);
      this.textures.facade = texFrom(cv, 1);
      this.textures.facadeEmissive = texFrom(em, 1);

      this.textures.carPaint = texFrom(noiseCanvas(64, '#ffffff', 10, 0), 1);
    },

    setTier: function (tier) {
      this.tier = TIERS[tier] ? tier : 'normal';
      this.cfg = TIERS[this.tier];
      var r = this.renderer;
      if (!r) return;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.cfg.pixelRatio));
      this.resize();
      if (this.scene && this.scene.fog) {
        var far = this.tier === 'low' ? 300 : (this.tier === 'high' ? 520 : 470);
        this.scene.fog.far = far;
      }
      this.applyEnvironment();
      if (this.volMesh) this.volMesh.visible = this.cfg.vol > 0;
      if (this.wetLayer) this.wetLayer.visible = !!this.cfg.reflect;
      this.applyCinema();
    },

    // effets cinema : etalonnage filmique + cadrage. Reglage separe du palier de qualite.
    // Par defaut desactive en qualite basse ; un choix explicite du joueur l'emporte.
    applyCinema: function (force) {
      if (force !== undefined) this.cinemaUser = !!force;
      var on = this.cinemaUser;
      if (on === undefined) on = this.tier !== 'low';
      this.cinema = !!on;
      if (this.matComposite) this.matComposite.uniforms.cinema.value = this.cinema ? 1 : 0;
      if (C.Cam) C.Cam.cinema = this.cinema;
      return this.cinema;
    },

    toggleCinema: function () {
      var next = !this.cinema;
      this.applyCinema(next);
      try { if (C.Save && C.Save.save) C.Save.save({ cinema: next ? 1 : 0 }); } catch (e) { }
      return next;
    },

    resize: function () {
      if (!this.renderer) return;
      var size = new THREE.Vector2();
      this.renderer.getDrawingBufferSize(size);
      var w = size.x, h = size.y;
      if (!w || !h) { w = window.innerWidth; h = window.innerHeight; }
      if (this.rtScene) { this.rtScene.dispose(); this.rtBright.dispose(); this.rtBlurA.dispose(); this.rtBlurB.dispose(); }
      if (this.rtMirror) this.rtMirror.dispose();
      this.rtScene = makeRT(w, h, true);
      // profondeur : sert au flou de profondeur economique (effets cinema)
      this.rtScene.depthTexture = new THREE.DepthTexture(Math.max(2, w | 0), Math.max(2, h | 0));
      this.rtScene.depthTexture.type = THREE.UnsignedIntType;
      this.rtBright = makeRT(w / 2, h / 2, true);
      this.rtBlurA = makeRT(w / 2, h / 2, true);
      this.rtBlurB = makeRT(w / 2, h / 2, true);
      this.rtMirror = makeRT(w / 2, h / 2, true);
      if (this.matBlur) {
        this.matBlur.uniforms.res.value.set(w / 2, h / 2);
      }
      if (this.matWet) this.matWet.uniforms.res.value.set(w, h);
    },

    // ---------- environnement (reflets des matériaux) ----------
    applyEnvironment: function () {
      if (!this.scene || !this.renderer) return;
      if (!this.cfg.env) {
        if (this.scene.environment) this.scene.environment = null;
        return;
      }
      if (!this.envRT) {
        this.envRT = new THREE.WebGLCubeRenderTarget(128, {
          generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
        });
        this.cubeCam = new THREE.CubeCamera(0.6, 600, this.envRT);
      }
      this.scene.environment = this.envRT.texture;
      this.envT = 0.01;
    },

    refreshEnvironment: function () {
      if (!this.cfg.env || !this.cubeCam) return;
      var px = C.Player ? C.Player.x : 0, pz = C.Player ? C.Player.z : 0;
      this.cubeCam.position.set(px, 6, pz);
      var oldVis = this.wetLayer ? this.wetLayer.visible : false;
      if (this.wetLayer) this.wetLayer.visible = false;
      this.cubeCam.update(this.renderer, this.scene);
      if (this.wetLayer) this.wetLayer.visible = oldVis;
    },

    // tache d'ombre douce au sol, pour poser les objets (obscurite de contact)
    shadowQuad: function (w, l) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({
        map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.85
      }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
      m.frustumCulled = false;
      return m;
    },

    // flaque de lumiere douce devant une voiture (phares, la nuit)
    headBeam: function (len, wid) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(wid * 2.6, len * 3.0), new THREE.MeshBasicMaterial({
        map: this.headTex, transparent: true, depthWrite: false, opacity: 0,
        blending: THREE.AdditiveBlending, color: 0xfff0c8
      }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.035, len * 2.0);
      m.renderOrder = 4;
      m.visible = false;
      m.frustumCulled = false;
      return m;
    },

    // ---------- couche mouillée réfléchissante ----------
    attachWetLayer: function (roadInstancedMesh) {
      if (!roadInstancedMesh) return;
      var geo = roadInstancedMesh.geometry.clone();
      var mesh = new THREE.InstancedMesh(geo, this.matWet, roadInstancedMesh.count);
      mesh.instanceMatrix.copy(roadInstancedMesh.instanceMatrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.position.y = 0.028;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.wetLayer = mesh;
      mesh.visible = !!this.cfg.reflect;
    },

    // ---------- halos volumétriques (nuit) ----------
    buildVolumetrics: function (lamps) {
      if (!lamps || !lamps.length) return;
      var coneGeo = new THREE.ConeGeometry(2.2, 6.2, 7, 1, true);
      var mat = new THREE.MeshBasicMaterial({
        color: 0xffd9a0, transparent: true, opacity: 0.0, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      var mesh = new THREE.InstancedMesh(coneGeo, mat, lamps.length);
      var m = new THREE.Matrix4();
      for (var i = 0; i < lamps.length; i++) {
        m.makeTranslation(lamps[i].x, 2.4, lamps[i].z);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      mesh.visible = this.cfg.vol > 0;
      this.scene.add(mesh);
      this.volMesh = mesh;
    },

    updateLamps: function (px, pz, lamps) {
      if (!this.lampLights || !lamps || !lamps.length) return;
      var k = this.night;
      var want = this.cfg.vol > 0 || this.cfg.pbr ? k : 0;
      if (want < 0.1) {
        for (var j = 0; j < this.lampLights.length; j++) this.lampLights[j].visible = false;
        return;
      }
      // les 3 lampadaires les plus proches
      var best = [];
      for (var i = 0; i < lamps.length; i++) {
        var d = C.dist2(px, pz, lamps[i].x, lamps[i].z);
        if (best.length < 3) { best.push({ l: lamps[i], d: d }); best.sort(function (a, b) { return a.d - b.d; }); }
        else if (d < best[2].d) { best[2] = { l: lamps[i], d: d }; best.sort(function (a, b) { return a.d - b.d; }); }
      }
      for (var k2 = 0; k2 < this.lampLights.length; k2++) {
        var pl = this.lampLights[k2];
        var b = best[k2];
        if (!b || b.d > 60 * 60) { pl.visible = false; continue; }
        pl.visible = true;
        pl.position.set(b.l.x, 5.1, b.l.z);
        pl.intensity = 9.5 * k;
        pl.distance = 30;
      }
    },

    setNight: function (k) {
      this.night = k;
      if (this.matComposite) this.matComposite.uniforms.night.value = k;
      if (this.matWet) this.matWet.uniforms.night.value = k;
      if (this.volMesh) {
        this.volMesh.material.opacity = 0.16 * k * (this.cfg.vol || 0);
        this.volMesh.visible = this.cfg.vol > 0 && k > 0.12;
      }
      if (this.matComposite) {
        // la nuit : plus de contraste, moins de saturation, vignettage plus fort
        this.matComposite.uniforms.vignette.value = 0.30 + 0.18 * k;
        this.matComposite.uniforms.bloomStrength.value = this.cfg.bloom * (0.72 + 0.78 * k);
        this.matComposite.uniforms.saturation.value = 1.14 - 0.10 * k;
      }
      if (C.Cars && C.Cars.list) {
        var bo = (this.cfg.pbr ? 0.40 : 0.22) * k;
        for (var ci = 0; ci < C.Cars.list.length; ci++) {
          var car = C.Cars.list[ci];
          var bm = car && car.mesh && car.mesh.userData ? car.mesh.userData.beam : null;
          if (!bm) continue;
          bm.visible = k > 0.10;
          bm.material.opacity = bo;
        }
      }
      if (this.matWet) {
        this.matWet.uniforms.strength.value = this.cfg.reflect ? (1.0 + 1.2 * k) : 0;
        this.matWet.uniforms.wetTint.value.setRGB(0.86 + 0.09 * k, 0.87 + 0.09 * k, 0.88 + 0.12 * k);
      }
    },

    // ---------- boucle de rendu ----------
    render: function (scene, camera, dt) {
      var r = this.renderer;
      if (this.sky) {
        this.sky.position.copy(camera.position);
        var su = this.skyMat.uniforms;
        if (scene.background && scene.background.r !== undefined) {
          su.top.value.copy(scene.background).multiplyScalar(0.70);
        }
        if (scene.fog) su.bot.value.copy(scene.fog.color);
        var gs = (typeof C !== 'undefined' && C.Game && C.Game.sun) ? C.Game.sun : null;
        if (gs) {
          su.sunDir.value.copy(gs.position).normalize();
          su.sunCol.value.copy(gs.color);
        }
        su.sunAmt.value = 1.0 - 0.85 * (this.night || 0);
      }
      if (!this.cfg.post || !this.rtScene) {
        r.setRenderTarget(null);
        r.render(scene, camera);
        return;
      }
      // 1. reflet plan (route mouillée)
      this.mirrorT += (dt || 0.016);
      if (this.cfg.reflect && this.wetLayer && this.wetLayer.visible && this.mirrorT > 0.05) {
        this.mirrorT = 0;
        this.renderMirror(scene, camera);
      }
      // 2. scène
      r.setRenderTarget(this.rtScene);
      r.clear();
      r.render(scene, camera);

      // 3. bloom
      if (this.cfg.bloom > 0) {
        this.matBright.uniforms.tDiffuse.value = this.rtScene.texture;
        this.blit(this.matBright, this.rtBright);
        this.matBlur.uniforms.tDiffuse.value = this.rtBright.texture;
        this.matBlur.uniforms.dir.value.set(3.4, 0);
        this.blit(this.matBlur, this.rtBlurA);
        this.matBlur.uniforms.tDiffuse.value = this.rtBlurA.texture;
        this.matBlur.uniforms.dir.value.set(0, 3.4);
        this.blit(this.matBlur, this.rtBlurB);
        // halo large (une deuxieme passe plus etalee) : uniquement en qualite haute
        if (this.cfg.bloomWide) {
          this.matBlur.uniforms.tDiffuse.value = this.rtBlurB.texture;
          this.matBlur.uniforms.dir.value.set(7.0, 0);
          this.blit(this.matBlur, this.rtBlurA);
          this.matBlur.uniforms.tDiffuse.value = this.rtBlurA.texture;
          this.matBlur.uniforms.dir.value.set(0, 7.0);
          this.blit(this.matBlur, this.rtBlurB);
        }
      }

      // 4. composite + étalonnage
      var u = this.matComposite.uniforms;
      u.tScene.value = this.rtScene.texture;
      u.tBloom.value = this.rtBlurB ? this.rtBlurB.texture : this.rtScene.texture;
      // flou de profondeur : net sur ce que la camera regarde, flou progressif derriere
      if (this.rtScene.depthTexture) u.tDepth.value = this.rtScene.depthTexture;
      u.camNear.value = camera.near;
      u.camFar.value = camera.far;
      var foc = (typeof C !== 'undefined' && C.Cam && C.Cam.target) ? C.Cam.target : null;
      u.dofFocus.value = foc ? camera.position.distanceTo(foc) : 8;
      u.dofStrength.value = this.cinema ? (this.tier === 'high' ? 0.9 : 0.72) : 0;
      var db = _dofSize;
      r.getDrawingBufferSize(db);
      u.res.value.set(db.x, db.y);
      var px = Math.max(1.8, db.y * 0.0055);
      u.dofPx.value.set(px, px);
      // flou de mouvement : rotation de la camera d'une image a l'autre, en pixels ecran
      var mvx = 0, mvy = 0;
      if (this._prevQ) {
        _e1.setFromQuaternion(camera.quaternion, 'YXZ');
        _e2.setFromQuaternion(this._prevQ, 'YXZ');
        var dyaw = _e1.y - _e2.y;
        if (dyaw > Math.PI) dyaw -= Math.PI * 2;
        if (dyaw < -Math.PI) dyaw += Math.PI * 2;
        var dpit = _e1.x - _e2.x;
        var pxPerRad = db.x / Math.max(0.2, camera.fov * Math.PI / 180);
        mvx = -dyaw * pxPerRad * 0.6;
        mvy = dpit * pxPerRad * 0.6;
      }
      var mlen = Math.sqrt(mvx * mvx + mvy * mvy);
      var mcap = Math.min(mlen, 15);
      if (mlen > 0.0001) { mvx *= mcap / mlen; mvy *= mcap / mlen; }
      u.motionVec.value.set(mvx, mvy);
      u.motionAmt.value = this.cinema ? Math.min(0.55, (mcap / 15) * 0.55) : 0;
      this._prevQ = (this._prevQ || new THREE.Quaternion()).copy(camera.quaternion);
      u.time.value = (u.time.value + (dt || 0.016)) % 100;
      this.blit(this.matComposite, null);
    },

    blit: function (material, target) {
      this.quadMesh.material = material;
      this.renderer.setRenderTarget(target);
      this.renderer.clear();
      this.renderer.render(this.quadScene, this.quadCam);
    },

    renderMirror: function (scene, camera) {
      var mh = 0.03;
      this.clipPlane.constant = -mh;
      var cam = this.mirrorCam;
      cam.fov = camera.fov;
      cam.aspect = camera.aspect;
      cam.near = camera.near;
      cam.far = camera.far;
      cam.updateProjectionMatrix();
      cam.position.set(camera.position.x, 2 * mh - camera.position.y, camera.position.z);
      var fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      this.mirrorTarget.set(
        camera.position.x + fwd.x * 20,
        2 * mh - (camera.position.y + fwd.y * 20),
        camera.position.z + fwd.z * 20
      );
      cam.up.set(0, -1, 0);
      cam.lookAt(this.mirrorTarget);
      cam.updateMatrixWorld();

      var wasVisible = this.wetLayer ? this.wetLayer.visible : false;
      if (this.wetLayer) this.wetLayer.visible = false;
      var playerMesh = C.Player ? C.Player.mesh : null;
      var pv = playerMesh ? playerMesh.visible : false;
      if (playerMesh) playerMesh.visible = false;
      var peds = C.Peds && C.Peds.meshes ? C.Peds.meshes : [];
      var i;
      for (i = 0; i < peds.length; i++) peds[i].visible = false;

      this.renderer.setRenderTarget(this.rtMirror);
      this.renderer.clear();
      this.renderer.render(scene, cam);

      if (this.wetLayer) this.wetLayer.visible = wasVisible;
      if (playerMesh) playerMesh.visible = pv;
      for (i = 0; i < peds.length; i++) peds[i].visible = true;
      this.clipPlane.constant = 1e6;
      if (this.matWet) this.matWet.uniforms.tMirror.value = this.rtMirror.texture;
    },

    // ---------- matériaux PBR ----------
    pbr: function () { return !!this.cfg.pbr; },

    // multiplie les UV de la carte par l'echelle de chaque instance (evite l'etirement)
    uvInstanced: function (mat) {
      mat.userData.uvScale = true;
      var prev = mat.onBeforeCompile;
      mat.onBeforeCompile = function (shader, renderer) {
        if (prev) prev(shader, renderer);
        shader.vertexShader = 'attribute vec2 uvScale;\n' + shader.vertexShader.replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv *= uvScale;\n#endif'
        );
      };
      mat.customProgramCacheKey = function () { return 'uvs'; };
      return mat;
    },

    roadMaterial: function () {
      if (!this.cfg.pbr) return C.mat(0x2b2f39);
      var t = this.textures;
      return this.uvInstanced(new THREE.MeshStandardMaterial({
        color: 0x6d6c68, map: t.asphalt, roughnessMap: t.asphaltRough,
        roughness: 0.78, metalness: 0.02, envMapIntensity: 0.45
      }));
    },

    sidewalkMaterial: function () {
      if (!this.cfg.pbr) return C.mat(0x8d919c);
      return this.uvInstanced(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: this.textures.paving, roughness: 0.86, metalness: 0.02
      }));
    },

    facadeMaterial: function () {
      if (!this.cfg.pbr) return new THREE.MeshLambertMaterial({ color: 0xffffff });
      var m = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: this.textures.facade,
        emissiveMap: this.textures.facadeEmissive,
        emissive: new THREE.Color(0xffcf8a), emissiveIntensity: 0.0,
        roughness: 0.74, metalness: 0.02
      });
      m.userData.facade = true;
      this.facades = this.facades || [];
      this.facades.push(m);
      return m;
    },

    carMaterial: function (color) {
      if (!this.cfg.pbr) return C.mat(color);
      return new THREE.MeshStandardMaterial({
        color: color, map: this.textures.carPaint,
        roughness: 0.28, metalness: 0.55, envMapIntensity: 1.35
      });
    },

    updateFacades: function () {
      if (!this.facades) return;
      var e = this.night * (this.cfg.pbr ? 1.40 : 0);
      for (var i = 0; i < this.facades.length; i++) this.facades[i].emissiveIntensity = e;
    }
  };

  C.Render = R;
})();
