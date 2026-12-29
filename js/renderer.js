/**
 * Bonsai Terrace — Handcrafted 2D Canvas Renderer
 * Supports Phase 1 (Single Latch) and Phase 2 (Dual Sequential Circuit + Amber Barriers).
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  const C = BG.CONSTANTS;
  const P = BG.Physics;

  function pseudo(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hexA, hexB, t) {
    const k = Math.max(0, Math.min(1, t));
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, k));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, k));
    const bl = Math.round(lerp(a & 255, b & 255, k));
    return `rgb(${r},${g},${bl})`;
  }

  function render(ctx, state, time) {
    const W = C.WORLD_W;
    const H = C.WORLD_H;
    const phase = C.PHASES[state.phaseId];
    if (phase.isSplit) {
      drawSkyAndSun(ctx, W, H, time, state.lanternGlow);
      drawMountainsAndMist(ctx, W, H, time);
      drawBambooSilhouettes(ctx, W, H, time);
      drawTerraceStructure(ctx, W, H);
      drawSplitTerrace(ctx, phase, state, time);
      drawSparksAndBursts(ctx, state.particles);
      drawPetals(ctx, state.particles.petals);
      if (state.lanternGlow > 0.01) {
        phase.lanes.forEach((lane, idx) => {
          const g = (state.laneGlows && state.laneGlows[idx]) || 0;
          if (g > 0.01) {
            const vg = ctx.createRadialGradient(lane.lanternPos.x, lane.lanternPos.y - 20, 14, lane.lanternPos.x, lane.lanternPos.y - 20, 320);
            vg.addColorStop(0, `rgba(255, 224, 148, ${0.24 * g})`);
            vg.addColorStop(1, 'rgba(255, 210, 120, 0)');
            ctx.fillStyle = vg;
            ctx.fillRect(0, 0, W, H);
          }
        });
      }
      ctx.restore();
      return;
    }

    const targetGeos = P.getPhaseTargetsGeometry(phase);
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);
    const activeTarget = activeIdx >= 0 ? phase.targets[activeIdx] : null;
    const anchorX = phase.hasRail ? state.anchorX : C.STRIP_ANCHOR.x;
    const stripGeo = P.sampleStripGeometry(state.displayTemp, C.STRIP_SEGMENTS, anchorX);
    const heat = P.heatRatio(state.displayTemp);
    let zone = activeTarget ? P.getZoneForTarget(state.displayTemp, activeTarget) : 'complete';
    if (activeTarget && activeTarget.mode === 'spatial') {
      const dist = Math.hypot(stripGeo.tip.x - activeTarget.pos.x, stripGeo.tip.y - activeTarget.pos.y);
      zone = dist <= activeTarget.radius ? 'threshold' : dist <= activeTarget.radius * 2.4 ? 'approaching' : 'cool';
    }
    const overallGlow = Math.max(state.lanternGlow, state.sideLanternGlow * 0.55);

    ctx.save();
    drawSkyAndSun(ctx, W, H, time, overallGlow);
    drawMountainsAndMist(ctx, W, H, time);
    drawBambooSilhouettes(ctx, W, H, time);
    drawTerraceStructure(ctx, W, H);
    drawCopperCircuitTraces(ctx, phase, targetGeos, state, time);

    if (phase.id === 3) {
      drawSpectrumLanterns(ctx, state.spectrumLanternGlow, time);
    } else {
      if (phase.showSideLantern) {
        drawSideLantern(ctx, state.sideLanternGlow, time);
      }
      drawStoneLantern(ctx, phase.lanternMainPos.x, state.lanternGlow, time);
    }

    if (phase.hasHeatMeter && activeTarget) {
      drawHeatMeter(ctx, phase, state, activeTarget, zone, time);
    }

    drawBonsaiPotAndTree(ctx, time, overallGlow);

    // Phase 4 right-side wooden trellis support post for branch obstacles
    if (phase.hasRail && phase.branches) {
      drawBranchTrellis(ctx, phase.trellisX);
    }

    drawThermalBrazier(
      ctx,
      heat,
      activeTarget ? state.displayTemp > activeTarget.high : false,
      time,
      phase.hasSpectrum ? C.THERMAL_PHASES[state.thermalPhase] : null,
      phase.hasRail ? anchorX + 35 : C.BRAZIER_POS.x
    );
    if (phase.hasRail) {
      drawBrassRail(ctx, phase.railMinX, phase.railMaxX, anchorX);
    } else {
      drawArcGuide(ctx, phase, targetGeos, activeIdx, state, zone);
    }
    drawStripAnchorPedestal(ctx, heat, anchorX);
    drawHeatWisps(ctx, state.particles.heatWisps);

    // Draw bonsai branch obstacles (behind latch jaws, interacting directly with strip)
    if (phase.branches && phase.branches.length > 0) {
      drawBonsaiBranches(ctx, phase.branches, state, time);
    }

    // Draw target pedestals behind the bimetallic strip
    for (let i = 0; i < targetGeos.length; i++) {
      drawCircuitLatchPedestal(ctx, targetGeos[i], i, activeIdx, state, zone, time);
    }

    // Draw amber barriers (back shadow + gate frame) behind/around strip arc
    for (let i = 0; i < phase.barriers.length; i++) {
      const bDef = phase.barriers[i];
      const openAmt = state.barrierOpen[bDef.id] || 0;
      if (openAmt < 0.99) {
        drawAmberBarrier(ctx, P.getBarrierGeometry(bDef), openAmt, state, time, false);
      }
    }

    // Phase 7: Oscillating Red & Cyan sliding barrier tracks (behind strip)
    if (phase.hasMovingBarriers && phase.movingBarriers) {
      drawMovingBarrierTracks(ctx, phase.movingBarriers, time);
    }

    drawBimetallicStrip(ctx, stripGeo, heat, zone, state, time);

    // Draw target spring jaws in front of the strip tip
    for (let i = 0; i < targetGeos.length; i++) {
      drawCircuitLatchJaws(ctx, targetGeos[i], i, activeIdx, state, zone, time);
    }

    // Draw crisp amber barrier translucent front face shimmer
    for (let i = 0; i < phase.barriers.length; i++) {
      const bDef = phase.barriers[i];
      const openAmt = state.barrierOpen[bDef.id] || 0;
      if (openAmt < 0.99) {
        drawAmberBarrier(ctx, P.getBarrierGeometry(bDef), openAmt, state, time, true);
      }
    }

    // Phase 7: Oscillating Red & Cyan barrier gadgets (front blade + glowing core)
    if (phase.hasMovingBarriers && phase.movingBarriers) {
      drawMovingBarrierGadgets(ctx, phase.movingBarriers, state, time);
    }

    // Crisp contact impact ring when the strip collides with a bonsai branch
    if (state.branchHitPulse > 0.02 && state.branchHitPos) {
      ctx.save();
      const p = state.branchHitPulse;
      ctx.strokeStyle = `rgba(255, 206, 98, ${p * 0.92})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.branchHitPos.x, state.branchHitPos.y, 10 + (1 - p) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawSparksAndBursts(ctx, state.particles);
    drawPetals(ctx, state.particles.petals);

    if (state.showScienceOverlay) {
      drawScienceOverlay(ctx, stripGeo, state, targetGeos[targetGeos.length - 1]);
    }

    if (state.mode === 'playing' && !state.hasInteracted && activeIdx >= 0) {
      drawInWorldCue(ctx, stripGeo.tip, targetGeos[activeIdx].center, phase.id, time);
    }

    // Warm terrace bloom when the main lantern awakens
    if (state.lanternGlow > 0.01) {
      const lp = phase.lanternMainPos;
      const vg = ctx.createRadialGradient(lp.x, lp.y - 24, 20, lp.x, lp.y - 24, 520);
      vg.addColorStop(0, `rgba(255, 224, 148, ${0.26 * state.lanternGlow})`);
      vg.addColorStop(0.5, `rgba(255, 210, 120, ${0.08 * state.lanternGlow})`);
      vg.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle crimson edge pulse on incorrect barrier contact (Phase 3)
    if (state.mismatchFlash > 0.01) {
      ctx.save();
      const mg = ctx.createRadialGradient(W * 0.5, H * 0.5, 260, W * 0.5, H * 0.5, 760);
      mg.addColorStop(0, 'rgba(232, 77, 61, 0)');
      mg.addColorStop(1, `rgba(232, 77, 61, ${0.28 * state.mismatchFlash})`);
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();
  }

  /* =====================================================================
   * 1. SKY, MORNING SUN & DISTANT SCENERY
   * ===================================================================== */
  function drawSkyAndSun(ctx, W, H, time, lanternGlow) {
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.78);
    grad.addColorStop(0, lerpColor(C.COLORS.skyTop, '#d7c8ae', lanternGlow * 0.25));
    grad.addColorStop(0.55, lerpColor(C.COLORS.skyMid, '#f2dfbe', lanternGlow * 0.25));
    grad.addColorStop(1, C.COLORS.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const sunX = 870;
    const sunY = 165;
    const pulse = 1 + Math.sin(time * 0.6) * 0.03;

    const halo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 260 * pulse);
    halo.addColorStop(0, 'rgba(255, 246, 214, 0.9)');
    halo.addColorStop(0.3, 'rgba(255, 232, 178, 0.42)');
    halo.addColorStop(1, 'rgba(255, 232, 178, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 260 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 249, 230, 0.88)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMountainsAndMist(ctx, W, H, time) {
    ctx.fillStyle = C.COLORS.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.bezierCurveTo(180, 320, 360, 290, 560, 365);
    ctx.bezierCurveTo(750, 430, 960, 265, 1140, 330);
    ctx.bezierCurveTo(1210, 355, 1250, 345, W, 360);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const drift = Math.sin(time * 0.18) * 18;
    const mist1 = ctx.createLinearGradient(0, 320, 0, 480);
    mist1.addColorStop(0, 'rgba(248, 241, 228, 0)');
    mist1.addColorStop(0.55, 'rgba(248, 241, 228, 0.42)');
    mist1.addColorStop(1, 'rgba(248, 241, 228, 0)');
    ctx.fillStyle = mist1;
    ctx.fillRect(drift - 20, 320, W + 40, 160);

    ctx.fillStyle = C.COLORS.mountainMid;
    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.bezierCurveTo(150, 375, 310, 390, 470, 435);
    ctx.bezierCurveTo(680, 495, 860, 345, 1060, 395);
    ctx.bezierCurveTo(1160, 420, 1230, 410, W, 435);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawBambooSilhouettes(ctx, W, H, time) {
    const stalks = [
      { x: 52, w: 9, sway: 0.012, h: 410, alpha: 0.25 },
      { x: 88, w: 12, sway: 0.009, h: 460, alpha: 0.32 },
      { x: 118, w: 7, sway: 0.015, h: 370, alpha: 0.22 },
      { x: 1165, w: 10, sway: 0.011, h: 430, alpha: 0.26 },
      { x: 1205, w: 13, sway: 0.008, h: 470, alpha: 0.34 },
      { x: 1238, w: 8, sway: 0.014, h: 380, alpha: 0.24 },
    ];

    ctx.save();
    for (let i = 0; i < stalks.length; i++) {
      const s = stalks[i];
      const topX = s.x + Math.sin(time * 0.7 + i * 1.4) * (s.h * s.sway);
      const baseY = 530;
      const topY = baseY - s.h;

      ctx.strokeStyle = `rgba(92, 122, 106, ${s.alpha})`;
      ctx.lineWidth = s.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x, baseY);
      ctx.quadraticCurveTo(s.x + (topX - s.x) * 0.4, baseY - s.h * 0.5, topX, topY);
      ctx.stroke();

      ctx.fillStyle = `rgba(82, 114, 96, ${s.alpha * 0.9})`;
      for (let k = 2; k <= 5; k++) {
        const u = k / 6;
        const nx = lerp(s.x, topX, u * u * 0.9 + u * 0.1);
        const ny = lerp(baseY, topY, u);
        const dir = (i + k) % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.ellipse(nx + dir * 20, ny - 6, 22, 4.5, dir * -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* =====================================================================
   * 2. BONSAI TERRACE DECK, STONE BALCONY & RAKED GRAVEL
   * ===================================================================== */
  function drawTerraceStructure(ctx, W, H) {
    ctx.fillStyle = '#8b6d52';
    ctx.fillRect(40, 466, W - 80, 10);
    ctx.fillStyle = '#a68666';
    ctx.fillRect(40, 464, W - 80, 4);
    for (let x = 90; x < W - 70; x += 155) {
      ctx.fillStyle = '#73583f';
      ctx.fillRect(x, 474, 14, 48);
    }

    const deckTop = 514;
    const deckGrad = ctx.createLinearGradient(0, deckTop, 0, H);
    deckGrad.addColorStop(0, '#c8a57a');
    deckGrad.addColorStop(0.28, '#ad845a');
    deckGrad.addColorStop(1, '#7c593b');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.roundRect(42, deckTop, W - 84, H - deckTop + 30, [22, 22, 0, 0]);
    ctx.fill();

    ctx.strokeStyle = 'rgba(72, 46, 26, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = deckTop + 26; y < H; y += 34) {
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(W - 46, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
    ctx.fillRect(60, deckTop, W - 120, 4);

    // Raked gravel Zen tray
    ctx.save();
    ctx.fillStyle = '#8f897b';
    ctx.beginPath();
    ctx.roundRect(390, 502, 755, 76, 16);
    ctx.fill();

    const gravelGrad = ctx.createLinearGradient(0, 508, 0, 570);
    gravelGrad.addColorStop(0, '#e3ddd0');
    gravelGrad.addColorStop(1, '#cfc8b8');
    ctx.fillStyle = gravelGrad;
    ctx.beginPath();
    ctx.roundRect(402, 508, 731, 62, 12);
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 122, 106, 0.28)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const ry = 520 + row * 13;
      ctx.beginPath();
      for (let x = 414; x <= 1120; x += 18) {
        const wave = Math.sin(x * 0.028 + row * 0.45) * 2.2;
        if (x === 414) ctx.moveTo(x, ry + wave);
        else ctx.lineTo(x, ry + wave);
      }
      ctx.stroke();
    }
    ctx.restore();

    drawStoneBlock(ctx, 130, 504, 326, 42, 10);
    drawMossPatch(ctx, 152, 504, 48, 12);
    drawMossPatch(ctx, 396, 504, 36, 10);
    drawMossPatch(ctx, 1098, 504, 38, 11);

    ctx.save();
    const beam = ctx.createLinearGradient(880, 0, 360, 620);
    beam.addColorStop(0, 'rgba(255, 244, 208, 0.16)');
    beam.addColorStop(0.6, 'rgba(255, 244, 208, 0.06)');
    beam.addColorStop(1, 'rgba(255, 244, 208, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(760, 0);
    ctx.lineTo(1060, 0);
    ctx.lineTo(680, 640);
    ctx.lineTo(280, 640);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStoneBlock(ctx, x, y, w, h, r) {
    ctx.save();
    ctx.fillStyle = C.COLORS.stoneFront;
    ctx.beginPath();
    ctx.roundRect(x, y + 6, w, h, r);
    ctx.fill();

    const g = ctx.createLinearGradient(x, y, x, y + 18);
    g.addColorStop(0, '#e2dccf');
    g.addColorStop(1, C.COLORS.stoneTop);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h * 0.52, r);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + r, y + 2);
    ctx.lineTo(x + w - r, y + 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawMossPatch(ctx, x, y, rx, ry) {
    ctx.save();
    for (let i = -2; i <= 2; i++) {
      const ox = i * (rx * 0.24);
      const oy = Math.abs(i) * 1.4;
      const rad = rx * (0.34 - Math.abs(i) * 0.05);
      ctx.fillStyle = i % 2 === 0 ? C.COLORS.mossDark : C.COLORS.mossBright;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rad, ry * (0.95 - Math.abs(i) * 0.1), 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* =====================================================================
   * 3. RECESSED COPPER CIRCUIT TRACES (Support 1 or 2 Sequential Circuits)
   * ===================================================================== */
  function drawCopperCircuitTraces(ctx, phase, targetGeos, state, time) {
    if (phase.id === 1 || phase.id === 4 || phase.id === 5 || phase.id === 7) {
      const t0 = targetGeos[0];
      const energized = Boolean(state.activated[0]);
      const prog = energized ? 1 : state.latchHoldProgress;
      drawTracePath(ctx, [
        { x: t0.center.x + 12, y: 504 },
        { x: t0.center.x + 12, y: 540 },
        { x: phase.lanternMainPos.x, y: 540 },
        { x: phase.lanternMainPos.x, y: 482 },
      ], energized, prog, time);
      return;
    }

    // Phase 3: Tri-color copper circuit traces to Cyan, Amber, and Red lanterns
    if (phase.id === 3) {
      const order = C.THERMAL_PHASE_ORDER;
      const ys = [526, 542, 558];
      for (let i = 0; i < order.length; i++) {
        const key = order[i];
        const lp = C.SPECTRUM_LANTERNS[key];
        const tg = targetGeos[i];
        const energized = Boolean(state.activated[i]);
        const prog = i === activeIdx ? state.latchHoldProgress : 0;
        const pal = C.THERMAL_PHASES[key];
        drawTracePath(ctx, [
          { x: tg.center.x + 12, y: 504 },
          { x: tg.center.x + 12, y: ys[i] },
          { x: lp.x, y: ys[i] },
          { x: lp.x, y: 492 },
        ], energized, prog, time, pal.core);
      }
      return;
    }

    // Phase 2: Trace 1 (Latch ① -> Side Lantern) + Interlock branch toward Latch ②
    const t1 = targetGeos[0];
    const t2 = targetGeos[1];
    const a1 = Boolean(state.activated[0]);
    const a2 = Boolean(state.activated[1]);
    const activeIdx = P.getActiveTargetIndex(phase, state.activated);

    // Lower copper trace: Latch ① -> Side Lantern
    drawTracePath(ctx, [
      { x: t1.center.x + 12, y: 504 },
      { x: t1.center.x + 12, y: 530 },
      { x: C.SIDE_LANTERN_POS.x, y: 530 },
      { x: C.SIDE_LANTERN_POS.x, y: 486 },
    ], a1, activeIdx === 0 ? state.latchHoldProgress : 0, time);

    // Upper copper trace: Latch ② -> Main tall lantern
    drawTracePath(ctx, [
      { x: t2.center.x + 12, y: 504 },
      { x: t2.center.x + 12, y: 552 },
      { x: phase.lanternMainPos.x, y: 552 },
      { x: phase.lanternMainPos.x, y: 482 },
    ], a2, activeIdx === 1 ? state.latchHoldProgress : 0, time);

    // Subtle interlock copper jumper connecting Latch ① pedestal left to Latch ② pedestal
    drawTracePath(ctx, [
      { x: t1.center.x + 12, y: 530 },
      { x: t2.center.x + 12, y: 530 },
      { x: t2.center.x + 12, y: 504 },
    ], a1, activeIdx === 0 ? state.latchHoldProgress * 0.8 : 0, time);
  }

  function drawTracePath(ctx, points, energized, progress, time, activeHex) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = '#6f6b61';
    ctx.lineWidth = 10;
    strokePolyline(ctx, points);

    const litCol = activeHex || C.COLORS.traceActive;
    ctx.strokeStyle = energized
      ? litCol
      : lerpColor(C.COLORS.traceCold, '#b89455', progress * 0.7);
    ctx.lineWidth = 4.5;
    strokePolyline(ctx, points);

    if (energized || progress > 0.1) {
      const glowAlpha = energized ? 0.85 : progress * 0.55;
      ctx.strokeStyle = activeHex ? litCol : `rgba(255, 222, 118, ${glowAlpha})`;
      ctx.globalAlpha = activeHex ? (energized ? 0.65 : progress * 0.45) : 1;
      ctx.lineWidth = 8.5;
      ctx.shadowColor = litCol;
      ctx.shadowBlur = energized ? 13 : 6;
      strokePolyline(ctx, points);
      ctx.globalAlpha = 1;

      if (energized) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#fff9ee';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([12, 20]);
        ctx.lineDashOffset = -time * 92;
        strokePolyline(ctx, points);
        ctx.setLineDash([]);
      }
    }

    for (let i = 1; i < points.length - 1; i++) {
      ctx.fillStyle = energized ? '#ffe082' : '#9aa19c';
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function strokePolyline(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  /* =====================================================================
   * 4. STONE LANTERNS — Side, Main Tall, & Phase 3 Spectrum Triad
   * ===================================================================== */
  function drawSpectrumLanterns(ctx, glows, time) {
    const order = C.THERMAL_PHASE_ORDER;
    for (let i = 0; i < order.length; i++) {
      const key = order[i];
      const spec = C.SPECTRUM_LANTERNS[key];
      const pal = C.THERMAL_PHASES[key];
      const glow = (glows && glows[key]) || 0;
      const cx = spec.x;
      const baseY = 508;
      const h = spec.h;
      const boxH = 44;
      const boxY = baseY - h + 20;

      ctx.save();
      drawStoneBlock(ctx, cx - 32, baseY - 18, 64, 22, 6);
      ctx.fillStyle = '#999489';
      ctx.fillRect(cx - 12, boxY + boxH + 10, 24, baseY - 18 - (boxY + boxH + 10));
      drawStoneBlock(ctx, cx - 28, boxY + boxH, 56, 12, 4);

      // Firebox housing
      ctx.fillStyle = '#5c5950';
      ctx.beginPath();
      ctx.roundRect(cx - 24, boxY, 48, boxH, 4);
      ctx.fill();

      const flicker = glow > 0 ? 0.94 + Math.sin(time * 5.2 + i * 1.3) * 0.04 : 1;
      const wg = ctx.createRadialGradient(cx, boxY + boxH / 2, 3, cx, boxY + boxH / 2, 24);
      if (glow > 0.02) {
        wg.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, glow * 0.95 * flicker)})`);
        wg.addColorStop(0.55, `rgba(${pal.rgb}, ${Math.min(1, glow * 0.95 * flicker)})`);
        wg.addColorStop(1, pal.deep);
      } else {
        wg.addColorStop(0, `rgba(${pal.rgb}, 0.25)`);
        wg.addColorStop(1, '#7c7b72');
      }
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(cx - 15, boxY + 7, 30, boxH - 14, 3);
      ctx.fill();

      if (glow > 0.02) {
        const aura = ctx.createRadialGradient(cx, boxY + boxH / 2, 6, cx, boxY + boxH / 2, 92);
        aura.addColorStop(0, `rgba(${pal.rgb}, ${0.46 * glow * flicker})`);
        aura.addColorStop(1, `rgba(${pal.rgb}, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, boxY + boxH / 2, 92, 0, Math.PI * 2);
        ctx.fill();
      }

      // Roof
      ctx.fillStyle = '#a49f92';
      ctx.beginPath();
      ctx.moveTo(cx - 42, boxY + 4);
      ctx.quadraticCurveTo(cx, boxY - 24, cx + 42, boxY + 4);
      ctx.quadraticCurveTo(cx, boxY + 9, cx - 42, boxY + 4);
      ctx.closePath();
      ctx.fill();

      // Tiny colour jewel dot on roof crown
      ctx.fillStyle = glow > 0.15 ? pal.core : pal.deep;
      ctx.beginPath();
      ctx.arc(cx, boxY - 14, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }
  function drawSideLantern(ctx, glow, time) {
    const cx = C.SIDE_LANTERN_POS.x;
    const baseY = 508;
    const boxY = baseY - 96;
    const boxH = 44;

    ctx.save();
    // Low mossy yukimi-style base
    drawStoneBlock(ctx, cx - 32, baseY - 18, 64, 22, 6);
    ctx.fillStyle = '#999489';
    ctx.fillRect(cx - 14, baseY - 52, 28, 36);
    drawStoneBlock(ctx, cx - 28, baseY - 58, 56, 12, 4);

    // Firebox
    ctx.fillStyle = '#5c5950';
    ctx.beginPath();
    ctx.roundRect(cx - 24, boxY, 48, boxH, 4);
    ctx.fill();

    const flicker = glow > 0 ? 0.94 + Math.sin(time * 5.6) * 0.04 : 1;
    const wg = ctx.createRadialGradient(cx, boxY + boxH / 2, 3, cx, boxY + boxH / 2, 24);
    if (glow > 0.02) {
      wg.addColorStop(0, `rgba(255, 248, 210, ${Math.min(1, glow * 1.1 * flicker)})`);
      wg.addColorStop(0.6, `rgba(255, 198, 92, ${Math.min(1, glow * 0.92 * flicker)})`);
      wg.addColorStop(1, `rgba(176, 130, 74, ${0.4 + glow * 0.4})`);
    } else {
      wg.addColorStop(0, '#c8c4b7');
      wg.addColorStop(1, '#8c8a7e');
    }
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(cx - 15, boxY + 7, 30, boxH - 14, 3);
    ctx.fill();

    if (glow > 0.02) {
      const aura = ctx.createRadialGradient(cx, boxY + boxH / 2, 6, cx, boxY + boxH / 2, 82);
      aura.addColorStop(0, `rgba(255, 224, 138, ${0.4 * glow * flicker})`);
      aura.addColorStop(1, 'rgba(255, 194, 92, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, boxY + boxH / 2, 82, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wide low umbrella roof
    ctx.fillStyle = '#a49f92';
    ctx.beginPath();
    ctx.moveTo(cx - 44, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY - 24, cx + 44, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY + 9, cx - 44, boxY + 4);
    ctx.closePath();
    ctx.fill();

    // Small numeral badge etched gently beneath lantern
    ctx.fillStyle = glow > 0.2 ? '#9e6210' : 'rgba(72, 78, 72, 0.55)';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('①', cx, baseY - 26);

    ctx.restore();
  }

  function drawStoneLantern(ctx, cx, glow, time) {
    const baseY = 508;

    ctx.save();
    drawStoneBlock(ctx, cx - 50, baseY - 22, 100, 26, 6);

    const colG = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
    colG.addColorStop(0, '#8d897e');
    colG.addColorStop(0.45, '#ccc6b8');
    colG.addColorStop(1, '#98948a');
    ctx.fillStyle = colG;
    ctx.beginPath();
    ctx.moveTo(cx - 20, baseY - 20);
    ctx.lineTo(cx - 15, baseY - 122);
    ctx.lineTo(cx + 15, baseY - 122);
    ctx.lineTo(cx + 20, baseY - 20);
    ctx.closePath();
    ctx.fill();

    drawStoneBlock(ctx, cx - 42, baseY - 140, 84, 20, 6);

    const boxY = baseY - 196;
    const boxH = 56;
    ctx.fillStyle = '#5e5b52';
    ctx.beginPath();
    ctx.roundRect(cx - 32, boxY, 64, boxH, 4);
    ctx.fill();

    const flicker = glow > 0 ? 0.94 + Math.sin(time * 5.2) * 0.04 + Math.sin(time * 11.7) * 0.02 : 1;
    const winGrad = ctx.createRadialGradient(cx, boxY + boxH / 2, 4, cx, boxY + boxH / 2, 34);
    if (glow > 0.02) {
      winGrad.addColorStop(0, `rgba(255, 248, 210, ${Math.min(1, glow * 1.1 * flicker)})`);
      winGrad.addColorStop(0.55, `rgba(255, 198, 92, ${Math.min(1, glow * 0.95 * flicker)})`);
      winGrad.addColorStop(1, `rgba(176, 130, 74, ${0.4 + glow * 0.4})`);
    } else {
      winGrad.addColorStop(0, '#c8c4b7');
      winGrad.addColorStop(1, '#8c8a7e');
    }
    ctx.fillStyle = winGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 22, boxY + 8, 44, boxH - 16, 3);
    ctx.fill();

    ctx.strokeStyle = glow > 0.2 ? 'rgba(92, 64, 34, 0.7)' : 'rgba(72, 70, 62, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, boxY + 8);
    ctx.lineTo(cx, boxY + boxH - 8);
    ctx.moveTo(cx - 22, boxY + boxH / 2);
    ctx.lineTo(cx + 22, boxY + boxH / 2);
    ctx.stroke();

    if (glow > 0.01) {
      const aura = ctx.createRadialGradient(cx, boxY + boxH / 2, 10, cx, boxY + boxH / 2, 135);
      aura.addColorStop(0, `rgba(255, 224, 138, ${0.48 * glow * flicker})`);
      aura.addColorStop(0.45, `rgba(255, 194, 92, ${0.18 * glow * flicker})`);
      aura.addColorStop(1, 'rgba(255, 194, 92, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, boxY + boxH / 2, 135, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#a9a496';
    ctx.beginPath();
    ctx.moveTo(cx - 66, boxY + 4);
    ctx.quadraticCurveTo(cx - 32, boxY - 30, cx, boxY - 36);
    ctx.quadraticCurveTo(cx + 32, boxY - 30, cx + 66, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY + 12, cx - 66, boxY + 4);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 250, 236, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 46, boxY - 6);
    ctx.quadraticCurveTo(cx, boxY - 32, cx + 46, boxY - 6);
    ctx.stroke();

    ctx.fillStyle = '#b9b3a4';
    ctx.beginPath();
    ctx.arc(cx, boxY - 42, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 6, boxY - 47);
    ctx.lineTo(cx, boxY - 60);
    ctx.lineTo(cx + 6, boxY - 47);
    ctx.closePath();
    ctx.fill();

    drawMossPatch(ctx, cx - 32, boxY - 12, 18, 5);
    ctx.restore();
  }

  /* =====================================================================
   * 4B. DEDICATED VISIBLE HEAT METER & COUNTDOWN GAUGE (Phase 5)
   * ===================================================================== */
  function drawHeatMeter(ctx, phase, state, target, zone, time) {
    const mx = 862;
    const topY = 236;
    const botY = 468;
    const meterH = botY - topY;
    const tubeW = 24;
    const ratio = P.heatRatio(state.displayTemp);
    const lowR = P.heatRatio(target.low);
    const highR = P.heatRatio(target.high);
    const inZone = zone === 'threshold' || state.allLatched;
    const tLeft = Math.max(0, state.timeRemaining);
    const tFrac = phase.timeLimit ? Math.max(0, Math.min(1, tLeft / phase.timeLimit)) : 1;
    const urgent = !state.allLatched && tLeft <= 5.0;

    ctx.save();

    // Base stone pedestal anchoring meter cleanly to terrace
    drawStoneBlock(ctx, mx - 30, 488, 60, 22, 6);
    ctx.fillStyle = '#4c4940';
    ctx.fillRect(mx - 12, botY + 14, 24, 26);

    // Sculpted celadon & brass thermometer backing column
    ctx.fillStyle = 'rgba(252, 248, 240, 0.9)';
    ctx.strokeStyle = inZone ? '#d99018' : 'rgba(94, 82, 62, 0.35)';
    ctx.lineWidth = inZone ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.roundRect(mx - 28, topY - 18, 56, meterH + 38, 24);
    ctx.fill();
    ctx.stroke();

    // Inner recessed glass tube background
    ctx.fillStyle = 'rgba(110, 104, 92, 0.18)';
    ctx.beginPath();
    ctx.roundRect(mx - tubeW * 0.5, topY, tubeW, meterH, 12);
    ctx.fill();

    // Narrow target range bracket band inside tube (80–84°C)
    const bandTop = botY - highR * meterH;
    const bandBot = botY - lowR * meterH;
    const bandH = Math.max(6, bandBot - bandTop);
    ctx.fillStyle = inZone ? 'rgba(255, 206, 86, 0.85)' : 'rgba(245, 174, 48, 0.38)';
    ctx.beginPath();
    ctx.roundRect(mx - tubeW * 0.5 - 4, bandTop, tubeW + 8, bandH, 4);
    ctx.fill();

    // Live mercury/thermal column fill
    const fillH = Math.max(10, ratio * meterH);
    const fillTop = botY - fillH;
    const fg = ctx.createLinearGradient(0, botY, 0, topY);
    fg.addColorStop(0, '#5e8894');
    fg.addColorStop(0.55, '#e8a83e');
    fg.addColorStop(0.75, '#f59b2c');
    fg.addColorStop(1, '#e84d3d');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.roundRect(mx - tubeW * 0.5 + 3, fillTop, tubeW - 6, fillH, 9);
    ctx.fill();

    // Bottom ceramic bulb
    ctx.fillStyle = ratio > 0.7 ? '#f06e35' : ratio > 0.45 ? '#e8a63c' : '#5f8791';
    ctx.strokeStyle = '#3b4a48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, botY + 8, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp side needle ticks for the narrow 80–84°C window
    ctx.strokeStyle = inZone ? '#8f5200' : '#a86412';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mx - 22, bandTop);
    ctx.lineTo(mx - 31, bandTop);
    ctx.moveTo(mx - 22, bandBot);
    ctx.lineTo(mx - 31, bandBot);
    ctx.stroke();

    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8c520a';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('80–84°', mx - 35, (bandTop + bandBot) * 0.5);

    // Live floating pointer arrow at exact current temperature height
    ctx.fillStyle = inZone ? '#ffd257' : '#2c3532';
    ctx.beginPath();
    ctx.moveTo(mx + 15, fillTop);
    ctx.lineTo(mx + 25, fillTop - 5);
    ctx.lineTo(mx + 25, fillTop + 5);
    ctx.closePath();
    ctx.fill();

    // Subtle scale marks (20, 50, 82, 115)
    [20, 50, 115].forEach((tk) => {
      const ty = botY - P.heatRatio(tk) * meterH;
      ctx.font = '600 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(72, 74, 68, 0.72)';
      ctx.textAlign = 'left';
      ctx.fillText(`${tk}°`, mx + 33, ty);
    });

    // Countdown dial medallion hovering cleanly above the heat meter
    const dy = topY - 64;
    const dr = 28;
    const pulse = urgent ? 1 + Math.sin(time * 12) * 0.05 : 1;
    ctx.save();
    ctx.translate(mx, dy);
    ctx.scale(pulse, pulse);

    ctx.fillStyle = 'rgba(252, 248, 240, 0.94)';
    ctx.strokeStyle = urgent ? '#e04231' : 'rgba(94, 82, 62, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, dr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Remaining time arc
    ctx.strokeStyle = 'rgba(110, 104, 92, 0.18)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, dr - 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = state.allLatched ? '#6da65f' : urgent ? '#e04231' : tLeft <= 9 ? '#e89d2a' : '#4f7772';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, dr - 5, -Math.PI * 0.5, -Math.PI * 0.5 + tFrac * Math.PI * 2);
    ctx.stroke();

    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = urgent ? '#a82214' : '#2c3532';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.allLatched ? 'DONE' : `${tLeft.toFixed(1)}s`, 0, 1);

    ctx.restore();

    // Crisp title beneath bulb
    ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(72, 66, 54, 0.78)';
    ctx.textAlign = 'center';
    ctx.fillText('HEAT METER', mx, botY + 34);

    ctx.restore();
  }

  /* =====================================================================
   * 5. SCULPTED CELADON BONSAI POT & BREATHING BONSAI TREE
   * ===================================================================== */
  function drawBonsaiPotAndTree(ctx, time, lanternGlow) {
    const potX = 294;
    const potTopY = 442;
    const sway = Math.sin(time * 0.95) * 3.2;

    ctx.save();
    ctx.fillStyle = 'rgba(54, 42, 28, 0.25)';
    ctx.beginPath();
    ctx.ellipse(potX, 507, 128, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    drawOrganicBranch(ctx, [
      { x: 280, y: 448, w: 32 },
      { x: 256, y: 392, w: 26 },
      { x: 274, y: 332, w: 21 },
      { x: 236, y: 272, w: 16 },
      { x: 248 + sway * 0.6, y: 212, w: 11 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    drawOrganicBranch(ctx, [
      { x: 270, y: 340, w: 16 },
      { x: 328, y: 318, w: 12 },
      { x: 376 + sway * 0.7, y: 292, w: 8 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    drawOrganicBranch(ctx, [
      { x: 260, y: 368, w: 15 },
      { x: 196, y: 340, w: 11 },
      { x: 148 + sway * 0.75, y: 324, w: 7 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    drawOrganicBranch(ctx, [
      { x: 242, y: 268, w: 10 },
      { x: 306 + sway * 0.8, y: 238, w: 6 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    const pads = [
      { x: 156 + sway * 0.8, y: 304, rx: 56, ry: 24, n: 1 },
      { x: 242 + sway * 0.9, y: 186, rx: 68, ry: 28, n: 2 },
      { x: 324 + sway * 0.85, y: 222, rx: 52, ry: 22, n: 3 },
      { x: 382 + sway * 0.75, y: 278, rx: 58, ry: 24, n: 4 },
      { x: 215 + sway * 0.7, y: 264, rx: 46, ry: 20, n: 5 },
    ];
    for (let i = 0; i < pads.length; i++) drawFoliageCloud(ctx, pads[i], lanternGlow);

    const blossoms = [
      { x: 170 + sway * 0.8, y: 294 },
      { x: 228 + sway * 0.9, y: 176 },
      { x: 268 + sway * 0.9, y: 188 },
      { x: 336 + sway * 0.85, y: 216 },
      { x: 392 + sway * 0.75, y: 270 },
    ];
    for (let i = 0; i < blossoms.length; i++) {
      const b = blossoms[i];
      ctx.fillStyle = lanternGlow > 0.2 ? '#ffe9ed' : '#f6cfd4';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.2 + lanternGlow * 1.4, 0, Math.PI * 2);
      ctx.fill();
      if (lanternGlow > 0.1) {
        ctx.fillStyle = `rgba(255, 228, 170, ${0.65 * lanternGlow})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = C.COLORS.mossDark;
    ctx.beginPath();
    ctx.ellipse(potX, potTopY + 3, 118, 14, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.COLORS.mossBright;
    ctx.beginPath();
    ctx.ellipse(potX - 18, potTopY + 2, 76, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = C.COLORS.potDark;
    ctx.beginPath();
    ctx.roundRect(potX - 96, 492, 34, 14, 4);
    ctx.roundRect(potX + 62, 492, 34, 14, 4);
    ctx.fill();

    const potGrad = ctx.createLinearGradient(potX - 125, potTopY, potX + 125, 496);
    potGrad.addColorStop(0, C.COLORS.potLight);
    potGrad.addColorStop(0.35, C.COLORS.potGlaze);
    potGrad.addColorStop(1, C.COLORS.potDark);
    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(potX - 124, potTopY);
    ctx.lineTo(potX + 124, potTopY);
    ctx.quadraticCurveTo(potX + 114, 492, potX + 94, 496);
    ctx.lineTo(potX - 94, 496);
    ctx.quadraticCurveTo(potX - 114, 492, potX - 124, potTopY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = C.COLORS.potLight;
    ctx.beginPath();
    ctx.roundRect(potX - 134, potTopY - 8, 268, 14, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(potX - 118, potTopY - 5, 115, 3);

    ctx.strokeStyle = 'rgba(218, 182, 112, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(potX - 42, potTopY + 18, 84, 22, 6);
    ctx.stroke();

    ctx.restore();
  }

  function drawOrganicBranch(ctx, pts, darkCol, midCol) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      ctx.strokeStyle = darkCol;
      ctx.lineWidth = (a.w + b.w) * 0.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = midCol;
      ctx.lineWidth = (a.w + b.w) * 0.28;
      ctx.beginPath();
      ctx.moveTo(a.x - 1.5, a.y - 1.5);
      ctx.lineTo(b.x - 1.5, b.y - 1.5);
      ctx.stroke();
    }
  }

  function drawFoliageCloud(ctx, pad, lanternGlow) {
    ctx.fillStyle = C.COLORS.foliageDeep;
    for (let i = -3; i <= 3; i++) {
      const ox = i * pad.rx * 0.22;
      const oy = 6 + (pseudo(pad.n * 11 + i) - 0.5) * 4;
      ctx.beginPath();
      ctx.ellipse(pad.x + ox, pad.y + oy, pad.rx * 0.34, pad.ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = C.COLORS.foliageMid;
    for (let i = -3; i <= 3; i++) {
      const ox = i * pad.rx * 0.21;
      const oy = (pseudo(pad.n * 17 + i) - 0.5) * 5;
      ctx.beginPath();
      ctx.ellipse(pad.x + ox, pad.y + oy, pad.rx * 0.32, pad.ry * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lerpColor(C.COLORS.foliageTip, '#d4cf7a', lanternGlow * 0.45);
    for (let i = -2; i <= 2; i++) {
      const ox = i * pad.rx * 0.24;
      const oy = -pad.ry * 0.28 + (pseudo(pad.n * 23 + i) - 0.5) * 4;
      ctx.beginPath();
      ctx.ellipse(pad.x + ox, pad.y + oy, pad.rx * 0.26, pad.ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* =====================================================================
   * 6. CERAMIC THERMAL BRAZIER
   * ===================================================================== */
  function drawThermalBrazier(ctx, heat, isOver, time, spectrumPal, overrideX) {
    const bx = overrideX !== undefined ? overrideX : C.BRAZIER_POS.x;
    const by = C.BRAZIER_POS.y;

    ctx.save();
    const coneH = 75 + heat * 65;
    if (heat > 0.05 || spectrumPal) {
      const glowG = ctx.createLinearGradient(bx, by - 12, bx + 40, by - coneH);
      const rCol = spectrumPal ? spectrumPal.rgb : isOver ? '255, 108, 56' : '255, 184, 72';
      const alphaScale = spectrumPal ? 0.16 + heat * 0.24 : 0.28 * heat;
      glowG.addColorStop(0, `rgba(${rCol}, ${alphaScale})`);
      glowG.addColorStop(1, `rgba(${rCol}, 0)`);
      ctx.fillStyle = glowG;
      ctx.beginPath();
      ctx.moveTo(bx - 36, by - 10);
      ctx.lineTo(bx + 36, by - 10);
      ctx.lineTo(bx + 115, by - coneH);
      ctx.lineTo(bx - 15, by - coneH);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#5c4b42';
    ctx.beginPath();
    ctx.ellipse(bx, by, 44, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    const pulse = 0.85 + Math.sin(time * (4 + heat * 8)) * 0.15;
    const coilCol = spectrumPal
      ? spectrumPal.core
      : heat < 0.08
        ? '#4a3f3a'
        : isOver
          ? lerpColor('#ff7b33', '#ff3d1f', 0.5 * pulse)
          : lerpColor('#7a4526', '#ffbc4a', heat * pulse);

    ctx.fillStyle = coilCol;
    if (heat > 0.15 || spectrumPal) {
      ctx.shadowColor = spectrumPal ? spectrumPal.core : isOver ? '#ff4f24' : '#ffa738';
      ctx.shadowBlur = 12 + heat * 18;
    }
    ctx.beginPath();
    ctx.ellipse(bx, by - 4, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = spectrumPal ? spectrumPal.light : '#c8964e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(bx, by - 3, 42, 12, 0, 0, Math.PI);
    ctx.stroke();

    // Small clickable phase indicator gem on front of brazier in Phase 3
    if (spectrumPal) {
      ctx.fillStyle = spectrumPal.core;
      ctx.strokeStyle = '#fff8ea';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by + 6, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  /* =====================================================================
   * 7. THEORETICAL CURVATURE ARC GUIDE & TARGET SEGMENTS
   * ===================================================================== */
  function drawArcGuide(ctx, phase, targetGeos, activeIdx, state, zone) {
    ctx.save();

    // Full swept trajectory curve (T_MIN -> T_MAX)
    ctx.strokeStyle = 'rgba(72, 92, 86, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    for (let t = C.T_MIN; t <= C.T_MAX; t += 2) {
      const p = P.tipAtTemp(t);
      if (t === C.T_MIN) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Highlight each target's threshold arc band
    for (let i = 0; i < targetGeos.length; i++) {
      const tg = targetGeos[i];
      const def = tg.def;
      const done = Boolean(state.activated[i]);
      const isCurrent = i === activeIdx;
      const lit = done || (isCurrent && zone === 'threshold');

      if (done) {
        ctx.strokeStyle = '#6da65f';
        ctx.lineWidth = 9;
      } else if (def.colorPhase) {
        const pal = C.THERMAL_PHASES[def.colorPhase];
        const matched = state.thermalPhase === def.colorPhase;
        ctx.strokeStyle = isCurrent && matched ? pal.core : `rgba(${pal.rgb}, ${isCurrent ? 0.55 : 0.28})`;
        ctx.lineWidth = isCurrent && matched ? 12 : 8;
        if (isCurrent && matched) {
          ctx.shadowColor = pal.core;
          ctx.shadowBlur = 12;
        }
      } else if (isCurrent) {
        ctx.strokeStyle = lit ? '#f2ab35' : 'rgba(218, 152, 52, 0.7)';
        ctx.lineWidth = lit ? 12 : 9.5;
        if (lit) {
          ctx.shadowColor = '#ffc857';
          ctx.shadowBlur = 12;
        }
      } else {
        // Locked future target in sequence
        ctx.strokeStyle = 'rgba(130, 120, 102, 0.34)';
        ctx.lineWidth = 7;
      }

      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let t = def.low; t <= def.high; t += 0.5) {
        const p = P.tipAtTemp(t);
        if (t === def.low) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Dedicated clean target range caption
      const pal = def.colorPhase ? C.THERMAL_PHASES[def.colorPhase] : null;
      ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = done ? '#3f6e34' : pal ? pal.deep : isCurrent ? '#8c5611' : 'rgba(92, 86, 76, 0.55)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bx = tg.center.x + def.bannerOffset.x;
      const by = tg.center.y + def.bannerOffset.y;
      if (!def.colorPhase) ctx.fillText(def.bannerText, bx, by);
    }

    // Minimal endpoint labels
    [20, 115].forEach((t) => {
      const p = P.tipAtTemp(t);
      const dx = p.x - C.STRIP_ANCHOR.x;
      const dy = p.y - C.STRIP_ANCHOR.y;
      const len = Math.hypot(dx, dy) || 1;
      ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(70, 82, 78, 0.68)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${t}°C`, p.x + (dx / len) * 20, p.y + (dy / len) * 20);
    });

    ctx.restore();
  }

  /* =====================================================================
   * 8. BRASS STRIP ANCHOR PEDESTAL (+ Phase 4 Sliding Terrace Rail)
   * ===================================================================== */
  function drawBrassRail(ctx, minX, maxX, curX) {
    const ry = C.STRIP_ANCHOR.y + 52;
    ctx.save();
    // Recessed stone track bed
    ctx.fillStyle = '#5c584e';
    ctx.beginPath();
    ctx.roundRect(minX - 52, ry - 4, (maxX - minX) + 104, 18, 8);
    ctx.fill();

    // Gleaming inlaid brass guide bar
    const rg = ctx.createLinearGradient(0, ry, 0, ry + 10);
    rg.addColorStop(0, '#f2ca7e');
    rg.addColorStop(0.55, '#c48a3a');
    rg.addColorStop(1, '#7a5220');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.roundRect(minX - 42, ry + 1, (maxX - minX) + 84, 8, 4);
    ctx.fill();

    // End stop brass caps
    [minX - 44, maxX + 36].forEach((ex) => {
      ctx.fillStyle = '#473e34';
      ctx.beginPath();
      ctx.roundRect(ex, ry - 8, 12, 24, 4);
      ctx.fill();
    });

    // Subtle tiny directional ticks under carriage
    ctx.fillStyle = 'rgba(255, 242, 206, 0.5)';
    ctx.beginPath();
    ctx.arc(curX - 14, ry + 5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(72, 66, 54, 0.72)';
    ctx.textAlign = 'center';
    ctx.fillText('← SLIDE (A / D) →', (minX + maxX) * 0.5 - 10, ry + 26);
    ctx.restore();
  }

  function drawBranchTrellis(ctx, tx) {
    ctx.save();
    // Slender cedar garden stake supporting the right-hand bonsai branch obstacles
    const g = ctx.createLinearGradient(tx - 8, 0, tx + 10, 0);
    g.addColorStop(0, '#5a3d27');
    g.addColorStop(0.5, '#865e3e');
    g.addColorStop(1, '#4b311e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(tx - 6, 240, 14, 272, 6);
    ctx.fill();

    // Bamboo tie wraps
    [280, 402].forEach((wy) => {
      ctx.fillStyle = '#c8a164';
      ctx.fillRect(tx - 8, wy - 6, 18, 12);
      ctx.strokeStyle = '#6c4d26';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(tx - 8, wy - 6, 18, 12);
    });
    drawStoneBlock(ctx, tx - 18, 492, 38, 18, 5);
    ctx.restore();
  }

  function drawBonsaiBranches(ctx, branches, state, time) {
    for (let i = 0; i < branches.length; i++) {
      const b = branches[i];
      const isHit = state.hitBranchId === b.id && state.branchHitPulse > 0.02;
      const shakeY = isHit ? Math.sin(time * 68) * 3.8 * state.branchHitPulse : 0;

      ctx.save();
      ctx.translate(0, shakeY);

      // Soft warm highlight outline right when brushed
      if (isHit) {
        ctx.strokeStyle = `rgba(255, 198, 92, ${0.55 * state.branchHitPulse})`;
        ctx.lineWidth = b.r * 2 + 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }

      // Drop shadow for crisp readability against morning sky
      ctx.strokeStyle = 'rgba(42, 32, 22, 0.16)';
      ctx.lineWidth = b.r * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1 + 6);
      ctx.lineTo(b.x2, b.y2 + 6);
      ctx.stroke();

      // Main dark bark capsule
      ctx.strokeStyle = '#4e3523';
      ctx.lineWidth = b.r * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Sunlit bark highlight ridge
      ctx.strokeStyle = '#7e593d';
      ctx.lineWidth = b.r * 0.65;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1 - 2.5);
      ctx.lineTo(b.x2, b.y2 - 2.5);
      ctx.stroke();

      // Tapered organic twig end & tiny moss/leaf tufts
      const angle = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
      for (let li = 0; li < b.leaves.length; li++) {
        const lf = b.leaves[li];
        const lx = lerp(b.x1, b.x2, lf.t);
        const ly = lerp(b.y1, b.y2, lf.t);
        const la = angle + lf.side * 1.15 + Math.sin(time * 1.6 + i + li) * 0.06;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(la);
        ctx.fillStyle = li % 2 === 0 ? '#5b8248' : '#7ba659';
        ctx.beginPath();
        ctx.ellipse(lf.size * 0.9, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Small tip cap bud so collision boundary feels 100% honest & visible
      ctx.fillStyle = '#89ad61';
      ctx.beginPath();
      ctx.arc(b.x2, b.y2, b.r * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawStripAnchorPedestal(ctx, heat, overrideX) {
    const ax = overrideX !== undefined ? overrideX : C.STRIP_ANCHOR.x;
    const ay = C.STRIP_ANCHOR.y;

    ctx.save();
    ctx.fillStyle = '#3d4c4b';
    ctx.beginPath();
    ctx.roundRect(ax - 38, ay + 12, 48, 52, 6);
    ctx.fill();

    const g = ctx.createLinearGradient(ax - 44, ay - 22, ax + 10, ay + 24);
    g.addColorStop(0, '#e3b56a');
    g.addColorStop(0.5, '#b8823c');
    g.addColorStop(1, '#7d5424');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(ax - 44, ay - 24, 54, 48, 8);
    ctx.fill();

    ctx.fillStyle = '#ece6d8';
    ctx.fillRect(ax - 46, ay + 18, 58, 7);

    const boltCoords = [
      { x: ax - 28, y: ay - 11 },
      { x: ax - 28, y: ay + 10 },
      { x: ax - 6, y: ay - 11 },
      { x: ax - 6, y: ay + 10 },
    ];
    for (let i = 0; i < boltCoords.length; i++) {
      const b = boltCoords[i];
      ctx.fillStyle = '#5c3f1c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5d28e';
      ctx.beginPath();
      ctx.arc(b.x - 1, b.y - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = heat > 0.08 ? lerpColor('#f2a944', '#ff542e', Math.max(0, heat - 0.55) * 2) : '#5b6966';
    ctx.beginPath();
    ctx.arc(ax - 17, ay + 40, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* =====================================================================
   * 9. SIMPLE AMBER BARRIERS (Interlock Gate ①→② & Upper Terrace Guard)
   * ===================================================================== */
  function drawAmberBarrier(ctx, geo, openAmt, state, time, frontPass) {
    const def = geo.def;
    const isColour = def.kind === 'colour';
    const isInterlock = def.kind === 'interlock';
    const pal = isColour ? C.THERMAL_PHASES[def.colorPhase] : C.THERMAL_PHASES.amber;
    const isMatched = isColour && state.thermalPhase === def.colorPhase;
    const isBumping = state.bumpedBarrierId === def.id && state.barrierBumpPulse > 0.02;
    const bump = isBumping ? state.barrierBumpPulse : 0;
    const alpha = Math.max(0, 1 - openAmt);

    ctx.save();
    ctx.translate(geo.pos.x, geo.pos.y);
    ctx.rotate(geo.angle);
    ctx.translate(openAmt * 28, 0);
    ctx.globalAlpha = alpha;

    const barLen = isInterlock || isColour ? 86 : 64;
    const barThick = isInterlock || isColour ? 16 : 12;

    if (!frontPass) {
      const glowR = (isInterlock || isColour ? 42 : 30) + bump * 24 + (isMatched ? 10 : 0);
      const ag = ctx.createRadialGradient(0, 0, 4, 0, 0, glowR);
      ag.addColorStop(0, `rgba(${pal.rgb}, ${isMatched ? 0.52 : 0.34 + bump * 0.42})`);
      ag.addColorStop(1, `rgba(${pal.rgb}, 0)`);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5c4324';
      ctx.beginPath();
      ctx.roundRect(-barLen * 0.5 - 6, -barThick * 0.5 - 3, 10, barThick + 6, 4);
      ctx.roundRect(barLen * 0.5 - 4, -barThick * 0.5 - 3, 10, barThick + 6, 4);
      ctx.fill();
    } else {
      const pulse = 0.85 + Math.sin(time * (isMatched ? 6.5 : 3.4)) * 0.15;
      const grad = ctx.createLinearGradient(0, -barThick * 0.5, 0, barThick * 0.5);
      grad.addColorStop(0, pal.light);
      grad.addColorStop(0.5, `rgba(${pal.rgb}, ${(isMatched ? 0.48 : 0.88) * pulse})`);
      grad.addColorStop(1, pal.deep);

      ctx.fillStyle = grad;
      ctx.strokeStyle = bump > 0.1 ? '#ffffff' : isMatched ? pal.light : pal.deep;
      ctx.lineWidth = bump > 0.1 ? 2.8 : isMatched ? 2.2 : 1.8;
      if (isMatched) {
        ctx.setLineDash([7, 5]);
      }
      ctx.beginPath();
      ctx.roundRect(-barLen * 0.5, -barThick * 0.5, barLen, barThick, 6);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Crystal sheen diagonals
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 2;
      for (let sx = -barLen * 0.34; sx <= barLen * 0.34; sx += 18) {
        ctx.beginPath();
        ctx.moveTo(sx - 4, barThick * 0.34);
        ctx.lineTo(sx + 4, -barThick * 0.34);
        ctx.stroke();
      }

      // Unrotated crisp label pill
      ctx.rotate(-geo.angle);
      const lx = isColour ? -54 : isInterlock ? -52 : -22;
      const ly = isColour ? -14 : isInterlock ? -18 : -24;
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      const txt = isColour ? (isMatched ? `✓ ${def.label}` : def.label) : isInterlock ? '① FIRST' : 'MAX';
      const tw = ctx.measureText(txt).width + 12;

      ctx.fillStyle = bump > 0.1 ? 'rgba(255, 240, 232, 0.98)' : 'rgba(252, 249, 242, 0.92)';
      ctx.strokeStyle = bump > 0.1 ? '#e84d3d' : pal.core;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(lx - tw * 0.5, ly - 10, tw, 20, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.deep;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, lx, ly + 0.5);
    }

    ctx.restore();
  }

  /* =====================================================================
   * 10. HERO DUAL-LAYER BIMETALLIC THERMAL STRIP
   * ===================================================================== */
  function drawBimetallicStrip(ctx, geo, heat, zone, state, time) {
    const pts = geo.points;
    const halfT = C.STRIP_THICKNESS * 0.5;
    const isOver = zone === 'overbent';
    const inThreshold = zone === 'threshold';

    ctx.save();

    const spectrumPal = C.PHASES[state.phaseId].hasSpectrum ? C.THERMAL_PHASES[state.thermalPhase] : null;
    if (spectrumPal || heat > 0.25 || state.allLatched) {
      ctx.strokeStyle = spectrumPal
        ? `rgba(${spectrumPal.rgb}, ${0.26 + heat * 0.18})`
        : isOver
          ? `rgba(255, 102, 52, ${0.26 * heat})`
          : inThreshold || state.allLatched
            ? 'rgba(255, 212, 104, 0.34)'
            : `rgba(255, 188, 88, ${0.22 * heat})`;
      ctx.lineWidth = C.STRIP_THICKNESS + 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(42, 34, 24, 0.16)';
    ctx.lineWidth = C.STRIP_THICKNESS + 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 10);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 10);
    ctx.stroke();

    const brassColor = isOver
      ? lerpColor(C.COLORS.brassWarm, '#ff5b2e', Math.min(1, Math.max(0, (state.displayTemp - 75) / 40)))
      : lerpColor(C.COLORS.brassCold, C.COLORS.brassWarm, heat);

    ctx.fillStyle = brassColor;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x + p.nx * halfT, p.y + p.ny * halfT);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = isOver ? 'rgba(255, 224, 180, 0.65)' : 'rgba(255, 232, 168, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ox = p.x + p.nx * (halfT - 1.5);
      const oy = p.y + p.ny * (halfT - 1.5);
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();

    const invarColor = lerpColor(C.COLORS.invarCold, '#879aa8', 0.35 + heat * 0.15);
    ctx.fillStyle = invarColor;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ix = p.x - p.nx * halfT;
      const iy = p.y - p.ny * halfT;
      if (i === 0) ctx.moveTo(ix, iy);
      else ctx.lineTo(ix, iy);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(232, 242, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ix = p.x - p.nx * (halfT - 1.5);
      const iy = p.y - p.ny * (halfT - 1.5);
      if (i === 0) ctx.moveTo(ix, iy);
      else ctx.lineTo(ix, iy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(42, 34, 28, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    for (let i = 4; i < pts.length - 2; i += 6) {
      ctx.fillStyle = '#3b332c';
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    const tip = geo.tip;
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(tip.angle);

    if (state.draggingStrip || state.hoveringStrip) {
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = state.allLatched ? '#ffe07d' : inThreshold ? '#ffd460' : '#d97642';
    ctx.strokeStyle = '#5e3418';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -halfT - 2, 17, C.STRIP_THICKNESS + 4, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = state.allLatched || inThreshold ? '#fff9d6' : '#f2bd88';
    ctx.beginPath();
    ctx.arc(2, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  /* =====================================================================
   * 11. CIRCUIT LATCH TOWERS (Pedestal + Spring Jaws)
   * ===================================================================== */
  function drawCircuitLatchPedestal(ctx, tg, index, activeIdx, state, zone, time) {
    const cx = tg.center.x + 12;
    const cy = tg.center.y;
    const done = Boolean(state.activated[index]);
    const isCurrent = index === activeIdx;
    const locked = !done && !isCurrent;
    const readyGlow = isCurrent && zone === 'threshold';

    ctx.save();
    ctx.fillStyle = '#3b4948';
    ctx.beginPath();
    ctx.roundRect(cx - 9, cy + 16, 18, 502 - (cy + 16), 4);
    ctx.fill();

    for (let ry = cy + 48; ry < 480; ry += 56) {
      ctx.fillStyle = '#dfd9cb';
      ctx.beginPath();
      ctx.roundRect(cx - 15, ry, 30, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#b9b2a1';
      ctx.fillRect(cx - 14, ry + 5, 28, 3);
    }

    drawStoneBlock(ctx, cx - 26, 488, 52, 22, 6);

    ctx.fillStyle = done ? '#354d38' : locked ? '#4a5251' : C.COLORS.latchBody;
    ctx.strokeStyle = done ? '#8be076' : readyGlow ? C.COLORS.latchGlow : '#6e807d';
    ctx.lineWidth = done || readyGlow ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 21, cy - 28, 42, 56, 11);
    ctx.fill();
    ctx.stroke();

    // Soft dashed capture ring for Phase 4 spatial Canopy Latch
    if (tg.def.mode === 'spatial' && !done) {
      ctx.save();
      ctx.strokeStyle = readyGlow ? 'rgba(255, 212, 102, 0.85)' : 'rgba(218, 152, 52, 0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(tg.center.x, tg.center.y, tg.def.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Radial hold-to-snap progress ring on the currently active latch
    if (isCurrent && state.latchHoldProgress > 0.01) {
      const r = 34;
      ctx.strokeStyle = 'rgba(255, 212, 102, 0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tg.center.x, tg.center.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffd866';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        tg.center.x,
        tg.center.y,
        r,
        -Math.PI / 2,
        -Math.PI / 2 + state.latchHoldProgress * Math.PI * 2
      );
      ctx.stroke();
    }

    if (readyGlow) {
      const pr = 29 + ((time * 28) % 20);
      const pa = Math.max(0, 1 - (pr - 29) / 20) * 0.65;
      ctx.strokeStyle = `rgba(255, 222, 112, ${pa})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tg.center.x, tg.center.y, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCircuitLatchJaws(ctx, tg, index, activeIdx, state, zone, time) {
    const lx = tg.center.x;
    const ly = tg.center.y;
    const done = Boolean(state.activated[index]);
    const isCurrent = index === activeIdx;
    const locked = !done && !isCurrent;
    const snap = state.targetAnims[index] || 0;
    const jawSpread = lerp(19, 10.5, snap);
    const activeGlow = done || (isCurrent && zone === 'threshold');

    ctx.save();
    ctx.translate(lx, ly);

    if (activeGlow) {
      const r = done ? 26 : 18 + Math.sin(time * 8) * 3;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      g.addColorStop(0, done ? 'rgba(206, 255, 178, 0.85)' : 'rgba(255, 214, 102, 0.58)');
      g.addColorStop(1, 'rgba(255, 214, 102, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#4e351a';
    ctx.fillStyle = done ? '#9be07a' : locked ? '#928c7d' : C.COLORS.latchBrass;
    ctx.lineWidth = 1.6;

    // Upper jaw with flared receiving funnel lip
    ctx.beginPath();
    ctx.moveTo(-14, -jawSpread - 11);
    ctx.lineTo(-4, -jawSpread - 5);
    ctx.lineTo(18, -jawSpread - 5);
    ctx.lineTo(18, -jawSpread + 3);
    ctx.lineTo(-6, -jawSpread + 3);
    ctx.lineTo(-16, -jawSpread - 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lower jaw with flared receiving funnel lip
    ctx.beginPath();
    ctx.moveTo(-16, jawSpread + 3);
    ctx.lineTo(-6, jawSpread - 3);
    ctx.lineTo(18, jawSpread - 3);
    ctx.lineTo(18, jawSpread + 5);
    ctx.lineTo(-4, jawSpread + 5);
    ctx.lineTo(-14, jawSpread + 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Node indicator dot
    ctx.fillStyle = done ? '#eaffdc' : locked ? '#7c7b72' : isCurrent && zone === 'threshold' ? '#ffe484' : '#73827e';
    ctx.beginPath();
    ctx.arc(17, 0, done ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill();

    // Concise status label
    const off = tg.def.labelOffset;
    ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = off.align;
    ctx.textBaseline = 'middle';

    let labelText = state.phaseId === 1 ? 'CIRCUIT LATCH' : state.phaseId === 4 ? 'CANOPY LATCH' : state.phaseId === 5 ? '80–84°C' : state.phaseId === 7 ? '90–98°C' : `${tg.def.num} LATCH`;
    let color = 'rgba(56, 70, 68, 0.78)';
    if (done) {
      labelText = state.phaseId === 1 || state.phaseId === 4 || state.phaseId === 5 || state.phaseId === 7 ? 'LATCH LOCKED' : `${tg.def.num} ACTIVE ✓`;
      color = '#3b6d31';
    } else if (locked) {
      labelText = `${tg.def.num} LOCKED`;
      color = 'rgba(112, 102, 82, 0.72)';
    } else if (zone === 'threshold') {
      labelText = 'HOLD / SPACE';
      color = '#9c5d00';
    }
    ctx.fillStyle = color;
    ctx.fillText(labelText, off.x, off.y);

    ctx.restore();
  }

  /* =====================================================================
   * 12. PARTICLES, SCIENCE OVERLAY & IN-WORLD CUE
   * ===================================================================== */
  function drawHeatWisps(ctx, wisps) {
    ctx.save();
    for (let i = 0; i < wisps.length; i++) {
      const w = wisps[i];
      const u = w.life / w.maxLife;
      const alpha = Math.sin(u * Math.PI) * 0.22;
      ctx.fillStyle = w.hot ? `rgba(255, 118, 64, ${alpha})` : `rgba(255, 206, 128, ${alpha})`;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSparksAndBursts(ctx, particles) {
    ctx.save();
    for (let i = 0; i < particles.sparks.length; i++) {
      const s = particles.sparks[i];
      const alpha = 1 - s.life / s.maxLife;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < particles.bursts.length; i++) {
      const b = particles.bursts[i];
      const alpha = 1 - b.life / b.maxLife;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * (0.6 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawPetals(ctx, petals) {
    ctx.save();
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawScienceOverlay(ctx, geo, state, lastLatch) {
    const mid = geo.points[Math.floor(geo.points.length * 0.52)];
    const strain = P.strainInfo(state.displayTemp);

    ctx.save();
    drawCalloutTag(ctx, mid.x - mid.nx * 14, mid.y - mid.ny * 14, mid.x - mid.nx * 14 - 46, mid.y - mid.ny * 14 - 52, `INVAR  +${strain.invarPct.toFixed(3)}%`, '#425969');
    drawCalloutTag(ctx, mid.x + mid.nx * 14, mid.y + mid.ny * 14, mid.x + mid.nx * 14 + 42, mid.y + mid.ny * 14 + 54, `BRASS  +${strain.brassPct.toFixed(3)}%`, '#9c5a14');

    const bx = Math.min(1080, lastLatch.center.x + 125);
    ctx.fillStyle = 'rgba(252, 248, 240, 0.9)';
    ctx.strokeStyle = 'rgba(138, 108, 66, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, 188, 168, 52, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5c4d3c';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DIFFERENTIAL STRAIN', bx + 13, 207);
    ctx.fillStyle = '#8f5212';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Δα·ΔT = +${strain.diffPct.toFixed(3)}%`, bx + 13, 226);
    ctx.restore();
  }

  function drawCalloutTag(ctx, x1, y1, x2, y2, text, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x1, y1, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 16;
    const rx = x2 < x1 ? x2 - tw : x2;
    ctx.fillStyle = 'rgba(252, 249, 242, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx, y2 - 12, tw, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + 8, y2);
  }

  function drawInWorldCue(ctx, tip, latchCenter, phaseId, time) {
    const bob = Math.sin(time * 3.2) * 7;
    const mx = (tip.x + latchCenter.x) * 0.5 + 16;
    const my = tip.y - 36 + bob;

    ctx.save();
    ctx.strokeStyle = 'rgba(130, 86, 28, 0.55)';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(tip.x + 28, tip.y - 10);
    ctx.quadraticCurveTo(mx + 22, my + 24, latchCenter.x - 10, latchCenter.y + 34);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(latchCenter.x - 10, latchCenter.y + 34);
    ctx.lineTo(latchCenter.x - 20, latchCenter.y + 38);
    ctx.lineTo(latchCenter.x - 12, latchCenter.y + 46);
    ctx.closePath();
    ctx.fillStyle = 'rgba(130, 86, 28, 0.65)';
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 249, 234, 0.92)';
    ctx.strokeStyle = 'rgba(176, 122, 44, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(tip.x - 206, tip.y - 54 + bob * 0.35, 178, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6f4818';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = phaseId === 7
      ? 'Time the Retract Gaps ↑'
      : phaseId === 5
        ? 'Hit 80–84°C Before 0s!'
        : phaseId === 4
          ? '← Slide Left (A) & Warm ↑'
          : phaseId === 3
            ? 'Match CYAN (Z) & Warm ↑'
            : phaseId === 2
              ? 'Warm to ① (44–54°C) First'
              : 'Hold W / ↑ or Drag Tip ↑';
    ctx.fillText(text, tip.x - 117, tip.y - 40 + bob * 0.35);
    ctx.restore();
  }

  /* =====================================================================
   * 14. PHASE 6 — SPLIT TERRACE (Two Independent Lanes & Thermal Pathways)
   * ===================================================================== */
  function drawSplitTerrace(ctx, phase, state, time) {
    const dx = phase.dividerX;

    // 1. Subtle recessed lane bays on both sides of the central divider
    ctx.save();
    [
      { x: 66, w: dx - 84, accent: 'rgba(79, 154, 163, 0.14)', stroke: 'rgba(79, 154, 163, 0.35)' },
      { x: dx + 18, w: dx - 84, accent: 'rgba(217, 140, 43, 0.14)', stroke: 'rgba(217, 140, 43, 0.35)' },
    ].forEach((bay) => {
      ctx.fillStyle = '#e5dfd2';
      ctx.strokeStyle = bay.stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bay.x, 504, bay.w, 66, 14);
      ctx.fill();
      ctx.stroke();

      // Gentle raked sand lines matching each terrace lane
      ctx.strokeStyle = 'rgba(130, 122, 106, 0.24)';
      ctx.lineWidth = 1.6;
      for (let r = 0; r < 3; r++) {
        const ry = 518 + r * 16;
        ctx.beginPath();
        ctx.moveTo(bay.x + 14, ry);
        ctx.lineTo(bay.x + bay.w - 14, ry);
        ctx.stroke();
      }
    });
    ctx.restore();

    // 2. Render each independent thermal lane (West & East)
    for (let i = 0; i < phase.lanes.length; i++) {
      const lane = phase.lanes[i];
      const ls = state.lanes[i];
      const ax = lane.anchor.x;
      const ay = lane.anchor.y;
      const L = lane.length;
      const done = Boolean(state.activated[i]);
      const zone = P.getZoneForTarget(ls.displayTemp, lane);
      const heat = P.heatRatio(ls.displayTemp);
      const glow = (state.laneGlows && state.laneGlows[i]) || 0;
      const tipTarget = P.tipAtTemp(lane.center, ax, ay, L);
      const stripGeo = P.sampleStripGeometry(ls.displayTemp, 40, ax, ay, L);

      // Recessed independent copper circuit trace (latch -> lane lantern)
      drawTracePath(ctx, [
        { x: tipTarget.x + 12, y: 504 },
        { x: tipTarget.x + 12, y: lane.traceY },
        { x: lane.lanternPos.x, y: lane.traceY },
        { x: lane.lanternPos.x, y: 486 },
      ], done, ls.holdProgress, time, done ? lane.accent : null);

      // Lane stone lantern
      if (lane.lanternStyle === 'side') {
        drawSplitLantern(ctx, lane.lanternPos.x, 96, glow, lane.accent, lane.num, time);
      } else {
        drawSplitLantern(ctx, lane.lanternPos.x, 168, glow, '#f5b84b', lane.num, time);
      }

      // Independent thermal brazier beneath strip
      drawThermalBrazier(ctx, heat, zone === 'overbent', time, null, lane.brazierX);

      // Lane dashed arc guide + threshold band
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 92, 86, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      for (let t = C.T_MIN; t <= C.T_MAX; t += 2) {
        const p = P.tipAtTemp(t, ax, ay, L);
        if (t === C.T_MIN) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Target band highlight
      const lit = done || zone === 'threshold';
      ctx.strokeStyle = done ? '#6da65f' : lit ? '#f2ab35' : lane.accent;
      ctx.globalAlpha = lit || done ? 1 : 0.72;
      ctx.lineWidth = lit ? 11 : 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let t = lane.low; t <= lane.high; t += 0.5) {
        const p = P.tipAtTemp(t, ax, ay, L);
        if (t === lane.low) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Target range caption above latch
      ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = done ? '#3f6e34' : '#6c4814';
      ctx.textAlign = 'center';
      ctx.fillText(`${lane.num} ${lane.low}–${lane.high}°C`, tipTarget.x + 12, tipTarget.y - 42);
      ctx.restore();

      // Anchor pedestal (reused helper with custom x/y via translate)
      ctx.save();
      ctx.translate(ax - C.STRIP_ANCHOR.x, ay - C.STRIP_ANCHOR.y);
      drawStripAnchorPedestal(ctx, heat, C.STRIP_ANCHOR.x);
      ctx.restore();

      // Target pedestal + hold progress ring
      const tg = { def: { mode: 'arc', labelOffset: { x: 34, y: -4, align: 'left' }, num: lane.num }, center: tipTarget };
      const fakeState = {
        phaseId: 6,
        activated: [done],
        targetAnims: [ls.latchAnim || 0],
        latchHoldProgress: ls.holdProgress,
        allLatched: state.allLatched,
        draggingStrip: state.dragLane === i,
        hoveringStrip: state.hoverLane === i,
        displayTemp: ls.displayTemp,
      };
      drawCircuitLatchPedestal(ctx, tg, 0, done ? -1 : 0, fakeState, zone, time);
      drawBimetallicStrip(ctx, stripGeo, heat, zone, fakeState, time);
      drawCircuitLatchJaws(ctx, tg, 0, done ? -1 : 0, fakeState, zone, time);

      // Clean lane nameplate badge near bottom-left of each lane
      ctx.save();
      ctx.fillStyle = 'rgba(252, 248, 240, 0.9)';
      ctx.strokeStyle = done ? '#6da65f' : lane.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(ax - 54, 186, 154, 30, 15);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = done ? '#365c33' : '#2c3532';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const status = done ? 'ACTIVE ✓' : `${Math.round(ls.displayTemp)}°C`;
      ctx.fillText(`${lane.label} ${lane.num} · ${status} (${lane.keysHint})`, ax + 23, 201);
      ctx.restore();
    }

    // 3. Handcrafted central cedar & bamboo garden divider wall (x = 640)
    ctx.save();
    // Stone footing across bottom of divider
    drawStoneBlock(ctx, dx - 20, 492, 40, 74, 8);

    // Tall cedar frame posts
    const wg = ctx.createLinearGradient(dx - 12, 0, dx + 12, 0);
    wg.addColorStop(0, '#5a3f29');
    wg.addColorStop(0.5, '#8a6342');
    wg.addColorStop(1, '#543924');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(dx - 10, 182, 20, 324, 6);
    ctx.fill();

    // Subtle slatted bamboo top rail cap
    ctx.fillStyle = '#4e3522';
    ctx.beginPath();
    ctx.roundRect(dx - 18, 174, 36, 12, 4);
    ctx.fill();

    // Delicate gold-brass split emblem centered on divider post
    ctx.fillStyle = state.allLatched ? '#ffe07d' : '#c8964e';
    ctx.strokeStyle = '#4b331b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dx, 260, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4b331b';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(phase.isCoupled ? '⇌' : '双', dx, 260.5);

    // Phase 8: Glowing conductive copper heat-bridge linking Strip A & Strip B!
    if (phase.isCoupled) {
      const tA = state.lanes[0].displayTemp;
      const tB = state.lanes[1].displayTemp;
      const deltaT = tA - tB;
      const absD = Math.abs(deltaT);
      const balanced = absD <= phase.maxDeltaT;
      const hotAny = tA >= phase.warnTemp || tB >= phase.warnTemp;
      const bridgeY = 468;

      // Copper thermal conduit spanning between both braziers across divider
      ctx.strokeStyle = '#4d463c';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(192, bridgeY);
      ctx.lineTo(818, bridgeY);
      ctx.stroke();

      const grad = ctx.createLinearGradient(192, 0, 818, 0);
      grad.addColorStop(0, tA >= phase.warnTemp ? '#ff5938' : '#e8a23d');
      grad.addColorStop(0.5, balanced ? '#82d46e' : '#ffcf6b');
      grad.addColorStop(1, tB >= phase.warnTemp ? '#ff5938' : '#e8a23d');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(192, bridgeY);
      ctx.lineTo(818, bridgeY);
      ctx.stroke();

      // Animated directional heat-flow pulses (hotter strip -> cooler strip!)
      if (absD > 1.0) {
        const dir = deltaT > 0 ? 1 : -1;
        ctx.strokeStyle = '#fff9df';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 26]);
        ctx.lineDashOffset = -dir * time * (26 + Math.min(80, absD * 2.4));
        ctx.beginPath();
        ctx.moveTo(210, bridgeY);
        ctx.lineTo(800, bridgeY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Central ΔT Equilibrium Medallion & hold progress ring
      const my = 350;
      ctx.fillStyle = hotAny ? 'rgba(255, 224, 218, 0.96)' : 'rgba(252, 248, 240, 0.95)';
      ctx.strokeStyle = state.allLatched || balanced ? '#5c9e4e' : hotAny ? '#e04231' : '#d99018';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(dx, my, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Radial equilibrium hold progress arc when both strips are balanced inside 68–78°C
      if (!state.allLatched && state.latchHoldProgress > 0.01) {
        ctx.strokeStyle = '#ffd257';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(dx, my, 47, -Math.PI * 0.5, -Math.PI * 0.5 + state.latchHoldProgress * Math.PI * 2);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = hotAny ? '#a62314' : balanced ? '#36662c' : '#7a4b0b';
      ctx.fillText(hotAny ? 'OVERHEAT!' : balanced ? 'BALANCED' : 'HEAT FLOW', dx, my - 15);
      ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#2c3532';
      ctx.fillText(`ΔT ${absD.toFixed(0)}°C`, dx, my + 3);
      ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(72, 76, 70, 0.72)';
      ctx.fillText(absD <= 1 ? '⇌ EVEN' : deltaT > 0 ? 'A ──▶ B' : 'A ◀── B', dx, my + 20);
    }

    // Soft twin moss cushions hugging divider base
    drawMossPatch(ctx, dx - 20, 502, 18, 8);
    drawMossPatch(ctx, dx + 20, 502, 18, 8);
    ctx.restore();
  }

  function drawSplitLantern(ctx, cx, height, glow, accent, numeral, time) {
    const baseY = 508;
    const boxH = height > 120 ? 52 : 42;
    const boxY = baseY - height + 22;
    ctx.save();
    drawStoneBlock(ctx, cx - 34, baseY - 18, 68, 22, 6);
    ctx.fillStyle = '#999489';
    ctx.fillRect(cx - 13, boxY + boxH + 8, 26, baseY - 18 - (boxY + boxH + 8));
    drawStoneBlock(ctx, cx - 28, boxY + boxH, 56, 12, 4);

    ctx.fillStyle = '#5c5950';
    ctx.beginPath();
    ctx.roundRect(cx - 26, boxY, 52, boxH, 4);
    ctx.fill();

    const flicker = glow > 0 ? 0.94 + Math.sin(time * 5.2) * 0.04 : 1;
    const wg = ctx.createRadialGradient(cx, boxY + boxH * 0.5, 3, cx, boxY + boxH * 0.5, 28);
    if (glow > 0.02) {
      wg.addColorStop(0, `rgba(255, 250, 220, ${Math.min(1, glow * 1.1 * flicker)})`);
      wg.addColorStop(0.6, `rgba(255, 202, 98, ${Math.min(1, glow * 0.95 * flicker)})`);
      wg.addColorStop(1, accent);
    } else {
      wg.addColorStop(0, '#c8c4b7');
      wg.addColorStop(1, '#8c8a7e');
    }
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(cx - 17, boxY + 7, 34, boxH - 14, 3);
    ctx.fill();

    ctx.fillStyle = '#a49f92';
    ctx.beginPath();
    ctx.moveTo(cx - 46, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY - 26, cx + 46, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY + 9, cx - 46, boxY + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = glow > 0.2 ? '#7c4806' : 'rgba(66, 72, 68, 0.58)';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(numeral, cx, baseY - 26);
    ctx.restore();
  }

  /* =====================================================================
   * 15. PHASE 7 — OSCILLATING RED & CYAN BARRIER GADGETS
   * ===================================================================== */
  function drawMovingBarrierTracks(ctx, defs, time) {
    ctx.save();
    // Slender right-side cedar/bronze mechanical frame housing both moving rails
    const postX = 898;
    ctx.fillStyle = '#47433b';
    ctx.beginPath();
    ctx.roundRect(postX - 8, 286, 18, 224, 6);
    ctx.fill();
    drawStoneBlock(ctx, postX - 20, 492, 42, 18, 5);

    for (let i = 0; i < defs.length; i++) {
      const b = defs[i];
      const pal = C.THERMAL_PHASES[b.colorPhase];
      const trackL = b.minX - b.halfLen - 4;
      const trackR = postX;

      // Subtle dashed mechanical rail track
      ctx.strokeStyle = 'rgba(74, 68, 58, 0.34)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trackL, b.y);
      ctx.lineTo(trackR, b.y);
      ctx.stroke();

      // Tiny phase-colored node lamp on right post pulsing with gate state
      const ms = P.getMovingBarrierState(b, time);
      ctx.fillStyle = ms.isOpen ? '#78b865' : pal.core;
      ctx.beginPath();
      ctx.arc(postX + 1, b.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small calm "REST" cue at safe mid pocket (62°C) between the two tracks
    const restTip = P.tipAtTemp(62);
    ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(70, 92, 82, 0.72)';
    ctx.textAlign = 'right';
    ctx.fillText('SAFE 62°C', restTip.x - 16, restTip.y + 3);
    ctx.restore();
  }

  function drawMovingBarrierGadgets(ctx, defs, state, time) {
    for (let i = 0; i < defs.length; i++) {
      const b = defs[i];
      const pal = C.THERMAL_PHASES[b.colorPhase];
      const ms = P.getMovingBarrierState(b, time);
      const isHit = state.hitMovingId === b.id && state.movingHitPulse > 0.02;
      const bump = isHit ? state.movingHitPulse : 0;

      ctx.save();
      // Glowing hazard aura around the moving blade
      const ag = ctx.createRadialGradient(ms.cx, ms.y, 6, ms.cx, ms.y, 44 + bump * 18);
      ag.addColorStop(0, `rgba(${pal.rgb}, ${0.34 + bump * 0.42})`);
      ag.addColorStop(1, `rgba(${pal.rgb}, 0)`);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(ms.cx, ms.y, 44 + bump * 18, 0, Math.PI * 2);
      ctx.fill();

      // Mechanical telescopic arm connecting blade to right rail post
      ctx.strokeStyle = '#6c6558';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ms.x2 - 2, ms.y);
      ctx.lineTo(898, ms.y);
      ctx.stroke();

      // Translucent moving crystal blade
      const grad = ctx.createLinearGradient(ms.cx, ms.y - ms.r, ms.cx, ms.y + ms.r);
      grad.addColorStop(0, pal.light);
      grad.addColorStop(0.5, pal.core);
      grad.addColorStop(1, pal.deep);
      ctx.fillStyle = grad;
      ctx.strokeStyle = bump > 0.1 ? '#ffffff' : pal.deep;
      ctx.lineWidth = bump > 0.1 ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.roundRect(ms.x1, ms.y - ms.r, b.halfLen * 2, ms.r * 2, ms.r);
      ctx.fill();
      ctx.stroke();

      // Crisp specular highlight bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.roundRect(ms.x1 + 8, ms.y - ms.r + 3, b.halfLen * 2 - 16, 4, 2);
      ctx.fill();

      // Label chip right on top of gadget
      ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, ms.cx, ms.y + 0.5);

      ctx.restore();
    }
  }

  BG.Renderer = { render };
})(window.BonsaiGame);
