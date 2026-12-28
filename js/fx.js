/* CHAOS - fx.js : particules, explosions, incendies, dégâts, chaos */
(function (C) {
  'use strict';
  var U = C.util;

  var MAXP = 1100;
  var Fx = C.Fx = {
    parts: [], fires: [], decals: [], texts: [], rings: [], pending: [],
    shake: 0, flash: 0, hitstop: 0,

    reset: function () {
      this.parts.length = 0; this.fires.length = 0; this.decals.length = 0;
      this.texts.length = 0; this.rings.length = 0; this.pending.length = 0;
      this.shake = 0; this.flash = 0; this.hitstop = 0;
    },

    addShake: function (v) { this.shake = Math.min(34, this.shake + v); },
    addFlash: function (v) { this.flash = Math.min(1, this.flash + v); },

    part: function (o) {
      if (this.parts.length >= MAXP) this.parts.shift();
      o.life = o.life || 0.6; o.max = o.life;
      o.rot = o.rot || Math.random() * U.TAU;
      o.vr = o.vr || 0;
      o.drag = o.drag === undefined ? 0.9 : o.drag;
      o.size = o.size || 3;
      this.parts.push(o);
      return o;
    },

    sparks: function (x, y, n, col, spd) {
      spd = spd || 260;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * U.TAU, s = spd * (0.35 + Math.random() * 0.9);
        this.part({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.25 + Math.random() * 0.35, size: 1.5 + Math.random() * 2,
          color: col || '#ffd07a', type: 'spark', drag: 0.88
        });
      }
    },

    smoke: function (x, y, n, size) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * U.TAU, s = 20 + Math.random() * 60;
        this.part({
          x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - 14,
          life: 0.9 + Math.random() * 1.3, size: (size || 10) * (0.6 + Math.random()),
          color: Math.random() < 0.4 ? '#4a4a4f' : '#6b6b70',
          type: 'smoke', drag: 0.94, grow: 22
        });
      }
    },

    debris: function (x, y, n, colors, spd) {
      spd = spd || 300;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * U.TAU, s = spd * (0.3 + Math.random());
        this.part({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.7 + Math.random() * 0.9, size: 2 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          type: 'debris', drag: 0.93, vr: (Math.random() - 0.5) * 14
        });
      }
    },

    blood: function (x, y, n, dir) {
      for (var i = 0; i < n; i++) {
        var a = dir !== undefined ? dir + (Math.random() - 0.5) * 1.5 : Math.random() * U.TAU;
        var s = 60 + Math.random() * 240;
        this.part({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.3 + Math.random() * 0.4, size: 1.6 + Math.random() * 2.4,
          color: Math.random() < 0.5 ? '#a01f1f' : '#7d1414', type: 'spark', drag: 0.86
        });
      }
    },

    water: function (x, y, n) {
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
        var s = 120 + Math.random() * 200;
        this.part({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.5 + Math.random() * 0.5, size: 2 + Math.random() * 2,
          color: '#8fd3ef', type: 'spark', drag: 0.94
        });
      }
    },

    ring: function (x, y, r, life, col) {
      this.rings.push({ x: x, y: y, r: r, t: 0, life: life || 0.4, col: col || 'rgba(255,200,120,' });
    },

    text: function (x, y, str, col, size) {
      if (this.texts.length > 7) this.texts.shift();
      this.texts.push({
        x: x + U.rand(-12, 12), y: y + U.rand(-6, 6), s: str, t: 0,
        life: 1.05, col: col || '#ffe9a8', size: size || 14
      });
    },

    decal: function (x, y, r, a, col) {
      this.decals.push({ x: x, y: y, r: r, a: a, col: col || '#0d0b0a' });
      if (this.decals.length > 90) this.decals.shift();
    },

    /* ---------- mise à jour ---------- */
    update: function (S, dt) {
      var i, p;
      for (i = this.parts.length - 1; i >= 0; i--) {
        p = this.parts[i];
        p.life -= dt;
        if (p.life <= 0) { this.parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        var d = Math.pow(p.drag, dt * 60);
        p.vx *= d; p.vy *= d;
        if (p.grow) p.size += p.grow * dt;
        p.rot += p.vr * dt;
      }
      for (i = this.rings.length - 1; i >= 0; i--) {
        var r = this.rings[i];
        r.t += dt;
        if (r.t >= r.life) this.rings.splice(i, 1);
      }
      for (i = this.texts.length - 1; i >= 0; i--) {
        var tx = this.texts[i];
        tx.t += dt; tx.y -= 34 * dt;
        if (tx.t >= tx.life) this.texts.splice(i, 1);
      }
      // explosions en attente (réactions en chaîne)
      for (i = this.pending.length - 1; i >= 0; i--) {
        var q = this.pending[i];
        q.t -= dt;
        if (q.t <= 0) {
          this.pending.splice(i, 1);
          this.explode(S, q.x, q.y, q.opts);
        }
      }
      // incendies
      for (i = this.fires.length - 1; i >= 0; i--) {
        var f = this.fires[i];
        f.t += dt;
        if (f.t >= f.life) { this.fires.splice(i, 1); continue; }
        f.r = f.r0 * (1 + 0.25 * Math.sin(f.t * 9 + f.seed)) * (1 - 0.35 * (f.t / f.life));
        f.tick -= dt;
        if (f.tick <= 0) {
          f.tick = 0.28;
          this.burn(S, f.x, f.y, f.r, f.quiet);
          if (Math.random() < 0.5) this.smoke(f.x + U.rand(-8, 8), f.y - 4, 1, 8);
        }
        if (f.spread > 0) {
          f.spread -= dt;
          if (f.spread <= 0) {
            f.spread = 0.9 + Math.random();
            this.trySpread(S, f);
          }
        }
      }
      this.shake *= Math.pow(0.0025, dt);
      if (this.shake < 0.15) this.shake = 0;
      this.flash *= Math.pow(0.02, dt);
      if (this.flash < 0.01) this.flash = 0;
    },

    burn: function (S, x, y, r, quiet) {
      var i, d;
      var now = S.time || 0;
      for (i = 0; i < S.peds.length; i++) {
        var pd = S.peds[i];
        if (pd.dead) continue;
        d = U.dist(x, y, pd.x, pd.y);
        if (d < r + pd.r) { pd.hp -= 14; pd.fire = 0.9; pd.panic = 3; if (pd.hp <= 0) C.Peds.kill(S, pd, x, y); }
      }
      for (i = 0; i < S.cars.length; i++) {
        var c = S.cars[i];
        if (c.dead) continue;
        d = U.dist(x, y, c.x, c.y);
        if (d < r + 26) {
          if (now - (c.fireCd || 0) < 0.42) continue;
          c.fireCd = now;
          C.Cars.damage(S, c, 11, 'fire');
        }
      }
      if (S.player && !S.player.dead && !S.player.inCar) {
        d = U.dist(x, y, S.player.x, S.player.y);
        if (d < r + 10) { C.Player.hurt(S, 9, x, y); }
      }
      var list = C.World.propsNear(S.world, x - r, y - r, r * 2, r * 2);
      for (i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.dead) continue;
        if (U.dist(x, y, p.x, p.y) < r + p.r) {
          if (now - (p.fireCd || 0) < 0.5) continue;
          p.fireCd = now;
          C.Damage.prop(S, p, 16, quiet ? 'ai' : 'fire');
        }
      }
    },

    trySpread: function (S, f) {
      var list = C.World.propsNear(S.world, f.x - 70, f.y - 70, 140, 140);
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.dead || p.type === 'barrel' || p.type === 'fountain' || p.type === 'lamp') continue;
        if (U.dist(f.x, f.y, p.x, p.y) < 46 && this.fires.length < 26) {
          if (Math.random() < 0.3) { C.Damage.prop(S, p, 30, f.quiet ? 'ai' : 'fire'); }
        }
      }
      var near = C.Cars.nearest(S, f.x, f.y, 50);
      if (near && !near.dead && (S.time || 0) - (near.fireCd || 0) > 0.6) { near.fireCd = S.time || 0; C.Cars.damage(S, near, 6, 'fire'); }
    },

    explode: function (S, x, y, opts) {
      opts = opts || {};
      var radius = opts.radius || 135;
      var power = opts.power || 1;
      var i, d, k;

      this.ring(x, y, radius * 0.55, 0.16, 'rgba(255,255,235,');
      this.ring(x, y, radius, 0.45, 'rgba(255,190,110,');
      this.addShake(8 * power);
      this.addFlash(0.35 * power);
      this.sparks(x, y, 26, '#ffe6a0', 420 * power);
      this.smoke(x, y, 10, 14 * power);
      this.debris(x, y, 16, ['#3a3a3d', '#5a5148', '#7d6a52', '#c95c2a'], 340 * power);
      this.decal(x, y, radius * 0.55, 0.5);
      this.fires.push({
        x: x, y: y, r: radius * 0.4, r0: radius * 0.42,
        t: 0, life: 2.4 + power * 0.6, tick: 0.1, seed: Math.random() * 9,
        spread: 0.8, big: power > 1.2, quiet: !!opts.quiet
      });
      if (S.audio) S.audio.explosion(x, y, power);

      // dégâts
      for (i = 0; i < S.cars.length; i++) {
        var c = S.cars[i];
        if (c.dead) continue;
        d = U.dist(x, y, c.x, c.y);
        if (d < radius * 1.25) {
          k = 1 - d / (radius * 1.25);
          C.Cars.damage(S, c, 190 * power * k, 'explosion');
          var n = U.norm(c.x - x, c.y - y);
          c.vx += n.x * 340 * k; c.vy += n.y * 340 * k;
          c.angle += (Math.random() - 0.5) * 1.2 * k;
        }
      }
      for (i = 0; i < S.peds.length; i++) {
        var pd = S.peds[i];
        if (pd.dead) continue;
        d = U.dist(x, y, pd.x, pd.y);
        if (d < radius * 1.1) {
          k = 1 - d / (radius * 1.1);
          C.Peds.kill(S, pd, x, y, 300 * power * k, opts.quiet);
        }
      }
      var plist = C.World.propsNear(S.world, x - radius, y - radius, radius * 2, radius * 2);
      for (i = 0; i < plist.length; i++) {
        var p = plist[i];
        if (p.dead) continue;
        d = U.dist(x, y, p.x, p.y);
        if (d < radius) C.Damage.prop(S, p, 90 * power * (1 - d / radius), opts.quiet ? 'ai' : 'explosion', true);
      }
      if (S.player && !S.player.dead) {
        var px = S.player.inCar ? S.player.car.x : S.player.x;
        var py = S.player.inCar ? S.player.car.y : S.player.y;
        d = U.dist(x, y, px, py);
        if (d < radius * 1.1) {
          var kk = 1 - d / (radius * 1.1);
          if (S.player.inCar) {
            C.Cars.damage(S, S.player.car, 120 * power * kk, 'explosion');
          } else {
            C.Player.hurt(S, 55 * power * kk, x, y);
            var np = U.norm(S.player.x - x, S.player.y - y);
            S.player.vx += np.x * 380 * kk; S.player.vy += np.y * 380 * kk;
          }
        }
      }
      if (S.police) S.police.onExplosion(x, y, radius);
      if (!opts.quiet) {
        if (S.addHeat) S.addHeat(0.9 * power);
        if (S.onChaos) S.onChaos(Math.round(90 * power), x, y, 'BOOM');
        if (S.stats) S.stats.explosions = (S.stats.explosions || 0) + 1;
      }
    },

    queueExplosion: function (x, y, opts, delay) {
      this.pending.push({ x: x, y: y, opts: opts, t: delay || 0.08 });
    },

    /* ---------- dessin ---------- */
    drawDecals: function (ctx, cam, vw, vh) {
      var x0 = cam.x - vw / 2, y0 = cam.y - vh / 2;
      for (var i = 0; i < this.decals.length; i++) {
        var d = this.decals[i];
        if (d.x < x0 - 120 || d.x > x0 + vw + 120 || d.y < y0 - 120 || d.y > y0 + vh + 120) continue;
        ctx.globalAlpha = d.a;
        ctx.fillStyle = d.col;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.82, 0, 0, U.TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },

    drawFires: function (ctx) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < this.fires.length; i++) {
        var f = this.fires[i];
        var k = 1 - f.t / f.life;
        var R = f.r * 2.4;
        var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
        g.addColorStop(0, 'rgba(255,238,190,' + (0.85 * k) + ')');
        g.addColorStop(0.28, 'rgba(255,168,60,' + (0.55 * k) + ')');
        g.addColorStop(0.62, 'rgba(228,80,20,' + (0.24 * k) + ')');
        g.addColorStop(1, 'rgba(120,20,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, U.TAU); ctx.fill();
        // langues de flamme
        var n = 6;
        for (var j = 0; j < n; j++) {
          var a = (j / n) * U.TAU + f.seed + f.t * 2.2;
          var rr = f.r * (0.5 + 0.35 * Math.abs(Math.sin(f.t * 6 + j * 1.7)));
          var fx = f.x + Math.cos(a) * rr * 0.5;
          var fy = f.y + Math.sin(a) * rr * 0.5;
          ctx.fillStyle = j % 2 ? 'rgba(255,150,40,' + (0.55 * k) + ')' : 'rgba(255,235,170,' + (0.6 * k) + ')';
          ctx.beginPath();
          ctx.arc(fx, fy, f.r * (0.3 + 0.2 * Math.sin(f.t * 8 + j * 2)), 0, U.TAU);
          ctx.fill();
        }
        // cœur blanc
        ctx.fillStyle = 'rgba(255,255,240,' + (0.5 * k) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.35, 0, U.TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    draw: function (ctx, cam, vw, vh) {
      var x0 = cam.x - vw / 2 - 80, y0 = cam.y - vh / 2 - 80;
      var x1 = x0 + vw + 160, y1 = y0 + vh + 160;
      var i, p;

      // 1. fumée (derrière les flammes)
      for (i = 0; i < this.parts.length; i++) {
        p = this.parts[i];
        if (p.type !== 'smoke') continue;
        if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
        var lk = p.life / p.max;
        ctx.globalAlpha = 0.30 * lk;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.5 - lk * 0.5), 0, U.TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 2. incendies (additif : ça brûle)
      this.drawFires(ctx);

      // 3. étincelles et débris
      for (i = 0; i < this.parts.length; i++) {
        p = this.parts[i];
        if (p.type === 'smoke') continue;
        if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
        var l2 = p.life / p.max;
        if (p.type === 'debris') {
          ctx.globalAlpha = Math.min(1, l2 * 1.6);
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.75);
          ctx.restore();
        } else {
          ctx.globalAlpha = Math.min(1, l2 * 1.9);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
      }
      ctx.globalAlpha = 1;

      // 4. anneaux de souffle
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < this.rings.length; i++) {
        var r = this.rings[i];
        var k = r.t / r.life;
        ctx.strokeStyle = r.col + (0.7 * (1 - k)) + ')';
        ctx.lineWidth = 8 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.2 + k * 1.0), 0, U.TAU); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // 5. textes flottants
      for (i = 0; i < this.texts.length; i++) {
        var t = this.texts[i];
        var tk = 1 - t.t / t.life;
        ctx.globalAlpha = Math.min(1, tk * 2);
        ctx.font = '800 ' + t.size + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,.65)';
        ctx.strokeText(t.s, t.x, t.y);
        ctx.fillStyle = t.col;
        ctx.fillText(t.s, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  };

  /* ---------- dégâts centralisés ---------- */
  var Damage = C.Damage = {
    prop: function (S, p, dmg, src, silent) {
      if (!p || p.dead) return;
      p.hp -= dmg;
      p.shake = 0.16;
      if (!silent && Math.random() < 0.6) Fx.debris(p.x, p.y, 2, ['#8a7a62', '#5c5248'], 90);
      if (p.hp <= 0) {
        p.dead = true;
        Fx.debris(p.x, p.y, 7, ['#8a7a62', '#5c5248', '#3b3b3d'], 180);
        if (p.type === 'barrel') {
          Fx.queueExplosion(p.x, p.y, { radius: 150, power: 1.25, quiet: src === 'ai' }, 0.05);
          if (S.audio) S.audio.barrel(p.x, p.y);
        } else if (p.type === 'fountain' || p.type === 'hydrant') {
          Fx.water(p.x, p.y, 22);
          if (S.audio) S.audio.splash(p.x, p.y);
        } else if (p.type === 'lamp') {
          Fx.sparks(p.x, p.y, 10, '#ffe9a0', 160);
          if (S.audio) S.audio.glass(p.x, p.y);
        } else if (S.audio) S.audio.crash(p.x, p.y, 0.5);
        if (src !== 'ai') {
          if (S.onChaos) S.onChaos(p.score, p.x, p.y, null);
          if (S.addHeat) S.addHeat(0.08);
        }
        if (S.onPropDestroyed) S.onPropDestroyed(p);
      }
    },

    explosionAt: function (S, x, y, power, radius) {
      Fx.explode(S, x, y, { power: power || 1, radius: radius || 140 });
    }
  };
})(window.Chaos);
