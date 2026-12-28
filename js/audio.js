/* CHAOS - audio.js : tout est synthétisé en WebAudio */
(function (C) {
  'use strict';

  var A = C.Audio = {
    ctx: null, master: null, muted: false, ready: false,
    listener: { x: 0, y: 0 },
    engineOn: false,
    sirenOn: false,
    sirenLevel: 0,
    musicOn: false,
    _noise: null,

    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) { return; }
      var ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(ctx.destination);

      // buffer de bruit blanc réutilisable
      var len = Math.floor(ctx.sampleRate * 1.2);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noise = buf;

      this.ready = true;
      this.setupEngine();
      this.setupSiren();
      this.setupMusic();
    },

    setMuted: function (m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.9;
      return this.muted;
    },
    toggleMute: function () { return this.setMuted(!this.muted); },

    setListener: function (x, y) { this.listener.x = x; this.listener.y = y; },

    vol: function (x, y, base) {
      if (x === undefined) return base;
      var d = Math.hypot(x - this.listener.x, y - this.listener.y);
      var k = Math.max(0, 1 - d / 1100);
      return base * k * k;
    },

    noiseBurst: function (o) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx, t = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = this._noise;
      src.playbackRate.value = o.rate || 1;
      var g = ctx.createGain();
      var f = ctx.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1200, t);
      if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.freqEnd), t + (o.dur || 0.3));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(o.gain || 0.3, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (o.dur || 0.3));
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
      src.stop(t + (o.dur || 0.3) + 0.02);
    },

    tone: function (o) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
      var osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0 || 220, t);
      if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.dur || 0.2));
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(o.gain || 0.2, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (o.dur || 0.2));
      osc.connect(g); g.connect(this.master);
      osc.start(t);
      osc.stop(t + (o.dur || 0.2) + 0.02);
    },

    /* ---- effets ---- */
    shot: function (x, y, v) {
      var g = this.vol(x, y, 0.32 * (v || 1));
      if (g < 0.02) return;
      this.noiseBurst({ freq: 2600, freqEnd: 500, dur: 0.13, gain: g, filter: 'lowpass' });
      this.tone({ type: 'square', f0: 180, f1: 60, dur: 0.09, gain: g * 0.5 });
    },
    explosion: function (x, y, power) {
      var g = this.vol(x, y, 0.7 * Math.min(1.6, power || 1));
      if (g < 0.02) return;
      this.noiseBurst({ freq: 1400, freqEnd: 90, dur: 1.1, gain: g, filter: 'lowpass' });
      this.tone({ type: 'sine', f0: 120, f1: 28, dur: 0.8, gain: g * 0.8 });
      this.tone({ type: 'sawtooth', f0: 70, f1: 20, dur: 0.5, gain: g * 0.3, delay: 0.03 });
    },
    crash: function (x, y, s) {
      var g = this.vol(x, y, 0.34 * (s || 0.6));
      if (g < 0.02) return;
      this.noiseBurst({ freq: 3200, freqEnd: 700, dur: 0.22, gain: g, filter: 'bandpass' });
      this.tone({ type: 'triangle', f0: 240, f1: 90, dur: 0.16, gain: g * 0.4 });
    },
    carHit: function (x, y, s) {
      var g = this.vol(x, y, 0.3 * (s || 1));
      if (g < 0.02) return;
      this.noiseBurst({ freq: 900, freqEnd: 200, dur: 0.35, gain: g });
    },
    punch: function (x, y) {
      var g = this.vol(x, y, 0.3);
      if (g < 0.02) return;
      this.noiseBurst({ freq: 700, freqEnd: 120, dur: 0.1, gain: g, filter: 'lowpass' });
      this.tone({ type: 'sine', f0: 150, f1: 70, dur: 0.1, gain: g });
    },
    glass: function (x, y) {
      var g = this.vol(x, y, 0.22);
      if (g < 0.02) return;
      this.noiseBurst({ freq: 6000, freqEnd: 3000, dur: 0.25, gain: g, filter: 'highpass' });
    },
    splash: function (x, y) {
      var g = this.vol(x, y, 0.22);
      if (g < 0.02) return;
      this.noiseBurst({ freq: 2200, freqEnd: 500, dur: 0.45, gain: g, filter: 'bandpass' });
    },
    ricochet: function (x, y) {
      var g = this.vol(x, y, 0.14);
      if (g < 0.02) return;
      this.tone({ type: 'square', f0: 1800, f1: 500, dur: 0.09, gain: g });
    },
    hurt: function (dmg) {
      this.tone({ type: 'sawtooth', f0: 220, f1: 90, dur: 0.18, gain: Math.min(0.3, 0.1 + dmg * 0.006) });
      this.noiseBurst({ freq: 900, freqEnd: 300, dur: 0.12, gain: 0.12 });
    },
    death: function () {
      this.tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 1.1, gain: 0.28 });
      this.noiseBurst({ freq: 800, freqEnd: 80, dur: 1.4, gain: 0.3 });
    },
    scream: function (x, y) {
      var g = this.vol(x, y, 0.13);
      if (g < 0.02) return;
      this.tone({ type: 'sawtooth', f0: 520, f1: 900, dur: 0.16, gain: g });
      this.tone({ type: 'sawtooth', f0: 900, f1: 380, dur: 0.2, gain: g * 0.8, delay: 0.14 });
    },
    door: function (x, y) {
      var g = this.vol(x, y, 0.2);
      if (g < 0.02) return;
      this.noiseBurst({ freq: 500, freqEnd: 150, dur: 0.12, gain: g });
      this.tone({ type: 'square', f0: 300, f1: 180, dur: 0.07, gain: g * 0.4 });
    },
    click: function () { this.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.05, gain: 0.06 }); },
    empty: function (x, y) { this.tone({ type: 'square', f0: 220, f1: 180, dur: 0.06, gain: this.vol(x, y, 0.1) }); },
    rocket: function (x, y) {
      var g = this.vol(x, y, 0.4);
      if (g < 0.02) return;
      this.noiseBurst({ freq: 700, freqEnd: 2400, dur: 0.5, gain: g, filter: 'bandpass' });
      this.tone({ type: 'sawtooth', f0: 140, f1: 320, dur: 0.4, gain: g * 0.4 });
    },
    barrel: function (x, y) { this.noiseBurst({ freq: 1800, freqEnd: 200, dur: 0.3, gain: this.vol(x, y, 0.3) }); },
    pickup: function () { this.tone({ type: 'triangle', f0: 660, f1: 1320, dur: 0.14, gain: 0.12 }); },
    star: function () {
      this.tone({ type: 'square', f0: 440, f1: 880, dur: 0.12, gain: 0.1 });
      this.tone({ type: 'square', f0: 660, f1: 1320, dur: 0.14, gain: 0.08, delay: 0.1 });
    },

    /* ---- moteur ---- */
    setupEngine: function () {
      var ctx = this.ctx;
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      this.engFilter = ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 700;
      this.eng1 = ctx.createOscillator();
      this.eng1.type = 'sawtooth';
      this.eng1.frequency.value = 60;
      this.eng2 = ctx.createOscillator();
      this.eng2.type = 'square';
      this.eng2.frequency.value = 42;
      var g2 = ctx.createGain();
      g2.gain.value = 0.35;
      this.eng1.connect(this.engFilter);
      this.eng2.connect(g2); g2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master);
      this.eng1.start();
      this.eng2.start();
    },
    setEngine: function (speedNorm, active) {
      if (!this.ready) return;
      var t = this.ctx.currentTime;
      var g = active ? 0.09 + 0.06 * speedNorm : 0;
      this.engGain.gain.setTargetAtTime(g, t, 0.08);
      var f = 55 + speedNorm * 165;
      this.eng1.frequency.setTargetAtTime(f, t, 0.1);
      this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.1);
      this.engFilter.frequency.setTargetAtTime(500 + speedNorm * 1800, t, 0.1);
    },

    /* ---- sirène ---- */
    setupSiren: function () {
      var ctx = this.ctx;
      this.sirGain = ctx.createGain();
      this.sirGain.gain.value = 0;
      this.sirOsc = ctx.createOscillator();
      this.sirOsc.type = 'square';
      this.sirOsc.frequency.value = 620;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 2;
      this.sirOsc.connect(f); f.connect(this.sirGain); this.sirGain.connect(this.master);
      this.sirOsc.start();
    },
    siren: function (on, level) {
      this.sirenOn = on;
      this.sirenLevel = level || 1;
      if (!this.ready) return;
      this.sirGain.gain.setTargetAtTime(on ? 0.035 + 0.012 * this.sirenLevel : 0, this.ctx.currentTime, 0.2);
    },
    updateSiren: function (dt) {
      if (!this.ready || !this.sirenOn) return;
      var t = this.ctx.currentTime;
      var w = Math.sin(t * 4.2) * 0.5 + 0.5;
      this.sirOsc.frequency.setTargetAtTime(560 + w * 420, t, 0.05);
    },

    /* ---- petite boucle musicale ---- */
    setupMusic: function () {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);
      this.musicStep = 0;
      this.musicNext = this.ctx.currentTime + 0.1;
      var self = this;
      this.musicTimer = setInterval(function () { self.scheduleMusic(); }, 120);
    },
    setMusic: function (on) {
      this.musicOn = on;
      if (!this.ready) return;
      this.musicGain.gain.setTargetAtTime(on ? 0.16 : 0, this.ctx.currentTime, 0.3);
    },
    scheduleMusic: function () {
      if (!this.ready || !this.musicOn || this.muted) return;
      var ctx = this.ctx;
      var beat = 0.42;
      while (this.musicNext < ctx.currentTime + 0.35) {
        var t = this.musicNext;
        var step = this.musicStep % 16;
        // grosse caisse
        if (step % 4 === 0) this.kick(t);
        // charley
        if (step % 2 === 1) this.hat(t);
        // basse
        var bassNotes = [55, 0, 55, 0, 65.4, 0, 49, 0, 55, 0, 55, 0, 73.4, 0, 65.4, 0];
        var n = bassNotes[step];
        if (n) this.bass(t, n);
        this.musicStep++;
        this.musicNext += beat / 2;
      }
    },
    kick: function (t) {
      var ctx = this.ctx;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g); g.connect(this.musicGain);
      o.start(t); o.stop(t + 0.18);
    },
    hat: function (t) {
      var ctx = this.ctx;
      var src = ctx.createBufferSource();
      src.buffer = this._noise;
      src.playbackRate.value = 2.2;
      var f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 7000;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      src.connect(f); f.connect(g); g.connect(this.musicGain);
      src.start(t); src.stop(t + 0.06);
    },
    bass: function (t, freq) {
      var ctx = this.ctx;
      var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(520, t);
      f.frequency.exponentialRampToValueAtTime(180, t + 0.18);
      g.gain.setValueAtTime(0.0, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(f); f.connect(g); g.connect(this.musicGain);
      o.start(t); o.stop(t + 0.22);
    }
  };
})(window.Chaos);
