// render.js — draws the world: sunset sky, sea, island mesh, strips,
// rings, clouds and the aircraft, in chase or cockpit view.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  var W = 1280, H = 720;
  var FOCAL = 620;             // projection focal length in pixels
  var VIEW_DIST = 3400;        // how far the terrain mesh reaches

  // Project a world point into camera space. Camera sits behind/above the
  // plane (chase) or at the pilot's eyes (cockpit). Returns null behind.
  function makeCamera(plane, mode, t) {
    var back = mode === "cockpit" ? 0 : 26;
    var up = mode === "cockpit" ? 2.2 : 8.5;
    var shake = plane.buffet * 0.5;
    var cx = plane.x - Math.sin(plane.heading) * back;
    var cz = plane.z + Math.cos(plane.heading) * back;
    var cy = plane.y + up + Math.sin(t * 47) * shake;
    return {
      x: cx, y: cy, z: cz,
      heading: plane.heading + Math.sin(t * 39) * shake * 0.06,
      // cockpit looks a touch further down so the strip stays over the dash
      pitch: plane.pitch * 0.72 - (mode === "cockpit" ? 0.11 : 0.045),
      roll: plane.roll * 0.82
    };
  }

  function project(cam, wx, wy, wz) {
    var dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    var sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
    var x1 = dx * ch + dz * sh;    // dot with camera-right (cos h, sin h)
    var z1 = dx * sh - dz * ch;    // dot with camera-forward (sin h, -cos h)
    var sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    var y2 = dy * cp - z1 * sp;
    var z2 = dy * sp + z1 * cp;
    if (z2 < 4) return null;
    var sx = W / 2 + (x1 / z2) * FOCAL;
    var sy = H / 2 - (y2 / z2) * FOCAL;
    // roll the image around screen centre
    var cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
    var ox = sx - W / 2, oy = sy - H / 2;
    return {
      x: W / 2 + ox * cr - oy * sr,
      y: H / 2 + ox * sr + oy * cr,
      depth: z2
    };
  }

  function drawSky(ctx, cam, t) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#2c4a7c");
    grad.addColorStop(0.42, "#7fa8cf");
    grad.addColorStop(0.62, "#f2b879");
    grad.addColorStop(0.74, "#f7d9a0");
    grad.addColorStop(1, "#f7d9a0");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // sun low on the horizon, fixed world bearing so it swings with turns
    var sun = project(cam, cam.x + Math.sin(2.4) * 9000, cam.y + 420, cam.z - Math.cos(2.4) * 9000);
    if (sun) {
      var glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
      glow.addColorStop(0, "rgba(255,236,180,0.95)");
      glow.addColorStop(0.25, "rgba(255,205,120,0.55)");
      glow.addColorStop(1, "rgba(255,205,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2); ctx.fill();
    }

    // drifting cloud puffs, seeded positions in world space
    ctx.fillStyle = "rgba(255,244,230,0.85)";
    for (var i = 0; i < 26; i++) {
      var a = i * 2.39996;
      var wx = Math.sin(a) * (1400 + (i * 173) % 2600);
      var wz = -Math.cos(a) * (1400 + (i * 173) % 2600);
      var wy = 320 + (i * 97) % 260;
      var p = project(cam, wx, wy, wz);
      if (!p || p.depth > 5200) continue;
      var s = Math.min(150, 9000 / p.depth);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, s, s * 0.32, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + s * 0.5, p.y + s * 0.08, s * 0.7, s * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function terrainColour(h, depth) {
    var fog = Math.min(0.75, depth / 4200);
    var r, g, b;
    if (h < 1.5) { r = 38; g = 110; b = 150; }              // sea
    else if (h < 6) { r = 226; g = 201; b = 140; }          // sand
    else if (h < 42) { r = 96; g = 158; b = 84; }           // grass
    else if (h < 85) { r = 74; g = 124; b = 66; }           // forest
    else { r = 128; g = 116; b = 104; }                     // rock
    r += (247 - r) * fog; g += (217 - g) * fog; b += (160 - b) * fog;
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
  }

  // Heightfield mesh drawn far-to-near as quads, with a sea sheet beneath.
  function drawTerrain(ctx, cam) {
    var step = 120;
    var range = Math.ceil(VIEW_DIST / step);
    var cx = Math.round(cam.x / step), cz = Math.round(cam.z / step);
    var quads = [];
    for (var i = -range; i < range; i++) {
      for (var j = -range; j < range; j++) {
        var gx = (cx + i) * step, gz = (cz + j) * step;
        var h00 = SKY.groundHeight(gx, gz);
        var h10 = SKY.groundHeight(gx + step, gz);
        var h01 = SKY.groundHeight(gx, gz + step);
        var h11 = SKY.groundHeight(gx + step, gz + step);
        var p00 = project(cam, gx, Math.max(h00, 0), gz);
        var p10 = project(cam, gx + step, Math.max(h10, 0), gz);
        var p01 = project(cam, gx, Math.max(h01, 0), gz + step);
        var p11 = project(cam, gx + step, Math.max(h11, 0), gz + step);
        if (!p00 || !p10 || !p01 || !p11) continue;
        var depth = (p00.depth + p11.depth) / 2;
        if (depth > VIEW_DIST) continue;
        quads.push({
          p: [p00, p10, p11, p01], depth: depth,
          h: (h00 + h10 + h01 + h11) / 4
        });
      }
    }
    quads.sort(function (a, b) { return b.depth - a.depth; });
    for (var q = 0; q < quads.length; q++) {
      var quad = quads[q];
      ctx.fillStyle = terrainColour(quad.h, quad.depth);
      // grow each quad a hair past its edges so no seams show between cells
      var cxq = (quad.p[0].x + quad.p[2].x) / 2, cyq = (quad.p[0].y + quad.p[2].y) / 2;
      ctx.beginPath();
      for (var k = 0; k < 4; k++) {
        var px = cxq + (quad.p[k].x - cxq) * 1.03;
        var py = cyq + (quad.p[k].y - cyq) * 1.03;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawStrip(ctx, cam, island, isDest) {
    var s = island.strip;
    var f = { fx: Math.sin(s.hdg * Math.PI / 180), fz: -Math.cos(s.hdg * Math.PI / 180),
              rx: Math.cos(s.hdg * Math.PI / 180), rz: Math.sin(s.hdg * Math.PI / 180) };
    var y = SKY.stripHeight(s) + 0.6;
    function corner(along, across) {
      return project(cam, s.x + f.fx * along + f.rx * across, y,
                     s.z + f.fz * along + f.rz * across);
    }
    var a = corner(-s.len / 2, -s.wid / 2), b = corner(s.len / 2, -s.wid / 2);
    var c = corner(s.len / 2, s.wid / 2), d = corner(-s.len / 2, s.wid / 2);
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = "#3d4450";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
    // bright edge lines so the strip reads at a glance from the air
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = Math.max(1.5, 420 / a.depth);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y);
    ctx.stroke();

    // centreline dashes + threshold bars
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1, 260 / a.depth);
    ctx.beginPath();
    for (var k = -4; k <= 4; k++) {
      var p1 = corner(k * s.len / 10 - s.len / 40, 0);
      var p2 = corner(k * s.len / 10 + s.len / 40, 0);
      if (p1 && p2) { ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); }
    }
    ctx.stroke();
    if (s.short) { // white precision box on the short strip
      var q1 = corner(-s.len * 0.22, -s.wid / 2), q2 = corner(s.len * 0.22, -s.wid / 2);
      var q3 = corner(s.len * 0.22, s.wid / 2), q4 = corner(-s.len * 0.22, s.wid / 2);
      if (q1 && q2 && q3 && q4) {
        ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y); ctx.lineTo(q4.x, q4.y);
        ctx.closePath(); ctx.stroke();
      }
    }
    // approach lights + name beacon
    ctx.fillStyle = isDest ? "#ffd94d" : "#cfe8ff";
    for (var m = -1; m <= 1; m += 2) {
      var lp = corner(-s.len / 2, m * s.wid * 0.7);
      if (lp) { ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.max(2, 500 / lp.depth), 0, Math.PI * 2); ctx.fill(); }
    }
    var mid = project(cam, s.x, y + 26, s.z);
    if (mid && mid.depth < 3600) {
      ctx.fillStyle = isDest ? "#ffd94d" : "rgba(255,255,255,0.92)";
      ctx.font = "bold " + Math.max(11, Math.min(22, 9000 / mid.depth)) + "px Verdana";
      ctx.textAlign = "center";
      ctx.fillText(island.name.toUpperCase(), mid.x, mid.y);
    }
  }

  function drawRings(ctx, cam, nextIdx, t) {
    for (var i = 0; i < SKY.RINGS.length; i++) {
      var ring = SKY.RINGS[i];
      var p = project(cam, ring.x, ring.y, ring.z);
      if (!p || p.depth > 4200) continue;
      var rad = Math.max(4, (ring.r / p.depth) * FOCAL);
      var active = i === nextIdx;
      var done = i < nextIdx;
      ctx.strokeStyle = done ? "rgba(120,220,140,0.5)" : active ? "#ffd94d" : "rgba(160,210,255,0.75)";
      ctx.lineWidth = active ? 5 : 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.stroke();
      if (active) {
        ctx.strokeStyle = "rgba(255,217,77," + (0.35 + 0.25 * Math.sin(t * 5)) + ")";
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad + 6, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#ffd94d";
        ctx.font = "bold 15px Verdana"; ctx.textAlign = "center";
        ctx.fillText("RING " + (i + 1), p.x, p.y - rad - 10);
      }
    }
  }

  // The cargo plane, drawn as a shaded vector model seen from behind.
  function drawPlaneChase(ctx, plane, t) {
    var cx = W / 2, cy = H * 0.58;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.55);
    var s = 1;
    // tail fin
    ctx.fillStyle = "#b3402e";
    ctx.beginPath();
    ctx.moveTo(-6 * s, -34 * s); ctx.lineTo(6 * s, -34 * s);
    ctx.lineTo(10 * s, -8 * s); ctx.lineTo(-10 * s, -8 * s);
    ctx.closePath(); ctx.fill();
    // horizontal stabilisers
    ctx.fillStyle = "#d8573f";
    ctx.beginPath();
    ctx.moveTo(-52 * s, -6 * s); ctx.lineTo(52 * s, -6 * s);
    ctx.lineTo(44 * s, 2 * s); ctx.lineTo(-44 * s, 2 * s);
    ctx.closePath(); ctx.fill();
    // fuselage
    var grad = ctx.createLinearGradient(0, -30 * s, 0, 34 * s);
    grad.addColorStop(0, "#f4f6f8"); grad.addColorStop(0.55, "#c9d4dd"); grad.addColorStop(1, "#8fa3b3");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 21 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // wings with cargo pods
    ctx.fillStyle = "#e8edf1";
    ctx.beginPath();
    ctx.moveTo(-118 * s, 6 * s); ctx.lineTo(-16 * s, -4 * s);
    ctx.lineTo(-16 * s, 8 * s); ctx.lineTo(-104 * s, 16 * s);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(118 * s, 6 * s); ctx.lineTo(16 * s, -4 * s);
    ctx.lineTo(16 * s, 8 * s); ctx.lineTo(104 * s, 16 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b3402e";
    ctx.fillRect(-118 * s, 4 * s, 14 * s, 10 * s);
    ctx.fillRect(104 * s, 4 * s, 14 * s, 10 * s);
    // propellers (blur discs when powered)
    [-58, 58].forEach(function (px) {
      ctx.fillStyle = "#33414e";
      ctx.beginPath(); ctx.ellipse(px * s, 8 * s, 7 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
      if (plane.throttle > 0.04 && !plane.crashed) {
        ctx.fillStyle = "rgba(220,232,240,0.35)";
        ctx.beginPath(); ctx.ellipse(px * s, 8 * s, 26 * s, 26 * s, 0, 0, Math.PI * 2); ctx.fill();
      }
    });
    // canopy + cheatline
    ctx.fillStyle = "#274b63";
    ctx.beginPath(); ctx.ellipse(0, -12 * s, 11 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d8573f";
    ctx.fillRect(-20 * s, 12 * s, 40 * s, 5 * s);
    // landing gear
    if (plane.gearDown) {
      ctx.strokeStyle = "#33414e"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-12 * s, 28 * s); ctx.lineTo(-16 * s, 44 * s);
      ctx.moveTo(12 * s, 28 * s); ctx.lineTo(16 * s, 44 * s);
      ctx.stroke();
      ctx.fillStyle = "#1d2731";
      ctx.beginPath(); ctx.arc(-17 * s, 48 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(17 * s, 48 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Cockpit: glareshield, lit gauges, yoke — the instruments criterion.
  function drawCockpit(ctx, plane, t) {
    ctx.fillStyle = "#20262e";
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, H * 0.66);
    ctx.quadraticCurveTo(W / 2, H * 0.56, W, H * 0.66);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#2b333e";
    ctx.fillRect(W * 0.18, H * 0.7, W * 0.64, H * 0.24);

    function gauge(gx, gy, r, frac, label, colour) {
      ctx.fillStyle = "#10151b";
      ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#5a6b7a"; ctx.lineWidth = 2; ctx.stroke();
      var a = Math.PI * 0.75 + frac * Math.PI * 1.5;
      ctx.strokeStyle = colour; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(a) * r * 0.78, gy + Math.sin(a) * r * 0.78);
      ctx.stroke();
      ctx.fillStyle = "#dfe9f2"; ctx.font = "11px Verdana"; ctx.textAlign = "center";
      ctx.fillText(label, gx, gy + r + 14);
    }
    var gy = H * 0.8;
    gauge(W * 0.3, gy, 44, SKY.clamp(plane.speed / 110, 0, 1), "AIRSPEED", "#7fd4ff");
    gauge(W * 0.42, gy, 44, SKY.clamp(plane.y / 600, 0, 1), "ALTITUDE", "#ffd94d");
    gauge(W * 0.54, gy, 44, ((plane.heading * 180 / Math.PI) % 360 + 360) % 360 / 360, "HEADING", "#9fe8a8");
    gauge(W * 0.66, gy, 44, plane.fuel / 100, "FUEL", plane.fuel < 20 ? "#ff7a5c" : "#ffb35c");

    // artificial horizon ball
    var hx = W * 0.5, hy = H * 0.66, hr = 34;
    ctx.save();
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
    ctx.translate(hx, hy); ctx.rotate(-plane.roll);
    var off = plane.pitch * 60;
    ctx.fillStyle = "#7fb2dd"; ctx.fillRect(-hr * 2, -hr * 2 + off, hr * 4, hr * 2);
    ctx.fillStyle = "#8a6a45"; ctx.fillRect(-hr * 2, off, hr * 4, hr * 2);
    ctx.restore();
    ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx - 22, hy); ctx.lineTo(hx - 7, hy); ctx.lineTo(hx, hy + 6);
    ctx.lineTo(hx + 7, hy); ctx.lineTo(hx + 22, hy);
    ctx.stroke();

    // yoke
    ctx.strokeStyle = "#0e1218"; ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(W / 2, H * 0.99);
    ctx.lineTo(W / 2 + plane.roll * 30, H * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2 + plane.roll * 30, H * 0.9, 26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  function drawWorld(ctx, plane, run, mode, t) {
    var cam = makeCamera(plane, mode, t);
    drawSky(ctx, cam, t);
    drawTerrain(ctx, cam);
    var destIdx = run ? run.contract.to : -1;
    for (var i = 0; i < SKY.ISLANDS.length; i++) {
      drawStrip(ctx, cam, SKY.ISLANDS[i], i === destIdx);
    }
    if (run && run.contract.type === "rings") drawRings(ctx, cam, run.ringsHit, t);
    if (mode === "cockpit") drawCockpit(ctx, plane, t);
    else drawPlaneChase(ctx, plane, t);
    return cam;
  }

  SKY.drawWorld = drawWorld;
  SKY.project = project;
  SKY.W = W; SKY.H = H;
})(window.SKY);
