export const KEYMAPS = [
  { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right', KeyF: 'attack', KeyG: 'guard', KeyH: 'special' },
  { ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right', KeyI: 'attack', Numpad1: 'attack',
    KeyO: 'guard', Numpad2: 'guard', KeyP: 'special', Numpad3: 'special' },
];

export function createInput() {
  const keys = new Map();
  const tapTimes = new Map();
  const edges = [];
  return {
    press(code, action, time) {
      if (keys.has(code)) return;
      const held = [...keys.values()];
      keys.set(code, action);
      if (held.includes(action)) return;
      if (action === 'left' || action === 'right') {
        if (time - (tapTimes.get(code) ?? -Infinity) <= 220) {
          edges.push({ action: 'dash', direction: action === 'left' ? -1 : 1 });
          tapTimes.delete(code);
        } else {
          tapTimes.set(code, time);
        }
      } else if (action !== 'down' && action !== 'guard') {
        edges.push({
          action, up: action === 'up' || held.includes('up'),
          direction: Number(held.includes('right')) - Number(held.includes('left')),
        });
      }
    },
    release(code) {
      keys.delete(code);
    },
    sample() {
      const held = new Set(keys.values());
      return {
        direction: Number(held.has('right')) - Number(held.has('left')),
        down: held.has('down'), guard: held.has('guard'), edges: edges.splice(0),
      };
    },
    clear() {
      keys.clear();
      tapTimes.clear();
      edges.length = 0;
    },
  };
}

export function bufferInput(fighter, input, tick) {
  for (const edge of input.edges ?? []) {
    fighter.buffer.set(edge.action, { ...edge, expires: tick + 6 });
  }
}

export function readAction(fighter, action, tick) {
  const edge = fighter.buffer.get(action);
  if (edge && tick < edge.expires) return edge;
  fighter.buffer.delete(action);
  return undefined;
}
