// CHAOS 3D - personnage à la troisième personne et caméra
window.C = window.C || {};
(function () {
  'use strict';

  var RADIUS = 0.45, WALK = 4.6, RUN = 8.2, GRAV = 24, JUMP = 8.2;

  function buildBody() {
    var g = new THREE.Group();
    var skin = C.mat(0xd9a077), shirt = C.mat(0xc0392b), pants = C.mat(0x27303d), shoe = C.mat(0x15181e);
    var torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.74, 0.38), shirt);
    torso.position.y = 1.18; g.add(torso);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), skin);
    head.position.y = 1.72; g.add(head);
    var hair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.36), C.mat(0x2a2018));
    hair.position.y = 1.9; g.add(hair);

    function limb(w, h, d, mat, x, y) {
      var pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.y = -h / 2;
      pivot.add(m);
      return pivot;
    }
    var armL = limb(0.17, 0.62, 0.19, shirt, -0.42, 1.5);
    var armR = limb(0.17, 0.62, 0.19, shirt, 0.42, 1.5);
    var legL = limb(0.22, 0.8, 0.24, pants, -0.17, 0.82);
    var legR = limb(0.22, 0.8, 0.24, pants, 0.17, 0.82);
    var footL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), shoe);
    footL.position.set(0, -0.8, 0.06); legL.add(footL);
    var footR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), shoe);
    footR.position.set(0, -0.8, 0.06); legR.add(footR);
    g.add(armL); g.add(armR); g.add(legL); g.add(legR);

    // pistolet dans la main droite
    var gun = new THREE.Group();
    var barrel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.42), C.mat(0x22262e));
    barrel.position.set(0, -0.5, 0.2);
    gun.add(barrel);
    armR.add(gun);
    gun.visible = false;

    g.userData = { armL: armL, armR: armR, legL: legL, legR: legR, gun: gun, torso: torso };
    return g;
  }

  var Player = {
    x: 0, z: 0, y: 0, vy: 0, heading: 0,
    hp: 100, maxHp: 100, ammo: 24, weapon: 'fist',
    onGround: true, phase: 0, speed: 0, alive: true,
    mesh: null, punchT: 0, fireCd: 0, hurtT: 0,

    init: function (scene, spawn) {
      this.mesh = buildBody();
      scene.add(this.mesh);
      this.x = spawn.x; this.z = spawn.z; this.y = 0;
      this.mesh.position.set(this.x, 0, this.z);
      return this;
    },

    setWeapon: function (w) {
      this.weapon = w;
      if (this.mesh) this.mesh.userData.gun.visible = (w === 'pistol');
    },

    hurt: function (n) {
      if (!this.alive) return;
      this.hp = Math.max(0, this.hp - n);
      this.hurtT = 0.35;
      if (this.hp <= 0) { this.alive = false; if (C.Game) C.Game.onPlayerDown(); }
    },

    heal: function (n) { this.hp = Math.min(this.maxHp, this.hp + n); },

    muzzle: function () {
      var f = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      return new THREE.Vector3(this.x, this.y + 1.45, this.z).addScaledVector(f, 0.55);
    },

    forward: function () { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); },

    update: function (dt, input, camYaw) {
      var ud = this.mesh.userData;
      this.fireCd = Math.max(0, this.fireCd - dt);
      this.punchT = Math.max(0, this.punchT - dt);
      this.hurtT = Math.max(0, this.hurtT - dt);

      // direction relative à la caméra
      var fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      var rx = -fz, rz = fx;
      var ix = input.moveX || 0, iz = input.moveZ || 0;
      var mag = Math.min(1, Math.sqrt(ix * ix + iz * iz));
      var mx = 0, mz = 0;
      if (mag > 0.06) {
        var dx = fx * iz + rx * ix, dz = fz * iz + rz * ix;
        var l = Math.sqrt(dx * dx + dz * dz) || 1;
        mx = dx / l; mz = dz / l;
        this.heading = Math.atan2(mx, mz);
      }
      var run = input.run || mag > 0.92;
      var target = mag > 0.06 ? (run ? RUN : WALK) * Math.max(0.45, mag) : 0;
      this.speed = C.lerp(this.speed, target, Math.min(1, dt * 12));

      if (mag > 0.06) {
        var nx = this.x + mx * this.speed * dt;
        var nz = this.z + mz * this.speed * dt;
        var b1 = C.City.blocked(nx, this.z, RADIUS);
        if (!b1) this.x = nx;
        var b2 = C.City.blocked(this.x, nz, RADIUS);
        if (!b2) this.z = nz;
        this.x = C.clamp(this.x, -C.City.HALF - 20, C.City.HALF + 20);
        this.z = C.clamp(this.z, -C.City.HALF - 20, C.City.HALF + 20);
        this.phase += dt * (this.speed * 1.5 + 1);
      } else {
        this.phase = C.lerp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, dt * 6);
      }

      // saut
      if (input.jump && this.onGround) {
        this.vy = JUMP; this.onGround = false;
        input.jump = false;
      }
      if (!this.onGround) {
        this.vy -= GRAV * dt;
        this.y += this.vy * dt;
        if (this.y <= 0) { this.y = 0; this.vy = 0; this.onGround = true; }
      }

      // animation
      var sw = Math.sin(this.phase) * (this.speed > 1 ? 0.85 : 0.35);
      ud.legL.rotation.x = sw;
      ud.legR.rotation.x = -sw;
      ud.armL.rotation.x = -sw * 0.8;
      ud.armR.rotation.x = this.punchT > 0 ? -1.6 * (this.punchT / 0.28) : sw * 0.8;
      ud.armR.rotation.z = 0;
      ud.torso.rotation.y = 0;

      this.mesh.position.set(this.x, this.y + Math.abs(Math.sin(this.phase)) * 0.03, this.z);
      this.mesh.rotation.y = this.heading;
      this.mesh.visible = true;
    }
  };

  var Cam = {
    yaw: 0, pitch: 0.21, dist: 5.9, camYaw: 0, curDist: 5.9,
    target: new THREE.Vector3(), look: new THREE.Vector3(),
    shakeT: 0, shakeAmt: 0,

    reset: function (yaw) {
      this.yaw = yaw || 0;
      this.camYaw = yaw || 0;
      this.pitch = 0.21;
      this.curDist = this.dist;
    },

    shake: function (a) { this.shakeAmt = Math.min(1.2, this.shakeAmt + a); },

    update: function (dt, camera, opts) {
      // opts: {x,y,z, mode:'foot'|'car', heading, look:{dx,dy}, sens}
      var sens = opts.sens || 0.0035;
      this.yaw -= opts.look.dx * sens;
      this.pitch = C.clamp(this.pitch + opts.look.dy * sens, -0.15, 1.05);
      this.look.dx = 0; this.look.dy = 0;

      var desiredYaw, dist, height, lookAhead;
      var portrait = (camera.aspect || 1.6) < 1 ? 1.26 : 1;
      if (opts.mode === 'car') {
        desiredYaw = opts.heading + Math.PI + this.yaw;
        dist = 9.2 * portrait; height = 2.6 * (portrait > 1 ? 1.1 : 1); lookAhead = 1.5;
      } else {
        desiredYaw = this.yaw;
        dist = 5.9 * portrait; height = 2.25 * (portrait > 1 ? 1.1 : 1); lookAhead = 1.35;
      }
      // lissage de l'angle
      var diff = C.wrapAngle(desiredYaw - this.camYaw);
      this.camYaw += diff * Math.min(1, dt * (opts.mode === 'car' ? 6 : 18));

      this.curDist = C.lerp(this.curDist, dist, Math.min(1, dt * 5));
      var cd = this.curDist * Math.cos(this.pitch);
      var px = opts.x + Math.sin(this.camYaw) * cd;
      var pz = opts.z + Math.cos(this.camYaw) * cd;
      var py = opts.y + height + this.curDist * Math.sin(this.pitch);

      // éviter de traverser les murs
      var tries = 0;
      while (tries < 6 && C.City.blocked(px, pz, 0.9)) {
        this.curDist *= 0.72;
        cd = this.curDist * Math.cos(this.pitch);
        px = opts.x + Math.sin(this.camYaw) * cd;
        pz = opts.z + Math.cos(this.camYaw) * cd;
        py = opts.y + height + this.curDist * Math.sin(this.pitch);
        tries++;
      }
      py = Math.max(py, 0.9);

      this.target.set(opts.x, opts.y + lookAhead, opts.z);
      camera.position.lerp(new THREE.Vector3(px, py, pz), Math.min(1, dt * 9));
      if (this.shakeAmt > 0.001) {
        this.shakeAmt *= Math.pow(0.001, dt);
        camera.position.x += C.rand(-1, 1) * this.shakeAmt * 0.5;
        camera.position.y += C.rand(-1, 1) * this.shakeAmt * 0.5;
      }
      camera.lookAt(this.target);
    }
  };

  C.Player = Player;
  C.Cam = Cam;
})();
