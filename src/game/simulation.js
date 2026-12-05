import { FRAME_MS, MOVES } from './data.js';
import { advanceMove, collectHit, resolveHit, startMove, trySpecial } from './combat.js';
import { advanceFighter, faceOpponent, jump, replenish, separateFighters, setState } from './fighter.js';
import { bufferInput, readAction } from './input.js';
import { scoreFrame } from './match.js';

const EMPTY = Object.freeze({ direction: 0, down: false, guard: false });

function advanceTimers(fighter) {
  fighter.chill = Math.max(0, fighter.chill - 1);
  fighter.grace = Math.max(0, fighter.grace - 1);
  fighter.cooldown = Math.max(0, fighter.cooldown - 1);
  if (!fighter.frames || --fighter.frames) return;
  switch (fighter.state) {
    case 'lying':
      setState(fighter, 'getup', 14);
      break;
    case 'getup':
      fighter.grace = 6;
      setState(fighter, 'neutral');
      break;
    case 'backstep':
      fighter.cooldown = 8;
      setState(fighter, 'neutral');
      break;
    case 'hitstun':
    case 'blockstun':
    case 'guardBreak':
      setState(fighter, 'neutral');
      break;
  }
}

function chooseActions(fighter, input, tick, events) {
  if (fighter.move) {
    advanceMove(fighter, tick);
    if (fighter.state !== 'neutral') return;
  }
  if (fighter.state !== 'neutral') return;

  const { direction, down, guard } = input;
  fighter.block = fighter.grounded && guard && fighter.guard > 0;
  fighter.crouch = fighter.grounded && down;

  if (!fighter.grounded || direction !== fighter.facing || fighter.block || down) fighter.sprint = false;
  if (fighter.block) return;
  if (trySpecial(fighter, tick)) return;

  const dash = readAction(fighter, 'dash', tick);
  if (dash && fighter.grounded && !down) {
    fighter.buffer.delete('dash');
    if (dash.direction === fighter.facing) {
      fighter.sprint = direction === fighter.facing;
    } else if (!fighter.cooldown) {
      setState(fighter, 'backstep', 14);
      fighter.vx = dash.direction * fighter.stats.speed * (fighter.chill ? 0.75 : 1) * 1.55;
      jump(fighter, 4.29, 0);
      events.push({ type: 'jump' });
      return;
    }
  }

  if (fighter.grounded && readAction(fighter, 'up', tick)) {
    fighter.buffer.delete('up');
    jump(fighter, fighter.sprint ? 13.6 : 12.2, fighter.sprint ? direction * fighter.stats.speed * 1.75 : 0);
    fighter.crouch = false;
    events.push({ type: 'jump' });
  }
  if (readAction(fighter, 'attack', tick)) {
    fighter.buffer.delete('attack');
    startMove(fighter, !fighter.grounded ? 'kick' : down ? 'sweep' : fighter.sprint ? 'dash' : 'jab');
  }
}

export function step(game, commands = []) {
  game.events = [];
  if (game.paused || game.phase !== 'fight') return game.events;

  const inputs = game.fighters.map((fighter, index) => {
    const input = commands[index] ?? EMPTY;
    bufferInput(fighter, input, game.tick);
    return input;
  });
  if (game.hitstop > 0) {
    game.hitstop--;
    return game.events;
  }

  const [first, second] = game.fighters;
  game.fighters.forEach(advanceTimers);
  faceOpponent(first, second);
  faceOpponent(second, first);
  game.fighters.forEach((fighter, index) => {
    chooseActions(fighter, inputs[index], game.tick, game.events);
    replenish(fighter);
    advanceFighter(fighter, inputs[index]);
  });
  separateFighters(first, second);

  const hits = [collectHit(first, second), collectHit(second, first)].filter(Boolean);
  for (const hit of hits) {
    const event = resolveHit(hit);
    game.events.push(event);
    game.hitstop = Math.max(game.hitstop, event.stop);
  }
  for (const { attacker, move } of hits) {
    if (attacker.move === move && move.confirmed && MOVES[move.name].next) trySpecial(attacker, game.tick);
  }

  game.remaining--;
  game.tick++;
  scoreFrame(game);
  return game.events;
}

export function createFixedLoop(update) {
  let previous;
  let accumulated = 0;
  return (now) => {
    if (previous !== undefined) accumulated += Math.min(250, Math.max(0, now - previous));
    previous = now;
    while (accumulated + 1e-8 >= FRAME_MS) {
      accumulated -= FRAME_MS;
      update();
    }
  };
}
