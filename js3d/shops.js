// CHAOS 3D - commerces : magasin, restaurant, garage
window.C = window.C || {};
(function () {
  'use strict';

  var CATALOG = {
    shop: {
      title: 'SUPERETTE',
      sub: 'Vie, munitions, de quoi tenir. L\'argent vient des missions.',
      items: [
        { id: 'medkit', name: 'Trousse de soin', desc: '+50 vie', price: 60, act: function () { C.Player.heal(50); return '+50 vie'; } },
        { id: 'ammo', name: 'Chargeur', desc: '+24 balles (pistolet)', price: 45, act: function () { C.Player.ammo += 24; C.Player.setWeapon('pistol'); return '+24 balles'; } },
        { id: 'sandwich', name: 'Sandwich', desc: '+20 vie', price: 20, act: function () { C.Player.heal(20); return '+20 vie'; } },
        { id: 'snack', name: 'Barre chocolatée', desc: '+8 vie', price: 8, act: function () { C.Player.heal(8); return '+8 vie'; } }
      ]
    },
    resto: {
      title: 'RESTO DU COIN',
      sub: 'On s\'assoit, on mange, on repart en meilleure forme.',
      items: [
        { id: 'burger', name: 'Burger maison', desc: '+35 vie', price: 30, act: function () { C.Player.heal(35); return '+35 vie'; } },
        { id: 'menu', name: 'Menu complet', desc: '+70 vie', price: 55, act: function () { C.Player.heal(70); return '+70 vie'; } },
        { id: 'cafe', name: 'Café serré', desc: '+15 vie', price: 12, act: function () { C.Player.heal(15); return '+15 vie'; } }
      ]
    },
    garage: {
      title: 'GARAGE CHAOS',
      sub: 'Réparation et munitions, tant que tu as une voiture.',
      items: [
        { id: 'repair', name: 'Réparation moteur', desc: 'Répare la voiture que tu conduis', price: 120, needsCar: true, act: function () { var c = C.Game.car; if (!c) return null; c.hp = c.maxHp; return 'Voiture réparée'; } },
        { id: 'ammo2', name: 'Boîte de balles', desc: '+36 balles (pistolet)', price: 70, act: function () { C.Player.ammo += 36; C.Player.setWeapon('pistol'); return '+36 balles'; } },
        { id: 'medkit2', name: 'Trousse de soin', desc: '+50 vie', price: 60, act: function () { C.Player.heal(50); return '+50 vie'; } }
      ]
    }
  };

  var Shops = {
    city: null, open: null, current: null,
    el: {},

    init: function (city) {
      this.city = city;
      var self = this;
      this.el.screen = document.getElementById('shopScreen');
      this.el.title = document.getElementById('shopTitle');
      this.el.sub = document.getElementById('shopSub');
      this.el.items = document.getElementById('shopItems');
      this.el.money = document.getElementById('shopMoney');
      document.getElementById('btnShopClose').addEventListener('click', function () { self.close(); });
      return this;
    },

    nearest: function (x, z) {
      var best = null, bd = 5.5 * 5.5;
      for (var i = 0; i < this.city.shops.length; i++) {
        var s = this.city.shops[i];
        var d = C.dist2(x, z, s.door.x, s.door.z);
        if (d < bd) { bd = d; best = s; }
      }
      return best;
    },

    openShop: function (shop) {
      if (!shop) return false;
      var cat = CATALOG[shop.kind];
      if (!cat) return false;
      this.current = shop;
      this.open = cat;
      this.el.title.textContent = cat.title;
      this.el.sub.textContent = cat.sub;
      this.render();
      this.el.screen.classList.remove('hidden');
      if (C.Game) C.Game.setPaused(true, 'shop');
      return true;
    },

    render: function () {
      var cat = this.open;
      if (!cat) return;
      var money = C.Save.data.money;
      this.el.money.textContent = C.fmt(money);
      this.el.items.innerHTML = '';
      var self = this;
      cat.items.forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'shop-item';
        var info = document.createElement('div');
        var n = document.createElement('div'); n.className = 'si-name'; n.textContent = it.name;
        var d = document.createElement('div'); d.className = 'si-desc'; d.textContent = it.desc;
        info.appendChild(n); info.appendChild(d);
        var b = document.createElement('button');
        b.textContent = it.price + ' $';
        var blocked = money < it.price || (it.needsCar && !C.Game.car);
        b.disabled = blocked;
        b.addEventListener('click', function () { self.buy(it); });
        row.appendChild(info); row.appendChild(b);
        self.el.items.appendChild(row);
      });
    },

    buy: function (item) {
      var money = C.Save.data.money;
      if (money < item.price) { C.UI.toast('Pas assez d\'argent', 1400); return; }
      if (item.needsCar && !C.Game.car) { C.UI.toast('Il faut être dans une voiture', 1600); return; }
      var res = item.act();
      if (res === null) { C.UI.toast('Impossible pour le moment', 1600); return; }
      C.Save.save({ money: money - item.price, health: C.Player.hp, ammo: C.Player.ammo });
      C.UI.toast(item.name + ' : ' + res, 1500);
      if (C.Game) C.Game.addChaos(1);
      this.render();
      if (C.UI) C.UI.refresh();
    },

    close: function () {
      this.el.screen.classList.add('hidden');
      this.open = null; this.current = null;
      if (C.Game) C.Game.setPaused(false, 'shop');
    },

    isOpen: function () { return !!this.open; }
  };

  C.Shops = Shops;
})();
