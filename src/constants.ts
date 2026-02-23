export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 600;

export const ROCKET_SPEED_BASE = 0.8;
export const MISSILE_SPEED = 6;
export const EXPLOSION_MAX_RADIUS = 45;
export const EXPLOSION_GROWTH_RATE = 2.0;

export const BATTERY_CONFIGS = [
  { id: 0, x: 60, ammo: 20 },
  { id: 1, x: 400, ammo: 40 },
  { id: 2, x: 740, ammo: 20 },
];

export const CITY_COUNT = 6;
export const SCORE_PER_ROCKET = 20;
export const WIN_SCORE = 1000;

export const COLORS = {
  BACKGROUND: '#020205',
  ROCKET: '#FF3131', // Neon Red
  MISSILE: '#00F3FF', // Neon Cyan
  EXPLOSION: 'rgba(255, 215, 0, 0.6)', // Neon Gold
  BATTERY: '#00F3FF',
  CITY: '#FFD700', // Gold
  TEXT: '#FFFFFF',
  GLOW: 'rgba(0, 243, 255, 0.5)',
};

export const PARTICLE_COUNT = 15;
export const COMBO_TIMEOUT = 2000; // 2 seconds to keep combo
