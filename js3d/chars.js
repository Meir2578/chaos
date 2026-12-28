// CHAOS 3D - personnages animes (GLTF CC0 : Kayque Rotondo, Low Poly Characters)
window.C = window.C || {};
(function () {
  'use strict';

  var IDS = [
    'crowd_spectator_man_blue_tshirt',
    'crowd_spectator_woman_green_polo',
    'crowd_spectator_old_man_straw_hat',
    'crowd_spectator_old_woman_navy_blazer',
    'crowd_spectator_man_gray_jacket',
    'crowd_spectator_man_red_tshirt_shorts',
    'crowd_spectator_woman_purple_jacket',
    'crowd_spectator_man_white_polo',
    'crowd_spectator_old_woman_headscarf',
    'crowd_spectator_man_navy_suit_tie',
    'crowd_spectator_woman_pink_tshirt',
    'crowd_spectator_man_white_tshirt_beard',
    'crowd_spectator_man_red_shirt_cap'
  ];

  // noms des clips dans le pack (portugais)
  var CLIP = { idle: 'parado', walk: 'andar', run: 'correr', wave: 'acenar', sit: 'sentar' };

  var Chars = {
    ids: IDS,
    models: {},
    count: 0,
    ready: false,
    failed: 0,
    onReady: null,

    load: function (n, cb) {
      var self = this;
      var want = IDS.slice(0, Math.max(1, Math.min(IDS.length, n || IDS.length)));
      this.onReady = cb || null;
      if (typeof THREE === 'undefined' || !window.GLTFLoader) { this.failed = want.length; return; }
      var loader = new window.GLTFLoader();
      this.count = want.length;
      var left = want.length;
      var done = function () {
        left--;
        if (left <= 0) {
          self.ready = Object.keys(self.models).length > 0;
          if (self.onReady) self.onReady(self.ready);
        }
      };
      want.forEach(function (id) {
        loader.load('assets/chars/' + id + '.glb', function (gltf) {
          self.models[id] = { scene: gltf.scene, clips: gltf.animations || [] };
          done();
        }, undefined, function () {
          self.failed++;
          done();
        });
      });
    },

    // un personnage independant (squelette clone) pret a animer
    make: function (id) {
      var src = this.models[id];
      if (!src) {
        var keys = Object.keys(this.models);
        if (!keys.length) return null;
        src = this.models[keys[0]];
      }
      var root = window.SkeletonUtils.clone(src.scene);
      var mixer = new THREE.AnimationMixer(root);
      var acts = {};
      for (var i = 0; i < src.clips.length; i++) {
        var clip = src.clips[i];
        var a = mixer.clipAction(clip);
        a.loop = THREE.LoopRepeat;
        a.clampWhenFinished = false;
        acts[clip.name] = a;
      }
      root.traverse(function (o) {
        if (o.isMesh || o.isSkinnedMesh) {
          o.frustumCulled = false;
          if (o.material) {
            o.material.metalness = 0;
            o.material.roughness = 0.85;
            o.material.map && (o.material.map.magFilter = THREE.NearestFilter);
          }
        }
      });
      return { root: root, mixer: mixer, acts: acts, cur: null, curName: '' };
    },

    play: function (inst, key, fade) {
      if (!inst) return;
      var name = CLIP[key] || key;
      var a = inst.acts[name];
      if (!a || inst.curName === name) return;
      var f = fade === undefined ? 0.18 : fade;
      a.reset();
      a.setEffectiveWeight(1);
      a.fadeIn(f);
      a.play();
      if (inst.cur && inst.cur !== a) inst.cur.fadeOut(f);
      inst.cur = a;
      inst.curName = name;
    },

    // attache une arme a la main droite du personnage
    handBone: function (root) {
      var found = null;
      root.traverse(function (o) {
        if (!found && o.isBone && /mao_d/i.test(o.name)) found = o;
      });
      return found;
    }
  };

  C.Chars = Chars;
})();
