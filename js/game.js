/**
 * Bonsai Bimetallic — Multi-Phase Game Controller & Loop
 * Supports Phase 1 (First Bend) and Phase 2 (Dual Circuit + Sequential Amber Barriers).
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
  let lastBumpAudio = 0;

  const keys = { up: false, down: false, shift: false };
  const btnHold = { up: false, down: false };
  let dom = {};

  const state = {
    phaseId: 2,               // Default focus on newly added Phase 2; Phase 1 selectable anytime
    mode: 'title',            // 'title' | 'playing' | 'complete' | 'sandbox'
    targetTemp: C.T_AMBIENT,
    stripTemp: C.T_AMBIENT,
    displayTemp: C.T_AMBIENT,
    displayVel: 0,

    // Multi-target state
    activated: [],            // boolean[] matching current phase.targets
    activatedTemps: [],       // number[] recording exact activation °C
    targetAnims: [],          // 0..1 jaw lock anim per target
    allLatched: false,
    latchHoldProgress: 0,

    // Lantern & barrier animations
    lanternGlow: 0,
    sideLanternGlow: 0,
    barrierOpen: {},          // barrierId -> 0 (closed) .. 1 (open)
    bumpedBarrierId: null,
    barrierBumpPulse: 0,
    barrierHintTimer: 0,
    barrierHintText: '',
    blockedBumps: 0,
    wasTouchingBarrier: false,

    lastZone: 'cool',
    hasInteracted: false,
    stepBent: false,
    draggingStrip: false,
    hoveringStrip: false,
    showScienceOverlay: false,

    // Metrics
    runTime: 0,
    peakTemp: C.T_AMBIENT,
    overshootCount: 0,
    wasOverbent: false,

    particles: P.createParticles(),
  };

  function getPhase() {
    return C.PHASES[state.phaseId];
  }

  function cacheDom() {
    dom = {
      titleOverlay: document.getElementById('title-overlay'),
      hud: document.getElementById('hud'),
      completeOverlay: document.getElementById('complete-overlay'),
      startP1Btn: document.getElementById('start-p1-btn'),
      startP2Btn: document.getElementById('start-p2-btn'),
      navP1: document.getElementById('nav-p1'),
      navP2: document.getElementById('nav-p2'),
      phaseTag: document.getElementById('hud-phase-tag'),
      phaseName: document.getElementById('hud-phase-name'),
      activationCount: document.getElementById('activation-count'),
      replayBtn: document.getElementById('replay-btn'),
      nextPhaseBtn: document.getElementById('next-phase-btn'),
      sandboxBtn: document.getElementById('sandbox-btn'),
      resetBtn: document.getElementById('reset-btn'),
      scienceBtn: document.getElementById('science-btn'),
      muteBtn: document.getElementById('mute-btn'),
      tempSlider: document.getElementById('temp-slider'),
      sliderBands: document.getElementById('slider-bands'),
      sliderLabels: document.getElementById('slider-labels'),
      tempReadout: document.getElementById('temp-readout'),
      zoneBadge: document.getElementById('zone-badge'),
      heatBtn: document.getElementById('heat-btn'),
      coolBtn: document.getElementById('cool-btn'),
      latchBtn: document.getElementById('latch-btn'),
      step1: document.getElementById('step-1'),
      step2: document.getElementById('step-2'),
      step3: document.getElementById('step-3'),
      step1Text: document.getElementById('step-1-text'),
      step2Text: document.getElementById('step-2-text'),
      step3Text: document.getElementById('step-3-text'),
      meterFill: document.getElementById('meter-fill'),
      completeEyebrow: document.getElementById('complete-eyebrow'),
      completeTitle: document.getElementById('complete-title'),
      completeBadge: document.getElementById('complete-badge'),
      completeLesson: document.getElementById('complete-lesson'),
      stat1Label: document.getElementById('stat-1-label'),
      stat1Val: document.getElementById('stat-1-val'),
      stat2Label: document.getElementById('stat-2-label'),
      stat2Val: document.getElementById('stat-2-val'),
      stat3Label: document.getElementById('stat-3-label'),
      stat3Val: document.getElementById('stat-3-val'),
      stat4Label: document.getElementById('stat-4-label'),
      stat4Val: document.getElementById('stat-4-val'),
      sandboxBanner: document.getElementById('sandbox-banner'),
      unlatchBtn: document.getElementById('unlatch-btn'),
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));

    const scale = Math.min(rect.width / C.WORLD_W, rect.height / C.WORLD_H);
    const ox = (rect.width - C.WORLD_W * scale) * 0.5;
    const oy = (rect.height - C.WORLD_H * scale) * 0.5;
    view = { scale, ox, oy, dpr, cssW: rect.width, cssH: rect.height };
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.ox) / view.scale,
      y: (clientY - rect.top - view.oy) / view.scale,
    };
  }

  function launchPhase(phaseId, nextMode) {
    A.ensureInit();
    state.phaseId = phaseId;
    resetPhase(nextMode || 'playing');
  }

  function resetPhase(nextMode) {
    const phase = getPhase();
    state.mode = nextMode || 'playing';
    state.targetTemp = C.T_AMBIENT;
    state.stripTemp = C.T_AMBIENT;
    state.displayTemp = C.T_AMBIENT;
    state.displayVel = 0;

    state.activated = phase.targets.map(() => false);
    state.activatedTemps = phase.targets.map(() => null);
    state.targetAnims = phase.targets.map(() => 0);
    state.allLatched = false;
    state.latchHoldProgress = 0;

    state.lanternGlow = 0;
    state.sideLanternGlow = 0;
    state.barrierOpen = {};
    phase.barriers.forEach((b) => {
      state.barrierOpen[b.id] = 0;
    });
    state.bumpedBarrierId = null;
    state.barrierBumpPulse = 0;
    state.barrierHintTimer = 0;
    state.barrierHintText = '';
    state.blockedBumps = 0;
    state.wasTouchingBarrier = false;

    state.lastZone = 'cool';
    state.hasInteracted = false;
    state.stepBent = false;
    state.draggingStrip = false;
    state.runTime = 0;
    state.peakTemp = C.T_AMBIENT;
    state.overshootCount = 0;
    state.wasOverbent = false;

    dom.tempSlider.value = String(C.T_AMBIENT);
    buildStaticPhaseUI();
    syncOverlays();
    syncHUD();
  }

  function buildStaticPhaseUI() {
    const phase = getPhase();
    dom.phaseTag.textContent = phase.code;
    dom.phaseName.textContent = phase.name;
    dom.navP1.classList.toggle('active', phase.id === 1);
    dom.navP2.classList.toggle('active', phase.id === 2);

    // Build exact threshold bands & amber barrier ticks along slider track
    dom.sliderBands.innerHTML = '';
    phase.targets.forEach((t, idx) => {
      const band = document.createElement('div');
      band.className = 'threshold-band';
      band.dataset.targetIdx = String(idx);
      const leftPct = P.heatRatio(t.low) * 100;
      const rightPct = P.heatRatio(t.high) * 100;
      band.style.left = `${leftPct.toFixed(2)}%`;
      band.style.width = `${(rightPct - leftPct).toFixed(2)}%`;
      band.title = `${t.label}: ${t.low}°C–${t.high}°C`;
      dom.sliderBands.appendChild(band);
    });

    phase.barriers.forEach((b) => {
      const tick = document.createElement('div');
      tick.className = `barrier-tick ${b.kind}`;
      tick.dataset.barrierId = b.id;
      tick.style.left = `${(P.heatRatio(b.temp) * 100).toFixed(2)}%`;
      tick.title = b.kind === 'interlock' ? 'Amber Interlock Gate' : 'Amber Boundary';
      dom.sliderBands.appendChild(tick);
    });

    // Build crisp slider labels
    dom.sliderLabels.innerHTML = '<span>20°C</span><span>115°C</span>';
    phase.targets.forEach((t) => {
      const lbl = document.createElement('span');
      lbl.className = 'target-lbl';
      lbl.style.left = `${(P.heatRatio(t.center) * 100).toFixed(1)}%`;
      lbl.textContent = phase.id === 1 ? `${t.low}–${t.high}°C` : `${t.num} ${t.low}–${t.high}°C`;
      dom.sliderLabels.appendChild(lbl);
    });

    // Onboarding checklist text
    if (phase.id === 1) {
      dom.step1Text.innerHTML = '<strong>Warm &amp; Bend</strong> <kbd>W</kbd>/<kbd>↑</kbd> or drag tip';
      dom.step2Text.innerHTML = '<strong>Reach Threshold</strong> 68°C–78°C';
      dom.step3Text.innerHTML = '<strong>Activate Latch</strong> hold or <kbd>Space</kbd>';
    } else {
      dom.step1Text.innerHTML = '<strong>Activate ①</strong> 44°C–54°C';
      dom.step2Text.innerHTML = '<strong>Clear Amber Gate</strong> unlocks ②';
      dom.step3Text.innerHTML = '<strong>Activate ②</strong> 86°C–96°C';
    }
  }

  function enterSandbox() {
    state.mode = 'sandbox';
    syncOverlays();
    syncHUD();
  }

  function unlatchInSandbox() {
    const phase = getPhase();
    state.activated = phase.targets.map(() => false);
    state.activatedTemps = phase.targets.map(() => null);
    state.allLatched = false;
    state.latchHoldProgress = 0;
    phase.barriers.forEach((b) => {
      state.barrierOpen[b.id] = 0;
    });
    state.targetTemp = C.T_AMBIENT;
    A.playUnlatch();
    syncOverlays();
    syncHUD();
  }

  function triggerBarrierBump(barrier) {
    state.bumpedBarrierId = barrier.id;
    state.barrierBumpPulse = 1;
    state.barrierHintText = barrier.hint;
    state.barrierHintTimer = 2.1;

    if (!state.wasTouchingBarrier) {
      state.wasTouchingBarrier = true;
      if (barrier.kind === 'interlock') state.blockedBumps += 1;
      const now = performance.now();
      if (now - lastBumpAudio > 260) {
        lastBumpAudio = now;
        A.playBarrierBump();
      }
    }
  }

  function attemptManualLatch() {
    if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
    if (state.allLatched) return;
    const phase = getPhase();
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    if (activeIdx < 0) return;
    const target = phase.targets[activeIdx];
    if (P.getZoneForTarget(state.displayTemp, target) === 'threshold') {
      activateTarget(activeIdx);
    }
  }

  function activateTarget(index) {
    const phase = getPhase();
    if (state.activated[index]) return;

    state.activated[index] = true;
    state.activatedTemps[index] = state.displayTemp;
    state.latchHoldProgress = 0;

    const tg = P.getTargetGeometry(phase.targets[index]);
    P.spawnCelebrationBurst(state.particles, tg.center.x, tg.center.y, 24);

    // Check if this activation unlocks an amber barrier!
    const targetDef = phase.targets[index];
    if (targetDef.unlocksBarrierId) {
      const bDef = phase.barriers.find((b) => b.id === targetDef.unlocksBarrierId);
      if (bDef) {
        const bg = P.getBarrierGeometry(bDef);
        P.spawnBarrierDissolve(state.particles, bg.pos.x, bg.pos.y);
      }
      state.barrierHintText = 'Gate open — warm to ②';
      state.barrierHintTimer = 2.4;
      state.wasTouchingBarrier = false;
    }

    const doneCount = state.activated.filter(Boolean).length;
    if (doneCount >= phase.targets.length) {
      state.allLatched = true;
      state.targetTemp = targetDef.center;
      P.spawnCelebrationBurst(state.particles, phase.lanternMainPos.x, phase.lanternMainPos.y - 20, 30);
      A.playLatchSnap();

      if (state.mode === 'playing') {
        setTimeout(() => {
          if (state.allLatched && state.mode === 'playing' && state.phaseId === phase.id) {
            state.mode = 'complete';
            populateCompleteStats();
            syncOverlays();
          }
        }, 1250);
      }
    } else {
      // Intermediate sequential activation (Phase 2 Latch ①)
      A.playStepActivate();
    }

    syncHUD();
  }

  function populateCompleteStats() {
    const phase = getPhase();
    dom.completeEyebrow.textContent = `${phase.code} COMPLETE`;
    dom.completeTitle.textContent = phase.completeTitle;
    dom.completeLesson.innerHTML = phase.lessonNote;
    dom.replayBtn.textContent = `Replay ${phase.code}`;
    dom.nextPhaseBtn.classList.toggle('hidden', phase.id !== 1);

    if (phase.id === 1) {
      const lt = state.activatedTemps[0] || 73;
      const err = Math.abs(lt - 73);
      let rating = 'Steady Hand';
      if (err <= 1.2 && state.overshootCount === 0) rating = 'Master Craftsman';
      else if (err <= 2.5) rating = 'Golden Balance';
      else if (state.overshootCount > 0) rating = 'Adaptive Tuner';

      dom.completeBadge.textContent = rating;
      dom.stat1Label.textContent = 'Latch Temp';
      dom.stat1Val.textContent = `${lt.toFixed(1)}°C`;
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Peak Temp';
      dom.stat3Val.textContent = `${state.peakTemp.toFixed(1)}°C`;
      dom.stat4Label.textContent = 'Precision';
      dom.stat4Val.textContent = `±${err.toFixed(1)}°C`;
    } else {
      const e1 = Math.abs((state.activatedTemps[0] || 49) - 49);
      const e2 = Math.abs((state.activatedTemps[1] || 91) - 91);
      const avgErr = (e1 + e2) * 0.5;
      let rating = 'Circuit Adept';
      if (avgErr <= 1.8 && state.blockedBumps === 0) rating = 'Master Sequencer';
      else if (avgErr <= 3.0) rating = 'Balanced Flow';
      else if (state.blockedBumps > 0) rating = 'Gate Learned';

      dom.completeBadge.textContent = rating;
      dom.stat1Label.textContent = 'Activations';
      dom.stat1Val.textContent = '2 / 2';
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Avg Error';
      dom.stat3Val.textContent = `±${avgErr.toFixed(1)}°C`;
      dom.stat4Label.textContent = 'Gate Bumps';
      dom.stat4Val.textContent = String(state.blockedBumps);
    }
  }

  function syncOverlays() {
    dom.titleOverlay.classList.toggle('hidden', state.mode !== 'title');
    dom.hud.classList.toggle('hidden', state.mode === 'title');
    dom.completeOverlay.classList.toggle('hidden', state.mode !== 'complete');
    dom.sandboxBanner.classList.toggle('hidden', state.mode !== 'sandbox');
    dom.unlatchBtn.classList.toggle('hidden', state.mode !== 'sandbox' || !state.activated.some(Boolean));
  }

  function syncHUD() {
    const phase = getPhase();
    const t = state.displayTemp;
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const zone = activeTarget ? P.getZoneForTarget(t, activeTarget) : 'complete';
    const doneCount = state.activated.filter(Boolean).length;

    dom.tempReadout.textContent = `${Math.round(t)}°C`;
    dom.meterFill.style.width = `${(P.heatRatio(t) * 100).toFixed(1)}%`;
    dom.activationCount.textContent = `${doneCount} / ${phase.targets.length}`;

    if (Math.abs(parseFloat(dom.tempSlider.value) - state.targetTemp) > 0.25 && !state.allLatched) {
      dom.tempSlider.value = String(state.targetTemp.toFixed(1));
    }

    // Update slider band completion states & hide unlocked barrier ticks
    dom.sliderBands.querySelectorAll('.threshold-band').forEach((el) => {
      const idx = Number(el.dataset.targetIdx);
      el.classList.toggle('done', Boolean(state.activated[idx]));
      el.classList.toggle('active', idx === activeIdx);
      el.classList.toggle('locked', !state.activated[idx] && idx !== activeIdx);
    });
    dom.sliderBands.querySelectorAll('.barrier-tick').forEach((el) => {
      const id = el.dataset.barrierId;
      const open = (state.barrierOpen[id] || 0) > 0.3;
      el.classList.toggle('opened', open);
    });

    // Status badge text
    let badgeText = 'Cool — Straight';
    let badgeClass = 'zone-cool';
    if (state.allLatched) {
      badgeText = phase.id === 1 ? 'Circuit Latched' : 'Both Circuits Active';
      badgeClass = 'zone-latched';
    } else if (state.barrierHintTimer > 0 && state.barrierHintText) {
      badgeText = state.barrierHintText;
      badgeClass = state.bumpedBarrierId === 'gate-1' && !state.activated[0] ? 'zone-overbent' : 'zone-approaching';
    } else if (zone === 'threshold') {
      badgeText = `${phase.id === 2 ? activeTarget.num + ' ' : ''}Threshold! Hold or Space`;
      badgeClass = 'zone-threshold';
    } else if (zone === 'approaching') {
      badgeText = `Approaching ${phase.id === 2 ? activeTarget.num : 'Latch'} — Warm Up`;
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

    // Latch action button
    const canSnap = !state.allLatched && zone === 'threshold';
    dom.latchBtn.disabled = !canSnap;
    dom.latchBtn.classList.toggle('ready', canSnap);
    if (state.allLatched) {
      dom.latchBtn.textContent = `${doneCount}/${phase.targets.length} Done ✓`;
    } else if (canSnap) {
      dom.latchBtn.textContent = phase.id === 2 ? `Activate ${activeTarget.num} (Space)` : 'Snap Latch (Space)';
    } else if (activeTarget) {
      dom.latchBtn.textContent = phase.id === 2
        ? `${activeTarget.num} (${activeTarget.low}–${activeTarget.high}°C)`
        : `Latch (${activeTarget.low}–${activeTarget.high}°C)`;
    }

    // Dynamic checklist ticks
    if (phase.id === 1) {
      dom.step1.classList.toggle('done', state.stepBent);
      dom.step2.classList.toggle('done', Boolean(state.activated[0]) || zone === 'threshold');
      dom.step3.classList.toggle('done', state.allLatched);
    } else {
      dom.step1.classList.toggle('done', Boolean(state.activated[0]));
      dom.step2.classList.toggle('done', (state.barrierOpen['gate-1'] || 0) > 0.25);
      dom.step3.classList.toggle('done', Boolean(state.activated[1]));
    }

    dom.scienceBtn.classList.toggle('active', state.showScienceOverlay);
    dom.muteBtn.textContent = A.isMuted() ? '🔇 Sound Off' : '🔊 Sound On';
    if (state.mode === 'sandbox') {
      dom.unlatchBtn.classList.toggle('hidden', !state.activated.some(Boolean));
    }
  }

  function update(dt) {
    elapsedAnim += dt;
    const phase = getPhase();
    const interactive = state.mode === 'playing' || state.mode === 'sandbox';

    if (state.mode === 'playing' && !state.allLatched) {
      state.runTime += dt;
    }

    if (state.barrierBumpPulse > 0) state.barrierBumpPulse = Math.max(0, state.barrierBumpPulse - dt * 2.6);
    if (state.barrierHintTimer > 0) state.barrierHintTimer = Math.max(0, state.barrierHintTimer - dt);

    // 1. Keyboard / Button continuous heat adjustments
    if (interactive && !state.allLatched) {
      const rate = keys.shift ? C.HEAT_SLEW_FINE : C.HEAT_SLEW_RATE;
      const heatDir = (keys.up || btnHold.up ? 1 : 0) - (keys.down || btnHold.down ? 1 : 0);
      if (heatDir !== 0) {
        state.hasInteracted = true;
        state.targetTemp = Math.max(C.T_MIN, Math.min(C.T_MAX, state.targetTemp + heatDir * rate * dt));
      }
    }

    // 2. Enforce closed Amber Barriers cleanly!
    const blockingBarrier = interactive && !state.allLatched
      ? P.getBlockingBarrier(phase, state.activated)
      : null;

    if (blockingBarrier) {
      if (state.targetTemp > blockingBarrier.stopTemp) {
        state.targetTemp = blockingBarrier.stopTemp;
        triggerBarrierBump(blockingBarrier);
      } else if (state.displayTemp < blockingBarrier.stopTemp - 2.0) {
        state.wasTouchingBarrier = false;
      }
    } else {
      state.wasTouchingBarrier = false;
    }

    // 3. First-order thermal lag + gentle mechanical spring settling
    const alpha = 1 - Math.exp(-dt / C.THERMAL_TAU);
    state.stripTemp += (state.targetTemp - state.stripTemp) * alpha;

    const force = (state.stripTemp - state.displayTemp) * C.SPRING_STIFFNESS;
    const damp = -state.displayVel * C.SPRING_DAMPING;
    state.displayVel += (force + damp) * dt;
    state.displayTemp += state.displayVel * dt;

    // Physical stop right at the barrier crystal face (no clipping through!)
    if (blockingBarrier && state.displayTemp > blockingBarrier.stopTemp + 0.5) {
      state.displayTemp = blockingBarrier.stopTemp + 0.5;
      if (state.displayVel > 0) state.displayVel *= -0.25;
      triggerBarrierBump(blockingBarrier);
    }

    state.displayTemp = Math.max(C.T_MIN - 2, Math.min(C.T_MAX + 4, state.displayTemp));
    if (state.mode === 'playing') {
      state.peakTemp = Math.max(state.peakTemp, state.displayTemp);
    }

    // 4. Active target threshold detection & dwell hold-to-activate
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const zone = activeTarget ? P.getZoneForTarget(state.displayTemp, activeTarget) : 'complete';

    if (!state.stepBent && state.displayTemp > C.T_AMBIENT + 12) {
      state.stepBent = true;
    }
    if (zone === 'threshold' && state.lastZone !== 'threshold' && !state.allLatched) {
      A.playThresholdEnter();
    }
    if (zone === 'overbent' && !state.wasOverbent && !state.allLatched) {
      state.wasOverbent = true;
      state.overshootCount += 1;
    } else if (zone === 'threshold' || zone === 'cool') {
      state.wasOverbent = false;
    }
    state.lastZone = zone;

    if (interactive && !state.allLatched && activeTarget) {
      if (zone === 'threshold') {
        state.latchHoldProgress = Math.min(1, state.latchHoldProgress + dt / phase.holdDuration);
        if (state.latchHoldProgress >= 1) {
          activateTarget(activeIdx);
        }
      } else {
        state.latchHoldProgress = Math.max(0, state.latchHoldProgress - dt * 1.45);
      }
    }

    // 5. Animate latch jaws, amber barrier dissolving, and twin stone lanterns
    for (let i = 0; i < phase.targets.length; i++) {
      const targetAnim = state.activated[i] ? 1 : 0;
      state.targetAnims[i] += (targetAnim - state.targetAnims[i]) * (1 - Math.exp(-dt * 16));
    }

    for (let i = 0; i < phase.barriers.length; i++) {
      const b = phase.barriers[i];
      const shouldOpen = b.unlockedBy !== null && Boolean(state.activated[b.unlockedBy]);
      const cur = state.barrierOpen[b.id] || 0;
      state.barrierOpen[b.id] = cur + ((shouldOpen ? 1 : 0) - cur) * (1 - Math.exp(-dt * 5.2));
    }

    const sideTarget = phase.showSideLantern && state.activated[0] ? 1 : 0;
    const mainTarget = state.allLatched ? 1 : 0;
    state.sideLanternGlow += (sideTarget - state.sideLanternGlow) * (1 - Math.exp(-dt * 3.8));
    state.lanternGlow += (mainTarget - state.lanternGlow) * (1 - Math.exp(-dt * 3.2));

    // 6. Particles & procedural audio
    P.updateParticles(state.particles, dt, state);
    A.updateThermalAudio(state.displayTemp, zone, state.displayVel, state.allLatched);

    if (state.mode !== 'title') {
      syncHUD();
    }
  }

  function draw() {
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, 0, view.cssH);
    bg.addColorStop(0, C.COLORS.skyTop);
    bg.addColorStop(0.65, C.COLORS.skyMid);
    bg.addColorStop(1, '#7c593b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, view.cssW, view.cssH);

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

    window.addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) return;
      if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      A.ensureInit();

      if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
      if (e.key === 'Shift') keys.shift = true;

      if (e.code === 'Space' || e.code === 'Enter') {
        if (state.mode === 'title') launchPhase(state.phaseId, 'playing');
        else if (state.mode === 'complete') resetPhase('playing');
        else attemptManualLatch();
      }
      if (e.code === 'Digit1' && state.mode !== 'title') launchPhase(1, 'playing');
      if (e.code === 'Digit2' && state.mode !== 'title') launchPhase(2, 'playing');
      if (e.code === 'KeyR' && state.mode !== 'title') resetPhase('playing');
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

    // Direct canvas interaction: drag strip to bend OR click active latch to snap!
    canvas.addEventListener('pointerdown', (e) => {
      if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
      A.ensureInit();
      const pt = clientToWorld(e.clientX, e.clientY);
      const phase = getPhase();
      const activeIdx = P.getActiveTargetIndex(phase, state.activated);

      if (!state.allLatched && activeIdx >= 0) {
        const tg = P.getTargetGeometry(phase.targets[activeIdx]);
        if (P.getZoneForTarget(state.displayTemp, phase.targets[activeIdx]) === 'threshold') {
          if (Math.hypot(pt.x - tg.center.x, pt.y - tg.center.y) < 52) {
            activateTarget(activeIdx);
            return;
          }
        }
      }

      if (!state.allLatched) {
        const tip = P.tipAtTemp(state.displayTemp);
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
      state.hoveringStrip = !state.allLatched && Math.hypot(pt.x - tip.x, pt.y - tip.y) < 58;
      canvas.style.cursor = state.draggingStrip ? 'grabbing' : state.hoveringStrip ? 'grab' : 'default';

      if (state.draggingStrip && !state.allLatched) {
        state.targetTemp = P.tempFromPointer(pt.x, pt.y);
      }
    });

    const endDrag = () => {
      state.draggingStrip = false;
      canvas.style.cursor = 'default';
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // UI Buttons
    dom.startP1Btn.addEventListener('click', () => launchPhase(1, 'playing'));
    dom.startP2Btn.addEventListener('click', () => launchPhase(2, 'playing'));
    dom.navP1.addEventListener('click', () => launchPhase(1, 'playing'));
    dom.navP2.addEventListener('click', () => launchPhase(2, 'playing'));
    dom.nextPhaseBtn.addEventListener('click', () => launchPhase(2, 'playing'));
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
      if (state.allLatched) return;
      A.ensureInit();
      state.hasInteracted = true;
      state.targetTemp = parseFloat(e.target.value);
    });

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
    resetPhase('title');
    resize();
    bindEvents();
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', init);
})(window.BonsaiGame);
