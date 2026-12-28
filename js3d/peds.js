// CHAOS 3D - piétons : foule instanciée, promenade, panique, réactions
window.C = window.C || {};
(function () {
  'use strict';

  var MAX = 26;

  var PARTS = [
    { key: 'torso', w: 0.62, h: 0.72, d: 0.36, ox: 0, oy: 1.2, swing: 0 },
    { key: 'head', w: 0.34, h: 0.34, d: 0.32, ox: 0, oy: 1.74, swing: 0 },
    { key: 'legL', w: 0.2, h: 0.78, d: 0.22, ox: -0.16, oy: 0.82, swing: 1 },
    { key: 'legR', w: 0.2, h: 0.78, d: 0.22, ox: 0.16, oy: 0.82, swing: 1 },
    { key: 'armL', w: 0.16, h: 0.6, d: 0.18, ox: -0.4, oy: 1.46, swing: 1 },
    { key: 'armR', w: 0.16, h: 0.6, d: 0.18, ox: 0.4, oy: 1.46, swing: 1 }
  ];

  var _pos = new THREE.Vector3(), _q = new THREE.Quaternion(),
      _e = new THREE.Euler(0, 0, 0, 'YXZ'), _sc = new THREE.Vector3(), _m = new THREE.Matrix4(),
      _zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);

  var SKIN = [0xd9a077, 0xa9744f, 0x8a5a3b, 0xe6bb98, 0x6b4227];
  var SHIRT = [0x3b6ea8, 0xc0392b, 0x2f8f5b, 0xd8b23a, 0x8f4fd9, 0xdddddd, 0x2b2f38, 0xd97a3a, 0x4fb8c9];
  var PANTS = [0x27303d, 0x3a3f49, 0x5a4632, 0x1f2937];

  function Peds_init() {}

  var Peds = {
    MAX: MAX,
    list: [], parts: {}, meshes: [], chars: [], animCap: 0, scene: null, city: null,
    alertT: 0, alertX: 0, alertZ: 0, screamCd: 0,

    init: function (scene, city) {
      this.scene = scene; this.city = city;
      this.list = [];
      var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      for (var i = 0; i < PARTS.length; i++) {
        var p = PARTS[i];
        var im = new THREE.InstancedMesh(C.unitBox(), mat, MAX);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false;
        im.castShadow = false;
        // couleur par instance
        var col = new THREE.Color(0xffffff);
        for (var k = 0; k < MAX; k++) im.setColorAt(k, col);
        scene.add(im);
        this.parts[p.key] = im;
        this.meshes.push(im);
      }
      // tache d'ombre au sol sous chaque pieton
      var shGeo = new THREE.PlaneGeometry(0.95, 0.95);
      shGeo.rotateX(-Math.PI / 2);
      var shMat = new THREE.MeshBasicMaterial({ map: C.Render.shadowTex, transparent: true, depthWrite: false, opacity: 0.7 });
      var shIm = new THREE.InstancedMesh(shGeo, shMat, MAX);
      shIm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      shIm.frustumCulled = false;
      shIm.renderOrder = 3;
      scene.add(shIm);
      this.shadow = shIm;

      for (var n = 0; n < MAX; n++) this.list.push(this.makePed(n));
      this.placeAll(true);
      return this;
    },

    setMax: function (n) {
      // qualité basse : on cache les piétons en trop
      this.maxWanted = n;
      this.active = this.animCap > 0 ? Math.max(2, Math.min(this.animCap, n)) : Math.max(6, Math.min(MAX, n));
      if (this.animCap > 0) this.attachChars();
    },

    // nombre de pietons qui ont un vrai personnage anime (0 = silhouettes simples)
    setAnimCap: function (n) {
      this.animCap = Math.max(0, n | 0);
      if (this.maxWanted !== undefined) this.setMax(this.maxWanted);
      if (this.animCap > 0) this.attachChars();
    },

    attachChars: function () {
      if (!C.Chars || !C.Chars.ready || !this.scene) return;
      var n = Math.min(this.active || MAX, this.list.length);
      for (var i = 0; i < n; i++) {
        var p = this.list[i];
        if (p.char) continue;
        var c = C.Chars.make(C.Chars.ids[i % C.Chars.ids.length], true);
        if (!c) continue;
        p.char = c;
        c.root.position.set(p.x, 0, p.z);
        c.root.rotation.y = p.h;
        this.scene.add(c.root);
        this.meshes.push(c.root);
        this.chars.push(c);
        for (var k in this.parts) this.parts[k].setMatrixAt(p.id, _zero);
      }
      for (var k2 in this.parts) this.parts[k2].instanceMatrix.needsUpdate = true;
    },

    makePed: function (id) {
      return {
        id: id, x: 0, z: 0, y: 0, h: 0, speed: 1.5, phase: Math.random() * 6,
        state: 'walk', block: null, wp: 0, dir: Math.random() < 0.5 ? 1 : -1,
        off: C.rand(-1.4, 1.4), dead: 0, alive: true, panic: 0, target: null,
        skin: SKIN[id % SKIN.length],
        shirt: SHIRT[id % SHIRT.length],
        pants: PANTS[id % PANTS.length],
        dodging: 0
      };
    },

    placeAll: function (initial) {
      var px = C.Player.x, pz = C.Player.z;
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i];
        this.placeNear(p, px, pz, initial ? 200 : 150);
      }
    },

    placeNear: function (ped, px, pz, maxD) {
      for (var t = 0; t < 30; t++) {
        var bi = Math.floor(Math.random() * C.City.GRID);
        var bj = Math.floor(Math.random() * C.City.GRID);
        var cx = C.City.blockCenter(bi), cz = C.City.blockCenter(bj);
        var d = C.dist(cx, cz, px, pz);
        if (d < 20 || d > maxD) continue;
        var side = Math.floor(Math.random() * 4);
        var r = 18 + ped.off;
        var x = side === 0 ? cx + r : (side === 1 ? cx - r : cx + C.rand(-r, r));
        var z = side === 0 ? cz + C.rand(-r, r) : (side === 1 ? cz + C.rand(-r, r) : (side === 2 ? cz + r : cz - r));
        if (C.City.blocked(x, z, 0.5)) continue;
        ped.block = { cx: cx, cz: cz };
        ped.wp = side;
        ped.x = x; ped.z = z;
        ped.h = Math.random() * Math.PI * 2;
        ped.state = 'walk';
        ped.dead = 0; ped.alive = true; ped.panic = 0; ped.hp = 34;
        ped.speed = C.rand(1.1, 1.9);
        this.colorize(ped);
        return;
      }
      ped.x = px + C.rand(-60, 60); ped.z = pz + C.rand(-60, 60);
    },

    colorize: function (ped) {
      var i = ped.id;
      var col = new THREE.Color();
      col.setHex(ped.skin); this.parts.head.setColorAt(i, col);
      col.setHex(ped.shirt); this.parts.torso.setColorAt(i, col);
      this.parts.armL.setColorAt(i, col); this.parts.armR.setColorAt(i, col);
      col.setHex(ped.pants); this.parts.legL.setColorAt(i, col); this.parts.legR.setColorAt(i, col);
      for (var k in this.parts) this.parts[k].instanceColor.needsUpdate = true;
    },

    // attaque de panique autour d'un point (coup de feu, explosion, voiture folle)
    panicAt: function (x, z, radius) {
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i];
        if (p.dead) continue;
        if (C.dist2(p.x, p.z, x, z) < radius * radius) {
          p.panic = Math.max(p.panic, 4 + Math.random() * 3);
          p.state = 'panic';
        }
      }
      if (C.Game && C.Game.audio && Math.random() < 0.5) {
        if (this.screamCd <= 0) {
          this.screamCd = 0.7;
          C.Game.audio.tone(C.rand(420, 620), 0.22, 'sawtooth', 0.028, C.rand(700, 900));
        }
      }
    },

    damage: function (ped, dmg) {
      if (!ped || ped.dead) return;
      if (ped.hp === undefined) ped.hp = 34;
      ped.hp -= dmg;
      ped.panic = 6;
      ped.state = 'panic';
      if (ped.hp <= 0) { this.kill(ped); return; }
      C.FX.burst(new THREE.Vector3(ped.x, 1.1, ped.z), 0x9b1b1b, 5, 0.3, 3, 0.6, 0.45);
    },

    kill: function (ped, dirX, dirZ) {
      if (!ped || ped.dead) return;
      ped.dead = 0.001;
      ped.alive = false;
      var pos = new THREE.Vector3(ped.x, 1.1, ped.z);
      C.FX.burst(pos, 0x9b1b1b, 12, 0.5, 5, 0.9, 0.8);
      if (C.Game) { C.Game.addChaos(6); C.Game.onKill(); }
      this.panicAt(ped.x, ped.z, 30);
    },

    // renversé par une voiture
    carHit: function (x, z, speed) {
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i];
        if (p.dead) continue;
        if (C.dist2(p.x, p.z, x, z) < 2.6) {
          if (Math.abs(speed) > 6) this.kill(p);
          else { p.panic = 5; p.state = 'panic'; }
        }
      }
    },

    // tir : renvoie le point d'impact le plus proche sur un piéton
    raycast: function (from, dir, maxDist) {
      var best = null, bestT = maxDist;
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i];
        if (p.dead) continue;
        var ox = p.x - from.x, oz = p.z - from.z;
        var t = ox * dir.x + oz * dir.z;
        if (t < 0.2 || t > bestT) continue;
        var cx = from.x + dir.x * t, cz = from.z + dir.z * t;
        var perp = C.dist2(cx, cz, p.x, p.z);
        if (perp < 0.55 * 0.55) { bestT = t; best = p; }
      }
      return best ? { ped: best, dist: bestT } : null;
    },

    update: function (dt) {
      this.screamCd -= dt;
      var px = C.Player.x, pz = C.Player.z;
      var active = this.active || MAX;
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i];
        if (i >= active) { this.hide(p); continue; }
        if (p.dead) {
          p.dead += dt;
          if (p.dead > 7) { this.placeNear(p, px, pz, 160); }
          this.writeMatrices(p);
          continue;
        }
        this.think(p, dt, px, pz);
        this.writeMatrices(p);
      }
      for (var kk in this.parts) this.parts[kk].instanceMatrix.needsUpdate = true;
      for (var ci = 0; ci < this.chars.length; ci++) this.chars[ci].mixer.update(dt);
      // respawn lointain
      for (var j = 0; j < this.list.length; j++) {
        var q = this.list[j];
        if (q.dead) continue;
        if (C.dist2(q.x, q.z, px, pz) > 190 * 190) this.placeNear(q, px, pz, 120);
      }
    },

    think: function (p, dt, px, pz) {
      p.panic = Math.max(0, p.panic - dt);
      var speed = p.speed;
      var tx, tz;

      if (p.panic > 0) {
        var ax = p.x - px, az = p.z - pz;
        var l = Math.sqrt(ax * ax + az * az) || 1;
        tx = p.x + (ax / l) * 6;
        tz = p.z + (az / l) * 6;
        speed = 4.6;
        p.state = 'panic';
      } else {
        p.state = 'walk';
        if (!p.block) p.block = { cx: C.City.blockCenter(0), cz: C.City.blockCenter(0) };
        var r = 18 + p.off;
        var corners = [
          [p.block.cx + r, p.block.cz + r],
          [p.block.cx - r, p.block.cz + r],
          [p.block.cx - r, p.block.cz - r],
          [p.block.cx + r, p.block.cz - r]
        ];
        var c = corners[p.wp % 4];
        tx = c[0]; tz = c[1];
        if (C.dist2(p.x, p.z, tx, tz) < 1.6) {
          p.wp = (p.wp + p.dir + 4) % 4;
          c = corners[p.wp % 4];
          tx = c[0]; tz = c[1];
        }
      }

      var dx = tx - p.x, dz = tz - p.z;
      var dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var nx = p.x + (dx / dl) * speed * dt;
      var nz = p.z + (dz / dl) * speed * dt;

      // esquive des voitures qui arrivent
      var car = C.Cars.threatNear ? C.Cars.threatNear(p.x, p.z, 7) : null;
      if (car) {
        var sx = p.x - car.x, sz = p.z - car.z;
        var sl = Math.sqrt(sx * sx + sz * sz) || 1;
        nx += (sx / sl) * 9 * dt;
        nz += (sz / sl) * 9 * dt;
        if (p.panic <= 0) p.panic = 1.6;
      }

      // évite les murs
      if (C.City.blocked(nx, p.z, 0.42)) nx = p.x;
      if (C.City.blocked(p.x, nz, 0.42)) nz = p.z;
      if (C.City.blocked(nx, nz, 0.42)) {
        p.dir *= -1;
        p.wp = (p.wp + 2) % 4;
        nx = p.x; nz = p.z;
      }
      var mvx = nx - p.x, mvz = nz - p.z;
      p.x = C.clamp(nx, -C.City.HALF - 15, C.City.HALF + 15);
      p.z = C.clamp(nz, -C.City.HALF - 15, C.City.HALF + 15);
      if (mvx * mvx + mvz * mvz > 1e-6) p.h = Math.atan2(mvx, mvz);
      p.phase += dt * speed * 3.4;
    },

    hide: function (p) {
      if (p.char) { p.char.root.visible = false; return; }
      for (var k in this.parts) this.parts[k].setMatrixAt(p.id, _zero);
      if (this.shadow) this.shadow.setMatrixAt(p.id, _zero);
      for (var k2 in this.parts) this.parts[k2].instanceMatrix.needsUpdate = true;
    },

    syncChar: function (p) {
      var c = p.char;
      var r = c.root;
      r.visible = true;
      r.position.set(p.x, 0, p.z);
      r.rotation.set(0, p.h, 0);
      if (p.dead) {
        var f = Math.min(1, p.dead / 0.4);
        r.rotation.x = -f * 1.35;
        r.position.y = 0.16 * f;
        C.Chars.play(c, 'idle', 0.2);
        return;
      }
      if (p.state === 'panic') {
        C.Chars.play(c, 'run', 0.14);
        if (c.cur) c.cur.timeScale = 1.15;
      } else if (p.state === 'walk') {
        C.Chars.play(c, 'walk', 0.16);
        if (c.cur) c.cur.timeScale = 0.85 + (p.speed || 1.4) * 0.16;
      } else {
        C.Chars.play(c, 'idle', 0.2);
      }
    },

    writeMatrices: function (p) {
      if (p.char) { this.syncChar(p); return; }
      var ch = Math.cos(p.h), sh = Math.sin(p.h);
      var s = Math.sin(p.phase) * (p.state === 'panic' ? 1.6 : 0.85);
      var fall = p.dead ? Math.min(1, p.dead / 0.4) * (Math.PI / 2) : 0;
      var cf = Math.cos(fall), sf = Math.sin(fall);

      for (var i = 0; i < PARTS.length; i++) {
        var part = PARTS[i];
        var im = this.parts[part.key];
        var swing = 0;
        if (part.swing) {
          if (part.key === 'legL') swing = s;
          else if (part.key === 'legR') swing = -s;
          else if (part.key === 'armL') swing = p.state === 'panic' ? -2.2 : -s * 0.7;
          else if (part.key === 'armR') swing = p.state === 'panic' ? -2.2 : s * 0.7;
        }
        var cy = part.oy, lz = 0;
        if (part.swing) {
          var half = part.h / 2;
          cy = part.oy - half * Math.cos(swing);
          lz = -half * Math.sin(swing);
        }
        // bascule (chute) autour de l'axe X local
        var y2 = cy * cf - lz * sf;
        var z2 = cy * sf + lz * cf;
        var wx = part.ox * ch + z2 * sh;
        var wz = -part.ox * sh + z2 * ch;
        _pos.set(p.x + wx, Math.max(0.14, y2 + (p.dead ? 0.16 : 0)), p.z + wz);
        _e.set(swing + fall, p.h, 0, 'YXZ');
        _q.setFromEuler(_e);
        _sc.set(part.w, part.h, part.d);
        _m.compose(_pos, _q, _sc);
        im.setMatrixAt(p.id, _m);
      }
      if (this.shadow) {
        _pos.set(p.x, 0.025, p.z);
        _e.set(0, 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        _sc.set(1, 1, 1);
        _m.compose(_pos, _q, _sc);
        this.shadow.setMatrixAt(p.id, _m);
        this.shadow.instanceMatrix.needsUpdate = true;
      }
    }
  };

  C.Peds = Peds;
})();
