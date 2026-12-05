import { POINT } from './data.js';

const DIFFICULTY = {
  Easy: { reaction: 18, guard: 0.16, special: 0.16, combos: 0.18, idle: 0.18, reach: 69 },
  Normal: { reaction: 10, guard: 0.52, special: 0.48, combos: 0.64, idle: 0.07, reach: 74 },
  Hard: { reaction: 5, guard: 0.82, special: 0.78, combos: 0.9, idle: 0.02, reach: 81 },
};

export function createAI(difficulty, seed = 30173) {
  const profile = DIFFICULTY[difficulty];
  let until = 0;
  let posture = { direction: 0, guard: false, down: false };
  const chance = (threshold) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000 < threshold;
  };

  return (game) => {
    const edges = [];
    if (game.hitstop || game.tick < until) return { ...posture, edges };
    until = game.tick + profile.reaction;
    const [opponent, self] = game.fighters;
    const delta = opponent.x - self.x;
    const direction = Math.sign(delta);
    const distance = Math.abs(delta);
    posture = { direction: 0, down: false, guard: false };
    const command = (action, up = false) => edges.push({ action, up, direction });

    if (self.move?.confirmed && ['jab', 'cross'].includes(self.move.name)) {
      if (self.mp >= 35 * POINT && chance(profile.special)) command('special');
      else if (chance(profile.combos)) command('attack');
    } else if (self.state === 'neutral' && !chance(profile.idle)) {
      if (opponent.move && distance < 108 && direction === self.facing && chance(profile.guard)) {
        posture.guard = true;
      } else if (!self.grounded) {
        posture.direction = direction;
        if (distance < 75) command('attack');
      } else if (distance > 185 && chance(0.17)) {
        posture.direction = direction;
        command('dash');
        if (chance(0.27)) command('up');
      } else if (opponent.y < self.y - 45 && distance < 76 && self.mp >= 30 * POINT && chance(profile.special)) {
        command('special', true);
      } else if (distance < 98 && self.mp >= 35 * POINT && chance(profile.special)) {
        command('special');
      } else if (distance < profile.reach) {
        posture.down = chance(0.22);
        command('attack');
      } else {
        posture.direction = direction;
      }
    }
    return { ...posture, edges };
  };
}
