import { ROSTER, STAGES } from './game/data.js';
import { createInput, KEYMAPS } from './game/input.js';
import { createMatch, startNextRound } from './game/match.js';
import { createAI } from './game/ai.js';
import { createFixedLoop, step } from './game/simulation.js';
import { createRenderer } from './presentation/renderer.js';
import { createAudio } from './presentation/audio.js';

const byId = id => document.getElementById(id);
const menu = byId('menu');
const announcement = byId('announcement');
const renderer = createRenderer(byId('arena'));
const audio = createAudio();
const inputs = KEYMAPS.map(() => createInput());
const defaults = { mode: 'ai', difficulty: 'Normal', names: ['KAI', 'PYRO'], stage: STAGES[1] };
let setup = { ...defaults, names: [...defaults.names] };
let game = createMatch(setup);
let ai;
let screen = 'menu';
let muted = false;
let debug = false;
let nextRoundAt = Infinity;
let frameTime = 0;

function clearInput() {
  inputs.forEach(input => input.clear());
  game.fighters.forEach(fighter => fighter.buffer.clear());
}

function setAnnouncement(text = '') {
  announcement.textContent = text;
  announcement.hidden = !text;
}

function syncLabels() {
  byId('stage-name').textContent = game.rules.stage;
  byId('pause').disabled = screen !== 'game' || game.phase !== 'fight';
  byId('pause').textContent = game.paused ? 'Resume' : 'Pause';
  byId('arena-status').textContent = {
    menu: 'Main menu',
    select: 'Character select',
    game: game.paused ? 'Paused' : game.phase === 'matchOver' ? 'Match complete' : 'Round ' + game.round,
  }[screen];
}

function showMain() {
  clearInput();
  screen = 'menu';
  game = createMatch(setup);
  renderer.reset();
  setAnnouncement();
  menu.innerHTML = `
    <h2>Choose mode</h2>
    <div class="stack">
      <button class="primary" id="one-player">1P vs AI</button>
      <button id="two-player">Local 2P</button>
    </div>`;
  byId('one-player').onclick = () => showSelect('ai');
  byId('two-player').onclick = () => showSelect('local');
  syncLabels();
}

function options(values, selected) {
  return values.map(value => `<option${value === selected ? ' selected' : ''}>${value}</option>`).join('');
}

function previewSelection() {
  game = createMatch(setup);
  byId('p1-style').textContent = ROSTER[setup.names[0]].style;
  byId('p2-style').textContent = ROSTER[setup.names[1]].style;
  syncLabels();
}

function showSelect(mode = setup.mode) {
  clearInput();
  setup.mode = mode;
  screen = 'select';
  renderer.reset();
  setAnnouncement();
  const names = Object.keys(ROSTER);
  menu.innerHTML = `
    <h2>Character select</h2>
    <div class="stack">
      <label class="field">Player 1<select id="player-one">${options(names, setup.names[0])}</select></label>
      <p class="styles" id="p1-style"></p>
      <label class="field">${mode === 'ai' ? 'CPU fighter' : 'Player 2'}<select id="player-two">${options(names, setup.names[1])}</select></label>
      <p class="styles" id="p2-style"></p>
      ${mode === 'ai' ? `<label class="field">Difficulty<select id="difficulty">${options(['Easy', 'Normal', 'Hard'], setup.difficulty)}</select></label>` : ''}
      <label class="field">Arena<select id="stage">${options(STAGES, setup.stage)}</select></label>
      <div class="rack"><button id="back">Back</button><button class="primary" id="start">Fight</button></div>
    </div>`;
  byId('player-one').onchange = event => { setup.names[0] = event.target.value; previewSelection(); };
  byId('player-two').onchange = event => { setup.names[1] = event.target.value; previewSelection(); };
  byId('stage').onchange = event => { setup.stage = event.target.value; previewSelection(); };
  if (mode === 'ai') byId('difficulty').onchange = event => { setup.difficulty = event.target.value; };
  byId('back').onclick = showMain;
  byId('start').onclick = startMatch;
  previewSelection();
}

function startMatch() {
  audio.activate();
  clearInput();
  game = createMatch({ ...setup, names: [...setup.names] });
  ai = createAI(game.rules.difficulty);
  screen = 'game';
  renderer.reset();
  showFight();
  document.activeElement.blur();
}

function showFight() {
  setAnnouncement();
  menu.innerHTML = `
    <h2>${game.rules.mode === 'ai' ? '1P vs AI' : 'Local 2P'}</h2>
    <div class="match-score">${game.wins[0]} — ${game.wins[1]}</div>
    <p class="styles">Best of 3 · Round ${game.round}${game.rules.mode === 'ai' ? ' · ' + game.rules.difficulty : ''}</p>
    <ul class="meter-key" aria-label="Battle gauges">
      <li><span class="swatch health"></span> Health</li>
      <li><span class="swatch recovery"></span> Recoverable HP</li>
      <li><span class="swatch energy"></span> MP</li>
      <li><span class="swatch guard"></span> Guard</li>
    </ul>`;
  syncLabels();
}

function resumeOrPause() {
  if (screen !== 'game' || game.phase !== 'fight') return;
  clearInput();
  game.paused = !game.paused;
  if (!game.paused) {
    showFight();
  } else {
    setAnnouncement('Paused');
    menu.innerHTML = `
      <h2>Paused</h2>
      <div class="stack"><button class="primary" id="resume">Resume</button><button id="quit">Main Menu</button></div>`;
    byId('resume').onclick = resumeOrPause;
    byId('quit').onclick = showMain;
    syncLabels();
  }
}

function nextRound() {
  if (game.phase !== 'roundOver') return;
  clearInput();
  startNextRound(game);
  ai = createAI(game.rules.difficulty, 30173 + game.round);
  renderer.reset();
  nextRoundAt = Infinity;
  showFight();
}

function showResult() {
  const roundText = game.result.reason === 'Double KO' ? 'Double KO' : game.result.winner === null
    ? 'Draw' : game.result.reason === 'Knockout' ? 'K.O.' : 'Time up';
  if (game.phase === 'roundOver') {
    setAnnouncement(roundText);
    menu.innerHTML = `
      <h2>${game.result.winner === null ? 'Round draw' : game.fighters[game.result.winner].name + ' wins the round'}</h2>
      <div class="match-score">${game.wins[0]} — ${game.wins[1]}</div>
      <button class="primary" id="next-round">Next Round</button>`;
    byId('next-round').onclick = nextRound;
    nextRoundAt = frameTime + 2200;
  } else {
    setAnnouncement(game.winner === null ? 'Match draw' : game.fighters[game.winner].name + ' wins');
    menu.innerHTML = `
      <h2>Match complete</h2>
      <div class="match-score">${game.wins[0]} — ${game.wins[1]}</div>
      <div class="stack">
        <button class="primary" id="rematch">Rematch</button>
        <button id="reselect">Character Select</button>
        <button id="main-menu">Main Menu</button>
      </div>`;
    byId('rematch').onclick = startMatch;
    byId('reselect').onclick = () => showSelect();
    byId('main-menu').onclick = showMain;
  }
  syncLabels();
}

function toggleMute() {
  muted = !muted;
  audio.mute(muted);
  byId('mute').setAttribute('aria-pressed', muted);
  byId('mute').textContent = muted ? 'SFX off' : 'SFX on';
}

function toggleDebug() {
  debug = !debug;
  byId('debug').setAttribute('aria-pressed', debug);
}

function handleKey(event) {
  const code = event.code;
  const utility = { Escape: resumeOrPause, KeyM: toggleMute, F1: toggleDebug, Backquote: toggleDebug }[code];
  if (utility) {
    event.preventDefault();
    if (!event.repeat) utility();
    return;
  }
  if (screen !== 'game' || game.paused || game.phase !== 'fight') return;
  KEYMAPS.forEach((map, index) => {
    const action = map[code];
    if (!action || (index === 1 && game.rules.mode === 'ai')) return;
    event.preventDefault();
    if (!event.repeat) inputs[index].press(code, action, performance.now());
  });
}

byId('pause').onclick = resumeOrPause;
byId('mute').onclick = toggleMute;
byId('debug').onclick = toggleDebug;
window.addEventListener('keydown', handleKey);
window.addEventListener('keyup', event => inputs.forEach(input => input.release(event.code)));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  clearInput();
  if (screen === 'game' && !game.paused && game.phase === 'fight') resumeOrPause();
});

const update = createFixedLoop(() => {
  if (screen !== 'game' || game.phase !== 'fight' || game.paused) return;
  const second = game.rules.mode === 'ai' ? ai(game) : inputs[1].sample();
  const events = step(game, [inputs[0].sample(), second]);
  renderer.add(events, frameTime);
  audio.play(events);
  if (game.phase !== 'fight') showResult();
});

function frame(now) {
  frameTime = now;
  if (screen === 'game' && game.phase === 'roundOver' && now >= nextRoundAt) nextRound();
  update(now);
  renderer.draw(game, now, debug, screen === 'game');
  requestAnimationFrame(frame);
}

showMain();
requestAnimationFrame(frame);
