/**
 * Procedural Web Audio Synthesizer — Bonsai Terrace Soundscape
 * No external audio files required; unlocks gracefully on first interaction.
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  let ctx = null;
  let masterGain = null;
  let humOsc = null;
  let humOsc2 = null;
  let humGain = null;
  let zoneOsc = null;
  let zoneGain = null;
  let muted = false;
  let ready = false;
  let lastTickTime = 0;

  function ensureInit() {
    if (ready) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.6;
      masterGain.connect(ctx.destination);

      // Warm subtle thermal hum (scales smoothly with temperature)
      humOsc = ctx.createOscillator();
      humOsc.type = 'sine';
      humOsc.frequency.value = 110;

      humOsc2 = ctx.createOscillator();
      humOsc2.type = 'triangle';
      humOsc2.frequency.value = 165;

      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 340;

      humGain = ctx.createGain();
      humGain.gain.value = 0;

      humOsc.connect(humFilter);
      humOsc2.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(masterGain);
      humOsc.start();
      humOsc2.start();

      // Gentle singing resonance when the strip enters the threshold window
      zoneOsc = ctx.createOscillator();
      zoneOsc.type = 'sine';
      zoneOsc.frequency.value = 523.25; // C5
      zoneGain = ctx.createGain();
      zoneGain.gain.value = 0;
      zoneOsc.connect(zoneGain);
      zoneGain.connect(masterGain);
      zoneOsc.start();

      ready = true;
    } catch (_err) {
      ready = false;
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  /**
   * Update continuous ambient synthesis from live thermal state.
   */
  function updateThermalAudio(temp, zone, bendSpeed, latched) {
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, (temp - 20) / 95));

    // Soft glowing furnace/thermal resonance
    const baseFreq = 92 + ratio * 115;
    humOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    humOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.08);
    const targetHum = latched ? 0.015 : 0.004 + ratio * 0.038;
    humGain.gain.setTargetAtTime(targetHum, now, 0.1);

    // Threshold harmonic anticipation tone
    if (!latched && zone === 'threshold') {
      zoneOsc.frequency.setTargetAtTime(523.25, now, 0.06);
      zoneGain.gain.setTargetAtTime(0.055, now, 0.09);
    } else if (!latched && zone === 'overbent') {
      zoneOsc.frequency.setTargetAtTime(311.13, now, 0.06); // slightly tense Eb4
      zoneGain.gain.setTargetAtTime(0.025, now, 0.12);
    } else {
      zoneGain.gain.setTargetAtTime(0, now, 0.12);
    }

    // Delicate metallic micro-tick as the bimetallic strip flexes noticeably
    if (Math.abs(bendSpeed) > 10 && now - lastTickTime > 0.19) {
      lastTickTime = now;
      playBendTick(ratio, bendSpeed > 0);
    }
  }

  function playBendTick(ratio, heating) {
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const f = (heating ? 760 : 540) + ratio * 380;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.045);

    g.gain.setValueAtTime(0.018, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Soft chime when crossing INTO the threshold zone.
   */
  function playThresholdEnter() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, now); // E5
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  /**
   * Crisp brass Circuit Latch mechanical snap + serene Japanese pentatonic chord!
   */
  function playLatchSnap() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;

    // 1. Short crisp mechanical click transient
    const clickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
    const data = clickBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.007));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = clickBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 2.4;
    const ng = ctx.createGain();
    ng.gain.value = 0.28;
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(masterGain);
    noise.start(now);

    // 2. Resonant brass clack body
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(290, now);
    body.frequency.exponentialRampToValueAtTime(98, now + 0.14);
    bg.gain.setValueAtTime(0.24, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    body.connect(bg);
    bg.connect(masterGain);
    body.start(now);
    body.stop(now + 0.2);

    // 3. Pentatonic singing-bowl lantern chord (C5, D5, E5, G5, C6)
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + 0.06 + idx * 0.09;
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, start);
      og.gain.setValueAtTime(0.0001, start);
      og.gain.linearRampToValueAtTime(0.095 - idx * 0.01, start + 0.03);
      og.gain.exponentialRampToValueAtTime(0.0001, start + 1.85);
      o.connect(og);
      og.connect(masterGain);
      o.start(start);
      o.stop(start + 1.9);
    });
  }

  /**
   * Intermediate sequential latch chime (Phase 2 Target ① -> unlocks amber barrier).
   */
  function playStepActivate() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;

    // Crisp relay click
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(340, now);
    body.frequency.exponentialRampToValueAtTime(140, now + 0.1);
    bg.gain.setValueAtTime(0.2, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    body.connect(bg);
    bg.connect(masterGain);
    body.start(now);
    body.stop(now + 0.15);

    // Ascending 2-note chime + crystalline barrier release sparkle
    [523.25, 659.25, 880].forEach((freq, idx) => {
      const start = now + 0.04 + idx * 0.085;
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = idx === 2 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(freq, start);
      og.gain.setValueAtTime(0.0001, start);
      og.gain.linearRampToValueAtTime(0.09, start + 0.025);
      og.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
      o.connect(og);
      og.connect(masterGain);
      o.start(start);
      o.stop(start + 0.8);
    });
  }

  /**
   * Soft amber crystalline thump when pressing against a closed barrier.
   */
  function playBarrierBump() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(118, now + 0.14);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.18);
  }

  /**
   * Soft shimmer chime when toggling thermal spectrum phase (Cyan / Amber / Red).
   */
  function playPhaseShift(phaseId) {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const freqMap = { cyan: 587.33, amber: 440, red: 349.23 };
    const f = freqMap[phaseId] || 440;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.92, now);
    o.frequency.exponentialRampToValueAtTime(f, now + 0.08);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.25);
  }

  /**
   * Sharp dissonant metallic buzz when contacting an incorrect colour barrier!
   */
  function playMismatchBump() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    [168, 224].forEach((freq) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.22);
      g.gain.setValueAtTime(0.085, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      o.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      o.start(now);
      o.stop(now + 0.26);
    });
  }

  /**
   * Soft organic hollow wooden knock when brushing a bonsai branch obstacle.
   */
  function playWoodKnock() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(245, now);
    o.frequency.exponentialRampToValueAtTime(102, now + 0.08);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.11);
  }

  /**
   * Subtle rhythmic clock tick during the final seconds of a countdown timer.
   */
  function playCountdownTick(urgent) {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = urgent ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(urgent ? 980 : 720, now);
    o.frequency.exponentialRampToValueAtTime(urgent ? 640 : 480, now + 0.055);
    g.gain.setValueAtTime(urgent ? 0.095 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.08);
  }

  /**
   * Soft descending bell when the countdown expires.
   */
  function playTimerExpired() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    [392.0, 293.66].forEach((freq, i) => {
      const start = now + i * 0.14;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      o.connect(g);
      g.connect(masterGain);
      o.start(start);
      o.stop(start + 0.6);
    });
  }

  /**
   * Gentle reset chime when unlatching or replaying.
   */
  function playUnlatch() {
    ensureInit();
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(440, now);
    o.frequency.exponentialRampToValueAtTime(293.66, now + 0.18);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    o.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.25);
  }

  BG.Audio = {
    ensureInit,
    setMuted,
    isMuted,
    updateThermalAudio,
    playThresholdEnter,
    playStepActivate,
    playBarrierBump,
    playPhaseShift,
    playMismatchBump,
    playWoodKnock,
    playCountdownTick,
    playTimerExpired,
    playLatchSnap,
    playUnlatch,
  };
})(window.BonsaiGame);
