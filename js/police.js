/* CHAOS - police.js : étoiles de recherche, riposte policière */
(function (C) {
  'use strict';
  var U = C.util, Fx = C.Fx;

  var Police = C.Police = {
    spawnCd: 0,
    footCd: 0,
    lastStars: 0,

    reset: function () {
      this.spawnCd = 2;
      this.footCd = 3;
      this.lastStars = 0;
    },

    update: function (S, dt) {
      var stars = S.stars;
      var p = S.player;
      var px = p.inCar ? p.car.x : p.x;
      var py = p.inCar ? p.car.y : p.y;

      if (stars !== this.lastStars) {
        this.lastStars = stars;
        if (stars > 0 && S.audio) S.audio.siren(true, stars);
        if (stars === 0 && S.audio) S.audio.siren(false);
        if (stars > 0 && S.ui) S.ui.toast(stars + ' ÉTOILE' + (stars > 1 ? 'S' : '') + ' - POLICE');
        if (stars >= 3 && S.ui) S.ui.toast('LA VILLE EST EN ALERTE');
      }

      // nombre de voitures de police actives
      var copCars = 0, copFeet = 0;
      for (var i = 0; i < S.cars.length; i++) if (S.cars[i].cop && !S.cars[i].dead) copCars++;
      for (var j = 0; j < S.peds.length; j++) if (S.peds[j].cop && !S.peds[j].dead) copFeet++;

      var wantCars = stars === 0 ? 0 : Math.min(6, stars + (stars >= 4 ? 2 : 0));
      this.spawnCd -= dt;
      if (stars > 0 && copCars < wantCars && this.spawnCd <= 0) {
        this.spawnCd = Math.max(1.6, 4.2 - stars * 0.5);
        this.spawnCar(S, px, py, stars);
      }
      // les flics à pied sortent des voitures quand le joueur est à pied
      this.footCd -= dt;
      if (stars >= 2 && !p.inCar && copFeet < stars * 2 && this.footCd <= 0) {
        this.footCd = 3.5 - Math.min(2, stars * 0.3);
        var near = null, bd = 520 * 520;
        for (var k = 0; k < S.cars.length; k++) {
          var cc = S.cars[k];
          if (!cc.cop || cc.dead) continue;
          var d = U.dist2(cc.x, cc.y, px, py);
          if (d < bd) { bd = d; near = cc; }
        }
        if (near) {
          C.Peds.create(S, near.x + U.rand(-26, 26), near.y + U.rand(-26, 26), { cop: true });
        }
      }

      // conduite des voitures de police
      for (var m = 0; m < S.cars.length; m++) {
        var car = S.cars[m];
        if (!car.cop || car.dead) continue;
        car.siren += dt;
        var dist = U.dist(car.x, car.y, px, py);
        if (dist > 2600) {
          // trop loin : on la recycle près du joueur
          var np = C.World.randomRoadPoint(S.world, Math.random);
          car.x = np.x; car.y = np.y; car.vx = 0; car.vy = 0;
          continue;
        }
        if (car.driver !== 'cop') continue;
        var ang = Math.atan2(py - car.y, px - car.x);
        var diff = U.angleDelta(car.angle, ang);
        car.steer = U.clamp(diff * 2.6, -1, 1);
        var sp = Math.hypot(car.vx, car.vy);
        if (Math.abs(diff) > 1.5 && sp > 220) car.throttle = -0.4;
        else car.throttle = dist > 170 ? 1 : (dist > 110 ? 0.25 : -0.2);
        // évite de rester coincée
        if (sp < 25 && car.throttle > 0) {
          car.stuckT = (car.stuckT || 0) + dt;
          if (car.stuckT > 1.2) {
            car.stuckT = 0;
            car.angle += (Math.random() < 0.5 ? -1 : 1) * 1.6;
          }
        } else car.stuckT = 0;
      }
    },

    spawnCar: function (S, px, py, stars) {
      var tries = 0, pos = null;
      while (tries++ < 24) {
        var cand = C.World.randomRoadPoint(S.world, Math.random);
        var d = U.dist(cand.x, cand.y, px, py);
        if (d > 700 && d < 1600) { pos = cand; break; }
      }
      if (!pos) pos = C.World.randomRoadPoint(S.world, Math.random);
      var ang = pos.horizontal ? (pos.x < px ? 0 : Math.PI) : (pos.y < py ? Math.PI / 2 : -Math.PI / 2);
      var car = C.Cars.create(S, {
        x: pos.x, y: pos.y, angle: ang, type: 'police',
        color: '#e8e8ea', driver: 'cop', cop: true
      });
      car.siren = Math.random() * 6;
      return car;
    },

    onExplosion: function (x, y, radius) {
      // les flics proches paniquent un peu : on ne fait rien de spécial
    },

    onCopDown: function () { }
  };
})(window.Chaos);
