// CHAOS 3D - armes : définitions, modèles 3D, roue de sélection
window.C = window.C || {};
(function () {
  'use strict';

  var DEFS = {
    fist: { id: 'fist', name: 'POINGS', short: 'POINGS', melee: true, cd: 0.42, dmg: 16, color: '#c9d1e0' },
    pistol: { id: 'pistol', name: 'PISTOLET', short: 'PISTOLET', cd: 0.14, dmg: 22, auto: true, ammoKind: 'pistol', spread: 0.01, color: '#9fb4d6' },
    shotgun: { id: 'shotgun', name: 'FUSIL À POMPE', short: 'FUSIL', cd: 0.8, dmg: 13, pellets: 7, auto: true, ammoKind: 'shells', spread: 0.075, color: '#ffc46b' },
    sniper: { id: 'sniper', name: 'SNIPER', short: 'SNIPER', cd: 1.15, dmg: 150, auto: true, ammoKind: 'snipe', spread: 0.0015, range: 320, zoom: true, color: '#9ad7ff' },
    rocket: { id: 'rocket', name: 'LANCE-ROQUETTES', short: 'ROQUETTE', cd: 1.3, dmg: 0, auto: true, ammoKind: 'rockets', explosive: true, color: '#ff7a4d' }
  };

  var ORDER = ['fist', 'pistol', 'shotgun', 'sniper', 'rocket'];

  // ---- modèles 3D tenus en main (canon vers le bas dans l'espace du bras) ----
  function modelPistol() {
    var g = new THREE.Group();
    var body = C.box(0.13, 0.44, 0.15, 0x23262e);
    body.position.set(0, -0.42, 0.02); g.add(body);
    var grip = C.box(0.12, 0.2, 0.14, 0x171a20);
    grip.position.set(0, -0.16, -0.02); g.add(grip);
    return g;
  }

  function modelShotgun() {
    var g = new THREE.Group();
    var barrel = C.box(0.1, 1.0, 0.1, 0x2a2e36);
    barrel.position.set(0, -0.72, 0.03); g.add(barrel);
    var pump = C.box(0.15, 0.34, 0.16, 0x6b4a2a);
    pump.position.set(0, -0.62, 0.0); g.add(pump);
    var stock = C.box(0.12, 0.42, 0.14, 0x5a3c22);
    stock.position.set(0, -0.12, -0.05); g.add(stock);
    var breech = C.box(0.13, 0.2, 0.15, 0x3a3f49);
    breech.position.set(0, -0.28, 0.02); g.add(breech);
    return g;
  }

  function modelSniper() {
    var g = new THREE.Group();
    var body = C.box(0.11, 0.9, 0.12, 0x2b2f38);
    body.position.set(0, -0.66, 0.03); g.add(body);
    var barrel = C.box(0.06, 1.05, 0.06, 0x1d2129);
    barrel.position.set(0, -1.55, 0.03); g.add(barrel);
    var brake = C.box(0.1, 0.16, 0.1, 0x3c424e);
    brake.position.set(0, -2.1, 0.03); g.add(brake);
    var scope = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10), C.mat(0x14171d));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, -0.62, 0.19); g.add(scope);
    var lens = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 10), C.mat(0x5fb8ff));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.62, 0.41); g.add(lens);
    var stock = C.box(0.1, 0.42, 0.13, 0x3a2f24);
    stock.position.set(0, -0.1, -0.02); g.add(stock);
    var mag = C.box(0.09, 0.2, 0.11, 0x22262e);
    mag.position.set(0, -0.78, -0.1); g.add(mag);
    var bipod = C.box(0.03, 0.3, 0.03, 0x1a1d23);
    bipod.position.set(0.07, -1.85, 0.02); g.add(bipod);
    var bipod2 = C.box(0.03, 0.3, 0.03, 0x1a1d23);
    bipod2.position.set(-0.07, -1.85, 0.02); g.add(bipod2);
    return g;
  }

  function modelRocket() {
    var g = new THREE.Group();
    var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.35, 10), C.mat(0x3d4a3a));
    tube.position.set(0, -0.78, 0.02);
    g.add(tube);
    var front = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.24, 10), C.mat(0x2b3327));
    front.position.set(0, -1.46, 0.02); g.add(front);
    var back = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.22, 10), C.mat(0x2b3327));
    back.position.set(0, -0.12, 0.02); g.add(back);
    var grip = C.box(0.1, 0.22, 0.12, 0x22261f);
    grip.position.set(0, -0.5, -0.14); g.add(grip);
    var sight = C.box(0.06, 0.16, 0.1, 0x9aa37f);
    sight.position.set(0, -0.62, 0.16); g.add(sight);
    return g;
  }

  var Weapons = {
    DEFS: DEFS, ORDER: ORDER,
    wheelOpen: false, wheelIndex: 0, wheelCenter: { x: 0, y: 0 },

    def: function (id) { return DEFS[id] || DEFS.fist; },

    models: function () {
      return { fist: null, pistol: modelPistol(), shotgun: modelShotgun(), sniper: modelSniper(), rocket: modelRocket() };
    },

    // armes possédées (sauvegardées)
    owned: function () {
      var d = C.Save && C.Save.data;
      if (!d) return ['fist', 'pistol'];
      if (!d.weapons || !d.weapons.length) d.weapons = ['fist', 'pistol'];
      return d.weapons.filter(function (id) { return !!DEFS[id]; });
    },

    has: function (id) { return this.owned().indexOf(id) >= 0; },

    give: function (id) {
      if (!DEFS[id] || this.has(id)) return false;
      C.Save.data.weapons = this.owned().concat([id]);
      C.Save.save({ weapons: C.Save.data.weapons });
      return true;
    },

    ammo: function (id) {
      if (id === 'pistol') return C.Player.ammo;
      if (id === 'shotgun') return C.Player.shells || 0;
      if (id === 'sniper') return C.Player.snipe || 0;
      if (id === 'rocket') return C.Player.rockets || 0;
      return Infinity;
    },

    // accepte l'identifiant d'arme ou le type de munition
    addAmmo: function (kind, n) {
      var id = (kind === 'shells' || kind === 'shotgun') ? 'shotgun'
        : ((kind === 'snipe' || kind === 'sniper') ? 'sniper'
        : ((kind === 'rockets' || kind === 'rocket') ? 'rocket' : 'pistol'));
      if (id === 'pistol') { C.Player.ammo = C.clamp(C.Player.ammo + n, 0, 999); }
      else if (id === 'shotgun') { C.Player.shells = C.clamp((C.Player.shells || 0) + n, 0, 99); }
      else if (id === 'sniper') { C.Player.snipe = C.clamp((C.Player.snipe || 0) + n, 0, 60); }
      else { C.Player.rockets = C.clamp((C.Player.rockets || 0) + n, 0, 30); }
      if (C.UI) C.UI.refresh();
    },

    // équipe une arme si elle est possédée (et si elle a des munitions, sauf poings)
    equip: function (id) {
      if (!DEFS[id]) return false;
      if (!this.has(id)) { C.UI.toast('Arme non possédée', 1200); return false; }
      if (id !== 'fist' && this.ammo(id) <= 0) {
        C.UI.toast('Plus de munitions pour ' + DEFS[id].name, 1500);
        return false;
      }
      C.Player.setWeapon(id);
      C.UI.toast(DEFS[id].name, 900);
      return true;
    },

    next: function () {
      var own = this.owned();
      var i = own.indexOf(C.Player.weapon);
      for (var k = 1; k <= own.length; k++) {
        var id = own[(i + k) % own.length];
        if (id === 'fist' || this.ammo(id) > 0) { this.equip(id); return; }
      }
    },

    equipIndex: function (n) {
      var own = this.owned();
      var id = own[(n - 1) % own.length];
      if (id) this.equip(id);
    },

    // ---- roue radiale ----
    openAt: function (x, y) {
      var own = this.owned();
      if (!own.length) return;
      var R = 96;
      var cx = C.clamp(x, R + 16, window.innerWidth - R - 16);
      var cy = C.clamp(y, R + 16, window.innerHeight - R - 16);
      this.wheelCenter.x = cx; this.wheelCenter.y = cy;
      this.wheelIndex = Math.max(0, own.indexOf(C.Player.weapon));
      this.wheelOpen = true;
      C.UI.buildWheel(own, cx, cy, R);
      this.highlight();
    },

    move: function (x, y) {
      if (!this.wheelOpen) return;
      var dx = x - this.wheelCenter.x, dy = y - this.wheelCenter.y;
      var own = this.owned();
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 22) { this.highlight(); return; }   // pouce au centre : pas de changement
      var ang = Math.atan2(dy, dx);                // -PI..PI, 0 = droite
      var seg = (Math.PI * 2) / own.length;
      var idx = Math.round((ang + Math.PI / 2 + Math.PI * 2) / seg) % own.length;
      if (idx !== this.wheelIndex) { this.wheelIndex = idx; this.highlight(); }
    },

    highlight: function () {
      var own = this.owned();
      C.UI.highlightWheel(this.wheelIndex, own);
    },

    release: function (apply) {
      if (!this.wheelOpen) return;
      var own = this.owned();
      var id = own[this.wheelIndex];
      this.wheelOpen = false;
      C.UI.closeWheel();
      if (apply && id) this.equip(id);
    },

    // bouton tactile ARME : le doigt reste sur le bouton, on suit ses mouvements
    bindButton: function (btn) {
      var self = this;
      function start(e) {
        e.preventDefault(); e.stopPropagation();
        btn.classList.add('pressed');
        var r = btn.getBoundingClientRect();
        self.openAt(r.left + r.width / 2, r.top + r.height / 2 - 30);
      }
      function move(e) {
        e.preventDefault(); e.stopPropagation();
        var t = e.changedTouches ? e.changedTouches[0] : e;
        self.move(t.clientX, t.clientY);
      }
      function end(e) {
        e.preventDefault(); e.stopPropagation();
        btn.classList.remove('pressed');
        self.release(true);
      }
      btn.addEventListener('touchstart', start, { passive: false });
      btn.addEventListener('touchmove', move, { passive: false });
      btn.addEventListener('touchend', end, { passive: false });
      btn.addEventListener('touchcancel', end, { passive: false });
      if (C.Input && C.Input.touch) return;
      btn.addEventListener('mousedown', function (e) {
        e.preventDefault();
        start(e);
        var mm = function (ev) { self.move(ev.clientX, ev.clientY); };
        var mu = function () {
          document.removeEventListener('mousemove', mm);
          document.removeEventListener('mouseup', mu);
          self.release(true);
        };
        document.addEventListener('mousemove', mm);
        document.addEventListener('mouseup', mu);
      });
    },

    // clavier : Q ouvre la roue au centre
    openCenter: function () {
      this.openAt(window.innerWidth * 0.5, window.innerHeight * 0.5);
      var self = this;
      var mm = function (ev) { self.move(ev.clientX, ev.clientY); };
      var mu = function () {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
        self.release(true);
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
    }
  };

  C.Weapons = Weapons;
})();
