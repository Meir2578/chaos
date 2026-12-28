// CHAOS 3D - véhicules : vol, conduite, dégâts, explosions
window.C = window.C || {};
(function () {
  'use strict';

  var TYPES = {
    sedan: { len: 4.3, wid: 1.85, h: 0.8, vmax: 27, accel: 11, grip: 2.4, hp: 100 },
    sport: { len: 4.1, wid: 1.95, h: 0.68, vmax: 36, accel: 16, grip: 2.9, hp: 80 },
    van: { len: 5.3, wid: 2.1, h: 1.35, vmax: 21, accel: 8, grip: 2.0, hp: 140 },
    police: { len: 4.5, wid: 1.9, h: 0.85, vmax: 30, accel: 13, grip: 2.6, hp: 120 }
  };

  var COLORS = [0xd94f3d, 0x3d6fd9, 0xe8c341, 0x39a86a, 0xdedede, 0x2b2f38, 0x8f4fd9, 0xe07a2c, 0x4fb8c9];

  // --- fabrication des geometries : une seule maille par partie, pour rester leger ---
  function mergeGeos(list) {
    var pos = [], nor = [], uv = [], idx = [], off = 0;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (var k = 0; k < p.count; k++) {
        pos.push(p.getX(k), p.getY(k), p.getZ(k));
        nor.push(n.getX(k), n.getY(k), n.getZ(k));
        if (u) uv.push(u.getX(k), u.getY(k));
      }
      if (g.index) { for (var j = 0; j < g.index.count; j++) idx.push(g.index.getX(j) + off); }
      else { for (var j2 = 0; j2 < p.count; j2++) idx.push(j2 + off); }
      off += p.count;
      g.dispose();
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setIndex(idx);
    out.computeBoundingSphere();
    return out;
  }

  // resserre le haut d'une boite : donne une silhouette au lieu d'un cube
  function taperTop(geo, fx, fz) {
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) { p.setX(i, p.getX(i) * fx); p.setZ(i, p.getZ(i) * fz); }
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  var FLOOR_Y = 0.36;

  function carGeometry(t, type) {
    var h = t.h, wid = t.wid, len = t.len;
    var bodyH = h * (type === 'sport' ? 0.52 : (type === 'van' ? 0.74 : 0.64));
    var parts = [];

    // caisse : legerement resserree vers le haut, sinon ca reste un pave
    var chassis = new THREE.BoxGeometry(wid, bodyH, len);
    taperTop(chassis, type === 'van' ? 0.99 : 0.95, 1);
    chassis.translate(0, FLOOR_Y + bodyH / 2, 0);
    parts.push(chassis);

    if (type === 'van') {
      // camionnette : cabine basse devant, gros volume derriere, toit arrondi
      var cargo = new THREE.BoxGeometry(wid * 0.99, h * 0.95, len * 0.68);
      taperTop(cargo, 0.92, 0.97);
      cargo.translate(0, FLOOR_Y + bodyH + h * 0.42, -len * 0.13);
      parts.push(cargo);
      var cab = new THREE.BoxGeometry(wid * 0.96, h * 0.30, len * 0.22);
      taperTop(cab, 0.88, 0.80);
      cab.translate(0, FLOOR_Y + bodyH + h * 0.12, len * 0.34);
      parts.push(cab);
      // bas de caisse plus haut devant (marchepied)
      var sill = new THREE.BoxGeometry(wid * 1.02, 0.14, len * 0.86);
      sill.translate(0, FLOOR_Y + 0.05, -len * 0.02);
      parts.push(sill);
      // bandeau de vitres laterales du volume (sombre, des deux cotes)
      for (var vside = -1; vside <= 1; vside += 2) {
        var swin = new THREE.BoxGeometry(0.04, h * 0.20, len * 0.30);
        swin.translate(vside * wid * 0.495, FLOOR_Y + bodyH + h * 0.52, -len * 0.02);
        parts.push(swin);
      }
      // nervure de porte arriere, pour ne pas avoir un cube nu
      var doorGap = new THREE.BoxGeometry(0.05, h * 0.80, 0.03);
      doorGap.translate(0, FLOOR_Y + bodyH + h * 0.30, -len * 0.47);
      parts.push(doorGap);
    } else if (type === 'sport') {
      // sportive : capot long et bas, poupe relevee, becquet
      var hoodS = new THREE.BoxGeometry(wid * 0.96, h * 0.22, len * 0.42);
      taperTop(hoodS, 0.94, 0.86);
      hoodS.translate(0, FLOOR_Y + bodyH * 0.96, len * 0.27);
      parts.push(hoodS);
      var deck = new THREE.BoxGeometry(wid * 0.96, h * 0.26, len * 0.30);
      taperTop(deck, 0.92, 0.88);
      deck.translate(0, FLOOR_Y + bodyH * 1.0, -len * 0.33);
      parts.push(deck);
      var wing = new THREE.BoxGeometry(wid * 0.88, 0.05, 0.20);
      wing.translate(0, FLOOR_Y + bodyH + h * 0.26, -len * 0.44);
      parts.push(wing);
      for (var sw = -1; sw <= 1; sw += 2) {
        var sup = new THREE.BoxGeometry(0.05, h * 0.24, 0.10);
        sup.translate(sw * wid * 0.30, FLOOR_Y + bodyH + h * 0.12, -len * 0.44);
        parts.push(sup);
      }
      // bas de caisse (jupe)
      var skirt = new THREE.BoxGeometry(wid * 1.01, 0.12, len * 0.72);
      skirt.translate(0, FLOOR_Y + 0.02, 0);
      parts.push(skirt);
    } else {
      // berline / police : capot, malle, toit
      var hood = new THREE.BoxGeometry(wid * 0.97, h * 0.28, len * 0.32);
      taperTop(hood, 0.95, 0.90);
      hood.translate(0, FLOOR_Y + bodyH * 0.94, len * 0.32);
      parts.push(hood);
      var trunk = new THREE.BoxGeometry(wid * 0.97, h * 0.32, len * 0.22);
      taperTop(trunk, 0.95, 0.94);
      trunk.translate(0, FLOOR_Y + bodyH * 0.98, -len * 0.38);
      parts.push(trunk);
    }

    var roof = new THREE.BoxGeometry(wid * 0.80, h * 0.13, len * (type === 'van' ? 0.26 : 0.34));
    taperTop(roof, 0.94, 0.92);
    roof.translate(0, FLOOR_Y + bodyH + h * (type === 'van' ? 0.62 : 0.45), -len * 0.05);
    parts.push(roof);

    var fb = new THREE.BoxGeometry(wid * 1.01, 0.19, 0.22);
    fb.translate(0, FLOOR_Y + 0.14, len / 2 - 0.01);
    parts.push(fb);
    var rb = new THREE.BoxGeometry(wid * 1.01, 0.19, 0.22);
    rb.translate(0, FLOOR_Y + 0.14, -len / 2 + 0.01);
    parts.push(rb);
    return mergeGeos(parts);
  }

  function glassGeometry(t, type) {
    var h = t.h, wid = t.wid, len = t.len;
    var bodyH = h * (type === 'sport' ? 0.52 : (type === 'van' ? 0.74 : 0.64));
    if (type === 'van') {
      // pare-brise quasi vertical a l'avant + vitres laterales du volume
      var w = new THREE.BoxGeometry(wid * 0.88, h * 0.34, len * 0.16);
      taperTop(w, 0.94, 0.86);
      w.translate(0, FLOOR_Y + bodyH + h * 0.22, len * 0.33);
      return w;
    }
    var gh = h * (type === 'sport' ? 0.40 : 0.50);
    var gl = len * (type === 'sport' ? 0.40 : 0.44);
    var g = new THREE.BoxGeometry(wid * (type === 'sport' ? 0.86 : 0.90), gh, gl);
    taperTop(g, type === 'sport' ? 0.80 : 0.88, type === 'sport' ? 0.74 : 0.86);
    g.translate(0, FLOOR_Y + bodyH + gh * 0.46, type === 'sport' ? -len * 0.10 : -len * 0.05);
    return g;
  }

  var GLASS_MAT = null, HEAD_MAT = null, TAIL_MAT = null, WHEEL_MAT = null;
  var GLASS_TINT = { sedan: 0x243040, sport: 0x121a24, van: 0x2e3d4c, police: 0x1c2836 };
  var glassMats = {};

  function glassMat(type) {
    var key = GLASS_TINT[type] === undefined ? 'sedan' : type;
    if (!glassMats[key]) {
      glassMats[key] = new THREE.MeshStandardMaterial({
        color: GLASS_TINT[key], roughness: type === 'van' ? 0.26 : 0.16, metalness: 0.45, envMapIntensity: 1.4
      });
    }
    return glassMats[key];
  }

  // rayon de roue par type : la sportive chausse plus large et plus bas
  var WHEEL_R = { sedan: 0.42, police: 0.42, sport: 0.45, van: 0.47 };

  function makeMesh(type, color, police) {
    var t = TYPES[type] || TYPES.sedan;
    if (!GLASS_MAT) {
      GLASS_MAT = glassMat('sedan');
      HEAD_MAT = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
      TAIL_MAT = new THREE.MeshBasicMaterial({ color: 0xc02a1e });
      WHEEL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.35 });
    }
    var g = new THREE.Group();
    var body = new THREE.Mesh(carGeometry(t, type), C.Render.carMaterial(color));
    g.add(body);

    var glass = new THREE.Mesh(glassGeometry(t, type), glassMat(type));
    g.add(glass);

    var shq = C.Render.shadowQuad(t.wid * 1.55, t.len * 1.15);
    shq.position.y = 0.014;
    g.add(shq);

    // roue : pneu sombre + jante plus claire, une seule maille (couleurs par sommet)
    var wr = WHEEL_R[type] || 0.42, ww = type === 'van' ? 0.34 : 0.30;
    var tyre = new THREE.CylinderGeometry(wr, wr, ww, 12);
    var hubc = new THREE.CylinderGeometry(wr * 0.5, wr * 0.5, ww + 0.02, 8);
    var nTyre = tyre.attributes.position.count, nHub = hubc.attributes.position.count;
    var wheelGeo = mergeGeos([tyre, hubc]);
    var wcols = [];
    for (var wi = 0; wi < nTyre; wi++) wcols.push(0.055, 0.058, 0.065);
    for (var wj = 0; wj < nHub; wj++) wcols.push(0.52, 0.54, 0.58);
    wheelGeo.setAttribute('color', new THREE.Float32BufferAttribute(wcols, 3));
    var wheels = [];
    var zs = [t.len * 0.31, -t.len * 0.31];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        var w = new THREE.Mesh(wheelGeo, WHEEL_MAT);
        w.rotation.z = Math.PI / 2;
        w.position.set((j === 0 ? -1 : 1) * (t.wid / 2 - 0.03), wr, zs[i]);
        g.add(w);
        wheels.push(w);
      }
    }

    // phares / feux : une seule maille par paire
    var heads = [], tails = [];
    var bodyH = t.h * (type === 'sport' ? 0.52 : (type === 'van' ? 0.74 : 0.64));
    var hy = FLOOR_Y + bodyH * 0.62;
    var hx = Math.max(0.36, t.wid / 2 - 0.42);
    for (var s = -1; s <= 1; s += 2) {
      var hl = new THREE.BoxGeometry(0.46, 0.20, 0.10);
      hl.translate(s * hx, hy, t.len / 2 + 0.01);
      heads.push(hl);
      var tl = new THREE.BoxGeometry(0.44, 0.18, 0.10);
      tl.translate(s * hx, hy, -t.len / 2 - 0.01);
      tails.push(tl);
    }
    g.add(new THREE.Mesh(mergeGeos(heads), HEAD_MAT));
    g.add(new THREE.Mesh(mergeGeos(tails), TAIL_MAT));

    if (police) {
      var bar = C.box(1.1, 0.22, 0.34, 0x22262e);
      bar.position.set(0, FLOOR_Y + t.h * 0.64 + t.h * 0.5 + 0.2, -t.len * 0.05);
      g.add(bar);
      var red = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
      red.position.set(-0.32, FLOOR_Y + t.h * 0.64 + t.h * 0.5 + 0.32, -t.len * 0.05);
      g.add(red);
      var blue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: 0x2a6bff }));
      blue.position.set(0.32, FLOOR_Y + t.h * 0.64 + t.h * 0.5 + 0.32, -t.len * 0.05);
      g.add(blue);
      g.userData.lights = [red, blue];
    }

    var beam = C.Render.headBeam(t.len, t.wid);
    g.add(beam);
    g.userData.beam = beam;
    return { group: g, wheels: wheels, spec: t };
  }

  var Cars = {
    list: [],
    scene: null,

    init: function (scene) {
      this.scene = scene;
      this.list = [];
      return this;
    },

    spawn: function (x, z, heading, type, color, police) {
      type = type || 'sedan';
      var m = makeMesh(type, color === undefined ? C.choice(COLORS) : color, police);
      var car = {
        id: this.list.length,
        type: type,
        spec: m.spec,
        mesh: m.group,
        wheels: m.wheels,
        x: x, z: z, heading: heading || 0,
        speed: 0, steer: 0,
        hp: m.spec.hp, maxHp: m.spec.hp,
        driver: false, wrecked: false, burning: 0,
        police: !!police,
        wheelSpin: 0
      };
      car.mesh.position.set(x, 0.02, z);
      car.mesh.rotation.y = car.heading;
      this.scene.add(car.mesh);
      this.list.push(car);
      return car;
    },

    // gare quelques voitures le long des trottoirs
    populate: function (city, n) {
      var rng = C.makeRng(4242);
      var tries = 0, placed = 0;
      while (placed < n && tries < n * 12) {
        tries++;
        var p = city.randomRoadPoint(rng);
        var side = rng() < 0.5 ? 1 : -1;
        var alongZ = p.axis === 'z';
        var x = p.x, z = p.z;
        if (alongZ) x += side * (C.City.ROAD / 2 - 1.9);
        else z += side * (C.City.ROAD / 2 - 1.9);
        if (city.blocked(x, z, 2.4)) continue;
        var tooClose = false;
        for (var i = 0; i < this.list.length; i++) {
          if (C.dist2(x, z, this.list[i].x, this.list[i].z) < 90) { tooClose = true; break; }
        }
        if (tooClose) continue;
        var heading = alongZ ? 0 : Math.PI / 2;
        this.spawn(x, z, heading + (rng() < 0.5 ? Math.PI : 0), C.choice(['sedan', 'sedan', 'sport', 'van']));
        placed++;
      }
      return placed;
    },

    nearest: function (x, z, maxDist) {
      var best = null, bd = maxDist * maxDist;
      for (var i = 0; i < this.list.length; i++) {
        var c = this.list[i];
        if (c.wrecked) continue;
        var d = C.dist2(x, z, c.x, c.z);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    },

    damage: function (car, amount, silent) {
      if (car.wrecked) return;
      car.hp -= amount;
      if (car.hp <= 0) {
        car.hp = 0;
        this.explode(car);
      } else if (!silent && amount > 6) {
        C.FX.burst(new THREE.Vector3(car.x, 0.9, car.z), 0x9aa0ad, 6, 0.6, 4, 0.8, 0.5);
      }
    },

    explode: function (car) {
      if (car.wrecked) return;
      car.wrecked = true;
      car.burning = 8;
      car.speed = 0;
      var pos = new THREE.Vector3(car.x, 1.1, car.z);
      C.FX.explosion(pos, 1.5);
      C.FX.fire(new THREE.Vector3(car.x, 0.4, car.z), 7);
      car.mesh.traverse(function (o) {
        if (o.isMesh && o.material && o.material.color) {
          o.material = C.mat(0x22242a);
        }
      });
      if (C.Game) C.Game.onCarExploded(car);
    },

    remove: function (car) {
      var i = this.list.indexOf(car);
      if (i >= 0) this.list.splice(i, 1);
      this.scene.remove(car.mesh);
      C.dispose(car.mesh);
    },

    // rayon de collision d'une voiture
    radius: function (car) {
      var s = car.spec || { wid: 1.9, len: 4.4 };
      return Math.max(s.wid, s.len * 0.5) * 0.82;
    },

    // une voiture occupe-t-elle ce point ? (joueur a pied, sortie de vehicule)
    solidAt: function (x, z, r, skip) {
      for (var i = 0; i < this.list.length; i++) {
        var c = this.list[i];
        if (c === skip) continue;
        var rr = this.radius(c) * 0.82 + r;
        if (C.dist2(x, z, c.x, c.z) < rr * rr) return c;
      }
      return null;
    },

    // collisions voiture <-> voiture : separation, poussee, degats
    resolve: function (dt) {
      var L = this.list, i, j;
      var playerCar = C.Game ? C.Game.car : null;
      for (i = 0; i < L.length; i++) {
        var a = L[i];
        if (a.impactCd > 0) a.impactCd -= dt;
        if (a.wallCd > 0) a.wallCd -= dt;
        for (j = i + 1; j < L.length; j++) {
          var b = L[j];
          var ra = this.radius(a) + this.radius(b);
          var dx = b.x - a.x, dz = b.z - a.z;
          var d2 = dx * dx + dz * dz;
          if (d2 > ra * ra) continue;
          var d = Math.sqrt(d2) || 0.01;
          var nx = dx / d, nz = dz / d;
          var ov = ra - d;
          // masse : le van pousse plus fort qu'une sportive
          var ma = a.spec.hp + 40, mb = b.spec.hp + 40;
          var wa = mb / (ma + mb), wb = ma / (ma + mb);
          if (!a.wrecked) { a.x -= nx * ov * wa; a.z -= nz * ov * wa; }
          if (!b.wrecked) { b.x += nx * ov * wb; b.z += nz * ov * wb; }

          var other = null, pushDir = 1, impact = 0, mover = null;
          if (a === playerCar) { mover = a; other = b; pushDir = 1; impact = Math.abs(a.speed || 0); }
          else if (b === playerCar) { mover = b; other = a; pushDir = -1; impact = Math.abs(b.speed || 0); }
          else {
            impact = Math.abs((a.speed || 0) - (b.speed || 0)) * 0.5;
            other = (Math.abs(a.speed || 0) >= Math.abs(b.speed || 0)) ? b : a;
            pushDir = (other === b) ? 1 : -1;
          }

          // la voiture percutee part en glisse (et sort de la circulation)
          if (other && !other.wrecked) {
            if (other.ai === 'traffic' && C.Traffic) {
              C.Traffic.release(other);
              other.ai = null;
              other.cruise = 0;
              other.speed = 0;
            }
            var push = Math.max(impact, 2.2);
            other.kx = (other.kx || 0) + nx * pushDir * push * 0.55;
            other.kz = (other.kz || 0) + nz * pushDir * push * 0.55;
          }

          // degats + effets, une fois par impact
          if (impact > 3 && (a.impactCd || 0) <= 0 && (b.impactCd || 0) <= 0) {
            a.impactCd = 0.45; b.impactCd = 0.45;
            this.damage(a, impact * 0.55, true);
            this.damage(b, impact * 0.55, true);
            var mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
            C.FX.burst(new THREE.Vector3(mx, 0.9, mz), 0xffd27a, 7, 0.5, 5, 0.7, 0.4);
            if (mover === playerCar && C.Game) {
              C.Game.shake(Math.min(0.5, impact * 0.014));
              this.audioBump(impact);
            }
            if (mover) mover.speed *= 0.35;
          }
        }
      }
    },

    audioBump: function (impact) {
      var a = C.Game && C.Game.audio;
      if (a && a.on) { a.noise(0.22, Math.min(0.05, 0.015 + impact * 0.002), 260); a.tone(90, 0.18, 'square', 0.03, 60); }
    },

    update: function (dt, controlled, input) {
      for (var i = 0; i < this.list.length; i++) {
        var car = this.list[i];
        if (car.wrecked) {
          car.burning -= dt;
          if (car.burning <= 0 && car.burning > -100) {
            // l'épave reste, mais ne brûle plus
            car.burning = -999;
          }
          continue;
        }

        if (car === controlled) {
          // --- conduite joueur ---
          var spec = car.spec;
          var throttle = input.throttle || 0;      // -1..1
          var steer = input.steer || 0;            // -1..1
          var braking = input.brake;

          if (braking) {
            car.speed -= Math.sign(car.speed) * 26 * dt;
            if (Math.abs(car.speed) < 0.6) car.speed = 0;
          } else if (throttle !== 0) {
            car.speed += throttle * spec.accel * dt;
          } else {
            car.speed -= Math.sign(car.speed) * 4.2 * dt;
            if (Math.abs(car.speed) < 0.3) car.speed = 0;
          }
          car.speed = C.clamp(car.speed, -spec.vmax * 0.42, spec.vmax);

          var grip = Math.min(1, Math.abs(car.speed) / 8);
          // steer > 0 = doigt a droite : le cap doit diminuer (l'avant tourne vers la droite ecran)
          car.heading -= steer * spec.grip * dt * grip * (car.speed < 0 ? -1 : 1);

          var nx = car.x + Math.sin(car.heading) * car.speed * dt;
          var nz = car.z + Math.cos(car.heading) * car.speed * dt;
          var hit = C.City.blocked(nx, nz, 1.7);
          if (hit) {
            var impact = Math.abs(car.speed);
            this.damage(car, impact * 1.6);
            C.FX.burst(new THREE.Vector3(nx, 1, nz), 0xffd27a, 6, 0.5, 5, 0.7, 0.4);
            car.speed *= -0.22;
            if (C.Game) C.Game.shake(impact * 0.012);
          } else {
            car.x = nx; car.z = nz;
          }
          car.wheelSpin += car.speed * dt * 2.4;
          for (var w = 0; w < car.wheels.length; w++) car.wheels[w].rotation.x = car.wheelSpin;
        } else if (car.police && car.aiTarget) {
          // --- police : poursuite simple ---
          var tgt = car.aiTarget;
          var dx = tgt.x - car.x, dz = tgt.z - car.z;
          var want = Math.atan2(dx, dz);
          var diff = C.wrapAngle(want - car.heading);
          car.heading += C.clamp(diff, -1.8 * dt, 1.8 * dt);
          var d = Math.sqrt(dx * dx + dz * dz);
          var target = d > 16 ? car.spec.vmax : Math.max(0, d - 6) * 1.6;
          car.speed += C.clamp(target - car.speed, -18 * dt, 14 * dt);
          var px = car.x + Math.sin(car.heading) * car.speed * dt;
          var pz = car.z + Math.cos(car.heading) * car.speed * dt;
          if (C.City.blocked(px, pz, 1.7)) {
            car.heading += 1.2 * dt;
            car.speed *= 0.55;
            this.damage(car, Math.abs(car.speed) * 0.4, true);
          } else {
            car.x = px; car.z = pz;
          }
          car.wheelSpin += car.speed * dt * 2.4;
          for (var w2 = 0; w2 < car.wheels.length; w2++) car.wheels[w2].rotation.x = car.wheelSpin;
        } else if (car.kx || car.kz) {
          // voiture percutee : elle glisse puis s'arrete
          var kx = car.kx, kz = car.kz;
          var ksp = Math.sqrt(kx * kx + kz * kz);
          var mx2 = car.x + kx * dt, mz2 = car.z + kz * dt;
          if (C.City.blocked(mx2, mz2, 1.7)) {
            car.kx *= -0.32; car.kz *= -0.32;
            if ((car.wallCd || 0) <= 0) { car.wallCd = 0.4; this.damage(car, ksp * 0.7, true); }
            car.wallCd = (car.wallCd || 0) - dt;
          } else {
            car.x = mx2; car.z = mz2;
          }
          var damp = Math.max(0, 1 - 2.8 * dt);
          car.kx *= damp; car.kz *= damp;
          if (Math.abs(car.kx) < 0.15 && Math.abs(car.kz) < 0.15) { car.kx = 0; car.kz = 0; }
          if (ksp > 0.6) car.heading = C.lerp(car.heading, Math.atan2(kx, kz), Math.min(1, dt * 3));
          car.wheelSpin += ksp * dt * 1.6;
          for (var wk = 0; wk < car.wheels.length; wk++) car.wheels[wk].rotation.x = car.wheelSpin;
        }

        car.mesh.position.set(car.x, 0.02, car.z);
        car.mesh.rotation.y = car.heading;

        // gyrophare
        if (car.police && car.mesh.userData.lights) {
          var t = performance.now() / 220;
          car.mesh.userData.lights[0].material.color.setHex(Math.sin(t) > 0 ? 0xff2a2a : 0x551111);
          car.mesh.userData.lights[1].material.color.setHex(Math.sin(t) > 0 ? 0x112255 : 0x2a6bff);
        }
      }
    }
  };

  C.Cars = Cars;
})();
