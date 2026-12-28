// CHAOS 3D - personnage à la troisième personne et caméra
window.C = window.C || {};
(function () {
  'use strict';

  var RADIUS = 0.45, WALK = 4.6, RUN = 8.2, GRAV = 24, JUMP = 8.2;
  var _camPos = new THREE.Vector3();

  function buildBody() {
    var g = new THREE.Group();
    var skin = C.mat(0xd9a077), shirt = C.mat(0xc0392b), pants = C.mat(0x27303d), shoe = C.mat(0x15181e);
    // silhouette de secours (le temps que le vrai modele arrive) : proportions humaines
    var chest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.5, 0.3), shirt);
    chest.position.y = 1.36; g.add(chest);
    var waist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.26), shirt);
    waist.position.y = 0.98; g.add(waist);
    var torso = chest;
    var neck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), skin);
    neck.position.y = 1.63; g.add(neck);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), skin);
    head.position.y = 1.82; g.add(head);
    var hair = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), C.mat(0x2a2018));
    hair.position.y = 1.96; g.add(hair);

    function limb(w, h, d, mat, x, y) {
      var pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.y = -h / 2;
      pivot.add(m);
      return pivot;
    }
    var armL = limb(0.14, 0.6, 0.15, shirt, -0.34, 1.55);
    var armR = limb(0.14, 0.6, 0.15, shirt, 0.34, 1.55);
    var legL = limb(0.18, 0.84, 0.2, pants, -0.13, 0.86);
    var legR = limb(0.18, 0.84, 0.2, pants, 0.13, 0.86);
    var footL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), shoe);
    footL.position.set(0, -0.84, 0.06); legL.add(footL);
    var footR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), shoe);
    footR.position.set(0, -0.84, 0.06); legR.add(footR);
    g.add(armL); g.add(armR); g.add(legL); g.add(legR);

    // armes tenues dans la main droite (canon vers le bas dans l'espace du bras)
    var models = C.Weapons.models();
    var hand = new THREE.Group();
    hand.position.set(0, -0.56, 0.05);
    armR.add(hand);
    var weaponMeshes = {};
    for (var k in models) {
      if (!models[k]) continue;
      models[k].visible = false;
      hand.add(models[k]);
      weaponMeshes[k] = models[k];
    }

    g.userData = {
      armL: armL, armR: armR, legL: legL, legR: legR,
      hand: hand, weapons: weaponMeshes, torso: torso
    };
    var shq = C.Render.shadowQuad(1.15, 1.15);
    shq.position.y = 0.02;
    shq.userData.isShadow = true;
    g.add(shq);

    return g;
  }

  var Player = {
    x: 0, z: 0, y: 0, vy: 0, heading: 0,
    hp: 100, maxHp: 100, ammo: 24, shells: 0, rockets: 0, snipe: 0, weapon: 'fist',
    onGround: true, phase: 0, speed: 0, alive: true,
    mesh: null, char: null, punchT: 0, fireCd: 0, hurtT: 0,

    attachChar: function () {
      if (this.char || !C.Chars || !C.Chars.ready || !this.mesh) return;
      var c = C.Chars.make(C.Chars.playerId, true);
      if (!c) return;
      this.char = c;
      var root = c.root;
      var ud = this.mesh.userData;
      // l'arme passe dans la main droite du personnage
      if (ud.hand) {
        var bone = C.Chars.handBone(root);
        if (bone) {
          ud.hand.parent.remove(ud.hand);
          bone.add(ud.hand);
          ud.hand.position.set(0, 0.02, 0.02);
          ud.hand.rotation.set(Math.PI * 0.85, 0, 0);
          ud.hand.scale.setScalar(0.6);
        }
      }
      this.mesh.add(root);
      // on cache les cubes
      for (var i = 0; i < this.mesh.children.length; i++) {
        var ch = this.mesh.children[i];
        if (ch === root || ch.userData.isShadow) continue;
        ch.visible = false;
      }
    },

    init: function (scene, spawn) {
      this.mesh = buildBody();
      scene.add(this.mesh);
      this.x = spawn.x; this.z = spawn.z; this.y = 0;
      this.mesh.position.set(this.x, 0, this.z);
      return this;
    },

    setWeapon: function (w) {
      this.weapon = w;
      if (!this.mesh) return;
      var ud = this.mesh.userData;
      for (var k in ud.weapons) ud.weapons[k].visible = (k === w);
    },

    hurt: function (n) {
      if (!this.alive) return;
      this.hp = Math.max(0, this.hp - n);
      this.hurtT = 0.35;
      if (this.hp <= 0) { this.alive = false; if (C.Game) C.Game.onPlayerDown(this.deathReason || 'Tu es tombe'); }
    },

    heal: function (n) { this.hp = Math.min(this.maxHp, this.hp + n); },

    muzzle: function () {
      var f = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      var up = (this.weapon === 'rocket' || this.weapon === 'sniper') ? 1.5 : 1.42;
      return new THREE.Vector3(this.x, this.y + up, this.z).addScaledVector(f, 0.6);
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
      var run = !!input.run;
      var target = mag > 0.06 ? (run ? RUN : WALK) * Math.max(0.45, mag) : 0;
      this.speed = C.lerp(this.speed, target, Math.min(1, dt * 12));

      if (mag > 0.06) {
        var nx = this.x + mx * this.speed * dt;
        var nz = this.z + mz * this.speed * dt;
        var b1 = C.City.blocked(nx, this.z, RADIUS);
        var c1 = C.Cars ? C.Cars.solidAt(nx, this.z, RADIUS * 0.9) : null;
        if (!b1 && !c1) this.x = nx;
        var b2 = C.City.blocked(this.x, nz, RADIUS);
        var c2 = C.Cars ? C.Cars.solidAt(this.x, nz, RADIUS * 0.9) : null;
        if (!b2 && !c2) this.z = nz;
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

      // personnages animes : animation du modele a la place des cubes
      if (this.char) {
        var ck = !this.onGround ? 'walk' : (this.speed > 5.5 ? 'run' : (this.speed > 0.35 ? 'walk' : 'idle'));
        C.Chars.play(this.char, ck, 0.16);
        if (this.char.cur) this.char.cur.timeScale = this.speed > 5.5 ? 1.0 : 0.85 + this.speed * 0.12;
        this.char.mixer.update(dt);
      }

      // animation
      var sw = Math.sin(this.phase) * (this.speed > 1 ? 0.85 : 0.35);
      ud.legL.rotation.x = sw;
      ud.legR.rotation.x = -sw;
      ud.armL.rotation.x = -sw * 0.8;
      var armed = this.weapon !== 'fist';
      if (armed) {
        // arme tenue à l'épaule, ça ne balance pas
        ud.armR.rotation.x = -1.42 + Math.sin(this.phase * 2) * 0.04;
        ud.armR.rotation.z = 0;
      } else {
        ud.armR.rotation.x = this.punchT > 0 ? -1.6 * (this.punchT / 0.28) : sw * 0.8;
        ud.armR.rotation.z = 0;
      }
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
      // un geste volontaire seulement : sinon la caméra ne bouge pas d'un poil
      var dx = opts.look.dx || 0, dy = opts.look.dy || 0;
      if (!C.Input.lookGesture && !C.Input.pointerLocked && C.Input.touch) { dx = 0; dy = 0; }
      dx = C.clamp(dx, -90, 90);
      dy = C.clamp(dy, -90, 90);
      this.yaw = C.wrapAngle(this.yaw - dx * sens);
      this.pitch = C.clamp(this.pitch + dy * sens, -0.12, 1.0);
      opts.look.dx = 0; opts.look.dy = 0;

      var room = C.City.roomAt ? C.City.roomAt(opts.x, opts.z) : null;
      var desiredYaw, dist, height, lookAhead;
      var portrait = (camera.aspect || 1.6) < 1 ? 1.26 : 1;
      var cine = !!this.cinema;
      if (opts.mode === 'car') {
        desiredYaw = opts.heading + Math.PI + this.yaw;
        dist = (cine ? 12.4 : 11.4) * portrait;
        height = (cine ? 3.15 : 3.0) * (portrait > 1 ? 1.12 : 1);
        lookAhead = cine ? 2.6 : 2.2;
      } else if (room) {
        // en intérieur : cadrage un peu plus large et plus haut
        desiredYaw = this.yaw;
        dist = 5.4; height = 2.4; lookAhead = 1.3;
      } else if (cine) {
        // à pied : plus près, plus bas, épaule
        desiredYaw = this.yaw;
        dist = 4.7 * portrait; height = 1.85 * (portrait > 1 ? 1.08 : 1); lookAhead = 1.45;
      } else {
        desiredYaw = this.yaw;
        dist = 5.9 * portrait; height = 2.25 * (portrait > 1 ? 1.1 : 1); lookAhead = 1.35;
      }
      // lissage de l'angle
      var diff = C.wrapAngle(desiredYaw - this.camYaw);
      var maxStep = dt * (opts.mode === 'car' ? (cine ? 4.2 : 6) : (cine ? 12 : 16));
      this.camYaw = C.wrapAngle(this.camYaw + diff * Math.min(1, maxStep));

      this.curDist = C.lerp(this.curDist, dist, Math.min(1, dt * (cine ? 3.6 : 5)));
      var pit = room ? Math.max(this.pitch, 0.30) : this.pitch;
      var cd = this.curDist * Math.cos(pit);
      var px = opts.x + Math.sin(this.camYaw) * cd;
      var pz = opts.z + Math.cos(this.camYaw) * cd;
      var py = opts.y + height + this.curDist * Math.sin(pit);

      if (room) {
        // la caméra reste dans la pièce ; si elle est coincée, elle remonte un peu
        px = C.clamp(px, room.minX + 0.5, room.maxX - 0.5);
        pz = C.clamp(pz, room.minZ + 0.5, room.maxZ - 0.5);
        var realD = C.dist(px, pz, opts.x, opts.z);
        py += Math.max(0, cd - realD) * 0.35;
        py = Math.min(py, room.h - 0.3);
      } else {
        // éviter de traverser les murs
        var tries = 0;
        while (tries < 6 && C.City.blocked(px, pz, 0.9)) {
          this.curDist *= 0.72;
          cd = this.curDist * Math.cos(pit);
          px = opts.x + Math.sin(this.camYaw) * cd;
          pz = opts.z + Math.cos(this.camYaw) * cd;
          py = opts.y + height + this.curDist * Math.sin(pit);
          tries++;
        }
      }
      py = Math.max(py, 0.9);

      this.target.set(opts.x, opts.y + lookAhead, opts.z);
      _camPos.set(px, py, pz);
      camera.position.lerp(_camPos, Math.min(1, dt * (cine ? 6.5 : 9)));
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
