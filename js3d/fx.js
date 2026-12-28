// CHAOS 3D - effets : explosions, particules, incendies, traceurs
window.C = window.C || {};
(function () {
  'use strict';

  var MAXP = 700;
  var geo, points, positions, colors, sizes;
  var P = [];      // particules
  var flashes = [], flashPool = [];
  var fires = [];
  var debris = [];
  var tracers = [];
  var scene = null;

  function makeParticle(x, y, z, vx, vy, vz, life, color, size, gravity) {
    for (var i = 0; i < MAXP; i++) {
      if (P[i].life <= 0) {
        var p = P[i];
        p.x = x; p.y = y; p.z = z;
        p.vx = vx; p.vy = vy; p.vz = vz;
        p.life = life; p.max = life;
        p.color = color; p.size = size; p.g = gravity === undefined ? 9 : gravity;
        return p;
      }
    }
    return null;
  }

  var FX = {
    init: function (sc) {
      scene = sc;
      geo = new THREE.BufferGeometry();
      positions = new Float32Array(MAXP * 3);
      colors = new Float32Array(MAXP * 3);
      for (var i = 0; i < MAXP; i++) {
        P.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, color: 0xffffff, size: 1, g: 9 });
        positions[i * 3 + 1] = -999;
        colors[i * 3] = 1; colors[i * 3 + 1] = 1; colors[i * 3 + 2] = 1;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      var mat = new THREE.PointsMaterial({ size: 0.85, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false });
      points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      scene.add(points);

      // sphères de flash
      var fg = new THREE.SphereGeometry(1, 10, 8);
      var fm = new THREE.MeshBasicMaterial({ color: 0xffcc66, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      for (var k = 0; k < 8; k++) {
        var m = new THREE.Mesh(fg, fm.clone());
        m.visible = false;
        m.frustumCulled = false;
        scene.add(m);
        flashPool.push(m);
      }
      return this;
    },

    // gerbe de particules
    burst: function (pos, color, n, spread, speed, size, life) {
      n = n || 10; spread = spread || 0.6; speed = speed || 6; size = size || 1; life = life || 0.7;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, up = Math.random() * 0.9 + 0.15;
        var sp = speed * (0.4 + Math.random() * 0.9);
        makeParticle(pos.x + C.rand(-spread, spread), pos.y + C.rand(0, spread), pos.z + C.rand(-spread, spread),
          Math.cos(a) * sp * 0.5, up * sp, Math.sin(a) * sp * 0.5,
          life * (0.6 + Math.random() * 0.8), color, size, 9);
      }
    },

    explosion: function (pos, scale) {
      scale = scale || 1;
      var f = flashPool.pop();
      if (f) {
        f.position.copy(pos);
        f.scale.setScalar(1.2 * scale);
        f.material.color.setHex(0xffe08a);
        f.material.opacity = 0.95;
        f.userData.t = 0;
        f.userData.dur = 0.42;
        f.userData.scale = 9 * scale;
        f.visible = true;
        flashes.push(f);
      }
      this.burst(pos, 0xff8a2e, 26, 1.2, 9 * scale, 1.3, 0.85);
      this.burst(pos, 0xffe066, 12, 0.8, 12 * scale, 1.0, 0.5);
      this.burst(pos, 0x2a2a2a, 16, 1.4, 4 * scale, 1.6, 1.6);
      // débris
      for (var i = 0; i < Math.min(10, 4 * scale); i++) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(C.rand(0.25, 0.6), C.rand(0.25, 0.6), C.rand(0.25, 0.6)), C.mat(C.choice([0x33383f, 0x6b4a2a, 0x8a8f99])));
        m.position.copy(pos);
        m.userData.v = new THREE.Vector3(C.rand(-7, 7), C.rand(5, 13), C.rand(-7, 7));
        m.userData.r = new THREE.Vector3(C.rand(-6, 6), C.rand(-6, 6), C.rand(-6, 6));
        m.userData.life = C.rand(1.6, 3);
        scene.add(m);
        debris.push(m);
      }
    },

    fire: function (pos, dur) {
      fires.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, dur: dur || 6, acc: 0 });
    },

    tracer: function (from, to, color) {
      var len = from.distanceTo(to);
      if (len < 0.4) return;
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, len), new THREE.MeshBasicMaterial({ color: color || 0xfff2a8, transparent: true, opacity: 0.9 }));
      m.position.copy(from).lerp(to, 0.5);
      m.lookAt(to);
      scene.add(m);
      tracers.push({ m: m, t: 0, dur: 0.07 });
    },

    update: function (dt) {
      var i, p;
      for (i = 0; i < MAXP; i++) {
        p = P[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        p.vy -= p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.1) { p.y = 0.1; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
        var k = p.life / p.max;
        positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
        var c = p.color, fade = Math.max(0, Math.min(1, k * 1.6));
        var r = ((c >> 16) & 255) / 255 * fade, gg = ((c >> 8) & 255) / 255 * fade, b = (c & 255) / 255 * fade;
        if (p.life <= 0) { positions[i * 3 + 1] = -999; r = gg = b = 0; }
        colors[i * 3] = r; colors[i * 3 + 1] = gg; colors[i * 3 + 2] = b;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;

      for (i = flashes.length - 1; i >= 0; i--) {
        var f = flashes[i];
        f.userData.t += dt;
        var t = f.userData.t / f.userData.dur;
        if (t >= 1) {
          f.visible = false;
          flashes.splice(i, 1);
          flashPool.push(f);
          continue;
        }
        f.scale.setScalar(C.lerp(1.2, f.userData.scale, Math.pow(t, 0.45)));
        f.material.opacity = 0.95 * (1 - t);
      }

      for (i = fires.length - 1; i >= 0; i--) {
        var fi = fires[i];
        fi.t += dt;
        fi.acc += dt;
        while (fi.acc > 0.05) {
          fi.acc -= 0.05;
          makeParticle(fi.x + C.rand(-1.2, 1.2), fi.y + 0.4, fi.z + C.rand(-1.2, 1.2),
            C.rand(-0.6, 0.6), C.rand(1.6, 3.6), C.rand(-0.6, 0.6),
            C.rand(0.5, 1.0), C.choice([0xff6a1e, 0xffb03a, 0xff3b0f]), 1.1, 1.5);
          if (Math.random() < 0.4) {
            makeParticle(fi.x + C.rand(-1, 1), fi.y + 1.4, fi.z + C.rand(-1, 1),
              C.rand(-0.5, 0.5), C.rand(1.4, 2.6), C.rand(-0.5, 0.5),
              C.rand(1.4, 2.6), 0x35363a, 2.2, -0.4);
          }
        }
        if (fi.t > fi.dur) fires.splice(i, 1);
      }

      for (i = debris.length - 1; i >= 0; i--) {
        var d = debris[i];
        d.userData.life -= dt;
        d.userData.v.y -= 24 * dt;
        d.position.addScaledVector(d.userData.v, dt);
        d.rotation.x += d.userData.r.x * dt;
        d.rotation.y += d.userData.r.y * dt;
        if (d.position.y < 0.2) { d.position.y = 0.2; d.userData.v.y *= -0.35; d.userData.v.x *= 0.7; d.userData.v.z *= 0.7; }
        if (d.userData.life <= 0) { scene.remove(d); C.dispose(d); debris.splice(i, 1); }
      }

      for (i = tracers.length - 1; i >= 0; i--) {
        var tr = tracers[i];
        tr.t += dt;
        tr.m.material.opacity = Math.max(0, 0.9 * (1 - tr.t / tr.dur));
        if (tr.t >= tr.dur) { scene.remove(tr.m); C.dispose(tr.m); tracers.splice(i, 1); }
      }
    },

    clearFires: function () { fires.length = 0; }
  };

  C.FX = FX;
})();
