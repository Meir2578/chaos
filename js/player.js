/* CHAOS - player.js : personnage, armes, balles */
(function (C) {
  'use strict';
  var U = C.util, Fx = C.Fx;

  var WEAPONS = C.WEAPONS = [
    { id: 'fist', name: 'POING', cd: 0.30, dmg: 40, melee: true, range: 30 },
    { id: 'pistol', name: 'PISTOLET', cd: 0.17, dmg: 26, bullet: true, speed: 1500, ammo: 'inf' },
    { id: 'rocket', name: 'ROQUETTES', cd: 0.95, dmg: 0, rocket: true, speed: 620 }
  ];

  var Player = C.Player = {
    create: function (S, x, y) {
      return {
        x: x, y: y, vx: 0, vy: 0, r: 10,
        angle: -Math.PI / 2,
        hp: 100, maxHp: 100,
        inCar: null, car: null,
        weapon: 0,
        ammo: { rocket: 8 },
        cd: 0, punchAnim: 0, recoil: 0,
        hurtT: 0, sinceHurt: 99, dead: false, deadT: 0,
        walk: 0, run: false, stun: 0,
        skin: '#e0b48c', shirt: '#e8e4da', pants: '#2c3442',
        muzzle: 0
      };
    },

    enterCar: function (S, car) {
      var p = S.player;
      if (!car || car.dead || p.inCar) return false;
      if (car.driver === 'ped') {
        var spot = C.Peds.findSidewalk(S.world);
        if (spot) { var ped = C.Peds.create(S, car.x + U.rand(-30, 30), car.y + U.rand(-30, 30)); ped.panic = 3; }
      }
      car.driver = 'player';
      car.ai = null;
      car.throttle = 0; car.steer = 0;
      p.inCar = car; p.car = car;
      p.x = car.x; p.y = car.y;
      if (car.cop && S.addHeat) { S.addHeat(1.6); }
      if (S.audio) S.audio.door(car.x, car.y);
      if (S.onChaos) S.onChaos(25, car.x, car.y, 'VOL');
      return true;
    },

    exitCar: function (S) {
      var p = S.player, car = p.inCar;
      if (!car) return;
      var side = Math.cos(car.angle + Math.PI / 2) * (car.h * 0.5 + 14);
      var sx = Math.sin(car.angle + Math.PI / 2) * (car.h * 0.5 + 14);
      p.x = car.x - side; p.y = car.y - sx;
      p.vx = car.vx * 0.4; p.vy = car.vy * 0.4;
      p.inCar = null; p.car = null;
      car.driver = null;
      car.throttle = 0; car.steer = 0;
      if (!car.dead && Math.hypot(car.vx, car.vy) < 40) {
        car.ai = { axis: Math.abs(Math.cos(car.angle)) > 0.5 ? 'h' : 'v', dir: Math.cos(car.angle) >= 0 ? 1 : -1, cruise: 150 };
      }
      C.World.resolveCircle(S.world, p);
      if (S.audio) S.audio.door(p.x, p.y);
    },

    ejectFromCar: function (S, car) {
      var p = S.player;
      if (!p || p.inCar !== car) return;
      p.inCar = null; p.car = null;
      car.driver = null;
      var a = Math.random() * U.TAU;
      p.x = car.x + Math.cos(a) * 30;
      p.y = car.y + Math.sin(a) * 30;
      p.vx = Math.cos(a) * 420; p.vy = Math.sin(a) * 420;
      p.stun = 0.8;
      Player.hurt(S, 45, car.x, car.y);
    },

    hurt: function (S, dmg, fx, fy) {
      var p = S.player;
      if (!p || p.dead) return;
      p.hp -= dmg;
      p.hurtT = 0.22;
      p.sinceHurt = 0;
      Fx.addShake(Math.min(9, dmg * 0.22));
      if (fx !== undefined) Fx.blood(p.x, p.y, 5, Math.atan2(p.y - fy, p.x - fx));
      if (S.audio) S.audio.hurt(dmg);
      if (p.hp <= 0) Player.die(S);
    },

    die: function (S) {
      var p = S.player;
      if (p.dead) return;
      p.dead = true; p.deadT = 0;
      p.hp = 0;
      if (p.inCar) { p.inCar.driver = null; p.inCar = null; p.car = null; }
      Fx.blood(p.x, p.y, 24);
      Fx.decal(p.x, p.y, 20, 0.5, '#4a0d0d');
      Fx.addShake(14);
      if (S.audio) S.audio.death();
      if (S.onPlayerDeath) S.onPlayerDeath();
    },

    knock: function (S, t) { S.player.stun = Math.max(S.player.stun, t); },

    update: function (S, dt) {
      var p = S.player, inp = S.input;
      if (p.dead) { p.deadT += dt; return; }
      p.sinceHurt += dt;
      if (p.hurtT > 0) p.hurtT -= dt;
      if (p.stun > 0) p.stun -= dt;
      if (p.cd > 0) p.cd -= dt;
      if (p.punchAnim > 0) p.punchAnim -= dt;
      if (p.muzzle > 0) p.muzzle -= dt;

      // régénération lente
      if (p.sinceHurt > 7 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 5 * dt);

      if (p.inCar) {
        var car = p.inCar;
        p.x = car.x; p.y = car.y;
        p.angle = car.angle;
        // conduite : haut = accélérer, bas = freiner / reculer, gauche-droite = braquer
        car.throttle = Math.abs(inp.moveY) < 0.15 ? 0 : -U.clamp(inp.moveY, -1, 1);
        car.steer = U.clamp(inp.moveX, -1, 1);
        if (inp.usePressed) Player.exitCar(S);
        return;
      }

      // --- déplacement à pied ---
      var mx = inp.moveX, my = inp.moveY;
      var mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
      var run = inp.sprint || (inp.stick && inp.stick.active && mag > 0.8);
      p.run = run && mag > 0.15;
      var base = p.run ? 265 : 148;
      if (p.stun > 0) base *= 0.35;
      if (mag > 0.08) {
        p.vx = U.lerp(p.vx, mx * base, Math.min(1, dt * 14));
        p.vy = U.lerp(p.vy, my * base, Math.min(1, dt * 14));
      } else {
        p.vx *= Math.pow(0.0005, dt);
        p.vy *= Math.pow(0.0005, dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.walk += Math.hypot(p.vx, p.vy) * dt * 0.08;

      C.World.resolveCircle(S.world, p);
      Player.collideProps(S, dt);

      // --- visée ---
      var aim = inp.aimWorld;
      if (aim) {
        p.angle = Math.atan2(aim.y - p.y, aim.x - p.x);
      } else {
        var tgt = Player.autoTarget(S);
        if (tgt && mag < 0.2) p.angle = U.angleLerp(p.angle, Math.atan2(tgt.y - p.y, tgt.x - p.x), dt * 12);
        else if (mag > 0.1) p.angle = U.angleLerp(p.angle, Math.atan2(my, mx), dt * 14);
      }

      // --- attaque ---
      var w = WEAPONS[p.weapon];
      if (w.id === 'rocket' && !S.unlockedRocket) {
        // arme verrouillée : on repasse au pistolet
        p.weapon = 1; w = WEAPONS[1];
      }
      var wantFire = inp.fire || inp.fireQueued;
      if (wantFire && p.cd <= 0 && p.stun <= 0) {
        if (w.melee) {
          if (inp.firePressed || inp.fireQueued) Player.melee(S);
        } else if (w.bullet) {
          Player.shoot(S, w);
        } else if (w.rocket) {
          if (p.ammo.rocket > 0) Player.rocket(S, w);
          else if (S.audio) S.audio.empty(p.x, p.y);
        }
      }
      if (inp.usePressed) Player.tryEnterCar(S);
      if (inp.switchPressed) Player.cycleWeapon(S);
    },

    collideProps: function (S, dt) {
      var p = S.player;
      var list = C.World.propsNear(S.world, p.x - 26, p.y - 26, 52, 52);
      for (var i = 0; i < list.length; i++) {
        var pr = list[i];
        if (pr.dead) continue;
        var h = U.circleRect(p.x, p.y, p.r, pr.x - pr.w / 2, pr.y - pr.h / 2, pr.w, pr.h);
        if (!h) continue;
        if (pr.solid) {
          p.x += h.x; p.y += h.y;
          var sp = Math.hypot(p.vx, p.vy);
          if (sp > 200 && (pr.type === 'barrel' || pr.type === 'crate')) {
            C.Damage.prop(S, pr, sp * 0.12, 'bump');
          }
        } else {
          // objet léger : on le bouscule
          p.x += h.x * 0.55; p.y += h.y * 0.55;
          var spd = Math.hypot(p.vx, p.vy);
          if (spd > 90) C.Damage.prop(S, pr, spd * 0.09, 'bump');
        }
      }
    },

    tryEnterCar: function (S) {
      var p = S.player;
      var car = C.Cars.nearest(S, p.x, p.y, 74);
      if (car) Player.enterCar(S, car);
    },

    cycleWeapon: function (S) {
      var p = S.player;
      var next = p.weapon;
      for (var i = 0; i < 3; i++) {
        next = (next + 1) % WEAPONS.length;
        if (next === 2 && !S.unlockedRocket) continue;
        break;
      }
      p.weapon = next;
      if (S.audio) S.audio.click();
      if (S.ui) S.ui.toast(WEAPONS[next].name);
    },

    setWeapon: function (S, i) {
      var p = S.player;
      if (i === 2 && !S.unlockedRocket) {
        if (S.ui) S.ui.toast('ROQUETTES : détruis 3 voitures');
        return;
      }
      if (i >= 0 && i < WEAPONS.length) {
        p.weapon = i;
        if (S.audio) S.audio.click();
        if (S.ui) S.ui.toast(WEAPONS[i].name);
      }
    },

    melee: function (S) {
      var p = S.player;
      p.cd = WEAPONS[0].cd;
      p.punchAnim = 0.18;
      var ax = Math.cos(p.angle), ay = Math.sin(p.angle);
      var hx = p.x + ax * 20, hy = p.y + ay * 20;
      if (S.audio) S.audio.punch(hx, hy);
      Fx.ring(hx, hy, 26, 0.22, 'rgba(255,255,255,');
      var hitSomething = false;
      // piétons
      for (var i = 0; i < S.peds.length; i++) {
        var pd = S.peds[i];
        if (pd.dead) continue;
        if (U.dist2(hx, hy, pd.x, pd.y) < 34 * 34) {
          pd.hp -= WEAPONS[0].dmg;
          pd.hurtT = 0.15;
          pd.panic = 3; pd.panicFrom = { x: p.x, y: p.y };
          var n = U.norm(pd.x - p.x, pd.y - p.y);
          pd.vx += n.x * 260; pd.vy += n.y * 260;
          hitSomething = true;
          if (pd.hp <= 0) C.Peds.kill(S, pd, p.x, p.y, 340);
        }
      }
      // voitures
      var car = C.Cars.nearest(S, hx, hy, 46);
      if (car) { C.Cars.damage(S, car, 14, 'punch'); hitSomething = true; }
      // props
      var list = C.World.propsNear(S.world, hx - 30, hy - 30, 60, 60);
      for (var k = 0; k < list.length; k++) {
        var pr = list[k];
        if (pr.dead) continue;
        if (U.dist2(hx, hy, pr.x, pr.y) < (30 + pr.r) * (30 + pr.r)) {
          C.Damage.prop(S, pr, WEAPONS[0].dmg, 'punch');
          hitSomething = true;
        }
      }
      if (hitSomething) Fx.addShake(1.6);
    },

    shoot: function (S, w) {
      var p = S.player;
      p.cd = w.cd;
      p.muzzle = 0.06;
      p.recoil = 1;
      var ang = p.angle + U.rand(-0.03, 0.03);
      var mx = p.x + Math.cos(ang) * 18, my = p.y + Math.sin(ang) * 18;
      C.Bullets.spawn(S, mx, my, ang, { speed: w.speed, dmg: w.dmg, owner: 'player', life: 0.55, color: '#ffe08a' });
      Fx.sparks(mx, my, 3, '#ffd98a', 130);
      if (S.audio) S.audio.shot(mx, my, 1);
      Fx.addShake(1.1);
      if (S.addHeat) S.addHeat(0.05);
    },

    rocket: function (S, w) {
      var p = S.player;
      p.cd = w.cd;
      p.muzzle = 0.1;
      p.ammo.rocket--;
      var ang = p.angle;
      var mx = p.x + Math.cos(ang) * 24, my = p.y + Math.sin(ang) * 24;
      C.Bullets.spawn(S, mx, my, ang, { speed: w.speed, dmg: 0, owner: 'player', life: 2.2, rocket: true, color: '#ffb347' });
      Fx.sparks(mx, my, 6, '#ffb347', 200);
      if (S.audio) S.audio.rocket(mx, my);
      Fx.addShake(2.4);
      if (S.addHeat) S.addHeat(0.25);
    },

    autoTarget: function (S) {
      var p = S.player, best = null, bd = 380 * 380;
      for (var i = 0; i < S.peds.length; i++) {
        var pd = S.peds[i];
        if (pd.dead) continue;
        var d = U.dist2(p.x, p.y, pd.x, pd.y);
        if (d < bd) { bd = d; best = pd; }
      }
      if (best) return best;
      var car = C.Cars.nearest(S, p.x, p.y, 340);
      return car;
    },

    draw: function (ctx, p, S) {
      if (p.inCar || p.dead) {
        if (p.dead) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = p.shirt;
          ctx.beginPath(); ctx.ellipse(0, 0, 13, 7, 0, 0, U.TAU); ctx.fill();
          ctx.fillStyle = p.skin;
          ctx.beginPath(); ctx.arc(11, 0, 4.5, 0, U.TAU); ctx.fill();
          ctx.restore();
        }
        return;
      }
      var w = WEAPONS[p.weapon];
      ctx.save();
      ctx.translate(p.x, p.y);
      // ombre
      ctx.fillStyle = 'rgba(0,0,0,.32)';
      ctx.beginPath(); ctx.ellipse(2, 4, 11, 8, 0, 0, U.TAU); ctx.fill();
      ctx.rotate(p.angle);
      // jambes
      var step = Math.sin(p.walk * 7) * (p.run ? 4.5 : 3);
      ctx.fillStyle = p.pants;
      ctx.fillRect(-3 + step * 0.5, -7, 7, 5);
      ctx.fillRect(-3 - step * 0.5, 2, 7, 5);
      // corps
      ctx.fillStyle = p.shirt;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // bras + arme
      var punch = p.punchAnim > 0 ? (1 - p.punchAnim / 0.18) : 0;
      var reach = 6 + punch * 12;
      ctx.fillStyle = p.skin;
      if (w.id === 'fist') {
        ctx.beginPath(); ctx.arc(reach + 4, -4, 3.4, 0, U.TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(reach + 2, 5, 3, 0, U.TAU); ctx.fill();
      } else if (w.id === 'pistol') {
        ctx.fillRect(reach, -2.5, 11, 4);
        ctx.fillStyle = '#22262c';
        ctx.fillRect(reach + 8, -1.6, 9, 3);
        ctx.fillStyle = p.skin;
        ctx.beginPath(); ctx.arc(reach + 2, 4, 3, 0, U.TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#2f3a34';
        ctx.fillRect(reach - 4, -4, 26, 7);
        ctx.fillStyle = '#4a5a50';
        ctx.fillRect(reach + 18, -5, 5, 9);
        ctx.fillStyle = p.skin;
        ctx.beginPath(); ctx.arc(reach + 2, 6, 3, 0, U.TAU); ctx.fill();
      }
      // tête
      ctx.fillStyle = p.skin;
      ctx.beginPath(); ctx.arc(2, 0, 6, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.arc(-1, 0, 5, -1.4, 1.4); ctx.fill();
      // flash de tir
      if (p.muzzle > 0) {
        ctx.fillStyle = 'rgba(255,230,150,' + (p.muzzle * 10) + ')';
        ctx.beginPath(); ctx.arc(reach + 22, 0, 9, 0, U.TAU); ctx.fill();
      }
      if (p.hurtT > 0) {
        ctx.globalAlpha = p.hurtT * 3;
        ctx.fillStyle = '#ff5a4a';
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, U.TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  };

  /* ---------- balles et roquettes ---------- */
  var Bullets = C.Bullets = {
    spawn: function (S, x, y, ang, o) {
      S.bullets.push({
        x: x, y: y,
        vx: Math.cos(ang) * o.speed,
        vy: Math.sin(ang) * o.speed,
        dmg: o.dmg || 10, owner: o.owner || 'player',
        life: o.life || 0.6, rocket: !!o.rocket,
        color: o.color || '#ffe08a', ang: ang
      });
    },

    update: function (S, dt) {
      for (var i = S.bullets.length - 1; i >= 0; i--) {
        var b = S.bullets[i];
        b.life -= dt;
        if (b.life <= 0) { S.bullets.splice(i, 1); continue; }
        // sous-pas pour éviter de traverser les murs
        var steps = b.rocket ? 2 : 3;
        var dead = false;
        for (var s = 0; s < steps && !dead; s++) {
          b.x += b.vx * dt / steps;
          b.y += b.vy * dt / steps;
          dead = Bullets.hit(S, b);
        }
        if (dead) S.bullets.splice(i, 1);
      }
    },

    hit: function (S, b) {
      // bâtiments
      var list = C.World.buildingsNear(S.world, b.x - 2, b.y - 2, 4, 4);
      for (var i = 0; i < list.length; i++) {
        var bl = list[i];
        if (U.pointInRect(b.x, b.y, bl.x, bl.y, bl.w, bl.h)) {
          if (b.rocket) Fx.explode(S, b.x, b.y, { radius: 145, power: 1.2 });
          else { Fx.sparks(b.x, b.y, 4, '#cfd6e0', 130); Fx.decal(b.x, b.y, 4, 0.25, '#2a2a2c'); if (S.audio) S.audio.ricochet(b.x, b.y); }
          return true;
        }
      }
      // props
      var plist = C.World.propsNear(S.world, b.x - 6, b.y - 6, 12, 12);
      for (var k = 0; k < plist.length; k++) {
        var p = plist[k];
        if (p.dead) continue;
        if (U.dist2(b.x, b.y, p.x, p.y) < (p.r + 3) * (p.r + 3)) {
          if (b.rocket) { Fx.explode(S, b.x, b.y, { radius: 150, power: 1.25 }); return true; }
          C.Damage.prop(S, p, b.dmg, 'bullet');
          Fx.sparks(b.x, b.y, 3, '#ffd98a', 120);
          return true;
        }
      }
      // voitures
      for (var c = 0; c < S.cars.length; c++) {
        var car = S.cars[c];
        if (car.dead) continue;
        if (U.dist2(b.x, b.y, car.x, car.y) < (car.r + 2) * (car.r + 2)) {
          if (b.rocket) { Fx.explode(S, b.x, b.y, { radius: 160, power: 1.35 }); return true; }
          C.Cars.damage(S, car, b.dmg, 'bullet');
          Fx.sparks(b.x, b.y, 3, '#ffd98a', 140);
          return true;
        }
      }
      // piétons
      for (var p2 = 0; p2 < S.peds.length; p2++) {
        var pd = S.peds[p2];
        if (pd.dead) continue;
        if (U.dist2(b.x, b.y, pd.x, pd.y) < (pd.r + 3) * (pd.r + 3)) {
          if (b.rocket) { Fx.explode(S, b.x, b.y, { radius: 150, power: 1.25 }); return true; }
          if (b.owner === 'cop') {
            C.Player.hurt(S, b.dmg, b.x, b.y);
          } else {
            pd.hp -= b.dmg;
            pd.hurtT = 0.15;
            pd.panic = 3; pd.panicFrom = { x: b.x, y: b.y };
            Fx.blood(b.x, b.y, 4, b.ang);
            if (pd.hp <= 0) C.Peds.kill(S, pd, b.x, b.y, 200);
            if (S.addHeat) S.addHeat(0.35);
          }
          return true;
        }
      }
      // joueur
      if (b.owner === 'cop' && S.player && !S.player.dead && !S.player.inCar) {
        var pp = S.player;
        if (U.dist2(b.x, b.y, pp.x, pp.y) < (pp.r + 3) * (pp.r + 3)) {
          C.Player.hurt(S, b.dmg, b.x, b.y);
          return true;
        }
      }
      if (b.owner === 'cop' && S.player && S.player.inCar) {
        var cc = S.player.inCar;
        if (U.dist2(b.x, b.y, cc.x, cc.y) < (cc.r + 2) * (cc.r + 2)) {
          C.Cars.damage(S, cc, b.dmg * 0.8, 'bullet');
          return true;
        }
      }
      return false;
    },

    draw: function (ctx, S) {
      for (var i = 0; i < S.bullets.length; i++) {
        var b = S.bullets[i];
        if (b.rocket) {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.ang);
          ctx.fillStyle = '#d9d3c4';
          ctx.fillRect(-8, -3, 16, 6);
          ctx.fillStyle = 'rgba(255,150,60,.9)';
          ctx.beginPath(); ctx.arc(-10, 0, 4, 0, U.TAU); ctx.fill();
          ctx.restore();
        } else {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012);
          ctx.stroke();
        }
      }
    }
  };
})(window.Chaos);
