/* CHAOS - cars.js : véhicules, conduite arcade, dégâts, explosions */
(function (C) {
  'use strict';
  var U = C.util, Fx = C.Fx;

  var TYPES = C.CAR_TYPES = {
    sedan: { w: 64, h: 34, hp: 100, accel: 620, max: 470, steer: 2.9, mass: 1 },
    sport: { w: 68, h: 32, hp: 90, accel: 800, max: 610, steer: 3.1, mass: 0.95 },
    van:   { w: 74, h: 38, hp: 130, accel: 520, max: 400, steer: 2.5, mass: 1.3 },
    truck: { w: 88, h: 42, hp: 170, accel: 460, max: 360, steer: 2.3, mass: 1.8 },
    police:{ w: 66, h: 34, hp: 120, accel: 760, max: 560, steer: 3.0, mass: 1.1 }
  };

  var COLORS = ['#c0392b', '#2e6f9e', '#e0a72b', '#3c8a54', '#8a8f99', '#c9c2b6',
    '#6b4a8a', '#b8483a', '#2f3b4a', '#d9d3c4', '#4a6b3d', '#a34b6b'];

  var Cars = C.Cars = {
    create: function (S, opts) {
      var t = TYPES[opts.type] || TYPES.sedan;
      var c = {
        type: opts.type || 'sedan',
        x: opts.x, y: opts.y,
        angle: opts.angle || 0,
        vx: 0, vy: 0,
        w: t.w, h: t.h, r: t.h * 0.56,
        hp: t.hp, maxHp: t.hp,
        color: opts.color || U.choice(COLORS),
        accel: t.accel, maxSpeed: t.max, steerRate: t.steer, mass: t.mass,
        dead: false, burning: 0, fireT: 0,
        driver: opts.driver || null,
        throttle: 0, steer: 0, brake: 0,
        smokeT: 0, skidT: 0, wheel: 0,
        ai: opts.ai || null,
        cop: !!opts.cop,
        siren: Math.random() * 6,
        flash: 0,
        hitT: 0,
        honk: 0
      };
      S.cars.push(c);
      return c;
    },

    spawnTraffic: function (S, n) {
      var W = S.world;
      for (var i = 0; i < n; i++) {
        var p = C.World.randomRoadPoint(S.world, Math.random);
        var horiz = p.horizontal;
        var ang = horiz ? (Math.random() < 0.5 ? 0 : Math.PI) : (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
        var type = U.pick(['sedan', 'sedan', 'sedan', 'sport', 'van', 'truck']);
        Cars.create(S, {
          x: p.x, y: p.y, angle: ang, type: type,
          ai: { axis: horiz ? 'h' : 'v', dir: (Math.cos(ang) >= 0.3 ? 1 : (Math.cos(ang) <= -0.3 ? -1 : (Math.sin(ang) > 0 ? 1 : -1))), cruise: U.rand(120, 220) }
        });
      }
      // voitures garées dans les parkings
      for (var k = 0; k < W.parkSpots.length; k++) {
        var sp = W.parkSpots[k];
        Cars.create(S, { x: sp.x, y: sp.y, angle: sp.a, type: U.pick(['sedan', 'van', 'sport']) });
      }
    },

    nearest: function (S, x, y, maxD) {
      var best = null, bd = maxD * maxD;
      for (var i = 0; i < S.cars.length; i++) {
        var c = S.cars[i];
        if (c.dead) continue;
        var d = U.dist2(x, y, c.x, c.y);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    },

    damage: function (S, c, dmg, src) {
      if (!c || c.dead) return;
      c.hp -= dmg;
      c.hitT = 0.12;
      if (src !== 'fire' && Math.random() < 0.5) Fx.sparks(c.x, c.y, 2, '#ffdca0', 90);
      if (c.hp <= 0 && !c.burning) {
        c.burning = 1.7;
        c.fireT = 0;
        if (S.audio) S.audio.carHit(c.x, c.y, 1);
      }
      if (c.driver === 'player' && S.player && S.player.inCar === c) {
        Fx.addShake(2);
      }
    },

    explode: function (S, c) {
      if (c.dead) return;
      c.dead = true;
      Fx.explode(S, c.x, c.y, { radius: 165, power: 1.45 });
      Fx.debris(c.x, c.y, 14, ['#2b2b2e', c.color, '#8a8f99'], 420);
      if (S.stats) S.stats.carsDestroyed++;
      if (S.onChaos) S.onChaos(320, c.x, c.y, 'VOITURE');
      if (S.player && S.player.inCar === c) {
        C.Player.ejectFromCar(S, c);
      }
      if (c.driver === 'cop' && S.police) S.police.onCopDown();
    },

    update: function (S, dt) {
      var i, c;
      for (i = S.cars.length - 1; i >= 0; i--) {
        c = S.cars[i];
        if (c.dead) {
          if (c.removeT === undefined) c.removeT = 6;
          c.removeT -= dt;
          if (c.removeT <= 0) S.cars.splice(i, 1);
          continue;
        }
        if (c.burning > 0) {
          c.burning -= dt;
          c.fireT += dt;
          if (Math.random() < 0.35) Fx.smoke(c.x + U.rand(-8, 8), c.y + U.rand(-6, 6), 1, 7);
          if (Math.random() < 0.2) Fx.sparks(c.x, c.y, 1, '#ff9a3c', 60);
          if (c.burning <= 0) { Cars.explode(S, c); continue; }
        }
        if (c.hitT > 0) c.hitT -= dt;

        if (c.ai && !c.driver) Cars.aiDrive(S, c, dt);

        Cars.physics(S, c, dt);
        Cars.collideWorld(S, c, dt);
        Cars.collideProps(S, c, dt);
        Cars.collidePeds(S, c, dt);
      }
      // collisions voiture / voiture
      for (i = 0; i < S.cars.length; i++) {
        var a = S.cars[i];
        if (a.dead) continue;
        for (var j = i + 1; j < S.cars.length; j++) {
          var b = S.cars[j];
          if (b.dead) continue;
          var dx = b.x - a.x, dy = b.y - a.y;
          var rr = a.r + b.r;
          if (dx * dx + dy * dy < rr * rr) {
            var d = Math.sqrt(dx * dx + dy * dy) || 0.01;
            var nx = dx / d, ny = dy / d;
            var pen = rr - d;
            var ma = a.mass, mb = b.mass, tm = ma + mb;
            a.x -= nx * pen * (mb / tm); a.y -= ny * pen * (mb / tm);
            b.x += nx * pen * (ma / tm); b.y += ny * pen * (ma / tm);
            var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
            var vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              var imp = -(1.35) * vn / (1 / ma + 1 / mb);
              a.vx -= imp * nx / ma; a.vy -= imp * ny / ma;
              b.vx += imp * nx / mb; b.vy += imp * ny / mb;
              var strength = Math.min(1, Math.abs(vn) / 320);
              if (strength > 0.12) {
                if (S.audio) S.audio.crash((a.x + b.x) / 2, (a.y + b.y) / 2, strength);
                Fx.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, 6, '#ffd27a', 200 * strength);
                Fx.addShake(3 * strength);
                Cars.damage(S, a, 26 * strength, 'crash');
                Cars.damage(S, b, 26 * strength, 'crash');
              }
            }
          }
        }
      }
    },

    aiDrive: function (S, c, dt) {
      var axis = c.ai.axis;
      var dir = c.ai.dir;
      var want = axis === 'h' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      var d = U.angleDelta(c.angle, want);
      c.steer = U.clamp(d * 2.4, -1, 1);
      var scared = false;
      if (S.player) {
        var px = S.player.inCar ? S.player.car.x : S.player.x;
        var py = S.player.inCar ? S.player.car.y : S.player.y;
        if (U.dist2(px, py, c.x, c.y) < 240 * 240 && (S.wanted > 0 || S.recentChaos > 0)) scared = true;
      }
      c.throttle = scared ? 1 : U.clamp(c.ai.cruise / c.maxSpeed, 0.3, 0.62);
      // changement de direction aux carrefours
      var cell = C.CFG.CELL, road = C.CFG.ROAD;
      var onX = Math.abs(((c.x - road / 2) % cell + cell) % cell) < 26;
      var onY = Math.abs(((c.y - road / 2) % cell + cell) % cell) < 26;
      if (c.ai.turnCd === undefined) c.ai.turnCd = 0;
      c.ai.turnCd -= dt;
      if (c.ai.turnCd <= 0 && onX && onY && Math.random() < 1.4 * dt * 4) {
        c.ai.turnCd = 0.9;
        if (Math.random() < 0.55) {
          c.ai.axis = axis === 'h' ? 'v' : 'h';
          c.ai.dir = Math.random() < 0.5 ? 1 : -1;
        }
      }
      if (c.x < 80 && dir < 0) c.ai.dir = 1;
      if (c.x > S.world.size - 80 && dir > 0 && axis === 'h') c.ai.dir = -1;
      if (c.y < 80 && dir < 0) c.ai.dir = 1;
      if (c.y > S.world.size - 80 && dir > 0 && axis === 'v') c.ai.dir = -1;
      // évite de rester coincée dans un mur
      if (Math.abs(c.vx) + Math.abs(c.vy) < 12) {
        c.ai.stuck = (c.ai.stuck || 0) + dt;
        if (c.ai.stuck > 1.6) {
          c.ai.stuck = 0;
          c.angle += Math.PI * (0.5 + Math.random());
          c.ai.axis = Math.random() < 0.5 ? 'h' : 'v';
          c.ai.dir = Math.random() < 0.5 ? 1 : -1;
        }
      } else c.ai.stuck = 0;
    },

    physics: function (S, c, dt) {
      var fx = Math.cos(c.angle), fy = Math.sin(c.angle);
      var rx = -fy, ry = fx;
      var vFwd = c.vx * fx + c.vy * fy;
      var vSide = c.vx * rx + c.vy * ry;

      // moteur / frein
      if (c.throttle > 0.05) {
        vFwd += c.accel * c.throttle * dt;
      } else if (c.throttle < -0.05) {
        if (vFwd > 10) vFwd += c.accel * 1.4 * c.throttle * dt; // frein
        else vFwd += c.accel * 0.6 * c.throttle * dt;          // marche arrière
      }
      // résistances
      var drag = c.throttle === 0 ? 1.5 : 0.55;
      vFwd *= Math.pow(0.5, dt * drag);
      if (Math.abs(vFwd) < 4 && Math.abs(c.throttle) < 0.05) vFwd = 0;
      vFwd = U.clamp(vFwd, -c.maxSpeed * 0.42, c.maxSpeed);

      // direction
      var speedFactor = U.clamp(Math.abs(vFwd) / 150, 0, 1);
      c.angle += c.steer * c.steerRate * dt * speedFactor * (vFwd < -5 ? -1 : 1);
      // dérive latérale
      var grip = 0.0006;
      vSide *= Math.pow(grip, dt);

      fx = Math.cos(c.angle); fy = Math.sin(c.angle);
      rx = -fy; ry = fx;
      c.vx = fx * vFwd + rx * vSide;
      c.vy = fy * vFwd + ry * vSide;
      c.x += c.vx * dt;
      c.y += c.vy * dt;

      // traces de pneus / fumée
      var sp = Math.hypot(c.vx, c.vy);
      c.wheel += sp * dt * 0.05;
      if (Math.abs(vSide) > 90 && sp > 140) {
        c.skidT -= dt;
        if (c.skidT <= 0) {
          c.skidT = 0.05;
          Fx.part({
            x: c.x - fx * c.w * 0.35, y: c.y - fy * c.w * 0.35,
            vx: U.rand(-20, 20), vy: U.rand(-20, 20),
            life: 0.5, size: 7, color: '#4c4c50', type: 'smoke', drag: 0.9, grow: 16
          });
        }
      }
      if (c.hp < c.maxHp * 0.4 && sp > 30) {
        c.smokeT -= dt;
        if (c.smokeT <= 0) { c.smokeT = 0.14; Fx.smoke(c.x + fx * c.w * 0.4, c.y + fy * c.w * 0.4, 1, 5); }
      }
    },

    collideWorld: function (S, c, dt) {
      var fx = Math.cos(c.angle), fy = Math.sin(c.angle);
      var offs = [c.w * 0.34, -c.w * 0.34];
      var r = c.h * 0.56;
      for (var o = 0; o < 2; o++) {
        var px = c.x + fx * offs[o], py = c.y + fy * offs[o];
        var list = C.World.buildingsNear(S.world, px - r, py - r, r * 2, r * 2);
        for (var i = 0; i < list.length; i++) {
          var b = list[i];
          var hit = U.circleRect(px, py, r, b.x, b.y, b.w, b.h);
          if (hit) {
            c.x += hit.x; c.y += hit.y;
            var vn = c.vx * hit.nx + c.vy * hit.ny;
            if (vn < 0) {
              var impact = -vn;
              c.vx -= hit.nx * vn * 1.35;
              c.vy -= hit.ny * vn * 1.35;
              // perte de vitesse
              c.vx *= 0.72; c.vy *= 0.72;
              if (impact > 70) {
                var s = Math.min(1, impact / 420);
                Cars.damage(S, c, 30 * s, 'wall');
                Fx.sparks(px + hit.nx * r, py + hit.ny * r, 5, '#ffd27a', 180 * s);
                Fx.addShake(3 * s);
                if (S.audio) S.audio.crash(px, py, s);
              }
            }
            px = c.x + fx * offs[o]; py = c.y + fy * offs[o];
          }
        }
      }
      c.x = U.clamp(c.x, 30, S.world.size - 30);
      c.y = U.clamp(c.y, 30, S.world.size - 30);
    },

    collideProps: function (S, c, dt) {
      var sp = Math.hypot(c.vx, c.vy);
      if (sp < 20) return;
      var list = C.World.propsNear(S.world, c.x - 50, c.y - 50, 100, 100);
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.dead) continue;
        if (U.dist2(c.x, c.y, p.x, p.y) > (c.r + p.r + 6) * (c.r + p.r + 6)) continue;
        var heavy = p.type === 'fountain' || p.type === 'lamp' || p.type === 'tree' || p.type === 'fence';
        var mine = c.driver === 'player';
        var dmg = sp * (heavy ? 0.10 : 0.16);
        if (mine) C.Damage.prop(S, p, Math.max(8, dmg), 'car');
        else if (!heavy) { c.vx *= 0.99; c.vy *= 0.99; }
        if (heavy) {
          var n = U.norm(c.x - p.x, c.y - p.y);
          c.vx += n.x * sp * 0.35; c.vy += n.y * sp * 0.35;
          c.vx *= 0.7; c.vy *= 0.7;
          Cars.damage(S, c, sp * 0.06, 'prop');
        } else {
          c.vx *= 0.965; c.vy *= 0.965;
        }
      }
    },

    collidePeds: function (S, c, dt) {
      var sp = Math.hypot(c.vx, c.vy);
      for (var i = 0; i < S.peds.length; i++) {
        var p = S.peds[i];
        if (p.dead) continue;
        var rr = c.r + p.r;
        if (U.dist2(c.x, c.y, p.x, p.y) < rr * rr) {
          if (sp > 110 && c.driver === 'player') {
            C.Peds.kill(S, p, c.x, c.y, sp * 0.9);
            if (S.audio) S.audio.crash(p.x, p.y, 0.6);
            Cars.damage(S, c, 8, 'ped');
            c.vx *= 0.97; c.vy *= 0.97;
          } else {
            var n = U.norm(p.x - c.x, p.y - c.y);
            p.x += n.x * (rr - Math.hypot(p.x - c.x, p.y - c.y)) * 1.2;
            p.y += n.y * (rr - Math.hypot(p.x - c.x, p.y - c.y)) * 1.2;
            p.panic = 2.5;
          }
        }
      }
      if (S.player && !S.player.inCar && !S.player.dead) {
        var pl = S.player;
        var rr2 = c.r + pl.r;
        if (U.dist2(c.x, c.y, pl.x, pl.y) < rr2 * rr2) {
          if (sp > 130) {
            C.Player.hurt(S, sp * 0.09, c.x, c.y);
            var nn = U.norm(pl.x - c.x, pl.y - c.y);
            pl.vx += nn.x * sp * 0.8; pl.vy += nn.y * sp * 0.8;
            C.Player.knock(S, 0.7);
            if (S.audio) S.audio.crash(pl.x, pl.y, 0.7);
          } else {
            var n2 = U.norm(pl.x - c.x, pl.y - c.y);
            pl.x += n2.x * 2; pl.y += n2.y * 2;
          }
        }
      }
    },

    draw: function (ctx, c) {
      var w = c.w, h = c.h;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      // ombre
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath();
      ctx.ellipse(4, 5, w * 0.52, h * 0.62, 0, 0, U.TAU);
      ctx.fill();
      // roues
      ctx.fillStyle = '#1b1d21';
      var wx = w * 0.3, wy = h * 0.5;
      ctx.fillRect(-wx - 6, -wy - 3, 14, 7);
      ctx.fillRect(wx - 8, -wy - 3, 14, 7);
      ctx.fillRect(-wx - 6, wy - 4, 14, 7);
      ctx.fillRect(wx - 8, wy - 4, 14, 7);
      // carrosserie
      var body = c.color;
      if (c.dead) body = '#2a2622';
      ctx.fillStyle = body;
      roundRect(ctx, -w / 2, -h / 2, w, h, 8);
      ctx.fill();
      // reflet
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      roundRect(ctx, -w / 2 + 4, -h / 2 + 3, w - 8, h * 0.34, 5);
      ctx.fill();
      // toit / habitacle
      ctx.fillStyle = 'rgba(16,20,26,.75)';
      roundRect(ctx, -w * 0.22, -h / 2 + 5, w * 0.5, h - 10, 5);
      ctx.fill();
      // pare-brise
      ctx.fillStyle = 'rgba(150,190,220,.42)';
      roundRect(ctx, w * 0.20, -h / 2 + 6, w * 0.1, h - 12, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(150,190,220,.3)';
      roundRect(ctx, -w * 0.30, -h / 2 + 6, w * 0.07, h - 12, 3);
      ctx.fill();
      // phares
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(w / 2 - 4, -h / 2 + 4, 4, 6);
      ctx.fillRect(w / 2 - 4, h / 2 - 10, 4, 6);
      // feux arrière
      ctx.fillStyle = c.throttle < -0.05 ? '#ff3b2f' : '#8e2a20';
      ctx.fillRect(-w / 2, -h / 2 + 4, 3, 6);
      ctx.fillRect(-w / 2, h / 2 - 10, 3, 6);
      // dégâts
      if (c.hp < c.maxHp * 0.55) {
        ctx.fillStyle = 'rgba(30,24,20,.45)';
        ctx.beginPath();
        ctx.ellipse(-w * 0.1, h * 0.1, w * 0.2, h * 0.3, 0.4, 0, U.TAU);
        ctx.fill();
      }
      // gyrophare police
      if (c.cop) {
        var on = (Math.sin(c.siren * 9) > 0);
        ctx.fillStyle = on ? '#ff2b2b' : '#2b6bff';
        ctx.fillRect(-4, -h / 2 + 2, 8, 5);
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, U.TAU);
        ctx.fillStyle = on ? 'rgba(255,60,60,.28)' : 'rgba(60,110,255,.28)';
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (c.hitT > 0) {
        ctx.globalAlpha = c.hitT * 4;
        ctx.fillStyle = '#fff';
        roundRect(ctx, -w / 2, -h / 2, w, h, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  };

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  C.roundRect = roundRect;
})(window.Chaos);
