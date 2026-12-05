import { ARENA, HZ, POINT, ROSTER } from './data.js';

const HALF_WIDTH = 21;
const HEIGHT = 96;

export function createFighter(id, name) {
  const stats = ROSTER[name];
  return {
    id, name, stats, x: id === 0 ? 318 : 642, y: ARENA.floor,
    vx: 0, vy: 0, airSpeed: 0, facing: id === 0 ? 1 : -1, grounded: true,
    state: 'neutral', frames: 0, move: null, sprint: false, crouch: false,
    block: false, cooldown: 0, grace: 0, chill: 0, buffer: new Map(),
    maxHP: stats.hp * POINT, hp: stats.hp * POINT, recoverable: 0, healDelay: 0,
    mp: 0, guard: 100 * POINT,
  };
}

export function faceOpponent(fighter, opponent) {
  if (fighter.grounded && fighter.state === 'neutral' && !fighter.block && fighter.x !== opponent.x) {
    fighter.facing = Math.sign(opponent.x - fighter.x);
  }
}

export function setState(fighter, state, frames = 0) {
  fighter.state = state;
  fighter.frames = frames;
  fighter.move = null;
  fighter.block = false;
  fighter.crouch = false;
  fighter.sprint = false;
}

export function jump(fighter, velocity, airSpeed) {
  fighter.grounded = false;
  fighter.vy = -velocity;
  fighter.airSpeed = airSpeed;
}

export function replenish(fighter) {
  fighter.mp = Math.min(100 * POINT, fighter.mp + 8 * POINT / HZ);
  if (fighter.state !== 'blockstun' && fighter.state !== 'guardBreak' && !fighter.block) {
    fighter.guard = Math.min(100 * POINT, fighter.guard + 22 * POINT / HZ);
  }

  if (['hitstun', 'launched', 'lying', 'getup'].includes(fighter.state)) return;
  if (fighter.healDelay > 0) {
    fighter.healDelay--;
    if (fighter.healDelay > 0) return;
  }
  const heal = Math.min(fighter.recoverable, 6 * POINT / HZ);
  fighter.recoverable -= heal;
  fighter.hp += heal;
}

export function advanceFighter(fighter, input) {
  const speed = fighter.stats.speed * (fighter.chill ? 0.75 : 1);
  // Keep the takeoff momentum and add up to 35% of base speed as steering.
  if (fighter.state === 'neutral') {
    if (fighter.grounded) {
      fighter.vx = fighter.block || fighter.crouch ? 0 : input.direction * speed * (fighter.sprint ? 1.75 : 1);
    } else {
      fighter.vx = fighter.airSpeed * (fighter.chill ? 0.75 : 1) + input.direction * speed * 0.35;
    }
  } else if (fighter.state === 'attack' && !fighter.grounded) {
    fighter.vx = fighter.airSpeed * (fighter.chill ? 0.75 : 1) + input.direction * speed * 0.35;
  } else if (fighter.state === 'hitstun' || fighter.state === 'launched') {
    fighter.vx *= fighter.grounded ? 0.73 : 0.98;
  }

  fighter.x = clampFighterX(fighter.x + fighter.vx);
  if (fighter.grounded) return;
  fighter.y += fighter.vy;
  fighter.vy += 0.66;
  if (fighter.y < ARENA.floor - 1e-8) return;

  fighter.y = ARENA.floor;
  fighter.vy = 0;
  fighter.grounded = true;
  if (fighter.state === 'attack') fighter.vx = 0;
  if (fighter.state === 'launched') {
    setState(fighter, 'lying', 24);
    fighter.vx = 0;
  }
}

function clampFighterX(position) {
  return Math.max(ARENA.left + HALF_WIDTH, Math.min(ARENA.right - HALF_WIDTH, position));
}

export function separateFighters(first, second) {
  if (Math.abs(first.y - second.y) >= 78) return;
  if (first.state === 'lying' || second.state === 'lying') return;
  const [left, right] = first.x <= second.x ? [first, second] : [second, first];
  const overlap = 2 * HALF_WIDTH - (right.x - left.x);
  if (overlap <= 0) return;
  left.x = clampFighterX(left.x - overlap / 2);
  right.x = clampFighterX(Math.max(right.x + overlap / 2, left.x + 2 * HALF_WIDTH));
  left.x = clampFighterX(right.x - 2 * HALF_WIDTH);
}

export function hurtbox(fighter) {
  if (fighter.grace || ['launched', 'lying', 'getup'].includes(fighter.state)) return null;
  const height = fighter.crouch ? Math.round(HEIGHT * 0.62) : HEIGHT;
  return { x: fighter.x - HALF_WIDTH, y: fighter.y - height, w: HALF_WIDTH * 2, h: height };
}
