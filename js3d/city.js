// CHAOS 3D - ville en monde ouvert (low-poly, géométrie instanciée)
window.C = window.C || {};
(function () {
  'use strict';

  var GRID = 8;                 // blocs par côté
  var BLOCK = 40;               // emprise d'un bloc (trottoir compris)
  var ROAD = 15;                // largeur de route
  var STEP = BLOCK + ROAD;
  var HALF = (GRID * STEP) / 2; // 220

  function blockCenter(i) { return (i - (GRID - 1) / 2) * STEP; }
  function roadCenter(i) { return blockCenter(i) + STEP / 2; }

  function instanced(geo, mat, items) {
    var mesh = new THREE.InstancedMesh(geo, mat, items.length);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    var col = new THREE.Color();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      p.set(it.x, it.y || 0, it.z);
      s.set(it.sx || 1, it.sy || 1, it.sz || 1);
      q.setFromEuler(new THREE.Euler(0, it.ry || 0, 0));
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      if (it.color !== undefined) { col.setHex(it.color); mesh.setColorAt(i, col); }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  var City = {
    GRID: GRID, BLOCK: BLOCK, ROAD: ROAD, STEP: STEP, HALF: HALF,
    colliders: [], buildings: [], shops: [], trees: [], lamps: [],
    roads: { xs: [], zs: [] }, group: null, spawn: { x: 0, z: 0 },

    blockCenter: blockCenter,
    roadCenter: roadCenter,

    build: function (scene) {
      var rng = C.makeRng(20261228);
      var g = new THREE.Group();
      this.group = g;
      this.colliders = []; this.buildings = []; this.shops = []; this.trees = []; this.lamps = [];

      // ---- routes et trottoirs ----
      var xs = [], zs = [], i, j;
      for (i = -1; i < GRID; i++) { xs.push(roadCenter(i)); zs.push(roadCenter(i)); }
      this.roads.xs = xs; this.roads.zs = zs;
      var span = GRID * STEP + ROAD;

      var ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), C.mat(0x39412f));
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.02;
      g.add(ground);

      var roadItems = [], lineItems = [], slabItems = [], plotItems = [];
      for (i = 0; i < xs.length; i++) {
        roadItems.push({ x: 0, y: 0.01, z: zs[i], sx: span, sy: 0.04, sz: ROAD });
        roadItems.push({ x: xs[i], y: 0.01, z: 0, sx: ROAD, sy: 0.04, sz: span });
        // lignes pointillées
        for (var d = -span / 2 + 4; d < span / 2; d += 9) {
          lineItems.push({ x: d, y: 0.04, z: zs[i], sx: 3.4, sy: 0.02, sz: 0.42 });
          lineItems.push({ x: xs[i], y: 0.04, z: d, sx: 0.42, sy: 0.02, sz: 3.4 });
        }
      }
      var roadMesh = instanced(C.unitBox(), C.mat(0x2b2f39), roadItems);
      g.add(roadMesh);
      g.add(instanced(C.unitBox(), new THREE.MeshBasicMaterial({ color: 0xcfc8ae }), lineItems));

      // ---- blocs : trottoir, terrain, bâtiments ----
      var shopBlocks = { '2,5': 'shop', '5,2': 'resto', '6,5': 'garage' };
      var parkBlocks = { '0,0': 1, '7,7': 1, '3,3': 1, '6,1': 1, '1,6': 1 };
      var plazaBlocks = { '4,4': 1 };
      var buildingItems = [], roofItems = [], lampItems = [], lampHeadItems = [], treeItems = [], trunkItems = [], signMeshes = [];

      for (i = 0; i < GRID; i++) {
        for (j = 0; j < GRID; j++) {
          var cx = blockCenter(i), cz = blockCenter(j);
          slabItems.push({ x: cx, y: 0.06, z: cz, sx: BLOCK, sy: 0.12, sz: BLOCK, color: 0x8d919c });
          var key = i + ',' + j;
          var isPark = !!parkBlocks[key];
          var isPlaza = !!plazaBlocks[key];
          var shopKind = shopBlocks[key];

          plotItems.push({
            x: cx, y: 0.13, z: cz, sx: BLOCK - 8, sy: 0.1, sz: BLOCK - 8,
            color: isPark ? 0x4a6b3f : (isPlaza ? 0xa8a292 : 0x6d6f78)
          });

          if (isPark) {
            for (var t = 0; t < 9; t++) {
              var tx = cx + C.lerp(-13, 13, rng()), tz = cz + C.lerp(-13, 13, rng());
              var th = 3.6 + rng() * 2.2;
              trunkItems.push({ x: tx, y: 0.7, z: tz, sx: 0.55, sy: 1.5, sz: 0.55 });
              treeItems.push({ x: tx, y: 1.4 + th * 0.45, z: tz, sx: 2.6 + rng(), sy: th, sz: 2.6 + rng() });
              this.trees.push({ x: tx, z: tz });
            }
            continue;
          }

          if (isPlaza) {
            var fount = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 1.1, 12), C.mat(0xb9b2a0));
            fount.position.set(cx, 0.6, cz);
            g.add(fount);
            var water = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.12, 12), new THREE.MeshLambertMaterial({ color: 0x4f8fd6 }));
            water.position.set(cx, 1.16, cz);
            g.add(water);
            this.colliders.push(C.aabb(cx, cz, 4.6, 4.6));
            for (var b = 0; b < 4; b++) {
              var ang = b * Math.PI / 2 + Math.PI / 4;
              var bx = cx + Math.cos(ang) * 13, bz = cz + Math.sin(ang) * 13;
              var bench = C.box(3.4, 0.5, 1.1, 0x7a5c3a);
              bench.position.set(bx, 0.55, bz); bench.rotation.y = -ang; g.add(bench);
            }
            continue;
          }

          if (shopKind) {
            var s = this.makeShop(g, cx, cz, shopKind, rng);
            this.shops.push(s);
            this.colliders.push(s.collider);
            this.buildings.push(s.collider);
            continue;
          }

          // 1 à 3 bâtiments par bloc
          var count = rng() < 0.35 ? 1 : (rng() < 0.7 ? 2 : 3);
          var slots = count === 1 ? [[0, 0, 26, 26]] :
            count === 2 ? [[-8, 0, 14, 26], [8, 0, 14, 26]] :
              [[-8, -8, 14, 14], [8, -8, 14, 14], [0, 9, 26, 10]];
          for (var k = 0; k < slots.length; k++) {
            var sl = slots[k];
            var w = sl[2] - rng() * 3, dp = sl[3] - rng() * 3;
            var h = 8 + Math.pow(rng(), 2) * 34;
            var bx2 = cx + sl[0], bz2 = cz + sl[1];
            var color = C.PALETTE.walls[Math.floor(rng() * C.PALETTE.walls.length)];
            buildingItems.push({ x: bx2, y: h / 2 + 0.18, z: bz2, sx: w, sy: h, sz: dp, color: color });
            roofItems.push({ x: bx2, y: h + 0.5, z: bz2, sx: w + 0.7, sy: 0.7, sz: dp + 0.7, color: C.PALETTE.roofs[Math.floor(rng() * C.PALETTE.roofs.length)] });
            if (h > 24 && rng() < 0.6) {
              // petit volume sur le toit
              buildingItems.push({ x: bx2 + C.lerp(-4, 4, rng()), y: h + 2.4, z: bz2 + C.lerp(-4, 4, rng()), sx: 4, sy: 3.6, sz: 4, color: 0x8a8f99 });
            }
            var col = C.aabb(bx2, bz2, w / 2, dp / 2);
            this.colliders.push(col);
            this.buildings.push(col);
          }
        }
      }

      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), buildingItems));
      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), roofItems));
      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), slabItems));
      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), plotItems));
      g.add(instanced(new THREE.ConeGeometry(1, 1, 7), C.mat(C.PALETTE.tree), treeItems));
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), C.mat(C.PALETTE.trunk), trunkItems));

      // ---- réverbères ----
      for (i = 0; i < xs.length; i++) {
        for (j = 0; j < zs.length; j++) {
          var lx = xs[i] + ROAD / 2 + 1.2, lz = zs[j] + ROAD / 2 + 1.2;
          lampItems.push({ x: lx, y: 2.6, z: lz, sx: 0.22, sy: 5.2, sz: 0.22 });
          lampHeadItems.push({ x: lx, y: 5.3, z: lz, sx: 0.7, sy: 0.35, sz: 0.7 });
          this.lamps.push({ x: lx, z: lz });
        }
      }
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), C.mat(0x3a3f4a), lampItems));
      g.add(instanced(C.unitBox(), new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), lampHeadItems));

      scene.add(g);
      this.spawn = { x: roadCenter(0), z: 0 };
      return this;
    },

    makeShop: function (g, cx, cz, kind, rng) {
      var data = kind === 'resto'
        ? { name: 'RESTO DU COIN', sign: '#8a2f1c', fg: '#ffe9b0', color: C.PALETTE.restaurantWall, tag: 'resto' }
        : kind === 'garage'
          ? { name: 'GARAGE CHAOS', sign: '#20303f', fg: '#7fe0ff', color: 0x8fa6b8, tag: 'garage' }
          : { name: 'SUPERETTE', sign: '#1c3d2a', fg: '#b8ffcf', color: C.PALETTE.shopWall, tag: 'shop' };

      var w = 22, d = 16, h = kind === 'garage' ? 6.5 : 7.5;
      var bx = cx, bz = cz + 4;
      var body = C.box(w, h, d, data.color);
      body.position.set(bx, h / 2 + 0.18, bz);
      g.add(body);

      // toit plat + auvent
      var roof = C.box(w + 1.4, 0.8, d + 1.4, 0x4c515c);
      roof.position.set(bx, h + 0.55, bz);
      g.add(roof);

      // enseigne sur la façade (côté +Z, face à la route)
      var tex = C.signTexture(data.name, data.sign, data.fg, 640, 140);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, 2.4), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(bx, h - 1.3, bz + d / 2 + 0.06);
      g.add(sign);

      // vitrine
      var glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, 2.6), new THREE.MeshBasicMaterial({ color: 0x2a3f4d }));
      glass.position.set(bx, 1.6, bz + d / 2 + 0.05);
      g.add(glass);

      // porte + marqueur d'entrée
      var doorX = bx + w * 0.28;
      var door = C.box(3, 3.2, 0.3, 0x11151b);
      door.position.set(doorX, 1.6, bz + d / 2 + 0.1);
      g.add(door);

      var ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 20), new THREE.MeshBasicMaterial({ color: 0xffd34d, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(doorX, 0.2, bz + d / 2 + 3.2);
      g.add(ring);

      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9, 8), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.35 }));
      beam.position.set(doorX, 4.6, bz + d / 2 + 3.2);
      g.add(beam);

      return {
        kind: data.tag, name: data.name,
        x: bx, z: bz,
        door: { x: doorX, z: bz + d / 2 + 3.2 },
        collider: C.aabb(bx, bz, w / 2, d / 2),
        ring: ring
      };
    },

    // collision cercle -> ville
    blocked: function (x, z, r) {
      var c = this.colliders;
      for (var i = 0; i < c.length; i++) if (C.circleAabb(x, z, r, c[i])) return c[i];
      return null;
    },

    // point libre aléatoire sur une route
    randomRoadPoint: function (rng) {
      rng = rng || Math.random;
      var alongZ = rng() < 0.5;
      var line = this.roads.xs[Math.floor(rng() * this.roads.xs.length)];
      var along = C.lerp(-HALF, HALF, rng());
      return alongZ ? { x: line, z: along, axis: 'z' } : { x: along, z: line, axis: 'x' };
    }
  };

  C.City = City;
})();
