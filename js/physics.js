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

  function sampleArcPoint(s, kappa, anchorX, anchorY) {
    const x0 = anchorX !== undefined ? anchorX : C.STRIP_ANCHOR.x;
    const y0 = anchorY !== undefined ? anchorY : C.STRIP_ANCHOR.y;
    const t0 = C.STRIP_BASE_ANGLE;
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

  function tipAtTemp(temp, anchorX, anchorY, stripLength) {
    const L = stripLength !== undefined ? stripLength : C.STRIP_LENGTH;
    return sampleArcPoint(L, curvatureAtTemp(temp), anchorX, anchorY);
  }

  function sampleStripGeometry(temp, segs, anchorX, anchorY, stripLength) {
    const count = segs || C.STRIP_SEGMENTS;
    const L = stripLength !== undefined ? stripLength : C.STRIP_LENGTH;
    const kappa = curvatureAtTemp(temp);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const s = u * L;
      const p = sampleArcPoint(s, kappa, anchorX, anchorY);
      p.u = u;
      p.s = s;
      pts.push(p);
    }
    return { points: pts, kappa, tip: pts[pts.length - 1] };
  }

  /**
   * Shortest distance from point (px, py) to segment (x1, y1)-(x2, y2).
   */
  function distPointToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) {
      return { dist: Math.hypot(px - x1, py - y1), cx: x1, cy: y1 };
    }
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return { dist: Math.hypot(px - cx, py - cy), cx, cy };
  }

  /**
   * Detect collision between the full curved bimetallic strip body/tip and
   * all capsule-shaped bonsai branch obstacles.
   * Returns null if clear, or { branch, point, contactX, contactY, dist, penetration }.
   */
  function checkBranchCollision(anchorX, temp, branches) {
    if (!branches || branches.length === 0) return null;
    const geo = sampleStripGeometry(temp, 30, anchorX);
    const stripHalf = C.STRIP_THICKNESS * 0.5;
    let deepest = null;

    for (let bi = 0; bi < branches.length; bi++) {
      const b = branches[bi];
      const threshold = b.r + stripHalf;
      for (let pi = 0; pi < geo.points.length; pi++) {
        const p = geo.points[pi];
        const res = distPointToSegment(p.x, p.y, b.x1, b.y1, b.x2, b.y2);
        const pen = threshold - res.dist;
        if (pen > 0 && (!deepest || pen > deepest.penetration)) {
          deepest = {
            branch: b,
            point: p,
            contactX: (p.x + res.cx) * 0.5,
            contactY: (p.y + res.cy) * 0.5,
            dist: res.dist,
            penetration: pen,
          };
        }
      }
    }
    return deepest;
  }

  /**
   * Compute live horizontal capsule position of an oscillating moving barrier gadget.
   */
  function getMovingBarrierState(bDef, time) {
    const u = (Math.sin(time * bDef.speed + bDef.phase) + 1) * 0.5; // 0 = left/blocking, 1 = right/retracted
    const cx = bDef.minX + (bDef.maxX - bDef.minX) * u;
    return {
      def: bDef,
      cx,
      y: bDef.y,
      x1: cx - bDef.halfLen,
      x2: cx + bDef.halfLen,
      r: bDef.r,
      u,
      isOpen: u > 0.52,
    };
  }

  /**
   * Check real-time collision between the full curved strip and all moving barriers.
   */
  function checkMovingBarrierCollision(temp, movingDefs, time) {
    if (!movingDefs || movingDefs.length === 0) return null;
    const geo = sampleStripGeometry(temp, 30, C.STRIP_ANCHOR.x, C.STRIP_ANCHOR.y, C.STRIP_LENGTH);
    const stripHalf = C.STRIP_THICKNESS * 0.5;

    for (let i = 0; i < movingDefs.length; i++) {
      const ms = getMovingBarrierState(movingDefs[i], time);
      const threshold = ms.r + stripHalf;
      for (let pi = 0; pi < geo.points.length; pi++) {
        const p = geo.points[pi];
        const res = distPointToSegment(p.x, p.y, ms.x1, ms.y, ms.x2, ms.y);
        if (res.dist < threshold) {
          return {
            gadget: ms,
            contactX: (p.x + res.cx) * 0.5,
            contactY: (p.y + res.cy) * 0.5,
            dist: res.dist,
          };
        }
      }
    }
    return null;
  }

  /**
   * Compute geometry for a single target definition (arc-based OR 2D spatial).
   */
  function getTargetGeometry(target) {
    if (target.mode === 'spatial' && target.pos) {
      return {
        def: target,
        low: target.pos,
        center: target.pos,
        high: target.pos,
      };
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

  function tempFromPointer(wx, wy, anchorX, anchorY, stripLength) {
    let bestTemp = C.T_MIN;
    let bestDistSq = Infinity;
    const steps = 190;
    for (let i = 0; i <= steps; i++) {
      const t = C.T_MIN + (i / steps) * (C.T_MAX - C.T_MIN);
      const p = tipAtTemp(t, anchorX, anchorY, stripLength);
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
   * Given a 2D pointer coordinate in Phase 4, find the closest (anchorX, temp)
   * pair whose strip tip reaches toward the cursor smoothly.
   */
  function solveRailAndTempFromPointer(wx, wy, railMinX, railMaxX, currentAnchorX) {
    let bestTemp = C.T_MIN;
    let bestDistSq = Infinity;
    // Match height via temperature using current anchor first
    for (let i = 0; i <= 140; i++) {
      const t = C.T_MIN + (i / 140) * (C.T_MAX - C.T_MIN);
      const p = tipAtTemp(t, currentAnchorX);
      const dy = wy - p.y;
      const d2 = dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestTemp = t;
      }
    }
    // Then shift rail anchor horizontally so the tip tracks cursor X cleanly
    const baseTip = tipAtTemp(bestTemp, 0);
    const desiredAnchorX = Math.max(railMinX, Math.min(railMaxX, wx - baseTip.x));
    return { anchorX: desiredAnchorX, temp: bestTemp };
  }

  /**
   * Spawn a small scatter of organic olive-green leaf chips on branch collision.
   */
  function spawnLeafBurst(particles, x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 28 + Math.random() * 68;
      particles.bursts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        size: 2.6 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#7da657' : '#a9c97b',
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
    const phase = C.PHASES[state.phaseId];
    const ax = phase.hasRail ? state.anchorX : C.STRIP_ANCHOR.x;
    const tip = tipAtTemp(state.displayTemp, ax);
    const activeIdx = getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    let zone = activeTarget ? getZoneForTarget(state.displayTemp, activeTarget) : 'complete';
    if (activeTarget && activeTarget.mode === 'spatial') {
      const d = Math.hypot(tip.x - activeTarget.pos.x, tip.y - activeTarget.pos.y);
      zone = d <= activeTarget.radius ? 'threshold' : d <= activeTarget.radius * 2.4 ? 'approaching' : 'cool';
    }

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
        ? ax + 20 + Math.random() * 140
        : ax + 35 + (Math.random() - 0.5) * 62;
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
    distPointToSegment,
    checkBranchCollision,
    getMovingBarrierState,
    checkMovingBarrierCollision,
    getTargetGeometry,
    getLatchGeometry,
    getPhaseTargetsGeometry,
    getBarrierGeometry,
    getBlockingBarrier,
    tempFromPointer,
    solveRailAndTempFromPointer,
    heatRatio,
    strainInfo,
    getActiveTargetIndex,
    getZoneForTarget,
    getZone,
    createParticles,
    spawnCelebrationBurst,
    spawnBarrierDissolve,
    spawnLeafBurst,
    updateParticles,
  };
})(window.BonsaiGame);
