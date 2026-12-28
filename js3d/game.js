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
    shotgun: function () { this.noise(0.16, 0.22, 1400); this.tone(180, 0.16, 'square', 0.05, 60); },
    rocket: function () { this.noise(0.3, 0.14, 900); this.tone(140, 0.25, 'sawtooth', 0.05, 70); },
    sniper: function () { this.noise(0.34, 0.3, 1100); this.tone(95, 0.4, 'sawtooth', 0.07, 40); this.noise(0.5, 0.1, 600); },
    punch: function () { this.noise(0.05, 0.09, 500); },
    boom: function () { this.noise(0.6, 0.4, 400); this.tone(70, 0.5, 'sawtooth', 0.09, 28); },
    cash: function () { this.tone(760, 0.08, 'sine', 0.06); setTimeout(function () { if (C.Game && C.Game.audio) C.Game.audio.tone(1080, 0.1, 'sine', 0.05); }, 80); },
    hit: function () { this.tone(180, 0.07, 'sawtooth', 0.05, 70); }
  };

  var Game = {
    scene: null, camera: null, renderer: null, clock: null,
    car: null, paused: false, started: false, dead: false,
    score: 0, fps: 0, frames: 0, fpsT: 0, saveT: 0, missionT: 0,
    touch: false, audio: Audio2, deadT: 0, time: 0,
    hemi: null, sun: null, fill: null,
    rockets: [], aimingSniper: false, quality: 'normal',

    init: function () {
      var canvas = document.getElementById('game');
      this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setClearColor(0x8fb8dd);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x8fb8dd);
      this.scene.fog = new THREE.Fog(0x9dc0e0, 150, 470);

      this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 900);
      this.camera.position.set(0, 8, -12);

      C.Save.load();
      C.Render.init(this.renderer, this.scene);
      C.Render.setTier(C.Save.data.quality || 'normal');

      var hemi = new THREE.HemisphereLight(0xd6eaff, 0x4a5340, 1.0);
      this.scene.add(hemi);
      this.hemi = hemi;
      var sun = new THREE.DirectionalLight(0xfff4d8, 1.35);
      sun.position.set(140, 210, 90);
      this.sunDir = new THREE.Vector3(0.52, 0.72, 0.40).normalize();
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 300;
      sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
      sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
      sun.shadow.bias = -0.0009;
      sun.shadow.normalBias = 0.06;
      this.scene.add(sun);
      this.scene.add(sun.target);
      this.sun = sun;
      var fill = new THREE.DirectionalLight(0xa8c8ff, 0.24);
      fill.position.set(-120, 90, -140);
      this.scene.add(fill);
      this.fill = fill;

      C.UI.init();
      if (/[?&]fps=1/.test(location.search)) {
        this.fpsTag = document.getElementById('fpsTag');
        if (this.fpsTag) this.fpsTag.classList.remove('hidden');
      }
      C.City.build(this.scene);
      C.FX.init(this.scene);
      C.Cars.init(this.scene);
      C.Player.init(this.scene, { x: C.City.roadCenter(0), z: 6 });
      C.Cars.populate(C.City, 24);
      C.Missions.init(this.scene, C.City);
      C.Shops.init(C.City);
      C.Interiors.init(this.scene, C.City);
      C.Peds.init(this.scene, C.City);
      if (C.Chars && !C.Chars.loading) {
        C.Chars.loading = true;
        var self = this;
        C.Chars.load(this.quality === 'high' ? 13 : 10, function () {
          if (C.Peds) C.Peds.attachChars();
          if (C.Player) C.Player.attachChar();
        }, function () {
          if (C.Player) C.Player.attachChar();
          if (C.Peds) C.Peds.attachChars();
        });
      }
      C.Traffic.init(this.scene, C.City);
      C.Police.init(this.scene);
      C.Render.attachWetLayer(C.City.roadMesh);
      this.markShadows();
      C.Render.buildVolumetrics(C.City.lamps);
      C.Render.refreshEnvironment();
      C.Life.init(this);
      C.Input.init(canvas, this.onAction.bind(this));
      C.Input.onEscape = this.togglePause.bind(this);
      C.Input.onSwap = function () { C.Weapons.next(); };
      C.Input.onWheel = function () { C.Weapons.openCenter(); };
      C.Input.onDigit = function (n) { C.Weapons.equipIndex(n); };
      this.touch = C.Input.touch;

      var wbtn = document.querySelector('.tbtn[data-act="weapon"]');
      if (wbtn) C.Weapons.bindButton(wbtn);

      // ?q=low|normal|high force le palier (pratique pour tester et partager un lien)
      var qs = (location.search.match(/[?&]q=(low|normal|high)/) || [])[1];
      this.applyQuality(qs || C.Save.data.quality || 'normal');
      var qc = (location.search.match(/[?&]cinema=([01])/) || [])[1];
      if (qc !== undefined) this.applyCinema(qc === '1', true);
      else if (C.Save.data.cinema !== undefined) this.applyCinema(!!C.Save.data.cinema, true);
      else this.applyCinema(undefined, true);
      this.applyDriveMode(C.Save.data.driving || 'wheel');

      window.addEventListener('resize', this.onResize.bind(this));
      this.bindUI();
      C.UI.titleStats();
      this.clock = new THREE.Clock();
      this.renderer.setAnimationLoop(this.frame.bind(this));
      return this;
    },

    // active/coupe les ombres portees du soleil selon le palier
    setShadows: function () {
      var r = this.renderer;
      if (!r || !this.sun) return;
      var q = this.quality;
      var on = q !== 'low';
      r.shadowMap.enabled = on;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sun.castShadow = on;
      var size = q === 'high' ? 2048 : 1024;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      }
      var ext = q === 'high' ? 72 : 52;
      var c = this.sun.shadow.camera;
      c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext;
      c.near = 1; c.far = 300;
      c.updateProjectionMatrix();
      this.markShadows();
    },

    // marque les objets qui projettent et recoivent les ombres
    markShadows: function () {
      if (!this.scene) return;
      var high = this.quality === 'high';
      var off = this.quality === 'low';
      this.scene.traverse(function (o) {
        if (!o.isMesh && !o.isInstancedMesh) return;
        var m = o.material;
        if (!m || m.isMeshBasicMaterial || m.isShaderMaterial) return;
        if (o === C.Render.wetLayer) return;
        if (o.userData && o.userData.noShadow) return;
        var wc = !off && (!o.isSkinnedMesh || high);
        var wr = !off;
        var dirty = (o.castShadow !== wc) || (o.receiveShadow !== wr);
        o.castShadow = wc;
        o.receiveShadow = wr;
        if (dirty && o.material) {
          if (o.material.length) { for (var i = 0; i < o.material.length; i++) o.material[i].needsUpdate = true; }
          else o.material.needsUpdate = true;
        }
      });
    },

    applyQuality: function (q, reload) {
      var tiers = ['low', 'normal', 'high'];
      this.quality = tiers.indexOf(q) >= 0 ? q : 'normal';
      C.Save.data.quality = this.quality;
      var low = this.quality === 'low';
      if (C.Render) C.Render.setTier(this.quality);
      if (C.Render) this.applyCinema(undefined, true);
      this.setShadows();
      if (C.Peds) {
        C.Peds.setAnimCap(low ? 16 : (this.quality === 'high' ? 20 : 10));
        C.Peds.setMax(low ? 16 : (this.quality === 'high' ? 30 : 26));
      }
      if (C.Traffic) C.Traffic.setMax(low ? 7 : (this.quality === 'high' ? 14 : 12));
      if (this.scene && this.scene.fog) {
        this.scene.fog.near = low ? 90 : 150;
      }
      var btn = document.getElementById('btnQuality');
      if (btn) btn.textContent = 'QUALITÉ : ' + (low ? 'BASSE' : (this.quality === 'high' ? 'HAUTE' : 'NORMALE'));
      try { C.Save.save({ quality: this.quality }); } catch (e) { }
      if (reload) {
        this.saveNow(false);
        location.reload();
      }
    },

    toggleQuality: function () {
      var order = ['low', 'normal', 'high'];
      var i = order.indexOf(this.quality);
      var next = order[(i + 1) % order.length];
      var names = { low: 'basse', normal: 'normale', high: 'haute' };
      C.UI.toast('Qualité ' + names[next] + ' · rechargement', 1600);
      this.applyQuality(next, true);
    },

    // ---------- effets cinema : etalonnage filmique + cadrage ----------
    applyCinema: function (v, silent) {
      if (!C.Render) return false;
      var on = (v === undefined) ? C.Render.applyCinema() : C.Render.applyCinema(!!v);
      if (v !== undefined) C.Save.data.cinema = on ? 1 : 0;
      var btn = document.getElementById('btnCinema');
      if (btn) btn.textContent = 'EFFETS CINEMA : ' + (on ? 'OUI' : 'NON');
      if (!silent) {
        try { C.Save.save({ cinema: on ? 1 : 0 }); } catch (e) { }
      }
      return on;
    },

    toggleCinema: function () {
      var on = this.applyCinema(!(C.Render && C.Render.cinema));
      C.UI.toast(on ? 'Effets cinema : OUI (etalonnage filmique, cadrage rapproche)' : 'Effets cinema : NON (rendu jeu, plus leger)', 2200);
    },

    // ---------- mode de conduite : VOLANT / TOUCHES ----------
    applyDriveMode: function (m) {
      this.driveMode = (m === 'keys') ? 'keys' : 'wheel';
      C.Save.data.driving = this.driveMode;
      if (C.Input) C.Input.setDriveMode(this.driveMode);
      var btn = document.getElementById('btnDrive');
      if (btn) btn.textContent = 'CONDUITE : ' + (this.driveMode === 'wheel' ? 'VOLANT' : 'TOUCHES');
      try { C.Save.save({ driving: this.driveMode }); } catch (e) { }
    },

    toggleDriveMode: function () {
      var next = this.driveMode === 'wheel' ? 'keys' : 'wheel';
      this.applyDriveMode(next);
      C.UI.toast(next === 'wheel'
        ? 'Conduite : VOLANT (tourne le doigt autour du volant)'
        : 'Conduite : TOUCHES (fleches a gauche pour tourner, pedales pour accelerer)', 2400);
    },

    bindUI: function () {
      var self = this;
      document.getElementById('btnPlay').addEventListener('click', function () { self.start(false); });
      var cont = document.getElementById('btnContinue');
      if (C.Save.has()) cont.classList.remove('hidden');
      cont.addEventListener('click', function () { self.start(true); });
      document.getElementById('btnResume').addEventListener('click', function () { self.setPaused(false, 'user'); });
      document.getElementById('btnSave').addEventListener('click', function () { self.saveNow(true); });
      var bq = document.getElementById('btnQuality');
      if (bq) bq.addEventListener('click', function () { self.toggleQuality(); });
      var bd = document.getElementById('btnDrive');
      if (bd) bd.addEventListener('click', function () { self.toggleDriveMode(); });
      var bc = document.getElementById('btnCinema');
      if (bc) bc.addEventListener('click', function () { self.toggleCinema(); });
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
      if (C.Render) C.Render.resize();
    },

    start: function (cont) {
      var d = C.Save.data;
      if (cont && d) {
        C.Player.hp = d.health || 100;
        C.Player.ammo = d.ammo === undefined ? 24 : d.ammo;
        C.Player.shells = d.shells || 0;
        C.Player.rockets = d.rockets || 0;
        C.Player.snipe = d.snipe || 0;
        this.score = d.best || 0;
        if (d.pos) { C.Player.x = d.pos.x; C.Player.z = d.pos.z; C.Player.heading = d.pos.h || 0; }
        C.Missions.chainDone = d.missionsDone || 0;
        C.Missions.index = d.missionIndex || 0;
      } else {
        C.Save.data.money = C.Save.data.money || 0;
        C.Player.hp = 100; C.Player.ammo = 24; C.Player.shells = 0; C.Player.rockets = 0; C.Player.snipe = 0;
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
      if (C.Weapons.wheelOpen) { C.Weapons.release(false); return; }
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
          var qn = this.quality === 'high' ? 'HAUTE' : (this.quality === 'low' ? 'BASSE' : 'NORMALE');
          document.getElementById('pauseStats').textContent =
            this.fps + ' fps · Qualité ' + qn + ' · Argent ' + C.fmt(C.Save.data.money) + ' $ · Missions ' + C.Missions.chainDone +
            ' · Détruits ' + s.destroyed + ' · Cibles ' + s.kills;
        }
      } else {
        if (C.UI.el.pauseScreen && !C.Shops.isOpen()) C.UI.show(null);
      }
    },

    frame: function () {
      var dt = Math.min(0.05, this.clock.getDelta());
      this.frames++; this.fpsT += dt;
      if (this.fpsT >= 0.5) {
        this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0;
        if (this.fpsTag) {
          this.fpsTag.textContent = this.fps + ' fps';
          this.fpsTag.classList.toggle('warn', this.fps < 28);
        }
      }
      if (this.started && !this.paused) this.update(dt);
      else { C.FX.update(dt * 0.25); }
      C.Render.render(this.scene, this.camera, dt);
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

      C.Traffic.update(dt);
      C.Cars.resolve(dt);
      C.Peds.update(dt);

      C.Cam.update(dt, this.camera, {
        x: this.car ? this.car.x : C.Player.x,
        y: this.car ? 1.2 : C.Player.y,
        z: this.car ? this.car.z : C.Player.z,
        mode: this.car ? 'car' : 'foot',
        heading: this.car ? this.car.heading : C.Player.heading,
        look: C.Input.look
      });

      // visee sniper : zoom du champ de vision tant qu'on maintient TIR
      var aimSniper = !this.car && !this.dead && C.Player.weapon === 'sniper' && !!C.Input.fire;
      var cine = !!(C.Render && C.Render.cinema);
      var wantFov = aimSniper ? (cine ? 30 : 36) : (cine ? 50 : 64);
      if (Math.abs(this.camera.fov - wantFov) > 0.25) {
        this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 9);
        this.camera.updateProjectionMatrix();
      }
      if (aimSniper !== this.aimingSniper) {
        this.aimingSniper = aimSniper;
        document.body.classList.toggle('sniper-aim', aimSniper);
      }

      if (this.sun && this.sun.castShadow) {
        var sx = this.car ? this.car.x : C.Player.x;
        var sz = this.car ? this.car.z : C.Player.z;
        var d = this.sunDir;
        this.sun.position.set(sx + d.x * 110, d.y * 110, sz + d.z * 110);
        this.sun.target.position.set(sx, 0, sz);
        this.sun.target.updateMatrixWorld();
      }

      C.Missions.update(dt);
      C.Police.update(dt);
      C.FX.update(dt);
      C.Life.update(dt);
      C.Interiors.update(dt);
      this.updateRockets(dt);

      if (!this.dead && !this.car) this.handleFire();

      this.updateInteractions();
      this.afterUpdate(dt);
    },

    // ---- tir : maintien pour les armes automatiques ----
    handleFire: function () {
      var input = C.Input;
      if (!input.fire) return;
      var def = C.Weapons.def(C.Player.weapon);
      if (def.auto) {
        this.attack();
        input.firePressed = false;
      } else if (input.consumeFire()) {
        this.attack();
      }
    },

    // ---------- actions ----------
    onAction: function () {
      if (!this.started || this.paused || C.Shops.isOpen() || this.dead) return;
      if (this.car) { this.exitCar(); return; }
      if (this.nearItem) { C.Interiors.buy(this.nearItem); return; }
      if (this.nearCounter) { C.Shops.openShop(this.nearCounter.shop); return; }
      if (this.nearCar) { this.enterCar(this.nearCar); return; }
      if (this.nearShopDoor) { C.UI.toast('Entre dans la boutique, les articles sont au comptoir', 1800); return; }
    },

    enterCar: function (car) {
      if (!car || car.wrecked) return;
      this.car = car;
      car.driver = true;
      if (C.Traffic) C.Traffic.release(car);
      C.Player.mesh.visible = false;
      document.body.classList.add('driving');
      C.Input.gas = false; C.Input.rev = false; C.Input.wheelAngle = 0;
      C.Input.updateDriveVisual();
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
      if (C.City.blocked(px, pz, 0.5) || C.Cars.solidAt(px, pz, 0.6, c)) { px = c.x - side.x * 2.6; pz = c.z - side.z * 2.6; }
      if (C.City.blocked(px, pz, 0.5) || C.Cars.solidAt(px, pz, 0.6, c)) { px = c.x - side.x * 3.6; pz = c.z - side.z * 3.6; }
      C.Player.x = px; C.Player.z = pz; C.Player.y = 0; C.Player.onGround = true;
      C.Player.heading = c.heading;
      C.Player.mesh.visible = true;
      document.body.classList.remove('driving');
      C.Input.gas = false; C.Input.rev = false; C.Input.wheelAngle = 0;
      this.car = null;
      C.Cam.reset(c.heading + Math.PI);
      C.UI.speedo(null);
    },

    // ---------- armes ----------
    attack: function () {
      if (this.dead || this.paused || this.car) return;
      if (C.Player.fireCd > 0) return;
      var w = C.Player.weapon;
      var def = C.Weapons.def(w);

      if (w === 'fist') {
        C.Player.fireCd = def.cd;
        C.Player.punchT = 0.28;
        this.audio.punch();
        var f2 = C.Player.muzzle();
        var d2 = this.aim(f2);
        var ray2 = new THREE.Raycaster(f2, d2, 0.2, 2.9);
        var hits2 = ray2.intersectObjects(this.targets(), true);
        var ped2 = C.Peds.raycast(f2, d2, 2.9);
        if (ped2 && (!hits2.length || ped2.dist < hits2[0].distance)) { C.Peds.damage(ped2.ped, def.dmg); this.audio.hit(); }
        else if (hits2.length) {
          var r2 = this.hitRef(hits2[0].object);
          if (r2 && r2.hittable) { C.Missions.hit(r2.hittable, def.dmg); this.audio.hit(); }
          else if (r2 && r2.car) { C.Cars.damage(r2.car, 6); this.addChaos(1); }
        }
        C.UI.refresh();
        return;
      }

      if (C.Weapons.ammo(w) <= 0) {
        C.Player.setWeapon('fist');
        C.UI.toast('Plus de munitions · garage ou supérette', 1900);
        C.UI.refresh();
        return;
      }

      C.Player.fireCd = def.cd;
      if (w === 'pistol') {
        C.Weapons.addAmmo('pistol', -1);
        this.audio.shot();
        C.Cam.shake(0.05);
        this.fireBullet(def.dmg, def.spread);
        C.Peds.panicAt(C.Player.x, C.Player.z, 26);
      } else if (w === 'shotgun') {
        C.Weapons.addAmmo('shells', -1);
        this.audio.shotgun();
        C.Cam.shake(0.14);
        for (var i = 0; i < (def.pellets || 6); i++) this.fireBullet(def.dmg, def.spread);
        C.Peds.panicAt(C.Player.x, C.Player.z, 40);
      } else if (w === 'sniper') {
        C.Weapons.addAmmo('snipe', -1);
        this.audio.sniper();
        C.Cam.shake(0.3);
        this.fireBullet(def.dmg, def.spread, def.range || 320);
        C.Peds.panicAt(C.Player.x, C.Player.z, 70);
      } else if (w === 'rocket') {
        C.Weapons.addAmmo('rockets', -1);
        this.audio.rocket();
        C.Cam.shake(0.2);
        this.launchRocket();
        C.Peds.panicAt(C.Player.x, C.Player.z, 45);
      }
      if (C.Weapons.ammo(w) <= 0) C.UI.toast('Chargeur vide', 1200);
      C.UI.refresh();
    },

    fireBullet: function (dmg, spread, range) {
      var maxD = range || 120;
      var from = C.Player.muzzle();
      var dir = this.aim(from);
      if (spread) {
        dir.x += C.rand(-spread, spread);
        dir.y += C.rand(-spread, spread) * 0.6;
        dir.z += C.rand(-spread, spread);
        dir.normalize();
      }
      var ray = new THREE.Raycaster(from, dir, 0.4, maxD);
      var hits = ray.intersectObjects(this.targets(), true);
      var worldDist = hits.length ? hits[0].distance : maxD;
      var pedHit = C.Peds.raycast(from, dir, Math.min(maxD, worldDist));
      var end = from.clone().addScaledVector(dir, Math.min(worldDist, pedHit ? pedHit.dist : maxD));

      if (pedHit && (!hits.length || pedHit.dist < hits[0].distance)) {
        C.Peds.damage(pedHit.ped, dmg);
        C.FX.burst(end.clone(), 0x9b1b1b, 4, 0.3, 3, 0.6, 0.5);
        this.addChaos(1);
      } else if (hits.length) {
        var ref = this.hitRef(hits[0].object);
        if (ref && ref.hittable) C.Missions.hit(ref.hittable, dmg);
        else if (ref && ref.car) { C.Cars.damage(ref.car, dmg); this.addChaos(1); }
        C.FX.burst(hits[0].point.clone(), 0xffd27a, 4, 0.25, 3, 0.5, 0.35);
      }
      C.FX.tracer(from, end, 0xfff2a8);
    },

    launchRocket: function () {
      var from = C.Player.muzzle();
      var dir = this.aim(from);
      var mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8), C.mat(0x8a8f99));
      mesh.position.copy(from);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      this.scene.add(mesh);
      this.rockets.push({ mesh: mesh, pos: from.clone(), dir: dir.clone(), speed: 52, life: 4 });
    },

    updateRockets: function (dt) {
      for (var i = this.rockets.length - 1; i >= 0; i--) {
        var r = this.rockets[i];
        r.life -= dt;
        var step = r.speed * dt;
        r.pos.addScaledVector(r.dir, step);
        r.mesh.position.copy(r.pos);
        C.FX.burst(r.pos, 0xffb060, 2, 0.12, 1.2, 0.5, 0.25);

        var hit = null;
        if (C.City.blocked(r.pos.x, r.pos.z, 0.3) || r.pos.y < 0.15) hit = true;
        if (!hit) {
          for (var j = 0; j < C.Cars.list.length; j++) {
            var c = C.Cars.list[j];
            if (c.wrecked) continue;
            if (C.dist2(r.pos.x, r.pos.z, c.x, c.z) < 3.2 * 3.2) { hit = true; break; }
          }
        }
        if (!hit) {
          var ph = C.Peds.raycast(r.pos, r.dir, 2.2);
          if (ph) hit = true;
        }
        if (hit || r.life <= 0) {
          this.explodeAt(r.pos.clone(), 9, 90);
          this.scene.remove(r.mesh);
          C.dispose(r.mesh);
          this.rockets.splice(i, 1);
        }
      }
    },

    explodeAt: function (pos, radius, power) {
      C.FX.explosion(pos, 1.6);
      C.FX.fire(new THREE.Vector3(pos.x, 0.4, pos.z), 6);
      this.audio.boom();
      var d = C.dist(pos.x, pos.z, C.Player.x, C.Player.z);
      C.Cam.shake(Math.max(0.15, 1.2 - d / 30));
      C.Peds.panicAt(pos.x, pos.z, radius * 4);

      for (var i = 0; i < C.Cars.list.length; i++) {
        var c = C.Cars.list[i];
        if (c.wrecked) continue;
        var cd = C.dist(pos.x, pos.z, c.x, c.z);
        if (cd < radius) C.Cars.damage(c, power * (1 - cd / radius) + 20);
      }
      for (var k = 0; k < C.Peds.list.length; k++) {
        var p = C.Peds.list[k];
        if (p.dead) continue;
        var pd = C.dist(pos.x, pos.z, p.x, p.z);
        if (pd < radius * 0.65) C.Peds.kill(p);
      }
      // objets de mission
      var hs = C.Missions.hittables.slice();
      for (var h = 0; h < hs.length; h++) {
        var o = hs[h];
        if (C.dist(pos.x, pos.z, o.mesh.position.x, o.mesh.position.z) < radius) C.Missions.hit(o, power);
      }
      if (!this.car && d < radius * 0.8) {
        C.Player.hurt(Math.round(power * 0.35 * (1 - d / (radius * 0.8))));
      }
      this.addChaos(4);
    },

    // cibles visables (mission + voitures + piétons) avec leur point de visée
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

    updateInteractions: function () {
      this.nearItem = null; this.nearCounter = null; this.nearCar = null; this.nearShopDoor = null;
      if (this.dead) { C.UI.prompt(null); C.UI.action(null); return; }
      if (this.car) {
        C.UI.prompt('<b>E</b> · SORTIR DU VÉHICULE');
        C.UI.action({ label: 'SORTIR', on: true });
        return;
      }
      var it = C.Interiors.nearest(C.Player.x, C.Player.z);
      if (it) {
        this.nearItem = it;
        C.UI.prompt('<b>E</b> · ACHETER · ' + it.def.name + ' · ' + it.price + ' $');
        C.UI.action({ label: 'ACHETER', on: true, sub: it.price + ' $' });
        return;
      }
      var ctr = C.Interiors.nearestCounter(C.Player.x, C.Player.z);
      if (ctr) {
        this.nearCounter = ctr;
        C.UI.prompt('<b>E</b> · COMPTOIR · ' + C.Shops.catalog(ctr.shop.kind).title);
        C.UI.action({ label: 'COMPTOIR', on: true });
        return;
      }
      var car = C.Cars.nearest(C.Player.x, C.Player.z, 4.2);
      if (car) {
        this.nearCar = car;
        C.UI.prompt('<b>E</b> · CONDUIRE LA VOITURE');
        C.UI.action({ label: 'CONDUIRE', on: true });
        return;
      }
      var shop = C.City.roomAt(C.Player.x, C.Player.z) ? null : C.Shops.nearest(C.Player.x, C.Player.z);
      if (shop) {
        this.nearShopDoor = shop;
        C.UI.prompt('Entre dans ' + shop.name + ' · achats au comptoir');
        C.UI.action({ label: 'ENTRER', on: true });
        return;
      }
      C.UI.prompt(null);
      C.UI.action({ label: 'E', on: false });
    },

    afterUpdate: function (dt) {
      this.missionT += dt;
      if (this.missionT > 0.2) {
        this.missionT = 0;
        C.UI.refreshMission();
        C.UI.refresh();
      }
      this.shadowT = (this.shadowT || 0) + dt;
      if (this.shadowT > 3) { this.shadowT = 0; this.markShadows(); }
      C.UI.update(dt);
      C.Save.data.stats.distance += (this.car ? Math.abs(this.car.speed) : C.Player.speed) * dt;
      this.saveT += dt;
      if (this.saveT > 8) { this.saveT = 0; this.saveNow(false); }
      if (this.dead) {
        this.deadT -= dt;
        var cd = document.getElementById('deathCount');
        if (cd) cd.textContent = String(Math.max(0, Math.ceil(this.deadT)));
        if (this.deadT <= 0) this.respawn();
      }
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
      C.Peds.panicAt(car.x, car.z, 45);
      if (car === this.car) {
        this.exitCar();                       // sort proprement : UI de conduite nettoyée
        C.Player.x = car.x + C.rand(-2.4, 2.4);
        C.Player.z = car.z + C.rand(-2.4, 2.4);
        C.UI.toast('Ta voiture a explosé', 2000);
        C.Player.deathReason = 'Ta voiture a explose';
        C.Player.hurt(60);
      }
    },

    onKill: function () {
      C.Save.data.stats.kills = (C.Save.data.stats.kills || 0) + 1;
      this.addScore(60);
    },

    onPlayerDown: function (reason) {
      if (this.dead) return;
      this.dead = true;
      this.deathReason = reason || 'Tu es tombe';
      this.deadT = 4.5;
      if (this.car) this.exitCar();
      // coupe toutes les entrees : le personnage ne repond plus
      C.Input.fire = false; C.Input.firePressed = false;
      C.Input.stick.active = false; C.Input.stick.x = 0; C.Input.stick.y = 0;
      C.Input.gas = false; C.Input.rev = false; C.Input.wheelAngle = 0;
      C.Input.keys = {};
      C.Input.look.dx = 0; C.Input.look.dy = 0;
      document.body.classList.remove('driving');
      C.UI.speedo(null); C.UI.action(null); C.UI.prompt(null);
      if (C.Shops && C.Shops.isOpen && C.Shops.isOpen() && C.Shops.close) C.Shops.close();
      if (C.Missions && C.Missions.fail) C.Missions.fail('tu es mort');
      if (C.Police && C.Police.clear) C.Police.clear();
      this.showDeath(true);
      this.audio.tone(140, 0.6, 'sawtooth', 0.09, 40);
    },

    showDeath: function (on) {
      var el = document.getElementById('deathScreen');
      if (!el) return;
      el.classList.toggle('hidden', !on);
      document.body.classList.toggle('is-dead', !!on);
      var r = document.getElementById('deathReason');
      if (r) r.textContent = this.deathReason || '';
      var c = document.getElementById('deathCount');
      if (c) c.textContent = String(Math.max(0, Math.ceil(this.deadT)));
    },

    respawn: function () {
      this.dead = false;
      this.showDeath(false);
      C.Player.alive = true;
      C.Player.hp = C.Player.maxHp;
      C.Player.y = 0; C.Player.vy = 0; C.Player.onGround = true;
      var h = C.City && C.City.hospital;
      if (h) {
        C.Player.x = h.x; C.Player.z = h.z + 1.5;
        C.Player.heading = Math.PI;
      } else {
        C.Player.x = C.City.roadCenter(0); C.Player.z = 6;
        C.Player.heading = 0;
      }
      C.Player.speed = 0;
      C.Player.mesh.visible = true;
      C.Player.fireCd = 0;
      C.Input.fire = false; C.Input.stick.active = false; C.Input.stick.x = 0; C.Input.stick.y = 0;
      C.Police.clear();
      this.addMoney(-Math.round((C.Save.data.money || 0) * 0.1));
      C.Cam.reset(C.Player.heading + Math.PI);
      C.UI.refresh();
      C.UI.toast('Tu te reveilles devant l\'hopital', 2200);
      this.saveNow(false);
    },

    saveNow: function (notify) {
      C.Save.save({
        money: C.Save.data.money,
        health: Math.round(C.Player.hp),
        ammo: C.Player.ammo,
        shells: C.Player.shells,
        rockets: C.Player.rockets,
        snipe: C.Player.snipe,
        weapons: C.Save.data.weapons,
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
        fps: Game.fps, quality: Game.quality,
        player: { x: +C.Player.x.toFixed(1), z: +C.Player.z.toFixed(1), hp: Math.round(C.Player.hp), ammo: C.Player.ammo, shells: C.Player.shells, rockets: C.Player.rockets, snipe: C.Player.snipe, weapon: C.Player.weapon, yaw: +C.Cam.camYaw.toFixed(2) },
        car: Game.car ? { x: +Game.car.x.toFixed(1), z: +Game.car.z.toFixed(1), speed: +Game.car.speed.toFixed(1), hp: Math.round(Game.car.hp) } : null,
        money: C.Save.data.money,
        stars: C.Police.stars,
        mission: C.Missions.info(),
        missionIndex: C.Missions.index,
        missionsDone: C.Missions.chainDone,
        cars: C.Cars.list.length,
        traffic: C.Traffic.list.length,
        peds: C.Peds.list.length,
        pedStates: C.Peds.list.slice(0, 6).map(function (p) { return p.state + (p.dead ? ':dead' : ''); }),
        shops: C.City.shops.map(function (s) { return { kind: s.kind, name: s.name, door: s.door, inside: s.inside, room: s.room }; }),
        hittables: C.Missions.hittables.length,
        drawCalls: Game.renderer ? Game.renderer.info.render.calls : 0,
        triangles: Game.renderer ? Game.renderer.info.render.triangles : 0,
        phase: +C.Life.phase.toFixed(2)
      };
    },
    teleport: function (x, z) { C.Player.x = x; C.Player.z = z; },
    startMission: function (kind) { C.Missions.start(kind); },
    giveMoney: function (n) { Game.addMoney(n); },
    giveWeapon: function (id) { C.Weapons.give(id); C.Weapons.addAmmo(id === 'shotgun' ? 'shells' : (id === 'sniper' ? 'snipe' : 'rockets'), 9); C.Weapons.equip(id); },
    night: function (p) { C.Life.setPhase(p); },
    quality: function (q) { Game.applyQuality(q); },
    render: function () { return C.Render; },
    // pilote pour les tests automatiques
    key: function (code, down) { C.Input.keys[code] = !!down; },
    stick: function (x, y) { C.Input.stick.active = true; C.Input.stick.x = x; C.Input.stick.y = y; },
    stickEnd: function () { C.Input.stick.active = false; C.Input.stick.x = 0; C.Input.stick.y = 0; },
    look: function (dx, dy) { C.Input.look.dx += dx; C.Input.look.dy += dy; C.Input.lookGesture = true; },
    fire: function (on) { C.Input.fire = !!on; C.Input.firePressed = !!on; },
    action: function () { Game.onAction(); }
  };

  window.addEventListener('DOMContentLoaded', function () {
    try { C.Game.init(); }
    catch (e) { console.error('CHAOS init error', e); }
  });
})();
