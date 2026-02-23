export interface Point {
  x: number;
  y: number;
}

export interface Entity extends Point {
  id: string;
}

export interface Rocket extends Entity {
  targetX: number;
  speed: number;
  angle: number;
  acceleration: number;
  wobble: number;
  wobbleSpeed: number;
  time: number;
}

export interface Missile extends Entity {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number; // 0 to 1
  speed: number;
}

export interface Explosion extends Entity {
  radius: number;
  maxRadius: number;
  growing: boolean;
  done: boolean;
  color: string;
}

export interface Particle extends Entity {
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Battery {
  id: number;
  x: number;
  y: number;
  ammo: number;
  maxAmmo: number;
  destroyed: boolean;
}

export interface City {
  id: number;
  x: number;
  y: number;
  destroyed: boolean;
}

export type GameStatus = 'START' | 'PLAYING' | 'ROUND_OVER' | 'WON' | 'LOST';

export interface GameState {
  score: number;
  status: GameStatus;
  round: number;
  combo: number;
  lastHitTime: number;
}
