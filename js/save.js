/* CHAOS - save.js : sauvegarde locale (localStorage) */
(function (C) {
  'use strict';

  var KEY = 'chaos.save.v1';

  function defaults() {
    return {
      best: 0,
      totalChaos: 0,
      runs: 0,
      stats: {
        carsDestroyed: 0,
        pedsDown: 0,
        props: 0,
        explosions: 0,
        bestCombo: 1,
        playtime: 0,
        copCars: 0
      },
      unlockedRocket: false,
      pos: null,
      muted: false,
      hasSave: false
    };
  }

  var Save = C.Save = {
    KEY: KEY,
    data: defaults(),

    load: function () {
      try {
        var raw = localStorage.getItem(KEY);
        if (raw) {
          var d = JSON.parse(raw);
          var base = defaults();
          for (var k in base) if (!(k in d)) d[k] = base[k];
          for (var s in base.stats) if (!(s in d.stats)) d.stats[s] = base.stats[s];
          this.data = d;
        }
      } catch (e) {
        this.data = defaults();
      }
      return this.data;
    },

    save: function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) { /* quota / mode privé : on ignore */ }
    },

    wipe: function () {
      try { localStorage.removeItem(KEY); } catch (e) { }
      this.data = defaults();
    },

    hasSave: function () {
      return !!(this.data && this.data.hasSave);
    }
  };
})(window.Chaos);
