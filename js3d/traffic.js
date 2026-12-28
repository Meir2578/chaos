// CHAOS 3D - circulation : voitures qui roulent, s'arrêtent, et qu'on peut voler
window.C = window.C || {};
(function () {
  'use strict';

  var TYPES = ['sedan', 'sedan', 'sport', 'van'];

  var Traffic = {
    list: [], scene: null, city: null, max: 12,

    init: function (scene, city) {
      this.scene = scene; this.city = city;
      this.list = [];
      return this;
    },

    setMax: function (n) { this.max = Math.max(0, Math.min(18, n)); },

    spawnOne: function (nearPlayer) {
      var px = C.Player.x, pz = C.Player.z;
      for (var t = 0; t < 24; t++) {
        var axis = Math.random() < 0.5 ? 'x' : 'z';
        var roads = axis === 'z' ? C.City.roads.xs : C.City.roads.zs;
        var idx = Math.floor(Math.random() * roads.length);
        var along = C.lerp(-C.City.HALF, C.City.HALF, Math.random());
        var dir = Math.random() < 0.5 ? 1 : -1;
        var x = axis === 'z' ? roads[idx] + 3.4 * dir : along;
        var z = axis === 'z' ? along : roads[idx] + 3.4 * dir;
        var d = C.dist(x, z, px, pz);
        if (d < 45 || d > (nearPlayer ? 150 : 120)) continue;
        if (C.City.blocked(x, z, 2.4)) continue;
        var car = C.Cars.spawn(x, z, axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2),
          C.choice(TYPES));
        car.ai = 'traffic';
        car.cruise = C.rand(9, 15);
        var e = { car: car, axis: axis, dir: dir, roadIdx: idx, turnCd: 0 };
        this.list.push(e);
        return e;
      }
      return null;
    },

    // le joueur monte dedans : la voiture sort de la circulation
    release: function (car) {
      for (var i = 0; i < this.list.length; i++) {
        if (this.list[i].car === car) { this.list.splice(i, 1); return; }
      }
    },

    // voiture la plus menaçante autour d'un point (pour les piétons)
    threatNear: function (x, z, r) {
      var best = null, bd = r * r;
      for (var i = 0; i < this.list.length; i++) {
        var c = this.list[i].car;
        if (c.wrecked) continue;
        var d = C.dist2(x, z, c.x, c.z);
        if (d < bd && Math.abs(c.speed) > 2.5) { bd = d; best = c; }
      }
      var pc = C.Game && C.Game.car;
      if (pc && !pc.wrecked) {
        var dp = C.dist2(x, z, pc.x, pc.z);
        if (dp < bd && Math.abs(pc.speed) > 3) best = pc;
      }
      return best;
    },

    update: function (dt) {
      var px = C.Player.x, pz = C.Player.z;
      // effectif
      while (this.list.length < this.max) {
        if (!this.spawnOne(true)) break;
      }

      for (var i = this.list.length - 1; i >= 0; i--) {
        var e = this.list[i];
        var car = e.car;
        if (!car || car.wrecked || car.driver) {
          this.list.splice(i, 1);
          continue;
        }
        if (C.dist2(car.x, car.z, px, pz) > 240 * 240) {
          C.Cars.remove(car);
          this.list.splice(i, 1);
          continue;
        }

        var roads = e.axis === 'z' ? C.City.roads.xs : C.City.roads.zs;
        var cross = e.axis === 'z' ? C.City.roads.zs : C.City.roads.xs;
        var lane = 3.4 * e.dir;

        // vitesse voulue
        var want = car.cruise;
        var ahead = this.blockedAhead(e, car, 10);
        if (ahead) want = Math.max(0, ahead - 3);

        car.speed += C.clamp(want - car.speed, -16 * dt, 8 * dt);
        if (car.speed < 0.05 && want <= 0.05) car.speed = 0;

        // avance
        var move = car.speed * dt;
        if (e.axis === 'z') car.z += e.dir * move; else car.x += e.dir * move;
        if (e.axis === 'z') car.x = roads[e.roadIdx] + lane; else car.z = roads[e.roadIdx] + lane;
        car.heading = e.axis === 'z' ? (e.dir > 0 ? 0 : Math.PI) : (e.dir > 0 ? Math.PI / 2 : -Math.PI / 2);

        // sortie de carte : demi-tour
        var along = e.axis === 'z' ? car.z : car.x;
        if (Math.abs(along) > C.City.HALF + 10) {
          e.dir *= -1;
        }

        // tourner à une intersection
        e.turnCd -= dt;
        if (e.turnCd <= 0) {
          for (var k = 0; k < cross.length; k++) {
            var c0 = cross[k];
            if (Math.abs(along - c0) < 2.2) {
              if (Math.random() < 0.55) {
                var newAxis = e.axis === 'z' ? 'x' : 'z';
                var newRoads = newAxis === 'z' ? C.City.roads.xs : C.City.roads.zs;
                var newCross = newAxis === 'z' ? C.City.roads.zs : C.City.roads.xs;
                // la route de départ devient la route croisée
                var newIdx = newRoads.indexOf(c0);
                if (newIdx >= 0) {
                  // recale la voiture sur le milieu de l'intersection
                  if (e.axis === 'z') { car.x = c0; car.z = c0; }
                  else { car.x = c0; car.z = c0; }
                  e.axis = newAxis;
                  e.roadIdx = newIdx;
                  e.dir = Math.random() < 0.5 ? 1 : -1;
                  e.turnCd = 3.5;
                }
              } else {
                e.turnCd = 2.5;
              }
              break;
            }
          }
        }

        // feux : on s'arrête au feu rouge une fois sur deux à l'approche
        car.wheelSpin += car.speed * dt * 2.4;
        for (var w = 0; w < car.wheels.length; w++) car.wheels[w].rotation.x = car.wheelSpin;
      }
    },

    // renvoie la distance libre devant la voiture (freinage si obstacle)
    blockedAhead: function (e, car, range) {
      var fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      var free = range;
      var px = C.Player.x, pz = C.Player.z;
      var dPlayer = C.dist2(px, pz, car.x, car.z);
      if (dPlayer < range * range) {
        var ox = px - car.x, oz = pz - car.z;
        var t = ox * fx + oz * fz;
        if (t > 0 && t < free) free = t;
      }
      // voitures devant (circulation + joueur)
      for (var i = 0; i < C.Cars.list.length; i++) {
        var o = C.Cars.list[i];
        if (o === car || o.wrecked) continue;
        var dx = o.x - car.x, dz = o.z - car.z;
        var d2 = dx * dx + dz * dz;
        if (d2 > range * range) continue;
        var tt = dx * fx + dz * fz;
        if (tt <= 0) continue;
        var perp = Math.abs(-dx * fz + dz * fx);
        if (perp > 2.4) continue;
        if (tt < free) free = tt;
      }
      return free < range ? free : 0;
    }
  };

  C.Traffic = Traffic;
})();
