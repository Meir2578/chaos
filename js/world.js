/* CHAOS - world.js : génération et dessin de la ville */
(function (C) {
  'use strict';
  var U = C.util;

  var CFG = C.CFG = { N: 8, BLOCK: 360, ROAD: 96, SIDEWALK: 18 };
  CFG.CELL = CFG.BLOCK + CFG.ROAD;
  CFG.SIZE = CFG.N * CFG.CELL + CFG.ROAD;

  var COL = C.COLORS = {
    asphalt: '#2b3037',
    asphalt2: '#31373f',
    line: '#c9cf8a',
    sidewalk: '#7c8290',
    curb: '#565c67',
    concrete: '#5a606b',
    grass: '#3f5f34',
    grass2: '#48693a',
    lot: '#4a5058'
  };

  /* ---------- types de props ---------- */
  var PROPS = C.PROPS = {
    barrel:  { w: 22, h: 22, hp: 22, score: 150, explosive: true, solid: true, r: 11 },
    crate:   { w: 26, h: 26, hp: 16, score: 90, solid: false, r: 13 },
    trash:   { w: 18, h: 18, hp: 8, score: 50, solid: false, r: 9 },
    hydrant: { w: 14, h: 14, hp: 12, score: 70, solid: false, r: 7, water: true },
    lamp:    { w: 10, h: 10, hp: 16, score: 80, solid: true, r: 5 },
    tree:    { w: 30, h: 30, hp: 26, score: 110, solid: true, r: 9 },
    bench:   { w: 40, h: 14, hp: 10, score: 60, solid: false, r: 12 },
    fence:   { w: 46, h: 10, hp: 14, score: 60, solid: true, r: 10 },
    newsbox: { w: 16, h: 14, hp: 9, score: 50, solid: false, r: 8 },
    fountain: { w: 76, h: 76, hp: 60, score: 300, solid: true, r: 38, water: true }
  };

  var BUILDING_COLORS = [
    ['#5c5950', '#9c968a'], ['#4f423a', '#8d7867'], ['#414b54', '#7c8894'],
    ['#584446', '#9c7d7d'], ['#46523f', '#7d8d78'], ['#5a5240', '#9c8f74'],
    ['#42474f', '#7b8291'], ['#5e4c42', '#a08573'], ['#4c5059', '#8b9099']
  ];

  var World = C.World = {
    generate: function (seed) {
      var rnd = U.Rng(seed || 1);
      var W = {
        seed: seed, size: CFG.SIZE,
        blocks: [], buildings: [], props: [], parkSpots: [], parkSpots2: [],
        bgrid: new U.Grid(180), pgrid: new U.Grid(128),
        spawn: { x: 0, y: 0 }
      };

      for (var iy = 0; iy < CFG.N; iy++) {
        for (var ix = 0; ix < CFG.N; ix++) {
          makeBlock(W, ix, iy, rnd);
        }
      }

      // point d'apparition : milieu d'une route près du centre
      var c = Math.floor(CFG.N / 2) * CFG.CELL + CFG.ROAD / 2;
      W.spawn.x = c;
      W.spawn.y = c + CFG.CELL;

      for (var i = 0; i < W.props.length; i++) W.pgrid.insert(W.props[i]);
      for (var j = 0; j < W.buildings.length; j++) W.bgrid.insert(W.buildings[j]);
      W.nProps = W.props.length;
      return W;
    },

    /* ---- requêtes ---- */
    buildingsNear: function (W, x, y, w, h) {
      return W.bgrid.query(x, y, w, h, []);
    },
    propsNear: function (W, x, y, w, h) {
      return W.pgrid.query(x, y, w, h, []);
    },
    // pousse un cercle hors des bâtiments ; renvoie true si contact
    resolveCircle: function (W, e) {
      var list = W.bgrid.query(e.x - 2, e.y - 2, 4, 4, []);
      var hit = false;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        var c = U.circleRect(e.x, e.y, e.r, b.x, b.y, b.w, b.h);
        if (c) {
          e.x += c.x; e.y += c.y; hit = true;
          if (e.vx !== undefined) {
            var d = e.vx * c.nx + e.vy * c.ny;
            if (d < 0) { e.vx -= c.nx * d * 1.4; e.vy -= c.ny * d * 1.4; }
          }
        }
      }
      var m = 6;
      e.x = U.clamp(e.x, m, W.size - m);
      e.y = U.clamp(e.y, m, W.size - m);
      return hit;
    },
    randomRoadPoint: function (W, rnd) {
      rnd = rnd || Math.random;
      var k = Math.floor(rnd() * (CFG.N + 1));
      var along = rnd() * CFG.SIZE;
      if (rnd() < 0.5) {
        return { x: along, y: k * CFG.CELL + CFG.ROAD / 2, horizontal: true };
      }
      return { x: k * CFG.CELL + CFG.ROAD / 2, y: along, horizontal: false };
    },

    /* ---- dessin du sol ---- */
    drawGround: function (ctx, W, cam, vw, vh) {
      var x0 = cam.x - vw / 2 - 40, y0 = cam.y - vh / 2 - 40;
      var x1 = x0 + vw + 80, y1 = y0 + vh + 80;

      ctx.fillStyle = COL.asphalt;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

      // blocs visibles
      var i0 = Math.max(0, Math.floor((x0 - CFG.ROAD) / CFG.CELL) - 1);
      var i1 = Math.min(CFG.N - 1, Math.ceil((x1 - CFG.ROAD) / CFG.CELL) + 1);
      var j0 = Math.max(0, Math.floor((y0 - CFG.ROAD) / CFG.CELL) - 1);
      var j1 = Math.min(CFG.N - 1, Math.ceil((y1 - CFG.ROAD) / CFG.CELL) + 1);

      for (var iy = j0; iy <= j1; iy++) {
        for (var ix = i0; ix <= i1; ix++) {
          var b = W.blocks[iy * CFG.N + ix];
          if (b) this.drawBlockGround(ctx, b);
        }
      }

      // marquages routiers
      ctx.strokeStyle = COL.line;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      ctx.setLineDash([26, 30]);
      var r0 = Math.max(0, Math.floor(x0 / CFG.CELL));
      var r1 = Math.min(CFG.N, Math.ceil(x1 / CFG.CELL));
      var s0 = Math.max(0, Math.floor(y0 / CFG.CELL));
      var s1 = Math.min(CFG.N, Math.ceil(y1 / CFG.CELL));
      ctx.beginPath();
      for (var a = r0; a <= r1; a++) {
        var rx = a * CFG.CELL + CFG.ROAD / 2;
        ctx.moveTo(rx, y0); ctx.lineTo(rx, y1);
      }
      for (var bq = s0; bq <= s1; bq++) {
        var ry = bq * CFG.CELL + CFG.ROAD / 2;
        ctx.moveTo(x0, ry); ctx.lineTo(x1, ry);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // passages piétons aux carrefours
      ctx.fillStyle = 'rgba(220,226,235,.22)';
      for (var cy = s0; cy <= s1; cy++) {
        for (var cx = r0; cx <= r1; cx++) {
          var ix0 = cx * CFG.CELL, iy0 = cy * CFG.CELL;
          if (ix0 > x1 || iy0 > y1 || ix0 + CFG.ROAD < x0 || iy0 + CFG.ROAD < y0) continue;
          this.zebra(ctx, ix0 + 6, iy0 - 12, CFG.ROAD - 12, 9, false);
          this.zebra(ctx, ix0 + 6, iy0 + CFG.ROAD + 3, CFG.ROAD - 12, 9, false);
          this.zebra(ctx, ix0 - 12, iy0 + 6, 9, CFG.ROAD - 12, true);
          this.zebra(ctx, ix0 + CFG.ROAD + 3, iy0 + 6, 9, CFG.ROAD - 12, true);
        }
      }
    },

    zebra: function (ctx, x, y, w, h, vertical) {
      var step = 13, sw = 6;
      if (vertical) {
        for (var i = 0; i < h; i += step) ctx.fillRect(x, y + i, w, Math.min(sw, h - i));
      } else {
        for (var j = 0; j < w; j += step) ctx.fillRect(x + j, y, Math.min(sw, w - j), h);
      }
    },

    drawBlockGround: function (ctx, b) {
      var S = CFG.SIDEWALK;
      // trottoir
      ctx.fillStyle = COL.sidewalk;
      ctx.fillRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16);
      ctx.strokeStyle = COL.curb;
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16);
      // intérieur
      ctx.fillStyle = b.type === 'park' ? COL.grass : (b.type === 'lot' ? COL.lot : COL.concrete);
      ctx.fillRect(b.x + S, b.y + S, b.w - S * 2, b.h - S * 2);
      if (b.type === 'park') {
        ctx.fillStyle = COL.grass2;
        for (var i = 0; i < b.patches.length; i++) {
          var p = b.patches[i];
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, U.TAU);
          ctx.fill();
        }
        // allées
        ctx.strokeStyle = '#7b7466';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(b.x + S, b.y + b.h / 2);
        ctx.lineTo(b.x + b.w - S, b.y + b.h / 2);
        ctx.moveTo(b.x + b.w / 2, b.y + S);
        ctx.lineTo(b.x + b.w / 2, b.y + b.h - S);
        ctx.stroke();
      }
      if (b.type === 'lot') {
        ctx.strokeStyle = 'rgba(230,235,245,.28)';
        ctx.lineWidth = 2;
        for (var k = 0; k < b.slots.length; k++) {
          var s = b.slots[k];
          ctx.strokeRect(s.x, s.y, s.w, s.h);
        }
      }
    },

    /* ---- bâtiments ---- */
    drawBuildings: function (ctx, W, cam, vw, vh) {
      var x0 = cam.x - vw / 2 - 60, y0 = cam.y - vh / 2 - 60;
      var list = W.bgrid.query(x0, y0, vw + 120, vh + 120, []);
      var seen = new Set();
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (seen.has(b)) continue;
        seen.add(b);
        this.drawBuilding(ctx, b);
      }
    },

    drawBuilding: function (ctx, b) {
      var sh = 4 + b.floors * 1.5;
      // ombre portée
      ctx.fillStyle = 'rgba(0,0,0,.36)';
      ctx.fillRect(b.x + sh, b.y + sh, b.w, b.h);
      // murs (teinte sombre) : visible sur les côtés sud / est
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      // toit décalé vers le nord-ouest : donne la hauteur
      var inset = 3 + Math.min(6, b.floors);
      ctx.fillStyle = b.roof;
      ctx.fillRect(b.x, b.y, b.w - inset, b.h - inset);
      // arête éclairée (nord / ouest)
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x + 1, b.y + b.h - inset - 1);
      ctx.lineTo(b.x + 1, b.y + 1);
      ctx.lineTo(b.x + b.w - inset - 1, b.y + 1);
      ctx.stroke();
      // arête du toit
      ctx.strokeStyle = 'rgba(0,0,0,.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - inset - 1, b.h - inset - 1);
      // fenêtres éclairées sur la façade sud
      if (b.win && b.h > 46 && inset >= 5) {
        var wy = b.y + b.h - inset + 2;
        for (var w = 0; w < b.win.length; w++) {
          if (!b.win[w]) continue;
          ctx.fillStyle = 'rgba(255,214,140,.5)';
          ctx.fillRect(b.x + 6 + w * 13, wy, 5, Math.max(1, inset - 4));
        }
      }
      // détails de toit
      for (var i = 0; i < b.details.length; i++) {
        var d = b.details[i];
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fillRect(d.x + 2, d.y + 2, d.w, d.h);
        ctx.fillStyle = d.c;
        ctx.fillRect(d.x, d.y, d.w, d.h);
        ctx.strokeStyle = 'rgba(255,255,255,.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(d.x + 0.5, d.y + 0.5, d.w - 1, d.h - 1);
      }
    },

    /* ---- props ---- */
    drawProps: function (ctx, W, cam, vw, vh) {
      var x0 = cam.x - vw / 2 - 50, y0 = cam.y - vh / 2 - 50;
      var list = W.pgrid.query(x0, y0, vw + 100, vh + 100, []);
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.dead) continue;
        this.drawProp(ctx, p);
      }
    },

    drawProp: function (ctx, p) {
      var x = p.x, y = p.y;
      if (p.shake) {
        x += Math.sin(p.shake * 60) * p.shake * 6;
        y += Math.cos(p.shake * 47) * p.shake * 6;
      }
      switch (p.type) {
        case 'barrel':
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.beginPath(); ctx.ellipse(x + 3, y + 4, 11, 11, 0, 0, U.TAU); ctx.fill();
          ctx.fillStyle = p.hp < 10 ? '#7d3a25' : '#b8472c';
          ctx.beginPath(); ctx.arc(x, y, 11, 0, U.TAU); ctx.fill();
          ctx.strokeStyle = '#e2b23a'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, 7, 0, U.TAU); ctx.stroke();
          break;
        case 'crate':
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.fillRect(x - 11, y - 10, 26, 26);
          ctx.fillStyle = p.hp < 8 ? '#7d5c2c' : '#a57b3f';
          ctx.fillRect(x - 13, y - 13, 26, 26);
          ctx.strokeStyle = '#6b4c22'; ctx.lineWidth = 2;
          ctx.strokeRect(x - 13, y - 13, 26, 26);
          ctx.beginPath(); ctx.moveTo(x - 13, y - 13); ctx.lineTo(x + 13, y + 13);
          ctx.moveTo(x + 13, y - 13); ctx.lineTo(x - 13, y + 13); ctx.stroke();
          break;
        case 'trash':
          ctx.fillStyle = 'rgba(0,0,0,.28)';
          ctx.fillRect(x - 7, y - 6, 18, 18);
          ctx.fillStyle = '#3f4a54';
          ctx.fillRect(x - 9, y - 9, 18, 18);
          ctx.fillStyle = '#2c343c';
          ctx.fillRect(x - 10, y - 10, 20, 4);
          break;
        case 'hydrant':
          ctx.fillStyle = 'rgba(0,0,0,.28)';
          ctx.beginPath(); ctx.arc(x + 2, y + 3, 7, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#c0392b';
          ctx.fillRect(x - 5, y - 7, 10, 14);
          ctx.fillStyle = '#e05a45';
          ctx.fillRect(x - 7, y - 3, 14, 4);
          break;
        case 'lamp':
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.beginPath(); ctx.arc(x + 2, y + 2, 6, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#2b3239';
          ctx.beginPath(); ctx.arc(x, y, 5, 0, U.TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,236,180,.55)';
          ctx.beginPath(); ctx.arc(x, y, 3, 0, U.TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,236,180,.08)';
          ctx.beginPath(); ctx.arc(x, y, 26, 0, U.TAU); ctx.fill();
          break;
        case 'tree':
          ctx.fillStyle = 'rgba(0,0,0,.32)';
          ctx.beginPath(); ctx.ellipse(x + 5, y + 6, 15, 13, 0, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#2f4a26';
          ctx.beginPath(); ctx.arc(x, y, 15, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#3f6333';
          ctx.beginPath(); ctx.arc(x - 4, y - 4, 10, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#4d7740';
          ctx.beginPath(); ctx.arc(x + 4, y + 2, 7, 0, U.TAU); ctx.fill();
          break;
        case 'bench':
          ctx.fillStyle = 'rgba(0,0,0,.28)';
          ctx.fillRect(x - 18, y - 4, 40, 14);
          ctx.fillStyle = '#7a5230';
          ctx.fillRect(x - 20, y - 7, 40, 14);
          ctx.fillStyle = '#8d6039';
          for (var s = 0; s < 4; s++) ctx.fillRect(x - 18, y - 5 + s * 3, 36, 2);
          break;
        case 'fence':
          ctx.fillStyle = 'rgba(0,0,0,.25)';
          ctx.fillRect(x - 22, y - 3, 46, 10);
          ctx.fillStyle = '#5a6270';
          ctx.fillRect(x - 23, y - 5, 46, 10);
          ctx.fillStyle = '#727c8c';
          for (var f = 0; f < 6; f++) ctx.fillRect(x - 23 + f * 8, y - 5, 3, 10);
          break;
        case 'newsbox':
          ctx.fillStyle = 'rgba(0,0,0,.28)';
          ctx.fillRect(x - 6, y - 5, 16, 16);
          ctx.fillStyle = p.c || '#2e6f9e';
          ctx.fillRect(x - 8, y - 7, 16, 14);
          ctx.fillStyle = 'rgba(255,255,255,.5)';
          ctx.fillRect(x - 6, y - 5, 12, 5);
          break;
        case 'fountain':
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.beginPath(); ctx.arc(x + 4, y + 5, 36, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#8b8f98';
          ctx.beginPath(); ctx.arc(x, y, 38, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#3a6f8c';
          ctx.beginPath(); ctx.arc(x, y, 30, 0, U.TAU); ctx.fill();
          ctx.fillStyle = '#7fa8bd';
          ctx.beginPath(); ctx.arc(x - 6, y - 6, 16, 0, U.TAU); ctx.fill();
          break;
      }
      if (p.hp < p.maxHp * 0.45) {
        ctx.fillStyle = 'rgba(20,10,6,.18)';
        ctx.fillRect(x - p.w / 2, y - p.h / 2, p.w, p.h);
      }
    }
  };

  /* ---------- construction d'un bloc ---------- */
  function makeBlock(W, ix, iy, rnd) {
    var S = CFG.SIDEWALK;
    var bx = CFG.ROAD + ix * CFG.CELL;
    var by = CFG.ROAD + iy * CFG.CELL;
    var roll = rnd();
    var type = 'city';
    if (roll < 0.13) type = 'park';
    else if (roll < 0.23) type = 'lot';

    var b = {
      x: bx, y: by, w: CFG.BLOCK, h: CFG.BLOCK, type: type,
      ix: ix, iy: iy, patches: [], slots: []
    };
    W.blocks.push(b);

    var inner = { x: bx + S, y: by + S, w: CFG.BLOCK - S * 2, h: CFG.BLOCK - S * 2 };

    if (type === 'park') {
      for (var p = 0; p < 5; p++) {
        b.patches.push({
          x: rnd.range(inner.x, inner.x + inner.w), y: rnd.range(inner.y, inner.y + inner.h),
          rx: rnd.range(30, 80), ry: rnd.range(22, 60), rot: rnd.range(0, 3)
        });
      }
      addProp(W, 'fountain', bx + CFG.BLOCK / 2, by + CFG.BLOCK / 2);
      for (var t = 0; t < 14; t++) {
        var tx = rnd.range(inner.x + 14, inner.x + inner.w - 14);
        var ty = rnd.range(inner.y + 14, inner.y + inner.h - 14);
        if (Math.abs(tx - (bx + CFG.BLOCK / 2)) < 70 && Math.abs(ty - (by + CFG.BLOCK / 2)) < 70) continue;
        addProp(W, 'tree', tx, ty);
      }
      for (var bn = 0; bn < 4; bn++) {
        addProp(W, 'bench', inner.x + 40 + bn * 90, by + CFG.BLOCK / 2 + (bn % 2 ? 44 : -44));
      }
      for (var q = 0; q < 4; q++) addProp(W, 'trash', inner.x + 20 + q * 120, inner.y + 10);
      return;
    }

    if (type === 'lot') {
      // parking : places + props industriels
      var cols = 4, rows = 3;
      var cw = inner.w / cols, ch = inner.h / rows;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var sx = inner.x + c * cw + 8, sy = inner.y + r * ch + 8;
          b.slots.push({ x: sx, y: sy, w: cw - 16, h: ch - 16 });
          if (rnd() < 0.45) W.parkSpots.push({ x: sx + (cw - 16) / 2, y: sy + (ch - 16) / 2, a: -Math.PI / 2 });
        }
      }
      for (var k = 0; k < 5; k++) {
        addProp(W, rnd() < 0.6 ? 'barrel' : 'crate',
          rnd.range(inner.x + 20, inner.x + inner.w - 20),
          rnd.range(inner.y + 20, inner.y + inner.h - 20));
      }
      addProp(W, 'fence', inner.x + inner.w / 2, inner.y + 6);
      return;
    }

    // ---- bloc urbain ----
    var mode = rnd();
    var lots = [];
    var gap = 14;
    if (mode < 0.26) {
      lots.push({ x: inner.x, y: inner.y, w: inner.w, h: inner.h });
    } else if (mode < 0.58) {
      if (rnd() < 0.5) {
        lots.push({ x: inner.x, y: inner.y, w: inner.w, h: (inner.h - gap) / 2 });
        lots.push({ x: inner.x, y: inner.y + (inner.h + gap) / 2, w: inner.w, h: (inner.h - gap) / 2 });
      } else {
        lots.push({ x: inner.x, y: inner.y, w: (inner.w - gap) / 2, h: inner.h });
        lots.push({ x: inner.x + (inner.w + gap) / 2, y: inner.y, w: (inner.w - gap) / 2, h: inner.h });
      }
    } else {
      var hw = (inner.w - gap) / 2, hh = (inner.h - gap) / 2;
      lots.push({ x: inner.x, y: inner.y, w: hw, h: hh });
      lots.push({ x: inner.x + hw + gap, y: inner.y, w: hw, h: hh });
      lots.push({ x: inner.x, y: inner.y + hh + gap, w: hw, h: hh });
      lots.push({ x: inner.x + hw + gap, y: inner.y + hh + gap, w: hw, h: hh });
    }

    for (var li = 0; li < lots.length; li++) {
      var lot = lots[li];
      var inx = rnd.range(2, 12), iny = rnd.range(2, 12);
      var bw = lot.w - inx * 2, bh = lot.h - iny * 2;
      if (bw < 46 || bh < 46) continue;
      var pal = rnd.pick(BUILDING_COLORS);
      var bld = {
        x: lot.x + inx, y: lot.y + iny, w: bw, h: bh,
        color: pal[0], roof: pal[1],
        floors: rnd.int(1, 6),
        details: [], win: []
      };
      // détails de toit
      var dn = rnd.int(1, 3);
      for (var d = 0; d < dn; d++) {
        var dw = rnd.range(14, 34), dh = rnd.range(14, 30);
        if (bw < dw + 24 || bh < dh + 24) continue;
        bld.details.push({
          x: bld.x + rnd.range(10, bw - dw - 10),
          y: bld.y + rnd.range(10, bh - dh - 10),
          w: dw, h: dh,
          c: rnd.pick(['#5b6068', '#6b7079', '#4d5158', '#787d86'])
        });
      }
      var wc = Math.floor((bw - 8) / 16);
      for (var wi = 0; wi < wc; wi++) bld.win.push(rnd() < 0.35);
      W.buildings.push(bld);
      // props en bordure du bloc (trottoir)
      if (rnd() < 0.7) {
        addProp(W, rnd.pick(['barrel', 'crate', 'trash']),
          bld.x + rnd.range(-18, bld.w + 18), bld.y + bld.h + rnd.range(6, 18));
      }
    }

    // props de trottoir autour du bloc
    var per = 2 * (CFG.BLOCK + 24);
    var count = Math.floor(per / 62);
    for (var pi = 0; pi < count; pi++) {
      var pos = rnd() * per;
      var px, py, side = 0;
      if (pos < CFG.BLOCK + 24) { px = bx - 8 + pos; py = by - 12; }
      else if (pos < per / 2) { px = bx + CFG.BLOCK + 12; py = by - 8 + (pos - CFG.BLOCK - 24); side = 1; }
      else if (pos < per / 2 + CFG.BLOCK + 24) { px = bx + CFG.BLOCK + 8 - (pos - per / 2); py = by + CFG.BLOCK + 12; side = 2; }
      else { px = bx - 12; py = by + CFG.BLOCK + 8 - (pos - per / 2 - CFG.BLOCK - 24); side = 3; }
      var kinds = ['lamp', 'lamp', 'trash', 'hydrant', 'newsbox', 'tree', 'bench', 'crate'];
      addProp(W, rnd.pick(kinds), px, py);
    }
  }

  function addProp(W, type, x, y) {
    var def = PROPS[type];
    if (!def) return;
    var p = {
      type: type, x: x, y: y, w: def.w, h: def.h,
      r: def.r, hp: def.hp, maxHp: def.hp,
      solid: def.solid, explosive: !!def.explosive, water: !!def.water,
      score: def.score, dead: false, vx: 0, vy: 0, shake: 0,
      c: type === 'newsbox' ? ['#2e6f9e', '#b8483a', '#3c8a54', '#8a7d2e'][Math.floor(Math.random() * 4)] : null
    };
    W.props.push(p);
    return p;
  }
  C.addProp = function (W, type, x, y) { return addProp(W, type, x, y); };
})(window.Chaos);
