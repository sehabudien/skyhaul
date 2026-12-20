// missions.js — the six-contract campaign: goals, timers, ratings, pay.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  // type: "deliver" (land at dest strip), "rings" (thread every ring in
  // order, then land anywhere), "precision" (stop inside the marked zone
  // of a short strip with a gentle touchdown).
  var CONTRACTS = [
    { id: 1, type: "deliver",   from: 0, to: 1, time: 300, pay: 400,
      title: "First Freight",
      brief: "Haul machine parts from Port Sable to Kite Cay. Land, stop, and keep her in one piece." },
    { id: 2, type: "rings",     from: 1, to: 1, time: 360, pay: 550,
      title: "Ring Runner",
      brief: "Thread all eight rings over the lagoon in order, then bring her home to Kite Cay." },
    { id: 3, type: "deliver",   from: 1, to: 3, time: 330, pay: 600,
      title: "Lantern Run",
      brief: "Medical crates for Lantern Isle. The clock is not your friend; the wind neither." },
    { id: 4, type: "precision", from: 3, to: 2, time: 330, pay: 800,
      title: "Short Straw",
      brief: "Brass Atoll's strip is short and the cargo is glass. Stop inside the marked zone, gently." },
    { id: 5, type: "deliver",   from: 2, to: 0, time: 300, pay: 750,
      title: "Heavy Weather",
      brief: "A full load back to Port Sable. Watch the fuel gauge — headwinds eat range." },
    { id: 6, type: "rings",     from: 0, to: 2, time: 420, pay: 1000,
      title: "Grand Circuit",
      brief: "Every ring, then a landing at Brass Atoll. The run that makes a Skyhaul name." }
  ];

  function newRun(contract) {
    return {
      contract: contract,
      phase: "briefing",       // briefing | flying | complete | failed
      elapsed: 0,
      ringsHit: 0,
      startFuel: 100,
      startHull: 100,
      touchImpact: 0,
      message: contract.brief,
      rating: null,
      earned: 0
    };
  }

  // Score a finished run. Returns {rating, earned}.
  function rateRun(run, plane) {
    var c = run.contract;
    var timeLeft = Math.max(0, c.time - run.elapsed);
    var score = 100;
    score -= (100 - plane.hull) * 0.9;
    score -= run.touchImpact * 4;
    score += Math.min(20, timeLeft / c.time * 40);
    score -= (run.startFuel - plane.fuel) * 0.08;
    var rating = score >= 92 ? "S" : score >= 78 ? "A" : score >= 58 ? "B" : "C";
    var mult = rating === "S" ? 1.5 : rating === "A" ? 1.25 : rating === "B" ? 1 : 0.7;
    return { rating: rating, earned: Math.round(c.pay * mult), score: Math.round(score) };
  }

  // Per-tick mission logic. `events` collects one-shot happenings for the HUD.
  function stepMission(run, plane, dt, events) {
    if (run.phase !== "flying") return;
    run.elapsed += dt;
    var c = run.contract;

    if (plane.crashed) {
      run.phase = "failed";
      run.message = "She's down. The cargo won't fly itself — press R to try the contract again.";
      return;
    }
    if (run.elapsed > c.time) {
      run.phase = "failed";
      run.message = "Out of time — the client pulled the contract. Press R to retry.";
      return;
    }

    if (c.type === "rings") {
      var ring = SKY.RINGS[run.ringsHit];
      if (ring) {
        var dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
        if (dx * dx + dy * dy + dz * dz < ring.r * ring.r) {
          run.ringsHit++;
          events.push("ring");
          run.message = run.ringsHit >= SKY.RINGS.length
            ? "All rings threaded! Now land at " + SKY.ISLANDS[c.to].name + "."
            : "Ring " + run.ringsHit + " of " + SKY.RINGS.length + " — next ring lit on your compass.";
        }
      }
    }

    // Completion: stopped on the destination strip (and rings done if any).
    var dest = SKY.ISLANDS[c.to];
    var ringsDone = c.type !== "rings" || run.ringsHit >= SKY.RINGS.length;
    if (plane.onGround && plane.speed < 1.5 && SKY.onStrip(dest.strip, plane.x, plane.z) && ringsDone) {
      if (c.type === "precision") {
        var l = SKY.stripLocal(dest.strip, plane.x, plane.z);
        var inZone = Math.abs(l.along) < dest.strip.len * 0.22;
        if (!inZone) {
          run.message = "Stopped outside the marked zone — taxi into the white box to finish.";
          return;
        }
        if (run.touchImpact > 3.4) {
          run.phase = "failed";
          run.message = "Too hard a touchdown — the glass cargo shattered. Press R to retry.";
          return;
        }
      }
      var r = rateRun(run, plane);
      run.phase = "complete";
      run.rating = r.rating;
      run.earned = r.earned;
      run.message = "Contract complete! Rating " + r.rating + " — " + r.earned + " credits banked.";
      events.push("complete");
    }
  }

  // The point the pilot should steer for right now (for HUD + autopilot).
  function currentTarget(run, plane) {
    var c = run.contract;
    if (c.type === "rings" && run.ringsHit < SKY.RINGS.length) {
      var ring = SKY.RINGS[run.ringsHit];
      return { x: ring.x, y: ring.y, z: ring.z, kind: "ring" };
    }
    var dest = SKY.ISLANDS[c.to].strip;
    var ap = SKY.approachPoint(dest, dest.len * 0.9 + 700, 130);
    // far out: aim at the approach gate; close in: aim at the strip itself
    var dx = plane.x - dest.x, dz = plane.z - dest.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 1400) return { x: ap.x, y: ap.y, z: ap.z, kind: "gate" };
    return { x: dest.x, y: SKY.stripHeight(dest), z: dest.z, kind: "strip" };
  }

  SKY.CONTRACTS = CONTRACTS;
  SKY.newRun = newRun;
  SKY.stepMission = stepMission;
  SKY.currentTarget = currentTarget;
  SKY.rateRun = rateRun;
})(window.SKY);
