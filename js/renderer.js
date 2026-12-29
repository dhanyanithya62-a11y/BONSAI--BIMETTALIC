/**
 * Bonsai Terrace — Handcrafted 2D Canvas Renderer
 * Renders: sunlit morning garden backdrop, cedar terrace & raked gravel,
 * glazed celadon bonsai pot & breathing bonsai tree, ceramic thermal brazier,
 * dual-layer Brass/Invar bimetallic strip, precision brass circuit latch,
 * recessed copper circuit trace, stone tōrō lantern, and diegetic guides.
 */
window.BonsaiGame = window.BonsaiGame || {};

(function (BG) {
  const C = BG.CONSTANTS;
  const P = BG.Physics;

  // Deterministic helper for natural stone/foliage shapes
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

  /**
   * Main scene render entry point.
   */
  function render(ctx, state, time) {
    const W = C.WORLD_W;
    const H = C.WORLD_H;
    const latch = P.getLatchGeometry();
    const stripGeo = P.sampleStripGeometry(state.displayTemp);
    const heat = P.heatRatio(state.displayTemp);
    const zone = P.getZone(state.displayTemp);

    ctx.save();
    drawSkyAndSun(ctx, W, H, time, state.lanternGlow);
    drawMountainsAndMist(ctx, W, H, time);
    drawBambooSilhouettes(ctx, W, H, time);
    drawTerraceStructure(ctx, W, H, time);
    drawCopperCircuitTrace(ctx, latch, state, time);
    drawStoneLantern(ctx, state, time);
    drawBonsaiPotAndTree(ctx, time, state.lanternGlow);
    drawThermalBrazier(ctx, heat, state.displayTemp, time);
    drawArcGuide(ctx, latch, state, zone, time);
    drawStripAnchorPedestal(ctx, heat);
    drawHeatWisps(ctx, state.particles.heatWisps);
    drawCircuitLatchPedestal(ctx, latch, state, zone, time);
    drawBimetallicStrip(ctx, stripGeo, heat, zone, state, time);
    drawCircuitLatchJaws(ctx, latch, state, zone, time);
    drawSparksAndBursts(ctx, state.particles);
    drawPetals(ctx, state.particles.petals);

    // Optional diegetic scientific cutaway callout (toggled via HUD button)
    if (state.showScienceOverlay) {
      drawScienceOverlay(ctx, stripGeo, state, latch);
    }

    // Subtle in-world direct-control prompt when player starts & hasn't bent yet
    if (state.mode === 'playing' && !state.hasInteracted && !state.latched) {
      drawInWorldCue(ctx, stripGeo.tip, latch.center, time);
    }

    // Warm subtle bloom vignette when lantern awakens
    if (state.lanternGlow > 0.01) {
      const vg = ctx.createRadialGradient(
        C.LANTERN_POS.x, C.LANTERN_POS.y - 24, 20,
        C.LANTERN_POS.x, C.LANTERN_POS.y - 24, 520
      );
      vg.addColorStop(0, `rgba(255, 224, 148, ${0.26 * state.lanternGlow})`);
      vg.addColorStop(0.5, `rgba(255, 210, 120, ${0.08 * state.lanternGlow})`);
      vg.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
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

    // Morning sun disk behind right-center mist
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
    // Far ridge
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

    // Soft mist ribbon
    const drift = Math.sin(time * 0.18) * 18;
    const mist1 = ctx.createLinearGradient(0, 320, 0, 480);
    mist1.addColorStop(0, 'rgba(248, 241, 228, 0)');
    mist1.addColorStop(0.55, 'rgba(248, 241, 228, 0.42)');
    mist1.addColorStop(1, 'rgba(248, 241, 228, 0)');
    ctx.fillStyle = mist1;
    ctx.fillRect(drift - 20, 320, W + 40, 160);

    // Mid ridge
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

      // Subtle bamboo nodes & leaves
      ctx.fillStyle = `rgba(82, 114, 96, ${s.alpha * 0.9})`;
      for (let k = 1; k <= 5; k++) {
        const u = k / 6;
        const nx = lerp(s.x, topX, u * u * 0.9 + u * 0.1);
        const ny = lerp(baseY, topY, u);
        if (k >= 2) {
          const dir = (i + k) % 2 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.ellipse(nx + dir * 20, ny - 6, 22, 4.5, dir * -0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /* =====================================================================
   * 2. BONSAI TERRACE DECK, STONE BALCONY & RAKED GRAVEL
   * ===================================================================== */
  function drawTerraceStructure(ctx, W, H, time) {
    // Low wooden garden railing far back
    ctx.fillStyle = '#8b6d52';
    ctx.fillRect(40, 466, W - 80, 10);
    ctx.fillStyle = '#a68666';
    ctx.fillRect(40, 464, W - 80, 4);
    for (let x = 90; x < W - 70; x += 155) {
      ctx.fillStyle = '#73583f';
      ctx.fillRect(x, 474, 14, 48);
    }

    // Main sunlit cedar deck platform
    const deckTop = 514;
    const deckGrad = ctx.createLinearGradient(0, deckTop, 0, H);
    deckGrad.addColorStop(0, '#c8a57a');
    deckGrad.addColorStop(0.28, '#ad845a');
    deckGrad.addColorStop(1, '#7c593b');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.roundRect(42, deckTop, W - 84, H - deckTop + 30, [22, 22, 0, 0]);
    ctx.fill();

    // Horizontal deck plank lines
    ctx.strokeStyle = 'rgba(72, 46, 26, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = deckTop + 26; y < H; y += 34) {
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(W - 46, y);
      ctx.stroke();
    }

    // Soft cast shadow from balcony lip
    ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
    ctx.fillRect(60, deckTop, W - 120, 4);

    // Raked gravel stone alcove (Zen garden tray across the right/center)
    ctx.save();
    ctx.fillStyle = '#8f897b';
    ctx.beginPath();
    ctx.roundRect(390, 502, 745, 76, 16);
    ctx.fill();

    const gravelGrad = ctx.createLinearGradient(0, 508, 0, 570);
    gravelGrad.addColorStop(0, '#e3ddd0');
    gravelGrad.addColorStop(1, '#cfc8b8');
    ctx.fillStyle = gravelGrad;
    ctx.beginPath();
    ctx.roundRect(402, 508, 721, 62, 12);
    ctx.fill();

    // Subtle raked sand waves
    ctx.strokeStyle = 'rgba(130, 122, 106, 0.28)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const ry = 520 + row * 13;
      ctx.beginPath();
      for (let x = 414; x <= 1110; x += 18) {
        const wave = Math.sin(x * 0.028 + row * 0.45) * 2.2;
        if (x === 414) ctx.moveTo(x, ry + wave);
        else ctx.lineTo(x, ry + wave);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Stone slab under bonsai pot (left anchor)
    drawStoneBlock(ctx, 130, 504, 326, 42, 10);

    // Moss cushions tucked naturally along stone edges
    drawMossPatch(ctx, 152, 504, 48, 12);
    drawMossPatch(ctx, 396, 504, 36, 10);
    drawMossPatch(ctx, 1088, 504, 38, 11);

    // Subtle morning light shaft across the bonsai terrace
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
    // Front face
    ctx.fillStyle = C.COLORS.stoneFront;
    ctx.beginPath();
    ctx.roundRect(x, y + 6, w, h, r);
    ctx.fill();

    // Top sunlit surface
    const g = ctx.createLinearGradient(x, y, x, y + 18);
    g.addColorStop(0, '#e2dccf');
    g.addColorStop(1, C.COLORS.stoneTop);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h * 0.52, r);
    ctx.fill();

    // Subtle bevel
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
   * 3. RECESSED COPPER CIRCUIT TRACE (Latch -> Stone Lantern)
   * ===================================================================== */
  function drawCopperCircuitTrace(ctx, latch, state, time) {
    const startX = latch.center.x + 12;
    const startY = 502;
    const endX = C.LANTERN_POS.x;
    const endY = 482;

    const points = [
      { x: startX, y: startY + 2 },
      { x: startX, y: 540 },
      { x: startX + 34, y: 540 },
      { x: endX - 38, y: 540 },
      { x: endX, y: 540 },
      { x: endX, y: endY },
    ];

    ctx.save();
    // Recessed stone groove
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6f6b61';
    ctx.lineWidth = 11;
    strokePolyline(ctx, points);

    // Base copper wire
    const traceColor = state.latched
      ? C.COLORS.traceActive
      : lerpColor(C.COLORS.traceCold, '#b89455', state.latchHoldProgress * 0.7);
    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 5;
    strokePolyline(ctx, points);

    // Illuminated energy pulse along the circuit after latching!
    if (state.latched || state.latchHoldProgress > 0.1) {
      const glowAlpha = state.latched ? 0.85 : state.latchHoldProgress * 0.55;
      ctx.strokeStyle = `rgba(255, 222, 118, ${glowAlpha})`;
      ctx.lineWidth = 9;
      ctx.shadowColor = '#ffcb52';
      ctx.shadowBlur = state.latched ? 14 : 6;
      strokePolyline(ctx, points);

      if (state.latched) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#fff5cf';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([14, 22]);
        ctx.lineDashOffset = -time * 95;
        strokePolyline(ctx, points);
        ctx.setLineDash([]);
      }
    }

    // Small brass node rivets at trace elbows
    for (let i = 1; i < points.length - 1; i++) {
      ctx.fillStyle = state.latched ? '#ffe082' : '#9aa19c';
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function strokePolyline(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  /* =====================================================================
   * 4. STONE LANTERN (TŌRŌ) — Awakens when Circuit Latch closes
   * ===================================================================== */
  function drawStoneLantern(ctx, state, time) {
    const cx = C.LANTERN_POS.x;
    const baseY = 508;
    const glow = state.lanternGlow;

    ctx.save();
    // Base pedestal
    drawStoneBlock(ctx, cx - 50, baseY - 22, 100, 26, 6);

    // Column shaft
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

    // Middle platform (chūdai)
    drawStoneBlock(ctx, cx - 42, baseY - 140, 84, 20, 6);

    // Firebox window (hibukuro)
    const boxY = baseY - 196;
    const boxH = 56;
    ctx.fillStyle = '#5e5b52';
    ctx.beginPath();
    ctx.roundRect(cx - 32, boxY, 64, boxH, 4);
    ctx.fill();

    // Warm paper shōji glow inside lantern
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

    // Subtle wooden window lattice bars
    ctx.strokeStyle = glow > 0.2 ? 'rgba(92, 64, 34, 0.7)' : 'rgba(72, 70, 62, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, boxY + 8);
    ctx.lineTo(cx, boxY + boxH - 8);
    ctx.moveTo(cx - 22, boxY + boxH / 2);
    ctx.lineTo(cx + 22, boxY + boxH / 2);
    ctx.stroke();

    // Outer lantern halo when illuminated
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

    // Curved stone pagoda roof (kasa)
    ctx.fillStyle = '#a9a496';
    ctx.beginPath();
    ctx.moveTo(cx - 66, boxY + 4);
    ctx.quadraticCurveTo(cx - 32, boxY - 30, cx, boxY - 36);
    ctx.quadraticCurveTo(cx + 32, boxY - 30, cx + 66, boxY + 4);
    ctx.quadraticCurveTo(cx, boxY + 12, cx - 66, boxY + 4);
    ctx.closePath();
    ctx.fill();

    // Roof highlight
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 46, boxY - 6);
    ctx.quadraticCurveTo(cx, boxY - 32, cx + 46, boxY - 6);
    ctx.stroke();

    // Jewel finial (hōju)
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

    // Subtle lantern status moss
    drawMossPatch(ctx, cx - 32, boxY - 12, 18, 5);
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
    // Soft shadow under pot
    ctx.fillStyle = 'rgba(54, 42, 28, 0.25)';
    ctx.beginPath();
    ctx.ellipse(potX, 507, 128, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tree trunk & graceful boughs (drawn behind pot rim)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Primary winding trunk
    const trunkPts = [
      { x: 280, y: 448, w: 32 },
      { x: 256, y: 392, w: 26 },
      { x: 274, y: 332, w: 21 },
      { x: 236, y: 272, w: 16 },
      { x: 248 + sway * 0.6, y: 212, w: 11 },
    ];
    drawOrganicBranch(ctx, trunkPts, C.COLORS.trunkDark, C.COLORS.trunkMid);

    // Secondary rightward sculptural branch
    drawOrganicBranch(ctx, [
      { x: 270, y: 340, w: 16 },
      { x: 328, y: 318, w: 12 },
      { x: 376 + sway * 0.7, y: 292, w: 8 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    // Left sweeping branch
    drawOrganicBranch(ctx, [
      { x: 260, y: 368, w: 15 },
      { x: 196, y: 340, w: 11 },
      { x: 148 + sway * 0.75, y: 324, w: 7 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    // Subtle upper twig
    drawOrganicBranch(ctx, [
      { x: 242, y: 268, w: 10 },
      { x: 306 + sway * 0.8, y: 238, w: 6 },
    ], C.COLORS.trunkDark, C.COLORS.trunkMid);

    // Layered sunlit bonsai foliage clouds
    const pads = [
      { x: 156 + sway * 0.8, y: 304, rx: 56, ry: 24, n: 1 },
      { x: 242 + sway * 0.9, y: 186, rx: 68, ry: 28, n: 2 },
      { x: 324 + sway * 0.85, y: 222, rx: 52, ry: 22, n: 3 },
      { x: 382 + sway * 0.75, y: 278, rx: 58, ry: 24, n: 4 },
      { x: 215 + sway * 0.7, y: 264, rx: 46, ry: 20, n: 5 },
    ];
    for (let i = 0; i < pads.length; i++) {
      drawFoliageCloud(ctx, pads[i], lanternGlow);
    }

    // Tiny delicate blossom buds on the bonsai (glow softly when lantern awakens!)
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

    // Glazed moss mound sitting inside the pot
    ctx.fillStyle = C.COLORS.mossDark;
    ctx.beginPath();
    ctx.ellipse(potX, potTopY + 3, 118, 14, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.COLORS.mossBright;
    ctx.beginPath();
    ctx.ellipse(potX - 18, potTopY + 2, 76, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Small decorative feet of the bonsai pot
    ctx.fillStyle = C.COLORS.potDark;
    ctx.beginPath();
    ctx.roundRect(potX - 96, 492, 34, 14, 4);
    ctx.roundRect(potX + 62, 492, 34, 14, 4);
    ctx.fill();

    // Main sculpted celadon pot body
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

    // Ceramic glazed lip rim
    ctx.fillStyle = C.COLORS.potLight;
    ctx.beginPath();
    ctx.roundRect(potX - 134, potTopY - 8, 268, 14, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(potX - 118, potTopY - 5, 115, 3);

    // Subtle brass inlaid crest on pot front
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
    // Deep shadow underside
    ctx.fillStyle = C.COLORS.foliageDeep;
    for (let i = -3; i <= 3; i++) {
      const ox = i * pad.rx * 0.22;
      const oy = 6 + (pseudo(pad.n * 11 + i) - 0.5) * 4;
      ctx.beginPath();
      ctx.ellipse(pad.x + ox, pad.y + oy, pad.rx * 0.34, pad.ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mid canopy
    ctx.fillStyle = C.COLORS.foliageMid;
    for (let i = -3; i <= 3; i++) {
      const ox = i * pad.rx * 0.21;
      const oy = (pseudo(pad.n * 17 + i) - 0.5) * 5;
      ctx.beginPath();
      ctx.ellipse(pad.x + ox, pad.y + oy, pad.rx * 0.32, pad.ry * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sunlit crown highlights (slightly warmer gold when lantern lights!)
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
   * 6. CERAMIC THERMAL BRAZIER (Diegetic Heat Source!)
   * ===================================================================== */
  function drawThermalBrazier(ctx, heat, temp, time) {
    const bx = C.BRAZIER_POS.x;
    const by = C.BRAZIER_POS.y;
    const isOver = temp > C.T_HIGH;

    ctx.save();
    // Radiant heat cone rising onto the strip bottom brass layer
    if (heat > 0.05) {
      const coneH = 75 + heat * 65;
      const glowG = ctx.createLinearGradient(bx, by - 12, bx + 40, by - coneH);
      const rCol = isOver ? '255, 108, 56' : '255, 184, 72';
      glowG.addColorStop(0, `rgba(${rCol}, ${0.28 * heat})`);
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

    // Ceramic dish base
    ctx.fillStyle = '#5c4b42';
    ctx.beginPath();
    ctx.ellipse(bx, by, 44, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing thermal coil ring inside dish
    const pulse = 0.85 + Math.sin(time * (4 + heat * 8)) * 0.15;
    const coilCol = heat < 0.08
      ? '#4a3f3a'
      : isOver
        ? lerpColor('#ff7b33', '#ff3d1f', 0.5 * pulse)
        : lerpColor('#7a4526', '#ffbc4a', heat * pulse);

    ctx.fillStyle = coilCol;
    if (heat > 0.15) {
      ctx.shadowColor = isOver ? '#ff4f24' : '#ffa738';
      ctx.shadowBlur = 10 + heat * 18;
    }
    ctx.beginPath();
    ctx.ellipse(bx, by - 4, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Brass rim & small vents
    ctx.strokeStyle = '#c8964e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(bx, by - 3, 42, 12, 0, 0, Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  /* =====================================================================
   * 7. THEORETICAL CURVATURE ARC GUIDE & TARGET WINDOW
   * ===================================================================== */
  function drawArcGuide(ctx, latch, state, zone, time) {
    ctx.save();

    // Subtle full swept trajectory curve (T_MIN -> T_MAX)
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

    // Highlighted AMBER THRESHOLD ARC SEGMENT (68°C -> 78°C)
    const activeWindow = zone === 'threshold' || state.latched;
    ctx.strokeStyle = activeWindow ? '#f2ab35' : 'rgba(218, 152, 52, 0.65)';
    ctx.lineWidth = activeWindow ? 12 : 9;
    ctx.lineCap = 'round';
    if (activeWindow) {
      ctx.shadowColor = '#ffc857';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    for (let t = C.T_LOW; t <= C.T_HIGH; t += 0.5) {
      const p = P.tipAtTemp(t);
      if (t === C.T_LOW) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Minimal crisp tick marks every 15°C along the arc
    const ticks = [20, 40, 60, 68, 73, 78, 95, 115];
    for (let i = 0; i < ticks.length; i++) {
      const t = ticks[i];
      const p = P.tipAtTemp(t);
      const isBand = t === C.T_LOW || t === C.T_HIGH || t === C.T_CENTER;
      const dx = p.x - C.STRIP_ANCHOR.x;
      const dy = p.y - C.STRIP_ANCHOR.y;
      const len = Math.hypot(dx, dy) || 1;
      const rx = dx / len;
      const ry = dy / len;

      ctx.strokeStyle = isBand ? 'rgba(186, 114, 24, 0.8)' : 'rgba(72, 92, 86, 0.35)';
      ctx.lineWidth = t === C.T_CENTER ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x + rx * 6, p.y + ry * 6);
      ctx.lineTo(p.x + rx * (isBand ? 18 : 12), p.y + ry * (isBand ? 18 : 12));
      ctx.stroke();

      if (t === 20 || t === 115) {
        ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(70, 82, 78, 0.72)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${t}°C`, p.x + rx * 24, p.y + ry * 24);
      }
    }

    // Dedicated clean target badge directly above the Circuit Latch housing
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8c5611';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TARGET 68–78°C', latch.center.x + 12, latch.center.y - 46);

    // Small temperature readout pill floating near the lower-left bend area for COOL/OVERBENT clarity
    if (!state.latched && zone === 'overbent') {
      const p = P.tipAtTemp(C.T_MAX - 8);
      const pulse = 0.7 + Math.sin(time * 7) * 0.25;
      ctx.fillStyle = `rgba(214, 72, 36, ${pulse})`;
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TOO HOT — COOL DOWN', p.x - 16, p.y - 26);
    }

    ctx.restore();
  }

  /* =====================================================================
   * 8. BRASS STRIP ANCHOR PEDESTAL (Mounted on edge of Bonsai stone)
   * ===================================================================== */
  function drawStripAnchorPedestal(ctx, heat) {
    const ax = C.STRIP_ANCHOR.x;
    const ay = C.STRIP_ANCHOR.y;

    ctx.save();
    // Base column
    ctx.fillStyle = '#3d4c4b';
    ctx.beginPath();
    ctx.roundRect(ax - 38, ay + 12, 48, 52, 6);
    ctx.fill();

    // Brass clamp block holding the root of the bimetallic strip
    const g = ctx.createLinearGradient(ax - 44, ay - 22, ax + 10, ay + 24);
    g.addColorStop(0, '#e3b56a');
    g.addColorStop(0.5, '#b8823c');
    g.addColorStop(1, '#7d5424');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(ax - 44, ay - 24, 54, 48, 8);
    ctx.fill();

    // Ceramic thermal insulator collar
    ctx.fillStyle = '#ece6d8';
    ctx.fillRect(ax - 46, ay + 18, 58, 7);

    // Clamp bolts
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

    // Subtle tiny embedded warmth LED
    ctx.fillStyle = heat > 0.08 ? lerpColor('#f2a944', '#ff542e', Math.max(0, heat - 0.55) * 2) : '#5b6966';
    ctx.beginPath();
    ctx.arc(ax - 17, ay + 40, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* =====================================================================
   * 9. HERO DUAL-LAYER BIMETALLIC THERMAL STRIP
   *    Bottom/Outer: Brass (high α, expands more -> glows warm)
   *    Top/Inner:    Invar Steel (low α, minimal expansion)
   * ===================================================================== */
  function drawBimetallicStrip(ctx, geo, heat, zone, state, time) {
    const pts = geo.points;
    const halfT = C.STRIP_THICKNESS * 0.5;
    const isOver = state.displayTemp > C.T_HIGH;
    const inThreshold = zone === 'threshold';

    ctx.save();

    // Soft cast ambient glow behind warm strip
    if (heat > 0.25 || state.latched) {
      ctx.strokeStyle = isOver
        ? `rgba(255, 102, 52, ${0.26 * heat})`
        : inThreshold || state.latched
          ? 'rgba(255, 212, 104, 0.34)'
          : `rgba(255, 188, 88, ${0.22 * heat})`;
      ctx.lineWidth = C.STRIP_THICKNESS + 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }

    // 1. Soft drop shadow underneath strip for tactile terrace depth
    ctx.strokeStyle = 'rgba(42, 34, 24, 0.16)';
    ctx.lineWidth = C.STRIP_THICKNESS + 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 10);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 10);
    ctx.stroke();

    // 2. BOTTOM / OUTER LAYER — High-expansion BRASS / COPPER
    const brassColor = isOver
      ? lerpColor(C.COLORS.brassWarm, '#ff5b2e', Math.min(1, (state.displayTemp - C.T_HIGH) / 32))
      : lerpColor(C.COLORS.brassCold, C.COLORS.brassWarm, heat);

    ctx.fillStyle = brassColor;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x + p.nx * halfT, p.y + p.ny * halfT);
    }
    ctx.closePath();
    ctx.fill();

    // Brass specular edge along outer face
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

    // 3. TOP / INNER LAYER — Low-expansion INVAR STEEL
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
      const p = pts[i];
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fill();

    // Invar cool sheen highlight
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

    // 4. Micro bond seam line & rivets showing the two fused metals
    ctx.strokeStyle = 'rgba(42, 34, 28, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    for (let i = 4; i < pts.length - 2; i += 6) {
      const p = pts[i];
      ctx.fillStyle = '#3b332c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crisp beveled Copper Electrical Contact Tip
    const tip = geo.tip;
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(tip.angle);

    // Subtle tip grab ring when hovered or dragging
    if (state.draggingStrip || state.hoveringStrip) {
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = state.latched ? '#ffe07d' : inThreshold ? '#ffd460' : '#d97642';
    ctx.strokeStyle = '#5e3418';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -halfT - 2, 17, C.STRIP_THICKNESS + 4, 6);
    ctx.fill();
    ctx.stroke();

    // Inner bright contact dot
    ctx.fillStyle = state.latched || inThreshold ? '#fff9d6' : '#f2bd88';
    ctx.beginPath();
    ctx.arc(2, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  /* =====================================================================
   * 10. CIRCUIT LATCH TOWER (Pedestal behind + Spring Jaws in front)
   * ===================================================================== */
  function drawCircuitLatchPedestal(ctx, latch, state, zone, time) {
    const cx = latch.center.x + 12;
    const cy = latch.center.y;
    const active = state.latched || zone === 'threshold';

    ctx.save();
    // Standing stone & dark bronze pillar rising from the terrace to exact latch height
    ctx.fillStyle = '#3b4948';
    ctx.beginPath();
    ctx.roundRect(cx - 10, cy + 16, 20, 502 - (cy + 16), 4);
    ctx.fill();

    // Ceramic insulator rings along pillar
    for (let ry = cy + 48; ry < 480; ry += 56) {
      ctx.fillStyle = '#dfd9cb';
      ctx.beginPath();
      ctx.roundRect(cx - 16, ry, 32, 9, 4);
      ctx.fill();
      ctx.fillStyle = '#b9b2a1';
      ctx.fillRect(cx - 15, ry + 6, 30, 3);
    }

    // Small pedestal foot anchoring to stone terrace
    drawStoneBlock(ctx, cx - 28, 488, 56, 22, 6);

    // Backplate housing of the Circuit Latch cradle
    ctx.fillStyle = C.COLORS.latchBody;
    ctx.strokeStyle = active ? C.COLORS.latchGlow : '#6e807d';
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 22, cy - 30, 44, 60, 12);
    ctx.fill();
    ctx.stroke();

    // Radial hold-to-snap progress ring right around the Latch!
    if (!state.latched && state.latchHoldProgress > 0.01) {
      const r = 34;
      ctx.strokeStyle = 'rgba(255, 212, 102, 0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(latch.center.x, latch.center.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffd866';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        latch.center.x,
        latch.center.y,
        r,
        -Math.PI / 2,
        -Math.PI / 2 + state.latchHoldProgress * Math.PI * 2
      );
      ctx.stroke();
    }

    // Subtle inviting pulse ring when strip enters the sweet spot
    if (!state.latched && zone === 'threshold') {
      const pr = 30 + ((time * 28) % 20);
      const pa = Math.max(0, 1 - (pr - 30) / 20) * 0.65;
      ctx.strokeStyle = `rgba(255, 222, 112, ${pa})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(latch.center.x, latch.center.y, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCircuitLatchJaws(ctx, latch, state, zone, time) {
    const lx = latch.center.x;
    const ly = latch.center.y;
    // Jaws smoothly close tightly around the copper strip tip once latched!
    const snap = state.latchAnim; // 0 = open, 1 = locked shut
    const jawSpread = lerp(19, 9.5, snap);
    const active = state.latched || zone === 'threshold';

    ctx.save();
    ctx.translate(lx, ly);

    // Glow core when closed or ready
    if (active) {
      const r = state.latched ? 28 : 18 + Math.sin(time * 8) * 3;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      g.addColorStop(0, state.latched ? 'rgba(255, 245, 194, 0.92)' : 'rgba(255, 214, 102, 0.55)');
      g.addColorStop(1, 'rgba(255, 214, 102, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper & lower sculpted brass spring-jaw arms
    ctx.strokeStyle = '#4e351a';
    ctx.fillStyle = state.latched ? '#f5cb66' : C.COLORS.latchBrass;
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

    // Vertical latch bridge pin that drops closed on snap
    ctx.fillStyle = state.latched ? '#ffe484' : '#73827e';
    ctx.beginPath();
    ctx.arc(17, 0, state.latched ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill();

    // Crisp label badge floating cleanly beside the latch
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const labelText = state.latched
      ? 'LATCH LOCKED'
      : zone === 'threshold'
        ? 'HOLD / SPACE'
        : 'CIRCUIT LATCH';
    ctx.fillStyle = state.latched
      ? '#945b09'
      : zone === 'threshold'
        ? '#9c5d00'
        : 'rgba(56, 70, 68, 0.78)';
    ctx.fillText(labelText, 40, -14);

    ctx.restore();
  }

  /* =====================================================================
   * 11. PARTICLES: HEAT WISPS, SPARKS, CELEBRATION BURSTS, PETALS
   * ===================================================================== */
  function drawHeatWisps(ctx, wisps) {
    ctx.save();
    for (let i = 0; i < wisps.length; i++) {
      const w = wisps[i];
      const u = w.life / w.maxLife;
      const alpha = Math.sin(u * Math.PI) * 0.22;
      ctx.fillStyle = w.hot
        ? `rgba(255, 118, 64, ${alpha})`
        : `rgba(255, 206, 128, ${alpha})`;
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

  /* =====================================================================
   * 12. OPTIONAL SCIENTIFIC CUTAWAY OVERLAY (Shows real ΔL/L expansion!)
   * ===================================================================== */
  function drawScienceOverlay(ctx, geo, state, latch) {
    const mid = geo.points[Math.floor(geo.points.length * 0.52)];
    const strain = P.strainInfo(state.displayTemp);

    ctx.save();
    // Invar (top) callout
    const ix = mid.x - mid.nx * 14;
    const iy = mid.y - mid.ny * 14;
    drawCalloutTag(ctx, ix, iy, ix - 46, iy - 52, `INVAR  +${strain.invarPct.toFixed(3)}%`, '#425969');

    // Brass (bottom) callout
    const bx = mid.x + mid.nx * 14;
    const by = mid.y + mid.ny * 14;
    drawCalloutTag(ctx, bx, by, bx + 42, by + 54, `BRASS  +${strain.brassPct.toFixed(3)}%`, '#9c5a14');

    // Differential strain badge
    ctx.fillStyle = 'rgba(252, 248, 240, 0.9)';
    ctx.strokeStyle = 'rgba(138, 108, 66, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(latch.center.x + 115, 198, 168, 52, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5c4d3c';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DIFFERENTIAL STRAIN', latch.center.x + 128, 217);
    ctx.fillStyle = '#8f5212';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Δα·ΔT = +${strain.diffPct.toFixed(3)}%`, latch.center.x + 128, 236);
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

  /* =====================================================================
   * 13. IN-WORLD GENTLE DRAG CUE (Disappears once player interacts)
   * ===================================================================== */
  function drawInWorldCue(ctx, tip, latchCenter, time) {
    const bob = Math.sin(time * 3.2) * 8;
    const mx = (tip.x + latchCenter.x) * 0.5 + 16;
    const my = tip.y - 36 + bob;

    ctx.save();
    ctx.strokeStyle = 'rgba(130, 86, 28, 0.55)';
    ctx.fillStyle = 'rgba(255, 248, 228, 0.9)';
    ctx.lineWidth = 2;

    // Gentle upward curved arrow hinting "bend upward toward latch"
    ctx.beginPath();
    ctx.moveTo(tip.x + 28, tip.y - 10);
    ctx.quadraticCurveTo(mx + 22, my + 24, latchCenter.x - 10, latchCenter.y + 34);
    ctx.stroke();

    // Small arrowhead
    ctx.beginPath();
    ctx.moveTo(latchCenter.x - 10, latchCenter.y + 34);
    ctx.lineTo(latchCenter.x - 20, latchCenter.y + 38);
    ctx.lineTo(latchCenter.x - 12, latchCenter.y + 46);
    ctx.closePath();
    ctx.fillStyle = 'rgba(130, 86, 28, 0.65)';
    ctx.fill();

    // Pill label positioned cleanly inside open air just below-left of the resting strip tip
    ctx.fillStyle = 'rgba(255, 249, 234, 0.92)';
    ctx.strokeStyle = 'rgba(176, 122, 44, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(tip.x - 196, tip.y - 54 + bob * 0.35, 166, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6f4818';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Hold W / ↑ or Drag Tip ↑', tip.x - 113, tip.y - 40 + bob * 0.35);
    ctx.restore();
  }

  BG.Renderer = { render };
})(window.BonsaiGame);
