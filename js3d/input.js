// CHAOS 3D - entrées clavier / souris / tactile
window.C = window.C || {};
(function () {
  'use strict';

  var Input = {
    keys: {},
    moveX: 0, moveZ: 0, run: false, jump: false,
    look: { dx: 0, dy: 0 },
    throttle: 0, steer: 0, brake: false,
    fire: false, firePressed: false,
    action: false,          // E
    pointerLocked: false,
    touch: false,
    stick: { active: false, id: null, cx: 0, cy: 0, x: 0, y: 0 },

    init: function (canvas, onAction) {
      var self = this;
      this.canvas = canvas;
      this.onAction = onAction;
      this.touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

      window.addEventListener('keydown', function (e) {
        if (e.repeat) return;
        self.keys[e.code] = true;
        if (e.code === 'Space') { self.jump = true; e.preventDefault(); }
        if (e.code === 'KeyE') { self.action = true; if (self.onAction) self.onAction(); }
        if (e.code === 'Escape') { if (self.onEscape) self.onEscape(); }
        if (e.code === 'KeyF') { if (self.onSwap) self.onSwap(); }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) >= 0) e.preventDefault();
      });
      window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
      window.addEventListener('blur', function () { self.keys = {}; });

      // souris
      canvas.addEventListener('mousedown', function (e) {
        if (e.button === 0) {
          self.firePressed = true;
          self.fire = true;
        }
        if (!self.pointerLocked && canvas.requestPointerLock) {
          try { canvas.requestPointerLock(); } catch (err) { }
        }
      });
      window.addEventListener('mouseup', function (e) { if (e.button === 0) self.fire = false; });
      document.addEventListener('mousemove', function (e) {
        if (self.pointerLocked) {
          self.look.dx += e.movementX || 0;
          self.look.dy += e.movementY || 0;
        } else if (self.dragging) {
          self.look.dx += (e.clientX - self.lastX) * 1.4;
          self.look.dy += (e.clientY - self.lastY) * 1.4;
          self.lastX = e.clientX; self.lastY = e.clientY;
        }
      });
      canvas.addEventListener('mousedown', function (e) {
        if (!self.pointerLocked) { self.dragging = true; self.lastX = e.clientX; self.lastY = e.clientY; }
      });
      window.addEventListener('mouseup', function () { self.dragging = false; });
      document.addEventListener('pointerlockchange', function () {
        self.pointerLocked = (document.pointerLockElement === canvas);
      });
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

      function stickStart(e) {
        var t = e.changedTouches ? e.changedTouches[0] : e;
        self.stick.active = true;
        self.stick.id = t.identifier;
        var r = base.getBoundingClientRect();
        self.stick.cx = r.left + r.width / 2;
        self.stick.cy = r.top + r.height / 2;
        stickMove(e);
        e.preventDefault();
      }
      function stickMove(e) {
        if (!self.stick.active) return;
        var list = e.changedTouches || [e];
        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (t.identifier !== self.stick.id) continue;
          var dx = t.clientX - self.stick.cx, dy = t.clientY - self.stick.cy;
          var l = Math.sqrt(dx * dx + dy * dy) || 1;
          var cl = Math.min(l, MAXR);
          self.stick.x = (dx / l) * (cl / MAXR);
          self.stick.y = (dy / l) * (cl / MAXR);
          knob.style.transform = 'translate(' + (self.stick.x * MAXR) + 'px,' + (self.stick.y * MAXR) + 'px)';
        }
        e.preventDefault();
      }
      function stickEnd(e) {
        var list = e.changedTouches || [e];
        for (var i = 0; i < list.length; i++) {
          if (list[i].identifier === self.stick.id) {
            self.stick.active = false; self.stick.x = 0; self.stick.y = 0;
            knob.style.transform = 'translate(0,0)';
          }
        }
      }
      if (zone) {
        zone.addEventListener('touchstart', stickStart, { passive: false });
        zone.addEventListener('touchmove', stickMove, { passive: false });
        zone.addEventListener('touchend', stickEnd);
        zone.addEventListener('touchcancel', stickEnd);
        // souris pour tester au desktop
        zone.addEventListener('mousedown', function (e) { if (!self.touch) stickStart(e); });
        window.addEventListener('mousemove', function (e) { if (!self.touch && self.stick.active) stickMove(e); });
        window.addEventListener('mouseup', function () { if (!self.touch) stickEnd({}); });
      }

      // caméra tactile (moitié droite de l'écran)
      var lookId = null, lx = 0, ly = 0;
      canvas.addEventListener('touchstart', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.clientX > window.innerWidth * 0.42 && lookId === null) {
            lookId = t.identifier; lx = t.clientX; ly = t.clientY;
          }
        }
      }, { passive: true });
      canvas.addEventListener('touchmove', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier === lookId) {
            self.look.dx += (t.clientX - lx) * 1.9;
            self.look.dy += (t.clientY - ly) * 1.9;
            lx = t.clientX; ly = t.clientY;
          }
        }
      }, { passive: true });
      function endLook(e) {
        for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === lookId) lookId = null;
      }
      canvas.addEventListener('touchend', endLook);
      canvas.addEventListener('touchcancel', endLook);

      // boutons
      var btns = document.querySelectorAll('.tbtn');
      for (var b = 0; b < btns.length; b++) {
        (function (btn) {
          var act = btn.getAttribute('data-act');
          btn.addEventListener('touchstart', function (e) {
            e.preventDefault();
            self.press(act);
          }, { passive: false });
          btn.addEventListener('mousedown', function (e) { e.preventDefault(); self.press(act); });
        })(btns[b]);
      }
    },

    press: function (act) {
      if (act === 'fire') { this.fire = true; this.firePressed = true; }
      else if (act === 'jump') this.jump = true;
      else if (act === 'enter') { this.action = true; if (this.onAction) this.onAction(); }
      setTimeout(function () { if (act === 'fire') C.Input.fire = false; }, 180);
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
      if (inCar) {
        this.throttle = z;
        this.steer = x;
      }
      return this;
    },

    consumeFire: function () {
      var f = this.firePressed;
      this.firePressed = false;
      return f;
    }
  };

  C.Input = Input;
})();
