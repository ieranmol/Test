/* AKAL Engineering — 3D facility build sequence
   Mounts a scroll-driven WebGL scene into a container.
   Depends on Three.js r128, lazy-loaded on first need.
   Usage:  AkalScene.mount({ scroller: el, canvas: el, mode: "full" | "hero" })
   Palette is read from the site's CSS custom properties in styles.css. */
(function (w, d) {
  "use strict";

  var THREE_SRC = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  var reduceMotion = w.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Lazy Three.js loader (single instance, shared across mounts) ---------- */
  var threePromise = null;
  function loadThree() {
    if (w.THREE) return Promise.resolve(w.THREE);
    if (threePromise) return threePromise;
    threePromise = new Promise(function (res, rej) {
      var s = d.createElement("script");
      s.src = THREE_SRC;
      s.async = true;
      s.setAttribute("data-akal-three", "");
      s.onload = function () { res(w.THREE); };
      s.onerror = function () { rej(new Error("three.js failed to load")); };
      d.head.appendChild(s);
    });
    return threePromise;
  }

  /* ---------- Facility model data: 14 x 9 footprint on a 1m setting-out grid ---------- */
  var ROOMS = [
    { n: "Raw Material Store", x: -5,   z: -3,    w: 4,   d: 3,   cls: 0 },
    { n: "Dispensing",         x: -1.6, z: -3,    w: 2.8, d: 3,   cls: 2 },
    { n: "Granulation",        x: 1.4,  z: -3,    w: 3.2, d: 3,   cls: 2 },
    { n: "Plant Room",         x: 5,    z: -3,    w: 4,   d: 3,   cls: 3 },
    { n: "Primary Corridor",   x: 0,    z: -0.85, w: 14,  d: 1.3, cls: 1 },
    { n: "Compression",        x: -5.2, z: 1.3,   w: 3.6, d: 3,   cls: 2 },
    { n: "Coating",            x: -1.9, z: 1.3,   w: 3,   d: 3,   cls: 2 },
    { n: "Packaging Hall",     x: 1.3,  z: 1.3,   w: 3.4, d: 3,   cls: 1 },
    { n: "QC Laboratory",      x: 5,    z: 1.3,   w: 4,   d: 3,   cls: 0 },
    { n: "Dispatch & Airlocks",x: 0,    z: 3.65,  w: 14,  d: 1.7, cls: 0 }
  ];
  var WALLS_X = [
    { z: -4.5, a: -7, b: 7 }, { z: -1.5, a: -7, b: 7 }, { z: -0.2, a: -7, b: 7 },
    { z: 2.8,  a: -7, b: 7 }, { z: 4.5,  a: -7, b: 7 }
  ];
  var WALLS_Z = [
    { x: -7, a: -4.5, b: 4.5 }, { x: 7, a: -4.5, b: 4.5 },
    { x: -3, a: -4.5, b: -1.5 }, { x: -0.2, a: -4.5, b: -1.5 }, { x: 3, a: -4.5, b: -1.5 },
    { x: -3.4, a: -0.2, b: 2.8 }, { x: -0.4, a: -0.2, b: 2.8 }, { x: 3, a: -0.2, b: 2.8 },
    { x: -3, a: 2.8, b: 4.5 }, { x: 3, a: 2.8, b: 4.5 }
  ];
  var WH = 3.0, WT = 0.12;

  /* Palette — matches --navy / --teal / --teal-light in styles.css */
  var C = {
    teal:      0x17a2b8,
    tealLight: 0x5fd0e0,
    tealDim:   0x128293,
    panel:     0xdfe7ee,
    panelDim:  0xb8c6d4,
    metal:     0x8fa3b5,
    slab:      0x0b2b4a,
    glass:     0x5fd0e0
  };

  function mount(opts) {
    var scroller = opts.scroller;
    var host = opts.canvas;
    var mode = opts.mode || "full";
    if (!scroller || !host) return;

    loadThree().then(function (THREE) {
      build(THREE, scroller, host, mode, opts);
    }).catch(function () {
      /* Silent: markup stays fully readable without the scene. */
      host.setAttribute("data-akal-3d", "unavailable");
    });
  }

  function build(THREE, scroller, host, mode, opts) {
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(w.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(38, host.clientWidth / host.clientHeight, 0.1, 200);

    scene.add(new THREE.HemisphereLight(0xdff2f7, 0x02182e, 1.0));
    var key = new THREE.DirectionalLight(0xffffff, 0.6); key.position.set(9, 16, 7); scene.add(key);
    var rim = new THREE.DirectionalLight(C.teal, 0.45); rim.position.set(-9, 5, -8); scene.add(rim);

    var plant = new THREE.Group();
    scene.add(plant);

    var G = [];
    for (var i = 0; i < 10; i++) { var g = new THREE.Group(); plant.add(g); G.push(g); }

    function box(bw, bh, bd, color, o) {
      o = o || {};
      var m = new THREE.MeshStandardMaterial({
        color: color,
        roughness: o.rough !== undefined ? o.rough : 0.75,
        metalness: o.metal || 0,
        transparent: true,
        opacity: o.opacity !== undefined ? o.opacity : 1,
        emissive: o.emissive || 0x000000,
        emissiveIntensity: o.emissiveIntensity || 0
      });
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
      mesh.userData.base = m.opacity;
      return mesh;
    }

    /* 00 — Plan linework over the blueprint grid */
    var lineMat = new THREE.LineBasicMaterial({ color: C.tealLight, transparent: true, opacity: 1 });
    var gridMat = new THREE.LineBasicMaterial({ color: C.teal, transparent: true, opacity: 0.22 });
    ROOMS.forEach(function (r) {
      var hw = r.w / 2, hd = r.d / 2, y = 0.02;
      var geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(r.x - hw, y, r.z - hd), new THREE.Vector3(r.x + hw, y, r.z - hd),
        new THREE.Vector3(r.x + hw, y, r.z + hd), new THREE.Vector3(r.x - hw, y, r.z + hd)
      ]);
      var loop = new THREE.LineLoop(geo, lineMat);
      loop.userData.base = 1;
      G[0].add(loop);
    });
    for (var gx = -7; gx <= 7; gx += 1) {
      var lgx = new THREE.Line(new THREE.BufferGeometry().setFromPoints(
        [new THREE.Vector3(gx, 0.01, -4.5), new THREE.Vector3(gx, 0.01, 4.5)]), gridMat);
      lgx.userData.base = 0.22; G[0].add(lgx);
    }
    for (var gz = -4.5; gz <= 4.5; gz += 1) {
      var lgz = new THREE.Line(new THREE.BufferGeometry().setFromPoints(
        [new THREE.Vector3(-7, 0.01, gz), new THREE.Vector3(7, 0.01, gz)]), gridMat);
      lgz.userData.base = 0.22; G[0].add(lgz);
    }

    /* 01 — Floor slab */
    var slab = box(14.4, 0.18, 9.4, C.slab, { rough: 0.95 });
    slab.position.y = -0.09; G[1].add(slab);
    ROOMS.forEach(function (r) {
      if (r.cls !== 2) return;
      var f = box(r.w - 0.1, 0.03, r.d - 0.1, C.tealDim, { rough: 0.5, opacity: 0.55 });
      f.position.set(r.x, 0.015, r.z); G[1].add(f);
    });

    /* 02 — Walls */
    function wall(cx, cz, ww, wd) {
      var m = box(ww, WH, wd, C.panel, { rough: 0.7 });
      m.position.set(cx, WH / 2, cz);
      m.userData.grow = true;
      G[2].add(m);
    }
    WALLS_X.forEach(function (o) { wall((o.a + o.b) / 2, o.z, o.b - o.a, WT); });
    WALLS_Z.forEach(function (o) { wall(o.x, (o.a + o.b) / 2, WT, o.b - o.a); });

    /* 03 — Flush vision panels */
    [{ z: -1.5, xs: [-5, -1.6, 1.4, 5] }, { z: -0.2, xs: [-5.2, -1.9, 1.3, 5] },
     { z: -4.5, xs: [-5, -1.6, 1.4] },    { z: 4.5,  xs: [-4, 0, 4] }].forEach(function (s) {
      s.xs.forEach(function (x) {
        var pane = box(1.25, 0.8, WT + 0.05, C.glass, { opacity: 0.38, rough: 0.15, metal: 0.1 });
        pane.position.set(x, 1.75, s.z); G[3].add(pane);
        var fr = box(1.4, 0.94, WT + 0.02, C.panelDim, { rough: 0.6 });
        fr.position.set(x, 1.75, s.z); G[3].add(fr);
      });
    });

    /* 04 — Classified zones + airlocks */
    ROOMS.forEach(function (r) {
      if (r.cls !== 2 && r.cls !== 1) return;
      var vol = box(r.w - 0.16, WH - 0.1, r.d - 0.16, r.cls === 2 ? C.teal : C.tealDim,
                    { opacity: r.cls === 2 ? 0.12 : 0.07, rough: 1 });
      vol.position.set(r.x, (WH - 0.1) / 2, r.z); G[4].add(vol);
    });
    [[-3.6, -0.85], [0.6, -0.85], [4.2, -0.85]].forEach(function (p) {
      var al = box(1.1, WH - 0.2, 1.1, C.tealLight, { opacity: 0.18, rough: 1 });
      al.position.set(p[0], (WH - 0.2) / 2, p[1]); G[4].add(al);
    });

    /* 05 — Ducting */
    var main = box(13.4, 0.5, 0.62, C.metal, { metal: 0.5, rough: 0.4 });
    main.position.set(0, 3.62, -0.85); G[5].add(main);
    var ret = box(13.4, 0.36, 0.44, C.metal, { metal: 0.5, rough: 0.4 });
    ret.position.set(0, 3.62, -0.1); G[5].add(ret);
    ROOMS.forEach(function (r) {
      if (r.cls !== 2) return;
      var len = Math.abs(r.z + 0.85);
      var br = box(0.42, 0.34, len, C.metal, { metal: 0.5, rough: 0.4 });
      br.position.set(r.x, 3.6, (r.z - 0.85) / 2); G[5].add(br);
      var dr = box(0.42, 0.5, 0.42, C.metal, { metal: 0.5, rough: 0.4 });
      dr.position.set(r.x, 3.35, r.z); G[5].add(dr);
    });

    /* 06 — AHU */
    var ahu = box(3.2, 2.3, 2.2, C.metal, { metal: 0.35, rough: 0.5 });
    ahu.position.set(5, 1.15, -3); G[6].add(ahu);
    [-1.1, -0.3, 0.5, 1.3].forEach(function (o) {
      var seg = box(0.06, 2.1, 2.05, C.teal, { metal: 0.4, rough: 0.45, emissive: C.teal, emissiveIntensity: 0.25 });
      seg.position.set(5 + o, 1.15, -3); G[6].add(seg);
    });
    var riser = box(0.7, 1.4, 0.7, C.metal, { metal: 0.5, rough: 0.4 });
    riser.position.set(5, 3.0, -3); G[6].add(riser);
    var spur = box(0.6, 0.5, 2.2, C.metal, { metal: 0.5, rough: 0.4 });
    spur.position.set(5, 3.62, -1.95); G[6].add(spur);

    /* 07 — Walkable ceiling + terminal HEPA */
    ROOMS.forEach(function (r) {
      if (r.cls !== 2 && r.cls !== 1) return;
      var c = box(r.w - 0.14, 0.09, r.d - 0.14, C.panelDim, { rough: 0.8 });
      c.position.set(r.x, WH - 0.06, r.z); G[7].add(c);
      if (r.cls !== 2) return;
      var cols = Math.max(1, Math.floor(r.w / 1.5)), rows = Math.max(1, Math.floor(r.d / 1.5));
      for (var a = 0; a < cols; a++) for (var b = 0; b < rows; b++) {
        var hepa = box(0.62, 0.07, 0.62, 0xffffff,
                       { rough: 0.25, emissive: C.tealLight, emissiveIntensity: 0.35 });
        hepa.position.set(r.x - r.w / 2 + (a + 0.5) * (r.w / cols),
                          WH - 0.13,
                          r.z - r.d / 2 + (b + 0.5) * (r.d / rows));
        G[7].add(hepa);
      }
    });

    /* 08 — Packaging line + vessels */
    var conv = box(3.0, 0.12, 0.34, C.metal, { metal: 0.5, rough: 0.4 });
    conv.position.set(1.3, 0.75, 1.3); G[8].add(conv);
    [[-1.15, 0.95, 0.6], [-0.35, 1.25, 0.72], [0.45, 1.05, 0.6], [1.2, 1.35, 0.8]].forEach(function (m) {
      var mach = box(0.6, m[1], m[2], C.panelDim, { metal: 0.3, rough: 0.55 });
      mach.position.set(1.3 + m[0], m[1] / 2, 1.3); G[8].add(mach);
      var cap = box(0.64, 0.06, m[2] + 0.04, C.teal, { rough: 0.5, emissive: C.teal, emissiveIntensity: 0.3 });
      cap.position.set(1.3 + m[0], m[1] + 0.03, 1.3); G[8].add(cap);
    });
    [[-4.6, 1.3], [-1.6, 1.3], [-1.6, -3], [1.4, -3]].forEach(function (p) {
      var v = box(0.9, 1.5, 0.9, C.metal, { metal: 0.3, rough: 0.55 });
      v.position.set(p[0], 0.75, p[1]); G[8].add(v);
    });

    /* 09 — Handover: qualified-state wash, no new geometry */
    var QUAL = new THREE.Color(C.tealLight);

    /* ---------- Cached traverse targets (avoids walking the graph each frame) ---------- */
    var NODES = [];
    for (var gi = 0; gi < 10; gi++) {
      var list = [];
      G[gi].traverse(function (o) { if (o.material) list.push(o); });
      NODES.push(list);
    }
    NODES.forEach(function (list) {
      list.forEach(function (o) {
        if (o.material && o.material.color) o.userData.orig = o.material.color.clone();
      });
    });

    /* ---------- Scroll progress from the section, not the document ---------- */
    var prog = 0, targetProg = 0;
    function readProgress() {
      var r = scroller.getBoundingClientRect();
      var span = r.height - w.innerHeight;
      targetProg = span > 0 ? Math.min(Math.max(-r.top / span, 0), 1) : 0;
    }
    w.addEventListener("scroll", readProgress, { passive: true });
    readProgress();

    function resize() {
      var cw = host.clientWidth, ch = host.clientHeight;
      if (!cw || !ch) return;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
      plant.position.x = cw > 900 ? 2.4 : 0;
    }
    w.addEventListener("resize", resize);
    resize();

    /* ---------- Render only while the section is on screen ---------- */
    var onScreen = true;
    if ("IntersectionObserver" in w) {
      onScreen = false;
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { onScreen = e.isIntersecting; });
      }, { rootMargin: "120px" }).observe(scroller);
    }

    function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }

    var spin = 0;
    var onStage = typeof opts.onStage === "function" ? opts.onStage : null;
    var lastIdx = -1;
    var STAGES = mode === "hero" ? 10 : 10;

    function frame() {
      requestAnimationFrame(frame);
      if (!onScreen) return;

      prog += (targetProg - prog) * 0.075;
      if (!reduceMotion) spin += 0.0009;

      var sf = mode === "hero" ? 6.4 : prog * STAGES;   /* hero shows a fixed, finished view */
      var idx = Math.min(STAGES - 1, Math.floor(sf));

      for (var i = 0; i < 10; i++) {
        var t = ease(Math.min(Math.max((sf - i) / 0.75, 0), 1));
        G[i].visible = t > 0.002;
        if (!G[i].visible) continue;
        var list = NODES[i];
        for (var k = 0; k < list.length; k++) {
          var o = list[k];
          var base = o.userData.base !== undefined ? o.userData.base : 1;
          o.material.opacity = base * t;
          if (o.userData.grow) {
            var s = Math.max(t, 0.001);
            o.scale.y = s;
            o.position.y = (WH / 2) * s;
          }
        }
      }

      /* Plan linework recedes once the slab lands */
      var fade = ease(Math.min(Math.max((sf - 1) / 0.75, 0), 1));
      for (var q = 0; q < NODES[0].length; q++) NODES[0][q].material.opacity *= (1 - 0.72 * fade);

      /* Qualified wash */
      var qv = ease(Math.min(Math.max((sf - 9) / 0.8, 0), 1));
      if (qv > 0.001) {
        for (var gi2 = 0; gi2 < 10; gi2++) {
          var l2 = NODES[gi2];
          for (var m2 = 0; m2 < l2.length; m2++) {
            var ob = l2[m2];
            if (ob.userData.orig) ob.material.color.copy(ob.userData.orig).lerp(QUAL, qv * 0.32);
          }
        }
      }

      var p01 = sf / STAGES;
      var elev = 1.50 - ease(p01) * 0.96;
      var azim = -0.42 + ease(p01) * 1.35 + spin;
      var rad = 15.5 + ease(p01) * 7.5;
      camera.position.set(
        Math.sin(azim) * Math.cos(elev) * rad,
        Math.sin(elev) * rad + 1.2,
        Math.cos(azim) * Math.cos(elev) * rad
      );
      camera.lookAt(plant.position.x, 1.1, 0);

      renderer.render(scene, camera);

      if (onStage && idx !== lastIdx) { lastIdx = idx; onStage(idx); }
    }
    requestAnimationFrame(frame);
  }

  w.AkalScene = { mount: mount };
})(window, document);
