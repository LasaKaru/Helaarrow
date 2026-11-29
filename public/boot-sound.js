// The boot screen's sound (with boot.js, before the game's scripts arrive): a bow drawn and loosed, the arrow's
// rush through the air, and a temple bell blooming into a rising sparkle, about three and a half seconds,
// light but clear. A softer two-note chime when the bar reaches 100%. All made here (Web Audio), nothing to download.
// It plays at once in the desktop build; a browser lets it play only after the first click or key, so there it
// plays on that if the boot screen is still up. Silent at zero volume and in automated runs.
(function () {
  /** A rough room: two filtered echoes that give the bell and the sparkle their air. */
  function room(ctx, out) {
    var bus = ctx.createGain();
    bus.connect(out);
    var wet = ctx.createGain();
    wet.gain.value = 0.32;
    wet.connect(out);
    [0.23, 0.37].forEach(function (t, i) {
      var d = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
      d.delayTime.value = t;
      fb.gain.value = 0.42;
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      pan.pan.value = i ? 0.45 : -0.45;
      bus.connect(d);
      d.connect(lp).connect(fb).connect(d);
      lp.connect(pan).connect(wet);
    });
    return bus;
  }

  function noise(ctx, seconds) {
    var b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /** One decaying tone: sine (or `type`) at f, peak `g`, `decay` seconds, from time t. */
  function tone(ctx, dest, f, g, t, decay, type, attack) {
    var o = ctx.createOscillator(), a = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = f;
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(g, t + (attack || 0.004));
    a.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(a).connect(dest);
    o.start(t);
    o.stop(t + decay + 0.05);
    return o;
  }

  /** The sting, from time t into `out`. */
  function sting(ctx, out, t) {
    var bus = room(ctx, out);
    // The bow: a low string plucked, its pitch settling as it stills.
    var str = ctx.createOscillator(), sg = ctx.createGain(), sf = ctx.createBiquadFilter();
    str.type = 'sawtooth';
    str.frequency.setValueAtTime(104, t);
    str.frequency.exponentialRampToValueAtTime(92, t + 0.3);
    sf.type = 'lowpass';
    sf.frequency.setValueAtTime(2200, t);
    sf.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.exponentialRampToValueAtTime(0.32, t + 0.005);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    str.connect(sf).connect(sg).connect(bus);
    str.start(t);
    str.stop(t + 0.6);
    tone(ctx, bus, 92, 0.18, t, 0.5, 'triangle');
    // The arrow: air rushing past, rising and crossing from left to right.
    var w = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain(), wp = ctx.createStereoPanner();
    w.buffer = noise(ctx, 1);
    wf.type = 'bandpass';
    wf.Q.value = 1.4;
    wf.frequency.setValueAtTime(450, t + 0.08);
    wf.frequency.exponentialRampToValueAtTime(3600, t + 0.7);
    wg.gain.setValueAtTime(0.0001, t + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.22, t + 0.52);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.76);
    wp.pan.setValueAtTime(-0.7, t + 0.08);
    wp.pan.linearRampToValueAtTime(0.6, t + 0.76);
    w.connect(wf).connect(wg).connect(wp).connect(bus);
    w.start(t + 0.08);
    w.stop(t + 0.8);
    // The bloom: a temple bell (inharmonic partials, a slow beat between two close tones) over a warm low swell.
    var b = t + 0.74, f0 = 329.63;
    [[1, 0.3, 3.4], [1.003, 0.16, 3.0], [2.0, 0.1, 2.4], [2.76, 0.15, 2.0], [5.4, 0.06, 1.2], [8.93, 0.03, 0.8]].forEach(function (p) {
      tone(ctx, bus, f0 * p[0], p[1], b, p[2]);
    });
    var hit = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
    hit.buffer = noise(ctx, 0.1);
    hf.type = 'highpass';
    hf.frequency.value = 2500;
    hg.gain.setValueAtTime(0.12, b);
    hg.gain.exponentialRampToValueAtTime(0.0001, b + 0.06);
    hit.connect(hf).connect(hg).connect(bus);
    hit.start(b);
    tone(ctx, out, 82.41, 0.2, b, 2.8, 'sine', 0.22);
    tone(ctx, out, 123.47, 0.08, b + 0.05, 2.4, 'sine', 0.3);
    // The sparkle: E, G sharp, B, E rising quickly, ringing into the room.
    [659.25, 830.61, 987.77, 1318.51].forEach(function (f, i) {
      tone(ctx, bus, f, 0.055, b + 0.12 + i * 0.085, 1.1);
    });
  }

  /** The bar is full: a soft two-note chime. */
  function ready(ctx, out, t) {
    var bus = room(ctx, out);
    tone(ctx, bus, 987.77, 0.05, t, 1.0);
    tone(ctx, bus, 1318.51, 0.06, t + 0.12, 1.3);
  }

  window.__bootSound = { sting: sting, ready: ready };

  var s = {};
  try { s = JSON.parse(localStorage.getItem('helarrow.settings.v1') || '{}') || {}; } catch (e) { s = {}; }
  var vol = (typeof s.masterVolume === 'number' ? s.masterVolume : 0.65) * (typeof s.sfxVolume === 'number' ? s.sfxVolume : 0.75);
  if (vol <= 0.001 || navigator.webdriver) return;
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  var ctx;
  try { ctx = new Ctx(); } catch (e) { return; }
  var limit = ctx.createDynamicsCompressor(), master = ctx.createGain();
  limit.threshold.value = -14;
  limit.ratio.value = 4;
  master.gain.value = Math.min(1, vol * 1.1);
  master.connect(limit).connect(ctx.destination);
  var root = document.getElementById('boot'), played = false, chimed = false;
  function play() {
    if (played || !root || !root.isConnected || root.classList.contains('gone')) return;
    played = true;
    sting(ctx, master, ctx.currentTime + 0.05);
  }
  function tryStart() { if (ctx.state === 'running') play(); else ctx.resume().then(play, function () {}); }
  tryStart();
  // A browser waits for the player: the first click or key while the boot screen is up.
  function gesture() {
    removeEventListener('pointerdown', gesture, true);
    removeEventListener('keydown', gesture, true);
    tryStart();
  }
  addEventListener('pointerdown', gesture, true);
  addEventListener('keydown', gesture, true);
  (function watch() {
    if (played && !chimed && window.__bootFull) {
      chimed = true;
      ready(ctx, master, ctx.currentTime + 0.02);
    }
    if (root && root.isConnected) return requestAnimationFrame(watch);
    // The boot screen is gone: let the last notes ring out, then free the audio device.
    setTimeout(function () { ctx.close().catch(function () {}); }, 4000);
  })();
})();
