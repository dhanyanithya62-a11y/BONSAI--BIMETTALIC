/**
 * Bimetallic Strip Physics, Geometry & Thermal Simulation
 * Models exact Timoshenko-inspired circular-arc differential curvature:
 *   Brass (bottom/outer, α = 19e-6/°C) expands faster than
 *   Invar (top/inner, α = 1.2e-6/°C), curling the strip upward with heat.
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  const C = BG.CONSTANTS;

  /**
   * Compute exact arc curvature κ (rad/px) for a given effective temperature.
   * Negative κ curves upward in canvas (+y down) coordinates.
   */
  function curvatureAtTemp(temp) {
    return -C.CURVATURE_GAIN * (temp - C.T_AMBIENT);
  }

  /**
   * Exact point and tangent angle at arc length s ∈ [0, L] for curvature κ.
   */
  function sampleArcPoint(s, kappa) {
    const x0 = C.STRIP_ANCHOR.x;
    const y0 = C.STRIP_ANCHOR.y;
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
      // Normal pointing toward the bottom/outer brass side (+y when horizontal)
      nx: -Math.sin(theta),
      ny: Math.cos(theta),
    };
  }

  /**
   * Get the exact tip coordinate for any temperature.
   */
  function tipAtTemp(temp) {
    return sampleArcPoint(C.STRIP_LENGTH, curvatureAtTemp(temp));
  }

  /**
   * Sample the full strip centerline points plus inner/outer offsets.
   */
  function sampleStripGeometry(temp, segs) {
    const count = segs || C.STRIP_SEGMENTS;
    const kappa = curvatureAtTemp(temp);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const s = u * C.STRIP_LENGTH;
      const p = sampleArcPoint(s, kappa);
      p.u = u;
      p.s = s;
      pts.push(p);
    }
    return { points: pts, kappa, tip: pts[pts.length - 1] };
  }

  /**
   * Compute the latch contact coordinates from exact threshold temperatures
   * so visual alignment is mathematically guaranteed to match physics!
   */
  function getLatchGeometry() {
    const low = tipAtTemp(C.T_LOW);
    const center = tipAtTemp(C.T_CENTER);
    const high = tipAtTemp(C.T_HIGH);
    return { low, center, high };
  }

  /**
   * Given a pointer coordinate (wx, wy) in world space, find the temperature
   * in [T_MIN, T_MAX] whose strip tip lies closest to the cursor.
   * Powers tactile direct-on-canvas drag-to-bend control!
   */
  function tempFromPointer(wx, wy) {
    let bestTemp = C.T_MIN;
    let bestDistSq = Infinity;
    const steps = 190;
    for (let i = 0; i <= steps; i++) {
      const t = C.T_MIN + (i / steps) * (C.T_MAX - C.T_MIN);
      const p = tipAtTemp(t);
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
   * Normalized heat state [0..1] across full operating range.
   */
  function heatRatio(temp) {
    return Math.max(0, Math.min(1, (temp - C.T_MIN) / (C.T_MAX - C.T_MIN)));
  }

  /**
   * Differential strain percentage (for scientific display readout).
   * Returns actual ΔL/L for Brass, Invar, and their difference.
   */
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
   * Classify the strip temperature relative to the Circuit Latch threshold.
   */
  function getZone(temp) {
    if (temp >= C.T_LOW && temp <= C.T_HIGH) return 'threshold';
    if (temp < C.T_LOW) return temp >= C.T_NEAR_LOW ? 'approaching' : 'cool';
    return temp <= C.T_NEAR_HIGH ? 'slightly_hot' : 'overbent';
  }

  /**
   * Create the ambient particle system (cherry blossom petals, heat shimmer, sparks).
   */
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

  function spawnCelebrationBurst(particles, x, y) {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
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

  function updateParticles(particles, dt, state) {
    const ratio = heatRatio(state.stripTemp);
    const tip = tipAtTemp(state.displayTemp);

    // 1. Drifting cherry blossom petals (slightly livelier when lantern awakens)
    const breezeBoost = state.latched ? 1.25 : 1.0;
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

    // 2. Heat convection wisps rising from brazier & warm strip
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
        hot: state.stripTemp > C.T_HIGH,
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

    // 3. Threshold proximity / overheat sparks
    const zone = getZone(state.displayTemp);
    if (!state.latched && zone === 'threshold' && Math.random() < dt * 16) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#ffe58a', 0.75);
    } else if (!state.latched && zone === 'approaching' && Math.random() < dt * 4.5) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#f5b856', 0.45);
    } else if (!state.latched && zone === 'overbent' && Math.random() < dt * 7.5) {
      spawnSpark(particles.sparks, tip.x, tip.y, '#ff6d3d', 0.65);
    }

    for (let i = particles.sparks.length - 1; i >= 0; i--) {
      const s = particles.sparks[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 120 * dt;
      if (s.life >= s.maxLife) particles.sparks.splice(i, 1);
    }

    // 4. Completion burst particles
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
    getLatchGeometry,
    tempFromPointer,
    heatRatio,
    strainInfo,
    getZone,
    createParticles,
    spawnCelebrationBurst,
    updateParticles,
  };
})(window.BonsaiGame);
