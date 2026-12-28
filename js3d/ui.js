// CHAOS 3D - HUD, mini-carte, écrans, roue des armes
window.C = window.C || {};
(function () {
  'use strict';

  var UI = {
    el: {}, mm: null, mmCtx: null, lastMM: 0, toastT: 0, toastTimer: 0,

    init: function () {
      var ids = ['hud', 'stars', 'money', 'missionPanel', 'missionKind', 'missionTitle', 'missionObj',
        'missionTimer', 'missionReward', 'healthFill', 'weaponName', 'ammoText', 'prompt', 'toast',
        'speedo', 'titleScreen', 'pauseScreen', 'touchUI', 'btnPause', 'bestScore', 'lifeMissions', 'lifeStats',
        'actionBtn', 'actionLabel', 'actionSub', 'weaponWheel', 'wheelItems', 'wheelLabel'];
      for (var i = 0; i < ids.length; i++) this.el[ids[i]] = document.getElementById(ids[i]);
      this.mm = document.getElementById('minimap');
      if (this.mm) this.mmCtx = this.mm.getContext('2d');
      var self = this;
      if (this.el.prompt) {
        this.el.prompt.addEventListener('click', function () { if (C.Input) C.Input.triggerAction(); });
        this.el.prompt.addEventListener('touchstart', function (e) {
          e.preventDefault();
          if (C.Input) C.Input.triggerAction();
        }, { passive: false });
      }
      return this;
    },

    refresh: function () {
      var d = C.Save.data;
      this.el.money.textContent = C.fmt(d.money);
      var hp = Math.max(0, Math.round(C.Player.hp));
      this.el.healthFill.style.width = (hp / C.Player.maxHp * 100) + '%';
      this.el.healthFill.style.background = hp > 60 ? '#3ddc84' : (hp > 30 ? '#ffc93c' : '#ff4d2e');
      var def = C.Weapons.def(C.Player.weapon);
      this.el.weaponName.textContent = def.name;
      if (def.melee) this.el.ammoText.textContent = '—';
      else this.el.ammoText.textContent = C.Weapons.ammo(def.id) + ' ' + (def.id === 'pistol' ? 'balles' : (def.id === 'shotgun' ? 'cartouches' : (def.id === 'sniper' ? 'balles sniper' : 'roquettes')));
      var stars = C.Police.stars;
      this.el.stars.textContent = stars > 0 ? '★'.repeat(stars) : '';
    },

    refreshMission: function () {
      var info = C.Missions.info();
      var p = this.el.missionPanel;
      if (!info) { p.classList.add('hidden'); return; }
      p.classList.remove('hidden');
      this.el.missionKind.textContent = info.kind;
      this.el.missionTitle.textContent = info.title;
      this.el.missionObj.textContent = info.obj;
      this.el.missionTimer.textContent = info.timer > 0 ? info.timer + ' s' : '';
      this.el.missionReward.textContent = 'Récompense : ' + info.reward + ' $';
    },

    toast: function (msg, ms) {
      var t = this.el.toast;
      t.textContent = msg;
      t.classList.remove('hidden');
      this.toastTimer = (ms || 1800) / 1000;
    },

    prompt: function (text) {
      var p = this.el.prompt;
      if (!p) return;
      if (!text) { p.classList.add('hidden'); return; }
      p.innerHTML = text;
      p.classList.remove('hidden');
    },

    // bouton d'action contextuel (téléphone) : allumé quand une action est à portée
    action: function (state) {
      var b = this.el.actionBtn;
      if (!b) return;
      if (!state) {
        b.classList.add('off');
        b.classList.remove('on');
        if (this.el.actionLabel) this.el.actionLabel.textContent = 'E';
        if (this.el.actionSub) this.el.actionSub.textContent = '';
        b.setAttribute('aria-disabled', 'true');
        return;
      }
      b.classList.toggle('off', !state.on);
      b.classList.toggle('on', !!state.on);
      b.setAttribute('aria-disabled', state.on ? 'false' : 'true');
      if (this.el.actionLabel) this.el.actionLabel.textContent = state.label || 'E';
      if (this.el.actionSub) this.el.actionSub.textContent = state.sub || '';
    },

    speedo: function (v) {
      if (v === null) { this.el.speedo.classList.add('hidden'); return; }
      this.el.speedo.classList.remove('hidden');
      this.el.speedo.textContent = Math.round(Math.abs(v) * 3.6);
    },

    show: function (name) {
      var map = { title: 'titleScreen', pause: 'pauseScreen' };
      for (var k in map) this.el[map[k]].classList.add('hidden');
      if (name && map[name]) this.el[map[name]].classList.remove('hidden');
    },

    hud: function (on) {
      this.el.hud.classList.toggle('hidden', !on);
      this.el.touchUI.classList.toggle('hidden', !(on && C.Game.touch));
      this.el.btnPause.classList.toggle('hidden', !on);
    },

    titleStats: function () {
      var d = C.Save.data;
      this.el.bestScore.textContent = C.fmt(d.money);
      this.el.lifeMissions.textContent = d.stats.missions || 0;
      var s = d.stats;
      this.el.lifeStats.textContent = 'Détruits : ' + s.destroyed + ' · Voitures explosées : ' + s.cars +
        ' · Cibles : ' + s.kills + ' · Chaos : ' + Math.round(s.chaos);
    },

    // ---- roue des armes ----
    buildWheel: function (own, cx, cy, R) {
      var w = this.el.weaponWheel;
      if (!w) return;
      var box = this.el.wheelItems;
      box.innerHTML = '';
      box.style.left = cx + 'px';
      box.style.top = cy + 'px';
      box.style.width = box.style.height = (R * 2) + 'px';
      box.style.marginLeft = box.style.marginTop = (-R) + 'px';
      for (var i = 0; i < own.length; i++) {
        var def = C.Weapons.def(own[i]);
        var a = -Math.PI / 2 + (i * Math.PI * 2) / own.length;
        var it = document.createElement('div');
        it.className = 'wheel-item';
        it.setAttribute('data-i', i);
        it.style.left = (50 + Math.cos(a) * 44) + '%';
        it.style.top = (50 + Math.sin(a) * 44) + '%';
        var ammo = def.melee ? '' : ('<small>' + C.Weapons.ammo(def.id) + '</small>');
        it.innerHTML = '<b>' + def.short + '</b>' + ammo;
        box.appendChild(it);
      }
      if (this.el.wheelLabel) {
        this.el.wheelLabel.style.left = cx + 'px';
        this.el.wheelLabel.style.top = cy + 'px';
        this.el.wheelLabel.textContent = 'ARME';
      }
      w.classList.remove('hidden');
    },

    highlightWheel: function (i, own) {
      var box = this.el.wheelItems;
      if (!box) return;
      var kids = box.children;
      for (var k = 0; k < kids.length; k++) kids[k].classList.toggle('sel', k === i);
      if (own && own[i] && this.el.wheelLabel) this.el.wheelLabel.textContent = C.Weapons.def(own[i]).name;
    },

    closeWheel: function () {
      if (this.el.weaponWheel) this.el.weaponWheel.classList.add('hidden');
    },

    update: function (dt) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.el.toast.classList.add('hidden');
      }
      this.lastMM += dt;
      if (this.lastMM > 0.1) { this.lastMM = 0; this.drawMinimap(); }
    },

    drawMinimap: function () {
      var c = this.mmCtx;
      if (!c) return;
      var W = this.mm.width, H = this.mm.height;
      var half = C.City.HALF + 25;
      var sc = W / (half * 2);
      function sx(x) { return (x + half) * sc; }
      function sz(z) { return (z + half) * sc; }

      c.clearRect(0, 0, W, H);
      c.fillStyle = '#1a2029';
      c.fillRect(0, 0, W, H);

      // routes
      c.strokeStyle = '#39424f';
      c.lineWidth = Math.max(2, C.City.ROAD * sc);
      var i;
      for (i = 0; i < C.City.roads.xs.length; i++) {
        var x = sx(C.City.roads.xs[i]);
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke();
      }
      for (i = 0; i < C.City.roads.zs.length; i++) {
        var z = sz(C.City.roads.zs[i]);
        c.beginPath(); c.moveTo(0, z); c.lineTo(W, z); c.stroke();
      }

      // bâtiments
      c.fillStyle = '#4c5666';
      for (i = 0; i < C.City.buildings.length; i++) {
        var b = C.City.buildings[i];
        c.fillRect(sx(b.minX), sz(b.minZ), Math.max(1.5, b.hw * 2 * sc), Math.max(1.5, b.hd * 2 * sc));
      }

      // commerces
      for (i = 0; i < C.City.shops.length; i++) {
        var s = C.City.shops[i];
        c.fillStyle = s.kind === 'resto' ? '#ff9a5c' : (s.kind === 'garage' ? '#7fe0ff' : '#8dffb0');
        c.beginPath();
        c.arc(sx(s.door.x), sz(s.door.z), 3.2, 0, Math.PI * 2);
        c.fill();
      }

      // piétons
      if (C.Peds) {
        c.fillStyle = 'rgba(235,235,235,.75)';
        for (i = 0; i < C.Peds.list.length; i++) {
          var pd = C.Peds.list[i];
          if (pd.dead) continue;
          c.fillRect(sx(pd.x) - 1, sz(pd.z) - 1, 2, 2);
        }
      }

      // police
      if (C.Police && C.Police.cops) {
        c.fillStyle = '#4a7bff';
        for (i = 0; i < C.Police.cops.length; i++) {
          var cop = C.Police.cops[i];
          if (cop.wrecked) continue;
          c.beginPath(); c.arc(sx(cop.x), sz(cop.z), 2.4, 0, Math.PI * 2); c.fill();
        }
      }

      // marqueur de mission
      var mk = C.Missions.markerPos();
      if (mk) {
        var pulse = 4 + Math.sin(performance.now() / 220) * 1.8;
        c.strokeStyle = '#ffd34d';
        c.lineWidth = 2;
        c.beginPath(); c.arc(sx(mk.x), sz(mk.z), pulse + 2, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#ffd34d';
        c.beginPath(); c.arc(sx(mk.x), sz(mk.z), 2.6, 0, Math.PI * 2); c.fill();
      }

      // joueur / voiture
      var px, pz, ang;
      if (C.Game.car) { px = C.Game.car.x; pz = C.Game.car.z; ang = C.Game.car.heading; }
      else { px = C.Player.x; pz = C.Player.z; ang = C.Player.heading; }
      c.save();
      c.translate(sx(px), sz(pz));
      // la carte a +y vers +z : l'avant du personnage doit pointer vers le bas a heading 0
      c.rotate(Math.PI - ang);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(0, -5.5); c.lineTo(4, 4.5); c.lineTo(0, 2.4); c.lineTo(-4, 4.5);
      c.closePath(); c.fill();
      c.restore();

      // cadre
      c.strokeStyle = 'rgba(255,255,255,.14)';
      c.lineWidth = 2;
      c.strokeRect(1, 1, W - 2, H - 2);
    }
  };

  C.UI = UI;
})();
