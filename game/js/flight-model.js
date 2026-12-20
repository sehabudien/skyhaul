// flight-model.js — aircraft state and the physics of one tick of flight.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  var GRAVITY_PULL = 9.8;        // sink tendency when lift is short
  var MAX_SPEED = 92;            // m/s at full throttle, clean
  var STALL_SPEED = 26;          // m/s, flaps up
  var STALL_SPEED_FLAPS = 20;    // m/s, flaps down

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function newPlane(x, z, headingDeg) {
    return {
      x: x, y: 0, z: z,                 // metres; y is altitude above sea
      heading: headingDeg * Math.PI / 180,
      pitch: 0, roll: 0,                // radians, pitch up positive
      speed: 0,                         // m/s
      throttle: 0,                      // 0..1
      flaps: 0,                         // 0, 1, 2 stages
      gearDown: true,
      fuel: 100,                        // percent
      hull: 100,                        // percent
      vy: 0,                            // vertical speed m/s
      onGround: true,
      stalled: false,
      buffet: 0,                        // 0..1 shake amount
      crashed: false,
      brake: false
    };
  }

  // wind: lateral gust in m/s, positive pushes the plane to its right.
  function stepFlight(p, ctl, wind, groundY, dt) {
    if (p.crashed) { p.speed = 0; return { landed: false, impact: 0 }; }

    // --- throttle and speed -------------------------------------------------
    p.throttle = clamp(p.throttle + ctl.throttleDelta * dt * 0.7, 0, 1);
    if (p.fuel <= 0) p.throttle = 0;
    var dragFactor = 1 - p.flaps * 0.16 - (p.gearDown ? 0.08 : 0);
    var targetSpeed = p.throttle * MAX_SPEED * dragFactor;
    if (p.onGround) {
      var accel = p.throttle * 14 - p.speed * 0.22 - (p.brake ? 16 : 0);
      p.speed = Math.max(0, p.speed + accel * dt);
    } else {
      // gravity trades speed for height and back
      var energy = -Math.sin(p.pitch) * GRAVITY_PULL * 1.6;
      p.speed += ((targetSpeed - p.speed) * 0.35 + energy) * dt;
      p.speed = clamp(p.speed, 0, 130);
    }

    // --- attitude -----------------------------------------------------------
    var authority = clamp(p.speed / 55, 0.25, 1);   // controls bite with speed
    p.roll += ctl.roll * 2.4 * authority * dt;
    p.roll -= p.roll * 1.8 * dt;                    // roll settles back
    p.roll = clamp(p.roll, -1.15, 1.15);
    p.pitch += ctl.pitch * 0.85 * authority * dt;
    p.pitch -= p.pitch * 0.55 * dt;
    p.pitch = clamp(p.pitch, -0.55, 0.5);

    // --- stall --------------------------------------------------------------
    var stallAt = p.flaps > 0 ? STALL_SPEED_FLAPS : STALL_SPEED;
    p.stalled = !p.onGround && p.speed < stallAt;
    p.buffet = p.stalled ? clamp((stallAt - p.speed) / 12, 0.2, 1) : 0;
    if (p.stalled) {
      p.pitch -= 0.9 * dt;                          // nose drops
      p.roll += Math.sin(performance.now() / 90) * 0.5 * dt;
    }

    // --- turn and climb -----------------------------------------------------
    if (!p.onGround) {
      var turnRate = Math.sin(p.roll) * 0.55 * clamp(p.speed / 60, 0.4, 1.2)
                   + ctl.rudder * 0.25;
      p.heading += turnRate * dt;
    } else {
      // nosewheel steering: a little authority even at taxi speed
      p.heading += ctl.rudder * clamp(0.25 + p.speed / 18, 0.25, 1) * 0.7 * dt;
    }

    var lift = clamp(p.speed / 48, 0, 1.35) * (1 + p.flaps * 0.12);
    var climb = Math.sin(p.pitch) * p.speed * 0.9 * lift;
    var sink = (1 - clamp(lift, 0, 1)) * GRAVITY_PULL * 1.4;
    // ground effect: a cushion of air in the last few metres
    var heightAbove = p.y - groundY;
    if (!p.onGround && heightAbove < 7 && heightAbove > 0) sink *= 0.45;
    p.vy = p.onGround ? 0 : climb - sink;

    // --- move ---------------------------------------------------------------
    var fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
    var rx = Math.cos(p.heading), rz = Math.sin(p.heading);
    p.x += (fx * p.speed + rx * wind) * dt;
    p.z += (fz * p.speed + rz * wind) * dt;
    if (p.onGround) {
      p.y = groundY;
      // rotate: enough speed and a pull lifts the nose off
      if (p.speed > stallAt + 4 && ctl.pitch > 0.25) {
        p.onGround = false;
        p.vy = 2.5;
      }
    } else {
      p.y += p.vy * dt;
    }

    // --- fuel ---------------------------------------------------------------
    if (!p.onGround || p.throttle > 0.05) {
      // tuned so a long contract is flyable on one tank, but full-throttle
      // climbs and headwind detours still make the gauge a real decision
      p.fuel = Math.max(0, p.fuel - dt * (0.05 + p.throttle * 0.22));
    }

    // --- touchdown ----------------------------------------------------------
    var landed = false, impact = 0;
    if (!p.onGround && p.y <= groundY) {
      p.y = groundY;
      landed = true;
      impact = Math.abs(p.vy);
      var gearOk = p.gearDown;
      var gentle = impact < 3.2 && Math.abs(p.roll) < 0.35 && p.speed > stallAt - 6;
      if (!gearOk) {
        p.hull -= 34;                       // belly landing tears the skin
      } else if (!gentle) {
        p.hull -= clamp((impact - 3) * 7, 4, 45);
      }
      if (impact > 11 || p.hull <= 0) {
        p.crashed = true;
        p.hull = Math.max(0, p.hull);
      }
      p.onGround = true;
      p.vy = 0;
      p.pitch = 0;
      p.roll = 0;
    }
    return { landed: landed, impact: impact };
  }

  SKY.newPlane = newPlane;
  SKY.stepFlight = stepFlight;
  SKY.clamp = clamp;
  SKY.STALL_SPEED = STALL_SPEED;
})(window.SKY);
