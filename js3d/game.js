// CHAOS 3D - boucle de jeu, actions, sauvegarde
window.C = window.C || {};
(function () {
  'use strict';

  var Audio2 = {
    ctx: null, on: true,
    ensure: function () {
      if (!this.ctx) {
        try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone: function (freq, dur, type, gain, slideTo) {
      if (!this.on) return;
      var ctx = this.ensure();
      if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'square';
      o.frequency.value = freq;
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
      g.gain.value = gain || 0.05;
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur + 0.02);
    },
    noise: function (dur, gain, lp) {
      if (!this.on) return;
      var ctx = this.ensure();
      if (!ctx) return;
      var n = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lp || 900;
      var g = ctx.createGain(); g.gain.value = gain || 0.25;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    },
    shot: function () { this.tone(320, 0.09, 'square', 0.045, 90); this.noise(0.07, 0.12, 2200); },
    punch: function () { this.noise(0.05, 0.09, 500); },
    boom: function () { this.noise(0.6, 0.4, 400); this.tone(70, 0.5, 'sawtooth', 0.09, 28); },
    cash: function () { this.tone(760, 0.08, 'sine', 0.06); setTimeout(function () { C.Game.audio.tone(1080, 0.1, 'sine', 0.05); }, 80); },
    hit: function () { this.tone(180, 0.07, 'sawtooth', 0.05, 70); }
  };

  var Game = {
    scene: null, camera: null, renderer: null, clock: null,
    car: null, paused: false, started: false, dead: false,
    score: 0, fps: 0, frames: 0, fpsT: 0, saveT: 0, missionT: 0,
    touch: false, audio: Audio2, deadT: 0, time: 0,

    init: function () {
      var canvas = document.getElementById('game');
      this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setClearColor(0x8fb8dd);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x8fb8dd);
      this.scene.fog = new THREE.Fog(0x9dc0e0, 160, 470);

      this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 900);
      this.camera.position.set(0, 8, -12);

      var hemi = new THREE.HemisphereLight(0xd6eaff, 0x4a5340, 1.0);
      this.scene.add(hemi);
      var sun = new THREE.DirectionalLight(0xfff4d8, 1.15);
      sun.position.set(140, 210, 90);
      this.scene.add(sun);
      var fill = new THREE.DirectionalLight(0xa8c8ff, 0.35);
      fill.position.set(-120, 90, -140);
      this.scene.add(fill);

      C.Save.load();
      C.UI.init();
      C.City.build(this.scene);
      C.FX.init(this.scene);
      C.Cars.init(this.scene);
      C.Player.init(this.scene, { x: C.City.roadCenter(0), z: 6 });
      C.Cars.populate(C.City, 28);
      C.Missions.init(this.scene, C.City);
      C.Shops.init(C.City);
      C.Police.init(this.scene);
      C.Input.init(canvas, this.onAction.bind(this));
      C.Input.onEscape = this.togglePause.bind(this);
      C.Input.onSwap = this.swapWeapon.bind(this);
      this.touch = C.Input.touch;

      window.addEventListener('resize', this.onResize.bind(this));
      this.bindUI();
      C.UI.titleStats();
      this.clock = new THREE.Clock();
      this.renderer.setAnimationLoop(this.frame.bind(this));
      return this;
    },

    bindUI: function () {
      var self = this;
      document.getElementById('btnPlay').addEventListener('click', function () { self.start(false); });
      var cont = document.getElementById('btnContinue');
      if (C.Save.has()) cont.classList.remove('hidden');
      cont.addEventListener('click', function () { self.start(true); });
      document.getElementById('btnResume').addEventListener('click', function () { self.setPaused(false, 'user'); });
      document.getElementById('btnSave').addEventListener('click', function () { self.saveNow(true); });
      document.getElementById('btnMenu').addEventListener('click', function () {
        self.setPaused(false, 'user');
        self.started = false;
        C.UI.hud(false);
        C.UI.show('title');
        C.UI.titleStats();
      });
      document.getElementById('btnPause').addEventListener('click', function () { self.togglePause(); });
      document.getElementById('btnMute').addEventListener('click', function () {
        self.audio.on = !self.audio.on;
        document.getElementById('btnMute').style.opacity = self.audio.on ? 1 : 0.4;
      });
    },

    onResize: function () {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    },

    start: function (cont) {
      var d = C.Save.data;
      if (cont && d) {
        C.Player.hp = d.health || 100;
        C.Player.ammo = d.ammo === undefined ? 24 : d.ammo;
        this.score = d.best || 0;
        if (d.pos) { C.Player.x = d.pos.x; C.Player.z = d.pos.z; C.Player.heading = d.pos.h || 0; }
        C.Missions.chainDone = d.missionsDone || 0;
        C.Missions.index = d.missionIndex || 0;
      } else {
        C.Save.data.money = C.Save.data.money || 0;
        C.Player.hp = 100; C.Player.ammo = 24;
        C.Missions.chainDone = 0; C.Missions.index = 0;
      }
      C.Player.setWeapon(C.Player.ammo > 0 ? 'pistol' : 'fist');
      C.Player.alive = true; this.dead = false;
      this.car = null;
      C.Player.mesh.visible = true;
      C.Cam.reset(C.Player.heading + Math.PI);
      C.UI.show(null);
      C.UI.hud(true);
      this.started = true;
      this.paused = false;
      C.UI.refresh();
      if (!C.Missions.cur || C.Missions.cur.done) C.Missions.startNext();
      this.audio.ensure();
      if (C.Input.canvas && C.Input.canvas.focus) C.Input.canvas.focus();
    },

    togglePause: function () {
      if (!this.started) return;
      if (C.Shops.isOpen()) { C.Shops.close(); return; }
      this.setPaused(!this.paused, 'user');
    },

    setPaused: function (p, reason) {
      this.paused = p;
      if (p) {
        if (document.pointerLockElement) document.exitPointerLock();
        if (reason === 'user') {
          C.UI.show('pause');
          var s = C.Save.data.stats;
          document.getElementById('pauseStats').textContent =
            'Argent ' + C.fmt(C.Save.data.money) + ' $ · Missions ' + C.Missions.chainDone +
            ' · Détruits ' + s.destroyed + ' · Cibles ' + s.kills;
        }
      } else {
        if (C.UI.el.pauseScreen && !C.Shops.isOpen()) C.UI.show(null);
      }
    },

    frame: function () {
      var dt = Math.min(0.05, this.clock.getDelta());
      this.frames++; this.fpsT += dt;
      if (this.fpsT >= 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
      if (this.started && !this.paused) this.update(dt);
      else { C.FX.update(dt * 0.25); }
      this.renderer.render(this.scene, this.camera);
    },

    update: function (dt) {
      this.time += dt;
      var input = C.Input.sample(!!this.car);

      if (this.car) {
        C.Cars.update(dt, this.car, input);
        C.Player.x = this.car.x; C.Player.z = this.car.z; C.Player.heading = this.car.heading;
        C.UI.speedo(this.car.speed);
      } else {
        C.Cars.update(dt, null, input);
        if (!this.dead) C.Player.update(dt, input, C.Cam.camYaw);
        C.UI.speedo(null);
      }

      C.Cam.update(dt, this.camera, {
        x: this.car ? this.car.x : C.Player.x,
        y: this.car ? 1.2 : C.Player.y,
        z: this.car ? this.car.z : C.Player.z,
        mode: this.car ? 'car' : 'foot',
        heading: this.car ? this.car.heading : C.Player.heading,
        look: C.Input.look
      });

      C.Missions.update(dt);
      C.Police.update(dt);
      C.FX.update(dt);

      if (C.Input.consumeFire()) this.attack();

      this.updateInteractions();
      this.afterUpdate(dt);
    },

    updateInteractions: function () {
      if (this.car) { C.UI.prompt('<b>E</b> · SORTIR DU VÉHICULE'); return; }
      if (this.dead) { C.UI.prompt(null); return; }
      var shop = C.Shops.nearest(C.Player.x, C.Player.z);
      if (shop) {
        C.UI.prompt('<b>E</b> · ENTRER · ' + shop.name);
        this.nearShop = shop;
        return;
      }
      this.nearShop = null;
      var car = C.Cars.nearest(C.Player.x, C.Player.z, 4.2);
      if (car) {
        this.nearCar = car;
        C.UI.prompt('<b>E</b> · CONDUIRE LA VOITURE');
      } else {
        this.nearCar = null;
        C.UI.prompt(null);
      }
    },

    afterUpdate: function (dt) {
      this.missionT += dt;
      if (this.missionT > 0.2) {
        this.missionT = 0;
        C.UI.refreshMission();
        C.UI.refresh();
      }
      C.UI.update(dt);
      C.Save.data.stats.distance += (this.car ? Math.abs(this.car.speed) : C.Player.speed) * dt;
      this.saveT += dt;
      if (this.saveT > 8) { this.saveT = 0; this.saveNow(false); }
      if (this.dead) {
        this.deadT -= dt;
        if (this.deadT <= 0) this.respawn();
      }
    },

    // ---------- actions ----------
    onAction: function () {
      if (!this.started || this.paused || C.Shops.isOpen() || this.dead) return;
      if (this.car) { this.exitCar(); return; }
      if (this.nearShop) { C.Shops.openShop(this.nearShop); return; }
      if (this.nearCar) { this.enterCar(this.nearCar); return; }
      // sinon : petit coup de poing au cas où
    },

    enterCar: function (car) {
      if (!car || car.wrecked) return;
      this.car = car;
      car.driver = true;
      C.Player.mesh.visible = false;
      C.UI.prompt('<b>E</b> · SORTIR DU VÉHICULE');
      C.Save.data.stats.cars = C.Save.data.stats.cars || 0;
      this.audio.tone(180, 0.1, 'square', 0.04, 120);
    },

    exitCar: function () {
      if (!this.car) return;
      var c = this.car;
      c.driver = false;
      var side = new THREE.Vector3(Math.cos(c.heading), 0, -Math.sin(c.heading));
      var px = c.x + side.x * 2.6, pz = c.z + side.z * 2.6;
      if (C.City.blocked(px, pz, 0.5)) { px = c.x - side.x * 2.6; pz = c.z - side.z * 2.6; }
      C.Player.x = px; C.Player.z = pz; C.Player.y = 0; C.Player.onGround = true;
      C.Player.heading = c.heading;
      C.Player.mesh.visible = true;
      this.car = null;
      C.Cam.reset(c.heading + Math.PI);
      C.UI.speedo(null);
    },

    swapWeapon: function () {
      if (C.Player.weapon === 'pistol') { C.Player.setWeapon('fist'); C.UI.toast('Poings', 900); }
      else if (C.Player.ammo > 0) { C.Player.setWeapon('pistol'); C.UI.toast('Pistolet', 900); }
      else C.UI.toast('Plus de munitions', 1200);
    },

    attack: function () {
      if (this.dead || this.paused || this.car) return;
      if (C.Player.weapon === 'pistol' && C.Player.ammo > 0 && C.Player.fireCd <= 0) {
        C.Player.fireCd = 0.16;
        C.Player.ammo--;
        this.audio.shot();
        C.Cam.shake(0.06);
        var from = C.Player.muzzle();
        var dir = this.aim(from);
        var ray = new THREE.Raycaster(from, dir, 0.4, 110);
        var hits = ray.intersectObjects(this.targets(), true);
        var end = from.clone().addScaledVector(dir, 90);
        if (hits.length) {
          var h = hits[0];
          end = h.point.clone();
          var ref = this.hitRef(h.object);
          if (ref && ref.hittable) C.Missions.hit(ref.hittable, 22);
          else if (ref && ref.car) {
            C.Cars.damage(ref.car, 20);
            this.addChaos(2);
          }
        }
        C.FX.tracer(from, end, 0xfff2a8);
        if (C.Player.ammo === 0) { C.Player.setWeapon('fist'); C.UI.toast('Plus de munitions · achète-en au magasin', 2000); }
      } else if (C.Player.fireCd <= 0) {
        C.Player.fireCd = 0.42;
        C.Player.punchT = 0.28;
        this.audio.punch();
        var f2 = C.Player.muzzle();
        var d2 = this.aim(f2);
        var ray2 = new THREE.Raycaster(f2, d2, 0.2, 2.9);
        var hits2 = ray2.intersectObjects(this.targets(), true);
        if (hits2.length) {
          var r2 = this.hitRef(hits2[0].object);
          if (r2 && r2.hittable) { C.Missions.hit(r2.hittable, 16); this.audio.hit(); }
          else if (r2 && r2.car) { C.Cars.damage(r2.car, 6); this.addChaos(1); }
        }
      }
      C.UI.refresh();
    },

    // cibles visables (mission + voitures) avec leur point de visée
    aimTargets: function () {
      var out = [];
      for (var i = 0; i < C.Missions.hittables.length; i++) {
        var h = C.Missions.hittables[i];
        out.push({ p: new THREE.Vector3(h.mesh.position.x, h.kind === 'npc' ? 1.1 : 0.7, h.mesh.position.z) });
      }
      for (var j = 0; j < C.Cars.list.length; j++) {
        var c = C.Cars.list[j];
        if (c.wrecked) continue;
        out.push({ p: new THREE.Vector3(c.x, 0.9, c.z) });
      }
      return out;
    },

    // direction de tir : visée assistée sur la cible la plus proche devant soi
    aim: function (from) {
      var fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() < 1e-5) fwd.set(Math.sin(C.Player.heading), 0, Math.cos(C.Player.heading));
      fwd.normalize();
      var cands = this.aimTargets();
      var best = null, bestScore = -2;
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i];
        var dx = c.p.x - from.x, dz = c.p.z - from.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.4 || d > 42) continue;
        var dot = (fwd.x * dx + fwd.z * dz) / d;
        if (dot < 0.7) continue;
        var score = dot - d / 140;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (best) {
        return new THREE.Vector3(best.p.x - from.x, best.p.y - from.y, best.p.z - from.z).normalize();
      }
      return fwd;
    },

    targets: function () {
      var list = [];
      for (var i = 0; i < C.Missions.hittables.length; i++) list.push(C.Missions.hittables[i].mesh);
      for (var j = 0; j < C.Cars.list.length; j++) {
        var c = C.Cars.list[j];
        if (!c.wrecked) list.push(c.mesh);
      }
      return list;
    },

    hitRef: function (obj) {
      var o = obj;
      while (o) {
        if (o.userData) {
          if (o.userData.hitRef) return o.userData.hitRef;
          if (o.userData.car) return { car: o.userData.car };
        }
        o = o.parent;
      }
      return null;
    },

    // ---------- événements ----------
    addMoney: function (n) {
      C.Save.data.money = Math.max(0, (C.Save.data.money || 0) + n);
      C.UI.refresh();
    },
    addScore: function (n) { this.score += n; },
    addChaos: function (n) {
      C.Save.data.stats.chaos = (C.Save.data.stats.chaos || 0) + n;
      C.Police.addHeat(n * 1.4);
      this.score += n;
    },
    shake: function (a) { C.Cam.shake(a); },

    onMissionComplete: function (reward) {
      this.addMoney(reward);
      C.Save.data.stats.missions = (C.Save.data.stats.missions || 0) + 1;
      C.Save.data.missionsDone = C.Missions.chainDone;
      this.addScore(120);
      C.UI.toast('Mission réussie · +' + reward + ' $', 2400);
      this.audio.cash();
      this.saveNow(false);
    },

    onCarExploded: function (car) {
      this.audio.boom();
      C.Cam.shake(0.9);
      C.Save.data.stats.cars = (C.Save.data.stats.cars || 0) + 1;
      C.Save.data.stats.destroyed = (C.Save.data.stats.destroyed || 0) + 1;
      this.addChaos(10);
      if (car === this.car) {
        this.car = null;
        C.Player.mesh.visible = true;
        C.Player.x = car.x + C.rand(-2, 2); C.Player.z = car.z + C.rand(-2, 2);
        C.Player.hurt(25);
        C.UI.speedo(null);
        C.UI.toast('Ta voiture a explosé', 2000);
      }
    },

    onKill: function () {
      C.Save.data.stats.kills = (C.Save.data.stats.kills || 0) + 1;
      this.addScore(60);
    },

    onPlayerDown: function () {
      this.dead = true;
      this.deadT = 2.6;
      C.UI.toast('Tu es tombé. Retour au point de départ...', 2600);
      if (this.car) this.exitCar();
      this.audio.tone(140, 0.6, 'sawtooth', 0.09, 40);
    },

    respawn: function () {
      this.dead = false;
      C.Player.alive = true;
      C.Player.hp = 60;
      C.Player.y = 0; C.Player.vy = 0; C.Player.onGround = true;
      C.Player.x = C.City.roadCenter(0); C.Player.z = 6;
      C.Player.mesh.visible = true;
      C.Police.clear();
      this.addMoney(-Math.round((C.Save.data.money || 0) * 0.1));
      C.Cam.reset(0);
      C.UI.refresh();
      this.saveNow(false);
    },

    saveNow: function (notify) {
      C.Save.save({
        money: C.Save.data.money,
        health: Math.round(C.Player.hp),
        ammo: C.Player.ammo,
        missionsDone: C.Missions.chainDone,
        missionIndex: C.Missions.index,
        best: this.score,
        stats: C.Save.data.stats,
        pos: { x: Math.round(C.Player.x * 10) / 10, z: Math.round(C.Player.z * 10) / 10, h: C.Player.heading }
      });
      if (notify) C.UI.toast('Partie sauvegardée', 1500);
    }
  };

  // marque les voitures pour le raycast
  var origSpawn = C.Cars.spawn;
  C.Cars.spawn = function () {
    var car = origSpawn.apply(C.Cars, arguments);
    car.mesh.userData.car = car;
    return car;
  };

  C.Game = Game;

  window.CHAOS = {
    game: Game,
    state: function () {
      return {
        started: Game.started, paused: Game.paused, dead: Game.dead,
        fps: Game.fps,
        player: { x: +C.Player.x.toFixed(1), z: +C.Player.z.toFixed(1), hp: Math.round(C.Player.hp), ammo: C.Player.ammo, weapon: C.Player.weapon },
        car: Game.car ? { x: +Game.car.x.toFixed(1), z: +Game.car.z.toFixed(1), speed: +Game.car.speed.toFixed(1), hp: Math.round(Game.car.hp) } : null,
        money: C.Save.data.money,
        stars: C.Police.stars,
        mission: C.Missions.info(),
        missionIndex: C.Missions.index,
        missionsDone: C.Missions.chainDone,
        cars: C.Cars.list.length,
        shops: C.City.shops.map(function (s) { return { kind: s.kind, name: s.name, door: s.door }; }),
        hittables: C.Missions.hittables.length,
        drawCalls: Game.renderer ? Game.renderer.info.render.calls : 0,
        triangles: Game.renderer ? Game.renderer.info.render.triangles : 0
      };
    },
    teleport: function (x, z) { C.Player.x = x; C.Player.z = z; },
    startMission: function (kind) { C.Missions.start(kind); },
    giveMoney: function (n) { Game.addMoney(n); },
    // pilote pour les tests automatiques
    key: function (code, down) { C.Input.keys[code] = !!down; },
    fire: function () { Game.attack(); },
    action: function () { Game.onAction(); },
    look: function (dx, dy) { C.Input.look.dx += dx; C.Input.look.dy += dy; }
  };

  window.addEventListener('DOMContentLoaded', function () {
    try { C.Game.init(); }
    catch (e) { console.error('CHAOS init error', e); }
  });
})();
