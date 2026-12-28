// CHAOS 3D - étoiles de recherche et police
window.C = window.C || {};
(function () {
  'use strict';

  var Police = {
    stars: 0, heat: 0, cops: [], shootCd: 0, spawnCd: 0,

    init: function (scene) { this.scene = scene; this.cops = []; this.stars = 0; this.heat = 0; return this; },

    addHeat: function (n) {
      var before = this.stars;
      this.heat = C.clamp(this.heat + n, 0, 100);
      this.stars = C.clamp(Math.floor(this.heat / 20), 0, 5);
      if (this.stars > before && C.UI) {
        C.UI.toast(this.stars >= 3 ? 'La police est sur toi (' + this.stars + ' étoiles)' : 'Recherché (' + this.stars + ' étoile' + (this.stars > 1 ? 's' : '') + ')', 1800);
      }
      if (this.stars > before && C.Game) C.Game.addScore(this.stars * 40);
    },

    update: function (dt) {
      var P = C.Player;
      // la chaleur retombe si on reste calme
      this.heat = Math.max(0, this.heat - dt * 1.6);
      var ns = C.clamp(Math.floor(this.heat / 20), 0, 5);
      if (ns !== this.stars) this.stars = ns;

      // effectif souhaité
      var alive = this.cops.filter(function (c) { return !c.wrecked; });
      this.cops = alive;
      var want = this.stars === 0 ? 0 : Math.min(this.stars + 1, 6);

      this.spawnCd -= dt;
      if (alive.length < want && this.spawnCd <= 0) {
        this.spawnCd = 3.5;
        var p = this.spawnPoint(P.x, P.z);
        if (p) {
          var car = C.Cars.spawn(p.x, p.z, Math.atan2(P.x - p.x, P.z - p.z), 'police', 0x1a2436, true);
          car.aiTarget = { x: P.x, z: P.z };
          this.cops.push(car);
        }
      }

      // poursuite
      for (var i = 0; i < this.cops.length; i++) {
        var c = this.cops[i];
        c.aiTarget = { x: P.x, z: P.z };
        if (c.wrecked) continue;
        var d = C.dist(c.x, c.z, P.x, P.z);
        if (d > 260) { C.Cars.remove(c); this.cops.splice(i, 1); i--; continue; }
        if (d < 9 && !C.Game.car) {
          this.shootCd -= dt;
          if (this.shootCd <= 0) {
            this.shootCd = 1.1 + Math.random() * 0.7;
            var from = new THREE.Vector3(c.x, 1.2, c.z);
            var to = new THREE.Vector3(P.x, 1.2, P.z);
            C.FX.tracer(from, to, 0xffe08a);
            C.FX.burst(to, 0xff5a3a, 4, 0.3, 3, 0.6, 0.3);
            C.Player.deathReason = 'La police t\'a descendu';
            C.Player.hurt(5 + this.stars);
            if (C.Game) C.Game.shake(0.25);
          }
        }
      }
    },

    spawnPoint: function (px, pz) {
      for (var i = 0; i < 30; i++) {
        var p = C.City.randomRoadPoint(Math.random);
        var d = C.dist(p.x, p.z, px, pz);
        if (d > 55 && d < 160 && !C.City.blocked(p.x, p.z, 3)) return p;
      }
      return null;
    },

    clear: function () {
      for (var i = 0; i < this.cops.length; i++) C.Cars.remove(this.cops[i]);
      this.cops = [];
      this.stars = 0; this.heat = 0;
    }
  };

  C.Police = Police;
})();
