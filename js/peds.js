/* CHAOS - peds.js : piétons, panique, fuite */
(function (C) {
  'use strict';
  var U = C.util, Fx = C.Fx;

  var SHIRTS = ['#c94f3d', '#3f6fb0', '#e0b53c', '#4f9e5f', '#9a5fb0', '#cfcfc4',
    '#b06a3f', '#3f8f9e', '#8f3f5f', '#6f7f3f', '#d9d3c4', '#2f4a6f'];
  var PANTS = ['#2b3240', '#3a3f4a', '#4a4030', '#22262e', '#3f4a5f'];
  var SKINS = ['#e8c39e', '#d1a17a', '#b47d55', '#8a5a3b', '#f0d3b0', '#6b4630'];

  var Peds = C.Peds = {
    create: function (S, x, y, opts) {
      opts = opts || {};
      var p = {
        x: x, y: y, vx: 0, vy: 0, r: 9,
        angle: Math.random() * U.TAU,
        hp: 24, maxHp: 24,
        dead: false, deadT: 0,
        speed: U.rand(52, 78),
        runSpeed: U.rand(150, 195),
        state: 'wander',
        panic: 0, panicFrom: null,
        target: null, idleT: 0,
        shirt: opts.cop ? '#2b3a6b' : U.choice(SHIRTS),
        pants: opts.cop ? '#1f2633' : U.choice(PANTS),
        skin: U.choice(SKINS),
        cop: !!opts.cop,
        walk: Math.random() * 10,
        fire: 0,
        hurtT: 0,
        shootCd: U.rand(0.8, 2.2)
      };
      S.peds.push(p);
      return p;
    },

    spawnAround: function (S, n) {
      var W = S.world;
      for (var i = 0; i < n; i++) {
        var spot = Peds.findSidewalk(W);
        if (spot) Peds.create(S, spot.x, spot.y);
      }
    },

    findSidewalk: function (W) {
      for (var tries = 0; tries < 30; tries++) {
        var b = W.blocks[Math.floor(Math.random() * W.blocks.length)];
        var side = Math.floor(Math.random() * 4);
        var x, y;
        var off = 8 + Math.random() * 14;
        if (side === 0) { x = b.x + Math.random() * b.w; y = b.y - off; }
        else if (side === 1) { x = b.x + b.w + off; y = b.y + Math.random() * b.h; }
        else if (side === 2) { x = b.x + Math.random() * b.w; y = b.y + b.h + off; }
        else { x = b.x - off; y = b.y + Math.random() * b.h; }
        var list = W.bgrid.query(x - 12, y - 12, 24, 24, []);
        var blocked = false;
        for (var i = 0; i < list.length; i++) {
          if (U.pointInRect(x, y, list[i].x - 4, list[i].y - 4, list[i].w + 8, list[i].h + 8)) { blocked = true; break; }
        }
        if (!blocked) return { x: x, y: y };
      }
      return null;
    },

    kill: function (S, p, fromX, fromY, impulse, quiet) {
      if (p.dead) return;
      p.dead = true;
      p.deadT = 14;
      var a = Math.atan2(p.y - fromY, p.x - fromX);
      var imp = impulse === undefined ? 220 : impulse;
      p.vx += Math.cos(a) * imp;
      p.vy += Math.sin(a) * imp;
      p.angle = a;
      Fx.blood(p.x, p.y, 12, a);
      Fx.decal(p.x, p.y, 16, 0.35, '#4a0d0d');
      if (!quiet) {
        if (S.stats) S.stats.pedsDown++;
        if (S.onChaos) S.onChaos(130, p.x, p.y, null);
        if (S.addHeat) S.addHeat(0.55);
      }
      if (S.audio) S.audio.scream(p.x, p.y);
      // les témoins paniquent
      for (var i = 0; i < S.peds.length; i++) {
        var o = S.peds[i];
        if (o === p || o.dead) continue;
        if (U.dist2(o.x, o.y, p.x, p.y) < 340 * 340) { o.panic = 3 + Math.random() * 2; o.panicFrom = { x: fromX, y: fromY }; }
      }
    },

    update: function (S, dt) {
      var pl = S.player;
      var px = pl.inCar ? pl.car.x : pl.x;
      var py = pl.inCar ? pl.car.y : pl.y;
      for (var i = S.peds.length - 1; i >= 0; i--) {
        var p = S.peds[i];
        if (p.dead) {
          p.deadT -= dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          var f = Math.pow(0.02, dt);
          p.vx *= f; p.vy *= f;
          if (p.deadT <= 0) S.peds.splice(i, 1);
          continue;
        }
        if (p.hurtT > 0) p.hurtT -= dt;
        if (p.fire > 0) {
          p.fire -= dt;
          if (Math.random() < 0.3) Fx.sparks(p.x, p.y, 1, '#ff9a3c', 40);
        }

        // réaction au joueur armé / au chaos proche
        var dToPlayer = U.dist(px, py, p.x, p.y);
        if (!p.cop) {
          if (S.playerWeaponHot && dToPlayer < 190) { p.panic = Math.max(p.panic, 1.2); p.panicFrom = { x: px, y: py }; }
          if (S.recentChaos > 0 && dToPlayer < 320 && Math.random() < 2 * dt) {
            p.panic = Math.max(p.panic, 2.5);
            p.panicFrom = { x: px, y: py };
          }
        }
        if (p.panic > 0) {
          p.panic -= dt;
          p.state = 'flee';
        } else p.state = 'wander';

        var ax = 0, ay = 0, spd = p.speed;
        if (p.state === 'flee') {
          spd = p.runSpeed;
          var from = p.panicFrom || { x: px, y: py };
          var away = Math.atan2(p.y - from.y, p.x - from.x);
          ax = Math.cos(away); ay = Math.sin(away);
          // un peu d'errance pour ne pas rester bloqué
          ax += Math.sin(p.walk * 0.7) * 0.4;
          ay += Math.cos(p.walk * 0.9) * 0.4;
        } else {
          if (!p.target || U.dist2(p.x, p.y, p.target.x, p.target.y) < 22 * 22) {
            p.idleT -= dt;
            if (!p.target || p.idleT <= 0) {
              var spot = Peds.findSidewalk(S.world);
              if (spot) { p.target = spot; p.idleT = 1 + Math.random() * 3; }
            }
          }
          if (p.target) {
            var a2 = Math.atan2(p.target.y - p.y, p.target.x - p.x);
            ax = Math.cos(a2); ay = Math.sin(a2);
            spd = p.speed * 0.8;
          }
        }
        // les flics à pied visent le joueur
        if (p.cop) {
          var dp = U.dist(px, py, p.x, p.y);
          if (dp < 460) {
            ax = (px - p.x) / (dp || 1); ay = (py - p.y) / (dp || 1);
            spd = dp > 190 ? 150 : 0;
            p.shootCd -= dt;
            if (p.shootCd <= 0 && dp < 420) {
              p.shootCd = 0.85 + Math.random() * 0.7;
              var ang = Math.atan2(py - p.y, px - p.x) + U.rand(-0.14, 0.14);
              C.Bullets.spawn(S, p.x + Math.cos(ang) * 12, p.y + Math.sin(ang) * 12, ang, {
                speed: 900, dmg: 9, owner: 'cop', life: 0.7, color: '#ffd98a'
              });
              if (S.audio) S.audio.shot(p.x, p.y, 0.5);
            }
          } else spd = 60;
        }

        var len = Math.hypot(ax, ay);
        if (len > 0.01) {
          ax /= len; ay /= len;
          p.vx = U.lerp(p.vx, ax * spd, Math.min(1, dt * 9));
          p.vy = U.lerp(p.vy, ay * spd, Math.min(1, dt * 9));
          p.angle = U.angleLerp(p.angle, Math.atan2(ay, ax), dt * 10);
        } else {
          p.vx *= Math.pow(0.01, dt);
          p.vy *= Math.pow(0.01, dt);
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.walk += Math.hypot(p.vx, p.vy) * dt * 0.09;

        C.World.resolveCircle(S.world, p);
        // évite les props solides
        var near = C.World.propsNear(S.world, p.x - 20, p.y - 20, 40, 40);
        for (var k = 0; k < near.length; k++) {
          var pr = near[k];
          if (pr.dead || !pr.solid) continue;
          var hh = U.circleRect(p.x, p.y, p.r, pr.x - pr.w / 2, pr.y - pr.h / 2, pr.w, pr.h);
          if (hh) { p.x += hh.x; p.y += hh.y; }
        }
        // pousse les piétons hors des voitures
        for (var c = 0; c < S.cars.length; c++) {
          var car = S.cars[c];
          if (car.dead) continue;
          var rr = car.r + p.r;
          if (U.dist2(car.x, car.y, p.x, p.y) < rr * rr) {
            var n = U.norm(p.x - car.x, p.y - car.y);
            p.x += n.x * 1.6; p.y += n.y * 1.6;
          }
        }
      }

      // maintient une population autour du joueur
      var alive = 0;
      for (var q = 0; q < S.peds.length; q++) {
        var pp = S.peds[q];
        if (pp.dead) continue;
        alive++;
        if (U.dist2(pp.x, pp.y, px, py) > 1700 * 1700 && !pp.cop) { S.peds.splice(q, 1); q--; }
      }
      if (alive < 26) {
        for (var s = 0; s < 2; s++) {
          var spot = Peds.findSidewalk(S.world);
          if (spot && U.dist2(spot.x, spot.y, px, py) < 1500 * 1500 && U.dist2(spot.x, spot.y, px, py) > 220 * 220) {
            Peds.create(S, spot.x, spot.y);
          }
        }
      }
    },

    draw: function (ctx, p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.dead) {
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.min(1, p.deadT / 3);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.beginPath(); ctx.ellipse(2, 2, 13, 8, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = p.shirt;
        ctx.beginPath(); ctx.ellipse(0, 0, 12, 6, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = p.skin;
        ctx.beginPath(); ctx.arc(10, 0, 4, 0, U.TAU); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
        return;
      }
      ctx.rotate(p.angle);
      // ombre
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(2, 3, 9, 7, 0, 0, U.TAU); ctx.fill();
      // jambes
      var step = Math.sin(p.walk * 6) * 3;
      ctx.fillStyle = p.pants;
      ctx.fillRect(-2 + step * 0.4, -6, 6, 4);
      ctx.fillRect(-2 - step * 0.4, 2, 6, 4);
      // corps
      ctx.fillStyle = p.shirt;
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, U.TAU); ctx.fill();
      // bras
      ctx.fillStyle = p.skin;
      ctx.beginPath(); ctx.arc(1, -7, 2.6, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(1, 7, 2.6, 0, U.TAU); ctx.fill();
      // tête
      ctx.fillStyle = p.skin;
      ctx.beginPath(); ctx.arc(3, 0, 5, 0, U.TAU); ctx.fill();
      // casquette flic
      if (p.cop) {
        ctx.fillStyle = '#1b2333';
        ctx.beginPath(); ctx.arc(4, 0, 4.4, -1.2, 1.2); ctx.fill();
      }
      if (p.fire > 0) {
        ctx.fillStyle = 'rgba(255,140,40,.5)';
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, U.TAU); ctx.fill();
      }
      if (p.hurtT > 0) {
        ctx.globalAlpha = p.hurtT * 4;
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, U.TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  };
})(window.Chaos);
