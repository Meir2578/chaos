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
    if (mat && mat.userData && mat.userData.uvScale) {
      geo = geo.clone();
      var arr = new Float32Array(items.length * 2);
      for (var k = 0; k < items.length; k++) {
        arr[k * 2] = (items[k].sx || 1) / 7;
        arr[k * 2 + 1] = (items[k].sz || 1) / 7;
      }
      geo.setAttribute('uvScale', new THREE.InstancedBufferAttribute(arr, 2));
    }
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
    colliders: [], buildings: [], shops: [], trees: [], lamps: [], rooms: [],
    roads: { xs: [], zs: [] }, group: null, spawn: { x: 0, z: 0 },
    props: [],

    blockCenter: blockCenter,
    roadCenter: roadCenter,

    build: function (scene) {
      var rng = C.makeRng(20261228);
      var g = new THREE.Group();
      this.group = g;
      this.colliders = []; this.buildings = []; this.shops = []; this.trees = []; this.lamps = [];
      this.rooms = []; this.props = [];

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
      var roadMesh = instanced(C.unitBox(), C.Render.roadMaterial(), roadItems);
      g.add(roadMesh);
      this.roadMesh = roadMesh;
      g.add(instanced(C.unitBox(), new THREE.MeshBasicMaterial({ color: 0xcfc8ae }), lineItems));

      // ---- blocs : trottoir, terrain, bâtiments ----
      var shopBlocks = { '2,5': 'shop', '5,2': 'resto', '6,5': 'garage' };
      var hospitalBlocks = { '3,6': 1 };
      var parkBlocks = { '0,0': 1, '7,7': 1, '3,3': 1, '6,1': 1, '1,6': 1 };
      var plazaBlocks = { '4,4': 1 };
      var buildingItems = [], roofItems = [], lampItems = [], lampHeadItems = [], treeItems = [], trunkItems = [];
      var binItems = [], hydrantItems = [], benchItems = [], poleItems = [], lightBoxItems = [], coneItems = [];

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

          // mobilier de trottoir : poubelles, bouches d'incendie, bancs, cônes
          for (var n = 0; n < 3; n++) {
            var side = Math.floor(rng() * 4);
            var along = C.lerp(-15, 15, rng());
            var off = (BLOCK / 2) - 2.2;
            var px2 = side === 0 ? cx + along : (side === 1 ? cx + along : (side === 2 ? cx + off : cx - off));
            var pz2 = side === 0 ? cz + off : (side === 1 ? cz - off : cz + along);
            var kind = rng();
            if (kind < 0.45) binItems.push({ x: px2, y: 0.62, z: pz2, sx: 0.62, sy: 1.0, sz: 0.62, ry: rng() * 3 });
            else if (kind < 0.7) hydrantItems.push({ x: px2, y: 0.42, z: pz2, sx: 0.34, sy: 0.84, sz: 0.34 });
            else benchItems.push({ x: px2, y: 0.34, z: pz2, sx: 1.9, sy: 0.16, sz: 0.62, ry: rng() < 0.5 ? 0 : Math.PI / 2 });
          }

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

          if (hospitalBlocks[key]) {
            var hosp = this.makeShop(g, cx, cz, 'hospital', rng);
            this.hospital = { x: hosp.door.x, z: hosp.door.z };
            continue;
          }

          if (shopKind) {
            var s = this.makeShop(g, cx, cz, shopKind, rng);
            this.shops.push(s);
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

      g.add(instanced(C.unitBox(), C.Render.facadeMaterial(), buildingItems));
      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), roofItems));
      g.add(instanced(C.unitBox(), C.Render.sidewalkMaterial(), slabItems));
      g.add(instanced(C.unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), plotItems));
      g.add(instanced(new THREE.ConeGeometry(1, 1, 7), C.mat(C.PALETTE.tree), treeItems));
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), C.mat(C.PALETTE.trunk), trunkItems));

      // ---- mobilier de rue ----
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.44, 1, 7), C.mat(0x4a6b4a), binItems));
      g.add(instanced(C.unitBox(), C.mat(0xb03a2e), hydrantItems));
      g.add(instanced(C.unitBox(), C.mat(0x7a5c3a), benchItems));

      // ---- réverbères + feux de circulation ----
      for (i = 0; i < xs.length; i++) {
        for (j = 0; j < zs.length; j++) {
          var lx = xs[i] + ROAD / 2 + 1.2, lz = zs[j] + ROAD / 2 + 1.2;
          lampItems.push({ x: lx, y: 2.6, z: lz, sx: 0.22, sy: 5.2, sz: 0.22 });
          lampHeadItems.push({ x: lx, y: 5.3, z: lz, sx: 0.7, sy: 0.35, sz: 0.7 });
          this.lamps.push({ x: lx, z: lz });
          // feu de circulation à l'angle opposé
          if (i < xs.length - 1 && j < zs.length - 1) {
            var tx2 = xs[i] - ROAD / 2 - 1.4, tz2 = zs[j] - ROAD / 2 - 1.4;
            poleItems.push({ x: tx2, y: 2.0, z: tz2, sx: 0.18, sy: 4.0, sz: 0.18 });
            lightBoxItems.push({ x: tx2, y: 3.9, z: tz2, sx: 0.34, sy: 0.9, sz: 0.34 });
          }
        }
      }
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), C.mat(0x3a3f4a), lampItems));
      this.lampHeads = instanced(C.unitBox(), new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), lampHeadItems);
      g.add(this.lampHeads);
      g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), C.mat(0x2f343d), poleItems));
      g.add(instanced(C.unitBox(), C.mat(0x1d2129), lightBoxItems));

      // ---- mobilier solide : on ne traverse plus poubelles, bornes, bancs, lampadaires ----
      var fi;
      for (fi = 0; fi < binItems.length; fi++) this.colliders.push(C.aabb(binItems[fi].x, binItems[fi].z, 0.42, 0.42));
      for (fi = 0; fi < hydrantItems.length; fi++) this.colliders.push(C.aabb(hydrantItems[fi].x, hydrantItems[fi].z, 0.30, 0.30));
      for (fi = 0; fi < benchItems.length; fi++) {
        var bb = benchItems[fi];
        var bhw = bb.ry ? 0.95 : 0.36, bhd = bb.ry ? 0.36 : 0.95;
        this.colliders.push(C.aabb(bb.x, bb.z, bhw, bhd));
      }
      for (fi = 0; fi < lampItems.length; fi++) this.colliders.push(C.aabb(lampItems[fi].x, lampItems[fi].z, 0.34, 0.34));
      for (fi = 0; fi < poleItems.length; fi++) this.colliders.push(C.aabb(poleItems[fi].x, poleItems[fi].z, 0.28, 0.28));
      this.grid = null;

      // ---- panneaux publicitaires ----
      var ads = ['CHAOS COLA', 'PIZZA 24/7', 'AUTO MOTO', 'TACOS', 'NUIT BLANCHE', 'CASH & CARRY'];
      for (var a = 0; a < 6; a++) {
        var bl = this.buildings[Math.floor(rng() * this.buildings.length)];
        var tex = C.signTexture(ads[a], '#101725', '#ffd34d', 512, 160);
        var pl = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4), new THREE.MeshBasicMaterial({ map: tex }));
        pl.position.set(bl.cx, 7.2, bl.maxZ + 0.15);
        g.add(pl);
      }

      scene.add(g);
      this.spawn = { x: roadCenter(0), z: 0 };
      return this;
    },

    // commerce : murs avec une porte, salle intérieure vide (meublée par Interiors)
    makeShop: function (g, cx, cz, kind, rng) {
      var data = kind === 'resto'
        ? { name: 'RESTO DU COIN', sign: '#8a2f1c', fg: '#ffe9b0', color: C.PALETTE.restaurantWall, tag: 'resto' }
        : kind === 'garage'
          ? { name: 'GARAGE CHAOS', sign: '#20303f', fg: '#7fe0ff', color: 0x8fa6b8, tag: 'garage' }
          : kind === 'hospital'
            ? { name: 'HOPITAL', sign: '#7a1220', fg: '#ffffff', color: 0xe4e7ec, tag: 'hospital' }
            : { name: 'SUPERETTE', sign: '#1c3d2a', fg: '#b8ffcf', color: C.PALETTE.shopWall, tag: 'shop' };

      var w = 22, d = 16, h = kind === 'garage' ? 6.5 : (kind === 'hospital' ? 10 : 7.5);
      var bx = cx, bz = cz + 4;
      var t = 0.5;                       // épaisseur des murs
      var doorW = 3.8;
      var doorX = bx + w * 0.28;
      var frontZ = bz + d / 2, backZ = bz - d / 2;
      var leftX = bx - w / 2, rightX = bx + w / 2;
      var wallColor = data.color;

      function wall(px, py, pz, sw, sh, sd, color) {
        var m = C.box(sw, sh, sd, color === undefined ? wallColor : color);
        m.position.set(px, py, pz);
        g.add(m);
        return m;
      }

      // murs (la façade est coupée par la porte)
      wall(bx, h / 2 + 0.18, backZ, w, h, t);
      wall(leftX, h / 2 + 0.18, bz, t, h, d);
      wall(rightX, h / 2 + 0.18, bz, t, h, d);
      var segW = (w / 2) - (doorW / 2) - (doorX - bx);
      wall(bx - w / 2 + (doorX - doorW / 2 - leftX) / 2, h / 2 + 0.18, frontZ, doorX - doorW / 2 - leftX, h, t);
      wall(rightX - (rightX - doorX - doorW / 2) / 2, h / 2 + 0.18, frontZ, rightX - (doorX + doorW / 2), h, t);
      // linteau au-dessus de la porte
      wall(doorX, h - 1.4, frontZ, doorW, 2.8, t, wallColor);

      // sol de la salle
      var floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t, d - 2 * t), C.mat(kind === 'resto' ? 0x6b4a3a : (kind === 'garage' ? 0x3f444b : 0xcfc7b6)));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(bx, 0.19, bz);
      g.add(floor);

      // plafond (vue de l'extérieur, sous le toit)
      var ceil = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t, d - 2 * t), C.mat(0x2b2f37));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(bx, h - 0.1, bz);
      g.add(ceil);

      // toit plat
      var roof = C.box(w + 1.4, 0.8, d + 1.4, 0x4c515c);
      roof.position.set(bx, h + 0.55, bz);
      g.add(roof);

      // enseigne sur la façade
      var tex = C.signTexture(data.name, data.sign, data.fg, 640, 140);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, 2.4), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(bx, h - 1.3, frontZ + 0.3);
      g.add(sign);

      if (kind === 'hospital') {
        var crossMat = C.mat(0xd22a2a);
        var crossV = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 0.3), crossMat);
        crossV.position.set(bx, h - 4.4, frontZ + 0.35);
        g.add(crossV);
        var crossH = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.9, 0.3), crossMat);
        crossH.position.set(bx, h - 4.4, frontZ + 0.35);
        g.add(crossH);
      }

      // vitrines de part et d'autre de la porte
      var glassMat = new THREE.MeshBasicMaterial({ color: 0x2a3f4d, transparent: true, opacity: 0.55 });
      var gw1 = doorX - doorW / 2 - leftX - 1.4;
      var gl1 = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, gw1), 2.6), glassMat);
      gl1.position.set(leftX + 0.7 + gw1 / 2, 1.7, frontZ + 0.3);
      g.add(gl1);
      var gw2 = rightX - doorX - doorW / 2 - 1.4;
      var gl2 = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, gw2), 2.6), glassMat);
      gl2.position.set(doorX + doorW / 2 + 0.7 + gw2 / 2, 1.7, frontZ + 0.3);
      g.add(gl2);

      // marqueur d'entrée sur le trottoir
      var ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 20), new THREE.MeshBasicMaterial({ color: 0xffd34d, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(doorX, 0.2, frontZ + 3.2);
      g.add(ring);
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9, 8), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.28, depthWrite: false }));
      beam.position.set(doorX, 4.6, frontZ + 3.2);
      g.add(beam);

      // collisions : murs seulement, la porte reste libre
      var colBack = C.aabb(bx, backZ, w / 2, t / 2);
      var colLeft = C.aabb(leftX, bz, t / 2, d / 2);
      var colRight = C.aabb(rightX, bz, t / 2, d / 2);
      var colF1 = C.aabb((leftX + doorX - doorW / 2) / 2, frontZ, (doorX - doorW / 2 - leftX) / 2, t / 2);
      var colF2 = C.aabb((rightX + doorX + doorW / 2) / 2, frontZ, (rightX - doorX - doorW / 2) / 2, t / 2);
      var walls = [colBack, colLeft, colRight, colF1, colF2];
      for (var wi = 0; wi < walls.length; wi++) this.colliders.push(walls[wi]);

      var room = {
        minX: leftX + t, maxX: rightX - t,
        minZ: backZ + t, maxZ: frontZ - t,
        h: h - 0.4, cx: bx, cz: bz
      };
      this.rooms.push(room);

      return {
        kind: data.tag, name: data.name,
        x: bx, z: bz,
        door: { x: doorX, z: frontZ + 2.6 },
        inside: { x: doorX, z: bz + 2 },
        bounds: C.aabb(bx, bz, w / 2, d / 2),
        room: room,
        ring: ring,
        beam: beam
      };
    },

    // pièce dans laquelle se trouve le point (intérieurs de commerce)
    roomAt: function (x, z) {
      for (var i = 0; i < this.rooms.length; i++) {
        var r = this.rooms[i];
        if (x > r.minX - 0.6 && x < r.maxX + 0.6 && z > r.minZ - 0.6 && z < r.maxZ + 0.6) return r;
      }
      return null;
    },

    // grille grossiere : evite de parcourir tous les colliders a chaque appel
    GRID_CELL: 12,
    grid: null, gridCount: -1,
    buildGrid: function () {
      var CS = this.GRID_CELL, c = this.colliders, g = {};
      for (var i = 0; i < c.length; i++) {
        var b = c[i];
        var x0 = Math.floor(b.minX / CS), x1 = Math.floor(b.maxX / CS);
        var z0 = Math.floor(b.minZ / CS), z1 = Math.floor(b.maxZ / CS);
        for (var gx = x0; gx <= x1; gx++) {
          for (var gz = z0; gz <= z1; gz++) {
            var k = gx * 10007 + gz;
            var arr = g[k];
            if (!arr) { arr = g[k] = []; }
            arr.push(b);
          }
        }
      }
      this.grid = g;
      this.gridCount = c.length;
    },

    // collision cercle -> ville
    blocked: function (x, z, r) {
      if (!this.grid || this.gridCount !== this.colliders.length) this.buildGrid();
      var CS = this.GRID_CELL, g = this.grid;
      var x0 = Math.floor((x - r) / CS), x1 = Math.floor((x + r) / CS);
      var z0 = Math.floor((z - r) / CS), z1 = Math.floor((z + r) / CS);
      for (var gx = x0; gx <= x1; gx++) {
        for (var gz = z0; gz <= z1; gz++) {
          var arr = g[gx * 10007 + gz];
          if (!arr) continue;
          for (var i = 0; i < arr.length; i++) if (C.circleAabb(x, z, r, arr[i])) return arr[i];
        }
      }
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
