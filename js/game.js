/**
 * Phase 1: First Bend — Main Game Controller & Loop
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  const C = BG.CONSTANTS;
  const P = BG.Physics;
  const A = BG.Audio;
  const R = BG.Renderer;

  let canvas, ctx;
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  let lastTime = 0;
  let elapsedAnim = 0;

  // Input flags
  const keys = { up: false, down: false, shift: false };
  const btnHold = { up: false, down: false };

  // DOM refs
  let dom = {};

  // Simulation state
  const state = {
    mode: 'title',            // 'title' | 'playing' | 'complete' | 'sandbox'
    targetTemp: C.T_AMBIENT,  // Desired heater setpoint (°C)
    stripTemp: C.T_AMBIENT,   // True strip temperature with thermal lag (°C)
    displayTemp: C.T_AMBIENT, // Visually rendered bend angle with micro-spring (°C)
    displayVel: 0,
    latched: false,
    latchAnim: 0,             // 0 open -> 1 snapped shut
    latchHoldProgress: 0,     // 0..1 dwell fill inside threshold
    lanternGlow: 0,           // 0 dark -> 1 warm illuminated lantern
    lastZone: 'cool',

    // Onboarding & interaction flags
    hasInteracted: false,
    stepBent: false,
    stepReachedZone: false,
    draggingStrip: false,
    hoveringStrip: false,
    showScienceOverlay: false,

    // Metrics
    runTime: 0,
    peakTemp: C.T_AMBIENT,
    latchedTemp: C.T_CENTER,
    overshootCount: 0,
    wasOverbent: false,

    particles: P.createParticles(),
  };

  function cacheDom() {
    dom = {
      titleOverlay: document.getElementById('title-overlay'),
      hud: document.getElementById('hud'),
      completeOverlay: document.getElementById('complete-overlay'),
      startBtn: document.getElementById('start-btn'),
      replayBtn: document.getElementById('replay-btn'),
      sandboxBtn: document.getElementById('sandbox-btn'),
      resetBtn: document.getElementById('reset-btn'),
      scienceBtn: document.getElementById('science-btn'),
      muteBtn: document.getElementById('mute-btn'),
      tempSlider: document.getElementById('temp-slider'),
      tempReadout: document.getElementById('temp-readout'),
      zoneBadge: document.getElementById('zone-badge'),
      heatBtn: document.getElementById('heat-btn'),
      coolBtn: document.getElementById('cool-btn'),
      latchBtn: document.getElementById('latch-btn'),
      step1: document.getElementById('step-bend'),
      step2: document.getElementById('step-zone'),
      step3: document.getElementById('step-latch'),
      meterFill: document.getElementById('meter-fill'),
      statTemp: document.getElementById('stat-temp'),
      statTime: document.getElementById('stat-time'),
      statPeak: document.getElementById('stat-peak'),
      statPrecision: document.getElementById('stat-precision'),
      completeBadge: document.getElementById('complete-badge'),
      sandboxBanner: document.getElementById('sandbox-banner'),
      unlatchBtn: document.getElementById('unlatch-btn'),
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));

    // Fit full 1280x720 stage cleanly with zero cropping (gentle sky-matching fill outside)
    const scaleX = rect.width / C.WORLD_W;
    const scaleY = rect.height / C.WORLD_H;
    const scale = Math.min(scaleX, scaleY);
    const ox = (rect.width - C.WORLD_W * scale) * 0.5;
    const oy = (rect.height - C.WORLD_H * scale) * 0.5;

    view = { scale, ox, oy, dpr, cssW: rect.width, cssH: rect.height };
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - view.ox) / view.scale;
    const y = (clientY - rect.top - view.oy) / view.scale;
    return { x, y };
  }

  function startGame() {
    A.ensureInit();
    resetPhase('playing');
  }

  function resetPhase(nextMode) {
    state.mode = nextMode || 'playing';
    state.targetTemp = C.T_AMBIENT;
    state.stripTemp = C.T_AMBIENT;
    state.displayTemp = C.T_AMBIENT;
    state.displayVel = 0;
    state.latched = false;
    state.latchAnim = 0;
    state.latchHoldProgress = 0;
    state.lanternGlow = 0;
    state.lastZone = 'cool';
    state.hasInteracted = false;
    state.stepBent = false;
    state.stepReachedZone = false;
    state.draggingStrip = false;
    state.runTime = 0;
    state.peakTemp = C.T_AMBIENT;
    state.latchedTemp = C.T_CENTER;
    state.overshootCount = 0;
    state.wasOverbent = false;

    dom.tempSlider.value = String(C.T_AMBIENT);
    syncOverlays();
    syncHUD();
  }

  function enterSandbox() {
    state.mode = 'sandbox';
    syncOverlays();
    syncHUD();
  }

  function unlatchInSandbox() {
    if (!state.latched) return;
    state.latched = false;
    state.latchHoldProgress = 0;
    A.playUnlatch();
    syncHUD();
  }

  function attemptManualLatch() {
    if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
    if (state.latched) return;
    const zone = P.getZone(state.displayTemp);
    if (zone === 'threshold') {
      completeLatch();
    }
  }

  function completeLatch() {
    if (state.latched) return;
    state.latched = true;
    state.latchHoldProgress = 1;
    state.latchedTemp = state.displayTemp;
    // Gently center the locked strip cleanly into the brass jaws
    state.targetTemp = C.T_CENTER;

    const latch = P.getLatchGeometry();
    P.spawnCelebrationBurst(state.particles, latch.center.x, latch.center.y);
    P.spawnCelebrationBurst(state.particles, C.LANTERN_POS.x, C.LANTERN_POS.y - 20);
    A.playLatchSnap();

    if (state.mode === 'playing') {
      setTimeout(() => {
        if (state.latched && state.mode === 'playing') {
          state.mode = 'complete';
          populateCompleteStats();
          syncOverlays();
        }
      }, 1250);
    }
    syncHUD();
  }

  function populateCompleteStats() {
    const err = Math.abs(state.latchedTemp - C.T_CENTER);
    let rating = 'Steady Hand';
    if (err <= 1.2 && state.overshootCount === 0) rating = 'Master Craftsman';
    else if (err <= 2.5) rating = 'Golden Balance';
    else if (state.overshootCount > 0) rating = 'Adaptive Tuner';

    dom.completeBadge.textContent = rating;
    dom.statTemp.textContent = `${state.latchedTemp.toFixed(1)}°C`;
    dom.statTime.textContent = `${state.runTime.toFixed(1)}s`;
    dom.statPeak.textContent = `${state.peakTemp.toFixed(1)}°C`;
    dom.statPrecision.textContent = `±${err.toFixed(1)}°C`;
  }

  function syncOverlays() {
    dom.titleOverlay.classList.toggle('hidden', state.mode !== 'title');
    dom.hud.classList.toggle('hidden', state.mode === 'title');
    dom.completeOverlay.classList.toggle('hidden', state.mode !== 'complete');
    dom.sandboxBanner.classList.toggle('hidden', state.mode !== 'sandbox');
    dom.unlatchBtn.classList.toggle('hidden', !state.latched || state.mode !== 'sandbox');
  }

  function syncHUD() {
    const t = state.displayTemp;
    const zone = P.getZone(t);
    const pct = P.heatRatio(t) * 100;

    dom.tempReadout.textContent = `${Math.round(t)}°C`;
    dom.meterFill.style.width = `${pct.toFixed(1)}%`;

    if (Math.abs(parseFloat(dom.tempSlider.value) - state.targetTemp) > 0.25 && !state.latched) {
      dom.tempSlider.value = String(state.targetTemp.toFixed(1));
    }

    // Badge messaging (clean, concise, teaching cause -> effect)
    let badgeText = 'Cool — Straight';
    let badgeClass = 'zone-cool';
    if (state.latched) {
      badgeText = 'Circuit Latched';
      badgeClass = 'zone-latched';
    } else if (zone === 'threshold') {
      badgeText = 'Threshold! Hold or Space';
      badgeClass = 'zone-threshold';
    } else if (zone === 'approaching') {
      badgeText = 'Almost There — Warm Up';
      badgeClass = 'zone-approaching';
    } else if (zone === 'slightly_hot') {
      badgeText = 'Slightly Past — Cool Slightly';
      badgeClass = 'zone-hot';
    } else if (zone === 'overbent') {
      badgeText = 'Overbent! Cool Down (S / ↓)';
      badgeClass = 'zone-overbent';
    }
    dom.zoneBadge.textContent = badgeText;
    dom.zoneBadge.className = `zone-badge ${badgeClass}`;

    // Latch button readiness
    const canSnap = !state.latched && zone === 'threshold';
    dom.latchBtn.disabled = !canSnap;
    dom.latchBtn.classList.toggle('ready', canSnap);
    dom.latchBtn.textContent = state.latched ? 'Latched ✓' : canSnap ? 'Snap Latch (Space)' : 'Latch (68–78°C)';

    // Onboarding checklist progression
    dom.step1.classList.toggle('done', state.stepBent);
    dom.step2.classList.toggle('done', state.stepReachedZone);
    dom.step3.classList.toggle('done', state.latched);

    dom.scienceBtn.classList.toggle('active', state.showScienceOverlay);
    dom.muteBtn.textContent = A.isMuted() ? '🔇 Sound Off' : '🔊 Sound On';

    if (state.mode === 'sandbox') {
      dom.unlatchBtn.classList.toggle('hidden', !state.latched);
    }
  }

  function update(dt) {
    elapsedAnim += dt;

    const interactive = state.mode === 'playing' || state.mode === 'sandbox';
    if (state.mode === 'playing' && !state.latched) {
      state.runTime += dt;
    }

    // 1. Keyboard / Button continuous heat adjustments
    if (interactive && !state.latched) {
      const rate = keys.shift ? C.HEAT_SLEW_FINE : C.HEAT_SLEW_RATE;
      const heatDir = (keys.up || btnHold.up ? 1 : 0) - (keys.down || btnHold.down ? 1 : 0);
      if (heatDir !== 0) {
        state.hasInteracted = true;
        state.targetTemp = Math.max(C.T_MIN, Math.min(C.T_MAX, state.targetTemp + heatDir * rate * dt));
      }
    }

    // 2. First-order thermal transfer (smooth realistic lag between brazier & strip)
    const alpha = 1 - Math.exp(-dt / C.THERMAL_TAU);
    state.stripTemp += (state.targetTemp - state.stripTemp) * alpha;

    // 3. Subtle mechanical spring response for lively bimetallic flex feel
    const force = (state.stripTemp - state.displayTemp) * C.SPRING_STIFFNESS;
    const damp = -state.displayVel * C.SPRING_DAMPING;
    state.displayVel += (force + damp) * dt;
    state.displayTemp += state.displayVel * dt;

    // Keep within safe bounds
    state.displayTemp = Math.max(C.T_MIN - 2, Math.min(C.T_MAX + 4, state.displayTemp));

    if (state.mode === 'playing') {
      state.peakTemp = Math.max(state.peakTemp, state.displayTemp);
    }

    // 4. Track bending milestones & zone feedback
    const zone = P.getZone(state.displayTemp);
    if (!state.stepBent && state.displayTemp > C.T_AMBIENT + 12) {
      state.stepBent = true;
    }
    if (!state.stepReachedZone && zone === 'threshold') {
      state.stepReachedZone = true;
    }

    if (zone === 'threshold' && state.lastZone !== 'threshold' && !state.latched) {
      A.playThresholdEnter();
    }
    if (zone === 'overbent' && !state.wasOverbent && !state.latched) {
      state.wasOverbent = true;
      state.overshootCount += 1;
    } else if (zone === 'threshold' || zone === 'cool') {
      state.wasOverbent = false;
    }
    state.lastZone = zone;

    // 5. Threshold dwell hold-to-latch progress
    if (interactive && !state.latched) {
      if (zone === 'threshold') {
        state.latchHoldProgress = Math.min(1, state.latchHoldProgress + dt / C.LATCH_HOLD_DURATION);
        if (state.latchHoldProgress >= 1) {
          completeLatch();
        }
      } else {
        state.latchHoldProgress = Math.max(0, state.latchHoldProgress - dt * 1.4);
      }
    }

    // 6. Animate latch jaws closing & stone lantern glowing warmly
    const targetAnim = state.latched ? 1 : 0;
    state.latchAnim += (targetAnim - state.latchAnim) * (1 - Math.exp(-dt * 16));
    state.lanternGlow += (targetAnim - state.lanternGlow) * (1 - Math.exp(-dt * 3.2));

    // 7. Particles & procedural audio
    P.updateParticles(state.particles, dt, state);
    A.updateThermalAudio(state.displayTemp, zone, state.displayVel, state.latched);

    if (state.mode !== 'title') {
      syncHUD();
    }
  }

  function draw() {
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    // Seamless ambient gradient background outside virtual stage edges
    const bg = ctx.createLinearGradient(0, 0, 0, view.cssH);
    bg.addColorStop(0, C.COLORS.skyTop);
    bg.addColorStop(0.65, C.COLORS.skyMid);
    bg.addColorStop(1, '#7c593b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    // Virtual 1280x720 stage
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    R.render(ctx, state, elapsedAnim);
    ctx.restore();
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function bindEvents() {
    window.addEventListener('resize', resize);

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) return;
      if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      A.ensureInit();

      if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
      if (e.key === 'Shift') keys.shift = true;

      if (e.code === 'Space' || e.code === 'Enter') {
        if (state.mode === 'title') startGame();
        else if (state.mode === 'complete') resetPhase('playing');
        else attemptManualLatch();
      }
      if (e.code === 'KeyR' && state.mode !== 'title') {
        resetPhase('playing');
      }
      if (e.code === 'KeyI' && state.mode !== 'title') {
        state.showScienceOverlay = !state.showScienceOverlay;
        syncHUD();
      }
      if (e.code === 'KeyM') {
        A.setMuted(!A.isMuted());
        syncHUD();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
      if (e.key === 'Shift') keys.shift = false;
    });

    // Direct canvas interaction: drag strip to bend OR click latch to snap!
    canvas.addEventListener('pointerdown', (e) => {
      if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
      A.ensureInit();
      const pt = clientToWorld(e.clientX, e.clientY);
      const latch = P.getLatchGeometry().center;
      const tip = P.tipAtTemp(state.displayTemp);

      // Click directly on latch when inside threshold window
      if (!state.latched && P.getZone(state.displayTemp) === 'threshold') {
        if (Math.hypot(pt.x - latch.x, pt.y - latch.y) < 52) {
          completeLatch();
          return;
        }
      }

      // Start dragging strip if clicking reasonably near the tip, arc, or brazier zone
      if (!state.latched) {
        const distTip = Math.hypot(pt.x - tip.x, pt.y - tip.y);
        const distAnchor = Math.hypot(pt.x - C.STRIP_ANCHOR.x, pt.y - C.STRIP_ANCHOR.y);
        if (distTip < 110 || (distAnchor > 120 && distAnchor < 365)) {
          state.draggingStrip = true;
          state.hasInteracted = true;
          state.targetTemp = P.tempFromPointer(pt.x, pt.y);
          canvas.setPointerCapture(e.pointerId);
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const pt = clientToWorld(e.clientX, e.clientY);
      const tip = P.tipAtTemp(state.displayTemp);
      state.hoveringStrip = !state.latched && Math.hypot(pt.x - tip.x, pt.y - tip.y) < 58;
      canvas.style.cursor = state.draggingStrip
        ? 'grabbing'
        : state.hoveringStrip
          ? 'grab'
          : 'default';

      if (state.draggingStrip && !state.latched) {
        state.targetTemp = P.tempFromPointer(pt.x, pt.y);
      }
    });

    const endDrag = () => {
      state.draggingStrip = false;
      canvas.style.cursor = 'default';
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // UI Buttons & Slider
    dom.startBtn.addEventListener('click', startGame);
    dom.replayBtn.addEventListener('click', () => resetPhase('playing'));
    dom.sandboxBtn.addEventListener('click', enterSandbox);
    dom.resetBtn.addEventListener('click', () => resetPhase('playing'));
    dom.unlatchBtn.addEventListener('click', unlatchInSandbox);
    dom.latchBtn.addEventListener('click', () => {
      A.ensureInit();
      attemptManualLatch();
    });

    dom.scienceBtn.addEventListener('click', () => {
      state.showScienceOverlay = !state.showScienceOverlay;
      syncHUD();
    });

    dom.muteBtn.addEventListener('click', () => {
      A.ensureInit();
      A.setMuted(!A.isMuted());
      syncHUD();
    });

    dom.tempSlider.addEventListener('input', (e) => {
      if (state.latched) return;
      A.ensureInit();
      state.hasInteracted = true;
      state.targetTemp = parseFloat(e.target.value);
    });

    // Hold Heat / Cool buttons (mouse & touch friendly)
    const bindHold = (el, key) => {
      const start = (e) => {
        e.preventDefault();
        A.ensureInit();
        state.hasInteracted = true;
        btnHold[key] = true;
      };
      const stop = () => {
        btnHold[key] = false;
      };
      el.addEventListener('pointerdown', start);
      window.addEventListener('pointerup', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('pointercancel', stop);
    };
    bindHold(dom.heatBtn, 'up');
    bindHold(dom.coolBtn, 'down');
  }

  function init() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    cacheDom();
    resize();
    bindEvents();
    syncOverlays();
    syncHUD();
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', init);
})(window.BonsaiGame);
