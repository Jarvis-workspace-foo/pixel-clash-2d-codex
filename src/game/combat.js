import { MOVES, POINT } from './data.js';
import { hurtbox, jump, setState } from './fighter.js';
import { readAction } from './input.js';

export function startMove(fighter, name) {
  const move = MOVES[name];
  const cost = (move.cost ?? 0) * POINT;
  if (fighter.mp < cost) return false;
  fighter.mp -= cost;
  setState(fighter, 'attack');
  fighter.crouch = name === 'sweep';
  fighter.move = { name, age: 0, connected: false, confirmed: false };
  fighter.vx = (move.drift ?? 0) * fighter.facing * (fighter.chill ? 0.75 : 1);
  if (name === 'rising' && fighter.grounded) jump(fighter, 5, 0);
  return true;
}

function specialFor(fighter, edge) {
  if (edge.up) return 'rising';
  return edge.direction === fighter.facing ? 'forward' : 'neutral';
}

export function trySpecial(fighter, tick) {
  const edge = readAction(fighter, 'special', tick);
  if (!edge || (!fighter.grounded && fighter.state === 'neutral')) return false;
  if (!startMove(fighter, specialFor(fighter, edge))) return false;
  fighter.buffer.delete('special');
  fighter.buffer.delete('up');
  return true;
}

export function advanceMove(fighter, tick) {
  const { name, age, confirmed } = fighter.move;
  const move = MOVES[name];
  const nextAge = age + 1;
  if (move.next && confirmed && trySpecial(fighter, tick)) return;
  if (move.next && (confirmed || nextAge >= move.startup + move.active + move.recovery - 4)
    && readAction(fighter, 'attack', tick)) {
    fighter.buffer.delete('attack');
    startMove(fighter, move.next);
    return;
  }

  if (nextAge >= move.startup + move.active + move.recovery) {
    setState(fighter, 'neutral');
  } else {
    fighter.move.age = nextAge;
    if (nextAge >= move.startup + move.active) fighter.vx = 0;
  }
}

export function hitbox(fighter) {
  if (!fighter.move || fighter.move.connected) return null;
  const { name, age } = fighter.move;
  const { startup, active, box } = MOVES[name];
  if (age < startup || age >= startup + active) return null;
  const [near, far, top, bottom] = box;
  return {
    x: fighter.x + (fighter.facing === 1 ? near : -far),
    y: fighter.y + top, w: far - near, h: bottom - top,
  };
}

export function collectHit(attacker, defender) {
  const strike = hitbox(attacker);
  const target = hurtbox(defender);
  if (!strike || !target
    || strike.x + strike.w <= target.x || target.x + target.w <= strike.x
    || strike.y + strike.h <= target.y || target.y + target.h <= strike.y) return null;

  const side = Math.sign(attacker.x - defender.x) || -attacker.facing;
  const blocked = defender.block && side === defender.facing;
  const x = (Math.max(strike.x, target.x) + Math.min(strike.x + strike.w, target.x + target.w)) / 2;
  const y = (Math.max(strike.y, target.y) + Math.min(strike.y + strike.h, target.y + target.h)) / 2;
  return { attacker, defender, move: attacker.move, blocked, side, x, y };
}

export function resolveHit(hit) {
  const { attacker, defender, move, blocked, side, x, y } = hit;
  const spec = MOVES[move.name];
  const damage = Math.round(spec.damage * attacker.stats.power) * POINT;
  move.connected = true;
  move.confirmed = !blocked;
  attacker.mp = Math.min(100 * POINT, attacker.mp + (blocked ? 0 : 5 * POINT));
  defender.mp = Math.min(100 * POINT, defender.mp + 3 * POINT);

  if (blocked) {
    defender.hp = Math.max(POINT, defender.hp - damage * 15 / 100);
    defender.guard = Math.max(0, defender.guard - spec.guard * POINT);
    const broken = defender.guard === 0;
    setState(defender, broken ? 'guardBreak' : 'blockstun', broken ? 45 : 9);
    defender.block = !broken;
    defender.vx = 0;
    return { type: broken ? 'break' : 'block', x, y, stop: spec.stop, color: '#a0e7ff' };
  }

  const dealt = Math.min(defender.hp, damage);
  defender.hp -= dealt;
  defender.recoverable += dealt * 35 / 100;
  defender.healDelay = 72;
  const requiredStun = defender.state === 'guardBreak' ? defender.frames : 0;
  setState(defender, spec.launch ? 'launched' : 'hitstun', Math.max(spec.stun, requiredStun));
  defender.vx = -side * spec.push;
  if (spec.launch) jump(defender, spec.launch, 0);
  if (spec.cost && attacker.name === 'GLACIA') defender.chill = 90;
  return { type: spec.stop >= 8 ? 'heavy' : 'hit', x, y, stop: spec.stop, color: attacker.stats.colors[2] };
}
