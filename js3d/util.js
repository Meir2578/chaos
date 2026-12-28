// CHAOS 3D - utilitaires
window.C = window.C || {};
(function () {
  'use strict';

  C.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  C.lerp = function (a, b, t) { return a + (b - a) * t; };
  C.rand = function (a, b) { return a + Math.random() * (b - a); };
  C.randInt = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
  C.choice = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  C.dist2 = function (ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
  C.dist = function (ax, az, bx, bz) { return Math.sqrt(C.dist2(ax, az, bx, bz)); };
  C.wrapAngle = function (a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  C.angleTo = function (from, to) { return C.wrapAngle(to - from); };

  // RNG déterministe (la ville doit être la même à chaque chargement)
  C.makeRng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  C.PALETTE = {
    road: 0x2a2e38,
    roadLine: 0xd8d2b8,
    sidewalk: 0x8b8f9a,
    ground: 0x3b4a3a,
    grass: 0x4a6b3f,
    asphaltDark: 0x23262e,
    walls: [0xc8b9a6, 0xa9b6c4, 0xd6c4a8, 0xb3a7b8, 0x9fb2a8, 0xd9cdbd, 0x8f9aad, 0xc2a894, 0xb9c6cf],
    roofs: [0x5b5f6b, 0x6c5a4e, 0x4d5560, 0x7a6a58],
    shopWall: 0xe8d9b0,
    restaurantWall: 0xd98a6a,
    tree: 0x2f7a3f,
    trunk: 0x5a4632,
    lamp: 0xfff0c4
  };

  C.mats = {};
  C.mat = function (color, opts) {
    var key = color + '|' + JSON.stringify(opts || {});
    if (!C.mats[key]) {
      var p = { color: color };
      if (opts) for (var k in opts) p[k] = opts[k];
      C.mats[key] = new THREE.MeshLambertMaterial(p);
    }
    return C.mats[key];
  };

  C.box = function (w, h, d, color, opts) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), C.mat(color, opts));
    return m;
  };

  // Géométrie partagée pour les instances
  C.unitBox = function () { return new THREE.BoxGeometry(1, 1, 1); };

  C.dispose = function (obj) {
    if (!obj) return;
    obj.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        var m = o.material;
        if (m.map) m.map.dispose();
        m.dispose();
      }
    });
  };

  // Texte -> texture (panneaux, enseignes)
  C.signTexture = function (text, bg, fg, w, h) {
    var cv = document.createElement('canvas');
    cv.width = w || 512; cv.height = h || 128;
    var g = cv.getContext('2d');
    g.fillStyle = bg || '#111418';
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = fg || '#ffd34d';
    var size = Math.floor(cv.height * 0.52);
    var pad = cv.width * 0.06;
    g.font = 'bold ' + size + 'px Arial Black, Arial, sans-serif';
    while (size > 10 && g.measureText(text).width > cv.width - pad * 2) {
      size -= 2;
      g.font = 'bold ' + size + 'px Arial Black, Arial, sans-serif';
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, cv.width / 2, cv.height / 2 + cv.height * 0.03);
    var tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 2;
    return tex;
  };

  C.fmt = function (n) { return Math.round(n).toLocaleString('fr-FR'); };

  // AABB helpers
  C.aabb = function (cx, cz, hw, hd) {
    return { minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd, cx: cx, cz: cz, hw: hw, hd: hd };
  };
  C.pointInAabb = function (x, z, a, pad) {
    pad = pad || 0;
    return x > a.minX - pad && x < a.maxX + pad && z > a.minZ - pad && z < a.maxZ + pad;
  };
  C.circleAabb = function (x, z, r, a) {
    var nx = C.clamp(x, a.minX, a.maxX), nz = C.clamp(z, a.minZ, a.maxZ);
    return C.dist2(x, z, nx, nz) < r * r;
  };
})();
