// hud.js — flight instruments overlay: tapes, compass, minimap, panels.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";
  var W = 1280, H = 720;

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = "rgba(10,18,28,0.62)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(160,200,235,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function tape(ctx, x, y, h, value, step, fmt, colour) {
    panel(ctx, x, y, 86, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, 86, h); ctx.clip();
    ctx.fillStyle = colour; ctx.font = "13px Verdana"; ctx.textAlign = "center";
    var base = Math.round(value / step) * step;
    for (var v = base - step * 5; v <= base + step * 5; v += step) {
      var yy = y + h / 2 - (v - value) * (h / (step * 6));
      ctx.fillText(fmt(v), x + 43, yy + 4);
    }
    ctx.restore();
    ctx.fillStyle = "#ffd94d";
    ctx.beginPath();
    ctx.moveTo(x + 86, y + h / 2 - 7); ctx.lineTo(x + 98, y + h / 2); ctx.lineTo(x + 86, y + h / 2 + 7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(10,18,28,0.85)";
    ctx.fillRect(x + 8, y + h / 2 - 12, 70, 24);
    ctx.fillStyle = "#fff"; ctx.font = "bold 16px Verdana"; ctx.textAlign = "center";
    ctx.fillText(fmt(value), x + 43, y + h / 2 + 6);
  }

  function compass(ctx, headingDeg, targetBearing) {
    var x = W / 2 - 210, y = 14, w = 420, h = 40;
    panel(ctx, x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = "#dfe9f2"; ctx.font = "13px Verdana"; ctx.textAlign = "center";
    var names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    for (var d = -60; d <= 60; d += 15) {
      var deg = ((Math.round(headingDeg / 15) * 15 + d) % 360 + 360) % 360;
      var px = x + w / 2 + (d - (headingDeg % 15)) * 3.2;
      ctx.fillText(names[deg] || String(deg), px, y + 26);
    }
    if (targetBearing !== null) {
      var rel = ((targetBearing - headingDeg + 540) % 360) - 180;
      var tx = x + w / 2 + SKY.clamp(rel, -60, 60) * 3.2;
      ctx.fillStyle = "#ffd94d";
      ctx.beginPath();
      ctx.moveTo(tx, y + 34); ctx.lineTo(tx - 6, y + 24); ctx.lineTo(tx + 6, y + 24);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#ffd94d";
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 6, y + 4); ctx.lineTo(x + w / 2 + 6, y + 4); ctx.lineTo(x + w / 2, y + 12);
    ctx.closePath(); ctx.fill();
  }

  function bar(ctx, x, y, w, frac, colour, label) {
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w * SKY.clamp(frac, 0, 1), 12);
    ctx.fillStyle = "#e8f1f8"; ctx.font = "12px Verdana"; ctx.textAlign = "left";
    ctx.fillText(label, x, y - 4);
  }

  function minimap(ctx, plane, run) {
    var x = W - 196, y = 14, s = 182;
    panel(ctx, x, y, s, s);
    function mx(wx) { return x + s / 2 + wx / 3200 * (s / 2); }
    function mz(wz) { return y + s / 2 + wz / 3200 * (s / 2); }
    ctx.fillStyle = "#2e6b9e";
    ctx.fillRect(x + 4, y + 4, s - 8, s - 8);
    SKY.ISLANDS.forEach(function (isl, i) {
      ctx.fillStyle = "#7fae62";
      ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), isl.r / 3200 * s / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = run && run.contract.to === i ? "#ffd94d" : "#fff";
      ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), 3.5, 0, Math.PI * 2); ctx.fill();
    });
    if (run && run.contract.type === "rings") {
      SKY.RINGS.forEach(function (ring, i) {
        ctx.strokeStyle = i < run.ringsHit ? "#7fe08c" : i === run.ringsHit ? "#ffd94d" : "rgba(255,255,255,0.6)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), 5, 0, Math.PI * 2); ctx.stroke();
      });
    }
    // plane arrow
    ctx.save();
    ctx.translate(mx(plane.x), mz(plane.z));
    ctx.rotate(plane.heading);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#dfe9f2"; ctx.font = "11px Verdana"; ctx.textAlign = "left";
    ctx.fillText("ARCHIPELAGO", x + 8, y + s - 8);
  }

  function drawHud(ctx, plane, run, cam, autopilot, credits) {
    var headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    var target = run && run.phase === "flying" ? SKY.currentTarget(run, plane) : null;
    var bearing = null;
    if (target) {
      bearing = ((Math.atan2(target.x - plane.x, -(target.z - plane.z)) * 180 / Math.PI) + 360) % 360;
    }
    compass(ctx, headingDeg, bearing);
    tape(ctx, 16, H / 2 - 110, 220, plane.speed * 1.94, 20,
      function (v) { return String(Math.max(0, Math.round(v))); }, "#bfe3ff");
    ctx.fillStyle = "#bfe3ff"; ctx.font = "12px Verdana"; ctx.textAlign = "center";
    ctx.fillText("KT", 59, H / 2 + 132);
    tape(ctx, W - 102, H / 2 - 110, 220, plane.y * 3.28, 200,
      function (v) { return String(Math.round(v)); }, "#ffe9a8");
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText("FT", W - 59, H / 2 + 132);

    // vertical speed + status block, bottom left
    panel(ctx, 16, H - 128, 250, 112);
    bar(ctx, 30, H - 96, 220, plane.fuel / 100, plane.fuel < 20 ? "#ff7a5c" : "#ffb35c",
      "FUEL " + Math.round(plane.fuel) + "%");
    bar(ctx, 30, H - 62, 220, plane.hull / 100, plane.hull < 40 ? "#ff7a5c" : "#7fe08c",
      "HULL " + Math.round(plane.hull) + "%");
    ctx.fillStyle = "#dfe9f2"; ctx.font = "12px Verdana"; ctx.textAlign = "left";
    var vs = (plane.vy * 196.85).toFixed(0);
    ctx.fillText("VS " + (plane.vy >= 0 ? "+" : "") + vs + " fpm", 30, H - 26);
    ctx.fillText("THR " + Math.round(plane.throttle * 100) + "%", 140, H - 26);

    // gear / flap / stall lights
    panel(ctx, W - 196, H - 128, 182, 112);
    function light(x, y, on, colour, label) {
      ctx.fillStyle = on ? colour : "rgba(255,255,255,0.14)";
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#dfe9f2"; ctx.font = "12px Verdana"; ctx.textAlign = "left";
      ctx.fillText(label, x + 14, y + 4);
    }
    light(W - 176, H - 104, plane.gearDown, "#7fe08c", "GEAR " + (plane.gearDown ? "DOWN" : "UP"));
    light(W - 176, H - 76, plane.flaps > 0, "#ffd94d", "FLAPS " + plane.flaps);
    light(W - 176, H - 48, plane.stalled, "#ff5040", plane.stalled ? "STALL!" : "STALL");
    if (autopilot) {
      ctx.fillStyle = "#7fd4ff"; ctx.font = "bold 13px Verdana";
      ctx.fillText("AUTOPILOT", W - 176, H - 22);
    }

    minimap(ctx, plane, run);

    // target marker projected in-world
    if (target && cam) {
      var tp = SKY.project(cam, target.x, target.y + 14, target.z);
      if (tp && tp.x > 0 && tp.x < W && tp.y > 0 && tp.y < H) {
        ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y - 16); ctx.lineTo(tp.x + 11, tp.y); ctx.lineTo(tp.x, tp.y + 16); ctx.lineTo(tp.x - 11, tp.y);
        ctx.closePath(); ctx.stroke();
        var dist = Math.round(Math.sqrt(
          Math.pow(target.x - plane.x, 2) + Math.pow(target.z - plane.z, 2)));
        ctx.fillStyle = "#ffd94d"; ctx.font = "bold 13px Verdana"; ctx.textAlign = "center";
        ctx.fillText((dist / 1000).toFixed(1) + " km", tp.x, tp.y - 24);
      }
    }

    // contract strip, top left
    if (run) {
      panel(ctx, 16, 14, 330, 92);
      ctx.fillStyle = "#fff"; ctx.font = "bold 15px Verdana"; ctx.textAlign = "left";
      ctx.fillText("CONTRACT " + run.contract.id + ": " + run.contract.title.toUpperCase(), 28, 38);
      ctx.font = "13px Verdana"; ctx.fillStyle = "#cfe2f2";
      var left = Math.max(0, run.contract.time - run.elapsed);
      var mm = Math.floor(left / 60), ss = Math.floor(left % 60);
      ctx.fillText("Time left " + mm + ":" + (ss < 10 ? "0" : "") + ss +
        "   Pay " + run.contract.pay + " cr", 28, 60);
      ctx.fillText("Credits banked: " + credits, 28, 82);
      if (run.message) {
        panel(ctx, W / 2 - 340, H - 74, 680, 52);
        ctx.fillStyle = "#fff3c4"; ctx.font = "15px Verdana"; ctx.textAlign = "center";
        wrapText(ctx, run.message, W / 2, H - 52, 650, 19);
      }
    }
  }

  function wrapText(ctx, text, cx, y, maxW, lh) {
    var words = text.split(" "), line = "", lines = [];
    words.forEach(function (w) {
      if (ctx.measureText(line + w).width > maxW && line) { lines.push(line); line = ""; }
      line += w + " ";
    });
    lines.push(line);
    lines.slice(0, 2).forEach(function (l, i) { ctx.fillText(l.trim(), cx, y + i * lh); });
  }

  function drawTitle(ctx, credits, unlocked) {
    ctx.fillStyle = "rgba(8,14,24,0.55)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd94d";
    ctx.font = "bold 64px Verdana";
    ctx.fillText("SKYHAUL", W / 2, 150);
    ctx.fillStyle = "#fff"; ctx.font = "22px Verdana";
    ctx.fillText("I S L A N D   C A R G O   R U N S", W / 2, 188);
    ctx.font = "16px Verdana"; ctx.fillStyle = "#cfe2f2";
    ctx.fillText("Six contracts. Four islands. One tired cargo plane and the sunset to beat.", W / 2, 228);
    ctx.fillText("Credits banked: " + credits, W / 2, 258);

    ctx.font = "16px Verdana";
    SKY.CONTRACTS.forEach(function (c, i) {
      var y = 310 + i * 34;
      var open = i < unlocked;
      ctx.fillStyle = open ? "#fff" : "rgba(255,255,255,0.35)";
      ctx.fillText((open ? "▸ " : "🔒 ") + "Contract " + c.id + " — " + c.title +
        "  (" + SKY.ISLANDS[c.from].name + " → " + SKY.ISLANDS[c.to].name + ", " + c.pay + " cr)",
        W / 2, y);
    });
    ctx.fillStyle = "#ffd94d"; ctx.font = "bold 18px Verdana";
    ctx.fillText("Press 1–6 to take a contract, or ENTER for the next one", W / 2, 560);
    ctx.fillStyle = "#cfe2f2"; ctx.font = "14px Verdana";
    ctx.fillText("W/S pitch · A/D roll · Q/E rudder · Shift/Ctrl throttle · G gear · F flaps · Space brake", W / 2, 600);
    ctx.fillText("C camera · P autopilot · R retry · M menu · On a strip: T refuel · Y repair", W / 2, 626);
  }

  function drawBriefing(ctx, run) {
    ctx.fillStyle = "rgba(8,14,24,0.62)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 380, 170, 760, 340);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd94d"; ctx.font = "bold 30px Verdana";
    ctx.fillText("CONTRACT " + run.contract.id + ": " + run.contract.title.toUpperCase(), W / 2, 230);
    ctx.fillStyle = "#fff"; ctx.font = "17px Verdana";
    wrapText(ctx, run.contract.brief, W / 2, 285, 680, 24);
    ctx.fillStyle = "#cfe2f2"; ctx.font = "15px Verdana";
    ctx.fillText(SKY.ISLANDS[run.contract.from].name + "  →  " + SKY.ISLANDS[run.contract.to].name +
      "    ·    " + run.contract.time + " s    ·    " + run.contract.pay + " credits", W / 2, 360);
    ctx.fillText("Throttle up with Shift, pull back (W) at flying speed to rotate.", W / 2, 396);
    ctx.fillText("Land gently, gear down, and stop on the destination strip.", W / 2, 422);
    ctx.fillStyle = "#ffd94d"; ctx.font = "bold 19px Verdana";
    ctx.fillText("Press ENTER to start the engines", W / 2, 478);
  }

  function drawResult(ctx, run, credits) {
    ctx.fillStyle = "rgba(8,14,24,0.55)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 320, 190, 640, 300);
    ctx.textAlign = "center";
    if (run.phase === "complete") {
      ctx.fillStyle = "#7fe08c"; ctx.font = "bold 34px Verdana";
      ctx.fillText("CONTRACT COMPLETE", W / 2, 255);
      ctx.fillStyle = "#ffd94d"; ctx.font = "bold 84px Verdana";
      ctx.fillText(run.rating, W / 2, 350);
      ctx.fillStyle = "#fff"; ctx.font = "18px Verdana";
      ctx.fillText(run.earned + " credits banked · total " + credits, W / 2, 395);
      ctx.fillStyle = "#cfe2f2"; ctx.font = "15px Verdana";
      ctx.fillText("ENTER: next contract · M: menu", W / 2, 440);
    } else {
      ctx.fillStyle = "#ff7a5c"; ctx.font = "bold 34px Verdana";
      ctx.fillText("CONTRACT FAILED", W / 2, 255);
      ctx.fillStyle = "#fff"; ctx.font = "16px Verdana";
      wrapText(ctx, run.message, W / 2, 310, 580, 22);
      ctx.fillStyle = "#ffd94d"; ctx.font = "bold 17px Verdana";
      ctx.fillText("R: retry · M: menu", W / 2, 440);
    }
  }

  SKY.drawHud = drawHud;
  SKY.drawTitle = drawTitle;
  SKY.drawBriefing = drawBriefing;
  SKY.drawResult = drawResult;
})(window.SKY);
