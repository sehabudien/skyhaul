// terrain.js — the archipelago: island heightfield, airstrips and rings.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  // Four islands, each with one airstrip. Coordinates in metres; the world
  // spans roughly -2600..2600 on both axes. Strip heading in degrees.
  var ISLANDS = [
    { name: "Port Sable",   x: -1500, z:  1400, r: 620, peak: 95,  strip: { x: -1500, z: 1400, hdg: 20,  len: 520, wid: 46, short: false } },
    { name: "Kite Cay",     x:  900,  z:  900,  r: 520, peak: 130, strip: { x:  900,  z:  900,  hdg: 110, len: 460, wid: 42, short: false } },
    { name: "Brass Atoll",  x:  1500, z: -1200, r: 470, peak: 80,  strip: { x:  1500, z: -1200, hdg: 160, len: 300, wid: 34, short: true  } },
    { name: "Lantern Isle", x: -1200, z: -1500, r: 560, peak: 110, strip: { x: -1200, z: -1500, hdg: 75,  len: 480, wid: 44, short: false } }
  ];

  // Eight floating rings for the ring-course contract, a loop over the sea.
  var RINGS = [];
  (function buildRings() {
    var cx = 0, cz = -100, radius = 1150;
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      RINGS.push({
        x: cx + Math.sin(a) * radius,
        z: cz - Math.cos(a) * radius,
        y: 150 + Math.sin(i * 1.7) * 55,
        r: 42
      });
    }
  })();

  function noise(x, z) {
    // cheap deterministic ripple so hills are not perfect cones
    return Math.sin(x * 0.011 + z * 0.017) * 0.5
         + Math.sin(x * 0.004 - z * 0.009) * 0.5;
  }

  function stripFrame(strip) {
    var h = strip.hdg * Math.PI / 180;
    return {
      fx: Math.sin(h), fz: -Math.cos(h),     // along-strip direction
      rx: Math.cos(h), rz: Math.sin(h)       // across-strip direction
    };
  }

  // Distance helpers in strip-local coordinates.
  function stripLocal(strip, x, z) {
    var f = stripFrame(strip);
    var dx = x - strip.x, dz = z - strip.z;
    return {
      along: dx * f.fx + dz * f.fz,
      across: dx * f.rx + dz * f.rz
    };
  }

  function onStrip(strip, x, z) {
    var l = stripLocal(strip, x, z);
    return Math.abs(l.along) <= strip.len / 2 && Math.abs(l.across) <= strip.wid / 2;
  }

  function stripAt(x, z) {
    for (var i = 0; i < ISLANDS.length; i++) {
      if (onStrip(ISLANDS[i].strip, x, z)) return ISLANDS[i];
    }
    return null;
  }

  // Ground height in metres. Strips are flattened to their island's shelf.
  function groundHeight(x, z) {
    var h = -6; // sea floor reference; sea surface renders at 0
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i];
      var dx = x - isl.x, dz = z - isl.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d > isl.r * 1.6) continue;
      var t = Math.max(0, 1 - d / isl.r);
      var bump = Math.pow(t, 1.6) * isl.peak * (0.82 + 0.18 * noise(x, z));
      // flatten a shelf around the strip so landings read clearly
      var l = stripLocal(isl.strip, x, z);
      var shelfAlong = Math.abs(l.along) / (isl.strip.len * 0.85);
      var shelfAcross = Math.abs(l.across) / (isl.strip.wid * 4.5);
      var shelf = Math.max(shelfAlong, shelfAcross);
      if (shelf < 1) {
        var shelfH = isl.peak * 0.32;
        var blend = shelf * shelf;
        bump = shelfH * (1 - blend) + bump * blend;
      }
      if (bump > h) h = bump;
    }
    return h;
  }

  function stripHeight(strip) { return groundHeight(strip.x, strip.z); }

  // A point just above a strip's threshold, for spawn and shot framing.
  function approachPoint(strip, back, up) {
    var f = stripFrame(strip);
    return {
      x: strip.x - f.fx * back,
      z: strip.z - f.fz * back,
      y: stripHeight(strip) + up,
      heading: strip.hdg * Math.PI / 180
    };
  }

  SKY.ISLANDS = ISLANDS;
  SKY.RINGS = RINGS;
  SKY.groundHeight = groundHeight;
  SKY.stripAt = stripAt;
  SKY.onStrip = onStrip;
  SKY.stripLocal = stripLocal;
  SKY.stripHeight = stripHeight;
  SKY.approachPoint = approachPoint;
})(window.SKY);
