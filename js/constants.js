/**
 * Phase 1: First Bend — Constants & Thermal Configuration
 * All spatial coordinates live in a 1280x720 virtual terrace stage
 * that scales crisply to any viewport and devicePixelRatio.
 */
window.BonsaiGame = window.BonsaiGame || {};

window.BonsaiGame.CONSTANTS = {
  WORLD_W: 1280,
  WORLD_H: 720,

  // Thermal model (°C)
  T_AMBIENT: 20,
  T_MIN: 20,
  T_MAX: 115,
  TARGET_DEFAULT: 20,

  // Circuit latch target threshold window (°C)
  T_LOW: 68,
  T_CENTER: 73,
  T_HIGH: 78,

  // Near-threshold anticipation zone (soft spark / harmonic glow)
  T_NEAR_LOW: 58,
  T_NEAR_HIGH: 88,

  // Time (seconds) the tip must dwell inside threshold to auto-latch
  LATCH_HOLD_DURATION: 0.95,

  // Thermal dynamics
  HEAT_SLEW_RATE: 26,      // °C/s while holding Heat / Up
  HEAT_SLEW_FINE: 9,       // °C/s while holding Shift + Heat/Cool
  THERMAL_TAU: 0.42,       // First-order thermal lag time constant (s)
  SPRING_STIFFNESS: 120,   // Subtle mechanical flex oscillation stiffness
  SPRING_DAMPING: 14,      // Damping for crisp settling (slightly underdamped)

  // Real bimetallic strip parameters (Brass bottom/outer + Invar top/inner)
  ALPHA_BRASS: 19.0e-6,    // /°C (high expansion)
  ALPHA_INVAR: 1.2e-6,     // /°C (low expansion)
  STRIP_ANCHOR: { x: 490, y: 448 },
  STRIP_LENGTH: 290,       // px
  STRIP_THICKNESS: 16,     // Total thickness (8px brass + 8px invar)
  STRIP_SEGMENTS: 46,      // Smooth curve tessellation
  STRIP_BASE_ANGLE: 0.06,  // Slight relaxed downward tilt at 20°C (rad)

  // Total angular bend at T_CENTER (73°C) is 1.10 rad upward (negative in canvas y-down)
  CURVATURE_GAIN: 1.10 / (290 * (73 - 20)),

  // Stone lantern (tōrō) illuminated when the latch closes
  LANTERN_POS: { x: 985, y: 318 },

  // Ceramic thermal emitter / brazier beneath the strip base
  BRAZIER_POS: { x: 525, y: 506 },

  // Palette — Sunlit Morning Bonsai Terrace
  COLORS: {
    skyTop: '#bfd7d6',
    skyMid: '#e2ece5',
    skyHorizon: '#f8efe0',
    sunCore: '#fff6de',
    sunGlow: 'rgba(255, 224, 158, 0.45)',
    mountainFar: '#b8cac7',
    mountainMid: '#93afa8',
    mountainNear: '#6e8c81',
    woodLight: '#b99268',
    woodMid: '#9d744d',
    woodDark: '#725034',
    stoneTop: '#d7d1c3',
    stoneFront: '#a6a194',
    stoneShadow: '#736f65',
    mossBright: '#7c9f58',
    mossDark: '#4f6e38',
    potGlaze: '#5c817d',
    potLight: '#7fa49e',
    potDark: '#3f5c59',
    potRim: '#4a6b67',
    trunkDark: '#4a3525',
    trunkMid: '#684c36',
    trunkHighlight: '#8e6b4e',
    foliageDeep: '#335235',
    foliageMid: '#4c7645',
    foliageBright: '#719e5a',
    foliageTip: '#9bc273',
    brassCold: '#c78c42',
    brassWarm: '#e6a64e',
    brassHot: '#ff7d38',
    invarCold: '#6b7e8e',
    invarLight: '#9fb2c0',
    traceCold: '#6a7c77',
    traceActive: '#f5b84b',
    traceGlow: 'rgba(255, 200, 87, 0.65)',
    latchBody: '#3c4a49',
    latchBrass: '#d49a4a',
    latchCopper: '#d97642',
    latchGlow: '#ffd466',
    overheatGlow: '#ff6030',
  },
};
