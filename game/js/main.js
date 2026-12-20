// main.js — game state, the main loop, wind, cameras and shot modes.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");

  var state = {
    screen: "title",          // title | briefing | flying | result
    plane: null,
    run: null,
    credits: 0,
    unlocked: 1,
    camera: "chase",          // chase | cockpit
    autopilot: false,
    t: 0,
    windBase: 2.2,
    message: "",
    events: []
  };

  function spawnAtStrip(islandIdx) {
    var strip = SKY.ISLANDS[islandIdx].strip;
    var p = SKY.newPlane(strip.x, strip.z, strip.hdg);
    p.y = SKY.stripHeight(strip);
    return p;
  }

  function startContract(idx) {
    var contract = SKY.CONTRACTS[idx];
    state.run = SKY.newRun(contract);
    state.plane = spawnAtStrip(contract.from);
    state.run.startFuel = state.plane.fuel;
    state.run.startHull = state.plane.hull;
    state.screen = "briefing";
    state.autopilot = false;
    state.camera = "chase";
  }

  function beginFlight() {
    if (!state.run) return;
    state.run.phase = "flying";
    state.screen = "flying";
    state.run.message = "Engines up. " + SKY.ISLANDS[state.run.contract.from].name +
      " tower clears you for takeoff.";
  }

  // Crosswind: a slow swell plus gusts, stronger on later contracts.
  function windNow() {
    var strength = state.run ? 1 + state.run.contract.id * 0.35 : 1;
    return (Math.sin(state.t * 0.13) * 2.4 + Math.sin(state.t * 0.71) * 1.3) * strength;
  }

  function handleActions() {
    var plane = state.plane, run = state.run;
    if (state.screen === "title") {
      for (var i = 0; i < 6; i++) {
        if (SKY.consumePress("Digit" + (i + 1)) && i < state.unlocked) startContract(i);
      }
      if (SKY.consumePress("Enter")) startContract(Math.min(state.unlocked - 1, 5));
      return;
    }
    if (state.screen === "briefing") {
      if (SKY.consumePress("Enter")) beginFlight();
      if (SKY.consumePress("KeyM")) state.screen = "title";
      return;
    }
    if (state.screen === "result") {
      if (SKY.consumePress("Enter") && run.phase === "complete") {
        startContract(Math.min(run.contract.id, 5));
      }
      if (SKY.consumePress("KeyR")) startContract(run.contract.id - 1);
      if (SKY.consumePress("KeyM")) state.screen = "title";
      return;
    }
    // flying
    if (SKY.consumePress("KeyG")) plane.gearDown = !plane.gearDown;
    if (SKY.consumePress("KeyF")) plane.flaps = (plane.flaps + 1) % 3;
    if (SKY.consumePress("KeyC")) state.camera = state.camera === "chase" ? "cockpit" : "chase";
    if (SKY.consumePress("KeyP")) {
      state.autopilot = !state.autopilot;
      run.message = state.autopilot ? "Autopilot engaged — sit back, captain." : "You have the controls.";
    }
    if (SKY.consumePress("KeyR")) startContract(run.contract.id - 1);
    if (SKY.consumePress("KeyM")) { state.screen = "title"; return; }
    if (plane.onGround && plane.speed < 1 && SKY.stripAt(plane.x, plane.z)) {
      if (SKY.consumePress("KeyT") && plane.fuel < 100) {
        plane.fuel = 100;
        run.message = "Tanks topped up. Fuel is free at Skyhaul strips — the clock isn't.";
      }
      if (SKY.consumePress("KeyY") && plane.hull < 100) {
        var cost = Math.round((100 - plane.hull) * 2);
        plane.hull = 100;
        run.message = "Patched and riveted (" + cost + " cr of parts, on the house this once).";
      }
    }
  }

  function tick(dt) {
    state.t += dt;
    handleActions();
    SKY.clearPresses();
    if (state.screen !== "flying" || !state.plane) return;

    var plane = state.plane, run = state.run;
    var ctl = SKY.readControls();
    if (state.autopilot) {
      ctl = SKY.autopilotControls(plane, SKY.currentTarget(run, plane),
        SKY.groundHeight(plane.x, plane.z));
      if (plane.onGround && plane.speed < 1.5 && run.phase === "flying" &&
          SKY.onStrip(SKY.ISLANDS[run.contract.to].strip, plane.x, plane.z)) {
        ctl.brake = true;
      }
    }
    plane.brake = ctl.brake;
    var groundY = Math.max(SKY.groundHeight(plane.x, plane.z), 0);
    var res = SKY.stepFlight(plane, ctl, windNow(), groundY, dt);
    if (res.landed) {
      run.touchImpact = res.impact;
      SKY.thud();
      if (plane.crashed) run.message = "That landing ended the story. Press R to retry.";
      else if (res.impact > 3.4) run.message = "Hard arrival — the hull took it. Gentler next time.";
      else run.message = "Nice touchdown. Roll out and stop on the strip.";
    }

    state.events = [];
    SKY.stepMission(run, plane, dt, state.events);
    state.events.forEach(function (e) {
      if (e === "ring") SKY.ringChime();
      if (e === "complete") {
        SKY.completeChime();
        state.credits += run.earned;
        state.unlocked = Math.max(state.unlocked, Math.min(6, run.contract.id + 1));
        state.screen = "result";
      }
    });
    if (run.phase === "failed") state.screen = "result";
    SKY.updateAudio(plane);
  }

  function draw() {
    var plane = state.plane || spawnAtStrip(0);
    var run = state.run;
    var cam = SKY.drawWorld(ctx, plane, run, state.camera, state.t);
    if (state.screen === "title") SKY.drawTitle(ctx, state.credits, state.unlocked);
    else if (state.screen === "briefing") { SKY.drawHud(ctx, plane, run, cam, false, state.credits); SKY.drawBriefing(ctx, run); }
    else if (state.screen === "result") { SKY.drawHud(ctx, plane, run, cam, state.autopilot, state.credits); SKY.drawResult(ctx, run, state.credits); }
    else SKY.drawHud(ctx, plane, run, cam, state.autopilot, state.credits);
  }

  // --- deterministic screenshot scenes ---------------------------------------
  function applyShot(n) {
    var p, ap;
    if (n === 1) {           // cover: chase view on approach, runway + sunset ahead
      startContract(0); beginFlight();
      p = state.plane;
      ap = SKY.approachPoint(SKY.ISLANDS[1].strip, 760, 95);
      p.x = ap.x + Math.cos(ap.heading) * 95;   // offset so the strip reads beside the plane
      p.z = ap.z + Math.sin(ap.heading) * 95;
      p.y = ap.y; p.heading = ap.heading - 0.055;
      p.speed = 58; p.throttle = 0.62; p.onGround = false; p.gearDown = true; p.flaps = 1;
      p.roll = 0.08; p.pitch = -0.03;
      state.run.message = "Kite Cay in sight — freight's nearly home.";
    } else if (n === 2) {    // cockpit, instruments lit, strip in the windscreen
      startContract(0); beginFlight();
      p = state.plane;
      ap = SKY.approachPoint(SKY.ISLANDS[1].strip, 480, 52);
      p.x = ap.x; p.z = ap.z; p.y = ap.y; p.heading = ap.heading;
      p.speed = 47; p.throttle = 0.5; p.onGround = false; p.gearDown = true; p.flaps = 2;
      p.pitch = -0.06;
      state.camera = "cockpit";
      state.run.message = "Final approach, Kite Cay. Gear down, flaps full.";
    } else if (n === 3) {    // ring course mid-run
      startContract(5); beginFlight();
      p = state.plane;
      var ring = SKY.RINGS[4];
      p.heading = Math.atan2(ring.x - SKY.RINGS[3].x, -(ring.z - SKY.RINGS[3].z));
      p.x = ring.x - Math.sin(p.heading) * 420;
      p.z = ring.z + Math.cos(p.heading) * 420;
      p.y = ring.y + 8;
      p.speed = 70; p.throttle = 0.8; p.onGround = false; p.gearDown = false; p.roll = 0.18;
      state.run.ringsHit = 4;
      state.run.message = "Ring 5 of 8 — Grand Circuit, halfway home.";
    } else if (n === 4) {    // landing flare over the short strip
      startContract(3); beginFlight();
      p = state.plane;
      ap = SKY.approachPoint(SKY.ISLANDS[2].strip, 380, 24);
      p.x = ap.x + Math.cos(ap.heading) * 58;
      p.z = ap.z + Math.sin(ap.heading) * 58;
      p.y = ap.y; p.heading = ap.heading - 0.07;
      p.speed = 33; p.throttle = 0.22; p.onGround = false; p.gearDown = true; p.flaps = 2;
      p.pitch = 0.02;
      state.run.message = "Flare… hold it… the white box is yours.";
    }
    state.t = 12.5;
  }

  var shotParam = new URLSearchParams(location.search).get("shot");
  if (shotParam) {
    applyShot(parseInt(shotParam, 10));
    draw();
    window.__shotReady = true;
  }

  SKY.attachInput();
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shotParam) { tick(dt); draw(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Hooks for the headless self-test.
  window.SKYHAUL = {
    state: state,
    startContract: startContract,
    beginFlight: beginFlight,
    setAutopilot: function (on) { state.autopilot = !!on; },
    step: function (dt) { tick(dt); }
  };
})(window.SKY);
