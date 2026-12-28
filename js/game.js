/* CHAOS - game.js : boucle principale, scène, caméra, sauvegarde */
(function (C) {
  'use strict';
  var U = C.util, Fx = C.Fx;

  var Game = C.Game = {
    state: 'title',
    time: 0,
    vw: 0, vh: 0, dpr: 1, zoom: 1,
    camera: { x: 0, y: 0 },
    score: 0, combo: 1, comboT: 0, heat: 0, heatT: 0,
    stars: 0, starsFlash: 0, recentChaos: 0, deathT: 0,
    unlockedRocket: false,
    drawList: [], saveT: 0, fps: 60, frames: 0, fpsT: 0,
    showFps: false,

    init: function () {
      var self = this;
      this.canvas = document.getElementById('game');
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.input = C.Input;
      this.audio = C.Audio;
      this.ui = C.UI;
      this.police = C.Police;

      C.Save.load();
      this.stats = C.Save.data.stats;
      this.unlockedRocket = !!C.Save.data.unlockedRocket;

      this.input.init(this);
      this.ui.init(this);
      this.resize();
      window.addEventListener('resize', function () { self.resize(); });
      window.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 200); });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && self.state === 'playing') { self.setPaused(true); self.saveGame(); }
      });
      window.addEventListener('beforeunload', function () { if (self.state !== 'title') self.saveGame(); });
      if (location.search.indexOf('debug') >= 0) this.showFps = true;

      this.world = C.World.generate(20261228);
      this.resetEntities();
      this.camera.x = this.world.size / 2;
      this.camera.y = this.world.size / 2;
      this.state = 'title';
      this.ui.showTitle(true);
      this.ui.showTouch(false);
      if (C.Save.data.muted) C.Audio.muted = true;

      this.last = performance.now();
      this.loopBound = this.loop.bind(this);
      requestAnimationFrame(this.loopBound);
    },

    resetEntities: function () {
      this.player = C.Player.create(this, this.world.spawn.x, this.world.spawn.y);
      this.cars = [];
      this.peds = [];
      this.bullets = [];
      Fx.reset();
      C.Cars.spawnTraffic(this, 20);
      C.Peds.spawnAround(this, 30);
      C.Police.reset();
    },

    startRun: function (cont) {
      C.Audio.init();
      C.Audio.setMusic(true);
      C.Save.data.runs++;
      this.resetEntities();
      var p = C.Save.data.pos;
      if (cont && p && typeof p.x === 'number') {
        this.player.x = p.x;
        this.player.y = p.y;
      }
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.score = 0;
      this.combo = 1;
      this.comboT = 0;
      this.heat = 0;
      this.heatT = 0;
      this.stars = 0;
      this.recentChaos = 0;
      this.deathT = 0;
      this.deathAt = performance.now();
      this.totalChaosBase = C.Save.data.totalChaos || 0;
      this.time = 0;
      this.state = 'playing';
      this.ui.showTitle(false);
      this.ui.showPause(false);
      this.ui.showTouch(!!this.input.touch);
      this.ui.toasts.length = 0;
      this.ui.toast(this.input.touch ? 'JOYSTICK À GAUCHE · TIR À DROITE' : 'ZQSD / WASD POUR BOUGER · E POUR VOLER UNE VOITURE');
      this.audio.setEngine(0, false);
    },

    toTitle: function () {
      this.state = 'title';
      this.ui.showTitle(true);
      this.ui.showPause(false);
      this.ui.showTouch(false);
      this.audio.setEngine(0, false);
      this.audio.setMusic(false);
      this.audio.siren(false);
      C.Police.reset();
    },

    setPaused: function (v) {
      if (v && (this.state === 'playing' || this.state === 'dead')) {
        this._stateBeforePause = this.state;
        this.state = 'paused';
        this.ui.showPause(true);
        this.audio.setEngine(0, false);
      } else if (!v && this.state === 'paused') {
        this.state = this._stateBeforePause || 'playing';
        this.ui.showPause(false);
        this.last = performance.now();
      }
    },

    saveGame: function () {
      var d = C.Save.data;
      d.best = Math.max(d.best || 0, Math.round(this.score));
      d.totalChaos = (this.totalChaosBase || 0) + Math.round(this.score);
      if (this.player && this.state !== 'title') {
        d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
      }
      d.hasSave = true;
      d.unlockedRocket = this.unlockedRocket;
      C.Save.save();
      this.ui.setBest(d.best);
    },

    addHeat: function (v) {
      if (this.state !== 'playing') return;
      this.heat = Math.min(14, this.heat + v);
      this.heatT = 8;
      var s = Math.min(5, Math.floor(this.heat / 3));
      if (s > this.stars) { this.starsFlash = 0.9; this.audio.star(); }
      this.stars = s;
    },

    onChaos: function (points, x, y, label) {
      if (this.state !== 'playing') return;
      var gain = Math.round(points * this.combo);
      this.score += gain;
      this.combo = Math.min(5, this.combo + 0.085);
      this.comboT = 2.6;
      this.recentChaos = 3;
      if (label) Fx.text(x, y - 18, label + ' +' + gain, '#ffe9a8', 13);
      else if (gain >= 150) Fx.text(x, y - 14, '+' + gain, '#ffd166', 12);
    },

    onPropDestroyed: function () {
      this.stats.props++;
    },

    onPlayerDeath: function () {
      this.state = 'dead';
      this.deathT = 0;
      this.deathAt = performance.now();
      this.combo = 1;
      this.comboT = 0;
      this.audio.setEngine(0, false);
      this.saveGame();
    },

    respawn: function () {
      var p = this.player;
      p.dead = false;
      p.deadT = 0;
      p.hp = p.maxHp;
      p.vx = p.vy = 0;
      p.inCar = null;
      p.car = null;
      p.stun = 0;
      p.x = this.world.spawn.x;
      p.y = this.world.spawn.y;
      C.World.resolveCircle(this.world, p);
      this.bullets.length = 0;
      this.heat = 0;
      this.heatT = 0;
      this.stars = 0;
      this.combo = 1;
      this.recentChaos = 0;
      // on éloigne la police
      for (var i = this.cars.length - 1; i >= 0; i--) if (this.cars[i].cop) this.cars.splice(i, 1);
      for (var j = this.peds.length - 1; j >= 0; j--) if (this.peds[j].cop) this.peds.splice(j, 1);
      C.Police.reset();
      this.camera.x = p.x;
      this.camera.y = p.y;
      this.state = 'playing';
      this.ui.toast('DE RETOUR DANS LA RUE');
    },

    /* ---------------- boucle ---------------- */
    loop: function (ts) {
      var dt = (ts - this.last) / 1000;
      this.last = ts;
      if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
      dt = Math.min(dt, 1 / 30);
      this.frames++;
      this.fpsT += dt;
      if (this.fpsT > 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }

      if (this.state === 'playing' || this.state === 'dead') this.update(dt);
      else if (this.state === 'title') this.updateTitle(dt);
      else if (this.state === 'paused' && this.input.pausePressed) this.setPaused(false);

      this.input.endFrame();
      this.draw();
      requestAnimationFrame(this.loopBound);
    },

    updateTitle: function (dt) {
      this.t = (this.t || 0) + dt;
      var c = this.world.size / 2;
      this.camera.x = c + Math.cos(this.t * 0.09) * this.world.size * 0.22;
      this.camera.y = c + Math.sin(this.t * 0.07) * this.world.size * 0.22;
      C.UI.update(dt);
      Fx.update(this, dt * 0.6);
    },

    update: function (dt) {
      var inp = this.input;
      this.time += dt;
      inp.update();

      if (inp.pausePressed && (this.state === 'playing' || this.state === 'dead')) { this.setPaused(true); inp.endFrame(); return; }
      if (inp.wantWeapon !== undefined) { C.Player.setWeapon(this, inp.wantWeapon); inp.wantWeapon = undefined; }

      if (this.state === 'dead') {
        this.deathT += dt;
        var elapsed = (performance.now() - (this.deathAt || 0)) / 1000;
        if (elapsed > 2.8) this.respawn();
      }

      this.playerWeaponHot = this.player.weapon !== 0 && !this.player.inCar;

      // visée souris -> coordonnées monde
      if (this.input.mouse.active && !this.input.touch) {
        var zm = this.zoom * (this.player.inCar ? 1.05 : 1);
        this.input.aimWorld = {
          x: this.camera.x + (this.input.mouse.x - this.vw / 2) / zm,
          y: this.camera.y + (this.input.mouse.y - this.vh / 2) / zm
        };
      } else this.input.aimWorld = null;

      C.Player.update(this, dt);
      C.Cars.update(this, dt);
      C.Peds.update(this, dt);
      C.Bullets.update(this, dt);
      C.Police.update(this, dt);
      Fx.update(this, dt);
      C.UI.update(dt);

      // combo / chaleur
      if (this.comboT > 0) this.comboT -= dt;
      else if (this.combo > 1) this.combo = Math.max(1, this.combo - dt * 1.1);
      if (this.recentChaos > 0) this.recentChaos -= dt;
      if (this.starsFlash > 0) this.starsFlash -= dt;
      if (this.heatT > 0) this.heatT -= dt;
      else if (this.heat > 0) {
        this.heat = Math.max(0, this.heat - dt * 0.5);
        var s = Math.min(5, Math.floor(this.heat / 3));
        if (s !== this.stars) this.stars = s;
      }

      // munitions de roquettes offertes par les voitures détruites
      if (this.stats.carsDestroyed > (this._prevCars || 0)) {
        var gained = this.stats.carsDestroyed - (this._prevCars || 0);
        var before = this.player.ammo.rocket;
        this.player.ammo.rocket = Math.min(14, this.player.ammo.rocket + 2 * gained);
        if (before < 14 && this.player.ammo.rocket >= 14) this.ui.toast('ROQUETTES PLEINES');
      }
      this._prevCars = this.stats.carsDestroyed;

      // déblocage des roquettes
      if (!this.unlockedRocket && this.stats.carsDestroyed >= 3) {
        this.unlockedRocket = true;
        C.Save.data.unlockedRocket = true;
        this.ui.toast('ROQUETTES DÉBLOQUÉES : TOUCHE 3 / ARME');
        this.audio.pickup();
      }

      // caméra
      this.updateCamera(dt);

      // audio
      this.audio.setListener(this.camera.x, this.camera.y);
      if (this.player.inCar) {
        var car = this.player.inCar;
        var sp = Math.hypot(car.vx, car.vy) / car.maxSpeed;
        this.audio.setEngine(Math.min(1, sp), true);
      } else this.audio.setEngine(0, false);
      this.audio.updateSiren(dt);

      // temps de jeu + sauvegarde auto
      this.stats.playtime = (this.stats.playtime || 0) + dt;
      this.saveT += dt;
      if (this.saveT > 10) { this.saveT = 0; this.saveGame(); }
    },

    updateCamera: function (dt) {
      var p = this.player;
      var t = p.inCar ? p.inCar : p;
      var vx = p.inCar ? p.inCar.vx : p.vx;
      var vy = p.inCar ? p.inCar.vy : p.vy;
      var lx = U.clamp(vx * 0.28, -130, 130);
      var ly = U.clamp(vy * 0.28, -130, 130);
      var k = 1 - Math.pow(0.0022, dt);
      this.camera.x += (t.x + lx - this.camera.x) * k;
      this.camera.y += (t.y + ly - this.camera.y) * k;

      var halfW = this.vw / (this.zoom * 1.05) / 2;
      var halfH = this.vh / (this.zoom * 1.05) / 2;
      if (this.world.size > halfW * 2) this.camera.x = U.clamp(this.camera.x, halfW, this.world.size - halfW);
      else this.camera.x = this.world.size / 2;
      if (this.world.size > halfH * 2) this.camera.y = U.clamp(this.camera.y, halfH, this.world.size - halfH);
      else this.camera.y = this.world.size / 2;
    },

    /* ---------------- rendu ---------------- */
    resize: function () {
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.max(1, Math.floor(this.vw * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(this.vh * this.dpr));
      this.canvas.style.width = this.vw + 'px';
      this.canvas.style.height = this.vh + 'px';
      this.zoom = U.clamp(Math.min(this.vw, this.vh) / 720, 0.62, 1.15);
    },

    draw: function () {
      var ctx = this.ctx, vw = this.vw, vh = this.vh;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#15181d';
      ctx.fillRect(0, 0, vw, vh);

      var zoom = this.zoom * (this.player && this.player.inCar ? 1.05 : 1);
      var sh = Fx.shake;
      var sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
      var camx = this.camera.x + sx, camy = this.camera.y + sy;
      var vwid = vw / zoom, vhei = vh / zoom;
      var cam = { x: camx, y: camy };

      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camx, -camy);

      C.World.drawGround(ctx, this.world, cam, vwid, vhei);
      Fx.drawDecals(ctx, cam, vwid, vhei);
      C.World.drawBuildings(ctx, this.world, cam, vwid, vhei);
      C.World.drawProps(ctx, this.world, cam, vwid, vhei);

      // entités triées par profondeur
      var list = this.drawList, n = 0;
      var i, e;
      for (i = 0; i < this.cars.length; i++) {
        var c = this.cars[i];
        if (c.x < camx - vwid / 2 - 90 || c.x > camx + vwid / 2 + 90) continue;
        if (c.y < camy - vhei / 2 - 90 || c.y > camy + vhei / 2 + 90) continue;
        e = list[n] || (list[n] = {});
        e.y = c.y; e.k = 0; e.o = c; n++;
      }
      for (i = 0; i < this.peds.length; i++) {
        var pd = this.peds[i];
        if (pd.x < camx - vwid / 2 - 60 || pd.x > camx + vwid / 2 + 60) continue;
        if (pd.y < camy - vhei / 2 - 60 || pd.y > camy + vhei / 2 + 60) continue;
        e = list[n] || (list[n] = {});
        e.y = pd.y; e.k = 1; e.o = pd; n++;
      }
      e = list[n] || (list[n] = {});
      e.y = this.player.y; e.k = 2; e.o = this.player; n++;
      list.length = n;
      list.sort(function (a, b) { return a.y - b.y; });
      for (i = 0; i < n; i++) {
        var it = list[i];
        if (it.k === 0) C.Cars.draw(ctx, it.o);
        else if (it.k === 1) C.Peds.draw(ctx, it.o);
        else C.Player.draw(ctx, it.o, this);
      }

      C.Bullets.draw(ctx, this);
      Fx.draw(ctx, cam, vwid, vhei);
      ctx.restore();

      // flash d'explosion
      if (Fx.flash > 0.01) {
        ctx.fillStyle = 'rgba(255,214,150,' + Math.min(0.22, Fx.flash * 0.3) + ')';
        ctx.fillRect(0, 0, vw, vh);
      }

      if (this.state !== 'title') C.UI.drawHUD(ctx, this, vw, vh);

      if (this.showFps) {
        ctx.font = '700 12px monospace';
        ctx.fillStyle = '#8aff9a';
        ctx.fillText(this.fps + ' fps', 10, vh - 8);
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { Game.init(); });
  } else {
    Game.init();
  }
})(window.Chaos);
