export const HZ = 60;
export const FRAME_MS = 1000 / HZ;
export const ARENA = Object.freeze({ width: 960, height: 540, floor: 456, left: 44, right: 916 });
export const POINT = 600;
export const STAGES = ['Dojo Courtyard', 'Sunset Rooftop', 'Ice Cavern'];

export const ROSTER = {
  KAI:    { hp: 500, speed: 4.0, power: 1.00, colors: ['#2a426f', '#4fcaff', '#e4fbff'], style: 'Balanced • Storm fist' },
  PYRO:   { hp: 530, speed: 3.6, power: 1.12, colors: ['#6e2d44', '#ff7352', '#ffe4a4'], style: 'Power • Flame strike' },
  GLACIA: { hp: 500, speed: 3.8, power: 0.98, colors: ['#303c79', '#84a7ff', '#ecfcff'], style: 'Control • Chilling specials' },
  KAZE:   { hp: 470, speed: 4.5, power: 0.94, colors: ['#23504f', '#70eeae', '#e6ffd1'], style: 'Speed • Wind blade' },
};

// The box gives near/far horizontal reach and top/bottom relative to the feet.
export const MOVES = {
  jab:     { startup: 4, active: 3, recovery: 10, damage: 26, guard: 13, stun: 15, stop: 4, push: 2, box: [12, 64, -81, -51], next: 'cross' },
  cross:   { startup: 5, active: 3, recovery: 12, damage: 34, guard: 17, stun: 18, stop: 5, push: 3, box: [10, 75, -78, -48], next: 'heavy' },
  heavy:   { startup: 8, active: 4, recovery: 20, damage: 55, guard: 25, stun: 22, stop: 8, push: 7, box: [10, 87, -81, -43], launch: 8 },
  sweep:   { startup: 8, active: 5, recovery: 19, damage: 39, guard: 19, stun: 17, stop: 5, push: 4, box: [8, 85, -31, -5], launch: 4 },
  kick:    { startup: 6, active: 9, recovery: 13, damage: 40, guard: 18, stun: 16, stop: 5, push: 4, box: [10, 73, -57, -9] },
  dash:    { startup: 6, active: 5, recovery: 17, damage: 44, guard: 22, stun: 20, stop: 6, push: 5, box: [8, 84, -77, -35], drift: 6 },
  neutral: { startup: 5, active: 6, recovery: 20, damage: 57, guard: 29, stun: 22, stop: 8, push: 5, box: [6, 115, -86, -29], cost: 25 },
  forward: { startup: 7, active: 6, recovery: 23, damage: 68, guard: 36, stun: 25, stop: 9, push: 8, box: [6, 111, -78, -22], cost: 35, drift: 8, launch: 8 },
  rising:  { startup: 4, active: 8, recovery: 24, damage: 58, guard: 31, stun: 24, stop: 8, push: 5, box: [-8, 71, -134, -32], cost: 30, launch: 11 },
};
