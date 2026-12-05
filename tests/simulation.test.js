import assert from 'node:assert/strict';
import test from 'node:test';
import { createAI } from '../src/game/ai.js';
import { collectHit, hitbox, resolveHit, startMove } from '../src/game/combat.js';
import { ARENA, FRAME_MS, HZ, MOVES, POINT, ROSTER } from '../src/game/data.js';
import { createFighter, hurtbox, replenish, setState } from '../src/game/fighter.js';
import { bufferInput, createInput, KEYMAPS, readAction } from '../src/game/input.js';
import { createMatch, scoreFrame, startNextRound } from '../src/game/match.js';
import { createFixedLoop, step } from '../src/game/simulation.js';

const command = (action, extra = {}) => ({ direction: 0, ...extra, edges: [{ action, ...extra }] });
const run = (game, ticks, commands) => {
  for (let i = 0; i < ticks; i++) step(game, commands);
};
const nearby = (names) => {
  const game = createMatch(names ? { names } : undefined);
  game.fighters[0].x = 400;
  game.fighters[1].x = 445;
  return game;
};
const exhaustHitstop = (game) => run(game, game.hitstop);
function strike(attacker, defender, move) {
  assert.ok(startMove(attacker, move));
  attacker.move.age = MOVES[move].startup;
  const hit = collectHit(attacker, defender);
  assert.ok(hit);
  return resolveHit(hit);
}

test('fixed timestep produces the same state at 30, 60, and 144 Hz', () => {
  const matches = [30, 60, 144].map((rate) => {
    const game = createMatch();
    const update = createFixedLoop(() => step(game, [{ direction: 1 }]));
    for (let i = 0; i <= rate * 4; i++) update(i * 1000 / rate);
    assert.equal(game.tick, 240);
    return game;
  });
  assert.deepEqual(matches[0], matches[1]);
  assert.deepEqual(matches[1], matches[2]);
});

test('both key maps, alias handling, repeat filtering, and exact double-tap boundary', () => {
  assert.deepEqual(Object.keys(KEYMAPS[0]), ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH']);
  assert.deepEqual(Object.keys(KEYMAPS[1]), ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
    'KeyI', 'Numpad1', 'KeyO', 'Numpad2', 'KeyP', 'Numpad3']);
  const input = createInput();
  input.press('KeyI', 'attack', 0);
  input.press('Numpad1', 'attack', 1);
  assert.equal(input.sample().edges.length, 1);
  input.release('KeyI');
  input.press('KeyI', 'attack', 3);
  assert.equal(input.sample().edges.length, 0);
  input.clear();

  input.press('KeyD', 'right', 0);
  input.press('KeyD', 'right', 120);
  assert.equal(input.sample().edges.length, 0);
  input.release('KeyD');
  input.press('KeyD', 'right', 220);
  assert.deepEqual(input.sample().edges, [{ action: 'dash', direction: 1 }]);
  input.release('KeyD');
  input.press('KeyA', 'left', 270);
  input.release('KeyA');
  input.press('KeyA', 'left', 490.01);
  assert.equal(input.sample().edges.length, 0);
  input.clear();
  assert.equal(input.sample().direction, 0);
});

test('action edges last six active ticks, including their capture frame', () => {
  const fighter = createFighter(0, 'KAI');
  bufferInput(fighter, command('attack'), 10);
  assert.equal(readAction(fighter, 'attack', 15)?.action, 'attack');
  assert.equal(readAction(fighter, 'attack', 16), undefined);
});

test('ground and wall bounds apply to bodies, including opposing pushboxes', () => {
  const game = createMatch();
  run(game, 300, [{ direction: -1 }, { direction: 1 }]);
  const [first, second] = game.fighters;
  assert.equal(hurtbox(first).x, ARENA.left);
  assert.equal(hurtbox(second).x + hurtbox(second).w, ARENA.right);
  assert.equal(first.y, ARENA.floor);
  run(game, 300, [{ direction: 1 }]);
  assert.equal(second.x - first.x, 42);
  assert.equal(second.x + hurtbox(second).w / 2, ARENA.right);
});

test('facing updates only in grounded neutral, crouch shortens the hurtbox', () => {
  const game = nearby();
  const [first, second] = game.fighters;
  step(game, [{ direction: 0, down: true }]);
  assert.equal(hurtbox(first).h, Math.round(96 * 0.62));
  second.x = 300;
  step(game);
  assert.equal(first.facing, -1);
  step(game, [command('up')]);
  second.x = 600;
  step(game);
  assert.equal(first.facing, -1);
});

test('forward double-tap sprints at 1.75× and allows dash attack and dash-jump', () => {
  const game = createMatch();
  const [fighter] = game.fighters;
  const x = fighter.x;
  step(game, [command('dash', { direction: 1 })]);
  assert.equal(fighter.x - x, fighter.stats.speed * 1.75);
  step(game, [command('attack', { direction: 1 })]);
  assert.equal(fighter.move.name, 'dash');

  const air = createMatch();
  step(air, [command('dash', { direction: 1 })]);
  step(air, [command('up', { direction: 1 })]);
  const [jumper] = air.fighters;
  assert.equal(jumper.airSpeed, jumper.stats.speed * 1.75);
  assert.equal(jumper.vx, jumper.airSpeed + jumper.stats.speed * 0.35);
  step(air, [{ direction: -1 }]);
  assert.equal(jumper.vx, jumper.airSpeed - jumper.stats.speed * 0.35);
  const before = jumper.vy;
  step(air, [command('up', { direction: 0 })]);
  assert.ok(jumper.vy > before);
  run(air, 45);
  assert.equal(jumper.y, ARENA.floor);
});

test('backstep lasts 14 frames and blocks another hop for 8 frames', () => {
  const game = createMatch();
  const [fighter] = game.fighters;
  const back = command('dash', { direction: -1 });
  step(game, [back]);
  assert.equal(fighter.state, 'backstep');
  run(game, 13);
  assert.equal(fighter.state, 'backstep');
  assert.equal(fighter.y, ARENA.floor);
  run(game, 1);
  assert.equal(fighter.cooldown, 8);
  run(game, 7, [back]);
  assert.equal(fighter.state, 'neutral');
  step(game, [back]);
  assert.equal(fighter.state, 'backstep');
});

test('jab, cross, and heavy chain through hitstop, launching the opponent', () => {
  const game = nearby();
  const [first, second] = game.fighters;
  step(game, [command('attack')]);
  assert.equal(first.move.name, 'jab');
  run(game, MOVES.jab.startup - 1);
  assert.equal(hitbox(first), null);
  run(game, 1);
  assert.equal(second.hp, second.maxHP - 26 * POINT);
  assert.ok(game.hitstop > 0);
  step(game, [command('attack')]);
  exhaustHitstop(game);
  run(game, 1);
  assert.equal(first.move.name, 'cross');
  run(game, MOVES.cross.startup);
  assert.equal(second.hp, second.maxHP - 60 * POINT);
  exhaustHitstop(game);
  step(game, [command('attack')]);
  assert.equal(first.move.name, 'heavy');
  run(game, MOVES.heavy.startup);
  assert.equal(second.hp, second.maxHP - 115 * POINT);
  assert.equal(second.state, 'launched');
});

test('context attacks choose sweep and kick, and each active move deals damage only once', () => {
  const game = nearby();
  const [first, second] = game.fighters;
  step(game, [command('attack', { down: true })]);
  assert.equal(first.move.name, 'sweep');
  assert.ok(first.crouch);
  run(game, 60);
  assert.ok(second.maxHP - second.hp <= 39 * POINT);

  const air = nearby();
  step(air, [command('up')]);
  step(air, [command('attack')]);
  assert.equal(air.fighters[0].move.name, 'kick');
});

test('jab and cross cancel on clean hit into all three specials with exact MP costs', () => {
  const variants = [
    ['neutral', { direction: 0 }],
    ['forward', { direction: 1 }],
    ['rising', { direction: 1, up: true }],
  ];
  for (const starter of ['jab', 'cross']) {
    for (const [name, modifiers] of variants) {
      const game = nearby();
      const [first] = game.fighters;
      first.mp = 40 * POINT;
      startMove(first, starter);
      first.move.age = MOVES[starter].startup - 1;
      step(game, [command('special', modifiers)]);
      assert.equal(first.move.name, name);
      assert.equal(first.mp, (45 - MOVES[name].cost) * POINT + 80);
    }
  }
});

test('insufficient MP, whiffs and blocked hits do not permit a hit cancel', () => {
  for (const scenario of ['insufficient', 'whiff', 'block']) {
    const game = nearby();
    const [first, second] = game.fighters;
    first.mp = (scenario === 'insufficient' ? 10 : 45) * POINT;
    if (scenario === 'whiff') second.x = 800;
    startMove(first, 'jab');
    first.move.age = MOVES.jab.startup - 1;
    step(game, [command('special'), { direction: 0, guard: scenario === 'block' }]);
    assert.equal(first.move.name, 'jab');
  }
});

test('blocked damage chips 15% without KO and drains guard; cross-up beats fixed block facing', () => {
  const game = nearby();
  const [first, second] = game.fighters;
  second.block = true;
  assert.equal(strike(first, second, 'jab').type, 'block');
  assert.equal(second.hp, second.maxHP - 3.9 * POINT);
  assert.equal(second.guard, 87 * POINT);
  assert.equal(second.recoverable, 0);
  assert.equal(first.mp, 0);
  assert.equal(second.mp, 3 * POINT);
  second.hp = 2 * POINT;
  second.guard = 13 * POINT;
  assert.equal(strike(first, second, 'jab').type, 'break');
  assert.equal(second.hp, POINT);
  assert.equal(second.guard, 0);
  assert.equal(second.frames, 45);
  run(game, 44);
  assert.equal(second.state, 'guardBreak');
  run(game, 1);
  assert.equal(second.state, 'neutral');

  const crossed = nearby();
  const [left, right] = crossed.fighters;
  right.facing = 1;
  right.block = true;
  assert.equal(strike(left, right, 'jab').type, 'hit');
  assert.equal(right.guard, 100 * POINT);
});

test('resource regen is exact and recoverable HP heals only after 1.2s out of stun', () => {
  const first = createFighter(0, 'KAI');
  const second = createFighter(1, 'KAZE');
  second.x = first.x + 45;
  second.guard = 40 * POINT;
  assert.equal(strike(first, second, 'jab').type, 'hit');
  assert.equal(first.mp, 5 * POINT);
  assert.equal(second.mp, 3 * POINT);
  assert.equal(second.recoverable, 9.1 * POINT);
  const damaged = second.hp;
  for (let i = 0; i < HZ; i++) replenish(second);
  assert.equal(second.hp, damaged);
  assert.equal(second.guard, 62 * POINT);
  assert.equal(second.mp, 11 * POINT);
  setState(second, 'neutral');
  for (let i = 0; i < 71; i++) replenish(second);
  assert.equal(second.hp, damaged);
  replenish(second);
  assert.equal(second.hp, damaged + POINT / 10);
  for (let i = 0; i < 599; i++) replenish(second);
  assert.equal(second.hp, damaged + 9.1 * POINT);
  assert.equal(second.recoverable, 0);
  assert.equal(second.guard, 100 * POINT);
  assert.equal(second.mp, 100 * POINT);
});

test('GLACIA chills on clean special hit, refreshes without stacking, and expires after 90 frames', () => {
  const game = nearby(['GLACIA', 'KAI']);
  const [first, second] = game.fighters;
  first.mp = 100 * POINT;
  strike(first, second, 'neutral');
  assert.equal(second.chill, 90);
  second.chill = 15;
  strike(first, second, 'neutral');
  assert.equal(second.chill, 90);
  setState(second, 'neutral');
  const x = second.x;
  step(game, [{ direction: 0 }, { direction: 1 }]);
  assert.equal(second.x - x, second.stats.speed * 0.75);
  run(game, 88);
  assert.equal(second.chill, 1);
  run(game, 1);
  assert.equal(second.chill, 0);
});

test('launch, lying (24f), getup (14f), and six wake-up frames are invulnerable', () => {
  const game = nearby();
  const [first, second] = game.fighters;
  strike(first, second, 'heavy');
  assert.equal(hurtbox(second), null);
  while (second.state === 'launched') run(game, 1);
  assert.equal(second.y, ARENA.floor);
  assert.equal(second.frames, 24);
  run(game, 23);
  assert.equal(second.state, 'lying');
  assert.equal(hurtbox(second), null);
  run(game, 1);
  assert.equal(second.frames, 14);
  run(game, 13);
  assert.equal(second.state, 'getup');
  run(game, 1);
  assert.equal(second.state, 'neutral');
  assert.equal(second.grace, 6);
  run(game, 5);
  assert.equal(hurtbox(second), null);
  run(game, 1);
  assert.ok(hurtbox(second));
});

test('pause and hitstop freeze clocks and resources', () => {
  const game = createMatch();
  game.hitstop = 2;
  game.paused = true;
  run(game, 10);
  assert.equal(game.hitstop, 2);
  game.paused = false;
  run(game, 2);
  assert.equal(game.remaining, 99 * HZ);
  assert.equal(game.fighters[0].mp, 0);
  run(game, 1);
  assert.equal(game.remaining, 99 * HZ - 1);
});

test('last-frame double KO resolves as a draw before time is scored', () => {
  const game = nearby();
  game.remaining = 1;
  for (const fighter of game.fighters) {
    fighter.hp = POINT;
    startMove(fighter, 'jab');
    fighter.move.age = MOVES.jab.startup - 1;
  }
  const events = step(game);
  assert.equal(events.filter(event => event.type === 'hit').length, 2);
  assert.deepEqual(game.result, { winner: null, reason: 'Double KO' });
  assert.deepEqual(game.wins, [0, 0]);
});

test('99-second timeouts use unrounded HP ratios and draw at equal ratios', () => {
  const game = createMatch({ names: ['KAZE', 'PYRO'] });
  assert.deepEqual(Object.values(ROSTER).map(stats => stats.hp), [500, 530, 500, 470]);
  run(game, 99 * HZ - 1);
  assert.equal(game.phase, 'fight');
  game.fighters[0].hp = game.fighters[0].maxHP / 2;
  game.fighters[1].hp = game.fighters[1].maxHP / 2;
  step(game);
  assert.deepEqual(game.result, { winner: null, reason: 'Time up' });
  startNextRound(game);
  game.fighters[0].hp = game.fighters[0].maxHP / 2 + 1;
  game.fighters[1].hp = game.fighters[1].maxHP / 2;
  game.remaining = 0;
  scoreFrame(game);
  assert.equal(game.result.winner, 0);
});

test('best-of-three ends at two wins or three rounds, including a match draw', () => {
  const game = createMatch();
  for (const outcome of [0, 1, null]) {
    game.remaining = 0;
    if (outcome !== null) game.fighters[1 - outcome].hp = 0;
    scoreFrame(game);
    startNextRound(game);
  }
  assert.equal(game.phase, 'matchOver');
  assert.equal(game.round, 3);
  assert.equal(game.winner, null);
  assert.deepEqual(game.wins, [1, 1]);
  const sweep = createMatch();
  for (let i = 0; i < 2; i++) {
    sweep.fighters[1].hp = 0;
    scoreFrame(sweep);
    startNextRound(sweep);
  }
  assert.equal(sweep.phase, 'matchOver');
  assert.equal(sweep.round, 2);
  assert.equal(sweep.winner, 0);
  assert.deepEqual(createMatch(sweep.rules).wins, [0, 0]);
});

test('seeded AI profiles produce legal, reproducible actions and different reactions', () => {
  const results = ['Easy', 'Normal', 'Hard'].map((difficulty) => {
    function play() {
      const game = createMatch({ difficulty, mode: 'ai' });
      const ai = createAI(difficulty);
      const actions = [];
      while (game.phase === 'fight' && game.tick < 1200) {
        const input = ai(game);
        if (input.edges.length) actions.push([game.tick, ...input.edges.map(edge => edge.action)]);
        step(game, [undefined, input]);
      }
      assert.ok(game.fighters[0].hp < game.fighters[0].maxHP);
      assert.ok(actions.length > 10);
      return actions;
    }
    const actions = play();
    assert.deepEqual(actions, play());
    return actions;
  });
  assert.notDeepEqual(results[0], results[1]);
  assert.notDeepEqual(results[1], results[2]);
});
