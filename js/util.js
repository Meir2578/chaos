/* CHAOS - util.js : maths, RNG, petites aides */
window.Chaos = window.Chaos || {};
(function (C) {
  'use strict';
  var U = C.util = {};

  U.TAU = Math.PI * 2;
  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.sign = function (v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); };
  U.dist2 = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  U.dist = function (ax, ay, bx, by) { return Math.sqrt(U.dist2(ax, ay, bx, by)); };
  U.rand = function (a, b) { return a + Math.random() * (b - a); };
  U.randInt = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
  U.choice = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  U.chance = function (p) { return Math.random() < p; };
  U.pick = function (arr, rnd) { return arr[Math.floor((rnd || Math.random)() * arr.length)]; };

  // rapproche un angle d'une cible en tenant compte du tour complet
  U.angleTo = function (ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); };
  U.angleDelta = function (a, b) {
    var d = (b - a) % U.TAU;
    if (d > Math.PI) d -= U.TAU;
    if (d < -Math.PI) d += U.TAU;
    return d;
  };
  U.angleLerp = function (a, b, t) { return a + U.angleDelta(a, b) * U.clamp(t, 0, 1); };
  U.norm = function (x, y) {
    var l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l, l: l };
  };

  // RNG déterministe (mulberry32) : même ville pour une graine donnée
  U.Rng = function (seed) {
    var s = seed >>> 0;
    var f = function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = function (a, b) { return a + f() * (b - a); };
    f.int = function (a, b) { return Math.floor(a + f() * (b - a + 1)); };
    f.chance = function (p) { return f() < p; };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    return f;
  };

  U.rectOverlap = function (ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  };
  U.pointInRect = function (px, py, x, y, w, h) {
    return px >= x && px <= x + w && py >= y && py <= y + h;
  };

  // cercle (cx,cy,r) contre rectangle : renvoie la correction {x,y} ou null
  U.circleRect = function (cx, cy, r, rx, ry, rw, rh) {
    var nx = U.clamp(cx, rx, rx + rw);
    var ny = U.clamp(cy, ry, ry + rh);
    var dx = cx - nx, dy = cy - ny;
    var d2 = dx * dx + dy * dy;
    if (d2 > r * r) return null;
    if (d2 > 0.0001) {
      var d = Math.sqrt(d2);
      return { x: dx / d * (r - d), y: dy / d * (r - d), nx: dx / d, ny: dy / d, depth: r - d };
    }
    // centre dans le rectangle : pousse vers le côté le plus proche
    var left = cx - rx, right = rx + rw - cx, top = cy - ry, bottom = ry + rh - cy;
    var m = Math.min(left, right, top, bottom);
    if (m === left) return { x: -(left + r), y: 0, nx: -1, ny: 0, depth: left + r };
    if (m === right) return { x: right + r, y: 0, nx: 1, ny: 0, depth: right + r };
    if (m === top) return { x: 0, y: -(top + r), nx: 0, ny: -1, depth: top + r };
    return { x: 0, y: bottom + r, nx: 0, ny: 1, depth: bottom + r };
  };

  // grille spatiale simple pour les objets statiques (props, bâtiments)
  U.Grid = function (cell) {
    this.cell = cell;
    this.map = new Map();
  };
  U.Grid.prototype.key = function (ix, iy) { return ix * 73856093 ^ iy * 19349663; };
  U.Grid.prototype.insert = function (obj) {
    var c = this.cell;
    var x0 = Math.floor(obj.x / c), x1 = Math.floor((obj.x + (obj.w || 0)) / c);
    var y0 = Math.floor(obj.y / c), y1 = Math.floor((obj.y + (obj.h || 0)) / c);
    for (var ix = x0; ix <= x1; ix++) {
      for (var iy = y0; iy <= y1; iy++) {
        var k = this.key(ix, iy);
        var a = this.map.get(k);
        if (!a) { a = []; this.map.set(k, a); }
        a.push(obj);
      }
    }
  };
  U.Grid.prototype.query = function (x, y, w, h, out) {
    var c = this.cell, res = out || [];
    res.length = 0;
    var x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c);
    var y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c);
    var seen = null;
    if (x1 - x0 > 1 || y1 - y0 > 1) seen = new Set();
    for (var ix = x0; ix <= x1; ix++) {
      for (var iy = y0; iy <= y1; iy++) {
        var a = this.map.get(this.key(ix, iy));
        if (!a) continue;
        for (var i = 0; i < a.length; i++) {
          var o = a[i];
          if (seen) { if (seen.has(o)) continue; seen.add(o); }
          res.push(o);
        }
      }
    }
    return res;
  };

  // formatage score
  U.fmt = function (n) {
    n = Math.round(n);
    if (n < 1000) return String(n);
    if (n < 1000000) return (n / 1000).toFixed(n < 10000 ? 1 : 0) + 'k';
    return (n / 1000000).toFixed(1) + 'M';
  };

  U.fmtTime = function (sec) {
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };

  C.ns = function (obj, name, factory) { obj[name] = factory; return factory; };
})(window.Chaos);
