/* CHAOS - ui.js : HUD, écrans, toasts */
(function (C) {
  'use strict';
  var U = C.util;

  var UI = C.UI = {
    S: null,
    toasts: [],
    hintT: 0,

    init: function (S) {
      this.S = S;
      var self = this;
      this.el = {
        title: document.getElementById('titleScreen'),
        pause: document.getElementById('pauseScreen'),
        best: document.getElementById('bestScore'),
        pauseStats: document.getElementById('pauseStats'),
        lifeStats: document.getElementById('lifeStats'),
        btnPlay: document.getElementById('btnPlay'),
        btnContinue: document.getElementById('btnContinue'),
        btnResume: document.getElementById('btnResume'),
        btnSave: document.getElementById('btnSave'),
        btnQuit: document.getElementById('btnQuit'),
        btnPause: document.getElementById('btnPause'),
        btnMute: document.getElementById('btnMute'),
        touchUI: document.getElementById('touchUI')
      };

      if (this.el.btnPlay) this.el.btnPlay.addEventListener('click', function () { S.startRun(false); });
      if (this.el.btnContinue) this.el.btnContinue.addEventListener('click', function () { S.startRun(true); });
      if (this.el.btnResume) this.el.btnResume.addEventListener('click', function () { S.setPaused(false); });
      if (this.el.btnSave) this.el.btnSave.addEventListener('click', function () {
        S.saveGame();
        self.toast('PARTIE SAUVEGARDÉE');
        if (self.el.pauseStats) self.el.pauseStats.textContent = 'Sauvegardé · chaos ' + U.fmt(S.score);
      });
      if (this.el.btnQuit) this.el.btnQuit.addEventListener('click', function () {
        S.saveGame();
        S.toTitle();
      });
      if (this.el.btnPause) this.el.btnPause.addEventListener('click', function () {
        if (S.state === 'playing') S.setPaused(true);
        else if (S.state === 'paused') S.setPaused(false);
      });
      if (this.el.btnMute) this.el.btnMute.addEventListener('click', function () {
        var m = C.Audio.toggleMute();
        self.el.btnMute.classList.toggle('off', m);
        C.Save.data.muted = m;
        C.Save.save();
      });
      if (C.Save.data.muted) {
        C.Audio.muted = true;
        if (this.el.btnMute) this.el.btnMute.classList.add('off');
      }
      this.setBest(C.Save.data.best);
    },

    setBest: function (v) {
      if (this.el.best) this.el.best.textContent = U.fmt(v);
    },

    showTitle: function (show) {
      if (this.el.title) this.el.title.classList.toggle('hidden', !show);
      if (this.el.btnPause) this.el.btnPause.classList.toggle('hidden', show);
      if (this.el.touchUI) this.el.touchUI.classList.add('hidden');
      if (show) {
        var st = C.Save.data.stats || {};
        if (this.el.lifeStats) {
          var parts = [];
          if (st.carsDestroyed) parts.push(st.carsDestroyed + ' voitures');
          if (st.pedsDown) parts.push(st.pedsDown + ' piétons');
          if (st.explosions) parts.push(st.explosions + ' explosions');
          if (st.playtime > 30) parts.push(U.fmtTime(st.playtime) + ' de chaos');
          this.el.lifeStats.textContent = parts.length ? 'Total : ' + parts.join(' · ') : '';
        }
        var has = C.Save.hasSave();
        if (this.el.btnContinue) this.el.btnContinue.classList.toggle('hidden', !has);
        if (this.el.btnPlay) this.el.btnPlay.textContent = has ? 'NOUVELLE PARTIE' : 'JOUER';
        this.setBest(C.Save.data.best);
      }
    },

    showPause: function (show) {
      if (this.el.pause) this.el.pause.classList.toggle('hidden', !show);
      if (show && this.el.pauseStats && this.S) {
        this.el.pauseStats.textContent = 'Chaos de la partie : ' + U.fmt(this.S.score) +
          ' · record : ' + U.fmt(C.Save.data.best);
      }
    },

    showTouch: function (show) {
      if (this.el.touchUI) this.el.touchUI.classList.toggle('hidden', !show);
      if (this.el.btnPause) this.el.btnPause.classList.toggle('hidden', !show);
    },

    toast: function (text, col) {
      this.toasts.push({ s: text, t: 0, life: 2.2, col: col || '#ffe9a8' });
      if (this.toasts.length > 2) this.toasts.shift();
    },

    update: function (dt) {
      for (var i = this.toasts.length - 1; i >= 0; i--) {
        this.toasts[i].t += dt;
        if (this.toasts[i].t >= this.toasts[i].life) this.toasts.splice(i, 1);
      }
    },

    /* ---------------- HUD ---------------- */
    drawHUD: function (ctx, S, vw, vh) {
      var pad = 12;
      var small = vw < 480;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // ---- chaos / score ----
      var scoreSize = small ? 26 : 34;
      ctx.font = '800 ' + scoreSize + 'px system-ui, sans-serif';
      var scoreTxt = U.fmt(S.score);
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillText(scoreTxt, pad + 2, 34 + 2);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(scoreTxt, pad, 34);
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,233,168,.6)';
      ctx.fillText('CHAOS', pad + 1, 46);

      // ---- combo ----
      var cy = 58;
      var bw = small ? 96 : 130;
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fillRect(pad, cy, bw, 6);
      var k = Math.min(1, (S.combo - 1) / 4);
      ctx.fillStyle = k > 0.75 ? '#ff5a3c' : (k > 0.4 ? '#ffb347' : '#8ad3ff');
      ctx.fillRect(pad, cy, bw * k, 6);
      if (S.combo > 1.05) {
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.fillStyle = '#ffb347';
        ctx.fillText('x' + S.combo.toFixed(1), pad + bw + 6, cy + 7);
      }

      // ---- vie ----
      var hy = cy + 14;
      var hw = bw;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(pad, hy, hw, 9);
      var hp = Math.max(0, S.player.hp) / S.player.maxHp;
      ctx.fillStyle = hp > 0.5 ? '#5ad46a' : (hp > 0.25 ? '#e0b53c' : '#e04b3c');
      ctx.fillRect(pad + 1, hy + 1, (hw - 2) * hp, 7);

      // ---- étoiles ----
      this.drawStars(ctx, S, vw, small);

      // ---- mini-carte ----
      this.drawMinimap(ctx, S, vw, small);

      // ---- arme ----
      var w = C.WEAPONS[S.player.weapon];
      var label = w.name;
      if (w.id === 'rocket') label += '  ' + S.player.ammo.rocket;
      else if (w.id === 'pistol') label += '  \u221e';
      ctx.font = '800 12px system-ui, sans-serif';
      var tw = ctx.measureText(label).width;
      var wx, wy;
      if (small) { wx = pad - 4; wy = hy + 26; }
      else { wx = vw / 2 - tw / 2 - 12; wy = vh - 30; }
      ctx.fillStyle = 'rgba(10,13,18,.6)';
      C.roundRect(ctx, wx, wy - 15, tw + 24, 24, 8);
      ctx.fill();
      ctx.fillStyle = S.player.weapon === 2 ? '#ffb347' : '#dfe7f2';
      ctx.fillText(label, wx + 12, wy + 2);

      // ---- vitesse ----
      if (S.player.inCar) {
        var sp = Math.hypot(S.player.inCar.vx, S.player.inCar.vy) / 12;
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = sp > 34 ? '#ff8a5c' : '#cfd8e6';
        var sy2 = small ? 176 : vh - 30;
        ctx.fillText(Math.round(sp) + ' km/h', vw - pad, sy2);
        ctx.textAlign = 'left';
      }

      // ---- toasts ----
      ctx.textAlign = 'center';
      for (var i = 0; i < this.toasts.length; i++) {
        var t = this.toasts[i];
        var a = Math.min(1, (t.life - t.t) * 1.6);
        ctx.globalAlpha = a;
        ctx.font = '800 ' + (small ? 13 : 15) + 'px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillText(t.s, vw / 2 + 1, vh * 0.20 + i * 22 + 1);
        ctx.fillStyle = t.col;
        ctx.fillText(t.s, vw / 2, vh * 0.20 + i * 22);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';

      // ---- vignette rouge si blessé ----
      if (S.player.hp < 45 && !S.player.dead) {
        var gg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.42, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
        var amt = (1 - S.player.hp / 45) * 0.34;
        gg.addColorStop(0, 'rgba(150,0,0,0)');
        gg.addColorStop(1, 'rgba(150,0,0,' + amt + ')');
        ctx.fillStyle = gg;
        ctx.fillRect(0, 0, vw, vh);
      }

      // ---- mort ----
      if (S.state === 'dead') this.drawDeath(ctx, S, vw, vh);
    },

    drawStars: function (ctx, S, vw, small) {
      var n = 5, size = small ? 15 : 18;
      var total = n * (size * 2.1);
      var x0 = vw / 2 - total / 2;
      var y = 22;
      for (var i = 0; i < n; i++) {
        var filled = i < S.stars;
        this.star(ctx, x0 + i * size * 2.1 + size / 2, y, size * 0.5, filled, S.starsFlash > 0);
      }
    },

    star: function (ctx, cx, cy, r, filled, flash) {
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5;
        var rr = i % 2 === 0 ? r : r * 0.45;
        var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (filled) {
        ctx.fillStyle = flash ? '#fff3c4' : '#ffd166';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.4)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.22)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    },

    drawMinimap: function (ctx, S, vw, small) {
      var size = small ? 84 : 108;
      var pad = 10;
      var x = vw - size - pad, y = pad + (small ? 48 : 34);
      var world = S.world;
      var sc = size / world.size;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(10,13,18,.72)';
      C.roundRect(ctx, x, y, size, size, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.save();
      C.roundRect(ctx, x, y, size, size, 8);
      ctx.clip();
      // routes
      ctx.strokeStyle = 'rgba(150,160,175,.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (var i = 0; i <= C.CFG.N; i++) {
        var p = (i * C.CFG.CELL + C.CFG.ROAD / 2) * sc;
        ctx.moveTo(x + p, y); ctx.lineTo(x + p, y + size);
        ctx.moveTo(x, y + p); ctx.lineTo(x + size, y + p);
      }
      ctx.stroke();
      // voitures
      for (var c = 0; c < S.cars.length; c++) {
        var car = S.cars[c];
        if (car.dead) continue;
        ctx.fillStyle = car.cop ? '#5a8dff' : 'rgba(220,225,235,.45)';
        ctx.fillRect(x + car.x * sc - 1.5, y + car.y * sc - 1.5, 3, 3);
      }
      // joueur
      var px = S.player.inCar ? S.player.car.x : S.player.x;
      var py = S.player.inCar ? S.player.car.y : S.player.y;
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.arc(x + px * sc, y + py * sc, 3, 0, U.TAU);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    },

    drawDeath: function (ctx, S, vw, vh) {
      var k = Math.min(1, S.deathT / 0.5);
      ctx.fillStyle = 'rgba(60,0,0,' + (0.45 * k) + ')';
      ctx.fillRect(0, 0, vw, vh);
      ctx.textAlign = 'center';
      ctx.font = '900 ' + Math.round(Math.min(vw * 0.16, 82)) + 'px "Arial Black", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillText('WASTED', vw / 2 + 4, vh * 0.42 + 4);
      ctx.fillStyle = '#ff4d2e';
      ctx.fillText('WASTED', vw / 2, vh * 0.42);
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillStyle = '#e9edf5';
      ctx.fillText('CHAOS : ' + U.fmt(S.score), vw / 2, vh * 0.42 + 34);
      ctx.fillStyle = 'rgba(233,237,245,.65)';
      ctx.fillText('Réapparition...', vw / 2, vh * 0.42 + 58);
      ctx.textAlign = 'left';
    }
  };
})(window.Chaos);
