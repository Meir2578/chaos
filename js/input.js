/* CHAOS - input.js : clavier, souris, tactile */
(function (C) {
  'use strict';

  var Input = C.Input = {
    moveX: 0, moveY: 0,
    sprint: false,
    fire: false, firePressed: false, fireQueued: false,
    usePressed: false, switchPressed: false,
    pausePressed: false,
    aimWorld: null,
    mouse: { x: 0, y: 0, active: false, down: false },
    keys: {},
    touch: false,
    stick: { active: false, id: null, cx: 0, cy: 0, dx: 0, dy: 0 },
    _btn: {},

    init: function (S) {
      var self = this;
      this.S = S;
      this.touch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

      window.addEventListener('keydown', function (e) {
        if (e.repeat) { self.keys[e.code] = true; return; }
        self.keys[e.code] = true;
        if (e.code === 'Space') { self.fire = true; self.firePressed = true; self.fireQueued = true; e.preventDefault(); }
        if (e.code === 'KeyE') self.usePressed = true;
        if (e.code === 'KeyQ' || e.code === 'Tab') { self.switchPressed = true; e.preventDefault(); }
        if (e.code === 'Digit1') self.wantWeapon = 0;
        if (e.code === 'Digit2') self.wantWeapon = 1;
        if (e.code === 'Digit3') self.wantWeapon = 2;
        if (e.code === 'Escape' || e.code === 'KeyP') self.pausePressed = true;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
      });
      window.addEventListener('keyup', function (e) {
        self.keys[e.code] = false;
        if (e.code === 'Space') self.fire = false;
      });
      window.addEventListener('blur', function () {
        self.keys = {}; self.fire = false;
      });

      // souris
      var canvas = document.getElementById('game');
      canvas.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        self.mouse.x = e.clientX; self.mouse.y = e.clientY;
        self.mouse.active = true;
        self.touch = false;
      });
      canvas.addEventListener('pointerdown', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (e.button === 0) { self.fire = true; self.firePressed = true; self.fireQueued = true; self.mouse.down = true; }
        if (e.button === 2) self.usePressed = true;
        self.mouse.active = true;
      });
      window.addEventListener('pointerup', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (e.button === 0) { self.fire = false; self.mouse.down = false; }
      });
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // ---- tactile : joystick ----
      var zone = document.getElementById('stickZone');
      var base = document.getElementById('stickBase');
      var knob = document.getElementById('stickKnob');
      var R = 52;

      function stickStart(e) {
        var t = e.changedTouches ? e.changedTouches[0] : e;
        self.stick.active = true;
        self.stick.id = t.identifier === undefined ? 'mouse' : t.identifier;
        var rect = base.getBoundingClientRect();
        self.stick.cx = rect.left + rect.width / 2;
        self.stick.cy = rect.top + rect.height / 2;
        self.touch = true;
        stickMove(e);
        e.preventDefault();
      }
      function stickMove(e) {
        if (!self.stick.active) return;
        var t = null;
        if (e.changedTouches) {
          for (var i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === self.stick.id) t = e.changedTouches[i];
          }
        } else t = e;
        if (!t) return;
        var dx = t.clientX - self.stick.cx;
        var dy = t.clientY - self.stick.cy;
        var len = Math.hypot(dx, dy);
        var max = R;
        if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
        self.stick.dx = dx / max;
        self.stick.dy = dy / max;
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        e.preventDefault();
      }
      function stickEnd(e) {
        self.stick.active = false;
        self.stick.dx = 0; self.stick.dy = 0;
        knob.style.transform = 'translate(0,0)';
      }
      if (zone) {
        zone.addEventListener('touchstart', stickStart, { passive: false });
        zone.addEventListener('touchmove', stickMove, { passive: false });
        zone.addEventListener('touchend', stickEnd);
        zone.addEventListener('touchcancel', stickEnd);
        zone.addEventListener('mousedown', stickStart);
        window.addEventListener('mousemove', function (e) { if (self.stick.active && self.stick.id === 'mouse') stickMove(e); });
        window.addEventListener('mouseup', function () { if (self.stick.id === 'mouse') stickEnd(); });
      }

      // ---- tactile : boutons ----
      var btns = document.querySelectorAll('.tbtn');
      for (var i = 0; i < btns.length; i++) {
        (function (b) {
          var act = b.getAttribute('data-act');
          var down = function (e) {
            e.preventDefault();
            b.classList.add('pressed');
            self.touch = true;
            if (act === 'fire') { self.fire = true; self.firePressed = true; self.fireQueued = true; }
            if (act === 'use') self.usePressed = true;
            if (act === 'weapon') self.switchPressed = true;
          };
          var up = function (e) {
            if (e) e.preventDefault();
            b.classList.remove('pressed');
            if (act === 'fire') self.fire = false;
          };
          b.addEventListener('touchstart', down, { passive: false });
          b.addEventListener('touchend', up, { passive: false });
          b.addEventListener('touchcancel', up, { passive: false });
          b.addEventListener('mousedown', down);
          b.addEventListener('mouseup', up);
          b.addEventListener('mouseleave', up);
        })(btns[i]);
      }

      // empêche le scroll / zoom sur le canvas
      document.addEventListener('touchmove', function (e) {
        if (e.target && e.target.id === 'game') e.preventDefault();
      }, { passive: false });
      document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    },

    update: function () {
      var k = this.keys;
      var mx = 0, my = 0;
      if (k['KeyA'] || k['KeyQ'] || k['ArrowLeft']) mx -= 1;
      if (k['KeyD'] || k['ArrowRight']) mx += 1;
      if (k['KeyW'] || k['KeyZ'] || k['ArrowUp']) my -= 1;
      if (k['KeyS'] || k['ArrowDown']) my += 1;
      if (this.stick.active) {
        mx = this.stick.dx;
        my = this.stick.dy;
      }
      this.moveX = mx;
      this.moveY = my;
      this.sprint = !!(k['ShiftLeft'] || k['ShiftRight']) || Math.hypot(this.stick.dx, this.stick.dy) > 0.86;
    },

    endFrame: function () {
      this.firePressed = false;
      this.fireQueued = false;
      this.usePressed = false;
      this.switchPressed = false;
      this.pausePressed = false;
    }
  };
})(window.Chaos);
