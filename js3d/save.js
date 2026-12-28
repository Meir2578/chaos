// CHAOS 3D - sauvegarde locale
window.C = window.C || {};
(function () {
  'use strict';
  var KEY = 'chaos3d_v1';

  C.Save = {
    data: null,
    defaults: function () {
      return {
        v: 1,
        money: 0,
        health: 100,
        ammo: 24,
        missionsDone: 0,
        missionIndex: 0,
        best: 0,
        stats: { kills: 0, destroyed: 0, cars: 0, distance: 0, chaos: 0, missions: 0 },
        pos: null,
        savedAt: 0
      };
    },
    load: function () {
      var d = this.defaults();
      try {
        var raw = localStorage.getItem(KEY);
        if (raw) {
          var p = JSON.parse(raw);
          if (p && typeof p === 'object') {
            for (var k in d) if (p[k] !== undefined) d[k] = p[k];
            if (!d.stats) d.stats = { kills: 0, destroyed: 0, cars: 0, distance: 0, chaos: 0, missions: 0 };
            else for (var s in this.defaults().stats) if (d.stats[s] === undefined) d.stats[s] = 0;
          }
        }
      } catch (e) { /* stockage indisponible : on joue sans sauvegarde */ }
      this.data = d;
      return d;
    },
    save: function (patch) {
      if (!this.data) this.load();
      if (patch) for (var k in patch) this.data[k] = patch[k];
      this.data.savedAt = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); return true; }
      catch (e) { return false; }
    },
    has: function () {
      try { return !!localStorage.getItem(KEY); } catch (e) { return false; }
    },
    clear: function () {
      try { localStorage.removeItem(KEY); } catch (e) { }
      this.data = this.defaults();
    }
  };
})();
