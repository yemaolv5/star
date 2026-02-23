export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 600;

export const ROCKET_SPEED_BASE = 0.7;
export const MISSILE_SPEED = 4;
export const EXPLOSION_MAX_RADIUS = 35;
export const EXPLOSION_GROWTH_RATE = 1.5;

export const BATTERY_CONFIGS = [
  { id: 0, x: 50, ammo: 20 },
  { id: 1, x: 400, ammo: 40 },
  { id: 2, x: 750, ammo: 20 },
];

export const CITY_COUNT = 6;
export const SCORE_PER_ROCKET = 20;
export const WIN_SCORE = 1000;

export const COLORS = {
  BACKGROUND: '#0a0a0a',
  ROCKET: '#ff4444',
  MISSILE: '#44aaff',
  EXPLOSION: 'rgba(255, 200, 50, 0.7)',
  BATTERY: '#888888',
  CITY: '#44ffaa',
  TEXT: '#ffffff',
};
