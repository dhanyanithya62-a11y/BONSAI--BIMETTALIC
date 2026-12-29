/**
 * Bonsai Bimetallic — Multi-Phase Game Controller & Loop
 * Supports:
 *   Phase 1 — First Bend (Single Thermal Strip + Single Latch)
 *   Phase 2 — Dual Circuit (Two Sequential Targets + Amber Barriers)
 *   Phase 3 — Colour Gate (Red, Amber & Cyan Thermal Phase Barriers)
 *   Phase 4 — Branch Crossing (Bonsai Branch Obstacles + Collision Detection)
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
  let lastBranchAudio = 0;

  const keys = { w: false, s: false, up: false, down: false, left: false, right: false, shift: false };
  const btnHold = { up: false, down: false, left: false, right: false };
  let dom = {};

  const state = {
    phaseId: 7,               // Default focus on newly added Phase 7; Phases 1–6 selectable anytime
    mode: 'title',            // 'title' | 'playing' | 'complete' | 'overload' | 'timeout' | 'sandbox'
    targetTemp: C.T_AMBIENT,
    stripTemp: C.T_AMBIENT,
    displayTemp: C.T_AMBIENT,
    displayVel: 0,

    // Phase 7 moving barrier hit feedback
    hitMovingId: null,
    movingHitPulse: 0,
    movingHits: 0,

    // Phase 6 split-terrace independent thermal pathways
    lanes: [
      { targetTemp: C.T_AMBIENT, stripTemp: C.T_AMBIENT, displayTemp: C.T_AMBIENT, displayVel: 0, holdProgress: 0, latchAnim: 0, lastZone: 'cool' },
      { targetTemp: C.T_AMBIENT, stripTemp: C.T_AMBIENT, displayTemp: C.T_AMBIENT, displayVel: 0, holdProgress: 0, latchAnim: 0, lastZone: 'cool' },
    ],
    laneGlows: [0, 0],
    dragLane: -1,
    hoverLane: -1,

    // Phase 5 countdown timer
    timeRemaining: 20.0,
    lastTickSec: 6,

    // Phase 4 horizontal rail anchor
    anchorX: C.STRIP_ANCHOR.x,
    targetAnchorX: C.STRIP_ANCHOR.x,
    hitBranchId: null,
    branchHitPulse: 0,
    branchHitPos: null,
    branchHits: 0,
    wasTouchingBranch: false,
    stepPassedLow: false,
    stepPassedMid: false,

    // Thermal spectrum phase (Phase 3: 'cyan' | 'amber' | 'red')
    thermalPhase: 'amber',
    integrity: 3,
    mismatchCooldown: 0,
    mismatchFlash: 0,
    barrierMistakes: 0,

    // Multi-target state
    activated: [],
    activatedTemps: [],
    targetAnims: [],
    allLatched: false,
    latchHoldProgress: 0,

    // Lantern & barrier animations
    lanternGlow: 0,
    sideLanternGlow: 0,
    spectrumLanternGlow: { cyan: 0, amber: 0, red: 0 },
    barrierOpen: {},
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

  function currentAnchorX() {
    const phase = getPhase();
    return phase.hasRail ? state.anchorX : C.STRIP_ANCHOR.x;
  }

  function evalActiveZone(phase, activeTarget) {
    if (!activeTarget) return 'complete';
    if (activeTarget.mode === 'spatial' && activeTarget.pos) {
      const tip = P.tipAtTemp(state.displayTemp, currentAnchorX());
      const dist = Math.hypot(tip.x - activeTarget.pos.x, tip.y - activeTarget.pos.y);
      if (dist <= activeTarget.radius) return 'threshold';
      if (dist <= activeTarget.radius * 2.5) return 'approaching';
      return 'cool';
    }
    return P.getZoneForTarget(state.displayTemp, activeTarget);
  }

  function cacheDom() {
    dom = {
      titleOverlay: document.getElementById('title-overlay'),
      hud: document.getElementById('hud'),
      completeOverlay: document.getElementById('complete-overlay'),
      startP1Btn: document.getElementById('start-p1-btn'),
      startP2Btn: document.getElementById('start-p2-btn'),
      startP3Btn: document.getElementById('start-p3-btn'),
      startP4Btn: document.getElementById('start-p4-btn'),
      startP5Btn: document.getElementById('start-p5-btn'),
      startP6Btn: document.getElementById('start-p6-btn'),
      startP7Btn: document.getElementById('start-p7-btn'),
      navP1: document.getElementById('nav-p1'),
      navP2: document.getElementById('nav-p2'),
      navP3: document.getElementById('nav-p3'),
      navP4: document.getElementById('nav-p4'),
      navP5: document.getElementById('nav-p5'),
      navP6: document.getElementById('nav-p6'),
      navP7: document.getElementById('nav-p7'),
      singleDock: document.getElementById('single-dock-controls'),
      splitDock: document.getElementById('split-dock-controls'),
      westSlider: document.getElementById('west-slider'),
      eastSlider: document.getElementById('east-slider'),
      westReadout: document.getElementById('west-readout'),
      eastReadout: document.getElementById('east-readout'),
      westStatus: document.getElementById('west-status'),
      eastStatus: document.getElementById('east-status'),
      phaseTag: document.getElementById('hud-phase-tag'),
      phaseName: document.getElementById('hud-phase-name'),
      activationCount: document.getElementById('activation-count'),
      integrityChip: document.getElementById('integrity-chip'),
      branchChip: document.getElementById('branch-chip'),
      timerChip: document.getElementById('timer-chip'),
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
      spectrumGroup: document.getElementById('spectrum-group'),
      phaseCyanBtn: document.getElementById('phase-cyan-btn'),
      phaseAmberBtn: document.getElementById('phase-amber-btn'),
      phaseRedBtn: document.getElementById('phase-red-btn'),
      railGroup: document.getElementById('rail-group'),
      railLeftBtn: document.getElementById('rail-left-btn'),
      railRightBtn: document.getElementById('rail-right-btn'),
      railSlider: document.getElementById('rail-slider'),
      heatBtn: document.getElementById('heat-btn'),
      coolBtn: document.getElementById('cool-btn'),
      latchBtn: document.getElementById('latch-btn'),
      keyHintMid: document.getElementById('key-hint-mid'),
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

    const initAx = phase.hasRail ? phase.initialAnchorX : C.STRIP_ANCHOR.x;
    state.anchorX = initAx;
    state.targetAnchorX = initAx;
    state.timeRemaining = phase.hasTimer ? phase.timeLimit : 0;
    state.lastTickSec = 6;
    state.hitMovingId = null;
    state.movingHitPulse = 0;
    state.movingHits = 0;
    state.lanes = [
      { targetTemp: C.T_AMBIENT, stripTemp: C.T_AMBIENT, displayTemp: C.T_AMBIENT, displayVel: 0, holdProgress: 0, latchAnim: 0, lastZone: 'cool' },
      { targetTemp: C.T_AMBIENT, stripTemp: C.T_AMBIENT, displayTemp: C.T_AMBIENT, displayVel: 0, holdProgress: 0, latchAnim: 0, lastZone: 'cool' },
    ];
    state.laneGlows = [0, 0];
    state.dragLane = -1;
    state.hoverLane = -1;
    state.hitBranchId = null;
    state.branchHitPulse = 0;
    state.branchHitPos = null;
    state.branchHits = 0;
    state.wasTouchingBranch = false;
    state.stepPassedLow = false;
    state.stepPassedMid = false;

    state.thermalPhase = phase.initialThermalPhase || 'amber';
    state.integrity = phase.maxIntegrity || 3;
    state.mismatchCooldown = 0;
    state.mismatchFlash = 0;
    state.barrierMistakes = 0;

    state.activated = phase.targets.map(() => false);
    state.activatedTemps = phase.targets.map(() => null);
    state.targetAnims = phase.targets.map(() => 0);
    state.allLatched = false;
    state.latchHoldProgress = 0;

    state.lanternGlow = 0;
    state.sideLanternGlow = 0;
    state.spectrumLanternGlow = { cyan: 0, amber: 0, red: 0 };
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
    if (phase.hasRail) {
      dom.railSlider.min = String(phase.railMinX);
      dom.railSlider.max = String(phase.railMaxX);
      dom.railSlider.value = String(initAx);
    }

    buildStaticPhaseUI();
    syncOverlays();
    syncHUD();
  }

  function setThermalPhase(nextId) {
    const phase = getPhase();
    if (!phase.hasSpectrum || state.allLatched || state.mode === 'overload') return;
    if (!C.THERMAL_PHASES[nextId] || state.thermalPhase === nextId) return;
    state.thermalPhase = nextId;
    state.hasInteracted = true;
    state.wasTouchingBarrier = false;
    state.barrierHintTimer = 0;
    A.playPhaseShift(nextId);
    syncHUD();
  }

  function cycleThermalPhase(dir) {
    const order = C.THERMAL_PHASE_ORDER;
    const idx = order.indexOf(state.thermalPhase);
    setThermalPhase(order[(idx + dir + order.length) % order.length]);
  }

  function buildStaticPhaseUI() {
    const phase = getPhase();
    dom.phaseTag.textContent = phase.code;
    dom.phaseName.textContent = phase.name;
    dom.navP1.classList.toggle('active', phase.id === 1);
    dom.navP2.classList.toggle('active', phase.id === 2);
    dom.navP3.classList.toggle('active', phase.id === 3);
    dom.navP4.classList.toggle('active', phase.id === 4);
    dom.navP5.classList.toggle('active', phase.id === 5);
    dom.navP6.classList.toggle('active', phase.id === 6);
    dom.navP7.classList.toggle('active', phase.id === 7);

    dom.singleDock.classList.toggle('hidden', Boolean(phase.isSplit));
    dom.splitDock.classList.toggle('hidden', !phase.isSplit);
    if (phase.isSplit) {
      dom.westSlider.value = String(C.T_AMBIENT);
      dom.eastSlider.value = String(C.T_AMBIENT);
    }

    dom.spectrumGroup.classList.toggle('hidden', !phase.hasSpectrum);
    dom.integrityChip.classList.toggle('hidden', !phase.hasSpectrum && !phase.hasMovingBarriers);
    dom.railGroup.classList.toggle('hidden', !phase.hasRail);
    dom.branchChip.classList.toggle('hidden', !phase.hasRail);
    dom.timerChip.classList.toggle('hidden', !phase.hasTimer);

    if (phase.id === 3) {
      dom.keyHintMid.innerHTML = '<kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd> Colour';
    } else if (phase.id === 4) {
      dom.keyHintMid.innerHTML = '<kbd>A</kbd>/<kbd>D</kbd> Slide';
    } else {
      dom.keyHintMid.innerHTML = '<kbd>Shift</kbd> Fine';
    }

    dom.sliderBands.innerHTML = '';
    phase.targets.forEach((t, idx) => {
      const band = document.createElement('div');
      band.className = `threshold-band ${t.colorPhase ? 'col-' + t.colorPhase : ''}`;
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
      tick.className = `barrier-tick ${b.kind} ${b.colorPhase ? 'col-' + b.colorPhase : ''}`;
      tick.dataset.barrierId = b.id;
      tick.style.left = `${(P.heatRatio(b.temp) * 100).toFixed(2)}%`;
      tick.title = b.label;
      dom.sliderBands.appendChild(tick);
    });

    dom.sliderLabels.innerHTML = '<span>20°C</span><span>115°C</span>';
    phase.targets.forEach((t) => {
      const lbl = document.createElement('span');
      lbl.className = `target-lbl ${t.colorPhase ? 'col-' + t.colorPhase : ''}`;
      lbl.style.left = `${(P.heatRatio(t.center) * 100).toFixed(1)}%`;
      lbl.textContent = phase.id === 1
        ? `${t.low}–${t.high}°C`
        : phase.id === 2
          ? `${t.num} ${t.low}–${t.high}°C`
          : phase.id === 4
            ? `~${t.center}°C`
            : phase.id === 5 || phase.id === 7
              ? `${t.low}–${t.high}°C`
              : `${t.center}°C`;
      dom.sliderLabels.appendChild(lbl);
    });

    if (phase.id === 1) {
      dom.step1Text.innerHTML = '<strong>Warm &amp; Bend</strong> <kbd>W</kbd>/<kbd>↑</kbd> or drag tip';
      dom.step2Text.innerHTML = '<strong>Reach Threshold</strong> 68°C–78°C';
      dom.step3Text.innerHTML = '<strong>Activate Latch</strong> hold or <kbd>Space</kbd>';
    } else if (phase.id === 2) {
      dom.step1Text.innerHTML = '<strong>Activate ①</strong> 44°C–54°C';
      dom.step2Text.innerHTML = '<strong>Clear Amber Gate</strong> unlocks ②';
      dom.step3Text.innerHTML = '<strong>Activate ②</strong> 86°C–96°C';
    } else if (phase.id === 3) {
      dom.step1Text.innerHTML = '<strong>Open Cyan Gate</strong> match <kbd>Z</kbd> (46°C)';
      dom.step2Text.innerHTML = '<strong>Open Amber Gate</strong> match <kbd>X</kbd> (73°C)';
      dom.step3Text.innerHTML = '<strong>Open Red Gate</strong> match <kbd>C</kbd> (98°C)';
    } else if (phase.id === 4) {
      dom.step1Text.innerHTML = '<strong>Pass Lower Twig</strong> slide <kbd>A</kbd> left';
      dom.step2Text.innerHTML = '<strong>Clear Mid Branch</strong> slide <kbd>D</kbd> right';
      dom.step3Text.innerHTML = '<strong>Reach Canopy Latch</strong> hold / <kbd>Space</kbd>';
    } else if (phase.id === 5) {
      dom.step1Text.innerHTML = '<strong>Watch Heat Meter</strong> live °C gauge';
      dom.step2Text.innerHTML = '<strong>Trim Narrow Range</strong> 80°C–84°C (<kbd>Shift</kbd>)';
      dom.step3Text.innerHTML = '<strong>Lock Before 0s</strong> hold / <kbd>Space</kbd>';
    } else if (phase.id === 6) {
      dom.step1Text.innerHTML = '<strong>Activate West ①</strong> <kbd>W</kbd>/<kbd>S</kbd> (54–64°C)';
      dom.step2Text.innerHTML = '<strong>Activate East ②</strong> <kbd>↑</kbd>/<kbd>↓</kbd> (80–90°C)';
      dom.step3Text.innerHTML = '<strong>Unite Both Lanes</strong> 2 / 2 targets';
    } else {
      dom.step1Text.innerHTML = '<strong>Pass Moving Cyan</strong> rest at 62°C';
      dom.step2Text.innerHTML = '<strong>Pass Moving Red</strong> time the gap';
      dom.step3Text.innerHTML = '<strong>Lock Latch</strong> 90–98°C';
    }
  }

  function enterSandbox() {
    state.mode = 'sandbox';
    state.integrity = getPhase().maxIntegrity || 3;
    syncOverlays();
    syncHUD();
  }

  function unlatchInSandbox() {
    const phase = getPhase();
    state.activated = phase.targets.map(() => false);
    state.activatedTemps = phase.targets.map(() => null);
    state.allLatched = false;
    state.latchHoldProgress = 0;
    state.integrity = phase.maxIntegrity || 3;
    phase.barriers.forEach((b) => {
      state.barrierOpen[b.id] = 0;
    });
    state.targetTemp = C.T_AMBIENT;
    if (phase.isSplit) {
      state.lanes.forEach((ls) => {
        ls.targetTemp = C.T_AMBIENT;
        ls.holdProgress = 0;
      });
    }
    if (phase.hasRail) {
      state.anchorX = phase.initialAnchorX;
      state.targetAnchorX = phase.initialAnchorX;
    }
    if (phase.initialThermalPhase) state.thermalPhase = phase.initialThermalPhase;
    A.playUnlatch();
    syncOverlays();
    syncHUD();
  }

  function triggerBranchHit(hit) {
    state.hitBranchId = hit.branch.id;
    state.branchHitPulse = 1.0;
    state.branchHitPos = { x: hit.contactX, y: hit.contactY };
    state.barrierHintText = `Brushed ${hit.branch.label} — guide around!`;
    state.barrierHintTimer = 1.65;

    if (!state.wasTouchingBranch) {
      state.wasTouchingBranch = true;
      state.branchHits += 1;
      P.spawnLeafBurst(state.particles, hit.contactX, hit.contactY);
      const now = performance.now();
      if (now - lastBranchAudio > 180) {
        lastBranchAudio = now;
        A.playWoodKnock();
      }
    }
  }

  function triggerBarrierBump(barrier) {
    state.bumpedBarrierId = barrier.id;
    state.barrierBumpPulse = 1;
    state.barrierHintText = barrier.hint;
    state.barrierHintTimer = 2.0;

    const isColourMismatch = barrier.kind === 'colour' && state.thermalPhase !== barrier.colorPhase;
    if (isColourMismatch) {
      if (state.mismatchCooldown <= 0) {
        state.mismatchCooldown = 1.05;
        state.mismatchFlash = 1.0;
        state.barrierMistakes += 1;
        state.blockedBumps += 1;
        state.targetTemp = Math.max(C.T_MIN, barrier.stopTemp - 6.5);
        state.displayVel = -26;
        A.playMismatchBump();

        if (state.mode === 'playing') {
          state.integrity = Math.max(0, state.integrity - 1);
          if (state.integrity === 0) {
            state.mode = 'overload';
            populateOverloadOverlay();
            syncOverlays();
          }
        }
      }
      return;
    }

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

  function activateSplitLane(index) {
    const phase = getPhase();
    if (state.activated[index]) return;
    const lane = phase.lanes[index];
    const ls = state.lanes[index];
    state.activated[index] = true;
    state.activatedTemps[index] = ls.displayTemp;
    ls.holdProgress = 1;
    ls.targetTemp = lane.center;

    const tip = P.tipAtTemp(lane.center, lane.anchor.x, lane.anchor.y, lane.length);
    P.spawnCelebrationBurst(state.particles, tip.x, tip.y, 24);

    const doneCount = state.activated.filter(Boolean).length;
    if (doneCount >= phase.lanes.length) {
      state.allLatched = true;
      phase.lanes.forEach((ln) => {
        P.spawnCelebrationBurst(state.particles, ln.lanternPos.x, ln.lanternPos.y - 16, 26);
      });
      A.playLatchSnap();
      if (state.mode === 'playing') {
        setTimeout(() => {
          if (state.allLatched && state.mode === 'playing' && state.phaseId === 6) {
            state.mode = 'complete';
            populateCompleteStats();
            syncOverlays();
          }
        }, 1250);
      }
    } else {
      A.playStepActivate();
    }
    syncHUD();
  }

  function attemptManualLatch() {
    if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
    if (state.allLatched) return;
    const phase = getPhase();
    if (phase.isSplit) {
      for (let i = 0; i < phase.lanes.length; i++) {
        if (!state.activated[i] && P.getZoneForTarget(state.lanes[i].displayTemp, phase.lanes[i]) === 'threshold') {
          activateSplitLane(i);
        }
      }
      return;
    }
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    if (activeIdx < 0) return;
    const target = phase.targets[activeIdx];
    const phaseMatches = !target.colorPhase || state.thermalPhase === target.colorPhase;
    if (phaseMatches && evalActiveZone(phase, target) === 'threshold') {
      activateTarget(activeIdx);
    }
  }

  function activateTarget(index) {
    const phase = getPhase();
    if (state.activated[index]) return;

    state.activated[index] = true;
    state.activatedTemps[index] = state.displayTemp;
    state.latchHoldProgress = 0;

    const targetDef = phase.targets[index];
    const tg = P.getTargetGeometry(targetDef);
    const pal = targetDef.colorPhase ? C.THERMAL_PHASES[targetDef.colorPhase] : null;
    if (pal) {
      P.spawnBarrierDissolve(state.particles, tg.center.x, tg.center.y, pal.light, pal.core);
    } else {
      P.spawnCelebrationBurst(state.particles, tg.center.x, tg.center.y, 24);
    }

    if (targetDef.unlocksBarrierId) {
      const bDef = phase.barriers.find((b) => b.id === targetDef.unlocksBarrierId);
      if (bDef) {
        const bg = P.getBarrierGeometry(bDef);
        P.spawnBarrierDissolve(
          state.particles,
          bg.pos.x,
          bg.pos.y,
          pal ? pal.light : '#ffd275',
          pal ? pal.core : '#ff9f2e'
        );
      }
      if (phase.id === 2) {
        state.barrierHintText = 'Gate open — warm to ②';
        state.barrierHintTimer = 2.2;
      } else if (phase.id === 3 && index < phase.targets.length - 1) {
        const nextDef = phase.targets[index + 1];
        state.barrierHintText = `${targetDef.label} open! Next: ${nextDef.colorPhase.toUpperCase()}`;
        state.barrierHintTimer = 2.4;
      }
      state.wasTouchingBarrier = false;
    }

    const doneCount = state.activated.filter(Boolean).length;
    if (doneCount >= phase.targets.length) {
      state.allLatched = true;
      if (targetDef.mode !== 'spatial') state.targetTemp = targetDef.center;
      P.spawnCelebrationBurst(state.particles, phase.lanternMainPos.x, phase.lanternMainPos.y - 20, 32);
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
      A.playStepActivate();
    }

    syncHUD();
  }

  function populateOverloadOverlay() {
    dom.completeEyebrow.textContent = 'PHASE 3 · BARRIER CONTACT';
    dom.completeTitle.textContent = 'Seals Overloaded';
    dom.completeBadge.textContent = 'Wrong Phase Contact';
    dom.completeLesson.innerHTML = 'Match the strip’s <strong>thermal phase</strong> (<kbd>Z</kbd> Cyan, <kbd>X</kbd> Amber, <kbd>C</kbd> Red) before touching each colour gate.';
    dom.replayBtn.textContent = 'Retry Phase 3';
    dom.nextPhaseBtn.classList.add('hidden');
    dom.sandboxBtn.classList.add('hidden');

    const cleared = state.activated.filter(Boolean).length;
    dom.stat1Label.textContent = 'Gates Open';
    dom.stat1Val.textContent = `${cleared} / 3`;
    dom.stat2Label.textContent = 'Time';
    dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
    dom.stat3Label.textContent = 'Wrong Hits';
    dom.stat3Val.textContent = String(state.barrierMistakes);
    dom.stat4Label.textContent = 'Seals Left';
    dom.stat4Val.textContent = '0 / 3';
  }

  function populateTimeoutOverlay() {
    dom.completeEyebrow.textContent = 'PHASE 5 · TIME EXPIRED';
    dom.completeTitle.textContent = 'Heat Window Missed';
    dom.completeBadge.textContent = 'Timer Reached 0.0s';
    dom.completeLesson.innerHTML = 'Watch the <strong>heat meter</strong> and hold <kbd>Shift</kbd> for fine trim as you near <strong>80°C–84°C</strong>, or press <kbd>Space</kbd> the instant it turns gold.';
    dom.replayBtn.textContent = 'Retry Phase 5';
    dom.nextPhaseBtn.classList.add('hidden');
    dom.sandboxBtn.classList.add('hidden');

    const dist = Math.abs(state.displayTemp - 82);
    dom.stat1Label.textContent = 'Final Temp';
    dom.stat1Val.textContent = `${state.displayTemp.toFixed(1)}°C`;
    dom.stat2Label.textContent = 'Target';
    dom.stat2Val.textContent = '80–84°C';
    dom.stat3Label.textContent = 'Off By';
    dom.stat3Val.textContent = `±${dist.toFixed(1)}°C`;
    dom.stat4Label.textContent = 'Time Left';
    dom.stat4Val.textContent = '0.0s';
  }

  function populateMovingOverloadOverlay() {
    dom.completeEyebrow.textContent = 'PHASE 7 · GADGET COLLISION';
    dom.completeTitle.textContent = 'Seals Overloaded';
    dom.completeBadge.textContent = 'Moving Barrier Hit';
    dom.completeLesson.innerHTML = 'Watch each oscillating <strong>Cyan</strong> and <strong>Red</strong> barrier retract before advancing, and pause at the calm <strong>62°C</strong> pocket between tracks.';
    dom.replayBtn.textContent = 'Retry Phase 7';
    dom.nextPhaseBtn.classList.add('hidden');
    dom.sandboxBtn.classList.add('hidden');

    dom.stat1Label.textContent = 'Hits';
    dom.stat1Val.textContent = String(state.movingHits);
    dom.stat2Label.textContent = 'Time';
    dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
    dom.stat3Label.textContent = 'Peak Temp';
    dom.stat3Val.textContent = `${state.peakTemp.toFixed(0)}°C`;
    dom.stat4Label.textContent = 'Seals Left';
    dom.stat4Val.textContent = '0 / 3';
  }

  function populateCompleteStats() {
    const phase = getPhase();
    dom.completeEyebrow.textContent = `${phase.code} COMPLETE`;
    dom.completeTitle.textContent = phase.completeTitle;
    dom.completeLesson.innerHTML = phase.lessonNote;
    dom.replayBtn.textContent = `Replay ${phase.code}`;
    dom.sandboxBtn.classList.remove('hidden');

    if (phase.id < 7) {
      dom.nextPhaseBtn.classList.remove('hidden');
      dom.nextPhaseBtn.textContent = `Phase ${phase.id + 1} →`;
    } else {
      dom.nextPhaseBtn.classList.add('hidden');
    }

    if (phase.id === 1) {
      const lt = state.activatedTemps[0] || 73;
      const err = Math.abs(lt - 73);
      dom.completeBadge.textContent = err <= 1.2 && state.overshootCount === 0 ? 'Master Craftsman' : err <= 2.5 ? 'Golden Balance' : 'Adaptive Tuner';
      dom.stat1Label.textContent = 'Latch Temp';
      dom.stat1Val.textContent = `${lt.toFixed(1)}°C`;
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Peak Temp';
      dom.stat3Val.textContent = `${state.peakTemp.toFixed(1)}°C`;
      dom.stat4Label.textContent = 'Precision';
      dom.stat4Val.textContent = `±${err.toFixed(1)}°C`;
    } else if (phase.id === 2) {
      const avgErr = (Math.abs((state.activatedTemps[0] || 49) - 49) + Math.abs((state.activatedTemps[1] || 91) - 91)) * 0.5;
      dom.completeBadge.textContent = avgErr <= 1.8 && state.blockedBumps === 0 ? 'Master Sequencer' : avgErr <= 3.0 ? 'Balanced Flow' : 'Gate Learned';
      dom.stat1Label.textContent = 'Activations';
      dom.stat1Val.textContent = '2 / 2';
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Avg Error';
      dom.stat3Val.textContent = `±${avgErr.toFixed(1)}°C`;
      dom.stat4Label.textContent = 'Gate Bumps';
      dom.stat4Val.textContent = String(state.blockedBumps);
    } else if (phase.id === 3) {
      dom.completeBadge.textContent = state.barrierMistakes === 0 ? 'Prism Master' : state.barrierMistakes === 1 ? 'Sharp Tuner' : 'Spectrum Cleared';
      dom.stat1Label.textContent = 'Gates Open';
      dom.stat1Val.textContent = '3 / 3';
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Wrong Hits';
      dom.stat3Val.textContent = String(state.barrierMistakes);
      dom.stat4Label.textContent = 'Seals Left';
      dom.stat4Val.textContent = `${state.integrity} / 3`;
    } else if (phase.id === 4) {
      dom.completeBadge.textContent = state.branchHits === 0 ? 'Zero-Touch Flow' : state.branchHits <= 2 ? 'Nimble Guide' : 'Path Found';
      dom.stat1Label.textContent = 'Branch Hits';
      dom.stat1Val.textContent = String(state.branchHits);
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Latch Temp';
      dom.stat3Val.textContent = `${(state.activatedTemps[0] || 92).toFixed(0)}°C`;
      dom.stat4Label.textContent = 'Rail Pos';
      dom.stat4Val.textContent = `${Math.round(state.anchorX)}`;
    } else if (phase.id === 5) {
      const lt = state.activatedTemps[0] || 82;
      const err = Math.abs(lt - 82);
      dom.completeBadge.textContent = err <= 0.6 && state.timeRemaining >= 10 ? 'Chrono Master' : err <= 1.2 ? 'Sharp Timing' : 'Locked In Time';
      dom.stat1Label.textContent = 'Latch Temp';
      dom.stat1Val.textContent = `${lt.toFixed(1)}°C`;
      dom.stat2Label.textContent = 'Time Left';
      dom.stat2Val.textContent = `${state.timeRemaining.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Accuracy';
      dom.stat3Val.textContent = `±${err.toFixed(1)}°C`;
      dom.stat4Label.textContent = 'Peak Temp';
      dom.stat4Val.textContent = `${state.peakTemp.toFixed(1)}°C`;
    } else if (phase.id === 6) {
      const wErr = Math.abs((state.activatedTemps[0] || 59) - 59);
      const eErr = Math.abs((state.activatedTemps[1] || 85) - 85);
      const avgErr = (wErr + eErr) * 0.5;
      dom.completeBadge.textContent = avgErr <= 1.2 ? 'Dual Master' : avgErr <= 2.6 ? 'Harmonized' : 'Terraces Linked';
      dom.stat1Label.textContent = 'Targets';
      dom.stat1Val.textContent = '2 / 2';
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'West ①';
      dom.stat3Val.textContent = `${(state.activatedTemps[0] || 59).toFixed(1)}°C`;
      dom.stat4Label.textContent = 'East ②';
      dom.stat4Val.textContent = `${(state.activatedTemps[1] || 85).toFixed(1)}°C`;
    } else {
      dom.completeBadge.textContent = state.movingHits === 0 ? 'Flawless Timing' : state.movingHits === 1 ? 'Steady Nerves' : 'Barrier Dodged';
      dom.stat1Label.textContent = 'Hits';
      dom.stat1Val.textContent = String(state.movingHits);
      dom.stat2Label.textContent = 'Time';
      dom.stat2Val.textContent = `${state.runTime.toFixed(1)}s`;
      dom.stat3Label.textContent = 'Seals Left';
      dom.stat3Val.textContent = `${state.integrity} / 3`;
      dom.stat4Label.textContent = 'Latch Temp';
      dom.stat4Val.textContent = `${(state.activatedTemps[0] || 94).toFixed(1)}°C`;
    }
  }

  function syncOverlays() {
    dom.titleOverlay.classList.toggle('hidden', state.mode !== 'title');
    dom.hud.classList.toggle('hidden', state.mode === 'title');
    dom.completeOverlay.classList.toggle('hidden', state.mode !== 'complete' && state.mode !== 'overload' && state.mode !== 'timeout');
    dom.sandboxBanner.classList.toggle('hidden', state.mode !== 'sandbox');
    dom.unlatchBtn.classList.toggle('hidden', state.mode !== 'sandbox' || !state.activated.some(Boolean));
  }

  function syncHUD() {
    const phase = getPhase();
    const t = state.displayTemp;
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const zone = evalActiveZone(phase, activeTarget);
    const doneCount = state.activated.filter(Boolean).length;
    const phaseMatches = !activeTarget || !activeTarget.colorPhase || state.thermalPhase === activeTarget.colorPhase;

    dom.tempReadout.textContent = `${Math.round(t)}°C`;
    dom.meterFill.style.width = `${(P.heatRatio(t) * 100).toFixed(1)}%`;
    dom.activationCount.textContent = `${doneCount} / ${phase.targets.length}`;

    if (phase.isSplit) {
      const w = state.lanes[0];
      const e = state.lanes[1];
      dom.westReadout.textContent = `${Math.round(w.displayTemp)}°C`;
      dom.eastReadout.textContent = `${Math.round(e.displayTemp)}°C`;
      if (Math.abs(parseFloat(dom.westSlider.value) - w.targetTemp) > 0.3 && !state.activated[0]) {
        dom.westSlider.value = String(w.targetTemp.toFixed(1));
      }
      if (Math.abs(parseFloat(dom.eastSlider.value) - e.targetTemp) > 0.3 && !state.activated[1]) {
        dom.eastSlider.value = String(e.targetTemp.toFixed(1));
      }
      const wZone = P.getZoneForTarget(w.displayTemp, phase.lanes[0]);
      const eZone = P.getZoneForTarget(e.displayTemp, phase.lanes[1]);
      dom.westStatus.textContent = state.activated[0] ? 'Active ✓' : wZone === 'threshold' ? 'Hold / Space!' : '54–64°C';
      dom.westStatus.className = `zone-badge ${state.activated[0] ? 'zone-latched' : wZone === 'threshold' ? 'zone-threshold' : 'zone-cool'}`;
      dom.eastStatus.textContent = state.activated[1] ? 'Active ✓' : eZone === 'threshold' ? 'Hold / Space!' : '80–90°C';
      dom.eastStatus.className = `zone-badge ${state.activated[1] ? 'zone-latched' : eZone === 'threshold' ? 'zone-threshold' : 'zone-cool'}`;
      dom.step1.classList.toggle('done', Boolean(state.activated[0]));
      dom.step2.classList.toggle('done', Boolean(state.activated[1]));
      dom.step3.classList.toggle('done', state.allLatched);
      dom.scienceBtn.classList.toggle('active', state.showScienceOverlay);
      dom.muteBtn.textContent = A.isMuted() ? '🔇 Sound Off' : '🔊 Sound On';
      if (state.mode === 'sandbox') dom.unlatchBtn.classList.toggle('hidden', !state.activated.some(Boolean));
      return;
    }

    if (phase.hasSpectrum || phase.hasMovingBarriers) {
      let seals = '';
      for (let i = 0; i < (phase.maxIntegrity || 3); i++) seals += i < state.integrity ? '●' : '○';
      dom.integrityChip.textContent = `Seals ${seals}`;
      dom.integrityChip.classList.toggle('warn', state.integrity === 1);
      if (phase.hasSpectrum) {
        dom.phaseCyanBtn.classList.toggle('active', state.thermalPhase === 'cyan');
        dom.phaseAmberBtn.classList.toggle('active', state.thermalPhase === 'amber');
        dom.phaseRedBtn.classList.toggle('active', state.thermalPhase === 'red');
      }
    }

    if (phase.hasRail) {
      dom.branchChip.textContent = `Hits ${state.branchHits}`;
      dom.branchChip.classList.toggle('warn', state.branchHitPulse > 0.2);
      if (Math.abs(parseFloat(dom.railSlider.value) - state.anchorX) > 1 && !state.allLatched) {
        dom.railSlider.value = String(Math.round(state.anchorX));
      }
    }

    if (phase.hasTimer) {
      const tLeft = Math.max(0, state.timeRemaining);
      dom.timerChip.textContent = `⏱ ${tLeft.toFixed(1)}s`;
      dom.timerChip.classList.toggle('timer-warn', !state.allLatched && tLeft <= 8 && tLeft > 4);
      dom.timerChip.classList.toggle('timer-urgent', !state.allLatched && tLeft <= 4);
    }

    if (Math.abs(parseFloat(dom.tempSlider.value) - state.targetTemp) > 0.25 && !state.allLatched) {
      dom.tempSlider.value = String(state.targetTemp.toFixed(1));
    }

    dom.sliderBands.querySelectorAll('.threshold-band').forEach((el) => {
      const idx = Number(el.dataset.targetIdx);
      el.classList.toggle('done', Boolean(state.activated[idx]));
      el.classList.toggle('active', idx === activeIdx);
      el.classList.toggle('locked', !state.activated[idx] && idx !== activeIdx);
    });
    dom.sliderBands.querySelectorAll('.barrier-tick').forEach((el) => {
      const id = el.dataset.barrierId;
      el.classList.toggle('opened', (state.barrierOpen[id] || 0) > 0.3);
    });

    let badgeText = 'Cool — Straight';
    let badgeClass = 'zone-cool';
    if (state.allLatched) {
      badgeText = phase.id === 1 ? 'Circuit Latched' : phase.id === 2 ? 'Both Circuits Active' : phase.id === 3 ? 'All Gates Open' : 'Canopy Latched';
      badgeClass = 'zone-latched';
    } else if (state.barrierHintTimer > 0 && state.barrierHintText) {
      badgeText = state.barrierHintText;
      badgeClass = state.mismatchFlash > 0.1 || state.branchHitPulse > 0.1 || (state.bumpedBarrierId === 'gate-1' && !state.activated[0])
        ? 'zone-overbent'
        : 'zone-approaching';
    } else if (zone === 'threshold' && phaseMatches) {
      badgeText = phase.id === 4 ? 'Inside Latch! Hold / Space' : `${activeTarget.colorPhase ? activeTarget.colorPhase.toUpperCase() + ' Match!' : (phase.id === 2 ? activeTarget.num + ' ' : '') + 'Threshold!'}`;
      badgeClass = 'zone-threshold';
    } else if (phase.hasSpectrum && activeTarget && !phaseMatches) {
      badgeText = `Match ${activeTarget.colorPhase.toUpperCase()} (${C.THERMAL_PHASES[activeTarget.colorPhase].key})`;
      badgeClass = `zone-phase-${activeTarget.colorPhase}`;
    } else if (zone === 'approaching') {
      badgeText = phase.id === 4 ? 'Close — Steer Into Ring' : `Warm toward ${phase.id === 1 ? 'Latch' : activeTarget.label}`;
      badgeClass = 'zone-approaching';
    } else if (zone === 'slightly_hot') {
      badgeText = 'Slightly Past — Cool';
      badgeClass = 'zone-hot';
    } else if (zone === 'overbent') {
      badgeText = 'Overbent! Cool (S / ↓)';
      badgeClass = 'zone-overbent';
    } else if (phase.hasRail) {
      badgeText = 'Weave Around Branches';
    }
    dom.zoneBadge.textContent = badgeText;
    dom.zoneBadge.className = `zone-badge ${badgeClass}`;

    const canSnap = !state.allLatched && zone === 'threshold' && phaseMatches;
    dom.latchBtn.disabled = !canSnap;
    dom.latchBtn.classList.toggle('ready', canSnap);
    if (state.allLatched) {
      dom.latchBtn.textContent = `${doneCount}/${phase.targets.length} Done ✓`;
    } else if (canSnap) {
      dom.latchBtn.textContent = phase.id === 3 ? 'Open Gate (Space)' : phase.id === 2 ? `Activate ${activeTarget.num} (Space)` : 'Snap Latch (Space)';
    } else if (activeTarget) {
      dom.latchBtn.textContent = phase.id === 3
        ? `${activeTarget.colorPhase.toUpperCase()} (${activeTarget.center}°C)`
        : phase.id === 2
          ? `${activeTarget.num} (${activeTarget.low}–${activeTarget.high}°C)`
          : phase.id === 4
            ? 'Guide to Latch'
            : `Latch (${activeTarget.low}–${activeTarget.high}°C)`;
    }

    if (phase.id === 1) {
      dom.step1.classList.toggle('done', state.stepBent);
      dom.step2.classList.toggle('done', Boolean(state.activated[0]) || zone === 'threshold');
      dom.step3.classList.toggle('done', state.allLatched);
    } else if (phase.id === 2) {
      dom.step1.classList.toggle('done', Boolean(state.activated[0]));
      dom.step2.classList.toggle('done', (state.barrierOpen['gate-1'] || 0) > 0.25);
      dom.step3.classList.toggle('done', Boolean(state.activated[1]));
    } else if (phase.id === 3) {
      dom.step1.classList.toggle('done', Boolean(state.activated[0]));
      dom.step2.classList.toggle('done', Boolean(state.activated[1]));
      dom.step3.classList.toggle('done', Boolean(state.activated[2]));
    } else if (phase.id === 4) {
      dom.step1.classList.toggle('done', state.stepPassedLow);
      dom.step2.classList.toggle('done', state.stepPassedMid);
      dom.step3.classList.toggle('done', state.allLatched);
    } else if (phase.id === 7) {
      dom.step1.classList.toggle('done', state.displayTemp > 56);
      dom.step2.classList.toggle('done', state.displayTemp > 80);
      dom.step3.classList.toggle('done', state.allLatched);
    } else {
      dom.step1.classList.toggle('done', state.stepBent);
      dom.step2.classList.toggle('done', Boolean(state.activated[0]) || zone === 'threshold');
      dom.step3.classList.toggle('done', state.allLatched);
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
      if (phase.hasTimer) {
        state.timeRemaining = Math.max(0, state.timeRemaining - dt);
        const ceilSec = Math.ceil(state.timeRemaining);
        if (ceilSec <= 5 && ceilSec >= 1 && ceilSec < state.lastTickSec) {
          state.lastTickSec = ceilSec;
          A.playCountdownTick(ceilSec <= 3);
        }
        if (state.timeRemaining <= 0) {
          state.mode = 'timeout';
          A.playTimerExpired();
          populateTimeoutOverlay();
          syncOverlays();
          syncHUD();
          return;
        }
      }
    }
    if (state.barrierBumpPulse > 0) state.barrierBumpPulse = Math.max(0, state.barrierBumpPulse - dt * 2.6);
    if (state.branchHitPulse > 0) state.branchHitPulse = Math.max(0, state.branchHitPulse - dt * 2.4);
    if (state.movingHitPulse > 0) state.movingHitPulse = Math.max(0, state.movingHitPulse - dt * 2.4);
    if (state.barrierHintTimer > 0) state.barrierHintTimer = Math.max(0, state.barrierHintTimer - dt);
    if (state.mismatchCooldown > 0) state.mismatchCooldown = Math.max(0, state.mismatchCooldown - dt);
    if (state.mismatchFlash > 0) state.mismatchFlash = Math.max(0, state.mismatchFlash - dt * 2.1);

    if (phase.isSplit) {
      const rate = keys.shift ? C.HEAT_SLEW_FINE : C.HEAT_SLEW_RATE;
      const dirs = [
        (keys.w ? 1 : 0) - (keys.s ? 1 : 0),       // West lane: W / S
        (keys.up ? 1 : 0) - (keys.down ? 1 : 0),   // East lane: ↑ / ↓
      ];
      for (let i = 0; i < phase.lanes.length; i++) {
        const lane = phase.lanes[i];
        const ls = state.lanes[i];
        if (interactive && !state.activated[i] && dirs[i] !== 0) {
          state.hasInteracted = true;
          ls.targetTemp = Math.max(C.T_MIN, Math.min(C.T_MAX, ls.targetTemp + dirs[i] * rate * dt));
        }
        const a = 1 - Math.exp(-dt / C.THERMAL_TAU);
        ls.stripTemp += (ls.targetTemp - ls.stripTemp) * a;
        ls.displayVel += ((ls.stripTemp - ls.displayTemp) * C.SPRING_STIFFNESS - ls.displayVel * C.SPRING_DAMPING) * dt;
        ls.displayTemp = Math.max(C.T_MIN - 2, Math.min(C.T_MAX + 4, ls.displayTemp + ls.displayVel * dt));

        const zone = P.getZoneForTarget(ls.displayTemp, lane);
        if (zone === 'threshold' && ls.lastZone !== 'threshold' && !state.activated[i]) {
          A.playThresholdEnter();
        }
        ls.lastZone = zone;

        if (interactive && !state.activated[i]) {
          if (zone === 'threshold') {
            ls.holdProgress = Math.min(1, ls.holdProgress + dt / phase.holdDuration);
            if (ls.holdProgress >= 1) activateSplitLane(i);
          } else {
            ls.holdProgress = Math.max(0, ls.holdProgress - dt * 1.4);
          }
        }
        ls.latchAnim += ((state.activated[i] ? 1 : 0) - ls.latchAnim) * (1 - Math.exp(-dt * 16));
        state.laneGlows[i] += ((state.activated[i] ? 1 : 0) - state.laneGlows[i]) * (1 - Math.exp(-dt * 3.5));
      }
      state.lanternGlow = Math.max(state.laneGlows[0], state.laneGlows[1]);
      P.updateParticles(state.particles, dt, state);
      if (state.mode !== 'title') syncHUD();
      return;
    }

    if (interactive && !state.allLatched) {
      const rate = keys.shift ? C.HEAT_SLEW_FINE : C.HEAT_SLEW_RATE;
      const heatDir = (keys.up || btnHold.up ? 1 : 0) - (keys.down || btnHold.down ? 1 : 0);
      if (heatDir !== 0) {
        state.hasInteracted = true;
        state.targetTemp = Math.max(C.T_MIN, Math.min(C.T_MAX, state.targetTemp + heatDir * rate * dt));
      }

      if (phase.hasRail) {
        const sRate = keys.shift ? phase.railSlideFine : phase.railSlideRate;
        const slideDir = (keys.right || btnHold.right ? 1 : 0) - (keys.left || btnHold.left ? 1 : 0);
        if (slideDir !== 0) {
          state.hasInteracted = true;
          state.targetAnchorX = Math.max(phase.railMinX, Math.min(phase.railMaxX, state.targetAnchorX + slideDir * sRate * dt));
        }
      }
    }

    const blockingBarrier = interactive && !state.allLatched
      ? P.getBlockingBarrier(phase, state.activated, phase.hasSpectrum ? state.thermalPhase : null)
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

    // Integrate thermal lag & spring
    const prevTemp = state.displayTemp;
    const prevAx = state.anchorX;

    const alpha = 1 - Math.exp(-dt / C.THERMAL_TAU);
    state.stripTemp += (state.targetTemp - state.stripTemp) * alpha;

    const force = (state.stripTemp - state.displayTemp) * C.SPRING_STIFFNESS;
    const damp = -state.displayVel * C.SPRING_DAMPING;
    state.displayVel += (force + damp) * dt;
    let nextTemp = Math.max(C.T_MIN - 2, Math.min(C.T_MAX + 4, state.displayTemp + state.displayVel * dt));

    if (blockingBarrier && nextTemp > blockingBarrier.stopTemp + 0.5) {
      nextTemp = blockingBarrier.stopTemp + 0.5;
      if (state.displayVel > 0) state.displayVel *= -0.25;
      triggerBarrierBump(blockingBarrier);
    }

    // Phase 4: axis-separated strip-to-branch collision resolution!
    if (phase.hasRail && phase.branches && interactive && !state.allLatched) {
      const railAlpha = 1 - Math.exp(-dt * 12);
      const nextAx = prevAx + (state.targetAnchorX - prevAx) * railAlpha;

      let resolvedAx = prevAx;
      let resolvedTemp = prevTemp;
      let anyHit = null;

      // 1. Try advancing horizontal rail slide
      const hitX = P.checkBranchCollision(nextAx, prevTemp, phase.branches);
      if (!hitX) {
        resolvedAx = nextAx;
      } else {
        anyHit = hitX;
        state.targetAnchorX = prevAx;
      }

      // 2. Try advancing thermal bend
      const hitT = P.checkBranchCollision(resolvedAx, nextTemp, phase.branches);
      if (!hitT) {
        resolvedTemp = nextTemp;
      } else {
        anyHit = anyHit || hitT;
        state.stripTemp = resolvedTemp;
        state.displayVel = -state.displayVel * 0.25;
        // Gently hold setpoint back near safe contact limit
        if (state.targetTemp > resolvedTemp + 1.5) state.targetTemp = resolvedTemp;
        if (state.targetTemp < resolvedTemp - 1.5) state.targetTemp = resolvedTemp;
      }

      if (anyHit) {
        triggerBranchHit(anyHit);
      } else {
        state.wasTouchingBranch = false;
      }

      state.anchorX = resolvedAx;
      state.displayTemp = resolvedTemp;

      // Track branch-clearing milestones
      const tip = P.tipAtTemp(state.displayTemp, state.anchorX);
      if (tip.y < 386) state.stepPassedLow = true;
      if (tip.y < 312) state.stepPassedMid = true;
    } else {
      state.displayTemp = nextTemp;
    }

    // Phase 7: Moving Red & Cyan barrier gadget collision check!
    if (phase.hasMovingBarriers && interactive && !state.allLatched && state.mismatchCooldown <= 0) {
      const mHit = P.checkMovingBarrierCollision(state.displayTemp, phase.movingBarriers, elapsedAnim);
      if (mHit) {
        const gDef = mHit.gadget.def;
        state.hitMovingId = gDef.id;
        state.movingHitPulse = 1.0;
        state.mismatchCooldown = 1.0;
        state.mismatchFlash = 1.0;
        state.movingHits += 1;
        state.barrierHintText = `Hit moving ${gDef.label} gadget!`;
        state.barrierHintTimer = 1.8;
        state.targetTemp = Math.max(C.T_MIN, gDef.recoilTemp);
        state.displayVel = -34;
        const pal = C.THERMAL_PHASES[gDef.colorPhase];
        P.spawnBarrierDissolve(state.particles, mHit.contactX, mHit.contactY, pal.light, pal.core);
        A.playMismatchBump();

        if (state.mode === 'playing') {
          state.integrity = Math.max(0, state.integrity - 1);
          if (state.integrity === 0) {
            state.mode = 'overload';
            populateMovingOverloadOverlay();
            syncOverlays();
          }
        }
      }
    }

    if (state.mode === 'playing') state.peakTemp = Math.max(state.peakTemp, state.displayTemp);

    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const zone = evalActiveZone(phase, activeTarget);
    const phaseMatches = !activeTarget || !activeTarget.colorPhase || state.thermalPhase === activeTarget.colorPhase;

    if (!state.stepBent && state.displayTemp > C.T_AMBIENT + 12) state.stepBent = true;
    if (zone === 'threshold' && phaseMatches && state.lastZone !== 'threshold' && !state.allLatched) {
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
      if (zone === 'threshold' && phaseMatches) {
        state.latchHoldProgress = Math.min(1, state.latchHoldProgress + dt / phase.holdDuration);
        if (state.latchHoldProgress >= 1) {
          activateTarget(activeIdx);
        }
      } else {
        state.latchHoldProgress = Math.max(0, state.latchHoldProgress - dt * 1.45);
      }
    }

    for (let i = 0; i < phase.targets.length; i++) {
      const ta = state.activated[i] ? 1 : 0;
      state.targetAnims[i] += (ta - state.targetAnims[i]) * (1 - Math.exp(-dt * 16));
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

    if (phase.id === 3) {
      C.THERMAL_PHASE_ORDER.forEach((key, idx) => {
        const tg = state.activated[idx] ? 1 : 0;
        state.spectrumLanternGlow[key] += (tg - state.spectrumLanternGlow[key]) * (1 - Math.exp(-dt * 4.0));
      });
    }

    P.updateParticles(state.particles, dt, state);
    A.updateThermalAudio(state.displayTemp, phaseMatches ? zone : 'cool', state.displayVel, state.allLatched);

    if (state.mode !== 'title') syncHUD();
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
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      A.ensureInit();

      if (e.code === 'KeyW') keys.w = true;
      if (e.code === 'KeyS') keys.s = true;
      if (e.code === 'ArrowUp' || (e.code === 'KeyW' && !getPhase().isSplit)) keys.up = true;
      if (e.code === 'ArrowDown' || (e.code === 'KeyS' && !getPhase().isSplit)) keys.down = true;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.key === 'Shift') keys.shift = true;

      if (state.mode === 'playing' || state.mode === 'sandbox') {
        if (getPhase().hasSpectrum) {
          if (e.code === 'KeyZ') setThermalPhase('cyan');
          if (e.code === 'KeyX') setThermalPhase('amber');
          if (e.code === 'KeyC') setThermalPhase('red');
          if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ') cycleThermalPhase(-1);
          if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyE') cycleThermalPhase(1);
        }
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        if (state.mode === 'title') launchPhase(state.phaseId, 'playing');
        else if (state.mode === 'complete' || state.mode === 'overload' || state.mode === 'timeout') resetPhase('playing');
        else attemptManualLatch();
      }
      if (e.code === 'Digit1' && state.mode !== 'title') launchPhase(1, 'playing');
      if (e.code === 'Digit2' && state.mode !== 'title') launchPhase(2, 'playing');
      if (e.code === 'Digit3' && state.mode !== 'title') launchPhase(3, 'playing');
      if (e.code === 'Digit4' && state.mode !== 'title') launchPhase(4, 'playing');
      if (e.code === 'Digit5' && state.mode !== 'title') launchPhase(5, 'playing');
      if (e.code === 'Digit6' && state.mode !== 'title') launchPhase(6, 'playing');
      if (e.code === 'Digit7' && state.mode !== 'title') launchPhase(7, 'playing');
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
      if (e.code === 'KeyW') keys.w = false;
      if (e.code === 'KeyS') keys.s = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
      if (e.key === 'Shift') keys.shift = false;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (state.mode !== 'playing' && state.mode !== 'sandbox') return;
      A.ensureInit();
      const pt = clientToWorld(e.clientX, e.clientY);
      const phase = getPhase();

      if (phase.isSplit) {
        const idx = pt.x < phase.dividerX ? 0 : 1;
        if (!state.activated[idx]) {
          const lane = phase.lanes[idx];
          const ls = state.lanes[idx];
          const tip = P.tipAtTemp(lane.center, lane.anchor.x, lane.anchor.y, lane.length);
          if (P.getZoneForTarget(ls.displayTemp, lane) === 'threshold' && Math.hypot(pt.x - tip.x, pt.y - tip.y) < 50) {
            activateSplitLane(idx);
            return;
          }
          state.dragLane = idx;
          state.hasInteracted = true;
          ls.targetTemp = P.tempFromPointer(pt.x, pt.y, lane.anchor.x, lane.anchor.y, lane.length);
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      if (phase.hasSpectrum && Math.hypot(pt.x - C.BRAZIER_POS.x, pt.y - C.BRAZIER_POS.y) < 46) {
        cycleThermalPhase(1);
        return;
      }

      const activeIdx = P.getActiveTargetIndex(phase, state.activated);
      if (!state.allLatched && activeIdx >= 0) {
        const target = phase.targets[activeIdx];
        const tg = P.getTargetGeometry(target);
        const matches = !target.colorPhase || state.thermalPhase === target.colorPhase;
        if (matches && evalActiveZone(phase, target) === 'threshold') {
          if (Math.hypot(pt.x - tg.center.x, pt.y - tg.center.y) < 52) {
            activateTarget(activeIdx);
            return;
          }
        }
      }

      if (!state.allLatched) {
        const ax = currentAnchorX();
        const tip = P.tipAtTemp(state.displayTemp, ax);
        const distTip = Math.hypot(pt.x - tip.x, pt.y - tip.y);
        const distAnchor = Math.hypot(pt.x - ax, pt.y - C.STRIP_ANCHOR.y);
        if (distTip < 115 || (distAnchor > 100 && distAnchor < 380)) {
          state.draggingStrip = true;
          state.hasInteracted = true;
          if (phase.hasRail) {
            const sol = P.solveRailAndTempFromPointer(pt.x, pt.y, phase.railMinX, phase.railMaxX, state.anchorX);
            state.targetAnchorX = sol.anchorX;
            state.targetTemp = sol.temp;
          } else {
            state.targetTemp = P.tempFromPointer(pt.x, pt.y, ax);
          }
          canvas.setPointerCapture(e.pointerId);
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const pt = clientToWorld(e.clientX, e.clientY);
      const phase = getPhase();
      if (phase.isSplit) {
        const idx = pt.x < phase.dividerX ? 0 : 1;
        const lane = phase.lanes[idx];
        const tip = P.tipAtTemp(state.lanes[idx].displayTemp, lane.anchor.x, lane.anchor.y, lane.length);
        state.hoverLane = !state.activated[idx] && Math.hypot(pt.x - tip.x, pt.y - tip.y) < 56 ? idx : -1;
        canvas.style.cursor = state.dragLane >= 0 ? 'grabbing' : state.hoverLane >= 0 ? 'grab' : 'default';
        if (state.dragLane >= 0 && !state.activated[state.dragLane]) {
          const dl = phase.lanes[state.dragLane];
          state.lanes[state.dragLane].targetTemp = P.tempFromPointer(pt.x, pt.y, dl.anchor.x, dl.anchor.y, dl.length);
        }
        return;
      }
      const ax = currentAnchorX();
      const tip = P.tipAtTemp(state.displayTemp, ax);
      state.hoveringStrip = !state.allLatched && Math.hypot(pt.x - tip.x, pt.y - tip.y) < 58;
      canvas.style.cursor = state.draggingStrip ? 'grabbing' : state.hoveringStrip ? 'grab' : 'default';

      if (state.draggingStrip && !state.allLatched) {
        if (phase.hasRail) {
          const sol = P.solveRailAndTempFromPointer(pt.x, pt.y, phase.railMinX, phase.railMaxX, state.anchorX);
          state.targetAnchorX = sol.anchorX;
          state.targetTemp = sol.temp;
        } else {
          state.targetTemp = P.tempFromPointer(pt.x, pt.y, ax);
        }
      }
    });

    const endDrag = () => {
      state.draggingStrip = false;
      state.dragLane = -1;
      canvas.style.cursor = 'default';
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // UI Buttons
    dom.startP1Btn.addEventListener('click', () => launchPhase(1, 'playing'));
    dom.startP2Btn.addEventListener('click', () => launchPhase(2, 'playing'));
    dom.startP3Btn.addEventListener('click', () => launchPhase(3, 'playing'));
    dom.startP4Btn.addEventListener('click', () => launchPhase(4, 'playing'));
    dom.startP5Btn.addEventListener('click', () => launchPhase(5, 'playing'));
    dom.startP6Btn.addEventListener('click', () => launchPhase(6, 'playing'));
    dom.startP7Btn.addEventListener('click', () => launchPhase(7, 'playing'));
    dom.navP1.addEventListener('click', () => launchPhase(1, 'playing'));
    dom.navP2.addEventListener('click', () => launchPhase(2, 'playing'));
    dom.navP3.addEventListener('click', () => launchPhase(3, 'playing'));
    dom.navP4.addEventListener('click', () => launchPhase(4, 'playing'));
    dom.navP5.addEventListener('click', () => launchPhase(5, 'playing'));
    dom.navP6.addEventListener('click', () => launchPhase(6, 'playing'));
    dom.navP7.addEventListener('click', () => launchPhase(7, 'playing'));
    dom.nextPhaseBtn.addEventListener('click', () => launchPhase(Math.min(7, state.phaseId + 1), 'playing'));

    dom.westSlider.addEventListener('input', (e) => {
      if (state.activated[0] || !getPhase().isSplit) return;
      A.ensureInit();
      state.lanes[0].targetTemp = parseFloat(e.target.value);
    });
    dom.eastSlider.addEventListener('input', (e) => {
      if (state.activated[1] || !getPhase().isSplit) return;
      A.ensureInit();
      state.lanes[1].targetTemp = parseFloat(e.target.value);
    });
    dom.replayBtn.addEventListener('click', () => resetPhase('playing'));
    dom.sandboxBtn.addEventListener('click', enterSandbox);
    dom.resetBtn.addEventListener('click', () => resetPhase('playing'));
    dom.unlatchBtn.addEventListener('click', unlatchInSandbox);
    dom.latchBtn.addEventListener('click', () => {
      A.ensureInit();
      attemptManualLatch();
    });

    dom.phaseCyanBtn.addEventListener('click', () => setThermalPhase('cyan'));
    dom.phaseAmberBtn.addEventListener('click', () => setThermalPhase('amber'));
    dom.phaseRedBtn.addEventListener('click', () => setThermalPhase('red'));

    dom.railSlider.addEventListener('input', (e) => {
      if (state.allLatched || !getPhase().hasRail) return;
      A.ensureInit();
      state.hasInteracted = true;
      state.targetAnchorX = parseFloat(e.target.value);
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
    bindHold(dom.railLeftBtn, 'left');
    bindHold(dom.railRightBtn, 'right');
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
