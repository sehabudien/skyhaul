// audio.js — generated engine, wind and chime sounds (no audio files).
window.SKY = window.SKY || {};
(function (SKY) {
  "use strict";

  var ctx = null, engineOsc = null, engineGain = null, windSrc = null, windGain = null;

  function ensureAudio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    var engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    // wind: looped filtered noise
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSrc.start();
    return true;
  }

  function updateAudio(plane) {
    if (!ctx) return;
    var t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(45 + plane.throttle * 85, t, 0.08);
    engineGain.gain.setTargetAtTime(plane.crashed ? 0 : 0.015 + plane.throttle * 0.05, t, 0.1);
    var windAmt = plane.onGround ? 0 : Math.min(0.09, plane.speed / 1400);
    windGain.gain.setTargetAtTime(windAmt, t, 0.15);
  }

  function chime(freq, dur) {
    if (!ensureAudio()) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  function ringChime() { chime(880, 0.35); setTimeout(function () { chime(1318, 0.3); }, 90); }
  function completeChime() {
    [523, 659, 784, 1046].forEach(function (f, i) {
      setTimeout(function () { chime(f, 0.4); }, i * 110);
    });
  }
  function thud() { chime(70, 0.25); }

  SKY.ensureAudio = ensureAudio;
  SKY.updateAudio = updateAudio;
  SKY.ringChime = ringChime;
  SKY.completeChime = completeChime;
  SKY.thud = thud;
})(window.SKY);
