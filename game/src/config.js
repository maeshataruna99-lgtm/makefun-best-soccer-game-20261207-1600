// Core stadium geometry, match rules, physics tuning, and original club palettes.

export const VIEW = {
  width: 1280,
  height: 720,
};

export const STEP = 1 / 60;

export const PITCH = {
  left: 112,
  right: 1168,
  top: 114,
  bottom: 632,
  width: 1056,
  height: 518,
  centerX: 640,
  centerY: 373,
  centerCircleR: 78,
  penaltyDepth: 156,
  penaltyHalfH: 138,
  sixYardDepth: 56,
  sixYardHalfH: 78,
  penaltySpotDist: 108,
  cornerArcR: 18,
};

export const GOAL = {
  halfH: 68,
  top: 373 - 68,
  bottom: 373 + 68,
  depth: 36,
  crossbarZ: 40,
  postRadius: 4.5,
};

export const BALL_PHYSICS = {
  radius: 8.5,
  gravity: 960,
  groundDrag: 0.985,
  airDrag: 0.996,
  bounceRestitution: 0.56,
  postRestitution: 0.72,
  netDrag: 0.82,
  dribbleDist: 17,
  pickupDist: 20,
  pickupMaxZ: 24,
  maxSpeed: 880,
};

export const PLAYER_TUNING = {
  radius: 13,
  baseSpeed: 206,
  sprintMult: 1.42,
  dribbleMult: 0.90,
  tackleSpeed: 385,
  tackleDuration: 0.24,
  tackleCooldown: 0.65,
  staminaDrainPerSec: 34,
  staminaRegenPerSec: 21,
  pressDrainPerSec: 22,
  lowStaminaThreshold: 18,
  lowStaminaSpeedMult: 0.78,
  passMinSpeed: 390,
  passMaxSpeed: 590,
  lobSpeed: 420,
  lobZVel: 280,
  shotMinSpeed: 460,
  shotMaxSpeed: 820,
  shotMinZVel: 95,
  shotMaxZVel: 315,
  shotChargeMaxTime: 0.68,
};

export const MATCH_RULES = {
  defaultRealSeconds: 120,
  goalCelebrationSec: 2.35,
  kickoffFreezeSec: 0.85,
  setPieceDelaySec: 0.65,
  halfTimeBannerSec: 1.5,
};

export const CLUBS = {
  home: {
    id: 'solaris',
    name: 'Solaris FC',
    short: 'SOL',
    primary: '#e63946',
    secondary: '#ffd166',
    trim: '#ffffff',
    shorts: '#7f1d1d',
    gkPrimary: '#f59e0b',
    gkSecondary: '#1e293b',
  },
  away: {
    id: 'veridian',
    name: 'Veridian Athletic',
    short: 'VER',
    primary: '#1d8cf8',
    secondary: '#56cfe1',
    trim: '#ffffff',
    shorts: '#0f2942',
    gkPrimary: '#10b981',
    gkSecondary: '#0f172a',
  },
};

export const AD_BOARDS = [
  { text: 'FLOODLIGHT CUP', bg: '#132033', fg: '#ffd166' },
  { text: 'PITCHSIDE LIVE', bg: '#1b2d45', fg: '#56cfe1' },
  { text: 'SOLARIS ATHLETICS', bg: '#4a1420', fg: '#ffffff' },
  { text: 'VERIDIAN CITY', bg: '#0e3459', fg: '#ffffff' },
  { text: 'MATCHDAY 2026', bg: '#162438', fg: '#e2e8f0' },
];
