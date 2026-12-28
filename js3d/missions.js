// CHAOS 3D - missions
window.C = window.C || {};
(function () {
  'use strict';

  var KINDS = ['delivery', 'rush', 'demolition', 'elimination', 'package'];

  var Missions = {
    scene: null, city: null,
    index: 0, state: 'idle', cur: null, chainDone: 0,
    hittables: [],      // objets destructibles / cibles (touchés par les balles)
    mark: { x: 0, z: 0, y: 0 },
    beam: null, ring: null,
    pendingTimer: 0,

    init: function (scene, city) {
      this.scene = scene; this.city = city;
      var g = new THREE.Group();
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 24, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 13;
      g.add(beam);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.12, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.3;
      g.add(ring);
      g.visible = false;
      scene.add(g);
      this.beam = g; this.ring = ring;
      return this;
    },

    info: function () {
      if (!this.cur) return null;
      return {
        kind: this.cur.label,
        title: this.cur.title,
        obj: this.cur.objectiveText(),
        timer: this.cur.timeLeft > 0 ? Math.ceil(this.cur.timeLeft) : 0,
        reward: this.cur.reward
      };
    },

    markerPos: function () { return this.cur ? this.mark : null; },

    startNext: function () {
      this.start(KINDS[this.index % KINDS.length]);
    },

    start: function (kind) {
      this.clear();
      var level = Math.floor(this.chainDone / KINDS.length);
      var m = { kind: kind, reward: 0, timeLeft: 0, done: false, level: level, data: {} };
      var rng = Math.random;

      if (kind === 'delivery') {
        var car = this.pickFreeCar();
        if (!car) { this.index++; this.startNext(); return; }
        var drop = this.farPoint(car.x, car.z, 90);
        m.label = 'LIVRAISON';
        m.title = 'Livrer la voiture';
        m.reward = 320 + level * 60;
        m.data.car = car; m.data.drop = drop;
        m.objectiveText = function () { return 'Conduis la voiture marquée jusqu\'au point de livraison.'; };
        m.target = function (self) {
          if (C.Game && C.Game.car === self.data.car) return self.data.drop;
          return self.data.car.wrecked ? self.data.drop : { x: self.data.car.x, z: self.data.car.z };
        };
      } else if (kind === 'rush') {
        var p = this.farPoint(C.Player.x, C.Player.z, 110);
        m.label = 'CONTRE LA MONTRE';
        m.title = 'Arriver à temps';
        m.reward = 260 + level * 50;
        m.timeLeft = 55 - Math.min(20, level * 5);
        m.data.drop = p;
        m.objectiveText = function () { return 'Atteins le point en ' + Math.ceil(m.timeLeft) + ' s. Cours ou vole une voiture.'; };
        m.target = function () { return m.data.drop; };
      } else if (kind === 'demolition') {
        var spot = this.freePoint();
        var n = 4 + Math.min(4, level);
        m.label = 'DÉMOLITION';
        m.title = 'Tout casser';
        m.reward = 300 + level * 60;
        m.timeLeft = 150;
        m.data.spot = spot; m.data.total = n; m.data.broken = 0;
        this.spawnCrates(spot, n);
        m.objectiveText = function () { return 'Détruis ' + n + ' caisses (' + m.data.broken + '/' + n + '). Tire ou frappe.'; };
        m.target = function () { return m.data.spot; };
      } else if (kind === 'elimination') {
        var sp = this.freePoint();
        m.label = 'ÉLIMINATION';
        m.title = 'Éliminer la cible';
        m.reward = 380 + level * 70;
        m.timeLeft = 120;
        m.data.npc = this.spawnTarget(sp);
        m.objectiveText = function () { return 'Élimine la cible en rouge. Elle va fuir.'; };
        m.target = function () { return m.data.npc ? { x: m.data.npc.mesh.position.x, z: m.data.npc.mesh.position.z } : sp; };
      } else {
        var pick = this.freePoint();
        var back = this.farPoint(pick.x, pick.z, 70);
        m.label = 'COLIS';
        m.title = 'Rapporter le colis';
        m.reward = 280 + level * 50;
        m.timeLeft = 140;
        m.data.pick = pick; m.data.back = back; m.data.carried = false;
        this.spawnPackage(pick);
        m.objectiveText = function () {
          return m.data.carried ? 'Rapporte le colis au point de dépôt.' : 'Récupère le colis (point jaune).';
        };
        m.target = function () { return m.data.carried ? m.data.back : m.data.pick; };
      }

      this.cur = m;
      this.state = 'active';
      this.updateMarker();
      if (C.UI) C.UI.toast(m.label + ' : ' + m.title, 2200);
      return m;
    },

    pickFreeCar: function () {
      var list = C.Cars.list.filter(function (c) { return !c.wrecked && !c.police; });
      if (!list.length) return null;
      var best = null, bd = 1e9;
      for (var i = 0; i < list.length; i++) {
        var d = C.dist2(list[i].x, list[i].z, C.Player.x, C.Player.z);
        if (d < bd) { bd = d; best = list[i]; }
      }
      return best;
    },

    freePoint: function () {
      for (var i = 0; i < 40; i++) {
        var p = this.city.randomRoadPoint(Math.random);
        if (!this.city.blocked(p.x, p.z, 3)) return p;
      }
      return { x: 0, z: 0 };
    },

    farPoint: function (x, z, minDist) {
      var best = null, bd = -1;
      for (var i = 0; i < 60; i++) {
        var p = this.city.randomRoadPoint(Math.random);
        if (this.city.blocked(p.x, p.z, 3)) continue;
        var d = C.dist(p.x, p.z, x, z);
        if (d > bd) { bd = d; best = p; }
        if (d > minDist) return p;
      }
      return best || { x: 0, z: 0 };
    },

    spawnCrates: function (spot, n) {
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + Math.random();
        var r = 4 + Math.random() * 7;
        var x = spot.x + Math.cos(a) * r, z = spot.z + Math.sin(a) * r;
        if (this.city.blocked(x, z, 1.4)) { x = spot.x + C.rand(-3, 3); z = spot.z + C.rand(-3, 3); }
        var barrel = Math.random() < 0.5;
        var mesh = barrel
          ? new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 8), C.mat(0xb03a2e))
          : new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), C.mat(0xa8763f));
        mesh.position.set(x, barrel ? 0.75 : 0.6, z);
        this.scene.add(mesh);
        var entry = { mesh: mesh, hp: 30, kind: 'crate', radius: 1.1, mission: true };
        mesh.userData.hitRef = { hittable: entry };
        this.hittables.push(entry);
      }
    },

    spawnTarget: function (spot) {
      var g = new THREE.Group();
      var torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.74, 0.38), C.mat(0xd62d2d));
      torso.position.y = 1.18; g.add(torso);
      var head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), C.mat(0xd9a077));
      head.position.y = 1.72; g.add(head);
      var legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.3), C.mat(0x2b2f38));
      legs.position.y = 0.4; g.add(legs);
      g.position.set(spot.x, 0, spot.z);
      this.scene.add(g);
      var npc = { mesh: g, hp: 45, home: spot, wander: Math.random() * 6, speed: 2.6, kind: 'npc' };
      var entry = { mesh: g, hp: 45, kind: 'npc', radius: 1.0, npc: npc, mission: true };
      g.userData.hitRef = { hittable: entry };
      this.hittables.push(entry);
      return npc;
    },

    spawnPackage: function (spot) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), C.mat(0xc9a227));
      m.position.set(spot.x, 0.6, spot.z);
      this.scene.add(m);
      this.cur.data.pkg = m;
    },

    updateMarker: function () {
      if (!this.cur) { this.beam.visible = false; return; }
      var t = this.cur.target(this.cur);
      if (!t) { this.beam.visible = false; return; }
      this.mark.x = t.x; this.mark.z = t.z;
      var px = C.Game && C.Game.car ? C.Game.car.x : C.Player.x;
      var pz = C.Game && C.Game.car ? C.Game.car.z : C.Player.z;
      this.beam.visible = C.dist(px, pz, t.x, t.z) > 7;
      this.beam.position.set(t.x, 0, t.z);
      this.ring.rotation.z += 0.02;
    },

    hit: function (obj, dmg) {
      if (!obj || obj.hp === undefined) return;
      obj.hp -= dmg;
      if (obj.hp > 0) {
        C.FX.burst(obj.mesh.position.clone(), 0xd9b26a, 5, 0.4, 4, 0.7, 0.4);
        return;
      }
      // détruit
      var pos = obj.mesh.position.clone();
      if (obj.kind === 'crate') {
        C.FX.explosion(pos, 0.6);
        this.scene.remove(obj.mesh); C.dispose(obj.mesh);
        this.hittables.splice(this.hittables.indexOf(obj), 1);
        if (this.cur && this.cur.kind === 'demolition') {
          this.cur.data.broken++;
          if (C.Game) C.Game.addChaos(4);
          if (this.cur.data.broken >= this.cur.data.total) this.complete();
        }
      } else if (obj.kind === 'npc') {
        C.FX.burst(pos.clone().setY(1.2), 0xd62d2d, 16, 0.6, 6, 1, 0.8);
        this.scene.remove(obj.mesh); C.dispose(obj.mesh);
        this.hittables.splice(this.hittables.indexOf(obj), 1);
        if (C.Game) { C.Game.addChaos(18); C.Game.onKill(); }
        if (this.cur && this.cur.kind === 'elimination') this.complete();
      }
    },

    complete: function () {
      if (!this.cur || this.cur.done) return;
      this.cur.done = true;
      this.state = 'done';
      this.chainDone++;
      this.index++;
      if (C.Game) C.Game.onMissionComplete(this.cur.reward);
      this.pendingTimer = 3.2;
      this.beam.visible = false;
    },

    fail: function (reason) {
      if (!this.cur || this.cur.done) return;
      this.cur.done = true;
      this.state = 'failed';
      if (C.UI) C.UI.toast('Mission échouée' + (reason ? ' : ' + reason : ''), 2400);
      this.pendingTimer = 2.6;
      this.beam.visible = false;
    },

    clear: function () {
      // retire les objets de mission
      for (var i = this.hittables.length - 1; i >= 0; i--) {
        var o = this.hittables[i];
        if (o.mission) {
          this.scene.remove(o.mesh); C.dispose(o.mesh);
          this.hittables.splice(i, 1);
        }
      }
      if (this.cur && this.cur.data && this.cur.data.pkg) {
        this.scene.remove(this.cur.data.pkg); C.dispose(this.cur.data.pkg);
      }
    },

    update: function (dt) {
      if (this.pendingTimer > 0) {
        this.pendingTimer -= dt;
        if (this.pendingTimer <= 0) {
          if (this.state === 'done') this.startNext();
          else this.start(this.cur ? this.cur.kind : KINDS[this.index % KINDS.length]);
        }
      }
      var m = this.cur;
      if (!m || m.done) return;

      if (m.timeLeft > 0) {
        m.timeLeft -= dt;
        if (m.timeLeft <= 0) { this.fail('temps écoulé'); return; }
      }

      var P = C.Player;
      if (m.kind === 'rush') {
        if (C.dist(P.x, P.z, m.data.drop.x, m.data.drop.z) < 7) this.complete();
      } else if (m.kind === 'delivery') {
        var car = m.data.car;
        if (car.wrecked) { this.fail('voiture détruite'); return; }
        if (C.Game && C.Game.car === car && C.dist(car.x, car.z, m.data.drop.x, m.data.drop.z) < 9) this.complete();
      } else if (m.kind === 'package') {
        if (!m.data.carried) {
          if (C.dist(P.x, P.z, m.data.pick.x, m.data.pick.z) < 3.2) {
            m.data.carried = true;
            if (m.data.pkg) { this.scene.remove(m.data.pkg); C.dispose(m.data.pkg); m.data.pkg = null; }
            if (C.UI) C.UI.toast('Colis récupéré', 1600);
          }
        } else if (C.dist(P.x, P.z, m.data.back.x, m.data.back.z) < 5) {
          this.complete();
        }
      } else if (m.kind === 'elimination') {
        var npc = m.data.npc;
        if (npc && !npc.dead) {
          var d = C.dist(P.x, P.z, npc.mesh.position.x, npc.mesh.position.z);
          var away = d < 18;
          var tx, tz;
          if (away) {
            var ang = Math.atan2(npc.mesh.position.x - P.x, npc.mesh.position.z - P.z);
            tx = npc.mesh.position.x + Math.sin(ang) * 4;
            tz = npc.mesh.position.z + Math.cos(ang) * 4;
          } else {
            npc.wander -= dt;
            if (npc.wander <= 0) { npc.wander = 3 + Math.random() * 4; npc.dir = Math.random() * Math.PI * 2; }
            tx = npc.mesh.position.x + Math.sin(npc.dir || 0) * 3;
            tz = npc.mesh.position.z + Math.cos(npc.dir || 0) * 3;
          }
          var sp = (away ? 4.6 : 1.8) * dt;
          var dx = tx - npc.mesh.position.x, dz = tz - npc.mesh.position.z;
          var l = Math.sqrt(dx * dx + dz * dz) || 1;
          var nx = npc.mesh.position.x + dx / l * sp, nz = npc.mesh.position.z + dz / l * sp;
          if (!C.City.blocked(nx, nz, 0.5)) npc.mesh.position.set(nx, 0, nz);
          npc.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
      this.updateMarker();
    }
  };

  C.Missions = Missions;
})();
