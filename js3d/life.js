// CHAOS 3D - vie de la ville : cycle jour / nuit, ambiance sonore
window.C = window.C || {};
(function () {
  'use strict';

  var KEYS = [
    { t: 0.00, sky: 0x101a30, fog: 0x16203a, sun: 0x4a5c88, si: 0.22, hemi: 0.55, lamp: 1 },
    { t: 0.20, sky: 0x1d2942, fog: 0x24304a, sun: 0x6a7fa8, si: 0.30, hemi: 0.45, lamp: 0.7 },
    { t: 0.29, sky: 0xd08a60, fog: 0xdda078, sun: 0xffb070, si: 0.80, hemi: 0.78, lamp: 0.1 },
    { t: 0.38, sky: 0x8fb8dd, fog: 0x9dc0e0, sun: 0xfff4d8, si: 1.15, hemi: 1.00, lamp: 0 },
    { t: 0.66, sky: 0x8fb8dd, fog: 0x9dc0e0, sun: 0xfff4d8, si: 1.15, hemi: 1.00, lamp: 0 },
    { t: 0.75, sky: 0xd8804f, fog: 0xdd9464, sun: 0xff9a55, si: 0.78, hemi: 0.72, lamp: 0.25 },
    { t: 0.84, sky: 0x1b2438, fog: 0x202a42, sun: 0x5a6a90, si: 0.32, hemi: 0.52, lamp: 0.85 },
    { t: 1.00, sky: 0x101a30, fog: 0x16203a, sun: 0x4a5c88, si: 0.22, hemi: 0.55, lamp: 1 }
  ];

  var cA = new THREE.Color(), cB = new THREE.Color(), cOut = new THREE.Color();

  function lerpColor(a, b, k, out) {
    cA.setHex(a); cB.setHex(b);
    out.copy(cA).lerp(cB, k);
    return out;
  }

  var Life = {
    phase: 0.40,          // 0 = minuit, 0.5 = midi
    dayLength: 300,       // secondes pour un cycle complet
    paused: false,
    hornCd: 14,
    night: 0,

    init: function (game) {
      this.game = game;
      this.phase = 0.40;
      this.hornCd = 8 + Math.random() * 10;
      this.apply();
      return this;
    },

    setPhase: function (p) {
      this.phase = (p % 1 + 1) % 1;
      this.apply();
    },

    update: function (dt) {
      if (!this.paused) this.phase = (this.phase + dt / this.dayLength) % 1;
      this.apply();

      // ambiance : klaxon lointain, sirène, rumeur
      this.hornCd -= dt;
      if (this.hornCd <= 0) {
        this.hornCd = 9 + Math.random() * 16;
        var a = this.game && this.game.audio;
        if (a && a.on && C.Game.started) {
          var r = Math.random();
          if (r < 0.5) {
            var f = C.rand(300, 440);
            a.tone(f, 0.18, 'square', 0.012, f);
            setTimeout(function () { if (a.on) a.tone(f * 1.12, 0.22, 'square', 0.01, f * 1.12); }, 170);
          } else if (r < 0.78) {
            a.tone(700, 0.5, 'sine', 0.008, 500);
          } else {
            a.noise(0.35, 0.02, 700);
          }
        }
      }
    },

    apply: function () {
      var g = this.game;
      if (!g || !g.scene) return;
      var p = this.phase;
      var i = 0;
      for (i = 0; i < KEYS.length - 1; i++) if (p >= KEYS[i].t && p <= KEYS[i + 1].t) break;
      var a = KEYS[i], b = KEYS[Math.min(i + 1, KEYS.length - 1)];
      var k = (p - a.t) / Math.max(0.0001, b.t - a.t);
      k = C.clamp(k, 0, 1);

      lerpColor(a.sky, b.sky, k, cOut);
      if (g.scene.background && g.scene.background.setHex) g.scene.background.copy(cOut);
      lerpColor(a.fog, b.fog, k, cOut);
      if (g.scene.fog) g.scene.fog.color.copy(cOut);

      var si = C.lerp(a.si, b.si, k);
      var hemi = C.lerp(a.hemi, b.hemi, k);
      if (g.sun) { g.sun.intensity = si; lerpColor(a.sun, b.sun, k, cOut); g.sun.color.copy(cOut); }
      if (g.hemi) g.hemi.intensity = hemi;

      var lamp = C.lerp(a.lamp, b.lamp, k);
      this.night = lamp;
      if (C.City.lampHeads) {
        lerpColor(0x4a4e56, 0xfff0c4, lamp, cOut);
        C.City.lampHeads.material.color.copy(cOut);
      }
      if (g.fill) g.fill.intensity = 0.12 + 0.25 * (1 - lamp);
      if (C.Render) {
        C.Render.setNight(lamp);
        C.Render.updateFacades();
        var px = C.Player ? C.Player.x : 0, pz = C.Player ? C.Player.z : 0;
        C.Render.updateLamps(px, pz, C.City.lamps);
      }
    }
  };

  C.Life = Life;
})();
