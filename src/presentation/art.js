import { ARENA, MOVES, STAGES } from '../game/data.js';

export const PIXEL = 3;

function randomFrom(seed) {
  return (limit) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed >>> 10) % limit;
  };
}

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function bands(ctx, colors, horizon) {
  colors.forEach((color, index) => {
    const y = Math.floor(index * horizon / colors.length);
    ctx.fillStyle = color;
    ctx.fillRect(0, y, 320, Math.ceil(horizon / colors.length));
  });
}

function mountain(ctx, color, points) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nextX, nextY] = points[i + 1];
    for (let column = x; column < nextX; column += 2) {
      const top = Math.round(y + (nextY - y) * (column - x) / (nextX - x));
      ctx.fillStyle = color;
      ctx.fillRect(column, top, 2, 152 - top);
    }
  }
}

function rooftop(ctx, rand) {
  bands(ctx, ['#202244', '#292751', '#41305a', '#583963', '#74476b', '#a65770', '#c97579', '#e39178'], 152);
  for (let y = -27; y <= 27; y++) {
    if (y > 0 && y % 6 === 0) continue;
    const half = Math.floor(Math.sqrt(27 ** 2 - y ** 2));
    ctx.fillStyle = y < 1 ? '#ffe6aa' : '#ffc383';
    ctx.fillRect(234 - half, 68 + y, half * 2, 1);
  }
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 5 ? '#dca085' : '#ffddab';
    ctx.fillRect(rand(320), 21 + rand(72), 1 + rand(3), 1);
  }
  for (let x = 0; x < 320;) {
    const width = 8 + rand(16);
    const height = 12 + rand(50);
    const y = 145 - height;
    ctx.fillStyle = '#473556';
    ctx.fillRect(x, y, width, height + 7);
    ctx.fillStyle = '#a66c7b';
    for (let dy = 4; dy < height; dy += 5) ctx.fillRect(x + 3 + rand(width - 5), y + dy, 2, 1);
    x += width + 2;
  }
  for (let x = -8; x < 320;) {
    const width = 15 + rand(24);
    const top = 107 + rand(31);
    ctx.fillStyle = '#272842';
    ctx.fillRect(x, top, width, 152 - top);
    ctx.fillStyle = '#353452';
    ctx.fillRect(x - 1, top, width + 2, 2);
    for (let dx = 3; dx < width - 2; dx += 6) {
      for (let y = top + 6; y < 150; y += 5) {
        ctx.fillStyle = rand(3) ? '#46415d' : '#efb47c';
        ctx.fillRect(x + dx, y, 2, 2);
      }
    }
    x += width + 5;
  }
  ctx.fillStyle = '#171c30';
  ctx.fillRect(0, 142, 320, 10);
  ctx.fillStyle = '#a66b79';
  ctx.fillRect(0, 142, 320, 1);
}

function dojo(ctx, rand) {
  bands(ctx, ['#253752', '#365267', '#4d6d78', '#71908b', '#a0a88d', '#d0bd91'], 152);
  mountain(ctx, '#587777', [[0, 118], [58, 51], [91, 89], [122, 70], [176, 130], [221, 81], [272, 110], [319, 69], [320, 70]]);
  mountain(ctx, '#416562', [[0, 100], [44, 72], [109, 131], [163, 92], [213, 130], [270, 86], [320, 107]]);
  for (let x = 0; x < 320; x += 5) {
    ctx.fillStyle = '#344e50';
    ctx.fillRect(x, 140 - rand(21), 5, 34);
  }
  ctx.fillStyle = '#6e3b3c';
  ctx.fillRect(99, 89, 122, 61);
  ctx.fillStyle = '#402f3c';
  ctx.fillRect(111, 96, 98, 55);
  for (let x = 116; x < 203; x += 13) {
    ctx.fillStyle = '#d5b182';
    ctx.fillRect(x, 103, 10, 23);
    ctx.fillStyle = '#8e634f';
    ctx.fillRect(x + 4, 103, 1, 23);
    ctx.fillRect(x, 114, 10, 1);
  }
  for (let y = 68; y < 94; y += 2) {
    const width = 86 + (y - 68) * 2.6;
    ctx.fillStyle = y % 4 ? '#253743' : '#354b53';
    ctx.fillRect(Math.floor(160 - width / 2), y, Math.ceil(width), 2);
  }
  ctx.fillStyle = '#d8ab77';
  ctx.fillRect(82, 93, 156, 2);
  ctx.fillStyle = '#3b2e3c';
  ctx.fillRect(89, 131, 142, 3);
  for (const x of [24, 296]) {
    ctx.fillStyle = '#202f37';
    ctx.fillRect(x - 2, 82, 5, 70);
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = ['#354f54', '#476965', '#597d70'][rand(3)];
      ctx.fillRect(x - 24 + rand(43), 58 + rand(47), 7 + rand(16), 3 + rand(5));
    }
    ctx.fillStyle = '#f0ad76';
    ctx.fillRect(x - 3, 111, 8, 9);
  }
}

function cavern(ctx, rand) {
  bands(ctx, ['#131b39', '#1d2b51', '#263e63', '#355876', '#416d82', '#568a99'], 152);
  mountain(ctx, '#304764', [[0, 125], [39, 70], [69, 126], [110, 52], [147, 120], [184, 86], [213, 138], [268, 65], [320, 122]]);
  for (let x = 0; x < 320; x += 7) {
    const depth = 15 + rand(29) + Math.round(Math.abs(x - 160) / 5);
    for (let y = 0; y < depth; y += 4) {
      ctx.fillStyle = y + 12 > depth ? '#466787' : (x % 2 ? '#192746' : '#253957');
      ctx.fillRect(x + (y + 12 > depth ? 2 : 0), y, y + 12 > depth ? 4 : 8, 4);
    }
  }
  for (const [base, size] of [[41, 34], [99, 23], [256, 37], [290, 24]]) {
    for (let y = 0; y < size; y++) {
      const x = base + Math.floor(y / 4);
      const width = Math.max(2, Math.floor((size - y) / 2));
      ctx.fillStyle = '#7ed2dc';
      ctx.fillRect(x - width / 2, 151 - y, width, 1);
      ctx.fillStyle = '#4a86b1';
      ctx.fillRect(x, 151 - y, Math.ceil(width / 2), 1);
    }
  }
  for (let i = 0; i < 75; i++) {
    ctx.fillStyle = i % 4 ? '#5a819a' : '#bbf3f2';
    ctx.fillRect(rand(320), 29 + rand(122), 1, 1);
  }
}

export function paintStage(ctx, stage) {
  const index = STAGES.indexOf(stage);
  const rand = randomFrom(3312 + index);
  if (index === 0) dojo(ctx, rand);
  else if (index === 1) rooftop(ctx, rand);
  else cavern(ctx, rand);

  const [top, tile, edge] = [['#bb986d', '#5d4d51', '#e5c494'], ['#79607b', '#353349', '#eab08b'],
    ['#77abbe', '#32526d', '#cefbf7']][index];
  const floor = ARENA.floor / PIXEL;
  ctx.fillStyle = tile;
  ctx.fillRect(0, floor, 320, 28);
  ctx.fillStyle = top;
  ctx.fillRect(0, floor, 320, 8);
  ctx.fillStyle = edge;
  ctx.fillRect(0, floor, 320, 1);
  for (let y = floor + 3; y < 180; y += 5) {
    for (let x = -24 + (y % 2) * 14; x < 320; x += 31) {
      ctx.fillStyle = y < floor + 8 ? tile : top;
      ctx.fillRect(x, y, 9 + rand(17), 1);
    }
  }
}

export function paintFighter(ctx, fighter, tick) {
  const x = Math.round(fighter.x / PIXEL);
  const y = Math.round(fighter.y / PIXEL);
  const [shadow, primary, light] = fighter.stats.colors;
  const walking = fighter.grounded && fighter.state === 'neutral' && Math.abs(fighter.vx) > 0.1;
  const stride = walking ? (Math.floor(tick / (fighter.sprint ? 3 : 5)) % 2 ? 3 : -3) : 0;
  const dip = fighter.crouch ? 10 : (fighter.grounded && tick % 32 < 16 ? 1 : 0);
  const move = fighter.move && MOVES[fighter.move.name];
  const strike = move && fighter.move.age >= move.startup - 1 && fighter.move.age < move.startup + move.active + 3;
  const legStrike = strike && ['kick', 'sweep'].includes(fighter.move.name);
  const ink = '#141928';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(fighter.facing, 1);
  if (fighter.state === 'lying') {
    ctx.translate(13, 0);
    ctx.rotate(-Math.PI / 2);
  } else if (fighter.state === 'getup') {
    ctx.scale(1, 0.57);
  }
  if (fighter.grace && Math.floor(tick / 2) % 2) ctx.globalAlpha = 0.52;

  const rect = (color, left, top, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(left, top, width, height);
  };
  rect(ink, -9 + stride, -12, 7, 12);
  rect(shadow, -8 + stride, -12, 5, 9);
  rect(ink, 1 - stride, -12, 7, 12);
  rect(primary, 2 - stride, -11, 5, 8);
  rect(light, 2 - stride, -5, 4, 1);
  rect(ink, 1 - stride, -3, 10, 3);
  if (legStrike) {
    const lift = fighter.move.name === 'kick' ? -12 : -5;
    rect(ink, 3, lift, 20, 5);
    rect(primary, 4, lift + 1, 14, 3);
    rect(light, 19, lift + 1, 4, 3);
  }

  ctx.translate(0, dip);
  rect(ink, -9, -25, 17, 15);
  rect(shadow, -8, -24, 15, 12);
  rect(primary, -5, -24, 11, 9);
  rect(light, -4, -23, 5, 2);
  rect(ink, -8, -14, 15, 2);
  rect(primary, -3, -14, 7, 2);
  rect(light, 0, -15, 2, 3);

  rect(ink, -7, -35, 13, 12);
  rect('#eeb18c', -5, -33, 10, 8);
  rect('#f8ca9e', 0, -31, 6, 4);
  rect(ink, 3, -30, 2, 1);
  rect(fighter.name === 'PYRO' ? '#923e3b' : shadow, -6, -35, 11, 4);
  rect(primary, -7, -33, 13, 2);
  rect(light, -4, -33, 5, 1);
  rect(primary, -11, -32, 5, 1);
  rect(shadow, -13, -31, 6, 1);

  if (fighter.name === 'GLACIA') {
    rect(light, -4, -37, 7, 3);
    rect(primary, 0, -38, 3, 2);
  } else if (fighter.name === 'KAZE') {
    rect(light, -5, -28, 11, 3);
    rect(primary, -12, -26, 7, 2);
  } else if (fighter.name === 'PYRO') {
    rect('#fc9967', -5, -37, 5, 3);
    rect('#ffcc80', -3, -39, 2, 3);
  }

  const punch = strike && !legStrike;
  const armX = punch ? 8 : fighter.block ? 5 : 1;
  const armY = fighter.block || (punch && fighter.move.name === 'rising') ? -30 : -23;
  const reach = punch ? (fighter.move.name === 'heavy' ? 12 : 8) : 4;
  rect(ink, armX - 1, armY, reach + 4, 7);
  rect(primary, armX, armY + 1, reach, 5);
  rect('#f4bc92', armX + reach, armY + 1, 3, 4);
  if (punch && move.cost) {
    const rise = fighter.move.name === 'rising' ? 7 : 0;
    rect(primary, 19, armY - 4 - rise, 11, 2);
    rect(light, 21, armY + 1 - rise, 14, 2);
    rect(primary, 24, armY + 5 - rise, 8, 2);
    rect(light, 31, armY - 3 - rise, 3, 1);
  }
  if (fighter.block) {
    ctx.globalAlpha *= 0.7;
    polygon(ctx, '#9cd9ff', [[13, -34], [16, -31], [16, -17], [13, -14], [14, -22], [14, -28]]);
  }
  if (fighter.chill) rect('#bdeaff', -7, -23, 2, 2);
  ctx.restore();
}
