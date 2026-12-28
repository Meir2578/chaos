// CHAOS 3D - entrées clavier / souris / tactile
window.C = window.C || {};
(function () {
  'use strict';

  var Input = {
    keys: {},
    moveX: 0, moveZ: 0, run: false, jump: false,
    look: { dx: 0, dy: 0 },
    lookGesture: false,      // un glissement volontaire de caméra est en cours
    throttle: 0, steer: 0, brake: false,
    driveMode: 'wheel',        // 'wheel' (volant) | 'keys' (boutons gauche/droite)
    keySteer: 0,
    wheelAngle: 0, _lastAng: null, inCar: false,
    gas: false, rev: false,
    fire: false, firePressed: false,
    action: false,
    pointerLocked: false,
    touch: false,
    stick: { active: false, id: null, cx: 0, cy: 0, x: 0, y: 0 },

    init: function (canvas, onAction) {
      var self = this;
      this.canvas = canvas;
      this.onAction = onAction;
      this.touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
      if (document.body) document.body.classList.toggle('is-touch', this.touch);

      window.addEventListener('keydown', function (e) {
        if (e.repeat) return;
        self.keys[e.code] = true;
        if (e.code === 'Space') { self.jump = true; e.preventDefault(); }
        if (e.code === 'KeyE') { self.triggerAction(); }
        if (e.code === 'Escape') { if (self.onEscape) self.onEscape(); }
        if (e.code === 'KeyF') { if (self.onSwap) self.onSwap(); }
        if (e.code === 'KeyQ') { if (self.onWheel) self.onWheel(); }
        if (/^Digit[1-9]$/.test(e.code)) { if (self.onDigit) self.onDigit(parseInt(e.code.slice(5), 10)); }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) >= 0) e.preventDefault();
      });
      window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
      window.addEventListener('blur', function () {
        self.keys = {};
        self.fire = false; self.stick.active = false; self.stick.x = 0; self.stick.y = 0;
      });

      // ---- souris : jamais sur un appareil tactile (les évènements souris de
      // compatibilité d'Android faussaient la caméra) ----
      if (!this.touch) {
        canvas.addEventListener('mousedown', function (e) {
          if (e.button === 0) { self.fire = true; self.firePressed = true; }
          if (!self.pointerLocked && canvas.requestPointerLock) {
            try { canvas.requestPointerLock(); } catch (err) { }
          }
          if (!self.pointerLocked) { self.dragging = true; self.lastX = e.clientX; self.lastY = e.clientY; }
        });
        window.addEventListener('mouseup', function (e) { if (e.button === 0) self.fire = false; self.dragging = false; });
        document.addEventListener('mousemove', function (e) {
          if (self.pointerLocked) {
            self.look.dx += e.movementX || 0;
            self.look.dy += e.movementY || 0;
            self.lookGesture = true;
          } else if (self.dragging) {
            self.look.dx += (e.clientX - self.lastX) * 1.4;
            self.look.dy += (e.clientY - self.lastY) * 1.4;
            self.lastX = e.clientX; self.lastY = e.clientY;
            self.lookGesture = true;
          }
        });
        document.addEventListener('pointerlockchange', function () {
          self.pointerLocked = (document.pointerLockElement === canvas);
        });
      }
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      this.initTouch(canvas);
      return this;
    },

    initTouch: function (canvas) {
      var self = this;
      var zone = document.getElementById('stickZone');
      var base = document.getElementById('stickBase');
      var knob = document.getElementById('stickKnob');
      var MAXR = 46;

      function inStickZone(x, y) {
        if (!zone) return false;
        var r = zone.getBoundingClientRect();
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      }

      function stickStart(e) {
        var t = e.changedTouches ? e.changedTouches[0] : e;
        self._lastAng = null;
        self.stick.active = true;
        self.stick.id = t.identifier;
        var ref = base;
        if (self.inCar && self.driveMode === 'wheel') {
          ref = document.getElementById('wheelBase') || base;
        }
        var r2 = ref.getBoundingClientRect();
        self.stick.cx = r2.left + r2.width / 2;
        self.stick.cy = r2.top + r2.height / 2;
        stickMove(e);
      }
      function stickMove(e) {
        if (!self.stick.active) return;
        var list = e.changedTouches || [e];
        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (t.identifier !== self.stick.id) continue;
          var dx = t.clientX - self.stick.cx, dy = t.clientY - self.stick.cy;
          var l = Math.sqrt(dx * dx + dy * dy) || 1;
          // --- en voiture avec le volant : on tourne autour du moyeu ---
          if (self.inCar && self.driveMode === 'wheel') {
            if (l < 16) continue;                       // trop pres du centre : on ignore
            var a = Math.atan2(dy, dx);
            if (self._lastAng !== null) {
              var d = a - self._lastAng;
              while (d > Math.PI) d -= Math.PI * 2;
              while (d < -Math.PI) d += Math.PI * 2;
              self.wheelAngle = Math.max(-2.2, Math.min(2.2, self.wheelAngle + d));
            }
            self._lastAng = a;
            self.stick.x = 0; self.stick.y = 0;
            self.updateDriveVisual();
            continue;
          }
          var cl = Math.min(l, MAXR);
          self.stick.x = (dx / l) * (cl / MAXR);
          self.stick.y = (dy / l) * (cl / MAXR);
          if (knob) knob.style.transform = 'translate(' + (self.stick.x * MAXR) + 'px,' + (self.stick.y * MAXR) + 'px)';
          if (self.inCar) self.updateDriveVisual();
        }
      }
      function stickEnd(e) {
        var list = e.changedTouches || [e];
        for (var i = 0; i < list.length; i++) {
          if (!list[i] || list[i].identifier === self.stick.id) {
            self.stick.active = false; self.stick.id = null;
            self.stick.x = 0; self.stick.y = 0; self._lastAng = null;
            if (knob) knob.style.transform = 'translate(0,0)';
            if (self.inCar) self.updateDriveVisual();
            return;
          }
        }
      }
      if (zone) {
        zone.addEventListener('touchstart', function (e) {
          e.preventDefault(); e.stopPropagation();
          stickStart(e);
        }, { passive: false });
        zone.addEventListener('touchmove', function (e) {
          e.preventDefault(); e.stopPropagation();
          stickMove(e);
        }, { passive: false });
        zone.addEventListener('touchend', function (e) { e.stopPropagation(); stickEnd(e); }, { passive: false });
        zone.addEventListener('touchcancel', function (e) { e.stopPropagation(); stickEnd(e); }, { passive: false });
        // souris pour tester au bureau
        zone.addEventListener('mousedown', function (e) { if (!self.touch) stickStart(e); });
        window.addEventListener('mousemove', function (e) { if (!self.touch && self.stick.active) stickMove(e); });
        window.addEventListener('mouseup', function () { if (!self.touch) stickEnd({}); });
      }

      // ---- caméra tactile : glissement volontaire, hors zone du joystick ----
      var lookId = null, lx = 0, ly = 0, moved = 0;
      canvas.addEventListener('touchstart', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (lookId === null && !inStickZone(t.clientX, t.clientY)) {
            lookId = t.identifier; lx = t.clientX; ly = t.clientY; moved = 0;
          }
        }
        if (e.cancelable) e.preventDefault();   // coupe les évènements souris de compatibilité
      }, { passive: false });
      canvas.addEventListener('touchmove', function (e) {
        var touched = false;
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier !== lookId) continue;
          var dx = t.clientX - lx, dy = t.clientY - ly;
          lx = t.clientX; ly = t.clientY;
          moved += Math.abs(dx) + Math.abs(dy);
          if (moved > 10) {          // zone morte : un doigt posé ne tourne pas la caméra
            self.look.dx += C.clamp(dx * 1.35, -60, 60);
            self.look.dy += C.clamp(dy * 1.35, -60, 60);
            self.lookGesture = true;
          }
          touched = true;
        }
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
      function endLook(e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === lookId) { lookId = null; self.lookGesture = false; }
        }
        if (e.cancelable) e.preventDefault();
      }
      canvas.addEventListener('touchend', endLook, { passive: false });
      canvas.addEventListener('touchcancel', endLook, { passive: false });

      // ---- boutons tactiles ----
      var btns = document.querySelectorAll('.tbtn');
      for (var b = 0; b < btns.length; b++) {
        (function (btn) {
          var act = btn.getAttribute('data-act');
          if (act === 'weapon') return;   // géré par C.Weapons.bindButton
          function down(e) {
            e.preventDefault(); e.stopPropagation();
            btn.classList.add('pressed');
            self.press(act, true);
          }
          function up(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            btn.classList.remove('pressed');
            self.press(act, false);
          }
          btn.addEventListener('touchstart', down, { passive: false });
          btn.addEventListener('touchend', up, { passive: false });
          btn.addEventListener('touchcancel', up, { passive: false });
          if (!self.touch) {
            btn.addEventListener('mousedown', down);
            btn.addEventListener('mouseup', up);
            btn.addEventListener('mouseleave', function () { btn.classList.remove('pressed'); self.press(act, false); });
          }
        })(btns[b]);
      }
    },

    setDriveMode: function (mode) {
      // 'analog' n'existe plus : on retombe sur le mode touches
      this.driveMode = mode === 'keys' ? 'keys' : 'wheel';
      this.wheelAngle = 0;
      this.keySteer = 0;
      if (document.body) {
        document.body.classList.toggle('drive-wheel', this.driveMode === 'wheel');
        document.body.classList.toggle('drive-keys', this.driveMode === 'keys');
      }
      this.updateDriveVisual();
    },

    updateDriveVisual: function () {
      var mark = document.getElementById('wheelMark');
      if (mark) mark.style.transform = 'rotate(' + (this.wheelAngle * 57.2958) + 'deg)';
      var bl = document.querySelector('#keySteer [data-act="steerL"]');
      var br = document.querySelector('#keySteer [data-act="steerR"]');
      if (bl) bl.classList.toggle('held', this.keySteer < 0);
      if (br) br.classList.toggle('held', this.keySteer > 0);
    },

    triggerAction: function () {
      this.action = true;
      if (this.onAction) this.onAction();
    },

    press: function (act, down) {
      if (act === 'fire') {
        this.fire = !!down;
        if (down) this.firePressed = true;
      } else if (act === 'jump') {
        if (down) this.jump = true;
      } else if (act === 'action') {
        if (down) this.triggerAction();
      } else if (act === 'weapon') {
        if (down && this.onWheel) this.onWheel();
      } else if (act === 'gas') {
        this.gas = !!down;
      } else if (act === 'reverse') {
        this.rev = !!down;
      } else if (act === 'steerL') {
        this.keySteer = down ? -1 : (this.keySteer < 0 ? 0 : this.keySteer);
        this.updateDriveVisual();
      } else if (act === 'steerR') {
        this.keySteer = down ? 1 : (this.keySteer > 0 ? 0 : this.keySteer);
        this.updateDriveVisual();
      }
    },

    // appelé chaque frame
    sample: function (inCar) {
      var k = this.keys;
      var x = 0, z = 0;
      if (k.KeyW || k.ArrowUp) z += 1;
      if (k.KeyS || k.ArrowDown) z -= 1;
      if (k.KeyA || k.ArrowLeft) x -= 1;
      if (k.KeyD || k.ArrowRight) x += 1;
      if (this.stick.active) { x += this.stick.x; z -= this.stick.y; }
      var mag = Math.sqrt(x * x + z * z);
      if (mag > 1) { x /= mag; z /= mag; }
      this.moveX = x; this.moveZ = z;
      this.run = !!(k.ShiftLeft || k.ShiftRight) || (this.stick.active && mag > 0.94);
      this.brake = !!k.Space && inCar;
      this.inCar = !!inCar;
      if (inCar) {
        // --- conduite : pedales dediees + volant / analogique ---
        var ped = (this.gas ? 1 : 0) - (this.rev ? 1 : 0);
        this.throttle = C.clamp(z + ped, -1, 1);
        var kx = 0;
        if (k.KeyA || k.ArrowLeft) kx -= 1;
        if (k.KeyD || k.ArrowRight) kx += 1;
        var steer;
        if (kx !== 0) steer = kx;
        else if (this.driveMode === 'wheel') steer = C.clamp(this.wheelAngle / 1.1, -1, 1);
        else if (this.keySteer !== 0) {
          this.steerAmt = C.clamp((this.steerAmt || 0) + this.keySteer * 3.2 * 0.016, -1, 1);
          steer = this.steerAmt;
        } else {
          this.steerAmt = (this.steerAmt || 0) * 0.86;
          if (Math.abs(this.steerAmt) < 0.02) this.steerAmt = 0;
          steer = this.steerAmt;
        }
        if (!this.stick.active && this.driveMode === 'wheel' && this.wheelAngle !== 0) {
          this.wheelAngle *= 0.90;                    // le volant revient au centre
          if (Math.abs(this.wheelAngle) < 0.01) this.wheelAngle = 0;
          this.updateDriveVisual();
        }
        this.steer = steer;
      } else {
        this.throttle = 0; this.steer = 0;
        if (this.gas || this.rev) { this.gas = false; this.rev = false; }
      }
      return this;
    },

    consumeFire: function () {
      var f = this.firePressed;
      this.firePressed = false;
      return f;
    },

    // la caméra ne bouge que sur un geste volontaire
    consumeLook: function () {
      var d = { dx: this.look.dx, dy: this.look.dy };
      this.look.dx = 0; this.look.dy = 0;
      return d;
    }
  };

  C.Input = Input;
})();
