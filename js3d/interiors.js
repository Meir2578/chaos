// CHAOS 3D - intérieurs 3D des commerces : salle, comptoir, rayonnages, achats
window.C = window.C || {};
(function () {
  'use strict';

  var SHAPES = {
    medkit: { w: 0.55, h: 0.4, d: 0.4, color: 0xe8e8e8 },
    ammo: { w: 0.5, h: 0.34, d: 0.34, color: 0x3c4652 },
    sandwich: { w: 0.5, h: 0.26, d: 0.34, color: 0xe0b464 },
    snack: { w: 0.34, h: 0.34, d: 0.24, color: 0x6b3f2a },
    burger: { w: 0.46, h: 0.3, d: 0.4, color: 0xc98a3c },
    menu: { w: 0.56, h: 0.36, d: 0.4, color: 0xd9a13c },
    cafe: { w: 0.28, h: 0.34, d: 0.28, color: 0xf2ead8, round: true },
    repair: { w: 0.6, h: 0.3, d: 0.34, color: 0x4a6f8a },
    ammo2: { w: 0.56, h: 0.34, d: 0.34, color: 0x3c4652 },
    medkit2: { w: 0.55, h: 0.4, d: 0.4, color: 0xe8e8e8 },
    shotgun: { w: 1.1, h: 0.2, d: 0.2, color: 0x3a3f49 },
    rocket: { w: 1.2, h: 0.3, d: 0.3, color: 0x3d4a3a },
    shells: { w: 0.5, h: 0.3, d: 0.3, color: 0xc0392b },
    rockets: { w: 0.6, h: 0.4, d: 0.4, color: 0x4a5a44 }
  };

  var Interiors = {
    scene: null, city: null, items: [], counters: [],

    init: function (scene, city) {
      this.scene = scene; this.city = city;
      this.items = []; this.counters = [];
      for (var i = 0; i < city.shops.length; i++) this.build(city.shops[i]);
      return this;
    },

    build: function (shop) {
      var cat = C.Shops.catalog(shop.kind);
      if (!cat) return;
      var room = shop.room;
      var g = new THREE.Group();
      var bx = shop.x, bz = shop.z;
      var backZ = room.minZ + 0.6;
      var floorY = 0.19;

      // comptoir en travers, près du fond
      var counterZ = room.minZ + 4.2;
      var counter = C.box(9.5, 1.1, 1.5, shop.kind === 'resto' ? 0x7a4a2c : (shop.kind === 'garage' ? 0x4a5058 : 0x8a6a4a));
      counter.position.set(bx, floorY + 0.55, counterZ);
      g.add(counter);
      var top = C.box(9.9, 0.16, 1.9, 0xd8d2c0);
      top.position.set(bx, floorY + 1.16, counterZ);
      g.add(top);
      this.city.colliders.push(C.aabb(bx, counterZ, 4.95, 0.95));

      // caissier derrière le comptoir
      var clerk = new THREE.Group();
      var ct = C.box(0.62, 0.7, 0.36, shop.kind === 'resto' ? 0xe8e2d2 : 0x2f5f8a);
      ct.position.y = 1.15; clerk.add(ct);
      var ch = C.box(0.34, 0.34, 0.32, 0xd9a077); ch.position.y = 1.66; clerk.add(ch);
      var cl = C.box(0.5, 0.75, 0.3, 0x2b2f38); cl.position.y = 0.4; clerk.add(cl);
      clerk.position.set(bx - 2.4, floorY, counterZ - 1.4);
      clerk.rotation.y = 0;
      g.add(clerk);
      this.counters.push({ x: bx - 2.4, z: counterZ - 1.4, shop: shop });

      // rayonnages le long des murs
      // produits colorés sur les rayonnages (on lit la marchandise)
      var PROD = [0xd94f3d, 0xe8c341, 0x39a86a, 0x3d6fd9, 0xe07a2c, 0xdedede, 0x8f4fd9];
      for (var pr = 0; pr < 10; pr++) {
        var pcol = PROD[pr % PROD.length];
        var side = pr % 2 === 0 ? -1 : 1;
        var pxx = side < 0 ? room.minX + 1.6 : room.maxX - 1.6;
        var pzz = room.minZ + 5.2 + (pr % 5) * 1.15;
        var ppy = 0.19 + 0.5 + (pr % 3) * 0.62 + 0.19;
        var prod = C.box(0.34, 0.38, 0.34, pcol);
        prod.position.set(pxx + (side < 0 ? 0.55 : -0.55), ppy, pzz);
        prod.rotation.y = pr;
        g.add(prod);
      }

      // bandeau de couleur sur le mur du fond
      var band = C.box(19, 1.5, 0.12, shop.kind === 'resto' ? 0x8a2f1c : (shop.kind === 'garage' ? 0x1f4a63 : 0x1c5c38));
      band.position.set(bx, 3.4, room.minZ + 0.62);
      g.add(band);

      var shelfZ = room.minZ + 7.6;
      for (var s = 0; s < 2; s++) {
        var sx = s === 0 ? room.minX + 1.6 : room.maxX - 1.6;
        var shelf = C.box(1.5, 2.0, 6.5, 0x9a8f7c);
        shelf.position.set(sx, floorY + 1.0, shelfZ);
        g.add(shelf);
        this.city.colliders.push(C.aabb(sx, shelfZ, 0.85, 3.25));
        // étagères visuelles
        for (var e = 0; e < 3; e++) {
          var plank = C.box(1.7, 0.1, 6.4, 0xc7bda6);
          plank.position.set(sx, floorY + 0.5 + e * 0.62, shelfZ);
          g.add(plank);
        }
      }

      // néons au plafond
      for (var n = 0; n < 3; n++) {
        var neon = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff6da }));
        neon.position.set(bx, room.h - 0.5, room.minZ + 3 + n * 4.5);
        g.add(neon);
      }

      // tapis d'entrée
      var mat = C.box(3.6, 0.06, 1.4, 0x3a3f49);
      mat.position.set(shop.door.x, floorY + 0.02, room.maxZ - 1.2);
      g.add(mat);

      // objets en vente : posés sur le comptoir et les rayonnages
      var items = cat.items;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var sh = SHAPES[it.id] || { w: 0.5, h: 0.4, d: 0.4, color: 0xcccccc };
        var mesh;
        if (sh.round) mesh = new THREE.Mesh(new THREE.CylinderGeometry(sh.w / 2, sh.w / 2, sh.h, 10), C.mat(sh.color));
        else mesh = C.box(sh.w, sh.h, sh.d, sh.color);
        var px, pz, py;
        if (i < 3) {
          // sur le comptoir, alignés devant le joueur
          px = bx - 2.4 + (i - 1) * 2.9;
          pz = counterZ + 0.1;
          py = floorY + 1.24 + sh.h / 2;
        } else {
          px = room.maxX - 1.6;
          pz = shelfZ + (i - 3) * 1.8 - 1.2;
          py = floorY + 0.5 + 0.1 + sh.h / 2;
        }
        mesh.position.set(px, py, pz);
        mesh.rotation.y = 0.3;
        g.add(mesh);

        // petit socle lumineux sous l'article (repère visuel, le prix est dans le bandeau)
        var pad = C.box(sh.w + 0.14, 0.04, sh.d + 0.14, 0xffd34d);
        pad.position.set(px, py - sh.h / 2 - 0.02, pz);
        g.add(pad);
        var label = null;

        this.items.push({
          shop: shop, def: it, mesh: mesh, label: label,
          x: px, z: pz, y: py, price: it.price
        });
      }

      // enseigne intérieure
      var wallSign = new THREE.Mesh(
        new THREE.PlaneGeometry(7, 1.6),
        new THREE.MeshBasicMaterial({ map: C.signTexture(cat.title, '#16202c', '#b8ffcf', 640, 140) })
      );
      wallSign.position.set(bx, room.h - 1.6, room.minZ + 0.55);
      g.add(wallSign);

      this.scene.add(g);
      shop.group = g;
    },

    nearest: function (x, z) {
      var best = null, bd = 2.6 * 2.6;
      for (var i = 0; i < this.items.length; i++) {
        var it = this.items[i];
        var d = C.dist2(x, z, it.x, it.z);
        if (d < bd) { bd = d; best = it; }
      }
      return best;
    },

    nearestCounter: function (x, z) {
      var best = null, bd = 3.4 * 3.4;
      for (var i = 0; i < this.counters.length; i++) {
        var c = this.counters[i];
        var d = C.dist2(x, z, c.x, c.z);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    },

    buy: function (entry) {
      if (!entry) return false;
      var money = C.Save.data.money || 0;
      if (money < entry.price) { C.UI.toast('Pas assez d\'argent (' + entry.price + ' $)', 1500); return false; }
      var res = entry.def.act();
      if (res === null) { C.UI.toast('Impossible pour le moment', 1600); return false; }
      C.Save.data.money = money - entry.price;
      C.Save.save({
        money: C.Save.data.money,
        health: C.Player.hp,
        ammo: C.Player.ammo,
        shells: C.Player.shells,
        rockets: C.Player.rockets,
        weapons: C.Save.data.weapons
      });
      C.UI.toast(entry.def.name + ' : ' + res + '  (−' + entry.price + ' $)', 1700);
      if (C.Game) { C.Game.audio.cash(); C.Game.addChaos(1); }
      C.UI.refresh();
      return true;
    },

    update: function (dt) {
      if (!C.Game || !C.Game.camera) return;
      var cp = C.Game.camera.position;
      var px = C.Player.x, pz = C.Player.z;
      // on ne dessine l'intérieur que quand on est près (ou dedans)
      for (var s = 0; s < this.city.shops.length; s++) {
        var shop = this.city.shops[s];
        if (!shop.group) continue;
        var d2 = C.dist2(px, pz, shop.x, shop.z);
        shop.group.visible = d2 < 80 * 80;
      }
      // l'article le plus proche est mis en avant (il grossit un peu)
      var best = null, bd = 2.8 * 2.8;
      for (var i = 0; i < this.items.length; i++) {
        var dd = C.dist2(px, pz, this.items[i].x, this.items[i].z);
        if (dd < bd) { bd = dd; best = this.items[i]; }
      }
      for (var j = 0; j < this.items.length; j++) {
        var it = this.items[j];
        var k = (it === best) ? 1.25 : 1;
        it.mesh.scale.setScalar(k);
      }
    }
  };

  C.Interiors = Interiors;
})();
