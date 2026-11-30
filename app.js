/* Nightglow: a night light web app.
 * No frameworks, no build step. Everything (visuals and sound) is generated in code,
 * so there are no assets to license and the whole app is a few KB.
 */
(() => {
  'use strict';

  // ---------- Settings (saved on the device) ----------
  const DEFAULTS = { mode: 'lava', color: '#ff8a3d', brightness: 60, noise: 'off', volume: 45, timer: 0, fade: 120, fadeWhat: 'both', bg: 'auto',
    lavaPreset: 'classic', lavaStyle: 'classic', lavaCount: 7, lavaSize: 100, lavaSpeed: 100, lavaPools: 0 };

  const LAVA_PRESETS = {
    classic: { lavaStyle: 'classic', lavaCount: 7, lavaSize: 100, lavaSpeed: 100, lavaPools: 0 },
    calm:    { lavaStyle: 'float',   lavaCount: 4, lavaSize: 130, lavaSpeed: 45, lavaPools: 0 },
    bubbly:  { lavaStyle: 'bubbles', lavaCount: 12, lavaSize: 70, lavaSpeed: 140, lavaPools: 0 },
    giant:   { lavaStyle: 'classic', lavaCount: 3, lavaSize: 190, lavaSpeed: 40, lavaPools: 0 },
    galaxy:  { lavaStyle: 'orbit',   lavaCount: 9, lavaSize: 85, lavaSpeed: 80, lavaPools: 0 },
  };
  const STORE_KEY = 'nightglow.settings.v1';
  const settings = { ...DEFAULTS, ...load() };

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* private mode: ignore */ }
  }

  const COLORS = [
    { name: 'Ember', hex: '#ff6a1a' },
    { name: 'Amber', hex: '#ff8a3d' },
    { name: 'Candle', hex: '#ffb35c' },
    { name: 'Sleep red', hex: '#ff2a12' },
    { name: 'Rose', hex: '#ff5e8a' },
    { name: 'Lavender', hex: '#a98bff' },
    { name: 'Ocean', hex: '#3da9ff' },
    { name: 'Mint', hex: '#4fe3b0' },
    { name: 'Moonlight', hex: '#fff1d6' },
  ];

  const BACKGROUNDS = [
    { name: 'Auto (matches light)', hex: 'auto' },
    { name: 'Black', hex: '#000000' },
    { name: 'Midnight', hex: '#0b1233' },
    { name: 'Plum', hex: '#24102e' },
    { name: 'Forest', hex: '#0a2418' },
    { name: 'Wine', hex: '#2e0c12' },
  ];

  // ---------- Elements ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('scene');
  const ctx2d = canvas.getContext('2d', { alpha: false });
  const dim = $('dim');
  const panel = $('panel');
  const hint = $('hint');

  // ---------- App state ----------
  let running = false;      // light is on
  let sleeping = false;     // timer finished
  let fadeInStart = 0;      // ms timestamp the light started fading in
  let timerEnd = 0;         // ms timestamp the sleep timer ends (0 = no timer)
  const FADE_IN_MS = 4000;

  // ======================================================================
  // Visuals
  // The scene is drawn into a tiny canvas and stretched + blurred by CSS.
  // That keeps CPU and battery use very low while giving soft, dreamy edges.
  // ======================================================================
  const GRID_W = 160;
  let GRID_H = 128;
  let img = null;

  function resize() {
    // The canvas is drawn 108% wide and 120% tall (see styles.css), so match that shape.
    const aspect = (window.innerHeight * 1.2) / Math.max(1, window.innerWidth * 1.08);
    GRID_H = Math.max(48, Math.round(GRID_W * aspect));
    canvas.width = GRID_W;
    canvas.height = GRID_H;
    img = ctx2d.createImageData(GRID_W, GRID_H);
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Lava lamp blobs. Each has its own fixed random-looking traits; settings choose
  // how many are shown, how big they are, how fast they move and how they move.
  const MAX_BLOBS = 16;
  const blobs = Array.from({ length: MAX_BLOBS }, (_, i) => ({
    x: 0.15 + 0.7 * ((i * 0.618) % 1),
    r: 0.07 + 0.05 * ((i * 0.61) % 1),
    speed: 0.035 + 0.03 * ((i * 0.73) % 1),
    phase: i * 1.7,
    wobble: 0.05 + 0.05 * ((i * 0.29) % 1),
  }));

  // Lava time only advances by the chosen speed, so changing speed never makes blobs jump.
  let lavaT = 0, lastLavaTs = 0;

  function blobPositions(t, aspect) {
    const n = Math.min(MAX_BLOBS, settings.lavaCount);
    const size = settings.lavaSize / 100;
    const out = [];
    for (let k = 0; k < n; k++) {
      const b = blobs[k];
      let x, y, r = b.r * size * (1 + 0.15 * Math.sin(t * 0.4 + b.phase));
      switch (settings.lavaStyle) {
        case 'float': // drifts gently in every direction
          x = 0.5 + 0.38 * Math.sin(t * b.speed * 1.3 + b.phase);
          y = 0.5 + 0.42 * Math.sin(t * b.speed * 0.9 + b.phase * 1.7);
          break;
        case 'bubbles': { // rises from the bottom and starts over
          const cycle = (t * b.speed * 0.8 + b.phase * 0.37) % 1.3;
          y = 1.15 - cycle;
          x = b.x + b.wobble * 0.6 * Math.sin(t * b.speed * 3 + b.phase);
          r *= 0.6 + 0.5 * Math.min(1, Math.max(0, y));
          break;
        }
        case 'orbit': { // circles the middle, merging and splitting
          const a = t * b.speed * 1.5 + (k / n) * Math.PI * 2;
          const R = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(t * b.speed * 0.7 + b.phase));
          x = 0.5 + R * Math.cos(a);
          y = 0.5 + (R * Math.sin(a)) / aspect;
          break;
        }
        default: // classic: rises and sinks like a real lava lamp
          x = b.x + b.wobble * Math.sin(t * b.speed * 2.3 + b.phase);
          y = 0.5 - 0.46 * Math.sin(t * b.speed + b.phase);
      }
      out.push({ x, y, r2: r * r });
    }
    return out;
  }

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function drawLava(ts, rgb) {
    const dt = lastLavaTs ? Math.min(0.2, (ts - lastLavaTs) / 1000) : 0;
    lastLavaTs = ts;
    lavaT += dt * (settings.lavaSpeed / 100);
    const t = lavaT + 40; // start mid-motion
    const d = img.data;
    const W = GRID_W, H = GRID_H;
    const aspect = H / W;
    const pos = blobPositions(t, aspect);
    // Optional wax pools resting along the bottom (and top) edges, 0 = none.
    const poolAmt = settings.lavaPools / 100;
    const [cr, cg, cb] = rgb;
    const [bgR, bgG, bgB] = backgroundRgb(rgb);
    let i = 0;
    for (let py = 0; py < H; py++) {
      const y = py / (H - 1);
      // Warm pools of wax resting at the bottom (and a little at the top).
      const ys = y * 1.2 - 0.1; // position on the visible screen (the canvas overhangs 10% top and bottom)
      const pool = poolAmt > 0 ? (Math.exp((ys - 1) * 12) * 1.3 + Math.exp(-ys * 18) * 0.6) * poolAmt * 1.2 : 0;
      const br = bgR, bgG2 = bgG, bb = bgB;
      for (let px = 0; px < W; px++) {
        const x = px / (W - 1);
        let f = pool;
        for (let k = 0; k < pos.length; k++) {
          const dx = x - pos[k].x;
          const dy = (y - pos[k].y) * aspect;
          f += pos[k].r2 / (dx * dx + dy * dy + 1e-4);
        }
        // Only the wax itself gives off light: no halo around the blobs.
        const wax = smooth(0.93, 1.07, f);
        const lit = wax;
        const keep = 1 - wax;
        d[i++] = br * keep + cr * lit; d[i++] = bgG2 * keep + cg * lit; d[i++] = bb * keep + cb * lit; d[i++] = 255;
      }
    }
    ctx2d.putImageData(img, 0, 0);
  }

  function backgroundRgb(rgb) {
    if (settings.bg === 'auto') return rgb.map((v) => v * 0.07);
    return hexToRgb(settings.bg);
  }

  function drawSolid(rgb) {
    ctx2d.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx2d.fillRect(0, 0, GRID_W, GRID_H);
  }

  // Smoothed random flicker for the candle effect.
  let flicker = 1, flickerTarget = 1, flickerNext = 0;
  function candleLevel(now) {
    if (now > flickerNext) {
      flickerTarget = 0.82 + Math.random() * 0.18;
      flickerNext = now + 80 + Math.random() * 220;
    }
    flicker += (flickerTarget - flicker) * 0.12;
    return flicker;
  }

  // ======================================================================
  // Fades and the sleep timer
  // ======================================================================
  const easeInOut = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

  // Returns how much of the light and of the sound to show right now (0 to 1 each).
  function fadeLevels(now) {
    const fadeIn = easeInOut((now - fadeInStart) / FADE_IN_MS);
    let fadeOut = 1;
    if (timerEnd && settings.fade > 0) {
      const remaining = timerEnd - now;
      const fadeMs = Math.min(settings.fade * 1000, settings.timer * 60000);
      fadeOut = remaining >= fadeMs ? 1 : easeInOut(remaining / fadeMs);
    }
    const w = settings.fadeWhat;
    return {
      light: fadeIn * (w === 'sound' ? 1 : fadeOut),
      sound: fadeIn * (w === 'light' ? 1 : fadeOut),
    };
  }

  function startTimer() {
    timerEnd = settings.timer > 0 ? Date.now() + settings.timer * 60000 : 0;
  }

  // iOS paints the area behind the home bar (and Safari's toolbars) with the page's
  // background color, not with our light layers. So we keep the page background set to
  // the color currently showing along the bottom edge, which hides that black bar.
  let lastEdge = '';
  function paintEdges(rgb, level) {
    let r = 0, g = 0, b = 0;
    const row = ctx2d.getImageData(0, GRID_H - 1, GRID_W, 1).data;
    for (let x = 0; x < GRID_W; x++) { r += row[x * 4]; g += row[x * 4 + 1]; b += row[x * 4 + 2]; }
    r /= GRID_W; g /= GRID_W; b /= GRID_W;
    const c = `rgb(${Math.round(r * level)},${Math.round(g * level)},${Math.round(b * level)})`;
    if (c === lastEdge) return;
    lastEdge = c;
    document.documentElement.style.backgroundColor = c;
    document.body.style.backgroundColor = c;
  }
  function resetEdges() {
    lastEdge = '';
    document.documentElement.style.backgroundColor = '#000';
    document.body.style.backgroundColor = '#000';
  }

  // ======================================================================
  // Main loop (about 30 fps is plenty for slow ambient motion)
  // ======================================================================
  let lastFrame = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!running || sleeping) return;
    if (ts - lastFrame < 33) return;
    lastFrame = ts;

    const now = Date.now();
    if (timerEnd && now >= timerEnd) { goToSleep(); return; }

    const rgb = hexToRgb(settings.color);
    let modeLevel = 1;
    if (settings.mode === 'lava') drawLava(ts, rgb);
    else {
      drawSolid(rgb);
      if (settings.mode === 'breathe') modeLevel = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin((ts / 1000) * (2 * Math.PI / 9)));
      if (settings.mode === 'candle') modeLevel = candleLevel(ts);
    }

    const fade = fadeLevels(now);
    const level = (settings.brightness / 100) * fade.light * modeLevel;
    dim.style.opacity = (1 - level).toFixed(3);
    paintEdges(rgb, level);
    audio.setLevel((settings.volume / 100) * fade.sound);

    if (!panel.classList.contains('hidden')) updateTimerStatus(now);
  }

  // ======================================================================
  // Sound: noise generated with the Web Audio API (no audio files)
  // ======================================================================
  const audio = (() => {
    let ac = null, master = null, current = null, lastLevel = -1;

    function ensure() {
      if (!ac) {
        // Let sound play even when the iPhone's silent switch is on (Safari 16.4+).
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ignore */ }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0;
        master.connect(ac.destination);
      }
      if (ac.state !== 'running') ac.resume().catch(() => {});
      return ac;
    }

    function buffer(kind, seconds = 6) {
      const len = Math.floor(ac.sampleRate * seconds);
      const buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          if (kind === 'white') d[i] = w * 0.5;
          else if (kind === 'pink') { // Paul Kellet's filter
            b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
            b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
            b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
            d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
          } else if (kind === 'brown') {
            last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5;
          } else if (kind === 'drops') {
            d[i] = 0;
          }
        }
        if (kind === 'brown') { // remove drift so the loop point doesn't click
          const drift = d[len - 1] - d[0];
          for (let i = 0; i < len; i++) d[i] -= drift * (i / len);
        }
        if (kind === 'crackle') { // fire crackles: tiny sharp pops, often in little clusters
          let t = 0;
          while (t < len - 4000) {
            t += Math.floor(-Math.log(Math.random()) * ac.sampleRate / 7);
            const cluster = Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 4) : 1;
            for (let c = 0; c < cluster && t < len - 4000; c++) {
              const dur = 30 + Math.floor(Math.random() * 300);
              const amp = 0.1 + Math.pow(Math.random(), 2.5) * 0.9;
              for (let j = 0; j < dur; j++) d[t + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (dur / 4));
              t += 200 + Math.floor(Math.random() * 2500);
            }
          }
        }
        if (kind === 'drops') { // scattered short bursts that sound like raindrops
          const count = seconds * 140;
          for (let n = 0; n < count; n++) {
            const start = Math.floor(Math.random() * (len - 2000));
            const dur = 200 + Math.floor(Math.random() * 1400);
            const amp = 0.15 + Math.random() * 0.5;
            for (let j = 0; j < dur; j++) d[start + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (dur / 5));
          }
        }
      }
      return buf;
    }

    const cache = {};
    function source(kind) {
      const s = ac.createBufferSource();
      s.buffer = cache[kind] || (cache[kind] = buffer(kind));
      s.loop = true;
      return s;
    }
    function filter(type, freq, q = 0.7) {
      const f = ac.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      return f;
    }
    function gain(v) { const g = ac.createGain(); g.gain.value = v; return g; }
    function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }

    // Repeats fn at random intervals between min and max seconds until cancelled.
    function every(min, max, fn) {
      let id = 0, live = true;
      const next = () => { if (!live) return; fn(); id = setTimeout(next, (min + Math.random() * (max - min)) * 1000); };
      id = setTimeout(next, (min * 0.3 + Math.random() * min) * 1000);
      return () => { live = false; clearTimeout(id); };
    }

    // A deep "bloop": a low tone that bends upward, like a bubble bursting in thick lava.
    function bloop(out) {
      const t = ac.currentTime + 0.02;
      const f0 = 55 + Math.random() * 60;
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * (2.2 + Math.random() * 1.5), t + 0.09 + Math.random() * 0.08);
      const g = gain(0);
      const peak = 0.35 + Math.random() * 0.45;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28 + Math.random() * 0.2);
      chain(o, filter('lowpass', 700), g, out);
      o.start(t); o.stop(t + 0.6);
      // a soft wet pop as the bubble breaks
      const n = ac.createBufferSource(); n.buffer = cache.white || (cache.white = buffer('white'));
      const ng = gain(0);
      const tp = t + 0.08 + Math.random() * 0.06;
      ng.gain.setValueAtTime(0, tp); ng.gain.linearRampToValueAtTime(peak * 0.25, tp + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.001, tp + 0.06);
      chain(n, filter('bandpass', 500 + Math.random() * 500, 2), ng, out);
      n.start(tp, Math.random() * 4); n.stop(tp + 0.1);
    }

    // A distant, gentle roll of thunder made from deep filtered noise.
    function thunder(out) {
      const t = ac.currentTime + 0.05;
      const s = ac.createBufferSource(); s.buffer = cache.brown || (cache.brown = buffer('brown'));
      const lp = filter('lowpass', 90 + Math.random() * 120);
      const g = gain(0);
      const rise = 0.6 + Math.random() * 1.8, hold = 0.5 + Math.random() * 2, fall = 4 + Math.random() * 5;
      const peak = 0.9 + Math.random() * 0.9;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + rise);
      // a couple of rumbles within the roll
      g.gain.linearRampToValueAtTime(peak * 0.6, t + rise + hold * 0.5);
      g.gain.linearRampToValueAtTime(peak * 0.9, t + rise + hold);
      g.gain.exponentialRampToValueAtTime(0.001, t + rise + hold + fall);
      chain(s, lp, g, out);
      s.start(t, Math.random() * 3); s.stop(t + rise + hold + fall + 0.2);
    }

    // Each recipe returns { out, stop: [nodes to stop], cancel?: fn that ends scheduled events }
    const recipes = {
      campfire: () => {
        const bed = source('brown'), hiss = source('pink'), crack = source('crackle'), out = gain(1);
        chain(bed, filter('lowpass', 400), gain(0.55), out);               // low roar of the flames
        chain(hiss, filter('bandpass', 1800, 0.7), gain(0.06), out);       // soft hiss
        chain(crack, filter('highpass', 700), filter('lowpass', 7000), gain(0.55), out); // crackles
        return { out, stop: [bed, hiss, crack] };
      },
      lava: () => {
        const bed = source('brown'), out = gain(1);
        chain(bed, filter('lowpass', 160), gain(0.8), out);                // deep molten rumble
        const cancel = every(0.25, 1.6, () => { bloop(out); if (Math.random() < 0.35) setTimeout(() => bloop(out), 120 + Math.random() * 200); });
        return { out, stop: [bed], cancel };
      },
      storm: () => {
        const bed = source('pink'), drops = source('drops'), wind = source('brown'), out = gain(1);
        chain(bed, filter('highpass', 300), filter('lowpass', 5000), gain(0.5), out);
        chain(drops, filter('highpass', 1200), filter('lowpass', 5500), gain(0.2), out);
        const windLp = filter('lowpass', 350);
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.05;
        const lfoAmt = gain(150); chain(lfo, lfoAmt); lfoAmt.connect(windLp.frequency);
        chain(wind, windLp, gain(0.35), out);
        const cancel = every(18, 45, () => thunder(out));
        return { out, stop: [bed, drops, wind, lfo], cancel };
      },
      white: () => { const s = source('white'); return { out: chain(s, filter('lowpass', 8000), gain(0.55)), stop: [s] }; },
      pink: () => { const s = source('pink'); return { out: chain(s, gain(0.9)), stop: [s] }; },
      brown: () => { const s = source('brown'); return { out: chain(s, gain(1.0)), stop: [s] }; },
      fan: () => {
        const a = source('brown'), b = source('pink'), out = gain(1);
        chain(a, filter('lowpass', 700), gain(0.9), out);
        chain(b, filter('bandpass', 900, 0.6), gain(0.35), out);
        return { out, stop: [a, b] };
      },
      rain: () => {
        const bed = source('pink'), drops = source('drops'), out = gain(1);
        chain(bed, filter('highpass', 350), filter('lowpass', 7000), gain(0.55), out);
        chain(drops, filter('highpass', 1200), filter('lowpass', 6000), gain(0.25), out);
        return { out, stop: [bed, drops] };
      },
      ocean: () => {
        const s = source('brown'), s2 = source('pink'), out = gain(1);
        const lp = filter('lowpass', 500);
        const swell = gain(0.55);
        // Slow LFO makes the waves swell and recede about every 10 seconds.
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.1;
        const lfoAmp = gain(0.45); chain(lfo, lfoAmp); lfoAmp.connect(swell.gain);
        const lfoFreq = gain(400); chain(lfo, lfoFreq); lfoFreq.connect(lp.frequency);
        chain(s, lp, swell, out);
        chain(s2, filter('lowpass', 1600), gain(0.12), swell);
        return { out, stop: [s, s2, lfo] };
      },
    };

    function play(kind) {
      if (!ensure()) return;
      stop();
      if (kind === 'off' || !recipes[kind]) return;
      const r = recipes[kind]();
      const fader = gain(0);
      r.out.connect(fader); fader.connect(master);
      r.stop.forEach((n) => n.start());
      fader.gain.setTargetAtTime(1, ac.currentTime, 0.6);
      current = { ...r, fader };
    }

    function stop() {
      if (!current || !ac) return;
      const old = current; current = null;
      if (old.cancel) old.cancel();
      old.fader.gain.setTargetAtTime(0, ac.currentTime, 0.3);
      setTimeout(() => { old.stop.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }); old.fader.disconnect(); }, 1500);
    }

    function setLevel(v) {
      if (!master || Math.abs(v - lastLevel) < 0.004) return;
      lastLevel = v;
      // Squared curve feels more natural for loudness.
      master.gain.setTargetAtTime(v * v, ac.currentTime, 0.15);
    }

    function suspend() { if (ac) ac.suspend().catch(() => {}); }

    return { ensure, play, stop, setLevel, suspend };
  })();

  // ======================================================================
  // Keep the screen on (Screen Wake Lock API, iOS 16.4+ / iOS 18.4+ for home-screen apps)
  // ======================================================================
  let wakeLock = null;
  async function requestWake() {
    if (!('wakeLock' in navigator)) { updateWakeStatus(); return; }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; updateWakeStatus(); });
    } catch { wakeLock = null; }
    updateWakeStatus();
  }
  function releaseWake() { if (wakeLock) wakeLock.release().catch(() => {}); wakeLock = null; updateWakeStatus(); }
  function updateWakeStatus() {
    const el = $('wakeStatus');
    if (!('wakeLock' in navigator)) el.textContent = 'Set Auto-Lock to Never';
    else el.textContent = wakeLock ? 'Screen stays on' : '';
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && running && !sleeping) { requestWake(); audio.ensure(); }
  });

  // ======================================================================
  // Turning on, sleeping, waking
  // ======================================================================
  function turnOn() {
    running = true; sleeping = false;
    $('start').hidden = true; $('sleep').hidden = true;
    fadeInStart = Date.now();
    startTimer();
    audio.ensure();
    audio.play(settings.noise);
    requestWake();
    flashHint();
  }

  function goToSleep() {
    sleeping = true;
    dim.style.opacity = '1';
    resetEdges();
    audio.setLevel(0);
    audio.stop();
    setTimeout(() => { if (sleeping) audio.suspend(); }, 2000);
    releaseWake(); // let the phone lock itself normally
    hidePanel();
    $('sleep').hidden = false;
  }

  // ---------- Controls panel ----------
  let hideTimeout = 0;
  function showPanel() {
    panel.classList.remove('hidden');
    hint.classList.remove('show');
    updateTimerStatus(Date.now());
    bumpHide();
  }
  function hidePanel() { panel.classList.add('hidden'); clearTimeout(hideTimeout); }
  function bumpHide() { clearTimeout(hideTimeout); hideTimeout = setTimeout(hidePanel, 10000); }
  function flashHint() { hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 3500); }

  function updateTimerStatus(now) {
    const el = $('timerStatus');
    if (!timerEnd) { el.textContent = ''; return; }
    const s = Math.max(0, Math.round((timerEnd - now) / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    el.textContent = 'Off in ' + (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(sec).padStart(2, '0');
  }

  function setChecked(container, attr, value) {
    container.querySelectorAll('[' + attr + ']').forEach((b) => {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(b.getAttribute(attr) === String(value)));
    });
  }

  function applyAccent() {
    document.documentElement.style.setProperty('--accent', settings.color);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#000000');
  }

  function buildSwatches() {
    const wrap = $('swatches');
    COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'swatch'; b.style.background = c.hex;
      b.dataset.color = c.hex; b.setAttribute('aria-label', c.name); b.title = c.name;
      wrap.appendChild(b);
    });
    const custom = document.createElement('label');
    custom.className = 'swatch custom'; custom.title = 'Custom color';
    custom.innerHTML = '<input type="color" aria-label="Custom color"><span class="dot"></span>';
    wrap.appendChild(custom);
    const picker = custom.querySelector('input');
    picker.value = settings.color;
    picker.addEventListener('input', () => { setColor(picker.value); });
  }

  function setColor(hex) {
    settings.color = hex; save(); applyAccent();
    $('swatches').querySelectorAll('.swatch[data-color]').forEach((s) =>
      s.setAttribute('aria-checked', String(s.dataset.color.toLowerCase() === hex.toLowerCase())));
    // If the color isn't one of the presets, show it on the custom swatch instead.
    const isPreset = COLORS.some((c) => c.hex.toLowerCase() === hex.toLowerCase());
    const custom = $('swatches').querySelector('.swatch.custom');
    if (custom) {
      custom.setAttribute('aria-checked', String(!isPreset));
      custom.style.setProperty('--custom', hex);
    }
  }

  function fadeNote() {
    const len = { 30: '30 seconds', 120: '2 minutes', 300: '5 minutes', 600: '10 minutes' }[settings.fade];
    const what = { both: 'The light and sound', light: 'The light', sound: 'The sound' }[settings.fadeWhat];
    if (!settings.fade) return 'Both turn off right when the timer ends, with no fade.';
    return `${what} will slowly fade over the last ${len}, then both turn off when the timer ends.`;
  }

  function buildBackgrounds() {
    const wrap = $('bgSwatches');
    BACKGROUNDS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'swatch small' + (c.hex === 'auto' ? ' auto' : '');
      if (c.hex !== 'auto') b.style.background = c.hex;
      b.dataset.bg = c.hex; b.setAttribute('aria-label', c.name); b.title = c.name; b.setAttribute('role', 'radio');
      if (c.hex === 'auto') b.textContent = 'A';
      wrap.appendChild(b);
    });
    const custom = document.createElement('label');
    custom.className = 'swatch small custom'; custom.title = 'Custom background';
    custom.innerHTML = '<input type="color" aria-label="Custom background color"><span class="dot"></span>';
    wrap.appendChild(custom);
    const picker = custom.querySelector('input');
    picker.value = settings.bg === 'auto' ? '#101010' : settings.bg;
    picker.addEventListener('input', () => { settings.bg = picker.value; save(); syncBackground(); });
  }

  function syncBackground() {
    const wrap = $('bgSwatches');
    let matched = false;
    wrap.querySelectorAll('[data-bg]').forEach((s) => {
      const on = s.dataset.bg.toLowerCase() === settings.bg.toLowerCase();
      matched = matched || on;
      s.setAttribute('aria-checked', String(on));
    });
    const custom = wrap.querySelector('.custom');
    custom.setAttribute('aria-checked', String(!matched));
    custom.style.setProperty('--custom', settings.bg === 'auto' ? 'transparent' : settings.bg);
  }

  function syncUI() {
    setChecked($('modeSeg'), 'data-mode', settings.mode);
    $('lavaGroup').hidden = settings.mode !== 'lava';
    setChecked($('lavaPresetSeg'), 'data-preset', settings.lavaPreset);
    setChecked($('lavaStyleSeg'), 'data-style', settings.lavaStyle);
    [['lavaCount', ''], ['lavaSize', '%'], ['lavaSpeed', '%'], ['lavaPools', '%']].forEach(([k, unit]) => {
      $(k).value = settings[k]; $(k + 'Out').textContent = settings[k] + unit;
    });
    setChecked($('noiseSeg'), 'data-noise', settings.noise);
    setChecked($('timerSeg'), 'data-timer', settings.timer);
    setChecked($('fadeSeg'), 'data-fade', settings.fade);
    setChecked($('fadeWhatSeg'), 'data-fadewhat', settings.fadeWhat);
    $('fadeWhatSeg').classList.toggle('dim', settings.fade === 0);
    $('fadeNote').textContent = fadeNote();
    syncBackground();
    $('brightness').value = settings.brightness; $('brightnessOut').textContent = settings.brightness + '%';
    $('volume').value = settings.volume; $('volumeOut').textContent = settings.volume + '%';
    setColor(settings.color);
  }

  function wire() {
    $('startBtn').addEventListener('click', turnOn);
    $('sleep').addEventListener('click', turnOn);
    canvas.addEventListener('click', () => (panel.classList.contains('hidden') ? showPanel() : hidePanel()));
    dim.style.pointerEvents = 'none';
    $('hideBtn').addEventListener('click', hidePanel);
    ['pointerdown', 'input', 'scroll'].forEach((e) => panel.addEventListener(e, bumpHide, { passive: true }));

    $('modeSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.mode; if (!v) return;
      settings.mode = v; save(); syncUI();
    });
    $('noiseSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.noise; if (!v) return;
      settings.noise = v; save(); syncUI(); audio.play(v);
    });
    $('timerSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.timer; if (v === undefined) return;
      settings.timer = Number(v); save(); syncUI(); startTimer(); updateTimerStatus(Date.now());
    });
    $('fadeSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.fade; if (v === undefined) return;
      settings.fade = Number(v); save(); syncUI();
    });
    $('fadeWhatSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.fadewhat; if (!v) return;
      settings.fadeWhat = v; save(); syncUI();
    });
    $('swatches').addEventListener('click', (e) => {
      const c = e.target.dataset && e.target.dataset.color; if (c) setColor(c);
    });
    $('lavaPresetSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.preset; if (!v || !LAVA_PRESETS[v]) return;
      Object.assign(settings, LAVA_PRESETS[v], { lavaPreset: v }); save(); syncUI();
    });
    $('lavaStyleSeg').addEventListener('click', (e) => {
      const v = e.target.dataset.style; if (!v) return;
      settings.lavaStyle = v; settings.lavaPreset = ''; save(); syncUI();
    });
    [['lavaCount', ''], ['lavaSize', '%'], ['lavaSpeed', '%'], ['lavaPools', '%']].forEach(([k, unit]) => {
      $(k).addEventListener('input', (e) => {
        settings[k] = Number(e.target.value); $(k + 'Out').textContent = settings[k] + unit;
        settings.lavaPreset = ''; setChecked($('lavaPresetSeg'), 'data-preset', ''); save();
      });
    });
    $('bgSwatches').addEventListener('click', (e) => {
      const c = e.target.dataset && e.target.dataset.bg; if (c) { settings.bg = c; save(); syncBackground(); }
    });
    $('brightness').addEventListener('input', (e) => {
      settings.brightness = Number(e.target.value); $('brightnessOut').textContent = settings.brightness + '%'; save();
    });
    $('volume').addEventListener('input', (e) => {
      settings.volume = Number(e.target.value); $('volumeOut').textContent = settings.volume + '%'; save();
    });
    window.addEventListener('resize', resize);
  }

  // ---------- Install tip and offline support ----------
  const isStandalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && !isStandalone) $('installTip').hidden = false;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  // ---------- Boot ----------
  panel.removeAttribute('hidden');
  panel.classList.add('hidden');
  resize();
  buildSwatches();
  buildBackgrounds();
  syncUI();
  wire();
  updateWakeStatus();
  requestAnimationFrame(frame);

  // Exposed for automated testing only.
  window.__nightglow = { settings, turnOn, goToSleep };
})();
