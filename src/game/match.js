import { HZ, STAGES } from './data.js';
import { createFighter } from './fighter.js';

export function createMatch(options = {}) {
  const rules = {
    mode: 'local', difficulty: 'Normal', names: ['KAI', 'PYRO'], stage: STAGES[0], ...options,
  };
  return {
    rules, fighters: rules.names.map((name, id) => createFighter(id, name)),
    phase: 'fight', round: 1, wins: [0, 0], remaining: 99 * HZ, tick: 0,
    hitstop: 0, paused: false, events: [], result: null, winner: null,
  };
}

export function scoreFrame(game) {
  const [first, second] = game.fighters;
  if (first.hp > 0 && second.hp > 0 && game.remaining > 0) return;

  const knockout = first.hp === 0 || second.hp === 0;
  const difference = first.hp * second.maxHP - second.hp * first.maxHP;
  const winner = difference === 0 ? null : Number(difference < 0);
  if (winner !== null) game.wins[winner]++;
  game.result = { winner, reason: knockout ? (winner === null ? 'Double KO' : 'Knockout') : 'Time up' };
  if (game.round === 3 || game.wins.includes(2)) {
    game.phase = 'matchOver';
    game.winner = game.wins[0] === game.wins[1] ? null : Number(game.wins[1] > game.wins[0]);
  } else {
    game.phase = 'roundOver';
  }
  game.events.push({ type: 'round' });
}

export function startNextRound(game) {
  if (game.phase !== 'roundOver') return;
  const next = createMatch(game.rules);
  Object.assign(game, next, { wins: game.wins, round: game.round + 1 });
}
