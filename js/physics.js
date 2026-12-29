/**
 * Bimetallic Strip Physics, Geometry & Thermal Simulation
 * Models exact Timoshenko-inspired circular-arc differential curvature:
 *   Brass (bottom/outer, α = 19e-6/°C) expands faster than
 *   Invar (top/inner, α = 1.2e-6/°C), curling the strip upward with heat.
 * Supports single-target (Phase 1) and sequential dual-target + amber barrier
 * collision geometry (Phase 2).
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  const C = BG.CONSTANTS;

  function curvatureAtTemp(temp) {
    return -C.CURVATURE_GAIN * (temp - C.T_AMBIENT);
  }

  function sampleArcPoint(s, kappa, baseAngle) {
    const x0 = C.STRIP_ANCHOR.x;
    const y0 = C.STRIP_ANCHOR.y;
    const t0 = baseAngle !== undefined ? baseAngle : C.STRIP_BASE_ANGLE;
    const theta = t0 + kappa * s;

    if (Math.abs(kappa) < 1e-6) {
      return {
        x: x0 + s * Math.cos(t0),
        y: y0 + s * Math.sin(t0),
        angle: t0,
        nx: -Math.sin(t0),
        ny: Math.cos(t0),
      };
    }

    const x = x0 + (Math.sin(theta) - Math.sin(t0)) / kappa;
    const y = y0 - (Math.cos(theta) - Math.cos(t0)) / kappa;
    return {
      x,
      y,
      angle: theta,
      nx: -Math.sin(theta),
      ny: Math.cos(theta),
    };
  }

  function tipAtTemp(temp, baseAngle) {
    return sampleArcPoint(C.STRIP_LENGTH, curvatureAtTemp(temp), baseAngle);
  }

  function sampleStripGeometry(temp, segs, baseAngle) {
    const count = segs || C.STRIP_SEGMENTS;
    const kappa = curvatureAtTemp(temp);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const s = u * C.STRIP_LENGTH;
      const p = sampleArcPoint(s, kappa, baseAngle);
      p.u = u;
      p.s = s;
      pts.push(p);
    }
    return { points: pts, kappa, tip: pts[pts.length - 1] };
  }

  /**
   * Compute geometry for a single target definition.
   * Targets with an explicit worldPos (Phase 4) use that fixed coordinate!
   */
  function getTargetGeometry(target) {
    if (target.worldPos) {
      const p = { x: target.worldPos.x, y: target.worldPos.y, angle: -1.0, nx: 0.84, ny: 0.54 };
      return { def: target, low: p, center: p, high: p };
    }
    return {
      def: target,
      low: tipAtTemp(target.low),
      center: tipAtTemp(target.center),
      high: tipAtTemp(target.high),
    };
  }

  /**
   * Legacy single-latch geometry helper.
   */
  function getLatchGeometry() {
    return getTargetGeometry(C.PHASES[1].targets[0]);
  }

  /**
   * Compute exact arc geometries for all targets in a phase.
   */
  function getPhaseTargetsGeometry(phase) {
    return phase.targets.map(getTargetGeometry);
  }

  /**
   * Compute exact arc position and outward radial normal for an amber barrier.
   */
  function getBarrierGeometry(barrier) {
    const pos = tipAtTemp(barrier.temp);
    const stop = tipAtTemp(barrier.stopTemp);
    // Outward radial unit vector from strip anchor through barrier point
    const dx = pos.x - C.STRIP_ANCHOR.x;
    const dy = pos.y - C.STRIP_ANCHOR.y;
    const len = Math.hypot(dx, dy) || 1;
    const rx = dx / len;
    const ry = dy / len;
    return {
      def: barrier,
      pos,
      stop,
      rx,
      ry,
      angle: Math.atan2(ry, rx),
    };
  }

  /**
   * Return the lowest active (closed) barrier that stops the strip's upward travel.
   * For Phase 3 colour barriers, passing through requires matching the active thermalPhase.
   */
  function getBlockingBarrier(phase, activatedFlags, thermalPhase) {
    let best = null;
    for (let i = 0; i < phase.barriers.length; i++) {
      const b = phase.barriers[i];
      const unlocked = b.unlockedBy !== null && Boolean(activatedFlags[b.unlockedBy]);
      if (unlocked) continue;
      // In Phase 3, if the player's colour matches this barrier, they can enter its resonance zone!
      if (b.kind === 'colour' && thermalPhase && b.colorPhase === thermalPhase) {
        continue;
      }
      if (!best || b.stopTemp < best.stopTemp) {
        best = b;
      }
    }
    return best;
  }

  function tempFromPointer(wx, wy, baseAngle) {
    let bestTemp = C.T_MIN;
    let bestDistSq = Infinity;
    const steps = 190;
    for (let i = 0; i <= steps; i++) {
      const t = C.T_MIN + (i / steps) * (C.T_MAX - C.T_MIN);
      const p = tipAtTemp(t, baseAngle);
      const dx = wx - p.x;
      const dy = wy - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestTemp = t;
      }
    }
    return bestTemp;
  }

  /**
   * 2D inverse kinematics helper for Phase 4: solve nearest (temp, pivotAngle)
   * whose curved tip reaches the player's cursor while dragging around branches.
   */
  function solveStripIK(wx, wy) {
    let bestTemp = C.T_MIN;
    let bestAngle = C.PIVOT_DEFAULT;
    let bestDistSq = Infinity;
    for (let a = C.PIVOT_MIN; a <= C.PIVOT_MAX + 0.001; a += 0.03) {
      for (let t = C.T_MIN; t <= C.T_MAX; t += 2.5) {
        const p = tipAtTemp(t, a);
        const dx = wx - p.x;
        const dy = wy - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestTemp = t;
          bestAngle = a;
        }
      }
    }
    return { temp: bestTemp, angle: bestAngle };
  }

  /**
   * Exact basic collision detection between the curved bimetallic strip
   * centerline (radius 8px) and circular bonsai branch obstacle nodes.
   */
  function detectBranchCollision(temp, baseAngle, branches) {
    if (!branches || !branches.length) return null;
    const stripR = C.STRIP_THICKNESS * 0.5;
    const geo = sampleStripGeometry(temp, 30, baseAngle);

    for (let i = 2; i < geo.points.length; i++) {
      const p = geo.points[i];
      for (let j = 0; j < branches.length; j++) {
        const b = branches[j];
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const dist = Math.hypot(dx, dy);
        const minDist = b.r + stripR;
        if (dist < minDist) {
          return {
            branch: b,
            x: p.x,
            y: p.y,
            nx: dist > 0.001 ? dx / dist : 1,
            ny: dist > 0.001 ? dy / dist : 0,
            penetration: minDist - dist,
          };
        }
      }
    }
    return null;
  }

  function spawnWoodDust(particles, x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 28 + Math.random() * 68;
      particles.sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
        size: 2.0 + Math.random() * 2.4,
        color: i % 2 === 0 ? '#f4cfd4' : '#b8946e',
      });
    }
  }

  function heatRatio(temp) {
    return Math.max(0, Math.min(1, (temp - C.T_MIN) / (C.T_MAX - C.T_MIN)));
  }

  function strainInfo(temp) {
    const dT = Math.max(0, temp - C.T_AMBIENT);
    return {
      dT,
      brassPct: C.ALPHA_BRASS * dT * 100,
      invarPct: C.ALPHA_INVAR * dT * 100,
      diffPct: (C.ALPHA_BRASS - C.ALPHA_INVAR) * dT * 100,
    };
  }

  /**
   * Find the next unactivated target in sequence.
   */
  function getActiveTargetIndex(phase, activatedFlags) {
    for (let i = 0; i < phase.targets.length; i++) {
      if (!activatedFlags[i]) return i;
    }
    return -1;
  }

  /**
   * Classify strip temperature relative to the current active target (or Phase 1 latch).
   */
  function getZoneForTarget(temp, target) {
    if (!target) return 'complete';
    if (temp >= target.low && temp <= target.high) return 'threshold';
    if (temp < target.low) return temp >= target.nearLow ? 'approaching' : 'cool';
    return temp <= target.nearHigh ? 'slightly_hot' : 'overbent';
  }

  function getZone(temp) {
    return getZoneForTarget(temp, C.PHASES[1].targets[0]);
  }

  /* =====================================================================
   * PARTICLE SYSTEM
   * ===================================================================== */
  function createParticles() {
    const petals = [];
    for (let i = 0; i < 16; i++) {
      petals.push(spawnPetal(Math.random() * C.WORLD_W, Math.random() * C.WORLD_H));
    }
    return {
      petals,
      heatWisps: [],
      sparks: [],
      bursts: [],
    };
  }

  function spawnPetal(x, y) {
    return {
      x: x !== undefined ? x : -20 + Math.random() * (C.WORLD_W * 0.65),
      y: y !== undefined ? y : -15 - Math.random() * 40,
      vx: 14 + Math.random() * 20,
      vy: 11 + Math.random() * 14,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.4,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.35,
      tint: Math.random() > 0.3 ? '#f7d6d9' : '#fbeae5',
    };
  }

  function spawnSpark(list, x, y, color, speedScale) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (30 + Math.random() * 85) * (speedScale || 1);
    list.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      life: 0,
      maxLife: 0.35 + Math.random() * 0.45,
      size: 1.5 + Math.random() * 2.5,
      color: color || '#ffd97a',
    });
  }

  function spawnCelebrationBurst(particles, x, y, count) {
    const n = count || 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const sp = 55 + Math.random() * 130;
      particles.bursts.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.7,
        size: 2.2 + Math.random() * 3.2,
        color: i % 3 === 0 ? '#fff2bd' : i % 3 === 1 ? '#ffc658' : '#f7cfd4',
      });
    }
  }

  function spawnBarrierDissolve(particles, x, y, colorA, colorB) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 95;
      particles.bursts.push({
        x: x + (Math.random() - 0.5) * 44,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(a) * sp * 0.65,
        vy: -Math.abs(Math.sin(a) * sp) - 35,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.55,
        size: 2.5 + Math.random() * 3.4,
        color: i % 2 === 0 ? (colorA || '#ffd275') : (colorB || '#ff9f2e'),
      });
    }
  }

  function updateParticles(particles, dt, state) {
    const ratio = heatRatio(state.stripTemp);
    const tip = tipAtTemp(state.displayTemp, state.displayPivot);
    const phase = C.PHASES[state.phaseId];
    const activeIdx = getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const zone = activeTarget ? getZoneForTarget(state.displayTemp, activeTarget) : 'complete';

    const breezeBoost = state.allLatched ? 1.25 : 1.0;
    for (let i = 0; i < particles.petals.length; i++) {
      const p = particles.petals[i];
      p.swayPhase += dt * 1.4;
      p.x += (p.vx + Math.sin(p.swayPhase) * 14) * breezeBoost * dt;
      p.y += (p.vy + Math.cos(p.swayPhase * 0.7) * 4) * dt;
      p.rot += p.vrot * dt;
      if (p.x > C.WORLD_W + 40 || p.y > C.WORLD_H + 30) {
        particles.petals[i] = spawnPetal(
          Math.random() > 0.45 ? -25 : Math.random() * C.WORLD_W * 0.75,
          Math.random() > 0.45 ? Math.random() * C.WORLD_H * 0.45 : -20
        );
      }
    }

    if (ratio > 0.14 && Math.random() < dt * (2.5 + ratio * 10)) {
      const fromStrip = Math.random() < 0.45;
      const sx = fromStrip
        ? C.STRIP_ANCHOR.x + 20 + Math.random() * 140
        : C.BRAZIER_POS.x + (Math.random() - 0.5) * 62;
      const sy = fromStrip
        ? C.STRIP_ANCHOR.y - Math.random() * 35
        : C.BRAZIER_POS.y - 16;
      particles.heatWisps.push({
        x: sx,
        y: sy,
        vx: (Math.random() - 0.5) * 10,
        vy: -24 - ratio * 42 - Math.random() * 18,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.85,
        radius: 6 + Math.random() * 9,
        hot: activeTarget ? state.stripTemp > activeTarget.high : false,
      });
    }

    for (let i = particles.heatWisps.length - 1; i >= 0; i--) {
      const w = particles.heatWisps[i];
      w.life += dt;
      w.x += (w.vx + Math.sin(w.life * 6 + w.radius) * 12) * dt;
      w.y += w.vy * dt;
      w.radius += dt * 7;
      if (w.life >= w.maxLife) particles.heatWisps.splice(i, 1);
    }

    if (!state.allLatched && zone === 'threshold' && Math.random() < dt * 16) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#ffe58a', 0.75);
    } else if (!state.allLatched && zone === 'approaching' && Math.random() < dt * 4.5) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#f5b856', 0.45);
    } else if (!state.allLatched && zone === 'overbent' && Math.random() < dt * 7.5) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#ff6d3d', 0.65);
    }

    if (state.barrierBumpPulse > 0.25 && Math.random() < dt * 14) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#ffba52', 0.85);
    }

    for (let i = particles.sparks.length - 1; i >= 0; i--) {
      const s = particles.sparks[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 120 * dt;
      if (s.life >= s.maxLife) particles.sparks.splice(i, 1);
    }

    for (let i = particles.bursts.length - 1; i >= 0; i--) {
      const b = particles.bursts[i];
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.25, dt);
      b.vy += 90 * dt;
      if (b.life >= b.maxLife) particles.bursts.splice(i, 1);
    }
  }

  BG.Physics = {
    curvatureAtTemp,
    sampleArcPoint,
    tipAtTemp,
    sampleStripGeometry,
    getTargetGeometry,
    getLatchGeometry,
    getPhaseTargetsGeometry,
    getBarrierGeometry,
    getBlockingBarrier,
    tempFromPointer,
    solveStripIK,
    detectBranchCollision,
    spawnWoodDust,
    heatRatio,
    strainInfo,
    getActiveTargetIndex,
    getZoneForTarget,
    getZone,
    createParticles,
    spawnCelebrationBurst,
    spawnBarrierDissolve,
    updateParticles,
  };
})(window.BonsaiGame);
