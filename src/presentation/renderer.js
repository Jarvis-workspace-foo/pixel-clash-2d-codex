import { ARENA, HZ, POINT } from '../game/data.js';
import { hitbox } from '../game/combat.js';
import { hurtbox } from '../game/fighter.js';
import { paintFighter, paintStage, PIXEL } from './art.js';

export function createRenderer(canvas) {
  const output = canvas.getContext('2d', { alpha: false });
  output.imageSmoothingEnabled = false;
  const scene = document.createElement('canvas');
  scene.width = ARENA.width / PIXEL;
  scene.height = ARENA.height / PIXEL;
  const ctx = scene.getContext('2d', { alpha: false });
  const background = document.createElement('canvas');
  background.width = scene.width;
  background.height = scene.height;
  const backgroundContext = background.getContext('2d');
  let stage;
  let effects = [];

  function box(bounds, color) {
    if (!bounds) return;
    output.strokeStyle = color;
    output.lineWidth = 2;
    output.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
  }

  function meter(x, y, width, height, ratio, color, reverse) {
    const size = Math.round(width * ratio);
    ctx.fillStyle = color;
    ctx.fillRect(reverse ? x + width - size : x, y, size, height);
  }

  function hud(game) {
    ctx.fillStyle = '#101526';
    ctx.fillRect(149, 8, 22, 20);
    ctx.fillStyle = '#eaff91';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(game.remaining / HZ)).padStart(2, '0'), 160, 23);
    ctx.font = 'bold 6px monospace';
    ctx.fillStyle = '#f1f3fe';
    ctx.fillText('R' + game.round, 160, 36);

    game.fighters.forEach((fighter, index) => {
      const reverse = index === 1;
      const x = reverse ? 176 : 12;
      const [shadow, primary, light] = fighter.stats.colors;
      ctx.fillStyle = '#101526';
      ctx.fillRect(x - 2, 7, 136, 31);
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#f2f4ff';
      ctx.textAlign = reverse ? 'right' : 'left';
      ctx.fillText(fighter.name, reverse ? x + 132 : x, 15);
      ctx.fillStyle = '#55606e';
      ctx.fillRect(x, 18, 132, 7);
      meter(x, 18, 132, 7, (fighter.hp + fighter.recoverable) / fighter.maxHP, '#913d50', reverse);
      meter(x, 18, 132, 7, fighter.hp / fighter.maxHP, '#b5e56b', reverse);
      meter(x, 18, 132, 2, fighter.hp / fighter.maxHP, '#ecff9d', reverse);
      ctx.fillStyle = shadow;
      ctx.fillRect(x, 27, 132, 3);
      meter(x, 27, 132, 3, fighter.mp / (100 * POINT), primary, reverse);
      ctx.fillStyle = '#404455';
      ctx.fillRect(x, 32, 132, 2);
      meter(x, 32, 132, 2, fighter.guard / (100 * POINT), '#e8b977', reverse);
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < game.wins[index] ? light : '#40475b';
        ctx.fillRect(reverse ? x + 8 * i : x + 128 - 8 * i, 11, 4, 4);
      }
    });
  }

  return {
    add(events, now) {
      effects = effects.concat(events.filter(({ x }) => x !== undefined).map(event => ({ ...event, time: now })));
    },
    reset() {
      effects = [];
    },
    draw(game, now, debug, showHud) {
      if (stage !== game.rules.stage) {
        stage = game.rules.stage;
        paintStage(backgroundContext, stage);
      }
      effects = effects.filter(event => now - event.time < 330);
      const shake = effects.some(event => event.type === 'heavy' && now - event.time < 100)
        ? (Math.floor(now / 16) % 2 ? 2 : -2) : 0;

      ctx.drawImage(background, 0, 0);
      ctx.save();
      ctx.translate(shake, 0);
      for (const fighter of game.fighters) {
        const x = Math.round(fighter.x / PIXEL);
        ctx.fillStyle = '#18202d';
        ctx.fillRect(x - 9, ARENA.floor / PIXEL + 1, 18, 2);
        paintFighter(ctx, fighter, showHud ? game.tick : Math.floor(now / 17));
      }
      for (const effect of effects) {
        const age = (now - effect.time) / 330;
        const x = Math.round(effect.x / PIXEL);
        const y = Math.round(effect.y / PIXEL);
        const count = effect.type === 'heavy' ? 16 : 10;
        for (let i = 0; i < count; i++) {
          const angle = i * 2.4;
          const distance = (i % 5 + 3) * (0.8 + age * 3.2);
          const size = age < 0.33 ? 2 : 1;
          ctx.fillStyle = i % 3 ? effect.color : '#fff6d4';
          ctx.fillRect(Math.round(x + Math.cos(angle) * distance), Math.round(y + Math.sin(angle) * distance), size + 1, size);
        }
        if (age < 0.24) {
          ctx.fillStyle = '#fff6d4';
          ctx.fillRect(x - 5, y - 1, 11, 2);
          ctx.fillRect(x - 1, y - 4, 2, 9);
        }
      }
      ctx.restore();
      if (showHud) hud(game);
      output.drawImage(scene, 0, 0, canvas.width, canvas.height);

      if (debug && showHud) {
        output.save();
        output.translate(shake * PIXEL, 0);
        for (const fighter of game.fighters) {
          box(hurtbox(fighter), '#69ffbd');
          box(hitbox(fighter), '#ff526f');
        }
        output.restore();
      }
    },
  };
}
