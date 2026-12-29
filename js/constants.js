/**
 * Bonsai Bimetallic — Constants, Thermal Configuration & Phase Definitions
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

  // Legacy aliases (used by Phase 1 helpers)
  T_LOW: 68,
  T_CENTER: 73,
  T_HIGH: 78,
  T_NEAR_LOW: 58,
  T_NEAR_HIGH: 88,

  // Time (seconds) the tip must dwell inside threshold to auto-latch
  LATCH_HOLD_DURATION: 0.9,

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

  // Total angular bend at 73°C is 1.10 rad upward (negative in canvas y-down)
  CURVATURE_GAIN: 1.10 / (290 * (73 - 20)),

  // Lantern positions
  LANTERN_POS: { x: 985, y: 318 },       // Main tall tōrō lantern
  SIDE_LANTERN_POS: { x: 878, y: 416 },  // Secondary small lantern for Phase 2 target ①

  // Ceramic thermal emitter / brazier beneath the strip base
  BRAZIER_POS: { x: 525, y: 506 },

  // Phase Definitions
  PHASES: {
    1: {
      id: 1,
      code: 'PHASE 1',
      name: 'First Bend',
      place: 'Bonsai Terrace',
      description: 'Warm the strip across the terrace and settle inside the amber threshold to lock the circuit latch.',
      pills: ['1 Thermal Strip', '1 Circuit Latch', 'No Moving Obstacles'],
      holdDuration: 0.95,
      targets: [
        {
          id: 'latch-1',
          num: '1',
          label: 'Circuit Latch',
          low: 68,
          center: 73,
          high: 78,
          nearLow: 58,
          nearHigh: 88,
          requiresIndex: null,
          lantern: 'main',
          labelOffset: { x: 42, y: -14, align: 'left' },
          bannerOffset: { x: 12, y: -46 },
          bannerText: 'TARGET 68–78°C',
        },
      ],
      barriers: [],
      showSideLantern: false,
      lanternMainPos: { x: 985, y: 318 },
      completeTitle: 'The Lantern Awakens',
      lessonNote: 'Because <strong>brass</strong> expands faster than <strong>invar</strong> when warmed, the strip curls cleanly upward — turning heat into motion and motion into light.',
    },
    2: {
      id: 2,
      code: 'PHASE 2',
      name: 'Dual Circuit',
      place: 'Bonsai Terrace',
      description: 'Activate two circuit latches in sequence. The first activation dissolves the amber gate guarding the upper latch.',
      pills: ['2 Circuit Targets', '2 Activations', 'Amber Barriers', 'Sequential ① → ②'],
      holdDuration: 0.85,
      targets: [
        {
          id: 'latch-1',
          num: '①',
          label: 'Latch I',
          low: 44,
          center: 49,
          high: 54,
          nearLow: 36,
          nearHigh: 61,
          requiresIndex: null,
          unlocksBarrierId: 'gate-1',
          lantern: 'side',
          labelOffset: { x: 38, y: 0, align: 'left' },
          bannerOffset: { x: 24, y: -38 },
          bannerText: '① 44–54°C',
        },
        {
          id: 'latch-2',
          num: '②',
          label: 'Latch II',
          low: 86,
          center: 91,
          high: 96,
          nearLow: 76,
          nearHigh: 103,
          requiresIndex: 0,
          lantern: 'main',
          labelOffset: { x: 36, y: -2, align: 'left' },
          bannerOffset: { x: 14, y: -42 },
          bannerText: '② 86–96°C',
        },
      ],
      barriers: [
        {
          id: 'gate-1',
          kind: 'interlock',
          temp: 70,         // Physical position along the bend arc
          stopTemp: 66.5,   // Strip tip stops cleanly at the amber gate face
          unlockedBy: 0,    // Opens when Target ① is activated
          label: '① FIRST',
          hint: 'Activate ① first!',
        },
        {
          id: 'upper-guard',
          kind: 'guard',
          temp: 108,        // Upper terrace amber safety bumper past Latch ②
          stopTemp: 104.5,
          unlockedBy: null, // Always remains as a clean amber boundary
          label: 'MAX',
          hint: 'Max barrier — cool to ②',
        },
      ],
      showSideLantern: true,
      lanternMainPos: { x: 1018, y: 318 },
      completeTitle: 'Twin Circuits Aligned',
      lessonNote: 'By staging heat in sequence — activating <strong>Latch ①</strong> to clear the <strong>amber interlock barrier</strong>, then climbing further to <strong>Latch ②</strong> — one thermal strip can orchestrate multiple circuits.',
    },
  },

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
    amberCore: '#ffb84d',
    amberEdge: '#d97d16',
    amberDeep: '#9e4f0a',
  },
};
