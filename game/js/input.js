// input.js — keyboard state, one-shot key actions and the autopilot.
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  var keys = {};
  var pressed = {};   // one-shot: true for the tick after keydown

  function attachInput() {
    window.addEventListener("keydown", function (e) {
      if (!keys[e.code]) pressed[e.code] = true;
      keys[e.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
      SKY.ensureAudio();
    });
    window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  }

  function readControls() {
    var pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (keys.ArrowUp || keys.KeyS) pitch -= 1;      // push: nose down
    if (keys.ArrowDown || keys.KeyW) pitch += 1;    // pull: nose up
    if (keys.ArrowLeft || keys.KeyA) roll -= 1;
    if (keys.ArrowRight || keys.KeyD) roll += 1;
    if (keys.KeyQ) rudder -= 1;
    if (keys.KeyE) rudder += 1;
    if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) throttleDelta += 1;
    if (keys.ControlLeft || keys.ControlRight || keys.Minus) throttleDelta -= 1;
    return {
      pitch: pitch, roll: roll, rudder: rudder,
      throttleDelta: throttleDelta,
      brake: !!keys.Space
    };
  }

  function consumePress(code) {
    if (pressed[code]) { pressed[code] = false; return true; }
    return false;
  }

  function clearPresses() { pressed = {}; }

  // --- autopilot -------------------------------------------------------------
  // A plain proportional controller: steer to the target, hold a safe
  // altitude en route, then fly a stabilised approach and flare.
  function angleWrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function autopilotControls(plane, target, groundY) {
    var ctl = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, brake: false };
    var dx = target.x - plane.x, dz = target.z - plane.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    var wantHeading = Math.atan2(dx, -dz);
    var err = angleWrap(wantHeading - plane.heading);

    if (plane.onGround) {
      if (target.kind === "strip" && dist < 700) {
        // rollout / taxi: cap the speed, steer for the strip centre, and
        // stop on the strip so the contract can complete
        ctl.rudder = SKY.clamp(err * 1.6, -1, 1);
        if (dist < 200) { ctl.brake = true; ctl.throttleDelta = -1; }
        else ctl.throttleDelta = plane.speed < 9 ? 1 : -1;
        if (plane.speed > 12) ctl.brake = true;
        return ctl;
      }
      // taxi-turn onto the departure heading while the roll builds speed,
      // then rotate once fast and roughly aligned
      ctl.rudder = SKY.clamp(err * 1.6, -1, 1);
      ctl.throttleDelta = 1;
      if (plane.speed > 34 && Math.abs(err) < 0.7) ctl.pitch = 0.85;
      return ctl;
    }

    var landing = target.kind === "strip";
    var cruiseAlt = landing ? Math.max(target.y + 25, groundY + 30) : target.y;
    var altErr = cruiseAlt - plane.y;
    if (!landing && dist > 900) altErr = Math.max(altErr, 60); // stay high en route

    ctl.roll = SKY.clamp(err * 1.5 - plane.roll * 1.1, -1, 1);
    ctl.pitch = SKY.clamp(altErr * 0.012 - plane.pitch * 0.9, -1, 1);

    var wantSpeed = landing ? 38 : 72;
    if (landing && dist < 500) wantSpeed = 34;
    if (plane.speed < wantSpeed - 3) ctl.throttleDelta = 1;
    else if (plane.speed > wantSpeed + 4) ctl.throttleDelta = -1;

    if (landing) {
      // stabilised descent: aim to cross the threshold low and slow
      var slopeAlt = target.y + dist * 0.09;
      ctl.pitch = SKY.clamp((slopeAlt - plane.y) * 0.02 - plane.pitch * 0.8, -1, 1);
      if (plane.y - groundY < 9 && plane.vy < -1.6) ctl.pitch = 0.55; // flare
      if (plane.y - groundY < 2.5) ctl.throttleDelta = -1;              // chop power
    }
    return ctl;
  }

  SKY.attachInput = attachInput;
  SKY.readControls = readControls;
  SKY.consumePress = consumePress;
  SKY.clearPresses = clearPresses;
  SKY.autopilotControls = autopilotControls;
  SKY.angleWrap = angleWrap;
})(window.SKY);
